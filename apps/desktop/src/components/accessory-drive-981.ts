import * as THREE from "three";
import { coolingParts, waterSeatZ } from "./engine-cooling-981";
import { intakeParts } from "./engine-intake-981";
import { lubricationParts, oilPanSeat } from "./engine-lubrication-981";

// PET 981 101-010; WM 137801, viewed from the accessory side.
// Track dimensions are fitted to this scan, not service specifications.
const trackZ = -681, halfBelt = 10, halfThickness = 2.35;
const tau = 2 * Math.PI;
type Wheel = { id: number; x: number; y: number; r: number; wrap: 1 | -1; back: number };
const wheels: Wheel[] = [
  { id: 10, x: -251, y: 496, r: 29, wrap: 1, back: -702 },
  { id: 14, x: -126.162, y: 483.119, r: 36.4, wrap: -1, back: -698 },
  { id: 11, x: 49, y: 496, r: 62.5, wrap: 1, back: -702 },
  { id: 12, x: -4, y: 297, r: 85.5, wrap: 1, back: -706 },
  { id: 19, x: -135, y: 343, r: 37.6, wrap: -1, back: -704 },
  { id: 13, x: -130, y: 180, r: 61.3, wrap: 1, back: -707 },
];
function part(id: number, target: string, name: string, oem: string, alternate = "") {
  return { target: "Engine981__" + target, pos: "101-010 · " + id, name, oem, alternate, successor: null, eur: undefined };
}
const engineParts = [...lubricationParts, ...coolingParts, ...intakeParts];
export const driveParts = [
  part(1, "belt1", "附件驱动皮带", "9A1.102.218.00"),
  part(2, "tensionLever2", "附件皮带张紧臂", "9A2.102.211.00", "与 19 号张紧辊、7 号防护罩盖配套。"),
  part(3, "hydraulicTensioner3", "附件皮带液压张紧器", "948.102.261.00"),
  part(6, "guideConsole6", "附件皮带导向辊支架", "9A1.102.030.01", "总成包含 14 号导向辊。"),
  part(7, "tensionCap7", "张紧辊防护罩盖", "948.102.839.00"),
  part(10, "alternatorPulley10", "发电机总成（含皮带轮）", "", "参见 902-005 · 5、6。A123：9A1.603.018.01；A122：9A1.603.016.00。按发动机型号选用。"),
  part(11, "compressorPulley11", "空调压缩机皮带轮", "", "参见 813-015，与压缩机配套。"),
  part(12, "crankPulley12", "曲轴减振皮带轮", "9A1.102.146.02", "参见 102-000 · 16。"),
  part(13, "pumpPulley13", "冷却液泵皮带轮", "9A1.106.248.00", "参见 105-000 · 5。"),
  part(14, "guideRoller14", "附件皮带导向辊", "", "不单独供应，随 6 号支架总成供货（PET：9A1.102.030.01）。"),
  part(16, "guideCap16", "附件皮带导向辊防护罩盖", "03G.145.291"),
  part(19, "tensionRoller19", "附件皮带张紧辊", "9A1.102.212.00"),
  ...engineParts,
];
const driveNames = new Set(driveParts.map(p => p.target));
export function isDrivePart(name: string) { return driveNames.has(name); }

// Signed radii yield the internal tangents at the two back-side rollers.
// Share the actual contact angles between the belt and each revolved tread.
const spans = wheels.map((a, i) => {
  const b = wheels[(i+1) % wheels.length];
  const ra = a.wrap * (a.r + halfThickness), rb = b.wrap * (b.r + halfThickness);
  const dx = b.x-a.x, dy = b.y-a.y, d = Math.hypot(dx,dy);
  const angle = Math.atan2(dy,dx) + Math.acos((ra-rb)/d);
  const nx = Math.cos(angle), ny = Math.sin(angle);
  return { angle, x: a.x + nx*ra, y: a.y + ny*ra, nx, ny, length: Math.sqrt(d*d - (ra-rb)**2) };
});
function arc(i: number) {
  const w = wheels[i], first = spans[(i+wheels.length-1)%wheels.length].angle;
  const sweep = ((first-spans[i].angle)*w.wrap + tau) % tau;
  const start = first + (w.wrap < 0 ? Math.PI : 0);
  const steps = Math.ceil(sweep * 20);
  return { start, sweep, steps, angle: (k: number) => start - w.wrap * sweep * k / steps };
}

// Local XYZ is car -Z,Y,X. Only the pulley working bands share a centre
// plane. Hub depths and the pump dome deliberately differ.
function point(x: number, y: number, z: number) {
  return new THREE.Vector3(-(trackZ+z+930)/900, (y-40)/900, (x+20)/900);
}

class Surface {
  vertices: number[] = [];
  indices: number[] = [];
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
    const n = this.vertices.length / 3;
    for (const p of [a,b,c,d]) this.vertices.push(p.x,p.y,p.z);
    this.indices.push(n,n+1,n+2, n,n+2,n+3);
  }
  build() {
    const g = new THREE.BufferGeometry().setIndex(this.indices);
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.vertices,3));
    g.computeVertexNormals();
    return g;
  }
}

function beltGeometry() {
  const mesh = new Surface(), sections: THREE.Vector3[][] = [];
  wheels.forEach((w,i) => {
    const a = arc(i);
    for (let k=0; k<=a.steps; k++) {
      const angle = a.angle(k), dx = Math.cos(angle), dy = Math.sin(angle);
      const at = (side: number, z: number) => {
        const r = w.r + halfThickness * (1 + w.wrap*side);
        return point(w.x+r*dx, w.y+r*dy, z);
      };
      sections.push([at(-1,-halfBelt),at(1,-halfBelt),at(1,halfBelt),at(-1,halfBelt)]);
    }
  });
  sections.forEach((a,i) => {
    const b = sections[(i+1)%sections.length];
    for (let j=0; j<4; j++) {
      const k = (j+1)%4;
      mesh.quad(a[j],a[k],b[k],b[j]);
    }
  });
  return mesh.build();
}

type Profile = [number, number][];
function revolve(mesh: Surface, i: number, profile: Profile) {
  const w = wheels[i], a = arc(i), free = Math.ceil((tau-a.sweep)*20);
  const angles = Array.from({ length: a.steps+free }, (_,k) => k<=a.steps ? a.angle(k)
    : a.angle(a.steps) - w.wrap*(tau-a.sweep)*(k-a.steps)/free);
  if (w.wrap > 0) angles.reverse();
  const rings = angles.map(angle => profile.map(([r,z]) =>
    point(w.x+r*Math.cos(angle),w.y+r*Math.sin(angle),z)));
  rings.forEach((row,k) => {
    const next = rings[(k+1)%rings.length];
    for (let j=0;j<row.length;j++) {
      const n = (j+1)%row.length;
      mesh.quad(row[j],next[j],next[n],row[n]);
    }
  });
}

// Radial stiffening webs stop short of the removable cap.
function webs(mesh: Surface,w: Wheel) {
  for (let j=0;j<36;j++) {
    const angle = j*tau/36, c = Math.cos(angle), s = Math.sin(angle);
    const ring = (r: number) => [[-.8,7],[.8,7],[.6,11.2],[.3,11.5],[-.3,11.5],[-.6,11.2]]
      .map(([t,z]) => point(w.x+r*c-t*s, w.y+r*s+t*c, z));
    const a = ring(23.6), b = ring(w.r-4.4);
    for (let k=0;k<6;k++) {
      const m = (k+1)%6;
      mesh.quad(a[k],a[m],b[m],b[k]);
    }
  }
}

// Pressed centre plates: open mounting bores, never model the fasteners.
function plate(mesh: Surface, w: Wheel, inner: number, outer: number, rear: number, front: number,
    holes: number, circle: number, radius: number) {
  const face = new THREE.Shape();
  face.absarc(0,0,outer,0,tau,false);
  face.holes.push(new THREE.Path().absarc(0,0,inner,0,tau,true));
  for (let i=0;i<holes;i++) {
    const a = tau*i/holes - Math.PI/2;
    face.holes.push(new THREE.Path().absarc(circle*Math.cos(a), circle*Math.sin(a), radius, 0,tau,true));
  }
  const plate = new THREE.ExtrudeGeometry(face,{
    depth: front-rear, curveSegments: 16, bevelThickness: .45, bevelSize: .45, bevelSegments: 2,
  });
  const attr = plate.getAttribute("position");
  for (let i=0; i<attr.count; i++) {
    const v = point(w.x+attr.getX(i),w.y+attr.getY(i),rear+attr.getZ(i));
    mesh.indices.push(mesh.vertices.length/3);
    mesh.vertices.push(v.x,v.y,v.z);
  }
  plate.dispose();
}

// PET 101-010 #10 -> 902-005 #5 (including #6). The pulley keeps its
// original vertices and selection key. Coordinates here are relative
// to its axle and belt plane, in fitted model mm, not service dimensions.
function alternatorBlank(x: number, y: number, z: number) {
  const w = wheels[0], u = x-w.x, v = y-w.y, h = z-trackZ;
  if (h < -134 || v < -83 || v > 82 || Math.abs(u) > 90) return false;
  const d2 = u*u + v*v;
  if (h > -18) return d2 < 44*44 || (h < -16 && d2 < 65*65) || (u>53 && u<82 && v < -31 && v > -64);
  if (h < -119 && u < -72) return false;
  if (h < -116 && u > 42 && u < 68 && v > -60 && v < -36) return true;
  if (v > -39 && d2 < 81*81) return true;
  if (d2 < (h < -110 ? 73*73 : 75*75)) return true;
  // Retain the fixed carrier between the two pairs of mounting ears.
  if (h > -95 && h < -46) return false;
  return (u < -33 && u > -70 && v > -79 && v < -35 && h > -115) ||
    (u > 46 && u < 85 && v < -25 && v > -66 && h > -121);
}

function alternatorHousing(mesh: Surface, w: Wheel) {
  // Axial sections share the same angular samples, including the
  // transitions between the rear cover, cooling ribs and front casting.
  const n = 192, step = tau/n;
  const polar = (i: number, r: number, z: number) =>
    point(w.x+r*Math.cos(i*step), w.y+r*Math.sin(i*step), z);
  const lugCenters = [123, 172], half = 5;
  function lug(k: number, rear: THREE.Vector3[], front: THREE.Vector3[], z0: number, z1: number) {
    const radial = 84, c = Math.cos(k*step), s = Math.sin(k*step);
    const at = (u: number, v: number, z: number) =>
      point(w.x+(radial+u)*c-v*s,w.y+(radial+u)*s+v*c,z);
    const perimeter = (base: THREE.Vector3[], z: number) => {
      const row = base.slice(k-half,k+half+1);
      for (let i=0; i<=20; i++) {
        const a = Math.PI*(.5-i/20);
        row.push(at(11.5*Math.cos(a),11.5*Math.sin(a),z));
      }
      return row;
    };
    const a = perimeter(rear,z0), b = perimeter(front,z1);
    // Project the boundary to a chamfered through bore. The inner edge of
    // each foot is shared with the barrel, rather than buried inside it.
    const bore = (r: number,z: number) => a.map(p => {
      const dx = p.z*900-20-w.x, dy = p.y*900+40-w.y;
      const t = Math.atan2(dy*c-dx*s,dx*c+dy*s-radial);
      return at(r*Math.cos(t),r*Math.sin(t),z);
    });
    const rings = [a,bore(5.3,z0),bore(4.5,z0+.8),bore(4.5,z1-.8),bore(5.3,z1),b];
    for (let i=0;i<a.length;i++) {
      const j = (i+1)%a.length;
      for (let q=1;q<rings.length;q++) {
        const p=rings[q-1],t=rings[q];
        mesh.quad(p[i],p[j],t[j],t[i]);
      }
      if (i>=half*2) mesh.quad(a[j],a[i],b[i],b[j]);
    }
  }

  let prev: THREE.Vector3[] = [];
  let lastZ = 0;
  function ring(r: number, z: number, dr=0, dz=0, pitch=8, feet=false) {
    const row = Array.from({length:n},(_,i) => {
      const offset = Math.min(i%pitch,pitch-i%pitch);
      const rib = offset===0 ? 1 : offset===1 ? .92 : 0;
      return polar(i,r+dr*rib,z+dz*rib);
    });
    if (feet) for (const k of lugCenters) lug(k,prev,row,lastZ,z);
    for (let i=0; i<prev.length; i++) {
      if (feet && lugCenters.some(k => i>=k-half && i<k+half)) continue;
      const j=(i+1)%n;
      mesh.quad(prev[i],prev[j],row[j],row[i]);
    }
    prev=row;
    lastZ=z;
  }
  function close(z: number, back: boolean) {
    const center = point(w.x,w.y,z);
    const start = mesh.vertices.length/3;
    for (const v of [center,...prev]) mesh.vertices.push(v.x,v.y,v.z);
    for (let i=0;i<n;i++) {
      const a=start+1+i, b=start+1+(i+1)%n;
      mesh.indices.push(start,back?b:a,back?a:b);
    }
  }
  ring(51,-130); close(-130,true);
  ring(54,-131); ring(59,-131); ring(63,-128); ring(64,-124);
  ring(64,-110); ring(66,-109); ring(70,-108);
  ring(70,-97,0,0,8,true);
  ring(61,-96,9); ring(61,-82,9); ring(70,-81);
  ring(72,-79); ring(72,-76); ring(70,-75);
  ring(69,-74,2,0,4); ring(69,-62,2,0,4);
  ring(70,-61); ring(72,-60); ring(72,-57); ring(70,-56);
  ring(60,-55,10); ring(60,-45,10); ring(70,-43.5);
  ring(70,-34,0,0,8,true);
  ring(57,-30,9,1); ring(53,-30,8,2);
  ring(51,-36,5,9); ring(46,-36,2,9);
  ring(44,-29,0,2); ring(41,-28,0,2);
  ring(39,-31,0,6,48); ring(27,-31,0,7,48);
  ring(23,-26); ring(21,-24); ring(19,-24);
  ring(18,-21.08); ring(9,-21.08); ring(8,-22); ring(8,-30);
  close(-30,false);
}

function wheelGeometry(i: number) {
  const w = wheels[i], r = w.r, mesh = new Surface();
  const back = w.back - trackZ;
  const profile: Profile = [[r-1,-13],[r,-12],[r,12],[r-1,13]];
  switch (w.id) {
    case 10:
      profile.push([r-3,13],[r-5,11],[r-7,1],[14,-4],[8,-4],[8,back],[20,back],[22,-13]);
      break;
    case 11:
      profile.push([58,13],[57,12],[56,9],[49,9],[48,10],[47,22],[44,27],[41,28],
        [39,28],[38,26],[17,26],[15,29],[11,30],[8,29],[8,back],[51,back],[54,-13]);
      break;
    case 12:
      profile.push([81,13],[80,12],[80,9],[78,8],[76,8],[74,6],[72,-9],[68,-14],
        [67,-16],[67,back+3.5],[76,back+3.5],[79,-13]);
      plate(mesh,w,32,67.5,back+3.5,-14,5,52,9);
      plate(mesh,w,12,33,back+3,-5,6,23.8,4.9);
      break;
    case 13:
      profile.push([54,13],[50,15],[41,25],[37,27],[35,26],[35,18],[49,9],[51,back],[54,-13]);
      plate(mesh,w,9,35.5,18,26.6,3,26.3,4.4);
      revolve(mesh,i,[[9,26],[13,26],[13,29],[9,29]]);
      break;
    default:
      profile.push([r-4,13],[r-5,12],[r-5,7.5],[24,7.5],[24,10],[23,11],
        [16,11],[14,10],[14,back+1.5],[20,back+1.5],[22,-13]);
      webs(mesh,w);
  }
  revolve(mesh,i,profile);
  if (w.id===10) alternatorHousing(mesh,w);
  return mesh.build();
}

// PET 101-010 #2, WM 137319 & 138255. Car-space millimetres fitted
// to the carrier pivot, damper eye and the installed #19 roller.
const armPivot = { x: -211.3, y: 351.3 };
const damperEye = { x: -192.85, y: 338.2 };
const tensionWheel = wheels.find(w => w.id === 19)!;

function leverBlank(x: number, y: number, z: number) {
  if (x < -231 || x > -110 || y < 315 || y > 375 || z < -725.5) return false;
  const pivot = (x-armPivot.x)**2 + (y-armPivot.y)**2;
  if (z < -722.75 && pivot > 13.2**2 && x < -205) return false;
  if (z < -724.2 && pivot > 13.2**2) return false;
  // The scan joins the damper to the arm. Keep the damper neck and eye
  // forward of the mating face, clear of the adjacent pivot shoulder.
  const ex = x-damperEye.x, ey = y-damperEye.y;
  if (z > -705.5 && ((ex*ex + ey*ey < 10.1**2) ||
      (ey<0 && ex > -10.1 && ex < 10.1))) return false;
  if (y > 344) return y < 374 && x < -115;
  if (y < 332 && z > -706 && x < -179) return false;
  const dx = x - Math.max(armPivot.x, Math.min(tensionWheel.x,x));
  const dy = y - (armPivot.y - (x-armPivot.x)*.11);
  return dx*dx + dy*dy < 27.7**2 || (x > -209 && x < -151 && y > 317);
}

function tensionLever() {
  const mesh = new Surface();
  const outline = new THREE.Shape();
  outline.moveTo(-211,370.5);
  outline.bezierCurveTo(-235,369,-235,341,-217,334);
  outline.lineTo(-202,324);
  outline.quadraticCurveTo(-194,319,-185,323);
  outline.bezierCurveTo(-169,330,-154,318,-135,320);
  outline.bezierCurveTo(-104,320,-104,364,-134,366);
  outline.quadraticCurveTo(-167,371,-211,370.5);
  const contour = outline.getPoints(12);
  contour.pop(); // duplicate closing point
  type Ring = THREE.Vector2[];
  const rim = (sx: number, sy: number) => contour.map(p =>
    new THREE.Vector2(-172 + (p.x+172)*sx, 345 + (p.y-345)*sy));
  const xyz = (p: THREE.Vector2, z: number) => point(p.x,p.y,z-trackZ);
  function band(a: Ring, az: number, b: Ring, bz: number) {
    for (let i=0; i<a.length; i++) {
      const j=(i+1)%a.length;
      mesh.quad(xyz(a[i],az),xyz(a[j],az),xyz(b[j],bz),xyz(b[i],bz));
    }
  }
  const rear = rim(.988,.97), lip = rim(.987,.968), inset = rim(.948,.875);
  band(rear,-721.8,contour,-721);
  band(contour,-721,contour,-708.9);
  band(contour,-708.9,lip,-708.1);
  band(lip,-708.1,rim(.958,.90),-708.1);
  band(rim(.958,.90),-708.1,inset,-713.5);

  // Each journal has a continuous through bore, turned shoulder and
  // chamfers. The relief opening is separate from the three mating axes.
  const openings: Ring[] = [];
  function journal(at: {x:number; y:number}, pad: number, bore: number, front: number, back: number) {
    const ring = (r:number) => Array.from({length:48},(_,i) => {
      const t = i*tau/48;
      return new THREE.Vector2(at.x+r*Math.cos(t),at.y+r*Math.sin(t));
    });
    const foot=ring(pad), shoulder=ring(pad-.7), entry=ring(bore+.45), hole=ring(bore);
    const rearLand=at===armPivot ? ring(9.7) : shoulder;
    openings.push(foot);
    band(foot,-713.5,shoulder,front-.55);
    band(shoulder,front-.55,ring(pad-1.3),front);
    band(ring(pad-1.3),front,entry,front);
    band(entry,front,hole,front-.45);
    band(hole,front-.45,hole,back+.45);
    band(hole,back+.45,entry,back);
    band(entry,back,rearLand,back);
    if (at===armPivot) {
      band(rearLand,back,rearLand,-723.2);
      band(rearLand,-723.2,foot,-721.8);
    } else band(rearLand,back,foot,-721.8);
  }
  journal(armPivot,11.8,4.4,-694.6,-728.8);
  journal(damperEye,9.4,4.35,-712.15,-723.3);
  journal(tensionWheel,18.6,5.2,tensionWheel.back+1.45,-723);
  journal({x:-166.1,y:357.2},7.9,5.85,-712.6,-722.4);

  function face(boundary: Ring, z: number, reverse: boolean) {
    const triangles=THREE.ShapeUtils.triangulateShape(boundary,openings);
    const points=boundary.concat(...openings);
    for (const triangle of triangles) {
      if (reverse) triangle.reverse();
      for (const index of triangle) {
        const p=xyz(points[index],z);
        mesh.indices.push(mesh.vertices.length/3);
        mesh.vertices.push(p.x,p.y,p.z);
      }
    }
  }
  face(inset,-713.5,false);
  face(rear,-721.8,true);
  return mesh.build();
}

// PET 101-010 #3, WM 137319. The lower seat is fitted to the scan;
// the upper bore shares the lever's axis. Distances here are model mm.
const lowerEye = { x: -203.55, y: 239.0 };
const damperLength = Math.hypot(damperEye.x - lowerEye.x, damperEye.y - lowerEye.y);
const ux = (damperEye.x - lowerEye.x) / damperLength;
const uy = (damperEye.y - lowerEye.y) / damperLength;

function damperBlank(x: number, y: number, z: number) {
  if (x < -232 || x > -162 || y < 222 || y > 351 || z < -724) return false;
  const dx = x - lowerEye.x, dy = y - lowerEye.y;
  const s = ux*dx + uy*dy, q = uy*dx - ux*dy;
  if (s > 80) return z > -713 && Math.abs(q) < 23;
  if (s < 13) return z > -714 && s > -15 && Math.abs(q) < 16.8;
  if (s < 26) return Math.abs(q) < 18.8 && z > -721.5;
  return q > -24 && q < 28 && z > -724;
}

function hydraulicTensioner() {
  const mesh = new Surface(), n = 48;
  const at = (s: number, q: number, h: number) => point(
    lowerEye.x + ux*s + uy*q, lowerEye.y + uy*s - ux*q, -701.05 + h - trackZ);
  function join(a: THREE.Vector3[], b: THREE.Vector3[]) {
    for (let i=0; i<a.length; i++) {
      const j = (i+1) % a.length;
      mesh.quad(a[i], b[i], b[j], a[j]);
    }
  }

  // Build each eye from its machined bore out to a rounded lug. Its
  // rectangular end loop transitions directly into the barrel or rod.
  function eye(top: boolean) {
    const r = top ? 9.7 : 10.4, half = top ? 5.95 : 7.3, neck = 11.5;
    const local = (s: number, q: number, h: number) =>
      top ? at(damperLength-s, -q, h) : at(s,q,h);
    const edge = (i: number) => Math.tan((i-6)*Math.PI/24);
    const profile: [number,number][] = [];
    for (let i=0; i<6; i++) profile.push([-r,neck*(1-i/6)]);
    for (let i=0; i<24; i++) profile.push([-r*Math.cos(i*Math.PI/24),-r*Math.sin(i*Math.PI/24)]);
    for (let i=0; i<6; i++) profile.push([r,neck*i/6]);
    for (let i=0; i<12; i++) profile.push([-r*edge(i),neck]);
    const pad = (h: number, radius?: number) => profile.map(([q,s]) => {
      const k = radius === undefined ? 1 : radius / Math.hypot(q,s);
      return local(s*k,q*k,h);
    });
    // Raised seating faces, then a chamfer into the open M8 clearance bore.
    const face = (height: number) => {
      const h = Math.sign(height)*half;
      return [pad(h), pad(h,8.2), pad(height,7.55), pad(height,4.85),
        pad(height-Math.sign(height)*.5,4.35)];
    };
    const rings = [...face(top ? -10.95 : -11.3).reverse(), ...face(top ? 8.9 : 8.4)];
    for (let i=0; i<rings.length; i++) {
      if (i!==4) join(rings[(i+1)%rings.length],rings[i]);
    }
    const wall = Array.from({length:13},(_,i)=>pad(half*edge(i)));
    for (let i=0; i<12; i++) {
      for (let j=0; j<36; j++) {
        mesh.quad(wall[i][j],wall[i][j+1],wall[i+1][j+1],wall[i+1][j]);
      }
    }
    const ring: THREE.Vector3[] = [];
    for (let i=0; i<12; i++) ring.push(wall[i][36]);
    for (let i=0; i<12; i++) ring.push(wall[12][36+i]);
    for (let i=0; i<12; i++) ring.push(wall[12-i][0]);
    for (let i=0; i<12; i++) ring.push(wall[0][(48-i)%48]);
    return top ? ring.map((_,i)=>ring[(36-i+n)%n]) : ring;
  }

  // Lower collar, tapered cylinder, rolled shoulder and exposed plunger.
  const profile: Profile = [
    [15,12.1], [20,12.1], [21,14.4], [23,15.9], [27,16.6],
    [52,18.2], [53,18.2], [53.5,17.6], [54.4,17.6], [55,18.9],
    [62,18.9], [64,18.2], [65.5,16.4], [66.2,13.2], [66.2,10.6],
    [67,10], [68.4,10], [69,9.3], [69,6.95], [70,6.2],
    [damperLength-17,6.2], [damperLength-16,6.6],
  ];
  let previous = eye(false);
  for (const [s,r] of profile) {
    const ring = Array.from({length:n}, (_,i) => {
      const t = tau*i/n - Math.PI/4;
      return at(s, r*Math.cos(t), r*Math.sin(t));
    });
    join(previous,ring);
    previous=ring;
  }
  join(previous,eye(true));
  return mesh.build();
}

function tensionCover() {
  const mesh = new Surface();
  revolve(mesh, wheels.findIndex(w => w.id===19),
    [[22,11.1],[23,11.1],[23,13],[21,14],[17,14],[16,16],[.01,16],[.01,11.1]]);
  return mesh.build();
}

const guideCenter = new THREE.Vector3(-.28999444, .49235444, -.11795778);
const guideAxis = new THREE.Vector3(-.998680, .051218, .003877);

// PET 101-010 #6 / WM 137719. Scan frame for cropping the old casting only,
// millimetres. Front pair on the carrier; smaller rear foot on the case.
// These are model clearances, not manufacturing dimensions.
const consoleFrame = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(-.06079789, -.31412242, .94743376),
  new THREE.Vector3(.96900070, .20913993, .13152237),
  new THREE.Vector3(-.23946035, .92606025, .29166958),
).setPosition(-225, 459, -127);
const scanFeet = [
  { u: -.5, v: 2.5, pad: 7.7, bore: 4.4 },
  { u: 98.6, v: 2.4, pad: 8.4, bore: 4.4 },
  { u: 102.5, v: 67.8, pad: 7.4, bore: 3.4 },
];

// Local X is vehicle X, local Y is rearward (-Z), local Z is up.
// Retain the fitted XZ hole centres, not the scan's tilted mounting face.
const horizontalConsole = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
).copyPosition(consoleFrame);
const consoleFeet = scanFeet.map(({u,v,pad,bore}) => {
  const center = new THREE.Vector3(u,v,0).applyMatrix4(consoleFrame);
  const local = center.applyMatrix4(horizontalConsole.clone().invert());
  return { u: local.x, v: local.y, pad, bore };
});

// Replace the fused upper skin only inside the casting. Remove its lower
// roller seat separately to keep the original cut boundary. Keep the belt, nearby ribs and case outside it.
function consoleRegion(u: number, v: number, h: number) {
  if (u < -10 || u > 112 || v < -18 || v > 77 || h < -38 || h > 6.4) return 0;
  for (const { u: a, v: b, pad } of scanFeet) {
    if (h > -15 && (u-a)**2 + (v-b)**2 < (pad-.4)**2) return 1;
  }
  if (h > -8 && h < 5.1 && v > .2 && u > 0 && u < 104 + .054*v &&
      v < Math.max(8.2, u - 30) && v < 68) return 1;
  if (u < 52 && u > -6 && v < 9 && h < 4.8 && v > .24*h - 6 && h > -32) return 4;
  return 0;
}

function consoleCasting() {
  // A bored seat on the guide axis replaces the torn, tilted scan fragment.
  const seat = new Surface();
  revolve(seat, 1, [[6,-30],[12,-30],[13,-29],[13,-17],[16.8,-16.3],
    [16.8,-15.62],[6.4,-15.62],[6,-16]]);
  const guide = seat.build();
  const points = Array.from(guide.getAttribute("position").array);
  const shading = Array.from(guide.getAttribute("normal").array);
  const faces = seat.indices.slice();
  guide.dispose();
  function cast(shape: THREE.Shape, base: number, top: number, bevel: number) {
    const part = new THREE.ExtrudeGeometry(shape, {
      depth: top - base, curveSegments: 16, bevelSegments: 2,
      bevelThickness: bevel, bevelSize: bevel,
    });
    part.translate(0, 0, base).applyMatrix4(horizontalConsole);
    const { position, normal } = part.attributes;
    for (let i = 0; i < position.count; i++) {
      faces.push(points.length / 3);
      points.push(position.getX(i)/900, position.getY(i)/900, position.getZ(i)/900);
      shading.push(normal.getX(i), normal.getY(i), normal.getZ(i));
    }
    part.dispose();
  }
  const web = new THREE.Shape();
  web.moveTo(-1, -4.4);
  web.lineTo(9, -1.2);
  web.lineTo(51, -3.7);
  web.lineTo(89, -9.9);
  web.lineTo(99, -10.1);
  web.lineTo(112, 61.3);
  web.lineTo(103.5, 65.4);
  web.lineTo(38, 7.6);
  web.lineTo(1.2, 8.8);
  web.lineTo(-6.2, 6.2);
  web.lineTo(-6.5, -.4);
  web.closePath();
  for (const { u, v, pad, bore } of consoleFeet) {
    web.holes.push(new THREE.Path().absarc(u, v, bore + .9, 0, Math.PI*2, true));
    const boss = new THREE.Shape();
    boss.absarc(u, v, pad, 0, Math.PI*2, false);
    boss.holes.push(new THREE.Path().absarc(u, v, bore + .3, 0, Math.PI*2, true));
    // Different drop lengths meet the three original supports below the level web.
    const bottom = u < 10 ? -30.1 : v < 10 ? -25.25 : -15.65;
    cast(boss, bottom, 6.6, .3);
  }
  cast(web, -8.2, 2.6, .45);
  // Raised front, diagonal and return ribs; the three bores remain open.
  function rib(x: number, y: number, a: number, b: number) {
    const scale = 1.5 / Math.hypot(a-x, b-y), dx = (b-y)*scale, dy = (x-a)*scale;
    const strip = new THREE.Shape();
    strip.moveTo(x+dx, y+dy); strip.lineTo(a+dx, b+dy);
    strip.lineTo(a-dx, b-dy); strip.lineTo(x-dx, y-dy); strip.closePath();
    cast(strip, 2.1, 5.5, .35);
  }
  rib(6.5, 2.1, 86.4, -3.2);
  rib(33.6, 1.4, 101.6, 55.6);
  rib(97.8, 1.8, 108.6, 53.4);
  const geometry = new THREE.BufferGeometry().setIndex(faces);
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute("normal",new THREE.Float32BufferAttribute(shading,3));
  return geometry;
}

// Restrict the cut to the working faces and the six runs on this scan.
// The old belt wanders in depth, particularly at the lower two spans.
function oldDrive(x: number, y: number, z: number) {
  for (let i=0; i<wheels.length; i++) {
    const w=wheels[i], run=spans[i];
    const reach = w.r + (w.id===12 ? 6 : 8);
    if (z>(w.id===12 && x>78 ? -701 : w.back) && (x-w.x)**2 + (y-w.y)**2 < reach*reach) return true;
    const dx=x-run.x, dy=y-run.y, t=dx*run.ny-dy*run.nx;
    if (t < -6 || t > run.length+6) continue;
    if (Math.abs(dx*run.nx+dy*run.ny) >= runWidth[i]) continue;
    // Behind the compressor span, the carrier crosses just behind the belt.
    if (i===2 && y>383 && y<451) return z > -694.1;
    if (i===2 && y<319 && x>79) return z > -701;
    if (i===5 && y>370) return z > -703;
    if (z > runBack[i]) return true;
  }
  return false;
}
const runBack = [-698,-696,-702,-707,-706,-709];
const runWidth = [10,11,11,13,12,10];

type DrivePiece = { target: string; geometry: THREE.BufferGeometry; color: number; metalness: number; roughness: number };
const splits = new WeakMap<THREE.BufferGeometry, { block: THREE.BufferGeometry; parts: DrivePiece[] }>();

function splitDrive(source: THREE.BufferGeometry) {
  const cached = splits.get(source);
  if (cached) return cached;
  const pos = source.getAttribute("position"), normals = source.getAttribute("normal");
  const index = source.index, bounds = source.boundingBox;
  if (pos?.count !== 3209329 || normals?.count !== pos.count || index?.count !== 19257222 || !bounds ||
      bounds.min.distanceTo(new THREE.Vector3(-.312183, .065386, -.492264)) > 1e-5 ||
      bounds.max.distanceTo(new THREE.Vector3(.252352, .595560, .517337)) > 1e-5) return;

  const toSeat = consoleFrame.clone().invert(), local = new THREE.Vector3();
  const fitted = pos.clone();
  const cap = new Uint8Array(pos.count), remove = new Uint8Array(pos.count), seat = new Uint8Array(pos.count);
  for (let i=0; i<pos.count; i++) {
    const z = -930 - 900*pos.getX(i);
    const x = 900*pos.getZ(i) - 20, y = 900*pos.getY(i) + 40;
    // Level the scanned underside only at the 104-002 flange. Fade the
    // correction into the surrounding casting, not the nearby pump seats.
    if (y < 280 && z < -842) {
      const edge = Math.max(Math.abs(x-oilPanSeat.x)-176, Math.abs(z-oilPanSeat.z)-134, 0);
      if (edge < 16) {
        // The negative-X pocket sits deeper than the rest of the scan.
        const ceiling = 228 + 52*THREE.MathUtils.clamp((-x-36)/30,0,1);
        const weight = (1-edge/16)*THREE.MathUtils.clamp((ceiling-y)/35,0,1);
        const plane = oilPanSeat.y + .12 + (y-oilPanSeat.y)*.003;
        fitted.setY(i,(y + (plane-y)*weight - 40)/900);
      }
    }
    if (z < -872) continue;
    const back = waterSeatZ(x,y,z);
    if (back!==z) fitted.setX(i,-(back+930)/900);
    if (y<150 && x>= -105 && x<172 && z> -805 && z< -724) {
      const floor = x<93 ? 110 : 141;
      if (y<floor) fitted.setY(i,(floor-40+(y-floor)*.02)/900);
    }
    if (y<134 && ((x> -189 && x< -112 && back< -796) ||
        (x> -356 && x< -257 && back< -695))) {
      fitted.setY(i,(134-40+(y-134)*.02)/900);
    }
    if (z < -815) continue;
    if (y>412 && x < -160 && alternatorBlank(x,y,z)) { remove[i]=1; continue; }
    if (z < -790 || y<105 || x < -301 || x>130) continue;
    if ((z > -710 && oldDrive(x,y,z)) || leverBlank(x,y,z) || damperBlank(x,y,z)) remove[i] = 1;
    if (x < -170 || x > -15 || y < 421) continue;
    local.fromBufferAttribute(pos,i).multiplyScalar(900).applyMatrix4(toSeat);
    const region = consoleRegion(local.x,local.y,local.z);
    if (region===1) remove[i]=1;
    // Clear the old sloping lip behind the roller, not the roller or belt.
    if (region===4 || (x > -132 && x < -109 && y > 490 && y < 499 &&
        z > -704 && z < -696)) seat[i]=1;
    const dx = (pos.getX(i)-guideCenter.x)*900, dy = (pos.getY(i)-guideCenter.y)*900, dz = (pos.getZ(i)-guideCenter.z)*900;
    const h = guideAxis.x*dx + guideAxis.y*dy + guideAxis.z*dz;
    if (h > -4 && h < 2 && dx*dx + dy*dy + dz*dz - h*h < 26*26) cap[i]=1;
  }
  const ids=index.array, capFaces: number[]=[], cut: number[]=[];
  for (let i=0; i<ids.length; i+=3) {
    const a=ids[i], b=ids[i+1], c=ids[i+2];
    if (cap[a]+cap[b]+cap[c]>=2) capFaces.push(i);
    else if (remove[a]+remove[b]+remove[c]<2 && seat[a]+seat[b]+seat[c]<2) continue;
    cut.push(i);
  }
  if (capFaces.length!==3552) return;
  const keep = new Uint32Array(ids.length - 3*cut.length);
  let start=0, dst=0;
  for (const i of cut) {
    if (i>start) keep.set(ids.subarray(start,i),dst);
    dst+=i-start;
    start=i+3;
  }
  keep.set(ids.subarray(start),dst);
  const block = new THREE.BufferGeometry().setAttribute("position", fitted).setAttribute("normal", normals);
  block.setIndex(new THREE.BufferAttribute(keep,1));
  block.boundingBox = bounds.clone();
  block.boundingSphere = source.boundingSphere?.clone() ?? null;

  function extract(list: number[]) {
    const points: number[] = [], shading: number[] = [], faces: number[] = [];
    const remap = new Map<number,number>();
    for (const i of list) {
      for (let j=i; j<i+3; j++) {
        const id=ids[j];
        if (!remap.has(id)) {
          remap.set(id,remap.size);
          points.push(pos.getX(id),pos.getY(id),pos.getZ(id));
          shading.push(normals.getX(id),normals.getY(id),normals.getZ(id));
        }
        faces.push(remap.get(id)!);
      }
    }
    const g = new THREE.BufferGeometry().setIndex(faces);
    g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(shading,3));
    return g;
  }
  const cover=extract(capFaces);
  const rotation=new THREE.Quaternion().setFromUnitVectors(guideAxis.clone().normalize(), new THREE.Vector3(-1,0,0));
  const guide=wheels[1], center=point(guide.x,guide.y,16.1);
  cover.translate(-guideCenter.x,-guideCenter.y,-guideCenter.z).applyQuaternion(rotation).translate(center.x,center.y,center.z);

  const parts: DrivePiece[]=[];
  function add(id: number, geometry: THREE.BufferGeometry, color: number, metalness: number, roughness: number) {
    const target=driveParts.find(p=>p.pos==="101-010 · "+id)!.target;
    parts.push({target,geometry,color,metalness,roughness});
  }
  add(1,beltGeometry(),0x202126,0,.78);
  add(2,tensionLever(),0x999da1,.65,.47);
  add(3,hydraulicTensioner(),0x81878c,.65,.44);
  add(6,consoleCasting(),0x989b9d,.64,.53);
  add(7,tensionCover(),0x252629,0,.62);
  add(16,cover,0x252629,0,.62);
  wheels.forEach((w,i) => {
    const roller=w.wrap<0;
    add(w.id,wheelGeometry(i),roller ? 0x383a3c : w.id===10 ? 0x98999a : 0x525559,roller ? 0 : .68, roller ? .48 : .39);
  });
  for (const {target,geometry,color,metalness,roughness} of engineParts) {
    parts.push({target,geometry:geometry(),color,metalness,roughness});
  }
  const result={block,parts};
  splits.set(source,result);
  return result;
}

export function installAccessoryDrive(mesh: THREE.Mesh, source: THREE.BufferGeometry) {
  const parent=mesh.parent;
  if (!parent) return;
  const split=splitDrive(source);
  if (!split) return;
  const parts=split.parts.map(({target,geometry,color,metalness,roughness}) => {
    const part=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      color,metalness,roughness,side:THREE.DoubleSide,vertexColors:geometry.hasAttribute("color"),
    }));
    part.name=target;
    part.userData.preserveGarageMaterial=true;
    part.position.copy(mesh.position);
    part.quaternion.copy(mesh.quaternion);
    part.scale.copy(mesh.scale);
    part.layers.mask=mesh.layers.mask;
    parent.add(part);
    return part;
  });
  return { block: split.block, parts };
}
