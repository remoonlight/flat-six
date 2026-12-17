"""Counted UART exchanges on an injected port; no adapter or vehicle calls."""
import re
import threading
import unittest

from scripts.diagnostics.bench import FakeClock
from scripts.diagnostics.elm import ElmClient, ElmError
from scripts.diagnostics.stn_isotp import StnIsoTpClient


TESTER = '2EF198010203040506'
CODING = '2EF100' + 'AA' * 140


class Port:
    def __init__(self, clock):
        self.clock = clock
        self.rx = bytearray()
        self.writes = []
        self.data = []
        self.closed = False
        self.count = None
        self.sti = 'STN2255 v5.6.0'
        self.stdi = 'OBDLink MX+ r1.0'
        self.protocol, self.bitrate = '33', '500000'
        self.prompt = b'DATA>'
        self.reply = b'77A 03 6E F1 98 00 00 00 00\r>'
        self.overrides = {}
        self.on_write = lambda data: None
        self.read_cost = 0
        self.timeout = 1.0
        self.observed_timeouts = []
        self.short_data = False
        self.close_error = None

    def write(self, data):
        if self.closed:
            raise ConnectionError('closed')
        self.writes.append(data)
        self.on_write(data)
        if self.count is not None:
            self.data.append(data)
            if self.short_data:
                return len(data) - 1
            if len(data) != self.count * 2 or re.fullmatch(b'[0-9A-F]+', data) is None:
                raise AssertionError('Expected exact counted hex without command/CR')
            self.count = None
            self.rx.extend(self.reply)
        else:
            if not data.endswith(b'\r'):
                raise AssertionError('Command missing CR')
            command = data[:-1].decode('ascii')
            if command in self.overrides:
                self.rx.extend(self.overrides[command])
            elif command.startswith('STPX '):
                match = re.fullmatch(r'STPX L:([0-9]+),T:([0-9]+)', command)
                if not match:
                    raise AssertionError('Unexpected STPX parameters')
                self.count = int(match[1])
                self.rx.extend(self.prompt)
            else:
                reply = {'STI': self.sti, 'STDI': self.stdi, 'STPR': self.protocol,
                         'STPBRR': self.bitrate}.get(command, 'OK')
                self.rx.extend((reply + '\r>').encode('ascii'))
        return len(data)

    def read(self, size=1):
        self.observed_timeouts.append(self.timeout)
        self.clock.sleep(self.read_cost)
        result = self.rx[:size]
        del self.rx[:size]
        return bytes(result)

    def close(self):
        self.closed = True
        if self.close_error:
            raise self.close_error


class StnIsoTpTests(unittest.TestCase):
    def client(self, *, requests=(TESTER, CODING, '22F190', '1003', '2703'),
               model='OBDLink MX+', device='bt:test', guard=lambda: None, **kwargs):
        clock = FakeClock()
        port = Port(clock)
        client = StnIsoTpClient(port, model=model, device_id=device, allowed_requests=requests,
            clock=clock.time, sleeper=clock.sleep, guard=guard, **kwargs)
        return client, port, clock

    def opened(self, **kwargs):
        client, port, clock = self.client(**kwargs)
        client.configure_pair(0x710, 0x77a, 20)
        return client, port, clock

    def assert_frozen(self, client, port, clock):
        before = list(port.writes)
        with self.assertRaisesRegex(ElmError, 'poisoned'):
            client.request(TESTER, clock.time() + 10)
        report = client.close_restore()
        self.assertTrue(report['errors'])
        self.assertTrue(port.closed)
        self.assertEqual(port.writes, before)
        self.assertEqual(client.close_restore(), report)

    def test_exact_nine_byte_request_once_no_trailing_repeat_character(self):
        client, port, _ = self.opened()
        result = client.request(TESTER.lower(), 20)
        self.assertEqual(result['payload_hex'], '6EF198')
        self.assertEqual(port.data, [TESTER.encode('ascii')])
        self.assertEqual([s for s in port.writes if s.startswith(b'STPX')], [b'STPX L:9,T:20000\r'])
        self.assertEqual(client.close_restore(), {'errors': []})
        self.assertEqual(port.writes[-1], b'ATPC\r')

    def test_long_coding_and_same_prompt_pending_then_positive(self):
        client, port, _ = self.opened()
        port.reply = b'77A 03 7F 2E 78 00 00 00 00\r77A 03 6E F1 00 00 00 00 00\r>'
        result = client.request(CODING, 20)
        self.assertEqual(result['pending'], ['7F2E78'])
        self.assertEqual(port.data, [CODING.encode('ascii')])
        self.assertIn(b'STPX L:143,T:20000\r', port.writes)
        self.assertEqual(client.close_restore(), {'errors': []})

    def test_multi_frame_read_reuses_complete_isotp_validation(self):
        client, port, _ = self.opened()
        port.reply = b'77A 10 09 62 F1 90 01 02 03\r77A 21 04 05 06 00 00 00 00\r>'
        self.assertEqual(client.request('22F190', 20)['payload_hex'], '62F190010203040506')
        client.close_restore()

    def test_all_supported_product_capacity_and_host_bindings(self):
        products = [('1150','OBDLink MX','bt:test',1,2048), ('1151','OBDLink MX','bt:test',2,2048),
            ('1155','OBDLink LX','bt:test',1,2048), ('1130','OBDLink SX','usb:test',1,2048),
            ('2255','OBDLink MX+','bt:test',1,4095), ('2256','OBDLink MX+','bt:test',1,4095),
            ('2230','OBDLink EX','usb:test',1,4095), ('2231','OBDLink EX','usb:test',1,4095),
            ('2232','OBDLink EX','usb:test',1,4095)]
        for chip, model, device, revision, size in products:
            with self.subTest(chip=chip):
                packet = '2EF198' + 'A5' * (size-3)
                client, port, _ = self.client(model=model, device=device, requests=(packet, TESTER))
                port.sti, port.stdi = f'STN{chip} v5.6.0', f'{model} r{revision}.0'
                client.configure_pair(0x710, 0x77a, 20)
                self.assertEqual(client.request(packet, 20)['payload_hex'], '6EF198')
                self.assertEqual(port.data, [packet.encode()])
                client.close_restore()

    def test_message_over_product_capacity_rejected_before_any_request_query(self):
        packet = '2EF198' + '00'*2046
        client, port, _ = self.client(model='OBDLink LX', requests=(packet, TESTER))
        port.sti, port.stdi = 'STN1155 v5.6.0', 'OBDLink LX r1.0'
        client.configure_pair(0x710, 0x77a, 20)
        before = list(port.writes)
        with self.assertRaisesRegex(ElmError, 'message-capacity'):
            client.request(packet, 20)
        self.assertEqual(port.writes, before)
        client.request(TESTER, 20)
        client.close_restore()

    def test_identity_mismatch_or_error_never_reaches_setup_or_data(self):
        for sti, stdi in [('ELM327 v2.3','OBDLink MX+ r1.0'),
                ('STN2255 v5.6.0','OBDLink LX r1.0'), ('STN2255 v5.6.0\rERROR','OBDLink MX+ r1.0'),
                ('STN1170 v5.6.0','OBDLink MX r1.0')]:
            with self.subTest(sti=sti, stdi=stdi):
                client, port, clock = self.client()
                port.sti, port.stdi = sti, stdi
                with self.assertRaises(ElmError):
                    client.configure_pair(0x710, 0x77a, 20)
                self.assertFalse(any(s.startswith(b'STPX') for s in port.writes))
                self.assert_frozen(client, port, clock)

    def test_wrong_mx_generation_or_host_connection_is_rejected(self):
        for chip, revision, device in [('1150',2,'bt:test'), ('1151',1,'bt:test'), ('1150',1,'usb:test')]:
            client, port, clock = self.client(model='OBDLink MX', device=device)
            port.sti, port.stdi = f'STN{chip} v5.6.0', f'OBDLink MX r{revision}.0'
            with self.assertRaisesRegex(ElmError, 'identity-mismatch'):
                client.configure_pair(0x710, 0x77a, 20)
            self.assert_frozen(client, port, clock)

    def test_identity_protocol_or_bitrate_change_freezes_before_vehicle_request(self):
        for field, value in [('sti','STN2255 v5.6.1'), ('stdi','OBDLink MX+ r2.0'),
                ('protocol','31'), ('bitrate','250000')]:
            client, port, clock = self.opened()
            setattr(port, field, value)
            with self.assertRaisesRegex(ElmError, 'changed'):
                client.request(TESTER, 20)
            self.assertEqual(port.data, [])
            self.assert_frozen(client, port, clock)

    def test_setup_requires_every_single_ok_and_protocol_readback(self):
        for target, bad in [('ATCAF1',b'OK\rSTOPPED\r>'), ('STCFCPA 710,77A',b'?\r>'),
                ('STPR',b'31\r>'), ('STPBRR',b'500000\r500000\r>')]:
            client, port, clock = self.client()
            port.overrides[target] = bad
            with self.assertRaises(ElmError):
                client.configure_pair(0x710, 0x77a, 20)
            self.assertEqual(port.data, [])
            self.assert_frozen(client, port, clock)

    def test_unknown_data_prompt_never_sends_payload_or_cleanup_character(self):
        for prompt in (b'OUT OF MEMORY\r>', b'>', b'OK\rDATA>', b'ERROR\rDATA>', b'DATA>stale'):
            client, port, clock = self.opened()
            port.prompt = prompt
            with self.assertRaises(ElmError):
                client.request(TESTER, 20)
            self.assertEqual(port.data, [])
            self.assert_frozen(client, port, clock)

    def test_negative_pending_only_wrong_ack_or_mixed_output_never_replays(self):
        replies = [b'77A 03 7F 2E 31\r>', b'77A 03 7F 2E 78\r>',
            b'77A 03 6E F1 99\r>', b'77A 04 6E F1 98 AA\r>', b'77A 02 6E F1\r>',
            b'77A 04 7F 2E 78 00\r77A 03 6E F1 98\r>',
            b'77A 03 6E F1 98\r77B 03 6E F1 98\r>',
            b'77A 03 6E F1 98\rUNKNOWN\r>', b'77A 03 6E F1 98\rOK\r>',
            b'77A 03 6E F1 98\r77A 03 6E F1 98\r>', b'77A 10 09 6E F1 98 00 00 00\r>',
            b'77A 03 6E F1 98\r77A 03 7F 2E 78\r>',
            b'77A 03 6E F1 98\r>stale']
        for reply in replies:
            with self.subTest(reply=reply):
                client, port, clock = self.opened()
                port.reply = reply
                with self.assertRaises(ElmError):
                    client.request(TESTER, 20)
                self.assertEqual(port.data, [TESTER.encode()])
                self.assert_frozen(client, port, clock)

    def test_cancel_during_data_prompt_sends_no_data_or_stop_character(self):
        cancel = threading.Event()
        client, port, clock = self.opened(cancel_event=cancel)
        port.on_write = lambda data: cancel.set() if data.startswith(b'STPX') else None
        with self.assertRaisesRegex(ElmError, 'cancelled'):
            client.request(TESTER, 20)
        self.assertEqual(port.data, [])
        self.assert_frozen(client, port, clock)

    def test_cancel_after_body_is_an_unknown_outcome_with_no_replay(self):
        cancel = threading.Event()
        client, port, clock = self.opened(cancel_event=cancel)
        port.on_write = lambda data: cancel.set() if data == TESTER.encode() else None
        with self.assertRaisesRegex(ElmError, 'cancelled'):
            client.request(TESTER, 20)
        self.assertEqual(port.data, [TESTER.encode()])
        self.assert_frozen(client, port, clock)

    def test_short_body_write_poisoned_without_retry(self):
        client, port, clock = self.opened()
        port.short_data = True
        with self.assertRaisesRegex(ElmError, 'short-write'):
            client.request(TESTER, 20)
        self.assertEqual(port.data, [TESTER.encode()])
        self.assert_frozen(client, port, clock)

    def test_process_interrupt_during_body_write_also_invalidates_route(self):
        client, port, clock = self.opened()
        def interrupt(data):
            if data == TESTER.encode():
                raise KeyboardInterrupt()
        port.on_write = interrupt
        with self.assertRaises(KeyboardInterrupt):
            client.request(TESTER, 20)
        self.assertEqual(port.writes[-1], TESTER.encode())
        self.assert_frozen(client, port, clock)

    def test_pending_and_timeout_use_original_deadline(self):
        client, port, clock = self.opened()
        port.reply = b'77A 03 7F 2E 78\r'
        with self.assertRaisesRegex(ElmError, 'deadline-expired'):
            client.request(TESTER, .1)
        self.assertLess(clock.time(), .12)
        self.assertEqual(port.data, [TESTER.encode()])
        self.assertEqual(port.timeout, 1.0)
        self.assertTrue(all(0 <= value <= .01 for value in port.observed_timeouts))
        self.assert_frozen(client, port, clock)

    def test_preflight_time_is_part_of_same_budget_and_stpx_does_not_set_count(self):
        client, port, clock = self.opened()
        port.read_cost = .001
        client.request(TESTER, .5)
        command = next(s for s in port.writes if s.startswith(b'STPX'))
        timeout = int(re.search(b'T:([0-9]+)', command)[1])
        self.assertLess(timeout, 500)
        self.assertNotIn(b'R:', command)
        client.close_restore()

    def test_close_and_nested_request_cannot_interrupt_owned_exchange(self):
        client, port, _ = self.opened()
        reports = []
        def callback(data):
            if data == TESTER.encode():
                reports.append(client.close_restore())
                with self.assertRaisesRegex(ElmError, 'io-in-flight'):
                    client.request(TESTER, 20)
        port.on_write = callback
        client.request(TESTER, 20)
        self.assertEqual(reports, [{'errors':['close-in-progress']}])
        self.assertFalse(port.closed)
        client.close_restore()

    def test_guard_failure_after_data_prompt_freezes_without_payload(self):
        reject = False
        def guard():
            if reject:
                raise ValueError('fresh-backup-invalidated')
        client, port, clock = self.opened(guard=guard)
        def invalidate(data):
            nonlocal reject
            if data.startswith(b'STPX'):
                reject = True
        port.on_write = invalidate
        with self.assertRaisesRegex(ValueError, 'backup-invalidated'):
            client.request(TESTER, 20)
        self.assertEqual(port.data, [])
        self.assert_frozen(client, port, clock)

    def test_invalid_request_and_unlisted_payload_never_touch_port(self):
        client, port, _ = self.opened()
        before = list(port.writes)
        for packet in ('2EF199010203', '2E F198010203040506', '2EF198\r', '', '34AA', '2E', 123):
            with self.assertRaises(ElmError):
                client.request(packet, 20)
        self.assertEqual(port.writes, before)
        client.close_restore()

    def test_invalid_routes_and_deadlines_never_touch_port(self):
        client, port, _ = self.client()
        for tx, rx in [(0x7df,0x7e8), (0x710,0x710), (0x800,0x77a), (True,0x77a)]:
            with self.assertRaises(ElmError):
                client.configure_pair(tx, rx, 20)
        for deadline in (float('inf'), float('nan'), True, None):
            with self.assertRaises(ElmError):
                client.configure_pair(0x710,0x77a,deadline)
        self.assertEqual(port.writes, [])
        client.close_restore()

    def test_existing_elm_base_cannot_send_either_long_request(self):
        for packet in (TESTER, CODING):
            clock = FakeClock()
            port = Port(clock)
            client = ElmClient(port, clock=clock.time, sleeper=clock.sleep)
            client._configured, client._tx_id, client._rx_id = True, 0x710, 0x77a
            with self.assertRaisesRegex(ElmError, 'sf-request-length'):
                client.request(packet, 20)
            self.assertEqual(port.writes, [])
            client.close_restore()

    def test_flood_nonascii_io_failure_and_missing_timeout_all_freeze(self):
        for fault in ('flood', 'nonascii', 'read-error', 'missing-timeout'):
            with self.subTest(fault=fault):
                client, port, clock = self.opened()
                if fault == 'flood':
                    port.reply = b'X'*65537+b'>'
                elif fault == 'nonascii':
                    port.reply = b'\xff\r>'
                elif fault == 'missing-timeout':
                    del port.timeout
                else:
                    read = port.read
                    def error_read(size=1):
                        if port.data:
                            raise OSError('injected-read-failure')
                        return read(size)
                    port.read = error_read
                with self.assertRaises(Exception):
                    client.request(TESTER, 20)
                self.assertLessEqual(len(port.data), 1)
                self.assert_frozen(client, port, clock)

    def test_deadline_expired_during_body_write_never_accepts_positive(self):
        client, port, clock = self.opened()
        port.on_write = lambda data: clock.sleep(1) if data == TESTER.encode() else None
        with self.assertRaisesRegex(ElmError, 'write-deadline'):
            client.request(TESTER, .5)
        self.assertEqual(port.data, [TESTER.encode()])
        self.assert_frozen(client, port, clock)

    def test_read_timeout_setter_cost_is_rechecked_before_read(self):
        client, port, clock = self.opened()
        class SlowPort:
            def __init__(self):
                self._timeout = 1
                self.reads = 0
            @property
            def timeout(self):
                return self._timeout
            @timeout.setter
            def timeout(self, value):
                self._timeout = value
                clock.sleep(1)
            def read(self, count):
                self.reads += 1
                return b''
            def close(self):
                port.close()
        slow = SlowPort()
        client._elm.port = slow
        with self.assertRaisesRegex(ElmError, 'deadline-expired'):
            client.request(TESTER, .5)
        self.assertEqual(slow.reads, 0)
        self.assertEqual(slow.timeout, 1)
        self.assertEqual(port.data, [])
        self.assert_frozen(client, port, clock)


if __name__ == '__main__':
    unittest.main()
