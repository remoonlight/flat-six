/** Private source factory. Not registered with main IPC or coding-workspace.
 * The production write/restore gate stays closed. A worker owns the same port
 * throughout gateway/unit requalification, persistence pauses and release.
 */
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createSwsgCodingOperation} from './swsg-coding-operation.mjs';

const methods=['snapshot','prepare','read_before_record','access','metadata','write_record','readback','abort'];
export function createSwsgCodingClient({connection,gate,directory,desktopDirectory,root,env=process.env,
 python='python3',spawnFn=spawn,timeoutMs=30000,filesystem}) {
 let held=false,pin=null;
 function assertOwned(){
  if(!held||gate.owner()!=='session'||!connection.matchesSwsgCodingBinding(pin))throw Error('swsg-operation-owner-unqualified');
 }
 const operation=createSwsgCodingOperation({directory,desktopDirectory,assertOwned,...(filesystem?{filesystem}:{})});
 async function worker(request){
  const child=spawnFn(python,['-X','utf8','-B','-m','scripts.diagnostics.stn_swsg_coding'],
   {cwd:root,env:{...env,PYTHONIOENCODING:'utf-8'},stdio:['pipe','pipe','pipe']});
  let next=0,readyResolve,readyReject,closeCode,stderr='',closed=false,bytes=0,recipeSteps;
  let opening=true,openWatch=null,progressSequence=0,failedAlready=false;
  const pending=new Map();
  const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
  const exited=new Promise(resolve=>child.once('close',code=>{closed=true;closeCode=code;resolve();
   const error=Error('swsg-worker-ended:'+stderr);readyReject(error);
   openWatch?.clear();for(const p of pending.values()){p.watch.clear();p.reject(error);}pending.clear();
  }));
  function failed(error){if(failedAlready)return;failedAlready=true;openWatch?.clear();readyReject(error);
   for(const p of pending.values()){p.watch.clear();p.reject(error);}pending.clear();
   // A killed/malformed worker is never release evidence.
   child.kill();
  }
  child.once('error',failed);child.stdin.on('error',failed);
  child.stderr.on('data',v=>{stderr=(stderr+v.toString()).slice(-4000);});
  const lines=createInterface({input:child.stdout});
  child.stdout.on('data',v=>{bytes+=v.length;if(bytes>16*1024*1024)failed(Error('swsg-worker-output-limit'));});
  lines.on('line',line=>{
   try{
    if(line.length>2_000_000)throw Error('swsg-worker-message-limit');
    const d=JSON.parse(line);
    if(d.progress===true){
     if(Object.keys(d).sort().join(',')!=='id,progress,sequence'||!Number.isSafeInteger(d.id)||d.id<0
      ||!Number.isSafeInteger(d.sequence)||d.sequence!==progressSequence+1)throw Error('swsg-worker-progress-invalid');
     const watch=d.id===0&&opening?openWatch:pending.get(d.id)?.watch;
     if(!watch)throw Error('swsg-worker-progress-unexpected');
     assertOwned();progressSequence=d.sequence;watch.touch();return;
    }
    if(d.ready===true){
     if(!opening||d.deviceId!==request.deviceId||d.vehicleHash!==request.vehicleHash)throw Error('swsg-worker-binding-mismatch');
     opening=false;openWatch?.clear();
     recipeSteps=structuredClone(d.recipeSteps);readyResolve();return;
    }
    if(d.ready===false){readyReject(Error(d.error||'swsg-worker-open-failed'));return;}
    const p=pending.get(d.id);if(!p)throw Error('swsg-worker-reply-unexpected');
    pending.delete(d.id);p.watch.clear();d.ok===true?p.resolve(d.value):p.reject(Error(d.error||'swsg-worker-failed'));
   }catch(error){failed(error);}
  });
  const watched=(promise,label)=>{
   let timer,rejectTimeout;
   const clear=()=>clearTimeout(timer);
   const touch=()=>{clear();timer=setTimeout(()=>{const error=Error('swsg-worker-timeout:'+label);rejectTimeout(error);failed(error);},timeoutMs);};
   const timeout=new Promise((_,reject)=>{rejectTimeout=reject;});touch();
   return {promise:Promise.race([promise,timeout]).finally(clear),touch,clear};
  };
  openWatch=watched(ready,'open');
  try{child.stdin.write(JSON.stringify(request)+'\n');}catch(error){failed(error);}
  await openWatch.promise;
  function call(method,args){
   if(closed||failedAlready)return Promise.reject(Error('swsg-worker-ended'));
   let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;}),id=++next,watch=watched(promise,method);
   pending.set(id,{resolve,reject,watch});
   try{child.stdin.write(JSON.stringify({id,method,args})+'\n');}catch(error){failed(error);}
   return watch.promise;
  }
  return {recipeSteps,...Object.fromEntries(methods.map(method=>[method,(...args)=>{assertOwned();return call(method,args);}])) ,
   async close(){const result=await call('close',[]);await watched(exited,'exit').promise;
    return {released:result?.released===true&&result.errors?.length===0&&closeCode===0,errors:result?.errors??['swsg-worker-release-unverified']};
   }};
 }
 return {
  isIdle:()=>!held&&operation.isIdle(),
  async run(review,{testerIdentity,repairDate}={}){
   if(held)return {ok:false,error:'vehicle-busy',releaseVerified:false};
   const current=connection.swsgCodingBinding?.();
   if(!current||!['OBDLink','OBDLink MX+'].includes(current.adapterModel))return {ok:false,error:'swsg-private-connection-unqualified'};
   if(!review?.backup||review.backup.identity?.generation!==current.generation)return {ok:false,error:'swsg-private-vehicle-mismatch'};
   if(!connection.reserveDispatch())return {ok:false,error:'vehicle-busy'};
   held=true;pin=current;
   let lease=false,started=false;
   try{
    const handoff=await connection.suspendForSession();
    if(handoff?.ok!==true)throw Error(handoff?.error||'port_release_pending');
    if(!connection.matchesSwsgCodingBinding(pin))throw Error('swsg-private-connection-changed');
    if(!gate.tryAcquire('session'))throw Error('vehicle-busy');
    lease=true;assertOwned();started=true;
    const session=await worker({deviceId:pin.deviceId,adapterModel:pin.adapterModel,serialBaud:pin.serialBaud,
     generation:pin.generation,vehicleHash:pin.vehicleHash,profileId:review.backup.profileId,
     identity:review.backup.identity,testerIdentity,repairDate});
    const result=await operation.run(review,session);
    if(result.releaseVerified){gate.release('session');lease=false;await connection.resumeAfterSession({nativeReleaseVerified:true});held=false;pin=null;}
    return result;
   }catch(error){
    // Once the worker can have opened a port, only its verified close may
    // release the connection; process exit/timeout do not authorize reuse.
    if(!started){if(lease)gate.release('session');await connection.resumeAfterSession({nativeReleaseVerified:false});}
    return {ok:false,error:String(error.message||error),releaseVerified:false};
   }
  }
 };
}
