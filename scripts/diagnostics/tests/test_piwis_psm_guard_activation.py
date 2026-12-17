"""Owned delayed guard activation in explicit synthetic source graphs; no I/O."""
import dataclasses
import unittest

from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def ready_group():
    source, group = fixture()
    operation = group.advance('guard-0')
    group.invoke('guard-0', operation, 'apply_local_action')
    assert group.advance('guard-0') is None
    group.update_fields({'hasError': False})
    group.notify_data_model_changed()
    group.update_fields({'hasError': True})
    group.notify_data_model_changed()
    return source, group


class PiwisPsmGuardActivationTests(unittest.TestCase):
    def test_prepared_successor_survives_later_false_condition_with_current_fields(self):
        _, group = ready_group()
        previous = group._lanes['guard-0']
        restart = group.prepare_guard_restart('guard-0')
        self.assertFalse(previous._guard_history.state['value_went_false'])
        group.update_fields({'hasError': False, 'name': 'observed-after-preparation'})
        group.notify_data_model_changed()
        group.activate_guard_restart('guard-0', restart)
        fresh = group._lanes['guard-0']
        self.assertIsNot(fresh, previous)
        self.assertIs(fresh._guard_history, previous._guard_history)
        self.assertIs(fresh._state, group._fields)
        operation = group.advance('guard-0')
        self.assertEqual(operation.node_oid, 'action-0')
        self.assertEqual(group.fields['name'], 'observed-after-preparation')
        # Preparation consumed the old edge; an explicit later false update
        # remains in history. Activation must not reset that newer observation.
        self.assertTrue(fresh._guard_history.state['value_went_false'])
        with self.assertRaises(ValueError):
            previous.record_guard_condition(group.fields)

    def test_clone_cross_root_cross_group_and_repeated_activation_are_rejected(self):
        _, group = ready_group()
        _, foreign = ready_group()
        restart = group.prepare_guard_restart('guard-0')
        other = foreign.prepare_guard_restart('guard-0')
        before = group.fields
        for root, token in [('guard-1', restart), ('guard-0', dataclasses.replace(restart)),
                            ('guard-0', other), ('main', restart)]:
            with self.subTest(root=root), self.assertRaises(ValueError):
                group.activate_guard_restart(root, token)
            self.assertEqual(group.fields, before)
        group.activate_guard_restart('guard-0', restart)
        self.assertEqual(group.status['owned_guard_restarts'], 0)
        with self.assertRaises(ValueError):
            group.activate_guard_restart('guard-0', restart)

    def test_preparation_does_not_reselect_or_run_while_another_result_returns(self):
        _, group = ready_group()
        call = group.advance('main')
        group.invoke('main', call, 'call_parameters')
        restart = group.prepare_guard_restart('guard-0')
        history = group._lanes['guard-0']._guard_history.state
        for action in [lambda: group.prepare_guard_restart('guard-0'),
                       lambda: group.advance('guard-0')]:
            with self.assertRaises(ValueError):
                action()
            self.assertEqual(group._lanes['guard-0']._guard_history.state, history)
        group.invoke('main', call, 'complete_bound_call', outputs={'count': 8}, execution_succeeded=True)
        group.activate_guard_restart('guard-0', restart)
        operation = group.advance('guard-0')
        group.invoke('guard-0', operation, 'apply_local_action')
        self.assertEqual(group.fields['count'], 9)

    def test_unknown_result_keeps_prepared_restart_and_pending_call_unresolved(self):
        _, group = ready_group()
        restart = group.prepare_guard_restart('guard-0')
        call = group.advance('main')
        group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=False)
        self.assertEqual(group.status['owned_guard_restarts'], 1)
        self.assertEqual(group.status['owned_operations'], 1)
        with self.assertRaises(ValueError):
            group.activate_guard_restart('guard-0', restart)

    def test_invalid_field_argument_is_rejected_before_consuming_the_owned_restart(self):
        _, group = ready_group()
        restart = group.prepare_guard_restart('guard-0')
        lane = group._lanes['guard-0']
        with self.assertRaises(ValueError):
            lane.activate_guard_restart(restart, {})
        self.assertIs(lane._guard_restart, restart)
        self.assertIsNone(lane.interrupted)
        group.activate_guard_restart('guard-0', restart)

    def test_failed_activation_interrupts_all_paths_and_cannot_be_replayed(self):
        source, group = ready_group()
        restart = group.prepare_guard_restart('guard-0')
        def fail(*args, **kwargs):
            raise RuntimeError('explicit synthetic child construction failure')
        source.start = fail
        with self.assertRaises(RuntimeError):
            group.activate_guard_restart('guard-0', restart)
        self.assertEqual(group.status['interrupted'], 'guard-activation-failed')
        self.assertEqual(group.status['owned_guard_restarts'], 1)
        self.assertIsNone(group._lanes['guard-0']._guard_restart)
        with self.assertRaises(ValueError):
            group.activate_guard_restart('guard-0', restart)

    def test_active_or_async_work_cannot_be_prepared_as_a_guard_restart(self):
        _, group = fixture(asynchronous=True)
        operation = group.advance('guard-0')
        with self.assertRaises(ValueError):
            group.prepare_guard_restart('guard-0')
        with self.assertRaises(ValueError):
            group.prepare_guard_restart('main')
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(group.status['owned_guard_restarts'], 0)
        self.assertIs(group.advance('guard-0'), operation)
        source, group = fixture()
        source._nodes['action-0']['shouldStartAsynchronously'] = True
        operation = group.advance('guard-0')
        group.invoke('guard-0', operation, 'complete', field_updates={}, execution_succeeded=True)
        self.assertIsNone(group.advance('guard-0'))
        with self.assertRaises(ValueError):
            group.prepare_guard_restart('guard-0')
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(group.status['owned_guard_restarts'], 0)

    def test_manager_termination_during_preparation_never_creates_an_activation(self):
        _, group = ready_group()
        lane = group._lanes['guard-0']
        self.assertIsNone(lane.prepare_guard_restart(group.fields, manager_terminated=True))
        self.assertIsNone(lane._guard_restart)
        with self.assertRaises(ValueError):
            lane.prepare_guard_restart(group.fields, manager_terminated=1)
        self.assertIsNone(lane._guard_restart)
