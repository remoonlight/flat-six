import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const base = "Cabin__dashboard__Source__hq_body_";
const part = (n: string) => base + "116_T__part_" + n;
const body = part("016"), frame = part("064"), glass = base + "284";
const left = part("052"), right = part("022"), roof = part("065"), lens = base + "119_T__part_003";
const seed = "981-99173151100";
const owners = new Map([
  ...[frame, glass, part("062"), part("077"), part("105"), lens].map(ref => [ref, body] as const),
  [part("081"), right], [part("082"), left],
]);
export const mirrorOwner = (ref: string) => owners.get(ref);
export const stockMirror = (ref: string, skus: readonly string[]) =>
  (ref === frame || ref === glass) && skus.length === 1 && skus[0] === seed;

const manual = (fit: FrontFit) => fit.interiorMirror === "275" || (!fit.interiorMirror && fit.version === "spyder" && fit.mirrorMode !== "256");
export function mirrorPart(ref: string, fit: FrontFit) {
  if (ref===left || ref===right) {
    const l=ref===left, number=l?"991.731.811.01":"991.731.812.01";
    return {name:(l?"左":"右")+"侧车内后视镜镜座护盖板",pos:"809-050 · "+(l?"2":"3"),
      oem:number+"1E0",oldSeed:"981-"+number.replaceAll(".","")};
  }
  if (ref !== body) return;
  const lever = manual(fit);
  return {
    name: (lever ? "手动" : "自动") + "防眩目车内后视镜 · 黑色",
    pos: "809-050 · 1 · PR " + (lever ? "275" : "276"), oldSeed: seed,
    oem: "991.731.511." + (lever ? "01" : fit.version === "spyder" ? "02" : "00")+"1E0",
  };
}

type Paint = THREE.MeshStandardMaterial;
type Piece = THREE.Mesh<THREE.BufferGeometry, Paint | Paint[]>;

function separateRoof(mesh: Piece, parent: THREE.Group) {
  const geometry = mesh.geometry, index = geometry.index;
  if (index?.count !== 1212 || geometry.attributes.position.count !== 235) return;
  const points = geometry.attributes.position;
  const world = new THREE.Vector3();
  const ceiling = new Set<number>();
  for (let i = 0; i < points.count; i++) {
    if (world.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld).x < -.05) ceiling.add(i);
  }
  const ids = index.array;
  let count = -1;
  while (count !== ceiling.size) {
    count = ceiling.size;
    for (let i = 0; i < ids.length; i += 3) {
      const a = ids[i], b = ids[i+1], c = ids[i+2];
      if (ceiling.has(a) || ceiling.has(b) || ceiling.has(c)) ceiling.add(a).add(b).add(c);
    }
  }
  if (ceiling.size !== 94) return;
  const split = (upper: boolean) => {
    const g = new THREE.BufferGeometry();
    const take = Array.from({length: points.count}, (_, i) => i).filter(i => ceiling.has(i) === upper);
    const remap = new Map(take.map((i, j) => [i, j]));
    for (const [name, src] of Object.entries(geometry.attributes)) {
      const attr = new THREE.Float32BufferAttribute(take.length * src.itemSize, src.itemSize);
      take.forEach((i, j) => attr.copyAt(j, src as THREE.BufferAttribute, i));
      g.setAttribute(name, attr);
    }
    const faces: number[] = [];
    const groups = geometry.groups.length ? geometry.groups : [{start:0,count:ids.length,materialIndex:0}];
    for (const group of groups) {
      const start = faces.length;
      for (let i = group.start; i < group.start + group.count; i++) {
        const v = remap.get(ids[i]);
        if (v !== undefined) faces.push(v);
      }
      if (faces.length > start) g.addGroup(start, faces.length - start, group.materialIndex);
    }
    return g.setIndex(faces);
  };
  const pose = parent.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const cap = new THREE.Mesh(split(true).applyMatrix4(pose), Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone());
  mesh.geometry = split(false);
  cap.name = "Mirror981__roofRight";
  Object.assign(cap.userData, {garagePartName: roof, ghost: true, preserveGarageMaterial: true, mirrorVisible: () => true});
  parent.add(cap);
  return cap;
}

export function prepareMirror(root: THREE.Group) {
  const find = (ref: string) => root.getObjectByName(ref) as Piece;
  const extra: Piece[] = [];
  if (![body, left, right, roof, ...owners.keys()].every(ref => find(ref)?.isMesh) ||
      find(body).geometry.attributes.position.count !== 387) return extra;
  root.updateWorldMatrix(true, true);
  const cap = separateRoof(find(right), root);
  if (cap) extra.push(cap);
  const pose = root.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeScale(.001,.001,.001));
  const finish = (mesh: Piece, color: number, gloss = false) => {
    mesh.userData.mirrorFinish = (mat: Paint) => {
      mat.color.setHex(color);
      mat.roughness = gloss ? .16 : .62;
      mat.metalness = gloss ? .44 : .025;
      mat.envMapIntensity = gloss ? .64 : .15;
    };
  };
  finish(find(glass), 0xb7c6ce, true);
  finish(find(lens), 0x29343a, true);
  for (const n of ["062","077","081","082","105"]) finish(find(part(n)), 0x252527);
  const add = (id: string, g: THREE.BufferGeometry, color: number, flip = false, gloss = false) => {
    const mesh = new THREE.Mesh(g.applyMatrix4(pose), new THREE.MeshStandardMaterial());
    mesh.name = "Mirror981__" + id;
    Object.assign(mesh.userData, {garagePartName: body, ghost: true, preserveGarageMaterial: true,
      mirrorVisible: (f: FrontFit) => manual(f) === flip});
    finish(mesh, color, gloss);
    root.add(mesh);
    extra.push(mesh);
  };
  const pad = (width: number, height: number, depth: number, radius: number) => {
    const s = new THREE.Shape(), x = width/2, y = height/2, r = radius;
    s.moveTo(-x+r,-y);
    s.lineTo(x-r,-y); s.quadraticCurveTo(x,-y,x,-y+r);
    s.lineTo(x,y-r); s.quadraticCurveTo(x,y,x-r,y);
    s.lineTo(-x+r,y); s.quadraticCurveTo(-x,y,-x,y-r);
    s.lineTo(-x,-y+r); s.quadraticCurveTo(-x,-y,-x+r,-y);
    return new THREE.ExtrudeGeometry(s,{depth, bevelSize:.24, bevelThickness:.28, bevelSegments:3, curveSegments:5});
  };
  add("switchRim",pad(21,4.7,2.6,1.4).translate(0,966.4,287.7),0x101012);
  add("switch",pad(19,3.1,1,1).translate(0,966.4,287.1),0x474749);
  for (const x of [-17,17]) {
    const ring = new THREE.TorusGeometry(1.66,.31,8,28).translate(x,966.6,288.25);
    add(x > 0 ? "ledRing" : "sensorRing",ring,0x121216);
    const dot = new THREE.SphereGeometry(1.43,24,12).scale(1,1,.48).translate(x,966.6,288.25);
    add(x > 0 ? "led" : "sensor",dot,x > 0 ? 0x629468 : 0x14232a,false,true);
  }
  add("leverNeck",pad(14,6,13,2).rotateX(1.26).translate(0,965,302),0x19191a,true);
  add("lever",pad(21,5.6,14,2.5).rotateX(.28).translate(0,953.2,291),0x323236,true);
  return extra;
}
