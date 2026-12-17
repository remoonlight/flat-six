"""Source-session boundaries on synthetic source records and a counted UART.

Actual source/legal-edit/durable-store composition is separately exercised by
obd-swsg-operation.selfcheck.mjs. These unit fixtures do not establish a first
baseline, persist intents, qualify a recipe or represent any vehicle.
"""
from copy import deepcopy
from pathlib import Path
import hashlib
import threading
import unittest
import uuid
from unittest.mock import patch

from scripts.diagnostics.bench import FakeClock
from scripts.diagnostics.elm import ElmError
from scripts.diagnostics.stn_isotp import StnIsoTpClient
from scripts.diagnostics.stn_swsg_coding import StnSwsgCodingSession
from scripts.diagnostics.stn_swsg_coding import _prepare_swsg_context,open_private_swsg_coding
from scripts.diagnostics.tests.test_coding_complete_scope import context
from scripts.diagnostics.tests.test_stn_isotp import Port
from scripts.diagnostics.x431_coding_access import CodingAccessSource
from scripts.diagnostics.swsg_source import DSN_FORMULA


def frames(rx,pdu):
    if len(pdu)<=7:
        items=[bytes([len(pdu)])+pdu+bytes(7-len(pdu))]
    else:
        items=[bytes([0x10|len(pdu)>>8,len(pdu)&255])+pdu[:6]]
        for i,start in enumerate(range(6,len(pdu),7),1):
            part=pdu[start:start+7];items.append(bytes([0x20|(i&15)])+part+bytes(7-len(part)))
    return ''.join(f'{rx:03X} '+b.hex(' ').upper()+'\r' for b in items).encode()+b'>'


class SourcePort(Port):
    def __init__(self,clock,rx,sizes):
        super().__init__(clock);self.rx_id=rx;self.values={h:'00'*n for h,n in sizes.items()};self.pdus=[]
        self.identities={'22F1A2':b'100010','22F190':b'WP0ZZZ98ZES123456','22F1A3':b'001',
            '22F187':b'98163112300','220906':b'0123456789MODEL-SN01','22F189':b'0001','22F1DF':b'\0'}
        self.gateway = dict(self.identities)

    def write(self,data):
        if data.startswith(b'ATCRA '):self.rx_id=int(data[6:].strip(),16)
        if self.count is not None:
            raw=bytes.fromhex(data.decode());self.pdus.append(raw.hex().upper())
            if raw[0]==0x22:
                key=raw.hex().upper();identities=self.gateway if self.rx_id==0x77A else self.identities
                answer=b'\x62'+raw[1:]+(identities[key] if key in identities else bytes.fromhex(self.values[key]))
            elif raw[0]==0x10:answer=b'\x50'+raw[1:2]
            elif raw[0]==0x27:answer=b'\x67'+raw[1:2]+(bytes.fromhex('12345678') if raw[1]&1 else b'')
            elif raw[0]==0x2e:
                key='22'+raw[1:3].hex().upper()
                if key in self.values:self.values[key]=raw[3:].hex().upper()
                answer=b'\x6e'+raw[1:3]
            else:raise AssertionError(raw.hex())
            self.reply=frames(self.rx_id,answer)
        return super().write(data)


class StnSwsgSessionTests(unittest.TestCase):
    def setUp(self):
        from scripts.diagnostics.swsg_coding_write import _recipe_contexts
        rows=deepcopy(_recipe_contexts())
        for row in rows:
            for step in row['recipeSteps'].values():
                step.update(status='sourced',evidence='test-only-memory-fixture')
        p=patch('scripts.diagnostics.swsg_coding_write._recipe_contexts',return_value=rows)
        p.start();self.addCleanup(p.stop)

    def test_partial_or_absent_recipe_stops_before_any_pdu(self):
        s,port,_,_=self.opened(enter=False)
        before=list(port.pdus)
        with patch('scripts.diagnostics.swsg_coding_write._recipe_contexts',return_value=[]):
            with self.assertRaisesRegex(ValueError,'swsg-recipe-step-unresolved'):
                s.__enter__()
        self.assertEqual(port.pdus,before)
        self.assertIsNone(s._sequence)

    def test_static_preparation_is_io_free_and_preserves_independent_values(self):
        s,port,refs,_=self.opened(enter=False);before=list(port.writes)
        with patch('scripts.diagnostics.connection.open_selected_port',side_effect=AssertionError('static preparation opened a device')) as opener:
            prepared=_prepare_swsg_context(s.source,*refs,'2026-10-30')
        self.assertEqual(port.writes,before);opener.assert_not_called()
        self.assertEqual(prepared['values'],(s.profile,s.contract,s.qualification,s.identity,s.tester))
        self.assertEqual(prepared['metadata'],s._metadata);self.assertEqual(prepared['post'],s.post)
        prepared['values'][3]['unitIdentifiers'][0]['pduHex']+='00'
        self.assertEqual(refs[3]['unitIdentifiers'],s.identity['unitIdentifiers'])

    def test_factory_checks_recipe_and_static_context_before_port_opening(self):
        s,_,refs,_=self.opened(enter=False);profile,contract,_,identity,tester=refs
        base=dict(deviceId='bt:001122334455',adapterModel='OBDLink MX+',serialBaud=None,generation='981',profileId=profile['profileId'],
            identity=identity,vehicleHash=hashlib.sha256(identity['vin'].encode('ascii')).hexdigest(),testerIdentity=tester,repairDate='2026-10-30')
        original_read=Path.read_bytes
        source_path=Path(__file__).resolve().parents[3]/'.local/x431-re/2026-09-27-981982/source-supplement/RESETSPEFUNMENU.decoded'
        def read_file(path):return b'MODELED SOURCE' if path==source_path else original_read(path)
        class OpeningAttempt(Exception):pass
        cases=[('recipe',lambda r:None),('identity',lambda r:r['identity'].pop('unitIdentifiers')),
            ('hardware',lambda r:r['identity'].update(hardware='')),('tester',lambda r:r['testerIdentity'].update(factoryAssigned=True)),
            ('tester-id',lambda r:r['testerIdentity'].update(identifierHex='not-hex')),('date',lambda r:r.update(repairDate='2026-99-99')),
            ('transport',lambda r:None),('valid-model',lambda r:None)]
        from scripts.diagnostics.swsg_coding_write import _recipe_contexts
        source_rows=_recipe_contexts()
        for name,mutate in cases:
            request=deepcopy(base);mutate(request);selected=deepcopy(contract)
            if name=='transport':selected['applicationProtocol']='kwp'
            with self.subTest(name=name),patch('scripts.diagnostics.manufacturer_read.verified_profile',return_value=profile), \
                    patch('scripts.diagnostics.manufacturer_transport.prepared_read_contract',return_value=selected), \
                    patch('pathlib.Path.read_bytes',new=read_file), \
                    patch('scripts.diagnostics.x431_coding_access.CodingAccessSource',return_value=s.source), \
                    patch('scripts.diagnostics.swsg_coding_write._recipe_contexts',return_value=[] if name=='recipe' else source_rows), \
                    patch('scripts.diagnostics.connection.open_selected_port',side_effect=OpeningAttempt('captured model opening')) as opener:
                with self.assertRaises((ValueError,ElmError,OpeningAttempt)):
                    open_private_swsg_coding(request,lambda:None)
                self.assertEqual(opener.call_count,1 if name=='valid-model' else 0)

    def opened(self,guard=lambda:None,*,enter=True,mutate_contract=None,mutate_qualification=None,mutate_identity=None,deadline=30,request_timeout=None):
        p,c,q,definition,sizes=context()
        c['identityRequests']=[dict(requestHex=h,record=dict(readSID=0x22,pid=int(h[2:],16),read_request_candidate_hex=h,
            byteOffset=offset,bitOffset=0,enumText={},decoderReady=True,
            formula={'text':DSN_FORMULA.replace('BitLength=48',f'BitLength={width*8}')}))
            for h,width,offset in [('22F1A2',6,0),('22F190',17,0),('22F1A3',3,0),('22F187',11,0),('220906',10,10),('22F189',4,0)]]
        contract_patch=patch('scripts.diagnostics.stn_swsg_coding.swsg_identity_contract',return_value=deepcopy(c))
        contract_patch.start();self.addCleanup(contract_patch.stop)
        gateway=deepcopy(c);gateway.update(ecuId=9,txId=0x710,rxId=0x77A)
        bit_formula={'text':'TEXTTABLE:DataType=A_UINT32,[0x00]->nein;[0x01]->ja;LengthInfo=Standard,BitLength=1,BitMask=0,HighLow=1;'}
        status=dict(versionSelectors=[{},*[dict(requestHex='22F1DF',selector=dict(formulaId=0xA0000001,byteOffsetSigned=2,bitOffsetByte=bit),formula=bit_formula) for bit in (2,6)]],identityResponseLengths={'22F1DF':4})
        patcher=patch('scripts.diagnostics.stn_swsg_coding.coding_identity_contracts',return_value=([(p,gateway)],status))
        patcher.start();self.addCleanup(patcher.stop)
        if mutate_contract:mutate_contract(c)
        if mutate_qualification:mutate_qualification(q)
        source=CodingAccessSource.__new__(CodingAccessSource)
        source._rows=((100,0,4,0x03040100,'SWSG','SWSG_seedkey'),)
        identity=dict(generation='981',ecu='headlamp-left',vin='WP0ZZZ98ZES123456',hardware='001',software='0001')
        tester=dict(schemaVersion=1,kind='project-diagnostic-tester-identity',issuer='flat-six',identifierHex='112233445566',
            createdUtc='2026-10-30T00:00:00.000Z',provenance='project-generated',factoryAssigned=False,vehicleWriteQualified=False)
        patcher=patch('scripts.diagnostics.manufacturer_coding._source_profile',return_value=definition);patcher.start();self.addCleanup(patcher.stop)
        clock=FakeClock();port=SourcePort(clock,c['rxId'],sizes)
        identity['unitIdentifiers'] = [dict(requestHex=h, pduHex='62'+h[2:]+port.identities[h].hex().upper())
            for h in ('220906','22F187')]
        if mutate_identity:mutate_identity(identity)
        client=StnIsoTpClient(port,model='OBDLink MX+',device_id='bt:fixture',allowed_requests={'1003'}|set(sizes),guard=lambda:None,clock=clock.time,sleeper=clock.sleep)
        client.configure_pair(c['txId'],c['rxId'],30)
        self.latest_port=port;self.addCleanup(client.close_restore)
        session=StnSwsgCodingSession(client,source,p,c,q,identity,tester,'2026-10-30',deadline,guard,request_timeout=request_timeout)
        if enter:session.__enter__()
        self.addCleanup(session.close)
        return session,port,(p,c,q,identity,tester),sizes

    def prepared(self,guard=lambda:None,**budget):
        s,port,refs,sizes=self.opened(guard,**budget);original=s.snapshot()
        blocks=[dict(requestHex=b['requestHex'],dataHex=b['dataHex']) for b in original['blocks']]
        for b in blocks[:2]:b['dataHex']='A5'*(len(b['dataHex'])//2)
        plan=s.prepare(dict(mode='restore',blocks=blocks));return s,port,refs,sizes,plan

    def receipt(self,s,phase,key,request_hash=None,operation=None):
        self.receipt_count=getattr(self,'receipt_count',0)+1
        return dict(operationId=operation or getattr(s,'test_operation',None) or str(uuid.uuid4()),
            backupId='b'*64,eventSha256=hashlib.sha256(str(self.receipt_count).encode()).hexdigest(),phase=phase,key=key,requestSha256=request_hash,
            targetSha256=hashlib.sha256(bytes.fromhex(s._packets[s._index]['requestHex'][6:])).hexdigest())

    def access(self,s,plan,index=0):
        s.read_before_record(index);s.test_operation=str(uuid.uuid4())
        result=s.access(self.receipt(s,'backed-up',plan['records'][index]['key'],plan['records'][index]['requestSha256']));self.assertTrue(result['ok'])

    def metadata(self,s,plan):
        for step in plan['prewrite']:
            reply=s.metadata(step['key'],self.receipt(s,'prewrite-intent',step['key'],step['requestSha256']))
            self.assertEqual(reply['positiveResponseSha256'],step['positiveResponseSha256'])

    def write(self,s,plan,index=0):
        r=plan['records'][index]
        return s.write_record(self.receipt(s,'write-intent',r['key'],r['requestSha256']))

    def test_preparation_never_dispatches_a_mutation_or_expands_the_ordinary_allowlist(self):
        s,port,_,sizes,plan=self.prepared()
        self.assertEqual(len(plan['records']),2);self.assertFalse(plan['fullWriteRecipeQualified']);self.assertFalse(plan['executionEnabled'])
        self.assertTrue(all(h.startswith('22') or h=='1003' for h in port.pdus));self.assertEqual(s.client._allowed,frozenset({'1003'}|set(sizes)))
        self.assertTrue(all('requestHex' not in r for r in plan['records']))

    def test_complete_read_before_record_rejects_an_unrelated_changed_original(self):
        s,port,_,_,_=self.prepared();port.values['2204A3']='FF'+port.values['2204A3'][2:]
        with self.assertRaisesRegex(ElmError,'original-changed'):s.read_before_record(0)
        self.assertEqual(s._phase,'failed');self.assertTrue(port.closed);self.assertFalse(any(h.startswith('2E') for h in port.pdus))

    def test_exact_durable_receipt_is_required_before_first_metadata(self):
        for field,value in [('phase','write-intent'),('key','repairDate'),('requestSha256','0'*64),('operationId','-'*36),('backupId','x'*64)]:
            with self.subTest(field=field):
                s,port,_,_,plan=self.prepared();self.access(s,plan);step=plan['prewrite'][0]
                receipt=self.receipt(s,'prewrite-intent',step['key'],step['requestSha256']);receipt[field]=value
                with self.assertRaisesRegex(ElmError,'receipt-invalid|operation-changed'):s.metadata(step['key'],receipt)
                self.assertFalse(any(h.startswith('2E') for h in port.pdus));self.assertEqual(s._phase,'failed')

    def test_first_record_is_in_the_next_complete_read_but_its_operation_receipt_cannot_cross(self):
        s,port,_,_,plan=self.prepared();self.access(s,plan);first=s.test_operation;self.metadata(s,plan);self.write(s,plan);s.readback()
        self.access(s,plan,1);step=plan['prewrite'][0];before=list(port.pdus)
        with self.assertRaisesRegex(ElmError,'operation-changed'):
            s.metadata(step['key'],self.receipt(s,'prewrite-intent',step['key'],step['requestSha256'],operation=first))
        self.assertEqual(port.pdus,before);self.assertEqual(len([h for h in port.pdus if h.startswith('2E')]),3)

    def test_full_readback_failure_freezes_before_the_next_record(self):
        s,port,_,_,plan=self.prepared();self.access(s,plan);self.metadata(s,plan);self.write(s,plan)
        port.values['2204A3']='FF'+port.values['2204A3'][2:]
        with self.assertRaisesRegex(ElmError,'full-readback-mismatch'):s.readback()
        with self.assertRaisesRegex(ElmError,'session-order'):s.read_before_record(1)
        self.assertEqual(len([h for h in port.pdus if h.startswith('2E')]),3);self.assertTrue(port.closed)

    def test_invalidated_owner_during_host_persistence_pause_sends_no_metadata(self):
        valid=True
        def guard():
            if not valid:raise ElmError('owner-invalid')
        s,port,_,_,plan=self.prepared(guard);self.access(s,plan);valid=False;step=plan['prewrite'][0];before=list(port.pdus)
        with self.assertRaisesRegex(ElmError,'owner-invalid'):s.metadata(step['key'],self.receipt(s,'prewrite-intent',step['key'],step['requestSha256']))
        self.assertEqual(port.pdus,before);self.assertTrue(port.closed)

    def test_any_owned_context_or_source_change_invalidates_before_access(self):
        for field in range(6):
            s,port,refs,_,_=self.prepared();s.read_before_record(0);before=list(port.pdus)
            if field<5:refs[field]['unexpected']='changed'
            else:s.source._rows=()
            with self.assertRaisesRegex(ElmError,'context-changed'):s.access(self.receipt(s,'backed-up','DID:04A1'))
            self.assertEqual(port.pdus,before);self.assertTrue(port.closed)

    def test_invalid_complete_restore_scope_is_rejected_before_any_write(self):
        for mode in ['missing','duplicate','wrong-length','extra','foreign']:
            s,port,_,_=self.opened();original=s.snapshot();blocks=[dict(requestHex=b['requestHex'],dataHex=b['dataHex']) for b in original['blocks']]
            if mode=='missing':blocks.pop()
            elif mode=='duplicate':blocks[-1]=deepcopy(blocks[0])
            elif mode=='wrong-length':blocks[-1]['dataHex']='00'
            elif mode=='extra':blocks[0]['formula']='external'
            else:blocks[-1]['requestHex']='22FFFF'
            before=list(port.pdus)
            with self.assertRaises((ValueError,ElmError)):s.prepare(dict(mode='restore',blocks=blocks))
            self.assertEqual(port.pdus,before);self.assertEqual(s._phase,'failed')

    def test_source_session_ownership_cannot_be_interleaved_between_host_steps(self):
        s,port,_,_,_=self.prepared();before=list(port.writes)
        with self.assertRaisesRegex(ElmError,'io-in-flight'):s.client.request('1003',30)
        self.assertEqual(s.client.close_restore(),{'errors':['close-in-progress']});self.assertEqual(port.writes,before)
        s._mutex.acquire()
        try:
            with self.assertRaisesRegex(ElmError,'step-in-flight'):s.read_before_record(0)
        finally:s._mutex.release()
        self.assertEqual(port.writes,before)

    def test_unentered_session_cannot_close_the_callers_connection(self):
        s,port,_,_=self.opened(enter=False);before=list(port.writes)
        self.assertEqual(s.close(),dict(released=False,errors=['swsg-session-not-owned']))
        self.assertFalse(port.closed);self.assertEqual(port.writes,before)
        self.assertTrue(s.client.request('1003',30)['ok'])
        s.__enter__();self.assertEqual(s.close(),dict(released=True,errors=[]));self.assertTrue(port.closed)
        after=list(port.writes);self.assertEqual(s.close(),dict(released=True,errors=[]));self.assertEqual(port.writes,after)

    def test_close_during_real_inflight_exchange_retains_the_sequence_until_owned_close(self):
        s,port,_,_,plan=self.prepared();self.access(s,plan);step=plan['prewrite'][0]
        entered=threading.Event();resume=threading.Event();errors=[]
        def pause(data):
            if data.startswith(b'2EF198'):
                entered.set()
                if not resume.wait(3):raise AssertionError('test did not resume its owned source exchange')
        port.on_write=pause
        def send():
            try:s.metadata(step['key'],self.receipt(s,'prewrite-intent',step['key'],step['requestSha256']))
            except BaseException as error:errors.append(error)
        worker=threading.Thread(target=send);worker.start()
        try:
            self.assertTrue(entered.wait(3));before=list(port.writes)
            self.assertEqual(s.close(),dict(released=False,errors=['close-in-progress']))
            self.assertIsNotNone(s._sequence);self.assertFalse(port.closed);self.assertEqual(port.writes,before)
            with self.assertRaisesRegex(ElmError,'io-in-flight'):s.client.request('1003',30)
        finally:resume.set();worker.join(3)
        self.assertFalse(worker.is_alive());self.assertEqual(errors,[])
        self.assertEqual(s.close(),dict(released=True,errors=[]));self.assertTrue(port.closed)

    def test_source_identity_requests_bracket_the_complete_coding_read(self):
        s,port,_,sizes=self.opened();s.snapshot()
        identity=['1003','22F1A2','22F190','22F1A3','22F187','220906','22F189']
        self.assertEqual(port.pdus,identity+identity+['22F1DF']+sorted(sizes)+identity+identity+['22F1DF'])
        with self.assertRaisesRegex(ElmError,'request-not-allowed'):s.client.request('22F190',30)
        self.assertTrue(s._fresh_qualification['freshRead']);self.assertEqual(len(s._identity_reference),6)

    def test_missing_or_malformed_unit_identifiers_reject_before_identity_io(self):
        changes=[lambda i:i.pop('unitIdentifiers'),lambda i:i.update(unitIdentifiers=[]),
            lambda i:i['unitIdentifiers'].reverse(),lambda i:i['unitIdentifiers'].append(i['unitIdentifiers'][0]),
            lambda i:i['unitIdentifiers'][0].update(pduHex='7F2231'),
            lambda i:i['unitIdentifiers'][0].update(extra=True)]
        for change in changes:
            with self.assertRaisesRegex(ElmError,'unit-identity-unqualified'):self.opened(mutate_identity=change)
            self.assertEqual(self.latest_port.pdus,[])

    def test_changed_wire_identity_is_rejected_without_trusting_the_held_header(self):
        for key,value in [('22F1A2',b'100015'),('22F190',b'WP0ZZZ98ZES654321'),('22F1A3',b'002'),('22F189',b'0002'),
                ('22F187',b'98163112301'),('220906',b'0123456789MODEL-SN02'),('220906',b'1123456789MODEL-SN01')]:
            s,port,_,_=self.opened();port.identities[key]=value
            with self.assertRaisesRegex(ElmError,'identity-mismatch|fresh-identity-mismatch|gateway-vin-mismatch'):s.snapshot()
            self.assertEqual(s._phase,'failed');self.assertFalse(any(h.startswith('2E') for h in port.pdus))

    def test_identity_refresh_between_access_and_metadata_does_not_change_session(self):
        s,port,_,_,plan=self.prepared();self.access(s,plan);before=len(port.pdus)
        port.identities['22F190']=b'WP0ZZZ98ZES654321';step=plan['prewrite'][0]
        with self.assertRaisesRegex(ElmError,'fresh-identity-mismatch'):
            s.metadata(step['key'],self.receipt(s,'prewrite-intent',step['key'],step['requestSha256']))
        self.assertEqual(port.pdus[before:],['1003','22F1A2','22F190','22F1A3','22F187','220906','22F189','22F1A2','22F190','22F1A3','22F187','220906','22F189'])
        self.assertFalse(any(h.startswith('2E') for h in port.pdus))

    def test_identity_change_during_full_read_cannot_publish_a_complete_original(self):
        s,port,_,sizes=self.opened()
        def change(data):
            if data==sorted(sizes)[-1].encode():port.identities['220906']=b'0123456789MODEL-SN02'
        port.on_write=change
        with self.assertRaisesRegex(ElmError,'unit-identity-mismatch'):s.snapshot()
        self.assertFalse(hasattr(s,'_original'));self.assertEqual(s._phase,'failed')

    def test_caller_identity_decoder_changes_are_rejected_before_identity_io(self):
        with self.assertRaisesRegex(ElmError,'identity-contract-unqualified'):
            self.opened(mutate_contract=lambda c:c['identityRequests'][2]['record'].update(byteOffset=1))
        self.assertEqual(self.latest_port.pdus,[])

    def test_a_missing_known_serial_is_not_replaced_by_unknown_prefix_bytes(self):
        s,port,_,_=self.opened();port.identities['220906']=b'0123456789'+bytes(10)
        with self.assertRaisesRegex(ElmError,'identity-decode-failed'):s.snapshot()
        self.assertFalse(any(h.startswith('2E') for h in port.pdus))

    def test_unqualified_initial_owner_cannot_be_promoted_by_a_later_read(self):
        with self.assertRaisesRegex(ElmError,'identity-unqualified'):
            self.opened(mutate_qualification=lambda q:q.update(freshRead=False))
        self.assertEqual(self.latest_port.pdus,[])


    def test_gateway_vin_change_after_backup_refuses_before_security_access(self):
        s,port,_,_,plan=self.prepared();s.read_before_record(0)
        port.gateway['22F190']=b'WP0ZZZ98ZES654321';before=len(port.pdus)
        with self.assertRaisesRegex(ElmError,'gateway-vin-mismatch'):
            s.access(self.receipt(s,'backed-up',plan['records'][0]['key'],plan['records'][0]['requestSha256']))
        self.assertFalse(any(h.startswith(('27','2E')) for h in port.pdus[before:]))

    def test_both_status_changes_refuse_before_access_but_other_bits_do_not(self):
        for status in (4,64):
            s,port,_,_,plan=self.prepared();s.read_before_record(0);port.identities['22F1DF']=bytes([status])
            before=len(port.pdus)
            with self.assertRaisesRegex(ElmError,'status-changed'):
                s.access(self.receipt(s,'backed-up',plan['records'][0]['key'],plan['records'][0]['requestSha256']))
            self.assertFalse(any(h.startswith(('27','2E')) for h in port.pdus[before:]))
        s,port,_,_,plan=self.prepared();port.identities['22F1DF']=b'\x01';self.access(s,plan)

    def test_failed_port_close_retains_unverified_release(self):
        s,port,_,_=self.opened();port.close_error=RuntimeError('model close failure')
        closed=s.close();self.assertFalse(closed['released']);self.assertTrue(closed['errors'])
        self.assertEqual(s.close(),closed)

    def test_per_request_mode_crosses_600_during_record_and_later_second_record(self):
        s,port,_,_,plan=self.prepared(deadline=600,request_timeout=600);original=dict(port.values);self.access(s,plan);self.metadata(s,plan)
        packet=s._packets[0];port.clock.t=599.9;sent=[];calls=[];exchange=s.client._exchange
        def delayed(data):
            if data==packet['requestHex'].encode():sent.append(port.clock.time());port.clock.sleep(.2)
        def observed(hx,end):
            calls.append((hx,port.clock.time(),end));return exchange(hx,end)
        port.on_write=delayed
        with patch.object(s.client,'_exchange',side_effect=observed),patch('time.monotonic',port.clock.time):
            self.write(s,plan)
            self.assertEqual(len(sent),1);self.assertGreater(port.clock.time(),600)
            wire=[r for r in calls if r[0]==packet['requestHex']];self.assertEqual(len(wire),1)
            self.assertAlmostEqual(wire[0][2]-wire[0][1],600)
            calls.clear();current=s.readback()
            self.assertEqual(s._phase,'prepared');self.assertTrue(current['freshReadProven'])
            self.assertTrue(all(0<end-start<=15 for hx,start,end in calls if hx!='22F1DF'))
            port.clock.t=1300;port.on_write=lambda _:None
            self.access(s,plan,1);self.metadata(s,plan);self.write(s,plan,1);s.readback()
        self.assertEqual(s._phase,'done');self.assertGreater(port.clock.time(),1300)
        expected={**original,**{p['readRequestHex']:p['requestHex'][6:] for p in s._packets}}
        self.assertEqual(port.values,expected)

    def test_per_request_deadline_is_fixed_during_exchange_and_never_replayed(self):
        s,port,_,_,plan=self.prepared(deadline=600,request_timeout=5);self.access(s,plan);self.metadata(s,plan)
        packet=s._packets[0];port.clock.t=700;attempts=[]
        def delayed(data):
            if data==packet['requestHex'].encode():attempts.append(port.clock.time());port.clock.sleep(5.1)
        port.on_write=delayed
        with self.assertRaises(ElmError):self.write(s,plan)
        self.assertEqual(len(attempts),1);self.assertEqual(s._phase,'failed');self.assertTrue(port.closed)
        with self.assertRaisesRegex(ElmError,'session-order'):self.write(s,plan)
        self.assertEqual(len(attempts),1);self.assertFalse(s.close()['released'])

    def test_legacy_explicit_deadline_still_expires_before_io(self):
        s,port,_,_=self.opened(deadline=600);before=list(port.pdus);port.clock.t=601
        with self.assertRaises(ElmError):s.snapshot()
        self.assertEqual(port.pdus,before);self.assertTrue(port.closed)

    def test_budget_change_invalidates_before_any_request(self):
        s,port,_,_=self.opened(request_timeout=600);before=list(port.pdus);s._request_timeout=601
        with self.assertRaisesRegex(ElmError,'context-changed'):s.snapshot()
        self.assertEqual(port.pdus,before);self.assertTrue(port.closed)

    def test_invalid_request_budgets_reject_before_vehicle_data(self):
        for value in (True,0,-1,601,float('inf'),float('nan'),'600'):
            with self.subTest(value=value),self.assertRaisesRegex(ElmError,'budget-unqualified'):
                self.opened(request_timeout=value)
            self.assertEqual(self.latest_port.pdus,[])

if __name__=='__main__':unittest.main()
