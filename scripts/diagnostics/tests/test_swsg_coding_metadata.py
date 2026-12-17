"""Explicit, synthetic system values for source metadata layout; no writes."""
from copy import deepcopy
import unittest
from unittest.mock import patch

from scripts.diagnostics import manufacturer_coding as coding
from scripts.diagnostics import swsg_coding_write as codec
from scripts.diagnostics.swsg_source import VERSIONS
from scripts.diagnostics.tests.test_coding_complete_scope import context


class SWSGCodingMetadataTests(unittest.TestCase):
    def setUp(self):
        self.profile,self.contract,_,self.source,self.sizes=context()

    def call(self,method,*args):
        with patch.object(coding,'_source_profile',return_value=self.source):
            return method(self.profile,self.contract,*args)

    def test_explicit_six_byte_identity_and_calendar_values_encode_separately(self):
        result=self.call(codec.prepare_swsg_coding_metadata,'a1b2c3d4e5f6','2026-10-30')
        self.assertEqual(result['records']['testerIdentity']['requestHex'],'2EF198A1B2C3D4E5F6')
        self.assertEqual(result['records']['repairDate']['requestHex'],'2EF199261030')
        self.assertEqual(result['records']['testerIdentity']['positiveResponseHex'],'6EF198')
        self.assertEqual(result['records']['repairDate']['positiveResponseHex'],'6EF199')

    def test_system_packet_format_never_proves_ownership_access_or_write_authority(self):
        result=self.call(codec.prepare_swsg_coding_metadata,'000000000000','2026-10-30')
        self.assertIs(result['toolIdentityProvenanceQualified'],False)
        self.assertIs(result['fullPrewriteSequenceQualified'],False)
        self.assertIs(result['executionEnabled'],False)
        for packet in result['records'].values():
            for key in ['codingWriteQualified','codingRestoreQualified','fullWriteRecipeQualified','executionEnabled','deviceIO','vehicleIO']:
                self.assertIs(packet[key],False)
            self.assertIsNone(packet['writePayload'])

    def test_date_year_boundaries_and_leap_day_use_packed_decimal(self):
        for day,expected in [('2000-01-01','000101'),('2099-12-31','991231'),('2028-02-29','280229'),('2000-02-29','000229')]:
            with self.subTest(day=day):
                result=self.call(codec.prepare_swsg_coding_metadata,'ABCDEF012345',day)
                self.assertEqual(result['records']['repairDate']['requestHex'],'2EF199'+expected)

    def test_invalid_or_ambiguous_dates_and_unrepresentable_years_fail(self):
        for value in [None,True,20261030,'','20261030','2026-W44-5','2026-10-30T00:00:00','2026-10-30Z',
                      '2026-02-29','2028-02-30','2026-00-10','2026-13-01','1999-12-31','2100-01-01','2026-1-1']:
            with self.subTest(value=value),self.assertRaisesRegex(ValueError,'repair-date-invalid'):
                self.call(codec.prepare_swsg_coding_metadata,'ABCDEF012345',value)

    def test_identifier_has_no_default_and_requires_exact_six_byte_input(self):
        for value in [None,True,1,b'123456','','00'*5,'00'*7,'A1 B2 C3 D4 E5 F6','GG'*6]:
            with self.subTest(kind=type(value).__name__),self.assertRaises(ValueError):
                self.call(codec.prepare_swsg_coding_metadata,value,'2026-10-30')

    def test_all_normal_versions_targets_and_generations_share_declared_metadata(self):
        cases=0
        for pid in VERSIONS:
            for ecu in [47,48]:
                for generation in ['981','982']:
                    p,c,_,source,_=context(pid,ecu,generation)
                    with patch.object(coding,'_source_profile',return_value=source):
                        result=codec.prepare_swsg_coding_metadata(p,c,'ABCDEF012345','2028-02-29')
                        for kind,packet in result['records'].items():
                            self.assertEqual((packet['ecuId'],packet['generation']),(ecu,generation))
                            ack=codec.validate_swsg_coding_metadata_response(p,c,kind,packet['positiveResponseHex'].lower())
                            self.assertTrue(ack['positiveResponseMatched']);self.assertFalse(ack['fullPrewriteSequenceQualified']);cases+=1
        self.assertEqual(cases,96)

    def test_exact_metadata_echo_is_required_without_pending_or_trailing_data(self):
        for kind,good in [('testerIdentity','6EF198'),('repairDate','6EF199')]:
            for reply in ['7F2E78','7F2E22','62'+good[2:],'6EFFFF',good+'00',good[:-2],None,b'abc']:
                with self.subTest(kind=kind,reply=reply),self.assertRaises(ValueError):
                    self.call(codec.validate_swsg_coding_metadata_response,kind,reply)

    def test_metadata_kind_cannot_select_vin_fingerprint_or_arbitrary_records(self):
        for kind in [None,[],True,'vin','fingerprint','testerIdentity ','F198']:
            with self.subTest(kind=kind),self.assertRaises(ValueError):
                self.call(codec.validate_swsg_coding_metadata_response,kind,'6EF198')

    def test_system_records_do_not_expand_the_complete_coding_scope(self):
        for key,size in [('22F198',6),('22F199',3)]:
            with self.assertRaises(ValueError):self.call(codec.encode_swsg_coding_record,key,'00'*size)
        blocks=[dict(requestHex=h,beforeHex='00'*n,afterHex='00'*n) for h,n in self.sizes.items()]
        blocks.append(dict(requestHex='22F198',beforeHex='00'*6,afterHex='A5'*6))
        with self.assertRaises(ValueError):self.call(codec.prepare_swsg_coding_records,blocks)

    def test_unknown_versions_and_context_changes_cannot_use_metadata(self):
        for p in [dict(self.profile,profileId='9x1:SWSG:unprogrammiertes_SG'),
                  dict(self.profile,selectedEcuId=48),dict(self.profile,requestedGeneration='982')]:
            with self.assertRaises(ValueError):codec.prepare_swsg_coding_metadata(p,self.contract,'ABCDEF012345','2026-10-30')

    def test_explicit_identity_and_date_changes_affect_only_their_own_record(self):
        a=self.call(codec.prepare_swsg_coding_metadata,'ABCDEF012345','2026-10-30')
        b=self.call(codec.prepare_swsg_coding_metadata,'123456ABCDEF','2026-10-30')
        c=self.call(codec.prepare_swsg_coding_metadata,'ABCDEF012345','2028-02-29')
        self.assertEqual(a['records']['repairDate'],b['records']['repairDate'])
        self.assertEqual(a['records']['testerIdentity'],c['records']['testerIdentity'])
        self.assertNotEqual(a['records']['testerIdentity'],b['records']['testerIdentity'])
        self.assertNotEqual(a['records']['repairDate'],c['records']['repairDate'])

    def test_call_inputs_and_later_source_results_are_not_mutated_through_packets(self):
        before=deepcopy((self.profile,self.contract))
        a=self.call(codec.prepare_swsg_coding_metadata,'ABCDEF012345','2026-10-30')
        a['records']['testerIdentity']['requestHex']='FF';a['records'].clear()
        b=self.call(codec.prepare_swsg_coding_metadata,'ABCDEF012345','2026-10-30')
        self.assertEqual(b['records']['testerIdentity']['requestHex'],'2EF198ABCDEF012345')
        self.assertEqual((self.profile,self.contract),before)
