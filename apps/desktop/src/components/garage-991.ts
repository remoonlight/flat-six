import * as THREE from "three";
import subparts991Seed from "../../../../data/seed/xray/parts-991-subparts.json";

export const CARRERA_991_BODY_REL = "flat-six/carrera-s-991-1.glb";

export type Carrera991OemMeta = {
  nameZh: string;
  oemNumber: string;
  relatedOems?: readonly string[];
  petGroup: string;
  applicability: string;
};

export type Carrera991SubPartMeta = Carrera991OemMeta & {
  assemblyId: string;
  meshName: string;
  defaultSkus?: readonly string[];
};

export type Carrera991PartMeta = {
  meshName: string;
  label: string;
  defaultSkus: readonly string[];
  section: "exterior" | "interior";
  oemMeta?: Carrera991OemMeta;
};

export type Carrera991XrayStructureId = "all" | "biw" | "mechanical" | "air" | "lines";

export type Carrera991XrayMeta = {
  id: string;
  label: string;
  structure: Exclude<Carrera991XrayStructureId, "all">;
  defaultSkus: readonly string[];
  modelStatus: "verified-shared" | "blender-oem" | "missing";
  statusNote: string;
};

export const CARRERA_991_XRAY_CHIPS: ReadonlyArray<{
  id: Carrera991XrayStructureId;
  labelZh: string;
}> = [
  { id: "all", labelZh: "全部" },
  { id: "biw", labelZh: "白车身" },
  { id: "mechanical", labelZh: "机械" },
  { id: "air", labelZh: "进排气" },
  { id: "lines", labelZh: "管路与散热" },
];

export const CARRERA_991_XRAY_ASSEMBLIES: readonly Carrera991XrayMeta[] = [
  {
    id: "pm991-biw",
    label: "白车身结构骨架（BIW 钢铝混合）",
    structure: "biw",
    defaultSkus: [],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 参数化 991.1 钢铝混合白车身（依据 WM 5X00IN / WM 4495TW 与外壳全顶点审计，PET 801-* 10 模块 + 36 硬点，零外壳/底盘穿模）",
  },
  {
    id: "pm991-engine",
    label: "后置水平对置六缸发动机（3.8L MA1.03）",
    structure: "mechanical",
    defaultSkus: [
      "991-oil-filter",
      "991-engine-oil",
      "991-spark-plugs",
      "991-coil-pack",
      "991-serpentine-belt",
    ],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v2 7视图精修 2K PBR（IoU 0.906 / EF1 0.630，依据 PET 101-005/103-000/101-010 与 991 维修手册，5 分件）",
  },
  {
    id: "pm991-driveline",
    label: "PDK 双离合变速箱与后桥传动",
    structure: "mechanical",
    defaultSkus: ["991-pdk-fluid", "991-pdk-gear-oil"],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v2 7视图精修 2K PBR（IoU 0.801 / EF1 0.554，ZF 7DT45 PDK + 侧油冷 + 外花键后半轴，4 分件）",
  },
  {
    id: "pm991-suspension",
    label: "前后底盘悬架与转向",
    structure: "mechanical",
    defaultSkus: ["991-tire-front", "991-tire-rear", "991-tpms-sensor"],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v2 双轴 7视图精修 2K PBR（前麦弗逊+电动转向机 EF1 0.631 + 后五连杆 LSA+V拉杆 EF1 0.610，6 分件）",
  },
  {
    id: "pm991-intake",
    label: "后置进气总成与空滤",
    structure: "air",
    defaultSkus: ["991-air-filter"],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v2 7视图精修 2K PBR（IoU 0.801 / EF1 0.552，双腔可变共振进气+节气门+双口后空滤箱，4 分件）",
  },
  {
    id: "pm991-exhaust",
    label: "后置双边四出排气系统（991.1 Carrera S）",
    structure: "air",
    defaultSkus: [],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v7 非PSE原厂真四出 7视图精修 2K PBR（单体横置中鼓+短波纹管侧鼓+对称Y型分叉真四出，三元底面抬高至与油底壳齐平 Y=0.152m，芭蕉118mm缸距对齐MA1.03，7 分件）",
  },
  {
    id: "pm991-fuel",
    label: "前置燃油箱与供给系统",
    structure: "air",
    defaultSkus: [],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v2 7视图精修 2K PBR（IoU 0.845 / 顶底 0.91+，64L 后驱吹塑油箱 + S弯加注管 + 底盘通道供油管，3 分件）",
  },
  {
    id: "pm991-evap",
    label: "活性碳罐与油气回收（EVAP）",
    structure: "air",
    defaultSkus: [],
    modelStatus: "verified-shared",
    statusNote: "991/981 前平台共用件（PETKA 991.201）",
  },
  {
    id: "pm991-cooling",
    label: "前置水冷散热系统",
    structure: "lines",
    defaultSkus: ["991-coolant"],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 991.1 实车校准 2K PBR（非X51标配双侧前置铝水箱+冷凝器+7叶电子扇+导风罩+中通道双冷却硬管，3 分件，与白车身/底盘零穿模）",
  },
  {
    id: "pm991-oil-cooling",
    label: "机油冷却与热交换管路",
    structure: "lines",
    defaultSkus: ["991-engine-oil", "991-oil-filter"],
    modelStatus: "blender-oem",
    statusNote: "Blender 4.3 v2 7视图精修 2K PBR（IoU 0.818 / EF1 0.567，MA1.03 一体机滤/油冷/AOS 座 + 前接 PDK 热交换硬管，3 分件）",
  },
  {
    id: "pm991-brakes",
    label: "制动助力与液压管路",
    structure: "lines",
    defaultSkus: ["991-brake-fluid", "991-front-brake-pads", "991-rear-brake-pads"],
    modelStatus: "verified-shared",
    statusNote: "991/981 前平台共用件（PETKA 991.355）",
  },
];

const XRAY_BY_ID = new Map<string, Carrera991XrayMeta>(
  CARRERA_991_XRAY_ASSEMBLIES.map((a) => [a.id, a]),
);

export function carrera991XrayById(id: string): Carrera991XrayMeta | undefined {
  return XRAY_BY_ID.get(id);
}

export const CARRERA_991_SUBPARTS: readonly Carrera991SubPartMeta[] =
  subparts991Seed.subparts as Carrera991SubPartMeta[];

const SUBPARTS_BY_ASSEMBLY = new Map<string, Carrera991SubPartMeta[]>();
const SUBPART_BY_KEY = new Map<string, Carrera991SubPartMeta>();
for (const sp of CARRERA_991_SUBPARTS) {
  let list = SUBPARTS_BY_ASSEMBLY.get(sp.assemblyId);
  if (!list) {
    list = [];
    SUBPARTS_BY_ASSEMBLY.set(sp.assemblyId, list);
  }
  list.push(sp);
  SUBPART_BY_KEY.set(`${sp.assemblyId}:${sp.meshName}`, sp);
}

export function carrera991SubPartsByAssembly(
  assemblyId: string,
): readonly Carrera991SubPartMeta[] {
  return SUBPARTS_BY_ASSEMBLY.get(assemblyId) ?? [];
}

export function carrera991SubPartByMesh(
  assemblyId: string,
  meshName: string,
): Carrera991SubPartMeta | undefined {
  const exact = SUBPART_BY_KEY.get(`${assemblyId}:${meshName}`);
  if (exact) return exact;
  if (!meshName.startsWith("tripo_part_")) {
    const stripped = meshName.replace(/_\d+$/, "");
    if (stripped !== meshName) {
      return SUBPART_BY_KEY.get(`${assemblyId}:${stripped}`);
    }
  }
  return undefined;
}

export const CARRERA_991_PARTS: readonly Carrera991PartMeta[] = [
  {
    meshName: "Porsche991__Car_Paint__body",
    label: "车身外观车漆（991.1 Coupe）",
    defaultSkus: [],
    section: "exterior",
    oemMeta: {
      nameZh: "白车身外覆件总成（铂银金属漆 1H / LM7T）",
      oemNumber: "991.503.901.00GRV",
      relatedOems: ["991.503.961.00GRV", "991.503.962.00GRV"],
      petGroup: "PET 801-040 / 801-070",
      applicability: "991.1 窄体后驱 Coupe（选装 651 天窗 / 1H 铂银金属漆）；钣金件出厂为 GRV 底漆状态",
    },
  },
  {
    meshName: "Porsche991__brake_caliper",
    label: "制动卡钳（铸铁前6/后4红卡钳）",
    defaultSkus: ["991-front-brake-pads", "991-rear-brake-pads"],
    section: "exterior",
    oemMeta: {
      nameZh: "前6活塞/后4活塞红色一体式制动卡钳（非PCCB）",
      oemNumber: "991.351.423.15",
      relatedOems: ["991.351.424.15", "991.352.423.14", "991.352.424.14"],
      petGroup: "PET 601-000 / 602-000",
      applicability: "991.1 Carrera S 铸铁制动标配红卡钳（前左 423.15 / 前右 424.15 / 后左 423.14 / 后右 424.14）",
    },
  },
  {
    meshName: "Porsche991__brake_disc",
    label: "制动盘与制动液系统",
    defaultSkus: ["991-brake-fluid", "991-front-pad-sensor", "991-rear-pad-sensor"],
    section: "exterior",
    oemMeta: {
      nameZh: "打孔通风铸铁制动盘（前340mm / 后330mm）",
      oemNumber: "991.351.403.01",
      relatedOems: ["991.351.404.01", "991.352.403.01", "991.352.404.01"],
      petGroup: "PET 601-000 / 602-000",
      applicability: "991.1 Carrera S 铸铁盘（前 340×34mm 左 403/右 404；后 330×28mm 左 403/右 404，非 PCCB）",
    },
  },
  {
    meshName: "Porsche991__wheel_rim_0",
    label: "20英寸 Carrera S 轮毂（选装423/446）",
    defaultSkus: ["991-tpms-sensor"],
    section: "exterior",
    oemMeta: {
      nameZh: "20 英寸 Carrera S 十辐铝合金轮毂（前 8.5J / 后 11J）",
      oemNumber: "991.362.161.04",
      relatedOems: ["991.362.166.04"],
      petGroup: "PET 601-010",
      applicability: "选装 PR 423（前 20×8.5J ET57 为 161.04 / 后 20×11J ET70 为 166.04；配选装 446 彩色盾徽轮盖）",
    },
  },
  {
    meshName: "Porsche991__tire_set",
    label: "前后轮胎（245/35 & 295/30 ZR20）",
    defaultSkus: ["991-tire-front", "991-tire-rear"],
    section: "exterior",
    oemMeta: {
      nameZh: "保时捷 N0/N1 认证夏季运动轮胎（20 英寸）",
      oemNumber: "N0/N1 规格（无单一 OEM 号）",
      petGroup: "PET 601-010",
      applicability: "前 245/35 ZR20 / 后 295/30 ZR20，匹配选装 423 轮毂与 483 TPM 胎压监控",
    },
  },
  {
    meshName: "Porsche991__rear_exhaust_trim",
    label: "双边四出排气尾喉与后机舱（3.8L MA1.03）",
    defaultSkus: ["991-oil-filter", "991-air-filter", "991-spark-plugs"],
    section: "exterior",
    oemMeta: {
      nameZh: "Carrera S 原厂双边四出镀铬排气尾喉",
      oemNumber: "991.111.761.61",
      relatedOems: ["991.111.762.72"],
      petGroup: "PET 202-000",
      applicability: "991.1 Carrera S 非 PSE 标配镀铬双出尾喉（左 761.61 / 右 762.72）",
    },
  },
  {
    meshName: "Porsche991__window_glass",
    label: "前后风挡与车窗玻璃",
    defaultSkus: ["991-wiper-blades"],
    section: "exterior",
    oemMeta: {
      nameZh: "Coupe 前夹层风挡玻璃",
      oemNumber: "991.541.911.24",
      petGroup: "PET 805-000",
      applicability: "991.1 Coupe 前风挡（后继替代 -00/-02/-16；按实车雨感/灰色遮阳带选装核对）",
    },
  },
  {
    meshName: "Porsche991__headlamp_front",
    label: "前大灯与日间行车灯",
    defaultSkus: [],
    section: "exterior",
    oemMeta: {
      nameZh: "前双氙气大灯总成（左/右）",
      oemNumber: "991.631.175.05",
      relatedOems: ["991.631.176.05"],
      petGroup: "PET 905-000",
      applicability: "991.1 标配双氙气前大灯（左 175 / 右 176；若配 PDLS 动态随动需按 VIN 核对后缀）",
    },
  },
  {
    meshName: "Porsche991__taillamp_rear_0",
    label: "后尾灯组",
    defaultSkus: [],
    section: "exterior",
    oemMeta: {
      nameZh: "LED 后尾灯总成（左/右）",
      oemNumber: "991.631.145.12",
      relatedOems: ["991.631.146.12"],
      petGroup: "PET 905-010",
      applicability: "991.1 窄体后驱 LED 尾灯（左 145.12 / 右 146.12；后继版本 -16）",
    },
  },
  {
    meshName: "Porsche991__exterior_mirror_trim",
    label: "外后视镜与金属饰件（选装748）",
    defaultSkus: [],
    section: "exterior",
    oemMeta: {
      nameZh: "电动可折叠外后视镜总成（选装 748）",
      oemNumber: "991.731.027.04",
      relatedOems: ["991.731.028.04"],
      petGroup: "PET 809-005",
      applicability: "991.1 电动折叠外后视镜底座总成（PR 748，左 027 / 右 028；按 VIN 核对防眩目/记忆后缀）",
    },
  },
  {
    meshName: "Porsche991__exterior_trim_0",
    label: "前备箱与外部黑色饰件/格栅",
    defaultSkus: ["991-cabin-prefilter", "991-battery"],
    section: "exterior",
    oemMeta: {
      nameZh: "前保险杠进气格栅与前舱集雨饰板",
      oemNumber: "991.505.551.01",
      relatedOems: ["991.572.371.00", "999.611.080.10"],
      petGroup: "PET 802-000 / 813-000",
      applicability: "991.1 前杠外侧散热格栅与前备箱罩板区（内含外置空调粗滤及 12V AGM 蓄电池）",
    },
  },
  {
    meshName: "Cabin__991__interior_seats",
    label: "座舱与双色真皮内饰（BR/970）",
    defaultSkus: ["991-cabin-filter"],
    section: "interior",
    oemMeta: {
      nameZh: "黑色/铂金灰双色调真皮座舱内饰（BR / 选装 970）",
      oemNumber: "991.573.623.00",
      petGroup: "PET 807-000 / 813-000",
      applicability: "选装 BR/970 双色真皮、840 换挡拨片运动方向盘、682 Burmester 音响；副驾手套箱下方配内循环活性炭滤芯",
    },
  },
];

const PART_BY_MESH = new Map<string, Carrera991PartMeta>(
  CARRERA_991_PARTS.map((p) => [p.meshName, p]),
);

const PICK_ALIAS_TO_PRIMARY: Record<string, string> = {
  Porsche991__wheel_rim_1: "Porsche991__wheel_rim_0",
  Porsche991__headlamp_drl: "Porsche991__headlamp_front",
  Porsche991__taillamp_rear_1: "Porsche991__taillamp_rear_0",
  Porsche991__taillamp_lens_0: "Porsche991__taillamp_rear_0",
  Porsche991__taillamp_lens_1: "Porsche991__taillamp_rear_0",
  Porsche991__exterior_trim_1: "Porsche991__exterior_trim_0",
};

export function normalizeCarrera991PickRef(meshName: string): string {
  return PICK_ALIAS_TO_PRIMARY[meshName] ?? meshName;
}

export function carrera991PartByMesh(
  meshName: string,
): Carrera991PartMeta | undefined {
  return PART_BY_MESH.get(normalizeCarrera991PickRef(meshName));
}

function primaryMaterialName(mesh: THREE.Mesh): string {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return mat?.name || "";
}

function applyPreservedFinish(
  mesh: THREE.Mesh,
  hex: string,
  metalness: number,
  roughness: number,
) {
  const mats = Array.isArray(mesh.material)
    ? mesh.material
    : mesh.material
      ? [mesh.material]
      : [];
  for (const m of mats) {
    if (!(m instanceof THREE.MeshStandardMaterial)) continue;
    m.color.set(hex);
    m.metalness = metalness;
    m.roughness = roughness;
    m.needsUpdate = true;
  }
  mesh.userData.preserveGarageMaterial = true;
}

/**
 * Prepare `.local/flat-six/carrera-s-991-1.glb` for the unified garage viewer:
 * - Semantic mesh naming for paint, glass, interior, calipers, rims, tires, lamps
 * - Carrera S red iron-brake calipers, alloy rims, matte tires
 * - Normalize scale to 4.491 m real length, centered at X=0, Z=0, tires on Y=0
 */
export function prepareCarrera991(
  bodyScene: THREE.Object3D,
  opts?: { brakes?: string | null },
) {
  const counts: Record<string, number> = {};
  const nextIndex = (key: string) => {
    const idx = counts[key] ?? 0;
    counts[key] = idx + 1;
    return idx;
  };

  bodyScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const matName = primaryMaterialName(obj);

    switch (matName) {
      case "11Mtl":
        obj.name = "Porsche991__Car_Paint__body";
        break;
      case "Window1Mtl":
        obj.name = "Porsche991__window_glass";
        break;
      case "Sw1Mtl":
        obj.name = "Cabin__991__interior_seats";
        break;
      case "Ca1Mtl":
        obj.name = "Porsche991__brake_caliper";
        applyPreservedFinish(
          obj,
          opts?.brakes === "pccb" ? "#E6B800" : "#C81018",
          0.35,
          0.22,
        );
        break;
      case "Ri1Mtl":
        obj.name = `Porsche991__wheel_rim_${nextIndex("rim")}`;
        applyPreservedFinish(obj, "#C8CCD2", 0.82, 0.24);
        break;
      case "T1Mtl":
        obj.name = "Porsche991__tire_set";
        applyPreservedFinish(obj, "#1A1B1E", 0.04, 0.86);
        break;
      case "R1Mtl":
        obj.name = "Porsche991__brake_disc";
        break;
      case "Meshesbody0241Mtl":
        obj.name = "Porsche991__rear_exhaust_trim";
        break;
      case "Ln2Mtl":
        obj.name = "Porsche991__headlamp_front";
        break;
      case "Ln16Mtl":
        obj.name = "Porsche991__headlamp_drl";
        break;
      case "Ln20Mtl":
        obj.name = `Porsche991__taillamp_rear_${nextIndex("tailRear")}`;
        break;
      case "Ln5Mtl":
        obj.name = `Porsche991__taillamp_lens_${nextIndex("tailLens")}`;
        break;
      case "M1Mtl":
        obj.name = "Porsche991__exterior_mirror_trim";
        break;
      case "Meshesbody0791Mtl":
        obj.name = `Porsche991__exterior_trim_${nextIndex("extTrim")}`;
        break;
      default: {
        const cleanMat = (matName || obj.name || "part").replace(/[^A-Za-z0-9_]/g, "_");
        obj.name = `Porsche991__detail_${cleanMat}`;
        break;
      }
    }
  });

  bodyScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(bodyScene);
  const size = box.getSize(new THREE.Vector3());
  const lengthAxis = size.z > size.x ? size.z : Math.max(size.x, size.y, size.z);
  if (lengthAxis > 0.001) {
    const scaleFactor = 4.491 / lengthAxis;
    bodyScene.scale.multiplyScalar(scaleFactor);
    bodyScene.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(bodyScene);
    const center = box2.getCenter(new THREE.Vector3());
    bodyScene.position.set(-center.x, -box2.min.y, -center.z);
    bodyScene.updateMatrixWorld(true);
  }
}
