import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createCodingOperationJournal, codingJournalHash } from './coding-operation-journal.mjs';
import { createCodingBackupStore } from './coding-backup-store.mjs';
import { normalizeSourceCodingBackup } from './source-coding-backup.mjs';
import { codingBlockKey, codingRestorePlan, normalizeStoredCodingBackup, reconcileCodingReadback } from './diagnostic-preparation.mjs';
import { UDS_CODING_CONTEXTS } from './uds-coding-sources.mjs';

const targets = { 'headlamp-left':47, 'headlamp-right':48, gateway:9, dme:1, pdk:2,
  ...Object.fromEntries(UDS_CODING_CONTEXTS.map(row => [row.workspaceEcu, row.ecuId])) };
const fields = { capability:['action','ecu'], read:['action','ecu'], backup:['action','ecu'],
  preview:['action','ecu','readId','edits'], 'preview-restore':['action','ecu','readId'],
  write:['action','ecu','reviewId'], restore:['action','ecu','reviewId'] };
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 240;
const fail = error => ({ok:false,error});

/** Only the private owned transport client supplies originals. IPC accepts no
 * backup bytes, imported IDs, identity, request lists or source formulas. */
export function createCodingWorkspace({directory,desktopDirectory,readClient,draftClient,writeClient,restoreClient,isVehicleBusy=()=>false,filesystem}) {
  const store = createCodingBackupStore({directory,normalizeBackup:normalizeSourceCodingBackup,
    normalizeStoredBackup:normalizeStoredCodingBackup,...(filesystem ? {filesystem} : {})});
  const journal = createCodingOperationJournal({directory:path.join(directory,'operations'),...(filesystem ? {filesystem} : {})});
  let busy = false;
  const cancelled = new Set();
  const snapshots = new Map();
  let pendingDraft = null;
  // Private dependency injection only. Production main supplies neither client.
  // A client synchronously qualifies the exact source/scope and opens one
  // exclusive session. open/read/close never write coding/system metadata;
  // writeBlock and
  // optional writeMetadata run only after their durable intent receipt.
  const clientFor=mode=>mode==='restore'?restoreClient:writeClient;
  const qualified=(client,context,identity,mode)=>{
    try{
      if(!client||typeof client.open!=='function'||typeof client.qualify!=='function')return false;
      const result=client.qualify(structuredClone({context,identity,mode}));
      if(result instanceof Promise)result.catch(()=>{});
      return result===true;
    }catch{return false;}
  };
  const longRequest=(client,blocks)=>client?.capabilities?.longPdu!==true
    &&blocks.some(b=>b.beforeHex!==b.afterHex&&(b.requestHex.length+b.afterHex.length)/2>7);
  async function decodedSnapshot(held,read,ecu){
    const {backup,value,identity}=ownedBackup(read,ecu,false,undefined,held.context.contract);
    codingRestorePlan(held.backup,backup);
    const context={...held.context,blocks:backup.blocks.map(b=>({requestHex:readRequest(b),dataHex:b.dataHex}))};
    const result=await draftClient({context:structuredClone(context),edits:[]});
    if(!validDraft(result,context)||!Array.isArray(result.fields)||result.fields.length!==held.snapshot.fields.length
      ||new Set(result.fields.map(f=>f.id)).size!==result.fields.length
      ||!Array.isArray(value.fields)||value.fields.length!==result.fields.length
      ||result.fields.some(f=>!held.snapshot.fields.some(v=>v.id===f.id&&v.name===f.name&&v.group===f.group)
        ||!value.fields.some(v=>v.id===f.id&&v.name===f.name&&v.group===f.group&&v.currentDisplay===f.currentDisplay)))throw Error('coding-read-failed');
    const snapshot={...held.snapshot,readId:randomUUID(),identity,fields:structuredClone(result.fields),
      canWrite:held.snapshot.canPreviewRestore&&qualified(writeClient,context,identity,'edit'),canRestore:held.snapshot.canPreviewRestore&&qualified(restoreClient,context,identity,'restore')};
    delete snapshot.reconciliation;
    return {...held,backup,context,snapshot,value};
  }
  async function execute(request,owner){
    const held=snapshots.get(owner),mode=request.action==='restore'?'restore':'edit',client=clientFor(mode),review=held?.review;
    if(!held||held.snapshot.ecu!==request.ecu||!review||review.id!==request.reviewId||review.mode!==mode)return fail('coding-read-scope-changed');
    if(!qualified(client,held.context,held.backup.identity,mode))return fail('coding-client-unavailable');
    if(longRequest(client,review.blocks))return fail('adapter-long-request-unqualified');
    if(!review.canExecute||!(mode==='restore'?held.snapshot.canRestore:held.snapshot.canWrite))return fail('coding-client-unavailable');
    // Consume before awaiting. No error path can reuse this confirmation.
    delete held.review;busy=true;
    let session,state,actualRead,fresh,changed=false,error=null,releaseVerified=true,phase='read';
    const written=new Set(),verified=new Set(),check=()=>{
      if(cancelled.has(owner)||snapshots.get(owner)!==held)throw Error('coding-read-scope-changed');
      if(!qualified(client,held.context,held.backup.identity,mode))throw Error('coding-client-unavailable');
      if(longRequest(client,review.blocks))throw Error('adapter-long-request-unqualified');
    };
    const resultItems=complete=>review.changes.map(change=>{
      const key=review.fieldRequests?.[change.fieldId]&&blockKeyForRequest(review.fieldRequests[change.fieldId]);
      const confirmed=complete||key&&verified.has(key),attempted=key?written.has(key):written.size>0;
      return {fieldId:change.fieldId,writeState:confirmed?'succeeded':attempted?'unconfirmed':'unexecuted',
        ...(Object.hasOwn(change,'targetTextValue')?{readbackTextValue:confirmed?change.targetTextValue:null}
          :Object.hasOwn(change,'targetPhysicalValue')?{readbackPhysicalValue:confirmed?change.targetPhysicalValue:null}
            :{readbackOptionId:confirmed?change.targetOptionId:null})};
    });
    try{
      check();releaseVerified=false;session=await client.open({context:structuredClone(held.context),identity:structuredClone(held.backup.identity),mode,owner});
      if(!session||!['read','writeBlock','close'].every(k=>typeof session[k]==='function'))throw Error('coding-client-unavailable');
      const prewrite=structuredClone(session.prewrite??[]);
      if(!Array.isArray(prewrite)||prewrite.length>2||prewrite.some((p,i)=>!p||Object.keys(p).sort().join(',')!=='key,positiveResponseSha256,requestSha256'
        ||p.key!==['testerIdentity','repairDate'][i]||!['requestSha256','positiveResponseSha256'].every(k=>/^[a-f0-9]{64}$/.test(p[k]||'')))
        ||prewrite.length&&typeof session.writeMetadata!=='function')throw Error('coding-client-unavailable');
      check();const started=new Date().toISOString();actualRead=await session.read();check();
      const current=ownedBackup(actualRead,request.ecu,false,started,held.context.contract).backup;
      try{changed=!!codingRestorePlan(held.backup,current).changedBlocks;}catch{throw Error('coding-read-scope-changed');}
      if(changed){fresh=await decodedSnapshot(held,actualRead,request.ecu);fresh.snapshot.canWrite=false;fresh.snapshot.canRestore=false;throw Error('coding-current-changed');}
      phase='backup';const first=await store.firstOriginal(held.baselineIdentityKey);check();
      if(!first||first.sha256!==held.baselineSha256)throw Error('coding-backup-failed');
      if(mode==='restore'){
        const plan=codingRestorePlan(first.backup,current);
        if(plan.blocks.some((b,i)=>b.targetHex!==review.blocks[i]?.afterHex))throw Error('coding-read-scope-changed');
      }
      for(const old of await journal.list()){
        if(old.integrityError)throw Error('coding-reconciliation-failed');
        if(old.metadata.mode==='vehicle'&&(old.requiresReconciliation||old.requiresLockCleanup)){
          const before=(await store.load(old.metadata.backupId)).backup;
          if(['generation','vin','ecu'].every(k=>before.identity[k]===current.identity[k]))throw Error('coding-reconciliation-failed');
        }
      }
      const saved=await store.persist(current),retained=await store.load(saved.id);check();
      if(JSON.stringify(retained.backup)!==JSON.stringify(current))throw Error('coding-backup-failed');
      const targets=current.blocks.map((b,i)=>({key:codingBlockKey(b),sha256:codingJournalHash(Buffer.from(review.blocks[i].afterHex,'hex')),
        changed:b.dataHex!==review.blocks[i].afterHex}));
      state=await journal.begin({mode:'vehicle',ecu:request.ecu,scopeKey:codingJournalHash(JSON.stringify({identity:current.identity,profileId:current.profileId})),backupId:saved.id,targets,
        ...(prewrite.length?{prewrite}:{})});
      phase='write';
      for(const step of prewrite){
        check();state=await journal.append(state.operationId,'prewrite-intent',{key:step.key,requestSha256:step.requestSha256});
        check();const response=await session.writeMetadata({key:step.key,operationId:state.operationId,eventSha256:state.lastSha256,requestSha256:step.requestSha256});
        check();if(response?.positiveResponseSha256!==step.positiveResponseSha256)throw Error('coding-result-unconfirmed');
        state=await journal.append(state.operationId,'prewrite-returned',{key:step.key,positiveResponseSha256:step.positiveResponseSha256});
      }
      let working=current;
      for(const block of review.blocks.filter(b=>b.beforeHex!==b.afterHex)){
        check();const key=blockKeyForRequest(block.requestHex),target=targets.find(t=>t.key===key);
        state=await journal.append(state.operationId,'write-intent',{key,targetSha256:target.sha256});
        check();written.add(key);
        // Exactly one dispatch per record. The transport derives its own PDU.
        const reply=await session.writeBlock({readRequestHex:block.requestHex,dataHex:block.afterHex,
          operationId:state.operationId,eventSha256:state.lastSha256});
        check();if(reply?.ok!==true)throw Error('coding-result-unconfirmed');
        state=await journal.append(state.operationId,'write-returned',{key,targetSha256:target.sha256});
        const readStarted=new Date().toISOString();actualRead=await session.read();check();
        const observed=ownedBackup(actualRead,request.ecu,false,readStarted,held.context.contract).backup;codingRestorePlan(current,observed);
        if(observed.blocks.some((b,i)=>b.dataHex!==(codingBlockKey(b)===key?block.afterHex:working.blocks[i].dataHex)))throw Error('coding-result-unconfirmed');
        state=await journal.append(state.operationId,'block-verified',{key,targetSha256:target.sha256});
        verified.add(key);working=observed;
      }
      // A separate final full read catches a later record changing an earlier one.
      const checkpoint={lastSha256:state.lastSha256,readStartedUtc:new Date().toISOString()};
      actualRead=await session.read();check();const observed=ownedBackup(actualRead,request.ecu,false,checkpoint.readStartedUtc,held.context.contract).backup;
      codingRestorePlan(current,observed);
      if(observed.blocks.some((b,i)=>codingJournalHash(Buffer.from(b.dataHex,'hex'))!==targets[i].sha256))throw Error('coding-result-unconfirmed');
      state=await reconcileCodingReadback(journal,state.operationId,observed,id=>store.load(id),checkpoint);
      fresh=await decodedSnapshot(held,actualRead,request.ecu);check();
    }catch(cause){
      error=String(cause?.message||cause);
      if(error==='operation-unresolved-prior-write')error='coding-reconciliation-failed';
      if(phase==='backup'&&!['coding-read-scope-changed','coding-reconciliation-failed','coding-client-unavailable'].includes(error))error='coding-backup-failed';
      if(state){
        try{state=await journal.inspect(state.operationId);
          if(!['readback-reconciled','completed','outcome-unknown','failed-before-write'].includes(state.phase))
            state=await journal.append(state.operationId,state.intended.length||state.prewriteIntended.length?'outcome-unknown':'failed-before-write',{error:error.slice(0,4000)||'coding-write-failed'});
        }catch{error='coding-result-unconfirmed';}
      }
    }finally{
      if(session){try{const closed=await session.close();releaseVerified=closed?.released===true&&Array.isArray(closed.errors)&&!closed.errors.length;}catch{releaseVerified=false;}}
      if(releaseVerified)busy=false;
    }
    if(!releaseVerified){snapshots.delete(owner);return fail('coding-result-unconfirmed');}
    if(error){
      if(state?.intended.length||state?.prewriteIntended.length||written.size){snapshots.delete(owner);return {ok:true,error:'coding-result-unconfirmed',result:{reviewId:review.id,items:resultItems(false)}};}
      if(error==='coding-current-changed'&&fresh){snapshots.set(owner,fresh);return {...fail(error),snapshot:fresh.snapshot};}
      return fail(['coding-read-scope-changed','coding-backup-failed','coding-reconciliation-failed','coding-client-unavailable'].includes(error)?error:'coding-read-failed');
    }
    if(cancelled.has(owner)||!fresh){snapshots.delete(owner);return fail('coding-result-unconfirmed');}
    snapshots.set(owner,fresh);
    const items=review.changes.map(change=>{
      const field=fresh.snapshot.fields.find(f=>f.id===change.fieldId);
      return {fieldId:change.fieldId,writeState:'succeeded',...(Object.hasOwn(change,'targetTextValue')?{readbackTextValue:field.text?.currentValue??null}
        :Object.hasOwn(change,'targetPhysicalValue')?{readbackPhysicalValue:field.numeric?.currentValue??null}:{readbackOptionId:field.currentOptionId})};
    });
    return {ok:true,result:{reviewId:review.id,items,snapshot:fresh.snapshot}};
  }
  return {
    isIdle:()=>!busy,
    cancelOwned(owner) { cancelled.add(owner);snapshots.delete(owner);if(pendingDraft?.owner===owner)pendingDraft.abort.abort(); },
    async handle(request,owner) {
      const keys = request && !Array.isArray(request) && Object.hasOwn(fields,request.action) && fields[request.action];
      if (!keys || Object.keys(request).some(k=>!keys.includes(k)) || !text(request.ecu)
        || ['preview','preview-restore'].includes(request.action) && !text(request.readId)
        || ['write','restore'].includes(request.action) && !text(request.reviewId)
        || request.action === 'preview' && (!Array.isArray(request.edits) || !request.edits.length || request.edits.length > 512
          || request.edits.some(e=>!e || Array.isArray(e) || Object.keys(e).length!==2 || !text(e.fieldId)
            || ['optionId','physicalValue','textValue'].filter(k=>Object.hasOwn(e,k)).length!==1
            || Object.hasOwn(e,'optionId')&&!text(e.optionId)
            || Object.hasOwn(e,'physicalValue')&&(!text(e.physicalValue)||e.physicalValue.length>128)
            || Object.hasOwn(e,'textValue')&&(typeof e.textValue!=='string'||e.textValue.length>4095)
            || Object.keys(e).some(k=>!['fieldId','optionId','physicalValue','textValue'].includes(k))))) return fail('coding-workspace-invalid');
      const supported = Object.hasOwn(targets,request.ecu) && typeof readClient === 'function';
      if (request.action === 'capability') return {ok:true,readReady:supported,backupReady:supported};
      if (!supported || ['write','restore'].includes(request.action)&&!clientFor(request.action==='restore'?'restore':'edit')
        || ['preview','preview-restore'].includes(request.action) && typeof draftClient!=='function') return fail('coding-client-unavailable');
      if (busy || isVehicleBusy()) return fail('vehicle-busy');
      if (cancelled.has(owner)) return fail('coding-read-failed');
      if(['write','restore'].includes(request.action))return execute(request,owner);
      if(request.action==='preview-restore'){
        const held=snapshots.get(owner);
        if(!held||held.snapshot.ecu!==request.ecu||held.snapshot.readId!==request.readId)return fail('coding-read-scope-changed');
        if(!held.snapshot.canPreviewRestore)return fail('coding-restore-failed');
        delete held.review;
        busy=true;const abort=new AbortController();pendingDraft={owner,abort};
        try{
          const first=await store.firstOriginal(held.baselineIdentityKey);
          if(!first||first.sha256!==held.baselineSha256)throw new Error('coding-restore-failed');
          const plan=codingRestorePlan(first.backup,held.backup);
          const context={...held.context,blocks:first.backup.blocks.map(b=>({
            requestHex:(b.identifierKind==='LID'?'21':'22')+b.identifierHex,dataHex:b.dataHex}))};
          const result=await draftClient({context:structuredClone(context),edits:[]},abort.signal);
          if(cancelled.has(owner)||snapshots.get(owner)!==held||!validDraft(result,context))throw new Error('coding-restore-failed');
          const changes=restoreFieldChanges(held.snapshot.fields,result.fields);
          const rawDiffs=plan.blocks.filter(b=>b.changed).map((b,index)=>({
            name:`原码 ${index+1}`,beforeHex:b.beforeHex,targetHex:b.targetHex}));
          const blocks=plan.blocks.map(b=>({requestHex:readRequest(b),beforeHex:b.beforeHex,afterHex:b.targetHex}));
          const canExecute=held.snapshot.canRestore&&changes.length>0&&qualified(restoreClient,held.context,held.backup.identity,'restore')&&!longRequest(restoreClient,blocks);
          const review={id:randomUUID(),readId:request.readId,mode:'restore',canExecute,
            changes,conditions:[rawDiffs.length?'与当前单元首次完整原码比较；未解析字段保留在原码差异中。':'当前单元与首次完整原码一致，无需恢复。',
              ...(canExecute?[]:['恢复执行(未完成)。'])],rawDiffs};
          held.review={...structuredClone(review),blocks};return {ok:true,review};
        }catch{return fail('coding-restore-failed');}finally{pendingDraft=null;busy=false;}
      }
      if(request.action==='preview'){
        const held=snapshots.get(owner);
        if(!held||held.snapshot.ecu!==request.ecu||held.snapshot.readId!==request.readId)return fail('coding-read-scope-changed');
        delete held.review;
        const edits=structuredClone(request.edits);
        for(const edit of edits){
          const field=held.snapshot.fields.find(f=>f.id===edit.fieldId);
          if(!field?.editable || (Object.hasOwn(edit,'textValue') ? !field.text
            : Object.hasOwn(edit,'physicalValue') ? !field.numeric : field.numeric||field.text||!field.options.some(o=>o.id===edit.optionId)))return fail('coding-workspace-invalid');
        }
        if(new Set(edits.map(e=>e.fieldId)).size!==edits.length)return fail('coding-workspace-invalid');
        busy=true;const abort=new AbortController();pendingDraft={owner,abort};
        try{
          const result=await draftClient({context:structuredClone(held.context),edits},abort.signal);
          if(cancelled.has(owner)||snapshots.get(owner)!==held||!validDraft(result,held.context))throw new Error('coding-draft-failed');
          const draft=result.draft;
          if(!draft||draft.profileId!==held.context.profileId||draft.sourceDefinitionSha256!==held.snapshot.sourceHash
            ||draft.executionEnabled!==false||draft.writePayload!==null||!Array.isArray(draft.changes)
            ||draft.changes.length!==edits.length||!Array.isArray(draft.blocks)
            ||draft.blocks.length!==held.context.blocks.length)throw new Error('coding-draft-failed');
          const changes=edits.map(edit=>{
            const field=held.snapshot.fields.find(f=>f.id===edit.fieldId);
            if(draft.changes.filter(c=>c.fieldId===edit.fieldId
              &&['optionId','physicalValue','textValue'].filter(k=>Object.hasOwn(c,k)).length===1
              &&(field.text ? c.textValue===edit.textValue : field.numeric
                ? c.physicalValue===edit.physicalValue.trim() : c.optionId===edit.optionId)).length!==1)throw new Error('coding-draft-failed');
            return field.text ? {fieldId:edit.fieldId,beforeTextValue:field.text.currentValue,targetTextValue:edit.textValue}
              : field.numeric ? {fieldId:edit.fieldId,beforePhysicalValue:field.numeric.currentValue,targetPhysicalValue:edit.physicalValue.trim()}
              : {fieldId:edit.fieldId,beforeOptionId:field.currentOptionId,targetOptionId:edit.optionId};
          });
          const seen=new Set(),rawDiffs=[];
          for(const block of draft.blocks){
            const original=held.context.blocks.find(b=>b.requestHex===block.requestHex);
            if(!original||seen.has(block.requestHex)||block.beforeHex!==original.dataHex
              ||typeof block.afterHex!=='string'||!/^(?:[0-9A-F]{2})+$/.test(block.afterHex)
              ||block.afterHex.length!==block.beforeHex.length)throw new Error('coding-draft-failed');
            seen.add(block.requestHex);
            if(block.beforeHex!==block.afterHex)rawDiffs.push({name:`原码 ${rawDiffs.length+1}`,beforeHex:block.beforeHex,targetHex:block.afterHex});
          }
          const blocks=held.context.blocks.map(original=>{
            const b=draft.blocks.find(b=>b.requestHex===original.requestHex);
            return {requestHex:b.requestHex,beforeHex:b.beforeHex,afterHex:b.afterHex};
          });
          const canExecute=held.snapshot.canWrite&&changes.length>0&&rawDiffs.length>0&&qualified(writeClient,held.context,held.backup.identity,'edit')&&!longRequest(writeClient,blocks);
          const review={id:randomUUID(),readId:request.readId,mode:'edit',canExecute,changes,
            conditions:canExecute?[]:['写入及恢复(未完成)。'],rawDiffs};
          held.review={...structuredClone(review),blocks,fieldRequests:Object.fromEntries(draft.changes
            .filter(c=>blocks.some(b=>b.requestHex===c.requestHex)).map(c=>[c.fieldId,c.requestHex]))};return {ok:true,review};
        }catch{return fail('coding-draft-failed');}finally{pendingDraft=null;busy=false;}
      }
      if(request.action==='read')snapshots.delete(owner);
      busy = true;
      let phase = 'read';
      try {
        const checkpoints=new Map((await journal.list()).filter(o=>o.metadata?.mode==='vehicle' && o.metadata.ecu===request.ecu)
          .map(o=>[o.operationId,o.lastSha256]));
        const readStartedUtc=new Date().toISOString();
        const read = await readClient(targets[request.ecu],owner);
        if (!read?.ok || read.releaseVerified !== true || !read.identity || cancelled.has(owner)) {
          if (['coding-complete-scope-unqualified','manufacturer-coding-definition-incomplete',
            'manufacturer-coding-source-unqualified'].includes(read?.error)) return fail('coding-client-unavailable');
          throw new Error('coding-read-failed');
        }
        const {value,identity,backup} = ownedBackup(read,request.ecu);
        const scopeKey=codingJournalHash(JSON.stringify({identity:backup.identity,profileId:backup.profileId}));
        let reconciliation;
        for(const operation of await journal.list()){
          if(operation.integrityError){phase='reconcile';throw Error('coding-reconciliation-failed');}
          if(operation.metadata?.mode==='vehicle' && operation.metadata.scopeKey===scopeKey
            && (operation.requiresReconciliation || operation.requiresLockCleanup)) {
            phase='reconcile';
            const observed=await reconcileCodingReadback(journal,operation.operationId,backup,id=>store.load(id),
              {lastSha256:checkpoints.get(operation.operationId),readStartedUtc});
            const before=(await store.load(operation.metadata.backupId)).backup;
            const outcome=observed.reconciliation.blocks.every(b=>b.matchesTarget)?'completed'
              :!codingRestorePlan(before,backup).changedBlocks?'not-written':'foreign-change';
            reconciliation=reconciliation==='foreign-change'?'foreign-change':outcome;
          }
        }
        phase = 'backup';
        let first = await store.findOriginal(backup);
        if (!first) {
          const stored = await store.persist(backup);
          first = await store.firstOriginal(stored.identityKey);
        }
        // A declared legacy import remains a legacy baseline, never a fresh,
        // complete first original. Preserve it rather than silently replace it.
        if (first?.backup.provenance !== 'source-vehicle-read' || first.backup.freshReadProven !== true) throw new Error('coding-backup-failed');
        const published = await store.publishOriginal(first.identityKey,await desktopDirectory());
        if (!published.saved || cancelled.has(owner)) throw new Error('coding-backup-failed');
        if (request.action === 'backup') return {ok:true,saved:true,filePath:published.filePath};
        phase='read';
        const context={profileId:value.profileId,generation:value.generation,ecuId:value.ecuId,
          sourceHash:value.definitionSha256,scopeHash:value.completeScopeSource.sha256,
          contract:structuredClone(read.result.readContract),
          blocks:backup.blocks.map(b=>({requestHex:(b.identifierKind==='LID'?'21':'22')+b.identifierHex,dataHex:b.dataHex}))};
        let shown=value.fields;
        if(typeof draftClient==='function'){
          const abort=new AbortController();pendingDraft={owner,abort};
          const result=await draftClient({context:structuredClone(context),edits:[]},abort.signal);
          if(cancelled.has(owner)||!validDraft(result,context)||!Array.isArray(result.fields)
            ||result.fields.length!==value.fields.length||new Set(result.fields.map(f=>f.id)).size!==result.fields.length
            ||result.fields.some(f=>!value.fields.some(v=>v.id===f.id&&v.name===f.name&&v.group===f.group&&v.currentDisplay===f.currentDisplay)))
            throw new Error('coding-read-failed');
          shown=result.fields;
        }
        let canPreviewRestore=false;
        if(typeof draftClient==='function'){
          try{codingRestorePlan(first.backup,backup);canPreviewRestore=true;}catch{/* First baseline may belong to another software/source version. */}
        }
        const snapshot={ecu:request.ecu,readId:randomUUID(),identity,sourceHash:value.definitionSha256,
          completeOriginal:true,sourceQualified:true,freshRead:true,desktopBackupSaved:true,desktopPath:published.filePath,
          canWrite:canPreviewRestore&&reconciliation!=='foreign-change'&&qualified(writeClient,context,identity,'edit'),
          canRestore:canPreviewRestore&&reconciliation!=='foreign-change'&&qualified(restoreClient,context,identity,'restore'),canPreviewRestore,
          ...(reconciliation?{reconciliation}:{}),fields:structuredClone(shown)};
        snapshots.set(owner,{context,backup,baselineIdentityKey:first.identityKey,baselineSha256:first.sha256,snapshot:structuredClone(snapshot)});
        return {ok:true,snapshot};
      } catch { return fail(phase === 'backup' ? 'coding-backup-failed' : phase === 'reconcile' ? 'coding-reconciliation-failed' : 'coding-read-failed'); }
      finally { pendingDraft=null;busy = false; }
    },
  };
}

const readRequest=block=>(block.identifierKind==='LID'?'21':'22')+block.identifierHex;
const blockKeyForRequest=request=>request.startsWith('21')?'LID:'+request.slice(2):'DID:'+request.slice(2);
function ownedBackup(read,ecu,requireRelease=true,startedUtc,expectedContract){
  if(!read?.ok||requireRelease&&read.releaseVerified!==true||!read.identity?.unitIdentifiers)throw Error('coding-read-failed');
  const value=read.result?.codingRead;
  if(!value?.completeOriginalRead||!value.completeVehicleCodingScopeQualified||value.ecuId!==targets[ecu]
    ||read.result.vehicleGeneration!==read.identity.generation||value.generation!==read.identity.generation)throw Error('coding-read-failed');
  if(expectedContract&&JSON.stringify(read.result.readContract)!==JSON.stringify(expectedContract))throw Error('coding-read-scope-changed');
  if(startedUtc&&(!Array.isArray(value.blocks)||value.blocks.some(b=>!Number.isFinite(Date.parse(b.receivedUtc))
    ||Date.parse(b.receivedUtc)<Date.parse(startedUtc))))throw Error('coding-read-failed');
  const identity={...read.identity,ecu};
  const backup=normalizeSourceCodingBackup({schemaVersion:3,kind:'ecu-coding-backup',identity,
    profileId:value.profileId,sourceHash:value.definitionSha256,scopeHash:value.completeScopeSource?.sha256,targetEcuId:value.ecuId,
    blocks:value.blocks,capturedUtc:value.blocks.at(-1)?.receivedUtc,provenance:'source-vehicle-read',freshReadProven:true,
    completeness:'source-qualified-complete-record-set',liveVerified:false});
  return {backup,identity:backup.identity,value};
}

function validDraft(result,context){
  return result?.ok===true&&result.executionEnabled===false&&result.writePayload===null
    &&result.profileId===context.profileId&&result.sourceHash===context.sourceHash&&result.scopeHash===context.scopeHash;
}

function restoreFieldChanges(current,baseline){
  if(!Array.isArray(baseline)||baseline.length!==current.length
    ||new Set(baseline.map(f=>f.id)).size!==baseline.length)throw new Error('coding-restore-failed');
  const originals=new Map(baseline.map(f=>[f.id,f])),changes=[];
  for(const field of current){
    const first=originals.get(field.id);
    if(!first||first.name!==field.name||first.group!==field.group)throw new Error('coding-restore-failed');
    if(!field.editable)continue;
    if(field.text){
      if(typeof first.text?.currentValue==='string'&&first.text.currentValue!==field.text.currentValue)
        changes.push({fieldId:field.id,beforeTextValue:field.text.currentValue,targetTextValue:first.text.currentValue});
    }else if(field.numeric){
      if(typeof first.numeric?.currentValue==='string'&&first.numeric.currentValue!==field.numeric.currentValue)
        changes.push({fieldId:field.id,beforePhysicalValue:field.numeric.currentValue,targetPhysicalValue:first.numeric.currentValue});
    }else if(typeof first.currentOptionId==='string'&&first.currentOptionId!==field.currentOptionId
      &&field.options.some(o=>o.id===first.currentOptionId)){
      changes.push({fieldId:field.id,beforeOptionId:field.currentOptionId,targetOptionId:first.currentOptionId});
    }
  }
  return changes;
}
