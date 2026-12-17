import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const consoleKey = "Cabin__console__centerConsole__interior_";
const part = consoleKey+"009__01__part_";
const source = "Cabin__dashboard__Source__hq_body_116_T__part_";
const manual = "Cabin__console__manualShifter__interior_";
const [boot,lever,cap,grip] = [66,67,68,69].map(n=>manual+"0"+n+"__01");
const plate = part+"221", badge = consoleKey+"052__01", bank = part+"220";
const oldLever = "982-982711141AJ8YR";
const shifter = new Set([boot,lever,cap,grip]);
const strip = new Set([bank,consoleKey+"086__01",
  ...[280,274,164,163,172,179,277,183,278,282,263,284,166,283,160,273,169,275,171,267,286,146,115,128,335,108,173,167,162,285,161].map(n=>part+n),
  ...[123,124,125,126,127].map(n=>source+n)]);

export const shiftOwner = (ref:string)=>shifter.has(ref)?lever:strip.has(ref)?bank:undefined;
export const stockShift = (ref:string, skus:readonly string[])=>
  shifter.has(ref) && ref!==cap && skus.length===1 && skus[0]===oldLever;
export const selectorUrl = new URL("../assets/shift-981-pdk.glb", import.meta.url).href;

export function shiftPart(ref:string,fit:FrontFit): {name:string;pos:string;oem:string;oldSeed?:string;alternate?:string} | undefined {
  const sp=fit.version==="spyder", pdk=!sp, suede=fit.shiftSuede;
  if(ref===bank)return {name:"中控台多功能开关维修套件",pos:"903-005 · 13",
    oem:sp?"991.613.961.07DML":"991.613.961.01DML",oldSeed:"981-99161396107"};
  if(ref===badge)return {name:(sp?"Spyder":"Boxster")+" 标记字样",pos:"809-020 · 25 · V08",
    oem:sp?"981.553.255.04V08":"981.553.255.02V08"};
  if(ref===plate)return {name:pdk?"PDK 换挡护盖板 · 黑色 / 电镀银":"手动挡字标底座",
    pos:pdk?"809-020 · 23 · 250 · DRZ":"809-020 · 24 · 480",
    oem:pdk?"991.553.245.01DRZ":"991.553.651.01A05"};
  if(ref!==lever)return;
  const code=fit.cabin.code;
  const leather=["DJ6","9B0","OV5","6A0","6J0","OA1","GMG","GNG","GMJ","GNJ","GPJ"].includes(code)
    ?"9G1.426.069.20":["DK4","A11","DM5","7J0","N12"].includes(code)?"9G1.426.069.06":"";
  const finish:Partial<Record<FrontFit["cabin"]["code"],string>>={
    A11:"DLC","7J0":"DLE",N12:"GLF","9B0":"DLD",DJ6:"DLD","6A0":"DLF",OV5:"DLF",
    "6J0":"DLJ",OA1:"GHF",GMG:"GHF",GNG:"GHF",GMJ:"GHF",GNJ:"GHF",GPJ:"GHF",
  };
  const number=pdk?(suede?"9G1.426.069.252W0":leather+(finish[code]??""))
    :suede?"981.424.075.122W0":"981.424.075.208YR";
  return {name:(pdk?"PDK 选挡杆":"Spyder 六速换挡杆")+"及皮套 · "+(suede?"Alcantara":"真皮"),
    pos:(pdk?"701-001 · 4 · 250":"701-000 · 4 · 480")+(suede?(pdk?" · XLN":" · XLM"):""),
    oem:number,oldSeed:oldLever};
}

// The cabin fill sits just 10 cm from the switch bank. Limit only its near-field glare.
function limitGlare(mat:THREE.MeshStandardMaterial) {
  if(mat.onBeforeCompile===softFill)return;
  mat.onBeforeCompile=softFill;
  mat.needsUpdate=true;
}
const softFill: THREE.MeshStandardMaterial["onBeforeCompile"] = shader=>{
  const lights=THREE.ShaderChunk.lights_fragment_begin.replace(
    "getPointLightInfo( pointLight, geometryPosition, directLight );",
    line=>line+" directLight.color = min(directLight.color, vec3(1.8));");
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_fragment_begin>",lights);
};

function texture(w:number,h:number) {
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}
function face(t:THREE.CanvasTexture,bg:string,fg:string) {
  const c=t.image.getContext("2d")!;
  c.resetTransform();
  c.fillStyle=bg;c.fillRect(0,0,t.image.width,t.image.height);
  c.fillStyle=c.strokeStyle=fg;c.textAlign="center";c.textBaseline="middle";
  c.lineJoin=c.lineCap="round";
  t.needsUpdate=true;
  return c;
}
function legend(t:THREE.CanvasTexture,pdk:boolean) {
  const c=face(t,"#bfc1c4","#16171b");
  c.lineWidth=14;
  c.font="bold 90px Arial";
  if(pdk) {
    c.beginPath();c.moveTo(252,142);c.lineTo(252,618);c.lineTo(150,618);c.lineTo(150,394);c.stroke();
    [..."PRND"].forEach((v,i)=>c.fillText(v,342,142+158*i));
    c.fillText("+",150,337);c.fillText("M",83,516);c.fillText("−",150,681);
  }else{
    c.beginPath();c.moveTo(64,106);c.lineTo(64,224);c.lineTo(436,224);
    for(const x of [188,312,436]) {c.moveTo(x,106);c.lineTo(x,342)}
    c.stroke();
    [..."R135"].forEach((v,i)=>c.fillText(v,64+124*i,63));
    [..."246"].forEach((v,i)=>c.fillText(v,188+124*i,392));
  }
}
function switches(t:THREE.CanvasTexture,fit:FrontFit,icons:HTMLCanvasElement) {
  const c=face(t,"#101114","#f0f0ee");
  const sp=fit.version==="spyder", gts=fit.version==="boxster-sport"&&fit.inlet==="011";
  c.setTransform(8,0,0,8,448,1360);
  const key=(x:number,y:number,paint:()=>void)=>{
    c.save();c.translate(x,-y);c.rotate(Math.sign(x)*.075);
    c.lineWidth=.54;c.font="bold 3.1px Arial";
    paint();c.restore();
  };
  const icon=(x:number,y:number,w:number,h:number,size:number)=>{
    c.drawImage(icons,x,y,w,h,-size/2,-size*h/w/2,size,size*h/w);
  };
  key(-32.9,140.4,()=>icon(2,177,46,11,13));
  if(fit.chrono || sp || gts)key(-31.6,123.5,()=>{
    c.fillText("SPORT",0,-1.6);c.fillText("PLUS",0,1.7);
  });
  if(fit.pasm || gts)key(-30.2,106.8,()=>icon(112,151,15,28,4.6));
  key(-28.9,90.1,()=>{
    c.fillText("PSM",0,-1.6);c.fillText("OFF",0,1.7);
  });
  key(33.1,140.5,()=>{
    c.beginPath();c.moveTo(-6,1);c.lineTo(-5,-.3);c.lineTo(-2,-.8);
    c.quadraticCurveTo(.5,-4,3,-1.1);c.lineTo(5.7,-.7);c.lineTo(6,1.8);
    c.lineTo(-5,1.8);c.closePath();c.moveTo(4.2,-2.1);c.lineTo(6.4,-3.5);c.stroke();
  });
  if(sp||gts||fit.sportExhaust)key(31.7,123.5,()=>icon(88,185,40,22,12));
  if(!sp)key(30.2,106.7,()=>{
    c.beginPath();c.arc(0,-1,3.1,-2.4,2.9);c.stroke();
    c.fillText("A",0,-1);c.font="bold 2.4px Arial";c.fillText("OFF",0,3.1);
  });
}

function roofSwitch(group:THREE.Group) {
  const down=texture(320,240),up=texture(320,240);
  const add=(name:string,w:number,h:number,r:number,z:number,y:number,color:number,map:THREE.Texture|null=null)=>{
    const shape=new THREE.Shape();
    for(let i=0;i<4;i++)shape.absarc((i===0||i===3?1:-1)*(w/2-r),(i<2?1:-1)*(h/2-r),r,i*Math.PI/2,(i+1)*Math.PI/2);
    const g=new THREE.ExtrudeGeometry(shape,{depth:1.4,bevelSize:.34,bevelThickness:.35,bevelSegments:3,curveSegments:5});
    g.clearGroups();
    const {position:p,uv}=g.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,.5-p.getX(i)/w,.5-p.getY(i)/h);
    g.rotateX(-Math.PI/2-.289).translate(0,435.7+(z-109.5)*.297+y,z).scale(.001,.001,.001);
    const metal=color===0x797b7f;
    const mat=new THREE.MeshStandardMaterial({color,map,metalness:metal?.64:.05,roughness:metal?.42:.62,envMapIntensity:.25});
    const mesh=new THREE.Mesh(g,mat);
    mesh.name="Saddle981__"+name;
    Object.assign(mesh.userData,{garagePartName:bank,bankRoof:true,preserveGarageMaterial:true,ghost:true,shiftFinish:limitGlare});
    group.add(mesh);
  };
  add("frame",21.8,54,3.1,106.5,.1,0x797b7f);
  add("well",18.7,51,2.2,106.5,.33,0x070709);
  add("center",17.4,17.2,1,106.5,.68,0x17181a);
  add("open",17.4,14.6,1.65,122.9,1.1,0xffffff,down);
  add("close",17.4,14.6,1.65,90.1,1.1,0xffffff,up);
  return {down,up};
}


export function prepareShift(root:THREE.Group,details:THREE.Group) {
  const original=root.getObjectByName(lever);
  if(!(original instanceof THREE.Mesh) || !root.getObjectByName(bank))return;
  const keys=texture(896,1088),h=texture(512,448),gear=texture(512,768),gate=texture(1024,1152);
  const anchor=[original.material].flat()[0] as THREE.MeshStandardMaterial;
  anchor.addEventListener("dispose",()=>{for(const t of [keys,h,gear,gate])t.dispose()});
  legend(h,false);legend(gear,true);
  const c=face(gate,"#0d0e10","#dfdfdc");
  c.lineWidth=6.4;c.lineCap="square";c.lineJoin="round";
  const marks:Record<string,number[][]>={
    P:[[0,25],[0,0],[26,0],[30,4],[30,12],[26,15],[0,15]],
    R:[[0,25],[0,0],[26,0],[30,4],[30,11],[26,14],[0,14],[21,14],[30,25]],
    N:[[0,25],[0,0],[3,0],[27,25],[30,25],[30,0]],
    D:[[0,0],[24,0],[29,4],[29,21],[24,25],[0,25],[0,0]],
    M:[[0,25],[0,0],[4,0],[15,23],[26,0],[30,0],[30,25]],
    "+":[[1,12],[29,12],[15,12],[15,0],[15,24]],
    "−":[[2,12],[28,12]]
  };
  const mark=(s:string,x:number,z:number)=>{
    c.beginPath();
    for(const [u,v] of marks[s])c.lineTo(512+x*1024/132+u-15,(322-z)*1152/164+v-12);
    c.stroke();
  };
  [..."PRND"].forEach((ch,i)=>mark(ch,50.8-.67*i,289-i*13.5));
  ["+","M","−"].forEach((ch,i)=>mark(ch,-49.4+.65*i,262-i*15.5));
  root.updateWorldMatrix(true,true);
  const v=new THREE.Vector3();
  root.traverse(obj=>{
    if(!(obj instanceof THREE.Mesh))return;
    const key=obj.name;
    if(key===consoleKey+"041__01")obj.userData.shiftFinish=limitGlare;
    if(!shiftOwner(key)&&key!==badge&&key!==plate)return;
    if(shifter.has(key)||key===plate)obj.userData.shiftPDK=false;
    const lamp=strip.has(key)&&(key.startsWith(source)||["108","115","128","146","335"].some(n=>key===part+n));
    const lip=["160","161","162","164","167","173","274","280","283","284","285","286"].some(n=>key===part+n);
    const map=key===cap?h:strip.has(key)&&!lamp&&!lip&&key!==bank?keys:null;
    if(map){
      const g=obj.geometry.clone(),p=g.getAttribute("position"),uv=[];
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).multiplyScalar(1000);
        if(map===h)uv.push(.5-(v.x-5)/24,.5+(v.z-226)/24);
        else uv.push(.5-v.x/112,(v.z-34)/136);
      }
      g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));obj.geometry=g;
    }
    obj.userData.shiftFinish=(mat:THREE.MeshStandardMaterial,fit:FrontFit)=>{
      limitGlare(mat);
      mat.map=map;mat.emissiveMap=mat.normalMap=mat.roughnessMap=mat.metalnessMap=null;
      mat.vertexColors=false;
      if(key===badge){
        mat.color.setHex(0x77787a);
        mat.metalness=.68;mat.roughness=.43;mat.envMapIntensity=.19;
      }else if(lip || lamp || key===bank){
        const inactive=key===part+"146"||key===source+"125"||
          (key===part+"115"||key===source+"123")&&!fit.chrono&&fit.version!=="spyder"&&fit.inlet!=="011";
        mat.color.setHex(lip?0x696a70:lamp&&!inactive?0x381313:0x09090b);
        mat.metalness=lip?.77:.06;mat.roughness=lip?.34:.62;mat.envMapIntensity=lip?.26:.08;
      }else if(key===grip||key===boot) leather(mat,fit);
      else {
        mat.color.setHex(map?0xffffff:key===lever?0xb6b7ba:0x1b1c1f);
        mat.metalness=key===lever?.64:.05;mat.roughness=key===lever?.42:.68;
        mat.envMapIntensity=key===lever?.33:.08;
      }
    };
  });


  details.applyMatrix4(root.matrixWorld.clone().invert());
  details.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    if(m.name.startsWith("Letter981__")){
      Object.assign(m.userData,{garagePartName:badge,ghost:true,preserveGarageMaterial:true,
        shiftPDK:m.name==="Letter981__Boxster",
        shiftFinish:(mat:THREE.MeshStandardMaterial)=>{
          limitGlare(mat);
          mat.color.setHex(0x56575b);mat.metalness=.92;mat.roughness=.23;mat.envMapIntensity=.37;
        }});
      return;
    }
    const tag=m.name.slice("Shift981__".length);
    const cover=["gate","bezel","well","slide"].includes(tag);
    const silver=tag==="slide" || tag==="bezel" || tag==="stem" || tag==="sleeve";
    const map=tag==="gate"?gate:tag==="position"?gear:null;
    Object.assign(m.userData,{shiftPDK:true,garagePartName:cover?plate:lever,preserveGarageMaterial:true,ghost:true,
      shiftFinish:(mat:THREE.MeshStandardMaterial,fit:FrontFit)=>{
        limitGlare(mat);
        if(tag==="grip")return leather(mat,fit);
        mat.map=map;
        mat.color.setHex(map?0xffffff:tag==="bezel"?0x68696d:tag==="slide"?0x77797b:silver?0xa3a5aa:0x0c0d10);
        mat.envMapIntensity=silver?.26:.07;mat.metalness=silver?.71:.08;mat.roughness=silver?.38:.62;
      }});
  });
  function leather(mat:THREE.MeshStandardMaterial,fit:FrontFit) {
    mat.color.set(fit.shiftSuede?"#191a1b":fit.cabin.primaryHex);
    mat.roughness=fit.shiftSuede?.94:.61;mat.metalness=0;mat.envMapIntensity=.12;
  }
  const {down,up}=roofSwitch(details);
  const icons=document.createElement("canvas");
  icons.width=icons.height=256;
  const sheet=new Image();
  let current:FrontFit|undefined;
  sheet.onload=()=>{
    const ctx=icons.getContext("2d")!;
    ctx.drawImage(sheet,0,0);
    const image=ctx.getImageData(0,0,256,256),pixels=image.data;
    for(let i=0;i<pixels.length;i+=4){
      pixels[i+3]=pixels[i];
      pixels[i]=pixels[i+1]=pixels[i+2]=244;
    }
    ctx.putImageData(image,0,0);
    face(down,"#17181a","#fff").drawImage(icons,181,227,60,25,66,80,188,78);
    face(up,"#17181a","#fff").drawImage(icons,181,195,60,26,66,77,188,84);
    if(current)switches(keys,current,icons);
  };
  sheet.src=new URL("../assets/console-981-v19.png",import.meta.url).href;
  anchor.addEventListener("dispose",()=>{sheet.onload=null;down.dispose();up.dispose()});
  root.add(details);
  let previous="";
  return (fit:FrontFit)=>{
    const sig=[fit.version,fit.inlet,fit.pasm,fit.sportExhaust,fit.chrono].join(":");
    if(previous===sig)return;
    current=fit;
    switches(keys,fit,icons);
    previous=sig;
  };
}
