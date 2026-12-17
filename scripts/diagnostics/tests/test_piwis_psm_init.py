import dataclasses
import unittest

from scripts.diagnostics import piwis_psm_init as source
from scripts.diagnostics.piwis_psm_session import PsmRollerSourceSession, PsmSourceEcu, PsmSourceModeObservations


class PiwisPsmInitTests(unittest.TestCase):
    def reader(self):
        # A small synthetic graph exercises orchestration independently of the
        # retained original. Original metadata/bytecode comparisons are separate.
        r = object.__new__(source.PsmRollerSourceInitialization)
        paths = [
            (source._ROOT, 9, "UKN_X1B0AP3641CVFFBF381"),
            ("UKN_X1B0AP3641CVFFBF381", 12, "UKN_X9EBDP3641IVFFBF381"),
            ("UKN_X9EBDP3641IVFFBF381", 12, "UKN_X769R0P341B9FFBF381"),
            ("UKN_X769R0P341B9FFBF381", 16, None),
            (source._ENTRY, 4, "UKN_X769R0P34178FFBF381"),
            ("UKN_X769R0P34178FFBF381", 16, None),
            ("UKN_XPKOPEQ441S7FFBF381", 12, "entry-end"),
            (source._CONFIG, 4, "UKN_X769R0P34117FFBF381"),
            ("UKN_X769R0P34117FFBF381", 16, None),
            (source._SERVICES, 4, "UKN_XO59R0P341F5FFBF381"),
            ("UKN_XO59R0P341F5FFBF381", 16, None),
            (source._DATA, 4, "UKN_XO59R0P341N3FFBF381"),
            ("UKN_XO59R0P341N3FFBF381", 16, None),
            *((name, 1, None) for name in ("entry-end", "config-end", "services-end", "data-end", "success-end")),
        ]
        r.nodes = {oid: dict(oid=oid, nodeType=kind, oidNext=nxt) for oid, kind, nxt in paths}
        r.branches = {
            "UKN_X769R0P341B9FFBF381": (source._ENTRY, source._CONFIG),
            "UKN_X769R0P34178FFBF381": (source._CONFIG, "UKN_XPKOPEQ441S7FFBF381"),
            "UKN_X769R0P34117FFBF381": ("config-end", source._SERVICES),
            "UKN_XO59R0P341F5FFBF381": ("services-end", source._DATA),
            "UKN_XO59R0P341N3FFBF381": ("data-end", "success-end"),
        }
        return r

    def fields(self, **changes):
        return {**dict(ctsName="PSM", ctsOid="cts-oid", hasError=True, l10nErrorMessage="old-error",
            ecuData=None, ecuL10nName="old-name", ctsConfigFilename="", ctsConfigMap=None,
            serviceMap=None, enableEnterDiagnosticMode=False, updateSubDescriptionOnError=True,
            updateButtonsOnError=False, serviceDataMap=None), **changes}

    def outputs(self, call, failed=False):
        values = dict(ctsConfigMap={"cfg": [1]}, serviceMap={"services": "new"},
            serviceDataMap={"data": True}, hasError=failed, l10nErrorMessage="new-error" if failed else None)
        return {k: values[k] for k in call.output_names}

    def finish(self, frame, fail_at=None):
        while (call := frame.advance()) is not None:
            frame.complete_call(call, self.outputs(call, call.node_oid == fail_at), execution_succeeded=True)
        return frame

    def entry(self, frame, **changes):
        session = object.__new__(PsmRollerSourceSession)
        obs = PsmSourceModeObservations(**{**dict(context_ecu=PsmSourceEcu("loc", "link", "name"),
            blocked=False, enter_returned=True, runtime_link_exists=True, extended_session_property="OK"), **changes})
        return frame.complete_entry(frame.advance(), session=session, observations=obs,
            context_attributes={"EcuSpecificsDBLocation": "loc"}, initial_ecu_name=None)

    def test_complete_disabled_entry_has_only_three_explicit_calls(self):
        frame = self.finish(self.reader().start(self.fields(), context=None))
        snap = frame.complete_source_initialization()
        self.assertIsNone(snap.entry)
        self.assertEqual(snap.config.entries, (("cfg", (1,)),))
        self.assertNotIn(source._ENTRY, frame.trace)
        self.assertIsNone(frame.error_stage)
        self.assertIsNone(frame.advance())

    def test_each_error_returns_at_its_stage_and_cannot_complete(self):
        for oid, stage in ((source._CONFIG, "config"), (source._SERVICES, "services"), (source._DATA, "service-data")):
            frame = self.finish(self.reader().start(self.fields(), context=None), oid)
            self.assertEqual(frame.error_stage, stage)
            self.assertEqual(frame.trace[-2], "UKN_X769R0P34117FFBF381" if stage == "config" else
                             "UKN_XO59R0P341F5FFBF381" if stage == "services" else "UKN_XO59R0P341N3FFBF381")
            with self.assertRaises(ValueError): frame.complete_source_initialization()

    def test_config_error_text_is_discarded_and_not_reported_as_new_cause(self):
        frame = self.finish(self.reader().start(self.fields(), context=None), source._CONFIG)
        self.assertEqual(frame.fields["l10nErrorMessage"], "old-error")
        self.assertEqual(frame.error_stage, "config")
        self.assertEqual(frame.return_to_psm_guide({})["l10nErrorMessage"], "old-error")

    def test_fallback_applies_to_config_call_but_not_service_data_call(self):
        for filename, cts, expected in ((None, None, "null.xml"), ("", "PSM", "PSM.xml"), (" ", "PSM", " ")):
            f = self.reader().start(self.fields(ctsConfigFilename=filename, ctsName=cts), context=None)
            call = f.advance(); self.assertEqual(call.argument_snapshot()["fileName"], expected)
            f.complete_call(call, self.outputs(call), execution_succeeded=True)
            call = f.advance(); self.assertEqual(call.argument_snapshot()["fileName"], "diff-result.xml")
            f.complete_call(call, self.outputs(call), execution_succeeded=True)
            self.assertEqual(f.advance().argument_snapshot()["fileName"], filename)

    def test_pending_calls_are_stable_but_foreign_and_old_calls_are_rejected(self):
        f = self.reader().start(self.fields(), context=None); call = f.advance()
        self.assertIs(f.advance(), call)
        other = self.reader().start(self.fields(), context=None).advance()
        for foreign in (other, dataclasses.replace(call)):
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
                f.complete_call(foreign, self.outputs(call), execution_succeeded=True)
        f.complete_call(call, self.outputs(call), execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
            f.complete_call(call, self.outputs(call), execution_succeeded=True)

    def test_outputs_are_atomic_and_require_every_current_field(self):
        f = self.reader().start(self.fields(), context=None); call = f.advance(); before = f.fields
        for out in ({}, {**self.outputs(call), "extra": 0}, {**self.outputs(call), "hasError": 1},
                    {**self.outputs(call), "l10nErrorMessage": object()}):
            with self.assertRaises(ValueError): f.complete_call(call, out, execution_succeeded=True)
            self.assertEqual(f.fields, before)
            self.assertIs(f.advance(), call)

    def test_false_unknown_and_interrupted_callbacks_never_resume_or_return(self):
        for success in (False, None, 1, "yes"):
            f = self.reader().start(self.fields(), context=None); call = f.advance()
            f.complete_call(call, {}, execution_succeeded=success)
            self.assertIsNone(f.advance())
            for operation in (lambda: f.complete_call(call, self.outputs(call), execution_succeeded=True),
                              f.complete_source_initialization, lambda: f.return_to_psm_guide({})):
                with self.assertRaises(ValueError): operation()

    def test_input_and_output_maps_are_copied_and_calls_are_immutable(self):
        data = {"nested": [1]}; f = self.reader().start(self.fields(serviceMap=data), context=None)
        data["nested"].append(2); self.assertEqual(f.fields["serviceMap"], {"nested": [1]})
        call = f.advance(); out = self.outputs(call)
        f.complete_call(call, out, execution_succeeded=True); out["ctsConfigMap"]["cfg"].append(2)
        self.assertEqual(f.fields["ctsConfigMap"], {"cfg": [1]})
        call = f.advance(); args = call.argument_snapshot(); args["serviceMap"]["nested"].append(9)
        self.assertEqual(call.argument_snapshot()["serviceMap"], {"nested": [1]})
        with self.assertRaises(dataclasses.FrozenInstanceError): call.target_oid = "changed"

    def test_mutated_private_inputs_cannot_accept_old_call_result(self):
        f = self.reader().start(self.fields(), context=None); call = f.advance(); f._state["configFilename"] = "changed"
        with self.assertRaisesRegex(ValueError, "inputs-changed"):
            f.complete_call(call, self.outputs(call), execution_succeeded=True)

    def test_entry_success_is_joined_to_wrapper_and_complete_snapshot(self):
        f = self.reader().start(self.fields(enableEnterDiagnosticMode=True), context=None)
        call = f.advance(); self.assertEqual(call.argument_snapshot()["useContextLocation"], True)
        self.assertNotIn("l10nEcuName", call.argument_snapshot())
        with self.assertRaisesRegex(ValueError, "observations-required"):
            f.complete_call(call, {}, execution_succeeded=True)
        self.entry(f); self.finish(f)
        self.assertEqual(f.complete_source_initialization().entry.database_location, "loc")

    def test_failed_entry_cannot_reuse_previous_out_name(self):
        f = self.reader().start(self.fields(enableEnterDiagnosticMode=True), context=None)
        self.entry(f, context_ecu=None); self.assertIsNone(f.advance())
        self.assertEqual(f.error_stage, "entry")
        self.assertIsNone(f.fields["ecuL10nName"])
        with self.assertRaises(ValueError): f.complete_source_initialization()

    def test_source_stale_presence_and_caught_true_helper_are_not_accepted(self):
        for changes in ({"enter_returned": False}, {"failures": ("enter-group",)}, {"blocked": True}):
            f = self.reader().start(self.fields(enableEnterDiagnosticMode=True), context=None)
            self.entry(f, **changes); self.finish(f)
            self.assertIs(f.fields["hasError"], False)
            with self.assertRaisesRegex(ValueError, "entry-unconfirmed"): f.complete_source_initialization()

    def test_root_input_mapping_creates_source_defaults_without_importing_old_outputs(self):
        guide = dict(hasError=False, strCtsName="guide", strCtsOid="oid", ecuData=None,
            strCtsConfigMap="map.xml", mapService={"old": 1}, l10nEcuName="caller-name", mapConfig={"old": 2})
        f = self.reader().from_psm_guide(guide, context=None)
        self.assertIsNone(f.fields["ecuL10nName"]); self.assertEqual(f.fields["ctsConfigMap"], {"old": 2})
        self.assertEqual(f.fields["serviceMap"], {"old": 1})
        self.assertEqual(f.fields["serviceDataMap"], {})
        for bad in ({}, {**guide, "hasError": True}):
            with self.assertRaises(ValueError): self.reader().from_psm_guide(bad, context=None)

    def test_root_inout_configuration_survives_entry_failure_and_returns_to_caller(self):
        guide = dict(hasError=False, strCtsName="guide", strCtsOid="oid", ecuData=None,
            strCtsConfigMap="map.xml", mapService={"existing-service": 1}, mapConfig={"existing-config": [2]})
        frame = self.reader().from_psm_guide(guide, context=None)
        self.entry(frame, context_ecu=None); self.finish(frame)
        returned = frame.return_to_psm_guide(guide)
        self.assertEqual(returned["mapConfig"], {"existing-config": [2]})
        self.assertEqual(returned["mapService"], {"existing-service": 1})
        self.assertTrue(returned["hasError"])

    def test_root_out_defaults_are_fresh_and_do_not_reuse_parent_service_data(self):
        old = {"old-output": [1]}
        guide = dict(hasError=False, strCtsName="guide", strCtsOid="oid", ecuData=None,
            strCtsConfigMap="map.xml", mapConfig={}, mapService={}, serviceDataMap=old,
            l10nErrorMessage="old-error", l10nEcuName="old-name")
        first = self.reader().from_psm_guide(guide, context=None)
        second = self.reader().from_psm_guide(guide, context=None)
        first._state["serviceDataMap"]["new-output"] = [2]
        self.assertEqual(second.fields["serviceDataMap"], {})
        self.assertEqual(old, {"old-output": [1]})
        self.assertIsNone(first.fields["l10nErrorMessage"])
        self.assertIsNone(first.fields["ecuL10nName"])

    def test_root_return_maps_name_and_config_but_discards_service_data(self):
        f = self.finish(self.reader().start(self.fields(), context=None))
        old = dict(serviceDataMap="unbound", l10nEcuName="old", mapConfig="old", untouched=True)
        returned = f.return_to_psm_guide(old)
        self.assertEqual(returned["serviceDataMap"], "unbound")
        self.assertEqual(returned["mapConfig"], {"cfg": [1]})
        self.assertTrue(returned["untouched"]); self.assertEqual(old["mapConfig"], "old")

    def test_null_maps_are_allocated_existing_maps_preserved_by_own_action(self):
        r = self.reader(); state = self.fields(ctsConfigMap={"a": 1}, serviceMap=None)
        changed, log = r.apply_action("UKN_X1B0AP3641CVFFBF381", state)
        self.assertIs(changed["ctsConfigMap"], state["ctsConfigMap"])
        self.assertEqual(changed["serviceMap"], {}); self.assertIsNone(state["serviceMap"])
        self.assertIsNone(log)

    def test_normal_return_without_all_maps_cannot_complete_source_initialization(self):
        f = self.reader().start(self.fields(), context=None)
        with self.assertRaises(ValueError): f.complete_source_initialization()
        while (call := f.advance()) is not None:
            outputs = self.outputs(call)
            if call.node_oid == source._DATA: outputs["serviceDataMap"] = None
            f.complete_call(call, outputs, execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "callback-results-incomplete"): f.complete_source_initialization()

    def test_complete_source_snapshot_stays_immutable_after_exported_state_changes(self):
        f = self.finish(self.reader().start(self.fields(), context=None))
        snap = f.complete_source_initialization()
        fields = f.fields; fields["ctsConfigMap"]["cfg"].append(99)
        self.assertEqual(snap.config.entries, (("cfg", (1,)),))
        with self.assertRaises(dataclasses.FrozenInstanceError): snap.entry = None

    def test_reject_incomplete_formals_cycles_nonfinite_values_and_wrong_types(self):
        cyclic = {}; cyclic["self"] = cyclic
        for fields in ({}, self.fields(hasError=1), self.fields(ecuData={}), self.fields(serviceMap=cyclic),
                       self.fields(serviceMap={"x": float("nan")}), self.fields(serviceMap={1: "bad"}),
                       self.fields(serviceMap={"x": object()})):
            with self.assertRaises(ValueError): self.reader().start(fields, context=None)
        with self.assertRaises(ValueError): source._freeze([[[[[[[[[[[[[[[[[[1]]]]]]]]]]]]]]]]]])

    def test_source_fingerprint_is_checked_before_any_wrapper_execution(self):
        from unittest.mock import patch
        with patch.object(source, "inspect_psm_flow"):
            with self.assertRaisesRegex(ValueError, "fingerprint"):
                source.PsmRollerSourceInitialization(b"flow", b"runtime", wrapper_script=b"changed")


if __name__ == "__main__":
    unittest.main()
