"""Source worker controller through the real passive client; all native IO modeled."""
import io
import json
import queue
import threading
import unittest
from unittest.mock import patch

from scripts.diagnostics import vnci
from scripts.diagnostics.elm import ElmError
from scripts.diagnostics.vnci_internal import PassiveClient, run_internal_monitor
from scripts.diagnostics.tests.test_vnci import ID
from scripts.diagnostics.tests.test_vnci_internal import FakePassive, Clock, frame, ready


class WorkerNative(FakePassive):
    def __init__(self):
        super().__init__()
        self.closed_when_released = []
        self.auto_frames = True
        self.requested_deadlines = []

    def start_receive(self):
        result = super().start_receive()
        if self.auto_frames:
            value = frame(); value['tag'] = self.tag
            self.events.append(value)
        return result

    def release_link(self):
        self.closed_when_released.append(self.closed)
        return super().release_link()


def run_model(*, native=None, clock=None, controls=None, **kwargs):
    native,clock=native or WorkerNative(),clock or Clock()
    output=io.StringIO();instances=[]
    def factory(device_id,**options):
        client=PassiveClient(device_id,native=native,sleeper=clock.sleep,
            wall_clock_ns=lambda:1792195200000000000+int(clock.value*1e9),**options)
        begin = client.begin_receive
        def traced(deadline):
            native.requested_deadlines.append((deadline, clock.value))
            return begin(deadline)
        client.begin_receive = traced
        instances.append(client);return client
    options=dict(stdout=output,clock=clock,wait_fn=clock.sleep,client_factory=factory,
                 max_reads=3,batch_id='original',receive_ms=600000,commands=controls)
    options.update(kwargs)
    code=run_internal_monitor(ID,'drive',**options)
    return code,[json.loads(line) for line in output.getvalue().splitlines()],native,clock,instances


class NativeLinkEvents(unittest.TestCase):
    def test_online_monitor_started_statuses_are_not_foreign_cop_frames(self):
        client,native,clock=ready()
        native.events.extend([dict(type=0x1301,cop=vnci.UNDEF,tag=0,value=v) for v in [0x8051,0x8052]])
        native.events.append(frame())
        self.assertEqual(len(client.read_frames(600)),1)
        self.assertEqual(client.close_restore()['errors'],[])

    def test_owned_empty_api_progress_is_not_a_can_frame_and_foreign_progress_is_rejected(self):
        client,native,clock=ready()
        for flags in [b'\0\0\0\x02',b'\0\0\0\x08',b'\0\0\0\x09']:
            value=frame();value.update(payload=b'',flags=flags);native.events.append(value)
        native.events.append(frame())
        self.assertEqual(len(client.read_frames(600)),1)
        self.assertEqual(client.close_restore()['errors'],[])
        client,native,clock=ready();value=frame();value.update(payload=b'',flags=b'\0\0\0\x08',tag=0)
        native.events.append(value)
        with self.assertRaisesRegex(ElmError,'foreign-primitive'):client.read_frames(600)
        client.close_restore()

    def test_offline_is_a_transport_fault_only_after_its_exact_link_level_identity(self):
        client,native,clock=ready();native.events.append(dict(type=0x1301,cop=vnci.UNDEF,tag=0,value=0x8050))
        with self.assertRaisesRegex(ElmError,'port-io:d-pdu:internal-link-offline'):client.read_frames(600)
        self.assertEqual(client.close_restore()['errors'],[])
        client,native,clock=ready();native.events.append(dict(type=0x1301,cop=vnci.UNDEF,tag=1,value=0x8050))
        with self.assertRaisesRegex(ElmError,'foreign-primitive'):client.read_frames(600)
        client.close_restore()

    def test_cleanup_consumes_global_link_states_but_still_requires_owned_terminal(self):
        client,native,clock=ready();original=native.cancel
        def cancel(cop):
            native.events.extend([dict(type=0x1301,cop=vnci.UNDEF,tag=0,value=v) for v in [0x8052,0x8051,0x8050]])
            original(cop)
        native.cancel=cancel
        self.assertEqual(client.close_restore()['errors'],[])
        self.assertEqual(native.releases,1)


class NativeWorkerTests(unittest.TestCase):
    def test_receive_emits_only_actual_frames_and_owned_close(self):
        code,rows,native,clock,clients=run_model()
        self.assertEqual(code,0)
        self.assertEqual(rows[0]['type'],'handshake');self.assertEqual(rows[0]['receiveState'],'receiving')
        samples=[r for r in rows if r['type']=='frames'];self.assertEqual(len(samples),1)
        self.assertEqual(samples[0]['receiveBatchId'],'original')
        self.assertEqual(samples[0]['frames'][0]['timestampUs'],1792195200000000)
        self.assertEqual(samples[0]['frames'][0]['canId'],0x105)
        self.assertEqual(rows[-1]['type'],'stopped');self.assertEqual(rows[-1]['restoration']['errors'],[])
        self.assertEqual(native.cancelled,[19]);self.assertEqual(native.closed,1);self.assertEqual(native.sent,[])
        self.assertTrue(all(r['ecuRequestsSent']==0 and not r['physicalSilenceVerified'] for r in rows))

    def test_initial_standby_does_not_create_a_can_link_or_receiver(self):
        code,rows,native,clock,clients=run_model(receive_ms=0)
        self.assertEqual(code,0);self.assertEqual(native.starts,0);self.assertEqual(native.links,[])
        self.assertEqual(rows[0]['receiveState'],'standby');self.assertFalse(any(r['type']=='frames' for r in rows))
        self.assertEqual(native.closed,1)

    def test_stop_retains_module_and_replayed_batch_cannot_restart(self):
        q=queue.Queue()
        for item in [dict(action='receive-start',receiveBatchId='new',receiveMilliseconds=500),
                     dict(action='receive-stop',receiveBatchId='new',reason='user-stopped'),
                     dict(action='receive-start',receiveBatchId='new',receiveMilliseconds=600000)]:q.put(item)
        code,rows,native,clock,clients=run_model(receive_ms=0,controls=q)
        self.assertEqual(code,0);self.assertEqual(native.starts,1);self.assertEqual(native.releases,1)
        self.assertEqual(native.closed_when_released,[0]);self.assertFalse(any(r['type']=='frames' for r in rows))
        self.assertTrue(any(r.get('receiveReason')=='user-stopped' and r.get('receiveState')=='standby' for r in rows))

    def test_new_batch_after_stop_has_new_tag_and_no_old_samples(self):
        q=queue.Queue()
        for item in [dict(action='receive-start',receiveBatchId='one',receiveMilliseconds=500),
                     dict(action='receive-stop',receiveBatchId='one',reason='user-stopped'),
                     dict(action='receive-start',receiveBatchId='two',receiveMilliseconds=500)]:q.put(item)
        code,rows,native,clock,clients=run_model(receive_ms=0,controls=q)
        self.assertEqual(code,0);self.assertEqual(native.starts,2)
        samples=[r for r in rows if r['type']=='frames'];self.assertEqual([r['receiveBatchId'] for r in samples],['two'])
        self.assertEqual(clients[0]._last_receive_tag,2)

    def test_duplicate_start_cannot_extend_original_deadline(self):
        q=queue.Queue();q.put(dict(action='receive-start',receiveBatchId='original',receiveMilliseconds=600000))
        code,rows,native,clock,clients=run_model(receive_ms=1000,controls=q,max_reads=120)
        self.assertEqual(code,0);self.assertEqual(native.starts,1)
        self.assertTrue(any(r.get('receiveReason')=='time-limit' for r in rows))
        self.assertEqual(native.closed_when_released,[0])
        self.assertEqual(native.requested_deadlines,[(1.0,0)])

    def test_recovery_remaining_budget_includes_adapter_setup_time(self):
        n=WorkerNative();clock=Clock()
        n.check_firmware=lambda device:setattr(clock,'value',clock.value+5)
        code,rows,native,clock,clients=run_model(native=n,clock=clock,receive_ms=535000,max_reads=1)
        self.assertEqual(code,0);self.assertEqual(native.requested_deadlines,[(535.0,5)])
        # The observed first frame arrived after five setup seconds, without any backfill.
        self.assertEqual(next(r for r in rows if r['type']=='frames')['frames'][0]['timestampUs'],1792195205000000)
        self.assertEqual(native.starts,1)

    def test_expired_setup_never_starts_and_handshakes_in_standby(self):
        n=WorkerNative();clock=Clock();n.check_firmware=lambda device:setattr(clock,'value',2)
        code,rows,native,clock,clients=run_model(native=n,clock=clock,receive_ms=1000)
        self.assertEqual(code,0);self.assertEqual(native.starts,0);self.assertEqual(native.links,[])
        self.assertEqual(rows[0]['receiveState'],'standby');self.assertEqual(rows[0]['receiveReason'],'time-limit')

    def test_busy_new_batch_bad_control_and_wrong_stop_do_not_replace_current_batch(self):
        for item,wanted in [(dict(action='receive-start',receiveBatchId='replacement',receiveMilliseconds=500),1),
                            (dict(action='invalid'),1),
                            (dict(action='receive-stop',receiveBatchId='other',reason='user-stopped'),0)]:
            q=queue.Queue();q.put(item)
            code,rows,native,clock,clients=run_model(controls=q,max_reads=1)
            self.assertEqual(code,wanted);self.assertEqual(native.starts,1)
            self.assertEqual(rows[-1]['receiveBatchId'],'original');self.assertEqual(native.closed,1)

    def test_unknown_frame_owner_fails_without_auto_retry(self):
        n=WorkerNative();old=n.start_receive
        def wrong():
            result=old();n.events[-1]['cop']=20;return result
        n.start_receive=wrong
        code,rows,native,clock,clients=run_model(native=n)
        self.assertEqual(code,1);self.assertEqual(native.starts,1)
        self.assertFalse(any(r['type']=='frames' for r in rows))
        self.assertTrue(any('foreign-primitive' in r.get('error','') for r in rows))

    def test_failed_terminal_close_is_not_a_successful_process_result(self):
        n=WorkerNative();n.no_terminal=True
        code,rows,native,clock,clients=run_model(native=n,max_reads=1)
        self.assertEqual(code,1);self.assertEqual(rows[-1]['error'],'vnci-cleanup-failed')
        self.assertFalse(any(r['type']=='stopped' for r in rows))

    def test_voltage_query_crossing_deadline_stops_before_receiving_heartbeat(self):
        n=WorkerNative();clock=Clock();calls=[]
        def voltage():
            calls.append(1)
            if len(calls)>1:clock.value+=.5
            return 12.6
        n.voltage=voltage
        code,rows,native,clock,clients=run_model(native=n,clock=clock,receive_ms=1200,max_reads=110)
        self.assertEqual(code,0);self.assertGreater(len(calls),1)
        self.assertFalse(any(r['type']=='reading' and r.get('receiveState')=='receiving' for r in rows))
        self.assertTrue(any(r.get('receiveReason')=='time-limit' for r in rows))

    def test_preexisting_stop_does_not_construct_a_native_context(self):
        stopped=threading.Event();stopped.set()
        code,rows,native,clock,clients=run_model(stop_event=stopped)
        self.assertEqual(code,0);self.assertEqual(clients,[]);self.assertEqual(rows,[])
        self.assertEqual(native.closed,0)

    def test_stop_during_adapter_validation_keeps_cleanup_failure_as_failure(self):
        stopped=threading.Event();n=WorkerNative();n.close_errors=['modeled-close-failed']
        def voltage():stopped.set();return 12.6
        n.voltage=voltage
        code,rows,native,clock,clients=run_model(native=n,stop_event=stopped)
        self.assertEqual(code,1);self.assertEqual(native.starts,0);self.assertEqual(native.closed,1)
        self.assertEqual(rows[-1]['error'],'vnci-cleanup-failed')
        self.assertFalse(any(r['type']=='handshake' for r in rows))

    def test_constructor_failure_uses_only_that_initialization_cleanup_report(self):
        for errors in [[],['modeled-destruct-failed']]:
            output=io.StringIO()
            def factory(*args,**kwargs):
                raise vnci.NativeInitializationError(ElmError('modeled-construct-failed'),'vnci',
                    dict(errors=errors,initializationFailed=True))
            code=run_internal_monitor(ID,'drive',stdout=output,client_factory=factory)
            rows=[json.loads(line) for line in output.getvalue().splitlines()]
            self.assertEqual(code,1)
            self.assertEqual(rows[-1]['type'],'error' if errors else 'stopped')
            self.assertEqual(rows[-1]['restoration']['errors'],errors)

    def test_headless_bad_profile_and_invalid_duration_never_construct_client(self):
        for device,network,extra in [(ID,'adas',{}),('pt3g:10001','drive',{}),(ID,'drive',dict(receive_ms=True)),
                                      (ID,'drive',dict(receive_ms=600001)),(ID,'drive',dict(batch_id='bad id'))]:
            constructed=[]
            with patch.dict('os.environ',{'PORSCHE981_HEADLESS':'0','PORSCHE981_SESSION_DENY_LIVE':'0'}):
                self.assertEqual(run_internal_monitor(device,network,stdout=io.StringIO(),client_factory=lambda *a,**k:constructed.append(1),**extra),2)
            self.assertEqual(constructed,[])
        constructed=[]
        with patch.dict('os.environ',{'PORSCHE981_HEADLESS':'1'}):
            self.assertEqual(run_internal_monitor(ID,'drive',stdout=io.StringIO(),client_factory=lambda *a,**k:constructed.append(1)),2)
        self.assertEqual(constructed,[])


if __name__=='__main__':unittest.main()
