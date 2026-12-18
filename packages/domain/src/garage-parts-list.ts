/**
 * 车库右侧零件清单：按 3D 分栏热点过滤、OEM 去重、世代标签（981/718）。
 * 热点对齐 parts.locator_hotspot + garage assemblies.bridgeHotspot。
 */

import { normalizeOemForSku } from "./petka-csv.js";

/** 左侧 3D 顶栏（消耗品在右侧 OEM 区分栏，不进顶栏）。 */
export type GaragePartsMode = "exterior" | "interior" | "xray";

export type ExteriorZoneId =
  | "all"
  | "front-bumper"
  | "front-trunk"
  | "soft-top"
  | "rear-trunk"
  | "rear-bumper";

export type InteriorZoneId =
  | "all"
  | "door-trim"
  | "console"
  | "seats"
  | "liner";

export type GarageStructureId =
  | "all"
  | "mechanical"
  | "cabin"
  | "air"
  | "lines"
  | "vacuum"
  | "wiring";

export type GaragePartRef = {
  sku: string;
  name_zh: string;
  oem_number: string | null;
  system: string;
  generation: string | null;
  interval_km: number | null;
  interval_months: number | null;
  locator_hotspot: string | null;
};

/** 外观分栏 → locator 热点（跟 mesh 区语义对齐，零件靠 hotspot 挂）。 */
export const EXTERIOR_ZONE_HOTSPOTS: Record<
  ExteriorZoneId,
  readonly string[]
> = {
  all: ["body-paint"],
  "front-bumper": [],
  "front-trunk": ["front-trunk", "wipers"],
  "soft-top": ["int-softtop"],
  "rear-trunk": ["engine-bay", "eng-intake", "eng-block", "eng-exhaust"],
  "rear-bumper": ["eng-exhaust"],
};

/** 内饰分栏 → interior 热点。 */
export const INTERIOR_ZONE_HOTSPOTS: Record<
  InteriorZoneId,
  readonly string[]
> = {
  all: [],
  "door-trim": ["int-details-int"],
  console: ["int-details-mat", "int-cabin-light", "int-cabin-filter"],
  seats: ["int-details-mat"],
  liner: ["front-trunk", "engine-bay"],
};

/** 透视机械总成默认 bridge（与 garage-assemblies.json 一致）。 */
export const XRAY_MECHANICAL_HOTSPOTS = [
  "engine-bay",
  "eng-intake",
  "eng-block",
  "eng-exhaust",
  "underbody",
  "front-left",
  "rear-left",
] as const;

/** 气路/管路/真空暂无零件锚点；线束挂电子导航占位（多数零件仍无 hotspot）。 */
export const XRAY_FLOW_HOTSPOTS: Record<
  Exclude<GarageStructureId, "all" | "mechanical">,
  readonly string[]
> = {
  cabin: [],
  air: [],
  lines: [],
  vacuum: [],
  wiring: [
    "elec-low-voltage",
    "elec-gateway-comfort",
    "elec-gateway-drive",
    "elec-gateway-crash",
    "elec-fuse-box",
  ],
};

export function isConsumablePart(p: {
  interval_km: number | null;
  interval_months: number | null;
}): boolean {
  return p.interval_km != null || p.interval_months != null;
}

/**
 * 车库「消耗品」固定清单（顺序即展示序）。
 * 只认这些 sku；其余周期件不进该分栏。
 */
export const GARAGE_CONSUMABLE_SLOTS = [
  { sku: "oil-filter", labelZh: "机油滤清器" },
  { sku: "air-filter", labelZh: "空气过滤器" },
  { sku: "cabin-filter", labelZh: "空调过滤器" },
  { sku: "spark-plugs", labelZh: "火花塞" },
  { sku: "coil-pack", labelZh: "点火线圈" },
  { sku: "wiper-blades", labelZh: "雨刮片" },
  { sku: "pdk-fluid", labelZh: "变速箱油" },
  { sku: "pdk-gear-oil", labelZh: "齿轮箱油" },
  { sku: "engine-oil", labelZh: "发动机润滑油" },
  { sku: "coolant", labelZh: "冷却液" },
  { sku: "brake-fluid", labelZh: "制动液" },
  { sku: "tire-front", labelZh: "前轮胎" },
  { sku: "tire-rear", labelZh: "后轮胎" },
  { sku: "front-brake-pads", labelZh: "前刹车片" },
  { sku: "rear-brake-pads", labelZh: "后刹车片" },
  { sku: "battery", labelZh: "蓄电池" },
] as const;

/** 991.1 Carrera S 消耗品清单（顺序即展示序）。 */
export const GARAGE_CONSUMABLE_SLOTS_991 = [
  { sku: "991-oil-filter", labelZh: "机油滤清器" },
  { sku: "991-air-filter", labelZh: "空气滤清器 · 2只" },
  { sku: "991-cabin-filter", labelZh: "车内活性炭空调滤芯" },
  { sku: "991-cabin-prefilter", labelZh: "前备箱空调外置粗滤" },
  { sku: "991-spark-plugs", labelZh: "火花塞 · 6只" },
  { sku: "991-coil-pack", labelZh: "点火线圈 · 6只" },
  { sku: "991-wiper-blades", labelZh: "雨刮片" },
  { sku: "991-pdk-fluid", labelZh: "PDK 离合器油 FFL-3" },
  { sku: "991-pdk-gear-oil", labelZh: "PDK 齿轮油 75W-90" },
  { sku: "991-engine-oil", labelZh: "发动机润滑油 0W-40" },
  { sku: "991-coolant", labelZh: "冷却液" },
  { sku: "991-brake-fluid", labelZh: "制动液 DOT4" },
  { sku: "991-tire-front", labelZh: "前轮胎 245/35 ZR20" },
  { sku: "991-tire-rear", labelZh: "后轮胎 295/30 ZR20" },
  { sku: "991-front-brake-pads", labelZh: "前刹车片 · 铸铁6活塞" },
  { sku: "991-rear-brake-pads", labelZh: "后刹车片 · 铸铁4活塞" },
  { sku: "991-battery", labelZh: "蓄电池 AGM" },
  { sku: "991-tpms-sensor", labelZh: "胎压传感器 433MHz" },
] as const;

const CONSUMABLE_SKU_SET: Set<string> = new Set(
  GARAGE_CONSUMABLE_SLOTS.map((s) => s.sku),
);

/** 旧 sku → 新槽位（合并进消耗品清单）。 */
const CONSUMABLE_SKU_ALIASES: Record<string, string> = {
  "tire-fl": "tire-front",
  "tire-fr": "tire-front",
  "tire-rl": "tire-rear",
  "tire-rr": "tire-rear",
};

export function resolveConsumableSlotSku(sku: string): string | null {
  const raw = String(sku || "").trim();
  if (!raw) return null;
  if (CONSUMABLE_SKU_SET.has(raw)) return raw;
  return CONSUMABLE_SKU_ALIASES[raw] ?? null;
}

/**
 * 当前车为 981：只留 981 / 未标世代（保养子集）；剔除 718/982 与 991。
 */
export function isPartFor981Car(p: {
  generation: string | null | undefined;
}): boolean {
  const d = generationDisplayLabel(p.generation);
  return d !== "718" && d !== "991";
}

/** DB `981`|`982`|`991` → 展示 `981`|`718`|`991`（用户口中的 718 = 982）。 */
export function generationDisplayLabel(
  generation: string | null | undefined,
): string | null {
  if (generation == null || generation === "") return null;
  const g = generation.trim().toUpperCase();
  if (g === "981") return "981";
  if (g === "982" || g === "718") return "718";
  if (g === "991" || g === "991.1") return "991";
  return generation.trim();
}

/** 多个世代合成「981」「718」「981+718」「991」。 */
export function mergeGenerationLabel(
  generations: ReadonlyArray<string | null | undefined>,
): string {
  const labels = new Set<string>();
  for (const g of generations) {
    const d = generationDisplayLabel(g);
    if (d) labels.add(d);
  }
  if (labels.size === 0) return "—";
  const ordered = ["981", "718", "991"].filter((x) => labels.has(x));
  for (const x of labels) {
    if (x !== "981" && x !== "718" && x !== "991") ordered.push(x);
  }
  return ordered.join("+");
}

export function hotspotsForGarageView(input: {
  mode: GaragePartsMode;
  exteriorZone: ExteriorZoneId;
  interiorZone: InteriorZoneId;
  xrayStructure: GarageStructureId;
  /** 可选：从 garage assemblies 收集的 bridgeHotspot，优先于默认机械表。 */
  assemblyBridgeHotspots?: readonly string[];
}): ReadonlySet<string> | "all-linked" {
  const { mode } = input;

  if (mode === "exterior") {
    if (input.exteriorZone === "all") {
      return new Set(Object.values(EXTERIOR_ZONE_HOTSPOTS).flat());
    }
    return new Set(EXTERIOR_ZONE_HOTSPOTS[input.exteriorZone]);
  }

  if (mode === "interior") {
    if (input.interiorZone === "all") {
      return new Set([
        "int-details-int",
        "int-cabin-light",
        "int-details-mat",
        "int-softtop",
        "int-cabin-filter",
      ]);
    }
    return new Set(INTERIOR_ZONE_HOTSPOTS[input.interiorZone]);
  }

  // xray
  if (input.xrayStructure === "all" || input.xrayStructure === "mechanical") {
    const fromAsm = input.assemblyBridgeHotspots?.filter(Boolean) ?? [];
    return new Set(
      fromAsm.length > 0 ? fromAsm : [...XRAY_MECHANICAL_HOTSPOTS],
    );
  }
  return new Set(XRAY_FLOW_HOTSPOTS[input.xrayStructure]);
}

export function filterPartsByGarageView<T extends GaragePartRef>(
  parts: readonly T[],
  scope: ReadonlySet<string> | "all-linked",
): T[] {
  if (scope === "all-linked") {
    return parts.filter((p) => p.locator_hotspot);
  }
  if (scope.size === 0) return [];
  return parts.filter(
    (p) => p.locator_hotspot != null && scope.has(p.locator_hotspot),
  );
}

export type MergedOemPartRow<T extends GaragePartRef = GaragePartRef> = {
  /** 排序/去重键；无 OEM 时用 sku。 */
  key: string;
  oem_number: string | null;
  name_zh: string;
  /** 「981」「718」「981+718」「—」 */
  generationLabel: string;
  system: string;
  locator_hotspot: string | null;
  skus: string[];
  parts: T[];
};

/**
 * 按 OEM 去重合并（无 OEM 按 sku 各留一行），OEM 字典序；
 * 同 OEM 多世代合成一行，generationLabel 如 981+718。
 */
export function mergePartsByOem<T extends GaragePartRef>(
  parts: readonly T[],
): MergedOemPartRow<T>[] {
  const buckets = new Map<string, T[]>();
  for (const p of parts) {
    const key = p.oem_number?.trim()
      ? normalizeOemForSku(p.oem_number)
      : `sku:${p.sku}`;
    const list = buckets.get(key);
    if (list) list.push(p);
    else buckets.set(key, [p]);
  }

  const rows: MergedOemPartRow<T>[] = [];
  for (const [key, group] of buckets) {
    group.sort((a, b) => a.sku.localeCompare(b.sku));
    const primary =
      group.find((p) => generationDisplayLabel(p.generation) === "981") ??
      group[0]!;
    rows.push({
      key,
      oem_number: primary.oem_number,
      name_zh: primary.name_zh,
      generationLabel: mergeGenerationLabel(group.map((p) => p.generation)),
      system: primary.system,
      locator_hotspot: primary.locator_hotspot,
      skus: group.map((p) => p.sku),
      parts: group,
    });
  }

  rows.sort((a, b) => {
    const ao = a.oem_number ?? "";
    const bo = b.oem_number ?? "";
    if (ao && bo) {
      const c = normalizeOemForSku(ao).localeCompare(normalizeOemForSku(bo));
      if (c !== 0) return c;
    } else if (ao) return -1;
    else if (bo) return 1;
    return a.key.localeCompare(b.key);
  });
  return rows;
}

export type GarageOemListOpts = {
  /** 当前车世代；981 → 剔 718/982/991；991 → 只留 991。默认不筛。 */
  carGeneration?: "981" | "718" | "991" | null;
};

function applyCarGenerationFilter<T extends GaragePartRef>(
  parts: readonly T[],
  carGeneration: GarageOemListOpts["carGeneration"],
): T[] {
  if (carGeneration === "981") return parts.filter(isPartFor981Car);
  if (carGeneration === "718") {
    return parts.filter((p) => {
      const d = generationDisplayLabel(p.generation);
      return d === "718" || d == null;
    });
  }
  if (carGeneration === "991") {
    return parts.filter(
      (p) => generationDisplayLabel(p.generation) === "991" || p.sku.startsWith("991-"),
    );
  }
  return [...parts];
}

/** 当前分栏 OEM（A+B 的 B）；无热点绑定时为空，不滥竽充数。 */
export function buildGaragePartsList<T extends GaragePartRef>(
  parts: readonly T[],
  view: {
    mode: GaragePartsMode;
    exteriorZone: ExteriorZoneId;
    interiorZone: InteriorZoneId;
    xrayStructure: GarageStructureId;
    assemblyBridgeHotspots?: readonly string[];
  },
  opts: GarageOemListOpts = {},
): MergedOemPartRow<T>[] {
  const scoped = filterPartsByGarageView(
    applyCarGenerationFilter(parts, opts.carGeneration),
    hotspotsForGarageView(view),
  );
  return mergePartsByOem(scoped);
}

/** 消耗品分栏：981 固定 16 项 / 991 固定 18 项；按槽位序；展示名用槽位中文。 */
export function buildGarageConsumablesList<T extends GaragePartRef>(
  parts: readonly T[],
  opts: GarageOemListOpts = {},
): MergedOemPartRow<T>[] {
  const scoped = applyCarGenerationFilter(parts, opts.carGeneration);
  if (opts.carGeneration === "991") {
    const bySku = new Map<string, T[]>();
    for (const p of scoped) {
      const list = bySku.get(p.sku);
      if (list) list.push(p);
      else bySku.set(p.sku, [p]);
    }
    const rows: MergedOemPartRow<T>[] = [];
    for (const slot of GARAGE_CONSUMABLE_SLOTS_991) {
      const group = bySku.get(slot.sku);
      if (!group?.length) continue;
      for (const row of mergePartsByOem(group)) {
        rows.push({ ...row, name_zh: slot.labelZh });
      }
    }
    return rows;
  }

  const bySlot = new Map<string, T[]>();
  for (const p of scoped) {
    const slot = resolveConsumableSlotSku(p.sku);
    if (!slot) continue;
    const list = bySlot.get(slot);
    if (list) list.push(p);
    else bySlot.set(slot, [p]);
  }

  const rows: MergedOemPartRow<T>[] = [];
  for (const slot of GARAGE_CONSUMABLE_SLOTS) {
    const group = bySlot.get(slot.sku);
    if (!group?.length) continue;
    // 优先正式 sku；别名仅在缺正式行时顶上（避免 tire-fl + tire-front 双行）
    const preferred = group.filter((p) => p.sku === slot.sku);
    const use = preferred.length > 0 ? preferred : [group[0]!];
    const merged = mergePartsByOem(use);
    for (const row of merged) {
      rows.push({ ...row, name_zh: slot.labelZh });
    }
  }
  return rows;
}
