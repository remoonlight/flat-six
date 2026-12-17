"""Source movement and exhaustion; synthetic graphs never execute a vehicle."""
import unittest

from scripts.diagnostics.piwis_psm_dispatch import PsmSourceLaneWait
from scripts.diagnostics.tests import test_piwis_psm_dispatch as dispatch_fixture
from scripts.diagnostics.tests.test_piwis_psm_returns import packet
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


class PiwisPsmMovementTests(unittest.TestCase):
    def test_previous_node_tracks_departure_and_explicit_end_without_success_claim(self):
        _, group = fixture()
        lane = group._lanes['main']
        self.assertEqual((lane.current_source_node, lane.previous_source_node), ('main', None))
        call = group.advance('main')
        self.assertEqual((lane.current_source_node, lane.previous_source_node), ('call', 'main'))
        group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)
        self.assertEqual((lane.current_source_node, lane.previous_source_node), ('main-end', 'call'))
        self.assertIsNone(group.advance('main'))
        self.assertEqual((lane.current_source_node, lane.previous_source_node, lane.source_end_node),
                         (None, 'main-end', 'main-end'))
        view = group.status
        view['source_positions']['main']['previous'] = 'foreign'
        self.assertEqual(group.status['source_positions']['main']['previous'], 'main-end')
        self.assertIsNone(group.source_return_values('main'))

    def test_main_root_without_successor_exhausts_and_blocks_new_initial_guards(self):
        source, group = fixture()
        source._nodes['main']['oidNext'] = None
        self.assertIsNone(group.advance('main'))
        self.assertEqual(group.status['source_end_roots'], ('main',))
        self.assertEqual(group.status['source_positions']['main'], dict(current=None, previous='main'))
        self.assertIsNone(group.prepare_guard_start('guard-0'))
        self.assertEqual(group.status['owned_operations'], 0)

    def test_confirmed_call_without_successor_retains_its_scalar_and_exhausts(self):
        source, group = fixture()
        source._nodes['call']['oidNext'] = None
        call = group.advance('main')
        group.prepare_source_return_values('main', call)
        group.invoke('main', call, 'complete', field_updates={'count': 3},
                     execution_succeeded=True, source_return_values=packet(42))
        self.assertEqual(group.status['source_end_roots'], ('main',))
        self.assertEqual(group.status['source_positions']['main'], dict(current=None, previous='call'))
        self.assertEqual(group.source_return_values('main').return_value, 42)
        self.assertTrue(group.source_return_values('main').is_dummy)
        self.assertEqual(group.status['owned_operations'], 0)
        with self.assertRaises(ValueError):
            group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)

    def test_async_call_without_successor_keeps_its_child_until_explicit_finish(self):
        source, group = fixture(asynchronous=True)
        source._nodes['call']['oidNext'] = None
        call = group.advance('main')
        group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)
        before = group.status['source_positions']
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertIn('main', group.status['source_end_roots'])
        self.assertIsNone(group.advance('main'))
        group.invoke('main', call, 'finish_async', field_updates={'count': 8}, execution_succeeded=True)
        self.assertEqual(group.status['source_positions'], before)
        self.assertEqual(group.status['owned_operations'], 0)
        self.assertEqual(group.fields['count'], 8)

    def test_waiting_decision_with_no_selected_successor_does_not_move_or_end(self):
        _, lane = dispatch_fixture.PiwisPsmDispatchTests().dispatcher()
        call = lane.advance()
        lane.complete(call, field_updates={'hasError': False}, execution_succeeded=True)
        before = (lane.current_source_node, lane.previous_source_node)
        self.assertIsInstance(lane.advance(), PsmSourceLaneWait)
        self.assertEqual((lane.current_source_node, lane.previous_source_node), before)
        self.assertIsNone(lane.source_end_node)
        lane.update_current_fields({'hasError': True})
        lane._decisions.conditions.select_next_condition = lambda *args, **kw: dict(
            nodeOID='condition', nextOID=None, index=0)
        self.assertIsNone(lane.advance())
        self.assertEqual((lane.current_source_node, lane.previous_source_node, lane.source_end_node),
                         (None, 'decision', 'decision'))

    def test_jump_without_successor_exhausts_at_the_jump(self):
        source, group = fixture()
        source._nodes['call']['nodeType'] = 7
        source._nodes['call']['oidNext'] = None
        self.assertIsNone(group.advance('main'))
        self.assertEqual(group.status['source_positions']['main'], dict(current=None, previous='call'))
        self.assertEqual(group.status['source_end_roots'], ('main',))
        self.assertEqual(group.status['owned_operations'], 0)

    def test_guard_action_null_successor_resets_its_partition_once_and_can_restart(self):
        source, group = fixture()
        source._nodes['action-0']['oidNext'] = None
        resets = []
        group._decisions.reset_guard_partition = resets.append
        main = group.advance('main')
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'apply_local_action')
        self.assertEqual(resets, ['guard-0'])
        self.assertEqual(group.status['source_positions']['guard-0'], dict(current=None, previous='action-0'))
        self.assertIsNone(group.advance('guard-0'))
        self.assertEqual(resets, ['guard-0'])
        group.update_fields({'hasError': False})
        group.notify_data_model_changed()
        group.update_fields({'hasError': True})
        group.notify_data_model_changed()
        restart = group.advance('guard-0')
        self.assertIsNot(restart, action)
        self.assertEqual(group.status['source_positions']['guard-0'], dict(current='action-0', previous='guard-0'))
        self.assertEqual(resets, ['guard-0'])
        self.assertIs(group.advance('main'), main)

    def test_initial_guard_null_successor_has_no_single_step_pause_to_resume(self):
        for step in (False, True):
            source, group = fixture()
            source._nodes['guard-0']['oidNext'] = None
            lane = group._lanes['guard-0']
            lane._guards._nodes['guard-0']['oidNext'] = None
            start = group.prepare_guard_start('guard-0')
            self.assertIsNotNone(start)
            group.activate_guard_start('guard-0', start, dynamic_step=step)
            self.assertIn('guard-0', group.status['source_end_roots'])
            self.assertNotIn('guard-0', group.status['guard_step_roots'])
            self.assertEqual(group.status['source_positions']['guard-0'], dict(current=None, previous='guard-0'))
            with self.assertRaises(ValueError):
                lane.resume_guard_step()

    def test_unknown_completion_does_not_move_or_change_previous_node(self):
        _, group = fixture()
        call = group.advance('main')
        before = group.status['source_positions']
        group.invoke('main', call, 'complete', field_updates={'count': 9}, execution_succeeded=None)
        self.assertEqual(group.status['source_positions'], before)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertEqual(group.status['source_end_roots'], ())

    def test_end_reset_failure_preserves_last_departure_and_other_owned_work(self):
        source, group = fixture()
        source._nodes['action-0']['oidNext'] = None
        main = group.advance('main')
        action = group.advance('guard-0')
        def fail(root):
            raise RuntimeError('explicit modeled reset failure')
        group._decisions.reset_guard_partition = fail
        with self.assertRaises(RuntimeError):
            group.invoke('guard-0', action, 'apply_local_action')
        self.assertEqual(group.status['source_positions']['guard-0'], dict(current=None, previous='action-0'))
        self.assertEqual(group.status['interrupted'], 'own-action-failed')
        self.assertEqual(group.status['source_failure']['node_oid'], 'action-0')
        self.assertIs(group._owned[id(main)][2], main)
        self.assertIs(group._owned[id(action)][2], action)

    def test_unknown_source_successor_freezes_without_discarding_the_pending_call(self):
        source, group = fixture()
        source._nodes['call']['oidNext'] = 'missing-source-node'
        call = group.advance('main')
        before = group.status['source_positions']
        with self.assertRaisesRegex(ValueError, 'source-movement-invalid'):
            group.invoke('main', call, 'complete', field_updates={}, execution_succeeded=True)
        self.assertEqual(group.status['source_positions'], before)
        self.assertEqual(group.status['interrupted'], 'source-movement-invalid')
        self.assertIs(group._owned[id(call)][2], call)

    def test_restart_null_successor_ends_a_new_pass_and_failure_freezes_the_group(self):
        for failed in (False, True):
            source, group = fixture()
            main = group.advance('main')
            action = group.advance('guard-0')
            group.invoke('guard-0', action, 'apply_local_action')
            self.assertIsNone(group.advance('guard-0'))
            group.update_fields({'hasError': False})
            group.notify_data_model_changed()
            group.update_fields({'hasError': True})
            group.notify_data_model_changed()
            lane = group._lanes['guard-0']
            lane._guards._nodes['guard-0']['oidNext'] = None
            restart = group.prepare_guard_restart('guard-0')
            self.assertIsNotNone(restart)
            resets = []
            def reset(root):
                resets.append(root)
                if failed:
                    raise RuntimeError('explicit modeled restarted end failure')
            group._decisions.reset_guard_partition = reset
            if failed:
                with self.assertRaises(RuntimeError):
                    group.activate_guard_restart('guard-0', restart)
                self.assertEqual(group.status['interrupted'], 'guard-activation-failed')
                self.assertEqual(group.status['source_failure']['phase'], 'activate-guard-restart')
                self.assertEqual(group.status['owned_guard_restarts'], 1)
            else:
                group.activate_guard_restart('guard-0', restart)
                self.assertEqual(group.status['source_positions']['guard-0'], dict(current=None, previous='guard-0'))
                self.assertIn('guard-0', group.status['source_end_roots'])
                self.assertEqual(group.status['owned_guard_restarts'], 0)
            self.assertEqual(resets, ['guard-0'])
            self.assertIs(group._owned[id(main)][2], main)


if __name__ == '__main__':
    unittest.main()
