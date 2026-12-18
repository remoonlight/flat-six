import { _electron as electron } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "porsche-991-ui-"));
const env = {
  ...process.env,
  PORSCHE981_DB: path.join(dir, "ui.db"),
  PORSCHE981_OBD_SMOKE: "1",
  PORSCHE981_HEADLESS: "1",
  PORSCHE981_SESSION_DENY_LIVE: "1",
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.VITE_DEV_SERVER_URL;

const launch = () =>
  electron.launch({
    args: [path.join(root, "apps/desktop")],
    env,
    timeout: 30_000,
  });

let app;
const errors = [];

function attachErrorListener(page) {
  page.on("pageerror", (e) => errors.push(e.message));
}

try {
  app = await launch();
  let page = await app.firstWindow();
  attachErrorListener(page);

  await page.locator('nav.side button[data-tab="settings"]').click();
  await page.locator('[data-page="vehicle-settings"]').waitFor();

  assert.equal(await page.locator('[data-profile-id="981-boxster-s"]').count(), 1);
  assert.equal(await page.locator('[data-profile-id="991.1-carrera-s"]').count(), 1);

  await page.locator('[data-profile-id="991.1-carrera-s"]').click();
  const summary = await page.getByTestId("vehicle-profile-summary").textContent();
  assert.ok(summary?.includes("MA1.03 3.8L"), `unexpected summary: ${summary}`);
  await page.getByRole("heading", { name: "车顶 / 天窗（Coupe）", exact: true }).waitFor();
  await page.getByRole("button", { name: /BR\/970 · Black\/Platinum Grey · 黑色\/铂金灰/ }).waitFor();

  await page.getByRole("button", { name: "应用该车型默认配置", exact: true }).click();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByText(/已保存/).waitFor();

  assert.equal(await page.getByTestId("brand-model-badge").textContent(), "991.1");

  await page.locator('nav.side button[data-tab="maintenance"]').click();
  const subtitle = await page.getByTestId("garage-vehicle-subtitle").textContent();
  assert.ok(subtitle?.includes("2012 Porsche 911 Carrera S（991.1）"), `unexpected subtitle: ${subtitle}`);
  await page.getByRole("cell", { name: "前备箱空调外置粗滤", exact: true }).waitFor();
  await page.getByRole("cell", { name: "胎压传感器(TPM 433MHz)", exact: true }).waitFor();

  await page.locator('nav.side button[data-tab="parts"]').click();
  await page.locator('[data-page="parts-browser"]').waitFor();
  const scene991 = await page.evaluate(() => window.porsche981.xrayGarageLayers("991.1-carrera-s"));
  assert.equal(scene991.bodyShell?.rel, "flat-six/carrera-s-991-1.glb");
  assert.equal(scene991.bodyShell?.present, true);
  assert.equal(scene991.layers?.length, 11, `expected 11 991.1 X-Ray layers, got ${scene991.layers?.length}`);

  await page.getByText("车身外观车漆（991.1 Coupe）").first().waitFor();
  await page.getByText("制动卡钳（铸铁前6/后4红卡钳）").first().waitFor();
  await page.getByRole("button", { name: /20英寸 Carrera S 轮毂/ }).first().click();
  await page.getByText(/991\.362\.161\.04/).first().waitFor();
  await page.getByText(/991\.362\.166\.04/).first().waitFor();

  await page.locator(".parts-browser-modes").getByRole("button", { name: "透视", exact: true }).click();
  assert.equal(
    await page.getByText(/Phase 3b 接入/).count(),
    0,
    "Phase 3a X-Ray placeholder should be replaced",
  );
  const coverage = await page.getByTestId("xray-991-coverage").textContent();
  assert.ok(coverage?.includes("已加载 11/11"), `unexpected coverage text: ${coverage}`);

  const xrayToolbar = page.getByRole("group", { name: "透视结构层" });
  for (const label of ["全部", "白车身", "机械", "进排气", "管路与散热"]) {
    await xrayToolbar.getByRole("button", { name: label, exact: true }).waitFor();
  }

  await xrayToolbar.getByRole("button", { name: "白车身", exact: true }).click();
  const biwBtn = page.getByRole("button", { name: /白车身结构骨架（BIW 钢铝混合）/ }).first();
  await biwBtn.click();
  await page.getByText(/WM 5X00IN/).first().waitFor();

  const hideBiwBtn = page.getByTestId("toggle-hide-biw");
  await hideBiwBtn.click();
  assert.equal(await hideBiwBtn.getAttribute("aria-pressed"), "true");
  assert.equal(await page.getByText("白车身结构骨架（BIW 钢铝混合）").count(), 0);
  await hideBiwBtn.click();
  assert.equal(await hideBiwBtn.getAttribute("aria-pressed"), "false");
  await page.getByText("白车身结构骨架（BIW 钢铝混合）").first().waitFor();

  await xrayToolbar.getByRole("button", { name: "机械", exact: true }).click();
  assert.equal(await page.getByText("前置水冷散热系统").count(), 0);
  const engineBtn = page.getByRole("button", { name: /后置水平对置六缸发动机（3\.8L MA1\.03）/ }).first();
  assert.ok(!(await engineBtn.textContent())?.includes("模型缺失"), "engine should now be loaded via Blender OEM GLB");
  await engineBtn.click();
  await page.getByText(/Blender 4\.3 v2 7视图精修 2K PBR/).first().waitFor();
  await page.getByText(/9A1\.107\.224\.00/).first().waitFor();

  await xrayToolbar.getByRole("button", { name: "进排气", exact: true }).click();
  for (const label of [
    "后置双边四出排气系统（991.1 Carrera S）",
    "后置进气总成与空滤",
    "前置燃油箱与供给系统",
    "活性碳罐与油气回收（EVAP）",
  ]) {
    const txt = await page.getByRole("button", { name: new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().textContent();
    assert.ok(!txt?.includes("模型缺失"), `expected loaded model for ${label}, got ${txt}`);
  }
  const exhaustBtn = page.getByRole("button", { name: /后置双边四出排气系统（991\.1 Carrera S）/ }).first();
  await exhaustBtn.click();
  await page.getByText(/Blender 4\.3 v[4567]/).first().waitFor();
  await page.getByText(/双边四出/).first().waitFor();
  // Verify expanded 991.1 sub-parts with exact PETKA OEM part numbers
  const centerMufflerBtn = page.getByRole("button", { name: /中央横置主消音鼓/ }).first();
  await centerMufflerBtn.click();
  await page.getByText(/991\.111\.431\.04/).first().waitFor();
  await page.getByText(/PET 202-000/).first().waitFor();

  await xrayToolbar.getByRole("button", { name: "管路与散热", exact: true }).click();
  for (const label of [
    "前置水冷散热系统",
    "制动助力与液压管路",
    "机油冷却与热交换管路",
  ]) {
    const txt = await page.getByRole("button", { name: new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().textContent();
    assert.ok(!txt?.includes("模型缺失"), `expected loaded model for ${label}, got ${txt}`);
  }
  await page.getByRole("button", { name: /前置水冷散热系统/ }).first().click();
  await page.getByRole("button", { name: /左侧前置主水箱/ }).first().click();
  await page.getByText(/991\.106\.131\.03/).first().waitFor();
  await page.getByText(/991\.573\.111\.06/).first().waitFor();

  await page.getByRole("tab", { name: "消耗品", exact: true }).click();
  await page.getByText("前备箱空调外置粗滤").first().waitFor();
  await page.getByText("胎压传感器 433MHz").first().waitFor();

  await app.close();

  app = await launch();
  page = await app.firstWindow();
  attachErrorListener(page);
  await page.getByTestId("brand-model-badge").waitFor();
  assert.equal(await page.getByTestId("brand-model-badge").textContent(), "991.1");
  const restored = await page.evaluate(() => window.porsche981.getVehicle());
  assert.equal(restored.profile_id, "991.1-carrera-s");
  assert.equal(restored.year, 2012);
  assert.equal(restored.paint_name, "Platinum Silver Metallic");
  assert.equal(restored.interior, "BR");
  assert.equal(restored.top, "651");

  await page.locator('nav.side button[data-tab="parts"]').click();
  await page.locator(".parts-browser-modes").getByRole("button", { name: "透视", exact: true }).click();
  await page.getByRole("group", { name: "透视结构层" }).getByRole("button", { name: "白车身", exact: true }).click();
  await page.locator('nav.side button[data-tab="settings"]').click();
  await page.locator('[data-profile-id="981-boxster-s"]').click();
  await page.getByRole("heading", { name: "篷（软顶）", exact: true }).waitFor();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByText(/已保存/).waitFor();
  assert.equal(await page.getByTestId("brand-model-badge").count(), 0);
  const vehicle981 = await page.evaluate(() => window.porsche981.getVehicle());
  assert.equal(vehicle981.interior, "A11");
  assert.equal(vehicle981.top, "A27");
  await page.locator('nav.side button[data-tab="parts"]').click();
  await page.getByRole("group", { name: "透视结构层" }).getByRole("button", { name: "全部", exact: true }).and(page.locator(".active")).waitFor();
  await page.locator(".parts-browser-list > li").first().waitFor();

  assert.deepEqual(errors, [], `renderer page errors: ${errors.join("; ")}`);
  console.log(
    "PASS accept:991-ui — settings profile switch, defaults, maintenance, parts browser, SQLite restart persistence, and revert to 981",
  );
} finally {
  await app?.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
