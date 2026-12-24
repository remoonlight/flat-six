import { blackSteel, reverseWinding, brakeTube, rotorGeometry, wheelEnd, deck, axisTube, between, bush, cast, install, outline } from "./front-axle-981";
import * as THREE from "three";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ModelOemLink, XrayMeshEntry } from "../api";
import { type FrontFit, suspensionPr, wheelCode, wheels } from "./exterior-981";
import { axleBrace, channelRef, rearParts } from "./rear-981";

export const rearStabilizerUrl = new URL("../assets/rear-stabilizer-981.glb", import.meta.url).href;
export const rearPlateUrl = new URL("../assets/rear-plate-981.glb", import.meta.url).href;
export const rearDiagonalUrl = new URL("../assets/rear-diagonal-981.glb", import.meta.url).href;
export const rearVeeUrl = new URL("../assets/rear-vee-981.glb", import.meta.url).href;
export const rearSideMemberUrl = new URL("../assets/rear-side-member-981.glb", import.meta.url).href;
export const rearCrossmemberUrl = new URL("../assets/rear-crossmember-981.glb", import.meta.url).href;
export const rearLowerUrl = new URL("../assets/rear-lower-981.glb", import.meta.url).href;
export const rearToeUrl = new URL("../assets/rear-toe-981.glb", import.meta.url).href;
export const rearRadiusUrl = new URL("../assets/rear-radius-981.glb", import.meta.url).href;
export const rearCarrierUrl = "pet-981:carrier";

const tip="Exterior__other__718__GEO_Chassis_SUB8";
export const sharedRear = (version:FrontFit["version"]) => [
  { id: "pm-intake", replaced: [channelRef("L"), channelRef("R")],
    meshes: ["Air106__ScoopL", "Air106__ScoopR"] },
  { id: "pm-fuel", replaced: [tip, "Exterior__other__尾排"],
    meshes: [2,3,4,5,7,8].map(i => "tripo_part_" + i + "_205") },
  { id: "pm-suspension", replaced: [axleBrace(true), axleBrace(false), "Exterior__other__981__axlePlate"],
    meshes: ["tripo_part_4_5011", "tripo_part_4_R_5011", "tripo_part_0_5011", ...(version==="spyder"?[]:["tripo_part_3_5011","tripo_part_2_5011"])] },
];
const source:Record<string,string>={
  tripo_part_0:"98111321106",tripo_part_0_R:"98111321206",tripo_part_2:"98111127102",
  tripo_part_2_205:"98111142201",tripo_part_3_205:"98111142101",
  tripo_part_7_205:"98111142201",tripo_part_8_205:"98111142101",
  tripo_part_4_205:"98111136162",tripo_part_5_205:"98111128000",
};

const sportVacuum={
  actuatorL:["左排气阀真空执行器","991.111.381.02",6,23,exhaustActuator],
  actuatorR:["右排气阀真空执行器","991.111.385.01",6,23,exhaustActuator],
  steelLineL:["左消音器真空钢管","981.111.049.01",5,22,exhaustSteelLine],
  steelLineR:["右消音器真空钢管","981.111.049.01",5,22,exhaustSteelLine],
  tee:["运动排气真空三通","06E.133.794",4,4,exhaustVacuumJunction],
  changeover:["运动排气换向阀","7PP.906.270",1,1,changeoverValve],
  holder:["运动排气换向阀支架","981.111.989.00",2,2,changeoverHolder],
  supplyBend:["换向阀成形软管（分配器侧）","9P1.129.487",3,3,()=>valveElbow(true)],
  outletBend:["换向阀成形软管（钢管侧）","9P1.129.487",3,3,()=>valveElbow(false)],
  supplyTube:["分配器至换向阀真空管","900.918.005.40",6,5,supplyTube],
  controlTube:["换向阀至钢管真空管","900.918.005.40",7,6,controlTube],
  distributor:["运动排气真空分配器","928.573.729.05",12,10,vacuumDistributor],
  feed:["运动排气真空钢管（590 mm）","981.111.049.00",8,7,exhaustFeed],
} as const;
type SportVacuum=keyof typeof sportVacuum;

function sportSystem(fit:FrontFit){
  return fit.sportExhaust||fit.version==="spyder"||fit.version==="boxster-sport"&&fit.inlet==="011";
}

export function exhaustVacuumKey(name:string){
  if(!name.startsWith("Exhaust981__"))return;
  const key=name.slice(12) as SportVacuum;
  if(Object.hasOwn(sportVacuum,key))return key;
}

export function exhaustVisible(name:string,fit:FrontFit){
  // pm-fuel only: 202-000's reference mesh duplicates the configured 202-005 node.
  return name !== "tripo_part_6" && (!exhaustVacuumKey(name) || sportSystem(fit));
}

export function isExhaust(id:string,name:string){
  return id==="pm-fuel" && (Object.hasOwn(source,name)||!!exhaustFitting(name)||!!exhaustVacuumKey(name));
}

export function exhaustOwner(name:string,links:readonly ModelOemLink[],removed?:readonly string[]){
  const can=name==="tripo_part_2_205"?"tripo_part_7_205":name==="tripo_part_3_205"?"tripo_part_8_205":null;
  if(!can)return name;
  for(const key of [can,name]){
    const id="mesh:pm-fuel:"+key;
    const item=links.find(l=>l.id===id);
    if(removed?.includes(id)||item&&(item.note||item.skus.length!==1||item.skus[0]!=="981-"+source[key]))return name;
  }
  return can;
}

export function exhaustPart(target:string,fit:FrontFit,sku?:string){
  const key=exhaustFitting(target);
  const spy=fit.version==="spyder",gts=fit.version==="boxster-sport"&&fit.inlet==="011";
  const sport=sportSystem(fit),base=!spy&&!gts&&fit.blade==="008";
  const known=spy||gts||!!fit.blade;
  const row=(pos:number,name:string,oem:string,alternate="",group="202-000")=>({
    target,pos:group+" · "+pos,name,oem,alternate,successor:null,eur:undefined,
  });
  const vacuum=exhaustVacuumKey(target);
  if(vacuum){
    const [name,part,pos,spyPos]=sportVacuum[vacuum];
    const oem=spy&&vacuum==="distributor"?"928.573.727.05":part;
    if(!sport||sku&&sku!=="981-"+oem.replaceAll(".",""))return;
    const group=/^(actuator|steelLine)[LR]$/.test(vacuum)?spy?"202-000":"202-005":"202-015";
    const suffix=vacuum==="distributor"?spy?"（三通）":"（四通）":
      vacuum==="supplyTube"?spy?"（250 mm）":"（225 mm）":
      vacuum==="controlTube"?spy?"（755 mm）":"（600 mm）":"";
    return row(spy?spyPos:pos,name+suffix,oem,"PR XLF",group);
  }
  if(key){
    const [pos,label,part]=fittingSpecs[key];
    const oem=key==="console"&&target.endsWith("R")?"981.111.126.00":
      spy&&key==="upstream"?"9A1.606.181.01":part;
    if(sku&&sku!=="981-"+oem.replaceAll(".",""))return;
    const bracket=spy&&key==="brace";
    return row(bracket?20:pos,(target.endsWith("L")?"左":"右")+label,oem,bracket?"PETKA 图位 21":"");
  }
  if(!Object.hasOwn(source,target)||sku&&sku!=="981-"+source[target])return;
  if(target==="tripo_part_4_205"){
    const part=rearParts(fit,true).find(p=>p.target===tip);
    return part && {...part,target};
  }
  if(target==="tripo_part_0"||target==="tripo_part_0_R"){
    const left=target==="tripo_part_0_R";
    return row(2,(left?"左":"右")+"排气歧管（含催化器）",known?"981.113."+(left?"211":"212")+(base?".05":".06"):"");
  }
  if(target==="tripo_part_2")return row(7,"消音器支架",spy?"981.111.271.04":"981.111.273.02",spy?"PR 480":"PR 250");
  if(target==="tripo_part_5_205"){
    if(!spy&&sport)return row(4,"卡箍","981.111.280.00","PR XLF","202-005");
    if(!known)return row(15,"消音器连接件","","待选 008/009");
    if(base&&!sport&&!fit.japan)return row(15,"消音器连接件","","170/171：987.111.220.00；172、−193：981.111.280.00");
    const sleeve=base&&!sport;
    return row(15,sleeve?"夹紧套":"卡箍",sleeve?"987.111.220.00":"981.111.280.00");
  }
  const left=target==="tripo_part_8_205"||target==="tripo_part_3_205";
  const side=left?"左":"右",digit=left?"1":"2",n=left?10:11;
  const no=(series:string,suffix:string)=>"981.111."+series+digit+"."+suffix;
  if(sport)return row(spy?n:left?2:3,side+"运动消音器",no("92","06"),spy?"PR XLF":"PR XLF · 98-DK123488 / 98-DS104033 起",spy?"202-000":"202-005");
  const regular=no(base?"23":"22",base?"01":"02");
  const alternate="170/171 或 172、193："+regular+"；172、−193、250："+no("42","01");
  return row(n,side+"消音器",known&&fit.japan?regular:"",known?alternate:"待选 008/009");
}

// Model mm: the pan starts at Y=56.3; the highest fitted #8 plate reaches
// Y=88.3 (19"). Keep the power unit rigid and leave the rear frame in place.
const pdkLift = 40;
const powerLayers: Record<string, string> = {
  "pm-engine": "engine", "pm-intake": "intake", "pm-360-000": "oil-cooling",
  "pm-302-000": "driveline", "pm-fuel": "fuel", "pm-suspension": "suspension",
};

// Once per stock PDK scene, before bindAssembly captures the editable pose.
// Intake and exhaust parents have different rotations and scales.
export function placePowertrain981(scene: THREE.Group, id: string, rel: string) {
  const layer = powerLayers[id];
  if (!layer || rel !== "petka-models/merged/" + layer + ".glb") return;
  scene.updateWorldMatrix(true, true);
  const raise = (node: THREE.Object3D) => {
    if (!node.parent) return;
    const inverse = new THREE.Matrix3().setFromMatrix4(node.parent.matrixWorld).invert();
    node.position.add(new THREE.Vector3(0, pdkLift / 1000, 0).applyMatrix3(inverse));
  };
  if (layer === "engine" || layer === "intake" || layer === "oil-cooling") {
    raise(scene);
    return;
  }
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const name = node.name;
    if (layer === "driveline" && (name === "tripo_part_18" || name.startsWith("PDK981__"))) raise(node);
    if (layer === "suspension" && name.startsWith(enginePrefix)) raise(node);
    if (layer === "fuel" && isExhaust(id, name) && name !== "tripo_part_4_205") raise(node);
  });
}

// PET 202-000 #1, tripo_part_6: a common cross tube with two clamped
// sockets and two short risers. Locate the sockets on the silencer stubs.
function tipCollector(oval: boolean, lift: number) {
  const parts: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, tone = .33) {
    g.scale(.001, .001, .001);
    g.deleteAttribute("uv");
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(tone), 3));
    parts.push(g.index ? g : mergeVertices(g));
  }
  // The silencer rises with the gearbox; the bumper outlet stays fixed.
  add(axisTube([0,173+lift,-1903], [76,171+lift,-1903], [
    [-78,25],[-78,28],[-75,29],[-70,29],[-66,27.5],[66,27.5],[70,29],[75,29],[78,28],[78,25]
  ]));
  // Folded saddle spanning the roots of both risers, visible on the donor.
  const saddle = outline([[-18,0],[-4,0],[3,5],[7,9],[27,9],[30,12],[30,22],
    [27,22],[27,13],[5,13],[-5,4],[-18,4]], 1.5);
  add(cast(saddle, 84, .6).rotateY(Math.PI / 2).translate(0,195+lift,-1921), .29);
  for (const side of [-1,1]) {
    const h = (side > 0 ? 171 : 175) + lift;
    const x = 82 * side;
    add(axisTube([x,h,-1903],[x+1,h,-1903],[
      [-10,29],[-10,31],[-9,32],[-7,32],[-6,31],[6,31],[7,32],[9,32],[10,31],[10,29]
    ]), .45);
    for (const dz of [-5,5]) {
      add(new RoundedBoxGeometry(16,13,4,2,1).translate(x,h+35,-1903+dz), .42);
    }
    add(axisTube([x,h+37,-1903],[x,h+37,-1902],[[-11,1],[-11,3],[7,3],[7,5],[11,5],[11,1]]), .22);
    const y = oval ? 166 : 172;
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(side*33,h,-1912), new THREE.Vector3(side*34,h,-1941),
      new THREE.Vector3(side*43,y,-1990), new THREE.Vector3(side*46,y,-2048)
    ]), 28, 26, 48, false);
    const p = tube.attributes.position;
    for (let i=0; i<p.count; i++) {
      const t = THREE.MathUtils.smoothstep(-p.getZ(i), 2008, 2039);
      p.setX(i,side*46+(p.getX(i)-side*46)*(1+t*(oval ? .4 : .1)));
      p.setY(i,y+(p.getY(i)-y)*(1+t*(oval ? -.03 : .1)));
    }
    tube.computeVertexNormals();
    add(tube);
  }
  return parts;
}

export function exhaustFinish(mat:THREE.MeshStandardMaterial,name:string,fit:FrontFit){
  if(exhaustFitting(name)||exhaustVacuumKey(name))return;
  const outlet=name==="tripo_part_4_205";
  const dark=outlet&&!fit.chromeTip&&(fit.version==="spyder"||fit.inlet==="011");
  mat.color.setHex(outlet?0xffffff:name==="tripo_part_2"?0x57595c:0xa39d93);
  mat.map=null;
  mat.vertexColors=outlet;
  mat.metalness=outlet ? .9:.72;
  mat.roughness=outlet?(dark ? .4:.24):.51;
  mat.side=THREE.DoubleSide;
}

export function syncExhaustTip(body:THREE.Object3D,layer:THREE.Object3D,version:FrontFit["version"]){
  const donor=body.getObjectByName(tip),mesh=layer.getObjectByName("tripo_part_4_205");
  if(!(donor instanceof THREE.Mesh)||!(mesh instanceof THREE.Mesh))return;
  if(!donor.geometry.attributes.color||!donor.geometry.index)return;
  if(mesh.userData.tipSource!==donor.geometry.uuid){
    donor.updateWorldMatrix(true,false);
    mesh.updateWorldMatrix(true,false);
    const shell=donor.geometry.clone().applyMatrix4(donor.matrixWorld);
    shell.computeBoundingBox();
    const oval=shell.boundingBox!.max.y-shell.boundingBox!.min.y<.085;
    const geometry=mergeGeometries([shell, ...tipCollector(oval,version==="spyder"?0:pdkLift)]);
    geometry.applyMatrix4(mesh.matrixWorld.clone().invert());
    mesh.geometry.dispose();
    mesh.geometry=geometry;
    mesh.userData.tipSource=donor.geometry.uuid;
  }
  donor.visible=false;
  const old=body.getObjectByName("Exterior__other__尾排");
  if(old)old.visible=false;
}

type XYZ=THREE.Vector3Tuple;
type Shape=THREE.BufferGeometry;

function pipe(points:XYZ[],r:number){
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(path,Math.max(20,points.length*6),r,24);
}

function boxAt(x:number,y:number,z:number,w:number,h:number,d:number){
  return new THREE.BoxGeometry(w,h,d).translate(x,y,z);
}

const flapPivot:XYZ=[481,174,-1824],rodX=460,rodZ=-1866;

function silencerValve(){
  const [x,y,z]=flapPivot;
  const parts:Shape[]=[exhaustEye(x,y,-1852,9,4,16,true),
    between([x,y,z],[x,y,rodZ],4),
    axisTube([x,y,z],[x,y,z-1],[[0,5],[0,13],[13,13],[15,9],[22,9],[24,7],[24,5]])];
  const lever=outline([[-29,-9],[-26,-16],[-18,-17],[6,-6],[8,3],[3,8],[-23,0]],4);
  lever.holes.push(new THREE.Path().absarc(-21,-8,3.8,0,2*Math.PI,true));
  parts.push(cast(lever,4,.4,4).translate(x,y,rodZ+5));
  const mount=outline([[-23,6],[-22,-23],[-12,-29],[12,-29],[22,-23],[23,6],[11,16],[-11,16]],7);
  mount.holes.push(new THREE.Path().absarc(0,0,8,0,2*Math.PI,true));
  parts.push(cast(mount,3,.45,5).rotateX(-Math.PI/2).translate(rodX,219,rodZ));
  for(const dx of [-17,17]){
    const web=outline([[-48,-27],[-34,-33],[-8,-11],[8,-6],[8,0],[-34,0]],5);
    parts.push(cast(web,3,.45,3).rotateY(Math.PI/2).translate(rodX+dx,218,rodZ));
  }
  return parts;
}

const exhaustTee:XYZ=[0,290,-1835];

function exhaustActuator():Finish[]{
  const origin:XYZ=[rodX,166,rodZ];
  const spindle=(profile:Pair[])=>axisTube(origin,[rodX,167,rodZ],profile);
  const can=spindle([[55,6],[55,10],[58,14],[68,22],[72,23],[74,26],[77,26],[78,23.5],
    [100,23.5],[103,22.5],[105,19],[105,11],[107,9],[107,4],[106,0],[65,0],[65,6]]);
  const link=spindle([[5,0],[5,3.6],[12,3.6],[14,2.6],[47,2.6],[49,4.2],[61,4.2],[61,0]]);
  const joint=exhaustEye(...origin,7,3.4,6,true);
  const nipple=spindle([[106,1.6],[106,3.8],[109,3.8],[110,3],[115,3],[116,3.4],[118,3],[118,1.6]]);
  return [[[can,link,joint,nipple],steel],[[spindle([[52,4.2],[52,6],[54,7],[56,7],[56,4.2]])],graphite]];
}

function exhaustSteelLine():Finish[]{
  const [,y,z]=exhaustTee;
  const points:XYZ[]=[[rodX,284,rodZ],[rodX,299,rodZ],[450,310,-1860],[422,311,-1849],
    [367,302,-1835],[288,293,-1828],[240,298,-1824],[201,309,-1821],
    [135,315,-1824],[99,313,-1827],[73,299,-1833],[50,y,z],[14,y,z]];
  const line=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a))),80,3,10);
  return [[[line,exhaustEye(rodX,287,rodZ,4,2.7,10)],steel]];
}

function exhaustVacuumJunction():Finish[]{
  const [,y,z]=exhaustTee;
  const bar=axisTube(exhaustTee,[1,y,z],[[-16,2],[-16,4.5],[-14,5],[-12,4.6],
    [-6,4.6],[-5,5.4],[5,5.4],[6,4.6],[12,4.6],[14,5],[16,4.5],[16,2]]);
  const branch=axisTube(exhaustTee,[0,y,z+1],[[2,2],[2,5],[9,4.5],[12,5],[15,4.5],[15,2]]);
  return [[[bar,branch],rubber]];
}

function feedPath(){
  const [,y,z]=exhaustTee;
  const points:XYZ[]=[[0,y,z+14],[0,292,-1775],[9,306,-1710],[29,325,-1630],[40,339,-1550],
    [45,354,-1460],[47,361,-1370],[47,361,-1260]];
  const curve=()=>new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a)));
  const end=points[points.length-1];
  end[2]+=590-curve().getLength();
  return {curve:curve(),end};
}

function exhaustFeed():Finish[]{
  const [,y,z]=exhaustTee;
  const {curve,end}=feedPath();
  const tube=new THREE.TubeGeometry(curve,72,3,10);
  return [[[tube,exhaustEye(0,y,z+18,4,2.6,10,true),exhaustEye(end[0],end[1],end[2]-5,4,2.5,10,true)],steel]];
}

const valveSeat:XYZ=[60,468,-715];

function changeoverValve():Finish[]{
  const shell=axisTube([0,0,0],[1,0,0],[[0,0],[0,10],[1,11],[28,11],[29,11.6],[32,11.6],[33,11],[36,10],[38,8],[38,0]]);
  const vent=axisTube([0,0,0],[1,0,0],[[-10,0],[-10,7],[-9,7.7],[-8,7.7],[-7.6,7.4],[-1,7.4],[0,6],[0,0]]);
  const barb:Pair[]=[[0,1.4],[0,3.2],[3,3.2],[4,2.5],[8,2.5],[8,2.8],[10,2.5],[12,2.5],[12,2.8],[17,2.1],[17,1.4]];
  const side=cast(outline([[1,-7],[28,-7],[28,7],[1,7]],1),4,.5).translate(0,0,9);
  const lip=cast(outline([[28,-7],[32,-7],[32,7],[28,7]],.8),4.8,.45).translate(0,0,9.2);
  const cap=deck([[0,-7],[32,-7],[32,7],[0,7]],9,5,[],1,.5);
  const guide=cast(outline([[0,-11],[33,-11],[33,-13],[31.4,-13],[31.4,-15],[34,-15],
    [34,-16.5],[0,-16.5],[0,-15],[1.6,-15],[1.6,-13],[0,-13]],.45),14,.2);
  const base=deck([[0,-7],[32,-7],[32,7],[0,7]],-9,5,[],1,.5);
  const socket=pierced([[-7,-5],[7,-5],[7,5],[-7,5]],[[[-5.5,-3.5],[5.5,-3.5],[5.5,3.5],[-5.5,3.5]]],17,2,.3)
    .rotateY(-Math.PI/2).translate(-5,16,0);
  const neck=deck([[3,-6],[10,-6],[10,6],[3,6]],14,13,[],1,.5);
  const ridge=deck([[-11,-1.2],[1,-1.2],[1,1.2],[-11,1.2]],21.6,1.3,[],.5,.2);
  const pins=[-2.6,2.6].map(z=>boxAt(-3,16,z,12,.6,1.9));
  const body=[shell,side,lip,cap,guide,base,neck,ridge,socket,axisTube([37,0,0],[38,0,0],barb),axisTube([33,9,0],[33,10,0],barb)];
  for(const g of [...body,vent,...pins])g.translate(...valveSeat);
  return [[body,0x68737b],[[vent],0x191c25],[pins,0xb28355]];
}

function changeoverHolder():Finish[]{
  const plate=deck([[-9,7],[2,7],[2,-12],[9,-19],[9,-36],[17,-36],[17,-24],
    [24,-24],[24,-36],[31,-36],[31,-14],[31,7],[25,7],[25,1],[20,1],[20,8],
    [-9,14]],-14,1.5,[[10,-5,2.6]],1.4,.25);
  const flange=cast(outline([[31,-13.5],[31,-19],[30,-20],[26,-20],[26,-18.6],
    [29.5,-18.6],[29.5,-13.5]],.65),13,.24).translate(0,0,-27);
  return [[[plate.translate(...valveSeat),flange.translate(...valveSeat)],steel]];
}

function valveElbow(supply:boolean):Finish[]{
  const points:XYZ[]=[[43.5,0,0],[56,0,0],[62,0,1.61],[66.39,0,6],[68,0,12],[68,0,27]];
  const bend=pipe(points,4.8);
  const mouth=exhaustEye(68,0,26,5,2.45,2,true);
  const inlet=axisTube([43.5,0,0],[44.5,0,0],[[0,2.5],[0,4.9],[2,4.9],[2,2.5]]);
  const parts=[bend,mouth,inlet];
  for(const g of parts){
    if(!supply)g.rotateX(Math.PI).rotateZ(Math.PI/2).translate(33,-29,0);
    g.translate(...valveSeat);
  }
  return [[parts,rubber]];
}

function tekalan(points:XYZ[]):Finish[]{
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const tube=new THREE.TubeGeometry(path,points.length*8,2.5,10);
  return [[[tube.translate(...valveSeat)],0x30353c]];
}

function supplyTube(spy:boolean){
  const bend=spy?130.404:116.89;
  return tekalan([[68,0,16],[68,0,32],[63,4,52],[45,7,67],[18,5,70],
    [0,2,bend],[-30,2,bend+4],[-52,2,94],[-70,2,94]]);
}

function controlTube(spy:boolean){
  const offset=spy?223.918:101.345;
  const [x,y,z]=feedPath().end;
  const [a,b,c]=valveSeat;
  return tekalan([[33,39,-16],[33,39,-35],[32,38,-61],[30+offset*.19,26,-107],
    [offset*.55,4,-162],[offset,-25,-242],[offset,-58,-322],[offset*.69,-91,-397],
    [offset*.22,-105,-458],[-9,-107,-487],[x-a,y-b,-504],[x-a,y-b,z-c-10]]);
}

function vacuumDistributor(spy:boolean):Finish[]{
  const [x,y,z]=valveSeat;
  const hub:XYZ=[x-80,y+2,z+94];
  const body=new THREE.SphereGeometry(6.2,16,10).translate(...hub);
  const branches=Array.from({length:spy?3:4},(_,i)=>{
    const a=2*Math.PI*i/(spy?3:4);
    return axisTube(hub,[hub[0]+Math.cos(a),hub[1],hub[2]+Math.sin(a)],
      [[2,2.5],[2,5.7],[6,5.7],[7,5],[14,5],[15,5.5],[17,5.5],[18,5],[20,5],[20,2.5]]);
  });
  return [[[body,...branches],rubber]];
}

function exhaustEye(x:number,y:number,z:number,r:number,h:number,w:number,across=false){
  const edge=Math.min((r-h)*.25,.75),a=w/2;
  const path=[[h,-a],[r-edge,-a],[r,-a+edge],[r,a-edge],[r-edge,a],[h,a],[h,-a]];
  const g=new THREE.LatheGeometry(path.map(([u,v])=>new THREE.Vector2(u,v)),r>25?48:24);
  if(across)g.rotateX(Math.PI/2);
  return g.translate(x,y,z);
}

function exhaustArc(inner:number,outer:number,a:number,b:number,width:number){
  const sh=new THREE.Shape().absarc(0,0,outer-.35,a,b,false).absarc(0,0,inner+.35,b,a,true);
  return cast(sh,width,.35,b-a>5?20:12);
}

function exhaustBand(){
  const parts:Shape[]=[exhaustArc(30,31.8,.16,Math.PI*2-.16,19).translate(494,162,-1638)];
  for(const s of [-1,1]){
    parts.push(exhaustArc(31.6,32.8,.19,Math.PI*2-.19,1.8).translate(494,162,-1638+s*8));
    const tab=outline([[-12,-9],[3,-9],[9,-5],[9,5],[3,9],[-12,9]],3);
    tab.holes.push(new THREE.Path().absarc(0,0,4.8,0,Math.PI*2,true));
    parts.push(cast(tab,2.7,.4,8).rotateX(Math.PI/2).translate(535,162+s*5,-1638),
      exhaustEye(535,162+s*7.5,-1638,7,4.4,2.4));
  }
  return parts;
}

function crossSleeve(){
  const tube=(p:Pair[])=>axisTube([0,254,-1898],[1,254,-1898],p);
  const parts:Shape[]=[tube([[-40,27.1],[-40,28.5],[-37,29.5],[-5,29.5],[-3,30.8],[3,30.8],[5,29.5],
    [37,29.5],[40,28.5],[40,27.1]])];
  for(const x of [-20,20]){
    parts.push(exhaustArc(29.5,32,.18,Math.PI*2-.18,31).rotateY(Math.PI/2).translate(x,254,-1898));
    for(const s of [-1,1]){
      const ear=outline([[-15,0],[15,0],[14,12],[8,20],[-8,20],[-14,12]],7);
      ear.holes.push(new THREE.Path().absarc(0,11,4.7,0,Math.PI*2,true));
      parts.push(cast(ear,3,.4,8).rotateX(-Math.PI/2).translate(x,254+s*5.5,-1927),
        exhaustEye(x,254+s*9,-1938,8,4.3,4));
    }
    parts.push(between([x,241,-1938],[x,267,-1938],4));
  }
  return parts;
}

const fittingSpecs={
  console:[18,"排气歧管托架","981.111.125.00"],
  brace:[22,"排气歧管支架","981.113.313.01"],
  outlet:[3,"歧管出口金属密封垫","982.251.263"],
  head:[4,"排气歧管三孔密封垫","997.111.107.31"],
  screws:[5,"歧管固定螺栓（9 件）","999.073.535.02"],
  nuts:[6,"歧管出口锁紧螺母（2 件）","900.910.003.03"],
  band:[8,"消音器张紧卡圈","981.111.281.02"],
  bolt:[9,"卡圈六角螺栓","900.385.001.01"],
  upstream:[12,"催化器前氧传感器","9A1.606.183.01"],
  downstream:[13,"催化器后氧传感器","9A1.606.193.01"],
} as const;
type Fitting=keyof typeof fittingSpecs;
function exhaustFitting(name:string){
  if(!name.startsWith("Exhaust981__")||!/[LR]$/.test(name))return;
  const key=name.slice(12,-1) as Fitting;
  if(Object.hasOwn(fittingSpecs,key))return key;
}

function exhaustDatum(left:boolean){
  return left?{x:392,c:533,z:-738,end:-1006}:{x:329,c:526,z:-836,end:-1084};
}

const headSeats:Pair[]=[[-32,23],[31,23],[98,26],[165,23],[228,23],[0,-26],[69,-24],[127,-24],[196,-26]];

function exhaustPad(){
  const edge=.2;
  const pad=outline([[-41,31],[39,32],[55,24],[76,27],[84,35],[112,35],[122,27],[141,24],[157,32],
    [237,31],[236,0],[222,-23],[206,-35],[181,-35],[155,-27],[137,-33],[113,-34],[98,-29],
    [83,-34],[59,-33],[41,-27],[15,-35],[-10,-35],[-27,-23],[-40,0]],10);
  for(const u of [0,98,196]){
    pad.holes.push(outline([[u-21,9],[u-14,16],[u+13,16],[u+21,9],[u+21,-8],[u+13,-16],[u-13,-16],[u-21,-9]],9));
  }
  for(const [u,v] of headSeats)pad.holes.push(new THREE.Path().absarc(u,v,4.5+edge,0,2*Math.PI,true));
  for(const u of [49,147])pad.holes.push(outline([[u-6,6],[u+6,6],[u+6,-6],[u-6,-6]],1.5));
  return cast(pad,1.2,edge,7).rotateY(Math.PI/2);
}

// WM 261019: all three port mouths, the gasket and the nine seats share one inclined face.
const portAngle=-Math.PI*66/180;
const portHeight=156;
function onHead(g:Shape,x:number,z:number){
  return g.rotateZ(portAngle).translate(x,portHeight,z);
}

function manifoldSupports(left:boolean){
  const {x,c,z}=exhaustDatum(left);
  const foot=x+58,at=z-208;
  const plate=deck([[x+25,z-26],[x+47,z-26],[x+51,z-53],[x+46,z-83],[x+59,z-119],
    [x+58,z-152],[foot+15,z-177],[foot+15,at-13],[foot-15,at-13],[foot-15,at+24],
    [x+26,z-157],[x+26,z-117],[x+31,z-80],[x+25,z-51]],166,3,
    [[x+36,z-38,4.5],[x+43,z-134,4.5],[foot,at,5]],6,.5,5);
  const bend=(g:Shape)=>{
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-43*THREE.MathUtils.smoothstep(z-p.getZ(i),150,192));
    g.computeVertexNormals();
    return g;
  };
  const ear=outline([[0,1],[0,8],[17,8],[23,4],[23,-4],[16,-5],[4,-5]],3);
  const rest=[bend(plate),exhaustEye(foot,123,at,9,5,6),
    cast(ear,3,.4).rotateY(Math.PI/2).translate(x+29,161,z-114)];
  for(const dx of [-13,13]){
    const lip=outline([[-6,0],[39,0],[39,6],[6,6],[-6,3]],3);
    rest.push(bend(cast(lip,2.5,.4).rotateY(Math.PI/2).translate(foot+dx,166,z-179)));
  }
  const toe=c-14;
  const tongue=deck([[foot-11,at-10],[foot+14,at-10],[foot+28,at-3],[toe+10,at-3],[toe+10,at+17],
    [toe-26,at+17],[toe-39,at+10],[foot-11,at+10]],118.5,3,
    [[foot,at,5],[toe,at+7,4.4],[toe-20,at+7,3.4]],6,.4,5);
  const p=tongue.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i);
    const step=THREE.MathUtils.smoothstep(u,foot+12,foot+32)-THREE.MathUtils.smoothstep(u,toe-54,toe-31);
    p.setY(i,p.getY(i)-14*step);
  }
  tongue.computeVertexNormals();
  return {rest,brace:[tongue,exhaustEye(toe,121,at+7,8,4.4,5)]};
}

function oxygenSensor(x:number,z:number,upstream:boolean):Finish[]{
  const at=(profile:Pair[])=>axisTube([x,222,z],[x,223,z],profile);
  const metal=[
    at([[0,7],[0,12],[2,12],[3,9],[13,9],[16,8],[17,9],[20,9],[21,8],[34,8],[37,7],[40,5],[40,3]]),
    new THREE.CylinderGeometry(12.5,12.5,10,6).translate(x,230,z),
    at([[24,7.8],[24,8.6],[26,8.6],[26,7.8]]),
    at([[30,7.8],[30,8.6],[32,8.6],[32,7.8]])
  ];
  return [[metal,steel],[[at([[39,3],[39,5],[43,5],[46,4],[49,4],[49,2]])],rubber],
    [[between([x,270,z],[x,276,z],2.9)],upstream?0x426c50:0x73767a]];
}

function exhaustHardware(left:boolean):Record<Fitting,Finish[]>{
  const {x,c,z,end}=exhaustDatum(left);
  const star=outline(Array.from({length:12},(_,i):Pair=>{
    const r=i%2?4.7:6.9;
    return [r*Math.cos(i*Math.PI/6),r*Math.sin(i*Math.PI/6)];
  }),1.1);
  const head=[onHead(exhaustPad().translate(-5.6,0,0),x,z)];
  const {rest,brace}=manifoldSupports(left);
  const screws:Shape[]=[],nuts:Shape[]=[];
  for(const [u,v] of headSeats){
    screws.push(onHead(between([-16,v,-u],[5,v,-u],3.9),x,z),
      onHead(eyeX(6,v,-u,8,3.5,2),x,z),
      onHead(cast(star,6,.3).rotateY(Math.PI/2).translate(10,v,-u),x,z));
  }
  const hex=outline(Array.from({length:6},(_,i):Pair=>[7.5*Math.cos(i*Math.PI/3),7.5*Math.sin(i*Math.PI/3)]),.7);
  hex.holes.push(new THREE.Path().absarc(0,0,4.55,0,Math.PI*2,true));
  for(const dx of [-40,40]){
    const at=c+dx;
    if(!left)nuts.push(between([at,164,end+3],[at,164,end-23],3.9),between([at,164,end+3.8],[at,164,end+6],6));
    nuts.push(cast(hex,7,.35,8).translate(at,164,end-17.75),
      bush(at,164,end-13.5,8,4,1.5,true));
  }
  const band=exhaustBand();
  const bolt=[between([535,150,-1638],[535,170,-1638],3.9),
    new THREE.CylinderGeometry(7.5,7.5,6,6).translate(535,173,-1638)];
  const hardware:Record<Fitting,Finish[]>={
    console:[[rest,steel]],brace:[[brace,steel]],
    head:[[head,iron]],outlet:[[[flange(c,164,end-4.5,1.4,.2)],iron]],
    screws:[[screws,steel]],nuts:[[nuts,steel]],band:[[band,steel]],bolt:[[bolt,iron]],
    upstream:oxygenSensor(c,z-40,true),downstream:oxygenSensor(c,end+36,false),
  };
  if(!left){
    const seat=(keys:Fitting[],from:XYZ,to:XYZ,tilt=0,turn=0)=>{
      for(const key of keys)for(const [parts] of hardware[key])for(const g of parts)
        g.translate(-from[0],-from[1],-from[2]).rotateX(tilt).rotateZ(turn).translate(...to);
    };
    seat(["head","screws","console","brace"],[x,portHeight,z],[x,112,z]);
    seat(["outlet","nuts"],[c,164,end-4.5],[c,121,end],Math.PI/4);
    seat(["upstream"],[c,222,z-40],[501,139,-1013]);
    seat(["downstream"],[c,222,end+36],[514,292,-1308],0,-Math.PI/2);
    seat(["band","bolt"],[494,162,-1638],[496,165,-1686]);
  }
  return hardware;
}

function prepareExhaustHardware(root:THREE.Object3D,spy:boolean){
  const attach=(key:string,parts:Finish[],right:boolean)=>{
    const mesh=new THREE.Mesh();
    mesh.name="Exhaust981__"+key;
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    installRear(mesh,parts,right,mesh.matrixWorld);
    return mesh;
  };
  for(const left of [false,true]){
    for(const [key,parts] of Object.entries(exhaustHardware(left)))
      attach(key+(left?"L":"R"),parts,!left);
  }
  return (Object.keys(sportVacuum) as SportVacuum[]).map(key=>{
    const build=sportVacuum[key][4];
    const mesh=attach(key,build(spy),key.endsWith("R"));
    const basis=mesh.matrixWorld.clone();
    const refit=key==="controlTube"||key==="supplyTube"||key==="distributor"
      ? (manual:boolean)=>installRear(mesh,build(manual),false,basis) : undefined;
    return {mesh,refit};
  });
}

function flange(x:number,y:number,z:number,width=7.6,edge=1){
  const sh=outline([[-49,-16],[-24,-34],[21,-34],[49,-16],[49,16],[24,34],[-21,34],[-49,16]],13);
  for(const [p,r] of [[0,27],[-40,4.5],[40,4.5]])sh.holes.push(new THREE.Path().absarc(p,0,r+edge,0,2*Math.PI,true));
  return cast(sh,width,edge,8).translate(x,y,z);
}

function mufflerCarrier(manual:boolean){
  const mount=manual?4.4:5.4;
  const parts:Shape[]=[];
  const frame=outline([[-108,72],[108,72],[102,26],[88,-60],[26,-66],[15,-77],[-15,-77],[-26,-66],[-88,-60],[-102,26]],8);
  const opening=new THREE.Path();
  for(let i=4;i>0;i--)opening.absarc(0,0,39.7,i*Math.PI/2,(i-1)*Math.PI/2,true);
  frame.holes.push(opening);
  const stay=(a:Pair,b:Pair,w:number,d:number)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
    const rib=outline([[0,-w],[l,-w],[l,w],[0,w]],w);
    parts.push(cast(rib,d,.8,3).rotateZ(Math.atan2(dy,dx)).translate(a[0],213+a[1],-1830-d/2));
  };
  for(const s of [-1,1]){
    for(const loop of [
      [[6,48],[43,44],[57,62],[6,62]],
      [[76,42],[86,60],[96,60],[91,18],[79,17]],
      [[78,7],[89,8],[80,-36],[69,-24]],
      [[65,5],[56,-12],[47,-12],[47,12],[53,14]],
      [[6,-47],[43,-42],[57,-52],[6,-55]]
    ])frame.holes.push(outline(loop.map(([x,y])=>[s*x,y]),4));
    for(const [x,y,depth] of [[65,28,s>0?1787:1806],[57,-27,s>0?1811:1795]]){
      frame.holes.push(new THREE.Path().absarc(s*x,y,mount+.7,0,2*Math.PI,true));
      parts.push(exhaustEye(s*x,213+y,-(1844+depth)/2,11,mount,1844-depth,true));
    }
    stay([s*6,45],[s*60,33],2.5,10);
    stay([s*42,11],[s*54,-22],2.7,11);
    stay([s*74,31],[s*89,66],3.2,13);
    stay([s*71,22],[s*86,1],3,12);
    stay([s*89,1],[s*64,-23],3,12);
    stay([s*50,-35],[s*16,-59],2.8,13);
    stay([s*65,-35],[s*82,-54],3.5,14);
    stay([s*103,67],[s*85,-51],4,16);
    const eye:XYZ=[s*108,291,-1825],end:XYZ=[s*459,149,-1638];
    parts.push(exhaustEye(...eye,15,5,38,true),exhaustEye(s*108,291,-1825,8,4.5,43,true),
      between([s*117,287,-1819],end,4.2),
      pipe([[s*72,157,-1827],[s*119,151,-1813],[s*170,144,-1786],[s*349,123,-1693],[s*417,115,-1656],[s*469,118,-1638]],10),
      exhaustEye(s*89,153,-1824,12,4.5,37,true));
    const saddle=outline([[-61,-44],[-53,-26],[-34,-4],[-31,-16],[-22,-26],[-11,-32],[0,-34],
      [14,-31],[26,-22],[33,-10],[34,-32],[18,-47],[-28,-57]],6);
    saddle.holes.push(outline([[-42,-34],[-34,-24],[-19,-37],[-28,-44]],4));
    const support=cast(saddle,5,.6,4);
    const cradle=exhaustArc(32.2,35,-Math.PI+.04,-.08,29);
    for(const g of [support,cradle])parts.push(g.rotateY(s<0?Math.PI:0).translate(s*494,162,-1638));
  }
  parts.push(cast(frame,7,.7,6).translate(0,213,-1827),exhaustEye(0,213,-1829,44,39,17,true),
    exhaustEye(0,145,-1829,10,5,21,true));
  stay([-102,68],[102,68],3,13);
  stay([-84,-56],[84,-56],3,12);
  return parts;
}

function stockOverlap(root:THREE.Object3D,entry?:XrayMeshEntry){
  const old=root.getObjectByName("tripo_part_10");
  if(!(old instanceof THREE.Mesh)||old.geometry.attributes.position.count!==1231||old.geometry.index?.count!==3270)return;
  const t=entry?.transform;
  if(t&&(t.position.some(Boolean)||t.rotationEuler.some(Boolean)||t.scale.some(v=>v!==1)))return;
  old.updateWorldMatrix(true,false);
  const vertex=new THREE.Vector3().fromBufferAttribute(old.geometry.attributes.position,0).applyMatrix4(old.matrixWorld);
  if(vertex.distanceTo(new THREE.Vector3(-.537223,.141511,-.822406))<.0001)return old;
}

function refineLeftExhaust(mesh:THREE.Mesh,kind:"header"|"pipe"|"can"){
  const header=kind==="header",can=kind==="can";
  const scale=can?1.6032:1.67;
  const basis=header?new THREE.Matrix4().set(
    -.07288821,0,-1.668408616,.110443564,-1.668408616,0,.07288821,.188519559,0,-1.67,0,-.553816213,0,0,0,1):
    new THREE.Matrix4().makeScale(-scale,scale,-scale)
      .setPosition(can ? .1106 : .115721204,-.1502,can?-1.605:-1.609088404);
  basis.premultiply(new THREE.Matrix4().makeScale(1000,1000,1000));
  const raw=mesh.geometry.clone().applyMatrix4(basis);
  raw.deleteAttribute("uv");raw.deleteAttribute("normal");
  const skin=mergeVertices(raw,.001);
  const pos=skin.attributes.position,index=skin.index!;
  const verts=Array.from({length:pos.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(pos,i));
  const limits=new THREE.Box3().setFromPoints(verts);
  const faces:number[]=[];
  const cuts=new Map<number,number>();
  const edgeKey=(a:number,b:number)=>Math.min(a,b)*pos.count+Math.max(a,b);
  const trim=(a:number,b:number)=>{
    const k=edgeKey(a,b),saved=cuts.get(k);
    if(saved!==undefined)return saved;
    const u=verts[a],v=verts[b];
    const i=verts.push(u.clone().lerp(v,(105-u.x)/(v.x-u.x)))-1;
    cuts.set(k,i);
    return i;
  };
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    if(!can||Math.min(verts[a].x,verts[b].x,verts[c].x)>=105){faces.push(a,b,c);continue;}
    const loop=[a,b,c],poly:number[]=[];
    for(let j=0;j<3;j++){
      const u=loop[j],v=loop[(j+1)%3],keep=verts[u].x>=105;
      if(keep)poly.push(u);
      if(keep!==(verts[v].x>=105))poly.push(trim(u,v));
    }
    for(let j=2;j<poly.length;j++)faces.push(poly[0],poly[j-1],poly[j]);
  }
  if(can){
    const old=verts.splice(0),slots=new Map<number,number>();
    for(let i=0;i<faces.length;i++){
      const id=faces[i];
      if(!slots.has(id))slots.set(id,verts.push(old[id])-1);
      faces[i]=slots.get(id)!;
    }
  }
  const source=new THREE.BufferGeometry().setFromPoints(verts).setIndex(faces);
  source.computeVertexNormals();
  const normals=verts.map((_,i)=>new THREE.Vector3().fromBufferAttribute(source.attributes.normal,i));
  const split=new Map<number,number>(),size=verts.length,triangles:number[]=[];
  const mid=(a:number,b:number)=>{
    const k=Math.min(a,b)*size+Math.max(a,b),saved=split.get(k);
    if(saved!==undefined)return saved;
    const p=verts[a],q=verts[b],n=normals[a],m=normals[b],d=q.clone().sub(p);
    const h=p.clone().lerp(q,.5);
    if(m.dot(n)>.52){
      const lift=n.clone().multiplyScalar(-d.dot(n)).addScaledVector(m,d.dot(m));
      h.add(lift.multiplyScalar(.125).clampLength(0,Math.min(1.3,d.length()*.06)));
    }
    const i=verts.push(h.clamp(limits.min,limits.max))-1;
    split.set(k,i);
    return i;
  };
  for(let i=0;i<faces.length;i+=3){
    const a=faces[i],b=faces[i+1],c=faces[i+2],u=mid(a,b),v=mid(b,c),w=mid(c,a);
    triangles.push(a,u,w,b,v,u,c,w,v,u,v,w);
  }
  const surface=new THREE.BufferGeometry().setFromPoints(verts).setIndex(triangles);
  if(basis.determinant()<0)reverseWinding(surface);
  surface.computeVertexNormals();
  const pieces:Shape[]=[surface];
  const bead=(center:XYZ,normal:XYZ,r:number,width:number)=>{
    const axis=new THREE.Vector3(...normal).normalize(),origin=new THREE.Vector3(...center);
    const side=new THREE.Vector3(0,1,0).cross(axis).normalize(),up=axis.clone().cross(side);
    const ring:THREE.Vector3[]=[],plane=origin.dot(axis);
    for(let i=0;i<faces.length;i+=3)for(let j=0;j<3;j++){
      const a=verts[faces[i+j]],b=verts[faces[i+(j+1)%3]];
      const p=a.dot(axis)-plane,q=b.dot(axis)-plane;
      if((p<0)===(q<0))continue;
      const v=a.clone().lerp(b,p/(p-q)).sub(origin);
      if(Math.abs(v.length()-r)<r*.18)ring.push(v);
    }
    const angle=(v:THREE.Vector3)=>Math.atan2(v.dot(up),v.dot(side));
    ring.sort((a,b)=>angle(a)-angle(b));
    const path=ring.filter((v,i)=>!i||v.distanceToSquared(ring[i-1])>1);
    if(path.length<12||path.some((v,i)=>v.distanceTo(path[(i+1)%path.length])>r*.7))return;
    const curve=new THREE.CatmullRomCurve3(path.map(v=>v.add(origin)),true);
    pieces.push(new THREE.TubeGeometry(curve,64,width,8,true));
  };
  if(header){
    bead([507,65,-952],[0,0,1],62,1.65);
    bead([511,65,-1073],[0,0,1],61,1.45);
  }else if(can){
    for(const [x,y,z,r] of [[22.1,236.3,-1882.4,27.6],[68.7,158.5,-1891,29]]){
      const len=105-x;
      pieces.push(spun([x,y,z],[x+1,y,z],[[0,r-2.6],[0,r-.5],[1,r+.7],[4,r+.7],[5,r],
        [len-6,r],[len-4,r+1.1],[len+1,r+1.1],[len+3,r],[len+3,r-2.6]]));
    }
    bead([126,236,-1882],[1,0,0],27.5,1.6);
  }else{
    for(const z of [-1347,-1383,-1419,-1455]){
      const t=-z-1332;
      bead([480+.15*t,289-.22*t,z],[.15,-.22,-1],39,1.25);
    }
    bead([496,165,-1686],[0,0,1],32,1.4);
  }
  for(const g of pieces){
    g.deleteAttribute("uv");
    if(basis.determinant()<0)reverseWinding(g);
  }
  const result=mergeGeometries(pieces).applyMatrix4(basis.clone().invert());
  result.computeBoundingBox();
  result.computeBoundingSphere();
  mesh.geometry.dispose();
  mesh.geometry=result;
  return basis;
}

function rightExhaust(mesh:THREE.Mesh,left:THREE.Mesh,datum:THREE.Matrix4,basis:THREE.Matrix4,valve=false){
  const mirror=basis.clone().invert().multiply(new THREE.Matrix4().makeScale(-.001,.001,.001));
  const local=mirror.clone().multiply(datum);
  const shell=left.geometry.clone().applyMatrix4(local);
  if(local.determinant()<0)reverseWinding(shell);
  let result=shell;
  if(valve){
    const fittings=silencerValve().map(g=>{
      g.deleteAttribute("uv");
      const part=(g.index?g:mergeVertices(g,.00001)).applyMatrix4(mirror);
      if(mirror.determinant()<0)reverseWinding(part);
      return part;
    });
    result=mergeGeometries([shell,...fittings]);
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();
  mesh.geometry.dispose();
  mesh.geometry=result;
}

export function prepareRearExhaust(root:THREE.Object3D,fit:FrontFit,linked:boolean,entry?:XrayMeshEntry){
  const ids=["0","0_R","2","2_205","3_205","5_205","7_205","8_205"];
  const meshes=ids.map(i=>root.getObjectByName("tripo_part_"+i));
  const counts=[6506,6506,6128,3990,3444,1788,7100,7299];
  if(!meshes.every((m,i):m is THREE.Mesh=>m instanceof THREE.Mesh&&m.geometry.attributes.position.count===counts[i]))return;
  if(!linked)stockOverlap(root,entry)?.removeFromParent();
  const headerDatum=refineLeftExhaust(meshes[1],"header");
  const pipeDatum=refineLeftExhaust(meshes[4],"pipe");
  const canDatum=refineLeftExhaust(meshes[7],"can");
  const vacuum=prepareExhaustHardware(root,fit.version==="spyder");
  const transposed=(y:number,z:number)=>new THREE.Matrix4().set(0,-1.67,0,.1273,-1.67,0,0,y,0,0,-1.67,z,0,0,0,1);
  const header=new THREE.Matrix4().set(0,0,1.67,-.1399,-1.67,0,0,.1838,0,-1.67,0,-.5195,0,0,0,1);
  const right=transposed(.0669,-1.605);
  rightExhaust(meshes[0],meshes[1],headerDatum,header);
  const carrierBasis=new THREE.Matrix4().makeRotationZ(-Math.PI/2)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI*.5)).premultiply(new THREE.Matrix4().makeRotationX(-Math.PI/180))
    .scale(new THREE.Vector3(2.0207,2.0207,2.0207)).setPosition(.0605,.2172,-.5362);
  rightExhaust(meshes[3],meshes[4],pipeDatum,right);
  install(meshes[5],[crossSleeve()],false,transposed(.2506,-1.5215));
  let prior:boolean|undefined,manual:boolean|undefined;
  const update=(next:FrontFit)=>{
    const spy=next.version==="spyder";
    if(spy!==manual){
      install(meshes[2],[mufflerCarrier(spy)],false,carrierBasis);
      if(manual!==undefined)for(const {refit} of vacuum)refit?.(spy);
      manual=spy;
    }
    const sport=sportSystem(next);
    if(sport===prior)return;
    for(const {mesh} of vacuum)mesh.visible=sport;
    rightExhaust(meshes[6],meshes[7],canDatum,right,sport);
    prior=sport;
  };
  update(fit);
  return update;
}

const rearY=249.2613,rearZ=-1240.788;
const parkIds=["parkUpper","parkLower","parkAdjust","parkShort","parkDouble","parkTop","parkBottom","parkMotor","parkBolts"] as const;
const brakeIds=[...parkIds,"caliper","bootSet","boot30","pads","shield","screws","mount","bolts","pins","bridge","valve","cap","pipe","hose","clip","wear","guide","center","underbody"] as const;
type BrakeId=typeof brakeIds[number];
const hubIds=[0,1,2,4,5,"bolts","speed","screw","disc","seats"] as const;
const driveIds=[0,10,12,2,3,4,5,6,"pads","small","ring","outerSmall","innerBoot","pad2","pad3"] as const;
function rearName(id:number|string,left:boolean,drive:boolean){
  if(id==="disc"||id==="seats")return "RearBrake981__"+id+(left?"L":"R");
  if(typeof id==="string")return (drive?"RearDrive981__":"RearHub981__")+id+(left?"L":"R");
  return "tripo_part_"+id+(left?"_R":drive&&id===12?"_5015":"")+(drive?"":"_5010");
}

export function rearRunningPart(asm:string,target:string,fit:FrontFit,sku?:string){
  const drive=asm==="pm-302-000";
  if(!drive&&asm!=="pm-suspension")return;
  if(!drive&&target.startsWith("RearBrake981__")&&!sku){
    const key=brakeIds.find(id=>target==="RearBrake981__"+id+target.slice(-1));
    if(key&&/[LR]$/.test(target))return rearBrakePart(target,key,fit);
  }
  if(!drive&&!sku&&target.startsWith("RearSusp981__"))return rearAccessory(target,fit);
  if(!drive&&chassisIndex.has(target))return chassisPart(target,fit,sku);
  const ids:readonly (number|string)[]=drive?driveIds:hubIds;
  const left=target.includes("_R")||target.endsWith("L");
  const id=ids.find(i=>rearName(i,left,drive)===target);
  if(id===undefined)return;
  const spy=fit.version==="spyder",side=left?"左":"右";
  const row=(pos:number,name:string,oem:string,seed="",alternate="",group=drive?"501-005":"501-000")=>{
    if(sku&&sku!=="981-"+seed)return;
    return {target,pos:group+" · "+pos,name:side+name,oem,alternate,successor:null,eur:undefined};
  };
  if(!drive){
    switch(id){
      case 0:return row(1,"后轮架",left?"981.331.157.07":"981.331.158.07",left?"982505051J":"982505052J");
      case 1:return row(5,"后轮毂","991.341.605.03",
        sku==="981-99134160503"?"99134160503":"9P1407615",
        spy?"":"PET 501-000 · 5 同列 .00；501-005 · 7 为 .00，未核实替代关系");
      case 2:return row(2,"后轮角接触球轴承","982.507.625.A");
      case 4:return row(6,"后轮毂螺母",spy?"WHT.007.021":"999.084.135.02","99908413502","M22×1.5",spy?"501-005":"501-000");
      case 5:return row(3,"后轮轴承罩盖","986.331.661.20");
      case "disc":return row(1,"后制动盘",spy?(left?"981.352.403.00":"981.352.404.00"):"987.352.401.01","","−450","603-000");
      case "seats":return row(2,"后制动盘埋头螺栓",spy?"N.104.560.04":"900.269.047.03","","","603-000");
      case "bolts":return row(4,"后轮罩盖螺栓","999.217.042.03","","M8×35");
      case "speed":return row(spy?6:7,"后轮速传感器","991.606.407.01");
      case "screw":return row(spy?7:8,"后轮速传感器固定螺钉","900.067.117.04","",spy?"":"M6×16");
    }
    return;
  }
  const gts=fit.version==="boxster-sport"&&fit.inlet==="011";
  const base=!spy&&!gts&&fit.blade==="008",known=base||spy||gts||fit.blade==="009";
  const model=(a:string,b:string)=>known?(base?a:b):"";
  switch(id){
    case 0:return row(spy?10:16,"半轴内防尘罩座",model("987.332.955.00","997.332.955.00"),"98733295500");
    case 10:return row(spy?4:14,"外防尘罩大卡箍","996.332.957.00","99633229300");
    case 12:return row(2,"半轴连接螺栓","999.510.047.01","98133202402","M10×46.5");
    case 2:return row(4,"内防尘罩大卡箍",model("","996.332.957.00"),"98733295500",base?"随内防尘罩提供":"");
    case 3:return row(spy?11:13,"半轴外防尘罩","996.332.293.00","99633229300");
    case 4:{
      const oem=model("987.332.267.00","997.332.267.00");
      // The old mesh link points at the boot kit. Also accept the actual
      // cover SKU for this configuration without consuming other overrides.
      const seed=sku==="981-98733295500"?"98733295500":oem.replace(/\./g,"");
      return row(spy?8:11,"半轴锁紧盖",oem,seed);
    }
    case 5:return row(1,"摆动半轴",spy?(left?"981.332.024.10":"981.332.024.30"):model("","981.332.024.64"),
      left?"98133202402":"98133202422",spy?"PR 480":base?"008/250：981.332.024.51 或 981.332.024.82":known?"PR 009/250":"待选 008/009");
    case 6:return row(spy?9:12,"半轴等速万向节",model("986.332.030.00","991.332.030.00"),"98633203000");
    case "pads":case "pad2":case "pad3":{
      const index=id==="pads"?1:id==="pad2"?2:3;
      return row(3,"半轴螺栓垫板 "+index+"/3",spy?"9P1.501.375":model("986.332.191.00","991.332.191.00"),
        spy?"9P1501375":model("98633219100","99133219100"));
    }
    case "small":return row(spy?12:5,"内防尘罩小卡箍","996.332.257.00","99633225700");
    case "outerSmall":return row(spy?12:15,"外防尘罩小卡箍","996.332.257.00","99633225700");
    case "innerBoot":return row(spy?11:13,"半轴内防尘罩","996.332.293.00","99633229300");
    case "ring":return row(spy?5:6,"半轴卡环","900.041.014.00");
  }
}

type Pair=[number,number];
const steel=0x989da0,iron=0x64696c,rubber=0x23262a;
type Finish=[Shape[],number];
type RunningGroup=Finish[][];

function rearDiscSize(spy:boolean){
  const radius=spy?165:149.5,inner=48-(spy?67.1:67);
  return {radius,inner,outer:inner+(spy?28:20)};
}

function uprightSweep(path:[number,number,number,number,number][],trailing=false){
  const g=new THREE.CylinderGeometry(1,1,1,32,path.length-1);
  const p=g.attributes.position;
  const curve=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.65);
  for(let i=0;i<p.count;i++){
    const [x,y,z,a,b]=path[Math.round((p.getY(i)+.5)*(path.length-1))];
    const dx=a*curve(p.getX(i)),r=b*curve(p.getZ(i));
    p.setXYZ(i,x+dx,y+(trailing?r:0),z+(trailing?0:r));
  }
  g.computeVertexNormals();
  return g;
}

function sportRearFit(fit:FrontFit){
  return fit.version==="boxster"&&fit.blade==="009"&&suspensionPr(fit)==="029";
}

function rearCoilAxis(right:boolean){
  const pan=right?new THREE.Vector3(548.3,475.7,-1290.7):new THREE.Vector3(548.2,491.9,-1283.1);
  const end=right?new THREE.Vector3(466.6,726.2,-1301.7):new THREE.Vector3(466.5,728.5,-1300.9);
  const axis=end.clone().sub(pan).normalize();
  return {pan,axis,length:end.distanceTo(pan)};
}

function placeRearStrut(stack:Chassis,origin:THREE.Vector3,rotation:THREE.Quaternion,tip:number,carrierX?:number){
  if(carrierX!==undefined){
    // Indexed rear carrier: bore at local Y=150 mm, lower lip 16 mm down its axis.
    const axis=new THREE.Vector3(-.24288,1,.02488).normalize();
    origin.set(carrierX-214.07,rearY+150,rearZ-5.62).addScaledVector(axis,-16-tip);
    rotation.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  }
  for(const group of Object.values(stack))for(const [parts] of group)
    for(const g of parts)g.applyQuaternion(rotation).translate(origin.x,origin.y,origin.z);
  return stack;
}

// PET 502-000 / 1, steel damper for the indexed 009 / 029 assembly.
// Heights are measured along the strut from the V497 clamp datum, not
// from the floor. Dimensions below are mesh/illustration fits, not OE specs.
const indexedPanHeight=109;
const indexedSpringBase=164-indexedPanHeight;
function indexedRearDamper(length:number,phase:number,right:boolean):Finish[]{
  const shell:number[]=[],chrome:number[]=[];
  const count=96,step=2*Math.PI/count;
  const loop=(fn:(a:number,i:number)=>XYZ)=>Array.from({length:count},(_,i)=>fn(i*step,i));
  const point=(a:number,h:number,r:number):XYZ=>[r*Math.cos(a),h-indexedPanHeight,r*Math.sin(a)];
  let ring=loop(a=>point(a,-16,0));
  function extend(next:XYZ[],out=shell){
    for(let i=0;i<count;i++){
      const j=(i+1)%count;
      if(ring[i][0]!==ring[j][0]||ring[i][2]!==ring[j][2])
        out.push(...ring[i],...next[i],...ring[j]);
      if(next[i][0]!==next[j][0]||next[i][2]!==next[j][2])
        out.push(...ring[j],...next[i],...next[j]);
    }
    ring=next;
  }
  function turn(profile:Pair[],out=shell){
    for(const [h,r] of profile)extend(loop(a=>point(a,h,r)),out);
  }
  // Rolled bottom, circular clamping land and integral guide. The guide
  // enters the split on +X; its bent end stops on the +Z cheek (WM 427119).
  const land=27.12;
  turn([[-16,22],[-15.8,24.8],[-15,26.2],[-13,land],[-10,land],[5,land]]);
  for(const [h,reach,lip] of [[6,2,0],[8,5,0],[10,6,0],[20,6,0],[24,5.6,0],
    [27,5.2,0],[29,5,0],[29.93,5,0],[29.97,5,5.8],[31.55,5,5.8],[32,4,4],[32.6,2,1]]){
    extend(loop((a,i)=>{
      const p=point(a,h,land);
      const k=i>count/2?i-count:i;
      if(Math.abs(k)<=2){
        p[0]+=reach*(Math.abs(k)===2?.67:1);
        p[2]+=(k===2?1:k===1?.94:k===0?.15:0)*lip;
      }
      return p;
    }));
  }
  turn([[33.3,land],[45,land],[48,27.6],[60,33.7],[63,34.4],[65,34.6],
    [87,34.6],[90,34.2],[103,27.2],[105,26.5],[108,26.3],[151,26.3],[152,27.8]]);
  // Pressed lower spring pan: fluted underside, raised asymmetric rim,
  // wire landing and a stop just behind the first turn.
  const start=phase*2*Math.PI;
  function pan(y:number,r:number,flare=0,rib=0,stop=0){
    extend(loop(a=>{
      const da=(a-start)*(right?1:-1);
      const heel=Math.pow(Math.max(0,Math.cos(da+.34)),100);
      const swage=Math.pow(Math.cos(5*da),8);
      return point(a,y+indexedSpringBase+flare*(4-4*Math.cos(da))+stop*heel-rib*swage,
        r+flare*(2.5-4*Math.cos(da))+rib*.48*swage);
    }));
  }
  pan(98,29,0,1);pan(99.5,30.5,0,1.8);pan(101.8,32,0,2);
  pan(103.6,38,.1,1.5);pan(104.5,44,.28,1);
  pan(105.8,49,.55);pan(109,54,.82);pan(114,56,1);
  pan(115.3,57.6,1);pan(116.2,57.6,1);pan(116.5,56.4,1);
  pan(115.8,54.4,1);pan(111.3,52.6,.82);pan(109.7,49,.52);
  pan(109.1,45,.15,0,1);pan(108.99,43.7,0,0,3);
  pan(108.99,39,0,0,4);pan(108.99,34,0,0,4);pan(108.99,31,0,0,2);
  turn([[163.99,28],[164.5,26],[169,26],[170,21.7],[186,21.7],[187,21.35],
    [205,21.35],[206,21.95],[216,21.95],[217,21],[217.5,14],[217.5,12]]);
  // Polished piston, M14 neck and recessed tool socket.
  const end=indexedPanHeight+length;
  turn([[218,11],[219,9.9],[end-15,9.9],[end-14.2,9.5],[end-14,7.2],
    [end-13.7,6.85],[end+10.3,6.85],[end+11,6.2],[end+11,4.3]],chrome);
  for(const h of [end+10.6,end+5]){
    extend(loop(a=>point(a,h,3.45/Math.cos(a%(Math.PI/3)-Math.PI/6))),chrome);
  }
  turn([[end+5,0]],chrome);
  function profile(coords:number[]){
    const g=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
    return toCreasedNormals(g,Math.PI/5);
  }
  return [[[profile(shell)],graphite],[[profile(chrome)],steel]];
}

// WM 427137: the end of the coil rests against the pan stop. Build the
// spring at its installed length, with closer turns at both ends. Only
// applies to the indexed 029 stack. Do not stretch the PASM/Spyder mesh.
function indexedRearSpring(phase:number,right:boolean,seat:number,foot:number){
  const points:THREE.Vector3[]=[];
  const segments=288,wire=4.665;
  for(let i=0;i<=segments;i++){
    const t=i/segments;
    const a=(phase+(right?1:-1)*4.213*t)*2*Math.PI;
    // Fit both visible ends and the decreasing pitch near the upper seat.
    const travel=t+.1235*t*(1-t)+.601*t*(1-t**7)/8;
    const radius=38.29-.4*THREE.MathUtils.smoothstep(t,.74,1)-1.232*(1-t)**2;
    const y=foot+wire+(seat-foot-2*wire)*travel;
    points.push(new THREE.Vector3(radius*Math.cos(a),y,radius*Math.sin(a)));
  }
  const curve=new THREE.CatmullRomCurve3(points);
  const sides=24;
  const coil=new THREE.TubeGeometry(curve,segments,wire,sides);
  // Cap the actual end rings, rather than inserting overlapping cylinders.
  const indices=Array.from(coil.getIndex()!.array);
  const last=segments*(sides+1);
  for(let i=1;i<sides-1;i++)
    indices.push(0,i,i+1,last,last+i+1,last+i);
  coil.setIndex(indices);
  return toCreasedNormals(coil,Math.PI/5);
}

function indexedRearBoot(seat:number,foot:number,mouth:number){
  const base=foot+8,span=seat-base;
  const wall:Pair[]=[[base,22.15],[base,28.6],[base+1,29],[base+5,29]];
  const pitch=(span*.59-5)/7;
  for(let i=0;i<7;i++){
    const y=base+5+pitch*i;
    wall.push([y+pitch*.44,24.3],[y+pitch*.53,24.3],[y+pitch*.92,29],[y+pitch,29]);
  }
  wall.push([base+span*.63,24],[seat-9,24],[seat-6,22.55],
    [seat-5.3,23.8],[seat-2,23.8],[mouth,22.8],[mouth,22.15]);
  return axisTube([0,0,0],[0,1,0],wall);
}

// WM 427137, steps 5–6. Use the 3 mm (yellow) reference for the catalog
// display, not a VIN-based selection. A blue mark calls for the 6 mm ring.
// The remaining dimensions are static fits to PET 502-000, not OE tolerances.
function indexedRearHead(length:number,shim:3|6){
  const gap=.025;
  const base=length-68;
  const seat=base-shim-18-2*gap;
  const radial=(p:Pair[],y:number)=>axisTube([0,y,0],[0,y+1,0],p);
  // Rubber seat: the lower register goes INSIDE the last coil. The centring
  // sleeve enters from above. Only its flange sets the effective thickness.
  const pad=radial([[-6,28.6],[-6,30.3],[-5.2,31],[-.8,31],[0,32],[0,42.7],
    [.45,44.4],[1.3,45.1],[15.8,45.1],[17.4,44.5],[18,43.6],
    [18,30.4],[17.5,29.1],[16.6,28.42],[-5.6,28.42]],seat);
  const ring=radial([[-14.5,24.2],[-14.5,27.4],[-13.7,28.3],[-.6,28.3],
    [0,28.9],[0,46.5],[.6,47.1],[shim-.6,47.1],[shim,46.5],
    [shim,24.6],[shim-.85,23.75],[-13.8,23.75]],base-shim-gap);
  // Three scallops register against the underside of the locating bosses.
  const rp=ring.getAttribute("position");
  for(let i=0;i<rp.count;i++){
    const x=rp.getX(i),z=rp.getZ(i),r=Math.hypot(x,z);
    if(r<45)continue;
    const a=Math.atan2(z,x);
    const notch=Math.max(0,1-(1+Math.cos(3*a))/.21);
    const scale=1-5.6*notch*notch/r;
    rp.setXYZ(i,x*scale,rp.getY(i),z*scale);
  }
  ring.computeVertexNormals();
  // Form the rolled rim, drawn cup and three integral locating bosses as
  // a single shell. Keep the 52 mm locating radius; the -X boss is 180°
  // from the damper guide on +X, measured about the piston axis.
  const triangles:number[]=[];
  function band(path:Pair[],x=0,z=0,count=96){
    const rows=path.map(([y,r])=>Array.from({length:count},(_,i):XYZ=>{
      const a=i*2*Math.PI/count;
      return [x+r*Math.cos(a),base+y,z+r*Math.sin(a)];
    }));
    for(let k=1;k<rows.length;k++){
      const a=rows[k-1],b=rows[k];
      for(let i=0;i<count;i++){
        const j=(i+1)%count;
        triangles.push(...a[i],...b[i],...a[j]);
        if(path[k][1]>0)triangles.push(...a[j],...b[i],...b[j]);
      }
    }
    return rows;
  }
  const wall=band([[2.7,42.4],[3.6,41.3],[18,34.6],[20,33.1],[21,31.5],
    [21.7,25],[22.6,23.2],[24,22.5],[43,22.5],[46,23.1],[48,24.3],
    [50,26.8],[51,27],[52,26.2],[54,22.4],[54.4,20.5],[54.4,18.9],
    [53.8,17.9],[51.2,17.9],[51.2,16.3],[23,16.3],[21,18.2],
    [20,20.3],[19.7,23.7],[19,30.6],[18.4,32],[16,33.3],
    [1.2,40.9],[0,42.2],[0,63.2],[.7,64.5],[2,65],[4,65],[4.7,64.3],
    [4.7,63.4],[3.6,62.7],[2.7,61.9]]);
  const bosses=Array.from({length:3},(_,j)=>{
    const a=Math.PI+j*2*Math.PI/3;
    return band([[2.7,5.6],[3.5,4.6],[4.4,3.55],[23.3,3.55],[25.5,2.7],[26,1.8],[26,0]],
      52*Math.cos(a),52*Math.sin(a),24)[0];
  });
  const rim=wall[wall.length-1],openings=[wall[0],...bosses];
  const flatten=(loop:XYZ[])=>loop.map(([x,,z])=>new THREE.Vector2(x,z));
  const points=[rim,...openings].flat();
  for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(flatten(rim),openings.map(flatten)))
    triangles.push(...points[i],...points[k],...points[j]);
  const cup=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(triangles,3));
  // Centre sleeve bears on the rod shoulder. The bore steps down only
  // above the shoulder, leaving the threaded stem clear.
  const insert=radial([[20.6,10.04],[20.6,14.9],[23,16.24],[51.3,16.24],
    [51.6,17.3],[53.7,17.3],[54.4,16.6],[54.4,7.35],[54.25,7.28],[54.03,7.28],
    [54.03,9.6],[53.6,10.04]],base);
  insert.deleteAttribute("uv");
  const mount:Finish[]=[[[toCreasedNormals(cup,Math.PI/5)],alloy],[[insert],rubber]];
  // Re-bore the existing #9 mesh. Keep one selectable node; no new hardware.
  const nut=radial([[0,7.3],[0,14.4],[.5,15],[3.2,15],[4.1,13.6],[4.8,12],
    [5.5,11.7],[6,11.4],[17,11.4],[18,9.7],[18,7.55],[17.5,7.08],[.4,7.08]],base+54.4+gap);
  const np=nut.getAttribute("position");
  for(let i=0;i<np.count;i++){
    const x=np.getX(i),z=np.getZ(i);
    if(Math.abs(Math.hypot(x,z)-11.4)>.01)continue;
    const sector=Math.PI/3;
    const a=Math.atan2(z,x);
    const s=Math.cos(sector/2)/Math.cos(a-sector*Math.round(a/sector));
    np.setXYZ(i,x*s,np.getY(i),z*s);
  }
  return {seat,mount,pad,ring,nut:toCreasedNormals(nut,Math.PI/7)};
}

// PET 502-000/8, WM 427137 items 6–8. Both sides use 987.333.301.00.
// Register the lower pilot and lip on the bellows, not the old side-specific
// spring height. The space above is reserved for the lower stop washer.
// Static fit to the illustrations and adjacent parts, not OE dimensions.
function indexedRearBumpStop(mouth:number){
  const lip=mouth+.04;
  return axisTube([0,lip,0],[0,lip+1,0],[
    [-11,10.8],[-11,13.15],[-10.7,14.05],[-10,14.85],[-5.1,18.85],
    [-4,19.35],[-3,19.55],[-2.2,20.15],[-1.55,21.7],[-1.1,22.1],
    [0,22.1],[0,22.6],[.48,23.25],[1.7,23.55],[3.75,23.55],
    [4.8,23.15],[5.65,22.15],[6.35,20.65],[7.15,19.95],[8.85,19.85],
    [10.1,19.3],[12.1,17.65],[13.25,17.35],[14.5,17.7],[17.4,20.25],
    [18.5,20.9],[19.85,21.15],[21.2,20.9],[22.45,20.2],[25.5,17.5],
    [26.65,17.1],[27.65,17.4],[30.5,20.2],[31.7,20.85],[32.85,21],
    [34,20.55],[34.85,19.85],[39.3,15.1],[40.1,14],[40.5,12.5],
    [40.5,10.8],[39.65,10.04],[-10.15,10.04]
  ]);
}

function rearCoilover(right:boolean,carrierX?:number):Chassis{
  const {pan,axis,length}=rearCoilAxis(right);
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const plate=right?new THREE.Vector3(495.8,687,-1298):new THREE.Vector3(495.8,689,-1297.3);
  const offset=plate.sub(pan).applyQuaternion(rotation.clone().invert());
  const head=carrierX!==undefined?indexedRearHead(length,3):undefined;
  const h=offset.y,oldSeat=h-(right?50:42),seat=head?.seat??oldSeat,red=0xcf2932,wireRadius=6.7;
  const phase=right ? .386 : .121,bias=right ? -.095 : -.028;
  const indexed=carrierX!==undefined;
  const foot=indexed?indexedSpringBase:right?10:0;
  const mouth=seat-1;
  const turn=(p:Pair[])=>axisTube([0,0,0],[0,1,0],p);
  function spring():Finish[]{
    if(indexed)return [[[indexedRearSpring(phase,right,seat,foot)],red]];
    const wire:THREE.Vector3[]=[];
    for(let i=0;i<=288;i++){
      const t=i/288,a=(phase+(right?1:-1)*5.625*t)*Math.PI*2;
      const travel=t-.082*Math.sin(t*Math.PI*2)/(2*Math.PI)+bias*t*(1-t);
      const y=foot+wireRadius+(seat-foot-2*wireRadius)*travel;
      const r=right?36.4+Math.sin(t*Math.PI)+.72*(t-.5):36.4-.25*Math.sin(t*Math.PI)-.83*(t-.5);
      wire.push(new THREE.Vector3(r*Math.cos(a),y,r*Math.sin(a)));
    }
    const coil=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire),288,wireRadius,16);
    const endCap=(i:number,j:number)=>between(wire[i].toArray(),wire[i].clone().lerp(wire[j],.1).toArray(),wireRadius);
    return [[[coil],red],[[endCap(0,1)],red],[[endCap(288,287)],red]];
  }
  const tip=-125;
  function damper():Finish[]{
    if(carrierX!==undefined)return indexedRearDamper(length,phase,right);
    const sleeve=turn([[tip,0],[tip,24],[-122,26],[-51,26],[-44,28],[-39,28],[-36,25],
      [-17,25],[-12,31],[-9,31],[1,30],[1,22],[-122,22],[-122,0]]);
    const lower:Shape[]=[turn([[-13,28],[-13,35],[-11,39],[-7,40],[-4,40],[-3,42],[0,42],[0,27]])];
    if(foot)lower.push(bush(0,foot/2,0,41,28,foot));
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5;
      lower.push(boxAt(0,-8,39.5,3.5,6,3).rotateY(angle));
    }
    return [[lower,graphite],[[sleeve,
      turn([[-32,0],[-32,22],[42,22],[46,11],[length-6,10],[length+11,7],[length+11,0]])],steel]];
  }
  function upperParts():Chassis{
    if(head)return {
      "3_502":head.mount,
      "5_502":[[[head.ring],iron]],
      "6_502":[[[head.pad],red]],
      "8_502":[[[head.nut],steel]]
    };
    const upper:Shape[]=[turn([[seat,26],[seat,41],[seat+2,43],[seat+5,43],[seat+8,39],[h-14,39],[h-13,26]])];
    for(let i=0;i<7;i++)upper.push(bush(0,seat+9+i*(h-seat-24)/6,0,40.5,38,1.8));
    const lip=right?11:7;
    const cap=turn([[-5,22],[-5,59],[-4,64],[-2,65],[2,65],[4,63],
      [lip,64],[lip+1,62],[lip+1,60],[6,57],[5,51],[5,22]]).translate(...offset.toArray());
    const top:Shape[]=[cap,turn([[h-5,10],[h-5,42],[h+5,42],[h+8,40],[h+11,36],
      [length-16,19],[length-15,17],[length-14,14],[length-14,10]])];
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3;
      top.push(bush(offset.x+52*Math.cos(a),h+5,offset.z+52*Math.sin(a),5,2.7,3));
    }
    const nut=new THREE.CylinderGeometry(11,11,11,6).translate(0,length,0);
    return {
      "3_502":[[top,alloy],[[bush(0,length-15,0,14,10,3)],rubber]],
      "5_502":[[[turn([[h-14,24],[h-14,42],[h-12,45],[h-10,45],[h-8,43],[h-5,44],[h-5,24]])],iron]],
      "6_502":[[upper,red]],
      "8_502":[[[nut,bush(0,length-10,0,15,7,8),bush(0,length-6,0,13,7,2)],steel]]
    };
  }
  const stack:Chassis={
    "0_502":spring(),
    "1_502":[[[indexed?indexedRearBoot(seat,foot,mouth):turn([[1,22],[1,29],[seat,29],[seat,22]])],rubber]],
    "4_502":damper(),
    "7_502":[[[
      indexed?indexedRearBumpStop(mouth):
        turn([[oldSeat-52,11],[oldSeat-52,19],[oldSeat-20,22],[h-4,22],[h-4,11]])
    ],0xb39773]],
    ...upperParts()
  };
  if(indexed){
    // A single rigid correction about the clamp, shared by every member
    // of this stack. Fit the cylindrical band, not the flared entry.
    const tilt=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),
      new THREE.Vector3(.0004,1,.0004).normalize());
    for(const group of Object.values(stack))for(const [parts] of group)
      for(const g of parts)g.translate(0,indexedPanHeight,0).applyQuaternion(tilt).translate(.05175,-indexedPanHeight,-.04);
  }
  return placeRearStrut(stack,pan,rotation,tip,carrierX);
}

const sportDropHead:XYZ=[570.9,335,-1327.5];
const sportDropFoot:XYZ=[578.5,156,-1356];
const sportCarrierFace=rearFace(false,false);
const sportToeEye:XYZ=[604.7,145.4,-1466.7];
const sportToeSeat:XYZ=[264,132,-1468];
const sportLowerSeat:XYZ=[399,81,-1251];

// Installed PDK upper joint: the stud and boot clear the sloped strut collar.
// Keep the pivot and both lug bores on one axis, in carrier-local coordinates.
const dropLugZ=53;
function rearStrutSocket(coil?:ReturnType<typeof rearCoilAxis>,face=0,pdk=false){
  const origin=new THREE.Vector3(-strutInset,121,-9);
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),
    new THREE.Vector3(-12,46,-3).normalize());
  const parts:Shape[]=[];
  if(coil){
    origin.copy(coil.pan).addScaledVector(coil.axis,-104).sub(new THREE.Vector3(face,rearY,rearZ));
    rotation.setFromUnitVectors(new THREE.Vector3(0,1,0),coil.axis);
  }
  const collar=(outer:number,y:number,h:number)=>{
    const a=.114;
    const section=new THREE.Shape().absarc(0,0,outer,a,2*Math.PI-a,false);
    section.absarc(0,0,27.1,2*Math.PI-a,a,true).closePath();
    const shell=cast(section,h,1.1,23).rotateX(Math.PI/2).translate(0,y,0);
    if(coil&&y<50){
      const p=shell.attributes.position,step=THREE.MathUtils.smoothstep;
      for(let i=0;i<p.count;i++){
        const h=p.getY(i),radius=Math.hypot(p.getX(i),p.getZ(i));
        const gain=y===24&&radius>=29?1.03*step(h,6,42)+.22:0;
        const scale=1+gain/radius;
        const x=p.getX(i)*scale,z=p.getZ(i)*scale;
        const relief=15*step(-x-.31*z,0,24)*(1-step(h,2,46));
        p.setXYZ(i,x,h+relief,z);
      }
      shell.computeVertexNormals();
    }
    return shell;
  };
  if(coil)parts.push(collar(29.5,24,48),collar(29.03,50,6),collar(29.77,-2,7));
  else parts.push(collar(33,11,49),collar(35,38,8),collar(35,-16,8));
  for(const s of [-1,1]){
    const ear=outline([[25,4],[41,8],[48,15],[48,29],[43,35],[25,40]],7);
    ear.holes.push(new THREE.Path().absarc(36,23,7,0,2*Math.PI,true));
    parts.push(cast(ear,16,1.1,9).translate(0,0,s*11.5));
  }
  for(const g of parts)g.applyQuaternion(rotation).translate(...origin.toArray());
  if(coil){
    const [x,y,z]=origin.toArray();
    const [cx,cy,cz]=sportDropHead;
    const u=cx+33-face,v=cy-rearY,w=cz-rearZ;
    const skirt:Pair[]=[[-94,72],[-116,49],[u+2,v-12],[u-9,v+8],
      [x-9,y+12],[x-6,y+36],[x+16,y+37],[-122,119],[-101,97]];
    const relief=(dx:number,dy:number)=>new THREE.Path().absellipse(-118+dx,102+dy,11,7,0,Math.PI*2,true,.54);
    const plate=outline(skirt,12);
    plate.holes.push(relief(-3,-3));
    parts.push(cast(plate,43,2,7).translate(0,0,z-6),
      eyeX(u,v,w,18,6.8,31),eyeX(u+16,v,w,13,6.6,5));
    const edge=outline([[-99,64],[-116,52],[u-2,v-4],[x+1,y+31],[x+23,y+39],
      [x+42,y+25],[-102,98]],8);
    edge.holes.push(relief(0,0));
    parts.push(cast(edge,8,1,6).translate(0,0,z-29),
      uprightSweep([[u+3,v-2,w+14,14,9],[u+7,v+12,w+13,13,12],
        [x+11,y-15,z-24,16,13],[x+6,y+6,z-21,18,15],[x+4,y+27,z-18,18,11]]),
      mountFace([[w+19,v],[w-1,v+16],[z-31,y+35],[z-14,y+41],[z+6,y+31],
        [z+14,y-21]],u-3,7,[],6,1));
    for(const sign of [-1,1]){
      const gusset:Pair[]=[[w+12,v-11],[z+31,64],[z+39,91],
        [z+17,y+29],[z-15,y+32],[w+6,v+17]];
      parts.push(mountFace(gusset,u+sign*11,7,[],7,1.1),
        uprightSweep([[-109,73,-5+sign*24,15,8],[-128,100,-9+sign*26,15,7],
          [x+36,y+7,z+sign*23,14,6],[x+19,y+31,z+sign*24,10,5]]));
    }
    return parts;
  }
  const reach=pdk?dropLugZ:49;
  for(const s of [-1,1]){
    const lug=outline([[31,108],[reach-4,117],[reach+10,126],[reach+11,141],[reach+1,147],[31,152]],7);
    // Allow for the 1 mm cast bevel at the bore and seat the outer face inside the shoulder.
    lug.holes.push(new THREE.Path().absarc(reach,134,pdk?7.25:7,0,2*Math.PI,true));
    const relief=pdk&&s>0 ? .6 : 0;
    parts.push(cast(lug,13-relief,1,9).rotateY(Math.PI/2).translate(-strutInset-3+s*9-relief/2,0,0));
  }
  return parts;
}

function sportToeCarrier(face:number){
  const [cx,cy,cz]=sportToeEye;
  const x=cx-face,y=cy-rearY,z=cz-rearZ;
  const body=uprightSweep([[-64,-24,-40,15,18],[-70,-39,-65,24,27],
    [-78,-66.5,-95,29,31.5],[-98,-98,-131,31,32],
    [-101,-101.18,-138,36.3,34.18],[-108,-105.5,-145,31.75,36.75],[-120,-105.75,-159,30,34.75],
    [x-5.39,y-6.62,z+36,19,26.5],[x-0.44,y-4.24,z+26,18,24.2],[x,y-1.85,z+20,15,18]],true);
  const seat:Pair[]=[[-4.9,13],[-5.3,13.7],[-5.3,15.1],[-4.8,15.9],[-3,18.78],[0,20.37],[11,22.6],[19,19.38],
    [22,17],[22,9],[0,9],[-2,9],[-2,13]];
  const boss=axisTube([x,y,z],[x,y,z+1],seat);
  const wall=boss.attributes.position,smooth=THREE.MathUtils.smoothstep;
  for(let i=0;i<wall.count;i++){
    const dx=wall.getX(i)-x,dy=wall.getY(i)-y,dz=Math.round(wall.getZ(i)-z);
    const r=Math.hypot(dx,dy);
    const drop=dz===-3?2.44:dz===0?2.51:dz===11?-0.65:0;
    const sx=Math.max(dx,-13.98),sy=dy-(dy<0&&r>14?drop*(dy/r)**2:0);
    const blend=dz<21?smooth(Math.hypot(sx,sy),13.8,19):0;
    const shoulder=4.77*smooth(sx,0,12)*smooth(sy,-7,10)+1.13*smooth(sx,-3,9)*smooth(sy,3,16);
    const relief=2.03*smooth(sx,5,17)*smooth(-sy,0,9)+1.7*smooth(sx,6,12)*smooth(-sy,7,14)*smooth(dz,0,10);
    const flange=smooth(-sx,0,11)*(6.56*smooth(sy,0,9)-0.59*smooth(-sy,0,9));
    wall.setXYZ(i,x+sx-blend*shoulder,y+sy+blend*(relief+flange),wall.getZ(i));
  }
  boss.computeVertexNormals();
  const cheek=body.attributes.position;
  for(let i=0;i<cheek.count;i++){
    if(Math.abs(cheek.getZ(i)-z-26)>.01)continue;
    const lift=2.18*smooth(cheek.getX(i)-x,0,5)*smooth(y-cheek.getY(i),14,22);
    cheek.setY(i,cheek.getY(i)+lift);
  }
  body.computeVertexNormals();
  const parts:Shape[]=[body,boss];
  for(const sign of [-1,1])parts.push(uprightSweep([
    [-60,-32+sign*12,-50,12,4],[-75,-62+sign*25,-90,23,4],
    sign<0?[-98,-125,-132,28,4]:[-98,-69.75,-132,28,3.25],
    sign<0?[-124,-134.54,-166,26.15,4]:[-124,-74.24,-166,26,4.5],
    sign<0?[x+3,y-22.32,z+32.33,17.9,4]:[x+7,y+26.5,z+32,15,13.5],
    sign<0?[x+7.7,y-18.64,z+14.29,20.11,2.65]:[x+2,y+13.5,z+12,12,3]],true));
  const rib=parts[2].attributes.position;
  for(let i=0;i<rib.count;i++){
    if(Math.abs(rib.getZ(i)-z-14.29)>.01)continue;
    const a=rib.getX(i)-x;
    rib.setY(i,rib.getY(i)+3.34*smooth(a,-9,3)*(1-smooth(a,10,21)));
  }
  parts[2].computeVertexNormals();
  return parts;
}

function rearCarrier(coil?:ReturnType<typeof rearCoilAxis>,face=0,pdk=false){
  const web=(dx:number,depth:number,points:Pair[],bores:XYZ[]=[],r=8)=>{
    const profile=outline(points,r);
    for(const [u,v,b] of bores){
      const path=new THREE.Path().absarc(u,v,b+1,0,Math.PI*2,true);
      profile.holes.push(new THREE.Path(path.getPoints(b>10?28:10)));
    }
    return cast(profile,depth,1,4).rotateY(Math.PI/2).translate(dx,0,0);
  };
  const flare=new THREE.Shape().absarc(0,0,62,0,2*Math.PI,false);
  flare.holes.push(new THREE.Path().absarc(0,0,44,0,2*Math.PI,true));
  for(const y of [-38,38])for(const u of [-39,39])
    flare.holes.push(new THREE.Path().absarc(u,y,5.4,0,2*Math.PI,true));
  const parts:Shape[]=[
    web(-46,30,[[-51,0],[-47,-27],[-48,-46],[-29,-47],[0,-50],[29,-47],[48,-46],
      [47,-27],[51,0],[47,29],[48,47],[27,47],[0,51],[-27,47],[-48,47],[-47,29]],
      [[0,0,40],[-39,38,4.4],[39,38,4.4],[39,-38,4.4],[-39,-38,4.4]],9),
    axisTube([0,0,0],[1,0,0],[[-87,37],[-87,40],[-84,44],[-77,47],[-61,47],
      [-61,40],[-75,38],[-80,37]]),
    axisTube([0,0,0],[1,0,0],[[-73,60],[-73,63],[-66,69],[-55,78],[-48,84],
      [-43,86],[-35,86],[-34,85],[-34,81],[-42,80],[-47,77],[-54,71],[-61,63],[-61,60]]),
    cast(flare,12,1,15).rotateY(Math.PI/2).translate(-67,0,0),
    web(-66,7,[[-96,-49],[-100,-19],[-100,19],[-96,49],[-79,48],[-65,25],[-65,-25],[-79,-48]],[],14),
    uprightSweep([[-60,40,0,16,33],[-64,54,0,23,49],[-78,69,-1,30,50],
      [-93,82,-3,33,47],[-102,90,-4,31,45],[-108,96,-5,28,41],[-111,99,-5,24,38]]),
    uprightSweep([[-58,-97,0,15,16],[-61,-86,0,17,22],[-67,-72,0,28,33],
      [-60,-55,0,28,42],[-62,-41,0,17,39]]),
    deck([[-109,-12],[-99,-21],[-68,-23],[-41,-15],[-40,14],[-71,23],[-99,18],[-109,11]],
      -103,27,[[-89,0,9]],11,1.3),
    bush(-89,-103,0,17,9,33),
    ...(coil?sportToeCarrier(face):[uprightSweep([[-60,-28,-42,17,23],[-63,-37,-58,22,32],[-67,-48,-78,22,33],
      [-68,-56,-99,21,26],[-68,-62,-123,19,21],[-66,-65,-143,17,18],
      [-62,-65,-158,17,17],[-62,-66,-165,17,16]],true),
    web(-63,33,[[150,-49],[164,-50],[179,-49],[193,-54],[195,-70],[189,-80],[171,-84],[150,-81]],[[178,-66,8]],10),
    eyeX(-63,-66,-178,17,8,38),
    uprightSweep([[-47,-21,-62,4,4],[-48,-35,-84,4,4],[-50,-47,-108,4,4],
      [-51,-53,-131,4,4],[-50,-55,-151,4,4],[-49,-54,-171,4,4]],true)]),
    ...(coil?[web(-86,24,[[12,-55],[30,-44],[64,-37],[97,-66],[110,-93],
      [88,-108],[60,-117],[39,-116],[22,-102],[15,-95]],[],9)]:[]),
    ...rearStrutSocket(coil,face,pdk),
    deck([[-99,-30],[-65,-30],[-65,3],[-96,4]],58,10,[[-86,-20,3.2],[-86,0,5]],5,.8)
  ];
  for(const s of [-1,1]){
    const lug:Pair[]=[[-43,17],[-77,31],[-98,42],[-111,45],[-115,66],[-107,73],[-88,72],[-66,62],[-42,47]];
    parts.push(web(-49,32,lug.map(([u,v])=>[u,s*v]),[[-99,s*58,6.5]],12),
      eyeX(-49,s*58,99,14,6.5,33),
      uprightSweep([[-103,88,-4+s*20,30,23],[-109,97,-5+s*22,27,20],
        [-116,106,-6+s*22,22,17],[-125,117,-8+s*20,16,15],
        [-133,129,-9+s*17,13,13],[-138,141,-10+s*15,10,12]]),
      eyeX(-30,s*70,0,8,2.2,38),eyeX(-35,s*26,-72.5,9,4.2,33),
      web(-42,11,[[60,32],[72,37],[81,28],[79,18],[69,14],[63,6]].map(([u,v])=>[u,s*v]),
        [[72.5,26*s,4.2]],5),
      web(-39,17,[[-12,47],[-10,69],[-5,76],[7,76],[14,49]].map(([u,v])=>[u,s*v]),[[0,70*s,2.2]],5));
  }
  for(const [y,z] of shieldSeats)
    parts.push(eyeX(-26,y,z,9,3.2,20),between([-48,y*.82,z*.82],[-36,y,z],10,8));
  return parts;
}

// PET 501-000, positions 3/4. Local X is outboard. Seat coordinates come
// from the installed casting, not the square pattern of the front wheel end.
// [mouth X, Y, Z, dY/dX, dZ/dX] in the unmirrored hub frame.
const rearCoverSeats: [number,number,number,number,number][]=[
  [-32.151,36.411,32.749, .00012,-.03487],
  [-31.976,42.391,-24.702,-.00859,.03445],
  [-29.878,-42.206,25.001,.04007,.02351],
  [-29.089,-35.770,-32.673,.01581,.03576],
];

// 986.331.661.20: bowed flanks and three local reliefs in the race opening.
// The four M8 mouths are the datum, not the front-axle bolt pattern. Dimensions
// of the reliefs are estimates from the part photograph and 501-000.
function rearCoverBlank(){
  const plate=outline([[-48.2,0],[-47.1,-12],[-38.1,-49],[38.1,-49],[47.1,-12],[48.2,0],
    [47.1,12],[38.1,49],[-38.1,49],[-47.1,12]],13);
  // Clock the blank to the long axis of the scanned bolt pattern.
  const angle=Math.atan2(7.95,78.39);
  const origin=new THREE.Vector2();
  const contour=plate.getPoints(6).map(p=>p.rotateAround(origin,angle));
  const blank=new THREE.Shape(contour);
  const aperture=new THREE.Path();
  for(let i=0;i<180;i++){
    const a=i*Math.PI/90;
    const relief=Math.min(...[0,178,236].map(t=>Math.abs(Math.sin((a-t*Math.PI/180)/2))));
    const r=38+2.25*(1-THREE.MathUtils.smoothstep(relief,0,.087));
    const u=r*Math.sin(a+angle),v=r*Math.cos(a+angle);
    if(i)aperture.lineTo(u,v);else aperture.moveTo(u,v);
  }
  aperture.closePath();
  blank.holes.push(aperture);
  return blank;
}

// Rear land planes in the fixed V497 frame. These slopes describe the cast
// pads, independently of the drilled axes in rearCoverSeats.
const rearPadSlopes:Pair[]=[[-.0482,-.0208],[-.0378,-.0099],[-.004,-.0398],[-.0519,-.0127]];
function rearCoverBack(y:number,z:number,index:number){
  const [seat,cy,cz]=rearCoverSeats[index], [sy,sz]=rearPadSlopes[index];
  const land=seat+sy*(y-cy)+sz*(z-cz)+.06;
  const ramp=THREE.MathUtils.smoothstep(Math.hypot(y-cy,z-cz),6.7,9.9);
  const relief=-30.16-.033*y-.008*z;
  const outer=THREE.MathUtils.lerp(land,relief,ramp);
  const r=Math.hypot(y,z);
  // Flat annular stop at the bearing. Open the lower outlet toward -Y (WM 425819).
  const drain=y<0 ? .65*(1-THREE.MathUtils.smoothstep(Math.abs(z-.1*y),2.5,5)) : 0;
  return THREE.MathUtils.lerp(-30.985,outer,THREE.MathUtils.smoothstep(r,39.65,y<0?41.05:41.85))+drain;
}

function rearCoverShell(plate:THREE.Shape,face:number){
  const p=cast(plate,4.5,.25,20).rotateY(Math.PI/2).translate(face-2.25,0,0).attributes.position;
  const positions:number[]=[];
  function point(x:number,y:number,z:number):XYZ{
    let index=0,nearest=Infinity;
    for(const [i,[,cy,cz]] of rearCoverSeats.entries()){
      const d=Math.hypot(y-cy,z-cz);
      if(d<nearest){index=i;nearest=d;}
    }
    const dx=(rearCoverBack(y,z,index)-face)*(face-x)/4.5;
    const [,,,dy,dz]=rearCoverSeats[index];
    // Only the wall of each drilled hole follows its own local axis.
    return nearest<5.4?[face+dx,y+dy*dx,z+dz*dx]:[face+dx,y,z];
  }
  // Preserve the bevels and the front face. Retriangulate just the rear cap
  // so the four lands never interpolate across the flat bearing stop.
  const back=face-4.5;
  for(let i=0;i<p.count;i+=3){
    if(p.getX(i)===back&&p.getX(i+1)===back&&p.getX(i+2)===back)continue;
    for(let j=i;j<i+3;j++)positions.push(...point(p.getX(j),p.getY(j),p.getZ(j)));
  }
  const {shape,holes}=plate.extractPoints(20);
  const yz=(p:THREE.Vector2)=>new THREE.Vector2(Math.fround(p.y),Math.fround(-p.x));
  const inner=holes[0].slice(0,-1).map(yz);
  const rim=inner.map(p=>p.clone().setLength(42.4));
  const backPoint=(p:THREE.Vector2)=>point(back,p.x,p.y);
  // Both the race land and the four annular mounting pads need their own
  // support edges; triangulating directly between bores bridges the pads.
  function strip(loop:THREE.Vector2[],outer:THREE.Vector2[]){
    const a=loop.map(backPoint),b=outer.map(backPoint);
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length;
      positions.push(...a[j],...b[j],...b[k],...a[j],...b[k],...a[k]);
    }
    return outer;
  }
  const stop=strip(inner,inner.map(p=>p.clone().setLength(Math.max(39.6,p.length()+.1))));
  const lip=strip(stop,inner.map(p=>p.clone().setLength(41.05)));
  strip(lip,rim);
  const pads=holes.slice(1).map((hole,index)=>{
    const bore=hole.slice(0,-1).map(yz);
    const [,y,z]=rearCoverSeats[index];
    const center=new THREE.Vector2(y,z);
    const pad=bore.map(p=>{
      const q=p.clone().sub(center).setLength(7.4).add(center);
      return q.length()<42.6?q.setLength(42.6):q;
    });
    const seat=strip(bore,pad.map(p=>p.clone().lerp(center,.07)));
    return strip(seat,pad);
  });
  const boundary=shape.map(yz),openings=[rim,...pads];
  const faces=THREE.ShapeUtils.triangulateShape(boundary,openings);
  const pts=[boundary,...openings].flat().map(backPoint);
  for(const [a,b,c] of faces)positions.push(...pts[c],...pts[b],...pts[a]);
  const shell=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  shell.computeVertexNormals();
  return toCreasedNormals(shell,Math.PI/5);
}

function fittedRearCover(x:number){
  const face=-26.5,plate=rearCoverBlank();
  const bolts:Shape[]=[];
  for(const [seat,y,z,dy,dz] of rearCoverSeats){
    const v=y+(face-seat)*dy,w=z+(face-seat)*dz;
    plate.holes.push(new THREE.Path().absarc(-w,v,4.8,0,2*Math.PI,true));
    const head:XYZ=[x+face,rearY+v,rearZ+w];
    const axis=new THREE.Vector3(1,dy,dz).normalize();
    const end=new THREE.Vector3(...head).addScaledVector(axis,-35);
    // M8 x 35, thread root inside the casting; keep the head flat on the cover.
    bolts.push(axisTube(head,end.toArray(),[[0,0],[0,3.95],[face-seat-.4,3.95],
      [face-seat,3.32],[34.5,3.32],[35,2.9],[35,0]]),
      between(head,[head[0]+1,head[1],head[2]],7.4),
      new THREE.CylinderGeometry(7.4,7.4,4.6,6).rotateZ(-Math.PI/2).translate(head[0]+3.3,head[1],head[2]),
      new THREE.CylinderGeometry(6.4,7.4,.6,6).rotateZ(-Math.PI/2).translate(head[0]+5.9,head[1],head[2]));
  }
  const cover=rearCoverShell(plate,face);
  return {cover:[cover.translate(x,rearY,rearZ)],bolts};
}

// The two bores sit diagonally across the top pad, not on the hub centreline.
// PET 501-000 · 7, 991.606.407.01. The casting's probe axis and M6 seat
// are separate datums. Tip and connector profiles are photo/PET estimates.
function rearPickupBody(mount:XYZ){
  const [mx,my,mz]=mount,px=-78.98,pz=18.045;
  const plastic:number[]=[],metal:number[]=[];
  const loop=(fn:(c:number,s:number)=>XYZ)=>Array.from({length:48},(_,i)=>{
    const t=i*Math.PI/24;
    return fn(Math.cos(t),Math.sin(t));
  });
  function join(r:XYZ[],q:XYZ[],out=plastic){
    for(let i=0;i<r.length;i++){
      const j=(i+1)%r.length;
      out.push(...r[i],...q[i],...q[j],...r[i],...q[j],...r[j]);
    }
  }
  function cap(r:XYZ[],holes:XYZ[][],top:boolean,out=plastic){
    const flat=(p:XYZ[])=>p.map(([x,,z])=>new THREE.Vector2(x,z));
    const faces=THREE.ShapeUtils.triangulateShape(flat(r),holes.map(flat));
    const pts=[r,...holes].flat();
    for(const [a,b,c] of faces)out.push(...pts[a],...pts[top?c:b],...pts[top?b:c]);
  }
  const round=(v:number,n:number)=>Math.sign(v)*Math.pow(Math.abs(v),n);
  const base=(x:number,z:number)=>{
    const dx=x-mx,dz=z-mz;
    // The bearing carrier is sloped below the ear; the screw head is flat.
    const relief=THREE.MathUtils.smoothstep(Math.hypot(dx,dz),4.5,7.2);
    return my+.078*dx-.054*dz+.008+.205*relief;
  };
  // Flattened active end facing the inboard magnetic seal. Keep its width;
  // the narrow step in the locked scan is not a sensor diameter reference.
  function stem(depth:number,rx:number,rz:number,n=1){
    return loop((c,s)=>{
      const x=px+.02295*depth+rx*round(c,n),z=pz-.01055*depth+rz*round(s,n);
      return [x,depth?my-depth:base(x,z),z];
    });
  }
  let ring=stem(62.7,1.54,3.3,.52);
  cap(ring,[],false);
  for(const [d,w,h,n] of [[62.35,1.84,3.635,.52],[56,1.84,3.635,.52],[55.7,1.9,3.635,.52],
    [55.3,1.84,3.635,.52],[43,1.84,3.635,.52],[41.7,2.05,3.635,.59],
    [40.5,3.685,3.685,1],[4,3.685,3.685,1],[3,3.95,3.95,1],[2,4.85,4.85,1],[0,4.85,4.85,1]]){
    const next=stem(d,w,h,n);
    join(ring,next);ring=next;
  }
  // Rounded mounting ear, with a separately finished through sleeve.
  const a=Math.atan2(mz-pz,mx-px);
  function flange(inset:number,side:number){
    return Array.from({length:50},(_,i):XYZ=>{
      const ear=i<25,t=a+Math.PI*((i%25)/24+(ear?-.5:.5));
      const radius=(ear?6.22:6.83)-inset;
      const x=(ear?mx:px)+radius*Math.cos(t),z=(ear?mz:pz)+radius*Math.sin(t);
      return [x,side>0?my+4:base(x,z)+inset,z];
    });
  }
  const eye=(r:number,upper:boolean)=>loop((c,s)=>{
    const x=mx+r*c,z=mz+r*s;
    return [x,upper?my+4:base(x,z),z];
  });
  const lower=flange(.36,-1),upper=flange(.36,1);
  const wall=flange(0,-1),lip=flange(0,1);
  for(const p of wall)p[1]+=.36;
  for(const p of lip)p[1]-=.36;
  join(lower,wall);join(wall,lip);join(lip,upper);
  const hole=eye(4.43,false),bore=eye(4.43,true);
  const contact=eye(5.47,false);
  cap(lower,[ring,contact],false);cap(contact,[hole],false);join(bore,hole);
  const outer=eye(4.41,false),rim=eye(4.41,true),entry=eye(3.24,false),exit=eye(3.24,true);
  join(outer,rim,metal);join(exit,entry,metal);
  cap(outer,[entry],false,metal);cap(rim,[exit],true,metal);

  // Curved neck into an open keyed, two-contact receptacle. The electric
  // plug and lead shown separately in WM 451519 are not part of this mesh.
  const tilt=.74;
  function neck(dx:number,dy:number,angle:number,w:number,h:number,n:number){
    return loop((c,s)=>{
      const u=round(c,n)*w;
      return [px+dx+u*Math.cos(angle),my+dy+u*Math.sin(angle),pz+round(s,n)*h];
    });
  }
  ring=neck(0,4,0,5.35,5.55,.8);
  cap(upper,[ring,bore],true);
  function extend(next:XYZ[]){join(ring,next);ring=next;}
  extend(neck(0,4.65,0,5.15,5.35,.73));
  extend(neck(0,5.2,0,4.8,5.05,.6));
  // Recess between the longitudinal webs below the socket.
  function web(r:XYZ[]){
    for(const p of r){
      const d=Math.abs(p[2]-pz);
      if(p[0]<px)p[0]+=1.25*(1-THREE.MathUtils.smoothstep(d,2.4,3.25));
    }
    return r;
  }
  extend(neck(0,6,0,4.8,5.05,.6));
  extend(web(neck(0,6.4,0,4.8,5.05,.6)));
  extend(web(neck(0,12.6,0,4.8,5.05,.6)));
  extend(web(neck(-.5,15.3,.34,4.8,5.05,.6)));
  function socket(t:number,w:number,h:number,n=.62){
    return neck(-1.9-t*Math.sin(tilt),17.6+t*Math.cos(tilt),tilt,w,h,n);
  }
  extend(web(socket(0,4.8,5.05)));
  extend(web(socket(3.5,4.8,5.05)));
  extend(socket(4,4.8,5.05));
  extend(socket(4.6,6.54,6.38));
  extend(socket(5.4,6.68,6.5));
  extend(socket(26.3,6.68,6.5));
  extend(socket(26.7,6.38,6.2));
  extend(socket(26.7,5.1,5.28));
  extend(socket(26.3,4.9,5.1));
  extend(socket(12,4.9,5.1));
  const pins=[-2.4,2.4].map(z=>{
    const pin=(t:number,r:number)=>socket(t,r,.5,.36).map(([x,y,v]):XYZ=>[x,y,v+z]);
    const foot=pin(12,.82),end=pin(22,.82),tip=pin(22.6,.55);
    join(foot,end,metal);join(end,tip,metal);cap(tip,[],true,metal);
    return foot;
  });
  cap(ring,pins,true);
  function finish(vertices:number[]){
    const g=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    return toCreasedNormals(g,Math.PI/5);
  }
  return {sensor:[finish(plastic)],contacts:[finish(metal)]};
}

function fittedRearPickup(){
  const y=91.5,mount:XYZ=[-89.82,y,4.36];
  // M6 x 16 with recessed hex socket. Only the hidden pilot is reduced
  // to the narrow blind bore in the frozen mesh.
  const head=new THREE.Shape().absarc(0,0,4.75,0,2*Math.PI,false);
  const socket=new THREE.Path();
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,u=2.98*Math.cos(a),v=2.98*Math.sin(a);
    if(i)socket.lineTo(u,v);else socket.moveTo(u,v);
  }
  socket.closePath();head.holes.push(socket);
  const [sx,,sz]=mount;
  const screw=[between([sx+.72,y-12,sz-.46],mount,1.17),between(mount,[sx,y+4,sz],2.94),
    between([sx,y+4,sz],[sx,y+6,sz],5),
    cast(head,4,.22,16).rotateX(Math.PI/2).translate(sx,y+8,sz)];
  return {...rearPickupBody(mount),screw};
}

function rearWheelEnd(x:number,fitted:boolean){
  const {hub,bearing,seals,fastener,bolts}=wheelEnd(x,rearY,rearZ);
  const shoulder=hub[1].attributes.position;
  for(let i=0;i<shoulder.count;i++){
    const dx=shoulder.getX(i)-x;
    if(dx>40)shoulder.setX(i,x+40+(dx-40)*.19);
  }
  hub[1].computeVertexNormals();
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3+.24;
    const pilot=new THREE.Shape().absarc(0,0,33.8,a-.47,a+.47,false);
    pilot.absarc(0,0,29.1,a+.47,a-.47,true).closePath();
    hub.push(cast(pilot,12,.7,10).rotateY(Math.PI/2).translate(x+48,rearY,rearZ));
  }
  const encoder=axisTube([x,rearY,rearZ],[x+1,rearY,rearZ],
    [[-73,27.4],[-73,28.5],[-72.65,29],[-72.65,33.1],[-73,33.5],[-73,35.1],[-71.1,35.1],[-71.1,27.4]]);
  const bearingParts:Shape[]=[...bearing];
  const race:Finish[]=[[bearingParts,steel],[[seals[1]],rubber],[[encoder],0x56382e]];
  if(fitted){
    // Two shielded rows between the existing races. The hub and nut keep
    // their original drive-stub and brake-disc mating planes.
    for(const row of [-62,-42])for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      bearingParts.push(new THREE.SphereGeometry(2.95,12,8).translate(x+row,rearY+31*Math.cos(a),rearZ+31*Math.sin(a)));
    }
    const center:XYZ=[x,rearY,rearZ],out:XYZ=[x+1,rearY,rearZ];
    fastener.push(axisTube(center,out,[[46.5,11.3],[46.5,15],[47,15],[48,14],[48,11.3]]));
    hub.push(axisTube(center,out,[[26.9,35],[26.9,45],[27.9,45],[28,44],[28,35]]));
    return {hub,fastener,race,...fittedRearCover(x)};
  }
  const retainer=outline([[-49,0],[-48,-19],[-45,-44],[-37,-46],[37,-46],[45,-44],
    [48,-19],[49,0],[48,19],[45,44],[37,46],[-37,46],[-45,44],[-48,19]],9);
  const aperture=new THREE.Path().absarc(0,0,40.1,-1.13,1.13,false);
  aperture.absarc(0,0,40.1,Math.PI-1.13,Math.PI+1.13,false).closePath();
  retainer.holes.push(aperture);
  for(const u of [-39,39])for(const v of [-38,38])
    retainer.holes.push(new THREE.Path().absarc(u,v,5,0,2*Math.PI,true));
  const cover=[cast(retainer,4,.6,14).rotateY(Math.PI/2).translate(x-29,rearY,rearZ)];
  return {hub,fastener,cover,bolts,race};
}

function rearRotor(x:number,spy:boolean,right:boolean){
  const {radius,outer,inner}=rearDiscSize(spy);
  const profile:Pair[]=[[inner,90],[inner,98.25],[outer,98.25],[outer+1,96],[outer+3,95],
    [14,95],[17,94.5],[44,85.5],[47,84.5],[47.85,82.5],[47.85,81.5],[40,81.5],[40,80],
    [38,82],[15,89.5],[13,90]];
  const drills:XYZ[]=[],fins:Shape[]=[];
  const rows=spy?24:20,pitch=Math.PI*2/rows,hand=right&&!spy?-1:1;
  const width=outer-inner-15;
  for(let i=0;i<rows;i++){
    for(let j=0;j<2;j++){
      const base=(i+j*.5)*pitch;
      for(let k=0;k<4-j;k++){
        const t=(k+j*.5)/3,rad=106+(radius-114)*t,a=base+hand*pitch*.4*t;
        drills.push([rad*Math.sin(a),rad*Math.cos(a),2.4]);
      }
      const points:Pair[]=[];
      for(const edge of [-1,1]){
        for(let n=0;n<=6;n++){
          const t=(edge<0?n:6-n)/6,rad=99+(radius-101)*t;
          const a=base+pitch*.25+hand*pitch*.4*(rad-106)/(radius-114)+edge*1.55/rad;
          points.push([rad*Math.sin(a),rad*Math.cos(a)]);
        }
      }
      const shape=new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
      fins.push(new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false}).rotateY(Math.PI/2)
        .translate(x+inner+7.5,0,0));
    }
  }
  return rotorGeometry(x,radius,inner,spy,outer,rearY,rearZ,{profile,drills,fins});
}

function rearUpright(x:number,spy:boolean,right:boolean,profile:boolean,fitted:boolean):RunningGroup {
  const {disc,fasteners}=rearRotor(x,spy,right);
  const {hub,race,fastener,cover,bolts}=rearWheelEnd(x,fitted);
  const face=profile?sportCarrierFace:x;
  const casting=fitted?[]:rearCarrier(profile?rearCoilAxis(right):undefined,face,!spy);
  const {sensor,screw,contacts}=fitted?fittedRearPickup():{
    contacts:[],
    sensor:[between([-86,31,0],[-86,66,0],4.8),between([-86,31,0],[-73,31,0],3.2),
    deck([[-94,-27],[-78,-27],[-78,7],[-94,7]],65,4,[[-86,-20,3.2]],5,.5),
    between([-86,67,0],[-103,82,9],7,9),boxAt(-107,85,11,17,15,18)],
    screw:[between([-86,51,-20],[-86,67,-20],3),between([-86,67,-20],[-86,72,-20],5)]
  };
  for(const g of casting)g.translate(face,rearY,rearZ);
  for(const g of [...sensor,...screw,...contacts])g.translate(x,rearY,rearZ);
  const pickup:Finish[]=[[sensor,rubber]];
  if(contacts.length)pickup.push([contacts,steel]);
  return [[[casting,0xb6b8b7]],[[hub,steel]],race,[[fastener,iron]],[[cover,steel]],
    [[bolts,iron]],pickup,[[screw,steel]],
    [[disc[0],iron],[disc[1],iron],[disc[2],steel]],[[fasteners,steel]]];
}

const shieldSeats=[1.05,2.10,4.18,5.23].map((a):Pair=>[84*Math.sin(a),84*Math.cos(a)]);
function rearBrakeSpec(fit:FrontFit){
  if(fit.version==="spyder")return "981SP";
  if(fit.version==="boxster-sport"&&fit.inlet==="011")return "009";
  return fit.blade;
}

function rearBrakePart(target:string,id:BrakeId,fit:FrontFit){
  const spec=rearBrakeSpec(fit),spy=spec==="981SP",left=target.endsWith("L");
  const side=left?"左":"右";
  const row=(pos:number,name:string,oem:string,group="603-000",alternate="")=>({
    target,name:side+name,pos:group+" · "+pos,oem,alternate,successor:null,eur:undefined
  });
  switch(id){
    case "caliper":return row(spy?3:5,"后固定制动钳",!spec?"":(spy?"991":"986")+".352."+(left?"423":"424")+
      (spy?".13":spec==="008"?".02":".10"),"603-000","−450");
    case "bootSet":return row(9,"后制动钳活塞防尘罩套件 · "+(spy?"32":"28")+" mm",
      spy?"996.351.915.00":"951.352.917.00");
    case "boot30":return spy?undefined:row(9,"后制动钳活塞防尘罩套件 · 30 mm","951.352.917.01");
    case "pads":return row(spy?4:6,"后制动摩擦片",spy?"991.352.939.04":"987.352.939.03","603-000","后轴成套供应");
    case "shield":return row(spy?8:3,"后制动盘挡板",left?"981.352.801.02":"981.352.802.02",spy?"501-000":"603-000");
    case "screws":return row(spy?10:4,"后挡板及支架固定螺栓","999.217.116.01",spy?"501-000":"603-000","M6×16");
    case "mount":return row(spy?9:left?10:11,"后制动管路支架",left?"981.355.501.01":"981.355.502.01","604-010");
    case "bolts":return row(8,"后制动钳螺栓",spy?"999.067.053.09":"999.073.402.01","603-000",spy?"M12×1.5×85":"M12×1.5×72");
    case "pins":return row(spy?10:11,spy?"后制动片扩张弹簧":"后制动片固定件",spy?"970.352.959.00":"996.352.959.01");
    case "bridge":return row(spy?11:12,"后制动钳连接管",spy?"970.352.961.00":left?"996.352.961.00":"996.352.962.00");
    case "valve":return row(spy?12:13,"后制动钳排气阀",spy?"8A0.615.273":"997.352.919.00");
    case "cap":return row(spy?13:14,"后排气阀防尘帽",spy?"211.611.483":"930.351.927.00");
    case "pipe":return row(spy?11:7,"后制动钳管路","981.355."+(left?"581":"582")+(spy?".04":".02"),"604-010");
    case "center":case "underbody":{
      const center=id==="center",year=fit.year;
      const pos=center?(left?2:1):(spy?4:3)+(left?0:1);
      const name=center?"后制动硬管 · 中段":"后制动硬管 · 底板后段";
      const base=center?(left?"991.355.177.":"991.355.179."):(left?"981.355.189.":"981.355.190.");
      const exact=(suffix:string)=>row(pos,name,base+suffix,"604-010");
      const options=(...bands:string[])=>row(pos,name,"","604-010",
        "待核对 · "+bands.map(s=>base+s).join("；"));
      if(center){
        if(spy||year>=2015)return exact(left?"13":"11");
        if(year===2014)return left?
          options("03 至 01-08","10 01-09 至 04-27","12 04-28 至 10-20","13 自 10-21"):
          options("04 至 01-08","10 01-09 至 10-20","11 自 10-21");
        if(!left&&year===2012)return options("03 至 07-14","04 自 07-16");
        return exact(left?"03":"04");
      }
      if(spy)return left?options("08","10"):exact("06");
      if(year>=2016)return exact(left?"08":"06");
      if(year===2015)return left?options("09 至 02-16","08 自 02-17"):options("05 至 02-16（弃用）","06 自 02-17");
      if(year===2014)return left?
        options("04 至 04-25","06 04-28 至 10-20","09 自 10-21"):options("03 至 10-20","05 自 10-21（弃用）");
      if(!left&&year===2012)return options("02 至 07-14","03 自 07-16");
      return exact(left?"04":"03");
    }
    case "hose":return row(spy?13:12,"后制动软管",spy?"991.355.137.01":"","604-010",spy?"":"装车版本待核对");
    case "clip":return row(spy?8:6,"后制动软管止动弹簧","997.355.331.00","604-010");
    case "wear":return row(spy?5:7,"后制动片磨损指示导线",spy?"991.609.183.00":"981.609.163.00");
    case "parkUpper":case "parkLower":return row(1,"后驻车制动蹄 · "+(id==="parkUpper"?"上":"下"),
      spy?"971.698.533.D":"971.698.533.C","603-005",spy?
        "整轴 4 件套。原装按生产日期：至 2016-05-13 为 298.698.533；自 2016-05-16 为 971.698.533。" : "整轴 4 件套，不单独计价");
    case "parkAdjust":return row(2,"驻车制动蹄调节螺栓","298.609.723","603-005");
    case "parkShort":return row(3,"驻车制动蹄拉力弹簧 · 调节端","298.609.717","603-005");
    case "parkDouble":return row(4,"驻车制动蹄拉力弹簧 · 执行端",spy?"298.609.715":"970.352.723.00","603-005");
    case "parkTop":case "parkBottom":return row(5,"驻车制动蹄压力弹簧 · "+(id==="parkTop"?"上":"下"),"298.609.583","603-005");
    case "parkMotor":return row(6,"驻车制动执行器（伺服马达）",
      spy?(left?"298.609.404":"298.609.403"):(left?"970.352.092.05":"970.352.091.05"),"603-005",
      spy?"按 981 Spyder PET 603-005；PETKA 导出左右标注相反，待实车核对":"");
    case "parkBolts":return row(7,"驻车执行器密配螺栓（2 件）","999.073.452.01","603-005","M8 × 38");
    case "guide":return row(16,"后磨损导线支架","944.612.627.00");
  }
}

function caliperLetters(x:number,z:number,right:boolean){
  const marks:Shape[]=[];
  const strokes=[
    [[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],
    [[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],
    [[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5],[.52,.5,1,0]],
    [[0,0,1,0],[1,0,1,.5],[1,.5,0,.5],[0,.5,0,1],[0,1,1,1]],
    [[1,0,0,0],[0,0,0,1],[0,1,1,1]],
    [[0,0,0,1],[0,.5,1,.5],[1,0,1,1]],
    [[0,0,1,0],[0,0,0,1],[0,.5,.9,.5],[0,1,1,1]]
  ];
  const sign=right?-1:1;
  strokes.forEach((lines,j)=>{
    for(const [a,b,c,d] of lines){
      const u=(c-a)*8,v=(d-b)*7;
      marks.push(new THREE.BoxGeometry(.36,Math.hypot(u,v)+1.1,1.25).rotateX(Math.atan2(v,u*sign))
        .translate(x,(j*11-37+4*(a+c))*sign,z+(b+d-1)*3.5));
    }
  });
  return marks;
}

function parkingShoe(sign:number):Finish[]{
  const arc=(lo:number,hi:number,a:number,b:number,w:number)=>{
    const path=new THREE.Shape().absarc(0,0,hi,a,Math.PI-b,false);
    path.absarc(0,0,lo,Math.PI-b,a,true).closePath();
    return cast(path,w,.23,25).rotateY(-Math.PI/2).translate(8,0,0);
  };
  const web=new THREE.Shape().absarc(0,0,82.6,.27,Math.PI-.28,false);
  web.lineTo(-78,20).lineTo(-67,20).lineTo(-64,25)
    .quadraticCurveTo(-58,39,-48,48).quadraticCurveTo(-40,55,-28,63)
    .quadraticCurveTo(-23,66,-17,63).lineTo(-11,59)
    .quadraticCurveTo(-8,57,-5,57).lineTo(5,57)
    .quadraticCurveTo(9,57,12,59).lineTo(17,63)
    .quadraticCurveTo(21,66,26,64).quadraticCurveTo(48,52,57,34)
    .lineTo(61,21).lineTo(77,21).lineTo(79,24).closePath();
  web.holes.push(outline([[-6.5,67],[6.5,67],[6.5,73],[-6.5,73]],3));
  web.holes.push(outline([[27,72],[35,65],[47,56],[50,58],[45,65],[34,72]],3));
  for(const s of [-1,1])web.holes.push(new THREE.Path().absarc(s*49,53,3.4,0,2*Math.PI,true));
  const plate=cast(web,4,.55,7).rotateY(-Math.PI/2).translate(6,0,0);
  const band=arc(82.3,84.65,.255,.26,25);
  const lining=arc(85,89.12,.43,.385,24.5);
  if(sign<0){
    plate.rotateZ(Math.PI).translate(12,0,0);
    for(const part of [band,lining])part.rotateZ(Math.PI).translate(16,0,0);
  }
  return [[[plate,band],iron],[[lining],0x514a42]];
}

function parkingCoil(x:number,y:number,z:number,axial:boolean,length:number,r:number,turns:number,wire:number){
  const points=Array.from({length:turns*14+1},(_,i)=>{
    const t=i/(turns*14),a=t*2*Math.PI*turns,h=length*t,v=r*Math.sin(a);
    return new THREE.Vector3(x+(axial?h:v),y+(axial?v:h),z+r*Math.cos(a));
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),turns*16,wire,8);
}

function parkingAdjuster(spy:boolean){
  const turn=(profile:Pair[])=>axisTube([6,0,69],[6,1,69],profile);
  const gear:Pair[]=[];
  for(let j=0;j<12;j++){
    for(const [offset,r] of [[-.5,7.3],[-.23,9.7],[.23,9.7]]){
      const a=(j+offset)*Math.PI/6;
      gear.push([r*Math.cos(a),r*Math.sin(a)]);
    }
  }
  const wheel=outline(gear,.5);
  wheel.holes.push(new THREE.Path().absarc(0,0,4,0,2*Math.PI,true));
  const parts=[cast(wheel,5.2,.4,3).rotateX(Math.PI/2).translate(6,-6,69),
    turn([[-19,0],[-19,5.3],[-14,5.3],[-13,4.2],[-10,4.2],[-9,6.1],[-3,6.1],
      [-2,5.4],[3,5.4],[4,4.1],[5,4.1],[5,7],[13,7],[15,6],[16,5.5],[19,5.5],[19,0]])];
  for(const end of [-1,1])for(const side of [-1,1]){
    const fork=outline([[2.5,-4.8],[4,-3.8],[5.3,0],[4,3.8],[2.5,4.8]].map(([u,v])=>[side*u,v]),.65);
    parts.push(cast(fork,6,.25).rotateX(Math.PI/2).translate(6,end*21,69));
  }
  if(spy)for(const g of parts)g.rotateX(Math.PI).translate(0,0,138);
  return parts;
}

function parkingActuator(spy:boolean):{parkMotor:Finish[];parkBolts:Finish[]}{
  const z=-72.5;
  const turn=(profile:Pair[])=>axisTube([0,0,z],[1,0,z],profile);
  const flange=outline([[-16,0],[-13,-15],[-9,-31],[-5,-34],[5,-34],[9,-31],
    [13,-15],[16,0],[13,15],[9,31],[5,34],[-5,34],[-9,31],[-13,15]],6);
  const bolts:Shape[]=[];
  for(const s of [-1,1]){
    flange.holes.push(new THREE.Path().absarc(0,s*26,5.15,0,2*Math.PI,true));
    bolts.push(between([-49.5,26*s,z],[-11.5,26*s,z],3.9),
      eyeX(-10.5,26*s,z,7.1,3.7,2),between([-10,26*s,z],[-5.5,26*s,z],6.5));
  }
  const housing:Shape[]=[cast(flange,7,.85,9).rotateY(-Math.PI/2).translate(-15,0,z),
    turn([[-60,0],[-60,15.8],[-59,16.5],[-48,16.5],[-46,15],[-31,15],[-24,16],
      [-19,17],[-14,17],[-11,15],[-5,14.2],[3,13],[7,10],[7,0]]),
    axisTube([6,0,z],[6,1,z],[[-19,0],[-19,6.5],[-17,9],[-15,9],[-14,11],[14,11],
      [15,9],[17,9],[19,6.5],[19,0]])];
  const cap=outline([[-8,-11],[6,-11],[9,-7],[9,7],[6,11],[-8,11]],2.5);
  housing.push(cast(cap,5,.9).rotateY(-Math.PI/2).translate(16,0,z));
  for(const s of [-1,1]){
    const rib=outline([[-39,10],[-18,10],[-18,19],[-22,18.5],[-26,16.5]].map(([a,b])=>[a,s*b]),2);
    housing.push(cast(rib,5,1).translate(0,0,z),eyeX(-15,26*s,z,8.6,4.3,7.2));
    for(const t of [-1,1]){
      const jaw=outline([[2.5,18],[5.5,18],[4.8,23],[2.5,23]].map(([a,b])=>[6+t*a,s*b]),.5);
      housing.push(cast(jaw,7,.4).translate(0,0,z));
    }
  }
  const motor=turn([[-122,0],[-122,6],[-121,7.5],[-118,7.5],[-118,12.5],[-116,14.5],
    [-109,14.5],[-108,15],[-106,15],[-105,14.7],[-66,14.7],[-65,15.5],[-60,15.5],[-60,0]]);
  const body=outline([[-120,13],[-117,9],[-88,9],[-88,16],[-98,22],[-108,22]],3);
  const latch=outline([[-119,24],[-106,24],[-107,27],[-118,27]],.8);
  const mouth=outline([[-8,-5],[8,-5],[8,3],[5,6],[-5,6],[-8,3]],2);
  mouth.holes.push(outline([[-6,-3],[6,-3],[6,2],[4,4],[-4,4],[-6,2]],1.5));
  const plug:Shape[]=[cast(body,12,.8).translate(0,0,z),
    cast(mouth,23,.45).rotateY(-Math.PI/2).translate(-119,19,z),
    cast(latch,5,.4).translate(0,0,z)];
  if(spy)for(const g of plug)g.translate(0,0,-z).rotateX(Math.PI).translate(0,0,z);
  return {parkMotor:[[housing,alloy],[[motor],rubber],[plug,graphite]],parkBolts:[[bolts,steel]]};
}

function parkingGeometry(spy:boolean){
  const retain=(s:number):Finish[]=>{
    const y=s*70;
    const coil=parkingCoil(9,y,0,true,13,5.4,4,1.05);
    const hook=brakeTube([[9,y,5.4],[8.8,y-4,3.7],[9,y-5,0],[9,y-2,0],[5,y,0],
      [-15,y,0],[-19,y,1],[-20,y,4],[-18,y,6],[-13,y,6]],1.05);
    return [[[hook,coil],steel]];
  };
  const tension=(side:number):Finish[]=>{
    const z=49*side,r=side>0?3.5:4.2;
    const spring=side>0?[parkingCoil(15,-29,z,false,58,r,25,1.06)]:
      [parkingCoil(15,-39,z,false,12,r,5,1.1),parkingCoil(15,27,z,false,12,r,5,1.1),
        between([15,-27,z+r],[15,27,z+r],1.1)];
    for(const s of [-1,1]){
      spring.push(brakeTube([[15,(side>0?29:39)*s,z+r],[15,44*s,z+r],[15,49*s,z],
        [12,53*s,z],[6,53*s,z],[2,53*s,z],[1,50*s,z],[3,47*s,z]],1.08));
    }
    return [[spring,side>0?0x7d8587:0x8c7658]];
  };
  return {
    parkUpper:parkingShoe(1),parkLower:parkingShoe(-1),parkAdjust:[[parkingAdjuster(spy),steel]],
    parkShort:tension(1),parkDouble:tension(-1),parkTop:retain(1),parkBottom:retain(-1),
    ...parkingActuator(spy)
  } satisfies Record<typeof parkIds[number],Finish[]>;
}

function rearPad(spy:boolean,face:number,sign:number,lining:Shape[],plates:Shape[]){
  const r=spy?165:149.5,h=spy?76:73,w=(spy?93.75:56)-.45;
  const t=spy?16.2:15.5,back=4.5,top=r+(spy?12:16)-.45,base=top-h+.9;
  const length=spy?67:46;
  const sym=(points:Pair[]):Pair[]=>[...points,...points.slice().reverse().map(([z,y]):Pair=>[z,-y])];
  const shape=outline(sym([[base+9,9],[base+6,length*.58],[base,length-5],[base,w-5],
    [base+4,w],[base+18,w],[base+22,w-4],[base+22,length+1],[top-5,length+1],
    [top,length-2],[top,length-8],[top-4,length-11],[r-1,length-12],[r+1,11],
    [r+5,8],[r+5,4],[r-4,3]]),2.3);
  for(const s of [-1,1]){
    const y=(w-(spy?11:7))*s;
    shape.holes.push(outline([[base+4,y-4],[base+4,y+4],[base+17,y+4],[base+17,y-4]],4));
  }
  const slab=(s:THREE.Shape,x:number,width:number,edge:number)=>
    cast(s,width,edge,3).rotateY(-Math.PI/2).translate(face+sign*(x+width/2+.25),0,0);
  plates.push(slab(shape,t-back,back,.45));
  for(const side of [-1,1]){
    const y=side*(length-5),z=top-6;
    const weight=new THREE.LatheGeometry([[0,t-back-9],[5,t-back-9],[6,t-back-8],[6,t-back],[0,t-back]]
      .map(([radius,offset])=>new THREE.Vector2(radius,offset)),24);
    plates.push(weight.rotateZ(-sign*Math.PI/2).translate(face+sign*.25,y,z));
  }
  const material=outline(sym([[105,8],[103,length*.55],[base+5,length-7],[base+9,length-2],
    [Math.sqrt((r-5)**2-length**2)-5,length-2],[Math.sqrt((r-5)**2-length**2),length-6],
    [r-9,length*.52],[r-6,9],[r-11,5]]),3);
  lining.push(slab(material,0,t-back,.85));
}

class BendStations extends THREE.CatmullRomCurve3 {
  override getUtoTmapping(u:number){return u;}
}

function formedLine(points:THREE.Vector3[],radius:number){
  const last=points.length-1,stations=[points[0]];
  for(let i=1;i<last;i++){
    const corner=points[i],a=points[i-1],b=points[i+1];
    const reach=Math.min(23,.4*corner.distanceTo(a),.4*corner.distanceTo(b));
    const trim=(end:THREE.Vector3)=>corner.clone().lerp(end,reach/corner.distanceTo(end));
    stations.push(...new THREE.QuadraticBezierCurve3(trim(a),corner,trim(b)).getPoints(5));
  }
  stations.push(points[last]);
  return new THREE.TubeGeometry(new BendStations(stations),stations.length-1,radius,10);
}

function rearFeeds(x:number,right:boolean):Record<"center"|"underbody",Finish[]>{
  const sign=right?-1:1,u=right?483:507,lane=right?-122:-102;
  const joint:XYZ=[lane,74,-310],wheel=sign*(x-263),h=rearY+115,z=rearZ+157;
  const line=(path:XYZ[]):Finish[]=>{
    const points=path.map(([a,b,c])=>new THREE.Vector3(sign*a-x,b-rearY,c-rearZ));
    const last=points.length-1,tube=formedLine(points,2.375);
    const socket=(i:number,j:number)=>axisTube(points[i].toArray(),points[j].toArray(),
      [[0,2.375],[0,6.3],[1,6.8],[9,6.8],[10,6.1],[10,4.2],[13,4.2],[14,3.5],[14,2.375]]);
    return [[[tube],iron],[[socket(0,1),socket(last,last-1)],steel]];
  };
  const k=right?0:20;
  const center=line([[u,481.4,1322],[u,524,1322],[u,524,1210-k],[u,370,1210-k],
    [356+k,257,1080],[356+k,132,784],[356+k,83,660-k],[275,83,660-k],
    [224,73,632-k],[-47,73,632-k],[lane,73,557-k],[lane,73,114],[lane,74,68],joint]);
  const rear:XYZ[]=right?
    [[lane,74,-371],[-161,74,-412],[-161,87,-477],[-202,87,-513],[-242,87,-513],
      [-257,103,-545],[-320,103,-545],[-343,133,-611],[-343,156,-686],
      [-390,182,-755],[-407,270,-899],[-419,h,-1008]]:
    [[lane,74,-374],[-65,74,-399],[-65,105,-444],[-15,105,-444],[12,88,-469],
      [133,88,-469],[164,88,-500],[327,88,-500],[327,88,-598],[372,128,-656],
      [372,141,-716],[392,178,-764],[392,271,-907],[420,h,-1003]];
  return {center,underbody:line([joint,...rear,[sign*420,h,z],[wheel,h,z]])};
}

function rearBrakeGeometry(x:number,spy:boolean,right=false){
  const {radius:r,outer,inner}=rearDiscSize(spy);
  const sector=(dx:number,width:number,lo:number,hi:number,a:number,b:number,bore?:Pair)=>{
    const s=new THREE.Shape().absarc(0,0,hi,a,b,false);
    s.absarc(0,0,lo,b,a,true).closePath();
    if(bore)s.holes.push(new THREE.Path().absarc(...bore,3.3,0,Math.PI*2,true));
    return new THREE.ExtrudeGeometry(s,{depth:width,bevelEnabled:false,curveSegments:Math.max(8,Math.ceil((b-a)*12))})
      .rotateY(-Math.PI/2).translate(dx+width/2,0,0);
  };
  const web=(dx:number,w:number,border:Pair[],holes:XYZ[]=[],edge=.7)=>{
    const shape=outline(border,Math.min(7,w));
    for(const [z,y,b] of holes)shape.holes.push(new THREE.Path().absarc(z,y,b+edge,0,Math.PI*2,true));
    return cast(shape,w,edge,10).rotateY(-Math.PI/2).translate(dx,0,0);
  };
  const span=(start:number,end:number,y:number,z:number,radius:number,sides=24)=>
    new THREE.CylinderGeometry(radius,radius,Math.abs(end-start),sides).rotateZ(Math.PI/2).translate((start+end)/2,y,z);
  const boots:Shape[]=[],largeBoots:Shape[]=[];
  const shell:Shape[]=[],pistons:Shape[]=[],lining:Shape[]=[],plates:Shape[]=[],pins:Shape[]=[];
  const bolts:Shape[]=[],valves:Shape[]=[],caps:Shape[]=[],bridge:Shape[]=[];
  const mid=(outer+inner)/2,thickness=outer-inner;
  const reach=spy?81:61,z=r-(spy?34:26);
  for(const s of [1,-1]){
    const face=s>0?outer:inner;
    const at=(distance:number)=>face+s*distance;
    rearPad(spy,face,s,lining,plates);
    const d=s>0?14:18;
    const half:Pair[]=[[z-18,6],[z-21,25],[z-24,reach-15],[z-21,reach-3],
      [z-13,reach+5],[z+5,reach+5],[r-8,reach-3],[r+5,reach-14],[r+10,reach-23],[r+10,7]];
    const border:Pair[]=[...half,...half.slice().reverse().map(([u,v]):Pair=>[u,-v])];
    shell.push(web(at(19+d/2),d,border,[],2.3));
    for(const end of [-1,1]){
      const y=end*(spy?32:23),bore=spy?16:end===1?14:15;
      const start=(spy?16.2:15.5)+.25;
      pistons.push(span(at(start),at(20),y,z,bore));
      const boot=axisTube([face,y,z],[face+s,y,z],[[start+.1,bore],[start+.1,bore+.8],
        [start+.65,bore+1.5],[18,bore+1.7],[17.4,bore+2.5],[17.5,bore+3.4],
        [18,bore+3.9],[19.2,bore+3.9],[19.2,bore+2.2],[18.7,bore+1],[18.7,bore]]);
      (bore===15?largeBoots:boots).push(boot);
      shell.push(axisTube([face,y,z],[face+s,y,z],[[19,bore],[19,bore+4],[23,bore+6],
        [27,bore+6],[31,bore+5],[33,bore+3],[34,bore],[34,0],[21,0],[21,bore]]));
      const u=end*(reach-2);
      shell.push(eyeX(at(26),u,z+2,9,4,16));
      if(s>0)pistons.push(span(at(30),at(35),u,z+2,5,6));
    }
    if(s>0){
      const flat:Pair[]=[[z-11,-reach+13],[z-5,-reach+5],[z+12,-reach+9],[r-3,-32],
        [r+1,0],[r-3,32],[z+12,reach-9],[z-5,reach-5],[z-11,reach-13],[z-6,0]];
      shell.push(web(at(33),6,flat,[],1.7));
    }
    if(s>0||spy){
      const u=at(26),w=z+2;
      valves.push(between([u,reach-2,w],[u,reach+11,w],5),between([u,reach+11,w],[u,reach+17,w],3));
      caps.push(bush(u,reach+16,w,5.4,2.9,8),between([u,reach+20,w],[u,reach+22,w],5.4,4));
    }
    const angle=s*(spy ? .445 : .36);
    shell.push(sector(mid,thickness+48,r+2,r+13,angle-.092,angle+.092),
      sector(mid,thickness+40,r+12,r+15,angle-.074,angle+.074));
    for(const dx of [inner-22,outer+22]){
      const flank:Pair[]=[[r-22,reach-19],[r-14,reach+2],[r-5,reach+6],[r+7,reach-7],
        [r+10,reach-26],[r+1,reach-28]];
      shell.push(web(dx,12,flank.map(([u,v])=>[u,s*v]),[],2));
    }
    const y=58*s;
    const end=-32.5,head=end-(spy?85:72);
    const ear=outline([[86,y-8],[93,y-14],[110,y-14],[z+5,y-9],[z+6,y+9],[110,y+14],[92,y+13],[86,y+6]],6);
    ear.holes.push(new THREE.Path().absarc(99,y,7.3,0,Math.PI*2,true));
    const rib:Pair[]=[[104,y-7],[z+6,y-7],[z+8,y+7],[104,y+7]];
    shell.push(web((head-74)/2,Math.abs(head+74)-3,rib,[],1.6),
      cast(ear,16,.9).rotateY(-Math.PI/2).translate(-74,0,0),
      eyeX((head-65.5)/2,y,99,12,6.4,-65.5-head),
      web(-61,29,[[114,y-9],[z+8,y-8],[z+8,y+9],[114,y+9]],[],2));
    bolts.push(span(head,end,y,99,5.9),eyeX(head-5,y,99,9.5,4.5,10),span(head-4,head,y,99,5));
  }
  const springWidth=spy?28:22,leg=thickness/2+(spy?14:13);
  if(!spy)pins.push(span(inner-26,outer+26,0,r+5,3.2),span(outer+26,outer+30,0,r+5,5));
  for(const s of [-1,1]){
    const blade=outline([[-leg-1,r-1],[-leg+1,r-1],[-leg+2,r+3],[-7,r+7],[7,r+7],
      [leg-2,r+3],[leg-1,r-1],[leg+1,r-1],[leg,r+5],[7,r+9],[-7,r+9],[-leg,r+5]],1);
    pins.push(cast(blade,5,.35).rotateX(Math.PI/2).translate(mid,s*springWidth,0));
  }
  const tongue=outline([[-6,-springWidth],[6,-springWidth],[8,-7],[8,7],[6,springWidth],
    [-6,springWidth],[-8,7],[-8,-7]],3);
  for(const s of [-1,1])tongue.holes.push(outline([[-3,s*6],[3,s*6],[3,s*17],[-3,s*17]],3));
  pins.push(cast(tongue,2,.35).translate(mid,0,r+8));
  const shield:Shape[]=[sector(-25,1.8,96,r+1,.86,Math.PI*2-.86),
    sector(-23,4,95,98,.86,Math.PI*2-.86),sector(-23,6,r-1,r+2,.86,Math.PI*2-.86),
    sector(-27,3,r-12,r-7,1.04,Math.PI*2-1.04)];
  const screws:Shape[]=[];
  for(const [y,z] of shieldSeats){
    const a=Math.atan2(y,z);
    shield.push(sector(-14.3,3.4,76,92,a-.127,a+.127,[z,y]),
      sector(-19.8,11,90,93,a-.117,a+.117),sector(-25,1.8,90,99,a-.117,a+.117));
    screws.push(span(-28.6,-12.6,y,z,2.9),span(-12.6,-8,y,z,5.3,6));
  }
  const bracket=[web(-67,4,[[66,37],[85,36],[83,66],[103,83],[126,92],[126,117],[107,117],[106,99],[69,79]],
    [[77,48,3.3],[116,104,7.1]],.5),eyeX(-67,104,116,10,7,6),
    web(-72,6,[[67,66],[70,63],[98,87],[95,91]],[],.5),
    boxAt(-79,81,77,25,4,22)];
  screws.push(span(-69,-53,48,77,2.9),span(-74,-69,48,77,5.3,6));
  const bridgeZ=z+2;
  bridge.push(brakeTube([[outer+26,-reach,bridgeZ],[outer+26,-reach-10,bridgeZ],[outer+15,-reach-18,z+10],
    [outer+5,-reach-20,z+13],[inner-5,-reach-20,z+13],[inner-17,-reach-18,z+10],
    [inner-26,-reach-10,bridgeZ],[inner-26,-reach,bridgeZ]],2.35));
  for(const dx of [inner-26,outer+26])bridge.push(between([dx,-reach-9,bridgeZ],[dx,-reach,bridgeZ],5));
  const supply=[brakeTube([[-62,104,116],[-48,104,116],[-43,87,133],[-45,57,142],
    [-45,22,r-19],[inner-31,22,r-19]],2.4),span(-64,-55,104,116,6,6),span(inner-38,inner-31,22,r-19,5.4,6)];
  const hose=[brakeTube([[-79,104,116],[-128,123,127],[-177,137,131],[-211,138,143],[-253,115,157]],5.3),
    span(-87,-74,104,116,7.2),span(-75,-63,104,116,6.7),span(-82,-76,104,116,8.5,6),
    span(-263,-251,115,157,7.3,6)];
  const clip=[eyeX(-71.5,104,116,11,6.7,3),boxAt(-72,114,116,3,6,14)];
  const wear=[brakeTube([[inner-11,0,r-3],[inner-11,0,r+12],[inner-31,16,r+20],
    [-54,56,r+4],[-76,76,119],[-87,89,84]],1.9)];
  const plug=[boxAt(-87,89,78,12,11,22),boxAt(-87,89,94,9,8,11)];
  const guide=[boxAt(-85,82,77,15,3,23),boxAt(-94,87,78,3,11,20),boxAt(-77,87,78,3,11,20)];
  const groups:Record<BrakeId,Finish[]>={
    ...parkingGeometry(spy),...rearFeeds(x,right),
    bootSet:[[boots,rubber]],boot30:spy?[]:[[largeBoots,rubber]],
    caliper:[[shell,0xbb2222],[pistons,iron],[caliperLetters(outer+36.12,z+3,right),0xf0f0e9]],pads:[[lining,graphite],[plates,iron]],shield:[[shield,iron]],
    screws:[[screws,steel]],mount:[[spy?[...bracket,...guide]:bracket,steel]],bolts:[[bolts,steel]],
    pins:[[pins,steel]],bridge:[[bridge,steel]],valve:[[valves,steel]],cap:[[caps,rubber]],pipe:[[supply,steel]],
    hose:[[[hose[0]],rubber],[hose.slice(1),steel]],clip:[[clip,steel]],wear:[[wear,rubber],[plug,graphite]],guide:[[guide,steel]]
  };
  for(const key of brakeIds){
    if(spy&&key==="guide")continue;
    for(const [parts] of groups[key])for(const g of parts)g.translate(x,rearY,rearZ);
  }
  return groups;
}

function prepareRearBrakes(root:THREE.Object3D){
  const sides=[false,true].map(right=>brakeIds.map(id=>{
    const mesh=new THREE.Mesh();
    mesh.name="RearBrake981__"+id+(right?"R":"L");
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    return {mesh,id,basis:mesh.matrixWorld.clone()};
  }));
  let last:boolean|undefined;
  return (fit:FrontFit)=>{
    const spy=fit.version==="spyder",spec=rearBrakeSpec(fit);
    sides.forEach((side,i)=>{
      if(last!==spy){
        const parts=rearBrakeGeometry(rearFace(i===1,spy),spy,i===1);
        for(const {mesh,id,basis} of side){
          if(id==="boot30")mesh.visible=!spy;
          if(parts[id].length)installRear(mesh,parts[id],i===1,basis);
        }
      }
      side[brakeIds.indexOf("caliper")].mesh.userData.serviceColors[0]=spec==="008"||!spec?0x35383c:0xb81f21;
    });
    last=spy;
  };
}

// 501-005, WM 422855: the large land stays square to the CV cup, the
// small land follows the shaft. Only the three convolutions articulate.
// 73/34 are PET clip diameters. The wall and running clearances below
// are model fits to the installed seats, not factory rubber dimensions.
function driveBoot(a:XYZ,b:XYZ,start:number){
  const dir=Math.sign(b[0]-a[0]);
  const axis=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
  const bend=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(dir,0,0),axis);
  const q=new THREE.Quaternion(),v=new THREE.Vector3(),centre=new THREE.Vector3();
  const section=(profile:Pair[])=>{
    const points=profile.map(([d,r]):Pair=>[dir*(start+d),r]);
    const g=axisTube([0,0,0],[1,0,0],dir>0?points:points.reverse());
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      const t=dir*v.x,d=t-start;
      // Translate the ring centres independently of their tilt. Rotating
      // the entire lever about the joint pinches the inside of the fold.
      centre.set(v.x,0,0);
      const w=THREE.MathUtils.smoothstep(d,13.55,36);
      centre.multiplyScalar(1-w).addScaledVector(axis,t*w);
      v.x=0;
      q.identity().slerp(bend,THREE.MathUtils.smoothstep(d,14,65));
      v.applyQuaternion(q).add(centre);
      p.setXYZ(i,v.x,v.y,v.z);
    }
    g.computeVertexNormals();
    return g.translate(...a);
  };
  const wall:Pair[]=[[0,33.05],[0,35.7],[.5,36.35],[1.3,36.65],[2.6,36.65],[3.15,36.35],
    [3.5,35.55],[10.5,35.55],[10.9,36.3],[11.65,36.55],[12.4,36.35],[13.2,35.6],
    [15.2,33.25],[16.2,32.86],[17.2,32.65]];
  const lining:Pair[]=[[13.5,33.05],[14.1,31.3],[14.9,31.1],[16,30.93],[17.2,30.72]];
  for(let i=0;i<3;i++){
    const d=17.2+i*16,r=36.4-i*4.4,low=r-10.2;
    wall.push([d+1.1,i===0?32.95:r-5.5],[d+3.9,r-1.45],[d+5.9,r-.4],[d+7.4,r],[d+8.9,r-.25],
      [d+10.6,r-1.2],[d+11.7,r-2.7],[d+13.8,low+1.65],[d+14.9,low+.35],[d+16,low]);
    lining.push([d+1.9,i===0?31.13:r-7.5],[d+5.8,r-2.95],[d+6.7,r-2.2],[d+7.6,r-2],
      [d+8.7,r-2.4],[d+9.4,r-3.45],[d+12.1,low+.4],[d+13.6,low-1.1],
      [d+15,low-1.75],[d+16,low-1.85]);
  }
  wall.push([66,17.9],[66.9,18.15],[67.7,18.2],[68.1,17.8],[68.55,16.05],
    [75.45,16.05],[75.95,17.85],[77,18.1],[78,17.6],[79,16.2],[79,14.05],[66.5,14.05],[65.75,14.35],[65.4,15.1],
    ...lining.reverse());
  const band=(d:number,r:number)=>section([[d,r],[d,r+.7],[d+.35,r+.9],[d+6.15,r+.9],[d+6.5,r+.7],[d+6.5,r]]);
  return [section(wall),band(3.75,35.6),band(68.75,16.1)];
}

function driveStub(outer:XYZ,axis:THREE.Vector3){
  // Keep the boot seat fixed. The angled 28 mm bar needs a flared entry
  // to the wheel-side housing, particularly with the Spyder flange offset.
  const mouth=Math.max(24,(14+36*Math.hypot(axis.y,axis.z))/axis.x+.3);
  const profile:Pair[]=[[-36,mouth],[-36,32],[-35,33],[-23,33],[-21,34],[-19,39],[-17,42],[-14,44],
    [-10,44],[-9,43],[-5,43],[-3,45],[12,45],[16,44],[21,41],[29,33],[34,27],[39,25],
    [51,25],[52,24],[52,13.8],[77,13.8],[79,13],[141,13],[142,13.7],[151,13.7],[153,10.2]];
  for(let i=0;i<14;i++){
    const d=153+1.5*i;
    profile.push([d+.55,11],[d+.9,11],[d+1.5,10.2]);
  }
  profile.push([175,10.2],[176,9],[176,4],[172,2],[169,0],[8,0],[8,20],[-15,23]);
  // The 30-tooth sleeve and the journal are one surface. Keep the original
  // 64 stations at the bearing lands, then stitch to the four flanks per tooth.
  const xyz:number[]=[],faces:number[]=[];
  const ring=([x,r]:Pair)=>{
    const tooth=x===79||x===141;
    return Array.from({length:tooth?120:r?64:1},(_,i)=>{
      const a=tooth?(Math.floor(i/4)+[0,.22,.57,.79][i%4])*Math.PI/15:i*Math.PI/32;
      const radius=tooth&&[1,2].includes(i%4)?13.85:r;
      xyz.push(x,radius*Math.sin(a),-radius*Math.cos(a));
      return xyz.length/3-1;
    });
  };
  const rings=profile.map(ring);
  rings.forEach((a,k)=>{
    const b=rings[(k+1)%rings.length];
    const m=a.length,n=b.length;
    let i=0,j=0;
    while(i<m||j<n){
      const p=a[i%m],q=b[j%n];
      if((i+1)*n<=(j+1)*m){
        if(m>1)faces.push(p,a[(i+1)%m],q);
        i++;
      }else{
        if(n>1)faces.push(p,b[(j+1)%n],q);
        j++;
      }
    }
  });
  return [driveSurface(xyz,faces).translate(...outer)];
}

// PET 501-005/3: one two-eye plate per bolt pair. Its narrow outer
// bridge clears the high portions of the six-lobed boot seat.
function rearDrivePad(pitch:number){
  const sweep=Math.PI/3,ear=7.7,fillet=2.35,bridge=pitch+2.1;
  const d=bridge-fillet;
  const offset=Math.acos((pitch*pitch+d*d-(ear+fillet)**2)/(2*pitch*d));
  const angle=Math.atan2(d*Math.sin(offset),d*Math.cos(offset)-pitch);
  const outline=new THREE.Shape();
  outline.absarc(0,0,pitch+ear,0,sweep,false);
  const endX=pitch*Math.cos(sweep),endY=pitch*Math.sin(sweep);
  outline.absarc(endX,endY,ear,sweep,sweep+2*Math.PI-angle,false);
  outline.absarc(d*Math.cos(sweep-offset),d*Math.sin(sweep-offset),fillet,
    sweep+Math.PI-angle,sweep-offset,true);
  outline.absarc(0,0,bridge,sweep-offset,offset,true);
  outline.absarc(d*Math.cos(offset),d*Math.sin(offset),fillet,offset,angle-Math.PI,true);
  outline.absarc(pitch,0,ear,angle,2*Math.PI,false);
  for(const a of [0,sweep]){
    const u=pitch*Math.cos(a),v=pitch*Math.sin(a);
    outline.holes.push(new THREE.Path().absarc(u,v,5.65,0,2*Math.PI,true));
  }
  return cast(outline,3,.25,12);
}

// Both pressed covers use the same six-hole land. The two open edges
// connect directly to their formed walls, sharing the boundary vertices.
function rearJointRim(pitch:number,phase:number,rim:number,hole:number,d:number,skirt=0){
  const xyz:number[]=[],faces:number[]=[];
  const ring=(d:number,r:number,depth=0,u=0,v=0,count=192)=>{
    const ids:number[]=[];
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count;
      const sector=Math.acos(THREE.MathUtils.clamp(Math.cos(6*(a-phase)),-1,1))/6;
      const radius=r-depth*(1-THREE.MathUtils.smoothstep(sector,.027,.296));
      ids.push(xyz.length/3);
      xyz.push(u+radius*Math.cos(a),v+radius*Math.sin(a),d);
    }
    return ids;
  };
  const join=(a:number[],b:number[])=>{
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      faces.push(a[i],a[j],b[j],a[i],b[j],b[i]);
    }
  };
  const connect=(rows:number[][])=>{
    for(let j=1;j<rows.length;j++)join(rows[j-1],rows[j]);
  };
  const back=ring(d,rim-.25),front=ring(d+2,rim-.25);
  if(skirt){
    // The cap lip wraps around the outside of the joint, clear of its
    // chamfer. The flat annulus, not the lip, sets the axial location.
    const end=d+2+skirt;
    connect([back,ring(d+.1,rim+.47),ring(d+.44,rim+.9),ring(d+1,rim+1.12),
      ring(d+1.7,rim+1.18),ring(end-.4,rim+1.18),ring(end-.08,rim+.96),
      ring(end,rim+.31),ring(end-.25,rim+.08),ring(d+2.4,rim+.07),
      ring(d+2.1,rim-.05),front]);
  }else connect([back,ring(d+.25,rim),ring(d+1.75,rim),front]);
  const close=(row:number[],x:number,reverse:boolean)=>{
    const centre=xyz.length/3;
    xyz.push(0,0,x);
    for(let i=0;i<row.length;i++){
      const a=row[i],b=row[(i+1)%row.length];
      faces.push(centre,reverse?b:a,reverse?a:b);
    }
  };
  const finish=(inside:number[],outside:number[])=>{
    const rearCuts=[inside],frontCuts=[outside];
    for(let i=0;i<6;i++){
      const a=phase+i*Math.PI/3;
      const bore=(x:number,r:number)=>ring(x,r,0,pitch*Math.cos(a),pitch*Math.sin(a),40);
      const inlet=bore(d+2,hole+.25),outlet=bore(d,hole+.25);
      connect([inlet,bore(d+1.75,hole),bore(d+.25,hole),outlet]);
      frontCuts.push(inlet);
      rearCuts.push(outlet);
    }
    const land=(edge:number[],cuts:number[][],reverse:boolean)=>{
      const xy=(i:number)=>new THREE.Vector2(xyz[i*3],xyz[i*3+1]);
      const map=[...edge,...cuts.flat()];
      for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(edge.map(xy),cuts.map(c=>c.map(xy)))){
        faces.push(map[i],map[reverse?k:j],map[reverse?j:k]);
      }
    };
    land(back,rearCuts,true);
    land(front,frontCuts,false);
    const shell=new THREE.BufferGeometry();
    shell.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
    shell.setIndex(faces);
    return toCreasedNormals(shell,Math.PI/5).rotateY(Math.PI/2);
  };
  return {ring,connect,close,finish};
}

// WM 422855: the six bolt reliefs are formed in the shell itself.
// Model-space fits in mm; keep both axial lands and the shaft seal datum.
function rearBootSeat(pitch:number,phase:number,rim:number,hole:number,start:number){
  const {ring,connect,finish}=rearJointRim(pitch,phase,rim,hole,18);
  const lip=pitch-3;
  const outside=ring(20,lip+.6,6.4),inside=ring(18,lip-2,6.4);
  connect([outside,ring(20.2,lip+.15,6.4),ring(20.65,lip,6.4),ring(23,lip,6.4),
    ring(25,lip-.65,5.8),ring(29,lip-3,3.8),ring(start-6,34,.6),ring(start-3,33),
    ring(start+12.65,33),ring(start+13,32.65),ring(start+13,31.35),ring(start+12.65,31),
    ring(start-3.4,31),ring(start-6.5,32,.6),ring(28,lip-5,3.8),ring(24,lip-2.65,5.8),
    ring(22.5,lip-2,6.4),inside]);
  return finish(inside,outside);
}

// WM 422855, step 10: the sealing land faces the CV, the dome faces
// the transmission. Dimensions here are fits to the installed assembly.
function rearJointCap(pitch:number,phase:number,rim:number,hole:number){
  const {ring,connect,close,finish}=rearJointRim(pitch,phase,rim,hole,-20,8.1);
  // Form the six clearances in both walls. Keep the crest inside the
  // narrower PDK output recess; no coincident disc or separate flange.
  const outer=ring(-20,35.6,4.2),inner=ring(-18,38.25,6.7);
  const back=ring(-32.4,9),front=ring(-30.55,9);
  connect([outer,ring(-20.13,35,4.2),ring(-20.4,34.35,4.15),
    ring(-20.92,33.78,4.1),ring(-21.55,33.38,4),ring(-22.2,33.15,3.9),
    ring(-24.4,32.88,3.55),ring(-25.5,32.48,3),ring(-26.5,31.78,2.15),
    ring(-27.5,30.7,1.4),ring(-28.5,29,.65),ring(-29.35,26.8,.18),
    ring(-30.4,23.1),ring(-31.4,18.8),ring(-32.1,14),back].reverse());
  connect([front,ring(-30.26,13.75),ring(-29.57,18.4),ring(-28.6,22.6),
    ring(-27.58,26.2,.18),ring(-26.82,28.1,.65),ring(-26.02,29.45,1.4),
    ring(-25.32,30.25,2.15),ring(-24.62,30.74,3),ring(-23.98,31.04,3.55),
    ring(-21.84,31.32,3.9),ring(-20.86,31.64,4),ring(-19.92,32.36,4.2),
    ring(-19.12,33.54,4.5),ring(-18.52,34.95,4.8),
    ring(-18.14,36.6,5.7),inner].reverse());
  close(back,-32.4,true);
  close(front,-30.55,false);
  return finish(outer,inner);
}

// Measured on the installed powercase, in model mm. The two output faces
// share a centreline but the face stations and six-hole circles are different.
const pdkOutput = {
  left: { face:261.9, pitch:44.85 },
  right:{ face:261.8658, pitch:44.57 },
} as const;

function driveSurface(xyz:number[],faces:number[]){
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  g.setIndex(faces);
  // Keep the same attribute set as the lathed stub and the cast flange.
  const uv:number[]=[];
  for(let i=0;i<xyz.length;i+=3)uv.push(xyz[i]/100,Math.atan2(xyz[i+1],-xyz[i+2])/(2*Math.PI)+.5);
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  return toCreasedNormals(g,Math.PI/5);
}

// WM 422855: the star and retaining ring ride on the splined shaft, not
// the output flange. Profile dimensions and tooth count are visual estimates.
function driveProfile(rows:Pair[],radius:(r:number,x:number,a:number,i:number)=>number){
  const xyz:number[]=[],faces:number[]=[],n=rows.length,count=192;
  for(let i=0;i<count;i++){
    const a=i*2*Math.PI/count;
    rows.forEach(([x,r],j)=>{
      const d=radius(r,x,a,i),p=i*n+j,q=((i+1)%count)*n+j,k=(j+1)%n-j;
      xyz.push(x,d*Math.sin(a),-d*Math.cos(a));
      faces.push(p,q,q+k,p,q+k,p+k);
    });
  }
  return driveSurface(xyz,faces);
}

// One annular cage. Leave six through-windows in the bisector plane;
// the two rails join through the webs between consecutive balls.
function driveCage(race:number,ball:number,phase:number){
  const width=ball+.22,span=Math.asin(width/(race-1.25)),step=Math.PI/3;
  const xyz:number[]=[],faces:number[]=[];
  const quad=(p:number,q:number,r:number,s:number)=>faces.push(p,q,r,p,r,s);
  const n=32,total=n*6,rows=8;
  for(let i=0;i<total;i++){
    const j=i%n,t=phase+step*(Math.floor(i/n)+.5);
    const a=t+(j<=20?(j/10-1)*span:span+(j-20)*(step-2*span)/12);
    const corner=THREE.MathUtils.clamp((Math.abs(j-10)-8)/2,0,1);
    const cut=width-1.4*(1-Math.sqrt(1-corner*corner));
    const p=i*rows,q=(i+1)%total*rows;
    for(const [x,r] of [[-14,-.8],[-14,.8],[-cut,1.25],[cut,1.25],[14,.8],[14,-.8],[cut,-1.25],[-cut,-1.25]]){
      xyz.push(x,(race+r)*Math.sin(a),-(race+r)*Math.cos(a));
    }
    for(let k=0;k<rows;k++){
      if(j<20&&(k===2||k===6))continue;
      const l=(k+1)%rows;
      quad(p+k,q+k,q+l,p+l);
    }
    if(j<20){
      quad(p+2,q+2,q+7,p+7);
      quad(p+6,q+6,q+3,p+3);
    }
    if(j===0)quad(p+2,p+7,p+6,p+3);
    if(j===20)quad(p+2,p+3,p+6,p+7);
  }
  return driveSurface(xyz,faces);
}

function rearHalfshaft(x:number,left:boolean,base:boolean,spy:boolean):RunningGroup {
  // Local +X is mirrored by installRear for the vehicle's right side.
  // The CV mating plate is 20 mm inboard of the joint centre, not its cap tip.
  const output=left?pdkOutput.left:pdkOutput.right;
  const inner:XYZ=spy ? [127.1+47,181,-1346] : [output.face+20,200.6+pdkLift,-1307.4];
  const outer:XYZ=[x-125,rearY,rearZ];
  const length=new THREE.Vector3(...outer).distanceTo(new THREE.Vector3(...inner));
  const pitch=spy?(base?43:47):output.pitch;
  const rim=base?Math.max(50,pitch+7):53.5,hole=base?5.5:5.25,start=base?41:45;
  const phase=spy?0:Math.PI/6;
  const tau=2*Math.PI;
  const bore=(s:THREE.Shape,u:number,v:number,r:number)=>s.holes.push(new THREE.Path().absarc(u,v,r,0,tau,true));
  const plate=(s:THREE.Shape,d:number,w:number,edge:number)=>cast(s,w,edge,9)
    .rotateY(Math.PI/2).translate(inner[0]+d,inner[1],inner[2]);
  const outerRace=(trackRadius:(a:number)=>number)=>{
    const edge=.45;
    const s=new THREE.Shape();
    for(let i=0;i<4;i++)s.absarc(0,0,rim-edge,i*tau/4,(i+1)*tau/4,false);
    const center=new THREE.Path();
    for(let i=384;i>0;i--){
      const a=tau*i/384,rad=trackRadius(a);
      const u=rad*Math.cos(a),v=rad*Math.sin(a);
      if(i===384)center.moveTo(u,v);else center.lineTo(u,v);
    }
    center.closePath();
    s.holes.push(center);
    for(let i=0;i<6;i++)bore(s,pitch*Math.cos(phase+i*tau/6),pitch*Math.sin(phase+i*tau/6),hole+edge);
    return plate(s,0,36,edge);
  };
  const cap=[rearJointCap(pitch,phase,rim,hole).translate(...inner)];
  const cup=[rearBootSeat(pitch,phase,rim,hole,start).translate(...inner)];
  const axis=new THREE.Vector3(...outer).sub(new THREE.Vector3(...inner)).normalize();
  const shaftPose=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),axis);
  const cagePose=new THREE.Quaternion().slerp(shaftPose,.5);
  const onShaft=(g:Shape)=>g.applyQuaternion(shaftPose).translate(...inner);
  const ball=(pitch-31)/2,race=21+ball;
  const balls=Array.from({length:6},(_,i)=>{
    const a=phase+(i+.5)*tau/6;
    return new THREE.Vector3(0,race*Math.sin(a),-race*Math.cos(a)).applyQuaternion(cagePose);
  });
  // Project ball centres onto each race. A half-angle rotation either way
  // has the same radial projection. The two tracks open in opposite directions.
  const track=(a:number,r:number,side:number,edge=0)=>{
    for(const c of balls){
      const u=c.y*Math.sin(a)-c.z*Math.cos(a),v=c.y*Math.cos(a)+c.z*Math.sin(a);
      const h=(ball+.085+edge)**2-v*v;
      if(u>0&&h>0)return side*Math.max(side*r,side*u+Math.sqrt(h));
    }
    return r;
  };
  // Provisional 32 teeth, shared discretization for complementary flanks.
  const spline=(i:number)=>i%6<3?0:.75;
  const star=driveProfile([[-17.98,14.07],[-17.98,18],[-14,22.9],[-12,23.4],
    [12,23.4],[14,22.9],[17.98,18],[17.98,14.07]],
    (r,_,a,i)=>r<15?r-spline(i):track(a,r,-1));
  const joint:Shape[]=[outerRace(a=>track(a,pitch-12+.45,1,.45)),onShaft(star),
    driveCage(race,ball,phase).applyQuaternion(cagePose).translate(...inner)];
  for(const c of balls)joint.push(new THREE.SphereGeometry(ball,32,20).translate(c.x,c.y,c.z).translate(...inner));
  const bolts:Shape[]=[],pads:Shape[]=[];
  for(let i=0;i<6;i++){
    const a=phase+i*tau/6,u=pitch*Math.cos(a),v=pitch*Math.sin(a);
    const head:XYZ=[inner[0]+23,inner[1]+v,inner[2]-u];
    bolts.push(axisTube(head,[head[0]+1,head[1],head[2]],
      [[-46.5,0],[-46.5,4.9],[0,4.9],[0,8],[8,8],[9,7],[9,4],[4,4],[4,0]]));
    if(i%2)continue;
    pads.push(rearDrivePad(pitch).rotateZ(a).rotateY(Math.PI/2).translate(inner[0]+21.5,inner[1],inner[2]));
  }
  // PET 501-005: 900.041.014.00, 28 x 1.5. Seat the open ring inside
  // the relief at the end of the splines; its ears face the service side.
  const gap=Math.asin(1.2/13.14);
  const clip=new THREE.Shape().absarc(0,0,16.72,.32,Math.PI,false).absarc(0,0,16.72,Math.PI,tau-.32,false);
  clip.lineTo(18,-5).lineTo(18,-1.2).lineTo(13.14*Math.cos(gap),-1.2)
    .absarc(0,0,13.14,-gap,-Math.PI,true).absarc(0,0,13.14,-Math.PI,gap,true);
  clip.lineTo(18,1.2).lineTo(18,5).closePath();
  for(const v of [-3.1,3.1])bore(clip,16,v,1.08);
  const retainer=onShaft(cast(clip,1.5,.08,24).rotateY(Math.PI/2).translate(-18.75,0,0));
  const shaft=onShaft(driveProfile([[-22,6],[-22,13],[-21,14],[-19.56,14],[-19.56,13],
    [-17.99,13],[-17.99,14],[18,14],[18,15],[19,15.3],[24,15.3],[26,14],
    [start+79,14],[start+87,15.7],[length-113,15.7],[length-105,14],[length,14],[length,6]],
    (r,x,_,i)=>r===14&&x<=18?r-spline(i):r));
  const [inBoot,inBand,inSmall]=driveBoot(inner,outer,start),[outBoot,outBand,outSmall]=driveBoot(outer,inner,23);
  return [[[cup,steel]],[[[outBand],steel]],[[bolts,steel]],[[[inBand],steel]],[[[outBoot],rubber]],
    [[cap,iron]],[[[shaft],graphite],[driveStub(outer,axis),steel]],[[joint,iron]],[[[pads[0]],steel]],
    [[[inSmall],steel]],[[[retainer],steel]],[[[outSmall],steel]],[[[inBoot],rubber]],
    [[[pads[1]],steel]],[[[pads[2]],steel]]];
}

const chassisIndex=new Map<string,{key:string,right:boolean,count:number,seed?:string}>();
function chassisNode(key:string,count:number,seed?:string,other?:string){
  const name=(right:boolean)=>"tripo_part_"+(right?key.endsWith("_502")?key+"_R":key.replace("_","_R_"):key);
  const reverse=key.endsWith("_5013")&&key!=="0_5013";
  chassisIndex.set(name(false),{key,right:reverse,count,seed});
  if(!["0_5011","2_5011","3_5011","0_5013"].includes(key))
    chassisIndex.set(name(true),{key,right:!reverse,count,seed:other??seed});
}
chassisNode("0_5011",4943,"98133126113");
chassisNode("2_5011",4691,"982505099C");
chassisNode("3_5011",2489,"98133109301");
chassisNode("4_5011",1864,"98133113106","98133113206");
chassisNode("5_5011",5351,"98133105108","98133105208");
chassisNode("6_5011",1856,"98133104303");
chassisNode("7_5011",1426,"98133104502","98133104503");
chassisNode("8_5011",1646,"982505569","");
chassisNode("9_5011",2688,"98133105302");
chassisNode("0_5013",16922,"98133370311");
chassisNode("1_5013",3341,"99734307004","99734306904");
chassisNode("2_5013",2689,"99633377701");
chassisNode("3_5013",2837,"99633379227");
chassisNode("0_502",4141,"98133353116504");
chassisNode("1_502",3736,"98133350500");
chassisNode("3_502",3534,"98133305901");
chassisNode("4_502",6205,"98133304518");
chassisNode("5_502",2027,"98133350900");
chassisNode("6_502",2046,"98133350401");
chassisNode("7_502",1451);
chassisNode("8_502",752);

function chassisPart(target:string,fit:FrontFit,sku?:string){
  const {key,right,seed}=chassisIndex.get(target)!;
  if(sku&&sku!=="981-"+seed)return;
  const spy=fit.version==="spyder",pr=suspensionPr(fit);
  const sheet=key.endsWith("_502")?"502-000":key.endsWith("_5013")?"501-003":"501-001";
  const side=right?"右":"左";
  const row=(n:number,name:string,oem:string,alternate="")=>({
    target,name,pos:sheet+" · "+n,oem,alternate,successor:null,eur:undefined
  });
  switch(key){
    case "0_5011":return row(spy?12:8,"后桥支撑板",spy?"981.331.261.11":"981.331.261.02");
    case "2_5011":return row(1,"后桥上横梁",spy?"982.505.099.C":"981.331.071.10");
    case "3_5011":return row(spy?28:12,"后桥 V 形支撑件","981.331.093.01");
    case "4_5011":return row(9,side+"后桥对角撑杆",right?"981.331.132.06":"981.331.131.06");
    case "5_5011":return row(spy?2:5,side+"后桥托架侧围件",right?"981.331.052.06":"981.331.051.06");
    case "6_5011":return row(spy?16:25,side+"后纵向摆臂","981.331.043.03");
    case "7_5011":return row(spy?25:16,side+"后前束控制臂","981.331.045.02");
    case "8_5011":return row(spy?19:26,side+"后摆臂防扭转装置","981.331.651.00");
    case "9_5011":return row(spy?20:21,side+"后横摆臂","981.331.053.00");
    case "0_5013":{
      if(spy)return row(1,"后稳定杆","981.333.705.70","X73");
      if(pr==="X73")return row(1,"后稳定杆","981.333.703.14",pr);
      if(!fit.pasm)return row(1,"后稳定杆","981.333.703.11","029");
      const spec=rearBrakeSpec(fit);
      const suffix=spec==="009"?"10":spec==="008"?"12":null;
      return row(1,"后稳定杆","",pr+" · 219：981.333.703.11；220："+(suffix?"981.333.703."+suffix:"待核对 008 / 009"));
    }
    case "1_5013":return row(5,side+"后稳定杆连接杆",right?"997.343.070.04":"997.343.069.04");
    case "2_5013":return row(3,side+"后稳定杆卡圈","996.333.777.01");
    case "3_5013":return row(2,side+"后稳定杆支撑座",spy?"997.333.792.90":"996.333.792.27");
    case "0_502":return row(spy?10:6,side+"后螺旋弹簧 · "+pr,spy?"981.333.980.09":pr==="X73"?"981.333.980.10":fit.pasm?"981.333.531.08":"981.333.531.17");
    case "1_502":return row(spy?9:7,side+"后减振器防尘罩","981.333.505.00");
    case "3_502":return row(spy?4:2,side+"后减振器顶座","981.333.059.01");
    case "4_502":return row(1,side+"后减振器 · "+pr,pr==="X73"?"981.333.980.17":fit.pasm?"981.333.045.18":"981.333.041.13");
    case "5_502":return row(spy?6:4,side+"后弹簧定心环","","按弹簧单条色标选择：黄标 3 mm：981.333.509.00；蓝标 6 mm：981.333.509.01");
    case "6_502":return row(spy?7:3,side+"后弹簧座",spy?"981.333.504.01":"987.333.504.00");
    case "7_502":return row(8,side+"后辅助弹簧","987.333.301.00");
    case "8_502":return row(spy?2:9,side+"后减振器六角螺母","999.084.133.01","M14×1.5");
  }
}

function rearFace(right:boolean,spy:boolean){
  return (right?806.3834:808.457)+(spy?2:0)-48;
}

function installRear(mesh:THREE.Mesh,group:Finish[],right:boolean,basis:THREE.Matrix4){
  install(mesh,group.map(([shapes])=>shapes),right,basis);
  mesh.userData.serviceColors=group.map(([,color])=>color);
}

type Chassis=Record<string,Finish[]>;
const strutInset=166;
const alloy=0xa4a9ab,graphite=0x414449;
function eyeX(x:number,y:number,z:number,r:number,h:number,w:number){
  return axisTube([x,y,z],[x+1,y,z],[[-w/2,h],[-w/2,r-1],[-w/2+1,r],[w/2-1,r],[w/2,r-1],[w/2,h]]);
}
function pierced(points:Pair[],holes:Pair[][],width:number,r=7,edge=1){
  const profile=outline(points,r);
  for(const vertices of holes)profile.holes.push(outline(vertices,r));
  return cast(profile,width,edge,5);
}
const railSeats:Pair[]=[[210,-1405],[229,-1362],[289,-1226],[323,-1149]];
const diagonalEnd:Pair=[485,-820];
const plateSeat:Pair=[183,-1163];

const plateShoulder:Pair[]=[[180,-1324],[169,-1257],[207,-1253],
  [195,-1154],[182,-1123],[164,-1113],[145,-1116],[38,-1211],[17,-1225]];
const cradleShoulder:Pair[]=[[232,-1312],[224,-1252],[205,-1196],
  [194,-1150],[170,-1149],[146,-1183],[112,-1194],[63,-1234],[22,-1241]];

function supportPlate(cradle=false){
  const half:Pair[]=[[34,-1660],[55,-1654],[74,-1632],[179,-1500],[207,-1455],
    [250,-1363],[248,-1354],...(cradle?cradleShoulder:plateShoulder)];
  const skin=outline([...half,...half.slice().reverse().map(([x,z]):Pair=>[-x,z])],12);
  const parts:Shape[]=[];
  const hole=(x:number,z:number,r:number)=>skin.holes.push(new THREE.Path().absarc(x,z,r,0,2*Math.PI,true));
  const draw=(points:Pair[],r:number,sx:number,sz:number,depth:number,slot=false)=>{
    const path=outline(points,r);
    skin.holes.push(path);
    const ring=path.getPoints(6);
    if(ring[0].equals(ring[ring.length-1]))ring.pop();
    if(THREE.ShapeUtils.isClockWise(ring))ring.reverse();
    const center=new THREE.Box2().setFromPoints(ring).getCenter(new THREE.Vector2());
    const profile:Pair[]=[[0,46],[.18,45.5],[.36,44],[.69,47-depth],[.85,46.2-depth],[1,46-depth],
      [1,42-depth],[.78,42-depth],[.57,43.6-depth],[.26,40.8],[.12,41.8],[0,42]];
    const n=ring.length,g=new THREE.PlaneGeometry(1,1,n,profile.length-1);
    profile.forEach(([t,y],i)=>{
      for(let j=0;j<=n;j++){
        const p=ring[j%n];
        g.attributes.position.setXYZ(i*(n+1)+j,p.x+(center.x-p.x)*sx*t,y,p.y+(center.y-p.y)*sz*t);
      }
    });
    g.computeVertexNormals();
    parts.push(g);
    if(slot){
      const floor=outline(points.map(([x,z])=>[x+(center.x-x)*sx,z+(center.y-z)*sz]),r*(1-sx));
      floor.holes.push(outline([[-39,-1494],[39,-1494],[39,-1470],[-39,-1470]],12));
      parts.push(cast(floor,4,.5,6).rotateX(Math.PI/2).translate(0,44-depth,0));
    }
  };
  draw([[-109,-1465],[-48,-1550],[48,-1550],[109,-1465],[84,-1440],[-84,-1440]],33,.18,.26,13,true);
  draw([[-65,-1366],[-44,-1396],[44,-1396],[65,-1366],[59,-1346],[23,-1326],
    [-23,-1326],[-59,-1346]],20,.15,.19,9);
  for(const s of [-1,1]){
    const shoulder:Pair[]=cradle?[[246,-1358],[227,-1304],[222,-1252],[215,-1232],
      [191,-1220],[206,-1262],[213,-1311]]:[[246,-1358],[230,-1333],[201,-1310],[187,-1282],[189,-1267],
      [207,-1250],[162,-1250],[174,-1331]];
    parts.push(deck(shoulder.map(([x,z])=>[s*x,z]),48,7,[],8,1.35));
    const cutout:Pair[]=cradle?[[53,-1301],[86,-1351],[157,-1365],[208,-1344],
      [188,-1251],[159,-1216],[121,-1225],[67,-1270]]:[[43,-1290],[104,-1346],[140,-1346],
      [166,-1321],[144,-1212],[116,-1206],[44,-1267]];
    draw(cutout.map(([x,z])=>[s*x,z]),cradle?31:25,.14,.16,9);
    for(const [x,z] of railSeats.slice(0,2))hole(s*x,z,6.4);
    hole(s*plateSeat[0],plateSeat[1],6.4);
    hole(s*34,-1580,5.8);
  }
  hole(0,-1280,10);
  hole(-104,-1406,13);
  skin.holes.push(outline([[114,-1425],[96,-1425],[96,-1389],[114,-1389]],6));
  parts.push(cast(skin,4,.45,6).rotateX(Math.PI/2).translate(0,44,0));
  return parts;
}

function rearVee(pdk:boolean){
  // Keep both mounting pads. Delay the upsweep until clear of the PDK pan;
  // split the long triangular spans before bending, not just their endpoints.
  const blank=deck([[-390,-1635],[-340,-1635],[-62,-1594],[62,-1594],[340,-1635],[390,-1635],
    [390,-1607],[340,-1607],[62,-1566],[-62,-1566],[-340,-1607],[-390,-1607]],50,8,
    [[-374,-1621,5.4],[-34,-1580,5.4],[34,-1580,5.4],[374,-1621,5.4]],10,1);
  const strip=pdk?new TessellateModifier(36,10).modify(blank):blank;
  const knee=pdk?171:62;
  const p=strip.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=THREE.MathUtils.clamp((Math.abs(p.getX(i))-knee)/(340-knee),0,1);
    p.setY(i,p.getY(i)+146*t);
  }
  strip.computeVertexNormals();
  return [strip];
}

function supportRail(){
  const [x0,z0]=railSeats[0],end=diagonalEnd;
  const length=Math.hypot(end[0]-x0,end[1]-z0),dx=(end[0]-x0)/length,dz=(end[1]-z0)/length;
  const smooth=THREE.MathUtils.smoothstep,stations:XYZ[]=[];
  for(const [x,z] of [...railSeats,end]){
    const at=(x-x0)*dx+(z-z0)*dz,offset=(x-x0)*dz-(z-z0)*dx;
    const r=at>length-1?6:5.65;
    for(let i=0;i<=14;i++){
      const angle=i*Math.PI/14;
      stations.push([at-r*Math.cos(angle),offset,i===14?0:r*Math.sin(angle)]);
    }
  }
  const bow=(s:number)=>{
    const t=THREE.MathUtils.clamp(s/length,0,1);
    return 44*t+4*smooth(t,.43,.62)-48*Math.max(0,(t-.48)/.52)**2;
  };
  for(const d of [-15.2,-14.3,-12.8,-10,-7,7,9,11,13,15,18,22,28])
    for(const s of [d,length-d])stations.push([s,-bow(s),0]);
  for(let s=310;s<length-28;s+=12)stations.push([s,-bow(s),0]);
  stations.sort((a,b)=>a[0]-b[0]);
  const vertices:number[]=[],indices:number[]=[];
  for(const side of [-1,1]){
    let previous:number[]=[],wallTop=0,wallBase=0,previousGap=0;
    const quad=(a:number,b:number,c:number,d:number)=>{
      if(side>0)indices.push(a,b,c,a,c,d);
      else indices.push(a,d,c,a,c,b);
    };
    for(const [index,[s,offset,gap]] of stations.entries()){
      const tip=Math.min(s,length-s),fold=smooth(tip,7,22);
      const w=tip<0?Math.sqrt(15.5**2-tip*tip):15.5+(7.6+.8*smooth(s,70,190)*(1-smooth(s,280,330)))*smooth(tip,6,17);
      const y=42+21*smooth(s,296,length-30);
      const edge=(u:number,h:number)=>{
        vertices.push(x0+dx*s+dz*u,y-h,z0+dz*s-dx*u);
        return vertices.length/3-1;
      };
      const mid=offset+side*gap,centerline=-bow(s);
      const lip=(inset:number,h:number,flatInset:number,flatH:number)=>
        edge(side*(w-THREE.MathUtils.lerp(flatInset,inset,fold))+centerline,THREE.MathUtils.lerp(flatH,h,fold));
      const section=[
        edge(mid,0),lip(3,0,.65,0),lip(.9,.9,.19,.19),lip(0,3,0,.65),
        lip(0,17.3,0,1.5),lip(.65,18,0,2.6),lip(2.45,18,0,3.35),lip(3,17.3,.19,3.81),
        lip(3,5.3,.65,4),lip(3.4,4.4,1,4),lip(4.5,4,1.5,4),edge(mid,4)
      ];
      if(index===0||index===stations.length-1){
        const cap=section.map(i=>{
          vertices.push(vertices[3*i],vertices[3*i+1],vertices[3*i+2]);
          return vertices.length/3-1;
        });
        if(previous.length ? side>0 : side<0)cap.reverse();
        const center=edge(mid,2);
        for(let i=0;i<cap.length-1;i++)indices.push(center,cap[i],cap[i+1]);
      }
      for(let i=1;i<previous.length;i++)quad(previous[i-1],section[i-1],section[i],previous[i]);
      if(gap||previousGap||stations[index+1]?.[2]){
        const top=edge(mid,0),base=edge(mid,4);
        if(gap||previousGap)quad(wallBase,base,top,wallTop);
        wallTop=top;
        wallBase=base;
      }
      previous=section;
      previousGap=gap;
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(vertices.length/3*2),2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return [g];
}

const forkEye:XYZ=[547,47,-733],forkSeat:XYZ=[600,107,rearZ];
function radiusArmRotation(side:number){
  return new THREE.Matrix4().makeRotationX(.356).multiply(new THREE.Matrix4().makeRotationY(side*.112));
}
function radiusArmBasis(basis:THREE.Matrix4,right:boolean){
  const [x,y,z]=forkSeat,side=right?-1:1;
  const pivot=new THREE.Vector3(side*x,y,z).multiplyScalar(.001);
  const inverse=radiusArmRotation(side);
  inverse.setPosition(pivot.clone().sub(pivot.clone().applyMatrix4(inverse)));
  return inverse.multiply(basis);
}

function armPoint(z:number):Pair{
  const t=THREE.MathUtils.clamp((z-rearZ)/(forkEye[2]-rearZ),0,1);
  return [THREE.MathUtils.lerp(forkSeat[0],forkEye[0],t),THREE.MathUtils.lerp(forkSeat[1],forkEye[1],t)];
}

function armHeight(d:number){
  return 24-13*d/(forkEye[2]-rearZ);
}

function sportArmTip(g:Shape){
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i),step=THREE.MathUtils.smoothstep;
    const t=step(z,-1000,-775),bow=step(z,-993,-914)*(1-step(z,-914,-783));
    const neck=step(z,-868,-818)*(1-step(z,-797,-766));
    p.setXYZ(i,p.getX(i)+26.1*t-8.5*neck,p.getY(i)-52.6*t-21.2*bow+5.4*neck,z+58.7*t);
  }
  g.computeVertexNormals();
}

function armFlange(stations:Pair[]){
  const start=stations[0][0]-1,end=stations[stations.length-1][0]+1;
  const section=outline([[-10,-2.4],[10,-2.4],[10,2.4],[-10,2.4]],1);
  const g=new THREE.ExtrudeGeometry(section,{depth:end-start,steps:160,curveSegments:3,bevelEnabled:false});
  const p=g.attributes.position,step=THREE.MathUtils.smoothstep;
  for(let i=0;i<p.count;i++){
    const d=p.getZ(i)+start,z=forkSeat[2]+d;
    let j=1;
    while(j<stations.length-1&&d>stations[j][0])j++;
    const [a,w]=stations[j-1],[b,v]=stations[j];
    const width=THREE.MathUtils.lerp(w,v,THREE.MathUtils.clamp((d-a)/(b-a),0,1))+1;
    const heel=step(z,-798,-792)*(1-step(z,-790,-786));
    const seat=step(z,-783,-777)*(1-step(z,-771,-761));
    const lip=2.45*heel+seat-1.5*step(z,-819,-807)*(1-step(z,-801,-796))
      +4.5*step(z,-856,-837)*(1-step(z,-835,-828));
    const x=p.getX(i)/10,edge=(1-x)*.5;
    const shoulder=step(z,-789,-778)*(1-step(z,-773,-762));
    const rise=edge*(3.85*heel-3*seat)+(1-edge)*1.9*shoulder;
    p.setXYZ(i,x*width-edge*lip,p.getY(i)+rise,d);
  }
  return g;
}

// 501-001 #25. The unmodified source is in scan space, in metres.
// Convert the measured eye centre and orthonormal scan axes to a single pose.
function radiusPose(){
  const seat=new THREE.Vector3(...forkSeat);
  const axis=new THREE.Vector3(0,1,0).applyMatrix4(radiusArmRotation(1));
  // A straight arm cannot reach both old points with a vertical fork.
  // Keep the fork coaxial with #21, projecting the eye into its normal plane.
  const along=seat.clone().sub(new THREE.Vector3(573.1,-5.6,-674.3)).projectOnPlane(axis);
  const eye=seat.sub(along);
  const scale=along.length()/0.248;
  along.normalize();
  const normal=along.clone().cross(axis);
  const sourceX=new THREE.Vector3(-0.0858978698754,-0.106273454607,0.990619759947).normalize();
  const sourceY=new THREE.Vector3(0.0942964183768,0.988964107017,0.114272396117).projectOnPlane(sourceX).normalize();
  const scan=new THREE.Matrix4().makeBasis(sourceX,sourceY,sourceX.clone().cross(sourceY))
    .setPosition(new THREE.Vector3(0.0565391161749,0.119601604878,-0.431847574474));
  const pose=new THREE.Matrix4().makeBasis(along,axis,normal).setPosition(eye)
    .scale(new THREE.Vector3().setScalar(scale)).multiply(scan.invert());
  return {pose,axis,eye,scale};
}

// PET 501-001 #21 / #25, WM 421119. The M14 joint uses the measured
// middle-sleeve faces in the fitted #21 mesh, not the vertical nominal axis.
// Dimensions below are mesh datums in mm, not factory tolerances.
const middleJoint={
  centre:new THREE.Vector3(599.99838,107.03491,-1240.78868),
  axis:new THREE.Vector3(-.14664706,.989188739,-.000527166).normalize(),
  halfWidth:26.56477,
  boreRadius:7.2
};

// #5 front eccentric ears: section centres on the installed, locked mesh.
// The small axial bias and uniform fit are from the clear envelope between
// the two angled walls. Never propagate this correction into the #8 datum.
const lowerStudRoot=new THREE.Vector3(661.91884,156.47117,-1238.28760);
const innerSleeveAxis=new THREE.Vector3(-.02819498,-.0036471,.99959579).normalize();
function rearWishboneFit(lift:number){
  const rear=new THREE.Vector3(440.9539,49.9338,-1272);
  const front=new THREE.Vector3(447.4066,49.3208,-1196);
  const axis=front.clone().sub(rear).normalize();
  const at=rear.lerp(front,.5).addScaledVector(axis,3.17);
  at.y+=lift;
  const pivot=new THREE.Vector3(...sportLowerSeat);
  const turn=new THREE.Quaternion().setFromUnitVectors(innerSleeveAxis,axis);
  const scale=.932;
  // Swing #21 about the raised eccentric, holding the ball root at its
  // previous height. Project the pivot-to-ball vector into the swing plane.
  const lever=lowerStudRoot.clone().sub(pivot).multiplyScalar(scale).applyQuaternion(turn).projectOnPlane(axis);
  const tangent=axis.clone().cross(lever).y;
  const angle=Math.asin((lever.y-lift)/Math.hypot(lever.y,tangent))-Math.atan2(lever.y,tangent);
  turn.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,angle));
  const pose=new THREE.Matrix4().compose(at,turn,new THREE.Vector3().setScalar(scale))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z));
  const centre=middleJoint.centre.clone().applyMatrix4(pose);
  const normal=middleJoint.axis.clone().applyQuaternion(turn);

  // #25 and #26 are installed through radiusArmBasis. Solve in that frame,
  // keeping the body-side eye fixed while the fork follows the middle sleeve.
  const {eye}=radiusPose();
  const seat=new THREE.Vector3(...forkSeat);
  const rotation=radiusArmRotation(1);
  const from=seat.clone().sub(eye);
  const to=centre.sub(seat).applyMatrix4(rotation).add(from);
  const ratio=to.length()/from.length();
  const swing=new THREE.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
  const guide=new THREE.Matrix4().compose(eye,swing,new THREE.Vector3().setScalar(ratio))
    .multiply(new THREE.Matrix4().makeTranslation(-eye.x,-eye.y,-eye.z));
  const forkAxis=normal.transformDirection(rotation).applyQuaternion(swing.clone().invert());
  return {pose,scale,guide,forkAxis,ratio};
}

type WishboneFit=ReturnType<typeof rearWishboneFit>;

function fitRadiusFork(casting:Shape,axis:THREE.Vector3,fit?:WishboneFit){
  // radiusArmBasis undoes this rotation about forkSeat upon installation.
  const rotation=radiusArmRotation(1);
  const seat=new THREE.Vector3(...forkSeat);
  const target=fit?seat:middleJoint.centre.clone().sub(seat).applyMatrix4(rotation).add(seat);
  const normal=fit?.forkAxis??middleJoint.axis.clone().transformDirection(rotation);
  const turn=new THREE.Quaternion().setFromUnitVectors(axis,normal);
  const local=rotation.clone().invert();
  const v=casting.attributes.position;
  const point=new THREE.Vector3(),offset=new THREE.Vector3();
  // The scanned 39.591 mm throat overlaps the 53.130 mm sleeve. Move
  // each drilled lug as a unit and blend only the cast root into the shank.
  const ratio=fit?.ratio??1;
  const opening=(middleJoint.halfWidth*(fit?.scale??1)+.02-19.7955)/ratio;
  for(let i=0;i<v.count;i++){
    point.fromBufferAttribute(v,i);
    offset.copy(point).sub(seat).applyMatrix4(local);
    if(offset.z>=64)continue;
    const weight=1-THREE.MathUtils.smoothstep(offset.z,34,64);
    const side=THREE.MathUtils.clamp(offset.y/8,-1,1);
    // Cancel the guide scale at the two drilled ears so the M14 bores
    // retain their original diameter and the lugs remain rigid.
    offset.copy(point).sub(seat).divideScalar(ratio).addScaledVector(axis,side*opening).applyQuaternion(turn).add(target);
    point.lerp(offset,weight);
    v.setXYZ(i,point.x,point.y,point.z);
  }
  casting.computeVertexNormals();
}

function fittedRadiusArm(source:THREE.Object3D|undefined,hasLower:boolean,fit?:WishboneFit):Finish[]{
  const body=source?.getObjectByName("PART_007_1");
  const bush=source?.getObjectByName("PART_007_2");
  const sleeve=source?.getObjectByName("PART_007_3");
  if(!(body instanceof THREE.Mesh && bush instanceof THREE.Mesh && sleeve instanceof THREE.Mesh))
    return radiusArm(true);
  const {pose,axis}=radiusPose();
  const part=(m:THREE.Mesh)=>m.geometry.clone().applyMatrix4(pose);
  const casting=part(body);
  if(hasLower)fitRadiusFork(casting,axis,fit);
  if(fit){
    casting.applyMatrix4(fit.guide);
    pose.premultiply(fit.guide);
  }
  // PET #24 is separate hardware, not part of the fork casting.
  return [[[casting],alloy],[[part(bush)],rubber],[[part(sleeve)],steel]];
}

function radiusArm(cradle=false,aligned=false):Finish[]{
  const [x,y,z]=forkSeat,[ex,ey,ez]=forkEye;
  const length=ez-z;
  const stations:Pair[]=cradle?[[45,15],[112,13],[251,11],[312,11],[349,8.5],[386,10],[421,10],[446,10],[465,9],[length-16.6,9]]:
    [[aligned?49:45,15],[112,13],[251,11],[392,10],[length-21,13]];
  const web=stations.map(([d]):Pair=>[d,armHeight(d)-1.5]);
  const spine=pierced([...web,...web.map(([d,h]):Pair=>[d,-h]).reverse()],
    [[[61,-12],[119,-9],[119,9],[61,12]]],9,9,1).rotateY(-Math.PI/2);
  const castings:Shape[]=[spine];
  for(const s of [-1,1]){
    const flange=stations.map(([d,w]):Pair=>[w,d]);
    const lip=cradle&&s>0?armFlange(stations):
      deck([...flange,...flange.map(([w,d]):Pair=>[-w,d]).reverse()],0,4.8,[],4,1);
    const p=lip.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+s*(armHeight(p.getZ(i))-2.4));
    castings.push(lip);
  }
  const refine=cradle?new TessellateModifier(28,16):null,step=THREE.MathUtils.smoothstep;
  for(const g of castings){
    if(refine){
      const mesh=mergeVertices(g===castings[2]?g:refine.modify(g),.00001);
      g.setIndex(mesh.index);
      for(const key of ["position","normal","uv"])g.setAttribute(key,mesh.getAttribute(key));
      g.clearGroups();
    }
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const depth=z+p.getZ(i),[cx,cy]=armPoint(depth);
      const rib=cradle?step(depth,-942,-897)*(1-step(depth,-868,-800)):0;
      const waist=cradle?step(depth,-809,-786)*(1-step(depth,-775,-752)):0;
      p.setXYZ(i,p.getX(i)+cx,p.getY(i)*(1+.215*rib-.23*waist)+cy,depth);
    }
    g.computeVertexNormals();
  }
  const cheeks:Shape[]=[];
  for(const s of [-1,1]){
    const ear=deck([[x-21,z+62],[x-16,z+13],[x-16,z-8],[x-9,z-16],[x+9,z-16],
      [x+16,z-8],[x+16,z+11],[x+9,z+62]],y+s*22,8,[[x,z,7.35]],10,1.05);
    const cheek=aligned?new TessellateModifier(11,8).modify(ear):ear;
    const p=cheek.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=THREE.MathUtils.smoothstep(p.getZ(i)-z,35,62);
      p.setY(i,p.getY(i)-u*(7+s*1.5));
    }
    cheek.computeVertexNormals();
    cheeks.push(cheek);
  }
  castings.push(...cheeks);
  const sleeve=cradle?axisTube([ex,ey,ez],[ex,ey+1,ez],[
    [-28.3,15],[-28.3,15.6],[-22,17.5],[7,17.5],[8,16.5],[8,15]]):bush(ex,ey-4.5,ez,24,15,25);
  castings.push(sleeve,bush(ex,ey+12,ez,16.5,15,8));
  if(cradle){
    const rim=sleeve.attributes.position;
    for(let i=0;i<rim.count;i++){
      const inset=THREE.MathUtils.smoothstep(ex-rim.getX(i),8,17);
      const bevel=1-THREE.MathUtils.smoothstep(rim.getY(i)-ey,-28,-14);
      rim.setY(i,rim.getY(i)+6.9*inset*bevel);
    }
    sleeve.computeVertexNormals();
    const gusset=outline([[-16,-26.7],[-21.5,-24],[-31,-7],[-27,-4],[-16,-7]],2);
    castings.push(cast(gusset,14,.6).rotateY(-Math.PI/2).translate(ex,ey,ez));
  }
  const pin=[between([x,y-26,z],[x,y+26,z],6.9),bush(ex,ey,ez,9,6,41)];
  const seal=bush(ex,ey,ez,15,9,32);
  if(cradle)for(const g of [...castings,seal,...pin])sportArmTip(g);
  if(aligned){
    // The body-side mount sets the arm angle, not the fork's through axis.
    // Keep the fork square through the transverse arm, then blend into the shank.
    const rotation=radiusArmRotation(1);
    const pivot=new THREE.Vector3(x,y,z),v=new THREE.Vector3(),q=new THREE.Vector3();
    for(const g of [...cheeks,pin[0]]){
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);
        q.copy(v).sub(pivot).applyMatrix4(rotation).add(pivot);
        v.lerp(q,1-THREE.MathUtils.smoothstep(v.z-z,46,61));
        p.setXYZ(i,v.x,v.y,v.z);
      }
      g.computeVertexNormals();
    }
  }
  return [[castings,alloy],[[seal],rubber],[pin,steel]];
}

// 501-001 #1: the slotted sill sits on the front plate seam. Only the ears rise to the side members.
const beamEar:XYZ=[299,285,-1186];
function rearCrossmember(cradle=false){
  const [ex,ey,ez]=beamEar;
  const foot:Pair[]=[[0,-1182],[174,-1182],[217,-1191],[258,-1228],[281,-1244],
    [302,-1240],[306,-1224],[299,-1192],[306,-1171],[335,-1163],[341,-1148],[333,-1132],
    [309,-1131],[242,-1141],[154,-1144],[0,-1144]];
  const mirrored=(half:Pair[]):Pair[]=>[...half,...half.slice(1,-1).reverse().map(([x,z]):Pair=>[-x,z])];
  const flange=outline(mirrored(foot),12);
  const sides=[-1,1],parts:Shape[]=[];
  for(const s of sides){
    flange.holes.push(outline([[s*222,-1161],[s*285,-1161],[s*278,-1208]],10));
    for(const [x,z] of [plateSeat,...railSeats.slice(2)])
      flange.holes.push(new THREE.Path().absarc(s*x,z,6.2,0,2*Math.PI,true));
    const stamping=outline([[s*206,-1154],[s*294,-1154],[s*282,-1218]],15);
    stamping.holes.push(outline([[s*219,-1159],[s*286,-1159],[s*279,-1209]],10));
    parts.push(cast(stamping,3.5,.65).rotateX(Math.PI/2).translate(0,51.75,0));
  }
  parts.push(cast(flange,4,.8,7).rotateX(Math.PI/2).translate(0,48,0));
  for(const g of parts){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-4*THREE.MathUtils.smoothstep(Math.abs(p.getX(i)),199,244));
    g.computeVertexNormals();
  }
  const top:Pair[]=[[0,94],[96,94],[129,102],[159,119],[191,147],[223,190],[257,245],
    [286,293],[ex,ey+14],[ex+12,ey+9],[ex+14,ey-8]];
  const wall=outline(mirrored([...top,[288,231],[239,144],[204,86],[165,50],[0,50]]),12);
  for(const s of sides)for(const [x,y,r] of [[ex,ey,5.6],[274,242,4],[257,215,3],[236,183,3],[214,151,3]])
    wall.holes.push(new THREE.Path().absarc(s*x,y,r+.65,0,2*Math.PI,true));
  const slope=(ez-plateSeat[1])/(ey-50);
  const lean=new THREE.Matrix4().makeShear(0,0,0,slope,0,0).setPosition(0,0,plateSeat[1]-50*slope);
  for(const z of [-17,17])parts.push(cast(wall,4,.7,5).translate(0,0,z).applyMatrix4(lean));
  const lid=outline([[-96,-19],[96,-19],[96,19],[-96,19]],2);
  for(const s of sides){
    const slot=cradle?10:8;
    lid.holes.push(outline([[s*3,-slot],[s*84,-slot],[s*84,slot],[s*3,slot]],9));
    const path=top.slice(1,9).map(([x,y]):Pair=>[s*x,y]);
    const returnEdge=path.map(([x,y]):Pair=>[x,y-4]).reverse();
    parts.push(cast(outline([...path,...returnEdge],8),34,.7).applyMatrix4(lean));
  }
  parts.push(cast(lid,4,.85,6).rotateX(Math.PI/2).translate(0,92,0).applyMatrix4(lean));
  const rib=outline([[-92,57],[92,57],[81,74],[-81,74]],6);
  rib.holes.push(outline([[-81,61],[81,61],[77,69],[-77,69]],4));
  parts.push(cast(rib,6,1.3).translate(0,0,-19).applyMatrix4(lean));
  return parts;
}

function rearCradleChannel(){
  const half:Pair[]=[[0,-1558],[137,-1558],[189,-1555],[221,-1535],[302,-1521],
    [327,-1521],[327,-1476],[208,-1476],[148,-1482],[0,-1482]];
  const rail=outline([...half,...half.slice(1,-1).reverse().map(([x,z]):Pair=>[-x,z])],12);
  const parts:Shape[]=[];
  for(const s of [-1,1]){
    rail.holes.push(outline([[s*98,-1543],[s*147,-1543],[s*147,-1513],[s*98,-1513]],11));
    rail.holes.push(new THREE.Path().absarc(s*274,-1496,6,0,2*Math.PI,true),
      new THREE.Path().absarc(s*205,-1525,6,0,2*Math.PI,true));
    parts.push(bush(s*274,83,-1496,11,5.8,32),bush(s*77,68,-1518,13,6,60),
      cast(outline([[s*2,95],[s*134,95],[s*153,102],[s*146,111],[s*2,111]],4),4,.65)
        .translate(0,0,-1485),
      bush(s*205,74,-1525,10,6,45));
  }
  parts.push(cast(rail,6,1.1,8).rotateX(Math.PI/2).translate(0,97,0),
    deck([[-142,-1556],[142,-1556],[140,-1551],[-140,-1551]],103,13,[],2,.8));
  return parts;
}

function rearCradlePlate(){
  const half:Pair[]=[[0,-1740],[72,-1740],[108,-1727],[120,-1680],[156,-1676],
    [208,-1671],[239,-1663],[297,-1668],[376,-1682],[401,-1663],[398,-1639],
    [380,-1615],[295,-1593],[263,-1572],[250,-1547],[255,-1503],[226,-1470],
    [186,-1489],[161,-1535],[144,-1561],[117,-1574],[77,-1560],[0,-1560]];
  const edge=half.slice(1,-1).reverse().map(([x,z]):Pair=>[-x,z]);
  const skin=outline([...half,...edge],17),parts:Shape[]=[];
  for(const s of [-1,1]){
    for(const [x,z,r] of [[34,-1580,6],[67,-1712,6],[142,-1656,6],[205,-1525,6],[368,-1659,8]])
      skin.holes.push(new THREE.Path().absarc(s*x,z,r+1,0,2*Math.PI,true));
    const slot=(points:Pair[],r:number)=>skin.holes.push(outline(points.map(([x,z])=>[s*x,z]),r));
    slot([[268,-1643],[302,-1643],[302,-1632],[268,-1632]],4);
    slot([[317,-1658],[338,-1658],[338,-1642],[317,-1642]],3);
    slot([[157,-1598],[185,-1581],[208,-1578],[220,-1592],[189,-1607]],9);
    slot([[225,-1648],[246,-1649],[250,-1637],[226,-1634]],5);
    const swage=(path:Pair[],width:number,height:number)=>{
      const rail=new THREE.CatmullRomCurve3(path.map(([x,z])=>new THREE.Vector3(s*x,42,z)));
      const profile=outline([[-width,0],[-width*.65,height*.3],[-width*.42,height],
        [width*.42,height],[width*.65,height*.3],[width,0],[width,-2],[-width,-2]],1.6);
      const steps=path.length*5;
      const g=new THREE.ExtrudeGeometry(profile,{steps,depth:1,bevelEnabled:false,curveSegments:3});
      const centers=rail.getSpacedPoints(steps);
      const tangents=centers.map((_,i)=>rail.getTangentAt(i/steps));
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i),v=p.getY(i),j=Math.round(p.getZ(i)*steps);
        const a=centers[j],b=tangents[j];
        p.setXYZ(i,a.x+u*b.z,a.y+v,a.z-u*b.x);
      }
      return g;
    };
    parts.push(bush(s*368,46,-1659,15,8,12),bush(s*205,46,-1525,12,6,12),
      swage([[41,-1595],[92,-1616],[151,-1622],[213,-1619],[266,-1623],[345,-1634],[371,-1635]],5,5),
      swage([[25,-1728],[82,-1720],[106,-1688],[120,-1676],[141,-1670],[170,-1666],[204,-1660],[237,-1656],[307,-1660]],4,6),
      swage([[135,-1582],[154,-1572],[191,-1542],[220,-1547],[230,-1579],[227,-1607]],5,10),
      swage([[239,-1551],[246,-1577],[282,-1601],[330,-1613],[371,-1625]],5,9));
  }
  parts.push(cast(skin,6,1,8).rotateX(Math.PI/2).translate(0,39,0));
  const step=THREE.MathUtils.smoothstep;
  for(const g of parts){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i)),z=p.getZ(i);
      const lip=8*step(x,255,331)*step(z,-1639,-1595);
      const rise=10*step(x,121,170)*step(z,-1600,-1530)*step(Math.hypot(x-205,z+1525),16,45);
      const taper=step(x,217,277)*(1-step(x,337,398))*step(z,-1635,-1585);
      p.setXYZ(i,p.getX(i),p.getY(i)+lip+rise,z-4*taper);
    }
    g.computeVertexNormals();
  }
  return parts;
}

function rearCradleBrace(){
  const parts:Shape[]=[deck([[-93,-1730],[93,-1730],[93,-1694],[-93,-1694]],72,10,
    [[-67,-1712,6],[67,-1712,6]],12,1)];
  for(const side of [-1,1]){
    const tip=side>0?308.9:311;
    const profile:Pair[]=[[75,72],[91,80],[138,119],[308,263],[364,tip-6],[382,tip],[410,tip]];
    const path=profile.map(([x,y]):XYZ=>[side*x,y,-1712+87*THREE.MathUtils.smoothstep(x,77,417)]);
    for(const dz of [-12,12])parts.push(pipe(path.map(([x,y,z])=>[x,y,z+dz]),5));
    for(let i=1;i<path.length;i++){
      const a=new THREE.Vector3(...path[i-1]),b=new THREE.Vector3(...path[i]);
      const delta=b.clone().sub(a);
      parts.push(new THREE.BoxGeometry(delta.length()+3,10,25)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),delta.normalize()))
        .translate(...a.lerp(b,.5).toArray()));
    }
    parts.push(bush(side*421,tip,side>0?-1625.3:-1623.9,17,6,11),bush(side*67,55,-1712,13,6,26),
      bush(side*67,65,-1712,17,6,9));
  }
  return parts;
}

function rearBridgeShape(parts:Shape[],side=false){
  for(const g of parts){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const k=THREE.MathUtils.clamp((y-97)/192,0,1);
      const crown=1-THREE.MathUtils.smoothstep(Math.abs(x),110,185);
      const rise=side?0:(18+3*crown)*THREE.MathUtils.smoothstep(y,50,94)*(1-k);
      p.setXYZ(i,x+Math.sign(x)*(side?85.6:100)*k,y+rise,z+(side?101.2:51)*k);
    }
    g.computeVertexNormals();
  }
  return parts;
}

function rearTower(){
  const [x,y,z]=pdkSeat;
  const wall=mountFace([[-86,0],[-51,0],[-30,-26],[-22,-60],[22,-60],[30,-26],[51,0],[86,0],[83,-17],[44,-42],[33,-73],[43,-130],
    [8,-173],[-54,-186],[-79,-151],[-53,-107],[-48,-68],[-79,-35]],x,13,[],9,1)
    .translate(0,y-8,z);
  const flange:Pair[]=[[-54,-49],[-22,-77],[11,-82],[23,-78],[66,-17],
    [76,50],[69,70],[42,75],[-12,83],[-54,46],[-55,0]];
  const parts:Shape[]=[wall,deck(flange.map(([u,v])=>[x+u,z+v]),y-5,10,
    [[x,z,43],[x,z+lugPitch,4.5],[x,z-lugPitch,4.5],[x+62,z+53,5.5]],9,1)];
  const web:Pair[]=[[-34,-9],[69,-9],[59,-31],[21,-66],[-22,-85],[-42,-41]];
  parts.push(mountFace(web,x+52,9,[],7,1).translate(0,y,z),
    bush(x+62,y-13,z+53,11,5.5,20));
  for(const v of [-25,13,53]){
    const fin=outline([[19,-8],[v<0?56:72,-8],[v<0?56:71,-16],[51,-46],[22,-67]],4);
    parts.push(cast(fin,5,.8).translate(x,y,z+v));
  }
  for(const s of [-1,1]){
    const a=z+s*68;
    parts.push(bush(x,y-14,a,13,4.5,20),bush(x,y+5,a,8,4,8),
      mountFace([[-68,-5],[-30,-5],[-16,-52],[-27,-108],[-49,-120],[-38,-58]],x,41,[],6,.8)
        .scale(1,1,s).translate(0,y,z));
    if(s<0)reverseWinding(parts[parts.length-1]);
  }
  const leg=outline([[x+35,y-32],[x+60,y-31],[x+50,y-87],[x+33,y-116],
    [x+31,y-184],[x+9,y-197],[x+7,y-111]],10);
  parts.push(cast(leg,26,1.5).translate(0,0,z-48),
    mountFace([[-76,-8],[-55,-8],[-32,-65],[-46,-113],[-52,-184],
    [-75,-198],[-87,-165],[-76,-107],[-63,-68]],x+11,18,[],6,1).translate(0,y,z));
  return parts;
}

// WM 4X00IN p.1067: tyre contact plane to the underside of #9 BETWEEN
// the ribs at the wishbone mount. At the original #8 pose the web is at
// Y=7.195 mm; the viewer's 20" rear tread reaches Y=-96.627 mm.
// wheelSizer adds 0.55 mm of radius per inch down (265/35 → 40 → 45).
function rearSupportLift(fit:FrontFit){
  const {inch}=wheels[wheelCode(fit)??"423"];
  const pr=suspensionPr(fit);
  const height=(inch===20?163:164)-(pr==="475"?10:pr==="X73"?20:0);
  const groundY=-96.627-(20-inch)*.55;
  return groundY+height-7.195;
}

type RearSupports={plate?:Shape,diagonal?:Shape,vee?:Shape,crossmember?:Shape,sideMember?:Shape};

// PET 501-001 #8 retains its saved orientation. The two #21 sleeve centres
// are 161.0062 mm apart in the same assembly. Use their ratio on all axes.
function rearPlateGeometry(lift:number,source?:THREE.Object3D,diagonal?:THREE.Object3D,vee?:THREE.Object3D,crossmember?:THREE.Object3D,sideMember?:THREE.Object3D):RearSupports{
  const plate=source?.getObjectByName("P08_PART_001");
  if(!(plate instanceof THREE.Mesh)||!plate.geometry.index)return {};
  plate.updateWorldMatrix(true,false);
  const span=new THREE.Vector3(...forkSeat).distanceTo(new THREE.Vector3(...sportLowerSeat));
  const mm=1000*span/161.0062;
  // Shift the common #8 datum 95 mm rearward to clear the engine with
  // #1 and both #5 castings. #9 and #12 follow without changing bore spacing.
  const pose=new THREE.Matrix4().makeScale(mm,mm,mm).multiply(plate.matrixWorld);
  pose.setPosition(0,27.2+lift,-1184);
  // #12 and #8 both have a 44 mm pitch. Turn the arms forward and keep
  // the centre holes at x=±22, z=-495. The lower flange clears the raised lip.
  const brace=vee?.getObjectByName("P12_PART_005");
  const seat=new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0,31.15,-495);
  return {
    plate:plate.geometry.clone().applyMatrix4(pose),
    ...rearPlateSupports(pose,diagonal,crossmember,sideMember),
    vee:brace instanceof THREE.Mesh&&brace.geometry.index
      ? brace.geometry.clone().applyMatrix4(seat.premultiply(pose)) : undefined
  };
}

// Local bore centres in mm. The right rail is mirrored by installIndexedRear.
function rearPlateSupports(platePose:THREE.Matrix4,source?:THREE.Object3D,crossmember?:THREE.Object3D,sideMember?:THREE.Object3D){
  const brace=source?.getObjectByName("P09_PART_004");
  if(!(brace instanceof THREE.Mesh)||!brace.geometry.index)return {};
  const beam=crossmember?.getObjectByName("P01_PART_002");
  if(beam instanceof THREE.Mesh&&beam.geometry.index){
    // Fit the four outer holes exactly. The scale and fore/aft offset minimise
    // the worst remaining error at #8's two rear seats, in plate units.
    const unit=platePose.getMaxScaleOnAxis();
    const scale=.973667169*unit;
    const origin=new THREE.Vector3().setFromMatrixPosition(platePose);
    origin.add(new THREE.Vector3(0,4.16,-6.834490116).multiplyScalar(unit));
    const frame=new THREE.Matrix4().makeRotationY(Math.PI);
    frame.scale(new THREE.Vector3(scale,scale,scale)).setPosition(origin);

    // Level the web at the rear seat instead of inheriting the pitch of #8.
    const height=new THREE.Vector3(174,-3.8,-311).applyMatrix4(platePose).y-.06;
    const front=new THREE.Vector3(-337,0,-31.3).applyMatrix4(frame).setY(height);
    const rear=new THREE.Vector3(-280.6,0,84.5).applyMatrix4(frame).setY(height);
    const from=new THREE.Vector3(377.624961,0,-34.496120);
    const span=new THREE.Vector3(493.434242,0,-26.256080).sub(from);
    const rail=rearRailPose(from,span,front,rear.sub(front));
    const diagonal=brace.geometry.clone().applyMatrix4(rail);
    return {
      diagonal,
      sideMember:fitRearSideMember(sideMember,rail,diagonal),
      crossmember:beam.geometry.clone().applyMatrix4(frame)
    };
  }

  // Without the new crossmember keep the original two-hole fit on #8.
  const from=new THREE.Vector3(667.100699,0,-9.094535);
  const span=new THREE.Vector3(716.230711,0,-3.647769).sub(from);
  const target=new THREE.Vector3(195,-3.8,-260);
  const pitch=new THREE.Vector3(174,-3.8,-311).sub(target);
  const rail=rearRailPose(from,span,target,pitch);
  return {diagonal:brace.geometry.clone().applyMatrix4(rail.premultiply(platePose))};
}

// #5: the two end bores fix the uniform scale and yaw; the two intermediate
// bores share the same pitch pattern. Seat the horizontal foot on top of #9.
function fitRearSideMember(source:THREE.Object3D|undefined,rail:THREE.Matrix4,diagonal:Shape){
  const part=source?.getObjectByName("P05_PART_003");
  if(!(part instanceof THREE.Mesh)||!part.geometry.index)return;
  part.updateWorldMatrix(true,false);
  diagonal.computeBoundingBox();
  const top=diagonal.boundingBox!.max.y;
  const front=new THREE.Vector3(377.624961,0,-34.496120).applyMatrix4(rail).setY(top);
  const back=new THREE.Vector3(716.230711,0,-3.647769).applyMatrix4(rail).setY(top);
  // Source scene in metres, installed frame in millimetres.
  const from=new THREE.Vector3(.372291991,.046887587,-1.188024205);
  const span=new THREE.Vector3(.242580365,.046887587,-1.558471288).sub(from);
  const pose=rearRailPose(from,span,front,back.sub(front));
  return part.geometry.clone().applyMatrix4(pose.multiply(part.matrixWorld));
}

function rearRailPose(from:THREE.Vector3,span:THREE.Vector3,target:THREE.Vector3,pitch:THREE.Vector3){
  const scale=pitch.length()/span.length();
  // Seat the flat face (y=0) on the underside of #8, with the channels facing out.
  const angle=Math.atan2(span.z,span.x)-Math.atan2(pitch.z,pitch.x);
  const pose=new THREE.Matrix4().makeRotationY(angle);
  pose.scale(new THREE.Vector3(scale,scale,scale));
  pose.setPosition(target.sub(from.applyMatrix4(pose)));
  return pose;
}

function rearFrame(cradle:boolean,pdk:boolean,fittedVee:boolean,fittedBeam:boolean):Chassis {
  const frame:Chassis={};
  if(!fittedBeam)frame["2_5011"]=[[cradle?rearBridgeShape(rearCrossmember(true)):rearCrossmember(),alloy]];
  if(!fittedVee)frame["3_5011"]=[[cradle?rearCradleBrace():rearVee(pdk),steel]];
  return frame;
}

function armSection(rim:Shape,station:number){
  const {position,uv}=rim.attributes;
  const points:THREE.Vector3[]=[],coords:number[]=[];
  const vertex=(i:number)=>({
    p:new THREE.Vector3().fromBufferAttribute(position,i),
    t:new THREE.Vector2().fromBufferAttribute(uv as THREE.BufferAttribute,i)
  });
  type Corner=ReturnType<typeof vertex>;
  const emit=(...items:Corner[])=>{
    for(const {p,t} of items){points.push(p);coords.push(t.x,t.y);}
  };
  const split=(a:Corner,b:Corner)=>{
    const [l,r]=a.p.x<b.p.x?[a,b]:[b,a];
    const ratio=(station-l.p.x)/(r.p.x-l.p.x);
    return {p:l.p.clone().lerp(r.p,ratio),t:l.t.clone().lerp(r.t,ratio)};
  };
  for(let i=0;i<position.count;i+=3){
    const tri=[vertex(i),vertex(i+1),vertex(i+2)];
    const k=tri.findIndex((a,j)=>tri.every((b,t)=>j===t||(a.p.x<station)!==(b.p.x<station)));
    if(k<0){emit(...tri);continue;}
    const a=tri[k],b=tri[(k+1)%3],c=tri[(k+2)%3],u=split(a,b),v=split(a,c);
    emit(a,u,v,u,b,c,u,c,v);
  }
  return new THREE.BufferGeometry().setFromPoints(points).setAttribute("uv",new THREE.Float32BufferAttribute(coords,2));
}

function armCrown(rim:Shape){
  const g=[425,480,500].reduce<Shape>(armSection,rim);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),relief=4.2*Math.max(0,Math.min((x-425)/55,(500-x)/20));
    p.setY(i,p.getY(i)-relief);
  }
  g.computeVertexNormals();
  return g;
}

// PET 501-001 #21: establish the common scan frame before fitting the casting.
// The sleeve centres set position and uniform scale. Orient the inboard
// sleeve towards the pivot ears without straightening the tilted ball stud.
function lowerArmGeometry(source?:THREE.Object3D,fit?:WishboneFit){
  if(!source)return;
  let sleeveStart=0,sleeveEnd=0,innerStart=0,innerEnd=0,studStart=0,studEnd=0,vertices=0;
  const sections=[
    ["Casting","InnerEye","MiddleBoss","BallSeat"],
    ["InnerShell","InnerSleeve","MiddleRim","MiddleSleeve","BallCap","Clip","Retainer","Stud"],
    ["InnerBush","MiddleBushing","Boot"],
  ];
  const parts:Shape[]=[];
  const counts:number[]=[];
  for(const section of sections){
    let count=0;
    for(const name of section){
      const mesh=source.getObjectByName("21_"+name);
      if(!(mesh instanceof THREE.Mesh) || !mesh.geometry.index)return;
      parts.push(mesh.geometry);
      const n=mesh.geometry.attributes.position.count;
      if(name==="MiddleSleeve"){sleeveStart=vertices;sleeveEnd=vertices+n;}
      if(name==="InnerSleeve"){innerStart=vertices;innerEnd=vertices+n;}
      if(name==="Stud"){studStart=vertices;studEnd=vertices+n;}
      vertices+=n;
      count+=mesh.geometry.index.count;
    }
    counts.push(count);
  }
  const g=mergeGeometries(parts);
  if(!g)return;
  let offset=0;
  for(const [i,count] of counts.entries()){
    g.addGroup(offset,count,i);
    offset+=count;
  }
  const centre=(name:string)=>{
    const mesh=source.getObjectByName("21_"+name) as THREE.Mesh;
    mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
  };
  const origin=centre("InnerSleeve");
  const span=centre("MiddleSleeve").sub(origin);
  const pivot=new THREE.Vector3(...sportLowerSeat);
  const target=new THREE.Vector3(...forkSeat).sub(pivot);
  const scale=target.length()/span.length();
  const frame=(x:THREE.Vector3,y:THREE.Vector3,at:THREE.Vector3)=>{
    x.normalize();
    y.projectOnPlane(x).normalize();
    return new THREE.Matrix4().makeBasis(x,y,x.clone().cross(y)).setPosition(at);
  };
  // Scan-space inner bore direction, measured in the original GLB.
  const scan=frame(span,new THREE.Vector3(-.02486998,-.02185674,-.99945173),origin);
  const pose=frame(target,new THREE.Vector3(0,0,1),pivot);
  pose.scale(new THREE.Vector3().setScalar(scale)).multiply(scan.invert());
  g.applyMatrix4(pose);
  // Preserve the scanned OD, seat faces and entry chamfers. Only the
  // middle sleeve has a 12.04 mm ID incompatible with the M14 through bore.
  const {centre:middle,axis,boreRadius}=middleJoint;
  const v=g.attributes.position;
  const radial=new THREE.Vector3();
  for(let i=sleeveStart;i<sleeveEnd;i++){
    radial.fromBufferAttribute(v,i).sub(middle).projectOnPlane(axis);
    const r=radial.length();
    if(r>=7)continue;
    radial.setLength(boreRadius/(fit?.scale??1)-6.02087);
    v.setXYZ(i,v.getX(i)+radial.x,v.getY(i)+radial.y,v.getZ(i)+radial.z);
  }
  if(fit){
    // Keep the M12 stud at its measured size. Its base, not its tip, follows
    // the scaled socket. Both bore diameters remain clear of their M12/M14 pins.
    for(let i=innerStart;i<innerEnd;i++){
      radial.fromBufferAttribute(v,i).sub(pivot).projectOnPlane(innerSleeveAxis);
      if(radial.length()>=8)continue;
      radial.multiplyScalar(1/fit.scale-1);
      v.setXYZ(i,v.getX(i)+radial.x,v.getY(i)+radial.y,v.getZ(i)+radial.z);
    }
    const root=lowerStudRoot;
    for(let i=studStart;i<studEnd;i++){
      radial.fromBufferAttribute(v,i).sub(root).divideScalar(fit.scale).add(root);
      v.setXYZ(i,radial.x,radial.y,radial.z);
    }
    g.applyMatrix4(fit.pose);
  }
  return g;
}

function lowerCasting(hx:number,casting:Shape[],pins:Shape[],seals:Shape[],cradle=false,aligned=false):Finish[]{
  const [cx,y,z]=forkSeat;
  const web=deck([[392,z-17],[464,z-28],[560,z-41],[cx+10,z-45],[hx-11,z-31],[hx+16,z-20],
    [hx+23,z-9],[hx+23,z+9],[hx+13,z+24],[cx+8,z+45],[561,z+41],[462,z+28],[392,z+17]],y,10,
    [[cx,z,22],[hx,z,16],[cx-51,z,7.5],[471,z,4.6]],14,1.6);
  // Split long faces before lifting the two ends, keeping the fork seat flat.
  const ribs:Shape[]=[aligned?new TessellateModifier(48,6).modify(web):web];
  for(const s of [-1,1]){
    const edge=(path:Pair[],h:number)=>deck(path.map(([a,b])=>[a,z+s*b]),y,h,[],5,1.1);
    let rim:Shape=cradle&&s<0?uprightSweep([
      [-y,392,z-15.5,9,1.2],[-y-2,396,z-16,10.5,3.4],[-y-11.6,407,z-17,11,3.6],
      [-y-12,420,z-19,11,3.6],[-y-9,429,z-20.5,11,3.6],[-y+.35,436,z-21.5,11,3.6],
      [-y+10.4,447,z-23.5,11,3.6],[-y+9.7,454,z-24,11,3.6],[-y+5,462,z-25.5,11,3.6],
      [-y,470,z-26.5,11,3.6],[-y,495,z-30,11,3.6],[-y,525,z-34,11,3.6],
      [-y,560,z-39.5,11,3.6],[-y,cx+5,z-42.5,11,3.6],[-y,cx+11,z-42,11,3.6],
      [-y,cx+28,z-37,11,3.6],[-y,hx-25,z-33,11,3.6],[-y,hx-9,z-28,11,3.6],
      [-y,hx+10,z-22.4,11,3.5],[-y,hx+14,z-21.2,9.5,1.8]
    ]).rotateZ(-Math.PI/2):edge([[393,13],[470,24],[561,37],[cx+9,40],[hx-9,26],[hx+12,17],
      [hx+15,22],[hx-9,31],[cx+10,45],[560,42],[470,29],[393,18]],22);
    if(cradle&&s>0){
      rim=new TessellateModifier(150,3).modify(rim);
      const p=rim.attributes.position,step=THREE.MathUtils.smoothstep;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),offset=p.getZ(i)-z;
        const side=1-step(offset,25,27.6);
        const seat=71*(1-step(x,364,469));
        const crown=35-.39*(x-470);
        const front=THREE.MathUtils.lerp(.94*seat,crown,step(x,390,457))*(1-step(x,490,550));
        const lift=THREE.MathUtils.lerp(seat,front,side);
        p.setY(i,p.getY(i)+lift*step(p.getY(i),y,y+10));
        p.setZ(i,p.getZ(i)+.44*side*step(x,464,477)*(1-step(x,480,530)));
      }
    }
    ribs.push(rim,
      edge([[412,8],[489,13],[cx-13,28],[cx-16,32],[487,18],[412,12]],18),
      edge([[cx+15,27],[hx-10,14],[hx-10,19],[cx+19,31]],19));
  }
  if(cradle){
    const lip=outline([[cx-54,99],[cx-23,114],[cx+7,115],[hx-19,123],[hx+1,121],
      [hx+4,110],[hx+1,91],[hx-6,77],[hx-19,68],[cx+22,57],[cx+6,46],[cx-9,39],[cx-39,34],[cx-46,42]],6);
    const rim=mergeVertices(new TessellateModifier(12,10).modify(cast(lip,9,2,6)),.00001);
    const p=rim.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=THREE.MathUtils.smoothstep(p.getX(i),cx+10,hx+4);
      const roll=1-THREE.MathUtils.smoothstep(p.getY(i),36,63);
      p.setZ(i,p.getZ(i)+z-41+18*t-4*roll);
    }
    rim.computeVertexNormals();
    const outboard=uprightSweep([
      [607,-1374,-77,2.5,14],[605,-1371,-69,4,25],[599.7,-1363,-67,9.2,24],
      [581,-1347,-65,10.4,25],[570,-1333,-64,8,26],[566,-1310,-67,6,25],
      [564,-1280,-71,7,24]
    ]).rotateX(Math.PI/2);
    const inboard=uprightSweep([
      [523.65,-1356,-40.4,2.3,15.4],[518.75,-1350,-43.8,5.6,21.7],[513.55,-1339,-50,7.7,28],
      [507.34,-1327,-54,7,32],[506,-1310,-61,5,30],[511,-1290,-79,4,25],
      [518,-1262,-92,4,16]
    ]).rotateX(Math.PI/2);
    casting.push(rim,outboard,inboard);
  }
  for(const g of ribs){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=THREE.MathUtils.smoothstep(p.getX(i),392,cx-45);
      const rise=(119-y)*THREE.MathUtils.smoothstep(p.getX(i),cx+32,hx);
      if(cradle){
        const [u,v,w]=sportLowerSeat;
        const k=1-t;
        const arch=g===web?1.65*THREE.MathUtils.smoothstep(z-p.getZ(i),0,17)*
          (1-THREE.MathUtils.smoothstep(p.getX(i),398,455)):0;
        p.setXYZ(i,p.getX(i)+(u-378)*k,p.getY(i)+(v-y)*k+rise+arch,p.getZ(i)+(w-z)*k);
      }else p.setY(i,p.getY(i)+(129-y)*(1-t)+rise);
    }
    g.computeVertexNormals();
  }
  if(cradle)ribs[4]=armCrown(ribs[4]);
  casting.push(...ribs,bush(cx,y,z,32,22,33),bush(hx,119,z,21,10,22),
    between([hx,114,z],[hx,171,z],8),between([hx,164,z],[hx,174,z],11));
  seals.push(bush(cx,y,z,22,10,30),bush(hx,127,z,15,8,7));
  pins.push(bush(cx,y,z,10,7,36));
  return [[casting,alloy],[pins,steel],[seals,rubber]];
}

// 501-001 #16: local +X goes from ball centre to sleeve and -Z follows the stud.
// The casting and bushes remain rigid. Fit the integral stud to the installed
// carrier before mirroring, without adding a fastener or moving the carrier.
const toeGroups=[
  ["16_Casting","16_Crimp"],
  ["16_Closure","16_BushSleeve","16_Pin","16_TopClip"],
  ["16_SilentBlock","16_Gaiter","16_Wire"],
];
function toeParts(source?:THREE.Object3D){
  if(!source)return;
  const parts:Shape[][]=[];
  for(const names of toeGroups){
    const section:Shape[]=[];
    for(const name of names){
      const node=source.getObjectByName(name);
      if(!(node instanceof THREE.Mesh))return;
      section.push(node.geometry);
    }
    parts.push(section);
  }
  return parts;
}

function toePlacement(right:boolean){
  // Section fit of the 981 carrier mesh, in the unmirrored assembly frame (mm).
  // 56.90 is the last clear axial offset before taper contact, not an OE dimension.
  const normal=new THREE.Vector3(.274512,-.089141,.957443).normalize();
  const bore=new THREE.Vector3(588.0744+rearFace(right,false)-rearFace(false,false),194.1597,-1451.0004);
  const ball=bore.clone().addScaledVector(normal,-56.90);
  // Recover the original inboard centre before mirroring. Yaw about the
  // installed ball only: keep both heights, link length and stud pose.
  const axis=new THREE.Vector3(.287,-.094,1).normalize();
  const datum=new THREE.Vector3(588.07+rearFace(right,false)-rearFace(false,false),194.15,-1451)
    .addScaledVector(axis,-60);
  const along=new THREE.Vector3(...sportToeSeat).sub(datum).projectOnPlane(axis).normalize();
  const length=340.966;
  const span=datum.addScaledVector(along,length).sub(ball);
  const yaw=new THREE.Matrix4().makeRotationY(Math.atan2(-span.z,-span.x));
  // Move both ends out equally. The ball to bore line now meets the
  // transverse arm at 90 degrees in plan without changing either height.
  ball.x=bore.x;
  const eye=span.applyMatrix4(yaw).add(ball);
  along.transformDirection(yaw);
  axis.transformDirection(yaw);
  const pose=new THREE.Matrix4().makeBasis(along,along.clone().cross(axis),axis.clone().negate())
    .setPosition(eye.clone().addScaledVector(along,-length));
  return {pose,axis,eye,normal,ball,bore};
}

// PET 501-001 #16. The visible joint is square in plan. Inside the
// casting the smooth taper follows the original angled bore and stops
// below its far face; do not generate the projecting threaded extension.
function toeStud(bore:THREE.Vector3,normal:THREE.Vector3){
  const taper:Pair[]=[[-21,0],[-21,6.5],[-17,7.25],[1,7.1],[9,5.35],[12,5.35],[12,0]];
  const g=new THREE.LatheGeometry(taper.map(([z,r])=>new THREE.Vector2(r,z)),40);
  g.deleteAttribute("uv");
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),normal))
    .translate(bore.x,bore.y,bore.z);
}

// Extend the existing boot to the uneven rear face of the V497 carrier.
// Axial offsets sampled at the lip on the fitted mesh (mm, not OE specs).
function toeBootLip(bore:THREE.Vector3,ball:THREE.Vector3){
  const face=[-17,-16.7,-16.5,-16.6,-16.5,-16.5,-16.4,-16.1,-15.2,-13.9,-12.6,-12,
    -12.1,-13.5,-15,-16.3,-17.7,-18.8,-18.9,-18.9,-18.6,-18.3,-17.9,-17.4];
  const rim:Pair[]=[[9,-31],[13,-31],[13.5,-29],[13.5,-25],[15,-23],[15,0],[14,0],[8.5,-21],[9,-31]];
  const g=new THREE.LatheGeometry(rim.map(([r,z])=>new THREE.Vector2(r,z)),face.length).rotateX(Math.PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const j=i%rim.length;
    const index=(Math.floor(i/rim.length)+3*face.length/4)%face.length;
    if(j===5||j===6)p.setZ(i,face[index]-(j===5 ? .4 : 1.25));
    p.setY(i,p.getY(i)+(ball.y-bore.y)*(1-THREE.MathUtils.smoothstep(p.getZ(i),-31,-21)));
  }
  g.deleteAttribute("uv");
  g.computeVertexNormals();
  return g.translate(bore.x,bore.y,bore.z);
}

function fittedToeArm(parts:Shape[][],right:boolean):Finish[]{
  const {pose,axis,eye,normal,ball,bore}=toePlacement(right);
  const along=eye.clone().sub(ball).normalize();
  const up=along.clone().cross(axis).normalize();
  const arm=new THREE.Matrix4().makeBasis(along,up,along.clone().cross(up)).setPosition(ball);
  const colors=[alloy,steel,rubber];
  return parts.map((section,i)=>{
    const shapes=section.map((g,j)=>{
      const name=toeGroups[i][j];
      if(name==="16_Pin")return toeStud(bore,normal);
      const frame=name==="16_BushSleeve"?pose:arm;
      return g.clone().scale(1000,1000,1000).applyMatrix4(frame);
    });
    if(i===2)shapes.push(toeBootLip(bore,ball));
    return [shapes,colors[i]];
  });
}

// Same plan alignment for the procedural fallback and its support.
function fallbackToeSeat():XYZ{
  const [x,y,z]=sportToeSeat;
  const [u,,w]=sportToeEye;
  return [u-Math.hypot(u-x,w-z),y,w];
}

function sportToeArm():Finish[]{
  const [x,y,z]=fallbackToeSeat();
  const [u,v,w]=sportToeEye;
  const a:XYZ=[x+22,y,z],b:XYZ=[u-18,v,w];
  const span=b[0]-a[0];
  const rail=axisTube(a,[a[0]+1,y,z],[[4,6.5],[4,14],[15,13],[23,12],[34,11],[50,10.5],
    [span-45,10.5],[span-24,10.5],[span-18,10.5],[span-13,9.5],[span-10,9.5],[span-4,11],
    [span-4,8.5],[span-10,8.5],[span-10,0],[11,0],[11,6.5]]);
  const shaft=rail.attributes.position;
  for(let i=0;i<shaft.count;i++){
    const d=shaft.getX(i)-a[0],t=d/span;
    const lift=THREE.MathUtils.smoothstep(d,11,34)*THREE.MathUtils.smoothstep(span-d,10,14);
    const cy=THREE.MathUtils.lerp(d<span/2?y:v,THREE.MathUtils.lerp(y+9.6,v+4.7,t),lift);
    shaft.setY(i,shaft.getY(i)+cy-y);
  }
  rail.computeVertexNormals();
  const casting:Shape[]=[rail,axisTube(b,[b[0]+1,v,w],[[-4,10],[-4,11],[-3,12],[.6,12],[4,10.15],[4,10]]),
    deck([[x-26,z-10],[x+26,z-10],[x+26,z+10],[x-26,z+10]],y-23,7,[],5,1)];
  const seals:Shape[]=[eyeX(...b,10,8,8)];
  for(const sign of [-1,1]){
    const cx=x+sign*22;
    casting.push(eyeX(cx,y,z,20,11,8),boxAt(cx,y-18,z,8,10,19));
    seals.push(eyeX(cx,y,z,11,6,8));
  }
  const cap=axisTube([u,v,w],[u,v,w+1],[[-2.7,5],[-2.7,12.6],[-4.65,12.6],[-4.65,12.95],
    [-2.04,12.95],[-2.04,8.95],[19.5,8.95],[19.5,5]]);
  const pins=[between([x-32,y,z],[x+32,y,z],6),eyeX(x-29,y,z,12,6,6),
    between([u-27,v,w],[u-14,v,w],8),cap,between([u,v,w-2.7],[u,v,w+19.5],5)];
  const plug=new THREE.CylinderGeometry(12.35,12.55,1.15,64,3);
  const surface=plug.attributes.position;
  for(let i=0;i<surface.count;i++){
    const t=surface.getY(i)/1.15+.5;
    surface.setY(i,surface.getY(i)+.16*t*(1-Math.hypot(surface.getX(i),surface.getZ(i))/12.35));
  }
  plug.computeVertexNormals();
  seals.push(plug.rotateX(-Math.PI/2).translate(u,v,w-3.275));
  return [[casting,alloy],[pins,steel],[seals,0x72777a]];
}

function toeLinkWeb(inner:number,end:XYZ){
  const [x,y,z]=end,length=x-inner;
  const web=outline([[14,-16],[36,-9],[length-30,-8],[length-15,-12],[length,-15],
    [length,15],[length-15,12],[length-30,8],[36,9],[14,16]],10);
  const rails=[cast(web,7,1.3)];
  for(const s of [-1,1]){
    const ledge=outline([[14,s*11],[38,s*6],[length-32,s*5],[length-12,s*9],[length,s*11],
      [length,s*15],[length-13,s*13],[length-32,s*9],[38,s*10],[14,s*16]],6);
    rails.push(cast(ledge,19,1.4));
  }
  const axis=new THREE.Matrix4().makeShear((y-161)/length,0,0,0,0,0).setPosition(inner,161,z);
  return rails.map(g=>g.applyMatrix4(axis));
}

export const clutchLinePrefix="RearSusp981__clutchLine";

function spun(a:XYZ,b:XYZ,profile:Pair[]){
  const direction=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
  return new THREE.LatheGeometry([...profile,profile[0]].map(([d,r])=>new THREE.Vector2(r,d)),20)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction)).translate(...a);
}

const shiftStand="RearSusp981__shiftStand";

function cableStand():Finish[]{
  const face=outline([[-37,247],[37,247],[37,275],[33,282],[28,282],[28,271],
    [26,265],[22,262],[18,261],[14,262],[10,265],[8,271],[8,282],[-8,282],
    [-8,271],[-10,265],[-14,262],[-18,261],[-22,262],[-26,265],[-28,271],
    [-28,282],[-33,282],[-37,275]],2);
  const web=cast(face,3.2,.45).translate(0,0,68);
  const foot=deck([[-37,66],[37,66],[37,87],[32,91],[19,91],[14,82],
    [-14,82],[-19,91],[-32,91],[-37,87]],247,3.2,[[-27,81,3.5],[27,81,3.5]],3,.5,6);
  const gusset=outline([[69,248],[79,248],[69,259]],1.5);
  const ribs=[-33,33].map(x=>cast(gusset,2.8,.4).rotateY(-Math.PI/2).translate(x,0,0));
  return [[[web,foot,...ribs],steel]];
}

const shiftCables="RearSusp981__shiftCables";

const shiftCarrier="RearSusp981__shiftHolder";
const cableSeat=(upper:boolean):XYZ=>upper?[35,388,-1548]:[-35,378,-1502];

const shiftLink="RearSusp981__shiftLink";

const pdkShift="RearSusp981__shiftPDK";

function parkingCableSeat(){
  const ball:XYZ=[-200.11,204+pdkLift,-1633];
  const ferrule:XYZ=[-216,324+pdkLift,-1474];
  const direction=new THREE.Vector3(...ferrule).sub(new THREE.Vector3(...ball));
  const span=direction.length();
  direction.normalize();
  return {ball,ferrule,direction,span};
}

// PET 701-001/7, WM 371319. Fit the fork to the ferrule groove and
// the two-hole foot to the outside of the lifted PDK casting (car mm).
function parkingCableBracket():Finish[]{
  const {ferrule,direction}=parkingCableSeat();
  const up=new THREE.Vector3().crossVectors(direction,new THREE.Vector3(1,0,0)).normalize();
  const inward=new THREE.Vector3().crossVectors(up,direction);
  const frame=new THREE.Matrix4().makeBasis(inward,up,direction).setPosition(...ferrule);
  const fork=new THREE.Shape();
  fork.moveTo(-10.1,12).lineTo(-10.1,0).absarc(0,0,10.1,Math.PI,2*Math.PI,false);
  fork.lineTo(10.1,12).lineTo(12,15).lineTo(16,15).quadraticCurveTo(18,15,18,12);
  fork.lineTo(18,7).quadraticCurveTo(18,3,22,1).lineTo(31,-15).lineTo(31,-30);
  fork.lineTo(26,-30).quadraticCurveTo(24,-30,22,-27).lineTo(14,-20);
  fork.quadraticCurveTo(11,-18,6,-18).lineTo(0,-18).absarc(0,0,18,-Math.PI/2,-Math.PI,true);
  fork.lineTo(-18,12).quadraticCurveTo(-18,15,-16,15).lineTo(-12,15).closePath();
  const rib=outline([[21,0],[30,0],[30,-19],[27,-19],[21,-4]],2);
  // Carry the fork above the PDK console, retaining its foot on the case.
  const foot=outline([[-24,-9],[10,-9],[15,-14],[15,-24],[10,-29],[-19,-29],[-24,-24]],4);
  for(const x of [6,-10])foot.holes.push(new THREE.Path().absarc(x,-18,4.75,0,2*Math.PI,true));
  return [[[
    cast(fork,4.8,.35,12).applyMatrix4(frame),
    cast(rib,3,.45).rotateX(Math.PI/2).translate(0,-27,0).applyMatrix4(frame),
    mountFace([[-1491,299],[-1480,299],[-1450,341],[-1450,354],
      [-1465,351],[-1491,309]],-185,5,[],3,.5),
    cast(foot,5.5,.5,12).rotateY(Math.PI/2+.04).translate(-184.29,310,-1474),
  ],steel]];
}

// PET 701-001/5, WM 371319. Car-space mm, from the tunnel adjuster to
// the exposed ball of PDK981__parkingLever. The intermediate bends are fitted.
function parkingLockCable():Finish[]{
  const {ball,ferrule,direction,span}=parkingCableSeat();
  const rear=(d:number):XYZ=>new THREE.Vector3(...ball).addScaledVector(direction,d).toArray();
  const front=(d:number):XYZ=>[0,271,68-d];
  const jacket=(path:XYZ[],segments:number,r:number)=>new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p))),segments,r,16);
  // The cable runs through the existing saddle and the rear bulkhead boot.
  const pass:XYZ=[0,266,-532];
  const sheath:Shape[]=[
    jacket([front(15),front(54),front(157),[0,220,-314],[0,222,-475],pass],60,5.5),
    jacket([pass,[0,322,-571],[0,539,-637],[0,661,-748],[-8,702,-931],
      [-30,697,-1098],[-64,652,-1233],[-94,535,-1278],[-230,424,-1384],
      [-216,413,-1401],rear(span+29),rear(span+16)],148,8.6),
    spun(front(0),front(1),[[58,5.5],[58,8],[61,9],[157,9],[160,8],[160,5.5]]),
  ];
  const boot=outline([[-31,-16],[31,-16],[35,-10],[35,10],[29,17],[-29,17],[-35,10],[-35,-10]],6);
  boot.holes.push(new THREE.Path().absarc(0,0,9.6,0,2*Math.PI,true));
  sheath.push(cast(boot,10,.85,8).rotateX(Math.PI/4).translate(...pass),
    spun(pass,[0,267,-533],[[-9,6],[-9,12],[-5,15],[5,15],[12,10],[12,9]]));
  const coupling=(a:XYZ,b:XYZ,r:number)=>spun(a,b,[
    [-16,4],[-16,8],[-14,10],[-6,10],[-5,12],[-3,12],[-3,9.4],
    [3,9.4],[3,12],[6,12],[7,10],[12,10],[14,11],[16,11],[18,r],[18,4]]);
  const collars=[coupling(front(0),front(1),5.5),coupling(ferrule,rear(span+1),8.6)];
  const core=[between([0,271,153],front(-13),3),between(rear(9),rear(span-14),3.1)];
  // Cup opening faces the lever. Keep the joint cavity clear of the 11 mm ball.
  const socket=spun(ball,[ball[0]-1,ball[1],ball[2]],[
    [-4.6,4.9],[-4.6,8.6],[-3.4,10.5],[3.5,10.5],[5,9.7],[6.7,8.2],
    [7.8,5],[7.8,1.8],[5.7,1.8],[4.8,3.8],[3,5.3],[0,5.95],[-3,5.3]]);
  const ends=[socket,spun(ball,ferrule,[[9,3.2],[9,5],[14,5],[17,4],[31,4],
    [32,5.4],[38,5.4],[40,4],[40,3.2]]),
    spun(ferrule,ball,[[15,3.3],[15,7.2],[21,7.2],[23,6],[79,5.5],[82,6],[85,5],[85,3.3]])];
  return [[sheath,rubber],[collars,iron],[core,steel],[ends,graphite]];
}

function pdkSelector():Chassis{
  const foot=deck([[-60,146],[-15,146],[-15,137],[15,137],[15,146],[60,146],
    [60,323],[-60,323]],248,8,[[-51,154,3.6],[51,154,3.6],[-51,314,3.6],[51,314,3.6],[0,142,2.6]],5,.65,8);
  const shell:Pair[]=[[-55,174],[-32,174],[-28,169],[-14,169],[-14,197],[14,197],
    [14,169],[33,169],[38,174],[55,174],[55,296],[48,304],[-48,304],[-55,296]];
  const lid:Pair[]=[[-56,173],[-8,173],[-8,184],[8,184],[8,173],[56,173],
    [56,218],[59,222],[59,244],[56,249],[56,300],[45,305],[-45,305],[-56,300]];
  const walls=[foot,deck(shell,287,71,[],5,1.6),deck(lid,327,7,[],4,.8),
    deck(shell,260,4,[],5,.7),deck(shell,319,4,[],5,.6)];
  const cap:Shape[]=[],pads:Shape[]=[];
  const panel=(path:Pair[],y:number,w:number)=>deck(path,y,w,[],4,.4);
  const lug=outline([[-26,283],[-24,262],[-17,257],[17,257],[24,262],[26,283],
    [13,288],[-13,288]],4);
  lug.holes.push(outline([[-13,264],[13,264],[13,281],[-13,281]],3));
  walls.push(cast(lug,11,.9).translate(0,0,157),
    deck([[-11,177],[11,177],[11,200],[-11,200]],285,7,[],3,.6));
  const crown=outline([[195,330],[198,341],[207,350],[217,353],[236,353],[248,350],
    [258,345],[263,330],[253,329],[248,337],[233,343],[211,343],[206,338],[203,329]],5);
  cap.push(cast(crown,87,1,6).rotateY(-Math.PI/2));
  for(const s of [-1,1]){
    const web=outline([[149,251],[155,278],[173,278],[179,251]],2);
    walls.push(cast(web,4,.45).rotateY(-Math.PI/2).translate(s*22,0,0));
    walls.push(deck([[s*54,162],[s*54,174],[s*28,185],[s*26,164]],257,11,[[s*42,168,3.7]],4,.6,7));
    for(const z of [188,212,251,283]){
      const rib=outline([[s*52,253],[s*58,253],[s*56,317],[s*52,320]],2);
      walls.push(cast(rib,3,.45,2).translate(0,0,z));
    }
    cap.push(panel([[s*13,176],[s*49,176],[s*40,204],[s*13,196]],331,2.5),
      panel([[s*42,244],[s*54,294],[s*51,296],[s*39,252]],331,3),
      panel([[s*41,216],[s*53,178],[s*50,176],[s*38,211]],331,3));
    const sill=outline([[195,330],[204,343],[220,350],[242,348],[256,343],[262,330]],7);
    cap.push(cast(sill,4,.7).rotateY(-Math.PI/2).translate(s*42,0,0));
  }
  pads.push(panel([[-37,267],[37,267],[45,300],[-45,300]],331.5,3.4));
  for(const z of [205,243]){
    const patch=panel([[-36,-9],[36,-9],[36,9],[-36,9]],0,2);
    patch.rotateX(z===205?-.55:.25).translate(0,z===205?348.5:352,z);
    cap.push(patch);
  }
  const slot=outline([[-26,209],[-16,204],[18,204],[26,209],[26,236],[19,241],[-19,241],[-26,236]],6);
  slot.holes.push(outline([[-13,210],[11,210],[11,229],[-13,229]],6));
  cap.push(cast(slot,3,.5).rotateX(Math.PI/2).translate(0,353,0));
  const start:XYZ=[1.1,349,216.4],end:XYZ=[1.1,462.75,248.85];
  const length=Math.hypot(end[1]-start[1],end[2]-start[2]);
  const shaft=spun(start,end,[[0,0],[0,10],[8,10],[10,8],[24,8],[26,9],[29,9],[30,6.6],
    [length-10,6.6],[length-9,5],[length,5],[length,0]]);
  const pin=spun([0,271,182],[0,272,182],[[-9,0],[-9,4.3],[-8,5],[10,5],[11,7],[14,7],[14,0]]);
  const eye=spun([0,271,182],[0,272,182],[[-8,5.2],[-8,9],[-6,11],[6,11],[8,9],[8,5.2]]);
  const neck=deck([[-7,154],[7,154],[7,165],[9,175],[5,176],[-5,176],[-9,175],[-7,165]],271,9,[],2,.5);
  const lock=(p:Pair[])=>spun([0,271,0],[0,271,1],p);
  const adjust:Shape[]=[lock([[105,3.4],[105,8],[107,10],[111,10],[112,8],[112,3.4]]),
    lock([[149,3.4],[149,10],[157,10],[160,7],[160,0],[154,0],[154,3.4]]),
    new THREE.LatheGeometry([[9,111],[9,150],[3.4,150],[3.4,111],[9,111]].map(([r,z])=>new THREE.Vector2(r,z)),
      20,.51,2*Math.PI-1.02).rotateX(Math.PI/2).rotateZ(Math.PI).translate(0,271,0)];
  for(const s of [-1,1])adjust.push(panel([[s*7,110],[s*12,111],[s*12,119],[s*7,124]],271,5));
  for(const z of [150,153,156])adjust.push(lock([[z,9],[z,10.7],[z+1,10.7],[z+1,9]]));
  const cradle=outline([[-43,287],[-14,287],[-14,271],[-11,262],[-6,258],[6,258],[11,262],[14,271],
    [14,287],[43,287],[43,295],[19,295],[17,292],[11,292],[11,271],[9,265],[5,261],
    [-5,261],[-9,265],[-11,271],[-11,292],[-17,292],[-19,295],[-43,295]],2);
  const seat=[cast(cradle,5,.45).translate(0,0,68),
    deck([[-45,66],[-18,66],[-18,79],[-22,91],[-43,91]],289,4,[[-32,75,3.5],[-32,85,2.8]],4,.45,6),
    deck([[18,66],[45,66],[43,85],[26,85],[18,80]],289,4,[[32,75,3.5]],4,.45,6)];
  return {Housing:[[walls,rubber],[cap,0x383b3e],[pads,iron],[[shaft,pin],steel]],
    Stand:[[seat,steel]],Cable:parkingLockCable(),CableBracket:parkingCableBracket(),
    Adjuster:[[adjust,graphite],[[neck,eye],iron]]};
}

function cabinShift():Chassis{
  const side=(path:Pair[],x:number,w:number,r=3)=>cast(outline(path,r),w,.5).rotateY(-Math.PI/2).translate(x,0,0);
  const foot=outline([[-60,146],[-43,146],[-36,158],[36,158],[43,146],[60,146],[60,322],[12,322],
    [12,335],[-12,335],[-12,322],[-60,322]],5);
  foot.holes.push(outline([[-40,169],[40,169],[40,293],[-40,293]],7),new THREE.Path().absarc(0,328,3.2,0,2*Math.PI,true));
  const frame:Shape[]=[],pivot:Shape[]=[];
  for(const s of [-1,1]){
    const x=51*s;
    for(const z of [154,314])foot.holes.push(new THREE.Path().absarc(x,z,4.1,0,2*Math.PI,true));
    frame.push(side([[159,250],[308,250],[288,329],[177,329]],x,8,4),
      side([[159,251],[174,251],[184,327],[177,327]],x-5*s,4),
      side([[308,251],[290,251],[281,327],[288,327]],x-5*s,4),
      spun([x,334,233],[x+s,334,233],[[-8,7],[-8,11],[-5,13],[5,13],[6,11],[10,11],[11,10],[11,7]]));
    pivot.push(spun([0,334,233],[s,334,233],[[17,6],[17,14],[26,14],[27,11],[41,11],[43,9],[43,6]]));
  }
  frame.push(cast(foot,7,.5,8).rotateX(Math.PI/2).translate(0,247.5,0),
    side([[300,250],[308,250],[288,329],[280,329]],0,99),
    side([[171,299],[179,299],[185,329],[177,329]],0,99));
  const rim=outline([[-55,176],[55,176],[55,289],[-55,289]],4);
  rim.holes.push(outline([[-44,186],[44,186],[44,279],[-44,279]],4));
  frame.push(cast(rim,6,.6).rotateX(Math.PI/2).translate(0,328,0));
  const arch=(x:number,w:number,outer:number,inner:number)=>{
    const band=new THREE.Shape();
    band.absarc(233,333,outer,0,Math.PI,false);
    band.absarc(233,333,inner,Math.PI,0,true);band.closePath();
    return cast(band,w,.6,10).rotateY(-Math.PI/2).translate(x,0,0);
  };
  pivot.push(arch(4,37,36,31),arch(-13,4,39,34),arch(21,4,39,34),
    between([-60,334,233],[60,334,233],6.9),
    spun([4,334,233],[4,501.6,223.6],[[0,0],[0,14],[29,14],[35,16],[37,14],[45,12],[46,9],[46,0]]));
  const lever=spun([4,378,230.5],[4,501.6,223.6],[[0,0],[0,8.7],[7,8.7],[9,7.1],[71,7.1],
    [73,6.6],[79,6.6],[80,5.1],[118,5.1],[119,4.5],[123.8,4.5],[123.8,0]]);
  const adjuster=(s:number):Finish[]=>{
    const x=18*s,z=s>0?203:233,axis=(d:number):XYZ=>[x,271,d];
    const arm=s>0?33:0;
    pivot.push(side([[z-8,266],[z+6,262],[z+10,269],[242,328],[242,343],[224,343],[z-7,282]],arm,10),
      between([arm,271,z],[x+(arm-x)*.2,271,z],4.4),new THREE.SphereGeometry(5,16,10).translate(x,271,z));
    const collar=(path:Pair[])=>spun(axis(0),axis(1),path);
    const cuff=collar([[129,3.35],[129,8],[131,10],[136,10],[137,8],[137,3.35]]);
    const barrel=new THREE.LatheGeometry([[8,136],[9,138],[9,164],[10,165],[10,169],[3.35,169],[3.35,136],[8,136]]
      .map(([r,d])=>new THREE.Vector2(r,d)),18,.52,Math.PI*2-1.04).rotateX(Math.PI/2).rotateZ(Math.PI).translate(x,271,0);
    const end=collar([[168,3.35],[168,9.6],[170,10],[174,10],[176,8],[180,8],[182,6],[182,0],[174,0],[174,3.35]]);
    const ring=spun(axis(z),[x+s,271,z],[[-7,5.2],[0,5.2],[5,5.2],[6,4],[6,0],[8,0],[8,7],[6,9],[3,11],[-4,11],[-7,9]]);
    const neck=side([[178,265],[z-14,267],[z-7,263],[z-7,279],[z-14,275],[178,277]],x,8,2);
    const keys=[-1,1].map(t=>side([[130,269],[135,269],[139,271],[138,274],[130,274]],x+t*9.7,3.4,1));
    const ribs=[169,172,175].map(d=>collar([[d,9],[d,10.4],[d+1,10.4],[d+1,9]]));
    return [[[cuff,barrel,end,...keys],0x303339],[[neck,ring,...ribs],graphite]];
  };
  const Short=adjuster(1),Long=adjuster(-1);
  return {Housing:[[frame,rubber],[pivot,graphite],[[lever],iron]],Short,Long};
}

function externalShift():Chassis{
  const eye=(upper:boolean):XYZ=>{
    const [x,y,z]=cableSeat(upper);
    return [x,y,z-119];
  };
  const crossA:XYZ=[0,411,-1590],crossB:XYZ=[108,411,-1590];
  const rodA:XYZ=[134,305,-1566],rodB:XYZ=[134,305,-1680];
  const stem=(p:XYZ,dir:XYZ,length:number)=>{
    const axis=new THREE.Vector3(...dir);
    const start=new THREE.Vector3(...p).addScaledVector(axis,-length);
    return [spun(start.toArray(),p,[[0,0],[0,6.5],[2,6.5],[3,5.7],[4,4.1],
      [length-5,3.6],[length-3,4.1],[length-3,0]]),new THREE.SphereGeometry(5.9,16,10).translate(...p)];
  };
  const socket=(p:XYZ,axial=false)=>spun(p,[p[0]+(axial?1:0),p[1]+(axial?0:1),p[2]],
    [[-7,6.1],[-7,8],[-5,9.6],[4,9.6],[6,8.5],[7,6.3],[7,0],[5.9,0],[5.9,6.1]]);
  const side=(g:Shape,x:number,y:number,z:number)=>g.rotateY(-Math.PI/2).translate(x,y,z);
  const hub=(x:number,y:number,z:number,profile:Pair[])=>spun([x,y,z],[x+1,y,z],profile);
  const relay=deck([[-44,-6],[-39,-10],[-11,-9],[-5,-13],[6,-12],[12,-5],[9,32],
    [6,39],[-4,40],[-9,34],[-10,13],[-16,9],[-39,9],[-44,4]],395,6,[[0,0,4.3]],5,.7,6)
    .translate(0,0,-1621);
  const boss=spun([0,341,-1621],[0,395,-1621],[[0,4.3],[0,9],[1,10],[6,10],[8,8.4],
    [34,8.4],[37,10],[48,10],[51,12],[59,12],[60,11],[60,4.3]]);
  const bridge=outline([[0,-9],[108,-9],[115,-6],[117,0],[115,6],[108,9],[0,9],[-7,6],[-9,0],[-7,-6]],6);
  for(const u of [0,108])bridge.holes.push(new THREE.Path().absarc(u,0,8.55,0,2*Math.PI,true));
  const cross=[cast(bridge,6,.5).rotateX(Math.PI/2).translate(0,410,-1590),socket(crossA),socket(crossB)];
  for(const u of [20,40,68,88]){
    const w=10;
    for(const s of [-1,1])cross.push(deck([[u-w,-6*s-1.1],[u-w,-6*s+1.1],[u+w,6*s+1.1],
      [u+w,6*s-1.1]],414.5,3.5,[],.6,.28,2).translate(0,0,-1590));
  }
  for(const s of [-1,1])cross.push(deck([[5,-1],[103,-1],[103,1],[5,1]],414.5,3.6,[],1,.3,3)
    .translate(0,0,-1590+7.6*s));
  const rocker=outline([[-16,-8],[-16,15],[-4,41],[9,65],[24,69],[31,59],[23,29],
    [18,10],[23,-2],[49,-17],[53,-25],[46,-34],[36,-32],[7,-18],[-6,-16]],8);
  rocker.holes.push(new THREE.Path().absarc(0,0,8,0,2*Math.PI,true));
  const shoulder=hub(108,330,-1610,[[-20.4,7],[-20.4,14],[-18,16],[-10,16],[-6,19],
    [7,19],[10,16],[13,16],[14,14],[14,7]]);
  const offset=deck([[26,-1669],[31,-1676],[69,-1676],[81,-1672],[111,-1618],
    [112,-1594],[102,-1592],[98,-1614],[68,-1658],[31,-1658]],371,9,[],5,.8,5);
  const lever=[side(cast(rocker,13,1,6),108,330,-1610),shoulder,offset,
    side(cast(outline([[-3,15],[7,13],[24,57],[17,60]],3),4,.7),115,330,-1610),
    hub(108,305,-1566,[[-7,0],[-7,9],[-5,10],[9,10],[11,8],[11,0]])];
  const rod:Shape[]=[socket(rodA,true),socket(rodB,true)];
  for(const s of [-1,1])rod.push(deck([[130,-1573],[138,-1573],[138,-1673],[130,-1673]],
    305+s*4,2.4,[],1.2,.4,3));
  rod.push(deck([[132,-1572],[136,-1572],[136,-1674],[132,-1674]],305,7,[],1,.45,3));
  const mass=outline([[-46,-40],[-35,-52],[-17,-49],[-7,-29],[13,-13],[24,13],
    [50,30],[52,43],[39,54],[22,55],[5,29],[-16,18],[-23,-1]],10);
  mass.holes.push(new THREE.Path().absarc(0,0,10,0,2*Math.PI,true));
  const weight=[side(cast(mass,15,1.6,5),108,264,-1720)];
  for(const s of [-1,1]){
    const web=pierced([[-2,16],[10,13],[16,1],[30,17],[49,30],[50,43],[35,52],[22,52],[6,26]],
      [[[7,19],[17,13],[27,39],[21,35]],[[23,18],[44,34],[39,44],[32,41]]],6,2,.7);
    weight.push(side(web.rotateZ(s<0?Math.PI:0),116,264,-1720));
  }
  const wheelHub=hub(108,264,-1720,[[-31.9,6],[-31.9,10],[-26,11],[-16,11],[-14,16],
    [11,16],[13,14],[13,6]]);
  return {
    Relay:[[[relay,boss],iron],[[...stem(eye(false),[0,-1,0],15),...stem(crossA,[0,1,0],14)],steel]],
    Lever:[[lever,alloy],[[...stem(eye(true),[0,1,0],14),...stem(crossB,[0,1,0],15),...stem(rodA,[1,0,0],16)],steel]],
    Toggle:[[cross,graphite]],Rod:[[rod,0x303438]],
    Weight:[[weight,0x484b4e],[[wheelHub,...stem(rodB,[1,0,0],16)],steel]]
  };
}

function shiftCableCarrier(upper:boolean):Finish[]{
  const [x,y,z]=cableSeat(upper);
  const floor=upper?344.6:338.7,cx=upper?-11:22.5,side=upper?1:-1;
  const turn=upper?4.4:8.6,h=turn+1.6,base=floor+h-y,r=10.15;
  const face=new THREE.Shape();
  if(upper){
    face.moveTo(-r,0).absarc(0,0,r,Math.PI,Math.PI*2,false)
      .lineTo(r,10).quadraticCurveTo(11,15,15,14).quadraticCurveTo(18,13,18,9)
      .lineTo(18,-6).quadraticCurveTo(18,-10,12,-15)
      .lineTo(2,-24).quadraticCurveTo(-1,-27,-1,base+4);
  }else{
    face.moveTo(0,-r).absarc(0,0,r,-Math.PI/2,Math.PI/2,false)
      .lineTo(-11,r).quadraticCurveTo(-16,10.5,-16,14).quadraticCurveTo(-16,17,-12,17)
      .lineTo(13,17).quadraticCurveTo(19,17,19,10).lineTo(19,-9)
      .bezierCurveTo(19,-16,cx+10,-17,cx+10,base+4);
  }
  face.lineTo(cx+10,base).lineTo(cx-10,base);
  if(upper){
    face.lineTo(-21,-28).quadraticCurveTo(-21,-23,-18,-18).lineTo(-18,9)
      .quadraticCurveTo(-18,14,-14,14).quadraticCurveTo(-r,14,-r,10);
  }else{
    face.lineTo(cx-10,-26).quadraticCurveTo(cx-10,-21,1,-19).lineTo(-12,-17)
      .quadraticCurveTo(-16,-16,-16,-13).quadraticCurveTo(-16,-r,-12,-r);
  }
  const web=cast(face.closePath(),3.2,.42,7).translate(x,y,z);
  const arc=new THREE.Shape().absarc(turn,h,h,Math.PI,Math.PI*1.5,false);
  arc.absarc(turn,h,turn-1.6,Math.PI*1.5,Math.PI,true).closePath();
  const bend=new THREE.ExtrudeGeometry(arc,{depth:20,bevelEnabled:false,curveSegments:8})
    .translate(0,0,-10).rotateY(-side*Math.PI/2).translate(x+cx,floor,z);
  const rim:Pair[]=[[-10,turn],[10,turn],[10,14],[6,19],[3,20],[-5,20],[-10,16]];
  const foot=deck(rim.map(([u,v])=>[cx+u,side*v]),floor+1.6,3.2,[[cx,side*(upper?12:14.3),4.4]],1.8,.42,6)
    .translate(x,0,z);
  return [[[web,bend,foot],steel]];
}

function manualCables():Finish[]{
  const jackets:Shape[]=[],ferrules:Shape[]=[],pins:Shape[]=[],ends:Shape[]=[],seals:Shape[]=[];
  const gland=(w:number,h:number,z:number,depth:number)=>{
    const section=outline([[-w+7,-h],[w-7,-h],[w,-7],[w,6],[w-9,h],[-w+9,h],[-w,6],[-w,-7]],7);
    for(const x of [-13,13])section.holes.push(new THREE.Path().absarc(x,0,7.6,0,2*Math.PI,true));
    return cast(section,depth,.7,6).translate(0,0,z).rotateX(Math.PI/4).translate(0,266,-532);
  };
  seals.push(gland(36,19,0,8),gland(32,16,5,3),gland(30,14,-6,5));
  const path=(points:XYZ[],n:number,r:number)=>new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),n,r,12);
  for(const s of [-1,1]){
    const x=18*s,[rx,ry,rz]=cableSeat(s>0);
    const front=(d:number):XYZ=>[x,271,68-d];
    const rear=(d:number):XYZ=>[rx,ry,rz-d];
    jackets.push(path([front(0),front(46),front(160),[s*16,218,-320],[13*s,225,-484],
      [13*s,266,-532]],32,5.6));
    seals.push(spun(front(61),front(62),[[0,5.5],[0,8],[3,9],[96,9],[99,8],[99,5.5]]));
    jackets.push(path([[13*s,266,-532],[13*s,321,-568],[16*s,528,-638],[21*s,649,-752],
      [23*s,682,-910],[24*s-43,679,-1093],[24*s-133,651,-1220],
      [22*s-166,541,-1322],[26*s-127,ry+64,rz+136],[rx-29,ry+15,rz+83],
      [rx-3,ry+1,rz+46],rear(-26),rear(-8)],101,9.4));
    const lock=(axis:(d:number)=>XYZ,r:number)=>spun(axis(0),axis(1),[
      [-14,4],[-14,9.6],[-12,10],[-6,10],[-5,12],[-2,12],[-2,9.6],[2,9.6],[2,12],
      [6,12],[7,10],[11,10],[12,11],[15,11],[18,r],[18,4]]);
    ferrules.push(lock(front,5.6),lock(rear,7.5));
    pins.push(between(front(-102),front(-14),3.2),between(rear(18),rear(105),3.8));
    ends.push(spun(front(-57),front(0),[[0,3.1],[0,4.8],[2,5.3],[41,5.3],[44,6],[44,3.1]]),
      spun(rear(18),rear(30),[[0,3.7],[0,7.4],[4,7.4],[7,6],[45,6],[47,7],[52,7],[54,5],[54,3.7]]));
    const [a,b,c]=rear(119);
    const eye=deck([[-5,27],[-8,13],[-15,6],[-15,-7],[-7,-15],[7,-15],[15,-7],[15,6],[8,13],[5,27]],
      0,11,[[0,0,8]],7,.8,6).translate(a,b,c);
    ends.push(eye,spun([a,b,c],[a,b+1,c],[[-8,7.9],[-8,11],[-6,13],[6,13],[8,11],[8,7.9]]));
    seals.push(spun([a,b,c],[a,b+1,c],[[-8,6],[-8,8],[8,8],[8,6]]));
  }
  return [[jackets,rubber],[seals,0x32363a],[ferrules,iron],[ends,graphite],[pins,steel]];
}

function clutchLines():Chassis{
  const outlet=(d:number):XYZ=>[382,488-d*Math.sin(.58),857+d*Math.cos(.58)];
  const inlet:XYZ=[97,340,-1344];
  const jointA:XYZ=[-80,74,112],jointB:XYZ=[329,347,-1107];
  const after=([x,y,z]:XYZ):XYZ=>[x,y,z-38];
  const sleeve=(at:XYZ):Finish[]=>{
    const turn=(path:Pair[])=>spun(at,after(at),path);
    const body=turn([[0,3.4],[0,6.1],[1,7],[6,7],[7,6],[14,6],[15,7],[23,7],[24,6],
      [31,6],[32,7],[37,7],[38,6.1],[38,3.4]]);
    const lips=[7,29].map(d=>turn([[d,6],[d,7.2],[d+2,7.2],[d+2,6]]));
    return [[[body],graphite],[lips,steel]];
  };
  const collar=(at:XYZ,to:XYZ,r=3)=>spun(at,to,[[0,r],[0,5.5],[1,6.2],[4,6.2],[5,5.4],
    [10,5.4],[11,5.7],[14,5.7],[15,r+1],[15,r]]);
  const hard=(path:XYZ[]):Finish[]=>{
    const k=path.length-1;
    return [[[formedLine(path.map(p=>new THREE.Vector3(...p)),3)],iron],
      [[collar(path[0],path[1]),collar(path[k],path[k-1])],steel]];
  };
  const front=hard([outlet(189),outlet(222),[382,332,1049],[403,307,1049],[403,272,1021],
    [388,174,911],[388,123,790],[388,91,703],[348,91,670],[289,91,670],
    [242,74,588],[186,74,588],[151,74,557],[19,74,557],[-24,74,589],[-80,74,551],jointA]);
  const rear=hard([after(jointA),[-80,74,-352],[-71,74,-393],[-21,82,-432],[42,89,-432],
    [77,89,-467],[123,89,-467],[146,90,-437],[202,90,-437],[221,93,-462],
    [254,93,-462],[298,96,-499],[298,122,-570],[328,156,-640],[328,177,-707],
    [350,198,-750],[350,282,-897],[329,334,-991],[329,347,-1024],
    [314,347,-1044],[329,347,-1060],jointB]);
  const start=after(jointB),crimp:XYZ=[249,302,-1237];
  const flexible=brakeTube([start,[329,347,-1170],[320,342,-1200],[295,316,-1229],
    [274,302,-1237],crimp],5.1);
  const coil:XYZ[]=[crimp,[224,302,-1237]];
  for(let i=0;i<=72;i++){
    const t=i*Math.PI/16;
    coil.push([198-31*Math.sin(t),302+i/3,-1268+31*Math.cos(t)]);
  }
  coil.push([167,328,-1297],[167,337,-1330],[155,340,-1344],[127,340,-1344],inlet);
  const ferrule=spun(crimp,coil[1],[[-12,5.1],[-12,7],[-10,7.5],[-7,7.5],[-6,6.8],
    [2,6.8],[3,7.5],[5,7.5],[6,5],[9,5],[9,3],[-1,3],[-1,5.1]]);
  const spiral=new THREE.TubeGeometry(new BendStations(coil.map(p=>new THREE.Vector3(...p))),
    2*(coil.length-1),3,10);
  const hose:Finish[]=[[[flexible],rubber],[[spiral],iron],
    [[ferrule,collar(start,[329,347,-1170],5.1),collar(inlet,[127,340,-1344])],steel]];
  const tank=new THREE.Vector3(316,575,1265),tankAxis=new THREE.Vector3(19,-4,0).normalize();
  const intake=new THREE.Vector3(0,36,161).applyAxisAngle(new THREE.Vector3(1,0,0),.58)
    .add(new THREE.Vector3(382,488,857));
  const intakeAxis=new THREE.Vector3(0,Math.cos(.58),Math.sin(.58));
  const fromTank=(d:number)=>tank.clone().addScaledVector(tankAxis,d);
  const fromIntake=(d:number)=>intake.clone().addScaledVector(intakeAxis,d);
  const bend=new THREE.Vector3(431,538,1142);
  const path=new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.CubicBezierCurve3(fromTank(16),fromTank(111),new THREE.Vector3(431,552,1217),bend));
  path.add(new THREE.CubicBezierCurve3(bend,new THREE.Vector3(431,524,1067),fromIntake(68),fromIntake(17)));
  const supply:Finish[]=[[[new THREE.TubeGeometry(path,46,7,16)],rubber],[
    [spun(tank.toArray(),fromTank(16).toArray(),[[-10,5],[-10,8],[-9,8.7],[-6,8.7],[-5,8],
      [4,8],[5,8.6],[8,8.6],[10,7.6],[16,7],[16,5],[0,5]]),
    spun(intake.toArray(),fromIntake(17).toArray(),[[-10,6],[-10,8.8],[-9,9.4],[-6,9.4],
      [-5,8.9],[4,8.9],[6,9.5],[8,9.5],[11,8],[17,7],[17,5],[0,6]])],0x373b3d]];
  return {Front:front,FrontJoint:sleeve(jointA),Rear:rear,RearJoint:sleeve(jointB),Hose:hose,Supply:supply};
}

const clutchSlave="RearSusp981__clutchSlave";

function slaveCylinder():Finish[]{
  const turn=(profile:Pair[])=>new THREE.LatheGeometry(
    [...profile,profile[0]].map(([d,r])=>new THREE.Vector2(r,d)),24);
  const barrel=(profile:Pair[])=>turn(profile).rotateX(Math.PI/2);
  const port=(z:number,y:number,profile:Pair[])=>turn(profile).rotateZ(-Math.PI/2).translate(0,y,z);
  const shell:Shape[]=[
    barrel([[-65,0],[-65,7],[-63,11],[-59,14],[-53,15],[-49,15],[-48,15.8],
      [-45,15.8],[-45,15],[-39,15],[-38,16],[-36,16],[-35,15.5],[-8,15.5],
      [-7,16.5],[-5,16.5],[-5,15.4],[0,15.4],[1,16.6],[4,16.6],[5,14],[19,14],[19,0]]),
    port(-28,5,[[9,8.3],[13,9.7],[24,9.1],[25,8.5],[25,6.2],[24,5.5],[9,5.5]]),
    port(-55,5,[[0,10],[4,11],[20,11],[21,10],[21,5.5],[0,5.5]]),
    mountFace([[-64,6],[-62,-25],[-58,-33],[-49,-34],[-18,-10],[-18,2],[-35,5]],
      14,10,[[-54,-26,4.3]],6,.6),
    port(-54,-26,[[7.5,4.3],[7.5,7.6],[8.5,8.6],[21.5,8.6],[22.5,7.6],[22.5,4.3]]),
    mountFace([[-60,-5],[-59,-18],[-56,-20],[-53,-14],[-36,-9]],8,5,[],2,.4),
    mountFace([[-47,-21],[-26,-8],[-29,-5],[-49,-16]],19,2,[],2,.3)
  ];
  const socket=port(-55,5,[[20,8.5],[22,9],[23,8],[25,8],[26,9.5],[28,9.5],[29,8.5],[29,5.5],[20,5.5]]);
  for(let i=0;i<8;i++)shell.push(new RoundedBoxGeometry(5.2,1.8,2.25,1,.45)
    .translate(24,8.9,0).rotateX(i*Math.PI/4).translate(0,5,-55));
  const groups:Finish[]=[[shell,0x33373b],[[socket],graphite],
    [[-28,-55].map(z=>port(z,5,[[17,0],[17,5.6],[18,5.6],[18,0]])),rubber],
    [[barrel([[-5,15.4],[-5,15.9],[-3,15.9],[-3,15.4]])],iron]];
  // G8120: estimated from PET 301-005 and WM 303019, not a bore on the shared case.
  for(const [parts] of groups)for(const g of parts)g.translate(68,335,-1289);
  return groups;
}

const transPrefix="RearSusp981__trans";
const mountDatum:XYZ=[252,231,-1490];
const lugPitch=68;

function gearboxSeats(){
  const [x,y,z]=mountDatum;
  const arms:Shape[]=[];
  for(const sign of [-1,1]){
    const zz=z+sign*lugPitch;
    const root=sign<0?-1492:-1425;
    const ramp=deck([[x-11,zz-10],[x+8,zz-14],[x+36,zz-14],[326,root-14],
      [333,root+10],[311,root+17],[x+33,zz+11],[x+3,zz+14],[x-12,zz+9]],
      y-6,12,[[x,zz,4.3]],7,1,12);
    const cheek=cast(outline([[x+10,y-8],[315,y-8],[328,166],[309,170],
      [294,193],[271,211],[x+10,y-13]],6),7,1);
    const angle=Math.atan2(root-zz,316-x-10);
    cheek.translate(-x-10,0,0).scale(1/Math.cos(angle),1,1).rotateY(-angle).translate(x+10,0,zz);
    arms.push(ramp,cheek,bush(x,y-12,zz,11,4.3,12));
  }
  return arms;
}

function mountStyle(fit:FrontFit){
  const manual=fit.version==="spyder";
  return {manual,active:manual||fit.padm};
}

function gearboxPart(key:string,fit:FrontFit){
  const {manual,active}=mountStyle(fit);
  const right=key.endsWith("R"),side=right?"右":"左";
  const row=(pos:number,name:string,oem:string,alternate:string)=>({
    target:transPrefix+key,pos:"306-000 · "+pos,name:side+name,oem,alternate,successor:null,eur:undefined
  });
  switch(key.slice(0,-1)){
    case "Bracket":return manual
      ?row(1,"手动变速箱支架",right?"981.375.182.00":"981.375.181.00","PR 480")
      :row(1,"PDK 变速箱支架",right?"981.375.196.01":"981.375.195.00","PR 250");
    case "Mount":return active
      ?row(3,"动态液压支座（PADM）",manual?"981.375.059.09":"981.375.059.07","PR 140")
      :row(3,"变速箱液压支座","981.375.049.02","PR -140");
    case "SpacerTop":case "SpacerBottom":return manual
      ?row(5,"变速箱支架"+(key.startsWith("SpacerTop")?"上":"下")+"隔套","999.209.118.30","PR 480"):undefined;
  }
}

// Installed vehicle coordinates (mm). Both hydraulic units share the same
// shoulder and vertical axis; only the cap and shell change with Sport Chrono.
const pdkSeat:XYZ=[320,341.55,-1462];

function hydraulicMount(active:boolean,seat:XYZ,cradle=false):Finish[]{
  const [x,y,z]=seat;
  const lathe=(profile:Pair[])=>axisTube(seat,[x,y+1,z],profile);
  const fitted=!active&&cradle;
  const shell:Shape[]=[lathe(fitted?
    [[-25,0],[-25,27],[-24,40],[-21,47],[-19,50],[-17,51],[9,51],[12,52],[37,52],[39,51],[39,0]]:active?
    [[-24,0],[-24,26],[-22,38],[-20,44],[-17,46],[18,46],[19,48],[31,48],[31,0]]:
    [[-24,0],[-24,22],[-23,35],[-20,45],[-17,48],[8,48],[10,51],[21,51],[21,0]])];
  const cap=lathe(fitted?
    [[38,0],[38,51],[40,51],[43,48],[44,45],[44,42],[41,41],[41,0]]:active?
    [[29,0],[29,52],[31,55],[41,55],[44,53],[46,46],[48,45],[59,45],
      [62,42],[63,37],[75,36],[80,34],[83,29],[84,0]]:
    [[19,0],[19,52],[34,52],[40,50],[43,45],[43,42],[41,41],[41,0]]);
  const seal=lathe([[-28,8],[-28,17],[-27,18],[-23,18],[-23,8]]);
  const core=lathe([[-64,0],[-64,5],[-63,6],[-32,6],[-32,11],[-28,11],[-27,9],[-27,0]]);
  const trim:Shape[]=[cap,core];
  const dark:Shape[]=[seal];
  for(const s of [-1,1]){
    const lug=z+s*lugPitch;
    const h=active?42:7;
    shell.push(bush(x,y+h/2,lug,11.5,4.4,h),
      deck([[-30,39],[-25,51],[-9,75],[9,75],[25,51],[30,39]].map(([u,v])=>[x+u,z+s*v]),
        y+3.5,7,[[x,lug,4.4]],6,.7,12));
    for(const d of [-1,1]){
      const gusset=mountFace([[s*41,4],[s*41,active?33:21],[s*52,active?28:16],
        [s*65,6],[s*65,4]],d*10,4,[],2,.6);
      shell.push(gusset.translate(x,y,z));
    }
  }
  if(active){
    for(let i=0;i<20;i++)
      shell.push(deck([[27,-2],[44,-2],[44,2],[27,2]],-23,5,[],1,.4,2)
        .rotateY(i*Math.PI/10).translate(x,y,z));
    const socket=pierced([[-12,-11],[12,-11],[12,11],[-12,11]],
      [[[-9,-8],[9,-8],[9,8],[-9,8]]],22,6,.6).translate(x-64,y+29,z+8);
    dark.push(socket,deck([[-75,-9],[-45,-9],[-42,9],[-53,12],[-61,-3],[-75,-3]],30,23,[],3,.8)
      .translate(x,y,z),boxAt(x-64,y+41,z+9,11,2,13));
    for(const u of [-4,4])trim.push(between([x-64+u,y+29,z-3],[x-64+u,y+29,z+14],1));
  }else{
    const crown=lathe(fitted?[[40,0],[40,42],[48,42],[51,39],[51,37],[51,0]]:
      [[40,0],[40,42],[44,42],[48,37],[51,31],[51,0]]);
    if(!cradle)trim.push(crown);
    else dark.push(crown);
    dark.push(lathe([[41,41],[41,43],[44,43],[44,41]]));
  }
  return [[shell,alloy],[trim,steel],[dark,rubber]];
}

function bracketDatum(right:boolean){
  const [x,y,z]=mountDatum;
  return {inner:127,top:y-(right?4:1),bottom:y-(right?134:116),x,y:y-46,z};
}

// PET 306-000 #1 (PR 250). Each mounting face uses its lower bore as the
// fore/aft datum. Keep the vertical pattern independent of the outer seat.
function pdkBracket(right:boolean):Finish[]{
  const [x,cy,z]=pdkSeat;
  const top=cy-32.05,inner=right?204:185;
  const [bore,lower,upper]=right?[-1484.1,151.55,292.58]:[-1475.97,150.75,283.62];
  const edge=.65,radius=5.35,root=inner+5;
  // Fold the outside flange back at the waist, leaving both bolt seats open.
  const plane=z;
  const rim=bore-12;
  const seat:Pair[]=[[plane+3,top-edge],[rim,top-edge],[rim,upper-12],
    [bore+5,upper-30],[bore+8,lower+34],[rim,lower+13],
    [rim,lower-12],[plane+3,lower-12]];
  const face=mountFace(seat,inner+3,6,[[bore,upper,radius],[bore,lower,radius]],5,edge,16);
  const pad=(h:number,start:number)=>eyeX((start+inner)/2,h,bore,10,radius,inner-start);
  const parts:Shape[]=[face,pad(upper,right?188:153),pad(lower,right?185:180.5)];

  // The pressed web opens into a round window and sweeps into the vertical
  // mounting sleeve. Press the rib into the plane of the outer eye.
  const sweep=(g:Shape)=>g.translate(0,0,plane);
  const web=outline([[root-2,top-2],[x-8,top-2],[x-8,top-30],
    [x-24,top-30],[x-40,top-36],[x-58,top-54],
    [root+18,lower+22],[root+4,lower-9],[root-2,lower-9]],11);
  const windowX=root+.34*(x-root),windowY=top-37;
  web.holes.push(new THREE.Path().absarc(windowX,windowY,12+edge,0,2*Math.PI,true));
  parts.push(sweep(cast(web,6,edge,16)));
  const start=windowX+17,end=x-19;
  parts.push(sweep(new RoundedBoxGeometry(end-start,11,11,3,5)
    .translate((start+end)/2,top-17,0)));
  // Returned top lip, lower stiffening rib and integral outer eye.
  parts.push(sweep(cast(outline([[root-1,top-edge],[x-11,top-edge],[x-11,top-4],
    [root-1,top-4]],1),16,edge)));
  parts.push(sweep(cast(outline([[root,lower+1],[root+16,lower+29],
    [x-55,top-53],[x-38,top-36],[x-22,top-30],[x-11,top-30],
    [x-11,top-26],[x-24,top-26],[x-42,top-33],[x-60,top-50],
    [root+11,lower+31],[root,lower+12]],5),12,.6)));
  const underside=cy-64;
  parts.push(bush(x,(underside+top)/2,z,13.5,6.35,top-underside));
  return [[parts,blackSteel]];
}

function transmissionBracket(right:boolean,manual:boolean):Finish[]{
  if(!manual)return pdkBracket(right);
  const {x,y,z,inner,top,bottom}=bracketDatum(right);
  const web=outline([[inner+1,top+13],[inner+38,top+10],[x-35,y+19],[x-10,y+16],
    [x-9,y-13],[x-31,y-14],[x-54,y-19],[inner+42,bottom+19],[inner+34,bottom-12],
    [inner,bottom-12]],9);
  if(right){
    web.holes.push(outline([[inner+23,y+7],[inner+43,y+3],[x-39,y-4],[inner+42,y-24],
      [inner+24,y-31],[inner+19,y-14]],9));
    for(const [dx,h,r] of [[17,26,4.5],[19,-48,6.5]])web.holes.push(new THREE.Path().absarc(inner+dx,y+h,r,0,2*Math.PI,true));
  }else web.holes.push(new THREE.Path().absarc(inner+39,y,10.8,0,2*Math.PI,true));
  const direction=right?-1:1;
  const face=z+direction*13;
  const parts:Shape[]=[cast(web,4,.65,6).translate(0,0,face),
    bush(x,y,z,14,6.35,28),
    deck([[x-20,z-13],[x+7,z-13],[x+12,z-8],[x+12,z+8],[x+7,z+13],[x-20,z+13]],y,18,[[x,z,6.35]],3,.7,12)];
  const edge=(pts:Pair[],depth=18)=>cast(outline(pts,3),depth,.7).translate(0,0,face-direction*(depth/2-1));
  parts.push(edge([[inner,top+14],[inner+39,top+12],[x-34,y+20],[x-9,y+16],[x-10,y+12],
    [x-34,y+16],[inner+39,top+8],[inner,top+10]]),
    edge([[inner,bottom-12],[inner+35,bottom-12],[inner+43,bottom+17],[x-53,y-21],
      [x-27,y-16],[x-10,y-15],[x-10,y-11],[x-33,y-12],[x-55,y-17],
      [inner+39,bottom+20],[inner+31,bottom-8],[inner,bottom-8]],8));
  if(!right)parts.push(edge([[inner+55,y+6],[x-26,y+6],[x-23,y+1],[x-27,y-4],[inner+55,y-4],[inner+52,y+1]],7));
  const height=6;
  const plate=mountFace([[-19,bottom-13],[18,bottom-13],[18,top+14],[-19,top+14],
    [-19,top-12],[-8,top-26],[-6,bottom+24],[-19,bottom+11]],
    inner+height/2,height,[[0,top,5.35],[0,bottom,5.35]],5,.65,12);
  parts.push(plate.translate(0,0,z));
  return [[parts,graphite]];
}

function transmissionSpacer(right:boolean,upper:boolean):Finish[]{
  const {inner,top,bottom,z}=bracketDatum(right);
  return [[[eyeX(inner+16,upper?top:bottom,z,10.2,5.1,20)],steel]];
}

function rearSideMember(cradle:boolean,right:boolean,pdk:boolean){
  const wall=(profile:Pair[],x:number,depth:number,r=8,window?:Pair[])=>{
    const shape=outline(profile,r);
    if(window)shape.holes.push(outline(window,r));
    return cast(shape,depth,.9,3).rotateY(Math.PI/2).translate(x,0,0);
  };
  const bosses:Pair[]=[...railSeats,plateSeat];
  const foot:Pair[]=[[312,-1194],[303,-1214],[270,-1216],[208,-1145],[176,-1143],[159,-1160],
    [167,-1180],[263,-1260],[192,-1397],[197,-1423],[238,-1446],[288,-1500],[338,-1508],
    [368,-1484],[361,-1412],[344,-1370],[343,-1326],[359,-1263],[361,-1228],[347,-1148],
    [331,-1127],[307,-1135],[301,-1153],[317,-1186]];
  const sole=outline(foot,12);
  for(const [x,z] of bosses)sole.holes.push(new THREE.Path().absarc(x,z,6.85,0,Math.PI*2,true));
  sole.holes.push(outline([[247,-1388],[300,-1447],[311,-1398],[312,-1278]],13));
  const rib=(x:number,z:number,u:number,v:number,h:number)=>{
    const len=Math.hypot(u-x,v-z);
    return cast(outline([[0,76],[0,84],[len*.6,96],[len,h],[len,75]],7),7,.85)
      .rotateY(-Math.atan2(v-z,u-x)).translate(x,0,z);
  };
  const parts:Shape[]=[...rearClampSeat(),...(pdk?rearTower():gearboxSeats()),
    cast(sole,12,.85).rotateX(Math.PI/2).translate(0,72,0),
    rib(224,-1411,315,-1475,174),rib(238,-1373,316,-1416,132),
    rib(195,-1169,316,-1269,157),rib(292,-1236,316,-1257,135),rib(324,-1164,326,-1220,151),
    wall([[1207,76],[1208,122],[1225,167],[1264,173],[1280,140],[1308,106],[1360,101],
      [1392,106],[1418,107],[1480,108],[1503,109],[1501,76],[1418,70],[1383,81],
      [1320,81],[1282,69]],319,12,11,
      [[1221,94],[1226,138],[1258,145],[1262,105],[1255,91]]),
    wall([[1261,77],[1292,96],[1354,95],[1406,102],[1430,77],[1389,77],[1330,79],[1280,71]],343,6),
  ];
  // Blender control sections in (-Z,Y) from the installed inner joint envelopes.
  // Retain the mounting bosses and the side member's lower return.
  const relief=pdk&&!cradle;
  const front=[
    relief?wall([[1210,154],[1215,253],[1220,298],[1250,298],[1253,246],[1253,161],[1273,139],[1328,102],[1276,116],[1244,157]],316,10,8):
      wall([[1210,154],[1215,253],[1220,298],[1250,298],[1264,244],[1281,186],
        [1328,102],[1276,116],[1258,165]],316,10,13),
    wall([[1213,138],[1211,252],[1219,299],[1227,299],[1224,240],[1236,184],[1225,139]],327,28,7),
    relief?wall([[1247,300],[1256,300],[1263,248],[1263,176],[1272,153],[1333,101],[1322,99],[1259,145],[1249,170],[1249,244]],330,28):
      wall([[1247,300],[1256,300],[1270,242],[1289,180],[1333,101],[1322,99],[1274,174],[1257,237]],329,32),
  ];
  const ribCap=wall([[1222,166],[1231,171],[1236,227],[1235,276],[1226,258]],329,23,5);
  const baseRib=wall([[1287,100],[1314,102],[1323,98],[1298,79],[1284,77]],331,21,5);
  if(cradle)parts.push(...rearBridgeShape([...front,ribCap],true),baseRib);
  else parts.push(...front,
    wall([[1361,101],[1397,132],[1415,202],[1424,255],[1424,303],[1502,304],
      [1504,112],[1484,77],[1471,84],[1473,198],[1418,195],[1412,101],[1390,94]],315,12,10),
    wall([[1407,194],[1417,247],[1423,293],[1451,295],[1503,296],[1500,192]],322,10,9),
    wall([[1400,90],[1409,148],[1414,226],[1419,299],[1431,308],[1429,247],
      [1423,187],[1416,121],[1418,83]],336,42,8),
    wall([[1476,80],[1484,152],[1491,215],[1492,296],[1503,305],[1506,192],[1501,94]],337,52),
    deck([[313,-1421],[356,-1412],[367,-1426],[367,-1488],[350,-1501],[309,-1498]],196,10,[],9,1),
    deck([[301,-1424],[342,-1412],[366,-1425],[366,-1494],[335,-1506],
      [288,-1506],[274,-1487],[285,-1457]],303,12,[[335,-1466,6.3]],13,1),
    wall([[1427,293],[1465,250],[1497,233],[1496,300],[1433,306]],296,7),
    wall([[1423,201],[1428,196],[1461,231],[1497,284],[1497,296],[1458,241]],333,16,5),
    ribCap,baseRib,
    wall([[1460,239],[1499,192],[1497,298],[1479,301]],360,8));
  for(const [x,z] of bosses){
    const base=z===plateSeat[1]?50:46;
    parts.push(bush(x,(base+68)/2,z,15,5.8,68-base));
  }
  const [ex,ey,ez]=beamEar;
  parts.push(bush(ex,ey,ez-29,15,5.6,20,true),
    cast(outline([[ex+9,ey-11],[317,ey-31],[319,ey+9],[ex+9,ey+11]],4),12,.7)
      .translate(0,0,ez-31));
  if(cradle){
    const [u,v,w]:XYZ=right?[420.6,315.7,-1135.5]:[420.6,318.5,-1134.1];
    const flange=outline([[ex-8,ey+8],[u-17,v-16],[u-8,v-35],[ex+42,ey-33],[ex-6,ey-11]],8);
    for(const cx of [ex+34,ex+61])flange.holes.push(new THREE.Path().absarc(cx,ey-5,4,0,2*Math.PI,true));
    const slope=(w-ez+29)/(u-ex);
    parts.push(bush(u,v-13.5,w,16,6.2,27),cast(flange,9,.8)
      .applyMatrix4(new THREE.Matrix4().makeShear(0,slope,0,0,0,0).setPosition(0,0,ez-29-ex*slope)));
  }else for(const z of [-1236,-1466])parts.push(bush(335,304,z,z===-1236?21:23,6.2,27));
  return parts;
}

function pivotEar(x:number,y:number,z:number,rise:number){
  const body=outline([[307,76],[331,76],[347,y-31],[x+15,y-21],[x+23,y-10],
    [x+22,y+19],[x+3,y+27],[354,y+30],[337,y+rise],[309,y+37]],10);
  body.holes.push(outline([[x-12,y-7],[x+12,y-7],[x+12,y+7],[x-12,y+7]],7));
  return cast(body,9,1.1,3).translate(0,0,z);
}

function sportPivotEar(z:number){
  const [x,y]=sportLowerSeat;
  const plate=outline([[309,71],[328,68],[x-31,y-19],[x+4,y-24],[x+20,y-14],[x+22,y+10],
    [x+7,y+23],[x-16,y+27],[343,136],[319,144],[314,109]],9);
  plate.holes.push(outline([[x-11,y-7],[x+11,y-7],[x+11,y+7],[x-11,y+7]],7));
  plate.holes.push(outline([[333,87],[368,82],[357,103],[335,116]],5));
  return cast(plate,9,1,6).translate(0,0,z);
}

// 981.331.651.00, PET 501-001 #26 (#19 on Spyder). The nut is separate:
// a hexagonal opening in the sheet and two rolled stops, not a round bushing.
// Dimensions are a photo fit in mm, not OE tolerances.
function radiusNutLock(){
  const flat=17,halfDepth=16.65,t=1.3,top=8.5,lip=2.4;
  const inner=1.05,outer=inner+t,first=flat+outer+inner,last=26.6;
  const web=new THREE.Shape().setFromPoints([
    new THREE.Vector2(-flat,-halfDepth),new THREE.Vector2(flat,-halfDepth),
    new THREE.Vector2(flat,halfDepth),new THREE.Vector2(-flat,halfDepth),
  ]);
  const radius=18.3/Math.sqrt(3);
  const hex=new THREE.Path().setFromPoints(Array.from({length:6},(_,i)=>{
    const a=i*Math.PI/3;
    return new THREE.Vector2(radius*Math.cos(a),radius*Math.sin(a));
  }));
  hex.closePath();
  web.holes.push(hex);
  const bend=new THREE.Shape();
  const q=Math.PI/2;
  bend.moveTo(flat,0);
  bend.absarc(flat,outer,outer,-q,0,false);
  bend.lineTo(first-inner,top-outer);
  bend.absarc(first,top-outer,inner,Math.PI,q,true);
  bend.lineTo(last,top-t);
  bend.absarc(last,top-outer,inner,q,0,true);
  bend.lineTo(last+inner,lip);
  bend.lineTo(last+outer,lip);
  bend.lineTo(last+outer,top-outer);
  bend.absarc(last,top-outer,outer,0,q,false);
  bend.lineTo(first,top);
  bend.absarc(first,top-outer,outer,q,Math.PI,false);
  bend.lineTo(flat+inner,outer);
  bend.absarc(flat,outer,inner,0,-q,true);
  bend.closePath();
  const extrude=(shape:THREE.Shape,depth:number)=>
    new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:12});
  const end=extrude(bend,2*halfDepth).translate(0,0,-halfDepth);
  const opposite=end.clone().rotateY(Math.PI);
  const shell=mergeGeometries([extrude(web,t).rotateX(-q),end,opposite]);
  // Remove both internal caps at each web/bend join. The seams share edges.
  const p=shell.attributes.position,faces:number[]=[];
  for(let i=0;i<p.count;i+=3){
    const x=p.getX(i);
    if(Math.abs(Math.abs(x)-flat)<1e-5&&p.getX(i+1)===x&&p.getX(i+2)===x)continue;
    faces.push(i,i+1,i+2);
  }
  return toCreasedNormals(shell.setIndex(faces),Math.PI/5);
}

function placedNutLock(scanned:boolean,cradle:boolean,fit?:WishboneFit){
  const plate=radiusNutLock();
  if(!scanned){
    const [x,y,z]=forkEye;
    plate.rotateY(Math.PI/2).translate(x,y+20.55,z);
    if(cradle)sportArmTip(plate);
    return plate;
  }
  const {axis,eye,scale}=radiusPose();
  const along=new THREE.Vector3(...forkSeat).sub(eye).projectOnPlane(axis).normalize();
  const seat=eye.clone().addScaledVector(axis,.01013*scale);
  if(fit){
    // Follow the fitted sleeve, not the uniform scale of the control arm.
    seat.applyMatrix4(fit.guide);
    along.transformDirection(fit.guide);
    axis.transformDirection(fit.guide);
  }
  const pose=new THREE.Matrix4().makeBasis(along,axis,along.clone().cross(axis));
  return plate.applyMatrix4(pose.setPosition(seat.addScaledVector(axis,.05)));
}

function rearLinks(x:number,cradle:boolean,right:boolean,pdk:boolean,aligned:boolean,radius?:THREE.Object3D,toe?:Shape[][],hasLower=false,hasSideMember=false,fit?:WishboneFit):Chassis {
  const side=hasSideMember?[]:rearSideMember(cradle,right,pdk);
  const pins:Shape[]=[],elastomer:Shape[]=[];
  const pivot=(cx:number,y:number,z:number,r:number,rise:number)=>{
    const shell=cradle?axisTube([cx,y,z],[cx,y,z+1],[
      [-20.5,r-4],[-21.5,r-3],[-21.5,r-1],[-20.5,r],
      [20.5,r],[21.5,r-1],[21.5,r-3],[20.5,r-4]
    ]):bush(cx,y,z,r,r-4,43,true);
    if(cradle){
      const p=shell.attributes.position;
      for(let i=0;i<p.count;i++){
        const dx=p.getX(i)-cx,dy=p.getY(i)-y,radius=Math.hypot(dx,dy);
        const relief=1.55*THREE.MathUtils.smoothstep(dx-dy,15,31)*Math.max(0,radius-r+3)/3;
        p.setXY(i,cx+dx*(1-relief/radius),y+dy*(1-relief/radius));
      }
      shell.computeVertexNormals();
    }
    if(!hasSideMember)for(const s of [-1,1])side.push(cradle?sportPivotEar(z+s*26):pivotEar(cx,y,z+s*26,rise));
    elastomer.push(bush(cx,y,z,r-4,10,42,true));
    pins.push(bush(cx,y,z,10,6,51,true),between([cx,y,z-34],[cx,y,z+34],5.9));
    return [shell];
  };
  const lower=cradle?pivot(...sportLowerSeat,25,52):pivot(378,129,-1242,25,52);
  const lowerParts=cradle&&hasLower?[]:lowerCasting(x-89,lower,pins.splice(0),elastomer.splice(0),cradle,aligned&&!cradle);
  const lock=placedNutLock(cradle&&!!radius?.getObjectByName("PART_007_1"),cradle,fit);
  if(cradle){
    return {"5_5011":[[side,alloy]],"6_5011":fittedRadiusArm(radius,hasLower,fit),"7_5011":toe?fittedToeArm(toe,right):sportToeArm(),
      "8_5011":[[[lock],iron]],"9_5011":lowerParts};
  }
  const tx=x-63,ty=rearY-66,tz=rearZ-178;
  const inner=tx-41-Math.hypot(tx-41-377,tz+1445);
  const track=[...pivot(inner,161,tz,21,38),...toeLinkWeb(inner,[tx-41,ty,tz]),
    eyeX(tx-41,ty,tz,17,6,25),
    between([tx-43,ty,tz],[tx+27,ty,tz],7.8),eyeX(tx+24,ty,tz,12,7,9)];
  elastomer.push(eyeX(tx-24,ty,tz,14,8,10));
  return {"5_5011":[[side,alloy]],
    "6_5011":radiusArm(false,aligned),
    "7_5011":[[track,alloy],[pins,steel],[elastomer,rubber]],
    "8_5011":[[[lock],iron]],
    "9_5011":lowerParts};
}

const enginePrefix="RearSusp981__engine";
const engineSeat:XYZ=[-3,96,-628];

function mountFace(points:Pair[],x:number,width:number,bores:XYZ[]=[],radius=4,edge=.8,segments=4){
  const shape=outline(points,radius);
  for(const [z,y,r] of bores)shape.holes.push(new THREE.Path().absarc(z,y,r+edge,0,Math.PI*2,true));
  return cast(shape,width,edge,segments).rotateY(-Math.PI/2).translate(x,0,0);
}

function engineFoot():Finish[]{
  const pieces:Shape[]=[axisTube([0,0,0],[1,0,0],[
    [-32,31],[-32,38],[-31,39],[-29,39],[-28,35.5],[-3,35.5],[-1.8,39],[1.8,39],
    [3,35.5],[28,35.5],[29,39],[31,39],[32,38],[32,31],[31,30],[-31,30]]),
    mountFace([[-25,-28],[-14,-33],[0,-34],[15,-33],[28,-27],[18,-47],[16,-68],[-19,-68]],0,62),
    deck([[-103,-7],[-80,-19],[-40,-21],[40,-21],[81,-19],[103,-7],
      [103,7],[78,18],[41,18],[-41,18],[-78,18],[-103,7]],-71,9,[],8,1.5),
    bush(0,17,61,12.5,5.5,25),
    mountFace([[6,37],[30,27],[53,26],[53,6],[36,10],[27,26]],0,4,[],3,.7)];
  for(const s of [-1,1]){
    const ear=outline([[-11,-6],[-7,-12],[7,-12],[11,-6],[11,6],[7,12],[-7,12],[-11,6]],7);
    ear.holes.push(outline([[-6,-5],[-4,-8],[4,-8],[6,-5],[6,5],[4,8],[-4,8],[-6,5]],5));
    pieces.push(cast(ear,23,.65).rotateX(Math.PI/2).translate(s*111,-66,0),
      cast(outline([[s*27,-34],[s*43,-48],[s*74,-54],[s*103,-64],[s*103,-69],
        [s*38,-66],[s*25,-59]],5),5,.9).translate(0,0,-2),
      cast(outline([[s*29,-39],[s*48,-51],[s*79,-54],[s*98,-66],[s*80,-69],[s*29,-69]],4),4,.75)
        .translate(0,0,12),
      deck([[s*30,32],[s*33,34],[s*31,42],[s*10,61],[s*7,55],[s*26,37]],17,20,[],4,1),
      mountFace([[5,37],[23,33],[40,26],[40,9],[35,7],[27,24]],s*30,4,[],3,.7));
  }
  return [[pieces,steel]];
}

function engineConsole():Finish[]{
  const castings:Shape[]=[
    deck([[-56,-99],[-48,-93],[-32,-80],[0,-76],[32,-80],[48,-93],[56,-99],
      [56,-82],[41,-65],[0,-60],[-41,-65],[-56,-82]],72,13,[],9,1.6),
    deck([[-43,-78],[0,-72],[43,-78],[43,-72],[0,-65],[-43,-72]],78,9,[],4,.85)];
  for(const s of [-1,1]){
    const x=s*42;
    const cheek=mountFace([[-89,72],[-77,74],[-62,65],[-49,45],[-16,19],[8,13],
      [16,2],[13,-10],[5,-15],[-34,-18],[-71,-26],[-96,-25],[-91,7],[-84,40]],
      x,10,[[0,0,6.3]],8,1.1);
    castings.push(cheek,eyeX(s*48,0,0,15,6.3,4),
      mountFace([[-80,68],[-71,69],[-64,49],[-40,31],[-12,12],[-19,10],[-73,46]],s*48,6),
      mountFace([[-80,12],[-20,6],[-17,0],[-81,-1]],s*49,8),
      mountFace([[-80,-7],[-18,-9],[-11,-14],[-80,-13]],s*48,6),
      bush(s*64,73,-94,12,5.35,28,true),bush(s*53,-20,-90,12,5.35,36,true),
      deck([[s*38,-95],[s*46,-94],[s*46,-82],[s*46,-66],[s*38,-66]],-18,10,[],4,1),
      deck([[s*37,-91],[s*56,-99],[s*56,-82],[s*45,-66],[s*37,-67]],67,12,[],4,1));
  }
  return [[castings,steel]];
}

function engineStop(left:boolean):Finish[]{
  const x=left?1:-1;
  const plate=mountFace([[-34,-18],[-34,17],[-27,25],[-7,29],[10,27],[24,17],
    [29,3],[26,-12],[16,-24],[-3,-28],[-25,-26]],x*34.5,5,[[0,0,19]],9,.5);
  const lip=mountFace([[-32,-18],[-32,16],[-26,21],[-23,19],[-23,-22],[-29,-22]],x*36,3,[],3,.4);
  return [[[plate,lip],rubber]];
}

function engineAbsorber():Finish[]{
  const rim:Pair[]=[[-22,-16],[-20,-6],[-22,5],[-21,16],[-17,21],[-9,22],
    [0,21],[10,22],[18,21],[22,15],[21,6],[22,-5],[22,-16],[16,-22],[6,-21],
    [-6,-21],[-16,-22]];
  const holes:XYZ[]=[[0,0,15.2]];
  for(const z of [-16,16])for(const y of [-16,16])holes.push([z,y,2.7]);
  return [[[mountFace(rim,56.25,12.5,holes,5,.5),mountFace(rim,68.75,12.5,holes,5,.5)],steel],
    [[eyeX(62,0,0,15.6,12.2,19)],rubber],[[eyeX(62,0,0,12.4,6.3,24)],iron]];
}

function engineSupports():Chassis{
  const parts={Foot:engineFoot(),Console:engineConsole(),StopL:engineStop(true),
    StopR:engineStop(false),Absorber:engineAbsorber()};
  for(const group of Object.values(parts))for(const [shapes] of group)
    for(const g of shapes)g.translate(...engineSeat);
  return parts;
}

const parkingControl="RearSusp981__parkingControl";

function parkingHousing():Finish[]{
  const shell:Shape[]=[],rim:Shape[]=[],socket:Shape[]=[];
  const face=(w:number,h:number)=>outline([
    [-w,-h],[w,-h],[w,-10],[w-9,-8],[w-12,-4],[w-12,4],[w-9,8],[w,10],
    [w,h],[-w,h],[-w,10],[9-w,8],[12-w,4],[12-w,-4],[9-w,-8],[-w,-10],
  ],5);
  const flange=outline([[-63,-37],[63,-37],[63,-9],[66,-6],[66,6],[63,9],[63,37],[-63,37],[-63,9],[-66,6],[-66,-6],[-63,-9]],6);
  for(const x of [-58,58]){
    const bore=new THREE.Path();
    bore.absarc(x,0,4.55,0,2*Math.PI,false);
    flange.holes.push(bore);
  }
  shell.push(cast(flange,3.6,.45,8).translate(0,0,1.8),
    cast(face(63,37),18,.85).translate(0,0,12),
    cast(face(62,36),2,.5).translate(0,0,22));
  rim.push(cast(face(63.5,37.5),1.4,.3).translate(0,0,20.8));
  for(const s of [-1,1]){
    rim.push(bush(s*58,3.8,0,6.7,4.1,1.1).rotateX(Math.PI/2));
    for(const y of [-27,-17,17,27]){
      const x=s*62;
      shell.push(deck([[x-2,5],[x+2,5],[x+2,19],[x-2,21]],y,2.6,[],1,.35));
    }
    for(const x of [-40,-9,23,50]){
      const y=s*36;
      shell.push(cast(outline([[x-1,y-2],[x+1,y-2],[x+1,y+2],[x-1,y+2]],.8),15,.35).translate(0,0,12));
    }
  }
  shell.push(bush(-5,23.15,28,5.4,4.5,.58).rotateX(Math.PI/2));
  for(const x of [-34,-16])
    shell.push(cast(outline([[x,-34],[x+.7,-34],[x+.7,34],[x,34]],.25),.65,.12).translate(0,0,23));
  const mouth=(w:number,h:number)=>outline([[-w,12-h],[w,12-h],[w,9+h],[w-4,12+h],[-w+4,12+h],[-w,9+h]],1.4);
  const frame=mouth(36,10);
  frame.holes.push(mouth(33.5,7.5));
  rim.push(cast(frame,15,.4).rotateX(Math.PI/2).translate(0,-43,0));
  socket.push(cast(mouth(34,8),2,.25).rotateX(Math.PI/2).translate(0,-37,0));
  for(const x of [-28,12,28])
    rim.push(deck([[x-1,4],[x+1,4],[x+1,20],[x-1,20]],-43,11,[],.6,.25));
  rim.push(cast(outline([[-7,-47],[7,-47],[7,-41],[-7,-41]],1),2.2,.35).translate(0,0,22.5));
  const groups:Finish[]=[[shell,0x303338],[rim,0x454a50],[socket,rubber]];
  for(const [parts] of groups)for(const g of parts)
    g.scale(.89,.89,1).rotateY(Math.PI/2).rotateZ(.13).rotateY(.68).translate(-444,499,-1539);
  return groups;
}

const suspensionControl="RearSusp981__chassisControl";

function suspensionUnit(fit:FrontFit){
  const {manual,active}=mountStyle(fit);
  if(!active&&!fit.pasm)return;
  const pasm=!manual&&fit.pasm;
  const system=pasm?(active?"PASM/PADM":"PASM"):"PADM";
  const option=suspensionPr(fit)+(active?" · 140":"");
  const family=pasm?(active?"450":"440"):"465";
  const early=!manual&&fit.year<=2013;
  const suffix=manual?"14":early&&pasm?(active?"06":"09"):"11";
  const base="991.618."+family+".";
  const variant=early&&fit.year===2013;
  return {target:suspensionControl,pos:manual?"402-000 · 15":"402-000 / 502-000",
    name:system+" 控制单元",oem:variant?"":base+suffix,
    alternate:variant?option+" · -IY2："+base+suffix+"；IY2："+base+(pasm&&active?"11":"08"):option,
    successor:null,eur:undefined};
}

function suspensionHousing():Finish[]{
  const base=outline([[-91,-46],[-87,-50],[87,-50],[91,-46],[91,46],[87,50],[-87,50],[-91,46]],3);
  const lid:Shape[]=[],sockets:Shape[]=[],inserts:Shape[]=[];
  const stamping=(path:Pair[],z:number,w:number,edge=.35)=>cast(outline(path,2),w,edge).translate(0,0,z);
  for(const sign of [-1,1]){
    const x=sign*83;
    for(const y of [-33,0,33]){
      const h=y===0?5:3.5;
      base.holes.push(outline([[x-3.8,y-h],[x+3.8,y-h],[x+3.8,y+h],[x-3.8,y+h]],3.7));
    }
    lid.push(stamping([[x-3,17],[x+3,17],[x+3,20],[x-3,20]],1.15,1.6));
  }
  lid.push(cast(base,2,.3,6),
    stamping([[-73,-49],[73,-49],[74,42],[70,49],[-69,49],[-74,43]],11.5,21,.9),
    stamping([[-74,-49],[74,-49],[74,43],[70,49],[-70,49],[-74,43]],22,2.3),
    stamping([[-69,-43],[69,-43],[69,42],[-69,42]],23.35,1.3),
    stamping([[-68,43],[-15,43],[-15,29],[13,29],[13,43],[68,43],[68,-41],[-68,-41]],-1.4,1.6));
  for(const x of [-64,-36,36,64]){
    lid.push(stamping([[x-4,44],[x+4,44],[x+4,50],[x-4,50]],3,7));
    for(const y of [-30,32])lid.push(bush(x,1.9,-y,2.6,1.15,1.8).rotateX(-Math.PI/2));
  }
  for(const [x,w] of [[-41,48],[25,78]]){
    const mouth=(u:number,v:number)=>outline([[x-u,11-v],[x+u,11-v],[x+u,10+v],
      [x+u-2,11+v],[x-u+2,11+v],[x-u,10+v]],1.4);
    const port=mouth(w/2,9);
    port.holes.push(mouth(w/2-2.5,6.5));
    sockets.push(cast(port,15,.45).rotateX(Math.PI/2).translate(0,-55,0));
    inserts.push(cast(mouth(w/2-2,7),2,.35).rotateX(Math.PI/2).translate(0,-49,0));
    for(const side of [-1,1]){
      const a=x+side*(w/2-7);
      sockets.push(deck([[a-1,6],[a+1,6],[a+1,17],[a-1,17]],-55,11,[],.5,.2),
        stamping([[a-3,-51],[a+3,-51],[a+3,-59],[a-3,-59]],20.1,2));
    }
    sockets.push(stamping([[x-6,-60],[x+6,-60],[x+6,-55],[x-6,-55]],20.5,2.5));
  }
  const groups:Finish[]=[[lid,steel],[sockets,0xd8d6c8],[inserts,rubber]];
  for(const [shapes] of groups)for(const g of shapes)
    g.rotateY(Math.PI/2).rotateZ(.13).rotateY(.68).translate(-478,601,-1566);
  return groups;
}

const rearLevel="RearSusp981__level";
function levelPlate(path:Pair[],x:number,width:number,holes:XYZ[]=[],r=3){
  const shape=outline(path,r);
  for(const [u,y,a] of holes)shape.holes.push(new THREE.Path().absarc(u,y,a+.35,0,Math.PI*2,true));
  return cast(shape,width,.35,5).rotateY(Math.PI/2).translate(x,0,0);
}

const sensorEars:XYZ[]=[[1365,321,2.75],[1386,289,2.75]];
function faceFront(parts:Shape[]){
  for(const g of parts){
    g.scale(1,1,-1).translate(0,0,-2610);
    reverseWinding(g);
  }
  return parts;
}

function rearLevelSupport():Shape[]{
  const [x,y,z]=beamEar;
  const ear=outline([[x-12,y-3],[x-7,y-12],[x+5,y-12],[348,287],[373,295],
    [375,315],[350,313],[x+4,y+12],[x-10,y+10]],5);
  ear.holes.push(new THREE.Path().absarc(x,y,5.95,0,Math.PI*2,true));
  const flange=cast(ear,2.5,.35,8).translate(0,0,z+20.25);
  const mount=faceFront([
    levelPlate([[1443,315],[1394,324],[1380,314],[1368,327],[1358,326],[1356,316],[1364,299],
      [1381,282],[1394,283],[1406,298],[1425,295],[1443,295]],374,2.5,[...sensorEars,[1412,312,3]],4),
    levelPlate([[1377,297],[1394,294],[1405,301],[1425,303],[1435,309],[1435,312],
      [1424,307],[1403,304],[1393,298]],372.4,1.4,[],2),
    deck([[374,-1422],[374,-1405],[362,-1407],[361,-1419]],299.7,2,[[367,-1413,2.5]],2,.3,10)
  ]);
  return [flange,...mount];
}

// Boxster 009/029, PET 501-001/19. The sender hangs from the outer
// crossmember bolt (WM 420619); the clip travels with #21 (WM 421119).
// Coordinates are static fits to the installed meshes, not OE dimensions.
function fittedLevelSender(lift:number,arm:WishboneFit):Finish[]{
  const rise=lift-59.178;
  const beamX=402.89218,beamY=338.29+rise;
  const flange=outline([[-13,-8],[-6,-13],[12,-12],[29,-10],[29,10],
    [12,11],[0,13],[-9,10],[-13,5]],3);
  flange.holes.push(new THREE.Path().absarc(0,0,5.95,0,2*Math.PI,true));
  const cheek=cast(flange,2.6,.35,12);
  // Seat follows the face slope while the through bore remains parallel to Z.
  const pos=cheek.getAttribute("position");
  for(let i=0;i<pos.count;i++)
    pos.setZ(i,pos.getZ(i)+.06497*pos.getY(i));
  cheek.computeVertexNormals();
  cheek.translate(beamX,beamY,-1187.74);
  const fold=deck([[432.47,-1186.79],[435,-1187.6],[437.84,-1190.5],[438.2,-1194.43],
    [435.6,-1194.43],[435.2,-1191.7],[433.9,-1190.2],[432.47,-1189.39]],beamY,19,[],.65,.18);
  const dx=436.9,py=330+rise;
  const plate=(outline:Pair[],x:number,width:number,holes:XYZ[]=[],r=3)=>
    levelPlate(outline,x,width,holes,r).translate(0,rise,0);
  const bores:XYZ[]=[[1267,315,2.75],[1288,345,2.75]];
  const support=plate([[1195,329],[1228,325],[1248,318],[1262,308],[1273,308],
    [1296,340],[1296,350],[1285,353],[1270,346],[1240,346],[1195,348]],
    dx,2.6,[...bores,[1234,335,3]],3);
  const stiffener=plate([[1201,334],[1230,330],[1255,320],[1258,322],
    [1233,333],[1201,337]],434.9,1.35,[],1);
  const shell=[
    plate([[1254,318],[1264,307],[1272,308],[1297,340],[1296,351],[1286,353],
      [1255,341]],441.75,7,bores,4),
    plate([[1256,325],[1260,320],[1276,321],[1291,334],[1287,340],
      [1273,343],[1258,340]],451.78,13,[],4),
    plate([[1261,343.77],[1275,343.77],[1278,354],[1262,354]],451.9,12.2,[],3),
    plate([[1260,354.74],[1281,354.74],[1281,359],[1261,359]],450.5,18,[],1),
    plate([[1267,347],[1273,347],[1274,353.8],[1268,353.8]],459.04,2,[],1),
    plate([[1263,359.75],[1279,359.75],[1281,367],[1265,368]],450.5,15,[],1),
    eyeX(459.4,py,-1275,10,5,2.2)
  ];
  const crank:Shape[]=[
    plate([[1219,319],[1222,311],[1230,310],[1277,319],[1286,327],
      [1283,338],[1272,341],[1224,326]],464,6,
      [[1275,330,5.5],[1244,322,2.25],[1227,318,3.35]],4),
    eyeX(468.08,py,-1275,10,5.5,2.08),eyeX(468.08,py-12,-1227,7.6,3.28,2.08)
  ];
  for(const [a,b,c,d] of [[1236,322,1263,334],[1236,314,1263,322],[1249,325,1255,322.4]])
    crank.push(between([467.89,b+rise,-a],[467.89,d+rise,-c],.85));

  // Saddle wraps the two raised ribs. Keep the channel open underneath;
  // the retaining return is part of the clip, not a new washer or bolt.
  const clip=levelPlate([[1205.77,118.13],[1220,118.13],
    [1225,119.05],[1259,119.05],[1266,113],[1266,88],[1260,81.41],
    [1246,81.41],[1246,79.3],[1261,79.3],[1269,87],[1269,114],
    [1260,122],[1224,121.6],[1219,120.4],[1205.77,120.4]],509,18,[],1.7);
  const clipPos=clip.getAttribute("position");
  for(let i=0;i<clipPos.count;i++){
    const u=clipPos.getX(i)-509;
    clipPos.setY(i,clipPos.getY(i)-.138*u);
  }
  clip.computeVertexNormals();
  const tongue=deck([[467,-1173],[486,-1173],[515,-1190],[518,-1205],
    [500,-1205],[498,-1199],[480,-1189],[467,-1189]],119.05,2.6,[],3,.35,8);
  const tab=levelPlate([[1189,120.74],[1189,151],[1181,155],[1173,151],
    [1173,120.74]],468.5,3,[[1181,146,3.35]],3);
  const rib=levelPlate([[1176,120.74],[1186,120.74],[1183,135],[1179,135]],471.19,2.3,[],1);
  const delta=arm.pose.clone().multiply(rearWishboneFit(59.178).pose.invert());
  const lower=[clip,tongue,tab,rib];
  for(const g of lower)g.applyMatrix4(delta);
  const end=new THREE.Vector3(484,146,-1181).applyMatrix4(delta);
  const eye:XYZ=[483,py-12,-1227],foot:XYZ=end.toArray();
  const len=end.distanceTo(new THREE.Vector3(...eye));
  // A capped revolved profile needs one triangle per pole per sector.
  function solid(a:XYZ,b:XYZ,path:Pair[]){
    const g=axisTube(a,b,path),index=g.getIndex()!;
    const keep:number[]=[],p=g.getAttribute("position");
    const same=(i:number,j:number)=>p.getX(i)===p.getX(j)&&p.getY(i)===p.getY(j)&&p.getZ(i)===p.getZ(j);
    for(let i=0;i<index.count;i+=3){
      const tri=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      if(tri.every((j,k)=>!same(j,tri[(k+1)%3])))keep.push(...tri);
    }
    return g.setIndex(keep);
  }
  const link:Shape[]=[solid(eye,foot,[[9.04,0],[9.04,4],[10,5.9],[12,6],[16,4.5],
    [len-16,4.5],[len-12,6],[len-10,5.9],[len-9.04,4],[len-9.04,0]]),
    between([458.32,py,-1275],[469,py,-1275],4.96)];
  for(const [x,y,z,upper] of [[483,318,-1227,true],[484,146,-1181,false]] as const){
    const parts=[new THREE.SphereGeometry(9,24,16).translate(x,y,z),
      solid([x,y,z],[x+1,y,z],[[-22,0],[-22,3.1],[-13.8,3.1],[-13.7,5.4],
        [-12.5,6.8],[-10,6.8],[-9.03,4.8],[-9.03,0]])];
    for(const g of parts)link.push(upper?g.translate(0,rise,0):g.applyMatrix4(delta));
  }
  return [[[cheek,fold,support,stiffener,...lower],steel],[shell,rubber],[crank,0x48875c],[link,graphite]];
}

function rearLevelSender(integral:boolean):Finish[]{
  const eye:XYZ=[416,293,-1322],foot:XYZ=[424,148,-1305];
  const z=rearZ;
  const lower=deck([[462,z+47],[480,z+47],[482,z-18],[476,z-39],[430,z-75],
    [412,z-75],[412,z-53],[455,z-22],[460,z-6]],132.2,3,[[471,z,8.6]],5,.35,6);
  const saddle=new THREE.LatheGeometry([[4,123.42],[7.1,123.42],[7.7,124.1],[7.9,129.6],
    [8.4,130.6],[9.1,130.7],[9.1,133.7],[8,133.5],[6.2,132.6],[5.2,130.8],
    [5,126.8],[4,126.3],[4,123.42]].map(([r,y])=>new THREE.Vector2(r,y)),32).translate(471,0,z);
  const steelwork:Shape[]=[lower,saddle,
    deck([[425,z-66],[431,z-66],[468,z-36],[470,z-15],[467,z-13],[463,z-32],[425,z-60]],133.7,2.1,[],3,.45),
    deck([[468,z+14],[474,z+14],[474,z+39],[468,z+39]],133.7,2.1,[],3,.45),
    levelPlate([[1294,132],[1296,149],[1300,157],[1310,157],[1315,145],[1315,132]],414,3,[[1305,148,3.1]]),
    levelPlate([[1295,133],[1298,141],[1301,141],[1301,133]],416,2),
    levelPlate([[1193,132],[1193,141],[1196,141],[1196,132]],471,14),
    levelPlate([[1196,133],[1207,133],[1209,130],[1210,128],[1206,126],[1198,126]],471,17),
    levelPlate([[1272,131],[1275,127],[1284,127],[1285,131]],466,15),
    ...(integral?rearLevelSupport():[])];
  const shell=[
    levelPlate([[1351,321],[1359,328],[1370,327],[1394,305],[1393,285],[1384,281],
      [1369,290],[1352,295]],378.75,7,sensorEars,5),
    levelPlate([[1353,313],[1357,318],[1372,318],[1389,303],[1388,295],
      [1376,290],[1357,291],[1353,300]],388,13,[],5),
    levelPlate([[1356,291],[1358,283],[1369,265],[1384,274],[1375,292],[1365,301]],386,16),
    levelPlate([[1358,277],[1366,264],[1387,276],[1380,289]],386,19,[],2),
    deck([[-10,-12],[10,-12],[10,12],[-10,12]],0,4,[],3,.4,4)
      .rotateX(.52).translate(386,270,-1376),
    levelPlate([[1367,277],[1373,280],[1377,274],[1370,270]],396,3,[],1),
    eyeX(395,305,-1370,12,5,5)];
  const crank:Shape[]=[levelPlate([[1314,293],[1319,285],[1372,294],[1381,301],[1380,310],
    [1373,316],[1363,315],[1318,301]],401,6,[[1370,305,5.5],[1337,297,2.25]],5),
    eyeX(401,305,-1370,11,5.3,10),eyeX(401,293,-1322,8,3.2,9)];
  for(const [a,b,c,d] of [[1324,298,1362,312],[1324,289,1362,297],[1341,303,1361,297],[1341,293,1361,311]])
    crank.push(between([404,b,-a],[404,d,-c],1.1));
  const span=Math.hypot(foot[0]-eye[0],foot[1]-eye[1],foot[2]-eye[2]);
  const link:Shape[]=[axisTube(eye,foot,[[0,2],[0,6],[12,6],[15,4.3],[span-15,4.3],[span-12,6],[span,6],[span,2]]),
    between([396,305,-1370],[406,305,-1370],5.4)];
  for(const [x,y,z] of [eye,foot]){
    link.push(new THREE.SphereGeometry(8.3,20,12).translate(x,y,z),
      between([x-13,y,z],[x-4,y,z],3.1),eyeX(x-6,y,z,7,3,4));
  }
  return [[steelwork,steel],[faceFront(shell),rubber],[faceFront(crank),0x48875c],[faceFront(link),graphite]];
}

const rearGuide="RearSusp981__guide",rearBrace="RearSusp981__brace",rearClampBolts="RearSusp981__bolts";
export function rearSuspensionVisible(name:string,fit:FrontFit){
  if(name===suspensionControl)return !!(fit.pasm||mountStyle(fit).active);
  if(name.startsWith(rearLevel)){
    const spy=fit.version==="spyder";
    if(name===rearLevel+"BracketL"||name===rearLevel+"BracketR")return spy&&fit.lampPr==="620";
    return name===rearLevel+"L"?(!spy||fit.lampPr==="620"):name===rearLevel+"R"&&!spy;
  }
  if(name.startsWith(pdkShift))return !mountStyle(fit).manual;
  if(name.startsWith(shiftLink)||name.startsWith(shiftCarrier)||name===shiftStand||name===shiftCables||name===clutchSlave||name.startsWith(clutchLinePrefix)||name.startsWith(transPrefix+"Spacer"))return fit.version==="spyder";
  if(name===rearBrace)return fit.version==="spyder";
  if(/^RearBrake981__boot30[LR]$/.test(name))return fit.version!=="spyder";
  if(name===rearGuide+"L"||name===rearGuide+"R")
    return fit.version!=="spyder"&&fit.blade==="009"&&!(fit.version==="boxster-sport"&&fit.inlet==="011");
  return true;
}

function rearAccessory(target:string,fit:FrontFit){
  if(target===parkingControl)return {target,pos:"901-003 · 12",name:"电子驻车制动控制单元",
    oem:fit.version==="spyder"?"991.618.145.03":"991.618.145.02",
    alternate:"",successor:"99161814505",eur:undefined};
  if(target===suspensionControl)return suspensionUnit(fit);
  if(!rearSuspensionVisible(target,fit))return;
  const side=target.endsWith("L")?"左":"右";
  const row=(pos:string,name:string,oem:string,alternate="")=>({target,pos,name,oem,alternate,successor:null,eur:undefined});
  if(target.startsWith(rearLevel)){
    const spy=fit.version==="spyder";
    if(target.startsWith(rearLevel+"Bracket"))
      return row("501-001 · 7",side+"后高度传感器支架","981.606.321.01","X73 · 620");
    return row(spy?"501-001 · 23":"501-001 · 19",side+"后车身高度传感器",
      target.endsWith("L")?"981.333.021.00":"981.333.022.00",spy?"X73 · 620":"");
  }
  if(target.startsWith(clutchLinePrefix)){
    const pr="PR 480";
    switch(target.slice(clutchLinePrefix.length)){
      case "Supply":return row("702-008 · 12","离合器主缸进油管","991.423.137.03","PR 098 / 480");
      case "Front":return row("702-008 · 2","离合器压力管 · 前段","991.423.107.04","PR 098 / 480");
      case "Rear":return row("702-008 · 16","离合器压力管 · 后段","981.423.113.04",pr);
      case "FrontJoint":return row("702-008 · 6","离合器压力管套管 · 前","991.423.153.00",pr);
      case "RearJoint":return row("702-008 · 6","离合器压力管套管 · 后","991.423.153.00",pr);
      case "Hose":return row("702-008 · 4","离合器从动缸管路","981.423.377.06",pr);
    }
  }
  if(target.startsWith(pdkShift)){
    switch(target.slice(pdkShift.length)){
      case "Housing":return {...row("701-001 · 1","PDK 选挡机构（含壳体）","9G1.426.011.10","PR 250"),successor:"9G142601111"};
      case "Stand":return {...row("701-001 · 2","驻车锁拉线中央通道支座","9G1.426.209.00","PR 250"),eur:13.44};
      case "Cable":return row("701-001 · 5","PDK 驻车锁拉索","9G2.426.033.10","PR 250");
      case "CableBracket":return row("701-001 · 7","PDK 驻车锁拉索变速箱端支座","9G2.426.211.05","PR 250");
      case "Adjuster":return {...row("701-001 · 6","驻车锁拉线可调端","9G1.426.035.00","PR 250"),eur:452.52};
    }
  }
  if(target.startsWith(shiftLink)){
    switch(target.slice(shiftLink.length)){
      case "Housing":return row("701-000 · 1","换挡杆换挡机构支架","981.424.010.20","PR 480");
      case "Short":return row("701-000 · 7","可调拉线端 · 短","991.424.145.00","PR 480");
      case "Long":return row("701-000 · 8","可调拉线端 · 长","991.424.147.00","PR 480");
      case "Relay":return row("701-000 · 10","换挡换向杆","987.424.037.00","PR 480");
      case "Lever":return row("701-000 · 11","换挡轴操纵杆","981.424.023.00","PR 480");
      case "Toggle":return row("701-000 · 12","换挡肘节杆","987.424.131.10","PR 480");
      case "Rod":return row("701-000 · 13","换挡连接杆","981.424.035.00","PR 480");
      case "Weight":return row("302-010 · 10","换挡机构配重飞轮","981.303.051.00","G8120");
    }
  }
  if(target===shiftCarrier+"15")return row("701-000 · 15","变速箱侧拉线支架 · 上开口","981.424.065.02","PR 480");
  if(target===shiftCarrier+"16")return row("701-000 · 16","变速箱侧拉线支架 · 侧开口","981.424.066.01","PR 480");
  if(target===shiftStand)return row("701-000 · 5","换挡拉线轴承座","991.424.163.00","PR 480");
  if(target===shiftCables)return row("701-000 · 3","换挡及选挡拉线总成","981.424.041.01","PR 480");
  if(target===clutchSlave)return {...row("702-008 · 3","离合器从动缸","981.116.237.01","G8120 · 301-005 · 1"),eur:162.21};
  if(target.startsWith(transPrefix))return gearboxPart(target.slice(transPrefix.length),fit);
  if(target.startsWith(enginePrefix)){
    const spy=fit.version==="spyder";
    switch(target.slice(enginePrefix.length)){
      case "Foot":return row("109-000 · 1","发动机支架","9A1.375.046.02");
      case "Console":return row("109-000 · 2","发动机托架","9A1.375.124.02");
      case "StopL":return row("109-000 · 3","左发动机支架限位件",spy?"9A1.375.267.03":"9A1.375.267.02");
      case "StopR":return row("109-000 · 3","右发动机支架限位件",spy?"9A1.375.268.03":"9A1.375.268.02");
      case "Absorber":return row("109-000 · "+(spy?13:14),"发动机支架减振器","9A1.375.262.00");
    }
  }
  if(target===rearBrace)return row("501-001 · 27","后桥横向加强支撑件","",
    "至 2015-11-02：981.331.275.80；自 2015-11-03：981.331.275.00（按生产日期）");
  if(target===rearGuide+"L"||target===rearGuide+"R")
    return row("501-001 · 29",side+"后摆臂扰流板（制动导风）",target.endsWith("L")?"981.331.481.00":"981.331.482.00","PR 009");
  if(target===rearClampBolts+"L"||target===rearClampBolts+"R")
    return row("501-003 · 4",side+"后稳定杆卡圈螺栓（2 件）","900.378.107.01","M8 × 45");
}

// PET 501-001 #29, PR 009: two 14 mm saddles on the indexed #25.
// Section bounds and longitudinal slopes in the radiusPose frame, before
// applying the common guide transform. These are mesh fits, not OE dimensions.
const guideStations=[
  {z:-1012,x0:575.293,x1:602.203,y0:11.783,y1:61.210,dx0:-.04669,dx1:-.05262,dy0:-.42631,dy1:-.45371,reach:9.1,rake:.17},
  {z:-1079,x0:578.640,x1:605.647,y0:40.138,y1:91.138,dx0:-.05111,dx1:-.04431,dy0:-.38678,dy1:-.43145,reach:6.25,rake:-.20},
];

function guideSaddle({z,x0,x1,y0,y1,dx0,dx1,dy0,dy1,reach,rake}:typeof guideStations[number]){
  const edge=.45,clearance=.065,allowance=edge+clearance;
  // Blend the mounting web into the outer wall, above the I-section waist.
  const bracket=outline([
    [x0-3,y0-3],[x1+3,y0-3],[x1+3,y1-10],[x1+reach,y1-8.5],
    [x1+reach,y1-3.5],[x1+3,y1-2],[x1+3,y1+3],[x0-3,y1+3]
  ],2.2);
  const left=x0-allowance,right=x1+allowance,low=y0-allowance,high=y1+allowance;
  bracket.holes.push(outline([[left,low],[right,low],[right,high],[left,high]],1.8));
  const clip=cast(bracket,14,edge,6);
  const p=clip.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),d=p.getZ(i);
    const slope=THREE.MathUtils.lerp(dx0,dx1,(x-x0)/(x1-x0));
    const dx=THREE.MathUtils.lerp(slope,rake,THREE.MathUtils.smoothstep(x-x1,3,reach-1));
    const dy=THREE.MathUtils.lerp(dy0,dy1,(y-y0)/(y1-y0));
    p.setXYZ(i,x+d*dx,y+d*dy,z+d);
  }
  clip.computeVertexNormals();
  return clip;
}

// Loft the rolled lips together: the outlet curls across the wheel end,
// whereas the original parallel edges left the lower return almost straight.
// Stations [Z, upper X/Y, lower X/Y] are a PET silhouette fit in mm.
function fittedRearAirGuide(){
  const stations=[
    [-991,607,77,620,49],[-1000,605,88,617,42],[-1014,604,98,614,41],
    [-1038,600,110,613,54],[-1063,599,124,615,61],[-1083,600,136,619,66],
    [-1105,604,141,632,84],[-1118,614,145,648,98],[-1126,630,135,663,104],
    [-1133,650,129,681,109],[-1136,680,125,710,117]
  ];
  const upper=new THREE.CatmullRomCurve3(stations.map(([z,x,y])=>new THREE.Vector3(x,y,z)));
  const lower=new THREE.CatmullRomCurve3(stations.map(([z,,,x,y])=>new THREE.Vector3(x,y,z)));
  const wall=new THREE.BoxGeometry(1,1,1,1,10,80);
  const p=wall.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=.5-p.getZ(i),v=p.getY(i)+.5;
    const top=upper.getPoint(u),bottom=lower.getPoint(u);
    const tangent=lower.getTangent(u).lerp(upper.getTangent(u),v);
    const normal=bottom.clone().sub(top).cross(tangent).normalize();
    const q=bottom.lerp(top,v).addScaledVector(normal,p.getX(i)*3.6);
    p.setXYZ(i,q.x,q.y,q.z);
  }
  wall.computeVertexNormals();
  const bead=(curve:THREE.Curve<THREE.Vector3>)=>new THREE.TubeGeometry(curve,80,2.5,20);
  const vanes:Shape[]=[wall,bead(upper),bead(lower)];
  // The rib runs on the back of the duct, between the rolled edges.
  const rib=stations.map(([z,x,y,bottomX,bottomY]):XYZ=>[
    THREE.MathUtils.lerp(x,bottomX,.28)-1.6,THREE.MathUtils.lerp(y,bottomY,.28),z
  ]);
  vanes.push(pipe(rib,1.2));
  for(const u of [0,1])vanes.push(between(upper.getPoint(u).toArray(),lower.getPoint(u).toArray(),2.5));
  return [...vanes,...guideStations.map(guideSaddle)];
}

function rearAirGuide(indexedArm=false){
  if(indexedArm)return fittedRearAirGuide();
  const vanes:Shape[]=[];
  const lip:XYZ[]=[],sill:XYZ[]=[],rail:XYZ[]=[];
  const sections=[
    [568,90,53,-991],[561,98,43,-1000],[553,103,38,-1014],[550,111,37,-1038],
    [548,122,41,-1063],[549,126,47,-1083],[559,127,54,-1105],[579,124,60,-1126],
    [598,116,72,-1136],[605,107,85,-1138]
  ];
  for(const p of sections){
    const [cx,cy]=armPoint(p[3]);
    p[0]=cx+21+(p[0]-548)*.63;
    p[1]+=cy-80;
    p[2]+=cy-80;
  }
  const shape=new THREE.Shape();
  const inner:Pair[]=[],outer:Pair[]=[];
  for(const [x,top,low,z] of sections){
    lip.push([x,top,z]);sill.push([x+6,low,z]);rail.push([x+2,top*.6+low*.4,z]);
    inner.push([x,z]);outer.push([x+3.4,z]);
  }
  shape.setFromPoints([...inner,...outer.reverse()].map(([x,z])=>new THREE.Vector2(x,z)));
  const scoop=cast(shape,70,.55,5).rotateX(Math.PI/2);
  const p=scoop.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i),t=(35-p.getY(i))/70;
    let k=1;
    while(k<sections.length-1&&sections[k][3]>z)k++;
    const a=sections[k-1],b=sections[k],u=THREE.MathUtils.clamp((z-a[3])/(b[3]-a[3]),0,1);
    const at=(j:number)=>THREE.MathUtils.lerp(a[j],b[j],u);
    p.setXY(i,p.getX(i)+6*t,THREE.MathUtils.lerp(at(1),at(2),t));
  }
  scoop.computeVertexNormals();
  vanes.push(scoop,pipe(lip,2.6),pipe(sill,2.5),pipe(rail,1.9));
  for(const [x,top,low,z] of [sections[0],sections[sections.length-1]])
    vanes.push(between([x,top,z],[x+6,low,z],2.5));
  for(const [x,top,low,z] of sections.slice(2,8))
    vanes.push(between([x+3,top-1,z],[x+9,low+1,z],1.8));
  for(const z of [-1012,-1079]){
    const [x,y]=armPoint(z),h=armHeight(z-rearZ)+1;
    const clip=pierced([[-17,-h-4],[17,-h-4],[17,h+4],[-17,h+4]],
      [[[-13.8,-h],[13.8,-h],[13.8,h],[-13.8,h]]],14,3,.5);
    const p=clip.attributes.position;
    for(let i=0;i<p.count;i++){
      const depth=z+p.getZ(i),[cx,cy]=armPoint(depth);
      const rise=Math.sign(p.getY(i))*(armHeight(depth-rearZ)-armHeight(z-rearZ));
      p.setXYZ(i,p.getX(i)+cx,p.getY(i)+cy+rise,depth);
    }
    clip.computeVertexNormals();
    vanes.push(clip,boxAt(x+23,y,z,18,5,14));
  }
  return vanes;
}

const clampX=335,clampLow=37,clampHigh=107;
const sportBarSeat:XYZ=[365,93,-1545],barSeat:XYZ=[clampX,72,-1549];
function rearClamp(cradle=false){
  const ears=outline([[-18,27],[18,27],[18,117],[-18,117]],9);
  const parts:Shape[]=[cradle?eyeX(...sportBarSeat,20,17,19):eyeX(...barSeat,25,21,35)];
  for(const y of [clampLow,clampHigh]){
    ears.holes.push(new THREE.Path().absarc(0,y,5,0,2*Math.PI,true));
  }
  parts.push(cast(ears,6,.6,9).translate(clampX,0,-1521));
  for(const s of [-1,1]){
    if(cradle){
      const [x,y,z]=sportBarSeat;
      parts.push(deck([[clampX+8,-1521],[clampX+17,-1521],[x+9,z+3],[x+8,z-6],
        [x-9,z-6],[x-11,z+2],[clampX+8,-1530]],y+s*18,4,[],2,.45),
        eyeX(x+s*8,y,z,21,17,2.5));
    }
    else parts.push(between([clampX+s*11,72,-1522],[clampX+s*11,72,-1530],6));
  }
  return parts;
}

function rearClampSeat(){
  const shoe=outline([[-14,26],[14,26],[16,117],[-16,117]],8);
  for(const y of [clampLow,clampHigh])shoe.holes.push(new THREE.Path().absarc(0,y,4.9,0,2*Math.PI,true));
  const parts:Shape[]=[cast(shoe,8,.65,10).translate(clampX,0,-1514),
    bush(clampX,clampHigh,-1492,10,4.1,38,true),
    bush(clampX,clampLow,-1509,8,4.1,3,true)];
  for(const s of [-1,1]){
    const cheek=outline([[1513,51],[1504,57],[1478,81],[1478,111],[1513,112]],5);
    parts.push(cast(cheek,5,.7).rotateY(Math.PI/2).translate(clampX+s*12,0,0));
  }
  return parts;
}

function rearBracePlate(){
  const shape=outline([[-348,25],[-312,25],[-280,28],[280,28],[312,25],[348,25],[348,49],
    [320,49],[285,39],[-285,39],[-320,49],[-348,49]],6);
  for(const s of [-1,1])shape.holes.push(new THREE.Path().absarc(s*clampX,clampLow,5,0,2*Math.PI,true));
  const parts:Shape[]=[cast(shape,4,.6,10).translate(0,0,-1526)];
  for(const y of [29,38])parts.push(boxAt(0,y,-1534,565,2.6,14));
  for(const s of [-1,1])parts.push(between([s*265,33,-1530],[s*316,37,-1530],3.2));
  return parts;
}

type BarMount={unit:number;origin:THREE.Vector3;pitch:number};
function placeBarMount(g:Shape,{origin,pitch}:BarMount){
  return g.rotateX(pitch).translate(origin.x,origin.y,origin.z);
}
// PET drawing units: centre to ear hole and rear face of the ear.
const earPitchHalf=52,earFace=19.6;
function rearClampHardware(spy:boolean,mount?:BarMount){
  const parts:Shape[]=[];
  for(const side of [-1,1]){
    const x=mount?0:clampX;
    const y=mount?side*earPitchHalf*mount.unit:side<0?clampLow:clampHigh;
    const z=mount?earFace*mount.unit:side<0&&spy?-1528:-1524;
    parts.push(between([x,y,z],[x,y,z+45],3.9),
      bush(x,y,z-1,8.2,3.7,2,true),
      new THREE.CylinderGeometry(7.5,7.5,6,6).rotateX(Math.PI/2).translate(x,y,z-5));
  }
  if(mount)for(const g of parts)placeBarMount(g,mount);
  return parts;
}

function barShoulder(side:number){
  const rings:[number,number,number,number,number][]=[
    [532.81,152.84,-1401.56,7.32,1.2],[525.43,150.75,-1402.73,2.28,0.83],[520.41,142.52,-1408.87,2.75,1.01],
    [511.62,128.12,-1415.15,3.74,0.88],[515.98,106.47,-1416.24,5.71,1.38],
    [485.98,93.86,-1408.31,12.52,0.49],[482.21,81.01,-1407.02,5.69,0.76],
  ];
  const axis=new THREE.Vector3(-41.5*side,-56.5,-23.5).normalize();
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const g=new THREE.CylinderGeometry(1,1,1,64,rings.length-1);
  const p=g.attributes.position,v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    const [x,y,z,r,flat]=rings[Math.round((p.getY(i)+.5)*(rings.length-1))];
    v.set(p.getX(i)*r,0,p.getZ(i)*r).applyQuaternion(rotation);
    p.setXYZ(i,side*x+v.x,y+v.y*flat,z+v.z);
  }
  g.computeVertexNormals();
  return g;
}

function shapeBarEnd(tube:THREE.TubeGeometry,side:number,eye:number,angle:number,root:number){
  const {position,normal}=tube.attributes;
  const {radialSegments,tubularSegments}=tube.parameters;
  const stride=radialSegments+1,count=20;
  const index=(i:number)=>side>0?tubularSegments-count+i:count-i;
  const center=(i:number)=>{
    const j=index(i)*stride;
    return new THREE.Vector3().fromBufferAttribute(position,j)
      .lerp(new THREE.Vector3().fromBufferAttribute(position,j+radialSegments/2),.5);
  };
  const start=center(0),lead=center(1).sub(center(-1)).setLength(19).add(start);
  const curve=new THREE.CubicBezierCurve3(start,lead,new THREE.Vector3(side*(eye-1),161,-1404),
    new THREE.Vector3(side*eye,sportDropFoot[1]+root*Math.sin(angle),sportDropFoot[2]+root*Math.cos(angle)));
  const rotation=new THREE.Quaternion(),v=new THREE.Vector3();
  for(let i=1;i<=count;i++){
    const old=center(i),target=curve.getPoint(i/count);
    rotation.setFromUnitVectors(tube.tangents[index(i)],curve.getTangent(i/count).multiplyScalar(side));
    for(let j=index(i)*stride;j<(index(i)+1)*stride;j++){
      v.fromBufferAttribute(position,j).sub(old).applyQuaternion(rotation).add(target);
      position.setXYZ(j,v.x,v.y,v.z);
      v.fromBufferAttribute(normal,j).applyQuaternion(rotation);
      normal.setXYZ(j,v.x,v.y,v.z);
    }
  }
}

// V497 lower ear pair in carrier coordinates. The upper stud is horizontal,
// so use the bore's plan direction and the height at its rear entrance.
const linkEarAxis=new THREE.Vector3(-.033916,-.001371,1).normalize();
const linkEar=(face:number)=>new THREE.Vector3(face-217.82855,rearY+76.56008,rearZ-7.212);

// PET 501-003. Seat both clamps on the mirrored rear faces of 501-001
// #5. The casting lacks tapped holes: use its lower lip and upper pad.
// Keep the original scale, ball housings and the knuckle-side stud pose.
function stabilizerAssembly(root:THREE.Object3D,lift:number){
  const bar=root.getObjectByName("tripo_node_8343f07c-fb82-4816-8222-db11a0b04841");
  const rod=root.getObjectByName("P05_CouplingRod_981");
  if(!(bar instanceof THREE.Mesh)||!bar.geometry.index||!rod)return;
  const pitch=rod.userData.centrePitch;
  const parts=rod.children.filter((o):o is THREE.Mesh=>o instanceof THREE.Mesh);
  if(!(pitch>0)||rod.position.x>=0||parts.length!==4||parts.some(o=>!o.geometry.index))return;

  const left=rearFace(false,false),right=rearFace(true,false);
  const midX=(left-right)/2;
  const axis=linkEarAxis.clone().setY(0).normalize();
  const seat=linkEar((left+right)/2).addScaledVector(linkEarAxis,-38.55);
  // 33.25 model units to the upper washer, 287.7 between ball centres.
  const washer=pitch*33.25/287.7;
  const scale=seat.x/(-rod.position.x+washer*axis.x);
  const upper=seat.addScaledVector(axis,-washer*scale);
  const unit=pitch*scale/287.7;
  // Scene mm, relative to the same support lift as fitRearSideMember.
  // In each pre-mirror frame the bushing sits just outside the #1 collar.
  const origin=new THREE.Vector3(488.6*unit,50.3+lift,-1582.565);
  const mount={unit,origin,pitch:THREE.MathUtils.degToRad(4.5)};
  // Keep both arms above the toe links with the clamp axis fixed.
  const pitchX=THREE.MathUtils.degToRad(-36);
  // Rotate the rigid span around its bearing line, not the link eyes.
  const eye=origin.clone().setX(0).add(new THREE.Vector3(0,22.8-.86,235.8)
    .multiplyScalar(unit).applyAxisAngle(new THREE.Vector3(1,0,0),pitchX));
  const tube=bar.geometry.clone().translate(0,pitch/2-rod.position.y,-rod.position.z)
    .rotateY(Math.PI).rotateX(pitchX)
    .scale(scale,scale,scale).translate(0,eye.y,eye.z);

  const yaw=Math.atan2(axis.z,-axis.x);
  const foot=new THREE.Vector3(upper.x,eye.y,eye.z);
  // Remove only triangles bridging the two existing 25-unit neck rings.
  // Rigids on either side retain their original normals and stud lengths.
  function joint(mesh:THREE.Mesh,top:THREE.Vector3){
    const g=mesh.geometry.toNonIndexed();
    const {position,normal}=g.attributes;
    const keep:number[]=[];
    const v=new THREE.Vector3(),Y=new THREE.Vector3(0,1,0);
    for(let i=0;i<position.count;i+=3){
      const head=position.getY(i)>0;
      if((position.getY(i+1)>0)!==head||(position.getY(i+2)>0)!==head)continue;
      keep.push(i,i+1,i+2);
      const angle=head?yaw:Math.PI;
      for(let j=i;j<i+3;j++){
        v.fromBufferAttribute(position,j);
        v.y+=head?-pitch/2:pitch/2;
        v.applyAxisAngle(Y,angle).multiplyScalar(scale).add(head?top:foot);
        position.setXYZ(j,v.x,v.y,v.z);
        v.fromBufferAttribute(normal,j).applyAxisAngle(Y,angle);
        normal.setXYZ(j,v.x,v.y,v.z);
      }
    }
    g.setIndex(keep);
    return g.toNonIndexed();
  }
  // Straight shank between the existing horizontal neck rings. Shear the
  // open cylinder so the ends sit flush without tilting either ball stud.
  const links=[midX,-midX].map(dx=>{
    const top=upper.clone().add(new THREE.Vector3(dx,0,0));
    const [body,boot,stud,drive]=parts.map(mesh=>joint(mesh,top));
    const start=top.clone().add(new THREE.Vector3(0,-25*unit,0));
    const end=foot.clone().add(new THREE.Vector3(0,25*unit,0));
    const span=start.clone().sub(end);
    const center=start.clone().lerp(end,.5);
    const shear=new THREE.Matrix4().makeShear(0,0,span.x/span.y,span.z/span.y,0,0);
    const radius=6.08*unit;
    const shaft=new THREE.CylinderGeometry(radius,radius,span.y,80,1,true)
      .applyMatrix4(shear.setPosition(center)).deleteAttribute("uv").toNonIndexed();
    return mergeGeometries([mergeGeometries([body,stud,drive,shaft]),boot],true);
  });
  return {tube,mount,links};
}

// 501-003 / 5. On the V497 casting the link passes through the LOWER
// pair of ears (WM 427119, fig. 3), not the strut clamp screw above it.
// Values here are fits in the installed model, not Porsche dimensions.
function indexedRearLink(face:number):Finish[]{
  const upperAxis=linkEarAxis;
  const lowerAxis=new THREE.Vector3(-1,0,0);
  const upper=linkEar(face).addScaledVector(upperAxis,-62);
  // Use the same joint spacing on both sides. The bar is centred,
  // whereas the two wheel faces have slightly different offsets.
  const lower=new THREE.Vector3(face-177.557,sportDropFoot[1],sportDropFoot[2]);
  const metal:number[]=[],rubberBoots:number[]=[];
  const steps=64,angle=2*Math.PI/steps;
  const tri=(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,dst=metal)=>{
    dst.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
  };
  function join(a:THREE.Vector3[],b:THREE.Vector3[],dst=metal,open=false){
    for(let i=0;i<a.length;i++){
      if(open&&(i<4||i>=steps-4))continue;
      const j=(i+1)%a.length;
      if(!a[i].equals(a[j]))tri(a[i],a[j],b[i],dst);
      if(!b[i].equals(b[j]))tri(b[i],a[j],b[j],dst);
    }
  }
  function socket(origin:THREE.Vector3,end:THREE.Vector3,n:THREE.Vector3,top:boolean){
    const stem=end.clone().sub(origin).normalize();
    const x=stem.clone().projectOnPlane(n).normalize();
    const y=new THREE.Vector3().crossVectors(n,x);
    const z=new THREE.Vector3().crossVectors(stem,y);
    const circle=(t:number,r:number,style:"round"|"hex"|"torx"="round")=>
      Array.from({length:steps},(_,i)=>{
        const a=i*angle,sector=Math.PI/3;
        const k=style==="hex"?1/Math.cos(a-sector*Math.round(a/sector)):
          style==="torx"?1+.12*Math.cos(6*a):1;
        return origin.clone().addScaledVector(n,t)
          .addScaledVector(x,r*k*Math.cos(a)).addScaledVector(y,r*k*Math.sin(a));
      });
    let row=circle(-12.3,0);
    function extend(next:THREE.Vector3[],dst=metal,open=false){
      join(row,next,dst,open);row=next;
    }
    // Rolled closure and bearing housing. Leave a window in the cylindrical
    // wall for the neck so the forged rod has no internal end caps.
    for(const [t,r] of [[-12.3,6.8],[-13.4,8.2],[-13.4,10.5],[-12,12.5],
      [-10.4,13.9],[-8.2,14.6],[-6,14.8]])extend(circle(t,r));
    const windowRows=[row];
    for(let i=1;i<=8;i++){
      extend(circle(-6+1.5*i,14.8),metal,true);
      windowRows.push(row);
    }
    const neck:THREE.Vector3[]=[];
    for(let k=0;k<32;k++){
      const j=k<8?0:k<16?k-8:k<24?8:32-k;
      const i=k<8?k-4:k<16?4:k<24?20-k:-4;
      neck.push(windowRows[j][(i+steps)%steps]);
    }
    let previous=neck;
    for(const [t,r] of [[17.65,5.4],[21.3,4.52],[25,4.12]]){
      const ring=neck.map((_,i)=>{
        const a=i*Math.PI/16-Math.PI*.75;
        return origin.clone().addScaledVector(stem,t).addScaledVector(y,r*Math.cos(a))
          .addScaledVector(z,r*Math.sin(a));
      });
      join(previous,ring);previous=ring;
    }
    extend(circle(6.8,14.4));extend(circle(7.2,13.6));
    // The boots and the integral studs belong to the coupling rod; no
    // separate nuts or bolts. The upper stud follows the longitudinal through bore.
    const seat=top?23.70:lower.x-(sportDropFoot[0]-21.5+5.5)-.035;
    for(const [t,r] of [[7.35,13.8],[8,15.3],[9.4,15.3],[10.3,14.1],[11,13.7],
      [seat-6.6,11],[seat-5.6,8.5],[seat-5,8.5],[seat-4.85,7.65]])
      extend(circle(t,r),rubberBoots);
    extend(circle(seat-4.8,8.45,"hex"));
    extend(circle(seat-1.9,8.45,"hex"));
    extend(circle(seat-1.4,top?11.3:10.2));
    extend(circle(seat-.25,top?11.3:10.2));
    extend(circle(seat,top?10.95:9.85));
    // Keep the nominal stud envelopes even where the scanned carrier bore
    // is undersize. Do not shrink the shaft to hide a casting discrepancy.
    const radius=top?6:5,tip=top?115:45.5;
    extend(circle(seat,radius));extend(circle(tip-.9,radius));
    extend(circle(tip,radius-.9));
    for(const h of [tip,tip-.5,tip-4.6])extend(circle(h,top?2.73:2.2,"torx"));
    extend(circle(tip-4.6,0));
    return previous;
  }
  const a=socket(upper,lower,upperAxis,true),b=socket(lower,upper,lowerAxis,false);
  let start=0;
  for(let i=1;i<b.length;i++)if(a[0].distanceToSquared(b[i])<a[0].distanceToSquared(b[start]))start=i;
  join(a,b.map((_,i)=>b[(start+b.length-i)%b.length]));
  const surface=(coords:number[])=>toCreasedNormals(new THREE.BufferGeometry()
    .setAttribute("position",new THREE.Float32BufferAttribute(coords,3)),Math.PI/5);
  return [[[surface(metal)],steel],[[surface(rubberBoots)],rubber]];
}

// PET 501-003, WM 429019: rear-facing saddle, M8 pair on each side,
// single transverse M10 eye per arm. Only for the fitted 009/029 assembly.
// Section, pitch and rear envelope are model fits, not production dimensions.
// The current side casting has no matching pair of threaded holes.
function fittedStabilizerSeat(lift:number):XYZ{
  return [356,67+lift,-1578.6];
}

// Local pitch obtained from the rear surfaces of #5 at both feet and
// the rubber back. Keep the same transform for the two existing bolts.
function saddlePitch(g:Shape,y:number,z:number){
  return g.translate(0,-y,-z).rotateX(-2.84*Math.PI/180).translate(0,y,z);
}

function fittedStabilizer(right:boolean,lift:number,face:number,mount?:BarMount):Chassis{
  const [cx,cy,cz]=fittedStabilizerSeat(lift);
  const point=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
  const X=point(1,0,0),Y=point(0,1,0),Z=point(0,0,1);
  const at=mount?point(0,0,0):point(cx,cy,cz),ringSize=48;
  function place(g:Shape){
    if(!mount)return saddlePitch(g,cy,cz);
    const {unit}=mount;
    return placeBarMount(g.scale(unit,unit,unit),mount);
  }
  const row=(n:number,fn:(i:number)=>THREE.Vector3)=>Array.from({length:n},(_,i)=>fn(i));
  const xyz:number[]=[];
  const bridge=(a:THREE.Vector3[],b:THREE.Vector3[],skip=0)=>{
    for(let i=skip;i<a.length;i++){
      const j=(i+1)%a.length;
      for(const p of [a[i],a[j],b[j],b[j],b[i],a[i]])xyz.push(p.x,p.y,p.z);
    }
  };
  function finish(){
    const raw=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
    xyz.length=0;
    return toCreasedNormals(raw,Math.PI/4);
  }
  // Width and thickness stations run continuously into the forged eyes
  // and the two pierced tabs. No discs across the neck or overlapped caps.
  function rect(o:THREE.Vector3,h:THREE.Vector3,w:THREE.Vector3,a:number,b:number){
    return row(ringSize,i=>{
      const k=i%24,s=i<24?1:-1;
      return o.clone().addScaledVector(h,s*a*(k<16?1:1-(k-16)/4))
        .addScaledVector(w,s*b*(k<16?k/8-1:1));
    });
  }
  function eye(o:THREE.Vector3,h:THREE.Vector3,w:THREE.Vector3,a:number,b:number,reach:number,r:number){
    const t=h.clone().cross(w),base=rect(o,h,w,a,b);
    const center=o.clone().addScaledVector(t,reach);
    const rim=(x:number)=>row(64,i=>{
      const angle=(i-24)*Math.PI/32;
      const y=i<16?b*(i/8-1):i<24?b:i<56?b*Math.cos(angle):-b;
      const z=i<16?-reach:i<24?reach*(i-24)/8:i<56?b*Math.sin(angle):reach*(56-i)/8;
      return center.clone().addScaledVector(h,x).addScaledVector(w,y).addScaledVector(t,z);
    });
    const bore=(x:number,radius:number)=>row(64,i=>{
      const q=(i-24)*Math.PI/32;
      return center.clone().addScaledVector(h,x).addScaledVector(w,radius*Math.cos(q)).addScaledVector(t,radius*Math.sin(q));
    });
    const front=rim(a),back=rim(-a);
    let edge=front;
    for(const next of [bore(a,r+.65),bore(a-.65,r),bore(.65-a,r),bore(-a,r+.65),back]){
      bridge(edge,next);edge=next;
    }
    let wall=back;
    for(let i=1;i<=8;i++){
      const next=i===8?front:rim(-a+i*a/4);
      bridge(wall,next,16);wall=next;
    }
    return base;
  }

  // #3: pressed channel with raised edges, radiused returns and two
  // pierced ears. The assembly uses #1 drawing units; fallback uses mm.
  const gauge=mount?2.7:2,halfWidth=mount?15:11.7;
  const arch=mount?28.5:21.5,bend=mount?6:4;
  const earZ=mount?earFace+gauge:17.5,earY=mount?earPitchHalf:35,reach=mount?15:9;
  for(const s of [-1,1]){
    const tab=(y:number,z:number,ny:number,nz:number)=>{
      const normal=point(0,ny,s*nz);
      const section=rect(at.clone().add(point(0,s*y,z)),normal,X,gauge,halfWidth);
      // Twin stiffening beads on the outside, fading out before the feet.
      const rise=mount?3.2*(1-THREE.MathUtils.smoothstep(z,0,earZ-bend))
        :1.65*(1-THREE.MathUtils.smoothstep(z,0,13.5));
      for(let i=1;i<16;i++){
        const offset=Math.abs(Math.abs(i-8)-6);
        const bead=offset===0?1:offset===1 ? .65 : 0;
        section[(s<0?0:24)+i].addScaledVector(normal,-s*rise*bead);
      }
      return section;
    };
    let prev=tab(0,-arch,0,1);
    for(let i=1;i<=24;i++){
      const q=i*Math.PI/48,c=Math.cos(q),u=Math.sin(q);
      const next=tab(arch*u,-arch*c,-u,c);
      bridge(prev,next);prev=next;
    }
    for(let i=0;i<=10;i++){
      const q=i*Math.PI/20,c=Math.cos(q),u=Math.sin(q);
      const next=tab(arch+bend*(1-c),earZ-bend*(1-u),-c,u);
      bridge(prev,next);prev=next;
    }
    bridge(prev,eye(at.clone().add(point(0,s*(earY-reach),earZ)),point(0,0,s),X,
      gauge,halfWidth,reach,mount?6.35:4.45));
  }
  const strap=place(finish());

  // #2: through bore on the transverse bar, chamfered ends and two
  // retaining lips flanking the strap. The relief is on the rear face.
  if(mount){
    const ring=(x:number,r:number)=>row(128,i=>{
      const q=i*Math.PI/64,c=Math.cos(q),u=Math.sin(q);
      if(r<18)return point(x,r*c,r*u);
      const flat=Math.min(r/Math.max(Math.abs(c),1e-8),24.7/Math.max(u,1e-8),r+4);
      const relief=1.3*(1-THREE.MathUtils.smoothstep(Math.abs(c),.025,.09));
      const k=u>0?flat:r-relief;
      return point(x,k*c,k*u);
    });
    let prev=ring(-22,17.1);
    for(const [x,r] of [[-22,23.4],[-21.5,25.4],[-20,27.6],[-18.5,28.7],[-16.8,28.7],
      [-15.3,25.65],[15.3,25.65],[16.8,28.7],[18.5,28.7],[20,27.6],[21.5,25.4],
      [22,23.4],[22,17.1],[20.9,15.93],[-20.9,15.93],[-22,17.1]]){
      const next=ring(x,r);
      bridge(prev,next);prev=next;
    }
    return {"2_5013":[[[strap],steel]],"3_5013":[[[place(finish())],rubber]]};
  }

  // Legacy plate-mounted bearing when the PET bar is unavailable.
  const bushRing=(x:number,r:number,flat=false)=>row(128,i=>{
    const q=i*Math.PI/64,c=Math.cos(q),u=Math.sin(q);
    const k=flat&&u>0
      ? Math.min(r/Math.max(1e-9,Math.abs(c)),19.39/u,25.5/Math.sqrt(1+.26*c*c))
      : r;
    return at.clone().add(point(x,k*c,k*u));
  });
  let previous=bushRing(-18,11.8);
  for(const [x,r] of [[-18,19.8],[-17,21.7],[-15,22],[-13,21.7],[-11.8,19.46],
    [0,19.46],[11.8,19.46],[13,21.7],[15,22],[17,21.7],[18,19.8],[18,11.8],
    [17.2,11.05],[-17.2,11.05],[-18,11.8]]){
    const next=bushRing(x,r,r>16);
    bridge(previous,next);previous=next;
  }
  const bearing=saddlePitch(finish(),cy,cz);
  const components:Chassis={
    "2_5013":[[[strap],steel]],"3_5013":[[[bearing],rubber]]
  };
  components["1_5013"]=indexedRearLink(face);
  if(right)return components;

  // One swept section from centre through the locating bead and double
  // bend to the flattened eye. Retain the installed link axes at both ends.
  const radius=11,foot=sportDropFoot,ex=foot[0]-21.5;
  const round=(o:THREE.Vector3,t:THREE.Vector3,r:number)=>{
    const h=Y.clone().cross(t).normalize(),w=t.clone().cross(h).normalize();
    return row(ringSize,i=>{
      const q=(i-8)*Math.PI/24;
      return o.clone().addScaledVector(h,r*Math.cos(q)).addScaledVector(w,r*Math.sin(q));
    });
  };
  // Centre passes under the PDK case, behind its sump and above #8.
  // Both sides use the same curve, even where casing clearance differs.
  const mid=point(0,78,-1615);
  let last=round(mid,X,radius);
  const through=(next:THREE.Vector3[])=>{bridge(last,next);last=next;};
  const sweep=(points:THREE.Vector3[],steps:number)=>{
    const path=new THREE.CatmullRomCurve3(points);
    for(let i=1;i<=steps;i++)through(round(path.getPointAt(i/steps),path.getTangentAt(i/steps),radius));
  };
  sweep([mid,point(69,78,-1615),point(92,79,-1615),point(121,87.5,-1616),
    point(145,88.5,-1614),point(166,89,-1610),point(182,92,-1604),
    point(202,99,-1595),point(231,107,-1587),point(270,cy-11,cz),
    point(294,cy-10,cz),point(326,cy-1,cz),point(cx-25,cy,cz),point(cx-20,cy,cz)],54);
  for(const [dx,r] of [[18.4,11],[19.2,12.8],[20.4,14],[23.6,14],[24.8,12.8],[25.6,11],[39,11]])
    through(round(point(cx+dx,cy,cz),X,r));
  const axis=point(0,.57,.822).normalize(),across=axis.clone().cross(X);
  const lug=(distance:number)=>point(ex,foot[1],foot[2]).addScaledVector(axis,-distance);
  sweep([point(cx+39,cy,cz),point(424,cy,cz),point(441,cy-3,cz+3),
    point(452,cy-15,cz+12),point(459,cy-57,-1534),point(465,cy-69,-1514),
    point(477,cy-67,-1489),point(510,93,-1439),point(537,123,-1400),
    point(552,134,-1388),lug(30),lug(27)],76);
  for(let i=1;i<=4;i++){
    const o=lug(27-i*2.5);
    const flat=rect(o,X,across,5.5,13.5),s=THREE.MathUtils.smoothstep(i,0,4);
    through(round(o,axis,radius).map((p,j)=>p.lerp(flat[j],s)));
  }
  through(eye(lug(15),X,across,5.5,13.5,15,5.4));
  const half=xyz.length;
  for(let i=0;i<half;i+=9){
    for(const j of [i,i+6,i+3])xyz.push(-xyz[j],xyz[j+1],xyz[j+2]);
  }
  components["0_5013"]=[[[finish()],graphite]];
  return components;
}

function rearBar(x:number,spy:boolean,right:boolean,cradle=false,carrierX?:number,seatLift?:number,mount?:BarMount):Chassis {
  if(seatLift!==undefined&&carrierX!==undefined)return fittedStabilizer(right,seatLift,carrierX,mount);
  const r=spy?11:10;
  const bar:Shape[]=[];
  const low:XYZ=cradle?sportDropFoot:[622,156,-1356];
  const eye=cradle?low[0]-21.5:600;
  if(!right){
    const slope=spy ? .51 : cradle ? -.58 : .46,root=spy?-46:-24;
    const path:XYZ[]=cradle?[[0,78,-1545],[92,78,-1546],[150,74,-1543],[190,77.5,-1537],[228,88.5,-1535],
      [264,102,-1551],[291,103,-1559],[313,97,-1554],[337,93,-1545],[348,93,-1545],sportBarSeat,[380,93,-1545]]:
      [[0,72,-1549],[300,72,-1549],[374,72,-1549]];
    if(spy)path.push([473,72,-1549],[513,76,-1544],[544,88,-1520],[575,110,-1464]);
    else if(cradle)path.push([383,93,-1545],[395.71,94.8,-1542.53],[407.3,89.99,-1535.1],[418.93,78.16,-1514.27],
      [434.37,64.89,-1480.82],[458.07,60.35,-1456.1],[480.51,60.24,-1437.87],[501.58,74.83,-1415.96],
      [508.15,95.94,-1388.68],[533.11,136.58,-1393.97],[554.93,158.47,-1397.22]);
    else path.push([410,72,-1549],[441,77,-1537],[474,88,-1498],[501,91,-1486],
      [552,96,-1471],[580,113,-1441]);
    path.push(cradle&&!spy?[584.06,177.55,-1388.29]:[597,156+(root-20)*Math.sin(slope),-1356+(root-20)*Math.cos(slope)],
      [600,156+root*Math.sin(slope),-1356+root*Math.cos(slope)]);
    const mirror=path.slice(1).reverse().map(([x,y,z]):XYZ=>[-x,y,z]);
    const tube=pipe([...mirror,...path],r);
    if(cradle&&!spy){
      const {position,normal}=tube.attributes;
      const stride=tube.parameters.radialSegments+1;
      const center=new THREE.Vector3(),offset=new THREE.Vector3();
      for(let i=0;i<position.count;i+=stride){
        center.fromBufferAttribute(position,i).add(offset.fromBufferAttribute(position,i+(stride-1)/2)).multiplyScalar(.5);
        const x=Math.abs(center.x),step=THREE.MathUtils.smoothstep;
        const bend=step(x,394,405)*(1-step(x,414,456));
        const rise=1.63*step(x,411,494.4)*
          (1-step(center.y,74,95))+.32*bend;
        const lift=step(x,392,414)*(1-step(x,463,485));
        if(!rise&&!lift)continue;
        for(let j=i;j<i+stride;j++){
          offset.fromBufferAttribute(normal,j).multiplyScalar(rise);
          position.setXYZ(j,position.getX(j)+offset.x,position.getY(j)+offset.y+lift,position.getZ(j)+offset.z);
        }
      }
    }
    const endAngle=cradle&&!spy ? -.23 : slope;
    if(cradle&&!spy)for(const side of [-1,1])shapeBarEnd(tube,side,eye,endAngle,root);
    bar.push(tube);
    if(cradle&&!spy){
      bar.push(barShoulder(-1),barShoulder(1));
      for(const side of [-1,1])bar.push(uprightSweep([
        [-side*123,523,-1391,5,5],[-side*125,528,-1392,9,8],[-side*128,534,-1394,12,11],
        [-side*131,541,-1396,13,13],[-side*137,548,-1397,15,15],[-side*146,555,-1399,17,17],
        [-side*156,561,-1401,17,16],[-side*162,566,-1401,11,9]
      ]).rotateZ(-side*Math.PI/2));
    }
    const last=spy?24:0;
    const end=outline([[root-5,-8],[-last-11,-13],[last+6,-13],[last+13,-7],
      [last+13,7],[last+6,13],[-last-11,13],[root-5,8]],6);
    for(const u of spy?[-24,0,24]:[0])end.holes.push(new THREE.Path().absarc(u,0,6.5,0,2*Math.PI,true));
    for(const s of [-1,1]){
      const [,y,z]=cradle?sportBarSeat:barSeat,lip=s*(cradle?382:372);
      bar.push(cast(end,11,1,8).rotateY(-Math.PI/2).rotateX(-endAngle).translate(s*eye,low[1],low[2]),
        axisTube([lip,y,z],[lip+s,y,z],[[-5,r],[-4,r+2],[-2,r+3],[2,r+3],[4,r+2],[5,r]]));
    }
  }
  if(cradle&&carrierX!==undefined)return {
    "0_5013":[[bar,graphite]],"1_5013":indexedRearLink(carrierX),
    "2_5013":[[rearClamp(true),steel]],"3_5013":[[[eyeX(...sportBarSeat,17,r,24)],rubber]]
  };
  const high:XYZ=cradle?sportDropHead:[x-strutInset-38,rearY+134,rearZ-(spy?49:dropLugZ)];
  const stud=cradle?high[0]+53:x-strutInset+19;
  const length=new THREE.Vector3(...high).distanceTo(new THREE.Vector3(...low));
  const head=([a,b,c]:XYZ,dir:number)=>axisTube([a,b,c],[a+dir,b,c],
    [[-11,0],[-11,10],[-10,13],[-8,14.5],[2,14.5],[4,15],[6,14],[7,11],[7,0]]);
  const link=[axisTube(low,high,[[11,0],[11,8],[15,6],[21,4.5],[length-21,4.5],
    [length-15,6],[length-11,8],[length-11,0]]),head(low,-1),head(high,1),
    between(high,[stud,high[1],high[2]],5.9),between(low,[eye-16,low[1],low[2]],5),
    eyeX(stud-3,high[1],high[2],10,6,8),eyeX(eye-13,low[1],low[2],9,5,7)];
  const seal=([a,b,c]:XYZ,dir:number)=>axisTube([a,b,c],[a+dir,b,c],
    [[6,6],[6,13],[8,15.5],[11,15.5],[14,12],[16,9],[16,6]]);
  const boots=[seal(high,1),seal(low,-1)];
  if(cradle){
    const [a,b,c]=high;
    boots.push(eyeX(a-9,b,c,15,8,6));
    link.push(eyeX(a-12,b,c,9,4,4));
  }
  return {"0_5013":[[bar,graphite]],"1_5013":[[link,steel],[boots,rubber]],
    "2_5013":[[rearClamp(cradle),steel]],"3_5013":[[[cradle?eyeX(...sportBarSeat,17,r,24):eyeX(...barSeat,21,r,38)],rubber]]};
}

function rearSpringPan(right:boolean){
  const pan=new THREE.Shape().absarc(0,0,50,0,2*Math.PI,false);
  pan.holes.push(new THREE.Path().absarc(0,0,29,0,2*Math.PI,true));
  for(let i=0;i<3;i++){
    const a=.6+i*2*Math.PI/3;
    pan.holes.push(new THREE.Path().absarc(36*Math.cos(a),36*Math.sin(a),4.1,0,2*Math.PI,true));
  }
  const dish=cast(pan,3,.65,16).rotateX(Math.PI/2).translate(0,103.5,0);
  const throat=axisTube([0,0,0],[0,1,0],[[92,24],[93,25],[98,26],[101,28],[102,31],[104,31],
    [105,29],[104,27],[102,25],[99,24]]);
  const lip=axisTube([0,0,0],[0,1,0],[[102,49],[102,50],[104,51],[111,52],[112,51],[111,50],[105,49]]);
  const web=outline([[24,89],[29,95],[43,102],[24,102]],2);
  const parts=[dish,throat,lip];
  for(let i=0;i<3;i++)parts.push(cast(web,3.5,.7).rotateY(i*2*Math.PI/3-.45));
  const tilt=new THREE.Matrix4().makeShear(0,0,0,0,0,right ? -.05 : .05);
  return parts.map(g=>g.applyMatrix4(tilt));
}

function rearCentringRing(){
  const flange=new THREE.Shape(),step=2*Math.PI/3;
  const radius=49.6,cut=9.2,edge=Math.asin(cut/radius);
  for(let i=0;i<3;i++){
    const a=i*step,b=a+step;
    flange.absarc(0,0,radius,a+edge,b-edge,false);
    flange.absarc(44*Math.cos(b),44*Math.sin(b),cut,b-Math.PI/2,b-3*Math.PI/2,true);
  }
  flange.closePath();
  flange.holes.push(new THREE.Path().absarc(0,0,26.6,0,2*Math.PI,true));
  const plate=cast(flange,3,.35,12).rotateX(Math.PI/2).translate(0,242.5,0);
  const sleeve=axisTube([0,0,0],[0,1,0],[
    [233,26.8],[233,28.3],[233.7,29],[239.8,29],[240.6,29.4],[241,30.2],[241,26.25],[233.6,26.25]
  ]);
  return [plate,sleeve];
}

// WM 4X00IN: nominal vertical travel relative to 477, not wheel displacement.
// The existing 475 upper seat is the fitted reference. Project the difference
// onto the strut, keeping the lower housing and wheel carrier clamped together.
const rearDropMm = {"477":0,"475":10,"X73":20} as const;

function rearSpring(x:number,right:boolean,spy:boolean,pasm:boolean,lift:number,pr:ReturnType<typeof suspensionPr>,carrierX?:number):Chassis {
  const origin=new THREE.Vector3(x-strutInset,rearY+121,rearZ-9);
  const axis=new THREE.Vector3(-12,46,-3).normalize();
  const travel=spy||pr==="029"?0:(rearDropMm["475"]-rearDropMm[pr])/axis.y;
  origin.addScaledVector(axis,lift);
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const turn=(profile:Pair[])=>axisTube([0,0,0],[0,1,0],profile);
  const barrel:Pair[]=spy?[[47,25.7],[49,24]]:[[43,25.7],[46,27],[50,29.5],[53,30],[70,30],[74,28],[78,24]];
  const tab=outline([[24,17],[31,17],[34,22],[34,38],[31,44],[24,44]],2);
  const tip=-22-(spy||pr==="029"?0:lift);
  const damper:Shape[]=[turn([[tip,0],[tip,20],[tip+1,24],[tip+3,25.7],...barrel,
    [91,24],[92,25.5],[97,25.5],[99,24],[131,24],[131,10],[129,0]]),
    cast(tab,3,.55),...rearSpringPan(right)];
  const stem:Shape[]=[turn([[129,10],[129,24],[131,25],[136,25],[138,23],[138,16],[137,15],[137,10]]),
    turn([[131,0],[131,10],[139,10],[140,9],[261+travel,9],[264+travel,7],[303+travel,7],[304+travel,0]])];
  if(pasm)stem.push(bush(0,52,0,31,27,5),between([0,301+travel,0],[0,311+travel,0],6));
  const wire=spy?6.3:pasm?6:5.8;
  const turns=spy?4.25:4.75;
  const coilPoints:THREE.Vector3[]=[];
  for(let i=0;i<=240;i++){
    const t=i/240,a=(right?-1:1)*t*Math.PI*2*turns;
    const y=105+wire+(121+travel-2*wire)*(t-.35*Math.sin(t*Math.PI*2)/(2*Math.PI));
    const radius=41+3.5*Math.sin(t*Math.PI)-1.5*t;
    coilPoints.push(new THREE.Vector3(radius*Math.cos(a),y,radius*Math.sin(a)));
  }
  const coil=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints),240,wire,12);
  const section=(a:number,b:number)=>new THREE.BufferGeometry().setAttribute("position",coil.attributes.position)
    .setAttribute("normal",coil.attributes.normal).setAttribute("uv",coil.attributes.uv)
    .setIndex(Array.from(coil.index!.array.slice(a*72,b*72))).toNonIndexed();
  const windings=[section(0,60),section(65,68),section(73,240)];
  for(const j of [0,240]){
    const a=coilPoints[j],b=coilPoints[j?239:1];
    windings.push(between(a.toArray(),a.clone().lerp(b,.15).toArray(),wire));
  }
  const folds:Pair[]=[[123,24.2],[123,27]];
  for(let i=0;i<7;i++)folds.push([125+i*9,30],[128+i*9,30],[132+i*9,26]);
  const boot=turn([...folds,[190,25],[213,25],[218,22],[224,22],[224,20],[217,20],[211,23],[137,23],[136,24.2]]);
  const stop=turn([[171,9],[171,15],[181,20],[190,17],[194,20],[199,20],[203,17],[206,20],
    [217,20],[222,17],[231,16],[231,9]]);
  const top:Shape[]=[turn([[244,12],[244,40],[247,53],[252,55],[255,54],[255,31],[261,26],[280,26],[285,21],[285,12]])];
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3,c=44*Math.cos(a),s=44*Math.sin(a);
    top.push(between([c,250,s],[c,273,s],4),bush(c,256,s,8,4,3));
  }
  const nut=outline(Array.from({length:6},(_,i)=>[12*Math.cos(i*Math.PI/3),12*Math.sin(i*Math.PI/3)]),1);
  nut.holes.push(new THREE.Path().absarc(0,0,7.5,0,2*Math.PI,true));
  const stack:Chassis={
    "0_502":[[windings,graphite],[[section(60,65)],spy?0x92346e:pasm?0xc83e2c:0x676867],
      [[section(68,73)],spy?0xf19caf:pasm?0x87bce5:0xeec832]],
    "1_502":[[[boot],rubber]],
    "3_502":[[top,alloy],[[bush(0,267,0,12,9,36)],rubber]],
    "4_502":[[damper,graphite],[stem,steel]],
    "5_502":[[rearCentringRing(),iron]],
    "6_502":[[[turn([[216,28],[216,32],[226,35],[226,47],[222,48],[222,49],[233,49],[236,40],[236,29],[233,28]])],rubber]],
    "7_502":[[[stop],0xb39773]],
    "8_502":[[[bush(0,287,0,19,7,4),cast(nut,12,.5).rotateX(Math.PI/2).translate(0,295,0)],steel]]
  };
  // Top mount, centring ring, upper spring seat, bump stop and retained hardware.
  for(const key of ["3_502","5_502","6_502","7_502","8_502"])
    for(const [parts] of stack[key])for(const g of parts)g.translate(0,travel,0);
  return placeRearStrut(stack,origin,rotation,tip,carrierX);
}

// Fit the validated 186/020–021 channel to the four carrier seats and the forward pad.
// Keep its cross-section; the rise starts beyond the four coplanar seats.
function seatDiagonal(g: THREE.BufferGeometry, right: boolean) {
  const sign = right ? -1 : 1;
  const [x0,z0] = railSeats[0], [x3,z3] = railSeats[3];
  const axis = new THREE.Vector2(x3-x0,z3-z0).normalize();
  const normal = new THREE.Vector2(axis.y,-axis.x);
  const span = new THREE.Vector2(diagonalEnd[0]-x0,diagonalEnd[1]-z0);
  const donor = new THREE.Vector2(233.5,481.67).normalize();
  const length = new THREE.Vector2(406.475,712.475).dot(donor);
  const run = span.dot(axis), overhang = 16;
  const sweep = span.dot(normal) - (406.475*donor.y - 712.475*donor.x);
  const p = g.getAttribute("position");
  for (let i=0; i<p.count; i++) {
    const x = sign*p.getX(i)*1000-186.08, z = p.getZ(i)*1000+1545.11;
    const t = (x*donor.x + z*donor.y)/length;
    const along = t*(run+2*overhang)-overhang;
    const bend = THREE.MathUtils.smoothstep(along, 435, run - overhang);
    const across = x*donor.y - z*donor.x + bend*sweep;
    p.setXYZ(i, sign*(x0+axis.x*along+normal.x*across)*.001,
      p.getY(i)+(.042-.094581)+.02255*bend, (z0+axis.y*along+normal.y*across)*.001);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

function bindDiagonal(mesh: THREE.Mesh, right: boolean) {
  let body: THREE.Object3D | null = null;
  let source: THREE.Mesh | undefined;
  let installed: THREE.BufferGeometry | undefined;
  return (root: THREE.Object3D) => {
    if (root !== body) {
      body = root;
      const part = root.getObjectByName(axleBrace(!right));
      source = part instanceof THREE.Mesh && part.userData.axleBrace ? part : undefined;
      installed = undefined;
    }
    if (!source || installed === mesh.geometry) return;
    source.updateWorldMatrix(true, false);
    mesh.updateWorldMatrix(true, false);
    const local = mesh.matrixWorld.clone().invert();
    const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld);
    if (source.matrixWorld.determinant() < 0) reverseWinding(geometry);
    seatDiagonal(geometry, right);
    geometry.applyMatrix4(local);
    if (local.determinant() < 0) reverseWinding(geometry);
    geometry.clearGroups();
    geometry.addGroup(0, geometry.index!.count, 0);
    mesh.geometry.dispose();
    mesh.geometry = installed = geometry;
  };
}

function prepareRearSuspension(root:THREE.Object3D,initial:FrontFit,fittedCarrier:boolean,
  buildSupports:(lift:number)=>RearSupports,radius?:THREE.Object3D,toe?:Shape[][],lowerSource?:THREE.Object3D,stabilizer?:THREE.Object3D){
  let assembly:ReturnType<typeof stabilizerAssembly>;
  const canLink=fittedCarrier&&lowerSource&&
    ["PART_007_1","PART_007_2","PART_007_3"].every(name=>radius?.getObjectByName(name) instanceof THREE.Mesh);
  let lift:number|undefined;
  let supports:RearSupports={};
  const nodes:{key:string,right:boolean,mesh:THREE.Mesh,basis:THREE.Matrix4}[]=[];
  for(const [name,{key,right,count}] of chassisIndex){
    const mesh=root.getObjectByName(name);
    if(!(mesh instanceof THREE.Mesh)||mesh.geometry.attributes.position.count!==count)return;
    nodes.push({key,right,mesh,basis:mesh.matrixWorld.clone()});
  }
  const add=(name:string,parts:Finish[],right=false)=>{
    const mesh=new THREE.Mesh();
    mesh.name=name;
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    const basis=mesh.matrixWorld.clone();
    installRear(mesh,parts,right,basis);
    return {mesh,basis,right};
  };
  add(parkingControl,parkingHousing());
  const controller=add(suspensionControl,suspensionHousing()).mesh;
  let {manual,active}=mountStyle(initial);
  const pdkParts=Object.entries(pdkSelector()).map(([key,parts])=>add(pdkShift+key,parts).mesh);
  for(const mesh of pdkParts)mesh.visible=!manual;
  const manualParts=[add(shiftCables,manualCables()).mesh,add(shiftStand,cableStand()).mesh,
    add(shiftCarrier+"15",shiftCableCarrier(true)).mesh,add(shiftCarrier+"16",shiftCableCarrier(false)).mesh,
    ...Object.entries({...externalShift(),...cabinShift()}).map(([key,parts])=>add(shiftLink+key,parts).mesh),
    add(clutchSlave,slaveCylinder()).mesh,
    ...Object.entries(clutchLines()).map(([key,parts])=>add(clutchLinePrefix+key,parts).mesh)];
  for(const mesh of manualParts)mesh.visible=manual;
  const levels=[false,true].map(right=>{
    const side=right?"R":"L";
    const sender=add(rearLevel+side,rearLevelSender(right||!manual),right);
    const bracket=add(rearLevel+"Bracket"+side,[[rearLevelSupport(),steel]],right);
    return {sender,bracket};
  });
  const drivetrain=[false,true].map(right=>{
    const side=right?"R":"L";
    const bracket=add(transPrefix+"Bracket"+side,transmissionBracket(right,manual),right);
    const mount=add(transPrefix+"Mount"+side,hydraulicMount(active,manual?mountDatum:pdkSeat),right);
    const spacers=[true,false].map(upper=>{
      const name=transPrefix+(upper?"SpacerTop":"SpacerBottom")+side;
      const {mesh}=add(name,transmissionSpacer(right,upper),right);
      mesh.visible=manual;
      return mesh;
    });
    return {bracket,mount,spacers,right};
  });
  for(const [key,group] of Object.entries(engineSupports()))add(enginePrefix+key,group);
  add(rearBrace,[[rearBracePlate(),graphite]]);
  const hardware=[false,true].map(right=>{
    const suffix=right?"R":"L";
    const guide=add(rearGuide+suffix,[[rearAirGuide(),0x2b2e30]],right);
    const bolts=add(rearClampBolts+suffix,[[rearClampHardware(false),steel]],right);
    return {guide,bolts};
  });
  const diagonals = nodes.filter(n => n.key === "4_5011").map(({mesh,right,basis}) => {
    const syncBody=bindDiagonal(mesh,right);
    return (moved:boolean,body?:THREE.Object3D|null)=>{
      const brace=supports.diagonal;
      if(moved){
        if(brace)installIndexedRear(mesh,brace,right,basis,[steel]);
        else installRear(mesh,[[supportRail(),steel]],right,basis);
      }
      if(!brace&&body)syncBody(body);
    };
  });
  let prior:string|undefined,positioned=false,profile=false,levelFitted=false;
  return (fit:FrontFit, body?:THREE.Object3D|null)=>{
    const spy=fit.version==="spyder",pasm=fit.pasm&&!spy;
    const nextLift=spy?0:rearSupportLift(fit);
    const moved=lift!==nextLift;
    if(moved){
      lift=nextLift;
      supports=spy?{}:buildSupports(nextLift);
    }
    for(const sync of diagonals)sync(moved,body);
    controller.visible=rearSuspensionVisible(controller.name,fit);
    for(const mesh of pdkParts)mesh.visible=!spy;
    for(const mesh of manualParts)mesh.visible=spy;
    for(const {sender,bracket} of levels){
      sender.mesh.visible=rearSuspensionVisible(sender.mesh.name,fit);
      bracket.mesh.visible=rearSuspensionVisible(bracket.mesh.name,fit);
    }
    const next=mountStyle(fit),cradle=sportRearFit(fit);
    if(spy!==manual||next.active!==active||cradle!==profile){
      for(const {bracket,mount,spacers,right} of drivetrain){
        installRear(mount.mesh,hydraulicMount(next.active,spy?mountDatum:pdkSeat,cradle),right,mount.basis);
        if(spy!==manual||cradle!==profile){
          installRear(bracket.mesh,transmissionBracket(right,spy),right,bracket.basis);
          for(const mesh of spacers)mesh.visible=spy;
        }
      }
      manual=spy;
      active=next.active;
    }
    const aligned=fit.version==="boxster"&&fit.blade==="009";
    const pr=suspensionPr(fit);
    const tune=spy?"spyder":pr;
    if(!moved&&prior===tune&&aligned===positioned&&cradle===profile)return;
    const {plate,vee:fittedVee,crossmember:fittedBeam,sideMember:fittedSide}=supports;
    const seatLift=cradle&&fittedSide&&fittedCarrier?nextLift:undefined;
    if(moved)assembly=undefined;
    if(seatLift!==undefined&&stabilizer&&!assembly)assembly=stabilizerAssembly(stabilizer,seatLift);
    const barSet=seatLift!==undefined?assembly:undefined;
    const fitted=cradle&&canLink&&fittedSide?rearWishboneFit(nextLift):undefined;
    const lower=cradle?lowerArmGeometry(lowerSource,fitted):undefined;
    const frame=!prior||spy!==(prior==="spyder")||aligned!==positioned||cradle!==profile||(moved&&(!!fitted||seatLift!==undefined));
    const linked=lower?fitted:undefined;
    const levelArm=fittedBeam&&linked;
    for(const {sender} of levels){
      if(levelArm&&(moved||!levelFitted))
        installRear(sender.mesh,fittedLevelSender(nextLift,levelArm),sender.right,sender.basis);
      else if(!levelArm&&(levelFitted||(!sender.right&&(!prior||spy!==(prior==="spyder")))))
        installRear(sender.mesh,rearLevelSender(sender.right||!spy),sender.right,sender.basis);
    }
    levelFitted=!!levelArm;
    for(const {guide,bolts} of hardware){
      if(aligned!==positioned||cradle!==profile||(moved&&linked)){
        const vanes=rearAirGuide(!!linked);
        if(linked)for(const g of vanes)g.applyMatrix4(linked.guide);
        installRear(guide.mesh,[[vanes,0x2b2e30]],guide.right,
          aligned?radiusArmBasis(guide.basis,guide.right):guide.basis);
      }
      if(frame){
        const fasteners=rearClampHardware(spy,barSet?.mount);
        if(!barSet&&seatLift!==undefined){
          const [x,y,z]=fittedStabilizerSeat(seatLift);
          // Keep the existing M8 pair rigid; seat its washer on the rear face.
          for(const g of fasteners)saddlePitch(g.translate(x-clampX,y-(clampLow+clampHigh)/2,z+15.45+1524),y,z);
        }
        installRear(bolts.mesh,[[fasteners,steel]],bolts.right,bolts.basis);
      }
    }
    const sides=[false,true].map(right=>{
      const x=rearFace(right,spy);
      const carrierX=fittedCarrier&&!spy?x:undefined;
      return {...(frame?{...rearLinks(x,cradle,right,!spy,aligned,radius,toe,!!lower,!!fittedSide,linked),...rearBar(x,spy,right,cradle,carrierX,seatLift,barSet?.mount),...(!right&&rearFrame(cradle,!spy,!!fittedVee,!!fittedBeam))}:{}),
        ...(cradle?rearCoilover(right,carrierX):rearSpring(x,right,spy,pasm,aligned?28:0,pr,carrierX))} as Chassis;
    });
    for(const {key,right,mesh,basis} of nodes){
      if(barSet&&(key==="0_5013"||key==="1_5013")){
        if(frame){
          if(key==="0_5013")installIndexedRear(mesh,barSet.tube,false,basis,[graphite]);
          else installIndexedRear(mesh,barSet.links[Number(right)],right,basis,[steel,rubber]);
        }
        continue;
      }
      if(key==="5_5011"&&fittedSide){
        if(moved)installIndexedRear(mesh,fittedSide,right,basis,[alloy]);
        continue;
      }
      if(key==="2_5011"&&fittedBeam){
        if(moved)installIndexedRear(mesh,fittedBeam,false,basis,[alloy]);
        continue;
      }
      if(key==="3_5011"&&fittedVee){
        if(moved)installIndexedRear(mesh,fittedVee,false,basis,[steel]);
        continue;
      }
      if(key==="0_5011"){
        if(moved){
          if(plate)installIndexedRear(mesh,plate,false,basis,[steel]);
          else installRear(mesh,[[supportPlate(),steel]],false,basis);
        }
        continue;
      }
      const group=sides[Number(right)][key];
      if(!group)continue;
      if(cradle&&key==="9_5011"&&lower){
        installIndexedRear(mesh,lower,right,basis,[alloy,steel,rubber]);
        continue;
      }
      const swing=aligned&&(key==="6_5011"||key==="8_5011");
      installRear(mesh,group,right,swing?radiusArmBasis(basis,right):basis);
    }
    profile=cradle;
    positioned=aligned;
    prior=tune;
  };
}

// Preserve the approved indexed casting. The generic procedural installer expands
// triangles before welding and is unsuitable for this dense imported mesh.
function installIndexedRear(mesh:THREE.Mesh,source:Shape,right:boolean,basis:THREE.Matrix4,colors:number[],carrierX?:number){
  const local=basis.clone().invert().multiply(new THREE.Matrix4().makeScale(right?-.001:.001,.001,.001));
  if(carrierX!==undefined)local.multiply(new THREE.Matrix4().makeTranslation(carrierX,rearY,rearZ));
  const geometry=source.clone().applyMatrix4(local);
  // The axle material array needs a group for both WebGL rendering and raycasting.
  if(!geometry.groups.length)geometry.addGroup(0,geometry.index?.count ?? geometry.attributes.position.count,0);
  if(local.determinant()<0)reverseWinding(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  mesh.geometry.dispose();
  mesh.geometry=geometry;
  if(!mesh.userData.frontAxle)mesh.material=colors.map(()=>new THREE.MeshStandardMaterial());
  mesh.userData.preserveGarageMaterial=true;
  mesh.userData.frontAxle=true;
  mesh.userData.serviceColors=colors;
  if(carrierX!==undefined)mesh.userData.rearCarrierSource="V497";
}

export function prepareRearRunning(root:THREE.Object3D,drive:boolean,fit:FrontFit,carrier?:THREE.BufferGeometry,radius?:THREE.Object3D,toe?:THREE.Object3D,lower?:THREE.Object3D,plate?:THREE.Object3D,diagonal?:THREE.Object3D,vee?:THREE.Object3D,crossmember?:THREE.Object3D,sideMember?:THREE.Object3D,stabilizer?:THREE.Object3D){
  const ids=drive?driveIds:hubIds;
  const counts=drive?[5128,2189,4360,2930,1963,1901,2231,3006]:[17755,4321,903,705,982];
  root.updateWorldMatrix(true,true);
  const pairs=[true,false].map(left=>ids.map(id=>{
    const name=rearName(id,left,drive);
    const mesh=root.getObjectByName(name);
    if(typeof id==="number")return mesh;
    const added=new THREE.Mesh();
    added.name=name;
    return added;
  }));
  if(!pairs.every(side=>side.every((m,i)=>m instanceof THREE.Mesh&&
    (i>=counts.length||m.geometry.attributes.position.count===counts[i]))))return;
  const fitSuspension=drive?undefined:prepareRearSuspension(root,fit,!!carrier,
    lift=>rearPlateGeometry(lift,plate,diagonal,vee,crossmember,sideMember),radius,carrier?toeParts(toe):undefined,lower,stabilizer);
  const fitBrakes=drive?undefined:prepareRearBrakes(root);
  const sides=pairs.map(side=>side.map(m=>{
    const mesh=m as THREE.Mesh;
    if(!mesh.parent){
      root.add(mesh);
      mesh.updateWorldMatrix(true,false);
    }
    return {mesh,basis:mesh.matrixWorld.clone()};
  }));
  let last:string|undefined;
  const update=(next:FrontFit, body?:THREE.Object3D|null)=>{
    const spy=next.version==="spyder";
    fitSuspension?.(next,body);
    fitBrakes?.(next);
    const profile=!drive&&sportRearFit(next);
    const spec=profile?"009-coil":spy?"981SP":drive&&rearBrakeSpec(next)==="008"?"008":"009";
    if(spec===last)return;
    sides.forEach((side,i)=>{
      const x=rearFace(i===1,spy);
      const parts=drive?rearHalfshaft(x,i===0,spec==="008",spy):rearUpright(x,spy,i===1,profile,!!carrier&&!spy);
      side.forEach(({mesh,basis},j)=>{
        if(!drive&&!spy&&carrier&&j===0){
          installIndexedRear(mesh,carrier,i===1,basis,[0xb6b8b7],x);
          return;
        }
        if(!drive&&j===0)delete mesh.userData.rearCarrierSource;
        const group=parts[j];
        installRear(mesh,group,i===1,basis);
      });
    });
    last=spec;
  };
  update(fit);
  return update;
}
