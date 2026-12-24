import * as THREE from "three";
import { mergeGeometries, mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";
import atfSplit from "./pdk-atf-split-981.json";
import changeover20 from "./pdk-changeover20-981.json";
import coolerNecks from "./pdk-cooler-neck-981.json";
import frontValveFit from "./pdk-front-valve4-981.json";
import gearCarrier from "./pdk-gear-carrier-981.json";
import hose7 from "./pdk-hose7-981.json";
import hose8Lod from "./pdk-hose8-lod-981.json";
import hose8Wall from "./pdk-hose8-wall-981.json";
import housingNeck from "./pdk-housing-neck-981.json";
import neckGasket from "./pdk-neck-gasket-981.json";
import pipeFaces from "./pdk-pipe-faces-981.json";
import rearValveFit from "./pdk-valve4-981.json";
import type { FrontFit } from "./exterior-981";

// PDK pieces in casing coordinates. The two pipe groups are not individual SKUs.
const parts = [
  { key: "cooler", name: "变速箱 ATF 换热器",
    pos: "360-000 · 25", oem: "9G2.307.017.00", legacy: ["tripo_part_0"] },
  { key: "flange", name: "变速箱左侧法兰" },
  { key: "longFlangeSeal22", name: "PDK 长半轴法兰油封",
    pos: "320-005 · 22", oem: "9G1.332.804.00", createGeometry: longFlangeSeal22 },
  { key: "housingNeck23", name: "PDK 长半轴法兰壳体管",
    pos: "320-005 · 23", oem: "9G1.321.059.00", createGeometry: () => fittedCasting(housingNeck) },
  // WM 392519: one shared opening and five eyelets on the inboard face of #23.
  { key: "neckGasket14", name: "PDK 长半轴法兰壳体管密封垫",
    pos: "320-005 · 14", oem: "9G1.321.259.00", createGeometry: () => fittedCasting(neckGasket) },
  { key: "pipes", name: "变速箱上部管束" },
  { key: "lines", name: "变速箱外接管" },
  { key: "gearOilCooler", name: "变速箱齿轮油散热器",
    pos: "360-000 · 1", oem: "9G2.307.019.00", legacy: ["tripo_part_1", "tripo_part_4"] },
  { key: "gearOilCoolerSeal", name: "变速箱齿轮油换热器密封件",
    pos: "360-000 · 2", oem: "9G2.307.241.00", legacy: ["tripo_part_9"], createGeometry: gearOilCoolerSeal },
  { key: "upperEndCap", name: "变速箱后上锁紧盖", pos: "320-000 · 2", oem: "9G1.321.360.00" },
  { key: "lowerEndCap", name: "变速箱后下锁紧盖", pos: "320-000 · 3", oem: "9G2.321.361.00" },
  { key: "upperEndCapSeal", name: "变速箱后上锁紧盖密封环",
    pos: "320-000 · 7", oem: "9G2.302.377.00", createGeometry: upperEndCapSeal },
  { key: "lowerEndCapSeal", name: "变速箱后下锁紧盖密封环",
    pos: "320-000 · 8", oem: "9G1.302.375.00", createGeometry: lowerEndCapSeal },
  { key: "parkingLever", name: "变速箱外置换挡杆（驻车锁止杆）",
    pos: "320-005 · 2", oem: "9G1.324.135.00", createGeometry: parkingLever },
  { key: "parkingShaftSeal", name: "PDK 驻车锁轴油封",
    pos: "320-005 · 4", oem: "970.324.805.00", createGeometry: parkingShaftSeal },
  { key: "atfFrontHoseClamp", name: "PDK ATF 换热器前端冷却液软管卡箍",
    pos: "360-000 · 16", oem: "999.512.589.09", createGeometry: () => atfHoseClamp("front") },
  { key: "atfRearHoseClamp", name: "PDK ATF 换热器后端冷却液软管卡箍",
    pos: "360-000 · 16", oem: "999.512.589.09", createGeometry: () => atfHoseClamp("rear") },
  { key: "atfFrontRetainer", name: "PDK ATF 冷却管固定板（换热器前端）",
    pos: "360-000 · 27", oem: "9G1.307.245.00", createGeometry: () => atfRetainer("front") },
  { key: "atfRearRetainer", name: "PDK ATF 冷却管固定板（换热器后端）",
    pos: "360-000 · 27", oem: "9G1.307.245.00", createGeometry: () => atfRetainer("rear") },
  { key: "atfLineRetainer", name: "PDK ATF 进回油管共用固定板（变速箱端）",
    pos: "360-000 · 31", oem: "9G2.307.255.00", createGeometry: atfLineRetainer },
  { key: "pan", name: "变速箱 ATF 油底壳",
    pos: "320-005 · (10)", oem: "9G1.321.025.01" },
] as const;
const prefix = "PDK981__";
// Keep the front mesh ID for saved selections. PET #7 is one three-way hose,
// not three service parts or a hose bundled with a clamp.
const coolantHose7 = {
  key: "pipeFrontValveHose", name: "PDK 正程冷却液三通软管",
  pos: "360-000 · 7", oem: "9G2.307.075.01", legacy: ["tripo_part_3"],
} as const;
// PET 360-000/8 is one service assembly, including the paired hoses and the tee.
const coolantHose8 = {
  key: "pipeCoolantHose8", name: "PDK 冷却液软管管路总成",
  pos: "360-000 · 8", oem: "9G2.307.076.01", legacy: ["tripo_part_12"],
} as const;
const coolantHose22 = {
  key: "pipeCoolantHose22", name: "PDK 正程冷却液软管（后调节阀至弯头）",
  pos: "360-000 · 22", oem: "9G2.307.074.00",
} as const;
// PET 360-000/28 runs from the rear cooler port to the lower fork of #31.
const atfReturn28 = {
  key: "atfReturn28", name: "PDK ATF 机油回流管路",
  pos: "360-000 · 28", oem: "9G2.307.087.05", legacy: ["tripo_part_7"],
} as const;
const atfReturnCoolerSeal30 = {
  key: "atfReturnCoolerSeal30", name: "PDK ATF 回油管密封环（28 号管换热器端）",
  pos: "360-000 · 30", oem: "9G1.307.891.00",
} as const;
// PET 360-000/29 runs from the upper fork of #31 to the front cooler port.
const atfSupply29 = {
  key: "atfSupply29", name: "PDK ATF 进油管（正程）",
  pos: "360-000 · 29", oem: "9G2.307.085.05", legacy: ["tripo_part_5"],
} as const;
const atfSupplyCoolerSeal30 = {
  key: "atfSupplyCoolerSeal30", name: "PDK ATF 进油管密封环（29 号管换热器端）",
  pos: atfReturnCoolerSeal30.pos, oem: atfReturnCoolerSeal30.oem,
} as const;
const atfReturnCaseSeal30 = {
  key: "atfReturnCaseSeal30", name: "PDK ATF 回油管密封环（28 号管变速箱端）",
  pos: atfReturnCoolerSeal30.pos, oem: atfReturnCoolerSeal30.oem,
} as const;
const atfSupplyCaseSeal30 = {
  key: "atfSupplyCaseSeal30", name: "PDK ATF 进油管密封环（29 号管变速箱端）",
  pos: atfReturnCoolerSeal30.pos, oem: atfReturnCoolerSeal30.oem,
} as const;
// PET 360-000/4 has two installed instances. Keep their mesh identities and
// legacy links separate: front at #8, rear at #22. Other circuits use this SKU too.
const frontValve4 = {
  key: "pipeValveFront", name: "PDK 冷却液调节阀（前）",
  pos: "360-000 · 4", oem: "9P1.317.233", legacy: ["tripo_part_8"],
} as const;
const rearValve4 = {
  key: "pipeValveRear", name: "PDK 冷却液调节阀（后）",
  pos: "360-000 · 4", oem: "9P1.317.233", legacy: ["tripo_part_10"],
} as const;
const frontVacuum15 = {
  key: "pipeFrontVacuum15", name: "PDK 前换向阀至调节阀真空软管",
  pos: "360-000 · 15", oem: "9G1.307.675.00",
} as const;
const vacuum19 = {
  key: "pipeVacuum19", name: "PDK 真空分配器（三通，非运动排气）",
  pos: "360-000 · 19", oem: "928.573.727.05",
} as const;
const vacuum10 = {
  key: "pipeVacuum10", name: "PDK 真空短管（连接套管至分配器，4×1 mm，截取 40 mm）",
  pos: "360-000 · 10", oem: "000.043.205.01",
} as const;
const vacuum17 = {
  key: "pipeVacuum17", name: "PDK 真空连接套管（换向阀至分配器侧，3.5×2×28 mm）",
  pos: "360-000 · 17", oem: "999.239.040.40",
} as const;
// PET specifies the stock tube number; #18 is cut to length.
const vacuum18 = {
  key: "pipeVacuum18", name: "PDK 换向阀至后调节阀真空管（5×1 mm，截取 600 mm）",
  pos: "360-000 · 18", oem: "900.918.005.40",
} as const;
const rearVacuum11 = {
  key: "pipeRearVacuum11", name: "PDK 后调节阀真空管连接弯头",
  pos: "360-000 · 11", oem: "948.110.126.00",
} as const;
const changeoverVacuum11 = {
  key: "pipeChangeoverVacuum11", name: "PDK 换向阀真空管连接弯头（后调节阀侧）",
  pos: rearVacuum11.pos, oem: rearVacuum11.oem,
} as const;
// PET 360-000 shows this casting behind #2 without its own position or SKU.
const gearSeat = {
  key: "gearOilCoolerSeat", name: "变速箱齿轮油散热座", pos: "360-000 · 无编号",
} as const;
const valveBracket5 = {
  key: "valveBracket5", name: "PDK 后调节阀支架",
  pos: "360-000 · 5", oem: "9G2.307.411.01",
} as const;
const valveBracket6 = {
  key: "valveBracket6", name: "PDK 前调节阀及换向阀支架",
  pos: "360-000 · 6", oem: "9G2.307.409.00", legacy: ["tripo_part_16"],
} as const;
// PET 360-000/20 occurs twice. Only the near station replaces the single
// legacy oil-cooling mesh; the far station has its own selectable identity.
const changeover20Front = {
  key: "changeover20Front", name: "PDK 换向阀（前调节阀侧）",
  pos: "360-000 · 20", oem: "7PP.906.270", legacy: ["tripo_part_11"],
} as const;
const changeover20Rear = {
  key: "changeover20Rear", name: "PDK 换向阀（后调节阀侧）",
  pos: changeover20Front.pos, oem: changeover20Front.oem,
} as const;
// PET lists different SKUs for CG205 and CG225; V448 alone cannot select one.
const shortFlange15 = {
  key: "shortFlange15", name: "PDK 右侧短半轴法兰", pos: "320-005 · 15",
} as const;
const hoseHolder9 = {
  key: "hoseHolder9", name: "PDK 双槽管路支架（25/25）",
  pos: "360-000 · 9", oem: "999.507.281.40",
} as const;
const hoseHolder13 = {
  key:"hoseHolder13", name:"PDK 回水软管单槽支架（23-C）",
  pos:"360-000 · 13", oem:"999.507.793.40",
} as const;
const splitParts = [
  hoseHolder13,
  shortFlange15,
  gearSeat, coolantHose7, coolantHose8, hoseHolder9, coolantHose22, atfReturn28, atfSupply29,
  atfReturnCoolerSeal30, atfSupplyCoolerSeal30, atfReturnCaseSeal30, atfSupplyCaseSeal30,
  frontValve4, rearValve4, rearVacuum11, changeoverVacuum11, frontVacuum15, vacuum10, vacuum17, vacuum18, vacuum19,
  valveBracket5, valveBracket6, changeover20Front, changeover20Rear,
] as const;
// The stock oil-cooling layer also contains the legacy 104-005 engine meshes.
const oilReplacements = [
  ...[...parts, ...splitParts].filter(p => "legacy" in p).map(p => ({
    assembly:"pm-302-000", target:prefix+p.key, legacy:p.legacy,
  })),
  { assembly:"pm-engine", target:"Engine981__oilFilterCup2", legacy:["tripo_part_9_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerCap9", legacy:["tripo_part_13_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerTube10", legacy:["tripo_part_8_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerHose11", legacy:["tripo_part_12_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerTube16", legacy:["tripo_part_2"] },
  { assembly:"pm-engine", target:"Engine981__coolantSupply21", legacy:["tripo_part_11_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerTube23", legacy:["tripo_part_5_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilHousing24", legacy:["tripo_part_0_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilCooler25", legacy:["tripo_part_1_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerBracket26", legacy:["tripo_part_7_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFillerNeck27", legacy:["tripo_part_4_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilFilterInsert30", legacy:["tripo_part_10_1045"] },
  { assembly:"pm-engine", target:"Engine981__oilSeparator31", legacy:["tripo_part_3_1045"] },
  // The fitted #9 replaces both the stock collector and its combined #16 cap mesh.
  { assembly:"pm-engine", target:"Engine981__coolantCollector", legacy:["tripo_part_0_1055","tripo_part_9_1055"] },
  { assembly:"pm-engine", target:"Engine981__collectorFeed", legacy:["tripo_part_1_1055"] },
  { assembly:"pm-engine", target:"Engine981__collectorReturn", legacy:["tripo_part_2_1055"] },
  { assembly:"pm-engine", target:"Engine981__heaterStay", legacy:["tripo_part_3_1055"] },
  { assembly:"pm-engine", target:"Engine981__heaterRegulator", legacy:["tripo_part_4_1055"] },
  { assembly:"pm-engine", target:"Engine981__heaterReturn", legacy:["tripo_part_5_1055"] },
  { assembly:"pm-engine", target:"Engine981__heaterSupply", legacy:["tripo_part_6_1055"] },
  { assembly:"pm-engine", target:"Engine981__bleedLine", legacy:["tripo_part_10_1055"] },
];

// The scan merges hoses, hardware and surrounding surfaces. These are selection
// regions, not SKU assignments. The JSON stores pairs of (first face, face count)
// in the native V448 index order, traced from the two cooler ports and valves.
// Replace the torn front bend and the run to the rear valve together.
// The adjacent cable sleeve, tapered collar and rear clip stay independent.
const pipeKeys = (Object.keys(pipeFaces) as (keyof typeof pipeFaces)[]).filter(key =>
  // The paired sleeve is already part of the fitted PET #8 wall.
  key !== "pipeSleeve" && key !== "pipeFrontBundleBend" && key !== "pipeRearValveSweep" && key !== "pipeRearValveLip");
type PipeKey = (typeof pipeKeys)[number];
type RegionKey = Exclude<PipeKey, "pipeAtfFront" | (typeof splitParts)[number]["key"]>;
const pipeNames: Record<RegionKey, string> = {
  pipeSupport: "变速箱齿轮油换热器 · 上弯接管",
  pipeShortBend: "变速箱齿轮油换热器 · 下弯接管",
  pipeAuxiliary: "变速箱上部管束 · 细管及卡夹",
  // Disconnected scan surface between the sleeve and front valve, not a separate SKU.
  pipeFrontSurface: "变速箱上部管束 · 前阀下方支撑面",
  // V448: follow the shoulder below the rear clamp. This is a scan region, not an OEM mapping.
  pipeAtfRearElbow: "ATF 换热器后接口 · 下端弯接头",
  // The front shoulder ends at the existing gap in the scanned wall.
  pipeAtfFrontElbow: "ATF 换热器前接口 · 下端弯接头",
  // Follow both shoulders of the twin-band clip, shared by the rear hose and thin line.
  pipeRearHoseClip: "变速箱上部管束 · 后接口软管双带卡夹",
  // V448: the outer strand runs from the clip into the crossing on the support.
  pipeRearClipOuterLine: "变速箱上部管束 · 双带卡夹外侧细管",
  // V448: follow the U-bend from the lower clip exit to the diameter step behind the valve hoses.
  pipeRearClipULine: "变速箱上部管束 · 双带卡夹下方 U 形回弯管",
  // V448: from the U-line diameter step to the flared end at the casting.
  pipeRearClipUFlare: "变速箱上部管束 · U 形回弯管加粗段",
  // V448: the diagonal run has two visible sections on opposite sides of the rib.
  pipeRearDiagonalLine: "变速箱上部管束 · U 形管后方斜向细管",
  // V448: keep the socket mouth and housing together up to the seam with the rear hose.
  pipeRearDiagonalSocket: "变速箱上部管束 · 斜向细管下端接头",
  // V448: trace the upright run from the collar shoulder to its overlap with the U-bend.
  pipeRearRiserLine: "变速箱上部管束 · U 形管内侧竖向细管",
  // V448: the front arc runs from the scan cut to the sleeve lip, behind the crossing line.
  pipeFrontArcLine: "变速箱上部管束 · 前阀旁弧形管",
  // V448: isolate the clip at the arc contact; leave the adjacent ring and strand in place.
  pipeFrontArcClip: "变速箱上部管束 · 前阀旁弧形管卡夹",
  // V448: follow the thin return from the scan plane beside the clip to the wider shoulder.
  pipeFrontHookLine: "变速箱上部管束 · 前阀卡夹旁折返细管",
  // V448: the thicker bend follows the middle groove from the return shoulder to the sleeve lip.
  pipeFrontHookBend: "变速箱上部管束 · 前阀折返细管加粗弯段",
  // V448: follow the upper tube from the sleeve around the front turn, stopping at the lower shoulder.
  pipeFrontUpperLine: "变速箱上部管束 · 前阀上方回弯细管",
  // V448: exposed middle run between the upper return and hook bend, ending at the sleeve lip.
  pipeFrontMiddleLine: "变速箱上部管束 · 前阀中间并排管段",
  // V448: the exposed lower run follows the underside of the hook bend up to the sleeve lip.
  pipeFrontLowerLine: "变速箱上部管束 · 前阀下方并排管段",
  // V448: front bundle sleeve from the separate tube mouths through the stepped outlet lip.
  pipeFrontBundleSleeve: "变速箱上部管束 · 前阀并排管束套筒",
  // V448: follow the continuous tube to the diameter step, not the smooth crossing above the branch.
  pipeFrontBundleTrunk: "变速箱上部管束 · 前阀套筒外侧粗弯管",
  // V448: tapered connector between the two diameter steps, including its longitudinal rib.
  pipeFrontBundleCollar: "变速箱上部管束 · 粗弯管加粗接头",
  // V448: follow both clip grooves around the hose, including the latch on the valve side.
  pipeRearValveClip: "变速箱上部管束 · 后阀接口双带卡夹",
};

function splitUpperPipes(source: THREE.BufferGeometry) {
  const index = source.index, pos = source.getAttribute("position"), normal = source.getAttribute("normal");
  if (index?.count !== 3347004 || pos?.count !== 564053 || normal?.count !== pos.count) return;
  // Reject other exports (including reordered faces) instead of slicing them
  // with this map. Triangle centers in casting coordinates, in millimeters.
  function matches(face: number, x: number, y: number, z: number) {
    const center = new THREE.Vector3(x, y, z);
    for (let i = face * 3; i < face * 3 + 3; i++) {
      const v = index!.getX(i);
      center.x += pos.getX(v) * 680 / 3;
      center.y -= pos.getZ(v) * 680 / 3;
      center.z -= pos.getY(v) * 680 / 3;
    }
    return center.length() < 0.05;
  }
  if (!matches(0, -238.088, -81.712, 294.756) || !matches(500000, -149.078, 88.678, 325.279)
    || !matches(1115667, 183.822, 92.804, 250.05)) return;

  // Compact each part so bounds, centering and picking use just its own vertices.
  // Duplicate seam vertices with their original normals; never modify the cache.
  const local = new Int32Array(pos.count), ids = new Uint32Array(pos.count);
  const regions = pipeKeys.map(key => {
    if (key === coolantHose7.key) return { key, geometry: makeCoolantHose7() };
    if (key === coolantHose22.key) return { key, geometry: makeCoolantHose22() };
    if (key === frontValve4.key) return { key, geometry: makeValve4("front") };
    if (key === rearValve4.key) return { key, geometry: makeValve4("rear") };
    if (key === "pipeSupport") return { key, geometry: makeCoolerNeck(pos, "upper") };
    if (key === "pipeShortBend") return { key, geometry: makeCoolerNeck(pos, "lower") };
    if (key === "pipeRearClipUFlare") return { key, geometry: makeRearClipUFlare() };
    if (key === "pipeRearClipULine") return { key, geometry: makeRearClipULine() };
    if (key === "pipeFrontBundleSleeve") return { key, geometry: makeFrontBundleSleeve() };
    if (key === "pipeFrontMiddleLine") return { key, geometry: makeFrontMiddleLine() };
    if (key === "pipeFrontLowerLine") return { key, geometry: makeFrontLowerLine() };
    if (key === "pipeFrontUpperLine") return { key, geometry: makeFrontUpperLine() };
    if (key === "pipeFrontHookBend") return { key, geometry: makeFrontHookBend() };
    if (key === "pipeFrontHookLine") return { key, geometry: makeFrontHookLine() };
    if (key === "pipeFrontArcLine") return { key, geometry: makeFrontArcLine() };
    if (key === "pipeRearClipOuterLine") return { key, geometry: makeRearClipOuterLine() };
    if (key === "pipeRearRiserLine") return { key, geometry: makeRearRiserLine() };
    if (key === "pipeRearDiagonalLine") return { key, geometry: makeRearDiagonalLine() };
    if (key === "pipeRearDiagonalSocket") return { key, geometry: makeRearDiagonalSocket() };
    const runs = pipeFaces[key];
    let count = 0;
    for (let i = 1; i < runs.length; i += 2) count += runs[i] * 3;
    const indices = new Uint32Array(count);
    let cursor = 0, size = 0;
    local.fill(-1);
    for (let i = 0; i < runs.length; i += 2) {
      const end = (runs[i] + runs[i + 1]) * 3;
      for (let j = runs[i] * 3; j < end; j++) {
        const id = index.getX(j);
        if (local[id] < 0) {
          ids[size] = id;
          local[id] = size++;
        }
        indices[cursor++] = local[id];
      }
    }
    const geometry = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(indices, 1));
    for (const name of ["position", "normal"]) {
      const attr = source.getAttribute(name);
      const dst = new THREE.BufferAttribute(new Float32Array(size * 3), 3);
      for (let i = 0; i < size; i++) {
        const id = ids[i];
        dst.setXYZ(i, attr.getX(id), attr.getY(id), attr.getZ(id));
      }
      geometry.setAttribute(name, dst);
    }
    if (key === "pipeAtfFront") {
      fitCoolantHose(geometry, "front");
      fitFrontHoseElbow(geometry);
    }
    if (key === coolantHose8.key) {
      fitCoolantHose(geometry, "rear");
      restoreHose8Wall(geometry);
    }
    if (key === "pipeAtfRearElbow") fitRearElbowTab(geometry);
    if (key === "pipeAtfFrontElbow") repairFrontElbowWall(geometry);
    return { key, geometry };
  });
  const hose = regions.find(r => r.key === "pipeAtfFront");
  const elbow = regions.find(r => r.key === "pipeAtfFrontElbow");
  if (hose && elbow) repairFrontHoseWall(hose.geometry, elbow.geometry);
  // The paired sleeve is fitted with the valve run, not selected separately.
  const assembly = regions.filter(r => r.key === coolantHose8.key || r.key === "pipeAtfFront");
  const geometry = compactHose8(assembly);
  if (!geometry) return;
  return [...regions.filter(r => !assembly.includes(r)), { key: coolantHose8.key, geometry }];
}

// WM 373419 / PET 360-000. Valve-local +X is the straight vacuum port,
// +Z takes #15 on the near valve and #11 on the far one. Both locating
// tongues sit in #6, 23.5 mm from the valve datum, in the same orientation.
const changeoverSlots = { near: { x: -8.5, y: -22 }, far: { x: -6, y: -83.25 } } as const;
function changeoverUpright(slot: keyof typeof changeoverSlots) {
  const { x, y } = changeoverSlots[slot];
  // The upright is at X=33 relative to the valve datum, 26 above its axis.
  return new THREE.Vector3(x - 23.5 + 33, y, 65.5 + 26);
}

function makeChangeoverPair20() {
  const { near, far } = changeoverSlots;
  const { centerMm, tiltDeg } = frontValveFit;
  const { pointsMm, triangles } = changeover20;
  const valve = new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(pointsMm, 3))
    .setIndex(triangles);
  const tilt = THREE.MathUtils.degToRad(tiltDeg);
  valve.translate(near.x - 23.5, near.y, 48.9 + 16.5 + .1);
  valve.rotateY(tilt).translate(centerMm[0], centerMm[1], centerMm[2]);
  // Casting (X,Y,Z) -> viewer (-X,Z,Y). Work in mm until after welding.
  valve.applyMatrix4(new THREE.Matrix4().set(
    -1, 0, 0, 0,
     0, 0, 1, 0,
     0, 1, 0, 0,
     0, 0, 0, 1,
  ));
  const front = mergeVertices(toCreasedNormals(valve, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
  // Rotate the slot offset into casing coordinates, then apply the same
  // axis conversion as above. Keep the source vertices and first valve intact.
  const dx = (far.x - near.x) / 680;
  const rear = front.clone();
  const offset = new THREE.Matrix4().makeTranslation(-dx * Math.cos(tilt), -dx * Math.sin(tilt), (far.y - near.y) / 680);
  rear.getAttribute("position").applyMatrix4(offset);
  return { front, rear };
}

// PET 360-000/6, WM 373419: one folded carrier behind the front #4 valve.
// Fit the eye to the #8 neck. Dimensions are visual fits in casting mm.
function makeValveBracket6() {
  const { centerMm, tiltDeg } = frontValveFit;
  const tilt = THREE.MathUtils.degToRad(tiltDeg), ct = Math.cos(tilt), st = Math.sin(tilt);
  const thickness = 1.6, radius = 3.9, height = 45, left = -16, right = 9;
  const foldY = -8, bendSteps = 6;
  const cheek = new THREE.Shape();
  cheek.moveTo(left, height).lineTo(left, 40).lineTo(-13, 37).lineTo(-13, 27);
  cheek.lineTo(-11, 21).lineTo(-13, 17).lineTo(-17.5, 3).lineTo(-17.5, 0);
  cheek.absarc(0, 0, 17.5, Math.PI, 2 * Math.PI, false);
  cheek.lineTo(17.5, 8).lineTo(15, 15).lineTo(13, 26).lineTo(9, 29);
  cheek.lineTo(6, 31).lineTo(6, 36).lineTo(right, 38).lineTo(right, height).closePath();
  cheek.holes.push(coolerHole(0, 0, 13.55), coolerHole(0, 23, 3.35), coolerHole(-6, 32, 2.35));

  // The mounting ear, two punched slots and the open fork belong to the
  // same strip. The two #20 valves are not part of this mesh.
  const arm = new THREE.Shape();
  arm.moveTo(left, 0).lineTo(right, 0).lineTo(16, 4).lineTo(16, 19);
  arm.lineTo(13, 22).lineTo(2, 22).lineTo(2, 26).lineTo(6, 26);
  arm.lineTo(6, 35).lineTo(4, 38).lineTo(4, 74).lineTo(2, 79);
  arm.lineTo(2, 97).quadraticCurveTo(2, 99, 0, 99).lineTo(-9, 99);
  arm.lineTo(-9, 93).quadraticCurveTo(-9, 91, -11, 91).lineTo(-12, 91);
  arm.quadraticCurveTo(-14, 91, -14, 93).lineTo(-14, 101).lineTo(-16, 101);
  arm.lineTo(-19, 99).lineTo(-19, 88).lineTo(-15, 76).lineTo(-15, 29);
  arm.lineTo(left, 25).closePath();
  arm.holes.push(coolerHole(8, 12, 3.4), coolerBlank(-13, 12, -4, 16, .9),
    coolerBlank(-11, 73, -1, 77.5, .9));

  const positions: number[] = [];
  function vertex(x: number, y: number, z: number) {
    positions.push(-(centerMm[0] + ct * x + st * z), centerMm[2] - st * x + ct * z, centerMm[1] + y);
  }
  // Remove the mating end faces and bridge their rims with a quarter bend.
  function panel(shape: THREE.Shape, top: boolean) {
    const sheet = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 10 });
    const p = sheet.getAttribute("position"), join = top ? 0 : height;
    for (let i = 0; i < p.count; i += 3) {
      if (p.getY(i) === join && p.getY(i + 1) === join && p.getY(i + 2) === join) continue;
      for (let j = i; j < i + 3; j++) {
        if (top) vertex(p.getX(j), foldY - p.getY(j), height + radius - p.getZ(j));
        else vertex(p.getX(j), foldY + radius - p.getZ(j), p.getY(j));
      }
    }
    sheet.dispose();
  }
  panel(cheek, false);
  panel(arm, true);
  const corners = [[left, 0], [left, thickness], [right, thickness], [right, 0]];
  function bend(id: number, step: number) {
    const [x, depth] = corners[id], a = step * Math.PI / (2 * bendSteps);
    vertex(x, foldY + (radius - depth) * Math.cos(a), height + (radius - depth) * Math.sin(a));
  }
  for (let step = 0; step < bendSteps; step++) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      bend(i, step); bend(j, step); bend(j, step + 1);
      bend(i, step); bend(j, step + 1); bend(i, step + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(geometry, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

const diaphragmOffset = 24;
function rearValveFrame() {
  const origin = new THREE.Vector3().fromArray(rearValveFit.centerMm);
  const y = new THREE.Vector3().fromArray(rearValveFit.toHose7).normalize();
  const x = y.clone().cross(new THREE.Vector3().fromArray(rearValveFit.toConnector11)).normalize();
  const z = x.clone().cross(y);
  return { origin, x, y, z };
}

// PET 360-000/5. A stamped eye between the rear #4 flange and hose #22.
// The offset and the open M6 mounting ear are fitted to the case surface,
// not surveyed factory hole coordinates. Do not add fasteners to this mesh.
function makeValveBracket5() {
  const { origin, x, y, z } = rearValveFrame();
  const thickness = 1.6, valveFace = 4.12, caseFace = 15.18;
  const start = 25.5, end = 40, half = 8.5;
  // u points diagonally down the flange toward the housing. v is transverse.
  const u = x.clone().add(z).multiplyScalar(-Math.SQRT1_2);
  const v = x.clone().sub(z).multiplyScalar(Math.SQRT1_2);
  const positions: number[] = [];
  function vertex(s: number, t: number, depth: number) {
    const p = origin.clone().addScaledVector(u, s).addScaledVector(v, t).addScaledVector(y, -depth);
    positions.push(-p.x, p.z, p.y);
  }

  const eye = new THREE.Shape();
  eye.moveTo(start, -half).lineTo(start, half).lineTo(20, 9.5).lineTo(10, 15);
  eye.quadraticCurveTo(2, 19.5, -6, 17).lineTo(-12, 14).lineTo(-20, 7);
  eye.lineTo(-28, -4).quadraticCurveTo(-32, -10, -28, -14);
  eye.lineTo(-20, -22).quadraticCurveTo(-15, -26, -11, -22);
  eye.lineTo(-6, -18).quadraticCurveTo(4, -18, 10, -15).lineTo(20, -9.5).closePath();
  const pivot = -23 * Math.SQRT1_2;
  eye.holes.push(coolerHole(0, 0, 13.55), coolerHole(pivot, pivot, 3.35),
    coolerHole(-22.6, -12.7, 2.25), coolerHole(19.8, 0, 3.1));

  const foot = new THREE.Shape();
  foot.moveTo(end, -half).lineTo(52, -half).quadraticCurveTo(57, -half, 57, -5);
  foot.lineTo(57, -4.1).lineTo(55, -3.4).lineTo(50, -3.4);
  foot.absarc(50, 0, 3.4, -Math.PI / 2, -3 * Math.PI / 2, true);
  foot.lineTo(55, 3.4).lineTo(57, 4.1).lineTo(57, 5);
  foot.quadraticCurveTo(57, half, 52, half).lineTo(end, half).closePath();

  function panel(shape: THREE.Shape, join: number, face: number) {
    const sheet = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 12 });
    const p = sheet.getAttribute("position");
    for (let i = 0; i < p.count; i += 3) {
      if (p.getX(i) === join && p.getX(i + 1) === join && p.getX(i + 2) === join) continue;
      for (let j = i; j < i + 3; j++) vertex(p.getX(j), p.getY(j), face + p.getZ(j));
    }
    sheet.dispose();
  }
  panel(eye, start, valveFace);
  panel(foot, end, caseFace);

  // Two tangent 45 degree folds, with constant sheet thickness through the jog.
  const rise = caseFace - valveFace;
  const radius = (end - start - rise) / (2 * (Math.SQRT2 - 1));
  const corners = [[-half, 0], [half, 0], [half, thickness], [-half, thickness]];
  const rows: number[][][] = [];
  for (const reverse of [false, true]) {
    for (let i = 0; i <= 5; i++) {
      const angle = (reverse ? 5 - i : i) * Math.PI / 20;
      rows.push(corners.map(([t, depth]) => {
        const r = radius + (reverse ? 1 : -1) * (depth - thickness / 2);
        const run = r * Math.sin(angle), lift = r * (1 - Math.cos(angle));
        return [reverse ? end - run : start + run, t,
          (reverse ? caseFace - lift : valveFace + lift) + depth];
      }));
    }
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      for (const [s, t, d] of [a[j], a[k], b[k], a[j], b[k], b[j]]) vertex(s, t, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(geometry, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

// PET 360-000/11: the rear #4 vacuum nipple and the 5 × 1 mm #18 line.
// Insertion depths and elbow radius are visual fits, not service dimensions.
function rearElbowFrame11() {
  const { origin, y, z: inlet } = rearValveFrame();
  const tip = Math.max(...frontValveFit.actuator.map(([station]) => station));
  const start = origin.addScaledVector(y, diaphragmOffset).addScaledVector(inlet, tip);
  // Turn toward the engine end of the gearbox, perpendicular to the nipple.
  const outlet = new THREE.Vector3(-1, 0, 0).projectOnPlane(inlet).normalize();
  return { start, inlet, outlet };
}

// The other #11 fits the far #20. PET shows its #18 socket parallel to
// the straight barb for #17, not pointing at the neighbouring solenoid.
function changeoverElbowFrame11() {
  const { centerMm, tiltDeg } = frontValveFit;
  const tilt = THREE.MathUtils.degToRad(tiltDeg);
  const inlet = new THREE.Vector3(Math.sin(tilt), 0, Math.cos(tilt));
  const outlet = new THREE.Vector3(Math.cos(tilt), 0, -Math.sin(tilt));
  const start = changeoverUpright("far").applyAxisAngle(new THREE.Vector3(0, 1, 0), tilt)
    .add(new THREE.Vector3().fromArray(centerMm));
  return { start, inlet, outlet };
}

type ElbowFrame11 = ReturnType<typeof rearElbowFrame11>;
const elbow11 = { radius: 5.6, lead: 1.85, socket: 10.5 };

function vacuumElbow11({ start, inlet, outlet }: ElbowFrame11) {
  const normal = new THREE.Vector3().crossVectors(inlet, outlet);
  const { radius, lead, socket } = elbow11;
  const sides = 16, end = Math.PI / 2;
  const positions: number[] = [];
  function ring(angle: number, shift: number, r: number) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const center = start.clone().addScaledVector(inlet, lead + radius * s + shift * c)
      .addScaledVector(outlet, radius * (1 - c) + shift * s);
    const radial = outlet.clone().multiplyScalar(c).addScaledVector(inlet, -s);
    for (let i = 0; i < sides; i++) {
      const a = 2 * Math.PI * i / sides;
      const p = center.clone().addScaledVector(radial, r * Math.cos(a))
        .addScaledVector(normal, r * Math.sin(a));
      positions.push(-p.x, p.z, p.y);
    }
  }
  // Follow the outside around the bend, then return inside both open sockets.
  ring(0, -10.5, 4.05);
  ring(0, -10.15, 4.4);
  ring(0, -1, 4.4);
  for (let i = 0; i <= 6; i++) ring(end * i / 6, 0, 4.15);
  ring(end, 1, 4.25);
  ring(end, 10.15, 4.25);
  ring(end, socket, 3.9);
  ring(end, socket, 2.95);
  ring(end, 10.2, 2.68);
  ring(end, 1.65, 2.68);
  ring(end, 1.2, 1.65);
  for (let i = 6; i >= 0; i--) ring(end * i / 6, 0, 1.65);
  ring(0, -0.7, 1.65);
  ring(0, -1.4, 3.15);
  ring(0, -10.15, 3.15);
  ring(0, -10.5, 3.45);
  return vacuumWall(positions, sides);
}

// PET 360-000/15. In the tilted front #4 frame both spigots point up.
// Bridge the near #20 outlet to the diaphragm with two tangent elbows;
// their unequal heights rule out a level U. Dimensions are visual fits in mm.
function makeFrontVacuum15() {
  const { centerMm, tiltDeg, actuator } = frontValveFit;
  const start = changeoverUpright("near");
  const end = new THREE.Vector3(0, diaphragmOffset, Math.max(...actuator.map(([z]) => z)));
  const across = new THREE.Vector3(end.x - start.x, end.y - start.y, 0);
  const span = across.length();
  across.normalize();
  const up = new THREE.Vector3(0, 0, 1);
  const normal = new THREE.Vector3().crossVectors(up, across);
  const tilt = THREE.MathUtils.degToRad(tiltDeg), ct = Math.cos(tilt), st = Math.sin(tilt);
  const sides = 12, radius = 9.4, lead = 4.25;
  const turn = Math.PI / 2 + Math.atan2(start.z - end.z, span - 2 * radius);
  const positions: number[] = [];
  function ring(distance: number, height: number, angle: number, r: number) {
    const center = start.clone().addScaledVector(across, distance);
    center.z = height;
    const radial = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, -Math.sin(angle));
    for (let i = 0; i < sides; i++) {
      const a = 2 * Math.PI * i / sides;
      const p = center.clone().addScaledVector(radial, r * Math.cos(a)).addScaledVector(normal, r * Math.sin(a));
      positions.push(-(centerMm[0] + ct * p.x + st * p.z), centerMm[2] - st * p.x + ct * p.z, centerMm[1] + p.y);
    }
  }
  const path: [number, number, number][] = [];
  function arc(x: number, z: number, from: number, to: number, steps: number) {
    for (let i = 0; i <= steps; i++) {
      const a = from + (to - from) * i / steps;
      path.push([x - radius * Math.cos(a), z + lead + radius * Math.sin(a), a]);
    }
  }
  arc(radius, start.z, 0, turn, 6);
  arc(span - radius, end.z, turn, Math.PI, 4);

  // Shorter engagement at the diaphragm shoulder. The bore opens around
  // both nipple lips and narrows only past their ends. No cap or clamp.
  const inlet = (dz: number, r: number) => ring(0, start.z + dz, 0, r);
  const outlet = (dz: number, r: number) => ring(span, end.z + dz, Math.PI, r);
  inlet(-11.6, 4.02);
  inlet(-11.25, 4.35);
  inlet(.5, 4.35);
  for (const step of path) ring(...step, 3.95);
  outlet(.5, 4.4);
  outlet(-8.2, 4.4);
  outlet(-8.55, 4.05);
  outlet(-8.55, 3.47);
  outlet(-8.2, 3.18);
  outlet(.45, 3.18);
  outlet(1.65, 1.9);
  for (let i = path.length - 1; i >= 0; i--) ring(...path[i], 1.9);
  inlet(1.65, 1.9);
  inlet(.45, 3.08);
  inlet(-11.25, 3.08);
  inlet(-11.6, 3.4);
  return vacuumWall(positions, sides);
}

// Both #17 and #10 share the straight barb axis. Offsets and radii in mm.
function straightVacuumWall(profile: readonly (readonly [number, number])[]) {
  // From the upright tip to the straight barb: +21 along valve X, -26 along Z.
  const { start, inlet: up, outlet: axis } = changeoverElbowFrame11();
  const tip = start.clone().addScaledVector(axis, 21).addScaledVector(up, -26);
  const across = new THREE.Vector3().crossVectors(up, axis);
  const sides = 12, positions: number[] = [];
  for (const [offset, radius] of profile) {
    const center = tip.clone().addScaledVector(axis, offset);
    for (let i = 0; i < sides; i++) {
      const angle = 2 * Math.PI * i / sides;
      const p = center.clone().addScaledVector(across, radius * Math.cos(angle))
        .addScaledVector(up, radius * Math.sin(angle));
      positions.push(-p.x, p.z, p.y);
    }
  }
  return vacuumWall(positions, sides);
}

const vacuum17Mouth = 15.6;
const vacuum10Start = vacuum17Mouth - 10.5, vacuum10End = vacuum10Start + 40;

// PET 360-000/17: the straight port on the far #20 feeds #10, not #18.
function makeVacuum17() {
  // [axial mm from barb tip, radius mm]. Model the rubber expanded over
  // both barb ridges, with a nominal 3.5 mm bore at the waist. The far
  // end accepts the 4 mm line. Insertion depths are a visual fit.
  return straightVacuumWall([
    [-12.4, 4.06], [-12.1, 4.35], [-9, 4.46], [-4.7, 4.46], [-1, 4.17],
    [1.3, 3.75], [3.1, 3.75], [5, 3.98], [15.35, 3.98], [vacuum17Mouth, 3.75],
    [vacuum17Mouth, 2.4], [15.35, 2.2], [5, 2.2], [3.1, 1.75], [1.3, 1.75],
    [-.35, 2.54], [-4.72, 3.05], [-8.96, 3.05], [-12.08, 2.75], [-12.4, 2.98],
  ]);
}

// PET 360-000/10: 40 mm cut from 4 x 1 mm stock, leading to distributor #19.
// The 10.5 mm insertion is fitted to the straight bore before #17 narrows.
function makeVacuum10() {
  const start = vacuum10Start, end = vacuum10End;
  const bevel = .12;
  return straightVacuumWall([
    [start, 2 - bevel], [start + bevel, 2], [end - bevel, 2], [end, 2 - bevel],
    [end, 1 + bevel], [end - bevel, 1], [start + bevel, 1], [start, 1 + bevel],
  ]);
}

// PET 360-000/19 (-XLF). The XLF four-way belongs to the exhaust assembly.
// Fit the three-way to #10 and the near #20, in the tilted valve plane.
// The free leg follows the supply direction; bend radii are visual fits.
function makeVacuum19() {
  const { start, inlet: up, outlet: axis } = changeoverElbowFrame11();
  const across = new THREE.Vector3().crossVectors(up, axis);
  const origin = start.clone().addScaledVector(axis, 21 + vacuum10End).addScaledVector(up, -26);
  const { near, far } = changeoverSlots;
  const hubX = 12, hubY = near.y - far.y;
  const valveReach = hubX + vacuum10End + far.x - near.x;
  const sides = 12, positions: number[] = [], faces: number[] = [];
  type Station = [x: number, y: number, angle: number, outer: number, inner: number];

  // Each leg starts at the same saddle. Clip the two half-rings of the
  // stem to the matching run halves, both outside and inside the bore.
  function leg(initial: number, stem = false) {
    let x = hubX, y = hubY, angle = initial;
    const path: Station[] = [[x, y, angle, 3.9, 1.65]];
    function straight(length: number, outer = 3.9, inner = 1.65) {
      x += length * Math.cos(angle);
      y += length * Math.sin(angle);
      path.push([x, y, angle, outer, inner]);
    }
    function arc(radius: number, turn: number, steps: number) {
      const step = turn / steps, chord = 2 * radius * Math.sin(Math.abs(step) / 2);
      for (let i = 0; i < steps; i++) {
        x += chord * Math.cos(angle + step / 2);
        y += chord * Math.sin(angle + step / 2);
        angle += step;
        path.push([x, y, angle, 3.9, 1.65]);
      }
    }
    function finish() {
      const first = positions.length / 3;
      for (const inside of [false, true]) {
        for (let j = 0; j < path.length; j++) {
          const i = inside ? path.length - 1 - j : j;
          const [cx, cy, a, outer, bore] = path[i];
          const r = inside ? bore : outer, c = Math.cos(a), s = Math.sin(a);
          for (let k = 0; k < sides; k++) {
            const phi = k * 2 * Math.PI / sides;
            const lateral = r * Math.cos(phi);
            const trim = i ? 0 : stem ? Math.abs(lateral) : Math.max(0, -c * lateral);
            const p = origin.clone().addScaledVector(axis, cx + trim * c - lateral * s)
              .addScaledVector(across, cy + trim * s + lateral * c).addScaledVector(up, r * Math.sin(phi));
            positions.push(-p.x, p.z, p.y);
          }
        }
      }
      // Join the two walls at the lip only; never cap the saddle.
      for (let row = first; row < positions.length / 3 - sides; row += sides) {
        for (let k = 0; k < sides; k++) {
          const a = row + k, b = row + (k + 1) % sides;
          faces.push(a, b, b + sides, a, b + sides, a + sides);
        }
      }
    }
    return { straight, arc, finish };
  }

  // Reach the #10 axis with an 8 x 24 mm offset followed by a quarter bend.
  const tube = leg(-Math.PI / 2, true);
  tube.straight(hubY - 40);
  const turn = Math.atan2(3, 4);
  tube.arc(20, turn, 3);
  tube.arc(20, -turn, 3);
  tube.arc(16, -Math.PI / 2, 6);
  tube.straight(2);
  tube.straight(1.8, 4.05, 2.2);
  tube.straight(9.9, 4.05, 2.2);
  tube.straight(.3, 3.8, 2.45);
  tube.finish();

  // The second socket stretches over the two ridges of the near barb.
  const valve = leg(Math.PI);
  valve.straight(valveReach - 2);
  valve.straight(2.35, 4.15, 2.54);
  valve.straight(4.37, 4.46, 3.05);
  valve.straight(4.24, 4.46, 3.05);
  valve.straight(3.12, 4.35, 2.75);
  valve.straight(.32, 4.06, 2.98);
  valve.finish();

  const supply = leg(0);
  supply.straight(10);
  supply.arc(16, -Math.PI / 5, 3);
  supply.straight(7);
  supply.straight(1.5, 4.05, 2.2);
  supply.straight(11, 4.05, 2.2);
  supply.straight(.3, 3.8, 2.45);
  supply.finish();

  const geometry = new THREE.BufferGeometry().setIndex(faces);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(geometry, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

// PET 360-000/18: 600 mm of 5 x 1 mm tube, including both insertions.
// Fitted bends over the housing in casting mm, not factory routing data.
function makeVacuum18() {
  function seat({ start, inlet, outlet }: ElbowFrame11, offset: number) {
    const { lead, radius, socket } = elbow11;
    return start.clone().addScaledVector(inlet, lead + radius)
      .addScaledVector(outlet, radius + socket + offset);
  }
  const a = changeoverElbowFrame11(), b = rearElbowFrame11();
  const reach = 69.315; // sets the developed length of the return bend
  const points = [
    seat(a, -8.35), seat(a, 54), new THREE.Vector3(-71, -62, 289),
    new THREE.Vector3(reach, -62, 303), new THREE.Vector3(reach, 4, 315),
    new THREE.Vector3(-40, 4, 323), seat(b, 90), seat(b, -8.35),
  ];
  const sides = 10, positions: number[] = [];
  const rings: { center: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3 }[] = [];
  let tangent = a.outlet;
  const radial = new THREE.Vector3(0, 1, 0);
  function station(center: THREE.Vector3, axis: THREE.Vector3) {
    // Transport the cross section so that wall strips don't twist at inflections.
    radial.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(tangent, axis));
    rings.push({ center, u: radial.clone(), v: new THREE.Vector3().crossVectors(axis, radial) });
    tangent = axis;
  }
  station(points[0], a.outlet);
  // Trim the two straights at each corner to a tangent circular fillet.
  [57, 62, 30, 30, 25, 25].forEach((radius, i) => {
    const corner = points[i + 1];
    const incoming = corner.clone().sub(points[i]).normalize();
    const outgoing = points[i + 2].clone().sub(corner).normalize();
    const angle = incoming.angleTo(outgoing);
    const normal = outgoing.projectOnPlane(incoming).normalize();
    const first = corner.clone().addScaledVector(incoming, -radius * Math.tan(angle / 2));
    const steps = Math.ceil(angle / THREE.MathUtils.degToRad(14));
    for (let j = 0; j <= steps; j++) {
      const phi = j * angle / steps, c = Math.cos(phi), s = Math.sin(phi);
      station(first.clone().addScaledVector(incoming, radius * s).addScaledVector(normal, radius * (1 - c)),
        incoming.clone().multiplyScalar(c).addScaledVector(normal, s));
    }
  });
  station(points[points.length - 1], b.outlet.clone().negate());
  for (const radius of [2.5, 1.5]) {
    for (const { center, u, v } of rings) {
      for (let j = 0; j < sides; j++) {
        const angle = 2 * Math.PI * j / sides;
        const p = center.clone().addScaledVector(u, radius * Math.cos(angle)).addScaledVector(v, radius * Math.sin(angle));
        positions.push(-p.x, p.z, p.y);
      }
    }
    rings.reverse();
  }
  return vacuumWall(positions, sides);
}

// Rings follow the outer wall and return along the bore in casting mm.
function vacuumWall(positions: number[], sides: number) {
  const faces: number[] = [];
  const count = positions.length / 3;
  for (let row = 0; row < count; row += sides) {
    for (let i = 0; i < sides; i++) {
      const a = row + i, b = row + (i + 1) % sides;
      const c = (b + sides) % count, d = (a + sides) % count;
      faces.push(a, b, c, a, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry().setIndex(faces);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(geometry, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

// PET 360-000/4: identical valve bodies with different installed orientations.
// The +Y port faces #7. The opposite socket fits #8 (front) or #22 (rear).
// The diaphragm faces #15 or #11 respectively, not the nearby cable bundle.
// WM 373419 / 386319. Profiles [station, radius] in fitted model mm.
function makeValve4(side: "front" | "rear") {
  const rear = side === "rear";
  const { centerMm, tiltDeg, hose7, hose8, pivot, actuator } = frontValveFit;
  const tilt = THREE.MathUtils.degToRad(tiltDeg), ct = Math.cos(tilt), st = Math.sin(tilt);
  const positions: number[] = [], indices: number[] = [];
  const sides = 32;
  function add(x: number, y: number, z: number) {
    // Keep the rear flange in its own plane until both faces are triangulated.
    if (rear) positions.push(-x, z, y);
    else positions.push(-(centerMm[0] + ct * x + st * z),
      (centerMm[2] - st * x + ct * z), (centerMm[1] + y));
    return positions.length / 3 - 1;
  }
  function ring(y: number, radius: number, z = 0, turn = 0, height = radius) {
    return Array.from({ length: sides }, (_, i) => {
      const a = i * Math.PI * 2 / sides, h = height * Math.cos(a);
      return add(radius * Math.sin(a), y - h * Math.sin(turn), z + h * Math.cos(turn));
    });
  }
  function join(a: number[], b: number[]) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      indices.push(a[i], a[j], b[j], a[i], b[j], b[i]);
    }
  }
  function sweep(rows: number[][]) {
    for (let i = 1; i < rows.length; i++) join(rows[i - 1], rows[i]);
  }
  // Both faces of the oval flange share the same perimeter. Leave the
  // spindle root open on the #7 side so it is part of the same shell.
  function face(outer: number[], holes: number[][], positive: boolean) {
    const ids = [outer, ...holes].flat();
    const project = (row: number[]) => row.map(i => new THREE.Vector2(-positions[i * 3], positions[i * 3 + 1]));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(project(outer), holes.map(project))) {
      if (positive) indices.push(ids[a], ids[c], ids[b]);
      else indices.push(ids[a], ids[b], ids[c]);
    }
  }
  const inlet = (rear ? rearValveFit.hose22 : hose8).map(([y, r]) => ring(y, r));
  const outlet = (rear ? hose7.slice(0, -3) : hose7).map(([y, r]) => ring(y, r));
  if (rear) {
    // Only the last three rings follow the oblique mouth of #7. Lip stations
    // are relative to the measured seat, one value per angular sample.
    for (const [offset, radius] of rearValveFit.hose7Lip) {
      const row = ring(offset, radius);
      row.forEach((id, i) => { positions[3 * id + 2] += rearValveFit.hose7SeatMm[i]; });
      outlet.push(row);
    }
  }
  const stem = pivot.map(([y, r]) => ring(y, r, 23));
  const flange = [[-4, 16, 24], [-3, 17, 25], [-1, 17, 25], [-1, 16.4, 24.4],
    [1, 16.4, 24.4], [1, 17, 25], [3, 17, 25], [4, 16, 24]]
    .map(([y, r, h]) => ring(y, r, 7.5, 0, h));
  sweep(flange);
  face(flange[0], [inlet[0]], false);
  face(flange[flange.length - 1], [outlet[0], stem[0]], true);
  // Return through the bore between the inner lips of the two seats.
  sweep([...outlet, ...inlet.reverse()]);
  // Offset linkage turns from the valve axis to the diaphragm axis.
  for (let i = 1; i <= 6; i++) {
    const a = i * Math.PI / 12;
    stem.push(ring(18 + 6 * Math.sin(a), 3.2, 29 - 6 * Math.cos(a), a));
  }
  for (const [z, r] of actuator) stem.push(ring(diaphragmOffset, r, z, Math.PI / 2));
  sweep(stem);
  const last = stem[stem.length - 1], floor = add(0, diaphragmOffset, actuator[actuator.length - 1][0]);
  for (let i = 0; i < sides; i++) indices.push(last[i], last[(i + 1) % sides], floor);
  if (rear) {
    const { origin, x, y, z } = rearValveFrame();
    const p = new THREE.Vector3();
    for (let i = 0; i < positions.length; i += 3) {
      p.copy(origin).addScaledVector(x, -positions[i]).addScaledVector(y, positions[i + 2])
        .addScaledVector(z, positions[i + 1]);
      positions[i] = -p.x;
      positions[i + 1] = p.z;
      positions[i + 2] = p.y;
    }
  }
  const geometry = new THREE.BufferGeometry().setIndex(indices);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  // Compute creases in mm so the small vacuum lip keeps both edges.
  return mergeVertices(toCreasedNormals(geometry, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

// PET 360-000/22. Casting millimetres, rear regulating valve to return bend.
// Fit the barrel to the scan, but sleeve over the two irregular seat edges
// instead of copying their sawtooth outline into the ends of the hose.
function makeCoolantHose22() {
  const origin = new THREE.Vector3(68.2, 152.25, 235.3);
  const axis = new THREE.Vector3(1, .07, -.599).normalize();
  const x = new THREE.Vector3(0, 1, 0).cross(axis).normalize();
  const y = axis.clone().cross(x);
  // [station, transverse offset, radius, lateral offset]. Return through the
  // bore to leave both sockets open. The wall is a visual fit, not OEM sizing.
  const profile = [
    [-3.25, 0, 15.2], [-3.25, 0, 16], [-3.08, 0, 16.3], [-2.75, 0, 16.4],
    [4.8, 0, 16.4], [6, -.12, 16.25], [8, -.48, 15.6], [11, -.89, 14.6],
    [14, -1.14, 14.3], [21, -1.45, 14.25], [28, -2.1, 14.25],
    [44, -2.44, 14.28], [60, -2.24, 14.31], [63, -2.16, 14.55],
    [67, -1.94, 16.05, .1], [69, -1.8, 16.5, .16], [73.9, -1.8, 16.5, .16],
    [74.22, -1.8, 16.4, .16], [74.4, -1.8, 16.12, .16], [74.4, -1.8, 15.4, .16],
    [74.25, -1.8, 15.2, .16], [74, -1.8, 15.07, .16], [71, -1.8, 15.07, .16],
    [70, -1.8, 14.9, .16], [68, -1.94, 12, .1], [65, -2.1, 10.5],
    [60, -2.24, 10.45], [44, -2.44, 10.45], [28, -2.1, 10.45],
    [14, -1.14, 10.45], [10, -.8, 10.65], [6, -.2, 13.8],
    [5, 0, 14.85], [-2.8, 0, 14.85], [-3.1, 0, 14.95],
  ];
  const sides = 32, points: number[] = [], faces: number[] = [];
  // Keep the valve seat fixed and follow the lower adapter port at the far end.
  const shift = new THREE.Vector3(21, 18.4, 17.6);
  for (const [d, dx, radius, dy = 0] of profile) {
    const center = origin.clone().addScaledVector(axis, d).addScaledVector(x, dx).addScaledVector(y, dy)
      .addScaledVector(shift, THREE.MathUtils.smoothstep(d, 8, 62));
    const start = points.length / 3, next = (start + sides) % (profile.length * sides);
    for (let k = 0; k < sides; k++) {
      const angle = 2 * Math.PI * k / sides, j = (k + 1) % sides;
      const p = center.clone().addScaledVector(x, radius * Math.cos(angle)).addScaledVector(y, radius * Math.sin(angle));
      points.push(-p.x / 680, p.z / 680, p.y / 680);
      faces.push(start + k, start + j, next + j, start + k, next + j, next + k);
    }
  }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

// Same datum on both sides of the diameter step, in casting mm.
const rearClipStep = {
  station: [-185.60, 115.30, 287.65, 2.78],
  axis: new THREE.Vector3(1, 0.026, -0.051).normalize(),
  reference: new THREE.Vector3(-4, -5, -5),
};

// V448: follow the original increase in diameter, but keep the whole
// bend outside the case. The donor support is gone; fit the wide end
// to the nearby casting surface, not to an assumed catalogue port.
function makeRearClipUFlare() {
  const { station: [x, y, z, r], axis, reference } = rearClipStep;
  const start = new THREE.Vector3(x, y, z).addScaledVector(axis, -0.07);
  // Center, unit tangent and radius along the bend.
  const stations = [
    [start.x, start.y, start.z, -axis.x, -axis.y, -axis.z, r],
    [-186.262, 115.286, 287.688, -0.99779, -0.01629, 0.06442, 2.83],
    [-187.023, 115.278, 287.743, -0.99686, -0.00617, 0.0789, 3.09],
    [-188.288, 115.279, 287.857, -0.99488, 0.00849, 0.10075, 3.36],
    [-189.923, 115.306, 288.044, -0.99183, 0.02386, 0.12533, 3.54],
    [-192.174, 115.379, 288.362, -0.98738, 0.03929, 0.15341, 3.6],
    [-195.817, 115.554, 288.997, -0.98085, 0.05268, 0.18748, 3.64],
    [-199.914, 115.782, 289.84, -0.97559, 0.05395, 0.21289, 3.68],
    [-204.116, 115.994, 290.795, -0.97274, 0.04267, 0.22793, 3.73],
    [-208.396, 116.135, 291.814, -0.97211, 0.01945, 0.23372, 3.78],
    [-212.727, 116.148, 292.851, -0.9729, -0.0157, 0.23069, 3.84],
    [-216.356, 116.02, 293.696, -0.97368, -0.05441, 0.22132, 3.91],
    [-219.986, 115.731, 294.494, -0.97335, -0.10203, 0.20537, 4.0],
    [-221.667, 115.455, 294.71, -0.96981, -0.23459, 0.06666, 4.08],
    [-223.289, 114.932, 294.721, -0.92451, -0.37715, -0.05511, 4.2],
    [-224.781, 114.185, 294.525, -0.84205, -0.50912, -0.1782, 4.34],
    [-226.078, 113.246, 294.13, -0.72141, -0.62487, -0.29852, 4.52],
    [-227.123, 112.157, 293.556, -0.56329, -0.71719, -0.4103, 4.86],
    [-227.87, 110.965, 292.825, -0.37194, -0.77805, -0.50627, 5.34],
    [-228.186, 110.138, 292.267, -0.23023, -0.79756, -0.55758, 5.78],
    [-228.323, 109.513, 291.819, -0.11921, -0.80008, -0.58793, 6.1],
    [-228.398, 108.501, 291.056, -0.04399, -0.79585, -0.60389, 6.25],
  ];
  // Axial offsets for the 16 rim samples and center of the flange face.
  const trim = [
    -0.096, -0.101, -0.132, -0.171, -0.201, -0.034, 0.18, 0.361,
    0.481, 0.513, 0.444, 0.318, 0.149, -0.03, -0.091, -0.082, -0.193,
  ];
  const sides = trim.length - 1, last = stations.length - 1;
  const positions: number[] = [], faces: number[] = [];
  const put = (p: THREE.Vector3) => positions.push(-p.x, p.z, p.y);
  let previous = axis.clone().negate();
  const u = new THREE.Vector3().crossVectors(reference, previous).normalize();
  const turn = new THREE.Quaternion();
  stations.forEach(([cx, cy, cz, ax, ay, az, radius], i) => {
    const center = new THREE.Vector3(cx, cy, cz);
    const tangent = new THREE.Vector3(ax, ay, az).normalize();
    // Transport the initial U-ring frame without twisting the elbow.
    u.applyQuaternion(turn.setFromUnitVectors(previous, tangent));
    const v = new THREE.Vector3().crossVectors(tangent, u);
    previous = tangent;
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides;
      const p = center.clone().addScaledVector(u, radius * Math.cos(angle))
        .addScaledVector(v, radius * Math.sin(angle));
      if (i === last) p.addScaledVector(tangent, trim[j]);
      put(p);
      if (i === last) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      faces.push(a, b, b + sides, a, b + sides, a + sides);
    }
    if (i === last) {
      const cap = positions.length / 3, offset = last * sides;
      put(start);
      put(center.addScaledVector(tangent, trim[sides]));
      for (let j = 0; j < sides; j++) {
        const next = (j + 1) % sides;
        faces.push(cap, next, j, cap + 1, offset + j, offset + next);
      }
    }
  });
  const flare = new THREE.BufferGeometry().setIndex(faces);
  flare.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  // Compute creases in mm: after scaling, the position hash would
  // group different sides of this small tube in the same cell.
  return mergeVertices(toCreasedNormals(flare, Math.PI / 4), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448 lower return. Casting mm, from the diameter step around the
// housing to the lower clip exit. The original step is inside the case;
// the first ring is the exterior datum for the adjoining flared section.
function makeRearClipULine() {
  // x, y, z and local radius measured along the taper.
  const stations = [
    rearClipStep.station, [-179.39, 115.49, 287.09, 2.77],
    [-173.14, 115.73, 286.13, 2.75], [-166.96, 116.04, 284.82, 2.74],
    [-160.89, 116.52, 283.15, 2.72], [-154.99, 117.27, 281.08, 2.72],
    [-149.28, 118.37, 278.67, 2.71], [-143.79, 119.86, 275.98, 2.70],
    [-138.50, 121.66, 273.10, 2.69], [-133.32, 123.59, 270.13, 2.65],
    [-128.08, 125.28, 267.16, 2.60], [-122.73, 126.17, 264.16, 2.55],
    [-120.07, 126.10, 262.62, 2.53], [-117.51, 125.58, 261.07, 2.51],
    [-115.16, 124.51, 259.48, 2.49], [-113.17, 122.88, 257.88, 2.47],
    [-109.90, 118.57, 255.00, 2.42], [-106.99, 113.58, 252.83, 2.38],
    [-103.92, 108.43, 251.64, 2.34], [-102.24, 105.90, 251.54, 2.32],
    [-100.47, 103.49, 251.86, 2.31], [-98.65, 101.26, 252.65, 2.30],
    [-96.87, 99.27, 253.93, 2.29], [-95.25, 97.55, 255.71, 2.28],
    [-93.93, 96.13, 257.93, 2.27], [-93.05, 95.01, 260.50, 2.26],
    [-92.75, 94.16, 263.29, 2.26], [-93.10, 93.57, 266.16, 2.25],
    [-94.02, 93.22, 268.98, 2.24], [-96.89, 93.14, 274.33, 2.22],
    [-100.36, 93.72, 279.38, 2.19], [-104.03, 94.69, 284.29, 2.17],
    [-107.92, 95.60, 289.06, 2.15], [-112.26, 96.03, 293.48, 2.13],
    [-117.33, 95.83, 297.03, 2.10], [-122.94, 95.30, 299.69, 2.09],
    [-128.85, 94.84, 301.72, 2.09], [-134.88, 94.59, 303.43, 2.08],
    [-140.93, 94.47, 305.16, 2.08], [-146.85, 94.09, 307.20, 2.07],
    [-149.69, 93.59, 308.39, 2.07], [-152.39, 92.73, 309.68, 2.06],
    [-155.07, 91.82, 310.93, 2.06],
  ];
  // At the last station the cut follows the clip edge on one side and
  // clears hose 8 on the other. No extra clip or fastener geometry.
  const rim = [
    [-154.830, 92.835, 310.165], [-155.040, 92.575, 309.615], [-155.330, 91.975, 309.055],
    [-155.770, 91.575, 308.835], [-155.820, 91.145, 308.835], [-155.650, 91.035, 309.435],
    [-155.380, 91.005, 310.085], [-155.150, 90.965, 310.825], [-154.920, 90.995, 311.655],
    [-154.720, 91.035, 312.415], [-154.550, 91.195, 312.955], [-154.530, 91.775, 312.715],
    [-154.620, 92.395, 312.345], [-154.600, 92.635, 311.765], [-154.770, 92.835, 311.275],
    [-154.830, 92.885, 310.695],
  ];
  const centers = stations.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const last = centers.length - 1, sides = rim.length;
  const positions: number[] = [], faces: number[] = [];
  const reference = rearClipStep.reference; // away from every tangent
  const put = (x: number, y: number, z: number) => positions.push(-x / 680, z / 680, y / 680);
  for (let i = 0; i < last; i++) {
    const axis = i === 0 ? rearClipStep.axis
      : centers[i + 1].clone().sub(centers[i - 1]).normalize();
    const u = new THREE.Vector3().crossVectors(reference, axis).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const radius = stations[i][3];
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides;
      const p = centers[i].clone().addScaledVector(u, radius * Math.cos(angle))
        .addScaledVector(v, radius * Math.sin(angle));
      put(p.x, p.y, p.z);
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      faces.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  for (const [x, y, z] of rim) put(x, y, z);
  const cap = positions.length / 3, offset = last * sides;
  for (const p of [centers[0], centers[last]]) put(p.x, p.y, p.z);
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides;
    faces.push(cap, next, j, cap + 1, offset + j, offset + next);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 4), 1e-6);
}

// V448 front transition sleeve, casting mm. Preserve the five fitted
// pipe ends at the inlet and the stepped shoulder against the trunk.
function makeFrontBundleSleeve() {
  // Y (one value per rim point at angled ends), X/Z centre, X/Z radii.
  // The optional start index and X/Z pairs replace just the part of
  // the ellipse shaped by the valve or the adjacent tube mouths.
  type Section = [number | number[], number, number, number, number, number?, number[]?];
  const sections: Section[] = [
    [[
      14.34, 14.43, 14.574, 14.745, 14.935, 15.035, 15.16, 15.155, 15.318, 15.17, 15.15, 15.155,
      15.205, 15.12, 14.91, 14.71, 14.62, 14.465, 14.28, 14.13, 13.99, 13.94, 14.01, 14.17,
    ], -249.77, 370.37, 3.24, 3.24],
    [[
      14.22, 14.32, 14.52, 14.83, 15.02, 15.175, 15.265, 15.52, 15.74, 15.75, 15.7, 15.555,
      15.37, 15.2, 14.9, 14.64, 14.46, 14.26, 14.11, 14, 13.9, 13.91, 14, 14.08,
    ], -249.77, 370.37, 4.55, 4.55, 17, [
      -254.1553, 369.195, -254.31, 370.37, -254.1553, 371.545, -253.7018, 372.64,
    ]],
    [[
      14.35, 14.47, 14.68, 14.98, 15.24, 15.38, 15.63, 15.71, 16.06, 16.39, 16.04, 15.84,
      15.52, 15.27, 14.99, 14.76, 14.56, 14.42, 14.28, 14.16, 14.08, 14.05, 14.11, 14.22,
    ], -249.77, 370.37, 5.5, 5.5, 0, [
      -249.77, 375.89, -248.3284, 375.7502, -246.955, 375.2457, -245.7961, 374.3439,
      -244.9376, 373.16, -244.5154, 371.778, -244.44, 370.37, -244.6989, 369.0112,
      -245.2667, 367.77, -246.1143, 366.7143, -246.985, 365.5462, -248.2999, 364.8835,
      -249.77, 364.77, -251.2039, 365.0188, -252.545, 365.5636, -253.7015, 366.4385,
      -254.5591, 367.605, -254.8121, 369.019, -254.82, 370.37, -254.8121, 371.721,
      -254.4639, 373.08, -253.5672, 374.1672, -252.465, 375.0379, -251.1832, 375.644,
    ]],
    [[
      14.73, 14.85, 15.06, 15.36, 15.62, 15.76, 16.01, 16.08, 16.63, 16.79, 16.23, 15.99,
      15.9, 15.65, 15.37, 15.14, 14.94, 14.8, 14.66, 14.54, 14.46, 14.43, 14.49, 14.6,
    ], -249.63, 370.33, 5.84, 5.78, 7, [
      -244.2642, 368.8947, -244.9203, 367.57, -245.7466, 366.3466, -246.765, 365.1652,
      -248.2274, 364.6131, -249.77, 364.54,
    ]],
    [[
      16.65, 16.65, 16.65, 16.65, 16.65, 16.65, 16.735, 16.93, 17.13, 17.24, 16.86, 16.66,
      16.67, 16.65, 16.65, 16.65, 16.65, 16.65, 16.65, 16.65, 16.65, 16.65, 16.65, 16.65,
    ], -249.66, 370.32, 5.93, 5.89, 6, [
      -243.815, 370.32, -244.2256, 368.8844, -244.7211, 367.455, -245.5981, 366.1981,
      -246.825, 365.2691, -248.2844, 364.8256, -249.77, 364.67, -251.133, 364.8798,
      -252.625, 365.2191, -253.7966, 366.2117, -254.7262, 367.415,
    ]],
    [[
      17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.61, 17.76, 17.75, 17.64, 17.5,
      17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5, 17.5,
    ], -249.72, 370.36, 5.88, 5.9, 6, [
      -244.227, 370.3606, -244.4188, 368.9361, -244.9982, 367.615, -245.7961, 366.3961,
      -247.035, 365.6328, -248.3533, 365.2246, -249.7238, 365.0395, -251.1079, 365.1732,
      -252.5272, 365.4837,
    ]],
    [19, -249.89, 370.48, 5.72, 5.94, 6, [
      -244.255, 370.48, -244.5484, 368.9918, -245.3937, 367.7791, -246.6631, 367.132,
      -247.6962, 366.5599, -248.7081, 365.9774, -249.8746, 365.4375, -251.285, 365.0612,
      -252.705, 365.4138,
    ]],
    [22, -250.28, 370.68, 5.43, 5.98, 9, [
      -246.9386, 367.0378, -248.0012, 366.4643, -249.0344, 365.8794, -250.2327, 365.2255,
    ]],
    [25, -250.56, 370.81, 5.34, 6.05, 8, [
      -246.0541, 367.865, -247.132, 366.9793, -248.2403, 366.4648, -249.2864, 365.9566,
      -250.4768, 365.3508,
    ]],
    [26.1, -250.57, 370.95, 5.47, 6.12, 7, [
      -245.5033, 369.4146, -246.0285, 368.0132, -246.9707, 366.9506, -248.1459, 366.4084,
      -249.2508, 365.8745, -250.4934, 365.3606, -251.7079, 365.7378, -252.9456, 366.1616,
      -254.3884, 366.672,
    ]],
    [28.6, -250.4, 370.84, 5.54, 6.13, 7, [
      -245.5025, 369.3608, -245.9694, 368.0036, -246.744, 366.8128, -247.9048, 366.1525,
      -249.0688, 365.6152, -250.3141, 365.482, -251.6666, 365.3861, -253.09, 365.6698,
      -254.2679, 366.5549,
    ]],
    [29.12, -250.35, 370.79, 5.5, 6.05, 7, [
      -245.4317, 369.3196, -246.0327, 368.0426, -246.5364, 366.6, -247.8614, 366.1311,
      -249.0284, 365.6012, -250.2824, 365.3965, -251.6748, 365.2134,
    ]],
    [29.76, -250.25, 370.51, 5.35, 5.36, 8, [
      -245.9567, 368.0379, -246.467, 366.7199, -247.6348, 365.9907, -248.9113, 365.5887,
      -250.2369, 365.2925, -251.6346, 365.3329,
    ]],
    [31.2, -250.04, 370.42, 5.21, 5.16, 0, [
      -250.04, 375.63, -248.676, 375.4621, -247.36, 375.0186, -246.2358, 374.1889,
      -245.4241, 373.06, -244.9785, 371.7633,
    ]],
  ];
  const sides = 24, vertices: number[] = [], faces: number[] = [];
  const cutX = -254.92084; // V448 crop shared with the adjoining trunk.
  for (const [y, x, z, rx, rz, first = 0, profile = []] of sections) {
    const row = vertices.length / 3;
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides, i = (j - first) * 2;
      const px = profile[i] ?? x + rx * Math.sin(angle);
      const pz = profile[i + 1] ?? z + rz * Math.cos(angle);
      vertices.push(-Math.max(cutX, px), pz, typeof y === "number" ? y : y[j]);
      if (row === 0) continue;
      const a = row + j, b = row + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }
  const lipStart = vertices.length / 3, end = lipStart - sides;
  // The trunk has an uneven cut. Only its mating rim needs extra points.
  const lip = [
    [-249.0084, 32.1862, 375.2323], [-248.6883, 31.9862, 375.2923],
    [-248.1084, 32.1262, 374.9723], [-247.5083, 32.0942, 374.6473],
    [-247.3483, 31.9062, 374.6123], [-246.9484, 31.7612, 374.4723],
    [-246.1484, 31.8012, 373.5123], [-245.8083, 31.6662, 373.0323],
    [-245.5483, 31.6462, 372.8923], [-245.2483, 31.8462, 372.2523],
    [-245.1684, 31.9512, 371.4723], [-245.1284, 32.1062, 371.2923],
    [-245.0283, 32.1212, 370.5123], [-245.1684, 32.0962, 369.6973],
    [-245.2083, 31.8512, 369.4923], [-245.2884, 31.7712, 369.0723],
    [-245.4684, 31.8062, 368.6923], [-245.4884, 31.6612, 368.5523],
    [-245.5483, 31.7812, 368.4323], [-245.8684, 31.7862, 367.8323],
    [-246.1484, 31.9612, 367.6323], [-246.2684, 32.1062, 367.4523],
    [-246.5084, 31.9712, 367.3323], [-246.6284, 32.1062, 367.1323],
    [-246.7883, 31.9712, 366.9923], [-246.8684, 32.1112, 366.8323],
    [-247.4684, 32.1212, 366.2523], [-247.9734, 32.0841, 366.0923],
    [-248.0483, 31.9662, 366.0123], [-248.3684, 32.1062, 365.9523],
    [-249.265, 32.1, 365.75], [-249.459, 31.784, 365.636],
    [-250.4484, 31.8162, 365.4723], [-250.7483, 31.7712, 365.4723],
    [-251.8284, 31.8012, 365.7923], [-252.4484, 31.9212, 365.9923],
    [-253.2884, 31.9512, 366.5723], [-253.5484, 32.1212, 366.8323],
    [-254.0884, 32.0712, 367.3323], [-254.19, 32.346, 367.532],
    [-254.4484, 32.4961, 367.9723], [-254.6884, 32.5261, 368.5723],
    [-254.7884, 32.3911, 368.8723], [-254.9208, 32.4177, 369.5523],
    [-254.9208, 32.0986, 371.4287], [-254.7084, 32.4011, 371.7723],
    [-254.4283, 32.4261, 372.3923], [-253.9484, 32.4461, 373.1723],
    [-253.6683, 32.3861, 373.7123], [-253.3084, 32.4112, 374.1523],
    [-252.8084, 32.5062, 374.4123], [-251.9884, 32.3862, 374.9323],
    [-251.4084, 32.4411, 375.1123], [-250.8483, 32.4411, 375.1123],
    [-250.6084, 32.2212, 375.2323],
  ];
  for (const [x, y, z] of lip) vertices.push(-Math.max(cutX, x), z, y);
  // Each section vertex advances to the nearest corresponding lip vertex.
  const joins = [0, 2, 5, 6, 9, 11, 13, 17, 21, 25, 28, 31, 33, 34, 36, 38, 41, 43, 44, 46, 47, 50, 51, 54];
  let i = 0;
  for (let j = 0; j < sides; j++) {
    while (i < joins[j]) {
      faces.push(end + j, lipStart + i + 1, lipStart + i);
      i++;
    }
    faces.push(end + j, end + (j + 1) % sides, lipStart + i);
  }
  for (; i < lip.length; i++) faces.push(end, lipStart + (i + 1) % lip.length, lipStart + i);
  const inletCenter = lipStart + lip.length;
  vertices.push(249.77, 370.37, 14.74, 250.05, 370.44, 31.65);
  for (let j = 0; j < sides; j++) faces.push(inletCenter, (j + 1) % sides, j);
  for (let j = 0; j < lip.length; j++) {
    faces.push(inletCenter + 1, lipStart + j, lipStart + (j + 1) % lip.length);
  }
  const sleeve = new THREE.BufferGeometry().setIndex(faces);
  sleeve.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(sleeve, Math.PI / 4), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm. The middle run sits between the upper return and
// the broad hook. Its underside follows the hook, not a circular sweep.
function makeFrontMiddleLine() {
  // Each section is a Y station and 16 ordered X,Z pairs. At the angled
  // cuts Y varies around the rim. Keep both neighbouring meshes intact.
  const sections: [number | number[], number[]][] = [
    [[-23.94, -23.83, -23.8, -23.77, -23.7, -23.7, -23.74, -23.77, -23.85, -24.02, -24.04, -24.07, -24.1, -24.13, -24.07, -24.11], [
      -239.65, 356.51, -238.99, 356.43, -238.43, 356.4, -238.01, 356.31,
      -237.83, 356.07, -238.05, 355.96, -238.37, 356.07, -238.95, 356.17,
      -239.62, 356.13, -240.28, 355.93, -240.85, 355.65, -241.18, 355.36,
      -241.46, 355.41, -241.33, 355.72, -240.9, 356, -240.32, 356.32,
    ]],
    [[-23, -23, -23, -23.1, -23.02, -23.02, -23, -23, -23, -23.05, -23.15, -23.08, -23.06, -23, -23, -23], [
      -239.68, 357.29, -238.685, 357.154, -237.849, 356.751, -237.35, 356.04,
      -237.25, 355.71, -237.49, 355.57, -237.894, 355.802, -238.731, 356.145,
      -239.73, 356.1, -240.779, 355.882, -241.58, 355.35, -241.97, 355.08,
      -242.27, 355.35, -242.11, 356.06, -241.54, 356.722, -240.683, 357.138,
    ]],
    [-22, [
      -239.72, 358.06, -238.711, 357.707, -237.859, 357.014, -237.312, 356.082,
      -237.16, 355.38, -237.4, 355.21, -237.883, 355.395, -238.73, 355.855,
      -239.74, 356.09, -240.779, 356.068, -241.75, 355.52, -242.22, 355.32,
      -242.48, 355.66, -242.163, 356.839, -241.593, 357.594, -240.732, 358.021,
    ]],
    [-20, [
      -239.7, 359.61, -238.752, 359.183, -237.952, 358.389, -237.438, 357.338,
      -237.292, 356.234, -237.489, 355.814, -237.915, 355.855, -238.763, 356.376,
      -239.72, 356.71, -240.695, 356.825, -241.55, 356.696, -241.971, 356.881,
      -242.159, 357.351, -241.995, 358.357, -241.459, 359.167, -240.651, 359.604,
    ]],
    [-18, [
      -239.61, 361.05, -238.664, 360.569, -237.883, 359.739, -237.403, 358.671,
      -237.275, 357.422, -237.463, 356.798, -237.886, 356.706, -238.78, 357.291,
      -239.75, 357.67, -240.743, 357.902, -241.63, 357.942, -242.047, 358.325,
      -242.211, 358.951, -241.998, 359.979, -241.419, 360.736, -240.577, 361.109,
    ]],
    [-14, [
      -239.8, 363.39, -238.872, 362.93, -238.128, 362.15, -237.698, 361.155,
      -237.606, 359.9, -237.797, 359.147, -238.214, 358.903, -239.115, 359.397,
      -240.08, 359.73, -241.132, 359.966, -242.23, 359.893, -242.635, 360.387,
      -242.592, 361.317, -242.257, 362.443, -241.636, 363.133, -240.77, 363.461,
    ]],
    [-12, [
      -239.87, 364.44, -238.944, 364.074, -238.212, 363.393, -237.803, 362.483,
      -237.733, 361.278, -237.933, 360.459, -238.352, 360.072, -239.252, 360.35,
      -240.22, 360.54, -241.36, 360.692, -242.716, 360.441, -243.088, 360.945,
      -242.838, 362.117, -242.381, 363.355, -241.733, 364.058, -240.85, 364.434,
    ]],
    [-8, [
      -240.38, 366.23, -239.537, 365.915, -238.874, 365.285, -238.509, 364.425,
      -238.464, 363.358, -238.662, 362.564, -239.048, 362.036, -239.842, 361.943,
      -240.72, 361.97, -241.73, 362.159, -242.884, 362.101, -243.242, 362.739,
      -243.07, 363.878, -242.682, 365.072, -242.085, 365.78, -241.275, 366.183,
    ]],
    [-4, [
      -241.15, 367.55, -240.296, 367.26, -239.608, 366.664, -239.208, 365.84,
      -239.134, 364.812, -239.326, 364, -239.715, 363.401, -240.508, 363.166,
      -241.39, 363.12, -242.335, 363.358, -243.267, 363.491, -243.639, 364.251,
      -243.673, 365.277, -243.398, 366.397, -242.832, 367.088, -242.041, 367.49,
    ]],
    [0, [
      -242.04, 368.68, -241.2, 368.411, -240.505, 367.835, -240.078, 367.028,
      -239.97, 366.011, -240.146, 365.213, -240.523, 364.614, -241.301, 364.333,
      -242.16, 364.25, -243.062, 364.496, -243.906, 364.675, -244.26, 365.434,
      -244.371, 366.4, -244.158, 367.493, -243.645, 368.189, -242.899, 368.602,
    ]],
    [4, [
      -242.92, 369.6, -242.103, 369.42, -241.428, 368.906, -241.013, 368.121,
      -240.907, 367.092, -241.076, 366.3, -241.443, 365.721, -242.204, 365.438,
      -243.04, 365.31, -243.934, 365.516, -244.798, 365.637, -245.129, 366.24,
      -245.21, 367.064, -244.983, 368.129, -244.482, 368.906, -243.756, 369.42,
    ]],
    [8, [
      -243.85, 370.17, -243.071, 370.013, -242.429, 369.525, -242.035, 368.763,
      -241.931, 367.741, -242.088, 367.022, -242.437, 366.577, -243.171, 366.483,
      -243.97, 366.425, -244.818, 366.599, -245.631, 366.672, -245.951, 367.086,
      -246.034, 367.715, -245.821, 368.671, -245.342, 369.447, -244.647, 369.971,
    ]],
    [12, [
      -244.72, 370.41, -243.986, 370.312, -243.396, 369.937, -243.052, 369.329,
      -242.984, 368.483, -243.144, 367.905, -243.476, 367.579, -244.17, 367.567,
      -244.93, 367.515, -245.747, 367.573, -246.548, 367.567, -246.844, 367.855,
      -246.899, 368.332, -246.655, 369.108, -246.167, 369.761, -245.486, 370.216,
    ]],
    [14, [
      -245.14, 370.05, -244.508, 369.939, -244.016, 369.645, -243.751, 369.204,
      -243.729, 368.617, -243.883, 368.252, -244.174, 368.095, -244.769, 368.2,
      -245.43, 368.23, -246.123, 368.264, -246.767, 368.291, -247.041, 368.476,
      -247.116, 368.771, -246.894, 369.266, -246.434, 369.688, -245.816, 369.962,
    ]],
    [14.55, [
      -245.44, 369.46, -244.908, 369.362, -244.495, 369.177, -244.274, 368.93,
      -244.266, 368.628, -244.405, 368.427, -244.654, 368.32, -245.136, 368.353,
      -245.69, 368.39, -246.26, 368.469, -246.767, 368.577, -247.008, 368.733,
      -247.093, 368.919, -246.92, 369.163, -246.531, 369.354, -246.01, 369.457,
    ]],
    [[15.147, 15.233, 15.344, 15.415, 15.422, 15.407, 15.372, 15.351, 15.307, 15.221, 15.135, 15.086, 15.039, 15.024, 15.022, 15.073], [
      -246.01, 369.1, -245.641, 369.04, -245.333, 368.929, -245.132, 368.785,
      -245.07, 368.63, -245.144, 368.559, -245.354, 368.504, -245.669, 368.478,
      -246.04, 368.49, -246.411, 368.539, -246.726, 368.617, -246.916, 368.707,
      -246.99, 368.79, -246.905, 368.933, -246.705, 369.042, -246.383, 369.101,
    ]],
  ];
  const sides = 16, vertices: number[] = [], faces: number[] = [];
  for (const [y, xz] of sections) {
    for (let j = 0; j < sides; j++) {
      vertices.push(-xz[2 * j], xz[2 * j + 1], typeof y === "number" ? y : y[j]);
    }
  }
  const cap = vertices.length / 3, end = cap - sides;
  for (let row = sides; row < cap; row += sides) {
    for (let j = 0; j < sides; j++) {
      const a = row + j, b = row + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }

  // The hook end is crescent-shaped. Join its two arcs in pairs;
  // a fan from the centroid would cross the inner edge.
  faces.push(12, 11, 13);
  for (let j = 1; j < 7; j++) {
    const a = (12 + j) % sides, b = 12 - j;
    faces.push(a, b, b - 1, a, b - 1, (a + 1) % sides);
  }
  faces.push(3, 5, 4);
  const center = new THREE.Vector3();
  for (let j = 0; j < sides; j++) {
    center.add(new THREE.Vector3().fromArray(vertices, 3 * (end + j)));
    faces.push(cap, end + j, end + (j + 1) % sides);
  }
  center.divideScalar(sides).toArray(vertices, 3 * cap);
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, THREE.MathUtils.degToRad(75)), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448: matching rims in casting mm. Keep the upper and lower runs
// independently selectable, separated by 0.11 mm along Y at the cut.
const frontReturnSeam = [
  [-241.23, -23.1, 346.21], [-240.6, -23.07, 346.32],
  [-240.21, -23.08, 346.75], [-239.92, -23.1, 347.4],
  [-239.84, -23.13, 348.07], [-239.91, -23.21, 348.69],
  [-240.56, -23.38, 349.15], [-241.38, -23.47, 349.61],
  [-242.38, -23.45, 349.93], [-243.05, -23.59, 349.85],
  [-243.48, -23.49, 349.26], [-243.66, -23.232, 348.64],
  [-243.575, -23.586, 347.98], [-243.4, -23.41, 347.23],
  [-242.97, -23.617, 346.96], [-242.34, -23.345, 346.51],
];

function makeFrontLowerLine() {
  const sides = frontReturnSeam.length;
  const inlet = frontReturnSeam.map((_, i) => {
    const [x, y, z] = frontReturnSeam[(sides - i) % sides];
    return [x, y + 0.11, z];
  });
  const transition = [
    [-241.75, -22, 346.05], [-242.56512, -22, 346.45479],
    [-243.17614, -22, 347.11005], [-243.62786, -22, 347.94602],
    [-243.76, -22, 348.5], [-243.62, -22, 349.01],
    [-243.32, -22, 349.33], [-242.7, -22, 349.32],
    [-241.75, -22, 349.005], [-240.93488, -22, 348.72921],
    [-240.25533, -22, 348.46993], [-239.95601, -22, 348.05107],
    [-239.69458, -22, 347.40615], [-239.78214, -22, 346.73098],
    [-240.24386, -22, 346.19081], [-240.93488, -22, 345.9573],
  ];
  // Centre X, station Y, floor Z, half width, side height, crown
  // height, arch slope, tilt, shoulder lift and left/right bias.
  const stations = [
    [-241.44, -21, 346.26, 2.46, 2.06, 2.76, 1.32, 0.69, 0.58, 0.08],
    [-241.17, -20, 346.59, 2.8, 2.14, 2.665, 1.45, 0.57, 0.85, -0.18],
    [-241.08, -18, 347.56, 3.02, 2.34, 2.845, 1.65, 0.4, 0.83, -0.03],
    [-241.285, -14, 349.78, 3.145, 2.65, 2.895, 2.1, 0.185, 0.59, 0.08],
    [-241.78, -10, 351.88, 3.13, 2.72, 2.7, 2.3, 0.16, 0.44, 0],
    [-242.35, -6, 353.63, 3.2, 2.7, 2.66, 2.42, 0.1, 0.43, 0.02],
    [-243.06, -2, 355.44, 3.15, 2.51, 2.29, 2.36, 0.065, 0.35, 0],
    [-243.93, 2, 357.38, 2.92, 2.27, 1.535, 2, 0.04, 0.25, 0],
    [-244.79, 6, 359.3, 2.69, 1.9, 1.065, 1.755, 0.043, 0.18, 0],
    [-245.8, 10, 361.39, 2.49, 1.475, 0.575, 1.595, 0.136, 0.11, 0],
    [-246.37, 12, 362.34, 2.36, 1.225, 0.485, 1.44, 0.14, 0.13, 0],
    [-247, 14, 363.41, 2.18, 1.1, 0.88, 1.3, 0.15, 0.15, 0],
  ];
  const neck = [
    [-247.31, 15, 363.96], [-248.09833, 15, 364.07523],
    [-248.76664, 15, 364.29624], [-249.21319, 15, 364.59837],
    [-249.29787, 15, 364.8498], [-249.04247, 15, 365.09956],
    [-248.75555, 15, 365.12366], [-248.09833, 15, 364.95304],
    [-247.31, 15, 364.85], [-246.52167, 15, 364.84589],
    [-245.86445, 15, 364.88717], [-245.72753, 15, 364.83348],
    [-245.52213, 15, 364.55461], [-245.40681, 15, 364.33968],
    [-245.85336, 15, 364.09825], [-246.52167, 15, 363.96808],
  ];
  const outlet = [
    [-247.85, 15.86, 364.35], [-248.49, 15.76, 364.37],
    [-249.03, 15.66, 364.53], [-249.28, 15.46, 364.8],
    [-249.45, 15.23, 365.08], [-249.28, 15.17, 365.28],
    [-248.94, 15.27, 365.25], [-248.33, 15.39, 365.22],
    [-247.54, 15.58, 365.2], [-246.82, 15.72, 365.156],
    [-246.38, 15.88, 365.13], [-246.13, 15.96, 365.14],
    [-245.99, 16.05, 365.04], [-246.09, 15.98, 364.87],
    [-246.37, 15.8, 364.64], [-246.85, 15.785, 364.42],
  ];
  // The exposed underside is elliptical. The hidden wall follows the
  // wider return directly above it, tapering to the angled sleeve.
  const lift = [0, 0, 0, .1, .5, .95, .44, 0, 0];
  const round = [0, 0, 0, 0, .46, .64, .10, 0, 0];
  const rings = [inlet, transition];
  for (const [x, y, z, width, height, crown, slope, tilt, rise, bias] of stations) {
    const section = inlet.map((_, i) => {
      const angle = 2 * Math.PI * i / sides;
      const c = Math.cos(angle), s = Math.sin(angle), u = Math.max(0, -c);
      const shoulder = lift[Math.min(i, sides - i)] * (rise + Math.sign(s) * bias);
      const dz = height * (1 - Math.max(0, c)) + slope * u + (crown - height - slope) * u * u;
      return [x - width * s, y, z + dz + s * tilt + shoulder];
    });
    rings.push(section.map(([px, py, pz], i) => {
      const j = Math.min(i, sides - i), w = round[j] / 2;
      if (!w) return [px, py, pz];
      const a = section[i - 1], b = section[i + 1];
      // Ease both shoulders without disturbing the sampled bottom arc.
      const dx = j === 5 ? (i === 5 ? 0.078 : -0.078) : 0;
      return [px + w * (a[0] + b[0] - 2 * px) + dx, py,
        pz + w * (a[2] + b[2] - 2 * pz) - (j === 4 ? 0.08 : 0)];
    }));
  }
  rings.push(neck, outlet);

  const vertices: number[] = [], faces: number[] = [];
  const put = ([x, y, z]: number[]) => vertices.push(-x, z, y);
  for (const ring of rings) ring.forEach(put);
  const cap = vertices.length / 3, end = cap - sides;
  for (let row = sides; row < cap; row += sides) {
    for (let j = 0; j < sides; j++) {
      const a = row + j, b = row + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }
  for (const rim of [inlet, outlet]) {
    put([0, 1, 2].map(i => rim.reduce((sum, point) => sum + point[i], 0) / sides));
  }
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    faces.push(cap, k, j, cap + 1, end + j, end + k);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, THREE.MathUtils.degToRad(75)), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm. Follow the upper return from the lower line around
// the wider hook, then into the oblique sleeve beside the front valve.
function makeFrontUpperLine() {
  const inlet = frontReturnSeam;
  // Centre XYZ, tangent angle in YZ (degrees), section radii and X skew.
  const stations = [
    [-241.555, -24.53, 348.35, 158, 2.01, 1.69, 0.38], [-241.31, -26.06, 349.26, 142, 1.98, 1.76, 0.21],
    [-241.24, -27.53, 350.66, 128, 1.94, 1.91, 0.3], [-241.29, -28.39, 352.12, 111, 1.8, 1.91, 0.37],
    [-241.42, -28.82, 353.56, 95, 1.58, 1.9, 0.4], [-241.59, -28.72, 354.67, 81, 1.3, 1.86, 0.35],
    [-241.51, -28.13, 355.97, 63, 1.23, 1.75, 0.26], [-241.26, -27, 357.15, 49, 1.47, 1.62, 0.13],
    [-241.16, -25.7, 357.98, 36, 1.6, 1.55, 0], [-241.21, -22, 360.56, 29, 1.62, 1.52, 0],
    [-241.56, -18, 362.92, 25, 1.61, 1.53, 0], [-241.59, -16, 364.03, 24, 1.57, 1.52, -0.05],
    [-241.62, -14, 365.15, 23, 1.57, 1.5, -0.1], [-241.98, -10, 366.87, 18, 1.48, 1.42, -0.15],
    [-242.47, -6, 368.39, 14, 1.42, 1.36, -0.13], [-243.07, -2, 369.57, 12, 1.37, 1.32, -0.2],
    [-243.73, 2, 370.55, 10, 1.28, 1.33, -0.22], [-244.46, 6, 371.33, 8, 1.24, 1.31, -0.21],
    [-245.2, 10, 371.88, 6, 1.2, 1.33, -0.21], [-245.625, 12, 372.06, 5, 1.17, 1.34, -0.29],
  ];
  // The last two contours flatten against the adjacent arc at the sleeve.
  const neck = [
    [-246.31047, 13.32645, 373.36344], [-245.85624, 13.36495, 373.21735],
    [-245.46231, 13.41864, 372.93698], [-245.17821, 13.50248, 372.51416],
    [-245.03723, 13.55724, 372.04076], [-245.06014, 13.58796, 371.56736],
    [-245.22742, 13.61852, 371.16693], [-245.52024, 13.62647, 370.91106],
    [-245.84118, 13.58324, 370.87643], [-246.13777, 13.53199, 370.9773],
    [-246.35149, 13.47049, 371.33009], [-246.57625, 13.39953, 371.77341],
    [-246.7957, 13.33084, 372.26348], [-246.97525, 13.24887, 372.73269],
    [-246.92595, 13.24598, 373.06516], [-246.76913, 13.27206, 373.33753],
  ];
  const outlet = [
    [-246.80362, 14.57775, 373.39025], [-246.344, 14.64836, 373.1772],
    [-245.9917, 14.73273, 372.902], [-245.774, 14.8884, 372.462],
    [-245.7038, 14.9516, 372.0172], [-245.7781, 14.9627, 371.5663],
    [-245.94, 15, 371.17], [-246.25, 14.96, 370.92],
    [-246.455, 14.86, 370.91], [-246.625, 14.75, 371.09],
    [-246.78, 14.63, 371.57], [-246.965, 14.54, 372.03],
    [-247.32, 14.43, 372.54], [-247.59, 14.31, 373.085],
    [-247.66, 14.28, 373.275], [-247.43, 14.445, 373.435],
  ];
  const sides = inlet.length, vertices: number[] = [], faces: number[] = [];
  const put = ([x, y, z]: number[]) => vertices.push(-x, z, y);
  inlet.forEach(put);
  for (const [x, y, z, degrees, rx, radius, skew] of stations) {
    const angle = THREE.MathUtils.degToRad(degrees);
    for (let j = 0; j < sides; j++) {
      const phase = 2 * Math.PI * j / sides, c = Math.cos(phase);
      put([x + rx * Math.sin(phase) + skew * c,
        y - radius * c * Math.sin(angle), z + radius * c * Math.cos(angle)]);
    }
  }
  neck.forEach(put);
  outlet.forEach(put);
  const cap = vertices.length / 3, end = cap - sides;
  for (let row = sides; row < cap; row += sides) {
    for (let j = 0; j < sides; j++) {
      const a = row + j, b = row + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }
  for (const rim of [inlet, outlet]) {
    put([0, 1, 2].map(i => rim.reduce((sum, point) => sum + point[i], 0) / sides));
  }
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    faces.push(cap, k, j, cap + 1, end + j, end + k);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 3), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm. The wider return leaves the 23-point shoulder
// of the thin hook and flattens between the upper and lower strands.
function makeFrontHookBend() {
  const shoulder = [
    [-245.7904, -42.6044, 364.1873], [-245.7904, -42.2719, 364.2673],
    [-245.6704, -41.9544, 364.1473], [-245.2703, -41.8269, 364.2873],
    [-245.0503, -41.6294, 364.2873], [-244.7303, -41.5081, 364.3073],
    [-244.4104, -41.6194, 364.2473], [-244.0904, -41.6319, 364.0273],
    [-244.0103, -41.8844, 363.9473], [-243.8504, -41.9756, 363.8473],
    [-243.6303, -42.2719, 363.4873], [-243.5303, -42.2719, 363.2273],
    [-243.6104, -42.5919, 362.8873], [-243.8104, -42.9419, 362.5473],
    [-244.0504, -43.0819, 362.2673], [-244.5703, -43.2794, 362.2673],
    [-245.2303, -43.3994, 362.3073], [-245.2103, -43.4394, 362.5673],
    [-245.3704, -43.5094, 363.0673], [-245.3704, -43.5319, 363.5473],
    [-245.5703, -43.4244, 363.5473], [-245.7904, -43.1469, 363.5473],
    [-245.8304, -42.8469, 363.8873],
  ];
  // Centre XYZ and X/Z radii in successive transverse sections.
  const stations = [
    [-244.82, -41.63, 362.59, 1.59, 1.74], [-244.63, -40.28, 362.57, 1.94, 1.97],
    [-243.93, -39.15, 362.11, 2.24, 2.17], [-242.7, -38, 361.44, 2.65, 2.28],
    [-240.31, -36, 360.16, 2.88, 2.44], [-239.1, -35, 359.38, 2.54, 2.55],
    [-238.17, -34, 358.57, 2.28, 2.62], [-237.63, -33, 357.76, 2.32, 2.68],
    [-237.42, -32, 357.14, 2.44, 2.74], [-237.38, -30, 355.98, 2.564, 2.87],
    [-237.66, -28, 354.78, 2.613, 2.96], [-238.25, -26, 353.64, 2.734, 3.16],
    [-239.07, -24, 352.61, 3.0615, 3.44], [-239.68, -22, 352.2, 3.28, 3.61],
    [-240.15, -20, 352.9, 3.3, 3.51], [-240.65, -16, 355.28, 3.32, 3.34],
    [-241.15, -12, 357.24, 3.27, 3.29], [-241.47, -10, 357.96, 3.27, 3.24],
    [-242.13, -6, 359.53, 3.27, 3.04], [-242.96, -2, 360.8484, 3.19, 2.94],
    [-243.84, 2, 362.0352, 2.98, 2.8], [-244.77, 6, 363.3108, 2.82, 2.63],
    [-245.68, 10, 364.6552, 2.61, 2.33],
  ];
  // Three measured contours approaching the oblique sleeve beside the valve.
  const neck = [
    [-248.52813, 12, 365.86374], [-248.17445, 12, 366.20915],
    [-247.62359, 12, 366.67374], [-246.92945, 12, 367.17202],
    [-246.16, 12, 367.3948], [-245.39055, 12, 367.29202],
    [-244.69641, 12, 366.99374], [-244.14555, 12, 366.52915],
    [-243.79187, 12, 365.94374], [-243.67, 12, 365.2948],
    [-243.79187, 12, 364.64586], [-244.14555, 12, 364.06045],
    [-244.69641, 12, 363.59586], [-245.39055, 12, 363.29758],
    [-246.16, 12, 363.1948], [-246.92945, 12, 363.29758],
    [-247.62359, 12, 363.59586], [-248.17445, 12, 364.06045],
    [-248.52813, 12, 364.64586], [-248.65, 12, 365.2948],
    [-249.1667, 14.04, 366.7677], [-248.8087, 14, 366.9616],
    [-248.2512, 14, 367.3377], [-247.5487, 14, 367.7892],
    [-246.77, 14, 368.0624], [-245.9913, 14, 367.9792],
    [-245.2888, 14, 367.7377], [-244.7313, 14.07, 367.3616],
    [-244.3733, 14.2, 366.8877], [-244.25, 14.32, 366.3624],
    [-244.3733, 14, 365.9271], [-244.7313, 14, 365.4632],
    [-245.2888, 14, 365.0371], [-245.9913, 14, 364.7456],
    [-246.77, 14, 364.6624], [-247.5487, 14, 364.7456],
    [-248.2512, 14, 364.9871], [-248.8087, 14, 365.4232],
    [-249.2667, 14.18, 365.8371], [-249.37, 14.08, 366.3624],
  ];
  const lip = [
    [-249.62, 14.75, 366.82], [-249.2, 14.73, 366.95],
    [-248.7, 14.78, 367.12], [-247.9, 14.93, 367.52],
    [-247, 15.17, 368.03], [-246.1, 15.31, 368.25],
    [-245.36, 15.41, 368.37], [-245, 15.65, 368.26],
    [-244.75, 15.83, 367.94], [-244.515, 16.27, 367.6],
    [-244.59, 16.86, 367.19], [-244.9, 16.965, 366.65],
    [-245.33, 16.95, 366.07], [-245.62, 16.66, 365.5],
    [-246.12, 16.14, 365.37], [-247.03, 15.79, 365.41],
    [-248, 15.55, 365.42], [-248.965, 15.28, 365.42],
    [-249.615, 15.08, 365.62], [-249.785, 14.98, 366.19],
  ];
  const sides = lip.length, first = shoulder.length;
  const vertices: number[] = [], faces: number[] = [];
  for (const [x, y, z] of shoulder) vertices.push(-x, z, y);
  stations.forEach(([x, y, z, rx, rz], i) => {
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * (j - 4) / sides;
      // The first section tips back into the tight turn at the shoulder.
      const tilt = i === 0 ? 0.62 * Math.cos(angle) : 0;
      vertices.push(-(x + rx * Math.sin(angle)), z + rz * Math.cos(angle), y + tilt);
    }
  });
  for (const [x, y, z] of [...neck, ...lip]) vertices.push(-x, z, y);

  // Bridge the unequal contours without twisting the short inside edge.
  const joins = [2, 2, 2, 4, 5, 6, 9, 10, 11, 12, 13, 14, 14, 15, 16, 16, 16, 21, 21, 21];
  let i = 0;
  for (let j = 0; j < sides; j++) {
    while (i < joins[j]) {
      faces.push(i, i + 1, first + j);
      i++;
    }
    faces.push(i, first + (j + 1) % sides, first + j);
  }
  for (; i < first; i++) faces.push(i, (i + 1) % first, first);

  const cap = vertices.length / 3, end = cap - sides;
  for (let row = first + sides; row < cap; row += sides) {
    for (let j = 0; j < sides; j++) {
      const a = row + j, b = row + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }
  // Recess the caps to keep the neighboring parts separately selectable.
  vertices.push(244.82297, 363.40904, -42.44972, 247.03, 366.72, 15.48);
  for (let j = 0; j < first; j++) faces.push(cap, (j + 1) % first, j);
  for (let j = 0; j < sides; j++) faces.push(cap + 1, end + j, end + (j + 1) % sides);
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 3), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm. Keep the oblique cut at the scan boundary. The
// small return widens into a separate model at the irregular shoulder.
function makeFrontHookLine() {
  const cutX = -254.92084;
  const cutYZ = [
    [-21.02178, 359.42545], [-21.06197, 359.01467], [-20.76405, 358.53343],
    [-19.94505, 358.15244], [-19.10328, 357.82687], [-18.11742, 357.55287],
    [-17.24192, 357.61867], [-16.82446, 357.95704], [-16.71778, 358.34944],
    [-16.57805, 358.74291], [-16.74498, 359.25736], [-17.60153, 359.69541],
    [-18.5738, 359.94478], [-19.49277, 360.07891], [-20.34864, 360.07074],
    [-20.83387, 359.79304],
  ];
  const stations = [
    [-253.51, -21.49, 359.65, 1.07], [-252.54, -23.49, 360.43, 1.06],
    [-251.33, -26.01, 361.43, 1.05], [-250.15, -28.48, 362.71, 1.05],
    [-249.07, -30.98, 364.01, 1], [-247.97, -33.49, 365.31, 0.98],
    [-246.88, -36.01, 366.58, 0.98], [-246.3, -37.5, 367.21, 0.98],
    [-245.74, -38.99, 367.68, 0.99], [-245.42, -40, 367.85, 1],
    [-245.09, -41.01, 367.69, 1], [-244.88, -41.78, 367.24, 0.99],
    [-244.73, -42.37, 366.55, 0.98], [-244.7, -42.7, 365.69, 1],
    [-244.71, -42.79, 364.89, 1.01],
  ];
  // Follow the 23-point rim of the wider bend without changing its mesh.
  const shoulder = [
    [-245.669, -42.663, 364.242], [-245.669, -42.356, 364.316],
    [-245.558, -42.062, 364.205], [-245.188, -41.944, 364.335],
    [-244.984, -41.761, 364.335], [-244.688, -41.649, 364.353],
    [-244.392, -41.752, 364.298], [-244.097, -41.764, 364.094],
    [-244.022, -41.997, 364.02], [-243.874, -42.082, 363.928],
    [-243.671, -42.356, 363.595], [-243.578, -42.356, 363.354],
    [-243.652, -42.652, 363.04], [-243.837, -42.975, 362.725],
    [-244.059, -43.105, 362.466], [-244.54, -43.288, 362.466],
    [-245.151, -43.399, 362.503], [-245.132, -43.436, 362.744],
    [-245.28, -43.5, 363.206], [-245.28, -43.521, 363.65],
    [-245.465, -43.422, 363.65], [-245.669, -43.165, 363.65],
    [-245.706, -42.888, 363.965],
  ];
  const sides = cutYZ.length, vertices: number[] = [], faces: number[] = [];
  const put = (p: THREE.Vector3) => vertices.push(-p.x, p.z, p.y);
  const inlet = new THREE.Vector3(cutX, -18.84, 358.88);
  const outlet = new THREE.Vector3(-244.69, -42.65, 363.52);
  for (const [y, z] of cutYZ) vertices.push(-cutX, z, y);
  const centers = stations.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  centers.forEach((center, i) => {
    const axis = (centers[i + 1] ?? outlet).clone().sub(centers[i - 1] ?? inlet).normalize();
    const u = new THREE.Vector3(0, -axis.z, axis.y).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const radius = stations[i][3];
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides - Math.PI / 2;
      put(center.clone().addScaledVector(u, radius * Math.cos(angle))
        .addScaledVector(v, radius * Math.sin(angle)));
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      faces.push(a, b, b + sides, a, b + sides, a + sides);
    }
  });

  const rim = vertices.length / 3, cap = rim + shoulder.length;
  const end = new THREE.Vector3();
  for (const [x, y, z] of shoulder) {
    vertices.push(-x, z, y);
    end.add(new THREE.Vector3(x, y, z));
  }
  put(inlet);
  put(end.divideScalar(shoulder.length));

  // Match each side to a rim vertex so the last strip follows the step
  // without twisting across its short edges. Close both ends separately.
  const joins = [1, 2, 2, 5, 5, 7, 7, 10, 10, 13, 14, 17, 19, 20, 21, 21];
  let j = 0;
  for (let i = 0; i < sides; i++) {
    const k = (i + 1) % sides, a = rim - sides + i;
    while (j < joins[i]) {
      faces.push(a, rim + j + 1, rim + j);
      j++;
    }
    faces.push(a, rim - sides + k, rim + j, cap, k, i);
  }
  for (; j < shoulder.length; j++) {
    faces.push(rim - sides, rim + (j + 1) % shoulder.length, rim + j);
  }
  for (let i = 0; i < shoulder.length; i++) {
    faces.push(cap + 1, rim + i, rim + (i + 1) % shoulder.length);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 4), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm: from the original cut plane to the sleeve lip.
// Keep the cut at its measured station; lift only the bend over the rib.
function makeFrontArcLine() {
  // Centre XYZ and two section radii, measured across the flow direction.
  const stations = [
    [-245.14, -59.07558, 333.31, 3.91, 3.72], [-245.3, -57, 333.64, 3.9, 3.71],
    [-245.58, -54, 334.6, 3.89, 3.7], [-245.86, -51, 335.94, 3.88, 3.69],
    [-246.18, -48, 337.32, 3.87, 3.68], [-246.52, -45, 338.52, 3.86, 3.67],
    [-246.86, -42, 339.63, 3.85, 3.65], [-247.15, -39, 341, 3.84, 3.63],
    [-247.34, -36, 342.91, 3.83, 3.6], [-247.38, -33, 345.3, 3.8, 3.55],
    [-247.3, -30, 348, 3.76, 3.49], [-247.15, -27, 350.94, 3.65, 3.43],
    [-246.94, -24, 354.02, 3.56, 3.39], [-246.56, -21, 356.98, 3.48, 3.36],
    [-246.2, -18, 359.57, 3.4, 3.31], [-245.98, -15, 361.85, 3.3, 3.22],
    [-246.05, -12, 363.81, 3.18, 3.14], [-246.18, -10.5, 364.53, 3.22, 3.19],
    [-246.34, -9, 365.19, 3.26, 3.22], [-246.8, -6, 366.5, 3.29, 3.27],
    [-247.29, -3, 367.61, 3.32, 3.3], [-247.82, 0, 368.47, 3.34, 3.33],
    [-248.36, 3, 369.18, 3.35, 3.34], [-248.93, 6, 369.74, 3.36, 3.36],
    [-249.56, 9, 370.19, 3.37, 3.36], [-250.18, 12, 370.49, 3.36, 3.37],
    [-250.245, 14.43, 370.59, 3.475, 3.515],
  ];
  // Local radial corrections on the side facing the existing clip.
  const shoulder = [
    [0.02, 0.04, 0.08, 0.09, 0.06, 0.03],
    [0.10, 0.28, 0.45, 0.20, 0.10, 0.03],
    [0.18, 0.48, 0.56, 0.24, 0.12, 0.03],
    [0.12, 0.31, 0.41, 0.20, 0.10, 0.03],
  ];
  // The end of the sleeve is oblique, with an uneven perimeter.
  const lipRadius = [
    0, -0.04, -0.10, -0.10, -0.03, 0.02, 0.04, 0.04, 0.02, 0,
    0, 0.02, 0.05, 0.08, 0.04, -0.04, -0.13, -0.12, -0.07, 0,
  ];
  const lipDepth = [
    -0.20, -0.12, -0.08, 0.04, 0.19, 0.29, 0.35, 0.36, 0.33, 0.25,
    0.13, 0.01, -0.10, -0.21, -0.27, -0.25, -0.32, -0.32, -0.27, -0.21,
  ];
  const centers = stations.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const last = centers.length - 1, sides = lipRadius.length;
  const outlet = new THREE.Vector3(-0.203, 1, 0.055).normalize();
  const vertices: number[] = [], faces: number[] = [];
  const put = (p: THREE.Vector3) => vertices.push(-p.x, p.z, p.y);
  centers.forEach((center, i) => {
    const axis = i === 0 ? new THREE.Vector3(0, 1, 0) : i === last ? outlet
      : centers[i + 1].clone().sub(centers[i - 1]).normalize();
    const u = new THREE.Vector3(axis.y, -axis.x, 0).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const [, , , rx, ry] = stations[i];
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides;
      const dr = i === last ? lipRadius[j] : (shoulder[i - 15]?.[j - 7] ?? 0);
      const p = center.clone().addScaledVector(u, (rx + dr) * Math.cos(angle))
        .addScaledVector(v, (ry + dr) * Math.sin(angle));
      if (i === last) p.addScaledVector(axis, lipDepth[j]);
      put(p);
      if (i === 0) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  });
  const cap = vertices.length / 3, end = cap - sides;
  put(centers[0]);
  put(centers[last].clone().addScaledVector(outlet, 0.01));
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    faces.push(cap, k, j, cap + 1, end + j, end + k);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 4), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm. Rebuild only the outside strand between the
// diagonal line and the existing upper opening. No clip geometry.
function makeRearClipOuterLine() {
  const stations = [
    [-87.47, 88.25, 256.83, 1.79], [-90.4, 87.68, 259.82, 1.84],
    [-94.59, 86.84, 264.1, 1.84], [-97.41, 86.34, 266.93, 1.84],
    [-98.81, 86.14, 268.43, 1.86], [-100.05, 86.1, 269.99, 1.91],
    [-101.08, 86.53, 271.73, 1.98], [-102.01, 87.19, 273.65, 2.01],
    [-102.97, 87.97, 276.96, 2.03], [-103.84, 88.91, 280.32, 2.06],
    [-104.91, 89.62, 283.49, 2.1], [-106.04, 90.22, 286.6, 2.1],
    [-107.24, 90.71, 289.65, 2.09], [-108.49, 91.04, 292.64, 2.04],
    [-109.94, 91.26, 295.43, 2.03], [-111.63, 91.37, 297.98, 2.04],
    [-113.54, 91.39, 300.32, 2.05], [-115.58, 91.44, 302.52, 2.04],
    [-117.8, 91.42, 304.53, 2.05], [-120.15, 91.45, 306.43, 2.05],
    [-122.67, 91.36, 308.15, 2.05], [-125.25, 91.2, 309.82, 2.06],
    [-127.95, 90.83, 311.36, 2.05], [-130.7, 90.34, 312.85, 2.04],
    [-133.49, 89.71, 314.3, 2.03], [-136.32, 89.02, 315.77, 1.99],
    [-139.22, 88.23, 317.11, 1.97], [-142.09, 87.36, 318.5, 1.95],
    [-144.97, 86.57, 319.87, 1.92], [-148, 85.75, 321.14, 1.9],
    [-150.7, 85.15, 322.22, 1.88],
  ];
  const sides = 16, vertices: number[] = [], faces: number[] = [];
  const put = (p: THREE.Vector3) => vertices.push(-p.x, p.z, p.y);
  function ring(center: THREE.Vector3, tangent: THREE.Vector3, radius: number | number[], trim?: number[]) {
    const axis = tangent.clone().normalize();
    const u = new THREE.Vector3(axis.z, 0, -axis.x).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const start = vertices.length / 3;
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides;
      const r = typeof radius === "number" ? radius : radius[j];
      const p = center.clone().addScaledVector(u, r * Math.cos(angle)).addScaledVector(v, r * Math.sin(angle));
      if (trim) p.addScaledVector(axis, trim[j]);
      put(p);
      if (!start) continue;
      const a = start + j, b = start + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }

  // The lower saddle is sampled on the fitted diagonal, not the
  // original fused surface. Concentric rings follow its curved wall.
  const bend = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-79.4, 88.5, 252.1), new THREE.Vector3(-81, 89.89, 251.1),
    new THREE.Vector3(-82.9, 89.4, 252.3), new THREE.Vector3(-85.5, 88.65, 254.9),
  );
  const base = bend.v0, axis = bend.v1.clone().sub(base).normalize();
  ring(base, axis, 0.72, [
    -1.364, -1.409, -1.518, -1.594, -1.624, -1.686, -1.727, -1.739,
    -1.72, -1.674, -1.649, -1.578, -1.462, -1.4, -1.361, -1.349,
  ]);
  ring(base, axis, 1.25, [
    -1.271, -1.495, -1.687, -1.819, -1.869, -1.826, -1.866, -1.885,
    -1.901, -1.969, -1.93, -1.8, -1.598, -1.34, -1.229, -1.206,
  ]);
  ring(base, axis, 1.74, [
    -1.264, -1.574, -1.842, -2.027, -2.097, -2.041, -1.996, -2.018,
    -2.149, -2.241, -2.199, -2.014, -1.724, -1.37, -1.108, -1.072,
  ]);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    ring(bend.getPoint(t), bend.getTangent(t), 1.74 + 0.03 * t);
  }
  const rim = new THREE.Vector3(-152.6, 84.63, 322.88);
  const centers = stations.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  centers.forEach((center, i) => {
    const tangent = (centers[i + 1] ?? rim).clone().sub(centers[i - 1] ?? bend.v3);
    ring(center, tangent, stations[i][3]);
  });

  // The scanned exit is oblique and slightly oval.
  const exit = new THREE.Vector3(-0.92, -0.22, 0.36).normalize();
  ring(rim, exit,
    [1.77, 1.78, 1.78, 1.79, 1.93, 2.03, 1.97, 2.12, 2.06, 2.03, 2.04, 2.01, 1.91, 1.85, 1.79, 1.78],
    [0.38, 0.02, -0.46, -0.34, -0.49, -0.54, -0.39, -0.06, 0.4, 0.84, 1.43, 1.8, 1.8, 1.48, 1.25, 1.05],
  );
  const cap = vertices.length / 3, end = cap - sides;
  put(base.clone().addScaledVector(axis, -1.539));
  put(rim.clone().addScaledVector(exit, 0.26));
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides;
    faces.push(cap, k, j, cap + 1, end + j, end + k);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 4), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// V448, casting mm. The lower end rests on the rib. The upper end
// follows the side of the fitted U return; neither adjacent pipe moves.
function makeRearRiserLine() {
  // Section centers and radii along the exposed run.
  const stations = [
    [-102.27, 81.91, 257.28, 2.09], [-102.48, 82.21, 259.16, 2.14],
    [-102.92, 82.78, 260.69, 2.20], [-103.50, 83.41, 262.57, 2.19],
    [-104.12, 83.97, 264.80, 2.14], [-104.95, 84.57, 267.74, 2.12],
    [-105.76, 85.13, 270.21, 2.10], [-106.42, 85.55, 272.40, 2.09],
    [-106.98, 85.98, 274.62, 2.08], [-107.70, 86.61, 277.12, 2.07],
    [-108.62, 87.48, 279.81, 2.08], [-109.50, 88.34, 282.29, 2.09],
    [-110.40, 89.27, 284.64, 2.10], [-111.25, 90.23, 286.81, 2.10],
  ];
  const centers = stations.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const last = centers.length - 1, sides = 20;
  const foot = new THREE.Vector3(0, 0, 1);
  const branch = new THREE.Vector3(-113.78, 95.97, 294.54).sub(centers[last]).normalize();
  const positions: number[] = [], faces: number[] = [];
  const put = (p: THREE.Vector3) => positions.push(-p.x, p.z, p.y);
  function ring(center: THREE.Vector3, axis: THREE.Vector3, radius: number, trim?: number[]) {
    const u = new THREE.Vector3(0, -axis.z, axis.y).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const offset = positions.length / 3;
    for (let j = 0; j < sides; j++) {
      const angle = j * 2 * Math.PI / sides;
      const point = center.clone().addScaledVector(u, radius * Math.cos(angle))
        .addScaledVector(v, radius * Math.sin(angle));
      if (trim) point.addScaledVector(axis, trim[j]);
      put(point);
      if (offset === 0) continue;
      const a = offset + j, b = offset + (j + 1) % sides;
      faces.push(a - sides, b - sides, b, a - sides, b, a);
    }
  }

  // Axial offsets sampled around each seat. Use an inner ring at the
  // rib and two at the saddle so the caps cannot bridge either curve.
  ring(centers[0], foot, 1.06, [
    -0.166, -0.202, -0.278, -0.291, -0.238, -0.126, 0.035, 0.229, 0.437, 0.638,
    0.691, 0.559, 0.398, 0.224, 0.053, -0.032, -0.090, -0.147, -0.196, -0.232,
  ]);
  ring(centers[0], foot, stations[0][3], [
    -0.357, -0.353, -0.355, -0.362, -0.386, -0.404, -0.083, 0.597, 0.499, 0.897,
    1.107, 0.847, 0.530, 0.204, 0.114, 0.005, -0.110, -0.221, -0.318, -0.358,
  ]);
  for (let i = 1; i < last; i++) {
    const axis = centers[i + 1].clone().sub(centers[i - 1]).normalize();
    ring(centers[i], axis, stations[i][3]);
  }
  const top = centers[last];
  ring(top, branch, stations[last][3]);
  ring(top.clone().addScaledVector(branch, 3.35), branch, 2.03);
  ring(top, branch, 2.02, [
    8.987, 8.988, 8.502, 7.453, 6.391, 5.329, 4.730, 4.585, 4.921, 5.765,
    7.105, 8.382, 8.968, 9.022, 8.967, 8.860, 8.756, 8.748, 8.834, 8.931,
  ]);
  ring(top, branch, 1.42, [
    8.097, 7.932, 7.575, 6.962, 6.290, 5.767, 5.348, 5.315, 5.484, 6.041,
    6.699, 7.443, 7.887, 8.080, 8.237, 8.258, 8.264, 8.258, 8.257, 8.229,
  ]);
  ring(top, branch, 0.76, [
    7.522, 7.375, 7.141, 6.837, 6.530, 6.251, 6.118, 6.118, 6.209, 6.381,
    6.697, 7.049, 7.350, 7.500, 7.584, 7.664, 7.722, 7.719, 7.655, 7.607,
  ]);

  const cap = positions.length / 3, end = cap - sides;
  put(centers[0].clone().addScaledVector(foot, 0.35232));
  put(top.clone().addScaledVector(branch, 7.04308));
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides;
    faces.push(cap, next, j, cap + 1, end + j, end + next);
  }
  const pipe = new THREE.BufferGeometry().setIndex(faces);
  pipe.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(pipe, Math.PI / 4), 1e-6)
    .scale(1 / 680, 1 / 680, 1 / 680);
}

// Shared tube-end datum in casting mm. The socket barrel has its own axis.
const rearDiagonalSeat = {
  center: new THREE.Vector3(-15.65, 117.06, 222.40),
  axis: new THREE.Vector3(0.907863, 0.292968, -0.299923).normalize(),
};

// V448 diagonal line, casting mm. The scan is two torn strips on opposite
// sides of the flange. Sweep one constant section behind the U, around the
// outside edge of the flange and back into the socket inlet.
// These stations are fitted to this casting, not a separate PET number.
function makeRearDiagonalLine() {
  const centers = [
    [-123.24, 96.00, 285.61], [-122.23, 93.47, 286.73], [-120.79, 90.88, 286.98],
    [-119.04, 88.47, 286.41], [-117.15, 86.38, 285.18], [-115.19, 84.62, 283.54],
    [-113.20, 83.14, 281.65], [-111.15, 81.94, 279.62], [-109.04, 81.03, 277.51],
    [-106.84, 80.46, 275.39], [-104.54, 80.22, 273.30], [-102.19, 80.21, 271.25],
    [-99.80, 80.37, 269.26], [-97.38, 80.66, 267.31], [-94.93, 81.05, 265.43],
    [-92.44, 81.52, 263.62], [-89.92, 82.06, 261.87], [-87.36, 82.66, 260.21],
    [-84.77, 83.32, 258.62], [-82.14, 84.03, 257.13], [-79.48, 84.80, 255.74],
    [-76.78, 85.63, 254.44], [-74.07, 86.52, 253.25], [-71.33, 87.47, 252.16],
    [-68.58, 88.49, 251.17], [-65.83, 89.59, 250.27], [-63.09, 90.77, 249.48],
    [-60.37, 92.06, 248.78], [-57.69, 93.46, 248.17], [-55.07, 95.00, 247.68],
    [-52.53, 96.70, 247.31], [-50.11, 98.58, 247.06], [-47.85, 100.65, 246.97],
    [-45.82, 102.94, 247.03], [-44.09, 105.44, 247.27], [-42.74, 108.17, 247.56],
    [-41.77, 111.03, 247.99], [-41.21, 113.95, 248.64], [-40.98, 116.93, 249.03],
    [-41.05, 119.84, 248.69], [-41.30, 122.41, 247.51], [-41.66, 124.36, 245.58],
    [-42.05, 125.40, 243.05], [-42.30, 125.51, 240.18], [-41.87, 125.11, 237.31],
    [-40.78, 124.30, 234.68], [-39.16, 123.19, 232.42], [-37.17, 121.94, 230.55],
    [-34.90, 120.65, 229.01], [-32.44, 119.40, 227.75], [-29.83, 118.28, 226.69],
    [-27.09, 117.34, 225.77], [-24.26, 116.67, 224.92], [-21.36, 116.33, 224.10],
    [-18.46, 116.43, 223.27],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  centers.push(rearDiagonalSeat.center);

  // Trim the end rings along their axes to match the two uneven seats.
  const head = [-0.281, -0.066, -0.021, -0.149, -0.26, -0.339, -0.371, -0.354, -0.334, -0.272, -0.098, 0.031, -0.129, -0.348, -0.528, -0.483];
  const tail = [-0.513, -0.481, -0.06, -0.23, -0.463, -0.499, -0.51, -0.474, -0.412, -0.347, -0.31, -0.313, -0.354, -0.419, -0.481, -0.519];
  const sides = head.length, radius = 2.95, last = centers.length - 1;
  const positions: number[] = [], faces: number[] = [];
  const reference = new THREE.Vector3(3, 0, 2); // clear of every tangent
  const start = new THREE.Vector3(0.195668, -0.777643, 0.597482).normalize();
  const end = rearDiagonalSeat.axis;
  function push(p: THREE.Vector3) {
    positions.push(-p.x / 680, p.z / 680, p.y / 680);
  }
  centers.forEach((center, i) => {
    const axis = i === 0 ? start : i === last ? end
      : centers[i + 1].clone().sub(centers[i - 1]).normalize();
    const u = new THREE.Vector3().crossVectors(axis, reference).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    for (let j = 0; j < sides; j++) {
      const angle = j * Math.PI * 2 / sides;
      const trim = i === 0 ? head[j] : i === last ? -tail[j] : 0;
      push(center.clone().addScaledVector(u, radius * Math.cos(angle))
        .addScaledVector(v, radius * Math.sin(angle)).addScaledVector(axis, trim));
      if (i === last) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      faces.push(a, b, b + sides, a, b + sides, a + sides);
    }
  });

  const cap = positions.length / 3, offset = last * sides;
  push(centers[0].clone().addScaledVector(start, 0.23));
  push(centers[last].clone().addScaledVector(end, 0.23));
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides;
    faces.push(cap, next, j, cap + 1, offset + j, offset + next);
  }
  const line = new THREE.BufferGeometry().setIndex(faces);
  line.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return mergeVertices(toCreasedNormals(line, Math.PI / 4), 1e-6);
}

// V448 rear diagonal socket, casting mm. This is a scan region, not a
// separate catalogue SKU. Keep the narrow inlet at the line's cut and
// offset the barrel over the rib without moving the line or the casing.
function makeRearDiagonalSocket() {
  const origin = new THREE.Vector3(-0.2695, 125.36934, 219.47252);
  const axis = new THREE.Vector3(0.91583117, 0.35848091, -0.18095498).normalize();
  const across = new THREE.Vector3(-axis.y, axis.x, 0).normalize();
  const up = new THREE.Vector3().crossVectors(axis, across);
  const frame = new THREE.Matrix4().makeBasis(across, up, axis).setPosition(origin);

  const count = 32, positions: number[] = [], faces: number[] = [];
  function ring(z: number, x: number, y: number, rx: number, ry = rx, tabs = 0, keys = 0) {
    for (let j = 0; j < count; j++) {
      const a = 2 * Math.PI * j / count;
      const extra = tabs * Math.max(0, Math.cos(4 * a)) ** 2 + (j % 4 < 2 ? keys : 0);
      positions.push(x + (rx + extra) * Math.cos(a), y + (ry + extra) * Math.sin(a), z);
    }
  }

  // Recess the small end along the tube, not along the keyed barrel.
  // The entry widens slightly around the final bend. Leave the end cap
  // clear of the floor and the outer lip clear of the adjacent rib.
  const inverse = frame.clone().invert();
  const inlet = rearDiagonalSeat.center.clone().applyMatrix4(inverse);
  const direction = rearDiagonalSeat.axis.clone().transformDirection(inverse);
  const u = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
  const v = new THREE.Vector3().crossVectors(direction, u);
  const floor = 0.8;
  for (const [depth, radius] of [
    [floor, 3.15], [-0.3, 3.15], [-2.2, 3.35], [-2.5, 3.6],
    [-2.5, 4.13], [-2.3, 4.38], [-0.3, 4.38], [0.45, 4.58], [0.85, 4.94],
  ]) {
    const center = inlet.clone().addScaledVector(direction, depth);
    for (let j = 0; j < count; j++) {
      const a = 2 * Math.PI * j / count;
      const p = center.clone().addScaledVector(u, radius * Math.cos(a)).addScaledVector(v, radius * Math.sin(a));
      positions.push(p.x, p.y, p.z);
    }
  }

  // Blend the tilted inlet into the unchanged outer housing.
  ring(-15.45, -1.6, 0.42, 6.22, 6.75);
  ring(-14.52, -0.68, 1.72, 8.4, 9.1);
  ring(-13, 0.8, 2.8, 10.3, 10.95);
  ring(-10, 2.8, 4.75, 11.72, 11.96);
  ring(-8, 3.9, 6.5, 12.34);
  const x = 4.25, y = 7.15;
  for (const [z, radius, height] of [
    [-6.8, 12.75, 1.3], [-6.25, 13.25, 2.7], [-5.4, 13.45, 3.1],
    [-4.8, 13.45, 3.1], [-4.55, 13.35, 2.85], [-4.3, 12.55, 0.1],
  ]) ring(z, x, y, radius, radius, height);

  // Eight keys around the mouth, then return down the stepped inner wall.
  for (const [z, radius, key = 0] of [
    [12.8, 12.5], [13.85, 12.87], [14.25, 12.87], [14.5, 12.66], [14.55, 11.83],
    [15, 11.65, 0.12], [15.4, 11.65, 1.05], [19.8, 11.65, 1.05], [20.5, 11.22, 0.66],
    [20.5, 9.65], [20.17, 9.18], [16.5, 9], [15.8, 9.88], [15.5, 10.2],
    [11, 10.2], [10.55, 10.97], [10.3, 11.1], [6, 11.1], [5.5, 10.5],
  ]) ring(z, x, y, radius, radius, 0, key);

  const back = positions.length / 3, last = back - count;
  const bottom = inlet.clone().addScaledVector(direction, floor);
  positions.push(bottom.x, bottom.y, bottom.z, x, y, 5.5);
  for (let j = 0; j < count; j++) {
    const next = (j + 1) % count;
    for (let start = 0; start < last; start += count) {
      const a = start + j, b = start + next;
      faces.push(a, b, b + count, a, b + count, a + count);
    }
    faces.push(back, next, j, back + 1, last + j, last + next);
  }
  const socket = new THREE.BufferGeometry().setIndex(faces);
  socket.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const result = mergeVertices(toCreasedNormals(socket, Math.PI / 5), 1e-5);
  return result.applyMatrix4(frame).rotateZ(Math.PI).rotateX(-Math.PI / 2).scale(1 / 680, 1 / 680, 1 / 680);
}

// V448: keep both saved mesh IDs on the carrier behind PET 360-000/1.
// Fit the #8 tail and its shared 212-point rim with the same transform.
// Orthographic fit in casting mm: the two outer bends share X and Y.
// The valve end and the branch leading to the front remain fixed.
function fitUpperCoolerEnd(position: THREE.BufferAttribute, count: number) {
  for (let i = 0; i < count; i++) {
    const x = position.getX(i);
    if (-680 * x < 85) continue;
    const station = -680 * x + .4 * (680 * position.getZ(i) - 136) - .38 * (680 * position.getY(i) - 253.5);
    const w = THREE.MathUtils.smoothstep(station, 100, 138) / 680;
    if (w > 0) position.setXYZ(i, x - 12 * w, position.getY(i) + 26.7 * w, position.getZ(i) + 18 * w);
  }
}

// The upper neck reuses 212 vertices at #8, excluding the donor housing ribs.
// The lower neck has its own 20-sided wall and slips inside the #22 socket.
// Neither connection has a separate PET number.
function makeCoolerNeck(
  source: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  side: keyof typeof coolerNecks,
) {
  const { rim, pointsMm, triangles } = coolerNecks[side];
  const position = new THREE.BufferAttribute(new Float32Array(rim.length * 3 + pointsMm.length), 3);
  let dst = 0;
  for (const id of rim) position.setXYZ(dst++, source.getX(id), source.getY(id), source.getZ(id));
  if (side === "upper") fitUpperCoolerEnd(position, dst);
  for (let i = 0; i < pointsMm.length; i += 3) {
    position.setXYZ(dst++, -pointsMm[i] / 680, pointsMm[i + 2] / 680, pointsMm[i + 1] / 680);
  }
  const geometry = new THREE.BufferGeometry().setAttribute("position", position).setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

// V448, PET 360-000/8. Retain the fitted cooler ends, tee and valve seam.
// The compact mesh adds a 20-sided bend and the shared sleeve in casting mm;
// their underside clears the casting without borrowing any support faces.
function compactHose8(regions: { key: PipeKey; geometry: THREE.BufferGeometry }[]) {
  const front = regions.find(r => r.key === "pipeAtfFront")?.geometry;
  const rear = regions.find(r => r.key === coolantHose8.key)?.geometry;
  if (front?.getAttribute("position").count !== 21965 ||
      rear?.getAttribute("position").count !== 140396) return;

  const { pipeAtfFront, pipeCoolantHose8, pointsMm, indices } = hose8Lod;
  const retained = pipeAtfFront.length + pipeCoolantHose8.length;
  const position = new THREE.BufferAttribute(new Float32Array(3 * retained + pointsMm.length), 3);
  const sources = [[front, pipeAtfFront], [rear, pipeCoolantHose8]] as const;
  let dst = 0;
  for (const [geometry, ids] of sources) {
    const pos = geometry.getAttribute("position");
    for (const id of ids) position.setXYZ(dst++, pos.getX(id), pos.getY(id), pos.getZ(id));
  }
  for (let i = 0; i < pointsMm.length; i += 3) {
    position.setXYZ(dst++, -pointsMm[i] / 680, pointsMm[i + 2] / 680, pointsMm[i + 1] / 680);
  }
  fitUpperCoolerEnd(position, position.count);
  const geometry = new THREE.BufferGeometry().setAttribute("position", position).setIndex(indices);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal");
  dst = 0;
  for (const [source, ids] of sources) {
    const n = source.getAttribute("normal");
    for (const id of ids) {
      const x = -680 * position.getX(dst);
      if (x <= 85 || x >= 150) normal.setXYZ(dst, n.getX(id), n.getY(id), n.getZ(id));
      dst++;
    }
  }
  return geometry;
}

// PET 360-000/8: the scan loses the hose wall under the clip and crossing lines.
// V448 compact hose indices, before the front hose and sleeve are merged. The
// patch joins the 249- and 419-edge rims; its points are in casting millimetres.
function restoreHose8Wall(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  const index = geometry.index;
  if (pos.count !== 138703 || index?.count !== 275520 * 3) return;
  const { pointsMm, faces } = hose8Wall;
  const xyz = new Float32Array(pos.count * 3 + pointsMm.length);
  xyz.set(pos.array);
  for (let i = 0; i < pointsMm.length; i += 3) {
    const j = pos.count * 3 + i;
    xyz[j] = -pointsMm[i] / 680;
    xyz[j + 1] = pointsMm[i + 2] / 680;
    xyz[j + 2] = pointsMm[i + 1] / 680;
  }
  const triangles = new Uint32Array(index.count + faces.length);
  triangles.set(index.array);
  triangles.set(faces, index.count);
  geometry.setAttribute("position", new THREE.BufferAttribute(xyz, 3));
  geometry.setIndex(new THREE.BufferAttribute(triangles, 1));
  geometry.deleteAttribute("normal");
  geometry.computeVertexNormals();
  geometry.getAttribute("normal").array.set(normal.array);
}

// PET 360-000/9: open 25/25 saddle, not a hose clamp. The two spring
// throats follow the fitted, slightly diverging #7 and #8 runs in V448.
function makeHoseHolder9() {
  const s = new THREE.Shape();
  function arc(x: number, r: number, from: number, to: number, count: number) {
    for (let i = 0; i <= count; i++) {
      const a = THREE.MathUtils.degToRad(from + (to - from) * i / count);
      s.lineTo(x + r * Math.cos(a), r * Math.sin(a));
    }
  }
  // Two open cradles, flared entry lips and a sprung central fork.
  s.moveTo(-28.2, 8.8);
  s.lineTo(-26.7, 8.45).lineTo(-25.1, 6.9);
  arc(-14, 11.85, 151, 399, 31);
  s.lineTo(-6.9, 9.05).lineTo(-7.5, 10.85).lineTo(-8.85, 11.7);
  s.lineTo(-8.55, 12.8).lineTo(-6.65, 12.55).lineTo(-5.25, 11.4);
  s.lineTo(-4.95, 10.1).lineTo(-2.25, 8.05).lineTo(-.8, 5.15);
  s.lineTo(.65, 8.3).lineTo(3.35, 10.6).lineTo(3.85, 12.1);
  s.lineTo(5.05, 13.2).lineTo(7.2, 13.45).lineTo(7.45, 12.3);
  s.lineTo(5.9, 11.55).lineTo(5.4, 10.15);
  arc(14, 13.24, 141, 389, 31);
  s.lineTo(26.65, 7.6).lineTo(28.45, 9.05).lineTo(30, 9.25);
  s.lineTo(30.25, 8.05).lineTo(28.9, 7.45).lineTo(28.25, 6.15);
  arc(14, 14.95, 22, -112, 18);
  s.lineTo(-8.75, -12.45);
  arc(-14, 13.24, -66, -202, 18);
  s.lineTo(-26.85, 6.15).lineTo(-27.45, 7.05).lineTo(-28.55, 7.65);
  s.closePath();
  const web = new THREE.Path();
  web.moveTo(-.85, -4.8).lineTo(-6.05, -11.05).lineTo(4.55, -11.95).closePath();
  s.holes.push(web);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 9, bevelThickness: .18, bevelSize: .16, bevelOffset: -.16, bevelSegments: 1,
  });
  const p = g.getAttribute("position");
  const along = new THREE.Vector3(.929951, .083696, -.358031);
  const across = new THREE.Vector3(-.359614, .409924, -.838236);
  const up = new THREE.Vector3().crossVectors(along, across);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), h = p.getZ(i) - 4.25;
    const blend = (x + 14) / 28;
    v.set(-152.545, 130.571, 297.415).addScaledVector(along, h)
      .addScaledVector(across, x + h * (.046 - .095 * blend))
      .addScaledVector(up, p.getY(i) + h * (-.165 + .205 * blend));
    p.setXYZ(i, -v.x, v.z, v.y);
  }
  g.deleteAttribute("uv");
  return mergeVertices(toCreasedNormals(g, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

// Vehicle mm at the two open 105-005/9 sockets. Keep the extensions part
// of the two PET service meshes. The fitted casing transform is not the
// engine frame. Use the same stations for the coolant animation below.
const port7:THREE.Vector3Tuple[]=[
  [-261,274,-1225],[-261,274,-1234],[-266,278,-1244],[-271,298,-1248],
  [-269,319,-1246],[-253,333,-1238],[-229,342,-1230],[-204,351,-1227],[-179,359,-1234],[-161,365,-1241.5],[-148.5,372.6,-1241.5]
];
const port8:THREE.Vector3Tuple[]=[
  [-185,388,-1255],[-195,385,-1242],[-211,381,-1235],[-225,378,-1237],
  [-249,368,-1254],[-272,351,-1272],[-290,332,-1271],[-298,315,-1258],
  [-298,311,-1246],[-298,311,-1225]
];
const caseStation=([x,y,z]:THREE.Vector3Tuple):THREE.Vector3Tuple=>[-1480-z,-x,y-100];
const portPoint=(a:THREE.Vector3Tuple)=>{
  const [x,y,z]=caseStation(a);
  return new THREE.Vector3(-x,z,y);
};
function joinDistributor(g:THREE.BufferGeometry,points:THREE.Vector3Tuple[]){
  const curve=new THREE.CatmullRomCurve3(points.map(portPoint));
  const tube=new THREE.TubeGeometry(curve,40,11.45,14,false);
  // The end inserted in the collector steps up to the socket bore.
  const p=tube.getAttribute("position"),q=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    const t=Math.floor(i/15)/40;
    const d=points===port7?t:1-t;
    if(d>.09)continue;
    const centre=curve.getPointAt(t);
    q.fromBufferAttribute(p,i).sub(centre).multiplyScalar(1+.104*(1-THREE.MathUtils.smoothstep(d,.03,.09))).add(centre);
    p.setXYZ(i,q.x,q.y,q.z);
  }
  tube.computeVertexNormals();
  tube.deleteAttribute("uv");
  tube.scale(1/680,1/680,1/680);
  const body=g.clone();
  body.deleteAttribute("uv");
  if(!body.hasAttribute("normal"))body.computeVertexNormals();
  return mergeGeometries(body.index?[body,tube]:[body,tube.toNonIndexed()]);
}
function makeHoseHolder13(){
  const curve=new THREE.CatmullRomCurve3(port8.map(portPoint));
  const axis=curve.getTangentAt(.48), origin=curve.getPointAt(.48);
  const u=new THREE.Vector3(0,-1,0).cross(axis).normalize();
  const v=axis.clone().cross(u);
  const outline=new THREE.Shape();
  outline.absarc(0,0,15.4,2.45,6.98,false);
  outline.absarc(0,0,12.5,6.98,2.45,true);
  outline.closePath();
  const shoe=new THREE.ExtrudeGeometry(outline,{depth:11,bevelEnabled:false,curveSegments:14}).translate(0,0,-5.5);
  const tab=new THREE.BoxGeometry(17,4,12).toNonIndexed().translate(0,-16,0);
  const g=mergeGeometries([shoe,tab]);
  g.deleteAttribute("uv");
  return mergeVertices(g,1e-5).applyMatrix4(new THREE.Matrix4().makeBasis(u,v,axis).setPosition(origin))
    .scale(1/680,1/680,1/680);
}

// PET 360-000/7. The fitted 20-sided sweeps share one saddle and a hollow
// bore. Both valve seats follow the scan rims; the third port retains the
// rolled lip and two beads. Coordinates use the same casting frame as #22.
function makeCoolantHose7() {
  const { pointsMm, triangles } = hose7;
  const vertices = new THREE.BufferAttribute(new Float32Array(pointsMm.length), 3);
  for (let i = 0; i < pointsMm.length; i += 3) {
    vertices.setXYZ(i / 3, -pointsMm[i] / 680, pointsMm[i + 2] / 680, pointsMm[i + 1] / 680);
  }
  const geometry = new THREE.BufferGeometry().setAttribute("position", vertices).setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

// Only retire links for meshes actually replaced in this view. Keep the
// saved links intact for Spyder, missing assets and nonstandard oil layers.
export function replacedPdkCooler(ref: string, meshes: Record<string, string[]>) {
  return oilReplacements.some(p => p.legacy.some(n => n === ref) &&
    meshes[p.assembly]?.includes(p.target) && !meshes["pm-360-000"]?.includes(ref));
}

// PET 360-000. Station along the tube in casing mm, not distance from the
// camera or a world axis. The bends and junctions are schematic; the animation
// shows direction, not a measurement of valve position or pump speed.
function pdkFlowStations() {
  type Segment = { line: THREE.Line3; start: number; length: number };
  const runs = new Map<string, Segment[]>();
  function run(key: string, start: number, ...points: THREE.Vector3Tuple[]) {
    const name = prefix + key;
    const segments = runs.get(name) ?? [];
    runs.set(name, segments);
    const path = points.map(p => new THREE.Vector3(...p));
    for (let i = 1; i < path.length; i++) {
      const line = new THREE.Line3(path[i - 1], path[i]);
      const length = line.distance();
      segments.push({ line, start, length });
      start += length;
    }
    return start;
  }

  // ATF: upper case port -> front exchanger port; rear port -> lower case port.
  const feed = run(atfSupply29.key, 0, [-65,-125,150], [-65,-151,141], [-72,-167,156],
    [-80,-169,180], [-120,-168,205], [-127,-169,219], [-129,-173,278],
    [-146,-184,294], [-194,-209,288], [-248,-209,284], [-260,-209,276], [-260,-209,265]);
  run(atfReturn28.key, feed + 94, [-166,-207,266], [-166,-207,281], [-153,-201,289],
    [-133,-190,285], [-128,-187,272], [-125,-184,212], [-114,-184,199],
    [-83,-185,180], [-72,-184,166], [-52,-170,114], [-50,-153,109], [-50,-126,109]);

  // #7 divides at the tee into two independently regulated supply branches.
  const tee: THREE.Vector3Tuple = [-245,103,344];
  const split = run(coolantHose7.key, 0, ...port7.map(caseStation), [-238,130,295], [-242,129,328], tee);
  const front = run(coolantHose7.key, split, tee, [-249,73,344], [-235,40,335]);
  const rear = run(coolantHose7.key, split, tee, [-180,125,322], [-120,122,289], [-69,105,259],
    [-46,111,261], [-25,127,271], [0,145,270], [30,149,255]);
  const lower = run(coolantHose22.key, rear + 42, [66,152,236], [94,158,227], [150,175,216]);
  const gear = run("pipeShortBend", lower, [150,175,216], [181,175,211], [195,159,204], [213,143,201]);
  const upper = run("pipeSupport", gear + 46, [213,143,247], [195,159,248], [181,175,251], [151,177,254]);

  // #8 is a single service mesh with two oppositely directed hoses and a
  // return tee. Both returns meet at the same phase despite different lengths.
  const hose = coolantHose8.key;
  const entry = run(hose, front + 42, [-235,0,335], [-229,-30,346], [-219,-65,341],
    [-219,-105,320], [-219,-135,296], [-223,-170,273], [-236,-180,248]);
  const hot = run("pipeAtfFrontElbow", entry, [-236,-180,248], [-252,-178,234], [-260,-179,217]);
  const outlet = run("pipeAtfRearElbow", hot + 94, [-166,-175,208], [-170,-176,235], [-185,-175,255]);
  const joint: THREE.Vector3Tuple = [-20,59,276];
  const back = run(hose, outlet, [-185,-175,255], [-191,-159,267], [-199,-120,305],
    [-199,-75,333], [-199,-40,349], [-194,15,352], [-192,51,349], [-181,72,327],
    [-162,78,314], [-120,71,294], [-88,63,287], [-69,60,279], joint);
  const segments = runs.get(prefix + hose)!;
  const firstUpper = segments.length;
  const other = run(hose, upper, [151,177,254], [128,164,263], [103,148,252],
    [80,116,259], [63,70,269], [45,60,274], joint);
  const pitch = 144;
  const correction = Math.round((back - other) / pitch) * pitch - (back - other);
  // Distribute any phase mismatch over the upper return, never across a tee.
  const scale = 1 - correction / (other - upper);
  for (const seg of segments.slice(firstUpper)) {
    seg.start = back - (other - seg.start) * scale;
    seg.length *= scale;
  }
  run(hose, back, joint, [-17,90,269], [-11,107,256], [-22,130,245], [-40,141,240],
    [-61,150,242], [-77,152,252], [-106,145,273], [-151,137,283], [-181,152,294], ...port8.map(caseStation));
  return { runs, pitch };
}

/** One clock per viewer for PDK lines and engine coolant hoses. */
export function createPdkFlow() {
  const { runs, pitch } = pdkFlowStations();
  const phase = { value: -1 };
  const bound = new Set<THREE.Mesh>();
  function bind(mesh: THREE.Mesh) {
    if (bound.has(mesh)) return;
    // Swept engine hoses already carry distance in flow order. Do not
    // project their vertices into the PDK casing coordinate system.
    const travel = mesh.geometry.getAttribute("coolantTravelMm");
    if (travel) {
      const stations = Float32Array.from(travel.array, mm => mm / pitch);
      bindPulse(mesh, stations, false);
      return;
    }
    const segments = runs.get(mesh.name);
    if (!segments) return;
    const geometry = mesh.geometry;
    const points = geometry.getAttribute("position");
    const stations = new Float32Array(points.count);
    const p = new THREE.Vector3(), closest = new THREE.Vector3();
    for (let i = 0; i < points.count; i++) {
      p.set(-680 * points.getX(i), 680 * points.getZ(i), 680 * points.getY(i));
      let best = Infinity;
      for (const { line, start, length } of segments) {
        const t = line.closestPointToPointParameter(p, true);
        const d = p.distanceToSquared(line.at(t, closest));
        if (d < best) {
          best = d;
          stations[i] = (start + t * length) / pitch;
        }
      }
    }
    const oil = mesh.name === prefix + atfSupply29.key || mesh.name === prefix + atfReturn28.key;
    bindPulse(mesh, stations, oil);
  }
  function bindPulse(mesh: THREE.Mesh, stations: Float32Array, oil: boolean) {
    mesh.geometry.setAttribute("pdkStation", new THREE.BufferAttribute(stations, 1));
    const tint = { value: new THREE.Color(oil ? 0xff241c : 0x168aff) };
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      mat.onBeforeCompile = shader => {
        shader.uniforms.pdkPhase = phase;
        shader.uniforms.pdkTint = tint;
        // Interpolate intensity, not distance: #8 has shared sleeve triangles
        // bridging opposite flows. Interpolating their stations creates stripes.
        shader.vertexShader = `
          attribute float pdkStation;
          uniform float pdkPhase;
          varying float vPdkPulse;
        ` + shader.vertexShader.replace("#include <begin_vertex>", `
          #include <begin_vertex>
          float pdkTail = fract(pdkPhase - pdkStation + 0.12);
          // Negative station: a dry integral mounting tab, not a fluid path.
          vPdkPulse = pdkStation < 0.0 ? -1.0 : smoothstep(0.0, 0.12, pdkTail) * (1.0 - smoothstep(0.12, 0.55, pdkTail));
        `);
        shader.fragmentShader = `
          uniform float pdkPhase;
          uniform vec3 pdkTint;
          varying float vPdkPulse;
        ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
          if (pdkPhase >= 0.0 && vPdkPulse >= 0.0) {
            outgoingLight = mix(outgoingLight, pdkTint * (0.48 + 1.12 * vPdkPulse), 0.45 + 0.48 * vPdkPulse);
          }
          #include <opaque_fragment>
        `);
      };
      mat.needsUpdate = true;
    }
    bound.add(mesh);
  }
  function advance(enabled: boolean, now: number) {
    if (enabled) {
      for (const mesh of bound) {
        if (!mesh.visible || !mesh.parent) continue;
        phase.value = (now % 3600) / 3600;
        return true;
      }
    }
    phase.value = -1;
    return false;
  }
  return { bind, advance };
}

export function pdkPart(name: string) {
  const part = splitParts.find(p => name === prefix + p.key) ?? parts.find(p => name === prefix + p.key);
  if (!part) {
    const key = pipeKeys.find(key => name === prefix + key);
    if (!key || key === "pipeAtfFront"
      || key === coolantHose7.key || key === coolantHose8.key || key === coolantHose22.key
      || key === frontValve4.key || key === rearValve4.key) return;
    return { target: name, pos: "PDK · 管束分区", name: pipeNames[key], oem: "",
      alternate: "", successor: null, eur: undefined };
  }
  return { target: name, pos: "pos" in part ? part.pos : "PDK · 模型分件",
    name: part.name, oem: "oem" in part ? part.oem : "",
    alternate: "", successor: null, eur: undefined };
}

export function pdkPartVisible(name: string, fit: FrontFit) {
  if (!name.startsWith(prefix)) return true;
  if (fit.version === "spyder") return false;
  // Sport exhaust already supplies Exhaust981__distributor, including GTS.
  return name !== prefix + vacuum19.key ||
    !(fit.sportExhaust || (fit.version === "boxster-sport" && fit.inlet === "011"));
}

// The clamp and its hose share a datum in casting mm. The front port
// has a longer straight section between the socket and the band.
const hoseSeats = {
  front: {
    center: new THREE.Vector3(-223.488, -170.146, 273.487),
    axis: new THREE.Vector3(0.3687, 0.5507, 0.7512).normalize(),
    start: -10, outerLimit: 16,
  },
  rear: {
    center: new THREE.Vector3(-190.964, -159.149, 266.696),
    axis: new THREE.Vector3(-0.45, 0.43, 0.78).normalize(),
    start: -7, outerLimit: 14,
  },
};

// PET 360-000/8: reshape only the compacted hose neck, not the shared
// pipe mesh. Keep the socket below and the hose bend above in place.
function fitCoolantHose(geometry: THREE.BufferGeometry, port: keyof typeof hoseSeats) {
  const { center, axis, start, outerLimit } = hoseSeats[port];
  const points = geometry.getAttribute("position"), normals = geometry.getAttribute("normal");
  const radial = new THREE.Vector3(), point = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < points.count; i++) {
    const x = -680 * points.getX(i);
    if (Math.abs(x - center.x) > 22) continue;
    radial.set(x, 680 * points.getZ(i), 680 * points.getY(i)).sub(center);
    const z = radial.dot(axis);
    if (z <= start || z >= 14) continue;
    const r = radial.addScaledVector(axis, -z).length();
    if (r <= 8 || r >= outerLimit) continue;
    radial.divideScalar(r);

    // Smoothstep to 0.04 mm inside the 25 mm band, without shifting along its axis.
    const span = z < 0 ? 3 : 6.5;
    const u = Math.min(1, (z < 0 ? z - start : 14 - z) / span);
    const w = u * u * (3 - 2 * u), dr = 12.5 - 0.04 - r;
    const radius = r + w * dr;
    point.copy(center).addScaledVector(axis, z).addScaledVector(radial, radius);
    points.setXYZ(i, -point.x / 680, point.z / 680, point.y / 680);

    // Inverse-transpose of the radial blend, preserving the original shading
    // outside the neck without recomputing normals on the whole hose.
    const slope = (z < 0 ? 1 : -1) * 6 * u * (1 - u) / span;
    n.set(-normals.getX(i), normals.getZ(i), normals.getY(i));
    const nr = n.dot(radial), nz = n.dot(axis);
    n.addScaledVector(radial, -nr).addScaledVector(axis, -nz)
      .multiplyScalar((1 - w) * r / radius).addScaledVector(radial, nr)
      .addScaledVector(axis, (1 - w) * nz - nr * dr * slope).normalize();
    normals.setXYZ(i, -n.x, n.z, n.y);
  }
}

// V448, casting mm: route the front coolant elbow under the housing lip.
// Blend from the end of the clamp fit back to the seam with the second hose.
function fitFrontHoseElbow(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  if (pos.count !== 18740 || geometry.index?.count !== 36116 * 3) return;
  const { center, axis } = hoseSeats.front;
  const offset = new THREE.Vector3(-3.8, 1.9, -3.8);
  const seam = new THREE.Vector3(0.8, 1, -0.5);
  const origin = center.dot(axis);
  const seamOrigin = new THREE.Vector3(-207, -150, 287).dot(seam);
  const point = new THREE.Vector3(), gradient = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    point.set(-680 * pos.getX(i), 680 * pos.getZ(i), 680 * pos.getY(i));
    const run = point.dot(axis) - origin;
    const end = seamOrigin - point.dot(seam);
    const sleeve = -132 - point.y;
    if (run <= 14 || end <= 0 || sleeve <= 0) continue;
    const u = Math.min(1, (run - 14) / 13), v = Math.min(1, end / 14), w = Math.min(1, sleeve / 22);
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
    point.addScaledVector(offset, a * b * c);
    pos.setXYZ(i, -point.x / 680, point.z / 680, point.y / 680);

    // Inverse transpose of I + offset ⊗ gradient(a*b*c).
    gradient.copy(axis).multiplyScalar(6 * u * (1 - u) * b * c / 13)
      .addScaledVector(seam, -6 * v * (1 - v) * a * c / 14);
    gradient.y -= 6 * w * (1 - w) * a * b / 22;
    n.set(-normal.getX(i), normal.getZ(i), normal.getY(i));
    n.addScaledVector(gradient, -n.dot(offset) / (1 + gradient.dot(offset))).normalize();
    normal.setXYZ(i, -n.x, n.z, n.y);
  }
}

// V448, casting mm: tuck the outer tab under the cooler lip. The hose
// seam ends at x = -171.23; the transverse plate contacts end below z = 243.
function fitRearElbowTab(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  if (pos.count !== 14407 || geometry.index?.count !== 28137 * 3) return;
  const offset = new THREE.Vector3(1, -1, -6.5);
  const p = new THREE.Vector3(), gradient = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.set(-680 * pos.getX(i), 680 * pos.getZ(i), 680 * pos.getY(i));
    if (p.x <= -171.2 || p.y <= -179 || p.z <= 243) continue;
    const u = Math.min(1, (p.x + 171.2) / 9.5);
    const v = Math.min(1, (p.y + 179) / 10);
    const w = Math.min(1, (p.z - 243) / 13);
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
    p.addScaledVector(offset, a * b * c);
    pos.setXYZ(i, -p.x / 680, p.z / 680, p.y / 680);

    // Carry the original normals through the same smooth displacement.
    gradient.set(6 * u * (1 - u) * b * c / 9.5, 6 * v * (1 - v) * a * c / 10, 6 * w * (1 - w) * a * b / 13);
    n.set(-normal.getX(i), normal.getZ(i), normal.getY(i));
    n.addScaledVector(gradient, -n.dot(offset) / (1 + gradient.dot(offset))).normalize();
    normal.setXYZ(i, -n.x, n.z, n.y);
  }
}

// PET 360-000, WM 386319 / 386019. Fitted V448 casting mm, not machining dimensions.
// Sheet coordinates are (Y,Z) for the end cover and (X,Y) for the ATF unit.
function coolerSheet(shape: THREE.Shape, lo: number, hi: number, bevel = 0) {
  return new THREE.ExtrudeGeometry(shape, {
    depth: hi - lo - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 2, curveSegments: 6,
  }).translate(0, 0, lo + bevel);
}

function coolerBlank(l: number, b: number, r: number, t: number, fillet: number) {
  const s = new THREE.Shape(), a = fillet;
  s.moveTo(l + a, b).lineTo(r - a, b).quadraticCurveTo(r, b, r, b + a);
  s.lineTo(r, t - a).quadraticCurveTo(r, t, r - a, t);
  s.lineTo(l + a, t).quadraticCurveTo(l, t, l, t - a);
  s.lineTo(l, b + a).quadraticCurveTo(l, b, l + a, b);
  return s;
}

function coolerHole(u: number, v: number, radius: number) {
  return new THREE.Path().absarc(u, v, radius, 0, Math.PI * 2, true);
}

// Repeat only the rolled perimeter, not the two hidden caps of every sheet.
function coolerStack(shape: THREE.Shape, lo: number, hi: number, count: number) {
  const step = (hi - lo) / count;
  const sheet = coolerSheet(shape, 0, step, 0.9);
  const [caps, rim] = sheet.groups;
  const layers: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const layer = new THREE.BufferGeometry();
    for (const key of ["position", "normal", "uv"]) {
      const attr = sheet.getAttribute(key), size = attr.itemSize;
      const data = attr.array.slice(rim.start * size, (rim.start + rim.count) * size);
      layer.setAttribute(key, new THREE.BufferAttribute(data, size));
    }
    layers.push(layer.translate(0, 0, lo + i * step));
  }
  const ends = new THREE.BufferGeometry();
  for (const key of ["position", "normal", "uv"]) {
    const attr = sheet.getAttribute(key);
    ends.setAttribute(key, new THREE.BufferAttribute(attr.array.slice(0, caps.count * attr.itemSize), attr.itemSize));
  }
  const p = ends.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) > step / 2 ? hi : lo);
  return mergeGeometries([...layers, ends]);
}

function coolerMesh(layers: THREE.BufferGeometry[], endCover: boolean) {
  const result = mergeVertices(mergeGeometries(layers), 1e-5);
  if (endCover) result.rotateY(-Math.PI / 2);
  else result.rotateZ(Math.PI).rotateX(-Math.PI / 2);
  return result.scale(1 / 680, 1 / 680, 1 / 680);
}

// WM 386319 and orthographic PDK rear view (WM leak locations 16/17).
// Plate coordinates are casting Y,Z in mm. #1 and #2 use the same five
// centres: a wide upper pair, right-hand ear and staggered lower pair.
const gearMounts = [
  [79.1, 265.3], [161.7, 265.3], [162.7, 219.7],
  [91.8, 125.4], [143.7, 130.1],
];
const gearPorts = [[109, 158], [134, 158], [109, 247], [134, 247]];
function gearFlange(bevel = 0) {
  const s = new THREE.Shape();
  s.moveTo(92, 117.5).lineTo(144.5, 122.2).quadraticCurveTo(152, 123, 152, 130);
  s.lineTo(156, 204).bezierCurveTo(156, 212, 171, 210, 171, 219.7);
  s.bezierCurveTo(171, 229, 155, 227, 155, 236).lineTo(155, 248);
  s.bezierCurveTo(155, 256, 170, 255, 170, 265.3);
  s.quadraticCurveTo(170, 274, 161.7, 274).lineTo(79.1, 274);
  s.quadraticCurveTo(70.5, 274, 70.5, 265.3);
  s.bezierCurveTo(70.5, 255, 85, 256, 85, 246).lineTo(85, 216);
  s.bezierCurveTo(85, 205, 96, 204, 96, 195).lineTo(96, 175);
  s.bezierCurveTo(96, 163, 84, 164, 84, 149).lineTo(84, 125.4);
  s.quadraticCurveTo(84, 117.5, 92, 117.5);
  // Extruding a bevel offsets the 12-sided hole inward along each edge.
  // Compensate at the vertices so the straight bore matches the gasket.
  const radius = 3.5 + bevel / Math.cos(Math.PI / 12);
  for (const [y, z] of gearMounts) s.holes.push(coolerHole(y, z, radius));
  return s;
}

// #1: the cover extends up between the top ears. Its four pressed lands
// are not mounting holes and have a different pitch from the fluid ports.
function gearOilCooler() {
  const bevel = 0.26;
  const plate = gearFlange(bevel);
  for (const [y, z] of gearPorts) plate.holes.push(coolerHole(y, z, 5.4));
  const stack = coolerStack(coolerBlank(87.6, 139.8, 150, 269.2, 10), 233.4, 264.75, 11);
  // Pull in only the first few inner folds beside the round casting boss.
  const pos = stack.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const inset = Math.max(0, 5.8 - 0.55 * (pos.getZ(i) - 233.4));
    pos.setX(i, pos.getX(i) + inset * (1 - THREE.MathUtils.smoothstep(pos.getX(i), 97, 128)));
  }
  stack.computeVertexNormals();
  const lid = coolerBlank(87.2, 139.4, 150.6, 269.7, 10);
  for (const y of [104.4, 136.1]) {
    for (const z of [150.7, 258.3]) {
      const width = y < 120 ? 7 : 6.2;
      lid.holes.push(coolerBlank(y - width, z - 3.7, y + width, z + 3.7, 3.5));
    }
  }
  return coolerMesh([
    coolerSheet(plate, 226.25, 233.4, bevel), stack, coolerSheet(lid, 264.75, 267.1, 0.65),
  ], true);
}

// #2: the thin, separate gasket shares #1's five axes. Viewed from the
// outside, the small rectangular passage is above the short return.
function gearOilCoolerSeal() {
  const seal = gearFlange();
  const feed = new THREE.Path();
  feed.moveTo(101, 247).bezierCurveTo(101, 260, 118, 260, 118, 247);
  feed.lineTo(118, 229).bezierCurveTo(118, 215, 108, 215, 108, 205);
  feed.bezierCurveTo(108, 196, 118, 192, 118, 180).lineTo(118, 158);
  feed.bezierCurveTo(118, 146, 100, 146, 100, 158);
  feed.bezierCurveTo(100, 167, 109, 172, 109, 180);
  feed.bezierCurveTo(109, 189, 101, 194, 101, 205);
  feed.bezierCurveTo(101, 217, 109, 220, 109, 229);
  feed.bezierCurveTo(109, 236, 101, 238, 101, 247);
  const bypass = new THREE.Path();
  bypass.moveTo(121, 178).quadraticCurveTo(123, 174, 125, 178);
  bypass.bezierCurveTo(125, 193, 116, 197, 116, 205);
  bypass.bezierCurveTo(116, 213, 125, 216, 125, 230).lineTo(125, 239);
  bypass.quadraticCurveTo(123, 243, 121, 239).lineTo(121, 230);
  bypass.bezierCurveTo(121, 216, 112, 213, 112, 205);
  bypass.bezierCurveTo(112, 197, 121, 193, 121, 178);
  const drain = new THREE.Path();
  drain.moveTo(126, 158).bezierCurveTo(126, 146, 143, 146, 143, 158);
  drain.bezierCurveTo(143, 166, 138, 167, 138, 175);
  drain.bezierCurveTo(138, 185, 144, 187, 144, 198).lineTo(144, 220);
  drain.quadraticCurveTo(144, 225, 139, 225).lineTo(136, 225);
  drain.quadraticCurveTo(131, 225, 131, 220).bezierCurveTo(131, 205, 124, 207, 124, 199);
  drain.bezierCurveTo(124, 191, 131, 187, 131, 175);
  drain.bezierCurveTo(131, 167, 126, 166, 126, 158);
  seal.holes.push(feed, bypass, drain, coolerBlank(127, 232, 144, 256, 4));
  const result = coolerMesh([coolerSheet(seal, 225.04, 226.24)], true);
  const colors = new Float32Array(result.getAttribute("position").count * 3).fill(0.055);
  return result.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

// #25: the existing two coolant elbows are separate pickable meshes. Their
// lower ends sit at different heights. Step the core up around both returns.
function atfDeck(front: boolean, lid: boolean) {
  const s = new THREE.Shape();
  const l = lid ? -281.8 : -278, r = lid ? -144.6 : -148;
  const b = lid ? -229 : -228, t = -161.6;
  s.moveTo(l + 12, b).lineTo(r - 12, b).quadraticCurveTo(r, b, r, b + 12);
  s.lineTo(r, t - 8).quadraticCurveTo(r, t, (r - 154) / 2, t);
  s.quadraticCurveTo(-154, t, -154, -170).lineTo(-154, -184);
  s.quadraticCurveTo(-154, -196, -166, -196).lineTo(-179, -196);
  s.bezierCurveTo(-190, -196, -194, -187, -194, -177);
  s.lineTo(-194, -172).quadraticCurveTo(-194, t, -203, t);
  if (front) {
    const shelf = lid ? -197.5 : -191;
    s.lineTo(-213, t).quadraticCurveTo(-222, t, -222, -171);
    s.lineTo(-222, -179).quadraticCurveTo(-222, shelf, -236, shelf);
    s.lineTo(-259, shelf).quadraticCurveTo(-273, shelf, -273, -178);
    s.lineTo(-273, -170).quadraticCurveTo(-273, t, -275, t);
    s.quadraticCurveTo(l, t, l, -171);
  } else {
    s.lineTo(l + 12, t).quadraticCurveTo(l, t, l, t - 12);
  }
  s.lineTo(l, b + 12).quadraticCurveTo(l, b, l + 12, b);
  return s;
}

// Casting mm: port centers, retainer clocking and common top face of #25.
const atfCoolerPorts = [[-259.55, -209.1, -0.467], [-166.4, -206.8, 0.53]] as const;
const atfPortFace = 264.24;

// PET 360-000/30, WM 386219. Nominal 12.5 mm ID x 2.5 mm section.
// The scan omits the grooves. Only 1.25 mm of display height fits under
// #29's shallow collar; keep both nominal diameters, not a compression spec.
function makeAtfCoolerSeal30(port: "front" | "rear") {
  const [x, y] = atfCoolerPorts[port === "front" ? 0 : 1];
  const section = 2.5 / 2;
  const ring = new THREE.TorusGeometry(12.5 / 2 + section, section, 12, 36);
  const halfHeight = port === "front" ? 1.25 / 2 : section;
  if (port === "front") ring.scale(1, 1, halfHeight / section);
  ring.rotateX(-Math.PI / 2).translate(-x, atfPortFace + halfHeight + .03, y);
  return finishPdkSeal(ring);
}

// #28 lower and #29 upper ends at #31, casting mm. Each nipple is capped without
// a groove. Model only the exposed arc of the 12.5 x 2.5 ring, outside
// the 7.9 mm collar radius, not a larger replacement seal or a case bore.
const atfCaseFace = -125.05;
const atfReturnMouth = { x: -49.7, z: 109.25 } as const;
const atfSupplyMouth = { x: -65, z: 150 } as const;
function makeAtfCaseSeal30({ x, z }: { x: number; z: number }) {
  const section = 2.5 / 2, center = 12.5 / 2 + section;
  const cutoff = 7.98, arc = Math.acos((cutoff - center) / section);
  const profile = Array.from({ length: 9 }, (_, i) => {
    const a = arc * (i / 4 - 1);
    return new THREE.Vector2(center + section * Math.cos(a), section * Math.sin(a));
  });
  profile.push(new THREE.Vector2(cutoff, .79), new THREE.Vector2(cutoff, -.79), profile[0]);
  const ring = new THREE.LatheGeometry(profile, 40);
  ring.rotateX(Math.PI / 2).translate(-x, z, atfCaseFace - 1.19);
  ring.deleteAttribute("normal");
  return finishPdkSeal(ring);
}

function finishPdkSeal(ring: THREE.BufferGeometry) {
  ring.deleteAttribute("uv");
  const seal = mergeVertices(ring, 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
  if (!seal.hasAttribute("normal")) seal.computeVertexNormals();
  const colors = new Float32Array(seal.getAttribute("position").count * 3).fill(.055);
  seal.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return seal;
}

function atfCooler() {
  const foot = coolerBlank(-282, -229, -144.5, -161, 12);
  const shoulder = coolerStack(atfDeck(true, false), 216.08, 234.6, 6);
  shoulder.translate(213, 195, 0).scale(1.004, 1.009, 1).translate(-213, -195, 0);
  const layers = [
    coolerSheet(foot, 186.04, 190.4, 0.55),
    coolerStack(coolerBlank(-278.2, -228, -147.8, -161.5, 11), 190.4, 207.02, 5),
    coolerStack(atfDeck(false, false), 207.02, 216.08, 3),
    shoulder,
  ];
  const lid = atfDeck(true, true);
  // Oil port origins match #29 and #28. Clock their threaded seats to #27.
  for (const [x, y, angle] of atfCoolerPorts) {
    lid.holes.push(coolerHole(x, y, 5.8));
    const neck = new THREE.Shape().absarc(0, 0, 11.5, 0, Math.PI * 2, false);
    neck.holes.push(coolerHole(0, 0, 5.65));
    const pad = new THREE.Shape();
    pad.absarc(0, 0, 12, Math.PI, 2 * Math.PI, false);
    pad.lineTo(5.4, 20).quadraticCurveTo(4.5, 24, 0, 24);
    pad.quadraticCurveTo(-4.5, 24, -5.4, 20).lineTo(-12, 0);
    const pitch = angle < 0 ? 18.5 : 17.6;
    pad.holes.push(coolerHole(0, 0, 5.8), coolerHole(0, pitch, 3.1));
    for (const piece of [coolerSheet(neck, 241.4, 252, 0.45), coolerSheet(pad, 252, atfPortFace, 0.5)]) {
      layers.push(piece.rotateZ(angle).translate(x, y, 0));
    }
  }
  layers.push(coolerSheet(lid, 234.6, 241.4, 0.55));
  return coolerMesh(layers, false);
}

// #25: retain unknown imports. Check both V448 edge loops before replacing the mesh.
function fitCoolerPlate(source: THREE.BufferGeometry) {
  const pos = source.getAttribute("position"), normal = source.getAttribute("normal"), index = source.index;
  if (pos?.count !== 78315 || normal?.count !== pos.count || index?.count !== 153187 * 3) return source;

  if (pos.array.length !== pos.count * 3 || normal.array.length !== normal.count * 3) return source;

  // The central span connects two 32-point profiles. Read by corner rather
  // than vertex number: the GLB exporter can renumber the positions.
  const start = 149603 * 3;
  const left: number[] = [], right: number[] = [];
  for (let j = 0; j < 32; j++) {
    left.push(index.getX(start + 6 * j));
    right.push(index.getX(start + 6 * j + 5));
  }
  for (let j = 0; j < 32; j++) {
    const i = start + 6 * j, next = (j + 1) % 32;
    if (index.getX(i + 1) !== left[next] || index.getX(i + 2) !== right[next] ||
        index.getX(i + 3) !== left[j] || index.getX(i + 4) !== right[next] ||
        Math.abs(680 * pos.getX(left[j]) - 270.7) > 0.01 || Math.abs(680 * pos.getX(right[j]) - 154) > 0.01) return source;
  }
  return atfCooler();
}

// PET 360-000/16, WM 386019: identical 25 × 12 spring bands on the two
// coolant hoses. Fit each to its own hose axis and clock the ears away
// from the adjacent hose. Dimensions and V448 positions are in mm.
function atfHoseClamp(port: "front" | "rear") {
  const V = THREE.Vector3;
  const rear = port === "rear";
  const { center, axis } = hoseSeats[port];
  const outward = (rear ? new V(0, -1, 0) : new V(-1, -0.44, 0)).projectOnPlane(axis).normalize();
  const tangent = new V().crossVectors(axis, outward);
  const radius = 13, length = 2 * Math.PI * radius + 7.2;
  const points: number[] = [], faces: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => faces.push(a, b, c, a, c, d);

  // Follow the band centreline, then turn each free end out by 90°.
  const section = (s: number) => {
    const arc = THREE.MathUtils.clamp(s, 0, length);
    const angle = (arc - length / 2) / radius + Math.PI;
    const end = s - arc, bend = Math.min(Math.abs(end) / 1.8, Math.PI / 2);
    const radial = outward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangent, Math.sin(angle));
    const along = new V().crossVectors(axis, radial);
    const flared = THREE.MathUtils.smoothstep(s, 11, 16);
    const width = 2.12 + 3.88 * flared - 0.65 * THREE.MathUtils.smoothstep(Math.abs(end), 8.2, 9);
    const slot = 1 + 1.7 * flared;
    const start = points.length / 3;
    for (const y of [-width, -slot, slot, width]) {
      for (const z of [-0.5, 0.5]) {
        const r = radius + 1.8 - (1.8 - z) * Math.cos(bend) + Math.max(0, Math.abs(end) - 1.8 * bend);
        const p = center.clone().addScaledVector(axis, y).addScaledVector(radial, r)
          .addScaledVector(along, Math.sign(end) * (1.8 - z) * Math.sin(bend));
        points.push(-p.x / 680, p.z / 680, p.y / 680);
      }
    }
    return start;
  };
  const cuts = [-9, -8.2, -2.83, 0, 11, 16, length - 14, length, length + 2.83, length + 6, length + 8.2, length + 9];
  let last = section(cuts[0]);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i];
    const steps = Math.ceil((b - a) / (b <= 0 || a >= length ? 0.25 : 0.6));
    const open = a >= length - 14 && b <= length + 6;
    for (let k = 1; k <= steps; k++) {
      const row = section(THREE.MathUtils.lerp(a, b, k / steps));
      for (let j = 0; j < 3; j++) {
        if (open && j === 1) continue;
        const l = last + j * 2, r = row + j * 2;
        quad(l + 1, r + 1, r + 3, l + 3);
        quad(l, l + 2, r + 2, r);
        if (j === 0 || (open && j === 2)) quad(l, r, r + 1, l + 1);
        if (j === 2 || (open && j === 0)) quad(l + 2, l + 3, r + 3, r + 2);
        if ((i === 1 && k === 1) || (j === 1 && a === length + 6 && k === 1)) quad(l, l + 1, l + 3, l + 2);
        if (k === steps && (i === cuts.length - 1 || (j === 1 && b === length - 14))) quad(r, r + 2, r + 3, r + 1);
      }
      last = row;
    }
  }
  const band = new THREE.BufferGeometry();
  band.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  band.setIndex(faces);
  return mergeVertices(toCreasedNormals(band, Math.PI / 5), 1e-6);
}

// PET 360-000/27, WM 386219. Both external ATF ports use the same stamping.
// The fork straddles the bent line; the recessed seat bears on the cooler.
function atfRetainer(port: "front" | "rear") {
  const pitch = 18.5;
  const fork = new THREE.Shape();
  fork.moveTo(-7.8, -2.5).lineTo(-7.8, 0).absarc(0, 0, 7.8, Math.PI, 0, true);
  fork.lineTo(7.8, -2.5).quadraticCurveTo(7.8, -3.6, 9, -3.6);
  fork.quadraticCurveTo(10.6, -3.6, 10.6, -1).lineTo(10.6, 1.5);
  fork.lineTo(6, pitch + 1).quadraticCurveTo(5.2, pitch + 6, 0, pitch + 6);
  fork.quadraticCurveTo(-5.2, pitch + 6, -6, pitch + 1).lineTo(-10.6, 1.5);
  fork.lineTo(-10.6, -1).quadraticCurveTo(-10.6, -3.6, -9, -3.6);
  fork.quadraticCurveTo(-7.8, -3.6, -7.8, -2.5);
  const seat = new THREE.Shape().absarc(0, pitch, 4.45, 0, Math.PI * 2, false);
  const stamp = (shape: THREE.Shape, depth: number, z: number) => {
    shape.holes.push(new THREE.Path().absarc(0, pitch, 3.55, 0, 2 * Math.PI, true));
    return new THREE.ExtrudeGeometry(shape, {
      depth: depth - 0.4, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 2, curveSegments: 16,
    }).translate(0, 0, z + 0.2);
  };
  const forkBase = 265.83;
  const plate = mergeVertices(mergeGeometries([stamp(fork, 2.6, forkBase), stamp(seat, 1.85, 264.28)]));
  // V448 port poses in mm. The rear collar sits higher; tilt about the fork
  // so the same plate clears the elbow and rests on the cooler mounting pad.
  if (port === "rear") {
    plate.translate(0, 0, -forkBase).rotateX(-0.2415).rotateZ(0.53).translate(-166.4, -206.8, 271.274);
  } else {
    plate.rotateZ(-0.467).translate(-259.55, -209.1, 0);
  }
  return plate.rotateZ(Math.PI).rotateX(-Math.PI / 2).scale(1 / 680, 1 / 680, 1 / 680);
}

// PET 360-000/31, WM 386019. One open-sided plate for the two lower
// ATF lines, not the two separate clamps at the heat exchanger.
function atfLineRetainer() {
  const profile = new THREE.Shape();
  profile.moveTo(-8.6, -2).lineTo(-8.6, 0).absarc(0, 0, 8.6, Math.PI, 0, true);
  profile.lineTo(8.6, -1).quadraticCurveTo(8.6, -2, 10, -2).lineTo(12.8, -2);
  profile.absarc(19, -2, 6.2, Math.PI, 0, true).lineTo(28, -2);
  profile.quadraticCurveTo(29.4, -2, 29.4, -1).lineTo(29.4, 0);
  profile.absarc(38, 0, 8.6, Math.PI, 0, true).lineTo(46.6, -2).lineTo(49, -2);
  profile.quadraticCurveTo(51, -2, 51, 1).lineTo(51, 5);
  profile.quadraticCurveTo(51, 10, 47, 14).lineTo(33, 32);
  profile.quadraticCurveTo(29, 35, 22, 34).lineTo(-3, 17);
  profile.quadraticCurveTo(-13, 13, -13, 4).lineTo(-13, 0);
  profile.quadraticCurveTo(-13, -2, -11, -2).closePath();
  profile.holes.push(new THREE.Path().absarc(26, 26.5, 4.85, 0, 2 * Math.PI, true));
  const blank = new THREE.ExtrudeGeometry(profile, {
    depth: 2.5, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 2, curveSegments: 16,
  }).translate(0, 0, -1.25);
  // V448 fitted model mm. The two line mouths are staggered. Keep the
  // ears on their inclined plane, then form the foot flat against the case.
  const outward = new THREE.Vector3(0, -1, 0);
  const flat = new THREE.Vector3(-17, 0, 29.5).normalize();
  const across = new THREE.Vector3().crossVectors(outward, flat);
  const face = new THREE.Matrix4().makeBasis(flat, across, outward).setPosition(-50, -126.65, 109);
  const along = new THREE.Vector3(-17, -15.45, 29.5).normalize();
  across.applyAxisAngle(along, -0.305);
  const ears = new THREE.Matrix4().makeBasis(along, across, new THREE.Vector3().crossVectors(along, across))
    .setPosition(-50, -134.07, 109);
  const plate = mergeVertices(new TessellateModifier(3, 14).modify(blank));
  const positions = plate.getAttribute("position");
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    const blend = THREE.MathUtils.smoothstep(p.y, 9.5, 21);
    q.copy(p).applyMatrix4(face);
    p.applyMatrix4(ears).lerp(q, blend);
    positions.setXYZ(i, p.x, p.y, p.z);
  }
  plate.computeVertexNormals();
  return plate.rotateZ(Math.PI).rotateX(-Math.PI / 2).scale(1 / 680, 1 / 680, 1 / 680);
}

// PET 320-000/7, fitted to the upper cap and seat in powercase-981.
// Radius and depth in model mm, not production seal dimensions.
function upperEndCapSeal() {
  return endCapSeal(211, [
    [26.47, 311], [26.47, 312.46], [26.42, 312.68], [26.24, 312.81],
    [25.83, 312.81], [25.56, 312.68], [25.32, 312.71], [24.46, 312.94],
    [24.35, 312.86], [25.22, 312.33], [25.22, 311.95], [25.38, 311.63],
    [25.38, 310.49], [25.22, 310.29], [25.22, 310.12], [25.39, 309.96],
    [26.26, 309.96], [26.47, 310.17], [26.47, 311],
  ]);
}

// PET 320-000/8: the lower seat is larger and the cap shoulder starts at 312.6 mm.
function lowerEndCapSeal() {
  return endCapSeal(130, [
    [27.46, 312.6], [27.46, 313.66], [27.4, 313.87], [27.18, 314],
    [26.68, 314], [26.45, 313.88], [26.23, 313.88], [25.35, 314.1],
    [24.86, 314.1], [24.82, 313.94], [25.74, 312.72], [25.74, 312.53],
    [25.91, 312.33], [25.91, 312.03], [25.74, 311.89], [25.74, 311.71],
    [25.92, 311.56], [27.25, 311.56], [27.46, 311.77], [27.46, 312.6],
  ]);
}

function endCapSeal(axisHeight: number, profile: [number, number][]) {
  // The existing casing uses -X for rearward depth and 680 mm per local unit.
  const points = profile.map(([r, d]) => new THREE.Vector2(r / 680, d / 680));
  const seal = new THREE.LatheGeometry(points, 96);
  seal.rotateZ(Math.PI / 2).translate(0, axisHeight / 680, 0);
  const colors = new Float32Array(seal.getAttribute("position").count * 3).fill(0.055);
  seal.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return seal;
}

function isLongFlange(geometry: THREE.BufferGeometry) {
  const box = geometry.boundingBox;
  return geometry.getAttribute("position")?.count === 21530 && geometry.index?.count === 43080 * 3 &&
    !!box && box.min.distanceTo(new THREE.Vector3(.182924, .1269, -.385147)) < 1e-5 &&
    box.max.distanceTo(new THREE.Vector3(.324723, .28663, -.141176)) < 1e-5;
}

// PET 320-005/22; WM 392255. The lip faces the flange cup at the outer
// end of #23. Only the 42 x 55 x 7 envelope is specified. Fit the face to
// V448's shoulder, where the shaft tapers to 41.5 mm at casting y = -210.
function longFlangeSeal22() {
  const profile = [
    [21, .32], [21.28, 0], [21.87, 0], [22.25, .42], [22.84, .42],
    [23.13, .14], [26.95, .14], [27.5, .69], [27.5, 6.58], [27.08, 7],
    [26.22, 7], [25.9, 6.64], [25.9, 2.05], [23.24, 2.05],
    [22.2, 5.6], [21.5, 5.6], [21.36, 4.8], [21, .32],
  ];
  const ring = new THREE.LatheGeometry(profile.map(([r, d]) => new THREE.Vector2(r, d)), 64);
  ring.rotateX(Math.PI / 2).translate(172.6, 140.6, -211.05);
  ring.deleteAttribute("normal");
  return finishPdkSeal(ring);
}

// Outer plane of the V448 side boss, in model mm. The eye and seal share an axis.
const parkingPivot = new THREE.Vector3(-164, 92, 186.51);

// PET 320-005/4, WM 373355: 10 x 18 x 5 shaft seal under the lever.
// The scan fills the recess. Keep the exposed annulus and trim its hidden
// depth against the two slopes of the boss instead of cutting the casting.
function parkingShaftSeal() {
  // Radius and inward depth. The front lip surrounds an open 10 mm bore.
  const section = [
    [5, .15], [5.15, 0], [5.45, 0], [5.8, .22], [6.3, .22], [6.55, .06],
    [8.72, .06], [9, .32], [9, 4.8], [8.8, 5], [6.55, 5], [5.2, 5], [5, 4.8],
  ];
  const steps = 48, width = section.length;
  const vertices: number[] = [], faces: number[] = [];
  for (let i = 0; i < steps; i++) {
    for (const [r, depth] of section) {
      // Split every circular row exactly at the ridge x = 2 mm, so no
      // triangle bridges the narrowest part of the gap under the eye.
      const edge = Math.acos(2 / r);
      const a = i < 20 ? -edge + 2 * edge * i / 20 : edge + (2 * Math.PI - 2 * edge) * (i - 20) / 28;
      const x = r * Math.cos(a), dx = x - 2;
      const inset = .003 + Math.min(.032, .017 * Math.abs(dx));
      const room = Math.min(5, .004 + Math.max(1.6 * dx, -.2 * dx));
      vertices.push(-x, r * Math.sin(a), -inset - room * depth / 5);
    }
    for (let j = 0; j < width; j++) {
      const a = i * width, b = ((i + 1) % steps) * width, k = (j + 1) % width;
      faces.push(a + j, b + j, a + k, b + j, b + k, a + k);
    }
  }
  const ring = new THREE.BufferGeometry().setIndex(faces);
  ring.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  ring.translate(parkingPivot.x, parkingPivot.y, parkingPivot.z);
  return finishPdkSeal(ring);
}

// PET 320-005/2, WM 371319 and 373355. External parking-lock lever only.
// Model mm: fit the eye to the existing side boss; keep the web outside the casing.
function parkingLever() {
  const reach = Math.hypot(11, 52);
  const outline = new THREE.Shape();
  outline.absarc(0, 0, 10.6, Math.PI, 2 * Math.PI, false);
  outline.bezierCurveTo(10.6, 9, 8.4, 11, 8.4, 22);
  outline.lineTo(8.4, reach);
  outline.absarc(0, reach, 8.4, 0, Math.PI, false);
  outline.lineTo(-8.4, 22);
  outline.bezierCurveTo(-8.4, 11, -10.6, 9, -10.6, 0);
  const eye = new THREE.Path();
  eye.absarc(0, 0, 5, 0, Math.PI * 2, true);
  outline.holes.push(eye);
  const arm = new THREE.ExtrudeGeometry(outline, {
    depth: 3.4, bevelSize: 0.45, bevelThickness: 0.45, bevelSegments: 3, curveSegments: 20,
  });
  arm.translate(0, 0, 0.45);

  // The ball end belongs to the lever. Leave the shaft bore open; no fasteners.
  const section = [
    [0, 0], [6.6, 0], [6.6, 1.1], [6.1, 1.6], [4.1, 1.6], [3.4, 2.3], [3.4, 5],
  ];
  for (let i = 0; i <= 20; i++) {
    const a = THREE.MathUtils.lerp(-0.88, Math.PI / 2, i / 20);
    section.push([5.5 * Math.cos(a), 9.3 + 5.5 * Math.sin(a)]);
  }
  const end = new THREE.LatheGeometry(section.map(([r, h]) => new THREE.Vector2(r, h)), 40);
  // Skip the collapsed triangles at the two poles of the revolved profile.
  const index = end.getIndex()!;
  const stride = 6 * (section.length - 1);
  end.setIndex(Array.from(index.array).filter((_, i) => i % stride >= 3 && i % stride < stride - 3));
  end.rotateX(Math.PI / 2).translate(0, reach, 4.3);
  const lever = mergeVertices(mergeGeometries([arm, end.toNonIndexed()]));
  lever.rotateZ(Math.atan2(-11, 52)).translate(parkingPivot.x, parkingPivot.y, parkingPivot.z).scale(1 / 680, 1 / 680, 1 / 680);
  return lever;
}

// V448: collect open wall edges in both runs, excluding the two cooler
// seats (264–269 mm). Opposite directed edges cancel on the intact skin.
function atfWallRims(points: number[], faces: number[], wholePart = false) {
  const edges = new Set<number>();
  const n = points.length / 3;
  const wall = (i: number) => {
    const z = 680 * points[3 * i + 1];
    return z > 275 || (z > 175 && z < 222 && 680 * points[3 * i + 2] < -176);
  };
  for (let i = 0; i < faces.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = faces[i + j], b = faces[i + (j + 1) % 3];
      if ((wholePart || (wall(a) && wall(b))) && !edges.delete(b * n + a)) edges.add(a * n + b);
    }
  }
  const next = new Map<number, number>();
  for (const edge of edges) next.set(Math.floor(edge / n), edge % n);
  const loops = new Map<number, number[]>();
  for (const start of next.keys()) {
    const ring: number[] = [];
    let i: number | undefined = start;
    do {
      ring.push(i);
      const j: number | undefined = next.get(i);
      next.delete(i);
      i = j;
    } while (i !== undefined && i !== start);
    if (i === start) loops.set(ring.length, ring);
  }
  return loops;
}

function frontShoulderFrame() {
  const V = THREE.Vector3;
  const axis = new V(0.50797917, -0.1143707, 0.85374265).normalize();
  const x = new V(-axis.z, 0, axis.x).normalize(), y = new V().crossVectors(axis, x);
  const origin = new V(-242.313275, -176.603863, 241.915633).addScaledVector(x, 2);
  return { origin, axis, x, y };
}

// V448: the front elbow loses a sector of wall up to the hose shoulder.
// Unroll that sector in casting mm; the two ports and tab must stay open.
function repairFrontElbowWall(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  const index = geometry.index;
  if (pos.count !== 10008 || index?.count !== 19224 * 3) return;
  const points = Array.from(pos.array), faces = Array.from(index.array);
  const rim = atfWallRims(points, faces, true).get(521);
  if (!rim) return;
  const start = rim.indexOf(9697);
  if (start < 0 || rim[(start + 375) % rim.length] !== 9917) return;
  const edge = rim.slice(start).concat(rim.slice(0, start)).slice(0, 376);
  const V = THREE.Vector3;
  const { origin, axis, x, y } = frontShoulderFrame();
  const point = (i: number) => new V(-points[3 * i], points[3 * i + 2], points[3 * i + 1]).multiplyScalar(680);
  const add = (p: THREE.Vector3) => points.push(-p.x / 680, p.z / 680, p.y / 680) / 3 - 1;
  // Keep the first 48 edges of the overhanging lip. Continue the shoulder
  // from the other side back to its tip, without spanning the bore.
  for (let i = 1; i < 57; i++) {
    const t = i / 57;
    edge.push(add(point(edge[375]).lerp(point(edge[48]), t)
      .addScaledVector(x, -4.85 * t * (1 - t)).addScaledVector(axis, -t * (1 - t))));
  }
  edge.push(...edge.slice(48, 89));
  const uv = (i: number) => {
    const p = point(i).sub(origin);
    return new THREE.Vector2(12 * Math.atan2(p.dot(y), -p.dot(x)), p.dot(axis));
  };
  // Quadratic radius fitted to the torn perimeter in (arc length, station).
  const grid: number[][] = [];
  for (let i = 0; i <= 32; i++) {
    const row: number[] = [];
    for (let j = 0; j <= 48; j++) {
      const u = -10.5 + 17.25 * j / 48, z = -3.25 - 12.25 * i / 32;
      const r = 13.229 + 0.00321 * u + 0.2477 * z + 0.01343 * u * u - 0.00652 * u * z - 0.000492 * z * z;
      row.push(add(origin.clone().addScaledVector(axis, z)
        .addScaledVector(x, -r * Math.cos(u / 12)).addScaledVector(y, r * Math.sin(u / 12))));
      if (i && j) faces.push(grid[i - 1][j - 1], grid[i - 1][j], row[j], grid[i - 1][j - 1], row[j], row[j - 1]);
    }
    grid.push(row);
  }
  // Stitch short spans to the exact irregular rim, including the two
  // recesses under the band. No coincident duplicate boundary vertices.
  const stitch = (side: number[], stops: number[]) => {
    for (let i = 1; i < stops.length; i++) {
      const ids = edge.slice(stops[i - 1], stops[i] + 1).concat(side.slice(8 * (i - 1), 8 * i + 1).reverse());
      // Minimum-length diagonals avoid long slivers across the curved wall.
      const p = ids.map(uv), n = ids.length;
      const cost = new Float64Array(n * n), split = new Uint16Array(n * n);
      for (let span = 2; span < n; span++) {
        for (let a = 0, b = span; b < n; a++, b++) {
          const cell = a * n + b;
          cost[cell] = Infinity;
          for (let k = a + 1; k < b; k++) {
            const area = THREE.ShapeUtils.area([p[a], p[k], p[b]]);
            if (area <= 1e-6) continue;
            const span2 = p[a].distanceToSquared(p[b]) + p[a].distanceToSquared(p[k]) + p[k].distanceToSquared(p[b]);
            const d = cost[a * n + k] + cost[k * n + b] + span2 * (1 + 0.08 / area);
            if (d < cost[cell]) {
              cost[cell] = d;
              split[cell] = k;
            }
          }
        }
      }
      const emit = (a: number, b: number) => {
        const k = split[a * n + b];
        if (!k) return;
        faces.push(ids[b], ids[k], ids[a]);
        emit(a, k);
        emit(k, b);
      };
      emit(0, n - 1);
    }
  };
  stitch(grid.map(row => row[0]), [88, 100, 120, 140, 176]);
  stitch(grid[32], [176, 216, 224, 232, 240, 248, 280]);
  stitch(grid.map(row => row[48]).reverse(), [280, 306, 324, 341, 368]);
  stitch([...grid[0]].reverse(), [368, 407, 425, 442, 448, 453, 472]);
  if (faces.length !== index.count + 3616 * 3) return;
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  geometry.deleteAttribute("normal");
  geometry.computeVertexNormals();
  geometry.getAttribute("normal").array.set(normal.array);
}

// Relax just the interior vertices. Longitudinal strips have two fixed
// side rails; concentric rings wrap around, with the centre and rim fixed.
function fairAtfWall(points: number[], grid: number[][], closed: boolean) {
  const across = closed ? 0.3 : 0.08, along = closed ? 0.1 : 0.32;
  const margin = closed ? 0 : 1;
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 1; i < grid.length - 1; i++) {
      const row = grid[i], n = row.length;
      for (let j = margin; j < n - margin; j++) {
        const left = 3 * row[(j + n - 1) % n], right = 3 * row[(j + 1) % n];
        for (let k = 0; k < 3; k++) {
          const p = 3 * row[j] + k;
          points[p] = 0.2 * points[p]
            + along * (points[3 * grid[i - 1][j] + k] + points[3 * grid[i + 1][j] + k])
            + across * (points[left + k] + points[right + k]);
        }
      }
    }
  }
}

function stitchWallRings(faces: number[], rings: number[][]) {
  const steps = rings.length - 1, count = rings[0].length;
  for (let r = 1; r <= steps; r++) {
    const outer = rings[r - 1], inner = rings[r];
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      faces.push(outer[j], outer[i], inner[i]);
      if (r !== steps) faces.push(outer[j], inner[i], inner[j]);
    }
  }
}

// V448: the missing wall continues above the front elbow. Copy just the
// exposed shoulder arc into the hose, keeping both meshes independently selectable.
function repairFrontHoseWall(hose: THREE.BufferGeometry, elbow: THREE.BufferGeometry) {
  const pos = hose.getAttribute("position"), normal = hose.getAttribute("normal");
  const seat = elbow.getAttribute("position"), seatNormal = elbow.getAttribute("normal");
  if (pos.count !== 18740 || hose.index?.count !== 36116 * 3
    || seat.count !== 11681 || elbow.index?.count !== 22840 * 3) return;
  const points = Array.from(pos.array), faces = Array.from(hose.index.array);
  const rim = atfWallRims(points, faces, true).get(281);
  const lip = atfWallRims(Array.from(seat.array), Array.from(elbow.index.array), true).get(251);
  if (!rim || !lip) return;
  const start = rim.indexOf(18691), end = lip.indexOf(9697);
  if (start < 0 || end < 0) return;
  const edge = rim.slice(start).concat(rim.slice(0, start)).slice(0, 136);
  const arc = lip.slice(end).concat(lip.slice(0, end)).slice(0, 106);
  // The remaining 146 edges already meet. Do not bridge a different export.
  const coincident = (i: number, j: number) =>
    pos.getX(i) === seat.getX(j) && pos.getY(i) === seat.getY(j) && pos.getZ(i) === seat.getZ(j);
  if (!coincident(edge[135], arc[0]) || !coincident(edge[0], arc[105])) return;
  const seam = arc.slice(1, -1);
  for (const i of seam) edge.push(points.push(seat.getX(i), seat.getY(i), seat.getZ(i)) / 3 - 1);

  // Fit radius in the elbow's unwrapped frame (mm), not a flat cap.
  // Fade each measured rim residual to zero towards the interior.
  const { origin, axis, x, y } = frontShoulderFrame();
  const radius = (u: number, z: number) => 13.07686 + 0.01254 * u + 0.17428 * z
    - 0.01125 * u * z + 0.01511 * u * u + 0.00601 * z * z;
  const rays = edge.map(i => {
    const p = new THREE.Vector3(-points[3 * i], points[3 * i + 2], points[3 * i + 1]).multiplyScalar(680).sub(origin);
    const a = p.dot(x), b = p.dot(y), u = 12 * Math.atan2(b, -a), z = p.dot(axis);
    return { u, z, residual: Math.hypot(a, b) - radius(u, z) };
  });
  const add = (u: number, z: number, residual: number) => {
    const r = radius(u, z) + residual;
    const p = origin.clone().addScaledVector(axis, z)
      .addScaledVector(x, -r * Math.cos(u / 12)).addScaledVector(y, r * Math.sin(u / 12));
    return points.push(-p.x / 680, p.z / 680, p.y / 680) / 3 - 1;
  };
  const rings = [edge];
  for (let k = 13; k > 0; k--) {
    const t = k / 14;
    rings.push(rays.map(({ u, z, residual }) => add(-2 + (u + 2) * t, 5 + (z - 5) * t, residual * t * t)));
  }
  rings.push(Array<number>(edge.length).fill(add(-2, 5, 0)));
  fairAtfWall(points, rings, true);
  stitchWallRings(faces, rings);
  hose.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  hose.setIndex(faces);
  hose.deleteAttribute("normal");
  hose.computeVertexNormals();
  const result = hose.getAttribute("normal");
  result.array.set(normal.array);
  seam.forEach((j, i) => result.setXYZ(pos.count + i, seatNormal.getX(j), seatNormal.getY(j), seatNormal.getZ(j)));

  // The torn scan ends have steep normals. Blend across the new skin
  // only; the original hose and the shared lip keep their exact shading.
  const normals = Array.from(result.array);
  fairAtfWall(normals, rings, true);
  fairAtfWall(normals, rings, true);
  const n = new THREE.Vector3();
  for (let i = pos.count + seam.length; i < result.count; i++) {
    n.fromArray(normals, 3 * i).normalize();
    result.setXYZ(i, n.x, n.y, n.z);
  }
}

// Only the short line. Each centre and its normal were fitted to one tear
// in casting mm. Interpolate in the tangent plane and vary the
// depth quadratically, meeting every original rim vertex exactly.
function closeShortAtfLine(points: number[], faces: number[], rims: Map<number, number[]>) {
  const V = THREE.Vector3;
  const add = (p: THREE.Vector3) => points.push(-p.x / 680, p.z / 680, p.y / 680) / 3 - 1;
  const fill = (count: number, center: THREE.Vector3, axis: THREE.Vector3, steps: number) => {
    const edge = rims.get(count);
    if (!edge) return;
    axis.normalize();
    const rays = edge.map(i => {
      const p = 3 * i;
      return new V(-points[p], points[p + 2], points[p + 1]).multiplyScalar(680).sub(center);
    });
    if (rays.some(delta => delta.length() > 12)) return;
    const rings = [edge];
    for (let k = steps - 1; k > 0; k--) {
      const t = k / steps;
      const inner = rays.map(delta => add(center.clone()
        .addScaledVector(delta, t).addScaledVector(axis, t * (t - 1) * delta.dot(axis))));
      rings.push(inner);
    }
    const tip = add(center);
    rings.push(Array<number>(count).fill(tip));
    // Even out radial ridges at the sharp turn under the cooler.
    // Only adjust the inside of the large upper patch, never its rim.
    if (count === 136) fairAtfWall(points, rings, true);
    stitchWallRings(faces, rings);
  };
  fill(136, new V(-153.358, -198.964, 281.265), new V(0.205, 0.457, -0.866), 16);
  fill(5, new V(-120.561, -179.441, 217.38), new V(0.779, 0.623, 0.075), 1);
  fill(17, new V(-121.411, -178.5, 217.061), new V(0.668, 0.74, 0.077), 3);
  fill(100, new V(-93.14, -184.508, 180.757), new V(-0.387, 0.057, -0.92), 12);
}

// V448 long ATF line: recover the missing wall along the upper bend.
// Work in casting mm; reuse the torn rim itself on both sides of the patch.
function closeAtfUpperBend(points: number[], faces: number[], rim: number[] | undefined) {
  if (!rim) return;
  const point = (i: number) => new THREE.Vector3(-points[3 * i], points[3 * i + 2], points[3 * i + 1]).multiplyScalar(680);
  const anchor = new THREE.Vector3(-181.44, -195.94, 291.09);
  const start = rim.findIndex(i => point(i).distanceTo(anchor) < 0.04);
  if (start < 0) return;
  const edge = rim.slice(start).concat(rim.slice(0, start));

  // Signed distance from each chord to its arc centre, fitted at eight-edge
  // stations. The bend wraps past a semicircle near the crown.
  const offsets = [6.55, 6.3, 5.9, 5.1, 4.05, 3.4, 2.8, 2.2, 1.6, 1.05, 0.4, 0.1, -0.15,
    -0.65, -1.05, -1.65, -2, -1.28, 0.1, 1.65, 3.15, 4.5, 5.65, 6.3, 6.55];
  // Use 32 rim edges across each end, rather than pinching all the
  // longitudinal strips into a single vertex at the tips.
  const steps = 32;
  const grid = [Array.from({ length: steps + 1 }, (_, j) => edge[(16 - j + 382) % 382])];
  for (let i = 17; i < 175; i++) {
    const row = [edge[i]];
    const a = point(edge[i]), b = point(edge[382 - i]);
    const chord = b.clone().sub(a), half = chord.length() / 2;
    const axis = new THREE.Vector3(0.85, 0.5, 0.15 - 0.95 * THREE.MathUtils.clamp((i - 120) / 60, 0, 1));
    const out = new THREE.Vector3().crossVectors(chord, axis).normalize();
    const k = Math.floor(i / 8);
    const d = THREE.MathUtils.lerp(offsets[k], offsets[k + 1], i / 8 - k);
    const angle = Math.atan2(half, d), radius = Math.hypot(half, d);
    const mid = a.lerp(b, 0.5);
    chord.normalize();
    for (let j = 1; j < steps; j++) {
      const t = (2 * j / steps - 1) * angle;
      const p = mid.clone().addScaledVector(chord, radius * Math.sin(t)).addScaledVector(out, radius * Math.cos(t) - d);
      row.push(points.length / 3);
      points.push(-p.x / 680, p.z / 680, p.y / 680);
    }
    row.push(edge[382 - i]);
    grid.push(row);
  }
  grid.push(edge.slice(175, 208));
  fairAtfWall(points, grid, false);
  for (let i = 1; i < grid.length; i++) {
    const row = grid[i], last = grid[i - 1];
    for (let j = 0; j < steps; j++) {
      if ((i === 1 && j === 0) || (i === grid.length - 1 && j === steps - 1)) {
        faces.push(row[j], last[j], row[j + 1], row[j + 1], last[j], last[j + 1]);
      } else {
        faces.push(row[j], last[j], last[j + 1], row[j], last[j + 1], row[j + 1]);
      }
    }
  }
}

// V448: both ATF tubes have open cuts above the two forks of PET
// 360-000/31. Follow existing upper runs and leave cooler seats open.
// Fitting coordinates below are casting millimetres.
function repairAtfElbows(source: THREE.BufferGeometry) {
  const pos = source.getAttribute("position"), normal = source.getAttribute("normal"), index = source.index;
  if (!index || pos?.count !== 54514 || index.count !== 321156 || !normal) return source;

  // Separate the two parallel runs on the straight section. The cut
  // follows existing triangle edges so the new skin shares the old rim.
  const cut = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const height = 680 * pos.getY(i), side = 680 * pos.getZ(i);
    if (height > 130 && height < 164 && side > -170 - 0.16 * (height - 130)) cut[i] = 1;
    else if (height < 148.4) cut[i] = 2;
  }
  const faces: number[] = [];
  const rims = [new Map<number, number>(), new Map<number, number>()];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const branch = cut[a] || cut[b] || cut[c];
    if (!branch) {
      faces.push(a, b, c);
      continue;
    }
    const rim = rims[branch - 1];
    if (!cut[a] && !cut[b]) rim.set(a, b);
    else if (!cut[b] && !cut[c]) rim.set(b, c);
    else if (!cut[c] && !cut[a]) rim.set(c, a);
  }
  if (rims[0].size !== 99 || rims[1].size !== 92 || faces.length !== index.count - (5110 + 17717) * 3) return source;

  const points = Array.from(pos.array);
  const V = THREE.Vector3;
  for (const [branch, rim] of rims.entries()) {
    const outer = branch === 1;
    const edge = [rim.keys().next().value!];
    while (edge.length < rim.size) {
      const next = rim.get(edge[edge.length - 1]);
      if (next === undefined || next === edge[0]) return source;
      edge.push(next);
    }
    if (rim.get(edge[edge.length - 1]) !== edge[0]) return source;

    const [cx, cy] = outer ? [-65.36, -181.98] : [-73.3, -167];
    const angles = edge.map(i => Math.atan2(680 * pos.getZ(i) - cy, -680 * pos.getX(i) - cx));
    let previous = edge;
    const ring = (center: THREE.Vector3, axis: THREE.Vector3, radius: number) => {
      const up = new THREE.Vector3(0, -axis.z, axis.y).normalize();
      const right = new THREE.Vector3().crossVectors(axis, up).normalize();
      const row = angles.map(angle => {
        const p = center.clone().addScaledVector(right, radius * Math.cos(angle))
          .addScaledVector(up, radius * Math.sin(angle));
        points.push(-p.x / 680, p.z / 680, p.y / 680);
        return points.length / 3 - 1;
      });
      for (let i = 0; i < row.length; i++) {
        const j = (i + 1) % row.length;
        faces.push(previous[i], previous[j], row[i], previous[j], row[j], row[i]);
      }
      previous = row;
    };

    // Aim the tube through its own fork, then square it to the casting face.
    const fork = outer ? new V(-49.7, -152, 109.25) : new V(-67.28, -149.77, 138.2);
    const mouth = outer ? atfReturnMouth : atfSupplyMouth;
    const seat = new V(mouth.x, -127.4, mouth.z);
    const bend = outer
      ? new THREE.CubicBezierCurve3(new V(-64, -181.4, 145),
          new V(-55, -178, 119), new V(-49.7, -172, 109.25), fork)
      : new THREE.CubicBezierCurve3(new V(-72.5, -166.4, 161.5),
          new V(-70.58, -165.04, 153.82), new V(-68.18, -164.17, 133.592), fork);
    const neck = outer
      ? new THREE.LineCurve3(fork, seat)
      : new THREE.CubicBezierCurve3(fork, new V(-66.77, -141.6, 140.815),
          new V(-65, -136, 150), seat);
    for (let i = 0; i <= 32; i++) ring(bend.getPoint(i / 32), bend.getTangent(i / 32), 6.55);
    for (let i = 1; i <= 24; i++) ring(neck.getPoint(i / 24), neck.getTangent(i / 24), 6.55);
    const inward = new V(0, 1, 0);
    for (const [y, r] of [[-127.2, 6.8], [-127, 7.6], [-126.75, 7.9], [-125.35, 7.9], [atfCaseFace, 7.6]]) {
      ring(new V(seat.x, y, seat.z), inward, r);
    }
    // Stop at the outside face of the casting.
    const end = points.length / 3;
    points.push(-seat.x / 680, seat.z / 680, atfCaseFace / 680);
    previous.forEach((v, i) => faces.push(v, previous[(i + 1) % previous.length], end));
  }
  const walls = atfWallRims(points, faces);
  closeAtfUpperBend(points, faces, walls.get(382));
  closeShortAtfLine(points, faces, walls);
  const repaired = new THREE.BufferGeometry();
  repaired.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  repaired.setIndex(faces);
  repaired.computeVertexNormals();
  repaired.getAttribute("normal").array.set(normal.array);
  return repaired;
}

// V448 has one surface connecting the two ATF pipes at the upper bend.
// Indices address the fitted mesh (after both elbow and wall repairs).
// Keep the full repaired mesh if the topology or placement is different.
function splitAtfLines(source: THREE.BufferGeometry) {
  const index = source.index, pos = source.getAttribute("position"), normal = source.getAttribute("normal");
  if (!index || index.count !== 124882 * 3 || pos?.count !== 74434 || normal?.count !== pos.count) return;
  // Fingerprint of the repaired triangle order used by the offline split.
  let signature = 2166136261;
  for (let i = 0; i < index.count; i++) signature = Math.imul(signature ^ index.getX(i), 16777619);
  const anchor = new THREE.Vector3().fromBufferAttribute(pos, 12326).multiplyScalar(680);
  if ((signature >>> 0) !== 200482401 || anchor.distanceTo(new THREE.Vector3(157.63, 291.812, -208.302)) > .01) return;

  // Both reduced pipes keep their port rims and original surface normals.
  // Only the new vertices closing the shared bend need computed normals.
  const build = ({ cutMm, triangles }: typeof atfSplit.supply29) => {
    const remap = new Int32Array(pos.count + cutMm.length / 3).fill(-1);
    const vertices: number[] = [], faces: number[] = [], retained: number[] = [];
    for (const id of triangles) {
      if (remap[id] < 0) {
        remap[id] = vertices.length / 3;
        if (id < pos.count) {
          vertices.push(pos.getX(id), pos.getY(id), pos.getZ(id));
          retained.push(id);
        } else {
          const k = 3 * (id - pos.count);
          vertices.push(-cutMm[k] / 680, cutMm[k + 2] / 680, cutMm[k + 1] / 680);
        }
      }
      faces.push(remap[id]);
    }
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(faces);
    g.computeVertexNormals();
    const n = g.getAttribute("normal");
    for (const i of retained) n.setXYZ(remap[i], normal.getX(i), normal.getY(i), normal.getZ(i));
    return g;
  };
  return { supply29: build(atfSplit.supply29), return28: build(atfSplit.return28) };
}

// WM 386319, figures 12887–12890. The adapter carries both rear sockets,
// their cast webs and the two seal lands. It does not include the drive.
// Fitted casting mm; front lands and all five #1/#2 axes are unchanged.
// The upper and lower elbows stay separately selectable in the lines view.
function gearOilCoolerSeat() {
  return fittedCasting(gearCarrier);
}

// Castings in V448 mm. PET 320-005/23 (WM 392255, 392519) includes a
// five-hole foot and a stepped bore for #22; gasket #14 is a separate part.
function fittedCasting({ pointsMm, triangles }: typeof housingNeck) {
  const pos = new THREE.BufferAttribute(new Float32Array(pointsMm.length), 3);
  for (let i = 0; i < pointsMm.length; i += 3) {
    pos.setXYZ(i / 3, -pointsMm[i], pointsMm[i + 2], pointsMm[i + 1]);
  }
  const g = new THREE.BufferGeometry().setAttribute("position", pos).setIndex(triangles);
  // Weld in millimetres so neighbouring lip and groove vertices stay distinct.
  return mergeVertices(toCreasedNormals(g, Math.PI / 4), 1e-5).scale(1 / 680, 1 / 680, 1 / 680);
}

// V448 baked four dummy fasteners into the case at the former rectangular
// pattern. Exclude just those closed islands when the fitted #1 is present.
// Validate every corner in casting space before using the export offsets.
function gearPlateCaseIndex(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: THREE.BufferAttribute) {
  const first = 1888293 * 3, stride = 560 * 3, end = first + 4 * stride;
  if (index.count !== 5736111) return;
  for (let i = first; i < end; i++) {
    const id = index.getX(i), pad = Math.floor((i - first) / stride);
    const x = -680 * pos.getX(id), y = 680 * pos.getZ(id), z = 680 * pos.getY(id);
    if (x < 201.1 || x > 234.4 ||
        Math.hypot(y - (pad < 2 ? 97.12 : 142.88), z - (pad % 2 ? 270.12 : 139.88)) > 6.55) return;
  }

  // The original scan fills the two socket mouths and seal seats. Only
  // trim the mating patch on this fitted copy. The table indexes triangles
  // after removing the four islands above. Check all three original corners.
  const { removed } = gearCarrier.relief;
  for (let k = 0; k < removed.length; k += 4) {
    const offset = 3 * removed[k];
    const at = offset < first ? offset : offset + end - first;
    for (let i = 0; i < 3; i++) if (index.getX(at + i) !== removed[k + 1 + i]) return;
  }
  const { position, triangles } = gearCarrier.relief;
  const patch = new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(position, 3)).setIndex(triangles);
  patch.computeVertexNormals();
  const faces = new Uint32Array(index.count - (end - first) - 3 * (removed.length / 4) + triangles.length);
  let src = 0, dst = 0;
  function copyTo(stop: number) {
    faces.set(index.array.subarray(src, stop), dst);
    dst += stop - src;
    src = stop;
  }
  for (let k = 0; k < removed.length; k += 4) {
    const offset = 3 * removed[k];
    if (src <= first && offset >= first) {
      copyTo(first);
      src = end;
    }
    copyTo(offset < first ? offset : offset + end - first);
    src += 3;
  }
  if (src <= first) {
    copyTo(first);
    src = end;
  }
  copyTo(index.count);
  for (const id of triangles) faces[dst++] = pos.count + id;
  return { index: new THREE.BufferAttribute(faces, 1), patch };
}

function isCoolingCase(source: THREE.BufferGeometry) {
  const box = source.boundingBox;
  return source.getAttribute("position")?.count === 969663 && source.getAttribute("normal")?.count === 969663 &&
    source.index?.count === 5736111 && !!box &&
    box.min.distanceTo(new THREE.Vector3(-0.46539, 0.025369, -0.288235)) <= 1e-5 &&
    box.max.distanceTo(new THREE.Vector3(0.474655, 0.586478, 0.385097)) <= 1e-5;
}

// V448: relieve the outer casting around PET 360-000/4, /7, /8 and /22.
// Leave both valves, the hoses and their fitted sockets in place.
function fitCoolingLineSeats(source: THREE.BufferGeometry, mount: ReturnType<typeof gearPlateCaseIndex>) {
  const pos = source.getAttribute("position"), normal = source.getAttribute("normal");
  // Casting mm = 680 * (-X, Z, Y). Each seat tapers along its displacement
  // axis with slope below one, so the wall cannot fold back on itself.
  const step = THREE.MathUtils.smoothstep;
  // At the lower elbow the rib runs beside /22, not underneath it.
  const inset = (x: number, y: number, z: number) =>
    9 * step(x, 80, 97) * step(-x, -156, -136) * step(y, 103, 141) *
    step(z, 179, 188) * step(-z, -253, -238);
  const drop = (x: number, y: number, z: number) => {
    // Rear /4 sits over a separate boss at the other end of /22.
    if (x > 0) return 14 * step(x, 22, 41) * step(-x, -78, -47) *
      step(y, 90, 124) * step(z, 172, 210);
    const front = 33 * step(x, -275, -255) * step(-x, 162, 190) *
      step(y, -44, -4) * step(-y, -60, -20) * step(z, 265, 348);
    // The /8 bend crosses a taller rib. Widen the ramp there and compress
    // only the material above the 251 mm ledge, after the front relief.
    const height = z - front - 251;
    if (height <= 0 || x <= -215 || y <= 21 || y >= 105) return front;
    const start = 41 - 20 * step(x, -140, -115);
    const ramp = THREE.MathUtils.clamp((y - start) / (58 - start), 0, 1);
    const rear = step(x, -215, -187) * step(-x, 75, 98) * ramp * step(-y, -105, -83);
    return front + height * rear * (24 + 30 * step(x, -144, -117)) / 69;
  };
  // V448 has only a short raised ledge under the old lower pair. Recess
  // only its outer 2.5 mm to 1 mm, leaving adjacent ribs alone.
  const recess = (x: number, y: number, z: number) => {
    const edge = 82 - 14 * step(z, 243, 251);
    return Math.max(0, x - 222.5) * 0.6 * step(y, edge - 1, edge) * step(z, 115, 117);
  };
  // PET 306-000. Move only the upper boss to the lower bore station
  // on each side. Casting X is the negative of car Z relative to -1480.
  // Leave the lower bosses, cooling sockets and the inside wall fixed.
  const bossShift = (x: number, y: number, z: number) => {
    const left = y < 0;
    const dx = Math.abs(x - (left ? 8.78 : 2.50));
    const dz = Math.abs(z - (left ? 183.62 : 192.58));
    return (left ? -12.81 : 1.60) * (1 - step(dx, 10, left ? 36 : 19)) *
      (1 - step(dz, 10, left ? 28 : 22)) * (left ? step(-y, 117, 144) : step(y, 139, 163));
  };
  const points = pos.clone(), normals = normal.clone();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = -680 * pos.getX(i);
    if (x > -34 && x < 45) {
      const y = 680 * pos.getZ(i), z = 680 * pos.getY(i);
      const shift = bossShift(x, y, z);
      if (shift) {
        points.setX(i, -(x + shift) / 680);
        const dx = (bossShift(x + .05, y, z) - bossShift(x - .05, y, z)) * 10;
        const dy = (bossShift(x, y + .05, z) - bossShift(x, y - .05, z)) * 10;
        const dz = (bossShift(x, y, z + .05) - bossShift(x, y, z - .05)) * 10;
        const nx = normal.getX(i) / (1 + dx);
        n.set(nx, normal.getY(i) + nx * dz, normal.getZ(i) + nx * dy).normalize();
        normals.setXYZ(i, n.x, n.y, n.z);
        continue;
      }
    }
    if (mount && x > 222.5 && x < 225.1) {
      const y = 680 * pos.getZ(i), z = 680 * pos.getY(i);
      if (y >= 174 || z >= 276) continue;
      const cut = recess(x, y, z);
      if (cut > 0) {
        points.setX(i, (cut - x) / 680);
        const dy = (recess(x, y + 0.05, z) - recess(x, y - 0.05, z)) * 10;
        const dz = (recess(x, y, z + 0.05) - recess(x, y, z - 0.05)) * 10;
        const nx = normal.getX(i) / (1 - cut / (x - 222.5));
        n.set(nx, normal.getY(i) - nx * dz, normal.getZ(i) - nx * dy).normalize();
        normals.setXYZ(i, n.x, n.y, n.z);
      }
      continue;
    }
    if (x <= -275 || (x >= -75 && x <= 22) || (x >= 78 && x <= 80) || x >= 156) continue;
    const y = 680 * pos.getZ(i), z = 680 * pos.getY(i);
    const side = x >= 80;
    const depth = side ? inset : drop;
    const offset = depth(x, y, z);
    if (!offset) continue;
    // Transform the scan normals by the inverse transpose of the local warp.
    const dx = (depth(x + 0.05, y, z) - depth(x - 0.05, y, z)) * 10;
    const dy = (depth(x, y + 0.05, z) - depth(x, y - 0.05, z)) * 10;
    const dz = (depth(x, y, z + 0.05) - depth(x, y, z - 0.05)) * 10;
    if (side) {
      points.setZ(i, (y - offset) / 680);
      const across = normal.getZ(i) / (1 - dy);
      n.set(normal.getX(i) - dx * across, normal.getY(i) + dz * across, across);
    } else {
      points.setY(i, (z - offset) / 680);
      const up = normal.getY(i) / (1 - dz);
      n.set(normal.getX(i) - dx * up, up, normal.getZ(i) + dy * up);
    }
    n.normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  const result = new THREE.BufferGeometry().setIndex(mount?.index ?? source.index);
  if (!mount) return result.setAttribute("position", points).setAttribute("normal", normals);
  const patch = mount.patch;
  function append(attr: typeof points, key: "position" | "normal") {
    const tail = patch.getAttribute(key);
    const data = new Float32Array((attr.count + tail.count) * 3);
    if (attr instanceof THREE.InterleavedBufferAttribute) {
      for (let i = 0; i < attr.count; i++) {
        data[3 * i] = attr.getX(i);
        data[3 * i + 1] = attr.getY(i);
        data[3 * i + 2] = attr.getZ(i);
      }
    } else data.set(attr.array);
    data.set(tail.array, attr.count * 3);
    return new THREE.BufferAttribute(data, 3);
  }
  return result.setAttribute("position", append(points, "position")).setAttribute("normal", append(normals, "normal"));
}

// PET 320-005/15, WM 392519. V448 fuses the six-hole right cup to the
// differential cover. Split only the verified run in the fitted case index.
function splitShortFlange(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  mount: NonNullable<ReturnType<typeof gearPlateCaseIndex>>) {
  const faces = mount.index.array;
  const start = 255075 * 3, cup = start + 1260 * 3, end = start + 25650 * 3;
  const rim = 133933, lip = 134563, segments = 210;
  if (faces.length < end) return;
  let signature = 2166136261;
  for (let i = start; i < end; i++) {
    signature = Math.imul(signature ^ faces[i], 16777619);
  }
  if ((signature >>> 0) !== 0x1d63deff) return;
  for (const [first, radius, depth] of [[rim, 39.5, 245.97], [lip, 36.6, 247.5]]) {
    for (let i = 0; i < segments; i++) {
      const a = Math.PI / 3 + 2 * Math.PI * i / segments;
      if (!(Math.hypot(680 * pos.getX(first + i) - 172.6 + radius * Math.cos(a),
        680 * pos.getY(first + i) - 140.6 - radius * Math.sin(a),
        680 * pos.getZ(first + i) - depth) < .002)) return;
    }
  }

  // Keep the original outer surface. Replace only the fused fillet with two
  // independent backs; the short shank stops at the seat, without internals.
  function close(first: number, count: number, profile: number[][], shaft: boolean) {
    const points: number[] = [], indices: number[] = [];
    for (let i = first; i < first + count; i++) points.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (shaft) for (let k = cup; k < end; k++) indices.push(faces[k] - first);
    const triangle = (a: number, b: number, c: number) => {
      if (shaft) indices.push(a, c, b);
      else indices.push(a, b, c);
    };
    let prev = 0;
    for (const [radius, depth] of profile) {
      const next = points.length / 3;
      for (let i = 0; i < segments; i++) {
        const angle = Math.PI / 3 + 2 * Math.PI * i / segments;
        points.push((172.6 - radius * Math.cos(angle)) / 680,
          (140.6 + radius * Math.sin(angle)) / 680, depth / 680);
        const j = (i + 1) % segments;
        triangle(next + j, prev + j, prev + i);
        triangle(next + i, next + j, prev + i);
      }
      prev = next;
    }
    const center = points.length / 3;
    points.push(172.6 / 680, 140.6 / 680, profile[profile.length - 1][1] / 680);
    for (let i = 0; i < segments; i++) triangle(center, prev + (i + 1) % segments, prev + i);
    const g = new THREE.BufferGeometry()
      .setAttribute("position", new THREE.Float32BufferAttribute(points, 3)).setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // Radius and axial coordinate in casting mm. Reserve the #21 seal land.
  const flange = close(lip, 12289, [
    [36.3, 246.55], [35.7, 245.96], [34.8, 245.55], [33.2, 245.25], [32, 244.2],
    [31.3, 243.7], [30.8, 242.4], [30.65, 241], [29.9, 240.5], [28.8, 240.3],
    [23, 240.3], [21, 239.8], [19.8, 238.5], [19.8, 220], [19.1, 219.3],
  ], true);
  const seat = close(rim, segments, [
    [38, 245.65], [35.4, 244.1], [33, 242.35], [32.1, 240.3], [31.7, 239.5],
    [29, 239.5], [27.8, 238.4], [27.8, 218.7], [27, 217.9],
  ], false);
  const patch = mergeGeometries([mount.patch, seat]);
  if (!patch || !seat.index) return;
  const offset = pos.count + mount.patch.getAttribute("position").count;
  const result = new Uint32Array(faces.length - (end - start) + seat.index.count);
  result.set(faces.subarray(0, start));
  result.set(faces.subarray(end), start);
  let dst = result.length - seat.index.count;
  for (const id of seat.index.array) result[dst++] = id < segments ? rim + id : offset + id;
  return { flange, mount: { patch, index: new THREE.BufferAttribute(result, 1) } };
}

// All parts use casing coordinates. Never reparent the cached source.
export function preparePdkParts(mesh: THREE.Mesh, shells: THREE.Object3D) {
  const parent = mesh.parent;
  const casing = shells.getObjectByName(mesh.name);
  if (!parent || !(casing instanceof THREE.Mesh)) return;
  const pieces: THREE.Mesh[] = [];
  const add = (name: string, geometry: THREE.BufferGeometry) => {
    const piece = new THREE.Mesh(geometry, mesh.material);
    piece.name = name;
    piece.castShadow = mesh.castShadow;
    piece.receiveShadow = mesh.receiveShadow;
    piece.renderOrder = mesh.renderOrder;
    piece.layers.mask = mesh.layers.mask;
    piece.matrix.copy(mesh.matrix);
    piece.matrix.decompose(piece.position, piece.quaternion, piece.scale);
    piece.userData.pdkSourceName = mesh.name;
    pieces.push(piece);
  };
  // Keep the original mesh and omit the fitted gasket on other imports.
  const gear = shells.getObjectByName(prefix + "gearOilCooler");
  const fitGear = gear instanceof THREE.Mesh && gear.geometry.index?.count === 4672 * 3 &&
    gear.geometry.getAttribute("position")?.count === 2370;
  const knownCase = isCoolingCase(casing.geometry);
  const flange = shells.getObjectByName(prefix + "flange");
  const fitLongFlange = knownCase && flange instanceof THREE.Mesh && isLongFlange(flange.geometry);
  let fittedAtfCooler = false, fittedAtfLines = false;
  for (const part of parts) {
    if (part.key === "gearOilCoolerSeal" && !fitGear) continue;
    if (part.key === "parkingShaftSeal" && !knownCase) continue;
    if (!fitLongFlange &&
        (part.key === "longFlangeSeal22" || part.key === "housingNeck23" || part.key === "neckGasket14")) continue;
    const name = prefix + part.key;
    const source = shells.getObjectByName(name);
    const geometry = "createGeometry" in part ? part.createGeometry()
      : source instanceof THREE.Mesh ? source.geometry : undefined;
    if (!geometry?.index?.count) return;
    if (part.key === "lines") {
      const fitted = repairAtfElbows(geometry);
      const split = splitAtfLines(fitted);
      if (split) {
        add(prefix + atfSupply29.key, split.supply29);
        add(prefix + atfReturn28.key, split.return28);
        fittedAtfLines = true;
      } else {
        add(name, fitted);
      }
      continue;
    }
    const regions = part.key === "pipes" ? splitUpperPipes(geometry) : undefined;
    if (regions) {
      for (const region of regions) {
        const port=region.key===coolantHose7.key?port7:region.key===coolantHose8.key?port8:null;
        add(prefix + region.key, knownCase && port ? joinDistributor(region.geometry,port) : region.geometry);
      }
      // No separate fitting on the unsplit fallback mesh.
      if (knownCase && regions.some(r => r.key === coolantHose7.key) && regions.some(r => r.key === coolantHose8.key)) {
        add(prefix + hoseHolder9.key, makeHoseHolder9());
        add(prefix + hoseHolder13.key, makeHoseHolder13());
      }
      add(prefix + rearVacuum11.key, vacuumElbow11(rearElbowFrame11()));
      add(prefix + changeoverVacuum11.key, vacuumElbow11(changeoverElbowFrame11()));
      add(prefix + vacuum17.key, makeVacuum17());
      add(prefix + vacuum10.key, makeVacuum10());
      add(prefix + vacuum19.key, makeVacuum19());
      add(prefix + vacuum18.key, makeVacuum18());
      add(prefix + frontVacuum15.key, makeFrontVacuum15());
      add(prefix + valveBracket5.key, makeValveBracket5());
      add(prefix + valveBracket6.key, makeValveBracket6());
      const valves = makeChangeoverPair20();
      add(prefix + changeover20Front.key, valves.front);
      add(prefix + changeover20Rear.key, valves.rear);
    } else if (part.key === "gearOilCooler" && fitGear) {
      add(name, gearOilCooler());
    } else {
      const fitted = part.key === "cooler" ? fitCoolerPlate(geometry) : geometry;
      if (part.key === "cooler") fittedAtfCooler = fitted !== geometry;
      add(name, fitted);
    }
  }
  // Both sides of the joint must have passed their native-mesh checks.
  if (fittedAtfLines && fittedAtfCooler) {
    add(prefix + atfReturnCoolerSeal30.key, makeAtfCoolerSeal30("rear"));
    add(prefix + atfSupplyCoolerSeal30.key, makeAtfCoolerSeal30("front"));
  }
  if (fittedAtfLines && knownCase) {
    add(prefix + atfReturnCaseSeal30.key, makeAtfCaseSeal30(atfReturnMouth));
    add(prefix + atfSupplyCaseSeal30.key, makeAtfCaseSeal30(atfSupplyMouth));
  }
  const original = mesh.geometry;
  const fitCase = knownCase && pieces.some(piece => piece.name === prefix + coolantHose8.key);
  const mount = fitCase && fitGear && casing.geometry.index
    ? gearPlateCaseIndex(casing.geometry.getAttribute("position"), casing.geometry.index) : undefined;
  if (mount) add(prefix + gearSeat.key, gearOilCoolerSeat());
  const short = mount && splitShortFlange(casing.geometry.getAttribute("position"), mount);
  if (short) add(prefix + shortFlange15.key, short.flange);
  parent.add(...pieces);
  let fittedCase: THREE.BufferGeometry | undefined;
  return (fit: FrontFit) => {
    const enabled = fit.version !== "spyder";
    const target = enabled
      ? (fittedCase ??= fitCase ? fitCoolingLineSeats(casing.geometry, short?.mount ?? mount) : casing.geometry)
      : original;
    if (mesh.geometry !== target) {
      mesh.geometry.dispose();
      mesh.geometry = target;
    }
    for (const piece of pieces) piece.visible = pdkPartVisible(piece.name, fit);
  };
}

const detached = new WeakMap<THREE.Object3D, Map<string, { mesh: THREE.Mesh; parent: THREE.Object3D }>>();

export function reconcilePdkCooler(oilRoot: THREE.Object3D, driveRoot: THREE.Object3D | undefined, fit: FrontFit, engineRoot?: THREE.Object3D) {
  return reconcileLegacy(oilRoot, driveRoot, fit, engineRoot, oilReplacements);
}

// Only the merged intake layer carries the original 105-020 #9.
const intakeReplacements = [{ assembly:"pm-engine", target:"Engine981__cupHose", legacy:["tripo_part_9"] }];
export function reconcileWaterHose(intake: THREE.Object3D, engine: THREE.Object3D | undefined, fit: FrontFit) {
  return reconcileLegacy(intake, undefined, fit, engine, intakeReplacements);
}

// All ten legacy intake nodes are siblings in the merged engine, not
// the upstream 106-000 air-filter layer. Replace the group atomically.
const legacy107 = ["0","10","12","2","4_107","5","6","7","8","2_R"].map(id=>"tripo_part_"+id);
const engine107 = [{assembly:"pm-engine",target:"Engine981__intakeResonance",legacy:legacy107}];
export function reconcileIntake107(engine: THREE.Object3D, fit: FrontFit) {
  return reconcileLegacy(engine, undefined, fit, engine, engine107);
}
export function replacedIntake107(ref:string, names?:readonly string[]) {
  return !!names?.includes(engine107[0].target) && legacy107.includes(ref) && !names.includes(ref);
}

function reconcileLegacy(legacyRoot: THREE.Object3D, driveRoot: THREE.Object3D | undefined, fit: FrontFit,
    engineRoot: THREE.Object3D | undefined, replacements: readonly { assembly:string; target:string; legacy:readonly string[] }[]) {
  let removed = detached.get(legacyRoot);
  if (!removed) { removed = new Map(); detached.set(legacyRoot, removed); }
  let changed = false;
  for (const part of replacements) {
    const root = part.assembly === "pm-engine" ? engineRoot : driveRoot;
    const replacement = root?.getObjectByName(part.target);
    const ready = fit.version !== "spyder" && replacement instanceof THREE.Mesh &&
      !!replacement.geometry.index?.count;
    for (const name of part.legacy) {
      if (ready) {
        if (removed.has(name)) continue;
        const mesh = legacyRoot.getObjectByName(name);
        if (!(mesh instanceof THREE.Mesh) || !mesh.parent || mesh.children.length) continue;
        removed.set(name, { mesh, parent: mesh.parent });
        mesh.removeFromParent();
        changed = true;
      } else {
        const stored = removed.get(name);
        if (!stored) continue;
        stored.parent.add(stored.mesh);
        removed.delete(name);
        changed = true;
      }
    }
  }
  return changed;
}
