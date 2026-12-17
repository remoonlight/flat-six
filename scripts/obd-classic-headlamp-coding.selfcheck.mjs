/** Source worker observations, full originals and immutable backups; no device IO. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||path.join(import.meta.dirname,'..'));
const moduleAt=name=>import(pathToFileURL(path.join(root,'apps/desktop/electron',name)));
const {validateCompleteCodingRead}=await moduleAt('coding-read-evidence.mjs');
const {createCodingWorkspace}=await moduleAt('coding-workspace.mjs');
const fixtures=path.resolve(process.env.PORSCHE981_CLASSIC_CODING_CHECK||'.local/obd-classic-headlamp-coding-20261030');
const task=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||fixtures);
await fs.mkdir(task,{recursive:true});
const models=path.join(fixtures,'source-models'),files=(await fs.readdir(models)).filter(f=>/^classic-[1-4]-(981|982)-(elm|vnci)\.json$/.test(f)).sort();
assert.equal(files.length,16);
let checks=0;
for(const file of files){
 const model=JSON.parse(await fs.readFile(path.join(models,file),'utf8'));assert.equal(model.syntheticPort,true);
 const doc=model.result,seen=new Map();
 for(const f of model.frames){const p=f.result?.pdu;if(f.event==='diagnostic-pdu'&&!p.duringCleanup)seen.set(p.requestHex,[...(seen.get(p.requestHex)||[]),p.pduHex]);}
 const identity=validateCompleteCodingRead(doc,seen);assert.equal(identity.hardware,'10987654321');assert.equal(identity.software,'0123');checks++;
 assert.equal(doc.readContract.ecuId,88);assert.equal(doc.codingRead.blocks.length,7);
 for(const mutate of [d=>{d.codingRead.blocks[0].dataHex+='00';},d=>{d.readContract.transportAddressing.transmitAddress=86;},d=>{d.vehicleIdentitySha256='0'.repeat(64);}]){
  const bad=structuredClone(doc);mutate(bad);assert.throws(()=>validateCompleteCodingRead(bad,seen));checks++;
 }
 const directory=await fs.mkdtemp(path.join(task,'classic-backup-')),desktop=path.join(directory,'Desktop');await fs.mkdir(desktop);
 const workspace=createCodingWorkspace({directory:path.join(directory,'store'),desktopDirectory:async()=>desktop,
  readClient:async()=>({ok:true,result:structuredClone(doc),identity,releaseVerified:true})});
 const first=await workspace.handle({action:'read',ecu:'headlamp-sg'},1);assert.equal(first.ok,true,JSON.stringify(first));
 assert.equal(first.snapshot.completeOriginal,true);assert.equal(first.snapshot.fields.length,doc.codingRead.definitionFieldCount);assert(first.snapshot.fields.every(f=>!f.editable));checks++;
 const saved=await fs.readdir(desktop);assert.equal(saved.length,1);const bytes=await fs.readFile(path.join(desktop,saved[0]));
 assert.equal((await workspace.handle({action:'read',ecu:'headlamp-sg'},1)).ok,true);
 assert.deepEqual(await fs.readFile(path.join(desktop,saved[0])),bytes);assert.equal((await fs.readdir(desktop)).length,1);checks++;
 for(const action of ['write','restore']){assert.deepEqual(await workspace.handle({action,ecu:'headlamp-sg',reviewId:'source-only'},1),{ok:false,error:'coding-client-unavailable'});checks++;}
}
const code=await Promise.all(['coding-read-evidence.mjs','coding-workspace.mjs','uds-coding-sources.mjs'].map(async name=>({name,sha256:createHash('sha256').update(await fs.readFile(path.join(root,'apps/desktop/electron',name))).digest('hex')})));
await fs.writeFile(path.join(task,'desktop-result.json'),JSON.stringify({passed:true,cases:files.length,checks,firstBackupVerified:true,moduleRoot:root,code,modelBoundary:'retained real source worker results; validator, backup store and controller; modeled UART/native peers',deviceIO:false,vehicleIO:false},null,2)+'\n');
console.log('PASS classic headlamp source/controller checks',checks);
