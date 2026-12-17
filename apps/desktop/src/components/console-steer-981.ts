import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

export const steerUrl = new URL("../assets/steer-982.glb", import.meta.url).href;
const dash = "Cabin__dashboard__", wheel = dash+"steeringWheel__", panel = dash+"dashboard__interior_";
const src = (n:string) => dash+"Source__hq_body_116_T__part_"+n;
const rim = wheel+"005_070__assembly", bag = wheel+"interior_004__01";
const upper = wheel+"interior_063__01", rear = panel+"064__corrected__part_014", lower = src("009");
const crest = wheel+"interior_073", horns = wheel+"interior_074";
const spokes = Array.from({length:6},(_,i)=>wheel+"interior_072__分块0"+(i+1));
const owners = new Map<string,string>([
  ...spokes.map(n=>[n,rim] as const), [crest,bag],[horns,bag],
  [rear,upper],[panel+"008__01",upper],[src("095"),upper],[src("100"),upper],
  [wheel+"interior_006__01",lower],[src("093"),lower],[src("101"),lower]
]);
export const steerOwner = (ref:string) => owners.get(ref);
const upperSeed="981-99155247300";
export const stockSteer = (ref:string,skus:readonly string[]) => ref===rear && skus.length===1 && skus[0]===upperSeed;
export const steerChoices = {
  "855":"982 真皮运动方向盘", "858":"982 GT 真皮方向盘", XLL:"982 GT Alcantara 方向盘",
  "877":"981 老 GT Alcantara 方向盘", "878":"981 老 GT 真皮方向盘"
};
export type SteerCode = keyof typeof steerChoices;
const legacy = (code:SteerCode|null) => code==="877" || code==="878";
const style = (f:FrontFit) => f.steering ?? (f.version==="spyder" ? "877" : "855");
export function steerAllowed(f:FrontFit,code:string) {
  if(code==="877" || code==="878")return f.version==="spyder";
  return code!=="489" || !legacy(style(f));
}
export function reconcileSteer(f:FrontFit) {
  if(f.version!=="spyder" && legacy(f.steering))f.steering=null;
  if(legacy(style(f)))f.multiWheel=false;
}
const catalog = {
  "855":["EG","95B.419.091.AK","DS","EA"],
  "858":["FD","FF","EP","ET"],
  XLL:["FE","FJ","EQ","FA"]
};
function columnColour(f:FrontFit) {
  if(!f.columnLeather)return "1E0";
  const {code,layout}=f.cabin;
  if(f.version==="spyder")return code==="DSN"?"DSK":code==="DJS"?"DSL":"A11";
  if(code==="DTO")return "";
  if(layout==="two-tone" || layout==="package")return "OA1";
  if(layout==="gts")return "A11";
  return ({DK4:"A11",DJ6:"9B0",DM5:"7J0",OV5:"6A0"} as Record<string,string>)[code]??code;
}

export function steerPart(ref:string,f:FrontFit) {
  const sp=f.version==="spyder", code=style(f), old=legacy(code), multi=f.multiWheel;
  if(ref===rim){
    const slot=Number(multi)+2*Number(sp);
    const series=code==="877"?"FS":code==="878"?"FR":catalog[code][slot];
    const suffix=code==="XLL" || code==="877"?"2W0":"A34";
    const oem=(series.includes(".")?series:"9P1.419.091."+series)+suffix;
    return {name:steerChoices[code]+(multi?" · 多功能":"")+(sp?"":" · PDK 拨片"),
      pos:(old?"981":"982")+(sp?" · 403-005 · 1 · 480":" · 403-004 · 1 · 250")+" · "+code+
        (multi?" · 489":"")+(old?"":" · QR0"),oem,oldSeed:"982-9P1419091ECA34",
      alternate:old?"":"982 参考款 · 非 981 原装件"};
  }
  if(ref===bag)return {name:"驾驶员侧安全气囊"+(f.bagLeather?" · 真皮":""),
    pos:(old?"981":"982")+" · 812-050 · 3"+(f.bagLeather?" · 991":""),
    oem:old?(f.bagLeather?"9P1.880.201.C":"9P1.880.201.H"):(f.bagLeather?"982.880.201.C":"982.880.201.B"),
    alternate:old?"":"982 参考款 · 非 981 原装件"};
  if(ref!==upper && ref!==lower)return;
  const leather=f.columnLeather, top=ref===upper, colour=columnColour(f);
  const number=top ? (leather?"984.00":sp || f.year>=2014?"473.01":"473.00")
    : !leather?"475.00":sp?(f.cruise?"983.08":"983.10"):f.acc||f.cruise?"983.00":"983.02";
  const pos=top?(sp?"6":"7"):(sp?"3":"4")+" · 647/655";
  const control=top || !leather?"":f.acc?" · 456":f.cruise?" · 454":" · −454"+(sp?"":" / −456");
  return {name:"转向柱"+(top?"上":"下")+"护罩"+(leather?" · 真皮":""),
    pos:"903-010 · "+pos+(leather?" · XNS":" · −XNS")+control, oem:"991.552."+number+colour,
    oldSeed:top?upperSeed:"981-99155247500",
    alternate:!colour?"双色内饰需按车辆数据核对颜色后缀":undefined};
}

type Paint = THREE.MeshStandardMaterial;
function ink(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const el=document.createElement("canvas");el.width=w;el.height=h;
  const c=el.getContext("2d")!;c.fillStyle="#1a1b1d";c.fillRect(0,0,w,h);
  c.fillStyle="#efefed";c.textAlign="center";c.textBaseline="middle";draw(c);
  const map=new THREE.CanvasTexture(el);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;return map;
}
function pad(right:boolean){
  return ink(768,288,c=>{
    c.strokeStyle="#55585e";c.lineWidth=7;c.beginPath();
    for(const x of [251,493]){c.moveTo(x,18);c.lineTo(x,275)}
    c.stroke();c.fillStyle="#e7e7e6";
    c.font="bold 94px Arial";
    c.fillText(right?"↩":"−",126,148);
    c.fillText(right?"◇":"+",377,148);
    c.font="bold 60px Arial";c.fillText(right?"OK":"♫",615,145);
  });
}
function buttonGeometry(side:number){
  const outline=new THREE.Shape();
  outline.moveTo(79,20);outline.quadraticCurveTo(76,20,77,17);outline.lineTo(82,3);
  outline.quadraticCurveTo(83,1,86,1);outline.lineTo(130,2);
  outline.quadraticCurveTo(135,2,133,7);outline.lineTo(127,18);
  outline.quadraticCurveTo(126,20,121,20);outline.closePath();
  const g=new THREE.ExtrudeGeometry(outline,{depth:4,bevelSize:1,bevelThickness:1,bevelSegments:3,curveSegments:8});
  const {position:p,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    const z=2+(x-80)*.12+p.getZ(i);
    p.setXYZ(i,side*x*.001,y*.001,z*.001);
    uv.setXY(i,.5+side*(x-105)/58,1-(y-1)/19);
  }
  g.clearGroups();g.computeVertexNormals();return g;
}
function trimFinish(mat:Paint,color:string,metal=0,rough=.54){
  mat.color.set(color);mat.metalness=metal;mat.roughness=rough;mat.envMapIntensity=metal>.3 ? .38 : .11;
}
export function prepareSteer(root:THREE.Group,parts:THREE.Group){
  const base=root.getObjectByName(rim+"_1");
  if(!(base instanceof THREE.Mesh) || !root.getObjectByName(upper))return false;
  const left=pad(false),right=pad(true);
  const anchor=[base.material].flat()[0] as Paint;
  anchor.addEventListener("dispose",()=>[left,right].forEach(t=>t?.dispose()));
  root.updateWorldMatrix(true,true);
  const ux=new THREE.Vector3(-1,0,0), uy=new THREE.Vector3(0,.95106,.30902).normalize();
  const frame=new THREE.Matrix4().makeBasis(ux,uy,ux.clone().cross(uy)).setPosition(.33155,.705,.213);
  const home=root.matrixWorld.clone().invert().multiply(frame);
  parts.applyMatrix4(home);
  const local=frame.clone().invert().multiply(base.matrixWorld);
  const inverse=local.clone().invert(),pos=base.geometry.attributes.position;
  const original=pos.clone(),large=pos.clone(),v=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(local);
    const r=Math.hypot(v.x,v.y);
    if(r<.135)continue;
    const f=1+.0075*THREE.MathUtils.smoothstep(r,.135,.157)/r;
    v.x*=f;v.y*=f;v.applyMatrix4(inverse);large.setXYZ(i,v.x,v.y,v.z);
  }
  let wide=false;
  base.userData.steerFinish=(mat:Paint,f:FrontFit)=>{
    const s=style(f),suede=s==="877"||s==="XLL";
    if(wide!==(s==="855")){
      wide=s==="855";
      pos.copyArray((wide?large:original).array);pos.needsUpdate=true;
      base.geometry.computeBoundingBox();base.geometry.computeBoundingSphere();
    }
    mat.map=mat.metalnessMap=mat.roughnessMap=null;mat.vertexColors=false;
    trimFinish(mat,suede?"#202124":"#19191b",0,suede ? .96:.57);
  };
  root.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    const i=spokes.indexOf(m.name),owner=owners.get(m.name)??m.name;
    if(i>=0 || m.name===wheel+"centerRing__to_interior_004__01"){
      m.userData.steerFinish=(mat:Paint,f:FrontFit)=>{
        const dark=style(f)==="XLL";
        trimFinish(mat,i===0||i===3||i===5?"#27282b":dark?"#55565a":"#a5a7ad",.65,.33);
      };
    }else if(m.name===bag+"_1"){
      m.userData.steerFinish=(mat:Paint,f:FrontFit)=>trimFinish(mat,"#212225",.01,f.bagLeather ? .56:.78);
    }else if(owner===upper || owner===lower){
      m.userData.steerFinish=(mat:Paint,f:FrontFit)=>{
        const leather=f.columnLeather;
        trimFinish(mat,leather?(f.version==="spyder"||f.cabin.layout==="gts"?"#18181a":f.cabin.primaryHex):"#222326",.01,leather ? .57:.78);
      };
    }
  });
  function detail(name:string,g:THREE.BufferGeometry,x:number,y:number,z:number){
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());
    m.name="Steer982__"+name;m.position.set(x/1000,y/1000,z/1000);parts.add(m);return m;
  }
  for(const s of [-1,1]){
    const side=s<0?"L":"R";
    const bar=detail("sign"+side,new THREE.BoxGeometry(.009,.0016,.0006),s*116,53,-35.4);
    bar.rotation.z=s*.12;
    if(s>0)detail("signPlus",new THREE.BoxGeometry(.0016,.009,.0006),s*116,53,-35.4).rotation.z=.12;
    const pod=detail("print"+side,buttonGeometry(s),0,0,0);
    pod.material.map=s>0?right:left;pod.material.map.flipY=false;
    pod.material.side=THREE.DoubleSide;
  }
  parts.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    const tag=m.name.slice("Steer982__".length);
    const shift=tag.startsWith("paddle")||tag.startsWith("sign");
    const sign=tag.startsWith("sign"),print=tag.startsWith("print");

    Object.assign(m.userData,{garagePartName:rim,preserveGarageMaterial:true,ghost:true,
      steerVisible:(f:FrontFit)=>shift?f.version!=="spyder":f.multiWheel,
      steerFinish:(mat:Paint,f:FrontFit)=>{
        if(print)trimFinish(mat,"#ffffff",0,.85);
        else if(shift)trimFinish(mat,sign?"#f3f3ed":"#484b50",sign ? .02:.68,.35);
        else if(tag==="wheels")trimFinish(mat,"#5f6063",.54,.31);
        else trimFinish(mat,tag==="rockers"?"#27282b":"#121315",.12,.46);
      }});
  });
  root.add(parts);return true;
}
