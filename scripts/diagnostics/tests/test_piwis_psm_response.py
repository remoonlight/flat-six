"""Public synthetic cases; original Java/source-string checks remain local."""
from dataclasses import FrozenInstanceError
import hashlib
import unittest
from unittest.mock import patch
from types import SimpleNamespace

from scripts.diagnostics import piwis_psm_response as source
from scripts.diagnostics import piwis_psm_roller as roller
from scripts.diagnostics.tests.test_piwis_psm_roller import constraint_fixture
from scripts.diagnostics.piwis_psm_presentation import PsmSourceText
from scripts.diagnostics.piwis_psm_dispatch import PsmRollerSourceDispatch, PsmSourceExecutionLane


class PiwisPsmResponseTests(unittest.TestCase):
    def setUp(self):
        self.labels = {key: {"text": f"source label {key} "} for role, ids in roller._LABEL_IDS.items()
                       if role != "mode" for key in ids.values()}
        self.compilation = {
            "entityOID": "Scc_X5ET4SO341EEFFBF381",
            "fullyQualifiedClassName": "ctspackage.Scc_X5ET4SO341KEFFBF381",
            "classes": [{"class": {"name": "ctspackage/Scc_X5ET4SO341KEFFBF381", "methods": [
                {"name": source._METHOD, "codeSha256": source._METHOD_SHA256}]}}],
        }
        self.records = {role: constraint_fixture(ranges) for role, ranges in {
            "mode": [(2, 253)], "start": [(0, 0), (5, 6), (8, 255)],
            "stop": [(0, 0), (5, 255)], "result": [(5, 6), (8, 255)],
        }.items()}
        self.workflow, self.config = b"synthetic guide", b"synthetic config"
        with patch.dict(roller._CONSTRAINT_SOURCES, {k: hashlib.sha256(v).hexdigest() for k, v in self.records.items()}), \
                patch.multiple(roller, SOURCE_FLOW_SHA256=hashlib.sha256(self.workflow).hexdigest(),
                               SOURCE_CONFIG_SHA256=hashlib.sha256(self.config).hexdigest()):
            self.evaluator = roller.PsmRollerSourceEvaluator(self.records, workflow=self.workflow, config=self.config)

    def reader(self):
        with patch.multiple(source, _SCRIPT_SHA256=hashlib.sha256(b"script").hexdigest(),
                            _UNICODE_INDEX_SHA256=hashlib.sha256(b"index").hexdigest(),
                            _UNICODE_DATA_SHA256=hashlib.sha256(b"data").hexdigest()), \
                patch.object(source, "inspect_compilation", return_value=self.compilation), \
                patch.object(source, "inflated", side_effect=lambda x: x), \
                patch.object(source, "string_table", return_value=self.labels):
            return source.PsmRollerSourceResponses(b"script", unicode_index_gz=b"index", unicode_data_gz=b"data")

    def test_complete_reply_keeps_order_nulls_and_freezes_input(self):
        rows = [source.PsmSourceResponseValue("coded", "origin"),
                source.PsmSourceResponseValue(None, None),
                source.PsmSourceResponseValue("", "not present", physical_value_present=False)]
        snapshot = self.reader().read_current(rows)
        rows.clear()
        self.assertEqual(snapshot.coded_values, ("coded", None, ""))
        self.assertEqual(snapshot.origin_texts, ("origin", None, None))
        with self.assertRaises(FrozenInstanceError): snapshot.coded_values = ()

    def test_invalid_response_has_no_partial_or_cached_result(self):
        reader = self.reader(); good = source.PsmSourceResponseValue("current", "current text")
        prior = reader.read_current([good])
        class CustomList(list): pass
        for values in (None, [], (), {}, "bad", CustomList([good]), [None], ["wrong"],
                       [good, None], [good, source.PsmSourceResponseValue("bad", "bad", mcd_value_present=False)]):
            with self.subTest(values=values), self.assertRaises(ValueError): reader.read_current(values)
            self.assertEqual(prior.coded_values, ("current",))
        self.assertEqual(reader.read_current([good]), prior)
        self.assertFalse(hasattr(reader, "last_reply"))

    def test_snapshot_rejects_non_string_values_and_non_boolean_presence(self):
        for args in ((1, "x"), ("x", []), ("x", "y", 1), ("x", "y", True, 0)):
            with self.subTest(args=args), self.assertRaises(ValueError): source.PsmSourceResponseValue(*args)

    def test_each_legal_status_uses_its_exact_text_and_result_context(self):
        reader = self.reader()
        for action, control in (("start", 1), ("stop", 2), ("result", 3)):
            for status, label in roller._LABEL_IDS[action].items():
                for first in ((True, False) if action == "result" else (None,)):
                    text = self.labels[label]["text"]
                    result = reader.evaluate_current(action, bytes((0x71, control, 0, 10, status)),
                        [source.PsmSourceResponseValue("opaque coded representation", text)],
                        evaluator=self.evaluator, first_request=first)
                    self.assertEqual(result.origin_text, text)
                    self.assertEqual(result.decision.reply.status_code, status)
                    self.assertEqual(result.coded_text, "opaque coded representation")
                    if action == "result":
                        self.assertEqual(result.decision.source_step, 1 if status == 1 else
                                         4 if first else 2 if status == 2 else 3)
                    else:
                        self.assertIs(result.decision.source_has_error, status not in (1, 2))

    def test_mismatched_missing_or_extra_source_text_cannot_become_current_reply(self):
        reader = self.reader(); text = self.labels[roller._LABEL_IDS["start"][1]]["text"]
        valid = source.PsmSourceResponseValue(None, text)
        for rows in ([source.PsmSourceResponseValue("1", t)] for t in (None, "", text.strip(), text.upper(),
                     self.labels[roller._LABEL_IDS["stop"][1]]["text"])):
            with self.assertRaisesRegex(ValueError, "text-mismatch"):
                reader.evaluate_current("start", bytes.fromhex("7101000a01"), rows, evaluator=self.evaluator)
        for rows in ([valid, valid], [source.PsmSourceResponseValue("1", text, physical_value_present=False)]):
            with self.assertRaises(ValueError):
                reader.evaluate_current("start", bytes.fromhex("7101000a01"), rows, evaluator=self.evaluator)

    def test_bad_pdu_context_or_evaluator_cannot_reuse_valid_text(self):
        reader = self.reader(); rows = [source.PsmSourceResponseValue("1", self.labels[1131688387]["text"])]
        for payload in (b"", bytes.fromhex("7101000a"), bytes.fromhex("7101000a0100"),
                        bytes.fromhex("7101000a00"), bytes.fromhex("7102000a01"), bytes.fromhex("7f3178")):
            with self.assertRaises(ValueError):
                reader.evaluate_current("start", payload, rows, evaluator=self.evaluator)
        for action, first in (("start", True), ("result", None)):
            with self.assertRaises(ValueError):
                reader.evaluate_current(action, bytes.fromhex("7101000a01"), rows,
                                        evaluator=self.evaluator, first_request=first)
        with self.assertRaisesRegex(ValueError, "evaluator-required"):
            reader.evaluate_current("start", bytes.fromhex("7101000a01"), rows, evaluator=object())

    def test_changed_source_is_rejected_before_parsing(self):
        with patch.object(source, "inspect_compilation") as decode:
            for script, index, data in ((b"bad", b"index", b"data"), (None, b"index", b"data")):
                with self.assertRaisesRegex(ValueError, "fingerprint"):
                    source.PsmRollerSourceResponses(script, unicode_index_gz=index, unicode_data_gz=data)
            decode.assert_not_called()

    def test_missing_class_method_or_labels_and_wrong_identity_rejected(self):
        for key, changed in (("entityOID", "wrong"), ("fullyQualifiedClassName", "wrong"), ("classes", [])):
            with patch.dict(self.compilation, {key: changed}), self.assertRaises(ValueError): self.reader()
        method = self.compilation["classes"][0]["class"]["methods"][0]
        with patch.dict(method, {"codeSha256": "changed"}), self.assertRaisesRegex(ValueError, "method"): self.reader()
        for bad in ({}, {1131688387: {"text": ""}}, {1131688387: {"text": None}}):
            with patch.object(self, "labels", bad), self.assertRaisesRegex(ValueError, "label-missing"): self.reader()

    def actions(self):
        reader = object.__new__(source.PsmRollerSourceReplyActions)
        reader._responses, reader._evaluator = self.reader(), self.evaluator
        return reader

    def guide_fields(self, action, text, **changes):
        labels = {name: self.labels[roller._LABEL_IDS[action][code]]["text"]
                  for name, code in source._GUIDE_LABELS[action]}
        return {**labels, "hasError": True, "step": 27, "firstReqRoutine": False,
                "l10nFirstServiceResult": PsmSourceText(text), "marker": {}, **changes}

    def test_qualified_actions_change_only_the_source_field_and_keep_current_text_identity(self):
        reader = self.actions()
        for oid, (action, _) in source._GUIDE_ACTIONS.items():
            for status, label in roller._LABEL_IDS[action].items():
                for first in (False, True):
                    for prior_error in (False, True):
                        text = self.labels[label]["text"]
                        fields = self.guide_fields(action, text, firstReqRoutine=first, hasError=prior_error)
                        out = reader.apply_current(oid, fields,
                            payload=bytes((0x71, {"start": 1, "stop": 2, "result": 3}[action], 0, 10, status)),
                            values=[source.PsmSourceResponseValue(None, text)])
                        field = "step" if action == "result" else "hasError"
                        expected = (1 if status == 1 else 4 if first else 2 if status == 2 else 3) \
                            if action == "result" else status not in (1, 2)
                        self.assertEqual(out[field], expected)
                        self.assertEqual({k: v for k, v in out.items() if k != field},
                                         {k: v for k, v in fields.items() if k != field})
                        self.assertIs(out["l10nFirstServiceResult"], fields["l10nFirstServiceResult"])
                        self.assertIs(out["marker"], fields["marker"])
                        self.assertEqual(fields["step"], 27); self.assertIs(fields["hasError"], prior_error)

    def test_mutated_labels_or_old_guide_text_cannot_be_substituted_for_current_reply(self):
        reader = self.actions()
        for oid, (action, _) in source._GUIDE_ACTIONS.items():
            text = self.labels[roller._LABEL_IDS[action][1]]["text"]
            payload = bytes((0x71, {"start": 1, "stop": 2, "result": 3}[action], 0, 10, 1))
            values = [source.PsmSourceResponseValue("current", text)]
            for name, _ in source._GUIDE_LABELS[action]:
                for bad in (None, "", text.upper(), "altered configuration"):
                    fields = self.guide_fields(action, text, **{name: bad})
                    with self.assertRaisesRegex(ValueError, "configuration-mismatch"):
                        reader.apply_current(oid, fields, payload=payload, values=values)
                    self.assertIs(fields["hasError"], True); self.assertEqual(fields["step"], 27)
            for old in (None, text, PsmSourceText(None), PsmSourceText("old text")):
                fields = self.guide_fields(action, text, l10nFirstServiceResult=old)
                with self.assertRaisesRegex(ValueError, "current-guide-text"):
                    reader.apply_current(oid, fields, payload=payload, values=values)

    def test_failed_reply_is_atomic_and_no_result_cache_is_used(self):
        reader = self.actions(); oid = "UKN_XNS40DFJ41K35C81D8BB"
        text = self.labels[roller._LABEL_IDS["start"][1]]["text"]
        fields = self.guide_fields("start", text); before = dict(fields)
        for payload, values in ((b"", [source.PsmSourceResponseValue(None, text)]),
                                (bytes.fromhex("7102000a01"), [source.PsmSourceResponseValue(None, text)]),
                                (bytes.fromhex("7101000a01"), []),
                                (bytes.fromhex("7101000a01"), [source.PsmSourceResponseValue(None, "old")])):
            with self.assertRaises(ValueError): reader.apply_current(oid, fields, payload=payload, values=values)
            self.assertEqual(fields, before)
        self.assertFalse(hasattr(reader, "last_reply"))

    def test_result_uses_current_first_flag_and_rejects_unknown_state(self):
        reader = self.actions(); oid = "UKN_X7S40DFJ41IT5C81D8BB"
        text = self.labels[roller._LABEL_IDS["result"][2]]["text"]
        for changes in ({"firstReqRoutine": None}, {"firstReqRoutine": 1}, {"hasError": None},
                        {"step": True}, {"step": 2**31}):
            with self.assertRaises(ValueError): reader.apply_current(oid, self.guide_fields("result", text, **changes),
                payload=bytes.fromhex("7103000a02"), values=[source.PsmSourceResponseValue(None, text)])

    def test_action_constructor_checks_all_three_original_methods_and_nodes(self):
        responses = self.reader()
        model = {"model": {"nodes": [dict(oid=oid, nodeType=12) for oid in source._GUIDE_ACTIONS]}}
        compiled = {"classes": [{"class": {"methods": [dict(name="m_" + oid, codeSha256=digest)
                      for oid, (_, digest) in source._GUIDE_ACTIONS.items()]}}]}
        with patch.object(source, "inspect_psm_flow", return_value=model), \
                patch.object(source, "inspect_compilation", return_value=compiled):
            reader = source.PsmRollerSourceReplyActions(b"workflow", b"runtime", responses=responses, evaluator=self.evaluator)
            self.assertEqual(set(reader.action_ids), set(source._GUIDE_ACTIONS))
            for key, bad in (("nodeType", 10),):
                with patch.dict(model["model"]["nodes"][0], {key: bad}), self.assertRaisesRegex(ValueError, "source-binding"):
                    source.PsmRollerSourceReplyActions(b"workflow", b"runtime", responses=responses, evaluator=self.evaluator)
            with patch.dict(compiled["classes"][0]["class"]["methods"][0], {"codeSha256": "changed"}), \
                    self.assertRaisesRegex(ValueError, "source-binding"):
                source.PsmRollerSourceReplyActions(b"workflow", b"runtime", responses=responses, evaluator=self.evaluator)
            with self.assertRaisesRegex(ValueError, "source-readers-required"):
                source.PsmRollerSourceReplyActions(b"workflow", b"runtime", responses=object(), evaluator=self.evaluator)

    def reply_lane(self, oid, fields):
        dispatch = object.__new__(PsmRollerSourceDispatch)
        dispatch._nodes = {oid: dict(nodeType=12, shouldStartAsynchronously=False), "end": dict(nodeType=1)}
        dispatch._calls = {}; dispatch._fields = {name: "Ljava/lang/Object;" for name in fields}
        dispatch._fields.update(hasError="Z", step="I", firstReqRoutine="Z")
        navigation = SimpleNamespace(standard_navigation=lambda oid: SimpleNamespace(next_oid="end", leaving_decision_oid=None))
        return PsmSourceExecutionLane(dispatch, fields, oid, navigation, None)

    def test_lane_acknowledges_only_owned_action_once_with_matching_current_reply(self):
        oid = "UKN_XNS40DFJ41K35C81D8BB"; text = self.labels[roller._LABEL_IDS["start"][1]]["text"]
        lane = self.reply_lane(oid, self.guide_fields("start", text)); operation = lane.advance(); reader = self.actions()
        lane.apply_reply_action(operation, source=reader, payload=bytes.fromhex("7101000a01"),
                                values=[source.PsmSourceResponseValue(None, text)])
        self.assertIs(lane.fields["hasError"], False); self.assertIsNone(lane.advance())
        self.assertEqual(lane.source_end_node, "end")
        with patch.object(reader, "apply_current") as apply, self.assertRaisesRegex(ValueError, "stale-or-foreign"):
            lane.apply_reply_action(operation, source=reader, payload=b"", values=[])
        apply.assert_not_called()

    def test_lane_mismatch_stops_without_applying_fields_and_rejects_late_valid_result(self):
        oid = "UKN_XNS40DFJ41K35C81D8BB"; text = self.labels[roller._LABEL_IDS["start"][1]]["text"]
        lane = self.reply_lane(oid, self.guide_fields("start", text)); operation = lane.advance(); reader = self.actions()
        before = lane.fields
        with self.assertRaises(ValueError): lane.apply_reply_action(operation, source=reader, payload=b"", values=[])
        self.assertEqual(lane.fields, before); self.assertEqual(lane.trace, ())
        self.assertEqual(lane.interrupted, "reply-action-failed-or-unknown"); self.assertIsNone(lane.advance())
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
            lane.apply_reply_action(operation, source=reader, payload=bytes.fromhex("7101000a01"),
                                   values=[source.PsmSourceResponseValue(None, text)])


if __name__ == "__main__":
    unittest.main()
