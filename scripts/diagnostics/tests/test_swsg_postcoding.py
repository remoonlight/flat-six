"""Source default preparation only; original job execution has separate evidence."""
from copy import deepcopy
import unittest
from unittest.mock import patch

from scripts.diagnostics import manufacturer_coding as coding
from scripts.diagnostics import swsg_coding_write as codec
from scripts.diagnostics.swsg_source import VERSIONS
from scripts.diagnostics.tests.test_coding_complete_scope import context


class SwsgPostCodingTests(unittest.TestCase):
    def setUp(self):
        self.profile,self.contract,_,self.source,_=context()

    def prepare(self,profile=None,contract=None):
        with patch.object(coding,'_source_profile',return_value=self.source):
            return codec.prepare_swsg_postcoding_default(profile or self.profile,contract or self.contract)

    def test_all_normal_versions_sides_and_generations_use_own_source_default(self):
        count=0
        for pid in VERSIONS:
            for ecu in [47,48]:
                for generation in ['981','982']:
                    profile,contract,_,source,_=context(pid,ecu,generation)
                    with patch.object(coding,'_source_profile',return_value=source):
                        result=codec.prepare_swsg_postcoding_default(profile,contract)
                    self.assertEqual((result['profileId'],result['ecuId'],result['generation']),(pid,ecu,generation))
                    self.assertEqual(result['sourceInputDefaults'],{'Reset_durchfuehren':'Nein','Startdauer':'1'})
                    self.assertFalse(result['resetRequested']);self.assertEqual(result['requests'],[]);count+=1
        self.assertEqual(count,48)

    def test_declared_start_duration_is_not_an_unconditional_wait(self):
        result=self.prepare()
        self.assertEqual(result['sourceDeclaredStartDurationSeconds'],1)
        self.assertEqual((result['waitBeforeSeconds'],result['waitAfterSeconds']),(0,0))

    def test_default_does_not_grant_job_completion_or_write_restore_authority(self):
        result=self.prepare()
        for key in ['executionEnabled','codingWriteQualified','codingRestoreQualified','fullWriteRecipeQualified',
                    'fullPostCodingRecipeQualified','postJobExecuted','deviceIO','vehicleIO']:
            self.assertIs(result[key],False)
        self.assertIsNone(result['writePayload']);self.assertTrue(result['freshCompleteReadbackStillRequired'])
        self.assertTrue(result['sourceDefaultOnly'])

    def test_an_explicit_reset_override_is_not_an_accepted_argument(self):
        for value in [True,False,'Ja','Nein',None]:
            with self.subTest(value=value),self.assertRaises(TypeError):
                codec.prepare_swsg_postcoding_default(self.profile,self.contract,reset=value)

    def test_base_unprogrammed_and_other_units_do_not_inherit_swsg_default(self):
        for pid in ['9x1:SWSG:SWSG_BaseSys','9x1:SWSG:unprogrammiertes_SG','9x1:CAN_CAN_Gateway:known',None,[]]:
            with self.subTest(profile=pid),self.assertRaises(ValueError):
                self.prepare(dict(self.profile,profileId=pid))

    def test_selected_side_and_generation_must_match_the_contract(self):
        for changes in [dict(selectedEcuId=48),dict(requestedGeneration='982'),dict(requestedGeneration=None)]:
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                self.prepare(dict(self.profile,**changes))

    def test_complete_read_source_is_still_a_prerequisite(self):
        for changes in [dict(txId=0x7df),dict(identityConstraints={}),dict(sourceCatalogId='other'),
                        dict(applicationProtocol='kwp'),dict(sourceCommands=['22F1A2'])]:
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                self.prepare(contract=dict(self.contract,**changes))

    def test_returned_input_or_request_mutation_does_not_change_later_preparation(self):
        result=self.prepare();result['sourceInputDefaults']['Reset_durchfuehren']='Ja';result['requests'].append('1101')
        result['resetRequested']=True;result['waitAfterSeconds']=999
        fresh=self.prepare()
        self.assertEqual(fresh['sourceInputDefaults']['Reset_durchfuehren'],'Nein');self.assertEqual(fresh['requests'],[])
        self.assertFalse(fresh['resetRequested']);self.assertEqual(fresh['waitAfterSeconds'],0)

    def test_changed_default_or_added_request_is_rejected(self):
        original=codec._bindings()
        for changes in [dict(inputDefaults={'Reset_durchfuehren':'Ja','Startdauer':'1'}),
                        dict(inputDefaults={'Reset_durchfuehren':'Nein'}),dict(requests=['1101']),
                        dict(waitBeforeSeconds=1),dict(waitAfterSeconds=1),dict(profiles=[])]:
            altered=deepcopy(original);altered[2].update(changes)
            with self.subTest(changes=changes),patch.object(codec,'_bindings',return_value=altered),self.assertRaisesRegex(ValueError,'postcoding-default-unqualified'):
                self.prepare()

    def test_foreign_scope_dataset_does_not_reach_default_preparation(self):
        with patch.object(coding,'_source_profile',return_value=self.source):
            plan=coding.source_coding_plan(self.profile,self.contract)
        plan['completeScopeSource']['datasetSha256']='0'*64
        with patch.object(codec,'source_coding_plan',return_value=plan),self.assertRaisesRegex(ValueError,'complete-scope-mismatch'):
            self.prepare()

    def test_requests_and_contracts_are_not_modified(self):
        profile,contract=deepcopy(self.profile),deepcopy(self.contract)
        self.prepare();self.assertEqual(self.profile,profile);self.assertEqual(self.contract,contract)


if __name__=='__main__':
    unittest.main()
