import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { type FrontFit, darkTailLamps, floorRef, loft, rearPark, frontPrefix, frontRows, matchesFit, visiblePlate, piercedPlate, roundedPath, split, sweepProfile } from "./exterior-981";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const prefix = "Exterior__rear-bumper__SM_RearKit_0000003_MAT_";
const paint = prefix + "718_Car_Paint_Base_00076_0__part_";
const detail = prefix + "Details_MAT130_0__";
const paired = (fit: FrontFit) => fit.version === "boxster-sport" ||
  (fit.version === "boxster" && (fit.park || fit.rearOption === "635"));

const brand = detail + "rear_badge_trim";
const badgePrefix = "Exterior__other__981__badge";
const model = badgePrefix + "Model", gradeS = badgePrefix + "S", gradeGts = badgePrefix + "GTS";
const isGts = (fit: FrontFit) => fit.version === "boxster-sport" && fit.inlet === "011";

// PET 202-000 #1: the two outlets form one part, not the silencer or diffuser.
const outlet = "Exterior__other__718__GEO_Chassis_SUB8";
const tailLens = (left: boolean) => prefix + "Glass067_0__part_" + (left ? "002" : "001");

function tipSpec(fit: FrontFit) {
  const sport = fit.version === "spyder" || isGts(fit);
  const base = !sport && fit.blade === "008";
  if (!sport && !fit.blade) return null;
  if (fit.chromeTip || (!sport && fit.sportExhaust)) {
    return { style: "chrome", name: "镀铬双圆尾喉", oem: base ? "981.111.961.00" : "981.111.961.01" };
  }
  if (sport) return { style: "black", name: "黑色双圆尾喉", oem: "981.111.361.61" };
  return base ? { style: "oval", name: "单椭圆尾喉", oem: "981.111.261.00" }
    : { style: "brushed", name: "拉丝不锈钢双圆尾喉", oem: "981.111.361.00" };
}

// In body mm. Sweep from the inlet over the rolled lip and back into the bore.
// The lower edge retracts behind the upper edge, following the diffuser rake.
function tipShell(oval: boolean, dark: boolean) {
  const xyz: number[] = [], rgb: number[] = [], faces: number[] = [];
  const segments = 64;
  // 2.7 rear elevation: shallow bottom arc, full upper shoulders, widest
  // below the centreline. Fit to the existing 335 mm surround, not an ellipse.
  const contour = oval ? new THREE.CatmullRomCurve3([
    [0,36],[-32,35],[-58,31],[-74,23],[-86,9],[-91,-8],[-89,-21],
    [-80,-30],[-64,-34],[-33,-36],[0,-36],[33,-36],[64,-34],[80,-30],
    [89,-21],[91,-8],[86,9],[74,23],[58,31],[32,35],
  ].map(([x,y])=>new THREE.Vector3(x,y,0)),true) : null;
  const section = Array.from({length:segments},(_,i)=>{
    const a = 2*Math.PI*i/segments;
    const point = contour?.getPointAt(i/segments) ?? new THREE.Vector3(46*Math.cos(a),46*Math.sin(a),0);
    const tangent = contour?.getTangentAt(i/segments) ?? new THREE.Vector3(-Math.sin(a),Math.cos(a),0);
    return { point, nx: -tangent.y, ny: tangent.x };
  });
  const rings = [
    [101,oval ? 10 : 19,.08],[97,oval ? 9 : 18,.18],[95,4,.26],[92,1,.38],[52,0,.52],[6,0,.42],[2,.3,.65],[.4,1.6,1],[0,3,.9],
    [.2,4.2,.72],[1.4,5.4,.34],[4,6,.07],[8,6,.012],[18,7,.005],[32,8,.002],[46,10,.0008],
  ];
  for (const side of oval ? [0] : [-1,1]) {
    const start = xyz.length/3;
    for (const [depth, inset, tone] of rings) {
      const row = xyz.length/3;
      for (let i=0; i<segments; i++) {
        const {point,nx,ny} = section[i], t = Math.min(1,depth/101);
        const x = point.x+nx*inset, y = point.y+ny*inset;
        const c = tone*(dark ? .026 : .36);
        xyz.push((x+side*(50-4*t))*.001, (y+(oval ? 151 : 157)+15*t)*.001, (-2134+depth-.28*y+.03*Math.abs(x))*.001);
        rgb.push(c*.96,c,c*1.035);
        if (row!==start) {
          const a0 = row+i, a1 = row+(i+1)%segments;
          faces.push(a0-segments,a0,a1,a0-segments,a1,a1-segments);
        }
      }
    }
    // Recessed shadow at the merge, behind the visible return.
    const end = xyz.length/3;
    xyz.push(side*.047,.16,-2.077);
    rgb.push(.0002,.0002,.0002);
    for (let i=0; i<segments; i++) faces.push(end,end-segments+(i+1)%segments,end-segments+i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function fitOutlets(root: THREE.Group) {
  const mesh = root.getObjectByName(outlet);
  if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
  const mat = mesh.material;
  // The donor has an automotive paint clearcoat. It mirrors the room inside
  // the bore and turns the silencer behind the opening almost white.
  const feed = root.getObjectByName("Exterior__other__尾排");
  if (feed instanceof THREE.Mesh && feed.material instanceof THREE.MeshStandardMaterial) {
    const steel = feed.material;
    if (steel instanceof THREE.MeshPhysicalMaterial) steel.clearcoat = 0;
    steel.color.setHex(0x313339);
    steel.roughness = .64;
    steel.metalness = .88;
    steel.envMapIntensity = .15;
    steel.needsUpdate = true;
  }
  if (mat instanceof THREE.MeshPhysicalMaterial) {
    mat.clearcoat = 0;
    mat.clearcoatNormalMap = null;
  }
  const world = mesh.matrixWorld.clone().invert();
  let current = "";
  return (fit: FrontFit) => {
    const style = tipSpec(fit)?.style ?? "brushed";
    if (style === current) return;
    current = style;
    const g = tipShell(style === "oval",style === "black").applyMatrix4(world);
    mesh.geometry.dispose();
    mesh.geometry = g;
    mat.color.setHex(0xffffff);
    mat.map = mat.normalMap = mat.metalnessMap = mat.roughnessMap = null;
    mat.vertexColors = true;
    mat.side = THREE.DoubleSide;
    mat.roughness = style === "chrome" ? .14 : style === "black" ? .37 : .43;
    mat.metalness = 1;
    mat.envMapIntensity = style === "black" ? .18 : .53;
    mat.needsUpdate = true;
  };
}


export function badgeVisible(name: string, fit: FrontFit) {
  if (!name.startsWith(badgePrefix)) return true;
  if (fit.omitModel) return false;
  if (name === gradeGts) return isGts(fit);
  if (name === gradeS) return fit.version !== "spyder" && !isGts(fit) && fit.blade === "009";
  return true;
}

const pairRef = detail + "rear_diffuser_pair";
const wing = paint + "007__Car_Paint";
const underside = paint + "009__Car_Paint";
const rocker = (side: string) => detail + "spoilerLift" + side;

const chassis = (id: string) => "Exterior__other__718__GEO_Chassis_SUB0_Part_" + id + "__Car_Paint";
export const axleBrace = (left: boolean) => "Exterior__other__Source__hq_body_186__part_02" + (left ? 0 : 1);
const archRef = (key: string, side: string) => "Exterior__other__981__arch_" + key + side;
const wellRef = (front: boolean, side: string) =>
  "Exterior__other__981__well" + (front ? "Front" : "Rear") + side;
const wheelHouse = (side: string, front = false) =>
  "Exterior__other__981__housing" + (front ? "Front" : "") + side;
const axlePlate = "Exterior__other__981__axlePlate";
const hood = "Exterior__front-trunk__718__GEO_Hood_SUB0__Car_Paint";
const crest = "Exterior__front-trunk__718__GEO_Hood_SUB1";
const pad = "Exterior__front-trunk__981__crestPad";
const shell = "Exterior__other__718__";
const screen = shell + "EXT_GLASS_FRONT";
const wiper = (side: string) => shell + "GEO_" + side + "_Wiper_";
const wiperCap = (side: string) => "Exterior__other__981__wiperCap" + side;
const stopLamp = "Exterior__other__718__EXT_GLASS_REAR";
const sidePanel = "Exterior__other__718__GEO_Chassis_SUB1_Part_";
const quarter = (left: boolean) => paint + (left ? "006" : "005") + "__Car_Paint";
const aperturePaint = (side: string) => "Exterior__other__981__doorAperturePaint__" + side + "__Car_Paint";
const doorSkin = (s: string) => shell + "GEO_" + s + "_door_SUB0__Car_Paint";
const doorEdge = (s: string) => shell + "GEO_" + s + "_door_SUB1";
const doorPiece = (s: string, id: string) => "Exterior__other__981__" + id + s +
  (["handle","kessyStrip","liner","cap","rim"].includes(id) ? "__Car_Paint" : "");
const doorWindows = [
  { side: "L", label: "左", pane: shell + "EXT_GLASS_LEFT", trim: sidePanel + "005", number: "981.542.511.", strip: "981.537.481." },
  { side: "R", label: "右", pane: shell + "EXT_GLASS_RIGHT", trim: sidePanel + "004", number: "981.542.512.", strip: "981.537.482." },
];
const stripHandles = new Map(doorWindows.map(({ side }) => [doorPiece(side, "kessyStrip"), doorPiece(side, "handle")]));
const innerPane = (side: string) => "Exterior__windows__718__GEO_INNER_DOOR_GLASS_" + side;
const doorPanes = new Set(doorWindows.flatMap(({ side, pane }) => [pane, innerPane(side)]));
export const isDoorPane = (name: string) => doorPanes.has(name);
const rearLid = "Exterior__rear-trunk__718__GEO_Chassis_SUB0__tail_lid__Car_Paint";
const canopy = "Exterior__soft-top__SM_SoftTop_0000001_MAT_";
const roofLiner = "Cabin__liner__718__GEO_Chassis_SUB5";
const fabric = canopy + "SoftTop_0", windowPane = canopy + "Glass067_0";
const roofPiece = (end: boolean, left: boolean) => "Exterior__other__981__roof" + (end ? "End" : "Rail") + (left ? "L" : "R");
const roofSeal = sidePanel + "001";
const pillarSeal = (left: boolean) => sidePanel + (left ? "009" : "008");
const intakes = [
  { left: true, trim: sidePanel + "003_011_013", frame: detail + "right_side_details__分块", number: "981.504.561",
    // Inner boundary after removing the two donor bars. Patch only the four roots.
    opening: [150,147,253,259,260,264,266,267,268,269,270,271,273,275,277,278,279,281,280,283,282,284,249,250,161,201,213,212,228,227,154,151],
    roots: [
      [147,148,234,147,234,253,148,218,231,148,231,234,231,232,234],
      [151,152,149,151,149,150,152,216,220,152,220,149,216,64,256,216,256,220],
      [280,108,198,280,198,283,108,109,197,108,197,198],
      [279,112,107,279,107,281,112,106,107],
    ] },
  { left: false, trim: sidePanel + "002_010_012", frame: detail + "left_side_details__分块", number: "981.504.562",
    opening: [249,250,267,281,282,336,329,328,326,324,32,33,34,35,37,38,322,78,79,96,97,99,100,314,136,138,141,145,146,147,305,302],
    roots: [
      [250,252,268,250,268,267,252,253,256,252,256,268,256,271,268],
      [302,303,251,302,251,249,303,304,240,303,240,251,304,235,239,304,239,240],
      [79,65,92,79,92,96,65,66,90,65,90,92],
      [322,60,67,322,67,78,60,63,67],
    ] },
];

export const rearSeeds = new Map([
  [outlet,"981-98111196101"], [tailLens(true),"981-98163198302"], [tailLens(false),"981-98163198402"],
  [roofLiner, "981-98156101500"], [brand, "981-98155923300"], [rearLid, "981-98151201106"], [fabric, "981-98156101500"], [windowPane, "981-98156101500"],
  [quarter(true), "981-98150396103"], [quarter(false), "981-98150396203"],
  [doorSkin("L"), "981-98153191104"], [doorSkin("R"), "981-98153191204"],
  ...doorWindows.map(w => [w.pane, "981-" + w.number.replaceAll(".", "") + "02"] as const),
  [hood, "981-99151101104"], [screen, "981-98154191123"],
  ...intakes.map(i => [i.trim, "981-" + i.number.replaceAll(".", "") + "02"] as const),
  ["Rear981__cover", "981-98150502135"], [wing, "981-98150424107"],
  [stopLamp, "981-98151271500"], [chassis("010"), "981-98151271500"],
  [chassis("004"), "981-98150466206"], [chassis("005"), "981-98150466106"],
]);

export function stockBodyLink(ref: string, skus: readonly string[], note?: string | null) {
  if (skus.length !== 1) return false;
  if (ref === roofLiner || ref === stopLamp || ref === chassis("010") || ref === brand || ref === rearLid || ref === fabric || ref === windowPane) return !note && skus[0] === rearSeeds.get(ref);
  return doorWindows.some(({ side, label, pane, number }) =>
    ref === pane || ref === doorSkin(side) || ref === quarter(side === "L") ? !note && skus[0] === rearSeeds.get(ref) :
    ref === innerPane(side) && skus[0] === "981-" + number.replaceAll(".", "") + "00" &&
    note === `PETKA 明文 EPC 805-000 / 3：车门窗玻璃，${label}侧，D >> - MJ 2014；718 视觉补件对应 981 目录参考，不证明 VIN 适配。来源 data/seed/petka/plaintext-archive/PETKA_Porsche_981_EPC.csv。`);
}

export function rearBucket(name: string) {
  if (!name.startsWith(detail)) return stripHandles.get(name) ?? name;
  const id = name.slice(detail.length);
  return id === "rear_diffuser_L_shell" || id === "rear_diffuser_R_shell" || bars.some(([key]) => id === key) ? pairRef : name;
}

export function rearExteriorRef(name: string, fit: FrontFit) {
  if (!fit.keyless && stripHandles.has(name)) return stripHandles.get(name)!;
  return name.startsWith(detail) && rearKey(name, fit) === "Rear981__lowerPair" ? pairRef : name;
}

export function rearKey(name: string, fit: FrontFit) {
  if (name.startsWith("Rear981__")) return name;
  switch (name) {
    case paint + "001__Car_Paint": return "Rear981__cover";
    case paint + "012__Car_Paint":
    case paint + "013__Car_Paint": return "Rear981__cap";
    case pairRef: return "Rear981__lowerPair";
    case detail + "exhaust_surround": return "Rear981__centre";
    case detail + "rear_diffuser_L_shell": return paired(fit) ? "Rear981__lowerPair" : "Rear981__lowerL";
    case detail + "rear_diffuser_R_shell": return paired(fit) ? "Rear981__lowerPair" : "Rear981__lowerR";
    default: {
      if (!name.startsWith(detail)) return null;
      const key = name.slice(detail.length);
      if (!bars.some(([id]) => id === key)) return null;
      return fit.inlet === "XAT" ? "Rear981__" + key : "Rear981__lowerPair";
    }
  }
}

export const rearCamera = (fit: FrontFit) => fit.version === "spyder" ? fit.rearOption === "7X9" : fit.camera;

export function rearParts(fit: FrontFit, whole = false, visible?: readonly string[]) {
  const sport = fit.version === "boxster-sport", spyder = fit.version === "spyder";
  const gts = isGts(fit);
  const diagram = sport ? gts ? "802-011" : "802-012" : "802-010";
  const camera = rearCamera(fit);
  const park = rearPark(fit);
  const cover = sport
    ? fit.northAmerica ? camera ? "021.34" : "021.31" : camera ? "021.33" : "021.30"
    : fit.northAmerica ? camera ? "020.26" : "020.21" : camera ? "020.28" : "020.20";
  const replacement = fit.northAmerica ? !sport && !camera ? "981505020A1" : null
    : !camera ? "981505020A0" : sport ? "981505021F9" : "981505020A4";
  function part(key: string, pos: number | string, name: string, oem: string, successor: string | null = null, alternate = "", eur?: number | null) {
    return { target: key.startsWith("Exterior__") ? key : "Rear981__" + key, pos: typeof pos === "string" ? pos : diagram + " · " + pos, name, oem, successor, alternate, eur };
  }
  const tail = spyder ? "80" : "00";
  const parts = [
    part("cover", 1, "后保险杠面罩", "981.505." + cover, replacement),
    part("cap", 2, "后牵引钩盖", "991.505.803.00 G2L", "99150580304G2L"),
    part("centre", sport ? 7 : 6, "后中央挡板", sport ? "981.505.811.03 OK1" : "981.505.811." + tail + " 1E0"),
  ];
  if (paired(fit)) {
    const pair = gts ? park ? "021.32" : "021.36" : sport ? park ? "021.35" : "021.37" : "020.22";
    parts.push(part("lowerPair", sport ? 5 : 26, "后下饰板（左右一套）", "981.505." + pair,
      gts ? park ? "981505021F0" : "981505021F2" : sport ? null : "981505020A2",
      !park ? "单订：左 981.505.511.02 G2X · 右 981.505.512.02 G2X" :
        sport && !gts ? "套件内：左 981.505.511.03 G2X · 右 981.505.512.03 G2X" : ""));
  } else {
    parts.push(part("lowerL", spyder ? 3 : 7, "左后下饰板", "981.505.511." + tail + " 1E0"),
      part("lowerR", spyder ? 4 : 8, "右后下饰板", "981.505.512." + tail + " 1E0"));
  }
  if (sport && !gts) for (const [id, label, number, pos] of bars) {
    parts.push(part(id, "ENU 32/14 · 图 3 · " + pos, "后下饰板" + label, "981.505." + number + ".00 G2X"));
  }
  if (whole) {
    const add = (target: string, pos: string, name: string, oem: string, successor: string | null = null) =>
      parts.push(part(target, pos, name, oem, successor));
    const tip = tipSpec(fit);
    const pr = [spyder ? "981SP" : gts ? "011" : fit.blade,
      (spyder || gts || fit.sportExhaust) && "XLF",fit.chromeTip && "XLS"].filter(Boolean);
    parts.push(part(outlet, "202-000 · 1", tip?.name ?? "尾喉 · 待选 008/009", tip?.oem ?? "", null, "PR " + pr.join(" · ")));
    if (!darkTailLamps(fit)) {
      for (const left of [true,false]) {
        const oem = "981.631." + (left ? "141." : "142.") + (spyder ? "82" : "12");
        parts.push(part(tailLens(left), "905-005 · 1", (left ? "左" : "右") + "标准红色尾灯", oem, null,
          spyder ? "PR -XXR" : "PR -XXR · 2014 年款起，早期车按车架号核对"));
      }
    }

    if (visible?.includes(model)) {
      const gloss = gts && fit.blackPack;
      const finish = gloss ? "高光黑" : gts || spyder ? "黑色" : "电镀银";
      add(brand, "810-000 · 4", "PORSCHE 字标 · " + finish,
        gloss ? "991.559.235.91" : gts || spyder ? "991.559.235.90" : "981.559.233.00");
      if (!fit.omitModel) {
        add(model, "810-000 · 5", (spyder ? "Spyder" : "Boxster") + " 字标 · " + finish,
          spyder ? "981.559.265.00" : "981.559.237." + (gloss ? "03" : gts ? "02" : "01"));
        if (gts) add(gradeGts, "810-000 · 7", "GTS 字标 · " + finish, "981.559.261." + (gloss ? "02" : "01"));
        else if (badgeVisible(gradeS, fit)) add(gradeS, "810-000 · 6", "S 字标 · 电镀银", "981.559.243.01");
      }
    }
    add(hood, "803-000 · 1", "前舱盖 · 涂底漆", "991.511.011.04 GRV");
    add(crest, "810-000 · 1", "前舱盖盾徽", "991.559.211.00", "9P1853601");
    parts.push(part(pad, "810-000 · 2", "盾徽垫板", "991.559.215.02", "9P1853611", "", 11.21));
    const cameraGlass = fit.signs || fit.highBeam || fit.lampPr === "800";
    add(chassis("006"), "801-045 · 3", "前挡风玻璃上框 · 涂底漆", "981.502.529.00 GRV");
    add(floorRef(1), "801-070 · 1", "后行李厢地板隔热板", "981.504.405.01");
    const frontFloor = frontRows(fit, "floorFront")[0];
    if (frontFloor) add(floorRef(2), "801-070 · 2", frontFloor.name, frontFloor.oem, frontFloor.pricedAs);
    add(floorRef(4), "801-070 · 4", "中央车底护板", "991.504.603.00");
    add(floorRef(5), "801-070 · 5", "左侧车底护板", "991.504.605.00");
    add(floorRef(6), "801-070 · 6", "右侧车底护板", "991.504.606.00");
    add(floorRef(8), "801-070 · 8", "后车底护板", "981.504.609.00");
    if (!visible || visible.includes(axlePlate))
      add(axlePlate, "501-001 · " + (spyder ? 12 : 8), "后桥支撑板", "981.331.261." + (spyder ? "11" : "02"));
    const later = spyder || gts || cameraGlass || (sport && fit.blackPack);
    const mode = Number(fit.mirrorMode ?? 254), power = mode >= 258, dim = [256,257,260,261].includes(mode);
    const aspheric = fit.leftGlass === "265", black = sport && fit.blackPack;
    for (const { side, label, pane, trim, number, strip } of doorWindows) {
      const left = side === "L", piece = (id: string) => doorPiece(side, id);
      const pair = (first: number) => String(first + Number(!left));
      const separate = visible?.includes(aperturePaint(side));
      add(quarter(left), "801-050 · 1", label + "侧围外板" + (separate ? "" : " · 含门洞后段"),
        "981.503." + pair(961) + (spyder ? ".03 GRV" : ".02 GRV"));
      add(chassis(left ? "008" : "007"), "801-045 · " + (spyder ? 6 : 5), label + " A 柱及门槛加强件" + (separate ? " · 仅示外露上段" : ""),
        "981.502." + pair(163) + ".00 GRV");
      const arch = (key: string,pos: number,name: string,oem: string) =>
        add(archRef(key,side),"801-075 · "+pos,label+name,oem);
      const variant = spyder ? "11" : gts || !fit.blade ? null : fit.blade==="008" ? "03"
        : "06";
      // The front wheel wells are regions of the front end, not two separately priced #8 side plates.
      parts.push(part(wellRef(true, side), "801-005 · 1", label + "前轮罩 · 内拱", "", null,
        "车前部总成（左舵）991.501.991.00 GRV · 未单列轮罩件号"));
      add(wellRef(false, side), "801-035 · 9", label + "后轮罩 · 内板", "981.501." + pair(983) + ".00 GRV");
      add(archRef("fenderMount",side), "801-040 · 5", label + "前翼子板支架", "981.502." + pair(347) + ".00 GRV");
      add(archRef("archJoin",side), "801-050 · 6", label + "后轮罩连接件", "981.502." + pair(815) + ".00 GRV");
      // Right-hand GRV is listed only in the exact teile reference, not the bulk SKU table.
      parts.push(part(archRef("wellBrace",side), "801-035 · 6", label + "后轮罩加强件 · 底板段",
        "981.501." + pair(523) + ".00 GRV", null, "", left ? undefined : 583.03));
      add(wheelHouse(side, true), "801-010 · 8", label + "前轮罩侧板", "991.501." + pair(535) + (spyder ? ".01 GRV" : ".00 GRV"));
      add(wheelHouse(side), "801-050 · 7", label + "后轮罩外板 · 上弧", "981.502." + pair(515) + ".00 GRV");
      arch("front",left?1:3,"前轮罩内衬 · 前段",variant ? "981.504."+pair(501)+"."+variant : "");
      arch("pillar",(spyder?12:11)+Number(!left)," A 柱挡板 · 黑色","981.504."+pair(641)+".00 1E0");
      arch("wing",20," A 柱翼子板挡板 · 黑色","991.555."+pair(747)+".00 1E0");
      arch("return",left?2:4,"前轮罩内衬 · 后段","981.504."+pair(503)+(spyder&&left?".01":".00"));
      arch("rear",(spyder?10:14)+Number(!left),"后轮罩内衬 · 前段","981.504."+pair(505)+(spyder?".01":".00"));
      if (!spyder) {
        arch("inner",9,"前轮罩导风板","991.504."+pair(791)+".00");
        arch("outer",10,"前轮罩导风罩","991.504."+pair(771)+".00");
      }
      add(axleBrace(left), "501-001 · 9", label + "后桥对角撑", "981.331." + pair(131) + ".06");
      if (!visible || visible.includes(piece("handle"))) {
        add(doorSkin(side), "804-000 · 1", label + "车门壳 · 涂底漆", "981.531." + pair(911) + (spyder ? ".04 GRV" : ".05 GRV"),
          !spyder && !left ? "98153191206GRV" : null);
        add(piece("handle"), "804-020 · 1", label + "外门把手" + (fit.keyless ? " · 625 无钥匙进入" : " · 基础型"),
          "991.537." + pair(613) + (fit.keyless ? ".03" : ".02"));
        if (fit.keyless && !spyder && visible?.includes(piece("kessyStrip")))
          add(piece("kessyStrip"), "804-020 · " + (left ? 9 : 10), label + "外门把手饰条 · 625 无钥匙进入 · 2014 款起",
            "991.537." + pair(723) + ".01");
        add(piece("liner"), "804-020 · 2", label + "外门把手凹座", "981.537." + pair(645) + (spyder ? ".05" : ".02"));
        add(doorEdge(side), "804-010 · 1", label + "车窗外侧密封条", "981.537.08" + (left ? 5 : 6) + (spyder || left ? ".03" : ".02"));
      }
      add(piece("corner"), "804-010 · 3", label + "车窗前三角外盖" + (black ? " · 089" : ""),
        "991.537." + pair(551) + (black ? ".04 041" : ".03 1E0"));
      const mirror = (id: string, pos: number, name: string, sku: string) =>
        add(id ? piece(id) : shell + "MIRROR_" + side, "809-050 · " + pos, label + "外后视镜" + name + (spyder ? " · 529" : ""), sku);
      const folding = power ? "电动折叠" : "手动折叠";
      if (!visible || visible.includes(piece("pivot")))
        mirror("pivot", 8, "镜座 · " + folding + " · " + mode + " · 左舵",
          spyder ? "981.731." + pair(229) + ".00" : "991.731." + pair(219) + (power ? black ? ".12" : ".10" : ".08"));
      mirror("cap", 4, spyder ? "上壳" : "外壳", "991.731." + pair(spyder ? 629 : 619) + ".00 G2L");
      if (spyder) mirror("rim", 6, "镜框", "991.731." + pair(631) + ".00 G2L");
      mirror("lower", 5, "下饰板 · " + folding + " · " + mode + (black ? " · 089" : ""), "991.731." +
        (spyder ? pair(729) + ".00 OK1" : pair(719) + (black ? power ? ".06 G2X" : ".07 G2X" : power ? ".02 1E0" : ".03 1E0")));
      mirror("mount", spyder ? 9 : 7, spyder ? "底座转接件" : "底座盖", "981.731." +
        (spyder ? pair(829) + ".00 OK1" : pair(819) + (black ? ".03 G2X" : ".02 1E0")));
      mirror("baseSeal", spyder ? 13 : 10, "底座下密封件", "981.731." + pair(spyder ? 835 : 823) + (spyder ? ".00" : ".02"));
      const lens = left ? (spyder ? 0 : dim ? 4 : 6) + Number(aspheric) + Number(spyder && dim) * 2
        : spyder ? dim ? 4 : 1 : dim ? 7 : 10;
      mirror("", spyder ? 7 : 6, (left ? aspheric ? "非球面镜片 · 265" : "平面镜片 · 263" : "凸面镜片 · 284") +
        (dim ? " · 自动防眩" : "") + " · " + mode, "991.731." + (spyder ? "04" : "03") + (left ? "5." : "8.") + String(lens).padStart(2, "0"));
      add(trim, "804-010 · 9", label + "车顶框侧饰条", strip + (spyder ? "05" : "02"));
      parts.push(part(pane, "805-000 · 3", label + "车门窗玻璃 · " + (later ? "2015 款起" : "至 2014 款"),
        number + (later ? "02" : "00"), !later && label === "左" ? "98154251102" : null));
    }
    const shaded = fit.glass === "567";
    const suffix = spyder && !cameraGlass ? (fit.diversity ? 36 : 38) + Number(shaded)
      : (cameraGlass ? 20 : 0) + (shaded ? 2 : 0) + Number(fit.diversity);
    add(screen, "805-000 · " + (cameraGlass ? 2 : 1),
      "前挡风玻璃 · " + (shaded ? "567 遮阳带" : fit.glass ? "568 无遮阳带" : "默认 568 无遮阳带") + (fit.diversity ? " · 440 天线分集" : "") +
      (cameraGlass ? " · 摄像头型（2015 款起）" : ""), "981.541.911." + String(suffix).padStart(2, "0"));
    parts.push(part(wiper("L") + "SUB0", "904-000 · 4", "左雨刷摆臂 · 098 驾驶侧",
      spyder ? "991.628.121.02" : "991.628.121.01", "99162812103", "", 94.59));
    add(wiper("R") + "SUB0", "904-000 · 5", "右雨刷摆臂 · 098 乘客侧",
      spyder ? "991.628.122.03" : "991.628.122.02", spyder ? null : "99162812203");
    add(wiper("L") + "brush", "904-000 · 6", "前雨刷片套装 · 098 左舵", "991.628.901.00");
    add(wiperCap("L"), "904-000 · 7", "左雨刷摆臂轴帽", "991.628.305.00");
    add(wiperCap("R"), "904-000 · 7", "右雨刷摆臂轴帽", "991.628.305.00");
    parts.push(spyder
      ? part(stopLamp, "905-005 · 12", "高位制动灯", "991.631.181.03", "99163118104", "", 139)
      : part(stopLamp, "905-005 · 9", "高位制动灯", "981.631.181.03", "98163118104"));
    add(chassis("010"), spyder ? "905-005 · 10" : "905-005 · 11", spyder ? "高位制动灯壳体" : "高位制动灯上盖",
      spyder ? "981.512.374.00 G2X" : "981.512.715.00");
    add(wing, "803-007 · 1", spyder ? "后扰流板 · 789" : "后扰流板上部", spyder ? "981.504.309.01" : "981.504.241.07");
    const satellite = fit.radio === "686" || fit.radio === "690";
    add(rearLid, "803-005 · 1", (spyder ? "Spyder 双峰后盖" : "后舱盖") + " · " + (satellite ? fit.radio : "无 686 / 690"),
      "981.512.011." + (spyder ? satellite ? "12" : "11" : satellite ? "06" : "05") + " GRV");
    if (spyder) {
      for (const left of [true, false]) {
        if (visible?.includes(deckPanel(left, true))) add(deckPanel(left, true), "803-005 · " + (left ? 60 : 61),
          (left ? "左" : "右") + "侧支座盖 · 缎黑色", "981.567." + (left ? 687 : 688) + ".00 1E0");
        if (visible?.includes(deckPanel(left))) add(deckPanel(left), "803-005 · " + (left ? 63 : 64),
          (left ? "左" : "右") + "侧双峰后盖饰板 · 哑光黑", "981.512." + (left ? 171 : 172) + ".01 OK1");
      }
      if (visible?.includes(roofPiece(false, true))) {
        add(roofSeal, "803-005 · 24", "软顶篷面后缘密封件", "981.514.641.00");
        for (const { left } of intakes) {
          const label = left ? "左" : "右";
          add(roofPiece(false, left), "811-015 · 4", label + "软顶侧密封条 · 哑光黑", "981.504." + (left ? 195 : 196) + ".00 OK1");
          add(roofPiece(true, left), "811-015 · 8", label + "密封槽收口件", "981.504." + (left ? 193 : 194) + ".00");
        }
      }
    } else add(roofSeal, "811-015 · 8", "软顶开口车身密封条", "981.504.197.02", "98150419706");
    if (!spyder) add(underside, "803-007 · 2", "后扰流板下部", "981.504.205.03");
    for (const [side, label, lever, frame, intake] of [["L","左","971","549",intakes[0]],["R","右","972","550",intakes[1]]] as const) {
      const pillar = intake.left ? "475" : "476";
      add(pillarSeal(intake.left), "811-015 · 9", label + " B 柱密封件",
        spyder ? "981.567." + pillar + ".00" : "981.561." + pillar + ".03", spyder ? null : "981561" + pillar + "07");
      const rail = side === "L" ? "661" : "662";
      add(chassis(side === "L" ? "005" : "004"), "801-090 · 1", label + "下边梁饰板",
        "981.504." + rail + (spyder ? ".15" : ".06"), spyder ? null : "981504" + rail + "09");
      add(rocker(side), "803-007 · 5", label + "后扰流板外翻杆", "981.504." + lever + (spyder ? ".01" : ".00"));
      add(intake.trim, "801-090 · 15", label + "侧进气口饰板" + (fit.blackPack ? " · 089 黑色车身套装" : " · 涂底漆"),
        intake.number + (fit.blackPack ? ".03 041" : ".02"));
      const channel = channelRef(side);
      if (!visible || visible.includes(channel)) {
        const uncertain = intake.left && gts;
        add(channel, "801-090 · 18", label + "侧进气风道（含密封件）" +
          (uncertain ? " · 年款待核实" : spyder ? "" : intake.left ? " · 2014 年款" : " · 2014 年款起"),
          uncertain ? "" : "981.504." + (intake.left ? "657" : "658") + ".04");
      }
      add(intake.frame + "02", "801-090 · 16", label + "侧进气道框架",
        "981.504." + frame + (spyder ? ".04" : ".03"), spyder ? null : "981504" + frame + "04");
    }
    return parts;
  }
  parts.push(part("carrier", spyder ? 5 : sport ? 6 : 4, "后下饰板固定框", "981.505.853." + tail + " 1E0"));
  for (const [side, label, wing, trim] of [["L","左","479","617"],["R","右","480","618"]]) {
    parts.push(part("sideHeat" + side, spyder ? 13 : sport ? 14 : 19, label + "后包围侧隔热板",
      "981.505." + wing + ".00", null, spyder ? "包含在图位 12 的支架中" : ""));
    if (sport || spyder) parts.push(part("trimHeat" + side, spyder ? 8 : 10,
      label + "后下饰板隔热板", "981.505." + trim + ".00"));
  }
  if (!sport && !spyder) parts.push(part("centreHeat", 18, "后包围中央隔热板", "991.505.471.00"));
  for (const [side, label, strip, support] of [["L","左","845","631"],["R","右","846","632"]]) {
    parts.push(part("strip" + side, spyder ? 10 : sport ? 12 : 13, label + "后包围固定条",
      "981.505." + strip + (spyder ? ".04" : sport ? ".03" : ".02"), spyder ? null : "981505" + strip + "04"),
      part("bracket" + side, spyder ? 12 : sport ? 13 : 14, label + "后包围侧支架",
        "981.505." + support + (sport || spyder ? ".01" : ".00"), "981505" + support + "02"));
  }
  const film = spyder ? 9 : sport ? 11 : 21;
  parts.push(part("filmL", film, "后扰流板左保护膜", "981.505.691.00"),
    part("filmR", film, "后扰流板右保护膜", "981.505.692.00"));
  if (camera && !sport) parts.push(
    part("cameraHolder", spyder ? 26 : 27, "倒车摄像头支架", "991.505.899.00 1E0"),
    part("cameraClamp", spyder ? 27 : 28, "倒车摄像头卡箍", "991.505.901.00"));
  if (fit.northAmerica) parts.push(part("usBase", spyder ? 7 : sport ? 27 : 20, "北美后牌照底座（底漆）", "981.505.675.05",
    null, sport || spyder ? "" : "同图位黑色款：981.505.675.02 1E0"));
  if (sport) for (const [side,label,number] of [["L","左","825"],["R","右","826"]])
    parts.push(part("pad" + side, 28, label + "后饰板支座", "981.505." + number + ".01", null, "", 49));
  const key = visiblePlate(fit, null);
  const kit = key && frontRows(fit, key).find(row => matchesFit(row, fit));
  if (kit) parts.push(part("plate", spyder ? 25 : sport ? 29 : 24, "后" + kit.name,
    kit.oem + " " + kit.finish, null, "参见 " + (sport ? "802-001" : "802-000") + " · " + kit.pos + "，前后共用套件价", kit.eur));
  return parts;
}

const bars = [
  ["outerL", "左外导流片", "613", 4], ["innerL", "左内导流片", "615", 5],
  ["innerR", "右内导流片", "616", 7], ["outerR", "右外导流片", "614", 8],
] as const;

const skirtRims = [
  [
    [158, 115, 124, 706, 708, 710, 711, 731, 732, 733, 752, 686, 688, 41, 509, 506, 507, 501, 500, 499, 519, 517, 531, 527, 104, 105, 113],
    [70, 69, 154, 141, 151, 269, 271, 274, 277, 280, 359, 356, 353, 350, 352, 29, 676, 678, 681, 740, 738, 746, 749, 724, 726, 716, 131, 130, 139, 155, 71],
  ], [
    [232, 191, 200, 550, 542, 114, 534, 531, 530, 503, 504, 506, 519, 27, 664, 666, 668, 717, 718, 721, 722, 737, 738, 700, 179, 181, 182],
    [238, 236, 246, 164, 174, 695, 694, 732, 731, 730, 729, 728, 739, 674, 675, 18, 379, 377, 382, 385, 386, 441, 440, 442, 443, 360, 152, 153, 161, 245, 239],
  ],
];

function topology(idx: THREE.BufferAttribute) {
  let hash = 0;
  for (let i = 0; i < idx.count; i++) hash = Math.imul(hash ^ idx.getX(i), 16777619);
  return hash >>> 0;
}

function cutSkirt(geo: THREE.BufferGeometry, left: boolean, sport: boolean) {
  const idx = geo.index, pos = geo.attributes.position;
  if (!idx || !pos) return;
  if (topology(idx) !== (left ? 1561937950 : 2302339632)) return;
  const skirt: number[] = [], inner: number[] = [], outer: number[] = [];
  const inside = (a: number, b: number, c: number, z: number) =>
    Math.abs(Math.abs(pos.getZ(a)) - z) < 0.017 && Math.abs(Math.abs(pos.getZ(b)) - z) < 0.017 &&
    Math.abs(Math.abs(pos.getZ(c)) - z) < 0.017;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2), f = i / 3;
    if (sport) {
      const core = left ? f >= 770 && f < 913 || f >= 493 && f < 499 :
        f >= 799 && f < 910 || f >= 332 && f < 370;
      const edge = left ? f >= 196 && f < 312 || f >= 734 && f < 763 || f >= 499 && f < 505 || f === 6 || f === 15 :
        f >= 13 && f < 129 || f >= 763 && f < 792 || f >= 370 && f < 376 || f === 4 || f === 9;
      (core ? inner : edge ? outer : skirt).push(a, b, c);
    } else {
      (inside(a, b, c, 0.330) ? inner : inside(a, b, c, 0.534) ? outer : skirt).push(a, b, c);
    }
  }
  if (!sport) {
    if (inner.length !== 247 * 3 || outer.length !== 261 * 3) return;
    for (const rim of skirtRims[left ? 0 : 1]) {
      skirt.push(rim[0], rim[1], rim[rim.length - 1]);
      for (let i = 1, j = rim.length - 1; i + 1 < j; i++, j--) {
        const a = rim[i], b = rim[j];
        if (j - i === 7) {
          skirt.push(a, rim[i+1], rim[i+2], rim[j-2], rim[j-1], b);
          i++; j--;
        }
        skirt.push(a, rim[i+1], b, b, rim[i+1], rim[j-1]);
      }
    }
  }
  return { skirt, inner, outer };
}

function surface(source: THREE.BufferGeometry, faces: number[]) {
  const g = new THREE.BufferGeometry(), ids = Array.from(new Set(faces));
  const index = new Uint16Array(source.attributes.position.count);
  ids.forEach((id, i) => { index[id] = i; });
  for (const key of ["position", "normal", "uv"]) {
    const attr = source.getAttribute(key);
    if (!attr) continue;
    const dst = new THREE.BufferAttribute(new Float32Array(ids.length * attr.itemSize), attr.itemSize);
    ids.forEach((id, i) => {
      for (let j = 0; j < attr.itemSize; j++) dst.setComponent(i, j, attr.getComponent(id, j));
    });
    g.setAttribute(key, dst);
  }
  return g.setIndex(faces.map(id => index[id]));
}

function prepareSpoiler(scene: THREE.Group, spyder: boolean) {
  const panel = scene.getObjectByName(detail + "rear_plate_trim");
  if (!(panel instanceof THREE.Mesh) || !panel.parent) return;
  const source = panel.geometry, index = source.index;
  if (!index || index.count !== 5586 || topology(index) !== 1437310130) return;
  const bottom: number[] = [], left: number[] = [], right: number[] = [];
  const p = new THREE.Vector3();
  panel.updateWorldMatrix(true, false);
  for (let i = 0; i < index.count; i += 3) {
    const f = i / 3, a = index.getX(i);
    const skin = f >= 61 && f < 66 || f >= 456 && f < 461 || f >= 1106 && f < 1190 ||
      f >= 1210 && f < 1716 || f >= 1828;
    const dest = skin ? bottom : p.fromBufferAttribute(source.attributes.position, a).applyMatrix4(panel.matrixWorld).x > 0 ? left : right;
    dest.push(a, index.getX(i+1), index.getX(i+2));
  }
  if (left.length !== 1842 || right.length !== 1842) return;
  for (const side of ["L","R"]) {
    const arm = panel.clone(false);
    arm.geometry = surface(source, side === "L" ? left : right);
    arm.userData.garagePartName = arm.name = rocker(side);
    panel.parent.add(arm);
  }
  panel.geometry = surface(source, bottom);
  source.dispose();
  const lower = spyder ? wing : underside;
  panel.userData.garagePartName = lower;
  for (const id of ["009","015","016","017"]) {
    const mesh = scene.getObjectByName(paint + id + "__Car_Paint");
    if (mesh) mesh.userData.garagePartName = id === "017" ? wing : lower;
  }
}

function prepareStopLamp(scene: THREE.Group, spyder: boolean, keep: (ref: string) => boolean) {
  const lens = scene.getObjectByName(stopLamp), rim = scene.getObjectByName(paint + "011__Car_Paint");
  if (!(lens instanceof THREE.Mesh && rim instanceof THREE.Mesh) ||
      lens.geometry.index?.count !== 66 || rim.geometry.index?.count !== 96) return;
  const { position, uv } = lens.geometry.attributes;
  const v = new THREE.Vector3();
  lens.updateWorldMatrix(true, false);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(lens.matrixWorld);
    const x = (v.x + 0.001697) / 0.448;
    uv.setXY(i, x + 0.5, (v.y - 0.847 + 0.016 * x * x) / 0.018);
  }
  const pixels = new Uint8Array(512 * 32 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4 % 512 - 255.5) / 512, y = (i >> 11) / 31;
    const core = Math.abs(x) < 0.41 ? Math.max(0, 1 - 6 * (Math.abs(x * 22 % 1) - 0.5) ** 2 - 9 * (y - 0.59) ** 2) : 0;
    const tone = 65 + 48 * Math.sin(Math.PI * y) + 96 * core + 12 * Math.cos(62 * y);
    pixels[i] = tone;
    pixels[i+1] = spyder ? tone : tone * 0.09;
    pixels[i+2] = spyder ? tone : tone * 0.14;
    pixels[i+3] = 255;
  }
  const map = new THREE.DataTexture(pixels, 512, 32);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  lens.geometry.addEventListener("dispose", () => map.dispose());
  lens.userData.preserveGarageMaterial = true;
  lens.material = new THREE.MeshStandardMaterial({ map, roughness: 0.27 });
  if (!keep(rim.name)) {
    rim.userData.garagePartName = stopLamp;
    rim.userData.preserveGarageMaterial = true;
    rim.material = new THREE.MeshStandardMaterial({ color: 0x23191a });
  }
}

function attach(target: THREE.Mesh, pieces: THREE.Mesh[]) {
  target.updateWorldMatrix(true, false);
  const inv = target.matrixWorld.clone().invert();
  const geometries = [target.geometry, ...pieces.map(m => {
    m.updateWorldMatrix(true, false);
    m.removeFromParent();
    return m.geometry.applyMatrix4(inv.clone().multiply(m.matrixWorld));
  })];
  target.geometry = mergeGeometries(geometries);
  geometries.forEach(g => g.dispose());
}

// PET 801-090 #20 and WM 198119: one removable electric fan at each round outlet.
function bayFan(scene: THREE.Group, left: boolean) {
  const sign=left?1:-1;
  const pieces: THREE.BufferGeometry[]=[];
  function turn(profile: number[][], offsetY=0, offsetZ=0, steps=48, caps=false) {
    pieces.push(loft(profile.length-1,steps,(t,a)=>{
      const [x,r]=profile[Math.round(t*(profile.length-1))];
      return [x,offsetY+r*Math.cos(a),offsetZ+r*Math.sin(a)];
    },caps));
  }
  turn([[528.8,64],[528.8,68],[526,68],[525,65],[504,65],[501,66],[501,62],[527,62],[528.8,64]]);
  turn([[484,9],[487,10],[487,19],[491,22],[497,22],[499,25],[524,25],[526,23],[527,13]],0,0,48,true);
  for(let i=0;i<12;i++) {
    const angle=Math.PI*i/6;
    pieces.push(loft(9,12,(t,a)=>{
      const r=25.08+35.42*t, phi=angle+.16*t*t;
      const offset=(3+6*t)*Math.cos(a)+Math.sin(a);
      return [515+7*Math.cos(a),r*Math.cos(phi)-offset*Math.sin(phi),r*Math.sin(phi)+offset*Math.cos(phi)];
    }));
    if(i%2===0) pieces.push(loft(4,8,(t,a)=>{
      const r=22.08+39.78*t, phi=angle-.19*t+1.3*Math.sin(a)/r;
      return [493+11*t+2*Math.cos(a),r*Math.cos(phi),r*Math.sin(phi)];
    }));
    if(i%3===0) turn([[513,3.6],[513,9],[518,9],[518,3.6],[513,3.6]],
      74*Math.cos(angle+Math.PI/4),74*Math.sin(angle+Math.PI/4),24);
  }
  const geometry=mergeGeometries(pieces).scale(sign,1,1).translate(0,448,-681)
    .scale(.001,.001,.001).applyMatrix4(scene.matrixWorld.clone().invert());
  pieces.forEach(g=>g.dispose());
  const fan=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x191c20,roughness:.55,side:THREE.DoubleSide}));
  fan.name=frontPrefix+"bayFan"+(left?"L":"R");
  fan.userData={front981:fan.name,preserveGarageMaterial:true};
  scene.add(fan);
}

const channelRef = (side: string) => "Exterior__other__981__channel" + side;

// PET 801-090 #16/#18. Join the installed trim opening to the original inner
// throat. The two loops have different vertex counts and different seam origins.
function splitInlet(scene: THREE.Group, inlet: THREE.Mesh, fin: THREE.Mesh, left: boolean, mouth: THREE.Vector3[]) {
  const sign = left ? 1 : -1;
  const source = inlet.geometry;
  const rim = left ? [254,258,287,284,281,277,273,272,269,79,82,121,117,116,114,113,104,100,103,102,99]
    : [254,258,287,284,281,278,276,272,269,80,82,84,86,88,90,92,94,97,100,102,109];
  const stops = [6,12,16,20,23,26,29,33,37,40,45,48,52,56,60,64,68,73,78,82,86,94];
  const lerp = THREE.MathUtils.lerp;
  type Point = [number,number,number];
  function perimeter(i: number, width: number) {
    const n=16+width, j=i%n;
    const u=Math.max(0,j-16)/width, v=Math.min(j/16,1);
    return i<n ? [u,v] : [1-u,1-v];
  }
  function seat(i: number, x: number, extra=0): Point {
    const [u,v]=perimeter(i,28);
    const z=615+231*u, y=365+168*v;
    const corner=Math.max(0,1-Math.min(z-615,846-z)/16-Math.min(y-365,533-y)/17);
    return [sign*x,y+(2*v-1)*(extra-5*corner),-z-(2*u-1)*(extra-5*corner)];
  }
  const vertices=rim.map(id=>new THREE.Vector3().fromBufferAttribute(source.attributes.position,id)
    .applyMatrix4(inlet.matrixWorld).multiplyScalar(1000));
  const points=[...mouth,...vertices], lip: number[]=[];
  const steps=[1,3,6,8,9,10,11,13,14,15,16,17,18,19,20,21,23,25,28,30,31,32];
  for(let i=0,j=0; i<mouth.length || j<rim.length;) {
    const a=i%mouth.length, b=mouth.length+j%rim.length;
    if(steps[j]===i) {
      j++;
      lip.push(a,mouth.length+j%rim.length,b);
    } else {
      i++;
      lip.push(a,i%mouth.length,b);
    }
  }
  if(!left) lip.reverse();
  const surround=new THREE.BufferGeometry().setFromPoints(points).setIndex(lip);
  surround.computeVertexNormals();
  for(let i=0;i<88;i++) vertices.push(new THREE.Vector3(...seat(i,704)));
  const faces: number[]=[];
  for (let i=0;i<rim.length;i++) {
    const next=(i+1)%rim.length;
    for (let j=stops[i];j<stops[i+1];j++) {
      const k=rim.length+j%88, l=rim.length+(j+1)%88;
      const turn=Math.floor((stops[i]+stops[i+1])/2);
      if(j===turn) faces.push(i,next,k);
      const anchor=j<turn?i:next;
      faces.push(anchor,l,k);
    }
  }
  const throat=new THREE.BufferGeometry().setFromPoints(vertices).setIndex(faces);
  throat.computeVertexNormals();
  const flange=(rings: number[][])=>loft(rings.length-1,88,(u,_,i)=>{
    const [x,e]=rings[Math.round(u*(rings.length-1))];
    return seat(i,x,e);
  },false);

  // Keep the installed single vane height. Seat both ends on the new wall
  // instead of extending to a fixed pair of vehicle-space coordinates.
  fin.updateWorldMatrix(true,false);
  const bounds=new THREE.Box3().setFromObject(fin,true);
  const ray=new THREE.Ray(), hit=new THREE.Vector3();
  function end(back: boolean, angle: number) {
    const outer=mouth[back?17:1], inner=vertices[back?11:1];
    const x=lerp(inner.x,outer.x,.5+.44*Math.cos(angle));
    const y=lerp(bounds.min.y*1000,bounds.max.y*1000,back ? .57 : .43)+8*Math.sin(angle);
    ray.origin.set(x,y,back?-980:-340);
    ray.direction.set(0,0,back?1:-1);
    for(let i=0;i<lip.length;i+=3) {
      if(ray.intersectTriangle(points[lip[i]],points[lip[i+1]],points[lip[i+2]],false,hit)) {
        // Keep a 0.02 mm clearance across the Float32 world/local round trip.
        hit.z+=back ? .02 : -.02;
        return hit.toArray();
      }
    }
    return [x,y,lerp(inner.z,outer.z,.5+.44*Math.cos(angle))] as [number,number,number];
  }
  const vane=loft(1,48,(t,a)=>end(t===1,a),false);
  const collar=flange([[704,0],[698,0],[697,6],[693,6],[692,1]]);
  const inverse=inlet.matrixWorld.clone().invert();
  for(const g of [surround,throat,collar,vane]) {
    g.scale(.001,.001,.001).applyMatrix4(inverse);
    const uv=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2);
    for(let i=0;i<uv.count;i++) uv.setXY(i,source.attributes.uv.getX(0),source.attributes.uv.getY(0));
    g.setAttribute("uv",uv);
  }
  inlet.geometry=mergeGeometries([surround,throat,collar,vane]);
  for(const g of [source,surround,throat,collar,vane]) g.dispose();

  const gasket=flange([[691.9,1],[691,5],[687,5],[685,1],[681,1],[679,3],[675,3],[673,0],[643,0]]);
  function branch(round: boolean) {
    const width=round?16:12;
    const rings=round?[[643,0,0],[622,.26,0],[592,.76,0],[566,1,0],[537,1,0],[535,1,4],[530,1,4],[529,1,0]]
      : [[643,0,0],[617,.21,0],[569,.64,0],[540,.91,0],[536,.94,4],[532,.98,4],[529,1,0]];
    const n=2*(16+width);
    const wall=loft(rings.length-1,n,(t,a,i)=>{
      const [x,k,r]=rings[Math.round(t*(rings.length-1))];
      const [u,v]=perimeter(i,width);
      const j=round ? (i<32?i:i+24) : i+16;
      const [,h,z]=seat(j,643);
      const divider=round ? u===1 : u===0;
      const y=divider?365+168*v:h, d=divider?747:-z;
      if(round) {
        const angle=Math.PI*1.25-a;
        return [sign*x,lerp(y,448+(64+r)*Math.sin(angle),k),-lerp(d,681+(64+r)*Math.cos(angle),k)];
      }
      const depth=(u-.5)*(75+2*r);
      return [sign*(x+k*depth*.38),lerp(y,450+(v-.5)*(118+2*r),k),-lerp(d,822+depth*.93,k)];
    },false);
    // Recessed shadow at the far exit: the exterior viewer has no engine
    // bay behind the ducts. Keep the separate electronic fan mesh untouched.
    const edge=wall.attributes.position, centre=new THREE.Vector3();
    const ring=Array.from({length:n},(_,i)=>new THREE.Vector3().fromBufferAttribute(edge,edge.count-n+i));
    ring.forEach(p=>centre.add(p));
    const shadow=new THREE.BufferGeometry().setFromPoints([...ring,centre.divideScalar(n)]);
    shadow.setIndex(ring.flatMap((_,i)=>[n,i,(i+1)%n]));
    shadow.computeVertexNormals();
    return [wall,shadow];
  }
  const parts=[gasket,...branch(true),...branch(false)];
  const geo=mergeGeometries(parts).scale(.001,.001,.001).applyMatrix4(scene.matrixWorld.clone().invert());
  parts.forEach(g=>g.dispose());
  const channel=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x111316,roughness:1,metalness:.85,envMapIntensity:.03,side:THREE.DoubleSide}));
  channel.name=channelRef(left?"L":"R");
  channel.userData={garagePartName:channel.name,wholeOnly:true,preserveGarageMaterial:true,concealedCover:true};
  scene.add(channel);
}

function fitSideInlets(scene: THREE.Group, keep: (ref: string) => boolean) {
  // Original SUB1 topology, guarded by the hashes below. The right trim is
  // indexed differently; never mirror it or rescale the body to fit a frame.
  const bars = (left: boolean, i: number) => left ? i >= 285 :
    (i >= 68 && i <= 77) || (i >= 80 && i <= 89) || i === 91 || (i >= 93 && i <= 95) ||
    (i >= 241 && i <= 248) || i === 255 || (i >= 257 && i <= 266) || i === 272 ||
    (i >= 285 && i <= 301) || (i >= 318 && i <= 321);
  const get = (ref: string) => scene.getObjectByName(ref);
  for (const { left, frame, trim, opening, roots } of intakes) {
    if (!get(frontPrefix+"bayFan"+(left?"L":"R"))) bayFan(scene,left);
    const sill = get(chassis(left ? "005" : "004")), outer = get(chassis(left ? "012" : "011"));
    const lip = get(sidePanel + (left ? "007" : "006")), base = get(trim);
    const inlet = get(frame + "02"), vane = get(frame + (left ? "01" : "03"));
    const blade = get(sidePanel + (left ? "003" : "002"));
    if (!(sill instanceof THREE.Mesh && outer instanceof THREE.Mesh && lip instanceof THREE.Mesh &&
        inlet instanceof THREE.Mesh && vane instanceof THREE.Mesh && blade instanceof THREE.Mesh) ||
        !base || blade.parent !== base || base.children.length !== 3 || [outer, lip, vane].some(m => keep(m.name)) ||
        !blade.geometry.index || !inlet.geometry.index ||
        topology(blade.geometry.index) !== (left ? 163696060 : 802895321) ||
        topology(inlet.geometry.index) !== (left ? 142229703 : 2415992719)) continue;
    inlet.rotation.setFromQuaternion(inlet.quaternion.clone().normalize());
    if (!vane.geometry.index || topology(vane.geometry.index) !== (left ? 2517262014 : 1966222463) ||
        get(channelRef(left ? "L" : "R"))) continue;
    inlet.updateWorldMatrix(true,false);
    blade.updateWorldMatrix(true, false);
    const source = blade.geometry, index = source.index!;
    const mouth = opening.map(i => new THREE.Vector3().fromBufferAttribute(source.attributes.position, i)
      .applyMatrix4(blade.matrixWorld).multiplyScalar(1000));
    const faces = roots.flat();
    if (left) faces.reverse();
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      if (!bars(left,a) && !bars(left,b) && !bars(left,c)) faces.push(a,b,c);
    }
    const band = surface(source, faces);
    attach(sill, [outer, lip]);
    for (const m of [...base.children]) if (m instanceof THREE.Mesh) {
      m.geometry.dispose();
      if (m !== blade) m.removeFromParent();
    }
    blade.geometry = band;
    blade.userData.intakeBlade = true;
    splitInlet(scene,inlet,vane,left,mouth);
    vane.removeFromParent();
    vane.geometry.dispose();
  }
}

function partition(mesh: THREE.Mesh, name: (face: number) => string) {
  const source = mesh.geometry, index = source.index!;
  const faces = new Map<string, number[]>(), parts = new Map<string, THREE.Mesh>();
  for (let i = 0; i < index.count; i += 3) {
    const ref = name(i / 3);
    let list = faces.get(ref);
    if (!list) faces.set(ref, list = []);
    list.push(index.getX(i), index.getX(i+1), index.getX(i+2));
  }
  for (const [ref, list] of faces) {
    const child = ref === mesh.name ? mesh : mesh.clone(false);
    if (child !== mesh) {
      child.userData.garagePartName = child.name = ref;
      mesh.parent!.add(child);
    }
    child.geometry = surface(source, list);
    parts.set(ref, child);
  }
  source.dispose();
  return parts;
}

function faceBands(bounds: number[]) {
  const mask = new Uint8Array(bounds[bounds.length - 1] + 1);
  for (let i = 0; i < bounds.length; i += 2) mask.fill(1, bounds[i], bounds[i+1] + 1);
  return mask;
}

const recess = faceBands([80,81,204,205,287,288,316,319,359,360,363,364,371,372,381,381,388,395,398,403,406,411,414,414,429,455,458,476,479,493,523,526,931,958]);
const mirrorRims = [faceBands([1646,1655,1663,1664,1670,1681,1690,1694,1703,1705,1769,1770,1779,1780,1867,1880,1893,1896,1901,1901,1906,1907,1962,1963,1967,1968,1980,1983,1990,1991,2059,2060,2104,2104,2171,2274,2276,2298,2354,2362,2365,2365,2368,2369,2450,2453,2531,2534,2609,2636,2639,2676,2679,2790,2817,2820,2879,2882,2949,3010]), faceBands([1648,1657,1665,1666,1672,1683,1692,1697,1708,1711,1777,1778,1787,1788,1875,1888,1901,1904,1909,1910,1915,1916,1971,1972,1976,1977,1991,1994,2001,2002,2090,2091,2137,2138,2206,2309,2311,2350,2406,2423,2426,2427,2430,2431,2512,2515,2593,2596])];
const lowerTrim = faceBands([278,688,1141,1144,1167,1168,1181,1182,1191,1210,1215,1236,1239,1251,1254,1261]);

function fitMirrorSeal(body: THREE.Mesh, mount: THREE.Mesh, side: string) {
  const left = side === "L", foot = mount.geometry.index, skin = body.geometry.index;
  if (!foot || !skin || topology(foot) !== (left ? 3424372034 : 2677136699)) return;
  mount.updateWorldMatrix(true, false);
  body.updateWorldMatrix(true, false);
  const ring = Array.from({ length: 24 }, (_, i) => new THREE.Vector3()
    .fromBufferAttribute(mount.geometry.attributes.position, foot.getX(((left ? 505 : 373) + i) * 3))
    .applyMatrix4(mount.matrixWorld));
  if (!left) ring.reverse();
  const bounds = new THREE.Box3().setFromPoints(ring).expandByScalar(0.003);
  const pos = body.geometry.attributes.position;
  const points = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld));
  const nearby: THREE.Triangle[] = [];
  for (let i = 0; i < skin.count; i += 3) {
    const t = new THREE.Triangle(points[skin.getX(i)], points[skin.getX(i+1)], points[skin.getX(i+2)]);
    if (bounds.intersectsTriangle(t)) nearby.push(t);
  }
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), inv = mount.matrixWorld.clone().invert();
  ray.direction.set(left ? -0.751577 : 0.751577, -0.659417, -0.017359).normalize();
  const xyz: THREE.Vector3[] = [], faces: number[] = [];
  for (let i = 0; i < ring.length; i++) for (let j = 0; j < 4; j++) {
    ray.origin.lerpVectors(ring[i], ring[(i+1) % ring.length], j / 4);
    let gap = Infinity;
    for (const t of nearby) {
      if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) gap = Math.min(gap, hit.distanceTo(ray.origin));
    }
    if (!(gap > 0.001 && gap < 0.003)) return;
    const a = xyz.length, b = (a + 2) % (ring.length * 8);
    xyz.push(ray.origin.clone().applyMatrix4(inv), ray.at(gap - 0.00008, new THREE.Vector3()).applyMatrix4(inv));
    faces.push(a, b, a+1, b, b+1, a+1);
  }
  const seal = mount.clone(false);
  seal.name = seal.userData.garagePartName = doorPiece(side, "baseSeal");
  seal.userData.preserveGarageMaterial = true;
  seal.material = new THREE.MeshStandardMaterial({ color: 0x161617, roughness: 0.78, side: THREE.DoubleSide });
  seal.geometry = new THREE.BufferGeometry().setFromPoints(xyz).setIndex(faces);
  seal.geometry.computeVertexNormals();
  mount.parent!.add(seal);
}

function boxsterHandle(body: THREE.Mesh, cup: THREE.Mesh, grip: THREE.Mesh, side: string, spyder: boolean) {
  const left = side === "L", sign = left ? 1 : -1;
  const x = (mm: number) => left ? mm : -mm-3.394;
  const outline = left ? [10,34,33,20,23,49,48,5,4,71,26,24,18,17,36,40,43,51,59,13,12,39,38,52,47,45,0,3,11] :
    [10,32,33,20,21,48,49,7,4,71,26,25,18,19,35,40,41,50,59,15,12,37,38,52,47,45,0,1,9];
  body.updateWorldMatrix(true,false);
  const inverse=body.matrixWorld.clone().invert();
  const toBody=(g: THREE.BufferGeometry)=>g.scale(.001,.001,.001).applyMatrix4(inverse);
  const pos=body.geometry.attributes.position;
  function shape(p: THREE.Vector3) {
    const weight=THREE.MathUtils.smoothstep(sign*p.x,810,850)*
      (1-THREE.MathUtils.smoothstep(Math.abs(p.y-618),34,95))*
      (1-THREE.MathUtils.smoothstep(Math.abs(p.z+396),135,176));
    p.y+=.35*weight*(p.y-618);
    p.z-=.13*weight*(p.z+396);
    return p;
  }
  const world=(m: THREE.Mesh,i: number)=>shape(new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position,i)
    .applyMatrix4(body.matrixWorld).multiplyScalar(1000));
  for(let i=0;i<pos.count;i++){
    const v=world(body,i).multiplyScalar(.001).applyMatrix4(inverse);
    pos.setXYZ(i,v.x,v.y,v.z);
  }
  const rim=outline.map(i=>world(cup,i));
  const rings=[[1,0],[.984,-1],[.974,-3],[.959,-3],[.949,0],[.91,1],[.87,1],[.825,-.5],[.78,-6],[.71,-20],[.61,-28],[.47,-31],[.24,-32]];
  const bowl=loft(rings.length-1,rim.length,(u,_,i)=>{
    const p=rim[i], [s,h]=rings[Math.round(u*(rings.length-1))];
    return [THREE.MathUtils.lerp(x(863),p.x,s)+sign*h,618+(p.y-618)*s,-396+(p.z+396)*s];
  },false);
  const center=new THREE.Vector3(x(831),618,-396);
  const back=new THREE.BufferGeometry().setFromPoints([center,...rim.map((_,i)=>new THREE.Vector3()
    .fromBufferAttribute(bowl.attributes.position,(rings.length-1)*rim.length+i))])
    .setIndex(rim.flatMap((_,i)=>[0,i+1,(i+1)%rim.length+1]));
  back.computeVertexNormals();
  const path=new THREE.Shape();
  path.moveTo(-95,8);
  path.quadraticCurveTo(-95,15,-88,15);
  path.bezierCurveTo(-58,15,36,10,56,13);
  path.bezierCurveTo(65,14,70,16,76,16);
  path.bezierCurveTo(94,11,104,-8,94,-12);
  path.bezierCurveTo(84,-16,-60,-15,-84,-14);
  path.quadraticCurveTo(-95,-14,-95,8);
  const profile=path.getPoints(12);profile.pop();
  function plate(layers: number[][]) {
    const g=loft(layers.length-1,profile.length,(t,_,i)=>{
      const [d,w,h]=layers[Math.round(t*(layers.length-1))];
      const z=profile[i].x*w, y=profile[i].y*h;
      return [x(888-8*(z/100)**2-1.2*(y/16)**2+d),616+y-.026*z,z-396];
    },false);
    const last=(layers.length-1)*profile.length;
    const p=g.attributes.position;
    const vertices=new Float32Array(p.array.length+3);
    vertices.set(p.array);
    vertices.set([x(888+layers[layers.length-1][0]),616,-396],p.array.length);
    g.setAttribute("position",new THREE.BufferAttribute(vertices,3));
    const cap=profile.flatMap((_,i)=>[last+i,last+(i+1)%profile.length,p.count]);
    g.setIndex([...g.index!.array,...cap]);
    g.computeVertexNormals();
    return g;
  }
  const cover=plate([[-4,1,1],[-1.5,.997,.98],[0,.977,.87],[.65,.93,.67],[1,.78,.29],[1.2,.48,.16],[1.24,.2,.07],[1.25,.04,.014]]);
  const shell=plate([[-4,1,1],[-9,.99,.94],[-13,.95,.78],[-15,.89,.48],[-16,.73,.25],[-16.3,.48,.16],[-16.45,.2,.07],[-16.5,.04,.014]]);
  function surface(g: THREE.BufferGeometry,y: number,z: number) {
    const ray=new THREE.Ray(new THREE.Vector3(x(905),y,z),new THREE.Vector3(-sign,0,0));
    const p=g.attributes.position, index=g.index!, hit=new THREE.Vector3();
    const at=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,index.getX(i));
    for(let i=0;i<index.count;i+=3){
      if(ray.intersectTriangle(at(i),at(i+1),at(i+2),false,hit))return hit.x;
    }
    return x(863);
  }
  const stems=[-64,62].map(z=>loft(1,24,(u,a)=>{
    const y=616+Math.sin(a)*6, depth=z-396+Math.cos(a)*7;
    return [surface(u?bowl:shell,y,depth)+(u?sign:-sign)*.08,y,depth];
  },false));
  cup.geometry.dispose();
  cup.geometry=toBody(mergeGeometries([bowl,back]));
  const lip=cup.geometry.attributes.position;
  for(let i=0;i<rim.length;i++){
    const v=new THREE.Vector3().fromBufferAttribute(lip,i);
    const point=new THREE.Vector3();
    for(let j=0;j<pos.count;j++){
      if(point.fromBufferAttribute(pos,j).distanceToSquared(v)<1e-12) {
        lip.setXYZ(i,point.x,point.y,point.z);
        break;
      }
    }
  }
  bowl.dispose();back.dispose();

  grip.geometry.dispose();
  grip.geometry=toBody(mergeGeometries(spyder?[shell,...stems,cover]:[shell,...stems]));
  if(!spyder){
    const strip=grip.clone(false);
    strip.name=strip.userData.garagePartName=doorPiece(side,"kessyStrip");
    strip.userData.coveredHandle=grip.name;
    strip.geometry=toBody(cover);
    grip.parent!.add(strip);
  }else cover.dispose();
  for(const g of [shell,...stems])g.dispose();
}

function mirrorBase(body: THREE.Mesh, side: string, spyder: boolean) {
  const left=side==="L";
  body.updateWorldMatrix(true,false);
  const inverse=body.matrixWorld.clone().invert();
  function geometry(power: boolean) {
    const profile=power ? [[746,9],[755,10],[758,16],[764,16],[766,19],[790,19],[793,16],[800,14],[805,14]] :
      [[746,8],[755,8],[757,12],[762,12],[764,9],[790,9],[792,13],[797,13],[800,9],[805,9]];
    const pivot=loft(profile.length-1,40,(t,a)=>{
      const [y,r]=profile[Math.round(t*(profile.length-1))];
      return [865+r*Math.cos(a),y,366+r*Math.sin(a)];
    });
    const bridge=new RoundedBoxGeometry(88,16,34,2,4).translate(891,813,361);
    bridge.deleteAttribute("uv");
    bridge.setIndex(Array.from({length:bridge.attributes.position.count},(_,i)=>i));
    const parts=[pivot,bridge];
    if(power) parts.push(loft(1,32,(t,a)=>[890+12*Math.cos(a),776+29*t,340+12*Math.sin(a)]));
    const g=mergeGeometries(parts).scale(left?1:-1,1,1).translate(left?0:-3.394,0,0)
      .scale(.001,.001,.001).applyMatrix4(inverse);
    parts.forEach(p=>p.dispose());
    return g;
  }
  const base=new THREE.Mesh(geometry(false),new THREE.MeshStandardMaterial({color:0x474b50,roughness:.57,side:THREE.DoubleSide}));
  base.position.copy(body.position);base.quaternion.copy(body.quaternion);base.scale.copy(body.scale);
  base.name=doorPiece(side,"pivot");
  let motor=false;
  base.userData={garagePartName:base.name,concealedCover:true,wholeOnly:true,preserveGarageMaterial:true,
    foldDrive:(mode:string|null)=>{
      const power=!spyder && Number(mode)>=258;
      if(power===motor)return;
      base.geometry.dispose();
      base.geometry=geometry(power);
      motor=power;
    }};
  body.parent!.add(base);
}

function splitDoor(body: THREE.Mesh, edge: THREE.Mesh, side: string, spyder: boolean, keep: (ref: string) => boolean) {
  const left = side === "L";
  const { handle: grip, liner, cap, rim: frame, foot, mount: base, corner: triangle, lower } = Object.fromEntries(
    ["handle","liner","cap","rim","foot","mount","corner","lower"].map(id => [id, doorPiece(side, id)]));
  const rim = mirrorRims[Number(!left)];
  const panels = partition(body, i => i < 1041 ? recess[i] ? liner : body.name :
    i < 1477 ? grip : left && i >= 2553 && i <= 2576 ? foot :
    spyder && rim[i] ? frame : cap);
  const trim = partition(edge, i => i < 184 ? edge.name : i < 278 ? triangle :
    lowerTrim[!left && i >= 713 ? i - 24 : i] ? lower : base);
  const mount = trim.get(base)!;
  if (left) attach(mount, [panels.get(foot)!]);
  if (!keep(base)) fitMirrorSeal(body, mount, side);
  const corner = trim.get(triangle)!, handle = panels.get(grip)!;
  for (const m of [corner, mount, trim.get(lower)!]) m.userData.doorTrim = true;
  corner.updateWorldMatrix(true, false);
  const p = corner.geometry.attributes.position, inv = corner.matrixWorld.clone().invert(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(corner.matrixWorld);
    const t = THREE.MathUtils.clamp((0.81 - v.y) / 0.022, 0, 1);
    v.y += 0.0016 * t;
    v.z -= 0.003 * t;
    v.applyMatrix4(inv);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const index = handle.geometry.index;
  if (!keep(grip) && !keep(liner) && index && topology(index) === (left ? 3914070936 : 1358807107))
    boxsterHandle(body, panels.get(liner)!, handle, side, spyder);
  if (!keep(base) && !keep(doorPiece(side,"pivot"))) mirrorBase(body, side, spyder);
}

function fitDoors(scene: THREE.Group, spyder: boolean, keep: (ref: string) => boolean) {
  const mesh = (ref: string, hash: number) => {
    const m = scene.getObjectByName(ref);
    return m instanceof THREE.Mesh && m.geometry.index && topology(m.geometry.index) === hash && !keep(ref) ? m : null;
  };
  for (const { side, pane, trim } of doorWindows) {
    const left = side === "L";
    const body = mesh(doorSkin(side), left ? 4290001682 : 1557685103);
    const edge = mesh(doorEdge(side), left ? 1072235493 : 1605235634);
    if (body && edge) {
      splitDoor(body, edge, side, spyder, keep);
      if (!left) {
        const scraps = [2106681384,2737275125,3495726352,604141379].map((hash, i) =>
          mesh("Exterior__other__SM_Base_0000003_MAT_718_Car_Paint_Base_00076_0__part_0" + [15,19,21,23][i] + "__Car_Paint", hash));
        if (scraps.every(Boolean)) scraps.forEach(m => m!.removeFromParent());
      }
    }
    const glass = mesh(pane, left ? 2435907220 : 2261132909);
    const inside = mesh(innerPane(side), left ? 1588479031 : 3983857329);
    if (glass && inside) attach(glass, [inside]);
    const strip = mesh(trim, left ? 1513741901 : 2050629978);
    const jamb = mesh(aperturePaint(side), left ? 3310286961 : 1679694215);
    const depth = new Float32Array(jamb?.geometry.attributes.position.count ?? 0);
    const lip = left ? [50,52,53,65,66,72,74,77,78,79,80,83,84,86,87] : [35,36,37,38,40,42,44,46,49,50,51,55,58,60,62];
    for (const m of [strip, jamb]) {
      if (!m) continue;
      m.updateWorldMatrix(true, false);
      const pos = m.geometry.attributes.position, inv = m.matrixWorld.clone().invert(), v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (m === strip) {
          if (!lip.includes(i)) continue;
          v.y += 0.0021;
          v.z += 0.0021;
        } else {
          depth[i] = v.z;
          if (left ? (i >= 59 && i <= 65) || (i >= 103 && i <= 105) : (i >= 60 && i <= 66) || (i >= 102 && i <= 104))
            v.x += left ? 0.007 : -0.007;
          else if (i === (left ? 315 : 623)) v.z -= 0.001;
          else if (v.y > 0.75 && v.z < -0.45 && Math.abs(v.x) < 0.735)
            v.x = THREE.MathUtils.lerp(v.x, left ? 0.735 : -0.735, left ? 0.5 : 0.63);
          else if (body && edge && v.y > 0.5 && v.y < 0.63 && v.z < -0.49) v.x += left ? -0.0041 : 0.0005;
          else if (body && edge && left && v.y < 0.25) v.x -= 0.00315;
          else continue;
        }
        v.applyMatrix4(inv);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      if (m === jamb && !left) {
        for (const [to, from] of [[553,106],[554,106],[556,529],[557,530],[170,3],[100,552]]) pos.copyAt(to, pos, from);
      }
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
      m.geometry.computeBoundingBox();
    }
    if (!jamb) continue;
    const post = mesh(chassis(left ? "008" : "007"), left ? 1490965847 : 1634644271);
    const panel = mesh(quarter(left), left ? 3697979702 : 1722393929);
    if (!post || !panel) continue;
    // PET 801-045 / 801-050: follow the existing sill return, not a second copy of repair section #10.
    const indices = jamb.geometry.index!.array;
    const back = jamb.name.replace("__Car_Paint", "__rear__Car_Paint");
    const parts = partition(jamb, face => {
      const i = face * 3;
      return (depth[indices[i]] + depth[indices[i+1]] + depth[indices[i+2]]) / 3 < -0.15 ? back : jamb.name;
    });
    jamb.userData.garagePartName = post.name;
    parts.get(back)!.userData.garagePartName = panel.name;
  }
}

function prepareCowl(scene: THREE.Group, keep: (ref: string) => boolean) {
  const get = (name: string) => scene.getObjectByName(name);
  const splitPart = (m: THREE.Mesh, ref: string, take: (i: number) => boolean) =>
    partition(m, i => take(i) ? ref : m.name).get(ref)!;
  const badge = get(crest);
  if (badge instanceof THREE.Mesh && badge.geometry.index && topology(badge.geometry.index) === 3004608043) {
    const gasket = splitPart(badge, pad, i => i % 70 < 26);
    gasket.material = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.8 });
    gasket.userData.preserveGarageMaterial = true;
  }
  const glass = get(screen);
  if (glass instanceof THREE.Mesh && glass.geometry.index && topology(glass.geometry.index) === 3417427275) {
    for (const id of ["GEO_F_glass", "GEO_INNER_GLASS_F"]) {
      const layer = get(shell + id);
      if (layer && !keep(layer.name)) layer.userData.garagePartName = screen;
    }
    glass.updateWorldMatrix(true, false);
    const pos = glass.geometry.attributes.position, v = new THREE.Vector3();
    const band = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 4), 4);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(glass.matrixWorld);
      const t = THREE.MathUtils.smoothstep(v.y + 0.09 * v.x ** 2, 1.036, 1.1);
      band.setXYZW(i, 1 - 0.98 * t, 1 - 0.95 * t, 1 - 0.93 * t, 1 + 3.5 * t);
    }
    glass.geometry.setAttribute("color", band);
    glass.userData.screenBand = true;
  }
  for (const side of ["L", "R"]) {
    const left = side === "L", arm = get(wiper(side) + "SUB0"), trim = get(wiper(side) + "SUB1");
    if (!(arm instanceof THREE.Mesh) || !arm.geometry.index ||
        topology(arm.geometry.index) !== (left ? 3490601883 : 2726273529)) continue;
    splitPart(arm, wiperCap(side), i => i >= 210 && i < 330 || i >= 174 && i < 210 && [0,3,8].includes((i - 174) % 9));
    arm.updateWorldMatrix(true, false);
    const p = arm.geometry.attributes.position, v = new THREE.Vector3(), inv = arm.matrixWorld.clone().invert();
    const normal = new THREE.Vector3(left ? 0.155 : -0.19, 0.92, 0.38);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(arm.matrixWorld);
      const blend = THREE.MathUtils.clamp((left ? 0.333 - v.x : -v.x - 0.252) / (left ? 0.12 : 0.125), 0, 1);
      if (!blend) continue;
      v.addScaledVector(normal, blend * (left ? 0.00445 : 0.00392)).applyMatrix4(inv);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    if (trim instanceof THREE.Mesh && trim.geometry.index?.count === 12 && !keep(trim.name)) attach(arm, [trim]);
  }
  const driver = get(wiper("L") + "brush"), passenger = get(wiper("R") + "brush");
  if (driver instanceof THREE.Mesh && passenger instanceof THREE.Mesh && !keep(passenger.name) &&
      driver.geometry.index?.count === 1026 && passenger.geometry.index?.count === 1026) attach(driver, [passenger]);
}

const deckPanel = (left: boolean, insert = false) => "Exterior__other__981__" + (insert ? "deckInsert" : "deckPanel") + (left ? "L" : "R");

function fitSpyderDeck(scene: THREE.Group, donor: THREE.Group, lid: THREE.Mesh, strip: THREE.Mesh, keep: (ref: string) => boolean) {
  const paintMesh = donor.getObjectByName("P1M_Carpaint_Max_Carpaint_Max_0");
  const trim = donor.getObjectByName("P1M_Opaque_PlasticRoughBlack_Max_Opaque_PlasticRoughBlack_Max_0");
  const red = donor.getObjectByName("P1M_LightGlassNormal_OuterRed_Max_P1phong12SG1_0");
  const cap = scene.getObjectByName(chassis("010")), lamp = scene.getObjectByName(stopLamp);
  const rim = scene.getObjectByName(paint + "011__Car_Paint");
  if (!(paintMesh instanceof THREE.Mesh && trim instanceof THREE.Mesh && red instanceof THREE.Mesh &&
      lamp instanceof THREE.Mesh && rim instanceof THREE.Mesh && cap instanceof THREE.Mesh) ||
      !paintMesh.geometry.index || topology(paintMesh.geometry.index) !== 2251940759 ||
      !trim.geometry.index || topology(trim.geometry.index) !== 99843970 ||
      !red.geometry.index || topology(red.geometry.index) !== 3119852916) return;

  donor.updateMatrixWorld(true);
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  const smooth = THREE.MathUtils.smoothstep;
  function transfer(target: THREE.Mesh, source: THREE.Mesh, ranges: number[]) {
    const ids: number[] = [], index = source.geometry.index!;
    for (let i = 0; i < ranges.length; i += 2)
      for (let k = ranges[i]*3; k < (ranges[i+1]+1)*3; k++) ids.push(index.getX(k));
    const g = surface(source.geometry, ids).applyMatrix4(source.matrixWorld);
    const p = g.attributes.position;
    const panel = target.name.includes("__deck");
    const light = target === lamp || target === cap;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).multiplyScalar(100);
      v.x -= 0.001697;
      v.y -= 0.1155;
      v.z += 0.0575 - 0.0475*smooth(v.z, -1.135, -0.81);
      if (panel) {
        v.z += 0.0006;
        v.y += 0.005 * smooth(v.z, -0.845, -0.76);
      }
      if (light) v.y += 0.0025;
      if (target === lamp) v.z -= 0.00015;
      if (target === rim) v.y += 0.0019;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    target.updateWorldMatrix(true, false);
    g.applyMatrix4(target.matrixWorld.clone().invert());
    if (target === lamp) target.geometry.copy(g);
    else {
      target.geometry.dispose();
      target.geometry = g;
    }
    target.userData.deckSource = "flat-six/spyder-982.glb";
  }
  transfer(lid, paintMesh, [19971,20226,20483,20738,20995,21250,21383,22030]);
  const addPanel = (name: string, bands: number[]) => {
    if (keep(name)) return;
    const panel = new THREE.Mesh(new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({color: 0x191a1c, roughness: 0.57, side: THREE.DoubleSide}));
    panel.name = name;
    panel.userData = { garagePartName: panel.name, preserveGarageMaterial: true };
    scene.add(panel);
    transfer(panel, trim, bands);
  };
  addPanel(deckPanel(true), [27843,27952,30217,30402,30659,30914,31171,31426,31597,31603]);
  addPanel(deckPanel(false), [28559,28610,28867,29122,29379,29634,29891,30134,31604,31610]);
  addPanel(deckPanel(true, true), [27953,28074]);
  addPanel(deckPanel(false, true), [30135,30146,30403,30512]);
  transfer(cap, trim, [28099,28354,28611,28780,28821,28866,29123,29124]);
  transfer(rim, trim, [28781,28820,29125,29164]);
  transfer(lamp, red, [0,65]);
  lamp.updateWorldMatrix(true, false);
  const uv = lamp.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    v.fromBufferAttribute(lamp.geometry.attributes.position, i).applyMatrix4(lamp.matrixWorld);
    uv.setXY(i, (v.x+0.001697)/0.418+0.5, (v.y-0.937)/0.013);
  }
  const { index, attributes: { position: points } } = strip.geometry;
  const parts = partition(strip, face => {
    v.set(0, 0, 0);
    for (let i = 0; i < 3; i++) v.add(n.fromBufferAttribute(points, index!.getX(face * 3 + i)));
    v.divideScalar(3).applyMatrix4(strip.matrixWorld);
    return Math.abs(v.x + 0.001697) < 0.55 ? roofSeal : roofPiece(v.z < -1.005, v.x > 0);
  });
  for (const [key,mesh] of parts) {
    mesh.updateWorldMatrix(true,false);
    const inv = mesh.matrixWorld.clone().invert(), p = mesh.geometry.attributes.position;
    for (let i=0; i<p.count; i++) {
      v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      if (key === roofSeal) {
        const x = Math.abs(v.x + 0.001697);
        v.z = -0.795 + 0.38*(v.z+1.157-0.044*(x/0.55)**3);
        v.y = 0.899 + 0.060*smooth(x,0.162,0.271) - 0.097*smooth(x,0.351,0.57)
          + 0.28*(v.y-0.889+0.037*(x/0.55)**2);
      } else {
        v.y -= 0.027*smooth(-v.z,0.647,0.78);
        v.z -= 0.004*smooth(-v.z,1.015,1.075);
      }
      v.applyMatrix4(inv);
      p.setXYZ(i,v.x,v.y,v.z);
    }
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
  }
}


function badgeSurface(lid: THREE.Mesh) {
  const {index, attributes: {position}} = lid.geometry;
  const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index!.getX(i))
    .applyMatrix4(lid.matrixWorld).multiplyScalar(1000);
  const faces: THREE.Triangle[] = [];
  for (let i=0; i<index!.count; i+=3) {
    const a=vertex(i), b=vertex(i+1), c=vertex(i+2);
    if (Math.min(a.z,b.z,c.z) < -1810) faces.push(new THREE.Triangle(a,b,c));
  }
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0,-1,0)), hit = new THREE.Vector3();
  return (x: number,z: number) => {
    ray.origin.set(x,1100,z);
    for (const {a,b,c} of faces) {
      if (ray.intersectTriangle(a,b,c,false,hit)) return hit.y + 0.5;
    }
  };
}

function fitRoofSeals(scene: THREE.Group, spyder: boolean, keep: (ref: string) => boolean, donor?: THREE.Group) {
  if (spyder) {
    for (const ref of [fabric, windowPane, roofLiner]) {
      const m = scene.getObjectByName(ref);
      if (m instanceof THREE.Mesh && !keep(ref)) {
        m.removeFromParent();
        m.geometry.dispose();
      }
    }
  }
  const strip = scene.getObjectByName(roofSeal);
  if (!(strip instanceof THREE.Mesh) || !strip.geometry.index || topology(strip.geometry.index) !== 1425490589) return;
  const lid = scene.getObjectByName(rearLid);
  if (lid instanceof THREE.Mesh && lid.geometry.index && topology(lid.geometry.index) === 847898386 && !keep(strip.name)) {
    lid.updateWorldMatrix(true, false);
    strip.updateWorldMatrix(true, false);
    const transform = strip.matrixWorld.clone().invert().multiply(lid.matrixWorld);
    const pos = strip.geometry.attributes.position;
    for (const [corner, edge] of [[211, 568], [778, 261]]) {
      const v = new THREE.Vector3().fromBufferAttribute(lid.geometry.attributes.position, edge).applyMatrix4(transform);
      if (v.distanceTo(new THREE.Vector3().fromBufferAttribute(pos, corner)) < 0.00005) pos.setXYZ(corner, v.x, v.y, v.z);
    }
    if (spyder && donor && ![rearLid, stopLamp, chassis("010"), paint + "011__Car_Paint"].some(keep))
      fitSpyderDeck(scene, donor, lid, strip, keep);
  }
  for (const { left, frame } of intakes) {
    const post = scene.getObjectByName(pillarSeal(left));
    const joint = scene.getObjectByName(sidePanel + (left ? "015" : "014"));
    const overlay = scene.getObjectByName(frame + (left ? "03" : "01"));
    if (!(post instanceof THREE.Mesh && joint instanceof THREE.Mesh && overlay instanceof THREE.Mesh) ||
        !post.geometry.index || topology(post.geometry.index) !== (left ? 4279993654 : 1495345808) ||
        !joint.geometry.index || topology(joint.geometry.index) !== (left ? 3469328261 : 1841586203) ||
        !overlay.geometry.index || topology(overlay.geometry.index) !== (left ? 1799882417 : 3148404172)) continue;
    if (!keep(joint.name)) attach(post, [joint]);
    if (!keep(overlay.name)) overlay.removeFromParent();
  }
}

function joinBodyEdges(scene: THREE.Group) {
  const get = (id: string) => scene.getObjectByName(chassis(id));
  const cap = get("010"), left = get("005"), right = get("004"), lip = get("014"), edges = get("018");
  if (!(cap instanceof THREE.Mesh && left instanceof THREE.Mesh && right instanceof THREE.Mesh) ||
      lip?.children.length !== 4 || edges?.children.length !== 68) return;
  const sets = new Map<THREE.Mesh, THREE.Mesh[]>([[cap, []], [left, []], [right, []]]);
  const point = new THREE.Vector3();
  for (const piece of [...lip.children, ...edges.children]) {
    if (!(piece instanceof THREE.Mesh) || !piece.geometry.index || piece.geometry.index.count > 6) return;
    piece.getWorldPosition(point);
    const owner = point.y > 0.8 && Math.abs(point.x) < 0.24 ? cap : point.x > 0 ? left : right;
    sets.get(owner)!.push(piece);
  }
  if (sets.get(cap)!.length !== 14 || sets.get(left)!.length !== 29 || sets.get(right)!.length !== 29) return;
  for (const [target, pieces] of sets) attach(target, pieces);
  lip.removeFromParent();
  edges.removeFromParent();
}

// PET 801-075, WM 505619/536919. Wheel centres and the lip returns are in body millimetres.
// Installed body sections, mm: [angle from +Z, inner edge |X|, radius from hub].
// Interpolate across the side marker, not out to the headlight cut-out.
// The two sides have different offsets; the skirt, quarter and bumper have
// different returns. Do not mirror the left lip or scale the complete well.
const frontLip = [
  [-26,849,421],[-20,856,409],[-10,865,395],[0,870,387],[15,873.5,382],
  [35,876,380],[50,868.6,374.4],[60,869.5,371.2],[70,870.5,368.7],
  [80,871.6,366.8],[90,872.6,365.9],[100,873.6,366.6],[110,874.5,368.2],
  [125,875.3,370.6],[140,874.9,371.4],[155,872.6,371.5],[165,869.8,373.1],
  [175,866,377.4],[185,861,387],[195,854,403],[200,850,414],[207,842,431],
];
const rearLip = [
  [-26,858,426],[-20,866,413],[-10,875,398],[0,879,390],[15,881,385],
  [35,882,382],[50,881,379],[60,881,376],[65,892.6,381],[70,892.3,378.4],
  [80,892.1,378.1],[90,891.8,377.5],[100,891.5,378.4],[110,891,380.3],
  [115,890.7,381.3],[120,897,384],[130,896,387],[140,894,390],[150,891,391],
  [160,886,393],[170,878,396],[175,873,398],[180,866,402],[185,856,407],
  [190,843,413],[195,821,422],[201,790,429],
];
function wheelLip(front: boolean, deg: number, right: boolean, sport: boolean) {
  const { smoothstep: smooth, lerp } = THREE.MathUtils;
  const rail = front ? frontLip : rearLip;
  let i = 1;
  while (i < rail.length-1 && rail[i][0] < deg) i++;
  const [a,x,r] = rail[i-1], [b,y,s] = rail[i], t = (deg-a)/(b-a);
  const nose = front ? 1-smooth(deg,35,50) : 0;
  const tail = front ? 0 : smooth(deg,115,120);
  const offset = front ? 3.4-6*nose : 3.4-5.4*smooth(deg,60,65)-.8*tail;
  const dx = (right ? offset : 0) - (sport ? 3.6*nose + tail*(6.6+smooth(deg,160,178)) : 0);
  const dr = sport ? nose + tail*(1.3 + 3.5*smooth(deg,160,180)) : 0;
  return [lerp(x,y,t)+dx, lerp(r,s,t)-dr];
}

function wheelLinings(scene: THREE.Group, version: FrontFit["version"], inverse: THREE.Matrix4) {
  const spyder = version === "spyder", sport = version !== "boxster";
  const smooth = THREE.MathUtils.smoothstep;
  for (const side of ["L","R"]) {
    const sign = side === "L" ? 1 : -1;
    function surface(key: string, cols: number, rows: number, point: (u: number,v: number) => number[],
      cut?: (i: number,j: number) => boolean) {
      const xyz: number[] = [], indices: number[] = [];
      const grid = new Uint16Array((rows+1)*(cols+1));
      function vertex(id: number) {
        if (!grid[id]) {
          const [x,y,z] = point(id%(cols+1)/cols,Math.floor(id/(cols+1))/rows);
          grid[id] = xyz.push(sign*x,y,z)/3;
        }
        return grid[id]-1;
      }
      for (let j=0; j<rows; j++) for (let i=0; i<cols; i++) {
        if (cut?.(i,j)) continue;
        const a = j*(cols+1)+i, b = a+cols+1;
        indices.push(vertex(a),vertex(b),vertex(a+1),vertex(a+1),vertex(b),vertex(b+1));
      }
      const geometry = new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(xyz,3)).setIndex(indices);
      geometry.scale(.001,.001,.001).applyMatrix4(inverse).computeVertexNormals();
      const support = key==="fenderMount" || key==="archJoin" || key==="wellBrace";
      const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
        color:support?0x535960:0x282a2d, metalness:support ? .32 : 0, roughness:support ? .61 : .85, side:THREE.DoubleSide,
      }));
      mesh.name = key === "wellFront" || key === "wellRear" ? wellRef(key === "wellFront", side)
        : key.startsWith("housing") ? wheelHouse(side, key === "housingFront") : archRef(key,side);
      mesh.userData = {wholeOnly:true, preserveGarageMaterial:true, garagePartName:mesh.name,
        concealedCover:key !== "inner" && key !== "outer"};
      scene.add(mesh);
    }
    // PET 801-075: height, inner edge, outer edge and depth along the fender return (mm).
    const rail = [
      // Last pair is the inner return of the painted left wing; right is 3.4 mm wider.
      [182,818,848,770,847.3,694.9],[215,800,850,775,848.5,699.9],
      [275,788,857,783,855.5,708],[330,784,863,788,861.8,713.3],
      [400,783,870,792,867.7,717.7],[460,782,871,793,869.3,719.6],
      [510,783,869,792,867.7,718.7],[565,784,863,786,862.5,714.6],
      [600,782,857,779,856.9,709.3],[635,775,846,766,847.5,698.4],
      [657,756,836,755,838.2,687],[675,716,825,743,828.3,674.6],
      [689,681,816,731,819.2,662],[707,682,803,714,805.6,644.1],
    ];
    const bores = [6,26,46];
    surface("pillar",20,52,(u,v)=>{
      let row = Math.round(v*52);
      const bore = bores.find(h=>Math.abs(row-h)<=1);
      if (bore && Math.abs(u-.5)<.051) {
        const angle = Math.atan2(row-bore,20*u-10);
        row = bore+.3*Math.sin(angle);
        u = .5+.048*Math.cos(angle);
      }
      const i = Math.min(rail.length-2,Math.floor(row/4));
      const [y,a,b,z] = rail[i].map((p,j)=>THREE.MathUtils.lerp(p,rail[i+1][j],row/4-i));
      const edge = Math.max(0,10*u-9);
      const curl = Math.max(0,1-u*10);
      const rib = smooth(y,650,675)*Math.max(0,1-Math.abs(row-50));
      return [a+(b-a)*u,y,z+3*Math.sin(Math.PI*u)-16*edge*edge+6*curl+3*rib];
    },(i,j)=>i>=9&&i<11&&bores.some(row=>j===row-1||j===row));
    surface("wing",16,16,(u,v)=>{
      const step = Math.max(0,1-2*v);
      const wall = Math.max(0,2*v-1);
      const rib = Math.max(0,1-Math.abs(16*u-13));
      return [684+68*u,629+45*wall+4*step*step+3*rib,761+66*step+6*u+4*rib*wall];
    },(i,j)=>j<3&&i>=4&&i<8 || j>=11&&j<13&&i>=7&&i<9);
    // 801-010 #8: the pressed side panel sits inboard of the front liner.
    surface("housingFront", 36, 12, (u,v) => {
      const fold = smooth(v,.82,1), foot = 1-smooth(v,0,.16);
      const rib = smooth(v,.22,.4)*(1-smooth(v,.56,.74));
      const taper = smooth(u,.76,1), flange = smooth(u,.92,1);
      const x = 532 - 17*u - 12*fold + 8*foot + 4*rib - 10*flange;
      const y = 205 + 37*u + (95 - 34*taper)*v;
      return [x, y, 1330 + 450*u - 22*v*taper];
    }, (i,j) => j < 2 && (i === 7 || i === 26));
    // 801-050 #7. The outer lip seats behind the painted edge. The inner
    // crown and the seam with 801-035 #9 must not move with the bumper.
    function outerArch(u: number, degrees: number) {
      const v = THREE.MathUtils.clamp((degrees-38)/139,0,1);
      const crown = Math.sin(Math.PI*v);
      const bead = smooth(v,.05,.16)*(1-smooth(v,.84,.95));
      const foot = 1-smooth(degrees,-22,4)+smooth(degrees,177,201);
      const radius = 385 + 9*crown + 4*Math.cos(u*Math.PI*6)*bead + 22*foot;
      const [edge,r] = wheelLip(false,degrees,sign<0,sport);
      const under = 1-smooth(degrees,35,38);
      const behind = 1.5 + 7*under;
      return [THREE.MathUtils.lerp(666-16*foot,edge+.45-5*under,u),
        THREE.MathUtils.lerp(radius,r+behind,smooth(u,.81,1))];
    }
    const polar = (front: boolean, degrees: number, x: number, r: number) => {
      const angle = degrees * Math.PI / 180;
      return [x, 249 + r*Math.sin(angle), (front ? 1224 : -1241) + r*Math.cos(angle)];
    };
    surface("housing", 24, 64, (u,v) => {
      const degrees = 38 + 139*v;
      const [x,r] = outerArch(u,degrees);
      return polar(false,degrees,x,r);
    });

    // 801-040 #5. Pressed flange behind the A-pillar cover, sharing its three stations.
    surface("fenderMount",16,52,(u,v)=>{
      const j = Math.min(rail.length-2, Math.floor(v*13));
      const [y,a,b,z,wingX,wingZ] = rail[j].map((p,k)=>THREE.MathUtils.lerp(p,rail[j+1][k],13*v-j));
      const tabs = Math.max(...bores.map(row=>1-smooth(Math.abs(52*v-row),1,4)));
      const web = smooth(u,.24,.43)*(1-smooth(u,.72,.88));
      const turn = smooth(u,.625,1);
      const flange = (a+b)/2 + (u-.5)*(23+8*tabs);
      return [THREE.MathUtils.lerp(flange,wingX+(sign<0?3.4:0)-.7,turn), y,
        THREE.MathUtils.lerp(z-6-4*web+6*tabs,wingZ+1.2+(sign>0 ? .35*(1-smooth(Math.abs(y-618),14,35)) : 0),turn)];
    }, (i,j)=> i>=7 && i<9 && bores.some(row=>j===row-1||j===row));

    // 801-050 #6. Lower front end of the rear arch to the sill. Follow the
    // outside of the short liner; the last station turns in under #7.
    surface("archJoin",20,32,(u,v)=>{
      const degrees = -19 + 57*v;
      const [lip,seatR] = wheelLip(false,degrees,sign<0,sport);
      const fold = smooth(u,.8,1);
      const rib = Math.max(0,1-Math.abs(20*u-10)/2);
      const inner = 749 + 52*v - 18*Math.sin(Math.PI*v);
      const x = THREE.MathUtils.lerp(inner,lip-.55,u);
      const r = 395 + 34*(1-v)**2 + 36*(1-u)*(1-v) + 5*rib;
      const end = (x-666)/(lip+.45-666);
      const seat = outerArch(end,38)[1];
      return polar(false,degrees,x,THREE.MathUtils.lerp(THREE.MathUtils.lerp(r,seatR+1.9,fold),seat,smooth(v,.84,1)));
    },(i,j)=>i>=9&&i<11&&(j===5||j===6||j===23||j===24));

    // 801-035 #6: floor reinforcement between inner housing and rear luggage
    // floor. The swept leading edge leaves the tire envelope open.
    surface("wellBrace",28,20,(u,v)=>{
      const flange = smooth(u,.87,1), heel = smooth(v,.87,1);
      const width = 254 - 108*v - 22*v*v;
      const x = 494 + width*u;
      const rib = Math.sin(3*Math.PI*u)**8 * smooth(v,.04,.18)*(1-smooth(v,.78,.95));
      const y = 363 + 5*v + 12*u + 23*flange + 16*heel - 5*rib;
      const seat = 1616.6 - 9.6*smooth(u,.63,.82) + 2*smooth(u,.82,.90) - 5*flange;
      const z = THREE.MathUtils.lerp(-seat,-1958+16*u+88*u*u,v);
      return [x,y,z];
    },(i,j)=> (i===3||i===24) && (j===3||j===15));

    // A continuous pressed inner return around each wheel, open at the hub and sill.
    // Columns 0..8 form the dished wall, 8..16 the crown, 16..40 the outer lip.
    // On the rear, leave the upper outer patch to 801-050 #7, sharing its boundary vertices.
    for (const front of [true,false]) {
      surface(front ? "wellFront" : "wellRear", 40, 92, (u,v) => {
        const col = 40*u, row = 92*v;
        const t = THREE.MathUtils.clamp((row-16)/64,0,1);
        const degrees = row < 16 ? -22 + 60*row/16 : row > 80 ? 177 + 2*(row-80) : 38 + 139*t;
        const high = Math.max(0,Math.sin(degrees*Math.PI/180));
        const foot = 1 - smooth(degrees,-22,4) + smooth(degrees,177,201);
        const overhang = Math.max(0,(col-16)/24);
        const [edge,seam] = front ? wheelLip(true,degrees,sign<0,sport) : outerArch(overhang,degrees);
        if (!front && col >= 16) return polar(false,degrees,edge,seam);
        const wall = Math.min(1,col/8);
        const across = Math.max(0,(col-8)/(front ? 32 : 8));
        const shoulder = (front ? 552 : 589) + 12*(1-high);
        const flange = 1-smooth(wall,0,.18);
        const rib = 1-smooth(Math.abs(wall-.64),.04,.18);
        // Stamp a recessed tower and return the flange around the suspension opening.
        const tower = 1-smooth(Math.abs(degrees-(front ? 84 : 103)),9,22);
        const swage = smooth(wall,.12,.46)*(1-smooth(wall,.70,1));
        const x = shoulder + (front ? edge-5-shoulder : 666-shoulder)*across
          - 21*(1-wall) + 7*flange + 4*rib - 24*tower*swage - (front ? 0 : 16*foot);
        const lip = smooth(across,.82,1);
        const bead = 4*Math.sin(Math.PI*across*3)**2;
        const crown = front ? THREE.MathUtils.lerp(384+6*high+26*foot,seam+9,lip) : seam;
        const throat = 201 + 38*high + 42*tower + 14*flange
          + (front ? 23 : 44)*(1-smooth(Math.abs(degrees-151),12,21));
        const r = throat + (crown-throat)*wall + bead;
        return polar(front,degrees,x,r);
      }, (i,j) => !front && i >= 16 && j >= 16 && j < 80);
    }
    for (const key of ["front","return","rear"]) {
      const rear = key==="rear", back = key==="return";
      const steps = rear ? 24 : 48;
      surface(key,36,steps+4,(u,v)=>{
        const row = v*(steps+4), foot = Math.max(0,4-row)/4, t = Math.max(0,row-4)/steps;
        const deg = rear ? -26+64*t : back ? 207-117*t : -26+116*t;
        const angle = deg*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle);
        const up = smooth(t,.4,.78), fold = 1-smooth(u,0,.14), rim = smooth(u,.9,.99);
        const inside = rear ? 651 : back ? 670-108*up : 607-45*up;
        const lip = rear ? 855 : back ? 845 : 810+42*smooth(t,0,.15);
        const x = inside+(lip+7*up-inside)*u;
        const inset = rear ? 21 : 8+up*112;
        const rib = Math.max(0,1-Math.abs(u-.805)*27) * smooth(t,.19,.41);
        const shoulder = 1-smooth(t,.23,.51);
        const bead = 1-smooth(Math.abs(t-(rear ? .17 : .67)),.012,.05);
        const slat = !rear && !back && !spyder && row>=5 && t<.33 && Math.round(36*u)%3===2;
        const radius = (rear ? 377 : back ? 360 : 362) + 9*s*s + 4*rim - 3*rib + 4*bead;
        // Tuck the inboard flange only inside the tire shoulder; leave
        // the running surface clear on the return and on the crown.
        const tuck = inset*fold*(1-foot);
        const r = radius - Math.min(tuck, 12 + 110*(1-smooth(x,590,625)));
        const wall = Math.max(0,-s);
        const sill = rear ? 0 : back ? -18 : 210-60*u;
        const flare = rear ? 0 : (back ? -6 : 14)*rim*shoulder*(1-foot);
        const extension = rear ? 42*foot : sill*foot + (back?-1:1)*wall*wall*210 + flare + (slat ? 3 : 0);
        // Both halves end at 90 degrees. Shape only the outside return;
        // preserve the duct openings, mounting feet and inboard tire clearance.
        const [edge,seat] = wheelLip(!rear,deg,sign<0,sport);
        const blend = smooth(u,.81,1)*(1-foot);
        const out = THREE.MathUtils.lerp(x,edge+.55,blend);
        const arch = THREE.MathUtils.lerp(r,seat+1.1,blend);
        const height = THREE.MathUtils.lerp(s>0?r:radius,seat+1.1,blend);
        return [out,249+height*s - 3*foot + 8*rim*foot,
          (rear ? -1241 : 1224) + arch*c + extension*(1-blend)];
      }, (i,j)=>{
        if (rear) return (j>25 || j===1) && (i===6 || i===29);
        if (back) return i<5 && j>=13 && j<22 || i===31 && (j===11 || j===32);
        if (j>=5 && j<19 && i>=3 && i<32)
          return spyder ? j>=7 && (i>=5 && i<30 || j<16) : i%3!==2;
        return j===1 && (i===6||i===28);
      });
    }
    if (!spyder) for (const outer of [false,true]) {
      surface(outer?"outer":"inner",20,6,(u,v)=>{
        const h = Math.min(1,8*u,8*(1-u));
        const x = (outer?717:619)+84*u;
        const z = 1621+19*u+17*u*u-(outer?22:0);
        const flange = Math.max(0,1-v*3);
        return [x,85.2+flange*.4-Math.max(0,v*1.5-.5)*(outer?26:24)*h,z+flange*19+v*v*6];
      });
    }
  }
}

// PET 801-070 #1; WM p2354: the boot shield laps over the bumper shields.
function bootShield() {
  const step = 12.5, cols = 96, rows = 40, stride = cols+1;
  const points: number[] = [], faces: number[] = [], holes = new Set<number>();
  const smooth = THREE.MathUtils.smoothstep;
  const quad = (a: number,b: number,c: number,d: number) => faces.push(a,b,c,a,c,d);
  for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
    const x = (i-cols/2)*step, w = Math.abs(x), v = j/rows;
    const ear = smooth(w,322,437), end = smooth(w,567,600);
    const front = 1480 + 30*smooth(w,12,100) + 151*ear + 38*end;
    const rear = 2003 - 18*smooth(w,200,322) - 65*ear - 32*end;
    const z = front + (rear-front)*v;
    const ribs = Math.max(0,1-Math.min(Math.abs(z-1610),Math.abs(z-1710),Math.abs(z-1800))/22);
    const h = 365 + 66*smooth(z,1810,1880)*(1-ear) + 16*ear - 24*end
      + 12*ribs*(1-ear) - 12*smooth(w,282,301)*(1-smooth(w,303,325))
      - 14*(1-smooth(Math.min(v,1-v),0,.045));
    points.push(x,h,-z);
  }
  for (const side of [-1,1]) for (const [col,row] of [[15,4],[17,35],[42,21]]) {
    const center = row*stride + cols/2 + side*col;
    const rim: number[] = [];
    for (let a=-2; a<2; a++) {
      for (let b=-2; b<2; b++) holes.add(center+a*stride+b);
      rim.push(center-2*stride+a);
    }
    for (let a=-2; a<2; a++) rim.push(center+a*stride+2);
    for (let a=-2; a<2; a++) rim.push(center+2*stride-a);
    for (let a=-2; a<2; a++) rim.push(center-a*stride-2);
    const [x,y,z] = points.slice(3*center,3*center+3);
    const outer = col===42 ? 10 : 18;
    for (const [r,lift] of [[outer,1],[outer*.72,8],[4,8],[4,5]]) {
      const start = points.length/3;
      for (let n=0; n<16; n++) {
        const t = (n-6)*Math.PI/8, next = (n+1)%16;
        points.push(x+r*Math.cos(t),y+lift,z-r*Math.sin(t));
        quad(rim[n],rim[next],start+next,start+n);
      }
      for (let n=0; n<16; n++) rim[n]=start+n;
    }
  }
  for (let j=0; j<rows; j++) for (let i=0; i<cols; i++) {
    const a = j*stride+i;
    if (!holes.has(a)) quad(a,a+1,a+stride+1,a+stride);
  }
  const ids = new Map<number,number>(), vertices: number[] = [];
  const index = faces.map(i => {
    if (!ids.has(i)) {
      ids.set(i,ids.size);
      vertices.push(points[i*3],points[i*3+1],points[i*3+2]);
    }
    return ids.get(i)!;
  });
  const sheet = new THREE.BufferGeometry().setIndex(index).setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  sheet.computeVertexNormals();
  return sheet;
}

// PET 801-070, WM 519319/519419. Millimetres in body space; rear tabs overlap below the three leading panels.
function prepareFloor(scene: THREE.Group, version: FrontFit["version"]) {
  if (scene.getObjectByName(floorRef(4))) return;
  scene.updateWorldMatrix(true, false);
  const inverse = scene.matrixWorld.clone().invert();
  const mirror = (half: number[][]) => [...half, ...half.slice().reverse().map(([x,z,r]) => [-x,z,r])];
  function panel(pos: number, height: number, outline: number[][], seats: number[][]) {
    const shape = new THREE.Shape();
    outline.forEach(([x,z], i) => {
      const [a,b] = outline.at(i-1)!, [c,d] = outline[(i+1)%outline.length];
      const f = Math.min(.4, 10/Math.hypot(x-a,z-b)), g = Math.min(.4, 10/Math.hypot(x-c,z-d));
      const u = x+(a-x)*f, v = z+(b-z)*f;
      if (i) shape.lineTo(u,v); else shape.moveTo(u,v);
      shape.quadraticCurveTo(x,z,x+(c-x)*g,z+(d-z)*g);
    });
    shape.closePath();
    const rings = seats.map(([x,z,r]) => {
      const path = new THREE.Path(), lift = Math.min(8, r*.26);
      const profile = [[r,0],[r*.88,.4],[r*.56,lift],[4.5,lift],[4.5,lift+3],[r*.61,lift+3],[r*.93,3.4],[r,3]];
      const ring = loft(profile.length-1, 24, (u,angle,i) => {
        const [radius,h] = profile[Math.round(u*(profile.length-1))];
        const a = x+radius*Math.cos(angle), b = z+radius*Math.sin(angle);
        if (u===0) { if (i) path.lineTo(a,b); else path.moveTo(a,b); }
        return [a,height+h,b];
      },false);
      path.closePath();
      shape.holes.push(path);
      return ring;
    });
    const skin = new THREE.ExtrudeGeometry(shape,{depth:3,curveSegments:4,bevelEnabled:false});
    skin.deleteAttribute("uv").rotateX(Math.PI/2).translate(0,height+3,0);
    const index = new Uint16Array(skin.attributes.position.count);
    for (let i=0; i<index.length; i++) index[i]=i;
    skin.setIndex(new THREE.BufferAttribute(index,1));
    attach(pos,mergeGeometries([skin,...rings]),{color:0x303338,roughness:.68});
  }
  function attach(pos: number, geo: THREE.BufferGeometry, finish: THREE.MeshStandardMaterialParameters) {
    const geometry = geo.scale(.001,.001,.001).applyMatrix4(inverse);
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({...finish,side:THREE.DoubleSide}));
    mesh.name = floorRef(pos);
    mesh.userData = { wholeOnly:true, preserveGarageMaterial:true, garagePartName:mesh.name };
    scene.add(mesh);
  }
  wheelLinings(scene,version,inverse);
  attach(1,bootShield(),{color:0xa8a69f,roughness:.54,metalness:.57});
  panel(4,46,mirror([[182,858],[204,842],[358,842],[371,814],[371,255],[350,230],[126,230],[126,92],[139,78],[118,-386],[98,-409]]),
    mirror([[334,493,18],[119,528,37],[190,268,20],[105,98,14],[89,-355,18]]));
  for (const s of [1,-1]) panel(s>0?5:6,45,
    [[379,818],[439,818],[439,853],[547,853],[565,813],[613,759],[701,753],[709,694],[709,280],[692,235],[690,-408],
      [668,-462],[623,-462],[623,180],[588,218],[379,218]].map(([x,z])=>[s*x,z]),
    [[485,822,19],[590,716,36],[414,498,17],[408,252,20],[589,276,33],[667,193,17],[657,44,17],[653,-420,18]].map(([x,z,r])=>[s*x,z,r]));
  panel(8,41,mirror([[111,-368],[148,-383],[246,-383],[289,-437],[353,-453],[405,-445],[447,-386],[528,-386],
    [596,-419],[635,-389],[681,-389],[683,-510],[628,-554],[610,-616],[630,-659],[678,-678],[678,-780],[575,-797],
    [482,-751],[332,-727],[173,-755],[118,-781]]),
    mirror([[169,-426,22],[474,-432,24],[571,-530,37],[146,-699,20],[521,-730,17],[640,-747,20]]));
}

function axlePlateGeometry() {
  // WM 421419, fitted in mm to the two braces. The plate sits above their y=94.581 plane.
  const outline = new THREE.Shape();
  const half = [[45,-1834],[64,-1825],[208,-1595],[235,-1550],[286,-1400],[200,-1140],[177,-1133],[50,-1225]];
  const loop = (path: THREE.Path, points: number[][]) => {
    const last = points[points.length - 1];
    path.moveTo((last[0]+points[0][0])/2, (last[1]+points[0][1])/2);
    points.forEach(([x,z], i) => {
      const [u,v] = points[(i+1) % points.length];
      path.quadraticCurveTo(x, z, (x+u)/2, (z+v)/2);
    });
    path.closePath();
  };
  loop(outline, [...half, [0,-1246], ...half.slice().reverse().map(([x,z]) => [-x,z])]);
  const hole = () => {
    const path = new THREE.Path();
    outline.holes.push(path);
    return path;
  };
  roundedPath(hole(), 0, -1580, 92, 33, 14);
  loop(hole(), [[-46,-1423],[46,-1423],[55,-1399],[0,-1340],[-55,-1399]]);
  for (const s of [-1,1]) {
    loop(hole(), [[66,-1313],[75,-1338],[143,-1391],[180,-1378],[194,-1350],[180,-1252],[152,-1237],[80,-1285]]
      .map(([x,z]) => [s*x,z]));
    hole().absarc(s*26, -1778, 6, 0, Math.PI*2, true);
    hole().absarc(s*183, -1168, 6, 0, Math.PI*2, true);
  }
  roundedPath(hole(), -127, -1480, 30, 39, 5);
  hole().absarc(127, -1480, 17, 0, Math.PI*2, true);
  hole().absarc(-18, -1308, 12, 0, Math.PI*2, true);
  const raw = new THREE.ExtrudeGeometry(outline, { depth: 1.8, curveSegments: 4, bevelSegments: 1, bevelThickness: 0.6, bevelSize: 1 })
    .rotateX(Math.PI / 2).translate(0, 97, 0).scale(0.001, 0.001, 0.001);
  return mergeVertices(raw, 1e-6);
}

function prepareAxle(scene: THREE.Group, keep: (ref: string) => boolean) {
  const dummy = scene.getObjectByName("Exterior__other__SM_Root_Porsche_718001_MAT_718_Car_Paint_Base_00076_0__Car_Paint");
  if (dummy instanceof THREE.Mesh && !dummy.children.length && dummy.geometry.index &&
      topology(dummy.geometry.index) === 2420230389 && !keep(dummy.name)) dummy.removeFromParent();
  if (scene.getObjectByName(axlePlate)) return;
  for (const left of [true, false]) {
    const brace = scene.getObjectByName(axleBrace(left));
    if (!(brace instanceof THREE.Mesh) || !brace.geometry.index || keep(brace.name) ||
        topology(brace.geometry.index) !== (left ? 669358756 : 2137638619)) return;
  }
  for (const left of [true, false]) scene.getObjectByName(axleBrace(left))!.userData.axleBrace = true;
  scene.updateWorldMatrix(true, false);
  const geometry = axlePlateGeometry().applyMatrix4(scene.matrixWorld.clone().invert());
  const plate = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x81888e, metalness: 0.68, roughness: 0.5 }));
  plate.name = axlePlate;
  plate.userData = { wholeOnly: true, preserveGarageMaterial: true, garagePartName: axlePlate };
  scene.add(plate);
}

// PET 810-000 #5 and #6. Outline coordinates in the illustration plane.
function scriptBadge(spyder: boolean) {
  const path = new THREE.Shape();
  if (spyder) {
    path.moveTo(38,129).lineTo(55,112).bezierCurveTo(110,117,288,121,218,91)
      .bezierCurveTo(94,52,236,10,323,29).lineTo(321,38)
      .bezierCurveTo(234,28,187,54,236,68).bezierCurveTo(280,78,312,92,270,117)
      .quadraticCurveTo(312,119,370,69).lineTo(394,69).lineTo(390,75)
      .bezierCurveTo(429,59,477,81,429,122).lineTo(463,119)
      .quadraticCurveTo(462,98,513,69).quadraticCurveTo(526,64,532,83)
      .quadraticCurveTo(468,131,515,117).quadraticCurveTo(544,113,588,69)
      .lineTo(606,79).lineTo(543,130).lineTo(608,116)
      .quadraticCurveTo(625,57,729,74).lineTo(786,27).lineTo(817,27).lineTo(717,120)
      .lineTo(760,119).bezierCurveTo(776,72,881,38,872,88)
      .quadraticCurveTo(868,104,820,120).quadraticCurveTo(873,119,924,65)
      .lineTo(950,64).lineTo(944,71).quadraticCurveTo(986,46,1017,62)
      .lineTo(1008,73).quadraticCurveTo(970,61,925,98).lineTo(871,136)
      .lineTo(848,136).lineTo(858,129).quadraticCurveTo(802,145,769,133)
      .quadraticCurveTo(714,146,691,131).quadraticCurveTo(634,151,610,129)
      .quadraticCurveTo(537,139,519,158).lineTo(462,202).quadraticCurveTo(425,200,511,133)
      .lineTo(476,130).quadraticCurveTo(453,141,407,135).quadraticCurveTo(368,143,344,134)
      .lineTo(317,135).lineTo(260,182).lineTo(231,181).lineTo(289,135)
      .quadraticCurveTo(108,139,38,129);
    const hole = (...p: number[]) => {
      const h = new THREE.Path();
      h.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 4) h.quadraticCurveTo(p[i], p[i+1], p[i+2], p[i+3]);
      path.holes.push(h);
    };
    hole(347,119, 388,81,413,89, 428,108,386,119, 368,123,347,119);
    hole(635,119, 654,83,713,89, 665,125,635,119);
    hole(786,113, 810,83,852,80, 846,99,786,113);
  } else {
    path.moveTo(0,31).lineTo(4,26).bezierCurveTo(31,25,56,19,32,15)
      .bezierCurveTo(15,10,27,1,64,0).lineTo(60,5)
      .bezierCurveTo(45,6,28,9,48,12).bezierCurveTo(73,19,41,31,0,31);
  }
  const solid = new THREE.ExtrudeGeometry(path, { depth: 1.6, bevelEnabled: false, curveSegments: 5 });
  const p = solid.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = spyder ? (527 - p.getX(i)) * 0.29 : (32 - p.getX(i)) * 0.97 - 101;
    const z = spyder ? (87 - p.getY(i)) * 0.24 : 15 - p.getY(i);
    p.setXYZ(i, x, 1.6 - p.getZ(i) + (spyder ? 0.16 : 0), z);
  }
  const g = mergeVertices(solid);
  solid.dispose();
  return g;
}

function prepareBadges(scene: THREE.Group, version: FrontFit["version"], keep: (ref: string) => boolean) {
  const original = scene.getObjectByName(brand);
  if (!(original instanceof THREE.Mesh) || !original.geometry.index || keep(brand) ||
      topology(original.geometry.index) !== 893066677) return;
  original.updateWorldMatrix(true, false);
  const matrix = original.matrixWorld, inv = matrix.clone().invert();
  const spyder = version === "spyder", point = new THREE.Vector3();
  const deck = spyder && scene.getObjectByName(rearLid);
  const height = deck instanceof THREE.Mesh && deck.userData.deckSource ? badgeSurface(deck) : null;
  const world = original.geometry.applyMatrix4(matrix), idx = world.index!, pos = world.attributes.position;
  const pieces = partition(original, face => {
    const i = idx.getX(3 * face);
    return pos.getZ(i) > -1.86 ? brand : pos.getX(i) > -0.04 ? model : gradeGts;
  });
  const word = pieces.get(model)!, suffix = pieces.get(gradeGts)!;
  if (spyder) {
    word.geometry.dispose();
    word.geometry = scriptBadge(true);
  } else {
    const s = suffix.clone(false);
    s.name = s.userData.garagePartName = gradeS;
    s.geometry = scriptBadge(false);
    suffix.parent!.add(s);
    pieces.set(gradeS, s);
  }
  if (version !== "boxster-sport") {
    suffix.geometry.dispose();
    suffix.removeFromParent();
    pieces.delete(gradeGts);
  }
  for (const [key, mesh] of pieces) {
    const g = mesh.geometry, p = g.attributes.position, index = g.index!;
    const script = key === gradeS || (key === model && spyder);
    const top = new Set<string>(), a = new THREE.Vector3(), b = a.clone(), c = a.clone();
    if (!script) {
      for (let i = 0; i < index.count; i += 3) {
        a.fromBufferAttribute(p, index.getX(i));
        b.fromBufferAttribute(p, index.getX(i+1));
        c.fromBufferAttribute(p, index.getX(i+2));
        if (THREE.Triangle.getNormal(a, b, c, point).y > 0.8)
          for (const v of [a,b,c]) top.add(v.x + ":" + v.z);
      }
    }
    // Use the fitted lid curvature in mm; keep the original raised faces.
    const raw = p.clone();
    if (!script) for (let i = 0; i < p.count; i++) {
      const { x, z } = point.fromBufferAttribute(p, i);
      const depth = top.has(x + ":" + z) ? key === brand ? 2.2 : 1.6 : 0;
      raw.setXYZ(i, x * 1000, depth, z * 1000 + 1890);
    }
    let last = NaN;
    const place = (shift: number) => {
      if (last === shift) return;
      last = shift;
      for (let i = 0; i < p.count; i++) {
        const x = raw.getX(i) + shift, z = raw.getZ(i);
        const y = height?.(x, z - 1890) ?? (key === brand ? 728.08 + 0.38312*z - 0.000216*z*z - 0.000236*(x+1.7)**2
          : 727.74 + 0.39067*z - 0.000238*z*z - 0.000242*(x+1.7)**2);
        point.set(x, y + raw.getY(i), z - 1890).multiplyScalar(0.001).applyMatrix4(inv);
        p.setXYZ(i, point.x, point.y, point.z);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
      g.computeBoundingBox();
    };
    place(0);
    mesh.userData.badge = true;
    if (key === model && !spyder)
      mesh.userData.centerBadge = (fit: FrontFit) => place(isGts(fit) ? 0 : badgeVisible(gradeS, fit) ? -24 : -60);
  }
}

export function prepareRear(scene: THREE.Group, version: FrontFit["version"], keep: (ref: string) => boolean, donor?: THREE.Group) {
  prepareAxle(scene, keep);
  prepareFloor(scene, version);
  prepareStopLamp(scene, version === "spyder", keep);
  if (!keep(chassis("014")) && !keep(chassis("018"))) joinBodyEdges(scene);
  fitSideInlets(scene, keep);
  fitRoofSeals(scene, version === "spyder", keep, donor);
  prepareBadges(scene, version, keep);
  fitDoors(scene, version === "spyder", keep);
  prepareCowl(scene, keep);
  prepareSpoiler(scene, version === "spyder");
  for (const key of ["rear_diffuser_L_shell","rear_diffuser_R_shell","exhaust_surround"]) {
    const mesh = scene.getObjectByName(detail + key);
    if (mesh) mesh.userData.rearSection = true;
  }
  if (version === "spyder") return;
  const sport = version === "boxster-sport";
  const pieces = (["L","R"] as const).map(side => {
    const mesh = scene.getObjectByName(detail + "rear_diffuser_" + side + "_shell");
    if (!(mesh instanceof THREE.Mesh)) return;
    const cuts = cutSkirt(mesh.geometry, side === "L", sport);
    return cuts && { mesh, side, cuts };
  });
  if (pieces.some(piece => !piece)) return;
  for (const piece of pieces) {
    const { mesh, side, cuts } = piece!;
    const source = mesh.geometry;
    mesh.geometry = surface(source, cuts.skirt);
    mesh.userData.rearSkirt = true;
    if (sport) for (const key of ["inner","outer"] as const) {
      const bar = mesh.clone(false);
      bar.geometry = surface(source, cuts[key]);
      bar.name = detail + key + side;
      mesh.parent!.add(bar);
    }
    source.dispose();
  }
}

function rearMount(body: THREE.Group) {
  const anchor = body.getObjectByName(detail + "exhaust_surround");
  if (!anchor) return;
  const lining = new THREE.Group();
  lining.rotation.y = Math.PI / 2;
  lining.position.set(-0.041048, -0.043418, 0);
  lining.scale.setScalar(0.001);
  anchor.add(lining);
  return lining;
}

function aperture(mesh: THREE.Object3D | undefined, cuts: Parameters<typeof split>[2]) {
  if (!(mesh instanceof THREE.Mesh)) return;
  const plain = mesh.geometry;
  let opened: THREE.BufferGeometry | undefined;
  return (show: boolean) => {
    if (show && !opened) {
      mesh.updateWorldMatrix(true,false);
      split(mesh, "rearCover", cuts);
      opened = mesh.geometry;
    }
    const target = show ? opened : plain;
    if (target && mesh.geometry !== target) {
      mesh.geometry.dispose();
      mesh.geometry = target;
    }
  };
}

export function rearCameraPort(body: THREE.Group) {
  return aperture(body.getObjectByName(paint + "001__Car_Paint"), [["port", p => p.y-.499, p => .518-p.y,
    p => p.z+2.132, p => -2.101-p.z, p => p.x+.016, p => .0176-p.x]]);
}

function seat(pieces: THREE.BufferGeometry[], depth: number) {
  return mergeGeometries(pieces).translate(0,0,depth).rotateX(1.787).translate(-.55,507.95,-2116.5);
}

export function rearElectrics(body: THREE.Group, sport: boolean) {
  const group = rearMount(body);
  if (!group) return;
  const add = (key: string, geometry: THREE.BufferGeometry, color: number) => {
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color, roughness: .43}));
    mesh.name = "RearElectrics__" + key;
    mesh.userData = {assemblyId: "body", ghost: true, preserveGarageMaterial: true, front981: frontPrefix + key};
    group.add(mesh);
    return mesh;
  };
  const turn = (profile: number[][]) => new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)),24)
    .rotateX(Math.PI/2).toNonIndexed();
  const box = (w: number,h: number,d: number,x: number,y: number,z: number,r = 1) =>
    new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z);
  const seal = turn([[9,-5],[9,-.8],[9.4,0],[10.5,0],[11.2,-.6],[11.2,-2],[10.6,-3],[10.6,-5],[9,-5]]);
  const sensor = mergeGeometries([turn([[0,-9],[12,-9],[12,-6],[8.9,-6],[8.9,-1],[8.6,-.6],[0,-.6]]),
    box(22,22,20,0,0,-18,5),box(23,23,3,0,0,-26,3),box(18,13,9,0,0,-32,2),
    piercedPlate(.018,.013,.014,.004,[],[[0,0,.014,.009,.002]],3).scale(1000,1000,1000).translate(0,0,-50),
    ...[-4,0,4].map(x => new THREE.BoxGeometry(1,.7,10).translate(x,0,-41).toNonIndexed())]);
  group.updateWorldMatrix(true,false);
  const ports = [-1,1].map(sign => {
    const cuts: Parameters<typeof split>[2] = [];
    for (const outer of [false,true]) {
      const angle = Math.PI - sign*(outer ? .72 : .17);
      const centre = new THREE.Vector3(sign*(outer ? 663 : 256),outer ? 214 : 242,
        outer ? sign > 0 ? -1995 : -1993 : -2127);
      const rotation = new THREE.Euler(-.15,angle,0,"YXZ");
      const parts = [add("rearSeal",seal,0x17191b)];
      if (!sport || !outer) parts.push(add("rearPdc",sensor,0x35383c));
      for (const mesh of parts) {
        mesh.position.copy(centre);
        mesh.rotation.copy(rotation);
      }
      const inv = new THREE.Matrix4().makeRotationFromEuler(rotation).setPosition(centre).invert();
      const local = inv.multiply(group.matrixWorld.clone().invert()).elements;
      cuts.push(["port", ...Array.from({length:16},(_,i) => {
        const c = Math.cos(i*Math.PI/8), s = Math.sin(i*Math.PI/8);
        const a = [0,4,8,12].map(k => local[k]*c + local[k+1]*s);
        return (p: THREE.Vector3) => 11.3 - a[3] - a[0]*p.x - a[1]*p.y - a[2]*p.z;
      })]);
    }
    return aperture(body.getObjectByName(detail + (sign > 0 ? "rear_diffuser_L_shell" : "rear_diffuser_R_shell")),cuts);
  });
  add("rearCamera",seat([box(22,18,16,0,0,-9.5,3),turn([[0,-3],[10,-3],[10,4],[9,7],[7,7],[7,5],[0,5]])],0),0x232528);
  add("rearCamera",seat([turn([[0,5],[6.8,5],[6.8,7],[5,8],[0,8.5]])],0),0x30546a);
  const wire = (pts: number[][],r: number) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map(([x,y,z]) => new THREE.Vector3(x,y,z))),14,r,8,false).toNonIndexed();
  const cables = [wire([[0,519,-2118],[0,524,-2130],[0,535,-2127],[2,538,-2107],[22,538,-2070],[96,539,-2055]],1.8)];
  const bracket = [box(119,2,23,99,528,-2055),box(12,5,23,45,525,-2055)];
  for (const sign of [-1,1]) {
    const z = -2055 + 6*sign;
    cables.push(wire([[95,539,-2055],[107,539,z],[123,538,z]],1.4),
      box(22,10,10,133,538,z),box(8,7,7,147,538,z));
    bracket.push(box(22,14,2,133,536,z+sign*6.5),box(6,3,9,133,545,z));
  }
  add("rearCamera",mergeGeometries(cables),0x303337);
  add("rearPlug",mergeGeometries(bracket),0x515458);
  return { group, show(on: boolean) {
    group.visible = on;
    for (const port of ports) port?.(on);
  }};
}

export function rearLining(body: THREE.Group, version: FrontFit["version"]) {
  const lining = rearMount(body);
  if (!lining) return;
  const camera = new THREE.Group(), usa = new THREE.Group(), plate = new THREE.Group();
  lining.add(camera,usa,plate);
  const add = (key: string, geo: THREE.BufferGeometry, sign = 1, parent = lining) => {
    const plastic = !key.includes("Heat");
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: plastic ? 0x292b2d : 0x868582, metalness: plastic ? 0 : 0.58,
      roughness: plastic ? 0.62 : 0.46, side: THREE.DoubleSide,
    }));
    mesh.name = "Rear981__" + key;
    mesh.scale.x = sign;
    mesh.userData = { assemblyId: "body", ghost: true, preserveGarageMaterial: true };
    parent.add(mesh);
    return mesh;
  };
  const spyder = version === "spyder";
  const edge = (x: number, y: number, z: number): [number, number, number] => {
    const w = Math.abs(x);
    const rise = 266 - 6 * (w / 450) ** 3 - 13 * Math.max(0, (w - 530) / 145) ** 3;
    return [x, rise + y, -2142 + 0.000327 * x*x + 9.3e-11 * x**4 + z];
  };
  const rail = [[4,9],[6,7],[23,7],[26,10],[26,18],[23,18],[23,11],[9,11],
    [8,14],[8,35],[14,35],[14,38],[6,38],[4,36]];
  add("carrier", sweepProfile(136, rail, (u, [h,z]) => {
    const x = (2*u-1)*672, w = Math.abs(x);
    const arch = 21 * (1 - THREE.MathUtils.smoothstep(w, 72, 176));
    const pad = [0,220,405,585].some(v => Math.abs(w-v)<36);
    const rib = spyder && w>160 && w<620 && Math.round(u*136)%3===0;
    return edge(x, h + arch + (rib && h>20 ? 5 : 0), z + (pad && z===18 ? 34 : 0));
  }, true));
  const side = [[0,0],[8,-3],[30,-5],[47,0],[55,13],[58,32],[62,39],[69,40],[70,43],
    [60,42],[55,34],[52,15],[45,3],[30,-2],[8,0],[1,3]];
  const flange = [[-9,42],[-5,40],[-3,40],[1,40],[5,40],[9,40],[11,40],[15,43],[15,53],[13,53],[13,44],[10,42],
    [9,42],[5,42],[1,42],[-3,42],[-4,42],[-7,45],[-7,64],[-3,67],[-3,69],[-9,65]];
  const wing = sweepProfile(48, side, (u, [h,z]) => {
    const lip = THREE.MathUtils.smoothstep(u, 0.68, 1);
    const shoulder = THREE.MathUtils.smoothstep(u, 0.18, 0.52);
    const fold = 0.74 + shoulder*0.52 + lip*0.58;
    return [475+282*u, 298-68*u + fold*h + 30*lip,
      -1954 + 91*u + 130*lip + z*fold - shoulder*(1-lip)*Math.max(0, 12-Math.abs(h-29))];
  }, true);
  add("sideHeatL", wing);
  add("sideHeatR", wing, -1);
  if (version !== "boxster") {
    const strip = sweepProfile(56, flange, (u, [h,z]) => {
      const taper = 0.4 + 0.6 * Math.min(1, 10*u, 10*(1-u));
      return edge(194+428*u, h*taper, 40+(z-40)*taper);
    }, true);
    const stride = flange.length, faces = Array.from(strip.index!.array);
    const quad = (a: number, b: number, c: number, d: number) => [a,b,c,a,c,d];
    for (const [start, row] of [[6,4],[14,2],[23,4],[31,2],[40,4],[48,2]]) {
      const back = 17-row;
      for (let i = start; i < start+4; i++) {
        const a = i*stride + row, b = i*stride + back;
        faces.splice(a*6, 6, ...quad(a,b,b+stride,a+stride));
        faces.splice((b-1)*6, 6, ...quad(b-1,a+1,a+1+stride,b-1+stride));
      }
      const a = start*stride + row, b = start*stride + back, end = 4*stride;
      faces.push(...quad(a,a+1,b-1,b), ...quad(a+end,b+end,b-1+end,a+1+end));
    }
    strip.setIndex(faces).computeVertexNormals();
    add("trimHeatL", strip);
    add("trimHeatR", strip, -1);
  }
  if (version === "boxster") {
    const wall = piercedPlate(0.418,0.064,0.001,0.006,[[-0.117,0,0.005],[0,0,0.012],[0.117,0,0.005]]);
    const shelf = piercedPlate(0.516,0.074,0.001,0.008,[[-0.236,0,0.006],[0.236,0,0.006]]);
    wall.translate(0,0.361,-1.982);
    shelf.rotateX(Math.PI/2).translate(0,0.328,-2.019);
    const folds = [-2,-1,0,1,2].map(k => new THREE.BoxGeometry(0.004,0.003,0.066)
      .translate(k*0.085,0.330,-2.019).toNonIndexed());
    add("centreHeat", mergeGeometries([wall,shelf,...folds]).scale(1000,1000,1000));
  }
  const guide = new THREE.CatmullRomCurve3([
    [456,615,-1936],[503,619,-1932],[558,587,-1925],[640,581,-1899],
    [705,581,-1859],[761,582,-1795],[788,585,-1749],[803,588,-1709],
  ].map(([x,y,z]) => new THREE.Vector3(x,y,z)));
  const channel = sweepProfile(32, [[-9,-6],[-9,8],[-6,8],[-6,-2],[6,-2],[6,15],[10,15],[10,-6],
    [8,-9],[-6,-9]], (u,[h,z]) => {
    const p = guide.getPoint(u), t = guide.getTangent(u);
    return [p.x - z*t.z, p.y + h, p.z + z*t.x];
  }, true);
  const flangePad = new THREE.Shape();
  roundedPath(flangePad,0,0,40,31,5);
  flangePad.holes.push(new THREE.Path().absarc(0,0,5,0,2*Math.PI,true));
  const mount = new THREE.ExtrudeGeometry(flangePad, {depth:5, bevelEnabled:false, curveSegments:6});
  const strip = mergeGeometries([channel.toNonIndexed(), mount.clone().translate(477,603,-1940),
    mount.clone().rotateY(-.1).translate(514,613,-1936), mount.rotateY(-1.1).translate(783,572,-1765)]
    .map(g => g.deleteAttribute("uv")));
  const panel = new THREE.Shape();
  panel.moveTo(49,581);
  panel.bezierCurveTo(149,487,203,356,220,244);
  panel.lineTo(235,220); panel.lineTo(298,220); panel.lineTo(350,248);
  panel.lineTo(333,403); panel.lineTo(291,543); panel.lineTo(238,569);
  panel.lineTo(121,587); panel.lineTo(52,589); panel.closePath();
  for (const path of [
    [[181,549],[214,485],[263,488],[245,549]], [[259,546],[277,487],[294,489],[281,536]],
    [[222,469],[247,395],[283,396],[265,470]], [[297,467],[281,468],[297,397],[318,401]],
    [[252,378],[264,315],[320,350],[318,379]], [[264,299],[275,247],[326,265],[321,333]],
  ]) panel.holes.push(new THREE.Path(path.map(([x,y]) => new THREE.Vector2(x,y))));
  for (const [x,y] of [[138,552],[212,414],[246,274],[304,242]]) {
    panel.holes.push(new THREE.Path().absarc(x,y,5,0,Math.PI*2,false));
  }
  const web = new THREE.ExtrudeGeometry(panel, {depth:6, bevelEnabled:false, curveSegments:8});
  const p = web.attributes.position;
  for (let i=0; i<p.count; i++) {
    const s = p.getX(i);
    p.setXYZ(i, 874 - .12*s - .00055*s*s + p.getZ(i), p.getY(i), -1438-s);
  }
  web.computeVertexNormals();
  const foot = sweepProfile(1, [[0,0],[0,33],[4,33],[4,6],[17,6],[17,1],[14,0]], (u,[h,z]) =>
    [794-110*u,229+10*u+h,-1754-52*u+z], true);
  const bracket = mergeGeometries([web.deleteAttribute("uv"),foot.toNonIndexed()]);
  for (const [key, geometry] of [["strip",strip],["bracket",bracket]] as const) {
    add(key + "L", geometry);
    add(key + "R", geometry, -1);
  }
  const film = sweepProfile(16, [[650,0],[653,0],[662,0],[676,0],[676,.25],[662,.25],[653,.25],[650,.25]],
    (u,[h,t]) => {
      const x = 383 + 48*u;
      const y = h + (h < 660 ? 1 : -1)*4*Math.max(0, 1-8*Math.min(u,1-u))**2;
      return [x, y, -2004.6 + .298*(x-408) - .25*Math.max(0,y-662) - .34*Math.max(0,653-y) - t];
    }, true);
  add("filmL",film);
  add("filmR",film,-1);
  if (version !== "boxster-sport") {
    const frame = piercedPlate(.043,.039,.002,.004,[[0,0,.0115]]).scale(1000,1000,1000);
    const collar = new THREE.LatheGeometry([[11.5,2],[13,2],[12.5,6],[12,7],[11,7],[11,2]]
      .map(([r,h]) => new THREE.Vector2(r,h)),32).rotateX(Math.PI/2).toNonIndexed();
    const tabs = [-1,1].flatMap(sign => [
      new THREE.BoxGeometry(3,24,18).translate(sign*14,0,-8.8).toNonIndexed(),
      new THREE.BoxGeometry(2,8,5).translate(sign*14,0,-20).toNonIndexed(),
    ]);
    const arm = piercedPlate(.038,.023,.002,.002,[],[[-.014,0,.004,.012,.001],[.014,0,.004,.012,.001]])
      .scale(1000,1000,1000);
    const lip = new THREE.BoxGeometry(20,2,13).translate(0,10.5,7).toNonIndexed();
    add("cameraHolder",seat([frame,collar,...tabs],0),1,camera);
    add("cameraClamp",seat([arm,lip],-20.45),1,camera);
  }
  const base = piercedPlate(.438,.165,.006,.016,[[-.09,.043,.004],[.09,.043,.004],[-.09,-.043,.004],[.09,-.043,.004]],[],4);
  const cheek = [[157,0],[161,-4],[164,-23],[169,-30],[178,-34],[195,-34],[205,-29],[213,-18],[217,-5],[217,2],[157,2]];
  const ends = [-1,1].map(sign => sweepProfile(16, cheek, (u,[x,z]) => {
    const t = 1 - .8 * Math.pow(2*u-1, 8);
    return [sign*(187+(x-187)*(.72+.28*t)), 158*u-79, z*t];
  },true).toNonIndexed());
  add("usBase",mergeGeometries([base.scale(1000,1000,1000),...ends].map(g => g.deleteAttribute("uv")))
    .rotateX(.236).translate(0,395,-2129),1,usa);
  if (version === "boxster-sport") {
    const support = piercedPlate(.063,.117,.005,.008,[[0,.045,.004],[0,-.045,.004]],[[0,0,.035,.062,.006]],4);
    const legs = [-1,1].map(sign => new THREE.BoxGeometry(.004,.082,.024).translate(.026*sign,0,.016).toNonIndexed());
    const pad = mergeGeometries([support,...legs]).scale(1000,1000,1000).rotateX(.211).rotateY(-.122).translate(189,395,-2098);
    add("padL",pad);
    add("padR",pad,-1);
  }
  const railWidth: Record<string,number> = {plateEU:516,plateCN:438,plateUS:305,plateJP:330,plateROW:300};
  const railMesh = add("plate",new THREE.BufferGeometry(),1,plate);
  railMesh.rotation.x = .236;
  let width = 300;
  return { group: lining, show(visible: boolean, fit: FrontFit) {
    lining.visible = visible;
    usa.visible = fit.northAmerica;
    const size = railWidth[visiblePlate(fit,null)];
    plate.visible = !!size;
    if (visible && size && !railMesh.geometry.attributes.position) {
      railMesh.geometry = piercedPlate(.3,.068,.005,.006,[[-.131,0,.004],[.131,0,.004]],
        [-1,1].flatMap(sign => [[sign*.09,.012,.028,.008,.003],[sign*.09,-.012,.028,.008,.003],
          [sign*.113,0,.008,.032,.003]]),4).scale(1000,1000,1000);
    }
    if (visible && size && size !== width) {
      const pos = railMesh.geometry.attributes.position;
      for (let i=0; i<pos.count; i++) {
        const x = pos.getX(i);
        if (Math.abs(x)>106) pos.setX(i,x+Math.sign(x)*(size-width)/2);
      }
      pos.needsUpdate = true;
      railMesh.geometry.boundingBox = railMesh.geometry.boundingSphere = null;
      width = size;
    }
    railMesh.position.set(0,395,fit.northAmerica ? width > 310 ? -2172 : -2136 : -2119);
    camera.visible = visible && version !== "boxster-sport" && rearCamera(fit);
  }};
}
