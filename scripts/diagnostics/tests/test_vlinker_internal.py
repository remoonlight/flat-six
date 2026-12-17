"""Manufacturer MIC3313 API profile; every byte port below is synthetic."""
import io
import json
import queue
import unittest
from unittest import mock

from scripts.diagnostics.can_monitor import VlinkerMonitor, VLINKER_MC_VERSIONS, VLINKER_MONITOR_SETUP, VLINKER_FS_MONITOR_SETUP, VLINKER_PROFILES, parse_vlinker_frame
from scripts.diagnostics.internal_stream import run_internal_monitor, MemoryReceiver
from scripts.diagnostics.tests.test_can_monitor import Clock

BT = 'bt:001122334455'
USB = 'usb:' + 'a' * 64


class VlinkerPort:
    def __init__(self, clock, *, banner='vLinker MC v2.2.82', chip='MIC3313 V2.0.84',
                 protocol='31', bitrate='500000', reject=None, stop_prompt=True,
                 close_error=False, stream=None):
        self.clock, self.banner, self.chip = clock, banner, chip
        self.protocol, self.bitrate, self.reject = protocol, bitrate, reject
        self.stop_prompt, self.close_error = stop_prompt, close_error
        self.stream = stream if stream is not None else b'VTMFCA\r105 A5 FF 80 3E 55 AA 7D CC\r18DAF101 AB\r00 00 01 05 00\r'
        self.pending = bytearray()
        self.writes, self.closed = [], False

    def write(self, data):
        self.writes.append(bytes(data))
        command = data.decode().strip()
        if data == b'\r':
            if self.stop_prompt: self.pending.extend(b'STOPPED\r>')
        elif command == 'VTMFCA':
            self.pending.extend(self.stream)
        else:
            replies = {'VTI': self.banner, 'VTVERS': self.chip, 'STPR': self.protocol,
                'VTPBRD': self.bitrate, 'ATRV': '12.6V'}
            # Unknown model commands must never be silently accepted by the port.
            if command not in replies and command not in VLINKER_FS_MONITOR_SETUP:
                raise AssertionError('SYNTHETIC unmodelled command: ' + command)
            reply = replies.get(command, 'OK')
            if command == self.reject: reply = 'OK\r?'
            self.pending.extend((command + '\r' + reply + '\r>').encode('ascii'))
        return len(data)

    def read(self, amount):
        self.clock.value += .025
        result = bytes(self.pending[:amount]); del self.pending[:amount]
        return result

    def close(self):
        self.closed = True
        if self.close_error: raise OSError('SYNTHETIC close error')


class TestVlinkerInternal(unittest.TestCase):
    def run_worker(self, *, device=BT, port_options=None, **kwargs):
        clock, output = Clock(), io.StringIO()
        port = VlinkerPort(clock, **(port_options or {}))
        result = run_internal_monitor(device, 'drive', adapter_model='vLinker', port=port,
            clock=clock, stdout=output, max_reads=3, **kwargs)
        return result, [json.loads(line) for line in output.getvalue().splitlines()], port

    def test_published_mc_versions_check_chip_then_receive_and_release(self):
        for version in VLINKER_MC_VERSIONS:
            with self.subTest(version=version):
                result, rows, port = self.run_worker(port_options={'banner': f'vLinker MC v2.2.{version}'})
                self.assertEqual(result, 0, rows)
                handshake = next(row for row in rows if row['type'] == 'handshake')
                self.assertEqual(handshake['identity']['product'], 'vLinker MC')
                self.assertEqual(handshake['identity']['protocol'], '31')
                self.assertEqual(handshake['identity']['bitrate'], '500000')
                frames = [f for row in rows for f in row.get('frames', [])]
                self.assertEqual([(f['canId'], f['extended'], f['dataHex']) for f in frames],
                    [(0x105, False, 'A5FF803E55AA7DCC'), (0x18DAF101, True, 'AB'), (0x105, True, '00')])
                self.assertEqual(rows[-1]['invalidLines'], 0)
                self.assertEqual(port.writes[:2], [b'VTI\r', b'VTVERS\r'])
                self.assertTrue(all(w == b'\r' or w.decode().strip() in VlinkerMonitor.allowed_commands for w in port.writes))
                for command in ('VTDEL_CAN_WM', 'ATW0', 'ATCSM1', 'ATCFC0', 'VTFCPA', 'VTFCTRA'):
                    self.assertLess(port.writes.index((command+'\r').encode()), port.writes.index(b'VTMFCA\r'))
                self.assertNotIn(b'STCMM 0\r', port.writes)
                self.assertEqual(port.writes[-1], b'VTPC\r')
                self.assertEqual(port.writes.count(b'\r'), 1)
                self.assertTrue(port.closed)
                self.assertTrue(all(r['ecuRequestsSent'] == 0 and not r['physicalSilenceVerified'] for r in rows))

    def test_foreign_generic_unpublished_or_mixed_identity_never_configures(self):
        for options in (
            {'banner': 'ELM327 v2.2'}, {'banner': 'vLinker FS v2.2.82'},
            {'banner': 'vLinker FD v2.2.82'}, {'banner': 'vLinker MC v2.2.56'},
            {'banner': 'vLinker MC v2.2.70'}, {'banner': 'vLinker MC v2.2.94'},
            {'banner': 'vLinker MC v2.2.082'}, {'banner': 'vLinker MC v2.2.2X'},
            {'banner': 'vLinker MC v2.2.82\rOK'}, {'chip': 'MIC3422 V2.0.84'},
            {'chip': 'STN1155 v5.11.4'}, {'chip': 'MIC3313 V2.0.84\rOK'},
            {'chip': 'MIC3313 V2.0'}, {'chip': 'MIC3313 V2.0.84 extra'},
        ):
            with self.subTest(options=options):
                result, rows, port = self.run_worker(port_options=options)
                self.assertEqual(result, 1)
                self.assertTrue(any(r.get('error') == 'vlinker-monitor-identity-mismatch' for r in rows))
                self.assertEqual(port.writes, [b'VTI\r', b'VTVERS\r'])
                self.assertTrue(port.closed)

    def test_usb_and_unqualified_network_never_open_transport(self):
        for device, network in [(USB, 'comfort'), (BT, 'comfort'), (BT, 'chassis')]:
            with self.subTest(device=device, network=network), mock.patch('scripts.diagnostics.internal_stream.open_selected_port') as opened:
                self.assertEqual(run_internal_monitor(device, network, adapter_model='vLinker', stdout=io.StringIO()), 2)
                opened.assert_not_called()

    def test_any_failed_setting_or_stale_protocol_prevents_monitor(self):
        for command in VLINKER_MONITOR_SETUP:
            with self.subTest(command=command):
                result, rows, port = self.run_worker(port_options={'reject': command})
                self.assertEqual(result, 1)
                self.assertNotIn(b'VTMFCA\r', port.writes)
                self.assertTrue(any('adapter-command-rejected:' in r.get('error', '') for r in rows))
                self.assertTrue(port.closed)
        for options in [{'protocol': p} for p in ('A31', '6 [AT]', '31 [VT]', '33', '31\rOK')] + [
                {'bitrate': p} for p in ('250000', '500000\rOK', '0')]:
            with self.subTest(options=options):
                result, rows, port = self.run_worker(port_options=options)
                self.assertEqual(result, 1)
                self.assertNotIn(b'VTMFCA\r', port.writes)
                self.assertTrue(any(r.get('error') == 'vlinker-monitor-protocol-mismatch' for r in rows))

    def test_stop_prompt_or_close_failure_is_retained(self):
        for options in ({'stop_prompt': False}, {'reject': 'VTPC'}, {'close_error': True}):
            with self.subTest(options=options):
                result, rows, port = self.run_worker(port_options=options)
                self.assertEqual(result, 1)
                self.assertTrue(rows[-1]['restoration']['errors'])
                self.assertTrue(port.closed)

    def test_each_batch_rechecks_identity_and_preserves_standby(self):
        clock, out, controls = Clock(), io.StringIO(), queue.Queue()
        port = VlinkerPort(clock)
        original = port.write
        def changed(data):
            result = original(data)
            if data == b'VTI\r': port.banner = 'vLinker FS v2.2.82'
            return result
        port.write = changed
        controls.put({'action': 'receive-start', 'receiveBatchId': 'next', 'receiveMilliseconds': 1000})
        self.assertEqual(run_internal_monitor(BT, 'drive', adapter_model='vLinker', port=port, stdout=out,
            clock=clock, receive_ms=0, commands=controls, max_reads=1), 1)
        self.assertEqual(port.writes.count(b'VTI\r'), 2)
        self.assertNotIn(b'VTMFCA\r', port.writes)
        self.assertTrue(port.closed)

    def test_expired_budget_does_not_start_monitor(self):
        result, rows, port = self.run_worker(receive_ms=1)
        self.assertEqual(result, 0)
        self.assertNotIn(b'VTMFCA\r', port.writes)
        self.assertTrue(any(r.get('receiveReason') == 'time-limit' for r in rows))

    def test_control_stop_and_fresh_batch_reconfigure_then_monitor(self):
        controls = queue.Queue()
        controls.put({'action': 'receive-start', 'receiveBatchId': 'fresh', 'receiveMilliseconds': 1000})
        result, rows, port = self.run_worker(receive_ms=0, commands=controls)
        self.assertEqual(result, 0, rows)
        self.assertEqual(port.writes.count(b'VTI\r'), 2)
        self.assertEqual(port.writes.count(b'VTMFCA\r'), 1)
        self.assertTrue(any(r.get('receiveBatchId') == 'fresh' and r['type'] == 'frames' for r in rows))

    def test_dense_fragmented_classical_frames_keep_ide_dlc_and_arrival_time(self):
        rows = []
        receiver = MemoryReceiver(rows.append, BT, 'drive', clock=lambda: 1234000000, frame_parser=parse_vlinker_frame)
        receiver.enabled = True
        receiver.feed(b'VTMFCA\r' + b'123\r' * 1024 + b'18 DA F1')
        receiver.feed(b' 01 AB\r18DAF101 CD\r')
        self.assertEqual([len(r['frames']) for r in rows], [512, 512, 2])
        self.assertEqual([(r['canId'], r['extended'], r['dataHex']) for r in rows[-1]['frames']],
            [(0x18DAF101, True, 'AB'), (0x18DAF101, True, 'CD')])
        self.assertTrue(all(f['timestampUs'] == 1234000 for r in rows for f in r['frames']))
        self.assertEqual(receiver.invalid, 0)
        for row in (b'800 00', b'20000000 00', b'20 00 00 00 00', b'105 8 00',
                    b'105 ' + b'00 '*9, b'105 0', b'18 DA F1', b'105 00 ERROR'):
            self.assertIsNone(parse_vlinker_frame(row), row)

    def test_external_commands_and_can_payloads_remain_outside_allowlist(self):
        monitor = VlinkerMonitor(None, MemoryReceiver(lambda x: None, BT, 'drive'), adapter_model='vLinker', device_id=BT)
        for command in ('0100', '22F190', 'ATCSM0', 'STCMM 0', 'VTP1 101', 'VTPO', 'VTWT_EE 00,01', 'VTDEL_CAN_WM 1'):
            with self.subTest(command=command), self.assertRaises(ValueError): monitor.command(command)


class TestVlinkerFsInternal(unittest.TestCase):
    def run_worker(self, chip='3422', *, device=None, version=None, options=None, **kwargs):
        clock, out = Clock(), io.StringIO()
        if device is None: device = USB if chip == '3322' else BT
        if version is None: version = '2.3.04' if chip == '3322' else '2.3.24'
        settings = dict(banner='vLinker FS v'+version, chip='MIC'+chip+' V2.0.94')
        settings.update(options or {})
        port = VlinkerPort(clock, **settings)
        status = run_internal_monitor(device, 'drive', adapter_model='vLinker', port=port,
            stdout=out, clock=clock, max_reads=3, **kwargs)
        return status, [json.loads(line) for line in out.getvalue().splitlines()], port

    def test_each_published_fs_firmware_uses_its_exact_chip_and_transport(self):
        for chip in ('3322', '3422'):
            for version in VLINKER_PROFILES[chip][2]:
                with self.subTest(chip=chip, version=version):
                    result, rows, port = self.run_worker(chip, version=version)
                    self.assertEqual(result, 0, rows)
                    identity = next(r for r in rows if r['type']=='handshake')['identity']
                    self.assertEqual(identity['product'], 'vLinker FS')
                    self.assertEqual(identity['VTVERS'], 'MIC'+chip+' V2.0.94')
                    self.assertEqual(identity['protocol'], '31')
                    self.assertEqual(identity['bitrate'], '500000')
                    self.assertEqual(sum(len(r.get('frames', [])) for r in rows), 3)
                    self.assertEqual(port.writes[3:6], [b'VTPC\r', b'VTPMQE FF\r', b'VTWMGP FF\r'])
                    self.assertEqual(port.writes[-1], b'VTPC\r')
                    self.assertEqual(port.writes.count(b'\r'), 1)
                    self.assertTrue(port.closed)
                    self.assertTrue(all(r['ecuRequestsSent']==0 and not r['physicalSilenceVerified'] for r in rows))

    def test_crossed_chip_transport_release_and_product_reject_before_setup(self):
        for chip, device, version, options in [
            ('3322', BT, '2.3.04', {}), ('3422', USB, '2.3.24', {}),
            ('3313', USB, '2.2.92', {'banner':'vLinker MC v2.2.92'}),
            ('3322', USB, '2.3.24', {}), ('3422', BT, '2.2.88', {}),
            ('3322', USB, '2.3.4', {}), ('3422', BT, '2.3.14', {}),
            ('3322', USB, '2.2.58', {}), ('3322', USB, '2.2.64', {}),
            ('3322', USB, '2.3.04', {'chip':'MIC3422 V2.0.94'}),
            ('3422', BT, '2.3.24', {'banner':'vLinker MS v2.3.24'}),
            ('3422', BT, '2.3.24', {'banner':'vLinker FS v2.3.24\rOK'}),
        ]:
            with self.subTest(chip=chip, device=device, version=version, options=options):
                result, rows, port = self.run_worker(chip, device=device, version=version, options=options)
                self.assertEqual(result, 1)
                self.assertTrue(any(r.get('error')=='vlinker-monitor-identity-mismatch' for r in rows))
                self.assertEqual(port.writes, [b'VTI\r', b'VTVERS\r'])
                self.assertTrue(port.closed)

    def test_rejected_queue_clear_or_any_setting_never_starts_monitoring(self):
        for chip in ('3322', '3422'):
            for command in VLINKER_FS_MONITOR_SETUP:
                with self.subTest(chip=chip, command=command):
                    result, rows, port = self.run_worker(chip, options={'reject':command})
                    self.assertEqual(result, 1)
                    self.assertNotIn(b'VTMFCA\r', port.writes)
                    self.assertTrue(any('adapter-command-rejected:' in r.get('error','') for r in rows))
                    self.assertTrue(port.closed)

    def test_mc_does_not_inherit_fs_periodic_commands(self):
        clock = Clock();port=VlinkerPort(clock)
        monitor=VlinkerMonitor(port,MemoryReceiver(lambda x:None,BT,'drive'),clock=clock,
            adapter_model='vLinker',device_id=BT)
        monitor.start(listen=False)
        for command in ('VTPMQE FF','VTWMGP FF'):
            with self.assertRaises(ValueError):monitor.command(command)
        self.assertEqual(port.writes.count(b'VTPMQE FF\r'),0)
        monitor.stop()

    def test_fs_rechecks_firmware_and_chip_when_new_batch_is_requested(self):
        clock,out,controls=Clock(),io.StringIO(),queue.Queue();port=VlinkerPort(clock,
            banner='vLinker FS v2.3.04',chip='MIC3322 V2.0.94')
        write=port.write
        def changed(data):
            result=write(data)
            if data==b'VTVERS\r':port.chip='MIC3422 V2.0.94'
            return result
        port.write=changed;controls.put({'action':'receive-start','receiveBatchId':'fresh','receiveMilliseconds':1000})
        result=run_internal_monitor(USB,'drive',adapter_model='vLinker',port=port,
            stdout=out,clock=clock,receive_ms=0,commands=controls,max_reads=1)
        self.assertEqual(result,1)
        self.assertEqual(port.writes.count(b'VTVERS\r'),2)
        self.assertNotIn(b'VTMFCA\r',port.writes)
        self.assertTrue(port.closed)

    def test_fs_preserves_deadline_and_cleanup_failures(self):
        for chip in ('3322','3422'):
            result,rows,port=self.run_worker(chip,receive_ms=1)
            self.assertEqual(result,0)
            self.assertNotIn(b'VTMFCA\r',port.writes)
            self.assertTrue(any(r.get('receiveReason')=='time-limit' for r in rows))
            for options in ({'stop_prompt':False},{'close_error':True}):
                result,rows,port=self.run_worker(chip,options=options)
                self.assertEqual(result,1)
                self.assertTrue(rows[-1]['restoration']['errors'])
                self.assertTrue(port.closed)

    def test_usb_baud_default_and_override_use_the_full_device_instance(self):
        from scripts.diagnostics.connection import open_selected_port,usb_device_id
        from scripts.diagnostics.tests.test_connection import TestUsbIdentity
        fixture=TestUsbIdentity();row=fixture.USB
        for baud in (None,38400,230400):
            serial=mock.Mock()
            port,com=open_selected_port(usb_device_id(row['pnp']),adapter_model='vLinker',
                serial_baud=baud,snapshot=fixture.snap([dict(row,name='vLinker FS')]),serial_module=serial)
            self.assertEqual(com,row['device'])
            self.assertEqual(serial.Serial.call_args.args,(row['device'],115200 if baud is None else baud))


class TestVlinkerFdBmInternal(unittest.TestCase):
    def run_worker(self, chip, *, version='2.2.92', device=BT, options=None, **kwargs):
        clock, out = Clock(), io.StringIO()
        product = {'3311': 'BM', '3312': 'FD'}[chip]
        settings = dict(banner=f'vLinker {product} v{version}', chip=f'MIC{chip} V2.0.94')
        settings.update(options or {})
        port = VlinkerPort(clock, **settings)
        status = run_internal_monitor(device, 'drive', adapter_model='vLinker', port=port,
            clock=clock, stdout=out, max_reads=3, **kwargs)
        return status, [json.loads(line) for line in out.getvalue().splitlines()], port

    def test_each_published_fd_bm_version_uses_only_its_bound_common_api(self):
        for chip in ('3311', '3312'):
            for version in VLINKER_PROFILES[chip][2]:
                with self.subTest(chip=chip, version=version):
                    status, rows, port = self.run_worker(chip, version=version)
                    self.assertEqual(status, 0, rows)
                    identity = next(r['identity'] for r in rows if r['type'] == 'handshake')
                    self.assertEqual(identity['product'], VLINKER_PROFILES[chip][0])
                    self.assertEqual((identity['protocol'], identity['bitrate']), ('31', '500000'))
                    self.assertEqual(sum(len(r.get('frames', [])) for r in rows), 3)
                    setup = [w.decode().strip() for w in port.writes[3:3 + len(VLINKER_MONITOR_SETUP)]]
                    self.assertEqual(setup, list(VLINKER_MONITOR_SETUP))
                    self.assertEqual(port.writes[3 + len(VLINKER_MONITOR_SETUP):6 + len(VLINKER_MONITOR_SETUP)],
                                     [b'STPR\r', b'VTPBRD\r', b'VTMFCA\r'])
                    self.assertNotIn(b'VTPMQE FF\r', port.writes)
                    self.assertNotIn(b'VTWMGP FF\r', port.writes)
                    self.assertEqual(port.writes[-1], b'VTPC\r')
                    self.assertTrue(port.closed)
                    self.assertTrue(all(r['ecuRequestsSent'] == 0 and not r['physicalSilenceVerified'] for r in rows))

    def test_crossed_chip_product_transport_and_unpublished_version_never_configure(self):
        for chip in ('3311', '3312'):
            for options, version, device in [
                ({'chip': 'MIC3313 V2.0.94'}, '2.2.92', BT),
                ({'chip': 'MIC' + ('3312' if chip == '3311' else '3311') + ' V2.0.94'}, '2.2.92', BT),
                ({'banner': 'vLinker MC v2.2.92'}, '2.2.92', BT),
                ({'banner': VLINKER_PROFILES[chip][0] + '+ v2.2.92'}, '2.2.92', BT),
                ({'banner': VLINKER_PROFILES[chip][0] + ' v2.2.92\rOK'}, '2.2.92', BT),
                ({}, '2.2.56', BT), ({}, '2.2.70', BT), ({}, '2.2.94', BT),
                ({}, '2.2.092', BT), ({}, '2.2.92', USB)]:
                with self.subTest(chip=chip, options=options, version=version, device=device):
                    status, rows, port = self.run_worker(chip, options=options, version=version, device=device)
                    self.assertEqual(status, 1)
                    self.assertTrue(any(r.get('error') == 'vlinker-monitor-identity-mismatch' for r in rows))
                    self.assertEqual(port.writes, [b'VTI\r', b'VTVERS\r'])
                    self.assertTrue(port.closed)

    def test_any_failed_setting_or_wrong_readback_prevents_fd_bm_monitoring(self):
        for chip in ('3311', '3312'):
            for options in [dict(reject=c) for c in VLINKER_MONITOR_SETUP] + [
                    dict(protocol='A31'), dict(protocol='33'), dict(protocol='31\rOK'),
                    dict(bitrate='250000'), dict(bitrate='500000\rOK')]:
                with self.subTest(chip=chip, options=options):
                    status, rows, port = self.run_worker(chip, options=options)
                    self.assertEqual(status, 1)
                    self.assertNotIn(b'VTMFCA\r', port.writes)
                    self.assertTrue(port.closed)

    def test_fd_bm_batch_rechecks_identity_before_listening(self):
        for chip in ('3311', '3312'):
            clock, out, commands = Clock(), io.StringIO(), queue.Queue()
            port = VlinkerPort(clock, banner=VLINKER_PROFILES[chip][0] + ' v2.2.92', chip=f'MIC{chip} V2.0.94')
            original = port.write
            def changed(data):
                result = original(data)
                if data == b'VTVERS\r':
                    port.chip = 'MIC3313 V2.0.94'
                return result
            port.write = changed
            commands.put(dict(action='receive-start', receiveBatchId='fresh', receiveMilliseconds=1000))
            status = run_internal_monitor(BT, 'drive', adapter_model='vLinker', port=port,
                clock=clock, stdout=out, receive_ms=0, commands=commands, max_reads=1)
            self.assertEqual(status, 1)
            self.assertEqual(port.writes.count(b'VTVERS\r'), 2)
            self.assertNotIn(b'VTMFCA\r', port.writes)
            self.assertTrue(port.closed)

    def test_fd_bm_deadline_and_unconfirmed_release_are_retained(self):
        for chip in ('3311', '3312'):
            status, rows, port = self.run_worker(chip, receive_ms=1)
            self.assertEqual(status, 0)
            self.assertNotIn(b'VTMFCA\r', port.writes)
            self.assertTrue(any(r.get('receiveReason') == 'time-limit' for r in rows))
            for options in ({'stop_prompt': False}, {'reject': 'VTPC'}, {'close_error': True}):
                status, rows, port = self.run_worker(chip, options=options)
                self.assertEqual(status, 1)
                self.assertTrue(rows[-1]['restoration']['errors'])
                self.assertTrue(port.closed)


class TestVlinkerMsInternal(unittest.TestCase):
    def run_worker(self, *, version='2.3.24', device=BT, options=None, **kwargs):
        clock, out = Clock(), io.StringIO()
        settings = dict(banner=f'vLinker MS v{version}', chip='MIC3425 V2.0.94')
        settings.update(options or {})
        port = VlinkerPort(clock, **settings)
        status = run_internal_monitor(device, 'drive', adapter_model='vLinker', port=port,
            clock=clock, stdout=out, max_reads=3, **kwargs)
        return status, [json.loads(line) for line in out.getvalue().splitlines()], port

    def test_each_published_ms_version_clears_both_pools_before_monitoring(self):
        for version in VLINKER_PROFILES['3425'][2]:
            with self.subTest(version=version):
                status, rows, port = self.run_worker(version=version)
                self.assertEqual(status, 0, rows)
                identity = next(r['identity'] for r in rows if r['type'] == 'handshake')
                self.assertEqual(identity['product'], 'vLinker MS')
                self.assertEqual(identity['VTVERS'], 'MIC3425 V2.0.94')
                self.assertEqual((identity['protocol'], identity['bitrate']), ('31', '500000'))
                self.assertEqual(port.writes[3:6], [b'VTPC\r', b'VTPMQE FF\r', b'VTWMGP FF\r'])
                self.assertEqual([w.decode().strip() for w in port.writes[3:3 + len(VLINKER_FS_MONITOR_SETUP)]],
                                 list(VLINKER_FS_MONITOR_SETUP))
                self.assertLess(port.writes.index(b'ATCSM1\r'), port.writes.index(b'VTMFCA\r'))
                self.assertEqual(sum(len(r.get('frames', [])) for r in rows), 3)
                self.assertEqual(port.writes[-1], b'VTPC\r')
                self.assertTrue(port.closed)
                self.assertTrue(all(r['ecuRequestsSent'] == 0 and not r['physicalSilenceVerified'] for r in rows))

    def test_ms_product_chip_transport_and_version_must_all_match(self):
        for options, version, device in [
            ({'chip': 'MIC3422 V2.0.94'}, '2.3.24', BT),
            ({'chip': 'MIC3313 V2.0.94'}, '2.3.24', BT),
            ({'banner': 'vLinker FS v2.3.24'}, '2.3.24', BT),
            ({'banner': 'vLinker MS v2.3.24\rOK'}, '2.3.24', BT),
            ({'chip': 'MIC3425 V2.0.94\rOK'}, '2.3.24', BT),
            ({}, '2.3.06', BT), ({}, '2.3.14', BT), ({}, '2.3.26', BT),
            ({}, '2.3.024', BT), ({}, '2.3.24', USB)]:
            with self.subTest(options=options, version=version, device=device):
                status, rows, port = self.run_worker(options=options, version=version, device=device)
                self.assertEqual(status, 1)
                self.assertTrue(any(r.get('error') == 'vlinker-monitor-identity-mismatch' for r in rows))
                self.assertEqual(port.writes, [b'VTI\r', b'VTVERS\r'])
                self.assertTrue(port.closed)

    def test_any_ms_setting_or_readback_failure_prevents_monitoring(self):
        for options in [dict(reject=c) for c in VLINKER_FS_MONITOR_SETUP] + [
                dict(protocol='33'), dict(protocol='31\rOK'), dict(bitrate='250000')]:
            with self.subTest(options=options):
                status, rows, port = self.run_worker(options=options)
                self.assertEqual(status, 1)
                self.assertNotIn(b'VTMFCA\r', port.writes)
                self.assertTrue(port.closed)

    def test_ms_batch_rechecks_the_current_chip_before_listening(self):
        clock, out, commands = Clock(), io.StringIO(), queue.Queue()
        port = VlinkerPort(clock, banner='vLinker MS v2.3.24', chip='MIC3425 V2.0.94')
        original = port.write
        def changed(data):
            result = original(data)
            if data == b'VTVERS\r':
                port.chip = 'MIC3422 V2.0.94'
            return result
        port.write = changed
        commands.put(dict(action='receive-start', receiveBatchId='fresh', receiveMilliseconds=1000))
        status = run_internal_monitor(BT, 'drive', adapter_model='vLinker', port=port,
            clock=clock, stdout=out, receive_ms=0, commands=commands, max_reads=1)
        self.assertEqual(status, 1)
        self.assertEqual(port.writes.count(b'VTVERS\r'), 2)
        self.assertNotIn(b'VTMFCA\r', port.writes)
        self.assertTrue(port.closed)

    def test_ms_retains_deadline_and_release_failures(self):
        status, rows, port = self.run_worker(receive_ms=1)
        self.assertEqual(status, 0)
        self.assertNotIn(b'VTMFCA\r', port.writes)
        self.assertTrue(any(r.get('receiveReason') == 'time-limit' for r in rows))
        for options in ({'stop_prompt': False}, {'reject': 'VTPC'}, {'close_error': True}):
            status, rows, port = self.run_worker(options=options)
            self.assertEqual(status, 1)
            self.assertTrue(rows[-1]['restoration']['errors'])
            self.assertTrue(port.closed)
