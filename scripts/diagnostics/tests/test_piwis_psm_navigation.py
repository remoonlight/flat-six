import dataclasses
import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_navigation as source
from scripts.diagnostics.tests import test_piwis_psm_decisions as decision_fixtures


class PiwisPsmNavigationTests(unittest.TestCase):
    def model(self):
        nodes = [
            dict(oid="outer", nodeType=2, oidNext="after"),
            dict(oid="outer-c", nodeType=3, conditionMode=1, oidNext="inner"),
            dict(oid="inner", nodeType=2, oidNext=None),
            dict(oid="inner-c", nodeType=3, conditionMode=1, oidNext="action"),
            dict(oid="action", nodeType=12, oidNext=None),
            dict(oid="jump", nodeType=7, oidNext="other-c"),
            dict(oid="other-c", nodeType=3, conditionMode=1, oidNext="action"),
            dict(oid="outside-jump", nodeType=7, oidNext="after"),
            dict(oid="after", nodeType=1, oidNext=None),
        ]
        return dict(nodes=nodes, conditionScopes=[None, "outer-c", "outer-c", "inner-c", "inner-c",
                    "inner-c", "other-c", "inner-c", None],
                    decisionNodeSequences=[["outer", "outer-c"], ["inner", "inner-c", "other-c"]])

    def reader(self, model=None):
        with patch.object(source, "inspect_psm_flow", return_value={"model": model or self.model()}):
            return source.PsmRollerSourceNavigation(b"fixture", b"fixture")

    def test_nested_terminal_action_exits_both_scopes_in_source_order(self):
        result = self.reader().standard_snapshot("action")
        self.assertEqual(result.next_oid, "after")
        self.assertEqual(result.rearm_decisions, ("inner", "outer"))
        self.assertIsNone(result.leaving_decision_oid)

    def test_explicit_next_does_not_exit_enclosing_scope(self):
        result = self.reader().standard_snapshot("inner-c")
        self.assertEqual(result.next_oid, "action")
        self.assertEqual(result.rearm_decisions, ())

    def test_continue_condition_returns_to_decision_without_rearming(self):
        model = self.model(); model["nodes"][3]["conditionMode"] = 2
        result = self.reader(model).standard_snapshot("action")
        self.assertEqual(result.next_oid, "inner")
        self.assertEqual(result.rearm_decisions, ())

    def test_jump_between_conditions_of_same_decision_does_not_leave(self):
        result = self.reader().standard_snapshot("jump")
        self.assertEqual(result.next_oid, "other-c")
        self.assertIsNone(result.leaving_decision_oid)
        self.assertEqual(result.rearm_decisions, ())

    def test_jump_outside_decision_reports_delayed_exit_effect(self):
        result = self.reader().standard_snapshot("outside-jump")
        self.assertEqual(result.next_oid, "after")
        self.assertEqual(result.leaving_decision_oid, "inner")
        self.assertEqual(result.rearm_decisions, ())
        model = self.model(); model["nodes"][7]["oidNext"] = None
        result = self.reader(model).standard_snapshot("outside-jump")
        self.assertIsNone(result.next_oid)
        self.assertEqual(result.leaving_decision_oid, "inner")

    def test_null_unscoped_successor_is_only_source_data(self):
        result = self.reader().standard_snapshot("after")
        self.assertIsNone(result.next_oid)
        self.assertEqual(result.rearm_decisions, ())
        self.assertNotIn("completed", dataclasses.asdict(result))
        with self.assertRaises(dataclasses.FrozenInstanceError): result.next_oid = "changed"

    def test_source_is_pinned_and_unknown_nodes_rejected(self):
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceNavigation(b"changed", b"changed")
        for oid in (None, 3, [], "unknown"):
            with self.assertRaisesRegex(ValueError, "unknown"):
                self.reader().standard_snapshot(oid)

    def test_bad_edges_scopes_and_owner_cycles_are_rejected(self):
        for mutation in (lambda m: m["nodes"][0].update(oidNext="missing"),
                         lambda m: m["conditionScopes"].__setitem__(4, "missing"),
                         lambda m: m["conditionScopes"].__setitem__(0, "inner-c"),
                         lambda m: m["nodes"][3].update(conditionMode=0),
                         lambda m: m["decisionNodeSequences"][0].append("inner-c")):
            model = self.model(); mutation(model)
            with self.assertRaises(ValueError): self.reader(model)

    def test_model_snapshot_does_not_follow_later_caller_mutations(self):
        model = self.model(); reader = self.reader(model)
        model["nodes"][0]["oidNext"] = None
        model["conditionScopes"][4] = None
        self.assertEqual(reader.standard_snapshot("action").next_oid, "after")

    def test_existing_one_shot_decision_now_returns_its_actual_successor(self):
        reader = decision_fixtures.PiwisPsmDecisionTests().reader()
        reader._navigation = self.reader()
        reader._modes = {"inner": 1, "outer": 1}
        reader._last = {"inner": 0, "outer": 2}
        stale = object(); reader._pending = {"outer": stale}
        result = reader.snapshot("inner", None)
        self.assertEqual((result.kind, result.next_oid, result.rearmed_decisions),
                         ("structural-next", "after", ("outer",)))
        self.assertEqual(reader._last, {"inner": -1, "outer": -1})
        self.assertNotIn("outer", reader._pending)


if __name__ == "__main__":
    unittest.main()
