import { reverseWinding, brakeTube, rotorGeometry, wheelEnd, deck, axisTube, between, bush, cast, install, outline } from "./front-axle-981";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ModelOemLink, XrayMeshEntry } from "../api";
import type { FrontFit } from "./exterior-981";
import { axleBrace, rearParts } from "./rear-981";

const tip="Exterior__other__718__GEO_Chassis_SUB8";
export const sharedRear = [
  { id: "pm-fuel", replaced: [tip, "Exterior__other__尾排"],
    meshes: [2,3,4,5,7,8].map(i => "tripo_part_" + i + "_205") },
  { id: "pm-suspension", replaced: [axleBrace(true), axleBrace(false), "Exterior__other__981__axlePlate"],
    meshes: ["tripo_part_4_5011", "tripo_part_4_R_5011", "tripo_part_0_5011"] },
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

// PET 202-000 #1, tripo_part_6: a common cross tube with two clamped
// sockets and two short risers. Locate the sockets on the silencer stubs.
function tipCollector(oval: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, tone = .33) {
    g.scale(.001, .001, .001);
    g.deleteAttribute("uv");
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(tone), 3));
    parts.push(g.index ? g : mergeVertices(g));
  }
  add(axisTube([0,173,-1903], [76,171,-1903], [
    [-78,25],[-78,28],[-75,29],[-70,29],[-66,27.5],[66,27.5],[70,29],[75,29],[78,28],[78,25]
  ]));
  // Folded saddle spanning the roots of both risers, visible on the donor.
  const saddle = outline([[-18,0],[-4,0],[3,5],[7,9],[27,9],[30,12],[30,22],
    [27,22],[27,13],[5,13],[-5,4],[-18,4]], 1.5);
  add(cast(saddle, 84, .6).rotateY(Math.PI / 2).translate(0,195,-1921), .29);
  for (const side of [-1,1]) {
    const h = side > 0 ? 171 : 175;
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

export function syncExhaustTip(body:THREE.Object3D,layer:THREE.Object3D){
  const donor=body.getObjectByName(tip),mesh=layer.getObjectByName("tripo_part_4_205");
  if(!(donor instanceof THREE.Mesh)||!(mesh instanceof THREE.Mesh))return;
  if(!donor.geometry.attributes.color||!donor.geometry.index)return;
  if(mesh.userData.tipSource!==donor.geometry.uuid){
    donor.updateWorldMatrix(true,false);
    mesh.updateWorldMatrix(true,false);
    const shell=donor.geometry.clone().applyMatrix4(donor.matrixWorld);
    shell.computeBoundingBox();
    const oval=shell.boundingBox!.max.y-shell.boundingBox!.min.y<.085;
    const geometry=mergeGeometries([shell, ...tipCollector(oval)]);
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
const driveIds=[0,10,12,2,3,4,5,6,"pads","small","ring"] as const;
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
      case 1:return row(5,"后轮毂","991.341.605.03","9P1407615");
      case 2:return row(2,"后轮角接触球轴承","982.507.625.A");
      case 4:return row(6,"后轮毂螺母",spy?"WHT.007.021":"999.084.135.02","99908413502","M22×1.5",spy?"501-005":"501-000");
      case 5:return row(3,"后轮轴承罩盖","986.331.661.20");
      case "disc":return row(1,"后制动盘",spy?(left?"981.352.403.00":"981.352.404.00"):"987.352.401.01","","−450","603-000");
      case "seats":return row(2,"后制动盘埋头螺栓",spy?"N.104.560.04":"900.269.047.03","","","603-000");
      case "bolts":return row(4,"后轮罩盖螺栓","999.217.042.03","","M8×35");
      case "speed":return row(spy?6:7,"后轮速传感器","991.606.407.01");
      case "screw":return row(spy?7:8,"后轮速传感器固定螺钉","900.067.117.04");
    }
    return;
  }
  const gts=fit.version==="boxster-sport"&&fit.inlet==="011";
  const base=!spy&&!gts&&fit.blade==="008",known=base||spy||gts||fit.blade==="009";
  const model=(a:string,b:string)=>known?(base?a:b):"";
  switch(id){
    case 0:return row(spy?10:16,"半轴内防尘罩",model("987.332.955.00","997.332.955.00"),"98733295500");
    case 10:return row(spy?4:14,"外防尘罩大卡箍","996.332.957.00","99633229300");
    case 12:return row(2,"半轴连接螺栓","999.510.047.01","98133202402","M10×46.5");
    case 2:return row(4,"内防尘罩大卡箍",model("","996.332.957.00"),"98733295500",base?"随内防尘罩提供":"");
    case 3:return row(spy?11:13,"半轴外防尘罩","996.332.293.00","99633229300");
    case 4:return row(spy?8:11,"半轴锁紧盖",model("987.332.267.00","997.332.267.00"),"98733295500");
    case 5:return row(1,"摆动半轴",spy?(left?"981.332.024.10":"981.332.024.30"):model("","981.332.024.64"),
      left?"98133202402":"98133202422",spy?"PR 480":base?"008/250：981.332.024.51 或 981.332.024.82":known?"PR 009/250":"待选 008/009");
    case 6:return row(spy?9:12,"半轴等速万向节",model("986.332.030.00","991.332.030.00"),"98633203000");
    case "pads":return row(3,"半轴螺栓垫板",spy?"9P1.501.375":model("986.332.191.00","991.332.191.00"));
    case "small":return row(spy?12:5,"半轴防尘罩小卡箍","996.332.257.00","",spy?"内外侧":"图位 5 内侧、15 外侧");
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

function rearStrutSocket(){
  const origin=new THREE.Vector3(-strutInset,121,-9);
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),
    new THREE.Vector3(-12,46,-3).normalize());
  const parts:Shape[]=[];
  const collar=(outer:number,y:number,h:number)=>{
    const a=.114;
    const section=new THREE.Shape().absarc(0,0,outer,a,2*Math.PI-a,false);
    section.absarc(0,0,27.1,2*Math.PI-a,a,true).closePath();
    return cast(section,h,1.1,23).rotateX(Math.PI/2).translate(0,y,0);
  };
  parts.push(collar(33,11,49),collar(35,38,8),collar(35,-16,8));
  for(const s of [-1,1]){
    const ear=outline([[25,4],[41,8],[48,15],[48,29],[43,35],[25,40]],7);
    ear.holes.push(new THREE.Path().absarc(36,23,7,0,2*Math.PI,true));
    parts.push(cast(ear,16,1.1,9).translate(0,0,s*11.5));
  }
  for(const g of parts)g.applyQuaternion(rotation).translate(...origin.toArray());
  for(const s of [-1,1]){
    const lug=outline([[31,108],[45,117],[59,126],[60,141],[50,147],[31,152]],7);
    lug.holes.push(new THREE.Path().absarc(49,134,7,0,2*Math.PI,true));
    parts.push(cast(lug,13,1,9).rotateY(Math.PI/2).translate(-strutInset-3+s*9,0,0));
  }
  return parts;
}

function rearCarrier(){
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
    uprightSweep([[-60,-28,-42,17,23],[-63,-37,-58,22,32],[-67,-48,-78,22,33],
      [-68,-56,-99,21,26],[-68,-62,-123,19,21],[-66,-65,-143,17,18],
      [-62,-65,-158,17,17],[-62,-66,-165,17,16]],true),
    web(-63,33,[[150,-49],[164,-50],[179,-49],[193,-54],[195,-70],[189,-80],[171,-84],[150,-81]],[[178,-66,8]],10),
    eyeX(-63,-66,-178,17,8,38),
    uprightSweep([[-47,-21,-62,4,4],[-48,-35,-84,4,4],[-50,-47,-108,4,4],
      [-51,-53,-131,4,4],[-50,-55,-151,4,4],[-49,-54,-171,4,4]],true),
    ...rearStrutSocket(),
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

function rearWheelEnd(x:number){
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
  const retainer=outline([[-49,0],[-48,-19],[-45,-44],[-37,-46],[37,-46],[45,-44],
    [48,-19],[49,0],[48,19],[45,44],[37,46],[-37,46],[-45,44],[-48,19]],9);
  const aperture=new THREE.Path().absarc(0,0,40.1,-1.13,1.13,false);
  aperture.absarc(0,0,40.1,Math.PI-1.13,Math.PI+1.13,false).closePath();
  retainer.holes.push(aperture);
  for(const u of [-39,39])for(const v of [-38,38])
    retainer.holes.push(new THREE.Path().absarc(u,v,5,0,2*Math.PI,true));
  const cover=[cast(retainer,4,.6,14).rotateY(Math.PI/2).translate(x-29,rearY,rearZ)];
  const encoder=axisTube([x,rearY,rearZ],[x+1,rearY,rearZ],
    [[-73,27.4],[-73,28.5],[-72.65,29],[-72.65,33.1],[-73,33.5],[-73,35.1],[-71.1,35.1],[-71.1,27.4]]);
  return {hub,fastener,cover,bolts,race:[[bearing,steel],[[seals[1]],rubber],[[encoder],0x56382e]] as Finish[]};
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

function rearUpright(x:number,spy:boolean,right:boolean):RunningGroup {
  const {disc,fasteners}=rearRotor(x,spy,right);
  const {hub,race,fastener,cover,bolts}=rearWheelEnd(x);
  const casting=rearCarrier();
  const sensor=[between([-86,31,0],[-86,66,0],4.8),between([-86,31,0],[-73,31,0],3.2),
    deck([[-94,-27],[-78,-27],[-78,7],[-94,7]],65,4,[[-86,-20,3.2]],5,.5),
    between([-86,67,0],[-103,82,9],7,9),boxAt(-107,85,11,17,15,18)];
  const screw=[between([-86,51,-20],[-86,67,-20],3),between([-86,67,-20],[-86,72,-20],5)];
  for(const g of [...casting,...sensor,...screw])g.translate(x,rearY,rearZ);
  return [[[casting,0xb6b8b7]],[[hub,steel]],race,[[fastener,iron]],[[cover,steel]],
    [[bolts,iron]],[[sensor,rubber]],[[screw,steel]],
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

function driveBoot(a:XYZ,b:XYZ,start:number){
  const dir=Math.sign(b[0]-a[0]);
  const axis=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
  const bend=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(dir,0,0),axis);
  const q=new THREE.Quaternion(),v=new THREE.Vector3();
  const section=(profile:Pair[])=>{
    const points=profile.map(([d,r]):Pair=>[dir*(start+d),r]);
    const g=axisTube([0,0,0],[1,0,0],dir>0?points:points.reverse());
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      q.identity().slerp(bend,THREE.MathUtils.smoothstep(dir*v.x-start,12,66));
      v.applyQuaternion(q);
      p.setXYZ(i,v.x,v.y,v.z);
    }
    g.computeVertexNormals();
    return g.translate(...a);
  };
  const wall:Pair[]=[[0,33],[0,36],[1,36.8],[3,36.8],[3.5,35.6],[10.5,35.6],[11,36.8],[13,36.8],[15,34]];
  for(let i=0;i<3;i++){
    const d=16+i*17,r=36-i*5;
    wall.push([d,r-9],[d+2,r-10],[d+6,r-1],[d+8,r],[d+10,r-.4],[d+12,r-2],[d+15,r-10]);
  }
  wall.push([67,17.6],[68,17.6],[68.5,16.4],[75.5,16.4],[76,17.6],[78,17.6],[79,16],[79,14],[65,14],
    [49,19],[32,24],[15,25],[13,33]);
  const band=(d:number,r:number)=>section([[d,r],[d,r+.7],[d+.35,r+.9],[d+6.15,r+.9],[d+6.5,r+.7],[d+6.5,r]]);
  return [section(wall),band(3.75,35.6),band(68.75,16.4)];
}

function driveStub(outer:XYZ){
  const profile:Pair[]=[[-36,24],[-36,32],[-35,33],[-23,33],[-21,34],[-19,39],[-17,42],[-14,44],
    [-10,44],[-9,43],[-5,43],[-3,45],[12,45],[16,44],[21,41],[29,33],[34,27],[39,25],
    [51,25],[52,24],[52,13.8],[77,13.8],[79,13],[141,13],[142,13.7],[151,13.7],[153,10.2]];
  for(let i=0;i<14;i++){
    const d=153+1.5*i;
    profile.push([d+.55,11],[d+.9,11],[d+1.5,10.2]);
  }
  profile.push([175,10.2],[176,9],[176,4],[172,2],[169,0],[8,0],[8,20],[-15,23]);
  const teeth=new THREE.Shape();
  for(let i=0;i<30;i++){
    for(const [t,r] of [[0,13],[.22,13.85],[.57,13.85],[.79,13]]){
      const a=(i+t)*Math.PI/15;
      const u=r*Math.cos(a),v=r*Math.sin(a);
      if(!i&&!t)teeth.moveTo(u,v);else teeth.lineTo(u,v);
    }
  }
  teeth.holes.push(new THREE.Path().absarc(0,0,12.7,0,2*Math.PI,true));
  return [axisTube(outer,[outer[0]+1,outer[1],outer[2]],profile),
    cast(teeth,62,.08,16).rotateY(Math.PI/2).translate(outer[0]+110,outer[1],outer[2])];
}

function rearHalfshaft(x:number,left:boolean,base:boolean,spy:boolean):RunningGroup {
  // Local +X is mirrored by installRear for the vehicle's right side.
  // The PDK short flange meets the inboard cap 20 mm inside the CV centre.
  const inner:XYZ=!left&&!spy ? [267.2+20,193.275,-1305.9] : [(left?125.7:127.1)+47,181,-1346];
  const outer:XYZ=[x-125,rearY,rearZ];
  const length=new THREE.Vector3(...outer).distanceTo(new THREE.Vector3(...inner));
  const pitch=base?43:47,rim=base?50:53.5,hole=base?5.5:5.25,start=base?41:45;
  const tau=2*Math.PI;
  const lathe=(p:Pair[])=>axisTube(inner,[inner[0]+1,inner[1],inner[2]],p);
  const bore=(s:THREE.Shape,u:number,v:number,r:number)=>s.holes.push(new THREE.Path().absarc(u,v,r,0,tau,true));
  const plate=(s:THREE.Shape,d:number,w:number,edge:number)=>cast(s,w,edge,9)
    .rotateY(Math.PI/2).translate(inner[0]+d,inner[1],inner[2]);
  const flange=(d:number,w:number,r:number,edge:number)=>{
    const s=new THREE.Shape();
    for(let i=0;i<4;i++)s.absarc(0,0,rim-edge,i*tau/4,(i+1)*tau/4,false);
    const center=new THREE.Path();
    for(let i=4;i>0;i--)center.absarc(0,0,r+edge,i*tau/4,(i-1)*tau/4,true);
    s.holes.push(center);
    for(let i=0;i<6;i++)bore(s,pitch*Math.cos(i*tau/6),pitch*Math.sin(i*tau/6),hole+edge);
    return plate(s,d,w,edge);
  };
  const lip=pitch-3;
  const press=(profile:Pair[])=>{
    const g=lathe(profile),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)-inner[1],z=p.getZ(i)-inner[2],r=Math.hypot(y,z);
      const channel=Math.pow(Math.cos(3*Math.atan2(y,-z)),6);
      const f=1-Math.max(0,r-33)*channel*.83/Math.max(r,1);
      p.setXYZ(i,p.getX(i),inner[1]+y*f,inner[2]+z*f);
    }
    g.computeVertexNormals();
    return g;
  };
  const cap=[flange(-19,2,31,.25),press([[-47,0],[-47,24],[-46,28],[-43,31],[-37,32],
    [-29,lip-3],[-24,lip],[-20,lip],[-20,lip-2],[-23,lip-2],[-28,lip-5],[-36,30],[-42,29],[-45,24],[-45,0]])];
  const cup=[flange(19,2,31,.25),press([[20,lip-2],[20,lip],[24,lip],[29,lip-3],
    [start-6,34],[start-3,33],[start+13,33],[start+13,31],[start-4,31],[start-7,32],[28,lip-5],[23,lip-2]])];
  const joint:Shape[]=[flange(0,36,pitch-10,.45),lathe([[-18,14],[-18,18],[-14,21],[13,21],[18,18],[18,14]])];
  const ball=(pitch-31)/2,race=21+ball;
  const cage:Pair[]=[[-16,race-1],[-16,race+1],[-13,race+2],[13,race+2],[16,race+1],[16,race-1],[13,race],[-13,race]];
  joint.push(lathe(cage));
  const bolts:Shape[]=[],pads:Shape[]=[];
  for(let i=0;i<6;i++){
    const a=i*tau/6,u=pitch*Math.cos(a),v=pitch*Math.sin(a),t=a+tau/12;
    const head:XYZ=[inner[0]+23,inner[1]+v,inner[2]-u];
    bolts.push(axisTube(head,[head[0]+1,head[1],head[2]],
      [[-46.5,0],[-46.5,4.9],[0,4.9],[0,8],[8,8],[9,7],[9,4],[4,4],[4,0]]));
    joint.push(new THREE.SphereGeometry(ball,16,10)
      .translate(inner[0],inner[1]+race*Math.sin(t),inner[2]-race*Math.cos(t)));
    if(i%2)continue;
    const pad=new THREE.Shape().absarc(0,0,pitch+7.7,0,tau/6,false);
    pad.absarc(pitch/2,pitch*Math.sin(tau/6),7.7,tau/6,tau/6+Math.PI,false);
    pad.absarc(0,0,pitch-7.7,tau/6,0,true);
    pad.absarc(pitch,0,7.7,Math.PI,tau,false);
    bore(pad,pitch,0,5.65);
    bore(pad,pitch/2,pitch*Math.sin(tau/6),5.65);
    pads.push(cast(pad,3,.25,6).rotateZ(a).rotateY(Math.PI/2).translate(inner[0]+21.5,inner[1],inner[2]));
  }
  const clip=new THREE.Shape().absarc(0,0,16.8,.32,Math.PI,false).absarc(0,0,16.8,Math.PI,tau-.32,false);
  clip.lineTo(18,-5).lineTo(18,-1.2).lineTo(14,-1.2).absarc(0,0,14,-.086,-Math.PI,true).absarc(0,0,14,-Math.PI,.086,true);
  clip.lineTo(18,1.2).lineTo(18,5).closePath();
  for(const v of [-3.1,3.1])bore(clip,16,v,1);
  const shaft=axisTube(inner,outer,[[-22,6],[-22,13],[-21,14],[start+79,14],[start+87,15.7],
    [length-113,15.7],[length-105,14],[length,14],[length,6]]);
  const [inBoot,inBand,inSmall]=driveBoot(inner,outer,start),[outBoot,outBand,outSmall]=driveBoot(outer,inner,23);
  return [[[cup,steel],[[inBoot],rubber]],[[[outBand],steel]],[[bolts,steel]],[[[inBand],steel]],[[[outBoot],rubber]],
    [[cap,iron]],[[[shaft],graphite],[driveStub(outer),steel]],[[joint,iron]],[[pads,steel]],
    [[[inSmall,outSmall],steel]],[[[plate(clip,-18.75,1.5,.08)],steel]]];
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
  const spy=fit.version==="spyder",pr=spy?"X73":fit.pasm?"475":"029";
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
      if(!fit.pasm)return row(1,"后稳定杆","981.333.703.11","029");
      const spec=rearBrakeSpec(fit);
      const suffix=spec==="009"?"10":spec==="008"?"12":null;
      return row(1,"后稳定杆","","475 · 219：981.333.703.11；220："+(suffix?"981.333.703."+suffix:"待核对 008 / 009"));
    }
    case "1_5013":return row(5,side+"后稳定杆连接杆",right?"997.343.070.04":"997.343.069.04");
    case "2_5013":return row(3,side+"后稳定杆卡圈","996.333.777.01");
    case "3_5013":return row(2,side+"后稳定杆支撑座",spy?"997.333.792.90":"996.333.792.27");
    case "0_502":return row(spy?10:6,side+"后螺旋弹簧 · "+pr,spy?"981.333.980.09":fit.pasm?"981.333.531.08":"981.333.531.17");
    case "1_502":return row(spy?9:7,side+"后减振器防尘罩","981.333.505.00");
    case "3_502":return row(spy?4:2,side+"后减振器顶座","981.333.059.01");
    case "4_502":return row(1,side+"后减振器 · "+pr,spy?"981.333.980.17":fit.pasm?"981.333.045.18":"981.333.041.13");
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

function supportPlate(){
  const half:Pair[]=[[34,-1660],[55,-1654],[74,-1632],[179,-1500],[207,-1455],
    [250,-1363],[248,-1354],[180,-1324],[169,-1257],[207,-1253],
    [195,-1154],[182,-1123],[164,-1113],[145,-1116],[38,-1211],[17,-1225]];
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
    const shoulder:Pair[]=[[246,-1358],[230,-1333],[201,-1310],[187,-1282],[189,-1267],
      [207,-1250],[162,-1250],[174,-1331]];
    parts.push(deck(shoulder.map(([x,z])=>[s*x,z]),48,7,[],8,1.35));
    draw([[s*43,-1290],[s*104,-1346],[s*140,-1346],[s*166,-1321],[s*144,-1212],
      [s*116,-1206],[s*44,-1267]],25,.14,.16,9);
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

function rearVee(){
  const strip=deck([[-390,-1635],[-340,-1635],[-62,-1594],[62,-1594],[340,-1635],[390,-1635],
    [390,-1607],[340,-1607],[62,-1566],[-62,-1566],[-340,-1607],[-390,-1607]],50,8,
    [[-374,-1621,5.4],[-34,-1580,5.4],[34,-1580,5.4],[374,-1621,5.4]],10,1);
  const p=strip.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=THREE.MathUtils.clamp((Math.abs(p.getX(i))-62)/278,0,1);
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
function armPoint(z:number):Pair{
  const t=THREE.MathUtils.clamp((z-rearZ)/(forkEye[2]-rearZ),0,1);
  return [THREE.MathUtils.lerp(forkSeat[0],forkEye[0],t),THREE.MathUtils.lerp(forkSeat[1],forkEye[1],t)];
}

function armHeight(d:number){
  return 24-13*d/(forkEye[2]-rearZ);
}

function radiusArm():Finish[]{
  const [x,y,z]=forkSeat,[ex,ey,ez]=forkEye;
  const length=ez-z;
  const stations:Pair[]=[[45,15],[112,13],[251,11],[392,10],[length-21,13]];
  const web=stations.map(([d]):Pair=>[d,armHeight(d)-1.5]);
  const spine=pierced([...web,...web.map(([d,h]):Pair=>[d,-h]).reverse()],
    [[[61,-12],[119,-9],[119,9],[61,12]]],9,9,1).rotateY(-Math.PI/2);
  const castings:Shape[]=[spine];
  for(const s of [-1,1]){
    const flange=stations.map(([d,w]):Pair=>[w,d]);
    const lip=deck([...flange,...flange.map(([w,d]):Pair=>[-w,d]).reverse()],0,4.8,[],4,1);
    const p=lip.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+s*(armHeight(p.getZ(i))-2.4));
    castings.push(lip);
  }
  for(const g of castings){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const depth=z+p.getZ(i),[cx,cy]=armPoint(depth);
      p.setXYZ(i,p.getX(i)+cx,p.getY(i)+cy,depth);
    }
    g.computeVertexNormals();
  }
  for(const s of [-1,1]){
    const ear=deck([[x-21,z+62],[x-16,z+13],[x-16,z-8],[x-9,z-16],[x+9,z-16],
      [x+16,z-8],[x+16,z+11],[x+9,z+62]],y+s*22,8,[[x,z,7.35]],10,1.05);
    const p=ear.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=THREE.MathUtils.smoothstep(p.getZ(i)-z,35,62);
      p.setY(i,p.getY(i)-u*(7+s*1.5));
    }
    ear.computeVertexNormals();
    castings.push(ear);
  }
  castings.push(bush(ex,ey-4.5,ez,24,15,25),bush(ex,ey+12,ez,16.5,15,8));
  const pin=[between([x,y-26,z],[x,y+26,z],6.9),bush(ex,ey,ez,9,6,41)];
  return [[castings,alloy],[[bush(ex,ey,ez,15,9,32)],rubber],[pin,steel]];
}

// 501-001 #1: the slotted sill sits on the front plate seam. Only the ears rise to the side members.
const beamEar:XYZ=[299,285,-1186];
function rearCrossmember(){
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
    lid.holes.push(outline([[s*3,-8],[s*84,-8],[s*84,8],[s*3,8]],9));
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

function rearFrame():Chassis {
  return {"0_5011":[[supportPlate(),steel]],"2_5011":[[rearCrossmember(),alloy]],"3_5011":[[rearVee(),steel]]};
}

function lowerCasting(hx:number,casting:Shape[],pins:Shape[],seals:Shape[]):Finish[]{
  const [cx,y,z]=forkSeat;
  const web=deck([[392,z-17],[464,z-28],[560,z-41],[cx+10,z-45],[hx-11,z-31],[hx+16,z-20],
    [hx+23,z-9],[hx+23,z+9],[hx+13,z+24],[cx+8,z+45],[561,z+41],[462,z+28],[392,z+17]],y,10,
    [[cx,z,22],[hx,z,16],[cx-51,z,7.5],[471,z,4.6]],14,1.6);
  const ribs=[web];
  for(const s of [-1,1]){
    const edge=(path:Pair[],h:number)=>deck(path.map(([a,b])=>[a,z+s*b]),y,h,[],5,1.1);
    ribs.push(edge([[393,13],[470,24],[561,37],[cx+9,40],[hx-9,26],[hx+12,17],
      [hx+15,22],[hx-9,31],[cx+10,45],[560,42],[470,29],[393,18]],22),
      edge([[412,8],[489,13],[cx-13,28],[cx-16,32],[487,18],[412,12]],18),
      edge([[cx+15,27],[hx-10,14],[hx-10,19],[cx+19,31]],19));
  }
  for(const g of ribs){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=THREE.MathUtils.smoothstep(p.getX(i),392,cx-45);
      p.setY(i,p.getY(i)+(129-y)*(1-t)+(119-y)*THREE.MathUtils.smoothstep(p.getX(i),cx+32,hx));
    }
    g.computeVertexNormals();
  }
  casting.push(...ribs,bush(cx,y,z,32,22,33),bush(hx,119,z,21,10,22),
    between([hx,114,z],[hx,171,z],8),between([hx,164,z],[hx,174,z],11));
  seals.push(bush(cx,y,z,22,10,30),bush(hx,127,z,15,8,7));
  pins.push(bush(cx,y,z,10,7,36));
  return [[casting,alloy],[pins,steel],[seals,rubber]];
}

function toeLinkWeb(end:XYZ){
  const [x,y,z]=end,length=x-377;
  const web=outline([[14,-16],[36,-9],[length-30,-8],[length-15,-12],[length,-15],
    [length,15],[length-15,12],[length-30,8],[36,9],[14,16]],10);
  const rails=[cast(web,7,1.3)];
  for(const s of [-1,1]){
    const ledge=outline([[14,s*11],[38,s*6],[length-32,s*5],[length-12,s*9],[length,s*11],
      [length,s*15],[length-13,s*13],[length-32,s*9],[38,s*10],[14,s*16]],6);
    rails.push(cast(ledge,19,1.4));
  }
  const axis=new THREE.Matrix4().makeShear((y-161)/length,(z+1445)/length,0,0,0,0).setPosition(377,161,-1445);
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
    Stand:[[seat,steel]],Adjuster:[[adjust,graphite],[[neck,eye],iron]]};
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

function hydraulicMount(active:boolean):Finish[]{
  const [x,y,z]=mountDatum;
  const lathe=(profile:Pair[])=>axisTube(mountDatum,[x,y+1,z],profile);
  const shell:Shape[]=[lathe(active?
    [[-24,0],[-24,26],[-22,38],[-20,44],[-17,46],[18,46],[19,48],[31,48],[31,0]]:
    [[-24,0],[-24,22],[-23,35],[-20,45],[-17,48],[8,48],[10,51],[21,51],[21,0]])];
  const cap=lathe(active?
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
    trim.push(lathe([[40,0],[40,42],[44,42],[48,37],[51,31],[51,0]]));
    dark.push(lathe([[41,41],[41,43],[44,43],[44,41]]));
  }
  return [[shell,alloy],[trim,steel],[dark,rubber]];
}

function bracketDatum(right:boolean,manual:boolean){
  const [x,y,z]=mountDatum;
  return {inner:manual?127:right?135:140,top:y-(right?4:1),bottom:y-(right?134:116),x,y:y-46,z};
}

function transmissionBracket(right:boolean,manual:boolean):Finish[]{
  const {x,y,z,inner,top,bottom}=bracketDatum(right,manual);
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
  const parts=[cast(web,4,.65,6).translate(0,0,face),
    bush(x,y,z,14,6.35,28),
    deck([[x-20,z-13],[x+7,z-13],[x+12,z-8],[x+12,z+8],[x+7,z+13],[x-20,z+13]],y,18,[[x,z,6.35]],3,.7,12)];
  const edge=(pts:Pair[],depth=18)=>cast(outline(pts,3),depth,.7).translate(0,0,face-direction*(depth/2-1));
  parts.push(edge([[inner,top+14],[inner+39,top+12],[x-34,y+20],[x-9,y+16],[x-10,y+12],
    [x-34,y+16],[inner+39,top+8],[inner,top+10]]),
    edge([[inner,bottom-12],[inner+35,bottom-12],[inner+43,bottom+17],[x-53,y-21],
      [x-27,y-16],[x-10,y-15],[x-10,y-11],[x-33,y-12],[x-55,y-17],
      [inner+39,bottom+20],[inner+31,bottom-8],[inner,bottom-8]],8));
  if(!right)parts.push(edge([[inner+55,y+6],[x-26,y+6],[x-23,y+1],[x-27,y-4],[inner+55,y-4],[inner+52,y+1]],7));
  const height=manual?6:5;
  const plate=mountFace([[-19,bottom-13],[18,bottom-13],[18,top+14],[-19,top+14],
    [-19,top-12],[-8,top-26],[-6,bottom+24],[-19,bottom+11]],
    inner+height/2,height,[[0,top,5.35],[0,bottom,5.35]],5,.65,12);
  parts.push(plate.translate(0,0,z));
  return [[parts,graphite]];
}

function transmissionSpacer(right:boolean,upper:boolean):Finish[]{
  const {inner,top,bottom,z}=bracketDatum(right,true);
  return [[[eyeX(inner+16,upper?top:bottom,z,10.2,5.1,20)],steel]];
}

function rearSideMember(){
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
  const parts:Shape[]=[...rearClampSeat(),...gearboxSeats(),
    cast(sole,12,.85).rotateX(Math.PI/2).translate(0,72,0),
    rib(224,-1411,315,-1475,174),rib(238,-1373,316,-1416,132),
    rib(195,-1169,316,-1269,157),rib(292,-1236,316,-1257,135),rib(324,-1164,326,-1220,151),
    wall([[1207,76],[1208,122],[1225,167],[1264,173],[1280,140],[1308,106],[1360,101],
      [1392,106],[1418,107],[1480,108],[1503,109],[1501,76],[1418,70],[1383,81],
      [1320,81],[1282,69]],319,12,11,
      [[1221,94],[1226,138],[1258,145],[1262,105],[1255,91]]),
    wall([[1261,77],[1292,96],[1354,95],[1406,102],[1430,77],[1389,77],[1330,79],[1280,71]],343,6),
    wall([[1210,154],[1215,253],[1220,298],[1250,298],[1264,244],[1281,186],
      [1328,102],[1276,116],[1258,165]],316,10,13),
    wall([[1213,138],[1211,252],[1219,299],[1227,299],[1224,240],[1236,184],[1225,139]],327,28,7),
    wall([[1247,300],[1256,300],[1270,242],[1289,180],[1333,101],[1322,99],[1274,174],[1257,237]],329,32),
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
    wall([[1222,166],[1231,171],[1236,227],[1235,276],[1226,258]],329,23,5),
    wall([[1287,100],[1314,102],[1323,98],[1298,79],[1284,77]],331,21,5),
    wall([[1460,239],[1499,192],[1497,298],[1479,301]],360,8)];
  for(const [x,z] of bosses){
    const base=z===plateSeat[1]?50:46;
    parts.push(bush(x,(base+68)/2,z,15,5.8,68-base));
  }
  const [ex,ey,ez]=beamEar;
  parts.push(bush(ex,ey,ez-29,15,5.6,20,true),
    cast(outline([[ex+9,ey-11],[317,ey-31],[319,ey+9],[ex+9,ey+11]],4),12,.7)
      .translate(0,0,ez-31));
  for(const z of [-1236,-1466])parts.push(bush(335,304,z,z===-1236?21:23,6.2,27));
  return parts;
}

function pivotEar(x:number,y:number,z:number,rise:number){
  const body=outline([[307,76],[331,76],[347,y-31],[x+15,y-21],[x+23,y-10],
    [x+22,y+19],[x+3,y+27],[354,y+30],[337,y+rise],[309,y+37]],10);
  body.holes.push(outline([[x-12,y-7],[x+12,y-7],[x+12,y+7],[x-12,y+7]],7));
  return cast(body,9,1.1,3).translate(0,0,z);
}

function rearLinks(x:number):Chassis {
  const side=rearSideMember();
  const pins:Shape[]=[],elastomer:Shape[]=[];
  const pivot=(cx:number,y:number,z:number,r:number,rise:number)=>{
    const parts=[bush(cx,y,z,r,r-4,43,true)];
    for(const s of [-1,1])side.push(pivotEar(cx,y,z+s*26,rise));
    elastomer.push(bush(cx,y,z,r-4,10,42,true));
    pins.push(bush(cx,y,z,10,6,51,true),between([cx,y,z-34],[cx,y,z+34],5.9));
    return parts;
  };
  const lower=pivot(378,129,-1242,25,52);
  const lowerParts=lowerCasting(x-89,lower,pins.splice(0),elastomer.splice(0));
  const tx=x-63,ty=rearY-66,tz=rearZ-178;
  const track=[...pivot(377,161,-1445,21,38),...toeLinkWeb([tx-41,ty,tz]),
    eyeX(tx-41,ty,tz,17,6,25),
    between([tx-43,ty,tz],[tx+27,ty,tz],7.8),eyeX(tx+24,ty,tz,12,7,9)];
  elastomer.push(eyeX(tx-24,ty,tz,14,8,10));
  return {"5_5011":[[side,alloy]],
    "6_5011":radiusArm(),
    "7_5011":[[track,alloy],[pins,steel],[elastomer,rubber]],
    "8_5011":[[[deck([[530,-747],[562,-747],[563,-713],[530,-713]],71,6,[[547,-733,6.5]],4,.7),
      boxAt(530,65,-733,4,17,32),boxAt(563,65,-733,4,17,32)],iron]],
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
  const option=manual?"X73 · 140":pasm?(active?"475 · 140":"475"):"029 · 140";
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

function rearAirGuide(){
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
function rearClamp(){
  const ears=outline([[-18,27],[18,27],[18,117],[-18,117]],9);
  const parts:Shape[]=[eyeX(clampX,72,-1549,25,21,35)];
  for(const y of [clampLow,clampHigh]){
    ears.holes.push(new THREE.Path().absarc(0,y,5,0,2*Math.PI,true));
  }
  parts.push(cast(ears,6,.6,9).translate(clampX,0,-1521));
  for(const s of [-1,1])parts.push(between([clampX+s*11,72,-1522],[clampX+s*11,72,-1530],6));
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

function rearClampHardware(spy:boolean){
  const parts:Shape[]=[];
  for(const y of [clampLow,clampHigh]){
    const z=y===clampLow&&spy?-1528:-1524;
    parts.push(between([clampX,y,z],[clampX,y,z+45],3.9),
      bush(clampX,y,z-1,8.2,3.7,2,true),
      new THREE.CylinderGeometry(7.5,7.5,6,6).rotateX(Math.PI/2).translate(clampX,y,z-5));
  }
  return parts;
}

function rearBar(x:number,spy:boolean,right:boolean):Chassis {
  const r=spy?11:10;
  const bar:Shape[]=[];
  if(!right){
    const slope=spy ? .51 : .46,root=spy?-46:-24;
    const path:XYZ[]=[[0,72,-1549],[300,72,-1549],[374,72,-1549]];
    if(spy)path.push([473,72,-1549],[513,76,-1544],[544,88,-1520],[575,110,-1464]);
    else path.push([410,72,-1549],[441,77,-1537],[474,88,-1498],[501,91,-1486],
      [552,96,-1471],[580,113,-1441]);
    path.push([597,156+(root-20)*Math.sin(slope),-1356+(root-20)*Math.cos(slope)],
      [600,156+root*Math.sin(slope),-1356+root*Math.cos(slope)]);
    const mirror=path.slice(1).reverse().map(([x,y,z]):XYZ=>[-x,y,z]);
    bar.push(pipe([...mirror,...path],r));
    const last=spy?24:0;
    const end=outline([[root-5,-8],[-last-11,-13],[last+6,-13],[last+13,-7],
      [last+13,7],[last+6,13],[-last-11,13],[root-5,8]],6);
    for(const u of spy?[-24,0,24]:[0])end.holes.push(new THREE.Path().absarc(u,0,6.5,0,2*Math.PI,true));
    for(const s of [-1,1]){
      bar.push(cast(end,11,1,8).rotateY(-Math.PI/2).rotateX(-slope).translate(s*600,156,-1356),
        axisTube([s*372,72,-1549],[s*373,72,-1549],[[-5,r],[-4,r+2],[-2,r+3],[2,r+3],[4,r+2],[5,r]]));
    }
  }
  const high:XYZ=[x-strutInset-38,rearY+134,rearZ-49],low:XYZ=[622,156,-1356];
  const length=new THREE.Vector3(...high).distanceTo(new THREE.Vector3(...low));
  const head=([a,b,c]:XYZ,dir:number)=>axisTube([a,b,c],[a+dir,b,c],
    [[-11,0],[-11,10],[-10,13],[-8,14.5],[2,14.5],[4,15],[6,14],[7,11],[7,0]]);
  const link=[axisTube(low,high,[[11,0],[11,8],[15,6],[21,4.5],[length-21,4.5],
    [length-15,6],[length-11,8],[length-11,0]]),head(low,-1),head(high,1),
    between(high,[x-strutInset+19,high[1],high[2]],5.9),between(low,[584,low[1],low[2]],5),
    eyeX(x-strutInset+16,high[1],high[2],10,6,8),eyeX(587,156,-1356,9,5,7)];
  const seal=([a,b,c]:XYZ,dir:number)=>axisTube([a,b,c],[a+dir,b,c],
    [[6,6],[6,13],[8,15.5],[11,15.5],[14,12],[16,9],[16,6]]);
  return {"0_5013":[[bar,graphite]],"1_5013":[[link,steel],[[seal(high,1),seal(low,-1)],rubber]],
    "2_5013":[[rearClamp(),steel]],"3_5013":[[[eyeX(335,72,-1549,21,r,38)],rubber]]};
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

function rearSpring(x:number,right:boolean,spy:boolean,pasm:boolean):Chassis {
  const origin=new THREE.Vector3(x-strutInset,rearY+121,rearZ-9);
  const axis=new THREE.Vector3(-12,46,-3).normalize();
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const turn=(profile:Pair[])=>axisTube([0,0,0],[0,1,0],profile);
  const barrel:Pair[]=spy?[[47,25.7],[49,24]]:[[43,25.7],[46,27],[50,29.5],[53,30],[70,30],[74,28],[78,24]];
  const tab=outline([[24,17],[31,17],[34,22],[34,38],[31,44],[24,44]],2);
  const damper:Shape[]=[turn([[-22,0],[-22,20],[-21,24],[-19,25.7],...barrel,
    [91,24],[92,25.5],[97,25.5],[99,24],[131,24],[131,10],[129,0]]),
    cast(tab,3,.55),...rearSpringPan(right)];
  const stem:Shape[]=[turn([[129,10],[129,24],[131,25],[136,25],[138,23],[138,16],[137,15],[137,10]]),
    turn([[131,0],[131,10],[139,10],[140,9],[261,9],[264,7],[303,7],[304,0]])];
  if(pasm)stem.push(bush(0,52,0,31,27,5),between([0,301,0],[0,311,0],6));
  const wire=spy?6.3:pasm?6:5.8;
  const turns=spy?4.25:4.75;
  const coilPoints:THREE.Vector3[]=[];
  for(let i=0;i<=240;i++){
    const t=i/240,a=(right?-1:1)*t*Math.PI*2*turns;
    const y=105+wire+(121-2*wire)*(t-.35*Math.sin(t*Math.PI*2)/(2*Math.PI));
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
  for(const group of Object.values(stack))for(const [parts] of group)
    for(const g of parts)g.applyQuaternion(rotation).translate(origin.x,origin.y,origin.z);
  return stack;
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

function prepareRearSuspension(root:THREE.Object3D,initial:FrontFit){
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
    const mount=add(transPrefix+"Mount"+side,hydraulicMount(active),right);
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
    add(rearGuide+suffix,[[rearAirGuide(),0x2b2e30]],right);
    return add(rearClampBolts+suffix,[[rearClampHardware(false),steel]],right);
  });
  const diagonals = nodes.filter(n => n.key === "4_5011").map(({mesh,right,basis}) => {
    // Fallback when viewing the suspension alone or before the body finishes loading.
    installRear(mesh, [[supportRail(), steel]], right, basis);
    return bindDiagonal(mesh, right);
  });
  let prior:string|undefined;
  return (fit:FrontFit, body?:THREE.Object3D|null)=>{
    if (body) for (const sync of diagonals) sync(body);
    const spy=fit.version==="spyder",pasm=fit.pasm&&!spy;
    controller.visible=rearSuspensionVisible(controller.name,fit);
    for(const mesh of pdkParts)mesh.visible=!spy;
    for(const mesh of manualParts)mesh.visible=spy;
    for(const {sender,bracket} of levels){
      if(spy!==manual&&!sender.right)installRear(sender.mesh,rearLevelSender(!spy),false,sender.basis);
      sender.mesh.visible=rearSuspensionVisible(sender.mesh.name,fit);
      bracket.mesh.visible=rearSuspensionVisible(bracket.mesh.name,fit);
    }
    const next=mountStyle(fit);
    if(spy!==manual||next.active!==active){
      for(const {bracket,mount,spacers,right} of drivetrain){
        if(next.active!==active)installRear(mount.mesh,hydraulicMount(next.active),right,mount.basis);
        if(spy!==manual){
          installRear(bracket.mesh,transmissionBracket(right,spy),right,bracket.basis);
          for(const mesh of spacers)mesh.visible=spy;
        }
      }
      manual=spy;
      active=next.active;
    }
    const tune=spy?"X73":pasm?"475":"029";
    if(prior===tune)return;
    const frame=!prior||spy!==(prior==="X73");
    if(spy!==(prior==="X73"))for(const {mesh,basis,right} of hardware)
      installRear(mesh,[[rearClampHardware(spy),steel]],right,basis);
    const sides=[false,true].map(right=>{
      const x=rearFace(right,spy);
      return {...(frame?{...rearLinks(x),...rearBar(x,spy,right),...(!right&&rearFrame())}:{}),
        ...rearSpring(x,right,spy,pasm)} as Chassis;
    });
    for(const {key,right,mesh,basis} of nodes){
      const group=sides[Number(right)][key];
      if(group)installRear(mesh,group,right,basis);
    }
    prior=tune;
  };
}

export function prepareRearRunning(root:THREE.Object3D,drive:boolean,fit:FrontFit){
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
  const fitSuspension=drive?undefined:prepareRearSuspension(root,fit);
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
    const spec=spy?"981SP":drive&&rearBrakeSpec(next)==="008"?"008":"009";
    if(spec===last)return;
    sides.forEach((side,i)=>{
      const x=rearFace(i===1,spy);
      const parts=drive?rearHalfshaft(x,i===0,spec==="008",spy):rearUpright(x,spy,i===1);
      side.forEach(({mesh,basis},j)=>{
        const group=parts[j];
        installRear(mesh,group,i===1,basis);
      });
    });
    last=spec;
  };
  update(fit);
  return update;
}
