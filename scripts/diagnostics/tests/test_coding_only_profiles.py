"""Coding scope eligibility does not create measurement or fault recipes."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from scripts.diagnostics import manufacturer_read as read, uds_coding_source
from scripts.diagnostics.manufacturer_acquisition import FAULT_ONLY_PROFILES, IDENTITY_ONLY_PROFILES
from scripts.diagnostics.manufacturer_transport import prepared_read_contract
from scripts.diagnostics.headlamp_source import VERSION_RULES as LED_VERSIONS


class CodingOnlyProfiles(unittest.TestCase):
    def test_only_the_eight_reviewed_states_extend_the_existing_coding_routes(self):
        legacy=set(read.READ_PROFILES)|set(LED_VERSIONS)
        expected={'9x1:BCM_hinten:BCM_hinten_unprogrammiertes_SG',
            '9x1:BCM_vorne:BCM_vorne_uncodiertes_Basis_SG',
            '9x1:BCM_vorne:BCM_vorne_uncodiertes_Max_SG','9x1:BKE:unprogrammierte_BKE',
            '9x1:CAN_CAN_Gateway:Werksdatensatz_Gateway','9x1:EPB:unprogrammierte_Parkbremse',
            '9x1:PDC:unprogrammiertes_SG_PDC','9x1:SWSG:unprogrammiertes_SG'}
        before=dict(read.READ_PROFILES);routes=read._coding_profiles()
        self.assertEqual(set(routes)-legacy,expected)
        self.assertEqual(read.READ_PROFILES,before)
        for pid in expected:
            self.assertEqual(routes[pid],(FAULT_ONLY_PROFILES|IDENTITY_ONLY_PROFILES)[pid])
            self.assertNotIn(pid,read.READ_PROFILES)

    def test_empty_or_unrelated_scope_registry_cannot_enable_other_fault_states(self):
        legacy=set(read.READ_PROFILES)|set(LED_VERSIONS)
        with tempfile.TemporaryDirectory() as temp:
            file=Path(temp)/'scopes.json'
            for profiles in [[],[{'profileId':'unknown-source'}]]:
                file.write_text(json.dumps(dict(schemaVersion=1,kind='reviewed-source-coding-read-scopes',profiles=profiles)))
                with patch.object(uds_coding_source,'SCOPES',file):
                    self.assertEqual(set(read._coding_profiles()),legacy)

    def test_coding_only_states_still_cannot_create_parameter_contracts(self):
        for pid in set(read._coding_profiles())-set(read.READ_PROFILES)-set(LED_VERSIONS):
            ecu=read.read_profile_targets(pid)[0]
            p=dict(profileId=pid,ecuIds=list(read.read_profile_targets(pid)),selectedEcuId=ecu,
                requestedGeneration='981',generation=None,status='definition-only',parameters=[])
            with self.assertRaisesRegex(ValueError,'manufacturer-parameters-unavailable'):
                prepared_read_contract(p,[])
        self.assertNotIn('9x1:SWSG:unprogrammiertes_SG',read.FAULT_READ_PROFILES)

    def test_unprogrammed_bridge_cannot_lose_status_or_identity_constraints(self):
        from scripts.diagnostics.tests.test_body_coding_scope import model
        row=next(r for r in json.loads(uds_coding_source.SCOPES.read_text())['profiles'] if r['profileId']=='9x1:SWSG:unprogrammiertes_SG')
        for target in [47,48]:
            p,s,c,g=model(row,target)
            for key in ['sourceBridge','identityOnlyProfile','versionIdentityRequests','identityResponseLengths']:
                with self.assertRaisesRegex(ValueError,'coding-complete-scope-unqualified'):
                    uds_coding_source.complete_uds_scope(p,s,{**c,key:None},g)

    def test_gateway_factory_scope_keeps_real_firmware_and_excludes_nonreadable_download(self):
        row=next(r for r in json.loads(uds_coding_source.SCOPES.read_text())['profiles'] if r['profileId']=='9x1:CAN_CAN_Gateway:Werksdatensatz_Gateway')
        self.assertEqual(row['softwareIdentity'],dict(requestHex='22F189',bytes=8))
        software=next(r for r in row['identityLayout'] if r['requestHex']=='22F189')
        self.assertEqual(software['record']['dataSpan'],dict(kind='exact',dataMin=8))
        self.assertNotIn('softwareIdentityKind',row)
        scope=row['completeScopeSource']
        self.assertEqual(len(scope['requestLengths']),2)
        self.assertEqual(len(scope['excludedNonReadableRecords']),1)
        self.assertEqual(scope['excludedNonReadableRecords'][0]['reason'],'factory-read-connector-absent')

    def test_identity_only_coding_needs_complete_scope_before_any_target_opens(self):
        from scripts.diagnostics.manufacturer_transport import _client_cycles
        pid='9x1:SWSG:unprogrammiertes_SG';profile={'profileId':pid}
        with patch('scripts.diagnostics.manufacturer_transport.prepared_read_contract',return_value={}),\
             patch('scripts.diagnostics.manufacturer_coding.source_coding_plan',return_value={}) as plan,\
             patch('scripts.diagnostics.connection.open_selected_port',side_effect=AssertionError('opened')) as opened:
            factory=lambda _cancel:opened()
            result=_client_cycles(profile,[],factory,physical=True,read_coding=True,identify_profiles=[profile])
            self.assertEqual(result['error'],'manufacturer-coding-source-unqualified')
            self.assertFalse(result['transport'].get('openAttempted',False))
            plan.assert_called_once();opened.assert_not_called();plan.reset_mock()
            result=_client_cycles(profile,[],factory,physical=True,read_dtcs=True,identify_profiles=[profile])
            self.assertEqual(result['error'],'manufacturer-dtc-source-unqualified')
            plan.assert_not_called();opened.assert_not_called()
