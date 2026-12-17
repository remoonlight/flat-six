/** Test-only current Python gateway output through the actual stream/lease.
 * The worker is synthetic. This establishes no device or vehicle qualification. */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function identifyModeledVehicle({ repoRoot, connection, gate, model, beforeClose, beforeResume }) {
  assert.equal(model.syntheticPort, true);
  assert.equal(model.deviceIO, false); assert.equal(model.vehicleIO, false);
  const { createManufacturerStream } = await import(pathToFileURL(path.join(repoRoot, 'apps/desktop/electron/manufacturer-stream.mjs')));
  let worker, continueResume, closed = false;
  const bridge = Object.create(connection);
  if (beforeResume) bridge.resumeAfterSession = async options => {
    await new Promise(resolve => { continueResume = resolve; });
    return connection.resumeAfterSession(options);
  };
  const stream = createManufacturerStream({ repoRoot, gate, connection: bridge, env: {}, allowInjectedLive: true,
    spawnFn() {
      worker = new EventEmitter(); worker.stdin = new PassThrough(); worker.stdout = new PassThrough(); worker.stderr = new PassThrough();
      worker.kill = () => { if (!closed) { closed = true; worker.emit('close', null, 'SIGTERM'); } }; return worker;
    } });
  try {
    const start = await stream.handle({ action: 'identify-vehicle', confirmedReadOnly: true, x431Inactive: true }, 1);
    assert.equal(start.ok, true, JSON.stringify(start));
    worker.emit('spawn');
    for (const frame of model.frames) worker.stdout.write(JSON.stringify(frame) + '\n');
    await beforeClose?.();
    closed = true; worker.emit('close', 0);
    await new Promise(resolve => setImmediate(resolve));
    if (beforeResume) { await beforeResume(); continueResume(); }
    await new Promise(resolve => setImmediate(resolve));
    const done = stream.handle({ action: 'status', sessionId: start.sessionId, cursor: 0, connectionCursor: 0 }, 1);
    assert.equal(done.released, true, JSON.stringify(done));
    assert.equal(done.error, null, JSON.stringify(done));
    return done;
  } finally { if (worker && !closed) worker.kill(); continueResume?.(); await stream.shutdown(); }
}
