"""Declared SWSG PDU layout with synthetic record bytes, never vehicle writes."""
from copy import deepcopy
import unittest
from unittest.mock import patch

from scripts.diagnostics import manufacturer_coding as coding
from scripts.diagnostics import swsg_coding_write as codec
from scripts.diagnostics.swsg_source import VERSIONS
from scripts.diagnostics.tests.test_coding_complete_scope import context


class SWSGCodingWriteTests(unittest.TestCase):
    def test_recipe_components_do_not_grant_execution(self):
        rows=codec._recipe_contexts()
        self.assertEqual(len(rows),48)
        for row in rows:
            with self.assertRaisesRegex(ValueError,'swsg-recipe-step-unresolved'):
                codec.require_swsg_recipe_steps({'profileId':row['profileId']},row)
        full=deepcopy(rows[0])
        for step in full['recipeSteps'].values():step.update(status='sourced',evidence='test-only-memory')
        with patch.object(codec,'_recipe_contexts',return_value=[full]):
            self.assertEqual(set(codec.require_swsg_recipe_steps({'profileId':full['profileId']},full)),set(codec.RECIPE_STEPS))
            for missing in [None,'absent-in-source','unresolved']:
                full['recipeSteps']['failure']['status']=missing
                with self.assertRaisesRegex(ValueError,'swsg-recipe-step-unresolved'):
                    codec.require_swsg_recipe_steps({'profileId':full['profileId']},full)

    def setUp(self):
        self.profile,self.contract,_,self.source,self.sizes=context()
        self.key=next(iter(self.sizes))
        self.blocks=[dict(requestHex=h,beforeHex='00'*n,afterHex='00'*n) for h,n in self.sizes.items()]

    def call(self,method,*args):
        with patch.object(coding,'_source_profile',return_value=self.source):
            return method(self.profile,self.contract,*args)

    def test_all_normal_versions_sides_and_generations_encode_declared_records(self):
        cases=0
        for profile in VERSIONS:
            for ecu in [47,48]:
                for generation in ['981','982']:
                    p,c,_,source,sizes=context(profile,ecu,generation)
                    with patch.object(coding,'_source_profile',return_value=source):
                        for h,n in sizes.items():
                            with self.subTest(profile=profile,ecu=ecu,generation=generation,request=h):
                                data=bytes((i*17+5)%256 for i in range(n)).hex()
                                result=codec.encode_swsg_coding_record(p,c,h,data)
                                self.assertEqual(result['requestHex'],'2E'+h[2:]+data.upper())
                                self.assertEqual(result['positiveResponseHex'],'6E'+h[2:])
                                self.assertEqual(result['dataBytes'],n);cases+=1
        self.assertEqual(cases,632)

    def test_source_packet_never_grants_write_restore_or_readback_completion(self):
        result=self.call(codec.encode_swsg_coding_record,self.key,'A5'*self.sizes[self.key])
        for key in ['executionEnabled','codingWriteQualified','codingRestoreQualified','fullWriteRecipeQualified','deviceIO','vehicleIO']:
            self.assertIs(result[key],False)
        self.assertIsNone(result['writePayload'])
        response=self.call(codec.validate_swsg_coding_response,self.key,result['positiveResponseHex'].lower())
        self.assertTrue(response['positiveResponseMatched']);self.assertTrue(response['readbackStillRequired'])
        self.assertFalse(response['codingWriteQualified'])

    def test_generic_unprogrammed_and_other_modules_do_not_inherit_bindings(self):
        for pid in [None,[],True,'9x1:SWSG:SWSG_BaseSys','9x1:SWSG:unprogrammiertes_SG','9x1:OTHER:'+self.profile['profileId'].rsplit(':',1)[1]]:
            p=dict(self.profile,profileId=pid)
            with self.subTest(pid=pid),self.assertRaises(ValueError):
                codec.encode_swsg_coding_record(p,self.contract,self.key,'00'*self.sizes[self.key])

    def test_profile_and_contract_must_match_selected_side_and_generation(self):
        for changes in [dict(selectedEcuId=48),dict(requestedGeneration='982'),dict(requestedGeneration=None)]:
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                codec.encode_swsg_coding_record(dict(self.profile,**changes),self.contract,self.key,'00'*self.sizes[self.key])

    def test_full_existing_read_source_contract_remains_required(self):
        for field,value in [('txId',0x7df),('identityConstraints',{}),('sourceCommands',['1003']),
                            ('applicationProtocol','kwp2000'),('sourceCatalogId','other')]:
            with self.subTest(field=field),patch.object(coding,'_source_profile',return_value=self.source),self.assertRaises(ValueError):
                codec.encode_swsg_coding_record(self.profile,dict(self.contract,**{field:value}),self.key,'00'*self.sizes[self.key])

    def test_omitted_variant_records_and_tool_metadata_are_rejected(self):
        for key in ['2204FF','221098','22F198','22F199','2E04A1','2204a1',None,[],True]:
            with self.subTest(key=key),self.assertRaises(ValueError):
                self.call(codec.encode_swsg_coding_record,key,'00')
        pid=next(p for p in VERSIONS if p.endswith('Slave_ohne_AFS_ab_VR06'))
        p,c,_,source,_=context(pid)
        with patch.object(coding,'_source_profile',return_value=source):
            for h in ['2204AB','2204B0']:
                with self.assertRaises(ValueError):codec.encode_swsg_coding_record(p,c,h,'00')

    def test_complete_scope_dataset_length_and_record_set_conflicts_fail(self):
        with patch.object(coding,'_source_profile',return_value=self.source):plan=coding.source_coding_plan(self.profile,self.contract)
        changes=[]
        for field,value in [('datasetSha256','0'*64),('sourceSha256','0'*64),('sourceFile','other.db')]:
            altered=deepcopy(plan);altered['completeScopeSource'][field]=value;changes.append(altered)
        altered=deepcopy(plan);altered['requestGroups'][0]['expectedTotalBytes']+=1;changes.append(altered)
        altered=deepcopy(plan);altered['requestGroups'].pop();changes.append(altered)
        for altered in changes:
            with patch.object(codec,'source_coding_plan',return_value=altered),self.assertRaises(ValueError):
                codec.encode_swsg_coding_record(self.profile,self.contract,self.key,'00'*self.sizes[self.key])

    def test_data_requires_exact_full_record_bytes(self):
        n=self.sizes[self.key]
        for value in ['','00'*(n-1),'00'*(n+1),'GG'*n,'00 '*n,'0'*(2*n-1),None,bytes(n),True]:
            with self.subTest(value_type=type(value).__name__),self.assertRaises(ValueError):
                self.call(codec.encode_swsg_coding_record,self.key,value)

    def test_negative_pending_unrelated_and_extended_responses_are_not_acknowledgements(self):
        expected='6E'+self.key[2:]
        for payload in ['7F2E78','7F2E22','7F2222','62'+self.key[2:],'6EFFFF',expected+'00',expected[:-2],None,b'abc','GG']:
            with self.subTest(payload=payload),self.assertRaises(ValueError):
                self.call(codec.validate_swsg_coding_response,self.key,payload)

    def test_batch_prepares_changed_records_in_source_order_without_mutating_inputs(self):
        blocks=deepcopy(self.blocks);blocks[0]['afterHex']='A5'*self.sizes[blocks[0]['requestHex']]
        blocks[-1]['afterHex']='5A'*self.sizes[blocks[-1]['requestHex']]
        blocks.reverse();before=deepcopy(blocks)
        result=self.call(codec.prepare_swsg_coding_records,blocks)
        self.assertEqual(blocks,before)
        self.assertEqual([r['readRequestHex'] for r in result['requests']],sorted([blocks[0]['requestHex'],blocks[-1]['requestHex']]))
        self.assertTrue(result['completeDeclaredRecordSet']);self.assertFalse(result['executionEnabled'])

    def test_unchanged_complete_scope_generates_no_write_pdu(self):
        result=self.call(codec.prepare_swsg_coding_records,self.blocks)
        self.assertEqual(result['requests'],[]);self.assertFalse(result['fullWriteRecipeQualified'])

    def test_batch_rejects_missing_duplicate_extra_and_foreign_records(self):
        duplicate=deepcopy(self.blocks);duplicate[-1]=deepcopy(duplicate[0])
        foreign=deepcopy(self.blocks);foreign[-1]['requestHex']='221098'
        for blocks in [None,[],self.blocks[:-1],self.blocks+[self.blocks[0]],duplicate,foreign]:
            with self.subTest(kind=type(blocks).__name__),self.assertRaises(ValueError):
                self.call(codec.prepare_swsg_coding_records,blocks)

    def test_all_buffers_are_validated_even_if_the_invalid_last_record_is_unchanged(self):
        blocks=deepcopy(self.blocks);blocks[0]['afterHex']='FF'*self.sizes[blocks[0]['requestHex']]
        blocks[-1]['beforeHex']=blocks[-1]['afterHex']='00'
        with self.assertRaises(ValueError):self.call(codec.prepare_swsg_coding_records,blocks)

    def test_draft_xor_mask_must_match_complete_buffers(self):
        blocks=deepcopy(self.blocks)
        for b in blocks:b['changedBitMaskHex']='00'*self.sizes[b['requestHex']]
        blocks[0]['afterHex']=blocks[0]['changedBitMaskHex']='A5'*self.sizes[blocks[0]['requestHex']]
        self.assertEqual(len(self.call(codec.prepare_swsg_coding_records,blocks)['requests']),1)
        blocks[0]['changedBitMaskHex']='00'*self.sizes[blocks[0]['requestHex']]
        with self.assertRaises(ValueError):self.call(codec.prepare_swsg_coding_records,blocks)

    def test_unexpected_block_attributes_are_not_execution_authority(self):
        blocks=deepcopy(self.blocks);blocks[0]['executionEnabled']=True
        with self.assertRaises(ValueError):self.call(codec.prepare_swsg_coding_records,blocks)

    def test_source_metadata_tampering_is_rejected(self):
        codec._bindings.cache_clear()
        with patch.object(codec.Path,'read_bytes',return_value=b'{}'),self.assertRaisesRegex(ValueError,'source-mismatch'):
            codec._bindings()
        codec._bindings.cache_clear()

    def test_returned_packet_mutation_cannot_change_source_bindings(self):
        result=self.call(codec.encode_swsg_coding_record,self.key,'00'*self.sizes[self.key])
        result['positiveResponseHex']='6EFFFF';result['requestHex']='FF'
        fresh=self.call(codec.encode_swsg_coding_record,self.key,'00'*self.sizes[self.key])
        self.assertEqual(fresh['positiveResponseHex'],'6E'+self.key[2:])
        self.assertTrue(fresh['requestHex'].startswith('2E'+self.key[2:]))
