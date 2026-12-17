import dataclasses
import unittest
from unittest.mock import Mock

from scripts.diagnostics.piwis_psm_guards import PsmRollerSourceGuards


class PiwisPsmGuardTests(unittest.TestCase):
    def reader(self):
        actions, presentation = Mock(), Mock()
        actions.trigger_ids = ("state",)
        presentation.trigger_ids = ("button",)
        actions.evaluate_trigger.side_effect = lambda oid, fields: fields["value"]
        presentation.evaluate_trigger.side_effect = lambda oid, fields: fields["selected"]
        reader = object.__new__(PsmRollerSourceGuards)
        reader._configure({"nodes": [dict(oid="state", nodeType=8, oidNext="action"),
            dict(oid="button", nodeType=8, oidNext="action"), dict(oid="action", nodeType=12, oidNext=None)]},
            actions, presentation)
        return reader

    def test_false_waits_and_each_snapshot_reads_the_current_value(self):
        reader = self.reader()
        for value in (False, True, False):
            snap = reader.snapshot("state", {"value": value})
            self.assertEqual((snap.must_wait, snap.next_oid), (not value, "action" if value else None))
        self.assertEqual(reader._actions.evaluate_trigger.call_count, 3)

    def test_ui_trigger_uses_presentation_reader_without_caching(self):
        reader = self.reader()
        for value in (True, False, True):
            snap = reader.snapshot("button", {"selected": value})
            self.assertEqual(snap.must_wait, not value)
        reader._actions.evaluate_trigger.assert_not_called()

    def test_event_is_consumed_before_current_predicate_even_on_error(self):
        reader = self.reader()
        self.assertTrue(reader.notify_data_model_changed("state"))
        self.assertFalse(reader.notify_data_model_changed("state"))
        with self.assertRaises(KeyError): reader.snapshot("state", {})
        self.assertFalse(reader.consume_data_model_changed("state"))

    def test_manager_termination_does_not_read_fields_or_consume_events(self):
        reader = self.reader(); reader.notify_data_model_changed("state")
        snap = reader.snapshot("state", None, manager_terminated=True)
        self.assertTrue(snap.must_wait); self.assertIsNone(snap.next_oid)
        reader._actions.evaluate_trigger.assert_not_called()
        self.assertTrue(reader.consume_data_model_changed("state"))

    def test_history_pass_preserves_caught_failure_and_normal_pass_raises(self):
        reader = self.reader(); reader.notify_data_model_changed("button")
        result = reader.condition_history_update("button", {})
        self.assertEqual((result.condition_true, result.evaluation_error), (False, "KeyError"))
        self.assertFalse(reader.consume_data_model_changed("button"))
        with self.assertRaises(KeyError): reader.snapshot("button", {})
        clean = reader.condition_history_update("button", {"selected": False})
        self.assertFalse(clean.condition_true); self.assertIsNone(clean.evaluation_error)

    def test_history_termination_retains_event_and_is_not_failure(self):
        reader = self.reader(); reader.notify_data_model_changed("button")
        result = reader.condition_history_update("button", None, manager_terminated=True)
        self.assertFalse(result.condition_true); self.assertIsNone(result.evaluation_error)
        self.assertTrue(reader.consume_data_model_changed("button"))

    def test_history_does_not_swallow_process_interrupts(self):
        reader = self.reader()
        reader._actions.evaluate_trigger.side_effect = KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt): reader.condition_history_update("state", {})

    def test_nodes_and_events_remain_separate(self):
        reader = self.reader(); reader.notify_data_model_changed("button")
        reader.snapshot("state", {"value": False})
        self.assertTrue(reader.consume_data_model_changed("button"))

    def test_notification_during_evaluation_remains_for_the_next_pass(self):
        reader = self.reader(); reader.notify_data_model_changed("state")
        def predicate(oid, fields):
            reader.notify_data_model_changed(oid)
            return False
        reader._actions.evaluate_trigger.side_effect = predicate
        self.assertTrue(reader.snapshot("state", {}).must_wait)
        self.assertTrue(reader.consume_data_model_changed("state"))

    def test_unknown_nodes_and_non_boolean_manager_state_reject(self):
        reader = self.reader()
        for oid in (None, [], 1, "action", "unknown"):
            for fn in (reader.snapshot, reader.condition_history_update):
                with self.assertRaisesRegex(ValueError, "node-unknown"): fn(oid, {})
        for flag in (None, 0, 1, "false"):
            for fn in (reader.snapshot, reader.condition_history_update):
                with self.assertRaisesRegex(ValueError, "manager-state"): fn("state", {}, manager_terminated=flag)

    def test_non_boolean_predicate_cannot_produce_ready(self):
        reader = self.reader()
        for value in (None, 0, 1, "yes"):
            with self.assertRaisesRegex(ValueError, "predicate-type"): reader.snapshot("state", {"value": value})
            self.assertFalse(reader.condition_history_update("state", {"value": value}).condition_true)

    def test_source_pin_and_exact_guard_coverage_are_required(self):
        with self.assertRaisesRegex(ValueError, "fingerprint"): PsmRollerSourceGuards(b"changed", b"changed")
        reader = self.reader(); reader._presentation.trigger_ids = ("state",)
        with self.assertRaisesRegex(ValueError, "coverage"):
            reader._configure({"nodes": [dict(oid="state", nodeType=8, oidNext=None)]}, reader._actions, reader._presentation)

    def test_snapshots_are_immutable_and_not_node_execution(self):
        snapshot = self.reader().snapshot("state", {"value": True})
        with self.assertRaises(dataclasses.FrozenInstanceError): snapshot.next_oid = "changed"
        self.assertNotIn("completed", dataclasses.asdict(snapshot))


if __name__ == "__main__":
    unittest.main()


class PiwisPsmGuardRestartHistoryTests(unittest.TestCase):
    def history(self):
        from scripts.diagnostics.piwis_psm_guards import PsmSourceGuardRestartHistory
        reader=PiwisPsmGuardTests().reader()
        return reader,PsmSourceGuardRestartHistory(reader,'state')

    def test_current_snapshot_is_not_a_history_update_and_cached_wait_keeps_successor(self):
        reader,history=self.history()
        self.assertTrue(history.cached_snapshot().must_wait)
        self.assertEqual(history.cached_snapshot().next_oid,'action')
        reader.notify_data_model_changed('state')
        current=history.current_snapshot({'value':True})
        self.assertFalse(current.must_wait)
        self.assertEqual(history.state,dict(last_condition_read=False,value_went_false=False,updates=0,triggers=0))
        self.assertFalse(reader.consume_data_model_changed('state'))

    def test_true_level_does_not_restart_without_observed_falling_edge(self):
        reader,history=self.history()
        history.about_to_start(reader.snapshot('state',{'value':True}))
        for _ in range(4):history.update({'value':True})
        self.assertIsNone(history.take_restart_snapshot({'value':True},manager_terminated=False,at_guard=True))
        self.assertEqual(history.state['triggers'],4)
        history.update({'value':False});history.update({'value':True})
        restarted=history.take_restart_snapshot({'value':True},manager_terminated=False,at_guard=True)
        self.assertIsNotNone(restarted)
        self.assertFalse(history.state['value_went_false'])
        self.assertIsNone(history.take_restart_snapshot({'value':True},manager_terminated=False,at_guard=True))

    def test_false_current_terminated_and_wrong_node_do_not_consume_edge(self):
        reader,history=self.history()
        history.about_to_start(reader.snapshot('state',{'value':True}));history.update({'value':False})
        for fields,terminated,at_guard in [({'value':False},False,True),({'value':True},True,True),({'value':True},False,False)]:
            with self.subTest(fields=fields,terminated=terminated,at_guard=at_guard):
                self.assertIsNone(history.take_restart_snapshot(fields,manager_terminated=terminated,at_guard=at_guard))
                self.assertTrue(history.state['value_went_false'])
        self.assertIsNotNone(history.take_restart_snapshot({'value':True},manager_terminated=False,at_guard=True))

    def test_source_predicate_error_is_retained_with_its_false_history_value(self):
        reader,history=self.history()
        history.about_to_start(reader.snapshot('state',{'value':True}))
        observed=history.update({})
        self.assertFalse(observed.condition_true)
        self.assertEqual(observed.evaluation_error,'KeyError')
        self.assertTrue(history.state['value_went_false'])
        previous=history.state
        with self.assertRaises(KeyError):history.current_snapshot({})
        self.assertEqual(history.state,previous)
        with self.assertRaises(KeyError):
            history.take_restart_snapshot({},manager_terminated=False,at_guard=True)
        self.assertEqual(history.state,previous)

    def test_about_to_start_false_resets_edge_and_preserves_counters(self):
        from scripts.diagnostics.piwis_psm_guards import PsmSourceGuardSnapshot
        reader,history=self.history();history.update({'value':True});history.update({'value':False})
        history.about_to_start(PsmSourceGuardSnapshot('state',True,None))
        self.assertEqual(history.state,dict(last_condition_read=False,value_went_false=False,updates=2,triggers=1))
        with self.assertRaises(ValueError):history.about_to_start(PsmSourceGuardSnapshot('button',False,'next'))
