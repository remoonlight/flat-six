import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type FrontFit, hasStandardLampInternals, loft, projectorBulb, roundedPath } from "./exterior-981";
import * as THREE from "three";

export type LampRegion = `${"outer" | "main" | "lower" | "seal" | "mount" | "hood" | "beam" | "turn" | "high" | "flash" | "vent" | "project" | "ballast" | "level" | "servo" | "lead"}${"L" | "R"}`;
export type LampHit = LampRegion;
type Slice = [LampHit, number];

function revolve(profile: number[][]) {
  return new THREE.LatheGeometry(profile.map(([r,z]) => new THREE.Vector2(r,z)), 24).rotateX(Math.PI/2);
}

function lampBulb(high: boolean) {
  const profile = high ? [[0,-17],[7,-17],[8,-15],[8,-13],[13,-13],[13,-12],[8,-12],[7,-8],
    [6,-7],[6,21],[5.6,25],[4,28],[1.5,29],[1,31],[0,31]] :
    [[0,-15],[2,-15],[3,-14],[3.6,-13],[4.5,-12],[4.5,0],[3.5,1],[4.5,5],[4.5,17],[4,19],[2,21],[1,22],[0,22]];
  const bulb = revolve(profile);
  const contacts = [1,-1].map(sign => high ? new THREE.BoxGeometry(0.8,6.3,12).translate(sign*4,0,-22)
    : new THREE.CylinderGeometry(0.8,0.8,1.2,10).translate(0,4.7,-8).rotateZ(sign*Math.PI*5/12));
  const g = mergeGeometries([bulb,...contacts]);
  const pos = g.attributes.position, colors = new Float32Array(pos.count*3);
  const color = new THREE.Color();
  for (let i=0; i<pos.count; i++) {
    const z = pos.getZ(i);
    color.setHex(high ? z < -7 ? 0xa2a3a1 : z < 22 ? 0xbdd6df : 0x373638 :
      z > 0 ? 0xf78914 : z < -12 ? 0x343432 : 0xbab9b2).toArray(colors,i*3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors,3));
  return g.scale(0.001,0.001,0.001);
}

function casting() {
  const pieces: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, hex: number) {
    const part = g.index ? g.toNonIndexed() : g;
    const colors = new Float32Array(part.attributes.position.count*3), color = new THREE.Color(hex);
    for (let i=0; i<colors.length; i+=3) color.toArray(colors,i);
    part.setAttribute("color", new THREE.BufferAttribute(colors,3));
    pieces.push(part);
  }
  const finish = () => mergeGeometries(pieces).scale(0.001,0.001,0.001);
  function housing(w: number, h: number, depth: number, y: number, z: number, color: number) {
    const face = new THREE.Shape();
    roundedPath(face,0,0,w,h,Math.min(3,h/4));
    add(new THREE.ExtrudeGeometry(face, { depth, curveSegments: 3, bevelEnabled: false }).translate(0,y,z),color);
  }
  return { add, finish, housing };
}

function serviceUnits() {
  const motor = casting(), cable = casting(), dark = 0x2b3035;
  motor.add(revolve([[0,-17],[8,-17],[9,-16],[9,-14],[13,-14],[14,-13],[14,9],[15,9],[15,13],
    [12,13],[11,16],[7,16],[6,20],[0,20]]),0x61666a);
  motor.add(revolve([[0,20],[3.5,20],[3.5,24],[2.4,25],[2.4,36],[0,36]]),0xb4b5b1);
  motor.add(new THREE.SphereGeometry(3.7,16,10).translate(0,0,37),0x919494);
  for (let i=0;i<3;i++) {
    motor.add(new THREE.BoxGeometry(7,4,3).translate(0,15,11).rotateZ(i*2*Math.PI/3),dark);
    motor.add(new THREE.BoxGeometry(2,2,21).translate(0,14,-2).rotateZ(i*2*Math.PI/3),0x55595e);
  }
  motor.housing(13,9,18,-16,-13,dark);
  motor.housing(10,6,1,-16,-13.5,0x15181c);
  for (const x of [-3,0,3]) motor.add(new THREE.BoxGeometry(1,2,1).translate(x,-16,-14),0xa89c79);
  const servo = motor.finish().rotateX(-0.53);
  const path = [[24,0,0],[0,0,0],[-13,1,-6],[-20,7,-10],[-22,16,-7],[-22,22,3],[-25,24,11],[-29,26,16]];
  const curve = new THREE.CatmullRomCurve3(path.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  cable.add(new THREE.TubeGeometry(curve,36,3.2,10,false),0x294f71);
  function plug(w: number, h: number, depth: number) {
    const face = new THREE.Shape();
    roundedPath(face,0,0,w,h,1.5);
    return new THREE.ExtrudeGeometry(face,{depth,curveSegments:2,bevelEnabled:false}).translate(0,0,-depth/2);
  }
  cable.add(plug(19,9.4,12).translate(32.16,0,0),dark);
  cable.add(plug(14,2,6).translate(32.16,-5,0),0x33546c);
  for (const x of [29,32,35]) cable.add(new THREE.BoxGeometry(1,0.7,5).translate(x,-6,0),0x22262a);
  cable.add(revolve([[3.2,0],[3.6,0],[3.6,2],[4,2],[4,4],[4.4,4],[4.4,7]])
    .rotateY(Math.PI/2).translate(16.5,0,0),0x243342);
  for (const [width,height,depth,x] of [[18,10,10,0],[2,11,11,-6],[5,8,8,8]]) {
    cable.add(plug(width,height,depth).translate(x,0,0).rotateY(-0.39).rotateZ(-0.45).translate(-30,27,17),x < 0 ? 0x41474c : dark);
  }
  return [
    ["servo",servo,new THREE.Vector3(0.697,0.5652,1.610)],
    ["lead",cable.finish(),new THREE.Vector3(0.656,0.599,1.558)],
  ] as const;
}

function controlGeometry(profile: "level" | "DLS" | "D3S") {
  const { add, finish } = casting();
  const top = profile === "level", compact = profile === "DLS";
  const alloy = 0x798086, rim = 0x51565a, gasket = 0x292e33;
  function plate(w: number, h: number, z: number, depth: number, radius: number, tone: number, x = 0, y = 0) {
    const outline = new THREE.Shape();
    roundedPath(outline,x,y,w,h,radius);
    add(new THREE.ExtrudeGeometry(outline, { depth, curveSegments: 3, bevelEnabled: false }).translate(0,0,z),tone);
  }
  const width = top ? 71 : compact ? 68 : 73;
  const height = top ? 63 : compact ? 63 : 71;
  plate(width-7,height-7,0,2,7,gasket);
  plate(width,height,2,3,5,rim);
  plate(width-2,height-2,5,top ? 7 : 10,4,top ? 0x353a3f : alloy);
  for (const [x,y] of [[-width/2-4,14],[width/2+4,10],[7,-height/2-4]]) {
    const tab = new THREE.Shape(), bore = new THREE.Path();
    roundedPath(tab,x-Math.sign(x)*3,y+3,17,17,4);
    bore.absarc(x,y,2.5,0,2*Math.PI,true);
    tab.holes.push(bore);
    add(new THREE.ExtrudeGeometry(tab,{depth:4,curveSegments:5,bevelEnabled:false}).translate(0,0,2),rim);
  }
  if (top) {
    for (let i=-5;i<=5;i++) {
      const edge = Math.abs(i) > 3;
      const height = edge ? 4 : 7;
      plate(edge ? 49 : 56,2.4,12,height,1,alloy,0,i*5.3);
      plate(edge ? 47 : 54,1.4,12+height,0.45,0.6,0xb3b7b9,0,i*5.3);
    }
    plate(22,7,5,6,1.5,gasket,-11,-33);
  } else {
    plate(width-7,height-7,15,1,4,rim);
    plate(width-10,height-10,16,1,3,alloy);
    if (compact) {
      add(revolve([[0,17],[21,17],[19,18],[18,18],[17,19],[0,19]]),0x525a60);
    } else {
      for (let i=-2;i<=2;i++) plate(10,2,17,2,0.9,rim,-25,6*i);
      plate(33,19,17,0.5,2,0xbcc2c3,6,6);
    }
    plate(24,7,5,8,1.5,gasket,-15,-height/2-1);
    for (let i=0;i<4;i++) plate(3,2,7,4,0.6,rim,-24+i*6,-height/2-5);
  }
  return finish();
}

function projectorGeometry(halogen: boolean) {
  const { add, finish, housing } = casting();
  if (halogen) {
    add(revolve([[0,-24],[10,-24],[11,-22],[11,-8],[14,-7],[14,-5],[10,-5],[10,0],[0,0]]),0x2a2e31);
    const socket = new THREE.Shape(), opening = new THREE.Path();
    roundedPath(socket,0,0,18,15,3);
    roundedPath(opening,0,0,14,11,2);
    socket.holes.push(opening);
    add(new THREE.ExtrudeGeometry(socket,{depth:17,curveSegments:3,bevelEnabled:false})
      .rotateX(Math.PI/2).translate(0,-11,-16),0x303336);
    housing(18,5,15,-9,-23.5,0x2b2d30);
    for (const x of [-3,3]) add(new THREE.BoxGeometry(2.8,13,0.8).translate(x,-17,-16),0xad9f76);
    add(new THREE.TorusGeometry(10.5,1.6,8,28).translate(0,0,-3),0xbb5136);
    for (let i=0; i<3; i++) add(new THREE.BoxGeometry(7,5,1.2).translate(0,11,0).rotateZ(i*2*Math.PI/3),0x999b99);
    add(revolve([[0,0],[9.5,0],[9.5,3],[7.8,4],[7.2,10],[6,13],[0,13]]),0xb3b6b7);
    add(revolve([[0,13],[5.8,13],[5.8,36],[5.1,39],[2.6,41],[1.5,43],[0,43]]),0xc1d7dc);
  } else {
    housing(42,41,16,0,-31,0x92989b);
    housing(43,42,1.5,0,-29,0x64696e);
    housing(40,39,1,0,-32,0xbfc2c1);
    housing(33,22,0.5,1,-32.5,0x8c9495);
    housing(20,9,13,-23,-30,0x292b30);
    housing(13,4,1,-23,-31,0x131619);
    for (const x of [-4,0,4]) add(new THREE.BoxGeometry(1.6,2.4,0.7).translate(x,-23,-31.2),0xaa986b);
    add(revolve([[0,-15],[17,-15],[17,-12],[14,-12],[14,-3],[16,-3],[16,0],[10,0],[8,7],[0,7]]),0x36383a);
    add(revolve([[0,7],[7.5,7],[7.5,9],[5.2,10],[5.2,13],[0,13]]),0xb5b6b5);
    add(revolve([[0,13],[4.5,13],[4.5,42],[3.4,45],[1.6,46],[1.6,50.7],[0,50.7]]),0xd1e4ec);
    add(new THREE.CylinderGeometry(1,1,45,10).rotateX(Math.PI/2).translate(0,-7,26),0xab9180);
    add(new THREE.CylinderGeometry(0.55,0.55,7,10).translate(0,-3.5,48.5),0x858684);
  }
  return finish();
}

function highBeamSeat(mesh: THREE.Mesh, left: boolean) {
  const g = mesh.geometry, index = g.index, { position: pos, normal } = g.attributes;
  if (!index || !normal) return;
  const core = left ? 508 : 1539, plate = left ? 1935 : 82;
  const faces = [...Array.from({length:24},(_,i)=>core+i), plate, plate+2, plate+3, plate+5];
  const offsets = faces.flatMap(f=>[3*f,3*f+1,3*f+2]);
  const stock = offsets.map(i=>index.getX(i)), ring = [...new Set(stock.slice(0,72))].slice(0,22);
  if (ring.length !== 22 || new Set(stock.slice(72)).size !== 6) return;
  const spare = new Set(ring);
  for (let i=0; i<index.count; i++) {
    if (i===core*3) i+=72;
    if (spare.has(index.getX(i))) return;
  }
  const normals = ring.map(i=>new THREE.Vector3().fromBufferAttribute(normal,i));
  const original = ring.map(i=>new THREE.Vector3().fromBufferAttribute(pos,i));
  const local = mesh.matrixWorld.clone().invert();
  const center = new THREE.Box3().setFromPoints(original.map(p=>p.clone().applyMatrix4(mesh.matrixWorld)));
  const origin = center.getCenter(new THREE.Vector3());
  origin.z = center.min.z;
  if (Math.abs(origin.x-(left ? 0.675 : -0.673)) > 0.003 || Math.abs(origin.y-0.542) > 0.002 ||
      Math.abs(origin.z-1.663) > 0.002 || Math.abs(center.max.z-center.min.z-0.028) > 0.002) return;
  const loop = Array.from(new Set(stock.slice(72))).map(i=>{
    const p = new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).sub(origin);
    return {i,p:new THREE.Vector2(p.x,p.y)};
  }).sort((a,b)=>a.p.angle()-b.p.angle());
  const hole = ring.map((_,i)=>new THREE.Vector2(0.0074,0).rotateAround(new THREE.Vector2(),i*2*Math.PI/ring.length));
  const rim = hole.map(p=>new THREE.Vector3(p.x,p.y,0.00165+0.1*p.y).add(origin).applyMatrix4(local));
  const ids = loop.map(v=>v.i).concat(ring);
  const open = THREE.ShapeUtils.triangulateShape(loop.map(v=>v.p),[hole]).flat().map(i=>ids[i]);
  if (open.length !== offsets.length) return;
  const front = new THREE.Vector3(0,-0.1,1).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(local));
  let active = false;
  return { origin, set(enabled: boolean) {
    if (enabled === active) return;
    active = enabled;
    (enabled ? open : stock).forEach((id,i)=>index.setX(offsets[i],id));
    (enabled ? rim : original).forEach((p,i)=>pos.setXYZ(ring[i],p.x,p.y,p.z));
    ring.forEach((id,i)=>{
      const n = enabled ? front : normals[i];
      normal.setXYZ(id,n.x,n.y,n.z);
    });
    index.needsUpdate = pos.needsUpdate = normal.needsUpdate = true;
  }};
}

function lampVent() {
  const profile = [[0,1.4],[10.5,1.4],[10.8,0],[15.9,0],[16.8,0.6],[16.8,1.5],[16.4,1.9],
    [16.8,2.2],[16.8,2.8],[16,3.4],[13.3,3.4],[13.3,5.3],[12.8,5.8],[0,5.8]];
  const body = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)), 48);
  const grip = new THREE.BoxGeometry(3.4,2.1,21).translate(0,6.8,0);
  const tabs = [-1,1].map(s => new THREE.BoxGeometry(4.6,4.4,5).translate(0,5.6,s*13));
  const g = mergeGeometries([body, grip, ...tabs]);
  const colors = new Float32Array(g.attributes.position.count*3).fill(0.034);
  for (let i=0; i<body.attributes.position.count; i+=profile.length) colors.fill(0.72,i*3,i*3+6);
  g.setAttribute("color", new THREE.BufferAttribute(colors,3));
  return g.rotateX(Math.PI-0.097).rotateZ(0.1155).scale(0.001,0.001,0.001);
}

function lampCap() {
  const profile = [[0,0],[24,0],[25,1],[25,5],[26,5.6],[26,7],[25.4,7.6],[24,7.6],[23.6,6.4],
    [22,6.4],[21,7],[3,7],[2,6.6],[1.6,6.6],[1.4,7.3],[0,7.3]];
  const disc = new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)), 48);
  const tab = new THREE.BoxGeometry(7,3,11).translate(-27,5.9,0);
  return mergeGeometries([disc,tab]).scale(0.001,0.001,0.001);
}

function lampHood() {
  const rim = [
    [-63,-59,-7.4],[-53,-68,-6.7],[-32,-68,-6],[-10,-59,-4.4],[7,-60,-3.5],[14,-66,-3.2],
    [22,-64,-3.3],[25,-57,-3.5],[24,-47,-3.6],[31,-28,-4],[50,5,-4.6],[63,26,-4.4],
    [76,38,-4.3],[78,46,-4.2],[74,52,-3.8],[57,56,-3.1],[37,73,-0.6],[19,77,0],
    [4,72,-0.6],[-30,42,-3.4],[-47,20,-4.2],[-65,-21,-6.5],[-70,-45,-7.5],
  ];
  const contour = rim.flatMap(([x,y,z],i) => [-1,1].map(step => {
    const [a,b,c] = rim[(i+step+rim.length)%rim.length];
    return [x+(a-x)*0.18, y+(b-y)*0.18, z+(c-z)*0.18];
  }));
  const plate = new THREE.Shape(contour.map(([x,y]) => new THREE.Vector2(x,y)));
  for (const [x,y] of [[17,-57],[69,45]]) {
    const bore = new THREE.Path();
    bore.absarc(x,y,3.3,0,2*Math.PI,true);
    plate.holes.push(bore);
  }
  const skirt = loft(contour.length, 4, (u,a) => {
    const [x,y,z] = contour[Math.round(u*contour.length) % contour.length];
    const k = a === 0 || a > Math.PI ? 1 : 0.96;
    return [x*k,y*k,a < Math.PI ? -2 : -z-0.56];
  }, false);
  const bead = new THREE.CatmullRomCurve3(contour.map(([x,y]) => new THREE.Vector3(x*0.96,y*0.96,-5)), true);
  const pad = new THREE.Shape();
  roundedPath(pad,0,0,50,106,24);
  const mold = (path: THREE.Shape, depth: number, z: number) => new THREE.ExtrudeGeometry(path, {
    depth, curveSegments: 6, bevelSegments: 2, bevelThickness: 0.7, bevelSize: 0.7,
  }).translate(0,0,z);
  const raised = mold(pad,6,-10).rotateZ(-0.58).translate(-6,-2,0);
  const boss = new THREE.CylinderGeometry(4,5,3,16).rotateX(Math.PI/2).translate(-2,3,-12);
  const u = new THREE.Vector3(1,0,-0.41).normalize(), n = new THREE.Vector3(-0.41,-1.39,-1).normalize();
  const axes = new THREE.Matrix4().makeBasis(u, u.clone().cross(n), n.negate());
  const parts = [mold(plate,2,-4), skirt.toNonIndexed(), raised, boss.toNonIndexed(),
    new THREE.TubeGeometry(bead,92,1.5,6,true).toNonIndexed()];
  const tones = [0.065,0.04,0.115,0.2,0.15];
  parts.forEach((part,i) => {
    part.deleteAttribute("uv");
    part.setAttribute("color", new THREE.BufferAttribute(new Float32Array(part.attributes.position.count*3).fill(tones[i]),3));
  });
  return mergeGeometries(parts)
    .applyMatrix4(axes).translate(655,562,1586).scale(0.001,0.001,0.001);
}

function mountTray() {
  const plate = new THREE.Shape([
    [-99,113],[-105,106],[-105,70],[-92,63],[-88,12],[-110,-20],[-110,-62],[-73,-64],
    [-57,-94],[-38,-108],[-38,-121],[-29,-121],[-26,-111],[-12,-115],[-12,-146],
    [12,-146],[12,-115],[27,-111],[31,-120],[39,-120],[40,-109],[63,-88],[75,-63],
    [109,-63],[109,14],[96,24],[94,66],[106,70],[106,107],[98,113],
  ].map(([x,y]) => new THREE.Vector2(x,y)));
  for (const [x,y,w,h,r] of [[0,66,68,34,14],[-17,-78,11,33,3],[-67,28,8,20,3],
    [-92,-48,15,7,3],[93,-48,15,7,3],[-64,95,39,18,2],[65,95,39,18,2]]) {
    const hole = new THREE.Path();
    roundedPath(hole,x,y,w,h,r);
    plate.holes.push(hole);
  }
  const parts: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(plate, {
    depth: 4, curveSegments: 4, bevelSegments: 1, bevelSize: 0.6, bevelThickness: 0.6,
  })];
  const rib = (x: number, y: number, w: number, h: number, depth: number, angle = 0) =>
    parts.push(new THREE.BoxGeometry(w,h,depth).rotateZ(angle).translate(x,y,4 + depth/2).toNonIndexed());
  rib(0,110,194,5,22);
  for (const s of [1,-1]) {
    rib(s*101,89,5,39,21);
    rib(s*39,96,4,26,17);
    rib(s*86,99,4,25,16,s*0.2);
    rib(s*88,29,5,79,12,-s*0.09);
    rib(s*97,-5,4,36,11,s*0.58);
    rib(s*106,-39,4,40,12);
    rib(s*71,-41,5,47,s < 0 ? 5 : 10);
    rib(s*55,-81,5,47,7,-s*0.63);
    rib(s*36,-105,5,25,9);
    rib(s*48,66,12,12,17);
    rib(s*74,68,10,16,18);
    rib(s*26,-28,3,154,3);
    rib(s*24,97,24,6,12);
  }
  rib(13,-18,3,135,3);
  const bar = new THREE.CatmullRomCurve3([[-109,65],[-47,65],[-35,66],[-25,82],[25,82],[35,66],[50,65],[86,65]]
    .map(([x,y]) => new THREE.Vector3(x,y,19)), false, "catmullrom", 0.18);
  parts.push(new THREE.TubeGeometry(bar,36,3,8,false).toNonIndexed());
  const g = mergeGeometries(parts);
  const colors = new Float32Array(g.attributes.position.count * 3).fill(0.135);
  colors.fill(0.065, 0, parts[0].attributes.position.count * 3);
  colors.fill(0.45, colors.length - parts[parts.length-1].attributes.position.count * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g.rotateX(-1.53).rotateY(-0.18).translate(635,464,1742).scale(0.001,0.001,0.001);
}

function fitWing(root: THREE.Group, seal: THREE.Mesh, left: boolean) {
  const mesh = root.getObjectByName("Exterior__other__718__GEO_Chassis_SUB0_Part_00" + (left ? 3 : 2) + "__Car_Paint");
  if (!(mesh instanceof THREE.Mesh)) return;
  const g: THREE.BufferGeometry = mesh.geometry;
  const { position } = g.attributes;
  if (g.index?.count !== (left ? 4938 : 5448) || position?.count !== (left ? 907 : 1009) ||
      !g.attributes.uv || !g.attributes.normal || g.groups.length || Object.keys(g.attributes).length !== 3) return;
  const edge = left ? [779,780,781,782,783,784,785,786,787,788,789,790,791,792,793,794,796,798,800,802]
    : [932,933,937,939,941,942,983,981,982,860,859,857,855,852,853,854,835,830,829,303];
  mesh.updateWorldMatrix(true, false);
  seal.updateWorldMatrix(true, false);
  const matrix = mesh.matrixWorld.clone().invert().multiply(seal.matrixWorld);
  const sample = (i: number, k: number) => new THREE.Vector3()
    .fromBufferAttribute(seal.geometry.attributes.position, 12 * i + k).applyMatrix4(matrix);
  const point = (i: number, k: number) => i === 9 ? sample(8, k).lerp(sample(9, k), 0.4) : sample(i, k);
  const path = Array.from({ length: 10 }, (_, i) => point(i, 0));
  const points = edge.map(i => new THREE.Vector3().fromBufferAttribute(position, i));
  if (points.some(p => !path.some(q => p.distanceToSquared(q) < 0.05 ** 2))) return;
  const faces: number[] = [], n = points.length, stride = path.length, last = n + stride - 1;
  const down = path.map((_, i) => point(i, 9).sub(point(i, 3)).multiplyScalar(2.2 / 3.4));
  points.push(...path.map((_, i) => point(i, 7)),
    ...path.map((_, i) => point(i, 6).add(down[i])),
    ...path.map((p, i) => p.clone().lerp(point(i, 6), 0.05).add(down[i])), ...path);
  for (let i = 0, j = n; i < n - 1 || j < last;) {
    if (j === last || i < n - 1 && points[i+1].distanceToSquared(points[j]) < points[i].distanceToSquared(points[j+1])) {
      faces.push(i, i+1, j);
      i++;
    } else {
      faces.push(i, j+1, j);
      j++;
    }
  }
  for (let i = n; i < points.length - stride; i++) {
    if ((i - n + 1) % stride) faces.push(i, i+1, i+stride, i+stride, i+1, i+stride+1);
  }
  const seat = new THREE.BufferGeometry().setFromPoints(points);
  seat.setIndex(left ? faces : faces.reverse());
  seat.computeVertexNormals();
  seat.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(points.length * 2), 2));
  const fitted = mergeGeometries([g, seat]);
  if (fitted) mesh.geometry = fitted;
}

function ventClearance(mesh: THREE.Mesh) {
  const geometry: THREE.BufferGeometry = mesh.geometry;
  const position = geometry.attributes.position;
  const inverse = mesh.matrixWorld.clone().invert(), p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    if (p.y < 0.46 || p.y >= 0.61 || Math.abs(p.x) > 0.8) continue;
    const weight = Math.min(1, (0.61 - p.y) / 0.065);
    p.x += (Math.sign(p.x) * 0.64 - p.x) * 0.034 * weight;
    p.y += 0.0031 * weight;
    p.z -= 0.0031 * weight;
    p.applyMatrix4(inverse);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  position.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function sealGeometry(lens: THREE.Mesh, start: number, sign: number) {
  const { index, attributes: { position } } = lens.geometry;
  if (!index) return;
  const edges = new Set<number>(), n = position.count;
  for (let i = start; i < start + 194 * 3; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index.getX(i + j), b = index.getX(i + (j + 1) % 3);
      const edge = Math.min(a, b) * n + Math.max(a, b);
      if (!edges.delete(edge)) edges.add(edge);
    }
  }
  if (edges.size !== 46) return;
  const vertices = new Set<number>();
  for (const e of edges) vertices.add(Math.floor(e / n)).add(e % n);
  const path = [...vertices].map(i => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(lens.matrixWorld))
    .filter(p => p.y > (Math.abs(p.x) > 0.70 ? 0.55 : 0.54));
  if (path.length !== 23) return;
  const angle = (p: THREE.Vector3) => Math.atan2(0.65 - sign * p.x, p.y - 0.59);
  path.sort((a, b) => angle(a) - angle(b));
  const axes = path.map((p, i) => {
    const tangent = path[Math.min(i + 1, 22)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
    const out = tangent.clone().cross(new THREE.Vector3(sign * 0.3, 0.85, 0.45)).normalize().multiplyScalar(sign);
    return { out, normal: out.clone().cross(tangent).multiplyScalar(sign) };
  });
  return loft(22, 12, (u, a) => {
    const i = Math.round(u * 22), { out, normal } = axes[i];
    return path[i].clone().addScaledVector(out, 0.002 * (1 - Math.cos(a)))
      .addScaledVector(normal, 0.0017 * Math.sin(a)).toArray();
  }).applyMatrix4(lens.matrixWorld.clone().invert());
}

// The stock Light030 meshes use opposite vertex orders on the two sides.
// Deform only the optical inserts: leave the lens, seal, H7 seat, side marker,
// bumper DRL and all raycast groups in their original coordinate frame.
function fitOptics(mesh: THREE.Mesh, left: boolean, parent: THREE.Mesh, mount: (m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) => void) {
  const g = mesh.geometry, p = g.getAttribute("position");
  if (p.count !== 2061 || !Array.isArray(mesh.material)) return;
  const main = mesh.material[1] as THREE.MeshStandardMaterial;
  const rgb = new THREE.BufferAttribute(new Float32Array(p.count*3).fill(1),3);
  g.setAttribute("color",rgb);
  main.vertexColors = true;
  main.needsUpdate = true;
  const local = mesh.matrixWorld.clone().invert();
  const original = Array.from({ length:p.count },(_,i) =>
    new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
  const sign = left ? 1 : -1, shift = left ? 0 : -.00355;
  const v = new THREE.Vector3();
  const collar = new THREE.Mesh(new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({metalness:.85,roughness:.32,side:THREE.DoubleSide}));
  collar.position.set(sign*(.689+shift),.6315,1.667);
  collar.applyMatrix4(parent.matrixWorld.clone().invert());
  mount(collar);
  let last = "";
  return (fit: FrontFit) => {
    const pr = fit.lampPr ?? (fit.version === "spyder" || (fit.version === "boxster-sport" && fit.inlet === "011")
      ? "620" : fit.blade === "008" ? "-601,-603,-620" : "601");
    if (last===pr) return;
    last = pr;
    const black = pr==="620" || pr==="800", halogen = pr==="-601,-603,-620", dynamic = !halogen && pr!=="601";
    // Lens barrel, stepped projector bezel, lower reflector and outer mask.
    // Radii are a visual fit to the installed assembly, not lens specifications.
    function insert(start: number, end: number, factor: number, tone: number, depth = 0, lower = false) {
      const cx = sign*((lower ? .668 : .689)+shift), cy = lower ? .544 : .634;
      for (let i=start; i<=end; i++) {
        v.copy(original[i]);
        v.x = cx+(v.x-cx)*factor;
        v.y = cy+(v.y-cy)*factor;
        v.z += depth;
        v.applyMatrix4(local);
        p.setXYZ(i,v.x,v.y,v.z);
        rgb.setXYZ(i,tone,tone,tone);
      }
    }
    // Stationary chrome shroud or recessed swivelling projector collar.
    const profile = halogen
      ? [[28,0],[29,2],[30,2.3],[32,1],[35,.8],[38,-2],[43,-8],[44,-12]]
      : dynamic
        ? [[32,1],[33,6],[34,7],[35,6],[36,2],[39,1],[40,2],[41,1],[43,-7]]
        : [[31,0],[32,3],[33,4],[35,3],[39,0],[42,-9]];
    collar.geometry.dispose();
    collar.geometry = new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),64)
      .rotateX(Math.PI/2).scale(.001,.001,.001);
    collar.material.color.setHex(black ? 0x27292e : halogen ? 0x787771 : dynamic ? 0x444650 : 0x656873);
    const barrel = halogen ? .865 : dynamic ? 1.045 : 1;
    insert(left ? 136 : 1696,left ? 385 : 1945,barrel,1,halogen ? -.003 : dynamic ? .003 : 0);
    insert(left ? 442 : 1583,left ? 477 : 1618,barrel,black ? .48 : 1);
    insert(left ? 59 : 1639,left ? 115 : 1695,halogen ? .96 : 1,black ? .21 : 2);
    insert(left ? 1400 : 485,left ? 1451 : 536,dynamic ? .97 : 1,black ? .05 : 1.7);
    insert(left ? 1591 : 676,left ? 1703 : 788,halogen ? .95 : 1,black ? .035 : 1.45);
    insert(left ? 943 : 1329,left ? 1055 : 1441,halogen ? 1.025 : 1,black ? .035 : 1.45,0,true);
    insert(left ? 1262 : 336,left ? 1394 : 468,1,black ? .2 : halogen ? 9 : dynamic ? 2.3 : 3.8);
    insert(left ? 1704 : 789,left ? 1919 : 1004,1,black ? .39 : halogen ? 3.6 : 1.65);
    insert(left ? 871 : 1257,left ? 942 : 1328,1,black ? .05 : 1.3);
    insert(left ? 724 : 1144,left ? 737 : 1157,1,black ? .05 : 1.3);
    for (let i=left ? 136 : 1696; i<=(left ? 185 : 1745); i++) {
      rgb.setXYZ(i,halogen ? 1.22 : .83,1,halogen ? .78 : 1.2);
    }
    rgb.needsUpdate = p.needsUpdate = true;
    g.computeBoundingSphere();
  };
}


export function prepareLampRegions(root: THREE.Group, shade: (mesh: THREE.Mesh) => void) {
  const prefix = "Exterior__front-bumper__SM_FrontKit_0000003_MAT_";
  const rows: [string, Slice[]][] = [
    ["Glass067_0", [["lowerL",40], ["lowerR",40], ["mainR",194], ["mainL",194]]],
    ["Light030_0__左", [["outerL",91], ["mainL",1947], ["lowerL",33]]],
    ["Light030_0__右", [["lowerR",33], ["mainR",1947], ["outerR",91]]],
  ];
  const ready: [THREE.Mesh, Slice[]][] = [];
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  for (const [suffix, slices] of rows) {
    const mesh = root.getObjectByName(prefix + suffix);
    if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.SkinnedMesh || mesh instanceof THREE.InstancedMesh ||
        Array.isArray(mesh.material) || !mesh.material?.isMeshStandardMaterial) return;
    const g = mesh.geometry, pos = g.getAttribute("position");
    if (!pos || g.groups.length || g.drawRange.start || g.drawRange.count !== Infinity) return;
    const n = g.index?.count ?? pos.count;
    if (slices.reduce((sum,[,faces])=>sum+3*faces,0) !== n) return;
    let i = 0;
    for (const [zone, faces] of slices) {
      const sign = zone.endsWith("L") ? 1 : -1;
      for (const end = i+faces*3; i < end; i++) {
        p.fromBufferAttribute(pos,g.index ? g.index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
        const x = sign*p.x, y = p.y, z = p.z;
        if (!(x>.49 && x<.90 && y>.32 && y<.73 && z>1.46 && z<2.13)) return;
        if (zone.startsWith("lower") ? y>.39 || z<1.96 || x>.76 :
            zone.startsWith("outer") ? y<.48 || x<.81 || z>1.68 :
            y<.46 || x>.80 || z>1.96) return;
      }
    }
    ready.push([mesh,slices]);
  }
  const uses = new Set(ready.map(([m])=>m.geometry));
  root.traverse(m=>{if (m instanceof THREE.Mesh && !ready.some(([p])=>p===m)) uses.delete(m.geometry);});
  if (uses.size!==ready.length) return;
  const regions = new WeakMap<THREE.Material, LampHit>();
  const choices = new Map<string, LampRegion[]>();
  const ranges: [THREE.BufferGeometry, number, number][] = [];
  for (const [mesh,slices] of ready) {
    choices.set(mesh.name, slices.map(([zone]) => zone));
    const base = mesh.material as THREE.Material;
    let start=0, first=Infinity, end=0;
    mesh.material = slices.map(([zone,faces],i)=>{
      const material = i===0 ? base : base.clone();
      regions.set(material, zone);
      mesh.geometry.addGroup(start,3*faces,i);
      if (!zone.startsWith("lower")) {
        first = Math.min(first, start);
        end = start + 3 * faces;
      }
      start+=3*faces;
      return material;
    });
    ranges.push([mesh.geometry, first, end - first]);
  }
  for (const [mesh] of ready.slice(1)) ventClearance(mesh);
  const meshes = ready.map(([mesh]) => mesh);
  root.traverse(mesh => {
    if (mesh instanceof THREE.Mesh && mesh.userData.exteriorGrille && /^Front981__drl[LR]$/.test(mesh.name)) {
      regions.set(mesh.material, mesh.name.endsWith("L") ? "lowerL" : "lowerR");
      meshes.push(mesh);
    }
  });
  const lens = meshes[0], tray = mountTray(), hood = lampHood(), cap = lampCap();
  const high = lampBulb(true), flash = lampBulb(false), vent = lampVent();
  const controls: THREE.Mesh[] = [];
  const level = controlGeometry("level"), service = serviceUnits();
  let ballast = new THREE.BufferGeometry();
  const projectors: THREE.Mesh[] = [];
  let projector = new THREE.BufferGeometry();
  const optics = [fitOptics(meshes[1],true,lens,m=>add("mainL",m)),fitOptics(meshes[2],false,lens,m=>add("mainR",m))];
  const seats = [highBeamSeat(meshes[1],true),highBeamSeat(meshes[2],false)];
  lens.userData.garagePartName = lens.name;
  function add(zone: LampRegion, mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
    mesh.name = "Headlamp__" + zone;
    if (!zone.startsWith("seal")) mesh.userData.lampService = zone;
    mesh.userData.preserveGarageMaterial = true;
    meshes.push(mesh);
    lens.add(mesh);
    shade(mesh);
    regions.set(mesh.material, zone);
    if (zone.startsWith("main")) return;
    for (const list of choices.values()) if (list.includes(zone.endsWith("L") ? "mainL" : "mainR")) list.push(zone);
  }
  for (const sign of [1, -1]) {
    const frame = lens.matrixWorld.clone().invert().scale(new THREE.Vector3(sign, 1, 1));
    const mount = new THREE.Mesh(tray, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }));
    mount.userData.lampMount = sign > 0 ? "mountL" : "mountR";
    mount.applyMatrix4(frame);
    add(mount.userData.lampMount, mount);
    const cover = new THREE.Mesh(hood, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    cover.userData.lampHood = sign > 0 ? "hoodL" : "hoodR";
    if (sign < 0) cover.position.x = -0.0028;
    cover.applyMatrix4(frame);
    add(cover.userData.lampHood, cover);
    const source = new THREE.Mesh(projector, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.28, metalness: 0.32,
    }));
    source.position.set(sign > 0 ? 0.68816 : 0.68548,0.631225,1.581);
    source.applyMatrix4(frame);
    projectors.push(source);
    add(sign > 0 ? "projectL" : "projectR", source);
    for (const top of [true,false]) {
      const unit = new THREE.Mesh(top ? level : ballast, new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.51, metalness: 0.45,
      }));
      const normal = (top ? new THREE.Vector3(-0.27,0.71,-0.65) : new THREE.Vector3(-0.83,0.49,-0.28)).normalize();
      const axis = (top ? new THREE.Vector3(0,1,1) : new THREE.Vector3(0.5,0.86,0)).cross(normal).normalize();
      unit.setRotationFromMatrix(new THREE.Matrix4().makeBasis(axis,normal.clone().cross(axis),normal));
      if (top) unit.position.set(0.675,0.657,1.521).addScaledVector(normal,0.003);
      else unit.position.set(0.613,0.632,1.580).addScaledVector(normal,-0.001);
      if (sign < 0) unit.position.x -= 0.0028;
      unit.applyMatrix4(frame);
      const key = `${top ? "level" : "ballast"}${sign > 0 ? "L" : "R"}` as const;
      unit.userData.lampControl = key;
      if (!top) controls.push(unit);
      add(key,unit);
    }
    for (const [kind,geometry,center] of service) {
      const unit = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }));
      unit.position.copy(center);
      if (sign < 0) unit.position.x -= kind === "lead" ? 0.00268 : 0.0028;
      unit.applyMatrix4(frame);
      const key = `${kind}${sign > 0 ? "L" : "R"}` as const;
      unit.userData.lampControl = key;
      add(key,unit);
    }
    const valve = new THREE.Mesh(vent, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 }));
    valve.position.set(sign > 0 ? 0.582 : 0.5792, 0.48955, 1.866);
    valve.applyMatrix4(frame);
    add(sign > 0 ? "ventL" : "ventR", valve);
    for (const beam of [true, false]) {
      const lid = new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ color: 0x454648, roughness: 0.68 }));
      const normal = (beam ? new THREE.Vector3(-0.269,-0.761,-0.59) : new THREE.Vector3(-0.984,0.069,-0.162)).normalize();
      lid.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), normal);
      if (!beam) lid.rotateY(Math.PI/2);
      if (beam) lid.position.set(0.61446,0.50697,1.6904);
      else lid.position.set(0.55533,0.54462,1.74087);
      if (sign < 0) lid.position.x -= 0.0028;
      lid.position.addScaledVector(normal,0.00055);
      lid.applyMatrix4(frame);
      lid.userData.lampCap = (beam ? "beam" : "turn") + (sign > 0 ? "L" : "R");
      add(lid.userData.lampCap, lid);
      const seat = seats[sign > 0 ? 0 : 1];
      if (!seat) continue;
      const bulb = new THREE.Mesh(beam ? high : flash, new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.24, metalness: 0.24,
      }));
      bulb.userData.lampBulb = (beam ? "high" : "flash") + (sign > 0 ? "L" : "R");
      bulb.position.copy(seat.origin);
      if (!beam) bulb.position.add(new THREE.Vector3(-sign*0.099,0.001,0.085));
      bulb.applyMatrix4(lens.matrixWorld.clone().invert());
      add(bulb.userData.lampBulb, bulb);
    }
    const geometry = sealGeometry(lens, sign > 0 ? 822 : 240, sign);
    if (!geometry) continue;
    const seal = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: 0x191a1b, roughness: 0.85, side: THREE.DoubleSide,
    }));
    seal.userData.lampSeal = sign > 0 ? "sealL" : "sealR";
    add(seal.userData.lampSeal, seal);
    seal.updateWorldMatrix(true, false);
    ventClearance(seal);
  }
  ventClearance(lens);
  function fitWings() {
    for (const seal of lens.children) if (seal instanceof THREE.Mesh && seal.userData.lampSeal) {
      fitWing(root, seal, seal.userData.lampSeal === "sealL");
    }
  }
  function showLamps(show: boolean, fit: FrontFit) {
    for (const apply of optics) apply?.(fit);
    for (const seat of seats) seat?.set(hasStandardLampInternals(fit));
    const bulb = projectorBulb(fit);
    if ((bulb === "D3S" || bulb === "DLS") && ballast.name !== bulb) {
      ballast.dispose();
      ballast = controlGeometry(bulb);
      ballast.name = bulb;
      for (const unit of controls) unit.geometry = ballast;
    }
    const profile = bulb === "H9" ? "H9" : "xenon";
    if (bulb && projector.name !== profile) {
      projector.dispose();
      projector = projectorGeometry(profile === "H9");
      projector.name = profile;
      for (const mesh of projectors) mesh.geometry = projector;
    }
    for (const [g, start, count] of ranges) g.setDrawRange(show ? 0 : start, show ? Infinity : count);
  }
  return Object.assign(regions, { choices, meshes, showLamps, fitWings });
}
