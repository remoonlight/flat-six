/** Per-state source originals and immutable backups; no device or vehicle IO. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||path.join(import.meta.dirname,'..'));
const moduleAt=name=>import(pathToFileURL(path.join(root,'apps/desktop/electron',name)));
const {validateCompleteCodingRead,validateCodingVehicleAnchor}=await moduleAt('coding-read-evidence.mjs');
const {createCodingWorkspace}=await moduleAt('coding-workspace.mjs');
const fixtures=path.resolve(process.env.PORSCHE981_CODING_ONLY_CHECK||'.local/obd-coding-only-states-20261030');
const task=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||fixtures);await fs.mkdir(task,{recursive:true});
const models=path.join(fixtures,'source-models'),files=(await fs.readdir(models)).filter(f=>/^only-[0-7]-(981|982)-\d+-(elm|vnci)(?:-(alias|led-nrc))?\.json$/.test(f)).sort();
assert.equal(files.length,44);let checks=0;const cases=[];
for(const file of files){
 const model=JSON.parse(await fs.readFile(path.join(models,file),'utf8'));assert.equal(model.syntheticPort,true);
 const doc=model.result;let seen=new Map(),anchor;
 for(const frame of model.frames){
  if(frame.event==='diagnostic-pdu'&&!frame.result.pdu.duringCleanup){const p=frame.result.pdu;seen.set(p.requestHex,[...(seen.get(p.requestHex)||[]),p.pduHex]);}
  else if(frame.event==='coding-vehicle-anchor'){anchor=validateCodingVehicleAnchor(frame.result,seen,doc.vehicleGeneration,doc.vehicleIdentitySha256);seen=new Map();}
 }
 const identity=validateCompleteCodingRead(doc,seen,anchor);checks++;
 if(doc.codingRead.ecuId===9)assert.equal(identity.software,'12345678');
 for(const mutate of [d=>{d.codingRead.blocks[0].dataHex+='00';},d=>{d.readContract.identityConstraints={};},d=>{d.vehicleIdentitySha256='0'.repeat(64);}]){
  const bad=structuredClone(doc);mutate(bad);assert.throws(()=>validateCompleteCodingRead(bad,seen,anchor));checks++;
 }
 if(doc.codingRead.profileId==='9x1:SWSG:unprogrammiertes_SG'){
  const altered=structuredClone(doc);altered.sourceRouteDiscovery.probes.pop();assert.throws(()=>validateCompleteCodingRead(altered,seen,anchor));checks++;
  const missing=new Map(seen);missing.set('22F1DF',seen.get('22F1DF').slice(0,1));assert.throws(()=>validateCompleteCodingRead(doc,missing,anchor));checks++;
  const swapped=structuredClone(doc);swapped.readContract.txId=doc.codingRead.ecuId===47?0x754:0x725;assert.throws(()=>validateCompleteCodingRead(swapped,seen,anchor));checks++;
 }
 const directory=await fs.mkdtemp(path.join(task,'only-backup-')),desktop=path.join(directory,'Desktop');await fs.mkdir(desktop);
 const workspace=createCodingWorkspace({directory:path.join(directory,'store'),desktopDirectory:async()=>desktop,
  readClient:async()=>({ok:true,result:structuredClone(doc),identity,releaseVerified:true})});
 const request={action:'read',ecu:model.workspaceEcu};const first=await workspace.handle(request,1);
 assert.equal(first.ok,true,JSON.stringify(first));assert.equal(first.snapshot.completeOriginal,true);
 assert.equal(first.snapshot.fields.length,doc.codingRead.definitionFieldCount);assert(first.snapshot.fields.every(f=>!f.editable));checks++;
 const saved=await fs.readdir(desktop);assert.equal(saved.length,1);const bytes=await fs.readFile(path.join(desktop,saved[0]));
 assert.equal((await workspace.handle(request,1)).ok,true);assert.deepEqual(await fs.readFile(path.join(desktop,saved[0])),bytes);assert.equal((await fs.readdir(desktop)).length,1);checks++;
 for(const action of ['write','restore']){assert.deepEqual(await workspace.handle({action,ecu:model.workspaceEcu,reviewId:'source-only'},1),{ok:false,error:'coding-client-unavailable'});checks++;}
 cases.push({file,profileId:doc.codingRead.profileId,generation:doc.vehicleGeneration,ecuId:doc.codingRead.ecuId,identity});
}
const code=await Promise.all(['coding-read-evidence.mjs','coding-workspace.mjs','uds-coding-sources.mjs'].map(async name=>({name,sha256:createHash('sha256').update(await fs.readFile(path.join(root,'apps/desktop/electron',name))).digest('hex')})));
await fs.writeFile(path.join(task,'desktop-result.json'),JSON.stringify({passed:true,cases,checks,firstBackupVerified:true,moduleRoot:root,code,modelBoundary:'retained actual source worker results; UART/native peers modeled; actual validator, immutable store and workspace',deviceIO:false,vehicleIO:false},null,2)+'\n');console.log('PASS coding-only source/controller checks',checks);
