"""Explicit synthetic graph/adapter tests; no client or original job executes."""
import dataclasses
import threading
import unittest
from types import SimpleNamespace

from scripts.diagnostics.piwis_psm_dispatch import (PsmRollerSourceDispatch,
    PsmSourceExecutionLane,PsmSourceExecutionGroup)
from scripts.diagnostics.piwis_psm_guards import PsmRollerSourceGuards
from scripts.diagnostics.piwis_psm_navigation import PsmSourceStandardNavigation
from scripts.diagnostics.piwis_psm_presentation import PsmSourcePresentationError


def fixture(*, asynchronous=False):
    source=object.__new__(PsmRollerSourceDispatch);source._root='main'
    source._fields={'hasError':'Z','name':'Ljava/lang/String;','count':'I','items':'Ljava/util/List;'}
    nodes=[dict(oid='main',nodeType=9,oidNext='call'),
           dict(oid='call',nodeType=4,oidNext='main-end',shouldStartAsynchronously=asynchronous),
           dict(oid='main-end',nodeType=1,oidNext=None)]
    for i in range(9):nodes.extend([
        dict(oid=f'guard-{i}',nodeType=8,oidNext=f'action-{i}'),
        dict(oid=f'action-{i}',nodeType=12,oidNext=f'end-{i}',shouldStartAsynchronously=False),
        dict(oid=f'end-{i}',nodeType=1,oidNext=None)])
    for node in nodes:node.update(isIgnored=False,ignoreCodeMutex=False)
    source._nodes={n['oid']:n for n in nodes};source._calls={'call':'Scc_fixture'}
    source._bindings=SimpleNamespace(inputs=lambda oid,fields,**kw:dict(arg=fields['name'],alias=fields['items']),
        outputs=lambda oid,outputs,**kw:dict(count=outputs['count']))
    actions=SimpleNamespace(action_ids=tuple(f'action-{i}' for i in range(9)),setup_ids=())
    actions.apply_action=lambda oid,fields:dict(fields,name='guard-change',count=fields['count']+1)
    source._local_readers=(actions,SimpleNamespace(node_ids=()),SimpleNamespace(node_ids=()),SimpleNamespace(action_ids=()))
    def start(fields,*,root_oid):
        decisions=SimpleNamespace(
            standard_navigation=lambda oid:PsmSourceStandardNavigation(oid,source._nodes[oid]['oidNext']),
            reset_guard_partition=lambda oid: ())  # This synthetic graph has no decisions.
        guards=object.__new__(PsmRollerSourceGuards)
        triggers=SimpleNamespace(trigger_ids=tuple(f'guard-{i}' for i in range(9)),evaluate_trigger=lambda oid,state:state['hasError'])
        guards._configure(dict(nodes=nodes),triggers,SimpleNamespace(trigger_ids=()))
        return PsmSourceExecutionLane(source,fields,root_oid,decisions,guards)
    source.start=start
    return source,PsmSourceExecutionGroup(source,dict(hasError=True,name='old',count=0,items=['initial']))


class PiwisPsmSharedModelTests(unittest.TestCase):
    def test_other_lanes_newer_fields_survive_a_pending_call_return(self):
        source,group=fixture();call=group.advance('main')
        prepared=group.invoke('main',call,'call_parameters')
        original_list=prepared['alias'];self.assertEqual(prepared['arg'],'old')
        action=group.advance('guard-0');group.invoke('guard-0',action,'apply_local_action')
        group.update_fields({'name':'new-ui','items':['replacement']})
        self.assertEqual(group.invoke('main',call,'call_parameters')['arg'],'old')
        self.assertIs(group.invoke('main',call,'call_parameters')['alias'],original_list)
        group.invoke('main',call,'complete_bound_call',outputs={'count':7},execution_succeeded=True)
        self.assertEqual(group.fields,dict(hasError=True,name='new-ui',count=7,items=['replacement']))
        self.assertIs(group._lanes['main']._state,group._lanes['guard-0']._state)
        self.assertEqual(group.status['owned_operations'],0)

    def test_clone_foreign_root_and_duplicate_results_cannot_modify_shared_fields(self):
        _,group=fixture();op=group.advance('main');before=group.fields
        for root,token,method in [('guard-0',op,'complete'),('main',dataclasses.replace(op),'complete'),('main',op,'__setattr__')]:
            with self.subTest(root=root,method=method),self.assertRaises(ValueError):
                group.invoke(root,token,method,field_updates={'name':'bad'},execution_succeeded=True)
            self.assertEqual(group.fields,before)
        group.invoke('main',op,'complete',field_updates={'count':3},execution_succeeded=True)
        with self.assertRaises(ValueError):group.invoke('main',op,'complete',field_updates={'count':9},execution_succeeded=True)
        self.assertEqual(group.fields['count'],3)

    def test_explicit_notifications_rearm_only_ended_guard_with_a_falling_edge(self):
        _,group=fixture();op=group.advance('guard-0');group.invoke('guard-0',op,'apply_local_action')
        self.assertIsNone(group.advance('guard-0'));group.notify_data_model_changed()
        self.assertIsNone(group.advance('guard-0'))
        group.update_fields({'hasError':False});group.notify_data_model_changed()
        self.assertIsNone(group.advance('guard-0'))
        group.update_fields({'hasError':True});group.notify_data_model_changed()
        fresh=group.advance('guard-0');self.assertIsNot(fresh,op)
        with self.assertRaises(ValueError):group.invoke('guard-0',op,'apply_local_action')
        group.invoke('guard-0',fresh,'apply_local_action')
        self.assertEqual(group.fields['count'],2)

    def test_async_return_keeps_owner_and_does_not_reposition_other_lane(self):
        _,group=fixture(asynchronous=True);op=group.advance('main')
        group.invoke('main',op,'complete',field_updates={},execution_succeeded=True)
        action=group.advance('guard-0')
        self.assertIsNone(group.advance('main'));self.assertEqual(group.status['owned_operations'],2)
        group.invoke('guard-0',action,'apply_local_action')
        self.assertEqual(group.status['owned_operations'],1)
        group.invoke('main',op,'finish_async',field_updates={'count':9},execution_succeeded=True)
        self.assertEqual(group.fields['name'],'guard-change');self.assertEqual(group.fields['count'],9)
        self.assertIsNone(group.advance('main'));self.assertEqual(group.status['owned_operations'],0)
        with self.assertRaises(ValueError):group.invoke('main',op,'finish_async',field_updates={},execution_succeeded=True)

    def test_unknown_result_interrupts_group_and_preserves_all_unresolved_ownership(self):
        _,group=fixture();op=group.advance('main');action=group.advance('guard-0')
        group.invoke('main',op,'complete',field_updates={},execution_succeeded=False)
        self.assertEqual(group.status['interrupted'],'node-failed-or-unknown')
        self.assertEqual(group.status['owned_operations'],2)
        self.assertEqual(group.status['source_failure'],dict(root_oid='main',node_oid='call',
            phase='complete',reason='node-failed-or-unknown',exception_kind=None))
        with self.assertRaises(ValueError):group.invoke('guard-0',action,'apply_local_action')
        with self.assertRaises(ValueError):group.update_fields({'name':'late'})
        with self.assertRaises(ValueError):group.advance('main')
        self.assertEqual(group.fields['name'],'old')

    def test_source_partial_writes_are_retained_and_do_not_detach_one_lane(self):
        source,group=fixture();op=group.advance('guard-0')
        def fail(oid,fields):
            fields['items'].append('partial')
            raise PsmSourcePresentationError('synthetic source failure',dict(fields,name='partial-name'))
        source._local_readers[0].apply_action=fail
        with self.assertRaises(PsmSourcePresentationError):group.invoke('guard-0',op,'apply_local_action')
        self.assertEqual(group.fields['items'],['initial','partial'])
        self.assertEqual(group.fields['name'],'partial-name')
        self.assertEqual(group.status['interrupted'],'own-action-failed')
        self.assertEqual(group.status['source_failure'],dict(root_oid='guard-0',node_oid='action-0',
            phase='apply_local_action',reason='own-action-failed',exception_kind='PsmSourcePresentationError'))
        self.assertTrue(all(lane._state is group._fields for lane in group._lanes.values()))

    def test_source_action_and_external_update_are_serialized(self):
        source,group=fixture();op=group.advance('guard-0')
        entered,release,attempted,finished=threading.Event(),threading.Event(),threading.Event(),threading.Event();errors=[]
        original=source._local_readers[0].apply_action
        def action(oid,fields):
            entered.set()
            if not release.wait(1):raise AssertionError('synthetic release missing')
            return original(oid,fields)
        source._local_readers[0].apply_action=action
        def run():
            try:group.invoke('guard-0',op,'apply_local_action')
            except Exception as error:errors.append(error)
        def update():
            attempted.set()
            try:group.update_fields({'name':'newer-after-lock'})
            except Exception as error:errors.append(error)
            finished.set()
        first=threading.Thread(target=run);second=threading.Thread(target=update)
        first.start();self.assertTrue(entered.wait(1));second.start();self.assertTrue(attempted.wait(1))
        try:self.assertFalse(finished.wait(.05))
        finally:release.set();first.join(1);second.join(1)
        self.assertFalse(first.is_alive());self.assertFalse(second.is_alive());self.assertFalse(errors)
        self.assertEqual(group.fields['name'],'newer-after-lock');self.assertEqual(group.fields['count'],1)

    def test_unknown_root_and_invalid_ui_fields_are_atomic(self):
        _,group=fixture();before=group.fields
        with self.assertRaises(ValueError):group.advance('foreign')
        for updates in ({'unknown':1},{'count':True},{'name':7}):
            with self.assertRaises(ValueError):group.update_fields(updates)
            self.assertEqual(group.fields,before)
        self.assertEqual(len(group.root_ids),10)
        self.assertIsNone(group.status['interrupted'])
