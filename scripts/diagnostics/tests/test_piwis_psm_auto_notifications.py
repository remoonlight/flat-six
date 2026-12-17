"""Calculation step notifications use source positions and never execute I/O."""
from types import SimpleNamespace
import unittest

from scripts.diagnostics.piwis_psm_dispatch import PsmSourceNodeOperation
from scripts.diagnostics.piwis_psm_navigation import PsmSourceStandardNavigation
from scripts.diagnostics.piwis_psm_presentation import PsmSourcePresentationError
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def calculation_fixture(*, root='main', target='main-end'):
    source, group = fixture()
    if root == 'main':
        source._nodes['call']['nodeType'] = 12
        source._nodes['call']['oidNext'] = target
        source._local_readers[0].action_ids += ('call',)
    else:
        source._nodes['action-0']['oidNext'] = target
    notifications = []
    original = group.notify_data_model_changed
    def notify(**kwargs):
        if kwargs['origin_root_oid'] == root:
            notifications.append((root, dict(group.status['source_positions'][root])))
        return original(**kwargs)
    group.notify_data_model_changed = notify
    operation = group.advance(root)
    notifications.clear()  # Isolate the later calculation from root startup.
    return source, group, operation, notifications


class PiwisPsmAutomaticCalculationNotificationTests(unittest.TestCase):
    def test_main_calculation_prepares_but_does_not_execute_next_end_then_notifies_other_lanes(self):
        _, group, operation, notifications = calculation_fixture()
        group.invoke('main', operation, 'apply_local_action')
        self.assertEqual(notifications, [('main', dict(current='main-end', previous='call'))])
        self.assertEqual(group.status['source_end_roots'], ())
        self.assertNotIn('main-end', group._lanes['main'].trace)
        self.assertNotIn('main', group.status['pending_model_change_roots'])
        self.assertEqual(len(group.status['pending_model_change_roots']), 9)
        self.assertIsNone(group.advance('main'))
        self.assertEqual(group.status['source_end_roots'], ('main',))

    def test_guard_origin_keeps_main_pending_call_and_prepares_its_next_end(self):
        _, group, operation, notifications = calculation_fixture(root='guard-0', target='end-0')
        main = group.advance('main')
        group.invoke('guard-0', operation, 'apply_local_action')
        self.assertEqual(notifications, [('guard-0', dict(current='end-0', previous='action-0'))])
        self.assertIs(group.advance('main'), main)
        self.assertIn('main', group.status['pending_model_change_roots'])
        self.assertEqual(group.status['source_end_roots'], ())

    def test_unchanged_field_values_still_notify_and_do_not_infer_notifications_from_updates(self):
        source, group, operation, notifications = calculation_fixture()
        source._local_readers[0].apply_action = lambda oid, fields: dict(fields)
        group.update_fields({'count': 0})
        self.assertEqual(notifications, [])
        before = group.fields
        group.invoke('main', operation, 'apply_local_action')
        self.assertEqual(group.fields, before)
        self.assertEqual(len(notifications), 1)

    def test_immediate_null_successor_notifies_only_for_guard_origin(self):
        for root in ['main', 'guard-0']:
            with self.subTest(root=root):
                _, group, operation, notifications = calculation_fixture(root=root, target=None)
                group.invoke(root, operation, 'apply_local_action')
                self.assertIn(root, group.status['source_end_roots'])
                self.assertEqual(len(notifications), int(root != 'main'))

    def test_next_jump_is_not_executed_as_part_of_calculation_reposition(self):
        source, group, operation, notifications = calculation_fixture(target='jump')
        source._nodes['jump'] = dict(oid='jump', nodeType=7, oidNext=None)
        group.invoke('main', operation, 'apply_local_action')
        self.assertEqual(group.status['source_positions']['main'], dict(current='jump', previous='call'))
        self.assertEqual(group.status['source_end_roots'], ())
        self.assertEqual(len(notifications), 1)
        self.assertIsNone(group.advance('main'))
        self.assertEqual(group.status['source_end_roots'], ('main',))

    def test_nested_decision_steps_unwind_notifications_at_final_prepared_position(self):
        for root in ['main', 'guard-0']:
            for count in [1, 2, 5]:
                with self.subTest(root=root, count=count):
                    target = 'main-end' if root == 'main' else 'end-0'
                    source, group, operation, notifications = calculation_fixture(root=root, target='decision-0')
                    for i in range(count):
                        oid = f'decision-{i}'
                        source._nodes[oid] = dict(oid=oid, nodeType=2)
                    group._decisions.snapshot = lambda oid, *a, **kw: SimpleNamespace(kind='structural-next',
                        next_oid=f'decision-{int(oid.rsplit("-", 1)[1])+1}' if int(oid.rsplit('-', 1)[1])+1<count else target)
                    group.invoke(root, operation, 'apply_local_action')
                    self.assertEqual(len(notifications), count+1)
                    self.assertTrue(all(origin == root and pos['current'] == target for origin, pos in notifications))
                    self.assertEqual(group.status['source_end_roots'], ())

    def test_nested_decision_to_null_only_terminating_guard_step_notifies(self):
        for root in ['main', 'guard-0']:
            with self.subTest(root=root):
                source, group, operation, notifications = calculation_fixture(root=root, target='decision')
                source._nodes['decision'] = dict(oid='decision', nodeType=2)
                group._decisions.snapshot = lambda *a, **kw: SimpleNamespace(kind='structural-next', next_oid=None)
                group.invoke(root, operation, 'apply_local_action')
                self.assertEqual(len(notifications), int(root != 'main'))
                self.assertIn(root, group.status['source_end_roots'])

    def test_bounded_trace_does_not_lose_nested_step_notifications(self):
        source, group, operation, notifications = calculation_fixture(target='decision')
        lane = group._lanes['main']
        lane._trace.extend('old' for _ in range(lane._trace.maxlen))
        source._nodes['decision'] = dict(oid='decision', nodeType=2)
        group._decisions.snapshot = lambda *a, **kw: SimpleNamespace(kind='structural-next', next_oid='main-end')
        group.invoke('main', operation, 'apply_local_action')
        self.assertEqual(len(notifications), 2)
        self.assertEqual(len(lane.trace), lane._trace.maxlen)

    def test_embedded_parameter_preparation_is_not_a_completed_calculation(self):
        _, group = fixture()
        notifications = []
        group.notify_data_model_changed = lambda **kwargs: notifications.append(kwargs)
        operation = group.advance('main')
        notifications.clear()
        group.invoke('main', operation, 'call_parameters')
        self.assertEqual(notifications, [])
        self.assertIs(group.advance('main'), operation)
        self.assertEqual(group.status['owned_operations'], 1)

    def test_next_external_operation_is_owned_but_not_executed_before_notification(self):
        source, group, operation, notifications = calculation_fixture(target='child')
        source._nodes['child'] = dict(oid='child', nodeType=4, oidNext='main-end', shouldStartAsynchronously=False)
        source._calls['child'] = 'Scc_controlled_child'
        group.invoke('main', operation, 'apply_local_action')
        child = group.advance('main')
        self.assertIsInstance(child, PsmSourceNodeOperation)
        self.assertEqual(child.node_oid, 'child')
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(len(notifications), 1)

    def test_failed_partial_write_freezes_without_notification_and_preserves_ownership(self):
        source, group, operation, notifications = calculation_fixture()
        def fail(oid, fields):
            raise PsmSourcePresentationError('controlled', dict(fields, count=7))
        source._local_readers[0].apply_action = fail
        with self.assertRaises(PsmSourcePresentationError):
            group.invoke('main', operation, 'apply_local_action')
        self.assertEqual(group.fields['count'], 7)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(notifications, [])
        self.assertIsNotNone(group.status['interrupted'])

    def test_notification_failure_preserves_prepared_next_operation_and_prevents_replay(self):
        source, group, operation, _ = calculation_fixture(target='child')
        source._nodes['child'] = dict(oid='child', nodeType=4, oidNext='main-end', shouldStartAsynchronously=False)
        source._calls['child'] = 'Scc_controlled_child'
        group.notify_data_model_changed = lambda **kw: (_ for _ in ()).throw(RuntimeError('controlled'))
        with self.assertRaises(RuntimeError):
            group.invoke('main', operation, 'apply_local_action')
        self.assertEqual(group.fields['count'], 1)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(next(iter(group._owned.values()))[2].node_oid, 'child')
        self.assertEqual(group.status['source_failure']['phase'], 'after-calculation')
        with self.assertRaises(ValueError):
            group.invoke('main', operation, 'apply_local_action')

