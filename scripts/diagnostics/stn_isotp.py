"""Private OBDLink ISO15765 full-PDU transport; no device opening or registration.

OBDLink FRPM F sections 7.2, 8.4, 8.6, 8.8 and 13.1 define STPX length/data
mode, raw ATH1 replies, normal addressing and custom FC pairs. Firmware and
vehicle behaviour remain unverified. This component is not a coding recipe,
backup gate, flash client, or permission to send a vehicle write.
https://www.scantool.net/scantool/downloads/98/obdlink-frpm.pdf
"""
from contextlib import contextmanager
from copy import deepcopy
import math
import re
import threading

from .capture_clock import capture_timestamp
from .elm import ElmClient, ElmError, _setting_ok, parse_ath1_response, parse_can_line


# Product bindings already used by the project's passive receiver. Capacities
# are FRPM F's 2k/4k message buffers, additionally bounded by classic ISO-TP.
_PRODUCTS = {
    '1150': ('OBDLink MX', 'bt:', 2048, 1),
    '1151': ('OBDLink MX', 'bt:', 2048, 2),
    '1155': ('OBDLink LX', 'bt:', 2048, None),
    '1130': ('OBDLink SX', 'usb:', 2048, None),
    '2255': ('OBDLink MX+', 'bt:', 4095, None),
    '2256': ('OBDLink MX+', 'bt:', 4095, None),
    '2230': ('OBDLink EX', 'usb:', 4095, None),
    '2231': ('OBDLink EX', 'usb:', 4095, None),
    '2232': ('OBDLink EX', 'usb:', 4095, None),
}


def _request(value):
    if (type(value) is not str or re.fullmatch(r'(?:[0-9A-Fa-f]{2}){2,4095}', value) is None):
        raise ElmError('stn-request-invalid')
    raw = bytes.fromhex(value)
    if raw[0] not in (0x10, 0x22, 0x27, 0x2e) or raw[0] in (0x22, 0x2e) and len(raw) < 3:
        raise ElmError('stn-service-unqualified')
    return value.upper()


class StnIsoTpClient:
    """Own one supplied port and an immutable exact request allowlist.

    The owner supplies source-qualified requests and a fresh identity/backup
    guard; this transport cannot establish their authority. No public factory,
    CLI or desktop call path creates this client. No automatic repeat exists.
    """
    def __init__(self, port, *, model, device_id, allowed_requests, guard,
                 clock=None, sleeper=None, cancel_event=None):
        if (model not in {p[0] for p in _PRODUCTS.values()}
                or type(device_id) is not str or not callable(guard)
                or type(allowed_requests) not in (set, frozenset, tuple, list)
                or not allowed_requests):
            raise ElmError('stn-owner-unqualified')
        self._allowed = frozenset(_request(r) for r in allowed_requests)
        self._model, self._device_id, self._guard = model, device_id, guard
        self._elm = ElmClient(port, clock=clock, sleeper=sleeper, cancel_event=cancel_event)
        self._lock = threading.Lock()
        self._sequence_lock = threading.Lock()
        self._route = self._identity = None
        self._capacity = 0

    @contextmanager
    def _sequence(self):
        if not self._sequence_lock.acquire(blocking=False):
            raise ElmError('stn-io-in-flight')
        try:
            yield
        finally:
            self._sequence_lock.release()

    @contextmanager
    def _owned(self):
        if not self._lock.acquire(blocking=False):
            raise ElmError('stn-io-in-flight')
        try:
            self._elm._enter_io()
            try:
                yield
            finally:
                self._elm._io_lock.release()
        finally:
            self._lock.release()

    def _check(self, deadline):
        if type(deadline) not in (int, float) or not math.isfinite(deadline):
            raise ElmError('stn-deadline-invalid')
        self._elm._raise_if_blocked(deadline)
        self._guard()
        self._elm._raise_if_blocked(deadline)

    def _idle(self, deadline):
        self._check(deadline)
        if self._read_byte(deadline):
            raise ElmError('stn-desynchronized-rx')
        self._check(deadline)

    def _read_byte(self, deadline):
        self._check(deadline)
        port = self._elm.port
        name = 'timeout' if hasattr(port, 'timeout') else 'read_timeout' if hasattr(port, 'read_timeout') else None
        if name is None:
            raise ElmError('stn-bounded-read-port-required')
        old = getattr(port, name)
        remaining = min(.01, deadline-self._elm._now())
        try:
            setattr(port, name, min(old, remaining) if type(old) in (float, int) and old >= 0 else remaining)
            self._check(deadline)
            chunk = port.read(1)
        finally:
            setattr(port, name, old)
        self._check(deadline)
        if type(chunk) is not bytes or len(chunk) > 1:
            raise ElmError('stn-byte-port-invalid')
        if chunk:
            self._elm.raw_log.append(dict(dir='rx', hex=chunk.hex().upper(), **capture_timestamp()))
        return chunk

    def _prompt(self, deadline):
        data = bytearray()
        while True:
            chunk = self._read_byte(deadline)
            if not chunk:
                self._elm._sleeper(min(.01, max(0, deadline-self._elm._now())))
                continue
            data.extend(chunk)
            if len(data) > 65536:
                raise ElmError('stn-response-limit')
            if chunk == b'>':
                return data.decode('ascii', errors='strict')

    def _command(self, command, deadline, *, require_ok=False):
        self._check(deadline)
        payload = (command+'\r').encode('ascii')
        self._elm.raw_log.append(dict(dir='tx', hex=payload.hex().upper(), cmd=command))
        self._elm._write_all(payload, deadline)
        reply = self._prompt(deadline)
        if require_ok and not _setting_ok(reply, command):
            raise ElmError('stn-setting-rejected:' + command)
        return reply

    def _query(self, command, deadline):
        self._idle(deadline)
        text = self._command(command, deadline)
        self._check(deadline)
        body = text[:-1] if text.endswith('>') else text
        lines = [s.strip() for s in body.replace('\r', '\n').split('\n') if s.strip()]
        if lines and lines[0].upper() == command:
            lines.pop(0)
        if len(lines) != 1:
            raise ElmError('stn-query-reply-invalid:' + command)
        return lines[0]

    def _identify(self, deadline):
        sti, stdi = self._query('STI', deadline), self._query('STDI', deadline)
        fw = re.fullmatch(r'STN([0-9]{4}) v[0-9]+\.[0-9]+\.[0-9]+', sti, re.I)
        product = _PRODUCTS.get(fw[1]) if fw else None
        revision = (re.fullmatch(re.escape(product[0]) + r' r([0-9]+)\.[0-9]+(?:\.[0-9]+)?', stdi, re.I)
                    if product else None)
        if (not product or not revision or product[0] != self._model
                or not self._device_id.startswith(product[1])
                or product[3] is not None and int(revision[1]) != product[3]):
            raise ElmError('stn-identity-mismatch')
        return (sti, stdi), product[2]

    def configure_pair(self, tx_id, rx_id, deadline):
        if (type(tx_id) is not int or type(rx_id) is not int
                or not 0 < tx_id <= 0x7ff or not 0 < rx_id <= 0x7ff
                or tx_id == rx_id or tx_id == 0x7df):
            raise ElmError('stn-physical-route-required')
        with self._sequence(), self._owned():
            self._check(deadline)
            self._route = None
            try:
                identity, capacity = self._identify(deadline)
                for command in (
                    'STPC', 'ATE0', 'ATL0', 'ATH1', 'ATS1', 'ATD0', 'ATM0',
                    'STP 33', 'STCAF 0', 'ATCAF1', 'ATCFC1', 'STCSEGR 0',
                    'STCSEGT 0', 'STCSTM 0', 'ATAL', 'ATR1', 'ATAT0',
                    'STCFCPC', f'STCFCPA {tx_id:03X},{rx_id:03X}',
                    f'ATSH {tx_id:03X}', f'ATCRA {rx_id:03X}',
                ):
                    self._idle(deadline)
                    self._command(command, deadline, require_ok=True)
                    self._check(deadline)
                if self._query('STPR', deadline) != '33' or self._query('STPBRR', deadline) != '500000':
                    raise ElmError('stn-protocol-mismatch')
                if self._identify(deadline)[0] != identity:
                    raise ElmError('stn-identity-changed')
                self._identity, self._capacity, self._route = identity, capacity, (tx_id, rx_id)
            except BaseException:
                self._elm._poison('stn-configuration-failed')
                raise

    def request(self, request_hex, deadline):
        request = _request(request_hex)
        if request not in self._allowed:
            raise ElmError('stn-request-not-allowed')
        with self._sequence():
            return self._exchange(request, deadline)

    def _select_owned_pair(self, tx_id, rx_id, deadline):
        """Change the physical filter while the private session owns the sequence.

        No ECU session command, security retry or public request permission is
        added. The caller retains sequence ownership across both ECU routes.
        """
        if (type(tx_id) is not int or type(rx_id) is not int
                or not 0 < tx_id <= 0x7ff or not 0 < rx_id <= 0x7ff
                or tx_id == rx_id or tx_id == 0x7df):
            raise ElmError('stn-physical-route-required')
        with self._owned():
            self._check(deadline)
            if self._route is None or self._identity is None:
                raise ElmError('stn-not-configured')
            try:
                for command in ('STCFCPC', f'STCFCPA {tx_id:03X},{rx_id:03X}',
                                f'ATSH {tx_id:03X}', f'ATCRA {rx_id:03X}'):
                    self._idle(deadline)
                    self._command(command, deadline, require_ok=True)
                self._route = (tx_id, rx_id)
            except BaseException:
                self._route = None
                self._elm._poison('stn-route-change-failed')
                raise

    def _exchange(self, request, deadline):
        """One counted request; only the fixed allowlist or private access calls it."""
        with self._owned():
            self._check(deadline)
            if self._route is None:
                raise ElmError('stn-not-configured')
            if len(request) // 2 > self._capacity:
                raise ElmError('stn-message-capacity')
            try:
                if self._identify(deadline)[0] != self._identity:
                    raise ElmError('stn-identity-changed')
                if self._query('STPR', deadline) != '33' or self._query('STPBRR', deadline) != '500000':
                    raise ElmError('stn-protocol-changed')
                self._idle(deadline)
                # Length mode avoids the UART command-buffer limit. No response
                # count is set: an NRC78 must not terminate reception early.
                budget_ms = max(1, min(65535, math.ceil((deadline-self._elm._now())*1000)))
                command = f'STPX L:{len(request)//2},T:{budget_ms}'
                prompt = self._command(command, deadline)
                # DATA> is a distinct input phase, never a normal completion.
                if prompt.replace('\r', '').replace('\n', '').strip() != 'DATA>':
                    raise ElmError('stn-data-prompt-required')
                self._idle(deadline)
                payload = request.encode('ascii')
                self._elm.raw_log.append(dict(dir='tx', hex=payload.hex().upper(), req=request,
                                              note='stpx-counted-data'))
                # Exactly L ASCII-hex byte pairs, without CR. A trailing CR at a
                # command prompt can repeat the last command (FRPM section7.1).
                self._elm._write_all(payload, deadline)
                text = self._prompt(deadline)
                self._check(deadline)
                for line in text[:-1].replace('\r', '\n').split('\n'):
                    if not line.strip():
                        continue
                    parsed = parse_can_line(line)
                    if parsed is None or parsed[0] != self._route[1] or not 1 <= len(parsed[1]) <= 8:
                        raise ElmError('stn-response-foreign-or-malformed')
                observed = []
                result = parse_ath1_response(text, req_hex=request, tx_id=self._route[0],
                                            rx_id=self._route[1], sent_sf='', on_pdu=observed.append)
                if any(len(pending) != 6 for pending in result['pending']):
                    raise ElmError('stn-pending-response-length')
                if result['ok'] and (not observed or observed[-1].hex().upper() != result['payload_hex']
                        or any(pdu != bytes([0x7f, int(request[:2], 16), 0x78]) for pdu in observed[:-1])):
                    raise ElmError('stn-response-order')
                if result['ok'] and bytes.fromhex(request)[0] == 0x2e:
                    if result['payload_hex'].upper() != '6E' + request[2:6]:
                        raise ElmError('stn-write-response-mismatch')
                if not result['ok']:
                    raise ElmError('stn-request-failed:' + str(result['error']))
                self._idle(deadline)
                return result
            except BaseException:
                # Do not send monitor-stop, CR, reset, or another request when
                # the DATA/vehicle outcome or prompt ownership is unknown.
                self._route = None
                self._elm._poison('stn-request-failed-no-replay')
                raise

    def run_coding_access(self, source, profile, contract, qualification, deadline, guard):
        """Run source access while owning the complete sequence, including waits."""
        with self._sequence():
            return self._coding_access(source, profile, contract, qualification, deadline, guard)

    def _coding_access(self, source, profile, contract, qualification, deadline, guard):
        """Source-owned sessions/seed/key only, without broadening public requests.

        Hold sequence ownership through source delays as well as I/O. The key
        is calculated by the existing pinned source engine from the current
        seed; neither a caller key nor a new public request permission is used.
        This grants no coding write, restore, flash or desktop capability.
        """
        from .manufacturer_coding_access import run_coding_access, _operations
        from .x431_coding_access import CodingAccessSource
        if (type(source) is not CodingAccessSource or type(profile) is not dict
                or type(contract) is not dict or type(qualification) is not dict or not callable(guard)):
            raise ElmError('stn-access-context-unqualified')
        bound_profile, bound, observed = deepcopy(profile), deepcopy(contract), deepcopy(qualification)
        source_rows = deepcopy(source._rows)
        self._check(deadline)
        route = self._route
        addressing = bound.get('transportAddressing')
        if (route is None or (bound.get('txId'), bound.get('rxId')) != route
                or bound.get('applicationProtocol') != 'uds'
                or addressing is not None and (type(addressing) is not dict or bool(addressing))
                or bound.get('profileId') != bound_profile.get('profileId')
                or bound.get('ecuId') != bound_profile.get('selectedEcuId')
                or bound.get('generation') != bound_profile.get('requestedGeneration')):
            raise ElmError('stn-access-link-unqualified')
        attempted = False
        owner = self

        def checked_guard():
            owner._check(deadline)
            guard()
            owner._check(deadline)
            if (owner._route != route or profile != bound_profile or contract != bound
                    or qualification != observed or source._rows != source_rows):
                raise ElmError('stn-access-context-changed')

        class AccessTransport:
            allowed = set()

            def request(self, hx, until):
                nonlocal attempted
                checked_guard()
                definition = source.resolve(bound_profile['profileId'])['match']
                if definition is None:
                    raise ElmError('coding-access-definition-missing')
                operations = _operations(definition['modeWord'])
                request = _request(hx)
                data = bytes.fromhex(request)
                session = request in {operation[0] for operation in operations}
                seed = any(data == bytes((0x27, operation[1])) for operation in operations)
                key = any(data[:2] == bytes((0x27, operation[2]))
                    and len(data) == 2 + definition['flagByte'] for operation in operations)
                if request not in self.allowed or not (session or seed or key):
                    raise ElmError('stn-access-request-unqualified')
                attempted = True
                result = owner._exchange(request, until)
                checked_guard()
                return result

        try:
            result = run_coding_access(AccessTransport(), source, bound_profile, bound, observed,
                deadline, checked_guard, clock=self._elm._now, sleeper=self._elm._sleeper)
            if not result['ok']:
                self._route = None
                self._elm._poison('stn-access-failed-fresh-session-required')
            return result
        except BaseException:
            if attempted:
                self._route = None
                self._elm._poison('stn-access-failed-fresh-session-required')
            raise

    def close_restore(self):
        if not self._sequence_lock.acquire(blocking=False):
            return {'errors': ['close-in-progress']}
        try:
            return self._close_owned()
        finally:
            self._sequence_lock.release()

    def _close_owned(self):
        """Close without dropping sequence ownership between the last I/O and close."""
        if not self._lock.acquire(blocking=False):
            return {'errors': ['close-in-progress']}
        try:
            self._route = None
            return self._elm.close_restore()
        finally:
            self._lock.release()
