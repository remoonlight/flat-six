import * as THREE from "three";
import { outletColour } from "./console-cluster-981";
import type { FrontFit } from "./exterior-981";

const dash = "Cabin__dashboard__", air = dash+"airVent__", panel = dash+"dashboard__interior_";
const src = dash+"Source__hq_body_116_T__part_";
const door = (side:string) => "Cabin__door-trim__"+side+"DoorTrim__interior_";
const cap = (side:string) => door(side)+"064__corrected__part_004";
const tail = (side:string) => door(side)+"079__01";
const left=air+"left__combined__assembly", right=air+"right__combined__assembly";
const wheels=panel+"058__01", shadow=panel+"007__01", patch=panel+"056__01";
const lower=panel+"079__part_01", bezel=panel+"079__part_05", glove=panel+"079__part_06";
const pillars = [panel+"079__part_03", panel+"079__part_04"];
const windshield="Cabin__liner__981__windshield";
export const headerRefs=[windshield+"InnerFrame__C",windshield+"InnerFrame__R"];
export const postBacks=["L","R"].map(s=>windshield+"PillarBack__"+s);
export const roofSocket=windshield+"Socket__C";
export const gpsRefs=["L","R","C","Frame"].map(id=>windshield+"GPS__"+id);
export const isUpperPillar = (ref:string) => gpsRefs.includes(ref) || ref===roofSocket || pillars.includes(ref) || headerRefs.includes(ref) || postBacks.includes(ref);
const cameraHeader=(fit:FrontFit)=>(fit.version==="spyder" || fit.year>=2015) &&
  (fit.signs || fit.highBeam || fit.lampPr==="800");
export function gpsVisible(ref:string,fit:FrontFit) {
  const index=gpsRefs.indexOf(ref);
  return index<0 ? undefined : (index>=2)===cameraHeader(fit);
}
const beigePillar = (fit:FrontFit) => fit.version!=="spyder" && fit.cabin.code==="7J0";
export function upperPillarPart(ref:string, fit:FrontFit):DashPart|undefined {
  const gps=gpsRefs.indexOf(ref);
  if(gps>=0){
    if(!gpsVisible(ref,fit))return;
    const spy=fit.version==="spyder";
    const pos=(spy?"807-050 · ":"807-055 · ")+(spy?["9","(10)","10","3"][gps]:14+gps);
    const name=["左侧 GPS 天线护盖","右侧 GPS 天线护盖","GPS 天线护盖总成","GPS 天线护盖固定框"][gps];
    const oem="981.555."+["525.00","526.00","525.01","825.01"][gps]+"1E0";
    return {name,pos:pos+(gps>=2?" · PR 631/632/852":""),oem};
  }
  if (ref===roofSocket) {
    const spy=fit.version==="spyder";
    return {name:"风挡框软篷锁座",pos:spy?"807-050 · 7":"807-055 · 12",oem:spy?"991.561.235.045Q0":"991.561.235.025Q0"};
  }
  const side=headerRefs.indexOf(ref);
  if (side>=0) {
    const spy=fit.version==="spyder", camera=cameraHeader(fit);
    const pr=[fit.signs?"631":"",fit.highBeam || fit.lampPr==="800"?"632/852":""].filter(Boolean).join("/");
    const color=!camera && beigePillar(fit)?"4H0":"1E0";
    return {name:(side?"右":"左")+"侧风挡框饰板",
      pos:(spy?"807-050 · 2":"807-055 · 8")+(camera?" · PR "+pr:""),
      oem:"981.555."+(side?"060":"059")+(camera?".02":".03")+color,
      alternate:!spy && !camera && fit.cabin.code==="DM5"?"UD/UG/UJ 为 1E0，US 为 4H0，须按车辆数据确认":""};
  }
  if(!pillars.includes(ref))return;
  const left=ref===pillars[0], spy=fit.version==="spyder";
  const color=beigePillar(fit)?"4H0":"1E0";
  return {
    name:(left?"左":"右")+"侧 A 柱上饰板",
    pos:(spy?"807-050":"807-055")+" · "+(left?"1":"(1)"),
    oem:"981.555."+(left?"181":"182")+(spy?".06":".05")+color,
    alternate:!spy && fit.cabin.code==="DM5"?"UD/UG/UJ 为 1E0 黑色，US 为 4H0 卢克索米色，须按车辆数据确认":""
  };
}
const lever=panel+"092__01__part_003", keyway=panel+"092__01__part_006", barrel=panel+"092__01__part_009";
const owners = new Map<string,string>();
postBacks.forEach((key,i)=>owners.set(key,pillars[i]));
function group(owner:string, ...refs:string[]) {
  for(const ref of refs) owners.set(ref,owner);
}
const pieces=(id:string,...suffix:string[])=>suffix.map(n=>panel+id+"__01__part_"+n);
const stray = ["009__01__part_036","009__01__part_037","086__01__part_009"].map(k=>door("left")+k);
group(left,wheels,air+"left__source114_inner",src+"069",right+"__part_001",
  ...pieces("083","006","017","019"),...pieces("086","007","008"),...stray);
group(right,src+"071",...pieces("083","007","016","018"),
  ...["004","013","019","021","026","033","034"].map(k=>right+"__part_"+k));
group(glove,patch,bezel,src+"057",lever);
group(barrel,keyway);
const top = panel+"_assembly", topSeed = "981-98155210120";
const seam = panel+"016__01", stamp = panel+"013__01";
const lips = ["012","013"].map(n=>panel+"064__corrected__part_"+n);
group(top,shadow,stamp,seam,...lips);
export const dashLip = (ref:string) => lips.includes(ref);
export const stockDash = (ref:string, skus:readonly string[]) =>
  ref===seam && skus.length===1 && skus[0]===topSeed;

const lowerPassenger=panel+"lowerPassenger__098";
const boxL=panel+"055__01",boxR=boxL+"__right";
const [lidL,lidR,gripL,gripR]=["008","009","016","017"].map(n=>panel+"064__corrected__part_"+n);
const sunlight=panel+"062__01",columnEdge=src+"110";
group(lidL,gripL);
group(lidR,gripR);

const fuseColours:Partial<Record<FrontFit["cabin"]["code"],[string,string]>>={
  A11:["A75","1E0"],DK4:["A75","1E0"],"7J0":["T75","4H0"],DM5:["T75","4H0"],DTO:["T75",""],
  "9B0":["D75","1E0"],DJ6:["D75","1E0"],"6A0":["G75","1E0"],OV5:["G75","1E0"],
  OA1:["C75","1E0"],"6J0":["R75","1E0"],N12:["N10","1E0"],
  GMJ:["C75","1E0"],GNJ:["C75","1E0"],GPJ:["C75","1E0"],GMG:["E75","OV4"],
  DSP:["A75",""],DSN:["A75",""],DJS:["A75",""]
};
function fuseColour(f:FrontFit,lid:boolean){
  return f.version==="spyder" ? (lid?"1E0":"A75") : fuseColours[f.cabin.code]?.[lid?1:0]??"";
}

function fusePart(ref:string,f:FrontFit):DashPart|undefined {
  const lid=ref===lidL || ref===lidR;
  if(!lid && ref!==boxL && ref!==boxR)return;
  const left=ref===boxL || ref===lidL,spy=f.version==="spyder";
  const colour=fuseColour(f,lid),side=left?"左":"右";
  const number=lid ? (left?(spy?"421.03":"621.01"):(spy?"622.02":"622.01"))
    : left?"101.01":spy?"102.02":"102.01";
  const assembly=lid && left && !spy && f.year<=2014
    ? "同图位另列总成 991.555.421."+(f.year<2013?"01（已停用）":"02")+"，请按车辆数据核对" : "";
  return {name:side+(lid?"保险丝盒盖板":"保险丝盒饰板"),
    pos:"807-010 · "+(lid?"6":"3")+" · "+side+"侧",oem:"991.555."+number+colour,
    oldSeed:lid?"981-99155542102":left?"981-99155510101":undefined,
    alternate:[assembly,colour?"":"颜色后缀待核对"].filter(Boolean).join("；")};
}

function prepareFusePanels(root:THREE.Group,extra:THREE.Mesh[]){
  const both=root.getObjectByName(boxL);
  if(both instanceof THREE.Mesh && !root.getObjectByName(boxR) &&
     both.geometry.attributes.position.count===616 && both.geometry.index?.count===3252){
    extra.push(...divide(both,2,p=>p.x>0?boxL:boxR));
  }
  for(const ref of [boxL,boxR,lidL,lidR,gripL,gripR,sunlight,columnEdge]){
    const m=root.getObjectByName(ref);
    if(!(m instanceof THREE.Mesh))continue;
    m.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial,f:FrontFit)=>{
      const optical=ref===sunlight;
      const lid=ref===lidL || ref===lidR || ref===gripL || ref===gripR;
      const colour=fuseColour(f,lid);
      const dark=colour==="1E0" || colour==="A75" || ref===columnEdge;
      mat.color.set(optical?"#17181b":dark?"#1a1a1c":f.cabin.layout==="two-tone"?f.cabin.secondaryHex:f.cabin.primaryHex);
      mat.map=mat.normalMap=mat.roughnessMap=mat.metalnessMap=null;
      mat.vertexColors=false;mat.metalness=0;mat.roughness=optical ? .32 : lid ? .66 : .82;
    };
  }
}

const upperColours: Partial<Record<FrontFit["cabin"]["code"],string>> = {
  GMJ:"OU4", GNJ:"OU4", GPJ:"OU4", GMG:"GMF", GNG:"GNF", GPG:"GPF", DTO:"DTK", DSP:"A11",
};
function spyderTopColour(f:FrontFit){
  if(f.cabin.upholstery==="leatherette")return "DK4";
  if(f.cabin.code==="N12")return f.chrono?"N12":"";
  if(f.cabin.code==="DSN")return f.chrono?"DSK":"";
  if(f.cabin.code==="DJS")return f.chrono?"DSL":"";
  return "A11";
}

function upperTint(f:FrontFit){
  return f.version==="spyder" && f.cabin.code!=="N12" ? "#1a1a1c" : f.cabin.primaryHex;
}

function upperPart(f:FrontFit):DashPart {
  const {layout,code,upholstery}=f.cabin;
  const spy=f.version==="spyder", leather=upholstery!=="leatherette";
  const pack=!spy && layout==="package";
  const variant=leather ? (f.chrono?"22":"20") : pack ? (f.chrono?"16":"11") : (f.chrono?"14":"10");
  const colour=spy ? spyderTopColour(f) :
    code==="DSN" ? (f.chrono?"DSK":"") : code==="DJS" ? (f.chrono?"HAG":"") : upperColours[code] ?? code;
  const pr=["098",leather?"981":pack?"980":null,f.chrono].filter(Boolean).join("/");
  return {
    name:"仪表板上部 · "+(leather?"真皮":"凝塑")+(f.chrono?" · 带计时器":""),
    pos:"809-000 · 1 · PR "+pr,
    oem:spy && !colour?"":"981.552.101."+variant+colour, oldSeed:topSeed,
    alternate:!colour?"此配色仅列有计时器的版本，颜色后缀待核对":
      !spy && variant==="10"?"同图位另列 981.552.101.30"+colour+"，需按车辆数据确认":undefined,
  };
}


export const dashOwner=(ref:string)=>owners.get(ref);
export const dashFragment=(ref:string)=>ref===lowerPassenger || ref===boxR || ref===cap("right") || stray.includes(ref);

function face(fit:FrontFit){
  if(fit.version==="spyder" || fit.cabin.layout==="gts")return "Alcantara";
  return fit.cabin.upholstery==="leather"?"真皮":"标准";
}
type DashPart={name:string;pos:string;oem:string;oldSeed?:string;alternate?:string};
const endColours:Partial<Record<FrontFit["cabin"]["code"],string>> = {
  A11:"1E0", DK4:"1E0", "9B0":"6L0", DJ6:"6L0", "7J0":"4H0", DM5:"4H0",
  "6A0":"2F0", OV5:"2F0", "6J0":"7N0", N12:"OW5", OA1:"OP1",
  GMG:"OP1", GMJ:"OP1", GNG:"OP1", GNJ:"OP1", GPG:"OP1", GPJ:"OP1",
};
function endColour(f:FrontFit) {
  const {code,layout}=f.cabin;
  if(f.version==="spyder")return code==="N12"?"OW5":"5Q0";
  if(layout==="gts")return f.year>=2013?"1E0":"";
  return endColours[code]??"";
}

export function dashPart(ref:string,fit:FrontFit):DashPart|undefined {
  const spy=fit.version==="spyder", early=fit.year<=2012;
  if(ref===top)return upperPart(fit);
  if(ref===sunlight)return {name:"阳光传感器",pos:"903-005 · 7"+(spy?" · 572/573":""),oem:"991.653.243.00"};
  if(ref===columnEdge)return {name:"转向柱左侧封边",pos:"驾驶侧仪表板下沿",oem:"",alternate:"是否随下饰板供货待核对"};
  const fuse=fusePart(ref,fit);
  if(fuse)return fuse;
  if(ref===left || ref===right){
    const burmester=fit.doorAudio==="682" && (fit.year>=2014 || spy);
    if(fit.doorAudio==="682" && !burmester)return {name:(ref===left?"左":"右")+"侧出风口",pos:"809-005 · 17",
      oem:"",oldSeed:"981-98155213100",alternate:"682 仅列自 2014 车型年起，需核对车辆数据"};
    return {name:(ref===left?"左":"右")+"侧出风口"+(burmester?" · Burmester":""),
      pos:"809-005 · 17"+(fit.doorAudio?" · "+fit.doorAudio:""),
      oem:"981.552.131."+(burmester?"05":"04")+outletColour(fit,true),oldSeed:"981-98155213100",
      alternate:spy || burmester?"":"同图位另列 981.552.131.00，旧版 PET 另有 .02，需按内饰及车辆数据核对"};
  }
  const figure="809-010 · ";
  if(ref===glove || ref===lower) {
    const box=ref===glove, finish=face(fit),leather=finish==="真皮",suede=finish==="Alcantara";
    const number=box ? spy?"204.95":suede?"204.92":leather?(early?"204.05":"204.07"):(early?"204.06":"204.08")
      : suede?"201.91":leather?(early?"201.05":"201.11"):(early?"201.07":"201.10");
    const code=fit.cabin.code;
    const colour=leather && !early && ["A11","9B0","7J0","6A0","OA1","6J0","N12"].includes(code) ? code : "";
    return {name:(box?"手套箱总成":"驾驶侧仪表板下饰板")+" · "+finish,pos:figure+(box?"9":"1")+" · 098",
      oem:"991.552."+number+colour,oldSeed:box?"981-99155240500":"981-99155220105"};
  }
  if(ref===lowerPassenger)return {name:"副驾驶侧仪表板下遮板",pos:figure+"22 · 098",oem:"991.552.414.00"};
  if(ref===barrel)return {name:"手套箱锁芯",pos:figure+"16",oem:"996.552.915.01",alternate:"订购时需提供底盘号码"};
  if(ref===cap("left") || ref===cap("right")){
    const l=ref===cap("left"), colour=endColour(fit);
    return {name:(l?"左":"右")+"仪表板端部挡板",pos:figure+(l?"8":"(8)")+(spy?" · Spyder":early?" · 至 MY2012":" · MY2013 起"),
      oem:"991.552."+(l?"405.":"406.")+(spy?"02":early?"00":"01")+colour,
      alternate:!colour?"颜色后缀需按车辆数据核对":spy && colour==="OW5"
        ?"内饰 24 · 左右同列 OW5，左侧色名与右侧不一致，请核对原件":undefined};
  }
  if(ref===tail("left") || ref===tail("right"))return {name:(ref===tail("left")?"左":"右")+"仪表板侧围饰件",
    pos:"仪表板侧围",oem:"",oldSeed:"981-99155240500",alternate:"与 809-010 图位 8 端部挡板分开点选，独立订购号待核对"};
}

function points(m:THREE.Mesh) {
  const pos=m.geometry.getAttribute("position");
  return Array.from({length:pos.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld));
}

function section(g:THREE.BufferGeometry,indices:number[]){
  const ids=[...new Set(indices)],lookup=new Map(ids.map((id,i)=>[id,i]));
  const piece=new THREE.BufferGeometry();
  for(const [name,a] of Object.entries(g.attributes)){
    const data=[];
    for(const id of ids)for(let i=0;i<a.itemSize;i++)data.push(a.getComponent(id,i));
    piece.setAttribute(name,new THREE.Float32BufferAttribute(data,a.itemSize));
  }
  piece.setIndex(indices.map(i=>lookup.get(i)!));piece.addGroup(0,indices.length,0);
  piece.computeBoundingSphere();piece.computeBoundingBox();
  return piece;
}

// V19: bridge the original eight-point cutout to the 28-point outer lip, not across the latch.
function openRecess(mask:THREE.Mesh,lip:THREE.Mesh,cover:THREE.Mesh,body:THREE.Mesh) {
  const a=points(mask),b=points(lip),c=points(cover),ix=cover.geometry.index;
  if(a.length!==8 || b.length!==283 || c.length!==106 || !ix)return;
  const edge=[78,202,194,187,185,184,182,176,171,169,162,168,167,158,159,160,114,108,102,96,92,91,88,87,86,85,80,79];
  const outer=[0,2,4,6,7,5,3,1].map(i=>a[i]),inner=edge.map(i=>b[i]);
  const project=(p:THREE.Vector3)=>new THREE.Vector2(p.x,p.y-p.z);
  const ring=[...outer,...inner],stops=[26,22,20,18,14,13,11,6];
  const faces=stops.flatMap((first,i)=>{
    const next=(i+1)%outer.length, strip=[i,next];
    for(let j=stops[next];;j=(j+1)%inner.length){
      strip.push(outer.length+j);
      if(j===first)break;
    }
    return THREE.ShapeUtils.triangulateShape(strip.map(k=>project(ring[k])),[]).map(t=>t.map(k=>strip[k]));
  });
  if(faces.length!==36)return;
  const keep:number[]=[];
  for(let i=0;i<ix.count;i+=3){
    const tri=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    if(tri.every(id=>c[id].y>.65))keep.push(...tri);
  }
  if(keep.length!==210)return;
  const inv=mask.matrixWorld.clone().invert(),g=new THREE.BufferGeometry();
  g.setFromPoints(ring.map(p=>p.clone().applyMatrix4(inv)));
  const reverse=inv.determinant()>0;
  g.setIndex(faces.flatMap(([i,j,k])=>reverse?[k,j,i]:[i,j,k]));
  g.addGroup(0,faces.length*3,0);
  const positions=points(body),normals=body.geometry.getAttribute("normal");
  const rotation=new THREE.Matrix3().getNormalMatrix(inv.clone().multiply(body.matrixWorld));
  const ends=a.map(u=>{
    const i=positions.reduce((best,q,id)=>q.distanceToSquared(u)<positions[best].distanceToSquared(u)?id:best,0);
    return new THREE.Vector3().fromBufferAttribute(normals,i).applyNormalMatrix(rotation);
  });
  const v=(p:THREE.Vector3)=>p.y-p.z;
  const smooth=ring.flatMap(p=>{
    const across=(p.x-a[1].x)/(a[0].x-a[1].x);
    const row=(k:number)=>v(a[k+1])*(1-across)+v(a[k])*across;
    const normal=(k:number)=>ends[k+1].clone().lerp(ends[k],across);
    const k=v(p)<row(2)?0:v(p)<row(4)?2:4;
    return normal(k).lerp(normal(k+2),THREE.MathUtils.clamp((v(p)-row(k))/(row(k+2)-row(k)),0,1)).normalize().toArray();
  });
  g.setAttribute("normal",new THREE.Float32BufferAttribute(smooth,3));
  mask.geometry=g;
  cover.geometry=section(cover.geometry,keep);
}

function divide(m:THREE.Mesh, count:number, owner:(p:THREE.Vector3)=>string) {
  const p=points(m),g=m.geometry,ix=g.index;
  const added:THREE.Mesh[]=[];
  if(!ix || !m.parent)return added;
  const buckets=new Map<string,number[]>();
  for(let i=0;i<ix.count;i+=3){
    const tri=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    const key=owner(p[tri[0]]);
    if(tri.some(id=>owner(p[id])!==key))return added;
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key)!.push(...tri);
  }
  if(buckets.size!==count || !buckets.has(m.name))return added;
  for(const [ref,indices] of buckets){
    const target=ref===m.name?m:m.clone(false);
    target.geometry=section(g,indices);
    if(target===m)continue;
    target.name=ref===boxR?boxR:m.name+"__"+(ref===glove?"gloveSide":ref.slice(air.length).split("__")[0]);
    target.userData.garagePartName=ref;target.userData.preserveGarageMaterial=true;
    target.material=Array.isArray(m.material)?m.material.map(a=>a.clone()):m.material.clone();
    m.parent.add(target);added.push(target);
  }
  return added;
}

function grain(bin:THREE.Mesh) {
  const data=new Uint8Array(128*128*4);
  let seed=981;
  for(let i=0;i<data.length;i+=4){
    seed=Math.imul(seed,1664525)+1013904223|0;
    data.fill(211+(seed>>>27),i,i+3);data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,128,128);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  [bin.material].flat()[0].addEventListener("dispose",()=>texture.dispose());
  return texture;
}

// PET 809-010 #22, rectified outline fitted to the V19 glove box (mm, not measured).
function passengerShield(root:THREE.Group, grainMap:THREE.Texture) {
  const inverse=root.matrixWorld.clone().invert();
  const vertices:number[]=[],uv:number[]=[],faces:number[]=[];
  const ring=(points:THREE.Vector2[],height=0)=>{
    const start=vertices.length/3;
    for(const {x:u,y:v} of points){
      const point=new THREE.Vector3(-150-.843*u+.125*v,400.8+.035*u-.026*v+height,601+v);
      vertices.push(...point.multiplyScalar(.001).applyMatrix4(inverse).toArray());
      uv.push(u/55,v/55);
    }
    return {points,start};
  };
  type Loop=ReturnType<typeof ring>;
  const round=(xy:number[][],radius:number,height=0,inset=0)=>{
    const path=xy.map(([u,v])=>new THREE.Vector2(u,v));
    const corners=path.map((p,i)=>{
      if(!inset)return p;
      const a=path[(i+path.length-1)%path.length].clone().sub(p).normalize();
      const b=path[(i+1)%path.length].clone().sub(p).normalize();
      return p.clone().addScaledVector(a.clone().add(b),inset/(a.y*b.x-a.x*b.y));
    });
    const points:THREE.Vector2[]=[];
    corners.forEach((p,i)=>{
      const a=corners[(i+corners.length-1)%corners.length].clone().sub(p);
      const b=corners[(i+1)%corners.length].clone().sub(p);
      const r=Math.min(radius,.36*a.length(),.36*b.length());
      a.normalize();b.normalize();
      a.multiplyScalar(r);b.multiplyScalar(r);
      for(let j=0;j<=4;j++){
        const t=j/4;
        points.push(p.clone().addScaledVector(a,(1-t)**2).addScaledVector(b,t*t));
      }
    });
    return ring(points,height);
  };
  const circle=(u:number,v:number,r:number,h:number)=>ring(Array.from({length:24},(_,i)=>{
    const t=i*Math.PI/12;
    return new THREE.Vector2(u+r*Math.cos(t),v+r*Math.sin(t));
  }),h);
  const surface=(outer:Loop,...holes:Loop[])=>{
    const ids=[outer,...holes].flatMap(s=>s.points.map((_,i)=>s.start+i));
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(outer.points,holes.map(s=>s.points)))
      faces.push(ids[a],ids[b],ids[c]);
  };
  const slope=(outer:Loop,inner:Loop)=>{
    outer.points.forEach((_,i)=>{
      const j=(i+1)%outer.points.length,a=outer.start,b=inner.start;
      faces.push(a+i,a+j,b+i,b+i,a+j,b+j);
    });
  };
  const holes:Loop[]=[];
  const boss=(x:number,y:number,z=0)=>{
    const foot=circle(x,y,14,z),seat=circle(x,y,10,z+3.6),bore=circle(x,y,4.6,z+3.6);
    slope(foot,seat);slope(seat,bore);holes.push(bore);
    return foot;
  };
  const outline=round([[0,0],[452,-2],[456,11],[470,15],[479,22],[499,22],[472,68],
    [473,136],[460,141],[461,146],[473,142],[473,154],[457,160],[458,166],[465,164],
    [320,230],[165,230],[150,238],[119,238],[107,230],[0,231],[-10,197],[2,170],[-3,131],
    [-26,121],[-19,109],[-30,73],[16,70]],8);
  const ports=[
    round([[19,76],[61,74],[64,106],[25,108]],12),
    round([[245,79],[291,74],[301,101],[266,105]],12),
    round([[302,76],[363,72],[369,81],[311,100]],10)
  ];
  const lip=[[21,8],[423,6],[441,54],[355,68],[25,65]];
  const base=round(lip,18),crown=round(lip,15,15,10);
  slope(base,crown);
  surface(crown,boss(77,40,15),boss(307,42,15));
  const web=[[30,206],[104,201],[190,183],[222,174],[116,93],[125,83],[237,169],
    [278,153],[192,89],[200,78],[291,146],[328,121],[369,92],[426,69],[431,80],
    [376,103],[349,122],[425,172],[417,182],[337,130],[302,155],[344,186],[336,196],
    [288,162],[249,179],[285,207],[277,217],[234,184],[194,196],[105,214],[31,218]];
  const rib=round(web,5),crest=round(web,4,4,3);
  slope(rib,crest);surface(crest);
  const tongue=[[116,217],[153,216],[147,235],[121,235]];
  const tab=round(tongue,5),tip=round(tongue,4,15,3);
  slope(tab,tip);surface(tip);
  surface(outline,...ports,base,rib,tab,boss(91,83),boss(21,159),boss(396,115));
  const count=vertices.length/3;
  const drop=new THREE.Vector3(0,-.0024,0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(inverse));
  for(let i=0;i<count;i++){
    vertices.push(vertices[3*i]+drop.x,vertices[3*i+1]+drop.y,vertices[3*i+2]+drop.z);
    uv.push(uv[i*2],uv[i*2+1]);
  }
  for(let i=faces.length-3;i>=0;i-=3)faces.push(faces[i]+count,faces[i+2]+count,faces[i+1]+count);
  for(const loop of [outline,...ports,...holes]){
    loop.points.forEach((_,i)=>{
      const a=loop.start+i,b=loop.start+(i+1)%loop.points.length;
      if(loop===outline)faces.push(a,a+count,b,b,a+count,b+count);
      else faces.push(a,b,a+count,b,b+count,a+count);
    });
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);geometry.computeVertexNormals();
  const shield=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:grainMap,color:0x444447,roughness:.94}));
  shield.name=lowerPassenger;
  shield.userData.preserveGarageMaterial=true;
  root.add(shield);
  return shield;
}

function topSeam(root:THREE.Group, cover:THREE.Mesh, skin:THREE.Mesh) {
  const edge=points(cover), ix=skin.geometry.index;
  if(edge.length!==72 || !ix || ix.count!==46512)return;
  // V19: mate the insert's outer rim to the two sides and front edge of the dashboard cutout.
  const insert=[11104,11084,11082,11081,11078,11076,11073,11070,11067,11064,11061,11058,11057,11056,11054,11051,11048,11045,11042,11039,11036,11033,11030,11026,11024,11023,11025,11020,11015,11012,11009,11006,11003,11000,10997,10994,10991,10988,10985,10982,10979,10976,10972,10969];
  const aperture=[992,3742,1010,5127,1024,6499,1255,7269,1253,7270,1254,7955,1259,4518,1266,7431,1278,7430,1290,6740,1293,8125,1298,5362,1299,6168,1303,8248,2742,6131,2747,7563,2748,8148,2753,4743,2756,6723,2768,5326,2776,8079,2793,8082];
  const world=points(skin);
  if(world.length!==11298 || insert.some((id,i)=>world[id].distanceTo(world[aperture[i]])>.008))return;
  const shell=skin.geometry.clone();
  for(const attr of [shell.attributes.position,shell.attributes.normal]){
    insert.forEach((id,i)=>{
      const j=aperture[i];
      attr.setXYZ(id,attr.getX(j),attr.getY(j),attr.getZ(j));
    });
  }
  skin.geometry=shell;
  insert.forEach((id,i)=>world[id].copy(world[aperture[i]]));
  const path:THREE.Vector3[]=[];
  const floor=cover.geometry.clone(), local=cover.matrixWorld.clone().invert();
  for(let i=0;i<edge.length;i+=2){
    const p=edge[i].clone().lerp(edge[i+1],.5);
    path.push(p);
    for(const j of [i,i+1]){
      const v=edge[j].clone().lerp(p,-.65);
      v.y-=.0021;
      v.applyMatrix4(local);
      floor.attributes.position.setXYZ(j,v.x,v.y,v.z);
    }
  }
  floor.computeBoundingBox();floor.computeBoundingSphere();
  cover.geometry=floor;
  cover.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial)=>{
    mat.color.setHex(0x161516);mat.roughness=.84;mat.metalness=0;
  };

  const pts=world, triangles:number[]=[];
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    if(pts[a].y>.712 && pts[a].x<-.14 && pts[a].x>-.54) triangles.push(a,b,c);
  }
  const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0)),hit=new THREE.Vector3();
  function seat(p:THREE.Vector3){
    ray.origin.set(p.x,p.y+.006,p.z);
    let y=-Infinity;
    for(let i=0;i<triangles.length;i+=3){
      const a=pts[triangles[i]],b=pts[triangles[i+1]],c=pts[triangles[i+2]];
      if(p.x<Math.min(a.x,b.x,c.x) || p.x>Math.max(a.x,b.x,c.x) ||
         p.z<Math.min(a.z,b.z,c.z) || p.z>Math.max(a.z,b.z,c.z))continue;
      if(ray.intersectTriangle(a,b,c,false,hit)) y=Math.max(y,hit.y);
    }
    if(y<p.y-.004)return false;
    p.y=y+.00012;
    return true;
  }
  const vertices:number[]=[],uv:number[]=[],faces:number[]=[];
  const curve=new THREE.CatmullRomCurve3(path.slice(1,-1)), inverse=root.matrixWorld.clone().invert();
  const steps=Math.ceil(curve.getLength()/.003);
  for(const sign of [-1,1]){
    let prev=-1, length=0, last:THREE.Vector3|undefined;
    for(let i=0;i<=steps;i++){
      const p=curve.getPointAt(i/steps),dir=curve.getTangentAt(i/steps);
      const normal=new THREE.Vector3(dir.z,0,-dir.x).normalize().multiplyScalar(sign);
      const a=p.clone().addScaledVector(normal,.0034),b=p.clone().addScaledVector(normal,.00435);
      if(!seat(a)||!seat(b)){prev=-1;continue}
      if(last)length+=last.distanceTo(a);
      last=a.clone();
      const n=vertices.length/3;
      vertices.push(...a.applyMatrix4(inverse).toArray(),...b.applyMatrix4(inverse).toArray());
      uv.push(length/.004,0,length/.004,1);
      if(prev>=0)faces.push(prev,prev+1,n,n,prev+1,n+1);
      prev=n;
    }
  }
  if(!faces.length)return;
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(faces);g.computeVertexNormals();
  const canvas=document.createElement("canvas");
  canvas.width=96;canvas.height=24;
  const c=canvas.getContext("2d")!;
  c.lineWidth=11;c.lineCap="round";c.strokeStyle="#fff";
  c.beginPath();c.moveTo(18,10);c.lineTo(78,14);c.stroke();
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=THREE.RepeatWrapping;map.anisotropy=4;
  [cover.material].flat()[0].addEventListener("dispose",()=>map.dispose());
  const thread=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map,alphaTest:.32,roughness:.82,side:THREE.DoubleSide}));
  thread.name="Dash981__passengerThread";
  thread.raycast=()=>{};
  Object.assign(thread.userData,{garagePartName:top,preserveGarageMaterial:true,ghost:true,
    dashboardFinish:(mat:THREE.MeshStandardMaterial,f:FrontFit)=>{
      mat.visible=f.cabin.upholstery!=="leatherette";
      mat.color.set(f.cabin.layout==="gts" ? f.cabin.stitchHex : upperTint(f));
      if(f.cabin.layout!=="gts")mat.color.lerp(new THREE.Color(0x85817a),.08);
    }});
  root.add(thread);
  return thread;
}


// V19 installed seam samples (height, forward overlap + clearance), in mm.
const endProfile=[[457,5.6],[484,7.1],[536,9],[568,18],[639,27],[656,36]];
function fitEndPanel(panel:THREE.Mesh, surround:THREE.Mesh, sign:number) {
  if(panel.userData.endFitted || panel.geometry.index?.count!==1920 ||
     panel.geometry.attributes.position.count!==337 || surround.geometry.index?.count!==456 ||
     surround.geometry.attributes.position.count!==95)return;
  const pts=points(panel), box=new THREE.Box3().setFromPoints(pts);
  const rim=new THREE.Box3().setFromPoints(points(surround));
  if(Math.abs(box.max.z-.6123)>.0005 || Math.abs(box.min.y-.4575)>.0005 ||
     Math.abs(box.getCenter(new THREE.Vector3()).x-sign*.6814)>.0005 ||
     Math.abs(rim.min.z-.5179)>.0005 || Math.abs(rim.max.y-.7582)>.0005)return;
  const g=panel.geometry.clone(), pos=g.attributes.position, local=panel.matrixWorld.clone().invert();
  pts.forEach((p,i)=>{
    const y=THREE.MathUtils.clamp(p.y*1000,457,656);
    const j=endProfile.findIndex(([h],k)=>k>0 && y<=h);
    const [a,u]=endProfile[j-1], [b,v]=endProfile[j];
    p.z-=THREE.MathUtils.lerp(u,v,(y-a)/(b-a))*.001*THREE.MathUtils.smoothstep(p.z,.48,.56);
    p.x+=sign*.0023;
    p.applyMatrix4(local);
    pos.setXYZ(i,p.x,p.y,p.z);
  });
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  panel.geometry=g;
  panel.userData.endFitted=true;
}

export function prepareDashboard(root:THREE.Group,calibrated:(ref:string)=>boolean) {
  root.updateWorldMatrix(true,true);
  const get=(name:string)=>root.getObjectByName(name) as THREE.Mesh|undefined;
  for(const ref of [...pillars,...postBacks,...headerRefs,roofSocket,...gpsRefs]){
    const pillar=get(ref);
    if(pillar?.isMesh)pillar.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial,fit:FrontFit)=>{
      const beige=ref!==roofSocket && !gpsRefs.includes(ref) && beigePillar(fit) && !(headerRefs.includes(ref) && cameraHeader(fit));
      mat.color.set(beige?fit.cabin.primaryHex:"#1a1a1c");
      mat.map=null;mat.metalness=0;mat.roughness=.8;
      mat.normalScale.setScalar(.10);
    };
  }
  const bin=get(glove),mask=get(patch),lip=get(bezel),cover=get(shadow),roller=get(wheels),end=get(tail("right"));
  if(bin?.isMesh && mask?.isMesh && lip?.isMesh && cover?.isMesh)openRecess(mask,lip,cover,bin);
  const extra=roller?.isMesh?divide(roller,4,p=>p.x>.3?wheels:p.x<-.3?right:
    air+(p.x>0?"centerLeft":"centerRight")+"__combined__assembly"):[];
  prepareFusePanels(root,extra);
  if(end?.isMesh && end.geometry.getAttribute("position").count===243){
    const p=points(end),ix=end.geometry.index;
    if(ix){
      const shell=new Set(p.map((v,i)=>v.x<-.70?i:-1).filter(i=>i>=0));
      let changed=true;
      while(changed){
        changed=false;
        for(let i=0;i<ix.count;i+=3){
          const t=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
          if(t.some(n=>shell.has(n)))for(const n of t)if(!shell.has(n)){shell.add(n);changed=true}
        }
      }
      const side=new Set([...shell].map(n=>p[n].toArray().map(v=>v.toFixed(5)).join()));
      extra.push(...divide(end,2,v=>side.has(v.toArray().map(x=>x.toFixed(5)).join())?end.name:glove));
    }
  }
  for(const side of ["left","right"]){
    const panel=get(cap(side)),surround=get(tail(side));
    if(panel?.isMesh && surround?.isMesh && !calibrated(cap(side)) && !calibrated(tail(side)))
      fitEndPanel(panel,surround,side==="left"?1:-1);
  }
  const surface=get(top),label=get(stamp);
  if(surface?.isMesh && cover?.isMesh){
    const thread=topSeam(root,cover,surface);
    if(thread)extra.push(thread);
  }
  for(const ref of [top,seam,...lips]){
    const skin=get(ref);
    if(skin?.isMesh)skin.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial,f:FrontFit)=>{
      const original=mat.userData.garageInteriorSurface?.hex;
      mat.color.set(f.version==="spyder"?upperTint(f):original??f.cabin.primaryHex);
    };
  }
  if(label?.isMesh)label.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial,f:FrontFit)=>{
    mat.color.set(upperTint(f));
    mat.metalness=0;mat.roughness=f.cabin.upholstery==="leatherette" ? .62 : .54;
    mat.normalScale.setScalar(1.2);
  };
  const grainMap=bin?.isMesh?grain(bin):null;
  if(grainMap && !get(lowerPassenger))extra.push(passengerShield(root,grainMap));
  root.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    const ref=m.userData.garagePartName??m.name,owner=owners.get(ref)??ref;
    const fascia=owner===glove || owner===lower;
    const vent=m.name===left || m.name===right;
    const side=ref===cap("left") || ref===cap("right") || ref===tail("left") || ref===tail("right");
    if(!fascia && !side && !vent && owner!==barrel)return;
    const skin=fascia && ref!==lever && ref!==src+"057" && ref!==bezel;
    if(skin){
      const uv=points(m).flatMap(p=>[p.x*18,(p.y-p.z)*13]);
      m.geometry=m.geometry.clone();
      m.geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    }
    m.userData.dashboardFinish=(mat:THREE.MeshStandardMaterial,fit:FrontFit)=>{
      const style=face(fit), suede=style==="Alcantara";
      const lowerHex=fit.cabin.layout==="two-tone"?fit.cabin.secondaryHex:fit.cabin.primaryHex;
      const metallic=ref===lever || ref===barrel;
      const dark=ref===src+"057" || ref===keyway || ref===bezel;
      mat.map=skin?grainMap:null;
      mat.normalMap=mat.metalnessMap=mat.roughnessMap=mat.emissiveMap=null;
      mat.vertexColors=false;
      mat.color.set(metallic?(ref===barrel?"#85878b":"#babcc0"):dark?"#101114":vent?(fit.version==="spyder" && fit.cabin.code!=="N12"?"#1a1a1c":fit.cabin.primaryHex):suede?"#18181a":lowerHex);
      if(side)mat.color.set(endColour(fit)==="5Q0"?"#1a1a1c":fit.cabin.primaryHex);
      mat.metalness=metallic ? .74 :.02;
      mat.roughness=metallic ? .32 :dark||vent||side ? .62 :suede ? .91 :style==="真皮" ? .58 :.71;
      mat.envMapIntensity=metallic ? .62 :.17;
      if(ref===patch || side)mat.side=THREE.DoubleSide;
    };
  });
  return extra;
}
