import * as THREE from "three";
import { grilleColours } from "./console-cluster-981";
import type { FrontFit } from "./exterior-981";

const panel="Cabin__dashboard__dashboard__interior_", src="Cabin__dashboard__Source__hq_body_116_T__part_";
const strip=panel+"041__01__分块", driver=strip+"01", inner=strip+"02", cup=strip+"03_04_05", passenger=strip+"06";
const bridge=panel+"064__corrected__part_002", behind=panel+"083__01__part_001", end=panel+"083__01__part_020";
const left=src+"028",right=src+"027",cap=panel+"demisterCap";
const slots=[panel+"083__01__part_009",panel+"083__01__part_008"];
const owners=new Map([[bridge,driver],[behind,driver],[end,cup],[slots[0],left],[slots[1],right]]);
const standard=new Map([
  [driver,["1","驾驶侧外装饰条 · 带照明","381.02","381.02"]],
  [inner,["2","驾驶侧内装饰条","383.01","383.01"]],
  [cup,["6","双杯座饮料架","194.01","194.02"]],
  [passenger,["7","副驾驶侧装饰条","388.00","388.01"]],
]);
const seed=(ref:string)=>"981-991552"+(ref===passenger?"38700":standard.get(ref)![2].replace(".",""));
export const stockTrim=(ref:string,skus:readonly string[])=>standard.has(ref) && skus.length===1 && skus[0]===seed(ref);
export const inlays={
  XVP:"真皮",XGB:"高光碳纤维",XHE:"桃花心木",XYD:"拉丝铝",XDM:"涂漆","893":"黑色拉丝铝",
};
export const trimChoices=Object.fromEntries(Object.entries(inlays).map(([code,name])=>[code,"仪表板装饰条 · "+name]));
const paints=new Set("041 84A 1S1 B9A C9Z M7S M8S M8Z M8Y M3X M5X M5R 5P1 M7Z M7T C9A".split(" "));
const spyPaints=new Set("041 84A 1S1 M7S M7Z C9A C9X M5J M7U S9R".split(" "));
export function trimAllowed(fit:FrontFit,code:string|null){
  const spy=fit.version==="spyder";
  if(code==="XHE")return !spy;
  if(code==="XDM")return (spy?spyPaints:paints).has(fit.paintKey);
  return true;
}
export function trimOwner(ref:string,fit:FrontFit){
  const owner=owners.get(ref)??ref;
  if(fit.dashTrim && standard.has(owner))return cup;
  return owner===ref?undefined:owner;
}
const leatherCodes: Partial<Record<FrontFit["cabin"]["code"],string>> = {
  A11:"A11", DK4:"A11", DSP:"A11", DJS:"A11", DSN:"A11", DJ6:"9B0", "9B0":"9B0",
  "7J0":"7J0", DM5:"7J0", DTO:"7J0", OV5:"6A0", "6A0":"6A0", "6J0":"6J0",
  OA1:"OA1", GMJ:"OA1", GNJ:"OA1", GPJ:"OA1", GMG:"OD4", N12:"N12",
};

function leatherCode(fit:FrontFit){
  if(fit.version==="spyder")return fit.cabin.code==="N12"?"N12":"A11";
  return leatherCodes[fit.cabin.code] ?? "";
}

function leatherTint(fit:FrontFit){
  const code=leatherCode(fit);
  if(code==="A11")return "#1a1a1c";
  if(code==="OD4" || fit.cabin.code==="DTO")return fit.cabin.secondaryHex;
  return fit.cabin.primaryHex;
}

const fixedInlays={XGB:"980.21BX3",XHE:"980.22S65",XYD:"980.23U03","893":"281.90OR2"};
export function trimPart(ref:string,fit:FrontFit){
  const item=standard.get(ref),pr=fit.dashTrim,spy=fit.version==="spyder",figure="809-005 · ";
  if(item){
    const oldSeed=seed(ref);
    if(pr){
      const code=pr==="XVP"?leatherCode(fit):"";
      const number=pr==="XVP" ? (code?"980.20"+code:"") :
        pr==="XDM" ? (trimAllowed(fit,pr)?(spy || fit.paintKey==="C9A"?"980.24":"980.19")+fit.paintKey:"") :
        fixedInlays[pr];
      const verify=pr==="XVP" && !spy && (fit.cabin.code==="7J0" || fit.cabin.code==="9B0");
      return {name:"仪表板装饰条套装（含饮料架） · "+inlays[pr],pos:figure+"8 · 098 · "+pr+(pr==="XDM"?" · "+fit.paintKey:""),
        oem:number?"991.552."+number:"",oldSeed,
        alternate:!number?"此配色的订购号待核对":verify?"按所选颜色显示；目录中 CZ 重复、UZ 未列，订购前核对车辆数据":undefined};
    }
    return {name:item[1],pos:figure+item[0]+" · 098 · V08",oem:"991.552."+item[spy?3:2]+"V08",oldSeed};
  }
  if(ref===left || ref===right){
    const l=ref===left, leather=spy || fit.cabin.upholstery==="leather" || fit.cabin.layout==="gts";
    return {name:(l?"左":"右")+"前风挡除霜器饰件",pos:figure+"16"+(leather?" · 981":""),
      oem:leather?"981.552."+(l?"375":"376")+".00"+grilleColours(fit)[0]:"",oldSeed:"981-98155237"+(l?"5":"6")+"00",
      alternate:leather?"":"本图仅列真皮仪表板，标准内饰件号待核对"};
  }
  if(ref===cap+"L" || ref===cap+"R"){
    const l=ref===cap+"L";
    return {name:(l?"左":"右")+"除霜器管道检修盖",pos:figure+"9",oem:"991.552."+(l?"711":"712")+".00"};
  }
}

// Stations fitted to the V19 lip, in mm. Access cover profile follows the workshop manual, p. 2714.
function demister(root:THREE.Group,side:number){
  const frame=root.getObjectByName(side>0?left:right),duct=root.getObjectByName(slots[side>0?0:1]);
  if(!(frame instanceof THREE.Mesh) || !(duct instanceof THREE.Mesh) ||
    frame.geometry.getAttribute("position").count!==200 || duct.geometry.getAttribute("position").count!==8)return;
  const near=[[145,779,773],[209,779,766],[277,777,756],[343,775,744],[417,771,727],[469,769,714]];
  const far=[[145,780,797],[209,779,790],[281,777,778],[346,775,764],[421,771,745],[469,768,733]];
  function station(u:number,v:number,h:number){
    const n=Math.min(4,Math.floor(u));
    const at=(a:number[][],axis:number)=>THREE.MathUtils.lerp(a[n][axis],a[n+1][axis],u-n);
    const axis=(i:number)=>THREE.MathUtils.lerp(at(near,i),at(far,i),v);
    return new THREE.Vector3(axis(0)*side,axis(1)+h,axis(2)).multiplyScalar(.001);
  }
  function surface(inv:THREE.Matrix4){
    const p:number[]=[];
    return {
      strip(u0:number,u1:number,cross:number[][]){
        for(let j=1;j<cross.length;j++){
          const [v,h]=cross[j-1],[w,k]=cross[j];
          const a=station(u0,v,h),b=station(u1,v,h),c=station(u1,w,k),d=station(u0,w,k);
          for(const pt of [a,b,c,a,c,d])p.push(...pt.clone().applyMatrix4(inv).toArray());
        }
      },
      seal(u:number,cross:number[][]){
        const contour=cross.map(([v,h])=>new THREE.Vector2(v,h));
        for(const tri of THREE.ShapeUtils.triangulateShape(contour,[])){
          for(const i of tri)p.push(...station(u,cross[i][0],cross[i][1]).applyMatrix4(inv).toArray());
        }
      },
      geometry(){
        const g=new THREE.BufferGeometry();
        g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
        g.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(2*p.length/3),2));
        g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();g.addGroup(0,p.length/3,0);
        return g;
      }
    };
  }
  const channel=surface(duct.matrixWorld.clone().invert());
  const trough=[[-.16,-6],[.04,-13],[.19,-25],[.75,-28],[.96,-14],[1.16,-6]];
  channel.seal(0,trough);channel.seal(5,trough);
  const rib=[[0,-10],[.09,-4],[.91,-4],[1,-10],[.91,-19],[.09,-19],[0,-10]];
  for(let i=0;i<5;i++){
    channel.strip(i,i+1,trough);
    const count=[6,8,7,8,5][i];
    for(let j=0;j<count;j++){
      const u=i+(j+.5)/count;
      channel.strip(u-.013,u+.013,rib);
      channel.seal(u-.013,rib);channel.seal(u+.013,rib);
    }
  }
  duct.geometry=channel.geometry();
  const plate=surface(frame.matrixWorld.clone().invert());
  const profile=[[-.22,-.9],[-.22,.32],[-.18,.78],[-.03,.82],[.08,.4],[.08,-1.4],[-.22,-.9]];
  for(const [a,b] of [[1.94,2],[2,3],[3,3.05]])plate.strip(a,b,profile);
  plate.seal(1.94,profile);plate.seal(3.05,profile);
  const lid=new THREE.Mesh(plate.geometry(),new THREE.MeshStandardMaterial({side:THREE.DoubleSide}));
  lid.name=lid.userData.garagePartName=cap+(side>0?"L":"R");
  lid.userData.preserveGarageMaterial=true;lid.userData.ghost=true;
  frame.add(lid);
  return lid;
}

function finishMap(map:THREE.CanvasTexture,pr:FrontFit["dashTrim"]){
  const canvas=map.image,c=canvas.getContext("2d")!,w=canvas.width,h=canvas.height;
  c.fillStyle=pr==="XGB"?"#151618":pr==="XHE"?"#582e20":pr==="893"?"#36373b":pr==="XYD"?"#a0a3a7":"#ffffff";
  c.fillRect(0,0,w,h);
  let seed=809005;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  if(pr==="XGB"){
    for(let j=0;j<h;j+=8)for(let i=0;i<w;i+=8){
      const vertical=((i+j)/8)%4<2;
      for(let k=0;k<8;k++){
        const a=[.05,.16,.24,.19,.20,.15,.1,.04][k]*(vertical?1:.56);
        c.fillStyle="rgba(206,212,218,"+a+")";
        c.fillRect(i+(vertical?k:0),j+(vertical?0:k),vertical?1:8,vertical?8:1);
      }
    }
  }else if(pr==="XHE" || pr==="893" || pr==="XYD"){
    const wood=pr==="XHE";
    for(let y=-15;y<h+15;y++){
      const offset=rand()*3;
      c.beginPath();
      for(let x=0;x<=w;x+=8){
        const curve=wood?6*Math.sin(x*Math.PI*2/w+y*.032)+3*Math.cos(x*Math.PI*6/w+y*.021):0;
        c.lineTo(x,y+curve+offset);
      }
      c.strokeStyle=rand()<.5?"rgba(255,237,216,.12)":"rgba(12,8,7,.22)";
      c.lineWidth=wood ? .7 : 1;c.stroke();
    }
  }else if(pr==="XVP"){
    c.fillStyle="rgba(0,0,0,.074)";
    for(let i=0;i<w*h*.27;i++)c.fillRect(rand()*w,rand()*h,1.3,1.6);
  }
  map.needsUpdate=true;
}

export function prepareTrim(root:THREE.Group){
  root.updateWorldMatrix(true,true);
  const extra=[demister(root,1),demister(root,-1)].filter((m):m is NonNullable<typeof m>=>!!m);
  const canvas=document.createElement("canvas");
  canvas.width=1024;canvas.height=256;
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;map.wrapS=map.wrapT=THREE.RepeatWrapping;
  const housing=root.getObjectByName(driver);
  if(housing instanceof THREE.Mesh)[housing.material].flat()[0].addEventListener("dispose",()=>map.dispose());
  const glare=root.getObjectByName("Cabin__console__centerConsole__interior_041__01")?.userData.shiftFinish;
  root.traverse(m=>{
    if(!(m instanceof THREE.Mesh))return;
    const n=m.name;
    const band=n.startsWith(strip),slot=slots.includes(n),cover=n.startsWith(cap),lip=n===left||n===right;
    if(!band && !slot && !cover && !lip && !owners.has(n))return;
    if(band){
      const g=m.geometry.clone(),p=g.getAttribute("position"),v=new THREE.Vector3(),uv=[];
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
        uv.push(-v.x/.32,(v.y+.26*v.z)/.08);
      }
      g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      m.geometry=g;
    }
    m.userData.trimFinish=(mat:THREE.MeshStandardMaterial,fit:FrontFit,paint:string|null|undefined)=>{
      const pr=fit.dashTrim;
      mat.normalMap=mat.roughnessMap=mat.metalnessMap=mat.emissiveMap=null;
      mat.vertexColors=false;
      mat.map=band?map:null;
      if(band){
        glare?.(mat);
        mat.color.set(pr==="XDM"?paint??"#727477":pr==="XVP"?leatherTint(fit):pr?"#ffffff":"#9b9da1");
        mat.metalness=(!pr || pr==="XYD" || pr==="893") ? .74 : .07;
        mat.roughness=pr==="XVP" ? .64 :pr==="XGB"||pr==="XHE"||pr==="XDM" ? .22 :.4;
        mat.envMapIntensity=.33;
      }else{
        const upper=fit.version==="spyder" && fit.cabin.code!=="N12"?"#19191b":fit.cabin.primaryHex;
        mat.color.set(slot?"#111215":cover?"#24262a":lip?upper:n===bridge?"#292a2d":"#111215");
        mat.roughness=slot ? .93 :n===bridge ? .48 :.72;
        mat.metalness=.03;mat.envMapIntensity=.12;
        if(slot || cover)mat.side=THREE.DoubleSide;
      }
    };
  });
  let previous:FrontFit["dashTrim"]|undefined;
  return {extra,update(fit:FrontFit){
    if(previous===fit.dashTrim)return;
    previous=fit.dashTrim;
    finishMap(map,previous);
  }};
}
