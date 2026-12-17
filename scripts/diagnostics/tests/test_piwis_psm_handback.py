"""Source controller observations gate returned calls, without engine threads."""
from dataclasses import FrozenInstanceError
from types import SimpleNamespace
import unittest

from scripts.diagnostics.piwis_psm_handback import PsmSourceCallHandback
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture
from scripts.diagnostics.tests.test_piwis_psm_returns import packet
from scripts.diagnostics.tests.test_piwis_psm_call_return_notifications import observe


def complete(group, *, mode=None):
    op=group.advance('main')
    group.prepare_source_return_values('main',op)
    group.invoke('main',op,'call_parameters')
    group.invoke('main',op,'complete_bound_call',outputs={'count':9},execution_succeeded=True,
                 source_return_values=packet(42),source_handback=mode)
    return op


class PiwisPsmHandbackTests(unittest.TestCase):
    def test_notification_gate_and_all_accepted_modes_preserve_or_select_exact_flags(self):
        for needs in (False,True):
            for mode in (None,'run','step','no-change'):
                for current in (False,True):
                    with self.subTest(needs=needs,mode=mode,current=current):
                        handback=PsmSourceCallHandback(needs,mode)
                        if needs and mode is None:
                            with self.assertRaisesRegex(ValueError,'null-controller-result'):
                                handback.resolve_dynamic_step(current)
                        else:
                            expected=current if not needs or mode=='no-change' else mode=='step'
                            self.assertIs(handback.resolve_dynamic_step(current),expected)

    def test_observation_is_immutable_and_rejects_stop_alias_and_non_exact_types(self):
        handback=PsmSourceCallHandback(True,'step')
        with self.assertRaises(FrozenInstanceError):handback.returned_mode='run'
        for needs,mode in [(1,'run'),(None,'run'),(True,'stop'),(True,'RUN'),(True,1)]:
            with self.subTest(needs=needs,mode=mode),self.assertRaises(ValueError):
                PsmSourceCallHandback(needs,mode)
        with self.assertRaises(ValueError):handback.resolve_dynamic_step(1)

    def test_step_is_applied_after_current_outputs_notification_and_reposition(self):
        _,group=fixture();group.advance('main');events=observe(group,'main')
        complete(group,mode=PsmSourceCallHandback(True,'step'))
        self.assertEqual([e['position']['current'] for e in events],['call'])
        self.assertEqual(events[0]['fields']['count'],9)
        self.assertEqual(events[0]['scalar'].return_value,42)
        self.assertEqual(group.status['source_positions']['main'],dict(current='main-end',previous='call'))
        self.assertEqual(group.status['call_step_roots'],('main',))
        self.assertEqual(group.status['source_dynamic_step_roots'],('main',))
        for _ in range(2):self.assertEqual(group.advance('main').kind,'call-step')
        self.assertNotIn('main-end',group._lanes['main'].trace)

    def test_no_change_and_notification_disabled_keep_preexisting_source_step(self):
        for mode in (None,PsmSourceCallHandback(True,'no-change'),PsmSourceCallHandback(False,'run')):
            with self.subTest(mode=mode):
                _,group=fixture();group.set_source_dynamic_step('main',enabled=True)
                complete(group,mode=mode)
                self.assertEqual(group.status['call_step_roots'],('main',))

    def test_run_overrides_step_and_no_change_run_does_not_pause(self):
        for old,mode in [(True,PsmSourceCallHandback(True,'run')),
                         (False,PsmSourceCallHandback(True,'no-change'))]:
            _,group=fixture();group.set_source_dynamic_step('main',enabled=old)
            complete(group,mode=mode)
            self.assertEqual(group.status['call_step_roots'],())
            self.assertEqual(group.status['source_dynamic_step_roots'],())
            self.assertIsNone(group.advance('main'))

    def test_mode_applies_even_when_return_reposition_exhausts_source(self):
        source,group=fixture();source._nodes['call']['oidNext']=None
        complete(group,mode=PsmSourceCallHandback(True,'step'))
        self.assertEqual(group.status['source_dynamic_step_roots'],('main',))
        self.assertEqual(group.status['call_step_roots'],())
        self.assertIn('main',group.status['source_end_roots'])
        with self.assertRaises(ValueError):group.resume_source_call_step('main')

    def test_null_controller_result_freezes_after_known_result_and_prepared_work(self):
        source,group=fixture();source._nodes['call']['oidNext']='next'
        source._nodes['next']=dict(oid='next',nodeType=4,oidNext='main-end',shouldStartAsynchronously=False)
        source._calls['next']='Scc_next_explicit_model'
        with self.assertRaisesRegex(ValueError,'null-controller-result'):
            complete(group,mode=PsmSourceCallHandback(True,None))
        self.assertEqual(group.fields['count'],9)
        self.assertEqual(group.source_return_values('main').return_value,42)
        self.assertEqual(group.status['source_positions']['main']['current'],'next')
        self.assertEqual(group.status['owned_operations'],1)
        self.assertEqual(group.status['source_failure']['phase'],'call-handback')
        with self.assertRaises(ValueError):group.advance('main')
        with self.assertRaises(ValueError):group.resume_source_call_step('main')

    def test_step_cannot_be_crossed_by_model_event_or_prepared_operation(self):
        source,group=fixture();source._nodes['call']['oidNext']='next'
        source._nodes['next']=dict(oid='next',nodeType=4,oidNext='main-end',shouldStartAsynchronously=False)
        source._calls['next']='Scc_next_explicit_model'
        complete(group,mode=PsmSourceCallHandback(True,'step'))
        pending=group._lanes['main']._pending
        self.assertIsNotNone(pending)
        self.assertIsNone(group.dispatch_model_change('main'))
        with self.assertRaisesRegex(ValueError,'source-call-step-paused'):
            group.invoke('main',pending,'complete',field_updates={'count':12},execution_succeeded=True)
        self.assertEqual(group.fields['count'],9)
        self.assertIs(group._lanes['main']._pending,pending)

    def test_explicit_resume_only_releases_gate_and_mode_change_alone_does_not(self):
        _,group=fixture();complete(group,mode=PsmSourceCallHandback(True,'step'))
        before=group.status['source_positions']['main'];trace=group._lanes['main'].trace
        group.set_source_dynamic_step('main',enabled=False)
        self.assertEqual(group.advance('main').kind,'call-step')
        group.resume_source_call_step('main')
        self.assertEqual(group.status['source_positions']['main'],before)
        self.assertEqual(group._lanes['main'].trace,trace)
        with self.assertRaises(ValueError):group.resume_source_call_step('main')
        self.assertIsNone(group.advance('main'))

    def test_async_late_result_can_update_outputs_during_pause_without_resuming(self):
        source,group=fixture(asynchronous=True);source._nodes['call']['oidNext']='current'
        source._nodes['current']=dict(oid='current',nodeType=4,oidNext='main-end',shouldStartAsynchronously=False)
        source._calls['current']='Scc_current_explicit_model'
        old=group.advance('main');group.invoke('main',old,'complete',field_updates={},execution_succeeded=True)
        current=group.advance('main')
        group.invoke('main',current,'complete',field_updates={'count':3},execution_succeeded=True,
                     source_handback=PsmSourceCallHandback(True,'step'))
        position=group.status['source_positions']['main'];events=observe(group,'main')
        group.invoke('main',old,'finish_async',field_updates={'count':8},execution_succeeded=True)
        self.assertEqual(group.fields['count'],8);self.assertEqual(len(events),1)
        self.assertEqual(group.status['source_positions']['main'],position)
        self.assertEqual(group.status['call_step_roots'],('main',))
        self.assertEqual(group.advance('main').kind,'call-step')

    def test_handback_on_async_or_nonreturn_adapter_is_rejected_before_effects(self):
        for asynchronous,method in [(True,'complete'),(False,'call_parameters')]:
            _,group=fixture(asynchronous=asynchronous);op=group.advance('main');before=group.fields
            with self.assertRaisesRegex(ValueError,'not-a-sync-return'):
                group.invoke('main',op,method,source_handback=PsmSourceCallHandback(True,'step'))
            self.assertEqual(group.fields,before);self.assertIs(group.advance('main'),op)
        _,group=fixture();op=group.advance('guard-0')
        with self.assertRaisesRegex(ValueError,'not-a-sync-return'):
            group.invoke('guard-0',op,'apply_local_action',source_handback=PsmSourceCallHandback(True,'step'))
        self.assertEqual(group.fields['count'],0)

    def test_nested_decision_is_prepared_before_mode_gate_without_executing_next_jump(self):
        source,group=fixture();source._nodes['call']['oidNext']='decision'
        source._nodes['decision']=dict(oid='decision',nodeType=2)
        source._nodes['jump']=dict(oid='jump',nodeType=7,oidNext='main-end')
        group._decisions.snapshot=lambda *a,**kw:SimpleNamespace(kind='structural-next',next_oid='jump')
        group.advance('main');events=observe(group,'main');complete(group,mode=PsmSourceCallHandback(True,'step'))
        self.assertEqual([e['origin'] for e in events],[None,'main'])
        self.assertEqual(group.status['source_positions']['main']['current'],'jump')
        self.assertNotIn('jump',group._lanes['main'].trace)
        self.assertEqual(group.advance('main').kind,'call-step')

    def test_guard_initial_and_restart_mode_preserves_observed_step(self):
        _,group=fixture();group.set_source_dynamic_step('guard-0',enabled=True)
        self.assertEqual(group.advance('guard-0').kind,'guard-step')
        group.resume_guard_step('guard-0');op=group.advance('guard-0')
        group.invoke('guard-0',op,'apply_local_action');self.assertIsNone(group.advance('guard-0'))
        group.update_fields({'hasError':False});group.notify_data_model_changed()
        group.update_fields({'hasError':True});group.notify_data_model_changed()
        group.advance('guard-0')
        self.assertIn('guard-0',group.status['source_dynamic_step_roots'])

    def test_unknown_child_result_does_not_apply_returned_mode(self):
        _,group=fixture();op=group.advance('main')
        group.invoke('main',op,'complete',field_updates={},execution_succeeded=False,
                     source_handback=PsmSourceCallHandback(True,'step'))
        self.assertEqual(group.status['source_dynamic_step_roots'],())
        self.assertEqual(group.status['call_step_roots'],())
        self.assertEqual(group.status['owned_operations'],1)

    def test_mode_observation_cannot_change_frozen_group_or_accept_integer(self):
        _,group=fixture()
        with self.assertRaises(ValueError):group.set_source_dynamic_step('main',enabled=1)
        group.interrupt('explicit-test')
        with self.assertRaises(ValueError):group.set_source_dynamic_step('main',enabled=True)

