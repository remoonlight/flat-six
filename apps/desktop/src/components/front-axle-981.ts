import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { FrontFit } from "./exterior-981";

const suspensionKeys=["tripo_part_0","tripo_part_1","tripo_part_1_R","tripo_node_08ccb0e8","tripo_node_08ccb0e8_R","tripo_part_2","tripo_part_2_R"];

function guideSpec(fit:Pick<FrontFit,"version"|"blade"|"inlet">){
  if(fit.version==="spyder")return "008";
  if(fit.version==="boxster-sport" && fit.inlet==="011")return null;
  return fit.blade==="008" || fit.blade==="009"?fit.blade:null;
}

export function frontAxlePart(target:string,sku:string,fit:Pick<FrontFit,"version"|"blade"|"inlet"|"pasm">){
  if (sku==="981-99150423302" && /^tripo_part_[456]_8010$/.test(target)) {
    const plate=target==="tripo_part_6_8010";
    return {
      target, pos:plate ? "801-020 · 15" : "201-000 · 9",
      name:plate ? "前副车架下支承" : "燃油箱紧固带 · "+(target==="tripo_part_5_8010" ? "左" : "右"),
      oem:"991.504.233.02", successor:null, eur:undefined,
      alternate:plate ? "含左右紧固带" : "随 801-020 · 15 下支承总成供货，件号和价格为总成信息"
    };
  }
  const i=suspensionKeys.indexOf(target);
  if(i<0)return wheelCarrierPart(target,fit.version,sku) ?? steeringPart(target,fit.version,sku) ?? strutPart(target,fit,sku);
  const spy=fit.version==="spyder",right=i>0 && i%2===0;
  const end=right?"右":"左";
  const row=(seed:string,no:number,name:string,number:string,alternate="")=>sku===seed?{
    target,pos:"401-000 · "+no,name,oem:number,successor:null,alternate,eur:undefined
  }:undefined;
  if(!i)return row("981-99134108116",1,"前副车架（元宝梁）","991.341.081.16");
  if(i<=2)return row("control-arm-front-rr",spy?5:6,"前横摆臂 · "+end,spy?"991.341.053.22":"991.341.053.01",
    spy?"按需配合 991.341.043.04":"");
  if(i<=4)return row("981-99134104306",spy?2:3,"前纵向摆臂 · "+end,spy?"991.341.043.03":"991.341.043.02");
  const regular=right?"482":"481";
  const spec=guideSpec(fit);
  return row("981-991341"+regular+"01",spy?8:13,"前制动冷却导流板 · "+end,
    spec==="008"?"991.341."+regular+".01":spec==="009"?"981.341."+(right?"484":"483")+".00":"",
    spec?"":"仅示意安装位置，配置对应件号待核对");
}

type Point = [number,number];
type Bore = [number,number,number];
type Geo = THREE.BufferGeometry;
const tau=Math.PI*2;
const hole=(x:number,z:number,r:number)=>new THREE.Path().absarc(x,z,r,0,tau,true);

export function outline(points:Point[],radius:number){
  const shape=new THREE.Shape();
  const v=points.map(p=>new THREE.Vector2(...p));
  v.forEach((p,i)=>{
    const towards=(q:THREE.Vector2)=>p.clone().lerp(q,Math.min(.48,radius/p.distanceTo(q)));
    const a=towards(v[(i+v.length-1)%v.length]),b=towards(v[(i+1)%v.length]);
    if(i)shape.lineTo(a.x,a.y);else shape.moveTo(a.x,a.y);
    shape.quadraticCurveTo(p.x,p.y,b.x,b.y);
  });
  shape.closePath();
  return shape;
}

export function cast(shape:THREE.Shape,depth:number,edge:number,curveSegments=4){
  return new THREE.ExtrudeGeometry(shape,{depth:depth-2*edge,bevelSize:edge,bevelThickness:edge,
    bevelSegments:2,curveSegments}).translate(0,0,-depth/2+edge);
}

export function deck(points:Point[],y:number,depth:number,bores:Bore[]=[],fillet=9,edge=1.6,segments=4){
  const shape=outline(points,fillet);
  for(const [x,z,r] of bores)shape.holes.push(hole(x,z,r+edge));
  return cast(shape,depth,edge,segments).rotateX(Math.PI/2).translate(0,y,0);
}

export function bush(x:number,y:number,z:number,outer:number,inner:number,width:number,across=false){
  const s=new THREE.Shape();
  const edge=Math.min(1,(outer-inner)/4,width/5);
  s.absarc(0,0,outer-edge,0,tau,false);
  s.holes.push(hole(0,0,inner+edge));
  const g=cast(s,width,edge,16);
  if(!across)g.rotateX(-Math.PI/2);
  return g.translate(x,y,z);
}

function rib(a:Point,b:Point,y:number,t=6,h=9){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),w=t/2;
  return deck([[0,-w],[len,-w],[len,w],[0,w]],y,h,[],2,.75)
    .rotateY(-Math.atan2(b[1]-a[1],b[0]-a[0])).translate(a[0],0,a[1]);
}

const pivot:Point=[380,1057], anchor:Point=[393,1325];
const armFork:Point=[578,1049],armBall:Point=[666,1043];
const levelSeat={x:499,z:1051,top:130.5,base:96};

const beamStud:Point=[318,1325],beamInner:Point=[181,1326],rackSeat:Point=[214,1164];
const pipeSeat={x:143,z:1266,top:83,depth:10,pitch:14};
const carrierSeat={x:378,z:984,base:106,head:132};
const barSeat={x:306,y:131,z:1209,base:99,radius:12.8,feet:[1151,1267]} as const;
const braceEyes=[[126,582,44,89],[110.5,443.5,62,69]] as const;

function crossmember(){
  const half:Point[]=[[0,1284],[65,1291],[140,1353],[197,1353],[225,1331],[285,1331],[306,1350],[351,1353],
    [406,1353],[429,1330],[429,1139],[416,1094],[416,933],[399,777],[395,729],[357,724],
    [322,826],[317,894],[290,939],[290,972],[316,988],[304,1070],[275,1107],[227,1136],[0,1136]];
  const mirror=([x,z]:Point):Point=>[-x,z];
  const main=outline([...half,...half.slice(1,-1).reverse().map(mirror)],17);
  const secant=1/Math.cos(Math.PI/32);
  const bore=(x:number,z:number,r:number)=>{
    const radius=r*secant;
    main.holes.push(new THREE.Path(Array.from({length:32},(_,i)=>
      new THREE.Vector2(x+radius*Math.cos(tau*i/32),z+radius*Math.sin(tau*i/32)))));
  };
  const lip=(r:number,y:number,edge:number,up:number)=>{
    const dy=up*Math.abs(edge),dr=edge*secant;
    return [new THREE.Vector2(r,y),
      new THREE.Vector2(r+dr*Math.SQRT1_2,y+dy*(1-Math.SQRT1_2)),new THREE.Vector2(r+dr,y+dy)];
  };
  const turned=(x:number,z:number,path:THREE.Vector2[])=>
    new THREE.LatheGeometry([...path,path[0]],32).translate(x,0,z);
  const shoulder=(x:number,z:number,low:number,step:number,high:number,inner:number,
    radius:number,flange:number,edge:number)=>turned(x,z,[
    ...lip(radius-1,low,1,1),new THREE.Vector2(radius-1+secant,step),
    ...lip(flange-edge,step,edge,1),...lip(flange-edge,high,edge,-1).reverse(),
    ...lip(inner+1,high,-1,-1),...lip(inner+1,low,-1,1).reverse()
  ]);
  const body:Bore[]=[[...beamInner,6.6],[377,746,8],[335,853,7],[305,955,11.5],[...beamStud,6.6],[...rackSeat,5.6],[...anchor,8]];
  const window:Point[]=[[119,1195],[279,1195],[291,1217],[283,1263],[218,1264],[156,1237]];
  const metal:Geo[]=[];
  for(const sign of [1,-1]){
    const map=([x,z]:Point):Point=>[sign*x,z];
    const profile=(points:Point[])=>sign>0?points:points.map(mirror).reverse();
    const cut=outline(profile(window),16);
    const {x:cx,z:cz,top,depth,pitch}=pipeSeat;
    const u=sign*cx;
    const pad=(dx:number,dz:number):Point[]=>[[u-dx,cz-dz],[u+dx,cz-dz],[u+dx,cz+dz],[u-dx,cz+dz]];
    main.holes.push(outline(pad(24,14),6));
    metal.push(deck(pad(26,16),top-depth/2,depth,
      [-pitch,0,pitch].map(dx=>[u+dx,cz,dx?3.6:3.4]),5,.6));
    const {x:post,z:station,base:landingY}=carrierSeat;
    metal.push(shoulder(sign*post,station,landingY-30,landingY-6,landingY,3.2,13,15,.75));
    const pocket:Point[]=[[341,1023],[410,1023],[410,1091],[341,1091]];
    main.holes.push(outline(profile(pocket),6));
    metal.push(deck(pocket.map(map),58,28,[],6,2));
    main.holes.push(cut);
    for(const [x,z,r] of body){
      bore(sign*x,z,r+3);
      if(z===955){
        const edge=(15-r)/4;
        metal.push(turned(sign*x,z,[
          ...lip(14,39.5,1,1),...lip(14,49.5,1,-1).reverse(),
          ...lip(15-edge,49.5,edge,1),...lip(15-edge,90.5,edge,-1).reverse(),
          ...lip(r+edge,90.5,-edge,-1),...lip(r+edge,49.5,-edge,1).reverse(),
          ...lip(6.5,49.5,-1,-1),...lip(6.5,39.5,-1,1).reverse()
        ]));
      }else if(x===anchor[0]&&z===anchor[1]){
        metal.push(shoulder(sign*x,z,39.5,85,97,r,20,23,1));
      }else if(x===beamInner[0]){
        metal.push(bush(sign*x,59.75,z,20,r,40.5));
      }else metal.push(bush(sign*x,65,z,x===rackSeat[0]?20:15,r,51));
    }
    const ear=outline([[414,78],[397,129],[383,135],[363,126],[351,102],[341,76]],9);
    ear.holes.push(hole(pivot[0],108,8.3));
    for(const z of [1022.5,1091.5]){
      const g=cast(ear,9,1.5,16).translate(0,0,z);
      if(sign<0)mirrorGeometry(g);
      metal.push(g);
      metal.push(deck([[337,z-14],[363,z-4],[363,z+4],[337,z+14]].map(([x,t]):Point=>[x*sign,t]),83,6));
    }
    const ribsTop:Point[][]=[
      [[386,764],[399,984],[389,990],[368,856],[363,767]],
      [[305,940],[320,910],[325,929],[319,946]],
      [[168,1308],[150,1283],[193,1280],[199,1304]],
      [[249,1144],[293,1121],[330,1103],[343,1116],[285,1141]]];
    for(const contour of ribsTop)metal.push(deck(contour.map(map),84,9,[],5,1));
    const ridge:Point[]=[[366,768],[349,875],[330,1016],[313,1094],[280,1136],[239,1151]];
    for(let j=1;j<ridge.length;j++)metal.push(rib(map(ridge[j-1]),map(ridge[j]),88,10,12));
    const ribs:[Point,Point][]=[[[350,758],[394,790]],[[396,804],[414,1010]],[[329,869],[401,881]],
      [[325,913],[407,936]],[[319,968],[411,991]],[[321,995],[346,1022]],[[415,1104],[417,1317]],
      [[322,1098],[400,1140]],[[323,1165],[346,1273]],[[38,1192],[114,1264]],[[120,1283],[165,1312]],
      [[205,1326],[299,1325]],[[334,1325],[371,1325]],[[81,1150],[206,1150]],[[324,994],[320,965]]];
    for(const [a,b] of ribs)metal.push(rib(map(a),map(b),41,6,14));
    for(const z of [777,1138]){
      const outer=z===777?446:458;
      metal.push(deck(profile([[388,z-15],[outer,z-9],[outer,z+10],[389,z+20]]),62,10,[[sign*(outer-13),z,4]],5,1,12));
    }
    const {x,base,z,feet}=barSeat;
    const landing=(a:number,b:number,center:number,half:number):Point[]=>{
      const l=sign>0?a:-b,h=sign>0?b:-a;
      return [[l,center-half],[h,center-half],[h,center+half],[l,center+half]];
    };
    metal.push(deck(landing(x-21,x+21,z,44),base-10,20,[],6,1));
    for(const z of feet){
      bore(sign*x,z,14);
      metal.push(bush(sign*x,67.5,z,11.4,5.4,27),
        deck(landing(291,359,z,17),base-9,18,[[sign*x,z,5.4],[sign*346,z,5]],9,1.6,12));
    }
  }
  bore(0,1258,10);
  main.holes.push(outline([[-30,1199],[30,1199],[23,1216],[12,1227],[-12,1227],[-23,1216]],6));
  const plate=cast(main,36,3).rotateX(Math.PI/2).translate(0,65,0);
  const p=plate.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),z=p.getZ(i),y=p.getY(i);
    const drop=8*THREE.MathUtils.smoothstep(z,1180,1310)*(1-THREE.MathUtils.smoothstep(x,110,213));
    p.setY(i,y-drop-8*THREE.MathUtils.smoothstep(x,395,426));
  }
  plate.computeVertexNormals();
  metal.push(plate,bush(0,58,1258,18,7,50),rib([-194,1176],[194,1176],88,19,11));
  for(const sign of [1,-1]){
    const face=outline([[-4,35],[192,35],[210,66],[198,97],[-4,97]],6);
    face.holes.push(outline([[41,53],[104,53],[104,77],[41,77]],6));
    face.holes.push(hole(152,68,7.5));
    const g=cast(face,22,1.3).translate(0,0,1125);
    const pos=g.attributes.position;
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j);
      pos.setY(j,Math.min(y,78+20*(1-ease(x,110,149))));
      pos.setZ(j,pos.getZ(j)+26*(1-ease(x,114,145)));
    }
    g.computeVertexNormals();
    if(sign<0)mirrorGeometry(g);
    metal.push(g,bush(152*sign,68,1119,10,5,12,true));
  }
  return [metal];
}

export function refit(mesh:THREE.Mesh,place:(x:number,y:number,z:number)=>Bore,basis=mesh.matrixWorld){
  const g=new THREE.BufferGeometry().setAttribute("position",mesh.geometry.attributes.position.clone());
  g.setIndex(mesh.geometry.index?.clone()??null);
  g.applyMatrix4(basis).scale(1000,1000,1000);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...place(p.getX(i),p.getY(i),p.getZ(i)));
  g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(p.count*2),2));
  if(basis.determinant()<0)reverseWinding(g);
  g.computeVertexNormals();
  return g;
}

const ease=THREE.MathUtils.smoothstep;
const mix=THREE.MathUtils.lerp;

export function openBush(g:Geo,x:number,z:number,r:number,across=false,minZ=-Infinity){
  const p=g.getAttribute("position"),idx=g.getIndex();
  const vertices:Bore[]=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);
  const axis=across?1:2;
  const cut=Array.from({length:16},(_,i)=>[Math.cos(tau*i/16),Math.sin(tau*i/16),0]);
  if(Number.isFinite(minZ))cut.unshift([0,0,1]);
  const result:number[]=[];
  const emit=(face:number[])=>{
    for(let i=2;i<face.length;i++)result.push(face[0],face[i-1],face[i]);
  };
  for(let i=0;i<(idx?.count??p.count);i+=3){
    let face=[i,i+1,i+2].map(j=>idx?idx.getX(j):j);
    if(face.every(j=>vertices[j][2]<minZ)||face.every(j=>vertices[j][0]<x-r)||face.every(j=>vertices[j][0]>x+r)||
       face.every(j=>vertices[j][axis]<z-r)||face.every(j=>vertices[j][axis]>z+r)){
      emit(face);
      continue;
    }
    for(const [u,v,depth] of cut){
      if(face.length<3)break;
      const inside:number[]=[],outside:number[]=[];
      const d=face.map(j=>depth?minZ-vertices[j][2]:(vertices[j][0]-x)*u+(vertices[j][axis]-z)*v-r);
      for(let k=0;k<face.length;k++){
        const n=(k+1)%face.length,a=vertices[face[k]],b=vertices[face[n]];
        (d[k]>0?outside:inside).push(face[k]);
        if((d[n]>0)===(d[k]>0))continue;
        const t=d[k]/(d[k]-d[n]);
        const j=vertices.push([mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)])-1;
        outside.push(j);inside.push(j);
      }
      emit(outside);
      face=inside;
    }
  }
  g.setIndex(result);
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices.flat(),3));
  g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(vertices.length*2),2));
  g.deleteAttribute("normal");
  g.computeVertexNormals();
}

const armMounts=[
  ["pivotBolt","前横摆臂内支点螺栓","9A7.008.209.00",4,3],
  ["pivotNut","前横摆臂内支点锁紧螺母","999.084.445.01",5,4],
  ["forkBolt","前摆臂叉口螺栓","999.072.892.01",11,7],
  ["forkNut","前摆臂叉口螺母","900.380.012.01",21,15],
  ["anchorBolt","前纵向摆臂车身螺栓","999.072.864.01",7,19],
  ["ballNut","前横摆臂球头锁紧螺母","999.084.449.09",25,null],
  ["beamHeel","前副车架后支点内多齿螺栓","N.911.489.01",9,24],
  ["beamRear","前副车架后端内多齿螺栓","N.911.489.01",9,24],
  ["beamStud","前副车架前中部双头螺栓","999.061.125.01",22,16],
  ["beamNut","前副车架前中部锁紧螺母","N.909.167.01",23,17],
  ["beamInner","前副车架前内侧固定螺栓","999.072.863.01",16,22],
  ["pipeClip","前桥冷却液横管双管支架","991.106.527.02",25,24,"105-010"],
  ["pipeBolt","前桥冷却液横管支架螺栓","900.378.173.01",30,29,"105-010"],
  ["braceBolt","前下支承连接螺栓","999.072.063.02",24,24,"801-020"],
  ["braceNut","前下支承连接螺母","999.084.648.01",22,22,"801-020"],
  ["braceMid","前下支承中部车身螺栓","900.378.255.01",23,23,"801-020"],
  ["braceRear","前下支承后端车身螺栓","",null,null,"801-020"],
  ["pipeCarrier","前桥冷却液分配管保持架","991.106.413.03",20,19,"105-010"],
  ["pipeCarrierBolt","前桥分配管保持架螺栓","900.378.270.01",29,28,"105-010"],
  ["pipeTabBolt","前下支承冷却管带肩螺栓","N.106.532.01",9,9,"105-010"],
  ["pipeTabNut","前下支承冷却管钢板螺母","999.507.246.01",3,3,"105-010"]
] as const;

function armMountPart(target:string,version:FrontFit["version"]){
  const side=target.slice(-1);
  const item=armMounts.find(([key])=>target==="Axle981__"+key+side);
  if(!item||(side!=="L"&&side!=="R"))return;
  const pos=item[version==="spyder"?4:3];
  return {target,name:item[1]+(side==="L"?" · 左":" · 右"),pos:pos?(item[5]??"401-000")+" · "+pos:"待核对",
    oem:pos?item[2]:"",successor:null,alternate:pos?"":!item[2]?"M10，后端件号待核对":"M12 × 1.5，Spyder 目录未单列",eur:undefined};
}

function coolantSupport(){
  const {x,top:base,z,pitch,depth}=pipeSeat;
  const section=(points:Point[],width:number,offset=0)=>
    cast(outline(points,1),width,.25).rotateY(-Math.PI/2).translate(x+offset,base,z);
  const saddle=(u:number,v:number,r:number,t:number,width:number,angle:number)=>{
    const arc=new THREE.Shape(),gap=.81;
    arc.absarc(0,0,r+t-.2,gap,tau-gap,false);
    arc.absarc(0,0,r+.2,tau-gap,gap,true);
    return cast(arc,width,.2,22).rotateZ(angle).rotateY(-Math.PI/2).translate(x,base+v,z+u);
  };
  const shell:Geo[]=[
    deck([[x-10,z-7],[x+10,z-7],[x+10,z+7],[x-10,z+7]],base+6,12,[[x,z,5.4]],2,.35),
    saddle(-20,25,16.8,2.5,20,Math.PI),saddle(13,45,16.8,2.5,20,0),
    section([[-5,12],[7,12],[9,14],[6,28],[1,32],[-3,37],[-8,41],[-16,44],[-16,42.6],[-11,40],[-5,35],[-2,29],[0,25],[-2,17]],18),
    section([[-18,42.5],[-6,39.5],[-4,52],[-10,62],[-10,70],[-13,70],[-13,60],[-8,51],[-10,46],[-18,45]],18),
    section([[-10,60],[-3,54],[2,59],[8,62],[9,64],[-11,64]],18),
    saddle(-11.5,75,4.5,1.6,14,Math.PI),
    section([[5,12],[9,12],[9,27],[6,29],[4,26]],19)
  ];
  for(const side of [-1,1]){
    const px=x+side*pitch;
    shell.push(
      deck([[px-4,z-3],[px+4,z-3],[px+4,z+3],[px-4,z+3]],base+2,4,[],1,.3),
      between([px,base-depth,z],[px,base,z],2.55),
      between([px,base-depth-5,z],[px,base-depth,z],1.1,3.35),
      section([[24.5,45+side*12.7],[27,45+side*15],[30,45+side*15],[28,45+side*12.7]],19),
      section([[-31.5,25+side*12.7],[-34,25+side*15],[-37,25+side*15],[-35,25+side*12.7]],19)
    );
  }
  const insert=bush(x,base+6,z,5.4,3.1,12);
  const bottom=base-depth;
  const screw=[new THREE.CylinderGeometry(5.75,5.75,4,6).translate(x,bottom-3,z),
    between([x,bottom-1,z],[x,bottom,z],6.2),
    ...joinShaftSections(between([x,bottom,z],[x,bottom+19,z],3),
      between([x,bottom+19,z],[x,bottom+20,z],3,2.4))];
  return {shell,insert,screw};
}

function distributorSupport(){
  const {x,z,base,head}=carrierSeat;
  const face=levelSeat.z-1.5;
  const saddle=(cx:number,cy:number,r:number,wall:number,angle:number,opening:number,width:number)=>{
    const a=angle+opening,b=angle+tau-opening;
    const shape=new THREE.Shape();
    shape.absarc(cx,cy,r+wall,a,b,false);
    shape.absarc(cx,cy,r+.35,b,a,true);
    shape.closePath();
    return cast(shape,width,.35,16).translate(0,0,z);
  };
  const plate=outline([[427,165],[448,165],[465,176],[497,207],[498,220],[490,226],
    [475,217],[461,211],[436,199],[423,187]],4);
  for(const [u,v] of [[446,181],[490,216]])plate.holes.push(hole(u,v,3.45));
  plate.holes.push(outline([[454,185],[477,207],[453,198]],2));
  const depth=8,segments=32,bevel=1/Math.cos(Math.PI/segments),outer=9+bevel;
  const arc=Math.SQRT1_2,bore=4.35-bevel;
  const profile=[
    [outer,base+depth],[outer,head-1],[9+arc*bevel,head-1+arc],[9,head],
    [4.35,head],[4.35-arc*bevel,head-1+arc],[bore,head-1],[bore,base+1],
    [3.45,base+.5],[3.95-.5*arc,base+.5-.5*arc],[3.95,base],[outer,base]
  ].map(([r,y])=>new THREE.Vector2(r,y));
  const sleeve=new THREE.LatheGeometry(profile,segments).translate(x,0,z);
  const foot=outline([[361,970],[393,970],[412,980],[411,996],[364,998]],4);
  const rim=sleeve.attributes.position;
  foot.holes.push(new THREE.Path(Array.from({length:segments},(_,i)=>{
    const j=i*profile.length;
    return new THREE.Vector2(rim.getX(j),rim.getZ(j));
  })));
  const flange=cast(foot,depth,.5,12).rotateX(Math.PI/2).translate(0,base+depth/2,0);
  const p=flange.attributes.position,cap=flange.groups[0].count;
  flange.setIndex(Array.from({length:p.count},(_,i)=>i).filter(i=>i<cap||
    Math.hypot(p.getX(i)-x,p.getZ(i)-z)>outer+.01));
  const shell=[
    sleeve,flange,
    saddle(346,187,20.4,4,Math.PI+.34,.93,15),
    saddle(406,153,5.2,2.4,Math.PI/2,.64,14),
    bush(346,211,z,6.4,3.4,6),
    cast(outline([[337,165],[344,130],[360,109],[369,111],[360,132],[350,150],[350,166]],2),13,.5).translate(0,0,z),
    cast(outline([[387,111],[405,111],[410,149],[401,149],[390,132]],2),12,.5).translate(0,0,z),
    cast(plate,6,.45,12).translate(0,0,face+3),
    castingRib([[400,112,z,9,10],[410,129,z+3,8,11],[419,149,face-14,7,10],
      [426,166,face+2,7,8],[432,178,face+3,7,5]],true)
  ];
  for(const offset of [-4,4]){
    shell.push(castingRib([[396,113,z+offset,6,2],[402,137,z+offset,5,2],
      [412,159,face-14+offset,4,2],[429,186,face+3+offset,4,2]],true));
  }
  const screw=[new THREE.CylinderGeometry(5.75,5.75,4,6).translate(x,head+3,z),
    between([x,head,z],[x,head+1,z],7),
    ...joinShaftSections(between([x,head-45,z],[x,head-44,z],2.4,3),
      between([x,head-44,z],[x,head,z],3))];
  return {shell,screw};
}

function solidEnds(g:THREE.LatheGeometry,[x,y,z]:Bore){
  const {points}=g.parameters,stride=points.length,last=stride-1;
  const tip=points[last].equals(points[0])?last-1:last,faces:number[]=[];
  g.attributes.normal.setXYZ(0,-x,-y,-z);
  g.attributes.normal.setXYZ(tip,x,y,z);
  for(let i=0;i+stride<g.attributes.position.count;i+=stride){
    const next=i+stride;
    faces.push(next+1,i+1,0);
    for(let j=1;j<tip-1;j++)faces.push(i+j,next+j,i+j+1,next+j+1,i+j+1,next+j);
    faces.push(i+tip-1,next+tip-1,tip);
  }
  return g.setIndex(faces);
}

function bracePipeFasteners(right:boolean){
  const x=right?73.625:73.425,z=right?645.225:645;
  const bottom=right?47.60:47.63,top=58.04;
  const screw=[
    new THREE.CylinderGeometry(5.65,5.65,3.65,6).translate(0,-3.1,0),
    new THREE.CylinderGeometry(7,5.65,1,32).translate(0,-.8,0),
    new THREE.CylinderGeometry(7,7,.35,32).translate(0,-.175,0),
    solidEnds(new THREE.LatheGeometry([[0,0],[3,0],[3,15.35],[2.42,16],[0,16]].map(([r,y])=>new THREE.Vector2(r,y)),32),[0,1,0])
  ];
  const leaf=(height:number,bore:number)=>deck([[-8,-5],[7,-5],[8,-4],[8,5],[-8,5]],height,.8,
    [[0,0,bore]],.82,.1,14);
  const bend=new THREE.Shape();
  bend.absarc(-7.7,2.2,2.2,Math.PI/2,3*Math.PI/2,false);
  bend.absarc(-7.7,2.2,1.6,3*Math.PI/2,Math.PI/2,true);
  bend.closePath();
  const nut=[leaf(.4,3.42),leaf(4,3.95),cast(bend,9.6,.1,10).translate(0,.16,0),
    bush(0,4.26,0,4.23,3.10,1.5)];
  const place=(y:number)=>(g:Geo)=>g.rotateX(.024).translate(x,y,z+.024*(y-53));
  return {screw:screw.map(place(bottom)),nut:nut.map(place(top))};
}

function joinShaftSections(...parts:THREE.CylinderGeometry[]){
  for(const [i,part] of parts.entries()){
    const [,top,bottom]=part.groups;
    const index=Array.from(part.index!.array);
    if(i>0)index.splice(bottom.start,bottom.count);
    if(i<parts.length-1)index.splice(top.start,top.count);
    part.setIndex(index).clearGroups();
  }
  return parts;
}

function fitArmMounts(root:THREE.Object3D,right:boolean,joint:number,mid:number,end:number,tip:number,hasBrace:boolean){
  const bolt=(r:number,length:number,cap?:Geo)=>{
    const head=r===5?9:r===6?10.4:12.2;
    return [cap??new THREE.CylinderGeometry(head,head,7,6).translate(0,-5.5,0),
      between([0,-2,0],[0,0,0],head+1.5),
      ...joinShaftSections(between([0,0,0],[0,length-1,0],r),
        between([0,length-1,0],[0,length,0],r,r-1))];
  };
  const spline=(x:number,z:number)=>{
    const cap=new THREE.Shape().absarc(0,0,9,0,tau,false);
    const socket=new THREE.Path();
    for(let i=0;i<24;i++){
      const a=-tau*i/24,r=i%2?4.3:6.3;
      if(i)socket.lineTo(r*Math.cos(a),r*Math.sin(a));
      else socket.moveTo(r,0);
    }
    socket.closePath();
    cap.holes.push(socket);
    return bolt(6,60,cast(cap,8,.35,10).rotateX(Math.PI/2).translate(0,-6,0))
      .map(g=>g.translate(x,39.5,z));
  };
  const [sx,sz]=beamStud;
  const clip=coolantSupport(),carrier=distributorSupport();
  const tab=hasBrace?bracePipeFasteners(right):undefined;
  const parts=[
    bolt(6,90).map(g=>g.rotateX(Math.PI/2).translate(pivot[0],108,pivot[1]-39)),
    flangeNut(10.4,6,11).map(g=>g.rotateX(Math.PI/2).translate(pivot[0],108,pivot[1]+39)),
    bolt(7,95).map(g=>g.translate(joint,73,mid)),
    flangeNut(12.2,7,12).map(g=>g.translate(joint,154,mid)),
    bolt(6,105).map(g=>g.translate(anchor[0],39.5,anchor[1])),
    flangeNut(10.4,6,11).map(g=>g.translate(end,192,tip)),
    spline(335,853),spline(377,746),
    joinShaftSections(between([sx,25,sz],[sx,26,sz],5,6),between([sx,26,sz],[sx,99,sz],6),
      between([sx,99,sz],[sx,100,sz],6,5)),
    flangeNut(10.4,6,11).map(g=>g.rotateZ(Math.PI).translate(sx,39.5,sz)),
    bolt(6,50).map(g=>g.translate(beamInner[0],39.5,beamInner[1])),
    clip.shell,clip.screw,
    bolt(5,40).map(g=>g.rotateZ(Math.PI).translate(305,49.5,955)),
    flangeNut(9,5,9).map(g=>g.rotateZ(Math.PI).translate(305,21.5,955)),
    ...braceEyes.map(([x,z,y])=>bolt(5,101-y).map(g=>g.translate(x,y,z))),
    carrier.shell,carrier.screw,...(tab?[tab.screw,tab.nut]:[])
  ];
  armMounts.forEach(([key],i)=>{
    if(!hasBrace&&(armMounts[i][5]==="801-020"||key.startsWith("pipeTab")))return;
    const mesh=new THREE.Mesh();
    mesh.name="Axle981__"+key+(right?"R":"L");
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    if(key==="pipeClip"){
      install(mesh,[parts[i],[clip.insert]],right);
      mesh.userData.serviceColors=[0x27292b,0xc19147];
    }else{
      install(mesh,[parts[i]],right);
      if(key==="pipeCarrier")mesh.userData.serviceColors=[0x27292b];
      if(key==="pipeCarrierBolt"||key==="pipeTabBolt")mesh.userData.serviceColors=[0x989da0];
      if(key==="pipeTabNut")mesh.userData.serviceColors=[0x525760];
    }
  });
}

function fitTankSupport(root:THREE.Object3D){
  const mounts=[4,5,6].map(i=>root.getObjectByName("tripo_part_"+i+"_8010"));
  if(!mounts.every((m,i):m is THREE.Mesh=>m instanceof THREE.Mesh &&
    m.geometry.attributes.position.count===[648,642,11543][i]))return;
  for(const [i,sign] of [-1,1].entries()){
    const band=refit(mounts[i],(x,y,z)=>{
      const front=ease(z,1025,1122),rear=1-ease(z,742,816);
      const relief=ease(z,875,974)*(1-ease(z,1022,1090));
      const h=y-(i?12:0)-relief*(i?18:32)-front*30;
      const heel=72.5+Math.max(0,h-104)*.44;
      return [x-sign*(i?31:24)*front+sign*(i?2:10)*rear,mix(h,heel,rear),z-27*front];
    });
    const x=sign*152;
    openBush(band,x,68,6,true,1095);
    const eye=axisTube([x,68,1095],[x,68,1113],[
      [0,5.55],[0,6.15],[.3,6.45],[9.7,6.45],[10,6.75],[10,9],[10.3,9.7],[11,10],
      [17,10],[17.7,9.7],[18,9],[18,6.2],[17.7,5.5],[17,5.2],[.35,5.2]
    ]);
    install(mounts[i],[[band,eye]],false);
  }
  const plate=refit(mounts[2],(x,y,z)=>{
    const t=ease(z,821,927);
    const lateral=x+Math.sign(x)*23*t,h=mix(y,39.5+(y-61)*.8,t);
    const radius=Math.hypot(Math.abs(lateral)-305,z-955);
    return [lateral,mix(Math.max(h,21.9),h,ease(radius,16,28)),z];
  });
  const parts:Geo[]=[plate];
  for(const x of [-177,177])
    parts.push(deck([[x-10,725],[x+10,725],[x+10,735],[x-10,735]],70.5,4,[],2,.3));
  for(const x of [-305,305]){
    openBush(plate,x,955,10.8);
    parts.push(bush(x,30.5,955,12,5.6,18));
  }
  for(const [x,z,y,top] of braceEyes)for(const sign of [-1,1]){
    openBush(plate,sign*x,z,8.5);
    parts.push(bush(sign*x,(y+top)/2,z,11,5.5,top-y));
  }
  install(mounts[2],[parts],false);
}

function removeOpposingFolds(g:Geo,minY:number,maxY=Infinity){
  const p=g.attributes.position,idx=g.index;
  if(!idx)return;
  const faces=new Map<string,number>(),folds=new Set<number>();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    if(Math.min(p.getY(a),p.getY(b),p.getY(c))<=minY||Math.max(p.getY(a),p.getY(b),p.getY(c))>maxY)continue;
    const points=[a,b,c].map(j=>[p.getX(j),p.getY(j),p.getZ(j)].join(","));
    const start=points.indexOf(points.slice().sort()[0]);
    const x=points[start],y=points[(start+1)%3],z=points[(start+2)%3];
    const opposite=faces.get([x,z,y].join(";"));
    if(opposite===undefined)faces.set([x,y,z].join(";"),i);
    else {folds.add(i);folds.add(opposite)}
  }
  if(folds.size)g.setIndex(Array.from(idx.array).filter((_,i)=>!folds.has(i-i%3)));
}

function wishbones(root:THREE.Object3D,lower:THREE.Mesh,diagonal:THREE.Mesh,right:boolean){
  const [joint,mid]=armFork,[end,tip]=armBall;
  fitArmMounts(root,right,joint,mid,end,tip,!!root.getObjectByName("tripo_part_6_8010")?.userData.frontAxle);
  const arm=refit(lower,(x,y,z)=>{
    const t=ease(x,405,572),u=ease(x,613,653);
    const cx=mix(mix(pivot[0],joint,t),end,u);
    const cz=mix(mix(pivot[1],mid,t),tip,u);
    const h=y-mix(mix(111,131,t),140,u);
    const top=mix(130.5,157.75,u);
    const pin=ease(y,158,183)*u;
    const rise=ease(x,404,427)*(1-ease(x,479,527));
    const width=cx+(x-mix(mix(381,593,t),670,u))*mix(.91,.68,u);
    const pinHeight=y<=183?155+(y-183)*.91:mix(155,top,(y-183)/(222.7648-183));
    const height=Math.min(top,mix(109+h*.85+u*8+rise*6,pinHeight,pin));
    const depth=cz+(z-mix(mix(1062,1042,t),1031,u))*mix(.82,.48,u)-pin*(z-1031)*.07;
    const radius=Math.hypot(height-axisY,depth-axisZ);
    const relief=ease(width,615,656)*Math.max(0,radius-219)/radius;
    return [width,mix(height,axisY,relief),mix(depth,axisZ,relief)];
  });
  const fork=refit(diagonal,(x,y,z)=>{
    const t=THREE.MathUtils.clamp(((x-376)*224+(1316-z)*270)/(224**2+270**2),0,1);
    const seat=97+(y-56.3628)*.62;
    const along=THREE.MathUtils.clamp((t-.13)/.74,0,1);
    const a=x+mix(anchor[0]-376,joint-600,along),b=z+mix(anchor[1]-1316,mid-1046,along);
    const h=mix(seat,y-26,ease(t,.14,.7));
    const face=h<112?Math.max(73,h):143+(h-146)*.62;
    const front=1-ease(t,.13,.35);
    return [a+2.69*front,mix(face,h,ease(Math.hypot(a-joint,b-mid),18,46)),
      b-(6.35+.067*(seat-106))*front];
  });
  removeOpposingFolds(arm,155);
  openBush(arm,pivot[0],108,8,true);
  openBush(arm,joint,mid,8.5);
  openBush(fork,joint,mid,8.5);
  openBush(fork,anchor[0],anchor[1],8.5);
  const seat=levelSeat,height=seat.top-seat.base;
  openBush(arm,seat.x,seat.z,4.5);
  const foot=axisTube([seat.x,seat.base,seat.z],[seat.x,seat.top,seat.z],[
    [0,6],[1,8],[10,9],[height-4,7],[height-1,8.5],
    [height,8.5],[height,3.4],[0,3.4]]);
  return [[[arm,foot],[bush(joint,114,mid,19,9,56),bush(end,147.75,tip,12.5,7,20)],
    [bush(joint,114,mid,9,7.3,58),bush(pivot[0],108,pivot[1],11,6.8,60,true),
      axisTube([end,0,tip],[end,1,tip],[
        [157.75,.1],[157.75,8.8],[158,8.8],[192,7.8],[192,6],[204,6],[205,5],[205,.1]])]],
    [[fork,bush(joint,79,mid,11,7.3,12),bush(joint,148.5,mid,11,7.3,11),
      bush(anchor[0],117.5,anchor[1],11,6.4,41)]]];
}

function guideSkin(stations:[number,number,number,number,number][]){
  const curve=(edge:1|3)=>new THREE.CatmullRomCurve3(stations.map(p=>new THREE.Vector3(p[0],p[edge],p[edge+1])));
  const steps=(stations.length-1)*6,lower=curve(1).getPoints(steps),upper=curve(3).getPoints(steps);
  const section:Point[]=[[0,-1],[0,1],[.045,2],[.18,2],[.4,2],[.6,2],[.82,2],[.955,2],[1,1],[1,-1],
    [.955,-2],[.82,-2],[.6,-2],[.4,-2],[.18,-2],[.045,-2]];
  const n=section.length,vertices:number[]=[],faces:number[]=[];
  for(let i=0;i<=steps;i++){
    const a=lower[i],b=upper[i],depth=Math.min(6,(b.y-a.y)*.17);
    for(const [t,dz] of section)vertices.push(a.x,mix(a.y,b.y,t),mix(a.z,b.z,t)+dz-4*t*(1-t)*depth);
    if(i)for(let j=0;j<n;j++){
      const u=(i-1)*n+j,v=(i-1)*n+(j+1)%n;
      faces.push(u,u+n,v,v,u+n,v+n);
    }
  }
  for(const i of [0,steps]){
    const k=i*n;
    const cap=section.map((_,j)=>new THREE.Vector2(vertices[3*(k+j)+1],vertices[3*(k+j)+2]));
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(cap,[]))
      faces.push(k+a,k+(i?b:c),k+(i?c:b));
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(vertices.length/3*2),2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function airGuide(spec:ReturnType<typeof guideSpec>){
  const x=458,z=1079;
  const clip=outline([[-67,118],[-67,100],[-62,94],[23,94],[29,100],[29,131],[22,137],[-8,137],
    [-13,133],[-11,130.9],[19,130.9],[23,127],[23,102],[19,99],[-60,99],[-62,104],[-62,117],
    [-60,119],[-62,123]],1.45);
  const parts:Geo[]=[deck([[x-16,z-11],[x+8,z-11],[x+10,z+21],[x-17,z+21]],133.5,6,[],3,.5)];
  for(const dx of [-16,3]){
    parts.push(cast(clip,10,.4).rotateY(-Math.PI/2).translate(x+dx,0,z));
  }
  const rise=outline([[-28,83],[-23,115],[-19,132],[-9,139],[6,139],[14,130],[17,98],[14,89],
    [9,94],[7,124],[2,130],[-9,130],[-13,122],[-15,83]],3);
  parts.push(cast(rise,5,.55).translate(x,0,z+27));
  const wide=spec==="009";
  const skin=guideSkin([
    [x-26,80,1108,98,1104],[x-20,74,1109,107,1106],[x+5,71,1116,107,1106],
    [x+15,69,1126,99,1119],[x+27,67,1142,73,1134],[518,66,1178,76,1170],
    [549,65,1188,wide?91:94,1173],[576,63,1192,wide?97:104,1171],
    [610,wide?47:59,1190,wide?104:103,1170],[645,wide?46:54,1181,wide?119:99,1168],
    [681,wide?54:57,1167,wide?114:99,1162],[694,59,1161,wide?110:98,1159],[698,65,1160,wide?105:92,1159]
  ]);
  parts.push(skin);
  if(spec){
    const bridge:[number,number,number,number,number][]=[
      [x+3,125,1106,136,1105],[x+12,122,1120,136,1118],[x+25,121,1150,134,1146]
    ];
    const turn=guideSkin(wide?[...bridge,
      [505,118,1173,130,1166],[541,116,1178,129,1168],[584,113,1176,126,1164],
      [613,110,1172,123,1160],[636,109,1170,121,1159],[673,109,1166,118,1154],[698,98,1160,106,1153]
    ]:[...bridge,
      [505,115,1173,125,1166],[541,105,1178,115,1168],[579,98,1174,108,1165],
      [627,97,1173,107,1163],[668,94,1168,103,1159],[698,87,1160,94,1150]
    ]);
    parts.push(turn);
  }
  return [parts];
}

export function reverseWinding(g:Geo){
  const n=g.attributes.position.count;
  const idx=g.index || new THREE.BufferAttribute(n>65535?new Uint32Array(n):new Uint16Array(n),1);
  for(let j=0;j<idx.count;j+=3){
    const a=g.index?idx.getX(j):j,b=g.index?idx.getX(j+1):j+1,c=g.index?idx.getX(j+2):j+2;
    idx.setX(j,a);idx.setX(j+1,c);idx.setX(j+2,b);
  }
  g.setIndex(idx);
}

function mirrorGeometry(g:Geo){
  g.scale(-1,1,1);
  reverseWinding(g);
}

export function install(mesh:THREE.Mesh,sections:Geo[][],right:boolean,basis=mesh.matrixWorld){
  const geometries=sections.map(parts=>mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g)));
  const g=mergeVertices(mergeGeometries(geometries,true),.00001);
  const local=basis.clone().invert().multiply(new THREE.Matrix4().makeScale(right?-.001:.001,.001,.001));
  g.applyMatrix4(local);
  if(local.determinant()<0)reverseWinding(g);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  mesh.geometry.dispose();
  mesh.geometry=g;
  if(!mesh.userData.frontAxle)mesh.material=sections.map(()=>new THREE.MeshStandardMaterial());
  mesh.userData.preserveGarageMaterial=true;
  mesh.userData.frontAxle=true;
}

type LevelFit = Pick<FrontFit,"version"|"pasm"|"lampPr">;
const levelPrefix="Axle981__level";
const bodySensors=[
  ["bodyAccel","前车身加速度传感器","402-000 · 14","991.606.111.00"],
  ["bodyM6","前车身加速度传感器固定螺栓","WM 433419 · 3",""]
] as const;

function bodySensorItem(ref:string){
  const side=ref.slice(-1);
  if(side==="L" || side==="R")return bodySensors.find(([key])=>ref==="Axle981__"+key+side);
}

const levelParts=[
  ["Bracket","前高度传感器支架","996.341.371.03",18,13],
  ["Link","前高度传感器连杆","991.343.327.00",17,12],
  ["Sensor","前车身高度传感器","991.343.021.00",20,11],
  ["Nut","前高度传感器连杆下端螺母","900.380.015.01",19,14],
  ["Screws","前高度传感器固定螺钉（2 件）","N.104.857.03",null,21],
] as const;

export function axleLevelVisible(ref:string,fit:LevelFit){
  if(!ref.startsWith(levelPrefix))return !bodySensorItem(ref) || (fit.pasm && fit.version!=="spyder");
  const spy=fit.version==="spyder";
  if(ref===levelPrefix+"ScrewsL")return spy && fit.lampPr==="620";
  if(fit.lampPr==="620" || (!spy && fit.lampPr==="603"))return ref.endsWith("L");
  return !spy && fit.pasm;
}

export function axleLevelPart(target:string,fit:LevelFit){
  if(!axleLevelVisible(target,fit))return;
  const side=target.slice(-1);
  const sensor=bodySensorItem(target);
  if(sensor)return {target,pos:sensor[2],name:sensor[1]+" · "+(side==="L"?"左":"右"),
    oem:sensor[3],successor:null,alternate:sensor[3]?"475 · PASM":"M6，零件号待核对",eur:undefined};
  if(!target.startsWith(levelPrefix))return;
  const part=levelParts.find(([key])=>levelPrefix+key+side===target);
  if(!part || (side!=="L" && side!=="R"))return;
  const spy=fit.version==="spyder";
  const pos=part[spy?4:3];
  if(!pos)return;
  return {target,pos:"401-000 · "+pos,name:part[1]+" · "+(side==="L"?"左":"右"),
    oem:spy && part[0]==="Sensor"?"991.343.021.01":part[2],successor:null,alternate:"",eur:undefined};
}

function levelHardware(right:boolean):Geo[][][]{
  const seat=levelSeat,base=seat.z+1,z=base-60;
  const face=(points:Point[],depth:number,offset:number,radius=3)=>
    cast(outline(points,radius),depth,.6,8).translate(0,0,z+offset);
  const boss=(x:number,y:number,offset:number,r:number,length:number)=>
    new THREE.CylinderGeometry(r,r,length,28).rotateX(Math.PI/2).translate(x,y,z+offset);
  const flangedPlate=(shape:THREE.Shape,depth:number,offset:number,bores:Bore[],inner:number):Geo[]=>{
    const mid=z+offset;
    const sleeves=bores.map(([cx,cy,r])=>{
      const sleeve=bush(cx,cy,mid,r,inner,depth+2,true);
      const rim=new Map<number,THREE.Vector2>(),faces:number[]=[];
      const p=sleeve.attributes.position;
      for(let i=0;i<p.count;i+=3){
        let wall=true;
        for(let j=i;j<i+3;j++){
          const x=p.getX(j)-cx,y=p.getY(j)-cy;
          if(Math.hypot(x,y)<r-.1){wall=false;continue}
          rim.set(Math.atan2(y,x),new THREE.Vector2(p.getX(j),p.getY(j)));
          p.setZ(j,mid+Math.sign(p.getZ(j)-mid)*depth/2);
        }
        if(!wall)faces.push(i,i+1,i+2);
      }
      shape.holes.push(new THREE.Path([...rim].sort(([a],[b])=>b-a).map(([,v])=>v)));
      sleeve.setIndex(faces).computeVertexNormals();
      return sleeve;
    });
    const plate=cast(shape,depth,.6,8).translate(0,0,mid);
    const p=plate.attributes.position,cap=plate.groups[0].count;
    const indices=Array.from({length:p.count},(_,i)=>i).filter(i=>i<cap||
      bores.every(([x,y,r])=>Math.hypot(p.getX(i)-x,p.getY(i)-y)>r+.05));
    return [plate.setIndex(indices),...sleeves];
  };
  const [ear,eye]=flangedPlate(outline([[478,132],[509,132],[507,147],[501,158],[487,158],[480,147]],3),
    4,16,[[494,148,7]],3.6);
  const sole=deck([[478,base-45],[509,base-45],[509,base+11],[504,base+18],[483,base+18],[478,base+11]],
    seat.top+2,4,[[seat.x,seat.z,3.5]],3,.6);
  const start=seat.base+2-seat.top;
  const pin=solidEnds(new THREE.LatheGeometry([
    [0,start],[2.8,start],[3,start+.2],[3,3.8],[3.2,4],[6.1,4],[6.38,4.12],[6.5,4.4],
    [6.5,5.6],[6.38,5.88],[6.1,6],[3.2,6],[3,6.2],[3,20.8],[2.8,21],[0,21]
  ].map(([r,y])=>new THREE.Vector2(r,y)),48),[0,1,0]).translate(seat.x,seat.top,seat.z);
  const bracket=[sole,ear,eye,pin];
  for(const x of [482,505]){
    const bend=outline([[base-44,133],[base-44,146],[base-39,145],[base-24,133]],2);
    bracket.push(cast(bend,3,.5).rotateY(-Math.PI/2).translate(x,0,0));
  }
  const top:Point=[511,213],bottom:Point=[494,148];
  const span=Math.hypot(top[0]-bottom[0],top[1]-bottom[1]);
  const rod=(radius:number,length:number,offset:number)=>new THREE.CylinderGeometry(radius,radius,length,20)
    .translate(0,offset,0).rotateZ(Math.atan2(bottom[0]-top[0],top[1]-bottom[1])).translate(bottom[0],bottom[1],z);
  const bar=[rod(3.2,span-18,span/2),rod(5,12,13),rod(5,12,span-13)];
  const ends:Geo[]=[];
  for(const [x,y] of [bottom,top]){
    ends.push(bush(x,y,z,10,5,14,true),boss(x,y,-6,7,4),boss(x,y,8,7,3));
    const length=y===bottom[1]?13:10;
    bar.push(boss(x,y,3,4.8,20),boss(x,y,11,5.6,4),boss(x,y,13+length/2,3,length));
  }
  const [arm,upper]=flangedPlate(outline([[381,224],[401,225],[434,236],[442,243],[436,254],
    [425,254],[400,242],[379,243]],5),8,18,[[431,245,8]],3.6);
  const housing=face([[368,225],[376,206],[399,206],[404,220],[403,245],[392,254],[367,247]],26,40);
  const fasteners:Point[]=[[410,248],[366,213]];
  const [tabs,...rims]=flangedPlate(outline([[356,218],[359,204],[385,204],[413,215],[419,250],
    [409,258],[361,247]],3),5,54,fasteners.map(([x,y])=>[x,y,6]),3.4);
  const socket=face([[367,239],[393,246],[385,270],[364,265]],21,40);
  const plug=face([[363,257],[390,264],[386,274],[359,267]],24,40,1.5);
  const shell=[housing,tabs,socket,plug,arm,boss(389,234,29,18,9),boss(389,234,17,13,13),upper];
  rims.push(boss(389,234,10,7,3));
  for(const g of [...shell,...rims])g.translate(top[0]-431,top[1]-245,0);
  const nut=flangeNut(5.8,3,5.5).map(g=>g.rotateX(Math.PI/2).translate(494,148,z+19));
  const groups:Geo[][][]=[[bracket],[bar,ends],[rims,shell],[nut]];
  if(!right){
    const screws:Geo[]=[];
    for(const [x,y] of fasteners){
      const cap=new THREE.Shape().absarc(0,0,4.5,0,tau,false);
      const socket=new THREE.Path();
      for(let j=0;j<6;j++){
        const a=j*tau/6;
        if(j)socket.lineTo(1.9*Math.cos(a),1.9*Math.sin(a));
        else socket.moveTo(1.9,0);
      }
      socket.closePath();
      cap.holes.push(socket);
      const u=x+top[0]-431,v=y+top[1]-245;
      screws.push(boss(u,v,57.5,2.5,12),cast(cap,2.7,.3,12).translate(u,v,z+64.85));
    }
    groups.push([screws]);
  }
  return groups;
}

function addLevelHardware(root:THREE.Object3D,right:boolean){
  const groups=levelHardware(right);
  groups.forEach((part,i)=>{
    const key=levelParts[i][0];
    const mesh=new THREE.Mesh();
    mesh.name=levelPrefix+key+(right?"R":"L");
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    install(mesh,part,right);
    mesh.userData.axleLevel=true;
  });
}


const carrierKeys = ["L","R"].map((side,i)=>[
  i ? "tripo_part_0_R" : "tripo_part_0_405",
  ...["1_405","2_405","3","4","5"].map(id=>"tripo_part_"+id+(i?"_R":"")),
  ...["speed","nut","retainers","speedBolt"].map(k=>"Axle981__"+k+side),
]);

export function wheelCarrierPart(target:string,version:FrontFit["version"],sku?:string){
  const side=carrierKeys.findIndex(keys=>keys.includes(target));
  if(side<0)return sku?undefined:armMountPart(target,version);
  const index=carrierKeys[side].indexOf(target);
  const seed=["981-99134115"+(side?"8":"7")+"06","981-9P1407615","981-99734113100"][index];
  if(sku!==seed)return;
  const spy=version==="spyder";
  const row=(label:string,pos:number,oem:string)=>({
    target,name:label+(side?" · 右":" · 左"),pos:"401-005 · "+pos,oem,successor:null,alternate:"",eur:undefined
  });
  switch(index){
    case 0:return row("前轮架",1,"991.341."+(side?"158":"157")+(spy?".05":".06"));
    case 1:return row("前轮毂",spy?5:9,"991.341.605.03");
    case 2:return row("前轮毂夹紧螺栓",spy?7:5,"997.341.131.00");
    case 3:return row("前轮角接触球轴承",2,spy?"999.053.054.06":"9P1.407.621.B");
    case 4:return row("前轮轴承罩盖",spy?3:7,"986.331.661.20");
    case 6:return row("前轮转速传感器",spy?8:3,"991.606.407.01");
    case 7:return row("前轮毂锁紧螺母",6,spy?"WHT.007.021":"999.084.135.02");
    case 8:return row("轴承罩盖螺栓（4 件）",spy?4:8,spy?"999.217.042.03":"999.217.042.04");
    case 9:return row("前轮转速传感器螺栓",spy?9:4,"900.067.117.04");
  }
}

const axisY=248.512,axisZ=1224.335;
const caliperMountY=(sign:number)=>253+sign*142/2;
const wheelFaceX=(right:boolean)=>right?771.9934:774.6644;
const hoseJoint=(right:boolean):Bore=>[wheelFaceX(right)-348,269,1100];
const four:Bore[]=[[-39,-38,4.4],[-39,38,4.4],[39,38,4.4],[39,-38,4.4]];

function fromSide(g:Geo,x:number){
  return g.rotateY(Math.PI/2).translate(x,axisY,axisZ);
}

function plateX(x:number,width:number,profile:Point[],holes:Bore[],radius=5,edge=.7){
  const shape=outline(profile,radius);
  for(const [u,v,r] of holes)shape.holes.push(hole(u,v,r+edge));
  return fromSide(cast(shape,width,edge,12),x);
}

function ringX(x:number,length:number,r:number,bore:number){
  return fromSide(bush(0,0,0,r,bore,length,true),x);
}

function discX(x:number,length:number,r:number,sides=48){
  return new THREE.CylinderGeometry(r,r,length,sides).rotateZ(-Math.PI/2).translate(x,axisY,axisZ);
}

function collarX(x:number,profile:Point[],closed=true){
  const path=(closed?[...profile,profile[0]]:profile).map(([dx,r])=>new THREE.Vector2(r,dx));
  return new THREE.LatheGeometry(path,64).rotateZ(-Math.PI/2).translate(x,axisY,axisZ);
}

export function between(a:THREE.Vector3Tuple,b:THREE.Vector3Tuple,r:number,top=r){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),end.clone().sub(start).normalize());
  return new THREE.CylinderGeometry(top,r,start.distanceTo(end),24).applyQuaternion(q).translate(
    (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
}

function castingRib(path:[number,number,number,number,number][],vertical=false){
  const g=new THREE.CylinderGeometry(1,1,1,36,path.length-1);
  const p=g.attributes.position;
  const round=(v:number)=>Math.sign(v)*Math.abs(v)**.72;
  for(let i=0;i<p.count;i++){
    const j=Math.round((p.getY(i)+.5)*(path.length-1));
    const [x,y,z,a,b]=path[j],u=round(p.getX(i)),v=round(p.getZ(i));
    if(vertical)p.setXYZ(i,x+a*u,y,z+b*v);
    else p.setXYZ(i,x+a*u,y-b*v,z);
  }
  g.computeVertexNormals();
  return g;
}

const tieTaper={base:185,top:217,lower:15.3,upper:11};
const strutRadius=29;
const strutAxis=new THREE.Quaternion().setFromUnitVectors(
  new THREE.Vector3(0,1,0),new THREE.Vector3(-.11,1,-.048).normalize());

function seatStrut(g:Geo){
  return g.translate(0,-418,0).applyQuaternion(strutAxis).translate(616,418,1175);
}

function carrierCasting(x:number,source:THREE.Mesh){
  const [ball,tip]=armBall;
  const castings=[
    collarX(x,[[-73,49],[-32,49],[-32,40.12],[-73,40.12]]),
    plateX(x-52,42,[[-50,-50],[50,-50],[50,50],[-50,50]],[[0,0,40.8],...four],10,1.3),
    collarX(x,[[-80,36.6],[-80,55],[-78,58],[-74,58],[-73,56],[-73,36.6]]),
  ];
  const clamp=(outer:number,start:number,finish:number)=>{
    const edge=.55,inner=strutRadius+.12+edge;
    const slot=4+edge,angle=(r:number)=>Math.PI-Math.asin(slot/r);
    const shape=new THREE.Shape(),r=outer-edge;
    shape.absarc(0,0,r,-angle(r),angle(r),false);
    shape.absarc(0,0,inner,angle(inner),-angle(inner),true);
    shape.closePath();
    return seatStrut(cast(shape,finish-start,edge,48).rotateX(Math.PI/2).translate(0,(start+finish)/2,0));
  };
  castings.push(clamp(41,343,410),clamp(44,410,418));
  const body=refit(source,(a,b,c)=>{
    const top=ease(b,363,424);
    const z=axisZ+(c-1185)*(c<1185?.86:.49)-top*35;
    const y=axisY+(b-212)*(b<212?.98:.415);
    const inner=640+(a-640)*.34;
    return [mix(inner,a,top),y,z];
  });
  const arc=(r:number)=>Array.from({length:49},(_,i):Point=>{
    const a=.19+i*(tau-.38)/48;
    return [r*Math.sin(a),r*Math.cos(a)];
  });
  castings.push(body,collarX(x,[[-129,30],[-129,39],[-105,42],[-93,42],[-93,37.6],[-99,37]]),
    plateX(x-86.5,14,[...arc(42),...arc(37.6).reverse()],[],.8,.4),
    bush(x-86,294,1224,8.5,5.6,18));
  for(const k of [-1,1]){
    castings.push(bush(565,396,1175+k*12,13,6,15,true),
      deck([[561,1175+k*5],[561,1175+k*16],[588,1175+k*18],[588,1175+k*5]],382,13,[],3,.7));
  }
  castings.push(seatStrut(castingRib([[8,302,1,25,32],[3,331,0,32,36],[0,345.8,0,37,38]],true)));
  const rear=castingRib([
    [ball,175,tip+14,15,14],[ball+3,176,tip+25,17,16],[ball+6,156,tip+36,14,10],[x-67,154,1102,14,10],[x-66,155,1134,16,12],[x-66,194,1150,19,24],
    [x-64,221,1163,21,31],[x-58,225,1177,16,22]
  ]);
  const eye=collarX(0,[[-17,9],[-17,22],[-15,24],[7,24],[16,18],[17,17],[17,8]])
    .translate(0,-axisY,-axisZ).rotateZ(Math.PI/2).translate(ball,175,tip);
  castings.push(rear,eye,bush(ball,159.25,tip,20,9,3),
    between([ball,175,tip+17],[x-85,184,1141],5,6),
    between([ball,165,tip+17],[x-61,163,1139],6,7));
  const tie=661;
  const {base,top,lower,upper}=tieTaper;
  castings.push(axisTube([tie,0,1327],[tie,1,1327],[
    [base,lower+.1],[base,23],[base+1,24],[top-1,24],[top,23],[top,upper+.1]
  ]),
    castingRib([[x-53,237,1271,14,17],[x-65,234,1281,19,29],[x-79,220,1292,17,24],
      [675,207,1301,15,18],[666,201,1308,13,14]]),
    between([tie-7,208,1307],[x-61,267,1279],6,10));
  for(const sign of [-1,1]){
    const y=caliperMountY(sign),z=1125;
    castings.push(bush(x-68,y,z,17,7.5,36,true),
      castingRib([[x-68,y,z+10,14,14],[x-68,y,z+17,16,16],[x-70,253+sign*48,1155,15,19],
        [x-70,sign<0?228:269,1178,11,12]]));
  }
  castings.push(deck([[x-97,1211],[x-65,1210],[x-60,1256],[x-97,1256]],307,12,
    [[x-86,1224,5.65],[x-86,1245,3.3]],6,.7));
  castings.push(ringX(x-91,16,9,3.4).translate(0,57,-97));
  for(const a of shieldAngles){
    const u=Math.cos(a),v=Math.sin(a);
    castings.push(ringX(x-22,15,7,3.4).translate(0,87*v,-87*u),
      between([x-55,axisY+51*v,axisZ-51*u],[x-24,axisY+80*v,axisZ-80*u],5,4));
  }
  return [castings];
}

const flangeFace=40,hatDepth=8,hubShoulder=flangeFace-12;
const wheelPattern=Array.from({length:5},(_,i)=>i*tau/5);
const boltCircle=(a:number,r:number):Point=>[r*Math.sin(a),r*Math.cos(a)];
const discSeats=[-tau/10,3*tau/10].map(a=>boltCircle(a,59));

export function wheelEnd(x:number,y=axisY,z=axisZ){
  const border:Point[]=[],holes:Bore[]=[[0,0,33]];
  for(const angle of wheelPattern){
    for(const [a,r] of [[-.43,69],[-.17,78],[.17,78],[.43,69]])
      border.push(boltCircle(angle+a,r));
    holes.push([...boltCircle(angle,65),7]);
  }
  for(const seat of discSeats)holes.push([...seat,3.15]);
  const hub=[plateX(x+flangeFace-7,14,border.reverse(),holes,9,.8),
    collarX(x,[[-73,14],[-73,19.9],[-72,20.95],[-31,20.95],[-31,26.4],[-29,27.5],
      [-24,27.5],[-22,30],[-15,34],[14,34],[20,37],[26,46],[27,46],[27,34.5],
      [flangeFace+13,34.5],[flangeFace+14,33.5],[flangeFace+14,29],[flangeFace+11,28],
      [flangeFace,28],[flangeFace-2,23],[hubShoulder,23],[hubShoulder,14]])];
  const bearing=[
    collarX(x,[[-73,35.5],[-73,38.8],[-71.8,40],[-32.2,40],[-31,38.8],[-31,35.5],
      [-33,35.5],[-33,34],[-71,34],[-71,35.5]]),
    collarX(x,[[-73,22],[-73,27],[-71,27],[-71,28],[-52.4,28],[-52,27.4],
      [-51.6,28],[-33,28],[-33,27],[-31,27],[-31,22],[-32,21],[-72,21]])
  ];
  const seals=[
    collarX(x,[[-72.8,27],[-72.8,34.5],[-72.3,35.5],[-71,35.5],[-71,27]]),
    collarX(x,[[-33,27],[-33,35.5],[-31.8,35.5],[-31.8,34],[-32.2,33.5],
      [-32.2,29],[-31.6,28.5],[-31.6,27]])
  ];
  const nut=plateX(x+hubShoulder+11,15,Array.from({length:6},(_,i):Point=>[18*Math.cos(i*tau/6),18*Math.sin(i*tau/6)]),[[0,0,11.3]],1.5,.7);
  const cover=[plateX(x-29,4,[[-48,-45],[-40,-48],[-21,-44],[21,-44],[40,-48],[48,-45],
    [46,-18],[46,18],[48,45],[40,48],[21,44],[-21,44],[-40,48],[-48,45],[-46,18],[-46,-18]],
    [[0,0,35.6],...four],6,.6),ringX(x-27,2,42,35.6)];
  const bolts:Geo[]=[];
  for(const [u,v] of four){
    bolts.push(discX(x-44.5,35,3.9).translate(0,v,-u),discX(x-24,6,7,6).translate(0,v,-u));
  }
  const fastener=[nut,ringX(x+hubShoulder+1.75,3.5,20,11.2)];
  if(y!==axisY||z!==axisZ){
    for(const group of [hub,bearing,seals,cover,fastener,bolts])
      for(const g of group)g.translate(0,y-axisY,z-axisZ);
  }
  return {hub,bearing,seals,cover,fastener,bolts};
}

function carrierParts(right:boolean,source:THREE.Mesh){
  const x=wheelFaceX(right);
  const {hub,bearing,seals,cover,fastener,bolts}=wheelEnd(x);
  const clamp=[discX(x-80,14,18),discX(x+(hubShoulder-73)/2,hubShoulder+73,13.85),discX(x+hubShoulder+11.5,23,10.75),
    collarX(x,[[-89,15],[-89,20],[-87,21],[-85,21],[-84,24.5],[-82,26.5],[-74,26.5],
      [-73,26],[-73,17],[-86,17],[-87,15]])];
  const sx=x-86;
  const sensor=[
    ...joinShaftSections(between([sx,278,1224],[sx,280,1224],3.5,5),between([sx,280,1224],[sx,329,1224],5)),
    between([sx,axisY+30.75,axisZ],[x-74,axisY+30.75,axisZ],3.6,3.1),
    deck([[sx-9,1215],[sx+9,1215],[sx+9,1252],[sx-9,1252]],315,4,[[sx,1245,3.3]],5,.5),
    between([sx,322,1224],[sx,338,1215],8,9),bush(sx,320,1224,8,4,5),
    deck([[-11,-8],[11,-8],[11,8],[-11,8]],0,16,[],3,.8).rotateX(-.52).translate(sx,341,1213),
    deck([[-9,-6],[9,-6],[9,6],[-9,6]],0,6,[],2,.5).rotateX(-.52).translate(sx,350,1208)];
  const screw=[between([sx,301,1245],[sx,317,1245],3),between([sx,317,1245],[sx,320,1245],5.5),
    bush(sx,321,1245,5.5,2.7,2)];
  return [carrierCasting(x,source),[hub],[clamp],[bearing,seals],[cover],null,[[bush(sx,315,1245,5.3,3.3,4)],sensor],
    [fastener],[bolts],[screw]];
}

function fitCarriers(root:THREE.Object3D){
  const counts=[8711,4462,2042,1039,1046,1683];
  const pairs=carrierKeys.map(keys=>keys.slice(0,6).map(key=>root.getObjectByName(key)));
  if(!pairs.every(side=>side.every((m,i)=>m instanceof THREE.Mesh && m.geometry.attributes.position.count===counts[i])))return;
  const source=pairs[0][0] as THREE.Mesh;
  for(const i of [1,0]){
    const side=pairs[i],parts=carrierParts(i===1,source);
    parts.forEach((sections,j)=>{
      const original=side[j] as THREE.Mesh|undefined;
      if(!sections){
        original?.removeFromParent();
        original?.geometry.dispose();
        return;
      }
      const mesh=original ?? new THREE.Mesh();
      if(!original){
        mesh.name=carrierKeys[i][j];
        root.add(mesh);
        mesh.updateWorldMatrix(true,false);
      }
      install(mesh,sections,i===1);
    });
  }
}


type ColumnFit=Pick<FrontFit,"version"|"columnPr">;
const columnBody="tripo_part_0_4036",columnLock="tripo_part_2_4036",columnMotor="tripo_part_4_4036";
const powerScrew="Column981__screw",lockScrew="Column981__lockScrew",frameNuts="Column981__frameNuts";
const lever="Column981__handle",leverBolt="Column981__handleBolt";

export function columnVisible(name:string,{version,columnPr:pr}:ColumnFit){
  const spy=version==="spyder";
  if(name===frameNuts)return !spy;
  if(name===columnLock||name===lockScrew)return pr==="655"||!spy&&pr==="656";
  if(name===columnMotor||name===powerScrew)return !spy&&(pr==="648"||pr==="656");
  if(name===lever||name===leverBolt)return spy||pr==="647"||pr==="655";
  return true;
}

export function columnPart(target:string,fit:ColumnFit,sku?:string){
  const spy=fit.version==="spyder",pr=fit.columnPr;
  const row=(pos:number,name:string,oem:string,alternate="",seed=oem)=>{
    if(sku&&sku!=="981-"+seed.replaceAll(".",""))return;
    return {target,name,oem,alternate,pos:"403-006 · "+pos,successor:null,eur:undefined};
  };
  switch(target){
    case columnBody:{
      const suffix=spy?{647:"24",655:"06",648:null,656:null}:{647:"23",648:"32",655:"05",656:"14"};
      const code=pr&&suffix[pr];
      const note=code?(spy||pr==="655"?"订货需核对底盘号":""):
        Object.entries(suffix).filter(([,v])=>v).map(([key,v])=>key+"：991.347.015."+v).join("；");
      return row(1,code?"转向柱 · PR "+pr:"转向柱 · 待选配置",code?"991.347.015."+code:"",note,"991.347.015.23");
    }
    case columnLock:return row(spy?2:3,"转向锁控制单元","7PP.905.852.C");
    case frameNuts:return spy?undefined:row(5,"转向柱固定架螺母","N.104.355.01","M8 · 目录 4 件，显示 3 件；另一处与仪表板模型重叠");
    case lockScrew:return row(spy?3:4,"转向锁控制单元固定螺钉",spy||pr==="656"?"8E0.035.413":"",
      !spy&&pr==="655"?"M5 · 该配置件号待核对":"M5×10");
    case powerScrew:return row(4,"电动调节控制单元固定螺栓","8E0.035.413","M5×10");
    case columnMotor:return row(2,"转向柱电动调节控制单元","4H0.907.705.K");
    case lever:return row(spy?8:9,"转向柱调节手柄","970.347.175.00","1E0 黑色");
    case leverBolt:return row(spy?9:10,"调节手柄固定螺栓",spy?"N.104.857.03":"N.104.066.02",spy?"M5×12":"M5×8");
  }
}

function columnScrew(x:number,z:number){
  const cap=outline(Array.from({length:18},(_,i):Point=>{
    const r=i%3===0?1.9:1.4;
    return [r*Math.cos(tau*i/18),r*Math.sin(tau*i/18)];
  }),.12);
  const head=new THREE.Shape().absarc(0,0,4.4,0,tau,false);
  head.holes.push(cap);
  return [axisTube([x,49.8,z],[x,51,z],[[-10,0],[-10,2.2],[-9.7,2.45],[0,2.45],[0,4.65],[.9,4.65],[.9,0]]),
    cast(head,2.6,.14,10).rotateX(-Math.PI/2).translate(x,52,z)];
}

function powerHousing(){
  const x=362.5,z=40;
  const block=(x0:number,x1:number,z0:number,z1:number,y0:number,y1:number,r=1.4)=>
    deck([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],(y0+y1)/2,y1-y0,[],r,Math.min(.55,(y1-y0)/4));
  const base=[
    block(355,409,-37,30,35,51),block(355,386,-37,30,50,61),
    block(355.4,408.6,-36.6,29.6,34.5,36),
    deck([[356,28],[370,28],[370,46],[356,46]],47.3,5,[[x,z,2.8]],2,.35),
    block(361,366,-42,-35,34.55,39),block(360,367,-43,-41,34.55,36.5)
  ];
  const insert=[
    block(358,382,-3,24,60.6,62),block(358,359.6,-3,24,61,71),
    block(380.4,382,-3,24,61,71),block(359,381,22.5,24,61,71),
    block(359,367,-3,-1.5,61,71),block(373,381,-3,-1.5,61,71),
    block(366,367,-3,22.5,61,68),block(373,374,-3,2,61,68),
    block(357,359,6,15,62,65),block(381,383,6,15,62,65),
    block(388,407,-35,28,50.9,51.35,.7)
  ];
  return {housing:[base,insert],screw:[columnScrew(x,z)]};
}

function lockHousing(){
  const plate=(x:number,z:number,w:number,l:number,y:number,h:number,r:number)=>
    deck([[x,z],[x+w,z],[x+w,z+l],[x,z+l]],y+h/2,h,[],r,Math.min(.55,h/5));
  const ear=outline([[297,30],[315,30],[315,52],[311,56],[301,56],[297,52]],2);
  ear.holes.push(hole(306,47,3.15));
  const base=[
    plate(276,-68,73,98,34.8,29,6),plate(281,-67,63,91,63.8,12,5),
    plate(286,-61,51,79,75.8,1.2,3),plate(291,-40,44,58,17,17.8,4),
    plate(275,-69,75,100,60,1.8,7),plate(268,-53,8,38,39,17,3),
    ...[277,345].flatMap(x=>[-53,-39,-25].map(z=>plate(x-3,z,9,2,44,14,.8))),
    cast(ear,7.19,.3,16).rotateX(Math.PI/2).translate(0,46.205,0),
    ...[298,312].map(x=>plate(x,30,2,9,49.8,8,1)),
    ...[278,339].map(x=>plate(x,-70,7,3,40,17,1))
  ];
  const port=outline([[323,28],[347,28],[347,48],[343,52],[323,52]],2);
  port.holes.push(outline([[325,30],[345,30],[345,47],[342,50],[325,50]],1));
  const socket=[plate(321,30,27,22,45.5,17,2),plate(322,25,26,27,62.5,4,2),
    cast(port,15,.35,8).rotateX(Math.PI/2).translate(0,74,0),plate(328,50,12,4,70,5,1)];
  socket.push(plate(327,32,16,5,66.5,8,.7),plate(327,42,16,5,66.5,8,.7));
  return {housing:[base,socket],screw:[columnScrew(306,47)]};
}

function columnNuts(){
  const sites=[[383.01,21.677,-97.24,.025,-.034],
    [239.75,12.74,63.45,.004,-.007],[397.62,16.94,50.8,.042,-.032]];
  const hex=outline(Array.from({length:6},(_,i):Point=>[-7.5*Math.sin(tau*i/6),7.5*Math.cos(tau*i/6)]),.5);
  hex.holes.push(hole(0,0,4.65));
  return sites.map(([x,y,z,dx,dz])=>{
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx,-1,dz).normalize());
    return cast(hex,6.6,.45,10).rotateX(-Math.PI/2).translate(0,3.3,0).applyQuaternion(q).translate(x,y,z);
  });
}

function fitColumnControls(root:THREE.Object3D){
  const motor=root.getObjectByName(columnMotor),lock=root.getObjectByName(columnLock);
  const mount=(part:THREE.Mesh|string,sections:Geo[][],colors=[0x989da0])=>{
    const mesh=typeof part==="string"?new THREE.Mesh():part;
    if(typeof part==="string"){
      mesh.name=part;
      root.add(mesh);
      mesh.updateWorldMatrix(true,false);
    }
    for(const group of sections)for(const g of group)g.rotateX(THREE.MathUtils.degToRad(28)).translate(0,535,450);
    install(mesh,sections,false);
    mesh.userData.serviceColors=colors;
  };
  const body=root.getObjectByName(columnBody);
  if(body instanceof THREE.Mesh&&body.geometry.attributes.position.count===17368&&!root.getObjectByName(frameNuts)){
    const housing=body.geometry.clone();
    removeOpposingFolds(housing,.088,.09);
    body.geometry=housing;
    mount(frameNuts,[columnNuts()]);
  }
  if(motor instanceof THREE.Mesh&&motor.geometry.attributes.position.count===2014&&!root.getObjectByName(powerScrew)){
    const parts=powerHousing();
    mount(motor,parts.housing,[0x3f4144,0x1b1c1e]);
    mount(powerScrew,parts.screw);
  }
  if(lock instanceof THREE.Mesh&&lock.geometry.attributes.position.count===4054&&!root.getObjectByName(lockScrew)){
    const parts=lockHousing();
    mount(lock,parts.housing,[0x40464a,0x242628]);
    mount(lockScrew,parts.screw);
  }
}

function columnHandle(root:THREE.Object3D){
  const body=root.getObjectByName(columnBody);
  if(!(body instanceof THREE.Mesh)||body.geometry.attributes.position.count!==17368)return;
  const add=(name:string,color:number)=>{
    const mesh=new THREE.Mesh();
    mesh.name=name;
    mesh.userData.serviceColors=[color];
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    return mesh;
  };
  const x=415.5,y=446,z=504,seat=12.4;
  const sleeve=(profile:Point[])=>axisTube([x,y,z],[x+1,y,z],profile);
  const tab=outline([[-8,-9],[7,-13],[23,-14],[41,-23],[48,-17],[45,-3],[28,8],[8,13],[-8,10]],7);
  tab.holes.push(hole(0,0,6.6));
  const grip=cast(tab,9,1.4,10).rotateY(Math.PI/2).translate(x+4.5,y,z);
  const rim=outline([[18,8],[27,8],[45,-3],[48,-17],[41,-23],[32,-18],[31,-9],[18,-3]],5);
  const handle=add(lever,0x242529);
  install(handle,[[grip,cast(rim,25,2,8).rotateY(Math.PI/2).translate(x+1,y,z),
    sleeve([[-10,10.5],[-10,13],[-7,14],[6,14],[9,12],[10,8.5],[seat+3,7],[seat+4,6],
      [seat+4,5.3],[seat,5.3],[seat,2.7],[.35,2.7],[.35,4.1],[-2,6.5],[-5.5,7.65],[-8,10]])]],false);
  const bolt=add(leverBolt,0x989da0),basis=bolt.matrixWorld.clone();
  const hex=Array.from({length:6},(_,i):Point=>[2*Math.cos(i*Math.PI/3),2*Math.sin(i*Math.PI/3)]);
  const head=outline(Array.from({length:24},(_,i):Point=>[4.8*Math.cos(i*Math.PI/12),4.8*Math.sin(i*Math.PI/12)]),.2);
  head.holes.push(outline(hex,.1));
  let length=0;
  return (fit:BrakeFit)=>{
    const size=fit.version==="spyder"?12:8;
    if(size===length)return;
    install(bolt,[[solidEnds(sleeve([[seat-size,0],[seat-size,2.45],[seat,2.45],
      [seat,4.8],[seat+1,4.8],[seat+1,0]]),[1,0,0]),
      cast(head,2.5,.25).rotateY(Math.PI/2).translate(x+seat+2.25,y,z)]],false,basis);
    length=size;
  };
}

const steeringHarness="Axle981__steeringHarness";
const steeringNodes=[
  "tripo_part_0_403","tripo_part_1_4036","tripo_part_3_4036","Axle981__shaftBolts",
  ...["L","R"].flatMap((side,i)=>[
    ...["1","2","3"].map(id=>"tripo_part_"+id+"_403"+(i?"_R":"")),
    ...["rackClip","rodClip","tieNut"].map(k=>"Axle981__"+k+side),
    i?"Axle981__rackBoltR":"tripo_part_8_403","Axle981__jointNut"+side
  ])
];

export function steeringPart(target:string,version:FrontFit["version"],sku?:string){
  if(target===steeringHarness){
    const spy=version==="spyder",oem=spy?"991.612.830.03":"991.612.830.02";
    if(sku&&sku!=="981-"+oem.replaceAll(".",""))return;
    return {target,name:"转向线束 · 左舵（转向器端）",pos:"902-011 · "+(spy?2:5),oem,
      successor:null,alternate:"PR 098 · 电源和车辆信号接头，车身侧走线待核对",eur:undefined};
  }
  const i=steeringNodes.indexOf(target);
  if(i<0)return;
  const seed=["981-99134700518KPL","981-99134702303","981-99134703700",undefined,
    "981-99134719101","981-99134713101","981-99134732200"][i];
  if(sku!==seed)return;
  const spy=version==="spyder",shaft=i>0&&i<4;
  const row=(label:string,pos:number,oem:string,alternate="")=>({
    target,name:label+(i<4?"":i<12?" · 左":" · 右"),pos:(shaft?"403-006":"403-000")+" · "+pos,
    oem,successor:null,alternate,eur:undefined
  });
  if(i===0)return row("电动转向器总成 · 左舵",1,spy?"991.347.005.69":"991.347.005.78");
  if(i===1)return row("转向中间轴 · 左舵",spy?5:6,"991.347.023.03");
  if(i===2)return row("转向中间轴防尘罩",spy?7:8,spy?"991.347.037.02":"991.347.037.00",spy?"另列 992.419.523.B，按车核对":"");
  if(i===3)return row("中间轴夹紧螺栓（2 件）",spy?6:7,"WHT.004.955.A");
  switch((i-4)%8){
    case 0:return row("转向横拉杆防尘罩",2,"991.347.191.01");
    case 1:return row("转向横拉杆外球头",spy?7:8,"991.347.131.00");
    case 2:return row("转向横拉杆",spy?5:6,"991.347.322.00");
    case 3:return row("防尘罩内夹紧环",3,"991.347.293.01");
    case 4:return row("防尘罩外夹紧环",spy?4:5,"991.347.375.01");
    case 5:return row("横拉杆调节螺母",spy?6:7,"999.034.037.01");
    case 6:return row("转向器固定螺栓",spy?8:9,"999.072.836.01");
    case 7:return row("转向球头锁紧螺母",spy?9:10,"999.084.449.09");
  }
}

const rackY=182,rackZ=1327;
function rackProfile(path:Point[],y=rackY,z=rackZ){
  return collarX(0,path).translate(0,y-axisY,z-axisZ);
}

export function axisTube(a:Bore,b:Bore,profile:Point[]){
  const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
  return rackProfile(profile,0,0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),v)).translate(...a);
}

const rackSignal:Bore=[40,148,1404],rackPower:Bore=[42,170,1421];

function connectorProfile([x,y,z]:Bore,profile:[number,number,number][]){
  return castingRib(profile.map(([dx,h,w])=>[-z,y,x+dx,w,h])).rotateY(Math.PI/2);
}

function steeringLeads(){
  const plug=(seat:Bore,h:number,w:number)=>connectorProfile(seat,[
    [0,h-1,w-1],[1,h,w],[3,h,w],[3.5,h-.55,w-.55],[5,h-.55,w-.55],
    [5.5,h,w],[11,h,w],[13,h-1.2,w-1.2],[16,h-1.2,w-1.2],[17,h-2,w-2]
  ]);
  const lock=([x,y,z]:Bore,h:number)=>deck([[x+3,z-2],[x+12,z-2],[x+14,z],[x+12,z+2],[x+3,z+2]],y+h+.7,1.4,[],.7,.25);
  const tail=([x,y,z]:Bore,offset:number,r:number,endY:number,endZ:number)=>{
    const a=y+offset;
    return castingRib([
      [-z,a,x+17,r+1,r+1],[-z,a,x+20,r+1,r+1],[-z,a,x+21,r,r],
      [-z,a,x+22,r+.6,r+.6],[-z,a,x+23,r+.6,r+.6],[-z,a,x+24,r,r],
      [-z,a,x+29,r,r],[-z,a,x+34,r,r],
      [-(z*.7+endZ*.3),a*.7+endY*.3,88,r,r],
      [-endZ,endY,104,r,r],[-endZ,endY,112,r,r]
    ]).rotateY(Math.PI/2);
  };
  return [
    [plug(rackPower,10,7),plug(rackSignal,6,8),lock(rackPower,10),lock(rackSignal,6)],
    [tail(rackPower,4,2.75,172,1417),tail(rackPower,-4,2.75,165,1417),tail(rackSignal,0,3.1,168,1410)],
    [connectorProfile([112,168.5,1414.5],[[0,7,7.8],[.7,7.4,8.1],[5,7.4,8.1],[7,7.1,7.9],[12,7.1,7.9]])]
  ];
}

function rackHousing(){
  const motor=(profile:Point[])=>collarX(0,profile,false).translate(0,168-axisY,1408-axisZ);
  const metal=[
    rackProfile([[-280,27],[-277,30],[-258,30],[-256,34],[-232,34],[-221,43],[-167,43],[-161,32],[-140,28],
      [132,28],[157,35],[169,39],[223,39],[231,32],[254,32],[256,30],[277,30],[280,27],[280,17],[-280,17]]),
    motor([[12,2],[12,1],[-213,1],[-213,30],[-206,43],[-176,43],[-171,39],[-167,45],[-160,45],[-157,41],[-32,41],
      [-30,44],[-23,44],[-20,41],[5,41],[12,35]]),
    plateX(-194,34,[[-15,41],[-99,42],[-125,20],[-124,-40],[-86,-58],[4,-40],[21,7]],[],16)
      .translate(0,rackY-axisY,rackZ-axisZ),
    between([187,182,1358],[187,182,1373],26,23),
    between([191,182,1327],[247,205,1237],36,25),
    between([230,198,1265],[237,201,1254],37),
    axisTube([263,212,1212],[298,225,1158],[[-43,23],[-29,17],[-23,16],[0,16],[0,.1],[-43,.1]]),
    between([184,207,1327],[214,226,1278],6,8)
  ];
  const dark=[
    connectorProfile(rackSignal,[[-18,6,8],[-17,7,9],[-4,7,9],[-3,7.5,9.5],[-1,7.5,9.5],[0,7,9]]),
    motor([[12,35],[17,35],[22,31],[22,2],[12,2]]),
    deck([[19,1383],[47,1383],[47,1403],[19,1403]],170,23,[],4,1),
    deck([[19,1410],[41,1410],[41,1432],[19,1432]],170,27,[],4,1)
  ];
  const steel=[between([187,182,1373],[187,182,1379],14),between([24,173,1395],[150,179,1353],4)];
  for(const s of [-1,1]){
    const x=rackSeat[0]*s,z=rackSeat[1];
    const web=outline([[z+10,98],[1226,98],[1314,144],[1328,146],[1328,173],
      [1290,175],[1249,133],[1222,111],[1192,111],[z+10,118]],9);
    web.holes.push(outline([[1248,115],[1296,141],[1301,157],[1284,150]],5));
    metal.push(bush(x,95,z,16,5.4,9),between([x,99.5,z],[x,119,z],16,13),
      cast(web,12,1.5).rotateY(-Math.PI/2).translate(x,0,0),
      deck([[x-13,z+10],[x+13,z+10],[x+10,1231],[x-10,1231]],101,9,[],4,1),
      between([x,102,1228],[x-16*s,148,1321],6,11),
      between([x,109,1226],[x,172,1310],4,8),
      ringX(251*s,5,34,30).translate(0,rackY-axisY,rackZ-axisZ),
      between([-214,182+s*30,1366],[-145,182+s*30,1366],7),
      between([-136,182+s*18,1348],[144,182+s*18,1348],3));
    steel.push(between([s*251,182,1327],[s*286,182,1327],14));
    for(const t of [-1,1]){
      metal.push(between([-206,168+s*30,1408+t*29],[-157,168+s*30,1408+t*29],6));
      steel.push(between([-213,168+s*30,1408+t*29],[-206,168+s*30,1408+t*29],5));
    }
  }
  for(let i=0;i<6;i++)metal.push(ringX(-18+i*5,2,43,38).translate(0,168-axisY,1408-axisZ));
  return [metal,dark,steel];
}

function tieHardware(){
  const path:Point[]=[[258,30.2],[258,33],[274,33],[276,35],[282,35]];
  for(let i=0;i<13;i++){
    const x=282+i*12,r=34-i*.68;
    path.push([x+3,r-7],[x+8,r],[x+10,r]);
  }
  path.push([444,13],[456,13],[456,9.2],[443,9.2],[434,16],[292,21],[281,24],[281,30.2]);
  const boot=rackProfile(path);
  const rod=[
    rackProfile([[286,12],[286,16],[292,18],[309,18],[316,14],[319,10],[319,2],[286,2]]),
    ...joinShaftSections(between([317,182,1327],[328,182,1327],11,9),
      between([328,182,1327],[459,182,1327],9)),
    between([459,182,1327],[490,182,1327],7)
  ];
  const vertical=(p:Point[])=>axisTube([661,0,1327],[661,1,1327],p);
  const end=[
    between([490,182,1327],[518,182,1327],14),between([518,182,1327],[546,179,1327],14,11),
    between([546,179,1327],[641,151,1327],11,13),between([541,187,1327],[642,159,1327],3,5),
    between([635,153,1327],[658,149,1327],13,14),
    vertical([[135,13],[138,20],[154,22],[157,20],[159,17],[159,1],[135,1]])
  ];
  const rubber=[vertical([[159,16],[161,19],[165,20],[169,19],[177,14],[179,16],[181,16],[182,13],[182,9],[159,9]])];
  const pin=[between([661,157,1327],[661,182,1327],8.8),between([661,182,1327],[661,185,1327],18),
    between([661,tieTaper.base,1327],[661,tieTaper.top,1327],tieTaper.lower,tieTaper.upper),
    between([661,tieTaper.top,1327],[661,235,1327],6)];
  const clip=(x:number,r:number,w:number)=>[rackProfile([[x-w/2,r+.05],[x-w/2,r+1.5],[x+w/2,r+1.5],[x+w/2,r+.05]]),
    deck([[x-w/2,1323],[x+w/2,1323],[x+w/2,1331],[x-w/2,1331]],182+r+2.4,4,[],1,.4)];
  const hex=(r:number,h:number)=>new THREE.CylinderGeometry(r,r,h,6);
  const lock=(r:number,holeRadius:number)=>{
    const hexagon=outline(Array.from({length:6},(_,i)=>[r*Math.cos(i*tau/6),r*Math.sin(i*tau/6)]),1);
    hexagon.holes.push(hole(0,0,holeRadius+.5));
    return cast(hexagon,11,.5,12);
  };
  const adjust=lock(12.7,7.2).rotateY(Math.PI/2).translate(484.5,182,1327);
  const [x,z]=rackSeat;
  const bolt=[hex(9.5,7).translate(x,34,z),between([x,37.5,z],[x,39.5,z],12),
    between([x,39.5,z],[x,99.5,z],5)];
  const nut=[bush(661,218.5,1327,16.4,6.2,3),lock(11.7,6.2).rotateX(Math.PI/2).translate(661,225.5,1327)];
  return [[[boot]],[end,rubber,pin],[rod],[clip(266,33,8)],[clip(450,13,6)],[[adjust]],[bolt],[nut]];
}

function intermediateShaft(){
  const lower=new THREE.Vector3(298,225,1158),upper=new THREE.Vector3(339.20704,348.8986,767.54646);
  const run=upper.clone().sub(lower),length=run.length();
  const metal:Geo[]=[],steel:Geo[]=[],bolts:Geo[]=[];
  const tube=(a:number,b:number,r:number,t=r)=>between([0,0,a],[0,0,b],r,t);
  const orientation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),run.clone().normalize());
  const main=(g:Geo)=>g.applyQuaternion(orientation).translate(...lower.toArray());
  steel.push(main(tube(25,148,12)),main(tube(148,159,13,10)),main(tube(159,length-66,9)));
  metal.push(main(tube(28,33,14)),main(tube(143,150,13.6)),main(tube(length-66,length-25,11)));
  const drilled=(edges:Point[],y:number,depth:number,x:number,z:number,r:number)=>{
    const shape=outline(edges,2);
    shape.holes.push(hole(x,z,r+.4));
    return cast(shape,depth,.4,16).rotateX(Math.PI/2).translate(0,y,0);
  };
  for(const top of [false,true]){
    const joint=top?upper:lower;
    const outside=(top?new THREE.Vector3(340,360,739):new THREE.Vector3(263,212,1212)).sub(joint);
    const len=outside.length()+(top ? .7534 : 0);
    const inward=run.clone().normalize().multiplyScalar(top?-1:1);
    const normal=new THREE.Vector3().crossVectors(outside,inward).normalize();
    if(normal.y<0)normal.negate();
    const frame=(z:THREE.Vector3)=>{
      const x=new THREE.Vector3().crossVectors(normal,z);
      const basis=new THREE.Matrix4().makeBasis(x,normal,z).setPosition(joint);
      return (g:Geo)=>g.applyMatrix4(basis);
    };
    const into=frame(outside.normalize()),out=frame(inward);
    const pitch=top?10.5:12;
    const ear=(sign:number,neck=false)=>{
      const sides:Point[]=neck?[[7.8,0],[7,4],[4.7,6.7],[4.3,10],[6,20],[-6,20],[-4.3,10],[-4.7,6.7],[-7,4],[-7.8,0]]:
        [[9,0],[7,20],[-7,20],[-9,0]];
      const g=drilled([[-7,-7],[0,-10],[7,-7],...sides],sign*pitch,5,0,0,6.05);
      if(neck){
        const p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const t=ease(p.getZ(i),6,12);
          p.setY(i,p.getY(i)-sign*5*t);
          p.setX(i,p.getX(i)*(1-.36*t));
        }
        g.computeVertexNormals();
      }
      return g;
    };
    for(const sign of [-1,1]){
      metal.push(into(ear(sign)),out(ear(sign,top).rotateZ(Math.PI/2)));
      const cup=()=>bush(0,sign*pitch,0,6,4.6,6.5);
      steel.push(into(cup()),out(cup().rotateZ(Math.PI/2)));
    }
    const span=pitch+3;
    steel.push(into(between([0,-span,0],[0,span,0],4.5)),out(between([-span,0,0],[span,0,0],4.5)),
      out(new THREE.SphereGeometry(6,16,10)));
    metal.push(out(tube(16,25,top?9.15:14,top?10.5:12)),into(tube(16,18,14,13)));
    const clamp=new THREE.Shape();
    clamp.absarc(0,0,12.5,.065,tau-.065,false);
    clamp.absarc(0,0,7.6,tau-.12,.12,true);
    clamp.closePath();
    metal.push(into(cast(clamp,len-18,.35,20).translate(0,0,(len+18)/2)));
    if(top)steel.push(into(solidEnds(axisTube([0,0,0],[0,0,1],[
      [18,0],[18,6.75],[18.45,7.16],[len-.55,7.16],[len,6.61],[len,6.2],[len,0]
    ]),[0,0,1])));
    const z=top?24:37;
    for(const sign of [-1,1]){
      const land=drilled([[7,z-6],[19,z-6],[25,z-3],[25,z+3],[19,z+6],[7,z+6]],
        sign*7,12,18,z,4.3);
      metal.push(into(land));
    }
    const head=new THREE.Shape().absarc(0,0,6.1,0,tau,false);
    head.holes.push(outline(Array.from({length:6},(_,i)=>[3.6*Math.cos(i*tau/6),3.6*Math.sin(i*tau/6)]),.2));
    bolts.push(into(between([18,-17,z],[18,13,z],4)),
      into(between([18,13,z],[18,15,z],6.5)),into(cast(head,6,.3,12).rotateX(-Math.PI/2).translate(18,18,z)));
  }
  const boot:Point[]=[[205.47,18],[205.47,22.3],[205.75,22.8],[206.25,23],[207.5,23],
    [208,22.7],[208.4,22],[208.5,19.8],[209.2,19.2],[211,19.2],[211.4,18.7],[211.6,17.4],
    [212.3,16.9],[220.8,14.6],[222.4,13.5]];
  for(let i=223;i<239;i+=4)boot.push([i,13.5],[i+.8,16.6],[i+1.3,17.2],[i+2,17.4],
    [i+2.7,17.2],[i+3.2,16.6],[i+3.9,13.6]);
  boot.push([239.5,12.8],[240.3,12.5],[248.9,12.5],[249.4,13],[249.6,14.8],[250.6,14.8],
    [251,14.4],[251,9.6],[250.5,9.06],[248,9.06],[247.3,10.5],[240,10.5],[238,12]);
  for(let i=237;i>=225;i-=4)boot.push([i+.65,15.3],[i,16],[i-.65,15.3],[i-1.4,12.4],[i-2.6,12.4]);
  boot.push([220,13],[212,15.3],[208,17.1]);
  const seal=axisTube(upper.toArray(),lower.toArray(),boot);
  const axis=run.clone().normalize().negate();
  const across=new THREE.Vector3(axis.z,0,-axis.x).normalize();
  const rise=new THREE.Vector3().crossVectors(axis,across);
  const p=seal.getAttribute("position"),v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).sub(upper);
    const x=v.dot(across),y=v.dot(rise);
    const shift=Math.max(.2749*y-.0893*x-.014,.2782*y-.09036*x)*(1-ease(v.dot(axis),209,223));
    v.addScaledVector(axis,shift).add(upper);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  seal.computeVertexNormals();
  return [[metal,[main(tube(151,158,13.2))],steel],[[seal]],[bolts]];
}

function fitSteering(root:THREE.Object3D){
  const counts=[14479,4504,2584,0,2627,2512,990,0,0,0,1089];
  const meshes=[...steeringNodes,steeringHarness].map(k=>root.getObjectByName(k));
  if(!meshes.every((m,i)=>counts[i]?m instanceof THREE.Mesh&&m.geometry.attributes.position.count===counts[i]:!m))return;
  const tie=tieHardware();
  const parts=[rackHousing(),...intermediateShaft(),...tie,...tie,steeringLeads()];
  for(const [i,sections] of parts.entries()){
    const mesh=(meshes[i] as THREE.Mesh|undefined) ?? new THREE.Mesh();
    if(!meshes[i]){
      mesh.name=steeringNodes[i]??steeringHarness;
      root.add(mesh);
      mesh.updateWorldMatrix(true,false);
    }
    install(mesh,sections,i>=12&&i<steeringNodes.length);
    if(i===2||i===4||i===12)mesh.userData.frontAxle="guide";
  }
}

type StrutFit=Pick<FrontFit,"version"|"pasm">;
const strutKeys=["tripo_part_0_4205",...["L","R"].flatMap((side,i)=>[
  ...["0_402","1_402","2_402","3_402","5_402","6","7","8","9"].map(n=>"tripo_part_"+n+(i?"_R":"")),
  ...["washer","insert","shaftNut","topNuts"].map(n=>"Axle981__"+n+side),
  i?"Axle981__bushingR":"tripo_part_2_4205",i?"Axle981__strapR":"tripo_part_3_4205",
  i?"tripo_part_1_4205":"tripo_part_1_R_4205",
  ...["strapBolts","strapNuts","linkUpper","linkLower"].map(n=>"Axle981__"+n+side)
])];
const strutSeeds=["98134304508","98134353112","99134350902","99134350103","99134351101",
  "99134351300","99134352502","99134301502","98133105302"];

export function strutPart(target:string,fit:StrutFit,sku?:string){
  const i=strutKeys.indexOf(target);
  if(i<0)return;
  const right=i>20,n=i?(i-1)%20+1:0,spy=fit.version==="spyder";
  const seed=!n?"99134370511":n===16?(right?"9P1411318":"9P1411317A"):
    !right && n===14?"99134379207":!right && n===15?"9P1411063A":strutSeeds[n-1];
  if(sku!==(seed?"981-"+seed:undefined))return;
  const tune=(standard:string,active:string,sport:string)=>spy?sport:fit.pasm?active:standard;
  const pr=tune("029","475","X73");
  const loadNote="图示为蓝色单标，配补偿环。实车负载组以弹簧单标为准。";
  const row=(pos:number|string,name:string,oem:string,alternate="")=>({
    target,name:name+(n?(right?" · 右":" · 左"):""),pos:(n&&n<14?"402-000":"402-005")+" · "+pos,
    oem,successor:null,alternate,eur:undefined
  });
  switch(n){
    case 0:return row(1,"前稳定杆 · "+pr,"991.343.705."+tune("11","15","14"));
    case 1:return row(1,"前减振器 · "+pr,"981.343."+tune("041.11","045.08","980.04"));
    case 2:return row(10,"前螺旋弹簧 · "+pr+"（成对供应）","981.343."+tune("531.13","531.12","980.06"),loadNote);
    case 3:return row(spy?9:7,"前减振器防尘罩","991.343.509.02");
    case 4:return row(spy?5:4,"前支柱推力轴承","991.343.501.03");
    case 5:return row(spy?7:13,"前弹簧上垫板","991.343.511.01");
    case 6:return row(spy?6:5,"前弹簧补偿环（按弹簧标记选用）","991.343.513.00",loadNote);
    case 7:return row(spy?12:9,"前弹簧下支撑","991.343.525.02");
    case 8:return row(spy?4:3,"前减振器顶座","991.343.015.02");
    case 9:return row(spy?8:6,"前辅助弹簧（缓冲块） · "+pr,"991.343.301."+tune("04","03","05"));
    case 10:return row(spy?11:8,"前减振器止动垫圈","991.343.561.01");
    case 11:return row(spy?3:"–","前支柱顶座插入件","991.343.125.00");
    case 12:return row(2,"前支柱活塞杆螺母","999.084.133.01");
    case 13:return row(spy?13:"–","前顶座螺母（3 件）","999.084.447.01","另列 PAF.003.923，按车核对");
    case 14:return row(2,"前稳定杆支撑座 · "+pr,"991.343.792."+tune("07","08","13"));
    case 15:return row(spy?8:9,"前稳定杆卡圈","991.343.777.00");
    case 16:return row(5,"前稳定杆连接杆",right?"991.343.070.02":"991.343.069.02");
    case 17:return row(3,"稳定杆卡圈螺栓（2 件）","999.072.836.01");
    case 18:return row(4,"稳定杆卡圈螺母（2 件）","900.380.008.01");
    case 19:return row(spy?6:7,"前连杆上端锁紧螺母","999.084.445.01");
    case 20:return row(spy?7:8,"前连杆下端螺母","999.084.123.09");
  }
}

function flangeNut(r:number,bore:number,h:number){
  const hex=outline(Array.from({length:6},(_,k)=>[r*Math.cos(k*tau/6),r*Math.sin(k*tau/6)]),.8);
  hex.holes.push(hole(0,0,bore+.85));
  const lip=axisTube([0,0,0],[0,1,0],[[0,bore+.2],[0,r+1.3],[.45,r+1.6],[1.6,r+1.6],[2,r+1.2],[2,bore+.2]]);
  return [cast(hex,h-2,.45,6).rotateX(-Math.PI/2).translate(0,1+h/2,0),lip];
}

function frontCoil(right:boolean){
  const points:THREE.Vector3[]=[];
  const count=288;
  for(let i=0;i<=count;i++){
    const t=i/count,angle=(right?-1:1)*(5.5*t*tau+.44);
    const end=Math.min(t,1-t),r=35.1-.35*ease(end,0,.22);
    const y=475.55+112.9*t-6.9*Math.sin(t*tau);
    points.push(new THREE.Vector3(r*Math.cos(angle),y,r*Math.sin(angle)));
  }
  const path=new THREE.CatmullRomCurve3(points);
  const coil=new THREE.TubeGeometry(path,count,5.8,12);
  const idx=coil.getIndex()!,p=coil.attributes.position;
  const section=(a:number,b:number)=>new THREE.BufferGeometry()
    .setAttribute("position",p).setAttribute("normal",coil.attributes.normal).setAttribute("uv",coil.attributes.uv)
    .setIndex(Array.from(idx.array.slice(72*a,72*b))).toNonIndexed();
  const close=(end:boolean)=>{
    const i=end?count*13:0,ring:THREE.Vector3[]=[];
    for(let j=0;j<12;j++)ring.push(new THREE.Vector3().fromBufferAttribute(p,i+j));
    const cap=new THREE.CircleGeometry(1,12);
    const pos=cap.attributes.position;
    const center=ring.reduce((a,b)=>a.add(b),new THREE.Vector3()).multiplyScalar(1/12);
    pos.setXYZ(0,center.x,center.y,center.z);
    for(let j=0;j<=12;j++){
      const q=ring[(end?12-j:j)%12];
      pos.setXYZ(j+1,q.x,q.y,q.z);
    }
    cap.computeVertexNormals();
    return cap;
  };
  for(let i=0;i<p.count;i++)p.setY(i,THREE.MathUtils.clamp(p.getY(i),472,592));
  coil.computeVertexNormals();
  const body=[section(0,60),section(64,68),section(72,165),section(169,count),close(false),close(true)];
  return [body,[section(60,64)],[section(68,72)],[section(165,169)]];
}

function strutStack(right:boolean){
  const turn=(p:Point[])=>axisTube([0,0,0],[0,1,0],p);
  const tube=(a:number,b:number,r:number,t=r)=>between([0,a,0],[0,b,0],r,t);
  const body=[
    ...joinShaftSections(tube(346,351,25,strutRadius),tube(351,418,strutRadius)),
    cast(outline([[-28,354],[-33,357],[-36,404],[-36,418],[-28,418]],2),5,.45),tube(418,423,37,35),tube(423,458,28),
    turn([[452,27],[456,32],[461,41],[464,42],[466,42],[466,23],[452,23]]),
    tube(458,506,22.7),tube(506,509,23,20)
  ];
  const gland=[bush(0,508,0,21,11.2,4),bush(0,453,0,29,26,3)];
  const piston=[tube(509,609,10),tube(609,666,7)];
  const connector=[tube(666,672,5),new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,672,0),new THREE.Vector3(-3,683,-1),new THREE.Vector3(-23,687,-3),new THREE.Vector3(-51,682,-6)
  ]),20,2.1,10),between([-51,682,-6],[-69,679,-8],5)];
  const cover:Point[]=[[479,23.1],[479,24.6],[480,25],[481,25],[482,24.5],[484,24.5],
    [485,25],[486,25],[487,24.5],[489,24.5]];
  const lining:Point[]=[];
  for(let i=0;i<15;i++){
    const y=490+i*6;
    cover.push([y,25],[y+1.8,27.8],[y+2.5,28],[y+3.2,27.8],[y+5,25]);
    lining.push([y,23.1],[y+2.5,26],[y+5,23.1]);
  }
  cover.push([580,25],[582,24.4],[584,23],[587.5,23],[588,22.5],[588,19.06],
    [581,19.06],[579,18],[577,18],[575.5,21],...lining.slice(0,-2).reverse());
  const bumper:Point[]=[[521,10.4],[521,15],[523,17]];
  for(let i=0;i<4;i++){
    const y=523+i*14;
    bumper.push([y+3,20],[y+8,20],[y+11,16],[y+14,16]);
  }
  bumper.push([581,19],[588,19],[588,10.4]);
  const bearing=[bush(0,599,0,49,28,4),bush(0,609,0,49,28,4)];
  const race=[bush(0,604,0,48,42,6),bush(0,604,0,33,28,6)];
  const balls=Array.from({length:28},(_,i)=>new THREE.SphereGeometry(3,10,6)
    .translate(37*Math.cos(i*tau/28),604,37*Math.sin(i*tau/28)));
  const upper=[turn([[592,28],[592,43],[594,45],[595,45],[595,28]])];
  const lower=[turn([[466,23],[466,40],[469,42],[472,42],[472,29],[478,27],[478,23]])];
  const insert=[turn([[588,10.3],[588,23],[594,24],[611,24],[611,16],[641,16],[641,7.4],[609,7.4],[609,10.3]])];
  const cap:Geo[]=[bush(0,615,0,56,17,8),turn([[619,17],[619,37],[626,34],[632,30],[635,29],[635,17]]),
    bush(0,638,0,30,25,6),bush(0,638,0,20,17,6)];
  for(let i=0;i<16;i++){
    const web=outline([[19,635],[30,635],[28,638],[21,641],[19,641]],.65);
    cap.push(cast(web,2.4,.28).rotateY(i*tau/16));
  }
  const nuts:Geo[]=[];
  for(let i=0;i<3;i++){
    const x=48*Math.cos(i*tau/3),z=48*Math.sin(i*tau/3);
    cap.push(tube(619,644,4).translate(x,0,z),bush(x,621,z,10,4.2,4));
    nuts.push(...flangeNut(7.4,4,9).map(g=>g.translate(x,623,z)));
  }
  const stack=[
    [body,gland,piston,connector],frontCoil(right),[[turn(cover)]],[bearing,race,balls],[upper],
    [[bush(0,596,0,44,28,2)]],[lower],[cap,[bush(0,621,0,17.6,16.25,19)]],
    [[turn(bumper)]],[[bush(0,512,0,19,10.3,4)]],[insert],[flangeNut(12.5,7,14).map(g=>g.translate(0,641,0))],[nuts]
  ];
  for(const part of stack)for(const g of part.flat())seatStrut(g);
  return stack;
}

function stabilizer(){
  const route:Bore[]=[[0,131,1209],[184,131,1209],[257,131,1209],[272,131,1209],[337,131,1209],[346,131,1209],[355,133,1209],
    [378,145,1208],[405,177,1181],[431,190,1172],[466,194,1172],[493,191,1182],
    [510,187,1202],[515,185,1226],[515,174,1238]];
  const path=[...route.slice(1).reverse().map(([x,y,z])=>new THREE.Vector3(-x,y,z)),...route.map(p=>new THREE.Vector3(...p))];
  const steps=152,sides=32,stride=sides+1;
  const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),steps,barSeat.radius,sides);
  const p=tube.attributes.position,indices=Array.from(tube.index!.array);
  for(const s of [-1,1]){
    const base=s<0?0:steps*stride;
    for(let j=0;j<=sides;j++){
      const angle=tau*(j%sides)/sides,u=Math.cos(angle),v=Math.sin(angle);
      p.setXYZ(base+j,s*(515-6*u),166.5,1238+7.5*v);
      p.setXYZ(base-s*stride+j,s*(515-8*u),178+4*v,1235+9.5*v);
      if(j>0&&j<sides-1)indices.push(base,base+j+(s>0?1:0),base+j+(s<0?1:0));
    }
  }
  tube.setIndex(indices);
  tube.computeVertexNormals();
  const normal=tube.attributes.normal;
  for(let i=0;i<=steps;i++){
    const j=i*stride,k=j+sides;
    const n=new THREE.Vector3().fromBufferAttribute(normal,j).add(new THREE.Vector3().fromBufferAttribute(normal,k)).normalize();
    normal.setXYZ(j,n.x,n.y,n.z);
    normal.setXYZ(k,n.x,n.y,n.z);
  }
  const bar:Geo[]=[tube];
  for(const s of [-1,1]){
    bar.push(ringX(s*264,8,16,12).translate(0,131-axisY,1209-axisZ),
      plateX(s*515,14,[[-7,-14],[9,-14],[14,-9],[15,24],[1,30],[-13,16],[-14,-7]],[[0,0,5.4]],6,.8)
        .translate(0,154-axisY,1238-axisZ));
  }
  return [bar];
}

function linkEnds(link:Geo){
  const p=link.attributes.position;
  const vertices=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i));
  const faces:number[]=[],pins:THREE.Vector3[]=[];
  const ends=[
    {axis:"x",cut:525,center:new THREE.Vector3(0,154,1238),seat:522,tip:494,r:5},
    {axis:"z",cut:1199,center:new THREE.Vector3(565,396,0),seat:1194.5,tip:1141,r:5.8}
  ] as const;
  const idx=link.index;
  for(let i=0;i<(idx?.count??p.count);i+=3){
    const tri=[0,1,2].map(j=>idx?idx.getX(i+j):i+j);
    const end=ends.find(({axis,cut})=>tri.some(j=>vertices[j][axis]<cut));
    if(!end){faces.push(...tri);continue}
    const {axis,cut,center,seat,tip,r}=end;
    const keep:number[]=[];
    let start:THREE.Vector3|undefined,stop:THREE.Vector3|undefined;
    for(let j=0;j<3;j++){
      const a=vertices[tri[j]],b=vertices[tri[(j+1)%3]];
      const inside=a[axis]>=cut;
      if(inside)keep.push(tri[j]);
      if(inside===(b[axis]>=cut))continue;
      const [hi,lo]=inside?[a,b]:[b,a];
      const q=hi.clone().lerp(lo,(hi[axis]-cut)/(hi[axis]-lo[axis]));
      keep.push(vertices.push(q)-1);
      if(inside)stop=q;else start=q;
    }
    if(!start||!stop)continue;
    for(let j=2;j<keep.length;j++)faces.push(keep[0],keep[j-1],keep[j]);
    const ring=(v:THREE.Vector3)=>{
      const unit=v.clone().sub(center);
      unit[axis]=0;
      unit.normalize();
      const at=(d:number,radius:number)=>{
        const q=center.clone().addScaledVector(unit,radius);
        q[axis]=d;
        return q;
      };
      return [v,at(seat+.5,r+2),at(seat,r+1.5),at(seat,r),at(tip+.5,r),at(tip,r-.5),at(tip,0)];
    };
    const a=ring(start),b=ring(stop);
    for(let j=1;j<a.length;j++){
      pins.push(a[j-1],b[j-1],a[j]);
      if(j<a.length-1)pins.push(a[j],b[j-1],b[j]);
    }
  }
  link.setIndex(faces);
  link.deleteAttribute("position");
  link.setFromPoints(vertices);
  link.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(vertices.length*2),2));
  link.deleteAttribute("normal");
  link.computeVertexNormals();
  const studs=new THREE.BufferGeometry().setFromPoints(pins);
  studs.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(pins.length*2),2));
  studs.computeVertexNormals();
  return studs;
}

function stabilizerSide(source:THREE.Mesh){
  const {x,y,z,base,radius}=barSeat;
  const r=y-base;
  const side=(shape:THREE.Shape,width:number)=>{
    const g=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false,curveSegments:32});
    return fromSide(g.translate(0,0,-width/2),x).translate(0,y-axisY,z-axisZ);
  };
  const body=new THREE.Shape();
  body.moveTo(-r,-r+3).quadraticCurveTo(-r,-r,-r+3,-r).lineTo(r-3,-r)
    .quadraticCurveTo(r,-r,r,-r+3).lineTo(r,0).absarc(0,0,r,0,Math.PI,false).closePath();
  body.holes.push(hole(0,0,radius+.02));
  const pad=[side(body,40)];
  for(const sign of [-1,1]){
    pad.push(ringX(x+sign*22,4,19,radius+.08).translate(0,y-axisY,z-axisZ));
  }
  const arch=(inner:number,outer:number,width:number,bottom:number)=>{
    const shape=new THREE.Shape();
    shape.moveTo(outer,bottom).lineTo(outer,0).absarc(0,0,outer,0,Math.PI,false)
      .lineTo(-outer,bottom).lineTo(-inner,bottom).lineTo(-inner,0)
      .absarc(0,0,inner,Math.PI,0,true).lineTo(inner,bottom).closePath();
    return side(shape,width);
  };
  const bolts:Geo[]=[],nuts:Geo[]=[],feet=[arch(r,r+4,32,-r+1),arch(r+4,r+6,14,-r+6)];
  for(const z of barSeat.feet){
    const a=z<barSeat.z?z-13:z-25,b=a+38;
    feet.push(deck([[x-16,a],[x+16,a],[x+16,b],[x-16,b]],base+2.8,5.6,[[x,z,5.5]],7,.6));
    bolts.push(new THREE.CylinderGeometry(9,9,7,6).translate(x,50.5,z),between([x,54,z],[x,114,z],4.9));
    nuts.push(...flangeNut(8.8,5,9).map(g=>g.translate(x,base+5.6,z)));
  }
  const link=refit(source,(x,y,z)=>{
    const t=THREE.MathUtils.clamp((y-128)/204,0,1);
    return [mix(548,565,t)+(x-580)*.76,154+242*t+(y-mix(96,363,t))*.75,
      mix(1238,1224,t)+(z-mix(1278,1262,t))*.69];
  });
  const pins=[linkEnds(link)];
  return [[pad],[feet],[[link],pins],[bolts],[nuts],
    [flangeNut(10.5,6,11).map(g=>g.rotateX(-Math.PI/2).translate(565,396,1155.5))],
    [flangeNut(9,5,10).map(g=>g.rotateZ(Math.PI/2).translate(508,154,1238))]];
}

function fitBodySensors(root:THREE.Object3D){
  const outer=4.9,inner=3.25,bevel=.4;
  const bore=outer+(bevel+(outer-inner)/4)*(1/Math.cos(Math.PI/32)-1);
  const foot=deck([[-10,-13],[8,-13],[12,-7],[12,12],[6,23],[-6,23],[-11,15]],3,6,[[0,15,bore]],3,bevel,16);
  const housing=deck([[-10,-12],[7,-12],[11,-8],[11,7],[-8,7],[-10,4]],12,16,[],3,.7);
  const inlet=outline([[-6,1],[6,1],[7,4],[7,9],[-7,9],[-7,4]],1.3);
  inlet.holes.push(outline([[-4,3],[4,3],[5,5],[5,7],[-5,7],[-5,5]],.7));
  const socket=cast(inlet,12,.32).rotateX(-Math.PI/2).translate(0,25,0);
  const body=[foot,housing,deck([[-8,-11],[9,-11],[9,6],[-8,6]],20,2,[],2,.25),
    socket,new THREE.BoxGeometry(7,5,2).translate(0,25,-10),
    new THREE.BoxGeometry(3,9,8).translate(10,9,-1)];
  const metal:Geo[]=[bush(0,3,15,outer,inner,6)];
  for(const x of [-2.5,0,2.5])metal.push(new THREE.BoxGeometry(.75,7,1).translate(x,24,-5));
  const screw=[between([0,-9,15],[0,6,15],3),between([0,6,15],[0,7,15],6.8),
    new THREE.CylinderGeometry(5.75,5.75,4.2,6).translate(0,9.1,15)];
  for(const g of [...metal,...body,...screw])g.translate(601,655,1256);
  for(const right of [false,true])bodySensors.forEach(([key],i)=>{
    const mesh=new THREE.Mesh();
    mesh.name="Axle981__"+key+(right?"R":"L");
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    install(mesh,i?[screw]:[metal,body],right);
    mesh.userData.axleLevel=true;
  });
}

function fitStruts(root:THREE.Object3D){
  const sideCounts=[4412,4125,5283,4723,1635,2069,1196,3574,1979,0,0,0,0];
  const counts=[14406,...sideCounts,3445,2799,4691,0,0,0,0,...sideCounts,0,0,4691,0,0,0,0];
  const meshes=strutKeys.map(k=>root.getObjectByName(k));
  if(!meshes.every((m,i)=>counts[i]?m instanceof THREE.Mesh&&m.geometry.attributes.position.count===counts[i]:!m))return;
  fitBodySensors(root);
  const links=stabilizerSide(meshes[16] as THREE.Mesh);
  const parts=[stabilizer(),...strutStack(false),...links,...strutStack(true),...links];
  for(const [i,sections] of parts.entries()){
    const mesh=(meshes[i] as THREE.Mesh|undefined) ?? new THREE.Mesh();
    if(!meshes[i]){
      mesh.name=strutKeys[i];
      root.add(mesh);
      mesh.updateWorldMatrix(true,false);
    }
    install(mesh,sections,i>20);
    const n=i>20?i-20:i;
    mesh.userData.frontAxle=n===1?"strut":n===2?"spring":n===9?"stop":[0,3,5,7,14].includes(n)?"guide":true;
  }
}

type BrakeFit=Pick<FrontFit,"version"|"blade"|"inlet"|"year">;
type BrakeSize="008"|"009"|"981SP";
const brakeKeys=["disc","caliper","pads","shield","discBolts","shieldBolts","caliperBolts","spring",
  "wear","clip","bracket","bracketBolt","pipe","hose","valve","cap","bridge","harness","retainer"];
const brakeNames=["L","R"].flatMap(s=>brakeKeys.map(key=>"Brake981__"+key+s));

const hydraulicKeys=["hydraulic","cradle","isolators","pumpMounts","pumpBolt","saddle","cradleBolt","feedL","feedR","feedClipR",
  "master8","master9","masterClip1","masterClip2","masterClip3"] as const;
type HydraulicKey=typeof hydraulicKeys[number];

function hydraulicPart(target:string,fit:BrakeFit){
  const key=hydraulicKeys.find(k=>target==="Brake981__"+k);
  if(!key)return;
  const spy=fit.version==="spyder";
  const row=(n:number,name:string,oem:string,group="605-000",alternate="")=>({
    target,name,oem,pos:group+" · "+n,alternate,successor:null,eur:undefined
  });
  switch(key){
    case "hydraulic":return row(1,"ABS 液压单元",spy?"981.355.955.25":"981.355.955.01");
    case "cradle":return row(2,"ABS 液压单元支架","991.355.033.01");
    case "isolators":return row(3,"ABS 支架缓冲块（3 件）","958.355.177.10");
    case "pumpMounts":return row(5,"ABS 支架固定螺栓（2 件）","999.073.556.01");
    case "pumpBolt":return row(6,"ABS 液压单元固定螺栓","900.378.346.01");
    case "saddle":return row(7,"ABS 液压单元上支架","991.355.135.01");
    case "cradleBolt":return row(spy?8:9,"ABS 支架凸肩螺栓","N.909.995.02");
    case "master8":case "master9":{
      const first=key==="master8";
      const [early,mid,late]=first?["991.355.311.27","991.355.311.28","991.355.311.30"]:
        ["991.355.313.26","991.355.313.27","991.355.313.29"];
      const oem=spy || fit.year>2014?late:fit.year>=2012 && fit.year<2014?early:"";
      return row(first?8:9,"制动主缸至 ABS 硬管 · 图位 "+(first?8:9),oem,"604-005",
        spy?"PR 098":"PR 098 · 至 2014-01-20："+early+"；2014-01-21 至 2014-10-20："+mid+"；自 2014-10-21："+late);
    }
    case "masterClip1":case "masterClip2":case "masterClip3":
      return row(spy?15:16,"制动主缸双管夹 · "+key.slice(-1)+"/3","999.591.897.40","604-005","8/8 mm · 由主缸向 ABS 编号");
    case "feedClipR":return row(6,"前制动硬管固定夹 · 右",spy?"95B.611.797":"999.651.409.40","604-005","目录 4 件，仅定位图示 1 件");
    case "feedL":
    case "feedR":{
      const left=key==="feedL";
      const early=left?"991.355.175.04":"991.355.176.05",late=left?"991.355.175.05":"991.355.176.06";
      const oem=spy || fit.year>2014?late:fit.year>=2012 && fit.year<2014?early:"";
      return row(left?3:4,"ABS 至前制动软管 · "+(left?"左":"右"),oem,"604-005",
        spy?"":"按生产日期核对：截至 2014-10-20 为 "+early+"，自 2014-10-21 起为 "+late);
    }
  }
}

function brakeSize(fit:BrakeFit):BrakeSize{
  if(fit.version==="spyder")return "981SP";
  return fit.blade==="008" && !(fit.version==="boxster-sport" && fit.inlet==="011")?"008":"009";
}

export function brakeVisible(target:string,fit:BrakeFit){
  if(/^RearBrake981__guide[LR]$/.test(target))return fit.version!=="spyder";
  if(!target.startsWith("Brake981__"))return true;
  const size=brakeSize(fit);
  if(target.startsWith("Brake981__bridge"))return size==="008";
  return size!=="981SP" || !/^Brake981__(valve|cap|harness)[LR]$/.test(target);
}

export function brakePart(target:string,fit:BrakeFit){
  const index=brakeNames.indexOf(target);
  if(index<0)return hydraulicPart(target,fit);
  if(!brakeVisible(target,fit))return;
  const size=brakeSize(fit),spy=size==="981SP",base=size==="008",right=index>=brakeKeys.length;
  const gts=fit.version==="boxster-sport" && fit.inlet==="011";
  const known=spy || gts || fit.blade!==null;
  const spec=spy?size:gts?"011":known?size:"规格待核";
  const row=(n:number|string,name:string,oem:string,group="602-000",alternate="")=>({
    target,name:name+(right?" · 右":" · 左"),pos:group+" · "+n,
    oem:!known && [0,1,2,6].includes(index%brakeKeys.length)?"":oem,successor:null,alternate,eur:undefined
  });
  const handed=(l:string,r:string)=>right?r:l;
  switch(index%brakeKeys.length){
    case 0:return row(1,"前制动盘 · "+spec,spy?handed("991.351.403.01","991.351.404.01"):
      (base?"981.":"997.")+handed("351.401.01","351.402.01"));
    case 1:return row(spy?3:5,"前固定制动钳 · "+spec,spy?handed("991.351.423.14","991.351.424.14"):
      base?handed("981.351.421.01","981.351.422.01"):handed("981.351.423.01","981.351.424.01"));
    case 2:return row(spy?4:6,"前制动摩擦片（全轴套件）",spy?"991.351.949.03":gts?"991.351.939.01":"981.351.939.04",
      "602-000",spy||gts?"":"另列 981.351.939.00，按车核对");
    case 3:return row(spy?10:3,"前制动盘挡板",handed("981.351.801.00","981.351.802.00"),spy?"401-005":"602-000");
    case 4:return row(2,"制动盘埋头螺栓（2 件）",spy?"N.104.560.04":"900.269.047.01");
    case 5:return row(spy?12:4,"挡板固定螺栓","999.217.116.01",spy?"401-005":"602-000");
    case 6:return row(spy?9:8,"前制动钳螺栓（2 件）",base?"999.067.050.09":"999.067.053.09");
    case 7:return row(spy?13:15,"前制动片压簧",spy?"970.351.959.01":"997.351.959.01");
    case 8:return row(spy?5:7,"前制动片磨损报警导线",spy?"991.609.181.00":"991.609.161.00");
    case 9:return row(spy?6:17,"前磨损报警导线支架","944.612.627.00");
    case 10:return row(spy?11:right?19:18,"前制动软管支架",handed("991.355.501.01","991.355.502.01"),
      spy?"401-005":"604-005",spy?"同件 602-000 · 7、604-005 · 17":"");
    case 11:return row(spy?18:20,"前软管支架螺栓",spy?"999.217.116.01":"999.217.116.09","604-005");
    case 12:return row(spy?19:right?22:21,"前轮制动硬管",handed("991.355.581.","991.355.582.")+(spy?"03":"02"),"604-005");
    case 13:return row(spy?16:17,"前制动软管","991.355.137.01","604-005",spy?"":"同图位有多种供货件，按车核对");
    case 14:return row(12,"前制动钳排气阀","997.352.919.00");
    case 15:return row(11,"前排气阀防尘帽","930.351.927.01");
    case 16:return row(10,"前制动钳连接管","997.351.961.00");
    case 17:return row(6,"前桥 ABS 线束","991.609.131.00","902-011");
    case 18:return row(spy?5:"-","前制动软管止动弹簧","997.355.331.00","604-005","轮端支架处 · 目录 6 件，前轮左右各示 1 件");
  }
}

export function brakeTube(path:Bore[],radius:number){
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p))),path.length*5,radius,10);
}

function splitFrontDiscEdges(g:Geo){
  const {position:p,normal,uv}=g.attributes,count=g.groups[0].count;
  const next=(i:number)=>i%3===2?i-2:i+1;
  const copy=(a:number,b:number)=>{
    p.setXYZ(a,p.getX(b),p.getY(b),p.getZ(b));
    uv.setXY(a,uv.getX(b),uv.getY(b));
  };
  const same=(a:number,b:number)=>p.getX(a)===p.getX(b)&&p.getY(a)===p.getY(b)&&p.getZ(a)===p.getZ(b);
  for(let i=0;i<count;i+=3){
    if(p.getY(i)!==p.getY(i+1)||p.getY(i)!==p.getY(i+2))continue;
    let mid=-1;
    for(let k=i;k<i+3;k++){
      const z=p.getZ(k);
      if((z-p.getZ(next(k)))*(z-p.getZ(next(next(k))))<0)mid=k;
    }
    if(mid<0)continue;
    const a=next(mid),b=next(a);
    for(let j=0;j<count;j++){
      if(!same(j,b)||!same(next(j),a))continue;
      const opposite=next(next(j));
      copy(b,opposite);
      copy(next(j),mid);
      for(let k=i;k<i+3;k++)normal.setXYZ(k,normal.getX(opposite),normal.getY(opposite),normal.getZ(opposite));
      break;
    }
  }
}

export function rotorGeometry(x:number,R:number,inner:number,spy:boolean,outer=28,y=axisY,z=axisZ,rear?:{profile:Point[];drills:Bore[];fins:Geo[]}){
  const shank=3,boreR=3.35,lip=6.25,flush=.1,headRadius=lip-flush,headDepth=headRadius-shank,stemLength=12-headDepth;
  const plate=(at:number,depth:number,outer:number,bore:number,bores:Bore[],countersunk=false)=>{
    const shape=new THREE.Shape();
    shape.absarc(0,0,outer,0,tau,false);
    shape.holes.push(hole(0,0,bore));
    for(const [u,v,r] of bores){
      const cut=new THREE.Path();
      const segments=r>5?20:10;
      for(let j=0;j<=segments;j++){
        const a=-j*tau/segments;
        const px=u+r*Math.cos(a),py=v+r*Math.sin(a);
        if(!j)cut.moveTo(px,py);else cut.lineTo(px,py);
      }
      shape.holes.push(cut);
    }
    if(countersunk)for(const [u,v] of discSeats)shape.holes.push(hole(u,v,boreR));
    const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:countersunk?2:1,curveSegments:countersunk?32:56});
    if(countersunk){
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const h=p.getZ(i);
        if(!h)continue;
        for(const [u,v] of discSeats){
          const a=p.getX(i)-u,b=p.getY(i)-v;
          if(Math.hypot(a,b)>boreR+.01)continue;
          if(h<depth)p.setZ(i,depth-(lip-boreR));
          else p.setXYZ(i,u+a*lip/boreR,v+b*lip/boreR,h);
        }
      }
      g.computeVertexNormals();
    }
    return fromSide(g,x+at);
  };
  const holes=wheelPattern.map((a):Bore=>[...boltCircle(a,65),7.6]);
  const fasteners:Geo[]=[],faceX=x+flangeFace+hatDepth-flush;
  const head=new THREE.Shape().absarc(0,0,headRadius,0,tau,false);
  if(spy){
    const socket=new THREE.Path();
    for(let i=0;i<6;i++){
      const [u,v]=boltCircle(i*tau/6,2.3);
      if(i)socket.lineTo(u,v);else socket.moveTo(u,v);
    }
    head.holes.push(socket.closePath());
  }else head.holes.push(hole(0,0,2.15));
  const cone=new THREE.ExtrudeGeometry(head,{depth:headDepth,bevelEnabled:false,curveSegments:32});
  const p=cone.attributes.position;
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)===0&&Math.hypot(p.getX(i),p.getY(i))>shank)
      p.setXY(i,p.getX(i)*shank/headRadius,p.getY(i)*shank/headRadius);
  }
  cone.computeVertexNormals();
  for(const [u,v] of discSeats){
    fasteners.push(discX(faceX-headDepth-stemLength/2,stemLength,shank).translate(0,v,-u),
      fromSide(cone.clone(),faceX-headDepth).translate(0,v,-u));
  }
  const hat=[plate(flangeFace,hatDepth,rear?83:88,rear?49:35,holes,true),
    collarX(x,rear?.profile??[[outer-10,87],[outer-10,100],[outer-2,100],[outer,94],[45,88],[45,83],[41,81],[outer-4,86]])];
  const drills:Bore[]=rear?.drills??[],vanes:Geo[]=rear?.fins??[];
  if(rear)for(const g of vanes)g.translate(0,axisY,axisZ);
  else for(let i=0;i<24;i++){
    for(let j=0;j<4;j++){
      const r=107+j*(R-114)/3,a=tau*i/24+j*.044;
      drills.push([r*Math.sin(a),r*Math.cos(a),2.6]);
    }
    for(let j=0;j<2;j++){
      const a=tau*(i+(j?.89:.36))/24;
      const fin=new THREE.BoxGeometry(outer-14-inner,3.1,R-102).rotateX(.17)
        .translate(x+(outer+inner)/2,0,-(R+98)/2).rotateX(a).translate(0,axisY,axisZ);
      vanes.push(fin);
    }
  }
  const skin=rear?7.5:7;
  const face=plate(inner,skin,R,rear?98.25:98,drills);
  if(!rear)splitFrontDiscEdges(face);
  const disc=[hat,vanes,[face,face.clone().translate(outer-skin-inner,0,0)]];
  if(y!==axisY||z!==axisZ){
    for(const group of [...disc,fasteners])for(const g of group)g.translate(0,y-axisY,z-axisZ);
  }
  return {disc,fasteners};
}

function brakeSector(x:number,depth:number,lo:number,hi:number,start:number,end:number,curveSegments=48){
  const shape=new THREE.Shape();
  shape.absarc(0,0,hi,start,end,false);
  shape.absarc(0,0,lo,end,start,true);
  shape.closePath();
  return fromSide(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments}),x-depth/2);
}

const shieldAngles=[1.09,2.05,4.21,5.19];

function brakeClip(radius:number,wall:number,width:number){
  const shape=new THREE.Shape();
  shape.absarc(0,0,radius+wall,.58,tau-.58,false);
  shape.absarc(0,0,radius+.3,tau-.94,.94,true);
  shape.closePath();
  return cast(shape,width,.3,16);
}

function frontAbsHarness(x:number){
  const sx=x-86,wx=x-111;
  const plug=(u:number,v:number,h:number,y:number)=>
    deck([[-u,-v],[u,-v],[u,v],[-u,v]],y,h,[],2,.45).rotateX(-.52).translate(sx,350,1208);
  const fork:Bore=[wx-6,363,1114];
  const wires=[
    brakeTube([[sx,370,1196],[sx,380,1185],[sx-2,378,1154],[sx-7,374,1132],fork],2.1),
    brakeTube([[wx,338,1126],[wx,344,1132],[wx-4,355,1125],fork],1.9),
    brakeTube([fork,[wx-17,376,1112],[wx-42,387,1108],[574,365,1091],[514,328,1085],
      [476,296,1112],[463,284,1156],[462,285,1230],[462,285,1352],[463,288,1390],[464,308,1402]],3.35)
  ];
  const plugs=[
    plug(9,6,14,10),plug(10,7,3,5),plug(6,4,6,19),plug(4,3,5,23),
    axisTube([wx,338,1115],[wx,338,1128],[[0,6.2],[2,6.2],[2,7],[4,7],[4,6.2],[8,6.2],
      [9,4.6],[10,4.6],[10,5],[11,5],[11,4],[13,3],[13,.1],[0,.1]]),
    plug(4,1.6,9,12).translate(0,3.3,6.1),
    ...[25,28,31].map(y=>plug(3.5,2.9,1.8,y)),
    between([464,304,1402],[464,314,1402],5,7),
    deck([[456,1395],[472,1395],[472,1409],[456,1409]],326,25,[],3,.6),
    deck([[455,1394],[473,1394],[473,1410],[455,1410]],333,4,[],3,.55)
  ];
  const sleeves=[between([wx-1,365,1117],[wx-10,368,1113],5.5),
    between([wx-4,355,1125],[wx-6,363,1114],3.8),
    between(fork,[wx-17,376,1112],4.8),
    between(fork,[sx-7,374,1132],3.8),
    ...[1190,1322].map(z=>bush(462,285,z,5.5,3.2,13,true))];
  return [wires,plugs,sleeves];
}

function hoseRetainer(x:number){
  const seat=plateX(x-95.75,.7,[[-8.7,-7.7],[8.7,-7.7],[8.7,7.7],[-8.7,7.7]],[[0,0,6.85]],2.2,.08);
  const lip=outline([[-96,7.74],[-97.46,8.45],[-97.46,9.3],[-95.1,11.25],[-93.1,11.5],
    [-93.02,10.83],[-94.8,10.58],[-96.86,8.99],[-96.86,8.85],[-95.48,7.74]],.26);
  const wing=cast(lip,10,.04,8);
  return [seat.translate(0,103,-154),...[wing,wing.clone().rotateX(Math.PI)].map(g=>g.translate(x,axisY+103,axisZ-154))];
}

function spyderCaliperFace(x:number){
  const rim:Point[]=[[104,0],[105,-22],[101,-44],[108,-60],[119,-72],[137,-80],[149,-78],
    [160,-60],[165,-41],[162,-21],[167,0],[162,21],[165,41],[160,60],[149,78],[137,80],
    [119,72],[108,60],[101,44],[105,22]];
  const panel:Point[]=[[116,0],[111,-39],[120,-62],[139,-67],[148,-52],[154,-28],[157,0],
    [154,28],[148,52],[139,67],[120,62],[111,39]];
  const lobes=[-1,0,1].map(i=>collarX(x,[[43.5,.1],[43.5,18+i],[44.1,20+i],[45.3,21+i],
    [46.5,20.5+i],[48,18+i],[49,14+i],[49,.1]]).translate(0,36*i,-137));
  return [plateX(x+45.35,3.7,rim,[],8,1.6),...lobes,plateX(x+48,4,panel,[],10,1.6)];
}

function spyderBrakeWindow(x:number,R:number,sign:number,shell:Geo[],clip:Geo[]){
  const place=(g:Geo,angle:number)=>g.translate(0,0,-R).rotateX(angle*sign).translate(x,axisY,axisZ);
  const cross=(path:Point[],width:number,fillet:number,edge:number)=>
    cast(outline(path,fillet),width,edge,3).rotateX(-Math.PI/2);
  const ribs:Point[]=[[-37,-18],[-34,-18],[-33,5.5],[33,5.5],[34,-18],[37,-18],
    [37,8],[34,13],[26,14],[12,12.5],[0,12],[-12,12.5],[-26,14],[-34,13],[-37,8]];
  const shoulder:Point[]=[[-36,-24],[-33,-24],[-32,6.2],[32,6.2],[33,-24],[36,-24],
    [36,6],[32,11],[23,14],[10,15],[0,15.2],[-10,15],[-23,14],[-32,11],[-36,6]];
  shell.push(place(cross(ribs,8.4,3,1.5),.19),place(cross(shoulder,30,4,2.2),.463));
  const middle=.296;
  const mount=(g:Geo)=>clip.push(place(g,middle));
  const plate=outline([[-12,-6],[12,-6],[12,6],[-12,6]],.6);
  for(const side of [-1,1])plate.holes.push(hole(side*4.8,side*3.4,1.45));
  mount(cast(plate,.9,.06,6).rotateX(Math.PI).translate(0,0,-2.2));
  const loop:Point[]=[[11.9,1.81],[18,1.81],[25.7,-2.91],[28,-2.91],[29,-1.6],[29,1.6],
    [28,2.9],[13.5,7.1],[12,6.2],[12,2.84],[12.9,2.84],[12.9,5.8],[13.7,6.1],
    [27.4,2.2],[28.1,1.2],[28.1,-1.3],[27.5,-2],[26,-2],[18.3,2.59],[11.9,2.59]];
  for(const side of [0,Math.PI])mount(cross(loop,12,.48,.06).rotateZ(side));
  const half:Point[]=[[0,1.75],[7,1.75],[8.6,5.6],[10,5.6],[12.5,3.92],[16,3.92],[21,3.92],
    [21,3.11],[16,3.11],[12.2,3.11],[9.7,4.75],[9.2,4.75],[7.6,.9],[0,.9]];
  const leaf=[...half,...half.slice(1,-1).reverse().map(([t,h]):Point=>[-t,h])];
  const section=leaf.map(([t,h]):Point=>[(R+h)*Math.cos(t/R)-R,(R+h)*Math.sin(t/R)]);
  mount(cast(outline(section,.32),13,.05,3).rotateY(Math.PI/2));
  mount(axisTube([0,0,0],[0,0,-1],[[.85,.1],[.85,1.9],[2.65,1.9],[2.65,2.6],
    [3.14,2.6],[3.65,2.2],[4,1.35],[4,.1]]));
}

function padSpring(x:number,R:number){
  const bends:Point[]=[[0,4.8],[.033,6],[.045,5.9],[.058,4.8],[.078,1.9],[.09,1.6],
    [.115,1.6],[.13,1.9],[.16,3.9],[.178,4.3],[.19,3.8],[.2,3.48],[.22,3.48],[.24,3.48]];
  const path:Point[]=[...bends.slice(1).reverse().map(([a,h]):Point=>[-a,h]),...bends];
  const clip:Geo[]=[2,26].map(dx=>castingRib(path.map(([a,h])=>[
    x+dx,axisY+(R+h)*Math.sin(a),axisZ-(R+h)*Math.cos(a),Math.abs(a)>.19?5.5:4,.48
  ]),true));
  for(const sign of [-1,1]){
    const mid=sign*.093;
    clip.push(brakeSector(x+14,52.8,R+1.1,R+2.1,mid-.015,mid+.015,4));
    for(const dx of [-12,40]){
      clip.push(brakeSector(x+dx,.98,R-6,R+2.1,mid-.015,mid+.015,4),
        brakeSector(x+dx+(dx<0?2:-2),3,R-2.97,R+1.15,mid-.015,mid+.015,4));
    }
  }
  return clip;
}

function wearLineClip(pipe:THREE.TubeGeometry){
  const {path,tubularSegments}=pipe.parameters;
  const station=4/tubularSegments,origin=path.getPointAt(station),along=path.getTangentAt(station);
  const down=new THREE.Vector3(0,-1,0).addScaledVector(along,along.y).normalize();
  const frame=new THREE.Matrix4().makeBasis(down.clone().cross(along),down,along).setPosition(origin);
  const spacing=6.25;
  const jaw=(y:number,bore:number,wall:number)=>{
    const section=new THREE.Shape();
    section.absarc(0,y,bore+wall,Math.PI+.69,3*Math.PI-.69,false);
    section.absarc(0,y,bore+.12,Math.PI-.89,-Math.PI+.89,true);
    section.closePath();
    return cast(section,4.2,.12,12);
  };
  const tab=(shape:Point[])=>cast(outline(shape,.28),4.2,.1,3);
  const holder=[jaw(0,2.65,1.03),jaw(spacing,1.97,.9),
    tab([[-1.8,-3.03],[-3,-3.48],[-10.9,-3.48],[-11.3,-2.2],[-10.6,-1.1],[-11.5,-.7],
      [-13.1,-3.2],[-13,-3.65],[-12,-3.65],[-11.8,-4.43],[-3,-4.43],[-1,-3.45]]),
    tab([[-1.25,8.5],[-2,8.8],[-2.4,10],[-3.1,9.85],[-3.05,8.1],[-1.9,7.55]]),
    ...[8.48,9.88].map((y,i)=>tab([[-.45,y-.46],[.45,y-.46],[.45,y+.46],[-.45,y+.46]])
      .translate(i?-2.68:1.4,0,0))];
  const lead=(z:number):Bore=>new THREE.Vector3(0,spacing,z).applyMatrix4(frame).toArray();
  return {holder:holder.map(g=>g.applyMatrix4(frame)),lead};
}

function hoseBracket(cx:number){
  const plate=plateX(cx,4,[[107,44],[136,92],[167,92],[167,113],[128,113],[86,62],[86,44]],
    [[97,57,3.5],[154,103,8.65]],5,.6);
  const y=axisY+103,z=axisZ-154,p=plate.attributes.position;
  const keep:number[]=[];
  const atBore=(i:number)=>Math.hypot(p.getY(i)-y,p.getZ(i)-z)<9.26;
  for(let i=0;i<p.count;i+=3){
    if(!atBore(i)||!atBore(i+1)||!atBore(i+2))keep.push(i,i+1,i+2);
  }
  plate.setIndex(keep);
  const lip:Point[]=[[2,9.25],[2.4,9.8],[2.75,10],[3.28,9.78],[3.5,9.25],[3.5,7.75],[3.28,7.22],[2.75,7]];
  const path=[...lip,...lip.slice().reverse().map(([x,r]):Point=>[-x,r])];
  const sleeve=new THREE.LatheGeometry(path.map(([x,r])=>new THREE.Vector2(r,x)),24);
  return [plate,sleeve.rotateZ(-Math.PI/2).translate(cx,y,z)];
}

function padBacking(x:number,R:number){
  const plate=new THREE.Shape(),angle=.39,u=119,v=52,r=9;
  const offset=Math.asin((v*Math.cos(angle)-u*Math.sin(angle))/r);
  plate.absarc(0,0,R-3,-angle,angle,false);
  plate.absarc(u,v,r,angle-offset,angle+Math.PI+offset,false);
  plate.absarc(0,0,101,angle,-angle,true);
  plate.absarc(u,-v,r,-angle-Math.PI-offset,-angle+offset,false);
  plate.closePath();
  plate.holes.push(hole(u,v,4),hole(u,-v,4));
  return fromSide(new THREE.ExtrudeGeometry(plate,{depth:3,bevelEnabled:false,curveSegments:48}),x-1.5);
}

function boxsterBridge(x:number,angle:number,R:number){
  const section=outline([[-22,149],[-18,149],[-17,171.505],[44,171.505],[45,149],[47,149],
    [47,170],[44,175],[35,179],[19,181.4],[5,181.4],[-12,179],[-21,174],[-23,164]],4);
  const body=new THREE.ExtrudeGeometry(section,{depth:34,steps:16,curveSegments:4,
    bevelSize:2.5,bevelThickness:2.5,bevelSegments:4});
  const p=body.attributes.position;
  for(let i=0;i<p.count;i++){
    const r=p.getY(i)+(R-165),a=angle+(p.getZ(i)-17)/(R+5);
    p.setXYZ(i,x+p.getX(i),axisY+r*Math.sin(a),axisZ-r*Math.cos(a));
  }
  body.deleteAttribute("normal");
  const bridge=mergeVertices(body,.0001);
  bridge.computeVertexNormals();
  return bridge;
}

function boxsterFace(x:number,R:number,base:boolean){
  const rim:Point[]=base?[[103,0],[97,-17],[97,-36],[105,-48],[112,-59],[127,-68],[143,-67],
    [155,-55],[157,-38],[151,-22],[154,0],[151,22],[157,38],[155,55],[143,67],[127,68],
    [112,59],[105,48],[97,36],[97,17]]:
    [[110,0],[103,-18],[103,-37],[112,-52],[119,-66],[136,-71],[153,-66],
    [163,-53],[165,-36],[159,-26],[163,0],[159,26],[165,36],[163,53],[153,66],[136,71],
    [119,66],[112,52],[103,37],[103,18]];
  const panel:Point[]=base?[[114,0],[108,-36],[111,-51],[128,-58],[137,-42],[143,0],
    [137,42],[128,58],[111,51],[108,36]]:
    [[119,0],[114,-38],[115,-55],[135,-61],[144,-48],[152,0],
    [144,48],[135,61],[115,55],[114,38]];
  const lobes=[-25,25].map(v=>collarX(x,[[43.5,.1],[43.5,23],[44,25],[45.3,26.5],
    [46.5,26],[47.8,24],[48.6,21],[49,17],[49,.1]]).translate(0,v,33-R));
  return [plateX(x+45.4,3.8,rim,[],9,1.7),...lobes,plateX(x+48,4,panel,[],9,1.65)];
}

function brakeCorner(right:boolean,size:BrakeSize){
  const x=wheelFaceX(right),spy=size==="981SP",base=size==="008";
  const R=spy?170:base?157.5:165,inner=spy?-6:0;
  const {disc,fasteners}=rotorGeometry(x,R,inner,spy);
  const across=(a:number,b:number,u:number,v:number,r:number,n=32)=>
    discX(x+(a+b)/2,b-a,r,n).translate(0,v,-u);
  const shell:Geo[]=[],boots:Geo[]=[],pistons:Geo[]=[],linings:Geo[]=[],backs:Geo[]=[],bolts:Geo[]=[];
  for(const outer of [true,false]){
    const sign=outer?1:-1,face=outer?28:inner;
    linings.push(brakeSector(x+face+sign*4.5,8,104,R-5,-.36,.36));
    backs.push(padBacking(x+face+sign*10,R));
    if(outer)shell.push(...(spy?spyderCaliperFace(x):boxsterFace(x,R,base)));
    else{
      const arc=R-12;
      const casting:Point[]=[[96,-39],[111,-64],[arc-12,-70],[arc+6,-58],[R+4,-24],[R+6,0],
        [R+4,24],[arc+6,58],[arc-12,70],[111,64],[96,39],[103,20],[103,-20]];
      shell.push(plateX(x+face-23,15,casting,[],12,3.4),
        plateX(x+face-28,7,[[109,-43],[arc-8,-54],[arc,-37],[arc+6,0],
          [arc,37],[arc-8,54],[109,43],[113,0]],[],12,2.5));
    }
    for(const v of spy?[-36,0,36]:[-25,25]){
      const u=R-33,r=spy?16+v/36:19,seat=x+face;
      const turn=(profile:Point[])=>axisTube([seat,axisY+v,axisZ-u],[seat+sign,axisY+v,axisZ-u],profile);
      pistons.push(turn([[11.5,r-3.7],[11.5,r-.4],[11.9,r],[15.5,r],[15.5,r-4.6],[12.6,r-4.6],[12,r-4.2]]));
      const lip=spy?.38:1;
      boots.push(turn([[12.7,r],[12.7,r+.5*lip],[13,r+.8*lip],[13.7,r+lip],[13.9,r+1.4*lip],
        [13.1,r+1.9*lip],[12.8,r+2.5*lip],[13.1,r+3.1*lip],[13.9,r+3.5*lip],[14.9,r+3.5*lip],
        [15.5,r+3.1*lip],[15.5,r+1.9*lip],[14.8,r+1.6*lip],[14.4,r+.7*lip],[14.4,r]]));
      if(!outer)shell.push(across(face-32.5,face-15.5,u,v,spy?18:23));
    }
  }
  const clip:Geo[]=spy?[]:padSpring(x,R);
  for(const sign of [-1,1]){
    if(spy)spyderBrakeWindow(x+11,R,sign,shell,clip);
    else shell.push(boxsterBridge(x,sign*(base?.32:.315),R));
    const y=caliperMountY(sign),z=base?1051:1043;
    shell.push(bush(x-68,y,(1107+z)/2,14,6.5,1107-z,true),
      between([x-57,y,1073],[x+inner-24,axisY+sign*51,axisZ-(R-24)],7,13));
    bolts.push(between([x-68,y,z],[x-68,y,z+(base?77:85)],5.9),between([x-68,y,z-11],[x-68,y,z],9));
  }
  const shield=[brakeSector(x-11.5,2.6,94,R+3,.812,tau-.812),brakeSector(x-14,4, R-4,R+2,.812,tau-.812)];
  const fixings:Geo[]=[];
  for(const a of shieldAngles){
    const u=Math.cos(a),v=Math.sin(a);
    shield.push(plateX(x-13,3,[[79,-8],[96,-10],[96,10],[79,8]],[[87,0,3.6]],3,.35)
      .translate(0,-axisY,-axisZ).rotateX(a).translate(0,axisY,axisZ));
    fixings.push(across(-27.5,-11.5,87*u,87*v,2.9),across(-11.5,-8.5,87*u,87*v,5,6));
  }
  const cx=x-101;
  const mount=[...hoseBracket(cx),
    plateX(cx+2.8,1.6,[[115,80],[123,83],[139,107],[133,110],[120,96]],[],2,.22),
    deck([[cx-2,1092],[cx-18,1092],[cx-20,1097],[cx-2,1097]],351,1.8,[],1.4,.22)];
  const mountBolt=[across(-103,-87,97,57,3),across(-108,-103,97,57,5.4,6)];
  const hardLine=brakeTube([[cx+10,axisY+103,axisZ-154],[cx+25,353,1072],[cx+39,349,1076],[x-49,340,1111],
    [x-42,308,1117],[x-48,266,1097],[x+inner-37,266,1097]],2.4);
  const pipe=[hardLine,
    across(-95.4,-94.4,154,103,7.5),across(-94.4,-90,154,103,6,6),across(inner-38,inner-32.5,127,17.49,5.7,6)];
  const hose=[brakeTube([[cx-10,axisY+103,axisZ-154],[cx-45,365,1066],[cx-102,348,1054],[cx-153,305,1056],
    [cx-191,280,1071],[cx-229,272,1091]],5.4),
    across(-116,-104.5,154,103,7.6,8),across(-104.5,-95.4,154,103,6.7),
    across(-122,-116,154,103,6.4),across(-120,-118,154,103,7),
    axisTube(hoseJoint(right),[cx-227,272,1090],[[0,7.3],[4,7.3],[4,6.6],[6,6.6],[6,7.3],
      [16,7.3],[16,6.1],[17,6.1],[17,7],[20,7],[21,6],[23,6],[23,.1],[0,.1]])];
  const wx=cx-10;
  const {holder,lead}=wearLineClip(hardLine);
  mount.push(brakeClip(5.1,1.7,8).rotateZ(Math.PI).translate(wx,338,1106),
    cast(outline([[4.9,-3.6],[7.7,-3.6],[7.7,9],[4,9],[4,7.3],[5.6,6]],.6),8,.3)
      .translate(wx,338,1106));
  const angle=.39*17.5/48,c=Math.cos(angle),s=Math.sin(angle);
  const pickup=(dx:number,r:number):Bore=>[x+dx,axisY+s*r,axisZ-c*r];
  const wear:Geo[]=[brakeTube([pickup(inner-10,R+1),pickup(inner-10,R+10),
    [x-49,274,1039],[x-49,308,1044],[x-52,337,1056],lead(7),lead(0),lead(-7),
    [x-92,336,1067],[x-104,330,1070],[wx,333,1079],[wx,338,1088],[wx,338,1098]],1.7),
    axisTube([wx,338,1088],[wx,338,1115],[[0,2.4],[1,3.4],[2,3.4],[2,2.6],[3,2.6],[3,3.4],
      [4,3.4],[4,2.6],[5,2.6],[5,3.4],[7,3.4],[7,3.2],[9,4.6],[10,4.6],[10,6.5],
      [13,6.5],[13,4.8],[23,4.8],[23,6.4],[27,6.4],[27,.1],[7,.1],[0,.1]])];
  for(const dx of spy?[inner-10,38]:[inner-10]){
    wear.push(new THREE.BoxGeometry(2.8,1.1,4).rotateX(angle).translate(...pickup(dx,(R-3)*Math.cos(.39/96)+2)),
      between(pickup(dx,R+.5),pickup(dx,R+4.5),2.8,2));
  }
  if(spy)wear.push(brakeTube([pickup(inner-10,R+4),pickup(inner-6,R+8),pickup(19,R+10),
    pickup(35,R+8),pickup(38,R+4)],1.5));
  const bleedX=x+inner-22;
  shell.push(across(inner-32.5,inner-26,127,17.49,6));
  if(!spy)shell.push(between([bleedX,301,1103],[bleedX,321,1103],7));
  if(base)for(const dx of [-22,50]){
    const seat=x+dx;
    shell.push(between([seat,172,1093],[seat,180,1093],5),
      between([seat,176,1093],[seat-(dx>0?2.3:0),193,1094],5,6.75));
  }
  const valve=[between([bleedX,321,1103],[bleedX,330,1103],4.1),bush(bleedX,325,1103,6,3,6)];
  const cap=[between([bleedX,330,1103],[bleedX,339,1103],5.4)];
  const bridge=[brakeTube([[x-22,172,1093],[x-21,164,1082],[x-4,155,1080],
    [x+39,155,1080],[x+50,164,1082],[x+50,172,1093]],2.5)];
  return [disc,[shell,boots,pistons],[backs,linings],[shield],[fasteners],[fixings],[bolts],[clip],[wear],[holder],
    [mount],[mountBolt],[pipe],[hose],[valve],[cap],[bridge],frontAbsHarness(x),[hoseRetainer(x)]];
}

const masterOutlets:[Bore,Bore]=[[302,512,1334],[302,512,1249]];

export function masterSeats(){
  return masterOutlets.map(([x,y,z])=>axisTube([x,y,z],[x+1,y,z],
    [[-20,5],[-20,11],[-13,11],[-9,9.5],[-2,9.5],[0,8],[0,5]]));
}

function masterConnections(ports:[Bore,Bore]){
  const runZ=1216,midY=483,spacing=8;
  const line=(index:0|1)=>{
    const [x,y,z]=masterOutlets[index], [u,v,w]=ports[index];
    const height=midY+(index?spacing:-spacing);
    const bend=index?330:346;
    const tube=brakeTube([[x+13,y,z],[bend-6,y,z],[bend,y-3,z-4],
      [bend+3,height+5,runZ+13],[bend+6,height+1,runZ+4],[bend+14,height,runZ],
      [368,height,runZ],[392,height,runZ],[416,height,runZ],[422,height,runZ],
      [u-9,height,runZ],[u-2,height,runZ+4],[u,height,runZ+11],
      [u,v+2,w-31],[u,v,w-22],[u,v,w-13]],4);
    const fittings=[axisTube([-4,0,0],[0,0,0],[[.4,3],[.4,4.7],[4,4.7],[4,7.7],[5.5,7.7],[5.5,5.6],
      [14,5.6],[15,5],[18,5],[19,4.1],[19,3]]),
      new THREE.CylinderGeometry(8.2,8.2,9,6).rotateZ(Math.PI/2).translate(5.5,0,0)];
    return [[tube],fittings.flatMap(g=>[g.clone().translate(x,y,z),g.rotateY(Math.PI/2).translate(u,v,w)])];
  };
  const clamp=(x:number)=>[[
    ...[-1,1].map(s=>brakeClip(4.04,2.46,8).rotateZ(s*Math.PI/2).rotateY(Math.PI/2).translate(x,midY+s*spacing,runZ)),
    new THREE.BoxGeometry(8,6,7).translate(x,midY,runZ),
    new THREE.BoxGeometry(5,16,2.5).translate(x,midY,runZ+5.5)
  ]];
  return {master8:line(0),master9:line(1),masterClip1:clamp(375),masterClip2:clamp(395),masterClip3:clamp(415)};
}

function frontHydraulics():Record<HydraulicKey,Geo[][]>{
  const X=471,Y=430,Z=1313;
  const ports:Bore[]=[-36,-12,12,36].map(u=>[u,9,4.8]);
  const hex=(x:number,y:number,z:number,r:number,h:number)=>new THREE.CylinderGeometry(r,r,h,6).translate(x,y,z);
  const footprint:Point[]=[[-49,-19],[49,-19],[49,19],[-49,19]];
  const layer=(y:number,depth:number,side:-1|0|1,bores:Bore[])=>{
    const edge=.25,segments=4;
    const shell=deck(footprint,y,depth,bores,3,edge,segments);
    const {normal}=shell.attributes,cap=shell.groups[0].count;
    const faces=Array.from({length:normal.count},(_,i)=>i).filter(i=>i>=cap||normal.getY(i)*side>0);
    return [shell.setIndex(faces),...bores.map(([x,z,r])=>new THREE.CircleGeometry(r+edge,segments*2)
      .rotateX(-side*Math.PI/2).translate(x,y-side*depth/2,z))];
  };
  const block:Geo[]=[...layer(-44,16,-1,[[0,0,5.5]]),...layer(-1,70,0,[]),...layer(42,16,1,ports)];
  for(const [u,z] of ports)block.push(bush(u,50.7,z,7.8,4.8,1.4));
  const inlets:[Bore,Bore]=[[34,31,-23],[-34,31,-23]];
  for(const [x,y,z] of inlets)block.push(bush(x,y,z+2,8,5,4,true));
  const motor=[
    ...joinShaftSections(between([0,1,-19],[0,1,-73],34),between([0,1,-73],[0,1,-78],34,30)),
    bush(0,1,-25,35,33,5,true),between([0,1,-78],[0,1,-80],13)];
  const lid=outline([[-55,-47],[-42,-47],[-36,-51],[26,-51],[32,-45],[54,-45],[54,43],
    [32,43],[27,37],[10,37],[6,45],[-26,45],[-30,40],[-55,40]],5);
  const controller:Geo[]=[cast(lid,36,1).translate(0,0,37),cast(lid,4,1).translate(0,0,56),
    deck([[43,23],[62,23],[62,53],[43,53]],-3,65,[],4,1)];
  for(const x of [-32,32])controller.push(between([x,42,17],[x,42,34],5),bush(x,42,34,5,2,3,true));
  const pins:Bore[]=[[-32,-43,-43],[32,-43,-43],[0,-53.5,65]];
  const saddle:Geo[]=[deck([[-45,-23],[45,-23],[45,30],[13,75],[-13,75],[-45,30]],-53.5,3,[[0,0,5.5]],5,.35)];
  const isolators:Geo[]=[],cradle:Geo[]=[],mounts:Geo[]=[];
  for(const [x,y,z] of pins){
    if(x!==0){
      saddle.push(deck([[x-13,-56],[x+13,-56],[x+13,-21],[x-13,-21]],y,3,[],5,.35),
        new THREE.BoxGeometry(25,11,3).translate(x,-48,-22));
    }
    saddle.push(between([x,y-1,z],[x,y-24,z],4.2),between([x,y-24,z],[x,y-27,z],5,3.5));
    isolators.push(axisTube([x,y,z],[x,y+1,z],[
      [-22,4.8],[-22,10],[-21.7,10.7],[-21,11],[-15,11],[-14.3,10.7],[-14,10],[-14,8.9],
      [-10,8.9],[-10,10],[-9.7,10.7],[-9,11],[-2.5,11],[-1.8,10.7],[-1.5,10],[-1.5,4.8],
      [-2,4.3],[-21.5,4.3]
    ]));
  }
  const bolt=[hex(0,-60,0,8,6),between([0,-57,0],[0,-55,0],10),between([0,-55,0],[0,-39,0],5)];
  cradle.push(deck([[-48,-58],[48,-58],[48,-28],[-48,-28]],-55,4,[[-32,-43,9.65],[32,-43,9.65]],6,.35,16),
    deck([[-17,47],[17,47],[17,80],[-17,80]],-65.5,4,[[0,65,9.65]],5,.35,16));
  for(const x of [-32,32]){
    cradle.push(new THREE.BoxGeometry(24,48,4).translate(x,-79,-29),
      deck([[x-12,-76],[x+12,-76],[x+12,-26],[x-12,-26]],-103,4,[[x,-61,4.5]],4,.35));
    mounts.push(hex(x,-96,-61,7.4,6),between([x,-99,-61],[x,-101,-61],9),
      between([x,-101,-61],[x,-131,-61],4));
  }
  const web=outline([[-43,-101],[-43,-89],[-13,-89],[-13,-96],[13,-96],[13,-89],[43,-89],[43,-101]],3);
  cradle.push(cast(web,4,.4).translate(0,0,-29),
    new THREE.BoxGeometry(25,4,78).translate(0,-103,11));
  const tab=outline([[-13,-104],[13,-104],[13,-65],[-13,-65]],4);
  tab.holes.push(hole(0,-84,3.65));
  cradle.push(cast(tab,4,.4,16).translate(0,0,48));
  const flange=[between([0,-84,50],[0,-84,25],3),between([0,-84,50],[0,-84,52],7),
    hex(0,0,0,5.5,5).rotateX(Math.PI/2).translate(0,-84,54.5)];
  const pump={hydraulic:[block,motor,controller],cradle:[cradle],isolators:[isolators],pumpMounts:[mounts],
    pumpBolt:[bolt],saddle:[saddle],cradleBolt:[flange]};
  for(const sections of Object.values(pump))for(const g of sections.flat())g.translate(X,Y,Z);
  const feedClipR:Geo[]=[];
  const feed=(right:boolean)=>{
    const u=X+ports[right?1:0][0],z=Z+9;
    const sign=right?-1:1,joint=hoseJoint(right);
    joint[0]*=sign;
    const x=joint[0];
    const pipe:Bore[]=right?
      [[u,516,z+12],[u,516,1392],[450,425,1406],[424,328,1391],[339,256,1370],
        [180,239,1370],[0,239,1370],[-254,239,1370],[-385,268,1363],[-414,299,1280]]:
      [[u,516,z+11],[431,508,1379],[410,437,1395],[398,372,1380],[405,327,1321],[405,301,1250]];
    const end:Bore=[x-14*sign,266.9,1107];
    const tube=brakeTube([[u,Y+63,z],[u,503,z],...pipe,[x-27*sign,269,1160],[x-28*sign,266,1119],end],2.375);
    if(right){
      const {path,tubularSegments}=tube.parameters;
      const station=1-3/tubularSegments,center=path.getPointAt(station);
      const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),path.getTangentAt(station));
      const ear=outline([[-4,3.7],[-12,3.7],[-12,-3.7],[-4,-3.7]],1.5);
      ear.holes.push(hole(-8.4,0,2.2));
      for(const g of [brakeClip(2.9,2.5,8),cast(ear,7,.3,12)])
        feedClipR.push(g.applyQuaternion(q).translate(center.x,center.y,center.z));
    }
    return [[tube],
      [hex(u,Y+56.4,z,7,10),between([u,Y+60,z],[u,Y+65,z],4),between(joint,end,6.9),between(end,[x-17*sign,266.45,1108.5],5,3.5)]];
  };
  const inlet=([x,y,z]:Bore):Bore=>[X+x,Y+y,Z+z];
  return {...pump,feedL:feed(false),feedR:feed(true),feedClipR:[feedClipR],
    ...masterConnections([inlet(inlets[0]),inlet(inlets[1])])};
}

function fitBrakes(root:THREE.Object3D,fit:BrakeFit){
  if(carrierKeys.some(([name])=>!root.getObjectByName(name)?.userData.frontAxle) || brakeNames.some(key=>root.getObjectByName(key)))return;
  let current:BrakeSize|undefined;
  const create=(key:string)=>{
    const mesh=new THREE.Mesh();
    mesh.name=key;
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    return mesh;
  };
  const meshes=brakeNames.map(create);
  const basis=root.matrixWorld.clone();
  const fixed=frontHydraulics();
  for(const key of hydraulicKeys){
    const mesh=create("Brake981__"+key);
    install(mesh,fixed[key],false,basis);
    mesh.userData.frontAxle="brake";
    mesh.userData.hydraulicKey=key;
  }
  const setSize=(next:BrakeFit)=>{
    const size=brakeSize(next);
    if(current===size)return;
    for(const side of [0,1]){
      const parts=brakeCorner(side===1,size);
      for(const [j,sections] of parts.entries()){
        const mesh=meshes[side*brakeKeys.length+j];
        install(mesh,sections,side===1,basis);
        mesh.userData.frontAxle="brake";
        mesh.userData.brakeIndex=j;
      }
    }
    current=size;
  };
  setSize(fit);
  return setSize;
}

function finishBrake(mat:THREE.MeshStandardMaterial,i:number,j:number,fit:BrakeFit){
  const rubber=j===8||j===9||j===13||j===15||j===17||j===1&&i===1;
  const piston=j===1&&i===2;
  const color=piston?0xa7a8a9:j===0?[0x797d80,0x343639,0xa7a8a9][i]:
    j===17&&i!==0?(i===1?0x424750:0x191c1e):rubber?0x242529:j===1?(brakeSize(fit)==="008"?0x353a3d:0xb01913):
    j===2?0x534e46:j===3?0x4a4e52:0x989ba0;
  mat.color.setHex(color);
  mat.metalness=j===0||piston?.73:rubber?.05:.43;
  mat.roughness=rubber?.8:j===1?.31:.48;
}

export function prepareFrontAxle(root:THREE.Object3D,fit:BrakeFit){
  const keys=suspensionKeys;
  const counts=[18219,4307,4307,19111,19111,4641,4641];
  const meshes=keys.map(key=>root.getObjectByName(key));
  if(!meshes.every((m,i):m is THREE.Mesh=>m instanceof THREE.Mesh && !m.userData.frontAxle &&
      m.geometry.attributes.position.count===counts[i]))return;
  root.updateWorldMatrix(true,true);
  fitCarriers(root);
  fitSteering(root);
  fitColumnControls(root);
  const setHandleBolt=columnHandle(root);
  fitStruts(root);
  install(meshes[0],crossmember(),false);
  fitTankSupport(root);
  for(const i of [1,0]){
    const [arm,fork]=wishbones(root,meshes[1],meshes[3],!!i);
    install(meshes[1+i],arm,!!i);
    install(meshes[3+i],fork,!!i);
    addLevelHardware(root,!!i);
  }
  const guides=meshes.slice(5);
  const bases=guides.map(mesh=>mesh.matrixWorld.clone());
  let guide:ReturnType<typeof guideSpec>|undefined;
  const setGuides=(next:BrakeFit)=>{
    setHandleBolt?.(next);
    const spec=guideSpec(next);
    if(guide===spec)return;
    guides.forEach((mesh,i)=>{
      install(mesh,airGuide(spec),!!i,bases[i]);
      mesh.userData.frontAxle="guide";
    });
    guide=spec;
  };
  setGuides(fit);
  const setBrakes=fitBrakes(root,fit);
  if(!setBrakes)return;
  return (next:BrakeFit)=>{
    setGuides(next);
    setBrakes(next);
  };
}

export const blackSteel=0x202327;

export function finishFrontAxle(mat:THREE.MeshStandardMaterial,index:number,mesh:THREE.Mesh,fit:StrutFit & BrakeFit){
  const colors=mesh.userData.serviceColors;
  if(colors){
    mat.color.setHex(colors[index]);
    if(colors[index]===blackSteel){
      mat.metalness=.78;
      mat.roughness=.34;
      return;
    }
    mat.metalness=colors[index]===0x989da0||colors[index]===0xc19147 ? .69 : .08;
    mat.roughness=colors[index]===0x989da0 ? .38 : .61;
    return;
  }
  const type=mesh.userData.frontAxle;
  if(type==="brake"){
    const key=mesh.userData.hydraulicKey as HydraulicKey|undefined;
    if(!key)return finishBrake(mat,index,mesh.userData.brakeIndex,fit);
    const rubber=key.startsWith("masterClip")||key==="feedClipR"||key==="isolators"||key==="hydraulic"&&index===2;
    mat.color.setHex(rubber?0x26292d:key==="hydraulic"?(index?0x666a6e:0xbcbfc5):
      key==="cradle"||key==="saddle"?0x64686c:(key.startsWith("feed")||key.startsWith("master"))&&!index?0x81898b:0xa3a7a8);
    mat.metalness=rubber?.04:.64;
    mat.roughness=rubber?.76:.44;
    return;
  }
  if(mesh.name===steeringHarness){
    mat.color.setHex([0x363a3e,0x1c1e20,0x292c2f][index]);
    mat.metalness=.04;mat.roughness=index===2?.88:.6;return;
  }
  if(type==="strut"){
    const lead=mesh.geometry.groups[3];
    if(index===0 && lead)mesh.geometry.setDrawRange(0,fit.pasm&&fit.version!=="spyder"?Infinity:lead.start);
    mat.color.setHex([0x47494b,0x232427,0xbac1c6,0x272829][index]);
    mat.metalness=index===2?.86:.37;
    mat.roughness=index===2?.24:.49;
    return;
  }
  if(type==="spring"){
    const colors=fit.version==="spyder"?[0x862f65,0x88c6ea]:fit.pasm?[0xcf3428,0xf4f5f3]:[0x88c6ea,0x858585];
    mat.color.setHex(index===3?0x2464bd:index?colors[index-1]:0x2e3032);
    mat.metalness=.24;mat.roughness=.39;return;
  }
  if(type==="stop"){mat.color.setHex(0xbe9660);mat.metalness=0;mat.roughness=.87;return;}
  if(type==="guide"){mat.color.setHex(0x252629);mat.metalness=.04;mat.roughness=.71;return;}
  mat.color.setHex(index===1?0x27282b:index===2?0x777d82:0xa5a9ad);
  mat.metalness=index===1?.03:index===2?.78:.54;
  mat.roughness=index===1?.83:index===2?.36:.56;
}
