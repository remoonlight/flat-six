import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_presentation as source
from scripts.diagnostics.piwis_psm_table import PsmSourceRequestTable, PsmSourceTableRow, PsmSourceTableValue
from scripts.diagnostics.piwis_psm_initial import PsmSourceButtonState


class PiwisPsmPresentationTests(unittest.TestCase):
    def reader(self, bad=False):
        nodes = [{"oid": oid, "nodeType": 8 if oid in source._TRIGGERS else 12, "methodName": "m_" + oid}
                 for oid in source._METHODS]
        methods = [{"name": "m_" + oid, "codeSha256": "changed" if bad else digest}
                   for oid, digest in source._METHODS.items()]
        with patch.object(source, "inspect_psm_flow", return_value={"model": {"nodes": nodes}}), \
                patch.object(source, "inspect_compilation", return_value={"classes": [{"class": {"methods": methods}}]}):
            return source.PsmRollerSourcePresentation(b"fixture", b"fixture")

    def fields(self):
        buttons = {name: source.PsmSourceActionItem(selected=True) for name in ("f8ActionItem", "f11ActionItem", "f12ActionItem")}
        context = source.PsmSourcePresentationContext(
            dict(zip(("F8", "F11", "F12"), buttons.values())), True, "old", "old-icon")
        return dict(**buttons, context=context, finishFlag=False, hasError=True, routineRunning=False,
                    firstReqRoutine=True, noEntryPlaceholder="--", dataModel=PsmSourceRequestTable((
                        PsmSourceTableRow(PsmSourceTableValue("mode", "source selection")),)),
                    hasCellChanged=PsmSourceButtonState(True), terminate=False, errorMapFileName="error.xml",
                    srcRollenmodus="roller", srcAborted="aborted", srcExecuted="executed", rcFinish="finish",
                    srcStart="start", srcStop="stop", srcRoutineFinished="finished", srcAblaufVerlassen="leaving",
                    strIconStopFileName="stop-icon", descriptionLoadText11015="description",
                    serviceRollenModusStop="stop-service", arrErrStrPlaceHolder=[""] * 6)

    def apply(self, oid, fields=None, **kwargs):
        return self.reader().apply(oid, fields or self.fields(), resource_texts={
            "aborted": source.PsmSourceText("source aborted text"), "executed": source.PsmSourceText("source executed text")}, **kwargs)

    def test_all_complete_presentation_actions_have_current_inputs_and_preserve_source_boundaries(self):
        reader = self.reader()
        for oid in reader.action_ids:
            with self.subTest(oid=oid):
                fields = self.fields()
                result = self.apply(oid, fields, platform_files={"/cts-config/error.xml": "/source/platform/error.xml"})
                self.assertIsNot(result, fields)
                self.assertNotIn("safeStopped", result)
                self.assertNotIn("sessionQualified", result)
        self.assertEqual(len(reader.action_ids), 15)
        self.assertEqual(len(reader.trigger_ids), 4)

    def test_exit_request_changes_guide_flags_without_stopping_routine(self):
        fields = self.fields(); fields["routineRunning"] = True
        result = self.apply("UKN_X5V40DFJ414S5C81D8BB", fields)
        self.assertIs(result["finishFlag"], True)
        self.assertIs(result["routineRunning"], True)
        self.assertIs(fields["f12ActionItem"].selected, False)
        self.assertIs(fields["finishFlag"], False)

    def test_function_initialization_binds_current_context_buttons_and_source_column_spec(self):
        fields = self.fields()
        result = self.apply("UKN_X6U40DFJ41NK5C81D8BB", fields)
        self.assertEqual(fields["context"].function_bar_resets, 1)
        self.assertIs(result["f8ActionItem"], fields["context"].function_items["F8"])
        for name in ("f8ActionItem", "f11ActionItem", "f12ActionItem"):
            self.assertIs(result[name].enabled, False)
        self.assertEqual(result["columnWidths"], (2500, 5500, 2000))
        self.assertEqual(result["columnProperties"], ["l10nEcuName", "l10nScreenValue", "l10nUnit"])
        self.assertEqual(result["dataModel"], ())
        self.assertIs(result["firstReqRoutine"], True)

    def test_cell_change_reads_exact_first_origin_text_and_short_circuits_start_label(self):
        fields = self.fields(); fields.pop("srcStart")
        fields["dataModel"].rows[0].value.screen_value = "--"
        result = self.apply("UKN_XLU40DFJ41PQ5C81D8BB", fields)
        self.assertIs(result["f8ActionItem"].enabled, False)
        fields["srcStart"] = "start"
        for text in ("", " ", " --", "-- ", "choice"):
            fields["dataModel"].rows[0].value.screen_value = text
            result = self.apply("UKN_XLU40DFJ41PQ5C81D8BB", fields)
            self.assertIs(result["f8ActionItem"].enabled, True)
            self.assertEqual(result["f8ActionItem"].label, "start")
        fields["dataModel"].rows[0].value.screen_value = None
        with self.assertRaisesRegex(source.PsmSourcePresentationError, "origin-text-null"):
            self.apply("UKN_XLU40DFJ41PQ5C81D8BB", fields)

    def test_failed_resource_lookup_keeps_partial_changes_and_does_not_finish_action(self):
        fields = self.fields()
        with self.assertRaises(source.PsmSourcePresentationError) as caught:
            self.reader().apply("UKN_X7S40DFJ410U5C81D8BB", fields)
        self.assertIs(caught.exception.state["firstReqRoutine"], False)
        self.assertEqual(caught.exception.state["valueAsStringResource"], "roller")
        self.assertNotIn("bStartInsertData", caught.exception.state)
        self.assertIs(fields["f8ActionItem"].enabled, True)

    def test_stop_error_updates_only_error_slot_after_explicit_text_lookup(self):
        fields = self.fields(); original = fields["arrErrStrPlaceHolder"]
        result = self.apply("UKN_XNS40DFJ41595C81D8BB", fields)
        self.assertIs(result["arrErrStrPlaceHolder"], original)
        self.assertEqual(original, ["", "stop-service", "", "", "", ""])
        self.assertIs(result["bActivateErrorHandler"], True)
        self.assertEqual(result["errorMessage"], "routineResultError")
        self.assertIs(result["hasError"], True)

    def test_context_reset_is_not_a_termination_or_stop_confirmation(self):
        fields = self.fields(); fields["routineRunning"] = True
        result = self.apply("UKN_X6U40DFJ413H5C81D8BB", fields)
        self.assertIs(result["context"].must_terminate_cts, False)
        self.assertIs(result["routineRunning"], True)
        result = self.apply("UKN_XOR40DFJ415S5C81D8BB", fields)
        self.assertIs(result["hasError"], False)
        self.assertIs(result["routineRunning"], True)
        self.assertIsNone(result["context"].sub_description_icon)

    def test_trigger_truth_tables_and_source_short_circuit(self):
        reader = self.reader()
        for oid, name in source._TRIGGERS.items():
            for selected in (False, True):
                fields = self.fields(); fields[name].selected = selected
                for terminate in (False, True):
                    fields["terminate"] = terminate
                    self.assertIs(reader.evaluate_trigger(oid, fields), selected and (name != "hasCellChanged" or not terminate))
                if not selected:
                    fields.pop("terminate")
                    self.assertIs(reader.evaluate_trigger(oid, fields), False)
        fields = self.fields(); fields["terminate"] = 1
        with self.assertRaises(ValueError): reader.evaluate_trigger("UKN_XLU40DFJ41UQ5C81D8BB", fields)

    def test_source_drift_types_and_unknown_nodes_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "source-binding"): self.reader(bad=True)
        with patch.object(source, "inspect_compilation") as read, self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourcePresentation(b"changed", b"changed")
        read.assert_not_called()
        reader = self.reader()
        for bad in (None, [], {1: True}):
            with self.assertRaises(ValueError): reader.apply(reader.action_ids[0], bad)
        with self.assertRaises(ValueError): reader.apply("unknown", {})
        with self.assertRaises(ValueError): reader.evaluate_trigger("unknown", {})
        with self.assertRaises(ValueError): source.PsmSourceActionItem(selected=1)
        with self.assertRaises(ValueError): source.PsmSourceText([])
        for kwargs in ({"function_items": []}, {"function_items": {1: None}},
                       {"function_items": {"F8": object()}}, {"must_terminate_cts": 1},
                       {"function_bar_resets": True}, {"function_bar_resets": -1}):
            with self.assertRaises(ValueError): source.PsmSourcePresentationContext(**kwargs)


if __name__ == "__main__":
    unittest.main()
