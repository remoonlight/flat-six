import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_decisions as source


class PiwisPsmDecisionTests(unittest.TestCase):
    def reader(self, mode=1, fix=False):
        model = {"model": {"nodes": [
            {"nodeType": 2, "oid": "decision", "decisionType": mode, "oidNext": None},
            {"nodeType": 3, "oid": "condition", "conditionMode": 1, "oidNext": "action"},
            {"nodeType": 12, "oid": "action", "oidNext": None},
            {"nodeType": 8, "oid": "guard", "oidNext": "decision"}],
            "conditionScopes": [None, "condition", "condition", None],
            "decisionNodeSequences": [["decision", "condition"]]}}
        for node in model["model"]["nodes"]:
            node["structuralRootOID"] = "guard"
        with patch.object(source, "inspect_psm_flow", return_value=model), \
                patch.object(source, "PsmRollerSourceConditions") as conditions:
            conditions.return_value.decision_ids = ("decision",)
            reader = source.PsmRollerSourceDecisions(b"fixture", b"fixture", experimental_snapshot_fix=fix)
        reader.conditions.select_next_condition.return_value = {"nodeOID": "condition", "nextOID": "action", "index": 0}
        return reader

    def test_no_match_waits_without_successor_completion_or_rearming(self):
        reader = self.reader(); reader.conditions.select_next_condition.return_value = None
        for _ in range(3):
            result = reader.snapshot("decision", {})
            self.assertEqual(result.kind, "wait")
            self.assertIsNone(result.next_oid)
        self.assertEqual(reader._last["decision"], -1)
        with self.assertRaises(ValueError): reader.complete_decision_snapshot(result)

    def test_one_shot_mode_advances_after_exact_decision_snapshot_then_rearms(self):
        for fix in (False, True):
            reader = self.reader(fix=fix)
            branch = reader.snapshot("decision", {})
            self.assertEqual((branch.kind, branch.condition_oid, branch.next_oid), ("branch", "condition", "action"))
            self.assertEqual(reader._last["decision"], -1 if fix else 0)
            with self.assertRaisesRegex(ValueError, "outstanding"): reader.snapshot("decision", {})
            reader.complete_decision_snapshot(branch)
            result = reader.snapshot("decision", None)
            self.assertEqual(result.kind, "structural-next")
            self.assertIsNone(result.next_oid)
            self.assertEqual(reader.conditions.select_next_condition.call_count, 1)
            self.assertEqual(reader._last["decision"], -1)
            self.assertEqual(reader.snapshot("decision", {}).kind, "branch")

    def test_continuous_mode_restarts_from_first_condition_after_each_snapshot(self):
        reader = self.reader(mode=3)
        for _ in range(3):
            branch = reader.snapshot("decision", {})
            reader.conditions.select_next_condition.assert_called_with("decision", {}, after_index=-1,
                                                                       manager_terminated=False, must_terminate_cts=None)
            reader.complete_decision_snapshot(branch)

    def test_discard_keeps_original_experimental_flag_index_semantics(self):
        for fix in (False, True):
            reader = self.reader(fix=fix)
            branch = reader.snapshot("decision", {})
            reader.discard_snapshot(branch)
            self.assertEqual(reader.snapshot("decision", {}).kind, "branch" if fix else "structural-next")

    def test_old_forged_foreign_and_wait_snapshots_cannot_acknowledge_execution(self):
        reader = self.reader(); other = self.reader(); branch = reader.snapshot("decision", {})
        for bad in (None, source.PsmSourceDecisionSnapshot("decision", "branch", "condition", "action", 0),
                    other.snapshot("decision", {})):
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"): reader.complete_decision_snapshot(bad)
        reader.complete_decision_snapshot(branch)
        with self.assertRaises(ValueError): reader.complete_decision_snapshot(branch)

    def test_source_drift_unsupported_modes_and_missing_runtime_setting_fail(self):
        with self.assertRaisesRegex(ValueError, "mode-unsupported"): self.reader(mode=2)
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceDecisions(b"changed", b"changed", experimental_snapshot_fix=False)
        for bad in (None, 0, 1, "false"):
            with self.assertRaisesRegex(ValueError, "setting-required"):
                source.PsmRollerSourceDecisions(b"changed", b"changed", experimental_snapshot_fix=bad)
        with self.assertRaisesRegex(ValueError, "unsupported"): self.reader().snapshot("unknown", {})

    def test_event_gate_coalesces_without_losing_subsequent_request(self):
        gate = source.PsmSourceEventGate()
        self.assertIs(gate.consume(), False)
        self.assertIs(gate.request(), True)
        self.assertIs(gate.request(), False)
        self.assertIs(gate.request(), False)
        self.assertIs(gate.consume(), True)
        self.assertIs(gate.consume(), False)
        self.assertIs(gate.request(), True)
        self.assertIs(gate.consume(), True)

    def test_decision_selection_consumes_event_but_terminated_manager_retains_it(self):
        reader = self.reader(mode=3)
        reader.conditions.select_next_condition.return_value = None
        self.assertTrue(reader.notify_data_model_changed('decision'))
        self.assertEqual(reader.snapshot('decision', {}, manager_terminated=True).kind, 'wait')
        self.assertFalse(reader.notify_data_model_changed('decision'))
        self.assertEqual(reader.snapshot('decision', {}).kind, 'wait')
        self.assertTrue(reader.notify_data_model_changed('decision'))

    def test_mode_one_structural_next_does_not_consume_decision_event(self):
        reader = self.reader(mode=1)
        first = reader.snapshot('decision', {})
        reader.complete_decision_snapshot(first)
        self.assertTrue(reader.notify_data_model_changed('decision'))
        self.assertEqual(reader.snapshot('decision', {}).kind, 'structural-next')
        self.assertFalse(reader.notify_data_model_changed('decision'))
        next_branch = reader.snapshot('decision', {})
        self.assertEqual(next_branch.kind, 'branch')
        self.assertTrue(reader.notify_data_model_changed('decision'))

    def test_explicit_scope_exit_rearms_decision_and_invalidates_old_snapshot(self):
        reader = self.reader(); branch = reader.snapshot("decision", {})
        self.assertEqual(reader.leave_source_scope("decision", origin_oid="decision"), ("decision",))
        self.assertEqual(reader._last["decision"], -1)
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
            reader.complete_decision_snapshot(branch)
        self.assertEqual(reader.snapshot("decision", {}).kind, "branch")
        with self.assertRaisesRegex(ValueError, "origin-unknown"):
            reader.leave_source_scope("decision", origin_oid="unknown")

    def test_scope_exit_resets_only_source_parent_chain(self):
        reader = self.reader(); reader._modes.update(parent=1, unrelated=1)
        reader._parents = {"decision": "parent", "parent": None, "unrelated": None}
        reader._last.update(parent=2, unrelated=4)
        self.assertEqual(reader.leave_source_scope("decision", origin_oid="decision"), ("decision", "parent"))
        self.assertEqual(reader._last, {"decision": -1, "parent": -1, "unrelated": 4})


if __name__ == "__main__":
    unittest.main()
