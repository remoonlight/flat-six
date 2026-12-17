/** Private durable SWSG record coordinator. The internal STN factory supplies
 * ownership; no IPC or vehicle capability registers this component.
 * full per-function recipes and production identity/device qualification remain
 * separate. Only a source session can derive or send PDUs, never this API's
 * caller. Model execution does not confer permission to write a vehicle.
 */
import path from 'node:path';
import {createCodingBackupStore} from './coding-backup-store.mjs';
import {createCodingOperationJournal,codingJournalHash as hash} from './coding-operation-journal.mjs';
import {normalizeSourceCodingBackup} from './source-coding-backup.mjs';
import {codingBlockKey,codingRestorePlan,normalizeStoredCodingBackup} from './diagnostic-preparation.mjs';
import {SWSG_CODING_SOURCES} from './swsg-coding-sources.mjs';

const binding='e50e2ad3ffdc1daee58a28497edf160119feaf486e7ba5c54f4e8a19913a1959';
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sameUnit=(a,b)=>['generation','vin','ecu'].every(k=>a[k]===b[k]);
const bodyHash=b=>hash(Buffer.from(b.dataHex,'hex'));
const scope=b=>hash(JSON.stringify({identity:b.identity,profileId:b.profileId}));
const flags={executionEnabled:false,writePayload:null,codingWriteQualified:false,codingRestoreQualified:false,
 fullWriteClientQualified:false,vehicleVerified:false,automaticWriteRetry:false};

const recipeKeys=['session','access','F198','F199','record-write','readback','postcoding','exit-reset','failure'];
export function requireSwsgRecipeSteps(steps){
 if(!steps||typeof steps!=='object'||Array.isArray(steps)||Object.keys(steps).length!==recipeKeys.length
  ||recipeKeys.some(k=>steps[k]?.status!=='sourced'||typeof steps[k]?.evidence!=='string'||!steps[k].evidence.trim()))
  throw Error('swsg-recipe-step-unresolved');
}

export function createSwsgCodingOperation({directory,desktopDirectory,assertOwned,filesystem}){
 if(typeof assertOwned!=='function'||typeof desktopDirectory!=='function')throw Error('swsg-operation-owner-required');
 const store=createCodingBackupStore({directory,normalizeBackup:normalizeSourceCodingBackup,
  normalizeStoredBackup:normalizeStoredCodingBackup,...(filesystem?{filesystem}:{})});
 const journal=createCodingOperationJournal({directory:path.join(directory,'operations'),...(filesystem?{filesystem}:{})});
 let busy=false;
 const check=()=>{
  const result=assertOwned();
  if(result instanceof Promise)result.catch(()=>{});
  if(result!==undefined&&result!==true)throw Error('swsg-operation-owner-unqualified');
 };
 const normalize=input=>{
  const value=normalizeSourceCodingBackup(structuredClone(input));
  if(!Object.hasOwn(SWSG_CODING_SOURCES,value.profileId)||!['headlamp-left','headlamp-right'].includes(value.identity.ecu))throw Error('swsg-operation-source-unqualified');
  return value;
 };
 async function noUnresolvedForUnit(current){
  for(const old of await journal.list()){
   if(old.integrityError)throw Error('operation-unresolved-prior-write');
   if(old.metadata.mode!=='vehicle'||!(old.requiresReconciliation||old.requiresLockCleanup))continue;
   // A version change cannot evade an unresolved operation on this vehicle/unit.
   const before=(await store.load(old.metadata.backupId)).backup;
   if(sameUnit(before.identity,current.identity))throw Error('operation-unresolved-prior-write');
  }
 }
 function planFor(plan,initial,mode){
  if(!plan||typeof plan.sessionId!=='string'||!plan.sessionId||plan.mode!==mode||plan.profileId!==initial.profileId
   ||plan.ecuId!==({'headlamp-left':47,'headlamp-right':48}[initial.identity.ecu])||plan.sourceHash!==initial.sourceHash
   ||plan.scopeHash!==initial.scopeHash||plan.sourceBindingSha256!==binding||plan.fullWriteRecipeQualified!==false
   ||plan.executionEnabled!==false||!Array.isArray(plan.records)||plan.records.length>initial.blocks.length
   ||!Array.isArray(plan.prewrite)||plan.prewrite.length!==2)throw Error('swsg-operation-preparation-invalid');
  const keys=initial.blocks.map(codingBlockKey),seen=new Set();
  for(const record of plan.records){
   if(!record||!keys.includes(record.key)||record.readRequestHex!=='22'+record.key.slice(4)||seen.has(record.key)
    ||!['requestSha256','positiveResponseSha256','targetSha256'].every(k=>digest(record[k]))
    ||record.positiveResponseSha256!==hash(Buffer.from('6E'+record.readRequestHex.slice(2),'hex')))throw Error('swsg-operation-preparation-invalid');
   seen.add(record.key);
  }
  if(!same(plan.records.map(r=>r.key),[...seen].sort()))throw Error('swsg-operation-preparation-invalid');
  for(const [i,key] of ['testerIdentity','repairDate'].entries()){
   const step=plan.prewrite[i];
   if(step?.key!==key||!digest(step.requestSha256)||step.positiveResponseSha256!==hash(Buffer.from(i?'6EF199':'6EF198','hex')))
    throw Error('swsg-operation-preparation-invalid');
  }
  return structuredClone(plan);
 }
 async function receipt(id,expected,phase,key,requestSha256,targetSha256){
  check();const state=await journal.inspect(id);
  if(state.lastSha256!==expected.lastSha256||state.phase!==phase)throw Error('swsg-operation-checkpoint-changed');
  return {operationId:id,backupId:state.metadata.backupId,eventSha256:state.lastSha256,phase,key,requestSha256,targetSha256};
 }
 async function markFailure(id,error){
  if(!id)return;
  const state=await journal.inspect(id);
  if(['completed','readback-reconciled','failed-before-write','outcome-unknown'].includes(state.phase))return;
  const mutated=state.intended.length>0||state.prewriteIntended.length>0;
  await journal.append(id,mutated?'outcome-unknown':'failed-before-write',{error:String(error?.message||error).slice(0,4000)||'swsg-operation-failed'});
 }
 return {
  isIdle:()=>!busy,
  async run(review,session){
   if(busy)return {ok:false,error:'vehicle-busy',...flags};
   if(!review||!['edit','restore'].includes(review.mode)||!session||!['snapshot','prepare','read_before_record','access','metadata','write_record','readback','abort','close'].every(k=>typeof session[k]==='function'))
    return {ok:false,error:'swsg-operation-request-invalid',...flags};
   const held=structuredClone(review);let id=null,result;const completed=[];let initial,working;
   busy=true;
   try{
    check();requireSwsgRecipeSteps(session.recipeSteps);const reviewed=normalize(held.backup),started=Date.now();
    initial=normalize(await session.snapshot());check();
    if(Date.parse(initial.capturedUtc)<started||codingRestorePlan(reviewed,initial).changedBlocks)throw Error('coding-review-stale');
    await noUnresolvedForUnit(initial);check();
    let first=await store.findOriginal(initial);
    if(!first){const saved=await store.persist(initial);first=await store.firstOriginal(saved.identityKey);}
    if(first?.backup.provenance!=='source-vehicle-read'||first.backup.freshReadProven!==true)throw Error('coding-backup-failed');
    const published=await store.publishOriginal(first.identityKey,await desktopDirectory());check();
    if(!published.saved)throw Error('coding-backup-failed');
    let preparation;
    if(held.mode==='restore'){
     codingRestorePlan(first.backup,initial);
     preparation={mode:'restore',blocks:first.backup.blocks.map(b=>({requestHex:'22'+b.identifierHex,dataHex:b.dataHex}))};
    }else{
     if(!Array.isArray(held.edits)||!held.edits.length||held.edits.length>512)throw Error('swsg-operation-edits-invalid');
     preparation={mode:'edit',edits:held.edits};
    }
    const plan=planFor(await session.prepare(preparation),initial,held.mode);check();working=initial;
    for(const [index,record] of plan.records.entries()){
     check();const readStarted=Date.now(),current=normalize(await session.read_before_record(index));check();
     if(Date.parse(current.capturedUtc)<readStarted||codingRestorePlan(working,current).changedBlocks)throw Error('coding-review-stale');
     await noUnresolvedForUnit(current);check();
     // Every changed record gets a fresh full snapshot and its own operation.
     // Earlier verified records are part of this new snapshot, not overwritten
     // by the original batch view or by a guessed partial backup.
     const saved=await store.persist(current),retained=await store.load(saved.id);check();
     if(!same(retained.backup,current))throw Error('swsg-operation-backup-mismatch');
     const targets=current.blocks.map(b=>({key:codingBlockKey(b),sha256:codingBlockKey(b)===record.key?record.targetSha256:bodyHash(b),changed:codingBlockKey(b)===record.key&&bodyHash(b)!==record.targetSha256}));
     if(!targets.some(t=>t.changed))throw Error('swsg-operation-target-no-longer-changed');
     let state=await journal.begin({mode:'vehicle',ecu:current.identity.ecu,scopeKey:scope(current),backupId:saved.id,targets,prewrite:plan.prewrite});id=state.operationId;
     const accessed=await session.access(await receipt(id,state,'backed-up',record.key,record.requestSha256,record.targetSha256));check();
     if(accessed?.ok!==true||accessed.accessGranted!==true)throw Error('swsg-operation-access-failed');
     for(const step of plan.prewrite){
      check();state=await journal.append(id,'prewrite-intent',{key:step.key,requestSha256:step.requestSha256});
      const returned=await session.metadata(step.key,await receipt(id,state,'prewrite-intent',step.key,step.requestSha256,record.targetSha256));check();
      if(returned?.positiveResponseSha256!==step.positiveResponseSha256)throw Error('swsg-operation-metadata-response-mismatch');
      state=await journal.append(id,'prewrite-returned',{key:step.key,positiveResponseSha256:step.positiveResponseSha256});
     }
     check();state=await journal.append(id,'write-intent',{key:record.key,targetSha256:record.targetSha256});
     const written=await session.write_record(await receipt(id,state,'write-intent',record.key,record.requestSha256,record.targetSha256));check();
     if(written?.positiveResponseSha256!==record.positiveResponseSha256)throw Error('swsg-operation-write-response-mismatch');
     state=await journal.append(id,'write-returned',{key:record.key,targetSha256:record.targetSha256});
     const readbackStarted=Date.now(),actual=normalize(await session.readback());check();
     codingRestorePlan(current,actual);
     if(Date.parse(actual.capturedUtc)<readbackStarted||actual.blocks.some((b,i)=>codingBlockKey(b)!==targets[i].key||bodyHash(b)!==targets[i].sha256))throw Error('swsg-operation-full-readback-mismatch');
     state=await journal.append(id,'block-verified',{key:record.key,targetSha256:record.targetSha256});
     state=await journal.append(id,'completed',{scopeTargetSha256:hash(JSON.stringify(targets.map(({key,sha256})=>({key,sha256}))))});
     completed.push(id);id=null;working=actual;
    }
    result={ok:true,mode:held.mode,recordsVerified:completed.length,operationIds:completed,originalId:first.sha256,...flags};
   }catch(error){
    let journalError=null;
    try{await markFailure(id,error);}catch(e){journalError=String(e?.message||e);}
    try{await session.abort();}catch{/* A missing child cannot authorize a new dispatch. */}
    result={ok:false,error:String(error?.message||error),journalError,operationId:id,completedOperationIds:completed,...flags};
   }finally{
    // A result or timeout cannot release the caller's link ownership. Only its
    // actual session close/release proof permits a subsequent operation.
    let released=false;
    try{const closed=await session.close();released=closed?.released===true&&Array.isArray(closed.errors)&&closed.errors.length===0;}catch{}
    if(released)busy=false;
    result={...result,releaseVerified:released};
    if(!released&&result.ok)result={...result,ok:false,error:'swsg-operation-release-unverified'};
   }
   return result;
  }
 };
}
