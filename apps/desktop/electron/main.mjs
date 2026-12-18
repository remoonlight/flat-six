import { app, BrowserWindow, ipcMain, shell, dialog } from "electron";
import { createObdController } from "./obd-controller.mjs";

import { spawn } from "node:child_process";

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { createBridgeController } from "./bridge-lifecycle.mjs";
import {
  listCmsAssets,
  loadMeshMap,
  readCmsGlb,
  removeMeshLink,
  upsertMeshLink,
} from "./cms-assets.mjs";
import {
  bridgeForAssembly,
  listGarageXrayLayers,
  listXrayAssemblies,
  listXrayLayers,
  loadXrayMeshState,
  loadXrayTransforms,
  setXrayLayerVisible,
  setXrayMeshEntry,
  setXrayTransform,
} from "./xray-assets.mjs";
import {
  listGarageModelCatalog,
  loadModelOemLinks,
  removeModelOemLink,
  upsertModelOemLink,
} from "./model-oem-links.mjs";
import { createManufacturerStream } from "./manufacturer-stream.mjs";
import { createCodingWorkspace } from './coding-workspace.mjs';
import { createOfflineOperations, runWorkbench, runCodingDraft } from "./offline-diagnostics.mjs";
import { createDiagnosticPreparation, createFirmwareVersionSelection } from "./diagnostic-preparation.mjs";
import { createCodingCapture } from "./coding-capture.mjs";
import { runDefinitionBundle } from "./definition-bundle.mjs";
import { createDiagnosticCanRecorder } from "./diagnostic-can-recording.mjs";
import { saveRecordingFile } from "./recording-files.mjs";
import { createParameterRecordingService } from "./parameter-recording.mjs";
import { createAcquisitionReplay } from "./acquisition-replay.mjs";
import { installedRuntime } from "./installed-runtime.mjs";
import {
  SESSION_CHANNEL,
  createReadOnlySessionManager,
} from "./read-only-session.mjs";
import { CONNECTION_CHANNEL, attachSessionHandoff, createObdConnectionManager, createTransportGate } from "./obd-connection.mjs";
import { CAN_CAPTURE_CHANNEL, createCanCaptureManager } from "./can-capture.mjs";
import { readWorkshopFlashIndex, prepareWorkshopExport, createWorkshopExecution, createFirmwareExecution } from "./piwis-workshop.mjs";



const __dirname = path.dirname(fileURLToPath(import.meta.url));

const repoRoot = path.resolve(__dirname, "../../..");
if (process.env.PORSCHE981_USER_DATA) app.setPath("userData", process.env.PORSCHE981_USER_DATA);
const runtime = installedRuntime({ packaged: app.isPackaged, repoRoot, userData: app.getPath("userData") });
Object.assign(process.env, runtime.env);
const offlineOperations = createOfflineOperations({ repoRoot,
  variantsPath: process.env.PORSCHE981_VARIANTS || undefined });
const acquisitionReplay = createAcquisitionReplay({ dialog,
  windowFor: id => BrowserWindow.getAllWindows().find(w => w.webContents.id === id) });



function dbPath() {

  if (process.env.PORSCHE981_DB) return process.env.PORSCHE981_DB;

  if (app.isPackaged) {

    return path.join(app.getPath("userData"), "garage.db");

  }

  return path.join(repoRoot, ".local", "garage.db");

}



function broadcastBridgeStatus(status) {

  for (const win of BrowserWindow.getAllWindows()) {

    win.webContents.send("db-bridge:status", status);

  }

}



const transportGate = createTransportGate();
const parameterRecordings = createParameterRecordingService({ desktopPath: () => app.getPath("desktop"),
  openFile: (...args) => fs.promises.open(...args),
  revealFile: filePath => shell.showItemInFolder(filePath),
});
app.on("web-contents-created", (_event, contents) => {
  const owner = contents.id;
  contents.once("destroyed", () => parameterRecordings.clearOwner(owner));
});
const connMgr = createObdConnectionManager({ repoRoot, gate: transportGate,
  chooseRecordingFile: async () => {
    const result = await dialog.showSaveDialog({ title: "记录原始 CAN 报文", defaultPath: "can-recording.pcapng",
      filters: [{ name: "Wireshark 捕获", extensions: ["pcapng"] }] });
    return result.canceled ? null : result.filePath;
  },
  saveResult: (recording, owner) => parameterRecordings.save(recording, owner),
});
const canCaptureMgr = createCanCaptureManager({ repoRoot, conn: connMgr, gate: transportGate });
const diagnosticCanRecorder = createDiagnosticCanRecorder({
  isLiveReady: (layer) => { const status = connMgr.snapshot(); return status.purpose === "diagnostic"
    && (layer === "application" ? /^(?:bt:|usb:|tcp:|vnci:)/.test(connMgr.selectedId() || "") : ["vLinker", "OBDLink MX+", "ELM327", "OBDKey", "OBDLink"].includes(status.model))
    && (status.connected || status.linkState === "diagnostic"); },
  chooseFile: async (simulation, layer) => {
    const chosen = await dialog.showSaveDialog({ title: layer === "application" ? "记录实际收到的完整诊断应用响应" : "开始记录诊断头实际报告的接收 CAN 帧", defaultPath: `${simulation ? "simulated-" : ""}diagnostic-${layer}-rx-${Date.now()}.pcapng`, filters: [{ name: "PCAPNG", extensions: ["pcapng"] }] });
    return chosen.canceled ? null : chosen.filePath;
  },
});
const sessionMgr = attachSessionHandoff(
  connMgr,
  createReadOnlySessionManager({
    repoRoot,
    gate: transportGate,
    getLiveDeviceId: () => connMgr.selectedId(),
    getLiveAdapterModel: () => connMgr.snapshot().model,
    getLiveSerialBaud: () => connMgr.snapshot().serialBaud,
    saveEngineRecording: (recording, ownerId) => parameterRecordings.save(recording, ownerId),
    onCanFrame: (event) => diagnosticCanRecorder.onFrame(event),
    onDiagnosticPdu: (event) => diagnosticCanRecorder.onPdu(event),
    onSessionEnded: (job) => {
      void connMgr.resumeAfterSession({ nativeReleaseVerified: job.nativeReleaseVerified });
    },
  }),
);
const manufacturerStream = createManufacturerStream({ repoRoot, connection: connMgr, gate: transportGate,
  saveRecording: (recording, ownerId) => parameterRecordings.save(recording, ownerId),
  onCanFrame: (event) => diagnosticCanRecorder.onFrame(event),
  onDiagnosticPdu: (event) => diagnosticCanRecorder.onPdu(event),
});
let bundleBusy = false;
let codingWorkspace = null;
const workshopExecution = createWorkshopExecution({ connection: connMgr, gate: transportGate,
  isVehicleBusy: () => bundleBusy || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || !codingCapture.isIdle() || !firmwareExecution.isIdle() || !!obdCtrl.production.snapshot().op,
});
// No archive rule or imported manifest is a qualified flash job. Production
// stays empty until original applicability and fresh vehicle clients are bound.
const firmwareVersions = createFirmwareVersionSelection({
  isVehicleBusy: () => bundleBusy || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || !codingCapture.isIdle()
    || writeTaskBusy() || !!obdCtrl.production.snapshot().op,
  canExecute: plan => firmwareExecution.canBind(plan),
});
const firmwareExecution = createFirmwareExecution({ selection: firmwareVersions, connection: connMgr, gate: transportGate,
  isVehicleBusy: () => bundleBusy || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || !codingCapture.isIdle()
    || !workshopExecution.isIdle() || !!obdCtrl.production.snapshot().op,
});
const writeTaskBusy = () => !workshopExecution.isIdle() || !firmwareExecution.isIdle() || codingWorkspace?.isIdle() === false;
const codingCapture = createCodingCapture({ repoRoot,
  isVehicleBusy: () => bundleBusy || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || writeTaskBusy()
    || connMgr.snapshot().linkState !== "idle" || !!transportGate.owner() || !!diagnosticCanRecorder.snapshot().recording?.active,
  chooseOpen: async owner => {
    const window = BrowserWindow.getAllWindows().find(win => win.webContents.id === owner);
    if (!window) return null;
    const result = await dialog.showOpenDialog(window, { title: "选择断车后的完整应用响应捕获", properties: ["openFile"], filters: [{ name: "PCAPNG", extensions: ["pcapng"] }] });
    return result.canceled ? null : result.filePaths[0];
  },
  chooseSave: async owner => {
    const window = BrowserWindow.getAllWindows().find(win => win.webContents.id === owner);
    if (!window) return null;
    const result = await dialog.showSaveDialog(window, { title: "保存完整响应核对结果", defaultPath: `capture-review-${Date.now()}.zip`, filters: [{ name: "完整核对 ZIP", extensions: ["zip"] }] });
    return result.canceled ? null : result.filePath;
  },
});
connMgr.setSessionStop(async () => {
  const results = await Promise.all([sessionMgr.cancelActiveAndWait(), manufacturerStream.cancelActiveAndWait()]);
  return results.find((result) => !result.ok) || { ok: true };
});

const bridgeCtrl = createBridgeController({

  maxRetries: 5,

  baseDelayMs: 400,

  maxDelayMs: 8000,

  onStatus: broadcastBridgeStatus,

  spawnBridge: () =>
    spawn(process.env.PORSCHE981_NODE || "node", [
      path.join(__dirname, "db-bridge.mjs"),
    ], {
      env: { ...process.env, PORSCHE981_DB: dbPath() },
      stdio: ["pipe", "pipe", "ignore"],
      cwd: repoRoot,
      // ponytail: Windows otherwise pops a blank node.exe console for the bridge
      windowsHide: true,
    }),
});



function call(method, params) {

  return bridgeCtrl.call(method, params);

}

const obdCtrl = createObdController({
  dbCall: call,
  publish: (state) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send("obd:state", state);
    }
  },
  publishLive: (state) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send("obd:live", state);
    }
  },
  openBluetooth: () => shell.openExternal("ms-settings:bluetooth"),
});



async function runVisualSmoke(win, outPng) {
  const info = await win.webContents.executeJavaScript(`
    (async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const locBtn = document.querySelector('nav button[data-tab="locator"]');
      if (!locBtn) throw new Error("nav_locator_missing");
      locBtn.click();
      await sleep(200);
      if (!locBtn.classList.contains("active")) {
        throw new Error("nav_locator_not_active");
      }
      for (let i = 0; i < 50; i++) {
        if (document.querySelector(".locator-dual")) break;
        await sleep(200);
      }
      if (!document.querySelector(".locator-dual")) {
        throw new Error("locator_page_missing");
      }
      // Ensure X-ray mode (first select in pane head is view mode)
      const modeSel = document.querySelector(".locator-pane-head select");
      if (modeSel) {
        const xrayOpt = [...modeSel.options].find((o) => o.value === "xray");
        if (xrayOpt && !xrayOpt.disabled) {
          modeSel.value = "xray";
          modeSel.dispatchEvent(new Event("change", { bubbles: true }));
          await sleep(400);
        }
      }
      for (let i = 0; i < 50; i++) {
        if (document.querySelector(".locator-glb canvas")) break;
        if (document.querySelector(".locator-glb.missing")) {
          throw new Error("locator_glb_missing_banner");
        }
        await sleep(200);
      }
      const canvas = document.querySelector(".locator-glb canvas");
      if (!canvas) throw new Error("locator_canvas_missing");
      const w = canvas.width || 0;
      const h = canvas.height || 0;
      if (w < 64 || h < 64) throw new Error("locator_canvas_too_small:" + w + "x" + h);
      const gizmo = document.querySelector(".locator-gizmo-bar select");
      if (!gizmo) throw new Error("locator_gizmo_select_missing");
      const hasEngine = [...gizmo.options].some((o) => o.value === "engine");
      if (!hasEngine) throw new Error("locator_engine_option_missing");
      gizmo.value = "engine";
      gizmo.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(400);
      const sliders = document.querySelector(".locator-sliders");
      if (!sliders) throw new Error("locator_sliders_missing");
      sliders.scrollIntoView({ block: "center" });
      await sleep(200);
      const ranges = sliders.querySelectorAll('input[type="range"]');
      if (ranges.length < 6) throw new Error("locator_sliders_count:" + ranges.length);
      const r0 = ranges[0].getBoundingClientRect();
      if (r0.width < 80 || r0.height < 8) {
        throw new Error("locator_slider_not_visible:" + r0.width + "x" + r0.height);
      }
      // Nudge X slider to prove gizmo reacts without throw
      const xRange = ranges[0];
      xRange.value = String(Number(xRange.value) + Number(xRange.step || 0.01));
      xRange.dispatchEvent(new Event("input", { bubbles: true }));
      xRange.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(500);
      return {
        w,
        h,
        sliders: ranges.length,
        sliderBox: { w: r0.width, h: r0.height },
        tab: locBtn.className,
        hasDual: !!document.querySelector(".locator-dual"),
        dock: !!document.querySelector(".locator-gizmo-dock"),
      };
    })()
  `);
  console.log("VISUAL_SMOKE_DOM", JSON.stringify(info));
  fs.mkdirSync(path.dirname(outPng), { recursive: true });
  const img = await win.webContents.capturePage();
  fs.writeFileSync(outPng, img.toPNG());
  if (img.getSize().width < 400) throw new Error("capture_too_small");
  console.log("VISUAL_SMOKE_OK", outPng);
  app.exit(0);
}

function loadAppUrl(win, hash = "") {
  const suffix = hash ? (hash.startsWith("#") ? hash : `#${hash}`) : "";
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(`${devUrl.replace(/\/$/, "")}/${suffix}`);
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"), {
      hash: suffix.replace(/^#/, ""),
    });
  }
}

let xrayTuneWin = null;
const codingDraftWindows = new Set();
const codingExitReviews = new Map();
let quitReviewPending = false;

function reviewCodingExit(win) {
  if (codingExitReviews.has(win.id)) return codingExitReviews.get(win.id);
  if (!codingDraftWindows.has(win.id)) return Promise.resolve(true);
  const review = dialog.showMessageBox(win, {
    type: "question",
    title: "退出项目",
    message: "尚有未写入的设码调整",
    detail: "选择继续修改，或丢弃这些调整并退出。已保存的原码备份保留。",
    buttons: ["继续修改", "丢弃调整并退出"],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  }).then(({ response }) => {
    if (response !== 1) return false;
    codingDraftWindows.delete(win.id);
    return true;
  }).catch(() => false).finally(() => codingExitReviews.delete(win.id));
  codingExitReviews.set(win.id, review);
  return review;
}

let workshopExitNotice = null;
function explainWorkshopExit(win) {
  if (workshopExitNotice) return workshopExitNotice;
  const options = { type: "info", title: "退出项目", message: "车辆作业尚未结束",
    detail: codingWorkspace?.isIdle() === false
      ? "正在读取或保存原车设码，请等待本次操作结束后再退出项目。"
      : "请先在当前流程中点击取消执行，等待流程结束后，再手动退出项目。", buttons: ["知道了"], noLink: true };
  workshopExitNotice = (win && !win.isDestroyed() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options))
    .catch(() => {}).finally(() => { workshopExitNotice = null; });
  return workshopExitNotice;
}

function openXrayTuneWindow(arg) {
  let hash = "xray-tune";
  let title = "X-ray 姿态微调";
  if (arg && typeof arg === "object") {
    const scene = String(arg.scene || "").trim();
    const asset = String(arg.asset || arg.assetId || "").trim();
    if (scene === "garage") {
      hash = "xray-tune?scene=garage";
      title = "车库透视 · 姿态微调";
    } else if (asset) {
      hash = `xray-tune?asset=${encodeURIComponent(asset)}`;
      title = `模型姿态微调 · ${asset}`;
    }
  } else {
    const id = arg ? String(arg).trim() : "";
    if (id) {
      hash = `xray-tune?asset=${encodeURIComponent(id)}`;
      title = `模型姿态微调 · ${id}`;
    }
  }

  if (xrayTuneWin && !xrayTuneWin.isDestroyed()) {
    xrayTuneWin.setTitle(title);
    loadAppUrl(xrayTuneWin, hash);
    xrayTuneWin.focus();
    return { ok: true };
  }

  const win = new BrowserWindow({
    width: 1100,
    height: 860,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
    title,
  });

  xrayTuneWin = win;
  win.on("closed", () => {
    if (xrayTuneWin === win) xrayTuneWin = null;
  });

  win.webContents.on("did-finish-load", () => {
    win.webContents.send("db-bridge:status", bridgeCtrl.getStatus());
  });

  loadAppUrl(win, hash);
  return { ok: true };
}

function createWindow() {

  const smokeOut = process.env.PORSCHE981_VISUAL_SMOKE || "";
  const win = new BrowserWindow({
    show: process.env.PORSCHE981_OBD_SMOKE !== "1",

    width: 1280,

    height: 840,

    show: process.env.PORSCHE981_HEADLESS !== "1",

    webPreferences: {

      ...(process.env.PORSCHE981_OBD_SMOKE === "1" ? { offscreen: true, backgroundThrottling: false } : {}),

      preload: path.join(__dirname, "preload.cjs"),

      contextIsolation: true,

      nodeIntegration: false,

    },

    title: "Porsche 981 Garage — 2014 Boxster S",

  });



  win.webContents.on("did-finish-load", () => {

    win.webContents.send("db-bridge:status", bridgeCtrl.getStatus());
    if (smokeOut) {
      win.show();
      // Wait for React + bridge + GLB
      setTimeout(() => {
        runVisualSmoke(win, smokeOut).catch((e) => {
          console.error("VISUAL_SMOKE_FAIL", e);
          app.exit(1);
        });
      }, 3500);
    }

  });



  loadAppUrl(win);
  // ponytail: DevTools opt-in — auto-detach spam on every `npm run dev`
  if (
    process.env.VITE_DEV_SERVER_URL &&
    !smokeOut &&
    process.env.PORSCHE981_DEVTOOLS === "1"
  ) {
    win.webContents.openDevTools({ mode: "detach" });
  }

}



function loadWiringIndex() {

  const p = path.join(repoRoot, "data", "seed", "wiring", "index.json");

  return JSON.parse(fs.readFileSync(p, "utf8"));

}



function resolveWiringPdfPath(p) {

  if (!p || typeof p !== "string") return null;

  return path.isAbsolute(p) ? p : path.join(repoRoot, p);

}



function registerIpc() {

  const methods = [

    "vehicle:get",

    "vehicle:setMileage",

    "vehicle:setAvgKmPerDay",

    "vehicle:setVin",

    "vehicle:setSettings",
    "vehicle:setProfile",

    "parts:catalog",
    "parts:list",

    "parts:updatePrices",

    "parts:updateNames",

    "parts:interval",

    "service:maintenance",

    "service:list",

    "service:add",

    "service:remove",

    "faults:list",

    "faultLogs:list",

    "faultLogs:add",

    "faultLogs:close",

    "dtc:search",

    "dtc:get",

    "obdSessions:list",

    "obdSessions:create",

    "obdDtcs:add",

    "obdDtcs:list",

    "obdDiag:op",

    "coding:menu",

    "coding:list",

    "coding:add",

    "locator:hotspots",

    "locator:map",

    "locator:systemsDraft",

    "fx:get",

  ];

  for (const m of methods) {

    ipcMain.handle(m, (_e, ...args) => {

      const params = args.length <= 1 ? args[0] : args;

      return call(m, params);

    });

  }



  ipcMain.handle("db-bridge:status", () => bridgeCtrl.getStatus());

  const obdHandlers = {
    "obd:getState": () => obdCtrl.getState(),
    "obd:startSimulation": (input) => obdCtrl.start(input),
    "obd:stop": () => obdCtrl.stop(),
    "obd:listRuns": () => obdCtrl.list(),
    "obd:replay": (id) => obdCtrl.replay(id),
    "obd:export": async (id) => {
      const recording = await obdCtrl.recording(id);
      const chosen = await dialog.showSaveDialog({ title: "导出模拟采集记录", defaultPath: `obd-simulation-${recording.run.sessionId}.json`, filters: [{ name: "OBD 记录", extensions: ["json"] }] });
      if (chosen.canceled || !chosen.filePath) return { saved: false };
      await fs.promises.writeFile(chosen.filePath, JSON.stringify(recording, null, 2), "utf8");
      return { saved: true };
    },
    "obd:live": () => obdCtrl.production.snapshot(),
    "obd:listAdapters": () => obdCtrl.production.listAdapters(),
    "obd:selectAdapter": (a) => !writeTaskBusy() ? obdCtrl.production.selectAdapter(a) : { ok: false, error: "busy" },
    "obd:connect": () => !writeTaskBusy() ? obdCtrl.production.connect() : { ok: false, error: "busy" },
    "obd:disconnect": () => !writeTaskBusy() ? obdCtrl.production.disconnect() : { ok: false, error: "busy" },
    "obd:pollStatus": () => !writeTaskBusy() ? obdCtrl.production.pollStatus() : { ok: false, error: "busy" },
    "obd:scanFaults": () => !writeTaskBusy() ? obdCtrl.production.scanFaults() : { ok: false, error: "busy" },
    "obd:clearDtcs": () => !writeTaskBusy() ? obdCtrl.production.clearDtcs() : { ok: false, error: "busy" },
    "obd:listEcus": () => !writeTaskBusy() ? obdCtrl.production.listEcus() : { ok: false, error: "busy" },
    "obd:listSavedVehicles": () => obdCtrl.production.listSavedVehicles(),
    "obd:getSavedVehicle": () => obdCtrl.production.getSavedVehicle(),
    "obd:setSavedVehicle": (vehicleKey) => obdCtrl.production.setSavedVehicle(vehicleKey),
    "obd:listSavedEcus": (vehicleKey) => obdCtrl.production.listSavedEcus(vehicleKey),
    "obd:listChanges": (vehicleKey) => obdCtrl.production.listChanges(vehicleKey),
    "obd:openBluetooth": () => !writeTaskBusy() ? obdCtrl.production.openBluetooth() : { ok: false, error: "busy" },
    "obd:readAnalysis": (selections) => !writeTaskBusy() ? obdCtrl.production.readAnalysis(selections) : { ok: false, error: "busy" },
  };
  for (const [channel, handler] of Object.entries(obdHandlers)) {
    ipcMain.handle(channel, (event, input) => {
      if (!BrowserWindow.fromWebContents(event.sender) || event.senderFrame !== event.sender.mainFrame) throw new Error("obd_invalid_sender");
      return handler(input);
    });
  }



  ipcMain.handle("wiring:index", () => loadWiringIndex());



  ipcMain.handle("wiring:openPdf", async (_e, payload) => {

    const idx = loadWiringIndex();

    const kind = payload?.kind;

    let target = null;

    if (kind === "main") target = idx.pdf;

    else if (kind === "ref") {

      target = (idx.doNotUse || []).find((f) => f.id === payload?.id) ?? null;

    }

    if (!target?.path) return { ok: false, error: "unknown_pdf" };

    const pdfPath = resolveWiringPdfPath(target.path);

    if (!pdfPath || !fs.existsSync(pdfPath)) {

      return { ok: false, error: `file_missing:${target.path}` };

    }

    const err = await shell.openPath(pdfPath);

    if (err) return { ok: false, error: err };

    return { ok: true };

  });

  ipcMain.handle("cms:listAssets", () => listCmsAssets());

  ipcMain.handle("cms:readGlb", (_e, rel) => readCmsGlb(rel));

  ipcMain.handle("cms:getMeshMap", () => loadMeshMap());

  ipcMain.handle("cms:upsertMeshLink", (_e, link) => upsertMeshLink(link));

  ipcMain.handle("cms:removeMeshLink", (_e, payload) =>
    removeMeshLink(payload?.zoneId, payload?.meshName),
  );

  ipcMain.handle("xray:list", () => listXrayAssemblies());
  ipcMain.handle("xray:layers", () => listXrayLayers());
  ipcMain.handle("xray:garageLayers", (_e, profileId) =>
    listGarageXrayLayers(profileId),
  );
  ipcMain.handle("xray:getTransforms", () => loadXrayTransforms());
  ipcMain.handle("xray:setTransform", (_e, payload) =>
    setXrayTransform(payload?.assemblyId, payload?.transform),
  );
  ipcMain.handle("xray:getMeshState", () => loadXrayMeshState());
  ipcMain.handle("xray:setMeshEntry", (_e, payload) =>
    setXrayMeshEntry(payload?.assemblyId, payload?.meshName, {
      visible: payload?.visible,
      transform: payload?.transform,
    }),
  );
  ipcMain.handle("xray:setLayerVisible", (_e, payload) =>
    setXrayLayerVisible(payload?.assemblyId, payload?.visible),
  );
  ipcMain.handle("xray:bridge", (_e, assemblyId) =>
    bridgeForAssembly(assemblyId),
  );
  ipcMain.handle("window:openXrayTune", (_e, assetId) =>
    openXrayTuneWindow(assetId),
  );
  ipcMain.handle("window:codingDraftDirty", (event, dirty) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (typeof dirty !== "boolean" || !win || win === xrayTuneWin) return { ok: false };
    if (dirty) codingDraftWindows.add(win.id);
    else codingDraftWindows.delete(win.id);
    return { ok: true };
  });
  ipcMain.handle("modelOem:get", () => loadModelOemLinks());
  ipcMain.handle("modelOem:upsert", (_e, link) => upsertModelOemLink(link));
  ipcMain.handle("modelOem:remove", (_e, payload) =>
    removeModelOemLink(
      payload?.kind,
      payload?.ref,
      payload?.sku,
      payload?.assemblyId,
    ),
  );
  ipcMain.handle("diagnostics:manufacturerStream", (e, request) => {
    if (writeTaskBusy() && ["start", "start-read", "identify", "identify-vehicle", "read-dtc"].includes(request?.action)) return { ok: false, error: "busy" };
    if (!codingCapture.isIdle() && ["start", "start-read", "identify", "identify-vehicle", "read-dtc"].includes(request?.action)) return { ok: false, error: "capture-busy" };
    if (bundleBusy && ["start", "start-read", "identify", "identify-vehicle", "read-dtc"].includes(request?.action)) return { ok: false, error: "definition-bundle-busy" };
    return manufacturerStream.handle(request, e.sender.id);
  });
  ipcMain.handle("diagnostics:offline", (e, request, operationId) =>
    offlineOperations.run(request, e.sender.id, operationId));
  ipcMain.handle("diagnostics:offlineCancel", (e, operationId) =>
    offlineOperations.cancel(e.sender.id, operationId));
  ipcMain.handle("diagnostics:saveRecording", (e, input) => saveRecordingFile(input, {
    dialog, openFile: fs.promises.open, window: BrowserWindow.fromWebContents(e.sender),
  }));
  ipcMain.handle("diagnostics:revealParameterRecording", (e, request) => parameterRecordings.reveal(request, e.sender.id));
  ipcMain.handle("diagnostics:acquisitionReplay", (e, request) => acquisitionReplay.handle(request, e.sender.id));
  ipcMain.handle("diagnostics:canRecording", (_e, request) => (!codingCapture.isIdle() || writeTaskBusy()) && request?.action === "start"
    ? { ok: false, error: "capture-busy" } : diagnosticCanRecorder.handle(request));
  ipcMain.handle("diagnostics:codingCapture", (e, request) => codingCapture.handle(request, e.sender.id));
  codingWorkspace = createCodingWorkspace({
    directory: path.join(app.isPackaged || process.env.PORSCHE981_USER_DATA ? app.getPath("userData") : path.join(repoRoot, ".local"), "diagnostics", "coding-backups"),
    desktopDirectory: () => app.getPath("desktop"),
    readClient: (ecuId, owner) => manufacturerStream.readCoding(ecuId, owner),
    draftClient: (input,signal) => runCodingDraft(input,{repoRoot,signal,variantsPath:process.env.PORSCHE981_VARIANTS||undefined}),
    isVehicleBusy: () => bundleBusy || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || !codingCapture.isIdle()
      || !workshopExecution.isIdle() || !firmwareExecution.isIdle() || !!obdCtrl.production.snapshot().op
      || !!diagnosticCanRecorder.snapshot().recording?.active,
  });
  ipcMain.handle("diagnostics:codingWorkspace", (e, request) => codingWorkspace.handle(request, e.sender.id));
  ipcMain.handle("diagnostics:measurementCapture", (e, request) => codingCapture.handle(request, e.sender.id, "measurement"));
  ipcMain.handle("diagnostics:dtcCapture", (e, request) => codingCapture.handle(request, e.sender.id, "dtc"));
  ipcMain.handle("diagnostics:identityCapture", (e, request) => codingCapture.handle(request, e.sender.id, "identity"));

  const preparation = createDiagnosticPreparation({
    directory: path.join(app.isPackaged || process.env.PORSCHE981_USER_DATA ? app.getPath("userData") : path.join(repoRoot, ".local"), "diagnostics", "coding-backups"),
    desktopDirectory: () => app.getPath("desktop"),
    connectionStatus: () => connMgr.snapshot(),
    previewField: (request) => runWorkbench(request, { repoRoot, variantsPath: process.env.PORSCHE981_VARIANTS || undefined }),
    inspectFirmware: (file) => runWorkbench({ action: "firmware-container" }, { repoRoot, firmwareFile: file, timeoutMs: 60000 }),
    chooseOpenFile: async (kind) => {
      const options = { title: kind === "backup" ? "导入并保存当前控制单元的完整码值备份" : kind === "manifest" ? "选择原厂固件匹配清单" : "选择原厂控制单元固件文件",
        properties: ["openFile"], ...(kind === "firmware" ? {} : { filters: [{ name: "JSON", extensions: ["json"] }] }) };
      const selected = await dialog.showOpenDialog(options);
      return selected.canceled ? null : selected.filePaths[0];
    },
    saveFile: (fileName, recording) => saveRecordingFile({ fileName, recording }, { dialog, openFile: fs.promises.open }),
  });
  ipcMain.handle("diagnostics:preparation", (_e, request) => preparation.handle(request));
  ipcMain.handle("diagnostics:firmwareVersions", (e, request) => firmwareVersions.handle(request, e.sender.id));
  ipcMain.handle("diagnostics:firmwareExecution", (e, request) => {
    if ((quitReviewPending || shutdownPending || quitReady) && request?.action === "start") return { ok: false, error: "firmware-app-closing" };
    return firmwareExecution.handle(request, e.sender.id);
  });
  ipcMain.handle("diagnostics:definitionBundle", async (_e, request) => {
    if (!request || Object.keys(request).length !== 1 || !["export", "import"].includes(request.action)) return { ok: false, error: "bundle-request-invalid" };
    if (bundleBusy || !codingCapture.isIdle() || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || connMgr.snapshot().linkState !== "idle" || transportGate.owner()) return { ok: false, error: "bundle-busy-disconnect-first" };
    bundleBusy = true;
    try {
      const result = request.action === "export" ? await dialog.showSaveDialog({ title: "导出诊断资料（含离线派生样本及来源信息）", defaultPath: "diagnostic-definitions.zip", filters: [{ name: "ZIP", extensions: ["zip"] }] })
        : await dialog.showOpenDialog({ title: "导入诊断资料：已有不同内容不会覆盖", properties: ["openFile"], filters: [{ name: "ZIP", extensions: ["zip"] }] });
      if (result.canceled) return { ok: true, canceled: true };
      const file = request.action === "export" ? result.filePath : result.filePaths[0];
      if (!file) return { ok: true, canceled: true };
      if (!codingCapture.isIdle() || !sessionMgr.isIdle() || !manufacturerStream.isIdle() || connMgr.snapshot().linkState !== "idle" || transportGate.owner()) return { ok: false, error: "bundle-busy-disconnect-first" };
      return await runDefinitionBundle({ action: request.action, file }, { repoRoot });
    } finally { bundleBusy = false; }
  });

  const workshopIndexPath = path.join(runtime.definitionsRoot, ".local", "diagnostics", "piwis-workshop", "flash-index.json");
  ipcMain.handle("workshop:execution", (e, request) => {
    if ((quitReviewPending || shutdownPending || quitReady) && ["start", "resume", "check-resume"].includes(request?.action))
      return { ok: false, error: "workshop-app-closing" };
    return workshopExecution.handle(request, e.sender.id);
  });
  ipcMain.handle("workshop:flashIndex", () => readWorkshopFlashIndex(workshopIndexPath));
  ipcMain.handle("workshop:exportPreview", async (_e, input) => {
    const preview = await prepareWorkshopExport(input, workshopIndexPath);
    const result = await dialog.showSaveDialog({
      title: "保存维护与编程准备清单",
      defaultPath: `workshop-${preview.generation}-${preview.functionId}.json`,
      filters: [{ name: "JSON 准备清单", extensions: ["json"] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    await fs.promises.writeFile(result.filePath, JSON.stringify(preview, null, 2) + "\n", "utf8");
    return { saved: true };
  });

  ipcMain.handle(SESSION_CHANNEL, async (e, request) => {
    if (writeTaskBusy() && ["start", "prepare"].includes(request?.action)) return { ok: false, error: "busy" };
    if (!codingCapture.isIdle() && ["start", "prepare"].includes(request?.action)) return { ok: false, error: "capture-busy" };
    if (bundleBusy && ["start", "prepare"].includes(request?.action)) return { ok: false, error: "definition-bundle-busy" };
    const out = await sessionMgr.handle(request, { ownerId: e.sender.id });
    if (request?.action === "overview" && out?.ok) {
      const v = connMgr.voltageView();
      return { ...out, ...v, taskState: !manufacturerStream.isIdle() || writeTaskBusy() ? "running" : out.taskState,
        voltageLabel: connMgr.snapshot().voltageLabel };
    }
    return out;
  });

  ipcMain.handle(CONNECTION_CHANNEL, async (e, request) => {
    if (writeTaskBusy() && request?.action !== "status") return { ok: false, error: "busy" };
    if (!codingCapture.isIdle() && request?.action === "connect") return { ok: false, error: "capture-busy" };
    if (bundleBusy && !["status", "list", "disconnect"].includes(request?.action)) return { ok: false, error: "definition-bundle-busy" };
    const out = await connMgr.handle(request, e.sender.id);
    if (out.ok && ["select", "configure", "configure-network", "configure-serial", "disconnect", "clear"].includes(request?.action)) diagnosticCanRecorder.stop("connection-settings-changed");
    return out;
  });
  ipcMain.handle(CAN_CAPTURE_CHANNEL, (e, request) => (!codingCapture.isIdle() || writeTaskBusy()) && request?.action === "start"
    ? { ok: false, error: "capture-busy" } : canCaptureMgr.handle(request, { ownerId: e.sender.id }));

  ipcMain.handle("modelOem:catalog", async () => {
    const scene = await listGarageXrayLayers();
    return listGarageModelCatalog({
      bodyRel: scene?.bodyShell?.rel ?? null,
      layers: (scene?.layers ?? []).filter((l) => l.present),
      flows: scene?.flows ?? [],
    });
  });

}



app.whenReady().then(() => {

  bridgeCtrl.start();

  registerIpc();

  createWindow();

  app.on("activate", () => {

    if (BrowserWindow.getAllWindows().length === 0) createWindow();

  });

});

app.on("browser-window-created", (_event, win) => {
  win.on("close", (event) => {
    if (!quitReady && (workshopExecution.isOwnedActive(win.webContents.id) || firmwareExecution.isOwnedActive(win.webContents.id)
      || writeTaskBusy() && BrowserWindow.getAllWindows().length === 1)) {
      event.preventDefault(); void explainWorkshopExit(win); return;
    }
    // Include auxiliary windows: the final window must survive until release.
    if (!quitReady && transportGate.owner() && BrowserWindow.getAllWindows().length === 1) {
      event.preventDefault();
      if (!quitReviewPending && !shutdownPending) app.quit();
      return;
    }
    if (!codingDraftWindows.has(win.id)) return;
    event.preventDefault();
    if (quitReviewPending) return;
    void reviewCodingExit(win).then((discard) => {
      if (discard && !quitReviewPending && !win.isDestroyed()) win.close();
    });
  });
  win.once("closed", () => codingDraftWindows.delete(win.id));
});

app.on("web-contents-created", (_e, contents) => {
  contents.once("destroyed", () => {
    firmwareVersions.clearOwned(contents.id);
    acquisitionReplay.clearOwned(contents.id);
    codingWorkspace?.cancelOwned(contents.id);
    manufacturerStream.cancelOwned(contents.id);
    offlineOperations.cancelOwned(contents.id);
    sessionMgr.cancelOwned(contents.id);
    canCaptureMgr.cancelOwned(contents.id);
    void codingCapture.cancelOwned(contents.id).catch(() => {});
  });
});

let shutdownPending = false, quitReady = false;
app.on("before-quit", (e) => {
  if (quitReady) return;
  e.preventDefault();
  if (writeTaskBusy()) { void explainWorkshopExit(BrowserWindow.getFocusedWindow()); return; }
  if (shutdownPending || quitReviewPending) return;
  quitReviewPending = true;
  void (async () => {
    try {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!await reviewCodingExit(win)) return;
      }
      shutdownPending = true;
      diagnosticCanRecorder.shutdown();
      await Promise.allSettled([manufacturerStream.shutdown(), sessionMgr.shutdown(), canCaptureMgr.shutdown(), connMgr.shutdown(), codingCapture.shutdown(), obdCtrl.shutdown()]);
      if (transportGate.owner() || !manufacturerStream.isIdle() || !sessionMgr.isIdle() || !codingCapture.isIdle()) {
        await dialog.showMessageBox({ type: "info", title: "退出项目",
          message: "正在等待诊断任务和诊断头释放",
          detail: "项目保持打开。结束后请再次退出。", buttons: ["知道了"], noLink: true,
        }).catch(() => {});
        return;
      }
      bridgeCtrl.stop();
      quitReady = true;
      app.quit();
    } finally { quitReviewPending = false; if (!quitReady) shutdownPending = false; }
  })();
});


app.on("window-all-closed", async () => {

  await obdCtrl.shutdown();

  bridgeCtrl.stop();

  if (process.platform !== "darwin") app.quit();

});
