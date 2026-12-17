"""Source-group failure policy with explicit synthetic graphs/callbacks; no I/O."""
import dataclasses
import unittest

from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture
from scripts.diagnostics.tests.test_piwis_psm_guard_activation import ready_group
from scripts.diagnostics.piwis_psm_presentation import PsmSourcePresentationError


class PiwisPsmSourceFailureTests(unittest.TestCase):
    def test_initial_snapshot_failure_freezes_inflight_call_and_prepared_start_without_retry(self):
        _, group = fixture()
        call = group.advance('main')
        group.invoke('main', call, 'call_parameters')
        start = group.prepare_guard_start('guard-1')
        attempts = []
        def fail(*args):
            attempts.append(True)
            raise KeyError('synthetic private message must not be recorded')
        lane = group._lanes['guard-0']
        lane._guards._actions.evaluate_trigger = fail
        fields = group.fields
        with self.assertRaises(KeyError):
            group.advance('guard-0')
        self.assertEqual(group.status['source_failure'], dict(root_oid='guard-0', node_oid='guard-0',
            phase='prepare-guard-start', reason='guard-start-snapshot-error', exception_kind='KeyError'))
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(group.status['owned_guard_starts'], 1)
        for action in [lambda: group.advance('guard-0'),
                       lambda: group.activate_guard_start('guard-1', start),
                       lambda: group.invoke('main', call, 'complete_bound_call', outputs={'count': 9}, execution_succeeded=True)]:
            with self.assertRaises(ValueError):
                action()
        self.assertEqual(attempts, [True])
        self.assertEqual(group.fields, fields)
        failure = group.status['source_failure']
        failure['reason'] = 'caller cannot edit the retained failure'
        self.assertEqual(group.status['source_failure']['reason'], 'guard-start-snapshot-error')

    def test_restart_snapshot_failure_keeps_edge_and_pending_call_owned(self):
        _, group = ready_group()
        call = group.advance('main')
        lane = group._lanes['guard-0']
        before = lane._guard_history.state
        self.assertTrue(before['value_went_false'])
        def fail(*args):
            raise RuntimeError('explicit current predicate failure')
        lane._guards._actions.evaluate_trigger = fail
        with self.assertRaises(RuntimeError):
            group.prepare_guard_restart('guard-0')
        self.assertEqual(lane._guard_history.state, before)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(group.status['owned_guard_restarts'], 0)
        self.assertEqual(group.status['source_failure']['phase'], 'prepare-guard-restart')
        self.assertEqual(group.status['source_failure']['reason'], 'guard-restart-snapshot-error')
        with self.assertRaises(ValueError):
            group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)

    def test_caught_history_predicate_error_is_false_observation_without_dispatch_failure(self):
        _, group = fixture()
        operation = group.advance('guard-0')
        def fail(*args):
            raise ValueError('explicit history predicate failure')
        lane = group._lanes['guard-0']
        lane._guards._actions.evaluate_trigger = fail
        observations = group.notify_data_model_changed()
        self.assertFalse(observations['guard-0'].condition_true)
        self.assertEqual(observations['guard-0'].evaluation_error, 'ValueError')
        self.assertTrue(lane._guard_history.state['value_went_false'])
        self.assertIsNone(group.status['source_failure'])
        self.assertIsNone(group.status['interrupted'])
        group.invoke('guard-0', operation, 'apply_local_action')
        self.assertEqual(group.fields['count'], 1)

    def test_notification_callback_failure_retains_partial_history_and_skips_later_paths(self):
        _, group = fixture()
        call = group.advance('main')
        before = {oid: group._lanes[oid]._guard_history.state['updates'] for oid in group._guards}
        def fail(*args, **kwargs):
            raise ValueError('explicit framework callback failure')
        group._lanes['guard-1'].record_guard_condition = fail
        with self.assertRaises(ValueError):
            group.notify_data_model_changed()
        self.assertEqual(group._lanes['guard-0']._guard_history.state['updates'], before['guard-0'] + 1)
        self.assertEqual(group._lanes['guard-2']._guard_history.state['updates'], before['guard-2'])
        self.assertEqual(group.status['source_failure'], dict(root_oid='guard-1', node_oid='guard-1',
            phase='notify-data-model-changed', reason='source-notification-failed', exception_kind='ValueError'))
        self.assertEqual(group.status['owned_operations'], 1)
        with self.assertRaises(ValueError):
            group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)

    def test_source_traversal_failure_records_actual_current_node_without_losing_prepared_guard(self):
        source, group = fixture()
        start = group.prepare_guard_start('guard-0')
        source._nodes['call']['nodeType'] = 2
        def fail(*args, **kwargs):
            raise RuntimeError('explicit source decision callback failure')
        group._lanes['main']._decisions.snapshot = fail
        with self.assertRaises(RuntimeError):
            group.advance('main')
        self.assertEqual(group.status['source_failure'], dict(root_oid='main', node_oid='call',
            phase='advance', reason='source-advance-failed', exception_kind='RuntimeError'))
        self.assertEqual(group.status['owned_guard_starts'], 1)
        with self.assertRaises(ValueError):
            group.activate_guard_start('guard-0', start)

    def test_api_misuse_does_not_turn_into_source_failure_or_consume_owned_work(self):
        _, group = fixture()
        call = group.advance('main')
        start = group.prepare_guard_start('guard-0')
        for action in [lambda: group.prepare_guard_start('guard-0'),
                       lambda: group.activate_guard_start('guard-0', dataclasses.replace(start)),
                       lambda: group.invoke('main', call, 'complete', field_updates={'unknown': 1}, execution_succeeded=True)]:
            with self.assertRaises(ValueError):
                action()
            self.assertIsNone(group.status['source_failure'])
            self.assertIsNone(group.status['interrupted'])
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(group.status['owned_guard_starts'], 1)
        group.activate_guard_start('guard-0', start)
        group.invoke('main', call, 'complete', field_updates={'count': 7}, execution_succeeded=True)
        self.assertEqual(group.fields['count'], 7)

    def test_incomplete_adapter_error_state_is_not_adopted_or_misreported_as_ordinary_action_error(self):
        source, group = fixture()
        operation = group.advance('guard-0')
        before = group.fields
        def fail(*args):
            raise PsmSourcePresentationError('explicit incomplete source error state', {'count': 3})
        source._local_readers[0].apply_action = fail
        with self.assertRaises(ValueError):
            group.invoke('guard-0', operation, 'apply_local_action')
        self.assertEqual(group.fields, before)
        expected = dict(root_oid='guard-0', node_oid='action-0', phase='adopt-shared-state',
                        reason='shared-source-state-invalid', exception_kind='ValueError')
        self.assertEqual(group.status['source_failure'], expected)
        self.assertEqual(group.status['owned_operations'], 1)
        group.interrupt('later reason cannot overwrite the first failure')
        self.assertEqual(group.status['source_failure'], expected)
        self.assertEqual(group.status['interrupted'], 'shared-source-state-invalid')
