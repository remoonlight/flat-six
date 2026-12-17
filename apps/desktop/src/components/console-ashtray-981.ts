import * as THREE from "three";

const unit = "Cabin__console__centerConsole__interior_";
const shell = unit+"ashtray", cup = unit+"ashtrayInsert", igniter = unit+"lighter", sleeve = unit+"sleeve";
export const smokerParts = new Map([
  [shell,{name:"烟灰缸 · 暗黑 / 高光铬",pos:"809-020 · 9 · 583 · DML",oem:"991.553.141.02DML"}],
  [cup,{name:"烟灰缸内芯",pos:"809-020 · 10 · 583 · 1E0",oem:"991.553.341.011E0"}],
  [igniter,{name:"点烟器",pos:"903-005 · 14 · 583 · A05",oem:"970.652.101.00A05"}],
  [sleeve,{name:"点烟器照明张紧套",pos:"903-005 · 15 · 583",oem:"7PP.919.341"}],
]);

function outline(x:number,z:number,w:number,h:number,r:number) {
  const s=new THREE.Shape(),a=x-w/2,b=x+w/2,c=z-h/2,d=z+h/2;
  s.moveTo(a+r,c);s.lineTo(b-r,c);s.quadraticCurveTo(b,c,b,c+r);
  s.lineTo(b,d-r);s.quadraticCurveTo(b,d,b-r,d);
  s.lineTo(a+r,d);s.quadraticCurveTo(a,d,a,d-r);
  s.lineTo(a,c+r);s.quadraticCurveTo(a,c,a+r,c);
  return s;
}

function recess(i:number) {
  const p=new THREE.Shape(),l=-29+i,r=29-i,b=-29+i,t=24-i;
  p.moveTo(l+7,b);p.lineTo(r-7,b);p.quadraticCurveTo(r,b,r,b+7);
  p.lineTo(r,-10-i);p.quadraticCurveTo(r,-8-i,r-2,-8-i);
  p.absarc(10,10,18+i,-Math.PI/2,-Math.PI,true);
  p.lineTo(-8-i,t-2);p.quadraticCurveTo(-8-i,t,-10-i,t);
  p.lineTo(l+4,t);p.quadraticCurveTo(l,t,l,t-4);
  p.lineTo(l,b+7);p.quadraticCurveTo(l,b,l+7,b);
  return p;
}

// Open position from WM 682019. Millimetres in the inclined frame of the original pocket.
export function prepareAshtray(root:THREE.Group){
  const frame=root.getObjectByName(unit+"041__01");
  if(!frame)return;
  const group=new THREE.Group();
  const material=(color:number,roughness=.64,metalness=.03)=>new THREE.MeshStandardMaterial({color,roughness,metalness,envMapIntensity:.34});
  const black=material(0x16171a), insert=material(0x212225), dark=material(0x090a0c,.83);
  const chrome=material(0xc5c8ce,.24,.8), lit=material(0xb97926,.43), ink=material(0xd9dbdf);
  function build(ref:string,label:string,shape:THREE.Shape,top:number,height:number,mat:THREE.MeshStandardMaterial,bevel=.35){
    const geo=new THREE.ExtrudeGeometry(shape,{depth:height,curveSegments:12,bevelEnabled:bevel>0,
      bevelThickness:bevel,bevelSize:bevel,bevelSegments:3});
    geo.rotateX(Math.PI/2);
    const m=new THREE.Mesh(geo,mat);
    m.name="Smoker981__"+label;m.position.y=top;
    Object.assign(m.userData,{garagePartName:ref,preserveGarageMaterial:true,ghost:true,shiftFinish:frame?.userData.shiftFinish});
    group.add(m);
  }
  const rim=new THREE.Shape();
  rim.moveTo(-20,-39);rim.quadraticCurveTo(-33,-38,-34,-28);rim.lineTo(-40,45.6);
  rim.quadraticCurveTo(0,39.4,40,45.6);rim.lineTo(34,-28);rim.quadraticCurveTo(33,-38,20,-39);
  rim.quadraticCurveTo(0,-42,-20,-39);
  rim.holes.push(outline(0,-2,62,60,9));
  build(shell,"rim",rim,.45,4,black,.76);
  const well=outline(0,-2,65,63,10);
  well.holes.push(outline(0,-2,62,60,9));
  build(shell,"well",well,-3.8,27.5,dark,.18);
  build(shell,"base",outline(0,-2,65,63,10),-31.6,1.5,black);
  build(shell,"shutter",outline(0,34.5,70,10,2),3.4,2.4,black,.6);
  build(shell,"handle",outline(0,31,66,1.8,.9),4.3,1.6,chrome,.4);

  const bin=recess(0);
  bin.holes.push(recess(2.3));
  build(cup,"wall",bin,.6,29,insert,.55);
  build(cup,"floor",recess(0),-28.6,2,dark);
  build(cup,"bridge",outline(-13,-17,26,2,1),-3,25,insert);
  build(cup,"rest",outline(13,-11,14,4,1),-4,24,insert);
  build(cup,"snuffer",outline(13,-11,11,3,1),-3.5,1,chrome,.12);

  const disk=(r:number)=>{
    const s=new THREE.Shape();s.absarc(10,10,r,0,Math.PI*2,false);return s;
  };
  const ring=(radius:number,hole:number)=>{
    const s=disk(radius);s.holes.push(disk(hole));return s;
  };
  const mount=new THREE.Shape();
  mount.moveTo(-6.8,26);mount.lineTo(30,26);mount.lineTo(30,-6.8);
  mount.absarc(10,10,16.8,-Math.PI/2,-Math.PI,true);mount.lineTo(-6.8,26);
  mount.holes.push(disk(13));
  build(shell,"mount",mount,1,31,black,.42);
  build(sleeve,"barrel",ring(12.5,10.9),2.2,30,dark,.18);
  build(sleeve,"light",ring(13.6,11.9),2.9,1.3,lit,.2);
  build(igniter,"plunger",disk(9.3),3,28,chrome,.25);
  build(igniter,"collar",ring(11,9.6),3.3,1.6,chrome,.1);
  build(igniter,"knob",disk(9.8),7.5,4.3,black,.85);
  build(igniter,"face",disk(8.3),8.4,.6,dark,.12);
  build(igniter,"cigarette",outline(9.5,7.8,8,1.25,.3),8.59,.1,ink,.04);
  build(igniter,"ember",outline(14.8,7.8,1,1.25,.3),8.59,.1,ink,.04);
  const smoke=new THREE.Shape();
  smoke.moveTo(14.4,9.4);smoke.bezierCurveTo(11,12,15.4,12,12.8,15);
  smoke.bezierCurveTo(17,13,12.7,11.7,15.4,9.4);smoke.closePath();
  build(igniter,"smoke",smoke,8.59,.1,ink,.04);

  root.updateWorldMatrix(true,false);
  group.scale.setScalar(.001);group.position.set(0,.406,0);
  group.rotation.x=-Math.atan(.317);
  group.applyMatrix4(root.matrixWorld.clone().invert());
  root.add(group);
  return group;
}
