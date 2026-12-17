"""Independent driver storage and explicit synthetic native queues; no device IO."""
import ctypes as c
import threading
import unittest
from collections import deque

from scripts.diagnostics import vnci
from scripts.diagnostics.vnci_internal import PassiveNative, PassiveClient, decode_raw_frame, _set_listen_only
from scripts.diagnostics.vnci import NativeDpu as DiagnosticNative
from scripts.diagnostics.elm import ElmError
from scripts.diagnostics.tests.test_mode50_vnci_native import RawDriver
from scripts.diagnostics.tests.test_dpu_configuration import DriverStorage
from scripts.diagnostics.tests.test_vnci import FakeNative, ID


class PassiveDriver(RawDriver):
    def __init__(self):
        super().__init__()
        self.native.__class__ = PassiveNative
        self.ids['CP_ListenOnly'] = 3131
        self.names[3131] = 'CP_ListenOnly'
        self.parameters['CP_ListenOnly'] = 0
        self.omit_listen_set = self.undo_listen_after_settings = self.forbid_tables = False
        self.corrupt_listen_read = None
        self.table_values = []

    def call(self, name, *args):
        if self.forbid_tables and name in ('PDUGetUniqueRespIdTable','PDUSetUniqueRespIdTable'):
            raise AssertionError('monitor table API is not supported by this driver')
        if name == 'PDUGetComParam' and args[2] == 3131:
            self.calls.append(name)
            item = self._param(3131, self.parameters['CP_ListenOnly'], 5)
            if self.corrupt_listen_read == 'class': item.category = 3
            if self.corrupt_listen_read == 'id': item.id = 777
            if self.corrupt_listen_read == 'type': item.data_type = 0x104
            if self.corrupt_listen_read == 'null': item.data = None
            if self.corrupt_listen_read == 'missing': return
            c.cast(args[3], c.POINTER(c.POINTER(vnci.Param)))[0] = c.pointer(item)
            self.alive.add(c.addressof(item))
            return
        if name == 'PDUSetComParam' and args[2].contents.id == 3131 and self.omit_listen_set:
            self.calls.append(name)
            return
        result = super().call(name, *args)
        if name == 'PDUSetUniqueRespIdTable':
            self.table_values.append(self.unique_id)
        if (name == 'PDUSetComParam' and args[2].contents.id == self.ids['CP_RawCanSequenceHandling']
                and self.undo_listen_after_settings): self.parameters['CP_ListenOnly'] = 0
        return result


class DiagnosticDriver(PassiveDriver):
    address_names = tuple(dict.fromkeys(RawDriver.address_names + DriverStorage.address_names))

    def __init__(self):
        super().__init__()
        self.native.__class__ = DiagnosticNative
        self.parameters['CP_ListenOnly'] = 1  # Model a previous passive use.
        self.listen_at_connect = []

    def call(self, name, *args):
        if name == 'PDUConnect': self.listen_at_connect.append(self.parameters['CP_ListenOnly'])
        return super().call(name, *args)


class DiagnosticResetTests(unittest.TestCase):
    def test_standard_raw50_and_raw30_reset_listen_before_connect(self):
        from scripts.diagnostics.mode30_transport import SOURCE_CHANNEL_OFFERS
        offer = min(SOURCE_CHANNEL_OFFERS, key=lambda row: (row.tx_id, row.rx_id))
        for route in ['standard','mode50','mode30']:
            with self.subTest(route=route):
                d = DiagnosticDriver()
                if route=='standard': d.native.create_link('ISO_15765_3_on_ISO_15765_2',0x710,0x77A)
                elif route=='mode50': d.native.create_mode50_link()
                else: d.native.create_mode30_link(offer.tx_id,offer.rx_id,offer=offer,setup=True)
                self.assertEqual(d.parameters['CP_ListenOnly'],0)
                self.assertEqual(d.listen_at_connect,[0]);self.assertTrue(d.native.online)
                self.assertEqual(d.primitives,[]);self.assertEqual(d.alive,set())

    def test_ignored_reset_cannot_connect_or_send(self):
        for route in ['standard','mode50']:
            d=DiagnosticDriver();d.omit_listen_set=True
            with self.assertRaisesRegex(ElmError,'param-readback-mismatch:CP_ListenOnly'):
                if route=='standard':d.native.create_link('ISO_15765_3_on_ISO_15765_2',0x710,0x77A)
                else:d.native.create_mode50_link()
            self.assertFalse(d.native.online);self.assertNotIn('PDUConnect',d.calls)
            with self.assertRaises(ElmError):d.native.start(b'\x22\xF1\x90')
            self.assertEqual(d.primitives,[])

    def test_configuration_only_stays_offline_and_invalid_listen_values_never_call_api(self):
        d=DiagnosticDriver();d.native.create_mode50_link(connect=False)
        self.assertFalse(d.native.online);self.assertEqual(d.listen_at_connect,[])
        self.assertEqual(d.parameters['CP_ListenOnly'],0)
        for value in [True,False,-1,2,0.0,None]:
            count=len(d.calls)
            with self.assertRaisesRegex(ElmError,'listen-only-value-invalid'):_set_listen_only(d.native,value)
            self.assertEqual(len(d.calls),count)


class Clock:
    def __init__(self): self.value = 0
    def __call__(self): return self.value
    def sleep(self, value): self.value += value


class FakePassive(FakeNative):
    def __init__(self):
        super().__init__()
        self.tag = 0
        self.starts = self.releases = 0
        self.start_failure = self.no_terminal = self.foreign_terminal = False
        self.release_errors = []

    def create_receive_link(self):
        self.links.append('receive-only')
        self.events.append({'type': 0x1301, 'cop': vnci.UNDEF, 'tag': 0, 'value': 0x8051})
    def start_receive(self):
        self.starts += 1
        self.tag += 1
        if self.start_failure: raise ElmError('start-return-unknown')
        return 19, self.tag
    def cancel(self, cop):
        self.cancelled.append(cop)
        if not self.no_terminal:
            self.events.append(dict(type=0x1301, cop=cop + int(self.foreign_terminal), tag=self.tag, value=0x8013))
    def release_link(self):
        self.releases += 1
        return dict(errors=self.release_errors, moduleRetained=True)


def frame(**edits):
    return dict(type=0x1300, cop=19, tag=1, unique_id=vnci.ID_UNDEF, acceptance_id=1,
                payload=bytes.fromhex('00000105A5FF803E55AA7DCC'), flags=b'\0'*4,
                extra_header=None, extra_footer=None, **edits)


def ready():
    clock, native = Clock(), FakePassive()
    client = PassiveClient(ID, native=native, clock=clock, sleeper=clock.sleep,
                           wall_clock_ns=lambda: 1792195200000123000)
    client.validate_adapter()
    client.begin_receive(600)
    return client, native, clock


class PassiveNativeTests(unittest.TestCase):
    def test_configures_raw_monitor_listen_without_unsupported_table_calls(self):
        d = PassiveDriver(); d.forbid_tables = True; d.native.create_receive_link()
        self.assertEqual(d.resources, [dict(bus=503, protocol=504, pins=[(6,501),(14,502)], flags=b'\x80\0\0\1')])
        self.assertEqual(d.parameters['CP_ListenOnly'], 1)
        self.assertEqual(d.table_values, [])
        self.assertEqual(d.unique_id, 77)
        self.assertNotIn('PDUGetUniqueRespIdTable', d.calls)
        self.assertNotIn('PDUSetUniqueRespIdTable', d.calls)
        for name in d.address_names:
            self.assertEqual(d.addresses[d.ids[name]], 0)
        self.assertEqual(d.addresses[999], 12345)
        self.assertEqual(d.calls[-1], 'PDUConnect'); self.assertEqual(d.primitives, [])
        self.assertEqual(d.alive, set())
        self.assertNotIn('CP_TesterPresentHandling', [n for _, n in d.objects])

    def test_readback_errors_stop_before_connect_or_primitive(self):
        for failure in ['listen-ignored','listen-reset','parameter',
                        'class','id','type','null','missing']:
            with self.subTest(failure=failure):
                d = PassiveDriver()
                d.omit_listen_set = failure == 'listen-ignored'
                d.undo_listen_after_settings = failure == 'listen-reset'
                d.omit_param_set = failure == 'parameter'
                d.corrupt_listen_read = failure
                with self.assertRaises(ElmError): d.native.create_receive_link()
                self.assertNotIn('PDUConnect', d.calls); self.assertEqual(d.primitives, [])
                with self.assertRaises(ElmError): d.native.start_receive()
                self.assertEqual(d.alive, set())

    def test_owned_primitive_is_empty_send_zero_receive_unbounded_no_tx_flags(self):
        d = PassiveDriver(); d.native.create_receive_link()
        self.assertEqual(d.native.start_receive(), (19,1))
        self.assertEqual(d.primitives, [dict(type=0x8004,payload=b'',send=0,receive=-1,flags=b'\0'*4,
            expected_count=1,expected=dict(type=0,acceptance=1,mask=b'',pattern=b'',ids=[]))])
        for call in [lambda:d.native.start(b'\x22\xf1\x90'),lambda:d.native.start_mode50_primitive(b'\x55'*8),
                     lambda:d.native.create_mode50_link(),lambda:d.native.create_link('anything',1,2)]:
            with self.assertRaisesRegex(ElmError,'internal-receive-only'): call()
        self.assertEqual(len(d.primitives), 1)

    def test_raw_decoder_classic_width_zero_dlc_and_arrival_timestamp(self):
        parsed = decode_raw_frame(frame(), 1792195200000123000)
        self.assertEqual(parsed,dict(canId=0x105,extended=False,dataHex='A5FF803E55AA7DCC',
            timestampUs=1792195200000123,timestampSource='host-chunk-arrival'))
        event = frame(); event.update(payload=bytes.fromhex('18DAF101'),flags=b'\0\0\1\0')
        self.assertEqual(decode_raw_frame(event,1000)['dataHex'],'')
        self.assertTrue(decode_raw_frame(event,1000)['extended'])
        for change in [dict(flags=b'\0\0\0\x08'),dict(flags=b'\0\0\0\x40'),dict(unique_id=None),
                       dict(acceptance_id=-1),dict(extra_header=b'\x00'),dict(extra_footer=b'\x00'),
                       dict(payload=b'\0'*3),dict(payload=b'\0'*13),dict(payload=bytes.fromhex('00000800'))]:
            event=frame();event.update(change)
            with self.assertRaises(ElmError): decode_raw_frame(event,1000)
        for stamp in [None,True,0,999,1.5]:
            with self.assertRaises(ElmError): decode_raw_frame(frame(),stamp)


    def test_monitor_auxiliary_ids_do_not_claim_diagnostic_filter_identity(self):
        for unique,acceptance in [(0,0),(1,2),(vnci.ID_UNDEF,1),(vnci.UNDEF,vnci.UNDEF)]:
            event=frame();event.update(unique_id=unique,acceptance_id=acceptance)
            self.assertEqual(decode_raw_frame(event,1000)['canId'],0x105)
        for key in ['unique_id','acceptance_id']:
            for value in [None,True,-1,2**32,1.0]:
                event=frame();event[key]=value
                with self.assertRaises(ElmError):decode_raw_frame(event,1000)


class PassiveClientTests(unittest.TestCase):
    def test_identity_then_receive_stop_terminal_release_and_fresh_next_tag(self):
        client,native,clock = ready()
        native.events.append(frame())
        self.assertEqual(client.read_frames(600)[0]['canId'],0x105)
        client.stop_receive()
        self.assertEqual(native.cancelled,[19]);self.assertEqual(native.releases,1)
        client.begin_receive(600)
        event=frame();event['tag']=2;native.events.append(event)
        self.assertEqual(len(client.read_frames(600)),1)
        self.assertEqual(client.close_restore()['errors'],[])
        self.assertEqual(native.cancelled,[19,19]);self.assertEqual(native.closed,1)
        self.assertEqual(client.close_restore()['errors'],[]);self.assertEqual(native.closed,1)
        self.assertEqual(native.sent,[])

    def test_no_unidentified_start_or_unbounded_frame_limit(self):
        n=FakePassive();clock=Clock();client=PassiveClient(ID,native=n,clock=clock)
        with self.assertRaisesRegex(ElmError,'identity-or-state'):client.begin_receive(600)
        self.assertEqual(n.links,[]);client.close_restore()
        client,native,clock=ready()
        for limit in [0,513,True,1.5]:
            with self.assertRaisesRegex(ElmError,'read-limit'):client.read_frames(600,limit)
        native.events.extend([frame() for _ in range(700)])
        self.assertEqual(len(client.read_frames(600)),512)
        self.assertEqual(len(client.read_frames(600)),188)
        client.close_restore()

    def test_wrong_cop_old_tag_bool_and_unexpected_events_never_publish(self):
        for change in [dict(cop=20),dict(tag=0),dict(tag=True),dict(cop=19.0),dict(type=0x1303),dict(type=0x1301,value=0x8014)]:
            with self.subTest(change=change):
                client,native,clock=ready();event=frame();event.update(change);native.events.append(event)
                with self.assertRaises(ElmError):client.read_frames(600)
                with self.assertRaisesRegex(ElmError,'client-poisoned'):client.begin_receive(600)
                client.close_restore();self.assertEqual(native.sent,[])

    def test_start_unknown_terminal_timeout_foreign_terminal_and_release_failure_persist(self):
        for failure in ['start','timeout','foreign','release']:
            with self.subTest(failure=failure):
                client,native,clock=ready()
                if failure=='start':
                    client.stop_receive();native.start_failure=True
                    with self.assertRaises(ElmError):client.begin_receive(600)
                else:
                    native.no_terminal=failure=='timeout';native.foreign_terminal=failure=='foreign'
                    native.release_errors=['destroy-failed'] if failure=='release' else []
                    with self.assertRaises(ElmError):client.stop_receive()
                report=client.close_restore();self.assertTrue(report['errors'])
                original=list(report['errors']);report['errors'].clear()
                self.assertEqual(client.close_restore()['errors'],original)
                self.assertEqual(native.closed,1)
                self.assertEqual(native.sent,[])

    def test_cancel_error_is_not_hidden_by_owned_terminal_already_queued(self):
        client,native,clock=ready()
        original_cancel=native.cancel
        def failed_cancel(cop):
            original_cancel(cop)  # The driver can queue terminal before returning an error.
            raise ElmError('d-pdu:PDUCancelComPrimitive:0x50')
        native.cancel=failed_cancel
        with self.assertRaisesRegex(ElmError,'internal-terminal-unproven'):
            client.stop_receive()
        self.assertEqual(native.releases,0)
        self.assertTrue(any(e.get('value')==0x8013 for e in native.events))
        report=client.close_restore()
        self.assertTrue(any('PDUCancelComPrimitive' in error for error in report['errors']))
        self.assertEqual(native.sent,[])

    def test_deadline_and_cancel_do_not_publish_late_events_or_reset_budget(self):
        client,native,clock=ready()
        def event():clock.value=600;return frame()
        native.event=event
        self.assertEqual(client.read_frames(600),[])
        # Restore the queue method for bounded terminal cleanup.
        native.event=lambda:native.events.popleft() if native.events else None
        self.assertEqual(client.close_restore()['errors'],[])
        client,native,clock=ready();client.cancel_event=threading.Event();client.cancel_event.set()
        self.assertEqual(client.read_frames(600),[])
        self.assertEqual(client.close_restore()['errors'],[])

    def test_original_deadline_cannot_be_extended_and_bad_budgets_never_configure(self):
        for deadline in [False, 0, -1, 601, float('nan'), float('inf')]:
            native=FakePassive();clock=Clock();client=PassiveClient(ID,native=native,clock=clock)
            client.validate_adapter()
            with self.assertRaisesRegex(ElmError,'duration-invalid'):client.begin_receive(deadline)
            self.assertEqual(native.links,[]);client.close_restore()
        client,native,clock=ready();clock.value=600;native.events.append(frame())
        self.assertEqual(client.read_frames(1200),[])
        self.assertEqual(len(native.events),1)
        self.assertEqual(client.close_restore()['errors'],[])

    def test_expiry_during_configuration_or_start_stops_but_retains_matched_module(self):
        for phase in ['configure','start']:
            clock,native=Clock(),FakePassive();client=PassiveClient(ID,native=native,clock=clock,sleeper=clock.sleep)
            client.validate_adapter()
            if phase=='configure':
                original=native.create_receive_link
                def expired():original();clock.value=600
                native.create_receive_link=expired
            else:
                original=native.start_receive
                def expired():result=original();clock.value=600;return result
                native.start_receive=expired
            self.assertFalse(client.begin_receive(600))
            self.assertEqual(native.starts,0 if phase=='configure' else 1)
            self.assertEqual(native.releases,1);self.assertIsNotNone(client.identity)
            self.assertFalse(client._poisoned);self.assertIsNone(client._receive)
            self.assertEqual(client.close_restore()['errors'],[])

    def test_concurrent_failed_close_cannot_publish_a_frame_returned_from_the_driver(self):
        client,native,clock=ready();original=native.event
        def closing():
            self.assertTrue(client.close_restore()['errors'])
            return frame()
        native.event=closing
        with self.assertRaisesRegex(ElmError,'client-poisoned'):client.read_frames(600)
        native.event=original
        self.assertTrue(client.close_restore()['errors'])
        self.assertEqual(native.closed,1)

    def test_close_in_flight_retains_failure_and_no_normal_requests_are_exposed(self):
        client,native,clock=ready()
        client._lock.acquire()
        try:self.assertTrue(client.close_restore()['errors'])
        finally:client._lock.release()
        self.assertTrue(client.close_restore()['errors']);self.assertEqual(native.closed,1)
        with self.assertRaisesRegex(ElmError,'receive-only'):client.request('22F190',600)


if __name__ == '__main__': unittest.main()
