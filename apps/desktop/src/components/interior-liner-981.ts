import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { resolveTopCode, TOP_OPTIONS_SPEC } from "@porsche981/domain";
import type { FrontFit } from "./exterior-981";
import * as THREE from "three";
import placements from "../../../../data/seed/xray/transforms.template.json";
import states from "../../../../data/seed/xray/mesh-state.template.json";

type Point = [number, number, number];
const { smoothstep: smooth, lerp } = THREE.MathUtils;
const tau = 2 * Math.PI;

// Coordinates in installed vehicle mm: +X left, +Y up, +Z forward.
// Keep each PET item on its own node for selection, saved offsets and pricing.
class Form {
  xyz: number[] = [];
  faces: number[] = [];

  patch(n: number, m: number, at: (u: number, v: number) => Point,
    cut?: (i: number, j: number) => boolean) {
    const start = this.xyz.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = this.xyz.length / 3, b = a + n + 1;
      this.xyz.push(...at(i/n, j/m));
      if (i < n && j < m && !cut?.(i,j)) this.faces.push(a,b,a+1, a+1,b,b+1);
    }
    return start;
  }

  // Closed cross sections with separate corner radii, rolled rims and a solid floor.
  loft(rings: number[][], floor = false, shape?: (p: Point, row: number) => Point) {
    const cols = 36;
    const first = this.patch(cols,rings.length-1,(u,v) => {
      const row = Math.round(v*(rings.length-1));
      const [x,y,z,w,d,r] = rings[row];
      if (u === 1) u = 0; // join both ends of the straight right wall
      const q = Math.floor(u*4);
      const angle = (q + Math.min(1,(u*cols-q*9)/8)) * Math.PI/2;
      const p: Point = [x + (q===0 || q===3 ? w-r : r-w) + r*Math.cos(angle),
        y, z + (q<2 ? d-r : r-d) + r*Math.sin(angle)];
      return shape ? shape(p,row) : p;
    });
    if (floor) for (let i=1; i<cols-1; i++) this.faces.push(first,first+i+1,first+i);
  }

  geometry(inverse: THREE.Matrix4) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.xyz,3));
    g.setIndex(this.faces);
    g.scale(.001,.001,.001).applyMatrix4(inverse);
    g.computeVertexNormals();
    return g;
  }
}

// PET 807-000 / WM 700519. Installed millimetres, +X to vehicle left.
// Station profiles measured on the original installed 807-000 assembly.
// Preserve the separate opening, lock wall and LH/RH wing datums.
type Plan = [number, number];
const mouthZ = 1632;
function sill(x: number, z: number) {
  const d = z - 1000;
  return 671 - .121*d - .000131*d*d - 13*(x/530)**2;
}
function contour(side: boolean, sign: number, t: number, w: number, d: number, r: number, cz: number): Plan {
  const run = (side ? d : w) - r;
  const l = Math.abs(t)*(run + r*Math.PI/4);
  const angle = Math.max(0,l-run)/r;
  const along = Math.sign(t)*(Math.min(l,run)+r*Math.sin(angle));
  const across = sign*((side ? w : d) - r*(1-Math.cos(angle)));
  return side ? [across,cz+along] : [along,cz+across];
}
function lip(side: boolean, sign: number, t: number, offset = 0) {
  return contour(side,sign,t,430+offset,199+offset,77+offset,mouthZ);
}
const ridge = (t:number, radius:number) => 1-smooth(Math.abs(t),radius*.22,radius);

// The original footwell is narrow and deep. The side return above the
// wheel arch belongs near the mouth, not halfway down the carpet.
// height, half width, aft limit, front limit, corner, follow rim
const bucketProfile = [
  [-11,268,1530,1795,36,0], [-9,286,1515,1805,41,0],
  [-4,301,1500,1819,44,0], [8,312,1476,1834,48,0],
  [25,320,1460,1848,51,0], [43,322,1457,1847,53,0],
  [57,323,1458,1844,55,0], [177,324,1460,1843,57,0],
  [197,325,1456,1843,58,0], [206,326,1449,1842,58,0],
  [212,326,1428,1842,59,0], [222,327,1418,1842,59,0],
  [242,328,1417,1842,60,0], [320,331,1421,1841,61,0],
  [368,335,1424,1840,62,0], [377,343,1426,1839,63,0],
  [384,358,1427,1838,64,0], [388,396,1429,1837,65,0],
  [397,414,1431,1835,66,0], [403,422,1433,1833,69,0],
  [200,426,1434,1832,72,.5], [-24,428,1434,1831,74,1],
  [-11,430,1433,1831,77,1], [-6,432,1431,1833,79,1],
  [-5,435,1428,1836,82,1], [1,433,1430,1834,80,1],
  [6,436,1427,1837,83,1], [8,440,1423,1841,87,1],
  [5,444,1419,1845,91,1], [0,445,1418,1846,92,1],
  [-14,445,1418,1846,92,1]
];
function bucketPoint(side:boolean,sign:number,t:number,row:number):Point {
  const [h,w,back,front,r,follow]=bucketProfile[row];
  const [x,z]=contour(side,sign,t,w,(front-back)/2,r,(front+back)/2);
  // Relief behind the right-hand sealant case.
  const pocket=side && sign<0 ? smooth(h,270,322)*(1-smooth(h,375,403))*
    smooth(z,1445,1480)*(1-smooth(z,1685,1735)) : 0;
  const y=h+follow*sill(x,z);
  const neck=smooth(z,1680,1824)*smooth(y,370,408);
  // Offset for the front face of the compressor lid behind the bulkhead.
  const relief=28*(1-smooth(Math.abs(x),132,173))*smooth(y,411,456)*(1-smooth(z,1455,1520));
  return [x*(1-.108*neck)-75*pocket,y,z+relief];
}
// Emboss the carpet itself between the original wall stations. Keep the socket,
// lamp and seal on their own datums, with no second skin across the recess.
function bulkhead(f:Form,first:number) {
  const p=f.xyz, at=(i:number,j:number)=>first+j*49+i;
  const rows:number[]=[];
  for (const [j,n] of [4,2,1,1,1,1,17,24,4].entries()) {
    for (let i=0;i<n;i++) if (i || j) rows.push(13+j+i/n);
  }
  const nx=108,ny=rows.length-1;
  const patch=f.patch(nx,ny,(u,v)=>{
    const row=rows[Math.round(v*ny)], j=Math.floor(row);
    const span=lerp(p[3*at(42,j)],p[3*at(42,j+1)],row-j);
    const height=lerp(p[3*at(24,j)+1],p[3*at(24,j+1)+1],row-j);
    const width=218+52*smooth(height,353,430);
    const t=2*u-1, a=Math.abs(t);
    const extent=lerp(width+13,span,smooth(height,430,490));
    const x=Math.sign(t)*(a<=1/3 ? 180*a : lerp(60,extent,(3*a-1)/2));
    const col=24+18*x/span,i=Math.floor(col);
    const sample=(k:number)=>{
      const a=3*at(i,j)+k,b=a+147;
      return lerp(lerp(p[a],p[a+3],col-i),lerp(p[b],p[b+3],col-i),row-j);
    };
    const y=sample(1), z=sample(2), d=Math.abs(x);
    const border=Math.min(width-d,y-343,476-y);
    const panel=6*ridge(border-9,11)-3*smooth(border,10,23);
    const lamp=Math.max(d-39,Math.abs(y-515)-12);
    const rim=5*ridge(lamp-2,6)-1.5*(1-smooth(lamp,-4,0));
    const fold=2.5*ridge(row-21,.23)*smooth(y,556,565);
    return [x,y,z+panel+rim+fold];
  });
  const inner=(i:number,j:number)=>patch+j*(nx+1)+i;
  const bridge=(a:number,b:number,c:number,d:number)=>f.faces.push(a,b,c,c,b,d);
  for (const top of [false,true]) {
    const r=top ? 22 : 13, y=top ? ny : 0;
    const anchor=(i:number)=>at(24+Math.round(18*p[3*inner(i,y)]/p[3*inner(nx,y)]),r);
    for (let i=0;i<nx;i++) {
      const j=anchor(i),k=anchor(i+1),a=inner(i,y);
      if (top) f.faces.push(j,a+1,a);
      else f.faces.push(j,a,a+1);
      if (j!==k) f.faces.push(j,top ? k : a+1,top ? a+1 : k);
    }
  }
  for (const left of [true,false]) {
    const i=left ? 5 : 43, edge=left ? 0 : nx, step=left ? 1 : -1;
    const tri=(a:number,b:number,c:number)=>left ? f.faces.push(a,b,c) : f.faces.push(a,c,b);
    tri(at(i,13),inner(edge,0),at(i+step,13));
    for (let k=0;k<ny;k++) {
      const j=Math.round(rows[k]);
      tri(at(i,j),inner(edge,k+1),inner(edge,k));
      if (j!==Math.round(rows[k+1])) tri(at(i,j),at(i,j+1),inner(edge,k+1));
    }
    tri(at(i,22),at(i+step,22),inner(edge,ny));
  }
  // Roll the back edge down behind the seal instead of through the front face.
  let prev=at(4,30);
  for (const [drop,depth] of [[6,3],[9,10],[11,22]]) {
    const start=p.length/3;
    for (let i=0;i<=40;i++) {
      const k=3*at(i+4,30), t=smooth(Math.min(i,40-i),-1,3);
      p.push(p[k],p[k+1]-drop*t,p[k+2]-depth*t);
      if (i) bridge(prev+i-1,start+i-1,prev+i,start+i);
    }
    prev=start;
  }
}

function frontBucket(f: Form) {
  const centre = f.xyz.length/3;
  f.xyz.push(0,-11,1654);
  let floorEdge=0,back=0;
  for (const side of [true,false]) for (const sign of [-1,1]) {
    const n=bucketProfile.length-1;
    const first = f.patch(48,n,(u,v)=>bucketPoint(side,sign,2*u-1,Math.round(v*n)),
      (i,j)=>!side && (sign>0 ? j>=5 : (j===19 && i===4) || (j>=13 && j<22 && i>=5 && i<43)));
    if (!side && sign<0) {
      back=first;
      // Recess for the aft locating tongue of #22, within one bulkhead cell.
      const a=first+19*49+4, rim=[a,a+49,a+50,a+1], base=f.xyz.length/3;
      for (const i of rim) f.xyz.push(f.xyz[i*3],f.xyz[i*3+1],f.xyz[i*3+2]-34);
      for (let i=0;i<4;i++) {
        const j=(i+1)%4;
        f.faces.push(rim[i],rim[j],base+i,base+i,rim[j],base+j);
      }
      f.faces.push(base,base+1,base+2,base,base+2,base+3);
    }
    if (!side && sign>0) floorEdge=first+5*49;
    for(let i=0;i<48;i++) {
      const a=first+i;
      if ((side ? sign : -sign)>0) f.faces.push(centre,a+1,a);
      else f.faces.push(centre,a,a+1);
    }
  }
  // Close the shoulders against the separate carrier return. Avoid a
  // fictitious flat wall over the original opening.
  for (const sign of [-1,1]) {
    const faceStart=f.faces.length;
    const shoulder=f.patch(12,bucketProfile.length-6,(u,v)=>{
      const row=5+Math.round(v*(bucketProfile.length-6));
      const [x,y,z]=bucketPoint(true,sign,1,row);
      const edge=306+11*smooth(y,320,397);
      const r=smooth(u,0,.58);
      const roll=4*smooth(row,19,24)*(1-smooth(row,27,30));
      return [lerp(x,sign*edge,u),y,lerp(z,1846-roll,r)];
    });
    // The positive-X shoulder winds outwards in the source grid. Match the floor normals.
    if (sign>0) for (let i=faceStart;i<f.faces.length;i+=3) {
      [f.faces[i+1],f.faces[i+2]]=[f.faces[i+2],f.faces[i+1]];
    }
    // Join the rounded floor to the shoulder without closing the carrier opening.
    const foot=floorEdge+(sign<0?0:48), next=foot-sign;
    const join=(a:number,b:number,c:number)=>{
      if (sign<0) f.faces.push(a,b,c); else f.faces.push(a,c,b);
    };
    for (let i=0;i<12;i++) join(shoulder+i,shoulder+i+1,next);
    join(next,shoulder+12,next-sign);
    join(next-sign,shoulder+12,next-2*sign);
  }
  bulkhead(f,back);
}

// #7: the original carrier closes the front from floor level, then rolls
// forward under #8. Do not derive its height from the side shelf of #1.
function lockLiner(f: Form) {
  const panel=(t:number,v:number):Point=>{
    const a=Math.abs(t), top=smooth(v,.83,1);
    const x=t*(342+31*smooth(v,.72,.84));
    const edge=Math.min(338*(1-a),v*480,380-v*480);
    const pad=16*smooth(edge,5,21)+3*ridge(edge-27,8);
    const tongue=9*ridge(x,30)*smooth(v,.72,.82)*(1-top);
    return [x,-4+(472+12*a*a)*v,1861+28*v+15*top-13*a*a-pad-tongue];
  };
  const panelStart=f.patch(56,32,(u,v)=>panel(2*u-1,v));
  const rim=[[0,0],[5,3],[11,4],[17,2],[19,-2],[20,-8],[26,-11],
    [31,-9],[33,-4],[39,-3],[45,-12],[56,-24],[60,-33]];
  const rail=f.patch(56,rim.length-1,(u,v)=>{
    const [x,y,z]=panel(2*u-1,1);
    const [depth,h]=rim[Math.round(v*(rim.length-1))];
    return [x,y+h,z-depth];
  });
  const returns:Plan[]=[];
  for(const s of [-1,1]){
    const faceStart=f.faces.length;
    const start=f.patch(8,31,(u,t)=>{
      const v=t*31/32, [x,y,z]=panel(s,v);
      return [x-24*s*u,y,z-(21+46*smooth(v,.72,1))*u];
    });
    if (s<0) for (let i=faceStart;i<f.faces.length;i+=3) {
      [f.faces[i+1],f.faces[i+2]]=[f.faces[i+2],f.faces[i+1]];
    }
    returns.push([s,start]);
  }
  return ()=>{
    // Roll the stamped lower edge onto the carpet lip without changing the floor height.
    const p=f.xyz;
    for (let j=1;j<12;j++) for (let i=1;i<56;i++) {
      const k=3*(panelStart+57*j+i), x=Math.abs(p[k]-6.78);
      const seat=1847.6+3*smooth(x,230,295)+1-smooth(p[k+1],125,142);
      const z=Math.max(p[k+2],seat);
      if (j===3) p[k+2]=lerp(1847.66,z,smooth(x,306,331));
      else if (j===4) p[k+2]=lerp(1847.66,z,.45+.55*smooth(x,290,330));
      else p[k+2]=z;
    }
    // Fit the returns to #1 after the carrier and tub have been scaled independently.
    for (const [side,start] of returns) for (let j=0;j<=28;j++) {
      const tip=3*(start+9*j+8), y=f.xyz[tip+1];
      const w=smooth(y,114,140);
      if (!w) continue;
      const dx=6.78+side*(305.67+10.99*smooth(y,313,383))-f.xyz[tip];
      const lower=1-smooth(y,170,230);
      const dz=1846.46+.35*lower-p[tip+2], bow=(41-12*lower)*(1-smooth(y,260,360));
      for (let i=1;i<=8;i++) {
        const u=i/8, k=tip-3*(8-i);
        f.xyz[k]+=u*u*w*dx;
        f.xyz[k+2]+=u*w*(dz-bow*(1-u));
      }
    }
    // The top four rows roll back up to the last four rim cells, not through the rim.
    for (const [side,start] of returns) {
      const edge=side<0?0:56;
      const end=rail+12*57+edge, base=start+28*9;
      const depth=f.xyz[(start+31*9+8)*3+2];
      for (let i=0;i<=8;i++) {
        const u=i/8, p=3*(base+i), r=end-side*Math.floor(i/2);
        const bend=[f.xyz[p],f.xyz[3*(base+9)+1],lerp(depth,1846.46,smooth(u,0,1))];
        for (let k=0;k<3;k++) {
          const tip=lerp(f.xyz[3*r+k],f.xyz[3*(r-side)+k],(i%2)/2);
          for (let j=1;j<=3;j++) f.xyz[p+27*j+k]=lerp(bend[k],tip,(j-1)/3);
        }
      }
      // Stitch two grid intervals to each rim edge without leaving a mid-edge vertex.
      for (let i=0;i<8;i+=2) {
        const a=base+27+i, b=end-side*i/2;
        if (side<0) f.faces.push(a,a+1,b, a+1,b-side,b, a+1,a+2,b-side);
        else f.faces.push(a,b,a+1, a+1,b,b-side, a+1,b-side,a+2);
      }
      const outline=[base,...[29,30,31,32].map(j=>panelStart+j*57+edge),
        ...rim.slice(1).map((_,j)=>rail+(j+1)*57+edge),base+27,base+18,base+9];
      const curve=outline.map(i=>new THREE.Vector2(f.xyz[i*3+1],f.xyz[i*3+2]));
      for (const tri of THREE.ShapeUtils.triangulateShape(curve,[])) {
        const [a,b,c]=tri.map(i=>outline[i]);
        if (side>0) f.faces.push(a,c,b); else f.faces.push(a,b,c);
      }
    }
    // Keep the folded corners behind the shoulder while retaining the two outside datums.
    const clearShoulder=(i:number)=>{
      const k=i*3, z=1846.8-22*smooth(Math.abs(p[k]-6.78),351,365);
      p[k+2]=Math.max(p[k+2],z);
    };
    for (let i=11*57;i<rim.length*57;i++) clearShoulder(rail+i);
    for (const [,start] of returns) for (let i=29*9;i<32*9;i++) clearShoulder(start+i);

    // Seat #7 below #8 in installed mm; the latch axis is offset from the carrier.
    const peak=p[rail*3+2*57*3+1], nose=p[(rail+28)*3+2];
    for (let k=panelStart*3;k<p.length;k+=3) {
      const y=p[k+1], z=p[k+2];
      if (y<=420 || z<=1865) continue;
      const side=p[k]>0?12:-4;
      p[k]-=side*smooth(Math.abs(p[k]),338,374)*smooth(z,1865,1914)*smooth(y,420,441);
      const x=p[k], axis=Math.abs(x+3.99), inner=1889.21-25*(axis/386)**2;
      const relief=Math.max(0,z-1898)*.68*(1-smooth(axis,19,45))*smooth(y,420,443);
      const land=smooth(Math.abs(x),46,78)*(1-smooth(Math.abs(x),78,144));
      p[k+2]=lerp(z-relief,nose,land*smooth(z,1922,1931));
      p[k+1]-=smooth(y,420,461)*smooth(p[k+2]-inner,4,26)*(8+7*(1-smooth(axis,53,78)));
    }
    // Keep the calibrated height at the exposed outer bead, not beneath the cover.
    for (let i=0;i<57;i++) {
      const k=3*(rail+9*57+i);
      p[k+1]=lerp(p[k+1],peak,smooth(Math.abs(p[k]-.58),270,373));
    }
  };
}

// #23 follows the swept base of the windscreen. The central notch clears the
// inboard wiper pivot; the outboard end wraps around the hinge.
function cowlSeam(t:number) {
  const a=Math.abs(t);
  return 1032-142*a*a+33*ridge(t-.17,.13);
}
const cowlSegments=128;
// Keep the two vent jambs at +/-324, independent of the swept outer width.
function cowlColumn(t:number,width:number) {
  return Math.abs(t)<=.5 ? t*648 : Math.sign(t)*lerp(324,width,2*Math.abs(t)-1);
}
function scuttle(f:Form) {
  const profile=[[0,0],[.05,4],[.10,4],[.14,-2],[.25,-3],[.3,0],[.33,-3],
    [.43,-4],[.47,-1],[.51,-5],[.64,-5],[.69,-2],[.73,-6],[.87,-8],[.94,-7],[1,-12],[1,-22]];
  f.patch(cowlSegments,profile.length-1,(u,v)=>{
    const t=cowlColumn(2*u-1,645)/645,a=Math.abs(t);
    const [p,h]=profile[Math.round(v*(profile.length-1))];
    const x=t*lerp(685,645,p);
    const z=lerp(969-268*a*a,cowlSeam(t),p);
    return [x,sill(x,z)+h*(.54+.46*smooth(a,.21,.4))+12*(1-p)-5*smooth(a,.86,.96)-12*smooth(v,.94,1),z];
  });
}

// Seat the return against the installed edge, after the two independent envelope fits.
function fitCowlReturn(p:number[],edge:number[]) {
  const stride=3*(cowlSegments+1), last=p.length-stride;
  const bottom=p[last+1];
  for (let row=0;row<p.length;row+=stride) {
    let right=3;
    for (let i=row;i<row+stride;i+=3) {
      const x=p[i],y=p[i+1],z=p[i+2],d=Math.abs(x);
      if (d>=591) continue;
      while (right<stride-3 && edge[right]<x) right+=3;
      const ratio=(x-edge[right-3])/(edge[right]-edge[right-3]);
      const rear=lerp(edge[right-1],edge[right+2],THREE.MathUtils.clamp(ratio,0,1));
      const pivot=(1-smooth(Math.abs(x-115),20,85))*smooth(z,1080,1123);
      const shoulder=1-smooth(d,420,510)*smooth(row/stride,11,15);
      const drop=(12+9*pivot)*smooth(z-rear,-22,-2)*(1-smooth(d,490,591))*shoulder;
      p[i+1]=row===last ? Math.max(y-drop,Math.min(y,bottom+3)) : y-drop;
    }
  }
}

// #2: longitudinal section through the cover. Model the louvres as open,
// shallow overlapping blades with a rolled leading edge, not vertical bars.
function upperCover(f:Form) {
  const deck=(x:number,z:number,h=0):Point=>{
    const d=Math.abs(x);
    const inset=Math.max(d-338,Math.abs(z-1152)-76);
    const fall=smooth(z,1222,1285);
    const channel=6*ridge(d-373+24*fall,12)+4*ridge(z-1195,7)*(1-smooth(d,330,384));
    const mounted=z+Math.min(1,Math.max(0,(z-1050)/50))*Math.max(0,(1310-z)/210)*57;
    const bow=22*(x/450)**2*(1-smooth(z,1230,1285));
    return [x,sill(x,mounted)-12-8*(1-smooth(inset,-8,9))-channel+h,mounted-bow];
  };
  // U-shaped shoulders around the vent, with four ribs and the two side wells.
  const width=(z:number)=>lerp(645,609,smooth(z,943,1114))-72*smooth(z,1200,1285);
  // WM 852219 #2: form both finger pockets in the sheet, following the rim
  // rather than the taper of the outer edge. Half-width, half-length, inset.
  const grip=[[0,0,19],[6,9,19],[12,16,19],[16,21,18.8],
    [18,23,17.5],[19.5,24.5,2],[21,26,.4],[24,29,0]];
  // A single sheet around the opening avoids cracks at the bowed channels.
  f.patch(cowlSegments,48,(u,v)=>{
    const t=2*u-1,j=Math.round(v*48),rx=cowlColumn(t,645);
    const rear=cowlSeam(rx/645)+22*(rx/450)**2;
    const z=j<=14 ? lerp(rear,1100,j/14) : j<=30 ? 1100+95*(j-14)/16 : 1195+5*(j-30);
    const col=Math.round(Math.abs(t)*cowlSegments/2)-47, row=j-38;
    const ring=Math.max(Math.abs(col),Math.abs(row));
    if (ring<grip.length) {
      const [w,l,depth]=grip[ring];
      const corner=Math.abs(col)===Math.abs(row) ? Math.min(1.35,ring*.25) : 0;
      const span=ring || 1;
      return deck(Math.sign(t)*(435+col*(w-corner)/span),1237+row*(l-corner)/span,-depth);
    }
    const x=cowlColumn(t,lerp(645,width(z),smooth(j,0,13))), a=Math.abs(x);
    const groove=3*ridge(z-1225,10)*(1-smooth(a,350,430));
    return deck(x,z,3*ridge(j-2,2)-groove);
  },(i,j)=>i>=32 && i<96 && j>=14 && j<30);
  for(const s of [-1,1]){
    const cx=s*522,cz=1176;
    const [,,domeZ]=deck(cx,cz);
    const dome=[[76,1],[72,3],[67,11],[60,13],[54,13],[51,9],[47,10],[46,17],[39,27],[32,35],[23,37],[0,39]];
    const sides=48;
    for (const [level,[r,h]] of dome.entries()) {
      const row=f.xyz.length/3;
      for (let i=0;i<(r?sides:1);i++) {
        const angle=tau*i/sides, x=cx+r*Math.cos(angle), z=domeZ+.86*r*Math.sin(angle);
        f.xyz.push(x,sill(x,z+18)-15+h,z);
      }
      if (!level) continue;
      // Wrap the rim and end in a single fan so the normals agree at the seam and pole.
      for (let i=0;i<sides;i++) {
        const j=(i+1)%sides, a=row-sides+i, b=row-sides+j;
        if (r) f.faces.push(a,row+i,b, b,row+i,row+j);
        else f.faces.push(a,row,b);
      }
    }
  }
  // Moulded rain deflector below the slots is recessed, not coplanar with them.
  f.patch(48,6,(u,v)=>deck(654*(u-.5),1096+105*v,-30+4*Math.cos(Math.PI*v)));
  // Share the blade ends with the five ribs. The outside ribs turn down to the deflector.
  const blade=[[0,-5],[1,4],[2,8],[4,9],[7,9],[9,8],[10,-3]];
  const rows=5, pitch=19, steps=blade.length, segments=6;
  const rails=[-324,-169,0,169,324];
  const ribs=rails.map((x,i)=>f.patch(segments,rows*steps,(u,v)=>{
    const k=Math.round(v*rows*steps);
    const z=1100+pitch*Math.floor(k/steps)+blade[k%steps][0];
    const rim=k===0 || k===rows*steps;
    if (i===0 || i===rails.length-1) {
      const t=i===0 ? u : 1-u;
      if (t===0) return deck(x,z,-30);
      const d=(segments*t-1)/(segments-1);
      return deck(x-Math.sign(x)*6.5*d,z,rim?0:-4*smooth(d,0,1));
    }
    return deck(x+11*(u-.5),z,rim?0:-4+4*Math.sin(Math.PI*u));
  }));
  for (let bay=0;bay<ribs.length-1;bay++) {
    const left=rails[bay]+(bay===0?6.5:5.5), right=rails[bay+1]-(bay===rails.length-2?6.5:5.5);
    for (let row=0;row<rows;row++) {
      let prev:number[]=[];
      for (const [k,[dz,h]] of blade.entries()) {
        const offset=(segments+1)*(row*steps+k);
        const line=[ribs[bay]+offset+segments];
        for (let i=1;i<12;i++) {
          const end=i===1 || i===11;
          const x=i===1 ? left+2.5 : i===11 ? right-2.5 : lerp(left+6,right-6,(i-2)/8);
          line.push(f.xyz.length/3);
          const height=offset===0 ? 0 : end ? lerp(-4,h,.8) : h;
          f.xyz.push(...deck(x,1100+pitch*row+dz,height));
        }
        line.push(ribs[bay+1]+offset);
        if (k) for (let i=0;i<12;i++)
          f.faces.push(prev[i],line[i],prev[i+1],prev[i+1],line[i],line[i+1]);
        prev=line;
      }
    }
  }
  // Sweep from the upper panel into the rear corner radii of the luggage seal.
  const apron=f.patch(128,8,(u,v)=>{
    const t=2*u-1,[x,z]=lip(false,-1,t,8);
    const [px,py,pz]=deck(cowlColumn(t,537),1285);
    const ribs=(1-smooth(Math.abs(t),.76,.85))*ridge(v-.4,.15);
    return [lerp(px,x,v),lerp(py,sill(x,z)-7,v)+2*ribs,lerp(pz,z+23*(1-smooth(Math.abs(x),125,175)),v)];
  });
  // Match the installed carpet radius, preserving the vent seam and both Z limits.
  return ()=>{
    const p=f.xyz, last=3*(apron+8*129);
    const radius=92, start=1436.84, depth=p[last+2]-start;
    const reach=Math.sqrt(depth*(2*radius-depth));
    const ends=[Math.abs(p[last]),p[last+128*3]];
    for (let i=0;i<=128;i++) {
      const end=last+3*i, x=p[end], a=Math.abs(x), centre=x>0?361:347.5;
      const shift=(centre+reach-ends[x>0?1:0])*smooth(a,293,381);
      const dx=Math.max(0,a+shift-centre);
      const dz=(start+radius-Math.sqrt(radius*radius-dx*dx)-p[end+2])*smooth(a,252,306);
      for (let j=3;j<=8;j++) {
        const k=end-3*129*(8-j), t=smooth(j,2,8);
        p[k]+=Math.sign(x)*t*shift;
        p[k+2]+=t*dz;
        const z=p[k+2], shelf=569.4-.28*(z-1400);
        p[k+1]-=smooth(Math.abs(p[k]),355,378)*smooth(z,1330,1380)*Math.max(0,p[k+1]-shelf);
      }
    }
  };
}

// #4 L/R: rolled rain channels, rear ribs, flared returns and front stops.
function wingCover(f:Form,sign:number) {
  const cross = [[0,-14],[.018,-4],[.056,-4],[.09,-7],[.14,-10],[.19,-10],[.24,-8],
    [.28,-5],[.34,-4],[.54,-5],[.78,-4],[.87,-3],[.92,1],[.97,1],[1,-3],[1,-17]];
  // The original wings run all the way to the windscreen and are not
  // mirrored. Interpolate at the stations of the installed left/right rails.
  const rail = sign<0 ? [
    [718,626,671,623],[915,555,645,651],[1120,549,608,656],
    [1250,456,580,652],[1400,404,552,625],[1460,377,541,604],
    [1580,420,521,573],[1690,411,493,545],[1800,376,463,510],
    [1880,349,442,478],[1921,366,426,463]
  ] : [
    [776,580,621,635],[915,534,605,651],[1120,519,581,652],
    [1250,447,570,642],[1400,405,543,612],[1460,370,532,594],
    [1580,425,516,562],[1690,418,497,530],[1800,392,477,493],
    [1860,376,458,461],[1899,387,436,441]
  ];
  const strip=(u:number,v:number,h:number):Point=>{
    const station=v*(rail.length-1), i=Math.min(Math.floor(station),rail.length-2);
    const get=(j:number)=>lerp(rail[i][j],rail[i+1][j],station-i);
    const z=get(0),x=sign*lerp(get(1),get(2),u);
    const recess=18*smooth(v,.36,.51)*(1-smooth(v,.7,.92))*(1-u);
    const seat=ridge(z-1201,153)*(1-smooth(u,0,1));
    return [x+sign*Math.max(0,555-get(1))*seat*(1-u),get(3)+h-recess-35*seat,z];
  };
  const col=cross.length;
  const skin=f.patch(col-1,80,(u,v)=>{
    const [q,h]=cross[Math.round(u*(col-1))];
    return strip(q,v,h);
  },(i,j)=>i>=7 && ((i<10 && j>=26 && j<44) || (i<11 && j>=68 && j<77)));

  const at=(i:number,j:number)=>skin+j*col+i;
  // Press the ribs into the skin. The end rows share the original coarse edge.
  for (let i=7;i<10;i++) {
    const steps=[4,12,14][i-7];
    let row:number[]=[];
    for (let j=26;j<=44;j++) {
      const prev=row;
      row=[];
      const height=4*Math.sin(Math.PI*(j-26)/18);
      for (let k=0;k<=steps;k++) {
        const t=k/steps, q=lerp(cross[i][0],cross[i+1][0],t);
        const d=Math.min(Math.abs(q-.35),Math.abs(q-.48),Math.abs(q-.61));
        const rise=height*(1-smooth(d,0,.052));
        if (!k || k===steps || j===26 || j===44) {
          const index=at(i+(k===steps?1:0),j);
          if (!k && j>26 && j<44) f.xyz[3*index+1]+=rise;
          row.push(index);
        } else {
          row.push(f.xyz.length/3);
          f.xyz.push(...strip(q,j/80,lerp(cross[i][1],cross[i+1][1],t)+rise));
        }
        if (j===26 || !k) continue;
        const a=prev[k-1], b=prev[k], c=row[k-1], e=row[k];
        if (a!==b) f.faces.push(a,c,b);
        if (c!==e) f.faces.push(b,c,e);
      }
    }
  }
  // Keep the inner gutter wall below the cover even where its top edge rises.
  const gutter=f.patch(4,80,(u,v)=>{
    const [x,y,z]=strip(0,v,-14);
    return [x-sign*6*u,y-42*u,z];
  });
  // Downturned outer flange, terminated short of the bumper overlap.
  f.patch(4,80,(u,v)=>{
    const [x,y,z]=strip(1,v,-17);
    return [x-sign*5*u,y-(25+19*smooth(v,.87,1))*u,z];
  });
  // Stitch the sloping stop to the surrounding skin with a single centre vertex.
  const [cx,cy,cz]=strip(.60,.895,0);
  const edge:number[]=[], inside:number[]=[];
  for (let i=7;i<11;i++) edge.push(at(i,68));
  for (let j=68;j<77;j++) edge.push(at(11,j));
  for (let i=11;i>7;i--) edge.push(at(i,77));
  for (let j=77;j>68;j--) edge.push(at(7,j));
  for (let j=69;j<77;j++) for (let i=8;i<11;i++) inside.push(at(i,j));
  const vertex=(x:number,y:number,z:number)=>{
    const id=inside.pop() ?? f.xyz.length/3;
    f.xyz[3*id]=x;f.xyz[3*id+1]=y;f.xyz[3*id+2]=z;
    return id;
  };
  const sides=28;
  const sector=(i:number)=>Math.atan2(f.xyz[3*i+2]-cz,sign*(f.xyz[3*i]-cx))*sides/tau;
  let ring:number[]=[];
  for (const [r,h] of [[18.5,sign<0?-3.55:-3],[17.8,sign<0?-3.35:-2.8],[17,-1],[14,3],[13,8],[10,10],[8,10]]) {
    const next=Array.from({length:sides},(_,i)=>{
      const angle=tau*i/sides, dz=r*Math.sin(angle);
      return vertex(cx+sign*r*Math.cos(angle),cy+h-.38*dz,cz+dz);
    });
    if (!ring.length) {
      // Join each boundary edge to its sector, never triangulate along a straight rail.
      const slot=(k:number)=>next[(k+sides)%sides];
      edge.forEach((a,i)=>{
        const b=edge[(i+1)%edge.length], lo=sector(a);
        let hi=sector(b);
        if (hi<lo) hi+=sides;
        const mid=Math.round((lo+hi)/2);
        f.faces.push(a,slot(mid),b);
        for (let k=Math.round(lo);k<Math.round(hi);k++)
          f.faces.push(k<mid?a:b,slot(k),slot(k+1));
      });
    } else {
      for (let i=0;i<ring.length;i++) {
        const j=(i+1)%ring.length;
        f.faces.push(ring[i],next[i],ring[j],ring[j],next[i],next[j]);
      }
    }
    ring=next;
  }
  const centre=vertex(cx,cy+10,cz);
  ring.forEach((id,i)=>f.faces.push(id,centre,ring[(i+1)%ring.length]));
  // Installed mm after calibration. The carpet rolls over at different Z
  // stations on each side; keep the return above it and the adjoining shelf.
  return ()=>{
    const p=f.xyz;
    // Stations 12–25: seat the gutter under #2 and flare around the strut domes.
    const edge=[586,581,576,573,571,570,570,570,570,570,562,553,544,532];
    const ledge=[649,643,638,632,626,622,617,612,607,602,598,598,602,620];
    const channel=[0,.04,.12,.21,.32,.46,.59,.75,.90,1];
    const groove=[-9,-1,0,-2,-4,-4,-3,-1,0,0];
    const turn=[.31,.56,.78,.93];
    for (let row=0;row<edge.length;row++) {
      const i=row+12, top=3*(skin+i*cross.length), wall=3*(gutter+i*5);
      const shoulder=edge[row]+2-(sign>0?4:0);
      const inner=Math.min(sign*p[top],shoulder-14), outer=sign*p[top+14*3];
      const height=ledge[row], crest=p[top+12*3+1];
      for (let j=0;j<14;j++) {
        const k=top+3*j;
        if (j<10) {
          p[k]=sign*lerp(inner,shoulder,channel[j]);
          p[k+1]=Math.min(p[k+1],height+groove[j]);
        } else {
          p[k]=sign*lerp(shoulder,outer,turn[j-10]);
          if (j<12) p[k+1]=Math.min(p[k+1],lerp(height,crest,j===10 ? .33 : .81));
        }
      }
      const dx=p[top]-p[wall], dy=p[top+1]-p[wall+1];
      for (let j=0;j<=4;j++) {
        p[wall+3*j]+=dx;
        p[wall+3*j+1]+=dy;
      }
    }
    // Turn the inner wall down at the transition from the dome to the shelf.
    for (let i=24;i<=26;i++) {
      const wall=3*(gutter+i*5);
      for (let j=1;j<=4;j++) p[wall+3*j]=p[wall]-sign*j/4;
    }
    const shelf=[589,597.5,595.1,591.7,587.7,582.7,577.5,572,569.9,567.8,565.7];
    const rear=sign<0 ? [563.6,564.5,574.3,575.5,563,546] : [565,572.5,577.2,571,561,544];
    const front=sign<0 ? [458,469,473.2,471,464] : [463,475.2,474,471.3,460];
    for (let i=0;i<=80;i++) {
      const top=3*(skin+i*cross.length), wall=3*(gutter+i*5);
      const z=p[top+2];
      let seat:number;
      if (sign<0 && z>1830) {
        // WM 700219: the right cover lifts off the lock carrier.
        seat=Math.min(444+1.2*(z-1830),481.6-.057*Math.max(0,z-1865)-.24*Math.max(0,z-1894));
        for (let j=0;j<8;j++) {
          const k=top+3*j+1;
          const roll=2.1+3.4*smooth(j,0,1)-2.4*smooth(j,2,5)+1.2*smooth(j,5,7);
          p[k]+=Math.max(0,seat+roll-p[k])*(1-smooth(j,4,9));
        }
      } else {
        // Lower Y at the 80-step strip stations: shelf 25–35, rear 36–41, front 62–66.
        seat=shelf[i-25] ?? rear[i-36] ?? front[i-62];
        if (seat===undefined || seat<=p[wall+13]) continue;
        const rise=Math.max(0,seat+2.5-p[top+1]);
        for (let j=0;j<6;j++) p[top+3*j+1]+=rise*(1-smooth(j,0,6));
      }
      const bottom=Math.max(p[wall+13],seat);
      for (let j=0;j<=4;j++) p[wall+3*j+1]=lerp(p[top+1],bottom,j/4);
    }
  };
}

// #8: crescent-shaped latch escutcheon, cross aperture and recessed return.
function latchTrim(f:Form) {
  const point=(u:number,v:number,h=0):Point=>{
    const t=2*u-1,ix=t*363,iz=1889-25*t*t;
    const x=lerp(t*386,ix,v);
    const z=lerp(iz,2035-105*t*t,v);
    const turn=smooth(v,.88,1),a=Math.abs(x);
    const recess=(1-smooth(a,52,65))*smooth(v,.12,.24)*(1-smooth(v,.7,.83));
    return [x,469+10*t*t-(38-25*t*t)*v+4*Math.sin(Math.PI*v)-5*turn-7*recess+h,z];
  };
  const cut=(i:number,j:number)=>i>=47&&i<49&&j>=4&&j<19||i>=43&&i<53&&j>=10&&j<13;
  f.patch(96,24,point,cut);
  for(let j=4;j<19;j++) for(let i=43;i<53;i++){
    if(!cut(i,j))continue;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(cut(i+dx,j+dz))continue;
      f.patch(1,3,(u,v)=>point((i+(dx>0?1:dx<0?0:u))/96,(j+(dz>0?1:dz<0?0:u))/24,-14*v));
    }
  }
  f.patch(96,3,(u,v)=>point(u,1,-22*v));
  for(const end of [0,1]){
    // Match the top grid and the three rows of the 22 mm front return.
    f.patch(24,5,(u,v)=>{
      const depth=35-7*end*(1-smooth(u,0,.18));
      const drop=v<=.6 ? 22*v/.6 : lerp(22,depth,(v-.6)/.4);
      return point(end,u,-drop);
    });
  }
}

// #25 carrier and #26 lid occupy the bay under the scuttle, not the cargo floor.
function compressor(f:Form,lid:boolean) {
  if(lid){
    f.loft([[0,552,1138,137,91,12],[0,581,1138,137,91,12],[0,584,1138,134,88,10],
      [0,584,1138,128,82,9],[0,582,1138,125,79,9]],false);
    f.patch(42,20,(u,v)=>{
      const x=(u-.5)*250, z=(v-.5)*158;
      const grip=ridge(Math.abs(x)-48,7)*ridge(z,59);
      return [x*(1-.035*smooth(Math.abs(z),68,79)*smooth(Math.abs(x),112,125)),582+3*grip,1138+z];
    });
    for(const s of [-1,1])f.loft([[s*104,538,1230,14,4,2],[s*104,578,1230,14,4,2]],true);
    return;
  }
  // Include the carrier's downward return, not a uniformly stretched tray.
  f.loft([[18,365,1063,59,6,5],[18,371,1063,62,9,6],
    [18,452,1063,62,9,6],[18,469,1066,72,10,6]],true);
  f.loft([[0,456,1138,117,73,8],[0,460,1138,121,77,9],
    [0,467,1138,123,79,10],[0,554,1138,126,81,11],[0,560,1138,131,86,12],
    [0,565,1138,131,86,12],[0,565,1138,122,77,10],[0,468,1138,113,69,9]],true);
  for(const s of [-1,1]){
    for(const z of [1088,1141,1191]) f.patch(6,8,(u,v)=>
      [s*(119+10*v+8*Math.sin(Math.PI*u)),461+94*v,z+15*u]);
    f.loft([[s*137,466,1142,21,38,6],[s*137,474,1142,21,38,6]],true);
  }
}

// PET 807-000 #22 and WM 700519. The ribs and finger cup share the skin.
function bottleCover(f:Form) {
  const rows=84, face=48;
  const section=(z:number)=>{
    const top=526-46*(z-1464)/228;
    const end=Math.min(z-1464,1692-z);
    const roll=11-Math.sqrt(121-Math.max(0,11-end)**2);
    const wall=416-36*(1-smooth(z,1464,1518))-10*smooth(z,1600,1660);
    const points:Plan[]=[[-374,316],[-368,311],[-355,309],[-320,308],[-299,309],
      [-288,311],[-281,316],[-278,324]];
    for (let j=0;j<=face;j++) {
      const y=329+j*2.5;
      const ribs=smooth(z,1479,1494)*(1-smooth(z,1600,1616));
      const bead=ribs*ridge((j+3)%7-3,2.15)*smooth(j,2,5)*(1-smooth(j,44,47));
      const u=Math.abs(z-1643)-13,v=Math.abs(y-386)-25;
      const d=Math.hypot(Math.max(0,u),Math.max(0,v))+Math.min(0,Math.max(u,v))-6;
      const grip=20*(1-smooth(d,-6,2))-2*ridge(d-3,3);
      points.push([-276+2*bead-grip,y]);
    }
    points.push([-277,lerp(450,top,.20)],[-280,lerp(450,top,.39)],[-286,lerp(450,top,.58)],
      [-295,lerp(450,top,.75)],[-309,lerp(450,top,.87)],[-329,top-3],[-352,top-1],
      [-wall+12,top],[-wall+4,top-2],[-wall,top-8],[-wall,428],
      [-wall+4,395],[-wall+9,379],[-391+18*(1-smooth(z,1464,1518)),357],[-385,329]);
    return points.map(([x,y]):Point=>[x+roll*(1-2*smooth(x,-360,-300)),
      y+roll*(1-2*smooth(y,338,top-15)),z]);
  };
  const count=section(1464).length;
  const ring=(points:Point[])=>{
    const start=f.xyz.length/3;
    for (const p of points) f.xyz.push(...p);
    if (start) for (let i=0;i<count;i++) {
      const a=start+i,b=start+(i+1)%count;
      f.faces.push(a-count,b-count,a,b-count,b,a);
    }
  };
  const rear=section(1464);
  for (const [scale,z] of [[.05,1423],[.07,1426],[.07,1461],[.1,1464]]) {
    ring(rear.map(([x,y])=>[-326+(x+326)*scale,432+(y-432)*scale*2.25,z]));
  }
  for (let j=0;j<=rows;j++) ring(section(1464+114*(1-Math.cos(Math.PI*j/rows))));
  const end=f.xyz.length/3;
  f.xyz.push(-326,432,1423,-336,403,1692);
  for (let i=0;i<count;i++) {
    const k=(i+1)%count;
    f.faces.push(k,i,end,end-count+i,end-count+k,end+1);
  }
  for (let i=0;i<f.xyz.length;i+=3) {
    const y=f.xyz[i+1],z=f.xyz[i+2];
    f.xyz[i+2]+=36*(1-smooth(y,363,398))*(1-smooth(z,1464,1550));
  }
}

function frontLuggage(k:number,f:Form) {
  switch(k) {
    case 0: return frontBucket(f);
    case 1: return upperCover(f);
    case 2: return scuttle(f);
    case 3: return lockLiner(f);
    case 4: case 8: return compressor(f,k===8);
    case 5: case 6: return wingCover(f,k===5?-1:1);
    case 7: return bottleCover(f);
    case 9: return latchTrim(f);
  }
}


// PET 807-000 #7: the matching ends of the carrier flange are 187 px
// apart horizontally; its upright is about 111 px. Correct for the 30°
// projection before using the installed 746 mm span. #1 and #7 must move
// together below the tool shelf, not be stretched back to the old low point.
const carrierHeight = 746 * Math.cos(Math.PI/6) * 111 / 187;
const floorLift = 484 - carrierHeight;

// PET 807-005: the two service openings on #1 are 232 horizontal pixels
// apart (610 mm installed). The clear bore on #14/15 is about 41 px on
// its major axis. Do not use the exploded spacing between separate parts.
const boreRadius = 41 * 610 / (2 * Math.SQRT2 * 232);

// 807-005 #14/15: measure the aperture along the normal of the inclined shelf.
function apertureOffsets(points:THREE.Vector3[], ix:THREE.BufferAttribute) {
  const count=72, step=tau/count;
  const directions=Array.from({length:count},(_,i)=>[Math.cos(i*step),Math.sin(i*step)]);
  const radii=new Float64Array(count).fill(Infinity);
  for (let k=0;k<ix.count;k+=3) for (let j=0;j<3;j++) {
    const a=points[ix.getX(k+j)], b=points[ix.getX(k+(j+1)%3)];
    if (Math.min(a.x*a.x+a.z*a.z,b.x*b.x+b.z*b.z)>80*80) continue;
    for (let i=0;i<count;i++) {
      const [x,z]=directions[i], u=a.x*z-a.z*x, v=b.x*z-b.z*x;
      if (u*v>0 || u===v) continue;
      const r=(u*(b.x*x+b.z*z)-v*(a.x*x+a.z*z))/(u-v);
      if (r>0 && r<radii[i]) radii[i]=r;
    }
  }
  if (radii.some(r=>r<32 || r>48)) return;
  return (x:number,z:number)=>{
    const a=(Math.atan2(z,x)/step+count)%count, i=Math.floor(a);
    return .93*(boreRadius+.12-lerp(radii[i],radii[(i+1)%count],a-i));
  };
}

function fairServiceCover(points:THREE.Vector3[], ix:THREE.BufferAttribute, blend:Float64Array) {
  const sums=points.map(()=>new THREE.Vector3()), weights=new Float64Array(points.length);
  const edge=new Float64Array(ix.count);
  for (let k=0;k<ix.count;k++) {
    const a=ix.getX(k), b=ix.getX(k%3?k-1:k+2);
    if (!blend[a]) continue;
    edge[k]=1/Math.max(1,points[a].distanceTo(points[b]));
    weights[a]+=edge[k];
  }
  for (let pass=0;pass<4;pass++) {
    for (const v of sums) v.setScalar(0);
    for (let k=0;k<ix.count;k++) if (edge[k])
      sums[ix.getX(k)].addScaledVector(points[ix.getX(k%3?k-1:k+2)],edge[k]);
    for (let i=0;i<points.length;i++) if (weights[i])
      points[i].lerp(sums[i].divideScalar(weights[i]),.32*blend[i]);
  }
}

// PET 807-005 #14/15: fit the inboard return to each carpet ledge, not the bore.
function seatCoverLip(v:THREE.Vector3, left:boolean) {
  const {x,y,z}=v;
  const height=(y-755-.30*(z+(left?1345:1358)))/Math.hypot(1,.30);
  const lower=1-smooth(height,0,20);
  if (left) {
    const edge=smooth(320-x,60,82)*smooth(z,-1376,-1339)*(1-smooth(z,-1313,-1288));
    v.y-=4.36*lower*edge;
  } else {
    const turn=smooth(z,-1377,-1296);
    const edge=lower*smooth(289.5+x-16*turn,60,93);
    v.y-=edge*(10.2*smooth(z,-1399,-1380)+8.6*smooth(z,-1382,-1324));
    v.z-=4*edge*turn;
  }
}

function fitServiceSeat(worldMM:THREE.Vector3[], ix:THREE.BufferAttribute, part:number, bounds:THREE.Box3) {
  const lid=part===3 || part===5;
  const c=1/Math.hypot(1,.30), s=.30*c;
  for (const left of [false,true]) {
    if (part && part!==(left?5:3) && part!==(left?1:6)) continue;
    const cx=left?320:-289.5, cz=left?-1345:-1358;
    const project=(v:THREE.Vector3)=>{
      const y=v.y-755, z=v.z-cz;
      return new THREE.Vector3(v.x-cx,c*y-s*z,c*z+s*y);
    };
    const pts=lid ? worldMM.map(project) : [];
    const offset=lid ? apertureOffsets(pts,ix) : undefined;
    if (lid && !offset) return;
    const blend=new Float64Array(pts.length);
    for (let i=0;i<worldMM.length;i++) {
      const v=worldMM[i];
      if (!lid && (Math.abs(v.x-cx)>=75 || v.y<585 || v.z<cz-120 || v.z>cz+130)) continue;
      const a=lid ? pts[i] : project(v), r=Math.hypot(a.x,a.z);
      if (r<1 || (!lid && r>=75)) continue;
      let dr:number;
      if (offset) {
        dr=offset(a.x,a.z)*(1-smooth(r,42,57))*(1-smooth(a.y,18,31));
        a.y+=(left?10:7)*(1-smooth(r,62,86))*(1-smooth(a.y,-19,16));
        blend[i]=smooth(a.y,24,46)*smooth(bounds.max.y-v.y,0,4)
          +.32*smooth(-a.y,1,8)*(1-smooth(r,41,48));
      } else if (part===0) {
        dr=Math.max(0,48-r)*.53*smooth(a.y,-70,-35)*(1-smooth(a.y,0,16));
      } else {
        dr=(75-r)*(left ? .64 : .50)*smooth(a.y,-84,-13);
      }
      a.x*=1+dr/r;
      a.z*=1+dr/r;
      if (!lid) {
        if (part!==0) {
          // Centre the lower service access, without moving the feet or locking tabs.
          const lower=smooth(-a.y,51,81)*(1-smooth(-a.y,105,146))*(1-smooth(r,32,73));
          a.x+=lower*(left ? -7 : 13);
          a.z-=lower*(left ? 5 : 2);
        }
        v.set(a.x+cx,755+c*a.y+s*a.z,cz+c*a.z-s*a.y).clamp(bounds.min,bounds.max);
      }
    }
    if (lid) fairServiceCover(pts,ix,blend);
    for (let i=0;i<pts.length;i++) {
      const a=pts[i];
      worldMM[i].set(a.x+cx,755+c*a.y+s*a.z,cz+c*a.z-s*a.y).clamp(bounds.min,bounds.max);
    }
  }
}

// 807-005: local corrections in installed mm, not offsets in the rotated GLB.
function fitRearReturns(points:THREE.Vector3[], part:number, bounds:THREE.Box3) {
  const at=(i:number,x:number,y:number,z:number)=>{
    const v=points[i];
    return v && Math.hypot(v.x-x,v.y-y,v.z-z)<.05;
  };
  const offset=(i:number,dx:number,dy:number,dz:number)=>{
    const v=points[i];
    v.set(v.x+dx,v.y+dy,v.z+dz).clamp(bounds.min,bounds.max);
  };
  const ease=(x:number,y:number,z:number,r:number,dx:number,dy:number,dz:number)=>{
    for (let i=0;i<points.length;i++) {
      const v=points[i], d=Math.hypot(v.x-x,v.y-y,v.z-z);
      if (d>=r) continue;
      const w=1-smooth(d,.24*r,r);
      offset(i,w*dx,w*dy,w*dz);
    }
  };
  if (part===0) {
    if (at(2898,518.65,422.18,-1954.16)) offset(2898,.25,.30,-.22);
    if (at(7555,123.60,796.84,-1301.80)) offset(7555,.10,0,.33);
  } else if (part===1 && at(2571,235.26,734.84,-1357.77)) {
    ease(238,734,-1371,37,0,1.5,0);
  } else if (part===5 && at(1213,344.55,738.24,-1372.17)) {
    offset(1213,.10,-.23,-.25);
  } else if (part===6) {
    if (at(1252,-235.25,704.61,-1324.31)) offset(1252,-.56,-.63,-.33);
    if (at(11,-334.61,559.77,-1445.28) && at(21,-323.16,561.10,-1440.43) &&
        at(1650,-324.44,561.64,-1441.15)) {
      // Lift the folded foot and interpolate its six subdivided edges.
      const outer=2.4, inner=.8;
      offset(11,0,outer,0);
      offset(21,0,inner,0);
      offset(1645,0,(outer+inner)/2,0);
      for (const i of [1646,1650]) offset(i,0,outer/2,0);
      for (const i of [1647,1648,1649]) offset(i,0,inner/2,0);
    }
    if (at(1856,-348.06,750.72,-1309.42)) {
      ease(-348,749,-1309,17,-2,2,-.75);
      ease(-214,730,-1390,25,-1.5,0,-.5);
      ease(-239,718,-1422,27,.2,-.6,.2);
    }
  } else if (part===8 && at(194,-606.58,590.15,-1563.94) && at(1590,-606.75,589.57,-1565.09)) {
    offset(194,.05,.04,-.05);
    offset(1590,.03,-.08,-.02);
  }
}

// PET 807-005 #2 spans the lamp recess. Relieve its lower edge and seat
// the two unequal end pads under the carpet without moving the top rail.
function fitCarpetSupport(v:THREE.Vector3) {
  const {x,y,z}=v;
  if (y<720) {
    const arch=(1-smooth(Math.abs(x-14),38,126))*(1-smooth(y,665,720));
    v.y+=11.75*arch*(1-smooth(-z,1381,1409))*(1-smooth(z,-1365,-1330));
  }
  if (y>714 && Math.abs(x)>114) {
    const pad=4*smooth(-x,148,171)+smooth(x,114,136)*(1.5+smooth(x,148,174));
    v.y-=pad*smooth(y,714,727)*(1-smooth(y,744,756))*(1-smooth(Math.abs(z+1329),17,36));
  }
}

// PET 807-005 #7/#8: the left shoulder sits under the service lid.
// The right return has a separate lower foot behind the carpet.
function fitSideSupport(v:THREE.Vector3,left:boolean) {
  const {x,y,z}=v;
  if (left) {
    const w=1-smooth(Math.hypot(x-440,y-700,z+1453),23,87);
    v.set(x+14*w,y-9*w,z+6*w);
  } else {
    const w=1-smooth(Math.hypot(x+478,y-677,z+1471),28,89);
    const foot=1-smooth(Math.hypot(x+535,y-567,z+1642),19,78);
    v.set(x-13*w-12*foot,y-7*w,z+12*w);
  }
}

// PET 807-005 #10/11. Seat the outer tabs behind the carpet, preserving
// the 60 mm zone around each inclined service bore and both removable lids.
function fitFrameReturns(v:THREE.Vector3,left:boolean) {
  const {x,y,z}=v;
  if (!left && y<648) {
    v.z+=13*(1-smooth(Math.hypot(x+358,y-568,z+1457),17,80));
    return;
  }
  if (y<=656) return;
  const radius=Math.hypot(x-(left?320:-289.5),(z+(left?1345:1358)+.30*(y-755))/Math.hypot(1,.30));
  const fade=THREE.MathUtils.clamp((radius-60)/(left?44:48),0,1)*smooth(y,656,715);
  if (left) {
    const w=fade*(1-smooth(Math.hypot(x-232,y-735,z+1374),27,87));
    v.set(x,y-24*w,z+5*w);
  } else {
    const w=fade*(1-smooth(Math.hypot(x+220,y-720,z+1416),28,93));
    v.set(x,y-21*w,z+21*w);
  }
}

// PET 807-005 #9, WM 558619. Replace only the ragged throat; the
// installed shell supplies the slope, perimeter and raised entry height.
function formLockSlot(g:THREE.BufferGeometry,world:THREE.Matrix4) {
  const src=g.getAttribute("position"), uv=g.getAttribute("uv"), ix=g.index;
  if (!ix || src.count!==2844) return;
  const points=Array.from({length:src.count},(_,i)=>
    new THREE.Vector3().fromBufferAttribute(src,i).applyMatrix4(world).multiplyScalar(1000));
  const cut=points.map(v=>Math.abs(v.x-20)<11 && v.z>-2084 && v.z< -2020 && v.y>630);
  const edges=new Set<number>(), faces:number[]=[];
  for (let i=0;i<ix.count;i+=3) {
    const tri=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    if (!tri.some(j=>cut[j])) {faces.push(...tri);continue;}
    for (let k=0;k<3;k++) {
      const a=tri[k], b=tri[(k+1)%3];
      if (!edges.delete(b*src.count+a)) edges.add(a*src.count+b);
    }
  }
  const next=new Map(Array.from(edges,e=>[Math.floor(e/src.count),e%src.count]));
  if (next.size!==edges.size) return;
  const contours:number[][]=[];
  while (next.size) {
    const loop:number[]=[];
    let i=next.keys().next().value!;
    while (next.has(i)) {
      loop.push(i);
      const prev=i;
      i=next.get(prev)!;
      next.delete(prev);
    }
    if (i!==loop[0]) return;
    contours.push(loop);
  }
  contours.sort((a,b)=>points[b[0]].y-points[a[0]].y);
  if (contours.length!==2 || contours[0].length!==24 || contours[1].length!==28) return;

  const crown=points.reduce((h,p)=>Math.max(h,p.y),0);
  const section=(radius:number,depth:number,reach=0,lift=0)=>{
    const ring:number[]=[];
    for (let end=0;end<2;end++) for (let k=0;k<=12;k++) {
      const t=Math.PI*(end+k/12), nose=Math.max(0,Math.sin(t));
      const x=20+radius*Math.cos(t), z=(end?-2071:-2052)+radius*Math.sin(t)+reach*nose;
      const level=642+.075*(z+2062);
      const y=lerp(level-depth,crown,lift*nose*nose);
      ring.push(points.length);
      points.push(new THREE.Vector3(x,y,z));
    }
    return ring;
  };
  const rings=[section(10,0,22),section(9.65,0,20,.08),section(9.25,0,18,.42),
    section(8.9,0,16,.86),section(8.5,0,15,1),section(8.15,0,13,.97),
    section(7.8,0,11,.81),section(7.45,0,8,.49),section(7.1,0,5,.19),section(6.8,0,2,.035),
    section(6.5,0),section(5.6,.35),section(5.25,1.25),
    section(5.25,7.25),section(5.6,8.15),section(6.5,8.5)];
  for (const [side,loop] of contours.entries()) {
    const rim=side?rings[rings.length-1]:rings[0], ids=loop.concat(rim);
    const project=(i:number)=>new THREE.Vector2(points[i].x,points[i].z);
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(loop.map(project),[rim.map(project)]))
      faces.push(ids[a],ids[side?b:c],ids[side?c:b]);
  }
  for (let k=1;k<rings.length;k++) {
    const a=rings[k-1], b=rings[k];
    for (let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      faces.push(a[i],b[i],a[j],a[j],b[i],b[j]);
    }
  }
  const inverse=world.clone().invert(), ids=new Map<number,number>(), xyz:number[]=[], coords:number[]=[];
  for (const i of faces) if (!ids.has(i)) {
    ids.set(i,ids.size);
    const v=points[i];
    const tail=v.y<630 && v.z< -2074 && v.z> -2096 && Math.abs(v.x-20)<12;
    if (i<src.count && !tail) xyz.push(src.getX(i),src.getY(i),src.getZ(i));
    else {
      const local=v.clone();
      if (tail) local.z-=3.2*smooth(v.z,-2096,-2078)*smooth(630-v.y,0,9);
      xyz.push(...local.multiplyScalar(.001).applyMatrix4(inverse).toArray());
    }
    if (uv) {
      if (i<src.count) coords.push(uv.getX(i),uv.getY(i));
      else coords.push((points[i].x+165)/369,(points[i].z+2115)/137);
    }
  }
  g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  if (uv) g.setAttribute("uv",new THREE.Float32BufferAttribute(coords,2));
  g.deleteAttribute("normal");
  g.setIndex(faces.map(i=>ids.get(i)!));
}

// Use the nine installed parts as separate control cages. Retain the sloped
// floor, side recesses, lock cut-out and service ledges rather than fitting
// a symmetric tub in their combined bounding box.
function rearLuggage(mesh: THREE.Mesh, part: number, world: THREE.Matrix4) {
  const original = mesh.geometry, index = original.index;
  if (!index || part > 8) return;
  // The carpet already has a dense cage. Only subdivide the smaller fittings.
  const shell = part === 0 ? original.clone() : trimmedShell(mesh, mesh.name, .003);
  const p = shell.getAttribute("position"), src = original.getAttribute("position");
  const inverse = world.clone().invert(), bounds = new THREE.Box3();
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i=0; i<src.count; i++) {
    bounds.expandByPoint(a.fromBufferAttribute(src,i).applyMatrix4(world).multiplyScalar(1000));
  }
  // Fair the carpet between creases. Protect open edges (vents, lid holes,
  // outer edge) and retain the extrema of each installed part.
  const count = part === 0 ? src.count : 0;
  const sums = new Float32Array(count*3), weights = new Float32Array(count);
  const edgeParity = new Uint32Array(count);
  const linear = new THREE.Matrix3().setFromMatrix4(world);
  if (part === 0) {
    const normals = original.getAttribute("normal");
    for (let j=0; j<index.count; j+=3) for (let k=0; k<3; k++) {
      const i=index.getX(j+k), n=index.getX(j+(k+1)%3);
      edgeParity[i]^=n+1;
      edgeParity[n]^=i+1;
      const dot=a.fromBufferAttribute(normals,i).dot(b.fromBufferAttribute(normals,n));
      const w=smooth(dot,.75,.98);
      a.fromBufferAttribute(src,i).sub(b.fromBufferAttribute(src,n)).multiplyScalar(w);
      for (let axis=0;axis<3;axis++) {
        sums[3*i+axis]-=a.getComponent(axis);
        sums[3*n+axis]+=a.getComponent(axis);
      }
      weights[i]+=w;
      weights[n]+=w;
    }
  }
  const lid = part===3 || part===5;
  const service = lid || part===0 || part===1 || part===6;
  const worldMM:THREE.Vector3[]=[];
  const dr = boreRadius - (part===3 ? 38.8 : 36.5);
  const cx = part===3 ? -289.5 : 320, cz = part===3 ? -1358 : -1345;
  for (let i=0; i<p.count; i++) {
    a.fromBufferAttribute(p,i).applyMatrix4(world).multiplyScalar(1000);
    if (part===0 && !edgeParity[i] && weights[i]>0) {
      const margin = Math.min(a.x-bounds.min.x,bounds.max.x-a.x,a.y-bounds.min.y,
        bounds.max.y-a.y,a.z-bounds.min.z,bounds.max.z-a.z);
      b.fromArray(sums,3*i).multiplyScalar(.22*smooth(margin,1,12)/weights[i]);
      b.applyMatrix3(linear).multiplyScalar(1000);
      a.add(b.clampLength(0,.65));
    } else if (lid) {
      // Circular aperture on the inclined service shelf. Preserve the
      // original lip roll and fade into the surrounding cover.
      const dx=a.x-cx, dz=a.z-cz, r=Math.hypot(dx,1.045*dz);
      if (r>0 && r<60) {
        const scale=lerp(1+dr/r,1,smooth(r,40,60));
        a.x=cx+dx*scale;
        a.z=cz+dz*scale;
        a.y+=.30*dz*(scale-1);
      }
    }
    if (part===4) fitCarpetSupport(a);
    else if (part===7 || part===8) fitSideSupport(a,part===7);
    a.clamp(bounds.min,bounds.max);
    if (service || part===8) worldMM.push(a.clone());
    else {
      a.multiplyScalar(.001).applyMatrix4(inverse);
      p.setXYZ(i,a.x,a.y,a.z);
    }
  }
  if (worldMM.length && shell.index) {
    if (service) fitServiceSeat(worldMM,shell.index,part,bounds);
    fitRearReturns(worldMM,part,bounds);
    for (let i=0;i<p.count;i++) {
      // 807-005: form a recess behind the front carpet for the right-of-centre
      // DME. Both skins taper back to the floor, side returns and upper shelf.
      if (part===0) {
        const v=worldMM[i];
        const across=1-smooth(Math.abs(v.x+160),105,285);
        const height=smooth(v.y,370,435)*(1-smooth(v.y,640,692));
        const support=smooth(v.x,-70,-35)*smooth(v.y,635,665);
        v.z-=80*across*height*smooth(v.z,-1700,-1530)*(1-support);
      } else if (part===1 || part===6) fitFrameReturns(worldMM[i],part===1);
      else if (lid) seatCoverLip(worldMM[i],part===5);
      a.copy(worldMM[i]).multiplyScalar(.001).applyMatrix4(inverse);
      p.setXYZ(i,a.x,a.y,a.z);
    }
  }
  if (part===2) formLockSlot(shell,world);
  shell.computeVertexNormals();
  shell.computeBoundingBox();
  shell.computeBoundingSphere();
  original.dispose();
  mesh.geometry=shell;
}

type Transform = { position:number[]; rotationEuler:number[]; scale:number[] };
function calibrated(node: THREE.Object3D, t?: Transform) {
  if (!t) return node.matrix.clone();
  const p = node.position.clone().add(new THREE.Vector3().fromArray(t.position));
  const e = node.rotation.clone();
  e.x+=t.rotationEuler[0]; e.y+=t.rotationEuler[1]; e.z+=t.rotationEuler[2];
  const scale = node.scale.clone().multiply(new THREE.Vector3().fromArray(t.scale));
  return new THREE.Matrix4().compose(p,new THREE.Quaternion().setFromEuler(e),scale);
}

// Fit in vehicle coordinates, not the rotated local axes of the exported mesh.
// Transform each original vertex: rotating a local AABB inflates sloping panels.
// Use only stock installation here; the viewer applies saved overrides once.
function fitFrontEnvelope(form:Form, mesh:THREE.Mesh, world:THREE.Matrix4, part:number) {
  const p=mesh.geometry.getAttribute("position");
  if (!p?.count) return false;
  const source=new THREE.Box3(), draft=new THREE.Box3(), v=new THREE.Vector3();
  for (let i=0;i<p.count;i++) {
    source.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(world).multiplyScalar(1000));
  }
  for (let i=0;i<form.xyz.length;i+=3) draft.expandByPoint(v.fromArray(form.xyz,i));
  const scale=source.getSize(new THREE.Vector3()).divide(draft.getSize(v));
  if (!scale.toArray().every(n=>Number.isFinite(n) && n>0)) return false;
  for (let i=0;i<form.xyz.length;i+=3) {
    v.fromArray(form.xyz,i).sub(draft.min).multiply(scale).add(source.min);
    if (part===0 || part===3) v.y+=floorLift*(1-smooth(v.y,40,350));
    v.toArray(form.xyz,i);
  }
  return true;
}


type LuggageFit = Pick<FrontFit,"version"|"year"|"northAmerica"|"japan"|"padm"|"pasm">;

export function luggagePart(id:string, ref:string, seed:string, fit:LuggageFit) {
  if ((id!=="pm-807-000" && id!=="pm-807-005") || !/^tripo_part_[0-9]$/.test(ref)) return;
  const spy=fit.version==="spyder", us=fit.northAmerica, year=spy ? 2016 : fit.year;
  const late=year>=2016, index=Number(ref.slice(11));
  const part=(original:string, pos:string, name:string, oem:string, alternate="", group=id.slice(3)) =>
    seed==="981-"+original ? {target:ref, name, oem, pos:group+" · "+pos, alternate, successor:null, eur:undefined} : undefined;
  if (id==="pm-807-000") {
    switch (index) {
      case 0: {
        const suffix=us ? (late?"03":"01") : fit.japan ? (late?"07":"02") : "00";
        return part("98155104507A31","1","前备箱饰板","981.551.045."+suffix+" A31",
          us ? "553 · 美国、加拿大版" : fit.japan ? "193 · 日本版" : "");
      }
      case 1: return part("99155536706","2","前备箱上护盖板",spy?"991.555.367.06 1E0":"991.555.367.04 1E0","098 · 左舵");
      case 2: return part("99155556306","23","风窗框板护盖",spy?"991.555.563.06 1E0":"991.555.563.04 1E0","098 · 左舵");
      case 3: return part("98155105101A31","7","前备箱锁架饰板","981.551.051.00 A31");
      case 4: case 8: {
        const lid=index===8;
        return part("99155576502",spy ? (lid?"14":"13") : (lid?"11":"10"),
          lid?"压缩机罩盖":"压缩机支架",lid?"991.555.765.02 1E0":"991.555.575.03 1E0",
          spy?"":"仅对应 5N0.012.615.A 压缩机，实车型号待核对","601-000");
      }
      case 5: return part("99155546603","4","右翼子板护盖","991.555.466.03 1E0");
      case 6: return part("99155546503","4","左翼子板护盖","991.555.465.03 1E0");
      case 7: return part("991551422001E0","22","补胎胶护盖",spy && us?"":"991.551.422.00 1E0",
        spy && us?"553 · 美规 Spyder 适配待核对":"");
      case 9: return part("991555411001E0","8","前备箱锁挡板",spy?"":"991.555.411.00 1E0",
        spy?"Spyder 未列独立件号":"");
    }
  } else {
    switch (index) {
      case 0: return part("98155105303A31","1","后备箱地毯",us ? (spy?"981.551.053.04 A31":"") :
        spy?"981.551.053.03 A31":"981.551.053.00 A31",
        us && !spy?"553 · 981.551.053.01 A31 / 981.551.053.04 A31 待核对":"");
      case 1: return part("98155137702","10","左检修口装配框架","981.551.377.02");
      case 2: return part("98155125102","9","后备箱锁盖板","981.551.251.02 1E0");
      case 3: return part("98155138201","15","右检修口护盖",spy?"981.551.382.01 1E0":"981.551.382.00 1E0");
      case 4: return part("98155114700","2","后备箱地毯支架",spy?"981.551.147.00":"981.551.347.01");
      case 5: return part("98155138101","14","左检修口护盖",spy?"981.551.381.01 1E0":"981.551.381.00 1E0");
      case 6: return part("98155137802","11","右检修口装配框架","981.551.378.02");
      case 7: return part("98155175301","7","后备箱左支架",spy?"981.551.753.01":"981.551.753.00");
      case 8: return part("98155175403","8","后备箱右支架",
        spy?"981.551.754.03":fit.padm || fit.pasm?"981.551.754.01":"981.551.754.00",
        spy || fit.padm?"140 · 动态发动机支承系统":fit.pasm?"475 · PASM":"");
    }
  }
}

// WM 700519: the LH tool cover seats on the shelf, below the first-aid strap.
function toolCase() {
  const f=new Form(), rows=88, ribs=48;
  const section=(z:number)=>{
    const xz=(z-1483)/238, top=516-48*xz-8*(1-smooth(z,1518,1560));
    const end=Math.min(z-1483,1721-z);
    const roll=12-Math.sqrt(144-Math.max(0,12-end)**2);
    const wall=414-10*(1-smooth(end,0,28));
    const points:Plan[]=[[wall-10,380],[395,374.8],[385,373.5],[366,371.2],[328,374],[322,375],[317,378],[315,382]];
    for (let j=0;j<=ribs;j++) {
      const t=j/ribs, y=lerp(385,top-39,t);
      const run=smooth(z,1493,1508)*(1-smooth(z,1643,1654));
      const rib=run*ridge((j+4)%7-3,2.4)*smooth(j,0,3)*(1-smooth(j,40,44));
      const u=Math.abs(z-1681)-15, v=Math.abs(t-.49)*60-15;
      const d=Math.hypot(Math.max(0,u),Math.max(0,v))+Math.min(0,Math.max(u,v))-5;
      const pocket=16*(1-smooth(d,-5,2))-1.4*ridge(d-3,3);
      points.push([314-1.8*rib+pocket,y]);
    }
    points.push([315,top-30],[318,top-22],[323,top-16],[333,top-11],
      [346,top-7],[365,top-3],[383,top-1],[wall-9,top],[wall-3,top-1],
      [wall,top-5],[wall,391],[wall-2,385]);
    return points.map(([x,y]):Point=>[x+roll*(1-2*smooth(x,327,400)),
      y+roll*(1-2*smooth(y,387,top-18)),z]);
  };
  const count=section(1483).length;
  for (let j=0;j<=rows;j++) {
    const z=1483+238*(.5-.5*Math.cos(Math.PI*j/rows));
    for (const p of section(z)) f.xyz.push(...p);
    for (let i=0;i<count;i++) {
      const a=j*count+i,b=j*count+(i+1)%count;
      if (j) f.faces.push(a-count,a,b-count,b-count,a,b);
      if (!j) f.faces.push(a,b,(rows+1)*count);
      if (j===rows) f.faces.push(b,a,(rows+1)*count+1);
    }
  }
  f.xyz.push(365,437,1483,365,419,1721);
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(f.xyz,3));
  g.setIndex(f.faces);
  g.computeVertexNormals();
  return g;
}

// WM 964019: only the lens flange protrudes under the sloping rear recess.
// Stations are fitted to #1 at Z=-1408; no cut into the calibrated carpet.
function rearLens() {
  const stations=[[-22.65,658.53],[-22,658.72],[-21,658.86],[-20,658.99],[-17,659.73],[-15,660.16],
    [-5,660.25],[10,660.41],[20,660.43],[30,660.87],[40,661.17],[46,661.33],[48,660.79],[49.2,660.41],[49.85,660.14]];
  const position:number[]=[],color:number[]=[],index:number[]=[];
  const profile=[[0,0,.12],[.15,.08,.14],[.42,.16,.26],[.76,.16,.39],[.92,.38,.82],[1,.86,1]];
  const count=profile.length*2;
  for (const [j,[x,roof]] of stations.entries()) {
    const end=36.25-Math.abs(x-13.6);
    const half=5.35+Math.sqrt(Math.max(0,4-Math.max(0,2-end)**2));
    const back=660.95-roof, front=4.55-.016*(x-13.6)-.48*(1-smooth(end,0,1.6));
    for (let i=0;i<count;i++) {
      const sign=i<profile.length?1:-1;
      const [u,inset,tint]=profile[sign>0?i:count-1-i];
      position.push(x-13.6,sign*(half-inset),lerp(back,front,u));
      color.push(tint,tint,tint);
      const a=j*count+i, b=j*count+(i+1)%count;
      if (j) index.push(a-count,b-count,a, a,b-count,b);
      if (i<profile.length-1 && (!j || j===stations.length-1)) {
        const c=j*count+count-1-i;
        if (j) index.push(a,b,c, c,b,c-1); else index.push(a,c,b, c,c-1,b);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(color,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function luggageLens(led:boolean) {
  const canvas=document.createElement("canvas");
  canvas.width=384;canvas.height=96;
  const ctx=canvas.getContext("2d")!;
  const wash=ctx.createLinearGradient(0,0,0,96);
  wash.addColorStop(0,"#7c8083");wash.addColorStop(.22,"#c4c8c8");
  wash.addColorStop(.60,"#a8afb1");wash.addColorStop(1,"#777e80");
  ctx.fillStyle=wash;
  ctx.fillRect(0,0,384,96);
  for (const x of led ? [98,192,286] : [165]) {
    const g=ctx.createRadialGradient(x,47,3,x,47,led?39:75);
    g.addColorStop(0,led?"#eff8ff":"#fff0cd");g.addColorStop(1,"#cfd5d500");
    ctx.fillStyle=g;ctx.fillRect(0,0,384,96);
  }
  const step=led?6:9;
  for(let x=0;x<384;x+=step) for(let y=0;y<96;y+=step) {
    ctx.fillStyle="#ffffff58";ctx.fillRect(x,y,step-1,2);
    ctx.fillStyle="#24293055";ctx.fillRect(x,y+1,1,step-1);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

const luggageFittings = new Map([
  ["trim807_tool", ["左侧工具包护盖","991.551.421.05 1E0"]],
  ["lamp903_front", ["前行李厢灯","991.632.020.00"]],
  ["lamp903_led", ["前行李厢灯（LED）","991.632.137.00"]],
  ["lamp903_rear", ["后行李厢灯","991.632.020.00"]],
  ["lamp903_rear_led", ["后行李厢灯（LED）","991.632.137.00"]],
  ["trim807_11", ["右警告三角牌固定座","991.551.802.00 1E0"]],
  ["trim807_12", ["左警告三角牌固定座","991.551.801.00 1E0"]],
  ["trim807_13", ["急救箱固定带","997.551.741.00"]],
  ["trim807_17", ["前备箱应急开启支架","991.551.828.00"]],
  ["trim807_19", ["前备箱应急开启护盖","991.551.424.00 1E0"]],
  ["trim807_20", ["前备箱应急开启拉手","997.504.087.00"]],
]);

type LuggageOptions = Pick<FrontFit,"version"|"northAmerica"|"japan"|"lightPack">;
const emergencyFitting=(ref:string)=>ref==="trim807_17" || ref==="trim807_19" || ref==="trim807_20";
export function luggageFittingVisible(ref:string, fit:LuggageOptions) {
  if (ref==="trim807_tool") return fit.version!=="spyder";
  if (ref.startsWith("lamp903_rear") && fit.version==="spyder") return false;
  if (ref.startsWith("lamp903_")) return fit.lightPack===ref.endsWith("_led");
  if (!luggageFittings.has(ref)) return true;
  if (emergencyFitting(ref)) return !!fit.northAmerica;
  if (fit.version!=="spyder") return true;
  return ref!=="trim807_13" && !fit.northAmerica && !fit.japan;
}

export function luggageFitting(target:string, fit:LuggageOptions) {
  const info=luggageFittings.get(target);
  if (!info || !luggageFittingVisible(target,fit)) return;
  const [name,oem]=info, pos=target.slice(-2);
  if (target==="trim807_tool") return {target,name,oem,pos:"807-000 · 无图位",successor:null,eur:undefined,alternate:""};
  if (target.startsWith("lamp903_")) return {target,name,oem,pos:"903-004 · "+(fit.version==="spyder"?"4":"5"),
    successor:null,eur:undefined,alternate:fit.lightPack?"630 · 车内照明组件，含 LED 模块":"−630 · X6 W"};
  return {target,name,oem,pos:"807-000 · "+pos,successor:null,eur:undefined,
    alternate:emergencyFitting(target) ? "553 · 美国、加拿大版" :
      fit.version==="spyder" ? "不适用 193、553" : ""};
}

function rounded(x:number,y:number,w:number,h:number,r:number) {
  const s=new THREE.Shape();
  s.moveTo(x+r,y);
  s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  return s;
}

// PET 807-000/005, WM 700519 and 964019. Fitted to the installed liners in mm.
function addLuggageFittings(scene:THREE.Group, layer:THREE.Matrix4, rear:boolean) {
  const local=layer.clone().multiply(scene.matrixWorld).invert();
  const pieces:THREE.BufferGeometry[]=[];
  const plastic=0x292a2c;
  function solid(shape:THREE.Shape,depth:number,bevel=.45,colour=plastic) {
    const g=new THREE.ExtrudeGeometry(shape,{depth,curveSegments:5,bevelSegments:3,
      bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel});
    const rgb=new THREE.Color(colour);
    const color=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for (let i=0;i<color.count;i++) color.setXYZ(i,rgb.r,rgb.g,rgb.b);
    g.setAttribute("color",color);
    pieces.push(g);
    return g;
  }
  function finish(ref:string, lens?:boolean) {
    const merged=mergeGeometries(pieces);
    for (const g of pieces.splice(0)) g.dispose();
    merged.deleteAttribute("uv");
    const g=mergeVertices(merged);
    merged.dispose();
    mount(ref,g,lens);
  }
  function mount(ref:string,g:THREE.BufferGeometry,lens?:boolean) {
    const painted=g.hasAttribute("color");
    const material=new THREE.MeshStandardMaterial({vertexColors:painted,color:painted?0xffffff:plastic,
      roughness:.73,side:THREE.DoubleSide});
    if (lens!==undefined) {
      const p=g.getAttribute("position"), uv=new THREE.BufferAttribute(new Float32Array(p.count*2),2);
      for (let i=0;i<p.count;i++) uv.setXY(i,.5+p.getX(i)/73,.5+p.getY(i)/15);
      // The same lens faces out of the front wall and down from the rear recess.
      if (rear) g.rotateX(Math.atan2(1,.307)).translate(13.6,660.50,-1408);
      else g.translate(6.8,496.6,1480.85);
      g.setAttribute("uv",uv);
      material.map=luggageLens(lens);
      material.roughness=.34;
    }
    g.scale(.001,.001,.001).applyMatrix4(local);
    const mesh=new THREE.Mesh(g,material);
    mesh.name=ref;
    mesh.userData.preserveGarageMaterial=true;
    mesh.userData.luggageFitting=true;
    g.computeBoundingBox();
    g.boundingBox!.getCenter(mesh.position);
    g.translate(-mesh.position.x,-mesh.position.y,-mesh.position.z);
    scene.add(mesh);
  }

  for (const led of [false,true]) {
    if (rear) mount(led?"lamp903_rear_led":"lamp903_rear",rearLens(),led);
    else {
      solid(rounded(-35.8,-6.9,71.6,13.8,1.7),6,.45,0xffffff);
      finish(led?"lamp903_led":"lamp903_front",led);
    }
  }
  if (rear) return;

  for (const side of [-1,1]) {
    const x=7+side*218, z=1453.7;
    const back=rounded(-35,0,70,44,4);
    for (const dx of [-19,19]) back.holes.push(rounded(dx-5,12,10,21,4));
    back.holes.push(rounded(-6,19,12,8,3));
    solid(back,3).translate(x,484,z);
    const cradle=new THREE.Shape();
    cradle.moveTo(0,0);cradle.quadraticCurveTo(0,-6,7,-6);
    cradle.lineTo(36,-6);cradle.quadraticCurveTo(43,-6,43,1);
    cradle.lineTo(43,16);cradle.lineTo(39,16);cradle.lineTo(39,2);
    cradle.quadraticCurveTo(39,-2,35,-2);cradle.lineTo(7,-2);
    cradle.quadraticCurveTo(3,-2,3,0);cradle.closePath();
    solid(cradle,69,.35).rotateY(-Math.PI/2).translate(x+34.5,483.2,z);
    const end=new THREE.Shape();
    end.moveTo(3.89,0);end.lineTo(3.89,42);end.lineTo(22,42);
    end.bezierCurveTo(35,42,37.8,34,37.8,18);end.lineTo(37.8,0);end.closePath();
    solid(end,3,.35).rotateY(-Math.PI/2).translate(x+side*32+1.5,483.6,z);
    solid(rounded(-15,-2,30,4,1.5),3,.3).translate(x,495,z+43.7);
    finish(side<0?"trim807_11":"trim807_12");
  }

  const belt=new THREE.Shape();
  belt.moveTo(-12,0);belt.lineTo(-26,0);belt.quadraticCurveTo(-34,0,-34,9);
  belt.lineTo(-34,132);belt.quadraticCurveTo(-34,145,-20,145);
  belt.lineTo(20,145);belt.quadraticCurveTo(34,145,34,132);
  belt.lineTo(34,9);belt.quadraticCurveTo(34,0,26,0);belt.lineTo(12,0);
  belt.lineTo(12,3);belt.lineTo(25,3);belt.quadraticCurveTo(31,3,31,10);
  belt.lineTo(31,131);belt.quadraticCurveTo(31,142,20,142);
  belt.lineTo(-20,142);belt.quadraticCurveTo(-31,142,-31,131);
  belt.lineTo(-31,10);belt.quadraticCurveTo(-31,3,-25,3);
  belt.lineTo(-12,3);belt.closePath();
  solid(belt,25,.45,0x242425).rotateX(Math.PI/2).translate(309,526,1453.7);
  finish("trim807_13");

  // The return at the front right curves inwards ahead of the sealant case.
  const bezel=rounded(-51,-23,102,46,6);
  bezel.holes.push(rounded(-45,-17,90,34,3));
  solid(bezel,11,.6);
  const hood=new THREE.Shape();
  hood.moveTo(-50,0);hood.lineTo(-45,8);hood.quadraticCurveTo(-32,20,0,20);
  hood.quadraticCurveTo(32,20,45,8);hood.lineTo(50,0);hood.closePath();
  solid(hood,2,.45).rotateX(Math.PI/2).translate(0,26.1,1);
  function release(ref:string) {
    for (const g of pieces) {
      const v=g.attributes.position;
      for (let i=0;i<v.count;i++) {
        const t=-v.getX(i), h=v.getY(i), d=v.getZ(i);
        const wall=-390.7+.48*t-.055*h;
        v.setXYZ(i,wall+d,420+h,1749+t);
      }
      g.computeVertexNormals();
    }
    finish(ref);
  }
  release("trim807_19");
  const support=rounded(-42,-14,84,28,3);
  support.holes.push(rounded(-24,-7,48,7,3));
  for (const x of [-33,33]) support.holes.push(rounded(x-3,1,6,8,3));
  solid(support,1.65,.2,0x393939).translate(0,0,-1.3);
  const flange=rounded(-33,-4,66,4,1);
  solid(flange,1.4,.15,0x393939).rotateX(Math.PI/2).translate(0,-14.4,.27);
  release("trim807_17");
  const base=rounded(-43,-15,86,30,3);
  base.holes.push(rounded(-32,-9,64,14,3));
  solid(base,5,.4).translate(0,0,1);
  const lever=rounded(-36,-6,72,12,3);
  solid(lever,5,1,0xb9c79c).translate(0,9,7.45);
  solid(rounded(-33,-3,66,6,2),3,.6,0xc4d1aa).translate(0,6,14.1);
  release("trim807_20");

  mount("trim807_tool",toolCase());
}

export function rebuildLuggage(scene: THREE.Group, id: string, fittings=false) {
  if (id!=="pm-807-000" && id!=="pm-807-005") return;
  // Undo ONLY the standard installation. User calibration is still applied once by the viewer.
  const layer=calibrated(new THREE.Group(),placements.layers[id]);
  const preset:Record<string,{transform?:Transform}>=states.layers[id].meshes;
  let upperEdge:number[]|undefined;
  const returns:(()=>void)[]=[];
  scene.updateMatrixWorld(true);
  scene.traverse(m=>{
    if (!(m instanceof THREE.Mesh) || !/^tripo_part_\d+$/.test(m.name)) return;
    const part=Number(m.name.slice(11));
    const world=layer.clone().multiply(m.parent!.matrixWorld).multiply(calibrated(m,preset[m.name]?.transform));
    if (id==="pm-807-005") return rearLuggage(m,part,world);
    const form=new Form();
    const seat=frontLuggage(part,form);
    if (!form.faces.length || !fitFrontEnvelope(form,m,world,part)) return;
    if (seat) seat();
    if (part===1) upperEdge=form.xyz.slice(0,3*(cowlSegments+1));
    const install=()=>{
      if (part===2 && upperEdge) fitCowlReturn(form.xyz,upperEdge);
      const g=form.geometry(world.invert());
      m.geometry.dispose();
      m.geometry=g;
    };
    if (part===2) returns.push(install);
    else install();
  });
  for (const install of returns) install();
  const rear=id==="pm-807-005";
  if (fittings && scene.getObjectByName("tripo_part_0") && !scene.getObjectByName(rear?"lamp903_rear":"trim807_11"))
    addLuggageFittings(scene,layer,rear);
}

// Preserve each installed perimeter and UV island. Use the donor vertices as a
// control cage, not a second visible skin. Weld only for curvature calculations:
// a split normal or UV seam must not open a crack in the replacement panel.
function trimmedShell(m: THREE.Mesh, name: string, riseRatio = .028) {
  const g=m.geometry, p=g.getAttribute("position"), uv=g.getAttribute("uv");
  const count=g.index?.count??p.count;
  const vertex=(i:number)=>g.index?.getX(i)??i;
  const points:THREE.Vector3[]=[], normals:THREE.Vector3[]=[], weld:number[]=[];
  const shared=new Map<string,number>(), coords:number[]=[], out:number[]=[], faces:number[]=[];
  for (let i=0;i<p.count;i++) {
    const v=new THREE.Vector3().fromBufferAttribute(p,i);
    const key=[v.x,v.y,v.z].map(x=>Math.round(x*1e6)).join(",");
    const id=shared.get(key)??i;
    shared.set(key,id);weld.push(id);
    points.push(v);normals.push(new THREE.Vector3());
    out.push(v.x,v.y,v.z);
    if(uv) coords.push(uv.getX(i),uv.getY(i));
  }
  const ab=new THREE.Vector3(),ac=new THREE.Vector3();
  for(let t=0;t<count;t+=3){
    const a=vertex(t),b=vertex(t+1),c=vertex(t+2);
    const n=ab.subVectors(points[b],points[a]).cross(ac.subVectors(points[c],points[a])).normalize();
    normals[weld[a]].add(n);normals[weld[b]].add(n);normals[weld[c]].add(n);
  }
  normals.forEach(n=>n.normalize());
  let hoopHash=2166136261;
  if(name===barFront && p.count===1194 && count===3864)
    for(let i=0;i<count;i++) hoopHash=Math.imul(hoopHash^vertex(i),16777619);
  const frontHoop=(hoopHash>>>0)===0x8446bef8;
  const shoulder=new Map<number,THREE.Vector3>();
  const foldZ=.035;
  const small=count<=90, net=name.includes("GRID_COCKPIT");
  const soft=/rearCabin|LEATHER|Chassis_SUB5|HoopTrim/.test(name);
  const amount=net ? .00028 : small ? .00045 : soft ? .0018 : .00085;
  const limit=amount/Math.max(.001,m.matrixWorld.getMaxScaleOnAxis());
  const mid=new Map<number,number>();
  const rim=new Map<number,number[]>();
  function edge(a:number,b:number) {
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    const hit=mid.get(key);
    const i=weld[a],j=weld[b];
    const seam=Math.min(i,j)*p.count+Math.max(i,j);
    if(frontHoop || (small&&!net)) {
      if(rim.has(seam))rim.delete(seam);else rim.set(seam,[a,b]);
    }
    if(hit!=null)return hit;
    const na=normals[i],nb=normals[j],d=ab.subVectors(points[b],points[a]);
    const v=points[a].clone().lerp(points[b],.5);
    // Cubic edge tangent projection with a limited rise on long, flat panels.
    const lift=ac.copy(nb).multiplyScalar(nb.dot(d)).addScaledVector(na,-na.dot(d)).multiplyScalar(.125);
    if(na.dot(nb)<.45) lift.set(0,0,0);
    const rise=Math.min(limit,d.length()*riseRatio);
    lift.clampLength(0,rise);
    if(soft||net||small) lift.addScaledVector(na,rise*.18).addScaledVector(nb,rise*.18);
    // PET 807-030 #1: the thin inner return sits just above the hoop skin.
    if(frontHoop && Math.abs(v.x)<.24 && v.y>-.05 && v.z>-.027 && v.z<.042) {
      if(v.z<foldZ) lift.clampLength(0,.00008);
      else if(lift.lengthSq()>.00008**2) shoulder.set(out.length/3,v.clone());
    }
    v.add(lift);
    const id=out.length/3;
    out.push(v.x,v.y,v.z);mid.set(key,id);
    if(uv)coords.push((uv.getX(a)+uv.getX(b))/2,(uv.getY(a)+uv.getY(b))/2);
    return id;
  }
  for(let t=0;t<count;t+=3) {
    const a=vertex(t),b=vertex(t+1),c=vertex(t+2);
    const x=edge(a,b),y=edge(b,c),z=edge(c,a);
    faces.push(a,x,z,x,b,y,z,y,c,x,y,z);
  }
  if(frontHoop) {
    // The original hoop has a split UV apex on each missing lower corner.
    const corner=(a:number,b:number,twin:number,c:number)=>{
      if(weld[b]!==weld[twin])return;
      const x=edge(a,b),y=edge(twin,c),z=edge(c,a);
      faces.push(a,x,z,x,b,y,z,y,c,x,y,z);
    };
    corner(165,18,19,168);
    corner(680,685,684,688);
    // 807-030 #1: bridge the paired lips of each aperture, not the opening.
    const forward=new Map<number,number[]>(), reverse=new Map<number,number[]>();
    for(const [a,b] of rim.values()) {
      const m=mid.get(Math.min(a,b)*p.count+Math.max(a,b))!;
      forward.set(weld[a],[a,m,b]);
      reverse.set(weld[b],[b,m,a]);
    }
    rim.clear();
    const joinLip=(front:number,back:number)=>{
      let i=weld[front], j=weld[back];
      const strip:number[]=[];
      for(let step=0;step<20;step++) {
        const outer=forward.get(i), inner=reverse.get(j);
        if(!outer || !inner) return;
        const [a,x,b]=outer, [c,y,d]=inner;
        strip.push(x,a,c, x,c,y, b,x,y, b,y,d);
        i=weld[b]; j=weld[d];
      }
      if(i===weld[front] && j===weld[back]) faces.push(...strip);
    };
    joinLip(141,493);
    joinLip(626,1042);
    // Break the long spans at the end of the return without moving the screen seat.
    const cuts=new Map<number,number>();
    const stride=out.length/3;
    function cut(a:number,b:number) {
      if(!shoulder.has(a)) [a,b]=[b,a];
      const rear=shoulder.get(a);
      if(!rear || out[3*b+2]>=foldZ) return -1;
      const key=a*stride+b, saved=cuts.get(key);
      if(saved!==undefined) return saved;
      const f=(foldZ-rear.z)/(out[3*b+2]-rear.z);
      const id=out.length/3;
      out.push(THREE.MathUtils.lerp(rear.x,out[3*b],f),THREE.MathUtils.lerp(rear.y,out[3*b+1],f),foldZ);
      if(uv) for(let i=0;i<2;i++) coords.push(THREE.MathUtils.lerp(coords[2*a+i],coords[2*b+i],f));
      cuts.set(key,id);
      return id;
    }
    for(let t=0,end=faces.length;t<end;t+=3) {
      if(!shoulder.has(faces[t]) && !shoulder.has(faces[t+1]) && !shoulder.has(faces[t+2])) continue;
      const v=faces.slice(t,t+3);
      const split=v.map((a,i)=>cut(a,v[(i+1)%3]));
      const i=split.findIndex((x,j)=>x>=0 && split[(j+2)%3]<0);
      if(i<0) continue;
      const a=v[i], b=v[(i+1)%3], c=v[(i+2)%3], x=split[i], y=split[(i+1)%3];
      faces[t]=a; faces[t+1]=x; faces[t+2]=c;
      if(y>=0) faces.push(x,b,y,x,y,c);
      else faces.push(x,b,c);
    }
    // 807-030: tuck the side returns under #3. Its mounting centre is 1.7 mm off the front centre.
    for(let i=0;i<out.length;i+=3) {
      const x=-out[i]*1000, y=out[i+1]*1000, z=out[i+2]*1000, ax=Math.abs(x);
      // The 811-055 insert and 807-030 #5 blanking strip share the same recessed seat.
      if(ax<193 && z>35 && z<81) {
        const recess=(1-smooth(ax,166,193))*smooth(z,35,39.5)*(1-smooth(z,69,81));
        const floor=-45.6-3.1*smooth(ax,0,160);
        out[i+1]-=.001*recess*Math.max(0,y-floor);
        out[i+2]+=.004*recess*(1-smooth(z,41,52))*smooth(y,-52.7,-41.7);
      }
      if(ax<=310 || y<=-133) continue;
      const lip=32-28*smooth(y,-53,125)-14*(1-smooth(y,-104,-58));
      const outer=smooth(ax+32*smooth(y,27,107),429,452)*smooth(y,-133,-103);
      const inset=(x<0 ? 2.6 : 6)+3*(1-smooth(y,-77,-13))+2*(1-smooth(y,-98,-82));
      out[i]+=Math.sign(x)*.001*inset*outer*smooth(z-lip,-22,1);
      const ledge=smooth(ax,310,375)*(1-smooth(ax,415,478))*smooth(z,43,59);
      out[i+1]-=.003*ledge*smooth(y,-89,-61)*(1-smooth(y,-51,-20));
    }
  }
  // Fold thin end plates and clips back along the free edges. Do not put
  // returns across the screen or duplicate the join between textured faces.
  const returns=new Map<number,number>();
  function underside(i:number,n:THREE.Vector3) {
    const known=returns.get(i);
    if(known!=null)return known;
    const id=out.length/3;
    const v=new THREE.Vector3().fromArray(out,3*i).addScaledVector(n,-2*limit);
    out.push(v.x,v.y,v.z);
    if(uv)coords.push(coords[i*2],coords[i*2+1]);
    returns.set(i,id);
    return id;
  }
  for(const [a,b] of rim.values()) {
    const x=mid.get(Math.min(a,b)*p.count+Math.max(a,b))!;
    const na=normals[weld[a]],nb=normals[weld[b]];
    const l=underside(a,na),r=underside(b,nb),q=underside(x,na.clone().add(nb).normalize());
    faces.push(a,l,x,x,l,q,x,q,b,b,q,r);
  }
  const shell=new THREE.BufferGeometry();
  shell.setAttribute("position",new THREE.Float32BufferAttribute(out,3));
  if(uv)shell.setAttribute("uv",new THREE.Float32BufferAttribute(coords,2));
  shell.setIndex(faces);shell.computeVertexNormals();
  return shell;
}

const windBase = "Cabin__liner__718__GEO_";
const screen = (id:number) => windBase + "EXT_GRID_COCKPIT_Part_00" + id;
const mould = (id:number) => windBase + "INT_PLASTIC_BLACK_SUB0_Part_" + String(id).padStart(3,"0");
const leftNet=screen(5), rightNet=screen(4), centreNet=screen(2);
const insert=mould(61), guide=mould(433), strip="Cabin__liner__981__windCover__C";
const windOwners=new Map<string,string>();
for (const group of [
  [centreNet,screen(1),mould(5)], [leftNet,screen(6),mould(43),mould(52)],
  [rightNet,screen(3),mould(41),mould(51)], [insert], [strip],
  [guide,...[71,72,399,400,434,447,448,814,815,874,875].map(mould)]
]) for (const ref of group) windOwners.set(ref,group[0]);

export const windOwner=(ref:string)=>windOwners.get(ref);
const windSeeds=new Map([
  [centreNet,"98156162104"], [mould(5),"98156173003"], [leftNet,"98156158302"], [mould(52),"98156158302"],
  [rightNet,"98156158402"], [mould(51),"98156158402"],
  ...[61,71,72,433,448].map(id=>[mould(id),"98156165003"] as const)
]);
export const stockWind=(ref:string,skus:readonly string[])=>skus.length===1 && windSeeds.has(ref) && skus[0]==="981-"+windSeeds.get(ref);

export function windVisible(ref:string,fit:FrontFit) {
  const owner=windOwner(ref);
  if (!owner) return;
  if (fit.version==="spyder") return owner!==strip && owner!==leftNet && owner!==rightNet;
  return (owner!==strip)===fit.windbreak;
}

type LinerPart = { name: string; pos: string; oem: string; oldSeed?: string; alternate?: string };

export function windPart(ref:string,fit:FrontFit): LinerPart | undefined {
  if (windOwner(ref)!==ref) return;
  const spy=fit.version==="spyder";
  if (ref===strip) return {name:"翻车保护杆盖条",pos:"807-030 · 5 · −551",oem:"981.555.751.021E0"};
  const part=(num:number,name:string,oem:string)=>({name,oem,oldSeed:"981-"+windSeeds.get(ref),
    pos:"811-055 · "+num+(spy?" · Spyder":" · PR 551")});
  if (ref===centreNet) return part(2,"中央挡风罩（含收纳袋）",spy?"981.561.621.061E0":"981.561.621.041E0");
  if (ref===insert) return part(3,"挡风罩插入件",spy?"981.561.730.03":"981.561.730.02");
  if (ref===guide) return part(4,"挡风罩导向件","981.561.650.031E0");
  return ref===leftNet ? part(1,"左挡风罩侧围件","981.561.583.02") : part(1,"右挡风罩侧围件","981.561.584.02");
}

function screenRims(g:THREE.BufferGeometry, sizes=[44,44]) {
  const index=g.index, pos=g.attributes.position;
  if(!index) return;
  const edges=new Map<number,number>();
  for (let i=0;i<index.count;i+=3) for(let j=0;j<3;j++) {
    const a=index.getX(i+j), b=index.getX(i+(j+1)%3);
    if (!edges.delete(b*pos.count+a)) edges.set(a*pos.count+b,b);
  }
  const next=new Map(Array.from(edges,([key,b])=>[Math.floor(key/pos.count),b]));
  const rings:number[][]=[];
  while (next.size) {
    const ring:number[]=[];
    let id=next.keys().next().value!;
    while (next.has(id)) {
      ring.push(id);
      const at=id; id=next.get(id)!; next.delete(at);
    }
    if (id!==ring[0]) return;
    rings.push(ring);
  }
  rings.sort((a,b)=>b.length-a.length);
  if (rings.length!==sizes.length || rings.some((r,i)=>r.length!==sizes[i])) return;
  return rings;
}

// PET 811-055 #1: the rear lip seats on #3; only the front return tapers into #1.
function seatScreenFrame(frame:THREE.Mesh, rear:THREE.Mesh, left:boolean) {
  const g=frame.geometry, pos=g.attributes.position, index=g.index;
  if (!index || pos.count!==396 || index.count!==2112) return;
  let hash=2166136261;
  for(let i=0;i<index.count;i++) hash=Math.imul(hash^index.getX(i),16777619);
  if((hash>>>0)!==(left ? 0x737f5b11 : 0x6e4a347f)) return;
  const rims=screenRims(g);
  if(!rims) return;
  const [front,back]=rims.sort((a,b)=>b.reduce((s,i)=>s+pos.getY(i),0)-a.reduce((s,i)=>s+pos.getY(i),0));
  const toFrame=frame.matrixWorld.clone().invert().multiply(rear.matrixWorld);
  const toSeat=toFrame.clone().invert();
  const seat=rear.geometry.attributes.position, v=new THREE.Vector3(), p=new THREE.Vector3();
  const anchors=new Map<number,THREE.Vector3>();
  for(const i of back) {
    p.fromBufferAttribute(pos,i).applyMatrix4(toSeat);
    let best=.0006**2, closest=-1;
    for(let j=0;j<seat.count;j++) {
      const dist=v.fromBufferAttribute(seat,j).distanceToSquared(p);
      if(dist<best) {best=dist;closest=j;}
    }
    if(closest>=0) anchors.set(i,new THREE.Vector3().fromBufferAttribute(seat,closest).applyMatrix4(toFrame));
  }
  if(anchors.size!==back.length) return;
  for(const [id,a] of anchors) pos.setXYZ(id,a.x,a.y,a.z);

  const layer=new Uint8Array(pos.count).fill(255);
  for(const i of front) layer[i]=0;
  const taper=[1,.82,.63,.315];
  for(let step=1;step<taper.length;step++) {
    for(let i=0;i<index.count;i+=3) {
      const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
      if(Math.min(layer[a],layer[b],layer[c])!==step-1) continue;
      for(const id of [a,b,c]) if(layer[id]>step) layer[id]=step;
    }
  }
  const side=left ? 1 : -1;
  for(let i=0;i<pos.count;i++) {
    if(layer[i]>=taper.length) continue;
    const x=side*pos.getX(i)*1000, y=-pos.getZ(i)*1000, weight=taper[layer[i]]*.001;
    const inner=1-smooth(x,-66,-34);
    const dx=left ? (4.25-.75*smooth(y,-47,-14))*(1-smooth(y,56,81)) : 1-smooth(y,-55,-30);
    const dy=THREE.MathUtils.clamp((x-25)*.121,0,5.1)*(1-smooth(y,-76,-59))
      +1.7*(1-smooth(x,-78,-56))*(1-smooth(y,-61,-50));
    pos.setX(i,pos.getX(i)+side*weight*inner*dx);
    pos.setZ(i,pos.getZ(i)-weight*dy);
  }
  pos.needsUpdate=true;
  g.computeVertexNormals();
  g.computeBoundingBox();g.computeBoundingSphere();
}

// Fit both faces to the inner lip, not the oversize rectangular extent of the source net.
function sideNet(frame:THREE.Mesh) {
  const pos=frame.geometry.attributes.position;
  if(pos.count!==484) return;
  const rims=screenRims(frame.geometry);
  if(!rims) return;
  const rings=rims.map(r=>r.map(id=>new THREE.Vector3().fromBufferAttribute(pos,id).applyMatrix4(frame.matrixWorld)));
  const [a,b]=rings.sort((r,s)=>s[0].z-r[0].z);
  const start=b.reduce((n,v,i)=>v.distanceToSquared(a[0])<b[n].distanceToSquared(a[0])?i:n,0);
  const points=a.map((v,i)=>v.clone().lerp(b[(start+44-i)%44],.5));
  const mid=points.reduce((v,p)=>v.add(p),new THREE.Vector3()).divideScalar(points.length);
  const ab=points[0].clone().sub(mid), ac=points[1].clone().sub(mid);
  if(ab.cross(ac).z<0) points.reverse();
  return [mid,...points];
}

function seatScreenInsert(frame:THREE.Mesh, piece:THREE.Mesh) {
  const g=piece.geometry, pos=g.attributes.position;
  if (pos.count!==362 || frame.geometry.attributes.position.count!==1647) return;
  const lip=screenRims(frame.geometry,[80])?.[0], rim=screenRims(g,[80,76])?.[0];
  if (!lip || !rim) return;

  // 811-055 #2/#3 share the control points but were subdivided separately.
  const toPiece=piece.matrixWorld.clone().invert().multiply(frame.matrixWorld);
  const seat=lip.map(i=>new THREE.Vector3().fromBufferAttribute(frame.geometry.attributes.position,i).applyMatrix4(toPiece));
  const point=new THREE.Vector3().fromBufferAttribute(pos,rim[0]);
  const start=seat.reduce((j,v,i)=>v.distanceToSquared(point)<seat[j].distanceToSquared(point)?i:j,0);
  const targets=rim.map((_,i)=>seat[(start+rim.length-i)%rim.length]);
  const gaps=targets.map((v,i)=>point.fromBufferAttribute(pos,rim[i]).distanceTo(v));
  const anchors=Number(gaps[0]>1e-6);
  if (!gaps.every((d,i)=>d<.001 && (i%2!==anchors || d<1e-6))) return;
  for (let i=1-anchors;i<rim.length;i+=2) {
    const v=targets[i];
    pos.setXYZ(rim[i],v.x,v.y,v.z);
  }
  pos.needsUpdate=true;
  g.computeVertexNormals();
  g.computeBoundingBox();g.computeBoundingSphere();
}

// PET 811-055 #4: sweep a recessed seat between the original lips. Keep the
// latch ends and outside returns; the three strips share the corner profiles.
function recessWindGuide(mesh:THREE.Mesh, id:number) {
  const g=mesh.geometry, index=g.index, {position:pos,uv}=g.attributes;
  const base=id===400, right=id===433;
  if (!index || !uv || pos.count!==(base?87:77)) return;
  let hash=2166136261;
  for (let i=0;i<index.count;i++) hash=Math.imul(hash^index.getX(i),16777619);
  if ((hash>>>0)!==(base?0x0ad86581:right?0xc13653ac:0x354362b7)) return;

  const [front,back]=base
    ? [[17,48,14,43,12,39,10,33,8,31,3,19,0,23,4,25,7],[15,50,16,45,13,41,11,37,9,36,1,22,2,30,6,28,5]]
    : right ? [[8,29,5,24,4,21,0,17,3,36,11],[9,32,7,28,6,26,2,20,1,33,10]]
            : [[14,41,12,37,10,33,1,16,3,23,5],[15,43,13,39,11,35,2,19,0,21,4]];
  const xyz:number[]=[], coords:number[]=[], faces:number[]=[], saved=new Map<number,number>();
  function original(i:number) {
    if (!saved.has(i)) {
      saved.set(i,xyz.length/3);
      xyz.push(pos.getX(i),pos.getY(i),pos.getZ(i));
      coords.push(uv.getX(i),uv.getY(i));
    }
    return saved.get(i)!;
  }
  for (let i=0;i<index.count;i+=12) {
    const panel=i/12;
    const keep=base ? panel>=16 && panel!==20 && panel!==31
      : right ? panel>=10 && panel!==21 : (panel>=4 && panel<=7) || (panel>=14 && panel!==29);
    if (keep) for (let j=i;j<i+12;j++) faces.push(original(index.getX(j)));
  }

  const profile:Plan[]=[[.155,0],[.175,.04],[.187,.94],[.209,1],[.576,1],[.598,.94],[.61,.04],[.63,0]];
  const depths=[5.2,5.4,5.6,5.8,6.1,6.6,7.4,8,8.6];
  const bend:Plan[]=[[0,8.6],[2.6,10.3],[4.3,9.2],[5.5,6.4],[6.5,4.1],[6.7,2.4],[6.8,2.1]];
  const tri=(a:number,b:number,c:number)=>right?faces.push(a,c,b):faces.push(a,b,c);
  let prev:number[]=[];
  for (let i=0;i<front.length;i++) {
    const a=front[i], b=back[i], row=[original(a)];
    const [out,down]=base ? [0,depths[Math.abs(i-8)]] : bend[Math.min(i,bend.length-1)];
    for (const [u,v] of profile) {
      row.push(xyz.length/3);
      xyz.push(lerp(pos.getX(a),pos.getX(b),u)+(right?-1:1)*out*v*.001,
        lerp(pos.getY(a),pos.getY(b),u)-down*v*.0002425,
        lerp(pos.getZ(a),pos.getZ(b),u)+down*v*.00097);
      coords.push(lerp(uv.getX(a),uv.getX(b),u),lerp(uv.getY(a),uv.getY(b),u));
    }
    row.push(original(b));
    if (i) for (let j=1;j<row.length;j++) {
      tri(prev[j-1],row[j-1],row[j]);
      tri(prev[j-1],row[j],prev[j]);
    }
    prev=row;
  }
  if (!base) for (let i=1;i<prev.length;i++) tri(original(right?35:24),prev[i],prev[i-1]);
  g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(coords,2));
  g.setIndex(faces);g.computeVertexNormals();
  g.computeBoundingBox();g.computeBoundingSphere();
}

function fitScreens(root:THREE.Group) {
  for (const id of [400,433,448]) {
    const rail=root.getObjectByName(mould(id));
    if (rail instanceof THREE.Mesh) recessWindGuide(rail,id);
  }
  const frameBase=root.getObjectByName(mould(5)), piece=root.getObjectByName(insert);
  if (frameBase instanceof THREE.Mesh && piece instanceof THREE.Mesh) seatScreenInsert(frameBase,piece);
  const rear=root.getObjectByName(barRear);
  if(rear instanceof THREE.Mesh) for(const id of [52,51]) {
    const frame=root.getObjectByName(mould(id));
    if(frame instanceof THREE.Mesh) seatScreenFrame(frame,rear,id===52);
  }
  for (const [front,back,lip] of [[1,2,0],[3,4,41],[6,5,43]]) {
    const frame=lip && root.getObjectByName(mould(lip));
    const ring=frame instanceof THREE.Mesh && sideNet(frame);
    for(const id of [front,back]) {
      const mesh=root.getObjectByName(screen(id));
      if (!(mesh instanceof THREE.Mesh)) continue;
      if (ring) {
        const f=new Form();
        for (const p of ring) f.xyz.push(p.x*1000,p.y*1000,p.z*1000+(id===front ? .67 : -.67));
        for (let i=1;i<ring.length;i++) {
          const j=i===ring.length-1?1:i+1;
          if (id===front) f.faces.push(0,i,j); else f.faces.push(0,j,i);
        }
        mesh.geometry.dispose(); mesh.geometry=f.geometry(mesh.matrixWorld.clone().invert());
      }
      const pos=mesh.geometry.attributes.position, v=new THREE.Vector3(), uv=[];
      const pitch=lip ? .0048 : .00265;
      for (let i=0;i<pos.count;i++) {
        v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
        uv.push(v.x/pitch,v.y/(pitch*Math.sqrt(3)));
      }
      mesh.geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    }
  }
}

// 807-030 #5 replaces the open channel. Section and radii fitted to the guide seats.
function windCover(root:THREE.Group) {
  const seat=root.getObjectByName(insert);
  if (!(seat instanceof THREE.Mesh)) return;
  const path=[[-224,1056],[-218,1033],[-196,969],[-173,909],[-168,902],[-161,900],[-147,900],
    [-79,902],[0,903],[79,902],[147,900],[161,900],[168,902],[173,909],[196,969],[218,1033],[224,1056]];
  const section=[[-5,-9],[-5,9],[-4.4,10.6],[-3,11.2],[2.8,11.2],[4.7,10],[5,8],[5,-8],[4.7,-10],[3,-11],[-3,-11],[-4.4,-10],[-5,-9]];
  const f=new Form(), n=section.length;
  f.patch(n-1,path.length-1,(u,v)=>{
    const i=Math.round(v*(path.length-1)), [x,y]=path[i];
    const [r,d]=section[Math.round(u*(n-1))];
    const a=path[Math.max(i-1,0)], b=path[Math.min(i+1,path.length-1)];
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    return [x-1.66-r*Math.sin(angle),y+r*Math.cos(angle),-684+.26*(y-900)+d];
  });
  const end=(path.length-1)*n;
  for(let j=1;j<n-2;j++)f.faces.push(0,j,j+1,end,end+j+1,end+j);
  const mesh=new THREE.Mesh(f.geometry(root.matrixWorld.clone().invert()),new THREE.MeshStandardMaterial({
    color:0x1a1a1c,roughness:.68,side:THREE.DoubleSide
  }));
  mesh.name=strip;
  Object.assign(mesh.userData,{garagePartName:strip,preserveGarageMaterial:true});
  root.add(mesh);
}

const flapRoot="Cabin__liner__981__topFlap";
const flapSets = (["L","R"] as const).map(side=>{
  const left=side==="L";
  return {side,left,flap:mould(left?75:74),mount:flapRoot+"Mount__"+side,
    returns:(left?[781,782]:[701,702]).map(mould),
    cable:flapRoot+"Cable__"+side, support:flapRoot+"Support__"+side};
});
const flapOwners = new Map<string,string>();
for (const {flap,mount,returns,cable,support} of flapSets) {
  for (const ref of [flap,mount,...returns]) flapOwners.set(ref,flap);
  flapOwners.set(cable,cable);
  flapOwners.set(support,support);
}
export const flapOwner=(ref:string)=>flapOwners.get(ref);
export function flapPart(ref:string) {
  if (flapOwner(ref)!==ref) return;
  const set=flapSets.find(t=>[t.flap,t.support,t.cable].includes(ref))!;
  const side=set.left?"左":"右";
  if (ref===set.cable) return {name:side+"软顶翻盖操纵拉索", pos:"811-050 · 2",
    oem:"981.561.431.00",alternate:"左右通用，单件价"};
  if (ref===set.support) return {name:side+"软顶翻盖定心轴颈支撑件",pos:"811-050 · 4",
    oem:set.left?"981.580.463.02":"981.580.464.02"};
  return {name:side+"软顶侧翻盖",pos:"811-050 · 1",oem:set.left?"981.561.175.031E0":"981.561.176.031E0",
    oldSeed:set.left?"981-98156117503":"981-98156117603"};
}

// The two returns share vertices with the donor flap. The support and actuator
// are separate PET items. Internal profiles and cable path are fitted estimates.
function flapMechanism(root:THREE.Group) {
  for (const {flap,left,mount,support,cable} of flapSets) {
    const parent=root.getObjectByName(flap);
    if (!(parent instanceof THREE.Mesh)) continue;
    const make=(key:string,parts:THREE.BufferGeometry[],colour:number)=>{
      const g=mergeGeometries(parts);
      for(const part of parts) part.dispose();
      if (!left) {
        g.scale(-1,1,1);
        const index=g.index!;
        for (let i=0;i<index.count;i+=3) {
          const a=index.getX(i);
          index.setX(i,index.getX(i+2));index.setX(i+2,a);
        }
      }
      g.translate(-1.697,0,0).scale(.001,.001,.001);
      const host=key===mount?parent:root;
      g.applyMatrix4(host.matrixWorld.clone().invert());
      const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
        color:colour,roughness:key===cable ? .58 : .72,metalness:key===cable ? .12 : 0,side:THREE.DoubleSide
      }));
      mesh.name=key;
      Object.assign(mesh.userData,{garagePartName:key,preserveGarageMaterial:true});
      host.add(mesh);
    };
    const plate=(x:number,depth:number,points:Plan[],bore=0,bevel=.42)=>{
      const shape=new THREE.Shape(points.map(([u,v])=>new THREE.Vector2(u,v)));
      if (bore) {
        const hole=new THREE.Path();
        hole.absarc(7,19,bore,0,tau,false);shape.holes.push(hole);
      }
      const raw=new THREE.ExtrudeGeometry(shape,{depth,curveSegments:12,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3});
      const geo=mergeVertices(raw);
      raw.dispose();
      return geo.rotateY(Math.PI/2).translate(x,760,-761.25);
    };
    const boss=(x:number,depth:number,r:number,bore:number)=>{
      const edge:Plan[]=Array.from({length:32},(_,i)=>[7+r*Math.cos(tau*i/32),19+r*Math.sin(tau*i/32)]);
      return plate(x,depth,edge,bore,.16);
    };
    const cheek:Plan[]=[[0,1],[0,10],[.45,19],[2,24],[9,26],[14,22],[16,10],[13,3],[7,0]];
    const bearing=[
      plate(673,3.3,cheek,3.4),boss(676.3,3.05,6,3.35),
      plate(663,12,[[0,3],[1,5],[8,5],[10,3],[10,2],[7,1],[0,1]]),
      plate(671,3,[[0,-4],[0,17],[2,20],[4,16],[7,8],[12,4],[10,-3],[7,-5]]),
    ];
    for(const x of [661,663.5,666,668.5,671]) bearing.push(plate(x,1.2,
      [[-2,2],[-2,20],[.5,23],[2,21],[3,11],[6,6],[7,4],[6,2],[1,2]],0,.24));
    make(mount,bearing,0x242426);
    make(support,[
      plate(680,3.5,[[0,1],[0,11],[.4,23],[1,28],[11,30],[16,27],[18,21],[15,16],
        [9,12],[7,8],[9,4],[17,2],[19,-1],[16,-4],[.5,-3]],3.4),
      boss(679.85,.65,5.8,3.4),
      plate(683.5,8.5,[[0,0],[3,0],[8,1],[17,1],[18,-1],[16,-3],[0,-3]]),
      plate(683.5,1.65,[[0,2],[0,11],[2,13],[4,10],[8,2],[6,0],[1,0]],0,.2)
    ],0x36363a);
    const start=new THREE.Vector3(672.5,757,-766);
    const path=new THREE.CatmullRomCurve3([start,new THREE.Vector3(674,737,-756),
      new THREE.Vector3(674,698,-748),new THREE.Vector3(670,654,-736),
      new THREE.Vector3(661,626,-719),new THREE.Vector3(637,619,-689),
      new THREE.Vector3(613,628,-652),new THREE.Vector3(603,648,-629)]);
    const length=path.getLength();
    const stations:Plan[]=[[0,.83],[12.5,.83],[13,4],[13.4,4.35],[16,4.35],[16.3,3.75],
      [47.7,3.75],[48,4.35],[50.6,4.35],[51,4],[51.4,.83],[59.6,.83],[60,3.15],[60.3,3.45],
      [63,3.45],[63.3,2.95],[87.7,2.95],[88,3.45],[90.7,3.45],[91,3.1],[91.3,1.92],
      [length-24.3,1.92],[length-24,2.5],[length-19.4,2.5],[length-19,2.15],[length-18.7,.83],[length,.83]];
    const rings=stations.flatMap(([d,r],i)=>{
      const [next,rad]=stations[i+1]??[d,r];
      const count=Math.max(1,Math.ceil((next-d)/4));
      return Array.from({length:count},(_,j)=>{
        const t=lerp(d,next,j/count)/length,axis=path.getTangentAt(t);
        const a=axis.clone().cross(new THREE.Vector3(1,0,0)).normalize();
        return {p:path.getPointAt(t),a,b:axis.clone().cross(a),r:lerp(r,rad,j/count)};
      });
    });
    const wire=new Form();
    wire.patch(16,rings.length-1,(u,v)=>{
      const {p,a,b,r}=rings[Math.round(v*(rings.length-1))];
      return p.clone().addScaledVector(a,r*Math.cos(tau*u)).addScaledVector(b,-r*Math.sin(tau*u)).toArray();
    });
    const conduit=new THREE.BufferGeometry().setIndex(wire.faces);
    conduit.setAttribute("position",new THREE.Float32BufferAttribute(wire.xyz,3));
    conduit.computeVertexNormals();
    const stop=(d:number,r:number)=>new THREE.SphereGeometry(r,16,10).translate(...path.getPointAt(d/length).toArray());
    const ends=[stop(0,2.2),stop(length,2)];
    ends.forEach(g=>g.deleteAttribute("uv"));
    make(cable,[conduit,...ends],0x323236);
  }
}

export const engineCarpet = "Cabin__liner__718__GEO_INT_PLASTIC_BLACK_SUB0_Part_277";
export const foldedRoof = "Cabin__liner__718__GEO_Chassis_SUB5";

export function foldedRoofPart(ref: string, fit: FrontFit, top?: string | null): LinerPart | undefined {
  if (ref !== foldedRoof || fit.version === "spyder") return;
  const code = resolveTopCode(top);
  const colour = TOP_OPTIONS_SPEC.find(option => option.code === code);
  if (!colour) return;
  return {
    name: "活动顶篷盖 · " + colour.zh, pos: "811-000 · 1",
    oem: "981.561.015.00" + code, oldSeed: "981-98156101500",
  };
}

export const rearWall = "Cabin__liner__rearCabin__interior_055__01";
const coverPrefix = "Cabin__liner__981__rearSpeakerCover__";
const covers = [coverPrefix + "L", coverPrefix + "R"];
const rearColours: Record<string, [string,string]> = {
  A11:["A75","1E0"], DK4:["A75","1E0"], DTO:["T75","4H0"],
  "9B0":["D75","6L0"], DJ6:["D75","6L0"], "7J0":["T75","4H0"], DM5:["T75","4H0"],
  "6A0":["G75","2F0"], OV5:["G75","2F0"], "6J0":["R75","7N0"], N12:["N10","OW5"],
  OA1:["C75","OP1"], GMJ:["C75","OP1"], GNJ:["C75","OP1"], GPJ:["C75","OP1"],
  GMG:["E75","OV4"], GNG:["","OQ2"], GPG:["","OU3"],
};

const visorSource="Cabin__seats__718__GEO_INT_";
const visorSkin=(id:string)=>visorSource+"LEATHER_SUB1_Part_"+id;
const visorBlack=(id:string)=>visorSource+"PLASTIC_BLACK_SUB0_Part_"+id;
const visorRefs=[visorSkin("009"),visorSkin("008"),visorBlack("086"),"Cabin__liner__981__visorCover__R",
  "Cabin__liner__981__visorMount__L","Cabin__liner__981__visorMount__R"];
const visorReturn="Cabin__liner__981__visorArm__L";
const visorIndex=new Map<string,number>(visorRefs.map((ref,i)=>[ref,i]));
for(const [i,group] of [[visorSkin("007"),visorSkin("019"),...["056","111","118"].map(visorBlack),visorReturn],
  [visorSkin("006"),visorSkin("018"),...["055","110","116","112"].map(visorBlack)]].entries()){
  for(const ref of group)visorIndex.set(ref,i);
}
const visorSeed=(i:number)=>i%2?"981-982857552AB":"981-982857551T";
export function stockVisor(ref:string,skus:readonly string[]){
  const i=visorIndex.get(ref);
  return i!==undefined && ref.startsWith(visorSource) && skus.length===1 && skus[0]===visorSeed(i);
}
export function visorOwner(ref:string){
  const i=visorIndex.get(ref);
  return i===undefined?undefined:visorRefs[i];
}
const leatherVisor:Record<string,string>={
  DK4:"A11", A11:"A11", DTO:"A11", DJ6:"9B0","9B0":"9B0", DM5:"7J0","7J0":"7J0",
  OV5:"6A0","6A0":"6A0", OA1:"OA1", GMG:"OA1", GNG:"OA1", GPG:"OA1", GMJ:"OA1", GNJ:"OA1", GPJ:"OA1",
  "6J0":"6J0",N12:"N12",
};
function visorFinishCode(f:FrontFit){
  const {code}=f.cabin,spy=f.version==="spyder";
  if(f.visor==="XLU" && spy)return "2W0";
  if(f.visor==="XMP")return spy?(code==="N12"?"N12":"A11"):leatherVisor[code]??"";
  if(!spy && (code==="7J0" || code==="DM5"))return "";
  return "OF7";
}

export function visorPart(ref:string,f:FrontFit){
  const i=visorRefs.indexOf(ref);
  if(i<0)return;
  const spy=f.version==="spyder",us=f.northAmerica,left=i%2===0,side=left?"左":"右";
  const trim=f.visor==="XLU" && !spy?null:f.visor;
  const late=f.year>=2015;
  const fig=spy?(trim?"807-067":"807-065"):trim?"807-068":late?"807-067":"807-065";
  const oldSeed=i<3?visorSeed(i):undefined;
  if(i>=2){
    const inner=i>=4;
    return {name:side+"侧遮阳板"+(inner?"内轴承维修套件":"外轴罩盖"),pos:fig+(inner?" · 5":" · 2"),
      oem:"981.731."+(inner?"93":"83")+(left?"1":"2")+(inner?".00":".031E0"),oldSeed};
  }
  const lit=f.lightPack,pap=spy && f.visorMarket==="074",kr=!spy && f.visorMarket==="086";
  let rev:number;
  if(trim==="XLU")rev=us?27:left||pap?25:26;
  else if(trim==="XMP")rev=spy?(us?24:left||pap?22:23):(us?8:left||kr?7:9);
  else if(spy)rev=us?(lit?55:57):left||pap?(lit?54:56):(lit?58:59);
  else if(late)rev=us?(lit?43:45):left||kr?(lit?42:44):(lit?50:51);
  else rev=(lit?26:28)+(us?1:0);
  const finish=visorFinishCode(f);
  const variant=trim==="XMP"?"真皮":trim==="XLU"?"Alcantara":lit?"带照明":"标准";
  const pr=["098",us?"553":pap?"074":kr?"086":"−553",trim??(lit?"630":"−630")];
  const alternate=spy && !us && trim && (left || (pap && trim==="XMP"))
    ?"同图位另列 "+(left?(trim==="XMP"?"982.857.551.R":"982.857.551.T"):"982.857.552.AB")+finish+"，按车辆数据核对"
    :finish?"":trim?"配色后缀待核对":"UD/UG/UJ 为 OF7 黑色，UZ/US 为 OE6 米色，按车辆数据核对";
  return {name:side+"侧遮阳板总成 · "+variant,pos:fig+" · 1 · PR "+pr.join("/"),oldSeed,alternate,
    oem:"981.731."+(trim?"98":"03")+(left?"1":"2")+"."+String(rev).padStart(2,"0")+finish};
}

export function visorColour(ref:string,f:FrontFit){
  if(!visorIndex.has(ref))return;
  if(!ref.startsWith(visorSource+"LEATHER"))return "#171719";
  const code=visorFinishCode(f);
  if(code==="OA1")return "#5A5E64";
  if(code==="2W0")return "#141416";
  if(code==="OF7" || code==="A11")return "#1A1A1C";
  if(!code)return f.cabin.code==="7J0"?"#C8B8A0":"#1A1A1C";
  return f.cabin.primaryHex;
}
export const visorPanel=(ref:string)=>ref.startsWith(visorSource+"LEATHER") && visorIndex.has(ref);

// PET 807-065/5: the pivot sits in the notch between the two uncut visor shells.
function innerVisorMount(side:number){
  const jaw=new THREE.Shape();
  jaw.moveTo(-5,2);
  jaw.bezierCurveTo(-4,9,6,8,13,5);
  jaw.lineTo(33,2);jaw.quadraticCurveTo(38,1,38,-4);
  jaw.lineTo(38,-8);jaw.lineTo(24,-7);jaw.lineTo(10,-3);
  jaw.lineTo(6,-5);jaw.lineTo(3,-4);
  jaw.absarc(0,0,3.65,-.77,2.6,false);
  jaw.closePath();
  const body=new THREE.ExtrudeGeometry(jaw,{depth:17,bevelThickness:.65,bevelSize:.55,bevelSegments:3,curveSegments:8});
  body.translate(0,0,-8.5).rotateY(-Math.PI/2);
  const plate=new THREE.Shape();
  plate.moveTo(-10,17);plate.lineTo(10,17);plate.quadraticCurveTo(13,17,13,20);
  plate.lineTo(13,34);plate.bezierCurveTo(13,44,-13,44,-13,34);
  plate.lineTo(-13,20);plate.quadraticCurveTo(-13,17,-10,17);
  const hole=new THREE.Path();hole.absarc(0,32,3.25,0,tau,true);plate.holes.push(hole);
  const pad=new THREE.ExtrudeGeometry(plate,{depth:2.6,bevelThickness:.5,bevelSize:.4,bevelSegments:2,curveSegments:6});
  pad.rotateX(Math.PI/2).translate(0,-5.7,0);
  const pin=new THREE.CylinderGeometry(2.9,2.9,36,20).rotateZ(Math.PI/2).translate(side*1.75,0,0);
  const plain=pin.toNonIndexed();
  const raw=mergeGeometries([body,pad,plain]);
  const mesh=mergeVertices(raw);
  for(const part of [pin,plain,pad,body,raw])part.dispose();
  return mesh;
}

export function prepareVisors(root:THREE.Object3D){
  const source=[...visorRefs.slice(0,3),...["112","111","110"].map(visorBlack)].map(k=>root.getObjectByName(k));
  if(root.getObjectByName(visorRefs[3]) || !source.every((m,i)=>m instanceof THREE.Mesh &&
    m.geometry.index?.count===[4296,4296,1188,888,936,936][i]))return;
  const [left,right,cover,lip,armL,armR]=source as THREE.Mesh[];
  const add=(parent:THREE.Mesh,g:THREE.BufferGeometry,name:string)=>{
    const mesh=new THREE.Mesh(g,cover.material);
    mesh.name=mesh.userData.garagePartName=name;
    parent.add(mesh);
  };
  const mirror=(src:THREE.Mesh)=>{
    const g:THREE.BufferGeometry=src.geometry.clone();
    g.scale(-1,1,1);
    const ix=g.index!;
    for(let i=0;i<ix.count;i+=3){const a=ix.getX(i);ix.setX(i,ix.getX(i+2));ix.setX(i+2,a);}
    return g;
  };
  // Local axes of the 718 inserts are X, Z, -Y. Leave the saved node transforms untouched.
  add(right,mirror(cover).translate(-.157831,.067633,.04605),visorRefs[3]);
  add(left,mirror(lip).translate(.157704,.029785,.034072),visorReturn);
  cover.geometry.translate(0,.0085,.0104);
  lip.geometry.translate(.002,.010,.020);
  for(const [i,arm] of [armL,armR].entries()){
    const p=arm.geometry.attributes.position;
    for(let j=0;j<p.count;j++){
      const t=THREE.MathUtils.clamp(((i?-1:1)*p.getX(j)+.003845)/.015,0,1);
      p.setZ(j,p.getZ(j)+t*(i ? .0025 : .0015));
    }
    arm.geometry.computeVertexNormals();arm.geometry.computeBoundingSphere();arm.geometry.computeBoundingBox();
    const mount=innerVisorMount(i ? -1 : 1).rotateX(-Math.PI/2-.05).scale(.001,.001,.001);
    mount.translate((i?1:-1)*.142261,.059024,-.003368);
    add(i?right:left,mount,visorRefs[4+i]);
  }
}

const pillarBase="Cabin__door-trim__718__GEO_INT_LEATHER_SUB1_Part_0";
const pillarPanels=new Map([
  [pillarBase+"13","215"], [pillarBase+"12","216"],
  [pillarBase+"10","451"], [pillarBase+"11","452"],
]);
const pillarFinishes:Record<string,[string,string]>={
  "1E0":["黑色","#1A1A1C"], "6L0":["铂金灰","#8A8E94"], "4H0":["卢克索米色","#C8B8A0"],
  "2F0":["游艇蓝","#1E3A5A"], OP1:["玛瑙灰","#5A5E64"], OV4:["卵石灰","#B7B2AA"],
  "7N0":["深咖啡色","#3A2820"], OW5:["Carrera 红","#8A1820"], OQ2:["琥珀色","#B8793B"],
  OU3:["石灰金色","#B7B578"], OK1:["哑光黑","#1A1A1C"], OE1:["Carrera 红","#8A1820"],
};

function pillarSuffix(guide:boolean,fit:FrontFit){
  const {code}=fit.cabin;
  if(fit.version==="spyder")return guide?(code==="N12"?"OE1":"OK1"):"1E0";
  const colour=rearColours[code]?.[1]??"";
  if(!guide)return code==="DTO" && fit.year<2014?"":colour;
  if(code==="DTO")return "1E0";
  return ["OV4","OQ2","OU3"].includes(colour)?"OP1":colour;
}

export function pillarPart(ref:string,fit:FrontFit){
  const number=pillarPanels.get(ref);
  if(!number)return;
  const guide=number==="451" || number==="452", left=number==="451" || number==="215";
  const spy=fit.version==="spyder", early=!spy && fit.year<2014;
  const suffix=pillarSuffix(guide,fit);
  const revision=guide?(spy?"08":"04"):(early?"01":"02");
  const finish=pillarFinishes[suffix];
  return {
    name:(left?"左":"右")+"侧 B 柱"+(guide?"安全带导向饰框":"侧饰板")+(finish?" · "+finish[0]:""),
    pos:"807-020 · "+(guide?"2":"1")+(spy?" · Spyder":guide?"":early?" · 至 MY2013":" · MY2014 起"),
    oem:"981.555."+number+"."+revision+suffix,
    oldSeed:"981-981555"+number+(guide?"04":"02"),
    alternate:[early&&!guide?"原厂目录标注已停用":"",suffix?"":"颜色后缀需按车辆数据核对"].filter(Boolean).join("；"),
  };
}

const barFront="Cabin__liner__981__rolloverHoopTrim__C";
export const barRear=windBase+"EXT_ROLLCAGE";
export const barWings=["L","R"].map(side=>"Cabin__liner__981__rolloverWing__"+side);
export const barOwner=(ref:string)=>ref===windBase+"INT_LEATHER_SUB1_Part_037" ? barRear : undefined;
export const barShell=(ref:string)=>ref===barRear || barWings.includes(ref) || !!barOwner(ref);
const barPaints=new Set(["041","84A","1S1","B9A","C9Z","M7S","M8S","M8Y","M8Z","M3X","M5X","M5R","5P1","M7Z","M7T"]);

export function barFinish(fit:FrontFit) {
  if (fit.version==="spyder") return "spyder";
  if (fit.blackPack) return "089";
  return fit.rollBar ?? (fit.version==="boxster-sport" && fit.inlet==="011" ? "011" : "standard");
}

export function barPart(ref:string, fit:FrontFit) {
  if (ref===barFront) {
    const spy=fit.version==="spyder";
    const trim=rearColours[fit.cabin.code]?.[1];
    const suffix=spy ? (fit.cabin.code==="N12" ? "OE1" : "OK1") :
      trim && ["1E0","6L0","4H0","2F0","OP1","7N0","OW5"].includes(trim) ? trim : "";
    return {name:"翻车保护杆前饰板",pos:"807-030 · 1",oldSeed:"981-98155531102",
      oem:"981.555.311."+(spy?"03":"02")+suffix, alternate:suffix?"":"颜色后缀待核对"};
  }
  const side=barWings.indexOf(ref), rear=ref===barRear;
  if (!rear && side===-1) return;
  const name=rear?"翻车保护杆后饰板":(side?"右":"左")+"翻车保护杆上饰板";
  const finish=barFinish(fit), pos="807-030 · "+(rear?"3":"7");
  const prefix="981.555."+(rear?"331":side?"264":"263")+".";
  const part=(number:string,colour:string,alternate="")=>({
    name:name+" · "+colour, pos:pos+(/^[0-9]/.test(finish)?" · PR "+finish:""),
    oldSeed:rear?"981-98155533105":undefined, oem:number?prefix+number:"",alternate
  });
  if (finish==="spyder") return part(rear?"06OK1":"13OK1","哑光黑");
  if (finish==="547") return part("04V04","电镀银");
  if (finish==="546") {
    if (barPaints.has(fit.paintKey)) return part("03"+fit.paintKey,"车身同色");
    return rear ? part("05","车身同色","底漆件，按车漆喷涂") :
      part("","车身同色","漆号待核对，按样本配色 PR 789 的底漆件为 "+prefix+"08");
  }
  if (finish==="011" || finish==="089") return part(rear?"05":"08","黑色","供应状态：底漆件");
  return part("021E0","黑色");
}

export function engineTrimPart(ref: string, fit: FrontFit) {
  const spy = fit.version === "spyder";
  if (ref === engineCarpet) return { name:"发动机舱地毯内衬 · 黑色", pos:"807-025 · 1", oldSeed:"981-98155103904",
    oem: spy ? "981.551.039.04 A31" : "981.551.039.00 A31" };
  if (ref !== rearWall && !covers.includes(ref)) return;
  const [wall,grille] = rearColours[spy ? "A11" : fit.cabin.code] ?? ["",""];
  if (ref === rearWall) return { name:"后壁饰板", pos:"807-025 · 4", oldSeed:"981-98155103521",
    oem:"981.551.035." + (spy ? "12" : "21") + wall, alternate:wall ? "" : "配色后缀待核对" };
  const late = spy || fit.year >= 2015, overlap = !spy && fit.year === 2013;
  const suffix = late || fit.year < 2013 ? "1E0" : grille;
  const audio = fit.doorAudio === "680" ? "B" : fit.doorAudio === "682" && (spy || fit.year >= 2014) ? "C" : "";
  const note = overlap ? "MY2013 两版重叠：981.551.037.001E0 / 981.551.037.01" + grille + "，按车辆数据核对" :
    suffix ? "" : "配色后缀待核对";
  return { name:(ref === covers[0] ? "左" : "右") + "后扬声器盖板", pos:"807-025 · 7",
    oem:overlap ? "" : "981.551.037." + (late ? "02" : fit.year < 2013 ? "00" : "01") + suffix,
    alternate:[note, audio && "911-005 · 9 · PR " + fit.doorAudio + " 后扬声器 7PP.035.416." + audio + "（单独订购）"].filter(Boolean).join(" · ") };
}

export function rearTrimColour(ref:string, fit:FrontFit) {
  const number=pillarPanels.get(ref);
  if(number)return pillarFinishes[pillarSuffix(number==="451" || number==="452",fit)]?.[1];
  if (ref===barFront) return fit.version==="spyder" && fit.cabin.code!=="N12" ? "#1a1a1c" : fit.cabin.primaryHex;
  if (ref !== rearWall && !covers.includes(ref)) return;
  if (fit.version === "spyder" || (ref !== rearWall && fit.year !== 2014)) return "#1A1A1C";
  return fit.cabin.layout === "two-tone" ? fit.cabin.secondaryHex : fit.cabin.carpetHex;
}

function speakerScreen() {
  const el = document.createElement("canvas");
  el.width = 1024; el.height = 512;
  const ctx = el.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0,0,1024,512);
  ctx.fillStyle = "#bdbdbd"; ctx.fillRect(9,9,1006,494);
  const cells = new Path2D();
  ctx.lineWidth = 17;
  for (let row=0; row<7; row++) for (let col=0; col<11; col++) {
    const x=82+col*86, y=8+99*(row+(col%2)/2);
    for(let i=0; i<6; i++) {
      const a = i*tau/6;
      cells[i ? "lineTo" : "moveTo"](x+57*Math.cos(a),y+57*Math.sin(a));
    }
    cells.closePath();
  }
  for (let j=0; j<46; j++) for (let i=0; i<77; i++) {
    const x=17+13*i+6.5*(j%2), y=15+11*j;
    const open = Math.abs((x-512)/366)**8 + Math.abs((y-256)/285)**8 < 1 && !ctx.isPointInStroke(cells,x,y);
    ctx.beginPath(); ctx.arc(x,y,5,0,tau); ctx.fillStyle = open ? "#151515" : "#9d9d9d"; ctx.fill();
  }
  const map = new THREE.CanvasTexture(el);
  map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function perforatedPanel(f: Form, cols: number, rows: number, at: (u:number,v:number) => Point,
  cut: (i:number,j:number) => boolean) {
  const indices = new Int32Array((cols + 1) * (rows + 1)).fill(-1);
  const corner = (i: number, j: number) => {
    const k = j * (cols + 1) + i;
    if (indices[k] < 0) {
      indices[k] = f.xyz.length / 3;
      f.xyz.push(...at(i / cols, j / rows));
    }
    return indices[k];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (cut(i,j)) continue;
    const a = corner(i,j), b = corner(i+1,j), c = corner(i,j+1), d = corner(i+1,j+1);
    f.faces.push(a,b,c, b,d,c);
  }
}

function orientedPatch(f: Form, cols: number, rows: number, reverse: boolean, at: (u:number,v:number) => Point) {
  const start = f.faces.length;
  f.patch(cols, rows, at);
  if (reverse) for (let i = start; i < f.faces.length; i += 3) {
    const b = f.faces[i+1];
    f.faces[i+1] = f.faces[i+2];
    f.faces[i+2] = b;
  }
}

function speakerSeats(wall: THREE.Mesh, shell: Form, face: (u:number,v:number)=>Point) {
  const map = speakerScreen();
  for (const [index,sign] of [1,-1].entries()) {
    // Fit the return and the lip to the same 17 x 8 patch in the original wall.
    const at = (x:number,y:number,depth:number,w:number,h:number,round=1):Point => {
      const r = 1 / Math.pow(1 + round * (x*y)**6, 1/6);
      const u = (48 + sign * (27.5 + 8.5*x*r*w)) / 96;
      const v = (31 + 4*y*r*h*(1-.073*round*(1+x))) / 40;
      const [a,b,c] = face(u,v);
      return [a,b,c+depth];
    };
    const cover = new Form();
    const edge = (i:number):[number,number] => i<17 ? [2*i/17-1,-1] : i<25 ? [1,(i-17)/4-1] :
      i<42 ? [1-2*(i-25)/17,1] : [-1,1-(i-42)/4];
    const rings = (f:Form, profile:number[][]) =>
      orientedPatch(f, f === shell ? 50 : 150, profile.length-1, f === shell ? sign > 0 : sign < 0, (u,v) => {
        const [x,y] = edge(u*50);
        const [w,h,z,bend=1] = profile[Math.round(v*(profile.length-1))];
        return at(x,y,z,w,h,bend);
      });
    rings(shell,[[1,1,0,0],[.995,.995,-.5,.28],[.982,.983,-1.5],[.96,.954,-4],[.96,.954,-10]]);
    orientedPatch(cover, 51, 24, sign > 0, (u,v) => at(2*u-1,2*v-1,3.4+1.8*Math.sin(u*Math.PI)*Math.sin(v*Math.PI),.973,.956));
    const surfaceCount = cover.xyz.length/3;
    rings(cover,[[.973,.956,3.4],[.981,.97,5],[.997,.995,5.8],[1.045,1.089,5.3],[1.055,1.11,3.8],[1.055,1.11,.1],[.95,.94,.1],[.95,.94,-2]]);
    const g = cover.geometry(wall.matrixWorld.clone().invert());
    const uv = new Float32Array(g.attributes.position.count*2).fill(.003);
    for (let i=0; i<surfaceCount; i++) {
      uv[i*2] = .025+.95*(i%52)/51;
      uv[i*2+1] = .04+.92*Math.floor(i/52)/24;
    }
    g.setAttribute("uv",new THREE.BufferAttribute(uv,2));
    if (index === 0) g.addEventListener("dispose", () => map.dispose());
    const mesh = new THREE.Mesh(g,new THREE.MeshStandardMaterial({map,roughness:.83,metalness:0,envMapIntensity:.10,side:THREE.DoubleSide}));
    mesh.name = covers[index];
    Object.assign(mesh.userData,{garagePartName:mesh.name,preserveGarageMaterial:true});
    wall.add(mesh);
  }
}

// PET 807-025 #1. Installed envelope estimated from the
// hoop base, the roof well and the backlight. The lid (#2) is not the carpet.
function engineBayTrim(f: Form) {
  const floor = (u: number, v: number): Point => {
    const a = Math.abs(u * 2 - 1);
    const side = smooth(a, .67, .82);
    const flare = smooth(v, .52, 1);
    const x = (u * 2 - 1) * (683 - 89 * flare * flare - 46 * (1 - smooth(v, 0, .27)));
    const z = -613 - 136 * smooth(a, .65, .84) - v * (551 - 136 * smooth(a, .65, .84) - 62 * a * a);
    const well = Math.hypot((Math.abs(x) - 536) / 51, (z + 955) / 89);
    const crown = (1 - side) * (1 - smooth(v, .73, .88));
    const rim = smooth(v, .90, 1) + smooth(a, .93, 1);
    // Follow the rear wall's 12 mm centre drop only within its front overlap.
    const tunnel = 1 - smooth(Math.abs(x), 58, 150);
    const seat = (4 - 12 * tunnel) * (1 - smooth(Math.abs(x), 390, 437)) * (1 - smooth(v, .07, .28));
    return [x, 747 + seat + 38 * crown - 20 * side + 11 * rim - 16 * (1 - smooth(well, .78, 1.14)), z];
  };
  // Wind the floor upward and the returns inward. Keep split normals at the folds.
  f.patch(36, 88, (v,u) => floor(u,v));
  // Return over the front edge and two stamped stiffening channels.
  f.patch(88, 12, (u, v) => {
    const [x,y,z] = floor(u, 0);
    const rib = 1 - smooth(Math.abs(Math.abs(x) - 216), 10, 23);
    const pocket = smooth(Math.abs(x), 54, 146) * (1 - smooth(Math.abs(x), 425, 500));
    const arc = Math.sin(v * Math.PI);
    return [x, y - 70 * v + 13 * arc, z + 17 * v + 10 * rib * arc - pocket * (14 * v + 5 * arc)];
  });
  // Curved upstand with two through-slots under the window, not painted marks.
  const back = (u: number, v: number): Point => {
    const [x,y,z] = floor(u, 1);
    const bow = smooth(v, 0, .35);
    return [x + 14 * bow * (2*u-1), lerp(y, 853 - 36 * (2*u-1)**2, v), z - 18 * bow];
  };
  perforatedPanel(f, 88, 12, back, (i,j) =>
    j >= 5 && j < 9 && ((i >= 12 && i < 37) || (i >= 51 && i < 76)));
  for (const edge of [0,1]) {
    const [endX,,endZ] = floor(edge,1);
    const side = (u: number, v: number): Point => {
      const [x,y,z] = floor(edge, u);
      const [rx,,rz] = back(edge, v);
      const roll = smooth(u, .65, 1);
      return [x + rx - endX, lerp(y, 794 + 23 * roll, v), z + (rz - endZ)*roll];
    };
    if (edge === 0) f.patch(12, 36, (v,u) => side(u,v));
    else f.patch(36, 12, side);
  }
}

// PET 811-000 #3: separate the two sewn inner panels on this exact indexed
// roof. Preserve the opening, outer fabric, glass, UVs and original transform.
export function separateHeadliner(root: THREE.Group) {
  const roof = root.getObjectByName("Exterior__soft-top__SM_SoftTop_0000001_MAT_SoftTop_0");
  if (!(roof instanceof THREE.Mesh)) return;
  const g: THREE.BufferGeometry = roof.geometry, index = g.index;
  if (!index || index.count !== 7182 * 3 || g.attributes.position.count !== 5933) return;
  let hash = 2166136261;
  for (let i=0; i<index.count; i++) hash = Math.imul(hash ^ index.getX(i), 16777619);
  if ((hash >>> 0) !== 0xe28527c5) return;
  const inside: number[] = [], outside: number[] = [];
  const runs = [[2149,2589], [2766,3118], [4112,4409], [4699,4897], [4900,4911]];
  for (let i=0; i<index.count; i+=3) {
    const dest = runs.some(([lo,hi]) => i >= lo*3 && i < hi*3) ? inside : outside;
    dest.push(index.getX(i),index.getX(i+1),index.getX(i+2));
  }
  const lining = g.clone();
  lining.clearGroups();
  lining.setIndex(inside);
  g.setIndex(outside);
  const mesh = new THREE.Mesh(lining, new THREE.MeshStandardMaterial({
    color: 0x29292b, side: THREE.DoubleSide, roughness: .96
  }));
  mesh.name = "Cabin__liner__981__headliner";
  mesh.userData.garagePartName = mesh.name;
  mesh.userData.preserveGarageMaterial = true;
  mesh.userData.raisedLiner = true;
  roof.add(mesh);
}

function moulding(m: THREE.Mesh, name: string) {
  if (name !== engineCarpet && !/981__(doorSill|courtesyLamp|passengerAirbagIndicator)|rearCabin__interior_055__01/.test(name))
    return trimmedShell(m,name);
  const box=new THREE.Box3().setFromObject(m,true), f=new Form();
  const min=box.min.multiplyScalar(1000),max=box.max.multiplyScalar(1000);
  const x=(t:number)=>lerp(min.x,max.x,t),y=(t:number)=>lerp(min.y,max.y,t),z=(t:number)=>lerp(min.z,max.z,t);
  const side=(u:number)=>x(min.x>0?u:1-u);
  const guardWidth=32, guardLength=52;
  if (name === engineCarpet) {
    engineBayTrim(f);
  } else if(name.includes("rearCabin")) {
    // PET 807-025 #4: raised tunnel, two shoulder apertures and rolled returns.
    const face = (u:number,v:number):Point => {
      const a=Math.abs(2*u-1);
      const tunnel=1-smooth(a,.10,.26);
      const end=smooth(a,.84,1);
      const knee=(1-smooth(v,.06,.32))*smooth(a,.26,.49);
      const h=v+(1-v)*(.17*tunnel+.065*end);
      // WM 703119: tuck the shoulder under the hoop trim, clear of the speaker opening.
      const tuck=3*smooth(a,.47,.58)*(1-smooth(a,.81,.90))*smooth(v,.90,1);
      return [x(u)*(1-.046*end*smooth(v,.64,1)),
        y(h)+v*(28-24*end-12*tunnel),
        z(.23+.49*end+.42*tunnel+.20*knee-.09*smooth(v,.84,1))-tuck];
    };
    const rows = 40;
    perforatedPanel(f,96,rows,face,(i,j)=>{
      const a=Math.abs(i+.5-48);
      return j>=27 && j<35 && a>=19 && a<36;
    });
    speakerSeats(m,f,face);
    orientedPatch(f,96,6,true,(u,v)=>{
      const [px,py,pz]=face(u,1);
      return [px,py-14*v+6*Math.sin(v*Math.PI),lerp(pz,-644,v)];
    });
    for(const side of [-1,1]){
      orientedPatch(f,8,rows,side > 0,(u,v)=>{
        const [px,py,pz]=face(side<0?0:1,v);
        return [px+side*12*u,py,pz-84*u];
      });
    }
  } else if(name.includes("passengerAirbagIndicator")) {
    f.patch(24,10,(u,v)=>{
      const rim=smooth(Math.min(u,1-u),0,.13)*smooth(Math.min(v,1-v),0,.24);
      return [x(u),y(.16+.73*v-.14*rim),z(v)];
    });
  } else if(name.includes("doorSill")) {
    f.patch(guardWidth,guardLength,(u,v)=>{
      const end=1-smooth(Math.min(v,1-v),0,.09);
      const top=smooth(u,.02,.25)*(1-smooth(u,.82,1));
      const track=Math.max(0,1-Math.abs(u-.68)*32);
      return [side(.5+(u-.5)*(1-.22*end)),y(.04+.94*top-.12*end*top-.056*track),z(v)];
    });
  } else if(name.includes("courtesyLamp")) {
    f.patch(20,36,(u,v)=>{
      const lip=smooth(Math.min(u,1-u),0,.16)*smooth(Math.min(v,1-v),0,.1);
      const corner=smooth(Math.abs(2*v-1),.76,1);
      return [side(.5+(u-.5)*(1-.21*corner)),y(.92-lip*(.78+.08*Math.cos(18*Math.PI*u))),z(v)];
    });
  }
  const g=f.geometry(m.matrixWorld.clone().invert());
  const uv=new Float32Array(g.attributes.position.count*2);
  const guard=name.includes("doorSill");
  for(let i=0;i<uv.length/2;i++){
    if(guard){
      const along=Math.floor(i/(guardWidth+1))/guardLength;
      uv[2*i]=min.x>0?1-along:along;
      uv[2*i+1]=1-(i%(guardWidth+1))/guardWidth;
      continue;
    }
    uv[2*i]=g.attributes.position.getX(i)*4;
    uv[2*i+1]=(name.includes("_055__")?g.attributes.position.getY(i):g.attributes.position.getZ(i))*4;
  }
  g.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  return g;
}

export function rebuildCabinLiners(root: THREE.Group, matches:(m:THREE.Mesh)=>string|null) {
  // Remove the redundant strip from the body instance before publishing pick/list keys.
  const strip = root.getObjectByName("Cabin__liner__rearCabin__interior_060__01");
  if (strip instanceof THREE.Mesh) {
    strip.removeFromParent();
    strip.geometry.dispose();
  }
  root.updateMatrixWorld(true);
  root.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    if(covers.includes(m.name))return;
    const name=matches(m);
    if(!name)return;
    const shell=moulding(m,name);
    m.geometry.dispose();
    m.geometry=shell;
  });
  fitScreens(root);
  windCover(root);
  flapMechanism(root);
}
