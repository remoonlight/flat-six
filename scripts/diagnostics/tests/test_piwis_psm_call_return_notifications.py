"""Owned call returns publish current outputs before synchronous repositioning."""
from types import SimpleNamespace
import unittest

from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture
from scripts.diagnostics.tests.test_piwis_psm_returns import packet,two_calls,finish_first


def observe(group, root):
    events=[];notify=group.notify_data_model_changed
    def recorded(**kwargs):
        events.append(dict(origin=kwargs.get('origin_root_oid'),fields=group.fields,
                           position=dict(group.status['source_positions'][root]),
                           scalar=group.source_return_values(root),owned=group.status['owned_operations']))
        return notify(**kwargs)
    group.notify_data_model_changed=recorded
    return events


class PiwisPsmCallReturnNotificationTests(unittest.TestCase):
    def test_current_outputs_and_scalar_are_visible_before_caller_moves(self):
        _,group=fixture();operation=group.advance('main')
        group.prepare_source_return_values('main',operation)
        group.invoke('main',operation,'call_parameters');events=observe(group,'main')
        group.invoke('main',operation,'complete_bound_call',outputs={'count':9},execution_succeeded=True,
                     source_return_values=packet(42,return_message='resource',failure_code=7))
        self.assertEqual(len(events),1)
        self.assertIsNone(events[0]['origin'])
        self.assertEqual(events[0]['position'],dict(current='call',previous='main'))
        self.assertEqual(events[0]['fields']['count'],9)
        self.assertEqual((events[0]['scalar'].return_value,events[0]['scalar'].failure_code),(42,7))
        self.assertEqual(events[0]['owned'],1)
        self.assertEqual(group.status['source_positions']['main'],dict(current='main-end',previous='call'))
        self.assertEqual(group.status['source_end_roots'],())
        self.assertIn('main',group.status['pending_model_change_roots'])
        self.assertIsNone(group._lanes['main']._parameter_return_hook)

    def test_unchanged_outputs_still_notify_without_a_field_delta_test(self):
        _,group=fixture();op=group.advance('main');group.invoke('main',op,'call_parameters')
        events=observe(group,'main');group.invoke('main',op,'complete_bound_call',outputs={'count':0},execution_succeeded=True)
        self.assertEqual(len(events),1);self.assertEqual(events[0]['fields']['count'],0)

    def test_nested_decision_notification_follows_global_return_notification(self):
        source,group=fixture();source._nodes['call']['oidNext']='decision'
        source._nodes['decision']=dict(oid='decision',nodeType=2)
        group._decisions.snapshot=lambda *a,**kw:SimpleNamespace(kind='structural-next',next_oid='main-end')
        op=group.advance('main');group.invoke('main',op,'call_parameters');events=observe(group,'main')
        group.invoke('main',op,'complete_bound_call',outputs={'count':8},execution_succeeded=True)
        self.assertEqual([e['origin'] for e in events],[None,'main'])
        self.assertEqual([e['position']['current'] for e in events],['call','main-end'])
        self.assertTrue(all(e['fields']['count']==8 for e in events))

    def test_immediate_sync_guard_exhaustion_does_not_add_an_outer_step_notification(self):
        source,group=fixture();source._nodes['action-0']['nodeType']=4
        source._nodes['action-0']['oidNext']=None;source._calls['action-0']='Scc_explicit_model'
        op=group.advance('guard-0');events=observe(group,'guard-0')
        group.invoke('guard-0',op,'complete',field_updates={'count':7},execution_succeeded=True)
        self.assertEqual([e['origin'] for e in events],[None])
        self.assertEqual(events[0]['position']['current'],'action-0')
        self.assertIn('guard-0',group.status['source_end_roots'])

    def test_async_start_does_not_publish_a_return_and_finish_never_repositions_or_copies_scalar(self):
        _,group=two_calls(asynchronous=True);finish_first(group)
        op=group.advance('main');events=observe(group,'main')
        group.invoke('main',op,'complete',field_updates={},execution_succeeded=True)
        self.assertEqual(events,[])
        group.advance('main');before=group.status['source_positions']['main']
        group.invoke('main',op,'finish_async',field_updates={'count':19},execution_succeeded=True,source_return_values=packet(99))
        self.assertEqual(len(events),1);self.assertIsNone(events[0]['origin'])
        self.assertEqual(events[0]['fields']['count'],19)
        self.assertEqual(events[0]['scalar'].return_value,21)
        self.assertEqual(group.status['source_positions']['main'],before)
        self.assertEqual(group.source_return_values('main').return_value,21)
        self.assertEqual(group.status['owned_operations'],0)

    def test_async_return_does_not_consume_or_move_another_current_owned_call(self):
        source,group=fixture(asynchronous=True)
        source._nodes['call']['oidNext']='later';source._nodes['later']=dict(oid='later',nodeType=4,oidNext='main-end',shouldStartAsynchronously=False)
        source._calls['later']='Scc_other_model'
        old=group.advance('main');group.invoke('main',old,'complete',field_updates={},execution_succeeded=True)
        current=group.advance('main');before=group.status['source_positions']['main'];events=observe(group,'main')
        group.invoke('main',old,'finish_async',field_updates={'count':5},execution_succeeded=True)
        self.assertEqual(len(events),1)
        self.assertEqual(group.status['source_positions']['main'],before)
        self.assertIs(group.advance('main'),current)
        self.assertEqual(group.status['owned_operations'],1)

    def test_unknown_call_result_never_publishes_an_incoming_scalar_or_return_notification(self):
        _,group=fixture();op=group.advance('main');group.prepare_source_return_values('main',op)
        group.invoke('main',op,'call_parameters');events=observe(group,'main')
        group.invoke('main',op,'complete_bound_call',outputs={'count':7},execution_succeeded=False,source_return_values=packet(88))
        self.assertEqual(events,[]);self.assertEqual(group.source_return_values('main').return_value,0)
        self.assertEqual(group.status['owned_operations'],1)
        self.assertIsNone(group._lanes['main']._parameter_return_hook)

    def test_return_notification_failure_keeps_copied_values_and_unmoved_owned_call(self):
        _,group=fixture();op=group.advance('main');group.prepare_source_return_values('main',op)
        group.invoke('main',op,'call_parameters')
        group.notify_data_model_changed=lambda **kw:(_ for _ in ()).throw(RuntimeError('controlled'))
        with self.assertRaises(RuntimeError):
            group.invoke('main',op,'complete_bound_call',outputs={'count':9},execution_succeeded=True,source_return_values=packet(42))
        self.assertEqual(group.fields['count'],9);self.assertEqual(group.source_return_values('main').return_value,42)
        self.assertEqual(group.status['source_positions']['main']['current'],'call')
        self.assertEqual(group.status['owned_operations'],1)
        self.assertEqual(group.status['source_failure']['phase'],'parameters-returned')
        self.assertIsNone(group._lanes['main']._parameter_return_hook)
        with self.assertRaises(ValueError):group.invoke('main',op,'complete_bound_call',outputs={'count':10},execution_succeeded=True)

    def test_reposition_failure_does_not_recreate_the_already_returned_child(self):
        source,group=fixture();source._nodes['call']['oidNext']='decision';source._nodes['decision']=dict(oid='decision',nodeType=2)
        op=group.advance('main');group.invoke('main',op,'call_parameters')
        group._decisions.snapshot=lambda *a,**kw:(_ for _ in ()).throw(RuntimeError('controlled'))
        with self.assertRaises(RuntimeError):group.invoke('main',op,'complete_bound_call',outputs={'count':8},execution_succeeded=True)
        self.assertEqual(group.fields['count'],8);self.assertEqual(group.status['owned_operations'],0)
        self.assertEqual(group.status['source_failure']['phase'],'after-call-return')
        with self.assertRaises(ValueError):group.advance('main')

    def test_async_notification_failure_preserves_the_child_and_does_not_replay_it(self):
        _,group=fixture(asynchronous=True);op=group.advance('main')
        group.invoke('main',op,'complete',field_updates={},execution_succeeded=True);before=group.status['source_positions']['main']
        group.notify_data_model_changed=lambda **kw:(_ for _ in ()).throw(RuntimeError('controlled'))
        with self.assertRaises(RuntimeError):group.invoke('main',op,'finish_async',field_updates={'count':5},execution_succeeded=True)
        self.assertEqual(group.fields['count'],5);self.assertEqual(group.status['source_positions']['main'],before)
        self.assertEqual(group.status['owned_operations'],1)
        self.assertIs(group._lanes['main']._async[id(op)],op)
        self.assertIsNone(group._lanes['main']._parameter_return_hook)

    def test_replacement_adapter_state_is_adopted_before_return_observers_read_it(self):
        _,group=fixture();op=group.advance('main');group.invoke('main',op,'call_parameters')
        lane=group._lanes['main'];complete=lane.complete_bound_call
        def replaced(operation,**kwargs):
            lane._state=dict(lane._state,name='current-adapter-state')
            return complete(operation,**kwargs)
        lane.complete_bound_call=replaced;events=observe(group,'main')
        group.invoke('main',op,'complete_bound_call',outputs={'count':4},execution_succeeded=True)
        self.assertEqual(events[0]['fields']['name'],'current-adapter-state')
        self.assertEqual(events[0]['fields']['count'],4)
        self.assertTrue(all(l._state is group._fields for l in group._lanes.values()))

    def test_return_reposition_prepares_an_end_without_executing_it(self):
        _,group=fixture();op=group.advance('main');events=observe(group,'main')
        group.invoke('main',op,'complete',field_updates={},execution_succeeded=True)
        self.assertEqual(group.status['source_positions']['main']['current'],'main-end')
        self.assertNotIn('main-end',group._lanes['main'].trace)
        self.assertEqual(group.status['source_end_roots'],())
        self.assertEqual(len(events),1)

