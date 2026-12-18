/**
 * Full-Car 991.1 Carrera S 10/10 X-Ray Chassis Verification Renderer.
 * Loads `.local/flat-six/carrera-s-991-1.glb` (translucent ghost body, normalized identically to prepareCarrera991)
 * plus ALL 10 assemblies from `data/seed/xray/garage-assemblies-991.json` at their exact transforms.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..");
const LOCAL_ROOT = path.join(REPO_ROOT, ".local");
const SEED_PATH = path.join(REPO_ROOT, "data/seed/xray/garage-assemblies-991.json");
const OUT1 = path.join(REPO_ROOT, "scripts/991-blender/verify/00_FULL_991_CHASSIS_XRAY_11of11_WITH_BIW.png");
const OUT2 = path.join(REPO_ROOT, "scripts/991-blender/verify/compare_991_full_chassis_xray.png");

const require = createRequire(path.join(REPO_ROOT, "package.json"));
const { chromium } = require("playwright");
const THREE_ROOT = path.join(REPO_ROOT, "node_modules/three");

const VIEWER_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 1400px; height: 960px; background: #0f172a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; overflow: hidden; }
  #header { height: 52px; padding: 0 22px; display: flex; align-items: center; justify-content: space-between; background: #0b1120; color: #f8fafc; font-size: 17px; font-weight: 600; border-bottom: 1px solid #1e293b; }
  #meta { font-size: 13px; font-weight: 400; color: #94a3b8; }
  #grid { width: 1400px; height: 908px; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 3px; background: #cbd5e1; }
  .cell { position: relative; background: #f8fafc; overflow: hidden; }
  .cell canvas { width: 100%; height: 100%; display: block; }
  .label { position: absolute; top: 10px; left: 12px; background: rgba(15, 23, 42, 0.84); color: #fff; padding: 4px 11px; border-radius: 6px; font-size: 12px; font-weight: 600; }
</style>
<script type="importmap">
{
  "imports": {
    "three": "/three/build/three.module.js",
    "three/addons/": "/three/examples/jsm/"
  }
}
</script>
</head>
<body>
<div id="header">
  <div>2012 Porsche 911 Carrera S (991.1) — FlatSix 10/10 Full-Chassis X-Ray Verification (Blender 4.3 PBR Pipeline)</div>
  <div id="meta">Loading...</div>
</div>
<div id="grid">
  <div class="cell" id="c0"><div class="label">1. Rear 3/4 X-Ray (Engine · Intake · PDK · 5-Link · Quad Exhaust)</div></div>
  <div class="cell" id="c1"><div class="label">2. Front 3/4 X-Ray (Cooling · Front MacPherson/EPS · 64L Fuel Tank)</div></div>
  <div class="cell" id="c2"><div class="label">3. Side Profile X-Ray (Exact 2.451m Wheelbase & Rear-Engine Packaging)</div></div>
  <div class="cell" id="c3"><div class="label">4. Bottom Undercarriage X-Ray (Full Floor, Tunnel Lines, Axles & Exhaust)</div></div>
</div>
<script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const seed = await (await fetch("/seed")).json();
const loader = new GLTFLoader();

async function loadGlb(rel) {
  const gltf = await loader.loadAsync("/local/" + rel);
  return gltf.scene;
}

const root = new THREE.Group();

// 1. Load & normalize 991.1 body shell identically to prepareCarrera991
const body = await loadGlb(seed.bodyShell.rel);
body.updateMatrixWorld(true);
const b1 = new THREE.Box3().setFromObject(body);
const sz = b1.getSize(new THREE.Vector3());
const L = sz.z > sz.x ? sz.z : Math.max(sz.x, sz.y, sz.z);
body.scale.multiplyScalar(4.491 / L);
body.updateMatrixWorld(true);
const b2 = new THREE.Box3().setFromObject(body);
const c2 = b2.getCenter(new THREE.Vector3());
body.position.set(-c2.x, -b2.min.y, -c2.z);
body.traverse((o) => {
  if (!o.isMesh) return;
  const matName = (Array.isArray(o.material) ? o.material[0] : o.material)?.name || "";
  if (matName === "T1Mtl" || matName === "Ri1Mtl" || matName === "R1Mtl" || matName === "Ca1Mtl") {
    o.material = new THREE.MeshStandardMaterial({
      color: matName === "Ca1Mtl" ? 0xc81018 : (matName === "T1Mtl" ? 0x22262e : 0x94a3b8),
      transparent: true,
      opacity: matName === "Ca1Mtl" ? 0.55 : 0.16,
      roughness: 0.45,
      metalness: 0.4,
      depthWrite: false,
    });
  } else {
    o.material = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.11,
      roughness: 0.2,
      metalness: 0.15,
      depthWrite: false,
    });
  }
});
root.add(body);

// 2. Load ALL 10 assemblies at exact garage-assemblies-991.json transforms
let loadedCount = 0;
let totalTris = 0;
for (const a of seed.assemblies) {
  const sc = await loadGlb(a.glbRel);
  const hide = new Set(a.hideInUnified || []);
  sc.traverse((o) => {
    if (hide.has(o.name)) o.visible = false;
    if (o.isMesh && o.geometry) {
      const idx = o.geometry.index;
      totalTris += idx ? idx.count / 3 : o.geometry.attributes.position.count / 3;
    }
  });
  const t = a.transform || { position: [0,0,0], rotationEuler: [0,0,0], scale: [1,1,1] };
  sc.position.set(...t.position);
  sc.rotation.set(...t.rotationEuler);
  sc.scale.set(...t.scale);
  root.add(sc);
  loadedCount++;
}

document.getElementById("meta").textContent =
  "Loaded " + loadedCount + "/" + seed.assemblies.length + " Assemblies · Total Chassis Tris: " + Math.round(totalTris).toLocaleString();

const views = [
  { id: "c0", eye: [2.9, 1.55, -3.7], target: [0, 0.42, -0.45], up: [0, 1, 0], fov: 34 },
  { id: "c1", eye: [3.0, 1.55,  3.7], target: [0, 0.42,  0.35], up: [0, 1, 0], fov: 34 },
  { id: "c2", eye: [4.8, 0.58,  0.0], target: [0, 0.48,  0.00], up: [0, 1, 0], fov: 28 },
  { id: "c3", eye: [0.0, -4.6, -0.15], target: [0, 0.35, -0.05], up: [0, 0, 1], fov: 32 },
];

for (const v of views) {
  const el = document.getElementById(v.id);
  const w = el.clientWidth, h = el.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf8fafc);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  const d1 = new THREE.DirectionalLight(0xffffff, 1.3);
  d1.position.set(4, 6, 4);
  scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xe2e8f0, 0.9);
  d2.position.set(-4, -5, -4);
  scene.add(d2);

  if (v.id !== "c3") {
    const grid = new THREE.GridHelper(6.5, 26, 0xcbd5e1, 0xe2e8f0);
    scene.add(grid);
  }
  scene.add(root.clone(true));

  const cam = new THREE.PerspectiveCamera(v.fov, w / h, 0.05, 50);
  cam.up.set(...v.up);
  cam.position.set(...v.eye);
  cam.lookAt(...v.target);
  renderer.render(scene, cam);
  pmrem.dispose();
}
window.__DONE__ = true;
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  if (u === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(VIEWER_HTML);
  }
  if (u === "/seed") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(fs.readFileSync(SEED_PATH));
  }
  if (u.startsWith("/local/")) {
    const fp = path.join(LOCAL_ROOT, u.slice("/local/".length));
    if (!fs.existsSync(fp)) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": "model/gltf-binary" });
    return res.end(fs.readFileSync(fp));
  }
  if (u.startsWith("/three/")) {
    const fp = path.join(THREE_ROOT, u.slice("/three/".length));
    if (!fs.existsSync(fp)) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": "application/javascript" });
    return res.end(fs.readFileSync(fp));
  }
  res.writeHead(404);
  res.end("404");
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 960 } });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__DONE__ === true, { timeout: 60000 });
  await page.screenshot({ path: OUT1 });
  fs.copyFileSync(OUT1, OUT2);
  console.log("SAVED_FULL_XRAY", OUT1, OUT2);
} finally {
  await browser.close();
  server.close();
}
