import * as THREE from "three";
import oilPanShell from "./engine-oil-pan-981.json";

// 981 PET 104-005. Fit in car-space millimetres; convert to the parent
// powercase mesh only once. Positions are model fits, not service dimensions.
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x,y,z);
const nativePoint = (p: THREE.Vector3) => [-(p.z+930)/900, (p.y-40)/900, (p.x+20)/900];

export class OilCasting {
  positions: number[] = [];
  faces: number[] = [];

  append(g: THREE.BufferGeometry) {
    const offset = this.positions.length/3, pos = g.getAttribute("position");
    for (let i=0;i<pos.count;i++) {
      this.positions.push(...nativePoint(new THREE.Vector3().fromBufferAttribute(pos,i)));
    }
    for (let i=0;i<(g.index?.count ?? pos.count);i++) this.faces.push(offset+(g.index?.getX(i) ?? i));
    g.dispose();
  }

  // A hollow swept wall with an open bore, including the ends. Rings share
  // their vertices; transport the section so the bend cannot flip its seam.
  tube(stations: [THREE.Vector3, number, number][], sides=18,
       flange?: { from: number; rim: THREE.Vector2[]; eyes: THREE.Vector2[][] }) {
    const start = this.positions.length/3;
    let across = v3(1,0,0);
    const flangeSections: THREE.Vector3[][] = [];
    for (let k=0;k<stations.length;k++) {
      const [p,outer,inner] = stations[k];
      const before=stations[Math.max(0,k-1)][0], after=stations[Math.min(k+1,stations.length-1)][0];
      const tangent=after.clone().sub(before).normalize();
      if (Math.abs(tangent.dot(across))>.99) across=v3(0,1,0);
      const b=tangent.clone().cross(across).normalize();
      across=b.clone().cross(tangent).normalize();
      if (flange && (k===flange.from || k===flange.from+1)) flangeSections.push([across,b]);
      for (const r of [outer,inner]) for (let i=0;i<sides;i++) {
        const a=i*2*Math.PI/sides;
        const q=p.clone().addScaledVector(across,r*Math.cos(a)).addScaledVector(b,r*Math.sin(a));
        this.positions.push(...nativePoint(q));
      }
    }
    const bridge = (a: number,b: number,count=sides) => {
      for (let j=0;j<count;j++) {
        const h=(j+1)%count;
        this.faces.push(a+j,a+h,b+h, a+j,b+h,b+j);
      }
    };
    bridge(start+sides,start);
    for (let k=1;k<stations.length;k++) {
      const offset=start+2*k*sides;
      // On a straight section replace the outer wall with the flange. Share
      // both tube rings and keep the inside passage continuous.
      if (flange && k===flange.from+1) {
        const {rim,eyes}=flange;
        const rings=[rim,...eyes];
        const hole=Array.from({length:sides},(_,i) => {
          const a=i*2*Math.PI/sides, r=stations[k][1];
          return new THREE.Vector2(r*Math.cos(a),r*Math.sin(a));
        });
        const indices=THREE.ShapeUtils.triangulateShape(rim,[...eyes,hole]);
        const caps=[k-1,k].map(index => {
          const ring=start+2*index*sides;
          const center=stations[index][0];
          const [x,y]=flangeSections[index-flange.from];
          const nodes=rings.flat().map(p => {
            const id=this.positions.length/3;
            this.positions.push(...nativePoint(center.clone().addScaledVector(x,p.x).addScaledVector(y,p.y)));
            return id;
          });
          return nodes.concat(hole.map((_,i)=>ring+i));
        });
        for (const [a,b,c] of indices) {
          this.faces.push(caps[0][a],caps[0][c],caps[0][b],caps[1][a],caps[1][b],caps[1][c]);
        }
        let base=0;
        for (const contour of rings) {
          bridge(caps[0][base],caps[1][base],contour.length);
          base+=contour.length;
        }
      } else bridge(offset-2*sides,offset);
      bridge(offset+sides,offset-sides);
    }
    const end=start+2*(stations.length-1)*sides;
    bridge(end,end+sides);
  }

  build() {
    const g=new THREE.BufferGeometry().setIndex(this.faces);
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.positions,3));
    g.computeVertexNormals();
    return g;
  }
}

// Share the actual neck outlet with the hose, independent of the engine origin.
const fillerBead27 = v3(-47.36,521.80,-1074.72);
const fillerTip27 = v3(-47.3,522.18,-1076.1);
const fillerAxis = fillerTip27.clone().sub(fillerBead27).normalize();
const fillerPoint = (offset: number) => fillerTip27.clone().addScaledVector(fillerAxis,offset);

// WM 171519. Two ears on the crankcase land; a narrow spigot, flared
// shoulder and bent upper tube. The socket at the free end mates with #11.
function oilFillerNeck27() {
  const cast = new OilCasting();
  // Sample the two raised lands around the holes, not the pocket floors.
  const left=v3(-80.5,439.59,-871.5), right=v3(-45.5,439.68,-925.2);
  const origin=left.clone().lerp(right,.5);
  const along=right.clone().sub(left).normalize();
  const transverse=v3(-.01215,1,-.03588).cross(along).normalize();
  const up=along.clone().cross(transverse).normalize();
  const spacing=left.distanceTo(right)/2;
  const at=(u:number,v:number,h:number) =>
    origin.clone().addScaledVector(along,u).addScaledVector(transverse,v).addScaledVector(up,h);
  const flange = new THREE.Shape();
  flange.moveTo(-spacing,8);
  flange.lineTo(-9,23); flange.quadraticCurveTo(0,26,9,23);
  flange.lineTo(spacing,8); flange.absarc(spacing,0,8,Math.PI/2,-Math.PI/2,true);
  flange.lineTo(9,-23); flange.quadraticCurveTo(0,-26,-9,-23);
  flange.lineTo(-spacing,-8); flange.absarc(-spacing,0,8,-Math.PI/2,Math.PI/2,true);
  flange.closePath();
  for (const u of [-spacing,spacing]) {
    flange.holes.push(new THREE.Path().absarc(u,0,4,0,2*Math.PI,false));
    cast.tube([[at(u,0,0),7,3.55],[at(u,0,6.65),7,3.55],[at(u,0,7.15),6.6,3.95]],20);
  }
  flange.holes.push(new THREE.Path().absarc(0,0,16.5,0,2*Math.PI,false));
  const plate=new THREE.ExtrudeGeometry(flange,{depth:5,curveSegments:10,
    bevelThickness:.45,bevelSize:.45,bevelSegments:2});
  cast.append(plate.applyMatrix4(new THREE.Matrix4().makeBasis(along,transverse,up).setPosition(at(0,0,.45))));

  const neck=(h:number)=>at(0,0,h-1.15);
  cast.tube([
    [neck(-13),12.8,10.8],[neck(-11),13.7,10.5],[neck(-3),13.7,10.5],
    [neck(-1.5),15.3,10.5],[neck(.95),15.3,10.5],[neck(1.45),17.9,10.5],
    [neck(7),18.5,11.4],[neck(9),19.4,12.5],[neck(12),18.3,13.6],
    [neck(32),17.5,13.8],[neck(42),17.5,13.8],
    [v3(-63.6,488,-902),17.6,13.9],[v3(-63,494,-909),17.8,14],
    [v3(-62,496,-919),17.8,14],[v3(-60.5,498,-933),17.5,14],
    [v3(-59,499,-946),17.5,14],[v3(-58.6,500,-949),19.6,14],
    [v3(-58,501,-953),19.6,14],[v3(-57.6,502,-956),16.7,13.8],
    [v3(-54,506,-982),16,13.3],[v3(-51,511,-1008),15.5,12.8],
    [fillerPoint(-40),15.3,12.6],[fillerPoint(-16),15.3,12.6],
    [fillerPoint(-4.8),15.3,12.6],[fillerPoint(-3.6),16.2,12.6],
    [fillerBead27,16.2,12.6],[fillerTip27,15,12.9],
  ]);
  for (const sign of [-1,1]) {
    const rib = new THREE.Shape();
    rib.moveTo(16,5.3); rib.lineTo(24,5.3); rib.lineTo(23,10);
    rib.lineTo(17,32); rib.lineTo(16,32); rib.closePath();
    const g=new THREE.ExtrudeGeometry(rib,{depth:2.6,bevelEnabled:false});
    const out=along.clone().multiplyScalar(sign);
    cast.append(g.applyMatrix4(new THREE.Matrix4().makeBasis(out,up,out.clone().cross(up))
      .setPosition(at(0,sign*1.3,0))));
  }
  return cast.build();
}

// PET 104-005 #11 / WM 171519. Short rubber coupler: the sockets overlap
// each pipe by 26 model mm. The bore clears the moulded beads at both ends.
// Profile entries: axial distance from #27 lip, outer and inner radii.
function oilFillerHose11() {
  const profile: [number,number,number][] = [
    [-26,18.9,16.1], [-25.1,19.7,15.65], [-22,19.7,15.65],
    [-6,19.1,15.65], [-4,19.4,16.55], [-.7,19.4,16.55],
    [2,18.9,15.2], [5,18.7,14.9], [22,18.7,14.9], [25,18.9,15.2],
    [27.7,19.4,16.55], [31,19.4,16.55], [33,19.1,15.65],
    [49,19.7,15.65], [52.1,19.7,15.65], [53,18.9,16.1],
  ];
  const hose = new OilCasting();
  hose.tube(profile.map(([offset,outer,inner]) => [fillerPoint(offset),outer,inner]));
  return hose.build();
}

// PET 104-005 #10. The bead nests in the far pocket of #11. The transverse
// run turns toward the filler side ahead of the Y duct.
// Fitted centreline, in model mm; radii exclude any seals and clamps.
const fillerSocket10 = v3(-139,577,-1205);
const fillerSocketAxis10 = v3(-1,.15,.06).normalize();
function oilFillerTube10() {
  const tube = new OilCasting();
  const socket = (back: number) => fillerSocket10.clone().addScaledVector(fillerSocketAxis10,-back);
  tube.tube([
    [fillerPoint(27),15,12.9], [fillerPoint(28.38),16.2,12.6],
    [fillerPoint(30.45),16.2,12.6], [fillerPoint(31.62),15.3,12.6],
    [fillerPoint(53.8),15.3,12.6], [fillerPoint(56),16.3,13],
    [fillerPoint(60),16.3,13], [v3(-45,543,-1144),16.3,13],
    [v3(-46,552,-1156),16.3,13], [v3(-50,557,-1169),16.3,13],
    [v3(-56,559,-1182),16.3,13], [v3(-65,561,-1193),16.3,13],
    [v3(-76,566,-1201),16.3,13], [v3(-90,570,-1206),16.3,13],
    [v3(-98,571,-1207),15.7,13],
    [socket(34),16.5,13], [socket(27),16.5,13],
    [socket(24),18.4,14.9], [socket(6),18.4,14.9],
    [socket(5),20.1,14.9], [socket(1),20.1,14.9], [socket(0),19.3,15.6],
  ]);
  return tube.build();
}

// PET 104-005 #23. The lower spigot fits the socket on #10. At the
// luggage end, use the inclined right-hand opening in 807-005 #15.
// Same installed mm and shelf normal as fitServiceSeat, not the GLB's local Y.
// The wide #16 flange seats under the trim; the grip projects into the recess.
const fillerAxis16 = v3(0,1,-.30).normalize();
const fillerTilt16 = new THREE.Quaternion().setFromUnitVectors(v3(0,1,0),fillerAxis16);
const fillerRim16 = v3(-289.5,755,-1358).addScaledVector(fillerAxis16,-9);
const fillerBase16 = fillerRim16.clone().addScaledVector(fillerAxis16,-96);
const fillerSocket23 = v3(-289.5,659,-1244);
function oilFillerTube23() {
  const tube = new OilCasting();
  const inlet = (offset:number) => fillerSocket10.clone().addScaledVector(fillerSocketAxis10,offset);
  const outlet = (back:number) => fillerSocket23.clone().add(v3(0,0,back));
  // Turn up ahead of the air duct and into the horizontal spigot of #16.
  // Two mounting ears belong to the moulding, not to the fastening hardware.
  const rim: THREE.Vector2[] = [];
  const eyes: THREE.Vector2[][] = [];
  for (const sign of [1,-1]) {
    for (let k=0;k<=8;k++) {
      const a=Math.PI*(k/8-.5);
      rim.push(new THREE.Vector2(sign*(28+7.6*Math.cos(a)),sign*7.6*Math.sin(a)));
    }
    for (const [x,y] of [[12,18.6],[6,21],[0,21.8],[-6,21],[-12,18.6]]) {
      rim.push(new THREE.Vector2(sign*x,sign*y));
    }
    eyes.push(Array.from({length:12},(_,i) => {
      const a=-i*Math.PI/6;
      return new THREE.Vector2(28*sign+3.5*Math.cos(a),3.5*Math.sin(a));
    }));
  }
  tube.tube([
    [inlet(-20),13.8,12.4], [inlet(-18.5),14.45,12.1],
    [inlet(1.8),14.45,12.1], [inlet(3.3),17,13],
    [inlet(5),17,13], [inlet(11),17,13], [inlet(15),17,13],
    [inlet(21),16.3,13], [v3(-181,584,-1202),16.3,13],
    [v3(-211,593,-1199),16.3,13], [v3(-240,610,-1190),16.3,13],
    [v3(-259,632,-1186),15.6,13], [v3(-278,652,-1190),15.6,13],
    [v3(-287,657,-1201),15.6,13], [outlet(29),16.6,13], [outlet(26),16.6,13],
    [outlet(23),18.3,14.9], [outlet(6),18.3,14.9],
    [outlet(5),20,14.9], [outlet(1),20,14.9], [outlet(0),19.1,15.5],
  ],18,{from:4,rim,eyes});
  return tube.build();
}

// PET 104-005 #16. The cap (#9) is separate. The profile follows the
// outside of the socket insert up to the mouth, then returns down the bore.
function oilFillerTube16() {
  const cup = new OilCasting();
  const sides=36, half=sides/2;
  const profile: [number,number][] = [
    // Height above #23, radius. Shoulder and moulded stop above the spigot.
    [-20,13.6],[-18.6,14.4],[-1,14.4],[1.2,14.4],[2.2,16.6],[5.2,16.6],
    [7,14.2],[9,13.8],[14,12.6],[18,12.6],[22,12.6],[26,12.6],[30,13],[33,13.3],[36,13.6],[38,13.8],[40,14.5],[42,17.8],[48,18.4],
    [50,20.5],[51,27],[51.5,32.5],[53,37.8],[55,39.5],[58,39.8],
  ];
  const outside=profile.length;
  const bottom=76, top=82;
  const height=fillerRim16.distanceTo(fillerBase16);
  profile.push([bottom,40],[top,40],[height-5,40.3],[height-2,44.5],
    [height-.7,44.8],[height,44.2],[height,42.4],[height-4.6,36.9]);
  const inside=profile.length;
  profile.push([top,36.6],[bottom,36.6],[60.5,36.3],[58.5,35.3],[57,32.8],
    [57,25],[56,22],[52,18],[49,15.4],[46,12],[40,11.3],[38,11.3],[36,11.2],[33,11.1],[30,11],[26,10.6],[22,10.6],[18,10.6],[14,10.6],[9,11.3],[7,11.3],[0,11.3],[-19,11.3],[-20,11.9]);

  const at=(row:number,j:number) => (row%profile.length)*sides+(j+sides)%sides;
  const quad=(a:number,b:number,c:number,d:number) => cup.faces.push(a,b,c,a,c,d);
  // Keep the cap, trim windows and shoulder on the calibrated liner axis.
  // Only the spigot turns into the gap above the air duct.
  const shoulder = fillerBase16.clone().addScaledVector(fillerAxis16,40);
  const elbow = new THREE.CubicBezierCurve3(fillerSocket23,
    fillerSocket23.clone().add(v3(0,0,-62)),shoulder.clone().addScaledVector(fillerAxis16,-35),shoulder);
  for (const [k,[y,r]] of profile.entries()) {
    const centre = y>=40 ? fillerBase16.clone().addScaledVector(fillerAxis16,y) :
      y<0 ? fillerSocket23.clone().add(v3(0,0,-y)) : elbow.getPoint(y/40);
    const tilt = y>=40 ? fillerTilt16 : new THREE.Quaternion().setFromUnitVectors(
      v3(0,1,0),elbow.getTangent(Math.max(0,y/40)));
    for (let j=0;j<sides;j++) {
      const angle=j*2*Math.PI/sides-Math.PI/12;
      // Oval section at the tightest gap; both round sockets stay unchanged.
      const flat = .16 * THREE.MathUtils.smoothstep(y,0,9) *
        (1-THREE.MathUtils.smoothstep(y,20,32));
      const p=centre.clone().add(v3(r*Math.cos(angle)/(1-flat),0,
        -r*Math.sin(angle)*(1-flat)).applyQuaternion(tilt));
      cup.positions.push(...nativePoint(p));
      // Omit two sectors on both skins for each opposed retaining window.
      if ((k===outside || k===inside) && (j%half===0 || j%half===half-1)) continue;
      quad(at(k,j),at(k,j+1),at(k+1,j+1),at(k+1,j));
    }
  }
  for (const j of [0,half]) {
    // The inner path descends. Join corresponding edges without capping the slot.
    const out=(i:number,h:number) => at(outside+h,j+i);
    const inn=(i:number,h:number) => at(inside+1-h,j+i);
    for (const i of [-1,0]) {
      quad(out(i,0),out(i+1,0),inn(i+1,0),inn(i,0));
      quad(out(i+1,1),out(i,1),inn(i,1),inn(i+1,1));
    }
    quad(out(1,0),out(1,1),inn(1,1),inn(1,0));
    quad(out(-1,1),out(-1,0),inn(-1,0),inn(-1,1));
  }
  return cup.build();
}

// PET 104-005 #9. The grip and locking dogs are moulded into the cap.
// The two dogs face the opposed windows in #16, at 17 mm below its rim.
function oilFillerCap9() {
  const cap=new OilCasting();
  const axis=v3(Math.cos(Math.PI/12),0,Math.sin(Math.PI/12));
  const across=v3(axis.z,0,-axis.x).applyQuaternion(fillerTilt16);
  axis.applyQuaternion(fillerTilt16);
  function ring(points:THREE.Vector2[], y:number) {
    return points.map(p => {
      const q=fillerRim16.clone().addScaledVector(axis,p.x).addScaledVector(across,p.y);
      q.addScaledVector(fillerAxis16,y);
      const index=cap.positions.length/3;
      cap.positions.push(...nativePoint(q));
      return index;
    });
  }
  function join(a:number[],b:number[]) {
    for (let j=0;j<a.length;j++) {
      const k=(j+1)%a.length;
      cap.faces.push(a[j],a[k],b[k], a[j],b[k],b[j]);
    }
  }

  // Sweep from the recessed underside around the skirt to the upper face.
  // Extra sectors near either end of the grip keep the dogs inside the slots.
  const half=[-90,-80,-70,-60,-50,-40,-30,-20,-10,-6,0,6,10,20,30,40,50,60,70,80];
  const degrees=half.concat(half.map(a=>a+180));
  const circle=(radius:number,dog=0) => degrees.map((a,i) => {
    const r=radius+(Math.abs(half[i%half.length])<=6 ? dog : 0);
    return new THREE.Vector2(r*Math.cos(a*Math.PI/180),r*Math.sin(a*Math.PI/180));
  });
  // The dogs enter the 36.6 mm seat windows but clear the 38 mm trim bore.
  const face=-2.2;
  const profile:[number,number,number?][]=[
    [-6.6,29],[-7.1,30.2],[-8.8,31],[-30.5,31],[-32,31.9],[-32,33.6],
    [-31,34.5],[-27.6,34.5],[-26.9,35.8],[-25.2,35.8],[-24.5,34.5],
    [-19.4,34.5],[-18.9,34.5,2.3],[-18.2,34.5,3],[-15.8,34.5,3],
    [-15.1,34.5,2.3],[-14.6,34.5],[-11.7,34.5],[-11,35.8],[-9.4,35.8],
    [-8.7,34.5],[-5.7,34.5],[-4.6,35.9],[-3.5,36.1],[-2.6,35.6],[face,34.5],
  ];
  const skirt=profile.map(([y,r,d])=>ring(circle(r,d),y));
  for (let i=1;i<skirt.length;i++) join(skirt[i-1],skirt[i]);
  const bottom=skirt[0],center=ring([new THREE.Vector2()],profile[0][0])[0];
  bottom.forEach((id,j)=>cap.faces.push(center,bottom[(j+1)%bottom.length],id));

  // Rounded transverse grip with a rolled top edge. The annular face and
  // the grip share one boundary, leaving no hidden disc across the join.
  function rounded(x:number,z:number,r:number) {
    const points:THREE.Vector2[]=[];
    for (let corner=0;corner<4;corner++) {
      const cx=(corner===0 || corner===3 ? 1:-1)*(x-r);
      const cz=(corner<2 ? 1:-1)*(z-r);
      for (let j=0;j<=4;j++) {
        const a=(corner+j/4)*Math.PI/2;
        points.push(new THREE.Vector2(cx+r*Math.cos(a),cz+r*Math.sin(a)));
      }
    }
    return points;
  }
  const foot=rounded(32.6,9.8,5.4);
  let last=ring(foot,face);
  const indices=skirt[skirt.length-1].concat(last);
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(circle(34.5),[foot])) {
    cap.faces.push(indices[a],indices[b],indices[c]);
  }
  for (const [y,x,z,r] of [[-1.4,31.8,9,4.8],[.2,31.3,8.5,4.5],[7.6,30.5,8.2,4.5],
    [9.9,29.3,7.8,4.3],[11.4,27.7,6.6,3.8],[12,25.6,5.3,3.2]]) {
    const next=ring(rounded(x,z,r),y);
    join(last,next);
    last=next;
  }
  const crown=ring([new THREE.Vector2()],12)[0];
  last.forEach((id,j)=>cap.faces.push(crown,id,last[(j+1)%last.length]));
  return cap.build();
}

// PET 104-005 #26. A pressed strap with a foot on the crankcase land
// and a rolled-up ear at the side of #27. No separate fixing hardware.
function oilFillerBracket26() {
  const stay=new OilCasting();
  const thickness=2.3;
  const foot=v3(6.75,468.23,-969.4), baseNormal=v3(-.21,1,0).normalize();
  const ear=v3(-35.35,536,-1009), earNormal=v3(1,0,.061).normalize();
  const fractions=[-1,-.56,-.29,0,.29,.56,1];
  // Keep each pair of skin vertices together. Close only boundary edges
  // after stitching, including the two bores and both curved ends.
  const holes=new Map<number,THREE.Vector3>();
  const pairs=new Map<number,[THREE.Vector3,THREE.Vector3]>();
  function pair(p:THREE.Vector3,n:THREE.Vector3) {
    const id=stay.positions.length/3;
    const back=p.clone().addScaledVector(n,thickness);
    pairs.set(id,[p,back]);
    stay.positions.push(...nativePoint(p),...nativePoint(back));
    return id;
  }
  const edges=new Map<number,Set<number>>();
  function edge(a:number,b:number) {
    if (edges.get(b)?.delete(a)) return;
    if (!edges.has(a)) edges.set(a,new Set());
    edges.get(a)!.add(b);
  }
  function face(a:number,b:number,c:number) {
    stay.faces.push(a,c,b, a+1,b+1,c+1);
    edge(a,b); edge(b,c); edge(c,a);
  }
  // Local u follows the developed strip from the bottom eye to the top.
  function eye(p:THREE.Vector3,n:THREE.Vector3,w:THREE.Vector3,sign:number,length:number) {
    const along=w.clone().cross(n);
    const rim=fractions.map(v=>new THREE.Vector2(-sign*length,v*7.2));
    for (let j=0;j<=12;j++) {
      const a=j*Math.PI/12;
      rim.push(new THREE.Vector2(sign*7.2*Math.sin(a),7.2*Math.cos(a)));
    }
    const hole=Array.from({length:20},(_,j)=>{
      const a=j*Math.PI/10;
      return new THREE.Vector2(3.78*Math.cos(a),3.78*Math.sin(a));
    });
    const ids=rim.concat(hole).map(v=>pair(p.clone().addScaledVector(along,v.x).addScaledVector(w,v.y),n));
    hole.forEach((v,i)=>holes.set(ids[rim.length+i],along.clone().multiplyScalar(v.x)
      .addScaledVector(w,v.y).normalize().multiplyScalar(-.28)));
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(rim,[hole])) face(ids[a],ids[b],ids[c]);
    return ids.slice(0,fractions.length);
  }
  let row=eye(foot,baseNormal,v3(0,0,1),-1,10.5);
  function join(next:number[]) {
    for (let i=1;i<row.length;i++) {
      face(row[i-1],next[i-1],next[i]);
      face(row[i-1],next[i],row[i]);
    }
    row=next;
  }
  // Bend radii, lateral offset and shallow stiffening bead along the web.
  function section(x:number,y:number,z:number,angle:number,width:number,bead=0,yaw=0) {
    const a=angle*Math.PI/180;
    const side=v3(-yaw,0,1).normalize();
    const n=v3(Math.cos(a),Math.sin(a),yaw*Math.cos(a)).normalize();
    join(fractions.map(f=>{
      const depth=bead*Math.max(0,1-(f/.56)**2);
      return pair(v3(x,y,z).addScaledVector(side,f*width).addScaledVector(n,depth),n);
    }));
  }
  section(-6.4,466.25,-969.4,74,7.2);
  section(-8.6,467.6,-969.4,47,7.2);
  section(-9.9,469.8,-969.4,22,7.2);
  section(-10.3,472.4,-969.4,0,7.2);
  section(-10.6,477,-971.4,4,7.4,.5);
  section(-11.6,483,-978.6,9,8,1.6);
  section(-15.3,505,-1002.7,9,8,1.6);
  section(-16.1,511,-1007.5,6,7.5,.6,.03);
  section(-16.5,515,-1009,15,7.2,0,.061);
  section(-17.8,517.6,-1009,39,7.2,0,.061);
  section(-20.2,519.5,-1009,65,7.2,0,.061);
  section(-23.1,520.2,-1009,90,7.2,0,.061);
  section(-28.1,520.2,-1009,90,7.2,0,.061);
  section(-30.85,520.75,-1009,67.5,7.2,0,.061);
  section(-33.23,522.32,-1009,45,7.2,0,.061);
  section(-34.8,524.65,-1009,22.5,7.2,0,.061);
  join(eye(ear,earNormal,v3(-.061,0,1).normalize(),1,8.5));
  // Support the thin sheet edges and chamfer both mouths of each bore.
  // Otherwise shared normals across the full wall distort the flat lands.
  const wall=new Map<number,number>();
  function inner(id:number) {
    const old=wall.get(id);
    if (old!==undefined) return old;
    const [a,b]=pairs.get(id)!;
    const offset=holes.get(id);
    const inset=b.clone().sub(a).normalize().multiplyScalar(offset ? .28 : .12);
    a.add(inset); b.sub(inset);
    if (offset) { a.add(offset); b.add(offset); }
    const i=stay.positions.length/3;
    stay.positions.push(...nativePoint(a),...nativePoint(b));
    wall.set(id,i);
    return i;
  }
  for (const [a,ends] of edges) for (const b of ends) {
    const i=inner(a),j=inner(b);
    stay.faces.push(a,b,j, a,j,i, i,j,j+1, i,j+1,i+1, i+1,j+1,b+1, i+1,b+1,a+1);
  }
  // The lower eye stays on its housing. Let the web follow the new neck.
  for (let i=1;i<stay.positions.length;i+=3) {
    const h = stay.positions[i]*900+40;
    stay.positions[i] -= 25/900 * THREE.MathUtils.clamp((h-469)/67,0,1);
  }
  return stay.build();
}

// PET 104-005 #24 / WM 176719. Plan coordinates [distance aft, car X] in
// model mm. #25 sits on the machined deck, #31 on the two forward cups.
// The filter bowl and element are separate from the open receiver below.
const coolerSeat24 = { height:463, ports:[[936,142],[1032,114]],
  mounts:[[914,89],[1056,89],[914,175],[961,175],[1009,175],[1056,175]] };
const separatorSeat24 = { ports:[[852,166],[881,166]], height:481, eye:[858,101] };
const filterSeat24 = { aft:1201, x:235, height:381 };
// PET and WM 170419: the mounting eyes straddle the oil port along X.
const senderSeat24 = { ports:[[1194,144],[1194,172]], center:[1194,158] as const, height:476 };

type Plan=THREE.Vector2[];
type Loop={plan:Plan;ids:number[]};

// Both castings use the same car-space plan and winding convention.
function oilModuleTools(top:number) {
  const casting=new OilCasting();
  const xy=(a:number,b:number)=>new THREE.Vector2(a,b);
  function circle(d:number,x:number,r:number,count=20) {
    return Array.from({length:count},(_,i)=>{
      const a=i*Math.PI*2/count;
      return xy(d+r*Math.cos(a),x+r*Math.sin(a));
    });
  }
  function rounded(d:number,x:number,l:number,w:number,r:number) {
    const points:Plan=[];
    for (let k=0;k<4;k++) for (let j=0;j<=4;j++) {
      const a=(k+j/4)*Math.PI/2;
      points.push(xy(d+(k===0||k===3?1:-1)*(l-r)+r*Math.cos(a),
        x+(k<2?1:-1)*(w-r)+r*Math.sin(a)));
    }
    return points;
  }
  function loop(plan:Plan,height:number):Loop {
    const ids=plan.map(p=>{
      const id=casting.positions.length/3;
      casting.positions.push(...nativePoint(v3(p.y,height,-p.x)));
      return id;
    });
    return {plan,ids};
  }
  // Lay out the bore walls and the two faces from the same edge loops.
  function surface(out:Loop,holes:Loop[],up:boolean) {
    // A machined face must not inherit normals from the walls of its bores.
    // Keep exact coincident edge positions while separating the normals.
    const ids=out.ids.concat(...holes.map(h=>h.ids)).map(i=>{
      const pos=casting.positions, id=pos.length/3;
      pos.push(pos[3*i],pos[3*i+1],pos[3*i+2]);
      return id;
    });
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(out.plan,holes.map(h=>h.plan))) {
      casting.faces.push(ids[a],ids[up?c:b],ids[up?b:c]);
    }
  }
  function wall(a:Loop,b:Loop,skip=-1) {
    for (let j=0;j<a.ids.length;j++) {
      if (j===skip) continue;
      const k=(j+1)%a.ids.length;
      casting.faces.push(a.ids[j],b.ids[j],b.ids[k], a.ids[j],b.ids[k],a.ids[k]);
    }
  }
  function profile(d:number,x:number,sections:number[][],count=20) {
    const rings=sections.map(([h,r])=>loop(circle(d,x,r,count),h));
    for (let i=1;i<rings.length;i++) wall(rings[i-1],rings[i]);
    return rings;
  }
  function pocket(holes:Loop[],d:number,x:number,sections:number[][],count=20) {
    const rings=profile(d,x,sections,count);
    holes.push(rings[0]);
    surface(rings[rings.length-1],[],true);
  }
  function island(holes:Loop[],base:Plan,cap:Plan,h:number,openings:Loop[]=[]) {
    const low=loop(base,top), edge=loop(cap,h-.65), high=loop(cap,h);
    holes.push(low);
    wall(low,edge); wall(edge,high); surface(high,openings,true);
  }

  return {casting,xy,circle,rounded,loop,surface,wall,profile,pocket,island};
}

function oilHousing24() {
  const bottom=433, top=457;
  const {casting,xy,circle,rounded,loop,surface,wall,profile,pocket,island}=oilModuleTools(top);
  // Scalloped outline around the case fasteners; the dogleg clears the
  // bellhousing and ends in the cylindrical filter mounting flange.
  const rim=[
    [837,111],[843,105],[849,102],[850,94],[855,91.1],[864,90.6],[875,81],
    [880,75],[889,72],[898,74],[940,74],[949,63],[956,61],[963,65],
    [972,73],[1046,73],[1064,79],[1080,80],[1091,70],[1100,69],
    [1108,77],[1114,80],[1126,85.5],[1135,95.8],[1141,104],[1141,118],
    [1144,128],[1150,138],[1161,144],[1174,143],[1180,136],[1210,136],
    [1218,153],[1224,175],[1236,194],[1246,209],[1249,225],[1258,232],
    [1259,241],[1247,248],[1241,263],[1228,276],[1211,282],[1192,282],
    [1173,274],[1160,261],[1153,239],[1149,212],[1132,196],[1122,194],
    [1117,198],[1105,199],[1098,192],[1085,172],[1076,171],[1068,183],
    [1056,187],[1053,198],[1044,201],[1036,195],[1031,187],[1019,186],
    [1010,191],[1001,186],[971,186],[962,191],[952,186],[930,186],
    [921,198],[913,201],[907,198],[902,186],[888,184.6],[874,182],
    [862,185],[847,184],[837.6,177],[837,155],
  ].map(([d,x])=>xy(d,x));
  const base=loop(rim,bottom), lower=loop(rim,bottom+.55);
  const upper=loop(rim,top-.55), lid=loop(rim,top);
  wall(base,lower); wall(lower,upper,rim.length-1); wall(upper,lid);
  const deck:Loop[]=[],floor:Loop[]=[];

  // Forward-facing vent connection, open and recessed into the end face.
  const end=[lower.ids[0],upper.ids[0],upper.ids[rim.length-1],lower.ids[rim.length-1]];
  const endFace={ids:end,plan:[xy(111,433.55),xy(111,456.45),xy(155,456.45),xy(155,433.55)]};
  const nose=[[837,11],[834,10.8],[829,10],[826,10.8],[823,10.8],[822,10],
    [822,8.4],[823,7.8],[844,7.8]].map(([d,r])=>{
    const plan=circle(134,445,r);
    const ids=plan.map(p=>{
      const id=casting.positions.length/3;
      casting.positions.push(...nativePoint(v3(p.x,p.y,-d)));
      return id;
    });
    return {plan,ids};
  });
  surface(endFace,[nose[0]],false);
  for (let i=1;i<nose.length;i++) wall(nose[i],nose[i-1]);
  surface(nose[nose.length-1],[],false);

  // Eight mounting eyes. Foot heights follow the separate raised lands
  // on the scanned case, not a single arbitrary bottom plane.
  for (const [d,x,h,r] of [[888,81.5,420.7,6.9],[955.5,70,424.25,6.3],
    [914.5,192.5,416,6.5],[1045,192.5,408.2,6.4],[1096.5,78,416.2,6.4],
    [1095.5,134,416.4,5.9],[1132,106.5,418.45,4.8],[1110,187.5,415,6.5]]) {
    const rise=d===914.5?12:2;
    const rings=profile(d,x,[[top,7.35],[top+rise-.4,6.9],[top+rise,6.5],
      [top+rise,3.85],[top+rise-.6,3.4],[h+.5,3.4],[h,3.85],[h,r-.4],
      [h+.5,r],[bottom-1,r],[bottom,r+.75]],16);
    deck.push(rings[0]); floor.push(rings[rings.length-1]);
  }
  // Lower case passages. No seals or internal engine components.
  for (const [d,x,h,r,bore] of [[1002.5,93.5,404.6,16,10.2],
    [1113.5,98,418,12.5,8.3],[1105.5,120.5,417.4,9.25,7.3]]) {
    const rings=profile(d,x,[[443,bore],[h+1,bore],[h,bore+.8],[h,r-.6],[h+1,r],[bottom,r+.6]]);
    surface(rings[0],[],false); floor.push(rings[rings.length-1]);
  }

  const pad:Loop[]=[];
  const seat=coolerSeat24.height;
  for (const [d,x] of coolerSeat24.mounts) {
    pocket(pad,d,x,[[seat,3.7],[seat-.6,3],[seat-16,3]],14);
  }
  for (const [d,x] of coolerSeat24.ports) {
    pocket(pad,d,x,[[seat,16],[seat-.6,15.3],[seat-1,12],[seat-2,10.7],[seat-17,10.7]],24);
  }
  island(deck,rounded(985,131.5,84.5,52.5,12),rounded(985,131.5,83,51,11),seat,pad);

  // Separator sockets, tall mounting column and three raised casting ribs.
  for (const [d,x] of separatorSeat24.ports) {
    const h=separatorSeat24.height;
    pocket(deck,d,x,[[top,14],[top+4,13],[h-1,13],[h,12.2],[h,10.7],[h-1,10],[top-6,10]]);
  }
  const [sd,sx]=separatorSeat24.eye;
  pocket(deck,sd,sx,[[top,8],[486,7.5],[487,7],[487,3.8],[486.5,3.1],[463,3.1]],16);
  for (const d of [851,866,881]) {
    island(deck,rounded(d,131,2.4,18.5,1.6),rounded(d,131,1.45,17,1),461);
  }

  // Raised gallery across the elbow and the sender pad on its outer flank.
  const gallery=[[1075,101],[1084,94],[1114,123],[1154,156],[1176,187],
    [1216,223],[1219,237],[1212,244],[1198,238],[1159,198],[1137,164],
    [1110,130],[1076,105]].map(([d,x])=>xy(d,x));
  island(deck,gallery,gallery.map(p=>p.clone().lerp(xy(1142,168),.022)),467);
  const sender:Loop[]=[];
  const cap=senderSeat24.height;
  for (const [d,x] of senderSeat24.ports) pocket(sender,d,x,[[cap,3.5],[cap-1,2.8],[top+1,2.8]],14);
  pocket(sender,...senderSeat24.center,[[cap,6.4],[cap-1,5.6],[top,5.6]],18);
  island(deck,rounded(...senderSeat24.center,9,21,7),rounded(...senderSeat24.center,8,20,6),cap,sender);
  pocket(deck,1250,236,[[top,4.5],[top-.5,3.6],[top-12,3.6]],14);

  const {aft,x,height}=filterSeat24;
  const bell=profile(aft,x,[[bottom+6,30],[bottom+5,33],[height+7,33.5],
    [height+5,35],[height+.8,35],[height,36],[height,39.7],[height+.8,40.5],
    [height+7,40.5],[height+8,40],[bottom-9,40],[bottom-6,42],[bottom,42]],36);
  surface(bell[0],[],false); floor.push(bell[bell.length-1]);
  surface(lid,deck,true);
  surface(base,floor,false);
  return casting.build();
}

// PET 104-005 #25 / WM 174019. Both coolant connections point toward
// decreasing car X. The front end takes hose #21, the rear end hose #17.
const coolerEnds25 = [
  {hose:21, aft:927, x:65, height:coolerSeat24.height+62},
  {hose:17, aft:1043, x:65, height:coolerSeat24.height+62},
];

function oilCooler25() {
  const base=coolerSeat24.height+.08, flange=base+4.8;
  const plates=12, pitch=3.1, top=flange+plates*pitch+2.8;
  const {casting,xy,rounded,loop,surface,wall,profile,island}=oilModuleTools(top);
  const upper:Loop[]=[],lower:Loop[]=[];
  // The foot follows the two front lugs and four scallops along the back.
  const contour=[
    [906,89],[907,85],[910,82.6],[916,82.4],[921,84.7],[928,88.8],
    [1042,88.8],[1049,84.7],[1054,82.4],[1060,82.6],[1063,85],[1064,89],
    [1064,173],[1062,178],[1059,181],[1054,181.5],[1046,178],
    [1037,176.1],[1025,176],[1016,178.3],[1013,181.1],[1009,182],
    [1005,181.1],[1001,178],[995,176.2],[975,176.2],[969,178],
    [965,181.1],[961,182],[957,181.1],[953,178.3],[945,176],
    [932,176.1],[924,178],[916,181.5],[911,181],[908,178],[906,173],
  ].map(([d,x])=>xy(d,x));
  const foot=loop(contour,base), land=loop(contour,flange);
  wall(foot,land);
  for (const [d,x] of coolerSeat24.mounts) {
    const bore=profile(d,x,[[flange,3.8],[flange-.55,3.35],[base+.4,3.35],[base,3.75]],16);
    upper.push(bore[0]); lower.push(bore[3]);
  }
  for (const [d,x] of coolerSeat24.ports) {
    const port=profile(d,x,[[base+10,10.6],[base+1,10.6],[base,11.4]],24);
    surface(port[0],[],false);
    lower.push(port[2]);
  }
  surface(foot,lower,false);

  // Form the plate edges as a single folded wall instead of overlapping
  // boxes. The external lips stop short of the six exposed bolt bores.
  const layer=(h:number,lip:number)=>loop(rounded(985,131.5,73.3+lip,33.4+lip,12+lip),h);
  let row=layer(flange,0);
  upper.push(row);
  surface(land,upper,true);
  function edge(h:number,lip:number) {
    const next=layer(h,lip);
    wall(row,next);
    row=next;
  }
  for (let i=0;i<plates;i++) {
    const y=flange+i*pitch;
    edge(y+.58,1.35); edge(y+1.38,1.35); edge(y+pitch,0);
  }
  edge(top-2,1.2); edge(top-.65,1.2); edge(top,.5);

  // Sweep each hollow elbow from its raised pad, around the bend, over
  // the retaining bead and back down inside. No hose clamps or seals.
  const pads:Loop[]=[];
  for (const {aft,x,height} of coolerEnds25) {
    const pad=top+1.8, bend=height-pad, start=121, tangent=start-bend;
    function ring(cx:number,cy:number,angle:number,r:number) {
      const plan=Array.from({length:18},(_,j)=>{
        const t=j*Math.PI/9;
        return xy(aft+r*Math.cos(t),cx+r*Math.sin(t));
      });
      const ids=plan.map(p=>{
        const id=casting.positions.length/3;
        casting.positions.push(...nativePoint(v3(cx+(p.y-cx)*Math.cos(angle),
          cy+(p.y-cx)*Math.sin(angle),-p.x)));
        return id;
      });
      return {plan,ids};
    }
    const arc=(i:number,r:number)=>{
      const a=i*Math.PI/14;
      return ring(tangent+bend*Math.cos(a),pad+bend*Math.sin(a),a,r);
    };
    const spout=(offset:number,r:number)=>ring(x+offset,height,Math.PI/2,r);
    const paths=[arc(0,11.6),arc(1,11.2),arc(2,10.6),arc(3,10.3),arc(4,10.2),
      arc(5,10.1),arc(6,9.9),arc(7,9.7),spout(37,9.5),spout(35.5,8.1),
      spout(5,8.1),spout(4,8.95),spout(1.4,8.95),spout(0,8),spout(0,6.65),
      spout(1,6.2),spout(34,6.2)];
    for (let i=7;i>=0;i--) paths.push(arc(i,6.2));
    const well=ring(start,top-9,0,6.2);
    paths.push(well);
    for (let i=1;i<paths.length;i++) wall(paths[i-1],paths[i]);
    surface(well,[],true);
    island(pads,rounded(aft,123.5,15,19.5,3.6),rounded(aft,123.5,14.1,18.6,3),pad,[paths[0]]);
  }
  surface(row,pads,true);
  return casting.build();
}

// PET 104-005 #17 / WM 174019. Follow the coolant from #25 to the
// branch of #15. Both sockets clear the rolled lips without modelling clips.
const returnSpout25 = coolerEnds25.find(end=>end.hose===17)!;
const returnBend17 = 22;
const returnSocket17 = v3(returnSpout25.x-10-returnBend17, returnSpout25.height,
  -returnSpout25.aft-returnBend17-30);

// Identical short sockets over the two rolled water spouts on #25.
function coolerSocket25({x,height,aft}:typeof coolerEnds25[number]) {
  const start=(dx:number)=>v3(x+dx,height,-aft);
  const stations:[THREE.Vector3,number,number][]=[
    [start(26),11.1,8.95], [start(25),11.6,8.55], [start(6),11.4,8.55],
    [start(4.8),11.8,9.4], [start(.4),11.8,9.4], [start(-2),11.1,8.25],
  ];
  return stations;
}

function returnPath17() {
  const {x,height,aft}=returnSpout25;
  const end=(dz:number)=>returnSocket17.clone().add(v3(0,0,dz));
  const stations=coolerSocket25(returnSpout25);
  for (let i=0;i<=6;i++) {
    const a=i*Math.PI/12;
    stations.push([v3(x-10-returnBend17*Math.sin(a),height,
      -aft-returnBend17*(1-Math.cos(a))),11,8.15]);
  }
  stations.push([end(24),11.1,8.25], [end(22),11.8,9.4], [end(17.6),11.8,9.4],
    [end(16),11.4,8.55], [end(1),11.6,8.55], [end(0),11.1,8.95]);
  return stations;
}

function coolantReturn17() {
  return coolantHose(returnPath17());
}

function coolantHose(stations:[THREE.Vector3,number,number][],mm=0) {
  const hose=new OilCasting(), sides=14;
  hose.tube(stations,sides);
  const geometry=hose.build();
  // Both wall rings get the same distance, even at the inside of the bend.
  const travel=new Float32Array(stations.length*2*sides);
  stations.forEach(([p],i)=>{
    if (i) mm+=p.distanceTo(stations[i-1][0]);
    travel.fill(mm,i*2*sides,(i+1)*2*sides);
  });
  geometry.setAttribute("coolantTravelMm",new THREE.BufferAttribute(travel,1));
  return geometry;
}

// PET 104-005 #15. The flared inlet slips inside #17, the larger end
// accepts #19. The saddle is shared by all three bores, not capped tubes.
const returnTip15=v3(-91,523,-1157);
const returnFoot15={x:106.5,aft:1132,height:459.08};
function returnLayout15() {
  const tee=v3(returnSocket17.x,522,-1173);
  const mouth=returnPath17();
  let phase=0;
  for (let i=1;i<mouth.length;i++) phase+=mouth[i][0].distanceTo(mouth[i-1][0]);
  const input:[THREE.Vector3,number,number][]=[
    [v3(tee.x,525,-1158),9.1,6.95],[v3(tee.x,525,-1141),8.4,6.5],
    [v3(tee.x,525,-1122),8.1,6.3],[v3(tee.x,525,-1108),8.1,6.3],
    [returnSocket17,8.1,6.3],
  ];
  // Match the pulse at the mouth, not at the buried end of the spigot.
  let joint=phase;
  for (let i=0;i<input.length;i++) joint+=input[i][0].distanceTo(i ? input[i-1][0] : tee);
  for (const [offset,r] of [[16,8.1],[17.6,8.92],[20.7,8.92],[22,8]]) {
    input.push([returnSocket17.clone().add(v3(0,0,offset)),r,6.3]);
  }
  const outlet:[THREE.Vector3,number,number][]=[
    [v3(17,522,-1173),9.5,7.4],[v3(-7,522,-1173),9.4,7.4],
    [v3(-32,522,-1171),9.4,7.4],[v3(-42,522,-1167),9.4,7.4],
    [v3(-57,523,-1158),9.4,7.4],[v3(-64,523,-1157),9.4,7.4],
    [v3(-67,523,-1157),9.4,7.4],[v3(-85,523,-1157),9.4,7.4],
    [v3(-86.5,523,-1157),10.25,7.4],[v3(-89.5,523,-1157),10.25,7.4],[returnTip15,9.3,7.65],
  ];
  return {tee,input,joint,outlet};
}

function coolantReturn15() {
  const pipe=new OilCasting(), travel:number[]=[], sides=16;
  const {tee,input,joint,outlet}=returnLayout15();
  function vertex(p:THREE.Vector3,mm:number) {
    pipe.positions.push(...nativePoint(p));
    return travel.push(mm)-1;
  }
  const seams=new Map<string,number>();
  // Outside and inside have matching mitres at X=0 and |X|=Z in tee space.
  function limb(axis:-1|0|1, path:[THREE.Vector3,number,number][]) {
    let length=0;
    const seam=(r:number)=>Array.from({length:sides},(_,i)=>{
      const a=i*Math.PI/8, c=r*Math.cos(a), s=r*Math.sin(a);
      const q=axis===0 ? v3(c,s,Math.abs(c)) : v3(axis*Math.max(0,axis*s),c,axis*s);
      const key=q.toArray().map(t=>Math.round(t*1000)).join(",");
      let id=seams.get(key);
      if (id===undefined) {
        id=vertex(q.add(tee),joint);
        seams.set(key,id);
      }
      return id;
    });
    let outer=seam(9.6),inner=seam(7.4);
    for (let k=0;k<path.length;k++) {
      const [p,ro,ri]=path[k],prev=k?path[k-1][0]:tee;
      const dir=(path[k+1]?.[0]??p).clone().sub(prev).normalize();
      const u=axis===0?v3(1,0,0):v3(0,1,0);
      const v=dir.clone().cross(u).normalize();
      u.crossVectors(v,dir);
      length+=p.distanceTo(prev);
      const mm=joint+(axis===0?-length:length);
      const ring=(r:number)=>Array.from({length:sides},(_,i)=>{
        const a=i*Math.PI/8;
        return vertex(p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a)),mm);
      });
      const out=ring(ro),inside=ring(ri);
      const support=axis===1 && p.x===returnFoot15.x+9;
      for (let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        if (!support || i!==8) pipe.faces.push(outer[i],outer[j],out[j],outer[i],out[j],out[i]);
        pipe.faces.push(inner[i],inside[i],inside[j],inner[i],inside[j],inner[j]);
        if (k===path.length-1) pipe.faces.push(out[i],out[j],inside[j],out[i],inside[j],inside[i]);
      }
      if (support) tab([outer[8],outer[9],out[9],out[8]]);
      outer=out;inner=inside;
    }
  }

  // Fold a strip out of the lower wall. Separate the shading at the weld
  // and keep the integral mounting foot out of the liquid animation.
  function tab(root:number[]) {
    const {x,aft,height}=returnFoot15, l=x-9,h=x+9,t=2.8;
    const sharp=(i:number)=>{
      pipe.positions.push(...pipe.positions.slice(3*i,3*i+3));
      return travel.push(-1)-1;
    };
    let last=root.map(sharp);
    for (let k=0;k<=4;k++) {
      const a=k*Math.PI/8;
      const next=[l,l,h,h].map((xx,i)=>{
        const r=i===1||i===2?4+t:4;
        return vertex(v3(xx,height+4+t-r*Math.sin(a),-1147-r*Math.cos(a)),-1);
      });
      for (let i=0;i<4;i++) {
        const j=(i+1)%4;
        pipe.faces.push(last[i],last[j],next[j],last[i],next[j],next[i]);
      }
      last=next;
    }
    const outline=[[l,1147],[l,aft-5],[l+1,aft-7.5],[l+4,aft-9],[h-4,aft-9],
      [h-1,aft-7.5],[h,aft-5],[h,1147]].map(([a,b])=>new THREE.Vector2(a,b));
    const eye=Array.from({length:16},(_,i)=>new THREE.Vector2(x+3.6*Math.cos(i*Math.PI/8),aft-3.6*Math.sin(i*Math.PI/8)));
    const plate=(y:number,left:number,right:number)=>outline.concat(eye).map((p,i)=>
      i===0?left:i===outline.length-1?right:vertex(v3(p.x,y,-p.y),-1));
    const upper=plate(height+t,last[0],last[3]), lower=plate(height,last[1],last[2]);
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(outline,[eye])) {
      pipe.faces.push(upper[a],upper[b],upper[c],lower[c],lower[b],lower[a]);
    }
    const highRim=upper.map(sharp), lowRim=lower.map(sharp);
    for (let i=0;i<upper.length;i++) {
      if (i===outline.length-1) continue;
      const j=i+1===upper.length?outline.length:i+1;
      pipe.faces.push(highRim[i],lowRim[i],lowRim[j],highRim[i],lowRim[j],highRim[j]);
    }
  }
  limb(0,input);
  limb(-1,outlet);
  limb(1,[
    [v3(48,522,-1173),8.4,6.4],[v3(57,522,-1170),7.5,5.65],
    [v3(76,522,-1155),7.4,5.6],[v3(84,522,-1151),7.4,5.6],
    [v3(returnFoot15.x-9,522,-1151),7.4,5.6],[v3(returnFoot15.x+9,522,-1151),7.4,5.6],
    [v3(122,522,-1151),7.4,5.6],[v3(129,522,-1152),7.4,5.6],
    [v3(135,522,-1154),7.4,5.6],[v3(151,522,-1161),7.4,5.6],
    [v3(152,522,-1161.44),8.2,5.6],[v3(155,522,-1162.75),8.2,5.6],
    [v3(156,522,-1163.2),7.35,5.95],
  ]);
  const geometry=pipe.build();
  geometry.setAttribute("coolantTravelMm",new THREE.Float32BufferAttribute(travel,1));
  return geometry;
}

// PET 104-005 #19. Short rubber reducer: the small bore slips over the
// rolled end of #15. Axial offsets follow the return flow towards -X.
function coolantReturn19() {
  const {tee,joint,outlet}=returnLayout15();
  let tipMm=joint;
  for (let i=0;i<outlet.length;i++) {
    tipMm+=outlet[i][0].distanceTo(i ? outlet[i-1][0] : tee);
  }
  const profile:[number,number,number][]=[
    [-23,13.1,10.35],[-22.2,13.65,9.9],[-6,13.55,9.9],
    [-4.8,13.9,10.8],[-1,13.9,10.8],[0,13.6,10.25],
    [2,13.35,9.95],[6,13.4,10.1],[10,14.15,10.9],
    [13,15.35,11.95],[15,15.7,12.2],[28.2,15.7,12.2],[29,15.15,12.7],
  ];
  return coolantHose(profile.map(([offset,outer,inner])=>[
    returnTip15.clone().add(v3(-offset,0,0)),outer,inner,
  ]),tipMm+profile[0][0]);
}

// PET 104-005 #21 / WM 174019. Lay out the hose from the front spout,
// dropping below the oil filler and clear of #17. The wide end feeds
// the exchanger, so reverse the stations before assigning flow distances.
function coolantSupply21() {
  const inlet=coolerEnds25.find(end=>end.hose===21)!;
  const stations=coolerSocket25(inlet);
  const {x,height,aft}=inlet;
  const near=22, far=26;
  const px=x-10-near, pz=-aft-near;
  for (let i=0;i<=6;i++) {
    const a=i*Math.PI/12;
    stations.push([v3(px+near*(1-Math.sin(a)),height,pz+near*Math.cos(a)),11,8.15]);
  }
  // Smooth offset in both lateral position and height between the bends.
  const high=height-40, runX=px-23, runZ=pz-114;
  for (let i=1;i<=8;i++) {
    const t=i/9, w=t*t*t*(10+t*(6*t-15));
    stations.push([v3(px+(runX-px)*w,height+(high-height)*w,pz+(runZ-pz)*t),11.15,8.3]);
  }
  for (let i=0;i<=6;i++) {
    const a=i*Math.PI/12;
    stations.push([v3(runX-far*(1-Math.cos(a)),high,runZ-far*Math.sin(a)),11.35,8.45]);
  }
  const end=(d:number)=>v3(runX-far-d,high,runZ-far);
  stations.push([end(8),11.55,8.6],[end(15),12.3,9.1],[end(22),14.7,11.3],
    [end(27),15.65,12.15],[end(50),15.65,12.15],[end(51),15.05,12.7]);
  // Lower only the crossover under 107-010 #17. Fade out before both
  // socket lands; regenerate flow distance on the adjusted centreline.
  for (const [point] of stations) {
    const fromCooler = THREE.MathUtils.smoothstep(-point.z, -pz, -runZ - 12);
    const fromTip = THREE.MathUtils.smoothstep(point.x, runX - far - 22, runX - 4);
    point.y -= 5 * fromCooler * fromTip;
  }
  return coolantHose(stations.reverse());
}

// PET 104-005 #1 / WM 170419. The sender sits across the gallery with
// its moulded socket facing forward. The detachable plug is not part of it.
function oilPressureSender1() {
  const [d,x]=senderSeat24.center, base=senderSeat24.height+.08, deck=base+6.4;
  const {casting,rounded,loop,wall,surface,profile}=oilModuleTools(deck);
  const plate=(h:number,inset:number)=>loop(rounded(d,x,9.8-inset,20.6-inset,6.4-inset),h);
  const bottom=plate(base,.55), low=plate(base+.55,0);
  const high=plate(deck-.65,0), top=plate(deck,.65);
  wall(bottom,low); wall(low,high); wall(high,top);
  const lower:Loop[]=[], upper:Loop[]=[];
  for (const [aft,cx] of senderSeat24.ports) {
    const eye=profile(aft,cx,[[deck,3.65],[deck-.55,3.1],[base+.4,3.1],[base,3.5]],16);
    upper.push(eye[0]); lower.push(eye[eye.length-1]);
  }
  // Open pressure inlet in the locating nose; no seal or fasteners.
  const nose=profile(d,x,[[base+2.5,1.85],[base-8.1,1.85],[base-8.6,2.35],
    [base-8.6,4.6],[base-8.05,5.15],[base-.5,5.15],[base,5.35]],18);
  surface(nose[0],[],false);
  surface(bottom,[...lower,nose[nose.length-1]],false);

  const body=(h:number,r:number)=>loop(rounded(d,x,8.15-r,8.4-r,1.5),h);
  const lo=deck+.85, hi=deck+12.85;
  const foot=body(deck,-.45), a=body(lo,0), b=body(hi,0);
  const lid=body(deck+14.1,1.25);
  surface(top,[...upper,foot],true);
  wall(foot,a); wall(a,b,9); wall(b,lid);
  const rim=loop(rounded(d,x,6.25,6.45,1.7),deck+14.1);
  const cap=loop(rounded(d,x,5.9,6.1,1.4),deck+14.6);
  surface(lid,[rim],true); wall(rim,cap); surface(cap,[],true);

  // The socket exits through the forward flat of the body. Build the
  // transverse sections in XY so the recess and lip share their edges.
  const front=[a.ids[10],a.ids[9],b.ids[9],b.ids[10]];
  const face={ids:front,plan:[a.plan[10],a.plan[9],b.plan[9],b.plan[10]]
    .map((p,i)=>new THREE.Vector2(p.y,i<2?lo:hi))};
  const mouth=[[8.15,6.35,4.45,1.65],[11,6.35,4.45,1.65],
    [12.5,8.95,5.8,2.45],[13.1,9.2,6.05,2.6],[21.4,9.2,6.05,2.6],
    [22,8.65,5.5,2.2],[22,7.55,4.45,1.8],[21.45,7.1,4,1.45],
    [14.3,7.1,4,1.45]].map(([forward,w,h,r])=>{
    const plan=rounded(x,deck+6.85,w,h,r);
    const ids=plan.map(p=>{
      const id=casting.positions.length/3;
      casting.positions.push(...nativePoint(v3(p.x,p.y,forward-d)));
      return id;
    });
    return {plan,ids};
  });
  surface(face,[mouth[0]],false);
  for (let i=1;i<mouth.length;i++) wall(mouth[i],mouth[i-1]);
  surface(mouth[mouth.length-1],[],false);
  return casting.build();
}

// PET 104-005 #2, WM pp. 3984–3985. Only the reusable cup here:
// #30 fits inside the open end. The socket flats stop below the round flange.
function oilFilterCup2() {
  const {aft,x,height}=filterSeat24;
  const {casting,xy,loop,wall,surface}=oilModuleTools(height);
  const half=Math.PI/14;
  // Trace the continuous shell from the blind centre recess to the inner floor.
  // The flat sections use the apothem; the remaining sections use the radius.
  const sections:[number,number,boolean?][]=[
    [-83.8,3.1],[-84,3.6],[-85.5,4],[-86,4.7],[-86,28.6],
    [-85.5,31.3],[-84.1,33.8],[-81.8,35.5],[-79,36.2],
    [-77,36.2,true],[-75,36.3,true],[-10,36.3,true],[-8,36.4,true],
    [-6.8,37.5],[-6.2,39.7],[-5.5,40.4],[-1,40.4],[-.08,39.5],
    [-.08,34.2],[.8,33.5],[4.6,33.5],[7,32.6],[22,32.6],
    [23.5,31.6],[23.5,30.4],[22.8,30],[1,30],[-6,31.7],
    [-76,31.7],[-78.4,31],[-80.2,29.3],[-81,27],
  ];
  const rings=sections.map(([dy,r,flat])=>{
    const plan:Plan=[];
    for (let i=0;i<14;i++) {
      for (const t of [-.94,-.72,.72,.94]) {
        const angle=(2*i+t)*half;
        const radius=flat?r/Math.cos(t*half):r;
        plan.push(xy(aft+radius*Math.cos(angle),x+radius*Math.sin(angle)));
      }
    }
    return loop(plan,height+dy);
  });
  surface(rings[0],[],false);
  for (let i=1;i<rings.length;i++) wall(rings[i-1],rings[i]);
  surface(rings[rings.length-1],[],true);
  return casting.build();
}

// PET 104-005 #30, WM p.3985. One pickable cartridge inside #2. Use
// the receiver datum, not the tilted scan in the shared oil-cooling layer.
function oilFilterInsert30() {
  const {aft,x,height}=filterSeat24;
  const low=height-80.9, high=low+126;
  const {casting,xy,loop,wall,profile,surface}=oilModuleTools(height);
  const pleats:Plan=[];
  const folds=54;
  for (let i=0;i<folds;i++) {
    for (const [phase,r] of [[-.09,28.2],[.09,28.2],[.42,18.6],[.58,18.6]]) {
      const angle=(i+phase)*2*Math.PI/folds;
      pleats.push(xy(aft+r*Math.cos(angle),x+r*Math.sin(angle)));
    }
  }
  const start=loop(pleats,low+2.8), end=loop(pleats,high-2.8);
  wall(start,end);
  const paperCount=casting.positions.length/3;

  // Return down the open core, with a stepped inner lip at either end.
  const core=profile(aft,x,[
    [high,15.5],[high-.8,14.6],[high-3,14.6],[high-3.6,13.5],
    [high-5.3,13.5],[high-6,15.6],[high-10,15.6],[high-10.8,14.2],
    [high-12.5,14.2],[high-13,15.6],[low+13,15.6],[low+12.5,14.2],
    [low+10.8,14.2],[low+10,15.6],[low+6,15.6],[low+5.3,13.5],
    [low+3.6,13.5],[low+3,14.6],[low+.8,14.6],[low,15.5],
  ],36);
  const bottom=profile(aft,x,[[low,26.4],[low+1.5,28.9],[low+2.8,28.9]],folds);
  const top=profile(aft,x,[[high-2.8,28.9],[high-.6,28.9],[high,28.3]],folds);
  surface(bottom[0],[core[core.length-1]],false);
  surface(bottom[2],[start],true);
  surface(top[0],[end],false);
  surface(top[2],[core[0]],true);

  // Keep both finishes on one mesh so the ends select with the paper.
  const geometry=casting.build();
  const paper=new THREE.Color(0xe3b763), frame=new THREE.Color(0x383a39);
  const colors=new Float32Array(casting.positions.length);
  for (let i=0;i<colors.length/3;i++) (i<paperCount?paper:frame).toArray(colors,3*i);
  geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  return geometry;
}

// PET 104-005 #31 / WM pp. 3701–3705. The two sockets on #24 locate
// the separator. The diaphragm cover faces inboard; both outlets face +X.
function oilSeparator31() {
  const {ports,eye,height}=separatorSeat24;
  const d=(ports[0][0]+ports[1][0])/2, x=ports[0][1]-14;
  const {casting,xy,rounded,loop,wall,profile,surface,circle}=oilModuleTools(height);
  const foot=height+6.08, lip=foot+5;
  const base=rounded(d,x,32,34,12);
  // Extend just the inner side of the flange into the mounting ear.
  const ear=Array.from({length:11},(_,i)=>{
    const t=Math.PI*(1+i/10);
    return xy(eye[0]+8.6*Math.cos(t),eye[1]+8.6*Math.sin(t));
  });
  base.splice(15,0,...ear,xy(eye[0]+12,x-34));
  const floor=loop(base,foot), land=loop(base,lip);
  wall(floor,land);
  const mount=profile(eye[0],eye[1],[[lip,4.2],[lip-.7,3.5],[foot+.5,3.5],[foot,4]],18);
  const sockets=[mount[3]];
  for (const [aft,cx] of ports) {
    const neck=profile(aft,cx,[
      [foot+4,6.4],[height-17.5,6.4],[height-18.5,7.1],[height-18.5,8.8],
      [height-17,9.45],[height-.8,9.45],[height+.08,10.1],[height+.08,12],
      [foot-.8,12.5],[foot,13],
    ]);
    surface(neck[0],[],false);
    sockets.push(neck[neck.length-1]);
  }
  surface(floor,sockets,false);

  // Tapered lower chamber, two moulded flanges, and the narrower neck.
  const sections=[
    [lip,30,31,12],[height+28,31,32,12],[height+29,34,35,13],
    [height+30,35,36,14],[height+32,35,36,14],[height+32.8,31,32,12],
    [height+55,32,33,13],[height+56,35,36,14],[height+57,36,37,15],
    [height+60,36,37,15],[height+61,34,35,14],
  ];
  const shell=sections.map(([h,l,w,r])=>loop(rounded(d,x,l,w,r),h));
  surface(land,[mount[0],shell[0]],true);
  for (let i=1;i<shell.length;i++) wall(shell[i-1],shell[i]);
  const face=x-31, axis=height+102;
  const root=loop(rounded(d,x,21,24,6),height+61);
  surface(shell[shell.length-1],[root],true);
  const bridge=rounded(d,face+27,21,27,6);
  const lower=loop(bridge,axis-28), upper=loop(bridge,axis-15);
  wall(root,lower);
  // The -X flat is shared with the diaphragm, not a second interior wall.
  wall(lower,upper,14);
  const roof=loop(rounded(d,face+27,18,24,5),axis-12.5);
  wall(upper,roof);
  surface(roof,[],true);

  // Work in the (aft,-Y) plane for the circular cover and its open nipples.
  function axial(aft:number,y:number,sections:number[][],sides:number) {
    const rings=sections.map(([offset,r])=>{
      const plan=circle(aft,-y,r,sides);
      const ids=plan.map(p=>{
        const id=casting.positions.length/3;
        casting.positions.push(...nativePoint(v3(face+offset,-p.y,-p.x)));
        return id;
      });
      return {plan,ids};
    });
    for (let i=1;i<rings.length;i++) wall(rings[i-1],rings[i]);
    return rings;
  }
  const drum=axial(d,axis,[
    [-31,25],[-30,29],[-28,31],[-26,31.5],[-26,34],[-25,35],
    [-16,35],[-15,35.8],[-13,35.8],[-12,34.6],[-2,34], [0,32],
  ],36);
  surface(drum[0],[],false);
  const openings:Loop[]=[{
    plan:[xy(d-15,15-axis),xy(d+15,15-axis),xy(d+15,28-axis),xy(d-15,28-axis)],
    ids:[upper.ids[14],upper.ids[15],lower.ids[15],lower.ids[14]],
  }];
  function outlet(aft:number,y:number,r:number,len:number,count:number) {
    const bore=r*.73;
    const pipe=axial(aft,y,[[0,r+1],[2,r],[len-5,r],[len-4,r+.8],[len-2,r+.8],
      [len,r-.3],[len,bore+.5],[len-.9,bore],[-6,bore]],count);
    openings.push(pipe[0]);
    surface(pipe[pipe.length-1],[],true);
  }
  outlet(d,axis,10.6,60,24);
  outlet(d-18,axis+15,4.6,28,16);
  surface(drum[drum.length-1],openings,true);
  // Keep the two oil housing registers fixed; sweep the upper chamber
  // toward the accessory face, clear of the left intake sleeve.
  for (let i=0;i<casting.positions.length;i+=3) {
    const h = casting.positions[i+1]*900+40;
    casting.positions[i] -= 80/900 * THREE.MathUtils.smoothstep(h,lip,axis-28);
  }
  return casting.build();
}

// PET 104-002 #1. Exterior below the flange only. Scan offsets are in
// micrometres from the centre of the mating plane, in vehicle axes.
export const oilPanSeat = v3(12,153,-992);
function oilPan1() {
  const {positions,indices} = oilPanShell;
  const points = new Float32Array(positions.length);
  const p = new THREE.Vector3();
  for (let i=0;i<positions.length;i+=3) {
    p.fromArray(positions,i).multiplyScalar(.001).add(oilPanSeat);
    points.set(nativePoint(p),i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export const lubricationParts = [{
  target:"Engine981__oilPan1", pos:"104-002 · 1", name:"发动机油底壳（下部件）",
  oem:"9A1.107.032.76", alternate:"旧版：9A1.107.032.75。仅下部外壳。", successor:null, eur:undefined,
  geometry:oilPan1, color:0x999fa5, metalness:.56, roughness:.48,
},{
  target:"Engine981__oilSeparator31", pos:"104-005 · 31", name:"油分离器",
  oem:"0PB.115.099.A", alternate:"旧版 PET：9A1.107.042.01。下方双接口与固定耳安装在 24 号导油罩上。", successor:null, eur:undefined,
  geometry:oilSeparator31, color:0x303337, metalness:.02, roughness:.58,
},{
  target:"Engine981__oilFilterInsert30", pos:"104-005 · 30", name:"机油滤芯",
  oem:"0PB.115.466.A", alternate:"旧版 PET：9A1.107.224.00。安装在 2 号滤清器外壳内。", successor:null, eur:undefined,
  geometry:oilFilterInsert30, color:0xffffff, metalness:0, roughness:.83,
},{
  target:"Engine981__oilFilterCup2", pos:"104-005 · 2", name:"机油滤清器外壳",
  oem:"0PB.115.403.A", alternate:"滤油器套件，旧版 PET：9A1.107.024.00。装在 24 号导油罩下方，30 号滤芯单列。", successor:null, eur:undefined,
  geometry:oilFilterCup2, color:0x292c30, metalness:.03, roughness:.51,
},{
  target:"Engine981__oilPressureSender1", pos:"104-005 · 1", name:"机油压力传感器",
  oem:"948.606.213.00", alternate:"安装在 24 号导油罩的测压口。", successor:null, eur:undefined,
  geometry:oilPressureSender1, color:0x313539, metalness:.04, roughness:.56,
},{
  target:"Engine981__coolantSupply21", pos:"104-005 · 21", name:"机油热交换器进水软管",
  oem:"9A1.106.611.00", alternate:"冷却液正程，小端接 25 号热交换器前水嘴。", successor:null, eur:undefined,
  geometry:coolantSupply21, color:0x24272a, metalness:0, roughness:.86,
},{
  target:"Engine981__coolantReturn19", pos:"104-005 · 19", name:"冷却液回水软管（变径短接）",
  oem:"9A1.106.665.00", alternate:"小端连接 15 号回水三通管。", successor:null, eur:undefined,
  geometry:coolantReturn19, color:0x24272a, metalness:0, roughness:.86,
},{
  target:"Engine981__coolantReturn15", pos:"104-005 · 15", name:"机油热交换器冷却液回水三通管",
  oem:"9A1.106.669.02", alternate:"含固定耳，连接 17 号回水软管和 19 号回水管。", successor:null, eur:undefined,
  geometry:coolantReturn15, color:0x8e9296, metalness:.69, roughness:.45,
},{
  target:"Engine981__coolantReturn17", pos:"104-005 · 17", name:"机油热交换器冷却液回水软管",
  oem:"9A1.106.667.00", alternate:"连接 25 号机油热交换器后水嘴与 15 号回水管。", successor:null, eur:undefined,
  geometry:coolantReturn17, color:0x24272a, metalness:0, roughness:.86,
},{
  target:"Engine981__oilCooler25", pos:"104-005 · 25", name:"机油热交换器",
  oem:"9A1.107.450.10", alternate:"安装于 24 号导油罩，冷却液接口分别连接 21 号和 17 号软管。", successor:null, eur:undefined,
  geometry:oilCooler25, color:0xb2b6b8, metalness:.74, roughness:.42,
},{
  target:"Engine981__oilHousing24", pos:"104-005 · 24", name:"导油罩总成",
  oem:"9A1.107.020.14", alternate:"旧版 PET：9A1.107.020.11；热交换器、油分离器、机油压力传感器与滤油器单列。", successor:null, eur:undefined,
  geometry:oilHousing24, color:0x9c9fa1, metalness:.64, roughness:.51,
},{
  target:"Engine981__oilFillerBracket26", pos:"104-005 · 26", name:"机油加注管支架",
  oem:"9A1.107.216.21", alternate:"支撑 27 号机油加注管；不含 29 号螺栓。", successor:null, eur:undefined,
  geometry:oilFillerBracket26, color:0x45474a, metalness:.56, roughness:.49,
},{
  target:"Engine981__oilFillerCap9", pos:"104-005 · 9", name:"机油加注口锁紧盖",
  oem:"981.107.035.08", alternate:"旧版 PET：981.107.035.06；安装在 16 号机油加注接管上。", successor:null, eur:undefined,
  geometry:oilFillerCap9, color:0x28292b, metalness:.02, roughness:.54,
},{
  target:"Engine981__oilFillerTube16", pos:"104-005 · 16", name:"机油加注接管",
  oem:"981.107.160.05", alternate:"旧版 PET：981.107.160.04；下接 23 号管，9 号锁紧盖单列。", successor:null, eur:undefined,
  geometry:oilFillerTube16, color:0x34383b, metalness:.04, roughness:.62,
},{
  target:"Engine981__oilFillerTube23", pos:"104-005 · 23", name:"机油加注管（加注口端）",
  oem:"981.107.265.03", alternate:"连接 10 号中段管与 16 号加注接管。", successor:null, eur:undefined,
  geometry:oilFillerTube23, color:0x34383b, metalness:.04, roughness:.64,
},{
  target:"Engine981__oilFillerTube10", pos:"104-005 · 10", name:"机油加注管（中段）",
  oem:"981.107.264.01", alternate:"连接 11 号软管与 23 号机油加注管。", successor:null, eur:undefined,
  geometry:oilFillerTube10, color:0x34383b, metalness:.04, roughness:.64,
},{
  target:"Engine981__oilFillerHose11", pos:"104-005 · 11", name:"机油加注软管",
  oem:"981.107.274.00", alternate:"连接 27 号发动机端加注管与 10 号加注管。", successor:null, eur:undefined,
  geometry:oilFillerHose11, color:0x24272a, metalness:0, roughness:.86,
},{
  target:"Engine981__oilFillerNeck27", pos:"104-005 · 27", name:"机油加注管（发动机端）",
  oem:"9A1.107.016.22", alternate:"上端连接 11 号加注软管。", successor:null, eur:undefined,
  geometry:oilFillerNeck27, color:0x34383b, metalness:.04, roughness:.64,
}];
