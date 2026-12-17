import hashlib
import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_session as source


class PiwisPsmSessionTests(unittest.TestCase):
    def reader(self, bad=False):
        digests = {"_SCRIPT": hashlib.sha256(b"entry").hexdigest(), "_WRAPPER": hashlib.sha256(b"wrapper").hexdigest(),
                   "_DATATYPES": hashlib.sha256(b"datatypes").hexdigest()}
        compiled = [dict(fullyQualifiedClassName=cls, classes=[{"class": {"methods": [
            {"name": name, "codeSha256": "changed" if bad else digest}]}}])
            for cls, name, digest in (
                ("ctspackage.CTc_X8R40DFJ413M5C81D8BB", source._ROOT_PARAMETER, source._ROOT_HASH),
                ("ctspackage.Scc_XO59R0P341C3FFBF381", source._WRAPPER_PARAMETER, source._WRAPPER_HASH),
                ("ctspackage.Scc_XB4AUUL14139FFBF381", source._ENTRY_METHOD, source._ENTRY_HASH))]
        with patch.multiple(source, **digests), patch.object(source, "inspect_psm_flow"), \
                patch.object(source, "inspect_compilation", side_effect=compiled):
            return source.PsmRollerSourceSession(b"flow", b"runtime", wrapper_script=b"wrapper",
                entry_script=b"entry", datatypes_jar=b"datatypes")

    def fields(self, context=True):
        return dict(ecuData=source.PsmSourceEcu("old-location", "old-link", "old-name"),
                    isEcuPresent=True, l10nEcuName="previous-name", useContextLocation=context,
                    contextAttributes={source._LOCATION_KEY: "context-location"}, hasError=False)

    def observations(self, **kwargs):
        defaults = dict(context_ecu=source.PsmSourceEcu("new-location", "new-link", "new-name"), blocked=False,
                        enter_returned=True, runtime_link_exists=True, extended_session_property="OK")
        return source.PsmSourceModeObservations(**{**defaults, **kwargs})

    def test_source_success_updates_context_and_returns_only_an_offline_snapshot(self):
        fields = self.fields(); result = self.reader().apply_entry(fields, observations=self.observations())
        self.assertIs(result.fields["isEcuPresent"], True)
        self.assertEqual(result.fields["l10nEcuName"], "new-name")
        self.assertIs(result.fields["contextAttributes"], fields["contextAttributes"])
        self.assertEqual(fields["contextAttributes"][source._LOCATION_KEY], "new-location")
        self.assertEqual(source.PsmRollerSourceSession.complete_source_entry(result),
                         source.PsmSourceEntrySnapshot("new-location", "new-link", "new-name", "OK"))
        self.assertNotIn("sessionQualified", result.fields)
        self.assertNotIn("vehicleExecutionEnabled", result.fields)
        self.assertEqual(result.operations.count("enter-mode"), 1)

    def test_false_entry_can_leave_source_present_true_but_project_rejects_it(self):
        result = self.reader().apply_entry(self.fields(), observations=self.observations(enter_returned=False))
        self.assertIs(result.helper_returned, False)
        self.assertIs(result.fields["isEcuPresent"], True)
        self.assertIn("cleanup-release", result.operations)
        self.assertIn("cleanup-remove", result.operations)
        with self.assertRaisesRegex(ValueError, "incomplete"):
            self.reader().complete_source_entry(result)

    def test_swallowed_registration_failure_retains_helper_true_and_is_never_accepted(self):
        for failures in (("enter-group",), ("available-group",), ("enter-group", "available-group")):
            result = self.reader().apply_entry(self.fields(), observations=self.observations(failures=failures))
            self.assertIs(result.helper_returned, True)
            self.assertIs(result.fields["isEcuPresent"], True)
            self.assertTrue(result.caught_errors)
            with self.assertRaises(ValueError): self.reader().complete_source_entry(result)

    def test_cleanup_release_failure_still_attempts_remove_without_retrying_entry(self):
        for failure in ("cleanup-reserve", "cleanup-view-mode", "cleanup-release"):
            result = self.reader().apply_entry(self.fields(), observations=self.observations(
                enter_returned=False, failures=(failure,)))
            self.assertIn("cleanup-remove", result.operations)
            self.assertIn("cleanup:" + failure, result.caught_errors)
            self.assertEqual(result.operations.count("enter-mode"), 1)
        result = self.reader().apply_entry(self.fields(), observations=self.observations(
            enter_returned=False, failures=("cleanup-resolve",)))
        self.assertNotIn("cleanup-remove", result.operations)
        self.assertIn("helper:cleanup-resolve", result.caught_errors)

    def test_second_location_read_failure_prevents_cleanup_and_cannot_reuse_prior_success(self):
        reader = self.reader()
        good = reader.apply_entry(self.fields(), observations=self.observations())
        reader.complete_source_entry(good)
        result = reader.apply_entry(self.fields(), observations=self.observations(
            enter_returned=False, failures=("cleanup-location",)))
        self.assertIn("cleanup-location", result.operations)
        self.assertNotIn("cleanup-resolve", result.operations)
        self.assertIs(result.fields["hasError"], False)
        self.assertIs(result.fields["isEcuPresent"], True)
        with self.assertRaises(ValueError): reader.complete_source_entry(result)
        self.assertEqual(good.caught_errors, ())

    def test_unavailable_result_still_updates_source_name_and_context_without_becoming_complete(self):
        result = self.reader().apply_entry(self.fields(), observations=self.observations(runtime_link_exists=False))
        self.assertIs(result.fields["isEcuPresent"], False)
        self.assertEqual(result.fields["l10nEcuName"], "new-name")
        self.assertEqual(result.fields["contextAttributes"][source._LOCATION_KEY], "new-location")
        with self.assertRaises(ValueError): self.reader().complete_source_entry(result)

    def test_property_comparison_is_exact_and_missing_or_failed_query_is_unavailable(self):
        for kwargs in ({"runtime_link_exists": False}, {"extended_session_property": None},
                       {"extended_session_property": "ok"}, {"extended_session_property": "OK "},
                       {"failures": ("link-get",)}, {"failures": ("property-get",)}):
            result = self.reader().apply_entry(self.fields(), observations=self.observations(**kwargs))
            self.assertIs(result.fields["isEcuPresent"], False)
            with self.assertRaises(ValueError): self.reader().complete_source_entry(result)

    def test_blocked_source_group_still_attempts_entry_but_cannot_complete_project_result(self):
        result = self.reader().apply_entry(self.fields(), observations=self.observations(blocked=True))
        self.assertIn("enter-mode", result.operations)
        self.assertIs(result.fields["isEcuPresent"], True)
        with self.assertRaises(ValueError): self.reader().complete_source_entry(result)

    def test_direct_ecu_ignores_context_and_original_missing_ecu_forces_context_lookup(self):
        fields = self.fields(context=False)
        result = self.reader().apply_entry(fields, observations=self.observations(context_ecu=None,
            failures=("context-read", "resolve-ecu")))
        self.assertNotIn("context-read", result.operations)
        self.assertIs(result.fields["ecuData"], fields["ecuData"])
        self.assertEqual(result.fields["l10nEcuName"], "old-name")
        fields["ecuData"] = None
        result = self.reader().apply_entry(fields, observations=self.observations())
        self.assertIn("context-read", result.operations)
        self.assertEqual(result.fields["ecuData"].short_name, "new-link")

    def test_null_resolution_bad_context_and_partial_global_failures_keep_source_state(self):
        for kwargs in ({"context_ecu": None}, {"failures": ("context-read",)}, {"failures": ("mcd-get",)}):
            result = self.reader().apply_entry(self.fields(), observations=self.observations(**kwargs))
            self.assertIs(result.fields["isEcuPresent"], False)
            self.assertEqual(result.fields["l10nEcuName"], "previous-name")
            self.assertIsNone(result.helper_returned)
        fields = self.fields(); fields["contextAttributes"][source._LOCATION_KEY] = 42
        result = self.reader().apply_entry(fields, observations=self.observations())
        self.assertEqual(result.caught_errors, ("global:context-location-cast",))
        self.assertNotIn("resolve-ecu", result.operations)
        result = self.reader().apply_entry(self.fields(), observations=self.observations(failures=("context-write",)))
        self.assertIs(result.fields["isEcuPresent"], True)
        self.assertEqual(result.fields["l10nEcuName"], "new-name")
        self.assertEqual(result.fields["contextAttributes"][source._LOCATION_KEY], "context-location")
        with self.assertRaises(ValueError): self.reader().complete_source_entry(result)

    def test_root_preparation_uses_pinned_context_location_default_and_rejects_prior_error(self):
        guide = dict(hasError=False, ecuData=None, l10nEcuName="name")
        context = {source._LOCATION_KEY: "location"}
        prepared = self.reader().prepare_psm_entry(guide, context_attributes=context, initial_ecu_name=None)
        self.assertIsNone(prepared["l10nEcuName"])
        self.assertIs(prepared["useContextLocation"], True)
        self.assertIs(prepared["contextAttributes"], context)
        for bad in ({**guide, "hasError": True}, {**guide, "hasError": 0}, {"hasError": False}):
            with self.assertRaises(ValueError): self.reader().prepare_psm_entry(bad, context_attributes=context, initial_ecu_name=None)

    def test_source_fingerprints_methods_snapshot_types_and_empty_location_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "source-method"): self.reader(bad=True)
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceSession(b"changed", b"changed", wrapper_script=b"changed",
                entry_script=b"changed", datatypes_jar=b"changed")
        for kwargs in ({"blocked": 1}, {"enter_returned": 1}, {"runtime_link_exists": None},
                       {"failures": ["enter-mode"]}, {"failures": ("unknown",)},
                       {"failures": ("enter-mode", "enter-mode")}):
            with self.assertRaises(ValueError): self.observations(**kwargs)
        for bad in (None, [], {**self.fields(), "useContextLocation": 1}, {**self.fields(), "ecuData": {}},
                    {**self.fields(), "contextAttributes": []}):
            with self.assertRaises(ValueError): self.reader().apply_entry(bad, observations=self.observations())
        result = self.reader().apply_entry(self.fields(), observations=self.observations(
            context_ecu=source.PsmSourceEcu("", "link", "name")))
        with self.assertRaisesRegex(ValueError, "unmatched"): self.reader().complete_source_entry(result)

    def test_out_name_uses_explicit_callee_initial_value_when_resolution_fails(self):
        reader = self.reader()
        prepared = reader.prepare_psm_entry(dict(hasError=False, ecuData=None, l10nEcuName="caller-old-name"),
            context_attributes={source._LOCATION_KEY: "location"}, initial_ecu_name="callee-initial-name")
        result = reader.apply_entry(prepared, observations=self.observations(context_ecu=None))
        self.assertEqual(result.fields["l10nEcuName"], "callee-initial-name")
        with self.assertRaisesRegex(ValueError, "callee-output-initial-value"):
            reader.prepare_psm_entry(dict(hasError=False, ecuData=None), context_attributes={}, initial_ecu_name=1)
        with self.assertRaisesRegex(ValueError, "result-snapshot"):
            source.PsmSourceModeResult(None, (), (), True, self.observations())


if __name__ == "__main__":
    unittest.main()
