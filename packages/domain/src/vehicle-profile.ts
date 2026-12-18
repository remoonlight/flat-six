import type { Vehicle } from "./garage-records.js";
import {
  DEFAULT_INTERIOR_OPTION,
  DEFAULT_PAINT_NAME,
  DEFAULT_TOP_OPTION,
  INTERIOR_OPTIONS_991_1,
  INTERIOR_OPTIONS_SPEC,
  PAINT_OPTIONS,
  PAINT_OPTIONS_991_1,
  TOP_OPTIONS_SPEC,
  resolveTopCode,
  type SpecColor,
} from "./vehicle-paint.js";

export type VehicleProfileId = "981-boxster-s" | "991.1-carrera-s";
export type VehicleBodyStyle = "roadster" | "coupe" | "cabriolet";
export type VehicleTransmission = "pdk" | "mt6" | "mt7";
export type VehicleBrakeType = "iron" | "pccb";
export type VehicleRoofKind = "soft-top" | "coupe-roof";

export type VehicleProfile = {
  id: VehicleProfileId;
  year: number;
  model: string;
  trim: string;
  chassis: string;
  generation: "981" | "991";
  labelZh: string;
  shortBadge: string;
  bodyStyle: VehicleBodyStyle;
  transmission: VehicleTransmission;
  brakes: VehicleBrakeType;
  engineCode: string;
  displacementL: number;
  layout: "mid-engine" | "rear-engine";
  roofKind: VehicleRoofKind;
  defaultPaint: string;
  defaultInterior: string;
  defaultTop: string;
  defaultOptionsNote?: string;
  specs?: {
    powerPs: number;
    torqueNm: number;
    displacementCc: number;
    wheelbaseMm: number;
    curbWeightKg: number;
    frontTrunkL?: number;
    rearLuggageL?: number;
  };
  catalogGenerations: readonly string[];
  primaryModelRel: string;
  fallbackModelRel: string;
};

/** Roof / sunroof options for 991.1 Coupe models. */
export const COUPE_ROOF_OPTIONS_SPEC = [
  { code: "ROOF-METAL", en: "Standard Metal Roof", zh: "标准金属车顶", hex: "#1A1A1C" },
  { code: "651", en: "Electric Slide/Tilt Sunroof (Metal)", zh: "电动滑动/倾斜金属天窗", hex: "#2A2C30" },
  { code: "653", en: "Electric Slide/Tilt Glass Sunroof", zh: "电动滑动/倾斜玻璃天窗", hex: "#14181E" },
] as const satisfies readonly SpecColor[];

export const DEFAULT_VEHICLE_PROFILE_ID: VehicleProfileId = "981-boxster-s";

export const VEHICLE_PROFILES: readonly VehicleProfile[] = [
  {
    id: "981-boxster-s",
    year: 2014,
    model: "Boxster",
    trim: "S",
    chassis: "981",
    generation: "981",
    labelZh: "2014 Porsche Boxster S (981) PDK",
    shortBadge: "981",
    bodyStyle: "roadster",
    transmission: "pdk",
    brakes: "iron",
    engineCode: "MA1.23",
    displacementL: 3.4,
    layout: "mid-engine",
    roofKind: "soft-top",
    defaultPaint: DEFAULT_PAINT_NAME,
    defaultInterior: DEFAULT_INTERIOR_OPTION,
    defaultTop: DEFAULT_TOP_OPTION,
    catalogGenerations: ["981", "982"],
    primaryModelRel: "garage-models/boxster-primary.glb",
    fallbackModelRel: "flat-six/boxster-real.glb",
  },
  {
    id: "991.1-carrera-s",
    year: 2012,
    model: "911",
    trim: "Carrera S",
    chassis: "991.1",
    generation: "991",
    labelZh: "2012 Porsche 911 Carrera S (991.1) Coupe PDK",
    shortBadge: "991.1",
    bodyStyle: "coupe",
    transmission: "pdk",
    brakes: "iron",
    engineCode: "MA1.03",
    displacementL: 3.8,
    layout: "rear-engine",
    roofKind: "coupe-roof",
    defaultPaint: "Platinum Silver Metallic",
    defaultInterior: "BR",
    defaultTop: "651",
    defaultOptionsNote:
      "1H 铂银金属漆；748 电动折叠外后视镜；651 电动可倾/滑动天窗；423 20英寸 Carrera S 车轮；446 全彩盾徽轮毂盖；483 胎压监控(TPM)；BR/970 黑/铂金灰双色真皮内饰；630 后部车内照明灯组件；583 吸烟者套装；658 动力转向升级版；640 Sport Chrono 组件升级版；840 带换挡拨片三辐运动方向盘；682 Burmester 高端环绕声音响",
    specs: {
      powerPs: 400,
      torqueNm: 440,
      displacementCc: 3799,
      wheelbaseMm: 2450,
      curbWeightKg: 1415,
      frontTrunkL: 145,
      rearLuggageL: 260,
    },
    catalogGenerations: ["991"],
    primaryModelRel: "flat-six/carrera-s-991-1.glb",
    fallbackModelRel: "flat-six/carrera-s-991-1.glb",
  },
];

const PROFILE_MAP = new Map<VehicleProfileId, VehicleProfile>(
  VEHICLE_PROFILES.map((p) => [p.id, p]),
);

const COUPE_ROOF_BY_CODE = new Map<string, SpecColor>(
  COUPE_ROOF_OPTIONS_SPEC.map((r) => [r.code.toUpperCase(), r]),
);

export function isVehicleProfileId(
  id: string | null | undefined,
): id is VehicleProfileId {
  return typeof id === "string" && PROFILE_MAP.has(id as VehicleProfileId);
}

export function getVehicleProfile(id: VehicleProfileId): VehicleProfile {
  return PROFILE_MAP.get(id) ?? PROFILE_MAP.get(DEFAULT_VEHICLE_PROFILE_ID)!;
}

/** Resolve active vehicle profile from explicit ID or legacy vehicle row fields. */
export function resolveVehicleProfile(
  input?:
    | string
    | Partial<Pick<Vehicle, "profile_id" | "chassis" | "model" | "trim">>
    | null,
): VehicleProfile {
  if (typeof input === "string") {
    if (isVehicleProfileId(input)) return getVehicleProfile(input);
    if (input.trim().startsWith("991")) return getVehicleProfile("991.1-carrera-s");
    return getVehicleProfile(DEFAULT_VEHICLE_PROFILE_ID);
  }
  if (input && isVehicleProfileId(input.profile_id)) {
    return getVehicleProfile(input.profile_id);
  }
  if (input?.chassis?.trim().startsWith("991")) {
    return getVehicleProfile("991.1-carrera-s");
  }
  return getVehicleProfile(DEFAULT_VEHICLE_PROFILE_ID);
}

export function paintOptionsForProfile(
  profileId: VehicleProfileId,
): readonly SpecColor[] {
  return profileId === "991.1-carrera-s" ? PAINT_OPTIONS_991_1 : PAINT_OPTIONS;
}

export function interiorOptionsForProfile(
  profileId: VehicleProfileId,
): readonly SpecColor[] {
  return profileId === "991.1-carrera-s"
    ? INTERIOR_OPTIONS_991_1
    : INTERIOR_OPTIONS_SPEC;
}

export function roofOptionsForProfile(
  profileId: VehicleProfileId,
): readonly SpecColor[] {
  const profile = getVehicleProfile(profileId);
  return profile.roofKind === "coupe-roof"
    ? COUPE_ROOF_OPTIONS_SPEC
    : TOP_OPTIONS_SPEC;
}

function coupeRoofEntry(top: string | null | undefined): SpecColor {
  const key = top?.trim().toUpperCase() || "";
  return COUPE_ROOF_BY_CODE.get(key) ?? COUPE_ROOF_OPTIONS_SPEC[0];
}

export function resolveRoofCode(
  profileId: VehicleProfileId,
  top: string | null | undefined,
): string {
  const profile = getVehicleProfile(profileId);
  if (profile.roofKind === "coupe-roof") {
    return coupeRoofEntry(top).code;
  }
  return resolveTopCode(top);
}

export function resolveRoofHex(
  profileId: VehicleProfileId,
  top: string | null | undefined,
): string {
  const profile = getVehicleProfile(profileId);
  if (profile.roofKind === "coupe-roof") {
    return coupeRoofEntry(top).hex;
  }
  const code = resolveTopCode(top);
  return TOP_OPTIONS_SPEC.find((t) => t.code === code)?.hex ?? TOP_OPTIONS_SPEC[0].hex;
}

const BODY_STYLE_ZH: Record<string, string> = {
  roadster: "Roadster 敞篷",
  coupe: "Coupe 硬顶",
  cabriolet: "Cabriolet 敞篷",
};

const TRANS_ZH: Record<string, string> = {
  pdk: "PDK 双离合",
  mt6: "6MT 手动",
  mt7: "7MT 手动",
};

const BRAKES_ZH: Record<string, string> = {
  iron: "铸铁刹车",
  pccb: "PCCB 陶瓷复合刹车",
};

export function formatProfileSummaryZh(
  profile: VehicleProfile,
  vehicle?: Partial<Pick<Vehicle, "body_style" | "transmission" | "brakes">> | null,
): string {
  const body = BODY_STYLE_ZH[vehicle?.body_style || profile.bodyStyle] ?? profile.bodyStyle;
  const trans = TRANS_ZH[vehicle?.transmission || profile.transmission] ?? profile.transmission;
  const brakes = BRAKES_ZH[vehicle?.brakes || profile.brakes] ?? profile.brakes;
  const layout = profile.layout === "rear-engine" ? "后置后驱" : "中置后驱";
  return `${profile.engineCode} ${profile.displacementL.toFixed(1)}L · ${layout} · ${body} · ${trans} · ${brakes}`;
}
