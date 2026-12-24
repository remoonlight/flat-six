import * as THREE from "three";
import { OilCasting } from "./engine-lubrication-981";

// 981-13 PET 105-000; WM 195019, 195519, 195819. Fitted car-space mm.
// +Z faces the belts. Reuse the 101-010 #13 pulley for #5, including its
// three holes. The bracket, pump and thermostat are separately selectable.
type XY = [number, number];
type Eye = [number, number, number];
type Profile105 = [number, number, number][];
const xyz = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
const X = xyz(1,0,0), Y = xyz(0,1,0), Z = xyz(0,0,1);
const pumpAxis = xyz(-130,180,0), regulatorAxis = xyz(-268,192,0);
const boltFan = (count:number, r:number, bore:number, start:number): Eye[] =>
  Array.from({length:count},(_,i)=>{
    const a=start+2*Math.PI*i/count;
    return [r*Math.cos(a),r*Math.sin(a),bore];
  });

class WaterCasting extends OilCasting {
  sleeve(c:THREE.Vector3,axis:THREE.Vector3,profile:Profile105,sides=24) {
    this.tube(profile.map(([d,r,h])=>[c.clone().addScaledVector(axis,d),r,h]),sides);
  }

  // u,v span the mounting face, not the vehicle floor.
  face(c:THREE.Vector3,u:THREE.Vector3,v:THREE.Vector3,depth:number,rim:XY[],holes:Eye[]=[],edge=.45) {
    const s=new THREE.Shape(rim.map(([x,y])=>new THREE.Vector2(x,y)));
    for(const [x,y,r] of holes) s.holes.push(new THREE.Path().absarc(x,y,r,0,Math.PI*2,true));
    const g=new THREE.ExtrudeGeometry(s,{depth:depth-2*edge,bevelEnabled:edge>0,
      bevelSize:edge,bevelThickness:edge,bevelSegments:1,curveSegments:10});
    const axis=u.clone().cross(v);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(u,v,axis).setPosition(c.clone().addScaledVector(axis,edge)));
    this.append(g);
  }

  // Profile the outline around the screw bosses instead of inserting bolts.
  casting(c:THREE.Vector3,r:number,bore:number,depth:number,ears:Eye[],size:number) {
    const rim:XY[]=[];
    for(let i=0;i<120;i++){
      const a=i*Math.PI/60,x=Math.cos(a),y=Math.sin(a);
      let radius=r;
      for(const [u,v] of ears){
        const d=Math.abs(x*v-y*u),h=x*u+y*v;
        if(h>0 && d<size*2) radius=Math.max(radius,h+(d<size*.72 ?
          Math.sqrt(size*size-d*d) : size*.7-(d-size*.72)*.85));
      }
      rim.push([radius*x,radius*y]);
    }
    this.face(c,X,Y,depth,rim,[[0,0,bore],...ears]);
  }

  web(a:THREE.Vector3,b:THREE.Vector3,width:number) {
    const delta=b.clone().sub(a);
    const g=new THREE.BoxGeometry(width,width,delta.length());
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z,delta.normalize()));
    const mid=a.clone().lerp(b,.5);
    this.append(g.translate(mid.x,mid.y,mid.z));
  }

  flow(path:THREE.Vector3[]) {
    const g=this.build(),pos=g.getAttribute("position"),travel=new Float32Array(pos.count);
    const segments=path.slice(1).map((p,i)=>new THREE.Line3(path[i],p));
    const q=xyz(0,0,0),hit=q.clone();
    for(let i=0;i<pos.count;i++){
      q.set(900*pos.getZ(i)-20,900*pos.getY(i)+40,-930-900*pos.getX(i));
      let best=Infinity,mm=0;
      for(const seg of segments){
        seg.closestPointToPoint(q,true,hit);
        const d=hit.distanceToSquared(q);
        if(d<best){best=d;travel[i]=mm+hit.distanceTo(seg.start);}
        mm+=seg.distance();
      }
    }
    g.setAttribute("coolantTravelMm",new THREE.BufferAttribute(travel,1));
    return g;
  }
}

// Form a shallow recess in the existing front casting rather than deleting
// triangles around the old pump silhouette. Work only on the viewer's copy.
// Return a car-space Z coordinate (the front face is at positive Z).
export function waterSeatZ(x:number,y:number,z:number) {
  // Short reliefs behind the two socket entries. The rest of each
  // longitudinal pipe runs below the scanned casting.
  if (y<210 && z> -851 && x> -177 && x< -100) {
    const d=Math.max(0,Math.abs(x+130)-23,y-199);
    const plane=-844+3*d;
    if (z>plane) z=plane+.012*(z-plane);
  }
  if (y<152 && z> -843 && x> -340 && x< -268) {
    const d=Math.max(0,Math.abs(x+303)-26,y-135);
    const plane=-837+3*d;
    if (z>plane) z=plane+.012*(z-plane);
  }
  // Seat the transverse gallery below the compressor and its right-hand
  // socket above the bypass. Keep the timing cover topology intact.
  if (x> -190 && (x> -170 || y<414) && x<215 && y>358 && y<463 && z> -790) {
    const margin=Math.max(0,365-y,y-442,-x-181,x-203);
    const plane=-782+margin*5;
    if (z>plane) z=plane+.013*(z-plane);
  }
  if (x>104 && x<303 && y<401 && z> -744) {
    const edge=Math.max(0,113-x,x-(y<231?288:231),82-y);
    const plane=-735+edge*4;
    if (z>plane) z=plane+.015*(z-plane);
  }
  if (x< -415 || x> -32 || y>397 || z< -872) return z;
  const u=x-pumpAxis.x,v=y-pumpAxis.y;
  let limit=Infinity;
  // Pump chamber, upper arm, lower hose boss and the two mounting ears.
  const chamber=Math.sqrt(u*u+v*v);
  if (chamber<104) limit=-784+Math.max(0,chamber-80)*4.5;
  if (v>30 && u> -96 && u<85) {
    const edge=Math.max(0,v-196,u-60,-u-Math.max(53,.66*v-40));
    limit=Math.min(limit,-778+5*edge);
  }
  if (y<170 && u> -110 && u<65)
    limit=Math.min(limit,-792+5*Math.max(0,y-146,-85-u,u-45));
  // The thermostat and its rear elbow need different pocket depths.
  const dx=x+268,dy=y-192;
  if (dx> -102 && dx<108 && y<270) {
    const edge=Math.max(0,Math.abs(dx)-56,dy-53);
    limit=Math.min(limit,-788+4*edge);
    const elbow=Math.max(0,-dx-40,dx-69,Math.abs(dy)-40);
    limit=Math.min(limit,-842+3*elbow);
  }
  if (x< -290 && y>165 && y<267)
    limit=Math.min(limit,-743+4*Math.max(0,-x-393,y-241,188-y));
  // Retain a little depth in the scan relief, including at the blend edge.
  return z>limit ? limit+(z-limit)*.012 : z;
}

const pumpEars:Eye[]=[[-66,17,4.5],[-34,57,3.9],[44,50,3.9],[68,-4,4.5],[27,-62,4],[-34,-59,4]];
const pumpPoint=(u:number,v:number,z:number)=>xyz(pumpAxis.x+u,pumpAxis.y+v,z);

// #1: the upper arm is behind the tensioner, not a second tensioner.
function pumpCarrier1(){
  const p=new WaterCasting();
  p.casting(pumpPoint(0,0,-753),66,46,27.9,pumpEars,10);
  p.sleeve(pumpAxis,Z,[[-775,41,21],[-771,47,21],[-755,54,25],[-751,54,26]],36);
  p.face(pumpPoint(0,0,-754),X,Y,19,
    [[-53,43],[-31,102],[-70,168],[-68,186],[-52,193],[46,193],[57,184],[53,54],[29,42],[0,53]],
    [[-57,180,5],[-14,180,5],[45,180,5],[-16,98,4]]);
  for(const [x,y,r] of [[-57,180,10],[-14,180,10],[45,180,10],[-16,98,9]])
    p.sleeve(pumpPoint(x,y,0),Z,[[-776.9,r,5.2],[-740,r,5.2],[-731,r+1,5.2]],16);
  for(const [a,b,c,d] of [[-57,180,-14,180],[-14,180,45,180],[45,180,45,40],[-57,180,-16,98],
    [-16,98,45,60],[-16,98,45,98],[-16,98,-39,48],[-14,180,45,145]]) {
    const start=pumpPoint(a,b,-734),end=pumpPoint(c,d,-734);
    const along=end.clone().sub(start).normalize();
    p.web(start.addScaledVector(along,7),end.addScaledVector(along,-7),5);
  }
  p.sleeve(xyz(-131,0,-754),Y,[[106.2,25,17],[125,25,17],[135,28,17]],20);
  p.face(xyz(-131,113,-754),X,Z,6.8,[[-33,-7],[-24,-20],[16,-22],[34,-6],[32,13],[6,22],[-24,19]],
    [[0,0,17],[-26,0,3.4],[26,0,3.4]]);
  return p.build();
}

// #3: tapered bearing tower, cast radial ribs and the three-hole drive flange.
function waterPump3(){
  const p=new WaterCasting();
  p.casting(pumpPoint(0,0,-725),63,41,9,pumpEars,9.6);
  p.sleeve(pumpAxis,Z,[[-747,38,12],[-727,39,12],[-724,44,14],[-717,55,14],
    [-714,54,14],[-712,47,14],[-700,36,14],[-687,23,12],[-676,21,11],[-674,20,11]],36);
  for(let k=0;k<12;k++){
    const a=k*Math.PI/6,dir=xyz(Math.cos(a),Math.sin(a),0),side=Z.clone().cross(dir);
    p.face(pumpPoint(0,0,-716).addScaledVector(side,1.65),dir,Z,3.3,
      [[18,0],[48,0],[47,5],[42,10],[23,35],[18,36]],[],.35);
  }
  p.casting(pumpPoint(0,0,-676),34,9.5,12.4,boltFan(3,26.3,4.5,-Math.PI/2),6);
  p.sleeve(pumpAxis,Z,[[-723,11,5],[-665,11,5],[-664,8.3,5],[-653,8.3,5]]);
  return p.build();
}

// #27: folded support using the two bottom pump lugs.
function pumpStay27(){
  const p=new WaterCasting();
  p.face(pumpPoint(0,0,-711.5),X,Y,4,[[-44,-55],[-39,-50],[21,-52],[34,-57],[35,-66],[30,-71],
    [-29,-73],[-61,-84],[-68,-79],[-65,-72],[-43,-64]],[[27,-62,3.8],[-34,-59,3.8],[-60,-77,3.3]]);
  for (const [u,v] of [[-34,-59],[27,-62]])
    p.sleeve(pumpPoint(u,v,0),Z,[[-715.8,7,4.3],[-711.4,7,4.3]],16);
  p.face(pumpPoint(-28,-69,-708.5),X,Z,3,[[-10,0],[55,0],[49,5],[36,9],[6,9]]);
  return p.build();
}

// #13: the lower water guide bridges the two banks below the belt side
// of the crankcase (WM lower coolant guide, Fig. 8). Left flange mates #1.
function lowerGuide13(){
  const p=new WaterCasting();
  const path=[xyz(-131,106,-754),xyz(-131,103,-754),xyz(-130,96,-754),xyz(-127,90,-754),xyz(-122,85,-754),
    xyz(-115,82,-754),xyz(-108,81,-754),xyz(83,88,-764),xyz(100,90,-765),
    xyz(117,97,-766),xyz(128,107,-767),xyz(134,122,-768),xyz(135,139.3,-768)];
  p.tube(path.map(q=>[q,19,15.4]),16);
  p.face(path[0],X,Z,7,[[-33,-7],[-24,-20],[16,-22],[34,-6],[32,13],[6,22],[-24,19]],
    [[0,0,15.9],[-26,0,3.4],[26,0,3.4]]);
  p.face(path[path.length-1],X,Z,8,[[0,-29],[27,-14],[32,8],[24,19],[-21,24],[-32,9],[-24,-13]],
    [[0,0,16],[0,-22,3.5],[24,10,3.5],[-24,10,3.5]]);
  p.web(xyz(-101,64,-755),xyz(87,71,-764),5);
  p.sleeve(xyz(86,88,0),Z,[[-748,10,5],[-735,9.8,5]],14);
  return p.flow(path);
}

const regulatorPoint=(u:number,v:number,z:number)=>xyz(regulatorAxis.x+u,regulatorAxis.y+v,z);
const regulatorEars:Eye[]=[[45,0,3.6],[-23,39,3.6],[-23,-39,3.6]];
const bypassSeat=xyz(-235,98,-675);

// #28: do not embed a second #20 in the replacement housing.
function guideCase28(){
  const p=new WaterCasting();
  p.sleeve(regulatorAxis,Z,[[-765,31,18.5],[-758,32,18.5],[-748,39,21],
    [-739,41,30],[-727,43,34],[-698,43,34],[-695,46,34],[-691,46,34],[-690,43,34],[-679,43,34]],36);
  p.casting(regulatorPoint(0,0,-688),43,34.5,9,regulatorEars,8);
  p.casting(regulatorPoint(0,0,-765),29,19,8,boltFan(3,29,3.6,Math.PI/2),8);
  p.sleeve(xyz(0,222,-725),X,[[-319,17,12],[-311,17,12],[-297,18,12],[-292,19,12]],20);
  p.sleeve(xyz(0,199,-726),X,[[-319,7.5,3.6],[-301,7.5,3.6]],14);
  // PET 105-010/31 mates to the forward neck below the thermostat cover.
  p.tube([[xyz(-286,156,-716),20,15],[xyz(-298,145,-695),20,15],
    [xyz(-299,145,-671),19,15],[xyz(-299,145,-651),19,15],
    [xyz(-299,145,-649),21,15],[xyz(-299,145,-643.4),21,15]],18);
  // Separate hose mouth on the underside and a smaller bypass socket.
  p.tube([[regulatorPoint(0,-31,-724),25,20],[regulatorPoint(0,-52,-725),25,20],
    [regulatorPoint(-3,-65,-730),26,20],[regulatorPoint(-10,-73,-742),28,21],
    [regulatorPoint(-19,-76,-756),28,21],[regulatorPoint(-23,-77,-762),31,21],
    [regulatorPoint(-26,-78,-767),31,21]],22);
  p.tube([[regulatorPoint(0,-41,-711),21,16],[xyz(-268,127,-695),21,16],
    [xyz(-263,109,-681),21,16],[xyz(-255,101,-676),21,16],
    [xyz(-247,98,-675),22,17],[bypassSeat,22,17]],18);
  p.sleeve(xyz(0,122,-675),X,[[-253,8,3.4],[-235,8,3.4]],14);
  p.sleeve(xyz(-275,0,-737),Y,[[79,11,6.5],[103,12,6.5]],16);
  for(const u of [-15,15])p.web(regulatorPoint(u,-36,-709),regulatorPoint(u,-55,-724),4);
  return p.build();
}

// #11: three-hole face against the back of #28. Short moulded elbow.
function regulatorElbow11(){
  const p=new WaterCasting();
  const path=[regulatorPoint(0,0,-765.2),regulatorPoint(0,0,-778),regulatorPoint(0,0,-789),
    regulatorPoint(4,0,-799),regulatorPoint(11,0,-807),regulatorPoint(21,0,-812),
    regulatorPoint(32,0,-814),regulatorPoint(47,0,-814),regulatorPoint(58,0,-814),regulatorPoint(68,0,-814)];
  p.tube(path.map((q,i)=>[q,i<2 || i>6 ? 24:21,17.8]),18);
  p.casting(regulatorPoint(0,0,-773.2),29,18,8,boltFan(3,29,3.6,Math.PI/2),8);
  p.sleeve(xyz(0,192,-814),X,[[-222,25,18],[-218,26,18],[-210,26,18],[-200,24,18]],18);
  return p.flow(path.slice().reverse());
}

// #20: thermostat cartridge, front cap and bridge only. No spring or seal.
function thermostat20(){
  const p=new WaterCasting();
  p.sleeve(regulatorAxis,Z,[[-746,16,7],[-741,16,7],[-738,19,8],[-732,19,8],[-731,16,8],
    [-711,16,8],[-707,23,8],[-704,27,8],[-682,31,8],[-679,32,8],[-672,35,9],[-668,31,9]],32);
  p.casting(regulatorPoint(0,0,-678.9),41,27,8,regulatorEars,7.5);
  p.sleeve(regulatorAxis,Z,[[-672,17,5],[-666,17,5],[-663,14,5],[-652,13,5]],20);
  for(const [x,y] of regulatorEars){
    p.web(regulatorPoint(x*.25,y*.25,-665),regulatorPoint(x*.8,y*.8,-670),5);
    p.sleeve(regulatorPoint(x,y,0),Z,[[-671,7.5,3.8],[-658,7.5,3.8]],16);
  }
  return p.build();
}

// #21: folded heat shield. Two diagonally opposed mounting tabs.
function regulatorShield21(){
  const p=new WaterCasting();
  p.face(regulatorPoint(0,0,-649),X,Y,2.4,[[-35,-26],[34,-26],[34,19],[24,26],[-35,26]]);
  for(const y of [-24,26])
    p.face(regulatorPoint(0,y,-658),X,Z,2.3,[[-35,0],[29,0],[34,6],[34,11],[-35,11]]);
  p.face(regulatorPoint(0,0,-657.8),X,Y,2.3,[[-30,-22],[-15,-22],[-15,-39],[-19,-45],[-28,-45],[-30,-41]],[[-23,-39,3.6]]);
  p.face(regulatorPoint(0,0,-657.8),X,Y,2.3,[[28,-7],[45,-7],[52,-2],[52,4],[46,8],[28,8]],[[45,0,3.6]]);
  p.web(regulatorPoint(31,0,-656),regulatorPoint(31,0,-648),2.3);
  return p.build();
}

// #24: early (-28.01.2015) bypass line, not the later .33 revision.
// WM 195519 Fig. 1, lower pipe. The two brackets are integral ears.
function bypassPipe24(){
  const p=new WaterCasting();
  const path=[bypassSeat.clone().addScaledVector(X,-11),xyz(-235,98,-675),xyz(-232,98,-675),
    xyz(-226,98,-675),xyz(-216,98,-675),xyz(-193,96,-675),xyz(-173,91,-674),
    xyz(-128,84,-670),xyz(-109,83,-670),xyz(-88,84,-673),xyz(-37,86,-689),
    xyz(-14,87,-692),xyz(95,89,-690),xyz(131,91,-689),xyz(151,92,-689),
    xyz(154,92,-689),xyz(158,92,-689),xyz(164,92,-689)];
  const radii=[15.4,15.4,18.5,18.5,15.8,15.8,15,15,15,15,15,15,15,15,15,16.5,16.5,15];
  p.tube(path.map((q,i)=>[q,radii[i],12.5]),16);
  p.sleeve(xyz(0,122,-675),X,[[-234.8,7.5,3.6],[-228,7.5,3.6]],14);
  p.web(xyz(-231,111,-675),xyz(-231,116,-675),4.5);
  p.face(xyz(78,100,-689),X,Y,5,[[-13,0],[12,0],[24,13],[21,19],[12,20]],[[16,13,3.5]]);
  return p.flow(path.slice().reverse());
}

function waterTee30(){
  const p=new WaterCasting();
  const path=[xyz(-389,222,-725),xyz(-385,222,-725),xyz(-382,222,-725),xyz(-379,222,-725),
    xyz(-351,222,-725),xyz(-331,222,-725),xyz(-324,222,-725),xyz(-320.1,222,-725),xyz(-319.6,222,-725),xyz(-314,222,-725)];
  const radii=[11,12.2,12.2,11,11,12,15,15,11.5,11.5];
  p.tube(path.map((q,i)=>[q,radii[i],8.8]),14);
  const branchStart=p.positions.length/3;
  p.sleeve(xyz(-351,222,0),Z,[[-717,10,7.6],[-697,10,7.6],[-694,11,7.6],[-691,11,7.6],[-688,10,7.6]],14);
  const branchEnd=p.positions.length/3;
  p.face(xyz(-325,222,-725),Y,Z,5.5,[[-30,-4],[-26,-8],[-9,-11],[0,-12],[0,12],[-27,8],[-30,4]],
    [[-23,0,3.6]]);
  // Advance the side branch independently to its junction with the main bore.
  const g=p.flow(path),pos=g.getAttribute("position"),travel=g.getAttribute("coolantTravelMm");
  const junction=path[0].distanceTo(path[4]);
  for(let i=branchStart;i<branchEnd;i++)
    travel.setX(i,junction-(-930-900*pos.getX(i)+725));
  return g;
}

function waterPart(id:number|string,key:string,name:string,oem:string,geometry:()=>THREE.BufferGeometry,
    color:number,metalness:number,roughness:number,alternate=""){
  return {target:"Engine981__"+key,pos:typeof id==="number" ? "105-000 · "+id : id,name,oem,alternate,geometry,
    color,metalness,roughness,successor:null,eur:undefined};
}

// 105-003, WM 195919, figures 2/3/6. The front cross-member doubles as
// the coolant gallery. It passes behind the belt, not in its running plane.
const carrierSleeves:XY[]=[[-159,390],[-126,423],[-38,390],[84,390],[127,426]];
const socketEyes:XY[]=[[149,426],[188,398],[137,380]];
const alongZ=(p:WaterCasting,eyes:XY[],a:number,b:number,r:number,h:number)=>{
  for(const [x,y] of eyes) p.sleeve(xyz(x,y,0),Z,[[a,r,h],[b,r,h]],16);
};

function galleryCarrier(){
  const p=new WaterCasting();
  // Cast upper saddle, opening under the compressor, and triangular outlet.
  p.face(xyz(0,0,-770),X,Y,31,
    [[-178,389],[-174,402],[-148,407],[-138,430],[-126,435],[-104,433],[-97,424],
     [-48,416],[-25,420],[2,420],[18,409],[42,405],[65,406],[83,415],[100,430],
     [129,436],[153,435],[197,405],[199,389],[187,379],[139,369],[116,379],
     [73,377],[37,382],[0,383],[-32,380],[-80,382],[-132,379],[-169,380]],
    [...carrierSleeves.map(([x,y]):Eye=>[x,y,3.5]),...socketEyes.map(([x,y]):Eye=>[x,y,4.8]),[160,401,17]]);
  alongZ(p,carrierSleeves,-774,-732,9,3.6);
  alongZ(p,socketEyes,-773,-734,9.5,4.8);
  for(const y of [389,402]){
    const edge=[[-146,y+4],[-83,y+3],[-53,y+6],[1,y+4],[54,y],[111,y+2],[138,y+9]];
    for(let i=1;i<edge.length;i++){
      const [a,b]=edge[i-1],[c,d]=edge[i];
      p.web(xyz(a,b,-738),xyz(c,d,-738),4);
    }
  }
  for(const x of [-110,-31,90]){
    p.sleeve(xyz(x,0,-752),Y,[[401,11,4.4],[419,11,4.4],[421,10,4.4]],16);
  }
  p.sleeve(xyz(160,401,0),Z,[[-743,21,17],[-733,21,17]],24);
  return p.build();
}

// Five separate 6 x 10 locating sleeves. Leave the centre bores open.
function carrierPin(index:number) {
  const p=new WaterCasting();
  alongZ(p,[carrierSleeves[index]],-778,-768,3,1.95);
  return p.build();
}

const thermalX=219, thermalZ=-689;
function coolantSocket(){
  const p=new WaterCasting();
  p.face(xyz(0,0,-732.8),X,Y,11,
    [[129,380],[140,427],[147,434],[157,433],[196,402],[197,395],[191,389],[137,371]],
    [[160,401,16],...socketEyes.map(([x,y]):Eye=>[x,y,4.5])]);
  p.tube([[xyz(160,401,-732.8),20,16],[xyz(160,401,-715),20,16],
    [xyz(160,397,-703),20,16],[xyz(160,389,-694),20,16],[xyz(160,376,-690),20,16],
    [xyz(160,313,-690),20,16],[xyz(157,295,-690),20,16],[xyz(143,265,-690),20,16],
    [xyz(137,243,-690),20,16],[xyz(137,186,-690),20,16],[xyz(137,183,-690),24,19],
    [xyz(137,166,-690),24,19],[xyz(137,164,-690),26,19],[xyz(137,159,-690),26,19]],18);
  p.tube([[xyz(170,292,-690),15,12],[xyz(193,274,-690),15,12],[xyz(210,256,-690),15,12],
    [xyz(217,241,thermalZ),16,12],[xyz(thermalX,222,thermalZ),18,14.9],[xyz(thermalX,209,thermalZ),19,15]],16);
  p.face(xyz(thermalX,217,thermalZ),X,Z,8,
    [[-32,-7],[-9,-19],[10,-19],[32,-7],[32,6],[10,20],[-8,20],[-32,7]],
    [[0,0,15],[-25,0,3.6],[25,0,3.6]]);
  // Vent nipple for 105-005 #10, coaxial with the enlarged hose end.
  p.sleeve(xyz(160,0,-687),Y,[[402,6,3.4],[417,6,3.4],[418,4.8,3.4],[431,4.8,3.4]],14);
  p.web(xyz(154,211,-696),xyz(200,226,-696),6);
  p.web(xyz(151,188,-691),xyz(183,197,-691),6);
  p.sleeve(xyz(183,0,-691),Y,[[187,8,3.4],[201,8,3.4]],14);
  return p.build();
}

// #9 control valve, including the vacuum actuator but not its feed line.
function thermalValve(){
  const p=new WaterCasting(),body=xyz(thermalX,0,thermalZ);
  p.sleeve(body,Y,[[138,15,12],[140,16,12],[144,16,12],[146,15,12],[161,15,12],
    [163,21,12],[169,23,12],[194,23,12],[201,20,13],[208.8,19,13],[209,13.6,12],[218,13.6,12]],20);
  p.face(xyz(thermalX,208.8,thermalZ),X,Z,7.5,
    [[-32,-7],[-10,-19],[9,-19],[32,-6],[32,6],[10,19],[-12,19],[-32,7]],
    [[0,0,13],[-25,0,3.6],[25,0,3.6]]);
  p.sleeve(xyz(0,181,thermalZ),X,[[201,17,5],[233,17,5],[240,23,5],[257,23,5],
    [258,25,5],[262,25,5],[269,20,5],[274,12,5],[275,5,2],[285,4,2]],20);
  p.web(xyz(204,169,-674),xyz(204,195,-674),4);
  return p.build();
}

// #6 slips onto both the valve and the existing 105-000 #24 rolled end.
function thermalHose(){
  const p=new WaterCasting();
  const path=[xyz(thermalX,153,thermalZ),xyz(thermalX,146,thermalZ),xyz(thermalX,137,thermalZ),
    xyz(219,124,-689),xyz(216,111,-689),xyz(209,101,-689),xyz(199,95,-689),xyz(186,92,-689),
    xyz(165,92,-689),xyz(158,92,-689),xyz(148,92,-689),xyz(143,92,-689)];
  p.tube(path.map((q,i)=>[q,i<3?20:i>=8?20.5:18,i<3?16.6:i>=8?17:14.5]),14);
  return p.flow(path.slice().reverse());
}

const water003 = [
  waterPart("105-003 · 1","coolantSocket","冷却液接头","9A1.106.034.31",coolantSocket,0x373c40,.06,.61),
  waterPart("105-003 · 6","thermalHose","热管理旁通软管","9A1.106.617.31",thermalHose,0x202326,0,.82,"下接 105-003 · 4（105-000 · 24）。"),
  waterPart("105-003 · 9","thermalValve","热管理控制阀","9A1.106.555.03",thermalValve,0x96d5ff,.13,.47),
  waterPart("105-003 · 12","galleryCarrier","机组支架（水道横梁）","9A1.102.013.00",galleryCarrier,0x9da2a6,.65,.44),
  ...carrierSleeves.map((_,i)=>waterPart("105-003 · 15 · "+(i+1),"carrierPin"+(i+1),"机组支架定位套筒 "+(i+1),"999.095.063.03",
    ()=>carrierPin(i),0x898e94,.78,.36,"6 × 10 mm")),
];

// 105-005, #9. PET and WM figs 19/20, 6/7 and the group 19 installation
// drawing define the interfaces. Positions and diameters are fits in car mm.
const feedSocket=xyz(-261,246,-1180), returnSocket=xyz(-307,246,-1180);
// The upper necks project across the car, perpendicular to the PDK outlets.
// Keep the heater, its bracket and the short hose on one inclined axis.
const outlet=xyz(.81,.586,0).normalize(),rise=Z.clone().cross(outlet);
const heaterOrigin=xyz(-256,415,-1209);
const lowerOrigin=xyz(-242,362,-1208);
const bleedAxis=xyz(.97,.41,.72).normalize();
const bleedSeat=lowerOrigin.clone().addScaledVector(outlet,-19);
const bleedOrigin=bleedSeat.clone().addScaledVector(bleedAxis,43);
function collectorFeed(){
  const p=new WaterCasting();
  const path=[xyz(-130,180,-766),xyz(-130,180,-773),xyz(-130,180,-778),
    xyz(-130,180,-793),xyz(-130,176,-805),xyz(-130,168,-813),xyz(-130,156,-817),
    xyz(-130,128,-818),xyz(-137,111,-822),xyz(-151,101,-834),xyz(-166,99,-853),
    xyz(-169,99,-871),xyz(-169,99,-931),xyz(-174,99,-947),xyz(-186,99,-963),
    xyz(-192,99,-978),xyz(-193,99,-1048),xyz(-200,99,-1070),xyz(-221,99,-1091),
    xyz(-246,100,-1112),xyz(-258,105,-1131),xyz(-261,115,-1150),xyz(-261,131,-1168),
    xyz(-261,152,-1178),xyz(-261,171,-1180),xyz(-261,207,-1180),
    xyz(-261,215,-1180),xyz(-261,222,-1180),xyz(-261,242,-1180),feedSocket];
  p.tube(path.map((q,i)=>{
    const end=path.length-1-i;
    return [q,i<3?20.35:end===0?18:end<3?17:13.2,end<3?13.4:10.5];
  }),16);
  for(const [x,z] of [[-169,-907],[-193,-1027]]){
    p.face(xyz(x,106,z),X,Z,4,[[9,-7],[28,-7],[33,0],[28,7],[9,7]],[[25,0,3.5]]);
  }
  return p.flow(path);
}

function collectorReturn(){
  const p=new WaterCasting();
  // Same axis as the outlet lip on 105-000 #28.
  const lip=regulatorPoint(-26,-78,-767),out=xyz(-3,-1,-5).normalize();
  const seat=(t:number)=>lip.clone().addScaledVector(out,t);
  const path=[seat(-14),seat(-8),seat(-1),seat(4),seat(11),seat(19),xyz(-307,104,-796),
    xyz(-308,97,-812),xyz(-302,94,-831),xyz(-284,94,-851),xyz(-272,94,-874),
    xyz(-267,94,-892),xyz(-267,94,-1068),xyz(-278,94,-1093),xyz(-296,96,-1122),
    xyz(-306,110,-1145),xyz(-307,135,-1165),xyz(-307,160,-1177),xyz(-307,188,-1180),
    xyz(-307,205,-1180),xyz(-307,211,-1180),xyz(-307,219,-1180),xyz(-307,242,-1180),returnSocket];
  p.tube(path.map((q,i)=>{
    const end=path.length-1-i;
    return [q,i<4?19.5:end===0?24:end<3?23:18.8,end<3?19:15.4];
  }),18);
  p.face(xyz(-267,105,-1044),X,Z,5,[[14,-8],[30,-8],[37,-3],[37,4],[30,8],[14,8]],[[29,0,3.6]]);
  return p.flow(path.slice().reverse());
}

function collectorHousing(){
  const p=new WaterCasting();
  // Unequal insertion ends. The two recessed seats are part of the moulding,
  // not the service seals. The smaller leg carries the lower PDK take-off.
  for(const [s,r,h,level] of [[feedSocket,12.7,10,274],[returnSocket,18.3,15,311]] as const){
    const insert:Profile105=[[-23,r-.7,h],[-21,r,h],[-18,r,h],[-17,r-1.3,h],[-13,r-1.3,h],
      [-12,r,h],[-9,r,h],[-8,r-1.3,h],[-4,r-1.3,h],[-3,r,h],[1,r,h],[1.5,r+5,h],[5,r+5,h],[6,r+3,h]];
    const leg:[THREE.Vector3,number,number][]=insert.map(([y,outer,bore])=>[s.clone().addScaledVector(Y,y),outer,bore]);
    const elbow=s===feedSocket
      ? [xyz(-261,324,-1180),xyz(-261,338,-1182),xyz(-260,348,-1195),xyz(-255,353,-1208)]
      : [xyz(-307,350,-1180),xyz(-306,364,-1180),xyz(-301,376,-1191),xyz(-290,385,-1203),xyz(-277,400,-1209)];
    for(const center of elbow)leg.push([center,r+3,h]);
    p.tube(leg,24);
    const c=xyz(s===feedSocket?s.x:s.x+9,level,s.z);
    p.sleeve(c,Z,[[-53,17,14],[-51,18,13.5],[-48,18,13.5],[-47,16.5,13],
      [-44,16.5,13],[-43,18,13],[-16,18,13],[-6,17,12]],20);
    for(const angle of [-.66,.66,2.48,3.8]){
      const edge=c.clone().add(xyz(17.6*Math.cos(angle),17.6*Math.sin(angle),0));
      p.web(edge.clone().addScaledVector(Z,-43),edge.addScaledVector(Z,-9),2.4);
    }
  }

  // Cast shelf on the crankcase side with two unobstructed vertical holes.
  p.face(xyz(-284,305,-1180),X,Z,9,[[-39,0],[37,0],[37,26],[34,33],[27,37],
    [21,37],[12,34],[-12,34],[-20,38],[-28,38],[-36,33],[-39,26]],[[24,28,4.5],[-24,28,4.5]]);
  for(const x of [-308,-260]){
    p.sleeve(xyz(x,0,-1152),Y,[[292,9,4],[307,9,4]],16);
    p.face(xyz(x+(x<-284?15:-12),305,-1180),Z,Y,3,[[2,-2],[29,-2],[29,2],[8,32],[2,32]]);
  }

  // Heater face: two side-by-side bosses share an obround pad;
  // the third neck is below it. No removable #16 plugs or #17 clips.
  const face=heaterOrigin;
  const rim:XY[]=[];
  for(const side of [1,-1]){
    for(let i=-8;i<=8;i++){
      const a=i*Math.PI/16;
      rim.push([side*(22+23*Math.cos(a)),side*23*Math.sin(a)]);
    }
  }
  const back=face.clone().addScaledVector(outlet,-6);
  p.face(back.clone().addScaledVector(Z,-22),Z,rise.clone().negate(),6,rim,[[-22,0,13.6],[22,0,10.6]]);
  p.sleeve(face,outlet,[[-31,22,10],[-5,22,10],[0,21,10]],22);
  p.sleeve(face.clone().addScaledVector(Z,-44),outlet,[[-34,18,13],[-29,21,13],
    [-6,21,13],[0,17,13],[4,18,13],[7,17,13]],22);
  p.sleeve(face.clone().addScaledVector(outlet,-22),Z,[[-45,17,11],[-34,20,11],[-9,20,11],[0,17,11]],20);
  for(const z of [-31,-23,-15])
    p.face(face.clone().addScaledVector(Z,z),outlet,rise,2.5,[[5,-18],[0,-22],[0,22],[5,18]]);
  p.sleeve(lowerOrigin,outlet,[[-28,16,10],[-8,17,10],[-6,20,10],[0,20,10]],20);
  p.face(xyz(-271,350,-1205),X,Y,4,[[-26,25],[9,-8],[20,5],[7,59],[-20,52]]);
  for(const c of [face,lowerOrigin]){
    p.sleeve(c,outlet,[[0,14,10],[7,14,10],[9,13,10],[20,13,10],
      [21,14,10],[24,14,10],[26,12.8,10]],20);
  }
  p.sleeve(bleedSeat,bleedAxis,[[0,11,6],[16,11,6],[22,8,5]],16);
  p.sleeve(bleedOrigin,bleedAxis,[[-21,8,4],[-14,8,4],[-12,6,4],[-5,6,4],[-4,6.6,4],[-2,6.6,4],[0,6,4]],14);
  return p.build();
}

// #10 coolant vent: distributor to the belt side over the crankcase
// ventilation run (WM p.3679). The two formed ends are part of the line.
function ventLine(){
  const p=new WaterCasting();
  const path=[bleedOrigin.clone().addScaledVector(bleedAxis,-8),bleedOrigin,
    bleedOrigin.clone().addScaledVector(bleedAxis,7),xyz(-214,377,-1180),
    xyz(-204,396,-1173),xyz(-199,417,-1174),xyz(-188,431,-1158),
    xyz(-177,447,-1141),xyz(-166,466,-1111),xyz(-155,479,-1094),
    // Follow the valley under the resonance chamber, ahead of the crossover.
    xyz(-145,499,-1081),xyz(-136,510,-1077),xyz(-126,516,-1066),
    xyz(-110,516,-1034),xyz(-102,515,-980),xyz(-96,519,-924),
    xyz(-86,521,-879),xyz(-50,529,-853),xyz(-9,541,-838),xyz(25,566,-839),
    xyz(42,592,-812),xyz(49,593,-783),xyz(70,577,-759),xyz(108,557,-741),
    xyz(142,538,-724),xyz(150,501,-699),xyz(153,469,-690),
    xyz(155,451,-688),xyz(160,434,-687),xyz(160,419,-687)];
  p.tube(path.map((q,i)=>[q,i<3?9:i>=path.length-3?7.5:6,i<3?7:i>=path.length-3?5.4:4.2]),12);
  return p.flow(path);
}

// Heating circuit, not the two same-SKU gearbox valve stations in PET 360-000.
const valveX=outlet.clone().negate(),valveY=rise.clone().negate();
const heaterValveAt=heaterOrigin.clone().addScaledVector(outlet,106);
const heaterPoint=(x:number,y:number,z:number)=>heaterValveAt.clone()
  .addScaledVector(valveX,x).addScaledVector(valveY,y).addScaledVector(Z,z);
function heaterRegulator(){
  const p=new WaterCasting();
  p.sleeve(heaterValveAt,valveX,[[-49,12,9.5],[-47,13,9.5],[-44,13,9.5],[-43,12,9.5],
    [-22,12,9.5],[-20,18,9.5],[-16,20,9.5],[16,20,9.5],[20,18,9.5],[22,12,9.5],
    [41,12,9.5],[42,13,9.5],[45,13,9.5],[47,12,9.5]],18);
  p.sleeve(heaterValveAt,Z,[[-76,1.45,1.05],[-68,1.45,1.05],[-66,3.3,1.9],[-63,8,2],[-60,15,2],
    [-57,20,2],[-52,24,2],[-45,25,2],[-40,25,2],[-39,28,2],[-35,28,2],
    [-34,24,2],[-28,23,2],[-24,18,2],[-22,12,2],[-13,12,2]],24);
  for(const u of [-13,13])p.web(heaterPoint(u,-14,-11),heaterPoint(u,-22,-34),3);
  p.sleeve(heaterValveAt,valveY,[[-27,9,3.8],[-17,10,3.8]],16);
  return p.build();
}

function heaterSupply(){
  const p=new WaterCasting();
  const path=[8,12,28,32,54,58,75,80].map(d=>heaterOrigin.clone().addScaledVector(outlet,d));
  p.tube(path.map((q,i)=>[q,i<3?18.5:i>4?17.5:16.5,i<3?14.6:13.7]),16);
  return p.flow(path);
}

function heaterReturn(){
  const p=new WaterCasting();
  // Leave the valve on its original axis, then drop behind the collector
  // instead of carrying the heater supply over the intake manifold.
  const path=[heaterPoint(-24,0,0),heaterPoint(-49,0,0),heaterPoint(-63,0,0),
    xyz(-106,517,-1219),xyz(-96,522,-1238),xyz(-96,518,-1263),
    xyz(-109,506,-1291),xyz(-136,488,-1311),xyz(-178,470,-1323),
    xyz(-228,457,-1327),xyz(-275,445,-1323),xyz(-311,437,-1315),
    xyz(-336,432,-1310),xyz(-350,427,-1306.5),xyz(-364,422,-1303)];
  p.tube(path.map((q,i)=>[q,i<2?17.2:i>=path.length-3?19.6:16.5,i<2?13.6:12.7]),16);
  // The following 813-000 hard line starts at zero on the 144 mm pulse.
  const g=p.flow(path),travel=g.getAttribute("coolantTravelMm");
  const length=path.slice(1).reduce((sum,q,i)=>sum+q.distanceTo(path[i]),0);
  const offset=Math.ceil(length/144)*144-length;
  for(let i=0;i<travel.count;i++)travel.setX(i,travel.getX(i)+offset);
  return g;
}

function heaterStay(){
  const p=new WaterCasting();
  // Bent mounting strap with the solenoid tab on the folded leg.
  p.face(heaterPoint(0,-27.3,0),valveX,Z,3.8,[[-15,-15],[7,-17],[64,-14],[67,-7],[60,13],[-13,14]],
    [[0,0,4.2],[55,-4,4]]);
  p.face(heaterPoint(0,0,-16),valveX,valveY,3.5,[[5,-29],[60,-29],[58,-37],[54,-41],[38,-43],[18,-74],[-4,-74],[-9,-66]],
    [[3,-57,5.9],[22,-44,5]]);
  p.face(heaterPoint(45,-29,10),valveX,Z,3,[[-5,-8],[17,-8],[17,32],[11,39],[2,39],[-5,32]],[[6,28,4]]);
  p.face(heaterPoint(0,-72,-12.5),valveX,Z,3.5,[[-12,0],[22,0],[22,29],[16,32],[-12,27]],[[5,17,3]]);
  return p.build();
}
function heaterSolenoid(){
  const p=new WaterCasting(),c=heaterPoint(3,-57,5);
  p.sleeve(c,valveX,[[-23,11,2],[-21,13,2],[-16,13,2],[-15,11,2],[6,11,2],[7,12,2],[10,12,2],[12,9,2]],16);
  p.face(heaterPoint(8,-67,-4),valveY,Z,22,[[0,2],[2,0],[17,0],[19,2],[19,15],[17,17],[2,17],[0,15]]);
  p.face(heaterPoint(19,-64,-1),valveY,Z,8,[[0,0],[12,0],[14,3],[14,9],[12,12],[0,12]],[[7,6,4]]);
  p.sleeve(c,Z,[[-46,1.53,1.05],[-32,1.53,1.05],[-30,3,1.6],[-28,5,1.6],[-9,5,1.6]],12);
  p.sleeve(c,valveX,[[-36,3,1.6],[-23,3,1.6]],12);
  return p.build();
}

function heaterVacuum(){
  const p=new WaterCasting();
  const path=[heaterPoint(0,0,-71),heaterPoint(0,0,-81),heaterPoint(0,-1,-84),heaterPoint(0,-3,-87),heaterPoint(0,-9,-90),
    heaterPoint(1,-22,-89),heaterPoint(2,-45,-72),heaterPoint(3,-54,-58),heaterPoint(3,-57,-45),heaterPoint(3,-57,-40.1860)];
  p.tube(path.map(q=>[q,3.75,1.75]),10);
  return p.build();
}

const water005=[
  waterPart("105-005 · 1","collectorFeed","分配器冷却液供水管","9A1.106.620.01",collectorFeed,0x93999f,.67,.47),
  waterPart("105-005 · 2","heaterReturn","暖风调节阀连接软管","981.106.814.01",heaterReturn,0x222427,0,.79),
  waterPart("105-005 · 3","heaterSupply","暖风供水软管","981.106.813.00",heaterSupply,0x222427,0,.79),
  waterPart("105-005 · 4","heaterRegulator","暖风冷却液调节阀","9P1.317.233",heaterRegulator,0x96d5ff,.12,.48,"旧版 PET 991.307.573.00。"),
  waterPart("105-005 · 5","heaterStay","暖风阀支架","981.106.534.03",heaterStay,0x63676a,.63,.48),
  waterPart("105-005 · 6","heaterSolenoid","暖风换向阀","7PP.906.270",heaterSolenoid,0x96d5ff,.08,.51),
  waterPart("105-005 · 8","heaterVacuum","暖风阀真空软管","999.239.031.40",heaterVacuum,0x242527,0,.84,"按米供货，裁切长度 100 mm。"),
  waterPart("105-005 · 9","coolantCollector","冷却液分配器","9A1.106.010.02",collectorHousing,0x3a3d41,.07,.62),
  waterPart("105-005 · 10","bleedLine","冷却系统排气管路","9A1.106.550.30",ventLine,0x37393e,.09,.63),
  waterPart("105-005 · 15","collectorReturn","分配器冷却液回水管","9A1.106.625.01",collectorReturn,0x93999f,.67,.47),
];

// 981-13 PET 105-020, WM 194019. Use the bore of 807-005 #14 as
// the service datum. Both the luggage filler and the tank cap are fixed
// in car space. The shell, bracket, sender and vent use the tank datum.
const tankRearMm=75;
const tankAt=(x:number,y:number,z:number)=>xyz(x,y,z-tankRearMm);
const waterRim=xyz(320,755,-1345), waterAxis=xyz(0,1,-.30).normalize();
const waterAt=(mm:number)=>waterRim.clone().addScaledVector(waterAxis,mm);
const tankNeck=xyz(363,664,-1020), ventSeat=tankAt(407,672,-812);
const feedStub=tankAt(393,621,-1095), drainStub=tankAt(437,663,-1092);
const balanceStub=tankAt(356,573,-924), senderSeat=tankAt(451,553,-815);

function expansionTank(){
  const p=new WaterCasting();
  // The bottom falls towards the sender. Loft the shoulder, parting
  // flange and recessed top as one skin, following the wheel housing.
  const rim:XY[]=[[349,-1041],[364,-1054],[395,-1057],[421,-1050],[460,-1050],
    [481,-1034],[493,-1003],[494,-961],[511,-907],[511,-817],[503,-790],
    [489,-779],[421,-776],[396,-781],[383,-796],[378,-855],[382,-878],
    [379,-897],[364,-943],[363,-984],[346,-1004],[344,-1025]];
  const geom=new THREE.BufferGeometry(), pos:number[]=[], idx:number[]=[];
  const n=rim.length;
  function row(y:number,scale:number,step=0){
    const base=pos.length/3;
    for(const [x,z] of rim){
      const f=Math.max(0,Math.min(1,(-z-900)/140));
      pos.push(430+(x-430)*scale,y+step*f,-897+(z+897)*scale-tankRearMm);
    }
    if(base)for(let i=0;i<n;i++){
      const a=base+i,b=base+(i+1)%n;
      idx.push(a-n,a,b,b,b-n,a-n);
    }
  }
  row(553,.78,61);row(555,.86,58);row(563,.92,49);row(596,.96,18);
  row(643,.991);row(646,1);row(647,1.048);row(651,1.048);
  row(652,1);row(662,.991);row(668,.949);row(672,.87);
  const top=pos.length/3-n;
  // The sender enters the flat front floor through a moulded socket.
  const bore=Array.from({length:20},(_,i)=>{
    const a=i*Math.PI/10;
    return new THREE.Vector2(senderSeat.x+8.3*Math.cos(a),senderSeat.z+8.3*Math.sin(a));
  });
  const floor=rim.map((_,i)=>new THREE.Vector2(pos[3*i],pos[3*i+2]));
  const start=pos.length/3;
  for(const v of bore) pos.push(v.x,553,v.y);
  const floorId=(i:number)=>i<n?i:start+i-n;
  for(const f of THREE.ShapeUtils.triangulateShape(floor,[bore]))idx.push(...f.map(floorId));
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(rim.map(([x,z])=>new THREE.Vector2(x,z)),[]))
    idx.push(top+c,top+b,top+a);
  geom.setAttribute("position",new THREE.Float32BufferAttribute(pos,3)).setIndex(idx);
  p.append(geom);
  p.face(tankAt(419,670,-913),X,Z.clone().negate(),14,
    [[-27,-68],[23,-84],[44,-80],[55,54],[41,67],[17,71],[-11,58],[-32,-44]],[],2.3);
  // Carry the fixed cap neck into the inboard shoulder of the shifted tank.
  p.sleeve(tankNeck,Y,[[-36,19,16],[-26,24,16],[2,24,16],[5,19,15],[19,19,15],[21,18,15]]);
  p.sleeve(ventSeat,Y,[[-16,18,7],[2,17,7],[5,11,7],[16,10,7]]);
  p.sleeve(senderSeat,Y,[[-8,13,8],[0,14,8],[12,16,8],[53,9,8]]);
  p.sleeve(feedStub,Z,[[0,13,10],[2,14,10],[6,14,10],[7,13,10],[21,13,10],[24,16,10],[67,19,11]]);
  p.sleeve(drainStub,Z,[[0,6,4],[12,6,4],[14,8,4],[60,10,4]],16);
  p.sleeve(balanceStub,X,[[0,9,6.5],[14,9,6.5],[16,12,6.5],[61,13,7]]);
  // Moulded locator ears and the lower fastening eye, without hardware.
  for(const z of [-986,-851]){
    const x=z===-986?491:509;
    p.face(tankAt(x,646,z),X,Z,24,[[-9,-14],[12,-14],[20,-7],[20,8],[13,14],[-9,14]],[[9,0,4.6]]);
    p.web(tankAt(x,609,z),tankAt(x+11,624,z),5);
  }
  p.face(tankAt(398,551,-865),X,Z,9,[[-20,-12],[29,-12],[29,12],[-20,12],[-28,6],[-28,-6]],[[-14,0,4.5]]);
  p.web(tankAt(408,548,-865),tankAt(408,566,-865),14);
  return p.build();
}

function waterLid(){
  const p=new WaterCasting();
  p.sleeve(waterRim,waterAxis,[[-20,24,20],[-17,26,20],[-4,26,20],[-2.2,29,20],
    [-1,33,19],[2,34,18],[5,33,15]],36);
  const disk=new THREE.CylinderGeometry(32.8,33.2,4,36);
  disk.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y,waterAxis));
  p.append(disk.translate(...waterAt(6).toArray()));
  const across=waterAxis.clone().cross(X);
  p.face(waterAt(6).addScaledVector(across,6),X,waterAxis,12,
    [[-30,0],[30,0],[29,7],[23,11],[-23,11],[-29,7]],[],1.25);
  return p.build();
}

function waterCup(){
  const p=new WaterCasting();
  p.sleeve(waterRim,waterAxis,[[-63,12,9],[-48,12,9],[-46,15,9],[-41,16,10],
    [-38,27,13],[-35,32,24],[-31,33,27],[-9,34,27],[-6,36,28],[-3,36,30]],36);
  p.tube([[xyz(297,716,-1334),7,4],[xyz(295,706,-1327),6,4],[xyz(295,692,-1327),6,4]],12);
  return p.build();
}

function reservoirCap(){
  const p=new WaterCasting();
  p.sleeve(tankNeck,Y,[[10,24,20],[24,24,20],[28,22,18]],24);
  p.append(new THREE.CylinderGeometry(21,22,5,24).translate(tankNeck.x, tankNeck.y+28,tankNeck.z));
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    p.append(new THREE.BoxGeometry(5,19,8).rotateY(a).translate(
      tankNeck.x+24*Math.cos(a),tankNeck.y+18,tankNeck.z-24*Math.sin(a)));
  }
  return p.build();
}

function reservoirStay(){
  const p=new WaterCasting();
  p.face(tankAt(384,541.6,-865),X,Z,5,[[-13,-14],[63,-14],[122,-23],[147,-23],
    [147,23],[122,23],[63,14],[-13,14],[-19,8],[-19,-8]],[[0,0,4.7]]);
  p.face(tankAt(527,541,-865),Y,Z,5,[[-42,-22],[1,-22],[1,22],[-42,22]], [[-24,-12,4],[-24,12,4]]);
  p.face(tankAt(527,537,-867),X,Y,4,[[-42,0],[0,-32],[0,0]]);
  return p.build();
}

function reservoirCoupling(){
  const p=new WaterCasting();
  p.sleeve(ventSeat,Y,[[8,14,11.2],[10,14,11.2],[11,12.4,11.2],[17,12.4,11.2],
    [18,13,7],[21,13,7],[22,11,7],[33,11,7]],16);
  return p.build();
}

function reservoirVent(){
  const p=new WaterCasting();
  p.sleeve(ventSeat,Y,[[23,14,11.5],[34,15,11.5],[36,21,8],[40,22,7],
    [42,21,6],[43,17,5],[49,15,4],[51,12,4]],24);
  for(const side of [-1,1]){
    const port=ventSeat.clone().addScaledVector(Y,37).addScaledVector(Z,side*7);
    p.sleeve(port,X,[[-41,5.4,3],[-38,6,3],[-36,5,3],[-19,6,3],[-15,6,3]],12);
  }
  p.face(ventSeat.clone().addScaledVector(Y,50).addScaledVector(Z,-4),X,Y,8,
    [[-8,-1],[8,-1],[8,8],[-8,8]],[[0,4,2.7]]);
  return p.build();
}

function waterLevel(){
  const p=new WaterCasting();
  p.sleeve(senderSeat,Y,[[-23,8,3],[-14,9,3],[-12,12,3],[-9,12,3],[-8.5,7.4,3],
    [8,7.4,3],[12,5,2],[48,5,2],[51,4,2]],16);
  p.face(tankAt(451,529,-824),X,Y,17,[[-9,1],[-9,-7],[-4,-11],[13,-11],[13,1]]);
  return p.build();
}

// Formed rubber lines. The short branches of #8 belong to the overflow
// assembly; its lower outlet is open. No clamp meshes at the sockets.
// Both tube walls use the same distance, including at tight bends and
// the tee. Carry the phase from #9 into #3 and from the cup into #8.
function waterStations(path:THREE.Vector3[]){
  let mm=0;
  return path.map((q,i)=>i ? (mm+=q.distanceTo(path[i-1])) : 0);
}
function waterTravel(p:WaterCasting, stations:number[], sides:number){
  const g=p.build(), travel=new Float32Array(stations.length*sides*2);
  stations.forEach((mm,i)=>travel.fill(mm,i*sides*2,(i+1)*sides*2));
  g.setAttribute("coolantTravelMm",new THREE.BufferAttribute(travel,1));
  return g;
}
function waterHose(path:THREE.Vector3[],outer:number,inner:number,offset=0){
  const p=new WaterCasting();
  p.tube(path.map((v,i)=>[v,outer+(i===0||i===path.length-1?1:0),inner]),14);
  return waterTravel(p,waterStations(path).map(mm=>mm+offset),14);
}
const cupRoute=[waterAt(-49),waterAt(-63),waterAt(-78),xyz(320,668,-1316),
    xyz(320,660,-1307),xyz(320,656,-1296),xyz(320,655,-1279),xyz(320,655,-1255),
    xyz(320,656,-1246),xyz(320,656.94,-1236.6)];
function reservoirFill(){
  return waterHose([xyz(320,657,-1236),xyz(320,658,-1226),xyz(324,657,-1216),xyz(332,654,-1209),
    xyz(347,646,-1206),xyz(369,634,-1204),xyz(381,627,-1201),xyz(390,622,-1193),xyz(393,621,-1182),
    feedStub,tankAt(393,621,-1076)],18.5,14.8,waterStations(cupRoute)[cupRoute.length-1]);
}
function cupHose(){
  return waterHose(cupRoute,15.7,12.7);
}
function waterBalance(){
  return waterHose([tankAt(369,573,-924),balanceStub,tankAt(349,573,-924),
    xyz(338,569,-997),xyz(328,559,-990),xyz(320,542,-974),xyz(317,519,-950),
    xyz(317,482,-910),xyz(317,456,-886),xyz(317,433,-879),xyz(317,415,-879)].reverse(),12.8,9.7);
}
function waterOverflow(){
  const p=new WaterCasting();
  const path=[tankAt(437,663,-1081),drainStub,xyz(437,663,-1181),xyz(432,677,-1196),
    xyz(418,694,-1204),xyz(396,701,-1206),xyz(355,702,-1205),xyz(300,698,-1204),
    xyz(276,696,-1206),xyz(261,686,-1200),xyz(257,670,-1191),xyz(265,659,-1181),
    xyz(279,657,-1177),xyz(292,660,-1180),xyz(299,669,-1179),xyz(298,678,-1168),
    xyz(291,678,-1155),xyz(280,667,-1148),xyz(267,644,-1143),xyz(264,589,-1143)];
  p.tube(path.map(q=>[q,8,6.5]),12);
  const branch=[xyz(295,699,-1327),xyz(295,692,-1327),xyz(295,686,-1327),xyz(295,674,-1316),xyz(295,664,-1305),
    xyz(295,656,-1292),xyz(295,655,-1268),xyz(292,665,-1244),xyz(293,685,-1221),path[7]];
  p.tube(branch.map(q=>[q,7.6,6.85]),12);
  const main=waterStations(path), side=waterStations(branch);
  const offset=main[7]-side[side.length-1];
  return waterTravel(p,main.concat(side.map(mm=>offset+mm)),12);
}
const water020=[
  waterPart("105-020 · 1","expansionTank","冷却液膨胀罐","981.106.147.04",expansionTank,0xdad8be,.02,.55,"同图储液罐另列 981.106.147.03。"),
  waterPart("105-020 · 2","waterLid","冷却液加注口锁紧盖","981.106.044.06",waterLid,0x1555a4,.07,.41,"分界 A8-DS112 245 起的替代号。"),
  waterPart("105-020 · 3","reservoirFill","膨胀罐加注软管","981.106.270.00",reservoirFill,0x222428,0,.82),
  waterPart("105-020 · 4","reservoirCap","膨胀罐封盖","996.106.447.04",reservoirCap,0x213c65,.05,.48),
  waterPart("105-020 · 6","reservoirStay","膨胀罐支架","981.106.247.03",reservoirStay,0x84898f,.71,.45),
  waterPart("105-020 · 7","waterCup","冷却液加注口承滴盘","981.106.150.05",waterCup,0x34373b,.06,.61),
  waterPart("105-020 · 8","waterOverflow","膨胀罐溢流排放软管","981.106.288.01",waterOverflow,0x222427,0,.81),
  waterPart("105-020 · 9","cupHose","承滴盘连接软管","981.106.275.00",cupHose,0x222427,0,.81),
  waterPart("105-020 · 10","waterBalance","膨胀罐冷却液软管","981.106.267.03",waterBalance,0x222427,0,.81),
  waterPart("105-020 · 11","reservoirVent","膨胀罐排气阀","7P5.121.671.A",reservoirVent,0x323539,.07,.57),
  waterPart("105-020 · 12","waterLevel","冷却液液位传感器","970.606.503.00",waterLevel,0x282b2d,.08,.62),
  waterPart("105-020 · 13","reservoirCoupling","排气阀连接套","999.230.595.40",reservoirCoupling,0x434649,.12,.52),
];

export const coolingParts=[
  ...water020,
  ...water003, ...water005,
  waterPart(1,"pumpCarrier1","冷却液泵支承壳体","9A1.106.039.01",pumpCarrier1,0x969ba0,.66,.44,"总成中的泵体和皮带轮分别见 3、5 号。"),
  waterPart(3,"waterPump3","冷却液泵","9A1.106.048.01",waterPump3,0xb5b8bb,.69,.42,"5 号皮带轮共用 101-010 · 13。"),
  waterPart(11,"regulatorElbow11","节温器壳体冷却液弯管","9A1.106.238.00",regulatorElbow11,0x45474a,.09,.66),
  waterPart(13,"lowerGuide13","下部冷却液导管","9A1.106.026.31",lowerGuide13,0x92989d,.64,.47),
  waterPart(20,"thermostat20","节温器","9A1.106.226.03",thermostat20,0x484b50,.13,.58),
  waterPart(21,"regulatorShield21","节温器隔热板","9A1.106.450.00",regulatorShield21,0x989c9e,.71,.41),
  waterPart(24,"bypassPipe24","冷却液旁通管","9A1.106.627.32",bypassPipe24,0x464a4d,.09,.62,"亦为 105-003 · 4。2014 年型；截至 2015-01-28。原件已停供。"),
  waterPart(27,"pumpStay27","冷却液泵下支架","9A1.106.631.00",pumpStay27,0x777c81,.64,.51),
  waterPart(28,"guideCase28","节温器水导流壳","9A1.106.022.01",guideCase28,0x42464a,.08,.6,"节温器总成内的 20 号单独显示。"),
  waterPart(30,"waterTee30","水导流壳接管","9A1.106.642.00",waterTee30,0x34373b,.06,.62),
];
