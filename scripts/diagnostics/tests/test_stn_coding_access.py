"""Source-owned dynamic access through counted STN UART; no real device I/O."""
import threading
import unittest
from unittest.mock import patch

from scripts.diagnostics.bench import FakeClock
from scripts.diagnostics.elm import ElmError
from scripts.diagnostics.stn_isotp import StnIsoTpClient
from scripts.diagnostics.tests.test_manufacturer_coding_access import context
from scripts.diagnostics.tests.test_stn_isotp import Port, TESTER


def frames(payload):
    assert len(payload) <= 7
    return ('77A ' + (bytes([len(payload)]) + payload + bytes(7-len(payload))).hex(' ').upper() + '\r>').encode()


class AccessPort(Port):
    def __init__(self, clock):
        super().__init__(clock)
        self.seed = bytes.fromhex('12345678')
        self.override = {}
        self.pending = False
        self.app = []

    def write(self, data):
        if self.count is not None:
            hx = data.decode('ascii');request = bytes.fromhex(hx);self.app.append(hx)
            if request[0] == 0x10:
                answer = bytes([0x50, request[1]])
            elif request[0] == 0x27:
                answer = bytes([0x67, request[1]]) + (self.seed if request[1] & 1 else b'')
            elif request[0] == 0x2e:
                answer = b'\x6e' + request[1:3]
            else:
                raise AssertionError('unexpected test request')
            answer = self.override.get(hx, answer)
            self.reply = (frames(bytes([0x7f, request[0], 0x78]))[:-1] if self.pending else b'') + frames(answer)
        return super().write(data)


class StnCodingAccessTests(unittest.TestCase):
    def opened(self, *, sleeper=None, cancel=None):
        source,profile,contract,qualification=context()
        contract.update(profileId=profile['profileId'],txId=0x710,rxId=0x77a,applicationProtocol='uds')
        clock=FakeClock();port=AccessPort(clock)
        client=StnIsoTpClient(port,model='OBDLink MX+',device_id='bt:fixture',allowed_requests={TESTER},
            guard=lambda:None,clock=clock.time,sleeper=sleeper or clock.sleep,cancel_event=cancel)
        client.configure_pair(0x710,0x77a,20)
        return client,port,clock,source,profile,contract,qualification

    def execute(self, ctx, *, guard=lambda:None, deadline=20):
        client,_,_,source,profile,contract,q=ctx
        with patch('scripts.diagnostics.manufacturer_coding_access.source_coding_plan',return_value={'completeScopeSource':{}}):
            return client.run_coding_access(source,profile,contract,q,deadline,guard)

    def frozen(self, ctx):
        client,port,*_=ctx;before=list(port.writes)
        with self.assertRaisesRegex(ElmError,'poisoned'):client.request(TESTER,30)
        self.assertTrue(client.close_restore()['errors']);self.assertEqual(port.writes,before);self.assertTrue(port.closed)

    def test_source_generated_key_is_sent_without_expanding_public_allowlist(self):
        ctx=self.opened();client,port,*_=ctx;allowed=client._allowed
        result=self.execute(ctx)
        self.assertTrue(result['ok']);self.assertTrue(result['accessGranted'])
        self.assertEqual(port.app,['1003','2703','2704B66CB38B','104F','2703','2704B66CB38B'])
        self.assertIs(client._allowed,allowed)
        for hx in ['1003','2703','2704B66CB38B','2EF199261030']:
            with self.assertRaisesRegex(ElmError,'not-allowed'):client.request(hx,20)
        self.assertFalse(result['codingWriteQualified']);self.assertFalse(result['codingRestoreQualified']);self.assertFalse(result['vehicleVerified'])
        self.assertTrue(client.request(TESTER,20)['ok']);client.close_restore()

    def test_zero_seed_does_not_send_key_or_skip_next_source_session(self):
        ctx=self.opened();ctx[1].seed=bytes(4)
        self.assertTrue(self.execute(ctx)['ok']);self.assertEqual(ctx[1].app,['1003','2703','104F','2703'])
        ctx[0].close_restore()

    def test_each_source_session_uses_its_own_fresh_seed(self):
        ctx=self.opened();client,port,_,source,profile,*_=ctx;seen=0
        seed1,seed2=bytes.fromhex('11223344'),bytes.fromhex('55667788');port.seed=seed1
        def after(data):
            nonlocal seen
            if data==b'2703':
                seen+=1
                if seen==1:port.seed=seed2
        port.on_write=after
        self.assertTrue(self.execute(ctx)['ok'])
        keys=['2704'+source.key_for_seed(profile['profileId'],seed).hex().upper() for seed in [seed1,seed2]]
        self.assertEqual(ctx[1].app,['1003','2703',keys[0],'104F','2703',keys[1]])
        client.close_restore()

    def test_wrong_route_protocol_or_context_sends_no_local_query_or_pdu(self):
        for field,value in [('txId',0x711),('rxId',0x77b),('applicationProtocol','kwp'),('profileId','other'),
                ('ecuId',99),('generation','982'),('transportAddressing',{'kind':'porsche-tp20'}),
                ('transportAddressing',{'kind':'unknown'}),('transportAddressing',{'extendedAddress':1}),
                ('transportAddressing',True)]:
            ctx=self.opened();ctx[5][field]=value;before=list(ctx[1].writes)
            with self.assertRaisesRegex(ElmError,'link-unqualified'):self.execute(ctx)
            self.assertEqual(ctx[1].writes,before);ctx[0].close_restore()

    def test_stale_identity_or_incomplete_source_fails_before_io(self):
        ctx=self.opened();ctx[6]['freshRead']=False;before=list(ctx[1].writes)
        with self.assertRaisesRegex(ElmError,'identity-unqualified'):self.execute(ctx)
        self.assertEqual(ctx[1].writes,before);ctx[0].close_restore()
        ctx=self.opened();before=list(ctx[1].writes)
        with patch('scripts.diagnostics.manufacturer_coding_access.source_coding_plan',return_value={}):
            with self.assertRaisesRegex(ElmError,'complete-scope-unqualified'):
                ctx[0].run_coding_access(*ctx[3:],20,lambda:None)
        self.assertEqual(ctx[1].writes,before);ctx[0].close_restore()

    def test_wrong_seed_extent_subfunction_negative_or_key_echo_freezes(self):
        for hx,reply in [('2703',bytes.fromhex('67031234')),('2703',bytes.fromhex('670112345678')),
                ('2703',bytes.fromhex('7F2735')),('2704B66CB38B',bytes.fromhex('670400')),
                ('2704B66CB38B',bytes.fromhex('7F2735'))]:
            ctx=self.opened();ctx[1].override[hx]=reply
            result=self.execute(ctx);self.assertFalse(result['ok']);self.assertTrue(result['requiresFreshSession'])
            self.assertEqual(ctx[1].app,['1003','2703']+(['2704B66CB38B'] if hx.startswith('2704') else []))
            self.frozen(ctx)

    def test_pending_stays_in_same_counted_exchange(self):
        ctx=self.opened();ctx[1].pending=True
        self.assertTrue(self.execute(ctx)['ok']);self.assertEqual(len(ctx[1].app),6)
        self.assertEqual(len([w for w in ctx[1].writes if w.startswith(b'STPX')]),6);ctx[0].close_restore()

    def test_cancellation_during_source_pause_never_sends_seed_or_retries(self):
        cancel=threading.Event();ctx=self.opened(cancel=cancel)
        def sleeper(seconds):ctx[2].sleep(seconds);cancel.set()
        ctx[0]._elm._sleeper=sleeper
        result=self.execute(ctx);self.assertFalse(result['ok']);self.assertEqual(ctx[1].app,['1003']);self.frozen(ctx)

    def test_sequence_ownership_covers_source_delays_and_close(self):
        ctx=self.opened();client,port,clock,*_=ctx;observations=[]
        def sleeper(seconds):
            with self.assertRaisesRegex(ElmError,'io-in-flight'):client.request(TESTER,20)
            with self.assertRaisesRegex(ElmError,'io-in-flight'):client.configure_pair(0x711,0x77b,20)
            observations.append(client.close_restore());clock.sleep(seconds)
        client._elm._sleeper=sleeper
        self.assertTrue(self.execute(ctx)['ok']);self.assertTrue(observations)
        self.assertTrue(all(r=={'errors':['close-in-progress']} for r in observations));self.assertNotIn(TESTER,port.app)
        client.close_restore()

    def test_profile_contract_qualification_or_source_change_freezes(self):
        for kind in ['profile','contract','qualification','source']:
            ctx=self.opened()
            def mutate(data):
                if data==b'1003':
                    if kind=='profile':ctx[4]['extra']='changed'
                    elif kind=='contract':ctx[5]['txId']=0x711
                    elif kind=='qualification':ctx[6]['freshRead']=False
                    else:ctx[3]._rows=()
            ctx[1].on_write=mutate
            result=self.execute(ctx);self.assertFalse(result['ok']);self.assertEqual(ctx[1].app,['1003']);self.frozen(ctx)

    def test_owner_guard_failure_after_seed_never_sends_key(self):
        ctx=self.opened()
        def guard():
            if len(ctx[1].app)>=2:raise ElmError('owner-context-invalidated')
        result=self.execute(ctx,guard=guard);self.assertFalse(result['ok']);self.assertEqual(ctx[1].app,['1003','2703']);self.frozen(ctx)

    def test_unsupported_source_algorithm_and_flash_modes_never_send(self):
        for mode,name in [(0x03040100,'unknown'),(0x11120a00,'ASAM_seedkey_Gateway')]:
            ctx=self.opened();ctx[3]._rows=((100,0,4,mode,'Gateway',name),);before=list(ctx[1].writes)
            with self.assertRaises(ElmError):self.execute(ctx)
            self.assertEqual(ctx[1].writes,before);ctx[0].close_restore()

    def test_private_adapter_rejects_foreign_requests_even_from_engine_callback(self):
        for hx in [TESTER,'10FF','2711','270400','22F190']:
            ctx=self.opened();before=list(ctx[1].writes)
            def wrong_engine(adapter,*args,**kwargs):
                adapter.allowed={hx};return adapter.request(hx,20)
            with patch('scripts.diagnostics.manufacturer_coding_access.run_coding_access',side_effect=wrong_engine):
                with self.assertRaisesRegex(ElmError,'access-request-unqualified'):
                    ctx[0].run_coding_access(*ctx[3:],20,lambda:None)
            self.assertEqual(ctx[1].writes,before);ctx[0].close_restore()

    def test_original_deadline_includes_access_delays(self):
        ctx=self.opened();result=self.execute(ctx,deadline=.2)
        self.assertFalse(result['ok']);self.assertEqual(ctx[1].app,['1003']);self.assertLessEqual(ctx[2].time(),.2);self.frozen(ctx)

    def test_process_interrupt_after_request_attempt_invalidates_client(self):
        ctx=self.opened()
        def interrupt(data):
            if data==b'1003':raise KeyboardInterrupt()
        ctx[1].on_write=interrupt
        with self.assertRaises(KeyboardInterrupt):self.execute(ctx)
        self.frozen(ctx)


if __name__=='__main__':unittest.main()
