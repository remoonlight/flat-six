"""OBDLink product/transport qualification and passive worker, no device I/O."""
import io
import json
import queue
import unittest
from unittest import mock

from scripts.diagnostics import connection
from scripts.diagnostics.internal_stream import run_internal_monitor
from scripts.diagnostics.tests.test_can_monitor import Clock, Port

BT = 'bt:001122334455'
USB = 'usb:' + 'a' * 64
PRODUCTS = (
    ('2255', 'OBDLink MX+', BT, 'OBDLink MX+'),
    ('2256', 'OBDLink MX+', BT, 'OBDLink MX+'),
    ('1155', 'OBDLink LX', BT, 'OBDLink'),
    ('1130', 'OBDLink SX', USB, 'OBDLink'),
    ('2230', 'OBDLink EX', USB, 'OBDLink'),
    ('2231', 'OBDLink EX', USB, 'OBDLink'),
    ('2232', 'OBDLink EX', USB, 'OBDLink'),
    ('1150', 'OBDLink MX', BT, 'OBDLink'),
    ('1151', 'OBDLink MX', BT, 'OBDLink'),
)


class ProductPort(Port):
    def __init__(self, clock, device, product, *, firmware_version=None, hardware=None, **kwargs):
        version = firmware_version or ('5.6.19' if device in ('1150', '1151') else '5.11.4')
        super().__init__(clock, firmware='STN' + device + ' v' + version, **kwargs)
        self.hardware = (product + (' r2.0' if device == '1151' else ' r1.0')
                         if hardware is None else hardware)

    def write(self, data):
        if data == b'STDI\r':
            self.writes.append(data)
            self.pending.append(('STDI\r' + self.hardware + '\r>').encode('ascii'))
            return len(data)
        return super().write(data)


class TestObdlinkInternal(unittest.TestCase):
    def run_worker(self, chip, product, device_id, model, **kwargs):
        clock, output = Clock(), io.StringIO()
        port = ProductPort(clock, chip, product, **kwargs.pop('port_options', {}))
        status = run_internal_monitor(device_id, 'drive', adapter_model=model,
            port=port, stdout=output, clock=clock, max_reads=3, **kwargs)
        return status, [json.loads(line) for line in output.getvalue().splitlines()], port

    def test_exact_products_receive_with_same_silent_setup_and_release(self):
        for args in PRODUCTS:
            with self.subTest(args=args):
                status, rows, port = self.run_worker(*args)
                self.assertEqual(status, 0, rows)
                handshake = next(row for row in rows if row['type'] == 'handshake')
                self.assertEqual(handshake['identity']['product'], args[1])
                self.assertEqual(handshake['identity']['protocol'], '31')
                self.assertEqual(handshake['identity']['bitrate'], '500000')
                self.assertEqual(sum(len(row.get('frames', [])) for row in rows), 2)
                self.assertEqual(port.writes.count(b'STM\r'), 1)
                self.assertLess(port.writes.index(b'STCMM 0\r'), port.writes.index(b'STM\r'))
                self.assertEqual(port.writes[-1], b'STPC\r')
                self.assertTrue(port.closed)
                self.assertTrue(all(row['ecuRequestsSent'] == 0 and not row['physicalSilenceVerified'] for row in rows))

    def test_foreign_product_transport_and_generic_interpreter_reject_before_setup(self):
        for args in (
            ('1155', 'OBDLink EX', BT, 'OBDLink'),
            ('2232', 'OBDLink LX', USB, 'OBDLink'),
            ('1155', 'OBDLink LX', USB, 'OBDLink'),
            ('2230', 'OBDLink EX', BT, 'OBDLink'),
            ('1130', 'OBDLink SX', BT, 'OBDLink'),
            ('2100', 'OBDLink LX', BT, 'OBDLink'),
            ('2310', 'OBDLink CX', BT, 'OBDLink'),
            ('2256', 'OBDLink MX+', BT, 'OBDLink'),
            ('1155', 'OBDLink LX', BT, 'OBDLink MX+'),
        ):
            with self.subTest(args=args):
                status, rows, port = self.run_worker(*args)
                self.assertEqual(status, 1)
                self.assertTrue(any('hardware-identity-mismatch' in row.get('error', '') for row in rows))
                self.assertEqual(port.writes, [b'ATI\r', b'STI\r', b'STDI\r'])
                self.assertTrue(port.closed)

    def test_any_rejected_configuration_prevents_monitor_for_each_new_product(self):
        from scripts.diagnostics.can_monitor import SETUP
        for args in PRODUCTS[2:]:
            for command in SETUP:
                with self.subTest(args=args, command=command):
                    status, rows, port = self.run_worker(*args, port_options={'reject': command})
                    self.assertEqual(status, 1)
                    self.assertNotIn(b'STM\r', port.writes)
                    self.assertTrue(port.closed)
                    self.assertTrue(any('adapter-command-rejected:' in row.get('error', '') for row in rows))

    def test_missing_model_or_unqualified_route_does_not_open_port(self):
        for device, model, network in [(USB, None, 'drive'), (USB, 'OBDLink MX+', 'drive'),
                (USB, 'vLinker', 'comfort'), (BT, 'OBDKey', 'drive'),
                (BT, 'OBDLink', 'chassis')]:
            with self.subTest(device=device, model=model, network=network), \
                    mock.patch('scripts.diagnostics.internal_stream.open_selected_port') as opened:
                out = io.StringIO()
                self.assertEqual(run_internal_monitor(device, network, adapter_model=model, stdout=out), 2)
                opened.assert_not_called()

    def test_usb_open_uses_full_instance_device_and_selected_model(self):
        clock, out = Clock(), io.StringIO()
        port = ProductPort(clock, '2232', 'OBDLink EX')
        with mock.patch('scripts.diagnostics.internal_stream.open_selected_port', return_value=(port, 'SYNTHETIC')) as opened:
            self.assertEqual(run_internal_monitor(USB, 'drive', adapter_model='OBDLink', serial_baud=115200,
                stdout=out, clock=clock, max_reads=1), 0)
            opened.assert_called_once_with(USB, serial_baud=115200, adapter_model='OBDLink')

    def test_each_batch_rechecks_head_identity_before_reentering_monitor(self):
        clock, out, controls = Clock(), io.StringIO(), queue.Queue()
        port = ProductPort(clock, '1155', 'OBDLink LX')
        original = port.write
        def changed(data):
            result = original(data)
            if data == b'STDI\r': port.hardware = 'OBDLink EX r1.0'
            return result
        port.write = changed
        controls.put({'action': 'receive-start', 'receiveBatchId': 'new', 'receiveMilliseconds': 1000})
        result = run_internal_monitor(BT, 'drive', adapter_model='OBDLink', port=port, stdout=out,
            clock=clock, receive_ms=0, commands=controls, max_reads=1)
        self.assertEqual(result, 1)
        self.assertEqual(port.writes.count(b'STDI\r'), 2)
        self.assertNotIn(b'STM\r', port.writes)
        self.assertTrue(port.closed)

    def test_dispatcher_preserves_selected_model_for_internal_worker(self):
        request = {'action': 'monitor', 'deviceId': USB, 'adapterModel': 'OBDLink',
            'purpose': 'internal', 'canNetwork': 'drive', 'receiveMilliseconds': 0}
        with mock.patch('scripts.diagnostics.connection._live_probe_blocked', return_value=False), \
                mock.patch('scripts.diagnostics.internal_stream.run_internal_monitor', return_value=0) as monitor:
            self.assertEqual(connection.stdio_loop(io.StringIO(json.dumps(request) + '\n'), io.StringIO()), 0)
            self.assertEqual(monitor.call_args.kwargs['adapter_model'], 'OBDLink')
            self.assertEqual(monitor.call_args.args, (USB, 'drive'))

    def test_mx_classic_revision_and_hardware_string_formats_keep_the_same_raw_setup(self):
        for chip, major in [('1150', '1'), ('1151', '2')]:
            for hardware in [f'OBDLink MX r{major}.0', f'OBDLink MX r{major}.2.1']:
                with self.subTest(chip=chip, hardware=hardware):
                    status, rows, port = self.run_worker(chip, 'OBDLink MX', BT, 'OBDLink',
                        port_options={'hardware': hardware, 'firmware_version': '5.6.19'})
                    self.assertEqual(status, 0, rows)
                    identity = next(r['identity'] for r in rows if r['type'] == 'handshake')
                    self.assertEqual(identity['STDI'], hardware)
                    self.assertEqual(identity['STI'], f'STN{chip} v5.6.19')
                    self.assertEqual(identity['product'], 'OBDLink MX')
                    self.assertEqual(sum(len(r.get('frames', [])) for r in rows), 2)
                    self.assertTrue(port.closed)

    def test_mx_crossed_revisions_wifi_bare_chip_and_wrong_selection_never_configure(self):
        cases = [
            ('1150', 'OBDLink MX', BT, 'OBDLink', 'OBDLink MX r2.0'),
            ('1151', 'OBDLink MX', BT, 'OBDLink', 'OBDLink MX r1.0'),
            ('1151', 'OBDLink MX', BT, 'OBDLink', 'OBDLink MX r3.0'),
            ('1150', 'OBDLink MX', BT, 'OBDLink', 'OBDLink MX r01.0'),
            ('1151', 'OBDLink MX', BT, 'OBDLink', 'OBDLink MX r2.0\rOK'),
            ('1151', 'OBDLink MX', BT, 'OBDLink', ''),
            ('1152', 'OBDLink MX Wi-Fi', BT, 'OBDLink', 'OBDLink MX Wi-Fi r1.0'),
            ('1170', 'OBDLink MX', BT, 'OBDLink', 'OBDLink MX r1.0'),
            ('1150', 'OBDLink MX', USB, 'OBDLink', 'OBDLink MX r1.0'),
            ('1151', 'OBDLink MX', BT, 'OBDLink MX+', 'OBDLink MX r2.0'),
            ('1151', 'OBDLink MX+', BT, 'OBDLink', 'OBDLink MX+ r2.0'),
        ]
        for chip, product, device, model, hardware in cases:
            with self.subTest(chip=chip, product=product, device=device, model=model, hardware=hardware):
                status, rows, port = self.run_worker(chip, product, device, model, port_options={'hardware': hardware})
                self.assertEqual(status, 1)
                self.assertTrue(any('hardware-identity-mismatch' in r.get('error', '') for r in rows))
                self.assertEqual(port.writes, [b'ATI\r', b'STI\r', b'STDI\r'])
                self.assertTrue(port.closed)

    def test_mx_rechecks_the_current_revision_at_the_next_batch(self):
        for chip, hardware in [('1150', 'OBDLink MX r2.0'), ('1151', 'OBDLink MX r1.0')]:
            clock, out, commands = Clock(), io.StringIO(), queue.Queue()
            port = ProductPort(clock, chip, 'OBDLink MX')
            original = port.write
            def changed(data):
                result = original(data)
                if data == b'STDI\r':
                    port.hardware = hardware
                return result
            port.write = changed
            commands.put({'action': 'receive-start', 'receiveBatchId': 'new', 'receiveMilliseconds': 1000})
            status = run_internal_monitor(BT, 'drive', adapter_model='OBDLink', port=port, stdout=out,
                clock=clock, receive_ms=0, commands=commands, max_reads=1)
            self.assertEqual(status, 1)
            self.assertEqual(port.writes.count(b'STDI\r'), 2)
            self.assertNotIn(b'STM\r', port.writes)
            self.assertTrue(port.closed)
