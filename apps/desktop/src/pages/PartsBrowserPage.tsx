import { pdkPart, pdkPartVisible, replacedPdkCooler, replacedIntake107 } from "../components/pdk-parts-981";
import { sharedRear, exhaustVisible, rearRunningPart, rearSuspensionVisible, exhaustOwner, exhaustPart } from "../components/rear-axle-981";
import { servicePart, serviceVisible } from "../components/front-systems-981";
import { axleLevelPart, axleLevelVisible, brakePart, brakeVisible, columnPart, columnVisible, frontAxlePart, steeringPart, strutPart, wheelCarrierPart } from "../components/front-axle-981";
import { luggageFitting, luggageFittingVisible, luggagePart } from "../components/interior-liner-981";
import { stalkVisible } from "../components/console-stalk-981";
import { controlVisible } from "../components/console-controls-981";
import { trimAllowed } from "../components/console-trim-981";
import { storageRef, pocketVisible } from "../components/console-storage-981";
import { cabinBackdrop, pedalVisible, allDoorOwner, centerOwner, centerPart, timer } from "../components/console-981";
import { doorExterior, doorParts, doorPartVisible, legacyStriker } from "../components/door-981";
import { isSideIntakeFrame, isDoorPane, badgeVisible, rearExteriorRef, rearKey, rearParts, rearSeeds } from "../components/rear-981";
import { readPartsGlb as readGlb } from "../glb-read";
import { PetBumpers } from "../components/PetBumpers";
import { type FrontFit, consolePadAllowed, slushAvailable, wheelCode, wheelPrLabel, wheels, tireSize, tireQuote, inletFrames, inletMeshes, controlKeys, parkSeals, defaultFrontFit, equipment, frontRows, matchesFit, frontLampPart, hasFrontDrl, lampRegionAvailable, coolingKeys, frontElectronics, frontKeys, frontPrefix } from "../components/exterior-981";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { visorPart, barPart, pillarPart, engineTrimPart, foldedRoof, foldedRoofPart, flapOwner, flapPart, windVisible, windPart } from "../components/interior-liner-981";
import { gpsVisible, upperPillarPart } from "../components/console-dashboard-981";
import { cabinTrimPart, isFloorMat, hasFloorNet, isFloorNet, interiorMeshTab, interiorTab } from "../components/reviewed-interior-materials";
import {
  buildGarageConsumablesList,
  collectSkusForModelSelection,
  createOemPartIndex,
  createModelOemLinkIndex,
  createOemSearch,
  type OemPartIndex,
  findModelsForSku,
  findModelOemLink,
  formatModelChildCaption,
  formatModelOemPointer,
  applyIntervalKindMarker,
  PAINT_OPTIONS_991_1, resolvePaintOemCode,
  resolveBodyPaintHex,
  resolveBodyPaintPbr,
  resolveInteriorAppearance, resolveInteriorHex,
  resolveModelOemSkus,
  resolveSoftTopHex,
  resolveVehicleProfile,
  type FxTable,
} from "@porsche981/domain";
import {
  CARRERA_991_BODY_REL,
  CARRERA_991_PARTS,
  CARRERA_991_XRAY_ASSEMBLIES,
  CARRERA_991_XRAY_CHIPS,
  carrera991SubPartByMesh,
  carrera991SubPartsByAssembly,
  carrera991XrayById,
  normalizeCarrera991PickRef,
  type Carrera991OemMeta,
} from "../components/garage-991";
import { frontWaterParts } from "../components/cooling-981";
import { driveParts, isDrivePart } from "../components/accessory-drive-981";
import type { LampHit, LampRegion } from "../components/front-lamp-regions";
import {
  LocatorGlbViewer,
  tireLayers,
  towLayers,
  wheelMeshes,
  INTERIOR_ZONES,
  coolingMeshAssemblies, electronicMeshAssemblies, isFlowStructure, xrayMeshSection,
  isBodyInteriorMeshName,
  isBodyPaintMeshName,
  type GarageStructureId,
  type GarageViewMode,
  type InteriorZoneId,
} from "../components/LocatorGlbViewer";
import {
  api,
  type GarageFlowSystem,
  type ModelOemKind,
  type ModelOemLink,
  type Part,
  type Vehicle,
  type XrayAssembly,
  type XrayMeshState,
  type XrayScene,
  type XrayTransform,
} from "../api";
import {
  DEFAULT_FX_TABLE,
  formatMoney,
  formatMoneyDisplay,
} from "../price";

/** flat-six X-RAY 结构层（车库透视芯片）。 */
const XRAY_STRUCTURE: { id: GarageStructureId; labelZh: string }[] = [
  { id: "all", labelZh: "全部" },
  { id: "mechanical", labelZh: "机械" },
  { id: "air", labelZh: "进排气" },
  { id: "vacuum", labelZh: "真空" },
  { id: "wiring", labelZh: "线束" },
  { id: "cooling", labelZh: "散热系统" },
  { id: "electronics", labelZh: "电子件" },
];

type RightTab = "model" | "consumables";

type ModelListItem = {
  key: string;
  label: string;
  kind: "mesh" | "assembly" | "flow";
  /** 关联键：mesh 名 / 装配 id / flow id */
  ref: string;
  meshName?: string;
  assemblyId?: string | null;
  /** 指向 OEM 展示；无映射为「未关联」 */
  oemPointer: string;
  linkedSkus: string[];
  rim?: "front" | "rear";
  tire?: "front" | "rear";
  lampGroup?: boolean;
  wheelPart?: { oem: string; pr: string };
  front?: ReturnType<typeof frontRows>[number];
  rear?: ReturnType<typeof rearParts>[number];
  missingModel?: string;
  modelStatusNote?: string;
  oemMeta?: Carrera991OemMeta;
};

type ModelListItemBase = Omit<ModelListItem, "oemPointer" | "linkedSkus">;

const centerCaps = new Map<string, string>();
const brakeModels = new Map<string, { label: string; seed: string; base: string; s: string; spyder: string }>();
for (const [front, left, base, sport, spyder, discBase, discS, discSpyder] of [
  [true, true, "981.351.421.01", "981.351.423.01", "991.351.423.14", "981.351.401.01", "997.351.401.01", "991.351.403.01"],
  [true, false, "981.351.422.01", "981.351.424.01", "991.351.424.14", "981.351.402.01", "997.351.402.01", "991.351.404.01"],
  [false, true, "986.352.423.02", "986.352.423.10", "991.352.423.13", "987.352.401.01", "987.352.401.01", "981.352.403.00"],
  [false, false, "986.352.424.02", "986.352.424.10", "991.352.424.13", "987.352.401.01", "987.352.401.01", "981.352.404.00"],
] as const) {
  const names = wheelMeshes(front, left), label = (left ? "左" : "右") + (front ? "前" : "后");
  centerCaps.set(names.cap, label + "轮毂盖");
  brakeModels.set(names.caliper, { label: label + "制动钳", seed: base.replaceAll(".", ""), base, s: sport, spyder });
  brakeModels.set(names.disc, { label: label + "制动盘", seed: front ? "98135140101" : left ? "98135203100" : "98135203200",
    base: discBase, s: discS, spyder: discSpyder });
}

function formatConsumableLife(p: {
  interval_km: number | null;
  interval_months: number | null;
} | null): string {
  if (!p) return "—";
  const km =
    p.interval_km != null ? `${p.interval_km.toLocaleString("zh-CN")} km` : null;
  const mo = p.interval_months != null ? `${p.interval_months} 月` : null;
  if (!km && !mo) return "—";
  return [km, mo].filter(Boolean).join(" / ");
}

function xrayStructureForAssemblyPick(
  layers: readonly XrayAssembly[], assemblyId: string, current: GarageStructureId,
): GarageStructureId {
  if (current === "all" || current === "cooling" || isFlowStructure(current) || current === "mechanical") return current;
  const structure = layers.find(layer => layer.id === assemblyId)?.garageStructure;
  return structure === "lines" && !assemblyId.startsWith("pm991-") ? "cooling" : isFlowStructure(structure) ? structure : "mechanical";
}

function bodyMeshItem(name: string): ModelListItemBase {
  return {
    key: `mesh:${name}`,
    label: name,
    kind: "mesh",
    ref: name,
    meshName: name,
    assemblyId: "body",
  };
}

function assemblyItem(layer: XrayAssembly): ModelListItemBase {
  return {
    key: `asm:${layer.id}`,
    label: layer.label_zh || layer.label || layer.id,
    kind: "assembly",
    ref: layer.id,
    assemblyId: layer.id,
  };
}

function powertrainCoolingMeshes(meshes: Record<string, string[]>) {
  // The centre hoses already have middleHose6/7 rows in PetBumpers.
  return Array.from(coolingMeshAssemblies).flatMap(id =>
    (meshes[id] ?? []).filter(name => xrayMeshSection(id,name) === "cooling" &&
      !(id === "pm-cooling" && (name === "tripo_part_3_017" || name === "tripo_part_4")))
      .map(name => ({id,name})));
}

/** 按左侧当前模式筛出模型块（mesh / 装配 / flow）。外观/内饰固定「全部」。 */
function modelItemsForView(input: {
  fit: FrontFit;
  mode: GarageViewMode;
  xrayStructure: GarageStructureId;
  interiorZone: InteriorZoneId;
  meshesByAsm: Record<string, string[]>;
  layers: readonly XrayAssembly[];
  flows: readonly GarageFlowSystem[];
  modelLinks: readonly ModelOemLink[];
  treadOwners: ReadonlyMap<string, string>;
}): ModelListItemBase[] {
  const { mode, meshesByAsm, layers, flows, interiorZone } = input;
  const body = meshesByAsm.body ?? [];

  if (mode === "exterior") {
    return [...new Set(body.map(n => rearExteriorRef(n, input.fit)))]
      .filter((n) => !input.treadOwners.has(n) && badgeVisible(n, input.fit) && !isBodyInteriorMeshName(n) && !n.startsWith(frontPrefix) && (input.fit.park || !parkSeals.has(n)) &&
        (input.fit.middle || n !== inletMeshes.duct))
      .map(bodyMeshItem);
  }

  if (mode === "interior") {
    const zone =
      INTERIOR_ZONES.find((z) => z.id === interiorZone) ?? INTERIOR_ZONES[0];
    const petkaItems: ModelListItemBase[] = layers
      .filter((l) => l.interiorZone)
      .filter(
        (l) => interiorZone === "all" || interiorTab(l.interiorZone) === interiorZone,
      )
      .map(assemblyItem);
    const bodyMatch =
      zone.id === "all" ? /SM_Interior|^Cabin__/i : zone.match;
    const bodyItems =
      bodyMatch == null
        ? []
        : body.filter(n => {
              if (zone.id === "liner" && n === foldedRoof) return false;
              if (zone.id === "all") return true;
              const reviewed = interiorMeshTab(n, input.modelLinks);
              return reviewed ? reviewed === zone.id : bodyMatch.test(n);
            })
            .filter((n) => isBodyInteriorMeshName(n))
            .filter((n) => !isBodyPaintMeshName(n))
            .map(bodyMeshItem);
    return [...petkaItems, ...bodyItems];
  }

  const xrayLayers = layers.filter(layer => !layer.interiorZone);
  if (input.xrayStructure === "mechanical")
    return xrayLayers.filter(layer => !isFlowStructure(layer.garageStructure) ||
      meshesByAsm[layer.id]?.some(n=>xrayMeshSection(layer.id,n)==="mechanical"))
      .map(layer=>layer.id==="pm-fuel" ? {...assemblyItem(layer),label:"燃油系统"} : assemblyItem(layer));
  if (input.xrayStructure === "all" || isFlowStructure(input.xrayStructure)) {
    const struct = input.xrayStructure;
    const items: ModelListItemBase[] = xrayLayers
      .filter(l => struct==="all" || (l.garageStructure===struct && l.id!=="pm-604-000") ||
        meshesByAsm[l.id]?.some(n=>xrayMeshSection(l.id,n)===struct))
      .map(l => struct==="all" && l.id==="pm-fuel" ? {...assemblyItem(l),label:"燃油与排气系统"} :
        struct==="all" || l.garageStructure===struct ? assemblyItem(l) : {
        ...assemblyItem(l),
        label:struct==="vacuum" && l.id==="pm-604-000" ? "制动助力真空系统" :
          struct==="vacuum" && l.id==="pm-cooling" ? "前散热器真空管路" :
          struct==="vacuum" && l.id==="pm-fuel" ? "运动排气真空系统" :
          struct==="vacuum" && l.id==="pm-engine" ? "发动机热管理真空系统" :
          struct==="vacuum" && l.id==="pm-302-000" ? "PDK 变速箱真空系统" :
          struct==="wiring" && l.id==="pm-fuel" ? "电源分配器线束" :
          struct==="wiring" ? "前桥 ABS 线束" : l.id==="pm-suspension" ? "前后桥制动管路" : (l.label_zh || l.label || l.id)+" · 管路",
      });
    for (const f of flows.filter((fl) => struct==="all" || fl.layer === struct)) {
      items.push({
        key: `flow:${f.id}`,
        label: f.label || f.id,
        kind: "flow" as const,
        ref: f.id,
        assemblyId: null,
      });
    }
    return items;
  }

  return [];
}

const lampLabels: Record<LampRegion, string> = {
  outerL: "左侧灯", outerR: "右侧灯", mainL: "左主灯", mainR: "右主灯", lowerL: "左下灯", lowerR: "右下灯",
  sealL: "左灯密封件", sealR: "右灯密封件", mountL: "左灯支座", mountR: "右灯支座",
  hoodL: "左灯后盖", hoodR: "右灯后盖",
  beamL: "左远光灯盖", beamR: "右远光灯盖", turnL: "左转向灯盖", turnR: "右转向灯盖",
  ballastL: "左放电控制器", ballastR: "右放电控制器", levelL: "左调平控制器", levelR: "右调平控制器",
  servoL: "左调节马达", servoR: "右调节马达", leadL: "左放电灯连接线", leadR: "右放电灯连接线",
  projectL: "左主灯泡", projectR: "右主灯泡",
  ventL: "左通风阀", ventR: "右通风阀",
  highL: "左远光 H7", highR: "右远光 H7", flashL: "左转向 HY21W", flashR: "右转向 HY21W",
};
const lampChoices = Object.keys(lampLabels) as LampRegion[];

let catalog: { version: string; parts: Part[] } | undefined;

async function loadParts() {
  const previous = catalog;
  const fresh = await api().catalogSnapshot(previous?.version);
  if (fresh) catalog = fresh;
  return (fresh ?? previous!).parts;
}

// Correct only known defaults on the standard 981 body. An explicit deletion,
// a note, an alternate part number or multiple choices remain under user control.
const linerCorrections = new Map<string, [string, string]>([
  ["Cabin__liner__718__GEO_EXT_GRID_COCKPIT_Part_002", ["98156158302", "98156162104"]], // 811-055 #2
  ["Cabin__liner__981__rolloverHoopTrim__C", ["98156165003", "98155531102"]], // 807-030 #1
  ["Cabin__liner__981__doorHinge_lower__L", ["99153715100", "99153131900"]], // 804-000 #2
  ["Cabin__liner__981__doorHinge_lower__R", ["99153715100", "99153132000"]],
]);

function unchanged<T>(value: T) {
  return (old: T | null) => old !== null && JSON.stringify(old) === JSON.stringify(value) ? old : value;
}

export function PartsBrowserPage({ active }: { active: boolean }) {
  const [ready, setReady] = useState(false);
  const [parts, setParts] = useState<Part[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedMeshName, setMeshName] = useState<string | null>(null);
  const [selectedLampRegion, setLampRegion] = useState<LampHit>();
  const [lampRows, setLampRows] = useState<ReadonlyMap<string, LampRegion[]>>();
  function setSelectedMeshName(name: string | null) {
    setMeshName(name);
    setLampRegion(undefined);
  }
  const [selectedAssemblyId, setSelectedAssemblyId] = useState<string | null>(
    null,
  );
  const [hideBiw, setHideBiw] = useState(false);
  const [hiddenParts, setHiddenParts] = useState<ReadonlySet<string>>(() => new Set());
  const [isolating, setIsolating] = useState(false);
  const [linkedMeshNames, setLinkedMeshNames] = useState<Set<string> | null>(
    null,
  );
  const [linkedAssemblyIds, setLinkedAssemblyIds] = useState<Set<string> | null>(
    null,
  );
  const [loadedMeshes, setMeshesByAsm] = useState<Record<string, string[]>>({});
  const [rearLampLenses, setRearLampLenses] = useState<ReadonlyMap<string, string>>(new Map());
  const [savedLinks, setModelLinks] = useState<ModelOemLink[]>([]);
  const [removedLinkIds, setRemovedLinkIds] = useState<string[]>([]);
  function updateModelLinks(file: { links: ModelOemLink[]; removedLinkIds?: string[] }) {
    setModelLinks(unchanged(file.links));
    setRemovedLinkIds(unchanged(file.removedLinkIds ?? []));
  }
  const [rightTab, setRightTab] = useState<RightTab>("model");
  /** 模型栏手风琴：展开的装配 id（其它收起） */
  const [expandedAssemblyId, setExpandedAssemblyId] = useState<string | null>(
    null,
  );
  /** 子模型/叶子：展开看价；关联按钮再开 OEM 弹窗 */
  const [expandedChildKey, setExpandedChildKey] = useState<string | null>(null);
  const modelListRef = useRef<HTMLUListElement>(null);
  const [viewerPick, setViewerPick] = useState<{ key: string } | null>(null);
  const [oemDialog, setOemDialog] = useState<ModelListItem | null>(null);
  /** 消耗品：改零件库 oem_number（按 sku） */
  const [partOemEdit, setPartOemEdit] = useState<{
    sku: string;
    label: string;
  } | null>(null);
  const [oemDraft, setOemDraft] = useState("");
  const [oemDialogErr, setOemDialogErr] = useState<string | null>(null);
  const [oemSaving, setOemSaving] = useState(false);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [garage, setGarage] = useState<XrayScene | null>(null);
  const [meshState, setMeshState] = useState<XrayMeshState | null>(null);
  const [mode, setMode] = useState<GarageViewMode>("exterior");
  const [interiorZone, setInteriorZone] = useState<InteriorZoneId>("all");
  const [frontFit, setFrontFit] = useState(defaultFrontFit);
  const [xyb, setXyb] = useState(false);
  const [batteryPr, setBatteryPr] = useState("195");
  const [orvr, setOrvr] = useState(false);
  const [xrayStructure, setXrayStructure] =
    useState<GarageStructureId>("all");
  const [err, setErr] = useState<string | null>(null);
  const [fx, setFx] = useState<FxTable>(DEFAULT_FX_TABLE);

  useEffect(() => {
    if (!active) {
      setReady(false);
      setOemDialog(null);
      setPartOemEdit(null);
      setRightTab("model");
      if (selectedKey) clearSelection();
      const release = window.setTimeout(() => setGarage(null), 60_000);
      return () => window.clearTimeout(release);
    }
    let request = 0;
    async function refresh() {
      const current = ++request;
      try {
        const v = await api().getVehicle().catch(() => null);
        const prof = resolveVehicleProfile(v);
        const [p, scene, ms, links, fxTable] = await Promise.all([
          loadParts(),
          api().xrayGarageLayers(prof.id).catch(() => null),
          api().xrayGetMeshState().catch(() => null),
          api().modelOemLinksGet?.().catch(() => null),
          Promise.resolve(api().getFx?.()).catch(() => null),
        ]);
        if (request !== current) return;
        setParts(p);
        setVehicle(v);
        if (v) setFrontFit(old => {
          const cabin = resolveInteriorAppearance(v.interior);
          const paint = PAINT_OPTIONS_991_1.find(p=>p.en===v.paint_name || p.code===v.paint_name);
          const paintKey = (paint && resolvePaintOemCode(paint.en) || "").replace(/^L/,"");
          if (old.cabin.code === cabin.code && old.year === v.year && old.paintKey === paintKey) return old;
          const fit = { ...old, cabin, year:v.year, paintKey };
          if (!trimAllowed(fit,fit.dashTrim)) fit.dashTrim = null;
          if (!slushAvailable(fit)) fit.slush = false;
          if (!consolePadAllowed(fit,fit.consolePad)) fit.consolePad = null;
          return fit;
        });
        setGarage(unchanged(scene));
        setMeshState(unchanged(ms));
        updateModelLinks(links ?? { links: [] });
        setFx(fxTable ?? DEFAULT_FX_TABLE);
        setErr(null);
      } catch (e) {
        if (request !== current) return;
        setGarage(null);
        setParts([]);
        setErr(String(e));
      }
      setReady(true);
    }
    void refresh();
    const onVehicleUpdated = (event: Event) => {
      const detail = (event as CustomEvent<Vehicle | undefined>).detail;
      if (!detail) return;
      setVehicle(detail);
      const nextProf = resolveVehicleProfile(detail);
      void api().xrayGarageLayers(nextProf.id)
        .then((scene) => {
          setGarage(unchanged(scene));
          clearSelection();
        })
        .catch(() => {});
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("porsche-vehicle-updated", onVehicleUpdated);
    return () => {
      request++;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("porsche-vehicle-updated", onVehicleUpdated);
    };
  }, [active]);

  useEffect(() => {
    if (mode === "xray" && xrayStructure === "cabin") setXrayStructure("all");
  }, [mode, xrayStructure]);

  const garageLayers = useMemo(
    () => (garage?.layers ?? []).filter((l) => l.present),
    [garage],
  );
  const garageFlows = useMemo(
    () => (garage?.flows ?? []) as GarageFlowSystem[],
    [garage],
  );

  const getPartLookup = useMemo(() => {
    let lookup: readonly Part[] | OemPartIndex<Part> = parts;
    let requested = false;
    return (skus: readonly string[]) => {
      if (!skus[0]?.trim()) return parts;
      if (requested && Array.isArray(lookup)) lookup = createOemPartIndex(parts);
      requested = true;
      return lookup;
    };
  }, [parts]);

  const activeProfile = useMemo(
    () => resolveVehicleProfile(vehicle),
    [vehicle],
  );
  const is991Model =
    activeProfile.id === "991.1-carrera-s" &&
    garage?.bodyShell?.rel === CARRERA_991_BODY_REL;
  useEffect(() => {
    const structures = is991Model ? CARRERA_991_XRAY_CHIPS : XRAY_STRUCTURE;
    if (
      mode === "xray" &&
      !structures.some((c) => c.id === xrayStructure)
    ) {
      setXrayStructure("all");
    }
  }, [is991Model, mode, xrayStructure]);
  const standardBody = !!garage?.bodyShell?.present && garage.bodyShell.rel === "garage-models/boxster-primary.glb";
  const { version, year, northAmerica, japan, lightPack, padm, pasm, lampPr } = frontFit;
  const meshesByAsm = useMemo(() => {
    if (!standardBody) return loadedMeshes;
    const filtered={...loadedMeshes};
    const fit={version,northAmerica,japan,lightPack};
    for (const id of ["pm-807-000","pm-807-005"]) {
      if (loadedMeshes[id]) filtered[id]=loadedMeshes[id].filter(n=>luggageFittingVisible(n,fit));
    }
    const cooling=loadedMeshes["pm-cooling"];
    if(cooling) filtered["pm-cooling"]=cooling.filter(n=>
      (version!=="spyder" || n!=="tripo_part_1_017") &&
      (frontFit.middle || !/^tripo_part_(12|1_017|6|3_017|4)$/.test(n)));
    const fuel=loadedMeshes["pm-fuel"];
    if (fuel) filtered["pm-fuel"]=fuel.filter(n=>serviceVisible("pm-fuel",n,orvr,version==="spyder",xyb,pasm,frontFit) &&
      exhaustVisible(n,frontFit) && exhaustOwner(n,savedLinks,removedLinkIds)===n);
    const servo=loadedMeshes["pm-604-000"];
    if (servo) filtered["pm-604-000"]=servo.filter(n=>serviceVisible("pm-604-000",n,orvr,version==="spyder"));
    const canister=loadedMeshes["pm-201-020"];
    if (canister) filtered["pm-201-020"]=canister.filter(n=>serviceVisible("pm-201-020",n,orvr));
    const drive=loadedMeshes["pm-302-000"];
    if(drive) filtered["pm-302-000"]=drive.filter(n=>pdkPartVisible(n,frontFit));
    if (version === "spyder" && loadedMeshes["pm-engine"])
      filtered["pm-engine"] = loadedMeshes["pm-engine"].filter(n => !isDrivePart(n));
    const suspension=loadedMeshes["pm-suspension"];
    if (suspension) filtered["pm-suspension"]=suspension.filter(n=>columnVisible(n,frontFit) && axleLevelVisible(n,{version,pasm,lampPr}) && brakeVisible(n,frontFit) && rearSuspensionVisible(n,frontFit));
    return filtered;
  }, [standardBody, loadedMeshes, version, northAmerica, japan, lightPack, pasm, padm, lampPr, frontFit.blade, frontFit.inlet, frontFit.middle, frontFit.columnPr, frontFit.sportExhaust, frontFit.park, frontFit.rearOption, frontFit.startStop, frontFit.tpm, frontFit.tpmValve, year, frontFit.keyless, orvr, xyb, savedLinks, removedLinkIds]);
  const savedLinkIndex = useMemo(() => createModelOemLinkIndex(savedLinks), [savedLinks]);
  const assemblyParts = useMemo(() => {
    const items = new Map<string, NonNullable<ModelListItem["rear"]>>();
    if (!standardBody) return items;
    for (const [asm, parts] of [["pm-engine", driveParts], ["pm-cooling", frontWaterParts]] as const) {
      for (const part of parts) {
        const id = "mesh:" + asm + ":" + part.target;
        if (!meshesByAsm[asm]?.includes(part.target) || removedLinkIds.includes(id)) continue;
        const link = findModelOemLink(savedLinkIndex, "mesh", part.target, asm);
        if (!link || (part.oem && !link.note && link.skus.length === 1 && link.skus[0] === "981-" + part.oem.replaceAll(".", ""))) {
          items.set(id, part);
        }
      }
    }
    for (const side of ["L","R"]) {
      const target="Air106__Scoop"+side;
      const id="mesh:pm-intake:"+target;
      if (meshesByAsm["pm-intake"]?.includes(target) && !removedLinkIds.includes(id) &&
          !findModelOemLink(savedLinkIndex, "mesh", target, "pm-intake")) {
        items.set(id,{target,pos:"106-000 · 13",name:(side==="L"?"左":"右")+"侧进气分流风道",
          oem:"",successor:null,eur:null,alternate:"106-000 · 13 ／ 外观 801-090 · 18"});
      }
    }
    for (const side of ["L","R"]) {
      const target = "Air106__Box" + side;
      const id = "mesh:pm-intake:" + target;
      if (meshesByAsm["pm-intake"]?.includes(target) && !removedLinkIds.includes(id) &&
          !findModelOemLink(savedLinkIndex, "mesh", target, "pm-intake")) {
        items.set(id, {target, pos: side === "L" ? "106-000 · 1" : "106-000 · 4",
          name: (side === "L" ? "左" : "右") + "空气滤清器波纹外壳",
          oem: "", successor: null, eur: null, alternate: "982 Spyder · 8 号标注旁"});
      }
    }
    for (const asm of ["pm-201-020","pm-fuel","pm-604-000","pm-302-000","pm-suspension"]) {
      for (const ref of meshesByAsm[asm] ?? []) {
        const id="mesh:"+asm+":"+ref;
        const link=findModelOemLink(savedLinkIndex,"mesh",ref,asm);
        if (removedLinkIds.includes(id) || link && (link.note || link.skus.length!==1)) continue;
        const part=(asm==="pm-302-000" ? pdkPart(ref) : undefined) ??
          (asm==="pm-suspension" ? columnPart(ref,frontFit,link?.skus[0]) : undefined) ??
          rearRunningPart(asm,ref,frontFit,link?.skus[0]) ??
          (asm==="pm-fuel" ? exhaustPart(ref,frontFit,link?.skus[0]) : undefined) ??
          servicePart(asm,ref,version==="spyder",orvr,link?.skus[0],batteryPr,northAmerica,frontFit);
        if (part) items.set(id,part);
      }
    }
    for (const link of savedLinks) {
      if (link.kind === "mesh" && link.assemblyId==="pm-suspension" && !link.note &&
          link.skus.length===1 && !removedLinkIds.includes(link.id)) {
        const part=frontAxlePart(link.ref,link.skus[0],frontFit);
        if(part)items.set(link.id,part);
        continue;
      }
      if (link.kind !== "mesh" || !link.assemblyId?.startsWith("pm-807-00") || link.note ||
          link.skus.length !== 1 || removedLinkIds.includes(link.id)) continue;
      const part = luggagePart(link.assemblyId, link.ref, link.skus[0], { version, year, northAmerica, japan, padm, pasm });
      if (part) items.set(link.id, part);
    }
    for (const asm of ["pm-807-000","pm-807-005","pm-suspension"]) {
      for (const ref of meshesByAsm[asm] ?? []) {
        const part=asm==="pm-suspension" ? wheelCarrierPart(ref,version) ?? steeringPart(ref,version) ?? strutPart(ref,{version,pasm}) ?? brakePart(ref,frontFit) ?? axleLevelPart(ref,{version,pasm,lampPr})
          : luggageFitting(ref,{version,northAmerica,japan,lightPack});
        const id="mesh:"+asm+":"+ref;
        if (part && !removedLinkIds.includes(id) && !findModelOemLink(savedLinkIndex,"mesh",ref,asm))
          items.set(id,part);
      }
    }
    return items;
  }, [standardBody, meshesByAsm, savedLinks, savedLinkIndex, removedLinkIds, version, year, northAmerica, japan, lightPack, padm, pasm, frontFit.suspensionOption, lampPr, frontFit.blade, frontFit.inlet, frontFit.sportExhaust, frontFit.chromeTip, frontFit.columnPr, frontFit.period, frontFit.bcmPr, frontFit.park, frontFit.rearOption, frontFit.camera, frontFit.startStop, frontFit.doorAudio, orvr, batteryPr]);
  const modelLinks = useMemo(() => standardBody ? savedLinks.map(link => {
    if (link.kind !== "mesh" || link.assemblyId !== "body" || link.note || link.skus.length !== 1 ||
        removedLinkIds.includes(link.id)) return link;
    const fix = linerCorrections.get(link.ref);
    return fix && link.skus[0] === "981-" + fix[0] ? { ...link, skus: ["981-" + fix[1]] } : link;
  }) : savedLinks, [standardBody, savedLinks, removedLinkIds]);
  const modelLinkIndex = useMemo(() => createModelOemLinkIndex(modelLinks), [modelLinks]);
  const catalogLinks = useMemo(() => {
    if (!assemblyParts.size) return modelLinks;
    const links:ModelOemLink[] = modelLinks.filter(link=>!assemblyParts.has(link.id) &&
      !(link.assemblyId==="pm-intake" && link.kind==="mesh" &&
        (link.ref==="tripo_part_0" || link.ref==="tripo_part_0_R") &&
        meshesByAsm["pm-intake"]?.includes("Air106__BoxL") && !meshesByAsm["pm-intake"]?.includes(link.ref)) &&
      !(link.assemblyId==="pm-intake" && link.kind==="mesh" && link.ref==="tripo_part_9" &&
        meshesByAsm["pm-engine"]?.includes("Engine981__cupHose") && !meshesByAsm["pm-intake"]?.includes(link.ref)) &&
      !(link.assemblyId==="pm-engine" && link.kind==="mesh" && replacedIntake107(link.ref,meshesByAsm["pm-engine"])) &&
      !(link.assemblyId==="pm-360-000" && link.kind==="mesh" && replacedPdkCooler(link.ref,meshesByAsm)) &&
      !(link.assemblyId==="pm-fuel" && link.kind==="mesh" && exhaustOwner(link.ref,savedLinks,removedLinkIds)!==link.ref));
    for (const [id,part] of assemblyParts) {
      const [,assemblyId,ref]=id.split(":");
      links.push({id,kind:"mesh",assemblyId,ref,skus:part.oem ? ["981-"+part.oem.replace(/[. ]/g,"")] : []});
    }
    return links;
  }, [modelLinks, assemblyParts, savedLinks, removedLinkIds, meshesByAsm]);
  const catalogLinkIndex = useMemo(() => createModelOemLinkIndex(catalogLinks), [catalogLinks]);
  const wheel = wheelCode(frontFit);
  const treadOwners = useMemo(() => {
    const aliases = new Map<string, string>();
    if (standardBody) for (const [ref, { owner }] of tireLayers) {
      if (owner !== ref && meshesByAsm.body?.includes(owner) && meshesByAsm.body.includes(ref) &&
          !removedLinkIds.includes("mesh:body:" + ref) && !findModelOemLink(modelLinkIndex, "mesh", ref, "body")) aliases.set(ref, owner);
    }
    return aliases;
  }, [standardBody, meshesByAsm.body, removedLinkIds, modelLinks, modelLinkIndex]);
  const displayRef = useCallback((item: ModelListItemBase) => {
    if (item.kind !== "mesh" || item.assemblyId !== "body") return item.ref;
    const owner = rearLampLenses.get(item.ref);
    return owner && owner !== item.ref && !findModelOemLink(modelLinkIndex, "mesh", item.ref, "body") &&
      !removedLinkIds.includes(`mesh:body:${item.ref}`) ? owner : item.ref;
  }, [modelLinks, modelLinkIndex, removedLinkIds, rearLampLenses]);
  const displaySkus = useCallback((item: ModelListItemBase) =>
    collectSkusForModelSelection(modelLinkIndex, { ...item, ref: displayRef(item) }),
  [modelLinks, modelLinkIndex, displayRef]);

  const [focus, setFocus] = useState<"front-bumper" | "rear-bumper" | "all">("all");
  const zone = standardBody && mode === "exterior" ? focus : "all";
  const frontView = zone === "front-bumper", rearView = zone === "rear-bumper";
  const electronicView = standardBody && mode === "xray" && xrayStructure === "electronics";
  const hasCooling = standardBody && garageLayers.some(l =>
    l.id === "pm-cooling" && l.glbRel === "petka-models/merged/cooling.glb");
  const hasCoolingSection = hasCooling || (!is991Model &&
    (powertrainCoolingMeshes(meshesByAsm).length > 0 || garageFlows.some(f => f.layer === "lines")));
  const coolingView = hasCoolingSection && mode === "xray" && xrayStructure === "cooling";
  const keys = is991Model ? null : electronicView ? frontElectronics(frontFit) : coolingView ? (hasCooling ? coolingKeys(frontFit.version) : new Set<string>()) : frontView ? frontKeys(frontFit) : null;
  const partKeys = keys && !frontFit.middle
    ? new Set([...keys].filter(k => k !== "duct" && !k.startsWith("middle")))
    : keys;

  const allXray = !is991Model && standardBody && mode==="xray" && xrayStructure==="all";
  const displayKeys = is991Model ? undefined : allXray ? new Set([...frontElectronics(frontFit),
    ...Array.from(hasCooling ? coolingKeys(version) : []).filter(k=>frontFit.middle || !k.startsWith("middle"))]) : partKeys;
  const dedicatedList = !!partKeys;
  const assemblyItemForMesh = useCallback((group: string, n: string): ModelListItem => {
    const linkedSkus = resolveModelOemSkus(catalogLinkIndex, {
      kind: "mesh",
      ref: n,
      assemblyId: group,
    });
    const rear = assemblyParts.get("mesh:" + group + ":" + n);
    const cap = rear ? { title: rear.name, detail: rear.oem || ((isDrivePart(n) || n.startsWith("Air106__")) && rear.alternate || "零件号待核对") }
      : formatModelChildCaption(n, linkedSkus, getPartLookup(linkedSkus));
    return {
      rear,
      key: `mesh:${group}:${n}`,
      label: cap.title,
      kind: "mesh" as const,
      ref: n,
      meshName: n,
      assemblyId: group,
      linkedSkus,
      oemPointer: cap.detail,
    };
  }, [catalogLinkIndex, getPartLookup, assemblyParts]);
  // These controls are local to the model list, never the saved calibration.
  const inspectParts = active && standardBody && !is991Model && mode === "xray" && rightTab === "model";
  const currentPart = inspectParts && selectedAssemblyId && selectedAssemblyId !== "body" &&
    selectedMeshName && meshesByAsm[selectedAssemblyId]?.includes(selectedMeshName)
    ? `mesh:${selectedAssemblyId}:${selectedMeshName}` : null;
  const only = isolating ? currentPart : null;
  const partView = useMemo(() => inspectParts && (only || hiddenParts.size)
    ? { only, hidden: hiddenParts } : undefined, [inspectParts, only, hiddenParts]);

  function resetPartView() {
    setIsolating(false);
    setHiddenParts(prev => prev.size ? new Set() : prev);
  }
  useEffect(resetPartView, [inspectParts, xrayStructure, version]);
  useEffect(() => {
    if (!currentPart) setIsolating(false);
  }, [currentPart]);

  function togglePart(key: string) {
    setIsolating(false);
    setHiddenParts(prev => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  const catalogParts = parts;
  const modelItems = useMemo(() => {
    if (is991Model) {
      const validSkus = new Set(catalogParts.map((p) => p.sku));
      if (mode === "xray") {
        const layerById = new Map(garageLayers.map((l) => [l.id, l]));
        const entries = CARRERA_991_XRAY_ASSEMBLIES.filter(
          (meta) =>
            (!hideBiw || meta.structure !== "biw") &&
            (xrayStructure === "all" || meta.structure === xrayStructure),
        );
        return entries.map((meta): ModelListItem => {
          const loaded = layerById.get(meta.id);
          const isMissing = meta.modelStatus === "missing" || !loaded;
          const base: ModelListItemBase = {
            key: `asm:${meta.id}`,
            label: meta.label,
            kind: "assembly",
            ref: meta.id,
            assemblyId: meta.id,
          };
          const userSkus = displaySkus(base);
          const mergedSkus = [
            ...new Set([
              ...userSkus,
              ...meta.defaultSkus.filter((s) => validSkus.has(s)),
            ]),
          ];
          const subParts = carrera991SubPartsByAssembly(meta.id);
          const oemSummary = formatModelOemPointer(
            mergedSkus,
            getPartLookup(mergedSkus),
          );
          const subSummary =
            subParts.length > 0
              ? mergedSkus.length > 0
                ? `${subParts.length} 分件 · ${oemSummary}`
                : `${subParts.length} 分件 · ${subParts[0].oemNumber}`
              : oemSummary;
          return {
            ...base,
            linkedSkus: mergedSkus,
            oemPointer: isMissing
              ? mergedSkus.length > 0
                ? `模型缺失 · ${oemSummary}`
                : "模型缺失"
              : subSummary,
            missingModel: isMissing ? meta.statusNote : undefined,
            modelStatusNote: !isMissing ? meta.statusNote : undefined,
          };
        });
      }
      const entries = CARRERA_991_PARTS.filter((part) =>
        mode === "interior" ? part.section === "interior" : true,
      );
      return entries.map((part): ModelListItem => {
        const base = bodyMeshItem(part.meshName);
        const userSkus = displaySkus(base);
        const mergedSkus = [
          ...new Set([
            ...userSkus,
            ...part.defaultSkus.filter((s) => validSkus.has(s)),
          ]),
        ];
        return {
          ...base,
          label: part.label,
          linkedSkus: mergedSkus,
          oemMeta: part.oemMeta,
          oemPointer:
            mergedSkus.length > 0
              ? formatModelOemPointer(mergedSkus, getPartLookup(mergedSkus))
              : (part.oemMeta?.oemNumber ?? "未关联"),
        };
      });
    }
    if (coolingView && dedicatedList) {
      const items = powertrainCoolingMeshes(meshesByAsm).map(({id,name}) => assemblyItemForMesh(id, name));
      // Keep the saved flow layer IDs and OEM links intact.
      for (const f of garageFlows) {
        if (f.layer !== "lines") continue;
        const row: ModelListItemBase = { key: "flow:"+f.id, label: f.label || f.id, kind: "flow", ref: f.id, assemblyId: null };
        const linkedSkus = displaySkus(row);
        items.push({ ...row, linkedSkus, oemPointer: formatModelOemPointer(linkedSkus, getPartLookup(linkedSkus)) });
      }
      return items;
    }
    if (dedicatedList) return [];
    const doorView = standardBody && mode === "interior" && interiorZone === "door-trim";
    const allCabin = standardBody && mode === "interior" && interiorZone === "all";
    const parts = standardBody && (mode === "exterior" || doorView || allCabin ||
      (mode === "xray" && (xrayStructure === "air" || xrayStructure === "all")))
      ? rearParts(frontFit, !rearView, meshesByAsm.body) : [];
    function rearItem(rear: typeof parts[number], item = bodyMeshItem(rear.target)): ModelListItem {
      const nameFirst = doorView || allCabin || item.ref.startsWith("Cabin__console__centerConsole__interior_") || item.ref.startsWith("Cabin__console__manualShifter__") || storageRef(item.ref) || rear.name.includes("轮罩");
      return { ...item, rear, label: nameFirst ? rear.name : rear.oem || rear.name,
        oemPointer: !rear.oem ? "零件号待核对" : nameFirst ? rear.oem : rear.name,
        linkedSkus: rear.oem ? ["981-" + rear.oem.replace(/[. ]/g, "")] : [] };
    }
    const cabinParts = doorView || allCabin ? parts.filter(p => !isDoorPane(p.target)) : [];
    if (doorView) return doorParts(cabinParts, meshesByAsm.body ?? [], frontFit).map(part => rearItem(part));
    if (rearView) return parts.map(part => rearItem(part));
    const byTarget = new Map(parts.map(p => [p.target, p]));
    const base = modelItemsForView({
      fit: frontFit,
      mode,
      xrayStructure,
      interiorZone,
      meshesByAsm,
      layers: garageLayers,
      flows: garageFlows,
      modelLinks, treadOwners,
    });
    if (standardBody && mode === "xray" && (xrayStructure === "air" || xrayStructure === "all") && meshesByAsm.body) {
      base.push(...meshesByAsm.body.filter(isSideIntakeFrame).map(bodyMeshItem));
    }
    if (standardBody && mode === "exterior") {
      for (const { id, replaced, meshes } of sharedRear(frontFit.version)) {
        if (!meshesByAsm.body || meshesByAsm.body.includes(replaced[0])) continue;
        for (const ref of meshesByAsm[id] ?? []) {
          if (meshes.includes(ref)) base.push({ ...bodyMeshItem(ref), key: "mesh:" + id + ":" + ref, assemblyId: id });
        }
      }
    }
    const doors = allCabin ? doorParts(cabinParts,meshesByAsm.body ?? [],frontFit) : [];
    const inside = new Map(doors.map(p => [p.target,p]));
    if (allCabin) {
      for (const p of cabinParts) if (doorExterior(p.target) && meshesByAsm.body?.includes(p.target)) {
        inside.set(p.target,p);
        base.push(bodyMeshItem(p.target));
      }
      for (const p of doors) if (p.target.startsWith("Door981__")) base.push(bodyMeshItem(p.target));
    }
    const centerView = standardBody && mode === "interior" && (allCabin || interiorZone === "console");
    const linerView = standardBody && mode === "interior" && (allCabin || interiorZone === "liner");
    const seatView = standardBody && mode === "interior" && interiorZone === "seats";
    const rows = centerView || linerView || seatView ? base.filter(item => {
      if (item.kind !== "mesh" || item.assemblyId !== "body") return true;
      if (legacyStriker(item.ref)) return false;
      const door = allCabin && allDoorOwner(item.ref,modelLinks,removedLinkIds);
      if (door && door !== item.ref && (inside.has(door) || !doorPartVisible(door,frontFit))) return false;
      const owner = centerOwner(item.ref,modelLinks,frontFit,removedLinkIds);
      if (owner !== item.ref || (frontFit.version === "spyder" && flapOwner(item.ref)) || gpsVisible(item.ref,frontFit) === false || windVisible(item.ref,frontFit) === false || (!frontFit.floorMats && isFloorMat(owner)) || (isFloorNet(owner) && !hasFloorNet(frontFit))) return false;
      if (!centerView) return true;
      return !cabinBackdrop(owner) && pedalVisible(owner,frontFit) !== false && (frontFit.chrono || owner !== timer) && pocketVisible(owner,frontFit) !== false && controlVisible(owner,frontFit) !== false && stalkVisible(owner,frontFit) !== false;
    }) : base;
    return rows.map((item): ModelListItem => {
      if (mode === "exterior" && item.kind === "mesh" && item.assemblyId !== "body" && item.assemblyId)
        return assemblyItemForMesh(item.assemblyId, item.ref);
      const door = inside.get(item.ref);
      if (door && item.assemblyId === "body") return rearItem(door,item);
      const linkedSkus = displaySkus(item);
      if (item.kind === "mesh") {
        const auto = !linkedSkus.length && !removedLinkIds.includes("mesh:body:" + item.ref);
        const central = standardBody && mode === "interior" && item.assemblyId === "body" &&
          (upperPillarPart(item.ref, frontFit) ?? visorPart(item.ref,frontFit) ?? pillarPart(item.ref,frontFit) ?? barPart(item.ref,frontFit) ?? flapPart(item.ref) ?? windPart(item.ref,frontFit) ??
           foldedRoofPart(item.ref, frontFit, vehicle?.top) ?? engineTrimPart(item.ref,frontFit) ?? (centerView && centerPart(item.ref,frontFit)));
        if (central && (auto || (linkedSkus.length === 1 && linkedSkus[0] === central.oldSeed &&
            !findModelOemLink(modelLinkIndex, "mesh", item.ref, "body")?.note))) {
          return rearItem({ target: item.ref, name: central.name, pos: central.pos, oem: central.oem,
            alternate: central.alternate ?? "", successor: null, eur: undefined },item);
        }
        const trim = standardBody && mode === "interior" && item.assemblyId === "body" && cabinTrimPart(item.ref,frontFit,meshesByAsm.body);
        if (trim && (auto || (linkedSkus.length === 1 &&
            (linkedSkus[0] === trim.oldSeed || linkedSkus[0] === "981-" + trim.oem.replaceAll(".", "")) &&
            !findModelOemLink(modelLinkIndex, "mesh", item.ref, "body")?.note))) {
          return rearItem({ target: item.ref, name: trim.name, pos: trim.pos, oem: trim.oem,
            alternate: trim.alternate ?? "", successor: null, eur: undefined }, item);
        }
        if (!allCabin && parts.length && item.assemblyId === "body") {
          const key = rearKey(item.ref, frontFit);
          const targetKey = key ?? displayRef(item);
          const seeded = linkedSkus.length === 1 && rearSeeds.get(targetKey) === linkedSkus[0] &&
            !findModelOemLink(modelLinkIndex, "mesh", displayRef(item), "body")?.note;
          if (auto || seeded) {
            const rear = byTarget.get(targetKey);
            if (rear) return rearItem(rear, item);
          }
          const cover = item.ref.startsWith("Exterior__front-bumper__") && item.ref.endsWith("__part_001__Car_Paint") &&
            linkedSkus.length === 1 && linkedSkus[0] === "981-98150501150";
          let target = auto ? inletFrames.get(item.ref) : undefined;
          const zones = auto && lampRows?.get(item.ref);
          if (zones) {
            const side = zones.includes("outerL") ? "左" : zones.includes("outerR") ? "右" : "";
            const label = side ? side + "前灯组" : "前灯透光件";
            const oemPointer = !frontFit.lampPr ? "主灯待选灯型" : !frontFit.lampTraffic ? "主灯待选通行方向" :
              zones.filter(z => z.startsWith("main")).map(z => frontLampPart(z, frontFit)?.oem).filter(Boolean).join(" / ") || "主灯待核对";
            return { ...item, linkedSkus, label, oemPointer, lampGroup: true };
          }
          const seal = auto && parkSeals.get(item.ref);
          if (seal) target = "ring";
          if (cover) target = "cover";
          if (auto && !key && towLayers.has(item.ref)) target = "tow";
          const front = target && frontRows(frontFit, target).find(row => matchesFit(row, frontFit));
          if (front) {
            const label = [front.oem, front.finish].filter(Boolean).join(" ");
            const part = seal ? { ...front, name: seal + "内侧" + front.name, pr: frontFit.camera ? "638" : "636" } : front;
            return { ...item, front: part, label, oemPointer: part.name, linkedSkus: ["981-" + front.oem.replaceAll(".", "")] };
          }
        }
        const capLabel = standardBody && item.assemblyId === "body" && centerCaps.get(item.ref);
        if (capLabel && auto) {
          if (!wheel) return { ...item, label: capLabel, linkedSkus, oemPointer: "待选轮胎规格" };
          const oem = wheels[wheel].cap, pr = wheelPrLabel(wheel) + " / " + wheels[wheel].capPr;
          return { ...item, label: capLabel, wheelPart: { oem, pr }, oemPointer: oem,
            linkedSkus: ["981-" + oem.replace(/[. ]/g, "")] };
        }
        const brake = standardBody && item.assemblyId === "body" && linkedSkus.length === 1 && brakeModels.get(item.ref);
        if (brake && linkedSkus[0] === "981-" + brake.seed && !findModelOemLink(modelLinkIndex, "mesh", item.ref, "body")?.note) {
          const blade = frontFit.version === "boxster-sport" && frontFit.inlet === "011" ? null : frontFit.blade;
          const oem = frontFit.version === "spyder" ? brake.spyder : blade === "008" ? brake.base :
            blade === "009" ? brake.s : brake.s === brake.base ? brake.s : "";
          return { ...item, label: brake.label, wheelPart: { oem, pr: "-450 · 非陶瓷制动系统" }, oemPointer: oem || "待核对",
            linkedSkus: oem ? ["981-" + oem.replaceAll(".", "")] : [] };
        }
        const hub = standardBody && item.assemblyId === "body" && linkedSkus.length === 1 &&
          linkedSkus[0] === "981-98104460223" &&
          /^Exterior__other__SM_Hub_L_0000_Morph(003_W|002_HR)_R(003|004)_MAT_Hub_0$/.exec(item.ref);
        if (hub && !findModelOemLink(modelLinkIndex, "mesh", item.ref, "body")?.note) {
          const front = hub[1] === "003_W", rim = front ? "front" : "rear";
          const label = (hub[2] === "003" ? "左" : "右") + (front ? "前" : "后") + "轮毂";
          if (!wheel) return { ...item, label, linkedSkus: [], oemPointer: "待选轮胎规格" };
          const sku = "981-" + wheels[wheel][rim][0].replace(/[. ]/g, "");
          return { ...item, label, rim, linkedSkus: wheel === "423" ? linkedSkus : [sku],
            oemPointer: wheels[wheel].inch + "″ " + wheels[wheel].style };
        }
        const tire = standardBody && item.assemblyId === "body" ? tireLayers.get(item.ref) : undefined;
        const merged = tire?.title && treadOwners.has(tire.peer);
        const rear = !!tire?.owner.endsWith("后轮胎");
        const tireLabel = merged && wheel ? tire.title + " · " + tireSize(wheel, rear) : merged ? tire.title : tire?.label;
        if (merged && auto && tireLabel) {
          return { ...item, linkedSkus, label: tireLabel, tire: rear ? "rear" : "front",
            oemPointer: wheel ? tireQuote(wheel, rear) ?? "单价待补" : "待选轮胎规格" };
        }
        const cap = formatModelChildCaption(
          item.meshName ?? item.label,
          linkedSkus,
          getPartLookup(linkedSkus),
        );
        return {
          ...item,
          linkedSkus,
          label: capLabel || tireLabel || cap.title,
          oemPointer: cap.detail,
        };
      }
      return {
        ...item,
        linkedSkus,
        oemPointer: formatModelOemPointer(linkedSkus, getPartLookup(linkedSkus)),
      };
    });
  }, [
    mode,
    xrayStructure,
    interiorZone,
    meshesByAsm,
    garageLayers,
    garageFlows,
    modelLinks, modelLinkIndex,
    getPartLookup,
    displaySkus,
    standardBody, is991Model, hideBiw, catalogParts, treadOwners, rearView, coolingView, dedicatedList, assemblyItemForMesh, frontFit, wheel, removedLinkIds, lampRows, vehicle?.top,
  ]);

  const sectionMeshes=useMemo(()=>{
    if(mode!=="xray" || xrayStructure==="all")return meshesByAsm;
    const filtered:Record<string,string[]>={};
    for(const layer of garageLayers){
      const owner=layer.garageStructure ?? "mechanical";
      filtered[layer.id]=(meshesByAsm[layer.id] ?? []).filter(n=>
        (xrayMeshSection(layer.id,n) ?? owner)===xrayStructure);
    }
    return filtered;
  },[garageLayers,meshesByAsm,mode,xrayStructure]);
  const expandedChildren = useMemo((): ModelListItem[] => {
    if (is991Model) {
      if (!expandedAssemblyId) return [];
      const validSkus = new Set(catalogParts.map((p) => p.sku));
      const seeded = carrera991SubPartsByAssembly(expandedAssemblyId);
      const loaded = sectionMeshes[expandedAssemblyId] ?? [];
      const orderedNames: string[] = [];
      const seen = new Set<string>();
      for (const sp of seeded) {
        orderedNames.push(sp.meshName);
        seen.add(sp.meshName);
      }
      for (const nm of [...loaded].sort((a, b) => a.localeCompare(b))) {
        if (!seen.has(nm) && !carrera991SubPartByMesh(expandedAssemblyId, nm)) {
          orderedNames.push(nm);
          seen.add(nm);
        }
      }
      return orderedNames.map((meshName): ModelListItem => {
        const meta = carrera991SubPartByMesh(expandedAssemblyId, meshName);
        const base: ModelListItemBase = {
          key: `mesh:${expandedAssemblyId}:${meshName}`,
          label: meta?.nameZh ?? meshName,
          kind: "mesh",
          ref: meshName,
          meshName,
          assemblyId: expandedAssemblyId,
          oemMeta: meta,
        };
        const userSkus = displaySkus(base);
        const mergedSkus = [
          ...new Set([
            ...userSkus,
            ...(meta?.defaultSkus ?? []).filter((s) => validSkus.has(s)),
          ]),
        ];
        return {
          ...base,
          linkedSkus: mergedSkus,
          oemPointer: meta?.oemNumber ?? (
            mergedSkus.length > 0
              ? formatModelOemPointer(mergedSkus, getPartLookup(mergedSkus))
              : "未关联"
          ),
        };
      });
    }
    const groups=electronicView ? Array.from(electronicMeshAssemblies) : expandedAssemblyId ? [expandedAssemblyId] : [];
    return groups.flatMap(group=>[...(sectionMeshes[group] ?? [])]
      .sort((a, b) => a.localeCompare(b))
      .map(n => assemblyItemForMesh(group, n)));
  }, [is991Model, catalogParts, displaySkus, getPartLookup, electronicView, expandedAssemblyId, sectionMeshes, assemblyItemForMesh]);

  useEffect(() => {
    if (!viewerPick || rightTab !== "model") return;
    const list = modelListRef.current;
    const row = list?.querySelector<HTMLButtonElement>(`[data-model-key="${CSS.escape(viewerPick.key)}"]`);
    if (!list || !row) return;
    // Scroll only the parts list so the clicked model stays in place.
    list.scrollTop += row.getBoundingClientRect().top -
      list.getBoundingClientRect().top - list.clientTop - 8;
    setViewerPick(null);
  }, [viewerPick, rightTab, modelItems, expandedChildren, expandedChildKey]);

  const consumableRows = useMemo(
    () => buildGarageConsumablesList(parts, { carGeneration: activeProfile.generation }),
    [parts, activeProfile.generation],
  );

  function partForModelItem(item: Pick<ModelListItem, "linkedSkus">): Part | null {
    const sku = item.linkedSkus[0];
    if (!sku) return null;
    const lookup = getPartLookup(item.linkedSkus);
    return "bySku" in lookup ? lookup.bySku.get(sku) ?? null : lookup.find(p => p.sku === sku) ?? null;
  }

  function aftermarketLines(p: Part | null): string[] {
    if (!p) return [];
    // 平替价来自 Design911 站点，多为 GBP；OEM 价仍用 price_note（teile/PETKA EUR/GBP）
    const amNote = /design911=alts/i.test(p.price_note ?? "")
      ? "currency=GBP"
      : p.price_note;
    if (p.aftermarket_quotes?.length) {
      return p.aftermarket_quotes.map(
        (q) => `${q.brand} ${formatMoney(q.price, amNote, fx)}`,
      );
    }
    if (p.aftermarket_price != null) {
      return [`副厂 ${formatMoney(p.aftermarket_price, amNote, fx)}`];
    }
    return [];
  }

  /** 点选子模型：展开价格；不直接弹关联窗 */
  function selectChildPart(
    item: ModelListItem,
    opts?: { toggle?: boolean },
  ) {
    highlightItem(item);
    if (opts?.toggle === false) setExpandedChildKey(item.key);
    else setExpandedChildKey((prev) => (prev === item.key ? null : item.key));
    setSelectedKey(null);
  }

  const oemSearch = useMemo(() => createOemSearch(parts), [parts]);
  const oemSuggestions = useMemo(
    () => oemDialog || partOemEdit ? oemSearch.suggest(oemDraft) : [],
    [oemSearch, oemDialog, partOemEdit, oemDraft],
  );

  const bodyPaintHex = resolveBodyPaintHex(vehicle?.paint_name);
  const bodyPaintPbr = resolveBodyPaintPbr(vehicle?.paint_name);
  const softTopHex = resolveSoftTopHex(vehicle?.top);
  const interiorHex = resolveInteriorHex(vehicle?.interior);

  const bodyOk = Boolean(garage?.bodyShell?.present && garage.bodyShell.rel);
  const hasScene = bodyOk || garageLayers.length > 0;
  const cabinView = mode === "interior";

  /** Bake 姿态只读；本页不提供拖动微调。 */
  const previewTransforms = useMemo(() => {
    const next: Record<string, XrayTransform> = {};
    if (!garage) return next;
    for (const layer of garage.layers ?? []) {
      if (layer.transform) next[layer.id] = layer.transform;
    }
    for (const a of garage.assemblies) {
      if (a.transform) next[a.id] = a.transform;
    }
    return next;
  }, [garage]);

  function clearSelection() {
    setSelectedKey(null);
    clearModelHighlight();
    setExpandedAssemblyId(null);
    setExpandedChildKey(null);
    setViewerPick(null);
  }

  function clearModelHighlight() {
    setSelectedMeshName(null);
    setSelectedAssemblyId(null);
    setLinkedMeshNames(null);
    setLinkedAssemblyIds(null);
  }

  /** 点 OEM：高亮所有挂到该 sku 的模型（多模型 → 一 OEM）。 */
  function highlightForSku(sku: string) {
    const models = findModelsForSku(catalogLinks, sku);
    const meshNames = new Set<string>();
    const asmIds = new Set<string>();
    for (const m of models) {
      if (m.kind === "mesh") {
        meshNames.add(m.ref);
        if (m.assemblyId) asmIds.add(m.assemblyId);
      } else if (m.kind === "assembly") {
        asmIds.add(m.ref);
      }
    }
    if (is991Model && meshNames.size === 0 && asmIds.size === 0) {
      if (mode === "xray") {
        const loadedIds = new Set(garageLayers.map((l) => l.id));
        for (const a of CARRERA_991_XRAY_ASSEMBLIES) {
          if (
            a.modelStatus !== "missing" &&
            loadedIds.has(a.id) &&
            a.defaultSkus.includes(sku)
          ) {
            asmIds.add(a.id);
          }
        }
      } else {
        for (const part of CARRERA_991_PARTS) {
          if (part.defaultSkus.includes(sku)) meshNames.add(part.meshName);
        }
      }
    }
    const multiple = meshNames.size > 1 || asmIds.size > 1;
    setSelectedMeshName(multiple ? null : [...meshNames][0] ?? null);
    setSelectedAssemblyId(multiple ? null : [...asmIds][0] ?? (meshNames.size ? "body" : null));
    setLinkedMeshNames(multiple && meshNames.size ? meshNames : null);
    setLinkedAssemblyIds(multiple && asmIds.size ? asmIds : null);
  }

  function selectModelItem(item: ModelListItem) {
    if (is991Model && item.kind === "assembly" && item.assemblyId) {
      setLinkedMeshNames(null);
      setLinkedAssemblyIds(null);
      setMode("xray");
      if (item.missingModel) {
        clearModelHighlight();
        setExpandedAssemblyId(null);
      } else {
        setSelectedAssemblyId(item.assemblyId);
        setSelectedMeshName(null);
        setExpandedAssemblyId((prev) =>
          prev === item.assemblyId ? null : item.assemblyId!,
        );
      }
      setExpandedChildKey((prev) => (prev === item.key ? null : item.key));
      setRightTab("model");
      setSelectedKey(null);
      return;
    }
    if (item.kind === "assembly" && item.assemblyId) {
      setLinkedMeshNames(null);
      setLinkedAssemblyIds(null);
      if (
        mode !== "interior" ||
        !garageLayers.find(layer => layer.id === item.assemblyId)?.interiorZone
      ) {
        setMode("xray");
        setXrayStructure(
          xrayStructureForAssemblyPick(
            garageLayers,
            item.assemblyId,
            xrayStructure,
          ),
        );
      }
      setSelectedAssemblyId(item.assemblyId);
      setSelectedMeshName(null);
      setExpandedAssemblyId((prev) =>
        prev === item.assemblyId ? null : item.assemblyId!,
      );
      setRightTab("model");
      setSelectedKey(null);
      return;
    }

    if (item.key === expandedChildKey && lampRows?.has(item.ref)) {
      setExpandedChildKey(null);
      clearModelHighlight();
      return;
    }
    selectChildPart(item);
  }

  function openOemDialog(item: ModelListItem) {
    setPartOemEdit(null);
    setOemDialogErr(null);
    const p = partForModelItem(item);
    setOemDraft(item.oemMeta?.oemNumber || item.wheelPart?.oem || item.rear?.oem || item.front?.oem || p?.oem_number?.trim() || "");
    setOemDialog(item);
    highlightItem(item);
  }

  function highlightItem(item: ModelListItem) {
    if (item.kind === "mesh" && item.meshName) {
      setSelectedMeshName(item.meshName);
      setSelectedAssemblyId(item.assemblyId ?? "body");
    } else if (item.kind === "flow") {
      clearModelHighlight();
    }
    setLinkedMeshNames(null);
    setLinkedAssemblyIds(null);
  }

  function openPartOemDialog(row: (typeof consumableRows)[number]) {
    const sku = row.skus[0];
    if (!sku) return;
    setOemDialog(null);
    setOemDialogErr(null);
    setOemDraft(row.oem_number?.trim() || "");
    setPartOemEdit({ sku, label: row.name_zh });
  }

  function closeOemDialog() {
    if (oemSaving) return;
    setOemDialog(null);
    setPartOemEdit(null);
    setOemDialogErr(null);
    setOemDraft("");
  }

  async function savePartOemDialog() {
    if (!partOemEdit) return;
    const oem = oemDraft.trim();
    setOemSaving(true);
    setOemDialogErr(null);
    try {
      const updated = await api().updatePartNames!({
        sku: partOemEdit.sku,
        oem_number: oem || null,
      });
      if (!updated) {
        setOemDialogErr(`未找到零件 sku=${partOemEdit.sku}`);
        return;
      }
      const next = await loadParts();
      setParts(next);
      closeOemDialog();
    } catch (e) {
      setOemDialogErr(String(e));
    } finally {
      setOemSaving(false);
    }
  }

  async function saveOemDialog() {
    if (!oemDialog) return;
    const oem = oemDraft.trim();
    setOemSaving(true);
    setOemDialogErr(null);
    try {
      if (!oem) {
        const next = await api().modelOemLinksRemove!(
          oemDialog.kind as ModelOemKind,
          oemDialog.ref,
          undefined,
          oemDialog.assemblyId,
        );
        updateModelLinks(next);
      } else {
        const sku = oemSearch.find(oem);
        if (!sku) {
          setOemDialogErr("本机零件库未找到该 OEM");
          return;
        }
        const next = await api().modelOemLinksUpsert!({
          kind: oemDialog.kind as ModelOemKind,
          ref: oemDialog.ref,
          assemblyId: oemDialog.assemblyId,
          skus: [sku],
          note: brakeModels.has(oemDialog.ref) || oemDialog.assemblyId?.startsWith("pm-807-00") ? "手动关联" : undefined,
        });
        updateModelLinks(next);
      }
      setOemDialog(null);
      setOemDraft("");
    } catch (e) {
      setOemDialogErr(String(e));
    } finally {
      setOemSaving(false);
    }
  }

  /** 零件/消耗品：点击展开详情（与模型子块同款手风琴）。 */
  function selectOemRow(key: string, skus: readonly string[]) {
    if (selectedKey === key) {
      setSelectedKey(null);
      clearModelHighlight();
      return;
    }
    setSelectedKey(key);
    const sku = skus[0];
    if (sku) highlightForSku(sku);
    else clearModelHighlight();
  }

  function renderOemRowExpand(row: (typeof consumableRows)[number]) {
    const p = row.parts[0] ?? null;
    const oemDisp = p
      ? formatMoneyDisplay(p.oem_price, p.price_note, fx)
      : null;
    const am = aftermarketLines(p);
    const notesDisp = applyIntervalKindMarker(p?.notes, "hard");
    return (
      <div className="parts-browser-part-expand">
        <p>
          <span className="muted">PART NO.</span>{" "}
          {row.oem_number ?? "—"}
        </p>
        <p>
          <span className="muted">OEM 价</span> {oemDisp?.primary ?? "—"}
        </p>
        <p>
          <span className="muted">副厂</span>{" "}
          {am.length ? am.join(" · ") : "—"}
        </p>
        <p>
          <span className="muted">寿命</span> {formatConsumableLife(p)}
        </p>
        {notesDisp ? <p>{notesDisp}</p> : null}
        <button
          type="button"
          className="primary"
          disabled={!row.skus[0]}
          onClick={(e) => {
            e.stopPropagation();
            openPartOemDialog(row);
          }}
        >
          关联
        </button>
      </div>
    );
  }

  // 画布拾取只更新选中和清单定位，不切换视图、分区或右侧分栏。
  function onPickFromViewer(
    meshName: string,
    _path: string,
    assemblyId: string | null,
    lamp?: LampHit,
  ) {
    if (is991Model) {
      if (assemblyId && assemblyId !== "body") {
        setLinkedMeshNames(null);
        setLinkedAssemblyIds(null);
        setSelectedAssemblyId(assemblyId);
        setSelectedKey(null);
        const subMeta = meshName ? carrera991SubPartByMesh(assemblyId, meshName) : undefined;
        if (subMeta) {
          setSelectedMeshName(subMeta.meshName);
          setExpandedAssemblyId(assemblyId);
          const key = `mesh:${assemblyId}:${subMeta.meshName}`;
          setViewerPick({ key });
          setExpandedChildKey(key);
        } else {
          setSelectedMeshName(null);
          setExpandedAssemblyId(assemblyId);
          const key = `asm:${assemblyId}`;
          setViewerPick({ key });
          setExpandedChildKey(key);
        }
        return;
      }
      const normalized = normalizeCarrera991PickRef(meshName);
      setLinkedMeshNames(null);
      setLinkedAssemblyIds(null);
      setSelectedMeshName(normalized);
      setSelectedAssemblyId("body");
      setExpandedAssemblyId(null);
      setSelectedKey(null);
      const key = `mesh:${normalized}`;
      setViewerPick({ key });
      setExpandedChildKey(key);
      return;
    }
    if (electronicView && assemblyId && electronicMeshAssemblies.has(assemblyId)) {
      const item=expandedChildren.find(c=>c.assemblyId===assemblyId && c.meshName===meshName);
      if(item){
        selectChildPart(item,{toggle:false});
        setViewerPick({key:item.key});
      }
      return;
    }
    if ((partKeys && !(coolingView && assemblyId && !meshName.startsWith(frontPrefix) && coolingMeshAssemblies.has(assemblyId))) || (allXray && meshName.startsWith(frontPrefix))) {
      if (!meshName.startsWith(frontPrefix)) return;
      clearModelHighlight();
      setSelectedKey(null);
      setSelectedMeshName(meshName);
      setExpandedChildKey(null);
      setSelectedAssemblyId(coolingView || assemblyId==="pm-cooling" ? "pm-cooling" : "body");
      return;
    }
    const asm = assemblyId || "body";
    if (asm === "body") meshName = treadOwners.get(meshName) ?? meshName;
    setLinkedMeshNames(null);
    setLinkedAssemblyIds(null);
    setSelectedMeshName(meshName);
    setSelectedAssemblyId(asm);
    setSelectedKey(null);

    const sharedExterior = mode === "exterior" && zone === "all" &&
      sharedRear(frontFit.version).some(g => g.id === asm && g.meshes.includes(meshName));
    setExpandedAssemblyId(asm === "body" || sharedExterior || coolingView ? null : asm);

    const key = asm === "body" ? `mesh:${meshName}` : `mesh:${asm}:${meshName}`;
    setViewerPick({ key });
    setExpandedChildKey(key);
    setLampRegion(lamp);
  }

  const listCount =
    rightTab === "model"
      ? modelItems.length + (displayKeys?.size ?? 0) +
        (expandedAssemblyId || electronicView ? expandedChildren.length : 0)
      : consumableRows.length;

  function renderChild(child:ModelListItem) {
    const open = expandedChildKey === child.key;
    return (
      <li key={child.key}>
        <button
          type="button"
          data-model-key={child.key}
          className={
            child.assemblyId === selectedAssemblyId && child.meshName === selectedMeshName
              ? "parts-browser-item active"
              : "parts-browser-item"
          }
          onClick={() => selectChildPart(child)}
          aria-expanded={open}
        >
          <strong>
            {open ? "▾" : "▸"} {child.label}
          </strong>
          <span className="muted">
            {child.oemPointer}
            {only === child.key ? " · 独显" : hiddenParts.has(child.key) ? " · 已隐藏" : ""}
          </span>
        </button>
        {open ? renderModelPartExpand(child) : null}
      </li>
    );
  }

  function priceForSku(sku: string | null) {
    if (!sku) return null;
    const part = partForModelItem({ linkedSkus: [sku] });
    if (!part || part.sku !== sku || part.oem_number?.replace(/[.\s-]/g, "") !== sku.slice(4) ||
        !/currency=[A-Z]{3}/.test(part.price_note ?? "")) return null;
    const price = formatMoneyDisplay(part.oem_price, part.price_note, fx);
    return price.cny == null ? null : { oem: part.oem_number, value: price.primary };
  }

  function referencePrice(sku: string | null, kind = "后继号", label = "参考价 ") {
    const price = priceForSku(sku);
    return price && `${kind} ${price.oem} · ${label}${price.value}`;
  }

  function controlPrice(oem: string, eur: number | null, pricedAs: string | null) {
    const id = oem.replaceAll(".", "");
    const p = partForModelItem({ linkedSkus: ["981-" + id] });
    const older = pricedAs === id && eur != null && p?.price_as_of && p.price_as_of < "2026-12-14" &&
      p.price_note?.includes("source=teile") && p.notes?.includes("teile.com 快照");
    if (!older && p?.sku === "981-" + id && p.oem_number?.replace(/[.\s-]/g, "") === id &&
        p.oem_price != null && /currency=[A-Z]{3}/.test(p.price_note ?? "")) {
      return formatMoney(p.oem_price, p.price_note, fx);
    }
    if (eur == null) return null;
    const price = formatMoney(eur, "currency=EUR", fx);
    return pricedAs && pricedAs !== id ? "后继号 " + pricedAs + " · " + price : price;
  }

  function renderLampRegion(region: LampRegion) {
    const row = frontLampPart(region, frontFit);
    const control = row && controlKeys.includes(region) ? controlPrice(row.oem, row.eur, row.pricedAs) : null;
    const p = row && !control ? partForModelItem({ linkedSkus: ["981-" + row.oem.replaceAll(".", "")] }) : null;
    const exact = p?.sku === "981-" + row?.oem.replaceAll(".", "") &&
      p?.oem_number?.replace(/[.\s-]/g, "") === p.sku.slice(4);
    const price = p && exact && /currency=[A-Z]{3}/.test(p.price_note ?? "")
      ? formatMoneyDisplay(p.oem_price, p.price_note, fx) : null;
    const successors: Record<string, string> = {
      "31100": "31101", "31200": "31201", "20100": "20101", "20200": "20201", "31500": "31501", "11106": "11109", "11206": "11208", "22104": "22108", "22204": "22208", "23104": "23109", "23204": "23209",
      "22180": "22182", "22280": "22282", "26100": "26103", "26101": "26103", "26200": "26203", "26201": "26203",
    };
    const current = row?.oem.replaceAll(".", "");
    const next = !/^(lower|outer)/.test(region) && current?.startsWith("981631") && (!p || exact && p.oem_price == null)
      ? successors[current.slice(6)] : null;
    const successorSku = next ? "981-981631" + next : null;
    const quote = referencePrice(successorSku, "后继号", "");
    const reference = row?.eur != null ? formatMoneyDisplay(row.eur, "currency=EUR", fx) : null;
    const successor = row && row.pricedAs !== row.oem.replaceAll(".", "");
    const name = (region.endsWith("L") ? "左" : "右") + (region.startsWith("main") ? "主大灯" : region.startsWith("hood") ? "主大灯后盖" : region.startsWith("outer") ? "侧灯" : "下部辅助灯总成");
    return <div className="parts-browser-part-expand" data-lamp-region={region}>
      <p><strong>{row?.name ?? name}</strong></p>
      <p><span className="muted">{!/^(lower|outer)/.test(region) ? "PETKA 目录号" : "目录号"}</span> {row?.oem ?? "—"}</p>
      <p><span className="muted">PR</span> {row?.pr || "—"}</p>
      <p><span className="muted">参考价</span> {control ?? (price?.cny != null ? price.primary : quote ?? (reference?.cny != null ?
        `${successor ? "后继号 " + row!.pricedAs + " · " : ""}${reference.primary}` : "—"))}</p>
    </div>;
  }

  function rearPrice(part: NonNullable<ModelListItem["rear"]>) {
    if (!part.oem) return null;
    const id = part.successor ?? part.oem.replace(/[. ]/g, "");
    if (part.eur != null) return formatMoney(part.eur, "currency=EUR", fx);
    const price = priceForSku("981-" + id);
    if (price) return price.value;
    if (id === "99161846514" || id === "99161814505") return formatMoney(658.80, "currency=EUR", fx);
    return id === "98150581103OK1" ? formatMoney(181.87, "currency=EUR", fx) : null;
  }

  function renderModelPartExpand(item: ModelListItem) {
    const choices = mode === "exterior" && item.assemblyId === "body" ? lampRows?.get(item.ref)?.filter(r => !r.startsWith("lower") || hasFrontDrl(frontFit)) : undefined;
    const region = item.meshName === selectedMeshName ? choices?.find(r => r === selectedLampRegion) : undefined;
    const left = region?.endsWith("L");
    const buttons = choices && (
      <div role="group" aria-label="前灯区域" className="chip-row">
        {lampChoices.map(r => {
          if (!choices.includes(r)) return null;
          const primary = /^(main|lower|outer)/.test(r);
          if (!primary && (!region || /^(lower|outer)/.test(region) || left !== r.endsWith("L") ||
            !lampRegionAvailable(r, frontFit))) return null;
          return <button key={r} type="button" data-lamp-choice={r} aria-pressed={r === region}
            className={r === region ? "chip active" : "chip"}
            onClick={() => {
              if (primary) selectChildPart(item, { toggle: false });
              setLampRegion(r);
            }}>{lampLabels[r]}</button>;
        })}
      </div>
    );
    if (region) return <>{buttons}{renderLampRegion(region)}</>;
    const link = <button type="button" className="primary" onClick={e => {
      e.stopPropagation();
      openOemDialog(item);
    }}>关联</button>;
    const linkButton = inspectParts && item.kind === "mesh" && item.assemblyId && item.assemblyId !== "body" &&
      item.meshName && meshesByAsm[item.assemblyId]?.includes(item.meshName)
      ? <div className="chip-row" style={{ margin: "4px 0 0" }}>
          {link}
          <button type="button" className="chip" onClick={() => togglePart(item.key)}>
            {hiddenParts.has(item.key) ? "显示此件" : "隐藏此件"}
          </button>
          <button type="button" className={only === item.key ? "chip active" : "chip"}
            aria-pressed={only === item.key}
            onClick={() => {
              selectChildPart(item, { toggle: false });
              setIsolating(only !== item.key);
            }}>
            {only === item.key ? "退出独显" : "仅显示此件"}
          </button>
        </div> : link;
    if (item.lampGroup) return <div className="parts-browser-part-expand">{buttons}{linkButton}</div>;
    if ((item.front || item.rear) && towLayers.get(item.ref)?.rim) {
      return <div className="parts-browser-part-expand">
        <p>OEM {item.label} · {item.oemPointer}</p>
        <p className="muted">与盖面为同一牵引钩盖，不单独计价</p>
        {linkButton}
      </div>;
    }
    if (item.rear) {
      const part = item.rear;
      return <div className="parts-browser-part-expand">
        <p>OEM {part.oem || "—"} · {part.name}</p>
        <p>图位 {part.pos}</p>
        {part.alternate && <p>{part.alternate}</p>}
        {displayRef(item) !== item.ref && <p className="muted">尾灯光层，仅显示关联零件，不单独计价</p>}
        <p>参考价 {part.successor && "后继号 " + part.successor + " · "}{rearPrice(part) ?? "—"}</p>
        {!rearView && linkButton}
      </div>;
    }
    if (item.wheelPart) return <div className="parts-browser-part-expand">
      <p>OEM {item.wheelPart.oem || "—"} · {item.label}</p>
      <p>PR {item.wheelPart.pr}</p>
      <p>单只参考价 {priceForSku(item.linkedSkus[0])?.value ?? "—"}</p>
      {linkButton}
    </div>;
    if (item.tire) {
      const note = wheel === "395" && frontFit.blade === "009" ? "Boxster S 夏胎仅中国版邓禄普"
        : wheel === "400" && frontFit.version === "boxster-sport" && frontFit.inlet === "011" ? "GTS 夏胎仅中国版" : null;
      return <div className="parts-browser-part-expand">
        <p>OEM —{note && " · " + note}</p>
        {linkButton}
      </div>;
    }
    if (item.rim && wheel) {
      const front = item.rim === "front", spec = wheels[wheel];
      const [oem, rim] = spec[item.rim];
      const size = (front ? "前 " : "后 ") + tireSize(wheel, !front);
      const unit = priceForSku("981-" + oem.replace(/[. ]/g, ""));
      return <div className="parts-browser-part-expand">
        <p>PR {wheelPrLabel(wheel)} {spec.trim} · {rim}</p>
        <p>选配参考 OEM {oem} · 单只 {unit?.value ?? "—"}</p>
        {wheel !== "423" ? <p>{size}</p> : <>
          <p>含胎轮组 981.044.602.23 · {size}</p>
          <p>整套参考价 {priceForSku(item.linkedSkus[0])?.value ?? "—"}（含轮毂）</p>
        </>}
        {linkButton}
      </div>;
    }
    const p = partForModelItem(item);
    const shared = displayRef(item) !== item.ref;
    const row = item.front;
    const oemDisp = row ? formatMoneyDisplay(row.eur, "currency=EUR", fx) :
      p ? formatMoneyDisplay(p.oem_price, p.price_note, fx) : null;
    const pr = row ? equipment(row) : p?.pr_label;
    const successor = row?.product && row.pricedAs && row.pricedAs !== row.oem.replaceAll(".", "") + row.finish
      ? row.pricedAs : null;
    const sku = p && p.oem_price == null && p.oem_number?.replace(/[.\s-]/g, "") === p.sku.slice(4) ? p.sku : "";
    const fallbackPrice = /^981-98150303[124]00$/.test(sku) ? referencePrice(sku + "GRV", "底漆件")
      : /^981-98163198[34]02$/.test(sku) ? referencePrice(sku.replace(/02$/, "03")) : null;
    const am = aftermarketLines(p);
    const name = row ? row.name :
      p && /[\u4e00-\u9fff]/.test(p.name_zh ?? "")
        ? p.name_zh
        : (p?.name_en?.trim() || p?.name_zh || null);
    return (
      <div className="parts-browser-part-expand">
        {buttons}
        {item.missingModel ? (
          <p>
            <span className="muted">3D 模型</span> {item.missingModel}
          </p>
        ) : item.modelStatusNote ? (
          <p>
            <span className="muted">3D 来源</span> {item.modelStatusNote}
          </p>
        ) : null}
        <p>
          <span className="muted">OEM</span>{" "}
          {row ? item.label : (item.oemMeta?.oemNumber || p?.oem_number?.trim() || "—")}
          {item.oemMeta ? (
            <span className="muted"> · {item.oemMeta.nameZh}</span>
          ) : name ? (
            <span className="muted"> · {name}</span>
          ) : null}
        </p>
        {item.oemMeta?.relatedOems && item.oemMeta.relatedOems.length > 0 ? (
          <p>
            <span className="muted">关联件号</span>{" "}
            {item.oemMeta.relatedOems.join(" / ")}
          </p>
        ) : null}
        {item.oemMeta?.petGroup ? (
          <p>
            <span className="muted">PETKA 图组</span>{" "}
            {item.oemMeta.petGroup}
          </p>
        ) : null}
        {item.oemMeta?.applicability ? (
          <p>
            <span className="muted">适用说明</span>{" "}
            {item.oemMeta.applicability}
          </p>
        ) : null}
        {!row && p?.petka_note ? (
          <p>
            <span className="muted">备注</span> {p.petka_note}
          </p>
        ) : null}
        {pr ? (
          <p>
            <span className="muted">PR</span> {pr}
          </p>
        ) : null}
        {item.linkedSkus.length > 0 && shared ? <p className="muted">尾灯光层，仅显示关联零件，不单独计价</p> : null}
        <p>
          <span className="muted">{row ? "参考价" : "OEM 价"}</span>{" "}
          {successor && "后继号 " + successor + " · "}{fallbackPrice ?? (oemDisp?.cny != null ? oemDisp.primary : "—")}
        </p>
        <p>
          <span className="muted">副厂</span>{" "}
          {am.length ? am.join(" · ") : "—"}
        </p>
        {is991Model && item.linkedSkus.length > (item.oemMeta ? 0 : 1) ? (
          <p>
            <span className="muted">相关保养件</span>{" "}
            {(() => {
              const skusToShow = item.oemMeta ? item.linkedSkus : item.linkedSkus.slice(1);
              const lookup = getPartLookup(skusToShow);
              const extraNames = skusToShow.map((s) => {
                const part = "bySku" in lookup ? lookup.bySku.get(s) : lookup.find((x) => x.sku === s);
                return part?.oem_number
                  ? `${part.name_zh} (${part.oem_number})`
                  : (part?.name_zh || s);
              });
              return extraNames.join("、");
            })()}
          </p>
        ) : null}
        {linkButton}
      </div>
    );
  }

  return (
    <div className="parts-browser" data-page="parts-browser" style={active && ready ? undefined : { display: "none" }}>
      <header className="page-head">
        <h1>车库 · 零件浏览器</h1>
      </header>
      {err ? <p className="error">{err}</p> : null}

      <div className="parts-browser-split">
        <section className="parts-browser-3d panel" aria-label="3D 模型">
          <div className="chip-row parts-browser-modes">
            {(
              [
                ["exterior", "外观"],
                ["interior", "内饰"],
                ["xray", "透视"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`chip${mode === id ? " active" : ""}`}
                onClick={() => {
                  if (id !== "interior" && interiorZone === "door-trim") setInteriorZone("all");
                  if (id === "exterior") setFocus("all");
                  setMode(id);
                  clearSelection();
                }}
                disabled={!hasScene}
                title={!hasScene ? "无车库 3D 资产" : undefined}
              >
                {label}
              </button>
            ))}
            {partView && <button type="button" className="chip active" onClick={resetPartView}>
              恢复全部{only ? " · 独显中" : ` · 已隐藏 ${hiddenParts.size} 件`}
            </button>}
          </div>
          <div
            className="chip-row parts-browser-xray-structure parts-browser-subtoolbar"
            role="group"
            aria-label={
              mode === "xray"
                ? "透视结构层"
                : mode === "interior"
                  ? "内饰分栏"
                  : "外观分栏"
            }
            aria-hidden={mode === "exterior" && !standardBody}
          >
            {mode === "exterior" && standardBody && <>
              {(["all", "front-bumper", "rear-bumper"] as const).map(id =>
                <button key={id} type="button" className={zone === id ? "chip active" : "chip"}
                  aria-pressed={zone === id} onClick={() => {
                    setFocus(id);
                    setRightTab("model");
                    clearSelection();
                  }}>{id === "all" ? "全部" : id === "front-bumper" ? "前包围" : "后包围"}</button>)}
            </>}
            {mode === "xray" && is991Model ? (
              <>
                {CARRERA_991_XRAY_CHIPS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`chip${xrayStructure === c.id ? " active" : ""}`}
                    onClick={() => {
                      if (c.id === "biw" && hideBiw) setHideBiw(false);
                      setXrayStructure(c.id);
                      clearSelection();
                    }}
                  >
                    {c.labelZh}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="toggle-hide-biw"
                  aria-pressed={hideBiw}
                  className={`chip${hideBiw ? " active" : ""}`}
                  onClick={() => {
                    const next = !hideBiw;
                    setHideBiw(next);
                    if (next) {
                      if (xrayStructure === "biw") setXrayStructure("all");
                      if (selectedAssemblyId === "pm991-biw" || expandedAssemblyId === "pm991-biw") {
                        clearSelection();
                      }
                    }
                  }}
                >
                  {hideBiw ? "已隐藏白车身" : "隐藏白车身"}
                </button>
                <span className="muted" data-testid="xray-991-coverage">
                  已加载 {garageLayers.length}/{CARRERA_991_XRAY_ASSEMBLIES.length}
                  {garageLayers.length < CARRERA_991_XRAY_ASSEMBLIES.length
                    ? "（其余未核实/待建模项标记缺失）"
                    : "（全部总成已补全）"}
                </span>
              </>
            ) : null}
            {mode === "xray" && !is991Model
              ? XRAY_STRUCTURE.filter(c => c.id === "cooling" ? hasCoolingSection : standardBody || c.id !== "electronics").map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`chip${xrayStructure === c.id ? " active" : ""}`}
                    onClick={() => {
                      setXrayStructure(c.id);
                      if (c.id === "electronics" || c.id === "cooling") setRightTab("model");
                      clearSelection();
                    }}
                  >
                    {c.labelZh}
                  </button>
                ))
              : null}
            {mode === "interior" && !is991Model
              ? INTERIOR_ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    className={`chip${interiorZone === z.id ? " active" : ""}`}
                    onClick={() => {
                      setInteriorZone(old => old === "door-trim" && old === z.id ? "all" : z.id);
                      clearSelection();
                    }}
                  >
                    {z.labelZh}
                  </button>
                ))
              : null}
          </div>
          {hasScene ? (
            <LocatorGlbViewer
              layers={garageLayers}
              ghostBody={garage?.bodyShell ?? null}
              showGhostBody
              garageViewMode={mode}
              batteryPr={batteryPr}
              onBatteryPrChange={pr => {
                setBatteryPr(pr);
                if (selectedMeshName?.startsWith("Service981__fuelBattery")) clearSelection();
              }}
              xyb={xyb}
              onXybChange={enabled => {
                setXyb(enabled);
                if (selectedAssemblyId==="pm-fuel" && (selectedMeshName==="Service981__fuelCap" ||
                    selectedMeshName==="Service981__fuelCapXYB")) clearSelection();
              }}
              orvr={orvr}
              onOrvrChange={enabled => {
                setOrvr(enabled);
                if (selectedAssemblyId==="pm-201-020" || selectedAssemblyId==="pm-fuel") clearSelection();
              }}
              garageStructure={xrayStructure}
              garageFlows={garageFlows}
              standardFront={standardBody}
              frontFit={frontFit}
              onFrontFitChange={next => {
                const keepSelection = Object.keys(next).every(key => ["doorAudio","slush","wheelPr","radio","keyless","mirrorMode","leftGlass","lampPr","lampTraffic","tailPr","sportExhaust","chromeTip","glass","diversity","signs","highBeam"].includes(key) ||
                  next[key as keyof typeof next] === frontFit[key as keyof typeof frontFit]);
                setFrontFit(next);
                if (keepSelection) {
                  if (selectedMeshName && ((selectedAssemblyId === "pm-fuel" && !exhaustVisible(selectedMeshName,next)) || !columnVisible(selectedMeshName,next) || !axleLevelVisible(selectedMeshName, next) || !brakeVisible(selectedMeshName,next) || !rearSuspensionVisible(selectedMeshName,next) || !doorPartVisible(selectedMeshName, next))) return clearSelection();
                  if (selectedMeshName && frontFit.keyless && !next.keyless &&
                      (rearExteriorRef(selectedMeshName, next) !== selectedMeshName ||
                       (selectedAssemblyId === "pm-fuel" && !serviceVisible("pm-fuel",selectedMeshName,orvr,next.version==="spyder",xyb,next.pasm,next)))) return clearSelection();
                  if (electronicView && selectedMeshName?.startsWith(frontPrefix) &&
                      !frontElectronics(next).has(selectedMeshName.slice(frontPrefix.length))) clearSelection();
                  if (selectedLampRegion && !lampRegionAvailable(selectedLampRegion, next))
                    setLampRegion(selectedLampRegion.endsWith("L") ? "mainL" : "mainR");
                  return;
                }
                clearSelection();
              }}
              exteriorZone={zone}
              interiorZone={interiorZone}
              readGlb={readGlb}
              selectedMeshName={selectedMeshName}
              selectedLampRegion={selectedLampRegion}
              selectedAssemblyId={selectedAssemblyId}
              linkedMeshNames={linkedMeshNames ?? undefined}
              linkedAssemblyIds={linkedAssemblyIds}
              previewMeshState={meshState}
              partView={partView}
              previewTransforms={previewTransforms}
              bodyPaintHex={bodyPaintHex}
              bodyPaintPbr={bodyPaintPbr}
              softTopHex={softTopHex}
              interiorHex={interiorHex}
              interiorSpec={vehicle?.interior}
              interiorModelLinks={modelLinks}
              removedLinkIds={removedLinkIds}
              hideSoftTop={cabinView}
              hideBiw={is991Model && hideBiw}
              interiorFillLight={cabinView}
              onMeshesReady={(byAssembly, rearLamps, lampChoices) => {
                setLampRows(lampChoices);
                setMeshesByAsm(byAssembly);
                setRearLampLenses(new Map(rearLamps));
              }}
              onPickMesh={onPickFromViewer}
              onPickEmpty={clearSelection}
            />
          ) : (
            <div className="locator-glb missing">
              无车库 3D。请运行 npm run fetch:flat-six-cabins。
            </div>
          )}
        </section>

        <aside className="parts-browser-side panel" aria-label="零件">
          <h2>
            零件{" "}
            <span className="muted" style={{ fontWeight: 400 }}>
              {listCount}
            </span>
          </h2>

          <div className="chip-row" role="tablist" aria-label="清单分栏">
            {(
              [
                ["model", "模型"],
                ["consumables", "消耗品"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={rightTab === id}
                className={`chip${rightTab === id ? " active" : ""}`}
                onClick={() => {
                  setRightTab(id);
                  setSelectedKey(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {rightTab === "model" ? (
            <>
              <ul className={"parts-browser-list plain-list"+(partKeys ? " front981-list" : "")} ref={modelListRef}>
                {electronicView && expandedChildren.map(renderChild)}
                {modelItems.map((item) => {
                  const expandedAsm =
                    item.kind === "assembly" &&
                    item.assemblyId != null &&
                    item.assemblyId === expandedAssemblyId;
                  const childOpen = expandedChildKey === item.key;
                  const active =
                    (item.kind === "mesh" &&
                      item.meshName === selectedMeshName) ||
                    (item.kind === "assembly" &&
                      item.assemblyId === selectedAssemblyId);
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        data-model-key={item.key}
                        data-lamp-group={item.lampGroup || undefined}
                        data-tire={item.tire}
                        className={
                          active
                            ? "parts-browser-item active"
                            : "parts-browser-item"
                        }
                        onClick={() => selectModelItem(item)}
                        aria-expanded={
                          item.kind === "assembly" ? expandedAsm : childOpen
                        }
                      >
                        <strong>
                          {(expandedAsm || childOpen) ? "▾" : "▸"} {item.label}
                        </strong>
                        <span className="muted">
                          {item.kind === "assembly" && !is991Model
                            ? expandedAsm
                              ? `${expandedChildren.length} 子块`
                              : (() => {
                                  const n =
                                    item.assemblyId != null
                                      ? (sectionMeshes[item.assemblyId]
                                          ?.length ?? 0)
                                      : 0;
                                  return n > 0 ? `${n} 子块` : "无子块";
                                })()
                            : item.oemPointer}
                          {rearView && item.rear && " · " + (rearPrice(item.rear) ?? "—")}
                        </span>
                      </button>
                      {(item.kind !== "assembly" || is991Model) && childOpen
                        ? renderModelPartExpand(item)
                        : null}
                      {expandedAsm ? (
                        <ul className="parts-browser-children plain-list">
                          {expandedChildren.map(renderChild)}
                          {expandedChildren.length === 0 ? (
                            <li>
                              <p className="muted parts-browser-empty">
                                尚无子 mesh（等 3D 加载或 GLB 无节点名）
                              </p>
                            </li>
                          ) : null}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
                {displayKeys && (
                  <PetBumpers controlPrice={controlPrice} key={frontFit.version} keys={displayKeys} list={modelListRef}
                    frontFit={frontFit} fx={fx} selected={selectedMeshName}
                    onFitChange={next => setFrontFit(unchanged<typeof frontFit>(
                      next.park ? { ...next, rearOption: null } : { ...next, camera: false }
                    ))}
                    onSelect={target => {
                      if (!target) return clearSelection();
                      onPickFromViewer(target, "", allXray && coolingKeys(version).has(target.slice(frontPrefix.length)) ? "pm-cooling" : "body");
                    }} />
                )}
              </ul>
              {!displayKeys && modelItems.length === 0 ? (
                <p className="muted parts-browser-empty">
                  当前分栏没有可列的模型块。
                </p>
              ) : null}
            </>
          ) : (
            <>
              <ul className="parts-browser-list plain-list">
                {consumableRows.map((r) => {
                  const open = selectedKey === r.key;
                  return (
                    <li key={r.key}>
                      <button
                        type="button"
                        className={
                          open
                            ? "parts-browser-item active"
                            : "parts-browser-item"
                        }
                        onClick={() => selectOemRow(r.key, r.skus)}
                        aria-expanded={open}
                      >
                        <strong>
                          {open ? "▾" : "▸"} {r.name_zh}
                        </strong>
                        <span className="muted">
                          {r.oem_number ?? "—"}
                        </span>
                      </button>
                      {open ? renderOemRowExpand(r) : null}
                    </li>
                  );
                })}
              </ul>
              {consumableRows.length === 0 ? (
                <p className="muted parts-browser-empty">
                  没有 981 周期更换件。
                </p>
              ) : null}
            </>
          )}
        </aside>
      </div>

      {oemDialog || partOemEdit ? (
        <div className="model-oem-dialog-backdrop" role="presentation">
          <div
            className="model-oem-dialog panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="parts-oem-dialog-title"
          >
            <h2 id="parts-oem-dialog-title">
              {partOemEdit ? "修改零件号" : "关联 OEM"}
            </h2>
            <p className="muted">
              {partOemEdit ? (
                <>
                  {partOemEdit.label}{" "}
                  <span>(sku:{partOemEdit.sku})</span>
                </>
              ) : oemDialog ? (
                <>
                  {oemDialog.label}{" "}
                  <span>
                    ({oemDialog.kind}
                    {oemDialog.assemblyId ? `:${oemDialog.assemblyId}` : ""}:
                    {oemDialog.ref})
                  </span>
                </>
              ) : null}
            </p>
            <label className="model-oem-dialog-field">
              OEM 零件号
              <input
                autoFocus
                value={oemDraft}
                onChange={(e) => setOemDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void (partOemEdit ? savePartOemDialog() : saveOemDialog());
                  }
                  if (e.key === "Escape") closeOemDialog();
                }}
                placeholder={
                  partOemEdit
                    ? "留空保存 = 清空零件号；例如 9A1.107.224.00"
                    : "留空保存 = 取消关联；例如 9A1.107.224.00"
                }
                autoComplete="off"
              />
            </label>
            {oemSuggestions.length > 0 ? (
              <ul className="model-oem-suggest plain-list" role="listbox">
                {oemSuggestions.map((hit) => (
                  <li key={hit.sku}>
                    <button
                      type="button"
                      className="model-oem-suggest-item"
                      onClick={() => setOemDraft(hit.oem_number)}
                    >
                      <strong>{hit.oem_number}</strong>
                      <span className="muted">
                        {hit.name_zh ?? "（无中文名）"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {oemDialogErr ? <p className="error">{oemDialogErr}</p> : null}
            <div className="model-oem-dialog-actions">
              <button
                type="button"
                className="ghost"
                disabled={oemSaving}
                onClick={closeOemDialog}
              >
                取消
              </button>
              <button
                type="button"
                className="primary"
                disabled={oemSaving}
                onClick={() =>
                  void (partOemEdit ? savePartOemDialog() : saveOemDialog())
                }
              >
                保存
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
