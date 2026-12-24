import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type FrontFit, centreOutlet, cutAmbientPort, hornWall, loft, signedPower, intakeMouth, intakeSegments, spyderBearing, spyderDuct, spyderPack } from "./exterior-981";

const paired: Record<string, string> = {
  0: "core", 1: "console", 2: "shroud", 3: "fan",
};
const middle: Record<string, string> = {
  12: "middleCore", "1_017": "middleMount", 6: "middleSeal",
  "3_017": "middleHose6", 4: "middleHose7",
};
const up = new THREE.Vector3(0, 1, 0);

function sideFit(sign: number) {
  const left = sign > 0;
  const center = new THREE.Vector3(sign * 0.59, 0.25, 1.735);
  const yaw = sign * 0.44;
  return { center, yaw, sign, side: left ? "L" : "R" };
}

function sideInlet({ sign, center, yaw }: ReturnType<typeof sideFit>, code?: FrontFit["inlet"]) {
  const sport = code !== undefined;
  const sideWall = (y: number, z: number, depth = 0) => {
    const wing = sport ? 0 : 0.014 * Math.sin(Math.PI * THREE.MathUtils.clamp((z - 1.925) / 0.071, 0, 1)) ** 2;
    const p = hornWall(sign, y, z, depth);
    p[0] -= sign * wing;
    return p;
  };
  const clearBeam = (p: THREE.Vector3) => {
    const x = Math.abs(p.x);
    const end = 1 - THREE.MathUtils.smoothstep(x, 0.525, 0.552);
    const shoulder = THREE.MathUtils.smoothstep(p.z + 0.43 * (x - 0.52), 1.844, 1.86);
    p.y -= Math.max(0, p.y - 0.343) * end * shoulder;
    return p.toArray();
  };
  const quarter = intakeSegments / 4;
  const inlet = Array.from({ length: intakeSegments }, (_, i) => {
    const edge = Math.floor(i / quarter), u = (i % quarter) / quarter;
    const across = edge === 0 ? -1 : edge === 2 ? 1 : (edge === 1 ? 1 : -1) * (2 * u - 1);
    const height = edge === 1 ? 1 : edge === 3 ? -1 : (edge === 0 ? 1 : -1) * (2 * u - 1);
    const a = 0.14 * across * (1 - 0.08 * height ** 12);
    const b = 0.131 * height * (1 - 0.085 * across ** 12);
    const rim = (width: number, z: number) => new THREE.Vector3(sign * (a + width * across), b + width * height, z)
      .applyAxisAngle(up, yaw).add(center);
    const rear = rim(0, 0.066);
    const mouth = new THREE.Vector3(...intakeMouth(sport, sign, i, 0, 0));
    const wall = (t: number) => {
      const z = 1.925 + t * 0.105;
      const inner = new THREE.Vector3(...sideWall(0.25 + height * 0.06, z));
      const span = (across + 1) / 2;
      const p = rear.clone().lerp(mouth, 0.31 + 0.42 * t);
      const blend = THREE.MathUtils.smoothstep(span, 0, 0.32);
      p.y -= Math.max(0, height) * 0.028 * (1 - THREE.MathUtils.smoothstep(span, 0.08, 0.3));
      const flare = code === "011" ? Math.sin(t * Math.PI) : 0;
      p.y += 0.009 * flare * height;
      p.x += sign * (0.006 * flare + 0.003) * span;
      const x = THREE.MathUtils.lerp(inner.x, p.x, Math.sqrt(span));
      return inner.lerp(p, blend).setX(x);
    };
    return { rim, rear, mouth, start: wall(0), end: wall(1), wall };
  });
  const rows = 64, cols = intakeSegments;
  const duct = loft(rows, cols, (u, angle) => {
    const row = Math.round(u * rows), i = Math.round(angle * cols / (2 * Math.PI));
    const { rim, rear, mouth, start, end, wall } = inlet[i];
    if (row < 2) return rim(0.009, row ? 0.066 : 0.063).toArray();
    if (row < 10) return clearBeam(rear.clone().lerp(start, (row - 2) / 8));
    if (row <= 52) return clearBeam(wall((row - 10) / 42));
    if (row <= 60) return end.clone().lerp(mouth, (row - 52) / 8).toArray();
    const [offset, depth] = [[5, 0], [6, -2], [5, -5], [3, -6]][row - 61];
    return intakeMouth(sport, sign, i, offset, depth);
  }, false);
  const triangles: number[] = [];
  const xyz = sport ? [] : Array.from(duct.getAttribute("position").array);
  function perforation(center: number) {
    let ring = [1, cols + 1, cols, cols - 1, -1, -cols - 1, -cols, 1 - cols].map(n => center + n);
    const y = xyz[center * 3 + 1], z = xyz[center * 3 + 2];
    for (const [radius, depth] of [[0.002, 0], [0.0016, 0.0004], [0.0016, 0.0018]]) {
      const next = ring.map((_, n) => {
        const a = n * Math.PI / 4;
        return xyz.push(...sideWall(y + radius * Math.cos(a), z + radius * Math.sin(a), depth)) / 3 - 1;
      });
      for (let n = 0; n < ring.length; n++) {
        const m = (n + 1) % ring.length;
        triangles.push(ring[n], ring[m], next[n], next[n], ring[m], next[m]);
      }
      ring = next;
    }
  }
  const openings = new Set<number>();
  if (sport) {
    for (let row = 14; row < 38; row += 2) {
      for (let j = 10; j < 38; j += 2) openings.add(row * cols + j);
    }
  } else {
    for (let row = 15; row <= 36; row += 3) {
      for (let j = 15; j <= 33; j += 3) {
        const center = row * cols + j;
        openings.add(center - cols - 1).add(center - cols).add(center - 1).add(center);
        perforation(center);
      }
    }
  }
  for (let cell = 0; cell < rows * cols; cell++) {
    if (openings.has(cell)) continue;
    for (let n = 0; n < 6; n++) triangles.push(duct.index!.getX(6 * cell + n));
  }
  if (!sport) {
    duct.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    duct.deleteAttribute("normal");
  }
  duct.setIndex(triangles);
  duct.computeVertexNormals();
  return duct;
}

// PET 813-020: the intake is in front of the condenser; the existing 105-015
// fan shroud belongs behind the radiator. Do not replace one with the other.
function intake(scene: THREE.Group, fit: ReturnType<typeof sideFit>, version: FrontFit["version"]) {
  const { center, yaw, sign, side } = fit;
  const add = (part: string, geometry: THREE.BufferGeometry, color: number, metalness = 0.12) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color, metalness, roughness: 0.57, side: THREE.DoubleSide,
    }));
    mesh.userData.coolingKey = part + side;
    mesh.userData.preserveGarageMaterial = true;
    mesh.name = "Cooling981__" + part + side;
    scene.add(mesh);
    return mesh;
  };
  function panel(part: string, pieces: THREE.BoxGeometry[], color: number, metalness?: number) {
    const mesh = add(part, mergeGeometries(pieces), color, metalness);
    pieces.forEach(piece => piece.dispose());
    mesh.position.copy(center);
    mesh.rotation.y = yaw;
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const fins = [box(0.282, 0.274, 0.016, 0, 0, 0.054)];
  const seals = [];
  for (let i = -22; i <= 22; i++) fins.push(box(0.282, 0.0017, 0.003, 0, i * 0.006, 0.063));
  for (const s of [-1, 1]) {
    fins.push(box(0.015, 0.28, 0.023, s * 0.148, 0, 0.054));
    seals.push(box(0.014, 0.278, 0.017, s * 0.151, 0, 0.036),
      box(0.316, 0.012, 0.017, 0, s * 0.145, 0.036));
  }
  panel("condenser", fins, 0x485059, 0.64);
  panel("condenserSeal", seals, 0x26292c);

  if (version === "boxster-sport") {
    for (const code of ["XAT", "011"] as const) {
      const mesh = add("inlet", sideInlet(fit, code), 0x202429);
      mesh.userData.coolingInlet = code;
      if (side === "R") cutAmbientPort(mesh);
    }
    return;
  }
  const throat = add("inlet", version === "spyder" ? spyderDuct(sign) : sideInlet(fit), 0x202429);
  if (side === "R") cutAmbientPort(throat);
}

const tau = Math.PI * 2;

function solid(parts: THREE.BufferGeometry[]) {
  const flat = parts.map(part => {
    const g = part.index ? part.toNonIndexed() : part;
    g.deleteAttribute("uv");
    return g;
  });
  const merged = mergeGeometries(flat);
  for (const g of new Set([...flat, ...parts])) g.dispose();
  return merged;
}

function turned(profile: number[][], segments = 72) {
  return new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), segments).rotateX(Math.PI / 2);
}

function block(w: number, h: number, depth: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, depth).translate(x, y, z);
}

function heatExchanger(width: number, height: number, depth: number, rows: number) {
  const parts: THREE.BufferGeometry[] = [];
  const pitch = height / rows;
  for (let i = 0; i <= rows; i++) {
    parts.push(block(width, 1.55, depth, 0, i * pitch - height / 2, 0));
  }
  const folds = Math.round(width / 2.4) * 2;
  for (const s of [-1, 1]) {
    const sheet = new THREE.PlaneGeometry(width, height, folds, 1);
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, s * (depth / 2 - 0.95 - 3.2 * (i % (folds + 1) % 2)));
    const fins = sheet.toNonIndexed();
    sheet.dispose();
    fins.computeVertexNormals();
    parts.push(fins, block(width, 3, depth + 1, 0, s * (height / 2 + 2), 0));
  }
  return parts;
}

function headerTank(x: number, height: number, width: number, depth: number, ribs: number) {
  const parts: THREE.BufferGeometry[] = [new RoundedBoxGeometry(width, height, depth, 3, 0.36 * width).translate(x, 0, 0)];
  const foot = x - Math.sign(x) * width / 2;
  parts.push(block(4, height, depth + 2, foot, 0, 0));
  for (let i = 0; i < ribs; i++) {
    const y = (height - 26) * (i / (ribs - 1) - 0.5);
    parts.push(new RoundedBoxGeometry(width + 4, 2.5, depth + 4, 1, 1.1).translate(x, y, 0));
    for (const s of [-1, 1]) parts.push(block(6, 5, 2.4, foot, y, s * (depth / 2 + 1.7)));
  }
  return parts;
}

function radiatorFinish(geometry: THREE.BufferGeometry, half: number, offset = 0) {
  const positions = geometry.attributes.position;
  const colors = new Float32Array(3 * positions.count);
  for (let i = 0; i < positions.count; i++) {
    const x = Math.abs(positions.getX(i) - offset);
    const tone = x <= half ? 0.65 : x <= half + 6 ? 1 : 0.09;
    colors.fill(tone, i * 3, i * 3 + 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// 105-015. The two modules use a common frame: +X outboard, +Z toward
// the condenser. Mirror the housing, not the pitch of the two identical fans.
const fanFeet = [Math.PI/6,5*Math.PI/6,3*Math.PI/2];
const postX = [-112,112];
const guidePins = Array.from({length:9},(_,i)=>tau*i/9+Math.PI/18);
const modulePlate = (w:number,h:number,d:number,x:number,y:number,z:number,r=2) =>
  new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z);

// 991.106.131/132, viewed from the fan. Keep the spigot and the first
// straight section of rubber coaxial, before applying either side's yaw.
function radiatorPort(origin:WaterPoint, direction:WaterPoint) {
  const axis=new THREE.Vector3(...direction).normalize();
  const at=(mm:number):WaterPoint=>new THREE.Vector3(...origin).addScaledVector(axis,mm).toArray();
  const socket=(profile:number[][])=>turned(profile,24)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),axis))
    .translate(...origin);
  return {at,socket};
}
const upperAxis:WaterPoint=[-1,0,-.06];
const inlet=radiatorPort([123,172,-74],upperAxis);
const outlet=radiatorPort([-157,-94,-15],[-.52,0,-1]);
// I-no. 153: the centre hose plugs into the inboard face of the
// lower tank, not into either of the two side hoses (981 ENU 32/14 §2).
const centreSeat=radiatorPort([-163,-52,2],[-1,0,0]);
const breather=radiatorPort([123,172,-44],upperAxis);

function sideRadiator(sign:number) {
  const parts=heatExchanger(274,270,43,55);
  for (const s of [-1,1]) {
    parts.push(...headerTank(s*155,286,32,45,14),
      block(4,284,48,s*139,0,0), block(278,6,46,0,s*140,0));
    for (const z of [-20,20]) parts.push(block(273,5,3,0,s*144,z));
    for (const x of postX) {
      parts.push(turned([[0,0],[9,0],[9,4],[5,5],[5,19],[4,20],[0,20]],24)
        .rotateX(-s*Math.PI/2).translate(x,s*143,0));
    }
    for(let i=-6;i<=6;i++) parts.push(block(7,6,2,s*141,i*20,-23));
  }
  // Moulded upper elbow above the carrier, low rear-facing return and
  // a separate small port parallel to the top hose. No hose clamps.
  const elbow=waterRun([[155,98,-13],[155,120,-41],[154,145,-64],
    [144,169,-73],inlet.at(-9),inlet.at(3)],17,false,7).geometry;
  elbow.deleteAttribute("coolantTravelMm");
  const ventElbow=waterRun([[155,125,-10],[155,148,-16],[147,167,-37],
    breather.at(-10),breather.at(2)],5,false,5).geometry;
  ventElbow.deleteAttribute("coolantTravelMm");
  const neck=[[13,0],[19,0],[19,7],[17,10],[17,27],[18,28],[18,31],[16,33],[13,33],[13,0]];
  const ports=solid([elbow,inlet.socket(neck),outlet.socket(neck),
    centreSeat.socket([[14,0],[22,0],[22,11],[20,13],[20,19],[22,20],[22,23],[14,23],[14,0]]),
    ventElbow,breather.socket([[3,0],[6,0],[6,8],[5,9],[5,17],[3,17],[3,0]])]);
  const tint=new Float32Array(ports.attributes.position.count*3).fill(.09);
  ports.setAttribute("color",new THREE.BufferAttribute(tint,3));
  return solid([radiatorFinish(solid(parts),137),ports]).scale(sign,1,1);
}

function coolingFan() {
  const parts:THREE.BufferGeometry[]=[
    turned([[0,-39],[45,-39],[51,-41],[54,-45],[54,-73],[50,-77],
      [45,-77],[45,-108],[41,-112],[0,-112]],64),
    turned([[131,-44],[135,-44],[136,-46],[136,-75],[134,-77],[131,-77],[131,-44]],100),
    turned([[44,-104],[49.5,-104],[49.5,-108],[44,-108],[44,-104]],48),
    turned([[0,-38],[17,-38],[18,-40],[0,-40]],40),
  ];
  for(let i=0;i<9;i++) {
    parts.push(loft(14,14,(u,a)=>{
      const c=Math.cos(a), r=53+79*u;
      const theta=i*tau/9 + .55*u-.38*u*u + (.275-.101*u)*c;
      return [r*Math.cos(theta),r*Math.sin(theta),-59+(9+5*u)*c+4*(1-c*c)+1.3*Math.sin(a)];
    }));
  }
  for(let i=0;i<12;i++) {
    parts.push(modulePlate(13,4,2,32,0,-39,1).rotateZ(tau*i/12),
      block(3,3,18,45,0,-98).rotateZ(tau*i/12));
  }
  for(const angle of fanFeet) parts.push(block(19,13,5,53,0,-79).rotateZ(angle));
  return solid(parts);
}

// Pierced flat tabs. Keep the seats open; no modelled mounting screws.
function tab(w:number,h:number,d:number,hole:number) {
  const shape=new THREE.Shape();
  shape.moveTo(-w/2,-h/2); shape.lineTo(w/2,-h/2);
  shape.lineTo(w/2,h/2); shape.lineTo(-w/2,h/2); shape.closePath();
  const bore=new THREE.Path();
  bore.absarc(0,0,hole,0,tau,true);shape.holes.push(bore);
  return new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:10}).translate(0,0,-d/2);
}

function fanCap() {
  const parts:THREE.BufferGeometry[]=[turned([[49,-105],[54,-105],[54,-109],[51,-118],[45,-124],[35,-129],
    [22,-133],[0,-134],[0,-131],[22,-130],[34,-126],[43,-121],[48,-116],[49,-105]],56)];
  for(const a of fanFeet) parts.push(tab(17,15,3,3.5).translate(59,0,-106.5).rotateZ(a));
  for (const [r,z] of [[15,-133],[23,-132],[31,-130],[39,-127],[46,-123]]) {
    parts.push(new THREE.TorusGeometry(r,1.5,6,32,2.55).rotateZ(.31).translate(0,0,z));
  }
  return solid(parts);
}

function fanCarrier(sign:number) {
  const frame=new THREE.Shape();
  frame.moveTo(-157,-148);frame.lineTo(157,-148);frame.lineTo(157,87); frame.lineTo(129,115);
  frame.lineTo(129,150);frame.lineTo(-146,150);
  frame.quadraticCurveTo(-157,150,-157,140);
  // Leave the lower tank socket accessible through the inboard wall.
  frame.lineTo(-157,-66);frame.lineTo(-140,-81);frame.lineTo(-140,-115);
  frame.lineTo(-157,-127);frame.closePath();
  const aperture=new THREE.Path();
  aperture.absarc(0,0,140,0,tau,true);frame.holes.push(aperture);
  const parts:THREE.BufferGeometry[]=[
    new THREE.ExtrudeGeometry(frame,{depth:5,bevelEnabled:false,curveSegments:48}).translate(0,0,-94),
    turned([[140,-40],[143,-40],[146,-91],[146,-98],[140,-98],[140,-40]],100),
    turned([[49,-84],[53,-84],[54,-96],[49,-96],[49,-84]],64)
  ];
  for (const s of [-1,1]) {
    parts.push(block(5,s>0?227:209,60,s*145,s>0?-29:38,-59),block(260,5,64,-7,s*144,-58),
      tab(31,30,6,5).rotateX(Math.PI/2).translate(s*164,-145,-64),
      tab(26,26,5,8.2).rotateX(Math.PI/2).translate(s*112,-156,0),
      block(18,5,66,s*112,-156,-46),block(18,17,7,s*112,-150,-77));
    for(let j=0;j<7;j++) parts.push(block(3,10,24,s*(13+j*18),-143,-81));
    for(let j=s>0?-2:-1;j<=2;j++) parts.push(block(11,3,43,s*149,j*39,-58));
  }
  for(const a of fanFeet) {
    // A fork around each isolation bush links the motor seat to the frame.
    for(const k of [-1,1]) {
      parts.push(loft(12,8,(u,b)=>{
        const r=51+92*u, w=5+3*u**4;
        const theta=a+k*(.21+.38*u)+w*signedPower(Math.cos(b),.4)/r;
        return [r*Math.cos(theta),r*Math.sin(theta),-90+5*signedPower(Math.sin(b),.4)];
      }));
    }
    parts.push(turned([[8,-85],[13,-85],[13,-95],[8,-95],[8,-85]],28)
      .translate(64,0,0).rotateZ(a));
  }
  parts.push(tab(24,22,5,4).translate(-143,121,-96),
    block(20,6,30,147,-145,-65),block(5,34,22,159,-130,-66));
  return solid(parts).scale(sign,1,1);
}

function rearGuide(sign:number) {
  const parts:THREE.BufferGeometry[]=[turned([[140,-98],[146,-98],[146,-102],[140,-102],[140,-98]],96)];
  // Rolled lip and swept, open discharge directed away from the wheel.
  parts.push(loft(112,16,(u,a)=>{
    const theta=tau*u,c=Math.cos(theta),s=Math.sin(theta);
    const t=.5-.5*signedPower(Math.cos(a),.46);
    const flare=THREE.MathUtils.smoothstep(c,-.7,.8);
    const notch=THREE.MathUtils.smoothstep(-c-s,.96,1.31);
    const r=143-t*t*(7+24*flare)+1.9*signedPower(Math.sin(a),.44);
    return [r*c-16*t*t,r*s+5*t,-101-t*(21+44*flare+12*Math.abs(s)-16*notch)];
  },false));
  for(const a of guidePins) parts.push(turned([[3.6,-96],[8,-96],[8,-103],[3.6,-103],[3.6,-96]],18)
    .translate(145,0,0).rotateZ(a));
  // Folded side edges and the shallow lower cut-out of the rear outlet.
  parts.push(modulePlate(31,9,26,0,144,-111),block(24,5,19,0,139,-121),
    modulePlate(6,125,43,140,0,-120),block(22,6,25,107,-102,-108));
  for(const y of [-56,56]) {
    parts.push(block(15,4,40,133,y,-119));
  }
  return solid(parts).scale(sign,1,1);
}

function sideHardware(scene:THREE.Group, fit:ReturnType<typeof sideFit>, spyder:boolean) {
  const {sign,side,center,yaw}=fit;
  const rubber=0x23272a, steel=0x8f979d, plastic=0x363b40;
  const add=(key:string, g:THREE.BufferGeometry, color:number)=>{
    const mesh=new THREE.Mesh(g.scale(.001*sign,.001,.001),new THREE.MeshStandardMaterial({
      color,side:THREE.DoubleSide,metalness:color===steel ? .64 : .05,roughness:color===steel ? .43 : .62
    }));
    mesh.userData.preserveGarageMaterial=true;
    mesh.userData.coolingDatum=true;
    mesh.userData.coolingKey=key;
    mesh.name="Cooling981__"+key+side;
    mesh.position.copy(center);
    mesh.rotation.y=yaw;
    scene.add(mesh);
  };
  const rivets=guidePins.map(a=>turned([[0,-91],[3.3,-91],[3.3,-103],[6,-103],
    [6,-105],[4,-106],[0,-106]],12).translate(145,0,0).rotateZ(a));
  add("radRivets",solid(rivets),rubber);
  add("radStay",solid([tab(32,22,4,4).rotateX(Math.PI/2).translate(175,-163,-64),
    ...[-1,1].map(s=>block(4,15,22,175+14*s,-154,-64))]),plastic);
  add("radCover",solid([tab(24,23,3,4.8).translate(-143,121,-100),
    block(24,4,12,-143,131,-100),block(4,19,12,-153,121,-100)]),rubber);
  const clips:THREE.BufferGeometry[]=[];
  for(const x of [-164,164]) {
    const w=spyder?23:21;
    for(const y of [-141,-149]) clips.push(tab(w,22,2,4).rotateX(Math.PI/2).translate(x,y,-64));
    clips.push(block(w,10,2,x,-145,-75));
  }
  add("radClips",solid(clips),plastic);
  const bushes:THREE.BufferGeometry[]=[],tubes:THREE.BufferGeometry[]=[];
  for(const a of fanFeet) {
    const atFoot=(g:THREE.BufferGeometry)=>g.translate(64,0,0).rotateZ(a);
    for(const s of [-1,1]) {
      const face=-90+5*s;
      bushes.push(atFoot(turned([[4.8,-5],[7.8,-5],[7.8,0],[11.5,0],[11.5,3],[10,4],[4.8,4],[4.8,-5]],24)
        .scale(1,1,s).translate(0,0,face)));
    }
    tubes.push(atFoot(turned([[3.2,-100],[4.8,-100],[4.8,-80],[3.2,-80],[3.2,-100]],24)));
  }
  add("radIsolators",solid(bushes),rubber);
  add("radSleeves",solid(tubes),steel);
  for(const s of [-1,1]) {
    add(s>0?"radUpper":"radLower",solid(postX.map(x=>
      turned([[5,0],[10,0],[11,2],[11,6.5],[8.2,6.5],[8.2,11.5],[10,11.5],[10,14],[5,14],[5,0]],24)
        .rotateX(-s*Math.PI/2).translate(x,s*147,0))),rubber);
  }
  const bridge:THREE.BufferGeometry[]=[block(201,5,18,0,156,0),block(202,9,3,0,160,-8)];
  for(const x of postX) {
    bridge.push(tab(28,29,5,8.2).rotateX(Math.PI/2).translate(x,156,0),
      block(26,5,30,x,156,-29),block(19,8,19,x,150,-34),block(4,10,32,x+12,159,-29));
  }
  add("radBridge",solid(bridge),plastic);
}

const middleTilt = 0.23;
const upperY = 299, upperZ = 1950, lowerY = 114;
const lowerZ = upperZ + (upperY - lowerY) * middleTilt;
const forkX = 255;

function middleBearing(sign: number, spyder: boolean) {
  return spyder ? spyderBearing(sign) : {
    x: sign * forkX / 1000, upperY: upperY / 1000, upperZ: upperZ / 1000,
    lowerY: lowerY / 1000, lowerZ: lowerZ / 1000,
  };
}

function middlePlane(spyder: boolean) {
  if (spyder) {
    const { x, y, z, slope } = spyderPack;
    return new THREE.Matrix4().makeTranslation(x * 1000, y * 1000, z * 1000)
      .multiply(new THREE.Matrix4().makeRotationX(Math.atan(slope)));
  }
  const z = upperZ + (upperY - 211) * middleTilt;
  return new THREE.Matrix4().makeTranslation(0, 211, z)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.atan(middleTilt)));
}

// 981 SP 105-017 #1. Fit the centre module from the chassis reference
// between the Spyder bearings. Inset end tanks, pressed rails and separate
// rolled necks; the air guide, bushes and bearing pins are not part of #1.
function spyderCore() {
  const half = spyderPack.halfWidth * 1000, h = spyderPack.halfHeight * 1000;
  const parts = heatExchanger(half * 2, h * 2, 43, 56);
  for (const side of [-1, 1]) {
    // Formed rails return around the fin pack; only the core changes size.
    parts.push(block(2 * half + 2, 3, 48, 0, side * (h + 3), 0),
      block(2 * half + 1, 7, 2, 0, side * (h + 2), -23),
      block(2 * half + 1, 5, 2, 0, side * (h + 3), 23));
    for (const x of [-186, -124, -45, 45, 124, 186]) {
      parts.push(new RoundedBoxGeometry(22, 3, 13, 1, 1.3).translate(x, side * (h + 5), -12));
    }
    // Taper the lower shoulders inside the pivot bushes, flare at the sockets.
    const rows = [
      [-h-1,9,12],[-h+2,16,17],[-h+8,20,19],[-90,23,21],[-64,24,21],
      [48,24,21],[66,27,22],[85,29,22],[101,28,21],[h-3,23,18],[h+1,13,13],
    ];
    const tank = loft(rows.length - 1, 40, (u, a) => {
      const [y, w, d] = rows[Math.round(u * (rows.length - 1))];
      const x = signedPower(Math.cos(a), .74);
      return [side * (half + 4 + w * (1 + x) / 2), y, -side * d * signedPower(Math.sin(a), .58)];
    });
    parts.push(tank, block(5, h * 2 + 5, 48, side * (half + 2), 0, 0));
    for (let i = -10; i <= 10; i++) {
      const y = 10.75 * i;
      for (const f of [-1, 1]) parts.push(block(7, 5, 2.2, side * (half + 3), y, f * 24));
      if (y > 56 || y < -67) continue;
      parts.push(new RoundedBoxGeometry(27, 2.4, 45, 1, 1.1).translate(side * (half + 17), y, 0));
    }
    parts.push(block(3, 2 * h - 9, 3, side * (half + 7), 0, -22),
      new RoundedBoxGeometry(26, 7, 17, 1, 1.4).translate(side * 143, -h - 6, -11));
  }
  parts.push(radiatorRim("spyder",false));
  const assembly=[solid(parts).applyMatrix4(middlePlane(true))];
  for(const sign of [-1,1]){
    const seat=spyderBearing(sign);
    function neck(profile:number[][],top:boolean) {
      return turned(profile,32).rotateY(sign*Math.PI/2)
        .translate(seat.x*1000,(top?seat.upperY:seat.lowerY)*1000,(top?seat.upperZ:seat.lowerZ)*1000);
    }
    assembly.push(neck([[14,-46],[21,-46],[22,-41],[22,-33],[20,-29],[20,-16],
      [21.5,-14],[21.5,-12],[18.7,-11],[18.7,9],[18,11.6],[14,11.6],[14,-46]],true),
      neck([[7,-47],[13,-47],[14,-43],[14,-29],[12,-24],[11,-16.5],[7,-16.5],[7,-47]],false));
  }
  return radiatorFinish(solid(assembly),half,spyderPack.x*1000);
}

function radiatorCore(version: FrontFit["version"]) {
  if (version === "spyder") return spyderCore();
  const half = 190, depth = 56;
  const pieces = heatExchanger(2 * half, 220, depth, 38);
  for (const s of [-1, 1]) {
    pieces.push(...headerTank(s * (half + 20), 232, 36, depth - 5, 13),
      block(2 * half, 7, depth + 4, 0, 114 * s, 0), block(6, 232, depth + 4, s * (half + 3), 0, 0));
    for (const x of [-132,-124,124,132]) pieces.push(block(4, 2, depth + 4, x, 118 * s, 0));
  }
  pieces.push(radiatorRim(version, false));
  const body = solid(pieces).applyMatrix4(middlePlane(false));
  const assembly = [body];
  for (const sign of [-1, 1]) {
    const seat = middleBearing(sign, false), x = Math.abs(seat.x * 1000);
    const port = (profile: number[][], y: number, z: number) => new THREE.LatheGeometry(
      profile.map(([r, t]) => new THREE.Vector2(r, t)), 48).rotateZ(-sign * Math.PI / 2).translate(0, y * 1000, z * 1000);
    assembly.push(port([[15,x-41],[22,x-41],[22,x-17],[19,x-13],[19,x-10],[19,x+10],
      [18,x+11],[18,x+12],[15,x+12],[15,x-41]],seat.upperY,seat.upperZ));
    const lower = [[0,219],[10,219],[10,241],[6,242],[6,x-5.5],[6,x+4],[6,264],[5,265],[0,265]];
    assembly.push(port(lower,seat.lowerY,seat.lowerZ));
  }
  return radiatorFinish(solid(assembly), half);
}

function radiatorRim(version: FrontFit["version"], seal: boolean) {
  const spyder = version === "spyder", half = spyder ? spyderPack.halfWidth * 1000 : 190;
  const { opening } = spyderPack;
  const rimHeight = spyder ? spyderPack.halfHeight * 1000 + 6 : 114;
  const count = spyder ? 240 : version === "boxster-sport" ? 96 : 192;
  const ring = Array.from({length:count}, (_,i) => {
    const nose = new THREE.Vector3(...centreOutlet(version, i)).multiplyScalar(1000);
    const u = spyder ? (nose.x / 1000 - spyderPack.x) / opening.halfWidth : nose.x / 190;
    const v = spyder ? (nose.y / 1000 - opening.y) / opening.halfHeight : (nose.y - 214) / 109;
    const scale = Math.max(Math.abs(u), Math.abs(v));
    return { nose, u:u/scale, v:v/scale };
  });
  const profile = seal
    ? [[0,0],[0,4],[0.08,5],[0.12,3],[0.85,2],[1,2],[1,-3],[0.9,-3],[0.12,-2],[0,0]]
    : spyder ? [[-8,2],[0,2],[0,-3],[-8,-3],[-8,2]]
      : [[-3,2],[0,2],[0,-3],[-3,-3],[-3,2]];
  const plane = middlePlane(spyder);
  const rim = loft(profile.length - 1, count, (t, a) => {
    const [f, dr] = profile[Math.round(t * (profile.length - 1))];
    const { nose, u, v } = ring[Math.round(a * count / tau)];
    const rear = new THREE.Vector3((half + dr) * u, (rimHeight + dr) * v, spyder ? 30 : 32);
    if (!seal) return rear.setZ(rear.z + f).toArray();
    return nose.clone().add(new THREE.Vector3(dr * u, dr * v, (spyder ? spyderPack.slope : -middleTilt) * dr * v))
      .lerp(rear.applyMatrix4(plane), f).toArray();
  }, false);
  if (!spyder || !seal) return rim;
  const pieces = [rim];
  for (const s of [-1, 1]) {
    for (const x of [-189, -125, -54, 54, 125, 189]) {
      pieces.push(block(14, 3, 13, x, s * (rimHeight + 2), 37).applyMatrix4(plane));
    }
    for (const y of [-82, 0, 82]) {
      pieces.push(block(3, 14, 13, s * (half + 2), y, 37).applyMatrix4(plane));
    }
  }
  return solid(pieces);
}

function radiatorMount() {
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const parts: THREE.BufferGeometry[] = [
    // Thin the rear web and ribs toward the core; keep the bearing faces fixed.
    new RoundedBoxGeometry(2 * forkX, 203, 5, 2, 2).translate(0, 189, 1901),
    bar(2 * forkX, 4, 16, 0, 289, 1904),
    bar(2 * forkX, 5, 34, 0, 88, 1892),
    bar(2 * forkX, 20, 4, 0, 78, 1877),
  ];
  const plate = (s: THREE.Shape, depth: number) =>
    new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -depth / 2);
  const hole = (shape: THREE.Shape, x: number, y: number, r: number) => {
    const path = new THREE.Path();
    path.absarc(x, y, r, 0, Math.PI * 2, true);
    shape.holes.push(path);
  };
  const side = new THREE.Shape();
  side.moveTo(-1900, 88);
  side.lineTo(-1990, 88);
  side.quadraticCurveTo(-2013, 88, -2013, 112);
  side.lineTo(-1974, 264);
  side.lineTo(-1974, upperY - 25);
  side.lineTo(-upperZ, upperY - 25);
  side.absarc(-upperZ, upperY, 25, -Math.PI / 2, Math.PI / 2, false);
  side.lineTo(-1966, upperY + 25);
  side.lineTo(-1966, 330);
  side.lineTo(-1927, 330);
  side.quadraticCurveTo(-1898, 330, -1898, 291);
  side.closePath();
  hole(side, -lowerZ, lowerY, 12);
  const saddle = new THREE.Shape();
  saddle.absarc(-upperZ, upperY, 25, -Math.PI / 2, Math.PI / 2, false);
  saddle.absarc(-upperZ, upperY, 30, Math.PI / 2, -Math.PI / 2, true);
  saddle.closePath();
  const ear = new THREE.Shape();
  ear.moveTo(-29, 0);
  ear.lineTo(-12, 28);
  ear.quadraticCurveTo(0, 39, 12, 28);
  ear.lineTo(24, 0);
  ear.closePath();
  hole(ear, 0, 20, 6);
  const foot = new THREE.Shape();
  foot.moveTo(-18, -10);
  foot.lineTo(0, -10);
  foot.absarc(0, 0, 10, -Math.PI / 2, Math.PI / 2, false);
  foot.lineTo(-18, 10);
  foot.closePath();
  hole(foot, 0, 0, 6);
  for (const sign of [-1, 1]) {
    const x = sign * forkX;
    for (const inset of [-2.5, 2.5]) {
      parts.push(plate(saddle, 2).rotateY(Math.PI / 2).translate(x + inset, 0, 0));
    }
    parts.push(plate(side, 3).rotateY(Math.PI / 2).translate(x, 0, 0),
      plate(ear, 6).translate(sign * 219, 290, 1904),
      plate(foot, 4).rotateY(sign > 0 ? 0 : Math.PI).translate(sign * 273, 78, 1877),
      bar(5, 200, 9, sign * 221, 189, 1896.5),
      bar(13, 4, 104, x, 90, 1947),
      bar(6, 156, 5, x, 0, 0).rotateX(-Math.atan(39 / 152)).translate(0, 188, 1993.5));
    for (let i = 0; i < 7; i++) {
      parts.push(bar(32, 3, 28, sign * (forkX - 16), 121 + i * 24, 1913));
    }
  }
  return mergeGeometries(parts);
}

// PET 105-010/015/017. Vehicle-space mm, +X left, +Z forward.
// Keep the four side hose ids for existing saved selections.
type WaterPoint = [number, number, number];
function frontPart(target:string, pos:string, name:string, oem:string) {
  return {target,pos,name,oem,alternate:"",successor:null,eur:undefined};
}
// Preserve the PET targets while routing these four meshes to the vacuum view.
export const frontVacuumLines:ReadonlySet<string>=new Set([
  "FrontWater981__ventL","FrontWater981__ventR","FrontWater981__bleed28","FrontWater981__bleed11","FrontWater981__bleed35",
]);
export const frontWaterParts = [
  frontPart("FrontWater981__rear31","105-010 · 31","后段供水软管","981.106.501.01"),
  frontPart("FrontWater981__rear32","105-010 · 32","后段回水软管","981.106.502.01"),
  frontPart("FrontWater981__takeoff33","105-010 · 33","暖风支路连接软管","981.106.212.02"),
  frontPart("FrontWater981__bleed35","105-010 · 35","后段排气管","981.106.682.04"),
  frontPart("FrontWater981__carrier7","105-010 · 7","中通道前管路支座","991.106.540.01"),
  frontPart("FrontWater981__carrier8","105-010 · 8","中通道后管路支座","981.106.541.03"),
  frontPart("FrontWater981__sensor12","105-010 · 12","回水管温度传感器","948.606.420.01"),
  frontPart("FrontWater981__carrier16","105-010 · 16","排气管保持架 ×6","991.106.512.02"),
  frontPart("FrontWater981__carrier19","105-010 · 19","前横管支座 ×2","991.106.525.02"),
  frontPart("FrontWater981__heater1","813-000 · 1","暖风冷却液管总成","981.572.181.01"),
  frontPart("FrontWater981__heater2","813-000 · 2","暖风管前支架","991.572.825.01"),
  frontPart("FrontWater981__heater3","813-000 · 3","暖风管双槽支架 ×2","991.572.823.00"),
  ...["进水","回水"].map((label,i)=>frontPart("FrontWater981__heater5"+i,
    "813-000 · 5 · "+(i+1),"暖风"+label+"软管","991.572.585.01")),
  frontPart("FrontWater981__bleed28","105-010 · 28","前桥横向排气管","991.106.767.03"),
  frontPart("FrontWater981__bleed11","105-010 · 11","前段排气管","981.106.227.02"),
  frontPart("FrontWater981__feed","105-010 · 1","前段冷却液供水管","981.106.651.02"),
  frontPart("FrontWater981__return","105-010 · 2","前段冷却液回水管","981.106.652.01"),
  frontPart("FrontWater981__cross21","105-010 · 21","前桥横向供水管","991.106.711.02"),
  frontPart("FrontWater981__cross26","105-010 · 26","前桥横向回水管","991.106.720.02"),
  frontPart("FrontWater981__join22","105-010 · 22","供水横管连接软管","991.106.724.00"),
  frontPart("FrontWater981__join27","105-010 · 27","回水横管连接软管","991.106.723.00"),
  ...[true,false].flatMap(left=>{
    const side=left?"L":"R", label=left?"左":"右", suffix=left?"":"_R";
    return [
      frontPart("tripo_part_5"+suffix,"105-015 · 9",label+"散热器供水软管",left?"991.106.621.02":"991.106.622.02"),
      frontPart("tripo_part_7"+suffix,"105-015 · 8",label+"散热器回水软管",left?"991.106.625.02":"991.106.626.02"),
      frontPart("FrontWater981__vent"+side,"105-015 · 28",label+"散热器排气管路",left?"991.106.765.02":"991.106.766.02"),
      frontPart("FrontWater981__elbow"+side,"105-010 · 4",label+"前冷却液弯管","991.106.551.01"),
      frontPart("FrontWater981__branch"+side,"105-010 · "+(left?14:15),label+"前冷却液三通分配管",left?"991.106.751.03":"991.106.752.03"),
    ];
  }),
];

type DistributorTap = { centre:WaterPoint; direction:WaterPoint; inlet?:boolean };

// Sweep a continuous wall, including the end faces. Carry true travel distance
// through the bend so the blue pulse follows the hose rather than a world axis.
function waterRun(points:WaterPoint[], radius:number, reverse=false, spacing=20, tap?:DistributorTap, socketRadius=radius) {
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const steps=Math.max(points.length*3,Math.ceil(curve.getLength()/spacing)), sides=12;
  const path=curve.getSpacedPoints(steps), frames=curve.computeFrenetFrames(steps,false);
  const pos:number[]=[], travel:number[]=[], index:number[]=[];
  const length=curve.getLength();
  // Align column zero to the branch. The two walls share their respective
  // opening edges with the spigot, so no disc blocks the third bore.
  let row=-1, angle=0;
  if(tap) {
    const centre=new THREE.Vector3(...tap.centre), dir=new THREE.Vector3(...tap.direction);
    row=path.reduce((best,p,i)=>p.distanceToSquared(centre)<path[best].distanceToSquared(centre)?i:best,0);
    row=THREE.MathUtils.clamp(row,2,steps-2);
    angle=Math.atan2(dir.dot(frames.binormals[row]),dir.dot(frames.normals[row]));
  }
  for(let i=0;i<=steps;i++) {
    const d=Math.min(i,steps-i)*length/steps;
    // Taper narrow tubes back to the mating diameter only at their sockets.
    const body=socketRadius===radius ? radius
      : THREE.MathUtils.lerp(socketRadius,radius,THREE.MathUtils.smoothstep(d,10,42));
    const lip=d<Math.min(22,socketRadius*1.4) ? Math.min(1.8,socketRadius*.2) : 0;
    for (const r of [body+lip,body-Math.min(3,body*.35)]) for(let j=0;j<sides;j++) {
      const a=angle+tau*j/sides;
      const p=path[i].clone().addScaledVector(frames.normals[i],r*Math.cos(a))
        .addScaledVector(frames.binormals[i],r*Math.sin(a));
      pos.push(p.x,p.y,p.z);
      travel.push(length*(reverse ? 1-i/steps : i/steps));
    }
  }
  function bridge(a:number,b:number,opening=false) {
    for(let j=0;j<sides;j++){
      if(opening && (j<2 || j>=sides-2)) continue;
      const k=(j+1)%sides;
      index.push(a+j,a+k,b+k,a+j,b+k,b+j);
    }
  }
  for(let i=0;i<steps;i++) {
    const a=2*i*sides, opening=i===row-1 || i===row;
    bridge(a,a+2*sides,opening);
    bridge(a+3*sides,a+sides,opening);
  }
  bridge(sides,0);
  bridge(2*steps*sides,(2*steps+1)*sides);
  let port:{seat:WaterPoint; lead:WaterPoint; offset:number}|undefined;
  if(row>=0) {
    const axis=frames.normals[row].clone().multiplyScalar(Math.cos(angle))
      .addScaledVector(frames.binormals[row],Math.sin(angle));
    const along=frames.tangents[row], across=along.clone().cross(axis);
    // Four columns by two steps give a perimeter matching the 12-gon.
    const rim=[[-2,-1],[-1,-1],[0,-1],[1,-1],[2,-1],[2,0],
      [2,1],[1,1],[0,1],[-1,1],[-2,1],[-2,0]];
    // The small equalisation line uses the same saddle as the 19 mm distributors.
    const scale=radius/19;
    // Inset the inner edge of the saddle to retain wall thickness on bends.
    for(const [col,dy] of rim) {
      const at=3*((2*(row+dy)+1)*sides+(col+sides)%sides);
      new THREE.Vector3().fromArray(pos,at).addScaledVector(along,-dy*4*scale).toArray(pos,at);
    }
    const root=pos.length/3;
    const reach=40*scale, seatDistance=reach-3*scale, station=length*row/steps;
    for(const [depth,r] of [[24,18],[29,17],[34,17],[36,18.5],[40,18.5]]) {
      const d=depth*scale;
      const base=pos.length/3;
      for(const radius of [r*scale,14*scale]) for(let j=0;j<sides;j++) {
        const a=tau*(j-5)/sides;
        const p=path[row].clone().addScaledVector(axis,d)
          .addScaledVector(across,radius*Math.cos(a)).addScaledVector(along,radius*Math.sin(a));
        pos.push(p.x,p.y,p.z);
        travel.push(reverse?length-station-d:tap?.inlet?station-d:station+d);
      }
      if(base!==root) {
        bridge(base-2*sides,base);
        bridge(base+sides,base-sides);
      }
    }
    for(const wall of [0,1]) {
      const loop=rim.map(([col,dy])=>(2*(row+dy)+wall)*sides+(col+sides)%sides);
      const start=root+wall*sides;
      for(let j=0;j<sides;j++) {
        const k=(j+1)%sides;
        const face=[loop[j],loop[k],start+k,loop[j],start+k,start+j];
        index.push(...(wall?face.reverse():face));
      }
    }
    bridge(pos.length/3-2*sides,pos.length/3-sides);
    const at=(d:number):WaterPoint=>path[row].clone().addScaledVector(axis,d).toArray();
    port={seat:at(seatDistance),lead:at(reach+14*scale),offset:length-station-seatDistance};
  }
  const g=new THREE.BufferGeometry().setIndex(index);
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("coolantTravelMm",new THREE.Float32BufferAttribute(travel,1));
  g.computeVertexNormals();
  return {geometry:g,length,port};
}

function frontPlumbing(spyder:boolean) {
  const pipes=new Map<string,{geometry:THREE.BufferGeometry;metal:boolean;length:number}>();
  const bleedSeat=(sign:number):WaterPoint=>[408*sign,384,1808];
  function run(id:string, path:WaterPoint[], r:number, reverse:boolean, metal=false, socket=r) {
    const sideHose=id.startsWith("tripo_part_5") || id.startsWith("tripo_part_7");
    const fine=r<6 || id.endsWith("rear32") || id.endsWith("takeoff33");
    const {geometry,length}=waterRun(path,r,reverse,fine?8:sideHose?13:20,undefined,socket);
    pipes.set(id,{geometry,metal,length});
  }
  function centreHose(id:string, path:WaterPoint[], socketRadius:number, reverse:boolean) {
    run(id,path,socketRadius*2/3,reverse,false,socketRadius);
  }
  // Common tunnel stations, rear to front (vehicle mm, +Z forward).
  const tunnel:WaterPoint[]=[
    [34,109,-28],[34,109,110],[47,110,260],[47,110,630],
    [47,112,804],[58,118,854],[92,126,887],[146,132,896],[272,132,896]
  ];
  let feedOffset=0,returnOffset=0,heaterTap=0;
  // PET 105-010 / 813-000. Share the tunnel cut plane with the front runs.
  // #31 travels towards the front; #32 returns from the front left.
  const end:WaterPoint=[tunnel[0][0],tunnel[0][1],tunnel[0][2]-.4], supplyRear:WaterPoint=[-end[0],end[1],end[2]];
  run("FrontWater981__rear31",[
    [-299,145,-643],[-299,145,-611],[-290,139,-582],[-258,124,-557],
    [-116,109,-464],[-66,109,-407],[-35,109,-319],[-34,109,-152],supplyRear
  ],20,false,false,19);
  run("FrontWater981__rear32",[
    end,[34,109,-145],[39,108,-326],[55,108,-413],[106,107,-513],
    [134,111,-573],[131,120,-634],[132,129,-666],[136,141,-686],[137,151,-690],[137,158.5,-690]
  ],20,false,false,19);
  // Continue the small front vent to the forward spigot of the expansion valve.
  run("FrontWater981__bleed35",[
    [end[0],end[1]+34,end[2]],[34,143,-174],[45,143,-333],[67,149,-410],
    [128,162,-485],[232,200,-535],[312,292,-563],[343,447,-570],
    [351,614,-588],[344,680,-625],[332,709,-704],[336,709,-859],
    [352,709,-880],[365.7,709,-880]
  ],4,false,false,5.2);

  // 813-000/1 continues 105-005/2 below the outboard intake duct.
  // Follow the right side of the crankcase into the tunnel. At the bulkhead
  // the long pipe and the short branch turn up together under the two hoses.
  const riser=(x:number):WaterPoint[]=>[[x,164,833],[x,195,855],[x,252,858],[x,308,858]];
  const hot=riser(-114),cold=riser(-78);
  run("FrontWater981__heater1",[
    [-364.4,421.86,-1302.9],[-403,408,-1293.25],[-445,382,-1270],[-477,346,-1223],
    [-488,316,-1150],[-488,304,-948],[-488,292,-753],[-471,259,-667],
    [-423,205,-595],[-314,166,-540],[-164,153,-486],[-110,151,-405],[-92,151,-217],
    [-92,151,49],[-92,151,487],[-92,151,701],[-108,152,796],...hot
  ],10.5,false,true,12.2);
  for(const [i,x] of [-114,-78].entries()){
    run("FrontWater981__heater5"+i,[
      [x,308.4,858],[x,347,858],[x,380,854],[x,403,841],[x,416,817],[x,418,785]
    ],13,i===1);
  }
  const leftSupply:WaterPoint=[591,422,1648], rightReturn:WaterPoint=[-369,100,1729];
  for(const sign of [-1,1]){
    const left=sign>0, side=left?"L":"R", suffix=left?"":"_R";
    const p=(x:number,y:number,z:number):WaterPoint=>[sign*x,y,z];
    const supplySeat=left?leftSupply:p(482,425,1620);
    const returnSeat=left?p(372,155,1715):rightReturn;
    const trunk=tunnel.map(([x,y,z])=>p(x,y,z));
    const bend=trunk[trunk.length-1], distributor=p(346,184,947);
    if(left)run("FrontWater981__return",trunk,18,true,true);
    else {
      const main=waterRun(trunk,18,false,15,{centre:[-47,111,693],direction:[0,1,0],inlet:true});
      pipes.set("FrontWater981__feed",{geometry:main.geometry,length:main.length,metal:true});
      const {seat,lead}=main.port!;
      const travel=main.geometry.getAttribute("coolantTravelMm");
      heaterTap=travel.getX(travel.count-1);
      const axis=new THREE.Vector3(...lead).sub(new THREE.Vector3(...seat)).normalize();
      const start=new THREE.Vector3(...seat).addScaledVector(axis,3*18/19+.4).toArray();
      run("FrontWater981__takeoff33",[start,lead,[-51,174,719],[-68,174,760],[-78,160,801],...cold],12.5,true);
    }
    run("FrontWater981__elbow"+side,[
      bend,p(302,132,896),p(330,141,902),p(345,156,923),p(346,177,933),distributor
    ],20,left);
    // 105-010: return #14 joins #27; feed #15 splits to #22. Neither
    // port belongs to the centre radiator hoses or to the side hoses.
    // The return meets #14 near the left lower outlet; #15 splits high on the right.
    const branchPath=[
      distributor,p(346,191,961),p(346,189,984),p(346,187,1018),
      p(354,190,1082),p(352,234,1150),p(346,264,1206),p(346,277,1279),
      p(346,287,1370),p(358,271,1415)
    ];
    if(left) branchPath.push(p(365,235,1450),p(369,215,1469),p(368,185,1540),
      p(367,152,1610),p(367,149,1670),returnSeat);
    else branchPath.push(p(376,266,1450),p(388,263,1473),p(419,286,1493),
      p(459,345,1517),p(468,391,1548),p(475,420,1590),supplySeat);
    const branch=waterRun(branchPath,19,left,16,left
      ? {centre:p(367,149,1670),direction:p(0,-1,0)}
      : {centre:p(468,391,1548),direction:p(-.35,-.75,.75)});
    pipes.set("FrontWater981__branch"+side,{geometry:branch.geometry,length:branch.length,metal:false});
    const {seat:tapSeat,lead,offset}=branch.port!;

    // 105-010 #21 and #26 pass between the luggage well and 105-017 #2.
    // PET 105-010: straight cross-pipes with offsets confined to the ends.
    // Keep the hose seats at full diameter and the return below the supply.
    if(left) {
      returnOffset=offset;
      const start=p(375,86,1740);
      run("FrontWater981__join27",[tapSeat,lead,p(370,77,1696),start],17,true);
      centreHose("FrontWater981__cross26",[
        start,p(383,109,1808),p(365,142,1871),p(317,145,1878),
        p(280,145,1878),p(-280,145,1878),p(-320,145,1878),
        p(-361,121,1867),p(-364,85,1804),p(-362,71,1745),rightReturn
      ],15.6,true);
    } else {
      feedOffset=offset;
      const start=p(443,313,1618);
      run("FrontWater981__join22",[tapSeat,lead,p(449,339,1601),start],17,false);
      centreHose("FrontWater981__cross21",[
        start,p(434,286,1636),p(401,251,1671),p(356,194,1750),p(364,175,1821),
        p(359,182,1876),p(309,200,1878),p(265,200,1878),
        p(-265,200,1878),p(-297,200,1878),p(-339,270,1893),
        p(-389,380,1875),p(-441,442,1797),p(-518,427,1686),leftSupply
      ],15.6,false);
    }
    // WM 197019: #9 supplies the upper elbow; #8 drains back from
    // the opposite lower tank. Both hoses have exactly two ends.
    const fit=sideFit(sign);
    const local=(x:number,y:number,z:number):WaterPoint=>new THREE.Vector3(sign*x,y,z)
      .applyAxisAngle(up,fit.yaw).addScaledVector(fit.center,1000).toArray();
    run("tripo_part_5"+suffix,[
      supplySeat,...(left?[]:[p(487,427,1635),p(502,428,1656),local(-21,174,-83)]),
      local(...inlet.at(63)),local(...inlet.at(32))
    ],18,false);
    run("tripo_part_7"+suffix,[
      returnSeat,...(left?[]:[p(378,135,1718),p(383,150,1728)]),
      local(...outlet.at(64)),local(...outlet.at(32))
    ],18,true);
    // Leave the upper ports together, then follow the centre hoses inboard.
    run("FrontWater981__vent"+side,[
      local(...breather.at(16)),local(...breather.at(49)),local(-25,172,-53),
      p(491,424,1762),p(448,420,1777),p(418,405,1789),bleedSeat(sign)
    ],5,false);
    // 105-017: #6 from the right tank to centre, #7 from centre to left.
    // Only these two hoses follow the centre radiator's visibility.
    const seat=middleBearing(sign,spyder);
    const start=Math.abs(seat.x)*1000+12, z0=seat.upperZ*1000, h=seat.upperY*1000;
    centreHose(left?"tripo_part_4":"tripo_part_3_017",[
      p(start,h,z0),p(start+33,h,z0),p(342,278,1930),
      p(372,211,1861),local(...centreSeat.at(55)),local(...centreSeat.at(22))
    ],18,!left);
  }
  // Run #28 parallel to #21 behind the centre carrier, even without the
  // optional centre core. #11 leaves its own branch, not a coolant hose.
  const bleed=waterRun([
    bleedSeat(-1),[-392,352,1840],[-352,304,1888],[-313,266,1895],
    [-268,231,1880],[-230,231,1880],[230,231,1880],[263,231,1880],
    [302,270,1901],[340,301,1913],[368,304,1912],[392,328,1864],
    [400,352,1840],bleedSeat(1)
  ],4,false,8,{centre:[400,352,1840],direction:[-.3,-1,-1]});
  pipes.set("FrontWater981__bleed28",{geometry:bleed.geometry,metal:false,length:bleed.length});
  const {seat,lead}=bleed.port!;
  // #11 follows the left return (#14, elbow, #2) into the centre tunnel.
  // Offset its centreline 34 mm above the return through the tunnel.
  run("FrontWater981__bleed11",[
    seat,lead,[371,284,1820],[367,240,1810],[374,198,1740],
    [379,181,1670],[381,184,1610],[385,216,1540],[389,246,1469],
    [387,278,1430],[369,310,1370],[365,305,1279],[365,292,1206],
    [373,260,1150],[373,217,1082],[354,222,1018],[337,223,965],
    [311,187,929],[292,166,909],
    ...tunnel.slice().reverse().map(([x,y,z]):WaterPoint=>[x,y+34,z])
  ],4,false);
  // Anchor the travel coordinate at the two main distributors and keep
  // the phase continuous across the individual pipe / elbow / hose seams.
  function chain(names:string[],distance=0) {
    for (const name of names) {
      const a=pipes.get(name)!.geometry.getAttribute("coolantTravelMm");
      const length=pipes.get(name)!.length;
      for(let i=0;i<a.count;i++) a.setX(i,distance+a.getX(i));
      distance+=length;
    }
    return distance;
  }
  // Carry distance over the detachable seams on the shared 144 mm clock.
  const feedStart=chain(["FrontWater981__rear31"]);
  const feedEnd=chain(["FrontWater981__feed","FrontWater981__elbowR","FrontWater981__branchR"],feedStart);
  chain(["tripo_part_5_R"],feedEnd);
  chain(["FrontWater981__join22","FrontWater981__cross21","tripo_part_5"],feedEnd-feedOffset);
  // Start with the longer return path. Negative stations are reserved
  // by the shared shader for dry surfaces.
  const crossEnd=chain(["tripo_part_7_R","FrontWater981__cross26","FrontWater981__join27"]);
  const returnStart=crossEnd-returnOffset;
  chain(["tripo_part_7"],returnStart-pipes.get("tripo_part_7")!.length);
  chain(["FrontWater981__branchL","FrontWater981__elbowL","FrontWater981__return","FrontWater981__rear32"],returnStart);
  chain(["FrontWater981__heater1","FrontWater981__heater50"]);
  const warmReturn=["FrontWater981__heater51","FrontWater981__takeoff33"];
  const phase=feedStart+heaterTap-warmReturn.reduce((sum,k)=>sum+pipes.get(k)!.length,0);
  chain(warmReturn,THREE.MathUtils.euclideanModulo(phase,144));
  // PET supports are moulded saddles and stamped feet, not separate clamps.
  // Locate their bores on the actual sampled sweeps (also after a route edit).
  function frame(key:string, near:WaterPoint) {
    const pos=pipes.get("FrontWater981__"+key)!.geometry.getAttribute("position");
    const centre=(i:number)=>{
      const p=new THREE.Vector3();
      for(let j=0;j<12;j++)p.add(new THREE.Vector3().fromBufferAttribute(pos,24*i+j));
      return p.divideScalar(12);
    };
    const aim=new THREE.Vector3(...near);
    let best=Infinity,row=1;
    for(let i=1;i<Math.floor(pos.count/24)-1;i++){
      const d=centre(i).distanceToSquared(aim);
      if(d<best){best=d;row=i;}
    }
    const axis=centre(row+1).sub(centre(row-1)).normalize();
    const u=new THREE.Vector3().crossVectors(Math.abs(axis.y)>.9?new THREE.Vector3(0,0,-1):new THREE.Vector3(0,1,0),axis).normalize();
    return new THREE.Matrix4().makeBasis(u,axis.clone().cross(u),axis).setPosition(centre(row));
  }
  function solid(key:string,pieces:THREE.BufferGeometry[],metal=false){
    const g=mergeGeometries(pieces.map(p=>{
      const flat=p.index?p.toNonIndexed():p;
      flat.deleteAttribute("uv");
      return flat;
    }));
    pipes.set("FrontWater981__"+key,{geometry:g,metal,length:0});
  }
  function saddle(key:string,near:WaterPoint,r:number,depth:number,foot:number){
    const m=frame(key,near),s=new THREE.Shape(),a=r+.65,b=a+3.2;
    s.absarc(0,0,b,2.48,6.95,false);
    s.absarc(0,0,a,6.95,2.48,true);
    s.closePath();
    const body=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:10}).translate(0,0,-depth/2);
    const tab=new THREE.Shape(),w=foot/2;
    tab.moveTo(-w,-b+.6);tab.lineTo(w,-b+.6);tab.lineTo(w,-b-3);tab.lineTo(-w,-b-3);tab.closePath();
    return [body,new THREE.ExtrudeGeometry(tab,{depth:depth+2,bevelEnabled:false}).translate(0,0,-depth/2-1)]
      .map(p=>p.applyMatrix4(m));
  }
  for(const [id,z,x] of [[7,544,47],[8,62,34]]){
    solid("carrier"+id,[...saddle("feed",[-x,110,z],18,15,46),...saddle("return",[x,110,z],18,15,46),
      new THREE.BoxGeometry(2*x,3,12).translate(0,86,z)]);
  }
  solid("carrier16",[75,252,407,568,717,806].flatMap(z=>saddle("bleed11",[47,144,z],4,7,15)));
  solid("carrier19",[
    ...saddle("cross21",[-362,176,1808],10.5,11,38),
    ...saddle("cross26",[305,145,1878],10.4,14,38)]);
  solid("heater2",[...saddle("heater1",[-114,263,858],10.5,11,38),
    ...saddle("takeoff33",[-78,263,858],12.5,11,38)]);
  solid("heater3",[-43,456].flatMap(z=>[
    ...saddle("heater1",[-92,151,z],10.5,13,34),
    ...saddle("heater1",[-92,151,z+38],10.5,13,34),
    new THREE.BoxGeometry(19,3,40).translate(-92,135.5,z+19)]));
  const gauge=frame("return",[47,110,338]);
  function boss(x:number,length:number,r:number,n:number){
    return new THREE.CylinderGeometry(r,r,length,n).rotateZ(Math.PI/2).translate(x,0,0).applyMatrix4(gauge);
  }
  solid("sensor12",[boss(21,6,9.5,16),boss(28,9,10,6),boss(35,6,7.5,16),
    new THREE.BoxGeometry(15,13,14).translate(44,0,0).applyMatrix4(gauge)],true);
  const centreEnd=chain(["tripo_part_3_017"]);
  chain(["tripo_part_4"],centreEnd+2*forkX);
  for(const name of frontVacuumLines) pipes.get(name)!.geometry.deleteAttribute("coolantTravelMm");
  return pipes;
}

function middleBushes(scene: THREE.Group, spyder: boolean) {
  for (const sign of [-1, 1]) {
    const { x, upperY, upperZ, lowerY, lowerZ } = middleBearing(sign, spyder);
    for (const upper of [false, true]) {
      const profile = upper
        ? [[0.019,-0.01], [0.026,-0.01], [0.027,-0.008], [0.027,-0.004], [0.025,-0.0035],
          [0.025,0.0035], [0.027,0.004], [0.027,0.008], [0.026,0.01], [0.019,0.01], [0.019,-0.01]]
        : [[0.006,-0.013], [0.012,-0.013], [0.013,-0.012], [0.013,-0.01], [0.012,-0.009],
          [0.012,-0.006], [0.013,-0.0055], [0.013,-0.0035], [0.006,-0.0035], [0.006,-0.013]];
      const geo = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r, h)), 48);
      const seat = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x242628, roughness: 0.86 }));
      const key = upper ? "middleUpper" : "middleLower";
      seat.userData.coolingKey = key;
      seat.userData.preserveGarageMaterial = true;
      seat.name = "Cooling981__" + key + (sign > 0 ? "L" : "R");
      seat.position.set(upper || spyder ? x : x + sign * 0.0075, upper ? upperY : lowerY, upper ? upperZ : lowerZ);
      seat.rotation.z = -sign * Math.PI / 2;
      scene.add(seat);
    }
  }
}

export function prepareCooling(scene: THREE.Group, version: FrontFit["version"]) {
  const spyder = version === "spyder";
  // Both PET editions specify one motor cover. Drop only the duplicate
  // created when the source module was mirrored for the opposite side.
  scene.getObjectByName("tripo_part_11_R")?.removeFromParent();
  const pipes=frontPlumbing(spyder);
  const left = sideFit(1), right = sideFit(-1);
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.parent) return;
    const match = /^tripo_part_(\d+(?:_017)?)(_R)?$/.exec(o.name);
    if (!match) return;
    const id = match[1];
    const install = (geometry: THREE.BufferGeometry, color: number, metalness: number) => {
      o.userData.coolingDatum = true;
      o.geometry.dispose();
      o.geometry = geometry.scale(0.001,0.001,0.001).applyMatrix4(o.matrixWorld.clone().invert());
      o.material = new THREE.MeshStandardMaterial({ color, metalness, vertexColors: geometry.hasAttribute("color"), roughness: 0.53, side: THREE.DoubleSide });
      o.userData.preserveGarageMaterial = true;
    };
    const pipe=pipes.get(o.name);
    if (pipe) {
      if (middle[id]) o.userData.coolingKey=middle[id];
      install(pipe.geometry,0x23272a,.03);
      pipes.delete(o.name);
      return;
    }
    if (middle[id]) {
      o.userData.coolingKey = middle[id];
      if (id === "12") install(radiatorCore(version), 0x657079, 0.56);
      if (id === "6") install(radiatorRim(version, true), 0x222629, 0.06);
      if (!spyder && id === "1_017") install(radiatorMount(), 0x282c30, 0.13);
      return;
    }
    const fit = match[2] ? right : left;
    if (paired[id] || id === "11") {
      o.userData.coolingKey = id === "11" ? "fanCap" : paired[id] + fit.side;
      const g = id === "0" ? sideRadiator(fit.sign) : id === "1" ? fanCarrier(fit.sign)
        : id === "2" ? rearGuide(fit.sign) : id === "3" ? coolingFan() : fanCap();
      const { x, y, z } = fit.center;
      const color = id === "0" ? 0x64717b : id === "1" ? 0x34393c : id === "11" ? 0x2b3035 : 0x202428;
      install(g.rotateY(fit.yaw).translate(x*1000,y*1000,z*1000), color, id === "0" ? 0.55 : 0.13);
      return;
    }
  });
  for (const [name,{geometry,metal}] of pipes) {
    const mat=new THREE.MeshStandardMaterial({color:metal?0x929ba0:0x23272a,
      roughness:metal ? .44 : .64,metalness:metal ? .65 : .03,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(geometry.scale(.001,.001,.001)
      .applyMatrix4(scene.matrixWorld.clone().invert()),mat);
    mesh.name=name;
    mesh.userData.preserveGarageMaterial=true;
    mesh.userData.coolingDatum=true;
    scene.add(mesh);
  }
  sideHardware(scene,left,spyder);
  sideHardware(scene,right,spyder);
  middleBushes(scene, spyder);
  intake(scene, left, version);
  intake(scene, right, version);
}
