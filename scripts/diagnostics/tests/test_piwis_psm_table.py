import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_table as source
from scripts.diagnostics import piwis_psm_parameters as parameters


class PiwisPsmTableTests(unittest.TestCase):
    def reader(self, bad=False):
        nodes = [{"oid": oid, "nodeType": 12, "methodName": "m_" + oid} for oid in source._METHODS]
        methods = [{"name": "m_" + oid, "codeSha256": "changed" if bad else digest}
                   for oid, digest in source._METHODS.items()]
        with patch.object(source, "inspect_psm_flow", return_value={"model": {"nodes": nodes}}), \
                patch.object(source, "inspect_compilation", return_value={"classes": [{"class": {"methods": methods}}]}):
            return source.PsmRollerSourceTable(b"fixture", b"fixture")

    def row(self, name, text="choice"):
        return source.PsmSourceTableRow(source.PsmSourceTableValue(name, text))

    def test_initialization_replaces_list_skips_null_slots_and_preserves_names_and_text(self):
        old = [object()]
        fields = dict(valueObjectsList=old, alias=old, noEntryPlaceholder=" -- ", hasError=True)
        result = self.reader().apply(source._INITIALIZE, fields, request_parameters=(
            source.PsmSourceDBParameter("mode"), None, source.PsmSourceDBParameter(None),
            source.PsmSourceDBParameter("")))
        self.assertEqual([(v.short_name, v.screen_value, v.display_text) for v in result["valueObjectsList"]],
                         [("mode", " -- ", ""), (None, " -- ", ""), ("", " -- ", "")])
        self.assertIs(result["alias"], old)
        self.assertIs(fields["valueObjectsList"], old)
        self.assertIs(result["hasError"], True)

    def test_binding_appends_db_parameters_and_changes_only_first_matching_row(self):
        first, duplicate, unrelated = self.row("mode"), self.row("mode"), self.row("other")
        parameter = source.PsmSourceDBParameter("mode")
        values = [source.PsmSourceTableValue("mode", " -- ")]
        fields = dict(valueObjectsList=values, dataModel=source.PsmSourceRequestTable((first, duplicate, unrelated)))
        result = self.reader().apply(source._BIND, fields, request_parameters=(None, parameter))
        self.assertIs(result["valueObjectsList"], values)
        self.assertIs(values[-1], parameter)
        self.assertIs(first.request_parameter, parameter)
        self.assertIs(first.evaluate_writeable, False)
        for row in (duplicate, unrelated):
            self.assertIsNone(row.request_parameter)
            self.assertIs(row.evaluate_writeable, True)

    def test_repeated_parameter_overwrites_first_holder_without_deduplicating_mixed_list(self):
        row = self.row("mode"); first, second = (source.PsmSourceDBParameter("mode") for _ in range(2))
        values = []
        result = self.reader().apply(source._BIND, dict(valueObjectsList=values,
            dataModel=source.PsmSourceRequestTable((row, row))), request_parameters=(first, second))
        self.assertEqual(result["valueObjectsList"], [first, second])
        self.assertIs(row.request_parameter, second)

    def test_empty_and_null_slots_do_not_access_missing_list_or_bad_rows(self):
        for slots in ((), (None, None)):
            self.reader().apply(source._BIND, dict(dataModel=source.PsmSourceRequestTable((object(),))),
                                request_parameters=slots)
        self.reader().apply(source._BIND, dict(valueObjectsList=[], dataModel=source.PsmSourceRequestTable(())),
                            request_parameters=(source.PsmSourceDBParameter(None),))

    def test_failure_exposes_partial_changes_and_never_sets_a_success_or_error_flag(self):
        row = self.row("A"); values = []
        first, second = source.PsmSourceDBParameter("A"), source.PsmSourceDBParameter("B")
        fields = dict(valueObjectsList=values, dataModel=source.PsmSourceRequestTable((row, None)), hasError=False)
        with self.assertRaises(source.PsmSourceTableActionError) as caught:
            self.reader().apply(source._BIND, fields, request_parameters=(first, second))
        self.assertIs(row.request_parameter, first)
        self.assertEqual(values, [first, second])
        self.assertIs(caught.exception.state["hasError"], False)
        with self.assertRaises(source.PsmSourceTableActionError) as caught:
            self.reader().apply(source._INITIALIZE, dict(noEntryPlaceholder=None), request_parameters=(first, object()))
        self.assertEqual(len(caught.exception.state["valueObjectsList"]), 1)
        self.assertIsNone(caught.exception.state["valueObjectsList"][0].screen_value)

    def test_source_null_name_fails_only_when_a_row_is_accessed_and_retains_prior_append(self):
        for row in (None, object(), source.PsmSourceTableRow(None), self.row("A")):
            values = []; parameter = source.PsmSourceDBParameter(None)
            with self.assertRaises(source.PsmSourceTableActionError):
                self.reader().apply(source._BIND, dict(valueObjectsList=values,
                    dataModel=source.PsmSourceRequestTable((row,))), request_parameters=(parameter,))
            self.assertEqual(values, [parameter])

    def test_parameter_snapshot_bridge_preserves_first_row_and_invalid_later_rows(self):
        row = self.row("mode", "source text")
        later = self.row("unused")
        later.value.screen_value = object()
        table = source.PsmSourceRequestTable((row, None, later))
        snapshot = table.selection_snapshot()
        row.value.screen_value = "changed"
        self.assertEqual(snapshot.rows[0], parameters.PsmSourceSelectionValue("source text"))
        self.assertIsNone(snapshot.rows[1])
        self.assertIs(snapshot.rows[2], later)

    def test_state_and_snapshot_types_and_source_drift_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "source-binding"):
            self.reader(bad=True)
        with patch.object(source, "inspect_compilation") as read, self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceTable(b"changed", b"changed")
        read.assert_not_called()
        for value in (True, 42, [], {}):
            with self.assertRaises(ValueError): source.PsmSourceDBParameter(value)
            with self.assertRaises(ValueError): source.PsmSourceTableValue("name", value)
        for bad in (None, [], {1: None}):
            with self.assertRaises(ValueError): self.reader().apply(source._BIND, bad, request_parameters=())
        with self.assertRaisesRegex(ValueError, "unsupported"):
            self.reader().apply("unknown", {}, request_parameters=())
        with self.assertRaisesRegex(ValueError, "lookup-required"):
            self.reader().apply(source._INITIALIZE, {}, request_parameters=[])
        with self.assertRaises(ValueError): source.PsmSourceRequestTable([])


if __name__ == "__main__":
    unittest.main()
