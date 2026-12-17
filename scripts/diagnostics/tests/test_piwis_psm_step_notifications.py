"""Root/decision/jump/End steps notify; activation handoffs do not execute steps."""
from types import SimpleNamespace
import unittest

from scripts.diagnostics.piwis_psm_dispatch import PsmSourceLaneWait
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def record(group):
    events = []
    original = group.notify_data_model_changed
    def notify(**kwargs):
        root = kwargs.get('origin_root_oid')
        events.append((root, dict(group.status['source_positions'][root]) if root is not None else None))
        return original(**kwargs)
    group.notify_data_model_changed = notify
    return events


def node(oid, kind, next_oid=None):
    return dict(oid=oid, nodeType=kind, oidNext=next_oid, shouldStartAsynchronously=False)


class PiwisPsmAutomaticStepNotificationTests(unittest.TestCase):
    def test_main_root_notifies_at_prepared_call_without_executing_it(self):
        _, group = fixture(); events = record(group)
        call = group.advance('main')
        self.assertEqual(call.node_oid, 'call')
        self.assertEqual(events, [('main', dict(current='call', previous='main'))])
        self.assertEqual(group.fields['count'], 0)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(set(group.status['pending_model_change_roots']), set(group._guards))
        self.assertTrue(all(group._lanes[r]._guard_history.state['updates'] == 1 for r in group._guards))

    def test_root_then_jump_keep_separate_notification_positions(self):
        source, group = fixture(); events = record(group)
        source._nodes['main']['oidNext'] = 'jump'
        source._nodes['jump'] = node('jump', 7, 'call')
        call = group.advance('main')
        self.assertEqual(call.node_oid, 'call')
        self.assertEqual(events, [('main', dict(current='jump', previous='main')),
                                  ('main', dict(current='call', previous='jump'))])

    def test_standalone_decision_and_nested_decision_notify_on_unwind(self):
        source, group = fixture(); events = record(group)
        lane = group._lanes['main']; lane._current = 'decision-0'
        for i in range(2): source._nodes[f'decision-{i}'] = node(f'decision-{i}', 2)
        group._decisions.snapshot = lambda oid, *a, **kw: SimpleNamespace(kind='structural-next',
            next_oid='decision-1' if oid == 'decision-0' else 'call')
        call = group.advance('main')
        self.assertEqual(call.node_oid, 'call')
        self.assertEqual(events, [('main', dict(current='call', previous='decision-1'))] * 2)

    def test_waiting_decision_is_not_an_executed_step(self):
        source, group = fixture(); events = record(group)
        group._lanes['main']._current = 'decision'
        source._nodes['decision'] = node('decision', 2)
        group._decisions.snapshot = lambda *a, **kw: SimpleNamespace(kind='wait')
        self.assertEqual(group.advance('main'), PsmSourceLaneWait('decision', 'decision'))
        self.assertEqual(events, [])
        self.assertEqual(group.status['source_positions']['main']['current'], 'decision')

    def test_guard_end_notifies_once_then_waiting_restart_does_not_repeat(self):
        _, group = fixture(); events = record(group)
        action = group.advance('guard-0')
        self.assertEqual(events, [])
        group.invoke('guard-0', action, 'apply_local_action')
        self.assertEqual(events[-1][1]['current'], 'end-0')
        events.clear()
        self.assertIsNone(group.advance('guard-0'))
        self.assertEqual(events, [('guard-0', dict(current=None, previous='end-0'))])
        self.assertIsNone(group.advance('guard-0'))
        self.assertEqual(len(events), 1)

    def test_main_end_does_not_send_a_guard_terminal_notification(self):
        _, group = fixture(); events = record(group)
        call = group.advance('main')
        group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)
        events.clear()
        self.assertIsNone(group.advance('main'))
        self.assertEqual(events, [])
        self.assertEqual(group.status['source_end_roots'], ('main',))

    def test_guard_start_and_delayed_restart_move_without_a_step_notification(self):
        _, group = fixture(); events = record(group)
        start = group.prepare_guard_start('guard-0')
        group.activate_guard_start('guard-0', start)
        self.assertEqual(events, [])
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'apply_local_action'); group.advance('guard-0')
        group.update_fields({'hasError': False}); group.notify_data_model_changed(origin_root_oid='main')
        group.update_fields({'hasError': True}); group.notify_data_model_changed(origin_root_oid='main')
        events.clear()
        restart = group.prepare_guard_restart('guard-0')
        self.assertIsNotNone(restart)
        group.activate_guard_restart('guard-0', restart)
        self.assertEqual(events, [])
        self.assertEqual(group.advance('guard-0').node_oid, 'action-0')
        self.assertEqual(events, [])

    def test_dynamic_guard_start_pause_and_resume_do_not_invent_step_notifications(self):
        _, group = fixture(); events = record(group)
        start = group.prepare_guard_start('guard-0')
        group.activate_guard_start('guard-0', start, dynamic_step=True)
        self.assertEqual(group.advance('guard-0'), PsmSourceLaneWait('action-0', 'guard-step'))
        group.resume_guard_step('guard-0')
        self.assertEqual(group.advance('guard-0').node_oid, 'action-0')
        self.assertEqual(events, [])

    def test_jump_to_null_sends_terminal_notification_only_for_guard(self):
        for root in ['main', 'guard-0']:
            with self.subTest(root=root):
                source, group = fixture(); events = record(group)
                source._nodes[root]['oidNext'] = 'jump'
                source._nodes['jump'] = node('jump', 7)
                if root != 'main': group._lanes[root]._guards._nodes[root]['oidNext'] = 'jump'
                self.assertIsNone(group.advance(root))
                self.assertEqual(events, [(root, dict(current='jump', previous='main'))] if root == 'main'
                                 else [(root, dict(current=None, previous='jump'))])
                self.assertIn(root, group.status['source_end_roots'])

    def test_notification_failure_preserves_new_owned_call_and_first_failed_target(self):
        _, group = fixture()
        publish = group._publish_model_change
        def fail(root):
            if root == 'guard-1': raise RuntimeError('controlled source queue failure')
            return publish(root)
        group._publish_model_change = fail
        with self.assertRaises(RuntimeError): group.advance('main')
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(next(iter(group._owned.values()))[2].node_oid, 'call')
        self.assertEqual(group.status['source_failure']['root_oid'], 'guard-1')
        self.assertEqual(group.status['source_failure']['phase'], 'notify-data-model-changed')
        self.assertIn('guard-0', group.status['pending_model_change_roots'])
        with self.assertRaises(ValueError): group.advance('main')

    def test_invalid_jump_target_freezes_without_losing_prepared_guard_start(self):
        source, group = fixture()
        start = group.prepare_guard_start('guard-0')
        source._nodes['main']['oidNext'] = 'jump'; source._nodes['jump'] = node('jump', 7, 'missing')
        with self.assertRaises(ValueError): group.advance('main')
        self.assertEqual(group.status['source_failure']['node_oid'], 'jump')
        self.assertEqual(group.status['owned_guard_starts'], 1)
        self.assertIs(group._guard_starts[id(start)][2], start)

    def test_unbounded_structural_cycle_stops_at_existing_traversal_budget(self):
        source, group = fixture(); events = record(group)
        source._nodes['main']['oidNext'] = 'jump'; source._nodes['jump'] = node('jump', 7, 'jump')
        with self.assertRaisesRegex(ValueError, 'structural-step-budget'): group.advance('main')
        self.assertEqual(len(events), 512)
        self.assertIsNotNone(group.status['interrupted'])
        self.assertEqual(group.status['owned_operations'], 0)

