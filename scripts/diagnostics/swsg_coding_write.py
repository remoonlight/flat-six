"""Source-bound SWSG write PDUs and postcoding defaults, without I/O.

The 12 normal variants bind only their complete configuration records to the
same table rows used by the existing qualified reader. These are request-layout
bindings, not complete access/prewrite/restore recipes or permission to write.
Separate system metadata declarations never expand that complete coding scope.
There is no CLI, desktop registration, device open, transport or retry here.
Field editing and first-baseline custody remain with their existing owners.
"""
from functools import lru_cache
from pathlib import Path
from datetime import date
import hashlib
import json
import re

from .manufacturer_coding import source_coding_plan

BINDINGS_SHA256='e50e2ad3ffdc1daee58a28497edf160119feaf486e7ba5c54f4e8a19913a1959'
_FLAGS=dict(executionEnabled=False,codingWriteQualified=False,codingRestoreQualified=False,
            fullWriteRecipeQualified=False,writePayload=None,deviceIO=False,vehicleIO=False)


@lru_cache(maxsize=1)
def _bindings():
    raw=Path(__file__).with_name('swsg-coding-write-bindings.json').read_bytes()
    if hashlib.sha256(raw).hexdigest()!=BINDINGS_SHA256:
        raise ValueError('swsg-coding-write-source-mismatch')
    document=json.loads(raw)
    if (document.get('schemaVersion')!=1 or document.get('kind')!='swsg-source-coding-write-bindings'
            or document.get('completeWriteRecipeQualified') is not False
            or document.get('executionEnabled') is not False):
        raise ValueError('swsg-coding-write-source-mismatch')
    metadata=document.get('prewriteMetadata') or {}
    if (metadata.get('fullPrewriteSequenceQualified') is not False
            or metadata.get('toolIdentityProvenanceQualified') is not False):
        raise ValueError('swsg-coding-write-source-mismatch')
    profiles={p['profileId']:p for p in document['profiles']}
    post=document.get('postCodingDefault') or {}
    if (post.get('sourceDefaultOnly') is not True or post.get('executionEnabled') is not False
            or post.get('completePerFunctionPostCodingQualified') is not False
            or set(post.get('profiles',[]))!=set(profiles)):
        raise ValueError('swsg-coding-write-source-mismatch')
    return profiles,metadata,post


RECIPE_STEPS=('session','access','F198','F199','record-write','readback','postcoding','exit-reset','failure')


def _recipe_contexts():
    raw=Path(__file__).with_name('swsg-coding-write-bindings.json').read_bytes()
    if hashlib.sha256(raw).hexdigest()!=BINDINGS_SHA256:
        raise ValueError('swsg-coding-write-source-mismatch')
    return json.loads(raw).get('contexts',[])


def require_swsg_recipe_steps(profile,contract):
    """Execution gate only; pure offline encoders remain available for research."""
    rows=[row for row in _recipe_contexts() if row.get('profileId')==profile.get('profileId')
          and row.get('generation')==contract.get('generation') and row.get('ecuId')==contract.get('ecuId')]
    steps=rows[0].get('recipeSteps') if len(rows)==1 else None
    if (type(steps) is not dict or set(steps)!=set(RECIPE_STEPS)
            or any(type(steps[k]) is not dict or steps[k].get('status')!='sourced'
                   or type(steps[k].get('evidence')) is not str or not steps[k]['evidence'].strip()
                   for k in RECIPE_STEPS)):
        raise ValueError('swsg-recipe-step-unresolved')
    return {k:dict(v) for k,v in steps.items()}


def _context(profile,contract):
    if (type(profile) is not dict or type(contract) is not dict
            or type(profile.get('profileId')) is not str
            or profile.get('selectedEcuId')!=contract.get('ecuId')
            or profile.get('requestedGeneration')!=contract.get('generation')):
        raise ValueError('swsg-coding-write-context-unqualified')
    binding=_bindings()[0].get(profile.get('profileId'))
    if binding is None:
        raise ValueError('swsg-coding-write-profile-unqualified')
    plan=source_coding_plan(profile,contract)
    scope=plan.get('completeScopeSource') or {}
    records={r['readRequestHex']:r for r in binding['records']}
    if (scope.get('sourceFile')!='0.0.0@EcuConfig_SWSG.ec.db'
            or scope.get('sourceSha256')!='bf4ca54cc74157f03c852161f5374a7c345ede883ec0a775d333c32761f39b8c'
            or scope.get('datasetSha256')!=binding['datasetSha256']
            or len(plan['requestGroups'])!=len(records)
            or {g['requestHex'] for g in plan['requestGroups']}!=set(records)
            or any(g['expectedTotalBytes']!=records[g['requestHex']]['dataBytes'] for g in plan['requestGroups'])):
        raise ValueError('swsg-coding-write-complete-scope-mismatch')
    return plan,records


def _record(records,read_request_hex):
    if type(read_request_hex) is not str or read_request_hex not in records:
        raise ValueError('swsg-coding-write-record-unqualified')
    return records[read_request_hex]


def _data(data_hex,record):
    if (type(data_hex) is not str or len(data_hex)!=record['dataBytes']*2
            or re.fullmatch(r'(?:[0-9a-fA-F]{2})+',data_hex) is None):
        raise ValueError('swsg-coding-write-record-length-or-data-invalid')
    return data_hex.upper()


def _encoded(plan,record,data_hex):
    data=_data(data_hex,record)
    return dict(kind='source-coding-write-pdu',profileId=plan['profileId'],ecuId=plan['ecuId'],
        generation=plan['generation'],readRequestHex=record['readRequestHex'],dataBytes=record['dataBytes'],
        requestHex=record['writePrefixHex']+data,positiveResponseHex=record['positiveResponseHex'],
        sourceBindingSha256=BINDINGS_SHA256,**_FLAGS)


def encode_swsg_coding_record(profile,contract,read_request_hex,data_hex):
    """Encode a complete declared record; bytes alone do not prove legal edits."""
    plan,records=_context(profile,contract)
    return _encoded(plan,_record(records,read_request_hex),data_hex)


def validate_swsg_coding_response(profile,contract,read_request_hex,payload_hex):
    """Require the exact source positive SID and identifier, with no trailing data.

    A negative/pending/malformed response is never an acknowledgement. This
    method neither waits, retries nor classifies a vehicle write as complete.
    """
    _,records=_context(profile,contract);record=_record(records,read_request_hex)
    _validate_positive(payload_hex,record['positiveResponseHex'])
    return dict(positiveResponseMatched=True,readbackStillRequired=True,
                sourceBindingSha256=BINDINGS_SHA256,**_FLAGS)


def _validate_positive(payload_hex,expected):
    if type(payload_hex) is not str or re.fullmatch(r'(?:[0-9a-fA-F]{2})+',payload_hex) is None:
        raise ValueError('swsg-coding-write-response-invalid')
    payload=payload_hex.upper()
    if payload.startswith('7F'):
        raise ValueError('swsg-coding-write-response-negative')
    if payload!=expected:
        raise ValueError('swsg-coding-write-response-mismatch')


def _metadata_context(profile,contract):
    plan,_=_context(profile,contract);metadata=_bindings()[1]
    if plan['profileId'] not in metadata['profiles']:
        raise ValueError('swsg-coding-metadata-profile-unqualified')
    return plan,metadata['records']


def prepare_swsg_coding_metadata(profile,contract,tester_id_hex,repair_date):
    """Encode explicit system values, without choosing an identity or write order.

    TESTERID is an opaque six-byte field. Correct length does not prove the
    caller owns an identifier. There is no default, vendor constant or implicit
    clock read. The date is one caller-owned canonical ISO calendar snapshot.
    Full field conversion, prewrite sequencing and ownership stay unqualified.
    """
    plan,records=_metadata_context(profile,contract)
    tester=_data(tester_id_hex,records['testerIdentity'])
    if type(repair_date) is not str:
        raise ValueError('swsg-coding-repair-date-invalid')
    try:day=date.fromisoformat(repair_date)
    except ValueError as error:raise ValueError('swsg-coding-repair-date-invalid') from error
    if day.isoformat()!=repair_date or not 2000<=day.year<=2099:
        raise ValueError('swsg-coding-repair-date-invalid')
    year=day.year-records['repairDate']['yearOffset']
    # The source defines three separate eBCD_P bytes, not binary year/month/day.
    calendar=bytes(((value//10)<<4)|(value%10) for value in [year,day.month,day.day]).hex().upper()
    packets={}
    for kind,data in [('testerIdentity',tester),('repairDate',calendar)]:
        record=records[kind]
        packets[kind]=dict(kind='source-coding-system-metadata-pdu',profileId=plan['profileId'],
            ecuId=plan['ecuId'],generation=plan['generation'],dataBytes=record['dataBytes'],
            requestHex=record['requestPrefixHex']+data,positiveResponseHex=record['positiveResponseHex'],
            sourceBindingSha256=BINDINGS_SHA256,**_FLAGS)
    return dict(kind='source-coding-system-metadata-preparation',records=packets,
        fullPrewriteSequenceQualified=False,toolIdentityProvenanceQualified=False,**_FLAGS)


def validate_swsg_coding_metadata_response(profile,contract,kind,payload_hex):
    """Validate only the named metadata reply; not prewrite/job completion."""
    _,records=_metadata_context(profile,contract)
    if type(kind) is not str or kind not in records:
        raise ValueError('swsg-coding-metadata-record-unqualified')
    _validate_positive(payload_hex,records[kind]['positiveResponseHex'])
    return dict(positiveResponseMatched=True,fullPrewriteSequenceQualified=False,
        toolIdentityProvenanceQualified=False,sourceBindingSha256=BINDINGS_SHA256,**_FLAGS)


def prepare_swsg_postcoding_default(profile,contract):
    """Prepare the source's explicit 'Nein' default, without running a job.

    All 12 normal variants inherit this exact job/request. The original no-reset
    branch skips both waits, even though Startdauer defaults to one second.
    This is not an override resolver or a per-function postcoding recipe. The
    caller still owns current conditions, the write and fresh complete readback.
    No previous job instance, missing input or implicit constructor state is used.
    """
    plan,_=_context(profile,contract);post=_bindings()[2]
    if (plan['profileId'] not in post['profiles']
            or post['inputDefaults']!={'Reset_durchfuehren':'Nein','Startdauer':'1'}
            or post['requests'] or post['waitBeforeSeconds']!=0 or post['waitAfterSeconds']!=0):
        raise ValueError('swsg-postcoding-default-unqualified')
    return dict(kind='source-coding-postjob-default-preparation',profileId=plan['profileId'],
        ecuId=plan['ecuId'],generation=plan['generation'],jobAlias=post['jobAlias'],
        sourceInputDefaults=dict(post['inputDefaults']),sourceDefaultOnly=True,
        resetRequested=False,requests=[],waitBeforeSeconds=0,waitAfterSeconds=0,
        sourceDeclaredStartDurationSeconds=post['declaredStartDurationSeconds'],
        fullPostCodingRecipeQualified=False,postJobExecuted=False,
        freshCompleteReadbackStillRequired=True,sourceBindingSha256=BINDINGS_SHA256,**_FLAGS)


def prepare_swsg_coding_records(profile,contract,blocks):
    """Prepare changed records only after validating the entire declared scope.

    Accepts the existing draft's full before/after buffers and optional XOR
    masks. Validates all buffers before returning any PDU. The caller still
    owns field legality, fresh identity, backup persistence, access and readback.
    """
    plan,records=_context(profile,contract)
    if type(blocks) is not list or len(blocks)!=len(records):
        raise ValueError('swsg-coding-write-complete-record-set-required')
    selected={}
    for block in blocks:
        if (type(block) is not dict
                or not {'requestHex','beforeHex','afterHex'}<=set(block)
                or set(block)-{'requestHex','beforeHex','afterHex','changedBitMaskHex'}):
            raise ValueError('swsg-coding-write-block-invalid')
        record=_record(records,block['requestHex']);key=record['readRequestHex']
        if key in selected:
            raise ValueError('swsg-coding-write-duplicate-record')
        before,after=_data(block['beforeHex'],record),_data(block['afterHex'],record)
        if 'changedBitMaskHex' in block:
            mask=_data(block['changedBitMaskHex'],record)
            if bytes.fromhex(mask)!=bytes(a^b for a,b in zip(bytes.fromhex(before),bytes.fromhex(after),strict=True)):
                raise ValueError('swsg-coding-write-change-mask-mismatch')
        selected[key]=(before,after)
    if set(selected)!=set(records):
        raise ValueError('swsg-coding-write-complete-record-set-required')
    ordered=[g['requestHex'] for g in plan['requestGroups']]
    return dict(kind='source-coding-write-record-preparation',profileId=plan['profileId'],
        ecuId=plan['ecuId'],generation=plan['generation'],completeDeclaredRecordSet=True,
        fullWriteRecipeQualified=False,sourceBindingSha256=BINDINGS_SHA256,
        requests=[_encoded(plan,records[key],selected[key][1]) for key in ordered if selected[key][0]!=selected[key][1]],
        **{k:v for k,v in _FLAGS.items() if k!='fullWriteRecipeQualified'})
