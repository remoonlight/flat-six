"""Owned D-PDU initialization failures with Python DLL/OS models only."""
import contextlib
import io
import json
import threading
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from scripts.diagnostics import vnci, pt3g
from scripts.diagnostics.elm import ElmError


class DriverModel:
    def __init__(self, construct=0, destruct=0, directory_error=False):
        self.calls=[]; self.allocated=False
        self.directory=Mock()
        if directory_error: self.directory.close.side_effect=OSError('SYNTHETIC directory close')
        names=set(vnci.NativeDpu.export_signatures())
        self.dll=SimpleNamespace(**{n:Mock(return_value=0) for n in names})
        def entered(value):
            if isinstance(value,Exception): raise value
            return value
        def create(*args):
            self.calls.append('construct'); self.allocated=True
            return entered(construct)
        def destroy(*args):
            self.calls.append('destruct'); result=entered(destruct)
            if result==0: self.allocated=False
            return result
        self.dll.PDUConstruct.side_effect=create
        self.dll.PDUDestruct.side_effect=destroy


class NativeInitializationTests(unittest.TestCase):
    BACKENDS=((vnci,vnci.NativeDpu,'vnci'),(pt3g,pt3g.NativeAdapter,'pt3g'))

    @contextlib.contextmanager
    def environment(self,module,model,*,directory_open_error=None,load_error=None):
        with contextlib.ExitStack() as stack:
            stack.enter_context(patch.object(module.sys,'platform','win32'))
            stack.enter_context(patch.object(module,'verify_vendor_files'))
            directory=stack.enter_context(patch.object(module.os,'add_dll_directory',
                return_value=model.directory,side_effect=directory_open_error,create=True))
            loader=stack.enter_context(patch.object(module.c,'WinDLL',
                return_value=model.dll,side_effect=load_error,create=True))
            if module is pt3g: stack.enter_context(patch.object(pt3g,'verify_windows_config',return_value={}))
            yield directory,loader

    def instance(self,cls):
        native=cls.__new__(cls)
        # Only synthetic reservations are released after tests deliberately
        # retain an unqualified native-close result.
        self.addCleanup(vnci._release_native_context,native)
        return native

    def failed(self,module,cls,model,**options):
        native=self.instance(cls)
        with self.environment(module,model,**options),self.assertRaises(vnci.NativeInitializationError) as caught:
            cls.__init__(native,Path('/SYNTHETIC/driver'))
        return native,caught.exception

    def test_failed_or_throwing_construct_destructs_its_owned_context_exactly_once(self):
        for module,cls,brand in self.BACKENDS:
            for failure in (0x60,OSError('SYNTHETIC construct interrupted')):
                model=DriverModel(construct=failure)
                native,error=self.failed(module,cls,model)
                self.assertEqual(error.adapter_brand,brand)
                self.assertEqual(model.calls,['construct','destruct'])
                self.assertFalse(model.allocated)
                model.directory.close.assert_called_once()
                report=error.initialization_cleanup
                self.assertEqual(report['errors'],[])
                self.assertTrue(report['constructAttempted'])
                self.assertFalse(report['ecuRestorationProven'])
                copy=error.initialization_cleanup; copy['errors'].append('changed')
                self.assertEqual(native.close(),report)
                self.assertEqual(native.close(),report)
                self.assertEqual(model.calls,['construct','destruct'])
                with self.assertRaises(ElmError): native.call('PDUConstruct',None,None)

    def test_failures_before_construct_do_not_call_destruct_and_release_the_reservation(self):
        for module,cls,brand in self.BACKENDS:
            for phase in ('directory','load','bindings'):
                model=DriverModel()
                options={}
                if phase=='directory': options['directory_open_error']=OSError('SYNTHETIC directory open')
                if phase=='load': options['load_error']=OSError('SYNTHETIC load failed')
                if phase=='bindings': del model.dll.PDUDestruct
                native,error=self.failed(module,cls,model,**options)
                self.assertEqual(model.calls,[])
                self.assertFalse(error.initialization_cleanup['constructAttempted'])
                self.assertEqual(error.initialization_cleanup['errors'],[])
                self.assertEqual(model.directory.close.call_count,0 if phase=='directory' else 1)
                fresh=self.instance(cls); fresh_model=DriverModel()
                with self.environment(module,fresh_model): cls.__init__(fresh,Path('/SYNTHETIC/driver'))
                self.assertEqual(fresh.close()['errors'],[])

    def test_failed_cleanup_is_retained_and_cannot_be_retried_or_replaced(self):
        for module,cls,brand in self.BACKENDS:
            for failure in ('destruct-status','destruct-exception','directory'):
                model=DriverModel(construct=0x60,
                    destruct=0x60 if failure=='destruct-status' else OSError('SYNTHETIC destructor') if failure=='destruct-exception' else 0,
                    directory_error=failure=='directory')
                native,error=self.failed(module,cls,model)
                report=error.initialization_cleanup
                self.assertTrue(report['errors'])
                self.assertIn(brand+'-initialization-cleanup-failed',str(error))
                self.assertEqual(model.calls,['construct','destruct'])
                self.assertEqual(native.close(),report)
                second=self.instance(cls); second_model=DriverModel()
                with self.environment(module,second_model) as (directory,loader),self.assertRaisesRegex(ElmError,'native-context-in-use'):
                    cls.__init__(second,Path('/SYNTHETIC/other-copy'))
                directory.assert_not_called();loader.assert_not_called()
                self.assertEqual(second_model.calls,[])
                self.assertEqual(native.close(),report)
                vnci._release_native_context(native)

    def test_second_constructor_cannot_destruct_an_existing_owner_even_at_another_path(self):
        for module,cls,brand in self.BACKENDS:
            owner=self.instance(cls); model=DriverModel()
            with self.environment(module,model): cls.__init__(owner,Path('/SYNTHETIC/driver'))
            second=self.instance(cls); other=DriverModel()
            with self.environment(module,other) as (directory,loader),self.assertRaisesRegex(ElmError,'native-context-in-use'):
                cls.__init__(second,Path('/SYNTHETIC/copy'))
            self.assertTrue(model.allocated);self.assertEqual(model.calls,['construct'])
            directory.assert_not_called();loader.assert_not_called()
            self.assertTrue(second.close()['errors'])
            self.assertEqual(owner.close()['errors'],[])
            self.assertFalse(model.allocated)
            third=self.instance(cls)
            with self.environment(module,other): cls.__init__(third,Path('/SYNTHETIC/copy'))
            self.assertEqual(third.close()['errors'],[])

    def test_different_library_families_keep_independent_owners(self):
        owners=[]
        for module,cls,brand in self.BACKENDS:
            native=self.instance(cls); model=DriverModel()
            with self.environment(module,model): cls.__init__(native,Path('/SYNTHETIC/driver'))
            owners.append((native,model))
        owners[0][0].close()
        self.assertTrue(owners[1][1].allocated)
        owners[1][0].close()
        self.assertTrue(all(model.calls==['construct','destruct'] for native,model in owners))

    def test_concurrent_constructor_is_rejected_before_entering_the_other_context(self):
        for module,cls,brand in self.BACKENDS:
            owner=self.instance(cls); model=DriverModel(construct=0x60)
            entered=threading.Event(); finish=threading.Event(); failures=[]
            original=model.dll.PDUConstruct.side_effect
            def construct(*args):
                entered.set()
                if not finish.wait(2):raise AssertionError('synthetic constructor wait timeout')
                return original(*args)
            model.dll.PDUConstruct.side_effect=construct
            def worker():
                try:cls.__init__(owner,Path('/SYNTHETIC/driver'))
                except Exception as error:failures.append(error)
            with self.environment(module,model):
                thread=threading.Thread(target=worker);thread.start()
                try:
                    self.assertTrue(entered.wait(2))
                    other=self.instance(cls); second_model=DriverModel()
                    with self.environment(module,second_model) as (directory,loader),self.assertRaisesRegex(ElmError,'native-context-in-use'):
                        cls.__init__(other,Path('/SYNTHETIC/copy'))
                    directory.assert_not_called();loader.assert_not_called()
                    self.assertEqual(second_model.calls,[])
                finally:finish.set();thread.join(3)
            self.assertFalse(thread.is_alive());self.assertEqual(len(failures),1)
            self.assertIsInstance(failures[0],vnci.NativeInitializationError)
            self.assertEqual(owner.close()['errors'],[])
            self.assertEqual(model.calls,['construct','destruct'])

    def test_failed_normal_close_keeps_its_reservation_and_first_report(self):
        for module,cls,brand in self.BACKENDS:
            owner=self.instance(cls); model=DriverModel(destruct=0x60)
            with self.environment(module,model): cls.__init__(owner,Path('/SYNTHETIC/driver'))
            report=owner.close();self.assertTrue(report['errors'])
            second=self.instance(cls);other=DriverModel()
            with self.environment(module,other),self.assertRaisesRegex(ElmError,'native-context-in-use'):
                cls.__init__(second,Path('/SYNTHETIC/copy'))
            self.assertEqual(owner.close(),report)
            self.assertEqual(model.calls,['construct','destruct'])
            vnci._release_native_context(owner)

    def test_monitor_reports_only_its_own_successful_initialization_cleanup_as_stopped(self):
        for module,cls,brand in self.BACKENDS:
            for cleanup_failure in (False,True):
                model=DriverModel(construct=0x60,destruct=0x60 if cleanup_failure else 0)
                native,error=self.failed(module,cls,model)
                def factory(*args,**kwargs): raise error
                output=io.StringIO()
                status=vnci.run_monitor(brand+':10001',stdout=output,max_samples=1,client_factory=factory)
                docs=[json.loads(line) for line in output.getvalue().splitlines()]
                self.assertEqual(status,1)
                self.assertEqual(docs[-1]['type'],'error' if cleanup_failure else 'stopped')
                self.assertEqual(bool(docs[-1]['restoration']['errors']),cleanup_failure)
                self.assertFalse(any(d['type']=='handshake' for d in docs))
                if cleanup_failure: vnci._release_native_context(native)
        native,error=self.failed(pt3g,pt3g.NativeAdapter,DriverModel(construct=0x60))
        output=io.StringIO()
        vnci.run_monitor('vnci:10001',stdout=output,max_samples=1,client_factory=Mock(side_effect=error))
        self.assertFalse(any(json.loads(line)['type']=='stopped' for line in output.getvalue().splitlines()))

    def test_manufacturer_factory_failure_preserves_the_actual_cleanup_outcome(self):
        from scripts.diagnostics.manufacturer_transport import _client_cycles
        from scripts.diagnostics.tests.test_manufacturer_uds_source import model_contract,PROFILES
        from scripts.diagnostics.pdk_read import SOURCE_CATALOG
        p=dict(profileId=PROFILES[5],ecuIds=[5],generation=None,status='definition-only',parameters=[],identity=[])
        contract={**model_contract(5),'groups':[],'generation':'981','sourceCatalogId':SOURCE_CATALOG}
        for cleanup_failure in (False,True):
            native,error=self.failed(vnci,vnci.NativeDpu,DriverModel(construct=0x60,destruct=0x60 if cleanup_failure else 0))
            factory=Mock(side_effect=error)
            with patch('scripts.diagnostics.manufacturer_transport.prepared_read_contract',return_value=contract):
                out=_client_cycles(p,[],factory,physical=True,source='independent-manufacturer-read',transport_kind='d-pdu-iso-tp')
            self.assertFalse(out['ok']);self.assertEqual(out['transport']['closed'],not cleanup_failure)
            self.assertEqual(bool(out['transport']['closeErrors']),cleanup_failure)
            self.assertEqual(out['samples'],[]);factory.assert_called_once()
            if cleanup_failure:vnci._release_native_context(native)

    def test_failed_replacement_constructor_cannot_borrow_the_previous_clients_close(self):
        from scripts.diagnostics.manufacturer_transport import _client_cycles
        from scripts.diagnostics.tests.test_manufacturer_uds_source import model_contract,model_responses,PROFILES
        from scripts.diagnostics.tests.test_realtime_preparation import field
        from scripts.diagnostics.pdk_read import SOURCE_CATALOG
        p=dict(profileId=PROFILES[5],ecuIds=[5],generation=None,status='definition-only',
               parameters=[field('a','22F100')],identity=[],checklist=[])
        contract={**model_contract(5),'generation':'981','sourceCatalogId':SOURCE_CATALOG,
                  'groups':[{'requestHex':'22F100'}]}
        for mode in ('clean-native-failure','unknown-native-failure','unknown-open-failure'):
            error=OSError('SYNTHETIC replacement open failed')
            native=None
            if mode!='unknown-open-failure':
                native,error=self.failed(vnci,vnci.NativeDpu,DriverModel(construct=0x60,destruct=0x60 if mode=='unknown-native-failure' else 0))
            client=SimpleNamespace(raw_log=[],allowed=set(),close_restore=Mock(return_value={'errors':[]}),
                validate_adapter=Mock(return_value={}),configure_manufacturer=Mock())
            responses=model_responses(5)
            def request(hx,deadline):
                if hx=='22F100':raise ConnectionError('disconnect')
                return {'ok':True,'payload_hex':responses[hx].hex().upper()}
            client.request=request
            factory=Mock(side_effect=[client,error])
            with patch('scripts.diagnostics.manufacturer_transport.prepared_read_contract',return_value=contract):
                out=_client_cycles(p,['a'*64],factory,physical=True,source='independent-manufacturer-read',
                    transport_kind='d-pdu-iso-tp',streaming=True,wait_retry=lambda episode,attempt,deadline,ready:(ready() or True))
            self.assertFalse(out['ok'],out.get('error'))
            self.assertEqual(factory.call_count,2,out.get('error'))
            client.close_restore.assert_called_once()
            self.assertEqual(out['transport']['closed'],mode=='clean-native-failure')
            self.assertEqual(out['samples'],[])
            if native is not None and mode=='unknown-native-failure':vnci._release_native_context(native)


if __name__=='__main__':unittest.main()
