/** Private injection only. Source-sized originals, fields, recipes and the ECU
 * peer below are explicit fixtures; no device, transport or production recipe. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||path.join(import.meta.dirname,'..'));
const moduleAt=relative=>import(pathToFileURL(path.join(root,relative)));
const {createCodingWorkspace}=await moduleAt('apps/desktop/electron/coding-workspace.mjs');
const {createCodingOperationJournal,codingJournalHash:hash}=await moduleAt('apps/desktop/electron/coding-operation-journal.mjs');
const {createCodingBackupStore}=await moduleAt('apps/desktop/electron/coding-backup-store.mjs');
const {normalizeSourceCodingBackup}=await moduleAt('apps/desktop/electron/source-coding-backup.mjs');
const {normalizeStoredCodingBackup}=await moduleAt('apps/desktop/electron/diagnostic-preparation.mjs');
const {SWSG_CODING_SOURCES}=await moduleAt('apps/desktop/electron/swsg-coding-sources.mjs');
const {acceptCodingRead,acceptCodingReview,acceptCodingResult,createCodingDraft,editCodingChoice}=await moduleAt('apps/desktop/src/obd/coding-workspace-state.mjs');
const output=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||'.local/obd-workspace-pipeline-20261030');await fs.mkdir(output,{recursive:true});
const temp=await fs.mkdtemp(path.join(output,'fixtures-')),checks=[];let scenarios=0;
const pid='9x1:SWSG:SWSG_Master_mit_AFS_ab_1310',source=SWSG_CODING_SOURCES[pid];
const sizes={'04A1':137,'04A2':27,'04A3':57,'04A4':29,'04A5':17,'04A6':42,'04A7':11,'04A8':54,'04A9':33,'04AA':26,'04AB':61,'04B0':30,'04FE':3,'0600':3};
const identity={generation:'981',vin:'WP0ZZZ98ZES123456',ecu:'headlamp-left',hardware:'MODEL-HW',software:'MODEL-SW',
 unitIdentifiers:[{requestHex:'220906',pduHex:'620906'+Buffer.from('MODEL-SERIAL').toString('hex').toUpperCase()},
  {requestHex:'22F187',pduHex:'62F187'+Buffer.from('MODEL-PART1').toString('hex').toUpperCase()}]};
const locators={a:'2204A1',b:'2204A2'};
const decoded=blocks=>Object.entries(locators).map(([id,hx])=>{
 const data=blocks.find(b=>b.requestHex===hx).dataHex,currentOptionId=String(parseInt(data.slice(0,2),16));
 return {id,name:'模型选项'+id,group:'模型分组',editable:true,currentDisplay:currentOptionId,currentOptionId,
  options:['0','1','2'].map(id=>({id,label:id}))};
});
async function rig(name,{injected=true,longPdu=true}={}){
 scenarios++;
 const directory=path.join(temp,name),desktop=path.join(directory,'Desktop');await fs.mkdir(desktop,{recursive:true});
 const control={qualified:true,opens:0,reads:0,writes:[],metadata:[],closes:0,release:true,stale:false,failBackup:false,failIntent:false,
  data:Object.fromEntries(Object.entries(sizes).map(([id,n])=>[id,'00'.repeat(n)])),identity:structuredClone(identity)};
 // The fixture qualification lives only in this selfcheck's private directory.
 const recipeFile=path.join(directory,'fixture-recipe.json');await fs.writeFile(recipeFile,JSON.stringify({modelOnly:true,profileId:pid,sourceHash:source.definitionSha256}));
 const recipe=JSON.parse(await fs.readFile(recipeFile,'utf8'));assert.equal(recipe.modelOnly,true);
 const filesystem=new Proxy(fs,{get(target,key){
  if(key==='open')return async(file,flags)=>{
   const handle=await target.open(file,flags);
   if(flags==='wx'&&String(file).includes('.pending-')&&(control.failBackup||control.failIntent&&String(file).includes('/operations/')))
    return new Proxy(handle,{get(h,k){if(k==='sync')return async()=>{throw Error('fixture fsync failure');};const v=h[k];return typeof v==='function'?v.bind(h):v;}});
   return handle;
  };
  return target[key];
 }});
 const journal=createCodingOperationJournal({directory:path.join(directory,'operations')});
 const store=createCodingBackupStore({directory,normalizeBackup:normalizeSourceCodingBackup,normalizeStoredBackup:normalizeStoredCodingBackup});
 const document=()=>{
  const at=control.stale?'2000-01-01T00:00:00.000Z':new Date().toISOString();
  const blocks=Object.entries(sizes).map(([identifierHex])=>{const dataHex=control.data[identifierHex];return {
   identifierKind:'DID',identifierHex,dataHex,pduHex:'62'+identifierHex+dataHex,sha256:hash(Buffer.from(dataHex,'hex')),receivedUtc:at};});
  if(control.mixedAge)blocks[0].receivedUtc='2000-01-01T00:00:00.000Z';
  const fields=decoded(blocks.map(b=>({requestHex:'22'+b.identifierHex,dataHex:b.dataHex})));
  return {ok:true,releaseVerified:true,identity:{...control.identity},result:{vehicleGeneration:'981',readContract:{profileId:pid,ecuId:47,generation:'981',...(control.contractChange?{txId:0x123}:{})},codingRead:{
   profileId:pid,generation:'981',ecuId:47,completeOriginalRead:true,completeVehicleCodingScopeQualified:true,definitionSha256:source.definitionSha256,
   completeScopeSource:{sha256:source.scopeSha256},blocks,fields}}};
 };
 const draftClient=async({context,edits})=>{
  assert.equal(context.sourceHash,source.definitionSha256);const fields=decoded(context.blocks);
  const blocks=context.blocks.map(b=>({requestHex:b.requestHex,beforeHex:b.dataHex,afterHex:b.dataHex}));
  for(const edit of edits){const b=blocks.find(b=>b.requestHex===locators[edit.fieldId]);assert(b);assert(['0','1','2'].includes(edit.optionId));b.afterHex=Number(edit.optionId).toString(16).padStart(2,'0').toUpperCase()+b.afterHex.slice(2);}
  return {ok:true,executionEnabled:false,writePayload:null,profileId:pid,sourceHash:context.sourceHash,scopeHash:context.scopeHash,fields,
   ...(edits.length?{draft:{profileId:pid,sourceDefinitionSha256:context.sourceHash,executionEnabled:false,writePayload:null,
    changes:edits.map(e=>({...e,requestHex:locators[e.fieldId]})),blocks}}:{})};
 };
 const client={capabilities:{adapterModel:'ELM327',longPdu},qualify:({context,identity:i})=>control.qualified&&context.profileId===recipe.profileId&&i.vin===identity.vin,
  async open(){control.opens++;await control.onOpen?.();return {
   prewrite:control.prewrite,
   async writeMetadata(request){
    const state=await journal.inspect(request.operationId);assert.equal(state.phase,'prewrite-intent');assert.equal(state.lastSha256,request.eventSha256);
    assert.equal(state.currentPrewriteKey,request.key);control.metadata.push(request.key);await control.onMetadata?.(request);
    return {positiveResponseSha256:control.prewrite.find(p=>p.key===request.key).positiveResponseSha256};
   },
   async read(){control.reads++;await control.onRead?.(control.reads);return document();},
   async writeBlock(request){
    const state=await journal.inspect(request.operationId);assert.equal(state.phase,'write-intent');assert.equal(state.lastSha256,request.eventSha256);
    const saved=await store.load(state.metadata.backupId);assert.equal(saved.backup.identity.vin,identity.vin);assert.equal(saved.backup.blocks.length,14);
    const key='DID:'+request.readRequestHex.slice(2);assert.equal(state.currentKey,key);assert.equal(state.metadata.targets.find(t=>t.key===key).sha256,hash(Buffer.from(request.dataHex,'hex')));
    control.writes.push(request);await control.beforeSend?.(request,control.writes.length);
    control.data[request.readRequestHex.slice(2)]=request.dataHex;await control.afterSend?.(request,control.writes.length);return {ok:true};
   },async close(){control.closes++;await control.onClose?.();return {released:control.release,errors:control.release?[]:['fixture release failure']};}
  };}
 };
 const workspace=createCodingWorkspace({directory,desktopDirectory:async()=>desktop,readClient:async()=>document(),draftClient,
  ...(injected?{writeClient:client,restoreClient:client}:{}),filesystem});
 const read=async()=>{const r=await workspace.handle({action:'read',ecu:'headlamp-left'},1);assert.equal(r.ok,true,JSON.stringify(r));return r;};
 const preview=async(read,ids=['a'],optionId='1')=>{const r=await workspace.handle({action:'preview',ecu:'headlamp-left',readId:read.snapshot.readId,edits:ids.map(fieldId=>({fieldId,optionId}))},1);assert.equal(r.ok,true,JSON.stringify(r));return r;};
 const send=review=>workspace.handle({action:'write',ecu:'headlamp-left',reviewId:review.review.id},1);
 const files=async()=>Object.fromEntries(await Promise.all((await fs.readdir(desktop)).map(async n=>[n,hash(await fs.readFile(path.join(desktop,n)))])));
 return {directory,desktop,control,workspace,journal,store,client,read,preview,send,files};
}
{
 const f=await rig('no-injection',{injected:false}),r=await f.read(),p=await f.preview(r);assert.equal(r.snapshot.canWrite,false);assert.equal(p.review.canExecute,false);
 for(const action of ['write','restore'])assert.deepEqual(await f.workspace.handle({action,ecu:'headlamp-left',reviewId:p.review.id},1),{ok:false,error:'coding-client-unavailable'});
 assert.equal(f.control.opens,0);checks.push('no injection retains exact production rejection and no client callbacks');
}
{
 const f=await rig('success'),r=await f.read(),files=await f.files(),p=await f.preview(r,['a','b']);assert.equal(p.review.canExecute,true);
 let state=acceptCodingRead(createCodingDraft(),r.snapshot,'headlamp-left');for(const id of ['a','b'])state=editCodingChoice(state,id,'1');state=acceptCodingReview(state,p.review);
 const result=await f.send(p);assert.equal(result.ok,true,JSON.stringify(result));state=acceptCodingResult(state,result.result);
 assert.equal(state.stale,false);assert.equal(state.edits.length,0);assert(state.result.items.every(i=>i.matched));
 assert.equal(f.control.opens,1);assert.equal(f.control.writes.length,2);assert.equal(f.control.reads,4);assert.equal(f.control.closes,1);
 const history=await f.journal.list();assert.equal(history.length,1);assert.equal(history[0].phase,'readback-reconciled');assert(history[0].reconciliation.blocks.every(b=>b.matchesTarget));
 assert.equal((await f.send(p)).error,'coding-read-scope-changed');assert.deepEqual(await f.files(),files);
 const live=await f.read(),restore=await f.workspace.handle({action:'preview-restore',ecu:'headlamp-left',readId:live.snapshot.readId},1);
 assert.equal(restore.review.canExecute,true);assert.equal(restore.review.changes.length,2);
 const restored=await f.workspace.handle({action:'restore',ecu:'headlamp-left',reviewId:restore.review.id},1);assert.equal(restored.ok,true,JSON.stringify(restored));
 assert(restored.result.items.every(i=>i.readbackOptionId==='0'));assert.equal(f.control.writes.length,4);assert.deepEqual(await f.files(),files);
 checks.push('one session, durable prewrite originals and per-record intents precede one send; full readback reconciles; restore uses immutable first baseline only');
}
for(const scenario of ['completed','not-written','foreign-change']){
 const f=await rig('unknown-'+scenario),r=await f.read(),p=await f.preview(r),files=await f.files();
 f.control.afterSend=()=>{if(scenario==='not-written')f.control.data['04A1']='00'.repeat(137);if(scenario==='foreign-change')f.control.data['04A1']='02'+'00'.repeat(136);throw Error('fixture lost reply');};
 const result=await f.send(p);assert.equal(result.error,'coding-result-unconfirmed');assert.equal(result.result.items[0].writeState,'unconfirmed');
 assert.equal((await f.journal.list())[0].requiresReconciliation,true);assert.equal(f.control.writes.length,1);
 assert.equal((await f.send(p)).error,'coding-read-scope-changed');
 const read=await f.read();assert.equal(read.snapshot.reconciliation,scenario);assert.equal(f.control.writes.length,1);assert.deepEqual(await f.files(),files);
 let state=acceptCodingReview(editCodingChoice(acceptCodingRead(createCodingDraft(),r.snapshot,'headlamp-left'),'a','1'),p.review);
 state=acceptCodingResult(state,result.result);state=acceptCodingRead(state,read.snapshot,'headlamp-left',true);
 assert.equal(state.edits.length,scenario==='completed'?0:1);
 if(scenario==='foreign-change'){assert.equal(read.snapshot.canWrite,false);const again=await f.preview(read);assert.equal(again.review.canExecute,false);assert.equal((await f.send(again)).error,'coding-client-unavailable');assert.equal((await f.read()).snapshot.canWrite,true);}
}
checks.push('lost replies reconcile by full reread as completed, not written or foreign change; pending targets retained and never resent automatically');
for(const failed of [false,true]){
 const f=await rig('metadata-'+failed),r=await f.read(),p=await f.preview(r);
 f.control.prewrite=['testerIdentity','repairDate'].map(key=>({key,requestSha256:hash('fixture-'+key),positiveResponseSha256:hash('fixture-reply-'+key)}));
 if(failed)f.control.onMetadata=()=>{throw Error('fixture metadata reply lost');};
 const result=await f.send(p);
 if(failed){
  assert.equal(result.error,'coding-result-unconfirmed');assert.equal(result.result.items[0].writeState,'unexecuted');assert.equal(f.control.writes.length,0);
  const next=await f.workspace.handle({action:'read',ecu:'headlamp-left'},1);assert.equal(next.error,'coding-reconciliation-failed');
  assert.equal((await f.journal.list())[0].requiresReconciliation,true);assert.deepEqual(f.control.metadata,['testerIdentity']);
 }else{assert.equal(result.ok,true,JSON.stringify(result));assert.deepEqual(f.control.metadata,['testerIdentity','repairDate']);assert.equal((await f.journal.list())[0].prewriteReturned.length,2);}
}
checks.push('tester/date writes have separate durable intents and exact acknowledgements; a lost metadata reply cannot be reconciled by original-code data or replayed');
for(const scenario of ['long','unqualified','changed','version','part','serial','missing-identifiers','part-after-write','contract','contract-after-write','stale','mixed-age','backup','intent','reply','readback','release','second-record','open-failed']){
 const f=await rig(scenario,{longPdu:scenario!=='long'}),r=await f.read(),p=await f.preview(r,scenario==='second-record'?['a','b']:['a']),files=await f.files();
 if(scenario==='unqualified')f.control.qualified=false;
 if(scenario==='changed')f.control.data['04A1']='02'+'00'.repeat(136);
 if(scenario==='version')f.control.identity.software='FOREIGN-SW';
 if(['part','serial'].includes(scenario))f.control.identity.unitIdentifiers[scenario==='serial'?0:1].pduHex+='00';
 if(scenario==='missing-identifiers')delete f.control.identity.unitIdentifiers;
 if(scenario==='part-after-write')f.control.onRead=n=>{if(n===2)f.control.identity.unitIdentifiers[1].pduHex+='00';};
 if(scenario==='contract')f.control.contractChange=true;
 if(scenario==='contract-after-write')f.control.onRead=n=>{if(n===2)f.control.contractChange=true;};
 if(scenario==='stale')f.control.stale=true;
 if(scenario==='mixed-age')f.control.mixedAge=true;
 if(scenario==='backup')f.control.failBackup=true;
 if(scenario==='intent')f.control.failIntent=true;
 if(scenario==='reply')f.control.afterSend=()=>{throw Error('fixture lost reply');};
 if(scenario==='readback')f.control.onRead=n=>{if(n===2)f.control.data['04A1']='02'+'00'.repeat(136);};
 if(scenario==='release')f.control.release=false;
 if(scenario==='second-record')f.control.beforeSend=(_,n)=>{if(n===2)throw Error('fixture second record failure');};
 if(scenario==='open-failed')f.control.onOpen=()=>{throw Error('fixture unknown port ownership');};
 const result=await f.send(p);
 if(scenario==='long'){assert.equal(p.review.canExecute,false);assert.equal(result.error,'adapter-long-request-unqualified');}
 else if(scenario==='unqualified')assert.equal(result.error,'coding-client-unavailable');
 else if(scenario==='changed'){assert.equal(result.error,'coding-current-changed');assert.equal(result.snapshot.fields[0].currentOptionId,'2');assert.equal(result.snapshot.canWrite,false);assert.equal(result.snapshot.canRestore,false);}
 else if(['version','part','serial','contract'].includes(scenario))assert.equal(result.error,'coding-read-scope-changed');
 else if(['stale','mixed-age','missing-identifiers'].includes(scenario))assert.equal(result.error,'coding-read-failed');
 else if(['backup','intent'].includes(scenario))assert.equal(result.error,'coding-backup-failed');
 else assert.equal(result.error,'coding-result-unconfirmed');
 if(['long','unqualified','changed','version','part','serial','missing-identifiers','contract','stale','mixed-age','backup','intent'].includes(scenario))assert.equal(f.control.writes.length,0,scenario);
 if(['release','open-failed'].includes(scenario)){assert.equal(f.workspace.isIdle(),false);assert.equal((await f.workspace.handle({action:'read',ecu:'headlamp-left'},1)).error,'vehicle-busy');}
 if(scenario==='second-record'){assert.equal(result.result.items[0].writeState,'succeeded');assert.equal(result.result.items[1].writeState,'unconfirmed');}
 assert.deepEqual(await f.files(),files);
}
checks.push('long/unqualified, changed originals/version, stale reads, fsync/intent failures refuse sending; mismatches freeze; release failure holds busy and partial results preserve per-field state');
{
 const f=await rig('first-baseline-version');await f.read();f.control.identity.software='OTHER-VERSION';
 const next=await f.read();assert.equal(next.snapshot.canPreviewRestore,false);assert.equal(next.snapshot.canWrite,false);assert.equal(next.snapshot.canRestore,false);
 const p=await f.preview(next);assert.equal(p.review.canExecute,false);assert.equal((await f.send(p)).error,'coding-client-unavailable');assert.equal(f.control.opens,0);
 checks.push('an incompatible first baseline cannot qualify either writing or restoration after a software change');
}
{
 const f=await rig('review-binding'),r=await f.read(),p=await f.preview(r);
 assert.equal((await f.workspace.handle({action:'write',ecu:'headlamp-left',reviewId:p.review.id,dataHex:'FF'},1)).error,'coding-workspace-invalid');
 for(const change of [{reviewId:'unknown'},{ecu:'headlamp-right'}])assert.equal((await f.workspace.handle({action:'write',ecu:'headlamp-left',reviewId:p.review.id,...change},1)).error,'coding-read-scope-changed');
 assert.equal((await f.workspace.handle({action:'write',ecu:'headlamp-left',reviewId:p.review.id},2)).error,'coding-read-scope-changed');
 assert.equal((await f.workspace.handle({action:'restore',ecu:'headlamp-left',reviewId:p.review.id},1)).error,'coding-read-scope-changed');
 const invalid=await f.workspace.handle({action:'preview',ecu:'headlamp-left',readId:r.snapshot.readId,edits:[{fieldId:'a',optionId:'foreign'}]},1);assert.equal(invalid.ok,false);
 assert.equal((await f.send(p)).error,'coding-read-scope-changed');assert.equal(f.control.opens,0);
 checks.push('review IDs bind owner/unit/mode/current read and are invalidated by a failed replacement preview');
}
{
 const f=await rig('unresolved-prior'),r=await f.read(),p=await f.preview(r);
 const saved=await f.store.load((await f.store.list()).find(b=>b.original).id),before=saved.backup;
 const state=await f.journal.begin({mode:'vehicle',ecu:'headlamp-left',scopeKey:hash(JSON.stringify({identity:before.identity,profileId:before.profileId})),backupId:saved.sha256,
  targets:before.blocks.map((b,i)=>({key:'DID:'+b.identifierHex,sha256:hash(Buffer.from(i===0?'01'+b.dataHex.slice(2):b.dataHex,'hex')),changed:i===0}))});
 await f.journal.append(state.operationId,'write-intent',{key:'DID:04A1',targetSha256:state.metadata.targets[0].sha256});
 assert.equal((await f.send(p)).error,'coding-reconciliation-failed');assert.equal(f.control.writes.length,0);
 assert.equal((await f.journal.inspect(state.operationId)).requiresReconciliation,true);
 checks.push('a previously unresolved operation on the same vehicle/unit prevents another write before a new durable backup or send');
}
{
 const f=await rig('cancel'),r=await f.read(),p=await f.preview(r);let unblock,entered;
 const wait=new Promise(resolve=>{unblock=resolve;}),ready=new Promise(resolve=>{entered=resolve;});
 f.control.afterSend=async()=>{entered();await wait;};
 const operation=f.send(p);await ready;assert.equal((await f.workspace.handle({action:'read',ecu:'headlamp-left'},2)).error,'vehicle-busy');
 f.workspace.cancelOwned(1);unblock();assert.equal((await operation).error,'coding-result-unconfirmed');assert.equal(f.control.writes.length,1);assert.equal(f.control.closes,1);
 assert.equal(f.workspace.isIdle(),true);assert.equal((await f.journal.list())[0].requiresReconciliation,true);
 checks.push('owner cancellation cannot interrupt/replay a send or admit concurrent work; close happens first and unknown history survives');
}
const code=await Promise.all(['apps/desktop/electron/coding-workspace.mjs','apps/desktop/src/obd/coding-workspace-state.mjs'].map(async p=>({path:p,sha256:hash(await fs.readFile(path.join(root,p)))})));
await fs.writeFile(path.join(output,'pipeline-result.json'),JSON.stringify({passed:true,checks,scenarios,moduleRoot:root,code,fixtureRoot:temp,recipeRegistered:false,productionClientInjected:false,
 modelBoundary:'real workspace/store/journal/presentation state; source-sized synthetic originals, synthetic field codec/recipe and session peer; no head or vehicle',deviceIO:false,vehicleIO:false,completedMilestonesAdded:0},null,2)+'\n');
console.log('PASS coding write pipeline:',checks.length,'groups; model sessions only');
