import { createFrameReadiness } from "../frame-readiness";
import { createPdkFlow, preparePdkParts, pdkPartVisible, reconcilePdkCooler, reconcileWaterHose, reconcileIntake107 } from "./pdk-parts-981";
import { rearStabilizerUrl, rearSideMemberUrl, rearCrossmemberUrl, rearVeeUrl, rearDiagonalUrl, rearPlateUrl, rearLowerUrl, rearToeUrl, rearRadiusUrl, rearCarrierUrl, clutchLinePrefix, sharedRear, exhaustVacuumKey, exhaustVisible, prepareRearRunning, exhaustFinish, exhaustOwner, rearSuspensionVisible, isExhaust, prepareRearExhaust, syncExhaustTip, placePowertrain981 } from "./rear-axle-981";
import { batteryChoices, batterySpec, prepareFrontSystems, serviceVisible } from "./front-systems-981";
import { axleLevelVisible, brakeVisible, columnVisible, prepareFrontAxle, finishFrontAxle } from "./front-axle-981";
import { prepareRoof } from "./console-roof-981";
import { prepareMirror } from "./console-mirror-981";
import { prepareStalks, stalkVisible } from "./console-stalk-981";
import { prepareSteer, steerAllowed, steerUrl } from "./console-steer-981";
import { prepareCluster } from "./console-cluster-981";
import { controlVisible, prepareControls } from "./console-controls-981";
import { prepareTrim, trimAllowed } from "./console-trim-981";
import { gpsRefs, gpsVisible, prepareDashboard } from "./console-dashboard-981";
import { prepareAshtray } from "./console-ashtray-981";
import { pocketVisible, prepareStorage, splitFootCovers } from "./console-storage-981";
import { prepareShift, selectorUrl } from "./console-shift-981";
import { prepareMedia } from "./console-media-981";
import { cabinBackdrop, pedalVisible, centerDetails, allDoorOwner, centerOwner, timer } from "./console-981";
import { doorExterior, doorPartVisible, doorLayers, doorOverlay, fitDoorDetails, leftDoorUrl, prepareDoors } from "./door-981";
import { joinSideDucts, isSideIntakeFrame, isDoorPane, fitOutlets, badgeVisible, stockBodyLink, prepareRear, rearBucket, rearExteriorRef, rearKey, rearLining, rearCamera, rearCameraPort, rearElectrics } from "./rear-981";
import { prepareLampRegions, type LampHit, type LampRegion } from "./front-lamp-regions";
import { prepareCooling, frontWaterParts, frontVacuumLines } from "./cooling-981";
import { type FrontFit, darkTailLamps, defaultFrontFit, hasFrontDrl, lampRegionAvailable, frontPartVisible, electronicKeys, rearPark, frontKeys, frontPrefix, editEquipment, equipmentChoices, isSuspensionPr, vehicleChoices, vehicleRow, allowsComfortSeat, guardAllowed, modelEquipment, consolePadAllowed, slushAvailable, wheels, wheelCode, wheelAllowed, wheelPrLabel, isWheel, wideWheel, type WheelKey, tireWidth, visiblePlate, ensurePlate, split, prepareStandardFront } from "./exterior-981";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { fitIntake107 } from "./engine-intake-981";
import { loadPetModelGroup } from "./pet-model-loader";
import { petModelSources } from "./pet-model-sources";
import { installAccessoryDrive, isDrivePart } from "./accessory-drive-981";
import { createCapMap, fitRimStyle } from "./wheel-981";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CARRERA_991_BODY_REL, prepareCarrera991 } from "./garage-991";
import {
  applyVehicleSurfaceMaterial,
  disposeVehicleSurfaceMaps,
  SOFT_TOP_PBR,
} from "./vehicle-surface-materials";
import { prepareVisors, barShell, barFinish, flapOwner, windVisible, engineCarpet, rearTrimColour, foldedRoof, separateHeadliner, rebuildCabinLiners, rebuildLuggage, luggageFittingVisible } from "./interior-liner-981";
import { prepareSeatHardware, splitSeatCovers, splitSeatShoulders, prepareSeatLocks, prepareSeatBelts, prepareBeltCaps, prepareSills, trimFinish, splitHeaderTrim, fitHeaderCentre, splitBarTrim, splitFloorMats, isFloorMat, matFinish, floorColour, hasFloorNet, isFloorNet, prepareFloorNet, applyReviewedInteriorMaterials, restoreReviewedInteriorMesh, disposeReviewedInteriorMaps, interiorMeshTab, interiorTab, reviewedInteriorZone } from "./reviewed-interior-materials";
import { applyReviewedXrayMaterials, restoreReviewedXrayMesh, disposeReviewedXrayMaps } from "./reviewed-xray-materials";
import type {
  ModelOemLink,
  GarageFlowSystem,
  XrayAssembly,
  XrayBodyShell,
  XrayMeshState,
  XrayTransform,
} from "../api";

const EMPTY_INTERIOR_LINKS: readonly ModelOemLink[] = [];
type ReviewedInterior = { fit: FrontFit; interior: string | null | undefined; links: readonly ModelOemLink[];
  paint?: { hex: string; pbr: { metalness: number; roughness: number } } };

export function isFlowStructure(id?: string | null): id is "cabin" | "air" | "lines" | "vacuum" | "wiring" {
  return id === "cabin" || id === "air" || id === "lines" || id === "vacuum" || id === "wiring";
}

// Dedicated sections also include meshes owned by mechanical assemblies.
export const electronicMeshAssemblies: ReadonlySet<string> = new Set(["pm-suspension","pm-fuel","pm-engine"]);

export const coolingMeshAssemblies: ReadonlySet<string> = new Set(["pm-302-000","pm-engine","pm-360-000","pm-intake","pm-201-020","pm-fuel","pm-suspension","pm-cooling"]);

const lineMeshes:Record<string,ReadonlySet<string>>={
  // PDK hose and pipe meshes share the driveline layer with the casing.
  // Vacuum runs are grouped with their valves, not coolant or ATF lines.
  "pm-302-000":new Set([
    "lines","atfReturn28","atfSupply29","atfReturnCoolerSeal30","atfSupplyCoolerSeal30","atfReturnCaseSeal30","atfSupplyCaseSeal30",
    "pipes","pipeCoolantHose8","pipeCoolantHose22","pipeSupport","pipeShortBend","pipeAuxiliary",
    "pipeAtfRearElbow","pipeAtfFrontElbow","pipeRearClipOuterLine","pipeRearClipULine",
    "pipeRearClipUFlare","pipeRearDiagonalLine","pipeRearDiagonalSocket","pipeRearRiserLine",
    "pipeFrontArcLine","pipeFrontHookLine","pipeFrontHookBend","pipeFrontUpperLine",
    "pipeFrontMiddleLine","pipeFrontLowerLine","pipeFrontBundleSleeve","pipeFrontBundleTrunk",
    "pipeFrontBundleCollar","pipeFrontValveHose",
  ].map(n=>"PDK981__"+n)),
  "pm-cooling":new Set(["tripo_part_3_017","tripo_part_4",...frontWaterParts.map(p=>p.target).filter(name=>!frontVacuumLines.has(name))]),
  "pm-360-000":new Set(["1_1055","10_1055","11_1045","12","12_1045","2","2_1055","3","4_1045",
    "5","5_1045","5_1055","6","6_1055","7","8_1045"].map(n=>"tripo_part_"+n)),
  "pm-201-020":new Set(["tripo_part_3","tripo_part_4"]),
  "pm-fuel":new Set(["tripo_part_2_201","tripo_part_4","tripo_part_9"]),
  "pm-intake":new Set(["tripo_part_1","tripo_part_3","tripo_part_4","tripo_part_6","tripo_part_9"]),
  "pm-engine":new Set(["tripo_part_3","Engine981__oilFillerTube10","Engine981__oilFillerTube16","Engine981__oilFillerTube23","Engine981__oilFillerHose11","Engine981__coolantReturn17","Engine981__coolantReturn15","Engine981__coolantReturn19","Engine981__coolantSupply21",
    "Engine981__regulatorElbow11","Engine981__lowerGuide13","Engine981__bypassPipe24","Engine981__waterTee30",
    "Engine981__thermalHose","Engine981__collectorFeed","Engine981__heaterReturn","Engine981__heaterSupply","Engine981__bleedLine","Engine981__collectorReturn",
    "Engine981__reservoirFill","Engine981__waterOverflow","Engine981__cupHose","Engine981__waterBalance"]),
};

// PET 360-000: both vacuum-operated regulators (#4) and changeover valves (#20).
const pdkVacuumValves = new Set([
  "PDK981__pipeValveFront", "PDK981__pipeValveRear",
  "PDK981__changeover20Front", "PDK981__changeover20Rear",
]);
const pdkVacuumLines = new Set([
  "PDK981__pipeVacuum10", "PDK981__pipeRearVacuum11", "PDK981__pipeChangeoverVacuum11",
  "PDK981__pipeFrontVacuum15", "PDK981__pipeVacuum17", "PDK981__pipeVacuum18", "PDK981__pipeVacuum19",
]);

const engineVacuumParts = new Set([
  "Engine981__thermalValve","Engine981__heaterRegulator","Engine981__heaterSolenoid","Engine981__heaterVacuum",
]);
const engineWaterParts = new Set([
  "Engine981__expansionTank","Engine981__waterLid","Engine981__reservoirCap","Engine981__reservoirStay",
  "Engine981__waterCup","Engine981__reservoirVent","Engine981__reservoirCoupling",
  "Engine981__coolantSocket","Engine981__coolantCollector",
  "Engine981__pumpCarrier1","Engine981__waterPump3","Engine981__thermostat20",
  "Engine981__regulatorShield21","Engine981__pumpStay27","Engine981__guideCase28",
]);
export function xrayMeshSection(id:string,name:string) {
  if (id==="pm-intake" && name.startsWith("Air106__")) return "air";
  if (id==="pm-cooling" && frontVacuumLines.has(name)) return "vacuum";
  if (id==="pm-engine" && (name==="Engine981__oilPressureSender1" || name==="Engine981__waterLevel")) return "electronics";
  if (id==="pm-engine" && name==="Engine981__oilCooler25") return "cooling";
  if (id==="pm-engine" && name.startsWith("Engine981__intake")) {
    if (name==="Engine981__intakeValve" || name==="Engine981__intakeReservoir") return "vacuum";
    if (name==="Engine981__intakePressure" || name==="Engine981__intakeTemperature") return "electronics";
    return "air";
  }
  if (id==="pm-engine" && engineVacuumParts.has(name)) return "vacuum";
  if (id==="pm-engine" && engineWaterParts.has(name)) return "cooling";
  if (id==="pm-engine" && isDrivePart(name)) return lineMeshes[id].has(name) ? "cooling" : "mechanical";
  if (id==="pm-302-000" && (name==="PDK981__cooler" || name==="PDK981__gearOilCooler")) return "cooling";
  if (id==="pm-302-000" && (pdkVacuumValves.has(name) || pdkVacuumLines.has(name))) return "vacuum";
  if (id==="pm-302-000" && (name==="PDK981__gearOilCoolerSeat" || name==="PDK981__valveBracket5" || name==="PDK981__valveBracket6" ||
    name==="PDK981__parkingShaftSeal" || name==="PDK981__longFlangeSeal22" || name==="PDK981__housingNeck23" ||
    name==="PDK981__neckGasket14" || name==="PDK981__shortFlange15" || name==="PDK981__hoseHolder9" || name==="PDK981__hoseHolder13")) return "mechanical";
  if (id==="pm-604-000") return name==="tripo_part_3" || /^Service981__vacuum(Center|Rear|Pump|Rigid|OilSeal|DriveSeal)$/.test(name) ? "vacuum" : "mechanical";
  if (id==="pm-suspension") {
    if (name==="Axle981__steeringHarness" || /^Brake981__harness[LR]$/.test(name)) return "wiring";
    if (/^Column981__(screw|lockScrew|frameNuts)$/.test(name) || /^Axle981__pipe(Clip|Bolt|Carrier(?:Bolt)?|Tab(?:Bolt|Nut))[LR]$/.test(name)) return "mechanical";
    if (name==="tripo_part_2_4036" || name==="tripo_part_4_4036") return "electronics";
    if (name.startsWith(clutchLinePrefix)) return "cooling";
    if (/^(?:Rear)?Brake981__(pipe|hose|feed|bridge|center|underbody)[LR]$/.test(name) || /^Brake981__master[89]$/.test(name)) return "cooling";
    if (/^(RearBrake981__(wear|parkMotor)[LR]|RearHub981__speed[LR]|RearSusp981__(level[LR]|chassisControl|parkingControl)|Axle981__(speed|bodyAccel|levelSensor)[LR]|Brake981__(hydraulic|wear[LR]))$/.test(name)) return "electronics";
  }
  if (id==="pm-fuel") {
    if(/^Service981__fuel(Coupling|Pressure|Purge)$/.test(name))return "cooling";
    if(/^Service981__fuelTpm(?:Valve|Cap)/.test(name))return "mechanical";
    if(/^Service981__fuel(?:Rear|Dash|Tpm|Entry)/.test(name))return "electronics";
    if(name.startsWith("Service981__fuelDistributor"))return /(?:Lower|Upper)$/.test(name)?"wiring":"electronics";
    if(name.startsWith("Service981__fuel"))return /^Service981__fuel(Sender|Nvld|PumpControl|ParkAssist|Stabilizer|Battery(Fuse(Box|60A|60B|80))?)$/.test(name)?"electronics":"mechanical";
    const control=exhaustVacuumKey(name);
    if (control) return control==="changeover" ? "electronics" : control==="holder" ? "air" : "vacuum";
  }
  if (isExhaust(id,name)) return /^Exhaust981__(upstream|downstream)[LR]$/.test(name) ? "electronics" : "air";
  if (lineMeshes[id]?.has(name)) return "cooling";
}

export type GarageViewMode = "exterior" | "interior" | "xray";
export type GarageStructureId =
  | "all"
  | "biw"
  | "mechanical"
  | "cabin"
  | "air"
  | "lines"
  | "vacuum"
  | "wiring"
  | "cooling"
  | "electronics";

/** X-ray 微调：视口三轴 Gizmo 模式（对齐常见 DCC / Tripo 快捷）。 */
export type GizmoMode = "translate" | "rotate" | "scale";

/** 车坐标视角预设：+Z 车头，+Y 上。 */
export type ViewPresetId =
  | "front"
  | "back"
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "iso";

export const VIEW_PRESETS: ReadonlyArray<{
  id: ViewPresetId;
  labelZh: string;
}> = [
  { id: "front", labelZh: "前" },
  { id: "back", labelZh: "后" },
  { id: "left", labelZh: "左" },
  { id: "right", labelZh: "右" },
  { id: "top", labelZh: "上" },
  { id: "bottom", labelZh: "下" },
  { id: "iso", labelZh: "透视" },
];

type ExteriorZoneId = "all" | "front-bumper" | "rear-bumper";

export type InteriorZoneId = import("@porsche981/domain").GarageInteriorZoneId;

type InteriorZoneDef = {
  id: InteriorZoneId;
  labelZh: string;
  labelEn: string;
  match: RegExp | null;
  /** 车坐标镜头：target + eye */
  look?: { target: [number, number, number]; eye: [number, number, number] };
};

export const INTERIOR_ZONES: readonly InteriorZoneDef[] = [
  {
    id: "all",
    labelZh: "全部",
    labelEn: "ALL",
    match: /SM_Interior|^Cabin__/i,
    look: { target: [0, 0.4, 0.1], eye: [0.15, 0.55, -1.35] },
  },
  {
    id: "door-trim",
    labelZh: "车门",
    labelEn: "DOORS",
    match: /Details_INT|^Cabin__door-trim__/i,
    look: { target: [0.55, 0.4, 0.05], eye: [0.05, 0.5, -0.55] },
  },
  {
    id: "console",
    labelZh: "中控台",
    labelEn: "CONSOLE",
    match: /Details_MAT|^Cabin__(?:dashboard|console)__/i,
    look: { target: [0, 0.28, 0.2], eye: [0, 0.75, -0.55] },
  },
  {
    id: "seats",
    labelZh: "座椅",
    labelEn: "SEATS",
    match: /Details_MAT|^Cabin__seats__/i,
    look: { target: [0.25, 0.35, -0.05], eye: [0.9, 0.55, -0.7] },
  },
  {
    id: "liner",
    labelZh: "内衬",
    labelEn: "TRIM LINER",
    match: /^Cabin__liner__/i,
    look: { target: [0, 0.35, 0], eye: [0, 0.55, -1.1] },
  },
];

type PartView = { only: string | null; hidden: ReadonlySet<string> };

export type LocatorGlbViewerProps = {
  /** Single-model mode: relative path under .local/ */
  glbRel?: string | null;
  /**
   * Single-model asset id (e.g. cms991body). TRS via previewTransforms[id]
   * → .local/xray-transforms.json.
   */
  singleAssetId?: string | null;
  /** X-ray mode: loadable layers (deduped). */
  layers?: ReadonlyArray<XrayAssembly> | null;
  ghostBody?: XrayBodyShell | null;
  showGhostBody?: boolean;
  /**
   * 车库统一场景：外观/内饰/透视同一套 body+assemblies，只靠显隐切换。
   * 设了之后忽略「单 GLB / 纯透视」二选一，始终按 layers+ghostBody 加载。
   */
  garageViewMode?: GarageViewMode | null;
  garageStructure?: GarageStructureId;
  garageFlows?: ReadonlyArray<GarageFlowSystem> | null;
  /** 外观分栏；仅 garageViewMode=exterior 时生效 */
  standardFront?: boolean;
  frontFit?: FrontFit;
  batteryPr?: string;
  onBatteryPrChange?: (pr:string) => void;
  xyb?: boolean;
  onXybChange?: (enabled:boolean) => void;
  orvr?: boolean;
  onOrvrChange?: (enabled:boolean) => void;
  onFrontFitChange?: (fit: FrontFit) => void;
  exteriorZone?: ExteriorZoneId;
  /** 内饰分栏；仅 garageViewMode=interior 时生效 */
  interiorZone?: InteriorZoneId;
  readGlb: (rel: string) => Promise<Uint8Array>;
  selectedMeshName: string | null;
  selectedLampRegion?: LampHit;
  linkedMeshNames?: ReadonlySet<string>;
  selectedAssemblyId?: string | null;
  /**
   * Live TRS overrides (assembly id → transform). Does not reload GLB.
   * Missing keys fall back to layer/body transform from props.
   */
  previewTransforms?: Readonly<Record<string, XrayTransform>> | null;
  /** Per-mesh TRS + layer/mesh visibility (layer × mesh). */
  previewMeshState?: XrayMeshState | null;
  /** Temporary X-ray mask, keyed by mesh:<assembly>:<part>. */
  partView?: PartView;
  /** Vehicle settings → ghost body paint (X-ray only). */
  bodyPaintHex?: string | null;
  /** Brochure finish → metalness/roughness on Car_Paint* (with bodyPaintHex). */
  bodyPaintPbr?: { metalness: number; roughness: number } | null;
  /** Vehicle settings → soft-top colour, including the named cabin liner. */
  softTopHex?: string | null;
  /** Vehicle settings → cabin leather tint (interior zone + matching body meshes). */
  interiorHex?: string | null;
  /** Full vehicle upholstery/two-tone setting and explicit cabin OEM associations. */
  interiorSpec?: string | null;
  interiorModelLinks?: readonly ModelOemLink[];
  removedLinkIds?: readonly string[];
  /** Hide soft-top / convertible roof meshes (interior view). */
  hideSoftTop?: boolean;
  hideBiw?: boolean;
  /** Extra cabin fill light (interior view). */
  interiorFillLight?: boolean;
  /** After X-ray layers load: mesh names keyed by load-layer id (incl. body). */
  onMeshesReady?: (byAssembly: Record<string, string[]>, rearLampLenses: ReadonlyMap<string, string>, lampRows?: ReadonlyMap<string, LampRegion[]>) => void;
  /** 多装配同时高亮（点 OEM → 多模型）。 */
  linkedAssemblyIds?: ReadonlySet<string> | null;
  onPickMesh: (
    meshName: string,
    meshPath: string,
    assemblyId: string | null,
    lamp?: LampHit,
  ) => void;
  /** 点到空白（无 mesh）时取消选中；未传则忽略。 */
  onPickEmpty?: () => void;
  /** X-ray 微调：启用视口 TransformControls。 */
  gizmoEnabled?: boolean;
  gizmoMode?: GizmoMode;
  /** 层 id（含 body / singleAssetId）。 */
  gizmoAssemblyId?: string | null;
  /** 有值时拖子 mesh，否则拖层 wrap。 */
  gizmoMeshName?: string | null;
  onGizmoTransformChange?: (
    assemblyId: string,
    transform: XrayTransform,
    meshName: string | null,
  ) => void;
  /** 视角预设；seq 变化时触发一次。 */
  viewPreset?: { id: ViewPresetId; seq: number } | null;
};

function meshPath(obj: THREE.Object3D): string {
  const parts: string[] = [];
  let cur: THREE.Object3D | null = obj;
  while (cur && cur.type !== "Scene") {
    if (cur.name) parts.unshift(cur.name);
    cur = cur.parent;
  }
  return parts.join("/") || obj.uuid;
}

function namedPartRoot(obj: THREE.Object3D): THREE.Object3D | null {
  // A joined GLB with several materials loads as several primitive meshes.
  // Keep them selectable and listed as the one explicitly named part.
  for (let node: THREE.Object3D | null = obj; node; node = node.parent) {
    if (typeof node.userData.garagePartName === "string" && node.userData.garagePartName) {
      return node;
    }
  }
  return null;
}

function meshLabel(obj: THREE.Object3D): string {
  if (obj.userData.rearSection) return obj.name;
  return obj.userData.hingeRef || obj.userData.exteriorGrille || namedPartRoot(obj)?.userData.garagePartName ||
    obj.name || `unnamed:${obj.type}:${obj.uuid.slice(0, 8)}`;
}

// Only the audited, unassigned fragments of each stock GLB. The same
// tripo number in another file can be a catalog part or a silencer inlet.
const unnamedXrayFragments: Record<string, readonly string[]> = {
  "petka-models/merged/fuel.glb": ["1", "3", "4", "5", "7", "8", "9", "11"],
  "petka-models/merged/intake.glb": ["1", "4", "7", "11", "12"],
  "petka-models/merged/engine.glb": ["6", "10"],
  "petka-models/merged/suspension.glb": ["10", "3_5010", "3_R_5010"],
  "petka-models/merged/driveline.glb": ["11", "12", "31", "35"],
  "petka-models/merged/oil-cooling.glb": ["13"],
};

// 982 SP 106-000 / 13. Locate the two mirrored mouths at the side
// intakes, independent of the 40 mm engine lift. Keep layer edits local.
function mountSideDucts(scene: THREE.Group, source: THREE.Group) {
  const duct = source.getObjectByName("Scoop13");
  if (!(duct instanceof THREE.Mesh) || scene.getObjectByName("Air106__ScoopL")) return;
  scene.updateWorldMatrix(true, false);
  const local = scene.matrixWorld.clone().invert();
  for (const side of [1,-1]) {
    const copy = duct.clone();
    copy.name = "Air106__Scoop" + (side > 0 ? "L" : "R");
    copy.userData.preserveGarageMaterial = true;
    // PET 801-090 #18 = 106-000 #13. Centre the rectangular mouth
    // on the inner side of #15; #16 stays on the outside of the sill.
    copy.position.set(.587*side, .465, -.735);
    copy.scale.set(-side,1,1);
    copy.applyMatrix4(local);
    scene.add(copy);
  }
}

// Calibrated against the saved left-hand fit in pm-intake local coordinates.
// Reflect XYZ Euler offsets about vehicle X; explicit edits always take priority.
export function intakeFit(id: string, name: string): XrayTransform | null {
  if (id !== "pm-intake") return null;
  const side = name === "Air106__BoxL" ? 1 : name === "Air106__BoxR" ? -1 : 0;
  if (side) return {
    position: [-.0200119229 * side, .0357958302, -.1276423909],
    rotationEuler: [.2959643869, .2198471401 * side, -.1151399827 * side],
    scale: [1.0919998335, 1.0226035138, .8792831990],
  };
  if (name === "Air106__ScoopL" || name === "Air106__ScoopR") return {
    position: [0, 0, -.05223062167], rotationEuler: [0, 0, 0], scale: [1, 1, 1],
  };
  return null;
}

// One local deformation shared by both hands. The donor and saved TRS stay intact.
function levelAirboxMouth(source: THREE.BufferGeometry) {
  if (source.attributes.position.count !== 412084) return source;
  const g = source.clone();
  const pos = g.getAttribute("position");
  // Donor to vehicle (metres), right-handed equivalent of the tuned left pose.
  const body = new THREE.Matrix4().set(
    1.583471985, -.285696626, .712162391, -.309096775,
    .070699085, 1.722412178, .374526347, .521902798,
    -.929546938, -.355678261, 1.241645599, -1.161845288,
    0, 0, 0, 1,
  );
  const lipNormal = new THREE.Vector3(.87546592, -.04202881, -.48144886).normalize();
  const rail = new THREE.Vector3(-.47546330, -.25335223, -.84246501)
    .applyAxisAngle(lipNormal, Math.atan(.18025)).normalize();
  const rim = new THREE.Matrix4().makeBasis(lipNormal, rail, lipNormal.clone().cross(rail))
    .setPosition(-.523901537, .458823726, -.910259723);
  const toRim = rim.invert().multiply(body);
  // Retain #13's plan angle but make both the flow axis and long edge horizontal.
  const axis = new THREE.Vector3(.96184843, 0, -.27340119).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const seat = new THREE.Matrix4().makeBasis(axis, up.clone().cross(axis), up)
    .setPosition(-.52406227, .47534257, -.88064965);
  const toMesh = body.invert().multiply(seat);
  const vertex = new THREE.Vector3(), offset = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    vertex.fromBufferAttribute(pos, i);
    offset.copy(vertex).applyMatrix4(toRim);
    if (offset.x >= .090) continue;
    const blend = 1 - THREE.MathUtils.smoothstep(offset.x, .016, .090);
    // Redline in plan view: shorten the trailing corner and ease the inner wall
    // into it. Travel along the socket, not through its contact plane.
    offset.x -= .018 * THREE.MathUtils.smoothstep(offset.x, .016, .059)
      * THREE.MathUtils.smoothstep(-offset.y, 0, .046);
    offset.y = .90 * offset.y + .017;
    // Opposing small draft angles measured at the lower/upper rails (±64 mm).
    offset.z -= (offset.y - .017) * (.00108037 - .01500125 * offset.z / .064);
    // Cancel residual crest-plane bias after compensating the mould draft.
    offset.x += .00005313 * offset.z;
    offset.z -= .0000218;
    vertex.lerp(offset.applyMatrix4(toMesh), blend);
    pos.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  g.computeVertexNormals();
  // Keep authored shading everywhere outside the transition.
  const oldPos = source.getAttribute("position"), normal = source.getAttribute("normal");
  if (normal) {
    const out = g.getAttribute("normal");
    for (let i = 0; i < pos.count; i++) {
      if (pos.getX(i) === oldPos.getX(i) && pos.getY(i) === oldPos.getY(i) && pos.getZ(i) === oldPos.getZ(i))
        out.setXYZ(i, normal.getX(i), normal.getY(i), normal.getZ(i));
    }
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// 106-000: the two corrugated air cleaner housings share one mesh.
// Keep the stock pair unless both originals and the replacement are present.
function mountAirboxes(scene: THREE.Group, source: THREE.Group) {
  const housing = source.getObjectByName("Airbox106");
  const stock = ["tripo_part_0", "tripo_part_0_R"].map(name => scene.getObjectByName(name));
  if (!(housing instanceof THREE.Mesh) || !stock.every((o): o is THREE.Mesh =>
    o instanceof THREE.Mesh && !o.children.length && o.geometry.attributes.position.count === 9134)) return;
  scene.updateWorldMatrix(true, false);
  const local = scene.matrixWorld.clone().invert();
  // The donor is the right-hand cleaner. Register its square end to
  // #13 in body space (metres), then mirror the seated pose for the left.
  const mouth = new THREE.Vector3(0.47701842, 0.47246237, -0.80477585);
  const socket = new THREE.Vector3(-0.52406227, 0.47534257, -0.80961600);
  const seat = new THREE.Matrix4().set(
    -0.33996956, 0.80451609, -0.48700571, 0,
    -0.90663093, -0.41797700, -0.05758105, 0,
    -0.24988206, 0.42195864, 0.87149863, 0,
    0, 0, 0, 1,
  );
  seat.setPosition(socket.sub(mouth.applyMatrix4(seat)));
  const fitted = levelAirboxMouth(housing.geometry);
  for (const side of [1, -1]) {
    const copy = housing.clone();
    copy.geometry = fitted;
    copy.name = "Air106__Box" + (side > 0 ? "L" : "R");
    copy.userData.preserveGarageMaterial = true;
    const mirror = new THREE.Matrix4().makeScale(-side, 1, 1);
    copy.applyMatrix4(mirror.multiply(seat).premultiply(local));
    scene.add(copy);
  }
  for (const old of stock) old.removeFromParent();
}

function alignIntake981(scene: THREE.Group) {
  // PET 106-000: fit the duct rim to the throttle in body space; the same GLB also contains a 105-020 coolant hose.
  const parts = ["0", "3", "5", "6", "8"].map(id => scene.getObjectByName("tripo_part_" + id));
  const duct = parts[3];
  if (!(duct instanceof THREE.Mesh) || duct.geometry.attributes.position.count !== 6159) return;
  const parent = duct.parent;
  if (!parent || !parts.every((p): p is THREE.Mesh => p instanceof THREE.Mesh && p.parent === parent)) return;
  parent.updateWorldMatrix(true, false);
  const delta = new THREE.Vector3(.0043, .0346, -.0034).applyMatrix3(new THREE.Matrix3().setFromMatrix4(parent.matrixWorld).invert());
  for (const part of parts) part.position.add(delta);
}

function removeUnnamedXrayMeshes(scene: THREE.Group, layer: XrayAssembly, links: readonly ModelOemLink[]) {
  const refs = new Set(unnamedXrayFragments[layer.glbRel]?.map(id => "tripo_part_" + id));
  for (const link of links) {
    if (link.kind === "mesh" && link.assemblyId === layer.id) refs.delete(link.ref);
  }
  // The loader owns the source resources. Detach only leaves of this instance,
  // before shading, picking and list publication, never during traversal.
  const discard: THREE.Mesh[] = [];
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o.children.length || o.userData.coolingKey) return;
    const name = meshLabel(o).trim();
    if (!name || name.startsWith("unnamed:") || refs.has(name)) discard.push(o);
  });
  for (const mesh of discard) mesh.removeFromParent();
}

export const towLayers = new Map<string, { peer: string; rim: boolean }>();
for (const [end, kit, first, second] of [["front", "Front", "006", "007"], ["rear", "Rear", "012", "013"]]) {
  const name = (id: string) => `Exterior__${end}-bumper__SM_${kit}Kit_0000003_MAT_718_Car_Paint_Base_00076_0__part_${id}__Car_Paint`;
  towLayers.set(name(first), { peer: name(second), rim: true });
  towLayers.set(name(second), { peer: name(first), rim: false });
}

export const tireLayers = new Map<string, { label: string; peer: string; owner: string; title?: string }>();
for (const [corner, mesh] of [
  ["右前", "W2__1529b39_dds_0"], ["左前", "W2__1529b39_dds_0001"],
  ["右后", "TopLevelGroupObject_182__c5ebe6d_dds_0"], ["左后", "WTopLevelGroupObject_128__1529b39_dds_0"],
]) {
  const label = corner + "轮胎", owner = "Exterior__other__" + label, tread = "Exterior__other__" + mesh;
  tireLayers.set(owner, { label: label + " · 外侧壁", peer: tread, owner, title: label });
  tireLayers.set(tread, { label: label + " · 胎面与内侧壁", peer: owner, owner });
}

export function wheelMeshes(front: boolean, left: boolean) {
  const side = left ? "L" : "R", rotor = front ? "001_BD_HR_R003" : "002_BD_W_F003";
  const clamp = !front && !left ? "002_BD_W_F002" : rotor;
  return {
    cap: "Exterior__other__" + (left ? "左" : "右") + (front ? "前" : "后") + "轮毂盖",
    rim: "Exterior__other__SM_Hub_L_0000_Morph" + (front ? "003_W" : "002_HR") + "_R" + (left ? "003" : "004") + "_MAT_Hub_0",
    disc: "Exterior__other__SM_Disk_" + side + "_0000_Morph" + rotor + "_MAT_Disk_0",
    caliper: "Exterior__other__SM_Brake_" + (front ? "F" : "R") + side + "_0000_Morph" + clamp + "_MAT_Tire_Brake132_0",
  };
}

const bodyRearBrakes=new Set([true,false].flatMap(left=>{
  const {disc,caliper}=wheelMeshes(false,left);
  return [disc,caliper];
}));
const bodyFrontBrakes=new Set([true,false].flatMap(left=>{
  const {disc,caliper}=wheelMeshes(true,left);
  return [disc,caliper];
}));

function splitWheelCaps(root: THREE.Group, spyder: boolean) {
  const p = new THREE.Vector3();
  for (const front of [true, false]) for (const left of [true, false]) {
    const names = wheelMeshes(front, left), rim = root.getObjectByName(names.rim);
    if (!(rim instanceof THREE.Mesh) || !rim.geometry.index) continue;
    const hub = rim.getWorldPosition(new THREE.Vector3());
    const { index, attributes } = rim.geometry;
    let center = -1;
    for (let i = 0; i < attributes.position.count; i++) {
      p.fromBufferAttribute(attributes.position, i).applyMatrix4(rim.matrixWorld);
      if (Math.hypot(p.y - hub.y, p.z - hub.z) < 0.005) { center = i; break; }
    }
    if (center < 0) continue;
    const face: number[] = [], rest: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      (a === center || b === center || c === center ? face : rest).push(a, b, c);
    }
    if (face.length !== 60 || new Set(face).size !== 21) continue;
    const geometry = new THREE.BufferGeometry();
    for (const key of ["position", "normal"]) if (attributes[key]) {
      const a = attributes[key];
      geometry.setAttribute(key, new THREE.Float32BufferAttribute(face.flatMap(i => [a.getX(i), a.getY(i), a.getZ(i)]), 3));
    }
    rim.geometry.setIndex(rest);
    const cap = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: 0x121315, metalness: 0.35, roughness: spyder ? 0.54 : 0.22,
    }));
    cap.name = names.cap;
    cap.userData.preserveGarageMaterial = true;
    rim.add(cap);
  }
}

function fitBrake(disc: THREE.Mesh, caliper: THREE.Mesh, rim: THREE.Mesh, side: number, mount: number,
  rear: boolean, spyder: boolean, frontSizes: ((base: boolean) => void)[]) {
  const hub = rim.getWorldPosition(new THREE.Vector3()), p = new THREE.Vector3();
  const seat = rim.geometry.attributes.position, anchors = [];
  for (let i = 0; i < seat.count; i++) {
    p.fromBufferAttribute(seat, i).applyMatrix4(rim.matrixWorld);
    const r = Math.hypot(p.y - hub.y, p.z - hub.z);
    if (rear ? Math.abs(side * (p.x - hub.x) - 0.1142) < 0.001 && Math.abs(r - 0.0797) < 0.001
             : r < 0.085 && side * (mount - p.x) > 0 && Math.abs(mount - p.x) < 0.007) anchors.push(i);
  }
  if (anchors.length !== 14 || disc.geometry.attributes.position.count !== (rear ? 194 : 202) || !caliper.geometry.index) return;
  const inverse = rim.matrixWorld.clone().invert();
  for (const i of anchors) {
    p.fromBufferAttribute(seat, i).applyMatrix4(rim.matrixWorld).setX(mount).applyMatrix4(inverse);
    seat.setXYZ(i, p.x, p.y, p.z);
  }
  seat.needsUpdate = true;
  const radius = spyder ? (rear ? 0.165 : 0.170) : (rear ? 0.1495 : 0.165);
  const half = spyder ? (rear ? 0.014 : 0.017) : (rear ? 0.010 : 0.014);
  const scale = radius / (rear ? 0.159024 : 0.192579), datum = rear ? 0.0875 : 0;
  const hat = half + (rear ? 0.020 * scale : 0.020), middle = mount - side * hat;
  for (const m of [disc, caliper]) {
    m.updateWorldMatrix(true, false);
    const transform = new THREE.Matrix4().makeRotationY(-Math.PI / 2).scale(p.setScalar(scale));
    transform.setPosition(middle - side * datum * scale, hub.y, hub.z);
    if (m === disc) {
      const pos = disc.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const z = -side * pos.getZ(i) - datum;
        pos.setZ(i, -side * (datum + (z > 0.025 ? hat : z > (rear ? 0.0025 : 0) ? half : -half) / scale));
      }
    }
    m.geometry.applyMatrix4(m.matrixWorld.clone().invert().multiply(transform));
  }
  split(caliper, "caliper", [["port", p => p.x - middle + half + 0.0002, p => middle + half + 0.0002 - p.x,
    ...[-30, -15, 0, 15, 30, 45, 60].map(deg => {
      const a = deg * Math.PI / 180, y = Math.sin(a), z = Math.cos(a) * (rear ? 1 : -1);
      return (v: THREE.Vector3) => radius + 0.0005 - (v.y - hub.y) * y - (v.z - hub.z) * z;
    })]]);
  if (!rear && !spyder) for (const m of [disc, caliper]) {
    const full = m.geometry, world = m.matrixWorld.clone();
    let small: THREE.BufferGeometry | undefined;
    frontSizes.push(base => {
      if (base && !small) {
        const ratio = 315 / 330;
        const resize = new THREE.Matrix4().makeScale(1, ratio, ratio)
          .setPosition(0, hub.y * (1 - ratio), hub.z * (1 - ratio));
        small = full.clone().applyMatrix4(world.clone().invert().multiply(resize).multiply(world));
      }
      const next = base ? small! : full;
      if (m.geometry === next) return;
      m.geometry.dispose();
      m.geometry = next;
    });
  }
}

// Resize from the fitted 20-inch mesh, never from the previous selection.
// The shared bead moves with the rim; the tread follows the nominal tire OD.
function wheelSizer(mesh: THREE.Mesh, hub: THREE.Vector3, axis: number, side: number, rear: boolean) {
  const g = mesh.geometry, world = mesh.matrixWorld.clone(), inverse = world.clone().invert();
  const pos = g.getAttribute("position"), normal = g.getAttribute("normal");
  let original: typeof pos | undefined, normals: typeof normal | undefined;
  const section = tireWidth(rear) / 1000, outer = 0.254 + section * 0.35;
  const v = new THREE.Vector3();
  return (key: WheelKey) => {
    const { inch, aspect } = wheels[key];
    const wide = wideWheel(key);
    original ??= pos.clone();
    normals ??= normal.clone();
    if (inch === 20 && !wide) {
      pos.array.set(original.array);
      normal.array.set(normals.array);
      normal.needsUpdate = true;
    } else {
      const delta = (inch - 20) * 0.0127;
      const tread = delta + section * (aspect - 35) / 100;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(original, i).applyMatrix4(world).sub(hub);
        const r = Math.hypot(v.y, v.z);
        const shoulder = THREE.MathUtils.clamp((r - 0.270) / (outer - 0.270), 0, 1);
        const scale = r ? 1 + THREE.MathUtils.lerp(delta, tread, shoulder) / r : 1;
        const face = Math.sign(v.x + hub.x - axis);
        if (rear && inch === 18) v.x -= side * 0.002 + face * 0.00635 * (1 - shoulder);
        if (wide) v.x += face * 0.00635 * (1 - shoulder) - (rear ? side * 0.005 : 0);
        v.y *= scale;
        v.z *= scale;
        v.add(hub).applyMatrix4(inverse);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
    }
    pos.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  };
}

function fitWheelSections(root: THREE.Group, spyder: boolean, invalidate: () => void) {
  const capMap = createCapMap(invalidate);
  const resize: ReturnType<typeof wheelSizer>[] = [];
  const style: ReturnType<typeof fitRimStyle>[] = [];
  const layers = new Map<string, THREE.Mesh[]>(), frontSizes: ((base: boolean) => void)[] = [];
  root.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return;
    const key = meshLabel(m), owner = tireLayers.get(key)?.owner;
    if (owner) layers.set(owner, [...(layers.get(owner) ?? []), m]);
    else if (/^Exterior__other__SM_(Hub_L|Disk_[LR]|Brake_[FR][LR])_/.test(key)) {
      m.rotation.copy(m.userData.baseLocal.rotation);
      layers.set(key, [m]);
    }
  });
  for (const [owner, wheel] of layers) {
    if (wheel.length !== 3) continue;
    const rear = owner.endsWith("后轮胎"), side = owner.includes("左") ? 1 : -1;
    const names = wheelMeshes(!rear, side > 0);
    const rim = layers.get(names.rim)?.[0];
    if (!rim) continue;
    rim.updateWorldMatrix(true, false);
    const box = new THREE.Box3(), outer = wheel.find(m => meshLabel(m) === owner);
    let tread, wall;
    for (const m of wheel) {
      m.updateWorldMatrix(true, false);
      const bounds = new THREE.Box3().setFromObject(m, true);
      box.union(bounds);
      if (bounds.max.x - bounds.min.x > 0.2) tread = m;
      else if (m !== outer) wall = m;
    }
    const width = box.max.x - box.min.x, center = box.getCenter(new THREE.Vector3());
    if (Math.abs(width - (rear ? 0.321 : 0.235)) > 0.005 || side * center.x < 0.7) continue;
    if (!tread || !wall || !outer) continue;
    const section = tireWidth(rear) / 1000, shift = rear ? width - section : 0;
    const p = new THREE.Vector3();
    const inside = (v: THREE.Vector3) => side * (v.x - center.x) < 0;
    const hub = rim.getWorldPosition(new THREE.Vector3());
    const lipOuter: THREE.Vector3[] = [];
    const read = (m: THREE.Mesh) => {
      const pos = m.geometry.attributes.position;
      const points: THREE.Vector3[] = [];
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (m !== rim || inside(p)) points[i] = p.clone();
        else if (Math.hypot(p.y - hub.y, p.z - hub.z) > 0.260) {
          const i = Math.round(Math.atan2(p.z - hub.z, p.y - hub.y) * 20 / Math.PI);
          lipOuter[(i + 40) % 40] = p.clone();
        }
      }
      return points;
    };
    const radius = (v: THREE.Vector3) => Math.hypot(v.y - center.y, v.z - center.z);
    const angle = (v: THREE.Vector3) => (Math.atan2(v.z - center.z, v.y - center.y) + 2 * Math.PI + Math.PI / 20) % (2 * Math.PI);
    const slot = (v: THREE.Vector3) => Math.floor(angle(v) * 20 / Math.PI);
    const rubber = read(tread), metal = read(rim), flank = read(outer);
    const lip = metal.filter(v => radius(v) > 0.25).sort((a, b) => angle(a) - angle(b));
    const shoulder: THREE.Vector3[] = [], edge: THREE.Vector3[] = [];
    for (const v of rubber) {
      const i = slot(v);
      if (inside(v) && (!shoulder[i] || side * (v.x - shoulder[i].x) < 0)) shoulder[i] = v;
    }
    if (!rear) for (const v of flank) if (radius(v) > 0.334) edge[slot(v)] = v;
    if (lip.length !== 20 || shoulder.filter(Boolean).length !== 40 || (!rear && edge.filter(Boolean).length !== 40)) continue;
    const disc = layers.get(names.disc)?.[0], caliper = layers.get(names.caliper)?.[0];
    const axis = center.x + side * shift / 2;
    const offset = rear ? (spyder ? 0.047 : 0.045) : 0.057;
    if (disc && caliper) fitBrake(disc, caliper, rim, side, axis + side * offset, rear, spyder, frontSizes);
    const inches = rear ? (spyder ? 10.5 : 9.5) : 8.5;
    const inner = axis - side * inches * 0.0127;
    const barrel = inner - lip[0].x;
    const seat = lipOuter.filter(Boolean).length === 40;
    const target = 0.254 + section * 0.35;
    const scale = target / Math.max(...rubber.map(radius));
    for (const [m, vertices] of [[tread, rubber], [rim, metal], [outer, flank]] as const) {
      if (m === rim && !spyder && !rear) continue;
      const pos = m.geometry.attributes.position, inverse = m.matrixWorld.clone().invert();
      vertices.forEach((v, i) => {
        if (m === rim) {
          v.x = spyder ? inner : v.x + barrel;
        } else if (m === outer && seat && radius(v) < 0.280) {
          const flange = lipOuter[(slot(v) + 39) % 40];
          if (radius(v) < 0.250) v.copy(flange);
          else {
            const stretch = 0.278 / Math.hypot(v.y - hub.y, v.z - hub.z);
            v.y = hub.y + (v.y - hub.y) * stretch;
            v.z = hub.z + (v.z - hub.z) * stretch;
          }
        } else {
          if (m === tread) {
            if (rear && inside(v)) v.x += side * shift;
            else if (!rear && v.distanceToSquared(edge[slot(v)]) < 0.004 ** 2) v.copy(edge[slot(v)]);
          }
          const blend = THREE.MathUtils.smoothstep(radius(v), 0.270, 0.325);
          v.y += blend * (hub.y - center.y + (v.y - center.y) * (scale - 1));
          v.z += blend * (hub.z - center.z + (v.z - center.z) * (scale - 1));
        }
        p.copy(v).applyMatrix4(inverse);
        pos.setXYZ(i, p.x, p.y, p.z);
      });
      pos.needsUpdate = true;
      m.geometry.computeBoundingBox();
      m.geometry.computeBoundingSphere();
    }
    const points = [...shoulder, ...lip], indices = [], inverse = wall.matrixWorld.clone().invert();
    const uv = points.flatMap(v => [0.5 + v.y - center.y, 0.5 + v.z - center.z]);
    for (const v of points) v.applyMatrix4(inverse);
    for (let i = 0; i < 40; i += 2) {
      const a = 40 + i / 2, b = 40 + (i / 2 + 1) % 20;
      indices.push(a, i, i + 1, a, i + 1, b, b, i + 1, (i + 2) % 40);
    }
    wall.geometry = new THREE.BufferGeometry().setFromPoints(points);
    wall.geometry.setIndex(side > 0 ? indices.reverse() : indices);
    wall.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    wall.geometry.computeVertexNormals();
    if (!spyder) for (const m of wheel) resize.push(wheelSizer(m, hub, axis, side, rear));
    const cap = rim.getObjectByName(names.cap);
    if (cap instanceof THREE.Mesh) style.push(fitRimStyle(rim, cap, hub, side, rear, axis + side * offset));
  }
  const valveSeats = new Map<string, THREE.Matrix4>();
  let current: WheelKey | undefined;
  return Object.assign((fit: FrontFit) => {
    frontSizes.forEach(set => set(fit.blade === "008" && !(fit.version === "boxster-sport" && fit.inlet === "011")));
    const key = wheelCode(fit) ?? "423";
    if (current === key) return;
    const previous = current ?? "423";
    if (wheels[previous].inch !== wheels[key].inch || wideWheel(previous) !== wideWheel(key)) {
      resize.forEach(set => set(key));
    }
    const enamel = capMap(key);
    for (const set of style) {
      const result = set(key, enamel);
      if (result) valveSeats.set(result.corner, result.seat);
    }
    current = key;
  }, { valveSeats });
}

// PET 905-005: the standard red unit has two banks of red prisms above a
// narrow clear reversing strip. Keep the lens, pick target and seam unchanged.
function fitTailLamp(mesh: THREE.Mesh) {
  const g = mesh.geometry, p = g.getAttribute("position");
  if (p.count !== 1629 || g.index?.count !== 4308 || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
  const mat = mesh.material;
  const { normalMap, metalness, roughness, envMapIntensity } = mat;
  const physical = mat instanceof THREE.MeshPhysicalMaterial ? mat : null;
  const specular = physical?.specularIntensity ?? 1;
  const rgb = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
  g.setAttribute("color",rgb);
  mat.vertexColors = true;
  mat.needsUpdate = true;
  // Light030 has mirrored part names and a different vertex order per side.
  // Use the installed side, not the suffix. The right housing comes first
  // in the buffer (+93 vertices before the matching reflector banks).
  const point = new THREE.Vector3();
  const left = point.fromBufferAttribute(p,0).applyMatrix4(mesh.matrixWorld).x > 0;
  const red = new Float32Array(p.count*3), smoke = new Float32Array(p.count*3);
  for (let i=0; i<p.count; i++) {
    point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    const y = point.y, x = Math.abs(point.x);
    const shade = y < .657 ? .36 : y > .681 + Math.max(0,x-.55)*.225 ? .48 : .07;
    smoke.fill(shade,3*i,3*i+3);
    const k = left ? i : i-93;
    const reflector = (k>=964 && k<978) || (k>=1060 && k<1320);
    const surround = k>=1429 && k<1536;
    const clear = (k>=860 && k<964) || (k>=992 && k<1037) ||
      (left ? (i>=292 && i<311) || (i>=811 && i<852)
            : (i>=599 && i<622) || (i>=908 && i<945));
    if (clear) {
      const transmission = k>=860 && k<964 ? .66 : 1;
      red.fill(transmission,3*i,3*i+3);
    } else {
      red[3*i] = reflector ? .39 : surround ? .66 : .84;
      red[3*i+1] = reflector ? .002 : .018;
      red[3*i+2] = reflector ? .006 : .036;
    }
  }
  let last: boolean | undefined;
  return (fit: FrontFit) => {
    const dark = darkTailLamps(fit);
    if (dark === last) return;
    last = dark;
    rgb.array.set(dark ? smoke : red);
    rgb.needsUpdate = true;
    // The chrome donor's brushed normal map washes out the red cells head-on.
    mat.normalMap = dark ? normalMap : null;
    mat.metalness = dark ? metalness : .02;
    mat.roughness = dark ? roughness : .54;
    mat.envMapIntensity = dark ? envMapIntensity : .42;
    if (physical) physical.specularIntensity = dark ? specular : .045;
    mat.needsUpdate = true;
  };
}


function pairRearLamps(root: THREE.Group, pairs: Map<string, string>): ReadonlyMap<string, string> {
  const lenses = new Map<string, string>();
  const prefix = "Exterior__rear-bumper__SM_RearKit_0000003_MAT_";
  for (const [part, layer, side] of [["001", "left", -1], ["002", "right", 1]] as const) {
    const lens = root.getObjectByName(prefix + "Glass067_0__part_" + part);
    const lamp = root.getObjectByName(prefix + "Light030_0__" + layer + "_rear_light");
    if (!(lens instanceof THREE.Mesh) || !(lamp instanceof THREE.Mesh)) continue;
    const a = new THREE.Box3().setFromObject(lens, true);
    const b = new THREE.Box3().setFromObject(lamp, true);
    if (side * a.min.x <= 0 || side * a.max.x <= 0 || a.max.z >= 0 ||
      !(a.min.distanceTo(b.min) < 0.005 && a.max.distanceTo(b.max) < 0.005)) continue;
    pairs.set(meshLabel(lens), meshLabel(lamp));
    pairs.set(meshLabel(lamp), meshLabel(lens));
    lenses.set(meshLabel(lamp), meshLabel(lens));
  }
  return lenses;
}

function parseHotspot(s: string): THREE.Vector3 {
  const parts = String(s || "0 0 0")
    .trim()
    .split(/\s+/)
    .map(Number);
  return new THREE.Vector3(parts[0] || 0, parts[1] || 0, parts[2] || 0);
}

/** Name heuristics when GLB has no usable COLOR_0 (export often gray). */
function colorForMeshName(name: string): THREE.Color {
  const n = name.toLowerCase();
  if (/filtr|filter|oil/.test(n)) return new THREE.Color(0xdc7820);
  if (/glowica|head|pokrywa|cover|nakladka/.test(n)) return new THREE.Color(0xc4c8cc);
  if (/blok|block|kadlub/.test(n)) return new THREE.Color(0x8a9098);
  if (/kolektor|intake|manifold|dolot/.test(n)) return new THREE.Color(0x4a4e54);
  if (/turbo|w_b61|t_b61/.test(n)) return new THREE.Color(0x6a7078);
  if (/gear|skrzynia|dyfer|diff/.test(n)) return new THREE.Color(0x505860);
  if (/brake|abs|pump|tarcza|klock|zacisk/.test(n)) return new THREE.Color(0x2a2c30);
  if (/tire|opon|rubber/.test(n)) return new THREE.Color(0x1a1a1a);
  if (/rim|felga|wheel/.test(n)) return new THREE.Color(0xd0d4d8);
  if (/exhaust|wydech/.test(n)) return new THREE.Color(0x3a3a3a);
  if (/battery|akumulator/.test(n)) return new THREE.Color(0x2f5f3a);
  if (/cool|chlod|reservoir/.test(n)) return new THREE.Color(0x3a6a8a);
  if (/fuel|bak/.test(n)) return new THREE.Color(0x4a4038);
  if (/window|glass|szyba/.test(n)) return new THREE.Color(0x6a8aaa);
  if (/taillight|rear.?light|lampa_tyl/.test(n)) return new THREE.Color(0xa01818);
  if (/headlight|front.?light|lampa/.test(n)) return new THREE.Color(0xe8eef4);
  if (/mirror|lusterko/.test(n)) return new THREE.Color(0x2a2a2a);
  if (/bumper|zderzak/.test(n)) return new THREE.Color(0x1e1e1e);
  if (/hood|bonnet|maska|trunk|bagaz|engine_cover/.test(n))
    return new THREE.Color(0xc0c4c8);
  if (/door|drzwi|fender|blotnik|body|details/.test(n))
    return new THREE.Color(0xb8bcc2);
  if (/collider/.test(n)) return new THREE.Color(0x444444);
  return new THREE.Color(0x9aa0a8);
}

function isSoftTopMeshName(name: string): boolean {
  return /softtop|soft.?top|convertible.?top|dach|hood.?fabric/i.test(name);
}

function applySoftTopVisibility(
  root: THREE.Object3D,
  hide: boolean,
): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (isSoftTopMeshName(meshLabel(m)) || isSoftTopMeshName(m.name)) {
      m.visible = !hide;
    }
  });
}

/**
 * Cabin colour targets (flat-six boxster-real):
 * - Primary Cabin__ meshes use their named seat/leather/upholstery pieces.
 * - SM_Interior_*_Details_MAT ≈ bulk cabin (seats/dash/trim) — ~21k verts
 * - SM_Interior_*_Details_INT ≈ small cabin sub-block — ~1.4k verts
 * Never tint Car_Paint / Light / SoftTop / exterior Details_MAT (FrontKit/RearKit).
 */
function isInteriorLeatherMeshName(name: string): boolean {
  const n = name.toLowerCase();
  if (isBodyPaintMeshName(n) || isGlassMeshName(n) || isSoftTopMeshName(n)) {
    return false;
  }
  if (/light|lamp/i.test(n)) return false;
  // Must be under SM_Interior so exterior Details_MAT panels stay untouched.
  if (!/sm_interior|^cabin__/i.test(n) && !/seat|leather|upholstery|kanapa|siedzenie/i.test(n)) {
    return false;
  }
  return /details_mat|details_int|seat|leather|upholstery|kanapa|siedzenie|dash[_-]?leather/i.test(
    n,
  );
}

/** flat-six body GLB names paint as SM_*_Car_Paint_* — never treat as cabin. */
export function isBodyPaintMeshName(name: string): boolean {
  return /car[_-]?paint|paint[_-]?base|body[_-]?paint/i.test(name);
}

/** 座舱 bulk mesh（内饰分栏）；外观模型列表应排除。 */
export function isBodyInteriorMeshName(name: string): boolean {
  return /SM_Interior|^Cabin__/i.test(name);
}

/** Wheels / tires / brakes must never take body paint. */
function isRollingStockMeshName(name: string): boolean {
  if (/^Exterior__other__981__rim[LR]__Car_Paint$/.test(name)) return false;
  return /tire|opon|rubber|rim|felga|wheel|brake|disk|hub|rotor|caliper/i.test(
    name,
  );
}

function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
  const m = mesh.material;
  return Array.isArray(m) ? m : m ? [m] : [];
}

function tintGhostMesh(
  mesh: THREE.Mesh,
  hex: string,
  bases: Map<string, ShadeBase>,
  pbr?: { metalness: number; roughness: number } | null,
) {
  const base = bases.get(mesh.uuid);
  for (const mat of materialsOf(mesh)) {
    if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
    mat.color.set(hex);
    if (pbr) {
      mat.metalness = pbr.metalness;
      mat.roughness = pbr.roughness;
    }
    if (base) {
      base.color.copy(mat.color);
      if (pbr) {
        base.metalness = pbr.metalness;
        base.roughness = pbr.roughness;
      }
    }
  }
}

function applyGhostVehiclePaint(
  root: THREE.Object3D,
  bodyPaintHex: string | null | undefined,
  softTopHex: string | null | undefined,
  bases: Map<string, ShadeBase>,
  /** When true, only tint meshes marked userData.ghost (X-ray body shell). */
  ghostOnly = true,
  bodyPaintPbr?: { metalness: number; roughness: number } | null,
) {
  if (!bodyPaintHex && !softTopHex) return;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (ghostOnly && !mesh.userData?.ghost) return;
    const name = meshLabel(mesh);
    // Colour targets are separate from cabin classification and roof visibility.
    if (mesh.userData.raisedLiner) {
      applyVehicleSurfaceMaterial(mesh, "fabric", bases);
      tintGhostMesh(mesh, "#29292b", bases, SOFT_TOP_PBR);
      return;
    }
    const softTopColour = isSoftTopMeshName(name) || name === foldedRoof;
    const bodyPaintColour = isBodyPaintMeshName(name);
    if (!(softTopHex && softTopColour || bodyPaintHex && bodyPaintColour)) return;
    if (isGlassMeshName(name) || isGlassMeshName(mesh.name)) return;
    if (isRollingStockMeshName(name) || isRollingStockMeshName(mesh.name)) {
      return;
    }
    if (softTopHex && softTopColour) {
      applyVehicleSurfaceMaterial(mesh, "fabric", bases);
      tintGhostMesh(mesh, softTopHex, bases, SOFT_TOP_PBR);
      return;
    }
    if (bodyPaintHex && bodyPaintColour) {
      applyVehicleSurfaceMaterial(mesh, "paint", bases, bodyPaintPbr ?? { metalness: 0, roughness: 0.3 });
      tintGhostMesh(mesh, bodyPaintHex, bases, bodyPaintPbr);
    }
  });
}

function isGlassMeshName(name: string): boolean {
  return /window|glass|szyba|windshield|windscreen|side.?glass|rear.?glass|scheinwerfer.?glas|light.?glass|透明/i.test(
    name,
  );
}

function applyGlassMaterials(root: THREE.Object3D, bases: Map<string, ShadeBase>): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData.preserveGarageMaterial || mesh.parent?.userData.preserveGarageMaterial) return;
    const name = meshLabel(mesh);
    if (!isGlassMeshName(name) && !isGlassMeshName(mesh.name)) return;
    for (const m of materialsOf(mesh)) m.dispose();
    mesh.material = new THREE.MeshPhysicalMaterial({
      color: 0xf4f6f7,
      metalness: 0,
      roughness: 0.02,
      transmission: 0.97,
      thickness: 0.08,
      ior: 1.45,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMapIntensity: 0.25,
    });
    bases.set(mesh.uuid, {
      color: new THREE.Color(0xf4f6f7), metalness: 0, roughness: 0.02,
      vertexColors: false, preserve: true, opacity: 0.22, transparent: true,
    });
  });
}

function applyInteriorLeatherTint(
  root: THREE.Object3D,
  interiorHex: string | null | undefined,
  bases: Map<string, ShadeBase>,
  reviewed?: ReviewedInterior,
) {
  if (reviewed) {
    applyReviewedInteriorMaterials(root, reviewed.interior, reviewed.links, bases, reviewed.paint, reviewed.fit);
    applyReviewedXrayMaterials(root, reviewed.links, bases);
  }
  if (!interiorHex) return;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData.preserveGarageMaterial || mesh.parent?.userData.preserveGarageMaterial) return;
    const name = meshLabel(mesh);
    if (!isInteriorLeatherMeshName(name) && !isInteriorLeatherMeshName(mesh.name)) {
      return;
    }
    tintGhostMesh(mesh, interiorHex, bases);
  });
}

function disposeObject(root: THREE.Object3D, retired?: Set<THREE.Material>) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      restoreReviewedInteriorMesh(mesh);
      restoreReviewedXrayMesh(mesh);
      mesh.geometry?.dispose();
      for (const m of materialsOf(mesh)) {
        if (retired) retired.add(m);
        else m.dispose();
      }
    }
  });
}

type ShadeBase = {
  color: THREE.Color;
  metalness: number;
  roughness: number;
  vertexColors: boolean;
  preserve?: boolean;
  opacity: number;
  transparent: boolean;
};

/** True only for real albedo/normal/etc maps — reject trimesh 1×1–4×4 stubs. */
function mapIsUsable(tex: THREE.Texture | null | undefined): boolean {
  if (!tex) return false;
  const img = tex.image as
    | { width?: number; height?: number; videoWidth?: number; videoHeight?: number }
    | undefined;
  const w = img?.width ?? img?.videoWidth ?? 0;
  const h = img?.height ?? img?.videoHeight ?? 0;
  // ponytail: unknown size (still decoding) → treat as real; only drop known stubs
  if (!w || !h) return true;
  return w > 4 && h > 4;
}

function materialHasTexture(mat: THREE.Material): boolean {
  const m = mat as THREE.MeshStandardMaterial;
  return (
    mapIsUsable(m.map) ||
    mapIsUsable(m.normalMap) ||
    mapIsUsable(m.roughnessMap) ||
    mapIsUsable(m.metalnessMap) ||
    mapIsUsable(m.aoMap) ||
    mapIsUsable(m.emissiveMap)
  );
}

function shadeLoadedModel(root: THREE.Object3D, bases: Map<string, ShadeBase>) {
  const replaced = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;

    const geo = mesh.geometry;
    if (!geo.getAttribute("normal")) {
      geo.computeVertexNormals();
    }

    const existing = mesh.material;
    const existingOne = Array.isArray(existing) ? existing[0] : existing;
    // Split PDK meshes share the casing material. Give the four valves their
    // own base colour so selection and reset do not tint the rest of the assembly.
    const vacuumValve = pdkVacuumValves.has(mesh.name);
    if (!vacuumValve && existingOne && (materialHasTexture(existingOne as THREE.Material) ||
        mesh.userData.preserveGarageMaterial || mesh.parent?.userData.preserveGarageMaterial)) {
      const clone = (m: THREE.Material) => { replaced.add(m); return m.clone(); };
      mesh.material = Array.isArray(existing) ? existing.map(clone) : clone(existing);
      for (const raw of materialsOf(mesh)) {
        const m = raw as THREE.MeshStandardMaterial;
        if ("emissive" in m) {
          bases.set(mesh.uuid, {
            color: m.color?.clone?.() ?? new THREE.Color(0xffffff),
            metalness: m.metalness ?? 0.2,
            roughness: m.roughness ?? 0.5,
            vertexColors: Boolean(m.vertexColors),
            preserve: true,
            opacity: m.opacity ?? 1,
            transparent: Boolean(m.transparent),
          });
        }
      }
      return;
    }

    const hasColor = !vacuumValve && Boolean(geo.getAttribute("color"));
    const name = mesh.userData.pdkSourceName ?? meshLabel(mesh);
    const color = vacuumValve ? new THREE.Color(0x96d5ff)
      : hasColor ? new THREE.Color(0xffffff) : colorForMeshName(name);
    const metalness = /blok|gear|diff|rim|brake|turbo|exhaust/i.test(name)
      ? 0.55
      : 0.2;
    const roughness = /tire|rubber|filtr|filter/i.test(name) ? 0.85 : 0.45;

    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      vertexColors: hasColor,
      side: THREE.DoubleSide,
    });
    for (const m of materialsOf(mesh)) m.dispose();
    mesh.material = mat;
    bases.set(mesh.uuid, {
      color: color.clone(),
      metalness,
      roughness,
      vertexColors: hasColor,
      preserve: false,
      opacity: 1,
      transparent: false,
    });
  });
  replaced.forEach((m) => m.dispose());
}

function surface(mat: THREE.Material, alpha: number, transparent: boolean, depthWrite: boolean) {
  if (mat.transparent !== transparent) {
    mat.transparent = transparent;
    mat.needsUpdate = true;
  }
  mat.opacity = alpha;
  mat.depthWrite = depthWrite;
}

function shell(mesh: THREE.Mesh, base: ShadeBase | undefined, alpha: number | null, glass = true) {
  for (const mat of materialsOf(mesh)) {
    if (mat) surface(mat, alpha ?? base?.opacity ?? 1, alpha != null || !!base?.transparent,
      alpha == null && (!glass || !(mat as THREE.MeshPhysicalMaterial).transmission));
  }
}

function objectMatches(obj: THREE.Object3D, re: RegExp): boolean {
  let o: THREE.Object3D | null = obj;
  while (o) {
    if (re.test(o.name) || re.test(meshLabel(o))) return true;
    o = o.parent;
  }
  return false;
}

/** 分栏点选：非焦点当空气（不进 Raycaster intersects）。 */
const ZONE_PICK_NO_RAYCAST: THREE.Mesh["raycast"] = () => {};

function markZonePick(mesh: THREE.Mesh, focus?: boolean) {
  if (focus === undefined) {
    delete mesh.userData.zoneFocus;
    delete mesh.userData.pickIgnore;
    if (mesh.raycast === ZONE_PICK_NO_RAYCAST) mesh.raycast = THREE.Mesh.prototype.raycast;
  } else if (focus) {
    mesh.userData.zoneFocus = true;
    delete mesh.userData.pickIgnore;
    mesh.raycast = THREE.Mesh.prototype.raycast;
  } else {
    mesh.userData.zoneFocus = false;
    mesh.userData.pickIgnore = true;
    mesh.raycast = ZONE_PICK_NO_RAYCAST;
  }
}

function applyInteriorZoneFocus(
  bodyRoot: THREE.Object3D,
  zone: InteriorZoneDef,
  bases: Map<string, ShadeBase>,
  links: readonly ModelOemLink[],
) {
  const match = zone.match ?? /SM_Interior|^Cabin__/i;
  const shellOpacity = 0.14;

  bodyRoot.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const softTop =
      isSoftTopMeshName(meshLabel(mesh)) || isSoftTopMeshName(mesh.name);
    // 内饰：顶篷隐藏（不半透挡视线）
    if (softTop) {
      mesh.visible = false;
      markZonePick(mesh, false);
      return;
    }
    mesh.visible = true;
    const paint =
      isBodyPaintMeshName(meshLabel(mesh)) || isBodyPaintMeshName(mesh.name);
    // 座舱文件里的 Car_Paint 归外观，不当内饰焦点
    const underInterior =
      !paint && objectMatches(mesh, /SM_Interior|^Cabin__/i);
    // 顶篷永不进内饰点选（含「全部」）
    const reviewedZone = interiorMeshTab(meshLabel(mesh), links);
    const hit = underInterior && (zone.id === "all" || (reviewedZone ? reviewedZone === zone.id : objectMatches(mesh, match)));
    // 含「全部」：外板等非舱内一律点穿；仅 SM_Interior（及分栏 match）可点
    markZonePick(mesh, hit);
    shell(mesh, bases.get(mesh.uuid), hit ? null : shellOpacity);
  });
}

function buildFlowRoot(flows: ReadonlyArray<GarageFlowSystem>): THREE.Group {
  const root = new THREE.Group();
  root.name = "garageFlows";
  for (const flow of flows) {
    const sys = new THREE.Group();
    sys.name = `flow:${flow.id}`;
    sys.userData.flowLayer = flow.layer;
    for (const path of flow.paths) {
      if (!path.points?.length) continue;
      const pts = path.points.map(
        (p) => new THREE.Vector3(Number(p[0]), Number(p[1]), Number(p[2])),
      );
      if (pts.length < 2) continue;
      const curve = new THREE.CatmullRomCurve3(pts, Boolean(path.closed));
      const segs = Math.max(16, pts.length * 6);
      const geo = new THREE.TubeGeometry(
        curve,
        segs,
        flow.radius,
        8,
        Boolean(path.closed),
      );
      const mat = new THREE.MeshStandardMaterial({
        color: flow.pipe.color,
        metalness: flow.pipe.metalness,
        roughness: flow.pipe.roughness,
        emissive: new THREE.Color(flow.color),
        emissiveIntensity: 0.2,
      });
      sys.add(new THREE.Mesh(geo, mat));
    }
    for (const node of flow.nodes ?? []) {
      const [w, h, d] = node.size;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          color: node.color,
          metalness: 0.35,
          roughness: 0.55,
        }),
      );
      box.position.set(node.at[0], node.at[1], node.at[2]);
      box.name = node.id;
      sys.add(box);
    }
    root.add(sys);
  }
  return root;
}

function applyHideInUnified(root: THREE.Object3D, hide: string[]) {
  if (!hide.length) return;
  const set = new Set(hide);
  root.traverse((o) => {
    if (set.has(o.name)) o.visible = false;
  });
}

function applyManualTransform(root: THREE.Object3D, t: XrayTransform | null) {
  if (!t) return;
  const [px, py, pz] = t.position;
  const [rx, ry, rz] = t.rotationEuler;
  const [sx, sy, sz] = t.scale;
  root.position.x += px || 0;
  root.position.y += py || 0;
  root.position.z += pz || 0;
  root.rotation.x += rx || 0;
  root.rotation.y += ry || 0;
  root.rotation.z += rz || 0;
  root.scale.x *= sx ?? 1;
  root.scale.y *= sy ?? 1;
  root.scale.z *= sz ?? 1;
}

function resetLocalTransform(root: THREE.Object3D) {
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
}

type BasePlacement = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
};

function placement(obj: THREE.Object3D): BasePlacement {
  return { position: obj.position.clone(), rotation: obj.rotation.clone(), scale: obj.scale.clone() };
}

function storeBasePlacement(root: THREE.Object3D) {
  root.userData.basePlacement = placement(root);
}

function restoreBasePlacement(root: THREE.Object3D): boolean {
  const b = root.userData.basePlacement as BasePlacement | undefined;
  if (!b) return false;
  root.position.copy(b.position);
  root.rotation.copy(b.rotation);
  root.scale.copy(b.scale);
  return true;
}

/** 从当前物体 TRS 反推 seed 里的 manual transform（相对 basePlacement / baseLocal）。 */
function readManualTransform(obj: THREE.Object3D): XrayTransform {
  const base =
    (obj.userData.basePlacement as BasePlacement | undefined) ||
    (obj.userData.baseLocal as BasePlacement | undefined);
  if (!base) {
    return {
      position: [obj.position.x, obj.position.y, obj.position.z],
      rotationEuler: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
      scale: [obj.scale.x, obj.scale.y, obj.scale.z],
    };
  }
  const sx = base.scale.x || 1;
  const sy = base.scale.y || 1;
  const sz = base.scale.z || 1;
  return {
    position: [
      obj.position.x - base.position.x,
      obj.position.y - base.position.y,
      obj.position.z - base.position.z,
    ],
    rotationEuler: [
      obj.rotation.x - base.rotation.x,
      obj.rotation.y - base.rotation.y,
      obj.rotation.z - base.rotation.z,
    ],
    scale: [obj.scale.x / sx, obj.scale.y / sy, obj.scale.z / sz],
  };
}

function findMeshByName(
  root: THREE.Object3D,
  name: string,
): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (hit) return;
    const mesh = o as THREE.Mesh;
    if (mesh.userData.garagePartName === name) { hit = mesh; return; }
    if (!mesh.isMesh) return;
    if (meshLabel(mesh) === name || mesh.name === name) hit = mesh;
  });
  return hit;
}

/**
 * Place assembly like flat-six UnifiedSceneClient.AssemblyMesh.
 * Does NOT recenter the whole scene — car-space preserved.
 * Caches hotspot/normalize pose in userData.basePlacement (manual TRS applied after).
 * @param side bilateral: -1 | +1；0 = 非镜像
 */
function placeAssembly(
  root: THREE.Object3D,
  assembly: XrayAssembly,
  side: -1 | 0 | 1 = 0,
) {
  applyHideInUnified(root, assembly.hideInUnified || []);
  const hotspot = parseHotspot(assembly.hotspot3d);
  if (assembly.bilateral && side !== 0) {
    hotspot.x = side * (assembly.lateralOffset ?? 0.75);
  }

  if (assembly.carSpace) {
    const ws = assembly.worldScale ?? 1;
    const sx = assembly.mirrorX ? -ws : ws;
    root.position.copy(hotspot);
    root.rotation.set(0, 0, 0);
    root.scale.set(sx, ws, ws);
    storeBasePlacement(root);
    applyManualTransform(root, assembly.transform);
    return;
  }

  // Normalized (bilateral: instance at ±lateralOffset)
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const targetRadius = assembly.displayRadius ?? 0.65;
  const scale = targetRadius / Math.max(sphere.radius, 0.001);
  const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
  let sx = scale;
  if (side < 0) sx = -scale;
  else if (assembly.mirrorX) sx = -scale;
  root.scale.set(sx, scale, scale);
  root.rotation.set(0, 0, 0);
  root.position.set(
    hotspot.x - (side < 0 ? -center.x : center.x),
    hotspot.y - center.y,
    hotspot.z - center.z,
  );
  storeBasePlacement(root);
  applyManualTransform(root, assembly.transform);
}

async function parseScene(rel: string, readGlb: LocatorGlbViewerProps["readGlb"]) {
  const bytes = await readGlb(rel);
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes as ArrayBuffer);
  const ab = u8.buffer instanceof ArrayBuffer && !u8.byteOffset && u8.byteLength === u8.buffer.byteLength
    ? u8.buffer : new Uint8Array(u8).buffer;
  const { scene } = await new GLTFLoader().parseAsync(ab, "");
  return scene;
}

const airbox106Url = new URL("../assets/Airbox106.glb", import.meta.url).href;
const duct15Url = new URL("../assets/Duct15.glb", import.meta.url).href;
const scoop13Url = new URL("../assets/Scoop13.glb", import.meta.url).href;
const intake107Url = "pet-981:intake";
const powercaseUrl = "pet-981:powercase";
const boxsterPanels = new URL("../assets/boxster-981-ordinary.glb", import.meta.url).href;

function sceneSources(readGlb: LocatorGlbViewerProps["readGlb"], reuse: boolean) {
  const pending = new Map<string, Promise<THREE.Group>>();
  const cached = (rel: string) => pending.get(rel) ?? pending.set(rel, read(rel)).get(rel)!;
  const textures = new Set<THREE.Texture>();
  const retired = new Set<THREE.Material>();
  function release() {
    retired.forEach(m => m.dispose());
    retired.clear();
  }
  let closed = false;
  async function read(rel: string) {
    const petSources = Object.hasOwn(petModelSources, rel) ? petModelSources[rel] : undefined;
    const scene = petSources ? await loadPetModelGroup(petSources)
      : rel === scoop13Url || rel === duct15Url || rel === airbox106Url || rel === rearStabilizerUrl || rel === rearRadiusUrl || rel === rearToeUrl || rel === rearLowerUrl || rel === rearPlateUrl || rel === rearDiagonalUrl || rel === rearVeeUrl || rel === rearCrossmemberUrl || rel === rearSideMemberUrl || rel === boxsterPanels || rel === leftDoorUrl || rel === selectorUrl || rel === steerUrl
      ? (await new GLTFLoader().loadAsync(rel)).scene
      : await parseScene(rel, readGlb);
    const materials = new Set<THREE.Material>();
    scene.traverse(o => {
      if (o instanceof THREE.Mesh) for (const mat of materialsOf(o)) materials.add(mat);
    });
    for (const mat of materials) for (const value of Object.values(mat)) {
      if (!(value instanceof THREE.Texture)) continue;
      if (closed) value.dispose();
      else textures.add(value);
    }
    return scene;
  }
  return {
    release,
    prefetch: (rel: string) => { void cached(rel).catch(() => {}); },
    plates: [] as THREE.BufferGeometry[],
    retire(root: THREE.Group, switching: boolean) {
      release();
      disposeObject(root, !closed && switching ? retired : undefined);
    },
    async load(rel: string, editable: boolean) {
      if (!reuse) return read(rel);
      const scene = (await cached(rel).catch(error => { pending.delete(rel); throw error; })).clone(true);
      if (editable) scene.traverse(o => {
        if (o instanceof THREE.Mesh) o.geometry = o.geometry.clone();
      });
      return scene;
    },
    dispose() {
      closed = true;
      release();
      pending.clear();
      textures.forEach(texture => texture.dispose());
      textures.clear();
    },
  };
}

function bindAssembly(o: THREE.Object3D, id: string) {
  o.userData.assemblyId = id;
  if (o instanceof THREE.Mesh || o.userData.garagePartName) o.userData.baseLocal ??= placement(o);
}

function meshStateLayerId(assembly: {
  id: string;
  meshStateOf?: string | null;
  aliasOfGlb?: string | null;
}): string {
  return assembly.meshStateOf || assembly.aliasOfGlb || assembly.id;
}

function applyMeshStateToWrap(
  wrap: THREE.Object3D,
  meshStateKey: string,
  meshState: XrayMeshState | null | undefined,
  hideInUnified: string[],
  visibilityKey?: string,
) {
  const visKey = visibilityKey ?? meshStateKey;
  const meshLayer = meshState?.layers?.[meshStateKey];
  const visLayer = meshState?.layers?.[visKey];
  const layerVisible = visLayer?.visible !== false;
  wrap.visible = layerVisible;
  const hideSet = new Set(hideInUnified || []);
  wrap.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh && !mesh.userData.garagePartName) return;
    const part = namedPartRoot(mesh);
    if (part && part !== mesh) return;
    const bl: BasePlacement = mesh.userData.baseLocal ??= placement(mesh);
    mesh.position.copy(bl.position);
    mesh.rotation.copy(bl.rotation);
    mesh.scale.copy(bl.scale);
    const name = meshLabel(mesh);
    const entry = meshLayer?.meshes?.[name];
    if (!mesh.userData.coolingDatum) applyManualTransform(mesh, entry?.transform ?? intakeFit(meshStateKey, name));
    if (hideSet.has(mesh.name) || hideSet.has(name)) {
      mesh.visible = false;
      return;
    }
    mesh.visible = layerVisible && entry?.visible !== false;
  });
}

// Use the same layer mask for drawing and raycasting. Do not override the
// model's visibility flags: those also encode PR variants and assembly rules.
function filterXrayParts(root: THREE.Object3D, view: PartView, keyOf: (o: THREE.Object3D) => string) {
  const masked = new Map<THREE.Object3D, number>();
  const bounds = new THREE.Box3();
  root.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points || o instanceof THREE.Sprite)) return;
    const key = keyOf(o);
    if (view.only && key === view.only) {
      o.updateWorldMatrix(true, false);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.geometry.boundingBox) bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    } else if (view.only || view.hidden.has(key)) {
      masked.set(o, o.layers.mask);
    }
  });
  // A variant may disappear during a reload. Never blank the entire scene.
  if (view.only && bounds.isEmpty()) masked.clear();
  for (const o of masked.keys()) o.layers.disableAll();
  return { bounds, restore() {
    for (const [o, mask] of masked) o.layers.mask = mask;
  } };
}

type LayerEntry = {
  wrap: THREE.Group;
  assembly: XrayAssembly;
  /** bilateral 时子实例（各有 basePlacement） */
  sides?: THREE.Group[];
};

type Runtime = {
  pickRoot: THREE.Object3D;
  bases: Map<string, ShadeBase>;
  applyHighlights: (selectionOnly?: boolean) => void;
  refreshPartView: () => void;
  layerEntries: Map<string, LayerEntry>;
  bodyWrap: THREE.Group | null;
  invalidate: () => void;
  ghostBodyTf: XrayTransform | null;
  reapplyTransforms: (
    preview: Readonly<Record<string, XrayTransform>> | null | undefined,
    meshState?: XrayMeshState | null,
  ) => void;
  applyGarageVisibility: (
    mode: GarageViewMode,
    structure: GarageStructureId,
    exteriorZone: ExteriorZoneId,
    interiorZone: InteriorZoneId,
  ) => void;
  frameLook: (
    target: [number, number, number],
    eye: [number, number, number],
  ) => void;
  cabinFill: THREE.PointLight | null;
  attachGizmo: (
    assemblyId: string | null,
    meshName: string | null,
    mode: GizmoMode,
  ) => void;
  applyViewPreset: (id: ViewPresetId) => void;
  gizmoDragging: () => boolean;
};

const codeOrder = new Intl.Collator("en", { numeric: true });
const sortKey = (code: string) => wheelPrLabel(code).replace(/^-/, "");
const compareEquipment = (a: { code: string }, b: { code: string }) => codeOrder.compare(sortKey(a.code), sortKey(b.code));

const orvrOption = { code: "664", name: "ORVR 加油油气回收" };

// Keep catalogue-only PRs in FrontFit for part lookups, but not in the
// viewer. This panel is shared by exterior, cabin and X-ray scenes.
const catalogueOnly = new Set([
  "074", "086", "263", "265", "440", "492", "-492",
  "523", "524", "525", "IY1", "IY2",
  "619", "665", "686", "688", "690", "691", "692", "693", "696",
]);

// Exterior mode only offers PRs that change the visible body, lamps or wheels.
// Cabin controls and hidden mechanical/electrical parts remain in their own views.
const exteriorEquipment = new Set([
  "008", "009", "011", "981SP", "车型", "XAT", "089", "XXR", "-XXR", "XLF", "XLS",
  "601", "603", "620", "800", "-601,-603,-620", "153", "288", "456", "605",
  "635", "636", "638", "7X9", "553", "567", "568", "625", "498",
  "254", "256", "258", "546", "547", "551", "209", "210", "211", "075", "218",
]);

// Options with physical X-ray geometry: cooling, suspension, exhaust,
// steering column, fuel system and electrical hardware. Never filter FrontFit.
const xrayEquipment = new Set([
  "008", "009", "011", "981SP", "车型", "XAT", "153", "XLF", "XLS",
  "029", "477", "475", "X73", "639", "640", "647", "648", "655", "656",
  "482", "483", "UX6", "UX7", "642", "625", "635", "636", "638",
  "601", "603", "620", "800", "-601,-603,-620", "605",
  "194", "195", "196", "200", "664", "XYB",
]);

function visualEquipment(fit: FrontFit, code: string, viewMode: GarageViewMode | null) {
  if (viewMode === "exterior" && !exteriorEquipment.has(code) && !isWheel(code)) return false;
  if (viewMode === "xray") {
    if (!xrayEquipment.has(code) && !isWheel(code)) return false;
    if (code === "625" && fit.year < 2014) return false;
    if (fit.version === "spyder" && (code === "639" || code === "640" || code === "605")) return false;
    if (code === "XLS" && fit.version !== "spyder" && fit.inlet !== "011") return false;
    if (code === "XAT" && fit.inlet === "011") return false;
  }
  if (code === "140" || catalogueOnly.has(code)) return false;
  // These two codes share one high-beam flag. Only later headers have a camera.
  if (code === "852") return false;
  if (code === "631" || code === "632") return fit.version === "spyder" || fit.year >= 2015;
  // Only the power folding pivot and Spyder mirror lever are modelled.
  if (code === "256") return fit.version === "spyder";
  return !["255", "257", "259", "260", "261"].includes(code);
}

function FrontConfiguration({ fit, viewMode, selected, onChange, orvr, onOrvrChange, xyb, onXybChange, batteryPr, onBatteryPrChange }: {
  viewMode: GarageViewMode | null;
  batteryPr: string;
  onBatteryPrChange?: (pr:string) => void;
  xyb: boolean;
  onXybChange?: (enabled:boolean) => void;
  orvr: boolean;
  onOrvrChange?: (enabled:boolean) => void;
  fit: FrontFit;
  selected: string | null;
  onChange: (fit: FrontFit) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [inch, setInch] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const arrow = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  function cancelClose() {
    window.clearTimeout(closeTimer.current);
  }
  function collapse() {
    cancelClose();
    setEditing(null);
    setExpanded(false);
  }
  function reveal() {
    cancelClose();
    setExpanded(true);
  }
  useEffect(() => cancelClose, []);
  useEffect(() => { setEditing(null); }, [viewMode]);
  const model = vehicleRow(fit);
  const label = (code: string, name: string) =>
    fit.version !== "spyder" && (code === "639" || code === "640") ? name + "（含 PADM）" : name;
  const rows = modelEquipment(fit, selected).filter(({ code }) => visualEquipment(fit, code, viewMode));
  const batteries=onBatteryPrChange?batteryChoices(fit.version==="spyder"):[];
  const current=onBatteryPrChange?batterySpec(fit.version==="spyder",batteryPr):undefined;
  if(current)rows.push(current);
  const extras = [
    { ...orvrOption, enabled: orvr, change: onOrvrChange },
    { code: "XYB", name: "铝质外观燃油箱盖", enabled: xyb, change: onXybChange },
  ].filter(option => option.change);
  for (const option of extras) if (option.enabled) rows.push(option);
  rows.sort(compareEquipment);
  rows.unshift(model);
  const fixedWheel = equipmentChoices.some(({ code }) =>
    Object.hasOwn(wheels, code) && wheelAllowed(fit, code) && code !== wheelCode(fit)
  ) ? null : wheelCode(fit);
  const fixed = (code: string) => code === fixedWheel || code === "250" || code === "480" ||
    (code === "XAT" && model.code === "011");
  const toggler = useRef<HTMLButtonElement | null>(null);
  function toggle(code: string, button: HTMLButtonElement) {
    setInch(null);
    toggler.current = button;
    setEditing(editing === code ? null : code);
  }
  useEffect(() => {
    if (editing !== null) panel.current?.querySelector<HTMLButtonElement>(".front981-options button")?.focus({ preventScroll: true });
  }, [editing]);
  const wheelMenu = editing && isWheel(editing);
  const options = editing === model.code ? vehicleChoices :
    isSuspensionPr(editing) ? equipmentChoices.filter(o => isSuspensionPr(o.code)) :
    current && editing === current.code ? batteries : [...equipmentChoices, ...extras.filter(option => !option.enabled)];
  const choices = options.filter(({ code }) => visualEquipment(fit, code, viewMode) &&
    (wheelMenu || !rows.some(row => row.code === code)) &&
    // Different frequencies or package codes use the same visible hardware.
    (!fit.tpm || (code !== "482" && code !== "483")) &&
    (!fit.homeLink || (code !== "607" && code !== "608")) &&
    (!fit.chrono || (code !== "639" && code !== "640")) &&
    !(viewMode === "xray" && (
      (fit.lampPr === "603" && code === "620") || (fit.lampPr === "620" && code === "603") ||
      (fit.rearOption === "635" && code === "636") || (fit.park && !fit.camera && code === "635")
    )) &&
    !(fit.version === "spyder" && isSuspensionPr(code)) &&
    (code !== "113" && code !== "484" || (fit.northAmerica && editing !== "553")) &&
    guardAllowed(fit,code) && steerAllowed(fit,code) && trimAllowed(fit,code) && consolePadAllowed(fit,code) && (code !== "XHG" || fit.version !== "spyder") &&
    (code !== "XLU" || fit.version === "spyder") &&
    (code !== "XLM" || fit.version === "spyder") && (code !== "XLN" || fit.version !== "spyder") &&
    (code !== "P06" || allowsComfortSeat(fit)) &&
    (code !== "541" && code !== "583" || fit.version !== "spyder") &&
    (code !== "UX6" && code !== "UX7" || !!fit.tpm && editing !== fit.tpm) &&
    (code !== "788" || slushAvailable(fit)) && wheelAllowed(fit, code) &&
    !(code === "XLF" && (fit.version === "spyder" || (fit.version === "boxster-sport" && fit.inlet === "011"))) &&
    (!wheelMenu || (isWheel(code) && (!inch || wheels[code].inch === inch))) &&
    !((fit.version === "spyder" || fit.blackPack) && (code === "546" || code === "547")) &&
    !(fit.version === "spyder" && ["XAT", "089", "648", "656", "551", "258", "625", "153", "456", "635", "636", "638", "642", "075", "601", "603", "-601,-603,-620"].includes(code)) &&
    !(fit.version !== "spyder" && (code === "800" || code === "7X9" || code === "581")) &&
    !(fit.version === "boxster-sport" && fit.inlet === "XAT" && code === "605")).sort(compareEquipment);

  useEffect(() => {
    if (!expanded) return;
    const close = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) collapse();
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [expanded]);

  function apply(remove: string | null, add: string | null) {
    setEditing(null);
    if(current && remove===current.code){
      onBatteryPrChange?.(add??"195");
      return;
    }
    for (const { code, change } of extras) {
      if (remove !== code && add !== code) continue;
      change?.(add === code);
      if (remove === code) remove = null;
      if (add === code) add = null;
    }
    if (!remove && !add) return;
    onChange(editEquipment(fit, remove, add));
  }

  return (
    <div className="front981-config" data-expanded={expanded} ref={panel}
      onPointerEnter={event => { if (event.pointerType !== "touch") reveal(); }}
      onPointerLeave={event => {
        // Bridge the gap to the separate options menu, without trapping mouse focus.
        if (event.pointerType === "touch") return;
        cancelClose();
        closeTimer.current = window.setTimeout(collapse, 280);
      }}
      onKeyDown={event => {
        cancelClose();
        if (event.key !== "Escape") return;
        if (editing !== null) {
          setEditing(null);
          toggler.current?.focus({ preventScroll: true });
        } else {
          collapse();
          arrow.current?.focus({ preventScroll: true });
        }
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) collapse();
      }}>
      <button type="button" className="front981-arrow" ref={arrow}
        aria-label="车辆配置" aria-expanded={expanded}
        onClick={expanded ? collapse : reveal}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="m3.5 6 4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <ul aria-label="车辆配置" aria-live="polite">
        {rows.map(({ code, name }) => (
          <li key={code} data-code={code}>
            <button type="button" className="front981-edit" disabled={fixed(code)}
              aria-label={fixed(code) ? `${code} ${name}（固定）` : `修改 ${code} ${name}`}
              aria-expanded={editing === code} onClick={event => toggle(code, event.currentTarget)}>
              <b>{code === "-601,-603,-620" ? "无" : wheelPrLabel(code)}</b> <span>{label(code, name)}</span>
            </button>
            {code !== model.code && !fixed(code) && code !== "195" && code !== "029" && <button type="button" className="front981-remove" aria-label={`删除 ${code} ${name}`}
              onClick={() => apply(code, null)}>−</button>}
          </li>
        ))}
      </ul>
      <button type="button" className="front981-add" aria-label="添加配置" aria-expanded={editing === ""}
        onClick={event => toggle("", event.currentTarget)}>+</button>
      {editing !== null && (
        <div className="front981-options" role="group" aria-label={editing ? "修改配置" : "新增配置"}>
          {wheelMenu && <div role="group" aria-label="按轮胎尺寸筛选轮毂" style={{ display: "flex" }}>
            {[18, 19, 20].map(size => {
              const available = equipmentChoices.some(({ code }) =>
                isWheel(code) && wheels[code].inch === size && wheelAllowed(fit, code));
              return available && <button type="button" key={size} aria-pressed={inch === size}
                style={{ display: "block", background: inch === size ? "#eee" : undefined }}
                onClick={() => setInch(inch === size ? null : size)}>{size} 寸</button>;
            })}
          </div>}
          {choices.map(({ code, name }) => (
            <button type="button" key={code} data-value={code} aria-current={code === editing || undefined} onClick={() => apply(editing || null, code)}>
              <b>{code === "-601,-603,-620" ? "无" : wheelPrLabel(code)}</b> <span>{label(code, name)}{code === editing && " ✓"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LocatorGlbViewer({
  glbRel = null,
  singleAssetId = null,
  layers = null,
  ghostBody = null,
  showGhostBody = true,
  standardFront = false,
  frontFit = defaultFrontFit,
  batteryPr = "195",
  onBatteryPrChange,
  xyb = false,
  onXybChange,
  orvr = false,
  onOrvrChange,
  onFrontFitChange,
  garageViewMode = null,
  garageStructure = "all",
  garageFlows = null,
  exteriorZone = "all",
  interiorZone = "all",
  readGlb,
  selectedMeshName,
  selectedLampRegion,
  linkedMeshNames,
  selectedAssemblyId = null,
  previewTransforms = null,
  previewMeshState = null,
  partView,
  bodyPaintHex = null,
  bodyPaintPbr = null,
  softTopHex = null,
  interiorHex = null,
  interiorSpec = null,
  interiorModelLinks = EMPTY_INTERIOR_LINKS,
  removedLinkIds,
  hideSoftTop = false,
  hideBiw = false,
  interiorFillLight = false,
  onMeshesReady,
  linkedAssemblyIds = null,
  onPickMesh,
  onPickEmpty,
  gizmoEnabled = false,
  gizmoMode = "translate",
  gizmoAssemblyId = null,
  gizmoMeshName = null,
  onGizmoTransformChange,
  viewPreset = null,
}: LocatorGlbViewerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [loadProgress, setLoadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const frontVersion = frontFit.version;
  const retainedView = useRef<{ target: THREE.Vector3; eye: THREE.Vector3 } | null>(null);
  const snapshot = {
    pick: onPickMesh, pickEmpty: onPickEmpty, meshesReady: onMeshesReady, gizmoChange: onGizmoTransformChange,
    gizmoConfig: { enabled: gizmoEnabled, assemblyId: gizmoAssemblyId, meshName: gizmoMeshName, mode: gizmoMode },
    lamp: selectedLampRegion, selected: selectedMeshName, linked: linkedMeshNames,
    selectedAsm: selectedAssemblyId, linkedAsm: linkedAssemblyIds, preview: previewTransforms, meshState: previewMeshState, partView,
    bodyPaint: bodyPaintHex, bodyPaintPbr, softTop: softTopHex, interior: interiorHex, hideSoftTop, hideBiw, fillLight: interiorFillLight,
    garageMode: garageViewMode, fit: frontFit, orvr, xyb, batteryPr, garageStructure, exteriorZone, interiorZone,
    removedLinkIds,
    reviewedInterior: { fit: frontFit, interior: interiorSpec, links: interiorModelLinks,
      paint: bodyPaintHex ? { hex: bodyPaintHex, pbr: bodyPaintPbr ?? { metalness: 0, roughness: 0.3 } } : undefined },
  };
  const live = useRef(snapshot);
  live.current = snapshot;
  function tint(root: THREE.Object3D, bases: Map<string, ShadeBase>, ghost = false) {
    const { bodyPaint, softTop, bodyPaintPbr, interior, reviewedInterior } = live.current;
    applyGhostVehiclePaint(root, bodyPaint, softTop, bases, ghost, bodyPaintPbr);
    applyInteriorLeatherTint(root, interior, bases, reviewedInterior);
  }
  const runtimeRef = useRef<Runtime | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const stageRef = useRef<{
    scene: THREE.Scene; camera: THREE.PerspectiveCamera; environment?: THREE.WebGLRenderTarget;
  } | null>(null);

  const garageUnified = garageViewMode != null;
  // layers!=null → X-ray 模式（可为空：仅幽灵壳）；车库统一场景强制 X-ray 加载路径
  const xrayMode = garageUnified || layers != null;
  const hasContent =
    (xrayMode &&
      ((layers?.length ?? 0) > 0 ||
        Boolean(showGhostBody && ghostBody?.present))) ||
    Boolean(glbRel);

  // ponytail: omit transform from reload key — sliders update via reapplyTransforms
  const layersKey = xrayMode
    ? (layers ?? [])
        .map(
          (l) =>
            `${l.id}:${l.glbRel}:${l.present}:${l.revision}:${l.bytes}:${l.hotspot3d}:${l.carSpace}:${l.worldScale}:${l.bilateral ? 1 : 0}`,
        )
        .join("|")
    : "";
  const ghostKey =
    showGhostBody && ghostBody?.present
      ? `${ghostBody.rel}:${ghostBody.revision}:${ghostBody.bytes}:${ghostBody.opacity}`
      : "";
  const flowsKey = garageFlows?.map((f) => f.id).join("|") ?? "";

  const sources = useRef<ReturnType<typeof sceneSources> | null>(null);
  useEffect(() => {
    const store = sceneSources(readGlb, garageUnified && standardFront);
    sources.current = store;
    return () => { store.dispose(); sources.current = null; };
  }, [readGlb, garageUnified, standardFront, ghostKey, layersKey, glbRel, singleAssetId, hasContent]);

  useEffect(() => {
    const host = hostRef.current;
    if (garageUnified) live.current.meshesReady?.({}, new Map());
    if (!host || !hasContent) return;

    let disposed = false;
    const bases = new Map<string, ShadeBase>();
    const store = sources.current!;
    const worldRoot = new THREE.Group();
    worldRoot.name = "locatorWorld";

    const stage: NonNullable<typeof stageRef.current> = stageRef.current ??= {
      scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(45, 1, 0.01, 200),
    };
    const { scene, camera } = stage;
    scene.background = new THREE.Color(0x2a2826);
    scene.add(worldRoot);

    camera.near = 0.01;
    camera.far = 200;
    camera.position.set(1.2, 0.9, 1.6);

    const present = layers?.filter(l => l.present) ?? [];
    const deferManyMech = present.length > 2;

    const renderer = rendererRef.current ??= new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const gl = renderer.getContext();
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const compileView = new THREE.Group();
    compileView.traverse = scene.traverseVisible.bind(scene);
    const framePrograms = createFrameReadiness(
      () => {
        renderer.compile(compileView, camera, scene);
        return renderer.info.programs?.map(program => program.program as WebGLProgram) ?? [];
      },
      program => !parallel || Boolean(gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)),
    );
    function lightEnvironment() {
      const room = new RoomEnvironment();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const target = pmrem.fromScene(room);
      scene.environment = target.texture;
      room.dispose();
      pmrem.dispose();
      return target;
    }
    stage.environment ??= lightEnvironment();
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.2, 0);

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setMode("translate");
    transformControls.enabled = false;
    let gizmoDragging = false;
    let gizmoAssembly: string | null = null;
    let gizmoMesh: string | null = null;
    transformControls.addEventListener("objectChange", () => {
      const obj = transformControls.object;
      if (!obj || !gizmoAssembly) return;
      live.current.gizmoChange?.(
        gizmoAssembly,
        readManualTransform(obj),
        gizmoMesh,
      );
    });
    scene.add(transformControls.getHelper());
    const worldAxes = new THREE.AxesHelper(0.35);
    worldAxes.visible = false;
    scene.add(worldAxes);

    scene.add(new THREE.HemisphereLight(0xf0f4ff, 0x3a342c, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(2.2, 3.2, 1.6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xc8d8ff, 0.45);
    fill.position.set(-2.4, 1.2, -1.2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffe6c8, 0.35);
    rim.position.set(0.2, 1.5, -2.5);
    scene.add(rim);
    const cabinFill = new THREE.PointLight(0xfff2e0, live.current.fillLight ? 0.9 : 0, 8, 2);
    cabinFill.position.set(0, 0.55, 0.1);
    cabinFill.name = "cabinFill";
    scene.add(cabinFill);

    const partitions = new WeakMap<THREE.BufferGeometry, {
      points: THREE.BufferAttribute; version: number; index: THREE.BufferAttribute | null; revision: number; bounds: THREE.Box3[];
    }>();
    const localRay = new THREE.Ray(), inverse = new THREE.Matrix4(), vertex = new THREE.Vector3();
    function collectHits(mesh: THREE.Mesh, hits: THREE.Intersection[]) {
      if (!mesh.layers.test(raycaster.layers)) return;
      const g: THREE.BufferGeometry = mesh.geometry, points = g.attributes.position, index = g.index;
      const count = index?.count ?? points?.count;
      if (count < 12000 || !(points instanceof THREE.BufferAttribute) || !g.boundingBox ||
          mesh.raycast !== THREE.Mesh.prototype.raycast || mesh.morphTargetInfluences || Array.isArray(mesh.material) ||
          g.drawRange.start !== 0 || g.drawRange.count !== Infinity) {
        mesh.raycast(raycaster, hits);
        return;
      }
      localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      if (!localRay.intersectsBox(g.boundingBox)) return;
      const stride = 192, revision = index?.version ?? 0;
      let cache = partitions.get(g);
      if (!cache || cache.points !== points || cache.version !== points.version || cache.index !== index || cache.revision !== revision) {
        const bounds: THREE.Box3[] = [];
        for (let start = 0; start < count; start += stride) {
          const box = new THREE.Box3();
          for (let j = start, end = Math.min(start + stride, count); j < end; j++) {
            box.expandByPoint(vertex.fromBufferAttribute(points, index ? index.getX(j) : j));
          }
          bounds.push(box);
        }
        partitions.set(g, cache = { points, version: points.version, index, revision, bounds });
      }
      try {
        for (let i = 0; i < cache.bounds.length; i++) {
          if (!localRay.intersectsBox(cache.bounds[i])) continue;
          g.setDrawRange(i * stride, stride);
          mesh.raycast(raycaster, hits);
        }
      } finally {
        g.setDrawRange(0, Infinity);
      }
    }
    for (const light of scene.children) {
      if (light instanceof THREE.Light) {
        for (const layer of doorLayers) light.layers.enable(layer);
      }
    }
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const loadMechLayers =
      xrayMode && layers != null && !garageUnified && !deferManyMech;
    const loadBodyShell = Boolean(showGhostBody && ghostBody?.present);
    const loadFlows =
      Boolean(garageFlows?.length) && !garageUnified && !deferManyMech;

    let lampRegions: ReturnType<typeof prepareLampRegions>;
    const rearLamps = new Map<string, string>();
    const exteriorPeer = (name: string) => rearLamps.get(name) ?? tireLayers.get(name)?.peer ?? towLayers.get(name)?.peer;
    const rearFinishes: Array<(fit: FrontFit) => void> = [];
    let rearLampLenses: ReadonlyMap<string, string> = new Map();
    let lampFocus: LampHit | undefined;
    const exteriorMeshes = new Map<string, THREE.Mesh[]>();
    let lastBody: THREE.Mesh[] | undefined;
    const bumperGroups = new Map<string, THREE.Mesh[]>();
    let lastBumper: string | undefined, lastZone: ExteriorZoneId | false | undefined;
    let lastLamp: string | null = null, lastFit: FrontFit | undefined;
    function electronicEnd() {
      const key = live.current.selected?.slice(frontPrefix.length);
      if (key === "bayFanL" || key === "bayFanR") return key;
      return key === "rearCamera" || key === "rearPlug" ? "camera" : key?.startsWith("rear") ? "rear" : "front";
    }
    function paintTrim(mat: THREE.MeshStandardMaterial, painted: boolean, color: number, roughness: number, metalness = 0.04) {
      const { bodyPaint, bodyPaintPbr } = live.current;
      mat.map = null;
      mat.color.set(painted ? bodyPaint ?? 0x838689 : color);
      mat.roughness = painted ? bodyPaintPbr?.roughness ?? 0.48 : roughness;
      mat.metalness = painted ? bodyPaintPbr?.metalness ?? 0.04 : metalness;
    }
    let cluster: ReturnType<typeof prepareCluster>;
    let trim: ReturnType<typeof prepareTrim> | undefined;
    let updateStorage: ReturnType<typeof prepareStorage>;
    let updateShift: ReturnType<typeof prepareShift>;
    let updateMedia: ReturnType<typeof prepareMedia>;
    let advanceDoor: ReturnType<typeof prepareDoors> | undefined;
    const viewingDoor = () => !!advanceDoor && live.current.garageMode === "interior" && live.current.interiorZone === "door-trim";

    function applyHighlights(selectionOnly = false) {
      framePrograms.invalidate();
      partViewDirty = true;
      updateMedia?.(live.current.fit);
      updateShift?.(live.current.fit);
      updateStorage?.(live.current.fit);
      trim?.update(live.current.fit);
      cluster?.update(live.current.fit);
      const doorView = viewingDoor();
      const cabinAll = !!advanceDoor && live.current.garageMode === "interior" && live.current.interiorZone === "all";
      invalidate();
      const { selected, selectedAsm: selAsm, linked, linkedAsm: linkedAsms, fit, garageMode, garageStructure, exteriorZone, lamp: region } = live.current;
      const mechanical=garageMode==="xray" && garageStructure==="mechanical";
      const showAll=garageMode==="xray" && garageStructure==="all";
      const mechanicalView = garageMode === "xray" && garageStructure !== "cooling";
      if (mechanicalView || (garageMode === "exterior" && exteriorZone === "all")) {
        fitExhaust?.(fit);
        fitRearHubs?.(fit, bodyWrap);
      }
      if (garageMode === "xray") {
        for (const apply of caseFits) apply(fit);
      }
      if (mechanicalView) {
        sizeBrakes?.(fit);
        fitServoVacuum?.(fit.version==="spyder");
        fitRearDrive?.(fit);
      }
      const units = garageMode === "xray" && garageStructure === "electronics";
      if (selectionOnly && selected && units) {
        const end = electronicEnd();
        if (framed !== end) frameWorld(worldRoot);
        framed = end;
      }
      const exterior = garageMode === "exterior" && exteriorZone;
      const frontSet = standardFront && exterior === "front-bumper" ? frontKeys(fit) : null;
      const shared = exterior === "all" ? sharedExteriorLayers() : [];
      const wholePart = selAsm === "body" && exterior === "all" && selected;
      const lamp = wholePart && lampRegions?.choices.has(selected) ? lampRegions : null;
      const previousFocus = lampFocus;
      lampFocus = lamp && region && /^(mount|hood|beam|turn|high|flash|vent|project|ballast|level|servo|lead)/.test(region) ? region : undefined;
      const isolated = wholePart && !linked?.size && !linkedAsms?.size;
      const sameFit = selectionOnly && lastFit === fit && lastZone === exterior;
      const empty = !selected && !selAsm && !linked?.size && !linkedAsms?.size;
      const bumper = standardFront && (frontSet || exterior === "rear-bumper");
      const bumperKey = bumper && (empty || (selAsm === "body" && !linked?.size && !linkedAsms?.size &&
        selected?.startsWith(frontSet ? frontPrefix : "Rear981__"))) ? selected ?? "" : undefined;
      const previous = lastBumper;
      const partial = sameFit && bumperKey !== undefined && previous !== undefined;
      lastBumper = bumperKey;
      lastZone = exterior;
      if (!partial) bumperGroups.clear();
      const prior = lastBody;
      const current = isolated && !lamp ? exteriorMeshes.get(rearBucket(selected)) :
        empty && exterior === "all" ? [] : undefined;
      const local = sameFit && isolated && lamp && lastLamp === selected && !!previousFocus === !!lampFocus;
      lastBody = current;
      lastLamp = isolated && lamp ? selected : null;
      lastFit = fit;
      const highlight = (o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const base = bases.get(mesh.uuid);
        if (!base) return;
        const body = standardFront && mesh.userData.assemblyId === "body";
        const front = body && exterior === "front-bumper";
        const airFrame = body && garageMode === "xray" && (garageStructure === "air" || showAll) &&
          isSideIntakeFrame(meshLabel(mesh));
        const electronics = body && !airFrame && (units || showAll);
        const whole = body && exterior === "all";
        if ((whole && shared.some(group => group.replaced.includes(mesh.name))) ||
            (body && garageMode === "interior" && isDoorPane(mesh.name))) {
          mesh.visible = false;
          markZonePick(mesh, false);
          return;
        }
        // The folded and raised roofs are two states, never two stacked hoods.
        if (body && mesh.name === foldedRoof) {
          mesh.visible = garageMode !== "exterior" && !(garageMode === "interior" &&
            (live.current.interiorZone === "liner" || selected === engineCarpet));
          if (!mesh.visible) markZonePick(mesh, false);
          else if (garageMode === "interior") markZonePick(mesh, live.current.interiorZone === "all");
        }
        if (mesh.userData.raisedLiner) {
          mesh.visible = garageMode === "exterior";
          markZonePick(mesh, false);
        }
        if (mesh.userData.badge && garageMode !== "interior") {
          mesh.visible = badgeVisible(mesh.name, fit);
          if (mesh.visible) mesh.userData.centerBadge?.(fit);
        }
        if (mesh.userData.wholeOnly) {
          mesh.visible = whole;
          if (whole) mesh.userData.foldDrive?.(fit.mirrorMode);
        }
        if(body && (mechanical || showAll) &&
            ((sizeBrakes && bodyFrontBrakes.has(mesh.name)) || (fitRearHubs && bodyRearBrakes.has(mesh.name))) &&
            layerEntries.get("pm-suspension")?.wrap.visible)mesh.visible=false;
        if (mesh.userData.axleBrace && garageMode === "xray" && layerEntries.get("pm-suspension")?.wrap.visible)
          mesh.visible = false;
        const unit = electronics && mesh.userData.lampControl;
        const hiddenPart = mesh.userData.lampService;
        if (mesh.userData.lampSeal || hiddenPart) {
          mesh.visible = !!(whole || unit) && lampRegionAvailable(hiddenPart ?? mesh.userData.lampSeal, fit);
          markZonePick(mesh, mesh.visible);
        }
        if (whole && (lampFocus || previousFocus)) shell(mesh, base, lampFocus && hiddenPart !== lampFocus ? 0.065 : null);
        if (whole && mesh.userData.coveredHandle) shell(mesh, base, fit.keyless && selected === mesh.userData.coveredHandle ? 0.08 : null);
        const target = mesh.userData.front981 as string | undefined;
        const key = target?.slice(frontPrefix.length);
        const coolerSupport = body && frontVersion === "spyder" && garageMode === "xray" &&
          (garageStructure === "cooling" || showAll) && (key === "radFrame" || key === "pivot");
        const aft = key?.startsWith("rear");
        const fan = key === "bayFanL" || key === "bayFanR";
        const electronic = key != null && (fan || aft || electronicKeys.has(key));
        const installedElectronic = (fan && whole) || (key === "accSensor" && fit.acc && (front || whole)) ||
          (front && (key === "sideBulb" || key === "sideSocket")) ||
          (mesh.userData.frontTip === true && fit.park && (front || (whole && key === "sensorInner")));
        const lampContext = electronics && (
          ((key === "drlL" || key === "drlR") && frontPartVisible(mesh, key, fit) && selected === frontPrefix + "drlModule" + key.slice(-1)) ||
          ((key === "repeaterL" || key === "repeaterR") &&
            (selected === frontPrefix + "sideBulb" || selected === frontPrefix + "sideSocket"))
        );
        const active = electronics ? electronic || !!unit : body && key != null && !!frontSet?.has(key);
        const rear = body && exterior === "rear-bumper";
        const rearName = rear ? rearKey(mesh.name, fit) : null;
        const raw = meshLabel(mesh);
        const cabinDoor = cabinAll && body && (mesh.userData.door981 || doorExterior(mesh.name) && mesh.name);
        const doorRef = cabinDoor ? allDoorOwner(raw,live.current.reviewedInterior.links,live.current.removedLinkIds) ?? cabinDoor :
          doorView && body && mesh.userData.door981;
        const owner = body ? centerOwner(raw,live.current.reviewedInterior.links,fit,live.current.removedLinkIds) :
          standardFront && mesh.userData.assemblyId==="pm-fuel" ? exhaustOwner(raw,live.current.reviewedInterior.links,live.current.removedLinkIds) : raw;
        const variant = body ? pocketVisible(raw,fit) ?? controlVisible(raw,fit) ?? stalkVisible(raw,fit) ?? pedalVisible(raw,fit) ??
          (mesh.userData.bankRoof ? fit.version !== "spyder" : undefined) ??
          mesh.userData.roofVisible?.(fit) ?? mesh.userData.mirrorVisible?.(fit) ?? mesh.userData.stalkVisible?.(fit) ?? mesh.userData.steerVisible?.(fit) : undefined;
        if (body && (mesh.userData.shiftPDK !== undefined || variant !== undefined)) {
          mesh.visible = variant ?? (mesh.userData.shiftPDK === (fit.version !== "spyder"));
          markZonePick(mesh, mesh.visible && garageMode === "interior" && (cabinAll || live.current.interiorZone === "console"));
        }
        mesh.userData.placeSwitch?.(!!fit.chrono);
        if (mesh.userData.chronoIndexCount) {
          mesh.geometry.setDrawRange(0,fit.chrono ? mesh.userData.chronoIndexCount : Infinity);
        }
        if (body && (owner === timer || mesh.userData.chronoSurround || mesh.userData.centerDetail)) {
          mesh.visible = owner === timer || mesh.userData.chronoSurround ? !!fit.chrono : !fit.chrono;
          markZonePick(mesh, mesh.visible && garageMode === "interior" && (cabinAll || live.current.interiorZone === "console"));
        }
        const floorMat = body && isFloorMat(raw);
        const trimVisible = body ? (flapOwner(raw) ? fit.version !== "spyder" : gpsVisible(raw,fit) ?? windVisible(raw,fit)) : undefined;
        if (trimVisible !== undefined || floorMat || (body && isFloorNet(raw))) {
          mesh.visible = trimVisible ?? (floorMat ? !!fit.floorMats : hasFloorNet(fit));
          markZonePick(mesh, mesh.visible && garageMode === "interior" && (cabinAll || live.current.interiorZone === "liner"));
        }
        const trimTint = body && (floorColour(raw,fit) ?? rearTrimColour(raw,fit));
        if (body && cabinBackdrop(raw)) markZonePick(mesh, false);
        const name = doorRef || (whole ? rearExteriorRef(meshLabel(mesh), fit) : rearName ?? (active && target ? target : owner));
        const grille = whole && !!mesh.userData.exteriorGrille;
        if (mesh.userData.frontBlank) {
          const back = mesh.userData.grilleBack;
          mesh.visible = units
            ? !!lampRegions?.choices.has(mesh.name) && lampRegionAvailable("ballastL",fit)
            : !front && !(whole && (back === "side" || back === "centre" && (frontVersion === "boxster" || fit.middle)));
          if (!mesh.visible) markZonePick(mesh, false);
        }
        const patch = mesh.userData.frontPatch as "washer" | "park" | undefined;
        if (patch) {
          mesh.visible = !fit[patch] || !(front || (whole && patch === "park"));
          if (whole && patch === "park") markZonePick(mesh, mesh.visible);
        }
        if (electronic) {
          mesh.visible = aft ? electronics && rearPark(fit) &&
            (fit.camera || key === "rearPdc" || key === "rearSeal") : installedElectronic || (electronics && (!key?.startsWith("drl") || frontPartVisible(mesh, key, fit)));
          markZonePick(mesh, electronics && mesh.visible);
        } else if (mesh.userData.frontSupplement) {
          const plate = key?.startsWith("plate");
          mesh.visible = coolerSupport || lampContext || ((grille || (front && !mesh.userData.underShield)) && frontPartVisible(mesh, key ?? "", fit) && (!plate || visiblePlate(fit, selected) === key));
          if (plate && mesh.visible) ensurePlate(mesh, store.plates);
          markZonePick(mesh, (active || grille) && mesh.visible);
        }
        if (front && !mesh.userData.frontSupplement && key?.startsWith("washer")) mesh.visible = fit.washer;
        let drlKeys: (string | null)[] | undefined;
        if (frontVersion === "boxster-sport" && lampRegions?.choices.has(mesh.name)) {
          if (front && hasFrontDrl(fit) && Array.isArray(mesh.material)) {
            drlKeys = mesh.userData.frontDrlKeys ??= mesh.material.map(mat => {
              const zone = lampRegions?.get(mat);
              const id = zone === "lowerL" ? "drlL" : zone === "lowerR" ? "drlR" : null;
              return id && frontKeys(fit).has(id) ? frontPrefix + id : null;
            });
          } else delete mesh.userData.frontDrlKeys;
        }
        if (!partial && bumper && body) {
          const group = rear ? rearName : drlKeys?.some(Boolean) ? "drl" : target;
          if (group) {
            const bucket = bumperGroups.get(group);
            if (bucket) bucket.push(mesh);
            else bumperGroups.set(group, [mesh]);
          }
        }
        if (front || electronics) markZonePick(mesh, (active || !!drlKeys?.some(Boolean)) && mesh.visible);
        // Restore the actual frame, not a second intake-layer copy.
        if (airFrame) {
          shell(mesh, base, null);
          markZonePick(mesh, mesh.visible);
        }
        const asmId = (mesh.userData?.assemblyId as string | undefined) ?? null;
        const isGhost = Boolean(mesh.userData?.ghost);
        const asmLinked = Boolean(asmId && linkedAsms?.has(asmId));
        const peer = whole ? exteriorPeer(name) : undefined;
        const isSel =
          (selected != null &&
            (name === selected || peer === selected) &&
            (!selAsm || asmId === selAsm)) ||
          (selected == null && selAsm != null && asmId === selAsm) ||
          (selected == null && !selAsm && asmLinked);
        if (rear) {
          markZonePick(mesh, !!rearName && mesh.visible);
          shell(mesh, base, !rearName ? 0.055 : selected?.startsWith("Rear981__") && !isSel ? 0.18 :
            !isSel && rearName.startsWith("Rear981__film") ? 0.16 : null, false);
        }
        if (mesh.userData.replacedDoorMesh) {
          mesh.visible = false;
          markZonePick(mesh, false);
          return;
        }
        if (mesh.userData.doorDetail) {
          mesh.visible = doorView || cabinAll || !!mesh.userData.hingeRef ||
            (garageMode === "interior" && mesh.userData.part === "striker");
          mesh.userData.doorPaint?.();
        }
        if (body && (doorView || cabinDoor || cabinAll && mesh.userData.doorRetired)) {
          if (mesh.userData.doorRetired) mesh.visible = false;
          if (doorRef) {
            mesh.visible = !mesh.userData.doorRetired && doorPartVisible(mesh.userData.door981 ?? doorRef, fit) &&
              (mesh.userData.spyderOnly === undefined || mesh.userData.spyderOnly === (fit.version === "spyder"));
            mesh.userData.foldDrive?.(fit.mirrorMode);
          }
          markZonePick(mesh, !!doorRef && mesh.visible);
          shell(mesh, base, doorRef ? null : 0.14);
        }
        if (mesh.userData.door981) {
          mesh.userData.finish981?.(doorView || cabinAll,fit);
          // Keep the trim in the opaque pass: its stacked surfaces must occlude one another.
          const reveal = !!doorRef && isSel && !doorOverlay(doorRef);
          mesh.renderOrder = reveal ? 5 : 0;
          for (const mat of materialsOf(mesh)) {
            mat.depthTest = !reveal;
            if (reveal) surface(mat, 1, true, false);
          }
        }
        if (garageMode === "xray" && fit.tpm) mesh.userData.fitTpm?.(sizeWheelsAndDiscs?.valveSeats, fit.tpmValve);
        const isLinked =
          (linked?.has(name) || (peer && linked?.has(peer))) || (asmLinked && !isSel);
        const mats = materialsOf(mesh);
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i] as THREE.MeshStandardMaterial;
          if (!mat) continue;
          if (!("emissive" in mat)) {
            if (front || electronics) surface(mat, electronics ? GARAGE_XRAY_BODY_OPACITY : base.opacity ?? 1,
              electronics || !!base.transparent, !electronics);
            continue;
          }
          const { map, transparent, vertexColors } = mat;
          const drlKey = drlKeys?.[i];
          const selectedPart = unit ? selected === frontPrefix + unit : drlKey ? selected === drlKey : isSel;
          if (!base.preserve && !isGhost) {
            mat.color.copy(base.color);
            mat.metalness = base.metalness;
            mat.roughness = base.roughness;
            mat.vertexColors = base.vertexColors;
          }
          if (mesh.userData.frontAxle) finishFrontAxle(mat,i,mesh,fit);
          if (standardFront && asmId && isExhaust(asmId,raw)) exhaustFinish(mat,raw,fit);
          if (mesh.userData.badge) {
            const gts = frontVersion === "boxster-sport" && fit.inlet === "011";
            if (selectedPart || gts || frontVersion === "spyder") paintTrim(mat, false, 0x141416, gts && fit.blackPack ? 0.16 : 0.46);
            else paintTrim(mat, false, 0xdde0e4, 0.29, 0.78);
          }
          if (mesh.userData.screenBand) mat.vertexColors = fit.glass === "567";
          if (mesh.userData.doorTrim) paintTrim(mat, false, fit.blackPack ? 0x101113 : 0x1a1a1a, fit.blackPack ? 0.18 : 0.57);
          if (mesh.userData.intakeBlade) paintTrim(mat, !fit.blackPack, 0x101113, 0.2);
          if (mesh.userData.rearSkirt) paintTrim(mat, frontVersion === "boxster-sport" && fit.inlet === "XAT", 0x222324, 0.62, 0);
          if (key && /^(upper|lower)[LR]$/.test(key)) {
            if (front || grille) {
              if (!("frontMap" in mat.userData)) mat.userData.frontMap = mat.map;
              paintTrim(mat, fit.blade === "008", 0x161719, 0.46);
            } else {
              if ("frontMap" in mat.userData) mat.map = mat.userData.frontMap;
              mat.color.copy(base.color);
              mat.roughness = base.roughness;
              mat.metalness = base.metalness;
            }
          }
          if (frontVersion === "boxster-sport" && key && /^(spoiler|spoilerTrim|centre|frame[LR]|insert[LR])$/.test(key)) {
            const painted = key === "spoiler" ? fit.paintedSpoiler : key === "spoilerTrim" && !fit.blackPack && fit.paintedTrim;
            const gloss = fit.blackPack && key !== "spoiler" && (!key.startsWith("insert") || fit.park);
            paintTrim(mat, painted, gloss ? 0x101113 : 0x191a1c, gloss ? 0.2 : 0.54);
          }
          if (front || electronics || coolerSupport || installedElectronic) {
            const contextOnly = !active && !installedElectronic && !drlKey;
            const dim = contextOnly || (selected?.startsWith(frontPrefix) && !selectedPart);
            mat.opacity = lampContext ? 0.14 : contextOnly ? (target && (front || coolerSupport) ? 0.12 : 0.055) : dim ? 0.18 : 1;
            const lens = mesh.userData.repeaterLens === true;
            const amber = frontVersion === "spyder" ? fit.spyderMarkerUS : fit.amberLens;
            if (mesh.userData.amberColor !== undefined) {
              if (amber) mat.color.setHex(mesh.userData.amberColor);
              else mat.color.copy(base.color);
            }
            if (lens && !dim) mat.opacity = amber ? 0.48 : 0.24;
            mat.transparent = Boolean(dim) || lens;
            mat.depthWrite = !dim && !lens;
          }
          if (mesh.userData.concealedCover || mesh.userData.underShield) {
            const reveal = selectedPart && whole && selected === name;
            mesh.renderOrder = reveal ? 1 : 0;
            mat.depthTest = !reveal;
            surface(mat, 1, reveal, !reveal);
          }
          if (body && raw===gpsRefs[3]) {
            const inLiner=garageMode==="interior" && (cabinAll || live.current.interiorZone==="liner");
            const reveal=inLiner && selected===raw && mesh.visible;
            mesh.renderOrder=reveal?5:0;
            mat.depthTest=!reveal;
            if(inLiner)surface(mat,1,reveal,!reveal);
          }
          if (trimTint) {
            mat.color.set(trimTint);
            trimFinish(raw,mat,fit,bases);
            if (mat instanceof THREE.MeshPhysicalMaterial) mat.sheenColor.copy(mat.color);
            if (mat.userData.garageInteriorSurface) mat.userData.garageInteriorSurface.hex = trimTint;
          }
          if (body && barShell(raw)) {
            const finish=barFinish(fit);
            if (finish==="547") paintTrim(mat,false,0xb5b7ba,.33,.76);
            else if (finish==="011" || finish==="089") paintTrim(mat,false,0x141416,.24);
            else paintTrim(mat,finish==="546",0x1a1a1c,.58,0);
            if (mat.userData.garageInteriorSurface) mat.userData.garageInteriorSurface.hex="#"+mat.color.getHexString();
          }
          if (floorMat) matFinish(raw,mat,fit);
          mesh.userData.mediaFinish?.(mat);
          mesh.userData.shiftFinish?.(mat,fit);
          mesh.userData.trimFinish?.(mat,fit,live.current.bodyPaint);
          mesh.userData.dashboardFinish?.(mat,fit);
          mesh.userData.controlFinish?.(mat);
          mesh.userData.clusterFinish?.(mat,fit);
          mesh.userData.steerFinish?.(mat,fit);
          mesh.userData.stalkFinish?.(mat,fit);
          mesh.userData.mirrorFinish?.(mat);
          mesh.userData.roofFinish?.(mat,fit);
          mesh.userData.storageFinish?.(mat,fit,live.current.bodyPaint);
          if (lamp && region ? lamp.get(mat) === region : selectedPart) {
            mat.emissive.setHex(0xb45028);
            mat.emissiveIntensity = doorOverlay(doorRef) ? 0.35 : hiddenPart ? 0.35 : isGhost ? 0.65 : 0.45;
          } else if (isLinked) {
            mat.emissive.setHex(0x3a6b4a);
            mat.emissiveIntensity = isGhost ? 0.35 : 0.22;
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
          if (mat.map !== map || mat.transparent !== transparent || mat.vertexColors !== vertexColors) mat.needsUpdate = true;
        }
      };
      if (partial) {
        const plates = visiblePlate(fit, previous) !== visiblePlate(fit, bumperKey);
        for (const [group, meshes] of bumperGroups) {
          if (!previous || !bumperKey || group === previous || group === bumperKey || group === "drl" ||
              (plates && group.startsWith(frontPrefix + "plate"))) meshes.forEach(highlight);
        }
        return;
      }
      if (sameFit && current && prior) {
        prior.forEach(highlight);
        if (current !== prior) current.forEach(highlight);
        return;
      }
      if (local) return lamp.meshes.forEach(highlight);
      worldRoot.traverse(highlight);
      applyFocusDim();
      syncCooling();
    }

    const layerEntries = new Map<string, LayerEntry>();
    let bodyWrap: THREE.Group | null = null;
    let sizeWheelsAndDiscs: ReturnType<typeof fitWheelSections> | undefined;
    let sizeBrakes:ReturnType<typeof prepareFrontAxle>;
    let fitFrontRims: (() => void) | undefined;
    let singleWrap: THREE.Group | null = null;
    let fitServoVacuum: ReturnType<typeof prepareFrontSystems>;
    let powercases: Promise<THREE.Group | null> | undefined;
    const caseFits: ((fit: FrontFit) => void)[] = [];
    let fitRearHubs: ReturnType<typeof prepareRearRunning>;
    let fitRearDrive: ReturnType<typeof prepareRearRunning>;
    let fitExhaust: ReturnType<typeof prepareRearExhaust>;
    const pdkFlow = createPdkFlow();
    let flowRoot: THREE.Group | null = null;

    function applyFocusDim(structureOverride?: GarageStructureId) {
      framePrograms.invalidate();
      const shared = live.current.garageMode === "exterior" && live.current.exteriorZone === "all"
        ? sharedExteriorLayers() : [];
      const selected = live.current.selected;
      const selAsm = live.current.selectedAsm;
      const structure = structureOverride ?? live.current.garageStructure;
      const engine107 = layerEntries.get("pm-engine");
      if (standardFront && engine107?.assembly.glbRel === "petka-models/merged/engine.glb" &&
          reconcileIntake107(engine107.wrap, live.current.fit))
        publishMeshes();
      const intake = layerEntries.get("pm-intake");
      if (standardFront && intake?.assembly.glbRel === "petka-models/merged/intake.glb" &&
          reconcileWaterHose(intake.wrap, layerEntries.get("pm-engine")?.wrap, live.current.fit))
        publishMeshes();
      const oil = layerEntries.get("pm-360-000");
      if (standardFront && oil?.assembly.glbRel === "petka-models/merged/oil-cooling.glb" &&
          reconcilePdkCooler(oil.wrap, layerEntries.get("pm-302-000")?.wrap, live.current.fit, layerEntries.get("pm-engine")?.wrap))
        publishMeshes();
      const panel=selAsm==="pm-fuel" && selected?.startsWith("Service981__fuelDistributor")
        ?selected.slice("Service981__fuelDistributor".length):null;
      const openPanel=panel!==null && !/^(Cover|Lower|Upper)$/.test(panel);
      const openGuide=panel==="" || /^Fuse2[0-5]$/.test(panel??"");
      const focusAsm =
        selAsm &&
        selAsm !== "body" &&
        layerEntries.has(selAsm) &&
        (Boolean(selected) || selAsm.startsWith("pm991-"))
          ? selAsm
          : null;
      for (const [id, entry] of layerEntries) {
        if (id === "pm-cooling" && standardFront && entry.assembly.glbRel === "petka-models/merged/cooling.glb" &&
            (live.current.garageMode === "exterior" || (live.current.garageMode === "xray" && structure === "cooling"))) continue;
        const sharedLayer = shared.find(group => group.id === id);
        if (sharedLayer) entry.wrap.visible = true;
        const layerStruct = entry.assembly.garageStructure ?? "mechanical";
        const {garageMode,fit,meshState}=live.current;
        const layer=meshState?.layers?.[meshStateLayerId(entry.assembly)];
        entry.wrap.traverse(o=>{
          if (!(o instanceof THREE.Mesh)) return;
          const name=meshLabel(o);
          const section=xrayMeshSection(id,name);
          const owner=section ?? layerStruct;
          if (o.userData.joinedInlet) {
            const reveal = !!sharedLayer && selAsm === id && selected === name;
            o.renderOrder = reveal ? 1 : 0;
            for (const mat of materialsOf(o)) mat.depthTest = !reveal;
          }
          if (sharedLayer) {
            o.visible = sharedLayer.meshes.includes(name);
            markZonePick(o, o.visible);
            if (o.visible) for (const mat of materialsOf(o)) surface(mat,1,!mat.depthTest,mat.depthTest);
            return;
          }
          if (garageMode==="xray" && !entry.assembly.interiorZone) {
            const scoped=!!section || structure==="cooling" || name.startsWith("RearBrake981__") || name.startsWith("RearSusp981__") || o.userData.frontAxle==="brake" || structure==="electronics";
            if (name==="Service981__fuelBatteryTray") {
              o.userData.fitBattery?.(fit.version==="spyder",live.current.batteryPr);
            } else if (name==="Service981__fuelBatteryFuseBox") {
              const open=selAsm===id && selected?.startsWith("Service981__fuelBatteryFuse");
              const groups=o.geometry.groups;
              o.geometry.setDrawRange(0,open?groups[groups.length-1].start:Infinity);
            }
            if (o.userData.orvrRoutes) {
              const route=o.geometry.groups[live.current.orvr ? 1 : 0];
              o.geometry.setDrawRange(route.start,route.count);
            }
            o.visible=!(id==="pm-engine" && isDrivePart(name) && fit.version==="spyder") &&
              pdkPartVisible(name,fit) && (!standardFront || serviceVisible(id,name,live.current.orvr,fit.version==="spyder",live.current.xyb,fit.pasm,fit)) &&
              !(openPanel && name==="Service981__fuelDistributorCover") &&
              !(openGuide && name==="Service981__fuelDistributorUpper") &&
              (id!=="pm-fuel" || exhaustVisible(name,fit)) &&
              (!scoped || structure==="all" || structure===owner) &&
              (structure==="all" || section===structure || (layer?.visible!==false && layer?.meshes?.[name]?.visible!==false)) &&
              !entry.assembly.hideInUnified?.includes(name) &&
              (id!=="pm-suspension" || (columnVisible(name,fit) && brakeVisible(name,fit) && axleLevelVisible(name,fit) && rearSuspensionVisible(name,fit)));
            if ((id === "pm-302-000" || id === "pm-engine") && structure === "cooling" && section === "cooling" && o.visible)
              pdkFlow.bind(o);
            markZonePick(o,entry.wrap.visible && o.visible ? undefined : false);
          }
          const dimmed=focusAsm ? id!==focusAsm || (structure!=="all" && owner!==structure) :
            (isFlowStructure(structure) || structure==="mechanical") && owner!==structure;
          for (const mat of materialsOf(o))
            if (mat) surface(mat,dimmed ? Math.min(mat.opacity ?? 1,0.22) : 1,dimmed,!dimmed);
        });
      }
      if (standardFront && bodyWrap && (shared.some(g => g.id === "pm-fuel") ||
          live.current.garageMode==="xray" && (structure==="mechanical" || structure==="all"))) {
        const fuel=layerEntries.get("pm-fuel");
        if (fuel?.assembly.glbRel==="petka-models/merged/fuel.glb") syncExhaustTip(bodyWrap,fuel.wrap,frontVersion);
      }
    }

    function syncCooling() {
      const entry = layerEntries.get("pm-cooling");
      if (!standardFront || entry?.assembly.glbRel !== "petka-models/merged/cooling.glb") return;
      const front = live.current.garageMode === "exterior" && live.current.exteriorZone === "front-bumper";
      const xray = live.current.garageMode === "xray";
      const focus = xray && live.current.garageStructure === "cooling";
      const all = xray && live.current.garageStructure === "all";
      const behindGrille = live.current.garageMode === "exterior" && live.current.exteriorZone === "all";
      const probe = xray && live.current.garageStructure === "electronics" && live.current.selected === frontPrefix + "temp";
      const ms = live.current.meshState?.layers;
      const state = ms?.[meshStateLayerId(entry.assembly)];
      entry.wrap.visible = (all || ms?.["pm-cooling"]?.visible !== false) &&
        (front || behindGrille || probe || (xray && live.current.garageStructure !== "electronics"));
      entry.wrap.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const key = o.userData.coolingKey as string | undefined;
        const sideIntake = behindGrille && !!key && /^(inlet|condenser|condenserSeal)[LR]$/.test(key);
        const name = meshLabel(o);
        const hose = lineMeshes["pm-cooling"].has(name);
        const vacuum = frontVacuumLines.has(name);
        o.visible = (!xray || all || (vacuum ? live.current.garageStructure === "vacuum" : focus || !hose)) &&
          (!o.userData.coolingInlet || o.userData.coolingInlet === live.current.fit.inlet) &&
          !(frontVersion === "spyder" && key === "middleMount") &&
          (!behindGrille || sideIntake || key === "middleCore" || key === "middleSeal") &&
          (!probe || key === "inletR") && (live.current.fit.middle || !key?.startsWith("middle")) &&
          (all || state?.meshes?.[name]?.visible !== false) && !entry.assembly.hideInUnified?.includes(name);
        if (focus && hose && o.visible) pdkFlow.bind(o);
        const supplement = o.name.startsWith("Cooling981__");
        markZonePick(o, entry.wrap.visible && o.visible && (focus ? !!key || hose : !front && !behindGrille && (!supplement || (all && !!key))));
        if (o.userData.coolingDatum && !o.material.vertexColors && o.geometry.hasAttribute("color")) {
          o.material.vertexColors = true;
          o.material.needsUpdate = true;
        }
        if (all && key && live.current.selected===frontPrefix+key) {
          for (const mat of materialsOf(o)) if (mat instanceof THREE.MeshStandardMaterial) {
            mat.emissive.setHex(0xb45028);
            mat.emissiveIntensity=0.65;
          }
        }
        if (!focus && !front && !probe && !(behindGrille && o.visible)) return;
        const selected = live.current.selected;
        const hit = focus && (key ? selected === frontPrefix + key :
          hose && live.current.selectedAsm === "pm-cooling" && selected === name);
        const alpha = probe ? 0.17 : behindGrille ? 1 : front ? (supplement ? 0.28 : 0.14)
          : hit ? 1 : (!key && !hose) || selected?.startsWith(frontPrefix) ? 0.16 : 1;
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          surface(mat, alpha, alpha < 1, alpha === 1);
          if ((key?.startsWith("condenser") || key === "middleCore" || key === "middleSeal") && mat.color) {
            const color = bases.get(o.uuid)?.color;
            if (color) mat.color.copy(color).multiplyScalar(behindGrille ? (sideIntake ? 0.26 : 0.12) : 1);
          }
          if (mat.emissive) {
            mat.emissive.setHex(hit ? 0xb45028 : 0);
            mat.emissiveIntensity = hit ? 0.65 : 0;
          }
        }
      });
    }

    function reapplyTransforms(
      preview: Readonly<Record<string, XrayTransform>> | null | undefined,
      meshState?: XrayMeshState | null,
    ) {
      if (gizmoDragging) return;
      invalidate();
      const ms = meshState ?? live.current.meshState;
      for (const [id, entry] of layerEntries) {
        const t = preview?.[id] ?? entry.assembly.transform;
        const targets = entry.sides?.length ? entry.sides : [entry.wrap];
        for (const target of targets) {
          if (restoreBasePlacement(target)) {
            applyManualTransform(target, t);
            if (id === "susp") {
              applyManualTransform(target, preview?.driveline ?? null);
            }
          } else {
            resetLocalTransform(target);
            const side = (target.userData.placementSide as -1 | 0 | 1) ?? 0;
            placeAssembly(
              target,
              { ...entry.assembly, transform: t },
              side,
            );
            if (id === "susp") {
              applyManualTransform(target, preview?.driveline ?? null);
            }
          }
        }
        applyMeshStateToWrap(
          entry.wrap,
          meshStateLayerId(entry.assembly),
          ms,
          entry.assembly.hideInUnified || [],
          entry.assembly.id,
        );
        if (entry.assembly.id==="pm-suspension" || entry.assembly.id==="pm-807-000" || entry.assembly.id==="pm-807-005") setGroupPick(entry.wrap,entry.wrap.visible);
      }
      if (bodyWrap) {
        resetLocalTransform(bodyWrap);
        applyManualTransform(
          bodyWrap,
          preview?.body ?? runtimeRef.current?.ghostBodyTf ?? null,
        );
        if (ghostBody?.rel !== CARRERA_991_BODY_REL) {
          applyMeshStateToWrap(bodyWrap, "body", ms, []);
        }
        fitFrontRims?.();
        if (standardFront) applyHighlights();
      }
      if (singleWrap && singleAssetId) {
        if (!restoreBasePlacement(singleWrap)) {
          resetLocalTransform(singleWrap);
        }
        applyManualTransform(singleWrap, preview?.[singleAssetId] ?? null);
        applyMeshStateToWrap(singleWrap, singleAssetId, ms, []);
      }
    }

    function frameLook(target: THREE.Vector3Tuple, eye: THREE.Vector3Tuple, near = 0.05, far = 80) {
      controls.target.fromArray(target);
      camera.position.fromArray(eye);
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
      controls.update();
      invalidate();
    }

    /** 车库透视：车身幽灵半透（seed opacity=1 是外观实色，不能直接用）。 */
    const GARAGE_XRAY_BODY_OPACITY = 0.14;

    function setGroupPick(root: THREE.Object3D, enabled: boolean) {
      root.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        if (o.userData.luggageFitting || o.userData.axleLevel) {
          const saved=live.current.meshState?.layers?.[o.userData.assemblyId]?.meshes?.[o.name];
          const visible=o.userData.axleLevel ? axleLevelVisible : luggageFittingVisible;
          o.visible=saved?.visible!==false && visible(o.name,live.current.fit);
          markZonePick(o,enabled && o.visible ? undefined : false);
        } else markZonePick(o, enabled ? undefined : false);
      });
    }

    let lining: ReturnType<typeof rearLining>;
    let rearUnits: ReturnType<typeof rearElectrics>, cameraPort: ReturnType<typeof rearCameraPort>;
    let framed = "all", inExterior = false;
    function applyGarageVisibility(
      mode: GarageViewMode,
      structure: GarageStructureId,
      extZoneId: ExteriorZoneId = "all",
      intZoneId: InteriorZoneId = "all",
    ) {
      framePrograms.invalidate();
      invalidate();
      partViewDirty = true;
      const xrayOn = mode === "xray";
      const intZone =
        INTERIOR_ZONES.find((z) => z.id === intZoneId) ?? INTERIOR_ZONES[0];

      if (bodyWrap) {
        sizeWheelsAndDiscs?.(live.current.fit);
        const showLining = standardFront && mode === "exterior" && extZoneId === "rear-bumper";
        if (showLining && !lining) {
          lining = rearLining(bodyWrap, frontVersion);
          if (lining) shadeLoadedModel(lining.group, bases);
        }
        lining?.show(showLining, live.current.fit);
        const showUnits = standardFront && xrayOn && structure === "electronics" && rearPark(live.current.fit);
        if (showUnits && !rearUnits) {
          rearUnits = rearElectrics(bodyWrap, frontVersion === "boxster-sport");
          if (rearUnits) shadeLoadedModel(rearUnits.group, bases);
        }
        rearUnits?.show(showUnits);
        const port = (showLining || showUnits) && rearCamera(live.current.fit);
        if (port && !cameraPort) cameraPort = rearCameraPort(bodyWrap);
        cameraPort?.(port);
        const sportFocus = extZoneId === "front-bumper" && frontVersion === "boxster-sport";
        const checkDrl = (mode === "exterior" && (extZoneId === "all" || sportFocus)) ||
          (xrayOn && structure === "electronics" && frontVersion === "boxster-sport");
        const originalDrl = !(mode === "exterior" && frontVersion === "spyder") &&
          !(xrayOn && structure === "electronics" && frontVersion !== "boxster-sport");
        for (const apply of rearFinishes) apply(live.current.fit);
        lampRegions?.showLamps(originalDrl && (!checkDrl || hasFrontDrl(live.current.fit)), live.current.fit);
        bodyWrap.visible = true;
        const focusedBody = showLining || (standardFront && (
          (mode === "exterior" && extZoneId === "front-bumper") || (xrayOn && structure === "electronics")
        ));
        bodyWrap.traverse(o => {
          if (!(o instanceof THREE.Mesh)) return;
          o.visible = true;
          if (focusedBody) return;
          shell(o, bases.get(o.uuid), xrayOn ? GARAGE_XRAY_BODY_OPACITY : null);
          markZonePick(o, xrayOn ? false : undefined);
        });
        if (mode === "interior") applyInteriorZoneFocus(bodyWrap, intZone, bases, live.current.reviewedInterior.links);
      }
      const custom = standardFront && bodyWrap;
      if (custom) {
        const focused = (mode === "exterior" && extZoneId === "front-bumper") ||
          (mode === "xray" && structure === "electronics");
        const view = xrayOn && structure === "electronics" ? electronicEnd() : focused ? "front" : mode === "exterior" && extZoneId === "rear-bumper" ? "rear" : "all";
        // A bumper is a visibility filter. Keep the orbit pivot, eye and
        // projection intact when switching ends or clearing the filter.
        if (view !== framed && !(mode === "exterior" && inExterior)) frameWorld(worldRoot);
        inExterior = mode === "exterior";
        framed = view;
      }
      for (const entry of layerEntries.values()) {
        const iz = interiorTab(entry.assembly.interiorZone);
        const biwHidden = live.current.hideBiw && entry.assembly.garageStructure === "biw";
        entry.wrap.visible = xrayOn ? !iz && !biwHidden && (structure !== "electronics" || electronicMeshAssemblies.has(entry.assembly.id)) &&
          (structure !== "cooling" || coolingMeshAssemblies.has(entry.assembly.id))
          : mode === "interior" && !!iz && (intZoneId === "all" || intZoneId === iz);
        setGroupPick(entry.wrap, entry.wrap.visible);
      }
      if (custom) applyHighlights();
      else if (xrayOn) applyFocusDim(structure);
      if (flowRoot) {
        const showFlows = xrayOn && structure !== "mechanical" && structure !== "electronics";
        flowRoot.visible = showFlows;
        for (const child of flowRoot.children) {
          const fl = child.userData.flowLayer as string;
          child.visible =
            showFlows && (structure === "all" || structure === fl || (structure === "cooling" && fl === "lines"));
        }
        setGroupPick(flowRoot, showFlows);
      }
      applySoftTopVisibility(worldRoot, live.current.hideSoftTop);
    }


    async function addMechLayer(layer: XrayAssembly) {
      if (layerEntries.has(layer.id)) return;
      let glbScene: THREE.Group;
      const drive = standardFront && layer.id==="pm-302-000" && layer.glbRel==="petka-models/merged/driveline.glb";
      const block = standardFront && layer.id==="pm-engine" && layer.glbRel==="petka-models/merged/engine.glb";
      const serviceLayer = standardFront && (layer.glbRel === "petka-models/merged/fuel.glb" ||
        layer.glbRel === "petka-models/201-020.glb" || layer.glbRel === "petka-models/604-000.glb");
      try {
        glbScene = await store.load(layer.glbRel, drive || serviceLayer || layer.id === "pm-suspension" || layer.id === "pm-cooling" || layer.interiorZone === "liner");
      } catch (e) {
        if (!disposed) console.error("glb_load_fail", layer.id, layer.glbRel, e);
        return;
      }
      if (disposed) return disposeObject(glbScene);
      // Locator and its tune window use the same 981 intake meshes and state keys.
      const intakeLayer = (!garageUnified || standardFront) && layer.id === "pm-intake" &&
        layer.glbRel === "petka-models/merged/intake.glb";
      const scoop = intakeLayer ? await store.load(scoop13Url, false).catch(error => {
        console.warn("scoop13_load_fail", error);
        return null;
      }) : null;
      if (disposed) return disposeObject(glbScene);
      const airbox = scoop ? await store.load(airbox106Url, false).catch(error => {
        console.warn("airbox106_load_fail", error);
        return null;
      }) : null;
      if (disposed) return disposeObject(glbScene);
      if (drive || block) {
        const mesh = glbScene.getObjectByName(block ? "tripo_part_20" : "tripo_part_18");
        if (mesh instanceof THREE.Mesh && mesh.geometry.attributes.position.count === (block ? 904042 : 47299)) {
          const shells = await (powercases ??= store.load(powercaseUrl, false).catch(error => {
            console.warn("powercase_load_fail", error);
            return null;
          }));
          if (disposed) return disposeObject(glbScene);
          const replacement = shells?.getObjectByName(mesh.name);
          if (shells && replacement instanceof THREE.Mesh) {
            const original = mesh.geometry;
            const guide = block ? installAccessoryDrive(mesh, replacement.geometry) : undefined;
            if (guide) {
              const intake = await store.load(intake107Url, false).catch(error => {
                console.warn("intake_107_load_fail", error);
                return null;
              });
              if (disposed) return disposeObject(glbScene);
              if (intake && !fitIntake107(guide, intake)) console.warn("intake_107_incomplete");
            }
            const apply = drive ? preparePdkParts(mesh, shells) : (fit: FrontFit) => {
              if (guide) for (const part of guide.parts) part.visible = fit.version !== "spyder";
              const target = fit.version === "spyder" ? original : (guide?.block ?? replacement.geometry);
              if (target === mesh.geometry) return;
              mesh.geometry.dispose();
              mesh.geometry = target;
            };
            if (apply) {
              caseFits.push(apply);
              apply(live.current.fit);
            }
          }
        }
      }
      if (drive) fitRearDrive=prepareRearRunning(glbScene,true,live.current.fit);
      if (serviceLayer) {
        const update=prepareFrontSystems(glbScene,layer.id,live.current.fit.version==="spyder");
        if (update) fitServoVacuum=update;
      }
      if (serviceLayer && layer.id==="pm-fuel") {
        const {fit,reviewedInterior,removedLinkIds,meshState}=live.current;
        const id="mesh:pm-fuel:tripo_part_10";
        const linked=reviewedInterior.links.some(link=>link.id===id)||!!removedLinkIds?.includes(id);
        fitExhaust=prepareRearExhaust(glbScene,fit,linked,meshState?.layers[layer.id]?.meshes.tripo_part_10);
      }
      if (standardFront && layer.id === "pm-suspension" && layer.glbRel === "petka-models/merged/suspension.glb") {
        const [carrierScene, radiusScene, toeScene, lowerScene, plateScene, diagonalScene, veeScene, crossmemberScene, sideMemberScene, stabilizerScene] = await Promise.all([
          store.load(rearCarrierUrl, false).catch(error => {
            console.warn("rear_carrier_load_fail", error);
            return null;
          }),
          store.load(rearRadiusUrl, false).catch(error => {
            console.warn("rear_radius_load_fail", error);
            return undefined;
          }),
          store.load(rearToeUrl, false).catch(error => {
            console.warn("rear_toe_load_fail", error);
            return undefined;
          }),
          store.load(rearLowerUrl, false).catch(error => {
            console.warn("rear_lower_load_fail", error);
            return undefined;
          }),
          store.load(rearPlateUrl, false).catch(error => {
            console.warn("rear_plate_load_fail", error);
            return undefined;
          }),
          store.load(rearDiagonalUrl, false).catch(error => {
            console.warn("rear_diagonal_load_fail", error);
            return undefined;
          }),
          store.load(rearVeeUrl, false).catch(error => {
            console.warn("rear_vee_load_fail", error);
            return undefined;
          }),
          store.load(rearCrossmemberUrl, false).catch(error => {
            console.warn("rear_crossmember_load_fail", error);
            return undefined;
          }),
          store.load(rearSideMemberUrl, false).catch(error => {
            console.warn("rear_side_member_load_fail", error);
            return undefined;
          }),
          store.load(rearStabilizerUrl, false).catch(error => {
            console.warn("rear_stabilizer_load_fail", error);
            return undefined;
          }),
        ]);
        if (disposed) return disposeObject(glbScene);
        const carrier = carrierScene?.getObjectByName("RearCarrier981__casting");
        sizeBrakes=prepareFrontAxle(glbScene,live.current.fit);
        fitRearHubs=prepareRearRunning(glbScene,false,live.current.fit,
          carrier instanceof THREE.Mesh ? carrier.geometry : undefined, radiusScene, toeScene, lowerScene, plateScene, diagonalScene, veeScene, crossmemberScene, sideMemberScene, stabilizerScene);
      }
      if (standardFront && layer.id === "pm-cooling" && layer.glbRel === "petka-models/merged/cooling.glb")
        prepareCooling(glbScene, frontVersion);
      if (layer.interiorZone === "liner") rebuildLuggage(glbScene, layer.id, standardFront);
      if (garageUnified && standardFront && !layer.interiorZone) {
        removeUnnamedXrayMeshes(glbScene, layer, live.current.reviewedInterior.links);
      }
      shadeLoadedModel(glbScene, bases);
      applyGlassMaterials(glbScene, bases);
      const preview = live.current.preview;
      const t = preview?.[layer.id] ?? layer.transform;
      const parent = new THREE.Group();
      parent.name = `assembly:${layer.id}`;
      parent.userData.assemblyId = layer.id;

      const sides: THREE.Group[] = [];
      const sideList: (-1 | 0 | 1)[] = layer.bilateral ? [-1, 1] : [0];
      for (const side of sideList) {
        const piece = side === 1 ? glbScene.clone(true) : glbScene;
        if (side === 1) shadeLoadedModel(piece, bases);
        const wrap = new THREE.Group();
        wrap.name = side === 0 ? parent.name : parent.name + (side < 0 ? ":L" : ":R");
        wrap.userData.assemblyId = layer.id;
        wrap.userData.placementSide = side;
        wrap.add(piece);
        placeAssembly(wrap, { ...layer, transform: t }, side);
        if (garageUnified && intakeLayer) alignIntake981(piece);
        if (standardFront && frontVersion !== "spyder")
          placePowertrain981(piece, layer.id, layer.glbRel);
        if (scoop) {
          mountSideDucts(piece, scoop);
          if (garageUnified && bodyWrap) joinSideDucts(bodyWrap, piece);
          if (airbox) mountAirboxes(piece, airbox);
          for (const side of ["L","R"]) {
            const duct = piece.getObjectByName("Air106__Scoop"+side);
            if (duct) shadeLoadedModel(duct, bases);
            const housing = piece.getObjectByName("Air106__Box"+side);
            if (housing) shadeLoadedModel(housing, bases);
          }
        }
        piece.traverse(o => bindAssembly(o, layer.id));
        if (layer.id === "susp") {
          applyManualTransform(wrap, preview?.driveline ?? null);
        }
        parent.add(wrap);
        sides.push(wrap);
      }

      applyMeshStateToWrap(
        parent,
        meshStateLayerId(layer),
        live.current.meshState,
        layer.hideInUnified || [],
        layer.id,
      );
      if (layer.id === "interior") {
        applyInteriorLeatherTint(parent, live.current.interior, bases, live.current.reviewedInterior);
      }
      applyReviewedXrayMaterials(parent, live.current.reviewedInterior.links, bases);
      layerEntries.set(layer.id, { wrap: parent, assembly: layer, sides });
      worldRoot.add(parent);
      partViewDirty = true;
      if (garageUnified && live.current.garageMode !== "xray") {
        parent.visible = false;
        setGroupPick(parent, false);
      } else invalidate();
    }

    function collectNames(root: THREE.Object3D, excludeCooling = false): string[] {
      const names = new Set<string>();
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || mesh.userData.bankRoof || mesh.userData.roofVisible || mesh.userData.mirrorVisible || mesh.userData.stalkVisible || mesh.userData.steerVisible || mesh.userData.shiftPDK || mesh.userData.centerDetail || mesh.userData.doorDetail || mesh.userData.raisedLiner || mesh.name.startsWith("Rear981__") || mesh.name.startsWith("RearElectrics__")) return;
        if (!excludeCooling || !mesh.name.startsWith("Cooling981__")) {
          names.add(meshLabel(mesh));
        }
      });
      return [...names].sort();
    }

    let sharedCache: ReturnType<typeof sharedRear> = [];
    let sharedLayerCount = -1;
    function sharedExteriorLayers() {
      if (!standardFront || !bodyWrap) return [];
      if (layerEntries.size === sharedLayerCount) return sharedCache;
      sharedLayerCount = layerEntries.size;
      const body = bodyWrap;
      return sharedCache = sharedRear(frontVersion).filter(group => {
        const entry = layerEntries.get(group.id);
        if (!entry) return false;
        if (group.id === "pm-intake")
          return group.meshes.every(n => entry.wrap.getObjectByName(n)?.userData.joinedInlet);
        if (!(group.id === "pm-fuel" ? fitExhaust : fitRearHubs)) return false;
        const donor = body.getObjectByName(group.replaced[0]);
        if (!(donor instanceof THREE.Mesh)) return false;
        if (group.id === "pm-fuel" ? !donor.geometry.index : !donor.userData.axleBrace) return false;
        return group.meshes.every(n => entry.wrap.getObjectByName(n) instanceof THREE.Mesh);
      });
    }

    function publishMeshes() {
      const byAsm: Record<string, string[]> = {};
      for (const [id, entry] of layerEntries) {
        byAsm[id] = collectNames(entry.wrap, true);
      }
      if (bodyWrap) {
        const replaced = new Set(sharedExteriorLayers().flatMap(g => g.replaced));
        byAsm.body = collectNames(bodyWrap).filter(n => !replaced.has(n));
      }
      if (!disposed) live.current.meshesReady?.(byAsm, rearLampLenses, lampRegions?.choices);
    }

    async function loadGarageMech(progress: boolean) {
      const body = garageUnified && bodyWrap ? 1 : 0;
      const total = present.length + body;
      let done = body;
      let deadline = performance.now() + 12;
      if (progress && !body) setLoadProgress({ done, total });
      for (const layer of present) {
        if (disposed) return;
        await addMechLayer(layer);
        if (disposed) return;
        if (progress) setLoadProgress({ done: ++done, total });
        if (performance.now() >= deadline && layer !== present[present.length - 1]) {
          await new Promise(r => setTimeout(r, 0));
          deadline = performance.now() + 12;
        }
      }
      if (disposed || !progress) return;

      if (garageFlows?.length && !flowRoot) {
        flowRoot = buildFlowRoot(garageFlows);
        worldRoot.add(flowRoot);
      }

      publishMeshes();
      if (!garageUnified) frameWorld(worldRoot);
      if (!standardFront || !bodyWrap) applyHighlights();
      applyGarageVisibility(
        live.current.garageMode ?? "xray",
        live.current.garageStructure,
        live.current.exteriorZone,
        live.current.interiorZone,
      );
    }

    function attachGizmo(
      assemblyId: string | null,
      meshName: string | null,
      mode: GizmoMode,
    ) {
      if (transformControls.enabled || live.current.gizmoConfig.enabled || worldAxes.visible) invalidate();
      transformControls.detach();
      transformControls.enabled = false;
      gizmoAssembly = null;
      gizmoMesh = null;
      if (!live.current.gizmoConfig.enabled || !assemblyId) {
        worldAxes.visible = false;
        return;
      }
      worldAxes.visible = true;

      let target: THREE.Object3D | null = null;
      if (singleWrap && singleAssetId && assemblyId === singleAssetId) {
        target = meshName
          ? findMeshByName(singleWrap, meshName)
          : singleWrap;
      } else if (assemblyId === "body" && bodyWrap) {
        target = meshName ? findMeshByName(bodyWrap, meshName) : bodyWrap;
        if (target === bodyWrap && !bodyWrap.userData.basePlacement) {
          bodyWrap.userData.basePlacement = {
            position: new THREE.Vector3(0, 0, 0),
            rotation: new THREE.Euler(0, 0, 0),
            scale: new THREE.Vector3(1, 1, 1),
          };
        }
      } else {
        const entry = layerEntries.get(assemblyId);
        if (entry) {
          const side0 = entry.sides?.[0] ?? entry.wrap;
          target = meshName ? findMeshByName(entry.wrap, meshName) : side0;
        }
      }
      if (!target) return;
      transformControls.setMode(mode);
      transformControls.attach(target);
      transformControls.enabled = true;
      gizmoAssembly = assemblyId;
      gizmoMesh = meshName;
    }

    let partViewDirty = false;
    let filtered: ReturnType<typeof filterXrayParts> | undefined;
    let framedPart: string | null = null;
    let priorView: { target: THREE.Vector3; eye: THREE.Vector3; near: number; far: number } | undefined;

    function refreshPartView() {
      framePrograms.invalidate();
      partViewDirty = false;
      filtered?.restore();
      const { partView, garageMode, reviewedInterior, removedLinkIds } = live.current;
      filtered = garageMode === "xray" && partView ? filterXrayParts(worldRoot, partView, o => {
        const asm = o.userData.assemblyId;
        const name = meshLabel(o);
        const owner = asm === "pm-fuel" ? exhaustOwner(name, reviewedInterior.links, removedLinkIds) : name;
        return `mesh:${asm}:${owner}`;
      }) : undefined;
      const only = filtered && !filtered.bounds.isEmpty() ? partView?.only ?? null : null;
      if (framedPart === only) return;
      framedPart = only;
      if (only && filtered) {
        priorView ??= { target: controls.target.clone(), eye: camera.position.clone(), near: camera.near, far: camera.far };
        const sphere = filtered.bounds.getBoundingSphere(new THREE.Sphere());
        const halfFov = THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2;
        const limit = Math.atan(Math.tan(halfFov) * Math.min(1, camera.aspect));
        const dist = 1.12 * Math.max(sphere.radius, 0.001) / Math.sin(limit);
        const direction = camera.position.clone().sub(controls.target).normalize();
        // Avoid edge-on plates and end-on rods without changing the model.
        const size = filtered.bounds.getSize(new THREE.Vector3());
        const [thin, next, long] = (["x", "y", "z"] as const).slice().sort((a, b) => size[a] - size[b]);
        const edgeOn = size[thin] < size[next] / 3 && Math.abs(direction[thin]) < 0.45;
        const endOn = size[long] > 1.65 * size[next] && Math.abs(direction[long]) > 0.82;
        if (edgeOn || endOn) {
          direction[thin] = direction[thin] < 0 ? -1.6 : 1.6;
        }
        const eye = direction.setLength(dist).add(sphere.center);
        frameLook(sphere.center.toArray(), eye.toArray(), dist / 200, dist * 40);
      } else if (priorView) {
        frameLook(priorView.target.toArray(), priorView.eye.toArray(), priorView.near, priorView.far);
        priorView = undefined;
      }
    }

    function applyViewPreset(id: ViewPresetId) {
      const box = framedPart && filtered ? filtered.bounds : new THREE.Box3().setFromObject(worldRoot);
      const center = box.isEmpty()
        ? new THREE.Vector3(0, 0.2, 0)
        : box.getCenter(new THREE.Vector3());
      const size = box.isEmpty()
        ? new THREE.Vector3(2, 1, 4)
        : box.getSize(new THREE.Vector3());
      const dist = Math.max(size.x, size.y, size.z, framedPart ? 0.001 : 0.5) * 1.6;
      const offsets = {
        front: [0,0,dist], back: [0,0,-dist], left: [-dist,0,0], right: [dist,0,0],
        top: [0,dist,0.01], bottom: [0,-dist,0.01], iso: [dist*0.75,dist*0.55,dist*0.85],
      };
      const [x,y,z] = offsets[id];
      frameLook(center.toArray(), [center.x+x,center.y+y,center.z+z], dist/200, dist*40);
    }

    transformControls.addEventListener("dragging-changed", (event) => {
      const dragging = Boolean(event.value);
      gizmoDragging = dragging;
      controls.enabled = !dragging;
      if (!dragging && gizmoAssembly) {
        reapplyTransforms(live.current.preview, live.current.meshState);
        attachGizmo(
          gizmoAssembly,
          gizmoMesh,
          transformControls.mode as GizmoMode,
        );
      }
    });

    runtimeRef.current = {
      pickRoot: worldRoot,
      bases,
      applyHighlights,
      refreshPartView,
      layerEntries,
      bodyWrap: null,
      invalidate,
      ghostBodyTf: ghostBody?.transform ?? null,
      reapplyTransforms,
      applyGarageVisibility,
      frameLook,
      cabinFill,
      attachGizmo,
      applyViewPreset,
      gizmoDragging: () => gizmoDragging,
    };

    let raf = 0, visible = false, lost = renderer.getContext().isContextLost();
    const previousEye = new THREE.Vector3(), previousTarget = new THREE.Vector3();
    function invalidate() {
      if (!disposed && visible && !lost && !raf) raf = requestAnimationFrame(tick);
    }
    function stopDrawing() {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function tick() {
      raf = 0;
      if (disposed || !visible || lost) return;
      if (partViewDirty) refreshPartView();
      if (advanceDoor?.(viewingDoor(), performance.now())) invalidate();
      previousEye.copy(camera.position);
      previousTarget.copy(controls.target);
      controls.update();
      const motion = Math.max(previousEye.distanceToSquared(camera.position), previousTarget.distanceToSquared(controls.target));
      if (motion > camera.position.distanceToSquared(controls.target) * 1e-10) invalidate();
      else if (motion > 1e-24) {
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = true;
      }
      if (!framePrograms.ready()) {
        invalidate();
        return;
      }
      const showLiquid = live.current.garageMode === "xray" && live.current.garageStructure === "cooling" &&
        (layerEntries.get("pm-302-000")?.wrap.visible === true || layerEntries.get("pm-engine")?.wrap.visible === true ||
          layerEntries.get("pm-cooling")?.wrap.visible === true);
      if (pdkFlow.advance(showLiquid, performance.now())) invalidate();
      renderer.render(scene, camera);
      const overlay = viewingDoor() && doorOverlay(live.current.selected);
      if (overlay) {
        // Reveal the assembly through the body, but retain depth among its own inserts.
        const { background } = scene, mask = camera.layers.mask, clear = renderer.autoClear;
        try {
          renderer.autoClear = false;
          scene.background = null;
          camera.layers.set(overlay);
          renderer.clearDepth();
          renderer.render(scene, camera);
        } finally {
          camera.layers.mask = mask;
          scene.background = background;
          renderer.autoClear = clear;
        }
      }
      if (bodyWrap) store.release();
    }
    controls.addEventListener("change", invalidate);
    controls.addEventListener("end", invalidate);
    transformControls.addEventListener("change", invalidate);
    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      visible = !disposed && !document.hidden && w > 0 && h > 0;
      if (!visible) return stopDrawing();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      invalidate();
    };
    resize();
    document.addEventListener("visibilitychange", resize);
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    function frameWorld(root: THREE.Object3D) {
      const end = standardFront && live.current.garageMode === "xray" && live.current.garageStructure === "electronics" && electronicEnd();
      if (end === "bayFanL" || end === "bayFanR") {
        const sign = end === "bayFanL" ? 1 : -1;
        const seated = bodyWrap?.getObjectByName(frontPrefix + end)?.userData.seated13;
        frameLook(seated ? [sign*.498,.468,-.694] : [sign*.51,.448,-.681], [sign*.135,.55,-.6]);
        return;
      }
      if (end === "camera") {
        frameLook([.07,.523,-2.09], [.105,.427,-2.39]);
        return;
      }
      if (end === "rear" || (standardFront && live.current.garageMode === "exterior" && live.current.exteriorZone === "rear-bumper")) {
        const d = Math.max(1.81, 2.76 / camera.aspect);
        frameLook([0, 0.4, -1.96], [0, 0.4 + 0.16 * d, -1.96 - d]);
        return;
      }
      if (standardFront && (
        (live.current.garageMode === "exterior" && live.current.exteriorZone === "front-bumper") ||
        (live.current.garageMode === "xray" && live.current.garageStructure === "electronics")
      )) {
        const distance = Math.max(1.81, 2.76 / camera.aspect);
        frameLook([0, 0.33, 1.96], [0.32 * distance, 0.33 + 0.19 * distance, 1.96 + distance]);
        return;
      }
      const box = new THREE.Box3().setFromObject(garageUnified && bodyWrap ? bodyWrap : root);
      if (box.isEmpty()) return;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const framing = garageUnified ? 0.7 : 1;
      frameLook(center.toArray(), [
        center.x + maxDim * 1.1 * framing,
        center.y + maxDim * 0.7 * framing,
        center.z + maxDim * 1.3 * framing,
      ], maxDim / 200, maxDim * 50);
    }

    /** 左键拖动轨道后松手会冒泡 click；用位移阈值区分单击点选 */
    const PICK_DRAG_PX = 5;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerDragged = false;

    function onPointerDown(ev: PointerEvent) {
      if (ev.button !== 0) return;
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
      pointerDragged = false;
    }

    function onPointerMove(ev: PointerEvent) {
      if ((ev.buttons & 1) === 0) return;
      const dx = ev.clientX - pointerDownX;
      const dy = ev.clientY - pointerDownY;
      if (dx * dx + dy * dy > PICK_DRAG_PX * PICK_DRAG_PX) {
        pointerDragged = true;
      }
    }

    function onClick(ev: MouseEvent) {
      if (pointerDragged) {
        pointerDragged = false;
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const mode = live.current.garageMode;
      const shared = mode === "exterior" && live.current.exteriorZone === "all" ? sharedExteriorLayers() : [];
      const sharedMesh = (o: THREE.Object3D) => shared.some(g => g.id === o.userData.assemblyId && g.meshes.includes(o.name));
      const hits: THREE.Intersection[] = [];
      worldRoot.traverseVisible(o => {
        if (!(o instanceof THREE.Mesh) || o.userData.pickIgnore) return;
        const asm = o.userData.assemblyId;
        if (!o.userData.ghost && garageUnified && mode !== "xray" && asm && asm !== "body" && !sharedMesh(o)) {
          const iz = interiorTab(layerEntries.get(asm)?.assembly.interiorZone);
          if (!iz || mode !== "interior" || (live.current.interiorZone !== "all" && live.current.interiorZone !== iz)) return;
        }
        collectHits(o, hits);
      });
      hits.sort((a, b) => a.distance - b.distance);
      const drlHit = (h: THREE.Intersection) => h.face && h.object.userData.frontDrlKeys?.[h.face.materialIndex];
      const hit = (lampFocus ? hits.find(h => h.object.userData.lampService === lampFocus) : undefined)
        ?? (mode === "interior" && hits[0]?.object.userData.zoneFocus ? hits[0] : undefined)
        ?? hits.find(h => (!h.object.userData.ghost && !sharedMesh(h.object)) ||
          (mode === "xray" && standardFront && isSideIntakeFrame(meshLabel(h.object))))
        ?? hits.find(h => !h.object.userData.frontDrlKeys || drlHit(h));
      if (!hit) {
        live.current.pickEmpty?.();
        return;
      }
      const obj = hit.object;
      if (mode === "xray" && ((live.current.garageStructure === "cooling" && (obj.userData.coolingKey || !coolingMeshAssemblies.has(obj.userData.assemblyId))) ||
          (live.current.garageStructure==="all" && obj.name.startsWith("Cooling981__") && obj.userData.coolingKey))) {
        if (obj.userData.coolingKey) live.current.pick(frontPrefix + obj.userData.coolingKey, meshPath(obj), "pm-cooling");
        return;
      }
      const asmId =
        (obj.userData?.assemblyId as string | undefined) ??
        (obj.parent?.userData?.assemblyId as string | undefined) ??
        null;
      const front = standardFront && !isSideIntakeFrame(meshLabel(obj)) && (
        (mode === "exterior" && live.current.exteriorZone === "front-bumper") ||
        (mode === "xray" && asmId==="body" && (live.current.garageStructure==="electronics" || live.current.garageStructure==="all"))
      );
      const lamp = lampRegions && mode === "exterior" && !front && obj instanceof THREE.Mesh &&
        hit.face ? lampRegions.get(Array.isArray(obj.material) ? obj.material[hit.face.materialIndex] : obj.material) : undefined;
      const doorTarget = viewingDoor() ? obj.userData.door981 :
        mode === "interior" && live.current.interiorZone === "all" && obj.userData.door981 &&
        (allDoorOwner(meshLabel(obj),live.current.reviewedInterior.links,live.current.removedLinkIds) ?? obj.userData.door981);
      const center = standardFront && mode === "interior" && asmId === "body" &&
        centerOwner(meshLabel(obj),live.current.reviewedInterior.links,live.current.fit,live.current.removedLinkIds);
      const target = doorTarget || (viewingDoor() ? undefined : center ? center : front ? obj.userData.lampControl ? frontPrefix + obj.userData.lampControl
        : drlHit(hit) ?? obj.userData.front981
        : mode === "exterior" && standardFront && live.current.exteriorZone === "rear-bumper"
          ? rearKey(obj.name, live.current.fit) : mode === "exterior" ? rearExteriorRef(meshLabel(obj), live.current.fit) : meshLabel(obj));
      if (!target) return;
      const picked=standardFront && (mode==="xray" || sharedMesh(obj)) && asmId==="pm-fuel"
        ? exhaustOwner(target,live.current.reviewedInterior.links,live.current.removedLinkIds) : target;
      live.current.pick(picked, meshPath(obj), asmId, lamp);
    }
    const canvas = renderer.domElement;
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("click", onClick);
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      lost = true;
      stopDrawing();
      setViewerError("WebGL 上下文丢失（显存可能不足）。请切回外观后再开透视。");
    };
    const onContextRestored = () => {
      stage.environment?.dispose();
      stage.environment = lightEnvironment();
      framePrograms.invalidate();
      lost = false;
      resize();
      setViewerError(null);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    (async () => {
      setViewerError(null);
      try {
        if (loadMechLayers) await loadGarageMech(false);
        if (disposed) return;
        if (loadBodyShell && ghostBody?.present) {
            if (garageUnified) setLoadProgress({ done: 0, total: 1 + present.length });
            const bodyScene = await store.load(ghostBody.rel, true);
            if (disposed) return disposeObject(bodyScene);
            const wrap = new THREE.Group();
            wrap.name = "bodyShell";
            wrap.userData.ghost = true;
            wrap.userData.assemblyId = "body";
            const is991Body = ghostBody.rel === CARRERA_991_BODY_REL;
            const primary = standardFront && ghostBody.rel === "garage-models/boxster-primary.glb";
            if (primary) {
              const panels = frontVersion === "boxster"
                ? await store.load(boxsterPanels, true).catch(error => {
                  console.warn("普通版包围载入失败，沿用基础车身", error);
                  return null;
                }) : null;
              const duct15 = await store.load(duct15Url, false).catch(error => {
                console.warn("侧进气导管载入失败，沿用基础风道", error);
                return undefined;
              });
              const deck = frontVersion === "spyder"
                ? await store.load("flat-six/spyder-982.glb", false).catch(error => {
                  console.warn("718 Spyder 后盖模型不可用", error);
                  return undefined;
                }) : undefined;
              if (disposed) {
                if (panels) disposeObject(panels);
                return disposeObject(bodyScene);
              }
              if (garageUnified) for (const layer of present.filter(layer => (layer.bytes ?? 0) >= 8_000_000 && (layer.bytes ?? 0) <= 52_428_800).slice(0, 2)) store.prefetch(layer.glbRel);
              panels?.traverse(source => {
                if (!(source instanceof THREE.Mesh)) return;
                const target = bodyScene.getObjectByName(source.name);
                if (!(target instanceof THREE.Mesh)) return;
                target.rotation.setFromQuaternion(target.quaternion.clone().normalize());
                target.updateWorldMatrix(true, false);
                target.geometry.dispose();
                target.geometry = source.geometry.applyMatrix4(target.matrixWorld.clone().invert());
                target.userData.ordinarySource = source.userData.source;
              });
              fitFrontRims = prepareStandardFront(bodyScene, frontVersion, panels);
              const protectedRefs = new Set<string>();
              for (const link of live.current.reviewedInterior.links) {
                if (link.kind === "mesh" && link.assemblyId === "body" && !stockBodyLink(link.ref, link.skus, link.note))
                  protectedRefs.add(link.ref);
              }
              for (const id of live.current.removedLinkIds ?? []) {
                if (id.startsWith("mesh:body:")) protectedRefs.add(id.slice(10));
              }
              prepareRear(bodyScene, frontVersion, ref => protectedRefs.has(ref) || !!live.current.meshState?.layers?.body?.meshes?.[ref], deck, duct15);
              const remnant = bodyScene.getObjectByName("Cabin__dashboard__airVent__right__combined__assembly__part_035");
              if (remnant instanceof THREE.Mesh) {
                remnant.removeFromParent();
                remnant.geometry.dispose();
              }
              rebuildCabinLiners(bodyScene, mesh => {
                const ref = meshLabel(mesh);
                if (!isBodyInteriorMeshName(ref) || isBodyPaintMeshName(ref)) return null;
                const zone = reviewedInteriorZone(ref, live.current.reviewedInterior.links);
                return (zone ? zone === "liner" : /^Cabin__liner__/i.test(ref)) ? ref : null;
              });
              separateHeadliner(bodyScene);
              const calibrated = (ref:string) => !!live.current.meshState?.layers?.body?.meshes?.[ref];
              splitFloorMats(bodyScene, calibrated);
              splitBarTrim(bodyScene);
              const oldStem="Cabin__liner__981__windshieldCenterTrim__C";
              prepareVisors(bodyScene);
              prepareSills(bodyScene);
              prepareBeltCaps(bodyScene);
              prepareSeatBelts(bodyScene,key=>protectedRefs.has(key) || calibrated(key));
              const keepSeat=(key:string)=>calibrated(key) || !!live.current.removedLinkIds?.includes("mesh:body:"+key);
              prepareSeatLocks(bodyScene,live.current.reviewedInterior.links,keepSeat);
              splitSeatShoulders(bodyScene,live.current.reviewedInterior.links,keepSeat);
              splitSeatCovers(bodyScene,live.current.reviewedInterior.links,keepSeat);
              prepareSeatHardware(bodyScene,keepSeat,frontFit.powerSeat);
              splitHeaderTrim(bodyScene,protectedRefs.has(oldStem) || calibrated(oldStem), calibrated);
              rearLampLenses = pairRearLamps(bodyScene, rearLamps);
              splitWheelCaps(bodyScene, frontVersion === "spyder");
            }
            if (is991Body) {
              prepareCarrera991(bodyScene);
            }
            shadeLoadedModel(bodyScene, bases);
            applyGlassMaterials(bodyScene, bases);
            tint(bodyScene, bases);
            if (primary) {
              const outlets = fitOutlets(bodyScene);
              if (outlets) rearFinishes.push(outlets);
              for (const ref of rearLampLenses.keys()) {
                const light = bodyScene.getObjectByName(ref);
                const apply = light instanceof THREE.Mesh && fitTailLamp(light);
                if (apply) rearFinishes.push(apply);
              }
              lampRegions = prepareLampRegions(bodyScene, mesh => shadeLoadedModel(mesh, bases));
            }
            const xray = garageUnified && live.current.garageMode === "xray";
            const opacity = !garageUnified ? ghostBody.opacity ?? 0.16 : xray ? GARAGE_XRAY_BODY_OPACITY : null;
            bodyScene.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                shell(o, bases.get(o.uuid), opacity);
                if (xray) markZonePick(o, false);
              }
              if (primary && o instanceof THREE.Mesh) {
                const name = meshLabel(o);
                if (name.startsWith("Exterior__")) {
                  const peer = exteriorPeer(name);
                  const bucket = rearBucket(o.userData.coveredHandle ?? name);
                  const group = exteriorMeshes.get(bucket) ?? [];
                  group.push(o);
                  exteriorMeshes.set(bucket, group);
                  if (peer) exteriorMeshes.set(peer, group);
                }
              }
              o.userData.ghost = true;
              bindAssembly(o, "body");
            });
            wrap.add(bodyScene);
            if (primary) sizeWheelsAndDiscs = fitWheelSections(bodyScene, frontVersion === "spyder", invalidate);
            const preview = live.current.preview;
            applyManualTransform(
              wrap,
              preview?.body ?? ghostBody.transform,
            );
            if (!is991Body) {
              applyMeshStateToWrap(wrap, "body", live.current.meshState, []);
            }
            lampRegions?.fitWings();
            fitFrontRims?.();
            bodyWrap = wrap;
            if (runtimeRef.current) {
              runtimeRef.current.bodyWrap = wrap;
              runtimeRef.current.ghostBodyTf = ghostBody.transform ?? null;
            }
            worldRoot.add(wrap);
            if (primary && garageUnified) {
              updateMedia = prepareMedia(wrap);
              const selector = await store.load(selectorUrl, true);
              if (disposed) return disposeObject(selector);
              updateShift = prepareShift(wrap,selector);
              if (updateShift) {
                selector.traverse(o => bindAssembly(o, "body"));
                shadeLoadedModel(selector,bases);
              } else disposeObject(selector);
              const foot = splitFootCovers(wrap);
              if (foot) {
                bindAssembly(foot,"body");
                shadeLoadedModel(foot,bases);
              }
              const calibrated = (ref:string) => !!live.current.meshState?.layers?.body?.meshes?.[ref];
              for (const piece of prepareDashboard(wrap,calibrated)) {
                bindAssembly(piece,"body");
                shadeLoadedModel(piece,bases);
              }
              for (const control of prepareControls(wrap)) {
                bindAssembly(control,"body");
                shadeLoadedModel(control,bases);
              }
              const center = centerDetails(wrap);
              if (center) {
                center.traverse(o => bindAssembly(o, "body"));
                shadeLoadedModel(center,bases);
              }
              const steer = await store.load(steerUrl, true);
              if (disposed) return disposeObject(steer);
              if (prepareSteer(wrap,steer)) {
                for (const action of ["Downshift","Upshift"]) {
                  const ref="Cabin__liner__981__pdkPaddle"+action+"__L";
                  const legacy=bodyScene.getObjectByName(ref);
                  if (!(legacy instanceof THREE.Mesh) || live.current.meshState?.layers?.body?.meshes?.[ref] ||
                      live.current.reviewedInterior.links.some(l=>l.ref===ref && (l.note || l.skus.length))) continue;
                  legacy.removeFromParent();
                  bases.delete(legacy.uuid);
                  disposeObject(legacy);
                }
                steer.traverse(o => bindAssembly(o,"body"));
                shadeLoadedModel(steer,bases);
              } else disposeObject(steer);
              const stalks=prepareStalks(wrap,calibrated), mirror=prepareMirror(wrap);
              const fitted=fitHeaderCentre(wrap,calibrated);
              for (const piece of [...stalks,...mirror,...prepareRoof(wrap,fitted)]) {
                bindAssembly(piece,"body");
                shadeLoadedModel(piece,bases);
              }
              prepareFloorNet(wrap);
              cluster = prepareCluster(wrap);
              for (const detail of cluster?.extra ?? []) {
                bindAssembly(detail,"body");
                shadeLoadedModel(detail,bases);
              }
              trim = prepareTrim(wrap);
              for (const lid of trim.extra) {
                bindAssembly(lid,"body");
                shadeLoadedModel(lid,bases);
              }
              updateStorage = prepareStorage(wrap);
              const ashtray = prepareAshtray(wrap);
              if (ashtray) {
                ashtray.traverse(o => bindAssembly(o,"body"));
                shadeLoadedModel(ashtray,bases);
              }
              const details = await store.load(leftDoorUrl, true);
              if (disposed) return disposeObject(details);
              fitDoorDetails(wrap, details);
              details.traverse(o => {
                o.userData.ghost = true;
                o.userData.preserveGarageMaterial = true;
                bindAssembly(o, "body");
              });
              shadeLoadedModel(details, bases);
              advanceDoor = prepareDoors(wrap, details);
            }
            if (garageUnified) setLoadProgress({ done: 1, total: 1 + present.length });
        }

        if (loadFlows && garageFlows?.length) {
            flowRoot = buildFlowRoot(garageFlows);
            worldRoot.add(flowRoot);
        }

        if (garageUnified) {
            applyGarageVisibility(
              live.current.garageMode ?? "exterior",
              live.current.garageStructure,
              live.current.exteriorZone,
              live.current.interiorZone,
            );
        }

        if (loadMechLayers || loadBodyShell || loadFlows || (xrayMode && deferManyMech)) {
          publishMeshes();

          frameWorld(worldRoot);
          if (!garageUnified || !standardFront || !bodyWrap) applyHighlights();

          if ((garageUnified || deferManyMech) && !disposed) {
            if (present.length) await loadGarageMech(true);
            if (!disposed && garageUnified && retainedView.current) {
              const { target, eye } = retainedView.current;
              frameLook(target.toArray(), eye.toArray());
              retainedView.current = null;
            }
          }
        } else if (glbRel) {
          const glbScene = await store.load(glbRel, true);
          if (disposed) return disposeObject(glbScene);
          shadeLoadedModel(glbScene, bases);
          applyGlassMaterials(glbScene, bases);
          tint(glbScene, bases);
          applySoftTopVisibility(glbScene, live.current.hideSoftTop);

          // Center mesh in local space, then TRS on wrapper (hand-tune / persist).
          const box = new THREE.Box3().setFromObject(glbScene);
          const center = box.getCenter(new THREE.Vector3());
          glbScene.position.sub(center);

          const wrap = new THREE.Group();
          wrap.name = singleAssetId
            ? `single:${singleAssetId}`
            : "single:model";
          wrap.add(glbScene);
          storeBasePlacement(wrap);
          const sid = singleAssetId ? String(singleAssetId) : null;
          const t = sid ? live.current.preview?.[sid] ?? null : null;
          applyManualTransform(wrap, t);

          singleWrap = wrap;
          worldRoot.add(wrap);
          if (sid) {
            wrap.traverse(o => bindAssembly(o, sid));
            applyReviewedXrayMaterials(wrap, live.current.reviewedInterior.links, bases);
            applyMeshStateToWrap(wrap, sid, live.current.meshState, []);
            const names = collectNames(wrap);
            live.current.meshesReady?.({ [sid]: names }, rearLampLenses, lampRegions?.choices);
          }

          frameWorld(wrap);
          applyHighlights();
          if (!disposed && !gizmoDragging) {
            const config = live.current.gizmoConfig;
            attachGizmo(config.enabled ? config.assemblyId : null, config.meshName, config.mode);
          }
        }
      } catch (e) {
        if (!disposed) {
          store.release();
          console.error("glb load failed", e);
          setViewerError(e instanceof Error ? e.message : "模型加载失败");
        }
      } finally {
        if (!disposed) setLoadProgress(null);
      }
    })();

    return () => {
      disposed = true;
      filtered?.restore();
      const switching = standardFront && live.current.fit.version !== frontVersion;
      if (switching) {
        retainedView.current = priorView ?? { target: controls.target.clone(), eye: camera.position.clone() };
      }
      runtimeRef.current = null;
      stopDrawing();
      controls.removeEventListener("change", invalidate);
      controls.removeEventListener("end", invalidate);
      transformControls.removeEventListener("change", invalidate);
      ro.disconnect();
      document.removeEventListener("visibilitychange", resize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("click", onClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      controls.dispose();
      transformControls.dispose();
      store.retire(worldRoot, switching);
      disposeVehicleSurfaceMaps(bases);
      disposeReviewedInteriorMaps(bases);
      disposeReviewedXrayMaps(bases);
      worldAxes.dispose();
      scene.clear();
      renderer.renderLists.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [
    glbRel,
    singleAssetId,
    layersKey,
    ghostKey,
    standardFront,
    frontVersion,
    frontFit.powerSeat,
    flowsKey,
    garageUnified,
    xrayMode,
    hasContent,
    readGlb,
    showGhostBody,
    garageFlows,
  ]);

  useEffect(() => () => {
    stageRef.current?.environment?.dispose();
    stageRef.current = null;
    rendererRef.current?.dispose();
    rendererRef.current = null;
  }, [hasContent]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.refreshPartView();
    rt.invalidate();
  }, [partView, garageViewMode]);

  useEffect(() => {
    runtimeRef.current?.applyHighlights(true);
  }, [selectedMeshName, selectedLampRegion, linkedMeshNames, selectedAssemblyId, linkedAssemblyIds]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt || !garageViewMode) return;
    // 切模式只改显隐；进页完整预加载（含进度）在主加载循环
    rt.applyGarageVisibility(
      garageViewMode,
      garageStructure,
      exteriorZone,
      interiorZone,
    );
  }, [garageViewMode, garageStructure, exteriorZone, interiorZone, layersKey, interiorModelLinks, frontFit, orvr, xyb, batteryPr, hideBiw]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    applySoftTopVisibility(rt.pickRoot, hideSoftTop);
    rt.applyHighlights();
  }, [hideSoftTop]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    for (const layer of layers ?? []) {
      const entry = rt.layerEntries.get(layer.id);
      if (entry) entry.assembly = layer;
    }
    rt.ghostBodyTf = ghostBody?.transform ?? null;
    rt.reapplyTransforms(previewTransforms, previewMeshState);
  }, [layers, ghostBody, previewTransforms, previewMeshState]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (rt.gizmoDragging()) return;
    rt.attachGizmo(
      gizmoEnabled ? gizmoAssemblyId : null,
      gizmoMeshName,
      gizmoMode,
    );
  }, [
    gizmoEnabled,
    gizmoAssemblyId,
    gizmoMeshName,
    gizmoMode,
    layersKey,
    ghostKey,
    glbRel,
    loadProgress,
  ]);

  useEffect(() => {
    if (!viewPreset) return;
    runtimeRef.current?.applyViewPreset(viewPreset.id);
  }, [viewPreset?.seq, viewPreset?.id]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (rt.bodyWrap) tint(rt.bodyWrap, rt.bases, true);
    if (!rt.layerEntries.size) tint(rt.pickRoot, rt.bases);
    rt.applyHighlights();
  }, [bodyPaintHex, bodyPaintPbr?.metalness, bodyPaintPbr?.roughness, softTopHex, interiorHex, interiorSpec, interiorModelLinks, frontFit.version, frontFit.inlet, frontFit.ventilated, frontFit.powerSeat]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt?.cabinFill) return;
    rt.cabinFill.intensity = interiorFillLight ? 0.9 : 0;
    rt.invalidate();
  }, [interiorFillLight]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    for (const [id, entry] of rt.layerEntries) {
      applyReviewedXrayMaterials(entry.wrap, live.current.reviewedInterior.links, rt.bases);
      if (id === "interior") {
        applyInteriorLeatherTint(entry.wrap, interiorHex, rt.bases, live.current.reviewedInterior);
      }
    }
    if (rt.layerEntries.size) rt.applyHighlights();
  }, [interiorHex, interiorSpec, interiorModelLinks]);

  if (!hasContent) {
    return (
      <div className="locator-glb missing">
        无本机 GLB。引擎/底盘：`npm run export:cms-rip`；车身：见 `data/seed/flat-six/README.md`；X-ray：见 `data/seed/xray/README.md`。
      </div>
    );
  }

  return (
    <div className="locator-glb-wrap">
      <div
        className="locator-glb"
        ref={hostRef}
        aria-label={xrayMode ? "X-ray 3D viewer" : "CMS 3D viewer"}
      />
      {standardFront && !viewerError && !loadProgress && onFrontFitChange && (
        <FrontConfiguration fit={frontFit} viewMode={garageViewMode} selected={selectedMeshName} onChange={onFrontFitChange}
          batteryPr={batteryPr} onBatteryPrChange={garageViewMode==="xray" ? onBatteryPrChange : undefined}
          xyb={xyb} onXybChange={garageViewMode==="xray" ? onXybChange : undefined}
          orvr={orvr} onOrvrChange={garageViewMode==="xray" ? onOrvrChange : undefined} />
      )}
      {loadProgress ? (
        <div className="locator-glb-overlay" aria-live="polite">
          模型加载 {loadProgress.done}/{loadProgress.total}
        </div>
      ) : null}
      {viewerError ? (
        <div className="locator-glb-overlay error" role="alert">
          {viewerError}
        </div>
      ) : null}
    </div>
  );
}
