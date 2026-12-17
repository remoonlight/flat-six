"""Private source SWSG session for a durable main-process coordinator.

Only the private main-process factory may open the selected port; no public
connection action or desktop write/restore registration exists. The owner must
qualify identity, source, legal fields, the full per-function recipe and device
before a future production caller may use this component. A modeled peer is not
vehicle qualification. Only the paired coordinator owns first-baseline custody
and durable intents; no write PDU is accepted from its caller.
"""
from contextlib import contextmanager
from copy import deepcopy
import hashlib
import math
import re
import threading
import uuid

from .elm import ElmError
from .manufacturer_coding import read_source_coding, source_coding_plan
from .manufacturer_coding_fields import coding_edit_draft
from .manufacturer_transport import vehicle_generation_from_vin
from .pdk_read import _source_profile
from .response_values import decode_application_response
from .stn_isotp import StnIsoTpClient
from .swsg_source import source_contract as swsg_identity_contract, IDENTITY_REQUESTS
from .uds_source_read import qualify_client, resolve_version_responses, decode_version_values

PRIVATE_REQUEST_TIMEOUT_SECONDS = 600
PRIVATE_OWNER_IDLE_SECONDS = 600
from .swsg_coding_write import (BINDINGS_SHA256, prepare_swsg_coding_records,
    prepare_swsg_coding_metadata, prepare_swsg_postcoding_default,
    validate_swsg_coding_metadata_response, validate_swsg_coding_response, require_swsg_recipe_steps)
from .x431_coding_access import CodingAccessSource


def _hash(hx):
    return hashlib.sha256(bytes.fromhex(hx)).hexdigest()


def coding_identity_contracts(profile):
    """Load hash-verified source contracts, never a caller identity callback."""
    from .manufacturer_read import verified_profile
    from .manufacturer_transport import prepared_read_contract
    from .uds_source_read import GATEWAY_VERSIONS
    from .swsg_source import UNPROGRAMMED_PROFILE
    def load(pid, ecu):
        p = verified_profile(dict(action='manufacturer-identify', profileId=pid,
            generation=profile['requestedGeneration'], ecuId=ecu, parameterIds=[],
            **({'sourceBound': True} if ecu == 9 else {})))
        return p, prepared_read_contract(p, [], identity_only=True)
    gateways = [load(pid, 9) for pid in GATEWAY_VERSIONS]
    _, status = load(UNPROGRAMMED_PROFILE, profile['selectedEcuId'])
    return gateways, status


def _prepare_swsg_context(source, profile, contract, qualification, identity, tester_identity, repair_date):
    """Validate and derive static context without creating a device client.

    The factory uses this before opening the head. The session repeats it after
    opening, so a preflight does not replace its own source/identity checks.
    """
    if (type(source) is not CodingAccessSource
            or any(type(value) is not dict for value in (profile, contract, qualification, identity, tester_identity))):
        raise ElmError('swsg-session-owner-unqualified')
    _refs = (profile, contract, qualification, identity, tester_identity)
    profile, contract, qualification, identity, tester = deepcopy(_refs)
    identifiers = identity.get('unitIdentifiers')
    if (type(identifiers) is not list or len(identifiers) != 2
            or any(type(row) is not dict or set(row) != {'requestHex', 'pduHex'} for row in identifiers)
            or [row['requestHex'] for row in identifiers] != ['220906', '22F187']
            or any(type(row['pduHex']) is not str or len(row['pduHex']) > 8192
                or re.fullmatch('62' + row['requestHex'][2:] + r'(?:[0-9A-F]{2})+', row['pduHex']) is None
                for row in identifiers)):
        raise ElmError('swsg-session-unit-identity-unqualified')
    _source_rows = deepcopy(source._rows)
    plan = source_coding_plan(profile, contract)
    if ('completeScopeSource' not in plan or not profile['profileId'].startswith('9x1:SWSG:')
            or identity.get('generation') != contract.get('generation')
            or identity.get('ecu') != {47:'headlamp-left',48:'headlamp-right'}.get(contract.get('ecuId'))
            or re.fullmatch(r'[A-HJ-NPR-Z0-9]{17}', identity.get('vin', '')) is None
            or any(type(identity.get(k)) is not str or not identity[k] or len(identity[k]) > 240
                   for k in ('hardware', 'software'))
            or tester.get('schemaVersion') != 1
            or tester.get('kind') != 'project-diagnostic-tester-identity'
            or tester.get('issuer') != 'flat-six'
            or tester.get('provenance') != 'project-generated'
            or tester.get('factoryAssigned') is not False
            or tester.get('vehicleWriteQualified') is not False):
        raise ElmError('swsg-session-context-unqualified')
    q = qualification
    if (q.get('freshRead') is not True or q.get('observedProfileMatch') is not True
            or q.get('sourceCatalogId') != plan['sourceCatalogId']
            or q.get('generation') != contract['generation'] or q.get('ecuId') != contract['ecuId']
            or (q.get('variantLink') or {}).get('profile_id') != profile['profileId']):
        raise ElmError('swsg-session-identity-unqualified')
    canonical = swsg_identity_contract(profile, [], identity_only=True)
    keys = ('sourceCatalogId','sourceQualification','ecuId','txId','rxId','applicationProtocol',
        'identityRequests','identityConstraints','sourceCommands','session','sourceBridge')
    if (any(contract.get(k) != canonical.get(k) for k in keys)
            or [r['requestHex'] for r in canonical['identityRequests']] != list(IDENTITY_REQUESTS)
            or any('record' not in r or r.get('records') for r in canonical['identityRequests'])):
        raise ElmError('swsg-session-identity-contract-unqualified')
    _metadata = prepare_swsg_coding_metadata(profile, contract,
        tester.get('identifierHex'), repair_date)['records']
    # Retain the explicit source default, without claiming the complete
    # per-function postcoding recipe has been resolved.
    post = prepare_swsg_postcoding_default(profile, contract)
    return dict(refs=_refs, values=(profile,contract,qualification,identity,tester), sourceRows=_source_rows,
        plan=plan, metadata=_metadata, post=post, identityContracts=coding_identity_contracts(profile))


def _require_swsg_transport(contract):
    if (contract.get('applicationProtocol') != 'uds'
            or contract.get('transportAddressing') not in (None, {})):
        raise ElmError('swsg-session-transport-unqualified')


class StnSwsgCodingSession:
    """Own a configured client through reads, host persistence and source waits.

    The main process calls snapshot/prepare, then begins a *new* backed-up
    journal operation for every changed record. Requests below are derived only
    from the source draft or the host's private matching first baseline.
    """
    def __init__(self, client, source, profile, contract, qualification, identity,
                 tester_identity, repair_date, deadline, guard, *, request_timeout=None):
        if (type(client) is not StnIsoTpClient or type(source) is not CodingAccessSource
                or any(type(x) is not dict for x in (profile, contract, qualification, identity, tester_identity))
                or not callable(guard)):
            raise ElmError('swsg-session-owner-unqualified')
        self.client, self.source, self.guard, self.deadline = client, source, guard, deadline
        if (type(deadline) not in (int,float) or not math.isfinite(deadline)
                or request_timeout is not None and (type(request_timeout) not in (int,float)
                    or not math.isfinite(request_timeout) or not 0 < request_timeout <= PRIVATE_REQUEST_TIMEOUT_SECONDS)):
            raise ElmError('swsg-session-budget-unqualified')
        self._request_timeout = request_timeout
        self._budget_binding = (deadline, request_timeout)
        context = _prepare_swsg_context(source, profile, contract, qualification, identity, tester_identity, repair_date)
        self._refs = context['refs']
        self.profile, self.contract, self.qualification, self.identity, self.tester = context['values']
        self._source_rows, self.plan = context['sourceRows'], context['plan']
        self._metadata, self.post = context['metadata'], context['post']
        self._id = str(uuid.uuid4()); self._phase = 'new'; self._index = 0
        self._sequence = None; self._mutex = threading.Lock(); self._operation = None
        self._last_receipt = None; self._working = self._packets = None
        self._identity_reference = self._fresh_qualification = None
        self._gateways, self._status_contract = context['identityContracts']
        self._gateway_reference = self._status_reference = None
        self._active_pair = (self.contract['txId'], self.contract['rxId'])

    @contextmanager
    def _step(self, phases):
        if not self._mutex.acquire(blocking=False):
            raise ElmError('swsg-session-step-in-flight')
        try:
            if self._sequence is None or self._phase not in phases:
                raise ElmError('swsg-session-order')
            try:
                self._check()
                yield
            except BaseException:
                self.abort()
                raise
        finally:
            self._mutex.release()

    def _io_deadline(self, requested=None):
        # The legacy explicit absolute deadline remains supported. The private
        # factory instead gives each bounded I/O its own existing maximum;
        # reading this value never renews a deadline already held by STN.
        end = self.deadline if self._request_timeout is None else self.client._elm._now()+self._request_timeout
        return end if requested is None else min(end,requested)

    def _helper_deadline(self, requests):
        if self._request_timeout is None:
            return self.deadline
        # Source loops have a finite declared request count. Preserve their
        # per-request caps, with one existing budget for local processing.
        return self.client._elm._now()+(requests+1)*self._request_timeout

    def _exchange(self, request, requested=None):
        self._check()
        result = self.client._exchange(request,self._io_deadline(requested))
        self._check()
        return result

    def _check(self):
        if self._budget_binding != (self.deadline,self._request_timeout):
            raise ElmError('swsg-session-context-changed')
        require_swsg_recipe_steps(self.profile, self.contract)
        self.client._check(self._io_deadline()); self.guard(); self.client._check(self._io_deadline())
        if (self._refs != (self.profile, self.contract, self.qualification, self.identity, self.tester)
                or self.source._rows != self._source_rows
                or self.client._route != self._active_pair):
            raise ElmError('swsg-session-context-changed')

    def __enter__(self):
        if self._sequence is not None or self._phase != 'new':
            raise ElmError('swsg-session-order')
        require_swsg_recipe_steps(self.profile, self.contract)
        sequence = self.client._sequence(); sequence.__enter__(); self._sequence = sequence
        try:
            self._check()
            _require_swsg_transport(self.contract)
            self._phase = 'opened'
            return self
        except BaseException:
            self.abort(); self.close(); raise

    def abort(self):
        self._phase = 'failed'; self.client._route = None
        self.client._elm._poison('swsg-operation-failed-no-replay')

    def close(self):
        if not self._mutex.acquire(blocking=False):
            return dict(released=False, errors=['close-in-progress'])
        try:
            if self._sequence is None:
                return deepcopy(getattr(self, '_closed_result', dict(released=False, errors=['swsg-session-not-owned'])))
            result = self.client._close_owned()
            if result['errors'] == ['close-in-progress']:
                return dict(released=False, errors=result['errors'])
            self._sequence.__exit__(None, None, None); self._sequence = None
            self._phase = 'closed'
            self._closed_result = dict(released=not result['errors'], errors=result['errors'])
            return deepcopy(self._closed_result)
        finally:
            self._mutex.release()

    def __exit__(self, kind, value, traceback):
        if kind is not None or self._phase not in ('done', 'prepared'):
            self.abort()
        self.close()

    def _refresh_identity(self, *, normal_session):
        """Read current source identities; cached values never stand in for a reply.

        Normal source qualification selects its declared session. Between access
        and the write, reread only the same six identities without changing the
        access session. If this head/ECU cannot provide them there, stop; no
        fallback, cached acknowledgement or security retry is attempted.
        """
        self._refresh_gateway()
        owner = self
        allowed = set(IDENTITY_REQUESTS) | (set(self.contract['sourceCommands']) if normal_session else set())
        class IdentityReads:
            def request(self, hx, deadline):
                if hx not in allowed:
                    raise ElmError('swsg-session-identity-request-unqualified')
                return owner._exchange(hx, deadline)
        reader = IdentityReads()
        if normal_session:
            budget = self._helper_deadline(len(self.contract['sourceCommands'])+len(self.contract['identityRequests']))
            observed, qualified = qualify_client(reader, self.contract, self.profile['profileId'], budget, self._check)
        else:
            if self._identity_reference is None or self._fresh_qualification is None:
                raise ElmError('swsg-session-fresh-identity-required')
            observed = {}
            for hx in IDENTITY_REQUESTS:
                reply = reader.request(hx, self._io_deadline())
                if reply.get('ok') is not True or type(reply.get('payload_hex')) is not str:
                    raise ElmError('swsg-session-identity-request-failed')
                observed[hx] = reply['payload_hex'].upper()
            qualified = deepcopy(self._fresh_qualification)
        if set(observed) != set(IDENTITY_REQUESTS):
            raise ElmError('swsg-session-identity-incomplete')
        values = {}
        for item in self.contract['identityRequests']:
            hx = item['requestHex']
            try:raw = bytes.fromhex(observed[hx])
            except ValueError as error:raise ElmError('swsg-session-identity-response-invalid') from error
            decoded = decode_application_response(item['record'], raw, mode='pdu')
            value = decoded.get('text')
            if not decoded.get('ok') or type(value) is not str or not value.strip('\0 \t'):
                raise ElmError('swsg-session-identity-decode-failed')
            values[hx] = value
        if (observed['22F1A2'] != '62F1A2' + self.contract['identityConstraints']['dsnText'].encode('ascii').hex().upper()
                or len(bytes.fromhex(observed['22F190'])) != 20
                or values['22F190'] != self.identity['vin']
                or vehicle_generation_from_vin(values['22F190']) != self.identity['generation']
                or values['22F1A3'] != self.identity['hardware'] or values['22F189'] != self.identity['software']):
            raise ElmError('swsg-session-fresh-identity-mismatch')
        if any(observed[row['requestHex']] != row['pduHex'] for row in self.identity['unitIdentifiers']):
            raise ElmError('swsg-session-unit-identity-mismatch')
        if self._identity_reference is not None and observed != self._identity_reference:
            raise ElmError('swsg-session-identity-changed')
        status = self._exchange('22F1DF')
        raw = status.get('payload_hex', '')
        selectors = self._status_contract['versionSelectors']
        if not status.get('ok') or re.fullmatch(r'62F1DF[0-9A-Fa-f]{2}', raw) is None:
            raise ElmError('swsg-session-status-unqualified')
        values = decode_version_values(dict(versionSelectors=selectors[1:]), {'22F1DF': raw})
        if values is None or len(values) != 2:
            raise ElmError('swsg-session-status-unqualified')
        if self._status_reference is not None and values != self._status_reference:
            raise ElmError('swsg-session-status-changed')
        self._check()
        self._identity_reference = deepcopy(observed)
        self._fresh_qualification = deepcopy(qualified)
        self._status_reference = deepcopy(values)

    def _refresh_gateway(self):
        """Requalify gateway/VIN on the SAME port without yielding its lease."""
        self._check()
        owner = self
        candidates = self._gateways
        selected = candidates[0]
        target = (self.contract['txId'], self.contract['rxId'])
        gateway_pair = (selected[1]['txId'], selected[1]['rxId'])
        self.client._select_owned_pair(*gateway_pair, self._io_deadline())
        self._active_pair = gateway_pair
        allowed = {hx for _, c in candidates for hx in c['sourceCommands']}
        allowed.update(r['requestHex'] for _, c in candidates for r in c['identityRequests'])
        class GatewayReads:
            def request(self, hx, deadline):
                if hx not in allowed:
                    raise ElmError('swsg-session-gateway-request-unqualified')
                return owner._exchange(hx, deadline)
        def resolve(responses):
            nonlocal selected
            resolved = resolve_version_responses(candidates, responses)
            if resolved is not None:
                selected = resolved
                return selected[1], selected[0]['profileId']
            return None
        budget = self._helper_deadline(len(selected[1]['sourceCommands'])+max(len(c['identityRequests']) for _,c in candidates))
        observed, qualified = qualify_client(GatewayReads(), selected[1], selected[0]['profileId'],
            budget, self._check, resolve_source_responses=resolve)
        contract = selected[1]
        item = next(r for r in contract['identityRequests'] if r['requestHex'] == '22F190')
        raw = observed['22F190']
        decoded = decode_application_response(item['record'], bytes.fromhex(raw), mode='pdu')
        vin = decoded.get('text')
        if (not decoded.get('ok') or len(bytes.fromhex(raw)) != 20
                or vin != self.identity['vin'] or vehicle_generation_from_vin(vin) != self.identity['generation']):
            raise ElmError('swsg-session-gateway-vin-mismatch')
        reference = dict(profileId=qualified['variantLink']['profile_id'], observed=observed)
        if self._gateway_reference is not None and reference != self._gateway_reference:
            raise ElmError('swsg-session-gateway-identity-changed')
        self._gateway_reference = deepcopy(reference)
        self.client._select_owned_pair(*target, self._io_deadline())
        self._active_pair = target
        self._check()

    def _read(self):
        self._refresh_identity(normal_session=True)
        owner = self
        allowed = {g['requestHex'] for g in self.plan['requestGroups']}
        class Reads:
            def request(self, hx, deadline):
                if hx not in allowed:
                    raise ElmError('swsg-session-read-unqualified')
                return owner._exchange(hx, deadline)
        result = read_source_coding(Reads(), self.profile, self.contract, self._fresh_qualification,
            self._helper_deadline(len(self.plan['requestGroups'])), self._check, require_complete_scope=True)
        if not result['ok'] or not result['completeOriginalRead']:
            raise ElmError(result['error'] or 'swsg-session-read-incomplete')
        self._refresh_identity(normal_session=True)
        return dict(schemaVersion=3, kind='ecu-coding-backup', identity=deepcopy(self.identity),
            profileId=self.plan['profileId'], sourceHash=self.plan['definitionSha256'],
            scopeHash=self.plan['completeScopeSource']['sha256'], blocks=result['blocks'],
            capturedUtc=result['blocks'][-1]['receivedUtc'], provenance='source-vehicle-read',
            freshReadProven=True, completeness='source-qualified-complete-record-set', liveVerified=False)

    def snapshot(self):
        with self._step(('opened',)):
            self._original = self._read(); self._phase = 'snapshot'
            return deepcopy(self._original)

    def prepare(self, request):
        with self._step(('snapshot',)):
            originals = {b['requestHex']: b['dataHex'] for b in self._original['blocks']}
            mode = request.get('mode') if type(request) is dict else None
            if mode == 'edit' and set(request) == {'mode', 'edits'}:
                source = _source_profile(self.plan['profileId'], self.contract['ecuId'], generation=self.contract['generation'])
                draft = coding_edit_draft(source, [dict(requestHex=k,dataHex=v) for k,v in originals.items()], request['edits'], self._check)
                buffers = draft['blocks']
            elif mode == 'restore' and set(request) == {'mode', 'blocks'}:
                if (type(request['blocks']) is not list or len(request['blocks']) != len(originals)
                        or any(type(b) is not dict or set(b) != {'requestHex','dataHex'} for b in request['blocks'])
                        or len({b['requestHex'] for b in request['blocks']}) != len(originals)
                        or {b['requestHex'] for b in request['blocks']} != set(originals)):
                    raise ElmError('swsg-restore-complete-baseline-required')
                target = {b['requestHex']:b['dataHex'] for b in request['blocks']}
                buffers = [dict(requestHex=k,beforeHex=v,afterHex=target[k]) for k,v in originals.items()]
            else:
                raise ElmError('swsg-session-preparation-invalid')
            self._packets = prepare_swsg_coding_records(self.profile, self.contract, buffers)['requests']
            self._working = dict(originals); self._phase = 'prepared'
            return dict(sessionId=self._id, mode=mode, profileId=self.plan['profileId'], ecuId=self.contract['ecuId'],
                sourceBindingSha256=BINDINGS_SHA256, sourceHash=self.plan['definitionSha256'],
                scopeHash=self.plan['completeScopeSource']['sha256'],
                records=[dict(key='DID:'+p['readRequestHex'][2:],readRequestHex=p['readRequestHex'],
                    requestSha256=_hash(p['requestHex']),targetSha256=_hash(p['requestHex'][6:]),
                    positiveResponseSha256=_hash(p['positiveResponseHex'])) for p in self._packets],
                prewrite=[dict(key=k,requestSha256=_hash(self._metadata[k]['requestHex']),
                    positiveResponseSha256=_hash(self._metadata[k]['positiveResponseHex'])) for k in ('testerIdentity','repairDate')],
                fullWriteRecipeQualified=False, executionEnabled=False)

    def read_before_record(self, index):
        with self._step(('prepared',)):
            if type(index) is not int or index != self._index or index >= len(self._packets):
                raise ElmError('swsg-session-record-order')
            current = self._read()
            if {b['requestHex']:b['dataHex'] for b in current['blocks']} != self._working:
                raise ElmError('swsg-session-original-changed')
            self._phase = 'backed-up-pending'; self._operation = None; self._last_receipt = None
            return current

    def _receipt(self, receipt, phase, key, request_hash=None):
        if (type(receipt) is not dict or set(receipt) != {'operationId','backupId','eventSha256','phase','key','requestSha256','targetSha256'}
                or re.fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', receipt.get('operationId','')) is None
                or any(re.fullmatch(r'[0-9a-f]{64}', receipt.get(k,'')) is None for k in ('backupId','eventSha256'))
                or receipt['phase'] != phase or receipt['key'] != key or receipt['requestSha256'] != request_hash
                or receipt['targetSha256'] != _hash(self._packets[self._index]['requestHex'][6:])
                or receipt['eventSha256'] == self._last_receipt):
            raise ElmError('swsg-session-durable-receipt-invalid')
        operation = (receipt['operationId'], receipt['backupId'])
        if self._operation is not None and operation != self._operation:
            raise ElmError('swsg-session-operation-changed')
        self._operation = operation; self._last_receipt = receipt['eventSha256']

    def access(self, receipt):
        with self._step(('backed-up-pending',)):
            packet = self._packets[self._index]
            self._receipt(receipt, 'backed-up', 'DID:'+packet['readRequestHex'][2:], _hash(packet['requestHex']))
            self._refresh_identity(normal_session=True)
            result = self.client._coding_access(self.source, self.profile, self.contract,
                self._fresh_qualification, self._io_deadline(), self._check)
            if not result['ok']:
                raise ElmError(result['error'] or 'swsg-session-access-failed')
            self._phase = 'accessed'
            return result

    def metadata(self, kind, receipt):
        with self._step(('accessed', 'tester-returned')):
            expected = 'testerIdentity' if self._phase == 'accessed' else 'repairDate'
            if kind != expected:
                raise ElmError('swsg-session-metadata-order')
            packet = self._metadata[kind]
            self._receipt(receipt, 'prewrite-intent', kind, _hash(packet['requestHex']))
            self._refresh_identity(normal_session=False)
            reply = self._exchange(packet['requestHex'])
            validate_swsg_coding_metadata_response(self.profile,self.contract,kind,reply['payload_hex'])
            self._phase = 'tester-returned' if kind == 'testerIdentity' else 'metadata-returned'
            return dict(positiveResponseSha256=_hash(reply['payload_hex']))

    def write_record(self, receipt):
        with self._step(('metadata-returned',)):
            packet = self._packets[self._index]
            self._receipt(receipt, 'write-intent', 'DID:'+packet['readRequestHex'][2:], _hash(packet['requestHex']))
            self._refresh_identity(normal_session=False)
            reply = self._exchange(packet['requestHex'])
            validate_swsg_coding_response(self.profile,self.contract,packet['readRequestHex'],reply['payload_hex'])
            self._phase = 'write-returned'
            return dict(positiveResponseSha256=_hash(reply['payload_hex']))

    def readback(self):
        with self._step(('write-returned',)):
            packet = self._packets[self._index]; current = self._read()
            expected = dict(self._working); expected[packet['readRequestHex']] = packet['requestHex'][6:]
            if {b['requestHex']:b['dataHex'] for b in current['blocks']} != expected:
                raise ElmError('swsg-session-full-readback-mismatch')
            self._working = expected; self._index += 1
            self._phase = 'done' if self._index == len(self._packets) else 'prepared'
            return current


def open_private_swsg_coding(request, guard):
    """Internal worker dispatch only. Not an action of the public connection CLI.

    A main-process lease pins the selected connection. No request PDU, source
    contract, seed/key or identity reader can be supplied over this boundary.
    """
    from .connection import DEVICE_ID_RE, open_selected_port
    from .stn_isotp import StnIsoTpClient, _PRODUCTS
    from .stn_swsg_coding import StnSwsgCodingSession, PRIVATE_REQUEST_TIMEOUT_SECONDS
    from .manufacturer_read import verified_profile
    from .manufacturer_transport import prepared_read_contract
    from .manufacturer_coding import source_coding_plan
    from .x431_coding_access import CodingAccessSource
    from pathlib import Path
    import time
    fields = {'deviceId','adapterModel','serialBaud','generation','profileId','identity',
              'vehicleHash','testerIdentity','repairDate'}
    if (type(request) is not dict or set(request) != fields or not callable(guard)
            or request.get('adapterModel') not in ('OBDLink', 'OBDLink MX+')
            or not DEVICE_ID_RE.fullmatch(request.get('deviceId', ''))
            or not request['deviceId'].startswith(('bt:', 'usb:'))
            or request.get('generation') not in ('981','982')):
        raise ElmError('swsg-private-connection-unqualified')
    identity = request['identity']
    if (type(identity) is not dict or identity.get('generation') != request['generation']
            or identity.get('ecu') not in ('headlamp-left','headlamp-right')
            or type(identity.get('vin')) is not str
            or hashlib.sha256(identity['vin'].encode('ascii')).hexdigest() != request['vehicleHash']):
        raise ElmError('swsg-private-vehicle-mismatch')
    ecu = {'headlamp-left':47,'headlamp-right':48}[identity['ecu']]
    profile = verified_profile(dict(action='manufacturer-read-coding', generation=request['generation'],
        profileId=request['profileId'], ecuId=ecu, parameterIds=[]))
    contract = prepared_read_contract(profile, [], identity_only=True)
    plan = source_coding_plan(profile, contract)
    if not request['profileId'].startswith('9x1:SWSG:') or 'completeScopeSource' not in plan:
        raise ElmError('swsg-private-source-unqualified')
    require_swsg_recipe_steps(profile, contract)
    _require_swsg_transport(contract)
    source = CodingAccessSource((Path(__file__).resolve().parents[2] /
        '.local/x431-re/2026-09-27-981982/source-supplement/RESETSPEFUNMENU.decoded').read_bytes())
    q = dict(freshRead=True, observedProfileMatch=True, sourceCatalogId=plan['sourceCatalogId'],
        generation=request['generation'], ecuId=ecu, variantLink=dict(profile_id=request['profileId']))
    _prepare_swsg_context(source, profile, contract, q, identity, request['testerIdentity'], request['repairDate'])
    deadline = time.monotonic() + 600
    guard()
    port, _ = open_selected_port(request['deviceId'], adapter_model=request['adapterModel'], serial_baud=request['serialBaud'])
    client = StnIsoTpClient(port, model='OBDLink MX+', device_id=request['deviceId'],
        allowed_requests={'1003'}, guard=guard)
    try:
        sti = client._query('STI', deadline)
        match = re.fullmatch(r'STN([0-9]{4}) v[0-9]+\.[0-9]+\.[0-9]+', sti, re.I)
        product = _PRODUCTS.get(match[1]) if match else None
        if not product or (request['adapterModel'] == 'OBDLink MX+' and product[0] != 'OBDLink MX+'):
            raise ElmError('stn-identity-mismatch')
        client._model = product[0]
        client.configure_pair(contract['txId'], contract['rxId'], deadline)
        session = StnSwsgCodingSession(client, source, profile, contract, q, identity,
            request['testerIdentity'], request['repairDate'], deadline, guard, request_timeout=PRIVATE_REQUEST_TIMEOUT_SECONDS)
        # Check the opening deadline before transferring sequence ownership;
        # it is not a deadline for subsequent coding work.
        client._check(deadline)
        session.__enter__()
        return session
    except BaseException as error:
        client._elm._poison('swsg-private-open-failed')
        error.swsg_release = client.close_restore()
        raise


def _private_worker():
    """One main-process-owned NDJSON session; absent from public CLI actions."""
    import json
    import queue
    import sys
    import time
    messages = queue.Queue(maxsize=2)
    owner_ended = threading.Event()
    def reader():
        try:
            for line in sys.stdin:
                if len(line) > 2_000_000:
                    break
                messages.put(line)
        finally:
            # Publish loss of ownership before the terminal queue item: a full
            # queue must not let the current guarded step or queued work run.
            owner_ended.set()
            messages.put(None)
    threading.Thread(target=reader, daemon=True).start()
    session = None
    active_id = 0
    progress_sequence = 0
    last_progress = time.monotonic()
    def receive():
        check_owner()
        try:line = messages.get(timeout=PRIVATE_OWNER_IDLE_SECONDS)
        except queue.Empty as error:raise ElmError('swsg-private-owner-idle-timeout') from error
        check_owner()
        if line is None:
            raise EOFError('swsg-private-owner-ended')
        return json.loads(line)
    def emit(doc):
        print(json.dumps(doc), flush=True)
    def check_owner():
        if owner_ended.is_set():
            raise ElmError('swsg-private-owner-ended')
    def guard():
        nonlocal progress_sequence, last_progress
        check_owner()
        now = time.monotonic()
        # Only actual guarded work reports liveness. This does not renew any
        # vehicle/request deadline, and idle host persistence emits no pulse.
        if active_id is not None and now-last_progress >= 1:
            progress_sequence += 1
            last_progress = now
            emit(dict(progress=True, id=active_id, sequence=progress_sequence))
    try:
        request = receive()
        session = open_private_swsg_coding(request, guard)
        emit(dict(ready=True, deviceId=request['deviceId'], vehicleHash=request['vehicleHash'],
                  recipeSteps=require_swsg_recipe_steps(session.profile, session.contract)))
        active_id = None
        methods = {'snapshot':0,'prepare':1,'read_before_record':1,'access':1,'metadata':2,
                   'write_record':1,'readback':0,'abort':0,'close':0}
        while True:
            message = receive()
            try:
                if (type(message) is not dict or set(message) != {'id','method','args'}
                        or type(message.get('id')) is not int or not 0 < message['id'] <= 2**53-1
                        or message.get('method') not in methods or type(message.get('args')) is not list
                        or len(message['args']) != methods[message['method']]):
                    raise ElmError('swsg-private-request-invalid')
                active_id = message['id']; last_progress = time.monotonic()
                result = getattr(session, message['method'])(*message['args'])
                emit(dict(id=message['id'], ok=True, value=result))
                if message['method'] == 'close':
                    break
            except BaseException as error:
                session.abort()
                emit(dict(id=message.get('id'), ok=False, error=str(error)))
            finally:
                active_id = None
    except BaseException as error:
        release = getattr(error, 'swsg_release', None)
        emit(dict(ready=False, error=str(error), released=release is not None and release.get('errors') == []))
    finally:
        if session is not None and session._phase != 'closed':
            session.abort()
            session.close()


if __name__ == '__main__':
    _private_worker()
