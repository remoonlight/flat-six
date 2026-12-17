import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const dash="Cabin__dashboard__", panel=dash+"dashboard__interior_", ins=dash+"instrumentCluster__";
const src=(id:string)=>dash+"Source__hq_body_116_T__part_"+id;
const face=ins+"interior_032_033_036__assembly", trim=ins+"hq_body_116_T__002_023_043_044__assembly";
const button=panel+"088__01", hood=panel+"064__corrected__part_003", grille=dash+"dashboard__hq_body_116_T_033__interior_046__assembly";
const shadow=panel+"083__01__part_014", seam=panel+"016__01", dial=(id:string)=>panel+"094__01__part_"+id;
const leftHub=ins+"interior_030__01",leftHand=ins+"interior_031__01",hand=ins+"interior_037__01";
const gauges=new Set([leftHub,leftHand,hand,panel+"095__01",...["001","002","003","005"].map(dial),...["104","111","112","129","130"].map(src)]);
export const clusterOwner=(ref:string)=>gauges.has(ref)?face:ref===shadow?trim:undefined;

const centerGrille=panel+"042__hq_body_116_T_011__assembly";
export function grilleColours(f:FrontFit){
  const code=f.version==="spyder" && f.cabin.code!=="N12"?"A11":f.cabin.code;
  switch(code){
    case "9B0":case "DJ6":return ["4U0","6L0"];
    case "7J0":case "DM5":return ["6W0","4H0"];
    case "6A0":case "OV5":return ["8Y0","2F0"];
    case "OA1":case "GMJ":case "GNJ":case "GPJ":
    case "GMG":case "GNG":case "GPG":return ["OA6","OP1"];
    case "6J0":return ["3T0","7N0"];
    case "N12":return ["OE1","OW5"];
    case "DK4":case "A11":case "DTO":case "DSP":case "DSN":case "DJS":return ["5Q0","1E0"];
    default:return ["",""];
  }
}
export function outletColour(f:FrontFit, side=false) {
  const colour=grilleColours(f)[0];
  if(!colour || f.cabin.code==="DTO" && f.version!=="spyder")return "";
  if(colour==="6W0" || colour==="4U0" || colour==="OE1")return colour;
  if(side && (f.doorAudio==="490" || f.doorAudio==="680") &&
    ["6J0","GNJ","GPJ"].includes(f.cabin.code) && f.version!=="spyder")return "";
  return "1E0";
}
function centerSpeaker(f:FrontFit){
  const code=f.doorAudio,spy=f.version==="spyder";
  if(!code || code==="441")return "";
  if(code==="682" && !spy && f.year<2014)return "PR 682 中央扬声器从 2014 车型年起适用";
  const suffix=code==="680"?"D":code==="682"?"E":spy?"F":"C";
  const system=code==="680"?"BOSE":code==="682"?"Burmester":"Sound Package Plus";
  return "911-005 · 4 · PR "+code+" "+system+" 中央扬声器 7PP.035.828."+suffix+"（单独订购）";
}

function grillePattern(){
  const t=canvas(1024),c=t.image.getContext("2d")!;
  c.fillStyle="#fff";c.fillRect(0,0,1024,1024);
  const hex=new Path2D(),pitch=11,step=pitch*Math.sqrt(3)/2;
  for(let i=0;i<6;i++)hex.lineTo(5.3*Math.sin(i*Math.PI/3),5.3*Math.cos(i*Math.PI/3));
  hex.closePath();
  const lip=c.createLinearGradient(0,-5,0,5);
  lip.addColorStop(0,"#444");lip.addColorStop(.45,"#777");lip.addColorStop(1,"#eee");
  for(let row=0,y=20;y<1005;row++,y+=step)for(let x=20+(row%2)*pitch/2;x<1005;x+=pitch){
    c.setTransform(1,0,0,1,x,y);
    c.fillStyle=lip;c.fill(hex);
    c.scale(.78,.78);c.fillStyle="#292929";c.fill(hex);
  }
  return t;
}

function variant(f:FrontFit){
  if(f.version==="spyder")return "spyder";
  if(f.version==="boxster-sport" && f.inlet==="011")
    return f.cabin.code==="DSN"?"red":f.cabin.code==="DJS"?"silver":"gts";
  return f.blade==="008"?"base":"s";
}
type Dial=ReturnType<typeof variant>;
const spec={
  base:["022","黑色","144.08","146.08"],s:["023","银色","154.08","156.08"],
  gts:["022","GTS 黑色","164.03","166.03"],red:["027","GTS 胭脂红","174.01","176.01"],
  silver:["023","GTS 铑银色","194.01","196.01"],spyder:["480","Spyder 六速手动","213.00",""]
};
export function chronoPart(f:FrontFit){
  if(!f.chrono)return;
  const spy=f.version==="spyder",red=spec[variant(f)][0]==="027";
  return {name:"Sport Chrono 计时器",pos:"906-000 · 5 · PR "+f.chrono+(red?" · 027":""),
    oem:spy || red?"981.641.302.00DAP":"981.641.301.01DAP",
    alternate:spy?"":red?"按当前 027 仪表配色匹配，订购前核对车辆数据":"同图位另列 981.641.302.00DAP，订购前按车辆数据核对"};
}
export function clusterPart(ref:string,f:FrontFit){
  if(ref===face){
    const model=variant(f),[pr,label,metric,american]=spec[model],spy=model==="spyder";
    const region=f.northAmerica?f.clusterRegion:null,us=region==="484";
    const pos="906-000 · 1 · "+pr+(spy?"":" · 250")+(region?" · "+region:"");
    const name="组合仪表总成 · "+label;
    if(f.northAmerica && !region)return {name,pos,oem:"",alternate:"553 未区分市场，请选择 484 美国或 113 加拿大"};
    if(spy && us)return {name,pos,oem:"",alternate:"北美图册的 Spyder 美规件号待核对"};
    const code=model==="gts" && !us && f.media!=="665"?"144.08":us?american:metric;
    const note=model==="gts" && !us && !f.media?"选装 665 时切换到 981.641.164.03A05":"";
    const year=f.year<2015 && (model==="gts" || model==="red" || model==="silver")?"按 GTS 车型预览，专用仪表自 MY2015 起适用":"";
    return {name,pos,oem:"981.641."+code+"A05",alternate:[year,note].filter(Boolean).join("；")};
  }
  if(ref===button)return {name:"里程复位 / 仪表照明调节旋钮",oem:"991.641.911.00",pos:"906-000 · 2"};
  if(ref===trim){
    const early=f.year<2014 && f.version!=="spyder";
    const colour=early?"":grilleColours(f)[0];
    return {name:"组合仪表挡板"+(f.clusterLeather?" · 真皮":""),pos:"809-005 · 3 · 098"+(f.clusterLeather?" · XNG":""),
      oem:"981.552."+(f.clusterLeather?"978.00":early?"525.00":"525.01"+colour),oldSeed:"981-98155252500"};
  }
  if(ref===hood){
    const leather=f.version==="spyder"||f.cabin.layout==="gts"||f.cabin.upholstery==="leather";
    return {name:"仪表盒遮光罩",pos:"809-005 · 21",oem:leather?"981.552.021.00":"",oldSeed:"981-98155202100",
      alternate:leather?"":"本图仅列真皮套装，标准内饰件号待核对"};
  }
  if(ref===grille || ref===centerGrille){
    const [center,upper]=grilleColours(f);
    if(ref===grille)return {name:"仪表盒上格栅",pos:"809-005 · 22",oem:"981.552.345.00"+upper,oldSeed:"981-98155234500"};
    const leather=f.cabin.upholstery!=="leatherette";
    return {name:"仪表板中央扬声器挡板",pos:"809-005 · 13"+(leather?" · PR 981":""),
      oem:"981.552.151."+(leather?"01":"00")+center,oldSeed:"981-98155215101",alternate:centerSpeaker(f)};
  }
}

function canvas(size:number){
  const el=document.createElement("canvas");el.width=el.height=size;
  const map=new THREE.CanvasTexture(el);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}
const rad=(a:number)=>a*Math.PI/180;
function artwork(map:THREE.CanvasTexture,part:"speed"|"tach"|"screen"|"button",version:Dial,mph:boolean){
  const c=map.image.getContext("2d")!,s=map.image.width;
  const tach=part==="tach",silver=tach&&(version==="silver"||version==="s"),red=tach&&version==="red";
  const ink=silver?"#17191c":"#fcfcf9",muted=silver?"#47494c":"#aeb4bc",white="#ffffff";
  c.setTransform(s/200,0,0,s/200,s/2,s/2);
  c.textAlign="center";c.textBaseline="middle";
  function text(str:string,x:number,y:number,size:number,color=ink,weight=600,scale=1){
    c.fillStyle=color;c.font=weight+" "+size+"px Arial";
    c.save();c.translate(x,y);c.scale(scale,1);c.fillText(str,0,0);c.restore();
  }
  function box(x:number,y:number,w:number,h:number,r:number,color:string){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function line(d:string,color:string,w:number){
    c.lineWidth=w;c.strokeStyle=color;c.stroke(new Path2D(d));
  }
  const bg=c.createRadialGradient(0,-8,1,0,0,104);
  bg.addColorStop(0,silver?"#d3d3d0":red?"#a90a24":"#22252b");
  bg.addColorStop(.82,silver?"#9b9d9f":red?"#7d0c1c":"#111317");
  bg.addColorStop(1,silver?"#73767a":red?"#661021":"#060709");
  c.fillStyle=bg;c.fillRect(-100,-100,200,200);
  function tick(angle:number,r:number,len:number,w:number,color:string){
    c.save();c.rotate(rad(angle));c.fillStyle=color;c.fillRect(-w/2,-r,w,len);c.restore();
  }
  if(part==="button"){
    text("0.0",0,28,38,white);line("M-36 0 A36 36 0 1 1 36 0 M0 -6 L18 -30 M-32 -13 l7 3 M-19 -29 l4 6 M0 -36 v7",white,6);
  }else if(part==="screen"){
    const screen=c.createLinearGradient(0,-100,0,100);
    screen.addColorStop(0,"#282e38");screen.addColorStop(.5,"#0b0e15");screen.addColorStop(1,"#171d23");
    c.fillStyle=screen;c.fillRect(-100,-100,200,200);
    for(let i=0;i<=16;i++)tick(-31+i*3.875,96,i%4?5:9,2.3,i<2?"#ef4936":"#a3aeba");
    line("M-26 -66 v-11 h7 v11 M-28 -66 h11 M-19 -74 q3 0 3 4 v2 q3 3 2 -5 l-2 -3",white,1.3);
    text(mph?"—  mi":"—  km",8,-70,10);
    const band=c.createLinearGradient(0,-56,0,-33);
    band.addColorStop(0,"#515968");band.addColorStop(1,"#1b2231");
    c.fillStyle=band;c.fillRect(-100,-55,200,21);
    const silent=version==="spyder";
    text(silent?"车辆":"音频",-12,-44,11,white,500);box(-95,-34,190,.9,0,"#c55243");
    text(silent?"行车信息":"无线电",4,-12,15,white,500);text(silent?"总里程":"调谐",-7,10,11,muted,400);
    box(-90,51,180,.8,0,"#7f8998");text("--:--",0,63,13,white,400);text(mph?"— °F":"— °C",0,79,12,white,400);
  }else{
    const count=tach?45:mph?40:30,step=tach?5:mph?4:5;
    const label=tach?1:mph?20:50;
    for(let i=0;i<=count;i++){
      const a=-135+(tach?6:mph?3.88:5.1)*i,major=i%step===0;
      tick(a,94,major?8:4,major?2.15:1,tach&&i>=39?(red?"#ffb05d":"#f13122"):ink);
      if(major)text(String(i/step*label),Math.sin(rad(a))*73,-Math.cos(rad(a))*73,tach?13:10.4,ink,700,tach?1.12:1.02);
    }
    if(tach){
      text("1/MIN × 1000",0,-26,5.5,ink,600,1.1);
      if(version==="spyder")text("Spyder",0,29,10,ink,600);
      else{
        box(-10,14,14,19,2,"#202127");text("P",-3,24,12,white);
        for(const [i,k] of ["P","R","N","D"].entries())text(k,19,16+8*i,6.7);
        line("M13 13 V42 H5 V33",muted,.85);text("M",4,42,6.5);
        box(25,14,3.6,3.6,2,"#f64a28");
      }
    }else text(mph?"MPH":"KM/H",0,-49,6,muted);
    const y=tach?59:61;
    box(-57,y,114,42,10,"#141619");box(-49,y+1,98,.7,0,"#606269");
    if(tach){
      text("0",8,74,21,white,500,.86);text(mph?"MPH":"KM/H",29,77,5.8,white);
    }else{
      text("– – – – –",0,71,10,white);text(mph?"MI":"KM",29,71,5.6,white);text("– – –",0,83,9,white);
    }
  }
  map.needsUpdate=true;
}

function grain(){
  const t=canvas(256),c=t.image.getContext("2d")!;
  c.fillStyle="#ebebeb";c.fillRect(0,0,256,256);
  let n=981;
  for(let i=0;i<13000;i++){
    n=Math.imul(n,1664525)+1013904223|0;
    c.fillStyle=i%2?"#d7d7d7":"#f9f9f9";c.fillRect(n&255,(n>>>13)&255,2.2,1.6);
  }
  t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}

// V19, in the plane of the gauge faces. The upper lips project farther than the lower ones.
const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(-1,0,0),new THREE.Vector3(0,.96314,.269),new THREE.Vector3(0,.269,-.96314))
  .scale(new THREE.Vector3(.001,.001,.001)).setPosition(.33492,.7295,.4975);
function barrel(side:number,edge:boolean){
  const profile=edge?[[.6,-1],[.75,.05],[1.5,.7],[3,.9],[3.8,.45],[4.25,-.4],[4,-1.3]]:
    [[-1,-10],[0,0],[.1,2],[0,-2],[.15,-.4],[1,.2],[3,.2],[4,-1.5],[4,-3],[4.5,-4],[10,-6],[11,-13]];
  const p:number[]=[],uv:number[]=[],ix:number[]=[],steps=112,n=profile.length;
  const d=Math.hypot(89.5,21),middle=Math.atan2(21,-89.5*side);
  for(let i=0;i<=steps;i++)for(let j=0;j<n;j++){
    const [dr,dz]=profile[j],back=!edge && j<3;
    const r=(side?back?46.8:49:back?55.3:58.8)+dr;
    const cut=side?Math.acos((r*r+d*d-(back?55:60.5)**2)/(2*r*d)):0;
    const a=middle+cut+(2*Math.PI-2*cut)*i/steps,u=Math.cos(a),v=Math.sin(a);
    const lift=side?31+21*v+16*side*u:34+28*v;
    p.push(89.5*side+u*r,(side?-21:0)+v*r,dz+(back?0:lift));
    uv.push(i/steps,j/n);
    const k=i*n+j;
    if(i && j)ix.push(k-n-1,k-1,k,k-n-1,k,k-n);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ix);g.computeVertexNormals();return g;
}
function section(m:THREE.Mesh,keep:(i:number)=>boolean){
  const current=m.geometry,idx=Array.from(current.index!.array).filter(keep);
  const ids=[...new Set(idx)],lut=new Map(ids.map((i,j)=>[i,j])),g=new THREE.BufferGeometry();
  for(const [name,a] of Object.entries(current.attributes)){
    const v=ids.flatMap(i=>Array.from({length:a.itemSize},(_,j)=>a.getComponent(i,j)));
    g.setAttribute(name,new THREE.Float32BufferAttribute(v,a.itemSize));
  }
  g.setIndex(idx.map(i=>lut.get(i)!));g.addGroup(0,idx.length,0);return g;
}

export function prepareCluster(root:THREE.Group){
  const get=(ref:string)=>root.getObjectByName(ref) as THREE.Mesh;
  const surround=get(trim),stitch=get(seam);
  if(![face,trim,hood,grille,seam,shadow,button,...gauges].every(k=>get(k)?.isMesh) ||
    !surround.geometry.index || !stitch.geometry.index ||
    surround.geometry.attributes.position.count!==1342 || stitch.geometry.attributes.position.count!==223)return;
  const speed=canvas(768),rpm=canvas(1024),screen=canvas(768),knob=canvas(256),leather=grain(),perforated=grillePattern();
  [surround.material].flat()[0].addEventListener("dispose",()=>{
    for(const t of [speed,rpm,screen,knob,leather,perforated])t.dispose();
  });
  artwork(knob,"button","base",false);
  root.updateMatrixWorld(true);
  const finish=(m:THREE.Mesh,color:string,tex:THREE.Texture|null=null,metal=false)=>{
    const barrelWall=[src("104"),src("111"),src("112")].includes(m.name);
    m.userData.clusterFinish=(mat:THREE.MeshStandardMaterial,f:FrontFit)=>{
      const style=m.name===trim && f.clusterLeather || m.name===hood;
      const tint=f.cabin.layout==="gts" || f.version==="spyder" && f.cabin.code!=="N12"?"#19191b":f.cabin.primaryHex;
      mat.map=style?leather:tex;mat.vertexColors=false;mat.normalMap=mat.metalnessMap=mat.roughnessMap=mat.emissiveMap=null;
      const pointer=m.name===hand || m.name===leftHand;
      mat.color.set(pointer && f.version==="spyder"?"#ffffff":style || tex===perforated?tint:color);
      mat.metalness=metal ? .7:.02;mat.roughness=metal ? .36:style ? .66:.68;mat.envMapIntensity=metal ? .35:.09;
      mat.side=THREE.DoubleSide;
      if(barrelWall)mat.roughness=.91;
    };
  };
  const extra:THREE.Mesh[]=[];
  const child=(host:THREE.Mesh,g:THREE.BufferGeometry,owner:string)=>{
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());
    m.name=owner+"__detail"+extra.length;m.userData.garagePartName=owner;
    m.userData.preserveGarageMaterial=true;m.userData.ghost=true;host.add(m);extra.push(m);return m;
  };
  const mesh=(ref:string,g:THREE.BufferGeometry,color:string,tex:THREE.Texture|null=null,metal=false,add=false)=>{
    const host=get(ref);
    g.applyMatrix4(host.matrixWorld.clone().invert().multiply(basis));
    g.clearGroups();g.addGroup(0,g.index?.count??g.attributes.position.count,0);
    if(!add)host.geometry=g;
    finish(add?child(host,g,ref):host,color,tex,metal);
  };
  // Separate the three original barrels from the surround and the hood seam from the centre-stack seams.
  surround.geometry=section(surround,i=>i>=537);
  const band=child(stitch,section(stitch,i=>i>=56 && i<167),hood);
  stitch.geometry=section(stitch,i=>i<56||i>=167);
  finish(band,"#2b2927");
  for(const ref of [trim,hood]){
    const m=get(ref),g=m.geometry.clone(),p=g.attributes.position,uv=[];
    for(let i=0;i<p.count;i++){
      const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
      uv.push(v.x*20,(ref===trim?v.y+.28*v.z:v.y-.65*v.z)*20);
    }
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));m.geometry=g;
    finish(m,"#242528");
  }
  // V19 stores the smooth rim before the perforated insert. Keep the sensor recess untextured.
  for(const ref of [grille,centerGrille]){
    const m=get(ref),center=ref===centerGrille;
    if(!m?.isMesh || m.geometry.attributes.position.count!==(center?713:817))continue;
    const g=m.geometry.clone(),p=g.attributes.position,v=new THREE.Vector3(),uv=[];
    for(let i=0;i<p.count;i++){
      if(i<(center?514:192)){uv.push(.005,.005);continue;}
      v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
      uv.push(.5+(v.x-(center?0:.335))/.196,.5+(v.z-(center ? .795:.564))/.196);
    }
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));m.geometry=g;
    finish(m,"#ffffff",perforated);
  }
  finish(get(shadow),"#111214");
  for(const side of [-1,0,1]){
    mesh(src(side<0?"112":side?"111":"104"),barrel(side,false),"#222327");
    mesh(side?src(side<0?"129":"130"):panel+"095__01",barrel(side,true),"#88898d",null,true);
  }
  const print=(ref:string,r:number,x:number,y:number,z:number,t:THREE.Texture)=>
    mesh(ref,new THREE.CircleGeometry(r,112).translate(x,y,z),"#ffffff",t);
  print(face,55.9,0,0,1.2,rpm);
  print(dial("002"),47.1,-89.5,-21,0,speed);
  print(dial("001"),47.1,89.5,-21,0,screen);
  for(const left of [true,false]){
    const x=left?-89.5:0,y=left?-21:0,cap=left?leftHub:dial("005");
    const shaft=left?leftHand:hand,len=left?42:51;
    const pivot=new THREE.LatheGeometry([[0,2],[8.2,2],[8.2,5],[7.3,6],[6.5,6.6],[0,6.6]].map(([r,z])=>new THREE.Vector2(r,z)),64);
    mesh(cap,pivot.rotateX(Math.PI/2).translate(x,y,0),"#29292c",null,true);
    const path=new THREE.Shape();
    path.moveTo(-.38,-len);path.lineTo(.38,-len);path.lineTo(1.4,5);path.lineTo(-1.4,5);path.closePath();
    const pointer=new THREE.ExtrudeGeometry(path,{depth:.72,bevelThickness:.18,bevelSize:.14,bevelSegments:2});
    mesh(shaft,pointer.rotateZ(-Math.PI/4).translate(x,y,5.1),"#ee3312");
    mesh(left?cap:dial("003"),new THREE.CircleGeometry(5.6,48).translate(x,y,6.7),"#1b1b1e",null,false,left);
  }
  const x=-112.6,y=-70.3;
  const grip=new THREE.LatheGeometry([[0,24],[4.8,24],[4.8,43],[6.1,44],[6.1,51],[5.6,52],[0,52]].map(([r,z])=>new THREE.Vector2(r,z)),72);
  const a=grip.attributes.position;
  for(let i=0;i<a.count;i++)if(a.getY(i)>=44 && a.getY(i)<=51 && Math.floor(i/7)%2){
    a.setX(i,.945*a.getX(i));a.setZ(i,.945*a.getZ(i));
  }
  grip.computeVertexNormals();
  mesh(button,grip.rotateX(Math.PI/2).translate(x,y,-3.8),"#19191a");
  mesh(button,new THREE.CircleGeometry(5.22,64).translate(x,y,48.28),"#ffffff",knob,false,true);
  let last:Dial|undefined,imperial:boolean|undefined;
  return {extra,update(f:FrontFit){
    const next=variant(f),mph=f.northAmerica&&f.clusterRegion==="484";
    if(last===next&&imperial===mph)return;
    artwork(rpm,"tach",next,mph);
    if(imperial!==mph)artwork(speed,"speed",next,mph);
    if(imperial!==mph || (last==="spyder")!==(next==="spyder"))artwork(screen,"screen",next,mph);
    imperial=mph;last=next;
  }};
}
