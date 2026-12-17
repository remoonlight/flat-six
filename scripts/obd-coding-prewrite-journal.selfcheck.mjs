import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const modulePath = path.resolve(process.argv[2] || 'apps/desktop/electron/coding-operation-journal.mjs');
const { createCodingOperationJournal, codingJournalHash: hash } = await import(pathToFileURL(modulePath));
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'flat-six-prewrite-journal-'));
const steps = [
  { key: 'testerIdentity', requestSha256: hash('fixture-tester-pdu'), positiveResponseSha256: hash('6EF198') },
  { key: 'repairDate', requestSha256: hash('fixture-date-pdu'), positiveResponseSha256: hash('6EF199') },
];
const base = { mode: 'vehicle', ecu: 'headlamp-left', scopeKey: 'a'.repeat(64), backupId: 'b'.repeat(64),
  targets: [{ key: 'DID:04A1', sha256: hash('fixture-target'), changed: true }], prewrite: steps };
const newJournal = (name, filesystem) => createCodingOperationJournal({ directory: path.join(root, name), ...(filesystem ? { filesystem } : {}) });
const intended = i => ({ key: steps[i].key, requestSha256: steps[i].requestSha256 });
const returned = i => ({ key: steps[i].key, positiveResponseSha256: steps[i].positiveResponseSha256 });
const target = data => ({ key: data.targets[0].key, targetSha256: data.targets[0].sha256 });
const completed = data => ({ scopeTargetSha256: hash(JSON.stringify(data.targets.map(({ key, sha256 }) => ({ key, sha256 })))) });
const observation = data => ({ capturedUtc: '2026-10-30T00:00:00.000Z', blocks: data.targets.map(({ key, sha256 }) => ({ key, sha256 })) });
const cases = [];
async function test(name, run) { await run(); cases.push(name); }
async function opened(name, data = base, filesystem) {
  const journal = newJournal(name, filesystem), state = await journal.begin(data);
  return { journal, id: state.operationId };
}
async function acknowledge(journal, id, count = 2) {
  for (let i = 0; i < count; i++) {
    await journal.append(id, 'prewrite-intent', intended(i));
    await journal.append(id, 'prewrite-returned', returned(i));
  }
}
function failingSync(phase) {
  let armed = true;
  return { ...fs, open: async (...args) => {
    const handle = await fs.open(...args); let actual;
    return new Proxy(handle, { get(target, key) {
      if (key === 'writeFile') return async (body, ...rest) => {
        if (String(args[0]).includes('.pending-')) actual = JSON.parse(body).event?.phase;
        return target.writeFile(body, ...rest);
      };
      if (key === 'sync') return async () => { if (actual === phase && armed) { armed = false; throw Error('injected-fsync'); } return target.sync(); };
      const value = target[key]; return typeof value === 'function' ? value.bind(target) : value;
    } });
  } };
}
function failingCleanup(phase) {
  let armed = true;
  return { ...fs, unlink: async file => {
    if (armed && String(file).includes('.pending-') && JSON.parse(await fs.readFile(file, 'utf8')).event.phase === phase) {
      armed = false; throw Error('injected-after-publish');
    }
    return fs.unlink(file);
  } };
}

try {
  await test('invalid-declarations-create-no-directory', async () => {
    const invalid = [null, [], [steps[0], steps[0]], [steps[0], steps[1], steps[0]],
      [{ ...steps[0], key: 'unknown-write' }], [{ ...steps[0], requestSha256: 'bad' }],
      [{ ...steps[0], positiveResponseSha256: null }], [{ ...steps[0], payloadHex: '2EF198' }]];
    for (const prewrite of invalid) await assert.rejects(newJournal('invalid').begin({ ...base, prewrite }), /metadata-invalid/);
    await assert.rejects(fs.stat(path.join(root, 'invalid')), { code: 'ENOENT' });
  });
  await test('prewrite-order-is-owner-declared-and-not-guessed', async () => {
    const metadata = { ...base, prewrite: [...steps].reverse() }, { journal, id } = await opened('reverse', metadata);
    await assert.rejects(journal.append(id, 'prewrite-intent', intended(0)), /prewrite-replay-or-order/);
    await journal.append(id, 'prewrite-intent', intended(1));
    assert.equal((await journal.inspect(id)).currentPrewriteKey, 'repairDate');
  });
  await test('cannot-skip-prewrite-before-record-or-completion', async () => {
    const { journal, id } = await opened('skip');
    await assert.rejects(journal.append(id, 'write-intent', target(base)), /replay-or-order/);
    await assert.rejects(journal.append(id, 'completed', completed(base)), /scope-unverified/);
    await acknowledge(journal, id, 1);
    await assert.rejects(journal.append(id, 'write-intent', target(base)), /replay-or-order/);
    assert.equal((await journal.inspect(id)).sequence, 2);
  });
  await test('intent-hash-and-current-step-must-match', async () => {
    const { journal, id } = await opened('intent');
    for (const data of [intended(1), { ...intended(0), requestSha256: hash('other') }, { ...intended(0), extra: true }, null])
      await assert.rejects(journal.append(id, 'prewrite-intent', data), /prewrite-replay-or-order/);
    assert.equal((await journal.inspect(id)).sequence, 0);
  });
  await test('response-needs-exact-declared-hash-and-step', async () => {
    const { journal, id } = await opened('response');
    await journal.append(id, 'prewrite-intent', intended(0));
    for (const data of [returned(1), { ...returned(0), positiveResponseSha256: hash('negative-or-pending') }, { ...returned(0), extra: true }, null])
      await assert.rejects(journal.append(id, 'prewrite-returned', data), /prewrite-response-mismatch/);
    assert.equal((await journal.inspect(id)).phase, 'prewrite-intent');
    await journal.append(id, 'prewrite-returned', returned(0));
  });
  await test('intent-and-positive-return-cannot-be-replayed', async () => {
    const { journal, id } = await opened('replay');
    await acknowledge(journal, id, 1);
    await assert.rejects(journal.append(id, 'prewrite-intent', intended(0)), /prewrite-replay-or-order/);
    await assert.rejects(journal.append(id, 'prewrite-returned', returned(0)), /prewrite-response-mismatch/);
    assert.deepEqual((await journal.inspect(id)).prewriteIntended, ['testerIdentity']);
  });
  await test('metadata-return-is-not-coding-block-verification', async () => {
    const { journal, id } = await opened('not-verified');
    await acknowledge(journal, id);
    const state = await journal.inspect(id);
    assert.deepEqual(state.prewriteReturned, ['testerIdentity', 'repairDate']);
    assert.deepEqual(state.intended, []); assert.deepEqual(state.verified, []);
    await assert.rejects(journal.append(id, 'block-verified', target(base)), /verification-order/);
    await assert.rejects(journal.append(id, 'completed', completed(base)), /scope-unverified/);
  });
  await test('full-software-record-flow-keeps-prewrite-and-targets-separate', async () => {
    const { journal, id } = await opened('complete');
    await acknowledge(journal, id);
    for (const phase of ['write-intent', 'write-returned', 'block-verified']) await journal.append(id, phase, target(base));
    const end = await journal.append(id, 'completed', completed(base));
    assert.equal(end.requiresReconciliation, false); assert.deepEqual(end.verified, [base.targets[0].key]);
    assert.equal(end.executionEnabled, false); assert.equal(end.automaticWriteRetry, false);
    assert.equal((await journal.begin(base)).phase, 'backed-up');
  });
  await test('legacy-record-only-journals-still-work', async () => {
    const metadata = { ...base }; delete metadata.prewrite;
    const { journal, id } = await opened('legacy', metadata);
    for (const phase of ['write-intent', 'write-returned', 'block-verified']) await journal.append(id, phase, target(metadata));
    assert.equal((await journal.append(id, 'completed', completed(metadata))).requiresReconciliation, false);
  });
  await test('failure-before-any-intent-releases-scope', async () => {
    const { journal, id } = await opened('no-intent');
    await assert.rejects(journal.append(id, 'outcome-unknown', { error: 'no request' }), /failure-state-invalid/);
    await journal.append(id, 'failed-before-write', { error: 'guard rejected' });
    assert.equal((await journal.begin(base)).phase, 'backed-up');
  });
  await test('metadata-intent-is-a-vehicle-mutation-intent-after-reopen', async () => {
    const { journal, id } = await opened('reopen');
    await journal.append(id, 'prewrite-intent', intended(0));
    const reopened = newJournal('reopen'), state = await reopened.inspect(id);
    assert.equal(state.requiresReconciliation, true); assert.deepEqual(state.intended, []);
    await assert.rejects(reopened.begin(base), /unresolved-prior-write/);
    await assert.rejects(reopened.append(id, 'failed-before-write', { error: 'no coding block sent' }), /failure-state-invalid/);
  });
  await test('unknown-metadata-outcome-retains-lock-and-cannot-resend', async () => {
    const { journal, id } = await opened('unknown');
    await journal.append(id, 'prewrite-intent', intended(0));
    const state = await journal.append(id, 'outcome-unknown', { error: 'model lost connection' });
    assert.equal(state.requiresReconciliation, true);
    await assert.rejects(journal.append(id, 'prewrite-intent', intended(0)), /prewrite-replay-or-order/);
    await assert.rejects(journal.begin(base), /unresolved-prior-write/);
  });
  await test('original-code-readback-cannot-resolve-unknown-metadata', async () => {
    const { journal, id } = await opened('unqualified-reconcile');
    await journal.append(id, 'prewrite-intent', intended(0));
    const state = await journal.append(id, 'outcome-unknown', { error: 'metadata reply unknown' });
    await assert.rejects(journal.reconcile(id, observation(base), state.lastSha256), /prewrite-reconciliation-unqualified/);
    assert.equal((await journal.inspect(id)).lastSha256, state.lastSha256);
    assert.deepEqual(await fs.readdir(path.join(root, 'unqualified-reconcile', `scope-${base.scopeKey}.lock`)), [`${id}.owner`]);
  });
  await test('second-metadata-unknown-is-not-hidden-by-first-positive', async () => {
    const { journal, id } = await opened('second-unknown');
    await acknowledge(journal, id, 1); await journal.append(id, 'prewrite-intent', intended(1));
    const state = await journal.append(id, 'outcome-unknown', { error: 'date reply unknown' });
    await assert.rejects(journal.reconcile(id, observation(base), state.lastSha256), /prewrite-reconciliation-unqualified/);
    assert.deepEqual(state.prewriteReturned, ['testerIdentity']);
  });
  await test('known-metadata-returns-allow-owned-original-read-reconciliation', async () => {
    for (const count of [1, 2]) {
      const { journal, id } = await opened(`known-${count}`); await acknowledge(journal, id, count);
      const state = await journal.append(id, 'outcome-unknown', { error: 'owner aborted after known positives' });
      const reconciled = await journal.reconcile(id, observation(base), state.lastSha256);
      assert.equal(reconciled.phase, 'readback-reconciled'); assert.equal(reconciled.requiresReconciliation, false);
      assert.equal(reconciled.verified.length, 0); assert.equal(reconciled.automaticWriteRetry, false);
      assert.notEqual((await journal.begin(base)).operationId, id);
    }
  });
  await test('different-scope-can-proceed-while-one-metadata-outcome-is-unknown', async () => {
    const { journal, id } = await opened('scopes'); await journal.append(id, 'prewrite-intent', intended(0));
    assert.equal((await journal.begin({ ...base, scopeKey: 'c'.repeat(64) })).phase, 'backed-up');
    await assert.rejects(journal.begin(base), /unresolved-prior-write/);
  });
  await test('racing-prewrite-appenders-cannot-duplicate-an-intent', async () => {
    const { journal, id } = await opened('race');
    const results = await Promise.allSettled([journal.append(id, 'prewrite-intent', intended(0)), newJournal('race').append(id, 'prewrite-intent', intended(0))]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.deepEqual((await journal.inspect(id)).prewriteIntended, ['testerIdentity']);
  });
  await test('fsync-failure-prevents-intent-publication-and-dispatch', async () => {
    const { journal, id } = await opened('intent-fsync', base, failingSync('prewrite-intent')); let dispatches = 0;
    await assert.rejects(async () => { await journal.append(id, 'prewrite-intent', intended(0)); dispatches++; }, /injected-fsync/);
    const state = await journal.inspect(id);
    assert.equal(state.phase, 'backed-up'); assert.equal(state.requiresReconciliation, false); assert.equal(dispatches, 0);
    await journal.append(id, 'failed-before-write', { error: 'durable intent failed' });
  });
  await test('post-publication-failure-is-unknown-even-with-zero-dispatches', async () => {
    const { journal, id } = await opened('intent-published', base, failingCleanup('prewrite-intent')); let dispatches = 0;
    await assert.rejects(async () => { await journal.append(id, 'prewrite-intent', intended(0)); dispatches++; }, /after-publish/);
    const state = await journal.inspect(id); assert.equal(state.phase, 'prewrite-intent'); assert.equal(dispatches, 0);
    assert.equal(state.requiresReconciliation, true);
    await assert.rejects(journal.append(id, 'failed-before-write', { error: 'did not dispatch' }), /failure-state-invalid/);
  });
  await test('reply-fsync-failure-does-not-claim-positive-was-durable', async () => {
    const { journal, id } = await opened('reply-fsync', base, failingSync('prewrite-returned'));
    await journal.append(id, 'prewrite-intent', intended(0));
    await assert.rejects(journal.append(id, 'prewrite-returned', returned(0)), /injected-fsync/);
    const state = await journal.inspect(id); assert.deepEqual(state.prewriteReturned, []);
    await assert.rejects(journal.reconcile(id, observation(base), state.lastSha256), /prewrite-reconciliation-unqualified/);
  });
  await test('committed-reply-survives-post-publication-cleanup-failure', async () => {
    const { journal, id } = await opened('reply-published', base, failingCleanup('prewrite-returned'));
    await journal.append(id, 'prewrite-intent', intended(0));
    await assert.rejects(journal.append(id, 'prewrite-returned', returned(0)), /after-publish/);
    const state = await journal.inspect(id); assert.deepEqual(state.prewriteReturned, ['testerIdentity']);
    await journal.reconcile(id, observation(base), state.lastSha256);
    assert.equal((await journal.begin(base)).phase, 'backed-up');
  });
  await test('snapshot-input-and-inspection-mutations-do-not-change-history', async () => {
    const metadata = structuredClone(base), journal = newJournal('snapshots'), pending = journal.begin(metadata);
    metadata.prewrite[0].requestSha256 = hash('changed');
    const state = await pending; state.metadata.prewrite.reverse(); state.prewriteIntended.push('repairDate');
    await journal.append(state.operationId, 'prewrite-intent', intended(0));
    assert.deepEqual((await journal.inspect(state.operationId)).prewriteIntended, ['testerIdentity']);
  });
  await test('record-cannot-reenter-prewrite-after-writing-starts', async () => {
    const { journal, id } = await opened('after-write'); await acknowledge(journal, id);
    await journal.append(id, 'write-intent', target(base));
    await assert.rejects(journal.append(id, 'prewrite-intent', intended(0)), /prewrite-replay-or-order/);
    await assert.rejects(journal.append(id, 'prewrite-returned', returned(1)), /prewrite-response-mismatch/);
  });
  await test('single-declared-prewrite-step-is-supported', async () => {
    const metadata = { ...base, prewrite: [steps[1]] }, { journal, id } = await opened('single', metadata);
    await journal.append(id, 'prewrite-intent', intended(1)); await journal.append(id, 'prewrite-returned', returned(1));
    await journal.append(id, 'write-intent', target(metadata));
    assert.deepEqual((await journal.inspect(id)).prewriteReturned, ['repairDate']);
  });
  await test('process-exit-retains-durable-metadata-intent-and-known-return', async () => {
    for (const returnReply of [false, true]) {
      const directory = path.join(root, `child-${returnReply}`);
      const source = `import {createCodingOperationJournal as create} from ${JSON.stringify(pathToFileURL(modulePath).href)};
        const j=create({directory:process.argv[1]}),m=JSON.parse(process.argv[2]),s=await j.begin(m);
        await j.append(s.operationId,'prewrite-intent',{key:m.prewrite[0].key,requestSha256:m.prewrite[0].requestSha256});
        if(process.argv[3]==='true')await j.append(s.operationId,'prewrite-returned',{key:m.prewrite[0].key,positiveResponseSha256:m.prewrite[0].positiveResponseSha256});
        process.stdout.write(s.operationId);process.exit(0);`;
      const id = execFileSync(process.execPath, ['--input-type=module', '-e', source, directory, JSON.stringify(base), String(returnReply)], { encoding:'utf8', timeout:10000 });
      const journal = createCodingOperationJournal({ directory }), state = await journal.inspect(id);
      assert.equal(state.requiresReconciliation, true); assert.equal(state.prewriteReturned.length, returnReply ? 1 : 0);
      await assert.rejects(journal.begin(base), /unresolved-prior-write/);
    }
  });
  await test('all-775-valid-history-events-remain-readable', async () => {
    const directory = path.join(root, 'max-history'), id = randomUUID(), folder = path.join(directory, id);
    const metadata = { ...base, targets: Array.from({length:256}, (_,i) => ({ key:`DID:${i}`, sha256:hash(String(i)), changed:true })) };
    await fs.mkdir(folder, {recursive:true}); let sequence=0, previousSha256=null;
    async function emit(phase,data) {
      const event={operationId:id,sequence,previousSha256,phase,data,createdUtc:'2026-10-30T00:00:00.000Z'},sha256=hash(JSON.stringify(event));
      await fs.writeFile(path.join(folder, `${String(sequence++).padStart(6,'0')}.json`), JSON.stringify({event,sha256})); previousSha256=sha256;
    }
    await emit('backed-up',metadata);
    for(let i=0;i<2;i++){await emit('prewrite-intent',intended(i));await emit('prewrite-returned',returned(i));}
    for(const t of metadata.targets)for(const phase of ['write-intent','write-returned','block-verified'])await emit(phase,{key:t.key,targetSha256:t.sha256});
    await emit('outcome-unknown',{error:'model final identity unknown'});await emit('readback-reconciled',observation(metadata));
    assert.equal(sequence,775);
    const state=await createCodingOperationJournal({directory}).inspect(id);
    assert.equal(state.sequence,774);assert.equal(state.requiresReconciliation,false);assert.equal(state.verified.length,256);
  });
  console.log(JSON.stringify({ok:true,cases:cases.length,checks:cases,actualTemporaryFileJournal:true,
    processExitCases:2,powerLossVerified:false,vehicleDispatches:0,newVehicleWriteAuthority:false}));
} finally { await fs.rm(root, {recursive:true,force:true}); }
