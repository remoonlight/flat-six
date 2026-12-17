import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { edge, frame, outline, turned, vertex } from "./console-controls-981";
import { smokerParts } from "./console-ashtray-981";
import type { FrontFit } from "./exterior-981";

const center = "Cabin__console__centerConsole__";
const unit = center+"interior_";
const part = unit+"009__01__part_";
const source = "Cabin__dashboard__Source__hq_body_116_T__part_";
const surround = unit+"041__01", carrier = unit+"046__01", lid = unit+"079__01";
const tray = center+"hq_body_116_T__rearSwitchBox", extension = part+"229";
const left = part+"003", right = part+"436", release = source+"018";
const footL = "Cabin__dashboard__dashboard__interior_011__01", footR = footL+"__right";
const panel="Cabin__dashboard__dashboard__interior_";
const cupL=panel+"064__corrected__part_011",cupR=panel+"064__corrected__part_010";
const powerCap=source+"079",powerBase=source+"113",powerSocket=source+"131",powerPrint=panel+"086__01__part_015";
const footColors:Partial<Record<FrontFit["cabin"]["code"],string>>={
  DJ6:"6L0","9B0":"6L0",OV5:"2F0","7J0":"4H0",DM5:"4H0",DTO:"4H0","6A0":"2F0",OA1:"OP1","6J0":"7N0",N12:"OW5",
  GMJ:"OP1",GNJ:"OP1",GPJ:"OP1",GMG:"OV4",GNG:"",GPG:""
};
const footColor=(fit:FrontFit)=>fit.version==="spyder"?"1E0":footColors[fit.cabin.code]??"1E0";
const supportSeed = "981-99155311101";
const owners = new Map([
  [cupL,footL],[cupR,footR],[powerPrint,powerCap],[powerBase,powerSocket],
  [part+"007",carrier],[part+"430",carrier],
  [part+"217",tray],[part+"218",tray],[part+"219",tray],
  [part+"004",left],[part+"435",right],[source+"036",release],
]);
export function pocketVisible(ref:string,fit:FrontFit) {
  if(ref===tray || owners.get(ref)===tray)return !fit.smoker;
  if(smokerParts.has(ref))return fit.smoker;
}
export const storageOwner = (ref:string) => owners.get(ref);
export const supportLink = (ref:string, skus:readonly string[]) =>
  owners.get(ref)===carrier && skus.length===1 && skus[0]===supportSeed;
export const storageRef = (ref:string) =>
  ref===tray || ref===footL || ref===footR || ref===release;

const framePaints = new Set("041 84A 1S1 B9A C9Z M7S M8S M8Z M3X M5X 5P1 M7Z M7T".split(" "));
const spyFramePaints = new Set("041 84A 1S1 M7S M7Z C9A M5J M7U C9X S9R".split(" "));
type ColourMap = Partial<Record<FrontFit["cabin"]["code"],string>>;
const frameColours:ColourMap={
  DK4:"A11",DJ6:"9B0",DM5:"7J0",OV5:"6A0",GMJ:"OA1",GNJ:"OA1",GPJ:"OA1",
  GMG:"OA1",GNG:"OA1",GPG:"OA1",DTO:"",DSP:"A11",DSN:"A11",DJS:"A11",
};
function frameColour(fit:FrontFit) {
  const code=fit.cabin.code;
  if(fit.version==="spyder")return code==="N12"?"N12":"A11";
  return frameColours[code]??code;
}
const lidColours:ColourMap={GMG:"OD4",GMJ:"OD4",GPG:"OC3",GPJ:"OC3",DTO:"7J0"};
const covers = {
  standard:["261.00V08","电镀银","V08"], XYG:["981.00","车身同色","XYG"],
  XHB:["981.01","真皮","XHB"], XHM:["981.02BX3","碳纤维","XHM · BX3"],
  XHG:["981.03S65","桃花心木","XHG · S65"], XYE:["981.04U03","拉丝铝","XYE · U03"],
  "809":["261.91OR2","黑色拉丝铝","809 · OR2"],
};
const gts = (fit:FrontFit)=>fit.version==="boxster-sport" && fit.inlet==="011";
const leatherSide = (fit:FrontFit)=>fit.cabin.upholstery==="leather" || fit.cabin.layout==="gts";
const script = (fit:FrontFit)=>gts(fit)?"Boxster GTS":fit.blade==="009"?"Boxster S":"Boxster";
type StoragePart = { name:string; pos:string; oem:string; oldSeed?:string; alternate?:string };
export function storagePart(ref:string,fit:FrontFit):StoragePart|undefined {
  const sp=fit.version==="spyder", cabin=fit.cabin;
  const figure="809-020 · ";
  const code=cabin.code;
  const solid=["A11","9B0","7J0","6A0","6J0","OA1","N12"].includes(code);
  if(ref===carrier){
    const suffix:Partial<Record<FrontFit["cabin"]["code"],string>>={
      A11:"PT7",DK4:"PT7","9B0":"PV9",DJ6:"PV9","7J0":"PU8",DM5:"PU8",
      "6A0":"OR6",OV5:"OR6",OA1:"OQ5","6J0":"OP4",N12:"ON3",
      GMG:"OL1",GMJ:"OQ5",GNJ:"OQ5",GPJ:"OQ5",DSP:"PT7",DSN:"PT7",DJS:"PT7",
    };
    return {name:"中控台支架",pos:figure+"1",oem:"991.553.111.01"+(sp?"PT7":suffix[code]??""),oldSeed:supportSeed};
  }
  if(ref===surround){
    const [number,finish,pr]=covers[fit.consoleTrim??"standard"];
    const tint=pr==="XHB"?frameColour(fit):pr==="XYG"?(sp?spyFramePaints:framePaints).has(fit.paintKey)?fit.paintKey:"":null;
    return {name:"中控台装饰框 · "+finish,pos:figure+"8 · "+pr+(tint?" · "+tint:""),
      oem:tint===""?"":"991.553."+(sp && fit.consoleTrim==="809"?"261.90OR2":number)+(tint??""),
      alternate:tint===""?"此车型与配色的装饰框订购号待核对":undefined};
  }
  if(fit.smoker && smokerParts.has(ref))return smokerParts.get(ref);
  if(ref===tray)return {name:"中控台前储物格",pos:figure+"11 · A05",oem:"991.553.143.00A05",oldSeed:"981-99155314300"};
  if(ref===lid){
    const oldSeed="981-98155323102";
    const leatherColour=solid?code:lidColours[code]??"";
    if(fit.consolePad==="XPT")return {name:"中央扶手外盖 · 保时捷盾徽",pos:figure+"15 · XPT",oem:"991.553.982.01"+leatherColour,oldSeed};
    if(fit.consolePad==="087")return {name:"中央扶手外盖 · Alcantara",pos:figure+"15 · 087 · 2W0",oem:"991.553.231.902W0",oldSeed};
    const letter=fit.consolePad==="XUV", contrast=sp || cabin.layout==="gts";
    const leather=cabin.upholstery==="leather" || cabin.layout==="package";
    const finish=letter?script(fit)+" 压印":contrast?"彩色缝线":leather?"真皮":"人造革";
    const oem=letter?"981.553.982."+(gts(fit)?"08":fit.blade==="009"?"02":"00"):
      contrast?"991.553.231.01":leather?"991.553.231.00":"981.553.231.02";
    const suffix=letter?leatherColour:sp?(code==="DSP" || code==="DSN"?code:""):
      contrast?code:leather?leatherColour:code==="OV5"?"OT3":code;
    return {name:"中央扶手外盖 · "+finish,pos:figure+"15"+(letter?" · XUV · 098":sp?" · -087":contrast?" · 975":""),
      oem:oem+suffix,oldSeed,alternate:suffix?undefined:"扶手外盖的配色与缝线后缀待核对"};
  }
  if(ref===release)return {name:"中央扶手侧面解锁件",pos:"中央扶手右侧",oem:""};
  if(ref===extension){
    const suffix=!sp && code==="DTO"?"":footColor(fit);
    return {name:"中控台后延长件",pos:figure+"18",oem:"981.553.251."+(sp?"01":"00")+suffix,
      alternate:suffix?undefined:"此双色配置的后延长件颜色后缀待核对"};
  }
  if(ref===left || ref===right){
    const l=ref===left,leather=leatherSide(fit),base=l?"131":"132";
    const colour=sp ? (leather?(code==="N12"?"N12":"A11"):"DK4")
      : leather ? (code==="DTO"?"A11":frameColour(fit))
      : ["DK4","DJ6","DM5","OV5"].includes(code)?code:"";
    return {name:(l?"左":"右")+"中控台侧饰板 · "+(leather?"真皮":"凝塑"),pos:figure+"26"+(leather?" · 981":""),
      oem:"991.553."+base+(leather?".01":".02")+colour,oldSeed:"981-991553"+base+"01"};
  }
  if(ref===powerCap)return {name:"副驾脚坑 12V 插座夹紧环（带盖）",pos:"903-005 · 4",oem:"997.652.104.00"};
  if(ref===powerSocket)return {name:"副驾脚坑 12V 插座",pos:"903-005 · 5",oem:"970.652.105.00"};
  if(ref===footL || ref===footR){
    const l=ref===footL;
    return {name:(l?"左":"右")+"脚部出风口盖板",pos:figure+(l?"29":"(29)")+" · 098",
      oem:(l?(sp?"991.553.151.04":"991.553.151.02"):"991.553.152.05")+footColor(fit),
      alternate:footColor(fit)?undefined:"此双色配置的盖板颜色后缀待核对",oldSeed:l?"981-99155315102":undefined};
  }
}

export function splitFootCovers(root:THREE.Group) {
  root.updateWorldMatrix(true,true);
  const m=root.getObjectByName(footL);
  if(!(m instanceof THREE.Mesh) || !m.parent || root.getObjectByName(footR))return;
  const g:THREE.BufferGeometry=m.geometry, ix=g.index;
  if(!ix || ix.count!==1620)return;
  const p=g.getAttribute("position"), v=new THREE.Vector3();
  const side=Array.from({length:p.count},(_,i)=>v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).x>0);
  const l:number[]=[],r:number[]=[];
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    if(side[a]!==side[b] || side[a]!==side[c])return;
    (side[a]?l:r).push(a,b,c);
  }
  if(l.length!==810 || r.length!==810)return;
  function section(indices:number[]){
    const ids=[...new Set(indices)], remap=new Map(ids.map((id,i)=>[id,i]));
    const geo=new THREE.BufferGeometry();
    for(const [name,attr] of Object.entries(g.attributes)){
      const data:number[]=[];
      for(const id of ids)for(let j=0;j<attr.itemSize;j++) data.push(attr.getComponent(id,j));
      geo.setAttribute(name,new THREE.Float32BufferAttribute(data,attr.itemSize));
    }
    geo.setIndex(indices.map(id=>remap.get(id)!));
    geo.addGroup(0,indices.length,0);
    geo.computeBoundingBox();geo.computeBoundingSphere();
    return geo;
  }
  const other=m.clone(false);
  other.name=other.userData.garagePartName=footR;
  other.geometry=section(r);m.geometry=section(l);
  other.material=Array.isArray(m.material)?m.material.map(a=>a.clone()):m.material.clone();
  other.userData.preserveGarageMaterial=true;
  m.parent.add(other);
  return other;
}

function atlas(mesh:THREE.Mesh,width:number,height:number,offset:number) {
  const g=mesh.geometry.clone(), p=g.getAttribute("position");
  const v=new THREE.Vector3(),uv=[];
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
    uv.push(.5-v.x/width,(v.z-offset)/height);
  }
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));mesh.geometry=g;
  const canvas=document.createElement("canvas");
  canvas.width=width*4;canvas.height=height*4;
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const base=[mesh.material].flat()[0];
  base.addEventListener("dispose",()=>tex.dispose());
  return tex;
}
function shield(c:CanvasRenderingContext2D) {
  const outline=new Path2D("M-23 4 Q0 -3 23 4 V26 Q23 49 0 58 Q-23 49 -23 26 Z M-23 13 Q0 7 23 13 M0 11 V20 M0 41 V58 M-23 30 H-9 M9 30 H23");
  const inner=new Path2D("M-9 21 Q0 18 9 21 V30 Q9 38 0 41 Q-9 38 -9 30 Z");
  const horse=new Path2D("M-6 27 L-4 23 Q0 22 1 28 Q3 31 6 28 L7 25 Q8 29 5 31 L4 35 L1 37 L3 33 L0 32 L-2 37 L-3 36 L-2 31 L-5 29 L-7 31 L-6 27 L-3 28 L-2 25 Z");
  c.save();c.translate(0,75);c.textAlign="center";c.font="bold 6px Arial";
  for(const [dy,tint] of [[.68,"rgba(255,255,255,.34)"],[0,"rgba(0,0,0,.62)"]] as const){
    c.save();c.translate(0,dy);
    c.fillStyle=c.strokeStyle=tint;c.lineWidth=.87;
    c.stroke(outline);c.stroke(inner);c.fill(horse);c.fillText("P O R S C H E",0,8.7,39);
    for(let k=0;k<3;k++){
      c.fillRect(10,14+5.5*k,11,2.5);c.fillRect(-19+k*3,32+k*5.5,9+2*k,2.6);
      for(const [x,y] of [[-20,16+5*k],[6,35+5*k]]){
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+6,y+2,x+10,y-2);
        for(const i of [2,5,8]){c.moveTo(x+i,y);c.lineTo(x+i-.7,y-2)}
        c.stroke();
      }
    }
    c.restore();
  }
  c.restore();
}
function cushion(tex:THREE.CanvasTexture,fit:FrontFit) {
  const c=tex.image.getContext("2d")!;
  const {cabin,version}=fit;
  const color=version==="spyder"||cabin.layout==="gts"?"#19191b":cabin.secondaryHex;
  c.setTransform(4,0,0,4,320,0);c.fillStyle=color;c.fillRect(-80,0,160,392);
  const suede=fit.consolePad==="087";
  if(suede){
    let seed=87;
    for(let i=0;i<44000;i++){
      seed=Math.imul(seed,1664525)+1013904223|0;
      c.fillStyle=seed<0?"rgba(255,255,255,.11)":"rgba(0,0,0,.34)";
      c.fillRect((seed&1023)/6.4-80,((seed>>>10)&2047)/5.25,.31,.69);
    }
  }
  if(cabin.upholstery!=="leatherette" || version==="spyder" || cabin.layout==="package"){
    const path=new Path2D();path.moveTo(-54,369);path.bezierCurveTo(-57,287,-58,147,-56,79);
    path.bezierCurveTo(-55,31,-41,29,0,29);path.bezierCurveTo(41,29,55,31,56,79);
    path.bezierCurveTo(58,147,57,287,54,369);
    c.lineWidth=1.4;c.strokeStyle="rgba(0,0,0,.55)";c.stroke(path);
    c.save();c.scale(.942,1);c.lineWidth=.94;c.setLineDash([3.1,1.25]);
    c.strokeStyle=suede?"#3a393b":cabin.layout==="gts"?cabin.stitchHex:version==="spyder"?"#929294":"rgba(255,255,255,.32)";
    c.stroke(path);c.restore();
  }
  if(fit.consolePad==="XPT")shield(c);
  if(fit.consolePad==="XUV"){
    c.textAlign="center";c.font="bold italic 19px Georgia";
    c.fillStyle="rgba(255,255,255,.36)";c.fillText(script(fit),0,95.6,98);
    c.fillStyle="rgba(0,0,0,.48)";c.fillText(script(fit),0,95,98);
  }
  tex.needsUpdate=true;
}
function grain(tex:THREE.CanvasTexture,pr:FrontFit["consoleTrim"]){
  const c=tex.image.getContext("2d")!,w=tex.image.width,h=tex.image.height;
  c.fillStyle="#ffffff";c.fillRect(0,0,w,h);
  if(pr==="XHM"){
    c.fillStyle="#252629";c.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){
      const along=((x+y)/8)%4<2;
      c.fillStyle=along?"#46474a":"#1b1c1f";c.fillRect(x,y,8,8);
      c.fillStyle="rgba(255,255,255,.11)";
      for(let i=1;i<8;i+=3)c.fillRect(x+(along?i:0),y+(along?0:i),along?1:8,along?8:1);
    }
  }else if(pr==="XYE"||pr==="809"||pr==="XHG"){
    const wood=pr==="XHG";
    c.fillStyle=wood?"#733a25":pr==="809"?"#38393c":"#b2b4b8";c.fillRect(0,0,w,h);
    for(let x=-12;x<w+12;x++){
      c.beginPath();
      for(let y=0;y<=h;y+=32)c.lineTo(x+(wood?Math.sin(.08*x+.007*y)*7:0),y);
      c.strokeStyle=x%3?"rgba(0,0,0,.13)":"rgba(255,255,255,.16)";
      c.stroke();
    }
  }
  tex.needsUpdate=true;
}
function cutPanel(mesh:THREE.Mesh, lip:THREE.Vector3[], remove:(p:THREE.Vector3[])=>boolean) {
  const g=mesh.geometry, ix=g.index!;
  const pts=Array.from({length:g.attributes.position.count},(_,i)=>vertex(mesh,i));
  const keep:number[]=[],cut:number[]=[];
  for(let i=0;i<ix.count;i+=3){
    const tri=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    (remove(tri.map(j=>pts[j]))?cut:keep).push(...tri);
  }
  const loops=edge(mesh,new THREE.Uint32BufferAttribute(cut,1));
  if(loops.length!==1 || !lip?.length)return;
  const outer=loops[0],project=(p:THREE.Vector3)=>new THREE.Vector2(p.z,p.y);
  const tris=THREE.ShapeUtils.triangulateShape(outer.map(project),[lip.map(project)]).flat();
  if(tris.length!==3*(outer.length+lip.length))return;
  if(outer[0].x>0)tris.reverse();
  const ids=outer.map(p=>pts.findIndex(q=>q.equals(p)));
  if(ids.includes(-1))return;
  const next=new THREE.BufferGeometry(), inv=mesh.matrixWorld.clone().invert();
  const local=lip.map(p=>p.clone().applyMatrix4(inv));
  for(const [name,a] of Object.entries(g.attributes)){
    const values=Array.from(a.array);
    for(const p of local){
      if(name==="position")values.push(...p.toArray());
      else for(let i=0;i<a.itemSize;i++)values.push(0);
    }
    next.setAttribute(name,new THREE.Float32BufferAttribute(values,a.itemSize));
  }
  ids.push(...lip.map((_,i)=>pts.length+i));
  next.setIndex([...keep,...tris.map(i=>ids[i])]);
  next.addGroup(0,next.index!.count,0);
  next.computeVertexNormals();
  next.computeBoundingSphere();next.computeBoundingBox();
  return next;
}

function footwell(root:THREE.Group) {
  const get=(ref:string)=>root.getObjectByName(ref) as THREE.Mesh;
  const a=get(footL),b=get(footR),leftCup=get(cupL),rightCup=get(cupR);
  const cap=get(powerCap),body=get(powerSocket),base=get(powerBase),print=get(powerPrint);
  if(![a,b,leftCup,rightCup,cap,body,base,print].every(m=>m?.isMesh && m.geometry.index))return;
  if([leftCup,rightCup].some(m=>m.geometry.attributes.position.count!==499))return;
  root.updateMatrixWorld(true);
  const anchors=[[410,680],[375,650],[371,693],[409,732],[370,712]];
  const patch=(m:THREE.Mesh,cup:THREE.Mesh)=>cutPanel(m,edge(cup)[0],tri=>
    tri.some(v=>anchors.some(([y,z])=>Math.hypot(v.y*1000-y,v.z*1000-z)<1.1)));
  const l=patch(a,leftCup),r=patch(b,rightCup);
  const pose=frame(-88.38,385,673,-1,-.253,-.025),inv=pose.clone().invert();
  const circle=(radius:number,z=0)=>Array.from({length:64},(_,i)=>{
    const t=i*Math.PI/32;return new THREE.Vector3(Math.cos(t)*radius,Math.sin(t)*radius,z).applyMatrix4(pose);
  });
  const origin=new THREE.Vector3(),tri=new THREE.Triangle(),pt=origin.clone();
  const bore=cutPanel(rightCup,circle(17.65,-.09),([a,b,c])=>{
    const flat=(p:THREE.Vector3)=>p.clone().applyMatrix4(inv).setZ(0);
    return tri.set(flat(a),flat(b),flat(c)).closestPointToPoint(origin,pt).lengthSq()<17.8**2;
  });
  if(!l||!r||!bore)return;
  const first=bore.attributes.position.count-64;
  const points=Array.from(bore.attributes.position.array);
  const toLocal=rightCup.matrixWorld.clone().invert();
  for(const p of [...circle(13,-.09),...circle(13,-1.5)])points.push(...p.applyMatrix4(toLocal).toArray());
  const faces=Array.from(bore.index!.array);
  for(let i=0;i<64;i++){
    const j=first+i,k=first+(i+1)%64;
    faces.push(j,k,j+64,k,k+64,j+64,j+64,k+64,j+128,k+64,k+128,j+128);
  }
  bore.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  bore.setIndex(faces);bore.groups[0].count=faces.length;
  bore.deleteAttribute("normal");bore.computeVertexNormals();
  bore.setAttribute("uv",new THREE.Float32BufferAttribute(points.flatMap((_,i)=>i%3?[]:[points[i+2]*10,points[i+1]*10]),2));
  a.geometry=l;b.geometry=r;rightCup.geometry=bore;
  function place(m:THREE.Mesh,parts:THREE.BufferGeometry[],color:number,metal=false,map:THREE.Texture|null=null){
    const g=mergeVertices(mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p)));
    const pos=g.attributes.position,ix=g.index!,faces:number[]=[];
    const u=new THREE.Vector3(),v=u.clone(),w=u.clone();
    for(let i=0;i<ix.count;i+=3){
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
      u.fromBufferAttribute(pos,a);v.fromBufferAttribute(pos,b);w.fromBufferAttribute(pos,c);
      if(v.sub(u).cross(w.sub(u)).lengthSq()>1e-12)faces.push(a,b,c);
    }
    g.setIndex(faces);
    g.applyMatrix4(m.matrixWorld.clone().invert().multiply(pose));
    g.addGroup(0,g.index!.count,0);
    m.geometry=g;
    m.userData.storageFinish=(mat:THREE.MeshStandardMaterial)=>{
      mat.color.setHex(color);mat.vertexColors=false;mat.map=map;
      mat.normalMap=mat.roughnessMap=mat.metalnessMap=mat.emissiveMap=null;
      mat.roughness=metal ? .33 : .63;mat.metalness=metal ? .71 : .03;
      mat.side=THREE.DoubleSide;mat.envMapIntensity=.45;
    };
  }
  const fillet=(w:number,h:number,r:number,z:number,depth:number,bevel:number,cut?:THREE.Shape)=>{
    const s=outline(w,h,r);
    if(cut)s.holes.push(cut);
    return new THREE.ExtrudeGeometry(s,{depth,bevelSize:bevel,bevelThickness:bevel,
      curveSegments:3,bevelSegments:2}).translate(0,0,z);
  };
  const collar=turned([[12.55,-6],[12.7,-5.7],[12.7,0],[16.8,0],[17.4,.5],[17.4,2.3],[16.8,2.9],[11.7,2.9],[11.5,2.7],[11.5,-6],[12.55,-6]]);
  const lid=turned([[0,4.5],[16.2,4.5],[16.9,5.1],[16.9,8.1],[16.7,8.6],[16.2,9],[15.5,9.15],[0,9.15]]);
  const hinge=new THREE.CylinderGeometry(2.25,2.25,13,24).rotateZ(Math.PI/2).translate(0,16.4,4.7);
  place(cap,[collar,lid,hinge,fillet(11,4,1,1,5.4,.45).translate(0,15,0),
    fillet(12,4,1,5.2,2.8,.5).translate(0,-16,0)],0x18191b);
  const shell=turned([[0,-32],[10.6,-32],[11.15,-31.2],[11.15,-24],[11.15,-10],[11.15,2.9],[11.9,3.1],[11.9,3.7],[11.4,4],[10.8,4],[10.4,3.6],[10.4,-10],[10.4,-24],[10.4,-30.8],[0,-30.8]]);
  const shellIx=shell.index!,parts:number[]=[];
  const pos=shell.attributes.position;
  for(let i=0;i<shellIx.count;i+=3){
    const ids=[shellIx.getX(i),shellIx.getX(i+1),shellIx.getX(i+2)];
    if(ids.every(j=>Math.abs(pos.getY(j))<5.4 && pos.getZ(j)>=-24 && pos.getZ(j)<=-10))continue;
    parts.push(...ids);
  }
  shell.setIndex(parts);
  place(body,[shell,turned([[10.8,-28],[11.45,-28],[11.45,-26.6],[10.8,-26.6]])],0x9b9c9c,true);
  const housing=fillet(16,13,1.6,-44,11.7,.45,outline(13,10,1));
  place(base,[housing,fillet(17,14,1.8,-34,1.7,.45),fillet(7,2,.4,-42,6,.2).translate(0,7,0),
    ...[-3.5,3.5].map(x=>new THREE.BoxGeometry(.7,4,7).translate(x,0,-37))],0x141517);
  const canvas=document.createElement("canvas");
  canvas.width=512;canvas.height=288;
  const ctx=canvas.getContext("2d")!;
  ctx.translate(256,144);ctx.fillStyle="#edece7";ctx.textAlign="center";
  ctx.fillRect(-239,-4,478,8);
  for(let i=0;i<2;i++){
    ctx.font="bold 54px Arial";ctx.fillText("POWER OUTLET",0,-78,456);
    ctx.font="bold 49px Arial";ctx.fillText("12V",0,-19);
    ctx.rotate(Math.PI);
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  [print.material].flat()[0].addEventListener("dispose",()=>map.dispose());
  place(print,[new THREE.PlaneGeometry(26,14.6).translate(0,0,9.2)],0xffffff,false,map);
  const mark=print.userData.storageFinish;
  print.userData.storageFinish=(mat:THREE.MeshStandardMaterial)=>{mark(mat);mat.alphaTest=.35};
}

export function prepareStorage(root:THREE.Group) {
  footwell(root);
  const pad=root.getObjectByName(lid),frame=root.getObjectByName(surround);
  if(!(pad instanceof THREE.Mesh) || !(frame instanceof THREE.Mesh))return;
  const cover=atlas(pad,160,392,-432),inlay=atlas(frame,180,432,-96);
  root.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const key=owners.get(o.name)??o.name;
    if(![carrier,surround,tray,release,lid,extension,left,right,footL,footR].includes(key))return;
    o.userData.storageFinish=(m:THREE.MeshStandardMaterial,fit:FrontFit,paint:string|null|undefined)=>{
      const {cabin,consoleTrim:pr}=fit;
      if(key!==surround)frame.userData.shiftFinish?.(m);
      const dark="#191a1d",pair=key===left||key===right;
      m.vertexColors=false;m.emissiveMap=m.metalnessMap=m.roughnessMap=null;
      m.map=key===lid?cover:key===surround?inlay:null;
      m.metalness=.02;m.envMapIntensity=.14;m.roughness=.74;
      if(key===surround){
        m.color.set(pr==="XYG"?paint??"#838689":pr==="XHB"?(fit.version==="spyder" && frameColour(fit)==="A11"?dark:cabin.primaryHex):pr?"#ffffff":"#aaacaf");
        m.metalness=(!pr || pr==="XYE" || pr==="809") ? .68 : .09;
        m.roughness=pr==="XHB" ? .62 : (pr==="XHM" || pr==="XYG") ? .24 : .42;
        m.envMapIntensity=.38;
      }else if(key===lid){
        m.color.setHex(0xffffff);m.roughness=cabin.layout==="gts" || fit.consolePad==="087" ? .87 : .59;
      }else if(key===tray || key===release){
        m.color.set(key===release&&o.name!==release?"#77797c":dark);
        m.roughness=.68;
      }else if(pair){
        m.color.set(fit.version==="spyder" && cabin.code!=="N12"?dark:cabin.primaryHex);
        m.roughness=leatherSide(fit) ? .59 : .77;
      }else{
        const finish=footColor(fit);
        m.color.set(finish==="1E0"?dark:finish==="OV4"?cabin.secondaryHex:finish==="4H0"?"#c8b8a0":cabin.primaryHex);
        m.roughness=.75;
      }
    };
  });
  let prev="",last:FrontFit["consoleTrim"]|undefined;
  return (fit:FrontFit)=>{
    const stamp=[fit.version,fit.inlet,fit.blade,fit.cabin.code,fit.consolePad].join(":");
    if(prev!==stamp){cushion(cover,fit);prev=stamp}
    if(last!==fit.consoleTrim){grain(inlay,fit.consoleTrim);last=fit.consoleTrim}
  };
}
