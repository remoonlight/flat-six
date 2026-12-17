/** LED source reads and first backups; all port and native replies are modeled. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||path.join(import.meta.dirname,'..'));
const moduleAt=name=>import(pathToFileURL(path.join(root,'apps/desktop/electron',name)));
const {validateCodingVehicleAnchor,validateCompleteCodingRead}=await moduleAt('coding-read-evidence.mjs');
const {createCodingWorkspace}=await moduleAt('coding-workspace.mjs');
const fixtures=path.resolve(process.env.PORSCHE981_LED_CODING_CHECK||'.local/R2-06a');
const task=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||fixtures);
await fs.mkdir(task,{recursive:true});
const models=path.join(fixtures,'source-models'),files=(await fs.readdir(models)).filter(f=>/^(led-\d+-\d+|swsg-normal-\d+)-(elm|vnci)\.json$/.test(f)).sort();
assert.equal(files.length,34);
const observed=frames=>{const result=new Map();for(const f of frames){const p=f.result?.pdu;if(f.event==='diagnostic-pdu'&&!p.duringCleanup)result.set(p.requestHex,[...(result.get(p.requestHex)||[]),p.pduHex]);}return result;};
let checks=0;
for(const file of files){
 const model=JSON.parse(await fs.readFile(path.join(models,file),'utf8'));assert.equal(model.syntheticPort,true);
 const index=model.frames.findIndex(f=>f.event==='coding-vehicle-anchor');assert(index>0);
 const doc=model.result,seen=observed(model.frames.slice(index+1));
 const token=validateCodingVehicleAnchor(model.frames[index].result,observed(model.frames.slice(0,index)),doc.vehicleGeneration,doc.vehicleIdentitySha256);
 const identity=validateCompleteCodingRead(doc,seen,token);checks++;
 const led=doc.readContract.sourceIdentityKind==='piwis-led-identity';
 assert.equal(identity.hardware,led?'10987654321':'111');assert.equal(identity.software,led?'0123':'1111');
 const malformed=structuredClone(doc);malformed.codingRead.blocks[0].dataHex+='00';
 assert.throws(()=>validateCompleteCodingRead(malformed,seen,token));checks++;
 const changed=structuredClone(doc);changed.sourceRouteDiscovery.probes[0].ok=!changed.sourceRouteDiscovery.probes[0].ok;
 assert.throws(()=>validateCompleteCodingRead(changed,seen,token));checks++;
 const directory=await fs.mkdtemp(path.join(task,'led-backup-')),desktop=path.join(directory,'Desktop');await fs.mkdir(desktop);
 const workspace=createCodingWorkspace({directory:path.join(directory,'store'),desktopDirectory:async()=>desktop,
  readClient:async()=>({ok:true,result:structuredClone(doc),identity,releaseVerified:true})});
 const first=await workspace.handle({action:'read',ecu:'headlamp-left'},1);assert.equal(first.ok,true,JSON.stringify(first));
 assert.equal(first.snapshot.completeOriginal,true);assert.equal(first.snapshot.fields.length,doc.codingRead.definitionFieldCount);assert(first.snapshot.fields.every(f=>!f.editable));checks++;
 const saved=await fs.readdir(desktop);assert.equal(saved.length,1);const bytes=await fs.readFile(path.join(desktop,saved[0]));
 assert.equal((await workspace.handle({action:'read',ecu:'headlamp-left'},1)).ok,true);
 assert.deepEqual(await fs.readFile(path.join(desktop,saved[0])),bytes);assert.equal((await fs.readdir(desktop)).length,1);checks++;
 for(const action of ['write','restore']){assert.deepEqual(await workspace.handle({action,ecu:'headlamp-left',reviewId:'source-only'},1),{ok:false,error:'coding-client-unavailable'});checks++;}
}
const code=await Promise.all(['coding-read-evidence.mjs','coding-workspace.mjs','uds-coding-sources.mjs'].map(async name=>({name,sha256:createHash('sha256').update(await fs.readFile(path.join(root,'apps/desktop/electron',name))).digest('hex')})));
await fs.writeFile(path.join(task,'desktop-result.json'),JSON.stringify({passed:true,cases:files.length,checks,firstBackupVerified:true,moduleRoot:root,code,modelBoundary:'retained source worker results, validator, immutable backup store and controller; modeled ports/native peers',deviceIO:false,vehicleIO:false,completedMilestonesAdded:0},null,2)+'\n');
console.log('PASS LED source/controller checks',checks);
