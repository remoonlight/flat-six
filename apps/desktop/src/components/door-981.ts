import type { FrontFit } from "./exterior-981";
import * as THREE from "three";
import type { rearParts } from "./rear-981";

export const leftDoorUrl = new URL("../assets/door-981-left.glb", import.meta.url).href;
const outsideBoth = /^Exterior__other__(?:718__(?:EXT_GLASS_(?:LEFT|RIGHT)|GEO_[LR]_door_SUB[01](?:__Car_Paint)?|MIRROR_[LR])|981__(?:liner|handle|cap|rim|corner|lower|mount|baseSeal|kessyStrip|pivot)[LR](?:__Car_Paint)?)$/;
export const doorExterior = (name: string) => outsideBoth.test(name);
const leftExterior = (name: string) => doorExterior(name) && /(?:_LEFT|_L_door_|_L$|L(?:__Car_Paint)?$)/.test(name);
const skin = "Exterior__other__718__GEO_L_door_SUB0__Car_Paint";
const trim = "Cabin__door-trim__leftDoorTrim__";
const doorTrimLayer = 1, doorOuterLayer = 2, doorCoverLayer = 3, rightOffset = 3;
export const doorLayers = [doorTrimLayer, doorOuterLayer, doorCoverLayer,
  doorTrimLayer + rightOffset, doorOuterLayer + rightOffset, doorCoverLayer + rightOffset];
export function doorOverlay(ref: string | null) {
  if (ref === passengerPanel || ref === passengerRelease) return doorTrimLayer + rightOffset;
  if (ref === passengerSkin) return doorOuterLayer + rightOffset;
  if (ref === passengerCover) return doorCoverLayer + rightOffset;
  return ref === leftDoorPanel || ref === release ? doorTrimLayer : ref === skin ? doorOuterLayer : ref === cover ? doorCoverLayer : 0;
}
export const leftDoorPanel = trim + "interior_065__01";
const pull = trim + "interior_092__01__part_009";
const release = trim + "interior_049__01";
const controls = trim + "mainPanel__assembly";
const lamp = "Cabin__liner__981__courtesyLamp__L";
const strip = trim + "interior_041__01";
const cover = trim + "interior_009__01__part_004";
const hardware = "Door981__";
const grille = "Cabin__dashboard__Source__hq_body_116_T__part_045";

const passengerTrim = "Cabin__door-trim__rightDoorTrim__";
const passengerPanel = passengerTrim + "interior_065__01";
const passengerRelease = passengerTrim + "interior_049__01";
const passengerSkin = "Exterior__other__718__GEO_R_door_SUB0__Car_Paint";
const passengerControls = passengerTrim + "hq_body_115__passengerButtons__assembly";
const passengerHardware = hardware + "R_";
const source = "Cabin__dashboard__Source__hq_body_116_T__part_";
const passengerCover = source + "025";
const passengerLamp = "Cabin__liner__981__courtesyLamp__R";
const passengerPull = passengerTrim + "interior_092__01";
const counterpart = new Map([
  [skin,passengerSkin], [cover,passengerCover], [controls,passengerControls], [pull,passengerPull],
  [lamp,passengerLamp], [release,passengerRelease], [leftDoorPanel,passengerPanel],
  [strip,passengerTrim + "interior_041__01"]
]);
const passengerRef = (key: string) => counterpart.get(key) ?? key.replace(hardware,passengerHardware);

// V19 splits the passenger door between the dashboard and door groups.
// Map only identified fragments; the adjacent dash, sill and left controls stay separate.
const passengerFragments = new Map([
  [source+"004",leftDoorPanel], [source+"059",leftDoorPanel], [source+"046",cover],
  [source+"021",release], [source+"089",release], [source+"053",hardware+"loopCap"],
  [source+"096",hardware+"loopTrim"], [passengerCover,cover], [passengerPull,pull],
  [passengerLamp,lamp], [passengerControls,controls],
  [passengerTrim+"interior_009__from_left_part_019__mirrored",leftDoorPanel]
]);
function passengerOwner(name: string) {
  const ref = passengerFragments.get(name);
  if (ref) return ref;
  if (!name.startsWith(passengerTrim)) return;
  const id = name.slice(passengerTrim.length);
  if (/^interior_064__corrected__part_(003|008)$/.test(id)) return leftDoorPanel;
  return owner(trim + id);
}

type Part = ReturnType<typeof rearParts>[number];

export function doorPartVisible(name: string, fit: FrontFit) {
  if (name.startsWith(passengerHardware)) name = name.replace(passengerHardware,hardware);
  if (name === hardware + "releaseCap") return fit.version !== "spyder";
  if (name.startsWith(hardware + "loop")) return fit.version === "spyder";
  if (name.startsWith("Exterior__other__981__rim")) return fit.version === "spyder";
  if (name === hardware + "bose") return fit.doorAudio === "680";
  if (name === hardware + "frame") return fit.doorAudio === "682";
  if (name.includes("kessyStrip")) return fit.keyless;
  return true;
}

export function doorParts(parts: Part[], available: string[], fit: FrontFit): Part[] {
  return [...sideParts(parts,available,fit,false), ...sideParts(parts,available,fit,true)];
}

function sideParts(parts: Part[], available: string[], fit: FrontFit, right: boolean): Part[] {
  const has = new Set(available);
  const side = right ? "右" : "左";
  const row = (target: string, name: string, pos: string, oem = "", alternate = ""): Part =>
    ({ target: right ? passengerRef(target) : target, name: side + name, pos, oem, alternate, successor: null, eur: undefined });
  const outside = parts.filter(p => doorExterior(p.target) && leftExterior(p.target) !== right && has.has(p.target));
  const { cabin, doorAudio, keyless } = fit;
  const spyder = fit.version === "spyder", alcantara = cabin.layout === "gts";
  const leather = cabin.upholstery === "leather", pack = cabin.layout === "package";
  const base = fit.blade === "008" && !leather && !alcantara && !pack && !spyder;
  const formed = spyder || alcantara || fit.slush;
  const figure = "808-" + (spyder ? (alcantara || leather ? "010" : "000") :
    alcantara ? "070" : leather ? formed ? "015" : "010" :
    pack ? formed ? "006" : "001" : formed ? "005" : "000");
  const sound = doorAudio === "680" ? 1 : doorAudio === "682" ? 2 : 0;
  const start = alcantara || spyder && leather ? keyless ? 33 : 27 : leather ? keyless ? 15 : 3 : keyless ? base ? 18 : 12 : 0;
  const variant = spyder && !alcantara && !leather && !sound ? 62 : start + sound;
  const panel = (base ? "981" : "991") + ".555." + (formed ? (right ? "204" : "203") : (right ? "904" : "903")) + "." + String(variant).padStart(2,"0");
  const finish = alcantara ? "真皮 / Alcantara" : leather ? "真皮" : pack ? "双色真皮套装" : fit.slush ? "凝塑" : "人造革";
  const actuator = (right ? "991.555.522." : "991.555.521.") +
    (spyder ? "06 N13" : alcantara ? "02 V08" : fit.year < 2013 ? "00 V08" : "01 V08");
  const hinge = right ? "991.531.320.00" : "991.531.319.00";
  const leatherGrip = spyder || alcantara || leather || pack && !formed;
  const grip = spyder || (right && !leatherGrip && cabin.code === "DK4") ? "03" : alcantara ? "01" : "00";
  const front = side + "前门";
  return [
    ...outside,
    row(leftDoorPanel, "车门饰板 · " + finish, figure + " · 1", panel),
    row(strip, "门上装饰条", figure, "", "随车门饰板总成"),
    ...(spyder ? [
      row(release, "车门内开拉带", figure + " · 2", actuator),
      row(hardware + "loopTrim", "门拉带饰盖", figure + " · 3", right ? "991.555.590.00 5Q0" : "991.555.589.00 5Q0"),
      row(hardware + "loopCap", "门拉带端盖", figure + " · 14", "991.555.579.00 5Q0"),
    ] : [
      row(release, "车门内开手柄", figure + " · 3", actuator),
      row(hardware + "releaseCap", "车门内开机构盖板", figure + " · 10", alcantara ?
        (right ? "7PP.837.248 1E0" : "7PP.837.247 1E0") : (right ? "970.555.524.00 1E0" : "970.555.523.01 1E0")),
    ]),
    row(pull, "门拉手", figure + (spyder ? " · 5" : " · 4"),
      (leatherGrip ? "991" : "981") + (right ? ".555.534." : ".555.533.") + grip),
    ...(!spyder && doorAudio === "680" ? [row(hardware + "bose", "门 BOSE 扬声器标牌", figure + " · 7", "7PP.945.699")] : []),
    row(cover, "门前护盖板", figure + (spyder ? " · 7" : " · 9"), (right ? "991.555.722." : "991.555.721.") + (formed ? "02" : "00")),
    row(hardware + "airbag", "门安全气囊盖板", figure + (spyder ? " · 8" : " · 11"), (right ? "991.555.684." : "991.555.683.") + (formed ? "01" : "00")),
    ...(!spyder && doorAudio === "682" ? [row(hardware + "frame", "门柏林之声扬声器装饰框", figure + " · 15", right ? "991.555.582.00" : "991.555.581.00")] : []),
    right ? row(controls, "门副驾车窗开关", "903-005 · 12", spyder ? "958.959.855" : "7PP.959.855.B") :
      row(controls, "门驾驶侧车窗及后视镜开关", "903-005 · 11", "991.613.155.00"),
    spyder ? row(lamp, "门下照明件", front) :
      row(lamp, "门下反光器", figure + " · 6", "1K0.947.419.A"),
    row(hardware + "upper", "门上铰链", "804-000 · 2", hinge),
    row(hardware + "lower", "门下铰链", "804-000 · 2", hinge),
    row(hardware + "check", "车门限位器", "804-000 · 4", "991.537.151.00"),
    row(hardware + "striker", "车门锁扣", "804-000 · 10", "3C0.837.767.A"),
    row(hardware + "lock", "车门锁", "804-000 · 14", "", "按防盗及中控锁配置匹配"),
    row(hardware + "seal", "车门内密封条", "804-010 · 4", "981.537.075.00"),
    row(hardware + "scraper", "侧窗内压条", "804-010 · 2", right ? "981.537.378.02" : "981.537.377.02"),
  ].filter(p => p.target.startsWith(hardware) || has.has(p.target));
}

export const hingeRef = (ref:string) => /^Cabin__liner__981__doorHinge_(upper|lower)__([LR])$/.exec(ref);

export function doorFragment(ref:string) {
  if(!ref.startsWith("Cabin__"))return;
  const hinge=hingeRef(ref);
  if(hinge)return (hinge[2]==="R"?passengerHardware:hardware)+hinge[1];
  const passenger=passengerOwner(ref);
  return passenger ? passengerRef(passenger) : owner(ref);
}

// Only the original V19 seed pairs can be superseded by a configured assembly.
const doorSeeds = new Map<string,string>();
for(const right of [false,true]){
  const base=right?passengerTrim:trim;
  const panel=right?"981-98155590400":"981-98155590300";
  for(const id of ["043__01","054__01","064__corrected__part_002","064__corrected__part_006"])
    doorSeeds.set(base+"interior_"+id,panel);
  doorSeeds.set(right?source+"004":trim+"hq_body_116_T__from_part_004__mirrored",panel);
  const mechanism=right?"981-99155552206":"981-99155552106";
  for(const [l,r,sku] of [["003","021",mechanism],["006","053",right?"981-99155559000":"981-99155558900"],
      ["012","089","981-99155557900"],["013","096",mechanism]])
    doorSeeds.set(right?source+r:trim+"interior_009__01__part_"+l,sku);
  for(const which of ["upper","lower"])
    doorSeeds.set("Cabin__liner__981__doorHinge_"+which+(right?"__R":"__L"),right?"981-99153132000":"981-99153131900");
}
export const stockDoor=(ref:string,skus:readonly string[])=>skus.length===1 && doorSeeds.get(ref)===skus[0];

// Some V19 door components were exported under the dashboard source.
export function dashboardDoorFragment(ref: string) {
  return ref.startsWith(source) && !!(owner(ref) || passengerOwner(ref));
}

export const legacyStriker = (ref: string) => /^Cabin__liner__981__doorStriker__[LR]$/.test(ref);
const lens = "interior_090__01";
const lensParts = new Set(["interior_048__01", lens, "interior_164__01", "interior_064__corrected__part_007"]);
export function doorLensOwner(ref: string) {
  if (ref === lamp || ref === passengerLamp) return ref;
  if (ref.startsWith(trim) && lensParts.has(ref.slice(trim.length))) return lamp;
  if (ref.startsWith(passengerTrim) && lensParts.has(ref.slice(passengerTrim.length))) return passengerLamp;
}

function owner(name: string) {
  if (leftExterior(name) || name === lamp) return name;
  const fragment = /^Cabin__dashboard__Source__hq_body_116_T__part_(\d+)$/.exec(name)?.[1];
  if (fragment) {
    if (/^(047|055|063|099|102|121|122)$/.test(fragment)) return controls;
    if (fragment === "090") return release;
    if (fragment === "045") return cover;
    if (fragment === "061") return leftDoorPanel;
  }
  if (!name.startsWith(trim)) return;
  const id = name.slice(trim.length);
  if (id === "interior_009__01__part_029") return leftDoorPanel;
  if (id === "interior_009__01__part_030") return hardware + "scraper";
  if ([leftDoorPanel,pull,strip,release,cover,controls].includes(name)) return name;
  if (lensParts.has(id)) return lamp;
  if (/^interior_(039|086__01__part_008|009__01__part_(005|007|015|024|025|027|028|034|035))/.test(id)) return controls;
  if (id === "interior_009__01__part_013") return hardware + "loopTrim";
  if (id === "interior_009__01__part_006") return hardware + "loopCap";
  if (/^interior_009__01__part_(003|012)$/.test(id)) return release;
  // Only verified door pieces rotate. GT7 also put the dash end cap, vents
  // and sill switches under leftDoorTrim; an unknown fragment stays on the body.
  if (/^interior_(013|043|044|054)__01$/.test(id) ||
      /^interior_064__corrected__part_(002|003|005|006|009|010|011)$/.test(id) ||
      /^interior_009__01__part_(019|031|032)$/.test(id) ||
      id === "hq_body_116_T__from_part_004__mirrored") return leftDoorPanel;
}

function doorFinish(m: THREE.Mesh, closed: THREE.Matrix4, right: boolean) {
  const name = right ? m.name.replace(passengerTrim,trim) : m.name;
  const part = m.userData.part;
  const reflector = name === trim + lens;
  const strap = name === release;
  const airbag = part === "airbag", bose = part === "bose", burm = part === "burmester";
  const audio = bose || burm, badge = airbag || audio;
  const insert = name === trim + "interior_054__01";
  const upper = name === leftDoorPanel, grip = name === pull || m.name === passengerPull;
  const edge = name === grille || name === source + "046" || name === passengerCover || name === cover || part === "rail" && !name.endsWith("_rubber");
  if (!reflector && !strap && !badge && !insert && !upper && !grip && !edge && part !== "pocket" && name !== trim + "interior_064__corrected__part_002") return;
  const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
  const saved = mats.map(mat => ({ color:mat.color.clone(), map:mat.map, roughness:mat.roughness, metalness:mat.metalness }));
  const p = m.geometry.attributes.position, v = new THREE.Vector3();
  const uv = new THREE.BufferAttribute(new Float32Array(p.count*2),2);
  for (let i=0; i<p.count; i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(closed).multiplyScalar(1000);
    if (reflector) uv.setXY(i,v.z/32,(.84*v.y-.55*v.x)/32);
    else if (strap) uv.setXY(i,v.z/22,v.y/22);
    else if (airbag) uv.setXY(i,(705-v.x)/72,(786-v.y)/112);
    else if (audio) uv.setXY(i,.5+(v.z-(bose ? 326 : 325))/(bose ? 60 : 94),
      .5-(v.y-391+.09*(v.z-(bose ? 326 : 325)))/(bose ? 13 : 17));
    else if (upper) uv.setXY(i,v.z/92,(v.y+.03*v.z-708)/400);
    else uv.setXY(i,v.z/70,(v.y+.35*v.x)/70);
    if (right && badge) uv.setX(i,1-uv.getX(i));
  }
  m.geometry.setAttribute("uv2",uv);
  const canvas = document.createElement("canvas");
  canvas.width = badge ? 512 : 256;
  canvas.height = audio ? 112 : badge ? 768 : 256;
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.channel = 2;
  map.anisotropy = 4;
  if (!badge) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  mats[0].addEventListener("dispose",()=>map.dispose());
  let key = "";
  return (active: boolean, fit: FrontFit) => {
    if (reflector && fit.version === "spyder") active = false;
    if (!active && !key) return;
    const { cabin } = fit;
    const suede = cabin.layout === "gts" && (insert || grip) || fit.version === "spyder" && grip;
    const leather = cabin.upholstery !== "leatherette" || cabin.layout === "package" && grip;
    const contrast = cabin.layout === "package" ? grip : cabin.layout === "two-tone" && !(upper || airbag || edge);
    const color = strap ? "#cc1024" : contrast ? cabin.secondaryHex : cabin.primaryHex;
    const style = strap ? "webbing" : suede ? "suede" : leather ? "hide" : fit.slush ? "slush" : "vinyl";
    const next = reflector ? "reflector" : strap ? style : style + color + cabin.code;
    if (active && next !== key) {
      const c = canvas.getContext("2d")!;
      c.save();
      c.fillStyle = audio ? bose ? "#191a1c" : "#dad9d7" : color;
      c.fillRect(0,0,canvas.width,canvas.height);
      if (reflector) {
        c.fillStyle = "#63060c"; c.fillRect(0,0,256,256);
        for (let y=0;y<=256;y+=8) for (let x=(y%16 ? -8 : 0);x<=256;x+=16) {
          c.fillStyle = "#bb101b";
          c.beginPath(); c.moveTo(x-7,y); c.lineTo(x,y-7); c.lineTo(x+7,y); c.lineTo(x,y+7); c.fill();
          c.fillStyle = "#f64539";
          c.beginPath(); c.moveTo(x-6,y); c.lineTo(x,y-6); c.lineTo(x,y+2); c.fill();
        }
      } else if (badge) {
        c.textAlign = "center";
        c.textBaseline = "middle";
        if (airbag) {
          c.font = "600 43px Arial, sans-serif";
          c.letterSpacing = "5px";
          c.fillStyle = "#00000094";
          c.fillText("AIRBAG",253,456);
          c.fillStyle = "#ffffff66";
          c.fillText("AIRBAG",255,460);
        } else {
          c.strokeStyle = "#a9aaab"; c.lineWidth = 6; c.strokeRect(3,3,506,106);
          if (bose) {
            c.fillStyle = "#e9eaeb";
            c.font = "italic 1000 88px Arial, sans-serif";
            c.translate(255,61); c.scale(1.66,1);
            c.fillText("BOSE",0,0);
            c.fillRect(-130,-32,55,7); c.fillRect(75,22,55,7);
          } else {
            c.fillStyle = "#262627";
            c.lineWidth = 2; c.strokeStyle="#333"; c.font = "italic 102px 'Snell Roundhand', cursive";
            c.strokeText("Burmester",255,59,463); c.fillText("Burmester",255,59,463);
          }
        }
      } else {
        if (strap) {
          c.strokeStyle = "#ffffff28";
          c.lineWidth = 1.5; c.beginPath();
          for (let i=-256; i<256; i+=8) { c.moveTo(i,0); c.lineTo(i+256,256); }
          c.stroke();
        }
        let seed = 981;
        const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
        const count = suede ? 16000 : leather && !strap ? 5100 : 8250;
        for (let i=0;i<count;i++) {
          c.fillStyle = i%2 ? "#00000025" : suede ? "#ffffff18" : "#ffffff0c";
          c.fillRect(random()*256,random()*256,suede ? .65 : leather ? 1.8 : 1,suede ? 3 : 1.25);
        }
        if (leather && upper) {
          c.lineWidth=1.1; c.strokeStyle = cabin.stitchHex;
          c.setLineDash([9,7]); c.beginPath(); c.moveTo(0,7); c.lineTo(256,7); c.stroke();
        }
      }
      c.restore(); map.needsUpdate = true;
    }
    key = active ? next : "";
    mats.forEach((mat,i)=>{
      const old = mat.map, orig = saved[i];
      mat.map = active ? map : orig.map;
      if (active) mat.color.setHex(0xffffff); else mat.color.copy(orig.color);
      mat.roughness = !active ? orig.roughness : reflector ? .24 : audio ? .35 : strap ? .82 : suede ? .97 : leather ? .49 : .72;
      mat.metalness = !active ? orig.metalness : audio ? .34 : 0;
      if (old !== mat.map) mat.needsUpdate = true;
    });
  };
}

function doorSurface(m: THREE.Mesh, atlas: { switches?: THREE.CanvasTexture }, closed: THREE.Matrix4, right: boolean) {
  const passenger = m.name === passengerControls;
  const buttons = passenger || m.name === controls || m.name === trim + "interior_009__01__part_024";
  const speaker = m.name === (right ? passengerTrim : trim) + "interior_043__01";
  if (!buttons && !speaker) return doorFinish(m,closed,right);
  const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
  const initial = mats.map(({ color, roughness, metalness, map }) => ({ color: color.clone(), roughness, metalness, map }));
  let texture: THREE.CanvasTexture | undefined;
  function pattern() {
    const pos = m.geometry.attributes.position, p = new THREE.Vector3();
    const uv = new THREE.BufferAttribute(new Float32Array(pos.count*2),2);
    for (let i=0; i<pos.count; i++) {
      p.fromBufferAttribute(pos,i).applyMatrix4(closed).multiplyScalar(1000);
      if (buttons) uv.setXY(i,(p.z-232)/128,(p.x-632)/128);
      else {
        // Unwrap around the rolled leading edge rather than stretching the grille through the fold.
        const along = p.z + Math.max(0, p.x-695);
        uv.setXY(i,along/3.15,p.y/3.15);
      }
    }
    m.geometry.setAttribute("uv2",uv);
    if (buttons && atlas.switches) return atlas.switches;
    const tile = document.createElement("canvas");
    tile.width = tile.height = buttons ? 1024 : 64;
    const ctx = tile.getContext("2d")!;
    ctx.fillStyle = buttons ? "#1f2124" : "#ffffff";
    ctx.fillRect(0,0,tile.width,tile.height);
    if (buttons) {
      ctx.scale(8,8);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = .72;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      // The two window rockers have mirrored legends on their forward pads.
      for (const [x,z,side] of passenger ? [[675,278,-1]] : [[678,265.6,1],[659.8,267.3,-1]]) {
        ctx.save();
        ctx.transform(0,-side,1,0,z-232,x-632);
        ctx.lineWidth = .38;
        ctx.beginPath();
        ctx.moveTo(-3.45,-2.23);
        ctx.lineTo(-3.45,2.13);
        ctx.quadraticCurveTo(.45,2.45,3.45,.04);
        ctx.lineTo(3.45,-2.23);
        ctx.closePath(); ctx.stroke();
        ctx.fillStyle = "#eeeeec";
        ctx.beginPath();
        ctx.moveTo(-2.93,1.53);
        ctx.quadraticCurveTo(.38,1.75,2.72,.06);
        ctx.lineTo(-2.93,.06);
        ctx.fill();
        ctx.fillStyle = "#28282a";
        ctx.beginPath(); ctx.arc(-.58,.5,.56,0,Math.PI*2); ctx.fill();
        ctx.fillStyle = "#eeeeec";
        ctx.beginPath();
        ctx.moveTo(-1.41,-.26); ctx.lineTo(.24,-.26); ctx.lineTo(-.58,-1.14);
        ctx.fill();
        ctx.restore();
      }
      if (!passenger) {
        // Left selector has its own illuminated lens. Paint its opposite and the joystick on the actual faces.
        ctx.save();
        ctx.translate(66.7,44.8);
        ctx.scale(.80,.73);
        ctx.lineWidth = .55;
        ctx.beginPath();
        ctx.moveTo(-2.5,-3.5); ctx.lineTo(2.5,-3.5);
        ctx.quadraticCurveTo(4,3.5,.5,4.1);
        ctx.quadraticCurveTo(-2.5,4.1,-2.5,-3.5);
        ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-1.8,-4.8); ctx.lineTo(1.8,-4.8); ctx.stroke();
        ctx.restore();
        for (let i=0; i<4; i++) {
          ctx.save();
          ctx.translate(84.5,36);
          ctx.rotate(i*Math.PI/2);
          ctx.lineWidth = .4;
          ctx.beginPath(); ctx.moveTo(-1.35,3.7); ctx.lineTo(0,5.75); ctx.lineTo(1.35,3.7);
          ctx.closePath(); ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      for (const [x,y] of [[16,16],[48,48]]) {
        ctx.fillStyle = "#24252a";
        ctx.beginPath(); ctx.arc(x,y,13,0,Math.PI*2); ctx.fill();
        ctx.strokeStyle = "#a1a3a6"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x,y,14,.2,2.9); ctx.stroke();
      }
    }
    const map = new THREE.CanvasTexture(tile);
    if (buttons) {
      map.colorSpace = THREE.SRGBColorSpace;
      atlas.switches = map;
    }
    map.channel = 2;
    map.flipY = false;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    mats[0].addEventListener("dispose", () => {
      if (atlas.switches === map) atlas.switches = undefined;
      map.dispose();
    });
    return map;
  }
  let applied = false;
  return (active: boolean, fit: FrontFit) => {
    active = active || buttons;
    if (!active && !applied) return;
    applied = active;
    mats.forEach((material,i) => {
      const previous = material.map;
      if (active) {
        material.map = texture ??= pattern();
        material.color.setHex(buttons ? 0xffffff : fit.doorAudio === "682" ? 0x8b8b90 : 0x464749);
        material.roughness = .62;
      } else {
        const base = initial[i];
        material.color.copy(base.color);
        material.roughness = base.roughness;
        material.metalness = base.metalness;
        material.map = base.map;
      }
      if (previous !== material.map) material.needsUpdate = true;
    });
  };
}

// World metres, Y up. Provisional opening, not a published factory stop angle.
const pivot = new THREE.Vector3(.840, 0, .610);
const opening = THREE.MathUtils.degToRad(65);

export function fitDoorDetails(root: THREE.Object3D, details: THREE.Group) {
  // Only mirror the supplemental hardware. V19 already has a passenger trim and single rocker.
  const right = new THREE.Group();
  right.scale.x = -1;
  for (const obj of details.children) {
    if (!(obj instanceof THREE.Mesh) || obj.userData.part === "rail") continue;
    const copy = obj.clone(false);
    copy.name = obj.name.replace(hardware,passengerHardware);
    copy.material = obj.material.clone();
    if (["airbag","bose","burmester"].includes(obj.userData.part)) copy.geometry = obj.geometry.clone();
    right.add(copy);
  }
  details.add(right);
  // V19 left pocket returns share the right profiles (003 and 010).
  root.updateWorldMatrix(true,true);
  const lip = trim + "interior_064__corrected__part_";
  for (const [left, right, name] of [["003","003","pocketLip"],["011","010","pocketEnd"]]) {
    if (root.getObjectByName(lip + left)) continue;
    const source = root.getObjectByName(lip.replace("leftDoorTrim","rightDoorTrim") + right);
    if (!(source instanceof THREE.Mesh)) continue;
    const mesh = new THREE.Mesh(source.geometry.clone(), new THREE.MeshStandardMaterial({
      color: 0x252629, roughness: .63, side: THREE.DoubleSide
    }));
    mesh.name = hardware + name;
    mesh.userData.part = "pocket";
    mesh.applyMatrix4(new THREE.Matrix4().makeScale(-1,1,1).multiply(source.matrixWorld));
    details.add(mesh);
  }
}

export function prepareDoors(root: THREE.Object3D, details: THREE.Group) {
  root.updateWorldMatrix(true,true);
  details.applyMatrix4(root.matrixWorld.clone().invert());
  root.add(details);
  root.updateWorldMatrix(true,true);
  const moving: THREE.Mesh[] = [];
  const atlases = [{},{}];
  const reflect = new THREE.Matrix4().makeScale(-1,1,1);
  const paint = root.getObjectByName(skin) as THREE.Mesh | undefined;
  const passengerPaint = root.getObjectByName(passengerSkin) as THREE.Mesh | undefined;
  root.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return;
    const d = m.userData;
    const passengerPart = passengerOwner(m.name);
    const exterior = doorExterior(m.name);
    const right = !!passengerPart || m.name.startsWith(passengerHardware) || (exterior && !leftExterior(m.name));
    const prefix = right ? passengerHardware : hardware;
    const side = right ? "R" : "L";
    if (/^Exterior__other__981__doorAperturePaint__[LR]__Car_Paint$/.test(m.name)) d.doorRetired = true;
    const doorTrim = right ? passengerTrim : trim;
    // V19 090 and 164 coincide. Keep the saved lamp key, not the overlapping liner shell.
    if (legacyStriker(m.name) || hingeRef(m.name) ||
        ((m.name === (right ? passengerLamp : lamp) || m.name === doorTrim + "interior_164__01") &&
          root.getObjectByName(doorTrim + lens))) d.replacedDoorMesh = true;
    if (m.name.startsWith(hardware)) {
      if (d.part === "upper" || d.part === "lower") {
        // The original liner key remains the pick target outside the door tab.
        d.hingeRef = "Cabin__liner__981__doorHinge_" + d.part + "__" + side;
        if (m.name === prefix + d.part) d.garagePartName = d.hingeRef;
      }
      d.doorDetail = true;
      d.door981 = d.part === "return" ? skin : d.part === "pocket" ? leftDoorPanel :
        d.part === "lever" ? release : d.part === "rail" ? cover : d.part === "burmester" ? hardware + "frame" :
        d.part === "jamb" ? undefined : hardware + d.part;
      const body = right ? passengerPaint : paint;
      if (d.paint && body) d.doorPaint = () => {
        const material = Array.isArray(body.material) ? body.material[0] : body.material;
        if (material instanceof THREE.MeshStandardMaterial) m.material.color.copy(material.color);
      };
    } else d.door981 = exterior ? m.name : passengerPart ?? owner(m.name);
    if (right && d.door981 && !exterior) d.door981 = passengerRef(d.door981);
    if (m.name === trim + "interior_009__01__part_030") d.doorRetired = true;
    const layer = right ? rightOffset : 0;
    if (d.door981?.startsWith(right ? passengerTrim : trim) || d.door981 === (right ? passengerLamp : lamp))
      m.layers.enable(doorTrimLayer + layer);
    if (d.door981 === (right ? passengerCover : cover)) m.layers.enable(doorCoverLayer + layer);
    if (d.door981?.startsWith("Exterior__")) m.layers.enable(doorOuterLayer + layer);
    // Keep the original GT7 recess in both variants.
    if (d.door981 === (right ? passengerRelease : release) &&
        m.name !== (right ? source + "021" : trim + "interior_009__01__part_003")) {
      d.spyderOnly = d.part !== "lever";
    }
    if (d.door981) {
      // Saving the vehicle can replace the reviewed materials while the door is open.
      const closed = m.matrixWorld.clone();
      if (right) closed.premultiply(reflect);
      const atlas = atlases[Number(right)];
      let bound = m.material, finish = doorSurface(m,atlas,closed,right);
      if (finish || d.spyderOnly) d.finish981 = (visible: boolean, fit: FrontFit) => {
        if (!visible && d.spyderOnly) m.visible = false;
        if (bound !== m.material) {
          bound = m.material;
          finish = doorSurface(m,atlas,closed,right);
        }
        finish?.(visible,fit);
      };
    }
    if (!right && d.door981 && !d.fixed) moving.push(m);
  });
  // The eye stays pinned to the pillar. Only the guide is rigidly attached to the door.
  const rod = details.getObjectByName(hardware + "check_arm") as THREE.Mesh;
  moving.push(rod);
  const pin = new THREE.Vector3().fromArray(rod.userData.anchor);
  const guide = new THREE.Vector3().fromArray(rod.userData.guide);
  const neutral = Math.atan2(guide.x-pin.x,guide.z-pin.z);
  const direction = new THREE.Vector3();
  const aim = new THREE.Matrix4(), fromPin = new THREE.Matrix4().makeTranslation(-pin.x,-pin.y,-pin.z);
  let phase = 0, last = 0;
  const turn = new THREE.Matrix4(), offset = new THREE.Matrix4().makeTranslation(-pivot.x,0,-pivot.z);
  const rest = new Map<THREE.Mesh, { local: THREE.Matrix4; world: THREE.Matrix4; inverse: THREE.Matrix4; auto: boolean }>();
  return (open: boolean, time: number) => {
    const target = Number(open);
    if (phase === target) { last = 0; return false; }
    if (!rest.size) {
      root.updateWorldMatrix(true,true);
      for (const m of moving) rest.set(m, { local: m.matrix.clone(), world: m.matrixWorld.clone(),
        inverse: m.parent!.matrixWorld.clone().invert(), auto: m.matrixAutoUpdate });
    }
    const step = last ? (time - last) / 800 : 0;
    last = time;
    phase = THREE.MathUtils.clamp(phase + (open ? step : -step), 0, 1);
    turn.makeRotationY(-opening * phase * phase * (3 - 2 * phase)).setPosition(pivot).multiply(offset);
    direction.copy(guide).applyMatrix4(turn).sub(pin);
    aim.makeRotationY(Math.atan2(direction.x,direction.z)-neutral).setPosition(pin).multiply(fromPin);
    for (const [m, pose] of rest) {
      m.matrixAutoUpdate = phase === 0 && pose.auto;
      if (phase === 0) m.matrix.copy(pose.local);
      else m.matrix.multiplyMatrices(pose.inverse,m === rod ? aim : turn).multiply(pose.world);
      m.matrixWorldNeedsUpdate = true;
    }
    if (!phase) rest.clear();
    if (phase === target) last = 0;
    return phase !== target;
  };
}
