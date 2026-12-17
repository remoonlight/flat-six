import * as THREE from "three";
import type { FrontFit } from "./exterior-981";

const unit = "Cabin__console__centerConsole__interior_";
const part = (id: number) => unit + "009__01__part_" + String(id).padStart(3,"0");
const dash = "Cabin__dashboard__Source__hq_body_116_T__part_";
const screen = unit+"091__01", ac = unit+"006__01", head = part(230);
const volume = part(82), tune = part(361);
const owners = new Map<string,string>();
function assign(owner: string, spans: (number | [number,number])[], ...extra: string[]) {
  for (const span of spans) {
    const [a,b] = typeof span === "number" ? [span,span] : span;
    for (let i=a;i<=b;i++) owners.set(part(i),owner);
  }
  for (const ref of extra) owners.set(ref,owner);
}

// V19 interleaves console, shifter and switch strips in 009. The two knurled knobs are separate PET parts.
assign(volume, [[30,49],[51,54],[59,64],[67,72],[74,79],[82,92],[94,97],[100,107],
  [109,114],[116,125],[130,131],[133,140],[142,145]]);
assign(tune, [[300,303],[305,312],[314,315],[319,334],[336,341],[343,344],[346,349],
  [351,361],[364,371],[373,376],[379,388],[390,409]]);
assign(head, [8,15,17,20,[22,23],25,[27,28],93,[98,99],[126,127],129,132,141,[147,157],
  170,[174,178],[180,182],[184,216],[224,228],[230,262],[264,266],[268,272],276,
  [289,299],304,313,[316,318],342,345,350,[410,411],413,[415,416],419,422,429,[431,432]],screen);
assign(ac, [[5,6],[9,14],16,[18,19],21,24,26,29,50,[55,58],[65,66],73,[80,81],[158,159],165,
  168,[222,223],279,281,[287,288],[362,363],372,[377,378],389,412,414,[417,418],[420,421],
  [423,428],[433,434]], ac, unit+"010__01", unit+"061__01", "Cabin__dashboard__Source__hq_body_119_T__part_002",
  ...["015","030","031","032","042","085"].map(n=>dash+n));
export const mediaOwner = (key: string) => owners.get(key);

type MediaPart = { name:string; oem:string; pos:string; alternate?:string; oldSeed?:string };
function climatePart(f: FrontFit, year: number): MediaPart {
  const auto = f.climate !== "572";
  const base = (auto ? "991" : "981") + ".653." + (f.ventilated ? "205" : f.heated ? "203" : "201") + ".";
  const late = auto ? "17" : "16";
  const suffix = year >= 2016 ? late : year === 2014 || year === 2015 && f.period === "IY1" ? "15"
    : year === 2015 && f.period === "IY2" ? late : "";
  const variants = year === 2015 ? "IY1 " + base + "15 / IY2 " + base + late : "需按车架号分界核对";
  const option = f.ventilated ? "342 + 541" : f.heated ? "342" : "-342";
  return { name: (auto ? "双区自动" : "手动") + "空调操作面板" + (f.ventilated ? " · 座椅通风及加热" : f.heated ? " · 座椅加热" : ""),
    oem: suffix ? base+suffix+"DML" : "", pos: "903-005 · 6 · MY"+year+" · "+(auto ? "573" : "572")+" · "+option,
    alternate: suffix ? (f.climate ? "" : "图示 573 · ")+"DML 暗黑 / 高光铬" : variants, oldSeed: "981-99165320108" };
}
export function mediaPart(key: string, f: FrontFit): MediaPart | undefined {
  const year = f.version === "spyder" ? 2016 : f.year;
  if (key === ac) return climatePart(f,year);
  const cdr = f.media === "696", spyder = f.version === "spyder";
  if (key === volume || key === tune) {
    const left = key === volume;
    const cd = left ? "970.645.929.00" : "970.645.930.00";
    const pcm = left ? "970.642.929.01" : "970.642.930.01";
    const pos = spyder ? (left && !cdr ? "2" : "(2)") : "–";
    return {
      name: (cdr ? "CDR 31" : f.media ? "PCM 3.1" : "收音机") + (left ? " · 左旋钮" : " · 右旋钮"),
      oem: f.media ? (cdr ? cd : pcm) : "",
      pos: "911-000 · " + (spyder && left && !f.media ? "2 / (2)" : pos) + " · 旋钮" + (f.media ? " · "+f.media : ""),
      alternate: f.media ? undefined : "696 CDR 31：" + cd + " / 665 PCM 3.1：" + pcm,
    };
  }
  if (key !== head) return;
  const pos = "911-000 · 1 · MY"+year;
  if (!f.media) return {name:"主机与显示屏", oem:"", pos, alternate:"选择 696 CDR 31 或 665 PCM 3.1 核对主机和旋钮。"};
  if (cdr) {
    const index = 130 + (f.radio === "686" ? 16 : 0) + (f.bluetooth ? 4 : 0) + (f.changer === "692" ? 2 : 0);
    return { name:"CDR 31 收音机与显示屏", oem:"991.645."+index+(year<=2014 ? ".03DML" : ".04DML"),
      pos:[pos,"696",f.radio,f.bluetooth && "619",f.changer].filter(Boolean).join(" · ") };
  }
  const china = f.plate === "075", multi = f.changer === "693";
  const base = { name:"PCM 3.1 显示及操作单元", oem:"",
    pos:[pos,"665",f.navigation && "672",f.radio,f.changer,china && "075",year<2016 && f.period].filter(Boolean).join(" · ") };
  const pending = { ...base, alternate:"需核对导航、广播制式及市场配置，暂不指定件号。" };
  if (year < 2012 || year > 2016 || (china && f.radio)) return pending;
  let family: number;
  if (!f.navigation) {
    if (f.radio === "686" || f.radio === "688" || (spyder && !f.radio)) return pending;
    if (spyder && f.radio === "690") return { ...base,
      alternate:"981 Spyder 图录 991.642.954.04DML 与 991.642.955.04DML 均标 -693，需核对原件。" };
    family = (f.radio === "690" ? 954 : 952) + Number(multi);
  } else if (f.radio === "691") {
    family = multi ? 951 : 950;
  } else if (f.radio) {
    family = { "686":961, "688":962, "690":963 }[f.radio] + (multi ? 3 : 0);
  } else {
    family = china ? (multi ? 975 : 974) : (multi ? 972 : 970);
  }
  const prefix = "991.642."+family+".";
  const short = family < 960;
  if (short && year < 2014) return pending;
  const period = year >= 2016 ? null : f.period;
  if (year === 2014 && family >= 952 && family <= 955) {
    const valid = family === 952 ? "IY1" : "IY2";
    if (period !== valid) return {...base,alternate:"仅查到 "+valid+" "+prefix+"01DML；请核对生产时段。"};
  }
  const versions = short
    ? ["00/X","01/AX","02/BX","03/CX","04/DX"]
    : ["00/X","10/KX","11/LX","12/MX","13/NX","14/PX","15/QX"];
  const first = Math.max(0,year-(short ? 2014 : 2013))*2;
  if (year < 2016 && !period) {
    const pair = versions.slice(first,first+2).map(v=>prefix+v.split("/")[0]+"DML");
    return {...base,alternate:"原件按生产时段核对：IY1 "+pair[0]+" / IY2 "+pair[1]};
  }
  const index = year === 2014 && family === 952 ? 1 : first + Number(period === "IY2");
  const [original,exchange] = versions[index].split("/");
  return {...base,oem:prefix+original+"DML",alternate:"原件参考 · 对应翻新件 "+prefix+exchange+"DML · 订购前核对市场配置"};
}

function atlas(width:number,height:number) {
  const canvas=document.createElement("canvas");
  canvas.width=width; canvas.height=height;
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}
function paintKeys(t:THREE.CanvasTexture, fit:FrontFit) {
  const c=t.image.getContext("2d")!;
  c.setTransform(8,0,0,8,800,512);
  c.fillStyle="#121315"; c.fillRect(-100,-64,200,128);
  c.fillStyle="#aeb0b4"; c.textAlign="center"; c.textBaseline="middle";
  c.font="bold 3.05px Arial";
  const keys=["TUNER","MEDIA","TEL","SOURCE","INFO",fit.navigation?"NAVI":"",fit.navigation?"MAP":""];
  keys.forEach((text,i)=>c.fillText(text,(i-3)*22.45,-16,18));
  for(const [x,top,bottom] of [[-67,"AUDIO","◁"],[-22.6,"SOUND","▷"],[22.6,"TRIP","CAR"],[67,"BACK","OPTION"]] as const) {
    c.fillText(top,x,-.5,16); c.fillText(bottom,x,13,16);
  }
  c.fillText("⏏",71,-26.5,9);
  c.strokeStyle="#9b9da1";c.lineWidth=.58;
  for(const x of [-46,46]){
    c.beginPath();c.arc(x,43,4.9,.36,Math.PI*2-.36);c.stroke();
    c.beginPath();c.arc(x+4.9,43,.58,0,Math.PI*2);c.fill();
  }
  t.needsUpdate=true;
}

function paintClimate(t:THREE.CanvasTexture,f:FrontFit) {
  const c=t.image.getContext("2d")!;
  c.setTransform(8,0,0,8,800,320);
  c.fillStyle="#101114";c.fillRect(-100,-40,200,80);
  c.textAlign="center";c.textBaseline="middle";
  const auto=f.climate!=="572";
  c.fillStyle="#030508";c.beginPath();c.roundRect(-35,-29,70,20,1.4);c.fill();
  c.strokeStyle="#757577";c.lineWidth=.45;c.stroke();
  c.fillStyle="#b1b9bc";c.font="8.2px monospace";
  if(auto)c.fillText("22.0",-20,-18,22);
  else {
    for(let k=0;k<10;k++){
      c.fillStyle=k<5 ? "#6a9abe" : "#c47771";
      c.fillRect(-28+k*1.9,-17-k*.5,1.35,3+k*.5);
    }
    c.fillStyle="#b1b9bc";
  }
  if(auto)c.fillText("23.0",20,-18,22);
  c.strokeStyle="#777f84";c.strokeRect(-6,-25,12,13);
  for(let i=0;i<6;i++)c.fillRect(-4.5,-14-i*1.7,9,.54);
  c.font="bold 3px Arial";c.fillStyle="#a6a9ab";
  c.fillText("TEMP",-68,-23.5);c.fillText(auto?"TEMP":"",68,-23.5);
  c.font="bold 2.55px Arial";
  c.fillText("A/C",-47,-23.8);c.fillText("OFF",-47,-21.4);
  c.fillText("A/C",-47,-13.7);c.fillText("MAX",-47,-11.3);
  if(auto){c.fillText("AUTO",48,-18.5);c.fillText("SYNC",48,-16);}
  c.lineWidth=.48;c.strokeStyle="#a6a9ab";c.lineCap="round";c.lineJoin="round";
  const line=(...xy:number[])=>{c.beginPath();for(let i=0;i<xy.length;i+=2)c.lineTo(xy[i]!,xy[i+1]!);c.stroke()};
  for(const x of [-65,-26]){
    c.save();c.translate(x,5.4);
    if(x===-65){c.beginPath();c.moveTo(-3,2);c.lineTo(-4.6,-1.9);c.quadraticCurveTo(0,-4,4.6,-1.9);c.lineTo(3,2);c.closePath();c.stroke()}
    else c.strokeRect(-4,-2.6,8,5.2);
    for(const u of [-1.8,0,1.8])line(u,1,u+.3,0,u,-1.5);
    c.restore();
  }
  line(-51,7,-51,5,-48,4,-47,3,-44,3,-43,4,-41,5,-41,7,-51,7);
  line(-48,5.5,-44,5.5,-45,4.6);
  c.save();c.translate(0,3.5);
  for(let n=0;n<4;n++){
    c.beginPath();c.ellipse(1.6,-.8,1.5,1,.28,0,Math.PI*2);c.fill();c.rotate(Math.PI/2);
  }
  c.restore();
  for(const x of [26,46,65]){
    c.save();c.translate(x,5);
    c.beginPath();c.arc(1,-2,.9,0,Math.PI*2);c.fill();
    line(1,-.6,1,1,0,1,-1,3);line(2.6,-1,2.6,2,1,2);
    const y=x===26?-2:x===46?0:2;
    line(-4,y,-1.6,y,-2.3,y-.8);
    c.restore();
  }
  if(f.heated)for(const x of [-54,54]){
    c.save();c.translate(f.ventilated?x*1.12:x,19);
    line(-3,-3,-2.4,2.8,3,2.8,3,1.6,-1.3,1.6,-1.8,-3,-3,-3);
    for(const u of [0,1.4,2.8])line(u,.4,u-.3,-.6,u,-1.6,u-.3,-2.6);
    if(f.ventilated){
      c.fillStyle="#0e1012";c.fillRect(x<0?5.5:-6,-6,.5,11);
      c.translate(x<0?15:-15,0);c.fillStyle="#75a0bb";
      for(let i=0;i<4;i++){
        c.beginPath();c.ellipse(1.6,-.8,1.5,1,.28,0,Math.PI*2);c.fill();c.rotate(Math.PI/2);
      }
    }
    c.restore();
  }
  t.needsUpdate=true;
}

export function prepareMedia(root:THREE.Group) {
  const display=root.getObjectByName(screen);
  if(!(display instanceof THREE.Mesh) || !root.getObjectByName(head))return;
  const keys=atlas(1600,1024), climate=atlas(1600,640);
  const off=atlas(512,256), c=off.image.getContext("2d")!;
  const glass=c.createLinearGradient(80,0,172,256);
  glass.addColorStop(0,"#1a2025");glass.addColorStop(.63,"#0a0e11");glass.addColorStop(1,"#060809");
  c.fillStyle=glass;c.fillRect(0,0,512,256);
  const monitor=[display.material].flat()[0] as THREE.MeshStandardMaterial;
  monitor.addEventListener("dispose",()=>{keys.dispose();climate.dispose();off.dispose()});
  const v=new THREE.Vector3();
  root.updateWorldMatrix(true,true);
  root.traverse(obj=>{
    if(!(obj instanceof THREE.Mesh))return;
    const key=obj.name, target=owners.get(key);
    // This atlas also carries shifter-area legends: keep those faces on their original mesh.
    if(key===unit+"086__01"){
      const g=obj.geometry.clone(),p=g.getAttribute("position"),src=g.index;
      if(!src)return;
      const keep=[];
      for(let i=0;i<src.count;i+=3){
        v.fromBufferAttribute(p,src.getX(i)).applyMatrix4(obj.matrixWorld);
        if(v.z<.29)keep.push(src.getX(i),src.getX(i+1),src.getX(i+2));
      }
      if(keep.length===30){g.setIndex(keep);obj.geometry=g}
      return;
    }
    if(!target)return;
    const knob=target===volume || target===tune;
    const cap=key===part(83)||key===part(84)||key===part(358)||key===part(359);
    const rim=key===part(85)||key===part(360);
    const chrome=rim || key===part(28) || key===part(410) || key===part(228) || key===part(18) || key===part(420) || key===part(222);
    const lcd=key===screen;
    const map=lcd ? off : cap ? keys : knob || chrome || key===head ? null : target===ac ? climate : keys;
    if(map){
      const g=obj.geometry.clone(),p=g.getAttribute("position"),uv=[];
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).multiplyScalar(1000);
        if(lcd)uv.push(.5-v.x/178,(v.y-579.8)/101.17);
        else if(cap)uv.push(.5-v.x/200,.5+((v.y-538)*.986+(v.z-374)*.165-43)/128);
        else uv.push(.5-v.x/200,.5+(target===ac?(v.z-355)/80:(v.y-544)/128));
      }
      g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      obj.geometry=g;
    }
    obj.userData.mediaFinish=(mat:THREE.MeshStandardMaterial)=>{
      mat.map=map; mat.emissiveMap=null;mat.vertexColors=false;
      mat.color.setHex(chrome?0xb1b4b7:map?0xffffff:0x171819);
      mat.envMapIntensity = lcd ? .035 : chrome ? .42 : .1;
      mat.metalness = chrome ? .72 : .04;
      mat.roughness = chrome ? .39 : lcd ? .28 : .7;
    };
  });
  let last="";
  return (fit:FrontFit)=>{
    const signature=[fit.media,fit.navigation,fit.climate,fit.heated,fit.ventilated].join(":");
    if(signature===last)return;
    paintKeys(keys,fit);paintClimate(climate,fit);
    last=signature;
  };
}
