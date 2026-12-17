import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const prefix = "Cabin__dashboard__Source__hq_body_116_T__part_";
const panel = prefix + "065", cap = prefix + "128";
export const roofIndicator = "Cabin__liner__981__passengerAirbagIndicator__C";
export const roofOwner = (ref: string) => ref === cap || ref === roofIndicator ? panel : undefined;
const park = (f: FrontFit) => f.park && f.version !== "spyder";

export function roofPart(ref: string, fit: FrontFit) {
  if (ref !== panel) return;
  const variant = park(fit) ? (fit.homeLink ? "35" : "34") : (fit.homeLink ? "24" : "23");
  const options = [fit.homeLink,fit.lightPack && "630",park(fit) && (fit.camera ? "638" : "636")].filter(Boolean);
  return {
    name: "顶篷中控台 · 阅读灯及开关" + (fit.homeLink ? " · HomeLink" : ""),
    pos: "903-006 · 1 · 黑色" + (options.length ? " · PR " + options.join("/") : ""),
    oem: "991.613." + (fit.lightPack ? "2" : "1") + variant + (fit.version === "spyder" ? ".10" : ".05") + "1E0",
  };
}

type Draw = (c: CanvasRenderingContext2D) => void;
type Paint = THREE.MeshStandardMaterial;
function legends() {
  const canvas = document.createElement("canvas");
  canvas.width=576; canvas.height=864;
  const c=canvas.getContext("2d")!;
  const atlas=new THREE.CanvasTexture(canvas);
  atlas.colorSpace=THREE.SRGBColorSpace;
  atlas.anisotropy=4;
  c.scale(12,12);
  c.lineWidth=.53; c.lineCap="round"; c.lineJoin="round";
  c.textAlign="center"; c.textBaseline="middle";
  c.strokeStyle=c.fillStyle="#edece6";
  let slot=0;
  function mark(width:number,height:number,draw:Draw) {
    const x=width>24 ? 24 : 12+24*(slot%2);
    const y=width>24 ? 68 : 8+16*Math.floor(slot++/2);
    c.save(); c.translate(x,y); draw(c); c.restore();
    const g=new THREE.PlaneGeometry(width,height), uv=g.attributes.uv;
    for (let i=0;i<uv.count;i++) {
      uv.setXY(i,(x+(uv.getX(i)-.5)*width)/48,1-(y+(.5-uv.getY(i))*height)/72);
    }
    return g;
  }
  return {atlas,mark};
}
function line(c: CanvasRenderingContext2D, d: string) {
  c.stroke(new Path2D(d));
}
const reading: Draw = c => {
  line(c,"M-4 -2.5H4 M-2 -2.5 A2 2 0 0 0 2 -2.5 M-2 0L-4 2.5 M0 .4L-2 3 M2 0L0 2.5");
};
const cabin: Draw = c => {
  c.font = "bold 2.6px Arial"; c.fillText("OFF",3,2.4);
  line(c,"M.3 2L-1 .8H-4 A1.5 1.5 0 0 1 -4 -2.2H1 A1.5 1.5 0 0 1 2.5 -.7V.1 M-3 -.7L-3.8 -1.5 M-1.6 -.7V-1.6 M-.3 -.7L.5 -1.5");
};
const parkOff: Draw = c => {
  c.font = "bold 2.8px Arial"; c.fillText("OFF",0,-2);
  c.font = "bold 4.6px Arial"; c.fillText("P",-2.8,1.7);
  line(c,"M-1 1.6L.6 .4V2.8Z M1.9 .5Q3 1.6 1.9 2.7 M3 .1Q4.6 1.6 3 3.1");
};
const warning: Draw = c => {
  c.fillStyle = c.strokeStyle = "#c58952";
  c.font = "3.25px Arial"; c.fillText("PASS AIR BAG OFF",-3,.6,38);
  c.beginPath(); c.arc(16,-.4,1.1,0,Math.PI*2); c.fill();
  c.beginPath(); c.arc(20,-1.3,.65,0,Math.PI*2); c.fill();
  line(c,"M20 0L19 1H17L16 2 M21 -.3L20 2H17.5");
};

function outline(x: number, y: number, w: number, h: number, r: number) {
  const s = new THREE.Shape(), l=x-w/2, a=x+w/2, b=y-h/2, t=y+h/2;
  s.moveTo(l+r,b); s.lineTo(a-r,b); s.quadraticCurveTo(a,b,a,b+r);
  s.lineTo(a,t-r); s.quadraticCurveTo(a,t,a-r,t);
  s.lineTo(l+r,t); s.quadraticCurveTo(l,t,l,t-r);
  s.lineTo(l,b+r); s.quadraticCurveTo(l,b,l+r,b);
  return s;
}
function fascia() {
  const s = new THREE.Shape();
  s.moveTo(-27,42); s.lineTo(-27,1); s.quadraticCurveTo(-27,-1,-25,-1);
  s.lineTo(25,-1); s.quadraticCurveTo(27,-1,27,1); s.lineTo(27,42);
  s.bezierCurveTo(68,40,76,36,80,21);
  s.quadraticCurveTo(85,0,86,-36); s.quadraticCurveTo(86,-42,79,-42);
  s.quadraticCurveTo(0,-45,-79,-42); s.quadraticCurveTo(-86,-42,-86,-36);
  s.quadraticCurveTo(-85,0,-80,21); s.bezierCurveTo(-76,36,-68,40,-27,42);
  for (const x of [-63,63]) s.holes.push(outline(x,-22,19,32,2));
  s.holes.push(outline(0,-22,104,32,2.5));
  return s;
}

function skirt(shape: THREE.Shape, shells: THREE.Mesh[], world: THREE.Matrix4, fitted: boolean) {
  const edge = shape.getSpacedPoints(144);
  const positions: number[] = [], faces: number[] = [];
  const ray = new THREE.Raycaster(), up = new THREE.Vector3(0,1,0);
  const inverse = world.clone().invert();
  for (const [i, p] of edge.entries()) {
    const inner = new THREE.Vector3(p.x*.86,p.y*.85,0);
    if(fitted)inner.x*=1-.05*THREE.MathUtils.smoothstep(Math.abs(p.x),70,83)*THREE.MathUtils.smoothstep(-p.y,25,36);
    ray.set(inner.clone().applyMatrix4(world),up);
    let hit = ray.intersectObjects(shells,false)[0];
    if(fitted && !hit){
      inner.y+=1;
      ray.set(inner.clone().applyMatrix4(world),up);
      hit=ray.intersectObjects(shells,false)[0];
    }
    const depth = hit ? hit.point.applyMatrix4(inverse).z : -8;
    positions.push(p.x,p.y,-2.98, inner.x,inner.y,Math.min(-3.35,depth-.06));
    const n = i*2;
    if (i) faces.push(n-2,n-1,n, n,n-1,n+1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function prepareRoof(root: THREE.Group, fitted=false) {
  const extra: THREE.Mesh[] = [];
  const find = (name: string) => root.getObjectByName(name) as THREE.Mesh;
  const indicator = find(roofIndicator);
  if (!indicator?.isMesh || find(panel)?.geometry.attributes.position.count !== 94 ||
      find(cap)?.geometry.attributes.position.count !== 36 || !find("Mirror981__roofRight")) return extra;
  root.updateWorldMatrix(true,true);
  const mount = new THREE.Matrix4().set(-1,0,0,0, 0,.25,-1,1047, 0,-1,0,288, 0,0,0,1);
  const world = new THREE.Matrix4().makeScale(.001,.001,.001).multiply(mount);
  const pose = root.matrixWorld.clone().invert().multiply(world);
  const solid = (s: THREE.Shape, thickness: number, z: number, bevel=.28) =>
    new THREE.ExtrudeGeometry(s,{depth:thickness, bevelThickness:bevel, bevelSize:bevel,
      bevelSegments:3, curveSegments:5}).translate(0,0,z-thickness);
  const add = (id: string, g: THREE.BufferGeometry, color: number, visible = (_: FrontFit) => true, map?: THREE.Texture) => {
    const mat = new THREE.MeshStandardMaterial({color, roughness:.62, metalness:.03, map:map ?? null, alphaTest:map ? .32 : 0});
    const m = new THREE.Mesh(g.applyMatrix4(pose),mat);
    m.name = "Roof981__" + id;
    Object.assign(m.userData,{garagePartName:panel, ghost:true, preserveGarageMaterial:true, roofVisible:visible});
    root.add(m); extra.push(m);
    return m;
  };
  const {atlas,mark} = legends();
  const anchor = [find(panel).material].flat()[0];
  anchor.addEventListener("dispose",()=>atlas.dispose());
  const shape = fascia();
  add("surround",solid(shape,3,0,.43),0x17181b);
  const lip = skirt(shape,[find(panel),find(cap),find("Mirror981__roofRight")],world,fitted);
  add("return",lip,0x18181b).material.side=THREE.DoubleSide;
  add("recess",solid(outline(0,-22,148,34,3),1,-3),0x0c0c0e);
  const key = (id: string,x: number,y: number,w: number,h: number,draw?: Draw,show?: (f:FrontFit)=>boolean) => {
    add(id,solid(outline(x,y,w,h,1.1),2.6,-.3),0x202024);
    if (draw) add(id+"Mark",mark(w,h,draw).translate(x,y,.07),0xffffff,show,atlas);
  };
  for (const sign of [-1,1]) {
    const x = sign*63, id = sign < 0 ? "left" : "right";
    key(id+"Read",x,-14,17,13,c=>{c.scale(-sign,1); reading(c)});
    const fold = new THREE.CubicBezierCurve3(
      new THREE.Vector3(sign*72,-4,.21),new THREE.Vector3(sign*70,27,.21),
      new THREE.Vector3(sign*70,19,.21),new THREE.Vector3(sign*45,29,.21));
    add(id+"Flute",new THREE.TubeGeometry(fold,22,.44,6,false),0x212328);
    const well = outline(x,-29.5,17,15,1.4);
    well.holes.push(outline(x,-29.5,14.7,12.7,1.4));
    add(id+"Rim",solid(well,2.6,-.35),0x151516);
    const reflector = new THREE.CylinderGeometry(5.9,3.5,2.25,24,1,true).rotateX(Math.PI/2).translate(x,-29.5,-1.76);
    const bowl = add(id+"Optic",reflector,0x64686c);
    bowl.material.side=THREE.DoubleSide;
    bowl.material.metalness=.64; bowl.material.roughness=.28;
    const diode = new THREE.SphereGeometry(1.6,16,8).scale(1,1,.48).translate(x,-29.5,-2);
    const lamp = add(id+"Lamp",diode,0xe4e0d2);
    lamp.userData.roofFinish = (mat:Paint,f:FrontFit) => mat.color.setHex(f.lightPack ? 0xf2f6fa : 0xe5d4b2);
    const lens = add(id+"Lens",solid(outline(x,-29.5,14.4,12.4,1.2),.48,.16,.12),0xcbd5dd);
    lens.userData.roofFinish = (mat:Paint) => {
      mat.roughness=.18; mat.opacity=Math.min(mat.opacity,.24); mat.transparent=true; mat.depthWrite=false;
    };
    key(id+"Blank",sign*39,-14,23,13);
  }
  key("park",-39,-30,23,14,parkOff,park);
  key("auto",39,-30,23,14,cabin);
  for (let i=1;i<=3;i++) key("home"+i,(i-2)*17,-30,16,14,c=>{
    c.lineWidth=.7;
    for (let j=0;j<i;j++) {
      const x=(j-(i-1)/2)*1.55;
      line(c,"M"+x+" -2.4v4.8");
    }
  },f=>!!f.homeLink);
  add("warningBase",solid(outline(0,-14,53,13.4,1),2.6,-.3),0x18191b);
  add("slot",solid(outline(0,-9.5,13,2,1),.4,.24,.12),0x0b0c0e);
  indicator.geometry.dispose();
  indicator.geometry = mark(48,8,warning).translate(0,-15,.1)
    .applyMatrix4(indicator.matrixWorld.clone().invert().multiply(world));
  indicator.userData.roofFinish = (mat:Paint) => {
    if (mat.map !== atlas) { mat.map=atlas; mat.needsUpdate=true; }
    mat.color.setHex(0xffffff); mat.alphaTest=.35; mat.vertexColors=false;
  };
  return extra;
}
