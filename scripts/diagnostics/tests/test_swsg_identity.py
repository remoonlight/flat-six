"""Unprogrammed SWSG identity with modeled definitions, ELM and D-PDU only."""
from copy import deepcopy
import time
import unittest
from unittest.mock import patch

from scripts.diagnostics import swsg_source as swsg, manufacturer_read as read
from scripts.diagnostics.manufacturer_acquisition import READ_PROFILES, FAULT_READ_PROFILES, IDENTITY_ONLY_PROFILES
from scripts.diagnostics.manufacturer_transport import prepared_read_contract, _client_cycles
from scripts.diagnostics.session_simulator import SessionSimPort, ath1_prompt, isotp_ath1_lines
from scripts.diagnostics.elm import ElmClient
from scripts.diagnostics.vnci import DpuClient
from scripts.diagnostics.tests.test_vnci import FakeNative, ID
from scripts.diagnostics.tests import test_swsg_source as normal

FLAG = 'TEXTTABLE:DataType=A_UINT32,[0x00]->nein;[0x01]->ja;LengthInfo=Standard,BitLength=1,BitMask=0,HighLow=1;'


class Reader:
    def lookup_id(self, group, fid):
        return dict(id_hex=f'{fid:08X}', structured={'fields': [
            {'text': swsg.DSN_FORMULA if fid == 0x80000002 else FLAG}]})


def fixture(ecu=47, generation='981'):
    p, s = normal.fixture(ecu)
    p.update(profileId=swsg.UNPROGRAMMED_PROFILE, status='definition-only',
             requestedGeneration=generation, parameters=[])
    s.update(profileId=swsg.UNPROGRAMMED_PROFILE, measurementGroups=[])
    route = s['versionRoutes'][0]['routes'][0]
    route['versionMatches'] = [dict(name='unprogrammiertes_SG', rules=[swsg.UNPROGRAMMED_RULE])]
    p['identity'] = []
    for hx, length in [('22F1A2', 6), ('22F190', 17), ('22F1A3', 3), ('22F187', 11), ('22F189', 4)]:
        p['identity'].append(dict(requestHex=hx, read_request_candidate_hex=hx, readSID=0x22,
            pid=int(hx[2:], 16), byteOffset=0, bitOffset=0, enumText={}, decoderReady=True,
            formula={'text': swsg.DSN_FORMULA.replace('BitLength=48', f'BitLength={length*8}')}))
    s['identityGroups'] = [dict(requestHex=r['requestHex'], fields=[{'decodingDefinition': deepcopy(r)}])
                           for r in p['identity']]
    return p, s


class SwsgIdentityTests(unittest.TestCase):
    def setUp(self):
        normal.SwsgSourceTests.setUp(self)
        self.commands[0x200003] = dict(recordFound=True, decodedPayloadHex='010322F1DF',
            decodedPayloadSha256='12fe2247842cd932cf0ecee288bc03c8b5dc64cb4a42094f81dfd02c4da5cf69')
        self.sources = {}
        self.source_patch = patch.object(swsg, '_source_profile', side_effect=lambda pid, ecu, generation: self.sources[(pid, ecu)])
        self.source_patch.start(); self.addCleanup(self.source_patch.stop)
        self.command_patch = patch.object(swsg, '_lookup_command', side_effect=lambda raw, cid: self.commands[cid])
        self.command_patch.start(); self.addCleanup(self.command_patch.stop)
        self.language_patch = patch('scripts.diagnostics.x431_variant_selection._load_version_language', return_value=Reader())
        self.language_patch.start(); self.addCleanup(self.language_patch.stop)

    def profile(self, ecu=47, generation='981'):
        p, s = fixture(ecu, generation)
        self.sources[(p['profileId'], ecu)] = s
        return p

    def test_only_identity_recipe_is_available_for_both_sides_and_generations(self):
        self.assertNotIn(swsg.UNPROGRAMMED_PROFILE, READ_PROFILES)
        self.assertNotIn(swsg.UNPROGRAMMED_PROFILE, FAULT_READ_PROFILES)
        self.assertIn(swsg.UNPROGRAMMED_PROFILE, IDENTITY_ONLY_PROFILES)
        for ecu in (47, 48):
            for generation in ('981', '982'):
                p = self.profile(ecu, generation)
                c = prepared_read_contract(p, [], identity_only=True)
                self.assertEqual((c['txId'], c['rxId']), swsg.PAIRS[ecu])
                self.assertEqual(c['sourceCommands'], ['1003', '22F1A2', '22F1DF'])
                self.assertEqual(c['identityConstraints'], {'versionRules': ['900000#ja#ja']})
                self.assertEqual(c['groups'], [])
                self.assertTrue(c['identityOnlyProfile'])
                with self.assertRaisesRegex(ValueError, 'parameters-unavailable'):
                    prepared_read_contract(p, [])
                with self.assertRaisesRegex(ValueError, 'selection-forbidden'):
                    prepared_read_contract(p, ['a'*64], identity_only=True)

    def test_changed_rules_selectors_commands_and_identity_records_are_rejected(self):
        p = self.profile()
        original = deepcopy(self.sources[(p['profileId'], 47)])
        for mutate in (
            lambda s: s['versionRoutes'][0]['routes'][0]['versionMatches'][0].update(rules=['900000']),
            lambda s: s['versionRoutes'][0]['routes'][0]['selectors'][1].update(bitOffsetByte=3),
            lambda s: s['measurementGroups'].append({'requestHex': '22F105'}),
            lambda s: s['identityGroups'][0]['fields'][0]['decodingDefinition'].update(bitOffset=1),
        ):
            source = deepcopy(original); mutate(source)
            self.sources[(p['profileId'], 47)] = source
            with self.assertRaises(ValueError): prepared_read_contract(p, [], identity_only=True)
        self.sources[(p['profileId'], 47)] = original
        self.commands[0x200003]['decodedPayloadHex'] = '010322F1DE'
        with self.assertRaisesRegex(ValueError, 'command-unresolved'):
            prepared_read_contract(p, [], identity_only=True)

    def test_all_status_bytes_require_both_declared_bits_and_the_exact_dsn(self):
        from scripts.diagnostics.uds_source_read import decode_version_values, version_matches
        contract = prepared_read_contract(self.profile(), [], identity_only=True)
        for value in range(256):
            responses = {'22F1A2': (bytes.fromhex('62F1A2')+b'900000').hex(),
                         '22F1DF': (bytes.fromhex('62F1DF')+bytes([value])).hex()}
            values = decode_version_values(contract, responses)
            self.assertEqual(version_matches(contract, values), value & 0x44 == 0x44)
            responses['22F1A2'] = (bytes.fromhex('62F1A2')+b'100010').hex()
            self.assertFalse(version_matches(contract, decode_version_values(contract, responses)))

    def run_case(self, native=False, ecu=47, generation='981', overrides=None, **kwargs):
        p = self.profile(ecu, generation)
        bodies = {'1003': bytes.fromhex('5003003201F4'), '22F1DF': bytes.fromhex('62F1DF44')}
        text = {'22F1A2': '900000', '22F190': 'WP0ZZZ98ZES123456' if generation == '981' else 'WP0ZZZ98ZKS223456',
                '22F1A3': '123', '22F187': '12345678901', '22F189': '1234'}
        bodies.update({hx: bytes.fromhex('62'+hx[2:])+value.encode() for hx, value in text.items()})
        bodies.update(overrides or {})
        device = FakeNative(); device.make_events = lambda b, cop: FakeNative.reply(bodies[b.hex().upper()], cop)
        sent = []
        def factory(cancel):
            if native: return DpuClient(ID, native=device, cancel_event=cancel)
            port = SessionSimPort('porsche-981-2014-dme')
            port.ecu_map = {hx: ath1_prompt(isotp_ath1_lines(swsg.PAIRS[ecu][1], body)) for hx, body in bodies.items()}
            client = ElmClient(port, cancel_event=cancel)
            ask = client.request
            def request(hx, deadline):
                sent.append(hx); return ask(hx, deadline)
            client.request = request
            return client
        result = _client_cycles(p, [], factory, physical=True, source=read.SOURCE, identify_profiles=[p],
            transport_kind='d-pdu-iso-tp' if native else 'elm-iso-tp', **kwargs)
        return result, list(device.sent) if native else sent

    def test_fresh_identity_uses_both_status_bits_and_no_parameter_or_fault_requests(self):
        for native in (False, True):
            for ecu in (47, 48):
                for generation in ('981', '982'):
                    out, sent = self.run_case(native, ecu, generation)
                    self.assertTrue(out['ok'], out.get('error'))
                    self.assertEqual(out['identifiedProfileId'], swsg.UNPROGRAMMED_PROFILE)
                    self.assertTrue(out['identityOnly'])
                    self.assertEqual(out['samples'], [])
                    self.assertEqual(out['completedCycles'], 0)
                    self.assertEqual(out['transactions'], [])
                    self.assertFalse(out['vehicleDataCollected'])
                    self.assertTrue(out['transport']['closed'])
                    self.assertTrue(out['transport']['qualification']['freshRead'])
                    self.assertEqual(sent[:3], ['1003', '22F1A2', '22F1DF'])
                    self.assertTrue(set(sent) <= {'1003', *swsg.UNPROGRAMMED_IDENTITY_REQUESTS, '22F1DF'})

    def test_one_missing_status_bit_other_dsn_bad_echo_or_wrong_response_length_rejects(self):
        cases = [{'22F1DF': bytes.fromhex('62F1DF'+s)} for s in ('00', '04', '40', '44FF')]
        cases += [{'22F1A2': bytes.fromhex('62F1A2')+b'100010'},
                  {'22F1DF': bytes.fromhex('62F1DE44')},
                  {'22F187': bytes.fromhex('62F187')+b'12345678901X'}]
        for native in (False, True):
            for changes in cases:
                out, sent = self.run_case(native, overrides=changes)
                self.assertFalse(out['ok'], changes)
                self.assertTrue(out['transport']['closed'])
                self.assertEqual(out['samples'], [])
                self.assertNotIn('identifiedProfileId', out)
                self.assertFalse(any(hx.startswith(('19', '14', '2E', '27', '31', '34')) for hx in sent))

    def test_fault_and_coding_attempts_stop_before_opening_a_client(self):
        for flag in ('read_dtcs', 'read_coding'):
            p = self.profile()
            with patch('scripts.diagnostics.elm.ElmClient') as factory:
                out = _client_cycles(p, [], factory, physical=True, identify_profiles=[p], **{flag: True})
            factory.assert_not_called()
            self.assertFalse(out['ok'])
            self.assertIn('source-unqualified', out['error'])

    def discovery(self, ecu=47, generation='981', hit='unprogrammed', error=None, closed=True):
        normal_id = next(iter(swsg.VERSIONS))
        profiles = {normal_id: dict(profileId=normal_id, ecuIds=[47, 48], generation=None),
                    swsg.UNPROGRAMMED_PROFILE: self.profile(ecu, generation)}
        calls = []
        def cycles(profile, selected, factory, **options):
            pid = profile['profileId']; calls.append((pid, selected, options))
            matched = normal_id if hit == 'normal' else swsg.UNPROGRAMMED_PROFILE if hit == 'unprogrammed' else None
            out = read._empty_result(read.SOURCE)
            out.update(ok=pid == matched and error is None, error=error or (None if pid == matched else 'identity-mismatch'),
                       identityOnly=True, identifiedProfileId=pid)
            out['transport'].update(closed=closed)
            return out
        req = dict(action='manufacturer-identify', profileId=normal_id, ecuId=ecu, generation=generation,
                   parameterIds=[], deviceId='bt:001122334455', confirmedReadOnly=True, x431Inactive=True)
        with patch.object(read, 'READ_PROFILES', {normal_id: READ_PROFILES[normal_id]}), \
                patch.object(read, 'verified_profile', side_effect=lambda request, root=None: profiles[request['profileId']]), \
                patch.object(read, '_client_cycles', side_effect=cycles), \
                patch('scripts.diagnostics.connection.open_selected_port', side_effect=AssertionError('no hardware')):
            out = read.read_manufacturer(req)
        return out, calls, normal_id

    def test_discovery_separates_recipes_and_requalifies_the_identified_state(self):
        for ecu in (47, 48):
            for generation in ('981', '982'):
                out, calls, normal_id = self.discovery(ecu, generation)
                self.assertTrue(out['ok'], out.get('error'))
                self.assertEqual([c[0] for c in calls], [normal_id, swsg.UNPROGRAMMED_PROFILE, swsg.UNPROGRAMMED_PROFILE])
                self.assertEqual(out['sourceRouteDiscovery']['sourceBridge'], 'piwis-swsg-unprogrammed')
                self.assertTrue(all(c[1] == [] and len(c[2]['identify_profiles']) == 1 for c in calls))
                self.assertEqual(len({c[2]['batch_deadline'] for c in calls}), 1)
                out, calls, _ = self.discovery(ecu, generation, hit='normal')
                self.assertTrue(out['ok'], out.get('error'))
                self.assertEqual([c[0] for c in calls], [normal_id, normal_id])

    def test_discovery_does_not_retry_on_head_cancel_or_release_failure(self):
        for error, closed in [('cancelled', True), ('adapter-identity-mismatch', True), ('recovery-close-failed', False)]:
            out, calls, _ = self.discovery(error=error, closed=closed)
            self.assertFalse(out['ok']); self.assertEqual(out['error'], error)
            self.assertEqual(len(calls), 1)
        out, calls, _ = self.discovery(hit='none')
        self.assertFalse(out['ok']); self.assertEqual(out['error'], 'manufacturer-source-route-unidentified')
        self.assertEqual(len(calls), 2)


if __name__ == '__main__':
    unittest.main()
