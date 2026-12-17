"""Test-only NDJSON peer: actual source/session code on a modeled counted UART.
No hardware enumeration, production worker, serial open or device registration.
"""
from pathlib import Path
import hashlib,json,os,sys,traceback
from scripts.diagnostics.manufacturer_read import verified_profile
from scripts.diagnostics.manufacturer_transport import prepared_read_contract
from scripts.diagnostics.manufacturer_coding import read_source_coding,source_coding_plan,SOURCE_CATALOG
from scripts.diagnostics.manufacturer_coding_fields import coding_display_fields,coding_edit_draft
from scripts.diagnostics.pdk_read import _source_profile
from scripts.diagnostics.stn_isotp import StnIsoTpClient
from scripts.diagnostics.stn_swsg_coding import StnSwsgCodingSession
from scripts.diagnostics.x431_coding_access import CodingAccessSource
from scripts.diagnostics.tests.test_stn_isotp import Port
from scripts.diagnostics.bench import FakeClock

# Explicit test-only model qualifications. The pinned production source remains unresolved.
from copy import deepcopy
from scripts.diagnostics import swsg_coding_write as recipe_source
recipe_rows=deepcopy(recipe_source._recipe_contexts())
for row in recipe_rows:
 for step in row['recipeSteps'].values():step.update(status='sourced',evidence='test-only-peer-model')
recipe_source._recipe_contexts=lambda:deepcopy(recipe_rows)

R=Path.cwd();options=json.loads(sys.stdin.readline());library=Path(os.environ.get('PORSCHE981_DEFINITION_ROOT') or '/Users/diwen/Library/Application Support/flat-six/diagnostic-library')
os.environ['PORSCHE981_DEFINITION_ROOT']=str(library)
pid=options['profileId'];generation=options.get('generation','981');ecu=options.get('ecuId',47);fault=options.get('fault')
profile=verified_profile(dict(action='manufacturer-read-coding',profileId=pid,ecuId=ecu,generation=generation,parameterIds=[],sourceBound=True),Path(os.environ.get('PORSCHE981_REALTIME_PREPARATION') or library/'.local/diagnostics/realtime-preparation'))
contract=prepared_read_contract(profile,[],identity_only=True);plan=source_coding_plan(profile,contract)
identity=dict(generation=generation,vin='WP0ZZZ98ZES123456' if generation=='981' else 'WP0ZZZ98ZJS234567',
 ecu='headlamp-left' if ecu==47 else 'headlamp-right',hardware='001',software=options.get('software','0001'))
q=dict(freshRead=True,observedProfileMatch=True,sourceCatalogId=SOURCE_CATALOG,generation=generation,ecuId=ecu,variantLink=dict(profile_id=pid))
clock=FakeClock()
def frames(rx,pdu):
 if len(pdu)<=7:items=[bytes([len(pdu)])+pdu+bytes(7-len(pdu))]
 else:
  items=[bytes([0x10|len(pdu)>>8,len(pdu)&255])+pdu[:6]]
  for i,start in enumerate(range(6,len(pdu),7),1):
   data=pdu[start:start+7];items.append(bytes([0x20|(i&15)])+data+bytes(7-len(data)))
 return ''.join(f'{rx:03X} '+item.hex(' ').upper()+'\r' for item in items).encode()+b'>'
class ModelPort(Port):
 def __init__(self):
  super().__init__(clock);self.values={g['requestHex'][2:]:options.get('values',{}).get(g['requestHex'][2:],'00'*g['expectedTotalBytes']) for g in plan['requestGroups']};self.sent=[];self.records=[];self.stage='setup';self.rx_id=contract['rxId']
  self.identities={'F1A2':contract['identityConstraints']['dsnText'].encode(),'F190':identity['vin'].encode(),
   'F1A3':identity['hardware'].encode(),'F187':b'98163112300','0906':b'0123456789MODEL-SN01','F189':identity['software'].encode(),'F1DF':b'\0'}
  self.gateway={**self.identities,'F1A2':b'Alpha3','F19E':b'CAN/CAN Gateway\0','F18C':b'GATEWAY-SN0001','F191':b'98190706400','F182':b'12345678'}
 def write(self,data):
  if data.startswith(b'ATCRA '):self.rx_id=int(data[6:].strip(),16)
  if self.count is not None:
   raw=bytes.fromhex(data.decode());hx=raw.hex().upper();self.sent.append(dict(stage=self.stage,requestHex=hx,rxId=self.rx_id))
   if raw[0]==0x3e:answer=b'\x7e'+raw[1:]
   elif raw[0]==0x10:answer=b'\x50'+raw[1:2]
   elif raw[0]==0x27:
    answer=b'\x67'+raw[1:2]+(bytes.fromhex('12345678') if raw[1]&1 else b'')
    if fault=='access-negative' and raw[1]&1:answer=bytes.fromhex('7F2735')
   elif raw[0]==0x22:
    key=raw[1:].hex().upper()
    identities=self.gateway if self.rx_id==0x77A else self.identities
    body=identities[key] if key in identities else bytes.fromhex(self.values[key])
    if fault=='gateway-vin-before-access' and self.stage=='access' and self.rx_id==0x77A and key=='F190':body=b'WP0ZZZ98ZES654321'
    if fault=='status-before-access' and self.stage=='access' and self.rx_id!=0x77A and key=='F1DF':body=b'\x04'
    if self.stage=='snapshot' and self.rx_id!=0x77A:
     overrides={'identity-vin-before-snapshot':('F190',b'WP0ZZZ98ZES654321'),
      'identity-hardware-before-snapshot':('F1A3',b'002'),'identity-software-before-snapshot':('F189',b'0002'),
      'identity-dsn-before-snapshot':('F1A2',b'100015'),'identity-truncated-vin':('F190',identity['vin'][:-1].encode()),
      'identity-trailing-vin':('F190',(identity['vin']+'0').encode()),'identity-empty-serial':('0906',b'0123456789'+bytes(10))}
     if fault in overrides and overrides[fault][0]==key:body=overrides[fault][1]
    if fault=='identity-serial-before-second' and self.stage=='read_before_record' and len(self.records)==1 and key=='0906':body=b'0123456789MODEL-SN02'
    if fault=='identity-part-after-record' and self.stage=='readback' and self.records and key=='F187':body=b'98163112301'
    if fault=='identity-before-metadata' and self.stage=='metadata' and key=='F190':body=b'WP0ZZZ98ZES654321'
    if fault=='identity-before-record' and self.stage=='write_record' and key=='F189':body=b'0002'
    answer=b'\x62'+raw[1:]+body
   elif raw[0]==0x2e:
    key=raw[1:3].hex().upper()
    if key in self.values:
     self.values[key]=raw[3:].hex().upper();self.records.append(hx)
     if fault=='readback-other-block':self.values['04A1']='01'+self.values['04A1'][2:]
    answer=b'\x6e'+raw[1:3]
    if fault=='metadata-negative' and key=='F198':answer=bytes.fromhex('7F2E22')
   else:raise AssertionError(hx)
   self.reply=b'' if fault=='record-no-reply' and hx in self.records else ((frames(self.rx_id,bytes([0x7f,raw[0],0x78]))[:-1] if fault=='pending-each' else b'')+frames(self.rx_id,answer))
  return super().write(data)
port=ModelPort()
identity['unitIdentifiers'] = [dict(requestHex=h, pduHex='62'+h[2:]+port.identities[h[2:]].hex().upper())
 for h in ('220906','22F187')]
client=StnIsoTpClient(port,model='OBDLink MX+',device_id='bt:model-no-device',
 allowed_requests={'1003'}|{g['requestHex'] for g in plan['requestGroups']},guard=lambda:None,clock=clock.time,sleeper=clock.sleep)
client.configure_pair(contract['txId'],contract['rxId'],60);client.request('1003',60)
prior=read_source_coding(client,profile,contract,q,60,lambda:None,require_complete_scope=True);assert prior['ok']
review=dict(schemaVersion=3,kind='ecu-coding-backup',identity=identity,profileId=pid,sourceHash=plan['definitionSha256'],scopeHash=plan['completeScopeSource']['sha256'],
 blocks=prior['blocks'],capturedUtc=prior['blocks'][-1]['receivedUtc'],provenance='source-vehicle-read',freshReadProven=True,completeness='source-qualified-complete-record-set',liveVerified=False)
source=_source_profile(pid,ecu,generation=generation);blocks=[dict(requestHex=b['requestHex'],dataHex=b['dataHex']) for b in prior['blocks']]
fields=coding_display_fields(source,blocks,lambda:None,draft_choices=True)
routes={str(f['sourceOffset']):g['requestHex'] for g in source['coding']['requestGroups'] for f in g['fields']}
edits=[];used=set()
for f in fields:
 if (not f['editable'] or not f.get('currentOptionId') or not f.get('options') or routes[f['id']] in used
  or any(word in f['name'].lower() for word in ['预留','保留','reserved'])):continue
 alternative=next((o for o in f['options'] if o['id']!=f['currentOptionId']),None)
 if alternative:
  edits.append(dict(fieldId=f['id'],optionId=alternative['id']));used.add(routes[f['id']])
  if len(edits)==2:break
assert len(edits)==2
# The candidate fields are selected from the actual current source definition;
# any unsupported or contradictory target still fails its existing draft builder.
draft=coding_edit_draft(source,blocks,edits,lambda:None)
assert len([b for b in draft['blocks'] if b['beforeHex']!=b['afterHex']])==2
access=CodingAccessSource((R/'.local/x431-re/2026-09-27-981982/source-supplement/RESETSPEFUNMENU.decoded').read_bytes())
tester=json.loads((R/'.local/obd-project-tester-identity-20261030/source-identity-model.json').read_bytes())
if options.get('factoryDispatch'):
 from unittest.mock import patch
 from scripts.diagnostics.stn_swsg_coding import open_private_swsg_coding
 def modeled_stn(port,**kwargs):return StnIsoTpClient(port,clock=clock.time,sleeper=clock.sleep,**kwargs)
 with patch('scripts.diagnostics.connection.open_selected_port',return_value=(port,'MODEL-PORT')), \
      patch('scripts.diagnostics.stn_isotp.StnIsoTpClient',side_effect=modeled_stn):
  request={k:options[k] for k in ('deviceId','adapterModel','serialBaud','generation','vehicleHash','profileId','identity')}
  request.update(testerIdentity=tester,repairDate='2026-10-30')
  session=open_private_swsg_coding(request,lambda:None)
else:
 session=StnSwsgCodingSession(client,access,profile,contract,q,identity,tester,'2026-10-30',60,lambda:None,request_timeout=600);session.__enter__()
def telemetry():return dict(values=port.values,sent=port.sent,recordRequests=port.records,portClosed=port.closed,deviceIO=False,vehicleIO=False)
same_edits=[dict(fieldId=e['fieldId'],optionId=next(f['currentOptionId'] for f in fields if f['id']==e['fieldId'])) for e in edits]
print(json.dumps(dict(ready=True,recipeSteps=recipe_source.require_swsg_recipe_steps(profile,contract),deviceId=options.get('deviceId'),vehicleHash=options.get('vehicleHash'),review=review,edits=edits,sameEdits=same_edits,sourceFieldGroups=sorted(used),
 identityCommands=['1003']+[r['requestHex'] for r in contract['identityRequests']],peerIsModel=True)),flush=True)
if fault=='close-fails':port.close_error=RuntimeError('modeled port release failed')
try:
 for line in sys.stdin:
  message=json.loads(line);method=message['method'];args=message.get('args',[])
  try:
   assert method in ['snapshot','prepare','read_before_record','access','metadata','write_record','readback','abort','close','telemetry','probeOwnership','invalidateIdentity']
   port.stage=method
   if method=='probeOwnership':
    before=list(port.writes);errors=[]
    for callback in [lambda:client.request('1003',60),lambda:client.configure_pair(contract['txId'],contract['rxId'],60)]:
     try:callback()
     except Exception as error:errors.append(str(error))
    closing=client.close_restore();value=dict(errors=errors,closing=closing,noIo=port.writes==before)
   elif method=='invalidateIdentity':identity['software']='INVALIDATED';value=None
   else:value=telemetry() if method=='telemetry' else getattr(session,method)(*args)
   if method=='close':value={**value,'telemetry':telemetry()}
   print(json.dumps(dict(id=message['id'],ok=True,value=value)),flush=True)
  except BaseException as error:
   print(json.dumps(dict(id=message['id'],ok=False,error=str(error))),flush=True)
  if method=='close':break
finally:
 if session._phase!='closed':session.abort();session.close()
 if options.get('telemetryFile'):Path(options['telemetryFile']).write_text(json.dumps(telemetry(),indent=2)+'\n')
