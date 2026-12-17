import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import {spawn} from 'node:child_process';
import {createSwsgCodingClient} from '../apps/desktop/electron/swsg-coding-client.mjs';
import {createSwsgCodingOperation,requireSwsgRecipeSteps} from '../apps/desktop/electron/swsg-coding-operation.mjs';
import {createCodingOperationJournal,codingJournalHash as hash} from '../apps/desktop/electron/coding-operation-journal.mjs';
import {createCodingBackupStore} from '../apps/desktop/electron/coding-backup-store.mjs';
import {normalizeSourceCodingBackup} from '../apps/desktop/electron/source-coding-backup.mjs';
import {reconcileCodingReadback} from '../apps/desktop/electron/diagnostic-preparation.mjs';
import {SWSG_CODING_SOURCES} from '../apps/desktop/electron/swsg-coding-sources.mjs';
import {DME_CODING_SOURCES} from '../apps/desktop/electron/dme-coding-sources.mjs';
const task=path.resolve(process.env.PORSCHE981_SWSG_CHECK_OUTPUT||'.local/obd-swsg-owned-operation-20261030');
await fs.mkdir(task,{recursive:true});
const python=process.env.PORSCHE981_TEST_PYTHON||path.resolve('.local/obd-x431-native-eval-20261013/venv/bin/python3');
const defaultProfile=Object.keys(SWSG_CODING_SOURCES)[0];
const reusedCases=process.env.SWSG_OPERATION_CHECK_PASSED?JSON.parse(await fs.readFile(process.env.SWSG_OPERATION_CHECK_PASSED,'utf8')):[];
const cases=[...reusedCases];let activePhase=null,livePeers=new Set();
const totalWatchdog=setTimeout(()=>{for(const child of livePeers)child.kill();console.error('owned SWSG selfcheck total timeout');process.exit(1);},600000);totalWatchdog.unref();
async function peer(options={}){
 const child=spawn(python,['-X','utf8','-B',path.resolve('scripts/diagnostics/tests/swsg_operation_peer.py')],{cwd:process.cwd(),env:{...process.env,PYTHONPATH:'.',PYTHONIOENCODING:'utf-8'},stdio:['pipe','pipe','pipe']});
 livePeers.add(child);let resolveReady,rejectReady,stderr='',next=0,closedCode;
 const closed=new Promise(resolve=>child.once('close',code=>{closedCode=code;livePeers.delete(child);resolve(code);}));
 const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});const pending=new Map();
 child.stderr.on('data',v=>{stderr=(stderr+v.toString()).slice(-16000);});
 child.once('error',rejectReady);child.once('close',code=>{rejectReady(Error('peer exited '+code+':'+stderr));for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('peer exited '+code+':'+stderr));}});
 const lines=readline.createInterface({input:child.stdout});
 lines.on('line',line=>{const d=JSON.parse(line);if(d.ready){resolveReady(d);return;}const p=pending.get(d.id);if(!p)return;pending.delete(d.id);clearTimeout(p.timer);d.ok?p.resolve(d.value):p.reject(Error(d.error));});
 child.stdin.write(JSON.stringify({profileId:defaultProfile,...options})+'\n');
 let watch;const description=await Promise.race([ready,new Promise((_,reject)=>{watch=setTimeout(()=>reject(Error('source peer startup timeout:'+stderr)),30000);})]).finally(()=>clearTimeout(watch));
 const call=(method,...args)=>new Promise((resolve,reject)=>{const id=++next;activePhase={method,args};
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('source peer call timeout:'+method+':'+stderr));},30000);pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({id,method,args})+'\n');});
 const methods=Object.fromEntries(['snapshot','prepare','read_before_record','access','metadata','write_record','readback','abort','telemetry'].map(m=>[m,(...args)=>call(m,...args)]));
 return {...description,child,closed,methods:{...methods,recipeSteps:structuredClone(fixtureRecipe),async close(){const value=await call('close');await closed;assert.equal(closedCode,0,stderr);return value;}},call};
}
const childOptions=process.env.SWSG_OPERATION_TEST_CHILD?JSON.parse(process.env.SWSG_OPERATION_TEST_CHILD):null;
const temp=childOptions?.directory||await fs.mkdtemp(path.join(os.tmpdir(),'flat-six-owned-swsg-'));
const fixtureRecipePath=path.join(temp,'test-only-recipe.json');
await fs.writeFile(fixtureRecipePath,JSON.stringify(Object.fromEntries(['session','access','F198','F199','record-write','readback','postcoding','exit-reset','failure'].map(k=>[k,{status:'sourced',evidence:'selfcheck-temporary-fixture'}]))));
const fixtureRecipe=JSON.parse(await fs.readFile(fixtureRecipePath,'utf8'));
for(const status of ['unresolved','absent-in-source',undefined]){
 const partial=structuredClone(fixtureRecipe);partial.failure.status=status;
 assert.throws(()=>requireSwsgRecipeSteps(partial),/swsg-recipe-step-unresolved/);
}
requireSwsgRecipeSteps(fixtureRecipe);
async function fixture(name,options={},filesystem){
 const directory=path.join(temp,name);await fs.mkdir(path.join(directory,'desktop'),{recursive:true});
 const p=await peer(options);let owned=true;let lastClose;
 const session={...p.methods,recipeSteps:structuredClone(fixtureRecipe),async close(){lastClose=await p.methods.close();return lastClose;}};
 const engine=createSwsgCodingOperation({directory,desktopDirectory:async()=>path.join(directory,'desktop'),assertOwned(){if(!owned)throw Error('fixture owner invalidated');},...(filesystem?{filesystem}:{})});
 const run=(mode='edit',backup=p.review)=>engine.run({mode,backup,...(mode==='edit'?{edits:p.edits}:{})},session);
 return {directory,p,session,engine,run,revoke:()=>{owned=false;},telemetry:()=>lastClose?.telemetry,journal:createCodingOperationJournal({directory:path.join(directory,'operations')})};
}
async function record(name,work){
 if(reusedCases.includes(name))return;
 if(process.env.SWSG_OPERATION_CHECK_FILTER&&!name.includes(process.env.SWSG_OPERATION_CHECK_FILTER))return;
 await work();cases.push(name);console.log('PASS',name);
}
{
 let callbacks=0;
 const refused=createSwsgCodingOperation({directory:path.join(temp,'recipe-rejected'),desktopDirectory:()=>{callbacks++;},assertOwned:()=>{}});
 const session=Object.fromEntries(['snapshot','prepare','read_before_record','access','metadata','write_record','readback','abort','close'].map(k=>[k,async()=>{callbacks++;return {releaseVerified:true};}]));
 const out=await refused.run({mode:'edit',backup:{}},session);
 assert.equal(out.error,'swsg-recipe-step-unresolved');
 // Only abort and close may run to release an already supplied session.
 assert.equal(callbacks,2);
}
if(childOptions){
 const filesystem=new Proxy(fs,{get(target,key){if(key==='link')return async(a,b)=>{
  await target.link(a,b);let d;try{d=JSON.parse(await target.readFile(b,'utf8'));}catch{}
  if(d?.event?.phase===childOptions.exitPhase)process.exit(87);
 };return target[key];}});
 const f=await fixture('run',{telemetryFile:childOptions.telemetryFile},filesystem);
 await f.run();throw Error('child never reached owned exit phase');
}
if(process.env.SWSG_OPERATION_TEST_MATRIX==='1'){
 const rows=[];let reads=0,access=0,metadata=0,records=0,backups=0,identityReads=0,gatewayPdus=0,statusPdus=0;
 try{
  for(const generation of ['981','982'])for(const ecuId of [47,48])for(const profileId of Object.keys(SWSG_CODING_SOURCES)){
   const f=await fixture('matrix-'+rows.length,{generation,ecuId,profileId}),out=await f.run();
   assert.equal(out.ok,true,JSON.stringify(out));assert.equal(out.recordsVerified,2);assert.equal(out.releaseVerified,true);
   const history=await f.journal.list();assert.equal(history.length,2);assert(history.every(h=>h.phase==='completed'&&h.verified.length===1&&h.prewriteReturned.length===2));
   const saved=(await fs.readdir(f.directory)).filter(n=>/^[a-f0-9]{64}\.json$/.test(n));assert.equal(saved.length,3);backups+=saved.length;
   assert.equal((await fs.readdir(path.join(f.directory,'desktop'))).length,1);
   const t=f.telemetry();assert.equal(t.recordRequests.length,2);
   const identityRequests=f.p.identityCommands.slice(1);
   reads+=t.sent.filter(r=>r.rxId!==0x77A&&r.requestHex.startsWith('22')&&r.requestHex!=='22F1DF'&&!identityRequests.includes(r.requestHex)).length;
   gatewayPdus+=t.sent.filter(r=>r.rxId===0x77A).length;statusPdus+=t.sent.filter(r=>r.rxId!==0x77A&&r.requestHex==='22F1DF').length;
   identityReads+=t.sent.filter(r=>r.rxId!==0x77A&&identityRequests.includes(r.requestHex)).length;
   const accessTrace=t.sent.filter(r=>r.stage==='access'&&r.rxId!==0x77A).map(r=>r.requestHex);
   const originalAccess=['1003','2703','2704DA812CA5','104F','2703','2704DA812CA5'];
   assert.deepEqual(accessTrace,[...f.p.identityCommands,'22F1DF',...originalAccess,...f.p.identityCommands,'22F1DF',...originalAccess]);access+=12;
   metadata+=t.sent.filter(r=>r.stage==='metadata'&&r.requestHex.startsWith('2E')).length;records+=t.recordRequests.length;
   rows.push({generation,ecuId,profileId,legalEditedFields:f.p.edits,completeJournalOperations:history.length,completeOriginalBlocks:f.p.review.blocks.length,countedExchanges:t.sent.length});
   if(rows.length%4===0)console.log('PASS source matrix',rows.length+'/48');
  }
  assert.equal(rows.length,48);assert.equal(reads,3792);assert.equal(access,576);assert.equal(metadata,192);assert.equal(records,96);assert.equal(backups,144);assert.equal(identityReads,5184);
  assert.equal(statusPdus,864);assert.equal(gatewayPdus,10368);
  assert.equal(rows.reduce((n,r)=>n+r.countedExchanges,0),10464+statusPdus+gatewayPdus);
  await fs.writeFile(path.join(task,'operation-matrix.json'),JSON.stringify({passed:true,sourceContexts:48,legalRecordWrites:96,durableFullBackups:144,
   completeRecordOperations:96,completeReadPdus:reads,accessPdus:access,metadataPdus:metadata,identityReadPdus:identityReads,
   identityQualificationSessions:576,gatewayPdus,statusPdus,countedModelExchanges:10464+statusPdus+gatewayPdus,cases:rows,
   sourceCodeAndActualTemporaryFileStoreJournalAndPduTransportUsed:true,identityFirmwareEcuAndFreshnessGuardExplicitModels:true,
   runtimePublished:false,productionVehicleClientQualified:false,deviceIO:false,vehicleIO:false},null,2)+'\n');
 }finally{
  clearTimeout(totalWatchdog);for(const child of livePeers)child.stdin.end();
  await Promise.all([...livePeers].map(child=>new Promise(resolve=>{if(child.exitCode!==null)return resolve();const timer=setTimeout(()=>child.kill(),3000);child.once('close',()=>{clearTimeout(timer);resolve();});})));
  await fs.rm(temp,{recursive:true,force:true});
 }
 process.exit(0);
}
try{
 await record('two legal source edits: independent full backups, access and metadata per record, exact full readback',async()=>{
  const f=await fixture('normal'),out=await f.run();assert.equal(out.ok,true,JSON.stringify(out));assert.equal(out.recordsVerified,2);assert.equal(out.releaseVerified,true);assert.equal(f.engine.isIdle(),true);
  const history=await f.journal.list();assert.equal(history.length,2);const t=f.telemetry();assert.equal(t.recordRequests.length,2);
  const ordered=history.sort((a,b)=>a.createdUtc.localeCompare(b.createdUtc)||a.updatedUtc.localeCompare(b.updatedUtc));
  assert.notEqual(ordered[0].metadata.backupId,ordered[1].metadata.backupId);
  for(const h of history){assert.equal(h.phase,'completed');assert.equal(h.intended.length,1);assert.equal(h.verified.length,1);assert.deepEqual(h.prewriteReturned,['testerIdentity','repairDate']);assert.equal(h.requiresReconciliation,false);}
  const written=t.sent.filter(r=>r.requestHex.startsWith('2E')).map(r=>r.requestHex);assert.equal(written.length,6);
  assert.deepEqual(written.map(s=>s.slice(0,6)),['2EF198','2EF199',t.recordRequests[0].slice(0,6),'2EF198','2EF199',t.recordRequests[1].slice(0,6)]);
  assert.equal(t.sent.filter(r=>r.stage==='access'&&r.requestHex==='2703').length,4);
  const store=createCodingBackupStore({directory:f.directory,normalizeBackup:normalizeSourceCodingBackup});
  const second=(await store.load(ordered[1].metadata.backupId)).backup;const firstId=t.recordRequests[0].slice(2,6);
  assert.equal(second.blocks.find(b=>b.identifierHex===firstId).dataHex,t.recordRequests[0].slice(6));
  const files=await fs.readdir(path.join(f.directory,'desktop'));assert.equal(files.length,1);const originalBytes=await fs.readFile(path.join(f.directory,'desktop',files[0]));
  // A new owned model session restores from the actual first saved baseline;
  // the caller supplies no target bytes and later prewrite snapshots stay distinct.
  const p=await peer({values:t.values});let restoreClose;
  const restoreSession={...p.methods,async close(){restoreClose=await p.methods.close();return restoreClose;}};
  const restored=await f.engine.run({mode:'restore',backup:p.review},restoreSession);assert.equal(restored.ok,true,JSON.stringify(restored));assert.equal(restored.recordsVerified,2);
  assert(Object.values(restoreClose.telemetry.values).every(v=>/^0+$/.test(v)));
  assert.deepEqual(await fs.readFile(path.join(f.directory,'desktop',files[0])),originalBytes);
  assert.equal((await f.journal.list()).length,4);
 });
 for(const [fault,phase] of [['metadata-negative','outcome-unknown'],['record-no-reply','outcome-unknown'],['readback-other-block','outcome-unknown'],['access-negative','failed-before-write']]){
  await record(fault+' stops after first record and never retries',async()=>{
   const f=await fixture(fault,{fault}),out=await f.run();assert.equal(out.ok,false);assert.equal(out.releaseVerified,false);assert.equal(f.engine.isIdle(),false);
   const history=await f.journal.list();assert.equal(history.length,1);assert.equal(history[0].phase,phase);assert.equal(history[0].requiresReconciliation,phase==='outcome-unknown');
   const t=f.telemetry();assert(t.recordRequests.length<=1);assert.equal(t.sent.filter(r=>r.stage==='access'&&r.requestHex==='2703').length,fault==='access-negative'?1:2);
   if(fault==='metadata-negative')assert.equal(t.sent.filter(r=>r.requestHex.startsWith('2E')).length,1);
   if(fault==='access-negative')assert.equal(t.sent.filter(r=>r.requestHex.startsWith('2E')).length,0);
   assert.equal((await f.engine.run({mode:'edit',backup:f.p.review,edits:f.p.edits},f.session)).error,'vehicle-busy');
  });
 }
 for(const fault of ['identity-vin-before-snapshot','identity-hardware-before-snapshot','identity-software-before-snapshot',
  'identity-dsn-before-snapshot','identity-truncated-vin','identity-trailing-vin','identity-empty-serial']){
  await record(fault+' is rejected by actual source identity replies before any operation or mutation',async()=>{
   const f=await fixture(fault,{fault}),out=await f.run();assert.equal(out.ok,false);
   assert.equal((await f.journal.list()).length,0);assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,0);
  });
 }
 for(const fault of ['identity-before-metadata','identity-before-record','identity-part-after-record','identity-serial-before-second']){
  await record(fault+' freezes the owned source flow without another coding record',async()=>{
   const f=await fixture(fault,{fault}),out=await f.run();assert.equal(out.ok,false);
   const records=f.telemetry().recordRequests;assert.equal(records.length,['identity-part-after-record','identity-serial-before-second'].includes(fault)?1:0);
   const history=await f.journal.list();assert.equal(history.length,1);
   assert.equal(history[0].phase,fault==='identity-serial-before-second'?'completed':'outcome-unknown');
   if(fault==='identity-before-metadata')assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,0);
   if(fault==='identity-before-record')assert.deepEqual(history[0].prewriteReturned,['testerIdentity','repairDate']);
  });
 }
 await record('failed durable intent publication sends no metadata and preserves a failed-before-write journal',async()=>{
  let failed=false;const filesystem=new Proxy(fs,{get(target,key){if(key==='link')return async(a,b)=>{if(!failed&&String(b).endsWith('000001.json')){failed=true;throw Error('fixture intent publish failed');}return target.link(a,b);};return target[key];}});
  const f=await fixture('intent-failure',{},filesystem),out=await f.run();assert.equal(out.ok,false);assert.match(out.error,/intent publish failed/);
  assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,0);const rows=await f.journal.list();assert.equal(rows[0].phase,'failed-before-write');
 });
 await record('failure after intent publication sends no metadata but retains the durable unknown intent',async()=>{
  let failed=false;const filesystem=new Proxy(fs,{get(target,key){if(key==='unlink')return async p=>{
   if(!failed&&String(p).includes('.pending-')){let d;try{d=JSON.parse(await target.readFile(p,'utf8'));}catch{}
    if(d?.event?.phase==='prewrite-intent'){failed=true;throw Error('fixture post-publication cleanup failed');}}
   return target.unlink(p);};return target[key];}});
  const f=await fixture('published-intent-failure',{},filesystem),out=await f.run();assert.equal(out.ok,false);
  assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,0);const rows=await f.journal.list();assert.equal(rows[0].phase,'outcome-unknown');assert.equal(rows[0].requiresReconciliation,true);
 });
 await record('second complete backup failure preserves the first verified record and dispatches no second access',async()=>{
  let failed=false;const filesystem=new Proxy(fs,{get(target,key){if(key==='open')return async(p,...args)=>{
   if(!failed&&activePhase?.method==='read_before_record'&&activePhase.args[0]===1&&args[0]==='wx'&&String(p).includes('.pending-')){failed=true;throw Error('fixture second backup failed');}
   return target.open(p,...args);};return target[key];}});
  const f=await fixture('second-backup-failure',{},filesystem),out=await f.run();assert.equal(out.ok,false);assert.match(out.error,/second backup failed/);assert.equal(out.completedOperationIds.length,1);
  assert.equal(f.telemetry().recordRequests.length,1);assert.equal(f.telemetry().sent.filter(r=>r.stage==='access'&&r.requestHex==='2703').length,2);
  const rows=await f.journal.list();assert.equal(rows.length,1);assert.equal(rows[0].phase,'completed');
 });
 await record('changed held review is rejected before access, persistence or any vehicle-write PDU',async()=>{
  const f=await fixture('stale-review');f.p.review.identity.software='STALE';const out=await f.run();assert.equal(out.ok,false);assert.equal((await f.journal.list()).length,0);
  assert.equal(f.telemetry().sent.filter(r=>['access','metadata','write_record'].includes(r.stage)).length,0);
 });
 await record('owner invalidation before snapshot does not read or mutate through the session',async()=>{
  const f=await fixture('owner-invalid');f.revoke();const out=await f.run();assert.equal(out.ok,false);assert.match(out.error,/owner invalidated/);
  assert.equal(f.telemetry().sent.filter(r=>r.stage!=='setup').length,0);
 });
 await record('false or asynchronous ownership checks cannot authorize a session step',async()=>{
  for(const assertOwned of [()=>false,()=>Promise.resolve(true)]){
   const f=await fixture('owner-form-'+cases.length+'-'+Math.random());
   const engine=createSwsgCodingOperation({directory:f.directory,desktopDirectory:async()=>path.join(f.directory,'desktop'),assertOwned});
   const out=await engine.run({mode:'edit',backup:f.p.review,edits:f.p.edits},f.session);assert.equal(out.error,'swsg-operation-owner-unqualified');
   assert.equal(f.telemetry().sent.filter(r=>r.stage!=='setup').length,0);
  }
 });
 await record('an unresolved operation in another unit remains intact without being misparsed as SWSG',async()=>{
  const f=await fixture('other-unit'),[pid,source]=Object.entries(DME_CODING_SOURCES)[0];
  const backup=normalizeSourceCodingBackup({schemaVersion:3,kind:'ecu-coding-backup',identity:{...f.p.review.identity,ecu:'dme',
   unitIdentifiers:source.identityRequests.filter(h=>['1A87','1A91','1A92','1A9E'].includes(h)).sort()
    .map(requestHex=>({requestHex,pduHex:'5A'+requestHex.slice(2)+'01'}))},profileId:pid,
   sourceHash:source.definitionSha256,scopeHash:source.scopeSha256,capturedUtc:'2000-01-01T00:00:00.000Z',provenance:'source-vehicle-read',freshReadProven:true,
   completeness:'source-qualified-complete-record-set',liveVerified:false,blocks:source.completeScopeSource.requestLengths.map(r=>{
    const dataHex='00'.repeat(r.bytes),identifierHex=r.requestHex.slice(2);return {identifierKind:'LID',identifierHex,dataHex,pduHex:'61'+identifierHex+dataHex,sha256:hash(Buffer.from(dataHex,'hex'))};})});
  const store=createCodingBackupStore({directory:f.directory,normalizeBackup:normalizeSourceCodingBackup});const saved=await store.persist(backup);
  const targets=backup.blocks.map((b,i)=>({key:'LID:'+b.identifierHex,sha256:i===0?hash(Buffer.from('A5'.repeat(b.dataHex.length/2),'hex')):b.sha256,changed:i===0}));
  const old=await f.journal.begin({mode:'vehicle',ecu:'dme',scopeKey:hash(JSON.stringify({identity:backup.identity,profileId:pid})),backupId:saved.id,targets});
  const pending=await f.journal.append(old.operationId,'write-intent',{key:targets[0].key,targetSha256:targets[0].sha256});
  const out=await f.run();assert.equal(out.ok,true,JSON.stringify(out));assert.equal((await f.journal.inspect(old.operationId)).lastSha256,pending.lastSha256);
  assert.equal((await f.journal.inspect(old.operationId)).requiresReconciliation,true);
 });
 await record('unchanged legal targets create no metadata, record writes or journal operations',async()=>{
  const f=await fixture('unchanged');f.p.edits=f.p.sameEdits;const out=await f.run();assert.equal(out.ok,true,JSON.stringify(out));assert.equal(out.recordsVerified,0);
  assert.equal((await f.journal.list()).length,0);assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,0);
 });
 async function privateFactory(name,fault){
  const f=await fixture(name+'-review');await f.session.close();
  let reserved=false,token=null,resumed=0;
  const pin={deviceId:'bt:001122334455',adapterModel:'OBDLink MX+',serialBaud:null,generation:'981',
   vehicleHash:hash(Buffer.from(f.p.review.identity.vin)),epoch:1};
  const connection={swsgCodingBinding:()=>pin,matchesSwsgCodingBinding:p=>p===pin,
   reserveDispatch(){if(reserved)return false;reserved=true;return true;},
   async suspendForSession(){return {ok:true};},
   async resumeAfterSession(){reserved=false;resumed++;}};
  const gate={owner:()=>token,tryAcquire(t){if(token)return false;token=t;return true;},release(t){assert.equal(token,t);token=null;}};
  const spawnFn=(exe,args,options)=>{
   assert.equal(exe,python);assert.deepEqual(args,['-X','utf8','-B','-m','scripts.diagnostics.stn_swsg_coding']);
   const child=spawn(exe,['-X','utf8','-B',path.resolve('scripts/diagnostics/tests/swsg_operation_peer.py')],
    {...options,env:{...options.env,PYTHONPATH:'.'}});
   livePeers.add(child);child.once('close',()=>livePeers.delete(child));
   const original=child.stdin.write.bind(child.stdin);let first=true;
   child.stdin.write=(line,...rest)=>{if(first){first=false;line=JSON.stringify({...JSON.parse(line),fault,factoryDispatch:true})+'\n';}return original(line,...rest);};
   return child;
  };
  const client=createSwsgCodingClient({connection,gate,root:process.cwd(),python,spawnFn,directory:path.join(f.directory,'factory'),
   desktopDirectory:async()=>{
    assert.equal(token,'session');assert.equal(connection.reserveDispatch(),false);
    assert.equal((await client.run({mode:'edit',backup:f.p.review,edits:f.p.edits})).error,'vehicle-busy');
    return path.join(f.directory,'desktop');
   }});
  return {f,client,connection,gate,view:()=>({reserved,token,resumed})};
 }
 await record('private factory pins the connected head and blocks concurrent read dispatch through verified release',async()=>{
  const t=await privateFactory('factory-binding');
  const out=await t.client.run({mode:'edit',backup:t.f.p.review,edits:t.f.p.edits});
  assert.equal(out.ok,true,JSON.stringify(out));assert.equal(out.releaseVerified,true);assert.equal(t.client.isIdle(),true);
  assert.deepEqual(t.view(),{reserved:false,token:null,resumed:1});
 });
 for(const fault of ['gateway-vin-before-access','status-before-access','close-fails']){
  await record('private factory '+fault+' refuses reuse until release is confirmed',async()=>{
   const t=await privateFactory('factory-'+fault,fault);
   const out=await t.client.run({mode:'edit',backup:t.f.p.review,edits:t.f.p.edits});
   assert.equal(out.ok,false);assert.equal(out.releaseVerified,false);assert.equal(t.client.isIdle(),false);
   assert.deepEqual(t.view(),{reserved:true,token:'session',resumed:0});
   assert.equal(t.connection.reserveDispatch(),false);
   assert.equal((await t.client.run({mode:'edit',backup:t.f.p.review,edits:t.f.p.edits})).error,'vehicle-busy');
  });
 }
 await record('private factory refuses disconnected, unverified or foreign adapter before spawning',async()=>{
  for(const binding of [null,{adapterModel:'vLinker'},{adapterModel:'ELM327'},{adapterModel:'VNCI'}]){
   const client=createSwsgCodingClient({connection:{swsgCodingBinding:()=>binding},gate:{},directory:path.join(temp,'unopened'),
    desktopDirectory:async()=>{throw Error('unexpected desktop');},spawnFn:()=>{throw Error('unexpected spawn');}});
   assert.equal((await client.run({})).error,'swsg-private-connection-unqualified');
  }
 });
 await record('source session owns the transport between host persistence steps and across source waits',async()=>{
  const f=await fixture('whole-link-ownership');
  const probe=await f.p.call('probeOwnership');assert.deepEqual(probe.errors,['stn-io-in-flight','stn-io-in-flight']);
  assert.deepEqual(probe.closing,{errors:['close-in-progress']});assert.equal(probe.noIo,true);
  assert.equal((await f.run()).ok,true);
 });
 await record('a mismatched durable request receipt cannot send a metadata PDU',async()=>{
  const f=await fixture('receipt-mismatch'),metadata=f.session.metadata;
  f.session.metadata=(kind,receipt)=>metadata(kind,{...receipt,requestSha256:'0'.repeat(64)});
  const out=await f.run();assert.equal(out.ok,false);assert.match(out.error,/durable-receipt-invalid/);
  assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,0);
  const [state]=await f.journal.list();assert.equal(state.phase,'outcome-unknown');assert.equal(state.requiresReconciliation,true);
 });
 await record('record target and request hashes are bound before access, while invalid response definitions fail before journaling',async()=>{
  for(const field of ['targetSha256','requestSha256','positiveResponseSha256']){
   const f=await fixture('record-binding-'+field),prepare=f.session.prepare;
   f.session.prepare=async request=>{const p=await prepare(request);p.records[0][field]='0'.repeat(64);return p;};
   const out=await f.run();assert.equal(out.ok,false);assert.equal(f.telemetry().sent.filter(r=>r.stage==='access'||r.requestHex.startsWith('2E')).length,0);
   const rows=await f.journal.list();
   if(field==='positiveResponseSha256'){assert.equal(out.error,'swsg-operation-preparation-invalid');assert.equal(rows.length,0);}
   else{assert.match(out.error,/durable-receipt-invalid/);assert.equal(rows[0].phase,'failed-before-write');}
  }
 });
 await record('source identity invalidation after known metadata prevents the coding record',async()=>{
  const f=await fixture('identity-invalid'),write=f.session.write_record;
  f.session.write_record=async receipt=>{await f.p.call('invalidateIdentity');return write(receipt);};
  const out=await f.run();assert.equal(out.ok,false);assert.match(out.error,/context-changed/);
  assert.equal(f.telemetry().recordRequests.length,0);assert.equal(f.telemetry().sent.filter(r=>r.requestHex.startsWith('2E')).length,2);
  const [state]=await f.journal.list();assert.deepEqual(state.prewriteReturned,['testerIdentity','repairDate']);assert.equal(state.phase,'outcome-unknown');
 });
 await record('NRC78 on every source request stays in its single counted exchange',async()=>{
  const f=await fixture('pending-all',{fault:'pending-each'}),out=await f.run();assert.equal(out.ok,true,JSON.stringify(out));
  assert.equal(f.telemetry().recordRequests.length,2);assert.equal(f.telemetry().sent.filter(r=>r.stage==='access'&&r.requestHex==='2703').length,4);
 });
 for(const exitPhase of ['prewrite-intent','write-returned']){
  await record('real coordinator exit after '+exitPhase+' preserves history and does not replay across software identities',async()=>{
   const directory=path.join(temp,'exit-'+exitPhase);await fs.mkdir(directory);
   const telemetryFile=path.join(directory,'peer-exit-telemetry.json');
   const child=spawn(process.execPath,[path.resolve('scripts/obd-swsg-operation.selfcheck.mjs')],{cwd:process.cwd(),
    env:{...process.env,SWSG_OPERATION_TEST_CHILD:JSON.stringify({directory,exitPhase,telemetryFile})},stdio:['ignore','pipe','pipe']});
   let stderr='';child.stderr.on('data',v=>{stderr=(stderr+v.toString()).slice(-16000);});child.stdout.resume();
   let watchdog;const code=await new Promise((resolve,reject)=>{watchdog=setTimeout(()=>{child.kill();reject(Error('owned child exit timeout:'+stderr));},30000);child.once('error',reject);child.once('close',resolve);}).finally(()=>clearTimeout(watchdog));
   assert.equal(code,87,stderr);
   let telemetry;const until=Date.now()+5000;
   while(Date.now()<until){try{telemetry=JSON.parse(await fs.readFile(telemetryFile,'utf8'));break;}catch{await new Promise(r=>setTimeout(r,20));}}
   assert(telemetry,'owned Python model peer did not close after parent exit');assert.equal(telemetry.portClosed,true);
   const owned=path.join(directory,'run'),journal=createCodingOperationJournal({directory:path.join(owned,'operations')});
   const [before]=await journal.list();assert.equal(before.phase,exitPhase);assert.equal(before.requiresReconciliation,true);
   assert.equal(telemetry.recordRequests.length,exitPhase==='prewrite-intent'?0:1);
   const restarted=await peer({values:telemetry.values,software:'0002'});let close;
   const engine=createSwsgCodingOperation({directory:owned,desktopDirectory:async()=>path.join(owned,'desktop'),assertOwned(){}});
   const session={...restarted.methods,async close(){close=await restarted.methods.close();return close;}};
   const refused=await engine.run({mode:'edit',backup:restarted.review,edits:restarted.edits},session);
   assert.equal(refused.error,'operation-unresolved-prior-write');assert.equal(close.telemetry.recordRequests.length,0);
   assert.equal(close.telemetry.sent.filter(r=>['access','metadata','write_record'].includes(r.stage)).length,0);
   assert.equal((await journal.inspect(before.operationId)).lastSha256,before.lastSha256);
   // Reconciliation uses a new actual source read; it neither supplies missing
   // metadata acknowledgement nor resumes any step of the crashed operation.
   const fresh=await peer({values:telemetry.values}),checkpoint={lastSha256:before.lastSha256,readStartedUtc:new Date().toISOString()};
   const observed=await fresh.methods.snapshot();await fresh.methods.close();
   const store=createCodingBackupStore({directory:owned,normalizeBackup:normalizeSourceCodingBackup});
   const reconcile=()=>reconcileCodingReadback(journal,before.operationId,observed,id=>store.load(id),checkpoint);
   if(exitPhase==='prewrite-intent'){
    await assert.rejects(reconcile());assert.equal((await journal.inspect(before.operationId)).requiresReconciliation,true);
   }else{
    const reconciled=await reconcile();assert.equal(reconciled.phase,'readback-reconciled');assert.equal(reconciled.verified.length,0);
    const restore=await peer({values:telemetry.values});let restoredClose;
    const next=createSwsgCodingOperation({directory:owned,desktopDirectory:async()=>path.join(owned,'desktop'),assertOwned(){}});
    const restored=await next.run({mode:'restore',backup:restore.review},{...restore.methods,async close(){restoredClose=await restore.methods.close();return restoredClose;}});
    assert.equal(restored.ok,true,JSON.stringify(restored));assert.equal(restored.recordsVerified,1);
    assert(Object.values(restoredClose.telemetry.values).every(v=>/^0+$/.test(v)));
   }
  });
 }
 const out={passed:true,cases:cases.length,checks:cases,sourceLegalFieldsAndPduCodecsUsed:true,realPythonCountedTransportAndNodeDurableStoreJournalComposed:true,
 fakeSerialIdentityFirmwareEcuAndOwnerModelsExplicit:true,fullPerFunctionRecipeOrProductionVehicleClientQualified:false,runtimePublished:false,deviceIO:false,vehicleIO:false};
 await fs.writeFile(path.join(task,'operation-check.json'),JSON.stringify(out,null,2)+'\n');
}finally{
 clearTimeout(totalWatchdog);
 for(const child of livePeers){child.stdin.end();}
 await Promise.all([...livePeers].map(child=>new Promise(resolve=>{if(child.exitCode!==null)return resolve();const timer=setTimeout(()=>{child.kill('SIGKILL');},3000);child.once('close',()=>{clearTimeout(timer);resolve();});})));
 await fs.rm(temp,{recursive:true,force:true});
}
