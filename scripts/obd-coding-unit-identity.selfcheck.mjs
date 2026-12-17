/** Stored identity and lifecycle regression. Source-sized bytes and all peers
 * are models; no head, vehicle, write recipe or production client is opened. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const host=path.resolve(import.meta.dirname,'..'),root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||host);
const at=name=>import(pathToFileURL(path.join(root,'apps/desktop/electron',name)));
const {normalizeSourceCodingBackup}=await at('source-coding-backup.mjs');
const {normalizeStoredCodingBackup,codingRestorePlan}=await at('diagnostic-preparation.mjs');
const {codingUnitIdentifierRequests,normalizeCodingUnitIdentifiers}=await at('coding-unit-identity.mjs');
const {createCodingBackupStore}=await at('coding-backup-store.mjs');
const {createCodingWorkspace}=await at('coding-workspace.mjs');
const {validateCompleteCodingRead,validateCodingVehicleAnchor}=await at('coding-read-evidence.mjs');
const {UDS_CODING_CONTEXTS}=await at('uds-coding-sources.mjs');
const {DME_CODING_SOURCES}=await at('dme-coding-sources.mjs');
const {PDK_CODING_SOURCES}=await at('pdk-coding-sources.mjs');
const {GATEWAY_CODING_SOURCES}=await at('gateway-coding-sources.mjs');
const {SWSG_CODING_SOURCES}=await at('swsg-coding-sources.mjs');
const output=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||'.local/obd-coding-identity-binding-20261031/check');await fs.mkdir(output,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),profiles=new Set();let checks=0,bindings=0;
const rows=[...UDS_CODING_CONTEXTS,...Object.values(DME_CODING_SOURCES).map(r=>({...r,workspaceEcu:'dme',generations:['981']})),
 ...Object.values(PDK_CODING_SOURCES).map(r=>({...r,workspaceEcu:'pdk',generations:['981']})),
 ...Object.entries(GATEWAY_CODING_SOURCES).map(([profileId,r])=>({...r,profileId,workspaceEcu:'gateway',generations:['981']})),
 ...Object.entries(SWSG_CODING_SOURCES).map(([profileId,r])=>({...r,profileId,workspaceEcu:profileId.includes('Master')?'headlamp-left':'headlamp-right',generations:['981'],
   identityRequests:['22F1A2','22F190','22F1A3','22F187','220906','22F189'],completeScopeSource:{requestLengths:Object.entries({'04A1':137,'04A2':27,'04A3':57,'04A4':29,'04A5':17,'04A6':42,'04A7':11,'04A8':54,'04A9':33,'04AA':26,'04AB':61,'04B0':30,'04FE':3,'0600':3})
    .filter(([id])=>!(profileId.endsWith('_VR06')&&id==='04AB')&&!(profileId.includes('Slave')&&id==='04B0')).map(([id,bytes])=>({requestHex:'22'+id,bytes}))}}))];
const backups=[];
for(const row of rows){
 const requests=row.identityRequests||row.identityFields.map(r=>r.requestHex),expected=codingUnitIdentifierRequests(requests);
 assert(expected.length>0,row.profileId);assert(expected.every(h=>requests.includes(h)));profiles.add(row.profileId);bindings+=expected.length;
 const identity={generation:row.generations[0],vin:'WP0ZZZ98ZES123456',ecu:row.workspaceEcu,hardware:(row.hardwareIdentity?.prefix||'')+'MODEL-HW',
  software:row.softwareIdentityKind==='diagnostic-version'?'KWP-DSN:'+row.identityConstraints.dsnHex:row.softwareIdentityKind==='asam-odx-version'
   ?'ASAM/ODX:'+(Object.hasOwn(GATEWAY_CODING_SOURCES,row.profileId)?row.identityConstraints.versionRules[0].split('#')[0]:row.identityConstraints.versionRules[0]):'MODEL-SW',
  unitIdentifiers:expected.map(requestHex=>({requestHex,pduHex:(requestHex.startsWith('1A')?'5A':'62')+requestHex.slice(2)+'313233'}))};
 const input={schemaVersion:3,kind:'ecu-coding-backup',identity,profileId:row.profileId,targetEcuId:row.ecuId,sourceHash:row.definitionSha256,scopeHash:row.scopeSha256,
  capturedUtc:'2000-01-01T00:00:00.000Z',provenance:'source-vehicle-read',freshReadProven:true,liveVerified:false,completeness:'source-qualified-complete-record-set',
  blocks:row.completeScopeSource.requestLengths.map(r=>{const identifierHex=r.requestHex.slice(2),identifierKind=r.requestHex.startsWith('21')?'LID':'DID',dataHex='00'.repeat(r.bytes);
   return {identifierKind,identifierHex,dataHex,pduHex:(identifierKind==='LID'?'61':'62')+identifierHex+dataHex,sha256:sha(Buffer.from(dataHex,'hex'))};})};
 let backup;try{backup=normalizeSourceCodingBackup(input);}catch(cause){throw Error(row.profileId,{cause});}
 assert.deepEqual(backup.identity.unitIdentifiers,identity.unitIdentifiers);assert.equal(codingRestorePlan(backup,backup).changedBlocks,0);checks+=2;
 for(let i=0;i<expected.length;i++){const changed=structuredClone(backup);changed.identity.unitIdentifiers[i].pduHex+='00';assert.throws(()=>codingRestorePlan(backup,changed),/identity-version-mismatch/);checks++;}
 for(const edit of [v=>v.pop(),v=>v.push(v[0]),v=>{v[0].pduHex='7F2231';},v=>{v[0].requestHex='22F1DF';},v=>{v[0].extra=true;}]){
  const changed=structuredClone(backup);edit(changed.identity.unitIdentifiers);assert.throws(()=>normalizeSourceCodingBackup(changed),/unit-identity-invalid/);checks++;
 }
 const legacy=structuredClone(backup);delete legacy.identity.unitIdentifiers;
 assert.deepEqual(normalizeStoredCodingBackup(legacy),legacy);assert.throws(()=>codingRestorePlan(legacy,legacy),/identity-unproven/);assert.throws(()=>codingRestorePlan(legacy,backup),/identity-unproven/);checks+=3;
 backups.push(backup);
}
assert.equal(profiles.size,221);assert.deepEqual(codingUnitIdentifierRequests(['22F1DF','22F198','22F199','22F18B','22F15B']),[]);checks++;
for(const requests of [[],['22F1DF']]){assert.throws(()=>normalizeCodingUnitIdentifiers([],requests));checks++;}
// Retained actual Python-worker results exercise raw identity extraction across
// UDS/KWP, grouped identities, discovery and Gateway-anchored VINs.
const modelDirs=['.local/obd-coding-only-states-20261030/source-models',
 '.local/obd-classic-headlamp-coding-20261030/source-models',
 '.local/obd-special-state-scope-20261030/source-models'];let actualModels=0;
for(const directory of modelDirs){
 for(const name of (await fs.readdir(path.join(host,directory))).filter(n=>n.endsWith('.json'))){
  const m=JSON.parse(await fs.readFile(path.join(host,directory,name),'utf8'));if(!m.syntheticPort||!m.result?.ok||!m.result.codingRead?.completeOriginalRead)continue;
  let seen=new Map(),anchor;
  if(m.frames?.some(f=>f.event==='coding-vehicle-anchor')||!m.pdus){for(const frame of m.frames){if(frame.event==='diagnostic-pdu'&&!frame.result.pdu.duringCleanup){const p=frame.result.pdu;seen.set(p.requestHex,[...(seen.get(p.requestHex)||[]),p.pduHex]);}
   else if(frame.event==='coding-vehicle-anchor'){anchor=validateCodingVehicleAnchor(frame.result,seen,m.result.vehicleGeneration,m.result.vehicleIdentitySha256);seen=new Map();}}}
  else for(const p of m.pdus){if(!p.duringCleanup)seen.set(p.requestHex,[...(seen.get(p.requestHex)||[]),p.pduHex]);}
  let id;try{id=validateCompleteCodingRead(m.result,seen,anchor);}catch(cause){throw Error(path.join(directory,name),{cause});}
  assert(id.unitIdentifiers.length>0);for(const r of id.unitIdentifiers)assert.equal(r.pduHex,seen.get(r.requestHex)[0]);checks++;actualModels++;
  if(name==='only-0-981-35-elm.json'){
   const changed=structuredClone(m.result),pdus=new Map(seen),pdu='62F187'+Buffer.from('22222222222').toString('hex').toUpperCase();
   pdus.set('22F187',seen.get('22F187').map(()=>pdu));Object.assign(changed.identityInfo.find(r=>r.requestHex==='22F187'),{value:'22222222222',pduSha256:sha(Buffer.from(pdu,'hex'))});
   const other=validateCompleteCodingRead(changed,pdus,anchor);
   for(const key of ['generation','vin','hardware','software'])assert.equal(other[key],id[key]);assert.notDeepEqual(other.unitIdentifiers,id.unitIdentifiers);
   const c=m.result.codingRead,backup=identity=>normalizeSourceCodingBackup({schemaVersion:3,kind:'ecu-coding-backup',identity:{...identity,ecu:m.workspaceEcu},profileId:c.profileId,targetEcuId:c.ecuId,
    sourceHash:c.definitionSha256,scopeHash:c.completeScopeSource.sha256,blocks:c.blocks,capturedUtc:c.blocks.at(-1).receivedUtc,provenance:'source-vehicle-read',freshReadProven:true,liveVerified:false,completeness:'source-qualified-complete-record-set'});
   assert.throws(()=>codingRestorePlan(backup(id),backup(other)),/identity-version-mismatch/);checks++;
  }
 }
}
assert(actualModels>=74);
const baseline=backups[0],temp=await fs.mkdtemp(path.join(output,'identity-')),desktop=path.join(temp,'Desktop');await fs.mkdir(desktop);
const directory=path.join(temp,'store'),store=createCodingBackupStore({directory,normalizeBackup:normalizeSourceCodingBackup,normalizeStoredBackup:normalizeStoredCodingBackup});
const legacy=structuredClone(baseline);delete legacy.identity.unitIdentifiers;const saved=await store.persist(legacy),original=await store.publishOriginal(saved.identityKey,desktop);
const bytes=await fs.readFile(original.filePath),storedBytes=await fs.readFile(path.join(directory,saved.id+'.json'));
await store.persist(baseline);assert.equal((await store.findOriginal(baseline)).sha256,saved.id);assert.deepEqual(await fs.readFile(path.join(directory,saved.id+'.json')),storedBytes);checks+=2;
let current=baseline;
const readClient=async()=>({ok:true,releaseVerified:true,identity:structuredClone(current.identity),result:{vehicleGeneration:current.identity.generation,readContract:{},codingRead:{
 completeOriginalRead:true,completeVehicleCodingScopeQualified:true,profileId:current.profileId,ecuId:rows[0].ecuId,generation:current.identity.generation,
 definitionSha256:current.sourceHash,completeScopeSource:{sha256:current.scopeHash},blocks:current.blocks.map(b=>({...b,receivedUtc:current.capturedUtc})),fields:[]}}});
const workspace=createCodingWorkspace({directory,desktopDirectory:()=>desktop,readClient,draftClient:async({context})=>({ok:true,executionEnabled:false,writePayload:null,profileId:context.profileId,sourceHash:context.sourceHash,scopeHash:context.scopeHash,fields:[]})});
const read=await workspace.handle({action:'read',ecu:baseline.identity.ecu},1);assert.equal(read.ok,true,JSON.stringify(read));assert.equal(read.snapshot.canPreviewRestore,false);assert.equal(read.snapshot.canWrite,false);assert.equal(read.snapshot.canRestore,false);checks+=4;
current=legacy;assert.deepEqual(await workspace.handle({action:'read',ecu:baseline.identity.ecu},1),{ok:false,error:'coding-read-failed'});checks++;
assert.deepEqual(await fs.readFile(original.filePath),bytes);assert.equal((await fs.readdir(desktop)).length,1);checks+=2;
const files=['coding-unit-identity.mjs','source-coding-backup.mjs','coding-read-evidence.mjs','coding-workspace.mjs','diagnostic-preparation.mjs'];
const code=await Promise.all(files.map(async name=>({name,sha256:sha(await fs.readFile(path.join(root,'apps/desktop/electron',name)))})));
await fs.writeFile(path.join(output,'unit-identity-result.json'),JSON.stringify({passed:true,checks,profiles:profiles.size,contexts:rows.length,bindings,actualModels,moduleRoot:root,code,
 legacyBytesPreserved:true,legacyOriginalBlocksRestoreAndWrite:true,deviceIO:false,vehicleIO:false,modelBoundary:'source-sized synthetic backups plus retained actual Python-worker modeled reads'},null,2)+'\n');
console.log('PASS coding unit identity',JSON.stringify({checks,profiles:profiles.size,contexts:rows.length,bindings,actualModels}));
