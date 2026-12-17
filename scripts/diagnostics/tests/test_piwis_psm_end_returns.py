"""Reached End values stay source-local; no original job or vehicle executes."""
import dataclasses
import unittest

from scripts.diagnostics.piwis_psm_returns import PsmSourceReturnValues
from scripts.diagnostics.tests.test_piwis_psm_returns import packet
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def end_fixture(**kwargs):
    source, group = fixture(**kwargs)
    source._end_descriptions = {}
    for oid, node in source._nodes.items():
        if node['nodeType'] == 1:
            node['structuralRootOID'] = 'main' if oid == 'main-end' else oid.replace('end-', 'guard-')
            source._end_descriptions[oid] = dict(endNodeOID=oid, parmName=None, stringResourceOID=None)
    return source, group


def finish_main(group, result=None):
    operation = group.advance('main')
    if result is not None:
        group.prepare_source_return_values('main', operation)
    group.invoke('main', operation, 'complete', execution_succeeded=True, field_updates={},
                 source_return_values=result)
    group.advance('main')
    return operation


class PiwisPsmEndReturnTests(unittest.TestCase):
    def test_end_without_a_prior_call_result_lazily_reads_dummy_without_success(self):
        _, group = end_fixture()
        finish_main(group)
        self.assertIsNone(group.source_return_values('main'))
        fields, status = group.fields, group.status
        result = group.evaluate_source_end_return('main', 'main-end')
        self.assertEqual((result.return_value, result.return_message, result.failure_code), (0, '', 0))
        self.assertTrue(result.is_dummy)
        self.assertEqual(group.fields, fields)
        self.assertEqual(group.status, status)
        self.assertIs(group.source_return_values('main'), result)
        self.assertIs(group.evaluate_source_end_return('main', 'main-end'), result)
        with self.assertRaises(dataclasses.FrozenInstanceError):
            result.return_value = 7

    def test_last_owned_result_and_exception_aliases_are_not_replaced_with_zero(self):
        _, group = end_fixture()
        error, consumed, event = RuntimeError('controlled'), ValueError('consumed'), object()
        value = PsmSourceReturnValues()
        value.set_values(return_value=-17, return_message='source-resource', failure_code=73, current_event=event)
        value.associate_exception(consumed, validity_range=1, time_nanos=11)
        value.consume_exception()
        value.associate_exception(error, validity_range=90, time_nanos=123)
        finish_main(group, value.snapshot())
        prior = group.source_return_values('main')
        result = group.evaluate_source_end_return('main', 'main-end')
        self.assertIs(result, prior)
        self.assertEqual((result.return_value, result.failure_code, result.return_message), (-17, 73, 'source-resource'))
        self.assertIs(result.current_event, event)
        self.assertIs(result.associated_exception, error)
        self.assertEqual((result.exception_validity_range, result.exception_time_nanos), (90, 123))
        self.assertTrue(result.is_dummy)

    def test_guard_end_uses_its_own_holder_and_does_not_consume_pending_main(self):
        _, group = end_fixture()
        main = group.advance('main')
        group.prepare_source_return_values('main', main)
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'apply_local_action')
        group.advance('guard-0')
        main_before, status = group.source_return_values('main'), group.status
        end = group.evaluate_source_end_return('guard-0', 'end-0')
        self.assertIsNot(end, main_before)
        self.assertTrue(end.is_dummy)
        self.assertIs(group.advance('main'), main)
        self.assertEqual(group.status, status)

    def test_wrong_unreached_or_cross_root_end_never_creates_a_holder(self):
        _, group = end_fixture()
        for root, node in [('main', 'main-end'), ('main', 'end-0'), ('guard-0', 'main-end'),
                           ('main', 'foreign'), ('main', None), ('foreign', 'main-end')]:
            with self.subTest(root=root, node=node), self.assertRaises(ValueError):
                group.evaluate_source_end_return(root, node)
        self.assertTrue(all(group.source_return_values(root) is None for root in group.root_ids))
        finish_main(group)
        with self.assertRaises(ValueError):
            group.evaluate_source_end_return('main', 'end-0')
        self.assertIsNone(group.source_return_values('main'))

    def test_non_end_source_exhaustion_has_no_end_return_description(self):
        source, group = end_fixture()
        source._nodes['call']['oidNext'] = None
        operation = group.advance('main')
        group.invoke('main', operation, 'complete', execution_succeeded=True, field_updates={})
        self.assertEqual(group.status['source_end_roots'], ('main',))
        for oid in ['call', 'main-end']:
            with self.subTest(oid=oid), self.assertRaises(ValueError):
                group.evaluate_source_end_return('main', oid)
        self.assertIsNone(group.source_return_values('main'))

    def test_async_child_remains_owned_after_end_and_never_supplies_scalar_result(self):
        _, group = end_fixture(asynchronous=True)
        operation = finish_main(group)
        before = group.status
        result = group.evaluate_source_end_return('main', 'main-end')
        self.assertTrue(result.is_dummy)
        self.assertEqual(group.status, before)
        self.assertEqual(group.status['owned_operations'], 1)
        group.invoke('main', operation, 'finish_async', execution_succeeded=True,
                     field_updates={'count': 7}, source_return_values=packet(81))
        self.assertIs(group.evaluate_source_end_return('main', 'main-end'), result)
        self.assertEqual(group.fields['count'], 7)
        self.assertEqual(group.status['owned_operations'], 0)

    def test_guard_restart_invalidates_ended_position_until_it_reaches_an_end_again(self):
        _, group = end_fixture()
        group.advance('main')
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'apply_local_action')
        group.advance('guard-0')
        result = group.evaluate_source_end_return('guard-0', 'end-0')
        group.update_fields({'hasError': False}); group.notify_data_model_changed()
        group.update_fields({'hasError': True}); group.notify_data_model_changed()
        self.assertIsNotNone(group.advance('guard-0'))
        with self.assertRaises(ValueError):
            group.evaluate_source_end_return('guard-0', 'end-0')
        self.assertIs(group.source_return_values('guard-0'), result)

    def test_interruption_or_unqualified_expression_cannot_evaluate_end_values(self):
        source, group = end_fixture()
        finish_main(group)
        for description in [dict(parmName='count', stringResourceOID=None),
                            dict(parmName=None, stringResourceOID='resource')]:
            source._end_descriptions['main-end'] = description
            with self.subTest(description=description), self.assertRaisesRegex(ValueError, 'expression-unqualified'):
                group.evaluate_source_end_return('main', 'main-end')
            self.assertIsNone(group.source_return_values('main'))
        source._end_descriptions['main-end'] = dict(parmName=None, stringResourceOID=None)
        group.interrupt('controlled-freeze')
        with self.assertRaisesRegex(ValueError, 'interrupted'):
            group.evaluate_source_end_return('main', 'main-end')
        self.assertIsNone(group.source_return_values('main'))

