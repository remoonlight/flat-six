/** Real connection/stream/decoder composition; synthetic workers, no IO. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { identifyModeledVehicle } from './obd-vehicle-model-fixture.mjs';
const root = path.resolve(process.env.PORSCHE981_ACCEPT_APP_ROOT || path.join(import.meta.dirname, '..'));
const { createObdConnectionManager, createTransportGate } = await import(pathToFileURL(path.join(root, 'apps/desktop/electron/obd-connection.mjs')));
const { validateCodingVehicleAnchor } = await import(pathToFileURL(path.join(root, 'apps/desktop/electron/coding-read-evidence.mjs')));
const models = path.resolve(process.env.PORSCHE981_VEHICLE_MODELS || '.local/obd-vehicle-anchor-binding-20261023/models');
const output = path.resolve(process.env.PORSCHE981_ACCEPT_OUTPUT || '.local/obd-internal-context-20261023/context-check');
const watchdog = setTimeout(() => { console.error('internal context selfcheck exceeded 30 seconds'); process.exit(1); }, 30000);
watchdog.unref();
await fs.mkdir(output, { recursive: true });
const model = Object.fromEntries(await Promise.all(['981','982'].map(async g => [g, JSON.parse(await fs.readFile(path.join(models, `vehicle-source-${g}.json`), 'utf8'))])));
const device = { id: 'bt:001122334455', brand: 'OBDLink MX+', available: true, paired: true };
const tick = () => new Promise(resolve => setImmediate(resolve));
let serial = 0;
function rig() {
  const gate = createTransportGate(), workers = [], retries = [], deadlines = [];
  const stateFile = path.join(output, `state-${process.pid}-${serial++}.json`);
  let clock = 0, unsafe = false, devices = [device];
  const connection = createObdConnectionManager({ repoRoot: root, gate, elapsedNow: () => clock,
    env: { PORSCHE981_CONNECTION_STATE: stateFile },
    listFn: async () => ({ devices }), livenessMs: 3600000, gracefulMs: 20, killWaitMs: 20,
    retryDelayMs: () => 57,
    setReceiveTimeoutFn: (fn, ms) => { const timer = { fn, ms }; deadlines.push(timer); return timer; },
    clearReceiveTimeoutFn: timer => { if (timer) timer.cleared = true; },
    setTimeoutFn: (fn, ms) => { if (ms !== 57) return setTimeout(fn, ms); const timer = { fn }; retries.push(timer); return timer; },
    clearTimeoutFn: timer => { if (timer?.fn) timer.cleared = true; else clearTimeout(timer); },
    monitorSpawnFn() {
      const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.exitCode = null;
      child.commands = []; workers.push(child);
      child.send = doc => child.stdout.write(JSON.stringify({ deviceId: device.id, canNetwork: 'drive', simulation: false,
        receiveBatchId: connection.snapshot().internal?.receiveBatchId, ...doc }) + '\n');
      child.read = (type = 'reading', extra = {}) => child.send({ type, ok: true, commOk: true,
        volts: 12.6, voltageSource: 'atrv', at: Date.now(), ...extra });
      child.close = (code = 0, clean = true) => {
        if (clean) child.send({ type: 'stopped', ok: true, restoration: { errors: [] } });
        child.exitCode = code; child.emit('close', code);
      };
      child.stdin.on('data', bytes => {
        for (const line of String(bytes).trim().split('\n')) {
          const command = JSON.parse(line); child.commands.push(command);
          if (command.action === 'monitor') queueMicrotask(() => child.read('handshake', { receiveState: command.receiveMilliseconds ? 'receiving' : 'standby' }));
          if (command.action === 'receive-start') queueMicrotask(() => child.read('reading', { receiveState: 'receiving' }));
          if (command.action === 'receive-stop') queueMicrotask(() => child.read('reading', { receiveState: 'standby', receiveReason: command.reason }));
          if (command.action === 'stop') child.close(0, !unsafe);
        }
      });
      child.kill = () => child.close(0, false); return child;
    } });
  const accepted = [];
  const accept = connection.acceptVehicleIdentity;
  connection.acceptVehicleIdentity = (...args) => { const result = accept(...args); accepted.push(result); return result; };
  return { connection, gate, workers, retries, deadlines, accepted, stateFile, get worker() { return workers.at(-1); },
    setDevices(next) { devices = next; },
    advance(ms) { clock += ms; }, unsafe() { unsafe = true; },
    async select() { await connection.handle({ action: 'list' }); await connection.handle({ action: 'select', deviceId: device.id }); },
    async connect() { const result = await connection.handle({ action: 'connect' }); assert.equal(result.ok, true); await tick(); },
    identify(g = '981', extra = {}) { return identifyModeledVehicle({ repoRoot: root, connection, gate, model: model[g], ...extra }); },
    async internal() { const result = await connection.handle({ action: 'configure', purpose: 'internal', canNetwork: 'drive' }); await tick(); return result; },
  };
}
function proof(g = '981') {
  const observed = new Map();
  for (const frame of model[g].frames) {
    const p = frame.event === 'diagnostic-pdu' && frame.result.pdu;
    if (p && !p.duringCleanup) observed.set(p.requestHex, [...(observed.get(p.requestHex) || []), p.pduHex]);
  }
  const doc = model[g].frames.at(-1).result;
  return validateCodingVehicleAnchor(doc, observed, g, doc.vehicleIdentitySha256);
}
const checks = [];
{
  const r = rig(); try {
    await r.select(); await r.internal(); await r.connect();
    assert.equal(r.connection.snapshot().internal.vehicleBinding, 'unidentified');
    assert.equal(r.connection.snapshot().internal.verifiedSignalCount, 0);
    assert.equal((await r.connection.handle({ action: 'new-batch' })).error, 'internal_vehicle_identity_required');
    for (const field of ['generation','sourceModel','vehicleIdentitySha256'])
      assert.equal((await r.connection.handle({ action: 'configure', purpose: 'internal', [field]: '981' })).error, 'forbidden_field');
    assert.equal(r.connection.acceptVehicleIdentity({}, proof()), false);
    r.accepted.length = 0;
    await r.connection.handle({ action: 'configure', purpose: 'diagnostic' }); await tick();
    const count = r.workers.length;
    await r.identify('981', {
      beforeClose() { assert.equal(r.gate.owner(), 'session'); assert.deepEqual(r.accepted, []); },
      beforeResume() { assert.equal(r.connection.reserveDispatch(), false, 'identity release still owns dispatch'); assert.deepEqual(r.accepted, []); }
    });
    assert.deepEqual(r.accepted, [true], 'identity commits only after release and resumption');
    assert.equal(r.workers.length, count + 1, 'one monitor resumes after identification');
    const old = r.worker, before = r.workers.length;
    assert.equal((await r.internal()).ok, true);
    assert.equal(old._exited, true, 'old purpose released'); assert.equal(r.workers.length, before + 1);
    const snapshot = r.connection.snapshot();
    assert.equal(snapshot.connected, true); assert.equal(snapshot.internal.vehicleBinding, 'ready');
    assert.equal(snapshot.internal.verifiedSignalCount, 8);
    assert.equal(JSON.stringify(snapshot).includes(model['981'].frames.at(-1).result.vehicleIdentitySha256), false);
    assert.equal((await r.connection.handle({ action: 'new-batch' })).ok, true); await tick();
    const id = r.connection.snapshot().internal.receiveBatchId;
    r.advance(165000); r.worker.send({ type: 'error', ok: false, error: 'port-io:injected-link-loss' }); r.worker.close(1);
    assert.equal(r.connection.snapshot().internal.vehicleBinding, 'ready'); assert.equal(r.retries.length, 1);
    r.retries[0].fn(); await tick();
    const command = r.worker.commands.find(c => c.action === 'monitor');
    assert.equal(command.receiveBatchId, id); assert.equal(command.receiveMilliseconds, 435000);
    assert.equal(r.connection.snapshot().internal.receiveBatchId, id);
    await r.connection.handle({ action: 'receive-stop' }); await tick();
    r.worker.send({ type: 'error', ok: false, error: 'port-io:idle-loss' }); r.worker.close(1);
    assert.equal(r.connection.snapshot().internal.vehicleBinding, 'unidentified', 'idle drop invalidates identity');
    assert.equal(r.retries.length, 1, 'idle drop does not automatically retry');
    checks.push('unidentified rejected; actual stream release and atomic purpose handoff; eight source definitions; active retry preserves batch/deadline; idle drop invalidates');
  } finally { await r.connection.shutdown(); }
}
for (const generation of ['981','982']) {
  const r = rig(); try {
    await r.select(); await r.connect(); await r.identify(generation); await r.internal();
    assert.equal(r.connection.snapshot().internal.vehicleBinding, generation === '981' ? 'ready' : 'source-unqualified');
    if (generation === '982') {
      assert.equal(r.connection.snapshot().internal.verifiedSignalCount, 0);
      assert.equal((await r.connection.handle({ action: 'new-batch' })).error, 'internal_vehicle_source_unqualified');
    }
    await r.connection.handle({ action: 'disconnect' });
    assert.equal(r.connection.snapshot().internal.vehicleBinding, 'unidentified');
    await r.connect(); assert.equal(r.connection.snapshot().internal.vehicleBinding, 'unidentified');
    checks.push(generation + ': fresh identity only; 982 exact model not inferred; manual reconnect cannot reuse identity');
  } finally { await r.connection.shutdown(); }
}
for (const mode of ['stale-ticket','copied-proof','foreign-ticket','release-failure','configure-failure','configure-save-failure']) {
  const r = rig(), other = rig(); try {
    await r.select(); await r.connect();
    if (['release-failure','configure-failure','configure-save-failure'].includes(mode)) {
      await r.identify(); if (mode === 'release-failure') r.unsafe();
      if (mode === 'configure-save-failure') { await fs.rm(r.stateFile); await fs.mkdir(r.stateFile); }
      const count = r.workers.length;
      const result = await r.connection.handle({ action: 'configure', purpose: 'internal', canNetwork: mode === 'configure-failure' ? 'comfort' : 'drive' });
      assert.equal(result.ok, false); assert.equal(r.workers.length, count);
      if (mode === 'configure-save-failure') assert.equal(result.error, 'connection_settings_save_failed');
      assert.equal(r.connection.snapshot().internal?.vehicleBinding || 'unidentified', 'unidentified');
    } else {
      assert.equal(r.connection.reserveDispatch(), true); await r.connection.suspendForSession(); assert.equal(r.gate.tryAcquire('session'), true);
      const ticket = r.connection.beginVehicleIdentity(); assert.ok(ticket);
      r.gate.release('session'); await r.connection.resumeAfterSession({ nativeReleaseVerified: true }); await tick();
      if (mode === 'stale-ticket') { await r.connection.handle({ action: 'disconnect' }); await r.connect(); }
      const target = mode === 'foreign-ticket' ? other.connection : r.connection;
      assert.equal(target.acceptVehicleIdentity(ticket, mode === 'copied-proof' ? structuredClone(proof()) : proof()), false);
      await r.internal(); assert.equal(r.connection.snapshot().internal.vehicleBinding, 'unidentified');
    }
    checks.push(mode + ': rejected without revival or unsafe reconnect');
  } finally { await r.connection.shutdown(); await other.connection.shutdown(); }
}
for (const mode of ['head-change','missing-head','fatal-error','clear','restart']) {
  const r = rig(); try {
    const next = { ...device, id: 'bt:112233445566' };
    if (mode === 'head-change') r.setDevices([device, next]);
    await r.select(); await r.connect(); await r.identify(); await r.internal();
    assert.equal(r.connection.snapshot().internal.vehicleBinding, 'ready');
    if (mode === 'head-change') {
      assert.equal((await r.connection.handle({ action: 'select', deviceId: next.id })).ok, true);
      assert.equal(r.connection.snapshot().purpose, 'diagnostic');
      await r.internal();
    } else if (mode === 'missing-head') {
      await r.connection.handle({ action: 'disconnect' });
      r.setDevices([]); await r.connection.handle({ action: 'list' }); await r.internal();
    } else if (mode === 'fatal-error') {
      r.worker.send({ type: 'error', ok: false, error: 'internal_profile_not_qualified' }); r.worker.close(1);
    } else if (mode === 'clear') await r.connection.handle({ action: 'clear' });
    else {
      await r.connection.shutdown();
      const fresh = createObdConnectionManager({ repoRoot: root, env: { PORSCHE981_CONNECTION_STATE: r.stateFile }, listFn: async () => ({ devices: [device] }) });
      try {
        assert.equal(fresh.snapshot().selectedDeviceId, null); assert.equal(fresh.snapshot().purpose, 'diagnostic');
        await fresh.handle({ action: 'configure', purpose: 'internal', canNetwork: 'drive' });
        assert.equal(fresh.snapshot().internal.vehicleBinding, 'unidentified');
      } finally { await fresh.shutdown(); }
    }
    assert.equal(r.connection.snapshot().internal?.vehicleBinding || 'unidentified', 'unidentified');
    checks.push(mode + ': cached identity invalidated; persisted settings cannot reconstruct proof');
  } finally { await r.connection.shutdown(); }
}
for (const delivery of ['whole-line', 'fragmented-line', 'too-many-frames']) {
  const r = rig(); try {
    await r.select(); await r.connect(); await r.identify('981'); await r.internal();
    assert.equal((await r.connection.handle({ action: 'new-batch' })).ok, true); await tick();
    const count = delivery === 'too-many-frames' ? 513 : 512;
    const frames = Array.from({ length: count }, (_, i) => ({ canId: 0x1fffffff - i, extended: true,
      dataHex: i.toString(16).toUpperCase().padStart(16, '0'), timestampUs: 1700000000000000 + i,
      timestampSource: 'host-chunk-arrival' }));
    const wire = Buffer.from(JSON.stringify({ type: 'frames', ok: true, deviceId: device.id, canNetwork: 'drive',
      simulation: false, receiveBatchId: r.connection.snapshot().internal.receiveBatchId, frames }) + '\n');
    assert.ok(wire.length > 64 * 1024 && wire.length < 128 * 1024);
    if (delivery === 'fragmented-line') {
      const split = 64 * 1024 + 1; assert.ok(wire.length > split);
      r.worker.stdout.write(wire.subarray(0, split));
      assert.equal(r.connection.snapshot().connected, true, 'valid incomplete line retains its connection');
      assert.equal(r.connection.snapshot().internal.frameCount, 0);
      r.worker.stdout.write(wire.subarray(split));
    } else r.worker.stdout.write(wire);
    if (delivery === 'too-many-frames') {
      assert.equal(r.connection.snapshot().connected, false);
      assert.ok(r.connection.snapshot().monitorDiagnostics.events.some(e => e.type === 'closed' && e.reason === 'internal-frame-invalid'));
      assert.equal(r.connection.snapshot().internal.vehicleBinding, 'unidentified');
      assert.equal(r.connection.snapshot().internal.frameCount, 0);
    } else {
      const state = r.connection.snapshot(); assert.equal(state.connected, true);
      assert.equal(state.internal.frameCount, 512); assert.equal(state.internal.retainedFrames, 512);
      assert.deepEqual(state.internal.latest.map(f => [f.canId, f.dataHex, f.timestampUs]),
        frames.slice(-256).map(f => [f.canId, f.dataHex, f.timestampUs]));
      assert.equal((await r.connection.handle({ action: 'receive-stop' })).ok, true); await tick();
      assert.equal(r.connection.snapshot().internal.receiveState, 'standby');
    }
    checks.push(delivery + ': full CAN-frame wire batch respects byte and frame limits without loss');
  } finally { await r.connection.shutdown(); }
}
await fs.writeFile(path.join(output, 'result.json'), JSON.stringify({ passed: true, checks, root, deviceIO: false, vehicleIO: false }, null, 2) + '\n');
console.log('PASS ' + checks.length + ' internal vehicle context compositions');
clearTimeout(watchdog);
