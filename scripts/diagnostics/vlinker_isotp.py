"""Private MIC331X/3X2X full-PDU component; no factory, CLI or IPC registration.

Manufacturer DS sections TP_RTS/TP_DT/TP_END and Multi-byte request function
supply the input protocol and device-managed ISO15765 segmentation/FC. Reuse
STN's bounded UART/ownership primitives, never its product identity or STPX.
The immutable caller allowlist is not a write recipe or vehicle permission.
"""
from copy import deepcopy
import re
import threading

from .can_monitor import VLINKER_PROFILES
from .connection import valid_device_id
from .elm import ElmClient, ElmError, parse_can_line, parse_ath1_response
from .stn_isotp import StnIsoTpClient, _request


class VlinkerIsoTpClient(StnIsoTpClient):
    def __init__(self, port, *, model, device_id, allowed_requests, guard,
                 clock=None, sleeper=None, cancel_event=None):
        if (model != 'vLinker' or not valid_device_id(device_id)
                or not device_id.startswith(('bt:', 'usb:')) or not callable(guard)
                or type(allowed_requests) not in (set,frozenset,list,tuple) or not allowed_requests):
            raise ElmError('vlinker-owner-unqualified')
        self._allowed = frozenset(_request(r) for r in allowed_requests)
        if any(len(r)//2 >= 750 for r in self._allowed):
            raise ElmError('vlinker-message-capacity')
        self._model, self._device_id, self._guard = model, device_id, guard
        self._elm = ElmClient(port, clock=clock, sleeper=sleeper, cancel_event=cancel_event)
        self._lock, self._sequence_lock = threading.Lock(), threading.Lock()
        self._route = self._identity = self._profile = None
        self._capacity = 749

    def _identify(self, deadline):
        vti, version = self._query('VTI', deadline), self._query('VTVERS', deadline)
        chip = re.fullmatch(r'MIC([0-9]{4}) V[0-9]+\.[0-9]+\.[0-9]+', version, re.I)
        profile = VLINKER_PROFILES.get(chip[1]) if chip else None
        product = re.fullmatch(r'(vLinker (?:BM|FD|MC|FS|MS)) v([0-9]+\.[0-9]+\.[0-9]+)',vti,re.I)
        if (not profile or not product or product[1].lower() != profile[0].lower()
                or product[2] not in profile[2] or not self._device_id.startswith(profile[1])):
            raise ElmError('vlinker-identity-mismatch')
        return (vti,version),chip[1]

    def _protocol(self, deadline):
        if self._query('ATDPN',deadline) != '6' or self._query('VTPBRD',deadline) != '500000':
            raise ElmError('vlinker-protocol-mismatch')

    def configure_pair(self, tx_id, rx_id, deadline):
        if (type(tx_id) is not int or type(rx_id) is not int
                or not 0 < tx_id <= 0x7ff or not 0 < rx_id <= 0x7ff
                or tx_id == rx_id or tx_id == 0x7df):
            raise ElmError('vlinker-physical-route-required')
        with self._sequence(),self._owned():
            self._check(deadline);self._route=None
            try:
                identity,chip=self._identify(deadline)
                clear = ('VTPMQE FF','VTWMGP FF') if chip in ('3322','3422','3425') else ()
                for command in ('VTPC',*clear,'ATE0','ATL0','ATH1','ATS1','ATD0','ATM0',
                        'VTDEL_CAN_WM','ATSP6','VT SWGP GR0, GT0, CRF0','ATCAF1','ATCFC1',
                        'ATCSM0','ATR1','ATAT0','VTFCPA','VTFCTRA',
                        f'VTFCPA {rx_id:03X},7FF',f'VTFCTRA {tx_id:03X},{rx_id:03X}',
                        f'ATSH {tx_id:03X}',f'ATCRA {rx_id:03X}'):
                    self._idle(deadline);self._command(command,deadline,require_ok=True)
                self._protocol(deadline)
                if self._identify(deadline)[0] != identity:
                    raise ElmError('vlinker-identity-changed')
                self._identity,self._profile,self._route=identity,chip,(tx_id,rx_id)
            except BaseException:
                self._elm._poison('vlinker-configuration-failed');raise

    def _exchange(self, request, deadline):
        with self._owned():
            self._check(deadline)
            if self._route is None:raise ElmError('vlinker-not-configured')
            if len(request)//2 > self._capacity:raise ElmError('vlinker-message-capacity')
            try:
                if self._identify(deadline)[0] != self._identity:
                    raise ElmError('vlinker-identity-changed')
                self._protocol(deadline);self._idle(deadline)
                raw=bytes.fromhex(request)
                if len(raw) < 50:
                    # The manufacturer's multi-byte function supplies ISO-TP;
                    # these bytes are an application PDU, never caller CAN frames.
                    text=self._command(request,deadline)
                else:
                    # Optional EnChk omitted as documented. Every block must get
                    # its own exact OK before TP_END can dispatch the vehicle PDU.
                    self._command(f'VT TP_RTS {len(raw)},50',deadline,require_ok=True)
                    for index,start in enumerate(range(0,len(raw),50)):
                        self._idle(deadline)
                        self._command(f'VT TP_DT {index:02X} {raw[start:start+50].hex().upper()}',deadline,require_ok=True)
                    self._idle(deadline)
                    # No h response-count limit: NRC78 cannot end the exchange.
                    text=self._command('VT TP_END',deadline)
                self._check(deadline)
                for line in text[:-1].replace('\r','\n').split('\n'):
                    if line.strip():
                        parsed=parse_can_line(line)
                        if parsed is None or parsed[0] != self._route[1] or not 1 <= len(parsed[1]) <= 8:
                            raise ElmError('vlinker-response-foreign-or-malformed')
                observed=[]
                result=parse_ath1_response(text,req_hex=request,tx_id=self._route[0],rx_id=self._route[1],sent_sf='',on_pdu=observed.append)
                if (not result['ok'] or any(len(p)!=6 for p in result['pending'])
                        or not observed or observed[-1].hex().upper()!=result['payload_hex']
                        or any(p!=bytes([0x7f,raw[0],0x78]) for p in observed[:-1])):
                    raise ElmError('vlinker-response-order-or-failure')
                if raw[0]==0x2e and result['payload_hex'].upper()!='6E'+request[2:6]:
                    raise ElmError('vlinker-write-response-mismatch')
                self._idle(deadline);return result
            except BaseException:
                # Do not abort, repeat CR or resend after an unconfirmed prompt,
                # upload or vehicle result. The owner must retain its lease.
                self._route=None;self._elm._poison('vlinker-request-failed-no-replay');raise
