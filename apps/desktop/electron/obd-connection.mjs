/**
 * Bounded OBD connection IPC: persistent ATRV monitor + list/select/disconnect.
 * Renderer never supplies a COM path. Live sessions read selected identity from here.
 */
import { createCanFrameBatch, createCanPcapWriter, loadInternalSignals } from "./internal-can-data.mjs";
import { gatewayVehicleAnchorMetadata } from "./coding-read-evidence.mjs";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { buildDeviceRegistry, readKnownDevices } from "./obd-device-registry.mjs";
import { resolvePythonCandidates } from "./offline-diagnostics.mjs";
import { liveBlocked, validateSessionRequest } from "./read-only-session.mjs";
import {
  ATRV_INTERVAL_MS,
  ELM_DEFAULT_BAUDS,
  validSerialBaud,
  supportsSerialBaud,
  MONITOR_GRACEFUL_MS,
  MONITOR_HANDSHAKE_MS,
  MONITOR_KILL_WAIT_MS,
  MONITOR_LIVENESS_MS,
  VOLTAGE_FRESH_MS,
  acceptMonitorReading,
  createTransportGate,
  formatHeaderVoltage,
  isTransportFault,
  nextRetryDelayMs,
  parseVoltageVolts,
  voltageFresh,
  tcpEndpointId,
  parseTcpDeviceId,
  validObdDeviceId,
} from "../src/obd-connection-logic.mjs";

export const CONNECTION_CHANNEL = "diagnostics:connection";
export {
  ATRV_INTERVAL_MS,
  VOLTAGE_FRESH_MS,
  acceptMonitorReading,
  createTransportGate,
  formatHeaderVoltage,
  nextRetryDelayMs,
  parseVoltageVolts,
};

const ACTIONS = new Set(["list", "select", "configure", "configure-network", "configure-serial", "connect", "voltage", "disconnect", "clear", "status", "record-start", "record-stop", "new-batch", "receive-stop", "save-result"]);
const MODELS = new Set(["vLinker", "OBDLink MX+", "ELM327", "OBDKey", "OBDLink", "CANtieCAR", "VNCI", "PT3G"]);

function vnciAdapterInfo(value, deviceId, observedAt) {
  if (!value || typeof value !== "object" || Array.isArray(value)
      || !deviceId.startsWith("vnci:") || value.serial !== deviceId.slice(5)
      || value.managementSerialMatched !== true || value.driverFirmwareMatched !== true
      || value.vehicleQualified !== false
      || ![value.driverVersion, value.firmwareImage].every(v => typeof v === "string" && /^[\x21-\x7E]{1,96}$/.test(v))
      || ![value.identityPageSha256, value.versionPageSha256].every(v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v))) return null;
  return { serial: value.serial, driverVersion: value.driverVersion, firmwareImage: value.firmwareImage,
    managementSerialMatched: true, driverFirmwareMatched: true, vehicleQualified: false,
    identityPageSha256: value.identityPageSha256, versionPageSha256: value.versionPageSha256, observedAt };
}
const MAX_JSON = 16 * 1024;
const RECORDING_DURATION_MS = 10 * 60 * 1000;
const LIST_TIMEOUT_MS = 20_000;
// A valid 512-frame CAN event exceeds 64 KiB with full payloads and host times.
// Keep the wire bounded; the frame decoder independently enforces 512 items.
const MONITOR_LINE_CAP = 128 * 1024;
const FLAGS = Object.freeze({ executionEnabled: false, liveVerified: false, writePayload: null });

function isPlain(v) {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

export function fail(error, extra = {}) {
  return { ok: false, error, ...FLAGS, ...extra };
}

export function validateConnectionRequest(req) {
  if (!isPlain(req)) return fail("malformed_request");
  if (!ACTIONS.has(req.action)) return fail("invalid_action");
  const allowed =
    req.action === "configure-network" ? ["action", "host", "port"] :
    req.action === "configure-serial" ? ["action", "serialBaud"] :
    req.action === "configure" ? ["action", "purpose", "canNetwork"] :
    req.action === "select" || req.action === "connect" || req.action === "voltage"
      ? ["action", "deviceId", "model"]
      : ["action"];
  const extra = Object.keys(req).filter((k) => !allowed.includes(k));
  if (extra.length) return fail("forbidden_field", { fields: extra });
  if (req.deviceId != null && !validObdDeviceId(req.deviceId)) {
    return fail("malformed_device_id");
  }
  if (req.model != null && (typeof req.model !== "string" || !MODELS.has(req.model))) {
    return fail("malformed_model");
  }
  if (req.purpose != null && !["diagnostic", "internal"].includes(req.purpose)) return fail("invalid_purpose");
  if (req.canNetwork != null && !["drive", "chassis", "comfort", "crash", "adas"].includes(req.canNetwork)) return fail("invalid_can_network");
  if (req.action === "configure-serial" && !validSerialBaud(req.serialBaud)) return fail("serial_baud_invalid");
  if (req.action === "configure" && req.purpose == null && req.canNetwork == null) return fail("missing_settings");
  if (req.action === "configure-network" && !(req.host === null && req.port === null) && !tcpEndpointId(req.host, req.port)) return fail("invalid_network_endpoint");
  try {
    if (Buffer.byteLength(JSON.stringify(req), "utf8") > MAX_JSON) return fail("request_too_large");
  } catch {
    return fail("malformed_request");
  }
  return null;
}

function persistPath(repoRoot, env) {
  if (env.PORSCHE981_CONNECTION_STATE) return env.PORSCHE981_CONNECTION_STATE;
  return path.join(repoRoot, ".local", "obd-connection.json");
}

function loadState(file) {
  const defaults = { deviceId: null, model: null, purpose: "diagnostic", canNetwork: null, networkDeviceId: null, serialBaud: null };
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!isPlain(raw)) return defaults;
    // A new application session requires a fresh manual device selection and
    // starts in diagnostic mode. Historical settings never select/open a head.
    // Retain the developer endpoint definition without selecting it.
    return { ...defaults, networkDeviceId: parseTcpDeviceId(raw.networkDeviceId) ? raw.networkDeviceId : null };
  } catch {
    return defaults;
  }
}

function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2), "utf8");
}

function spawnPython(opts, args, payload, timeoutMs) {
  const env = { ...opts.envIn, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" };
  delete env.PORSCHE981_SERIAL;
  delete env.PORSCHE981_SERIAL_PORT;
  const candidates = opts.spawnFn ? [{ exe: "stub", prefix: [] }] : resolvePythonCandidates(env);
  const spawnFn = opts.spawnFn || spawn;
  return new Promise((resolve) => {
    const tryOne = (idx) => {
      if (idx >= candidates.length) {
        resolve({ ok: false, error: "python_runtime_missing", ...FLAGS });
        return;
      }
      const { exe, prefix } = candidates[idx];
      let child;
      try {
        child = spawnFn(exe, opts.spawnFn ? args : [...prefix, ...args], {
          cwd: opts.repoRoot,
          env,
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
          shell: false,
        });
      } catch {
        tryOne(idx + 1);
        return;
      }
      let stdout = "";
      let stderr = "";
      let settled = false;
      let failure = null;
      let killWatchdog;
      opts.children?.add(child);
      const done = (doc) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(killWatchdog);
        resolve(doc);
      };
      const terminate = (error) => {
        if (failure) return;
        failure = error;
        try {
          child.kill();
        } catch {
          /* */
        }
        killWatchdog = setTimeout(() => done(fail(error)), 1500);
      };
      const timer = setTimeout(() => terminate("timeout"), timeoutMs);
      child.on("error", (err) => {
        if (err && (err.code === "ENOENT" || err.code === "EINVAL") && !opts.spawnFn) {
          opts.children?.delete(child);
          settled = true;
          clearTimeout(timer);
          tryOne(idx + 1);
          return;
        }
        terminate("spawn_failed");
      });
      child.stdout?.on("data", (c) => {
        stdout += c.toString("utf8");
        if (stdout.length > 512 * 1024) terminate("output_cap");
      });
      child.stderr?.on("data", (c) => {
        stderr = (stderr + c.toString("utf8")).slice(-32 * 1024);
      });
      child.on("close", (code) => {
        opts.children?.delete(child);
        if (failure) {
          done(fail(failure));
          return;
        }
        const line = stdout.trim().split("\n").filter(Boolean).pop() || "";
        let doc;
        try {
          doc = JSON.parse(line);
        } catch {
          done(fail("malformed_output", { code, stderr: stderr.slice(0, 200) }));
          return;
        }
        if (!isPlain(doc)) {
          done(fail("protocol_error"));
          return;
        }
        done({ ...doc, ok: code === 0 && doc.ok === true, ...FLAGS, liveVerified: false, writePayload: null });
      });
      try {
        child.stdin.write(payload, "utf8");
      } catch {
        terminate("stdin_closed");
      }
    };
    tryOne(0);
  });
}

function acceptMonitorLine(doc, ctx) {
  return acceptMonitorReading(doc, ctx);
}

export function createObdConnectionManager(opts) {
  const envIn = opts.env || process.env;
  const file = persistPath(opts.repoRoot, envIn);
  const registryFile = file.replace(/\.json$/i, "") + ".devices.json";
  let knownDevices = readKnownDevices(registryFile);
  let deviceRegistry = buildDeviceRegistry({ known: knownDevices }).registry;
  const gate = opts.gate || createTransportGate();
  const listFn = opts.listFn;
  const nowFn = opts.now || Date.now;
  const elapsedNow = opts.elapsedNow || opts.now || (() => performance.now());
  const setReceiveTimer = opts.setReceiveTimeoutFn || opts.setTimeoutFn || setTimeout;
  const clearReceiveTimer = opts.clearReceiveTimeoutFn || opts.clearTimeoutFn || clearTimeout;
  const freshMs = opts.freshMs ?? VOLTAGE_FRESH_MS;
  const setT = opts.setTimeoutFn || setTimeout;
  const clearT = opts.clearTimeoutFn || clearTimeout;
  const children = new Set();
  const spawnOpts = { ...opts, envIn, spawnFn: opts.spawnFn, children };

  let selected = loadState(file);
  let vehicleEpoch = 0, vehicleIdentity = null;
  const vehicleTickets = new WeakMap();
  const headKey = () => JSON.stringify([selected.deviceId, selected.model, selected.serialBaud]);
  function invalidateVehicleIdentity() { vehicleEpoch++; vehicleIdentity = null; }
  function currentVehicleIdentity() {
    return vehicleIdentity?.epoch === vehicleEpoch && vehicleIdentity.head === headKey() ? vehicleIdentity : null;
  }
  function beginVehicleIdentity() {
    if (stopped || nativeReleaseFailure || !dispatchReserved || gate.owner() !== "session" || selected.purpose !== "diagnostic") return null;
    invalidateVehicleIdentity();
    const ticket = Object.freeze({});
    vehicleTickets.set(ticket, { epoch: vehicleEpoch, head: headKey() });
    return ticket;
  }
  function acceptVehicleIdentity(ticket, proofToken) {
    const ticketState = vehicleTickets.get(ticket), proof = gatewayVehicleAnchorMetadata(proofToken);
    vehicleTickets.delete(ticket);
    if (!ticketState || !proof || stopped || nativeReleaseFailure || !wantConnected || sessionBusy() || pendingMutations
      || selected.purpose !== "diagnostic" || ticketState.epoch !== vehicleEpoch || ticketState.head !== headKey()) return false;
    if (receiveBatch?.vehicleHash && receiveBatch.vehicleHash !== proof.vehicleIdentitySha256) {
      frameBatch = createCanFrameBatch({ elapsedNow }); receiveBatch = null;
    }
    vehicleIdentity = Object.freeze({ epoch: vehicleEpoch, head: headKey(), generation: proof.vehicleGeneration,
      vehicleHash: proof.vehicleIdentitySha256, sourceModel: proof.vehicleGeneration === '982' ? proof.sourceModel ?? null : null });
    return true;
  }
  function internalVehicleBinding() {
    const identity = currentVehicleIdentity();
    return !identity ? "unidentified" : identity.generation === "981" || identity.generation === "982" && identity.sourceModel
      ? "ready" : "source-unqualified";
  }
  let connected = false;
  let wantConnected = false;
  let lastList = { devices: [], errors: [] };
  let reading = null;
  let stopped = false;
  let monitorChild = null;
  let monitorToken = null;
  let ingestGen = 0;
  let linkState = "idle";
  let retryTimer = null;
  let retryFails = 0;
  let lastFatal = null;
  let nativeReleaseFailure = null;
  let dispatchReserved = false;
  let pausedForSession = false;
  let watchTimer = null;
  let opChain = Promise.resolve();
  let pendingMutations = 0;
  let stopSession = null;
  let monitorStarts = 0, omittedMonitorEvents = 0;
  const monitorEvents = [];
  function makeFrameBatch(startElapsedMs) {
    try {
      const identity = currentVehicleIdentity();
      const context = identity && Object.freeze({ generation: identity.generation, sourceModel: identity.sourceModel });
      const signals = selected.purpose === "internal" ? (opts.internalSignals
        ? opts.internalSignals(selected.canNetwork, context)
        : context ? loadInternalSignals(opts.repoRoot, selected.canNetwork, context.generation, context.sourceModel) : []) : [];
      if (selected.purpose === "internal" && !identity && signals.length) throw new Error("internal_vehicle_identity_required");
      return createCanFrameBatch({ signals, elapsedNow, startElapsedMs });
    } catch { return createCanFrameBatch({ elapsedNow, startElapsedMs, signalDefinitionError: true }); }
  }
  let frameBatch = makeFrameBatch();
  let receiveBatch = null;
  let recorder = null;
  let recordingGaps = [], omittedRecordingGaps = 0;
  let recordingResult = null;
  let recordingTimer = null, recordingDeadline = 0;
  const handshakeMs = opts.handshakeMs ?? MONITOR_HANDSHAKE_MS;
  const livenessMs = opts.livenessMs ?? MONITOR_LIVENESS_MS;
  const gracefulMs = opts.gracefulMs ?? MONITOR_GRACEFUL_MS;
  const killWaitMs = opts.killWaitMs ?? MONITOR_KILL_WAIT_MS;

  function monitorEvent(type, details = {}) {
    const event = { type, at: nowFn(), ...details };
    monitorEvents.push(event);
    if (monitorEvents.length > 32) { monitorEvents.shift(); omittedMonitorEvents++; }
    // Optional local acceptance observer. Ordinary sessions do not persist logs.
    try { opts.onMonitorEvent?.(event); } catch { /* logging cannot break ownership */ }
  }

  function selectedId() {
    return selected.deviceId;
  }

  function modelForSelection(request, hit) {
    return request.model || (MODELS.has(hit.brand) ? hit.brand : null)
      || (request.deviceId === selected.deviceId ? selected.model : null);
  }

  function clearReading() {
    reading = null;
  }

  function applyReading(volts, source, at) {
    if (source !== "atrv" && source !== "d-pdu-vbatt") {
      clearReading();
      return;
    }
    if (typeof volts !== "number" || !Number.isFinite(volts) || volts < 6 || volts > 20) {
      clearReading();
      return;
    }
    reading = { volts, source, at: at ?? nowFn() };
  }

  function voltageView() {
    const now = nowFn();
    if (!reading || !voltageFresh(reading.at, now, freshMs)) {
      if (reading) reading = null;
      return { voltageVolts: null, voltageSource: null, voltageAt: null };
    }
    return { voltageVolts: reading.volts, voltageSource: reading.source, voltageAt: reading.at };
  }

  function hasInternalProfile(model = selected.model) {
    if (selected.canNetwork !== "drive") return false;
    const id = selected.deviceId;
    if (/^bt:[0-9A-F]{12}$/.test(id)) return ["OBDLink MX+", "OBDLink", "ELM327", "vLinker"].includes(model);
    if (/^usb:[0-9a-f]{64}$/.test(id)) return ["OBDLink", "ELM327", "vLinker"].includes(model);
    return /^vnci:[0-9]{1,16}$/.test(id) && model === "VNCI"
      && lastList.devices.some(d => d.id === id && d.brand === "VNCI");
  }

  function snapshot(extra = {}) {
    expireReceiveBatch();
    expireRecording();
    const v = voltageView();
    const diagnostic = pausedForSession || gate.owner() === "session";
    if (!nativeReleaseFailure && ["disconnecting", "close_failed"].includes(linkState) && !monitorChild && !gate.owner() && !dispatchReserved) {
      linkState = "idle";
      lastFatal = null;
    }
    const state = ["disconnecting", "close_failed"].includes(linkState) ? linkState : diagnostic ? "diagnostic" : linkState;
    return {
      ok: true,
      ...FLAGS,
      selectedDeviceId: selected.deviceId,
      networkEndpoint: parseTcpDeviceId(selected.networkDeviceId),
      model: selected.model,
      serialBaud: selected.serialBaud,
      effectiveSerialBaud: supportsSerialBaud(selected.deviceId, selected.model) ? selected.serialBaud ?? ELM_DEFAULT_BAUDS[selected.model] : null,
      purpose: selected.purpose,
      canNetwork: selected.canNetwork,
      internal: selected.purpose === "internal" ? { ...frameBatch.view(), receiveBatchId: receiveBatch?.id,
        receiveState: receiveBatch?.state || "idle", vehicleBinding: internalVehicleBinding() } : null,
      recording: recorder ? { active: true, file: recorder.file, startedAt: recorder.startedAt, frameCount: recorder.count } : recordingResult,
      internalSupported: hasInternalProfile(),

      connected,
      linkState: state,
      pairingOk: lastList.devices.some((d) => d.id === selected.deviceId && d.paired),
      commOk: connected,
      connectionError: lastFatal,
      adapterInfo: connected ? monitorChild?._adapterInfo ?? null : null,
      monitorDiagnostics: { starts: monitorStarts, events: monitorEvents.slice(), omittedEvents: omittedMonitorEvents },
      devices: lastList.devices,
      deviceRegistry,
      listErrors: lastList.errors || [],
      voltageLabel: formatHeaderVoltage(v.voltageVolts),
      atrvIntervalMs: ATRV_INTERVAL_MS,
      voltageFreshMs: freshMs,
      ...v,
      ...extra,
    };
  }

  function persist() {
    saveState(file, selected);
  }

  function enqueue(fn, allowBusy = false, allowReceive = false) {
    pendingMutations += 1;
    const execute = async () => {
      try {
        if (stopped) return fail("connection_closed");
        if (sessionBusy() && !allowBusy) return fail("busy");
        if (receiveBatch && receiveBatch.state !== "standby" && !allowReceive) return fail("busy");
        return await fn();
      } finally {
        pendingMutations -= 1;
      }
    };
    const run = opChain.then(execute, execute);
    opChain = run.then(
      () => {},
      () => {},
    );
    return run;
  }

  function clearWatch() {
    if (watchTimer) clearT(watchTimer);
    watchTimer = null;
  }

  function cancelRetry() {
    if (retryTimer) clearT(retryTimer);
    retryTimer = null;
  }

  function sessionBusy() {
    return gate.owner() === "session" || dispatchReserved;
  }

  function noteLiveAtrv(adapter, mode) {
    if (mode !== "live") return;
    const source = adapter?.voltageSource === "d-pdu-vbatt" ? "d-pdu-vbatt" : "atrv";
    const volts = source === "d-pdu-vbatt" ? adapter.volts : parseVoltageVolts(adapter?.atrv);
    if (volts == null) return;
    applyReading(volts, source);
  }

  async function listDevices() {
    if (nativeReleaseFailure) return fail(nativeReleaseFailure, snapshot({ ok: false }));
    if (gate.owner() || monitorChild || dispatchReserved) return fail("disconnect_before_refresh", snapshot({ ok: false }));
    try {
      const doc = listFn
        ? await listFn()
        : envIn.PORSCHE981_CONNECTION_FIXTURE
          ? JSON.parse(fs.readFileSync(envIn.PORSCHE981_CONNECTION_FIXTURE, "utf8"))
          : await spawnPython(spawnOpts, ["-m", "scripts.diagnostics.connection"], JSON.stringify({ action: "list" }) + "\n", LIST_TIMEOUT_MS);
      const observed = Array.isArray(doc.devices) ? doc.devices.filter((d) => d && validObdDeviceId(d.id) &&
        !d.id.startsWith("tcp:") && d.available === true && (MODELS.has(d.brand) || d.brand === "unresolved")) : [];
      if (selected.networkDeviceId) observed.push({ id: selected.networkDeviceId, brand: "unresolved", name: selected.networkDeviceId.slice(4),
        available: true, paired: false, transport: "tcp", guidance: "已配置网络地址，连接后才核对诊断头；请手选实际型号。" });
      const devices = observed.filter((d) => doc.host?.drivers?.[d.brand]?.supportFilesQualified !== false);
      lastList = { devices, errors: Array.isArray(doc.errors) ? doc.errors : doc.error ? [doc.error] : [] };
      const registered = buildDeviceRegistry({ devices: observed, host: doc.host || {}, known: knownDevices });
      deviceRegistry = registered.registry;
      knownDevices = registered.known;
      try {
        fs.mkdirSync(path.dirname(registryFile), { recursive: true });
        fs.writeFileSync(registryFile, JSON.stringify({ version: 1, devices: knownDevices }, null, 2), "utf8");
      } catch { lastList.errors.push("device-registry-save-failed"); }
      if (!devices.some((d) => d.id === selected.deviceId && d.available) && !wantConnected) {
        connected = false;
        clearReading();
        if (selected.deviceId) {
          invalidateVehicleIdentity();
          selected = { ...selected, deviceId: null, model: null, serialBaud: null, purpose: "diagnostic", canNetwork: null };
          persist();
        }
      }
      return snapshot({ ok: true });
    } catch {
      lastList = { devices: [], errors: ["list-failed"] };
      deviceRegistry = buildDeviceRegistry({ known: knownDevices }).registry;
      if (!wantConnected) clearReading();
      return fail("list_failed", snapshot({ ok: false }));
    }
  }

  function terminateMonitor(child) {
    child._terminationRequested = true;
    return child.kill();
  }

  function monitorReleased(child) {
    // A reported operation error exits 1 even after successful adapter cleanup.
    // Signals/forced termination and unexplained nonzero exits never prove it.
    return child._exited === true && child._terminationRequested !== true && child._closeSignal == null
      && child._stopReported === true && child._stopCleanupOk === true
      && (child._closeCode === 0 || (child._closeCode === 1 && child._operationFailed === true));
  }

  function waitUntilClosed(child, maxMs) {
    return new Promise((resolve) => {
      // 'exit' sets exitCode before stdout/stderr drain and 'close' arrives.
      if (!child || child._exited) {
        resolve(true);
        return;
      }
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearT(timer);
        resolve(ok);
      };
      const onClose = () => finish(true);
      child.once("close", onClose);
      const timer = setT(() => {
        child.removeListener("close", onClose);
        finish(false);
      }, maxMs);
    });
  }

  async function stopMonitorProcess() {
    const child = monitorChild;
    if (!child) return nativeReleaseFailure ? { ok: false, error: nativeReleaseFailure } : { ok: true };
    monitorEvent("stop-requested", { generation: child._monitorGeneration, pid: child.pid ?? null });
    ingestGen += 1;
    clearWatch();
    try {
      child.stdin.write(JSON.stringify({ action: "stop" }) + "\n", "utf8");
    } catch {
      /* */
    }
    const closeResult = () => {
      if (!monitorReleased(child)) {
        invalidateVehicleIdentity();
        nativeReleaseFailure = "adapter_release_not_verified";
        linkState = "close_failed";
        lastFatal = nativeReleaseFailure;
        return { ok: false, error: nativeReleaseFailure };
      }
      return { ok: true };
    };
    if (await waitUntilClosed(child, gracefulMs)) return closeResult();
    try {
      monitorEvent("forced-kill", { generation: child._monitorGeneration, reason: "graceful-close-timeout" });
      terminateMonitor(child);
    } catch {
      /* */
    }
    if (await waitUntilClosed(child, killWaitMs)) return closeResult();
    monitorEvent("close-timeout", { generation: child._monitorGeneration });
    invalidateVehicleIdentity();
    return { ok: false, error: "monitor_close_timeout" };
  }

  function armWatch(ms, reason) {
    clearWatch();
    watchTimer = setT(() => {
      watchTimer = null;
      if (stopped || !monitorChild) return;
      monitorEvent("watchdog", { generation: monitorChild._monitorGeneration, reason,
        lastAcceptedAt: monitorChild._lastAcceptedAt ?? null });
      lastFatal = reason;
      if (selected.purpose !== "internal" || !receiveBatch || receiveBatch.state === "standby" || !isTransportFault(reason)) invalidateVehicleIdentity();
      connected = false;
      clearReading();
      monitorChild._reportedFailure = true;
      try {
        terminateMonitor(monitorChild);
      } catch {
        /* retain until close */
      }
    }, ms);
  }

  function scheduleRetry(error) {
    if (stopped || !wantConnected || pausedForSession) return;
    if (selected.purpose === "diagnostic" || !receiveBatch || receiveBatch.state === "standby") {
      invalidateVehicleIdentity();
      // An idle diagnostic connection waits for an explicit Retry/Terminate
      // choice. Task recovery and active internal reception have separate rules.
      cancelRetry();
      wantConnected = false;
      connected = false;
      clearReading();
      lastFatal = error;
      linkState = "retry-required";
      monitorEvent("retry-required", { reason: String(error).slice(0, 160) });
      return;
    }
    if (!isTransportFault(error)) {
      invalidateVehicleIdentity();
      wantConnected = false;
      connected = false;
      linkState = "idle";
      clearReading();
      return;
    }
    connected = false;
    clearReading();
    linkState = "reconnecting";
    retryFails += 1;
    const delay = opts.retryDelayMs ? opts.retryDelayMs(retryFails) : nextRetryDelayMs(retryFails);
    monitorEvent("retry-scheduled", { reason: String(error).slice(0, 160), delayMs: delay });
    cancelRetry();
    retryTimer = setT(() => {
      retryTimer = null;
      if (stopped || !wantConnected || pausedForSession) return;
      void startMonitor();
    }, delay);
  }

  function endReceiveBatch(reason = "time-limit") {
    if (!receiveBatch || ["stopping", "standby"].includes(receiveBatch.state)) return;
    clearReceiveTimer(receiveBatch.timer);
    receiveBatch.state = monitorChild ? "stopping" : "standby";
    frameBatch.stop(reason);
    finishRecording(reason);
    if (monitorChild) {
      try { monitorChild.stdin.write(JSON.stringify({ action: "receive-stop", receiveBatchId: receiveBatch.id, reason }) + "\n"); }
      catch { lastFatal = "stdin_closed"; try { terminateMonitor(monitorChild); } catch { /* ownership retained */ } }
    }
  }

  function expireReceiveBatch() {
    if (receiveBatch && elapsedNow() >= receiveBatch.deadline) endReceiveBatch();
  }

  function startReceiveBatch(sendControl = false) {
    const started = elapsedNow();
    const nextFrames = makeFrameBatch(started), view = nextFrames.view();
    // Explicit zero-definition injection is retained for raw transport tests.
    // Production never supplies internalSignals and cannot use this route.
    const rawFixture = typeof opts.internalSignals === "function" && !view.verifiedSignalCount && !view.signalDefinitionError;
    if (!rawFixture && internalVehicleBinding() !== "ready") throw new Error(internalVehicleBinding() === "unidentified"
      ? "internal_vehicle_identity_required" : "internal_vehicle_source_unqualified");
    if (!rawFixture && (!view.verifiedSignalCount || view.signalDefinitionError)) throw new Error("internal_vehicle_source_unqualified");
    if (receiveBatch) clearReceiveTimer(receiveBatch.timer);
    frameBatch = nextFrames;
    const batch = { id: randomUUID(), deadline: started + RECORDING_DURATION_MS, state: "starting",
      vehicleHash: currentVehicleIdentity()?.vehicleHash };
    receiveBatch = batch;
    const arm = () => {
      batch.timer = setReceiveTimer(() => {
        if (receiveBatch !== batch || ["stopping", "standby"].includes(batch.state)) return;
        expireReceiveBatch();
        if (!["stopping", "standby"].includes(batch.state)) arm();
      }, Math.max(1, Math.ceil(batch.deadline - elapsedNow())));
      batch.timer?.unref?.();
    };
    arm();
    if (sendControl) monitorChild.stdin.write(JSON.stringify({ action: "receive-start", receiveBatchId: batch.id,
      receiveMilliseconds: Math.max(1, Math.floor(batch.deadline - elapsedNow())) }) + "\n");
  }

  function ingestLine(doc, gen, child) {
    if (child._exited) return;
    // Final error/cleanup output also belongs to an explicit stop in progress,
    // after its generation was invalidated. It must not revive readings.
    if (doc?.simulation !== true && (doc?.ok === false || doc?.type === "error")) child._operationFailed = true;
    if (doc?.simulation !== true && doc?.type === "stopped") {
      child._stopReported = true;
      child._stopCleanupOk = child._stopCleanupOk !== false && doc.ok !== false
        && (doc.deviceId == null || doc.deviceId === child._deviceId)
        && Array.isArray(doc.restoration?.errors) && doc.restoration.errors.length === 0;
    }
    if (stopped || gen !== ingestGen) return;
    // Cleanup reports still count, but a failed worker cannot publish more
    // readings or frames while the native adapter is being released.
    if (child._reportedFailure && doc?.type !== "error" && doc?.ok !== false) return;
    expireReceiveBatch();
    if (selected.purpose === "internal" && receiveBatch && doc?.receiveBatchId === receiveBatch.id && doc?.simulation === false
        && doc.deviceId === selected.deviceId && doc.canNetwork === selected.canNetwork) {
      if (doc.receiveState === "standby" && ["time-limit", "user-stopped"].includes(doc.receiveReason)) {
        endReceiveBatch(doc.receiveReason); receiveBatch.state = "standby";
      } else if (doc.receiveState === "receiving" && receiveBatch.state === "starting") receiveBatch.state = "receiving";
    }
    if (doc?.type === "frames") {
      if (!receiveBatch || selected.purpose !== "internal" || doc.deviceId !== selected.deviceId || doc.canNetwork !== selected.canNetwork || doc.simulation !== false
          || doc.receiveBatchId !== receiveBatch?.id || ["stopping", "standby"].includes(receiveBatch?.state)) return;
      try {
        frameBatch.ingest(doc.frames);
        expireRecording();
        if (recorder) {
          try { recorder.append(doc.frames); }
          catch (error) { finishRecording("recording-write-failed"); recordingResult.error = String(error.code || error.message || error); }
        }
        armWatch(livenessMs, "timeout");
        child._lastAcceptedAt = nowFn();
      } catch (error) {
        invalidateVehicleIdentity();
        lastFatal = String(error.message || error); wantConnected = false; connected = false;
        finishRecording("recording-or-stream-failed");
        try { terminateMonitor(child); } catch { /* keep ownership */ }
      }
      return;
    }
    let acc = acceptMonitorLine(doc, { deviceId: selected.deviceId, now: nowFn(), freshMs });
    if (acc.ignore) return;
    if (acc.reject) {
      if (child._lastReject !== acc.reject) monitorEvent("reading-rejected", { generation: gen, reason: acc.reject,
        sampleAt: typeof doc.at === "string" ? doc.at.slice(0, 64) : typeof doc.at === "number" && Number.isFinite(doc.at) ? doc.at : null });
      child._lastReject = acc.reject;
      return;
    }
    if (!acc.fatal && doc.type === "handshake" && doc.adapterInfo != null) {
      const info = vnciAdapterInfo(doc.adapterInfo, selected.deviceId, acc.at);
      if (!info) acc = { fatal: true, error: "vnci-management-metadata-invalid" };
      else child._adapterInfo = info;
    }
    if (acc.fatal) {
      if (selected.purpose !== "internal" || !receiveBatch || receiveBatch.state === "standby" || !isTransportFault(acc.error)) invalidateVehicleIdentity();
      const firstFailure = !child._reportedFailure;
      child._reportedFailure = true;
      monitorEvent("reported-error", { generation: gen, reason: acc.error.slice(0, 160) });
      lastFatal = acc.error;
      connected = false;
      clearReading();
      if (!isTransportFault(acc.error)) {
        wantConnected = false;
        linkState = "idle";
      }
      // Every worker reports operation failure before adapter cleanup. Give
      // serial and native adapters the same bounded release window.
      linkState = "disconnecting";
      if (firstFailure) armWatch(gracefulMs, acc.error);
      return;
    }
    child._lastReject = null;
    applyReading(acc.volts, acc.source, acc.at);
    child._lastAcceptedAt = nowFn();
    connected = true;
    linkState = "connected";
    retryFails = 0;
    lastFatal = null;
    armWatch(livenessMs, "timeout");
  }

  function bindMonitorChild(child, gen, token, id) {
    monitorChild = child;
    monitorToken = token;
    children.add(child);
    child._monitorGeneration = gen;
    child._deviceId = id;
    child._nativeAdapter = /^(vnci|pt3g):/.test(id);
    monitorStarts++;
    monitorEvent("started", { generation: gen, pid: child.pid ?? null });
    lastFatal = null;
    let buf = "";
    let outputFailed = false, stderrBytes = 0;
    const decoder = new StringDecoder("utf8");
    const overflow = () => {
      buf = ""; outputFailed = true;
      lastFatal = "output_cap"; connected = false; clearReading();
      monitorEvent("output-limit", { generation: gen });
      try { terminateMonitor(child); } catch { /* retain lock until close */ }
    };
    child.stdout?.on("data", (c) => {
      if (outputFailed) return;
      buf += decoder.write(c);
      const parts = buf.split("\n");
      buf = parts.pop() || "";
      for (const line of parts) {
        if (Buffer.byteLength(line, "utf8") > MONITOR_LINE_CAP) { overflow(); return; }
        if (!line.trim()) continue;
        try {
          ingestLine(JSON.parse(line), gen, child);
        } catch {
          /* reject malformed */
        }
      }
      if (Buffer.byteLength(buf, "utf8") > MONITOR_LINE_CAP) overflow();
    });
    // Always drain stderr: an unread pipe can block an otherwise healthy worker.
    child.stderr?.on("data", (c) => { stderrBytes += c.length; });
    child.on("error", (err) => {
      if (child._fallback || gen !== ingestGen) return;
      if (err && (err.code === "ENOENT" || err.code === "EINVAL")) return;
      lastFatal = "spawn_failed";
      connected = false;
      clearReading();
      try {
        terminateMonitor(child);
      } catch {
        /* */
      }
    });
    child.on("close", (code, signal) => {
      child._closeCode = code;
      child._closeSignal = signal ?? null;
      monitorEvent("closed", { generation: gen, pid: child.pid ?? null, code: code ?? null,
        signal: signal ?? null, reason: lastFatal, stopReported: child._stopReported === true,
        lastAcceptedAt: child._lastAcceptedAt ?? null, stderrBytes });
      child._exited = true;
      children.delete(child);
      if (child._fallback) return;
      if (monitorChild === child) {
        monitorChild = null;
        monitorToken = null;
      }
      clearWatch();
      if (gate.owner() === token) gate.release(token);
      if (!monitorReleased(child)) {
        invalidateVehicleIdentity();
        nativeReleaseFailure = "adapter_release_not_verified";
        lastFatal = nativeReleaseFailure;
        wantConnected = false;
        connected = false;
        clearReading();
        linkState = "close_failed";
        monitorEvent("native-release-unverified", { generation: gen, code: code ?? null });
        return;
      }
      // A verified process release also proves an explicit stop is complete,
      // even if the final standby heartbeat was lost. Never revive that batch.
      if (gen === ingestGen && selected.purpose === "internal" && receiveBatch?.state === "stopping") receiveBatch.state = "standby";
      // A failed operation may exit 1 after successfully releasing the head.
      // Preserve the failure and the diagnostic Retry/Terminate choice.
      if (child._reportedFailure && !wantConnected) linkState = selected.purpose === "diagnostic" ? "retry-required" : "idle";
      if (stopped || pausedForSession) return;
      if (gen !== ingestGen) return;
      if (selected.purpose === "internal") {
        frameBatch.interrupt(lastFatal || "port-io");
        if (recorder) {
          recordingGaps.push({ at: new Date().toISOString(), reason: lastFatal || "port-io" });
          if (recordingGaps.length > 128) { recordingGaps.shift(); omittedRecordingGaps++; }
        }
      }
      if (!wantConnected) finishRecording("monitor-ended");
      if (wantConnected) scheduleRetry(lastFatal || "port-io");
    });
    try {
      child.stdin.write(JSON.stringify({ action: "monitor", deviceId: id, adapterModel: selected.model, ...(selected.serialBaud == null ? {} : { serialBaud: selected.serialBaud }), purpose: selected.purpose, canNetwork: selected.canNetwork,
        ...(selected.purpose === "internal" ? { receiveBatchId: receiveBatch?.id || `idle-${randomUUID()}`,
          receiveMilliseconds: receiveBatch && !["stopping", "standby"].includes(receiveBatch.state) ? Math.max(0, Math.floor(receiveBatch.deadline - elapsedNow())) : 0 } : {}) }) + "\n", "utf8");
      expireReceiveBatch();
    } catch {
      lastFatal = "stdin_closed";
      try {
        terminateMonitor(child);
      } catch {
        /* */
      }
    }
    armWatch(handshakeMs, "timeout");
  }

  async function startMonitor() {
    if (stopped || nativeReleaseFailure || !wantConnected || pausedForSession || monitorChild) return;
    const id = selected.deviceId;
    if (!id) return;
    if (gate.owner() && !String(gate.owner()).startsWith("monitor")) return;
    const gen = ++ingestGen;
    const token = `monitor:${gen}`;
    if (!gate.tryAcquire(token)) return;
    linkState = "connecting";
    const env = { ...envIn, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" };
    delete env.PORSCHE981_SERIAL;
    delete env.PORSCHE981_SERIAL_PORT;
    const spawnFn = opts.monitorSpawnFn || opts.spawnFn || spawn;
    const injected = Boolean(opts.monitorSpawnFn || opts.spawnFn);
    const candidates = opts.pythonCandidates || (injected ? [{ exe: "stub", prefix: [] }] : resolvePythonCandidates(env));

    const tryOne = (idx) => {
      if (stopped || gen !== ingestGen) {
        if (gate.owner() === token) gate.release(token);
        return;
      }
      if (idx >= candidates.length) {
        if (gate.owner() === token) gate.release(token);
        lastFatal = "python_runtime_missing";
        scheduleRetry("python_runtime_missing");
        return;
      }
      const { exe, prefix } = candidates[idx];
      let child;
      try {
        child = spawnFn(exe, injected ? ["-m", "scripts.diagnostics.connection"] : [...prefix, "-m", "scripts.diagnostics.connection"], {
          cwd: opts.repoRoot,
          env,
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
          shell: false,
        });
      } catch {
        tryOne(idx + 1);
        return;
      }
      child.once("error", (err) => {
        if (!(err && (err.code === "ENOENT" || err.code === "EINVAL"))) return;
        if (idx + 1 >= candidates.length) return;
        child._fallback = true;
        if (monitorChild === child) {
          children.delete(child);
          monitorChild = null;
          monitorToken = null;
          clearWatch();
        }
        tryOne(idx + 1);
      });
      bindMonitorChild(child, gen, token, id);
    };
    tryOne(0);
  }

  async function beginConnect(model) {
    if (stopped) return fail("connection_closed");
    if (nativeReleaseFailure) return fail(nativeReleaseFailure, snapshot({ ok: false }));
    if (sessionBusy()) return fail("busy");
    if (["disconnecting", "close_failed"].includes(linkState) && (monitorChild || gate.owner())) return fail("port_release_pending", snapshot({ ok: false }));
    const id = selected.deviceId;
    if (!id) return fail("device_not_selected");
    if (!lastList.devices.some((d) => d.id === id && d.available)) return fail("device_port_unavailable", snapshot({ ok: false }));
    if (selected.purpose === "internal") {
      if (!selected.canNetwork) return fail("can_network_required", snapshot({ ok: false }));
      if (!hasInternalProfile(model || selected.model)) return fail("internal_profile_not_qualified", snapshot({ ok: false }));
    }
    const resolvedModel = model || selected.model;
    if (resolvedModel === "CANtieCAR" || selected.model === "CANtieCAR" || lastList.devices.some(d => d.id === id && d.brand === "CANtieCAR"))
      return fail("adapter-mode-not-qualified", snapshot({ ok: false }));
    if (id.startsWith("tcp:") && ["VNCI", "PT3G"].includes(resolvedModel)) return fail("adapter_model_mismatch", snapshot({ ok: false }));
    if (!MODELS.has(resolvedModel)) return fail("device_model_required");
    if (model && model !== selected.model && (monitorChild || wantConnected)) return fail("disconnect_before_configure", snapshot({ ok: false }));
    selected = { ...selected, deviceId: id, model: resolvedModel, serialBaud: resolvedModel === selected.model ? selected.serialBaud : null };
    persist();
    wantConnected = true;
    retryFails = 0;
    cancelRetry();
    if (!monitorChild) await startMonitor();
    return snapshot({ ok: true });
  }

  function reserveDispatch() {
    if (stopped || nativeReleaseFailure) return false;
    if (pendingMutations || dispatchReserved || gate.owner() === "session") return false;
    dispatchReserved = true;
    return true;
  }

  function releaseDispatch() {
    dispatchReserved = false;
  }

  async function suspendForSession() {
    if (stopped) return fail("connection_closed");
    if (nativeReleaseFailure) return fail(nativeReleaseFailure, snapshot({ ok: false }));
    pausedForSession = true;
    cancelRetry();
    connected = false;
    clearReading();
    linkState = "diagnostic";
    const stoppedMon = await stopMonitorProcess();
    if (!stoppedMon.ok) {
      pausedForSession = false;
      return fail(stoppedMon.error || "monitor_close_timeout", snapshot({ ok: false }));
    }
    return { ok: true, ...FLAGS };
  }

  async function resumeAfterSession({ nativeReleaseVerified } = {}) {
    // Process exit alone cannot prove that a native DLL disconnected and
    // destructed its adapter. Reuse the monitor's sticky release failure.
    if (nativeReleaseVerified === false) {
      invalidateVehicleIdentity();
      nativeReleaseFailure = "adapter_release_not_verified";
      wantConnected = false;
      connected = false;
      clearReading();
      cancelRetry();
      lastFatal = nativeReleaseFailure;
      linkState = "close_failed";
    }
    pausedForSession = false;
    releaseDispatch();
    if (nativeReleaseFailure) return fail(nativeReleaseFailure, snapshot({ ok: false }));
    if (stopped || !wantConnected) {
      if (!wantConnected) linkState = "idle";
      return;
    }
    await startMonitor();
  }

  function finishRecording(reason) {
    if (!recorder) return;
    if (recordingTimer !== null) { clearT(recordingTimer); recordingTimer = null; }
    const current = recorder;
    recorder = null;
    recordingResult = { active: false, file: current.file, frameCount: current.count, startedAt: current.startedAt,
      endedAt: new Date(nowFn()).toISOString(), reason };
    try { current.finish(reason, { events: recordingGaps, omitted: omittedRecordingGaps }); }
    catch (error) { recordingResult.error = String(error.message || error); }
  }

  function expireRecording() {
    if (recorder && elapsedNow() >= recordingDeadline) finishRecording("time-limit");
  }

  async function dataAction(action, owner) {
    expireReceiveBatch();
    expireRecording();
    if (action === "record-stop") { finishRecording("user-stopped"); return snapshot(); }
    if (selected.purpose !== "internal") return fail("physical_frames_unavailable", snapshot({ ok: false }));
    if (action === "receive-stop") { endReceiveBatch("user-stopped"); return snapshot(); }
    if (action === "new-batch") {
      if (receiveBatch && receiveBatch.state !== "standby") return fail("internal_receive_busy", snapshot({ ok: false }));
      if (!connected || !monitorChild) return fail("not_connected", snapshot({ ok: false }));
      try { startReceiveBatch(true); } catch (error) {
        return fail(["internal_vehicle_identity_required", "internal_vehicle_source_unqualified"].includes(error.message)
          ? error.message : "stdin_closed", snapshot({ ok: false }));
      }
      return snapshot();
    }
    if (action === "save-result") {
      if (receiveBatch && receiveBatch.state !== "standby") return fail("internal_receive_busy", snapshot({ ok: false }));
      if (!frameBatch.view().retainedFrames) return fail("no_received_frames");
      if (!opts.saveResult) return fail("save_dialog_unavailable");
      try {
        const recording = frameBatch.view().verifiedSignalCount
          ? frameBatch.exportParameters(selected.canNetwork) : { ...frameBatch.export({ stream: true }), deviceId: selected.deviceId, canNetwork: selected.canNetwork };
        const saved = await opts.saveResult(recording, owner);
        return snapshot({ saved });
      } catch (error) { return snapshot({ saved: { ok: false, saved: false, error: error.code || error.message || "parameter_recording_save_failed" } }); }
    }
    if (!connected || !monitorChild) return fail("not_connected", snapshot({ ok: false }));
    if (recorder) return fail("already_recording", snapshot({ ok: false }));
    if (!receiveBatch || receiveBatch.state !== "receiving") return fail("internal_receive_not_active", snapshot({ ok: false }));
    if (!opts.chooseRecordingFile) return fail("save_dialog_unavailable");
    const filePath = await opts.chooseRecordingFile();
    if (!filePath) return snapshot({ cancelled: true });
    expireReceiveBatch();
    if (!receiveBatch || receiveBatch.state !== "receiving") return fail("internal_receive_not_active", snapshot({ ok: false }));
    if (!connected || !monitorChild || selected.purpose !== "internal") return fail("not_connected", snapshot({ ok: false }));
    try {
      recorder = (opts.createRecordingWriter || createCanPcapWriter)(filePath, selected.canNetwork);
      recordingResult = null; recordingGaps = []; omittedRecordingGaps = 0;
      recordingDeadline = elapsedNow() + RECORDING_DURATION_MS;
      const current = recorder;
      recordingTimer = setT(() => { if (recorder === current) finishRecording("time-limit"); }, RECORDING_DURATION_MS);
      recordingTimer?.unref?.();
    }
    catch (error) { return fail(`recording_open_failed:${error.code || error.message}`, snapshot({ ok: false })); }
    return snapshot();
  }

  async function userStop(clearSelection) {
    invalidateVehicleIdentity();
    if (receiveBatch) { clearReceiveTimer(receiveBatch.timer); receiveBatch.state = "standby"; if (frameBatch.view().stopReason !== "time-limit") frameBatch.stop("user-disconnected"); }
    wantConnected = false;
    finishRecording("user-disconnected");
    cancelRetry();
    connected = false;
    clearReading();
    linkState = "disconnecting";
    if (sessionBusy()) {
      if (!stopSession) return fail("busy", snapshot({ ok: false }));
      const ended = await stopSession();
      if (!ended.ok) {
        linkState = "close_failed";
        lastFatal = ended.error;
        return fail(ended.error, snapshot({ ok: false }));
      }
    }
    const result = await stopMonitorProcess();
    if (!result.ok) {
      linkState = "close_failed";
      lastFatal = result.error;
      return fail(result.error, snapshot({ ok: false }));
    }
    linkState = "idle";
    lastFatal = null;
    if (clearSelection) {
      selected = { ...selected, deviceId: null, model: null, serialBaud: null };
      persist();
    }
    return snapshot();
  }

  async function doSelect(request) {
    if (nativeReleaseFailure) return fail(nativeReleaseFailure, snapshot({ ok: false }));
    if (!request.deviceId) return fail("malformed_device_id");
    const hit = lastList.devices.find((d) => d.id === request.deviceId);
    if (!hit) return fail("unknown_device");
    if (request.deviceId.startsWith("tcp:") && ["VNCI", "PT3G"].includes(request.model)) return fail("adapter_model_mismatch");
    if (request.model && MODELS.has(hit.brand) && request.model !== hit.brand) return fail("adapter_model_mismatch");
    const switchingHead = Boolean(selected.deviceId && request.deviceId !== selected.deviceId);
    if (!hit.available) {
      invalidateVehicleIdentity();
      cancelRetry();
      wantConnected = false;
      connected = false;
      clearReading();
      const result = await stopMonitorProcess();
      if (!result.ok) return fail(result.error, snapshot({ ok: false }));
      selected = { ...selected, deviceId: request.deviceId, model: modelForSelection(request, hit),
        serialBaud: request.deviceId === selected.deviceId && modelForSelection(request, hit) === selected.model ? selected.serialBaud : null };
      persist();
      return fail("device_port_unavailable", snapshot({ ok: false }));
    }
    if (request.deviceId !== selected.deviceId || modelForSelection(request, hit) !== selected.model) {
      const result = await userStop(false);
      if (!result.ok) return fail(result.error, snapshot({ ok: false }));
      frameBatch = makeFrameBatch(); receiveBatch = null;
      recordingResult = null;
    }
    selected = { ...selected, deviceId: request.deviceId, model: modelForSelection(request, hit),
        ...(switchingHead ? { purpose: "diagnostic", canNetwork: null } : {}),
        serialBaud: request.deviceId === selected.deviceId && modelForSelection(request, hit) === selected.model ? selected.serialBaud : null };
    persist();
    return snapshot();
  }

  async function handle(request, owner) {
    const bad = validateConnectionRequest(request);
    if (bad) return bad;
    if (stopped) return fail("connection_closed");
    if (request.action === "list") return enqueue(() => listDevices());
    if (request.action === "status") return snapshot();
    if (request.action === "configure-network") return enqueue(async () => {
      if (wantConnected || monitorChild || gate.owner()) return fail("disconnect_before_configure", snapshot({ ok: false }));
      invalidateVehicleIdentity();
      const id = request.host === null ? null : tcpEndpointId(request.host, request.port);
      if (selected.deviceId?.startsWith("tcp:")) selected = { ...selected, deviceId: null, model: null, serialBaud: null };
      selected = { ...selected, networkDeviceId: id };
      persist();
      return listDevices();
    });
    if (request.action === "configure-serial") return enqueue(async () => {
      if (wantConnected || monitorChild || gate.owner()) return fail("disconnect_before_configure", snapshot({ ok: false }));
      if (!supportsSerialBaud(selected.deviceId, selected.model)) return fail("serial_baud_transport_mismatch", snapshot({ ok: false }));
      invalidateVehicleIdentity();
      selected = { ...selected, serialBaud: request.serialBaud };
      persist();
      return snapshot();
    });
    if (request.action === "voltage") {
      if (!connected) return fail("not_connected", snapshot({ ok: false }));
      return snapshot();
    }
    if (request.action === "disconnect") return enqueue(() => userStop(false));
    if (sessionBusy()) return fail("busy");
    if (["record-start", "record-stop", "new-batch", "receive-stop", "save-result"].includes(request.action)) return enqueue(() => dataAction(request.action, owner), false, true);
    if (request.action === "configure") return enqueue(async () => {
      const next = { ...selected, ...(request.purpose ? { purpose: request.purpose } : {}),
        ...(request.canNetwork ? { canNetwork: request.canNetwork } : {}) };
      const changed = next.purpose !== selected.purpose || next.canNetwork !== selected.canNetwork;
      const reconnect = connected && changed;
      if ((wantConnected || monitorChild || gate.owner()) && !reconnect) return fail("disconnect_before_configure", snapshot({ ok: false }));
      const identity = reconnect ? currentVehicleIdentity() : null;
      if (reconnect) { const ended = await userStop(false); if (!ended.ok) return ended; }
      else invalidateVehicleIdentity();
      selected = next;
      if (identity && identity.head === headKey()) vehicleIdentity = Object.freeze({ ...identity, epoch: vehicleEpoch });
      frameBatch = makeFrameBatch(); receiveBatch = null;
      try {
        persist();
        if (!reconnect) return snapshot();
        const result = await beginConnect();
        if (!result.ok) invalidateVehicleIdentity();
        return result.ok ? result : snapshot({ ok: false, error: result.error });
      } catch {
        invalidateVehicleIdentity();
        return fail("connection_settings_save_failed", snapshot({ ok: false }));
      }
    });
    if (request.action === "select") return enqueue(() => doSelect(request));
    if (request.action === "clear") return enqueue(() => userStop(true));
    const id = selected.deviceId;
    if (!id) return fail("device_not_selected");
    if (request.deviceId && request.deviceId !== id) return fail("device_mismatch");
    if (request.action === "connect") return enqueue(() => {
      if (request.deviceId && request.deviceId !== selected.deviceId) return fail("device_mismatch");
      return beginConnect(request.model);
    });
    return fail("invalid_action");
  }

  async function shutdown() {
    invalidateVehicleIdentity();
    if (receiveBatch) { clearReceiveTimer(receiveBatch.timer); receiveBatch.state = "standby"; if (frameBatch.view().stopReason !== "time-limit") frameBatch.stop("application-closed"); }
    stopped = true;
    finishRecording("application-closed");
    wantConnected = false;
    cancelRetry();
    clearWatch();
    connected = false;
    clearReading();
    linkState = "idle";
    await stopMonitorProcess();
    ingestGen += 1;
  }

  return {
    handle,
    selectedId,
    voltageView,
    snapshot,
    noteLiveAtrv,
    shutdown,
    gate,
    reserveDispatch,
    releaseDispatch,
    suspendForSession,
    resumeAfterSession,
    beginVehicleIdentity,
    acceptVehicleIdentity,
    // Private main-process capability; never part of snapshot/renderer IPC.
    swsgCodingBinding() {
      const identity = currentVehicleIdentity();
      if (!connected || !identity || selected.purpose !== 'diagnostic'
        || !['OBDLink', 'OBDLink MX+'].includes(selected.model)
        || !selected.deviceId?.startsWith('bt:') && !selected.deviceId?.startsWith('usb:')) return null;
      return Object.freeze({ deviceId:selected.deviceId, adapterModel:selected.model,
        serialBaud:selected.serialBaud ?? null, generation:identity.generation,
        vehicleHash:identity.vehicleHash, epoch:identity.epoch });
    },
    matchesSwsgCodingBinding(binding) {
      const identity = currentVehicleIdentity();
      return !!identity && wantConnected && !stopped && !nativeReleaseFailure
        && selected.purpose === 'diagnostic' && selected.deviceId === binding.deviceId
        && selected.model === binding.adapterModel && (selected.serialBaud ?? null) === binding.serialBaud
        && identity.epoch === binding.epoch && identity.generation === binding.generation
        && identity.vehicleHash === binding.vehicleHash;
    },
    setSessionStop: (fn) => { stopSession = fn; },
    _state: () => ({ selected, connected, reading, wantConnected, linkState, pausedForSession, dispatchReserved, monitorToken }),
  };
}

export function attachSessionHandoff(conn, sessionMgr, hooks = {}) {
  conn.setSessionStop(() => sessionMgr.cancelActiveAndWait());
  const orig = sessionMgr.handle.bind(sessionMgr);
  sessionMgr.handle = async (request, ctx) => {
    if (request?.action !== "prepare" && request?.action !== "start") return orig(request, ctx);
    const invalid = validateSessionRequest(request);
    if (invalid) return invalid;
    if (request.action === "start" && (request.mode || "simulation") === "live") {
      const blocked = liveBlocked({ spawnFn: hooks.spawnFn, allowInjectedLive: hooks.allowInjectedLive }, hooks.env || process.env);
      if (blocked) return fail("live_not_enabled", { reason: blocked });
      if (conn.snapshot().purpose !== "diagnostic") return fail("diagnostic_purpose_required");
      if (!conn.selectedId()) return fail("device_not_selected");
      if (conn.selectedId().startsWith("pt3g:")) return fail("pt3g-vehicle-transport-not-qualified");
      if (conn.selectedId().startsWith("tcp:") && request.sessionTask === "clear") return fail("adapter-clear-not-qualified");
    }
    if (!conn.reserveDispatch()) return fail("busy");
    const engineRequestedAt = sessionMgr.requestTime?.();
    try {
      const sus = await conn.suspendForSession();
      if (sus && sus.ok === false) {
        conn.releaseDispatch();
        return sus;
      }
      const out = await orig(request, { ...ctx, engineRequestedAt });
      if (request.action === "prepare") await conn.resumeAfterSession();
      else if (!out?.ok && !out?.jobId) await conn.resumeAfterSession();
      return out;
    } catch (err) {
      await conn.resumeAfterSession();
      throw err;
    }
  };
  return sessionMgr;
}
