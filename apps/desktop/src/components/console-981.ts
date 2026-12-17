import { doorFragment, stockDoor } from "./door-981";
import { visorOwner, stockVisor, barOwner, flapOwner, windOwner, stockWind } from "./interior-liner-981";
import { floorOwner, stockFloor, seatBeltOwner, stockBelt, seatLockOwner, stockRelease } from "./reviewed-interior-materials";
import { roofOwner, roofPart } from "./console-roof-981";
import { mirrorOwner, mirrorPart, stockMirror } from "./console-mirror-981";
import { stalkOwner, stalkPart } from "./console-stalk-981";
import { steerOwner, steerPart, stockSteer } from "./console-steer-981";
import { clusterOwner, clusterPart, chronoPart, grilleColours, outletColour } from "./console-cluster-981";
import { controlOwner, controlPart } from "./console-controls-981";
import { stockTrim, trimOwner, trimPart } from "./console-trim-981";
import { dashOwner, dashPart, stockDash } from "./console-dashboard-981";
import { storageOwner, storagePart, supportLink } from "./console-storage-981";
import { shiftOwner, shiftPart, stockShift } from "./console-shift-981";
import { mediaOwner, mediaPart } from "./console-media-981";
import * as THREE from "three";
import type { ModelOemLink } from "../api";
import type { FrontFit } from "./exterior-981";

const dash = "Cabin__dashboard__";
const air = dash + "airVent__";
const src = dash + "Source__hq_body_116_T__part_";
const panel = dash + "dashboard__interior_";
const left = air + "centerLeft__combined__assembly";
const right = air + "centerRight__combined__assembly";
export const timer = dash + "sportChronoClock__035_003_005__assembly";
const cover = src + "010";
const buttons = "Cabin__console__centerConsole__hazardLockButtons__assembly";

const centerOwners = new Map<string,string>();
function group(owner: string, ...children: string[]) {
  for (const child of children) centerOwners.set(child, owner);
}
const pieces = (id: string, ...suffix: string[]) => suffix.map(s => panel + id + "__01__part_" + s);
group(left, src+"073", air+"right__combined__assembly__part_002",
  ...pieces("083","011","021","024"), ...pieces("086","010"));
group(right, src+"072", air+"right__combined__assembly__part_003",
  ...pieces("083","010","022","023"), ...pieces("086","013","014","016"),
  ...pieces("092","014","015"), ...pieces("053","003"));
group(timer, ...["004","006"].map(s => panel+"080__sportChrono__assembly__part_"+s),
  ...pieces("092","007","008"), ...pieces("094","004"));

const pedal = (id:string) => dash+"pedalAssembly__interior_0"+id+"__01";
const clutch=pedal("75"), clutchPad=pedal("76"), brakePad=pedal("77"), brake=pedal("78");
const throttle=dash+"cabinFloor__interior_092__01";
const masks = new Set(["Cabin__console__centerConsole__interior_083__01",
  ...pieces("083","003","004","005","013","015","025")]);
export const cabinBackdrop = (ref:string) => masks.has(ref);
export function pedalVisible(ref:string, fit:FrontFit) {
  return ref===clutch || ref===clutchPad ? fit.version==="spyder" : undefined;
}
group(throttle,src+"041",src+"058");

function pedalPart(ref:string,fit:FrontFit) {
  const sp=fit.version==="spyder";
  const pr=sp?"480":"250";
  if(ref===throttle)return {name:"油门踏板总成",pos:"702-010 · 1 · "+pr+" / −XXV",
    oem:sp?"970.423.019.01":"970.423.021.01"};
  if(ref===brakePad || (sp && ref===clutchPad))return {
    name:ref===clutchPad?"离合器踏板盖":"制动踏板盖",pos:"702-000 · "+(sp?"6":"5")+" · "+pr+" / −XXV",
    oem:sp?"997.423.910.00":"997.423.912.00"};
  if(sp && ref===clutch)return {name:"离合器踏板",pos:"702-000 · 3 · 098 / 480",oem:"991.423.039.01"};
  if(ref===brake)return {name:"制动踏板",pos:"702-000 · "+(sp?"4":"3")+" · 098 / "+pr,
    oem:sp?"991.423.041.01":"991.423.041.21"};
}


const explicitRefs = new WeakMap<readonly ModelOemLink[], Set<string>>();
function independentParts(links:readonly ModelOemLink[]) {
  let independent = explicitRefs.get(links);
  if (!independent) {
    independent = new Set(links.filter(l => l.kind === "mesh" && (l.note || l.skus.length && !stockShift(l.ref,l.skus) && !supportLink(l.ref,l.skus) && !stockTrim(l.ref,l.skus) && !stockSteer(l.ref,l.skus) && !stockMirror(l.ref,l.skus) && !stockDash(l.ref,l.skus) && !stockBelt(l.ref,l.skus) && !stockRelease(l.ref,l.skus) && !stockFloor(l.ref,l.skus) && !stockWind(l.ref,l.skus) && !stockVisor(l.ref,l.skus) && !stockDoor(l.ref,l.skus)) &&
      (!l.assemblyId || l.assemblyId === "body" || l.assemblyId === "garage-primary")).map(l => l.ref));
    explicitRefs.set(links, independent);
  }
  return independent;
}

export function allDoorOwner(ref:string,links:readonly ModelOemLink[],removed?:readonly string[]) {
  const target=doorFragment(ref);
  if(!target || target===ref)return target;
  return independentParts(links).has(ref) || removed?.includes("mesh:body:"+ref) ? ref : target;
}

export function centerOwner(ref: string, links: readonly ModelOemLink[], fit: FrontFit, removed?:readonly string[]) {
  const visor=visorOwner(ref), belt=seatBeltOwner(ref) ?? seatLockOwner(ref);
  if((visor || belt) && removed?.includes("mesh:body:"+ref))return ref;
  const owner = belt ?? visor ?? centerOwners.get(ref) ?? mediaOwner(ref) ?? shiftOwner(ref) ?? storageOwner(ref) ?? dashOwner(ref) ?? trimOwner(ref,fit) ?? controlOwner(ref) ?? clusterOwner(ref) ?? steerOwner(ref) ?? stalkOwner(ref) ?? mirrorOwner(ref) ?? roofOwner(ref) ?? floorOwner(ref) ?? windOwner(ref) ?? flapOwner(ref) ?? barOwner(ref);
  if (!owner || owner === ref) return ref;
  return independentParts(links).has(ref) ? ref : owner;
}

export function centerPart(ref: string, fit: FrontFit): ReturnType<typeof dashPart> {
  const unit = pedalPart(ref,fit) ?? mediaPart(ref,fit) ?? shiftPart(ref,fit) ?? storagePart(ref,fit) ?? dashPart(ref,fit) ?? trimPart(ref,fit) ?? controlPart(ref,fit) ?? clusterPart(ref,fit) ?? steerPart(ref,fit) ?? stalkPart(ref,fit) ?? mirrorPart(ref,fit) ?? roofPart(ref,fit);
  if (unit) return unit;
  if (ref === left || ref === right) {
    const l = ref === left;
    return { name: (l ? "左" : "右") + "中央出风口", pos: "809-005 · 18",
      oem: (l ? "981.552.141.02" : "981.552.142.02")+outletColour(fit), oldSeed: "981-98155213100" };
  }
  if (ref === cover) return { name: fit.chrono ? "中央挡板 · 带计时器" : "中央挡板 · 不带计时器",
    pos: fit.chrono ? "809-005 · 14 · PR " + fit.chrono : "809-005 · 20 · -639/-640",
    oem: (fit.chrono ? "981.552.397.02" : "981.552.397.00")+
      (fit.version==="spyder" && !fit.chrono ? "5Q0" : grilleColours(fit)[0]), oldSeed: "981-98155239700" };
  if (ref === buttons) return { name: "双闪 / 中央锁闭开关", pos: "903-005 · 2 · A05",
    oem: "991.613.330.01A05", oldSeed: "981-99161333001" };
  if (ref === timer) return chronoPart(fit);
}

function texture(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  paint(canvas.getContext("2d")!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function dialFace(c: CanvasRenderingContext2D) {
  c.translate(256,256);
  const circle=(r:number,stroke:string,width=1,fill?:string)=>{
    c.beginPath(); c.arc(0,0,r,0,2*Math.PI);
    if(fill){ c.fillStyle=fill; c.fill(); }
    c.strokeStyle=stroke; c.lineWidth=width; c.stroke();
  };
  const ticks=(count:number,r:number,major:number,minor:number)=>{
    c.save();
    for(let i=0;i<count;i++){
      const coarse=i%(count/12)===0;
      const w=coarse?3.5:1.5;
      c.fillRect(-w/2,-r,w,coarse?major:minor); c.rotate(2*Math.PI/count);
    }
    c.restore();
  };
  c.textAlign="center"; c.textBaseline="middle";
  c.fillStyle="#111215"; c.fillRect(-256,-256,512,512);
  circle(244,"#9d9c9b",2,"#212125");
  circle(219,"#c2c1bf",1.6);
  circle(141,"#97989a",2,"#17181a");
  c.fillStyle="#f5f4ef";
  ticks(300,242,22,6); ticks(60,242,24,17);
  c.font="bold 33px Arial";
  for(let i=1;i<=12;i++){
    const a=i*Math.PI/6;
    c.fillText(String(i*5),185*Math.sin(a),-185*Math.cos(a));
  }
  c.fillStyle="#08090a"; c.beginPath(); c.roundRect(-91,-122,182,80,38); c.fill();
  c.fillStyle="#36383a"; c.beginPath(); c.roundRect(-87,-118,174,72,34); c.fill();
  c.fillStyle="#f2f1ee"; c.font="42px monospace"; c.fillText("10:08",0,-80);
  c.translate(0,111);
  circle(80,"#0b0b0b",5,"#212125"); circle(76,"#a9aaab",2);
  c.fillStyle="#fcfbf8"; ticks(60,73,11,5);
  c.font="bold 21px Arial";
  c.fillText("12",0,-47); c.fillText("3",48,0); c.fillText("6",0,48); c.fillText("9",-48,0);
  for(const deg of [-56,48]){
    c.save(); c.rotate(deg*Math.PI/180);
    c.beginPath(); c.moveTo(-4,10); c.lineTo(0,deg<0?-41:-61); c.lineTo(4,10); c.fill(); c.restore();
  }
  circle(7,"#d0d1d2",1,"#ffffff");
}


function switchFace(c: CanvasRenderingContext2D) {
  c.fillStyle = "#202124"; c.fillRect(0,0,512,256);
  c.strokeStyle = "#ed3932"; c.lineJoin = "round"; c.lineWidth = 9;
  c.beginPath(); c.moveTo(140,78); c.lineTo(192,171); c.lineTo(88,171); c.closePath(); c.stroke();
  c.strokeStyle = "#f1f1ef"; c.lineWidth = 7;
  c.beginPath(); c.arc(372,110,21,Math.PI,2*Math.PI); c.lineTo(393,128);
  c.moveTo(351,110); c.lineTo(351,128); c.stroke();
  c.fillStyle = "#efefea"; c.beginPath(); c.roundRect(339,123,66,51,6); c.fill();
  c.fillStyle = "#222"; c.beginPath(); c.arc(372,143,7,0,2*Math.PI); c.fill(); c.fillRect(369,143,6,17);
}

// V19: the plain dash closes the upper opening and has a lower cutout at the vent sliders.
function plainDash(skin:THREE.Mesh, surround:THREE.Mesh, details:THREE.Group, button:THREE.Mesh, lamp:THREE.Mesh){
  const g0=skin.geometry;
  if(g0.attributes.position.count!==11298 || g0.index?.count!==46512 || surround.geometry.attributes.position.count!==508)return;
  const rows=[[7634,7704],[1699,1559],[7633,4285],[3285,1548],[6264,5634],
    [3292,1537],[4206,7699],[3299,1529],[7599,7047],[3304,1528],
    [4170,4280],[3311,1521],[7598,4136],[3326,3357],[6940,8950]];
  const openingRow=4;
  const shell=g0.clone(), start=g0.attributes.position.count;
  for(const name of ["position","normal","uv"]){
    const attr=g0.getAttribute(name), size=attr.itemSize;
    const data=new Float32Array((start+6)*size);
    for(let i=0;i<start;i++)for(let j=0;j<size;j++)data[i*size+j]=attr.getComponent(i,j);
    let cursor=start*size;
    for(const [a,b] of rows.slice(openingRow,openingRow+3)){
      for(const u of [.21,.79])for(let j=0;j<size;j++)
        data[cursor++]=THREE.MathUtils.lerp(data[a*size+j],data[b*size+j],u);
    }
    shell.setAttribute(name,new THREE.BufferAttribute(data,size));
  }
  const extra=[1686,7704,7634];
  for(let i=1;i<rows.length;i++){
    const [a,b]=rows[i-1], [c,d]=rows[i];
    const row=i-openingRow, j=start+2*row;
    if(row===0)extra.push(a,b,j+1,a,j+1,j,a,j,c,j+1,b,d);
    else if(row===1 || row===2)extra.push(a,j-2,c,c,j-2,j,j-1,b,j+1,j+1,b,d);
    else if(row===3)extra.push(a,j-2,c,c,j-2,j-1,c,j-1,d,d,j-1,b);
    else extra.push(a,b,c,c,b,d);
  }
  extra.push(6940,8950,3330);
  shell.setIndex([...g0.index.array,...extra]);
  for(const group of shell.groups)if(group.start+group.count===g0.index.count)group.count+=extra.length;
  skin.geometry=shell;
  skin.userData.chronoIndexCount=g0.index.count;

  // Keep both V19 meshes and their saved local transforms. Only their common mounting pose changes.
  const high=new THREE.Matrix4().makeRotationX(Math.atan2(.907,.421)).setPosition(0,.774,.498);
  // V19: align the switch centre with the vent tabs; follow the slope across the cutout.
  const low=new THREE.Matrix4().makeRotationX(Math.atan2(.653,.757)).setPosition(0,.73945,.44043);
  const fromHigh=high.clone().invert(), move=low.clone().multiply(fromHigh);
  for(const part of [button,lamp]){
    const parent=part.parent!, mount=new THREE.Group();
    const pose=parent.matrixWorld.clone().invert().multiply(move).multiply(parent.matrixWorld);
    mount.matrixAutoUpdate=false;
    parent.add(mount); mount.add(part);
    part.userData.placeSwitch=(chrono:boolean)=>{
      if(chrono)mount.matrix.identity();else mount.matrix.copy(pose);
      mount.matrixWorldNeedsUpdate=true;
    };
  }
  const toLocal=details.matrixWorld.clone().invert().multiply(low);
  const opening=[61,56,54,47,45,42,37,36,30,29,28,27,131,129,125,121,117,113,109,105,101,94,90,82,74,67];
  const path=opening.map(j=>new THREE.Vector3().fromBufferAttribute(surround.geometry.attributes.position,j)
    .applyMatrix4(surround.matrixWorld).applyMatrix4(fromHigh).multiplyScalar(1000));
  const vertices:number[]=[],triangles:number[]=[],count=path.length;
  const profile=[[0,0],[.04,.72],[.14,1],[.78,.92],[.95,.58],[1,0],[1,-1.45]];
  profile.forEach(([t,lift],row)=>path.forEach((p,i)=>{
    const x=p.x*(1+.46*t),y=p.y*(1+.72*t);
    const z=THREE.MathUtils.lerp(p.z,1.66+.00525*(y-3.1)**2,t)-lift;
    vertices.push(x*.001,y*.001,z*.001);
    if(row){
      const a=(row-1)*count+i,b=(row-1)*count+(i+1)%count;
      triangles.push(a,a+count,b,b,a+count,b+count);
    }
  }));
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.setIndex(triangles); g.computeVertexNormals(); g.applyMatrix4(toLocal);
  const frame=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x212125,roughness:.58}));
  frame.name="Centre981__blank";
  Object.assign(frame.userData,{garagePartName:cover,centerDetail:true,preserveGarageMaterial:true,ghost:true});
  details.add(frame);
  surround.userData.chronoSurround=true;
}


export function centerDetails(root: THREE.Group) {
  root.updateWorldMatrix(true,true);
  const button = root.getObjectByName(buttons) as THREE.Mesh | undefined;
  if (!button?.isMesh || !root.getObjectByName(timer) || !root.getObjectByName(cover)) return;
  const g = button.geometry.clone(), p = g.getAttribute("position");
  const v = new THREE.Vector3(), uv = [];
  for (let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(button.matrixWorld).multiplyScalar(1000);
    uv.push(.5-v.x/46,.5+((v.y-774)*.421+(v.z-498)*.907)/24);
  }
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  button.geometry = g;
  const map = texture(512,256,switchFace);
  const dial = texture(512,512,dialFace);
  const materials = [button.material].flat() as THREE.MeshStandardMaterial[];
  materials[0]?.addEventListener("dispose", () => {
    map.dispose();
    dial.dispose();
  });
  for (const m of materials) {
    m.map = map; m.emissiveMap = null; m.vertexColors = false;
    m.color.setHex(0xffffff); m.metalness = .08; m.roughness = .51; m.needsUpdate = true;
  }
  const details = new THREE.Group();
  const axis = new THREE.Vector3(0,Math.sin(Math.PI/9),-Math.cos(Math.PI/9));
  details.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-1,0,0), new THREE.Vector3(0,-axis.z,axis.y), axis));
  details.position.set(0,.73618,.44983);
  details.scale.setScalar(.001);
  details.applyMatrix4(root.matrixWorld.clone().invert());
  root.add(details);
  details.updateWorldMatrix(true,false);
  const skin=root.getObjectByName(panel+"_assembly") as THREE.Mesh|undefined;
  const surround=root.getObjectByName(cover) as THREE.Mesh;
  const lamp=root.getObjectByName("Cabin__door-trim__leftDoorTrim__switchPanel__assembly") as THREE.Mesh|undefined;
  if(skin?.isMesh && surround?.isMesh && lamp?.isMesh && lamp.geometry.attributes.position.count===40)
    plainDash(skin,surround,details,button,lamp);
  function instrument(id:string,g:THREE.BufferGeometry,m:THREE.MeshStandardMaterial,z:number){
    const part=new THREE.Mesh(g,m);
    part.name="Centre981__"+id;
    part.position.z=z;
    Object.assign(part.userData,{garagePartName:timer,centerDetail:true,preserveGarageMaterial:true,ghost:true});
    details.add(part);
    return part;
  }
  instrument("timer",new THREE.CircleGeometry(25.17,128),new THREE.MeshStandardMaterial({map:dial,roughness:.72}),.79);
  const rim=[[24.73,3.8],[24.73,5.48],[24.88,5.83],[25.2,6.04],[26.72,6.04],[27.09,5.93],[27.4,5.52],[27.8,4.68]]
    .map(([r,z])=>new THREE.Vector2(r,z));
  instrument("rim",new THREE.LatheGeometry(rim,128).rotateX(Math.PI/2),
    new THREE.MeshStandardMaterial({color:0xa0a4aa,metalness:.68,roughness:.28,side:THREE.DoubleSide}),0);
  const needle=new THREE.Shape();
  needle.moveTo(-.46,-1); needle.lineTo(-.46,4); needle.lineTo(-.14,23.9);
  needle.lineTo(.14,23.9); needle.lineTo(.46,4); needle.lineTo(.46,-1); needle.closePath();
  instrument("needle",new THREE.ExtrudeGeometry(needle,{depth:.28,bevelEnabled:false}),
    new THREE.MeshStandardMaterial({color:0xed341a,roughness:.4}),1.42).rotation.z=2.51;
  instrument("hub",new THREE.CylinderGeometry(2.22,2.56,.88,48).rotateX(Math.PI/2),
    new THREE.MeshStandardMaterial({color:0x1b1c20,roughness:.44}),1.78);
  return details;
}
