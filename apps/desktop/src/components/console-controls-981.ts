import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const base="Cabin__dashboard__dashboard__interior_";
const lamp=base+"092__01__part_004", socket=base+"092_096_097_104__assembly";
const insert=base+"099_100__assembly", cap=base+"098__01", brake=base+"006__01";
const knee=base+"079__part_01", rim=base+"079__part_02", sheet=base+"057__01";
const mark=base+"086__01__part_004", bar=base+"083__01__part_002";
const mixed="Cabin__door-trim__leftDoorTrim__switchPanel__assembly";
const owners=new Map([
  [mixed,"Cabin__console__centerConsole__hazardLockButtons__assembly"],
  [sheet,knee],[rim,knee],[bar,brake],[mark,brake],[base+"101__01",cap],
  ...["105","106","107"].map(n=>[base+n+"__01",socket] as [string,string])
]);
export const controlOwner=(ref:string)=>owners.get(ref);
export const controlVisible=(ref:string,fit:FrontFit)=>ref===insert?fit.keyless && fit.version!=="spyder":undefined;
export function controlPart(ref:string,fit:FrontFit){
  const spy=fit.version==="spyder";
  if(ref===lamp)return {name:"主大灯旋钮开关",pos:"903-005 · 1 · DML",oem:spy?"970.613.533.08DML":"970.613.533.06DML"};
  if(ref===brake)return {name:"电子驻车制动器开关",pos:"903-005 · "+(spy?"10":"9")+" · 1E0",oem:"991.613.251.001E0",oldSeed:"981-99161325100"};
  if(ref===socket)return {name:"点火起动开关",pos:"901-004 · 11",oem:"7PP.905.865.F"};
  if(ref===cap)return {name:"点火开关应急解锁护盖",pos:"901-004 · 12",oem:"970.618.959.00"};
  if(ref===insert)return {name:"免钥匙启动旋钮",pos:"901-004 · 15 · 625 · 2014 起",oem:"7PP.919.157.A"};
}

type Mesh=THREE.Mesh;
type Geo=THREE.BufferGeometry;
const vertex=(m:Mesh,i:number)=>new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position,i).applyMatrix4(m.matrixWorld);
function frame(x:number,y:number,z:number,a:number,b:number,c:number){
  const out=new THREE.Vector3(a,b,c).normalize();
  const right=new THREE.Vector3(out.z,0,-out.x).normalize();
  return new THREE.Matrix4().makeBasis(right,out.clone().cross(right),out).scale(new THREE.Vector3(.001,.001,.001)).setPosition(x/1000,y/1000,z/1000);
}
function turned(profile:number[][]){
  return new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),80).rotateX(Math.PI/2);
}
function outline(w:number,h:number,r:number){
  const shape=new THREE.Shape(),a=w/2-r,b=h/2-r;
  for(let i=0;i<4;i++)shape.absarc((i===0||i===3)?a:-a,i<2?b:-b,r,i*Math.PI/2,(i+1)*Math.PI/2,false);
  return shape;
}
function rounded(w:number,h:number,r:number,z:number,depth:number,bevel:number,cutout?:THREE.Shape){
  const shape=outline(w,h,r);
  if(cutout)shape.holes.push(cutout);
  return new THREE.ExtrudeGeometry(shape,{depth,curveSegments:6,bevelEnabled:bevel>0,bevelSegments:3,bevelThickness:bevel,bevelSize:bevel}).translate(0,0,z);
}

function legends(dial:boolean){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=dial?768:256;
  const c=canvas.getContext("2d")!,s=canvas.width;
  c.fillStyle=dial?"#202125":"#292a2d";c.fillRect(0,0,s,s);
  c.translate(s/2,s/2);c.scale(s/100,s/100);
  c.fillStyle=c.strokeStyle="#fff";c.textAlign="center";c.textBaseline="middle";c.lineCap="round";
  const line=(d:string)=>c.stroke(new Path2D(d));
  if(dial){
    c.lineWidth=1.05;
    c.font="bold 5.9px Arial";c.fillText("OFF",-24,-30);c.fillText("AUTO",0,-40);
    c.save();c.translate(6,-6);c.scale(.8,.8);
    line("M21 -34 Q15 -34 15 -30 Q15 -26 21 -26 Z M24 -34 Q30 -34 30 -30 Q30 -26 24 -26 Z");
    for(const i of [-1,0,1])line("M13 "+(-30+i*2)+" l-3 "+i+" M32 "+(-30+i*2)+" l3 "+i);
    c.restore();
    for(const i of [-1,0,1])line("M37 "+(-11+i*2)+" l-4 1.7 M-39 "+(i*2.45)+" h5");
    line("M39 -15 Q50 -11 39 -7 Z M-40 -4.5 Q-48 0 -40 4.5 Z M-37 -5 C-34 -2 -39 1 -36 5");
  }else{
    c.translate(-50,-50);c.lineWidth=4.4;line("M45 65 V35 H54 A8 8 0 0 1 54 51 H45 M24 26 Q6 50 24 74 M76 26 Q94 50 76 74");
    c.beginPath();c.arc(50,50,24,0,Math.PI*2);c.stroke();
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}

function edge(m:Mesh,ix=m.geometry.index!){
  const next=new Map<number,number[]>();
  for(let i=0;i<ix.count;i+=3)for(let j=0;j<3;j++){
    const a=ix.getX(i+j),b=ix.getX(i+(j+1)%3);
    const row=next.get(a)??[];row.push(b);next.set(a,row);
  }
  const border=new Map<number,number>();
  for(const [a,row] of next)for(const b of row)if(!next.get(b)?.includes(a))border.set(a,b);
  const loops:THREE.Vector3[][]=[];
  for(const start of border.keys()){
    const ring:THREE.Vector3[]=[];let i=start;
    while(border.has(i)){
      ring.push(vertex(m,i));const j=border.get(i)!;border.delete(i);i=j;
    }
    if(i===start)loops.push(ring);
  }
  return loops;
}

function opening(patch:Mesh,surround:Mesh,skin:Mesh){
  const [outer]=edge(patch),[lip]=edge(surround).sort((a,b)=>Math.max(...b.map(v=>v.x))-Math.max(...a.map(v=>v.x)));
  if(outer?.length!==16||lip?.length!==56)return;
  // The triangular tab at the inboard corner crosses the outer rim twice.
  const corner=vertex(patch,0),ix=skin.geometry.index;
  const hole=outer.findIndex(p=>p.equals(corner));
  if(!ix||hole<0)return;
  const keep:number[]=[];
  for(let i=0;i<ix.count;i+=3){
    const tri=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    if(!tri.some(j=>vertex(skin,j).distanceToSquared(corner)<1e-10))keep.push(...tri);
  }
  if(keep.length!==ix.count-3)return;
  outer.splice(hole,1);
  const vertices=[...outer,...lip],inv=patch.matrixWorld.clone().invert();
  const project=(p:THREE.Vector3)=>new THREE.Vector2(p.x,p.y-p.z);
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices.flatMap(v=>v.clone().applyMatrix4(inv).toArray()),3));
  g.setIndex(THREE.ShapeUtils.triangulateShape(outer.map(project),[lip.map(project)]).flat().reverse());
  if(g.index!.count!==3*vertices.length)return;
  skin.geometry.setIndex(keep);skin.geometry.clearGroups();skin.geometry.addGroup(0,keep.length,0);
  g.addGroup(0,g.index!.count,0);
  const normals:number[]=[];
  for(const m of [skin,surround]){
    const positions=m.geometry.attributes.position,dirs=m.geometry.attributes.normal;
    const nm=new THREE.Matrix3().getNormalMatrix(inv.clone().multiply(m.matrixWorld));
    const index=new Map<string,number>();
    const key=(p:THREE.Vector3)=>p.toArray().map(x=>x.toFixed(5)).join();
    for(let i=0;i<positions.count;i++)index.set(key(vertex(m,i)),i);
    for(const pt of m===skin?outer:lip){
      const id=index.get(key(pt));
      const normal=id===undefined?new THREE.Vector3(.03,-.85,-.52).transformDirection(inv):
        new THREE.Vector3().fromBufferAttribute(dirs,id).applyNormalMatrix(nm);
      normals.push(...normal.toArray());
    }
  }
  g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  patch.geometry=g;
  for(const m of [patch,surround]){
    if(m===surround)m.geometry=m.geometry.clone();
    const uv=Array.from({length:m.geometry.attributes.position.count},(_,i)=>{
      const p=vertex(m,i);return [p.x*18,(p.y-p.z)*13];
    }).flat();
    m.geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    m.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial,fit:FrontFit)=>{
      skin.userData.dashboardFinish(mat,fit);mat.side=THREE.DoubleSide;
    };
  }
}

export function prepareControls(root:THREE.Group){
  const get=(ref:string)=>root.getObjectByName(ref) as Mesh;
  const extra:Mesh[]=[];
  root.updateMatrixWorld(true);
  if(![lamp,socket,insert,cap,brake,knee,rim,sheet,mark,bar,mixed,...owners.keys()].every(ref=>get(ref)?.isMesh))return extra;
  const count=(ref:string)=>get(ref).geometry.attributes.position.count;
  if(!get(mixed).geometry.index||!get(brake).geometry.index||count(mixed)!==907||count(brake)!==221||count(sheet)!==21||count(rim)!==504)return extra;
  const finish=(m:Mesh,color:string,metal=false,map:THREE.Texture|null=null)=>{
    m.userData.controlFinish=(mat:THREE.MeshStandardMaterial)=>{
      mat.map=map;mat.metalnessMap=mat.roughnessMap=mat.normalMap=mat.emissiveMap=null;
      mat.vertexColors=false;mat.color.set(color);mat.metalness=metal ? .78:.045;mat.roughness=metal ? .27:.56;
      mat.envMapIntensity=metal ? .58:.21;mat.side=THREE.DoubleSide;
    };
    if(map)[get(lamp).material].flat()[0].addEventListener("dispose",()=>map.dispose());
  };
  function add(parent:Mesh,ref:string,g:Geo){
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());
    m.name=parent.name+"__detail"+extra.length;
    m.userData.garagePartName=ref;m.userData.preserveGarageMaterial=true;m.userData.ghost=true;
    parent.add(m);extra.push(m);return m;
  }
  const mount=(pose:THREE.Matrix4)=>(ref:string,g:Geo,color:string,metal=false,detail=false,map:THREE.Texture|null=null)=>{
    const host=get(ref);
    g.applyMatrix4(host.matrixWorld.clone().invert().multiply(pose));
    g.clearGroups();g.addGroup(0,g.index?.count??g.attributes.position.count,0);
    if(!detail)host.geometry=g;
    finish(detail?add(host,ref,g):host,color,metal,map);
  };
  const subset=(m:Mesh,test:(x:number)=>boolean)=>{
    const ids=Array.from(m.geometry.index!.array).filter(i=>test(vertex(m,i).x));
    const g=new THREE.BufferGeometry(),used=[...new Set(ids)],index=new Map(used.map((id,i)=>[id,i]));
    for(const [name,attr] of Object.entries(m.geometry.attributes)){
      const values=used.flatMap(i=>Array.from({length:attr.itemSize},(_,c)=>attr.getComponent(i,c)));
      g.setAttribute(name,new THREE.Float32BufferAttribute(values,attr.itemSize));
    }
    g.setIndex(ids.map(i=>index.get(i)!));g.addGroup(0,ids.length,0);return g;
  };
  const buttons=get(mixed);
  buttons.geometry=subset(buttons,x=>x<.1);
  opening(get(sheet),get(rim),get(knee));
  const black="#191a1c",silver="#ccd0d4",grey="#25262a";
  const dial=mount(frame(585.79,610.83,413.89,-.035,.263,-.964));
  dial(lamp,turned([[27,-8],[27,-3],[26.8,-1],[26.2,.4],[25.4,1.1],[24.4,1.2],[23.6,.6],[23.35,-.3],[23.35,-5],[0,-5]]),black);
  dial(lamp,turned([[24.45,.8],[24.25,1.2],[23.9,1.25],[23.7,.8]]),silver,true,true);
  dial(lamp,new THREE.CircleGeometry(23.5,80).translate(0,0,-.15),"#ffffff",false,true,legends(true));
  dial(lamp,turned([[14.8,-.4],[14.8,1.1],[14.3,1.9],[13.7,2.25],[0,2.25]]),grey,false,true);
  dial(lamp,turned([[14.9,.5],[14.75,1.35],[14.35,2.18],[13.6,2.38]]),silver,true,true);
  dial(lamp,rounded(7.9,26.2,3,2.8,10.3,1.2).translate(0,-1.8,0),black,false,true);
  dial(lamp,rounded(7.4,25.6,2.7,13.2,1,.65).translate(0,-1.8,0),silver,true,true);
  dial(lamp,rounded(5.8,23.4,2.2,14.5,.2,.24).translate(0,-1.8,0),grey,false,true);
  dial(lamp,rounded(1.3,4,.55,14.95,.1,.08).translate(0,6.8,0),"#ffffff",false,true);

  const lock=mount(frame(511,609.6,421.3,.29,.15,-.945));
  lock(socket,turned([[27.9,-6],[27.7,-1],[27.3,0],[26.6,.35],[25.2,.1],[24.5,-1.2],[23.6,-3.8],[0,-3.8]]),black);
  lock(base+"106__01",turned([[26.4,.25],[26.25,.52],[25.4,.52],[25.1,.1]]),silver,true);
  lock(base+"107__01",turned([[20.2,-4],[20,-2.7],[19.3,-2.45],[18.9,-2.8]]),"#68696b");
  lock(base+"105__01",rounded(12.4,29.4,2.4,-5.6,3.3,.45,outline(10.3,26.8,1.9)).rotateZ(.29),grey);
  const slot=(g:Geo)=>g.rotateZ(.29);
  lock(socket,slot(rounded(10.6,27,1.8,-3.8,.25,.1)),"#08090a",false,true);
  for(const s of [-1,1])lock(socket,slot(rounded(1.45,5,.45,-3.45,.5,.12).translate(0,s*10,0)),"#626368",false,true);
  lock(cap,rounded(6.8,12,3,-3.7,1,.33).translate(-14.8,0,0),grey);
  lock(base+"101__01",rounded(1.4,5,.6,-2.4,.2,.12).translate(-14.8,0,0),"#0a0a0c");
  lock(insert,slot(rounded(13.8,30,4,-1.7,30,1.4)),black);
  lock(insert,slot(rounded(14.5,30.3,4,26.2,5.4,.9)),silver,true,true);
  lock(insert,slot(rounded(12.5,27.4,3,31.9,1.6,.7)),grey,false,true);
  lock(insert,slot(rounded(2,13,.9,34.1,.3,.2)),silver,true,true);

  const lever=mount(frame(582.65,494,517.5,.03,-.846,-.533));
  lever(brake,rounded(92,94,13,-22,12,1.1),"#0e0e10");
  lever(brake,rounded(73,39,7,-11,11.5,2.3).translate(0,16,0),"#292a2d",false,true);
  lever(bar,rounded(69,2.2,1,2.5,.6,.5).translate(0,-.8,0),silver,true);
  lever(mark,new THREE.PlaneGeometry(17,17).translate(0,15,2.92),"#ffffff",false,false,legends(false));
  return extra;
}

export { edge, frame, outline, turned, vertex };
