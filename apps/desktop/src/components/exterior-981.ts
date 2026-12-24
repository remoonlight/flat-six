import { steerChoices, reconcileSteer, type SteerCode } from "./console-steer-981";
import { inlays, trimAllowed, trimChoices } from "./console-trim-981";
import { resolveInteriorAppearance, type InteriorAppearance } from "@porsche981/domain";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import catalog from "../../../../data/seed/flat-six/exterior-epc.json";

const mirrorModes = ["254","255","256","257","258","259","260","261"];
// PET 601-000 #1/#7. PR identifies a representative rim, not a tire SKU.
export const wheels = {
  "395": { style: "Boxster IV", inch: 18, aspect: 45, trim: "亮银", cap: "7PP.601.152 8Z8", capPr: "340 / -446",
    front: ["981.362.120.05 8Z8", "8J×18 ET57"], rear: ["981.362.122.05 8Z8", "9J×18 ET47"] },
  "400": { style: "Boxster S III", inch: 19, aspect: 40, trim: "亮铬", cap: "7PP.601.150.A 88Z", capPr: "340 / 446",
    front: ["981.362.140.02 88Z", "8J×19 ET57"], rear: ["981.362.143.02 88Z", "9.5J×19 ET45"] },
  "423-340": { style: "Carrera S 亮银", inch: 20, aspect: 35, trim: "/ 340 亮铬", cap: "7PP.601.150 88Z", capPr: "340 / -446",
    front: ["981.362.160.12 88Z", "8J×20 ET57"], rear: ["981.362.163.12 88Z", "9.5J×20 ET45"] },
  "423-XDH": { style: "Carrera S 铂金", inch: 20, aspect: 35, trim: "/ XDH 哑光铂金", cap: "7L5.601.151 OB5", capPr: "446 / XDH",
    front: ["981.362.160.12 OB5", "8J×20 ET57"], rear: ["981.362.163.12 OB5", "9.5J×20 ET45"] },
  "423": { style: "Carrera S 亮黑", inch: 20, aspect: 35, trim: "/ XDA 黑色", cap: "9P1.601.147.B", capPr: "446 / XDA · 凹面",
    front: ["981.364.160.12 041", "8J×20 ET57"], rear: ["981.364.163.12 041", "9.5J×20 ET45"] },
  "427": { style: "Carrera Classic", inch: 20, aspect: 35, trim: "钛灰", cap: "9P1.601.149.A OC6", capPr: "340 / 446",
    front: ["981.362.160.14 OC6", "8J×20 ET57"], rear: ["981.362.163.14 OC6", "9.5J×20 ET45"] },
  "XRT": { style: "Sport Techno", inch: 20, aspect: 35, trim: "GT 银", cap: "9P1.601.149.A M7Z", capPr: "340 / 446",
    front: ["981.362.161.40 M7Z", "8.5J×20 ET57"], rear: ["981.362.164.40 M7Z", "10J×20 ET50"] },
  "429": { style: "911 Turbo", inch: 20, aspect: 35, trim: "钛灰", cap: "7PP.601.149.J", capPr: "340 / 446",
    front: ["981.362.160.06 OC6", "8.5J×20 ET57"], rear: ["981.362.163.06 OC6", "10J×20 ET50"] },
  "393": { style: "Spyder 哑黑", inch: 20, aspect: 35, trim: "/ XDK 哑光黑", cap: "7L5.601.151 JE1", capPr: "446 / XDK · 哑光黑",
    front: ["982.601.025.T JE1", "8.5J×20 ET57"], rear: ["982.601.025.AA JE1", "10.5J×20 ET47"] },
} as const;
export type WheelKey = keyof typeof wheels;
type BoxsterWheel = Exclude<WheelKey, "393">;
const boxsterWheels: BoxsterWheel[] = ["395", "400", "423-340", "423-XDH", "423", "427", "XRT", "429"];
export const isWheel = (key: string): key is WheelKey => Object.hasOwn(wheels, key);
export const wheelPrLabel = (key: string) => key.startsWith("423-") ? "423" : key;
export const wideWheel = (key: WheelKey) => key === "429" || key === "XRT";
const doorAudio = { "441": "标准音响", "490": "Sound Package Plus", "680": "BOSE 环绕音响", "682": "Burmester 柏林之声" };
export type FrontFit = {
  cabin: InteriorAppearance;
  year: number;
  media: "665" | "696" | null;
  tpmValve: "UX6" | "UX7" | null;
  tpm: "482" | "483" | null;
  period: "IY1" | "IY2" | null;
  bcmPr: "523" | "524" | "525" | null;
  climate: "572" | "573" | null;
  navigation: boolean;
  bluetooth: boolean;
  changer: "692" | "693" | null;
  heated: boolean;
  ventilated: boolean;
  powerSeat: "P06" | "P07" | null;
  chrono: "639" | "640" | null;
  doorAudio: keyof typeof doorAudio | null;
  floorMats: "810" | "XX1" | null;
  windbreak: boolean;
  rollBar: "546" | "547" | null;
  frontConsole: boolean;
  slush: boolean;
  wheelPr: BoxsterWheel | null;
  steering: SteerCode | null;
  multiWheel: boolean;
  sillLeather: boolean;
  entryGuard: keyof typeof guardOptions | null;
  columnLeather: boolean;
  bagLeather: boolean;
  clusterLeather: boolean;
  clusterRegion: "113" | "484" | null;
  dashTrim: keyof typeof inlays | null;
  paintKey: string;
  consoleTrim: keyof typeof consoleFinishes | null;
  consolePad: "XPT" | "XUV" | "087" | null;
  smoker: boolean;
  shiftSuede: boolean;
  columnPr: "647" | "648" | "655" | "656" | null;
  pasm: boolean;
  // Additional PDK variants. Older fits only distinguish PASM (475) from standard (029).
  suspensionOption?: "477" | "X73" | null;
  padm: boolean;
  japan: boolean;
  homeLink: "607" | "608" | null;
  visor: "XMP" | "XLU" | null;
  visorMarket: "074" | "086" | null;
  lightPack: boolean;
  interiorMirror: "275" | "276" | null;
  mirrorMode: string | null;
  leftGlass: "263" | "265" | null;
  radio: "686" | "688" | "690" | "691" | null;
  omitModel: boolean;
  keyless: boolean;
  version: "boxster" | "boxster-sport" | "spyder";
  glass: "567" | "568" | null;
  diversity: boolean;
  signs: boolean;
  highBeam: boolean;
  tailPr: "XXR" | "-XXR" | null;
  sportExhaust: boolean;
  chromeTip: boolean;
  lampPr: "-601,-603,-620" | "601" | "603" | "620" | "800" | null;
  lampTraffic: "492" | "-492" | null;
  amberLens: boolean;
  spyderMarkerUS: boolean;
  blackPack: boolean;
  paintedSpoiler: boolean;
  paintedTrim: boolean;
  middle: boolean;
  cruise: boolean;
  voice: boolean;
  acc: boolean;
  park: boolean;
  startStop: boolean;
  washer: boolean;
  blade: "008" | "009" | null;
  drl: boolean;
  camera: boolean;
  rearOption: "635" | "7X9" | null;
  northAmerica: boolean;
  plate: string;
  inlet: "XAT" | "011";
};
export const defaultFrontFit: FrontFit = {
  media: null, tpm: null, tpmValve: null, period: null, bcmPr: null, climate: null, navigation: false, bluetooth: false, changer: null,
  heated: false, ventilated: false, powerSeat: null,
  cabin: resolveInteriorAppearance(null), year: 2014, chrono: null, doorAudio: null, floorMats: "810", windbreak: true, rollBar: null, frontConsole: false, slush: false,
  steering: null, multiWheel: false, columnLeather: false, sillLeather: false, entryGuard: null, bagLeather: false,
  wheelPr: "423", clusterLeather: false, clusterRegion: null, dashTrim: null, paintKey: "", consoleTrim: null, consolePad: null, smoker: false, shiftSuede: false, columnPr: null, pasm: false, suspensionOption: null, padm: false, japan: false, homeLink: null, lightPack: false, visor: null, visorMarket: null, interiorMirror: null, mirrorMode: null, leftGlass: null, radio: null, omitModel: false, keyless: false,
  glass: null, diversity: false, signs: false, highBeam: false,
  tailPr: null, sportExhaust: false, chromeTip: false,
  version: "boxster", lampPr: null, lampTraffic: null, amberLens: false, spyderMarkerUS: false, blackPack: false, paintedSpoiler: false, paintedTrim: false,
  middle: true, cruise: false, voice: false, acc: false, park: false, startStop: false, washer: true, drl: true, camera: false, rearOption: null, northAmerica: false, plate: "", blade: "009", inlet: "XAT",
};
type Part = typeof catalog[number];
export const electronicKeys = new Set(["sensorOuter", "sensorInner", "temp", "accSensor", "drlModuleL", "drlModuleR", "sideBulb", "sideSocket"]);
function coolingTargets(parts: Part[]) {
  return new Set(parts.filter(row => /^(105|813)-/.test(row.figure)).map(row => row.key));
}
// 105-015 hardware shared by the two side modules. Quantities are per car.
// The centre exchanger and its PR 153 hoses are separate (105-017).
function sideModuleParts(spyder:boolean):Part[] {
  const rows:[string,number,string,string][]=[
    ["radRivets",3,"散热器导风罩扩张铆钉 ×18","999.591.525.40"],
    ["radStay",4,"散热器格栅支架 ×2","991.106.755.03"],
    ["radCover",5,"散热器支架罩盖 ×2","991.106.255.02"],
    ["radClips",6,"散热器支架固定夹 ×4",spyder?"991.106.355.03":"991.106.355.02"],
    ["radIsolators",10,"风扇橡胶支座 ×12","991.624.173.00"],
    ["radSleeves",11,"风扇间隔套筒 ×6","991.624.175.03"],
    ["radUpper",15,"散热器上橡胶支座 ×4","991.106.331.01"],
    ["radLower",16,"散热器下橡胶支座 ×4","991.106.332.00"],
    ["radBridge",18,"散热器上支架 ×2","991.106.232.01"],
  ];
  return rows.map(([key,pos,name,oem])=>({key,pos,name,oem,figure:"105-015",
    finish:"",pr:"",eur:null,pricedAs:null,product:null}));
}

const boxsterParts:Part[] = [...catalog.filter(r => !r.model),...sideModuleParts(false)];
const normalParts = boxsterParts.filter(r => r.figure !== "802-002" && r.pr !== "011,XAT" &&
  r.figure !== "32/14" && !(r.figure === "813-020" && r.pr === "011"));
const sportParts = boxsterParts.filter(r => r.figure !== "802-000" && r.figure !== "904-020" && r.figure !== "905-000" && r.pr !== "-011,-XAT" &&
  (!r.key.startsWith("inlet") || r.pr === "011" || r.pr === "XAT"))
  .sort((a, b) => a.figure.localeCompare(b.figure) || a.pos - b.pos);

const boxsterCooling = coolingTargets(boxsterParts);
const spyderParts:Part[] = [...sideModuleParts(true),...catalog.filter(r => r.model === "981SP" ||
  (!r.model && boxsterCooling.has(r.key) && r.figure !== "105-017" && !r.key.startsWith("inlet")))];
const spyderCooling = coolingTargets(spyderParts);

export function coolingKeys(version: FrontFit["version"]) {
  return version === "spyder" ? spyderCooling : boxsterCooling;
}

// PET 905-002 #22 (011) and ENU 32/14 Fig. 2 #11/12 (XAT) use the same order numbers as 981SP #26.
for (const {model, ...lamp} of spyderParts) {
  if ((lamp.key === "drlL" && lamp.oem === "981.631.187.00") || (lamp.key === "drlR" && lamp.oem === "981.631.188.00"))
    sportParts.push({ ...lamp, figure: "905-002", pos: 22, pr: "011,605" });
}

const gtsParts = sportParts.concat(normalParts.flatMap(row => {
  const pos = row.key === "drlCap" ? 25 : row.key.startsWith("drlModule") ? 23 : 0;
  return pos ? [{ ...row, figure: "905-002", pos, pr: "011,605" }] : [];
}));

function indexFront(parts: Part[], kit = false) {
  const rows = new Map<string, Part[]>(), keys = new Set<string>(), electronics = new Set<string>();
  for (const row of parts) {
    const { key, figure } = row;
    const group = rows.get(key) ?? [];
    if (!group.length) rows.set(key, group);
    group.push(kit && (key === "drlL" || key === "drlR")
      ? { ...row, figure: "32/14", pos: key === "drlL" ? 11 : 12, pr: "XAT" } : row);
    if (electronicKeys.has(key)) electronics.add(key);
    else if (key !== "beam" && key !== "carrier" && key !== "undertray" &&
      (figure.startsWith("802-") || ["901-004", "904-020", "905-000", "905-002"].includes(figure))) keys.add(key);
  }
  return { rows, keys, electronics };
}

const frontIndex = { boxster: indexFront(normalParts), spyder: indexFront(spyderParts),
  XAT: indexFront(sportParts, true), "011": indexFront(gtsParts) };

function fittedParts(fit: FrontFit) {
  return frontIndex[fit.version === "boxster-sport" ? fit.inlet : fit.version];
}

export const frontKeys = (fit: FrontFit) => fittedParts(fit).keys;
export const controlKeys = ["ballastL", "ballastR", "levelL", "levelR", "servoL", "servoR", "leadL", "leadR"];

export function rearPark(fit: FrontFit) {
  return fit.version !== "spyder" && (fit.park || fit.rearOption === "635");
}

const cameraRows: Part[] = [
  { key: "rearCamera", name: "倒车摄像头", oem: "95B.980.551.H", finish: "", figure: "911-000", pos: 11,
    pr: "638", eur: 455.26, pricedAs: "95B980551L", product: 29783 },
  { key: "rearPlug", name: "倒车摄像头插头支座", oem: "981.642.222.00", finish: "", figure: "911-000", pos: 12,
    pr: "638", eur: 17.93, pricedAs: "98164222200", product: null },
];
const rearSensors = ["4H0.919.275", "1S0.919.275.A", "7PP.919.133"].map(oem => catalog.find(r => r.oem === oem)!);

export function frontElectronics(fit: FrontFit) {
  const keys = fit.version === "boxster" ? electronicKeys : fittedParts(fit).electronics;
  const units = controlKeys.filter(key => lampRegionAvailable(key, fit));
  units.push("bayFanL", "bayFanR");
  if (rearPark(fit)) units.push("rearPdc", "rearSeal");
  if (fit.camera) units.push(...cameraRows.map(r => r.key));
  return new Set([...keys, ...units]);
}

export function frontRows(fit: FrontFit, key: string): Part[] {
  if (key === "bayFanL" || key === "bayFanR") {
    const spyder = fit.version === "spyder";
    const part = { key, name: (key.endsWith("L") ? "左" : "右") + "发动机舱风扇",
      finish: "", figure: "801-090", pos: 20, pr: "", product: null };
    return [spyder ? { ...part, model: "981SP", oem: "991.624.050.06", eur: 202.62, pricedAs: "99162405006" }
      : { ...part, oem: "991.624.050.04", eur: null, pricedAs: null }];
  }
  if (key.startsWith("rear")) {
    if (!rearPark(fit)) return [];
    if (key !== "rearPdc" && key !== "rearSeal") return fit.camera ? cameraRows.filter(r => r.key === key) : [];
    const sport = fit.version === "boxster-sport", seal = key === "rearSeal";
    const pr = fit.rearOption ?? (fit.camera ? "638" : "636");
    return [{ ...rearSensors[seal ? 2 : sport ? 1 : 0], key, pr,
      name: seal ? "后泊车雷达密封圈" : "后泊车雷达", figure: sport ? fit.inlet === "011" ? "802-011" : "802-012" : "802-010",
      pos: (sport ? 15 : 10) + Number(seal) }];
  }
  if (!controlKeys.includes(key)) return fittedParts(fit).rows.get(key) ?? [];
  const row = lampControl(key, fit);
  return row ? [row] : [];
}

function sportKit(fit: FrontFit) {
  return fit.version === "boxster-sport" && fit.inlet === "XAT";
}

export function hasFrontDrl(fit: FrontFit) {
  return fit.drl || sportKit(fit);
}

export const frontPrefix = "Front981__";
const inletTrim = "Exterior__front-bumper__SM_FrontKit_0000003_MAT_Details_MAT130_0__";
export const inletMeshes = {
  centre: inletTrim + "front_center_trim",
  frameL: inletTrim + "right_front_trim",
  frameR: inletTrim + "left_front_trim",
  duct: "Exterior__front-bumper__SM_FrontKit_0000003_MAT_Details_EXT077_0",
};

function intakeParts(model: string, pairs: string[], singles: string[] = []) {
  const keys = [...singles, ...pairs.flatMap(k => [k + "L", k + "R"])];
  return new Map(keys.map(k => [k, "Exterior__front-bumper__" + model + "__" + k]));
}

const sportIntakes = intakeParts("802-002", ["brace", "insert", "guide"], ["spoiler", "lip"]);
const spyderIntakes = intakeParts("981SP", ["back", "grille", "brace"],
  ["backCentre", "grilleCentre", "frameTop", "grilleTop", "ductTop", "spoiler", "undertray"]);
export const floorRef = (pos: number) => "Exterior__other__981__floor" + pos;
const commonIntakes = new Map(Object.entries(inletMeshes));
export const inletFrames = new Map([...commonIntakes, ...sportIntakes, ...spyderIntakes].map(([k, ref]) => [ref, k]));

export function matchesFit(row: Part, fit: FrontFit) {
  if (row.amberLens !== undefined) return row.amberLens === (row.model === "981SP" ? fit.spyderMarkerUS : fit.amberLens);
  const pr = row.pr.split(",");
  if (row.model === "981SP") return row.key !== "cover" || pr.includes("288") === fit.washer;
  if (fit.version === "boxster-sport" && row.key.startsWith("inlet")) return row.pr === fit.inlet;
  if (row.figure === "802-002") {
    const pack = pr.includes("089");
    switch (row.key) {
      case "cover": return pr.includes("636") === fit.park && pr.includes("288") === fit.washer;
      case "spoiler": return (row.finish === "G2X") === fit.paintedSpoiler;
      case "spoilerTrim": return pack === fit.blackPack && (pack || (row.finish === "G2X") === fit.paintedTrim);
      case "centre": case "frameL": case "frameR": return pack === fit.blackPack;
      case "insertL": case "insertR":
        return pack === (fit.blackPack && fit.park) && (pack || pr.includes("636") === fit.park);
      case "duct": case "plateJP": return pr.includes("456") === fit.acc;
    }
  }
  switch (row.key) {
    case "centre": return row.pr === (fit.acc ? "456" : fit.middle ? "153" : "");
    case "cover": return pr.includes("153") === fit.middle &&
      pr.includes("636") === fit.park && pr.includes("288") === fit.washer;
    case "plateUS": return pr.includes("456") === fit.acc;
    case "accBezel": return pr.includes("153") === fit.middle;
    case "insertL": case "insertR": return pr.includes("636") === fit.park;
    case "upperL": case "upperR": case "lowerL": case "lowerR": return row.pr === fit.blade;
    default: return true;
  }
}

export function fitForPart(row: Part, fit: FrontFit): FrontFit {
  if (row.key.startsWith("rear")) return fit;
  if (row.key.startsWith("drl")) return hasFrontDrl(fit) ? fit : { ...fit, drl: true };
  if (row.amberLens !== undefined) {
    const us = row.model === "981SP" ? row.amberLens : !row.amberLens;
    return { ...fit, spyderMarkerUS: us, amberLens: !us, northAmerica: us && fit.northAmerica };
  }
  const pr = row.pr.split(",");
  if (row.model === "981SP") {
    if (row.key === "cover") return { ...fit, washer: pr.includes("288") };
    return row.key.startsWith("washer") ? { ...fit, washer: true } : fit;
  }
  if (fit.version === "boxster-sport" && row.key.startsWith("inlet")) {
    return { ...fit, inlet: row.pr === "011" ? "011" : "XAT" };
  }
  if (row.figure === "802-002") {
    const blackPack = pr.includes("089");
    switch (row.key) {
      case "cover": return { ...fit, park: pr.includes("636"), washer: pr.includes("288") };
      case "spoiler": return { ...fit, paintedSpoiler: row.finish === "G2X" };
      case "spoilerTrim": return { ...fit, blackPack, paintedTrim: row.finish === "G2X" };
      case "centre": case "frameL": case "frameR": return { ...fit, blackPack };
      case "insertL": case "insertR": return { ...fit, blackPack, park: blackPack || pr.includes("636") };
      case "duct": case "plateJP": return { ...fit, cruise: fit.cruise && !pr.includes("456"), acc: pr.includes("456") };
    }
  }
  switch (row.key) {
    case "centre": return matchesFit(row, fit) ? fit : { ...fit, cruise: fit.cruise && row.pr !== "456", acc: row.pr === "456", middle: row.pr === "153" };
    case "acc": return { ...fit, cruise: false, acc: true, middle: false };
    case "accMount": case "accCarrier": return { ...fit, cruise: false, acc: true };
    case "accBezel": case "accSleeve": return { ...fit, cruise: false, acc: true, middle: pr.includes("153") };
    case "cover": return { ...fit, middle: pr.includes("153"), park: pr.includes("636"), washer: pr.includes("288") };
    case "plateUS": return { ...fit, cruise: fit.cruise && !pr.includes("456"), acc: pr.includes("456") };
    case "upperL": case "upperR": case "lowerL": case "lowerR":
      return { ...fit, blade: row.pr === "008" ? "008" : "009" };
    case "insertL": case "insertR": return { ...fit, blade: "008", park: pr.includes("636") };
    case "holderL": case "holderR": case "bezelL": case "bezelR": case "ring": return { ...fit, park: true };
    case "washerL": case "washerR": case "washerJet": case "washerHead": return { ...fit, washer: true };
    default: return fit;
  }
}

export function frontPartVisible(mesh: THREE.Mesh, key: string, fit: FrontFit) {
  const requirement = mesh.userData.fit as Partial<FrontFit> | undefined;
  if (requirement && !Object.entries(requirement).every(([k, v]) => fit[k as keyof FrontFit] === v)) return false;
  if (/^(holder|bezel|ring)/.test(key)) return fit.park;
  if (key.startsWith("insert")) return fit.version === "boxster-sport" || fit.blade === "008";
  if (key.startsWith("washer")) return fit.washer;
  if (key.startsWith("drl")) return !sportKit(fit) && fit.drl;
  if (/^(upper|lower)[LR]$/.test(key)) return fit.blade !== null;
  return true;
}

// Keep the last Boxster selection while Spyder has its own fixed 20-inch set.
export function wheelCode(fit: FrontFit) {
  if (fit.version === "spyder") return "393";
  if (!fit.wheelPr || wheelAllowed(fit, fit.wheelPr)) return fit.wheelPr;
  return !wideWheel(fit.wheelPr) && wheelAllowed(fit, "400") ? "400" : "423";
}
export function wheelAllowed(fit: FrontFit, code: string) {
  if (!isWheel(code)) return true;
  if (fit.version === "spyder" || code === "393") return false;
  if (wideWheel(code) && fit.plate === "209") return false;
  const gts = fit.version === "boxster-sport" && fit.inlet === "011";
  // WM 14/14: S 18 and GTS 19 summer fitments are China-only.
  if (code === "395") return !gts && !(fit.blade === "009" && fit.northAmerica);
  return code !== "400" || !gts || !fit.northAmerica;
}
export const tireWidth = (rear: boolean) => rear ? 265 : 235;
export function tireSize(pr: keyof typeof wheels, rear: boolean) {
  const { aspect, inch } = wheels[pr];
  return tireWidth(rear) + "/" + aspect + " ZR" + inch;
}
// User quote, CNY per tire. Neither a PET price nor the complete wheel set.
export function tireQuote(pr: keyof typeof wheels, rear: boolean) {
  return wheels[pr].inch === 20 ? "米其林 PS4S N0 · ¥" + (rear ? 2579 : 2129) + "/条" : null;
}

const consoleFinishes = {
  XHM: "碳纤维中控台装饰框", XHB: "真皮中控台装饰框", XHG: "桃花心木中控台装饰框",
  XYE: "拉丝铝中控台装饰框", XYG: "车身同色中控台装饰框", "809": "黑色拉丝铝中控台装饰框",
};
export function consolePadAllowed(fit: FrontFit, code: string | null) {
  if (code === "087") return fit.version === "spyder";
  if (code !== "XPT" && code !== "XUV") return true;
  if (fit.version === "spyder" || (fit.cabin.upholstery !== "leather" && fit.cabin.layout !== "package")) return false;
  if (code === "XPT") return ["A11","9B0","7J0","6A0","OA1","OD4","6J0","N12","OC3"].includes(fit.cabin.code);
  return fit.blade !== null || fit.version === "boxster-sport" && fit.inlet === "011";
}
const guardOptions = {
  X70: "不锈钢门槛饰条", XXB: "发光不锈钢门槛饰条",
  X69: "碳纤维门槛饰条", XXD: "发光碳纤维门槛饰条",
};
export function guardAllowed(fit: FrontFit, code: string) {
  return fit.version !== "spyder" || (code !== "X70" && code !== "X69");
}

export const allowsComfortSeat=(fit:FrontFit)=>fit.version!=="spyder" && !(fit.version==="boxster-sport" && fit.inlet==="011");
const consoleCodes = {
  UX6:"银色气门嘴", UX7:"黑色气门嘴",
  "482":"胎压监测 · 433 MHz", "483":"胎压监测 · 315 MHz",
  "642":"自动启停系统",
  "523":"前端 BCM · 规格 523", "524":"前端 BCM · 规格 524", "525":"前端 BCM · 规格 525",
  P06:"14 向电动运动座椅", P07:"18 向自适应运动座椅 Plus",
  ...guardOptions,
  "193": "日本版",
  XMP:"真皮遮阳板", XLU:"Alcantara 遮阳板 · Spyder", "074":"PAP 左舵版", "086":"韩国版",
  "454": "定速巡航", "671": "语音控制系统",
  ...steerChoices, "489":"982 多功能方向盘", XTG:"真皮内门槛", XNS:"真皮转向柱护罩", "991":"真皮方向盘安全气囊模块",
  ...trimChoices, XNG: "真皮仪表镶边", "113": "加拿大版本", "484": "美国版本",
  "583": "吸烟者套装", "087": "Spyder Classic 套装 · Alcantara 中央扶手外盖",
  ...consoleFinishes, XPT: "中央扶手外盖 · 保时捷盾徽", XUV: "中央扶手外盖 · 车型压印",
  "665": "PCM 3.1 基本模块", "696": "CDR 31 收音机", "672": "PCM 导航",
  "619": "蓝牙电话预留", "692": "CD 自动换片机", "693": "PCM 内置 CD/DVD 换碟机",
  "688": "HD 高清广播", "691": "DAB 数字广播",
  "572": "手动空调", "573": "双区自动空调", "342": "座椅加热", "541": "座椅通风（含加热）",
  "IY1": "生产时段 · 第 22 至 45 周", "IY2": "生产时段 · 第 45 至次年第 22 周",
};
const prNames: Record<string, string> = {
  ...consoleCodes,
  "639": "Sport Chrono 组件", "640": "Sport Chrono 组件升级版",
  ...doorAudio, "546": "翻车保护杆 · 车身同色", "547": "翻车保护杆 · 铝合金外观", "551": "挡风罩", "810": "前排脚垫", "XX1": "真皮镶边脚垫", "581": "前部中控台 · Spyder", "788": "凝塑门板 · MY2015 起",
  ...Object.fromEntries(Object.entries(wheels).map(([key, w]) => [key, w.inch + "″ " + w.style])),
  "647": "机械调节转向柱 · 无转向锁", "648": "电动调节转向柱 · 无转向锁",
  "655": "机械调节转向柱 · 带转向锁", "656": "电动记忆转向柱 · 带转向锁",
  "029": "标准悬架", "477": "PASM 主动悬架 · 0 mm", "475": "PASM 主动悬架 · −10 mm",
  "X73": "运动悬架 · −20 mm", "XLN": "Alcantara PDK 选挡杆", "XLM": "Alcantara 手动换挡杆",
  "250": "PDK 双离合变速箱", "480": "6 速手动变速箱",
  "254": "手动折叠外后视镜", "255": "手动折叠外后视镜带记忆",
  "256": "手动折叠防眩外后视镜", "257": "手动折叠防眩外后视镜带记忆",
  "258": "电动折叠外后视镜", "259": "电动折叠外后视镜带记忆",
  "260": "电动折叠防眩外后视镜", "261": "电动折叠防眩外后视镜带记忆",
  "607": "HomeLink 车库门开启器 315 MHz", "608": "HomeLink 车库门开启器 433 MHz", "630": "车内照明组件",
  "275": "手动防眩目车内后视镜", "276": "自动防眩目车内后视镜",
  "263": "左侧平面镜", "265": "左侧非球面镜", "625": "无钥匙进入与启动",
  "498": "取消尾部车型标识", "686": "XM 卫星收音机", "690": "卫星及高清广播接收",
  "567": "前挡带渐变遮阳带", "568": "前挡无遮阳带", "440": "天线分集",
  "631": "交通标志识别", "632": "PDLS+ 动态远光", "852": "PDLS+ 远光辅助",
  "XXR": "深色尾灯", "-XXR": "标准红色尾灯", "XLF": "运动排气系统", "XLS": "镀铬运动尾喉",
  "601": "氙气大灯", "603": "氙气大灯及动态弯道灯", "620": "黑色双氙气大灯及动态弯道灯",
  "800": "黑色双氙气动态 AHBA", "492": "左行交通大灯", "-492": "非左行交通大灯",
  "-601,-603,-620": "601/603/620 · 卤素",
  "008": "Boxster", "009": "Boxster S", "011": "GTS", "981SP": "Spyder", XAT: "Sport Design",
  "553": "美国、加拿大版", "7X9": "倒车影像",
  "089": "黑色车身套装", "635": "后泊车辅助", "070": "行人保护", "075": "中国版", "153": "中央散热器",
  "209": "第 1 版牌照架", "210": "第 2 版牌照架", "211": "第 3 版牌照架",
  "218": "美规牌照架", "288": "大灯清洗",
  "605": "LED 日间行车灯", "456": "自适应巡航", "636": "前后泊车辅助", "638": "前后泊车辅助及倒车影像",
};

const plateCodes: Record<string, string> = {
  "209": "plateJP", "210": "plateROW", "211": "plateEU", "075": "plateCN", "218": "plateUS",
};

export function visiblePlate(fit: FrontFit, selected: string | null) {
  return selected?.startsWith(frontPrefix + "plate") ? selected.slice(frontPrefix.length) : plateCodes[fit.plate];
}

export const vehicleChoices = ["008", "009", "011", "981SP"].map(code => ({ code, name: prNames[code] }));

export function vehicleRow(fit: FrontFit) {
  const code = fit.version === "spyder" ? "981SP" : fit.version === "boxster-sport" && fit.inlet === "011" ? "011" : fit.blade;
  return code ? { code, name: prNames[code] } : { code: "车型", name: "普通版 · 008/009 未选" };
}

export function suspensionPr(fit: FrontFit) {
  if (fit.version === "spyder") return "X73";
  return fit.suspensionOption ?? (fit.pasm ? "475" : "029");
}

export function isSuspensionPr(code: string | null) {
  return code === "029" || code === "477" || code === "475" || code === "X73";
}

export const equipmentChoices = [
  ...boxsterWheels,
  "XAT", "XXR", "-XXR", "XLF", "XLS",
  "601", "603", "620", "800", "492", "-492", "-601,-603,-620",
  "XLN", "XLM", "029", "477", "475", "X73", "647", "648", "655", "656", "089", "153", "288", "456", "605", "635", "636", "638", "7X9", "553",
  "567", "568", "440", "631", "632", "852", "625", "498", "686", "690", ...mirrorModes, "607", "608", "630", "275", "276", "263", "265", ...Object.keys(plateCodes), ...Object.keys(doorAudio), "546", "547", "551", "810", "XX1", "581", "788", "639", "640", ...Object.keys(consoleCodes),
].map(code => ({ code, name: prNames[code] }));

const equipmentFlags = {
  "642": "startStop", "551": "windbreak", "581": "frontConsole", "454": "cruise", "671": "voice", "630": "lightPack",
  "489": "multiWheel", "991": "bagLeather", "XTG": "sillLeather", "XNS": "columnLeather",
  "XNG": "clusterLeather", "583": "smoker", "193": "japan", "XLF": "sportExhaust", "XLS": "chromeTip",
  "153": "middle", "288": "washer", "456": "acc", "625": "keyless",
  "440": "diversity", "631": "signs", "498": "omitModel",
} as const;

export function editEquipment(fit: FrontFit, remove: string | null, add: string | null): FrontFit {
  const next = { ...fit };
  if (remove === add) return next;
  if (vehicleChoices.some(v => v.code === remove) && !vehicleChoices.some(v => v.code === add)) return next;
  if (fit.version === "spyder" && (add === "XAT" || add === "089")) return next;
  if (fit.version === "spyder" && isSuspensionPr(add)) return next;
  if (isSuspensionPr(add) || (isSuspensionPr(remove) && remove === suspensionPr(fit))) {
    next.suspensionOption = add === "477" || add === "X73" ? add : null;
    next.pasm = add === "475" || add === "477";
  }
  if (remove === "XAT") {
    if (!sportKit(fit)) return next;
    next.version = "boxster";
  }
  if (remove === next.columnPr) next.columnPr = null;
  if (add === "647" || add === "648" || add === "655" || add === "656") next.columnPr = add;
  if (remove === next.entryGuard) next.entryGuard = null;
  if (add && Object.hasOwn(guardOptions, add)) next.entryGuard = add as keyof typeof guardOptions;
  if (remove === next.visor) next.visor = null;
  if (add === "XMP" || add === "XLU") next.visor = add;
  if (remove === next.visorMarket) next.visorMarket = null;
  if (add === "074" || add === "086") {
    next.visorMarket = add;
    if (next.northAmerica) {
      next.northAmerica = next.spyderMarkerUS = false;
      next.amberLens = true;
    }
  }
  if (remove === next.rollBar) next.rollBar = null;
  if (add === "546" || add === "547") next.rollBar = add;
  if (remove === next.steering) next.steering = null;
  if (add && Object.hasOwn(steerChoices, add)) next.steering = add as SteerCode;
  if (remove === next.clusterRegion) next.clusterRegion = null;
  if (add === "113" || add === "484") next.clusterRegion = add;
  if (remove === next.dashTrim) next.dashTrim = null;
  if (add && Object.hasOwn(inlays,add)) next.dashTrim = add as keyof typeof inlays;
  if (remove === next.consoleTrim) next.consoleTrim = null;
  if (add && Object.hasOwn(consoleFinishes,add)) next.consoleTrim = add as keyof typeof consoleFinishes;
  if (remove === next.consolePad) next.consolePad = null;
  if (add === "XUV" || add === "XPT" || add === "087") next.consolePad = add;
  if (remove === next.media) next.media = null;
  if (remove === next.climate) next.climate = null;
  if (remove === next.powerSeat) next.powerSeat = null;
  if (add === "P06" || add === "P07") next.powerSeat = add;
  if (remove === next.bcmPr) next.bcmPr = null;
  if (remove === next.tpm) next.tpm = null;
  if (add === "482" || add === "483") next.tpm = add;
  if (!next.tpm || remove === next.tpmValve) next.tpmValve = null;
  if (next.tpm && (add === "UX6" || add === "UX7")) next.tpmValve = add;
  if (remove === next.period) next.period = null;
  if (remove === "342") next.heated = next.ventilated = false;
  if (remove === "541") next.ventilated = false;
  if (remove === "672") next.navigation = false;
  if (remove === "619") next.bluetooth = false;
  if (remove === next.radio) next.radio = null;
  if (remove === next.changer) next.changer = null;
  if (add === "665" || add === "696") next.media = add;
  if (add === "572" || add === "573") next.climate = add;
  if (add === "523" || add === "524" || add === "525") next.bcmPr = add;
  if (add === "IY1" || add === "IY2") next.period = add;
  if (add === "342" || add === "541") next.heated = true;
  if (add === "541") next.ventilated = true;
  if (add === "672") { next.media = "665"; next.navigation = true; }
  if (add === "619") next.bluetooth = true;
  if (add === "692" || add === "693") {
    next.changer = add;
    next.media = add === "692" ? "696" : "665";
  }
  if (add === "686" || add === "688" || add === "690" || add === "691") {
    next.radio = add;
    if (add !== "686" && next.media === "696") next.media = "665";
  }
  if (next.media !== "665") next.navigation = false;
  if (next.media === "696" && next.radio !== "686") next.radio = null;
  if (next.changer === "692" && next.media !== "696" || next.changer === "693" && next.media !== "665")
    next.changer = null;
  if (remove === next.floorMats) next.floorMats = null;
  if (add === "810" || add === "XX1") next.floorMats = add;
  if (remove === next.chrono) next.chrono = null;
  if (add === "639" || add === "640") next.chrono = add;
  // PR 140 follows Sport Chrono. The manual Spyder has its own fixed mounts.
  next.padm = next.chrono !== null;
  if (remove === next.doorAudio) next.doorAudio = null;
  if (add && Object.hasOwn(doorAudio,add)) next.doorAudio = add as keyof typeof doorAudio;
  if (remove === "788" || add === "788") next.slush = add === "788";
  if (remove && Object.hasOwn(equipmentFlags, remove)) next[equipmentFlags[remove as keyof typeof equipmentFlags]] = false;
  if (add && Object.hasOwn(equipmentFlags, add)) next[equipmentFlags[add as keyof typeof equipmentFlags]] = true;
  if (add === "454") next.acc = false;
  if (next.acc) next.cruise = false;
  if (remove === next.homeLink) next.homeLink = null;
  if (add === "607" || add === "608") next.homeLink = add;
  if (remove === next.interiorMirror) next.interiorMirror = null;
  if (remove === next.mirrorMode) next.mirrorMode = null;
  if (remove === next.leftGlass) next.leftGlass = null;
  if (remove === "XLM" || remove === "XLN") next.shiftSuede = false;
  if (remove && remove === wheelCode(fit) && remove !== "393") next.wheelPr = null;
  if (add && isWheel(add) && add !== "393") next.wheelPr = add;
  switch (remove) {
    case "XXR": case "-XXR": next.tailPr = null; break;
    case "567": case "568": next.glass = null; break;
    case "632": case "852":
      if (next.lampPr === "800") next.lampPr = null;
      next.highBeam = false;
      break;
    case "601": case "603": case "620": case "800": case "-601,-603,-620": next.lampPr = null; break;
    case "492": case "-492": next.lampTraffic = null; break;
    case "089": next.blackPack = false; break;
    case "605": next.drl = false; break;
    case "553": next.northAmerica = false; next.amberLens = true; next.spyderMarkerUS = false; break;
    case "635": case "7X9": next.rearOption = null; break;
    case "636": case "638": next.park = false; next.camera = false; break;
    case "075": next.plate = "211"; break;
    default: if (remove && plateCodes[remove]) next.plate = "";
  }
  if (add && mirrorModes.includes(add)) next.mirrorMode = add;
  if (add === "275" || add === "276") next.interiorMirror = add;
  if (next.mirrorMode && ["256","257","260","261"].includes(next.mirrorMode)) {
    if (add === "275") next.mirrorMode = String(Number(next.mirrorMode) - 2);
    else if (next.interiorMirror === "275") next.interiorMirror = "276";
  }
  if (add === "263" || add === "265") next.leftGlass = add;
  switch (add) {
    case "XXR": case "-XXR": next.tailPr = add; break;
    case "XLN": case "XLM": next.shiftSuede = true; break;
    case "567": case "568": next.glass = add; break;
    case "632": case "852":
      if (next.lampPr === "-601,-603,-620") next.lampPr = null;
      next.highBeam = true;
      break;
    case "601": case "603": case "620": case "800": case "-601,-603,-620": next.lampPr = add; break;
    case "492": case "-492": next.lampTraffic = add; break;
    case "008": case "009":
      next.version = sportKit(next) ? "boxster-sport" : "boxster";
      next.blade = add;
      break;
    case "011":
      next.version = "boxster-sport";
      next.inlet = "011";
      break;
    case "981SP":
      next.version = "spyder";
      next.suspensionOption = null;
      next.pasm = false;
      break;
    case "XAT": case "089":
      if (next.version !== "boxster-sport") next.inlet = "XAT";
      next.version = "boxster-sport";
      if (add === "089") {
        next.blackPack = true;
        next.paintedTrim = false;
      }
      break;
    case "605":
      if (next.version === "boxster-sport" && next.inlet !== "011") next.version = "boxster";
      next.drl = true;
      break;
    case "193":
      next.northAmerica = next.spyderMarkerUS = false;
      next.amberLens = true;
      next.visorMarket = null;
      if (next.plate === "075" || next.plate === "218") next.plate = "";
      break;
    case "553":
      next.northAmerica = next.spyderMarkerUS = true;
      next.amberLens = false;
      if (next.plate === "075") next.plate = "";
      break;
    case "635": case "7X9":
      next.rearOption = add;
      next.park = next.camera = false;
      break;
    case "636": case "638": next.rearOption = null; next.park = true; next.camera = add === "638"; break;
    default: if (add && plateCodes[add]) next.plate = add;
  }
  if (next.version === "spyder") {
    next.keyless = false;
    if (next.columnPr === "648" || next.columnPr === "656") next.columnPr = null;
    if (next.mirrorMode !== "254" && next.mirrorMode !== "256") next.mirrorMode = null;
    next.middle = true;
    next.startStop = next.acc = next.park = next.camera = false;
    if (next.plate === "075") next.plate = "";
  }
  if (next.version === "spyder" || (next.version === "boxster-sport" && next.inlet === "011")) next.sportExhaust = false;
  if (next.version === "spyder" ? next.lampPr !== "620" && next.lampPr !== "800" : next.lampPr === "800") next.lampPr = null;
  if (next.lampPr === "-601,-603,-620") next.highBeam = false;
  if (next.version !== "boxster-sport") next.blackPack = false;
  if (next.version === "spyder" || next.blackPack) next.rollBar = null;
  if (next.plate === "075" && next.northAmerica) {
    next.northAmerica = next.spyderMarkerUS = false;
    next.amberLens = true;
  }
  if (next.rearOption === (next.version === "spyder" ? "635" : "7X9")) next.rearOption = null;
  if (!next.park) next.camera = false;
  if (next.version === "spyder") {
    next.ventilated = false;
    next.period = null;
  }
  if (next.version === "spyder" && next.consoleTrim === "XHG") next.consoleTrim = null;
  if (next.version === "spyder") next.smoker = false;
  else next.frontConsole = false;
  if (next.northAmerica || next.plate === "075" || next.plate === "218" || next.visorMarket) next.japan = false;
  if (!next.northAmerica) next.clusterRegion = null;
  if (next.entryGuard && !guardAllowed(next, next.entryGuard)) next.entryGuard = null;
  if (next.visor === "XLU" && next.version !== "spyder") next.visor = null;
  if (next.northAmerica || (next.visorMarket === "074" && next.version !== "spyder") ||
    (next.visorMarket === "086" && next.version === "spyder")) next.visorMarket = null;
  if (!trimAllowed(next,next.dashTrim)) next.dashTrim = null;
  if (!consolePadAllowed(next,next.consolePad)) next.consolePad = null;
  if (next.powerSeat === "P06" && !allowsComfortSeat(next)) next.powerSeat = null;
  reconcileSteer(next);
  if (!slushAvailable(next)) next.slush = false;
  return next;
}

export function slushAvailable(fit: FrontFit) {
  return fit.year >= 2015 && fit.version !== "spyder" && fit.cabin.layout !== "gts";
}

export function modelEquipment(fit: FrontFit, selected: string | null) {
  const codes = new Set<string>();
  if (fit.lampPr) codes.add(fit.lampPr);
  if (fit.tailPr) codes.add(fit.tailPr);
  if (fit.sportExhaust) codes.add("XLF");
  if (fit.chromeTip) codes.add("XLS");
  if (fit.lampTraffic) codes.add(fit.lampTraffic);
  if (fit.version === "boxster-sport") {
    codes.add("XAT");
    if (fit.blackPack) codes.add("089");
  }
  const wheel = wheelCode(fit);
  if (wheel) codes.add(wheel);
  codes.add(fit.version === "spyder" ? "480" : "250");
  if (fit.steering) codes.add(fit.steering);
  if (fit.multiWheel) codes.add("489");
  if (fit.sillLeather) codes.add("XTG");
  if (fit.entryGuard && guardAllowed(fit, fit.entryGuard)) codes.add(fit.entryGuard);
  if (fit.columnLeather) codes.add("XNS");
  if (fit.bagLeather) codes.add("991");
  if (fit.clusterLeather) codes.add("XNG");
  if (fit.dashTrim) codes.add(fit.dashTrim);
  if (fit.consoleTrim) codes.add(fit.consoleTrim);
  if (fit.consolePad) codes.add(fit.consolePad);
  if (fit.smoker) codes.add("583");
  if (fit.shiftSuede) codes.add(fit.version === "spyder" ? "XLM" : "XLN");
  if (fit.columnPr) codes.add(fit.columnPr);
  if (fit.version !== "spyder") codes.add(suspensionPr(fit));
  if (fit.japan) codes.add("193");
  if (fit.middle && fit.version !== "spyder") codes.add("153");
  if (fit.washer) codes.add("288");
  if (fit.rollBar && fit.version !== "spyder" && !fit.blackPack) codes.add(fit.rollBar);
  if (fit.windbreak && fit.version !== "spyder") codes.add("551");
  if (fit.floorMats) codes.add(fit.floorMats);
  if (fit.voice) codes.add("671");
  if (fit.cruise && !fit.acc) codes.add("454");
  if (fit.rearOption) codes.add(fit.rearOption);
  if (fit.northAmerica) {
    codes.add("553");
    if (fit.clusterRegion) codes.add(fit.clusterRegion);
  }
  if (fit.version !== "spyder") {
    if (fit.acc) codes.add("456");
    if (fit.park) codes.add(fit.camera ? "638" : "636");
  }
  if (fit.drl && !sportKit(fit)) codes.add("605");
  if (fit.mirrorMode) codes.add(fit.mirrorMode);
  if (fit.interiorMirror) codes.add(fit.interiorMirror);
  if (fit.homeLink) codes.add(fit.homeLink);
  if (fit.visor) codes.add(fit.visor);
  if (fit.visorMarket) codes.add(fit.visorMarket);
  if (fit.lightPack) codes.add("630");
  if (fit.leftGlass) codes.add(fit.leftGlass);
  if (fit.radio) codes.add(fit.radio);
  if (fit.media) codes.add(fit.media);
  if (fit.navigation) codes.add("672");
  if (fit.bluetooth) codes.add("619");
  if (fit.changer) codes.add(fit.changer);
  if (fit.tpm) codes.add(fit.tpm);
  if (fit.tpm && fit.tpmValve) codes.add(fit.tpmValve);
  if (fit.period) codes.add(fit.period);
  if (fit.bcmPr) codes.add(fit.bcmPr);
  if (fit.powerSeat) codes.add(fit.powerSeat);
  if (fit.climate) codes.add(fit.climate);
  if (fit.heated) codes.add("342");
  if (fit.ventilated) codes.add("541");
  if (fit.chrono) codes.add(fit.chrono);
  if (fit.startStop && fit.version !== "spyder") codes.add("642");
  if (fit.doorAudio) codes.add(fit.doorAudio);
  if (fit.frontConsole && fit.version === "spyder") codes.add("581");
  if (fit.slush) codes.add("788");
  if (fit.omitModel) codes.add("498");
  if (fit.keyless) codes.add("625");
  if (fit.glass) codes.add(fit.glass);
  if (fit.diversity) codes.add("440");
  if (fit.signs) codes.add("631");
  if (fit.highBeam || fit.lampPr === "800") { codes.add("632"); codes.add("852"); }
  const plate = visiblePlate(fit, selected);
  if (plate) {
    if (plate === "plateCN") codes.add("211");
    const id = Object.keys(plateCodes).find(code => plateCodes[code] === plate);
    if (id) codes.add(id);
  }
  return Array.from(codes, code => ({ code, name: prNames[code] }));
}

// The seed is linked to XXR. On the standard Boxster that is an option,
// not a fallback. Keep the existing GTS/Spyder fit unless explicitly changed.
export function darkTailLamps(fit: FrontFit) {
  if (fit.tailPr) return fit.tailPr === "XXR";
  return fit.version === "spyder" || (fit.version === "boxster-sport" && fit.inlet === "011");
}

export function hasStandardLampInternals(fit: FrontFit) {
  return fit.version !== "spyder" || fit.lampPr === "620";
}

export function projectorBulb({ version, lampPr }: FrontFit) {
  if (version === "spyder") return lampPr === "800" ? "DLS" : lampPr === "620" ? "D3S" : null;
  switch (lampPr) {
    case "-601,-603,-620": return "H9";
    case "601": return "DLS";
    case "603": case "620": return "D3S";
    default: return null;
  }
}

const d3Controls = {
  ballast: ["大灯气体放电控制单元",8,"991.618.323.03",1145.99,34798],
  lead: ["放电灯连接管路",9,"991.631.323.00",39.95,49372],
} as const;
const lampUnits = {
  "601": {
    ballast: ["大灯气体放电控制单元",6,"8K0.941.597.F",180.88,35495],
    lead: ["放电灯连接电缆",7,"981.631.323.00",80.78,141129],
  },
  "603": { ...d3Controls,
    level: ["大灯照射距离调节控制单元",7,"991.618.321.04",null,null],
    servo: ["大灯照射距离调节马达",6,"991.631.327.02",237.74,48387],
  },
  "620": { ...d3Controls,
    level: ["大灯照射距离调节控制单元",7,"991.618.321.18",825.63,26127],
    servo: ["大灯照射距离调节马达",6,"991.631.327.03",237.74,48387],
  },
  "800": { ballast: ["大灯气体放电控制单元",8,"8K0.941.597.F",180.88,35495] },
} as const;

function lampUnit(key: string, fit: FrontFit) {
  const pr = fit.lampPr;
  if (!pr || pr === "-601,-603,-620" || !projectorBulb(fit)) return null;
  const units: Partial<Record<string, readonly [string,number,string,number,number] | readonly [string,number,string,null,null]>> = lampUnits[pr];
  return units[key.slice(0,-1)];
}

function lampControl(key: string, fit: FrontFit): Part | null {
  const pr = fit.lampPr, unit = lampUnit(key, fit);
  if (!pr || !unit) return null;
  const [label,pos,oem,eur,product] = unit;
  const row = { key, name: (key.endsWith("L") ? "左" : "右") + label, oem,
    figure: pr === "601" ? "905-001" : "905-002", pos, pr, finish: "" };
  return eur == null ? { ...row, eur, product: null, pricedAs: null }
    : { ...row, eur, product, pricedAs: key.startsWith("servo") ? "9P1941298" : oem.replaceAll(".", "") };
}

export function lampRegionAvailable(region: string, fit: FrontFit) {
  if (controlKeys.includes(region)) return !!lampUnit(region, fit);
  if (region.startsWith("project")) return projectorBulb(fit) !== null;
  return hasStandardLampInternals(fit) || !/^(seal|hood|high|flash)/.test(region);
}

export function frontLampPart(region: string, fit: FrontFit) {
  if (controlKeys.includes(region)) return lampControl(region, fit);
  if (region.startsWith("outer")) return frontIndex[fit.version === "spyder" ? "spyder" : "boxster"].rows
    .get("repeater" + region.slice(-1))?.find(row => matchesFit(row, fit)) ?? null;
  if (!/^(main|lower|seal|mount|hood|beam|turn|high|flash|vent|project)[LR]$/.test(region) || !lampRegionAvailable(region, fit)) return null;
  const side = region.endsWith("L") ? 0 : 1;
  if (region.startsWith("lower")) {
    if (!hasFrontDrl(fit)) return null;
    const rows = frontRows(fit, side ? "drlR" : "drlL");
    return rows.length === 1 ? rows[0] : null;
  }
  const figure = fit.version === "spyder" || fit.lampPr === "603" || fit.lampPr === "620" ? "905-002"
    : fit.lampPr === "601" ? "905-001" : fit.lampPr ? "905-000" : "905-000/001/002";
  if (region.startsWith("project")) {
    const bulb = projectorBulb(fit);
    if (!bulb || !fit.lampPr) return null;
    const oem = bulb === "H9" ? "999.631.143.90" : bulb === "DLS" ? "999.631.071.90" : "999.631.070.90";
    return { name: (side ? "右" : "左") + (bulb === "H9" ? "卤素灯泡 " : "气体放电灯泡 ") + bulb,
      oem, pos: 3, figure, pr: fit.lampPr, eur: null, pricedAs: oem.replaceAll(".", "") };
  }
  if (/^(high|flash)/.test(region)) {
    const high = region.startsWith("high"), oem = high ? "999.631.133.91" : "999.631.305.90";
    return { name: (side ? "右" : "左") + (high ? "远光灯泡 H7" : "前转向灯泡 HY21W"),
      oem, pos: high ? 4 : 5, figure, pr: fit.version === "spyder" ? "620" : "通用", eur: null, pricedAs: oem.replaceAll(".", "") };
  }
  const index = ["905-000","905-001","905-002"].indexOf(figure);
  if (/^(beam|turn|vent)/.test(region)) {
    const vent = region.startsWith("vent"), oem = vent ? "997.631.267.01" : "991.631.313.00";
    const pos = (vent ? [9,12,14] : [8,11,13])[index] ?? null;
    const label = vent ? "主大灯通风阀" : region.startsWith("beam") ? "远光灯防护盖" : "前转向灯防护盖";
    return { name: (side ? "右" : "左") + label, oem, pos, figure, pr: "通用", eur: null, pricedAs: oem.replaceAll(".", "") };
  }
  if (!region.startsWith("main")) {
    const mount = region.startsWith("mount"), hood = region.startsWith("hood");
    if (hood && !fit.lampPr) return null;
    const number = (mount ? 201 : hood ? 311 : 315) + side;
    const updated = hood ? fit.lampPr === "620" : !mount && fit.version === "spyder";
    const oem = "981.631." + number + (updated ? ".01" : ".00");
    const positions = hood ? [6, 9, 11] : [11, 14, 16];
    const pos = !hood && !mount ? 2 : positions[index] ?? null;
    return { name: (side ? "右" : "左") + "主大灯" + (mount ? "支座" : hood ? "后盖" : "密封件"),
      oem, pos, figure, pr: hood ? fit.lampPr : updated ? "620" : "通用", eur: null, pricedAs: oem.replaceAll(".", "") };
  }
  if (!fit.lampPr || !fit.lampTraffic) return null;
  const pairs: Record<string, string[]> = fit.version === "spyder" ? {
    "800": ["981.631.221.80", "981.631.222.80", "981.631.223.80", "981.631.224.80"],
    "620": ["981.631.261.01", "981.631.262.01", "981.631.263.01", "981.631.264.01"],
  } : {
    "-601,-603,-620": ["981.631.111.06", "981.631.112.06", "981.631.113.06", "981.631.114.06"],
    "601": ["981.631.221.04", "981.631.222.04", "981.631.223.04", "981.631.224.04"],
    "603": ["981.631.231.04", "981.631.232.04", "981.631.233.04", "981.631.234.04"],
    "620": ["981.631.261.00", "981.631.262.00", "981.631.263.00", "981.631.264.00"],
  };
  const oem = pairs[fit.lampPr]?.[side + (fit.lampTraffic === "492" ? 2 : 0)];
  return oem ? { name: (side ? "右" : "左") + (fit.lampPr === "620" || fit.lampPr === "800" ? "黑色主大灯" : "主大灯"),
    oem, pr: [fit.lampPr, fit.lampTraffic].join(","), eur: null, pricedAs: oem.replaceAll(".", ""),
    figure, pos: 1 } : null;
}

export function equipment(row: typeof catalog[number]) {
  const codes = row.pr.split(",").filter(Boolean);
  const labels: string[] = [];
  if (codes.includes("636") && codes.includes("638")) {
    labels.push("636 前后泊车辅助 / 638 含倒车影像");
  } else if (codes.includes("-636") && codes.includes("-638")) {
    labels.push("无前后泊车辅助（不含 636、638）");
  }
  const grouped = labels.length > 0;
  for (const code of codes) {
    const id = code.replace(/^-/, "");
    if (grouped && (id === "636" || id === "638")) continue;
    labels.push(code.startsWith("-") ? "不含 " + id + " " + prNames[id] : id + " " + prNames[id]);
  }
  if (row.figure === "32/14") labels.push("加装套件 32/14");
  if (row.oem === "4H0.919.275") labels.push("已停产");
  if (row.figure === "802-002" && row.finish === "OK1") labels.push("哑光黑");
  if (row.finish === "G2X" || row.finish === "G2L" && (row.figure === "802-002" || row.key === "tow")) labels.push("底漆");
  if (row.key === "holderR") labels.push("前泊车辅助");
  if (row.key === "accSensor") labels.push("含随附支架");
  if (row.key === "washerJet") labels.push("含喷嘴头");
  if (row.amberLens !== undefined && row.model === "981SP") {
    labels.push(row.amberLens ? "美规 · 琥珀灯罩" : "非美规 · 透明灯罩");
  } else if (row.amberLens !== undefined) {
    labels.push(row.amberLens ? "非美规（自定义）" : "美规（自定义）");
    if (row.key !== "sideBulb") labels.push(row.amberLens ? "琥珀灯罩 / 白色 3 W" : "透明灯罩 / 黄色 5 W");
  }
  if (["drlCap", "sideBulb", "sideSocket", "sideMount", "middleUpper", "middleLower"].includes(row.key) ||
    row.figure === "904-020") labels.push("左右通用，单件价");
  if (row.product === 74888 || row.product === 94491 || row.product === 141174 || row.product === 107043) labels.push("厂家参考价");
  if (row.key === "rearPdc" || row.key === "rearSeal") {
    const pair = row.pos === 15;
    if (row.pr === "635" || (row.pr === "638" && !pair)) labels.push("参考图号，适配待核");
    if (pair) labels.push("图列 2 件，位置待核");
  }
  if (row.key === "fanCap") labels.push("图列 1 件");
  if (row.key === "beam") labels.push("含吸能泡沫");
  return labels.join(" · ");
}

function tag(mesh: THREE.Mesh, key: string) {
  mesh.userData.front981 = frontPrefix + key;
}

type Distance = (p: THREE.Vector3) => number;
type Cut = [key: string, ...planes: Distance[]];
export function split(mesh: THREE.Mesh, fallback: string, cuts: Cut[], sport = false) {
  const geo = mesh.geometry, { position, normal, uv } = geo.attributes;
  if (!geo.index || !mesh.parent) return;
  const points = Array.from({length: position.count}, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
  const rear = fallback.startsWith("frame") ? ductVertices(points, geo.index) : null;
  const vertices = Array.from(position.array), normals = Array.from(normal.array), tex = uv ? Array.from(uv.array) : [];
  const groups = new Map<string, number[]>(), distances: number[] = [];
  const attributes = ([["position", vertices, 3], ["normal", normals, 3], ["uv", tex, 2]] as const).filter(([name]) => name !== "uv" || uv);
  const bounded = fallback === "cover" || fallback === "inletR";
  const regions = cuts.map(([key, ...planes]) => ({ key, planes, bounds: fallback === "rearCover" ? planes : bounded ? planes.slice(0,5) : [] }));
  function emit(key: string, face: number[]) {
    if (face.length < 3) return;
    const indices = groups.get(key) ?? [];
    for (let i = 2; i < face.length; i++) indices.push(face[0], face[i - 1], face[i]);
    groups.set(key, indices);
  }
  function cutFace(face: number[], step: number) {
    if (face.length < 3) return;
    skip: for (; step < regions.length; step++) {
      for (const plane of regions[step].bounds) {
        let i = 0;
        while (i < face.length && plane(points[face[i]]) < 0) i++;
        if (i === face.length) continue skip;
      }
      break;
    }
    if (step === regions.length) return emit(fallback, face);
    const { key, planes } = regions[step];
    for (const distance of planes) {
      let insideAll = true, outsideAll = true;
      for (let i = 0; i < face.length; i++) { const d = distances[i] = distance(points[face[i]]); insideAll &&= d >= 0; outsideAll &&= d <= 0; }
      if (insideAll) continue;
      if (outsideAll) return cutFace(face, step + 1);
      const inside: number[] = [], outside: number[] = [];
      for (let j = 0; j < face.length; j++) {
        const a = face[j], b = face[(j + 1) % face.length];
        const da = distances[j], db = distances[(j + 1) % face.length];
        if (da >= 0) inside.push(a);
        if (da <= 0) outside.push(a);
        if (da * db >= 0) continue;
        const t = da / (da - db), id = points.length;
        points.push(points[a].clone().lerp(points[b], t));
        for (const [, values, size] of attributes) {
          for (let k = 0; k < size; k++)
            values.push(THREE.MathUtils.lerp(values[a * size + k], values[b * size + k], t));
        }
        inside.push(id);
        outside.push(id);
      }
      cutFace(outside, step + 1);
      if (inside.length < 3) return;
      face = inside;
    }
    if (key !== "port") emit(key, face);
  }

  for (let i = 0; i < geo.index.count; i += 3) {
    const face = [geo.index.getX(i), geo.index.getX(i + 1), geo.index.getX(i + 2)];
    if (rear?.[face[0]]) emit("blank", face);
    else if (fallback === "centre" && face.every(k => Math.abs(points[k].x) < 0.192 &&
      points[k].y > 0.155) && (face.some(k => points[k].z < 2.075) ||
      face.every(k => points[k].z < 2.102))) emit("blank", face);
    else cutFace(face, 0);
  }
  if (!groups.has(fallback)) return;
  const remap = new Int32Array(points.length);
  for (const [key, indices] of groups) {
    const part = key === fallback ? mesh : mesh.clone(false);
    const unique: number[] = [];
    for (let j = 0; j < indices.length; j++) {
      const id = indices[j];
      if (!remap[id]) remap[id] = unique.push(id);
      indices[j] = remap[id] - 1;
    }
    part.geometry = new THREE.BufferGeometry();
    for (const [name, values, size] of attributes) {
      if (!values.length) continue;
      const buffer = new Float32Array(unique.length * size);
      let n = 0;
      for (const id of unique) for (let k = 0; k < size; k++) buffer[n++] = values[id * size + k];
      part.geometry.setAttribute(name, new THREE.BufferAttribute(buffer, size));
    }
    for (const id of unique) remap[id] = 0;
    part.geometry.setIndex(indices);
    part.geometry.normalizeNormals();
    if (sport) reshapeSportApron(part);
    if (key === "inletR" || key === "rearCover" || key === "caliper") continue;
    const patch = key === "parkFill" || key === "washerFill";
    if (patch) {
      part.userData.frontPatch = key === "parkFill" ? "park" : "washer";
      tag(part, "cover");
    } else if (key === "towSeam") {
      const local = part.matrixWorld.clone().invert();
      const pos = part.geometry.attributes.position;
      unique.forEach((id, i) => {
        const p = points[id].clone();
        const r = towRadius(p.x - towCentre.x, p.y - towCentre.y);
        p.z -= 0.0008 * THREE.MathUtils.clamp((0.0248 - r) / 0.0012, 0, 1);
        p.applyMatrix4(local);
        pos.setXYZ(i, p.x, p.y, p.z);
      });
      part.geometry.computeVertexNormals();
      tag(part, "cover");
      part.material = new THREE.MeshStandardMaterial({ color: 0x191818, roughness: 0.76 });
      part.userData.preserveGarageMaterial = true;
    } else if (key === "blank" || key === "bladeBack") {
      part.userData.frontBlank = true;
      if (fallback.startsWith("frame")) {
        part.userData.garagePartName = mesh.name;
        part.userData.grilleBack = "side";
      } else if (fallback === "centre") part.userData.grilleBack = "centre";
    } else tag(part, key === "chin" ? "cover" : key);
    if (part !== mesh) {
      part.name = patch || (fallback === "cover" && key === "blank") ? mesh.name : frontPrefix + key;
      if (key === "tow" || key === "chin") part.name += "__Car_Paint";
      mesh.parent.add(part);
    }
  }
  geo.dispose();
}

export function refine(mesh: THREE.Mesh, smooth = true) {
  const g = mesh.geometry, { position, normal, uv } = g.attributes;
  if (!g.index || !normal || !uv) return;
  const positions = Array.from(position.array), normals = Array.from(normal.array);
  const tex = Array.from(uv.array), triangles: number[] = [];
  const edges = new Map<number, number>();
  const a = new THREE.Vector3(), b = a.clone(), na = a.clone(), nb = a.clone(), shift = a.clone();
  const edgeKey = (i: number, j: number) => i < j ? i * position.count + j : j * position.count + i;
  const idx = g.index.array;
  for (let k = 0; k < idx.length; k += 3) {
    for (let j = 0; j < 3; j++) {
      const key = edgeKey(idx[k + j], idx[k + (j + 1) % 3]);
      edges.set(key, (edges.get(key) ?? 0) - 1);
    }
  }
  function midpoint(i: number, j: number) {
    const key = edgeKey(i, j), seen = edges.get(key)!;
    if (seen >= 0) return seen;
    const vertex = positions.length / 3;
    edges.set(key, vertex);
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, j).sub(a);
    na.fromBufferAttribute(normal, i);
    nb.fromBufferAttribute(normal, j);
    a.addScaledVector(b, 0.5);
    if (smooth && seen === -2 && na.dot(nb) > 0.68) {
      shift.copy(nb).multiplyScalar(b.dot(nb)).addScaledVector(na, -b.dot(na));
      a.add(shift.multiplyScalar(0.125).clampLength(0, Math.min(0.0012, b.length() * 0.065)));
    }
    positions.push(a.x, a.y, a.z);
    na.add(nb).normalize();
    normals.push(na.x, na.y, na.z);
    tex.push((uv.getX(i) + uv.getX(j)) / 2, (uv.getY(i) + uv.getY(j)) / 2);
    return vertex;
  }
  for (let k = 0; k < idx.length; k += 3) {
    const i = idx[k], j = idx[k + 1], l = idx[k + 2];
    const u = midpoint(i, j), v = midpoint(j, l), w = midpoint(l, i);
    triangles.push(i, u, w, u, j, v, w, v, l, u, v, w);
  }
  mesh.geometry = surface(positions, normals, tex).setIndex(triangles);
  g.dispose();
}

function subdivide(source: THREE.BufferGeometry, limit: number, depth: number) {
  const { position, normal, uv } = source.attributes, index = source.index;
  const points = Array.from({ length: depth + 3 }, () => new Float64Array(8));
  let size = index?.count ?? position.count, used = 0;
  let xyz = new Float32Array(size * 3), normals = new Float32Array(size * 3), tex = new Float32Array(size * 2);
  function grow(array: Float32Array) {
    const next = new Float32Array(array.length * 2);
    next.set(array);
    return next;
  }
  const max = limit * limit;
  function length2(a: Float64Array, b: Float64Array) {
    const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
    return x * x + y * y + z * z;
  }
  function emit(v: Float64Array) {
    if (used === size) {
      size *= 2;
      xyz = grow(xyz); normals = grow(normals); tex = grow(tex);
    }
    const i = used * 3, j = used++ * 2;
    xyz[i] = v[0]; xyz[i + 1] = v[1]; xyz[i + 2] = v[2];
    normals[i] = v[3]; normals[i + 1] = v[4]; normals[i + 2] = v[5];
    tex[j] = v[6]; tex[j + 1] = v[7];
  }
  function visit(a: Float64Array, b: Float64Array, c: Float64Array, level: number) {
    const ab = length2(a, b), bc = length2(b, c), ac = length2(a, c);
    const longest = Math.max(ab, bc, ac);
    if (level === depth || longest <= max) {
      emit(a); emit(b); emit(c);
      return;
    }
    const splitAB = ab === longest, splitBC = !splitAB && bc === longest;
    const mid = points[level + 3], x = splitBC ? b : a, y = splitAB ? b : c;
    for (let i = 0; i < mid.length; i++) mid[i] = x[i] + (y[i] - x[i]) * 0.5;
    if (splitAB) visit(a, mid, c, level + 1);
    else visit(a, b, mid, level + 1);
    if (splitBC) visit(mid, c, a, level + 1);
    else visit(mid, b, c, level + 1);
  }
  for (let i = 0, n = index?.count ?? position.count; i < n; i += 3) {
    for (let j = 0; j < 3; j++) {
      const k = index ? index.getX(i + j) : i + j, v = points[j];
      v[0] = position.getX(k); v[1] = position.getY(k); v[2] = position.getZ(k);
      v[3] = normal.getX(k); v[4] = normal.getY(k); v[5] = normal.getZ(k);
      v[6] = uv.getX(k); v[7] = uv.getY(k);
    }
    visit(points[0], points[1], points[2], 0);
  }
  source.dispose();
  return surface(xyz.subarray(0, used * 3), normals.subarray(0, used * 3), tex.subarray(0, used * 2));
}

function surface(xyz: ArrayLike<number>, normals: ArrayLike<number>, tex: ArrayLike<number>) {
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3))
    .setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
    .setAttribute("uv", new THREE.Float32BufferAttribute(tex, 2));
}

function deform(geometry: THREE.BufferGeometry, map: PanelPoint) {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = map(p.getX(i), p.getY(i), p.getZ(i));
    p.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

type Section = (u: number, angle: number, index: number) => [number, number, number];
export function loft(steps: number, segments: number, sample: Section, caps: boolean | number[] = true) {
  const xyz = new THREE.BufferAttribute(new Float32Array((steps + 1) * segments * 3), 3);
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * segments + j, b = i * segments + (j + 1) % segments;
      const [x, y, z] = sample(i / steps, j * Math.PI * 2 / segments, j);
      xyz.setXYZ(a, x, y, z);
      if (i > 0) indices.push(a - segments, b - segments, a, a, b - segments, b);
    }
  }
  const last = steps * segments;
  if (Array.isArray(caps)) {
    indices.push(...caps);
    for (let i = caps.length - 1; i >= 0; i--) indices.push(last + caps[i]);
  } else if (caps) {
    for (let j = 1; j < segments - 1; j++) indices.push(0, j + 1, j, last, last + j, last + j + 1);
  }
  const geo = new THREE.BufferGeometry().setAttribute("position", xyz).setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function sweepProfile(steps: number, profile: number[][],
  sample: (u: number, point: number[], index: number) => [number, number, number], clockwise = false) {
  const outline = profile.map(([x, y]) => new THREE.Vector2(x, y));
  const caps = THREE.ShapeUtils.triangulateShape(outline, []).flat();
  if (clockwise && !THREE.ShapeUtils.isClockWise(outline)) caps.reverse();
  return loft(steps, profile.length, (u, _, i) => sample(u, profile[i], i), caps);
}

export const signedPower = (value: number, p: number) => Math.sign(value) * Math.abs(value) ** p;

const centreSegments = 192;
const centreContour = Array.from({length: centreSegments}, (_, i) => {
  const angle = i * 2 * Math.PI / centreSegments;
  const a = Math.atan2(Math.sin(angle) ** 3, Math.cos(angle) ** 3);
  return [signedPower(Math.cos(a), 0.3), signedPower(Math.sin(a), 0.37)];
});

function centreFrame(kind: "plain" | "middle" | "radar") {
  const profile = [
    [360, 61, 2190], [358, 60, 2192], [355, 58, 2191], [354, 58, 2189],
    [353, 57, 2176], [352, 57, 2167],
  ];
  if (kind === "middle") {
    profile.push([350, 57, 2160], [351, 58, 2156], [355, 61, 2156], [356, 61, 2168], [360, 61, 2190]);
  } else {
    profile.push([350, 57, 2161], [346, 56, 2156], [338, 55, 2152], [330, 55, 2151]);
  }
  const steps = 20;
  const rings = profile.map(([w, h, depth]) => Array.from({ length: centreSegments }, (_, i) => {
    const [u, v] = centreContour[i];
    const x = (w - 29 * v) * u;
    return [x, 214 + h * v, depth - 0.0004 * x * x];
  }));
  if (kind !== "middle") {
    const start = rings[rings.length - 1];
    const radar = kind === "radar";
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      rings.push(start.map(([sx, sy], i) => {
        const [u, v] = centreContour[i];
        const x = THREE.MathUtils.lerp(sx, radar ? 107 * signedPower(u, 0.58) : 0, t);
        const y = THREE.MathUtils.lerp(sy, radar ? 215 + 53 * signedPower(v, 0.55) : 214, t);
        const edge = (x / (330 - 29 * (y - 214) / 55)) ** 8 + ((y - 214) / 55) ** 6;
        const z = 2140 - 0.0004 * x * x + (radar ? 7 + 4 * (1 - t) ** 2 : 11 * edge);
        return [x, y, z];
      }));
    }
    if (radar) {
      const aperture = rings[rings.length - 1];
      for (const [scale, dz] of [[0.996, -1], [0.996, -7], [1.013, -7], [1.013, -2.5]]) {
        rings.push(aperture.map(([x, y, z]) => [x * scale, 215 + (y - 215) * scale, z + dz]));
      }
    }
    for (const ring of rings.slice(0, profile.length + steps - (radar ? 1 : 0)).reverse()) {
      rings.push(ring.map(([x, y, z]) => [x, y, z - 2.5]));
    }
    rings.push(rings[0]);
  }
  return loft(rings.length - 1, centreSegments, (u, a) => {
    const ring = rings[Math.round(u * (rings.length - 1))];
    const [x, y, z] = ring[Math.round(a * centreSegments / (2 * Math.PI))];
    return [x / 1000, y / 1000, z / 1000];
  }, false);
}

function distanceTrim() {
  const trim = new THREE.Shape();
  trim.moveTo(-119, 269.4);
  trim.bezierCurveTo(-119, 242, -115, 202, -111, 189);
  trim.quadraticCurveTo(-105, 157, -73, 159.3);
  trim.lineTo(73, 159.3);
  trim.quadraticCurveTo(105, 157, 111, 189);
  trim.bezierCurveTo(115, 202, 119, 242, 119, 269.4);
  trim.lineTo(91, 269.4);
  trim.lineTo(89, 197);
  trim.quadraticCurveTo(88, 173, 68, 173);
  trim.lineTo(-68, 173);
  trim.quadraticCurveTo(-88, 173, -89, 197);
  trim.lineTo(-91, 269.4);
  trim.closePath();
  const plate = new THREE.ExtrudeGeometry(trim, { depth: 6, bevelThickness: 1.4, bevelSize: 1.3,
    bevelSegments: 4, curveSegments: 14 });
  return deform(subdivide(plate, 11, 9), (x, y, depth) => {
    const z = 2157 - 0.00008 * x * x + 0.0007 * (y - 215) ** 2;
    return [x / 1000, y / 1000, (z + depth) / 1000];
  });
}

// PET 802-000 #28 → 105-017 #3.
function centreDuct() {
  const sections = [
    [0.19, 0.109, 0], [0.192, 0.108, 0.025], [0.196, 0.107, 0.05],
    [0.212, 0.1, 0.16], [0.245, 0.089, 0.36],
    [0.314, 0.064, 0.79], [0.344, 0.055, 0.94], [0.351, 0.058, 1],
    [0.355, 0.061, 1], [0.357, 0.064, 0.97], [0.357, 0.065, 0.89],
  ];
  return loft(sections.length - 1, centreSegments, (u, _, i) => {
    const [w, h, t] = sections[Math.round(u * (sections.length - 1))];
    if (u === 0) return centreOutlet("boxster", i);
    const [lateral, v] = centreContour[i];
    const x = (w - 0.029 * v * t) * lateral;
    const rise = THREE.MathUtils.smoothstep(t, 0, 0.05) * (1 - THREE.MathUtils.smoothstep(t, 0.05, 0.75));
    const y = 0.214 + h * v + 0.032 * Math.max(0, -v) * rise;
    return [x, y, THREE.MathUtils.lerp(2.044 - 0.23 * (y - 0.211), 2.156 - 0.4 * x * x, t)];
  }, false);
}

export function roundedPath(path: THREE.Path, x: number, y: number, w: number, h: number, r: number) {
  const l = x - w / 2, b = y - h / 2, t = y + h / 2, right = x + w / 2;
  path.moveTo(l + r, b);
  path.lineTo(right - r, b); path.quadraticCurveTo(right, b, right, b + r);
  path.lineTo(right, t - r); path.quadraticCurveTo(right, t, right - r, t);
  path.lineTo(l + r, t); path.quadraticCurveTo(l, t, l, t - r);
  path.lineTo(l, b + r); path.quadraticCurveTo(l, b, l + r, b);
  path.closePath();
}

function addHole(profile: THREE.Shape, x: number, y: number,
  ...dims: [radius: number] | [width: number, height: number, radius: number]) {
  const path = new THREE.Path();
  if (dims.length === 1) path.absarc(x, y, dims[0], 0, Math.PI * 2, true);
  else roundedPath(path, x, y, ...dims);
  profile.holes.push(path);
}

export function piercedPlate(w: number, h: number, depth: number, radius: number, holes: number[][],
  windows: number[][] = [], curveSegments = 8) {
  const profile = new THREE.Shape();
  roundedPath(profile, 0, 0, w, h, radius);
  for (const [x, y, r] of holes) addHole(profile, x, y, r);
  for (const [x, y, width, height, r] of windows) addHole(profile, x, y, width, height, r);
  return new THREE.ExtrudeGeometry(profile, { depth, bevelThickness: 0.00045, bevelSize: 0.00035,
    bevelSegments: Math.ceil(curveSegments/4), curveSegments });
}

type AddMesh = (key: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, color: number) => THREE.Mesh;

const distanceSeats = [[-0.034, -0.038, 0.004], [0.034, -0.038, 0.004], [0.034, 0.038, 0.004]];

const railUnderside = 0.352;
const carrierAxis = 0.05;

function carrierFold() {
  const edge = new THREE.Shape();
  edge.moveTo(-2.066, 0.177);
  edge.lineTo(-2.066, 0.259);
  edge.bezierCurveTo(-2.066, 0.279, -2.024, 0.313, -2.024, 0.34);
  edge.lineTo(-2.024, railUnderside - 0.001);
  edge.lineTo(-2.048, railUnderside - 0.001);
  edge.lineTo(-2.048, 0.342);
  edge.bezierCurveTo(-2.048, 0.325, -2.08, 0.29, -2.08, 0.263);
  edge.lineTo(-2.08, 0.184);
  edge.quadraticCurveTo(-2.08, 0.177, -2.073, 0.177);
  edge.closePath();
  addHole(edge, -2.073, 0.226, 0.008, 0.019, 0.003);
  return new THREE.ExtrudeGeometry(edge, {depth: 0.002, bevelEnabled: false, curveSegments: 20})
    .translate(0, 0, -0.001).rotateY(Math.PI / 2);
}

function carrierLanding(sign: number) {
  const tab = new THREE.Shape();
  tab.moveTo(0, -0.012);
  tab.lineTo(0.021, -0.012);
  tab.absarc(0.021, 0, 0.012, -Math.PI / 2, Math.PI / 2, false);
  tab.lineTo(0, 0.012);
  tab.closePath();
  addHole(tab, 0.02, 0, 0.004);
  return new THREE.ExtrudeGeometry(tab, {depth: 0.002, bevelEnabled: false, curveSegments: 24})
    .rotateX(-Math.PI / 2).rotateY(sign > 0 ? 0 : Math.PI);
}

// PET 901-004: #36 → #30 → #34 → #33.
function addAccSupports(add: AddMesh) {
  const stamp = 0x22252a, black = 0x181b1e;
  function place(key: string, geometry: THREE.BufferGeometry, x: number, y: number, z: number,
    color: number, middle?: boolean) {
    const m = add(key, geometry, x, y, z, color);
    m.userData.fit = middle === undefined ? { acc: true } : { acc: true, middle };
    return m;
  }
  const bracket = new THREE.Shape();
  bracket.moveTo(-0.051, 0.059);
  bracket.lineTo(-0.025, 0.043);
  bracket.lineTo(0.025, 0.043);
  bracket.lineTo(0.051, 0.059);
  for (const sign of [1, -1]) {
    const outline = (x: number, y: number) => bracket.lineTo(x * sign, 0.002 + sign * y);
    outline(0.051, 0.009);
    outline(0.036, 0.009);
    bracket.bezierCurveTo(0.022 * sign, 0.002 + sign * 0.009, 0.022 * sign, 0.002 - sign * 0.009,
      0.036 * sign, 0.002 - sign * 0.009);
    outline(0.051, -0.009);
    if (sign > 0) {
      bracket.lineTo(0.051, -0.034);
      bracket.quadraticCurveTo(0.051, -0.052, 0.035, -0.052);
      bracket.lineTo(-0.035, -0.052);
      bracket.quadraticCurveTo(-0.051, -0.052, -0.051, -0.034);
    }
  }
  bracket.closePath();
  for (const [x, y] of distanceSeats) {
    const hole = new THREE.Path();
    for (let j = 0; j < 36; j++) {
      const a = j * Math.PI / 18;
      const r = j % 12 < 5 ? 0.009 : 0.007;
      if (j === 0) hole.moveTo(x + r, y);
      else hole.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
    }
    hole.closePath();
    bracket.holes.push(hole);
  }
  addHole(bracket, 0, -0.02, 0.061, 0.014, 0.003);
  place("accCarrier", new THREE.ExtrudeGeometry(bracket, { depth: 0.0025, bevelThickness: 0.00045,
    bevelSize: 0.0003, bevelSegments: 2, curveSegments: 12 }), 0, 0.214, 2.064, stamp);
  place("accCarrier", new RoundedBoxGeometry(0.046, 0.002, 0.016, 2, 0.0008), 0, 0.257, 2.058, stamp);
  place("accMount", piercedPlate(0.104, 0.1, 0.003, 0.012, distanceSeats,
    [[0, 0.001, 0.055, 0.069, 0.008]]), 0, 0.214, 2.081, 0x303339);
  for (const sign of [-1, 1]) {
    const x = sign * 0.052;
    place("accCarrier", carrierFold(), sign * carrierAxis, 0, 0, stamp);
    place("accCarrier", carrierLanding(sign), sign * (carrierAxis - 0.001), railUnderside - 0.002, 2.036, stamp);
    place("accCarrier", piercedPlate(0.012, 0.015, 0.002, 0.003, [[0, 0, 0.0025]]),
      sign * 0.057, 0.221, 2.075, stamp);
    place("accMount", piercedPlate(0.024, 0.082, 0.003, 0.004, [[0, -0.029, 0.003], [0, 0.029, 0.003]]),
      x, 0.214, 2.094, 0x32383c).rotation.y = sign * Math.PI / 2;
    for (const y of [0.19, 0.25]) {
      const socket = piercedPlate(0.005, 0.01, 0.037, 0.001, [], [[0, 0, 0.0025, 0.006, 0.0008]]);
      place("accSleeve", socket, sign * 0.0585, y, 2.09, black, true);
    }
    for (const y of [0.18, 0.208, 0.229, 0.239]) {
      place("accSleeve", new RoundedBoxGeometry(0.0024, 0.002, 0.028, 2, 0.0006),
        sign * 0.057, y, 2.109, 0x212326, true);
    }
    place("accSleeve", new RoundedBoxGeometry(0.013, 0.0025, 0.036, 2, 0.001),
      sign * 0.055, 0.268, 2.1085, black, true);
  }
  for (const [x, y] of distanceSeats) {
    const post = [[4, 0], [9.5, 0], [9.5, 1.5], [6.6, 2], [6, 13.6], [4, 13.6], [4, 0]];
    const boss = new THREE.LatheGeometry(post.map(([r, h]) => new THREE.Vector2(r / 1000, h / 1000)), 36);
    place("accMount", boss, x, 0.214 + y, 2.06695, 0x373b3e).rotation.x = Math.PI / 2;
  }
  const shroud = (key: string, width: number, z: number, depth: number) => {
    const outline = new THREE.Shape();
    const sleeve = key === "accSleeve";
    const top = sleeve ? 0.054 : 0.051;
    const bottom = sleeve ? -0.0525 : -0.05;
    const radius = sleeve ? 0.014 : 0.021;
    const contour = (w: number, h: number, direction: number) => {
      outline.lineTo(-w * direction, h + radius);
      outline.quadraticCurveTo(-w * direction, h, (radius - w) * direction, h);
      outline.lineTo((w - radius) * direction, h);
      outline.quadraticCurveTo(w * direction, h, w * direction, h + radius);
      outline.lineTo(w * direction, top);
    };
    outline.moveTo(-width, top);
    contour(width, bottom, 1);
    outline.lineTo(width - 0.003, top);
    contour(width - 0.003, bottom + 0.003, -1);
    outline.closePath();
    place(key, new THREE.ExtrudeGeometry(outline, { depth, bevelThickness: 0.00045, bevelSize: 0.00035,
      bevelSegments: 2, curveSegments: 14 }), 0, 0.215, z, black, true);
  };
  shroud("accSleeve", 0.061, 2.09, 0.037);
  shroud("accBezel", 0.065, 2.128, 0.019);
  for (const middle of [false, true]) {
    const face = middle ? 2.138 : 2.144;
    const blank = piercedPlate(middle ? 0.126 : 0.176, middle ? 0.099 : 0.096, 0.006,
      middle ? 0.021 : 0.018, [[0, -0.002, 0.04]]);
    const panel = middle ? blank : subdivide(blank, 0.01, 10);
    if (!middle) {
      const {position: p, normal} = panel.attributes;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        const fall = THREE.MathUtils.smoothstep(Math.abs(x), 0.041, 0.089);
        p.setXYZ(i, x, y - Math.max(0, y) * 0.13 * fall, p.getZ(i) - 0.003 * fall);
        const t = THREE.MathUtils.clamp((Math.abs(x) - 0.041) / 0.048, 0, 1);
        const slope = Math.sign(x) * 0.003 * 6 * t * (1 - t) / 0.048;
        normal.setX(i, normal.getX(i) + normal.getZ(i) * slope);
      }
      panel.normalizeNormals();
    }
    place("accBezel", panel, 0, 0.217, face, black, middle);
    place("accBezel", new THREE.TorusGeometry(0.0415, 0.0018, 12, 72), 0, 0.215, face + 0.006, 0x111316, middle);
    place("accBezel", new THREE.CylinderGeometry(0.04, 0.041, face - 2.128, 72, 1, true),
      0, 0.215, (face + 2.128) / 2, 0x0e1013, middle).rotation.x = Math.PI / 2;
    if (!middle) for (const sign of [-1, 1]) {
      const wall = piercedPlate(0.042, 0.071, 0.002, 0.004, [],
        [[-0.011, 0.009, 0.008, 0.012, 0.001]]);
      place("accBezel", wall, sign * 0.057, 0.217, 2.122, black, false).rotation.y = sign * Math.PI / 2;
      for (const y of [0.195, 0.217, 0.239]) {
        const rib = new THREE.Shape();
        rib.moveTo(0, 0);
        rib.lineTo(0.02, 0);
        rib.lineTo(0, 0.025);
        rib.closePath();
        const gusset = new THREE.ExtrudeGeometry(rib, {depth: 0.002, bevelEnabled: false});
        place("accBezel", gusset.rotateX(-Math.PI / 2).rotateZ(sign > 0 ? 0 : Math.PI),
          sign * 0.059, y, 2.141, black, false);
      }
    }
  }
}

function addDistanceUnit(add: AddMesh) {
  const graphite = 0x202326;
  const body = (g: THREE.BufferGeometry, x: number, y: number, z: number, color = graphite) =>
    add("accSensor", g, x, y, z, color);
  const shell = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 4, r);
  const y = 0.215;
  body(shell(0.078, 0.073, 0.034, 0.006), 0, y, 2.10145, 0x414549);
  body(shell(0.085, 0.081, 0.009, 0.004), 0, y, 2.115, 0x777d80);
  body(shell(0.082, 0.078, 0.009, 0.004), 0, y, 2.122);
  for (const sign of [-1, 1]) {
    for (let i = -2; i <= 2; i++)
      body(shell(0.004, 0.003, 0.022, 0.001), sign * 0.039, y + 0.01 * i, 2.101);
  }
  for (const [x, dy, r] of distanceSeats) {
    body(piercedPlate(0.019, 0.018, 0.007, 0.006, [[0, 0, r]]), x, 0.214 + dy, 2.0849, 0x686e74);
  }
  body(shell(0.035, 0.008, 0.019, 0.003), 0, 0.253, 2.097);
  body(piercedPlate(0.031, 0.015, 0.015, 0.003, [], [[0, 0, 0.026, 0.01, 0.002]]),
    0, 0.257, 2.097).rotation.x = -Math.PI / 2;
  body(shell(0.012, 0.006, 0.003, 0.001), 0, 0.265, 2.105);
  for (const [r, z, color] of [[0.036, 2.129, 0x101112], [0.033, 2.132, 0x33373a]]) {
    body(new THREE.TorusGeometry(r, 0.0016, 16, 72), 0, y, z, color);
  }
  body(new THREE.CylinderGeometry(0.037, 0.038, 0.007, 72), 0, y, 2.128, 0x0d1012)
    .rotation.x = Math.PI / 2;
  const dome = new THREE.SphereGeometry(0.033, 72, 36, 0, Math.PI);
  dome.scale(1, 1, 0.87);
  const lens = body(dome, 0, y, 2.131, 0x06090e);
  const finish = lens.material as THREE.MeshPhysicalMaterial;
  finish.roughness = 0.15;
  finish.clearcoat = 0.78;
  finish.clearcoatRoughness = 0.12;
  finish.envMapIntensity = 0.68;
  finish.specularIntensity = 0.65;
}

const towCentre = new THREE.Vector3(-0.354, 0.371, 2.172);
const towPitch = Math.PI / 32;

function towRadius(x: number, y: number) {
  const a = Math.round(Math.atan2(y, x) / towPitch) * towPitch;
  return x * Math.cos(a) + y * Math.sin(a);
}

function roundCut(key: string, r: number, depth: Distance, x: Distance, y: Distance): Cut {
  const clip: Cut = [key, depth, p => r - x(p), p => r + x(p), p => r - y(p), p => r + y(p)];
  for (let i = 1; i < 40; i++) {
    if (i % 10 === 0) continue;
    const angle = i * Math.PI / 20;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    clip.push((p: THREE.Vector3) => r - x(p) * dx - y(p) * dy);
  }
  return clip;
}

function skinCuts(): Cut[] {
  const cuts: Cut[] = [];
  for (const [key, radius] of [["tow", 0.0236], ["towSeam", 0.0248]] as const) {
    const clip: Cut = [key, p => p.z - 2.13, p => p.x + 0.38, p => -0.328 - p.x,
      p => p.y - 0.345, p => 0.397 - p.y];
    for (let i = 0; i < 64; i++) {
      const a = i * towPitch, dx = Math.cos(a), dy = Math.sin(a);
      clip.push((p: THREE.Vector3) => radius - (p.x - towCentre.x) * dx - (p.y - towCentre.y) * dy);
    }
    cuts.push(clip);
  }
  for (const sign of [-1, 1]) {
    const nozzleX = sign === 1 ? 0.632 : -0.628;
    for (const washer of [true, false]) {
      const axis = washer ? "z" : "y";
      const x = washer ? nozzleX : sign * 0.301;
      const y = washer ? 1.939 : 0.35;
      const r = washer ? 0.0104 : 0.0115;
      cuts.push(roundCut(washer ? "washerFill" : "parkFill", r,
        p => washer ? p.y - 0.45 : p.z - 2.16, p => p.x - x, p => p[axis] - y));
    }
  }
  return cuts;
}

function ductVertices(points: THREE.Vector3[], index: THREE.BufferAttribute) {
  const ids = points.map(p => [p.x, p.y, p.z].map(n => Math.round(n * 10000)).join(":"));
  const neighbours = new Map<string, string[]>();
  for (let i = 0; i < index.count; i++) {
    const start = i - i % 3;
    const a = ids[index.getX(i)], b = ids[index.getX(start + (i + 1) % 3)];
    const links = neighbours.get(a) ?? [];
    links.push(b);
    neighbours.set(a, links);
  }
  const rear = new Set(ids.filter((_, i) => points[i].z < 1.8));
  for (const p of rear) for (const next of neighbours.get(p) ?? []) rear.add(next);
  return ids.map(id => rear.has(id));
}

const outerSensorYaw = 0.63;
const parkSeat = { across: -5.5, rise: -3.2 };
const outerSensorX = (sign: number) => sign > 0 ? 0.718 : -0.715;

function addIntakeInsert(add: AddMesh, side: string, sign: number) {
  const plane = new THREE.Matrix4().set(
    1, 0, 0, 0,
    0, 1, 0, 0,
    0.13, 0.106, 1, -48 - 0.106 * 216,
    0, 0, 0, 1);
  for (const park of [false, true]) {
    const outline = new THREE.Shape();
    outline.moveTo(-123, 178);
    outline.quadraticCurveTo(-123, 176, -119, 176);
    outline.lineTo(-34, 176);
    outline.bezierCurveTo(22, 178, 40, 190, 40, 222);
    outline.bezierCurveTo(40, 245, 34, 283, 26, 303);
    outline.quadraticCurveTo(21, 320, 5, 320);
    outline.lineTo(-119, 315);
    outline.quadraticCurveTo(-123, 315, -123, 311);
    outline.closePath();
    if (park) {
      const port = new THREE.Path();
      const { across: x, rise: y } = parkSeat;
      port.moveTo(x - 32, y + 298);
      port.quadraticCurveTo(x - 32, y + 284, x - 17, y + 284);
      port.lineTo(x + 5, y + 284);
      port.bezierCurveTo(x + 24, y + 284, x + 24, y + 316, x + 5, y + 316);
      port.lineTo(x - 13, y + 316);
      port.lineTo(x - 16, y + 313);
      port.lineTo(x - 24, y + 313);
      port.quadraticCurveTo(x - 32, y + 313, x - 32, y + 304);
      port.closePath();
      outline.holes.push(port);
    }
    const pieces: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(outline, {
      depth: 2.2, bevelSize: 0.45, bevelThickness: 0.45, bevelSegments: 2, curveSegments: 12,
    }).translate(0, 0, -2.2)];
    const rim = outline.getSpacedPoints(224), tangent = new THREE.Vector2();
    pieces.push(loft(224, 12, (u, a) => {
      const i = Math.round(u * 224);
      tangent.subVectors(rim[(i + 1) % 224], rim[(i + 223) % 224]).normalize();
      const width = 1.15 * signedPower(Math.cos(a), 0.45);
      return [rim[i].x - tangent.y * width, rim[i].y + tangent.x * width,
        0.75 + 2.55 * signedPower(Math.sin(a), 0.42) - 2 * THREE.MathUtils.smoothstep(rim[i].y, 311, 317)];
    }, false));
    for (let i = 0; i < 21; i++) {
      const y = 181 + i * 6.45;
      const edge = rim.find(p => p.y >= y - 2)!;
      const end = park && y > 278 + parkSeat.rise ? parkSeat.across - 37 : edge.x - 5;
      pieces.push(loft(10, 12, (u, a) => {
        const depth = signedPower(Math.sin(a), 0.44);
        const taper = THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, 0.08);
        return [THREE.MathUtils.lerp(-121, end, u), y + 1.1 * Math.cos(a) - 0.78 * depth,
          -0.25 + (1 + depth) * (1.25 + taper)];
      }));
    }
    for (const [q, y] of [[-115, 197], [-115, 289], [24, 239]]) {
      const lug = piercedPlate(0.016, 0.018, 0.002, 0.003, [], [[0.002, 0, 0.006, 0.01, 0.001]]);
      pieces.push(lug.scale(1000, 1000, 1000).rotateY(Math.PI / 2).translate(q, y, -9));
    }
    const toPanel = plane.clone().invert();
    pieces.push(loft(7, 4, (u, a) => {
      const i = 160 + Math.round(u * 7);
      const [x, y, z] = intakeMouth(false, sign, i, -1, 7);
      const p = new THREE.Vector3(sign * (x - outerSensorX(sign)), y, z - 1.978)
        .multiplyScalar(1000).applyAxisAngle(new THREE.Vector3(0, 1, 0), -outerSensorYaw).applyMatrix4(toPanel);
      const front = a < Math.PI;
      return a === 0 || a > Math.PI ? [p.x, p.y + (front ? 0 : 1), p.z - (front ? 0 : 1.6)]
        : [p.x, 177, front ? 0 : -1.6];
    }));
    for (const piece of pieces) {
      piece.deleteAttribute("uv");
      if (!piece.index) piece.setIndex(Array.from({ length: piece.attributes.position.count }, (_, i) => i));
    }
    const mesh = mergeGeometries(pieces);
    mesh.applyMatrix4(plane).rotateY(outerSensorYaw).scale(sign / 1000, 0.001, 0.001);
    const panel = add("insert" + side, mesh, outerSensorX(sign), 0, 1.978, 0x151617);
    panel.userData.fit = { park };
    for (const piece of pieces) piece.dispose();
  }
}

const frontPaint = "Exterior__front-bumper__SM_FrontKit_0000003_MAT_718_Car_Paint_Base_00076_0__part_";
const paintLayer = (n: string) => frontPaint + n + "__Car_Paint";
export const parkSeals = new Map([[paintLayer("008"), "右"], [paintLayer("011"), "左"]]);

function addParkingAid(add: AddMesh, side: string, sign: number, outer: boolean, sport = false) {
  const sensor = outer ? "sensorOuter" : "sensorInner";
  const holder = sport ? "insert" + side : "holder" + side;
  const trim = sport ? holder : "bezel" + side;
  const origin = new THREE.Vector3(outer ? outerSensorX(sign) : sign * 0.301,
    outer ? 0.301 : 0.35, outer ? 1.978 : sign > 0 ? 2.187 : 2.186);
  const yaw = sign * (outer ? outerSensorYaw : 0.22);
  const up = new THREE.Vector3(0, 1, 0);
  if (outer && !sport) {
    origin.add(new THREE.Vector3(sign * parkSeat.across, parkSeat.rise, 0).applyAxisAngle(up, yaw).multiplyScalar(0.001));
  }
  const place = (key: string, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, color = 0x222426) => {
    const p = new THREE.Vector3(sign * x, y, z).applyAxisAngle(up, yaw).add(origin);
    const part = add(key, g, p.x, p.y, p.z, color);
    part.rotation.y = yaw;
    if (sport && key === holder) part.userData.fit = { park: true };
    return part;
  };
  const turn = (key: string, profile: number[][], color: number) => {
    const section = profile.map(([r, z]) => new THREE.Vector2(r, z));
    return place(key, new THREE.LatheGeometry(section, 56).rotateX(Math.PI / 2), 0, 0, 0, color);
  };
  const box = (w: number, h: number, d: number, r = 0.001) => new RoundedBoxGeometry(w, h, d, 2, r);
  const tip = place(sensor, new THREE.CylinderGeometry(0.0089, 0.009, 0.007, 56).rotateX(Math.PI / 2),
    0, 0, -0.0043, 0x25272a);
  tip.userData.frontTip = true;
  if (!outer) tip.name = "Front981__PdcFace__Car_Paint";
  const seal = turn("ring", [[0.009, -0.006], [0.009, -0.0008], [0.0093, -0.0001], [0.0104, 0],
    [0.0111, -0.0005], [0.0112, -0.002], [0.0106, -0.0025], [0.0106, -0.006], [0.009, -0.006]], 0x17191b);
  if (!outer) seal.userData.exteriorGrille = paintLayer(sign > 0 ? "011" : "008");
  place(sensor, new THREE.CylinderGeometry(0.0122, 0.0122, 0.0025, 48).rotateX(Math.PI / 2),
    0, 0, -0.0085, 0x96989a);
  place(sensor, box(0.022, 0.022, 0.02, 0.006), 0, 0, -0.019, 0x33363a);
  place(sensor, box(0.0228, 0.0228, 0.003, 0.004), 0, 0, -0.027, 0x191b1d);
  for (const edge of [-1, 1])
    place(sensor, box(0.002, 0.011, 0.014), edge * 0.011, 0, -0.017, 0x484c50);
  const offset = outer ? -0.016 : 0;
  if (outer) place(sensor, box(0.024, 0.013, 0.011, 0.003), -0.006, 0, -0.031);
  place(sensor, box(0.018, 0.013, 0.01, 0.003), offset, 0, -0.033);
  place(sensor, piercedPlate(0.018, 0.013, 0.014, 0.004, [], [[0, 0, 0.014, 0.009, 0.002]]),
    offset, 0, -0.051, 0x303337);
  place(sensor, box(0.006, 0.002, 0.007), offset, 0.007, -0.044, 0x393c40);
  for (const i of [-1, 0, 1])
    place(sensor, box(0.0011, 0.0007, 0.01, 0.0002), offset + i * 0.004, 0, -0.043, 0x85827b);
  if (!outer) return;
  if (sport) {
    for (const park of [false, true]) {
      const cap = piercedPlate(0.082, 0.054, 0.003, 0.009, park ? [[sign * 0.014,0,0.014]] : []);
      place(trim, cap, -0.014, 0, -0.004).userData.fit = { park };
    }
  }

  const plate = new THREE.Shape();
  plate.moveTo(-0.039, 0.018);
  plate.lineTo(0.02, 0.018);
  plate.lineTo(0.02, -0.018);
  plate.lineTo(-0.024, -0.018);
  plate.lineTo(-0.039, 0.012);
  plate.closePath();
  addHole(plate, 0, 0, 0.013);
  for (const [x, y, w, h] of [[-0.021, -0.001, 0.012, 0.018], [-0.032, 0.012, 0.006, 0.005],
    [0.016, 0.001, 0.003, 0.012]]) {
    addHole(plate, x, y, w, h, 0.0013);
  }
  const base = new THREE.ExtrudeGeometry(plate, { depth: 0.002, bevelThickness: 0.0003,
    bevelSize: 0.00025, bevelSegments: 2, curveSegments: 16 });
  place(holder, base.scale(sign, 1, 1), 0, 0, -0.02);
  place(holder, box(0.059, 0.005, 0.022), -0.0095, 0.019, -0.021);
  turn(holder, [[0.0128, -0.011], [0.014, -0.011], [0.0145, -0.012],
    [0.0145, -0.022], [0.0128, -0.022], [0.0128, -0.011]], 0x1b1d1f);
  for (const edge of [-1, 1]) {
    place(holder, piercedPlate(0.009, 0.014, 0.0017, 0.001, [], [[0, -0.003, 0.005, 0.003, 0.0007]])
      .rotateX(edge * Math.PI / 2), 0, edge * 0.014, -0.028);
    place(holder, box(0.002, 0.005, 0.011), edge * 0.014, 0, -0.016);
  }
  turn(trim, [[0.0113, -0.007], [0.0113, 0], [0.0119, 0.0007], [0.014, 0.0007],
    [0.0147, 0.0003], [0.0151, -0.0008], [0.0168, -0.014], [0.0154, -0.014],
    [0.014, -0.003], [0.0126, -0.003], [0.0126, -0.007], [0.0113, -0.007]], 0x25282b);
  for (const edge of [-1, 1]) {
    const skirt = new THREE.CylinderGeometry(0.0166, 0.018, 0.008, 22, 1, true,
      edge === 1 ? 0.38 : Math.PI + 0.38, Math.PI - 0.76);
    place(trim, skirt.rotateX(Math.PI / 2), 0, 0, -0.018);
    place(trim, box(0.0017, 0.005, 0.018, 0.0006), edge * 0.016, 0, -0.01);
  }
}

const repeaterOutline = [
  [1554, 451], [1552, 448], [1577, 407], [1581, 404], [1640, 404], [1665, 406],
  [1688, 411], [1707, 417], [1724, 426], [1740, 438], [1753, 447], [1752, 451],
];

function addSideRepeater(add: AddMesh, side: string, sign: number, spyder = false) {
  const key = "repeater" + side;
  const skin = [
    [879, 878.4, 877.8, 876.7, 872.4, 868.1, 863.9, 859.6, 855.3, 851.1, 846.8, 842.2],
    [879.4, 878.7, 878, 874.8, 870.1, 865.6, 861, 856.4, 851.8, 846.9, 841.8, 837],
    [879.5, 878.8, 877, 871.6, 866.2, 861, 855.7, 850.3, 844.6, 838.5, 832.2, 825.6],
  ];
  const face = (z: number, y: number) => {
    const u = (z - 1550) / 20, i = Math.floor(u), v = (y - 427) / 24;
    const x = (row: number) => THREE.MathUtils.lerp(skin[row][i], skin[row][i + 1], u - i);
    return x(1) + v * 0.5 * (x(2) - x(0) + v * (x(0) + x(2) - 2 * x(1)));
  };
  const marker = (z: number, y: number, depth: number): [number, number, number] => [
    (1.72 + sign * (face(z, y) - 1.72 + depth)) / 1000,
    0.4895 + (y - 404) * 0.00094, 1.476 + (z - 1552) * 0.00091,
  ];
  const bend = (g: THREE.BufferGeometry, color: number, part = key) => {
    deform(g, marker);
    return add(part, g, 0, 0, 0, color);
  };
  const outline = (inset: number, path: THREE.Path) => {
    repeaterOutline.forEach(([z, y], i) => {
      const a = THREE.MathUtils.lerp(z, 1634, inset / 106);
      const b = THREE.MathUtils.lerp(y, 427, inset / 25);
      if (i === 0) path.moveTo(a, b);
      else path.lineTo(a, b);
    });
    path.closePath();
  };
  const layer = (inset: number, inside: number | null, depth: number, thick: number, color: number, part = key) => {
    const path = new THREE.Shape();
    outline(inset, path);
    if (inside !== null) {
      const hole = new THREE.Path();
      if (inside > 0) outline(inside, hole);
      else hole.absarc(1605, 427, -inside, 0, Math.PI * 2, true);
      path.holes.push(hole);
    }
    const plate = new THREE.ExtrudeGeometry(path, { depth: thick, bevelEnabled: false, curveSegments: 18 });
    const mesh = subdivide(plate, 12, 10);
    return bend(mesh.translate(0, 0, depth), color, part);
  };
  if (spyder) {
    layer(0, 1.6, -6, 6, 0x191b1e, "cover");
    layer(1.6, 3.6, -6, 6, 0x36393d);
    layer(2, 4.1, -17, 11, 0x24272a);
    layer(2, null, -19, 2, 0x202326);
    const rim = layer(3.6, 5, -5, 5, 0x999fa5);
    rim.userData.amberColor = 0xa74b08;
    const glass = layer(1.6, null, 0, 1.8, 0x9aabb7);
    glass.userData.repeaterLens = true;
    glass.userData.amberColor = 0xef7205;
    Object.assign(glass.material, { roughness: 0.16, clearcoat: 0.93, envMapIntensity: 0.61 });
    const reflector = layer(4.1, null, -17, 1.7, 0x929aa3);
    reflector.userData.amberColor = 0xca5b05;
    Object.assign(reflector.material, { metalness: 0.72, roughness: 0.31 });
    const lower = (z: number) => Math.max(411, 443 - (z - 1568) * 1.54,
      411 + 24 * Math.max(0, (z - 1640) / 81) ** 2);
    const facets = [];
    for (let i = 0; i < 45; i++) {
      const z = 1576 + i * 3.28, y = lower(z);
      facets.push(new RoundedBoxGeometry(2.9, 443 - y, 6, 1, 0.65)
        .rotateY(-0.19).translate(z, (443 + y) / 2, -12.4));
    }
    bend(mergeGeometries(facets), 0x68737d).userData.fit = { spyderMarkerUS: false };
    const guide = loft(96, 16, (u, a) => {
      const z = 1570 + 157 * u;
      const y = 440 - 8.5 * Math.sin(Math.PI * u);
      return [z, y + 2.1 * Math.cos(a), -3.7 + 2.2 * Math.sin(a)];
    });
    bend(guide, 0xdee5e5).userData.fit = { spyderMarkerUS: false };
    const cells: number[] = [];
    for (let i = 0; i < 48; i++) {
      const z = 1572 + 3.2 * i;
      for (let y = 442 - 1.84 * (i % 2); y >= lower(z); y -= 3.68) {
        for (let j = 0; j < 6; j++) {
          cells.push(z, y, -6.6);
          for (const a of [j, j + 1]) {
            cells.push(z + 2.04 * Math.cos(a * Math.PI / 3), y + 2.04 * Math.sin(a * Math.PI / 3), -4);
          }
        }
      }
    }
    const honeycomb = new THREE.BufferGeometry();
    honeycomb.setAttribute("position", new THREE.Float32BufferAttribute(cells, 3));
    bend(honeycomb, 0xce5407).userData.fit = { spyderMarkerUS: true };
    bend(new RoundedBoxGeometry(39, 22, 5, 2, 1.8).translate(1611, 427, -21.5), 0x212326);
    bend(piercedPlate(0.023, 0.014, 0.014, 0.003, [], [[0, 0, 0.017, 0.009, 0.0015]])
      .scale(1000, 1000, 1000).translate(1611, 427, -38), 0x303337);
    for (const offset of [-3.5, 3.5]) {
      bend(new THREE.BoxGeometry(1.5, 0.75, 10).translate(1611 + offset, 427, -29), 0xa79875);
    }
    return;
  }
  layer(-0.35, 1.65, -7, 6.8, 0x232528, "cover");
  layer(0.95, 3.4, -6.8, 8.3, 0x333941);
  layer(2.8, 5.2, -21, 23, 0x52585e).userData.amberColor = 0x904009;
  layer(4.8, -10, -22.6, 2.2, 0x202429);
  layer(4.7, -11.3, -20.5, 2.2, 0x4a5059).userData.amberColor = 0xa04204;
  const glass = layer(1.9, null, 1.6, 1.35, 0x8293a0);
  glass.userData.repeaterLens = true;
  glass.userData.amberColor = 0xe47609;
  Object.assign(glass.material, { roughness: 0.17, clearcoat: 0.9, envMapIntensity: 0.64 });
  const bowl = new THREE.PlaneGeometry(1, 1, 54, 32);
  const points = bowl.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i) + 0.5, v = points.getY(i) * 2;
    const z = 1622 + u * 111;
    const bottom = 409.5 + 28.5 * u ** 2;
    const y = THREE.MathUtils.lerp(bottom, 445, (v + 1) / 2);
    points.setXYZ(i, z, y, -17 + 10 * v ** 2 + 0.52 * Math.cos(30 * Math.PI * u));
  }
  const reflector = bend(bowl, 0x68717b);
  reflector.userData.amberColor = 0xc25404;
  Object.assign(reflector.material, { metalness: 0.74, roughness: 0.29, envMapIntensity: 0.65 });
  const bars = [];
  for (let i = 0; i < 9; i++) {
    const z = 1568 + 3 * i;
    const y = Math.max(411, 450 - 1.58 * (z - 1560));
    if (y < 441) bars.push(new RoundedBoxGeometry(1.2, 444 - y, 1.3, 1, 0.38).translate(z, (444 + y) / 2, -0.3));
  }
  for (let i = 0; i < 3; i++) {
    const line = loft(36, 8, (u, a) => {
      const z = 1621 + (106 + 3 * i) * u;
      const y = 413 + 12.8 * i + (26 - 11.3 * i) * u ** 2;
      return [z, y + 0.65 * Math.cos(a), -6 + 0.9 * Math.sin(a)];
    });
    bars.push(line.toNonIndexed());
  }
  for (const bar of bars) bar.deleteAttribute("uv");
  bend(mergeGeometries(bars), 0x737e89).userData.amberColor = 0xff930e;
  const local = (part: string, g: THREE.BufferGeometry, color: number) => {
    g.rotateY(sign * Math.PI / 2).scale(0.001, 0.001, 0.001);
    return add(part, g, ...marker(1605, 427, 0), color);
  };
  const turn = (part: string, section: number[][], color: number) => local(part,
    new THREE.LatheGeometry(section.map(([r, d]) => new THREE.Vector2(r, d)), 36).rotateX(Math.PI / 2), color);
  turn(key, [[12, -26], [12, -19], [17, -18], [18, -9], [15, -8], [10, -18], [10, -26], [12, -26]], 0x80868b);
  turn("sideBulb", [[0, -3.8], [2, -4.2], [4.2, -5.8], [5, -8], [5, -17], [4, -19], [0, -19]], 0xee8c17)
    .userData.amberColor = 0xecebe3;
  local("sideBulb", new RoundedBoxGeometry(8.5, 3.2, 8, 2, 0.7).translate(0, 0, -23), 0xc9baa5);
  for (const d of [-1, 1]) local("sideBulb", new RoundedBoxGeometry(0.7, 0.65, 6, 1, 0.25)
    .translate(d * 2.7, d * 1.7, -23.8), 0x777b80);
  turn("sideSocket", [[5.3, -18.8], [8.9, -18.8], [9.3, -26], [12.8, -26], [12.8, -29],
    [10.2, -29], [10.2, -40], [9.4, -41], [0, -41], [0, -28], [5.3, -28], [5.3, -18.8]], 0x25282b);
  local("sideSocket", piercedPlate(0.014, 0.01, 0.013, 0.002, [], [[0, 0, 0.011, 0.007, 0.001]])
    .scale(1000, 1000, 1000).translate(0, 0, -54), 0x202225);
  for (const s of [-1, 1]) local("sideSocket", new THREE.BoxGeometry(1.4, 0.7, 8).translate(s * 2.6, 0, -45), 0x9b927b);
}

function addAuxiliaryLamp(add: AddMesh, side: string, sign: number) {
  const lamp = "drl" + side, module = "drlModule" + side;
  const shell = 0x24282e, aluminium = 0x939aa3;
  const outline = new THREE.CatmullRomCurve3([
    [506, 335, 2116], [513, 344, 2113], [525, 353, 2108], [543, 357, 2101],
    [591, 365, 2077], [637, 371, 2048], [682, 375, 2017], [713, 375, 1994],
    [728, 374, 1982], [736, 371, 1975], [740, 362, 1972], [741, 351, 1970],
  ].map(p => new THREE.Vector3(...p))).getSpacedPoints(240), p = new THREE.Vector3();
  const point = (u: number, v: number, depth: number): [number, number, number] => {
    const i = Math.min(239, Math.floor(u * 240));
    p.copy(outline[i]).lerp(outline[i + 1], u * 240 - i);
    const bottom = 333 + (p.x - 506) * 0.072;
    const h = p.y - bottom;
    const z = p.z + 1.4 * Math.sin(Math.PI * v) - 0.31 * h * v ** 2 - depth;
    return [sign * (p.x - (sign < 0 ? 3.8 : 0)) / 1000, (bottom + v * h) / 1000, z / 1000];
  };
  const strip = (lo: number, hi: number, v: number, height: number, depth: number, thickness: number,
    color: number) => {
    const geo = loft(120, 28, (t, a) => {
      const u = THREE.MathUtils.lerp(lo, hi, t);
      const taper = 0.18 + 0.82 * THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, 0.09);
      return point(u, v + height * signedPower(Math.cos(a), 0.42),
        depth + thickness * taper * signedPower(Math.sin(a), 0.4));
    });
    add(lamp, geo, 0, 0, 0, color);
  };
  strip(0, 1, 0.5, 0.5, 5, 4, 0x333941);
  strip(0.012, 0.993, 0.5, 0.49, 22, 14, shell);
  strip(0.02, 0.99, 0.5, 0.45, 1, 1.4, 0x9099a3);
  strip(0.035, 0.98, 0.48, 0.35, -0.3, 0.85, 0x3c444c);
  strip(0.045, 0.96, 0.67, 0.084, -1.6, 0.9, 0xd6dde0);
  strip(0.085, 0.935, 0.35, 0.14, -1.6, 0.9, 0x9ba4af);
  strip(0.07, 0.948, 0.13, 0.029, -1.2, 0.65, 0xe4e8ec);
  const prisms = Array.from({ length: 84 }, (_, i) => loft(6, 8, (t, a) =>
    point(0.105 + i * 0.0096 + 0.0026 * Math.cos(a), 0.235 + t * 0.22, -2.4 + 0.65 * Math.sin(a))));
  add(lamp, mergeGeometries(prisms), 0, 0, 0, 0xcbd4dc);
  prisms.forEach(g => g.dispose());
  const place = (key: string, geo: THREE.BufferGeometry, u: number, v: number, depth: number, color = shell) => {
    const part = add(key, geo, ...point(u, v, depth), color);
    part.rotation.y = sign * (0.44 + u * 0.25);
    return part;
  };
  const box = (w: number, h: number, d: number) => new RoundedBoxGeometry(w, h, d, 2, 0.0008);
  for (const u of [0.212, 0.806]) {
    place(lamp, piercedPlate(0.022, 0.031, 0.0035, 0.003, [[0, 0.006, 0.0036]],
      [[0, -0.004, 0.009, 0.0045, 0.001]]).translate(0, 0.011, 0), u, 0.96, 22);
    for (const s of [-1, 1]) {
      place(lamp, box(0.002, 0.022, 0.011).rotateX(-0.42).translate(s * 0.01, 0.006, 0.005), u, 0.96, 22);
    }
  }
  place(lamp, piercedPlate(0.022, 0.016, 0.002, 0.002, [], [[0, 0, 0.014, 0.009, 0.0015]]), 0.325, 0.52, 49);
  place(lamp, box(0.021, 0.015, 0.018), 0.325, 0.52, 39);
  for (const s of [-1, 0, 1]) {
    place(lamp, box(0.001, 0.003, 0.006).translate(s * 0.004, 0, 0), 0.325, 0.52, 48, aluminium);
  }
  const bracket = piercedPlate(0.035, 0.048, 0.003, 0.004, [[0, 0.012, 0.0036]],
    [[0, 0.019, 0.012, 0.002, 0.0007]]).rotateX(-Math.PI / 2);
  const foot = place("frame" + side, bracket, 0.47, -0.21, 34);
  const pivot = new THREE.Vector3(0, 0.011, -0.012).applyQuaternion(foot.quaternion).add(foot.position);
  add(lamp, new THREE.CylinderGeometry(0.005, 0.0047, 0.015, 32), pivot.x, pivot.y, pivot.z, shell);
  const bridge = add(lamp, box(0.014, 0.008, 0.024).translate(0, 0, 0.008),
    pivot.x, pivot.y + 0.006, pivot.z, shell);
  bridge.quaternion.copy(foot.quaternion);
  const barrel = (r: number, d: number) => new THREE.CylinderGeometry(r, r, d, 40).rotateX(Math.PI / 2);
  place(lamp, barrel(0.0065, 0.011), 0.16, 0.48, 38);
  place("drlCap", barrel(0.0074, 0.003), 0.16, 0.48, 43, 0x383a3d);
  place("drlCap", barrel(0.0061, 0.004), 0.16, 0.48, 46, 0x25272b);

  const sink = (u: number, v: number, depth: number) => {
    const step = THREE.MathUtils.smoothstep(u, 0.47, 0.67);
    return point(u, 0.44 + 0.38 * v + (1 - v) * 0.19 * (1 - step), 40 + 8 * step + depth);
  };
  const pad = (key: string, depth: number, color: number) => {
    const g = loft(80, 24, (t, a) => sink(0.49 + 0.404 * t, signedPower(Math.cos(a), 0.4),
      depth * (1 + signedPower(Math.sin(a), 0.38))));
    add(key, g, 0, 0, 0, color);
  };
  pad(lamp, -7, shell);
  pad(module, 1.8, aluminium);
  for (let i = 0; i < 14; i++) {
    const u = 0.5 + i * 0.0294;
    const height = 5 + 10 * THREE.MathUtils.smoothstep(u, 0.49, 0.69);
    const fin = loft(12, 16, (t, a) => sink(u + 0.0036 * signedPower(Math.cos(a), 0.36),
      (2 * t - 1) * 0.94, 3.4 + height * (0.5 + 0.5 * signedPower(Math.sin(a), 0.3))));
    add(module, fin, 0, 0, 0, aluminium);
  }
  for (const [u, v] of [[0.614, 0.62], [0.9, 0.27]]) {
    const lug = piercedPlate(0.011, 0.011, 0.0035, 0.004, [[0, 0, 0.0022]]);
    const part = add(module, lug, ...sink(u, v, 4), aluminium);
    part.rotation.y = sign * 0.61;
  }
}

function addHeadlampWasher(add: AddMesh, side: string, sign: number, x: number) {
  const plate = "washer" + side, head = "washerHead", jet = "washerJet";
  const graphite = 0x26282c, chrome = 0xc1c8d1;
  const place = (key: string, geometry: THREE.BufferGeometry, color = graphite) => {
    geometry.scale(0.001, 0.001, 0.001).rotateX(0.234).rotateZ(-sign * 0.076);
    const part = add(key, geometry, x, sign > 0 ? 0.48382 : 0.48392, 1.939, color);
    if (color === chrome) Object.assign(part.material, { metalness: 0.88, roughness: 0.16, envMapIntensity: 1.15 });
    return part;
  };
  const turn = (key: string, profile: number[][], color = graphite) =>
    place(key, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), color);

  const outline = new THREE.Shape();
  outline.moveTo(-30, -15.5);
  for (const [a, b] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    outline.lineTo(a * (a === b ? 31 : 30), b * (a === b ? 13.8 : 15.5));
    outline.lineTo(a * 17.7, b * 8.3);
    outline.lineTo(a * (a === b ? 30 : 31), b * (a === b ? 15.5 : 13.8));
  }
  outline.closePath();
  addHole(outline, 0, 0, 11);
  const pad = new THREE.ExtrudeGeometry(outline, { depth: 2.4, bevelSize: 0.18, bevelThickness: 0.18,
    bevelSegments: 2, curveSegments: 18 });
  place(plate, pad.rotateX(-Math.PI / 2).rotateY(sign * 0.204).translate(0, -4.3, 0));
  turn(plate, [[17, -21.8], [18.25, -21.8], [18.75, -4], [10.95, -4], [10.95, -5.3],
    [16.9, -5.3], [17, -21.8]]);
  for (const dir of [-1, 1]) {
    const wall = new THREE.Shape();
    wall.moveTo(18, -4); wall.lineTo(30.5, -4); wall.lineTo(18, -10); wall.closePath();
    place(plate, new THREE.ExtrudeGeometry(wall, { depth: 1.4, bevelEnabled: false })
      .translate(0, 0, -0.7).rotateY(sign * 0.204 + (dir < 0 ? Math.PI : 0)));
  }
  turn("cover", [[10.25, -2], [11, -2], [11.2, 0], [10.9, 0.38], [10.25, 0.38], [10.25, -2]])
    .userData.fit = { washer: true };

  turn(head, [[0, -41], [4.8, -41], [5.3, -40], [5.3, -26], [4.6, -25], [4.6, -9.5],
    [9.6, -9.5], [9.6, -6.5], [0, -6.5]]);
  place(head, new THREE.TorusGeometry(5.15, 0.55, 8, 36).rotateX(Math.PI / 2).translate(0, -38, 0), 0x905371);
  const dome = [[9.35, 7], [9.26, 8.4], [8.7, 10.3], [7.3, 12.2], [5.4, 13.6], [3, 14.5], [0, 14.9]];
  const shell = new THREE.LatheGeometry(dome.map(([r, y]) => new THREE.Vector2(r, y)), 56, Math.PI + 0.78, Math.PI * 2 - 1.56);
  place(head, shell, chrome);
  turn(head, [[9.35, -6.5], [9.35, 7], [0, 7]], chrome);
  turn(head, [[9.15, 7], [8.1, 9.8], [6.7, 11.9], [4.5, 13.6], [0, 14.4]], 0x111317);
  place(head, new THREE.CylinderGeometry(2.4, 2.7, 1.1, 24).rotateX(-1.12).translate(0, 10.1, -7.7), 0x36393b);
  place(head, new THREE.CylinderGeometry(1.1, 1.1, 0.25, 20).rotateX(-1.12).translate(0, 10.4, -8.22), 0x070809);

  turn(jet, [[0, -140], [12, -140], [14, -138], [14, -113], [16, -112], [16, -24],
    [15.5, -23], [11, -22], [10.7, -11], [10.1, -9.5], [5.6, -9.5], [5.6, -42], [0, -42]]);
  turn(jet, [[15.8, -26], [16.6, -26], [16.6, -24], [15.8, -24]]);
  for (const dir of [-1, 1]) {
    place(jet, new RoundedBoxGeometry(11, 6, 11, 2, 1.1).translate(dir * 19, -109, 0));
    place(jet, new RoundedBoxGeometry(2, 8, 11, 2, 0.6).translate(dir * 24, -108, 0));
  }
  const inlet = [[8, 11], [8, 17], [6.4, 17], [6.4, 25], [7, 25], [7, 27], [4.8, 27], [4.8, 11]];
  place(jet, new THREE.LatheGeometry(inlet.map(([r, y]) => new THREE.Vector2(r, y)), 36)
    .rotateZ(sign * Math.PI / 2).translate(0, -132, 0));
  place(jet, new THREE.TorusGeometry(6.6, 0.7, 10, 36).rotateY(Math.PI / 2).translate(-sign * 23, -132, 0), 0x478779);
}

function addSideRetainer(add: AddMesh, side: string, sign: number) {
  const stations = [
    [1550, 490.2, 879.3, 0], [1560, 490.5, 879.1, 0], [1570, 491, 877.1, 0.06],
    [1580, 491.5, 874.2, 0.145], [1600, 493.5, 868.4, 0.164], [1610, 496.6, 864.6, 0.18],
    [1620, 503.5, 860, 0.197], [1640, 518, 850.4, 0.222], [1660, 532.7, 839.8, 0.244],
    [1680, 532.5, 832.3, 0.268], [1700, 532.4, 824.5, 0.273], [1720, 532.7, 816.2, 0.277],
    [1730, 535.1, 811.3, 0.28], [1740, 539.5, 805, 0.3],
  ];
  const pieces: THREE.BufferGeometry[] = [];
  const form = (source: THREE.BufferGeometry, along = 0, up = 0, depth = 0) => {
    source.computeBoundingBox();
    const bounds = source.boundingBox!;
    const g = bounds.max.x - bounds.min.x > 0.02 ? subdivide(source, 0.014, 9) : source;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = along + p.getX(i) * 1000, z = 1644 + u;
      const j = stations.findIndex(s => s[0] >= z);
      const a = stations[j - 1], b = stations[j], t = (z - a[0]) / (b[0] - a[0]);
      const value = (k: number) => THREE.MathUtils.lerp(a[k], b[k], t);
      const taper = THREE.MathUtils.smoothstep(u, -90, -27);
      const localY = up + p.getY(i) * 1000;
      const roundBore = 1 - THREE.MathUtils.smoothstep(Math.abs(u + 15), 5, 14);
      const drop = 6 + (16 - localY) * (0.62 + 0.38 * taper)
        + (u + 15) * 0.7 * roundBore * (1 - THREE.MathUtils.smoothstep(Math.abs(localY + 2), 5, 15));
      const x = value(2) + (drop - 7) * value(3) - 3.3 - (21 - depth - p.getZ(i) * 1000) * (0.7 + 0.3 * taper);
      p.setXYZ(i, (sign * (x - 1.68) + 1.68) / 1000, (value(1) - drop) / 1000, z / 1000);
    }
    g.computeVertexNormals();
    return g.index ? g.toNonIndexed() : g;
  };
  pieces.push(form(piercedPlate(0.18, 0.032, 0.0024, 0.002,
    [[-0.015, -0.002, 0.0047], [0.074, 0, 0.0047]],
    [[0.044, 0, 0.019, 0.018, 0.0015], [0.012, 0, 0.0046, 0.017, 0.0008],
      [0.02, 0, 0.0046, 0.017, 0.0008]])));
  for (const h of [-15, 15]) {
    pieces.push(form(new RoundedBoxGeometry(0.18, 0.0024, 0.021, 2, 0.0006), 0, h, 10.5));
    add("cover", form(new RoundedBoxGeometry(0.177, 0.003, 0.0027, 2, 0.0004), 0, h, 22.45),
      0, 0, 0, 0x32353a);
  }
  for (const u of [-89, -64, -39, 4, 28, 60, 89]) {
    pieces.push(form(new RoundedBoxGeometry(0.0022, 0.029, 0.021, 2, 0.00045), u, 0, 10.5));
  }
  for (const u of [-15, 74]) {
    pieces.push(form(piercedPlate(0.017, 0.017, 0.002, 0.0075, [[0, 0, 0.0047]]), u, u < 0 ? -2 : 0, 2.45));
  }
  pieces.push(form(new RoundedBoxGeometry(0.048, 0.002, 0.012, 2, 0.0004), -65, -2, 8));
  for (const u of [4, 28, 60, 86]) {
    pieces.push(form(new RoundedBoxGeometry(0.0022, 0.005, 0.018, 2, 0.0005), u, u === 4 ? 15.4 : 17.2, 10));
  }
  add("rail" + side, mergeGeometries(pieces), 0, 0, 0, 0x212428);
}

function addApronLock(add: AddMesh, sign: number, spyder: boolean) {
  const profile = new THREE.Shape();
  profile.moveTo(-16, 9);
  profile.lineTo(20, 9); profile.quadraticCurveTo(23, 9, 23, 6);
  profile.lineTo(23, -6); profile.quadraticCurveTo(23, -9, 20, -9);
  profile.lineTo(-16, -9); profile.absarc(-16, 0, 9, -Math.PI / 2, Math.PI / 2, true);
  const cut = new THREE.Path();
  cut.moveTo(-11, 5.7); cut.lineTo(16, 5.7); cut.lineTo(16, 2.4);
  cut.lineTo(-8, 2.4); cut.lineTo(-8, -2.4); cut.lineTo(16, -2.4);
  cut.lineTo(16, -5.7); cut.lineTo(-11, -5.7);
  cut.absarc(-16, 0, 6.6, -0.72, 0.72, true);
  cut.closePath();
  profile.holes.push(cut);
  const metal = 0x727576;
  const fit = (key: string, geo: THREE.BufferGeometry, color: number) => {
    if (spyder) geo.translate(-21, 0, -2.05);
    geo.scale(sign * 0.001, 0.001, 0.001).rotateX(spyder ? -1.065 : -1.148).rotateY(sign * 0.34);
    add(key, geo, 0.00175 + sign * (spyder ? 0.432 : 0.431), spyder ? 0.532 : 0.535, 1.947, color);
  };
  fit("sideMount", new THREE.ExtrudeGeometry(profile, { depth: 1.3, bevelSize: 0.2, bevelThickness: 0.15,
    bevelSegments: 2, curveSegments: 20 }), metal);
  for (const s of [-1, 1]) {
    fit("sideMount", new RoundedBoxGeometry(34, 1.35, 3, 2, 0.4).translate(5, s * 8.5, -1.2), metal);
    fit("sideMount", new RoundedBoxGeometry(34, 3, 1.1, 2, 0.35).translate(5, s * 7.6, -2.7), metal);
  }
  if (spyder) return;
  for (const dx of [-6, 10]) {
    fit("cover", new RoundedBoxGeometry(4, 13, 1.6, 2, 0.38).translate(dx, 0, 2.45), 0x32353a);
    for (const s of [-1, 1]) {
      fit("cover", new RoundedBoxGeometry(4, 2.3, 5.6, 2, 0.4).translate(dx, s * 4.1, 1.5), 0x32353a);
    }
  }
}

function addFasciaMounts(add: AddMesh, side: string, sign: number, version: FrontFit["version"]) {
  const spyder = version === "spyder";
  const dark = 0x212428;
  const centre = 0.00175;
  addSideRetainer(add, side, sign);
  addApronLock(add, sign, spyder);
  const mount = (key: string, geometry: THREE.BufferGeometry, dx = 0, dz = 0) => {
    geometry.translate(sign * dx, 0, dz).rotateX(-1.065).rotateY(sign * 0.34);
    add(key, geometry, centre + sign * 0.432, 0.532, 1.947, dark);
  };
  if (spyder) {
    const key = "mount" + side;
    mount(key, piercedPlate(0.071, 0.037, 0.0025, 0.004, [[-sign * 0.026, 0, 0.003]]), 0.026);
    mount(key, new RoundedBoxGeometry(0.052, 0.002, 0.01, 2, 0.0007), 0.031, -0.002);
    for (const dx of [0.009, 0.023, 0.037, 0.051]) {
      const rib = new THREE.Shape();
      rib.moveTo(-0.018, 0.002); rib.lineTo(0, 0.012); rib.lineTo(0.018, 0.002); rib.closePath();
      const wall = new THREE.ExtrudeGeometry(rib, { depth: 0.0016, bevelEnabled: false });
      wall.rotateY(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0, 0.003);
      mount(key, wall, dx);
    }
    const corner = (geo: THREE.BufferGeometry) => {
      geo.rotateX(-Math.PI / 2).rotateY(sign * 1.08).rotateZ(sign * 0.19);
      add("corner" + side, geo, centre + sign * 0.7655, 0.507, 1.776, dark);
    };
    const base = piercedPlate(0.089, 0.027, 0.005, 0.009, [[-sign * 0.013, 0, 0.0027]]);
    deform(base, (x, y, z) => [x, y * (1 - 0.53 * THREE.MathUtils.smoothstep(sign * x, 0.003, 0.045)), z]);
    corner(base);
    corner(piercedPlate(0.062, 0.021, 0.006, 0.007, [[-sign * 0.004, 0, 0.0027]])
      .translate(-sign * 0.009, 0, 0.005));
    corner(new RoundedBoxGeometry(0.009, 0.006, 0.005, 2, 0.001).translate(sign * 0.005, 0, 0.013));
  }

  const x = sign === 1 ? 0.632 : -0.628;
  if (version === "boxster") return addHeadlampWasher(add, side, sign, x);
  const plate = add("washer" + side, piercedPlate(0.052, 0.035, 0.0035, 0.004, [[0, 0, 0.0102]]),
    x - sign * 0.0006, 0.4765, 1.9373, dark);
  plate.rotation.set(-1.337, 0, -sign * 0.076, "ZXY");
  const collar = new THREE.CylinderGeometry(0.0116, 0.013, 0.014, 48, 1, true);
  add("washer" + side, collar, x - sign * 0.001, 0.472, 1.936, dark)
    .rotation.set(0.234, 0, -sign * 0.076, "ZXY");
  const flange = add("cover", new THREE.TorusGeometry(0.0106, 0.0007, 10, 48),
    x, 0.4839, 1.939, dark);
  flange.rotation.copy(plate.rotation);
  flange.userData.fit = { washer: true };
}

const plates = [
  ["plateEU", 0.52, 0.114, 0.346],
  ["plateUS", 0.31, 0.155, 0.329, false],
  ["plateUS", 0.31, 0.155, 0.359, true],
  ["plateJP", 0.332, 0.168, 0.326, false],
  ["plateJP", 0.332, 0.168, 0.363, true],
  ["plateROW", 0.302, 0.1, 0.329],
  ["plateCN", 0.442, 0.144, 0.35],
] as const;

export function ensurePlate(mesh: THREE.Mesh, cache: THREE.BufferGeometry[]) {
  const index: number | undefined = mesh.userData.plateIndex;
  if (index === undefined) return;
  mesh.geometry = cache[index] ??= plateGeometry(plates[index]);
}

function addPlateHolders(add: AddMesh, spyder = false) {
  for (const [i, [key, , , level, acc]] of plates.entries()) {
    if (spyder && (acc || key === "plateCN")) continue;
    const empty = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([], 3));
    const holder = add(key, empty, 0, level, 0, 0x181a1c);
    if (acc !== undefined) holder.userData.fit = { acc };
    holder.userData.plateIndex = i;
  }
}

function plateGeometry([key, width, height, level, acc]: typeof plates[number]) {
  const wide = key === "plateEU", small = key === "plateROW";
  const china = key === "plateCN", japan = key === "plateJP";
  const narrow = !wide && !small;
  const rise = acc ? 0.015 : 0;
  const z0 = 2.236 + rise;
  const pieces: THREE.BufferGeometry[] = [];
  function bend(g: THREE.BufferGeometry, x: number, y: number, z: number, depth = 0) {
    const mesh = subdivide(g.translate(x, y, z), 0.034, 10);
    const pos = mesh.getAttribute("position");
    const normal = mesh.getAttribute("normal"), n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i), b = pos.getY(i), c = pos.getZ(i);
      const front = z0 + c - 0.36 * a * a;
      const back = 2.223 - 0.4 * a * a - 4.7 * Math.max(0, level + b - 0.352) ** 2;
      const weight = depth ? THREE.MathUtils.clamp((z + depth - c) / depth, 0, 1) : 0;
      pos.setZ(i, THREE.MathUtils.lerp(front, back, weight));
      n.fromBufferAttribute(normal, i);
      n.x += 0.72 * a * n.z;
      n.normalize().toArray(normal.array, i * 3);
    }
    pieces.push(mesh);
  }
  const holes: number[][] = [];
  for (const sign of [-1, 1]) {
    if (!narrow) holes.push([sign * 0.112, small ? 0.017 : 0, 0.0105]);
    else for (const row of [-1, 1]) {
      const y = (china ? 0.036 : 0.034) * row - (acc ? 0.008 : 0);
      holes.push([sign * (china ? 0.16 : japan ? 0.145 : 0.132), y, 0.0095]);
      holes.push([sign * (china ? 0.112 : japan ? 0.105 : 0.089), row * (height / 2 - 0.014), 0.003]);
    }
  }
  bend(piercedPlate(width, height, 0.004, 0.012, holes), 0, 0, -0.004);
  bend(piercedPlate(width - 0.003, height - 0.003, 0.01, 0.011, [],
    [[0, 0, width - 0.009, height - 0.009, 0.009]]), 0, 0, -0.014, 0.01);
  for (const [x, y, r] of holes) {
    if (r < 0.004) continue;
    const boss = new THREE.LatheGeometry([
      [r + 0.002, -0.004], [r + 0.002, -0.012], [0.0032, -0.012], [0.0032, -0.007],
      [r - 0.002, -0.007], [r, -0.001], [r + 0.0005, 0], [r + 0.002, 0],
    ].map(([radius, h]) => new THREE.Vector2(radius, h)), 32);
    bend(boss.rotateX(Math.PI / 2), x, y, 0);
  }
  const rib = (x: number, y: number, length: number) => {
    bend(new RoundedBoxGeometry(length, 0.002, 0.007, 2, 0.0009), x, y, -0.007);
    bend(new RoundedBoxGeometry(length, 0.0014, 0.001, 2, 0.0004), x, y, 0.00035);
  };
  rib(0, small ? 0.017 : 0, narrow ? 0.173 : 0.195);
  if (wide) {
    for (const x of [-0.209, 0.209]) for (const y of [-0.026, 0.026]) rib(x, y, 0.066);
  } else if (narrow) {
    for (const [x, y, r] of holes) {
      if (r < 0.004) bend(new THREE.CylinderGeometry(0.005, 0.0055, 0.008, 24, 1, true)
        .rotateX(Math.PI / 2), x, y, -0.008);
    }
  }
  return mergeGeometries(pieces);
}

const probeSeat = new THREE.Vector3(-0.44, 0.25, 2.01);
const probeAxis = new THREE.Vector3(-1, 0, 0.32).normalize();

export function cutAmbientPort(mesh: THREE.Mesh) {
  const planeX = (p: THREE.Vector3) => (p.x - probeSeat.x) * probeAxis.z - (p.z - probeSeat.z) * probeAxis.x;
  const planeY = (p: THREE.Vector3) => p.y - probeSeat.y;
  split(mesh, "inletR", [roundCut("port", 0.0074, p => p.x + 0.5, planeX, planeY)]);
}

function addAmbientProbe(add: AddMesh) {
  const place = (geometry: THREE.BufferGeometry, z: number, color = 0x25282b) => {
    const p = probeSeat.clone().addScaledVector(probeAxis, z);
    const part = add("temp", geometry, p.x, p.y, p.z, color);
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), probeAxis);
  };
  const stem = [[0, 0.036], [0.001, 0.0359], [0.0018, 0.035], [0.002, 0.034],
    [0.0037, 0.017], [0.0044, 0.013], [0.0065, 0.009], [0.007, 0.008], [0.007, 0.007],
    [0.006, 0.006], [0.006, 0.001], [0.0108, 0.001], [0.011, 0], [0.01, -0.0015], [0, -0.0015]];
  place(new THREE.LatheGeometry(stem.map(([r, z]) => new THREE.Vector2(r, z)), 40).rotateX(Math.PI / 2), 0);
  place(new RoundedBoxGeometry(0.014, 0.012, 0.009, 4, 0.003), -0.005);
  place(piercedPlate(0.014, 0.012, 0.015, 0.0038, [], [[0, 0, 0.01, 0.008, 0.0025]]), -0.024);
  for (const sign of [-1, 1]) {
    place(new RoundedBoxGeometry(0.0008, 0.0014, 0.01, 2, 0.0002).translate(sign * 0.0025, 0, 0),
      -0.014, 0x89877a);
  }
}

function addTowBack(add: AddMesh, face: THREE.Object3D | undefined) {
  if (!(face instanceof THREE.Mesh) || !face.geometry.index) return;
  const skin = face.geometry.attributes.position;
  const origin = towCentre.clone().multiplyScalar(1000);
  const points = Array.from({ length: skin.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(skin, i).applyMatrix4(face.matrixWorld)
      .multiplyScalar(1000).sub(origin));
  const polar = (p: THREE.Vector3) => Math.atan2(p.y, p.x);
  const border = points.map((p, i) => ({ p, i })).filter(({ p }) => {
    return Math.abs(towRadius(p.x, p.y) - 23.6) < 0.002;
  }).sort((a, b) => polar(a.p) - polar(b.p));
  const edge = border.filter(({ p }, i) => !i || p.distanceToSquared(border[i - 1].p) > 1e-8);
  if (edge.length < 64) return;
  const local = face.matrixWorld.clone().invert().multiply(
    new THREE.Matrix4().makeScale(0.001, 0.001, 0.001).setPosition(origin.multiplyScalar(0.001)));
  const back = (geo: THREE.BufferGeometry) => {
    geo.applyMatrix4(local);
    face.add(add("tow", geo, 0, 0, 0, 0x242528));
  };
  const shell = new THREE.BufferGeometry().setFromPoints(points.map(p =>
    new THREE.Vector3(p.x * 0.85, p.y * 0.85, p.z - 2.2 - 0.036 * p.x + 0.033 * p.y)));
  shell.setIndex(Array.from<number>(face.geometry.index.array).reverse());
  shell.computeVertexNormals();
  back(shell);
  const rim = [[1, 0], [0.995, 0.45], [0.983, 1.7], [0.977, 2.15], [0.94, 2.35],
    [0.935, 2.6], [0.93, 4.8], [0.917, 5.1], [0.881, 5.1], [0.87, 4.85], [0.866, 2.5], [0.85, 2.2]];
  const wall = loft(rim.length - 1, edge.length, (u, a) => {
    const { p } = edge[Math.round(a * edge.length / (2 * Math.PI))];
    const [r, depth] = rim[Math.round(u * (rim.length - 1))];
    const relief = THREE.MathUtils.smoothstep(Math.abs(p.x), 5, 9);
    return [p.x * r, p.y * r, p.z - Math.min(depth, 2.4 + 2.7 * relief) + (1 - r) * (0.22 * p.y - 0.24 * p.x)];
  }, false);
  back(wall);
  edge.forEach(({ i }, j) => wall.attributes.position.setXYZ(j, skin.getX(i), skin.getY(i), skin.getZ(i)));
  wall.computeVertexNormals();

  const tab = new THREE.Shape();
  tab.moveTo(18, -1.1);
  tab.lineTo(20.5, -1.1);
  tab.lineTo(20.5, -6);
  tab.lineTo(23, -6.7);
  tab.lineTo(23, -7.8);
  tab.lineTo(20, -11.2);
  tab.quadraticCurveTo(18.3, -11.4, 18.3, -10);
  tab.closePath();
  const top = new THREE.ExtrudeGeometry(tab, { depth: 10, bevelThickness: 0.32, bevelSize: 0.25, bevelSegments: 3 });
  top.translate(0, 0, -5).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  const foot = piercedPlate(0.011, 0.012, 0.0016, 0.001, [], [[0, 0.0014, 0.0064, 0.0046, 0.0007]]);
  foot.scale(1000, 1000, 1000).rotateX(-Math.PI / 2).translate(0, -20.1, -7.4);
  for (const geo of [top, foot]) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.24 * p.getX(i) + (geo === top ? -6.4 : 2.2));
    geo.computeVertexNormals();
    back(geo);
  }

  const strap = (path: number[][], width: number, thickness: number) => {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    back(loft(6 * path.length, 12, (u, a) => {
      const p = curve.getPointAt(u), tangent = curve.getTangentAt(u);
      const across = new THREE.Vector3(1, 0, 0).cross(tangent).normalize();
      const normal = tangent.cross(across);
      p.addScaledVector(across, width * signedPower(Math.cos(a), 0.6));
      p.addScaledVector(normal, thickness * signedPower(Math.sin(a), 0.6));
      return [p.x, p.y, p.z];
    }));
  };
  strap([[21.2, 0, 2.2], [21.6, 0, -3], [24.3, -0.4, -9], [26.9, -3, -17],
    [27.6, -9, -27], [27.4, -18, -42], [27.1, -27, -57]], 1.15, 0.85);
  for (const side of [-1, 1]) {
    strap([[27.1, -27, -57], [27.2, -25 + side, -54], [27.3, -21 + 2.4 * side, -48],
      [27.4, -17 + 3.8 * side, -42]], 0.68, 0.82);
  }
}

const lipEdge = [
  [0,118,2196], [70,117,2190], [140,116,2185], [210,115,2174], [300,114,2158],
  [335,113,2151], [400,110,2131], [430,109,2122], [480,106,2098], [525,101,2072],
  [600,94,2020], [680,86,1961], [725,81,1926], [745,79,1906], [766,75,1876], [790,72,1831],
];

function lipSeat(x: number) {
  const r = Math.abs(x);
  let i = 1;
  while (i < lipEdge.length - 1 && lipEdge[i][0] < r) i++;
  const [x0, y0, z0] = lipEdge[i - 1], [x1, y1, z1] = lipEdge[i];
  const t = (r - x0) / (x1 - x0);
  return { y: THREE.MathUtils.lerp(y0, y1, t) - 4.5, z: THREE.MathUtils.lerp(z0, z1, t) + Math.min(0, x) * 0.004 };
}

function addSpoilerLip(add: AddMesh, stations: number[]) {
  const section = [[0, 3], [3, 3.1], [14, 4], [18, 4.1], [19, 3.7], [19.3, 2.6], [18.8, 1.7],
    [16.7, 1.2], [15.9, 0.2], [13.7, -13.1], [13, -14], [11.4, -14], [10.6, -13.2], [12.7, -0.7],
    [12, 0.5], [9, 0.8], [4, 0.2], [2, -0.7], [1.2, -2.6], [0, -3], [0, 0]];
  const steps = stations.length - 1;
  add("lip", sweepProfile(steps, section, (u, [z, h]) => {
    const x = stations[Math.round(u * steps)], seat = lipSeat(x);
    const end = THREE.MathUtils.smoothstep(Math.abs(x), 730, 790);
    const lift = 0.12 * THREE.MathUtils.smoothstep(Math.abs(x), 450, 690) - 0.19 * end;
    return [x / 1000, (seat.y + h - Math.min(0, h + 3) * end * 0.83 + z * lift) / 1000,
      (seat.z + z * (1 - end * 0.32)) / 1000];
  }), 0, 0, 0, 0x111214);
}

function apronProfile(x: number) {
  const r = Math.abs(x);
  const reach = 46 - 26 * THREE.MathUtils.smoothstep(r, 460, 565) + 46 * THREE.MathUtils.smoothstep(r, 570, 670);
  const ledge = 18 * (1 - THREE.MathUtils.smoothstep(r, 448, 525)) + 25 * THREE.MathUtils.smoothstep(r, 575, 642);
  const seat = lipSeat(x), end = seat.z - ledge;
  const start = Math.max(1822 - 64 * THREE.MathUtils.smoothstep(r, 650, 790), end - reach);
  return { start, end, rise: seat.y - 47 };
}

function apronSkin(shape: THREE.Shape, profile = apronProfile, height?: (x: number, z: number) => number, segments = 24) {
  const { shape: outline, holes } = shape.extractPoints(10);
  const round = (x: number) => Math.round(x * 1000) / 1000;
  const rings = [outline, ...holes];
  const xs = new Set(rings.flatMap(ring => ring.map(p => round(p.x))));
  const extent = Math.max(...xs);
  for (let x = Math.ceil(Math.min(...xs) / 4) * 4; x < extent; x += 4) xs.add(x);
  const columns = [...xs].sort((a, b) => a - b).map(x => {
    const { start, end, rise } = profile(x);
    const left = profile(x - 16), right = profile(x + 16);
    const normalAt = (t: number) => {
      const dz = 6 * rise * t * (1 - t) / (end - start);
      const offset = THREE.MathUtils.lerp(right.start - left.start, right.end - left.end, t);
      const dx = ((right.rise - left.rise) * THREE.MathUtils.smoothstep(t, 0, 1) - dz * offset) / 32;
      return [dx, dz];
    };
    const cuts = new Set<number>();
    for (let i = 0; i <= segments; i++) cuts.add(round(THREE.MathUtils.lerp(start, end, i / segments)));
    return { x, start, end, rise, normalAt, cuts, edges: [] as [number, number][] };
  });
  const index = new Map(columns.map(({ x }, i) => [x, i]));
  for (const ring of rings) {
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j], b = ring[(j + 1) % ring.length];
      const left = index.get(round(Math.min(a.x, b.x)))!, right = index.get(round(Math.max(a.x, b.x)))!;
      const zAt = (x: number) => round(THREE.MathUtils.mapLinear(x, round(a.x), round(b.x), a.y, b.y));
      for (let i = left; i < right; i++) {
        const l = columns[i], r = columns[i + 1];
        const z0 = zAt(l.x), z1 = zAt(r.x);
        l.cuts.add(z0);
        r.cuts.add(z1);
        l.edges.push([z0, z1]);
      }
    }
  }
  const xyz: number[] = [], normals: number[] = [], faces: number[] = [];
  const rim = new Map<number, [number, number]>();
  const rows = columns.map(column => [...column.cuts].sort((a, b) => a - b).map(z => ({
    column, z, t: (z - column.start) / (column.end - column.start), id: -1,
  })));
  const vertex = (p: typeof rows[number][number]) => {
    if (p.id < 0) {
      const { x, rise, normalAt } = p.column;
      const t = THREE.MathUtils.clamp(p.t, 0, 1);
      const y = height ? height(x, p.z) : 47 + rise * THREE.MathUtils.smoothstep(t, 0, 1);
      const [dx, dz] = height ? [(height(x + 1, p.z) - height(x - 1, p.z)) / 2,
        (height(x, p.z + 1) - height(x, p.z - 1)) / 2] : normalAt(t);
      p.id = xyz.length / 3;
      xyz.push(x, y + 3, p.z, x, y, p.z);
      normals.push(-dx, 1, -dz, dx, -1, dz);
    }
    return p.id;
  };
  const stride = rows.reduce((n, row) => n + row.length * 2, 0);
  const edge = (a: number, b: number) => {
    if (!rim.delete(b * stride + a)) rim.set(a * stride + b, [a, b]);
  };
  const triangle = (a: number, b: number, c: number) => {
    faces.push(a, c, b, a + 1, b + 1, c + 1);
    edge(a, b);
    edge(b, c);
    edge(c, a);
  };
  for (const [i, { edges }] of columns.entries()) {
    edges.sort(([a, b], [c, d]) => a + b - c - d);
    for (let k = 0; k < edges.length; k += 2) {
      const l = rows[i].filter(p => p.z >= edges[k][0] && p.z <= edges[k + 1][0]);
      const r = rows[i + 1].filter(p => p.z >= edges[k][1] && p.z <= edges[k + 1][1]);
      let a = 0, b = 0;
      while (a + 1 < l.length || b + 1 < r.length) {
        const left = vertex(l[a]), right = vertex(r[b]);
        if (b + 1 === r.length || (a + 1 < l.length && l[a + 1].t <= r[b + 1].t))
          triangle(left, right, vertex(l[++a]));
        else triangle(left, right, vertex(r[++b]));
      }
    }
  }
  for (const [a, b] of rim.values()) {
    const i = xyz.length / 3;
    xyz.push(...xyz.slice(a * 3, a * 3 + 6), ...xyz.slice(b * 3, b * 3 + 6));
    const dx = xyz[b * 3] - xyz[a * 3], dz = xyz[b * 3 + 2] - xyz[a * 3 + 2];
    for (let j = 0; j < 4; j++) normals.push(dz, 0, -dx);
    faces.push(i, i + 2, i + 3, i, i + 3, i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(faces);
  geo.scale(0.001, 0.001, 0.001).normalizeNormals();
  return geo;
}

function addFrontFloor(add: AddMesh, version: FrontFit["version"]) {
  const spyder = version === "spyder", sport = version === "boxster-sport";
  const join = 1804, end = spyder ? join : join + 18;
  const panel = new THREE.Shape();
  panel.moveTo(-528, 862);
  panel.lineTo(528, 862);
  panel.quadraticCurveTo(550, 862, 550, 886);
  panel.lineTo(550, 1100);
  panel.bezierCurveTo(550, 1180, 598, 1210, 598, 1310);
  panel.bezierCurveTo(598, 1410, 550, 1420, 550, 1510);
  panel.lineTo(550, end - 18);
  panel.quadraticCurveTo(550, end, 530, end);
  panel.lineTo(-530, end);
  panel.quadraticCurveTo(-550, end, -550, end - 18);
  panel.lineTo(-550, 1510);
  panel.bezierCurveTo(-550, 1420, -598, 1410, -598, 1310);
  panel.bezierCurveTo(-598, 1210, -550, 1180, -550, 1100);
  panel.lineTo(-550, 886);
  panel.quadraticCurveTo(-550, 862, -528, 862);
  const bore = (shape: THREE.Shape, x: number, z: number, r: number, n = 16) => {
    const hole = new THREE.Path();
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
      if (i) hole.lineTo(px, pz);
      else hole.moveTo(px, pz);
    }
    hole.closePath();
    shape.holes.push(hole);
  };
  const level = (x: number, z: number) => {
    const rise = spyder ? (35.5 - 0.000043 * x * x) * THREE.MathUtils.smoothstep(z, 1680, join) : 0;
    return 50 + rise + 4 * (1 - THREE.MathUtils.smoothstep(z, 862, 980));
  };
  const plate = (key: string, shape: THREE.Shape, height: (x: number, z: number) => number) => {
    const flat = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false, curveSegments: 10 });
    const geo = subdivide(flat, key === "floorFront" ? 105 : sport ? 44 : 28, 7);
    const { position: p, normal } = geo.attributes;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getY(i);
      p.setXYZ(i, x, height(x, z) + 3 - p.getZ(i), z);
      const ny = -normal.getZ(i);
      normal.setXYZ(i, normal.getX(i) - ny * (height(x + 1, z) - height(x - 1, z)) / 2, ny,
        normal.getY(i) - ny * (height(x, z + 1) - height(x, z - 1)) / 2);
    }
    geo.scale(0.001, 0.001, 0.001).normalizeNormals();
    add(key, geo, 0, 0, 0, key === "lip" ? 0x111214 : 0x2a2c2e);
  };
  const seats = [[0, 1640, 39], [0, 880, 15]];
  for (const side of [-1, 1]) {
    for (const [x, z, r] of [[290, 1340, 38], [184, 1090, 37], [275, 889, 23],
      [518, 922, 22], [529, 1120, 16], [556, 1433, 15], [526, 1610, 16]]) seats.push([side * x, z, r]);
    for (const x of [215, 484]) bore(panel, side * x, end - 10, 4.6);
  }
  const wells: THREE.BufferGeometry[] = [], ribs: THREE.BufferGeometry[] = [];
  for (const [x, z, radius] of seats) {
    bore(panel, x, z, radius, 32);
    const lift = radius * 0.29;
    const profile = [[radius, 0], [radius * 0.9, 0.4], [radius * 0.61, lift * 0.77],
      [radius * 0.48, lift], [4.5, lift], [4.5, lift + 3], [radius * 0.51, lift + 3],
      [radius * 0.72, lift * 0.75 + 3], [radius * 0.93, 3.3], [radius, 3]];
    wells.push(loft(profile.length - 1, 32, (u, a) => {
      const [r, h] = profile[Math.round(u * (profile.length - 1))];
      const px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
      return [px / 1000, (level(px, pz) + h) / 1000, pz / 1000];
    }, false));
  }
  add("floorFront", mergeGeometries(wells), 0, 0, 0, 0x232528);
  plate("floorFront", panel, level);
  const ridge = (key: string, start: number[], finish: number[], height: (x: number, z: number) => number) => {
    const angle = Math.atan2(finish[1] - start[1], finish[0] - start[0]);
    const geometry = loft(30, 12, (u, a) => {
      const taper = 0.18 + 0.82 * THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, 0.06);
      const w = 7 * taper * signedPower(Math.cos(a), 0.55);
      const x = THREE.MathUtils.lerp(start[0], finish[0], u) - w * Math.sin(angle);
      const z = THREE.MathUtils.lerp(start[1], finish[1], u) + w * Math.cos(angle);
      return [x / 1000, (height(x, z) - 3.4 * taper * signedPower(Math.sin(a), 0.52) - 0.3) / 1000, z / 1000];
    });
    if (key === "floorFront") ribs.push(geometry);
    else add(key, geometry, 0, 0, 0, 0x232527);
  };
  for (const side of [-1, 1]) {
    ridge("floorFront", [side * 30, 1010], [side * 322, 1058], level);
    ridge("floorFront", [side * 322, 1058], [side * 412, 1202], level);
    ridge("floorFront", [side * 490, 996], [side * 490, 1520], level);
  }
  add("floorFront", mergeGeometries(ribs), 0, 0, 0, 0x232527);
  if (spyder) return addSpyderLower(add, bore);

  const nose = (x: number) => sport
    ? sportSeat(x).back
    : lipSeat(x).z;
  const apron = new THREE.Shape();
  apron.moveTo(-556, join);
  apron.lineTo(556, join);
  if (sport) {
    apron.quadraticCurveTo(680, join, 736, 1824);
    const points = new Set(sportEdge.map(([x]) => x));
    for (let x = -768; x <= 772; x += 4) points.add(x);
    const stations = [...points].sort((a, b) => a - b);
    addSportSpoiler(add, stations, bore);
    for (const x of stations.reverse()) apron.lineTo(x, nose(x));
    apron.lineTo(-736, 1824);
    apron.quadraticCurveTo(-680, join, -556, join);
  } else {
    const mounts = [[113, 19, 17, 3.6], [258, 20, 15, 0], [454, 15, 14, 0],
      [637, 16, 18, 0], [776, 9, 24, 3.6]];
    const points = new Set(lipEdge.map(([x]) => x));
    for (let x = 0; x <= 790; x += 8) points.add(x);
    for (const [x, w] of mounts) {
      points.add(x - w);
      points.add(x + w);
    }
    const half = [...points].sort((a, b) => a - b);
    const stations = [...half.slice(1).reverse().map(x => -x), ...half];
    addSpoilerLip(add, stations);
    apron.lineTo(764, join);
    apron.quadraticCurveTo(790, join, 790, 1823);
    for (const x of stations.reverse()) {
      const mount = mounts.find(([cx, w]) => Math.abs(Math.abs(x) - cx) <= w);
      if (!mount) {
        apron.lineTo(x, nose(x));
        continue;
      }
      const [cx, w, depth, radius] = mount;
      const mid = Math.sign(x) * cx;
      if (x !== mid + w) continue;
      const left = mid - w, right = mid + w;
      const seat = new THREE.Shape();
      seat.moveTo(right, nose(right));
      apron.lineTo(right, nose(right));
      for (const path of [apron, seat]) {
        path.lineTo(right, nose(right) - depth + 3);
        path.lineTo(right - 3, nose(right - 3) - depth);
        path.lineTo(left + 3, nose(left + 3) - depth);
        path.lineTo(left, nose(left) - depth + 3);
        path.lineTo(left, nose(left));
      }
      seat.closePath();
      if (radius) bore(seat, mid, nose(mid) - depth / 2, radius);
      plate("cover", seat, x => lipSeat(x).y);
      plate("lip", seat, x => lipSeat(x).y - 3);
    }
    apron.lineTo(-790, 1823);
    apron.quadraticCurveTo(-790, join, -764, join);
    apron.lineTo(-556, join);
  }
  const shelf = (x: number, z: number) => {
    if (sport) return 47;
    const { start, end, rise } = apronProfile(x);
    return 47 + rise * THREE.MathUtils.smoothstep(z, start, end);
  };
  for (const side of [-1, 1]) {
    for (const x of [215, 484]) bore(apron, side * x, end - 10, 4.6);
    addHole(apron, side * 352, 2050, 83, 76, 7);
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) === 3)
          bore(apron, side * (352 + i * 19), 2050 + j * 18, 5.7, 10);
      }
    }
    for (const x of sport ? [218, 444] : [50, 145, 240, 457]) {
      ridge("cover", [side * x, 1840], [side * x, (sport ? nose(side * x) - 10 : nose(x) - 91)], shelf);
    }
  }
  if (sport) {
    ridge("cover", [0, 1840], [0, nose(0) - 10], shelf);
    plate("cover", apron, shelf);
  } else add("cover", apronSkin(apron), 0, 0, 0, 0x2a2c2e);
}

function sportFoam(add: AddMesh, bend: (source: THREE.BufferGeometry) => THREE.BufferGeometry, face: number, spyder: boolean) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.535, 0.029);
  shape.quadraticCurveTo(-0.535, 0.051, -0.508, 0.051);
  shape.lineTo(0.508, 0.051);
  shape.quadraticCurveTo(0.535, 0.051, 0.535, 0.029);
  const edge = spyder ? [[0.535,-0.022], [0.507,-0.031], [0.451,-0.031], [0.43,-0.052],
    [0.412,-0.053], [0.388,-0.058], [0.271,-0.058], [0.246,-0.065], [0.083,-0.065], [0.073,-0.056]]
    : [[0.535, -0.018], [0.521, -0.026], [0.52, -0.037], [0.492, -0.037],
    [0.486, -0.024], [0.452, -0.024], [0.424, -0.055], [0.264, -0.055],
    [0.26, -0.063], [0.081, -0.063], [0.073, -0.051]];
  for (const [x,y] of edge) shape.lineTo(x,y);
  for (const [x,y] of edge.reverse()) shape.lineTo(-x,y);
  shape.closePath();
  for (const x of [-0.354, -0.177, 0, 0.177, 0.354]) {
    const bore = new THREE.Path();
    bore.absellipse(x, spyder ? -0.012 : -0.004, spyder ? 0.061 : 0.057, 0.043, 0, 2 * Math.PI, true, 0);
    shape.holes.push(bore);
  }
  const foam = (g: THREE.BufferGeometry, y: number, z: number) =>
    add("foam", bend(g), 0, 0.405 + y, face + z, 0x232527);
  foam(new THREE.ExtrudeGeometry(shape, {depth: 0.089, bevelThickness: 0.003, bevelSize: 0.003,
    bevelSegments: 3, curveSegments: 18}), 0, 0.0033);
  if (spyder) {
    for (const x of [-0.427,-0.273,-0.09,0.09,0.273,0.427]) {
      const seat = new THREE.CylinderGeometry(0.009, 0.012, 0.009, 24);
      foam(seat.translate(x, 0, 0), 0.057, 0.053);
    }
    return;
  }
  for (const sign of [-1, 1]) {
    const recesses = [-0.076, 0.076].map(x => [x, 0.018, 0.037, 0.006, 0.002]);
    const cap = piercedPlate(0.275, 0.063, 0.004, 0.012, [], recesses);
    foam(cap.rotateX(-Math.PI / 2).translate(sign * 0.284, 0, 0), 0.0535, 0.042);
    for (const x of [0.137, 0.217]) {
      const pad = new RoundedBoxGeometry(0.026, 0.013, 0.06, 3, 0.003);
      foam(pad.translate(sign * x, 0, 0), -0.07, 0.036);
    }
  }
}

function addAbsorber(add: AddMesh, alloy: number, version: FrontFit["version"]) {
  const sport = version !== "boxster";
  const face = sport ? 2.054 : 2.06, curve = 0.42, depth = sport ? 0.076 : 0.082;
  function bend(source: THREE.BufferGeometry) {
    const geo = subdivide(source, 0.039, 12);
    const {position, normal} = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      position.setZ(i, position.getZ(i) - curve * x * x);
      normal.setX(i, normal.getX(i) + 2 * curve * x * normal.getZ(i));
    }
    geo.normalizeNormals();
    return geo;
  }
  // Spyder 802-020. Offset the beam and foam on the same lateral
  // profile under the upper duct. Blend out before the two fixed boxes;
  // leave their flanges and the original outboard sections untouched.
  const atFace: AddMesh = (key, geo, x, y, z, color) => {
    if (version === "spyder") {
      deform(geo, (dx,dy,dz) => {
        const drop = .009 * (1 - THREE.MathUtils.smoothstep(Math.abs(x+dx), .185, .311));
        return [dx, dy-drop, dz];
      });
    }
    return add(key, geo, x, y, z, color);
  };
  if (sport) sportFoam(atFace, bend, face, version === "spyder");
  else {
    const profile = new THREE.Shape();
    profile.moveTo(-0.53, 0.038);
    profile.quadraticCurveTo(-0.53, 0.05, -0.514, 0.05);
    profile.lineTo(0.514, 0.05);
    profile.quadraticCurveTo(0.53, 0.05, 0.53, 0.038);
    profile.lineTo(0.53, 0.001);
    profile.lineTo(0.489, -0.009);
    profile.lineTo(0.484, -0.023);
    profile.lineTo(0.442, -0.024);
    profile.quadraticCurveTo(0.409, -0.025, 0.394, -0.054);
    profile.lineTo(-0.394, -0.054);
    profile.quadraticCurveTo(-0.409, -0.025, -0.442, -0.024);
    profile.lineTo(-0.484, -0.023);
    profile.lineTo(-0.489, -0.009);
    profile.lineTo(-0.53, 0.001);
    profile.closePath();
    addHole(profile, -0.354, -0.034, 0.016);
    const pad = (z: number, thickness: number, bevel: number) => {
      const geo = new THREE.ExtrudeGeometry(profile, {depth: thickness, bevelThickness: bevel,
        bevelSize: bevel, bevelSegments: 3, curveSegments: 12});
      add("foam", bend(geo), 0, 0.405, face + z, 0x242528);
    };
    pad(0.0018, 0.012, 0.0015);
    const wells = [-0.282, -0.141, 0, 0.141, 0.282];
    for (const x of wells) {
      const well = new THREE.Path();
      well.absellipse(x, 0, 0.05, 0.039, 0, 2 * Math.PI, true, 0);
      profile.holes.push(well);
    }
    pad(0.0183, 0.064, 0.003);
    for (const sign of [-1, 1]) {
      const shoulder = new RoundedBoxGeometry(0.097, 0.008, 0.048, 3, 0.003);
      add("foam", bend(shoulder.translate(sign * 0.388, 0, 0)), 0, 0.46, face + 0.041, 0x242528);
    }
  }
  for (const y of [0, -0.05, 0.05]) {
    const rib = loft(80, 24, (u, a) => {
      const x = (u - 0.5) * 1.042;
      return [x, railUnderside + 0.053 + y + (y ? 0.003 : 0.047) * signedPower(Math.cos(a), 0.15),
        face - curve * x * x + depth / 2 * (signedPower(Math.sin(a), 0.15) - 1)];
    });
    atFace("beam", rib, 0, 0, 0, alloy);
  }
  for (const sign of [-1, 1]) {
    const x = sign * 0.355;
    const outline = new THREE.Shape();
    outline.moveTo(-sign * 0.011, 0.109);
    outline.quadraticCurveTo(sign * 0.013, 0.103, sign * 0.039, 0.065);
    outline.quadraticCurveTo(sign * 0.046, 0.057, sign * 0.046, 0.048);
    outline.lineTo(sign * 0.046, -0.069);
    outline.quadraticCurveTo(sign * 0.046, -0.081, sign * 0.034, -0.083);
    outline.lineTo(-sign * 0.027, -0.09);
    outline.lineTo(-sign * 0.054, -0.07);
    outline.lineTo(-sign * 0.054, -0.05);
    outline.lineTo(-sign * 0.05, -0.041);
    outline.lineTo(-sign * 0.05, 0.064);
    outline.lineTo(-sign * 0.021, 0.106);
    outline.quadraticCurveTo(-sign * 0.018, 0.11, -sign * 0.011, 0.109);
    for (const [dx, dy] of [[0,0], [-0.011,0.096], [0.034,-0.069], [-0.026,-0.075], [-0.043,-0.058]]) {
      addHole(outline, sign * dx, dy, dy ? 0.0038 : 0.0255);
    }
    const plate = (thickness: number) => new THREE.ExtrudeGeometry(outline, {depth: thickness,
      bevelThickness: 0.00018, bevelSize: 0.00018, bevelSegments: 2, curveSegments: 16});
    add("seal", plate(0.0016), x, 0.405, 1.735, 0x4e685e);
    add("beam", plate(0.003), x, 0.405, 1.737, alloy);
    const tube = piercedPlate(0.078, 0.114, 0.19, 0.008, [],
      [[0,0.027,0.07,0.051,0.005], [0,-0.027,0.07,0.051,0.005]]);
    deform(tube, (dx, y, z) => {
      const r = x + dx;
      return [dx, y, z > 0.1 ? face - depth - curve * r * r - 1.74 + z - 0.19 : z];
    });
    add("beam", tube, x, 0.405, 1.74, alloy);
  }
}

// Ordinary 802-000: photo silhouette fitted to the tow cap, lamp tips and lower return.
// Move the common skin and the front of the inserts together, not their rear mounting rings.
function fitOrdinaryApron(scene: THREE.Group, cover?: THREE.Mesh) {
  const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
  const q = new THREE.Vector3(), inv = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return;
    const key = m.userData.front981?.slice(frontPrefix.length);
    if (cover && m.name === frontPrefix + "chin__Car_Paint") m.userData.garagePartName = cover.name;
    const portal = key === "centre" || key === "duct";
    const side = !m.userData.frontSupplement && (key === "frameL" || key === "frameR" ||
      m.name === frontPrefix + "bladeBack");
    const skin = !m.userData.frontSupplement && key === "cover";
    if (m.userData.ordinarySource || (!skin && !portal && !side)) return;
    const geo = m.geometry, pos = geo.attributes.position;
    inv.copy(m.matrixWorld).invert();
    let moved = false;
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const x = Math.abs(q.x), y = q.y, z = q.z;
      if (y <= 0.118 || y >= 0.332 || x < 0.12 || z < 1.9) continue;
      let r = x;
      if (portal && cover?.userData.ordinarySource) {
        // PET 802-000 #6 and #28 share a seat. Keep the outlet and the radar opening fixed.
        const fit = smooth(x, 0.12, 0.195) * smooth(z + 0.23 * (y - 0.211), 2.045, 2.15);
        const v = clamp((y - 0.214) / 0.058, -1, 1);
        r -= fit * (0.063 - 0.057 * v) * smooth(x, 0.12, 0.334);
        q.z += fit * (0.011 + 0.005 * v + 0.4 * (x*x - r*r));
        q.y += fit * (0.004 - 0.003 * v);
      } else {
        if (x >= 0.59) continue;
        const centre = (-0.152 + 0.145 * smooth(y, 0.134, 0.276)) * smooth(x, 0.12, 0.345);
        const shoulder = (-0.069 + 0.089 * smooth(y, 0.157, 0.287)) * (1 - smooth(x, 0.416, 0.505));
        const inner = clamp(0.35 + (0.26 - y) * 0.72, 0.315, 0.412);
        const outer = clamp(0.394 + (0.26 - y) * 0.59, 0.392, 0.458);
        const blend = smooth(x, inner, outer);
        // Keep the centreOutlet seal plane fixed, including the reindexed ACC duct.
        const free = key === "duct" ? smooth(z + 0.23 * (y - 0.211), 2.0441, 2.07) : 1;
        const fit = free * smooth(y, 0.118, 0.16) * (1 - smooth(y, 0.268, 0.332)) *
          smooth(z + 0.4*x*x, 2.067, 2.142);
        r += fit * THREE.MathUtils.lerp(centre, shoulder, blend);
        q.z += 0.4 * (x*x - r*r);
        q.y += 0.003 * fit * smooth(x, 0.275, 0.397) * (1 - blend) * (1 - smooth(y, 0.156, 0.21));
      }
      if (r === x && q.y === y) continue;
      moved = true;
      q.x = Math.sign(q.x) * r;
      q.applyMatrix4(inv);
      pos.setXYZ(i, q.x, q.y, q.z);
    }
    if (moved && m.userData.frontSupplement) geo.computeVertexNormals();
  });
}

function reshapeSportApron(mesh: THREE.Mesh) {
  const g = mesh.geometry, pos = g.attributes.position;
  const local = mesh.matrixWorld.clone().invert(), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const x = Math.abs(p.x);
    const lower = 1 - THREE.MathUtils.smoothstep(p.y, 0.12, 0.295);
    const front = THREE.MathUtils.smoothstep(p.z, 1.79, 1.98);
    const wing = THREE.MathUtils.smoothstep(x, 0.4, 0.54);
    p.z += lower * front * (0.033 + wing * 0.014);
    p.y -= lower * front * (0.01 + 0.008 * wing);
    p.applyMatrix4(local);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
}

const sportEdge = [
  [-770.17, 67.879, 1880.307], [-762.779, 67.679, 1895.554], [-741.907, 67.038, 1937.188],
  [-712.164, 67.07, 1975.364], [-657.661, 69.624, 2022.629], [-595.772, 75.633, 2067.484],
  [-530.022, 82.324, 2113.96], [-466.521, 92.788, 2143.051], [-430.19, 97.474, 2154.786],
  [-427.212, 97.8, 2155.849], [-422.446, 98.356, 2156.944], [-420.861, 98.533, 2157.322],
  [-417.29, 98.836, 2158.169], [-325.603, 102.92, 2186.088], [-269.436, 104.073, 2196.163],
  [-161.874, 106.282, 2215.455], [1.908, 107.52, 2229.104], [165.684, 106.282, 2215.369],
  [270.565, 104.128, 2196.501], [329.397, 102.92, 2185.917], [421.07, 98.728, 2158.139],
  [423.554, 98.508, 2157.564], [424.64, 98.409, 2157.319], [430.989, 97.65, 2155.888],
  [433.968, 97.312, 2154.842], [470.293, 92.56, 2143.206], [533.778, 82.274, 2113.769],
  [599.503, 75.633, 2067.171], [661.369, 69.624, 2022.283], [715.848, 67.07, 1974.99],
  [745.57, 67.038, 1936.798], [766.421, 67.679, 1895.154], [773.803, 67.879, 1879.903],
];

function apronEdgeAt(x: number, edge: number[][], inset = 3) {
  let i = 1;
  while (i < edge.length - 1 && edge[i][0] < x) i++;
  const [x0, y0, z0] = edge[i - 1], [x1, y1, z1] = edge[i];
  const t = (x - x0) / (x1 - x0);
  const z = THREE.MathUtils.lerp(z0, z1, t);
  const y = THREE.MathUtils.lerp(y0, y1, t) - inset;
  return { y, z };
}

const spyderEdge = [
  [-801.494,71.577,1836.696], [-784.794,69.586,1836.58], [-776.187,68.807,1865.15],
  ...sportEdge, [-543.918,80.827,2104.281], [552.203,80.373,2100.774],
  [779.813,68.807,1864.743], [788.406,69.586,1836.169], [805.106,71.577,1836.276],
].sort(([a], [b]) => a - b);

function spyderTrayFront(x: number) {
  const r = Math.abs(x);
  return 2114 - 0.0004 * r * r - 0.45 * Math.max(0, r - 412);
}

function spyderTrayLevel(x: number, z: number) {
  const r = Math.abs(x);
  const pocket = THREE.MathUtils.smoothstep(z, 1858, 1936) * (1 - THREE.MathUtils.smoothstep(z, 2052, 2100));
  const drop = 17 * (1 - THREE.MathUtils.smoothstep(r, 184, 267)) + 5 * (1 - THREE.MathUtils.smoothstep(r, 317, 384));
  return 85.5 - 0.000043 * x * x - pocket * drop;
}

function addSpyderLower(add: AddMesh, bore: (shape: THREE.Shape, x: number, z: number, r: number) => void) {
  const dark = 0x17181a;
  const tray = new THREE.Shape();
  const rear = 1804, tip = 672;
  tray.moveTo(-tip, rear);
  tray.lineTo(tip, rear);
  for (let x = tip; x >= -tip; x -= 4) tray.lineTo(x, spyderTrayFront(x));
  tray.closePath();
  const seats = [-584, -442, -210, 0, 210, 442, 584];
  for (const x of seats) bore(tray, x, 1830, 4.5);
  const trayHeight = (x: number, z: number) => {
    const cx = 134 * THREE.MathUtils.clamp(Math.round(x / 134), -4, 4);
    const width = 52 - 0.035 * Math.max(0, Math.abs(cx) - 268);
    const d = Math.hypot(x - cx, Math.min(0, z - 1854 - width));
    const press = (1 - THREE.MathUtils.smoothstep(d, width - 13, width))
      * THREE.MathUtils.smoothstep(spyderTrayFront(x) - z, 12, 35);
    let collar = 0;
    if (z < 1850) {
      for (const seat of seats) {
        const r = Math.hypot(x - seat, z - 1830);
        if (r < 16) collar = (Math.abs(seat) <= 210 ? 5 : 2.5) * (1 - THREE.MathUtils.smoothstep(r, 7, 16));
      }
    }
    return spyderTrayLevel(x, z) - 5.5 * press + collar;
  };
  add("undertray", apronSkin(tray, x => ({start: rear, end: spyderTrayFront(x), rise: 0}), trayHeight, 56), 0, 0, 0, dark);

  const rail = (x: number) => apronEdgeAt(x, spyderEdge);
  const back = (x: number) => Math.abs(x) <= tip ? spyderTrayFront(x)
    : THREE.MathUtils.lerp(spyderTrayFront(tip), 1819.5, THREE.MathUtils.smoothstep(Math.abs(x), tip, 784));
  const flangeRear = (x: number) => {
    const r = Math.abs(x);
    const tongue = Math.max(...[0, 138, 278, 446, 606, 732].map(c => 1 - THREE.MathUtils.smoothstep(Math.abs(r - c), 16, 24)));
    return THREE.MathUtils.lerp(rail(x).z - 5 - 11 * tongue, 1819.5, THREE.MathUtils.smoothstep(r, 784, 790));
  };
  const bend = (x: number) => {
    const end = flangeRear(x);
    const start = Math.min(back(x), end - 24);
    return { start, end, rise: rail(x).y - spyderTrayLevel(x, start) };
  };
  const seat = (x: number, z: number) => {
    const { start, end, rise } = bend(x);
    const lift = rise * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 750, 782));
    return rail(x).y - lift * (1 - THREE.MathUtils.smoothstep(z, start, end));
  };
  const points = new Set(spyderEdge.map(([x]) => x));
  for (let x = -800; x <= 804; x += 4) points.add(x);
  const stations = [...points].sort((a, b) => a - b);
  const apron = new THREE.Shape(), flange = new THREE.Shape();
  const projection = (x: number) => 9 - 5 * THREE.MathUtils.smoothstep(Math.abs(x), 710, 795);
  for (const [i, x] of stations.entries()) {
    if (i === 0) {
      apron.moveTo(x, back(x));
      flange.moveTo(x, flangeRear(x));
    } else {
      apron.lineTo(x, back(x));
      flange.lineTo(x, flangeRear(x));
    }
  }
  for (const x of stations.slice().reverse()) {
    apron.lineTo(x, rail(x).z);
    flange.lineTo(x, rail(x).z + projection(x));
  }
  for (const shape of [apron, flange]) {
    shape.closePath();
    for (const x of [-794, 794]) bore(shape, x, 1828, 3.1);
  }
  add("cover", apronSkin(apron, bend, seat), 0, 0, 0, 0x28292a).userData.exteriorGrille = paintLayer("001");
  add("spoiler", apronSkin(flange, x => ({start: flangeRear(x), end: rail(x).z, rise: 0}), x => rail(x).y - 3, 1), 0, 0, 0, dark);
  const section = [[0,0], [4,0.7], [13,1.3], [15,1.1], [16,0.2], [16,-1.1], [15.6,-2],
    [13,-2.8], [11,-4.4], [9,-14.4], [8,-15.8], [6.2,-15.8], [5.3,-14.6], [6.6,-5], [5,-3.6], [0,-3]];
  const steps = stations.length - 1;
  add("spoiler", sweepProfile(steps, section, (u, [z, y]) => {
    const x = stations[Math.round(u * steps)], p = rail(x);
    const side = THREE.MathUtils.smoothstep(Math.abs(x), 320, 780);
    return [x / 1000, (p.y + y - Math.min(0, y + 3) * 0.69 * side) / 1000,
      (p.z + projection(x) + z * (1 - 0.49 * side)) / 1000];
  }), 0, 0, 0, 0x111214);
  for (const side of [-1, 1]) {
    const fold = [[1819.5,-3], [1816,-2.5], [1814,-1], [1813,2], [1813,23], [1816,23],
      [1816,3], [1817,1], [1819.5,0]];
    add("spoiler", sweepProfile(16, fold, (u, [z, y]) => {
      const x = side * 795 + (u - 0.5) * 10;
      return [x / 1000, (rail(x).y + y) / 1000, z / 1000];
    }), 0, 0, 0, 0x111214);
  }
}


function sportSeat(x: number) {
  const { y, z } = apronEdgeAt(x, sportEdge);
  const r = Math.abs(x);
  const relief = THREE.MathUtils.smoothstep(r, 220, 390) - THREE.MathUtils.smoothstep(r, 412, 530);
  const back = z - 94 + 55 * relief + 50 * THREE.MathUtils.smoothstep(r, 625, 770);
  return { y, z, back };
}

function addSportSpoiler(add: AddMesh, stations: number[], bore: (shape: THREE.Shape, x: number, z: number, r: number) => void) {
  const black = 0x17181a;
  const deck = new THREE.Shape();
  const flange = new THREE.Shape();
  const ends = stations.filter(x => Math.abs(x) <= 684);
  const depth = (x: number) => 15 - 6 * THREE.MathUtils.smoothstep(Math.abs(x), 630, 684);
  for (const [i, x] of stations.entries()) {
    const { back } = sportSeat(x);
    if (i === 0) deck.moveTo(x, back);
    else deck.lineTo(x, back);
  }
  for (const x of stations.slice().reverse()) deck.lineTo(x, sportSeat(x).z);
  deck.closePath();
  for (const side of [-1, 1]) {
    for (const r of [55, 149]) {
      addHole(deck, side * r, sportSeat(side * r).z - 59, 71, 34, 4);
    }
  }
  const tabs = [[0, 14], [148, 25], [306, 23], [518, 21]];
  for (const [i, x] of ends.entries()) {
    const tab = tabs.find(([cx, w]) => Math.abs(Math.abs(x) - cx) <= w);
    const z = sportSeat(x).z;
    if (i === 0) flange.moveTo(x, z);
    else if (!tab) flange.lineTo(x, z);
    else {
      const [cx, w] = tab;
      const d = w - Math.abs(Math.abs(x) - cx);
      flange.lineTo(x, z - 16 * THREE.MathUtils.smoothstep(d, 0, 4));
    }
  }
  for (const x of ends.slice().reverse()) flange.lineTo(x, sportSeat(x).z + depth(x));
  flange.closePath();
  for (const shape of [deck, flange]) bore(shape, 0, sportSeat(0).z - 8, 3.2);
  const bend = (x: number, drop = 0) => {
    const { back, y, z } = sportSeat(x);
    return { start: back + 2, end: z - 18, rise: y - 47 - drop };
  };
  for (const x of [-444, -218, 0, 218, 444]) {
    const { back, z } = sportSeat(x);
    const pad = new THREE.Shape();
    const length = Math.max(18, z - back - 35);
    roundedPath(pad, x, back + 9 + length / 2, 21, length, 4);
    for (const shape of [pad, deck]) bore(shape, x, back + 17, 3.4);
    add("spoiler", apronSkin(pad, bend), 0, -0.003, 0, black);
  }
  add("spoiler", apronSkin(deck, bend), 0, 0, 0, black);
  add("lip", apronSkin(flange, x => bend(x, 3)), 0, 0, 0, 0x111214);
  const profile = [[0,0], [4,0.6], [8,1.1], [10,0.9], [11,0], [11,-1.2], [10,-2.2],
    [7.8,-2.7], [6.6,-4], [4.4,-17], [3.6,-18], [1.8,-18], [1,-17], [2.8,-5], [2,-3.5], [0,-3]];
  const steps = ends.length - 1;
  add("lip", sweepProfile(steps, profile, (u, [z, y]) => {
    const x = ends[Math.round(u * steps)], seat = sportSeat(x);
    const taper = THREE.MathUtils.smoothstep(Math.abs(x), 365, 684);
    return [x / 1000, (seat.y + y - Math.min(0, y + 3) * 0.82 * taper) / 1000,
      (seat.z + depth(x) + z * (1 - 0.45 * taper)) / 1000];
  }), 0, 0, 0, 0x111214);
}

function sportCentreDuct(acc: boolean) {
  const pieces: THREE.BufferGeometry[] = [];
  const sections = [
    [0.19,0.109,0], [0.192,0.108,0.035], [0.194,0.103,0.12], [0.196,0.089,0.42],
    [0.196,0.069,0.68], [0.199,0.063,0.86], [0.21,0.061,0.9],
  ];
  pieces.push(loft(sections.length - 1, 96, (u,a) => {
    if (u === 0) return centreOutlet("boxster-sport", Math.round(a * 48 / Math.PI));
    const [w, h, t] = sections[Math.round(u*(sections.length - 1))];
    const v = signedPower(Math.sin(a), 0.29);
    const x = w * signedPower(Math.cos(a), 0.52);
    const relief = acc ? 0.012 * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.072, 0.11)) : 0;
    const y = 0.214 + h * v + Math.max(0, -v) *
      (0.025 * Math.sin(t * Math.PI) - relief * THREE.MathUtils.smoothstep(t, 0.24, 0.64));
    return [x, y, THREE.MathUtils.lerp(2.044 - 0.23 * (y - 0.211), 2.17 - 0.39 * x * x, t)];
  }, false));
  for (const sign of [-1, 1]) {
    const wing = (u: number, v: number, offset: number): [number, number, number] => {
      const outer = 0.348 - 0.033*v - 0.012*v*v;
      const x = 0.194 + u * (outer - 0.194);
      return [sign*x, 0.214 + v*0.061, 2.157 - 0.39*x*x + 0.008*u*u + offset];
    };
    pieces.push(loft(32,32,(u,a)=>wing(u,signedPower(Math.cos(a),0.25),0.002*signedPower(Math.sin(a),0.35))));
    for (let i=-7;i<=7;i++) {
      pieces.push(loft(20,10,(u,a)=>wing(u,(i+0.22*Math.cos(a))/8,0.004+0.004*Math.sin(a))));
    }
    pieces.push(loft(32,16,(u,a)=>wing(1+0.026*Math.cos(a),2*u-1,0.004+0.009*Math.sin(a))));
  }
  for (const top of [true, false]) {
    pieces.push(loft(72, 16, (u, a) => {
      const x = (u - 0.5) * (top ? 0.619 : 0.728);
      const y = (top ? 0.275 : 0.153) + (top ? 0.004 : 0.003) * signedPower(Math.cos(a), 0.3);
      const z = 2.159 - 0.39 * x * x + 0.005 * THREE.MathUtils.smoothstep(Math.abs(x), 0.18, 0.22);
      return [x, y, z + 0.009 * signedPower(Math.sin(a), 0.34)];
    }));
  }
  for (const sign of [-1, 1]) {
    const gap = acc ? 0.066 : 0;
    pieces.push(loft(24,16,(u,a)=>{
      const x = sign*(gap+u*(0.192-gap));
      return [x, 0.278 + 0.002*signedPower(Math.cos(a),0.32),
        2.11 - 0.16*x*x + 0.04*signedPower(Math.sin(a),0.28)];
    }));
  }
  const result = mergeGeometries(pieces);
  pieces.forEach(g => g.dispose());
  return result;
}

function addUpperStrut(add: AddMesh, side: string, sign: number) {
  const key = "brace" + side, color = 0x1c1e20;
  const path = new THREE.CatmullRomCurve3([
    [0.418, 0.318, 2.101], [0.428, 0.319, 2.101], [0.45, 0.347, 2.096],
    [0.47, 0.354, 2.094], [0.511, 0.363, 2.079], [0.565, 0.373, 2.046],
    [0.62, 0.382, 2.015], [0.669, 0.388, 1.984], [0.705, 0.391, 1.96],
    [0.728, 0.394, 1.943], [0.747, 0.403, 1.932],
  ].map(([x,y,z]) => new THREE.Vector3(x, y, z)));
  const point = (u: number, h: number, d: number): [number,number,number] => {
    const p = path.getPointAt(u), t = path.getTangentAt(u);
    const width = Math.hypot(t.z, t.x);
    return [sign * (p.x - d * t.z / width), p.y + h, p.z + d * t.x / width - 0.009 * THREE.MathUtils.smoothstep(u, 0, 0.19)];
  };
  const beam = (y: number, z: number, h: number, w: number) => {
    add(key, loft(96, 16, (u,a) => point(u, y + h * signedPower(Math.cos(a), 0.26),
      z + w * signedPower(Math.sin(a), 0.26))), 0, 0, 0, color);
  };
  beam(0.002, 0, 0.002, 0.016);
  for (const edge of [-1,1]) beam(-0.002, edge * 0.014, 0.004, 0.0016);
  for (let i = 0; i < 19; i++) {
    const rib = loft(5, 8, (u,a) => point((i + 0.5 + 0.39 * (2*u - 1) + 0.04 * Math.cos(a)) / 19,
      -0.003 + 0.003 * Math.sin(a), (i % 2 ? 1 : -1) * 0.013 * (2*u - 1)));
    add(key, rib, 0, 0, 0, color);
  }
  const eye = piercedPlate(0.043, 0.024, 0.004, 0.008, [[sign * 0.009,0,0.0044]]);
  const end = add(key, eye, sign * 0.749, 0.403, 1.931, color);
  end.rotation.y = sign * 0.59;
  const foot = piercedPlate(0.027, 0.033, 0.004, 0.005, [[0,0,0.004]]);
  add(key, foot.rotateX(-Math.PI/2), sign * 0.419, 0.312, 2.101, color);
  const seat = (g: THREE.BufferGeometry) => {
    g.rotateX(-Math.PI / 2 + 0.325).rotateZ(-sign * 0.114);
    add("spacer", g, sign * 0.698, sign > 0 ? 0.49225 : 0.49195, 1.888, color);
  };
  seat(piercedPlate(0.031, 0.021, 0.0025, 0.004, [[0,0,0.0048]]).translate(0,0,-0.003));
  seat(piercedPlate(0.03, 0.02, 0.009, 0.004, [], [[0,0,0.025,0.015,0.003]]).translate(0,0,-0.012));
  seat(new THREE.CylinderGeometry(0.006,0.007,0.01,36,1,true).rotateX(Math.PI/2).translate(0,0,-0.008));
}

export function hornWall(sign: number, y: number, z: number, depth = 0): [number, number, number] {
  return [sign * (0.44 - 0.32 * (z - 2.01) - depth), y, z - 0.32 * depth];
}

function addHornFunnel(add: AddMesh, side: string, sign: number) {
  const key = "guide" + side, color = 0x202225;
  const profile = [
    [0, 35, 40], [2, 36, 41], [4, 35, 40], [5, 34, 39], [15, 33, 39],
    [39, 30, 36], [48, 28, 33], [51, 29, 34], [53, 29, 34],
    [53, 26, 31], [48, 26, 31], [39, 28, 34], [15, 31, 37], [0, 32, 37], [0, 35, 40],
  ];
  add(key, loft(profile.length - 1, 80, (u, a) => {
    const [depth, w, h] = profile[Math.round(u * (profile.length - 1))];
    const y = signedPower(Math.sin(a), 0.35);
    const z = w * signedPower(Math.cos(a), 0.35) - 0.19 * depth + 0.12 * depth * y;
    return hornWall(sign, 0.25 + (h * y - 0.12 * depth) / 1000, 1.965 + z / 1000, depth / 1000);
  }, false), 0, 0, 0, color);
  for (const s of [-1, 1]) {
    const ear = piercedPlate(0.056, 0.012, 0.003, 0.002, [],
      [[-0.015,0,0.017,0.005,0.001],[0.015,0,0.017,0.005,0.001]]);
    ear.rotateX(Math.PI / 2).rotateY(sign * Math.atan2(1, 0.32));
    add(key, ear, ...hornWall(sign, 0.2515 + 0.04 * s, 1.965, 0.008), color);
  }
}

export const intakeSegments = 192;
function intakeRim(edges: number[][][]) {
  return edges.flatMap(edge => new THREE.CatmullRomCurve3(edge.map(([x,y,z]) => new THREE.Vector3(x,y,z)))
    .getPoints(intakeSegments / 4).slice(0, -1));
}

const standardRim = intakeRim([
  [[454,186,2066],[440,205,2074],[420,239,2084],[400,272,2095],[399,289,2096],[410,297,2094]],
  [[410,297,2094],[454,301,2086],[495,305,2071],[550,312,2045],[624,317,2000],
    [694,322,1955],[710,323,1945],[730,305,1942]],
  [[730,305,1942],[732,278,1940],[735,253,1922],[733,218,1916],[723,191,1913]],
  [[723,191,1913],[705,179,1917],[650,172,1947],[580,171,1991],[515,170,2030],[480,171,2051],[454,186,2066]],
]);
const sportRim = intakeRim([
  [[446,190,2092],[433,214,2092],[419,240,2093],[405,268,2095],[401,286,2095],[408,303,2093]],
  [[408,303,2093],[440,305,2089],[483,307,2075],[524,310,2055],[621,317,1997],
    [702,324,1946],[729,321,1934],[744,302,1928]],
  [[744,302,1928],[746,280,1928],[745,235,1929],[741,211,1930],[733,192,1933]],
  [[733,192,1933],[713,172,1943],[656,160,1979],[564,155,2040],[488,157,2081],[460,169,2089],[446,190,2092]],
]);

export function intakeMouth(sport: boolean, sign: number, i: number, offset: number, depth: number): [number, number, number] {
  const rim = sport ? sportRim : standardRim;
  const p = rim[i], a = rim[(i + 1) % intakeSegments], b = rim[(i + intakeSegments - 1) % intakeSegments];
  const dx = a.x - b.x, dy = a.y - b.y, k = offset / Math.hypot(dx, dy);
  return [sign * (p.x - dy * k) / 1000, (p.y + dx * k) / 1000, (p.z + depth) / 1000];
}

function addIntakeFrame(add: AddMesh, side: string, sign: number, sport: boolean, panels: THREE.Group | null) {
  const seat = [[0, 0], [5, 0], [5, 3], [3, 7], [2, 9], [0, 9], [-1, 7], [0, 0]];
  add("frame" + side, loft(seat.length - 1, intakeSegments, (u, a) => {
    const [offset, depth] = seat[Math.round(u * (seat.length - 1))];
    return intakeMouth(sport, sign, Math.round(a * intakeSegments / (2 * Math.PI)), offset, depth);
  }, false), 0, 0, 0, 0x191b1c);
  if (!sport) {
    addAuxiliaryLamp(add, side, sign);
    addSideRepeater(add, side, sign);
    const housing = panels?.getObjectByName(frontPrefix + "drl" + side);
    if (housing instanceof THREE.Mesh) {
      const shell = add("drl" + side, housing.geometry, 0, 0, 0, 0x17191b);
      shell.userData.exteriorGrille = "Exterior__front-bumper__SM_FrontKit_0000003_MAT_Light030_0__" + (sign > 0 ? "左" : "右");
    }
    for (const pos of ["upper", "lower"]) {
      const key = pos + side;
      const blade = panels?.getObjectByName(frontPrefix + key);
      if (blade instanceof THREE.Mesh) add(key, blade.geometry, 0, 0, 0, 0x161719);
      else {
        const placeholder = add(key, new RoundedBoxGeometry(0.39, 0.015, 0.02, 2, 0.005),
          sign * 0.545, pos === "upper" ? 0.274 : 0.218, 2.036, 0x161719);
        placeholder.rotation.set(0, sign * 0.51, sign * 0.08, "YXZ");
      }
    }
    addIntakeInsert(add, side, sign);
    return;
  }
  addUpperStrut(add, side, sign);
  addHornFunnel(add, side, sign);
  add("frame" + side, loft(56, 20, (u, a) => {
    const x = 0.501 + 0.228 * u;
    return [sign * x, 0.256 + 0.014 * u + 0.022 * (1 - u) ** 8 + 0.0035 * signedPower(Math.cos(a), 0.42),
      2.205 - 0.506 * x * x + 0.026 * signedPower(Math.sin(a), 0.28)];
  }), 0, 0, 0, 0x181a1b);
}

type PanelPoint = (x: number, y: number, depth: number) => [number, number, number];

function spyderOpening(outline: number[][], point: PanelPoint) {
  const line = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true);
  const edge = line.getSpacedPoints(240);
  const normals = edge.map((_, i) => edge[(i + 1) % 240].clone().sub(edge[(i + 239) % 240]).normalize());
  const rimPoint = (i: number, offset: number, z: number) => {
    const p = edge[i], v = normals[i];
    return point(p.x + offset * v.y, p.y - offset * v.x, z);
  };
  return { edge, point, rimPoint };
}

const centreOpening = spyderOpening([
  [-348,177], [-337,199], [-306,241], [-292,249], [-236,254], [236,254], [292,249],
  [306,241], [337,199], [348,177], [326,170], [0,170], [-326,170],
].reverse(), (x, y, z) => [x / 1000, y / 1000, 2.17 + z / 1000 - 0.0000004 * x * x]);

function sideOpening(sign: number) {
  return spyderOpening([
    [412,263], [429,230], [467,174], [488,162], [555,163], [695,174], [730,186],
    [746,211], [750,298], [736,326], [706,329], [636,322], [519,302], [447,286], [420,280],
  ], (x, y, z) => [sign * x / 1000, y / 1000,
    2.193 - 0.000000495 * x * x + z / 1000 + 0.00013 * Math.max(0, 250 - y)]);
}

export function centreOutlet(version: FrontFit["version"], i: number): [number, number, number] {
  let x: number, y: number;
  if (version === "spyder") {
    const p = centreOpening.edge[i], dx = p.x / 339, dy = (p.y - 215) / 46;
    const scale = Math.pow(dx ** 24 + dy ** 24, -1 / 24);
    const { opening } = spyderPack;
    x = spyderPack.x + opening.halfWidth * dx * scale;
    y = opening.y + opening.halfHeight * dy * scale;
    return [x, y, 2.018 + spyderPack.slope * (y - opening.y)];
  } else if (version === "boxster-sport") {
    const a = i * Math.PI * 2 / 96;
    x = 0.19 * signedPower(Math.cos(a), 0.52);
    y = 0.214 + 0.109 * signedPower(Math.sin(a), 0.29);
  } else {
    const [u, v] = centreContour[i];
    x = 0.19 * u;
    y = 0.214 + 0.109 * v;
  }
  return [x, y, 2.044 - 0.23 * (y - 0.211)];
}

// Centre only: the scanned intake is a long bell mouth with rounded
// shoulders, not a straight transition. Keep the actual painted opening
// and the 240 samples of the centre seal as the two fixed boundaries.
function spyderCentreScoop(){
  const lip=[[0,0,0],[.10,0,0],[.20,0,0],[.30,0,0],[.40,0,0],[.50,0,0],
    [.60,0,0],[.70,0,0],[.80,0,0],[.88,0,0],[.94,0,0],[.98,0,0],
    [1,0,-1],[1,-2,1],[1,-3,4],[1,-1,6],[1,-2,7],[1,-6,7]];
  return loft(lip.length-1,240,(u,_a,i)=>{
    const [t,dz,offset]=lip[Math.round(u*(lip.length-1))];
    const throat=centreOutlet("spyder",i);
    if(t===0)return throat;
    const mouth=centreOpening.rimPoint(i,offset,-11+dz);
    if(t===1)return mouth;
    const [x,y,z]=throat;
    const lateral=t*t*(2.6-1.6*t);
    const vertical=t*(1.14+t*(.72-.86*t));
    const belly=Math.sin(Math.PI*t)**2;
    const low=Math.max(0,(spyderPack.opening.y-y)/spyderPack.opening.halfHeight);
    return [THREE.MathUtils.lerp(x,mouth[0],lateral),
      THREE.MathUtils.lerp(y,mouth[1],vertical)+low*(.016*belly+.012*Math.sin(Math.PI*t)),
      THREE.MathUtils.lerp(z,mouth[2],t)+.006*belly];
  },false);
}

export function spyderDuct(sign: number) {
  if(!sign)return spyderCentreScoop();
  const opening = sideOpening(sign);
  const sections = [[0,0,0], [0.025,0,0], [0.08,0,0], [0.2,0,0], [0.36,0,0], [0.55,0,0],
    [0.61,0,0], [0.66,0,0], [0.71,0,0], [0.78,0,0], [0.87,0,0], [0.96,0,0],
    [1,0,-1], [1,0,6], [1,-2,7], [1,-6,7]];
  return loft(sections.length - 1, 240, (u, a) => {
    const [t, dz, offset] = sections[Math.round(u * (sections.length - 1))];
    const i = Math.round(a * 120 / Math.PI);
    const mouth = new THREE.Vector3(...opening.rimPoint(i, offset, -11 + dz));
    const dx = (opening.edge[i].x - 584) / 173;
    const dy = (opening.edge[i].y - 243) / 82;
    const scale = Math.pow(dx ** 8 + dy ** 8, -1 / 8);
    const x = 0.14 * dx * scale, y = 0.131 * dy * scale;
    const rear = new THREE.Vector3(sign * (0.59 + x * Math.cos(0.44) + 0.066 * Math.sin(0.44)), 0.25 + y,
      1.735 - x * Math.sin(0.44) + 0.066 * Math.cos(0.44));
    const p = rear.lerp(mouth, t);
    if (sign < 0) {
      const distance = p.clone().sub(probeSeat).dot(probeAxis);
      const weight = 1 - THREE.MathUtils.smoothstep(p.distanceTo(probeSeat), 0.016, 0.042);
      p.addScaledVector(probeAxis, -distance * weight);
    }
    return p.toArray();
  }, false);
}

function spyderScreen(add: AddMesh, frame: string, grille: string, rear: string,
  opening: ReturnType<typeof spyderOpening>, pitch: number) {
  const { edge, point, rimPoint } = opening;
  const rim = (key: string, profile: number[][], color: number) => {
    add(key, loft(profile.length - 1, 240, (u, a) => {
      const [offset, z] = profile[Math.round(u * (profile.length - 1))];
      return rimPoint(Math.round(a * 120 / Math.PI), offset, z);
    }, false), 0, 0, 0, color);
  };
  const front = frame === "centre";
  const lead = front ? 49 : 13;
  const wall = [[1,lead], [0.3,lead-0.4], [0,lead-1.4], [0,3], [0.4,2.2], [1.5,1.8],
    [4,1.8], [5,1.8], [5,-2], [7,-2], [8,-1], [8,3], [8,5]];
  if (front) wall.push([4,16], [4,lead-2], [3.8,lead-0.5], [3,lead], [1,lead]);
  rim(frame, wall, 0x1c1e21);
  if (front) {
    const apron = [[8,5],[10,5],[18,1],[22,0],[22,-2],[17,-1],[10,3],[8,3]];
    add(frame, loft(apron.length - 1, 240, (u, a) => {
      const [offset, z] = apron[Math.round(u * (apron.length - 1))];
      const i = Math.round(a * 120 / Math.PI);
      const { x, y } = edge[i];
      const wing = THREE.MathUtils.smoothstep(Math.abs(x), 295, 344) * (1 - THREE.MathUtils.smoothstep(y, 179, 215));
      const [px, py, pz] = rimPoint(i, offset + Math.max(0, offset - 10) * wing, z);
      const flare = wing * THREE.MathUtils.smoothstep(offset, 10, 22);
      return [px + Math.sign(x) * 0.013 * flare, py - 0.009 * flare, pz - 0.008 * flare];
    }, false), 0, 0, 0, 0x191a1c);
  }
  rim(rear, [[7,-2], [7,-8], [6,-11], [-1,-11], [-2,-9], [-2,-2], [5,-2], [7,-2]], 0x25282a);
  rim(grille, [[-2,-2], [5,-2], [5,1.8], [4,1.8], [1.5,1.8], [-2,1.8], [-3,1], [-3,-1.2], [-2,-2]], 0x111315);
  const fabric = edge.map((_, i) => {
    const [x, y] = rimPoint(i % 240, -1.7, 0);
    return new THREE.Vector3((front ? x : Math.abs(x)) * 1000, y * 1000, 0);
  });
  spyderWeave(add, grille, fabric, point, pitch);
}

function spyderSideRims(cover: THREE.Mesh) {
  const { position } = cover.geometry.attributes;
  const index = cover.geometry.index!;
  const rim = new Map<number, [number, number]>();
  for (let i = 0; i < index.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index.getX(i + j), b = index.getX(i + (j + 1) % 3);
      if (!rim.delete(b * position.count + a)) rim.set(a * position.count + b, [a, b]);
    }
  }
  const edges = [new Map<string, THREE.Vector3>(), new Map<string, THREE.Vector3>()];
  for (const [a] of rim.values()) {
    const p = new THREE.Vector3().fromBufferAttribute(position, a).applyMatrix4(cover.matrixWorld).multiplyScalar(1000);
    const x = Math.abs(p.x);
    if (x < 380 || x > 781 || p.y < 141 || p.y > 395 || p.z < 1900 || p.z > 2143) continue;
    edges[Number(p.x > 0)].set(p.toArray().map(q => Math.round(q * 100)).join(), p);
  }
  const theta = (p: THREE.Vector3) => Math.atan2(p.y - 256, Math.abs(p.x) - 588);
  return edges.map(e => [...e.values()].sort((a, b) => theta(a) - theta(b)));
}

function spyderLampSeat(point: PanelPoint) {
  const outline = new THREE.Path();
  roundedPath(outline, 588, 0, 280, 26, 12.5);
  const corners = outline.getSpacedPoints(160);
  const local: PanelPoint = (x, h, depth) => point(x,
    348 + 0.146 * (x - 588) - 0.00024 * (x - 588) ** 2 + h, 28 + 0.07 * (x - 588) + depth);
  const slot = (i: number, inset: number, depth: number) => {
    const q = corners[i];
    return local(q.x - inset * (q.x - 588) / 140, q.y * (1 - inset / 13), depth);
  };
  return { local, slot };
}

function addSpyderLamp(add: AddMesh, side: string, seat: ReturnType<typeof spyderLampSeat>) {
  const { local, slot } = seat;
  const lamp = "drl" + side;
  const shell = 0x24272b;
  const bezel = [[4.5,-13],[4.4,-10],[3.5,-3],[3.6,-1],[4.3,-0.2],[5.2,-0.4],[5.6,-2],[5.6,-14],[4.5,-13]];
  add(lamp, loft(bezel.length - 1, 160, (u, a) => {
    const [inset, z] = bezel[Math.round(u * (bezel.length - 1))];
    return slot(Math.round(a * 80 / Math.PI), inset, z);
  }, false), 0, 0, 0, 0x41474e);
  const blade = (u: number) => {
    const tip = THREE.MathUtils.smoothstep(u, 0, 0.14);
    const round = Math.sqrt(1 - THREE.MathUtils.clamp((u - 0.967) / 0.033, 0, 1) ** 2);
    return { x: 460 + u * 256, y: -2.1 * (1 - tip), h: (2.8 + 4.55 * tip) * Math.max(0.08, round) };
  };
  const glass = add(lamp, loft(120, 32, (u, a) => {
    const { x, y, h } = blade(u);
    return local(x, y + h * signedPower(Math.cos(a), 0.68), -5.5 + 7.6 * signedPower(Math.sin(a), 0.66));
  }), 0, 0, 0, 0x84929e);
  if (glass.material instanceof THREE.MeshPhysicalMaterial) {
    glass.material.clearcoat = 0.95;
    glass.material.roughness = 0.21;
  }
  add(lamp, loft(128, 20, (u, a) => {
    const { x, y, h } = blade(0.018 + u * 0.969);
    const flute = 0.17 * Math.cos(64 * Math.PI * u);
    return local(x, y + h * 0.59 * Math.cos(a), 1.6 + (1.2 + flute) * Math.sin(a));
  }), 0, 0, 0, 0xd3e0e4);
  add(lamp, loft(96, 32, (u, a) => {
    const x = 453 + 270 * u;
    const end = THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, 0.06);
    return local(x, (5 + end * 5.8) * signedPower(Math.cos(a), 0.26),
      -22 + (8 + end * 1.1) * signedPower(Math.sin(a), 0.26));
  }), 0, 0, 0, shell);
  addLampBack(add, side, local, true);
}

function addLampBack(add: AddMesh, side: string, local: PanelPoint, spyder: boolean) {
  const lamp = "drl" + side, module = "drlModule" + side;
  const shell = 0x24272b, alloy = 0x899098;
  const place = (key: string, g: THREE.BufferGeometry, x: number, y: number, z: number, color = shell) => {
    deform(g, (dx, dy, dz) => local(x + dx * 1000, y + dy * 1000, z + dz * 1000));
    add(key, g, 0, 0, 0, color);
  };
  if (spyder) {
    for (const x of [492, 675]) {
      place(lamp, piercedPlate(0.021, 0.028, 0.003, 0.002, [[0, 0.007, 0.003]],
        [[0, -0.0015, 0.009, 0.004, 0.001]]), x, 20, -23);
      for (const s of [-1, 1]) {
        place(lamp, new THREE.BoxGeometry(0.002, 0.026, 0.004).rotateX(0.46), x + 9 * s, 18, -27);
      }
    }
    place(lamp, piercedPlate(0.016, 0.023, 0.003, 0.002, [], [[0, 0.004, 0.006, 0.008, 0.001]]), 573, 17, -26);
  } else {
    add(lamp, loft(42, 24, (u, a) => {
      const y = 8 * signedPower(Math.cos(a), 0.32);
      const front = -6 - Math.max(y, 0) * 0.5;
      return local(486 + 212 * u, y, -31 + (front + 31) * (1 + signedPower(Math.sin(a), 0.28)) / 2);
    }), 0, 0, 0, shell);
  }
  const barrel = (r: number, depth: number) => new THREE.CylinderGeometry(r, r, depth, 32).rotateX(Math.PI / 2);
  place(lamp, barrel(0.006, 0.009), 514, 0, -35);
  place("drlCap", barrel(0.0074, 0.003), 514, 0, -41, 0x393d42);
  place("drlCap", barrel(0.0062, 0.004), 514, 0, -44.5);
  const pad = (key: string, offset: number, color: number) => {
    add(key, loft(48, 24, (u, a) => {
      const step = THREE.MathUtils.smoothstep(u, 0.11, 0.36);
      return local(578 + 111 * u, 4 * step + (7 + 4 * step) * signedPower(Math.cos(a), 0.32),
        -39 + offset * (1 + signedPower(Math.sin(a), 0.32)));
    }), 0, 0, 0, color);
  };
  pad(lamp, 4.5, shell);
  pad(module, -2, alloy);
  const fins = Array.from({ length: 9 }, (_, i) => {
    const h = 9 + 8 * Math.sin(Math.PI * i / 10);
    return new RoundedBoxGeometry(0.002, 0.019, h / 1000, 1, 0.0006).translate(i * 0.006, 0, -h / 2000);
  });
  place(module, mergeGeometries(fins), 612, 4, -42.8, alloy);
  place(module, piercedPlate(0.015, 0.027, 0.003, 0.003, [[0, 0.008, 0.0026], [0, -0.008, 0.0026]]),
    600, 2, -45.5, alloy);
  place(module, piercedPlate(0.021, 0.016, 0.012, 0.003, [], [[0, 0, 0.015, 0.01, 0.002]]), 675, 3, -55);
  for (let i = -1; i <= 1; i++) place(module, new THREE.BoxGeometry(0.001, 0.003, 0.009), 675 + i * 4, 3, -47, alloy);
}

function spyderSideFace(add: AddMesh, side: string, sign: number, lip: THREE.Vector3[], opening: ReturnType<typeof spyderOpening>) {
  const frame = "frame" + side, black = 0x1c1e21;
  const { rimPoint } = opening;
  const seat = spyderLampSeat(opening.point);
  const { slot } = seat;
  addSpyderLamp(add, side, seat);
  const throat = opening.edge.slice(0, 240).map((_, i) => new THREE.Vector3(...rimPoint(i, 1, 13)).multiplyScalar(1000));
  const lamp = Array.from({ length: 160 }, (_, i) => new THREE.Vector3(...slot(i, 0, 0)).multiplyScalar(1000));
  const xy = (p: THREE.Vector3) => new THREE.Vector2(sign * p.x, p.y);
  const panel = new THREE.BufferGeometry().setFromPoints([...lip, ...throat, ...lamp]);
  panel.setIndex(THREE.ShapeUtils.triangulateShape(lip.map(xy), [throat.map(xy), lamp.map(xy)]).flat());
  panel.scale(0.001, 0.001, 0.001).computeVertexNormals();
  const face = add(frame, panel, 0, 0, 0, black);
  const reveal = [[0,0],[1,0.5],[1.8,0.3],[2.4,-0.5],[2.8,-3],[3.6,-12],[4.5,-13]];
  add(frame, loft(reveal.length - 1, 160, (u, a) => {
    const [inset, depth] = reveal[Math.round(u * (reveal.length - 1))];
    return slot(Math.round(a * 80 / Math.PI), inset, depth);
  }, false), 0, 0, 0, black);
  return face;
}

function spyderRearStruts(add: AddMesh) {
  const { edge, rimPoint } = centreOpening;
  for (const x of [-150, 150]) {
    const feet: THREE.Vector3[][] = [];
    for (let i = 0; i < 240; i++) {
      if ((edge[i].x > x) === (edge[i + 1].x > x)) continue;
      const [l, r] = edge[i].x < edge[i + 1].x ? [i, i + 1] : [i + 1, i];
      feet.push([[l,-9],[r,-9],[r,-2],[l,-2]].map(([index, z]) => new THREE.Vector3(...rimPoint(index, -2, z))));
    }
    add("backCentre", loft(12, 4, (u, a) => {
      const i = Math.round(a * 2 / Math.PI);
      const p = feet[0][i].clone().lerp(feet[1][i], u);
      p.z -= (i >= 2 ? 1 : -1) * 0.0008 * THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, 0.18);
      return p.toArray();
    }, false), 0, 0, 0, 0x191b1d);
  }
}

function spyderBrace(add: AddMesh, side: string, opening: ReturnType<typeof spyderOpening>) {
  const profile = [[7,-2],[7,-8],[9,-11],[11,-11],[11,-9],[9,-8],[9,-3],[8,-2]];
  const color = 0x222427;
  const strip = sweepProfile(80, profile, (u, [offset, z]) =>
    opening.rimPoint(149 + Math.round(80 * u), offset, z));
  add("brace" + side, strip, 0, 0, 0, color);
  const tab = new THREE.Shape();
  tab.moveTo(176,-11);
  for (let i = 177; i <= 190; i++) tab.lineTo(i,-11);
  tab.lineTo(186,-34);
  tab.quadraticCurveTo(185.5,-37,184.5,-37);
  tab.lineTo(180,-37);
  tab.quadraticCurveTo(179,-37,178.5,-34);
  tab.closePath();
  const hole = new THREE.Path();
  hole.absellipse(182.2,-29,1.1,3.9,0,Math.PI * 2,false,0);
  tab.holes.push(hole);
  const ear = new THREE.ExtrudeGeometry(tab, { depth: 2, bevelEnabled: false, curveSegments: 12 });
  deform(ear, (t, z, depth) => {
    const i = Math.floor(t), r = 11 + (-11 - z) * 0.17 - depth;
    const a = new THREE.Vector3(...opening.rimPoint(i, r, z));
    return a.lerp(new THREE.Vector3(...opening.rimPoint(i + 1, r, z)), t - i).toArray();
  });
  add("brace" + side, ear, 0, 0, 0, color);
}

function addSpyderVent(add: AddMesh, cover: THREE.Mesh) {
  const rails: number[][][] = [[], []];
  const pos = cover.geometry.attributes.position, p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(cover.matrixWorld).multiplyScalar(1000);
    if (Math.abs(p.x) > 415 || p.z < 1950) continue;
    const t = p.y - 490 - 0.000035 * p.x * p.x;
    if (Math.abs(Math.abs(t) - 12) < 0.07) rails[Number(t > 0)].push(p.toArray());
  }
  for (const rail of rails) {
    if (rail.length < 2) return;
    rail.sort(([a], [b]) => a - b);
  }
  const point: PanelPoint = (x, t, h) => {
    const u = (t + 22) / 44;
    const a = apronEdgeAt(x, rails[0], 0), b = apronEdgeAt(x, rails[1], 0);
    return [x / 1000, (THREE.MathUtils.lerp(a.y, b.y, u) + 0.85 * h) / 1000,
      (THREE.MathUtils.lerp(a.z, b.z, u) + 0.53 * h) / 1000];
  };
  const perimeter = (angle: number, w: number, r: number) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    const k = Math.atan2(Math.abs(s), Math.abs(c)) * 64 / Math.PI;
    const bend = THREE.MathUtils.clamp((k - 2) / 4, 0, 1) * Math.PI / 2;
    const t = Math.sign(s) * ((r - 9) * Math.min(1, k / 2) + 9 * Math.sin(bend));
    const x = (w - 12) * Math.min(1, (32 - k) / 26) + 12 * Math.cos(bend);
    return new THREE.Vector3(Math.sign(c) * (x + 0.24 * t * THREE.MathUtils.smoothstep(x, 330, 398)), t, 0);
  };
  const outlet = (a: number) => {
    const { x, y } = perimeter(a, 404, 19);
    return point(x, y, -4.5);
  };
  const ring = (key: string, section: (number[] | typeof outlet)[], color: number) => {
    add(key, loft(section.length - 1, 512, (u, a) => {
      const row = section[Math.round(u * (section.length - 1))];
      if (typeof row === "function") {
        const index = Math.round(a * 256 / Math.PI);
        const lo = index - index % 4;
        return new THREE.Vector3(...row(lo * Math.PI / 256))
          .lerp(new THREE.Vector3(...row((lo + 4) * Math.PI / 256)), (index - lo) / 4).toArray();
      }
      const [w, r, h] = row;
      const { x, y } = perimeter(a, w, r);
      return point(x, y, h);
    }, false), 0, 0, 0, color);
  };
  const black = 0x1b1c1e;
  ring("frameTop", [[401,17,-1.8], [401,17,2.1], [401.7,17.7,3.2], [403,19,3.6],
    [419,26.5,3.1], [422,28,2.2], [422,28,1.1], [420,26,0.8], [405,22,0.16],
    [406,20,0], [406,20,-1.8], [401,17,-1.8]], black);
  const rib = [[-3,-1.5], [-3,1.8], [-2,3], [0,3.2], [2,3], [3,1.8], [3,-1.5], [0,-1.5]];
  const step = (401 - 12) / (26 * 4);
  for (const station of [-68, -23, 23, 68]) {
    add("frameTop", loft(16, rib.length, (u, a) => {
      const [dx, h] = rib[Math.round(a * rib.length / (2 * Math.PI))];
      const t = 34 * u - 17;
      const end = THREE.MathUtils.smoothstep(Math.abs(t), 13, 17);
      const x = station * step + THREE.MathUtils.lerp(dx, Math.sign(dx) * step, end);
      const seat = h < 0 ? -1.8 : h < 2 ? 0 : 2.1;
      return point(x, t, THREE.MathUtils.lerp(h, seat, end));
    }, false), 0, 0, 0, black);
  }
  ring("grilleTop", [[401,17,-1.8], [406,20,-1.8], [406,20,-4], outlet,
    [400,16,-4.5], [400,16,-2.6], [401,17,-1.8]], 0x111315);
  const edge = Array.from({length: 513}, (_, i) => perimeter(i * Math.PI / 256, 401, 17));
  spyderWeave(add, "grilleTop", edge, (x, t, z) => point(x, t, -3.3 + z * 0.64), 9);
  return outlet;
}

function spyderWeave(add: AddMesh, grille: string, edge: THREE.Vector3[], point: PanelPoint, pitch: number) {
  const xyz: number[] = [], triangles: number[] = [];
  for (const slope of [-0.82, 0.82]) {
    const intercepts = edge.map(p => p.y - slope * p.x);
    for (let b = Math.min(...intercepts) + pitch / 2; b < Math.max(...intercepts); b += pitch) {
      const ends = [];
      for (let i = 0; i < edge.length - 1; i++) {
        const a = intercepts[i], c = intercepts[i + 1];
        if ((a > b) === (c > b)) continue;
        ends.push(THREE.MathUtils.lerp(edge[i].x, edge[i + 1].x, (b - a) / (c - a)));
      }
      ends.sort((a, c) => a - c);
      for (let pair = 1; pair < ends.length; pair += 2) {
        const start = ends[pair - 1], stop = ends[pair];
        const count = Math.max(1, Math.ceil((stop - start) / 16));
        for (let i = 0; i <= count; i++) {
          const x = THREE.MathUtils.lerp(start, stop, i / count), y = b + slope * x;
          const id = xyz.length / 3;
          for (let j = 0; j < 6; j++) {
            const angle = j * Math.PI / 3, offset = 0.049 * pitch * Math.cos(angle);
            xyz.push(...point(x - slope * offset, y + offset, 0.82 * Math.sin(angle) + slope * 0.44));
            const a = id + j, c = id + (j + 1) % 6;
            if (i) triangles.push(a - 6, c - 6, a, a, c - 6, c);
          }
        }
      }
    }
  }
  const wires = new THREE.BufferGeometry();
  wires.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  wires.setIndex(triangles);
  wires.computeVertexNormals();
  add(grille, wires, 0, 0, 0, 0x292b2d);
}

// 981SP 105-017 / 802-001. Shared installation plane in car metres.
// Positive Z points forward: the top of the Spyder pack leans into the nose.
export const spyderPack = {
  x: -.005, y: .211, z: 1.966, slope: .23, halfWidth: .222, halfHeight: .116,
  opening: { y: .204, halfWidth: .220, halfHeight: .114 },
};

function packZ(y: number) {
  return spyderPack.z + spyderPack.slope * (y - spyderPack.y);
}

export function spyderBearing(sign: number) {
  const upperY = .299, lowerY = .114;
  return {
    x: spyderPack.x + sign * .267,
    upperY, upperZ: packZ(upperY),
    lowerY, lowerZ: packZ(lowerY),
  };
}

function addSpyderCradle(add: AddMesh, outlet?: (angle: number) => [number, number, number]) {
  const charcoal = 0x222528;
  const frame = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) =>
    add("radFrame", g, x, y, z, charcoal);
  const cx = spyderPack.x;
  // #16 (workshop view #7) is an open pressed scoop. The rear edge
  // of the upper guide lands on the swept flange, not on a box lid.
  const crown = (s: number) => .359 + .037 * s ** 4;
  const lipZ = (s: number) => 1.902 - .036 * s * s;
  const width = .297;
  const discharge = (u: number, a: number): [number, number, number] => {
    const span = signedPower(Math.cos(a), .36), v = signedPower(Math.sin(a), .36);
    const x = THREE.MathUtils.lerp(cx + width * span, .292 * span, u);
    const y = THREE.MathUtils.lerp(crown(span), .468 + .006 * v, u);
    const z = THREE.MathUtils.lerp(lipZ(span) + .026 * (1 - v),
      1.943 - .46 * x * x - .020 * v, u * u);
    return [x, y, z];
  };
  const rise = THREE.MathUtils.smoothstep;
  // Stations run from the folded sill over the transverse roll to the
  // swept top. The centre pressing fades into the two flat margins.
  const stations = [
    [.080,1.904], [.085,1.901], [.092,1.900], [.103,1.900], [.114,1.902],
    [.127,1.900], [.141,1.900], [.159,1.905], [.173,1.911], [.186,1.921],
    [.202,1.926], [.219,1.931], [.238,1.931], [.256,1.926], [.271,1.921],
    [.283,1.918], [.298,1.913], [.316,1.907], [.331,1.903], [.346,1.901], [.359,1.902],
  ];
  const back = (s: number, y: number, z: number) => {
    const flare = rise(y, .273, .359);
    const spine = (1 - rise(Math.abs(s), .021, .071)) * rise(y, .123, .166) * (1 - rise(y, .267, .316));
    return [cx + s * (.267 + (width - .267) * flare), y + (crown(s) - .359) * flare,
      z + (lipZ(s) - 1.902) * flare + .009 * spine];
  };
  const count = stations.length;
  // Stitch each station to its own reverse face; a triangle fan across the
  // concave ends would fill the cutaways beside the coolant branches.
  const ends: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    const j = 2 * count - 1 - i;
    ends.push(i, i + 1, j, j, i + 1, j - 1);
  }
  frame(loft(96, count * 2, (u, _, i) => {
    const rear = i >= count;
    const [h, d] = stations[rear ? 2 * count - 1 - i : i];
    const [x, y, z] = back(1 - 2 * u, h, d);
    return [x, y, z - (rear ? .003 : 0)];
  }, ends));
  const throat = loft(24, 128, discharge, false);
  const turn = loft(36, 128, (u, a) => {
    const [x0,y0,z0]=discharge(1,a);
    const v=signedPower(Math.sin(a),.36);
    const [x,y,z]=outlet?.(a)??[.402*signedPower(Math.cos(a),.35),.488+.012*v,2.105-.48*x0*x0-.012*v];
    // Hold the roof behind the beam until the lower skin clears its cap.
    // At the last ring use the exact edge from addSpyderVent.
    const t=1-u,w=u*(1.08+u*(.84-.92*u));
    return [THREE.MathUtils.lerp(x0,x,w),
      y0*t*t*t+3*u*t*t*(y0+.005)+3*u*u*t*(y-.013)+u*u*u*y,
      z0*t*t*t+3*u*t*t*(z0+.032)+3*u*u*t*(z-.054)+u*u*u*z];
  }, false);
  const upperGuide = mergeGeometries([throat, turn]);
  throat.dispose();
  turn.dispose();
  add("ductTop", upperGuide, 0, 0, 0, charcoal);

  // Rolled lip, stepped lower shelf and the narrow return at its leading edge.
  frame(loft(96, 16, (u, a) => {
    const s = 2 * u - 1;
    return [cx + width * s, crown(s) + .002 * signedPower(Math.cos(a), .28),
      lipZ(s) + .005 * signedPower(Math.sin(a), .28)];
  }));
  const reach = (x: number) => 1.949 - .015 * rise(Math.abs(x), .207, .211);
  frame(loft(104, 16, (u, a) => {
    const x = .534 * (u - .5);
    return [cx + x, .080 + .0025 * signedPower(Math.cos(a), .2),
      THREE.MathUtils.lerp(1.901, reach(x), .5 + .5 * signedPower(Math.sin(a), .22))];
  }));
  frame(loft(48, 12, (u, a) => [cx + .411 * (u - .5),
    .077 + .004 * signedPower(Math.cos(a), .24), 1.948 + .0015 * signedPower(Math.sin(a), .22)]));
  for (const sign of [-1, 1]) {
    // Paired triangular stampings on the front of the curved shell.
    const gusset = new THREE.Shape();
    gusset.moveTo(-1.920, .268);
    gusset.lineTo(-1.945, .268);
    gusset.lineTo(-1.910, .309);
    gusset.lineTo(-1.904, .309);
    gusset.closePath();
    const web = new THREE.ExtrudeGeometry(gusset, {depth: .044, bevelSegments: 2,
      bevelThickness: .0012, bevelSize: .0012});
    // Narrow the crest so the two cheeks form triangular pressed facets.
    deform(web, (x, y, z) => [x, y, (z - .022) * (1 - .62 * rise(y, .268, .309))]);
    frame(web.rotateY(Math.PI / 2), cx + sign * .182);
    const toe = new THREE.Shape();
    toe.moveTo(-1.902, .082);
    toe.lineTo(-1.912, .082);
    toe.lineTo(-1.902, .097);
    toe.closePath();
    frame(new THREE.ExtrudeGeometry(toe, {depth: .003, bevelEnabled: false})
      .rotateY(Math.PI / 2), cx + sign * .151 - .0015);
  }
  for (const sign of [-1, 1]) {
    const { x, upperY, upperZ, lowerY, lowerZ } = spyderBearing(sign);
    // Open saddle at the top, a pierced web and a lower pivot eye. The
    // diagonal legs follow the forward rake rather than the Boxster fork.
    const side = new THREE.Shape();
    side.moveTo(-1.902, .079);
    side.lineTo(-1.899, .103);
    side.lineTo(-1.911, .175);
    side.lineTo(-1.925, .206);
    side.lineTo(-1.923, .264);
    side.lineTo(-1.895, .329);
    side.lineTo(-1.930, .335);
    side.lineTo(-upperZ - .028, .332);
    side.lineTo(-upperZ - .028, upperY + .025);
    side.lineTo(-upperZ, upperY + .025);
    side.absarc(-upperZ, upperY, .025, Math.PI / 2, -Math.PI / 2, true);
    side.lineTo(-upperZ - .022, upperY - .025);
    side.lineTo(-lowerZ - .021, lowerY + .014);
    side.quadraticCurveTo(-lowerZ - .018, .080, -lowerZ, .079);
    side.closePath();
    const relief = new THREE.Path();
    relief.moveTo(-1.926, .141);
    relief.lineTo(-1.946, .146);
    relief.lineTo(-1.978, .258);
    relief.lineTo(-1.938, .258);
    relief.lineTo(-1.935, .225);
    relief.closePath();
    side.holes.push(relief);
    addHole(side, -lowerZ, lowerY, .0063);
    const cheek = new THREE.ExtrudeGeometry(side, { depth: .006, bevelSize: .00045,
      bevelThickness: .00045, bevelSegments: 2, curveSegments: 24 });
    frame(cheek.rotateY(Math.PI / 2), x - .003);
    for (let i = 0; i < 5; i++) {
      const y = .138 + .029 * i;
      const rib = loft(6, 12, (u, a) => [sign * (.004 + .007 * (1 - u)) * signedPower(Math.cos(a), .22),
        .0016 * signedPower(Math.sin(a), .2), u * .019]);
      frame(rib, x + sign * .004, y, packZ(y) - .002);
    }
    const foot = piercedPlate(.043, .041, .004, .006, [[sign * .012, 0, .0048]]);
    frame(foot.rotateX(-Math.PI / 2), x + sign * .012, .079, lowerZ - .006);
    // The folded shoulder ties the side saddle to the wing of the upper lip.
    const wing = loft(18, 16, (u, a) => {
      const t = rise(u, 0, 1);
        const w = .267 + (width - .267) * t;
      const z = THREE.MathUtils.lerp(1.908, lipZ(1), t);
      return [cx + sign * w + .0025 * signedPower(Math.cos(a), .18),
        THREE.MathUtils.lerp(.326, crown(1), u),
        z + (.047 - .007 * u) * (.5 - .5 * signedPower(Math.sin(a), .24))];
    });
    frame(wing);
    const boss = new THREE.CylinderGeometry(0.012, 0.012, 0.003, 40, 1, true);
    frame(boss.rotateZ(Math.PI / 2), x + sign * 0.0045, lowerY, lowerZ);
    const pinProfile = [[0,-0.016], [0.0045,-0.016], [0.006,-0.014], [0.006,0.006],
      [0.013,0.006], [0.013,0.009], [0.011,0.01], [0.004,0.01], [0.004,0.001], [0,0.001]];
    const pin = new THREE.LatheGeometry(pinProfile.map(([r,h]) => new THREE.Vector2(r,h)), 48);
    add("pivot", pin.rotateZ(-sign * Math.PI / 2), x, lowerY, lowerZ, 0x525659);
  }
}

function addSpyderArches(add: AddMesh, cover: THREE.Mesh) {
  const { index, attributes } = cover.geometry;
  if (!index) return;
  const vertices = Array.from({ length: attributes.position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(attributes.position, i).applyMatrix4(cover.matrixWorld).multiplyScalar(1000));
  const walls: THREE.Triangle[][] = [[], []];
  for (let i = 0; i < index.count; i += 3) {
    const a = vertices[index.getX(i)];
    if (Math.abs(a.x) > 800 && a.z < 1700) {
      walls[Number(a.x > 0)].push(new THREE.Triangle(a, vertices[index.getX(i + 1)], vertices[index.getX(i + 2)]));
    }
  }
  for (const sign of [-1, 1]) {
    addSpyderArch(add, cover, walls[Number(sign > 0)], sign);
  }
}

function addSpyderArch(add: AddMesh, cover: THREE.Mesh, wall: THREE.Triangle[], sign: number) {
  const side = sign === 1 ? "L" : "R";
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(-sign, 0, 0));
  const hit = new THREE.Vector3();
  const edge = new THREE.CatmullRomCurve3([
    [1605, 80], [1607, 110], [1611, 150], [1613, 190], [1611, 230], [1608, 270],
    [1602, 310], [1591, 350], [1576, 390], [1571, 400],
  ].map(([z, y]) => new THREE.Vector3(0, y, z)));
  const steps = 132, spans = 12;
  const rows = edge.getPoints(steps).map(({ y, z }, i) => {
    const tip = THREE.MathUtils.smoothstep(y, 378, 400);
    const width = 43 - 10 * i / steps - 19 * tip, rear = z + 5 + 3 * tip;
    const strip = wall.filter(({ a, b, c }) => Math.min(a.y, b.y, c.y) <= y && Math.max(a.y, b.y, c.y) >= y);
    const surface = Array.from({ length: spans + 1 }, (_, j) => {
      ray.origin.set(sign * 1000, y, rear + width * j / spans);
      let x = -Infinity;
      for (const { a, b, c } of strip) {
        if (ray.intersectTriangle(a, b, c, false, hit)) x = Math.max(x, hit.x * sign);
      }
      return x;
    });
    return { y, rear, width, tip, surface };
  });
  if (rows.some(r => !r.surface.every(Number.isFinite))) return;
  const face = Array.from({ length: spans + 1 }, (_, i) => [i / spans, 0.8]);
  const film = [...face.map(([t]) => [t, 0]), ...face.slice().reverse()];
  const blade = [...face, [1, 2.4], [0.97, 3.8], [0.79, 5.6], [0.23, 10],
    [0.12, 10.6], [0.05, 10.3], [0, 9], [0, 7]];
  for (const profile of [film, blade]) {
    const adhesive = profile === film;
    const geometry = loft(rows.length - 1, profile.length, (u, angle) => {
      const { y, rear, width, tip, surface } = rows[Math.round(u * (rows.length - 1))];
      const [t, depth] = profile[Math.round(angle * profile.length / (2 * Math.PI))];
      const j = Math.min(spans - 1, Math.floor(t * spans));
      const skin = THREE.MathUtils.lerp(surface[j], surface[j + 1], t * spans - j);
      const x = skin + 0.15 + Math.min(depth, 0.8) + Math.max(0, depth - 0.8) * (1 - 0.35 * u - 0.34 * tip);
      return [sign * x / 1000, y / 1000, (rear + t * width) / 1000];
    });
    geometry.applyMatrix4(cover.matrixWorld.clone().invert());
    cover.add(add((adhesive ? "film" : "wing") + side, geometry, 0, 0, 0, adhesive ? 0x393838 : 0x191b1d));
  }
}

function addSpyderFront(add: AddMesh, cover?: THREE.Mesh) {
  const dark = 0x191b1d;
  spyderScreen(add, "centre", "grilleCentre", "backCentre", centreOpening, 15);
  spyderRearStruts(add);
  const fits: (() => void)[] = [];
  const rims = cover && spyderSideRims(cover);
  add("duct", spyderDuct(0), 0, 0, 0, dark);
  addSpyderCradle(add, cover && addSpyderVent(add, cover));
  for (const sign of [-1, 1]) {
    const side = sign > 0 ? "L" : "R";
    const opening = sideOpening(sign);
    spyderScreen(add, "frame" + side, "grille" + side, "back" + side, opening, 15);
    if (rims && cover) {
      const lip = rims[Number(sign > 0)];
      const panel = spyderSideFace(add, side, sign, lip, opening);
      const toLocal = cover.matrixWorld.clone().invert();
      const anchors = lip.map(p => p.clone().multiplyScalar(0.001).applyMatrix4(toLocal));
      fits.push(() => {
        cover.updateWorldMatrix(true, false);
        panel.updateWorldMatrix(true, false);
        const matrix = panel.matrixWorld.clone().invert().multiply(cover.matrixWorld);
        const pos = panel.geometry.attributes.position, p = new THREE.Vector3();
        anchors.forEach((anchor, i) => {
          p.copy(anchor).applyMatrix4(matrix);
          pos.setXYZ(i, p.x, p.y, p.z);
        });
        pos.needsUpdate = true;
        panel.geometry.computeVertexNormals();
        panel.geometry.computeBoundingSphere();
      });
    }
    spyderBrace(add, side, opening);
    addSideRepeater(add, side, sign, true);
    addFasciaMounts(add, side, sign, "spyder");
  }
  if (cover) addSpyderArches(add, cover);
  return () => fits.forEach(fit => fit());
}

export function prepareStandardFront(scene: THREE.Group, version: FrontFit["version"] = "boxster", panels: THREE.Group | null = null) {
  const sport = version === "boxster-sport", spyder = version === "spyder";
  const sources: THREE.Mesh[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (o instanceof THREE.Mesh && o.name.startsWith("Exterior__front-bumper__SM_FrontKit")) sources.push(o);
  });
  if (!sources.some(m => m.name === inletMeshes.centre)) return;
  const variant = spyder ? spyderIntakes : sport ? sportIntakes : null;
  const cover = sources.find(m => m.name === paintLayer("001"));
  for (const mesh of sources) {
    const name = mesh.name;
    if (!sport && /_MAT_(Glass067_0|Light030_0__(左|右))$/.test(name)) mesh.userData.frontBlank = true;
    if (name.endsWith("__part_001__Car_Paint")) {
      tag(mesh, "cover");
      refine(mesh);
      refine(mesh);
      const cuts = skinCuts();
      if (mesh.userData.ordinarySource) cuts.push(["chin", p => 0.14 - p.y]);
      if (spyder) cuts.push(["port", p => p.y - 0.47, p => 0.414 - p.x, p => p.x + 0.414,
        p => p.y - 0.478 - 0.035 * p.x ** 2, p => 0.502 + 0.035 * p.x ** 2 - p.y]);
      split(mesh, "cover", cuts, sport || spyder);
    }
    if (mesh.userData.ordinarySource && name.endsWith("_trim")) {
      tag(mesh, name.endsWith("__front_center_trim") ? "centre" : name.endsWith("__right_front_trim") ? "frameL" : "frameR");
      mesh.material = new THREE.MeshStandardMaterial({color: 0x151617, side: THREE.DoubleSide, roughness: 0.72});
      mesh.userData.preserveGarageMaterial = true;
      continue;
    }
    if (!spyder && /__(left_front|right_front)_trim$/.test(name)) refine(mesh);
    if (/__part_00[67]__Car_Paint$/.test(name)) mesh.userData.frontBlank = true;
    if (name === inletMeshes.duct || (cover && name.startsWith(frontPaint) && /__part_0(0[4589]|1[0135])__Car_Paint$/.test(name))) {
      if (cover && !cover.userData.ordinarySource && (name === paintLayer("013") || name === paintLayer("015"))) {
        mesh.userData.garagePartName = cover.name;
        tag(mesh, "cover");
        continue;
      }
      mesh.removeFromParent();
      mesh.geometry.dispose();
      continue;
    }
    if (name.endsWith("__front_center_trim")) {
      if (!sport && !spyder) { refine(mesh); refine(mesh); }
      split(mesh, "centre", sport ? [
        ["blank", p => 0.27 - Math.abs(p.x), p => 2.113 - p.z, p => p.y - 0.162],
        ["spoilerTrim", p => 0.151 - p.y, p => 0.423 - p.x, p => p.x + 0.423],
        ["spoiler", p => 0.15 - p.y],
        ["spoiler", p => p.y - 0.275],
        ["spoiler", p => p.x + p.y * 0.55 - 0.476],
        ["spoiler", p => -p.x + p.y * 0.55 - 0.476],
      ] : spyder ? [
        ["blank", p => 0.168 - p.y, p => 2.176 - 0.4 * p.x * p.x - p.z, p => 0.39 - Math.abs(p.x)],
        ["chin", p => 0.164 - p.y],
        ["chin", p => p.x + 0.49 * p.y - 0.46],
        ["chin", p => -p.x + 0.49 * p.y - 0.46],
        ["blank", p => 2.183 - 0.4 * p.x * p.x - p.z],
      ] : [
        ["chin", p => 0.146 - p.y],
        ["chin", p => 0.162 + 0.014 * THREE.MathUtils.smoothstep(Math.abs(p.x), 0.316, 0.403) - p.y,
          p => p.z + 0.4 * p.x * p.x - 2.19],
        ["chin", p => p.y - 0.274],
        ["chin", p => Math.abs(p.x) + 0.6 * Math.max(p.y, 0.18) - 0.498, p => p.z + 0.4 * p.x * p.x - 2.186],
      ], sport || spyder);
    }
    if (/__(left|right)_front_trim$/.test(name)) {
      const side = name.endsWith("__right_front_trim") ? "L" : "R";
      const sign = side === "L" ? 1 : -1;
      if (spyder) {
        split(mesh, "blank", [["washer" + side, p => p.y - 0.475]]);
        if (mesh.userData.frontBlank) {
          mesh.removeFromParent();
          mesh.geometry.dispose();
        }
        continue;
      }
      const returns: Cut[] = sport ? [] : [
        ["chin", p => 0.502 - sign * p.x + 0.42 * Math.max(0, p.y - 0.334),
          p => p.y - 0.285 - 0.05 * THREE.MathUtils.smoothstep(sign * p.x, 0.39, 0.505),
          p => p.z + 0.4 * p.x * p.x - 2.201],
      ];
      split(mesh, "frame" + side, [
        [sport ? "washer" + side : "blank", p => p.y - 0.475],
        ...returns,
        ["bladeBack", p => sign * p.x - 0.503, p => 0.73 - sign * p.x,
          p => p.y - 0.245, p => (sport ? 0.276 : 0.28) + 0.04 * (0.73 - sign * p.x) - p.y, p => p.z - 1.932],
        ["bladeBack", p => sign * p.x - (sport ? 0.503 : 0.448), p => 0.522 - sign * p.x,
          p => p.y - (sport ? 0.28 : 0.245), p => 0.306 - p.y, p => p.z - 2.065],
      ], sport);
    }
  }

  const group = new THREE.Group();
  group.name = "Front981Supplements";
  scene.add(group);
  const black = 0x17181a, alloy = 0x777b80;
  function add(key: string, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, color = black) {
    const plastic = color !== alloy;
    const recessed = key === "duct";
    const material = new THREE.MeshPhysicalMaterial({
      color: recessed ? 0x090a0b : color,
      roughness: key === "foam" ? 0.89 : plastic ? (recessed ? 0.76 : 0.44) : 0.36,
      metalness: plastic ? 0 : 0.6,
      specularIntensity: plastic ? (recessed ? 0.08 : 0.24) : 1,
      envMapIntensity: plastic ? 0.12 : 0.7,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.name = frontPrefix + key;
    mesh.userData.preserveGarageMaterial = true;
    mesh.userData.frontSupplement = true;
    if (key === "floorFront" || key === "undertray") mesh.userData.underShield = true;
    const ref = key === "floorFront" ? floorRef(2) : variant?.get(key) ?? commonIntakes.get(key);
    if (ref) mesh.userData.exteriorGrille = ref;
    else if (key.startsWith("acc") && key !== "accSensor" || (!sport && !spyder && key === "lip"))
      mesh.userData.exteriorGrille = inletMeshes.centre;
    else if (!sport && !spyder && /^(upper|lower|insert)[LR]$/.test(key))
      mesh.userData.exteriorGrille = key.endsWith("L") ? inletMeshes.frameL : inletMeshes.frameR;
    else if (spyder && (key === "drlL" || key === "drlR"))
      mesh.userData.exteriorGrille = "Exterior__front-bumper__SM_FrontKit_0000003_MAT_Light030_0__" + (key === "drlL" ? "左" : "右");
    tag(mesh, key);
    group.add(mesh);
    return mesh;
  }
  const rounded = (w: number, h: number, d: number, radius = 0.003) =>
    new RoundedBoxGeometry(w, h, d, 3, radius);

  addAbsorber(add, alloy, version);
  addFrontFloor((key, ...args) =>
    add(!spyder && key === "cover" ? "floorFront" : key, ...args), version);
  addTowBack(add, scene.getObjectByName(frontPrefix + "tow__Car_Paint"));
  if (spyder) {
    const fit = addSpyderFront(add, cover);
    addPlateHolders(add, true);
    addAmbientProbe(add);
    return fit;
  }
  add("carrier", loft(48, 24, (u, angle) => {
    const x = (u - 0.5) * 1.14;
    const edge = 0.86 + 0.14 * Math.min(1, 30 * u, 30 * (1 - u));
    return [x, 0.105 + edge * 0.019 * signedPower(Math.cos(angle), 0.42),
      2.113 - 0.34 * x * x + edge * 0.0275 * signedPower(Math.sin(angle), 0.42)];
  }), 0, 0, 0, alloy);
  for (const acc of [false, true]) {
    const duct = add("duct", sport ? sportCentreDuct(acc) : centreDuct());
    duct.userData.fit = { middle: true, acc };
    if (!acc) continue;
    const relief: Cut[] = [-1, 1].map(sign => [
      "port", p => p.y - 0.278, p => p.z - 2.03, p => 2.09 - p.z,
      p => sign * p.x - (carrierAxis - 0.011), p => carrierAxis + 0.011 - sign * p.x,
    ]);
    if (sport) relief.push(["port", p => p.y - 0.28, p => p.z - 2.09, p => 2.144 - p.z,
      p => p.x + 0.061, p => 0.061 - p.x]);
    split(duct, "duct", relief);
  }
  if (!sport) {
    for (const kind of ["plain", "middle", "radar"] as const) {
      const frame = add("centre", centreFrame(kind), 0, 0, 0, 0x17191b);
      frame.userData.fit = kind === "middle" ? { middle: true } : { middle: false, acc: kind === "radar" };
      frame.material.roughness = 0.56;
      frame.material.specularIntensity = 0.18;
    }
    const trimFit = { acc: true, middle: false };
    add("acc", distanceTrim(), 0, 0, 0, 0x1d1f21).userData.fit = trimFit;
    for (const sign of [-1, 1]) {
      const wall = piercedPlate(0.023, 0.071, 0.0025, 0.003, [], [[0, 0.008, 0.009, 0.025, 0.002]]);
      const flange = add("acc", wall, sign * 0.102, 0.219, 2.145, 0x181a1d);
      flange.rotation.y = sign * Math.PI / 2;
      flange.userData.fit = trimFit;
    }
  }
  addAccSupports(add);
  addDistanceUnit(add);
  for (const sign of [1, -1]) {
    const side = sign > 0 ? "L" : "R";
    add("carrier", rounded(0.045, 0.038, 0.12), sign * 0.51, 0.105, 1.97, alloy);
    addFasciaMounts(add, side, sign, version);
    addIntakeFrame(add, side, sign, sport, panels);
    if (sport) addLampBack(add, side, (x, y, z) => {
      const r = x - 588;
      return [sign * (620 + 0.836 * r + 0.546 * z) / 1000,
        (354 + 0.062 * r - 0.00032 * r * r + y) / 1000,
        (2056 - 0.52 * r - 0.0008 * r * r + 0.84 * z) / 1000];
    }, false);
    addParkingAid(add, side, sign, false);
    addParkingAid(add, side, sign, true, sport);
    const port = add("cover", new THREE.CylinderGeometry(0.0114, 0.0116, 0.006, 48, 1, true),
      sign * 0.301, 0.35, sign > 0 ? 2.184 : 2.183, 0x252628);
    port.rotation.set(Math.PI / 2, sign * 0.22, 0, "YXZ");
    port.userData.fit = { park: true };
    if (cover) port.userData.exteriorGrille = cover.name;
    const guideSeat = add("cover", piercedPlate(0.046, 0.018, 0.009, 0.003,
      [[0, 0, 0.0035]]), sign * 0.246, 0.285, 2.12);
    guideSeat.rotation.y = sign * 0.22;
    guideSeat.userData.fit = { middle: true };
  }
  if (!sport) fitOrdinaryApron(scene, cover);
  addPlateHolders(add);
  addAmbientProbe(add);
}
