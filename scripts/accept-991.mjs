/**
 * 991.1 backend, 3D asset contract, SKU cross-ref, and db-bridge persistence acceptance.
 * Run: npm run accept:991
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listGarageXrayLayers, loadXrayTransforms } from "../apps/desktop/electron/xray-assets.mjs";
import { parsePetkaPartsCsv } from "../packages/domain/dist/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function startBridge(dbPath) {
  const bridgeScript = path.join(root, "apps/desktop/electron/db-bridge.mjs");
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bridgeScript], {
      cwd: root,
      env: { ...process.env, PORSCHE981_DB: dbPath },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buf = "";
    let nextId = 1;
    const pending = new Map();
    let readySettled = false;

    const timer = setTimeout(() => {
      if (!readySettled) {
        readySettled = true;
        child.kill();
        reject(new Error("db-bridge ready timeout"));
      }
    }, 120_000);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      buf += String(chunk);
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (!readySettled && msg.id === 0 && msg.result?.ready) {
          readySettled = true;
          clearTimeout(timer);
          resolve({
            child,
            rpc: (method, params) =>
              new Promise((res, rej) => {
                const id = nextId++;
                const t = setTimeout(() => {
                  pending.delete(id);
                  rej(new Error(`rpc timeout: ${method}`));
                }, 30_000);
                pending.set(id, {
                  resolve: (v) => {
                    clearTimeout(t);
                    res(v);
                  },
                  reject: (e) => {
                    clearTimeout(t);
                    rej(e);
                  },
                });
                child.stdin.write(JSON.stringify({ id, method, params }) + "\n");
              }),
          });
          continue;
        }
        const waiter = pending.get(msg.id);
        if (waiter) {
          pending.delete(msg.id);
          if (msg.error) waiter.reject(new Error(String(msg.error)));
          else waiter.resolve(msg.result);
        }
      }
    });
    child.stderr.on("data", (c) => process.stderr.write(c));
    child.on("exit", (code) => {
      if (!readySettled) {
        readySettled = true;
        clearTimeout(timer);
        reject(new Error(`db-bridge exited before ready: ${code}`));
      }
      for (const [, waiter] of pending) {
        waiter.reject(new Error(`db-bridge exited unexpectedly: ${code}`));
      }
      pending.clear();
    });
  });
}

function stopBridge(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", () => resolve());
    child.stdin.end();
    setTimeout(() => {
      if (child.exitCode === null) child.kill();
    }, 3000);
  });
}

function check3dAssetsAndSeed() {
  const seedPath = path.join(root, "data/seed/xray/garage-assemblies-991.json");
  const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  assert.ok(Math.abs(seed.axle.frontZ - seed.axle.rearZ - 2.45) < 0.001, "991.1 wheelbase 2.45m");
  assert.equal(seed.bodyShell.rel, "flat-six/carrera-s-991-1.glb");
  assert.ok(Array.isArray(seed.assemblies));

  const glbPath = path.join(root, ".local/flat-six/carrera-s-991-1.glb");
  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.toString("ascii", 0, 4), "glTF", "991.1 GLB header");
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const matNames = new Set((gltf.materials || []).map((m) => m.name));
  for (const expected of [
    "11Mtl",
    "Ca1Mtl",
    "Ri1Mtl",
    "T1Mtl",
    "R1Mtl",
    "Window1Mtl",
    "Sw1Mtl",
    "Meshesbody0241Mtl",
    "Ln2Mtl",
    "Ln20Mtl",
    "M1Mtl",
    "Meshesbody0791Mtl",
  ]) {
    assert.ok(matNames.has(expected), `missing 991.1 GLB material ${expected}`);
  }

  const transforms = loadXrayTransforms();
  const s991 = listGarageXrayLayers("991.1-carrera-s");
  assert.equal(s991.bodyShell?.present, true);
  assert.equal(s991.bodyShell?.rel, "flat-six/carrera-s-991-1.glb");
  assert.equal(seed.assemblies.length, 11, "expected all 11 991.1 X-Ray assemblies (BIW + 10 chassis)");
  assert.equal(s991.layers.length, 11, "expected all 11 991.1 X-Ray layers present");
  assert.equal(s991.flows.length, 0);
  if (transforms.layers?.body && !transforms.layers["body-991"]) {
    assert.equal(s991.bodyShell.transform, null, "981 body transform must not leak to 991.1");
  }
  const actualIds = s991.layers.map((l) => l.id).sort();
  assert.deepEqual(actualIds, [
    "pm991-biw",
    "pm991-brakes",
    "pm991-cooling",
    "pm991-driveline",
    "pm991-engine",
    "pm991-evap",
    "pm991-exhaust",
    "pm991-fuel",
    "pm991-intake",
    "pm991-oil-cooling",
    "pm991-suspension",
  ]);
  for (const layer of s991.layers) {
    assert.equal(layer.present, true, `missing 991.1 layer glb: ${layer.glbRel}`);
    assert.ok(layer.bytes > 10_000, `suspiciously small 991.1 layer glb: ${layer.glbRel} (${layer.bytes}B)`);
    assert.ok(layer.transform, `missing default transform for ${layer.id}`);
    assert.equal(layer.transform.position.length, 3);
    assert.equal(layer.transform.rotationEuler.length, 3);
    assert.equal(layer.transform.scale.length, 3);
    assert.ok(layer.meshStateOf, `missing meshStateOf for ${layer.id}`);
  }
  assert.ok(Array.isArray(seed.missingAssemblies), "missingAssemblies list required");
  assert.equal(seed.missingAssemblies.length, 0, "expected 0 missing 991.1 assemblies after Blender pipeline completion");

  // Verify 100% sub-part OEM part number coverage across all 11 991.1 GLBs
  const subSeedPath = path.join(root, "data/seed/xray/parts-991-subparts.json");
  const subSeed = JSON.parse(fs.readFileSync(subSeedPath, "utf8"));
  assert.ok(Array.isArray(subSeed.subparts) && subSeed.subparts.length > 0, "parts-991-subparts.json subparts required");
  const subMap = new Map();
  for (const sp of subSeed.subparts) {
    assert.ok(sp.assemblyId && sp.meshName, `invalid subpart entry: ${JSON.stringify(sp)}`);
    assert.ok(sp.nameZh && sp.oemNumber && sp.petGroup && sp.applicability, `incomplete OEM metadata for ${sp.assemblyId}:${sp.meshName}`);
    const key = `${sp.assemblyId}:${sp.meshName}`;
    assert.ok(!subMap.has(key), `duplicate subpart OEM entry: ${key}`);
    subMap.set(key, sp);
  }
  let totalVisibleMeshes = 0;
  for (const asm of seed.assemblies) {
    const absGlb = path.join(root, ".local", asm.glbRel);
    const gBuf = fs.readFileSync(absGlb);
    const gLen = gBuf.readUInt32LE(12);
    const gJson = JSON.parse(gBuf.subarray(20, 20 + gLen).toString("utf8"));
    const hide = new Set(asm.hideInUnified || []);
    const meshNames = (gJson.nodes || [])
      .filter((n) => n.mesh != null)
      .map((n) => n.name || (gJson.meshes?.[n.mesh]?.name) || `mesh_${n.mesh}`)
      .filter((nm) => !hide.has(nm));
    assert.ok(meshNames.length > 0, `no visible meshes in ${asm.id}`);
    for (const nm of meshNames) {
      totalVisibleMeshes++;
      assert.ok(
        subMap.has(`${asm.id}:${nm}`),
        `missing OEM part number entry in parts-991-subparts.json for ${asm.id}:${nm}`,
      );
    }
  }
  assert.equal(subMap.size, totalVisibleMeshes, `expected exact ${totalVisibleMeshes} subpart OEM entries, got ${subMap.size}`);

  for (const s981 of [listGarageXrayLayers(), listGarageXrayLayers("981-boxster-s")]) {
    assert.equal(s981.bodyShell?.rel, "garage-models/boxster-primary.glb");
    assert.equal(s981.layers.length, 11);
  }
}

function checkSkuCrossReference() {
  const csvPath = path.join(root, "data/seed/parts/catalog/991.csv");
  const parsed = parsePetkaPartsCsv(fs.readFileSync(csvPath, "utf8"));
  assert.deepEqual(parsed.errors, [], "991.csv parse errors");
  const csvSkus = new Set(parsed.drafts.map((d) => d.sku));

  const garage991Src = fs.readFileSync(
    path.join(root, "apps/desktop/src/components/garage-991.ts"),
    "utf8",
  );
  const matches = [...garage991Src.matchAll(/["'](991-[a-z0-9-]+)["']/g)].map((m) => m[1]);
  assert.ok(matches.length > 0, "expected 991-* SKUs in garage-991.ts");
  for (const sku of new Set(matches)) {
    assert.ok(csvSkus.has(sku), `garage-991.ts SKU missing from 991.csv: ${sku}`);
  }
  const subSeed = JSON.parse(
    fs.readFileSync(path.join(root, "data/seed/xray/parts-991-subparts.json"), "utf8"),
  );
  for (const sp of subSeed.subparts) {
    for (const sku of sp.defaultSkus || []) {
      assert.ok(csvSkus.has(sku), `parts-991-subparts.json SKU missing from 991.csv: ${sku}`);
    }
  }
}

async function checkDbBridgePersistence() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "porsche991-accept-"));
  const dbPath = path.join(dir, "garage-991.db");
  try {
    let bridge = await startBridge(dbPath);
    try {
      const initial = await bridge.rpc("vehicle:get");
      assert.equal(initial.chassis, "981");
      assert.equal(initial.profile_id, "981-boxster-s");

      await bridge.rpc("vehicle:setProfile", { profile_id: "991.1-carrera-s" });
      await bridge.rpc("vehicle:setSettings", {
        paint_name: "Platinum Silver Metallic",
        paint_code: "LM7T",
        interior: "BR",
        top: "651",
      });

      const maint = await bridge.rpc("service:maintenance");
      assert.equal(maint.vehicle.chassis, "991.1");
      assert.equal(maint.parts.length, 17, `expected 17 interval-bearing 991 parts, got ${maint.parts.length}`);
      const names = maint.parts.map((p) => p.name_zh);
      assert.ok(names.includes("前备箱空调外置粗滤"));
      assert.ok(names.includes("胎压传感器(TPM 433MHz)"));
      assert.ok(!names.includes("前下摆臂(后向)"));

      await bridge.rpc("vehicle:setMileage", 50_000);
      const allParts = await bridge.rpc("parts:list");
      const airFilter = allParts.find((p) => p.sku === "991-air-filter");
      assert.ok(airFilter, "991-air-filter missing in parts:list");

      await bridge.rpc("service:add", {
        part_id: airFilter.id,
        title: "空气滤清器",
        replaced_at: "2026-06-01",
        odometer_km: 45_000,
      });

      const maintAfter = await bridge.rpc("service:maintenance");
      const airMaint = maintAfter.parts.find((p) => p.id === airFilter.id);
      assert.equal(airMaint?.interval.status, "ok");
      assert.equal(airMaint?.interval.remainingKm, 25_000);
    } finally {
      await stopBridge(bridge.child);
    }

    bridge = await startBridge(dbPath);
    try {
      const restored = await bridge.rpc("vehicle:get");
      assert.equal(restored.profile_id, "991.1-carrera-s");
      assert.equal(restored.year, 2012);
      assert.equal(restored.paint_name, "Platinum Silver Metallic");
      assert.equal(restored.interior, "BR");
      assert.equal(restored.top, "651");
      assert.equal(restored.current_km, 50_000);

      await bridge.rpc("vehicle:setProfile", { profile_id: "981-boxster-s" });
      const maint981 = await bridge.rpc("service:maintenance");
      assert.equal(maint981.vehicle.chassis, "981");
      assert.equal(maint981.vehicle.current_km, 50_000);
      assert.ok(!maint981.parts.some((p) => p.name_zh === "前备箱空调外置粗滤"));
    } finally {
      await stopBridge(bridge.child);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  check3dAssetsAndSeed();
  checkSkuCrossReference();
  await checkDbBridgePersistence();
  console.log("PASS accept:991 — 3D assets, SKU cross-refs, and db-bridge persistence verified");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
