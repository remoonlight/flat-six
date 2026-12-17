"""Framework result ownership with explicit source graphs and no vehicle I/O."""
import dataclasses
import unittest

from scripts.diagnostics.piwis_psm_returns import (PsmSourceReturnMap,
    PsmSourceReturnValues, PsmSourceReturnSnapshot)
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def packet(value, **kwargs):
    holder = PsmSourceReturnValues()
    holder.set_values(return_value=value, **kwargs)
    return holder.snapshot()


def two_calls(*, asynchronous=False):
    source, group = fixture()
    source._nodes['call']['oidNext'] = 'later'
    source._nodes['later'] = dict(oid='later', nodeType=5, oidNext='main-end',
        shouldStartAsynchronously=asynchronous, isIgnored=False, ignoreCodeMutex=False)
    source._calls['later'] = 'CTc_explicit_fixture'
    return source, group


def finish_first(group):
    call = group.advance('main')
    group.prepare_source_return_values('main', call)
    group.invoke('main', call, 'call_parameters')
    group.invoke('main', call, 'complete_bound_call', outputs={'count': 9},
                 execution_succeeded=True, source_return_values=packet(21))
    return call


class PiwisPsmReturnValueTests(unittest.TestCase):
    def test_dummy_and_partial_defaults_have_different_flags_without_success_claim(self):
        dummy = PsmSourceReturnValues(is_dummy=True).snapshot()
        partial = PsmSourceReturnValues().snapshot()
        self.assertEqual((dummy.return_value, partial.return_value), (0, 0))
        self.assertTrue(dummy.is_dummy)
        self.assertFalse(partial.is_dummy)
        with self.assertRaises(dataclasses.FrozenInstanceError):
            dummy.return_value = 7
        for change in [{'return_value': True}, {'failure_code': 2**31},
                       {'exception_time_nanos': 2**63}, {'is_dummy': 1},
                       {'associated_exception': 'error'}, {'return_message': None}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                dataclasses.replace(partial, **change)

    def test_copy_preserves_dummy_consumed_identity_and_higher_exception_priority(self):
        old, high, low, event = PsmSourceReturnValues(is_dummy=True), RuntimeError('high'), ValueError('low'), object()
        old.associate_exception(high, validity_range=70, time_nanos=123)
        self.assertIs(old.consume_exception(), high)
        old.associate_exception(high, validity_range=70, time_nanos=456)
        incoming = PsmSourceReturnValues()
        incoming.set_values(return_value=0, return_message='resource-id', failure_code=8, current_event=event)
        incoming.associate_exception(low, validity_range=50, time_nanos=789)
        old.copy_from(incoming.snapshot())
        state = old.snapshot()
        self.assertEqual((state.return_value, state.return_message, state.failure_code), (0, 'resource-id', 8))
        self.assertTrue(state.is_dummy)
        self.assertIs(state.current_event, event)
        self.assertIs(state.associated_exception, high)
        self.assertEqual((state.exception_validity_range, state.exception_time_nanos), (70, 456))
        self.assertIs(state.consumed_exception, high)
        incoming.associate_exception(None, validity_range=70, time_nanos=900)
        old.copy_from(incoming.snapshot())
        self.assertIsNone(old.snapshot().associated_exception)
        self.assertIs(old.snapshot().consumed_exception, high)
        self.assertEqual(old.snapshot().exception_time_nanos, 900)

    def test_per_root_copy_mutates_holder_but_map_snapshot_keys_stay_fixed(self):
        values = PsmSourceReturnMap(('main', 'guard'))
        main = values.last('main')
        view = values.entries()
        values.copy_return('main', packet(7))
        self.assertIs(view['main'], main)
        self.assertEqual(view['main'].snapshot().return_value, 7)
        values.last('guard')
        self.assertNotIn('guard', view)
        self.assertEqual(values.last('guard').snapshot().return_value, 0)
        with self.assertRaises(TypeError):
            view['guard'] = main

    def test_missing_null_replaced_and_terminated_slots_keep_original_boundaries(self):
        values = PsmSourceReturnMap(('main', 'guard'))
        values.copy_return('main', packet(42))
        self.assertEqual(dict(values.entries()), {})
        values.set('main', None)
        values.copy_return('main', packet(42))
        self.assertIsNone(values.entries()['main'])
        old = values.last('main')
        replacement = PsmSourceReturnValues()
        values.set('main', replacement)
        values.copy_return('main', packet(13))
        self.assertEqual(old.snapshot().return_value, 0)
        self.assertEqual(replacement.snapshot().return_value, 13)
        first = values.last('main', manager_terminated=True)
        second = values.last('main', manager_terminated=True)
        self.assertIsNot(first, second)
        self.assertEqual(first.snapshot().return_value, 0)
        values.set('main', old, manager_terminated=True)
        values.copy_return('main', packet(99), manager_terminated=True)
        self.assertIs(values.peek('main'), replacement)
        self.assertEqual(replacement.snapshot().return_value, 13)
        values.clear()
        self.assertEqual(dict(values.entries()), {})

    def test_invalid_roots_and_values_are_rejected_without_changes(self):
        values = PsmSourceReturnMap(('main',))
        for root in ['unknown', None, [], 1]:
            with self.subTest(root=root), self.assertRaises(ValueError):
                values.last(root)
        with self.assertRaises(ValueError):
            values.set('main', {})
        with self.assertRaises(ValueError):
            values.copy_return('main', {})
        with self.assertRaises(ValueError):
            values.last('main', manager_terminated=1)
        self.assertEqual(dict(values.entries()), {})


class PiwisPsmOwnedReturnTests(unittest.TestCase):
    def test_each_guard_keeps_its_own_scalar_across_its_source_end(self):
        source, group = fixture()
        finish_first(group)
        for i in range(9):
            node = f'action-{i}'
            source._nodes[node]['nodeType'] = 5
            source._calls[node] = 'CTc_explicit_fixture'
            root = f'guard-{i}'
            call = group.advance(root)
            group.prepare_source_return_values(root, call)
            group.invoke(root, call, 'call_parameters')
            group.invoke(root, call, 'complete_bound_call', outputs={'count': 100 + i},
                         execution_succeeded=True, source_return_values=packet(i + 1))
            self.assertIsNone(group.advance(root))
            self.assertEqual(group.source_return_values(root).return_value, i + 1)
            self.assertEqual(group.source_return_values('main').return_value, 21)
            for previous in range(i):
                self.assertEqual(group.source_return_values(f'guard-{previous}').return_value, previous + 1)
        self.assertEqual(group.status['owned_operations'], 0)

    def test_synchronous_scalar_and_formal_outputs_return_to_only_their_owner(self):
        _, group = fixture()
        call = group.advance('main')
        self.assertIsNone(group.source_return_values('main'))
        initial = group.prepare_source_return_values('main', call)
        self.assertEqual(initial.return_value, 0)
        self.assertTrue(initial.is_dummy)
        self.assertIs(group.advance('main'), call)
        group.invoke('main', call, 'call_parameters')
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'apply_local_action')
        event = object()
        group.invoke('main', call, 'complete_bound_call', outputs={'count': 5},
            execution_succeeded=True, source_return_values=packet(17, current_event=event))
        self.assertEqual(group.fields['count'], 5)
        self.assertEqual(group.fields['name'], 'guard-change')
        self.assertEqual(group.source_return_values('main').return_value, 17)
        self.assertIs(group.source_return_values('main').current_event, event)
        self.assertIsNone(group.source_return_values('guard-0'))

    def test_forged_foreign_and_unprepared_return_calls_fail_before_results_are_applied(self):
        _, group = fixture()
        _, other = fixture()
        call = group.advance('main')
        for bad in [dataclasses.replace(call), other.advance('main'), None]:
            with self.assertRaisesRegex(ValueError, 'owned-return-call'):
                group.prepare_source_return_values('main', bad)
        group.invoke('main', call, 'call_parameters')
        with self.assertRaisesRegex(ValueError, 'holder-not-prepared'):
            group.invoke('main', call, 'complete_bound_call', outputs={'count': 8},
                         execution_succeeded=True, source_return_values=packet(1))
        self.assertEqual(group.fields['count'], 0)
        self.assertIs(group.advance('main'), call)
        self.assertIsNone(group.source_return_values('main'))
        group.prepare_source_return_values('main', call)
        with self.assertRaisesRegex(ValueError, 'source-return-result-invalid'):
            group.invoke('main', call, 'call_parameters', source_return_values=packet(1))
        with self.assertRaisesRegex(ValueError, 'source-return-result-invalid'):
            group.invoke('main', call, 'complete_bound_call', outputs={'count': 8},
                         execution_succeeded=True, source_return_values={})
        self.assertEqual(group.fields['count'], 0)

    def test_async_out_parameters_return_without_replacing_scalar_or_repositioning_caller(self):
        _, group = two_calls(asynchronous=True)
        finish_first(group)
        call = group.advance('main')
        group.invoke('main', call, 'call_parameters')
        with self.assertRaisesRegex(ValueError, 'source-return-result-invalid'):
            group.invoke('main', call, 'acknowledge_bound_async_start', execution_succeeded=True,
                         source_return_values=packet(777))
        group.invoke('main', call, 'acknowledge_bound_async_start', execution_succeeded=True)
        group.advance('main')
        end = group._lanes['main'].source_end_node
        group.invoke('main', call, 'finish_bound_async', outputs={'count': 23},
                     execution_succeeded=True, source_return_values=packet(777))
        self.assertEqual(group.fields['count'], 23)
        self.assertEqual(group.source_return_values('main').return_value, 21)
        self.assertEqual(group._lanes['main'].source_end_node, end)
        self.assertEqual(group.status['owned_operations'], 0)

    def test_unknown_result_freezes_without_replacing_last_return_or_consuming_call(self):
        _, group = two_calls()
        finish_first(group)
        call = group.advance('main')
        group.invoke('main', call, 'call_parameters')
        group.invoke('main', call, 'complete_bound_call', outputs={'count': 999},
                     execution_succeeded=None, source_return_values=packet(42))
        self.assertEqual(group.source_return_values('main').return_value, 21)
        self.assertEqual(group.fields['count'], 9)
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertIs(group._owned[id(call)][2], call)
        with self.assertRaises(ValueError):
            group.prepare_source_return_values('main', call)

    def test_preparing_actions_and_invalid_roots_cannot_create_return_slots(self):
        _, group = fixture()
        action = group.advance('guard-0')
        with self.assertRaisesRegex(ValueError, 'owned-return-call'):
            group.prepare_source_return_values('guard-0', action)
        with self.assertRaises(ValueError):
            group.source_return_values('unknown')
        with self.assertRaisesRegex(ValueError, 'source-return-result-invalid'):
            group.invoke('guard-0', action, 'complete', field_updates={},
                         execution_succeeded=True, source_return_values=packet(0))
        self.assertIsNone(group.source_return_values('guard-0'))
        self.assertIs(group.advance('guard-0'), action)


if __name__ == '__main__':
    unittest.main()
