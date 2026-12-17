"""Synthetic call snapshots; retained original JVM comparisons are local."""
from dataclasses import FrozenInstanceError
import hashlib
import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_execution as source
from scripts.diagnostics.piwis_psm_response import PsmSourceResponseValue
from scripts.diagnostics.piwis_psm_layers import PsmRollerLayerReferences
from scripts.diagnostics.piwis_psm_services import PsmRollerServiceReferences
from scripts.diagnostics import piwis_psm_roller as roller
from scripts.diagnostics.tests.test_piwis_psm_roller import constraint_fixture


class PiwisPsmExecutionTests(unittest.TestCase):
    def evaluator(self):
        records = {role: constraint_fixture(ranges) for role, ranges in {
            "mode": [(2, 253)], "start": [(0, 0), (5, 6), (8, 255)],
            "stop": [(0, 0), (5, 255)], "result": [(5, 6), (8, 255)],
        }.items()}
        with patch.dict(roller._CONSTRAINT_SOURCES, {k: hashlib.sha256(v).hexdigest() for k, v in records.items()}), \
                patch.multiple(roller, SOURCE_FLOW_SHA256=hashlib.sha256(b"guide").hexdigest(),
                               SOURCE_CONFIG_SHA256=hashlib.sha256(b"config").hexdigest()):
            return roller.PsmRollerSourceEvaluator(records, workflow=b"guide", config=b"config")

    def reader(self, *, guide_change=None, script_change=None):
        guide = {"classes": [{"class": {"methods": [
            {"name": oid + "_0", "codeSha256": row[2]} for oid, row in source._CALLS.items()]}}]}
        script = {"entityOID": "Scc_XA5B83T141D2FFBF381",
                  "fullyQualifiedClassName": source._CLASS.replace("/", "."),
                  "classes": [{"class": {"name": source._CLASS, "methods": [
                      {"name": name, "codeSha256": digest} for name, digest in source._METHODS.items()]}}]}
        if guide_change: guide_change(guide)
        if script_change: script_change(script)
        with patch.object(source, "_SCRIPT_SHA256", hashlib.sha256(b"script").hexdigest()), \
                patch.object(source, "inspect_psm_flow", return_value={"unresolvedNodeReferences": []}), \
                patch.object(source, "inspect_compilation", side_effect=[guide, script]):
            return source.PsmRollerSourceExecution(b"guide", b"runtime", b"script")

    def fields(self):
        return {"hasError": False, "requestParametersList": ["mode"],
                **{row[1]: row[0] + "-source-service" for row in source._CALLS.values()}}

    def test_three_source_nodes_select_their_own_service_and_freeze_current_list(self):
        reader = self.reader()
        for oid, (action, field, _) in source._CALLS.items():
            state = self.fields(); call = reader.prepare_current(oid, state, database_location="source-location", pdr_active=False)
            self.assertEqual((call.action, call.service_short_name), (action, state[field]))
            self.assertEqual(call.request_parameters, ("mode",))
            state["requestParametersList"].clear()
            self.assertEqual(call.request_parameters, ("mode",))
            with self.assertRaises(FrozenInstanceError): call.action = "other"

    def test_null_empty_and_nonempty_keys_and_both_translation_flags(self):
        reader = self.reader(); oid = reader.node_ids[0]
        for key in (None, "", " ", "10"):
            for active in (False, True):
                for enabled in (False, True):
                    call = reader.prepare_current(oid, self.fields(), database_location="location", pdr_active=active,
                        translate_results_with_pdr=enabled, table_row_key=key)
                    self.assertEqual(call.table_key, key if key else None)
                    self.assertIs(call.translate_results, active and enabled)

    def test_missing_failed_or_old_state_cannot_prepare_a_call(self):
        reader = self.reader(); oid = reader.node_ids[0]
        for edit in ({"hasError": True}, {"hasError": None}, {"hasError": 0},
                     {"requestParametersList": None}, {"requestParametersList": ()},
                     {"requestParametersList": [object()]}, {source._CALLS[oid][1]: ""}):
            with self.subTest(edit=edit), self.assertRaises(ValueError):
                reader.prepare_current(oid, {**self.fields(), **edit}, database_location="location", pdr_active=False)
        for oid in (None, [], "unknown"):
            with self.assertRaisesRegex(ValueError, "node-unsupported"):
                reader.prepare_current(oid, self.fields(), database_location="location", pdr_active=False)

    def test_filters_and_bad_flag_types_are_not_interpreted_as_psm_defaults(self):
        reader = self.reader(); oid = reader.node_ids[0]
        for options in ({"pdr_active": 1}, {"pdr_active": False, "translate_results_with_pdr": 0},
                        {"pdr_active": False, "table_row_key": 10},
                        {"pdr_active": False, "result_filter": []},
                        {"pdr_active": False, "result_filter": (".*",)}):
            with self.assertRaises(ValueError):
                reader.prepare_current(oid, self.fields(), database_location="location", **options)

    def test_failed_or_partial_reply_never_reuses_a_prior_success(self):
        reader = self.reader(); valid = [PsmSourceResponseValue("1", "source label")]
        before = reader.complete_current(valid, execution_succeeded=True)
        for success in (False, None, 1, "true"):
            with self.assertRaisesRegex(ValueError, "failed-or-unknown"):
                reader.complete_current(valid, execution_succeeded=success)
        for values in (None, [], (), [None], [valid[0], None],
                       [PsmSourceResponseValue("bad", "bad", mcd_value_present=False)]):
            with self.assertRaises(ValueError): reader.complete_current(values, execution_succeeded=True)
        valid.clear()
        self.assertEqual(before.coded_values, ("1",))
        self.assertEqual(reader.complete_current([PsmSourceResponseValue("2", "new")], execution_succeeded=True).coded_values, ("2",))

    def test_original_artifact_identity_and_method_bindings_are_required(self):
        with patch.object(source, "inspect_psm_flow") as parse:
            with self.assertRaisesRegex(ValueError, "fingerprint"):
                source.PsmRollerSourceExecution(b"guide", b"runtime", b"wrong")
            parse.assert_not_called()
        changes = [lambda j: j.update(entityOID="other"), lambda j: j.update(classes=[]),
                   lambda j: j["classes"][0]["class"]["methods"][0].update(codeSha256="wrong")]
        for change in changes:
            with self.assertRaises(ValueError): self.reader(script_change=change)
        with self.assertRaisesRegex(ValueError, "guide-binding"):
            self.reader(guide_change=lambda j: j["classes"][0]["class"]["methods"].pop())

    def layer(self):
        return PsmRollerLayerReferences("source-location", "source-variant", 1, tuple(
            (name, PsmRollerServiceReferences(service, "source-document", 2, 3, 4, 5)) for name, service in (
                ("RollenmodusStartRoutine", "start-source-service"),
                ("RollenmodusRequestRoutineResults", "result-source-service"),
                ("RollenmodusStopRoutine", "stop-source-service"))))

    def test_guide_call_layer_reference_and_selected_text_join_to_exact_source_requests(self):
        reader, evaluator, layer = self.reader(), self.evaluator(), self.layer()
        for oid, (action, field, _) in source._CALLS.items():
            for mode, text in roller._MODE_SOURCE_TEXT.items():
                state = self.fields(); state["requestParametersList"] = [text] if action == "start" else []
                call = reader.prepare_current(oid, state, database_location=layer.database_access_key, pdr_active=False)
                expected = bytes((0x31, {"start": 1, "stop": 2, "result": 3}[action], 0, 10))
                if action == "start": expected += bytes((mode,))
                self.assertEqual(reader.encode_source_request(call, layer=layer, evaluator=evaluator), expected)

    def test_changed_layer_service_table_key_or_stale_parameters_cannot_encode(self):
        reader, evaluator, layer = self.reader(), self.evaluator(), self.layer()
        for oid, (action, field, _) in source._CALLS.items():
            state = self.fields(); state["requestParametersList"] = [roller._MODE_SOURCE_TEXT[0]] if action == "start" else []
            for change, options in (({field: "wrong service"}, {}), ({}, {"database_location": "other"}),
                                    ({}, {"table_row_key": "10"}),
                                    ({"requestParametersList": [] if action == "start" else ["stale mode"]}, {})):
                call = reader.prepare_current(oid, {**state, **change}, pdr_active=False,
                    **{"database_location": layer.database_access_key, **options})
                with self.assertRaises(ValueError): reader.encode_source_request(call, layer=layer, evaluator=evaluator)
        with self.assertRaises(ValueError): reader.encode_source_request(None, layer=layer, evaluator=evaluator)

    def test_call_snapshot_rejects_mutable_parameters_and_wrong_node_action(self):
        oid = next(iter(source._CALLS))
        for params, action, flag in ((["mutable"], "start", False), ((), "stop", False), ((), "start", 1)):
            with self.assertRaisesRegex(ValueError, "snapshot-invalid"):
                source.PsmSourceServiceCall(oid, action, "location", "service", params, None, flag)


if __name__ == "__main__":
    unittest.main()
