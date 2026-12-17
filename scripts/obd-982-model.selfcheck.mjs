/** Actual gateway/lease/decoder/save paths; explicit synthetic ports, VINs and workers. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {pathToFileURL} from 'node:url';
import {identifyModeledVehicle} from './obd-vehicle-model-fixture.mjs';
const host=path.resolve(import.meta.dirname,'..');
const task=path.join(host,'.local/obd-internal-source-frontier-20261030');
const root=path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT||host);
const models=path.resolve(process.env.PORSCHE981_VEHICLE_MODELS||path.join(host,'.local/obd-vnci-integration-20261023/source-models'));
const output=path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT||path.join(task,'main-check'));
const witness=process.env.PORSCHE981_BEFORE_WITNESS==='1';
const {createObdConnectionManager,createTransportGate}=await import(pathToFileURL(path.join(root,'apps/desktop/electron/obd-connection.mjs')));
const {validateCodingVehicleAnchor,gatewayVehicleAnchorMetadata}=await import(pathToFileURL(path.join(root,'apps/desktop/electron/coding-read-evidence.mjs')));
const {createParameterRecordingService}=await import(pathToFileURL(path.join(root,'apps/desktop/electron/parameter-recording.mjs')));
await fs.mkdir(output,{recursive:true});const checks=[];let serial=0;const tick=()=>new Promise(r=>setImmediate(r));
function anchor(model,edit=d=>d) {
 const observed=new Map();for(const f of model.frames){const p=f.event==='diagnostic-pdu'&&f.result.pdu;if(p&&!p.duringCleanup)observed.set(p.requestHex,[...(observed.get(p.requestHex)||[]),p.pduHex]);}
 const doc=edit(structuredClone(model.frames.at(-1).result));return validateCodingVehicleAnchor(doc,observed,'982',doc.vehicleIdentitySha256);
}
async function rig(model) {
 const native=model.carrier==='vnci';const device={id:native?'vnci:10001':'bt:001122334455',brand:native?'VNCI':'OBDLink MX+',available:true,paired:true};
 const gate=createTransportGate(),workers=[],accepted=[],files=[],retries=[];
 const save=createParameterRecordingService({desktopPath:()=>output});let clock=0;
 const manager=createObdConnectionManager({repoRoot:root,gate,elapsedNow:()=>clock,livenessMs:3600000,gracefulMs:20,killWaitMs:20,
  retryDelayMs:()=>57,setTimeoutFn:(fn,ms)=>{if(ms!==57)return setTimeout(fn,ms);const timer={fn};retries.push(timer);return timer;},clearTimeoutFn:t=>{if(t?.fn)t.cleared=true;else clearTimeout(t);},
  env:{PORSCHE981_CONNECTION_STATE:path.join(output,'state-'+serial+++'.json')},listFn:async()=>({devices:[device]}),
  saveResult:async(record,owner)=>{const result=await save.save(record,owner);if(result.saved)files.push(result.filePath);return result;},
  monitorSpawnFn(){const child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();child.exitCode=null;child.commands=[];workers.push(child);
   child.send=d=>child.stdout.write(JSON.stringify({deviceId:device.id,canNetwork:'drive',simulation:false,receiveBatchId:manager.snapshot().internal?.receiveBatchId,...d})+'\n');
   child.read=(type='reading',extra={})=>child.send({type,ok:true,commOk:true,volts:12.6,voltageSource:native?'d-pdu-vbatt':'atrv',at:Date.now(),...extra});
   child.close=(code=0)=>{child.send({type:'stopped',ok:true,restoration:{errors:[]}});child.exitCode=code;child.emit('close',code);};
   child.stdin.on('data',bytes=>{for(const line of String(bytes).trim().split('\n')){const c=JSON.parse(line);child.commands.push(c);
    if(c.action==='monitor')queueMicrotask(()=>child.read('handshake',{receiveState:c.receiveMilliseconds?'receiving':'standby'}));
    if(c.action==='receive-start')queueMicrotask(()=>child.read('reading',{receiveState:'receiving'}));
    if(c.action==='receive-stop')queueMicrotask(()=>child.read('reading',{receiveState:'standby',receiveReason:c.reason}));
    if(c.action==='stop')child.close();}});child.kill=child.close;return child;}});
 const accept=manager.acceptVehicleIdentity;manager.acceptVehicleIdentity=(...args)=>{const result=accept(...args);accepted.push(result);return result;};
 await manager.handle({action:'list'});assert.equal((await manager.handle({action:'select',deviceId:device.id})).ok,true);
 assert.equal((await manager.handle({action:'connect'})).ok,true);await tick();
 return {manager,gate,workers,accepted,files,retries,get worker(){return workers.at(-1);},advance(ms){clock+=ms;},
  identify:()=>identifyModeledVehicle({repoRoot:root,connection:manager,gate,model,
   beforeClose(){assert.deepEqual(accepted,[]);},beforeResume(){assert.deepEqual(accepted,[]);}})};
}
const index=JSON.parse(await fs.readFile(path.join(models,'result.json'),'utf8'));
for(const run of index.runs) {
 const model=JSON.parse(await fs.readFile(path.join(models,run.file),'utf8'));const expected=model.expectedModel;
 const proof=anchor(model);assert.equal(gatewayVehicleAnchorMetadata(proof).sourceModel??null,expected,run.file);
 const forged=anchor(model,d=>Object.assign(d,{sourceModel:'718 Spyder (982)',vehicleModel:'718 Spyder (982)'}));
 assert.equal(gatewayVehicleAnchorMetadata(forged).sourceModel??null,expected,'worker model claims cannot select a model');
 assert.equal(gatewayVehicleAnchorMetadata(structuredClone(proof)),null);
 const r=await rig(model);try {
  for(const field of ['sourceModel','vehicleModel','generation'])assert.equal((await r.manager.handle({action:'configure',purpose:'internal',[field]:'982'})).error,'forbidden_field');
  await r.identify();assert.deepEqual(r.accepted,[true]);const old=r.worker,count=r.workers.length;
  const config=await r.manager.handle({action:'configure',purpose:'internal',canNetwork:'drive'});
  if(model.carrier==='vnci' && witness) {
   assert.equal(config.ok,false);assert.equal(config.error,'internal_profile_not_qualified');
   assert.equal(r.manager.snapshot().internal.vehicleBinding,'unidentified');
   checks.push({case:run.case,carrier:run.carrier,sourceModel:expected,sourceModelFromCurrentVinOnly:true,
    internalClientQualified:false,unsupportedPurposeRejected:true,readAndSave:false});continue;
  }
  assert.equal(config.ok,true,JSON.stringify(config));await tick();
  assert.equal(old._exited,true);assert.equal(r.workers.length,count+1);let s=r.manager.snapshot();
  assert.equal(s.internal.vehicleBinding,expected?'ready':'source-unqualified',run.file);assert.equal(s.internal.verifiedSignalCount,expected?12:0,run.file);
  const started=await r.manager.handle({action:'new-batch'});
  if(expected) {
   assert.equal(started.ok,true,JSON.stringify(started));await tick();
   const frames=[[261,'A5FF803E55AA7DCC'],[262,'0000E80300000000'],[257,'00007F0000000000'],[263,'0000800080640000'],[1600,'00805A7F00000000'],[1719,'0000000000000096'],[256,'00000000D2040000']];
   for(const [canId,dataHex] of frames)r.worker.send({type:'frames',frames:[{canId,extended:false,dataHex,timestampUs:1792195200000000,timestampSource:'host-chunk-arrival'}]});
   s=r.manager.snapshot();assert.equal(s.internal.parameters.length,12);assert.deepEqual(s.internal.parameters.map(p=>[p.nameEn,p.value,p.unit]),[
    ['Engine_Speed',4000,'rpm'],['Accelerator_Pedal_Position',50,'%'],['Brake_Pressure',270,'bar'],['Indicated_Lateral_Acceleration',0,'g'],['Oil_Pressure',5.12,'bar'],['Boost_Pressure',2.0100000000000002,'bar'],['Intake_Air_Temperature',48,'°C'],['Oil_Temperature',30,'°C'],['Air_Temperature',25,'°C'],['Indicated_Longitudinal_Acceleration',-16,'m/s²'],['Yaw_Rate',0,'°/s'],['Indicated_Vehicle_Speed_kph',12.34,'km/h']]);
   if(run.case.endsWith('-CA2A8')) {
    const batch=r.manager.snapshot().internal.receiveBatchId;r.advance(65000);
    r.worker.send({type:'error',ok:false,error:'port-io:modeled-gap'});r.worker.close(1);
    assert.equal(r.manager.snapshot().internal.vehicleBinding,'ready');assert.equal(r.retries.length,1);
    r.retries[0].fn();await tick();
    assert.equal(r.worker.commands.find(c=>c.action==='monitor').receiveMilliseconds,535000);
    assert.equal(r.manager.snapshot().internal.receiveBatchId,batch);assert.equal(r.manager.snapshot().internal.verifiedSignalCount,12);
   }
   assert.equal((await r.manager.handle({action:'save-result'},1)).error,'internal_receive_busy');
   await r.manager.handle({action:'receive-stop'});await tick();assert.equal((await r.manager.handle({action:'save-result'},1)).saved.saved,true);
   assert.equal(r.files.length,1);const bytes=await fs.readFile(r.files[0]),rows=[];
   for(let at=0;at<bytes.length;){const n=bytes.readUInt32LE(at+4);assert.ok(n>=12&&n%4===0);assert.equal(bytes.readUInt32LE(at+n-4),n);if(bytes.readUInt32LE(at)===6){const size=bytes.readUInt32LE(at+20);rows.push(JSON.parse(bytes.subarray(at+40,at+28+size)));}at+=n;}
   assert.equal(rows.length,12);for(const row of rows)assert.deepEqual(Object.keys(row),['name','value','unit','capturedUtc']);
   assert.deepEqual(rows.map(p=>p.unit),['rpm','%','kPa','g','m/s²','°/s','kPa','kPa','°C','°C','°C','km/h']);
   assert.deepEqual(rows.map(p=>p.value),[4000,50,27000,0,-16,0,512,201.00000000000003,48,30,25,12.34]);
  } else assert.equal(started.error,'internal_vehicle_source_unqualified');
  await r.manager.handle({action:'disconnect'});assert.equal(r.manager.snapshot().internal.vehicleBinding,'unidentified');
  assert.equal((await r.manager.handle({action:'connect'})).ok,true);await tick();assert.equal(r.manager.snapshot().internal.vehicleBinding,'unidentified');
  assert.equal((await r.manager.handle({action:'new-batch'})).error,'internal_vehicle_identity_required');
  checks.push({case:run.case,carrier:run.carrier,sourceModel:expected,sourceModelFromCurrentVinOnly:true,readAndSave:!!expected,identityInvalidatedOnDisconnect:true,activeRecoveryPreservesModelBatchDeadline:run.case.endsWith('-CA2A8')&&!!expected});
 }finally{await r.manager.shutdown();}
}
assert.equal(index.runs.length,170);assert.equal(checks.length,index.runs.length);assert.equal(checks.filter(c=>c.readAndSave).length,witness?52:104);await fs.writeFile(path.join(output,'result.json'),JSON.stringify({passed:true,witness,checks,root,models,syntheticWorkersAndVins:true,deviceIO:false,vehicleIO:false},null,2)+'\n');
console.log('PASS '+checks.length+' current VIN/source model/main/read/decode/save compositions'+(witness?' (before implementation witness)':''));
