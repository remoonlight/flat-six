"""Initial guard-controller lifecycle in explicit synthetic source graphs."""
import dataclasses
import unittest

from scripts.diagnostics.piwis_psm_dispatch import PsmSourceLaneWait
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def end_main(group):
    operation = group.advance('main')
    group.invoke('main', operation, 'complete', field_updates={}, execution_succeeded=True)
    assert group.advance('main') is None


class PiwisPsmGuardStartTests(unittest.TestCase):
    def test_main_source_end_prevents_new_initial_guard_even_with_pending_async_return(self):
        _, group = fixture(asynchronous=True)
        end_main(group)
        self.assertEqual(group.status['owned_operations'], 1)
        before = group._lanes['guard-0']._guard_history.state
        self.assertIsNone(group.prepare_guard_start('guard-0'))
        self.assertEqual(group.advance('guard-0'), PsmSourceLaneWait('guard-0', 'guard'))
        self.assertEqual(group._lanes['guard-0'].trace, ())
        self.assertEqual(group._lanes['guard-0']._guard_history.state, before)
        self.assertEqual(group.status['owned_guard_starts'], 0)

    def test_initial_preparation_needs_no_restart_edge_and_uses_newer_shared_fields(self):
        _, group = fixture()
        start = group.prepare_guard_start('guard-0')
        self.assertIsNotNone(start)
        self.assertFalse(group._lanes['guard-0']._guard_history.state['value_went_false'])
        group.update_fields({'hasError': False, 'count': 8})
        group.notify_data_model_changed()
        self.assertTrue(group.activate_guard_start('guard-0', start))
        operation = group.advance('guard-0')
        self.assertEqual(operation.node_oid, 'action-0')
        self.assertEqual(group.fields['count'], 8)
        self.assertTrue(group._lanes['guard-0']._guard_history.state['value_went_false'])
        self.assertIs(group._lanes['guard-0']._state, group._fields)

    def test_initial_activation_is_owned_once_and_cannot_be_bypassed_by_advance(self):
        _, group = fixture()
        _, foreign = fixture()
        start = group.prepare_guard_start('guard-0')
        other = foreign.prepare_guard_start('guard-0')
        for root, token in [('guard-1', start), ('guard-0', dataclasses.replace(start)),
                            ('guard-0', other), ('main', start)]:
            with self.subTest(root=root), self.assertRaises(ValueError):
                group.activate_guard_start(root, token)
        for action in [lambda: group.prepare_guard_start('guard-0'),
                       lambda: group.advance('guard-0')]:
            with self.assertRaises(ValueError):
                action()
        self.assertEqual(group.status['owned_guard_starts'], 1)
        group.activate_guard_start('guard-0', start)
        self.assertEqual(group.status['owned_guard_starts'], 0)
        with self.assertRaises(ValueError):
            group.activate_guard_start('guard-0', start)

    def test_dynamic_step_moves_to_successor_without_running_it_until_explicit_resume(self):
        _, group = fixture()
        start = group.prepare_guard_start('guard-0')
        self.assertFalse(group.activate_guard_start('guard-0', start, dynamic_step=True))
        for _ in range(2):
            self.assertEqual(group.advance('guard-0'), PsmSourceLaneWait('action-0', 'guard-step'))
        self.assertEqual(group._lanes['guard-0'].trace, ('guard-0',))
        self.assertEqual(group.status['owned_operations'], 0)
        self.assertEqual(group.status['guard_step_roots'], ('guard-0',))
        group.update_fields({'count': 9})
        group.resume_guard_step('guard-0')
        operation = group.advance('guard-0')
        group.invoke('guard-0', operation, 'apply_local_action')
        self.assertEqual(group.fields['count'], 10)
        with self.assertRaises(ValueError):
            group.resume_guard_step('guard-0')

    def test_main_end_after_preparation_does_not_reselect_or_cancel_captured_transition(self):
        _, group = fixture()
        start = group.prepare_guard_start('guard-0')
        end_main(group)
        self.assertTrue(group.activate_guard_start('guard-0', start))
        self.assertEqual(group.advance('guard-0').node_oid, 'action-0')
        self.assertIsNone(group.prepare_guard_start('guard-1'))

    def test_invalid_step_flag_preserves_start_and_interruption_keeps_unknown_ownership(self):
        _, group = fixture()
        start = group.prepare_guard_start('guard-0')
        with self.assertRaises(ValueError):
            group.activate_guard_start('guard-0', start, dynamic_step=1)
        self.assertEqual(group.status['owned_guard_starts'], 1)
        self.assertEqual(group._lanes['guard-0'].trace, ())
        group.interrupt('explicit synthetic unknown result')
        with self.assertRaises(ValueError):
            group.activate_guard_start('guard-0', start)
        self.assertEqual(group.status['owned_guard_starts'], 1)

    def test_current_snapshot_error_is_not_waiting_even_when_main_has_ended(self):
        for main_ended in [False, True]:
            _, group = fixture()
            lane = group._lanes['guard-0']
            if main_ended:
                end_main(group)
            def fail(*args):
                raise KeyError('explicit synthetic source predicate error')
            lane._guards._actions.evaluate_trigger = fail
            before = lane._guard_history.state
            with self.assertRaises(KeyError):
                group.prepare_guard_start('guard-0')
            self.assertEqual(lane._guard_history.state, before)
            self.assertEqual(group.status['owned_guard_starts'], 0)
            self.assertEqual(group.status['source_failure']['reason'], 'guard-start-snapshot-error')

    def test_start_cannot_reset_a_busy_or_ended_branch_and_engine_flags_are_exact_booleans(self):
        _, group = fixture()
        lane = group._lanes['guard-0']
        for flags in [dict(main_engine_terminated=1),
                      dict(main_engine_terminated=False, manager_terminated=1)]:
            with self.assertRaises(ValueError):
                lane.prepare_guard_start(group.fields, **flags)
        self.assertIsNone(lane.prepare_guard_start(group.fields, main_engine_terminated=False,
                                                  manager_terminated=True))
        operation = group.advance('guard-0')
        with self.assertRaises(ValueError):
            group.prepare_guard_start('guard-0')
        group.invoke('guard-0', operation, 'apply_local_action')
        self.assertIsNone(group.advance('guard-0'))
        with self.assertRaises(ValueError):
            group.prepare_guard_start('guard-0')
