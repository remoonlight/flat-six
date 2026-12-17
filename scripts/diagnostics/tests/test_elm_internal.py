"""Documented ELM receive profile with synthetic byte ports only."""
import io
import json
import queue
import unittest
from unittest import mock

from scripts.diagnostics.can_monitor import ElmMonitor, ELM_MONITOR_SETUP, parse_elm_frame
from scripts.diagnostics.internal_stream import MemoryReceiver, run_internal_monitor
from scripts.diagnostics.tests.test_can_monitor import Clock

BT = 'bt:001122334455'
USB = 'usb:' + 'a' * 64
VERSIONS = ('1.4b', '2.0', '2.1', '2.2', '2.3')


class ElmPort:
    def __init__(self, clock, version='2.3', *, reject=None, protocol='6', stop_prompt=True, stream=None):
        self.clock, self.banner = clock, 'ELM327 v' + version
        self.reject, self.protocol, self.stop_prompt = reject, protocol, stop_prompt
        self.stream = stream if stream is not None else b'105 A5 FF 80 3E 55 AA 7D CC\r18 DA F1 01 00 01\r'
        self.pending = bytearray()
        self.writes, self.closed = [], False

    def write(self, data):
        self.writes.append(bytes(data))
        command = data.decode().strip()
        if data == b'\r':
            if self.stop_prompt: self.pending.extend(b'STOPPED\r>')
        elif command == 'ATMA':
            self.pending.extend(self.stream)
        else:
            reply = {'ATI': self.banner, 'ATDPN': self.protocol, 'ATRV': '12.6V'}.get(command, 'OK')
            if command == self.reject: reply = 'OK\rSTOPPED'
            self.pending.extend((command + '\r' + reply + '\r>').encode('ascii'))
        return len(data)

    def read(self, amount):
        self.clock.value += .025
        data = bytes(self.pending[:amount])
        del self.pending[:amount]
        return data

    def close(self):
        self.closed = True


class TestElmInternal(unittest.TestCase):
    def run_worker(self, *, device=BT, version='2.3', port_options=None, **kwargs):
        clock, output = Clock(), io.StringIO()
        port = ElmPort(clock, version, **(port_options or {}))
        result = run_internal_monitor(device, 'drive', adapter_model='ELM327', port=port,
            clock=clock, stdout=output, max_reads=3, **kwargs)
        return result, [json.loads(line) for line in output.getvalue().splitlines()], port

    def test_published_versions_on_bluetooth_and_usb_use_only_fixed_passive_commands(self):
        for version in VERSIONS:
            for device in (BT, USB):
                with self.subTest(version=version, device=device):
                    result, rows, port = self.run_worker(version=version, device=device)
                    self.assertEqual(result, 0, rows)
                    handshake = next(row for row in rows if row['type'] == 'handshake')
                    self.assertEqual(handshake['identity']['ATI'], 'ELM327 v' + version)
                    self.assertEqual(handshake['identity']['protocol'], '6')
                    frames = [f for row in rows for f in row.get('frames', [])]
                    self.assertEqual([(f['canId'], f['extended'], f['dataHex']) for f in frames],
                        [(0x105, False, 'A5FF803E55AA7DCC'), (0x18DAF101, True, '0001')])
                    self.assertTrue(all(row['ecuRequestsSent'] == 0 and not row['physicalSilenceVerified'] for row in rows))
                    self.assertTrue(all(d == b'\r' or d.decode().strip() in ElmMonitor.allowed_commands for d in port.writes))
                    self.assertLess(port.writes.index(b'ATCSM1\r'), port.writes.index(b'ATMA\r'))
                    self.assertLess(port.writes.index(b'ATM0\r'), port.writes.index(b'ATTP6\r'))
                    self.assertEqual(port.writes[-1], b'ATPC\r')
                    self.assertEqual(port.writes.count(b'\r'), 1)
                    self.assertTrue(port.closed)

    def test_unpublished_versions_or_foreign_banners_stop_before_configuration(self):
        for version in ('1.4a', '1.5', '2.4', '9.9', '2.3\rOK', '2.3 extra'):
            with self.subTest(version=version):
                result, rows, port = self.run_worker(version=version)
                self.assertEqual(result, 1)
                self.assertTrue(any(row.get('error') == 'elm-monitor-identity-mismatch' for row in rows))
                self.assertEqual(port.writes, [b'ATI\r'])
                self.assertTrue(port.closed)

    def test_any_rejected_setting_and_auto_or_foreign_protocol_prevent_monitoring(self):
        for command in ELM_MONITOR_SETUP:
            with self.subTest(command=command):
                result, rows, port = self.run_worker(port_options={'reject': command})
                self.assertEqual(result, 1)
                self.assertNotIn(b'ATMA\r', port.writes)
                self.assertTrue(port.closed)
        for protocol in ('A6', '0', '7', '8', '6\rOK'):
            with self.subTest(protocol=protocol):
                result, rows, port = self.run_worker(port_options={'protocol': protocol})
                self.assertEqual(result, 1)
                self.assertNotIn(b'ATMA\r', port.writes)
                self.assertTrue(any(row.get('error') == 'elm-monitor-protocol-mismatch' for row in rows))

    def test_parser_preserves_ide_and_dlc_and_rejects_incompatible_or_malformed_text(self):
        for size in range(9):
            data = b' '.join(b'%02X' % i for i in range(size))
            for header, ident, extended in [(b'105', 0x105, False), (b'00 00 01 05', 0x105, True),
                                            (b'1F FF FF FF', 0x1fffffff, True)]:
                self.assertEqual(parse_elm_frame(header + b' ' + data, allow_zero=True),
                                 (ident, extended, bytes(range(size))))
        for row in (b'800 00', b'20 00 00 00 00', b'18DAF101 00', b'18 DA F1',
                    b'18 DA F1 01 0', b'105 00 BUFFER FULL', b'105 8 00', b'0: 00 01',
                    b'105 ' + b'00 ' * 9, b'STOPPED'):
            self.assertIsNone(parse_elm_frame(row), row)
        self.assertIsNone(parse_elm_frame(b'00 00 00 00'))

    def test_dense_fragmented_frames_retain_order_times_and_bounded_events(self):
        rows = []
        receiver = MemoryReceiver(rows.append, BT, 'drive', clock=lambda: 1_000_000_000,
            frame_parser=parse_elm_frame)
        receiver.enabled = True
        receiver.feed(b'123\r' * 1024 + b'18 DA F1')
        receiver.feed(b' 01 AB\r')
        self.assertEqual([len(row['frames']) for row in rows], [512, 512, 1])
        self.assertEqual(rows[-1]['frames'][0]['canId'], 0x18DAF101)
        self.assertTrue(rows[-1]['frames'][0]['extended'])
        self.assertEqual(receiver.count, 1025)
        self.assertEqual(receiver.invalid, 0)

    def test_setup_consumes_batch_deadline_and_no_expired_monitor_starts(self):
        result, rows, port = self.run_worker(receive_ms=1)
        self.assertEqual(result, 0)
        self.assertNotIn(b'ATMA\r', port.writes)
        self.assertTrue(any(row.get('receiveReason') == 'time-limit' for row in rows))

    def test_each_batch_rechecks_identity_before_monitoring(self):
        clock, output, controls = Clock(), io.StringIO(), queue.Queue()
        port = ElmPort(clock)
        original = port.write
        def changed(data):
            result = original(data)
            if data == b'ATI\r': port.banner = 'vLinker FS v2.3.24'
            return result
        port.write = changed
        controls.put({'action': 'receive-start', 'receiveBatchId': 'next', 'receiveMilliseconds': 1000})
        result = run_internal_monitor(BT, 'drive', adapter_model='ELM327', port=port,
            stdout=output, clock=clock, receive_ms=0, commands=controls, max_reads=1)
        self.assertEqual(result, 1)
        self.assertEqual(port.writes.count(b'ATI\r'), 2)
        self.assertNotIn(b'ATMA\r', port.writes)
        self.assertTrue(port.closed)

    def test_unconfirmed_monitor_stop_keeps_release_failed(self):
        result, rows, port = self.run_worker(port_options={'stop_prompt': False})
        self.assertEqual(result, 1)
        self.assertFalse(any(row['type'] == 'stopped' for row in rows))
        self.assertEqual(rows[-1]['error'], 'internal-cleanup-failed')
        self.assertTrue(port.closed)

    def test_non_drive_route_is_rejected_before_port_open(self):
        with mock.patch('scripts.diagnostics.internal_stream.open_selected_port') as opened:
            self.assertEqual(run_internal_monitor(USB, 'chassis', adapter_model='ELM327', stdout=io.StringIO()), 2)
            opened.assert_not_called()
