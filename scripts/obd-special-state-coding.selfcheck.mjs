/** Complete per-state originals, observations and backups; synthetic transports only. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||path.join(import.meta.dirname,'..'));
const moduleAt=name=>import(pathToFileURL(path.join(root,'apps/desktop/electron',name)));
const {validateCompleteCodingRead}=await moduleAt('coding-read-evidence.mjs');
const {createCodingWorkspace}=await moduleAt('coding-workspace.mjs');
const fixtures=path.resolve(process.env.PORSCHE981_SPECIAL_CODING_CHECK||'.local/obd-special-state-scope-20261030');
const task=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||fixtures);
await fs.mkdir(task,{recursive:true});
const models=path.join(fixtures,'source-models'),files=(await fs.readdir(models)).filter(f=>/^special-[0-3]-(981|982)-(elm|vnci)\.json$/.test(f)).sort();
assert.equal(files.length,14);
let checks=0;
for(const file of files){
 const model=JSON.parse(await fs.readFile(path.join(models,file),'utf8'));assert.equal(model.syntheticPort,true);
 const doc=model.result,seen=new Map();
 for(const p of model.pdus)if(!p.duringCleanup)seen.set(p.requestHex,[...(seen.get(p.requestHex)||[]),p.pduHex]);
 const identity=validateCompleteCodingRead(doc,seen);assert.equal(identity.generation,doc.vehicleGeneration);checks++;
 for(const mutate of [d=>{d.codingRead.blocks[0].dataHex+='00';},d=>{d.readContract.identityConstraints={};},d=>{d.vehicleIdentitySha256='0'.repeat(64);}]){
  const bad=structuredClone(doc);mutate(bad);assert.throws(()=>validateCompleteCodingRead(bad,seen));checks++;
 }
 const directory=await fs.mkdtemp(path.join(task,'state-backup-')),desktop=path.join(directory,'Desktop');await fs.mkdir(desktop);
 const workspace=createCodingWorkspace({directory:path.join(directory,'store'),desktopDirectory:async()=>desktop,
  readClient:async()=>({ok:true,result:structuredClone(doc),identity,releaseVerified:true})});
 const request={action:'read',ecu:model.workspaceEcu};const first=await workspace.handle(request,1);
 assert.equal(first.ok,true,JSON.stringify(first));assert.equal(first.snapshot.completeOriginal,true);
 assert.equal(first.snapshot.fields.length,doc.codingRead.definitionFieldCount);assert(first.snapshot.fields.every(f=>!f.editable));checks++;
 const saved=await fs.readdir(desktop);assert.equal(saved.length,1);const bytes=await fs.readFile(path.join(desktop,saved[0]));
 assert.equal((await workspace.handle(request,1)).ok,true);assert.deepEqual(await fs.readFile(path.join(desktop,saved[0])),bytes);
 assert.equal((await fs.readdir(desktop)).length,1);checks++;
 for(const action of ['write','restore']){assert.deepEqual(await workspace.handle({action,ecu:model.workspaceEcu,reviewId:'source-only'},1),{ok:false,error:'coding-client-unavailable'});checks++;}
}
const code=await Promise.all(['coding-read-evidence.mjs','coding-workspace.mjs','uds-coding-sources.mjs','dme-coding-sources.mjs'].map(async name=>({name,sha256:createHash('sha256').update(await fs.readFile(path.join(root,'apps/desktop/electron',name))).digest('hex')})));
await fs.writeFile(path.join(task,'desktop-result.json'),JSON.stringify({passed:true,cases:files.length,checks,firstBackupVerified:true,moduleRoot:root,code,modelBoundary:'retained source workers with synthetic UART/native peers; actual validator, immutable store and workspace',deviceIO:false,vehicleIO:false},null,2)+'\n');
console.log('PASS special-state source/controller checks',checks);
