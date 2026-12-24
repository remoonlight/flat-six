import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { OilCasting } from "./engine-lubrication-981";

// PET 981-13 107-010 A123, WM 244619 / 247419. Vehicle mm, +Z to the belts.
// Head-port centres and the upstream 106-000 duct are the two fixed interfaces.
type Point = [number, number, number];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = v(1,0,0), Y = v(0,1,0), Z = v(0,0,1);
const plastic = 0x323438, rubber = 0x202327, alloy = 0x9da2a6, steel = 0x686e73;
// Original pm-107-010 banks (tripo_part_2 and _2_R), in vehicle mm.
// Keep the six head registers and throttle fixed; fit the upper casting
// and runner bows to the stock envelope, not to the pulley illustration.
const crownY = 671.2, midY = crownY - 55, midZ = -977;
const branch = (s: number) => midZ + 6 * s;
// Recess the left front shoulder locally for the oil separator.
const setback = (x: number) => 19 * THREE.MathUtils.smoothstep(x, 23, 86)
  * (1-THREE.MathUtils.smoothstep(x, 120, 174));
// Move the two joints inboard so the narrower cover spacing clears the bands.
const jointX = (side: number) => side > 0 ? 104.9 : -94.6;
const axisZ = (x: number) => midZ + x*6/105 - setback(x);
const socket = (s: number) => v(jointX(s), midY, axisZ(jointX(s)));

class Inlet extends OilCasting {
  pad(p: Point, size: Point, radius = 1.5) {
    this.append(new RoundedBoxGeometry(...size, 1, radius).translate(...p));
  }
  bore(p: THREE.Vector3, axis: THREE.Vector3, profile: Point[], sides = 24) {
    this.tube(profile.map(([d,r,h]) => [p.clone().addScaledVector(axis,d),r,h]), sides);
  }
  // Hollow oval mouths. Share the register across both banks, the resonance
  // chamber and the flexible sleeves; the stop bead is part of the rubber.
  oval(profile: Point[], wall: number) {
    const xyz: number[] = [], faces: number[] = [], n = 48;
    const link = (a: number,b: number) => {
      for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        faces.push(a+i,a+j,b+i,b+i,a+j,b+j);
      }
    };
    for (const [i,[x,ry,rz]] of profile.entries()) {
      for (const t of [0,wall]) for (let j=0;j<n;j++) {
        const a=2*Math.PI*j/n;
        xyz.push(x, midY + (ry-t)*Math.cos(a), axisZ(x) + (rz-setback(x)-t)*Math.sin(a));
      }
      const start=i*2*n;
      if (i) { link(start-2*n,start); link(start+n,start-n); }
      else link(n,0);
      if (i===profile.length-1) link(start,start+n);
    }
    this.append(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(xyz,3)).setIndex(faces));
  }
  plate(center: Point, length: number, width: number, holes: [number,number,number][], depth = 3) {
    const shape = new THREE.Shape();
    const a=length/2, b=width/2, r=Math.min(5,b*.7,a*.7);
    shape.moveTo(-a+r,-b); shape.lineTo(a-r,-b); shape.quadraticCurveTo(a,-b,a,-b+r);
    shape.lineTo(a,b-r); shape.quadraticCurveTo(a,b,a-r,b); shape.lineTo(-a+r,b);
    shape.quadraticCurveTo(-a,b,-a,b-r); shape.lineTo(-a,-b+r); shape.quadraticCurveTo(-a,-b,-a+r,-b);
    for (const [x,z,h] of holes) shape.holes.push(new THREE.Path().absarc(x,-z,h,0,2*Math.PI,true));
    this.append(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:10})
      .rotateX(-Math.PI/2).translate(...center));
  }
}

// 107-010 #24 bolts to the forward top boss on BankR. #12 and #26
// follow the same seat, with the vertical tab facing outboard.
const ventSeat = v(-207,midY+42,-982+80);
const ventPoint = (out: number, up: number) => ventSeat.clone().add(v(-out,up,0));

function distributor(side: number) {
  const p = new Inlet(), x=side>0 ? 261 : -268, z=branch(side);
  const left = side>0;
  const coverX = left ? 175 : -165, coverZ = left ? -969 : -982;
  // Three individual curved runners terminate on a common scalloped foot.
  for (const i of [-1,0,1]) {
    const seatY = (left ? [406.6,409,413.2] : [410.5,409.8,413])[i+1], footZ = z+i*103;
    const foot = v(x,seatY,footZ);
    const reach = side*((left ? 279 : 262)+Math.abs(i)*8);
    const bend = new THREE.CubicBezierCurve3(v(x,seatY+20,footZ),
      v(left ? 324.2 : -303.6,522,footZ+i*5),v(reach,midY-12,z+i*86),
      v(side*193,midY-5,axisZ(side*193)+i*60));
    const path = [foot.clone().addScaledVector(Y,7),...bend.getPoints(16)];
    p.tube(path.map((q,k) => [q,24+4*k/(path.length-1),19.5+4*k/(path.length-1)]),24);
    // Round port with two offset ears and a narrow connecting land.
    p.bore(foot,Y,[[0,30,19.5],[8,30,19.5],[10,28,19.5]],32);
    p.plate([x,seatY,footZ],64,46,[[0,0,19.5],[-27,14,3.7],[27,-14,3.7]],9);
    for (const a of [-1,1]) {
      p.bore(v(x+a*27,seatY,footZ-a*14),Y,[[1,8,3.7],[12,8,3.7],[16,6.5,3.7]],16);
    }
    if (i<1) p.pad([x,seatY+6,footZ+51.5],[31,8,51],3);
  }
  if (!left) {
    // The bay temperature probe sits in a web between runners, not
    // through the wall of the middle runner.
    p.bore(v(-270,564,-1032),X,[[-6,15,9],[6,15,9]],20);
    for (const a of [-1,1]) p.pad([-270,564,-1032+a*19],[7,14,18],2);
  }
  const edge = Math.abs(jointX(side));
  const mouth: Point[] = [[edge+2,46,92],[edge+9,46,92],[edge+12,48,94],
    [edge+19,48,94],[150,49,95],[182,49,95],[198,46,91],[208,39,83],
    [215,24,67],[218,5,42]];
  p.oval(left ? mouth : mouth.reverse().map(([d,y,w])=>[-d,y,w]),4);
  p.pad([coverX,crownY-12,coverZ],[56,22,175],9);
  p.pad([coverX,crownY-1,coverZ],[39,2,149],1);
  for (const a of [-1,1]) {
    p.bore(v(side*207,midY+4,coverZ+80*a),Y,[[0,9,3.5],[34,9,3.5],[38,8,3.5]],18);
  }
  return p.build();
}

function band(side: number, upper: boolean) {
  const p=new Inlet(), point=socket(side), sign=upper ? 1 : -1;
  const xyz:number[]=[], indices:number[]=[];
  for (let i=0;i<=32;i++) {
    const a=(.016+(Math.PI-.032)*i/32)*sign;
    for (const [x,h] of [[-8,0],[8,0],[8,3],[-8,3]]) {
      xyz.push(point.x+x,point.y+(51.5+h)*Math.sin(a),point.z+(97.5-setback(point.x)+h)*Math.cos(a));
    }
    if (i) for (let k=0;k<4;k++) {
      const b=i*4+k, c=i*4+(k+1)%4;
      indices.push(b-4,c-4,b,b,c-4,c);
    }
  }
  indices.push(0,1,2,0,2,3,128,130,129,128,131,130);
  p.append(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(xyz,3)).setIndex(indices));
  for (const a of [-1,1]) {
    p.plate([point.x,midY+(upper ? 1 : -5),point.z+a*(105-setback(point.x))],16,19,[[0,1.5*a,3.2]],4);
  }
  return p.build();
}

function sleeve(side: number) {
  const p=new Inlet();
  p.oval([[-13,50,96],[-10,52,98],[-7,50,96],[-3,50,96],[-2,51,97],
    [2,51,97],[3,50,96],[7,50,96],[10,52,98],[13,50,96]].map(([x,y,z]) => [jointX(side)+x,y,z]),4);
  p.oval([[-2,47,93],[2,47,93]].map(([d,y,z])=>[jointX(side)+d,y,z]),5);
  return p.build();
}

// The plenum tapers to the rear-facing throttle. Its mouth is tilted to the
// intake hose rather than with the engine's pulley face.
const flange = v(14,634,-1179), airAxis = v(0,-.19,-1).normalize();
// Rise gently over the cooler feed before meeting the fixed throttle.
const neckY = 633;
const neck = (d:number) => flange.clone().addScaledVector(airAxis,d);
function resonance() {
  const p=new Inlet();
  const lip = (s: number): Point[] => {
    const x = jointX(s);
    return [[x-s*23,46,92],[x-s*17,48,94],[x-s*11,48,94],
      [x-s*6,46,92],[x-s*2,46,92]];
  };
  p.oval([...lip(-1).reverse(),[-60,46,93],[0,48,97],[64,46,93],...lip(1)],4);
  for (const x of [-54,-8,51]) p.oval([[x-2,51,99],[x+2,51,99]],5);
  p.tube([[v(3,midY+8,-1032),45,39],[v(7,neckY,-1075),44,38],
    [v(13,neckY+1,-1118),42,38],[neck(-20),40,36],[neck(-9),40,36],[neck(-8),46,36],[neck(0),46,36]],36);
  for (const s of [-1,1]) {
    p.pad([s*37+12,neckY+8,-1091],[4,23,65],2);
    for (const h of [-1,1]) {
      const at=flange.clone().addScaledVector(X,s*31).addScaledVector(X.clone().cross(airAxis),h*31);
      p.bore(at,airAxis,[[-12,9,3.5],[0,9,3.5]],16);
    }
  }
  p.pad([14,neckY+35,-1082],[38,8,39],3);
  p.pad([-63,midY+36,-1024],[32,9,32],3);
  return p.build();
}
function throttle() {
  const p=new Inlet(), up=X.clone().cross(airAxis);
  p.bore(flange,airAxis,[[0,46,36],[8,46,36],[10,42,36],[42,42,36],[48,40,36],
    [65,40,36],[67,42,36],[70,42,36],[73,40,36],[82,40,36]],40);
  for (const a of [-1,1]) for (const b of [-1,1]) {
    p.bore(flange.clone().addScaledVector(X,a*31).addScaledVector(up,b*31),airAxis,
      [[0,9,3.5],[8,9,3.5],[13,7,3.5],[39,7,3.5]],16);
  }
  p.bore(neck(14),X,[[-52,8,3],[-36,8,3],[-35,4,2],[35,4,2],[36,8,3],[50,8,3]],16);
  p.pad([-36,633,-1205],[32,78,47],9);
  p.pad([-53,633,-1205],[5,70,39],2);
  p.append(new THREE.CylinderGeometry(35.5,35.5,1.8,40).rotateX(1.27).translate(...neck(14).toArray()));
  return p.build();
}

// Open snap jaws. The stem seats on the support, not across the cable bore.
// #26 fits the upright face of the tank-vent stay rather than the flat tab.
function snapHolder(p:Inlet, center:THREE.Vector3, radius:number, upright:boolean) {
  const jaw=new THREE.Shape(), gap=.65, end=Math.PI/2-gap, outer=radius+1.7;
  const start=Math.PI/2+gap;
  jaw.absarc(0,0,outer,start,end+2*Math.PI,false);
  jaw.lineTo(outer*Math.sin(gap)+.8,outer*Math.cos(gap)+2);
  jaw.lineTo(radius*Math.sin(gap),outer*Math.cos(gap)+1.5);
  jaw.absarc(0,0,radius,end,start-2*Math.PI,true);
  jaw.lineTo(-radius*Math.sin(gap),outer*Math.cos(gap)+1.5);
  jaw.lineTo(-outer*Math.sin(gap)-.8,outer*Math.cos(gap)+2);
  jaw.closePath();
  const clip=new THREE.ExtrudeGeometry(jaw,{
    depth:8,curveSegments:12,bevelSegments:1,bevelSize:.18,bevelThickness:.25,
  }).translate(0,0,-4);
  const foot=new RoundedBoxGeometry(5,6.5,7,1,.8).translate(0,-radius-4.3,0);
  for (const piece of [clip,foot]) {
    if (upright) piece.rotateZ(Math.PI/2);
    p.append(piece.translate(...center.toArray()));
  }
}

function detail(id:number, side=1) {
  const p=new Inlet();
  switch (id) {
    case 9: {
      // Diaphragm actuator: crimped rim, vacuum take-off and linkage.
      const hub=v(-53,midY-3,-852);
      p.bore(hub,Y,[[-25,13,3.6],[-22,19,3.6],[-13,27,3.6],[-5,30,3.6],
        [-3,33,3.6],[1,33,3.6],[2,29,3.6],[11,27,3.6],[20,19,3.6],
        [22,9,2],[27,6,2],[28,4,2],[38,4,2],[39,5,2],[42,4,2]],28);
      p.pad([-53,midY-4,-882],[19,20,20],3);
      p.bore(hub,Y,[[-33,7,3.6],[-30,8,3.6],[-25,8,3.6]],16);
      p.append(new THREE.CylinderGeometry(3.3,3.3,22,14).translate(hub.x,hub.y-36,hub.z));
      p.bore(hub.clone().addScaledVector(Y,-50),X,[[-4,6,2.9],[4,6,2.9]],16);
      for (const s of [-1,1]) {
        p.pad([hub.x+s*9,hub.y-10,hub.z-28],[3,21,15],1);
      }
      break;
    }
    case 11:
      p.bore(v(-253,564,-1032),X,[[-24,12,7],[-23,12,7],[-22,9,7],[-10,9,7],[-9,14,7],[-6,14,7]]);
      break;
    case 12:
    case 19:
    case 20:
    case 26: {
      const r=id===12 ? 6.5 : id===19 ? 2.6 : 4;
      const center=id===12 ? ventPoint(9,17) : id===26 ? ventPoint(50,14)
        : id===19 ? v(side*58,midY+48,axisZ(side*58)-9) : v(side*72,midY+45,axisZ(side*72)+22);
      snapHolder(p,center,r,id===26);
      break;
    }
    case 13: {
      // Sensor foot, open mounting eye, stepped pressure port and latch.
      p.plate([14,neckY+49,-1082],40,19,[[13,0,3.2]],3);
      p.pad([7,neckY+56,-1082],[22,10,18],2);
      p.pad([-6,neckY+57,-1082],[12,8,15],1);
      p.pad([-4,neckY+62,-1082],[9,2,6],.6);
      p.bore(v(8,neckY+49,-1082),Y,[[-13,4,2],[-9,5,2],[-4,5,2],[-4,7,2],[0,7,2]],18);
      break;
    }
    case 16: {
      // Keep the probe centred in #11, with the slotted guard outboard.
      const seat=v(-253,564,-1032);
      p.bore(seat,X,[[-44,7,3],[-37,7,3],[-36,10,3],[-25,10,3],[-24,6.8,3],[-5,6.8,3]],16);
      p.bore(seat,X,[[-57,6,3],[-54,6,3]],16);
      for (const axis of [Y,Z]) for (const s of [-1,1]) {
        const rib=seat.clone().addScaledVector(X,-49).addScaledVector(axis,5*s);
        p.pad(rib.toArray(),[11,2,2],.6);
      }
      p.pad([-283,574,-1032],[7,3,8],1);
      break;
    }
    case 23:
      // Folded bridge: foot on the outer casting and a raised cable tab.
      p.plate([226,midY+24,-1054],25,22,[[4,0,3.5]]);
      p.pad([215,midY+46,-1054],[3,40,21]);
      p.plate([232,midY+65,-1054],37,22,[[9,0,4]]);
      p.pad([249,midY+56,-1054],[3,23,21]);
      p.pad([254,midY+46,-1054],[13,3,21]);
      break;
    case 24: {
      p.plate(ventPoint(17,0).toArray(),44,18,[[17,0,3.4]]);
      const tab=new THREE.Shape();
      tab.moveTo(-9,0);tab.lineTo(9,0);tab.lineTo(9,15);
      tab.absarc(0,15,9,0,Math.PI,false);
      tab.closePath();
      tab.holes.push(new THREE.Path().absarc(0,14,3.2,0,2*Math.PI,true));
      p.append(new THREE.ExtrudeGeometry(tab,{depth:3,bevelEnabled:false,curveSegments:8})
        .rotateY(-Math.PI/2).translate(...ventPoint(36,0).toArray()));
      break;
    }
    case 25: {
      const valve=v(-63,midY+40,-1024);
      p.bore(valve,Y,[[0,11,2.8],[4,12,2.8],[6,11,2.8],[24,11,2.8],
        [26,9,2.8],[30,9,2.8],[32,7.5,2.8]],18);
      p.pad([-50,midY+58,-1024],[13,21,16],2);
      p.pad([-50,midY+70,-1024],[11,4,14],1);
      for (const s of [-1,1]) {
        p.bore(valve.clone().addScaledVector(Y,16),Z.clone().multiplyScalar(s),
          [[9,5,2],[13,5,2],[14,3.6,2],[21,3.6,2],[22,4.4,2],[24,3.6,2]],14);
      }
      break;
    }
  }
  return p.build();
}

function item(id:number, label:string, name:string, oem:string, build:()=>THREE.BufferGeometry,
    color=plastic, serial="") {
  return { target:"Engine981__intake"+label, pos:"107-010 · "+id+(serial ? " · "+serial : ""),
    name, oem, alternate:"981 S · A123", geometry:build, color,
    metalness:color===alloy || color===steel ? .64 : .04, roughness:color===rubber ? .84 : .53,
    successor:null, eur:undefined };
}

export const intakeParts = [
  ...[-1,1].flatMap(s => {
    const suffix=s>0 ? "L" : "R", serial=s>0 ? "左" : "右";
    return [
      item(1,"Bank"+suffix,serial+"进气分配器","9A1.110.115.02",()=>distributor(s),plastic,serial),
      item(5,"Upper"+suffix,serial+"进气上半卡圈","9A1.110.212.01",()=>band(s,true),steel,serial),
      item(6,"Lower"+suffix,serial+"进气下半卡圈","9A1.110.213.01",()=>band(s,false),steel,serial),
      item(7,"Sleeve"+suffix,serial+"谐振管橡胶套管","9A1.110.210.01",()=>sleeve(s),rubber,serial),
      item(19,"Clip19"+suffix,"电缆固定件 5.2","999.507.153.01",()=>detail(19,s),plastic,serial),
      item(20,"Clip20"+suffix,"电缆固定件 7–9","999.507.652.01",()=>detail(20,s),plastic,serial),
    ];
  }),
  item(9,"Reservoir","进气谐振管真空执行器","993.110.462.02",()=>detail(9)),
  item(11,"Grommet","温度传感器护套","993.110.530.01",()=>detail(11),rubber),
  item(12,"CableHolder","电缆支架","999.651.398.40",()=>detail(12)),
  item(13,"Pressure","进气压力传感器","948.606.180.00",()=>detail(13)),
  item(16,"Temperature","发动机舱温度传感器","997.606.213.00",()=>detail(16)),
  item(17,"Resonance","进气谐振管","9A1.110.120.25",resonance),
  item(21,"Throttle","节气门接管","997.605.115.01",throttle,alloy),
  item(23,"Bridge","进气分配器支架","9A1.110.293.01",()=>detail(23),steel),
  item(24,"VentStay","油箱通风支架","9A1.110.247.00",()=>detail(24),steel),
  item(25,"Valve","进气换向阀","7PP.906.270",()=>detail(25),0x96d5ff),
  item(26,"HoseHolder","软管支架","999.507.675.40",()=>detail(26)),
];

// Matched 107-010 head castings. Dimensions in car mm, X across the car,
// Z towards the belt. Keep the scanned left port centres as the datum.
// The remaining centres are measured on the installed donor, not PET scale.
type XZ = [number, number];
const intakeDeckY = 407.85;
const headSeats = [
  {
    left: true,
    ports: [[261.600,-1076.491],[260.706,-974.285],[260.683,-869.310]],
    taps: [[227.409,-1115.418],[287.139,-1048.635],[257.954,-1019.948],
      [259.988,-931.286],[291.239,-902.635],[246.410,-816.744]],
    // Z stations and the inboard/outboard edges of the cast land.
    land: [
      [-1125,226,231],[-1121,220,238],[-1114,219,247],[-1100,232,280],
      [-1080,236,291],[-1060,237,288],[-1048,242,296],[-1038,249,285],
      [-1020,248,269],[-1004,242,278],[-974,236,288],[-946,240,281],
      [-931,249,271],[-917,247,281],[-903,235,300],[-885,234,288],
      [-871,235,293],[-860,236,305],[-845,237,282],[-830,241,263],[-816,238,255],[-808,244,249],
    ],
  },
  {
    left: false,
    ports: [[-256.407,-1127.903],[-255.184,-1015.186],[-245.727,-912.471]],
    taps: [[-237.336,-1174.843],[-282.164,-1088.952],[-250.913,-1060.301],
      [-248.880,-971.639],[-278.065,-942.952],[-218.335,-876.169]],
    land: [
      [-1184,-240,-235],[-1178,-246,-230],[-1168,-253,-229],[-1151,-278,-231],
      [-1128,-284,-231],[-1104,-301,-233],[-1089,-291,-237],[-1078,-294,-241],
      [-1050,-292,-239],[-1031,-289,-233],[-1010,-305,-230],[-990,-296,-232],
      [-972,-294,-239],[-958,-286,-237],[-943,-287,-235],[-928,-280,-229],
      [-912,-292,-222],[-891,-290,-225],[-876,-289,-210],[-863,-282,-223],
      [-853,-278,-241],[-847,-269,-253],
    ],
  },
] satisfies { left: boolean; ports: XZ[]; taps: XZ[]; land: Point[] }[];

const registeredHeads = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

function registerHeads(block: THREE.BufferGeometry, native: THREE.Matrix4) {
  const cached = registeredHeads.get(block);
  if (cached) return cached;
  const inserts: THREE.BufferGeometry[] = [];
  const depth = 34;
  for (const {left, ports, taps, land} of headSeats) {
    const perimeter = [...land.map(([z,x]) => new THREE.Vector2(x,-z)),
      ...land.slice().reverse().map(([z,,x]) => new THREE.Vector2(x,-z))];
    const pad = new THREE.Shape(new THREE.SplineCurve([...perimeter,perimeter[0]])
      .getPoints(perimeter.length*4));
    const stops: THREE.Shape[] = [];
    for (const [i,[x,z]] of ports.entries()) {
      // Obround mouths, not circular bolt pockets. Preserve the left bores
      // below the new rim. The opposite bank has a recessed port floor.
      const r = left ? [16.75,17,17][i] : 17;
      const a = (left ? [25.3,24.5,26.3][i] : 25) - r;
      const port = new THREE.Shape();
      port.absarc(x,-z+a,r,0,Math.PI,false);
      port.absarc(x,-z-a,r,Math.PI,2*Math.PI,false);
      port.closePath();
      pad.holes.push(port);
      if (!left) stops.push(port);
    }
    for (const [x,z] of taps) {
      const hole = new THREE.Shape();
      hole.absarc(x,-z,2.65,0,Math.PI*2,false);
      pad.holes.push(hole);
      stops.push(hole);
    }
    const casting = new THREE.ExtrudeGeometry(pad, {
      depth:depth-1.2, bevelThickness:.6, bevelSize:.55, bevelSegments:2, curveSegments:10,
    }).translate(0,0,.6);
    const floors = new THREE.ShapeGeometry(stops,10).toNonIndexed();
    for (const geometry of [casting,floors]) {
      geometry.rotateX(-Math.PI/2).translate(0,intakeDeckY-depth,0)
        .scale(.001,.001,.001).applyMatrix4(native);
      inserts.push(geometry);
    }
  }

  // Work on a private copy only after all four GLB bindings succeeded.
  // Recess the old lips under the new seats, blending out at the perimeter.
  // Keep the original block available for failed loads and the Spyder path.
  const count = block.attributes.position.count;
  const extra = inserts.reduce((n,g) => n+g.attributes.position.count,0);
  const result = new THREE.BufferGeometry();
  for (const key of ["position","normal"]) {
    const data = new Float32Array(3*(count+extra));
    data.set(block.attributes[key].array);
    let offset = 3*count;
    for (const g of inserts) {
      data.set(g.attributes[key].array,offset);
      offset += g.attributes[key].array.length;
    }
    result.setAttribute(key,new THREE.BufferAttribute(data,3));
  }
  const p = result.getAttribute("position");
  for (let i=0;i<count;i++) {
    const y = 900*p.getY(i)+40;
    if (y<363) continue;
    const x = 900*p.getZ(i)-20, z = -930-900*p.getX(i);
    if (Math.abs(x)<195 || Math.abs(x)>315) continue;
    const {land} = headSeats[x>0 ? 0 : 1];
    const end = land.length-1;
    if (z<land[0][0]-10 || z>land[end][0]+10) continue;
    let j = 1;
    while (j<end && z>land[j][0]) j++;
    const [z0,a,b] = land[j-1], [z1,c,d] = land[j];
    const t = THREE.MathUtils.clamp((z-z0)/(z1-z0),0,1);
    const edge = Math.max(a+(c-a)*t-x,x-b-(d-b)*t,land[0][0]-z,z-land[end][0]);
    const weight = 1-THREE.MathUtils.smoothstep(edge,0,10);
    if (weight>0) p.setY(i,(y-(y-363)*.84*weight-40)/900);
  }
  const old = block.getIndex()!;
  const index = new Uint32Array(old.count+extra);
  index.set(old.array);
  for (let i=0;i<extra;i++) index[old.count+i]=count+i;
  result.setIndex(new THREE.BufferAttribute(index,1));
  // The rear right fixing extends past the old scan's bounds.
  if (block.boundingBox) {
    result.boundingBox = block.boundingBox.clone();
    for (const insert of inserts) {
      insert.computeBoundingBox();
      result.boundingBox.union(insert.boundingBox!);
    }
    result.boundingSphere = result.boundingBox.getBoundingSphere(new THREE.Sphere());
  }
  registeredHeads.set(block,result);
  return result;
}

// 107-010: keep each GLB buffer and its authored node transform intact.
// The fallback castings remain in use if the asset is absent or incomplete.
export function fitIntake107(guide: { parts: THREE.Mesh[]; block: THREE.BufferGeometry }, source: THREE.Group): boolean {
  const { parts } = guide;
  const targets = [
    ["BankL", "Intake_01-06"],
    ["BankR", "Intake_07-12"],
    ["Resonance", "Centre_plenum"],
    ["Throttle", "Throttle_body"],
  ] as const;
  const slots = new Map(parts.map(part => [part.name, part]));
  const bindings: [THREE.Mesh, THREE.Mesh][] = [];
  for (const [target, name] of targets) {
    const part = slots.get("Engine981__intake"+target);
    const node = source.getObjectByName(name);
    if (!part || !(node instanceof THREE.Mesh)) return false;
    bindings.push([part, node]);
  }

  // Inverse of pm-010-000's native frame, including the 40 mm layer lift.
  // This changes coordinate basis only. Placement in vehicle space is scale + translation.
  const native = new THREE.Matrix4().set(
    0,0,.9,-.02, 0,.9,0,.04, -.9,0,0,-.93, 0,0,0,1
  ).invert();
  // BankL: register the three runner sections to the left head as one unit.
  // Shared flat foot at y = 407.85 mm; no bank-local rotation or scaling.
  const scale = .822;
  const placement = new THREE.Matrix4().makeScale(scale,scale,scale)
    .setPosition(.005895939, (intakeDeckY - 373.3072*scale)*.001, -.928622155);
  guide.block = registerHeads(guide.block, native);
  source.updateMatrixWorld(true);
  for (const [part, node] of bindings) {
    part.geometry = node.geometry;
    part.updateMatrix();
    const matrix = part.matrix.clone().multiply(native).multiply(placement).multiply(node.matrixWorld);
    matrix.decompose(part.position, part.quaternion, part.scale);
    part.updateMatrix();
  }

  // Existing PET clips and sleeves are independent pick targets. Locate them
  // at the new mouths, without applying any offset to the four GLB nodes.
  const move = (label: string, offset: Point, factor = 1, pivot: Point = [0,0,0]) => {
    const part = slots.get("Engine981__intake"+label);
    if (!part) return;
    const center = v(...pivot).multiplyScalar(.001).applyMatrix4(native);
    const shift = v(...offset).multiplyScalar(.001).applyMatrix3(new THREE.Matrix3().setFromMatrix4(native));
    shift.addScaledVector(center,1-factor).multiply(part.scale).applyQuaternion(part.quaternion);
    part.position.add(shift);
    part.scale.multiplyScalar(factor);
    part.updateMatrix();
  };
  for (const side of [-1,1]) {
    const label = side > 0 ? "L" : "R";
    const old = socket(side);
    const mouth = side > 0 ? v(145,590.56,-955.60) : v(-149,590.56,-1002.73);
    for (const type of ["Upper","Lower","Sleeve"]) {
      move(type+label, mouth.clone().sub(old).toArray(),1.10,old.toArray());
    }
    move("Clip19"+label,[0,side>0 ? -27 : -33,0]);
    move("Clip20"+label,[0,side>0 ? -24 : -16.4,0]);
  }
  move("Reservoir",[0,-3,-7]);
  move("Pressure",[-10,-28,30]);
  move("Valve",[0,-27,0]);
  move("Bridge",[-10,-34,10]);

  // PET hardware above is authored in the original assembly frame. Carry
  // it to the same register once, leaving the four bound meshes untouched.
  const datum = .835485347;
  const hardwareFrame = new THREE.Matrix4().makeScale(datum,datum,datum)
    .setPosition(-.002118917, .098457305, -.908726469);
  // Measured on the fitted BankR bore, not the cover or a head bolt.
  // Convert its seat back to the hardware frame before the shared adjustment.
  const ventOffset = v(-209.196,601.412,-927.439).multiplyScalar(.001)
    .applyMatrix4(placement.clone().invert()).applyMatrix4(hardwareFrame)
    .multiplyScalar(1000).sub(ventSeat).toArray();
  for (const label of ["VentStay","CableHolder","HoseHolder"]) move(label,ventOffset);
  const adjustment = native.clone().multiply(placement).multiply(hardwareFrame.invert())
    .multiply(native.clone().invert());
  for (const part of parts) {
    if (!part.name.startsWith("Engine981__intake") || bindings.some(([mesh]) => mesh === part)) continue;
    part.applyMatrix4(adjustment);
  }
  return true;
}
