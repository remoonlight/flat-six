import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const dash="Cabin__dashboard__", base=dash+"steeringColumnStalkBase__";
const src=(id:string)=>dash+"Source__hq_body_116_T__part_"+id;
const turn=src("006"), wiper=src("001"), display=src("003"), cap=src("106");
const marks=dash+"steeringWheel__interior_085__01";
const roots=["left","rightUpper","rightLower"].map(k=>base+k+"__source115");
const children=new Set([marks,...roots,...["001","003","060","075","076","078","087","088","114","115","116"].map(src)]);

export const stalkOwner=(ref:string)=>children.has(ref)?turn:undefined;
const cruise=(fit:FrontFit)=>fit.cruise || fit.acc;
export const stalkVisible=(ref:string,fit:FrontFit)=>ref===cap?!cruise(fit):undefined;
export function stalkPart(ref:string,fit:FrontFit){
  const spy=fit.version==="spyder";
  if(ref===cap)return {
    name:"转向柱左下护盖",pos:spy?"903-010 · 5 · −454":"903-010 · 6 · 左下",
    oem:spy?"991.552.675.001E0":"",
    alternate:spy?"1E0 黑色":"图位 6 的 991.552.675.001E0 仅列 XHF / XHL / 844 / 842；需按原车方向盘配置核对"
  };
  if(ref!==turn)return;
  const early=!spy && fit.year<2014;
  const id=(fit.washer?43:11)+(fit.voice?8:0)+(fit.acc?4:0);
  const prefix=cruise(fit)?"970":"991", rev=early?fit.cruise?"01":"00":"50";
  const flags=["426",fit.washer?"288":"−288",fit.acc?"456":fit.cruise?"454":"−454",fit.voice?"671":"−671"];
  return {name:"转向柱组合开关"+(fit.acc?" · 自适应巡航":fit.cruise?" · 定速巡航":" · 三拨杆"),
    pos:"903-010 · 1 · "+flags.join(" / "),
    oem:early && fit.acc?"":prefix+".613.0"+id+"."+rev+"1E0",
    alternate:early && fit.acc?"456 仅查到 2014 车型年起的开关":"1E0 黑色 · 转向灯、雨刷和行车电脑拨杆"};
}

type Form="turn"|"voice"|"dry"|"wipe"|"trip"|"standard"|"distance";
function legend(kind:Form){
  const el=document.createElement("canvas");el.width=768;el.height=384;
  const c=el.getContext("2d")!;
  c.scale(2,2);c.lineJoin="round";c.lineCap="round";
  c.fillStyle=c.strokeStyle="#fafaf5";c.lineWidth=5;
  c.textAlign="center";c.textBaseline="middle";
  const text=(s:string,x:number,y:number,size:number)=>{
    c.font="bold "+size+"px Arial";c.fillText(s,x,y);
  };
  const path=(p:number[][],fill=false)=>{
    c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(fill)c.fill();else c.stroke();
  };
  const arrow=(x:number,y:number,s:number,solid=false)=>{
    path([[x-11,y+6*s],[x,y-7*s],[x+11,y+6*s],[x-11,y+6*s]],solid);
  };
  const arc=(x:number,y:number,r:number,a:number,b:number)=>{
    c.beginPath();c.arc(x,y,r,a,b);c.stroke();
  };
  if(kind==="turn"||kind==="voice"){
    text("P",211,57,49);
    for(let i=-1;i<2;i++)path([[230,55+i*9],[253,55+i*16]]);
    for(const s of [-1,1]){
      const x=224;
      path([[x+3*s,117],[x+22*s,117],[x+22*s,107],[x+46*s,125],[x+22*s,143],[x+22*s,133],[x+3*s,133],[x+3*s,117]]);
    }
    if(kind==="voice"){
      arc(109,83,16,Math.PI*.8,Math.PI*2.07);
      path([[96,93],[96,108],[111,108],[113,124]]);
      for(let i=0;i<3;i++)arc(91,96,11+i*10,2.55,3.72);
    }
  }else if(kind==="wipe"||kind==="dry"){
    c.lineWidth=3;
    for(const [i,s] of ["HI","LO","INT","OFF"].entries()){
      const y=29+i*33;text(s,249,y,27);
      if(i===3){c.beginPath();c.arc(207,y,4,0,7);c.fill()}else arrow(207,y,1,true);
      c.fillRect(293,y-12,8,24);
    }
    arrow(207,156,-1);
    path([[230,147],[254,143],[280,146],[271,166],[242,166],[230,147]]);
    path([[249,164],[266,148]]);
    if(kind==="wipe"){
      arc(102,146,18,3.48,5.95);
      path([[86,139],[92,155],[112,155],[118,139]]);
      for(let i=-1;i<=1;i++)path([[101+i*4,144],[101+i*9,133]]);
    }
  }else if(kind==="trip"){
    text("UP/DOWN",185,96,31);arrow(185,57,1);arrow(185,136,-1);
  }else{
    const acc=kind==="distance",x=acc?73:110;
    arc(x,84,24,2.33,5.62);path([[x-5,82],[x+16,69],[x+9,80]],true);
    if(acc){
      path([[x-18,135],[x-18,124],[x-12,114],[x+12,114],[x+18,124],[x+18,135]]);
      path([[x-19,127],[x+19,127]]);
      [..."DIST"].forEach((s,i)=>text(s,118,60+i*23,22));
    }
    const a=acc?320:235;
    arrow(a-55,73,1);arrow(a-55,118,-1);
    text("RESUME",a+10,73,22);text("OFF",a-10,118,22);
  }
  const map=new THREE.CanvasTexture(el);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}

type Mesh=THREE.Mesh;
type Paint=THREE.MeshStandardMaterial;
const mm=new THREE.Matrix4().makeScale(.001,.001,.001);
function surfaceInk(g:THREE.BufferGeometry,x:number,y:number,z:number,width:number,height:number){
  const p=g.attributes.position,idx=g.index,pts:number[]=[],uv:number[]=[];
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),normal=a.clone(),edge=a.clone();
  for(let i=0;i<(idx?.count??p.count);i+=3){
    a.fromBufferAttribute(p,idx?idx.getX(i):i);
    b.fromBufferAttribute(p,idx?idx.getX(i+1):i+1);
    c.fromBufferAttribute(p,idx?idx.getX(i+2):i+2);
    normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
    if(normal.z>-.34 || Math.abs(a.x-x)>width*.9 || a.z>z+14)continue;
    for(const v of [a,b,c]){
      pts.push(v.x,v.y+.035,v.z-.105);
      uv.push(.5-(v.x-x)/width,.5+((v.y-y)*.951+(v.z-z)*.309)/height);
    }
  }
  const ink=new THREE.BufferGeometry();
  ink.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
  ink.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  ink.computeVertexNormals();
  return ink;
}

function key(w:number,h:number,r:number,depth:number){
  const s=new THREE.Shape();
  for(let i=0;i<4;i++)s.absarc((i===0||i===3?1:-1)*(w/2-r),(i<2?1:-1)*(h/2-r),r,i*Math.PI/2,(i+1)*Math.PI/2);
  const g=new THREE.ExtrudeGeometry(s,{depth,bevelSize:.32,bevelThickness:.34,bevelSegments:3,curveSegments:6});
  g.clearGroups();return g;
}

function fitColumnTrim(mesh:Mesh,plug:boolean) {
  const source=mesh.geometry;
  if(mesh.userData.columnFitted || source.attributes.position.count!==(plug?54:42) ||
    source.index?.count!==(plug?276:198))return;
  const v=new THREE.Vector3(), bounds=new THREE.Box3();
  const pts=Array.from({length:source.attributes.position.count},(_,i)=>{
    const p=v.fromBufferAttribute(source.attributes.position,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
    bounds.expandByPoint(p);
    return p.clone();
  });
  const center=plug?new THREE.Vector3(412.48,618.28,357.31):new THREE.Vector3(432.30,579.50,443.68);
  if(bounds.getCenter(v).distanceTo(center)>.25)return;
  const g=source.clone(),pos=g.attributes.position,local=mesh.matrixWorld.clone().invert().multiply(mm);
  pts.forEach((p,i)=>{
    if(plug){
      // Follow the sloping V19 socket; relieve the two tips below the indicator seal.
      const y=p.y-611,z=p.z-354;
      const wing=THREE.MathUtils.smoothstep(Math.abs(.963*z-.27*y),8,16);
      const relief=(.75+1.65*wing)*THREE.MathUtils.smoothstep(.963*y+.27*z,6,31);
      p.y-=.038*y+.963*relief;
      p.z-=.038*z+.27*relief;
    }else{
      p.x-=1.2;
      p.z+=3.3;
    }
    p.applyMatrix4(local);
    pos.setXYZ(i,p.x,p.y,p.z);
  });
  g.computeBoundingBox();g.computeBoundingSphere();
  mesh.geometry=g;mesh.userData.columnFitted=true;
}

export function prepareStalks(root:THREE.Group, calibrated:(ref:string)=>boolean){
  const extra:Mesh[]=[];
  const find=(id:string)=>root.getObjectByName(id) as Mesh;
  const refs=[...children,turn,cap];
  if(!refs.every(id=>find(id)?.isMesh) || find(marks).geometry.attributes.position.count!==80)return extra;
  root.updateWorldMatrix(true,true);
  const edge=src("110"), lower=src("009");
  if(![cap,lower,src("075"),turn].some(calibrated))fitColumnTrim(find(cap),true);
  if(find(edge)?.isMesh && ![edge,lower,dash+"dashboard__interior_079__part_01",
    dash+"dashboard__interior_041__01__分块01"].some(calibrated))fitColumnTrim(find(edge),false);
  const world=(ref:string)=>{
    const host=find(ref);
    return host.geometry.clone().applyMatrix4(host.matrixWorld).scale(1000,1000,1000);
  };
  const pose=root.matrixWorld.clone().invert().multiply(mm);
  const all=()=>true,acc=(f:FrontFit)=>f.acc;
  const print=[legend("turn"),legend("voice"),legend("wipe"),legend("trip"),legend("standard"),legend("distance"),legend("dry")];
  const anchor=[find(turn).material].flat()[0] as Paint;
  anchor.addEventListener("dispose",()=>print.forEach(map=>map.dispose()));
  const finish=(m:Mesh,hex:number,texture?:(f:FrontFit)=>THREE.Texture)=>{
    m.userData.stalkFinish=(mat:Paint,f:FrontFit)=>{
      mat.metalness=.015;mat.roughness=.63;mat.envMapIntensity=.14;mat.vertexColors=false;
      mat.color.setHex(texture?0xffffff:hex);
      if(texture){
        mat.map=texture(f);mat.alphaTest=.32;
        mat.emissiveMap=mat.map;mat.emissive.setHex(0x333332);mat.emissiveIntensity=.52;
      }
    };
  };
  for(const ref of refs){
    if(ref!==marks)finish(find(ref),ref===cap?0x242528:roots.includes(ref)?0x17181b:0x212226);
  }
  function add(name:string,g:THREE.BufferGeometry,visible:(fit:FrontFit)=>boolean,color=0x212226,texture?:(fit:FrontFit)=>THREE.Texture){
    const mat=new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide});
    if(texture){mat.map=print[0];mat.alphaTest=.32}
    const m=new THREE.Mesh(g.applyMatrix4(pose),mat);
    m.name="Stalk981__"+name;
    Object.assign(m.userData,{garagePartName:turn,ghost:true,preserveGarageMaterial:true,stalkVisible:visible});
    finish(m,color,texture);root.add(m);extra.push(m);
  }
  const old=find(marks);
  const turnInk=surfaceInk(world(turn),482,710,294,40,19);
  old.geometry=turnInk.applyMatrix4(old.matrixWorld.clone().invert().multiply(mm));
  finish(old,0,f=>print[f.voice?1:0]);
  add("wipe",surfaceInk(world(wiper),185,710,292,39,20),all,0,f=>print[f.washer?2:6]);
  add("display",surfaceInk(world(display),208,624,269,37,18),all,0,()=>print[3]);
  const mirror=(ref:string)=>{
    const g=world(ref).scale(-1,1,1).translate(669.7,0,0),ix=g.index!;
    for(let i=0;i<ix.count;i+=3){
      const a=ix.getX(i);ix.setX(i,ix.getX(i+2));ix.setX(i+2,a);
    }
    return g;
  };
  const lever=mirror(display);
  add("text",surfaceInk(lever,461.7,624,269,38,18),cruise,0,f=>print[f.acc?5:4]);
  add("cruise",lever,cruise);
  add("end",mirror(src("088")),cruise,0x333438);
  add("pivot",mirror(roots[2]),cruise,0x17181b);
  add("seal",mirror(src("078")),cruise,0x191a1d);
  add("pin",mirror(src("116")),cruise);
  const out=new THREE.Vector3(-.46,.26,-.86).normalize();
  const u=new THREE.Vector3(out.z,0,-out.x).normalize();
  const face=new THREE.Matrix4().makeBasis(u,out.clone().cross(u),out).setPosition(462.2,623.8,268.55);
  add("distanceFrame",key(8.2,11.5,2,1).translate(0,0,-.65).applyMatrix4(face),acc,0x101114);
  add("distance",key(6.2,7.8,1.3,1.6).translate(0,0,.38).applyMatrix4(face),acc,0x494a4f);
  for(let i=0;i<3;i++)add("rib"+i,key(5.6,.39,.16,.36).translate(0,1.1*i-1.1,2.14).applyMatrix4(face),acc,0x58595e);
  const washer=(f:FrontFit)=>f.washer;
  add("washerBase",key(10.7,6.2,3,2).rotateX(Math.PI/2).rotateY(.38).translate(196,694.3,302),washer,0x101114);
  add("washer",key(9.5,5.2,2.5,2.2).rotateX(Math.PI/2).rotateY(.38).translate(196,692.7,302),washer,0x393a3c);
  return extra;
}
