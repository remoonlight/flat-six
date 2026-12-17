/** Worker liveness protocol on actual private factory/coordinator code.
 * Child, head ownership, clock and source replies are explicit models.
 * No port is opened; snapshot is intentionally invalid so no backup/write runs.
 */
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createSwsgCodingClient} from '../apps/desktop/electron/swsg-coding-client.mjs';
import {SWSG_CODING_SOURCES} from '../apps/desktop/electron/swsg-coding-sources.mjs';
import {normalizeSourceCodingBackup} from '../apps/desktop/electron/source-coding-backup.mjs';
const output=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||'.local/obd-coding-worker-progress-20261031/check');await fs.mkdir(output,{recursive:true});
const realSetTimeout=globalThis.setTimeout,realClearTimeout=globalThis.clearTimeout;
const watchdog=realSetTimeout(()=>{console.error('worker progress selfcheck total timeout');process.exit(1);},15000);
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const sha=v=>createHash('sha256').update(v).digest('hex');
const [profileId,source]=Object.entries(SWSG_CODING_SOURCES).find(([p])=>p.endsWith('SWSG_Master_mit_AFS_ab_1310'));
const lengths={'04A1':137,'04A2':27,'04A3':57,'04A4':29,'04A5':17,'04A6':42,'04A7':11,'04A8':54,'04A9':33,'04AA':26,'04AB':61,'04B0':30,'04FE':3,'0600':3};
const backup=normalizeSourceCodingBackup({schemaVersion:3,kind:'ecu-coding-backup',profileId,
 identity:{generation:'981',vin:'WP0ZZZ98ZES123456',ecu:'headlamp-left',hardware:'MODEL-HW',software:'MODEL-SW',
  unitIdentifiers:['220906','22F187'].map(h=>({requestHex:h,pduHex:'62'+h.slice(2)+'313233'}))},
 sourceHash:source.definitionSha256,scopeHash:source.scopeSha256,capturedUtc:new Date().toISOString(),
 provenance:'source-vehicle-read',freshReadProven:true,completeness:'source-qualified-complete-record-set',liveVerified:false,
 blocks:Object.entries(lengths).map(([id,n])=>({identifierKind:'DID',identifierHex:id,dataHex:'00'.repeat(n),pduHex:'62'+id+'00'.repeat(n),sha256:sha(Buffer.alloc(n))}))});
const recipeSteps=Object.fromEntries(['session','access','F198','F199','record-write','readback','postcoding','exit-reset','failure'].map(k=>[k,{status:'sourced',evidence:'test-only-model'}]));
class Timers{
 now=0;next=0;tasks=new Map();
 install(){globalThis.setTimeout=(fn,ms,...args)=>{const id=++this.next;this.tasks.set(id,{at:this.now+ms,fn:()=>fn(...args)});return id;};globalThis.clearTimeout=id=>this.tasks.delete(id);}
 restore(){globalThis.setTimeout=realSetTimeout;globalThis.clearTimeout=realClearTimeout;}
 async tick(ms){const end=this.now+ms;for(;;){const due=[...this.tasks].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];if(!due)break;this.now=due[1].at;this.tasks.delete(due[0]);due[1].fn();await turn();}this.now=end;await turn();}
}
class Child extends EventEmitter{
 stdout=new PassThrough();stderr=new PassThrough();commands=[];killed=0;ended=false;sequence=0;autoSnapshot=true;
 constructor(){super();this.stdin=new Writable({write:(data,_encoding,done)=>{try{this.input(JSON.parse(String(data)));done();}catch(error){done(error);}}});}
 emitDoc(doc){assert.equal(this.ended,false);this.stdout.write(JSON.stringify(doc)+'\n');}
 input(doc){if(this.killRequested)return;if(!this.initial){this.initial=doc;return;}this.commands.push(doc);if(doc.method==='snapshot'){this.snapshot=doc;if(this.autoSnapshot)this.reply(doc,null);}
  else if(doc.method==='abort')this.reply(doc,null);else if(doc.method==='close'){this.reply(doc,{released:true,errors:[]});if(!this.holdExit)queueMicrotask(()=>this.finish(0));}
  else throw Error('unexpected modeled method '+doc.method);}
 ready(){this.emitDoc({ready:true,deviceId:this.initial.deviceId,vehicleHash:this.initial.vehicleHash,recipeSteps});}
 progress(id,changes={}){this.emitDoc({progress:true,id,sequence:++this.sequence,...changes});}
 reply(doc,value){this.emitDoc({id:doc.id,ok:true,value});}
 finish(code){if(this.ended)return;this.ended=true;this.stdout.end();this.stderr.end();this.emit('close',code);}
 kill(){this.killed++;if(!this.killRequested){this.killRequested=true;queueMicrotask(()=>this.finish(1));}return true;}
}
async function until(test){for(let i=0;i<50&&!test();i++)await turn();assert(test(),'modeled worker did not reach checkpoint');}
function fixture(name,timers,slowSnapshot=false){
 let held=false,token=null,resumed=0,valid=true;const child=new Child();child.autoSnapshot=!slowSnapshot;
 const pin={adapterModel:'OBDLink MX+',deviceId:'bt:MODEL',generation:'981',vehicleHash:sha(backup.identity.vin),serialBaud:null};
 const connection={swsgCodingBinding:()=>pin,matchesSwsgCodingBinding:p=>valid&&p===pin,reserveDispatch(){if(held)return false;held=true;return true;},
  async suspendForSession(){return {ok:true};},async resumeAfterSession(){held=false;resumed++;}};
 const gate={owner:()=>token,tryAcquire(t){if(token)return false;token=t;return true;},release(t){assert.equal(token,t);token=null;}};
 const client=createSwsgCodingClient({connection,gate,root:process.cwd(),directory:path.join(output,'unused-'+name),desktopDirectory:async()=>{throw Error('snapshot must fail before custody');},spawnFn:()=>child,timeoutMs:100});
 let done=false,result;const running=client.run({mode:'edit',backup,edits:[]}).then(v=>{done=true;result=v;});
 return {child,client,running,done:()=>done,result:()=>result,view:()=>({held,token,resumed}),revoke:()=>{valid=false;},timers};
}
const results=[];
async function check(name,work){const timers=new Timers();timers.install();let f;
 try{f=fixture(name,timers,name!=='ordinary'&&name!=='long-open'&&name!=='stalled-open');await until(()=>f.child.initial);await work(f);assert.equal(timers.tasks.size,0,'worker watchdog leaked');results.push({name,passed:true,elapsedMs:timers.now});}
 catch(error){results.push({name,passed:false,error:String(error?.stack||error)});}
 finally{if(f&&!f.child.ended)f.child.kill();await turn();timers.restore();}}
async function cleanFinish(f){await until(f.done);await f.running;assert.equal(f.result().releaseVerified,true);assert.equal(f.client.isIdle(),true);assert.equal(f.child.killed,0);assert.deepEqual(f.view(),{held:false,token:null,resumed:1});}
async function retainedFailure(f){await until(f.done);await f.running;assert.equal(f.result().releaseVerified,false);assert.equal(f.client.isIdle(),false);assert.equal(f.child.killed,1);assert(f.child.commands.every(c=>c.method==='snapshot'),'dispatch after worker failure');assert.deepEqual(f.view(),{held:true,token:'session',resumed:0});}
try{
 await check('ordinary',async f=>{f.child.ready();await cleanFinish(f);});
 await check('long-open',async f=>{for(let i=0;i<10;i++){await f.timers.tick(40);f.child.progress(0);await turn();}f.child.ready();await cleanFinish(f);});
 await check('long-snapshot',async f=>{f.child.ready();await until(()=>f.child.snapshot);for(let i=0;i<10;i++){await f.timers.tick(40);f.child.progress(f.child.snapshot.id);await turn();}f.child.reply(f.child.snapshot,null);await cleanFinish(f);});
 await check('sequence-across-phases',async f=>{await f.timers.tick(40);f.child.progress(0);await turn();f.child.ready();await until(()=>f.child.snapshot);for(let i=0;i<10;i++){await f.timers.tick(40);f.child.progress(f.child.snapshot.id);await turn();}f.child.reply(f.child.snapshot,null);await cleanFinish(f);});
 await check('stalled-open',async f=>{await f.timers.tick(101);await retainedFailure(f);assert.match(f.result().error,/timeout:open/);});
 await check('stalled-after-progress',async f=>{f.child.ready();await until(()=>f.child.snapshot);await f.timers.tick(40);f.child.progress(f.child.snapshot.id);await turn();await f.timers.tick(101);await retainedFailure(f);assert.match(f.result().error,/timeout:snapshot/);});
 await check('stderr-is-not-progress',async f=>{f.child.ready();await until(()=>f.child.snapshot);await f.timers.tick(60);f.child.stderr.write('still running\n');await f.timers.tick(41);await retainedFailure(f);assert.match(f.result().error,/timeout:snapshot/);});
 await check('progress-rechecks-owner',async f=>{f.child.ready();await until(()=>f.child.snapshot);f.revoke();f.child.progress(f.child.snapshot.id);await retainedFailure(f);assert.match(f.result().error,/owner-unqualified/);});
 await check('exit-remains-bounded',async f=>{f.child.autoSnapshot=true;f.child.holdExit=true;f.child.ready();await until(()=>f.child.commands.some(c=>c.method==='close'));await turn();await f.timers.tick(101);await until(f.done);assert.equal(f.result().releaseVerified,false);assert.equal(f.client.isIdle(),false);assert.equal(f.child.killed,1);assert.deepEqual(f.view(),{held:true,token:'session',resumed:0});});
 for(const [name,make] of [
  ['foreign-id',f=>({id:f.child.snapshot.id+99})],['stale-opening-id',()=>({id:0})],
  ['string-id',f=>({id:String(f.child.snapshot.id)})],['extra-field',()=>({unexpected:true})],
  ['skipped-sequence',()=>({sequence:2})],['zero-sequence',()=>({sequence:0})]
 ])await check(name,async f=>{f.child.ready();await until(()=>f.child.snapshot);f.child.progress(f.child.snapshot.id,make(f));await retainedFailure(f);});
 await check('duplicate-progress',async f=>{f.child.ready();await until(()=>f.child.snapshot);f.child.progress(f.child.snapshot.id);await turn();f.child.progress(f.child.snapshot.id,{sequence:f.child.sequence-1});await retainedFailure(f);});
 await check('progress-after-reply',async f=>{f.child.ready();await until(()=>f.child.snapshot);f.child.stdout.write(JSON.stringify({id:f.child.snapshot.id,ok:true,value:null})+'\n'+JSON.stringify({progress:true,id:f.child.snapshot.id,sequence:1})+'\n');await retainedFailure(f);});
 {
  const directory=await fs.mkdtemp(path.join(output,'real-peer-'));await fs.writeFile(path.join(directory,'scenario'),'progress');
  let token=null,reserved=false,resumed=0,transcript='';
  const pin={adapterModel:'OBDLink MX+',deviceId:'bt:MODEL',generation:'981',vehicleHash:sha(backup.identity.vin),serialBaud:null};
  const connection={swsgCodingBinding:()=>pin,matchesSwsgCodingBinding:p=>p===pin,reserveDispatch(){if(reserved)return false;reserved=true;return true;},async suspendForSession(){return {ok:true};},async resumeAfterSession(){reserved=false;resumed++;}};
  const gate={owner:()=>token,tryAcquire(t){token=t;return true;},release(t){assert.equal(token,t);token=null;}};
  const python=process.env.PORSCHE981_TEST_PYTHON||process.env.PORSCHE981_PYTHON||(process.platform==='win32'?'python':path.resolve('.local/obd-x431-native-eval-20261013/venv/bin/python'));
  const spawnFn=(exe,args,options)=>{assert.equal(exe,python);assert.deepEqual(args,['-X','utf8','-B','-m','scripts.diagnostics.stn_swsg_coding']);
   const child=spawn(exe,['-X','utf8','-B','-m','scripts.diagnostics.tests.test_private_swsg_worker','--peer',directory],options);
   child.stdout.on('data',data=>{transcript+=data.toString();});return child;};
  const client=createSwsgCodingClient({connection,gate,root:process.cwd(),directory:path.join(directory,'unused-store'),desktopDirectory:async()=>{throw Error('snapshot must reject before backup');},python,spawnFn,timeoutMs:5000});
  const result=await client.run({mode:'edit',backup,edits:[]});assert.equal(result.releaseVerified,true,JSON.stringify(result));assert.equal(client.isIdle(),true);assert.equal(resumed,1);assert.equal(token,null);assert.equal(reserved,false);
  const messages=transcript.trim().split('\n').map(line=>JSON.parse(line));assert.deepEqual(messages.filter(d=>d.progress),[{progress:true,id:0,sequence:1},{progress:true,id:1,sequence:2}]);
  await fs.writeFile(path.join(directory,'transcript.json'),JSON.stringify({messages,result,actualNodeFactoryAndPythonWorker:true,sessionHeadRecipeRepliesAndClockExplicitModels:true,deviceIO:false,vehicleIO:false},null,2)+'\n');
  results.push({name:'real-python-worker-protocol',passed:true,transcript:path.join(directory,'transcript.json')});
 }
 const out={passed:results.every(r=>r.passed),cases:results.length,results,actualPrivateFactoryCoordinatorAndSourceBackupNormalizer:true,
  childHeadRecipeRepliesAndClockExplicitModels:true,invalidSnapshotStopsBeforeBackupsOrWrites:true,productionClientQualified:false,deviceIO:false,vehicleIO:false};
 await fs.writeFile(path.join(output,'verification.json'),JSON.stringify(out,null,2)+'\n');
 console.log(out.passed?'PASS':'FAIL',out.cases,'worker progress/watchdog cases');if(!out.passed)process.exitCode=1;
}finally{realClearTimeout(watchdog);globalThis.setTimeout=realSetTimeout;globalThis.clearTimeout=realClearTimeout;}
