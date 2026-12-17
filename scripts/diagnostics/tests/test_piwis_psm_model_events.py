"""Source notification inbox/dispatch with explicit synthetic engine graphs."""
import dataclasses
import unittest
from types import SimpleNamespace

from scripts.diagnostics.piwis_psm_dispatch import PsmSourceExecutionGroup, PsmSourceLaneWait
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def waiting_main():
    source, initial = fixture()
    source._nodes['call']['nodeType'] = 2
    source._nodes['main-effect'] = dict(oid='main-effect', nodeType=4, oidNext='main-end',
        shouldStartAsynchronously=False, isIgnored=False, ignoreCodeMutex=False)
    source._calls['main-effect'] = 'Scc_explicit_model_effect'
    original = source.start
    def start(fields, *, root_oid):
        lane = original(fields, root_oid=root_oid)
        lane._decisions.on_evaluate = None
        def snapshot(oid, state, **kwargs):
            lane._decisions._events[oid].consume()
            if lane._decisions.on_evaluate is not None:
                lane._decisions.on_evaluate()
            return SimpleNamespace(kind='branch' if state['hasError'] else 'wait', next_oid='main-effect')
        lane._decisions.snapshot = snapshot
        lane._decisions.complete_decision_snapshot = lambda snapshot: None
        return lane
    source.start = start
    group = PsmSourceExecutionGroup(source, dict(initial.fields, hasError=False))
    assert group.advance('main') == PsmSourceLaneWait('call', 'decision')
    return source, group


class PiwisPsmModelEventTests(unittest.TestCase):
    def test_waiting_main_gets_notification_and_uses_latest_fields_without_executing_effect(self):
        _, group = waiting_main()
        group.update_fields({'hasError': True, 'count': 8})
        self.assertIsNone(group.dispatch_model_change('main'))
        group.notify_data_model_changed()
        self.assertIn('main', group.status['pending_model_change_roots'])
        group.update_fields({'hasError': False, 'count': 9})
        self.assertEqual(group.dispatch_model_change('main'), PsmSourceLaneWait('call', 'decision'))
        self.assertEqual(group.status['owned_operations'], 0)
        group.update_fields({'hasError': True, 'count': 10})
        self.assertIsNone(group.dispatch_model_change('main'))
        group.notify_data_model_changed()
        operation = group.dispatch_model_change('main')
        self.assertEqual(operation.node_oid, 'main-effect')
        self.assertEqual(group.fields['count'], 10)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertIsNone(group.dispatch_model_change('main'))
        self.assertEqual(group.status['owned_operations'], 1)

    def test_main_events_before_start_or_during_call_do_not_start_or_acknowledge_work(self):
        _, group = fixture()
        group.notify_data_model_changed()
        self.assertIsNone(group.dispatch_model_change('main'))
        self.assertEqual(group._lanes['main'].trace, ())
        operation = group.advance('main')
        group.notify_data_model_changed()
        self.assertIsNone(group.dispatch_model_change('main'))
        self.assertIs(group.advance('main'), operation)
        self.assertEqual(group.status['owned_operations'], 1)

    def test_busy_guard_updates_history_without_queuing_guard_event(self):
        _, group = fixture()
        operation = group.advance('guard-0')
        group.notify_data_model_changed()
        self.assertEqual(group._lanes['guard-0']._guard_history.state['updates'], 1)
        self.assertNotIn('guard-0', group.status['pending_model_change_roots'])
        self.assertFalse(group._lanes['guard-0']._guards.consume_data_model_changed('guard-0'))
        self.assertIs(group.advance('guard-0'), operation)

    def test_only_pending_events_coalesce_and_active_handling_keeps_the_next_notification(self):
        _, group = fixture()
        group.notify_data_model_changed()
        first = group._pending_model_changes['main']
        group.notify_data_model_changed()
        self.assertIs(group._pending_model_changes['main'], first)
        self.assertIs(group.take_model_change('main'), first)
        group.notify_data_model_changed()
        second = group._pending_model_changes['main']
        self.assertIsNot(second, first)
        group.notify_data_model_changed()
        self.assertIs(group._pending_model_changes['main'], second)
        group.complete_model_change('main', first, handled=True)
        self.assertIs(group.take_model_change('main'), second)
        group.complete_model_change('main', second, handled=True)
        self.assertNotIn('main', group.status['pending_model_change_roots'])

    def test_foreign_cloned_duplicate_and_invalid_acknowledgements_keep_event_ownership(self):
        _, group = fixture()
        _, other = fixture()
        group.notify_data_model_changed(); other.notify_data_model_changed()
        event = group.take_model_change('main'); foreign = other.take_model_change('main')
        for root, value, handled in [('guard-0', event, True), ('main', dataclasses.replace(event), True),
                                     ('main', foreign, True), ('main', event, 1)]:
            with self.subTest(root=root), self.assertRaises(ValueError):
                group.complete_model_change(root, value, handled=handled)
            self.assertIsNone(group.status['source_failure'])
        with self.assertRaises(ValueError):
            group.take_model_change('main')
        group.complete_model_change('main', event, handled=True)
        with self.assertRaises(ValueError):
            group.complete_model_change('main', event, handled=True)

    def test_prepared_activation_defers_delivery_then_current_action_position_discards_event(self):
        _, group = fixture()
        start = group.prepare_guard_start('guard-0')
        group.notify_data_model_changed()
        queued = group._pending_model_changes['guard-0']
        self.assertIsNone(group.dispatch_model_change('guard-0'))
        self.assertIs(group._pending_model_changes['guard-0'], queued)
        group.activate_guard_start('guard-0', start)
        self.assertIsNone(group.dispatch_model_change('guard-0'))
        self.assertNotIn('guard-0', group.status['pending_model_change_roots'])
        self.assertEqual(group.status['owned_operations'], 0)
        self.assertEqual(group.advance('guard-0').node_oid, 'action-0')

    def test_unresolved_async_guard_child_defers_event_until_known_return(self):
        source, group = fixture()
        source._nodes['action-0']['shouldStartAsynchronously'] = True
        operation = group.advance('guard-0')
        group.invoke('guard-0', operation, 'complete', field_updates={}, execution_succeeded=True)
        self.assertIsNone(group.advance('guard-0'))
        group.update_fields({'hasError': False}); group.notify_data_model_changed()
        group.update_fields({'hasError': True}); group.notify_data_model_changed()
        queued = group._pending_model_changes['guard-0']
        self.assertIsNone(group.dispatch_model_change('guard-0'))
        self.assertIs(group._pending_model_changes['guard-0'], queued)
        group.invoke('guard-0', operation, 'finish_async', field_updates={}, execution_succeeded=True)
        fresh = group.dispatch_model_change('guard-0')
        self.assertIsNot(fresh, operation)
        self.assertEqual(fresh.node_oid, 'action-0')
        self.assertIs(group._lanes['guard-0']._decisions._events, group._decision_events)

    def test_notification_during_evaluation_remains_queued_after_the_current_event(self):
        _, group = waiting_main()
        group.update_fields({'hasError': True}); group.notify_data_model_changed()
        first = group._pending_model_changes['main']
        group._lanes['main']._decisions.on_evaluate = group.notify_data_model_changed
        operation = group.dispatch_model_change('main')
        self.assertEqual(operation.node_oid, 'main-effect')
        self.assertIsNot(group._pending_model_changes['main'], first)
        self.assertIsNone(group.dispatch_model_change('main'))
        self.assertEqual(group.status['owned_operations'], 1)

    def test_unknown_or_failed_event_handling_retains_event_and_freezes_other_work(self):
        _, group = fixture()
        group.notify_data_model_changed(); event = group.take_model_change('main')
        group.complete_model_change('main', event, handled=False)
        self.assertEqual(group.status['source_failure']['reason'], 'model-change-handler-unknown')
        self.assertEqual(group.status['active_model_change_roots'], ('main',))
        with self.assertRaises(ValueError):
            group.complete_model_change('main', event, handled=True)
        _, group = waiting_main()
        group.notify_data_model_changed()
        def fail(*args, **kwargs):
            raise RuntimeError('explicit model event evaluation failure')
        group._lanes['main']._decisions.snapshot = fail
        with self.assertRaises(RuntimeError):
            group.dispatch_model_change('main')
        self.assertEqual(group.status['source_failure']['phase'], 'advance')
        self.assertEqual(group.status['active_model_change_roots'], ('main',))
