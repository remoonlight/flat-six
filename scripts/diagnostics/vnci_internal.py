"""VNCI drive-CAN receive client for the pinned native adapter profile.

Pinned MDF_VW.xml CP_ListenOnly (BUSTYPE, UNUM32, 0..1) and the local
ISO22900.II RAW trace reference define this adapter-local configuration.
The API readback and zero-send COP do not prove physical no-ACK/no-transmit.
No ECU request, explicit STARTCOMM, write or caller-selected CAN routing is exposed.
The driver internally maps continuous receive to STARTCOMM for monitor protocol 200;
this is adapter monitoring, not an application request to enter an ECU session.
"""
from __future__ import annotations

import ctypes as c
import math
from copy import deepcopy
import time

from .elm import ElmError
from .vnci import (NativeDpu, DpuClient, U32, PTR, UNDEF, ID_UNDEF, Pin, Resource,
                   Flag, Control, ExpectedResponse,
                   UINT_PARAMETER_CLASSES, _serialized_native, _result_indication)


def _set_listen_only(native, value):
    """Pinned VNCI physical parameter, with a new item for independent readback."""
    if type(value) is not int or value not in (0, 1):
        raise ElmError('d-pdu:listen-only-value-invalid')
    native.set_param('CP_ListenOnly', value)


class PassiveNative(NativeDpu):
    """Fixed RAW/monitor link and receive-only primitive; no send entry point."""

    @_serialized_native
    def create_receive_link(self):
        if self.link is not None or getattr(self, '_link_transition_errors', None):
            raise ElmError('d-pdu:internal-link-not-released')
        self._internal_configured = False
        pins = (Pin * 2)(Pin(6, self.object_id(0x8025, 'HI')),
                         Pin(14, self.object_id(0x8025, 'LOW')))
        resource = Resource(self.object_id(0x8022, 'ISO_11898_2_DWCAN'),
                            self.object_id(0x8021, 'ISO_11898_RAW'), 2, pins)
        # Softing monitor flag is vendor-specific; this exact driver is pinned.
        flags = (c.c_uint8 * 4)(0x80, 0, 0, 1)
        link = U32(UNDEF)
        self.call('PDUCreateComLogicalLink', self.module, c.byref(resource), ID_UNDEF,
                  None, c.byref(link), c.byref(Flag(4, flags)))
        if link.value in (UNDEF, ID_UNDEF):
            raise ElmError('d-pdu:logical-link-handle-missing')
        self.link, self._link_protocol = link.value, 'ISO_11898_RAW'
        settings = {'CP_Baudrate': 500000, 'CP_RepeatReqCountApp': 0,
                    'CP_P2Max': 8000000, 'CP_CyclicRespTimeout': 0,
                    'CP_Loopback': 0, 'CP_TransmitIndEnable': 0,
                    'CP_RawCanSequenceHandling': 0}
        _set_listen_only(self, 1)
        for name, value in settings.items():
            self.set_param(name, value)
        # CMonitorLogicalLink's Get/SetUniqueRespIdTable are no-op methods in
        # this driver (0x18000a9a0). Do not program a diagnostic response table
        # or treat its successful setter as applied monitor filtering.
        # Later local parameter setters must not silently undo listen-only.
        self._verify_param_value('CP_ListenOnly', self.object_id(0x8024, 'CP_ListenOnly'), 5, 1)
        for name, value in settings.items():
            self._verify_param_value(name, self.object_id(0x8024, name),
                                     UINT_PARAMETER_CLASSES[name], value)
        self.call('PDUConnect', self.module, self.link)
        self.online, self._internal_configured = True, True

    @_serialized_native
    def start_receive(self):
        if (not getattr(self, '_internal_configured', False) or not self.online
                or self.link in (None, UNDEF, ID_UNDEF)
                or getattr(self, '_link_transition_errors', None)):
            raise ElmError('d-pdu:internal-link-not-configured')
        flags = (c.c_uint8 * 4)()
        expected = ExpectedResponse(0, 1, 0, None, None, 0, None)
        control = Control(0, 0, -1, 0, Flag(4, flags), 1, c.cast(c.pointer(expected), PTR))
        self._cop_tag = getattr(self, '_cop_tag', 0) + 1
        if self._cop_tag > 0xFFFFFFFF:
            raise ElmError('d-pdu:primitive-tag-exhausted')
        cop = U32(UNDEF)
        self.call('PDUStartComPrimitive', self.module, self.link, 0x8004, 0, None,
                  c.byref(control), PTR(self._cop_tag), c.byref(cop))
        if cop.value in (UNDEF, ID_UNDEF):
            raise ElmError('d-pdu:primitive-handle-missing')
        return cop.value, self._cop_tag

    def _reject_send(self, *_args, **_kwargs):
        raise ElmError('d-pdu:internal-receive-only')

    start = create_link = create_mode30_link = create_mode50_link = start_mode50_primitive = _reject_send


def decode_raw_frame(event, timestamp_ns):
    """Classic CAN RAW result: big-endian ID and explicit RxFlag ID width."""
    # Monitor links have no diagnostic response table. These two U32 fields
    # are retained as opaque ABI metadata, not used to claim ECU/filter identity.
    # The caller first binds the actual COP and monotonically increasing tag.
    body, flags = event.get('payload'), event.get('flags')
    if (event.get('type') != 0x1300 or type(body) is not bytes or not 4 <= len(body) <= 12
            or flags not in (b'\0\0\0\0', b'\0\0\1\0')
            or any(type(event.get(key)) is not int or not 0 <= event[key] <= UNDEF
                   for key in ('unique_id', 'acceptance_id'))
            or event.get('extra_header') not in (None, b'')
            or event.get('extra_footer') not in (None, b'')):
        raise ElmError('d-pdu:internal-raw-result-invalid')
    identifier = int.from_bytes(body[:4], 'big')
    extended = flags[2] == 1
    if identifier > (0x1FFFFFFF if extended else 0x7FF):
        raise ElmError('d-pdu:internal-can-id-invalid')
    if type(timestamp_ns) is not int or timestamp_ns < 1000:
        raise ElmError('d-pdu:internal-host-time-invalid')
    return {'canId': identifier, 'extended': extended, 'dataHex': body[4:].hex().upper(),
            'timestampUs': timestamp_ns // 1000, 'timestampSource': 'host-chunk-arrival'}


class PassiveClient(DpuClient):
    """One matched adapter, one owned COP, explicit terminal and link release."""

    @staticmethod
    def _new_native():
        return PassiveNative()

    def __init__(self, *args, wall_clock_ns=time.time_ns, **kwargs):
        super().__init__(*args, **kwargs)
        self._receive = None
        self._receive_deadline = None
        self._last_receive_tag = 0
        self._wall_clock_ns = wall_clock_ns

    def request(self, *_args, **_kwargs):
        raise ElmError('d-pdu:internal-receive-only')

    def begin_receive(self, deadline):
        if (type(deadline) not in (int, float) or not math.isfinite(deadline)
                or not 0 < deadline - self._clock() <= 600):
            raise ElmError('d-pdu:internal-duration-invalid')
        if not self._lock.acquire(blocking=False):
            raise ElmError('d-pdu:request-in-flight')
        try:
            self._guard(deadline)
            if self.identity is None or self._receive is not None:
                raise ElmError('d-pdu:internal-identity-or-state-invalid')
            self.native.create_receive_link()
            if self._clock() >= deadline:
                self._stop_owned()
                return False
            self._guard(deadline)
            for _ in range(32):
                event = self.native.event()
                if event is None:
                    break
                if (event.get('type'), event.get('cop'), event.get('tag', 0), event.get('value')) not in (
                        (0x1301, UNDEF, 0, 0x8050), (0x1301, UNDEF, 0, 0x8051)):
                    raise ElmError('d-pdu:internal-setup-event-invalid')
            else:
                raise ElmError('d-pdu:internal-setup-event-cap')
            if self._clock() >= deadline:
                self._stop_owned()
                return False
            self._guard(deadline)
            try:
                cop, tag = self.native.start_receive()
                if (type(cop) is not int or not 0 <= cop < ID_UNDEF or type(tag) is not int
                        or not self._last_receive_tag < tag <= 0xFFFFFFFF):
                    raise ElmError('d-pdu:primitive-handle-missing')
            except Exception:
                self._cleanup_errors.append('d-pdu:primitive-start-outcome-unknown')
                raise
            self._receive, self._last_receive_tag = (cop, tag), tag
            self._receive_deadline = deadline
            if self._clock() >= deadline:
                self._stop_owned()
                return False
            self._guard(deadline)
            return True
        except Exception:
            self._poisoned = True
            raise
        finally:
            self._lock.release()

    @staticmethod
    def _link_state(event):
        if (isinstance(event, dict) and type(event.get('type')) is int
                and type(event.get('cop')) is int and type(event.get('tag')) is int
                and type(event.get('value')) is int and event['type'] == 0x1301
                and event['cop'] == UNDEF and event['tag'] == 0
                and event['value'] in (0x8050, 0x8051, 0x8052)):
            return event['value']
        return None

    def _owned_event(self, event):
        if (not isinstance(event, dict) or self._receive is None
                or type(event.get('cop')) is not int or type(event.get('tag')) is not int
                or type(event.get('type')) is not int
                or (event.get('cop'), event.get('tag')) != self._receive):
            raise ElmError('d-pdu:internal-foreign-primitive')
        if event.get('type') == 0x1301 and event.get('value') in (0x8012, 0x8013):
            self._receive = None
            self._receive_deadline = None
            return True
        return False

    def read_frames(self, deadline, limit=512):
        if type(deadline) not in (int, float) or not math.isfinite(deadline):
            raise ElmError('d-pdu:internal-duration-invalid')
        if type(limit) is not int or not 1 <= limit <= 512:
            raise ElmError('d-pdu:internal-read-limit-invalid')
        if not self._lock.acquire(blocking=False):
            raise ElmError('d-pdu:request-in-flight')
        frames = []
        try:
            if self._receive_deadline is not None:
                deadline = min(deadline, self._receive_deadline)
            if self._closed or self._poisoned:
                raise ElmError('client-poisoned')
            if self._receive is None:
                raise ElmError('d-pdu:internal-not-receiving')
            for _ in range(limit):
                if self._closed or self._poisoned:
                    raise ElmError('client-poisoned')
                if self._clock() >= deadline:
                    break
                if self.cancel_event is not None and self.cancel_event.is_set():
                    break
                event = self.native.event()
                if event is None:
                    break
                stamp = self._wall_clock_ns()
                link_state = self._link_state(event)
                if link_state == 0x8050:
                    raise ElmError('port-io:d-pdu:internal-link-offline')
                if link_state is not None:
                    continue
                if self._owned_event(event):
                    raise ElmError('d-pdu:internal-listener-ended')
                if self._closed or self._poisoned:
                    raise ElmError('client-poisoned')
                if self._clock() >= deadline:
                    break  # Never publish a frame received after this batch's deadline.
                if event['type'] == 0x1300:
                    if (type(event.get('payload')) is bytes and type(event.get('flags')) is bytes
                            and _result_indication(event['payload'], event['flags']) is not None):
                        continue  # Owned API progress is not a physical CAN frame.
                    frames.append(decode_raw_frame(event, stamp))
                elif event['type'] != 0x1301 or event.get('value') not in (0x8010, 0x8011):
                    raise ElmError('d-pdu:internal-event-invalid')
            return frames
        except Exception:
            self._poisoned = True
            raise
        finally:
            self._lock.release()

    def _stop_owned(self):
        if self._receive is not None:
            try:
                self.native.cancel(self._receive[0])
                deadline = self._clock() + 1
                for _ in range(4096):
                    if self._clock() >= deadline:
                        raise ElmError('d-pdu:primitive-terminal-timeout')
                    event = self.native.event()
                    if event is None:
                        self._sleep(.01)
                        continue
                    if self._link_state(event) is not None:
                        continue
                    if self._owned_event(event):
                        break
                    # Cleanup consumes, but never publishes, pending CAN data.
                    if event['type'] == 0x1300:
                        continue
                    if event['type'] != 0x1301 or event.get('value') not in (0x8010, 0x8011):
                        raise ElmError('d-pdu:cleanup-unexpected-event')
                else:
                    raise ElmError('d-pdu:cleanup-event-cap')
            except Exception as error:
                self._cleanup_errors.append(str(error))
        if self._receive is not None:
            raise ElmError('d-pdu:internal-terminal-unproven')
        report = self.native.release_link()
        if (not isinstance(report, dict) or not isinstance(report.get('errors'), list)
                or any(not isinstance(error, str) for error in report['errors'])
                or report.get('moduleRetained') is not True):
            raise ElmError('d-pdu:link-release-report-invalid')
        if report['errors']:
            self._cleanup_errors.extend(report['errors'])
            raise ElmError('d-pdu:link-transition-failed')

    def stop_receive(self):
        if not self._lock.acquire(blocking=False):
            raise ElmError('d-pdu:request-in-flight')
        try:
            if self._closed or self._poisoned or self._cleanup_errors:
                raise ElmError('client-poisoned')
            self._stop_owned()
        except Exception:
            self._poisoned = True
            raise
        finally:
            self._lock.release()

    def close_restore(self):
        if not self._lock.acquire(blocking=False):
            self._poisoned = True
            self._cleanup_errors.append('d-pdu:close-during-request')
            return {'errors': list(self._cleanup_errors), 'ecuRestorationProven': False}
        try:
            if self._close_report is not None:
                return deepcopy(self._close_report)
            self._closed = True
            if self._receive is not None:
                try:
                    self._stop_owned()
                except Exception as error:
                    self._cleanup_errors.append(str(error))
        finally:
            self._lock.release()
        return super().close_restore()


def run_internal_monitor(device_id, network, *, stdout, stdin=None, stop_event=None,
                         clock=time.monotonic, max_reads=None, receive_ms=600000,
                         batch_id='standalone', commands=None, wait_fn=None,
                         client_factory=PassiveClient):
    """Bounded native receive worker; head/vehicle ownership stays with main."""
    import json
    import os
    import queue
    import re
    import threading
    from collections import deque
    from .internal_stream import _receive_control
    from .vnci import DEVICE_RE, NativeInitializationError, _display_voltage

    flags = {'deviceId': device_id, 'canNetwork': network, 'simulation': False,
             'liveVerified': False, 'writePayload': None, 'physicalSilenceVerified': False,
             'ecuRequestsSent': 0, 'silentMonitoringRequested': True, 'serialOpens': 0}

    def emit(doc):
        stdout.write(json.dumps({**flags, **doc}, ensure_ascii=False) + '\n')
        stdout.flush()

    if any(os.environ.get(k) == '1' for k in ('PORSCHE981_SESSION_DENY_LIVE', 'PORSCHE981_HEADLESS')):
        emit({'type': 'error', 'ok': False, 'error': 'live-probe-disabled'})
        return 2
    if not isinstance(device_id, str) or not DEVICE_RE.fullmatch(device_id) or network != 'drive':
        emit({'type': 'error', 'ok': False, 'error': 'internal-profile-not-qualified'})
        return 2
    if (type(receive_ms) is not int or not 0 <= receive_ms <= 600000
            or not isinstance(batch_id, str) or not re.fullmatch(r'[a-zA-Z0-9-]{1,80}', batch_id)):
        emit({'type': 'error', 'ok': False, 'error': 'internal-duration-or-batch-invalid'})
        return 2
    stop = stop_event or threading.Event()
    controls = commands if commands is not None else queue.Queue(maxsize=8)
    control_errors = []
    if stdin is not None and stop_event is None:
        def watch():
            try:
                while not stop.is_set():
                    line = stdin.readline(4097)
                    if not line:
                        stop.set()
                        break
                    if len(line) > 4096:
                        raise ValueError('internal-control-limit')
                    command = _receive_control(json.loads(line))
                    if command['action'] == 'stop':
                        stop.set()
                        break
                    controls.put_nowait(command)
            except Exception as error:
                control_errors.append(str(error) or 'internal-control-queue-limit')
                stop.set()
        threading.Thread(target=watch, daemon=True).start()
    client, initialization_cleanup = None, None
    receiving, reason, current_batch = False, None, batch_id
    count, reads = 0, 0
    deadline = clock() + receive_ms / 1000
    seen_batches = deque([batch_id], maxlen=32)
    wait = wait_fn or stop.wait
    adapter = {}
    status = 0

    def state(kind='reading'):
        emit({'type': kind, 'ok': True, 'commOk': True, 'at': time.time_ns() // 1_000_000,
              'volts': adapter.get('volts'), 'voltageSource': 'd-pdu-vbatt',
              'adapterInfo': adapter.get('adapterInfo') if kind == 'handshake' else None,
              'identityOnce': kind == 'handshake', 'frameCount': count, 'invalidLines': 0,
              'receiveBatchId': current_batch, 'receiveState': 'receiving' if receiving else 'standby',
              'receiveReason': reason})

    def standby(why):
        nonlocal receiving, reason
        if receiving:
            client.stop_receive()
        receiving, reason = False, why
        state()

    def begin(identifier, milliseconds, *, original_deadline=None):
        nonlocal current_batch, deadline, receiving, reason
        if receiving:
            raise ElmError('internal-receive-busy')
        current_batch = identifier
        if identifier not in seen_batches:
            seen_batches.append(identifier)
        deadline = original_deadline if original_deadline is not None else clock() + milliseconds / 1000
        reason = None
        if clock() < deadline:
            started = client.begin_receive(deadline)
            if type(started) is not bool:
                raise ElmError('d-pdu:internal-start-state-invalid')
            receiving = started
        if not receiving:
            reason = 'time-limit'

    try:
        if stop.is_set():
            if control_errors:
                raise ElmError(control_errors[0])
            return 0  # No client/native context was constructed.
        client = client_factory(device_id, cancel_event=stop, clock=clock)
        adapter = client.validate_adapter()
        if not stop.is_set():
            if receive_ms:
                begin(batch_id, receive_ms, original_deadline=deadline)
            state('handshake')
        heartbeat = clock() + 1
        while not stop.is_set() and (max_reads is None or reads < max_reads):
            while not controls.empty():
                command = _receive_control(controls.get_nowait())
                if command['action'] == 'stop':
                    stop.set()
                    break
                if command['action'] == 'receive-stop':
                    if command['receiveBatchId'] == current_batch and receiving:
                        standby(command.get('reason', 'time-limit'))
                elif command['receiveBatchId'] not in seen_batches:
                    begin(command['receiveBatchId'], command['receiveMilliseconds'])
                    state()
            if stop.is_set():
                break
            reads += 1
            if receiving and clock() >= deadline:
                standby('time-limit')
            if receiving:
                frames = client.read_frames(deadline)
                if stop.is_set():
                    break
                if clock() >= deadline:
                    standby('time-limit')
                elif frames:
                    count += len(frames)
                    emit({'type': 'frames', 'ok': True, 'receiveBatchId': current_batch,
                          'frames': frames, 'frameCount': count, 'invalidLines': 0})
                else:
                    wait(.01)
            else:
                wait(.05)
            if clock() >= heartbeat:
                # An adapter-local voltage request, never a vehicle CAN query.
                adapter['volts'] = _display_voltage(client.native.voltage())
                if receiving and clock() >= deadline:
                    standby('time-limit')
                else:
                    state()
                heartbeat = clock() + 1
        if control_errors:
            raise ElmError(control_errors[0])
    except Exception as error:
        if isinstance(error, NativeInitializationError) and error.adapter_brand == 'vnci':
            initialization_cleanup = error.initialization_cleanup
        detail = 'port-io:' + str(error) if isinstance(error, (OSError, ConnectionError)) else str(error)
        emit({'type': 'error', 'ok': False, 'error': detail})
        status = 1
    finally:
        if client is not None or initialization_cleanup is not None:
            report = client.close_restore() if client is not None else initialization_cleanup
            if report['errors']:
                status = 1
                emit({'type': 'error', 'ok': False, 'error': 'vnci-cleanup-failed', 'restoration': report})
            else:
                emit({'type': 'stopped', 'ok': True, 'restoration': report, 'frameCount': count,
                      'receiveBatchId': current_batch})
    return status
