import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type FrontFit, centreOutlet, cutAmbientPort, hornWall, loft, signedPower, intakeMouth, intakeSegments, spyderBearing, spyderDuct } from "./exterior-981";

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
  const delta = new THREE.Matrix4().makeTranslation(center.x, center.y, center.z)
    .multiply(new THREE.Matrix4().makeRotationY(yaw - (left ? 0.361 : -0.512)))
    .multiply(new THREE.Matrix4().makeTranslation(left ? -0.608 : 0.571, left ? -0.207 : -0.201, left ? -1.742 : -1.725));
  return { center, yaw, delta, sign, side: left ? "L" : "R" };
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

function sideRadiator(sign: number) {
  const parts = heatExchanger(276, 274, 45, 46);
  for (const s of [-1, 1]) {
    parts.push(...headerTank(s * 155, 292, 30, 47, 17),
      block(280, 9, 55, 0, s * 142, 0), block(10, 292, 55, s * 141, 0, 0));
    for (const x of [-113, 113]) {
      parts.push(turned([[0,0],[8,0],[8,4],[5,5],[5,14],[4,15],[0,15]], 32)
        .rotateX(-s * Math.PI / 2).translate(x, s * 146, 0));
    }
    const neck = turned([[13,0],[19,0],[19,10],[16,12],[16,25],[18,26],[18,29],[16,30],[16,34],[13,34],[13,0]]);
    parts.push(neck.rotateY(-sign * Math.PI / 2).translate(-sign * 162, s * 102, -1));
  }
  parts.push(turned([[3,0],[7,0],[7,7],[5,8],[5,19],[3,19],[3,0]], 32)
    .rotateY(-sign * Math.PI / 2).translate(-sign * 164, 130, -1));
  return radiatorFinish(solid(parts), 138);
}

function coolingFan() {
  const parts: THREE.BufferGeometry[] = [
    turned([[0,-42],[49,-42],[53,-43],[55,-47],[55,-74],[53,-76],[45,-76],[45,-109],[41,-112],[0,-112]]),
    turned([[50,-76],[54,-76],[54,-84],[45,-84],[45,-76],[50,-76]]),
    turned([[132,-44],[136,-44],[137,-46],[137,-75],[135,-77],[132,-77],[132,-44]], 144),
    turned([[136,-48],[138,-48],[138,-50],[136,-50],[136,-48]], 144),
  ];
  for (let i = 0; i < 9; i++) {
    const phase = i * tau / 9;
    parts.push(loft(22, 24, (u, a) => {
      const chord = Math.cos(a);
      const radius = 54.6 + 78 * u;
      const sweep = 0.49 * u - 0.43 * u * u;
      const theta = phase + sweep + chord * (0.245 - 0.083 * u);
      const z = -60 + (11 + 3 * u) * chord + 3.4 * (1 - chord * chord) + 1.1 * Math.sin(a);
      return [radius * Math.cos(theta), radius * Math.sin(theta), z];
    }));
  }
  for (let i = 0; i < 8; i++) {
    parts.push(turned([[2,-42],[4,-42],[4,-40],[2,-40],[2,-42]], 16)
      .translate(26, 0, 0).rotateZ(i * tau / 8));
  }
  for (let i = 0; i < 12; i++) {
    parts.push(block(2, 3.5, 14, 45.4, 0, -101).rotateZ(i * tau / 12));
  }
  return solid(parts);
}

function fanCap() {
  const parts: THREE.BufferGeometry[] = [
    turned([[49,-96],[54,-96],[54,-99],[52,-102],[51,-114],[49,-119],[44,-123],[35,-127],
      [22,-130],[9,-131],[0,-131],[0,-128],[21,-127],[34,-124],[43,-120],[47,-116],[49,-96]]),
  ];
  for (let i = 0; i < 4; i++) {
    const lug = new THREE.Shape();
    lug.moveTo(50,-8); lug.lineTo(59,-6); lug.absarc(59,0,6,-Math.PI / 2,Math.PI / 2,false);
    lug.lineTo(50,8); lug.closePath();
    const hole = new THREE.Path();
    hole.absarc(59,0,2.9,0,tau,true);
    lug.holes.push(hole);
    parts.push(new THREE.ExtrudeGeometry(lug,{ depth: 3, bevelEnabled: false, curveSegments: 12 })
      .translate(0,0,-99).rotateZ(i * Math.PI / 2 + 0.12));
  }
  for (const [radius,z] of [[17,-130.3],[24,-129.4],[31,-127.9],[38,-125.6],[45,-122.2]]) {
    parts.push(new THREE.TorusGeometry(radius, 1.35, 8, 40, 2.05).rotateZ(-0.4).translate(0,0,z));
  }
  return solid(parts);
}

function fanCarrier(sign: number) {
  const frame = new THREE.Shape();
  frame.moveTo(-158,-148); frame.lineTo(158,-148); frame.lineTo(158,140);
  frame.quadraticCurveTo(158,150,148,150); frame.lineTo(-148,150);
  frame.quadraticCurveTo(-158,150,-158,140); frame.closePath();
  const aperture = new THREE.Path();
  aperture.absarc(0,0,142,0,tau,true);
  frame.holes.push(aperture);
  const parts: THREE.BufferGeometry[] = [
    new THREE.ExtrudeGeometry(frame, { depth: 5, bevelEnabled: false, curveSegments: 72 }).translate(0,0,-92),
    turned([[142,-40],[146,-40],[146,-96],[142,-96],[142,-40]],144),
    turned([[48,-84],[54,-84],[61,-84],[61,-96],[54,-96],[49,-96],[48,-96],[48,-84]]),
  ];
  for (const s of [-1, 1]) {
    parts.push(block(5,295,59,s*155,0,-57), block(280,6,59,0,s*143,-57),
      block(22,18,5,s*150,-140,-93.5),block(10,292,5,s*141,0,-30));
    for (let j = 0; j < 7; j++) parts.push(block(3,9,22,s*(16+18*j),-143,-72));
  }
  for (let i = 0; i < 3; i++) {
    const a = tau * i / 3 + 0.79;
    parts.push(loft(16, 16, (u, angle) => {
      const r = 58 + u * 89, width = 5 + 6 * (1 - u) ** 5 + 4 * u ** 5;
      const theta = a + u * 0.29 + width * signedPower(Math.cos(angle),0.35) / r;
      return [r * Math.cos(theta), r * Math.sin(theta), -90 + 5.8 * signedPower(Math.sin(angle),0.3)];
    }));
    parts.push(turned([[4,-84],[9,-84],[9,-96],[4,-96],[4,-84]],32).translate(60,0,0).rotateZ(a+0.6));
  }
  const foot = new THREE.Shape();
  foot.moveTo(145,-80); foot.lineTo(198,-80); foot.lineTo(198,-50); foot.lineTo(145,-50); foot.closePath();
  const hole = new THREE.Path();
  hole.absarc(185,-65,6,0,tau,true);
  foot.holes.push(hole);
  parts.push(new THREE.ExtrudeGeometry(foot,{depth:5,bevelEnabled:false}).rotateX(Math.PI/2).translate(0,-141,0));
  return solid(parts).scale(sign,1,1);
}

function rearGuide(sign: number) {
  const parts: THREE.BufferGeometry[] = [turned([[142,-96],[146,-96],[146,-99],[142,-99],[142,-96]],144)];
  parts.push(loft(144, 16, (u, a) => {
    const theta = tau * u, c = Math.cos(theta), s = Math.sin(theta);
    const t = 0.5 - 0.5 * signedPower(Math.cos(a),0.38);
    const flare = THREE.MathUtils.smoothstep(-c,-0.8,0.45);
    const r = 144 - t * t * (7 + 18 * flare) + 1.7 * signedPower(Math.sin(a),0.4);
    return [r*c + 14*t*t, r*s, -99 - t * (12 + 35 * flare + 7 * Math.abs(s))];
  }, false));
  for (let i = 0; i < 5; i++) {
    const theta = tau * i / 5 + 0.4;
    parts.push(turned([[3,-96],[7,-96],[7,-100],[3,-100],[3,-96]],24).translate(148,0,0).rotateZ(theta));
  }
  return solid(parts).scale(sign,1,1);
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
  const z = upperZ + (upperY - 211) * middleTilt;
  return new THREE.Matrix4().makeTranslation(spyder ? -5 : 0, 211, z)
    .multiply(new THREE.Matrix4().makeRotationX(-Math.atan(middleTilt)));
}

function radiatorCore(version: FrontFit["version"]) {
  const spyder = version === "spyder";
  const half = spyder ? 202 : 190, depth = spyder ? 52 : 56;
  const pieces = heatExchanger(2 * half, 220, depth, spyder ? 42 : 38);
  for (const s of [-1, 1]) {
    pieces.push(...headerTank(s * (half + 20), 232, 36, depth - 5, 13),
      block(2 * half, 7, depth + 4, 0, 114 * s, 0), block(6, 232, depth + 4, s * (half + 3), 0, 0));
    for (const x of [-132,-124,124,132]) pieces.push(block(4, 2, depth + 4, x, 118 * s, 0));
  }
  pieces.push(radiatorRim(version, false));
  const body = solid(pieces).applyMatrix4(middlePlane(spyder));
  const assembly = [body];
  for (const sign of [-1, 1]) {
    const seat = middleBearing(sign, spyder), x = Math.abs(seat.x * 1000);
    const port = (profile: number[][], y: number, z: number) => new THREE.LatheGeometry(
      profile.map(([r, t]) => new THREE.Vector2(r, t)), 48).rotateZ(-sign * Math.PI / 2).translate(0, y * 1000, z * 1000);
    assembly.push(port([[15,x-41],[22,x-41],[22,x-17],[19,x-13],[19,x-10],[19,x+10],
      [18,x+11],[18,x+12],[15,x+12],[15,x-41]],seat.upperY,seat.upperZ));
    const lower = spyder
      ? [[6,x-41],[14,x-41],[14,x-13],[12,x-13],[6,x-13],[6,x-41]]
      : [[0,219],[10,219],[10,241],[6,242],[6,x-5.5],[6,x+4],[6,264],[5,265],[0,265]];
    assembly.push(port(lower,seat.lowerY,seat.lowerZ));
  }
  return radiatorFinish(solid(assembly), half, spyder ? -5 : 0);
}

function radiatorRim(version: FrontFit["version"], seal: boolean) {
  const spyder = version === "spyder", half = spyder ? 202 : 190;
  const count = spyder ? 240 : version === "boxster-sport" ? 96 : 192;
  const ring = Array.from({length:count}, (_,i) => {
    const nose = new THREE.Vector3(...centreOutlet(version, i)).multiplyScalar(1000);
    const u = nose.x / 190, v = (nose.y - 214) / 109;
    const scale = Math.max(Math.abs(u), Math.abs(v));
    return { nose, u:u/scale, v:v/scale };
  });
  const profile = seal
    ? [[0,0],[0,4],[0.08,5],[0.12,3],[0.85,2],[1,2],[1,-3],[0.9,-3],[0.12,-2],[0,0]]
    : [[-3,2],[0,2],[0,-3],[-3,-3],[-3,2]];
  const plane = middlePlane(spyder);
  return loft(profile.length - 1, count, (t, a) => {
    const [f, dr] = profile[Math.round(t * (profile.length - 1))];
    const { nose, u, v } = ring[Math.round(a * count / tau)];
    const rear = new THREE.Vector3((half + dr) * u, (114 + dr) * v, spyder ? 30 : 32);
    if (!seal) return rear.setZ(rear.z + f).toArray();
    return nose.clone().add(new THREE.Vector3(dr * u, dr * v, -middleTilt * dr * v))
      .lerp(rear.applyMatrix4(plane), f).toArray();
  }, false);
}

function radiatorMount() {
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const parts: THREE.BufferGeometry[] = [
    new RoundedBoxGeometry(2 * forkX, 203, 9, 2, 4).translate(0, 189, 1899),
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
      bar(5, 200, 18, sign * 221, 189, 1892),
      bar(13, 4, 104, x, 90, 1947),
      bar(6, 156, 5, x, 0, 0).rotateX(-Math.atan(39 / 152)).translate(0, 188, 1993.5));
    for (let i = 0; i < 7; i++) {
      parts.push(bar(32, 3, 28, sign * (forkX - 16), 121 + i * 24, 1913));
    }
  }
  return mergeGeometries(parts);
}

function routeHose(mesh: THREE.Mesh, spyder: boolean) {
  const inverse = mesh.matrixWorld.clone().invert();
  const position = mesh.geometry.getAttribute("position");
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const bend = THREE.MathUtils.smoothstep(Math.abs(point.x), 0.31, 0.46);
    point.x -= Math.sign(point.x) * 0.067 * bend * THREE.MathUtils.smoothstep(point.z, 1.77, 1.87);
    const sign = Math.sign(point.x);
    const weight = (1 - THREE.MathUtils.smoothstep(Math.abs(point.x), 0.286, 0.36)) *
      THREE.MathUtils.smoothstep(point.y, 0.21, 0.26);
    const seat = middleBearing(sign, spyder);
    point.x += weight * (seat.x + sign * 0.012 - (sign > 0 ? 0.249 : -0.267));
    point.y += weight * (seat.upperY - (sign > 0 ? 0.303 : 0.2965));
    point.z += weight * (seat.upperZ - (sign > 0 ? 1.9445 : 1.952));
    if (weight === 1) point.x = sign * Math.max(Math.abs(point.x), Math.abs(seat.x) + 0.013);
    point.applyMatrix4(inverse);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  const sign = mesh.userData.coolingKey === "middleHose6" ? -1 : 1;
  const seat = middleBearing(sign, spyder);
  const collar = turned([[15,12],[18,12],[21,13],[22,15],[22,19],[15,19],[15,12]],48)
    .rotateX(-Math.PI / 2).rotateZ(-sign * Math.PI / 2).scale(0.001,0.001,0.001)
    .translate(seat.x, seat.upperY, seat.upperZ).applyMatrix4(inverse);
  mesh.geometry = solid([mesh.geometry, collar]);
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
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
    if (middle[id]) {
      o.userData.coolingKey = middle[id];
      if (id === "12") install(radiatorCore(version), 0x657079, 0.56);
      if (id === "6") install(radiatorRim(version, true), 0x222629, 0.06);
      if (!spyder && id === "1_017") install(radiatorMount(), 0x282c30, 0.13);
      if (id === "3_017" || id === "4") routeHose(o, spyder);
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
    if (id !== "5" && id !== "7") return;
    const local = o.parent.matrixWorld.clone().invert().multiply(fit.delta).multiply(o.matrixWorld);
    local.decompose(o.position, o.quaternion, o.scale);
    o.updateMatrix();
  });
  middleBushes(scene, spyder);
  intake(scene, left, version);
  intake(scene, right, version);
}
