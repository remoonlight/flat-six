import { visorOwner, visorPanel, visorColour, barRear, barWings, barShell, windOwner, flapOwner } from "./interior-liner-981";
import type { FrontFit } from "./exterior-981";
import { roofIndicator } from "./console-roof-981";
import { dashFragment, dashLip, gpsRefs, headerRefs, isUpperPillar, postBacks, roofSocket } from "./console-dashboard-981";
import { dashboardDoorFragment, doorLensOwner, hingeRef } from "./door-981";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { resolveInteriorAppearance, type InteriorAppearance } from "@porsche981/domain";
import type { ModelOemLink } from "../api";
import review from "../../../../data/seed/vehicle/interior-material-review.json";
import { applyVehicleSurfaceMaterial } from "./vehicle-surface-materials";

type Rule = { kind: string; region?: string; fixedBlack?: boolean; zone?: string };
type Finish = "leather" | "leatherette" | "alcantara" | "polymer" | "carpet" | "foam" | "carbon" | "control" | "silver" | "brushed-silver" | "metal" | "mirror" | "webbing" | "mesh" | "wheel-black" | "body-paint";
export type ReviewedPaint = { hex: string; pbr: { metalness: number; roughness: number } };
type Surface = { finish: Finish; hex: string; region: string };
type Piece = { triangles: number[]; box: THREE.Box3 };
type ReviewedState = {
  originalGeometry: THREE.BufferGeometry;
  originalMaterial: THREE.Material | THREE.Material[];
  geometry: THREE.BufferGeometry;
  pieces?: Piece[];
  materials: THREE.MeshPhysicalMaterial[];
  signature: string;
};
const rules: Record<string, Rule> = review.parts;
const whole: Piece = { triangles: [], box: new THREE.Box3() };
const states = new WeakMap<THREE.Mesh, ReviewedState>();
const mapsByOwner = new WeakMap<object, Record<string, THREE.Texture>>();

function ruleForRefs(refs: ReadonlySet<string>, links: readonly ModelOemLink[]): Rule | null {
  const modelMaterials: Record<string, Rule> = review.modelMaterials;
  for (const ref of refs) if (modelMaterials[ref]) return modelMaterials[ref]!;
  for (const link of links) {
    if (link.kind !== "mesh" || !refs.has(link.ref) || ![null, "body", "garage-primary"].includes(link.assemblyId ?? null)) continue;
    for (const sku of link.skus) {
      const rule = rules[sku.replace(/^\d{3}-/, "")];
      if (rule) return rule;
    }
  }
  return null;
}

/** Keep model/OEM/transform keys stable while correcting the browser's functional grouping. */
export function reviewedInteriorZone(ref: string, links: readonly ModelOemLink[]): string | null {
  const modelZones: Record<string, string> = review.modelZones;
  return ruleForRefs(new Set([ref]), links)?.zone ?? modelZones[ref] ?? null;
}

/** Old model and assembly IDs are persistent; merge only the browser tabs. */
export function interiorTab(zone: string | null | undefined) {
  return zone === "dashboard" ? "console" : zone;
}

// Tab overrides must not trigger liner remodelling or replace the original mesh IDs.
const floor = "Cabin__dashboard__cabinFloor__interior_";
const source = "Cabin__dashboard__Source__hq_body_116_T__part_";
type CabinTrim = { tab: "liner" | "seats"; name: string; pos: string; oem: string; alternate?: string; oldSeed?: string };
const wearPad = floor + "064__corrected";
const carpet = floor + "055__01", edging = floor + "045__01";
const matFace = "Cabin__dashboard__cabinFloor__matPile", badge = floor + "089__01";
const matSocket = "Cabin__console__centerConsole__interior_055__01";
const matComponents = new Set([edging, matFace, badge, matSocket]);
export const isFloorMat = (ref: string) => matComponents.has(ref);

const matColours: Record<string,string> = {
  DK4: "DK4", A11: "DK4", DJ6: "DJ6", "9B0": "DJ6", DM5: "DM5", "7J0": "DM5",
  "6A0": "DQ9", "6J0": "DP8", N12: "PS6", OA1: "OJ1",
};

function indexedSurface(g:THREE.BufferGeometry, starts:number[]) {
  const indices=g.index!.array;
  const ids = new Map<number,number>(), triangles: number[] = [];
  for (const start of starts) {
    for (let i=start; i<start+3; i++) {
      const id = indices[i];
      if (!ids.has(id)) ids.set(id,ids.size);
      triangles.push(ids.get(id)!);
    }
  }
  const geo = new THREE.BufferGeometry().setIndex(triangles);
  for (const [name,attr] of Object.entries(g.attributes)) {
    const out = new THREE.Float32BufferAttribute(ids.size * attr.itemSize,attr.itemSize);
    for (const [src,dst] of ids) for (let j=0;j<attr.itemSize;j++)
      out.setComponent(dst,j,attr.getComponent(src,j));
    geo.setAttribute(name,out);
  }
  return geo;
}

function headerPiece(g:THREE.BufferGeometry, starts:number[], distance:number[], post:boolean) {
  const ids=new Map<number,number>(), index:number[]=[], source:{a:number;b:number;t:number}[]=[];
  const count=distance.length;
  function vertex(a:number,b=a){
    if(a>b)[a,b]=[b,a];
    const key=a*count+b;
    if(!ids.has(key)){
      ids.set(key,source.length);
      source.push({a,b,t:a===b?0:distance[a]/(distance[a]-distance[b])});
    }
    return ids.get(key)!;
  }
  for(const start of starts){
    const ring:number[]=[];
    for(let i=0;i<3;i++){
      const a=g.index!.getX(start+i),b=g.index!.getX(start+(i+1)%3);
      if(post?distance[a]>=0:distance[a]<=0)ring.push(vertex(a));
      if(distance[a]*distance[b]<0)ring.push(vertex(a,b));
    }
    for(let i=2;i<ring.length;i++)index.push(ring[0],ring[i-1],ring[i]);
  }
  const out=new THREE.BufferGeometry().setIndex(index);
  for(const [name,attr] of Object.entries(g.attributes)){
    const data=new THREE.Float32BufferAttribute(source.length*attr.itemSize,attr.itemSize);
    source.forEach(({a,b,t},i)=>{
      for(let j=0;j<attr.itemSize;j++)data.setComponent(i,j,THREE.MathUtils.lerp(attr.getComponent(a,j),attr.getComponent(b,j),t));
    });
    out.setAttribute(name,data);
  }
  return out;
}

// PET 807-055/17. Fit the return tabs between the two lamp walls, below the curved cover.
function gpsRetainer(){
  const web=new THREE.Shape();
  web.moveTo(-79,-13);
  web.lineTo(-79,-2); web.quadraticCurveTo(-79,0,-76,0);
  web.lineTo(76,0); web.quadraticCurveTo(79,0,79,-2); web.lineTo(79,-13);
  for(const sign of [1,-1]){
    const foot=[[76,-14],[76,-19],[46,-19],[46,-14],[42,-14],[39,-11]];
    for(const [x,y] of sign===1?foot:foot.reverse())web.lineTo(sign*x,y);
    const slot=new THREE.Path(),x=sign*57;
    slot.moveTo(x-8,-3);slot.lineTo(x+8,-3);
    slot.quadraticCurveTo(x+9,-3,x+9,-4);slot.lineTo(x+9,-9);
    slot.quadraticCurveTo(x+9,-10,x+8,-10);slot.lineTo(x-8,-10);
    slot.quadraticCurveTo(x-9,-10,x-9,-9);slot.lineTo(x-9,-4);
    slot.quadraticCurveTo(x-9,-3,x-8,-3);
    web.holes.push(slot);
  }
  web.closePath();
  const raw=new THREE.ExtrudeGeometry(web,{depth:1.45,bevelSize:.22,bevelThickness:.2,bevelSegments:2,curveSegments:4});
  raw.clearGroups();
  const p=raw.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),v=p.getY(i),t=p.getZ(i),fold=Math.max(0,-v-14);
    const z=302+t+fold*1.7;
    const y=1090-.43*(z-302)-.00016*x*x+v+fold*.8;
    p.setXYZ(i,-x*.001,(y-947.955)*.001,(372.391-z)*.001);
  }
  raw.computeVertexNormals();
  const indexed=mergeVertices(raw);
  raw.dispose();
  return indexed;
}

function fitPillarSeat(post:THREE.Mesh, backing:THREE.BufferGeometry, side:number, calibrated:(ref:string)=>boolean) {
  const neighbours=["EXT_GLASS_"+(side ? "RIGHT" : "LEFT"),"GEO_Chassis_SUB0_Part_00"+(8-side)+"__Car_Paint",
    "GEO_Chassis_SUB1_Part_00"+(5-side)].map(k=>"Exterior__other__718__"+k);
  if(post.geometry.attributes.position.count!==417 || backing.attributes.position.count!==(side ? 1389 : 1427) ||
    calibrated("Cabin__dashboard__dashboard__interior__assembly") || neighbours.some(calibrated))return;
  const ease=THREE.MathUtils.smoothstep;
  const face:THREE.BufferGeometry=post.geometry.clone();
  for(const part of [face,backing]){
    const p=part.attributes.position, rear=part===backing;
    for(let j=0;j<p.count;j++){
      const x=-1000*p.getX(j), y=(rear ? 947.955 : 724.722)+1000*p.getY(j), z=(rear ? 372.391 : 503.255)-1000*p.getZ(j);
      const along=z-.65*(y-1000), across=y+.65*z, width=Math.abs(x)-.19*(along-200);
      const lip=rear ? ease(along,150,215)*ease(width,538,565)*(1-ease(width,585,630)) : 1;
      const inset=.0026*ease(across,1152,1190)*lip;
      const taper=1-ease(along,212,350);
      const lateral=rear ? -(side ? 3*taper : .6+5.9*taper)*ease(width,585,640)
        : .8*ease(along,610,663)*(1-ease(width,560,600));
      const fold=rear && j>=p.count-3 ? .001 : 0;
      if(!inset && !lateral && !fold)continue;
      p.setXYZ(j,p.getX(j)-Math.sign(x)*(.001*lateral-.6*fold),p.getY(j)-inset-2.6*fold,
        p.getZ(j)+.65*inset*ease(along,245,335));
    }
    part.computeBoundingBox();
    part.computeBoundingSphere();
  }
  post.geometry=face;
}

export function splitHeaderTrim(root:THREE.Object3D, protectStem:boolean, calibrated:(ref:string)=>boolean) {
  const [left,right]=headerRefs;
  const frame=root.getObjectByName(left);
  const stem=root.getObjectByName("Cabin__liner__981__windshieldCenterTrim__C");
  if (!(frame instanceof THREE.Mesh) || !(stem instanceof THREE.Mesh) || root.getObjectByName(right)) return;
  const g:THREE.BufferGeometry=frame.geometry, p=g.attributes.position, ix=g.index;
  if (!ix || ix.count!==19260 || p.count!==4766 || ix.getX(1)!==1631 || ix.getX(19259)!==4765 ||
      stem.geometry.index?.count!==504 || !["022","052","065"].every(id=>root.getObjectByName("Cabin__dashboard__Source__hq_body_116_T__part_"+id))) return;

  // Donor-local axes, before the saved vehicle/mesh transforms. Keep each trimmedShell quartet together.
  const local=(p:THREE.BufferGeometry["attributes"][string],i:number)=>new THREE.Vector3(
    -1000*p.getX(i),947.955+1000*p.getY(i),372.391-1000*p.getZ(i));
  const points=Array.from({length:p.count},(_,i)=>local(p,i));
  const sets:number[][]=[[],[]];
  for(let j=0;j<ix.count;j+=12){
    const a=points[ix.getX(j)], b=points[ix.getX(j+4)], c=points[ix.getX(j+8)];
    if([a,b,c].some(v=>Math.abs(v.x)<40 && v.y<1034 && v.z>312))continue;
    sets[a.x+b.x+c.x<0?1:0].push(j,j+3,j+6,j+9);
  }
  if(sets[0].length!==3056 || sets[1].length!==3052)return;

  // Recess the backing under the V19 A pillars and the reading light, without moving either assembly.
  const ease=THREE.MathUtils.smoothstep;
  for(const [i,v] of points.entries()){
    const x=Math.abs(v.x);
    const post=(1-ease(v.y,1000,1060))*ease(x,510,544)*(1-ease(x,660,735));
    const roof=(1-ease(x,81,111))*ease(v.z,218,243)*(1-ease(v.z,332,362));
    const seat=1052+.25*(288-v.z);
    p.setY(i,p.getY(i)+.001*roof*Math.max(0,seat-v.y));
    p.setZ(i,p.getZ(i)-.007*post);
  }
  g.computeVertexNormals();
  // Interpolate the seam through the original triangles instead of stair-stepping along their edges.
  const distance=points.map(v=>Math.abs(v.x)-452-.30*(v.z-147)-.12*(v.y-1040));
  const socket=points.map(v=>Math.min(59-Math.abs(v.x),222-v.z,1105-v.y,74-Math.abs(v.x)-.65*(v.z-194)));
  const attach=(name:string,geometry:THREE.BufferGeometry)=>{
    const piece=new THREE.Mesh(geometry,frame.material);
    piece.name=piece.userData.garagePartName=name;
    frame.add(piece);
  };
  attach(roofSocket,headerPiece(g,sets.flat(),socket,true));
  // V19 inner glass in inclined pillar coordinates (mm). Ease both sides of the split seam together.
  const fitGlassEdge=(part:THREE.BufferGeometry,postSide?:number)=>{
    const edge=part.attributes.position;
    const fixed:number[]=[];
    for(let j=0;j<edge.count;j++){
      const v=local(edge,j),x=Math.abs(v.x);
      const along=v.z-.65*(v.y-1000), across=v.y+.65*v.z, width=x-.19*(along-200);
      const crown=1275-.000265*x*x+.14*(along-190);
      const flank=1196-.5*(width-570)-.000062*(along-415)**2;
      const seat=THREE.MathUtils.lerp(crown,flank,ease(width,528,567));
      const inset=16*ease(x,143,212)*ease(across-seat,-18,15)*ease(along,83,137)*(1-ease(width,614,640));
      const lip=ease(along,199,215)*(1-ease(along,216,237))*ease(width,548,559)*(1-ease(width,572,590))*
        ease(across,1186,1196)*THREE.MathUtils.lerp(-2.8,4.4,ease(width,565,570));
      if(!inset && !lip){fixed.push(j);continue;}
      edge.setXYZ(j,edge.getX(j),edge.getY(j)-.0007075*inset,edge.getZ(j)+.00045*inset-.001*lip);
    }
    // Continue the cut return under the A-pillar corner, along the open V19 edge.
    if(postSide!==undefined && edge.count===(postSide ? 1381 : 1419)){
      const rim=postSide ? [954,958,964,963,962,966] : [985,990,996,995,993,998];
      const profile=[[542,1039.4,241.9],[545,1039.2,243.1],[548,1038.3,243.6],
        [550,1036.8,245.3],[552,1034.5,245.5],[547,1021,246],[551,1022,240],[552,1022,233]];
      const faces=Array.from(part.index!.array),start=edge.count;
      for(const [key,attr] of Object.entries(part.attributes)){
        const extended=new THREE.Float32BufferAttribute((start+profile.length)*attr.itemSize,attr.itemSize);
        extended.array.set(attr.array);
        profile.forEach(([x,y,z],n)=>{
          const k=rim[Math.min(n,rim.length-1)];
          if(key==="position")extended.setXYZ(start+n,(postSide?x:-x)/1000,(y-947.955)/1000,(372.391-z)/1000);
          else if(key==="uv")extended.setXY(start+n,attr.getX(k)-.00015,attr.getY(k)+.00025+.00002*n);
          else for(let c=0;c<attr.itemSize;c++)extended.setComponent(start+n,c,attr.getComponent(k,c));
        });
        part.setAttribute(key,extended);
      }
      const [tip,base,fold,corner]=postSide ? [874,876,879,880] : [62,60,65,63];
      const add=(a:number,b:number,c:number)=>postSide?faces.push(c,b,a):faces.push(a,b,c);
      add(rim[0],corner,start);
      add(corner,fold,tip);
      add(fold,base,tip);
      add(corner,tip,start);
      for(let n=0;n<rim.length-1;n++){
        const a=rim[n],b=rim[n+1],c=start+n;
        add(b,a,c);add(b,c,c+1);add(tip,c+1,c);
      }
      for(let n=rim.length;n<profile.length;n++){
        const j=start+n;
        add(tip,j,j-1);add(j,rim[rim.length-1],j-1);
      }
      part.setIndex(faces);
    }
    const normals=part.attributes.normal.clone();
    part.computeVertexNormals();
    for(const j of fixed)part.attributes.normal.setXYZ(j,normals.getX(j),normals.getY(j),normals.getZ(j));
  };
  const glassAdjusted=['EXT_GLASS_FRONT','GEO_INNER_GLASS_F','GEO_F_glass'].some(k=>calibrated('Exterior__other__718__'+k));
  const covers:THREE.BufferGeometry[]=[];
  for(const [i,starts] of sets.entries()){
    const backing=headerPiece(g,starts,distance,true);
    const post=root.getObjectByName("Cabin__dashboard__dashboard__interior_079__part_0"+(3+i));
    const fitPost=post instanceof THREE.Mesh && post.geometry.index?.count===2304 &&
      ![post.name,postBacks[i],left,headerRefs[i]].some(calibrated);
    if (fitPost) {
      // V19: measure along and across the inclined post in mm. Only relieve the duplicate return under the lip.
      const pos=backing.attributes.position;
      const relief=Array.from({length:pos.count},(_,j)=>{
        const {x,y,z}=local(pos,j);
        const along=z-.65*(y-1000), across=y+.65*z, width=Math.abs(x)-.19*(along-200);
        const fade=ease(along,155,209)*ease(width,490,525)*(1-ease(width,556,598))*
          ease(across,1078,1121)*(1-ease(across,1170,1202));
        const inset=2+8*ease(across,1110,1170)+7*(1-ease(along,232,320));
        pos.setX(j,pos.getX(j)-Math.sign(x)*.001*fade*inset);
        return Math.max(215-along,1167-across,width-573,530-width);
      });
      const faces=Array.from({length:backing.index!.count/3},(_,j)=>3*j);
      const fitted=headerPiece(backing,faces,relief,true);
      // Roll the top of the cut edge back under the corner, clear of the glass.
      const edge=fitted.attributes.position;
      for(let j=0;j<edge.count;j++){
        const {x,y,z}=local(edge,j);
        const along=z-.65*(y-1000), across=y+.65*z, width=Math.abs(x)-.19*(along-200);
        const roll=ease(along,202,217)*(1-ease(along,233,265))*ease(width,540,555)*
          ease(across,1125,1167)*(1-ease(across,1170,1192));
        if(roll)edge.setXYZ(j,edge.getX(j)-Math.sign(x)*.004*roll,edge.getY(j)+.023*roll,edge.getZ(j)+.006*roll);
      }
      fitted.computeVertexNormals();
      if(!glassAdjusted){
        fitGlassEdge(fitted,i);
        fitPillarSeat(post,fitted,i,calibrated);
      }
      backing.dispose();
      attach(postBacks[i],fitted);
    } else attach(postBacks[i],backing);
    const panel=headerPiece(g,starts,distance.map((d,j)=>Math.max(d,socket[j])),false);
    const pos=panel.attributes.position;
    // The lamp flange tapers into the narrower mirror foot. Cut the lining only, not the outer crown.
    const opening=Array.from({length:pos.count},(_,j)=>{
      const {x,y,z}=local(pos,j), u=Math.abs(x);
      const lamp=Math.min(88-u,z-243,350-z,88-u+.55*(310-z));
      const mirror=Math.min(34-u,385-z,z-325);
      return Math.min(Math.max(lamp,mirror),1073-y-.35*(z-302));
    });
    const trim=headerPiece(panel,Array.from({length:panel.index!.count/3},(_,j)=>3*j),opening,false);
    panel.dispose();
    const seam=Array.from({length:trim.attributes.position.count},(_,j)=>{
      const {x,z}=local(trim.attributes.position,j);
      return z-284-.035*Math.abs(x);
    });
    const faces=Array.from({length:trim.index!.count/3},(_,j)=>3*j);
    const side=headerPiece(trim,faces,seam,false);
    const cover=headerPiece(trim,faces,seam,true);
    trim.dispose();
    if(fitPost && !glassAdjusted)fitGlassEdge(side);
    if(i===0)frame.geometry=side;
    else attach(right,side);
    attach(gpsRefs[i],cover);
    covers.push(cover);
  }
  const assembly=mergeGeometries(covers);
  attach(gpsRefs[2],mergeVertices(assembly));
  assembly.dispose();
  attach(gpsRefs[3],gpsRetainer());
  g.dispose();
  if(!protectStem){
    stem.removeFromParent();
    stem.geometry.dispose();
  }
}

export function fitHeaderCentre(root:THREE.Group, calibrated:(ref:string)=>boolean) {
  const upper=["022","052","065","128"].map(id=>"Cabin__dashboard__Source__hq_body_116_T__part_"+id);
  const parts=[...headerRefs,...gpsRefs,...upper,"Mirror981__roofRight"];
  const panes=["EXT_GLASS_FRONT","GEO_INNER_GLASS_F","GEO_F_glass"].map(id=>"Exterior__other__718__"+id);
  const refs=[...parts,...panes];
  if(refs.some(calibrated) || root.getObjectByName("Cabin__liner__981__windshieldCenterTrim__C"))return;
  const meshes=refs.map(ref=>root.getObjectByName(ref) as THREE.Mesh<THREE.BufferGeometry>);
  const counts=[931,924,104,104,205,1646,141,141,94,36,94,234,309,391];
  if(meshes.some((m,i)=>!m?.isMesh || m.geometry.attributes.position.count!==counts[i]))return;
  root.updateWorldMatrix(true,true);
  const v=new THREE.Vector3();
  const frame=meshes[0], edge=frame.geometry.attributes.position;
  let crest=-Infinity;
  for(let j=0;j<edge.count;j++){
    v.fromBufferAttribute(edge,j).applyMatrix4(frame.matrixWorld);
    crest=Math.max(crest,v.y+.5*v.z);
  }
  if(Math.abs(crest-1.242966)>.0002)return;
  const ease=THREE.MathUtils.smoothstep;
  for(const mesh of meshes.slice(0,parts.length)){
    const rigid=mesh.name===gpsRefs[3];
    const basis=rigid ? mesh.parent! : mesh;
    const step=new THREE.Vector3(0,-.0008,-.0004).applyMatrix3(new THREE.Matrix3().setFromMatrix4(basis.matrixWorld.clone().invert()));
    if(rigid){
      mesh.position.addScaledVector(step,6.6);
      mesh.updateMatrix();
      continue;
    }
    const g=mesh.geometry.clone(),p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const {x,y,z}=v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
      const along=z-.5*(y-1050);
      const relief=8.2-1.6*ease(along,235,267)-4.8*ease(along,372,413);
      const inset=relief*ease(y+.5*z,1218,1234)*(1-ease(Math.abs(x),143,212));
      if(!inset)continue;
      v.fromBufferAttribute(p,j).addScaledVector(step,inset);
      p.setXYZ(j,v.x,v.y,v.z);
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    mesh.geometry=g;
  }
  return fitLampSeats(meshes[8],meshes[9],meshes[10]);
}

function fitLampSeats(left:THREE.Mesh<THREE.BufferGeometry>,cap:THREE.Mesh<THREE.BufferGeometry>,right:THREE.Mesh<THREE.BufferGeometry>){
  const ease=THREE.MathUtils.smoothstep;
  const points=(m:typeof left)=>Array.from({length:m.geometry.attributes.position.count},(_,j)=>
    new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position,j).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
  const rail=points(right), target=new THREE.Vector3();
  const mates=points(left).map(({x,y,z})=>{
    target.set(-x,y-.8-.014*(z-333),z-1.06+.014*(y-1040));
    return rail.findIndex(p=>p.distanceToSquared(target)<.04);
  });
  if(mates.includes(-1) || new Set(mates).size!==rail.length)return;
  const write=(mesh:typeof left,vertices:THREE.Vector3[])=>{
    const g=mesh.geometry, p=g.attributes.position, inverse=mesh.matrixWorld.clone().invert();
    vertices.forEach((pt,j)=>{
      const {x,y,z}=pt.multiplyScalar(.001).applyMatrix4(inverse);
      p.setXYZ(j,x,y,z);
    });
    g.computeBoundingBox();
    g.computeBoundingSphere();
  };
  for(const p of rail){
    const nose=ease(p.z,312,333);
    const panel=(1-ease(p.z,315,337))*(1-ease(p.y,1058,1086));
    if(Math.abs(p.x)<.1)p.x=0;
    p.y+=1.4*nose+3.5*panel;
    p.z-=.55*nose;
  }
  const rim=points(cap);
  const seat=[
    [14,33,0,1062.08,261.62],[12,31,1.3,1062.09,261.62],[10,29,45.46,1061.12,261.71],
    [8,27,56.7,1061.46,261.9],[6,25,58.2,1061.77,262.09],[4,23,69.06,1068.27,266.08],
    [0,21,86.15,1074.28,270.25],[1,20,89,1092.6,276.3],[16,35,0,1064.08,261.62]
  ];
  for(const [a,b,x,y,z] of seat){
    rim[a].set(-x,y,z);
    rim[b].set(x,y,z);
  }
  write(left,mates.map(j=>new THREE.Vector3(-rail[j].x,rail[j].y,rail[j].z)));
  write(right,rail);
  write(cap,rim);
  return true;
}

// V19 807-030 #7: each side includes its own narrow trailing return.
export function splitBarTrim(root:THREE.Object3D) {
  const rear=root.getObjectByName(barRear);
  if (!(rear instanceof THREE.Mesh) || barWings.some(n=>root.getObjectByName(n))) return;
  const g:THREE.BufferGeometry=rear.geometry;
  if (g.attributes.position.count!==3286 || g.index?.count!==17016 ||
      g.index.getX(4452*3)!==739 || g.index.getX(5060*3)!==839) return;
  const piece=(start:number,count:number)=>indexedSurface(g,Array.from({length:count},(_,i)=>3*(start+i)));
  for (const [side,geometry] of [piece(4452,608),piece(5060,612)].entries()) {
    const wing=new THREE.Mesh(geometry,rear.material);
    wing.name=barWings[side];
    wing.userData.garagePartName=wing.name;
    rear.add(wing);
  }
  rear.geometry=piece(0,4452);
}

// V19 open edge: conform to the fixed tunnel, never to the removable inserts.
function fitWearPad(pad: THREE.Mesh, fixed: THREE.Mesh) {
  const g: THREE.BufferGeometry = pad.geometry, wall: THREE.BufferGeometry = fixed.geometry;
  const p = g.attributes.position, ix = g.index, faces = wall.index;
  if (p.count !== 799 || ix?.count !== 4656 || faces?.count !== 11610) return;
  pad.updateWorldMatrix(true, false);
  fixed.updateWorldMatrix(true, false);
  const local = pad.matrixWorld.clone().invert().multiply(fixed.matrixWorld);
  const vertices = wall.attributes.position;
  const points = Array.from({length:vertices.count}, (_,i) =>
    new THREE.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(local));
  const triangles: THREE.Triangle[] = [];
  const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
  box.min.x = -.03; box.max.x = .03;
  const bounds = new THREE.Box3();
  for (let i=0; i<faces.count; i+=3) {
    const a=points[faces.getX(i)], b=points[faces.getX(i+1)], c=points[faces.getX(i+2)];
    if (bounds.setFromPoints([a,b,c]).intersectsBox(box)) triangles.push(new THREE.Triangle(a,b,c));
  }
  const edges = new Set<number>();
  for (let i=0; i<ix.count; i+=3) for (let j=0; j<3; j++) {
    const a=ix.getX(i+j), b=ix.getX(i+(j+1)%3), key=Math.min(a,b)*p.count+Math.max(a,b);
    if (!edges.delete(key)) edges.add(key);
  }
  if (edges.size !== 44) return;
  const rim = new Set<number>();
  for (const key of edges) { rim.add(Math.floor(key/p.count)); rim.add(key%p.count); }
  const ray = new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(1,0,0));
  const hit = new THREE.Vector3(), x = new Float32Array(p.count);
  for (let i=0; i<p.count; i++) {
    const y=p.getY(i), z=p.getZ(i);
    ray.origin.set(box.min.x,y,z);
    let seat = Infinity;
    for (const t of triangles) {
      if (ray.intersectTriangle(t.a,t.b,t.c,false,hit)) seat=Math.min(seat,hit.x);
    }
    if (seat > box.max.x || Math.abs(seat-p.getX(i)) > .025) return;
    // Approximate relief from the donor rim plane in local metres; keep UV and YZ.
    const relief = .001879 + .15363*y + .10944*z - p.getX(i);
    x[i] = seat - .00048 - (rim.has(i) ? 0 : Math.max(.00012,relief*.6));
  }
  for (let i=0; i<p.count; i++) p.setX(i,x[i]);
  p.needsUpdate=true;
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
}

// V19 stores the two removable inserts and their mounting recesses in the fixed carpet.
export function splitFloorMats(root: THREE.Object3D, calibrated: (ref:string) => boolean) {
  const fixed = root.getObjectByName(carpet);
  if (!(fixed instanceof THREE.Mesh) || !fixed.parent || !root.getObjectByName(edging)) return;
  const g: THREE.BufferGeometry = fixed.geometry;
  if (g.attributes.position.count !== 3104 || g.index?.count !== 16500) return;
  const pieces = connectedPieces(g).sort((a,b) => b.triangles.length - a.triangles.length);
  if (pieces.length < 4 || pieces[1].triangles.length < 1500 || pieces[2].triangles.length >= 1500) return;
  const surface=(parts:Piece[])=>indexedSurface(g,parts.flatMap(p=>p.triangles));
  const mats = fixed.clone(false);
  mats.name = matFace;
  mats.userData.garagePartName = matFace;
  mats.geometry = surface(pieces.slice(2));
  fixed.geometry = surface(pieces.slice(0,2));
  fixed.parent.add(mats);
  const pad = root.getObjectByName(wearPad);
  if (pad instanceof THREE.Mesh && !calibrated(wearPad) && !calibrated(carpet)) fitWearPad(pad,fixed);
}

function matMark() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024; canvas.height = 160;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#363638"; c.fillRect(0,0,1024,160);
  c.strokeStyle = "#77777a"; c.lineWidth = 3; c.setLineDash([9,6]);
  c.strokeRect(19,16,986,128);
  c.fillStyle = "#efefed"; c.font = "bold 104px Arial"; c.textAlign = "center";
  c.translate(512,116); c.scale(1.53,.94); c.fillText("PORSCHE",0,0,550);
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

export function matFinish(ref: string, mat: THREE.MeshStandardMaterial, fit: FrontFit) {
  if (ref === edging) {
    mat.roughness = fit.floorMats === "XX1" ? .52 : .93;
    mat.metalness = 0;
  } else if (ref === badge) {
    mat.color.set(0xffffff); mat.metalness = 0; mat.roughness = .82;
  } else if (ref !== matFace && isFloorMat(ref)) {
    mat.color.set(0x28282a); mat.metalness = .03; mat.roughness = .73;
  }
}

const net = floor + "050__01", elastic = floor + "051__01", frame = source + "024";
const footrest = "Cabin__dashboard__dashboard__interior_092__01__part_002", tread = source + "029";
export const isFloorNet = (ref: string) => ref === net || ref === elastic || ref === frame;
export const hasFloorNet = (fit: FrontFit) => fit.version !== "spyder" || fit.frontConsole;
const sillL="Cabin__door-trim__leftDoorTrim__interior_", sillR="Cabin__door-trim__rightDoorTrim__";
const driverSill=sillL+"011__01", passengerSill=sillR+"interior_011__01", sillInsert=sillR+"sillInsert__01";
const lidSwitch=sillL+"007__01", sillMiddle=sillL+"012__01";
const switchPieces=["064__corrected__part_008","086__01__part_012","086__01__part_013",
  "092__01__part_005","092__01__part_006"].map(id=>sillL+id);

const seatZones=["left","right"].map((side,i)=>{
  const prefix="Cabin__seats__"+side+"Seat__";
  const names=["assembly","base__assembly","cushion","carrier","interior_013__01","switchCover",
    "hingeInner","hingeOuter","interior_083__01"].map(s=>prefix+s);
  const hardware=["heightLever","heightCap","backSwitch","backRocker","seatFrame","outerRailCap","innerRailCap","powerSwitch"].map(s=>prefix+s);
  return {i,prefix,names,hardware,returns:prefix+"interior_062__01"};
});
const seatSeed=["981-99152114112","981-99152115100"];

// V19: the front and rear centre panels share a mesh. Identify whole welded
// islands by their face counts only on the validated donor, never cut across UV seams.
export function splitSeatCovers(root:THREE.Object3D,links:readonly ModelOemLink[],keep:(key:string)=>boolean) {
  for (const {i,prefix,names,returns} of seatZones) {
    const keys=[names[0],names[1],names[4],names[8],returns];
    if (keys.some(keep) || root.getObjectByName(names[2])) continue;
    if (links.some(l=>l.kind==="mesh" && (!l.assemblyId || l.assemblyId==="body" || l.assemblyId==="garage-primary") &&
        keys.includes(l.ref) && (l.note || l.skus.length && !(l.skus.length===1 && l.skus[0]===seatSeed[keys.indexOf(l.ref)])))) continue;
    const sources=keys.map(k=>root.getObjectByName(k));
    const expected=[i?13363:13512,701,4,6,24];
    if (!sources.every((o,j):o is THREE.Mesh=>o instanceof THREE.Mesh && !!o.parent && !!o.geometry.index &&
          o.geometry.attributes.position.count===expected[j])) continue;
    const [outer,centre,mark,flap,edges]=sources;
    const cover=connectedPieces(outer.geometry), pad=connectedPieces(centre.geometry);
    const panels:[number,string,string,number[]][]=[
      [0,names[0],"outer",[2336,1680,760,544,536,536,528]],
      [0,names[0]+"__thread","seam",[256,88,88,80,80]],
      [2,names[2]+"__wings","outer",[1456,680,672]],
      [2,names[2]+"__thread","seam",[104,104,104]],
      [3,names[3],"shell",[5024]],
      [4,prefix+"airbagFace","airbag",[2160]],
      [5,names[5],"plastic",i?[928,94]:[1304]],
      [6,names[6],"plastic",[3912,376,272]],
      [7,names[7],"plastic",[978,94,74]]
    ];
    const blocks=panels.map(([,key,,sizes])=>cover.filter(p=>sizes.includes(p.triangles.length) &&
      (!i || p.triangles.length!==94 || (p.box.getSize(new THREE.Vector3()).z>.12)===(key===names[5]))));
    const sizes=(pieces:Piece[])=>pieces.map(p=>p.triangles.length).sort((a,b)=>b-a).join();
    if (sizes(pad)!=="604,328,184,104" || new Set(blocks.flat()).size!==cover.length ||
        !blocks.every((parts,j)=>sizes(parts)===panels[j][3].join())) continue;
    const split=(mesh:THREE.Mesh,parts:Piece[][],specs:[number,string,string,number[]][])=>{
      const g=mesh.geometry;
      for (const [j,[owner,key,role]] of specs.entries()) {
        const m=j===0?mesh:mesh.clone(false);
        m.geometry=indexedSurface(g,parts[j].flatMap(p=>p.triangles));
        m.name=key;
        m.userData.garagePartName=names[owner];
        m.userData.seatLayer=role;
        if (m!==mesh) mesh.parent!.add(m);
      }
      g.dispose();
    };
    split(outer,blocks,panels);
    split(centre,[pad.filter(p=>p.triangles.length===604),pad.filter(p=>p.triangles.length!==604)],
      [[1,names[1],"centre",[]],[2,names[2],"centre",[]]]);
    mark.userData.seatLayer="airbagMark";
    edges.userData.garagePartName=names[8];
    edges.userData.seatLayer=flap.userData.seatLayer="plastic";
  }
}

// PET 817-008 / 023 / 025. Dimensions in the V19 body frame (mm), not survey measurements.
function seatHardware(power:FrontFit["powerSeat"]) {
  const extrude=(shape:THREE.Shape,depth:number,r:number)=>new THREE.ExtrudeGeometry(shape,{
    depth,bevelEnabled:true,bevelSegments:3,bevelSize:r,bevelThickness:r,curveSegments:18
  });
  const polygon=(pts:number[][])=>new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x,y)));
  const side=(shape:THREE.Shape,x:number,y:number,z:number,depth:number,r:number)=>
    extrude(shape,depth,r).rotateY(Math.PI/2).translate(x,y,z);
  const round=(r:number)=>{
    const s=new THREE.Shape();
    s.absarc(0,0,r,0,2*Math.PI,false);
    return s;
  };
  const combine=(parts:THREE.BufferGeometry[])=>mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p));
  const frame:THREE.BufferGeometry[]=[],caps:THREE.BufferGeometry[]=[];
  for (const x of [518,155]) {
    const track=(pts:number[][],z:number,length:number)=>extrude(polygon(pts),length,.55)
      .translate(x,0,z).rotateX(-.116).translate(0,109,0);
    frame.push(
      track([[-16,16],[-16,0],[16,0],[16,16],[10,16],[10,13],[13,13],[13,3],[-13,3],[-13,13],[-10,13],[-10,16]],-232,456),
      track([[-10,6],[10,6],[10,10],[7,10],[7,21],[13,21],[13,24],[-13,24],[-13,21],[-7,21],[-7,10],[-10,10]],-207,388),
      side(polygon([[-154,149],[-118,209],[-78,185],[52,159],[157,148],[182,135],[174,111],[116,117],[93,133],[-90,154]]),x-6,0,0,12,1),
      side(polygon([[180,90],[204,86],[217,73],[177,75]]),x-17,0,0,34,.65)
    );
    const inner=x===155;
    const plate=polygon([[171,124],[166,146],[123,167],[101,192],[-37,246],[-75,269],
      [-93,271],[-104,255],[-67,200],[28,170],[117,138]]);
    const slot=new THREE.Path();
    slot.absellipse(-32,217,33,9,0,2*Math.PI,true,-.39);
    plate.holes.push(slot);
    frame.push(side(plate,inner?162:504,0,0,7,.9),
      side(round(13),x-9,149,-146,18,1),
      side(round(12),x-10,186,119,20,.8),
      side(polygon([[-231,133],[-220,114],[-194,114],[-189,132]]),x-17,0,0,34,.6),
      side(polygon([[-94,270],[-77,270],[-67,252],[-83,251]]),inner?163:482,0,0,28,.8),
      side(polygon([[133,178],[118,170],[107,191],[123,195]]),inner?163:484,0,0,26,.8)
    );
    const hood=extrude(polygon([[-20,0],[-18,18],[-14,22],[14,22],[18,18],[20,0],
      [17,0],[15,17],[13,19],[-13,19],[-15,17],[-17,0]]),69,.65);
    const p=hood.attributes.position;
    for(let j=0;j<p.count;j++){
      const t=Math.max(0,(p.getZ(j)-55)/15);
      p.setY(j,p.getY(j)*(1-.53*t));
      p.setX(j,p.getX(j)*(1-.11*t));
    }
    hood.computeVertexNormals();
    const nose=extrude(polygon([[-18,0],[-14,9],[14,9],[18,0]]),2,.65).translate(0,0,239);
    caps.push(combine([hood.translate(0,0,172),nose]).translate(x,-1,0).rotateX(-.116).translate(0,109,0));
  }
  if (power) {
    const plate=new THREE.Shape();
    plate.moveTo(-195,204).lineTo(-64,204).quadraticCurveTo(-53,204,-30,235)
      .bezierCurveTo(-89,269,-153,274,-210,245).lineTo(-199,207).quadraticCurveTo(-198,204,-195,204);
    const bed=[side(plate,577,0,0,7,1.35)],keys:THREE.BufferGeometry[]=[],trim:THREE.BufferGeometry[]=[];
    const key=(z:number,y:number,w:number,h:number,tilt:number)=>{
      const shape=new THREE.Shape(),a=w/2,b=h/2,r=Math.min(a,b,4);
      shape.moveTo(-a+r,-b).lineTo(a-r,-b).quadraticCurveTo(a,-b,a,-b+r).lineTo(a,b-r)
        .quadraticCurveTo(a,b,a-r,b).lineTo(-a+r,b).quadraticCurveTo(-a,b,-a,b-r)
        .lineTo(-a,-b+r).quadraticCurveTo(-a,-b,-a+r,-b);
      const layer=(x:number,d:number,lip:number)=>side(shape,x,0,0,d,lip).rotateX(tilt).translate(0,y,z);
      bed.push(layer(585,1.5,2.3));
      trim.push(layer(587,6,1.2));
      keys.push(layer(594,1,.5));
    };
    key(118,216,55,11,.03);
    key(155,218,11,13,.09);
    key(74,229,10,35,-.42);
    if(power==="P07"){
      key(115,236,21,8,.04);
      key(94,237,8,18,-.39);
    }
    bed.push(side(round(15),584,229,183,3,1));
    trim.push(side(round(13),587,229,183,5,1));
    keys.push(side(round(10.8),592,229,183,2,.75));
    for(let j=0;j<4;j++)trim.push(side(round(.95),594,9,0,.7,.3).rotateX(j*Math.PI/2).translate(0,229,183));
    frame.push(new THREE.CylinderGeometry(16,16,108,24).rotateZ(Math.PI/2).translate(352,180,103),
      new THREE.CylinderGeometry(9,9,356,16).rotateZ(Math.PI/2).translate(336,180,103));
    for(const x of [155,518]){
      frame.push(new THREE.CylinderGeometry(6,6,321,12).rotateX(Math.PI/2-.116).translate(x,124,-8),
        side(polygon([[-123,148],[-119,194],[-89,195],[-79,159]]),x-12,0,0,24,2));
    }
    return [combine(keys),combine(trim),combine(bed),null,combine(frame),...caps];
  }
  const paddle=new THREE.Shape();
  paddle.moveTo(-16,11).bezierCurveTo(-10,23,7,24,17,12).bezierCurveTo(29,-2,18,-23,0,-23)
    .bezierCurveTo(-15,-23,-24,-10,-21,3).quadraticCurveTo(-35,11,-51,10)
    .lineTo(-99,5).quadraticCurveTo(-106,5,-106,11).quadraticCurveTo(-106,15,-100,16)
    .lineTo(-49,23).bezierCurveTo(-34,24,-22,19,-16,11);
  const lever=combine([side(round(21),580,225,124,12,1.2),side(paddle,591,225,124,16,2.1)]);
  const cap=side(round(15.8),609,225,124,1.4,.85);
  const rocker=(width:number,height:number,x:number,d:number,r:number)=>{
    const s=new THREE.Shape();
    s.moveTo(-width,-height+6).quadraticCurveTo(-width,-height,0,-height)
      .quadraticCurveTo(width,-height,width,-height+6).lineTo(width-1.8,height-5)
      .quadraticCurveTo(width-1.8,height,0,height).quadraticCurveTo(1.8-width,height,1.8-width,height-5)
      .closePath();
    return side(s,x,0,0,d,r).rotateX(-.29).translate(0,226,66);
  };
  const socket=rocker(11,22,578,7,1.4),button=rocker(7,18,585,10,1.9);
  const path=new THREE.CatmullRomCurve3([[512,160,122],[505,159,228],[496,156,253],[474,155,261],
    [372,155,261],[351,158,253],[345,170,225],[345,202,168]].map(v=>new THREE.Vector3(...v)));
  frame.push(new THREE.TubeGeometry(path,42,4.6,10,false),
    new THREE.CylinderGeometry(8,8,111,16).rotateZ(Math.PI/2).translate(423,155,261),
    side(polygon([[-176,198],[-168,211],[-124,189],[-120,174],[-140,175]]),338,0,0,14,1),
    new THREE.CylinderGeometry(7,7,369,12).rotateZ(Math.PI/2).translate(336.5,179,128));
  return [lever,cap,socket,button,combine(frame),...caps];
}

function fitPowerBolsters(root:THREE.Object3D,names:string[],keep:(key:string)=>boolean) {
  const group=[names[0],names[0]+"__thread",names[1],names[2],names[2]+"__wings",names[2]+"__thread"];
  if(group.some(keep))return;
  const v=new THREE.Vector3(),smooth=THREE.MathUtils.smoothstep;
  for(const key of group) {
    const mesh=root.getObjectByName(key);
    if(!(mesh instanceof THREE.Mesh))continue;
    mesh.updateWorldMatrix(true,false);
    const g=mesh.geometry,p=g.attributes.position,inverse=mesh.matrixWorld.clone().invert();
    for(let j=0;j<p.count;j++) {
      v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld);
      const offset=v.x-Math.sign(v.x)*.336;
      const band=smooth(Math.abs(offset),.126,.184)*(1-smooth(Math.abs(offset),.205,.25));
      const back=smooth(v.y,.35,.48)*(1-smooth(v.y,.65,.814))*smooth(v.z,-.38,-.245);
      const pad=smooth(v.y,.265,.35)*smooth(v.z,-.168,-.06)*(1-smooth(v.z,.145,.275));
      v.z+=.024*back*band;
      v.y+=.016*pad*band;
      v.x-=Math.sign(offset)*.008*(back+pad)*band;
      v.applyMatrix4(inverse);
      p.setXYZ(j,v.x,v.y,v.z);
    }
    p.needsUpdate=true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
}

export function prepareSeatHardware(root:THREE.Object3D,keep:(key:string)=>boolean,power:FrontFit["powerSeat"]) {
  let parts:ReturnType<typeof seatHardware>|undefined;
  for(const {i,names,hardware} of seatZones) {
    const panel=root.getObjectByName(names[5]);
    if(!(panel instanceof THREE.Mesh && panel.parent && panel.userData.seatLayer==="plastic") ||
       keep(names[5]) || hardware.some(key=>!!root.getObjectByName(key))) continue;
    panel.updateWorldMatrix(true,false);
    const sign=i?-1:1;
    const transform=panel.parent.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeScale(sign*.001,.001,.001));
    if(power) {
      if(power==="P07")fitPowerBolsters(root,names,keep);
      for(const n of [5,6,7]){
        const part=root.getObjectByName(names[n]);
        if(part && !keep(names[n]))part.userData.seatLayer="seatSilver";
      }
    }
    const shapes=parts??=seatHardware(power);
    const layers=power?["keyFace","chrome","socket","","rail","plastic","plastic"]:
      ["lever","plastic","socket","lever","rail","plastic","plastic"];
    shapes.forEach((geometry,n)=>{
      const key=hardware[power && n<4?7:n];
      if(!geometry || keep(key))return;
      const m=new THREE.Mesh(geometry,panel.material);
      m.name=power && n===1?key+"__trim":power && n===2?key+"__base":key;
      m.userData={...panel.userData,garagePartName:key,sourceObject:key,seatLayer:layers[n]};
      m.applyMatrix4(transform);
      panel.parent!.add(m);
    });
  }
}

const sportPlus=(fit:FrontFit)=>fit.powerSeat==="P07" || fit.version==="spyder" || (fit.version==="boxster-sport" && fit.inlet==="011");
type SeatFabric=[string,string,string,string];
const seatCodes:Partial<Record<InteriorAppearance["code"],SeatFabric>>={
  DK4:["1D0","2W0","GDA","5Q0"],DJ6:["3F0","8U3","GEA","4U0"],DM5:["2E0","9U1","GFA","6W0"],OV5:["OV6","BD2","GGA","8Y0"],
  GMJ:["GHB","PQ4","GMB","OA6"],GNJ:["GHB","PN2","GNB","OA6"],GPJ:["GHB","PM3","GPB","OA6"],
  A11:["GDC","8YR","GDC","5Q0"],"9B0":["GEC","7A0","GEC","4U0"],"7J0":["GFC","9H6","GFC","6W0"],
  "6A0":["GGC","6U7","GGC","8Y0"],OA1:["GHC","PL1","GHC","OA6"],"6J0":["GKC","8C0","GKC","3T0"],
  N12:["GLC","N11","GLC","OE1"],GMG:["GMC","PQ4","GMC","OD9"],GNG:["GNC","PN2","GNC","OB7"],
  GPG:["GPC","PM3","GPC","OC8"],DTO:["GFC","9H6","GFC","6W0"]
};
function seatNumbers(fit:FrontFit,i:number) {
  const {code,layout,upholstery}=fit.cabin;
  const plus=sportPlus(fit),spy=fit.version==="spyder",vent=fit.ventilated;
  const side=i?"2":"1",back="14"+side,pad="16"+side;
  if (plus && !vent && (spy || fit.inlet==="011" && fit.version==="boxster-sport" && (code==="A11" || layout==="gts"))) {
    const [a,b]=code==="DSN"?["DSY","DSA"]:code==="DJS"?(spy?["DSZ","DSB"]:["DVG","DJP"]):
      spy && code==="N12"?["RBM","RBL"]:["DSI","DSD"];
    return ["981.521.141."+(spy?"03":"02")+a,"981.521.151.002W0","991.521."+pad+(fit.powerSeat?".49":".48")+b,"D20"];
  }
  const shade=seatCodes[layout==="gts" && plus?"A11":code];
  if (!shade) return ["","","",plus?"D20":""];
  const [a,b,c,d]=shade;
  if (upholstery==="leatherette" && layout==="solid") {
    if (plus || vent || fit.powerSeat) return ["","","",plus?"D20":d];
    return ["981.521."+back+".01"+a,"981.521.151.00"+b,"981.521."+pad+".00"+c,d];
  }
  const pack=layout==="package",special=code==="6J0" || code==="N12";
  if (plus && pack) return ["","","","D20"];
  const outer=plus?(special?8:4)+Number(vent):special?(vent?17:16):(pack?12:13)+(vent?2:0);
  const middle=special?(vent?6:5):(pack?0:1)+(vent?2:0);
  const cushion=plus?(special?39:38)+(vent?2:0)+(fit.powerSeat?4:0):(special?28:pack?26:27)+(vent?3:0)+(fit.powerSeat?6:0);
  return ["991.521."+(plus?"141":back)+"."+String(outer).padStart(2,"0")+a,
    "991.521.151.0"+middle+b,"991.521."+pad+"."+cushion+c,plus?"D20":d];
}
function seatPart(ref:string,fit:FrontFit,body:readonly string[]):CabinTrim|undefined {
  if (!ref.startsWith("Cabin__seats__")) return;
  for (const {i,names,hardware} of seatZones) {
    const j=hardware.indexOf(ref);
    if (j>=0 && body.includes(names[5])) {
      const spy=fit.version==="spyder",plus=sportPlus(fit);
      const base=plus?"817-023":"817-008";
      const rail=spy?"座椅导轨":(plus?"817-015":"817-000")+" · 1";
      if(fit.powerSeat) {
        const adaptive=fit.powerSeat==="P07",side=i?"右座":"左座";
        if(j===7) {
          const oem=spy?(i?"7PP.959.748.ABDMN":"9A7.959.747.CL0H"):
            "7PP.959."+(i?"748":"747")+"."+(adaptive?"Q":"P")+"DMN";
          return {tab:"seats",name:side+(adaptive?" · 18 向自适应座椅开关模块":" · 14 向电动座椅开关模块"),
            pos:spy?"817-023 · 11":"817-025 · 12",oem};
        }
        if(j===4) {
          const late=fit.year>2015 || fit.year===2015 && fit.period==="IY2";
          const oem=spy || fit.year===2015 && !fit.period?"":late?"9P1.881."+(i?"106":"105")+".G":"991.521."+(i?"202":"201")+".01";
          return {tab:"seats",name:side+" · 电动座椅底架及滑轨",pos:spy?"座椅底架":base+" · 1",oem};
        }
        if(j===5)return {tab:"seats",name:side+" · 外侧导轨盖板",pos:"座椅导轨",oem:""};
      }
      if(j===7)return;
      const [title,pos,oem]=[
        ["高度调节手柄",base+(spy?" · 4":" · 6"),"981.521."+(i?"628":"627")+".001E0"],
        ["高度调节手柄盖罩",base+(spy?" · 5":plus?" · 7":" · 13"),"981.521.629.001E0"],
        ["靠背调节开关","817-025"+(spy?" · 9":" · 12"),"997.613."+(i?"714":"713")+".01"],
        ["靠背调节按钮","817-025"+(spy?" · 8":" · 11"),"981.613.713.001E0"],
        ["座椅底架及滑轨",base+" · 1","981.521."+(i?"202":"201")+".00"],
        ["外侧导轨盖板",rail,spy?"":"991.521."+(i?"360":"359")+".001E0"],
        ["内侧导轨盖板",rail,spy?"":"991.521."+(i?"361":"362")+".001E0"]
      ][j];
      return {tab:"seats",name:(i?"右座":"左座")+" · "+title,pos,oem};
    }
    const n=names.indexOf(ref);
    if (n<0 || !body.includes(names[3])) continue;
    const plus=sportPlus(fit),side=i?"右座":"左座",oem=seatNumbers(fit,i);
    if(fit.powerSeat && n>=5 && n<=7){
      const sideName=side+" · ";
      if(n===5)return {tab:"seats",name:sideName+"电动调节开关挡板",pos:(plus?"817-023":"817-008")+" · 2",oem:"991.521."+(i?"326":"325")+".00D20"};
      if(n===7)return {tab:"seats",name:sideName+"外侧铰链盖",pos:(plus?"817-015":"817-000")+" · 2",oem:"991.521."+(i?"316":"315")+".00D20"};
      return {tab:"seats",name:sideName+"内侧铰链盖",pos:fit.version==="spyder"?"座椅内侧":"817-000 · 3",oem:fit.version==="spyder"?"":"991.521."+(i?"337":"338")+".00D20"};
    }
    const name=["靠背外套","靠背中央面套","座垫面套","靠背托架","侧气囊外盖及标识","调节开关挡板","内侧铰链盖","外侧铰链盖","座垫后缘遮片"][n];
    const cover=plus?"817-017":"817-002";
    const pos=[cover+" · 1",cover+" · 6",cover+" · 11",(plus?"817-019":"817-004")+" · 1","812-050 · 6",
      (plus?"817-023":"817-008")+" · 2",plus?"座椅内侧":"817-000 · 3",fit.version==="spyder"?"座椅外侧":plus?"817-015 · 2":"817-000 · 3","座垫后缘"][n];
    const numbers=[...oem.slice(0,3),(plus?"991":"981")+".521."+(i?"304":"303")+(plus?".03D20":".001E0"),
      oem[3]?"991.803."+(i?"082":"081")+".01"+oem[3]:"","981.521."+(i?"326":"325")+".001E0",
      plus?"":"981.521."+(i?"337":"338")+".001E0",fit.version==="spyder"?"":"981.521."+(i?"336":"335")+".001E0",""];
    return {tab:"seats",name:side+" · "+name,pos,oem:numbers[n],oldSeed:seatSeed[n]};
  }
}

function seatSurface(layer:string,style:InteriorAppearance,fit?:FrontFit):Surface {
  const plus=fit && sportPlus(fit);
  const sporty=plus && !fit.ventilated && (fit.version==="spyder" || fit.inlet==="011" && fit.version==="boxster-sport" && (style.code==="A11" || style.layout==="gts"));
  if (layer==="chrome" || layer==="seatSilver" || layer==="keyFace")
    return {finish:"metal",hex:layer==="chrome"?"#D5D6DA":layer==="keyFace"?"#999CA0":"#898C91",region:"seat-"+layer};
  const red=fit?.version==="spyder" && style.code==="N12";
  if (layer==="rail") return {finish:"metal",hex:"#34363A",region:"seat-rail"};
  if (layer==="socket" || layer==="lever") return {finish:"polymer",hex:layer==="socket"?"#101012":"#2B2B2D",region:"seat-control"};
  if (layer==="plastic") return {finish:"polymer",hex:"#1A1A1C",region:"seat-hardware"};
  if (layer==="shell" || layer==="airbag" || layer==="airbagMark") return plus ? {finish:"metal",hex:"#9B9FA3",region:"seat-silver"} :
    {finish:"polymer",hex:layer==="shell"?"#1A1A1C":upholstery(style,"seat-outer").hex,region:"seat-frame"};
  if (layer==="seam") return {finish:"leather",hex:sporty && !red && style.layout!=="gts"?"#19191B":style.stitchHex,region:"seat-stitch"};
  const inner=layer==="centre",region=inner?"seat-centre":"seat-outer";
  if (sporty) return {finish:inner?"alcantara":"leather",hex:red && !inner?style.primaryHex:"#141416",region};
  const normal=upholstery(style,region);
  return fit?.ventilated && normal.finish==="alcantara"?{...normal,finish:"leather"}:normal;
}

const shoulders=["left","right"].map((side,i)=>{
  const base="Cabin__seats__"+side+"Seat__";
  const button=base+"interior_080__01";
  return {button,back:base+"assembly",lining:base+"interior_083__01",
    positions:[button,button+"__inside"].map((key,j)=>({
      key,housing:key+"__housing",left:i===j,label:(i?"右座":"左座")+(j?"内侧":"外侧")
    }))};
});

function releasePart(ref:string,fit:FrontFit,body:readonly string[]):CabinTrim|undefined {
  for (const seat of shoulders) for (const part of seat.positions) {
    const button=ref===part.key;
    if (!button && ref!==part.housing) continue;
    if (!body.includes(part.housing)) return;
    const plus=sportPlus(fit);
    const pos=(plus?"817-019":"817-004")+(button?" · 3":" · 4");
    const suffix=button ? (part.left?"623.00V08":"624.00V08") :
      plus ? (part.left?"621.03D20":"622.01D20") : (part.left?"621.00D20":"622.00D20");
    return {tab:"seats",pos,oem:"991.521."+suffix,oldSeed:ref===seat.button?"981-99152162300":undefined,
      name:part.label+(button?"靠背解锁按钮 · 电镀银":"靠背解锁按钮座 · 银灰色")};
  }
}

// V19 groups the two buttons, the two recess floors and the upholstered back separately.
// Keep all original faces and UV seams. Order each pair outboard first in vehicle space.
export function splitSeatShoulders(root:THREE.Object3D,links:readonly ModelOemLink[],keep:(key:string)=>boolean) {
  for (const [i,seat] of shoulders.entries()) {
    const keys=[seat.button,seat.back,seat.lining];
    if (keys.some(keep) || root.getObjectByName(seat.positions[0].housing)) continue;
    const seeds=["981-99152162300","981-99152114112",undefined];
    if (links.some(l=>l.kind==="mesh" && (!l.assemblyId || l.assemblyId==="body" || l.assemblyId==="garage-primary") &&
        keys.includes(l.ref) && (l.note || l.skus.length && !(l.skus.length===1 && l.skus[0]===seeds[keys.indexOf(l.ref)])))) continue;
    const sources=keys.map(key=>root.getObjectByName(key));
    const counts=[234,i?14955:15104,26];
    if (!sources.every((m,j):m is THREE.Mesh=>m instanceof THREE.Mesh && !!m.parent && !!m.geometry.index &&
        m.geometry.attributes.position.count===counts[j])) continue;
    const groups=sources.map((mesh,j)=>{
      mesh.updateWorldMatrix(true,false);
      const pieces=connectedPieces(mesh.geometry);
      const n=[220,1536,8][j];
      const pair=pieces.filter(p=>p.triangles.length===n);
      const x=(piece:Piece)=>piece.box.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).x;
      pair.sort((a,b)=>Math.abs(x(b))-Math.abs(x(a)));
      return {mesh,pair,rest:pieces.filter(p=>p.triangles.length!==n)};
    });
    if (!groups.every(({pair,rest},j)=>pair.length===2 && (j===0?!rest.length:rest.length>0))) continue;
    for (const [j,{mesh,pair,rest}] of groups.entries()) {
      const g=mesh.geometry;
      for (const [side,part] of seat.positions.entries()) {
        const owner=j===0?part.key:part.housing;
        const m=j===0 && side===0 ? mesh : mesh.clone(false);
        m.geometry=indexedSurface(g,pair[side].triangles);
        m.name=j===2?owner+"__floor":owner;
        m.userData.garagePartName=owner;
        if (m!==mesh) mesh.parent!.add(m);
      }
      if (rest.length) mesh.geometry=indexedSurface(g,rest.flatMap(p=>p.triangles));
      g.dispose();
    }
  }
}

const seatLocks=["left","right"].map((side,i)=>{
  const ref="Cabin__seats__"+side+"Seat__interior_";
  return {body:ref+"009__01",release:ref+"082__01",cover:ref+"083__01",trim:source+(i?"049":"048"),
    oem:i?"991.803.184.06":"991.803.183.00",buttonSeed:i?"981-99180318305":"981-99180318300"};
});
const mirroredLock=seatLocks[1].body+"__mirrored_from_left";
export function seatLockOwner(ref:string) {
  if (ref===mirroredLock) return seatLocks[1].body;
  return seatLocks.find(p=>p.release===ref)?.body;
}
export function stockRelease(ref:string,skus:readonly string[]) {
  return skus.length===1 && seatLocks.some(p=>p.release===ref && p.buttonSeed===skus[0]);
}

// V19: each 009 includes a cushion insert; each 083 includes the dark floor of the buckle slot.
function separateSeatPiece(mesh:THREE.Mesh,owner:string,suffix:string,cut:number,count:number) {
  const g=mesh.geometry,index=g.index,p=g.attributes.position;
  if (!index) return;
  const part:number[]=[], rest:number[]=[];
  for (let i=0;i<index.count;i+=3) {
    const inside=p.getZ(index.getX(i))<cut;
    if ((p.getZ(index.getX(i+1))<cut)!==inside || (p.getZ(index.getX(i+2))<cut)!==inside) return;
    (inside?part:rest).push(i);
  }
  const piece=indexedSurface(g,part);
  if (!rest.length || piece.attributes.position.count!==count) {piece.dispose();return}
  const child=mesh.clone(false);
  child.geometry=piece;
  child.name=mesh.name+suffix;
  child.userData.garagePartName=owner;
  mesh.geometry=indexedSurface(g,rest);
  mesh.parent!.add(child);
  g.dispose();
  return child;
}

export function prepareSeatLocks(root:THREE.Object3D,links:readonly ModelOemLink[],keep:(ref:string)=>boolean) {
  for (const [i,part] of seatLocks.entries()) {
    const key=i?mirroredLock:part.body;
    if (links.some(l=>l.kind==="mesh" && (!l.assemblyId || l.assemblyId==="body" || l.assemblyId==="garage-primary") &&
        [key,part.body,part.trim,part.cover].includes(l.ref) &&
        (l.note || l.skus.length && !(l.ref===part.body && l.skus.length===1 && l.skus[0]==="981-"+part.oem.replaceAll(".",""))))) continue;
    const mesh=root.getObjectByName(key),original=root.getObjectByName(part.body);
    if (!(mesh instanceof THREE.Mesh && mesh.parent && original instanceof THREE.Mesh) ||
        mesh.geometry.attributes.position.count!==572 || mesh.geometry.index?.count!==2964 ||
        (i && (original.geometry.attributes.position.count!==45 || original.geometry.index?.count!==174)) ||
        [part.trim,key,part.body].some(keep) || !root.getObjectByName(part.trim)) continue;
    const insert=separateSeatPiece(mesh,part.trim,"__inset",-.1,60);
    if (!insert) continue;
    insert.name=part.trim+"__inset";
    if (i) {
      // The 58 triangles in the original right foot are also in the complete right mesh.
      mesh.name=original.name;
      mesh.userData={...original.userData,garagePartName:part.body};
      original.removeFromParent();
      original.geometry.dispose();
    }
    const cover=root.getObjectByName(part.cover);
    if (cover instanceof THREE.Mesh && cover.parent && !keep(part.cover) &&
        cover.geometry.attributes.position.count===32 && cover.geometry.index?.count===72)
      separateSeatPiece(cover,part.body,"__slot",-.1,6);
  }
}

const beltPrefix="Cabin__liner__718__CINTURE_";
const beltLeft=beltPrefix+"OFF_SUB0", beltRight=beltPrefix+"Passanger";
const beltFittings=[beltPrefix+"OFF_SUB1",beltPrefix+"OFF_SUB2"];
const beltSeed="981-98180303300";
export function seatBeltOwner(ref:string) {
  if (ref===beltLeft || beltFittings.includes(ref)) return beltLeft;
  if (ref===beltRight || ref===beltRight+"_SUB1" || ref===beltRight+"_SUB2") return beltRight;
}
export const stockBelt=(ref:string, skus:readonly string[])=>beltFittings.includes(ref) && skus.length===1 && skus[0]===beltSeed;

// 812-000 #1: the two straps share a mirrored profile. Derive the mirror plane
// from the installed straps, not the body origin or the loose GT7 sliders.
export function prepareSeatBelts(root:THREE.Object3D, keep:(key:string)=>boolean) {
  const left=root.getObjectByName(beltLeft), right=root.getObjectByName(beltRight);
  if (!(left instanceof THREE.Mesh && right instanceof THREE.Mesh) || root.getObjectByName(beltRight+"_SUB1")) return;
  const fittings=beltFittings.map(key=>root.getObjectByName(key));
  if (!fittings.every((m,i):m is THREE.Mesh=>m instanceof THREE.Mesh && m.geometry.attributes.position.count===[100,48][i])) return;
  const straps=[left,right].map(mesh=>{
    mesh.updateWorldMatrix(true,false);
    const p=mesh.geometry.attributes.position;
    return Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
  });
  const [a,b]=straps;
  if (a.length!==100 || b.length!==100) return;
  const offset=a.reduce((sum,v,i)=>sum+v.x+b[i].x,0)/a.length;
  const mirror=new THREE.Matrix4().makeScale(-1,1,1).setPosition(offset,0,0);
  if (!a.every(v=>{v.applyMatrix4(mirror);return b.some(w=>v.distanceToSquared(w)<1e-10)})) return;
  const local=right.matrixWorld.clone().invert().multiply(mirror);
  for (const [i,source] of fittings.entries()) {
    source.updateWorldMatrix(true,false);
    const copy=new THREE.Mesh(source.geometry.clone(),source.material);
    copy.name=beltRight+"_SUB"+(i+1);
    copy.userData={...source.userData,garagePartName:beltRight,sourceObject:copy.name};
    copy.applyMatrix4(local.clone().multiply(source.matrixWorld));
    right.add(copy);
  }
  for (const id of ["115","118"]) {
    const key="Cabin__dashboard__seatBelts__interior_"+id+"__01", loose=root.getObjectByName(key);
    if (loose instanceof THREE.Mesh && loose.geometry.attributes.position.count===236 && !keep(key)) {
      loose.removeFromParent();
      loose.geometry.dispose();
    }
  }
}

const anchorL=sillL+"009__01__part_033", anchorR=sillR+"beltCover__01";

// PET 812-000 #2: V19 retained half of the left cap. Use the inside face of each belt end as its datum.
export function prepareBeltCaps(root:THREE.Object3D) {
  const left=root.getObjectByName(anchorL);
  const straps=[beltLeft,beltRight].map(s=>root.getObjectByName(s));
  if(!(left instanceof THREE.Mesh) || left.geometry.index?.count!==132 || root.getObjectByName(anchorR) ||
    !straps.every(m=>m instanceof THREE.Mesh && m.geometry.attributes.position.count===100))return;
  left.updateWorldMatrix(true,false);
  const profile=[[12.9,.08],[13.6,.3],[13.9,.8],[13.9,2.6],[13.5,3.6],[12.6,4.3],[11,4.75],[7.5,5.2],[.01,5.45]];
  for(const [i,belt] of straps.entries()){
    if(!(belt instanceof THREE.Mesh))continue;
    belt.updateWorldMatrix(true,false);
    const [a,b,c]=(i?[87,89,90]:[88,87,89]).map(j=>new THREE.Vector3()
      .fromBufferAttribute(belt.geometry.attributes.position,j).applyMatrix4(belt.matrixWorld));
    const normal=new THREE.Triangle(a,b,c).getNormal(new THREE.Vector3());
    if((i?-1:1)*normal.x>0)normal.negate();
    const origin=a.multiplyScalar(.39).addScaledVector(b,.195).addScaledVector(c,.415);
    const shape=new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r*.001,h*.001)),36);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),normal));
    shape.translate(origin.x,origin.y,origin.z);
    if(i===0){
      left.geometry.dispose();
      left.geometry=shape.applyMatrix4(left.matrixWorld.clone().invert());
    }else{
      const cap=new THREE.Mesh(shape.applyMatrix4(belt.matrixWorld.clone().invert()),left.material);
      cap.name=cap.userData.garagePartName=anchorR;
      belt.add(cap);
    }
  }
}

export function prepareSills(root:THREE.Object3D) {
  const right=root.getObjectByName(passengerSill);
  if(!(right instanceof THREE.Mesh) || right.geometry.index?.count!==2520 || root.getObjectByName(sillInsert))return;
  const controls=[lidSwitch,...switchPieces].map(key=>root.getObjectByName(key));
  const counts=[402,768,24,24,1152,1152];
  if(!controls.every((m,i)=>m instanceof THREE.Mesh && m.geometry.index?.count===counts[i]))return;
  // The donor has three overlapping skins. Register the bezel, artwork and rockers to the intact sill crown.
  const lift=[4.45,4.9,7.5,7.5,7.7,7.7];
  controls.forEach((m,i)=>{
    if(!(m instanceof THREE.Mesh))return;
    m.geometry.translate(0,lift[i]*.001,0);
  });

  fitSillTray(right);
}

// PET 807-015 #8/#9. Keep the V19 crown boundary; both profiles use the same curved seat.
function fitSillTray(right: THREE.Mesh) {
  const g: THREE.BufferGeometry=right.geometry, p=g.attributes.position, uv=g.attributes.uv;
  if(!g.index || p.count!==455 || !uv || !g.attributes.normal || g.index.getX(501)!==109 || g.index.getX(2348)!==431)return;
  const outside=[4,110,109,424,431,113,119], inside=[102,101,100,107,108,112,114];
  const edge=new Set([...outside,...inside]), original=g.index.array;
  const shell:number[]=[];
  for(let i=0;i<original.length;i+=3){
    const a=original[i],b=original[i+1],c=original[i+2];
    if(!edge.has(a)||!edge.has(b)||!edge.has(c))shell.push(a,b,c);
  }
  if(original.length-shell.length!==36)return;
  const stations=outside.map((id,i)=>1000*(p.getZ(outside[0])-(p.getZ(id)+p.getZ(inside[i]))/2));
  const pos=Array.from(p.array),tex=Array.from(uv.array);
  let indices=shell;
  const face=(a:number,b:number,c:number,d:number)=>indices.push(a,b,c,c,b,d);
  function point(z:number, fraction:number, y:number){
    const i=stations.findIndex(s=>s>=z)-1;
    const t=(z-stations[i])/(stations[i+1]-stations[i]);
    const value=(attr:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,k:number)=>{
      const at=(j:number)=>THREE.MathUtils.lerp(attr.getComponent(outside[j],k),attr.getComponent(inside[j],k),fraction);
      return THREE.MathUtils.lerp(at(i),at(i+1),t);
    };
    tex.push(value(uv,0),value(uv,1));
    return pos.push(value(p,0),value(p,1)+y*.001,value(p,2))/3-1;
  }
  const ends=[40,41,43,46,50,...stations.slice(1,-1),409,413,416,418,419];
  function section(i:number,inset:number){
    const j=Math.min(i,ends.length-1-i);
    const z=ends[i]+(i<5?1:-1)*([1,.9,.65,.3,0][j]??0)*inset;
    const width=.414-([.31,.164,.072,.018,0][j]??0)-inset/25;
    return {z,width};
  }
  function ring(inset:number,y:number){
    const left:number[]=[],right:number[]=[];
    ends.forEach((_,i)=>{
      const {z,width}=section(i,inset);
      left.push(point(z,.5-width,y));right.push(point(z,.5+width,y));
    });
    return [...left,...right.reverse()];
  }
  function join(a:number[],b:number[]){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face(a[i],a[j],b[i],b[j]);
    }
  }
  function cap(loop:number[],bottom=false){
    const a=bottom?[...loop].reverse():loop;
    for(let i=0;i<ends.length-1;i++)face(a[i],a[i+1],a.at(-1-i)!,a.at(-2-i)!);
  }
  const mouth=ring(0,0), outer=[...outside,...inside.slice().reverse()];
  const stops=[0,5,6,7,8,9,ends.length-1];
  const corners=[...stops,...stops.map(i=>i+ends.length)];
  for(let i=0;i<outer.length;i++){
    const j=(i+1)%outer.length;
    const first=corners[i],last=corners[j]||mouth.length;
    const pivot=i%outside.length===0?last-1:first;
    indices.push(outer[i],outer[j],mouth[pivot]);
    for(let k=first;k<last;k++)
      indices.push(outer[k<pivot?i:j],mouth[(k+1)%mouth.length],mouth[k]);
  }
  const lip=ring(.42,-.35),base=ring(.65,-4.25);
  join(mouth,lip);join(lip,base);cap(base);
  function geometry(){
    const part=new THREE.BufferGeometry();
    part.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    part.setAttribute("uv",new THREE.Float32BufferAttribute(tex,2));
    part.setIndex(indices);part.computeVertexNormals();
    return part;
  }
  const recess=geometry(),normal=recess.attributes.normal,old=g.attributes.normal;
  for(let i=0;i<p.count;i++)normal.setXYZ(i,old.getX(i),old.getY(i),old.getZ(i));
  if(g.groups.length)recess.addGroup(0,indices.length,g.groups[0].materialIndex);
  right.geometry=recess;
  pos.length=tex.length=0;indices=[];
  const underside=ring(1.3,-3.99),wall=ring(1.14,-1.32),rim=ring(1.49,-.93);
  cap(underside,true);join(underside,wall);join(wall,rim);
  // Raised ribs are part of the top skin, without a stack of intersecting extrusions.
  const top=ends.map((_,i)=>section(i,1.49));
  const rows=top.slice(1,-1).map(({z})=>({z,h:0}));
  for(let n=0;n<26;n++){
    for(const [dz,h] of [[-1.35,0],[-.75,.5],[.75,.5],[1.35,0]])rows.push({z:54+14*n+dz,h});
  }
  let previous:number[]=[],side=0;
  for(const {z,h} of rows.sort((a,b)=>a.z-b.z)){
    const next=side+1;
    const width=top[next].width;
    const line=[-.86,-.71,.71,.86].map(u=>point(z,.5+u*width,-.93+(Math.abs(u)<.8?h:0)));
    if(previous.length){
      for(let i=0;i<3;i++)face(previous[i],line[i],previous[i+1],line[i+1]);
      indices.push(rim[side],line[0],previous[0],rim.at(-1-side)!,previous[3],line[3]);
    }else{
      indices.push(rim[0],line[3],rim.at(-1)!);
      for(let i=0;i<3;i++)indices.push(rim[0],line[i],line[i+1]);
    }
    if(z===top[next].z){
      indices.push(rim[side],rim[next],line[0],rim.at(-1-side)!,line[3],rim.at(-1-next)!);
      side=next;
    }
    previous=line;
  }
  const last=rim[side+1],end=rim[side+2];
  for(let i=0;i<3;i++)indices.push(previous[i],last,previous[i+1]);
  indices.push(previous[3],last,end,rim[side],last,previous[0],rim.at(-1-side)!,previous[3],end);
  const insert=new THREE.Mesh(geometry(),right.material);
  insert.name=insert.userData.garagePartName=sillInsert;
  right.add(insert);
}

const sillLeatherCodes:Record<string,string>={
  DK4:"A11",A11:"A11",DJ6:"9B0","9B0":"9B0",DM5:"7J0","7J0":"7J0",DTO:"7J0",
  OV5:"6A0","6A0":"6A0",OA1:"0A1",GMJ:"0A1",GNJ:"0A1",GPJ:"0A1",GMG:"0D4",GNG:"0B2",
  GPG:"0C3","6J0":"6J0",N12:"N12",
};
function sillLeather(fit:FrontFit){
  const code=fit.cabin.code;
  if(fit.version==="spyder")return code==="DSN"?"DSK":code==="DJS"?"DSL":code==="A11"||code==="DSP"?"A11":"";
  return sillLeatherCodes[code]??"";
}

const trimGrain=new WeakMap<THREE.MeshStandardMaterial,{map:THREE.Texture|null;scale:THREE.Vector2}>();
export function trimFinish(ref:string,mat:THREE.MeshStandardMaterial,fit:FrontFit,owner:object){
  if(ref.startsWith(guardPrefix))return guardFinish(mat,fit,owner);
  if(ref===sillInsert){mat.roughness=.86;return;}
  const visor=visorPanel(ref);
  if(!visor && ref!==driverSill && ref!==sillMiddle)return;
  if(!trimGrain.has(mat))trimGrain.set(mat,{map:mat.normalMap,scale:mat.normalScale.clone()});
  const stock=trimGrain.get(mat)!;
  const leather=visor?fit.visor==="XMP":fit.sillLeather;
  const suede=visor && fit.version==="spyder" && fit.visor==="XLU";
  const normal=suede?surfaceMaps(owner).alcantara:leather?surfaceMaps(owner).leather:stock.map;
  if(mat.normalMap!==normal){
    if(mat.normalMap?.channel!==normal?.channel)mat.needsUpdate=true;
    mat.normalMap=normal;
  }
  if(suede || leather)mat.normalScale.setScalar(suede ? .32 : .16);else mat.normalScale.copy(stock.scale);
  mat.roughness=suede ? .95 : leather ? .54 : .58;
  if(mat instanceof THREE.MeshPhysicalMaterial)mat.sheen=suede ? .45 : leather ? .08 : 0;
  if(mat.userData.garageInteriorSurface)mat.userData.garageInteriorSurface.finish=suede?"alcantara":leather?"leather":"polymer";
}

export const floorOwner = (ref: string) => ref===sillMiddle ? driverSill : switchPieces.includes(ref) ? lidSwitch : isFloorMat(ref) ? edging : ref === elastic || ref === frame ? net : ref === tread ? footrest : undefined;
export const stockFloor = (ref: string, skus: readonly string[]) => skus.length === 1 &&
  ((ref === frame && skus[0] === "981-98155154700") || (ref === tread && skus[0] === "981-9P1864714"));

const floorCodes: Record<string, [string, string]> = {
  DK4: ["GDE","1E0"], A11: ["GDE","1E0"], DTO: ["GBE","4H0"],
  DJ6: ["GEE","6L0"], "9B0": ["GEE","6L0"], DM5: ["GFE","4H0"], "7J0": ["GFE","4H0"],
  OV5: ["GGE","2F0"], "6A0": ["GGE","2F0"], "6J0": ["GKE","7N0"], N12: ["GLE","OW5"],
  OA1: ["GHE","OP1"], GMJ: ["GHE","OP1"], GNJ: ["GHE","OP1"], GPJ: ["GHE","OP1"],
  GMG: ["GME","OV4"], GNG: ["GNE",""], GPG: ["GPE",""],
  DJS: ["","1E0"], DSN: ["","1E0"], DSP: ["","1E0"],
};

const guardPrefix = "Cabin__liner__981__doorSill__";
const guardSeries = {
  "008": { label:"Boxster", standard:"05", X70:"00", XXB:"17", X69:"02", XXD:"03" },
  "009": { label:"Boxster S", standard:"06", X70:"20", XXB:"05", X69:"06", XXD:"07" },
  "011": { label:"Boxster GTS", standard:"13", X70:"32", XXB:"44", X69:"34", XXD:"45" },
  "981SP": { label:"Spyder", standard:"15", X70:"", XXB:"54", X69:"", XXD:"55" },
};

function guardSpec(fit:FrontFit) {
  const model = fit.version==="spyder" ? "981SP" :
    fit.version==="boxster-sport" && fit.inlet==="011" ? "011" : fit.blade;
  const code = model==="981SP" && (fit.entryGuard==="X69" || fit.entryGuard==="X70") ? null : fit.entryGuard;
  const series = model ? guardSeries[model] : null;
  const carbon = code==="X69" || code==="XXD", lit = code==="XXB" || code==="XXD";
  return { model, code, series, carbon, lit };
}

function guardPart(ref:string, fit:FrontFit):CabinTrim {
  const { model, code, series, carbon, lit } = guardSpec(fit);
  const left=ref.endsWith("__L"), option=left?"981":"982";
  const group=code ? option : left?"467":"468";
  const pos=!code ? 22 : model==="008" || (model==="981SP" && code==="XXB") ? 24 : 25;
  const missingRight=model==="011" && code==="X70" && !left;
  const suffix=missingRight ? "" : series?.[code || "standard"];
  const finish=code ? (lit?"发光":"")+(carbon?"碳纤维":"不锈钢") : "标准";
  return { tab:"liner", name:(left?"左":"右")+"侧门槛饰条 · "+finish+(series?" · "+series.label:""),
    pos:["801-090",model ? pos : "",model,code].filter(Boolean).join(" · "),
    oldSeed:"981-981504"+option+"00", oem:suffix?"981.504."+group+"."+suffix+"1E0":"",
    alternate:missingRight?"GTS X70 右侧订购号待核对":!model?"需确认基础车型":"" };
}

function guardFinish(mat:THREE.MeshStandardMaterial, fit:FrontFit, owner:object) {
  const { code, series, carbon, lit } = guardSpec(fit);
  const steel = !!code && !carbon;
  const maps=surfaceMaps(owner), label=series?.label ?? "";
  const key="guard:"+(code||"standard")+":"+label;
  let map=maps.entryGuard as THREE.CanvasTexture | undefined;
  if (!map) {
    const canvas=document.createElement("canvas");
    canvas.width=1536; canvas.height=192;
    map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=8;
    maps.entryGuard=map;
  }
  if(map.name!==key){
    const c=map.image.getContext("2d")!;
    c.fillStyle="#19191b"; c.fillRect(0,0,1536,192);
    c.save();
    c.beginPath(); c.roundRect(83,51,1370,74,20); c.clip();
    if(carbon){
      c.fillStyle="#18191c"; c.fillRect(80,50,1380,76);
      c.fillStyle="#38393b";
      for(let j=0;j<20;j++)for(let i=0;i<173;i++)
        c.fillRect(76+i*8+(j%2)*4,50+j*4,7,3);
    } else {
      const g=c.createLinearGradient(0,51,0,125);
      g.addColorStop(0,steel?"#67696c":"#202123");
      g.addColorStop(.48,steel?"#c3c4c7":"#333437");
      g.addColorStop(1,steel?"#888a8d":"#242527");
      c.fillStyle=g; c.fillRect(80,50,1380,76);
      if(steel)for(let y=52;y<125;y+=3){
        c.fillStyle="rgba(255,255,255,.13)"; c.fillRect(80,y,1380,1);
      }
    }
    c.font="italic bold 43px Arial, sans-serif";
    c.textAlign="center"; c.textBaseline="middle";
    c.fillStyle=lit?"#ffffff":steel?"#25262a":"#abaeb3";
    if(lit){
      if(steel){
        c.lineWidth=5;
        c.strokeStyle="#474b51";
        c.strokeText(label,768,88);
      }
      c.shadowColor="#ffffff"; c.shadowBlur=steel ? 3 : 8;
    }
    c.fillText(label,768,88);
    c.restore();
    map.name=key; map.needsUpdate=true;
  }
  if(mat.map!==map){
    mat.map=map; mat.normalMap=null; mat.needsUpdate=true;
  }
  mat.metalness=steel ? .68 : 0;
  mat.roughness=carbon ? .3 : steel ? .38 : .61;
  if(mat instanceof THREE.MeshPhysicalMaterial){
    mat.anisotropy=steel ? .45 : 0;
    mat.clearcoat=carbon ? .8 : 0;
  }
  if(mat.userData.garageInteriorSurface)mat.userData.garageInteriorSurface.finish=carbon?"carbon":steel?"brushed-silver":"polymer";
}

export function cabinTrimPart(ref: string, fit: FrontFit, body:readonly string[]=[]): CabinTrim | undefined {
  const shoulder=seatPart(ref,fit,body) ?? releasePart(ref,fit,body);
  if (shoulder) return shoulder;
  const lock=seatLocks.find(p=>p.body===ref);
  if(lock) return {tab:"seats", name:(lock===seatLocks[0]?"左侧安全带锁 · 驾驶员":"右侧安全带锁 · 副驾驶员")+" · PR 098 左舵",
    pos:"812-000 · 12",oem:lock.oem};
  if(ref===beltLeft || ref===beltRight) return {
    tab:"seats",name:(ref===beltLeft?"左":"右")+"侧三点式安全带 · 黑色",pos:"812-000 · 1",
    oem:fit.version==="spyder"?"981.803.033.05A23":"981.803.033.00A23",oldSeed:beltSeed
  };
  if(ref.startsWith(guardPrefix))return guardPart(ref,fit);
  if(ref===driverSill && fit.sillLeather){
    const suffix=sillLeather(fit);
    return {tab:"liner",name:"左侧内门槛饰板 · 真皮",pos:"807-015 · 7 · 098 / XTG",
      oem:"991.555.985."+(fit.version==="spyder"?"01":"00")+suffix,
      alternate:suffix?"":"真皮颜色后缀需按车辆数据核对"};
  }
  if(ref===driverSill || ref===passengerSill){
    const left=ref===driverSill,early=fit.year<2014 && fit.version!=="spyder";
    return {tab:"liner",name:(left?"左":"右")+"侧内门槛饰板",pos:"807-015 · "+(left?"7":"8")+" · 098",
      oem:(early?"981":"991")+".555."+(left?"019":"122")+(early?".00":".04")+"1E0"};
  }
  if(ref===sillInsert)return {tab:"liner",name:"右侧门槛防滑插入件",pos:"807-015 · 9",oem:"991.555.613.00"};
  if(ref===lidSwitch){
    const early=fit.year<=2013 && fit.version!=="spyder";
    return {tab:"liner",name:"前后行李厢盖开启开关",pos:"807-015 · 10 / 903-005 · 16",
      oem:early?"":"991.613.105.01A05",alternate:early?"按车架号区分 991.613.105.00A05 和 991.613.105.01A05":""};
  }
  const base = cabinTrim.get(ref);
  if (!base) return;
  const spy = fit.version === "spyder";
  if (ref === edging) {
    if (fit.floorMats === "XX1") return { ...base, name: "前排脚垫套装 · 真皮镶边及标志", pos: "PR XX1 · 左右一套",
      alternate: "真皮镶边版本的订购号按车辆数据核对" };
    const suffix = matColours[spy ? "A11" : fit.cabin.code];
    return { ...base, pos: "Tequipment 807-05 · 1 · 098 / 810 · 左右一套",
      oem: suffix ? "981.551.613.00" + suffix : "", alternate: suffix ? "" : "脚垫配色及订购号待核对" };
  }
  if (ref === footrest) return { ...base, pos: base.pos + (spy ? " · 098 / −XXZ" : " · 098"),
    oldSeed: "981-99155161101", oem: "991.551.611.011E0" };
  if (ref !== carpet && ref !== net) return base;
  const [rug, mesh] = floorCodes[spy ? "A11" : fit.cabin.code] ?? ["",""];
  const pos = base.pos + " · 098";
  if (ref === net) return { ...base, pos: pos + (spy ? " / 581" : ""), name: "通道行李网",
    oldSeed: "981-98155154700", oem: "981.551.547.00" + mesh, alternate: mesh ? "" : "该内饰的行李网颜色后缀待核对" };
  const oldSeed = "981-98155101104";
  if (spy) return { ...base, oldSeed, pos: pos + (fit.frontConsole ? " / 581" : " / −581"), oem: "",
    alternate: fit.frontConsole
      ? "座椅配置待核对：388 / 389 用 981.551.011.10GDE，其余用 981.551.011.06GDE"
      : "座椅配置待核对：373 / 374 / 388 / 389 用 981.551.011.14GDE，其余用 981.551.011.12GDE" };
  const early = fit.year <= 2014, suffix = !early && rug === "GEE" ? "" : rug;
  return { ...base, oldSeed, pos: pos + (early ? " · 至 MY2014" : " · MY2015 起"),
    oem: "981.551.011." + (early ? "04" : "06") + suffix,
    alternate: (suffix ? "" : "该车型年与内饰的颜色后缀待核对。") + "运动型桶椅 388 / 389 另用 981.551.011.10，颜色按车辆数据核对" };
}

export function floorColour(ref: string, fit: FrontFit) {
  if(ref.startsWith(guardPrefix))return "#ffffff";
  if(visorOwner(ref))return visorColour(ref,fit);
  if(ref===driverSill || ref===sillMiddle){
    if(!fit.sillLeather || fit.version==="spyder")return "#1A1A1C";
    const code=sillLeather(fit);
    if(code==="0A1")return "#5A5E64";
    return ["7J0","0D4","0B2","0C3"].includes(code)?fit.cabin.secondaryHex:fit.cabin.primaryHex;
  }
  if(ref===passengerSill)return "#1A1A1C";
  if(ref===sillInsert)return "#141517";
  if(ref===lidSwitch)return "#17181b";
  if(ref===switchPieces[0])return "#34363a";
  if(ref===switchPieces[3] || ref===switchPieces[4])return "#898b8e";
  if (ref !== carpet && ref !== matFace && ref !== edging && !isFloorNet(ref)) return;
  if (fit.version === "spyder") return "#1A1A1C";
  if (isFloorNet(ref) && fit.cabin.code === "GMG") return fit.cabin.secondaryHex;
  return fit.cabin.carpetHex;
}

export function prepareFloorNet(root: THREE.Group) {
  const cloth = root.getObjectByName(net) as THREE.Mesh, cord = root.getObjectByName(elastic) as THREE.Mesh;
  if (cloth?.geometry?.attributes.position.count !== 64 || cord?.geometry?.attributes.position.count !== 40) return;
  root.updateWorldMatrix(true,true);
  const matrix = cloth.matrixWorld.clone().invert();
  const points = Array.from({length:40}, (_,i) =>
    new THREE.Vector3().fromBufferAttribute(cord.geometry.attributes.position,i).applyMatrix4(cord.matrixWorld)
  ).sort((a,b) => a.z - b.z);
  // The V19 elastic has ten four-vertex sections. Terminate the net at its centreline.
  const line = Array.from({length:10}, (_,i) =>
    points.slice(i*4,i*4+4).reduce((v,p) => v.add(p),new THREE.Vector3()).multiplyScalar(.25));
  const g = cloth.geometry.clone(), p = g.attributes.position, v = new THREE.Vector3();
  for (let i=0; i<p.count; i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(cloth.matrixWorld);
    const j = Math.max(1,line.findIndex(q => q.z >= Math.min(v.z,line[line.length-1].z)));
    const a = line[j-1], b = line[j];
    const target = a.clone().lerp(b,THREE.MathUtils.clamp((v.z-a.z)/(b.z-a.z),0,1));
    if (target.distanceTo(v) > .011) continue;
    target.applyMatrix4(matrix);
    p.setXYZ(i,target.x,target.y,target.z);
  }
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  cloth.geometry = g;
}

function windGrid() {
  const size=128, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const a=Math.abs(x/size-.5), b=Math.abs(y/size-.5);
    const d=Math.min(Math.hypot(a,Math.sqrt(3)*b),Math.hypot(.5-a,Math.sqrt(3)*(.5-b)));
    const i=4*(y*size+x);
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,175+Math.round(650*(d-.38)));
    pixels[i+3]=Math.round(255*THREE.MathUtils.smoothstep(d,.397,.42));
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipMapLinearFilter;
  map.generateMipmaps=true; map.anisotropy=8; map.needsUpdate=true;
  return map;
}

function netWeave() {
  const size = 128, pixels = new Uint8Array(size*size*4);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const d = Math.min(Math.abs((x+y+32)%64-32),Math.abs((x-y+160)%64-32));
    const value = Math.round(248 - 12*Math.min(d,5) - 16*Math.sin((x+y*2)*.56));
    const i = (y*size+x)*4;
    pixels[i] = pixels[i+1] = pixels[i+2] = Math.min(value,255);
    pixels[i+3] = d < 4 ? 255 : d === 4 ? 128 : 0;
  }
  const map = new THREE.DataTexture(pixels,size,size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.8,3.25);
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  return map;
}

const cabinTrim = new Map<string, CabinTrim>([
  [anchorL,{tab:"seats",name:"左侧安全带下固定点盖罩",pos:"812-000 · 2",oem:"991.803.295.00"}],
  [anchorR,{tab:"seats",name:"右侧安全带下固定点盖罩",pos:"812-000 · 2",oem:"991.803.295.00"}],
  [carpet, { tab: "liner", name: "固定地板地毯", pos: "807-010 · 1", oem: "" }],
  [wearPad, { tab: "liner", name: "油门踏板旁防磨垫", pos: "驾驶侧固定地毯 · 中央通道侧", oem: "",
    alternate: "807-010 未单列防磨垫，独立订购号待核对。" }],
  [edging, { tab: "liner", name: "前排脚垫套装", pos: "地板垫", oem: "" }],
  [badge, { tab: "liner", name: "地板垫饰条", pos: "地板垫", oem: "" }],
  [net, { tab: "liner", name: "行李网 · 网面", pos: "807-010 · 10", oem: "981.551.547.00" }],
  [elastic, { tab: "liner", name: "行李网 · 上沿", pos: "807-010 · 10", oem: "981.551.547.00" }],
  [frame, { tab: "liner", name: "行李网 · 边框", pos: "807-010 · 10", oem: "981.551.547.00" }],
  [footrest,
    { tab: "liner", name: "踏脚板盖板", pos: "807-010 · 2", oem: "991.551.611.01" }],
  [tread, { tab: "liner", name: "踏脚板盖板 · 踏面", pos: "807-010 · 2", oem: "991.551.611.01", oldSeed: "981-9P1864714" }],
  [matSocket, { tab: "liner", name: "脚垫内侧固定座 · 左右", pos: "脚垫", oem: "" }],
  [source + "048", { tab: "seats", name: "左座椅 · 座垫前缘饰条", pos: "左座椅", oem: "" }],
  [source + "049", { tab: "seats", name: "右座椅 · 座垫前缘饰条", pos: "右座椅", oem: "" }],
  ["Cabin__dashboard__seatBelts__interior_115__01", { tab: "seats", name: "左侧安全带插片", pos: "左座椅", oem: "" }],
  ["Cabin__dashboard__seatBelts__interior_118__01", { tab: "seats", name: "右侧安全带插片", pos: "右座椅", oem: "" }],
]);
for (const [side, disc, centre] of [
  ["左外", "067", "120"], ["左内", "070", "118"],
  ["右外", "066", "119"], ["右内", "068", "117"],
] as const) {
  matComponents.add(source + disc); matComponents.add(source + centre);
  cabinTrim.set(source + disc, { tab: "liner", name: "脚垫固定盘 · " + side, pos: "脚垫", oem: "" });
  cabinTrim.set(source + centre, { tab: "liner", name: "脚垫固定盘中心 · " + side, pos: "脚垫", oem: "" });
}
export function interiorMeshTab(ref: string, links: readonly ModelOemLink[]) {
  if (seatZones.some(s=>s.names.includes(ref) || s.hardware.includes(ref)) || seatBeltOwner(ref) || shoulders.some(s=>s.positions.some(p=>p.key===ref || p.housing===ref))) return "seats";
  if (ref === matFace || visorOwner(ref)) return "liner";
  if (isUpperPillar(ref) || ref===driverSill || ref===passengerSill || ref===sillInsert ||
      ref===sillMiddle || ref===lidSwitch || switchPieces.includes(ref)) return "liner";
  if(hingeRef(ref))return "door-trim";
  const trim = cabinTrim.get(ref);
  if (trim) return trim.tab;
  if (ref === roofIndicator || dashFragment(ref)) return "console";
  if (dashboardDoorFragment(ref) || doorLensOwner(ref)) return "door-trim";
  return interiorTab(reviewedInteriorZone(ref, links));
}

/** Connectivity follows original geometry; vertex welding only discovers UV/normal seams. */
function connectedPieces(geometry: THREE.BufferGeometry): Piece[] {
  const pos = geometry.getAttribute("position"), index = geometry.index;
  const count = index?.count ?? pos.count;
  const ids = index?.array ?? Uint32Array.from({ length: count }, (_, i) => i);
  const parent = Uint32Array.from({ length: pos.count }, (_, i) => i);
  function find(i: number): number {
    while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; }
    return i;
  }
  const join = (a: number, b: number) => { parent[find(a)] = find(b); };
  const shared = new Map<string, number>();
  const used = new Set(ids);
  for (const i of used) {
    const key = `${Math.round(pos.getX(i)*1e6)},${Math.round(pos.getY(i)*1e6)},${Math.round(pos.getZ(i)*1e6)}`;
    const other = shared.get(key);
    if (other != null) join(i, other); else shared.set(key, i);
  }
  for (let i = 0; i < ids.length; i += 3) { join(ids[i]!, ids[i + 1]!); join(ids[i]!, ids[i + 2]!); }
  const pieces = new Map<number, Piece>();
  for (let i = 0; i < ids.length; i += 3) {
    const root = find(ids[i]!);
    if (!pieces.has(root)) pieces.set(root, { triangles: [], box: new THREE.Box3() });
    pieces.get(root)!.triangles.push(i);
  }
  const point = new THREE.Vector3();
  for (const i of used) pieces.get(find(i))!.box.expandByPoint(point.fromBufferAttribute(pos, i));
  return [...pieces.values()];
}

function surfaceMaps(owner: object): Record<string, THREE.Texture> {
  const found = mapsByOwner.get(owner);
  if (found) return found;
  const size = 64, heights: Record<string, Float32Array> = {};
  const noise = (x: number, y: number) => {
    const n = Math.imul(x + 41, 374761393) ^ Math.imul(y + 97, 668265263);
    return (Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) / 4294967295;
  };
  for (const finish of ["leather", "leatherette", "alcantara", "carpet", "carbon", "brushed-silver", "webbing"]) {
    heights[finish] = Float32Array.from({ length: size * size }, (_, i) => {
      const x = i % size, y = Math.floor(i / size);
      if (finish === "carbon") return ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? Math.sin(x * Math.PI / 4) : Math.sin(y * Math.PI / 4)) * 0.35 + 0.5;
      if (finish === "brushed-silver") return noise(0, y) * 0.25;
      if (finish === "webbing") return (Math.sin(x * Math.PI / 2) + Math.sin(y * Math.PI / 2)) * 0.2 + 0.5;
      return noise(x, y) * (finish === "leatherette" ? 0.45 : 1);
    });
  }
  const maps: Record<string, THREE.DataTexture> = {};
  for (const [finish, h] of Object.entries(heights)) {
    const data = new Uint8Array(size * size * 4);
    const at = (x: number, y: number) => h[((y + size) % size) * size + (x + size) % size]!;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const n = new THREE.Vector3(at(x - 1, y) - at(x + 1, y), at(x, y - 1) - at(x, y + 1), 2).normalize();
      data.set([Math.round((n.x * 0.5 + 0.5) * 255), Math.round((n.y * 0.5 + 0.5) * 255), Math.round((n.z * 0.5 + 0.5) * 255), 255], (y * size + x) * 4);
    }
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    map.name = `garage-interior-${finish}-grain`;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.setScalar(finish === "carbon" ? 8 : finish === "carpet" ? 24 : 16);
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
    maps[finish] = map;
  }
  const carbonColour = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const horizontal = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0;
    const strand = horizontal ? y % 4 : x % 4;
    const value = Math.round((0.55 + strand * 0.08 + noise(x, y) * 0.04) * 255);
    carbonColour.set([value, value, value, 255], (y * size + x) * 4);
  }
  const carbonMap = new THREE.DataTexture(carbonColour, size, size, THREE.RGBAFormat);
  carbonMap.name = "garage-interior-carbon-weave";
  carbonMap.colorSpace = THREE.SRGBColorSpace;
  carbonMap.wrapS = carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.setScalar(8); carbonMap.generateMipmaps = true;
  carbonMap.magFilter = THREE.LinearFilter; carbonMap.minFilter = THREE.LinearMipmapLinearFilter;
  carbonMap.anisotropy = 8; carbonMap.needsUpdate = true;
  maps.carbonColour = carbonMap;
  mapsByOwner.set(owner, maps);
  return maps;
}

function upholstery(style: InteriorAppearance, region: string): Surface {
  const accent = ["seat-centre", "grip", "door-pull", "lid", "cowl"].includes(region);
  const lower = ["lower", "seat-outer", "door-insert", "door-pull"].includes(region);
  const contrast = style.layout === "package" ? accent : style.layout === "two-tone" && lower;
  const hex = contrast ? style.secondaryHex : style.primaryHex;
  let finish: Finish = style.upholstery;
  if (style.layout === "gts") finish = ["seat-centre", "door-insert", "door-pull", "grip", "lid", "lower", "steering-rim"].includes(region) ? "alcantara" : "leather";
  if (style.upholstery === "leatherette") {
    if (style.layout === "package" && accent) finish = "leather";
    if (style.layout === "solid" && region === "seat-centre") finish = "alcantara";
    if (region === "steering-rim" || region === "grip") finish = "leather";
  }
  // Full two-tone seats are in the lower colour, including their centres.
  return { finish, hex: style.layout === "two-tone" && region === "seat-centre" ? style.secondaryHex : hex, region };
}

function surfaceFor(rule: Rule, style: InteriorAppearance, source: string, piece: Piece, index: number, paint?: ReviewedPaint): Surface {
  if (rule.kind === "body-paint") return { finish: "body-paint", hex: paint!.hex, region: "painted-trim" };
  if (rule.kind === "wheel-black") return index === 0
    ? { finish: "wheel-black", hex: "#121315", region: "wheel" }
    : { finish: "metal", hex: "#9B9FA3", region: "wheel-fastener" };
  const lowerHex = style.layout === "two-tone" ? style.secondaryHex : style.primaryHex;
  if (rule.kind === "silver") return { finish: "silver", hex: "#AEB3B8", region: "galvano-silver" };
  if (rule.kind === "brushed-silver") return { finish: "brushed-silver", hex: "#B8BDC2", region: "brushed-silver" };
  if (rule.kind === "metal") return { finish: "metal", hex: "#9B9FA3", region: "hardware" };
  if (rule.kind === "mirror") return { finish: "mirror", hex: "#E5E7E9", region: "mirror" };
  if (rule.kind === "interior-mirror") return /Source__hq_body_284$/.test(source)
    ? { finish: "mirror", hex: "#E5E7E9", region: "mirror" }
    : { finish: "polymer", hex: "#1A1A1C", region: "mirror-housing" };
  if (rule.kind === "seat-belt") {
    if (/SUB2/.test(source)) return { finish: "metal", hex: "#B8BDC2", region: "belt-tongue" };
    if (/SUB1/.test(source)) return { finish: "polymer", hex: "#1A1A1C", region: "belt-hardware" };
    return { finish: "webbing", hex: "#19191A", region: "belt-webbing" };
  }
  if (rule.kind === "belt-latch") return /interior_082/.test(source)
    ? { finish: "polymer", hex: "#CE2127", region: "belt-release" }
    : { finish: "polymer", hex: "#1A1A1C", region: "belt-latch" };
  if (rule.kind === "mesh" || rule.kind === "windbreak" && /GRID/.test(source)) return { finish: "mesh", hex: "#19191A", region: "net" };
  if (rule.kind === "windbreak") return { finish: "polymer", hex: "#19191A", region: "windbreak-frame" };
  if (rule.kind === "shifter") {
    if (/interior_067/.test(source)) return { finish: "silver", hex: "#AEB3B8", region: "shifter-insert" };
    return upholstery(style, "grip");
  }
  if (rule.kind === "carpet") return { finish: "carpet", hex: rule.fixedBlack ? "#19191A" : style.carpetHex, region: "carpet" };
  if (rule.kind === "foam") return { finish: "foam", hex: "#171719", region: "foam" };
  if (rule.kind === "polymer" || rule.kind === "vent") return { finish: "polymer", hex: rule.fixedBlack || rule.kind === "vent" ? "#1A1A1C" : rule.region === "lower" ? lowerHex : style.primaryHex, region: "polymer" };
  if (rule.kind === "control") return { finish: "control", hex: "#1A1A1C", region: "control" };
  if (rule.kind === "visor") {
    if (/PLASTIC/.test(source)) return { finish: "polymer", hex: "#171719", region: "visor-hardware" };
    return { finish: style.upholstery, hex: ["7J0", "DM5"].includes(style.code) ? style.primaryHex : "#1A1A1C", region: "visor" };
  }
  if (rule.kind === "seat-centre") return upholstery(style, "seat-centre");
  if (rule.kind === "seat") {
    // The joined source has a separate central backrest surface, bolsters and headrest.
    const width = piece.box.max.x - piece.box.min.x;
    const centralBackrest = index === 0 && width < 0.42;
    return upholstery(style, centralBackrest ? "seat-centre" : "seat-outer");
  }
  // Disconnected passenger airbag-cover layers belong to the upper dashboard too.
  // The contrasting instrument cowl has its own explicit OEM/region rule.
  if (rule.kind === "dashboard") return upholstery(style, "upper");
  if (rule.kind === "door-panel") {
    // Original disconnected upper rail and middle panels retain their boundaries.
    if (/interior_065/.test(source)) return upholstery(style, index === 0 ? "upper" : "door-insert");
    if (/interior_054/.test(source)) return upholstery(style, index === 0 ? "upper" : index === 1 ? "door-pull" : "door-insert");
    if (/interior_064/.test(source)) return upholstery(style, "lower");
    return { finish: "polymer", hex: lowerHex, region: "door-hardware" };
  }
  if (rule.kind === "steering-wheel") {
    if (/interior_071/.test(source)) return upholstery(style, "upper"); // Airbag cover stays leather.
    // Original half-rim pieces are leather; the top arc is the carbon insert.
    const topArc = piece.box.min.y > 0.14;
    const rim = piece.box.max.y > 0.15 && piece.box.min.y < 0.05;
    if (topArc) return { finish: "carbon", hex: "#25272A", region: "carbon-rim" };
    if (rim) return upholstery(style, "steering-rim");
    return { finish: "polymer", hex: "#202124", region: "wheel-hardware" };
  }
  return upholstery(style, rule.region ?? "upper");
}

function matchingRule(mesh: THREE.Mesh, links: readonly ModelOemLink[]): Rule | null {
  if (mesh.userData.seatLayer) return {kind:"seat-part",region:mesh.userData.seatLayer};
  if (mesh.name.startsWith("Cabin__seats__")) {
    for (const seat of shoulders) for (const part of seat.positions) {
      if (mesh.name===part.key) return {kind:"silver"};
      if (mesh.name===part.housing) return {kind:"metal"};
      if (mesh.name===part.housing+"__floor") return {kind:"polymer",fixedBlack:true};
    }
  }
  if (flapOwner(mesh.name) || barShell(mesh.name)) return {kind:"polymer",fixedBlack:true};
  if (seatLocks.some(p=>mesh.name===p.trim+"__inset")) return {kind:"polymer",fixedBlack:true};
  if (seatLocks.some(p=>mesh.name===p.body || mesh.name===p.release || mesh.name===p.cover+"__slot")) return {kind:"belt-latch"};
  if (seatBeltOwner(mesh.name)) return {kind:"seat-belt"};
  if (windOwner(mesh.name)) return {kind:"windbreak"};
  if (mesh.name === matFace) return {kind:"carpet"};
  if (mesh.name === badge) return {kind:"control"};
  const refs = new Set<string>();
  for (let n: THREE.Object3D | null = mesh; n; n = n.parent) {
    if (n.userData.garagePartName) refs.add(n.userData.garagePartName);
    refs.add(n.name);
    if (n.userData.garageCategory === "cabin" && n.userData.sourceObject)
      refs.add(`Cabin__${n.userData.garageZone}__${n.userData.sourceObject}`);
  }
  return ruleForRefs(refs, links) ?? (dashLip(mesh.name) ? {kind:"dashboard"} : null);
}

function materialFor(raw: THREE.Material, surface: Surface, geometry: THREE.BufferGeometry, owner: object, paint?: ReviewedPaint): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(mat, raw);
  mat.defines = { STANDARD: "", PHYSICAL: "" };
  const { finish, hex, region } = surface;
  mat.name = `reviewed-interior:${finish}:${region}`;
  mat.userData.garageInteriorSurface = { ...surface };
  if (finish === "body-paint") {
    const holder = new THREE.Mesh(geometry, mat);
    applyVehicleSurfaceMaterial(holder, "paint", owner, paint!.pbr);
    const painted = holder.material as THREE.MeshPhysicalMaterial;
    painted.color.set(hex);
    return painted;
  }
  mat.metalness = finish === "mirror" ? 1 : ["silver", "brushed-silver", "metal"].includes(finish) ? 0.75 : 0;
  mat.anisotropy = finish === "brushed-silver" && geometry.getAttribute("uv") ? 0.45 : 0;
  mat.clearcoat = ["carbon", "wheel-black"].includes(finish) ? 1 : 0;
  mat.clearcoatRoughness = finish === "wheel-black" ? 0.09 : 0.25;
  mat.roughness = { leather: 0.54, leatherette: 0.62, alcantara: 0.95, polymer: 0.58, carpet: 0.98, foam: 1, carbon: 0.32, control: 0.42, silver: 0.34, "brushed-silver": 0.38, metal: 0.3, mirror: 0.025, webbing: 0.94, mesh: 0.94, "wheel-black": 0.22 }[finish];
  mat.sheen = finish === "alcantara" ? 0.45 : finish === "carpet" ? 0.2 : finish === "leather" ? 0.08 : 0;
  mat.sheenColor.set(hex); mat.sheenRoughness = 0.95;
  mat.transmission = 0; mat.ior = 1.5;
  // Keep switch labels/graphics and their albedo; other audited surfaces use setting colours.
  if (finish === "mesh") {
    // Retain the source net's holes, UV texture and alpha instead of painting a solid panel.
    if (mat.map || mat.alphaMap) mat.alphaTest = Math.max(mat.alphaTest, 0.5);
  } else if (finish !== "control") {
    mat.color.set(hex); mat.map = null; mat.vertexColors = false;
    mat.metalnessMap = mat.roughnessMap = mat.bumpMap = null;
    mat.clearcoatMap = mat.clearcoatNormalMap = mat.clearcoatRoughnessMap = null;
    const grain = surfaceMaps(owner)[finish];
    mat.normalMap = geometry.getAttribute("uv") && grain ? grain : null;
    if (finish === "carbon" && geometry.getAttribute("uv")) {
      mat.map = surfaceMaps(owner).carbonColour;
      mat.envMapIntensity = 0.55;
    }
    mat.normalScale.setScalar(finish === "carpet" ? 0.32 : finish === "leather" ? 0.16 : 0.1);
  }
  if (region==="belt-release") { mat.roughness=.82;mat.specularIntensity=.18; }
  mat.needsUpdate = true;
  return mat;
}

export function applyReviewedInteriorMaterials(root: THREE.Object3D, interior: string | null | undefined,
  links: readonly ModelOemLink[], owner: object, paint?: ReviewedPaint, fit?:FrontFit): void {
  const style = resolveInteriorAppearance(interior);
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.sourceRole !== "primary" || !["cabin", "exterior"].includes(mesh.userData.garageCategory)) return;
    const rule = matchingRule(mesh, links);
    let state = states.get(mesh);
    if (!rule || rule.kind === "soft-top" || rule.kind === "body-paint" && !paint ||
        mesh.userData.garageCategory === "exterior" && !["body-paint", "wheel-black"].includes(rule.kind)) {
      if (state) restoreReviewedInteriorMesh(mesh);
      return;
    }
    const seatFinish=rule.kind==="seat-part" ? seatSurface(rule.region!,style,fit) : undefined;
    const signature = JSON.stringify({ style, rule, seatFinish, paint: rule.kind === "body-paint" ? paint : undefined });
    if (state?.signature === signature) return;
    if (!state) {
      const originalGeometry = mesh.geometry, geometry = originalGeometry.clone();
      state = { originalGeometry, originalMaterial: mesh.material, geometry, materials: [], signature: "" };
      states.set(mesh, state);
      mesh.geometry = geometry;
      if (!geometry.getAttribute("uv") && rule.kind === "steering-wheel") {
        const pos = geometry.getAttribute("position"), uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) / 0.4 + 0.5; uv[i * 2 + 1] = pos.getY(i) / 0.4 + 0.5; }
        geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      }
    }
    state.materials.forEach(m => m.dispose());
    state.materials = [];
    const raw = Array.isArray(state.originalMaterial) ? state.originalMaterial[0]! : state.originalMaterial;
    const { geometry } = state;
    const count = geometry.index?.count ?? geometry.getAttribute("position").count;
    const source = mesh.userData.sourceObject ?? mesh.name;
    geometry.clearGroups();
    if (!["wheel-black", "seat", "door-panel", "steering-wheel"].includes(rule.kind)) {
      const surface = seatFinish ?? surfaceFor(rule, style, source, whole, 0, paint);
      const material = materialFor(raw, surface, geometry, owner, paint);
      if (rule.kind === "windbreak" && surface.finish === "mesh") {
        material.map = surfaceMaps(owner).wind ??= windGrid();
        material.alphaMap = null; material.alphaTest = .36;
        material.color.set(surface.hex); material.vertexColors = false;
        material.side = THREE.FrontSide;
      }
      if (mesh.userData.seatLayer==="airbagMark" && raw instanceof THREE.MeshStandardMaterial) {
        // Keep the original embossed AIRBAG normal map on the same finish as its surround.
        material.normalMap=raw.normalMap;
        material.normalScale.copy(raw.normalScale);
      }
      if (mesh.name === badge) {
        material.map = surfaceMaps(owner).matMark ??= matMark();
        material.vertexColors = false;
      }
      if (mesh.name === net && surface.finish === "mesh" && geometry.attributes.uv) {
        const maps = surfaceMaps(owner);
        material.map = maps.net ??= netWeave();
        material.alphaMap = null;
        material.alphaTest = .42;
        material.vertexColors = false;
      }
      state.materials.push(material);
      geometry.addGroup(0, count, 0);
    } else {
      const ids = new Map<string, number>();
      const triangles = new Uint32Array(count / 3);
      state.pieces ??= connectedPieces(geometry);
      for (const [i, piece] of state.pieces.entries()) {
        const surface = surfaceFor(rule, style, source, piece, i, paint);
        const key = JSON.stringify(surface);
        if (!ids.has(key)) ids.set(key, state.materials.push(materialFor(raw, surface, geometry, owner, paint)) - 1);
        const id = ids.get(key)!;
        for (const t of piece.triangles) triangles[t / 3] = id;
      }
      for (let start = 0, t = 1; t <= triangles.length; t++) {
        if (triangles[t] === triangles[start]) continue;
        geometry.addGroup(start * 3, (t - start) * 3, triangles[start]);
        start = t;
      }
    }
    mesh.material = state.materials;
    state.signature = signature;
  });
}

export function restoreReviewedInteriorMesh(mesh: THREE.Mesh): void {
  const state = states.get(mesh);
  if (!state) return;
  state.materials.forEach(m => m.dispose()); state.geometry.dispose();
  mesh.geometry = state.originalGeometry; mesh.material = state.originalMaterial;
  states.delete(mesh);
}

export function disposeReviewedInteriorMaps(owner: object): void {
  const maps = mapsByOwner.get(owner);
  if (maps) Object.values(maps).forEach(map => map.dispose());
  mapsByOwner.delete(owner);
}
