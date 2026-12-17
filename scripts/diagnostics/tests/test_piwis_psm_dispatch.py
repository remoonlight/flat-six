import dataclasses
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

from scripts.diagnostics import piwis_psm_dispatch as source
from scripts.diagnostics.piwis_psm_navigation import PsmRollerSourceNavigation
from scripts.diagnostics.piwis_psm_decisions import PsmRollerSourceDecisions
from scripts.diagnostics.piwis_psm_guards import PsmRollerSourceGuards


class PiwisPsmDispatchTests(unittest.TestCase):
    def dispatcher(self, *, asynchronous=False):
        nodes = [dict(oid="root", nodeType=9, oidNext="call"),
            dict(oid="call", nodeType=4, oidNext="decision", shouldStartAsynchronously=asynchronous),
            dict(oid="decision", nodeType=2, oidNext="end"),
            dict(oid="condition", nodeType=3, conditionMode=1, oidNext="action"),
            dict(oid="action", nodeType=12, oidNext="jump", shouldStartAsynchronously=False),
            dict(oid="jump", nodeType=7, oidNext="end"),
            dict(oid="end", nodeType=1, oidNext=None),
            dict(oid="guard", nodeType=8, oidNext="action")]
        model = dict(nodes=nodes, conditionScopes=[None, None, None, "condition", "condition", "condition", None, None],
                     decisionNodeSequences=[["decision", "condition"]])
        dispatch = object.__new__(source.PsmRollerSourceDispatch)
        dispatch._nodes = {n["oid"]: n for n in nodes}; dispatch._root = "root"
        dispatch._fields = {"hasError": "Z", "name": "Ljava/lang/String;", "count": "I"}
        dispatch._calls = {"call": "Scc_fixture"}; dispatch._local_readers = None
        decisions = object.__new__(PsmRollerSourceDecisions)
        decisions._navigation = PsmRollerSourceNavigation._from_model(model)
        decisions._nodes = dispatch._nodes; decisions._modes = {"decision": 1}; decisions._parents = {"decision": None}
        decisions._last = {"decision": -1}; decisions._pending = {}; decisions._fix = True
        decisions._partition_decisions = {"root": ("decision",), "guard": ()}
        decisions._events = {"decision": source.PsmSourceEventGate()}
        decisions.conditions = SimpleNamespace(select_next_condition=lambda oid, fields, **kw:
            dict(nodeOID="condition", nextOID="action", index=0) if fields["hasError"] else None)
        guards = object.__new__(PsmRollerSourceGuards)
        triggers = SimpleNamespace(trigger_ids=("guard",), evaluate_trigger=lambda oid, fields: fields["hasError"])
        guards._configure(model, triggers, SimpleNamespace(trigger_ids=()))
        lane = source.PsmSourceExecutionLane(dispatch, dict(hasError=True, name="old", count=0), "root", decisions, guards)
        return dispatch, lane

    def test_own_operations_wait_for_exact_current_completion_then_advance(self):
        _, lane = self.dispatcher(); call = lane.advance()
        self.assertEqual((call.node_oid, call.kind, call.target_oid), ("call", "script", "Scc_fixture"))
        self.assertIs(lane.advance(), call)
        lane.complete(call, field_updates={"name": "new"}, execution_succeeded=True)
        action = lane.advance(); self.assertEqual(action.node_oid, "action")
        lane.complete(action, field_updates={"count": 1}, execution_succeeded=True)
        self.assertIsNone(lane.advance()); self.assertEqual(lane.source_end_node, "end")
        self.assertEqual(lane.fields, dict(hasError=True, name="new", count=1))
        self.assertIn("decision", lane.trace); self.assertIn("jump", lane.trace)

    def test_false_decision_waits_without_completing_and_can_take_fresh_fields(self):
        _, lane = self.dispatcher(); call = lane.advance()
        lane.complete(call, field_updates={"hasError": False}, execution_succeeded=True)
        self.assertIsInstance(lane.advance(), source.PsmSourceLaneWait)
        lane.update_current_fields({"hasError": True})
        self.assertEqual(lane.advance().node_oid, "action")

    def test_guard_wait_has_no_effectful_operation_or_success_claim(self):
        _, lane = self.dispatcher(); lane._current = "guard"; lane._state["hasError"] = False
        wait = lane.advance(); self.assertEqual((wait.node_oid, wait.kind), ("guard", "guard"))
        self.assertIsNone(lane.source_end_node)
        lane.update_current_fields({"hasError": True}); self.assertEqual(lane.advance().node_oid, "action")

    def test_foreign_cloned_and_old_operations_cannot_complete_or_move_the_lane(self):
        _, lane = self.dispatcher(); op = lane.advance(); _, other = self.dispatcher()
        for bad in (None, dataclasses.replace(op), other.advance()):
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
                lane.complete(bad, field_updates={}, execution_succeeded=True)
        self.assertIs(lane.advance(), op)
        lane.complete(op, field_updates={}, execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
            lane.complete(op, field_updates={}, execution_succeeded=True)

    def test_unknown_results_and_interruption_do_not_replay_or_consume_the_pending_node(self):
        for success in (False, None, 1, "true"):
            _, lane = self.dispatcher(); op = lane.advance()
            lane.complete(op, field_updates={"name": "must not apply"}, execution_succeeded=success)
            self.assertIsNone(lane.advance()); self.assertEqual(lane.fields["name"], "old")
            with self.assertRaises(ValueError): lane.complete(op, field_updates={}, execution_succeeded=True)
        _, lane = self.dispatcher(); op = lane.advance(); lane.interrupt("cancelled")
        self.assertIsNone(lane.advance())
        with self.assertRaises(ValueError): lane.complete(op, field_updates={}, execution_succeeded=True)

    def test_invalid_output_is_atomic_and_does_not_acknowledge_the_operation(self):
        _, lane = self.dispatcher(); op = lane.advance()
        for values in ({"unknown": True}, {"hasError": 1}, {"name": 42}, {"count": True}, {"count": 2**31}):
            with self.assertRaises(ValueError): lane.complete(op, field_updates=values, execution_succeeded=True)
            self.assertIs(lane.advance(), op); self.assertEqual(lane.fields["name"], "old")
        with self.assertRaisesRegex(ValueError, "not-idle"): lane.update_current_fields({"hasError": False})

    def test_async_start_is_tracked_after_caller_advances_and_return_does_not_reposition(self):
        _, lane = self.dispatcher(asynchronous=True); op = lane.advance()
        lane.complete(op, field_updates={}, execution_succeeded=True)
        self.assertEqual(lane.active_async_operations, (op,))
        action = lane.advance()
        lane.finish_async(op, field_updates={"name": "returned"}, execution_succeeded=True)
        self.assertIs(lane.advance(), action); self.assertEqual(lane.fields["name"], "returned")
        self.assertEqual(lane.active_async_operations, ())
        with self.assertRaises(ValueError): lane.finish_async(op, field_updates={}, execution_succeeded=True)

    def test_source_lane_end_does_not_clear_async_child_or_prove_safe_stop(self):
        _, lane = self.dispatcher(asynchronous=True); op = lane.advance()
        lane.complete(op, field_updates={}, execution_succeeded=True); action = lane.advance()
        lane.complete(action, field_updates={}, execution_succeeded=True); self.assertIsNone(lane.advance())
        self.assertEqual(lane.source_end_node, "end"); self.assertEqual(lane.active_async_operations, (op,))
        lane.finish_async(op, field_updates={}, execution_succeeded=True)
        self.assertEqual(lane.active_async_operations, ())
        self.assertFalse(hasattr(lane, "safe_stop")); self.assertFalse(hasattr(lane, "job_succeeded"))

    def test_foreign_or_unknown_async_return_cannot_update_fields_or_release_the_child(self):
        _, lane = self.dispatcher(asynchronous=True); op = lane.advance()
        lane.complete(op, field_updates={}, execution_succeeded=True)
        with self.assertRaises(ValueError): lane.finish_async(dataclasses.replace(op), field_updates={}, execution_succeeded=True)
        lane.finish_async(op, field_updates={"name": "stale"}, execution_succeeded=None)
        self.assertEqual(lane.fields["name"], "old"); self.assertEqual(lane.active_async_operations, (op,))
        with self.assertRaises(ValueError): lane.finish_async(op, field_updates={}, execution_succeeded=True)

    def test_missing_async_token_cannot_update_fields_before_rejecting(self):
        _, lane = self.dispatcher()
        for token in (None, object(), source.PsmSourceNodeOperation("unknown", "screen", "Scr_unknown", True)):
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
                lane.finish_async(token, field_updates={"name": "must not apply"}, execution_succeeded=True)
            self.assertEqual(lane.fields["name"], "old")

    def test_local_action_uses_qualified_reader_and_acknowledges_once(self):
        dispatch, lane = self.dispatcher(); lane.complete(lane.advance(), field_updates={}, execution_succeeded=True)
        op = lane.advance(); actions = SimpleNamespace(action_ids=("action",), setup_ids=(),
            apply_action=lambda oid, fields: {**fields, "count": 9})
        dispatch._local_readers = (actions, SimpleNamespace(node_ids=()), SimpleNamespace(node_ids=()),
                                  SimpleNamespace(action_ids=()))
        lane.apply_local_action(op); self.assertEqual(lane.fields["count"], 9)
        self.assertIsNone(lane.advance())

    def test_source_and_runtime_settings_must_be_pinned(self):
        for flag in (None, 0, 1):
            with self.assertRaisesRegex(ValueError, "setting-required"):
                source.PsmRollerSourceDispatch(b"changed", b"changed", experimental_snapshot_fix=flag)
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceDispatch(b"changed", b"changed", experimental_snapshot_fix=False)

    def test_full_guide_state_is_projected_without_weakening_predicate_type_checks(self):
        context = object(); fields = dict(hasError=False, step=2, context=context, name="PSM")
        view = source.PsmRollerSourceConditions.current_state(fields)
        self.assertEqual(view, {"hasError": False, "step": 2})
        view["hasError"] = True; self.assertFalse(fields["hasError"])
        invalid = source.PsmRollerSourceConditions.current_state({**fields, "hasError": 1})
        with self.assertRaisesRegex(ValueError, "boolean-type"):
            source.PsmRollerSourceConditions._validate_state(invalid, None)


if __name__ == "__main__":
    unittest.main()


class PiwisPsmGuardLaneRestartTests(unittest.TestCase):
    def lane(self):
        from unittest.mock import Mock
        dispatch,old=PiwisPsmDispatchTests().dispatcher()
        lane=source.PsmSourceExecutionLane(dispatch,old.fields,'guard',old._decisions,old._guards)
        dispatch.start=Mock(side_effect=lambda fields,root_oid:source.PsmSourceExecutionLane(
            dispatch,fields,root_oid,old._decisions,old._guards))
        return dispatch,lane

    def finish(self,lane):
        action=lane.advance();self.assertEqual(action.node_oid,'action')
        lane.complete(action,field_updates={},execution_succeeded=True)
        self.assertIsNone(lane.advance());self.assertEqual(lane.source_end_node,'end')

    def test_ended_guard_restarts_only_after_recorded_falling_edge_and_fresh_true(self):
        dispatch,lane=self.lane();self.finish(lane)
        self.assertIsNone(lane.restart_guard(lane.fields))
        lane.record_guard_condition(dict(lane.fields,hasError=False))
        lane.record_guard_condition(lane.fields)
        next_lane=lane.restart_guard(lane.fields)
        self.assertIsNotNone(next_lane)
        self.assertIs(next_lane._decisions._events,lane._decisions._events)
        self.assertEqual(next_lane.trace,('guard',))
        self.assertEqual(next_lane.advance().node_oid,'action')
        dispatch.start.assert_called_once_with(lane.fields,root_oid='guard')
        with self.assertRaises(ValueError):lane.restart_guard(lane.fields)
        with self.assertRaises(ValueError):lane.record_guard_condition(lane.fields)

    def test_false_current_and_termination_do_not_consume_recorded_edge(self):
        dispatch,lane=self.lane();self.finish(lane)
        false_fields=dict(lane.fields,hasError=False);lane.record_guard_condition(false_fields)
        self.assertIsNone(lane.restart_guard(false_fields))
        self.assertIsNone(lane.restart_guard(lane.fields,manager_terminated=True))
        self.assertIsNotNone(lane.restart_guard(lane.fields))

    def test_active_unknown_and_unreturned_async_work_prevents_restart(self):
        for state in ('active','interrupted','async'):
            with self.subTest(state=state):
                dispatch,lane=self.lane()
                if state=='active':lane.advance()
                else:
                    self.finish(lane)
                    if state=='interrupted':lane.interrupt('unknown-call-result')
                    else:lane._async[1]=object()
                with self.assertRaises(ValueError):lane.restart_guard(lane.fields)
                dispatch.start.assert_not_called()

    def test_non_guard_root_and_incomplete_current_state_never_create_new_lane(self):
        dispatch,ordinary=PiwisPsmDispatchTests().dispatcher()
        with self.assertRaises(ValueError):ordinary.record_guard_condition(ordinary.fields)
        dispatch,lane=self.lane();self.finish(lane)
        for fields in ({},dict(lane.fields,unknown=True),dict(lane.fields,hasError=1)):
            with self.assertRaises(ValueError):lane.record_guard_condition(fields)
            with self.assertRaises(ValueError):lane.restart_guard(fields)
        dispatch.start.assert_not_called()
