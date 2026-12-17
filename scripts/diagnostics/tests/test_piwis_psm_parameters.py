import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_parameters as source
from scripts.diagnostics.piwis_psm_table import PsmSourceRequestTable, PsmSourceTableRow, PsmSourceTableValue


class PiwisPsmParameterTests(unittest.TestCase):
    def test_shared_request_table_is_read_directly_and_kept_as_the_current_model(self):
        table = PsmSourceRequestTable((PsmSourceTableRow(PsmSourceTableValue("mode", "choice")), "unused bad row"))
        fields = {**self.fields(), "dataModel": table}
        result = self.reader().apply(source._PREPARE, fields)
        self.assertEqual(result["requestParametersList"], ["choice"])
        self.assertIs(result["dataModel"], table)
        self.assertIs(fields["dataModel"], table)

    def test_shared_table_mutation_invalidates_old_preparation_before_encoding(self):
        reader = self.reader(); value = PsmSourceTableValue("mode", "choice")
        table = PsmSourceRequestTable((PsmSourceTableRow(value),))
        fields = reader.apply(source._PREPARE, {**self.fields(), "dataModel": table})
        evaluator = object.__new__(source.PsmRollerSourceEvaluator)
        with patch.object(source.PsmRollerSourceEvaluator, "encode_start_selection", return_value=b"fixture") as encode:
            self.assertEqual(reader.encode_prepared_start(fields, evaluator=evaluator), b"fixture")
            value.screen_value = "changed"
            with self.assertRaisesRegex(ValueError, "unmatched"): reader.encode_prepared_start(fields, evaluator=evaluator)
            self.assertEqual(fields["requestParametersList"], ["choice"])
            self.assertEqual(encode.call_count, 1)
            fields = reader.apply(source._PREPARE, fields)
            self.assertEqual(reader.encode_prepared_start(fields, evaluator=evaluator), b"fixture")
            encode.assert_called_with("changed")

    def test_bad_shared_holder_keeps_old_values_and_empty_shared_table_is_empty(self):
        reader = self.reader()
        for row in (None, "bad", PsmSourceTableRow(None)):
            fields = {**self.fields(), "dataModel": PsmSourceRequestTable((row,))}
            result = reader.apply(source._PREPARE, fields)
            self.assertTrue(result["hasError"])
            self.assertIs(result["requestParametersList"], fields["requestParametersList"])
        result = reader.apply(source._PREPARE, {**self.fields(), "dataModel": PsmSourceRequestTable(())})
        self.assertEqual(result["requestParametersList"], [])

    def test_corrupted_mutable_shared_value_fails_instead_of_reusing_old_parameters(self):
        reader = self.reader(); value = PsmSourceTableValue("mode", "choice")
        fields = {**self.fields(), "dataModel": PsmSourceRequestTable((PsmSourceTableRow(value),))}
        value.screen_value = object()
        result = reader.apply(source._PREPARE, fields)
        self.assertTrue(result["hasError"])
        self.assertIs(result["requestParametersList"], fields["requestParametersList"])

    def reader(self, bad=False):
        nodes = [{"oid": oid, "nodeType": 12, "methodName": "m_" + oid} for oid in source._METHODS]
        methods = [{"name": "m_" + oid, "codeSha256": "changed" if bad else digest}
                   for oid, digest in source._METHODS.items()]
        with patch.object(source, "inspect_psm_flow", return_value={"model": {"nodes": nodes}}), \
                patch.object(source, "inspect_compilation", return_value={"classes": [{"class": {"methods": methods}}]}):
            return source.PsmRollerSourceParameters(b"synthetic flow", b"synthetic runtime")

    def fields(self, rows=(), error=False):
        old = [None, "old", object()]
        return dict(dataModel=source.PsmSourceSelectionTable(rows), requestParametersList=old,
                    alias=old, hasError=error, strCtsName="fixture")

    def test_both_clear_nodes_allocate_a_fresh_list_and_preserve_aliases(self):
        reader = self.reader(); fields = self.fields(error=True)
        for node in source._CLEAR:
            first, second = reader.apply(node, fields), reader.apply(node, fields)
            self.assertEqual(first["requestParametersList"], [])
            self.assertIsNot(first["requestParametersList"], second["requestParametersList"])
            self.assertIs(first["alias"], fields["requestParametersList"])
            self.assertIs(first["hasError"], True)
        self.assertEqual(len(fields["requestParametersList"]), 3)

    def test_source_reads_only_first_origin_text_and_does_not_collect_other_rows(self):
        reader = self.reader(); fields = self.fields((source.PsmSourceSelectionValue("完整原厂原文"), "bad later row"))
        result = reader.apply(source._PREPARE, fields)
        self.assertEqual(result["requestParametersList"], ["完整原厂原文"])
        self.assertIs(result["alias"], fields["requestParametersList"])
        self.assertIs(result["hasError"], False)
        self.assertIsNot(result["requestParametersList"], fields["requestParametersList"])

    def test_empty_table_null_empty_and_whitespace_text_retain_source_distinctions(self):
        reader = self.reader()
        self.assertEqual(reader.apply(source._PREPARE, self.fields())["requestParametersList"], [])
        for text in (None, "", " "):
            result = reader.apply(source._PREPARE, self.fields((source.PsmSourceSelectionValue(text),)))
            self.assertEqual(result["requestParametersList"], [text])
            self.assertIs(result["hasError"], False)

    def test_bad_first_holder_or_missing_screen_keeps_prior_list_and_sets_error(self):
        reader = self.reader()
        for first in (None, "bad holder", object(), source.PsmSourceSelectionValue("x", False)):
            fields = self.fields((first, source.PsmSourceSelectionValue("unused")))
            result = reader.apply(source._PREPARE, fields)
            self.assertIs(result["requestParametersList"], fields["requestParametersList"])
            self.assertIs(result["hasError"], True)
            self.assertIs(fields["hasError"], False)
        fields = self.fields(); fields["requestParametersList"] = None
        fields["dataModel"] = None
        self.assertIsNone(reader.apply(source._PREPARE, fields)["requestParametersList"])

    def test_uninitialized_or_wrong_table_is_a_source_error_not_an_empty_selection(self):
        reader = self.reader()
        for value in (None, [], {}, object()):
            fields = {**self.fields(), "dataModel": value}
            result = reader.apply(source._PREPARE, fields)
            self.assertIs(result["hasError"], True)
            self.assertIs(result["requestParametersList"], fields["requestParametersList"])

    def test_success_does_not_reset_prior_error_or_modify_input(self):
        reader = self.reader(); fields = self.fields((source.PsmSourceSelectionValue("x"),), error=True)
        before = dict(fields)
        result = reader.apply(source._PREPARE, fields)
        self.assertIs(result["hasError"], True)
        self.assertEqual(fields, before)
        result["requestParametersList"].clear()
        self.assertEqual(len(fields["requestParametersList"]), 3)

    def test_incomplete_or_custom_state_and_unsupported_nodes_are_rejected(self):
        reader = self.reader(); fields = self.fields()
        class Custom(dict): pass
        for bad in (None, [], Custom(fields), {**fields, 1: None}, {**fields, "hasError": 1},
                    {**fields, "requestParametersList": "bad"}, *[{k: v for k, v in fields.items() if k != name}
                    for name in ("dataModel", "hasError", "strCtsName", "requestParametersList")]):
            with self.subTest(kind=type(bad)), self.assertRaises(ValueError):
                reader.apply(source._PREPARE, bad)
        for oid in (None, 1, "unknown"):
            with self.assertRaisesRegex(ValueError, "unsupported"):
                reader.apply(oid, fields)
        for value in (42, True, [], {}):
            with self.assertRaises(ValueError): source.PsmSourceSelectionValue(value)
        with self.assertRaises(ValueError): source.PsmSourceSelectionTable([])

    def test_source_drift_and_wrong_workflow_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "source-binding"):
            self.reader(bad=True)
        with patch.object(source, "inspect_compilation") as decode, self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceParameters(b"changed", b"changed")
        decode.assert_not_called()

    def test_prepared_start_rejects_error_and_stale_current_choice_before_encoding(self):
        reader = self.reader()
        evaluator = object.__new__(source.PsmRollerSourceEvaluator)
        good = reader.apply(source._PREPARE, self.fields((source.PsmSourceSelectionValue("choice"),)))
        with patch.object(source.PsmRollerSourceEvaluator, "encode_start_selection", return_value=b"synthetic") as encode:
            self.assertEqual(reader.encode_prepared_start(good, evaluator=evaluator), b"synthetic")
            encode.assert_called_once_with("choice")
            encode.reset_mock()
            for bad in ({**good, "hasError": True}, {**good, "hasError": 0},
                        {**good, "dataModel": source.PsmSourceSelectionTable((source.PsmSourceSelectionValue("changed"),))},
                        {**good, "dataModel": None}, {**good, "requestParametersList": []},
                        {**good, "requestParametersList": [None]}):
                with self.assertRaises(ValueError): reader.encode_prepared_start(bad, evaluator=evaluator)
            failed = reader.apply(source._PREPARE, {**good, "dataModel": None})
            self.assertEqual(failed["requestParametersList"], ["choice"])
            with self.assertRaisesRegex(ValueError, "unconfirmed"):
                reader.encode_prepared_start(failed, evaluator=evaluator)
            with self.assertRaisesRegex(ValueError, "evaluator-required"):
                reader.encode_prepared_start(good, evaluator=object())
            encode.assert_not_called()


if __name__ == "__main__":
    unittest.main()
