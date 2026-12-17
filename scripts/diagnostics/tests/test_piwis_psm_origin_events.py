"""Engine-origin model notifications; explicit source graph and no I/O."""
import unittest
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


class PiwisPsmOriginEventTests(unittest.TestCase):
    def test_main_origin_notifies_guards_without_sending_itself_an_event(self):
        _, group = fixture()
        call = group.advance('main')
        before = {oid: group._lanes[oid]._guard_history.state['updates'] for oid in group._guards}
        result = group.notify_data_model_changed(origin_root_oid='main')
        self.assertEqual(set(result), set(group._guards))
        self.assertEqual(set(group.status['pending_model_change_roots']), set(group._guards))
        self.assertTrue(all(lane._guard_history.state['updates'] == before[oid] + 1
                            for oid, lane in group._lanes.items() if oid in group._guards))
        self.assertIs(group.advance('main'), call)
        self.assertEqual(group.status['owned_operations'], 1)

    def test_guard_origin_includes_its_own_callback_and_the_main_engine(self):
        for root in ['guard-0', 'guard-8']:
            with self.subTest(root=root):
                _, group = fixture()
                group.notify_data_model_changed(origin_root_oid=root)
                self.assertEqual(set(group.status['pending_model_change_roots']), set(group.root_ids))
                self.assertEqual(group._lanes[root]._guard_history.state['updates'], 1)
                self.assertEqual(group.status['owned_operations'], 0)

    def test_busy_guard_origin_updates_own_history_without_queuing_a_root_event(self):
        _, group = fixture()
        action = group.advance('guard-0')
        group.notify_data_model_changed(origin_root_oid='guard-0')
        self.assertEqual(group._lanes['guard-0']._guard_history.state['updates'], 1)
        self.assertNotIn('guard-0', group.status['pending_model_change_roots'])
        self.assertIn('main', group.status['pending_model_change_roots'])
        self.assertIs(group.advance('guard-0'), action)

    def test_excluded_main_keeps_an_already_pending_event_and_other_ownership(self):
        _, group = fixture()
        group.notify_data_model_changed()
        pending = group._pending_model_changes['main']
        active = group.take_model_change('main')
        group.notify_data_model_changed()
        next_pending = group._pending_model_changes['main']
        self.assertIsNot(next_pending, pending)
        group.notify_data_model_changed(origin_root_oid='main')
        self.assertIs(group._active_model_changes['main'], active)
        self.assertIs(group._pending_model_changes['main'], next_pending)
        group.complete_model_change('main', active, handled=True)
        self.assertIs(group.take_model_change('main'), next_pending)

    def test_unknown_or_malformed_origin_fails_before_notifying_or_mutating_history(self):
        _, group = fixture()
        before = group.status
        histories = {root: dict(group._lanes[root]._guard_history.state) for root in group._guards}
        for origin in ['other-manager-root', 'call', True, [], {}, 0]:
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                group.notify_data_model_changed(origin_root_oid=origin)
            self.assertEqual(group.status, before)
            self.assertEqual({root: dict(group._lanes[root]._guard_history.state)
                              for root in group._guards}, histories)

    def test_main_queue_failure_freezes_group_and_keeps_preceding_events_and_call(self):
        for origin in [None, 'guard-0']:
            with self.subTest(origin=origin):
                _, group = fixture()
                call = group.advance('main')
                publish = group._publish_model_change
                def fail_main(root):
                    if root == 'main':
                        raise RuntimeError('explicit queue model failure')
                    return publish(root)
                group._publish_model_change = fail_main
                with self.assertRaises(RuntimeError):
                    group.notify_data_model_changed(origin_root_oid=origin)
                self.assertEqual(set(group.status['pending_model_change_roots']), set(group._guards))
                self.assertEqual(group.status['owned_operations'], 1)
                self.assertIs(group._owned[id(call)][2], call)
                self.assertEqual(group.status['source_failure'], dict(root_oid='main', node_oid='call',
                    phase='notify-data-model-changed', reason='source-notification-failed',
                    exception_kind='RuntimeError'))
                with self.assertRaisesRegex(ValueError, 'interrupted'):
                    group.dispatch_model_change('main')


if __name__ == '__main__':
    unittest.main()
