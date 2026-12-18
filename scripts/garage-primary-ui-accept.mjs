import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {_electron as electron} from 'playwright';
const root=path.resolve(import.meta.dirname,'..');
const output=fs.mkdtempSync(path.join(root,'.local','garage-primary-ui-'));
const local=path.join(output,'assets');
const seed=JSON.parse(fs.readFileSync(path.join(root,'data/seed/xray/garage-assemblies.json')));
const expectedLinks=JSON.parse(fs.readFileSync(path.join(root,'data/seed/xray/model-oem-links.seed.json')));
const expectedState=JSON.parse(fs.readFileSync(path.join(root,'data/seed/xray/mesh-state.template.json')));
const existingOem=process.argv.includes('--existing-oem');
if(existingOem){
  fs.mkdirSync(local,{recursive:true});
  fs.writeFileSync(path.join(local,'model-oem-links.json'),JSON.stringify({version:1,links:[]}));
}
for(const rel of ['flat-six/spyder-982.glb',seed.bodyShell.rel,seed.bodyShell.fallbackRel,...seed.assemblies.map(a=>a.glbRel)]){
  const source=path.join(root,'.local',rel);if(!fs.existsSync(source))continue;
  fs.mkdirSync(path.dirname(path.join(local,rel)),{recursive:true});fs.copyFileSync(source,path.join(local,rel));
}
const manifest=JSON.parse(fs.readFileSync(path.join(root,'.local',seed.bodyShell.rel.replace(/\.glb$/,'.manifest.json'))));
assert.equal(manifest.composition,'saved-visible');assert.equal(manifest.supplementMeshes,0);
assert(Object.values(manifest.sourceHashes).every(h=>/^[a-f0-9]{64}$/.test(h)));
const wheelCaps=["左前","右前","左后","右后"].map(corner=>"Exterior__other__"+corner+"轮毂盖");
const paintRef=id=>'Exterior__front-bumper__SM_FrontKit_0000003_MAT_718_Car_Paint_Base_00076_0__part_'+id+'__Car_Paint';
const overlays=['004','005','008','009','010','011','013','015'].map(paintRef);
const exteriorNames=manifest.parts.filter(p=>p.category==='Exterior').map(p=>p.name.replaceAll('.',''));
assert(overlays.every(n=>exteriorNames.includes(n)));
const chassisRef=id=>'Exterior__other__718__GEO_Chassis_SUB0_Part_'+id+'__Car_Paint';
const stopRim='Exterior__rear-bumper__SM_RearKit_0000003_MAT_718_Car_Paint_Base_00076_0__part_011__Car_Paint';
const intakeBase='Exterior__other__718__GEO_Chassis_SUB1_Part_';
const sideKit='Exterior__rear-bumper__SM_RearKit_0000003_MAT_Details_MAT130_0__';
const other='Exterior__other__718__',wiper=s=>other+'GEO_'+s+'_Wiper_',screen=other+'EXT_GLASS_FRONT';
const pad='Exterior__front-trunk__981__crestPad',wiperCap=s=>'Exterior__other__981__wiperCap'+s;
const glazing=[screen,other+'GEO_F_glass',other+'GEO_INNER_GLASS_F'];
const scraps=['015','019','021','023'].map(id=>'Exterior__other__SM_Base_0000003_MAT_718_Car_Paint_Base_00076_0__part_'+id+'__Car_Paint');
const doorRef=(part,side='L')=>'Exterior__other__981__'+part+side+(['handle','kessyStrip','liner','cap','rim'].includes(part)?'__Car_Paint':'');
const doorParts=['handle','liner','cap','corner','lower','mount','baseSeal'].flatMap(p=>['L','R'].map(s=>doorRef(p,s)));
const arch=(key,side='L')=>'Exterior__other__981__arch_'+key+side;
const floorRef=pos=>'Exterior__other__981__floor'+pos;
const axlePlate='Exterior__other__981__axlePlate',rootMarker='Exterior__other__SM_Root_Porsche_718001_MAT_718_Car_Paint_Base_00076_0__Car_Paint';
const tires=[["右前","W2__1529b39_dds_0"],["左前","W2__1529b39_dds_0001"],
      ["右后","TopLevelGroupObject_182__c5ebe6d_dds_0"],["左后","WTopLevelGroupObject_128__1529b39_dds_0"]];
const quarter=left=>'Exterior__rear-bumper__SM_RearKit_0000003_MAT_718_Car_Paint_Base_00076_0__part_'+(left?'006':'005')+'__Car_Paint';
const joined=[...['L','R'].map(s=>'Exterior__other__981__doorAperturePaint__'+s+'__Car_Paint'),...tires.map(([,layer])=>"Exterior__other__"+layer),rootMarker,...scraps,...['L','R'].map(s=>'Exterior__windows__718__GEO_INNER_DOOR_GLASS_'+s),...glazing.slice(1),wiper('R')+'brush',wiper('L')+'SUB1',wiper('R')+'SUB1',
  intakeBase+'014',intakeBase+'015',sideKit+'right_side_details__分块03',sideKit+'left_side_details__分块01',
  chassisRef('014'),chassisRef('018'),stopRim,chassisRef('011'),chassisRef('012'),
  intakeBase+'006',intakeBase+'007',sideKit+'right_side_details__分块01',sideKit+'left_side_details__分块03'];
assert(joined.every(n=>exteriorNames.includes(n)));
const brandRef='Exterior__rear-bumper__SM_RearKit_0000003_MAT_Details_MAT130_0__rear_badge_trim';
const badgeRef='Exterior__other__981__badge';
const expectedExterior=exteriorNames.filter(n=>!overlays.includes(n)&&!joined.includes(n)).length+wheelCaps.length+doorParts.length+18+4+4+6+[badgeRef+'Model',badgeRef+'S',axlePlate,...[1,2,4,5,6,8].map(floorRef),pad,wiperCap("L"),wiperCap("R")].length;
const removedStrip='Cabin__liner__rearCabin__interior_060__01';
const legacyBlades=['Downshift','Upshift'].map(action=>'Cabin__liner__981__pdkPaddle'+action+'__L');
const cabinParts=manifest.parts.filter(p=>p.category==='Cabin' && !legacyBlades.includes(p.name) && p.name!==removedStrip && p.name!=="Cabin__dashboard__airVent__right__combined__assembly__part_035");
const expectedInterior=cabinParts.length;
const env={...process.env,PORSCHE981_DB:path.join(output,'ui.db'),PORSCHE981_LOCAL_ROOT:local,
  PORSCHE981_USER_DATA:path.join(output,'user'),PORSCHE981_HEADLESS:'1',PORSCHE981_OBD_SMOKE:'1',PORSCHE981_SESSION_DENY_LIVE:'1'};
delete env.ELECTRON_RUN_AS_NODE;delete env.VITE_DEV_SERVER_URL;
const errors=[],checks=[];let app;const timer=setTimeout(()=>process.exit(1),180000);
async function state(page){return page.evaluate(()=>{
  const h=document.querySelector('.locator-glb');let f=h[Object.keys(h).find(k=>k.startsWith('__reactFiber$'))],rt;
  for(;f&&!rt;f=f.return)for(let s=f.memoizedState;s&&!rt;s=s.next)if(s.memoizedState?.current?.pickRoot?.traverse)rt=s.memoizedState.current;
  window.__rt=rt;const meshes=[];rt.pickRoot.traverse(o=>{if(o.isMesh)meshes.push({name:o.name,part:o.userData.garagePartName,
    mats:(Array.isArray(o.material)?o.material:[o.material]).map(m=>({reviewed:m.userData.garageInteriorSurface,xray:m.userData.garageXraySurface,color:m.color?.getHexString()}))});});return meshes;
});}
try{
  app=await electron.launch({args:[path.join(root,'apps/desktop')],env,timeout:30000});const page=await app.firstWindow();
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.setViewportSize({width:1480,height:980});
  const front=page.getByRole("button",{name:"前包围",exact:true});
  await front.waitFor();
  await page.waitForFunction(()=>!document.querySelector(".locator-glb-overlay") && document.querySelector(".locator-glb canvas"),null,{timeout:45000});
  await state(page);
  const allParts=JSON.parse(fs.readFileSync(path.join(root,'data/seed/flat-six/exterior-epc.json')));
  const catalog=allParts.filter(r=>!r.model&&['801-070','802-000','802-020','901-004','904-020','905-000'].includes(r.figure)&&r.pr!=='011,XAT');
  const cooling=allParts.filter(r=>!r.model&&r.pr!=='011'&&/^(105|813)-/.test(r.figure));
  const keys=[...new Set(catalog.map(r=>"Front981__"+r.key))].sort();
  const bayFans=['Front981__bayFanL','Front981__bayFanR'];
  const structural=['Front981__beam','Front981__carrier'];
  const installedLamps=['Front981__sideBulb','Front981__sideSocket'];
  const electronics=[...installedLamps,'Front981__sensorInner','Front981__sensorOuter','Front981__temp','Front981__accSensor','Front981__drlModuleL','Front981__drlModuleR'];
  const bumper=keys.filter(key=>!structural.includes(key)&&!electronics.includes(key));
  const model=()=>page.evaluate(()=>{
    const parts=[],shell=[];
    window.__rt.pickRoot.traverse(m=>{
      if(!m.isMesh || m.userData.assemblyId!=="body")return;
      if(m.userData.frontDrlKeys){
        for(const {materialIndex:i,count:faces} of m.geometry.groups){
          const key=m.userData.frontDrlKeys[i],mat=m.material[i];
          if(key)parts.push({key,visible:m.visible,ignored:!!m.userData.pickIgnore,opacity:mat.opacity,glow:mat.emissiveIntensity,faces,region:true});
          else if(m.visible)shell.push(mat.opacity);
        }
        return;
      }
      const mat=Array.isArray(m.material)?m.material[0]:m.material;
      if(m.userData.front981)parts.push({key:m.userData.front981,visible:m.visible,tip:!!m.userData.frontTip,ignored:!!m.userData.pickIgnore,opacity:mat.opacity,glow:mat.emissiveIntensity,geometry:m.geometry.uuid,faces:m.geometry.index?.count??m.geometry.attributes.position.count});
      else if(m.visible)shell.push(mat.opacity);
    });
    return {parts,shell};
  });
  const checkFasciaMounts=async spyder=>{
    const sides=await page.evaluate(()=>{
      const root=window.__rt.pickRoot, boxes=[{},{}];
      const probes=[[486,1629],[507,1656],[510,1664],[511,1688],[511,1718],[510,1660],[511,1704],[469,1571]];
      const solid=boxes.map(()=>probes.map(()=>false));
      root.updateWorldMatrix(true,true);
      root.traverseVisible(m=>{
        const key=m.userData.front981?.slice(10);
        if(!m.isMesh||!key||!/^(sideMount|(rail|corner|mount|wing|film|repeater)[LR])$/.test(key))return;
        const pos=m.geometry.attributes.position,v=m.position.clone();
        if(key.startsWith('rail')){
          const hits=solid[Number(key==='railL')],idx=m.geometry.index;
          const pts=Array.from({length:pos.count},(_,i)=>v.clone().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
          for(let i=0;i<(idx?.count??pos.count);i+=3){
            const [a,b,c]=[0,1,2].map(j=>pts[idx?idx.getX(i+j):i+j]);
            const det=(b.z-c.z)*(a.y-c.y)+(c.y-b.y)*(a.z-c.z);
            if(Math.abs(det)<1e-8)continue;
            for(const [k,[y,z]] of probes.entries()){
              const u=((b.z-c.z)*(y-c.y)+(c.y-b.y)*(z-c.z))/det;
              const w=((c.z-a.z)*(y-c.y)+(a.y-c.y)*(z-c.z))/det;
              if(u>=0&&w>=0&&u+w<=1)hits[k]=true;
            }
          }
        }
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
          const box=boxes[Number(v.x>0)][key]??=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
          for(const [j,value] of [Math.abs(v.x),v.y,v.z].entries()){
            box[j]=Math.min(box[j],value);
            box[j+3]=Math.max(box[j+3],value);
          }
        }
      });
      return {boxes,solid};
    });
    for(const [i,parts] of sides.boxes.entries()){
      assert.deepEqual(sides.solid[i],[false,false,false,false,false,true,true,true],'mount bores, twin slots, window, webs and closed tail');
      const side=i?'L':'R', seat=parts.sideMount, rail=parts['rail'+side];
      assert(seat[0]>0.36&&seat[3]<0.49&&seat[1]>0.5&&seat[2]>1.89,'inner headlamp seat '+side);
      assert(rail[0]>0.76&&rail[1]>0.44&&rail[5]<1.76,'side strip '+side);
      if(!spyder)continue;
      const mount=parts['mount'+side],corner=parts['corner'+side],wing=parts['wing'+side];
      assert(mount[0]<seat[3]&&mount[3]>seat[3]&&mount[2]<seat[5]&&mount[5]>seat[2]);
      assert(corner[0]>0.71&&Math.abs(corner[2]-rail[5])<0.012&&corner[4]>0.51);
      const film=parts['film'+side],marker=parts['repeater'+side];
      assert(wing[1]<0.1&&Math.abs(wing[4]-0.400)<0.001&&wing[5]>1.64);
      const bounds=[marker[1],marker[4],marker[2],marker[5]];
      assert(bounds.every((v,i)=>Math.abs(v-[.489,.533,1.474,1.658][i])<.005),JSON.stringify(bounds));
      for(const edge of [wing,film])assert(marker[1]-edge[4]>.085&&marker[1]-edge[4]<.095,'arch clear of #29 '+side);
    }
  };
  await checkFasciaMounts(false);
  checks.push('WM 631719 side strips: two through bores, twin slots, main window, webs and closed tail on both sides');
  const initial=await model();
  assert(initial.shell.length>100 && initial.shell.every(n=>n<0.2));
  assert.deepEqual([...new Set(initial.parts.map(r=>r.key))].sort(),[...keys,...bayFans].sort());
  assert(initial.parts.every(r=>r.key.startsWith('Front981__plate') ? r.faces===0&&!r.visible&&r.ignored : r.faces>0));
  assert.equal(await page.locator('.front981-list li').count(),43);
  assert.equal(bumper.length,43);
  assert(initial.parts.filter(r=>bayFans.includes(r.key)).every(r=>r.ignored&&!r.visible));
  const checkBayFans=async spyder=>{
    for(const key of bayFans){
      const button=list.locator('[data-model-key="'+key+'"]');
      assert.equal(await button.getAttribute('data-oem'),spyder?'991.624.050.06':'991.624.050.04');
      const price=button.locator('.front981-price');
      if(spyder)assert.equal(await price.innerText(),cny(202.62));
      else assert.equal(await price.count(),0);
      await button.click();
      await page.waitForFunction(key=>{
        const lit=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&!m.userData.pickIgnore&&m.material.emissive?.getHex()===0xb45028)lit.push(m.name);
        });
        return lit.length===1&&lit[0]===key;
      },key,{timeout:4000});
      await button.click();
    }
  };
  const removedPreview=page.getByRole('checkbox',{name:/153/});
  assert.equal(await removedPreview.count(),0);
  assert.equal(await page.locator('[data-model-key="Front981__centre"]').getAttribute('data-oem'),'981.505.569.01');
  assert(initial.parts.some(p=>p.key==='Front981__duct' && p.visible && !p.ignored));
  assert(initial.parts.filter(p=>p.key==='Front981__acc').every(p=>!p.visible && p.ignored));
  for(const key of [...structural,...electronics]){
    assert.equal(await page.locator('[data-model-key="'+key+'"]').count(),0);
    const parts=initial.parts.filter(p=>p.key===key);
    assert(parts.every(p=>p.ignored && (structural.includes(key) ?
      p.visible && p.opacity>0 && p.opacity<0.2 : installedLamps.includes(key) ? p.visible : !p.visible)));
  }
  assert(initial.parts.find(p=>p.key==='Front981__cover').faces/3>50000);
  for(const [key,faces] of Object.entries({upperL:191,lowerL:195,upperR:192,lowerR:195})){
    const parts=initial.parts.filter(p=>p.key==='Front981__'+key&&p.visible);
    assert.deepEqual(parts.map(p=>p.faces/3),[faces],key+' native triangles');
  }
  const checkFloor=async spyder=>{
    const row=page.locator('[data-model-key="Front981__floorFront"]');
    assert.equal(await row.count(),1);
    assert.equal(await row.getAttribute('data-oem'),spyder?'991.504.601.04':'991.504.601.00');
    assert.match(await row.innerText(),/前包围下护板[\s\S]+99150460109/);
    const fx=JSON.parse(fs.readFileSync(path.join(root,'data/seed/fx.json'))).rates_to_cny.EUR;
    assert.equal(await row.locator('.front981-price').innerText(),'¥'+(203.86*fx).toFixed(2));
    assert.equal(await page.locator('[data-model-key="Front981__undertray"]').count(),spyder?1:0);
    const seat=await page.evaluate(()=>{
      const root=window.__rt.pickRoot;root.updateWorldMatrix(true,true);
      const contacts=[[0,1640],[290,1340],[-290,1340],[184,1090],[-184,1090]].map(([x,z])=>({x,z,bore:Infinity,rise:0}));
      let min=Infinity,max=-Infinity,edge=0;
      root.traverseVisible(m=>{
        if(!m.isMesh||m.userData.front981!=='Front981__floorFront')return;
        const p=m.geometry.attributes.position,v=m.position.clone();
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
          min=Math.min(min,v.z);max=Math.max(max,v.z);edge=Math.max(edge,Math.abs(v.x));
          for(const seat of contacts){
            const r=Math.hypot(v.x-seat.x,v.z-seat.z);
            if(r<40){seat.bore=Math.min(seat.bore,r);seat.rise=Math.max(seat.rise,v.y)}
          }
        }
      });
      return {min,max,edge,contacts};
    });
    assert(seat.min>850&&seat.min<880&&seat.edge>580&&seat.edge<620);
    assert(Math.abs(seat.max-(spyder?1804:1822))<0.2);
    assert(seat.contacts.every(c=>c.bore>4&&c.bore<5&&c.rise>62),JSON.stringify(seat));
  };
  await checkFloor(false);
  const checkLip=async()=>{
    const row=page.locator('[data-model-key="Front981__lip"]');
    assert.equal(await row.getAttribute('data-oem'),'981.505.557.00');
    const fx=JSON.parse(fs.readFileSync(path.join(root,'data/seed/fx.json'))).rates_to_cny.EUR;
    assert.equal(await row.locator('.front981-price').innerText(),'¥'+(241.89*fx).toFixed(2));
    const fit=await page.evaluate(()=>{
      const root=window.__rt.pickRoot;
      root.updateWorldMatrix(true,true);
      const cover=new Set(),lip=new Set();
      root.traverseVisible(m=>{
        if(!m.isMesh||!m.userData.frontSupplement)return;
        const key=m.userData.front981;
        if(key!=='Front981__lip'&&key!=='Front981__cover')return;
        const p=m.geometry.attributes.position,v=m.position.clone();
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
          if(v.y>120||v.y<60||v.z<1815)continue;
          (key==='Front981__lip'?lip:cover).add(v.toArray().map(x=>Math.round(x*100)).join(':'));
        }
      });
      const seam=[...lip].filter(p=>cover.has(p)).map(p=>p.split(':').map(x=>Number(x)/100));
      const ends=[[-776,1842.146],[776,1845.25]].map(([x,z])=>
        seam.filter(([a,,b])=>Math.abs(Math.hypot(a-x,b-z)-3.6)<0.03).length);
      return {ends,span:new Set(seam.map(([x])=>Math.floor(x/50))).size};
    });
    assert(fit.span===32&&fit.ends.every(n=>n>=16),JSON.stringify(fit));
  };
  await checkLip();
  const checkApron=sport=>{
    const probes=[];
    for(const side of [-1,1]){
      probes.push({x:side*352,z:2050});
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
        if(Math.max(Math.abs(i),Math.abs(j))===3)probes.push({x:side*(352+i*19),z:2050+j*18});
      }
      if(sport){
        probes.push({x:side*55,z:2165},{x:side*149,z:2157},{x:side*103,z:2161,solid:true});
        continue;
      }
      for(const [r,y,z] of [[70,117,2190],[210,115,2174],[430,109,2122]]){
        for(const t of [0.1,0.25,0.5,0.75,0.9]){
          probes.push({x:side*r,z:z+Math.min(0,side)*r*0.004-64+t*46,h:47+(y-51.5)*t*t*(3-2*t)});
        }
      }
    }
    if(sport)probes.push({x:0,z:2221},{x:0,z:2226,h:101.51},{x:148,z:2208,h:100.42},
      {x:306,z:2181,h:97.4},{x:518,z:2110,h:78.83});
    return checkSkins(probes,sport?['cover','spoiler','lip']:['cover'],sport?6:3);
  };
  const checkSkins=(probes,parts,depth)=>page.evaluate(({probes,parts,depth})=>{
    for(const p of probes)p.hits=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if(!m.isMesh||!m.userData.frontSupplement||!parts.includes(m.userData.front981?.slice(10)))return;
      const p=m.geometry.attributes.position,idx=m.geometry.index;
      const pts=Array.from({length:p.count},(_,i)=>m.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
      for(let i=0;i<(idx?.count??p.count);i+=3){
        const a=pts[idx?idx.getX(i):i],b=pts[idx?idx.getX(i+1):i+1],c=pts[idx?idx.getX(i+2):i+2];
        const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
        if(Math.abs(det)<1e-7)continue;
        for(const q of probes){
          if(q.x<Math.min(a.x,b.x,c.x)-0.001||q.x>Math.max(a.x,b.x,c.x)+0.001)continue;
          const u=((b.z-c.z)*(q.x-c.x)+(c.x-b.x)*(q.z-c.z))/det;
          const v=((c.z-a.z)*(q.x-c.x)+(a.x-c.x)*(q.z-c.z))/det;
          if(Math.min(u,v,1-u-v)>=-0.0001)q.hits.push(u*a.y+v*b.y+(1-u-v)*c.y);
        }
      }
    });
    return probes.filter(p=>p.solid?!p.hits.length:p.h===undefined?p.hits.length:
      !p.hits.length||Math.abs(Math.min(...p.hits)-p.h)>0.2||Math.abs(Math.max(...p.hits)-p.h-depth)>0.2);
  },{probes,parts,depth});
  assert.deepEqual(await checkApron(false),[]);
  checks.push('WM 660319 Fig.2 lower return: 30 sections through both skins, 2 windows and 48 open bores');
  const frontSection=xs=>page.evaluate(xs=>{
    const root=window.__rt.pickRoot;
    root.updateWorldMatrix(true,true);
    let top=-Infinity,chin=false;
    const sections=xs.map(x=>({x,back:Infinity,front:-Infinity,beam:-Infinity}));
    const holes=[-0.355,0.355].map(x=>({x,r:Infinity}));
    root.traverseVisible(m=>{
      const key=m.userData.front981;
      if(!m.isMesh||!key)return;
      if(m.name==='Front981__chin__Car_Paint')chin=key==='Front981__cover';
      if(!['Front981__lip','Front981__foam','Front981__beam','Front981__seal'].includes(key))return;
      const attr=m.geometry.attributes.position,idx=m.geometry.index;
      const pts=Array.from({length:attr.count},(_,i)=>m.position.clone().fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld));
      if(key==='Front981__lip'){
        for(const p of pts)top=Math.max(top,p.y);
        return;
      }
      if(key==='Front981__seal'){
        for(const p of pts)for(const h of holes)h.r=Math.min(h.r,Math.hypot(p.x-h.x,p.y-0.405));
        return;
      }
      for(let i=0;i<(idx?.count??attr.count);i+=3){
        const [a,b,c]=[0,1,2].map(j=>pts[idx?idx.getX(i+j):i+j]);
        if(Math.min(a.y,b.y,c.y)>0.405||Math.max(a.y,b.y,c.y)<0.405)continue;
        const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
        if(Math.abs(det)<1e-12)continue;
        for(const s of sections){
          const u=((b.y-c.y)*(s.x-c.x)+(c.x-b.x)*(0.405-c.y))/det;
          const v=((c.y-a.y)*(s.x-c.x)+(a.x-c.x)*(0.405-c.y))/det;
          if(Math.min(u,v,1-u-v)<-1e-6)continue;
          const z=a.z*u+b.z*v+c.z*(1-u-v);
          if(key==='Front981__beam')s.beam=Math.max(s.beam,z);
          else {s.back=Math.min(s.back,z);s.front=Math.max(s.front,z)}
        }
      }
    });
    return {top,chin,holes,sections};
  },xs);
  const fit=await frontSection([-0.282,-0.141,0,0.141,0.282,0.07,0.21,0.39,0.51]);
  assert(fit.chin&&fit.top>0.115&&fit.top<0.13,'lower painted fascia separate from lip');
  assert(fit.holes.every(h=>h.r>0.024&&h.r<0.027),'both end seals have central bores');
  for(const [i,s] of fit.sections.entries()){
    assert(s.back>=s.beam&&s.back-s.beam<0.001,'absorber to rail at x='+s.x);
    const depth=s.front-s.back;
    assert(i<5?depth>0.01&&depth<0.02:depth>0.08,'blind relief or full depth at x='+s.x);
  }
  checks.push('802-000 #12 independent lip; 802-020 #2 five blind reliefs, rail clearance and #4 paired bores');
  assert.equal(await page.locator('[data-pet-page],.pet-paper,.pet-list').count(),0);
  await page.screenshot({path:path.join(output,'boxster-front.png')});
  const list=page.locator('.front981-list');
  const canvas=page.locator(".locator-glb canvas");
  const config=page.locator('.front981-config');
  const configRows=()=>config.locator('.front981-edit').evaluateAll(rows=>rows.map(r=>r.innerText.replace(/\s+/g,' ').trim()));
  const initialCodes=['009 Boxster S','153 中央散热器','195 70 Ah 蓄电池','250 PDK 双离合变速箱','288 大灯清洗','423 20″ Carrera S 亮黑','551 挡风罩','605 LED 日间行车灯','810 前排脚垫'];
  const vehicleCodes=['008','009','011','981SP'];
  const arrow=config.locator('.front981-arrow');
  const reveal=async()=>{await arrow.hover({timeout:4000});await config.locator('ul').waitFor({state:'visible',timeout:2000})};
  await arrow.waitFor({state:'visible',timeout:4500});
  assert.equal(await config.locator('ul').isVisible(),false);
  await reveal();
  await config.locator('.front981-add').click();
  await config.locator('.front981-options').hover();
  await page.waitForTimeout(350);
  assert(await config.locator('.front981-options').isVisible());
  await page.mouse.move(1,1);
  await config.locator('ul').waitFor({state:'hidden',timeout:1400});
  assert.equal(await config.locator('.front981-options').count(),0);
  assert(await arrow.isVisible());
  await arrow.focus();await page.keyboard.press('Enter');
  assert(await config.locator('ul').isVisible());
  await page.keyboard.press('Escape');
  assert(!await config.locator('ul').isVisible());
  await reveal();
  checks.push('Configuration: arrow only, hover, menu crossing, leave, keyboard and reopen');
  assert.deepEqual(await configRows(),initialCodes);
  const overlay=await config.evaluate(node=>{
    const box=node.getBoundingClientRect(),style=getComputedStyle(node);
    const frame=node.closest('.locator-glb-wrap').querySelector('canvas').getBoundingClientRect();
    return {top:box.top-frame.top,right:frame.right-box.right,shadow:style.boxShadow,
      color:style.color,background:style.backgroundColor,hit:document.elementFromPoint(box.left+8,box.top+8)?.tagName};
  });
  assert([overlay.top,overlay.right].every(n=>n>0&&n<=20));
  assert.equal(overlay.background,'rgb(255, 255, 255)');
  assert.equal(overlay.color,'rgb(0, 0, 0)');
  assert.notEqual(overlay.shadow,'none');
  assert.notEqual(overlay.hit,'CANVAS');
  assert.equal(await page.locator('[aria-label="981 外观版本"]').count(),0);
  const addCode=config.getByRole('button',{name:'添加配置'});
  const choice=async(from,to)=>{
    await reveal();
    const row=from ? config.locator('[data-code="'+from+'"] .front981-edit') :
      vehicleCodes.includes(to) ? config.locator('.front981-edit').first() : addCode;
    await row.click();
    const option=config.locator('.front981-options [data-value="'+to+'"]');
    await option.click({timeout:4000});
  };
  const removeCode=async code=>{await reveal();await config.locator('[data-code="'+code+'"] .front981-remove').click()};
  assert.equal(await config.locator('.front981-remove').count(),initialCodes.length-3);
  await reveal();await addCode.click();
  const addOptions=await config.locator('.front981-options [data-value]').evaluateAll(nodes=>nodes.map(n=>n.dataset.value));
  assert(!addOptions.some(code=>vehicleCodes.includes(code)));
  assert(addOptions.includes('XAT'));
  const key=code=>code.replace(/^-/, '').replace(/^423-.*/, '423');
  assert.deepEqual(addOptions,[...addOptions].sort((a,b)=>key(a).localeCompare(key(b),'en',{numeric:true})));
  await page.keyboard.press('Escape');
  assert.equal(await config.locator('.front981-options').count(),0);
  if(process.argv.includes('--ordinary-entry-roundtrip')){
    assert.equal(await config.locator('li:first-child .front981-remove').count(),0);
    await config.locator('li:first-child .front981-edit').click();
    const alternatives=await config.locator('.front981-options [data-value]').evaluateAll(nodes=>nodes.map(n=>n.dataset.value));
    assert.deepEqual(alternatives,vehicleCodes.filter(code=>code!=='009'));
    await page.keyboard.press('Escape');
    const changeStyle=async(from,to)=>{
      await choice(from,to);
      await page.waitForFunction(code=>document.querySelector('.front981-config li[data-code="'+code+'"]') &&
        !document.querySelector('.locator-glb-overlay') && document.querySelectorAll('[data-model-key]').length===
        (code==='981SP'?46:code==='XAT'?36:43),to,{timeout:20000});
    };
    await changeStyle(null,'XAT');
    assert.equal((await configRows())[0],'009 Boxster S');
    await choice('009','008');
    assert.equal((await configRows())[0],'008 Boxster');
    assert.equal(await config.locator('[data-code="XAT"]').count(),1);
    await removeCode('XAT');
    assert.equal((await configRows())[0],'008 Boxster');
    assert.equal(await config.locator('[data-code="XAT"]').count(),0);
    await choice('008','011');
    assert.equal((await configRows())[0],'011 GTS');
    assert(await config.locator('[data-code="XAT"] .front981-edit').isDisabled());
    await choice('011','008');
    assert.equal(await config.locator('[data-code="XAT"]').count(),0);
    await changeStyle('008','981SP');
    assert.equal(await config.locator('[data-code="XAT"]').count(),0);
    await changeStyle('981SP','009');
    assert.deepEqual(await configRows(),initialCodes);
    checks.push('single non-removable first model row, XAT/Boxster/Spyder round trip');
  }
  const discSizes=(visible=true)=>page.evaluate(visible=>{
    const rows={front:[],rear:[]};
    window.__rt.pickRoot[visible?"traverseVisible":"traverse"](m=>{
      const match=m.isMesh&&/^Exterior__other__SM_Disk_[LR]_0000_Morph00([12])_/.exec(m.name);
      if(!match)return;
      const rear=match[1]==="2",pos=m.geometry.attributes.position,v=m.position.clone(),ring=[];
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
        if(Math.hypot(v.y-.249,v.z-(rear?-1.241:1.224))>.14)ring.push([v.x,v.y,v.z]);
      }
      rows[rear?"rear":"front"].push([0,1,2].map(k=>{
        const values=ring.map(p=>p[k]);
        return Math.round((Math.max(...values)-Math.min(...values))*1000);
      }));
    });
    return rows;
  },visible);
  await choice('009','008');
  await checkLip();
  assert.deepEqual((await discSizes(false)).front,[[28,315,315],[28,315,315]]);
  checks.push('WM 660319: PR008/009 #12 lip price, full-width apron joint and both mounting rings');
  await choice(null,'456');
  await choice(null,'638');
  assert.deepEqual(await configRows(),['008 Boxster','153 中央散热器','195 70 Ah 蓄电池','250 PDK 双离合变速箱','288 大灯清洗','423 20″ Carrera S 亮黑','456 自适应巡航','551 挡风罩','605 LED 日间行车灯','638 前后泊车辅助及倒车影像','810 前排脚垫']);
  assert.equal(await list.locator('[data-oem="981.505.010.55"]').count(),1);
  await choice(null,'636');
  assert(!(await configRows()).some(r=>r.startsWith('638 ')));
  await removeCode('636');
  await removeCode('456');
  await choice('008','009');
  await removeCode('605');
  assert(!(await model()).parts.some(p=>p.visible&&p.key==='Front981__drlL'));
  await choice(null,'605');
  assert.deepEqual(await configRows(),initialCodes);
  checks.push('Editable PR panel: no version selector, add/change/remove, Escape, exclusive 636/638, compatible 153+456 and 605 lamp visibility');
  const rect=await canvas.boundingBox();
  const modelPanel=await page.locator(".parts-browser-3d").boundingBox();
  const partsPanel=await page.locator(".parts-browser-side").boundingBox();
  assert(Math.abs(modelPanel.width-2*partsPanel.width)<2 && partsPanel.width>=280);
  checks.push("Parts browser: 2:1 model and parts panels, min 280px list");
  await canvas.click({position:{x:rect.width * 0.46,y:rect.height * 0.53}});
  await page.waitForSelector('.front981-list [aria-pressed="true"]',{timeout:3500});
  assert.equal(await list.locator('[aria-pressed=true]').getAttribute("data-model-key"),"Front981__cover");
  await list.locator('[aria-pressed=true]').click();
  checks.push('canvas ray -> fascia -> model list');
  await list.locator('[data-model-key="Front981__cover"]').first().click();
  const fx=JSON.parse(fs.readFileSync(path.join(root,'data/seed/fx.json'))).rates_to_cny.EUR;
  const cny=eur=>'¥'+(Math.round(Math.round(eur*100)*fx)/100).toFixed(2);
  const coverPrices=[1100.77,1045.74,1083.44,825.59,1100.77];
  for(const suffix of [50,51,52,53,55,56,57,54]){
    const button=list.locator('[data-oem="981.505.010.'+suffix+'"]');
    if(await button.getAttribute('aria-pressed')!=='true')await button.click();
    if(suffix<=54)assert.equal(await button.locator('.front981-price').innerText(),cny(coverPrices[suffix-50]));
    const park=suffix%2===1, washer=(suffix-50)%4<2;
    const selectedCodes=await configRows();
    assert.equal(selectedCodes.includes('153 中央散热器'),suffix>=54);
    assert.equal(selectedCodes.includes('288 大灯清洗'),washer);
    assert.equal(selectedCodes.includes('636 前后泊车辅助'),park);
    await page.waitForFunction(({park,washer})=>{
      const root=window.__rt.pickRoot;
      root.updateWorldMatrix(true,true);
      const found=new Set(), washers=new Set();
      let valid=true;
      root.traverse(m=>{
        if(!m.isMesh)return;
        if(m.userData.front981?.startsWith('Front981__washer')){
          washers.add(m.userData.front981);
          valid &&= m.visible===washer && !!m.userData.pickIgnore===!washer;
        }
        const patch=m.userData.frontPatch;
        if(!patch)return;
        const open=patch==='park'?park:washer;
        valid &&= m.visible===!open && !!m.userData.pickIgnore===open;
        const pos=m.geometry.attributes.position, v=m.position.clone();
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
          const x=Math.abs(v.x);
          if(patch==='park' ? Math.abs(x-0.301)<0.012 && Math.abs(v.y-0.35)<0.012 :
            Math.abs(x-0.63)<0.014 && Math.abs(v.z-1.939)<0.011)found.add(patch+Math.sign(v.x));
        }
      });
      return valid && found.size===4 && washers.size===4;
    },{park,washer},{timeout:3500});
  }
  await list.locator('[aria-pressed=true]').click();
  checks.push('802-000 #1: eight cover fits, bilateral park and washer openings, hidden fills not pickable');
  const inserts=parts=>parts.filter(m=>/^Front981__insert[LR]$/.test(m.key));
  const parking=parts=>parts.filter(m=>/^Front981__(?:holder[LR]|bezel[LR]|ring)$/.test(m.key));
  const tips=parts=>parts.filter(m=>m.tip&&m.visible);
  assert(inserts(initial.parts).every(m=>!m.visible&&m.ignored));
  assert(parking(initial.parts).every(m=>!m.visible&&m.ignored));
  await list.locator('[data-model-key="Front981__insertL"]').first().click();
  await list.locator('[data-oem="981.505.767.01"]').click();
  await page.waitForFunction(()=>{
    let count=0;
    window.__rt.pickRoot.traverseVisible(m=>{if(m.userData.frontTip)count++});
    return count===4;
  },null,{timeout:3500});
  assert.equal(await list.locator('[data-model-key="Front981__upperR"]').getAttribute('data-oem'),'981.505.764.00');
  assert((await configRows()).includes('008 Boxster'));
  const equipped=await model();
  assert.deepEqual(inserts(equipped.parts).filter(p=>p.visible&&!p.ignored).map(p=>p.key).sort(),
    ['Front981__insertL','Front981__insertR']);
  assert(inserts(equipped.parts).filter(p=>!p.visible).every(p=>p.ignored));
  const grilles=catalog.filter(r=>r.figure==='802-000'&&[5,7,8,9].includes(r.pos));
  assert.equal(grilles.length,14);
  for(const r of grilles){
    const expected=r.pos===5?23.28:r.pos===9?(r.pr.includes('636')?37.06:28.68):r.pr==='008'?34.03:27.38;
    assert.equal(r.eur,expected);
    assert(r.product&&r.pricedAs===r.oem.replaceAll('.','')+r.finish);
  }
  const checkPanel=async park=>{
    for(const side of ['L','R']){
      const row=list.locator('[data-model-key="Front981__insert'+side+'"]').first();
      assert.equal(await row.getAttribute('data-oem'),'981.505.'+(side==='L'?767:768)+(park?'.01':'.00'));
      assert.equal(await row.locator('.front981-price').innerText(),cny(park?37.06:28.68));
    }
    const panels=await page.evaluate(()=>{
      const out={},sensors={};
      const root=window.__rt.pickRoot;
      root.updateWorldMatrix(true,true);
      root.traverse(m=>{
        if(m.userData.front981==='Front981__sensorOuter'&&m.userData.frontTip)
          sensors[m.matrixWorld.elements[12]>0?'L':'R']=m.matrixWorld.clone().invert();
      });
      root.traverseVisible(m=>{
        if(!m.isMesh||!/^Front981__insert[LR]$/.test(m.userData.front981))return;
        const side=m.userData.front981.slice(-1),left=side==='L';
        const pos=m.geometry.attributes.position,v=m.position.clone();
        let inner=1,outer=0,blocked=0;
        const points=[],idx=m.geometry.index;
        const probes=[[0,0],[-23,0],[-39,0],[24,0],[0,-23],[0,17]];
        const hits=probes.map(()=>false);
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
          const x=left?v.x:-v.x;
          inner=Math.min(inner,x);outer=Math.max(outer,x);
          v.applyMatrix4(sensors[side]).multiplyScalar(1000);
          const dx=left?v.x:-v.x,dy=v.y;
          points.push({x:dx,y:dy});
          if(Math.hypot(dx,dy)<12)blocked++;
        }
        for(let i=0;i<(idx?.count??pos.count);i+=3){
          const [a,b,c]=[0,1,2].map(j=>points[idx?idx.getX(i+j):i+j]);
          const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
          if(Math.abs(det)<1e-8)continue;
          for(const [k,[x,y]] of probes.entries()){
            const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/det;
            const w=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/det;
            if(u>=0&&w>=0&&u+w<=1)hits[k]=true;
          }
        }
        out[side]={inner,outer,blocked,hits};
      });
      return out;
    });
    for(const side of ['L','R']){
      const {inner,outer,blocked,hits}=panels[side];
      assert.deepEqual(hits,[!park,!park,true,true,true,true],side+' #9 sensor port and four solid margins');
      assert(inner>0.57&&inner<0.6&&outer>0.72&&outer<0.75,side+' outer panel');
      assert.equal(blocked===0,park,side+' outer sensor opening');
    }
  };
  const seats=await page.evaluate(()=>{
    const frames={L:[],R:[]},blades={},results={};
    window.__rt.pickRoot.traverseVisible(m=>{
      const key=m.userData.front981?.slice(10);
      if(!m.isMesh||!/^(upper|lower|frame)[LR]$/.test(key))return;
      const g=m.geometry,p=g.attributes.position;
      const points=Array.from({length:p.count},(_,i)=>
        m.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
      if(key.startsWith('frame'))frames[key.at(-1)].push(...points);
      else blades[key]={points,indices:g.index.array};
    });
    for(const [key,{points,indices}] of Object.entries(blades)){
      const ids=points.map(p=>p.toArray().map(v=>Math.round(v*1000)).join(':'));
      const edges=new Map();
      for(let i=0;i<indices.length;i++){
        const a=indices[i],b=indices[i-i%3+(i+1)%3],edge=[ids[a],ids[b]].sort().join('/');
        if(!edges.delete(edge))edges.set(edge,[a,b]);
      }
      const frame=frames[key.at(-1)];
      const contact=[...edges.values()].every(pair=>pair.every(i=>frame.some(p=>p.distanceTo(points[i])<0.02)));
      const x=points.map(p=>Math.abs(p.x));
      results[key]=[Math.min(...x),Math.max(...x),edges.size,contact];
    }
    return results;
  });
  for(const [key,x1,x2,rim] of [['upperL',377.12,735.30,53],['lowerL',350.44,712.74,51],
    ['upperR',374.66,732.77,52],['lowerR',347.98,710.20,51]]){
    const [inner,outer,count,contact]=seats[key];
    assert(Math.abs(inner-x1)<0.02&&Math.abs(outer-x2)<0.02,key+' native endpoints');
    assert.deepEqual([count,contact],[rim,true],key+' all open edges rest on #5');
  }
  checks.push('WM 660419: four native vanes, eight endpoints and 207 boundary edges on frame seats');
  await checkPanel(true);
  assert(parking(equipped.parts).every(p=>p.visible&&!p.ignored));
  assert(tips(equipped.parts).every(p=>p.ignored&&p.glow===0));
  await list.locator('[data-oem="981.505.767.00"]').click();
  await checkPanel(false);
  checks.push('802-000 #5/7/8/9: 14 retail references, paired solid panels or enclosed PR636 sensor ports and CNY');
  await list.locator('[data-oem="981.505.767.01"]').click();
  await list.locator('[data-oem="7PP.919.133"]').click();
  const seals=(await model()).parts.filter(p=>p.visible&&p.glow>0);
  assert.equal(seals.length,4);
  assert(seals.every(p=>p.key==='Front981__ring'&&!p.tip));
  await list.locator('[data-model-key="Front981__upperL"]').first().click();
  await list.locator('[data-oem="981.505.763.01"]').click();
  const sport=await model();
  assert(inserts(sport.parts).every(m=>!m.visible&&m.ignored));
  assert.equal(tips(sport.parts).length,4);
  await list.locator('[aria-pressed=true]').click();
  await list.locator('[data-model-key="Front981__cover"]').first().click();
  await list.locator('[data-oem="981.505.010.54"]').click();
  await list.locator('[aria-pressed=true]').click();
  checks.push('802-000 #9 fits PR008 not 009; PR636 four non-pickable faces, only seals light up for #18');
  const plateMeshes=parts=>parts.filter(p=>p.key.startsWith('Front981__plate'));
  const plates=plateMeshes(initial.parts);
  assert.equal(plates.length,7);
  assert(plates.every(p=>!p.visible&&p.ignored&&!p.faces));
  const builtPlates=new Set();
  for(const [region,suffix,code,price] of [
    ['EU','00','211',19.44],['US','01','218',19.08],['US','03','456',19.08],
    ['CN','06','075',27.98],['ROW','04','210',19.08],['JP','02','209',25.10],
  ]){
    const key='Front981__plate'+region;
    await list.locator('[data-model-key="'+key+'"]').first().click();
    const row=list.locator('[data-oem="981.701.051.'+suffix+'"]');
    if(await row.getAttribute('aria-pressed')!=='true')await row.click();
    assert((await row.innerText()).includes(code));
    assert((await configRows()).some(r=>r.startsWith(code+' ')));
    assert.equal(await row.locator('.front981-price').innerText(),'¥'+(price*fx).toFixed(2));
    const state=await model();
    const on=plateMeshes(state.parts).filter(m=>m.visible&&!m.ignored&&m.glow>0);
    assert.deepEqual(on.map(m=>m.key),[key]);
    assert(on[0].faces>0);
    builtPlates.add(on[0].geometry);
    assert(plateMeshes(state.parts).filter(m=>m.faces).every(m=>builtPlates.has(m.geometry)));
    assert(plateMeshes(state.parts).every(m=>on.includes(m)||(!m.visible&&m.ignored)));
    assert.equal(state.parts.some(m=>m.key==='Front981__accSensor'&&m.visible),!['00','01'].includes(suffix));
    await row.click();
    assert(plateMeshes((await model()).parts).every(p=>!p.visible&&p.ignored));
  }
  assert.equal(builtPlates.size,6);
  await list.locator('[data-model-key="Front981__plateUS"]').first().click();
  const reusedPlate=plateMeshes((await model()).parts).find(m=>m.visible);
  assert(reusedPlate && builtPlates.has(reusedPlate.geometry));
  await list.locator('[data-oem="981.701.051.01"]').click();
  await list.locator('[aria-pressed=true]').click();
  await list.locator('[data-model-key="Front981__plateJP"]').first().click();
  const loadedPlates=plateMeshes((await model()).parts);
  assert.equal(loadedPlates.length,7);
  assert(loadedPlates.every(p=>p.faces>0));
  const jp=loadedPlates.filter(p=>p.visible&&!p.ignored&&p.glow>0);
  assert.equal(jp.length,1);
  assert.equal(jp[0].key,'Front981__plateJP');
  assert(!builtPlates.has(jp[0].geometry));
  await list.locator('[aria-pressed=true]').click();
  const stable=await page.evaluate(()=>{
    const rt=window.__rt, materials=new Map();
    rt.pickRoot.traverse(m=>{
      if(!m.isMesh||m.userData.assemblyId!=="body"||m.userData.front981)return;
      for(const mat of [m.material].flat())if(mat.opacity===0.055&&mat.transparent)materials.set(mat,mat.version);
    });
    rt.applyGarageVisibility('exterior','mechanical','front-bumper','all');
    return [materials.size,[...materials].filter(([mat,v])=>mat.version!==v).length];
  });
  assert(stable[0]>800);
  assert.equal(stable[1],0);
  checks.push('Reapplying front focus does not invalidate translucent body materials');
  checks.push('Front plate geometry: seven deferred variants, seven selected, reuse on return');
  checks.push('802-000 #21–24: six regional plates, exact CNY prices, ACC fit and mutually exclusive visibility');
  const accKeys=['accMount','accCarrier','accBezel','accSleeve'].map(k=>'Front981__'+k);
  assert.deepEqual(catalog.filter(r=>r.figure==='901-004').map(r=>r.pos).sort(),[30,30,33,33,34,36]);
  assert(initial.parts.filter(p=>accKeys.includes(p.key)).every(p=>!p.visible && p.ignored));
  const bundled=list.locator('[data-oem="991.605.085.03"]');
  assert.match(await bundled.innerText(),/总成号.*991.605.085.03/);
  assert.equal(await bundled.locator('.front981-price').count(),0);
  const washerPrices=new Map([['997.628.163.01',75.98],['997.628.263.00',19.22]]);
  const washers=catalog.filter(r=>r.figure==='904-020');
  assert.deepEqual(washers.map(r=>[r.pos,r.key,r.pr]),[[11,'washerJet','288,-011'],[12,'washerHead','288,-011']]);
  for(const row of washers){
    const item=list.locator('[data-oem="'+row.oem+'"]');
    assert.equal(await item.locator('.front981-price').innerText(),'¥'+(washerPrices.get(row.oem)*fx).toFixed(2));
    assert.match(await item.innerText(),/288 大灯清洗.*左右通用，单件价/);
    if(row.pos===11)assert.match(await item.innerText(),/含喷嘴头/);
  }
  checks.push('PET 904-020 PR288 #11/12 and 802-000 #26 independent picks, eight fascia fits and CNY unit prices');
  const lampPrices=new Map([['981.631.151.03',173.04],['981.631.152.03',173.04],['987.631.291.00',11.89],
    ['981.631.251.00',83.62],['981.631.252.00',84.26]]);
  const lamps=catalog.filter(r=>r.figure==='905-000'&&r.pos<=20);
  assert.deepEqual(lamps.map(r=>r.pos),[17,17,18,18,20]);
  for(const row of lamps){
    assert.equal(row.pr,'605');
    assert.equal(row.eur,lampPrices.get(row.oem));
    assert.equal(await list.locator('[data-oem="'+row.oem+'"]').count(),row.pos===18?0:1);
  }
  const sidePrices=new Map([['991.631.155.02',40.78],['991.631.156.02',41.78],['991.631.157.02',38.73],
    ['991.631.158.02',39.69],['999.631.138.90',6.55],['900.631.019.90',3.53],['991.631.331.00',13.74]]);
  const currentLamp=key=>list.locator('[data-model-key="Front981__'+key+'"]').first().getAttribute('data-oem');
  const checkLamp=async(key,button)=>{
    const oem=await button.getAttribute('data-oem');
    if(sidePrices.has(oem)){
      const fen=Math.round(Math.round(sidePrices.get(oem)*100)*fx);
      assert.equal(await button.locator('.front981-price').innerText(),'¥'+(fen/100).toFixed(2));
      const label=await button.innerText();
      assert.doesNotMatch(label,/605 LED/);
      if(key!=='Front981__sideSocket'){
        const amber=['991.631.157.02','991.631.158.02','900.631.019.90'].includes(oem);
        assert.equal(label.match(/非?美规（自定义）/u)?.[0],amber?'非美规（自定义）':'美规（自定义）');
        assert(label.includes(amber?'白色 3 W':'黄色 5 W'));
      }
      const visible=(await model()).parts.filter(p=>p.visible);
      assert.deepEqual([...new Set(visible.filter(p=>p.glow>0).map(p=>p.key))],[key]);
      if(installedLamps.includes(key)){
        const shells=visible.filter(p=>/^Front981__repeater[LR]$/.test(p.key));
        assert.equal(new Set(shells.map(p=>p.key)).size,2);
        assert(shells.every(p=>p.ignored&&p.opacity===0.14));
      }
      return;
    }
    assert.equal(await button.locator('.front981-price').innerText(),'¥'+(lampPrices.get(oem)*fx).toFixed(2));
    assert((await button.innerText()).includes('605 LED 日间行车灯'));
    const actual=(await model()).parts.filter(p=>p.visible);
    const lit=new Set(actual.filter(p=>p.glow>0).map(p=>p.key));
    assert.deepEqual([...lit],[key]);
    if(key.includes('Module')){
      const housings=actual.filter(p=>/^Front981__drl[LR]$/.test(p.key));
      assert(housings.length>1&&housings.every(p=>p.key.endsWith(key.slice(-1))&&p.ignored&&p.opacity===0.14));
      if(key.endsWith('R'))assert((await button.innerText()).includes('厂家参考价'));
    }
    if(key==='Front981__drlR')assert((await button.innerText()).includes('98163115204'));
    if(key==='Front981__drlCap')assert.equal(actual.filter(p=>p.key===key).length,4);
  };
  const seen=new Set();
  for (const key of bumper) {
    const items=list.locator('[data-model-key="'+key+'"]');
    await items.first().click();
    await page.waitForFunction(k=>{
      let selected=false;
      window.__rt.pickRoot.traverse(m=>{
        if(m.userData.front981===k&&m.visible&&m.material.emissiveIntensity>0)selected=true;
      });
      return selected;
    },key,{timeout:3500});
    for(const row of catalog.filter(r=>'Front981__'+r.key===key)){
      const button=list.locator('[data-model-key="'+key+'"][data-oem="'+row.oem+'"]');
      assert((await button.innerText()).includes(row.name));
      const price=await button.locator('.front981-price').allTextContents();
      if(row.eur)assert.match(price[0],/^¥[0-9]+[.][0-9]{2}$/);
      else assert.deepEqual(price,[]);
      if(row.figure==='802-000'&&row.pos===2){
        assert.equal(row.oem,'991.505.703.00');
        assert.equal(row.pricedAs,'99150570304G2L');
        assert.equal(price[0],cny(23.41));
        assert.match(await button.innerText(),/底漆.*厂家参考价/);
        const cap=await page.evaluate(()=>{
          const face=new Set(),back=new Set(),tips=[0,0,0];
          window.__rt.pickRoot.traverseVisible(m=>{
            if(!m.isMesh||m.userData.front981!=='Front981__tow')return;
            const p=m.geometry.attributes.position,v=m.position.clone();
            for(let i=0;i<p.count;i++){
              v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
              (m.userData.frontSupplement?back:face).add(v.toArray().map(x=>Math.round(x*100)).join(':'));
              if(v.z<2131&&v.z>2128&&v.x>-331)tips[v.y<351?0:v.y>356?2:1]++;
            }
          });
          return {joined:[...face].filter(p=>back.has(p)).length,tips};
        });
        assert(cap.joined>=128&&cap.tips.every(n=>n>0),JSON.stringify(cap));
        const lit=(await model()).parts.filter(p=>p.visible&&p.glow>0);
        assert(lit.length>1&&lit.every(p=>p.key===key&&!p.ignored));
        checks.push('WM 631555 Fig.1 / PET 802-000 #2: fitted painted edge, safety strap and both returns, isolated highlight, successor price');
      }
      if(row.figure==='802-000'&&row.pos===6){
        const quote={'981.505.569.00':63.61,'981.505.569.01':100.71,'981.505.569.02':106.01}[row.oem];
        assert.equal(price[0],'¥'+(Math.round(quote*fx*100)/100).toFixed(2));
        assert.equal((await button.innerText()).includes('厂家参考价'),row.pr==='456');
      }
      if(row.figure==='802-000'&&[19,20,26].includes(row.pos)){
        const unit={19:14.33,20:15.73,26:19.94}[row.pos];
        assert.equal(price[0],'¥'+(unit*fx).toFixed(2));
        if(row.pos===20)assert.match(await button.innerText(),/左右通用，单件价/);
        const lit=(await model()).parts.filter(p=>p.visible&&p.glow>0);
        assert(lit.length>0&&lit.every(p=>p.key===key&&!p.ignored));
      }
      if(row.figure==='905-000')await checkLamp(key,button);
      seen.add(row.oem);
    }
    if(['Front981__washerJet','Front981__washerHead'].includes(key)||['Front981__lip','Front981__foam','Front981__seal'].includes(key)){
      const lit=(await model()).parts.filter(p=>p.visible&&p.glow>0);
      assert(lit.length>0&&lit.every(p=>p.key===key));
    }
    if(key==='Front981__lip'){
      await page.screenshot({path:path.join(output,'front-lip.png')});
    }
    if(key==='Front981__cover'){
      const withPark=list.locator('[data-oem="981.505.010.55"]');
      if(await withPark.getAttribute('aria-pressed')==='true')
        await list.locator('[data-oem="981.505.010.54"]').click();
      await withPark.click();
      assert.match(await list.locator('[aria-pressed=true]').innerText(),/大灯清洗.*泊车辅助|泊车辅助.*大灯清洗/);
      await page.screenshot({path:path.join(output,'boxster-options.png')});
    }
  }
  assert.equal(seen.size,62);
  assert.equal(await currentLamp('repeaterL'),'991.631.155.02');
  const chooseLamp=async(key,oem)=>{
    const first=list.locator('[data-model-key="Front981__'+key+'"]').first();
    if(await first.getAttribute('aria-pressed')!=='true')await first.click();
    const option=list.locator('[data-oem="'+oem+'"]');
    if(await option.getAttribute('aria-pressed')!=='true')await option.click();
    assert.equal(await currentLamp(key),oem);
  };
  await chooseLamp('repeaterR','991.631.158.02');
  assert.equal(await currentLamp('repeaterL'),'991.631.157.02');
  checks.push('802-000 #19/20/26: separate side strips, shared upper lock, washer plates, highlights and CNY');
  assert.doesNotMatch(await list.innerText(),/防撞梁总成|行人保护下支架|温度传感器|内侧泊车雷达|外侧泊车雷达/);
  await page.getByRole('button',{name:'透视',exact:true}).click();
  await page.waitForFunction(id=>{
    const seen=[];
    window.__rt.pickRoot.traverseVisible(o=>{
      if(o.isMesh&&(o.name===id||o.userData.wholeOnly||o.userData.exteriorGrille?.endsWith('__floor2')||o.userData.axleBrace||['tripo_part_0_5011','tripo_part_4_5011','tripo_part_4_R_5011'].includes(o.name)))seen.push(o.name);
    });
    return seen.length===3&&seen.every(n=>n.startsWith('tripo_part_'));
  },axlePlate,{timeout:4000});
  checks.push('501-001: outer plate and braces yield to the three suspension meshes in xray');
  await page.getByRole('button',{name:'电子件',exact:true}).click();
  assert.equal(await list.locator('li').count(),12);
  await checkBayFans(false);
  assert.deepEqual(await list.locator('[data-model-key^="Front981__rear"]').evaluateAll(es=>es.map(e=>e.dataset.modelKey)),
    ['Front981__rearPdc','Front981__rearSeal']);
  const checkBulbs=async(oem,color)=>{
    assert.equal(await currentLamp('sideBulb'),oem);
    const colors=await page.evaluate(()=>{
      const bulbs=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.userData.front981==='Front981__sideBulb'&&m.userData.amberColor!==undefined)
          bulbs.push(m.material.color.getHexString());
      });
      return bulbs;
    });
    assert.deepEqual(colors,[color,color],oem+' paired bulb glass');
  };
  await checkBulbs('900.631.019.90','ecebe3');
  for(const key of electronics){
    await list.locator('[data-model-key="'+key+'"]').first().click();
    await page.waitForFunction(key=>{
      let hit=false;
      window.__rt.pickRoot.traverse(m=>{
        if(m.userData.front981===key && m.visible && !m.userData.pickIgnore && m.material.emissiveIntensity>0)hit=true;
      });
      return hit;
    },key,{timeout:4000});
    for(const row of catalog.filter(r=>'Front981__'+r.key===key)){
      const button=list.locator('[data-model-key="'+key+'"][data-oem="'+row.oem+'"]');
      assert((await button.innerText()).includes(row.name));
      assert.match(await button.locator('.front981-price').innerText(),/^¥[0-9]+[.][0-9]{2}$/);
      if(row.figure==='905-000')await checkLamp(key,button);
      seen.add(row.oem);
    }
    if(key==='Front981__temp'){
      const probe=await page.evaluate(()=>{
        const context=[], root=window.__rt.pickRoot;
        root.updateWorldMatrix(true,true);
        let portVertices=0, solid=0;
        root.traverseVisible(m=>{
          if(!m.isMesh||!m.userData.coolingKey)return;
          context.push([m.userData.coolingKey,!!m.userData.pickIgnore,m.material.opacity]);
          const a=m.geometry.attributes.position;
          for(let i=0;i<a.count;i++){
            const p=m.position.clone().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);
            if(Math.abs(p.x+0.44)>0.01)continue;
            const r=Math.hypot(p.y-0.25,((p.z-2.01)+0.32*(p.x+0.44))/Math.hypot(1,0.32));
            if(r<0.0073)solid++;
            if(Math.abs(r-0.0074)<0.0001)portVertices++;
          }
        });
        return {context,portVertices,solid};
      });
      assert.deepEqual(probe.context,[['inletR',true,0.17]]);
      assert(probe.portVertices>=36&&probe.solid===0,JSON.stringify(probe));
      checks.push('802-000 #25: right 813-020 inlet only, translucent, non-pickable and bored for probe');
      await page.screenshot({path:path.join(output,'probe-inlet.png')});
    }
    if(key==='Front981__accSensor'){
      assert.match(await list.locator('[aria-pressed=true]').innerText(),/991.605.085.03.*99160508505/);
      await page.screenshot({path:path.join(output,'acc-electronics.png')});
    }
    if(key==='Front981__sensorInner')await page.screenshot({path:path.join(output,'electronics.png')});
  }
  checks.push('PET 905-000 PR605: paired auxiliary lamps and shared cap, electronic modules, CNY, old/new right OEM and one-sided translucent context');
  const xray=await model();
  for(const key of ['Front981__sensorOuter','Front981__sensorInner']){
    const sensors=xray.parts.filter(m=>m.key===key);
    assert.equal(tips(sensors).length,2);
    assert(sensors.length>8&&sensors.every(p=>p.visible&&!p.ignored));
  }
  assert.equal(seen.size,71);
  await chooseLamp('sideBulb','999.631.138.90');
  await checkBulbs('999.631.138.90','ee8c17');
  assert.equal(await currentLamp('sideSocket'),'991.631.331.00');
  await page.getByRole('button',{name:'外观',exact:true}).click();
  assert.equal(await list.locator('li').count(),43);
  assert.equal(await currentLamp('repeaterL'),'991.631.155.02');
  assert.equal(await currentLamp('repeaterR'),'991.631.156.02');
  checks.push('905-000 #22–24: paired side lights, white 3 W and yellow 5 W, non-US and US respectively, shared sockets, bidirectional fit, CNY, electronic context');
  const reset=await model();
  assert(reset.parts.filter(p=>electronics.includes(p.key)).every(p=>p.ignored && (!p.visible || p.tip || installedLamps.includes(p.key) || p.key==='Front981__accSensor')));
  assert(reset.parts.filter(p=>structural.includes(p.key)).every(p=>p.visible && p.opacity===0.12 && p.ignored));
  assert.equal(catalog.filter(r=>r.eur).length,73);
  assert.equal(keys.length,53);
  assert.doesNotMatch(await list.innerText(),/undefined|EUR|GBP|USD|€|螺丝|卡扣/);
  checks.push('3D-only standard front',bumper.length+' front targets','62 front PET references (including bracket supplied with #30)','8 front electronics targets and 10 OEMs including the ACC unit, 2 bay and 2 rear targets','beam and pedestrian support translucent and ignored','front restored after electronics');
  const coolingState=()=>page.evaluate(()=>{
    const root=window.__rt.pickRoot;
    root.updateWorldMatrix(true,true);
    const rows={};
    root.traverse(m=>{
      const key=m.userData.coolingKey || (m.userData.front981==="Front981__duct" ? "duct" : null);
      if(!key || !m.isMesh || rows[key]?.visible)return;
      let visible=true;
      for(let p=m;p;p=p.parent)visible=visible&&p.visible;
      const mat=Array.isArray(m.material)?m.material[0]:m.material;
      const pos=m.geometry.attributes.position,v=m.position.clone(),sum=v.clone().set(0,0,0);
      let depth=Infinity;
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
        sum.add(v);
        depth=Math.min(depth,v.z+0.23*(v.y-0.211));
      }
      rows[key]={visible,tip:!!m.userData.frontTip,ignored:!!m.userData.pickIgnore,opacity:mat.opacity,depth,
        center:sum.divideScalar(pos.count).toArray()};
    });
    return rows;
  });
  const jointContacts=joints=>page.evaluate(joints=>{
    const root=window.__rt.pickRoot;
    root.updateWorldMatrix(true,true);
    const vertices=new Map(joints.flat().map(k=>[k,new Set()]));
    root.traverseVisible(m=>{
      const points=vertices.get(m.userData.front981?.slice(10)??m.userData.coolingKey);
      if(!m.isMesh||!points)return;
      const pos=m.geometry.attributes.position,v=m.position.clone();
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
        points.add(v.toArray().map(q=>Math.round(q*100000)).join(':'));
      }
    });
    return joints.map(([a,b])=>[...vertices.get(a)].filter(q=>vertices.get(b).has(q)).length);
  },joints);
  const intakeJoints=[['frameL','inletL'],['frameR','inletR']];
  const inletState=()=>page.evaluate(()=>{
    const rows=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      const key=m.userData.coolingKey;
      if(!m.isMesh||!/^inlet[LR]$/.test(key))return;
      const attr=m.geometry.attributes.position,p=m.position.clone();
      let bore=0,blocked=0,interference=0;
      for(let i=0;i<attr.count;i++){
        p.fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld);
        const x=Math.abs(p.x);
        if(x<0.521&&p.y>0.352&&p.z+0.43*(x-0.52)>1.864&&p.z+0.43*(x-0.52)<1.94)interference++;
        if(Math.abs(p.x+0.44)>0.011)continue;
        const r=Math.hypot(p.y-0.25,(p.z-2.01+0.32*(p.x+0.44))/Math.hypot(1,0.32));
        if(Math.abs(r-0.0074)<0.0001)bore++;
        if(r<0.0073)blocked++;
      }
      rows.push({key,pr:m.userData.coolingInlet,lit:m.material.emissiveIntensity>0,bore,blocked,interference});
    });
    return rows;
  });
  assert.deepEqual(await jointContacts(intakeJoints),[384,384],'Boxster frame and inlet landing rings');
  checks.push('802-000 #5/7/8/9: independent frame rails, four cap seats, outer PR008 panels with PR636 openings');
  const ducts=await inletState();
  assert.deepEqual(ducts.map(r=>r.key).sort(),['inletL','inletR']);
  assert(ducts.every(r=>!r.pr&&!r.interference&&!r.blocked),JSON.stringify(ducts));
  assert(ducts.find(r=>r.key==='inletR').bore>=40);
  checks.push('Boxster 813-020: separate standard intakes, frame contact, right ambient probe and beam relief');
  const commonCap=async()=>{
    const cap=list.locator('[data-oem="991.624.131.02"]');
    assert.equal(await cap.count(),1);
    assert.match(await cap.innerText(),/左右通用/);
  };
  const coolingJoints=async segments=>{
    const joints=[['middleSeal','duct'],['middleSeal','middleCore'],['middleCore','middleHose6'],['middleCore','middleHose7'],
      ['middleUpper','middleCore'],['middleLower','middleCore']];
    const limits=[segments-2,2*segments-4,90,90,188,188];
    for(const side of ['L','R']){
      const frame='console'+side;
      joints.push(['fan'+side,frame],['fanCap',frame],['shroud'+side,frame],[frame,'core'+side]);
      limits.push(68,136,275,8);
    }
    const counts=await jointContacts(joints);
    counts.forEach((n,i)=>assert(n>=limits[i],joints[i].join(' / ')+': '+n+' contacts, expected at least '+limits[i]));
  };
  const fanSections=()=>page.evaluate(()=>{
    const rows=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      const key=m.userData.coolingKey;
      if(!m.isMesh||!/^(fan|core|shroud)[LR]$/.test(key))return;
      const sign=key.endsWith('L')?1:-1;
      const pos=m.geometry.attributes.position,p=m.position.clone();
      const angles=[],edges=new Set();
      let front=-Infinity;
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
        const a=sign*p.x-590,b=p.z-1735;
        const x=a*Math.cos(.44)-b*Math.sin(.44),y=p.y-250,z=b*Math.cos(.44)+a*Math.sin(.44);
        if(Math.abs(Math.hypot(x,y)-100)<2)angles.push(Math.atan2(y,x));
        if(Math.abs(x-138)<.01&&Math.abs(z-22.5)<.01)edges.add(Math.round(y*10));
        front=Math.max(front,z);
      }
      angles.sort((a,b)=>a-b);
      const blades=angles.filter((a,i)=>((angles[i+1]??angles[0]+2*Math.PI)-a)>.15).length;
      rows.push({key,front,blades,edges:edges.size,tones:m.material.vertexColors});
    });
    return rows;
  });
  const radiatorSeats=async()=>{
    const contacts=await jointContacts(['middleUpper','middleLower'].flatMap(key=>[[key,'middleCore'],[key,'middleMount']]));
    assert(contacts[0]>=188 && contacts[1]>=96 && contacts[2]>=188 && contacts[3]>=188,
      '105-017 tube, fork, pin and lower socket contacts: '+contacts);
  };
  await radiatorSeats();
  await coolingJoints(192);
  const context=await coolingState();
  assert.equal(cooling.length,22);
  for(const {key} of cooling){
    const part=context[key];
    assert(part?.visible && part.ignored && part.opacity<0.3,key);
  }
  const [lx,ly,lz]=context.coreL.center,[rx,ry,rz]=context.coreR.center;
  assert(Math.hypot(lx+rx,ly-ry,lz-rz)<0.005,'matched side radiator datums');
  assert(Math.abs(context.duct.depth-2.044)<0.002,'middle intake meets inclined seal');
  for(const side of ['L','R']){
    const z=['inlet','condenser','condenserSeal','core','fan'].map(k=>context[k+side].center[2]);
    assert(z.every((n,i)=>!i||n<z[i-1]),'air path order '+side);
  }
  await page.getByRole('button',{name:'透视',exact:true}).click();
  await page.getByRole('button',{name:'散热系统',exact:true}).click();
  assert.equal(await list.locator('li').count(),22);
  await commonCap();
  const sections=await fanSections();
  assert.equal(sections.length,6);
  for(const r of sections){
    if(r.key.startsWith('fan'))assert.equal(r.blades,9,r.key);
    if(r.key.startsWith('core'))assert(r.tones&&r.edges>=94,JSON.stringify(r));
    if(r.key.startsWith('shroud'))assert(Math.abs(r.front+96)<.02,JSON.stringify(r));
  }
  checks.push('105-015: nine blades per fan, finned side cores, coaxial guide seats and common motor cap');
  const detail=await coolingState();
  await page.screenshot({path:path.join(output,'cooling.png')});
  const view=await canvas.boundingBox();
  await canvas.click({position:{x:view.width*0.5,y:view.height*0.56}});
  await list.locator('[data-model-key="Front981__middleCore"][aria-pressed="true"]').waitFor({timeout:3500});
  checks.push('canvas ray -> middle radiator -> model list');
  for(const {key,oem,name,eur} of cooling){
    assert(detail[key].visible && !detail[key].ignored,key);
    assert.deepEqual(detail[key].center,context[key].center);
    const button=list.locator('[data-model-key="Front981__'+key+'"]');
    assert.equal(await button.getAttribute('data-oem'),oem);
    assert((await button.innerText()).includes(name));
    const price=await button.locator('.front981-price').allTextContents();
    if(eur)assert.match(price[0],/^¥[0-9]+[.][0-9]{2}$/);
    else assert.deepEqual(price,[]);
    if(key==='middleMount'){
      assert.equal(price[0],'¥406.53');
      assert.match(await button.innerText(),/厂家参考价/);
    }
    if(key==='middleUpper'||key==='middleLower'){
      assert.equal(price[0],key==='middleUpper'?'¥76.63':'¥72.84');
      assert.match(await button.innerText(),/左右通用，单件价/);
    }
    await button.click();
    await page.waitForFunction(key=>{
      const lit=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.userData.coolingKey && m.material.emissiveIntensity>0)lit.push(m.userData.coolingKey);
      });
      return lit.length>0 && lit.every(k=>k===key) && (!['middleUpper','middleLower','fanCap'].includes(key)||lit.length===2);
    },key,{timeout:3500});
  }
  assert.equal(await removedPreview.count(),0);
  const exteriorTab=page.getByRole('button',{name:'外观',exact:true});
  await exteriorTab.click();
  const checkCarrier=async(acc,middle)=>{
    const sides=await page.evaluate(()=>{
      const root=window.__rt.pickRoot;
      root.updateWorldMatrix(true,true);
      const probes=[-1,1].map(sign=>[
        ...[[69,2036],[61,2036],[77,2036],[69,2028],[69,2044],[50,2054],[68,2054]].map(([x,z])=>
          ({x:sign*x,z,beam:[],accCarrier:[],duct:[]})),
      ]);
      root.traverseVisible(m=>{
        const key=m.userData.front981?.slice(10);
        if(!m.isMesh||!['beam','accCarrier','duct'].includes(key))return;
        const {index,attributes:{position}}=m.geometry;
        const at=i=>m.position.clone().fromBufferAttribute(position,index?index.getX(i):i)
          .applyMatrix4(m.matrixWorld).multiplyScalar(1000);
        for(let i=0;i<(index?.count??position.count);i+=3){
          const a=at(i),b=at(i+1),c=at(i+2);
          if(Math.max(a.y,b.y,c.y)<280)continue;
          const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
          if(Math.abs(det)<1e-7)continue;
          for(const side of probes)for(const ray of side){
            const u=((b.z-c.z)*(ray.x-c.x)+(c.x-b.x)*(ray.z-c.z))/det;
            const v=((c.z-a.z)*(ray.x-c.x)+(a.x-c.x)*(ray.z-c.z))/det;
            const y=u*a.y+v*b.y+(1-u-v)*c.y;
            if(Math.min(u,v,1-u-v)>-1e-6 && y>280)ray[key].push(y);
          }
        }
      });
      return probes;
    });
    for(const [bore,...samples] of sides){
      assert.equal(bore.accCarrier.length,0);
      for(const pad of samples.slice(0,4)){
        assert.equal(pad.accCarrier.length>0,acc);
        if(!acc)continue;
        const gap=Math.min(...pad.beam)-Math.max(...pad.accCarrier);
        assert(Math.abs(gap)<0.05,'mount to beam: '+gap);
      }
      const [slot,edge]=samples.slice(-2);
      assert.equal(edge.duct.length>0,middle);
      assert.equal(slot.duct.length>0,middle&&!acc);
      if(acc)assert(slot.accCarrier.length>=2);
    }
  };
  const checkCentre=async(middle,acc)=>{
    await checkCarrier(acc,middle);
    const shape=await page.evaluate(()=>{
      const root=window.__rt.pickRoot;
      root.updateWorldMatrix(true,true);
      const stations=[-235,-150,-80,0,80,150,235];
      const solid=stations.map(()=>false);
      let plug=0, blocked=false;
      root.traverseVisible(m=>{
        const key=m.userData.front981?.slice(10);
        if(!m.isMesh||!['centre','accSensor','accBezel','accSleeve','acc'].includes(key))return;
        const pos=m.geometry.attributes.position,idx=m.geometry.index;
        const pts=Array.from({length:pos.count},(_,i)=>m.position.clone().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
        if(key==='accSensor'){
          plug+=pts.filter(p=>p.y>270&&Math.abs(p.x)<17&&p.z<2108).length;
          return;
        }
        for(let i=0;i<(idx?.count??pos.count);i+=3){
          const [a,b,c]=[0,1,2].map(j=>pts[idx?idx.getX(i+j):i+j]);
          if(Math.min(a.y,b.y,c.y)>215||Math.max(a.y,b.y,c.y)<215)continue;
          const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
          if(Math.abs(det)<1e-7)continue;
          for(const [n,x] of stations.entries()){
            const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(215-c.y))/det;
            const v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(215-c.y))/det;
            if(Math.min(u,v,1-u-v)<-1e-6)continue;
            if(key==='centre')solid[n]=true;
            else if(x===0)blocked=true;
          }
        }
      });
      return {solid,plug,blocked};
    });
    const closed=!middle&&!acc;
    assert.deepEqual(shape.solid,[!middle,!middle,closed,closed,closed,!middle,!middle]);
    assert(!shape.blocked);
    assert.equal(shape.plug>0,acc);
    assert.deepEqual(await jointContacts([['centre','duct']]),[middle?384:0]);
  };
  const chooseFrame=async suffix=>{
    await list.locator('[data-model-key="Front981__centre"]').first().click();
    const row=list.locator('[data-oem="981.505.569.'+suffix+'"]');
    if(await row.getAttribute('aria-pressed')!=='true')await row.click();
    assert.equal(await row.getAttribute('aria-pressed'),'true');
    await row.click();
  };
  await chooseFrame('00');
  await chooseFrame('01');
  const withoutRadar=await coolingState();
  assert.notDeepEqual(withoutRadar.duct.center,context.duct.center);
  await chooseFrame('00');
  await chooseFrame('02');
  assert((await configRows()).includes('456 自适应巡航'));
  assert(!(await configRows()).includes('153 中央散热器'));
  assert.equal(await list.locator('li').count(),42);
  const acc=await model();
  await checkCentre(false,true);
  assert(acc.parts.some(p=>p.key==='Front981__acc' && p.visible && !p.ignored));
  const radar=parts=>parts.filter(p=>p.key==='Front981__accSensor');
  assert(radar(acc.parts).length>=10 && radar(acc.parts).every(p=>p.visible&&p.ignored&&p.opacity===1));
  const fitted=parts=>accKeys.filter(key=>parts.some(p=>p.key===key&&p.visible&&!p.ignored));
  assert.deepEqual(fitted(acc.parts),accKeys.slice(0,3));
  assert.equal(await list.locator('[data-model-key="Front981__accBezel"]').getAttribute('data-oem'),'991.605.190.01');
  for(const key of accKeys.slice(0,2)){
    const row=list.locator('[data-model-key="'+key+'"]');
    await row.click();
    const parts=(await model()).parts;
    assert.deepEqual([...new Set(parts.filter(p=>p.visible&&p.glow>0&&accKeys.includes(p.key)).map(p=>p.key))],[key]);
    await page.screenshot({path:path.join(output,key+'.png')});
    await row.click();
  }
  const noMiddle=await coolingState();
  for(const [k,r] of Object.entries(noMiddle)){
    if(k.startsWith('middle')||k==='duct')assert(!r.visible && r.ignored,k);
    else assert(r.visible && r.ignored,k);
  }
  await page.getByRole('button',{name:'透视',exact:true}).click();
  await page.getByRole('button',{name:'散热系统',exact:true}).click();
  assert.equal(await list.locator('li').count(),cooling.filter(r=>r.pr!=='153').length);
  await commonCap();
  await exteriorTab.click();
  assert.equal(await list.locator('[data-model-key="Front981__centre"]').getAttribute('data-oem'),'981.505.569.02');
  await list.locator('[data-oem="991.605.190.01"]').click();
  await list.locator('[data-oem="991.605.186.00"]').click();
  const combined=await model();
  await checkCentre(true,true);
  assert.deepEqual(fitted(combined.parts),accKeys);
  for(const [oem,price] of [['991.605.188.00','¥218.83'],['991.605.285.01','¥162.35']]){
    assert.equal(await list.locator('[data-oem="'+oem+'"] .front981-price').innerText(),price);
  }
  assert(radar(combined.parts).every(p=>p.visible&&p.ignored));
  assert(combined.parts.every(p=>p.key!=='Front981__acc'||(!p.visible&&p.ignored)));
  assert(combined.parts.some(p=>p.key==='Front981__duct'&&p.visible));
  assert((await coolingState()).middleCore.visible);
  await list.locator('[data-oem="991.605.186.00"]').click();
  assert.deepEqual(await coolingState(),context);
  checks.push('PET 901-004 supports #30/#36, separate highlight, no unit price, #33 alternatives and #34, #27 only without 153');
  await chooseFrame('00');
  const plain=await model();
  await checkCentre(false,false);
  assert.equal(fitted(plain.parts).length,0);
  assert(radar(plain.parts).every(p=>!p.visible&&p.ignored));
  assert(plain.parts.filter(p=>['Front981__acc','Front981__duct'].includes(p.key)).every(p=>!p.visible && p.ignored));
  await chooseFrame('01');
  await checkCentre(true,false);
  assert.deepEqual(await coolingState(),withoutRadar);
  checks.push('WM 660519 and 278519: four centre fits, open ACC lens axis, upper plug, paired 153 duct contact rings and CNY source');
  checks.push('matched side radiator datums, air path and center seal','22 cooling targets, shared positions and paired 105-017 bush highlight',
    '153 by default without checkbox, PR456 trim stays fitted, plain frame, 153 restored');

  const gpu=await page.evaluateHandle(()=>{
    const h=document.querySelector('.locator-glb');
    for(let f=h[Object.keys(h).find(k=>k.startsWith('__reactFiber$'))];f;f=f.return){
      for(let s=f.memoizedState;s;s=s.next){
        const r=s.memoizedState?.current;
        if(r?.isWebGLRenderer)return {renderer:r,gl:r.getContext(),textures:r.info.memory.textures};
      }
    }
    throw new Error('Garage renderer not mounted');
  });
  const layerSnapshot=()=>page.evaluate(()=>{
    const ids={};
    window.__rt.pickRoot.traverse(m=>{
      if(!m.isMesh)return;
      if(m.userData.assemblyId==="pm-engine")ids.engine??=m.geometry.uuid;
      if(m.name.startsWith("Exterior__other__SM_Disk_L_0000_Morph001"))ids.disc=m.geometry.uuid;
      if(m.userData.coolingDatum)ids.cooling??=m.geometry.uuid;
    });
    return ids;
  });
  const initialLayers=await layerSnapshot();
  assert(initialLayers.engine&&initialLayers.disc&&initialLayers.cooling);
  const switchFront=async(version,key)=>{
    const code={'boxster-sport':'XAT',spyder:'981SP',boxster:'009'}[version];
    await choice(null,code);
    await page.waitForFunction(k=>{
      const h=document.querySelector('.locator-glb');
      if(!h||document.querySelector('.locator-glb-overlay'))return false;
      let f=h[Object.keys(h).find(k=>k.startsWith('__reactFiber$'))];
      for(;f;f=f.return)for(let s=f.memoizedState;s;s=s.next){
        const rt=s.memoizedState?.current;
        if(!rt?.pickRoot?.traverse)continue;
        let found=false;
        rt.pickRoot.traverseVisible(m=>{if(m.userData.front981===k)found=true});
        if(found)return true;
      }
      return false;
    },'Front981__'+key,{timeout:30000});
    await state(page);
    const active=await layerSnapshot();
    assert.equal(active.engine,initialLayers.engine);
    for(const name of ['disc','cooling'])assert(active[name]&&active[name]!==initialLayers[name],version+' '+name);
  };
  for(const code of ['636','456'])if(await config.locator('[data-code="'+code+'"]').count())await removeCode(code);
  if(!await config.locator('[data-code="288"]').count())await choice(null,'288');
  const sideInlets=async(spyder,black=false)=>{
    for(const left of [true,false]){
      const trim=intakeBase+(left?'003_011_013':'002_010_012');
      const frame=sideKit+(left?'right':'left')+'_side_details__分块02';
      for(const [key,slot,sku,amount,faces] of [
        [trim,15,(left?'561':'562')+(black?'.03 041':'.02'),black?297.98:left?47.55:50.05,483],
        [frame,16,(left?'549':'550')+(spyder?'.04':'.03'),left?92.02:184.03,962],
        ['Exterior__other__981__channel'+(left?'L':'R'),18,left?'657.04':'658.04',null,3096],
      ]){
        const row=page.locator('[data-model-key="mesh:'+key+'"]');
        await row.click();
        const text=await row.locator('..').innerText();
        assert(text.includes('981.504.'+sku)&&text.includes('801-090 · '+slot)&&text.includes(amount==null?'参考价 —':cny(amount)),text);
        assert.equal(text.includes('089 黑色车身套装'),slot===15&&black);
        // Installed SUB1 surround in vehicle millimetres, not a local-space box.
        const expected=slot!==15?null:left?[798.7,218.8,-748.1,894.8,589,-438.6]:[-898.2,218.8,-748.1,-802.1,589,-438.6];
        await page.waitForFunction(({key,faces,black,expected})=>{
          const lit=[];
          window.__rt.pickRoot.traverseVisible(m=>{
            if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))lit.push(m);
          });
          if(lit.length!==1)return false;
          const m=lit[0];
          if(expected){
            if(!m.userData.intakeBlade)return false;
            m.updateWorldMatrix(true,false);
            const pos=m.geometry.attributes.position,v=m.position.clone();
            const lo=v.clone().setScalar(Infinity),hi=v.clone().setScalar(-Infinity);
            for(let i=0;i<pos.count;i++){
              v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
              lo.min(v);hi.max(v);
            }
            if([...lo.toArray(),...hi.toArray()].some((n,i)=>Math.abs(n-expected[i])>.25))return false;
          }
          return m.geometry.index?.count===faces*3&&(m.userData.garagePartName||m.parent.userData.garagePartName||m.name)===key&&
            (!m.userData.intakeBlade||[m.material].flat().every(mat=>(mat.color.getHex()===0x101113)===black));
        },{key,faces,black,expected},{timeout:3500});
        await row.click();
      }
    }
  };
  const checkCowl=async spyder=>{
    const baseXat=(await configRows()).includes('XAT Sport Design');
    for(const [key,number,figure,amount,faces] of [
      ['Exterior__front-trunk__718__GEO_Hood_SUB0__Car_Paint','991.511.011.04 GRV','803-000 · 1',1702.07,[942]],
      ['Exterior__front-trunk__718__GEO_Hood_SUB1','991.559.211.00','810-000 · 1',89.79,[88]],
      [pad,'991.559.215.02','810-000 · 2',11.21,[52]],
      [other+'GEO_L_door_SUB0__Car_Paint',spyder?'981.531.911.04 GRV':'981.531.911.05 GRV','804-000 · 1',null,[910]],
      [doorRef('handle'),'991.537.613.02','804-020 · 1',37.94,spyder?[2256]:[1080,1176]],
      [doorRef('handle','R'),'991.537.614.02','804-020 · 1',37.94,spyder?[2256]:[1080,1176]],
      [doorRef('corner'),'991.537.551.03 1E0','804-010 · 3',5.4,[94]],
      ...['L','R'].map((side,i)=>[doorRef('pivot',side),spyder?'981.731.'+(229+i)+'.00':'991.731.'+(219+i)+'.08',
        '809-050 · 8',spyder?i?178.02:187.4:i?252.1:302.58,[1096]]),
      [doorRef('cap'),spyder?'991.731.629.00 G2L':'991.731.619.00 G2L','809-050 · 4',spyder?158.81:137.35,[spyder?1045:1510]],
      [other+'MIRROR_L',spyder?'991.731.045.00':'991.731.035.06',spyder?'809-050 · 7':'809-050 · 6',spyder?149.44:128.03,[31]],
      [doorRef('baseSeal'),spyder?'981.731.835.00':'981.731.823.02','809-050 · '+(spyder?13:10),spyder?12.47:10.51,[192]],
      [doorRef('baseSeal','R'),spyder?'981.731.836.00':'981.731.824.02','809-050 · '+(spyder?13:10),spyder?12.47:11.06,[192]],
      ...spyder?[[doorRef('rim'),'991.731.631.00 G2L','809-050 · 6',150.86,[465]]]:[],
      [chassisRef('008'),'981.502.163.00 GRV','801-045 · '+(spyder?6:5),null,[330,392]],
      [chassisRef('007'),'981.502.164.00 GRV','801-045 · '+(spyder?6:5),1704.14,[330,392]],
      [quarter(true),'981.503.961.'+(spyder?'03':'02')+' GRV','801-050 · 1',null,[508,843]],
      [quarter(false),'981.503.962.'+(spyder?'03':'02')+' GRV','801-050 · 1',spyder?null:2269.68,[506,843]],
      ['Exterior__other__Source__hq_body_186__part_020','981.331.131.06','501-001 · 9',null,[88]],
      ['Exterior__other__Source__hq_body_186__part_021','981.331.132.06','501-001 · 9',null,[88]],
      ...['L','R'].flatMap((side,i)=>[
        [arch('front',side),'981.504.'+(501+i)+(spyder?'.11':baseXat?'.03':'.06'),'801-075 · '+(1+2*i),spyder?159.66:baseXat?(i?99.42:104.92):null,[spyder?3068:3180]],
        [arch('pillar',side),'981.504.'+(641+i)+'.00 1E0','801-075 · '+((spyder?12:11)+i),i?13.3:14.03,[2056]],
        [arch('wing',side),'991.555.'+(747+i)+'.00 1E0','801-075 · 20',i?14.29:15.95,[480]],
        [arch('return',side),'981.504.'+(503+i)+(spyder&&!i?'.01':'.00'),'801-075 · '+(2+2*i),null,[3650]],
        [arch('rear',side),'981.504.'+(505+i)+(spyder?'.01':'.00'),'801-075 · '+((spyder?10:14)+i),spyder?(i?76.03:57.64):(i?null:96.06),[2004]],
        ...spyder?[]:[
          [arch('inner',side),'991.504.'+(791+i)+'.00','801-075 · 9',i?12.78:19.5,[240]],
          [arch('outer',side),'991.504.'+(771+i)+'.00','801-075 · 10',12.78,[240]],
        ],
      ]),
      [floorRef(1),'981.504.405.01','801-070 · 1',null,[8256]],
      [floorRef(2),spyder?'991.504.601.04':'991.504.601.00','801-070 · 2',203.86,[4440,9216,spyder?22878:22906]],
      [floorRef(4),'991.504.603.00','801-070 · 4',192.01,[4796]],
      [floorRef(5),'991.504.605.00','801-070 · 5',188.59,[3804]],
      [floorRef(6),'991.504.606.00','801-070 · 6',188.59,[3804]],
      [floorRef(8),'981.504.609.00','801-070 · 8',260.98,[6108]],
      [axlePlate,spyder?'981.331.261.11':'981.331.261.02','501-001 · '+(spyder?12:8),null,[1960]],
      [chassisRef('006'),'981.502.529.00 GRV','801-045 · 3',null,[572]],
      [intakeBase+'005',spyder?'981.537.481.05':'981.537.481.02','804-010 · 9',spyder?39.98:37.98,[201]],
      [intakeBase+'004',spyder?'981.537.482.05':'981.537.482.02','804-010 · 9',39.98,[201]],
      [other+'EXT_GLASS_LEFT',spyder?'981.542.511.02':'981.542.511.00','805-000 · 3',213.45,[484]],
      [other+'EXT_GLASS_RIGHT',spyder?'981.542.512.02':'981.542.512.00','805-000 · 3',213.45,[484]],
      [screen,spyder?'981.541.911.38':'981.541.911.00','805-000 · 1',826.06,[332,534,536]],
      [wiper('L')+'SUB0',spyder?'991.628.121.02':'991.628.121.01','904-000 · 4',94.59,[586]],
      [wiper('R')+'SUB0',spyder?'991.628.122.03':'991.628.122.02','904-000 · 5',92.5,[588]],
      [wiper('L')+'brush','991.628.901.00','904-000 · 6',96.72,[684]],
      ...['L','R'].map(s=>[wiperCap(s),'991.628.305.00','904-000 · 7',2.89,[132]]),
    ]){
      const el=page.locator('[data-model-key="mesh:'+key+'"]');
      await el.click();
      const text=await el.locator('..').innerText();
      assert([number,figure,amount==null?"参考价 —":cny(amount)].every(x=>text.includes(x))&&!/EUR|€/.test(text),text);
      await page.waitForFunction(({key,faces})=>{
        const lit=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))lit.push(m);
        });
        if (/__arch_(pillar|wing)/.test(key) && lit[0]?.material.depthTest !== false) return false;
        const names=lit.map(m=>m.userData.exteriorGrille||m.userData.garagePartName||m.name);
        return (key.includes('__handle')&&faces.length===2 ? names.includes(key)&&names.includes(key.replace('__handle','__kessyStrip')) : names.every(n=>n===key))&&
          lit.map(m=>(m.geometry.index??m.geometry.attributes.position).count/3).sort((a,b)=>a-b).join()===faces.join();
      },{key,faces},{timeout:3500});
      if(key===arch('front')){
        assert.equal(await page.locator('[data-model-key*="981__arch_"]').count(),spyder?16:20);
        const gearbox=spyder?'480':'250';
        const fixedRow=config.locator('li[data-code="'+gearbox+'"]');
        assert(await fixedRow.locator('.front981-edit').isDisabled());
        assert.equal(await fixedRow.locator('.front981-remove').count(),0);
        await reveal();await addCode.click();
        assert.equal(await config.locator('[data-value="250"],[data-value="480"]').count(),0);
        await page.keyboard.press('Escape');
        assert.equal(await el.getAttribute('aria-expanded'),'true');
        if(!spyder)assert((await el.locator('..').innerText()).includes(baseXat?'981.504.501.03':'981.504.501.06'));
      }
      if(key===floorRef(1)){
        assert.doesNotMatch(text,/981[.]?504[.]?405[.]?03|¥/);
        const shield=await page.evaluate(key=>{
          const g=window.__rt.pickRoot.getObjectByName(key).geometry;
          const edges=new Set(), index=g.index.array;
          for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
            const a=index[i+j],b=index[i+(j+1)%3],back=b+':'+a;
            if(!edges.delete(back))edges.add(a+':'+b);
          }
          const next=new Map([...edges].map(edge=>edge.split(':')));
          const loops=[];
          while(next.size){
            const start=next.keys().next().value;
            let cur=start,count=0;
            do{
              if(!next.has(cur))throw Error('open shield edge');
              const n=next.get(cur);next.delete(cur);cur=n;count++;
            }while(cur!==start);
            loops.push(count);
          }
          return loops.sort((a,b)=>a-b);
        },key);
        assert.deepEqual(shield,[16,16,16,16,16,16,272]);
      }
      if(key===doorRef('handle')&&!spyder){
        await choice(null,'625');
        assert((await el.innerText()).includes('991.537.613.03'));
        assert.equal(await el.getAttribute('aria-expanded'),'true');
        const coverAlpha=()=>page.evaluate(id=>window.__rt.pickRoot.getObjectByName(id).material.opacity,doorRef('kessyStrip'));
        assert(await coverAlpha()<0.15);
        for(const [side,slot,oem,price] of [['L',9,'991.537.723.01',64.01],['R',10,'991.537.724.01',67.38]]){
          const id=doorRef('kessyStrip',side);
          const row=page.locator('[data-model-key="mesh:'+id+'"]');
          await row.click();
          const text=await row.locator('..').innerText();
          assert.equal(await coverAlpha(),1);
          assert([oem,'804-020 · '+slot,'625','2014',cny(price)].every(v=>text.includes(v)),text);
          await page.waitForFunction(id=>{
            const lit=[];
            window.__rt.pickRoot.traverseVisible(m=>{
              if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))lit.push(m);
            });
            return lit.length===1&&lit[0].name===id&&lit[0].geometry.index.count===3240;
          },id,{timeout:3500});
        }
        await removeCode('625');
        assert.equal(await page.locator('[data-model-key*="981__kessyStrip"]').count(),0);
        assert.equal(await page.locator('[data-model-key].active').count(),0);
        assert((await el.innerText()).includes(number));
        continue;
      }
      if(key===other+'MIRROR_L'){
        await choice(null,'256');
        await choice(null,'265');
        assert((await el.innerText()).includes(spyder?'991.731.045.03':'991.731.035.05'));
        await choice('265','263');
        assert((await el.innerText()).includes(spyder?'991.731.045.02':'991.731.035.04'));
        for(const id of ['263','256'])await removeCode(id);
        if(!spyder){
          await choice(null,'258');
          for(const [i,side] of ['L','R'].entries()){
            const pivot=doorRef('pivot',side);
            const row=page.locator('[data-model-key="mesh:'+pivot+'"]');
            assert((await row.innerText()).includes('991.731.'+(219+i)+'.10'));
            await page.waitForFunction(id=>window.__rt.pickRoot.getObjectByName(id).geometry.index.count===3420,pivot,{timeout:3500});
          }
          await removeCode('258');
        }
        assert((await el.innerText()).includes(number));
      }
      if(key===screen){
        for(const [remove,add,end] of [[null,'567',spyder?'39':'02'],[null,'440',spyder?'37':'03'],[null,'631','23'],['567','568','21']]){
          await choice(remove,add);
          assert((await el.innerText()).includes('981.541.911.'+end),end);
          const door=page.locator('[data-model-key="mesh:'+other+'EXT_GLASS_LEFT"]');
          assert((await door.innerText()).includes('981.542.511.'+(spyder||end==='23'||end==='21'?'02':'00')));
          assert.equal(await el.getAttribute('aria-expanded'),'true');
        }
        for(const id of ['631','440','568'])await removeCode(id);
        assert((await el.innerText()).includes(number));
      }
      await el.click();
    }
  };
  const checkStopLamp=async spyder=>{
    assert.equal(await page.locator('[data-model-key="mesh:'+rootMarker+'"]').count(),0);
    await checkCowl(spyder);
    if(spyder)for(const side of ['L','R']){
      const paints=await page.evaluate(keys=>keys.map(k=>{
        const m=window.__rt.pickRoot.getObjectByName(k).material;
        return [m.color.getHex(),m.roughness,m.metalness];
      }),[doorRef('cap',side),doorRef('rim',side),other+'GEO_'+side+'_door_SUB0__Car_Paint']);
      assert.deepEqual(paints[1],paints[0]);assert.deepEqual(paints[2],paints[0]);
    }
    const lamp='Exterior__other__718__EXT_GLASS_REAR';
    const rowFor=ref=>page.locator('[data-model-key="mesh:'+ref+'"]');
    for(const ref of joined)assert.equal(await rowFor(ref).count(),0);
    const seal=intakeBase+'001';
    const lid='Exterior__rear-trunk__718__GEO_Chassis_SUB0__tail_lid__Car_Paint';
    const deck=rowFor(lid),top='Exterior__soft-top__SM_SoftTop_0000001_MAT_';
    for(const name of ['SoftTop_0','Glass067_0'])assert.equal(await rowFor(top+name).count(),spyder?0:1);
    const shape=await page.evaluate(({lid,top})=>{
      const root=window.__rt.pickRoot, panel=root.getObjectByName(lid);
      const world=panel.matrixWorld, p=panel.geometry.attributes.position, v=panel.position.clone();
      const y=[0,0];
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(world);
        if(Math.abs(v.x)>.25&&Math.abs(v.x)<.39)y[Number(v.x>0)]=Math.max(y[Number(v.x>0)],v.y);
      }
      return {source:panel.userData.deckSource??null,peaks:y,canopy:!!root.getObjectByName(top+'SoftTop_0'),
        rearGlass:!!root.getObjectByName(top+'Glass067_0'),liner:!!root.getObjectByName('Cabin__liner__718__GEO_Chassis_SUB5')};
    },{lid,top});
    assert.equal(shape.source,spyder?'flat-six/spyder-982.glb':null);
    assert(shape.peaks.every(y=>spyder?y>.95:y<.90));
    for(const on of [shape.canopy,shape.rearGlass,shape.liner])assert.equal(on,!spyder);
    const checkRadio=async option=>{
      const id=spyder?(option?'12':'11'):(option?'06':'05');
      const info=await deck.locator('..').innerText();
      assert(info.includes('981.512.011.'+id+' GRV')&&info.includes('803-005 · 1'),info);
      assert.equal(await deck.getAttribute('aria-expanded'),'true');
      assert.equal(await config.locator('[data-code="686"],[data-code="690"]').count(),option?1:0);
      if(option)assert(info.includes(option)&&await config.locator('[data-code="'+option+'"]').count()===1);
      if(spyder)assert(info.includes(option?'参考价 —':cny(3988.05)),info);
    };
    await deck.click();await checkRadio(null);
    await choice(null,'686');await checkRadio('686');
    await choice(null,'690');await checkRadio('690');
    await choice('690','686');await checkRadio('686');
    await choice('686','688');await checkRadio(null);
    await choice('688','691');await checkRadio(null);
    await removeCode('691');await checkRadio(null);await deck.click();
    const rail='Exterior__other__981__roof';
    assert.equal(await page.locator('[data-model-key^="mesh:'+rail+'"]').count(),spyder?4:0);
    for(const [ref,oem,slot,faces,price] of [
      ...spyder?[
        [seal,'981.514.641.00','803-005 · 24',[720]],
        [rail+'RailL','981.504.195.00 OK1','811-015 · 4',[408]],
        [rail+'RailR','981.504.196.00 OK1','811-015 · 4',[408]],
        [rail+'EndL','981.504.193.00','811-015 · 8',[291],131.3],
        [rail+'EndR','981.504.194.00','811-015 · 8',[291],262.6],
        ...['L','R'].flatMap((side,i)=>[
          ['Exterior__other__981__deckPanel'+side,'981.512.'+(171+i)+'.01 OK1','803-005 · '+(63+i),[815]],
          ['Exterior__other__981__deckInsert'+side,'981.567.'+(687+i)+'.00 1E0','803-005 · '+(60+i),[122]]
        ]),
        [lid,'981.512.011.11 GRV','803-005 · 1',[1416],3988.05],
      ]:[[seal,'981.504.197.02','811-015 · 8',[2118],220.21]],
      [intakeBase+'009',spyder?'981.567.475.00':'981.561.475.03','811-015 · 9',[89],spyder?179.89:97.13],
      [intakeBase+'008',spyder?'981.567.476.00':'981.561.476.03','811-015 · 9',[89],spyder?179.89:48.46],
      [lamp,spyder?'991.631.181.03':'981.631.181.03',spyder?'905-005 · 12':'905-005 · 9',spyder?[66,80]:[22,32]],
      [chassisRef('010'),spyder?'981.512.374.00 G2X':'981.512.715.00',spyder?'905-005 · 10':'905-005 · 11',[spyder?474:158]],
      [chassisRef('005'),spyder?'981.504.661.15':'981.504.661.06','801-090 · 1',[1831]],
      [chassisRef('004'),spyder?'981.504.662.15':'981.504.662.06','801-090 · 1',[1831]],
    ]){
      const row=rowFor(ref);
      await row.click();
      const info=await row.locator('..').innerText();
      assert(info.includes(oem)&&info.includes(slot),info);
      if(price)assert(info.includes(cny(price))&&!/EUR|€/.test(info)&&info.includes('后继号')===!spyder,info);
      if(slot==='801-090 · 1'&&!spyder)assert(info.includes(cny(202.84)),info);
      if(ref===lamp)assert(info.includes(cny(spyder?139:124.87))&&!/EUR|€/.test(info),info);
      await page.waitForFunction(({names,faces})=>{
        const hits=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))hits.push([m.name,m.geometry.index.count/3]);
        });
        return hits.length===names.length&&names.every((n,i)=>hits.some(([k,f])=>k===n&&f===faces[i]));
      },{names:ref===lamp?[lamp,stopRim]:[ref],faces},{timeout:3500});
      await row.click();
    }
  };
  const checkWholeIntakes=async spyder=>{
    await front.click();
    await checkStopLamp(spyder);
    await sideInlets(spyder);
    if(!spyder){
      await choice(null,'089');
      await sideInlets(false,true);
      assert((await page.locator('[data-model-key="mesh:'+other+'EXT_GLASS_LEFT"]').innerText()).includes('981.542.511.02'));
      await removeCode('089');
      await sideInlets(false);
      checks.push('801-090 #15/16: fitted single vane frames, 089 trim, CNY, side selection and return');
    }
    const prefix='mesh:Exterior__front-bumper__';
    const parts=spyder?['frameL','frameR','backL','backR','braceL','braceR','grilleL','grilleR',
      'frameTop','grilleTop','ductTop','spoiler','undertray']:['braceL','braceR','guideL','guideR','insertL','insertR'];
    for(const key of parts){
      const trim=key==='frameL'||key==='frameR';
      const suffix=trim?'SM_FrontKit_0000003_MAT_Details_MAT130_0__'+(key==='frameL'?'right':'left')+'_front_trim'
        :(spyder?'981SP__':'802-002__')+key;
      const row=page.locator('[data-model-key="'+prefix+suffix+'"]');
      const part=allParts.find(r=>r.key===key&&(spyder?r.model==='981SP':r.figure==='802-002'&&(!key.startsWith('insert')||r.pr==='-089')));
      assert((await row.innerText({timeout:4000})).includes(part.oem),key);
      await row.click();
      const info=await row.locator('..').innerText();
      assert(info.includes(part.name)&&info.includes(cny(part.eur)),info);
      const lit=await page.evaluate(()=>{
        const hits=new Set();
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))hits.add(m.name);
        });
        return [...hits];
      });
      assert.deepEqual(lit,['Front981__'+key]);
    }
    const visible=await page.evaluate(()=>{
      const parts=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        const k=m.userData.coolingKey;
        if(m.isMesh&&/^(inlet|condenser|condenserSeal)[LR]$/.test(k)&&m.userData.pickIgnore&&m.material.opacity===1)parts.push(k);
      });
      return parts.sort();
    });
    assert.deepEqual(visible,['condenserL','condenserR','condenserSealL','condenserSealR','inletL','inletR']);
    await front.click();
    checks.push((spyder?'981SP':'XAT')+' complete exterior: intake OEM, CNY, isolated geometry and cooling behind both openings');
  };
  const baseModel=(await configRows())[0];
  assert.match(baseModel,/^00[89] /);
  await switchFront('boxster-sport','spoiler');
  assert.deepEqual(await configRows(),[baseModel,'153 中央散热器','195 70 Ah 蓄电池','250 PDK 双离合变速箱','288 大灯清洗','423 20″ Carrera S 亮黑','551 挡风罩','810 前排脚垫','XAT Sport Design']);
  await checkFasciaMounts(false);
  const xat=allParts.filter(r=>!r.model&&['801-070','802-002','802-020','901-004'].includes(r.figure)&&r.pr!=='-011,-XAT');
  const xatKeys=[...new Set(xat.map(r=>'Front981__'+r.key)),'Front981__drlL','Front981__drlR'].sort();
  const xatModel=await model();
  await checkFloor(false);
  assert.equal(xat.length,57);
  assert.equal(await list.locator('li').count(),36);
  assert(xatModel.parts.filter(r=>r.key.startsWith('Front981__drl')&&!r.region).every(r=>!r.visible&&r.ignored));
  assert.deepEqual([...new Set(xatModel.parts.filter(r=>!r.key.startsWith('Front981__drl')||r.region).map(r=>r.key))].sort(),[...xatKeys,...bayFans].sort());
  assert((await coolingState()).middleCore.visible);
  assert.equal(await removedPreview.count(),0);
  assert(xatModel.parts.filter(p=>structural.includes(p.key)).every(p=>p.visible&&p.ignored&&p.opacity===0.12));
  assert.doesNotMatch(await list.innerText(),/undefined|EUR|GBP|USD|€|螺丝|卡扣|981\.505\.010\./);
  for(const [side,oem,successor,price] of [['L','981.631.187.00','98163118701',272.63],['R','981.631.188.00','98163118801',274.66]]){
    const key='Front981__drl'+side;
    const button=list.locator('[data-model-key="'+key+'"]');
    assert.equal(await button.getAttribute('data-oem'),oem);
    assert.match(await button.innerText(),/XAT Sport Design/);
    assert((await button.innerText()).includes('→ '+successor));
    assert.equal(await button.locator('.front981-price').innerText(),'¥'+(price*fx).toFixed(2));
    await button.click();
    const {parts,shell}=await model();
    const lit=parts.filter(p=>p.visible&&p.glow>0);
    assert.deepEqual(lit.map(p=>p.faces/3).sort((a,b)=>a-b),[33,40]);
    assert(lit.every(p=>p.key===key&&p.region&&p.opacity===1&&!p.ignored));
    assert(shell.every(v=>v===0.055));
    await button.click();
  }
  checks.push('XAT ENU 32/14 #11/12: lower glass and light only, 73 faces on each side, original OEM and CNY');
  const xatSection=await frontSection([-0.354,-0.177,0,0.177,0.354,-0.43,-0.265,-0.09,0.09,0.265,0.43]);
  for(const [i,s] of xatSection.sections.entries()){
    assert(Number.isFinite(s.beam));
    if(i<5)assert.equal(s.front,-Infinity,'XAT clear foam bore at x='+s.x);
    else assert(s.front-s.back>0.09&&s.back>=s.beam&&s.back-s.beam<0.001,'XAT rail bed at x='+s.x);
  }
  const boxes=await page.evaluate(()=>{
    const root=window.__rt.pickRoot,out={};
    root.updateWorldMatrix(true,true);
    root.traverseVisible(m=>{
      const k=m.userData.front981?.slice(10);
      if(!m.isMesh||!['guideL','guideR','spacer','braceL','braceR'].includes(k))return;
      const p=m.position.clone(),pos=m.geometry.attributes.position;
      const b=out[k]??=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
        for(let j=0;j<3;j++){
          b[j]=Math.min(b[j],p.getComponent(j));
          b[j+3]=Math.max(b[j+3],p.getComponent(j));
        }
      }
    });
    return out;
  });
  assert(boxes.spacer[1]>0.46&&boxes.spacer[4]<0.51&&boxes.spacer[5]<1.91);
  for(const side of ['L','R']){
    const guide=boxes['guide'+side],brace=boxes['brace'+side];
    assert(guide[2]>1.89&&guide[5]<2.01&&guide[4]<0.30&&guide[1]>0.19);
    assert(brace[3]-brace[0]>0.35&&brace[4]<boxes.spacer[1]);
  }
  assert.deepEqual(await checkApron(true),[]);
  const [tabs,deck,trim]=await jointContacts([['lip','spoiler'],['spoiler','cover'],['spoiler','spoilerTrim']]);
  assert(tabs>=250&&deck>=700&&trim>=10,JSON.stringify({tabs,deck,trim}));
  const sportLip=list.locator('[data-model-key="Front981__lip"]');
  assert.equal(await sportLip.getAttribute('data-oem'),'981.505.457.01');
  const sportSpan=await page.evaluate(()=>{
    const x=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if(!m.isMesh||m.userData.front981!=='Front981__lip')return;
      const p=m.geometry.attributes.position,v=m.position.clone();
      for(let i=0;i<p.count;i++)x.push(v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).x);
    });
    return [Math.min(...x),Math.max(...x)];
  });
  assert(sportSpan[0]<-0.67&&sportSpan[1]>0.67);
  checks.push('XAT ENU 32/14 Fig.7: #3 four windows and central web, #4 trim seam, #5 outer returns, tab seats and centre bore');
  checks.push('XAT 32/14 Fig.2/6: five through bores, rail bed, upper struts, separate spacer seats and horn funnels');
  await checkWholeIntakes(false);
  await coolingJoints(96);
  assert.deepEqual(await jointContacts(intakeJoints),[384,384],'XAT front and rear landing rings');
  await page.screenshot({path:path.join(output,'sport-design.png')});
  const rate=JSON.parse(fs.readFileSync(path.join(root,'data/seed/fx.json'))).rates_to_cny.EUR;
  const chooseFront=async row=>{
    const key='Front981__'+row.key;
    const targets=list.locator('[data-model-key="'+key+'"]');
    if(!await targets.and(page.locator('[aria-pressed=true]')).count())await targets.first().click({timeout:4000});
    const button=targets.and(page.locator('[data-oem="'+row.oem+'"][data-finish="'+row.finish+'"]'));
    if(await button.getAttribute('aria-pressed',{timeout:3000})!=='true')await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true',row.oem+row.finish);
    const label=await button.innerText();
    assert(label.includes(row.name)&&!label.includes('undefined'));
    if(row.eur){
      const price=await button.locator('.front981-price').innerText();
      assert.match(price,/^¥\d+\.\d{2}$/);
      assert(Math.abs(Number(price.slice(1))-row.eur*rate)<0.00501,price);
    }else assert.equal(row.key,'accMount');
    const result=(await model()).parts;
    const lit=result.filter(p=>p.visible&&p.glow>0);
    assert(lit.length&&lit.every(p=>p.key===key&&!p.ignored),row.oem+' '+JSON.stringify(lit.slice(0,1)));
    if(row.key==='cover'){
      assert.equal(result.filter(p=>p.visible&&p.tip).length,row.pr.split(',').includes('636')?4:0);
      assert.equal(result.some(p=>p.visible&&p.key==='Front981__washerL'),row.pr.split(',').includes('288'));
    }
    if(row.key==='duct'&&!row.model){
      assert.equal(result.some(p=>p.visible&&p.key==='Front981__accSensor'),row.pr==='456');
      assert.equal(lit.length,1);
      await checkCarrier(row.pr==='456',true);
      const notch=await page.evaluate(()=>{
        let low=Infinity;
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.userData.front981!=='Front981__duct')return;
          const pos=m.geometry.attributes.position,p=m.position.clone();
          for(let i=0;i<pos.count;i++){
            p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
            if(Math.abs(p.x)<0.06&&p.z>2.12&&p.z<2.149)low=Math.min(low,p.y);
          }
        });
        return low;
      });
      assert(Number.isFinite(notch)&&notch>0.14&&notch<0.17);
      assert.equal(notch<0.157,row.pr==='456','ACC lower clearance');
    }
    if(row.key.startsWith('plate'))assert.equal(lit.length,1);
  };
  for(const row of xat.filter(r=>!structural.includes('Front981__'+r.key)&&!electronics.includes('Front981__'+r.key)))
    await chooseFront(row);
  await page.getByRole('button',{name:'透视',exact:true}).click();
  await page.getByRole('button',{name:'电子件',exact:true}).click();
  assert.equal(await list.locator('li').count(),8);
  await checkBayFans(false);
  assert.deepEqual(await list.locator('[data-model-key^="Front981__rear"]').evaluateAll(es=>es.map(e=>e.dataset.modelKey)),
    ['Front981__rearPdc','Front981__rearSeal']);
  for(const row of xat.filter(r=>electronics.includes('Front981__'+r.key)))await chooseFront(row);
  await page.getByRole('button',{name:'散热系统',exact:true}).click();
  await radiatorSeats();
  await commonCap();
  checks.push('105-017 Boxster and Sport Design: both upper fork and lower pin pairs seat in the frame');
  assert.equal(await list.locator('li').count(),22);
  for(const [key,oem,pr] of [['inletL','981.575.221.00','XAT'],['inletL','981.575.321.04','011'],
    ['inletR','981.575.322.04','011'],['inletR','981.575.222.00','XAT']]){
    const row=list.locator('[data-oem="'+oem+'"]');
    await row.click({timeout:4000});
    assert.equal(await row.getAttribute('aria-pressed'),'true');
    const label=await row.innerText();
    assert(label.includes(pr==='011'?'011 GTS':'XAT Sport Design'));
    if(pr==='011')assert.equal(await row.locator('.front981-price').innerText(),'¥'+(61.12*rate).toFixed(2));
    else assert.equal(await row.locator('.front981-price').count(),0,'do not borrow a GTS price for a kit number');
    const other=key==='inletL'?'inletR':'inletL';
    assert((await list.locator('[data-model-key="Front981__'+other+'"]').innerText()).includes(pr==='011'?'011 GTS':'XAT Sport Design'));
    assert.equal((await configRows())[0],pr==='011'?'011 GTS':baseModel);
    assert.equal(await config.locator('[data-code="XAT"]').count(),1);
    const actual=await inletState();
    assert.deepEqual(actual.map(r=>r.key).sort(),['inletL','inletR']);
    assert(actual.every(r=>r.pr===pr&&r.lit===(r.key===key)&&!r.blocked&&!r.interference),JSON.stringify(actual));
    assert(actual.find(r=>r.key==='inletR').bore>=40);
    if(key==='inletL'&&pr==='011')await page.screenshot({path:path.join(output,'sport-011-inlets.png')});
  }
  checks.push('WM 278519 #36: both folded ears meet beam at eight locations; centre duct relief only with ACC on standard and XAT');
  checks.push('XAT ENU 32/14 Fig.2 #13/16 and PET 813-020 PR 011: paired fit, separate price sources, right probe aperture, beam relief and lip contact');
  await exteriorTab.click();
  assert.equal((await configRows())[0],baseModel);
  await choice(null,'011');
  if(!await config.locator('[data-code="605"]').count())await choice(null,'605');
  const cap=list.locator('[data-model-key="Front981__drlCap"]');
  assert.equal(await cap.getAttribute('data-oem'),'987.631.291.00');
  await cap.click();
  assert.equal((await model()).parts.filter(p=>p.key==='Front981__drlCap'&&p.visible&&p.glow>0).length,4);
  await removeCode('605');
  assert(!(await model()).parts.some(p=>p.key.startsWith('Front981__drl')&&p.visible));
  await page.getByRole('button',{name:'透视',exact:true}).click();
  await page.getByRole('button',{name:'电子件',exact:true}).click();
  for(const [side,oem,price] of [['L','981.631.251.00',83.62],['R','981.631.252.00',84.26]]){
    const key='Front981__drlModule'+side, button=list.locator('[data-model-key="'+key+'"]');
    assert.equal(await button.getAttribute('data-oem'),oem);
    assert.equal(await button.locator('.front981-price').innerText(),'¥'+(price*fx).toFixed(2));
    await button.click();
    const lit=(await model()).parts.filter(p=>p.visible&&p.glow>0);
    assert(lit.length>0&&lit.every(p=>p.key===key&&!p.ignored));
    assert.equal(await config.locator('[data-code="605"]').count(),1);
  }
  await exteriorTab.click();
  await choice('011',baseModel.slice(0,3));
  await choice(null,'XAT');
  assert.equal(await cap.count(),0);
  checks.push('011+605 PET 905-002 #23 modules and #25 cap: independent left/right, CNY, PR restore, XAT isolation');
  if(!await config.locator('[data-code="288"]').count())await choice(null,'288');
  await switchFront('spyder','grilleCentre');
  assert.deepEqual(await discSizes(false),{front:[[34,340,340],[34,340,340]],rear:[[28,330,330],[28,330,330]]});
  checks.push('981SP non-PCCB: both axles 340 x 34 and 330 x 28 mm');
  const spyderCodes=['981SP Spyder','195 70 Ah 蓄电池','288 大灯清洗','393 20″ Spyder 哑黑','480 6 速手动变速箱','605 LED 日间行车灯','810 前排脚垫'];
  assert.deepEqual(await configRows(),spyderCodes);
  assert(await config.locator('[data-code="393"] .front981-edit').isDisabled());
  await reveal();await addCode.click();
  for(const code of ['395','400','423','423-340','423-XDH','427','XRT','429'])assert.equal(await config.locator('[data-value="'+code+'"]').count(),0);
  await page.keyboard.press('Escape');
  await checkFasciaMounts(true);
  await checkWholeIntakes(true);
  const spyder=allParts.filter(r=>r.model==='981SP'&&(r.figure==='801-070'||r.figure==='905-002'||r.figure.startsWith('802-')));
  const spyderModel=await model();
  await checkFloor(true);
  const [lipSeats,traySeats]=await jointContacts([['spoiler','cover'],['undertray','cover']]);
  assert(lipSeats>=900&&traySeats>=650,'Spyder front spoiler and undertray meet the lower cover');
  const endBores=[-794,794].flatMap(x=>[{x,z:1828},{x,z:1823,solid:true}]);
  assert.deepEqual(await checkSkins([...endBores,{x:0,z:2226,h:101.51}],['cover','spoiler'],6),[]);
  const trayProbes=[-584,-442,-210,0,210,442,584].flatMap(x=>[{x,z:1830},{x:x+7,z:1830,solid:true}]);
  for(let i=-4;i<=4;i++)trayProbes.push({x:i*134,z:1920,h:[60.41,59.67,72.46,73.05,70.47][Math.abs(i)]});
  trayProbes.push({x:62,z:1920,h:65.74},{x:0,z:1804,h:85.5});
  assert.deepEqual(await checkSkins(trayProbes,['undertray'],3),[]);
  checks.push('981SP 802-000 #3/4: two end apertures, nine pressed channels and seven open seats ahead of 801-070 #2');
  assert.equal(spyder.length,53);
  assert.equal(await list.locator('li').count(),46);
  const spyderMarkers=spyder.filter(r=>r.figure==='905-002'&&r.pos===29);
  assert.deepEqual(spyderMarkers.map(r=>[r.oem,r.pricedAs,r.eur,r.amberLens]),[
    ['991.631.255.05','99163125507',76.48,false],['991.631.257.04','99163125706',69.17,true],
    ['991.631.256.05','99163125607',76.48,false],['991.631.258.04','99163125805',41.51,true]]);
  assert(!spyderModel.parts.some(p=>installedLamps.includes(p.key)));
  assert.deepEqual(await jointContacts([['cover','repeaterL'],['cover','repeaterR']]),[351,351]);
  const spyderLights=spyder.filter(r=>r.figure==='905-002'&&r.pos!==29);
  assert.deepEqual(spyderLights.map(r=>[r.pos,r.key,r.oem,r.pr]),[
    [24,'drlCap','987.631.291.00','605'],[26,'drlL','981.631.187.00','605'],[26,'drlR','981.631.188.00','605'],
    [27,'drlModuleL','981.631.251.00','605'],[27,'drlModuleR','981.631.252.00','605']]);
  assert.deepEqual(spyderLights.filter(r=>r.pos===26).map(r=>[r.pricedAs,r.eur]),[['98163118701',272.63],['98163118801',274.66]]);
  assert.deepEqual(await jointContacts([['frameL','drlL'],['frameR','drlR']]),[160,160]);
  await removeCode('605');
  assert.deepEqual(await configRows(),spyderCodes.filter(row=>!row.startsWith('605 ')));
  assert(!(await model()).parts.some(p=>p.visible&&p.key.startsWith('Front981__drl')));
  await chooseFront(spyder.find(r=>r.key==='floorFront'));
  await choice(null,'605');
  assert.deepEqual(await configRows(),spyderCodes);
  await chooseFront(spyder.find(r=>r.key==='undertray'));
  await checkFloor(true);
  assert.deepEqual(await jointContacts([['frameL','drlL'],['frameR','drlR']]),[160,160]);
  checks.push('981SP 905-002 PR605 toggle keeps Spyder, both lamp seats, 801-070 floor and independent 802-000 shield');
  assert.deepEqual([...new Set(spyderModel.parts.map(r=>r.key))].sort(),
    [...new Set(spyder.map(r=>'Front981__'+r.key)),...bayFans].sort());
  assert((await coolingState()).middleCore.visible);
  assert(spyderModel.parts.filter(p=>p.key==='Front981__beam').every(p=>p.visible&&p.ignored&&p.opacity===0.12));
  const cornerMargins=await page.evaluate(()=>{
    const skin=[[],[]],corners=[[],[]];
    window.__rt.pickRoot.traverseVisible(m=>{
      const key=m.userData.front981?.slice(10);
      if(!m.isMesh||!['cover','cornerL','cornerR'].includes(key))return;
      const pos=m.geometry.attributes.position,idx=m.geometry.index;
      const point=i=>m.position.clone().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      if(key!=='cover'){
        for(let i=0;i<pos.count;i++)corners[Number(key==='cornerL')].push(point(i));
        return;
      }
      if(!idx)return;
      for(let i=0;i<idx.count;i+=3){
        const a=point(idx.getX(i));
        if(Math.abs(a.x)<0.7||a.y<0.46||a.z>1.87)continue;
        skin[Number(a.x>0)].push([a,point(idx.getX(i+1)),point(idx.getX(i+2))]);
      }
    });
    return corners.map((points,side)=>{
      let margin=Infinity;
      for(const p of points){
        let outside=-Infinity;
        for(const [a,b,c] of skin[side]){
          if(p.y<Math.min(a.y,b.y,c.y)||p.y>Math.max(a.y,b.y,c.y))continue;
          const det=(b.z-c.z)*(a.y-c.y)+(c.y-b.y)*(a.z-c.z);
          if(Math.abs(det)<1e-12)continue;
          const u=((b.z-c.z)*(p.y-c.y)+(c.y-b.y)*(p.z-c.z))/det;
          const v=((c.z-a.z)*(p.y-c.y)+(a.y-c.y)*(p.z-c.z))/det;
          if(Math.min(u,v,1-u-v)>=0)outside=Math.max(outside,Math.abs(u*a.x+v*b.x+(1-u-v)*c.x));
        }
        margin=Math.min(margin,outside-Math.abs(p.x));
      }
      return margin;
    });
  });
  assert(cornerMargins.every(n=>n>0&&n<0.01),'Spyder outer corners behind paint: '+cornerMargins);
  checks.push('981SP #13 corner to cover minimum X margins (mm): '+cornerMargins.map(n=>(n*1000).toFixed(2)));
  const ventSpans=await page.evaluate(()=>{
    const xs=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if(!m.isMesh||m.userData.front981!=='Front981__frameTop')return;
      const p=m.geometry.attributes.position,idx=m.geometry.index;
      const pts=Array.from({length:p.count},(_,i)=>{
        const {x,y}=m.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
        return {x,t:y-490-0.000035*x*x};
      });
      for(let i=0;i<idx.count;i+=3)for(let j=0;j<3;j++){
        const a=pts[idx.getX(i+j)],b=pts[idx.getX(i+(j+1)%3)];
        if((a.t>=0)!==(b.t>=0))xs.push(a.x+(b.x-a.x)*a.t/(a.t-b.t));
      }
    });
    const spans=[];
    for(const x of xs.sort((a,b)=>a-b)){
      if(!spans.length||x-spans.at(-1)[1]>11)spans.push([x,x]);
      else spans.at(-1)[1]=x;
    }
    return spans;
  });
  assert.equal(ventSpans.length,6,'two ends and four ribs across the Spyder upper opening');
  assert(ventSpans.slice(1).every(([x],i)=>x-ventSpans[i][1]>130),'five clear upper windows');
  assert.deepEqual(await jointContacts([['frameTop','grilleTop'],['grilleTop','ductTop']]),[1024,128]);
  assert.deepEqual(spyder.filter(r=>['frameTop','grilleTop'].includes(r.key)).map(r=>[r.pos,r.pricedAs,r.product]),
    [[6,'991505567901E0',24698],[7,'99150571792',46943]]);
  checks.push('981SP 802-001 #6/7/15: five upper openings, two grille seats and continuous duct outlet');
  for(const side of ['Centre','L','R']){
    const frame=side==='Centre'?'centre':'frame'+side,grid='grille'+side,back='back'+side;
    const contacts=await jointContacts([[frame,grid],[grid,back],[frame,back]]);
    assert.deepEqual(contacts,[960,480,480],side+' grille seated between the two retaining frames');
    if(side==='Centre')continue;
    const [rim,frontSeat,rearSeat]=await jointContacts([[frame,'cover'],[frame,'brace'+side],[back,'brace'+side]]);
    assert(rim>=160&&frontSeat>=80&&rearSeat>=160,side+' cover and upper reinforcement seats');
  }
  const lampSections=await page.evaluate(()=>{
    const result=[];
    for(const sign of [-1,1])for(const dx of [-95,0,95]){
      const x=sign*(588+dx),y=348+0.146*dx-0.00024*dx*dx;
      const hits=[false,false,false];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(!m.isMesh||m.userData.front981!=='Front981__frame'+(sign>0?'L':'R'))return;
        const p=m.geometry.attributes.position,idx=m.geometry.index;
        const points=Array.from({length:p.count},(_,i)=>m.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
        for(let i=0;i<idx.count;i+=3){
          const [a,b,c]=[0,1,2].map(j=>points[idx.getX(i+j)]);
          if(x<Math.min(a.x,b.x,c.x)||x>Math.max(a.x,b.x,c.x))continue;
          const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
          if(Math.abs(det)<1e-7)continue;
          for(const [j,dy] of [-17,0,17].entries()){
            const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y+dy-c.y))/det;
            const v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y+dy-c.y))/det;
            if(Math.min(u,v,1-u-v)>=-0.0001)hits[j]=true;
          }
        }
      });
      result.push(hits);
    }
    return result;
  });
  assert.deepEqual(lampSections,Array(6).fill([true,false,true]));
  checks.push('981SP 802-001 #1-5/8/9: three sandwiched grilles, both lamp openings and reinforcement seats');
  await coolingJoints(240);
  const jointCounts=await jointContacts([['backCentre','duct'],['backL','inletL'],['backR','inletR'],['radFrame','ductTop'],
      ['wingL','filmL'],['wingR','filmR']]);
  assert.deepEqual(jointCounts.slice(0,4),[480,480,480,128],'Spyder duct flange contact loops');
  assert(jointCounts[4]>600&&jointCounts[4]===jointCounts[5],'both adhesive layers meet their spoilers');
  checks.push('981 common inner seats and lateral strips; 981SP 802-000 #5/6 contact, #12/16 seats and #13 corners');
  const bearings=await page.evaluate(()=>{
    const sides=[-1,1].map(()=>({}));
    window.__rt.pickRoot.traverseVisible(m=>{
      const key=m.userData.front981?.slice(10)??m.userData.coolingKey;
      if(!m.isMesh||!['middleUpper','middleLower','middleHose6','middleHose7','pivot'].includes(key))return;
      const attr=m.geometry.attributes.position, v=m.position.clone();
      for(let i=0;i<attr.count;i++){
        v.fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld);
        const row=sides[Number(v.x>0)];
        const box=row[key]??=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
        for(const [j,value] of [Math.abs(v.x),v.y,v.z].entries()){
          box[j]=Math.min(box[j],value);
          box[j+3]=Math.max(box[j+3],value);
        }
      }
    });
    return sides;
  });
  for(const [i,{middleUpper:upper,middleLower:lower,pivot,...hoses}] of bearings.entries()){
    const centre=(box,axis)=>(box[axis]+box[axis+3])/2;
    for(const axis of [1,2])assert(Math.abs(centre(lower,axis)-centre(pivot,axis))<0.0001);
    assert(pivot[0]<lower[0]&&pivot[3]>lower[3]&&upper[1]>lower[4]+0.13);
    const hose=hoses[i?'middleHose7':'middleHose6'];
    assert(hose[0]>upper[3]&&hose[0]-upper[3]<0.004);
  }
  checks.push('981SP 802-001 #16/19: outlet seam, transverse pins coaxial with lower bushes, upper hose shoulders');
  checks.push('Spyder 802-001 rear frames meet all three duct mouths on two 240-point boundaries each');
  checks.push('WM 519219 / PET 801-070 #2: 5 open wells, separate front panel and Spyder 802-000 lower shield, CNY successor');
  await page.screenshot({path:path.join(output,'spyder.png')});
  for(const row of spyder.filter(r=>r.key!=='beam'&&!electronics.includes('Front981__'+r.key))){
    await chooseFront(row);
    if(row.figure!=='905-002'||row.pos===24)continue;
    const label=await list.locator('[aria-pressed=true]').innerText();
    assert(label.includes(row.pricedAs));
    if(row.pos===29){
      assert(label.includes(row.amberLens?'美规 · 琥珀灯罩':'非美规 · 透明灯罩'));
      assert.doesNotMatch(label,/3 W|5 W|自定义|605 LED/);
      for(const side of spyderMarkers.filter(r=>r.amberLens===row.amberLens))assert.equal(await currentLamp(side.key),side.oem);
      const optics=await page.evaluate(()=>{
        const lenses=[],inserts=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(!m.isMesh||!/^Front981__repeater[LR]$/.test(m.userData.front981))return;
          if(m.userData.repeaterLens)lenses.push(m.material.color.getHexString());
          if(m.userData.fit)inserts.push(m.userData.fit.spyderMarkerUS);
        });
        return {lenses,inserts};
      });
      assert.deepEqual(optics.lenses,Array(2).fill(row.amberLens?'ef7205':'9aabb7'));
      assert.deepEqual(optics.inserts,Array(row.amberLens?2:4).fill(row.amberLens));
    }
  }
  await page.getByRole('button',{name:'透视',exact:true}).click();
  await page.getByRole('button',{name:'电子件',exact:true}).click();
  assert.equal(await list.locator('li').count(),5);
  await checkBayFans(true);
  await chooseFront(spyder.find(r=>r.key==='temp'));
  for(const row of spyderLights.filter(r=>r.pos===27)){
    await chooseFront(row);
    const housings=(await model()).parts.filter(p=>p.visible&&/^Front981__drl[LR]$/.test(p.key));
    assert(housings.length>1&&housings.every(p=>p.key.endsWith(row.key.slice(-1))&&p.ignored&&p.opacity===0.14));
  }
  checks.push('981SP 905-002 #24/26/27: CNY, successor references and one-sided translucent lamp context');
  await page.getByRole('button',{name:'散热系统',exact:true}).click();
  const spyderCooling=allParts.filter(r=>r.model==='981SP'&&/^(105|813)-/.test(r.figure));
  assert.equal(spyderCooling.length,8);
  assert.equal(await list.locator('li').count(),21);
  await commonCap();
  assert.equal(await list.locator('[data-model-key="Front981__middleMount"]').count(),0);
  assert.equal((await coolingState()).middleMount.visible,false);
  const cradle=(await model()).parts.filter(p=>['Front981__radFrame','Front981__pivot'].includes(p.key));
  assert(cradle.length>3&&cradle.every(p=>p.visible&&p.ignored&&p.opacity===0.12&&p.glow===0));
  checks.push('Spyder frame and bearing pins visible as unpickable context only in cooling');
  assert.equal(await list.locator('[data-oem="991.106.138.02"]').count(),1);
  assert.equal(await list.locator('[data-oem="981.575.321.80"]').count(),1);
  assert.equal(await list.locator('[data-oem="981.575.322.80"]').count(),1);
  for(const {key,oem,eur} of spyderCooling){
    const button=list.locator('[data-model-key="Front981__'+key+'"]');
    assert.equal(await button.getAttribute('data-oem'),oem);
    assert.equal(await button.locator('.front981-price').innerText(),'¥'+(eur*rate).toFixed(2));
    await button.click();
    await page.waitForFunction(key=>{
      const lit=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.userData.coolingKey&&m.material.emissiveIntensity>0)lit.push(m.userData.coolingKey);
      });
      return lit.length>0&&lit.every(k=>k===key)&&(!['middleUpper','middleLower','fanCap'].includes(key)||lit.length===2);
    },key,{timeout:3500});
  }
  checks.push('105-017: all three duct outlets, radiator seals, both hose collars and bearing pairs');
  checks.push('981SP 105-017 and 813-020: revised core, seal, both hoses, paired upper/lower bushes, left/right inlets and CNY');
  await page.screenshot({path:path.join(output,'spyder-cooling.png')});
  await exteriorTab.click();
  assert.equal((await configRows())[0],'981SP Spyder');
  checks.push('981SP 801-070, 802-000/001/020 and 905-002: 46 front targets, both washer fits, four plate regions, CNY and independent highlights',
    'Spyder default centre radiator, translucent beam, ambient sensor only in electronics, no XAT or ACC leakage');
  if(!await config.locator('[data-code="288"]').count())await choice(null,'288');
  await switchFront('boxster','upperL');
  checks.push('Three front styles reuse engine geometry but isolate discs and cooling');
  assert.equal(await currentLamp('repeaterL'),'991.631.155.02');
  assert.equal(await currentLamp('repeaterR'),'991.631.156.02');
  checks.push('981SP 905-002 #29: paired clear guides and amber cells, successor CNY, independent standard lamp fit');
  assert.deepEqual(await configRows(),initialCodes);
  assert(await page.evaluate(({renderer,gl,textures})=>!gl.isContextLost()&&
    gl===document.querySelector('.locator-glb canvas').getContext('webgl2')&&
    renderer.info.memory.textures<=textures,gpu));
  await gpu.dispose();
  checks.push('WebGL context retained across XAT, Spyder and Boxster');
  checks.push('Vehicle PR overlay follows cover, blades, plate market, ACC, XAT/011, Spyder and restoration');
  assert.equal(await list.locator('li').count(),43);
  assert.equal(await list.locator('[data-oem="981.505.010.54"]').count(),1);
  assert((await coolingState()).middleMount.visible);
  for(const key of ['middleUpper','middleLower'])assert((await coolingState())[key].visible);
  assert.deepEqual([...new Set((await model()).parts.map(p=>p.key))].sort(),[...keys,...bayFans].sort());
  checks.push('801-070 / 802-002 XAT: 36 front targets, four front, two bay and two rear electronics, 55 selectable PET finishes including ACC supports',
    'Sport Design PDC and washer fits, duct with/without 456, seven plate variants, CNY conversion and individual highlights',
    'XAT default 153, translucent support boundaries, electronics round trip and standard restoration');
  await front.click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-model-key]').length>100,null,{timeout:45000});
  // Both zone selectors filter the same camera, including direct end-to-end switches.
  const currentView=()=>page.evaluate(async()=>{
    const rt=window.__rt;
    let pose;
    const originals=[];
    rt.pickRoot.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      const old=mesh.onBeforeRender;
      originals.push(()=>mesh.onBeforeRender=old);
      mesh.onBeforeRender=function(renderer,scene,cam,...args){
        pose??=[...cam.position.toArray(),...cam.quaternion.toArray(),cam.zoom,cam.near,cam.far];
        return old.call(this,renderer,scene,cam,...args);
      };
    });
    rt.invalidate();
    for(let i=0;i<8&&!pose;i++)await new Promise(requestAnimationFrame);
    originals.forEach(f=>f());
    return pose;
  });
  {
    const rearButton=page.getByRole("button",{name:"后包围",exact:true});
    await page.evaluate(()=>window.__rt.frameLook([.12,.2,.22],[4.2,.88,1.25]));
    const before=await currentView();
    assert(before && before.length===10);
    for(const button of [front,rearButton,front,front]){
      await button.click();
      assert.deepEqual(await currentView(),before);
    }
    checks.push("Bumper selection and deselection preserve custom orbit, zoom and clipping");
  }
  const fresh=await page.evaluate(async()=>({links:await window.porsche981.modelOemLinksGet(),state:await window.porsche981.xrayGetMeshState(),
    prices:(await window.porsche981.listParts()).map(p=>({sku:p.sku,oem_price:p.oem_price,aftermarket_price:p.aftermarket_price,aftermarket_quotes:p.aftermarket_quotes,price_note:p.price_note,price_as_of:p.price_as_of}))}));
  assert.deepEqual(fresh.links.links,expectedLinks.links);assert.deepEqual(fresh.state.layers,expectedState.layers);
  const partSkus=new Set(fresh.prices.map(p=>p.sku));
  const frontRim=fresh.prices.filter(p=>p.sku==="981-982601025TJE1");
  assert.equal(frontRim.length,1);
  assert.equal(frontRim[0].oem_price,1020.66);
  assert(frontRim[0].price_note.includes("currency=EUR"));
  for(const link of fresh.links.links)for(const sku of link.skus)assert(partSkus.has(sku),`linked SKU missing from bundled catalog: ${sku}`);
  assert(fresh.prices.length>8000);fs.writeFileSync(path.join(output,'fresh-prices.json'),JSON.stringify(fresh.prices));
  assert.equal(await page.locator('[data-model-key]').count(),expectedExterior);const exterior=await state(page);
  {
    const rowFor=ref=>page.locator('[data-model-key="mesh:'+ref+'"]');
    await checkStopLamp(false);
    for(const [ref,number,pos,amount] of [[brandRef,'981.559.233.00',4,74.60],[badgeRef+'Model','981.559.237.01',5,65.02],[badgeRef+'S','981.559.243.01',6,39.44]]){
      const el=rowFor(ref);await el.click();
      const text=await el.locator('..').innerText();
      assert([number,'810-000 · '+pos,cny(amount)].every(v=>text.includes(v)),text);
      await page.waitForFunction(ref=>{
        const lit=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))lit.push(m.name);
        });
        return lit.length===1&&lit[0]===ref;
      },ref,{timeout:3500});
      await el.click();
    }
    await rowFor(badgeRef+'S').click();
    await choice(null,'498');
    assert.equal(await page.locator('[data-model-key*="981__badge"]').count(),0);
    assert.equal(await page.locator('[data-model-key].active').count(),0);
    assert.equal(await rowFor(brandRef).count(),1);
    await removeCode('498');
    assert.equal(await rowFor(badgeRef+'S').count(),1);
    checks.push('810-000 #4/5/6: three independent letter sets, CNY, option 498 removes model not brand and clears selection');
    await sideInlets(false);
    checks.push('804-000 #1, 804-010 #3, 804-020 #1/9/10 and 809-050: split doors, handles, mirror glass, casing and lower seals, 625/256/265/263');
    checks.push('801-075: four black A-pillar and fender covers, model-specific positions, exact CNY and individual picks');
    checks.push('801-075: left and right wheel liners, duct pair, Spyder exclusions, fixed 250/480 and single selection');
    checks.push('801-070 #1: six through-holes in boot shield, distinct from rear bumper, no .03 substitution');
    checks.push('801-070 #2/4/5/6/8: whole-car floor selection, mesh counts, OEM, CNY and xray isolation');
    checks.push('801-050 #1 and 801-045 #5/6: front jamb and sill on A-pillar, rear on quarter, .02 vs Spyder .03, no raw duplicate');
    checks.push('801-045 #3, 804-010 #9 and 805-000 #3: header, side strips and single glass per door');
    checks.push('803-000, 810-000, 805-000 and 904-000: hood, separate crest, pad, glazing, PR updates, wiper arms, caps and set');
    checks.push('803-005 #1/24 and 811-015 #4/8: lid 686/690 and five individual seal picks');
    checks.push('981SP: local 718 Spyder twin-hump lid, #60/61/63/64, Boxster fabric, glass and liner absent only on Spyder');
    checks.push('811-015 #8/9: roof aperture and B-pillar seals, Spyder exclusions, individual picks and CNY');
    checks.push('801-090 #18/20: individual channels, hidden electronic fans, single selection, model prices and unknown prices');
    checks.push('905-005 and 801-090: Boxster, XAT and Spyder brake lamp, separate cap, left/right sill returns, CNY and isolated highlights');
    const flap=rowFor('Exterior__other__718__GEO_Chassis_SUB0_Part_009__Car_Paint');
    await flap.click();
    const info=await flap.locator('..').innerText();
    assert(info.includes('981.503.034.00')&&info.includes('油箱盖')&&info.includes(cny(64.86)),info);
    await flap.click();
    const rearPart=async(key,oem,lit=[key])=>{
      const prefix='Exterior__rear-bumper__SM_RearKit_0000003_MAT_';
      const ref=k=>prefix+(/^\d{3}$/.test(k)?'718_Car_Paint_Base_00076_0__part_'+k+'__Car_Paint':'Details_MAT130_0__'+k);
      const row=rowFor(ref(key));
      await row.click();
      assert((await row.locator('..').innerText()).includes(oem),key+' '+oem);
      await page.waitForFunction(expected=>{
        const names=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))names.push(m.name);
        });
        return names.length===expected.length&&expected.every(n=>names.includes(n));
      },lit.map(ref),{timeout:4000});
      await row.click();
    };
    const shells=['rear_diffuser_L_shell','rear_diffuser_R_shell'];
    await rearPart('exhaust_surround','981.505.811.00');
    await rearPart(shells[0],'981.505.511.00');
    await rearPart(shells[1],'981.505.512.00');
    await rearPart('009','981.504.205.03',['009','015','016','rear_plate_trim']);
    await rearPart('spoilerLiftL','981.504.971.00');
    await rearPart('spoilerLiftR','981.504.972.00');
    assert.equal(await page.locator('[data-model-key*="__mud"],[data-mud-flap]').count(),0);
    assert.equal(await page.locator("[data-model-key]").filter({hasText:"挡泥"}).count(),0);
    for(const side of ["L","R"]){
      for(const piece of ["wellFront","wellRear","housingFront","housing","arch_front","arch_return","arch_rear"]){
        const id="Exterior__other__981__"+piece+side;
        const b=page.locator('[data-model-key="mesh:'+id+'"]');
        await b.click();
        const detail=await b.locator("..").innerText();
        if(piece==="wellFront")assert(detail.includes("801-005 · 1") && detail.includes("车前部总成") && detail.includes("未单列"));
        if(piece==="wellRear")assert(detail.includes("801-035 · 9") && detail.includes("981.501."+(side==="L"?"983":"984")+".00 GRV"));
        if(piece==="housing")assert(detail.includes("981.502."+(side==="L"?"515":"516")+".00 GRV"));
        if(piece==="housingFront")assert(detail.includes("991.501."+(side==="L"?"535":"536")+".00 GRV"));
        assert(detail.includes("轮罩"));
        const lit=await page.evaluate(()=>{
          const lit=[];
          window.__rt.pickRoot.traverseVisible(m=>{
            if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028&&mat.emissiveIntensity>0))
              lit.push(m.userData.garagePartName||m.name);
          });return lit;
        });
        assert.deepEqual(lit,[id]);
        await b.click();
      }
    }
    assert(!(await config.innerText()).includes("挡泥"));
    await reveal();await addCode.click();
    assert(!(await config.innerText()).includes("挡泥"));
    await page.keyboard.press("Escape");
    for(const [key,part,number,pos] of [
      ["fenderMount","前翼子板支架",347,"801-040 · 5"],
      ["archJoin","后轮罩连接件",815,"801-050 · 6"],
      ["wellBrace","后轮罩加强件",523,"801-035 · 6"],
    ])for(const [i,side] of ["L","R"].entries()){
      const ref=arch(key,side);
      const b=page.locator('[data-model-key="mesh:'+ref+'"]');
      await b.click();
      const info=await b.locator("..").innerText();
      const oem=(key==="wellBrace"?"981.501.":"981.502.")+(number+i)+".00 GRV";
      assert(info.includes(oem)&&info.includes(pos)&&info.includes((i?"右":"左")+part));
      await page.waitForFunction(ref=>{
        const lit=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&[m.material].flat().some(a=>a.emissive?.getHex()===0xb45028&&a.emissiveIntensity>0))lit.push(m);
        });
        return lit.length===1 && lit[0].name===ref && lit[0].material.depthTest===false;
      },ref,{timeout:3500});
      await b.click();
    }
    checks.push("Wheel opening supports: six independent PET references and through-panel highlights");
    checks.push("Four independently selectable wheel wells: 801-005 front end and 801-035 #9 rear inner panels");
    checks.push("No mud flaps in the model, list or configuration; 801-010 and 801-050 wheel housings and six 801-075 liners");
    const apertures=async parked=>{
      const keys=await page.locator('[data-model-key]').evaluateAll(rows=>rows.map(r=>r.dataset.modelKey.slice(5)));
      assert.deepEqual(keys.filter(n=>overlays.includes(n)).sort(),parked?['008','011'].map(paintRef):[]);
      assert.equal(keys.length,expectedExterior+(parked?1:0));
      const state=await page.evaluate(overlays=>{
        const result={old:0,faces:0,ports:0,filled:0,rings:0};
        window.__rt.pickRoot.traverseVisible(m=>{
          if(!m.isMesh)return;
          if(overlays.includes(m.name))result.old++;
          const u=m.userData;
          if(u.frontPatch==='park')result.filled++;
          if(u.frontTip&&u.front981==='Front981__sensorInner'&&u.pickIgnore)result.faces++;
          if(u.front981==='Front981__ring'&&!u.pickIgnore)result.rings++;
          if(u.front981==='Front981__cover'&&u.fit?.park&&u.frontSupplement)result.ports++;
        });
        return result;
      },overlays);
      assert.deepEqual(state,{old:0,faces:parked?2:0,ports:parked?2:0,filled:parked?0:1,rings:parked?2:0});
    };
    await apertures(false);
    await choice(null,'636');
    await rowFor(paintRef('008')).waitFor();
    await apertures(true);
    await rearPart('rear_diffuser_pair','981.505.020.22',shells);
    checks.push('802-010 and 803-007: centre, separate shells, ParkAssist pair, lower spoiler and independent levers');
    for(const [id,side] of [['008','右'],['011','左']]){
      const row=rowFor(paintRef(id));await row.click();
      const text=await row.locator('..').innerText();
      assert(text.includes('7PP.919.133')&&text.includes(side+'内侧雷达密封圈')&&text.includes(cny(2.57)),text);
      await page.waitForFunction(sign=>{
        const x=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(m.isMesh&&m.userData.front981==='Front981__ring'&&m.material.emissiveIntensity>0)x.push(m.position.x);
        });
        return x.length===1&&Math.abs(x[0]-sign*.301)<.001;
      },side==='右'?-1:1,{timeout:3500});
      await row.click();
    }
    await removeCode('636');await rowFor(paintRef('008')).waitFor({state:'detached'});
    await apertures(false);
    checks.push('801-040 #4: original fuel flap and GRV price; 802-000 #18: two installed seals, side highlight, covered without 636');
  }
  for(const [corner,layer] of tires){
    const names=[corner+"轮胎",layer].map(n=>"Exterior__other__"+n);
    const rear=corner.endsWith("后");
    const span=await page.evaluate(({names,rear})=>{
      const box=[Infinity,-Infinity];let inner=Infinity,outer=0;
      window.__rt.pickRoot.traverseVisible(m=>{
        if(!m.isMesh||m.userData.assemblyId!=="body")return;
        let part;for(let o=m;o&&!part;o=o.parent)part=o.userData.garagePartName;
        if(!names.includes(part||m.name))return;
        const v=m.position.clone(),pos=m.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
          box[0]=Math.min(box[0],v.x);box[1]=Math.max(box[1],v.x);
          const r=Math.hypot(v.y-(rear?.24926:.24851),v.z-(rear?-1.24079:1.22433));
          inner=Math.min(inner,r);outer=Math.max(outer,r);
        }
      });
      return {width:(box[1]-box[0])*1000,inner,diameter:2000*outer};
    },{names,rear});
    assert(Math.abs(span.width-(rear?265:235))<1&&span.inner>.23,corner+JSON.stringify(span));
    assert(Math.abs(span.diameter-(rear?693.5:672.5))<.2,JSON.stringify(span));
    assert.equal(await page.locator('[data-model-key="mesh:'+names[1]+'"]').count(),0);
    const row=page.locator('[data-model-key="mesh:'+names[0]+'"]');
    for(const point of corner==="左前"?[null,[-164,66],[-124,106]]:[null]){
      if(point){
        await page.evaluate(()=>window.__rt.frameLook([.77,.245,1.22],[1.72,.26,1.86]));
        const {width,height}=await canvas.boundingBox();
        await canvas.click({position:{x:width/2+point[0],y:height/2+point[1]}});
      }else await row.click();
      await page.locator('[data-model-key="mesh:'+names[0]+'"].active[aria-expanded="true"]').waitFor({timeout:3500});
      const text=await row.locator("..").innerText();
      assert(text.includes("米其林 PS4S N0 · ¥"+(rear?2579:2129)+"/条"),text);
      assert(text.includes(corner+"轮胎 · "+(rear?"265":"235")+"/35 ZR20")&&text.includes("OEM —")&&!text.includes("Exterior__"),text);
      const lit=await page.evaluate(()=>{
        const names=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(!m.isMesh||m.userData.assemblyId!=="body"||![m.material].flat().some(mat=>mat.emissiveIntensity>0&&mat.emissive?.getHex()===0xb45028))return;
          let key;for(let p=m;p&&!key;p=p.parent)key=p.userData.garagePartName;
          names.push(key||m.name);
        });
        return names.sort();
      });
      assert.deepEqual(lit,[names[0],names[1],names[1]].sort());
      await row.click();
    }
  }
  for(const cap of wheelCaps){
    const row=page.locator('[data-model-key="mesh:'+cap+'"]');
    await row.click();
    const text=await row.locator("..").innerText();
    assert(text.includes("OEM 9P1.601.147.B")&&text.includes("PR 423 / 446 / XDA"),text);
    const lit=await page.evaluate(()=>{
      const names=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.isMesh&&[m.material].flat().some(x=>x.emissive?.getHex()===0xb45028&&x.emissiveIntensity>0))names.push(m.name);
      });
      return names;
    });
    assert.deepEqual(lit,[cap]);
    await row.click();
  }
  checks.push("601-000: four center caps separately selectable without highlighting the rims");
  const discs=await discSizes();
  assert.deepEqual(discs.rear,[[20,299,299],[20,299,299]]);
  assert.deepEqual(discs.front,[[28,330,330],[28,330,330]]);
  checks.push("008/009 non-PCCB: both front friction rings 315/330 x 28 mm");
  checks.push("WM 4X00IN: both rear friction rings 299 x 20 mm");
  for(const [side,corner,front] of [["L","左","997.351.401.01"],["R","右","997.351.402.01"]]){
    for(const [axle,end,number,eur] of [["001","前",front,361.32],["002","后","987.352.401.01",180.95]]){
      const row=page.locator('[data-model-key^="mesh:Exterior__other__SM_Disk_'+side+'_0000_Morph'+axle+'"]');
      await row.click();
      const text=await row.locator("..").innerText();
      assert(text.includes(corner+end+"制动盘")&&text.includes(number)&&text.includes("PR -450")&&
        text.includes("¥"+(Math.round(eur*fx*100)/100).toFixed(2)),text);
      await row.click();
    }
  }
  for(const [corner,oem] of [["FL","981.351.423.01"],["FR","981.351.424.01"],["RL","986.352.423.10"],["RR","986.352.424.10"]]){
    const row=page.locator('[data-model-key^="mesh:Exterior__other__SM_Brake_'+corner+'_"]');
    await row.click();
    const text=await row.locator("..").innerText();
    assert(text.includes("OEM "+oem)&&text.includes("PR -450")&&!text.includes("PR 008"),text);
    await row.click();
  }
  checks.push("602/603: four 009 calipers after Spyder return, no 008 fallback");
  checks.push("602/603: 009 non-PCCB discs, front handed, rear common, CNY per unit");
  checks.push("Boxster 20-inch front/rear sections 235/265 mm and four open sidewalls");
  checks.push("WM p1175: nominal 20-inch front and rear diameters 672.5/693.5 mm");
  checks.push("Four tires: one row per corner, tread and sidewall canvas hits select the same three meshes; no rim SKU");
  for(const [mesh,price] of [["003_W",2664.40],["002_HR",2790.23]]){
    const row=page.locator('[data-model-key*="SM_Hub_L_0000_Morph'+mesh+'"]').first();
    await row.click();
    const text=await row.locator("..").innerText();
    assert(text.includes("单只 ¥"+(price*fx).toFixed(2))&&text.includes("整套参考价 ¥"+(6423.31*fx).toFixed(2)),text);
    await row.click();
  }
  checks.push("601-000: 423/XDA front and rear unit prices distinct from 981.044.602.23 set");
  {
    const tire=page.locator('[data-model-key="mesh:Exterior__other__左后轮胎"]');
    const hub=page.locator('[data-model-key*="SM_Hub_L_0000_Morph002_HR"]').first();
    assert.equal(await page.locator("[data-model-key][data-tire]").count(),4);
    await tire.evaluate(el=>el.scrollIntoView({block:"center"}));
    await page.screenshot({path:path.join(output,"wheel-prices.png")});
    await removeCode("423");
    assert((await tire.innerText()).includes("待选轮胎规格"));
    for(const [from,pr,size,oem] of [[null,"395","45 ZR18","981.362.122.05"],["395","400","40 ZR19","981.362.143.02"]]){
      await choice(from,pr);
      const label=await tire.innerText();
      assert(label.includes("265/"+size)&&!label.includes("2579"),label);
      await hub.click();
      const detail=await hub.locator("..").innerText();
      assert(detail.includes(oem)&&!detail.includes("981.044.602.23"),detail);
      await hub.click();
    }
    await reveal();await config.locator('[data-code="400"] .front981-edit').click();
    await config.getByRole("button",{name:"20 寸",exact:true}).click();
    const styles=["423-340","423-XDH","423","427","XRT","429"];
    assert.deepEqual(await config.locator(".front981-options [data-value]").evaluateAll(ns=>ns.map(n=>n.dataset.value)),["423-340","423-XDH","423","427","429","XRT"]);
    await config.locator('[data-value="423-340"]').click();
    let previous="423-340";
    const ids=["981.362.163.12 88Z","981.362.163.12 OB5","981.364.163.12 041","981.362.163.14 OC6","981.362.164.40 M7Z","981.362.163.06 OC6"];
    for(const [i,style] of styles.entries()){
      if(style!==previous)await choice(previous,style);
      assert((await tire.innerText()).includes("265/35 ZR20")&&(await tire.innerText()).includes("¥2579/条"));
      await hub.click();
      const detail=await hub.locator("..").innerText();
      assert(detail.includes(ids[i])&&detail.includes("981.044.602.23")===(style==="423"),detail);
      await hub.click();
      previous=style;
    }
    await choice(previous,"423");
    checks.push("601-000: wheel style filter, six linked 20-inch rims, kit only for 423/XDA");
    assert.deepEqual(await configRows(),initialCodes);
    assert((await tire.innerText()).includes("¥2579/条"));
    checks.push("601-000: 18/19/20 paired tires, Spyder fixed 20, Michelins priced by axle only on 20");
  }
  const coverRef=expectedLinks.links.find(l=>l.ref.startsWith("Exterior__front-bumper__")&&l.skus[0]==="981-98150501150").ref;
  const coverRow=page.locator('[data-model-key="mesh:'+coverRef+'"]');
  assert((await coverRow.innerText()).includes("981.505.010.54"));
  await coverRow.click();
  const coverDetail=await coverRow.locator("..").innerText();
  assert(coverDetail.includes("前保险杠面罩")&&coverDetail.includes("153 中央散热器")&&
    coverDetail.includes("288 大灯清洗")&&coverDetail.includes("¥8696.08")&&!coverDetail.includes("981.505.011.50"),coverDetail);
  await coverRow.click();
  checks.push("802-000: whole exterior matches standard front 153/288 OEM and CNY, no Sport Design fallback");
  {
    const rear = page.getByRole("button", { name: "后包围", exact: true });
    const cover = page.locator('[data-model-key*="__rear-bumper__"][data-model-key$="__part_001__Car_Paint"]');
    assert((await cover.innerText()).includes("981.505.020.20"));
    await rear.click();
    const rows = page.locator('[data-model-key^="mesh:Rear981__"]');
    assert.equal(await rows.count(), 15);
    await page.locator('[data-model-key="mesh:Rear981__cap"]').click();
    await page.waitForFunction(() => {
      const picks = [], lit = [];
      window.__rt.pickRoot.traverseVisible(m => {
        if (!m.isMesh || m.userData.assemblyId !== "body") return;
        if (!m.userData.pickIgnore) picks.push(m.name);
        if ([m.material].flat().some(mat => mat.emissiveIntensity > 0.3)) lit.push(m.name);
      });
      return picks.length === 16 && lit.length === 2 && lit.every(n => /__part_01[23]__Car_Paint$/.test(n));
    }, null, { timeout: 5000 });
    const skirtFaces = async (code, expected) => {
      if (code) {
        await choice(null, code);
        await page.waitForFunction(id => document.querySelector('li[data-code="' + id + '"]') &&
          !document.querySelector(".locator-glb-overlay"), code, {timeout:20000});
        await state(page);
      }
      const sizes = await page.evaluate(() => {
        const faces = [];
        window.__rt.pickRoot.traverseVisible(o => {
          if (!o.isMesh || o.userData.pickIgnore || !/__(rear_diffuser_[LR]_shell|(inner|outer)[LR])$/.test(o.name)) return;
          faces.push(o.geometry.index.count / 3);
        });
        return faces.sort((a,b) => a-b);
      });
      assert.deepEqual(sizes, expected);
    };
    async function checkLining(target, number, price) {
      const row = page.locator('[data-model-key="mesh:Rear981__' + target + '"]');
      const label = await row.innerText();
      assert(label.includes(number) && label.includes("¥" + (price*rate).toFixed(2)), label);
      await row.click();
      await page.waitForFunction(key => {
        const selected = [];
        window.__rt.pickRoot.traverseVisible(o => {
          if (o.isMesh && !o.userData.pickIgnore && [o.material].flat().some(m => m.emissiveIntensity > 0.3)) selected.push(o.name);
        });
        return selected.length === 1 && selected[0] === "Rear981__" + key;
      }, target, {timeout:3000});
    }
    const checkSupports = async (strip, bracket) => {
      for (const [side, rail, arm, price] of [["L","845","631",318.88],["R","846","632",335.66]]) {
        await checkLining("strip" + side, "981.505." + rail + "." + strip, 129.81);
        await checkLining("bracket" + side, "981.505." + arm + "." + bracket, price);
      }
    };
    await skirtFaces(null, [579,582]);
    const checkRearCamera = async (code, included) => {
      const cameraRows = page.locator('[data-model-key^="mesh:Rear981__camera"]');
      assert.equal(await cameraRows.count(),0);
      await choice(null, code);
      await state(page);
      assert.equal(await cameraRows.count(),included ? 2 : 0);
      if (included) {
        await checkLining("cameraHolder", "991.505.899.00 1E0", 16.12);
        await checkLining("cameraClamp", "991.505.901.00", 12.94);
      }
      await removeCode(code);
      await state(page);
      assert.equal(await cameraRows.count(),0);
    };
    await checkLining("filmL", "981.505.691.00", 10.19);
    await checkLining("filmR", "981.505.692.00", 10.19);
    await choice(null, "553");
    await checkLining("usBase", "981.505.675.05", 26.87);
    assert.equal(await rows.count(),16);
    await choice(null, "218");
    await checkLining("plate", "981.701.051.01 1E0", 19.08);
    await choice(null, "456");
    await checkLining("plate", "981.701.051.03 1E0", 19.08);
    await removeCode("553");
    assert.equal(await rows.count(),16);
    await checkLining("plate", "981.701.051.03 1E0", 19.08);
    await removeCode("218");
    await removeCode("456");
    assert.equal(await rows.count(),15);
    checks.push("802-010: rear US base 553 and carrier kit 218 / ACC independent");
    await checkRearCamera("638", true);
    await checkSupports("02", "00");
    await checkLining("carrier", "981.505.853.00 1E0", 150.71);
    await checkLining("centreHeat", "991.505.471.00", 198.02);
    await checkLining("sideHeatL", "981.505.479.00", 154.46);
    await checkLining("sideHeatR", "981.505.480.00", 195.64);
    await skirtFaces("XAT", [149,149,153,153,731,734]);
    assert.equal(await rows.count(), 21);
    await checkLining("padL", "981.505.825.01", 49);
    await checkLining("padR", "981.505.826.01", 49);
    await choice(null, "209");
    await checkLining("plate", "981.701.051.16 1E0", 36.37);
    await removeCode("209");
    checks.push("802-012: rear lining supports and rear kit 209");
    await checkRearCamera("638", false);
    await checkSupports("03", "01");
    await checkLining("trimHeatL", "981.505.617.00", 71.82);
    await checkLining("trimHeatR", "981.505.618.00", 71.82);
    for (const [key,number] of [["outerL",613],["innerL",615],["innerR",616],["outerR",614]]) {
      const row = page.locator('[data-model-key="mesh:Rear981__' + key + '"]');
      assert((await row.innerText()).includes("981.505." + number + ".00 G2X"));
      await row.click();
      await page.waitForFunction(key => {
        const lit = [];
        window.__rt.pickRoot.traverseVisible(o => {
          if (o.isMesh && [o.material].flat().some(m => m.emissiveIntensity > 0.3)) lit.push(o.name);
        });
        return lit.length === 1 && lit[0].endsWith("__" + key);
      }, key, {timeout:3000});
    }
    await skirtFaces("981SP", [1033,1036]);
    assert.equal(await rows.count(), 16);
    await checkRearCamera("7X9", true);
    checks.push("802-010: camera bracket and clamp 638 / 7X9, XAT excluded, spoiler films");
    await checkSupports("04", "01");
    checks.push("802-010/012: rear retaining strips and lateral brackets, ten OEMs and CNY");
    await checkLining("carrier", "981.505.853.80 1E0", 290.67);
    assert.equal(await page.locator('[data-model-key="mesh:Rear981__centreHeat"]').count(),0);
    checks.push("802-010/012: rear skirt carrier and heat shields, seven OEMs and CNY");
    await skirtFaces("009", [579,582]);
    checks.push("ENU 32/14 fig 3: XAT four separate rear bars, standard smooth skirts, Spyder retained, return");
    await rear.click();
    assert.equal(await page.locator('[data-model-key]').count(),expectedExterior);
    checks.push("802-010: rear cover, grouped tow cap, sixteen pickable surfaces and whole exterior restored");
    const tab = name => page.getByRole("button",{name,exact:true}).click();
    const aft = list.locator('[data-model-key^="Front981__rear"]');
    await choice(null,"638");
    await tab("透视"); await tab("电子件");
    assert.equal(await aft.count(),4);
    for (const [key,oem,price,n] of [["rearPdc","4H0.919.275",91.98,4],["rearSeal","7PP.919.133",2.57,4],
      ["rearCamera","95B.980.551.H",455.26,3],["rearPlug","981.642.222.00",17.93,1]]) {
      const item = list.locator('[data-model-key="Front981__'+key+'"]');
      assert.equal(await item.getAttribute("data-oem"),oem);
      assert.equal(await item.locator(".front981-price").innerText(),"¥"+(price*fx).toFixed(2));
      await item.click();
      const lit = (await model()).parts.filter(p=>p.visible && p.glow>0);
      assert.equal(lit.length,n);
      assert(lit.every(p=>p.key==="Front981__"+key && !p.ignored));
    }
    await tab("外观");
    await removeCode("638");
    assert.equal(await page.locator('[data-model-key]').count(),expectedExterior);
    checks.push("WM 977019 / 911-000: rear parking sensors, seals, camera and plug support, CNY and selection");
  }
  const oemChecks=[
    ['Exterior__other__718__GEO_Chassis_SUB0_Part_003__Car_Paint','981.503.031.00'],
    ['Exterior__other__718__GEO_Chassis_SUB0_Part_002__Car_Paint','981.503.032.00'],
    ['Exterior__soft-top__SM_SoftTop_0000001_MAT_SoftTop_0','981.561.015.00'],
    ['Exterior__soft-top__SM_SoftTop_0000001_MAT_Glass067_0','981.561.015.00'],
    [other+'EXT_GLASS_LEFT','981.542.511.00'],
    [other+'EXT_GLASS_RIGHT','981.542.512.00'],
  ];
  for(const [ref,oem] of oemChecks){
    const row=page.locator(`[data-model-key="mesh:${ref}"]`);
    assert((await row.innerText()).includes(oem),`${ref} must display ${oem}`);
    await row.click();assert(!(await row.locator('..').innerText()).includes('未关联'));
    if (oem.startsWith('981.503.03')) {
      const gap=await page.evaluate(({ref,side})=>{
        const root=window.__rt.pickRoot, wing=root.getObjectByName(ref), seal=root.getObjectByName("Headlamp__seal"+side);
        const v=wing.geometry.attributes.position, p=seal.geometry.attributes.position;
        const world=(mesh,attr,i)=>mesh.position.clone().fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld);
        const targets=Array.from({length:8},(_,i)=>world(seal,p,(i+1)*12));
        const vertices=Array.from({length:v.count},(_,i)=>world(wing,v,i));
        return Math.max(...targets.map(t=>Math.min(...vertices.map(q=>q.distanceTo(t)))));
      },{ref,side:oem==='981.503.031.00'?'L':'R'});
      assert(gap<1e-5,`${ref}: seat gap ${gap}`);
      const text=await page.locator('.parts-browser-part-expand').innerText();
      assert(text.includes('底漆件 '+oem+'GRV · 参考价 '+(oem==='981.503.031.00'?'¥6910.68':'¥7048.93')),text);
    }
  }
  checks.push('801-040: wing edge meets lens at eight stations, GRV finish CNY reference on each side');
  const vent=await page.evaluate(()=>{
    const cover=[],lights=[[],[],[],[]];
    window.__rt.pickRoot.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const apron=mesh.userData.front981==='Front981__cover', glass=mesh.name.endsWith('MAT_Glass067_0');
      if(!apron&&!glass&&!mesh.name.includes('MAT_Light030_0__'))return;
      if(!apron&&!mesh.name.startsWith('Exterior__front-bumper__'))return;
      const pos=mesh.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        const p=mesh.position.clone().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
        if(p.y<.44||p.y>.56||Math.abs(p.x)<.49||Math.abs(p.x)>.81)continue;
        (apron?cover:lights[(glass?0:2)+(p.x>0?0:1)]).push(p);
      }
    });
    return lights.map(points=>{
      let min=Infinity;
      for(const p of points)for(const q of cover)min=Math.min(min,p.distanceToSquared(q));
      return 1000*Math.sqrt(min);
    });
  });
  assert(vent.every(mm=>mm>=3&&mm<5),JSON.stringify(vent));
  checks.push('WM 941419: both lens and housing rim vertices clear apron by at least 3 mm');
  const headlamp=page.locator('[data-model-key="mesh:Exterior__front-bumper__SM_FrontKit_0000003_MAT_Glass067_0"]');
  assert.equal(await page.locator('[data-lamp-group]').count(),3);
  const ductRow=page.locator('[data-model-key$="_MAT_Details_EXT077_0"]');
  assert.match(await ductRow.innerText(),/981\.575\.141\.00/);
  await ductRow.click();
  assert(await page.evaluate(()=>{
    const root=window.__rt.pickRoot;
    return !root.getObjectByName('Exterior__front-bumper__SM_FrontKit_0000003_MAT_Details_EXT077_0') &&
      root.getObjectByName('Front981__duct')?.material.emissive.getHex()===0xb45028;
  }));
  for(const [side,label,index] of [['L','左',0],['R','右',2]]){
    const item=page.locator('[data-model-key$="_MAT_Light030_0__'+label+'"]');
    await item.click();
    await page.locator('[data-lamp-choice="outer'+side+'"]').click({timeout:4000});
    const detail=await page.locator('[data-lamp-region]').innerText();
    assert.match(detail,side==='L'?/991\.631\.15[57]\.02/:/991\.631\.15[68]\.02/);
    assert.deepEqual(await page.evaluate(()=>{
      const lit=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.isMesh)[m.material].flat().forEach((mat,i)=>{
          if(mat.emissive?.getHex()===0xb45028)lit.push([m.name.split('_MAT_').at(-1),i,m.geometry.groups[i]?.count/3]);
        });
      });
      return lit;
    }),[['Light030_0__'+label,index,91]]);
  }
  checks.push('981 central duct replaces obsolete panels; 3 lamp groups with independent 91-face outer indicators');
  await headlamp.click();
  assert.equal(await page.locator('[data-lamp-choice]').count(),4);
  const lampDetail=page.locator('[data-lamp-region]');
  await page.locator('[data-lamp-choice="mainL"]').click();
  assert.match(await lampDetail.innerText(),/目录号\s*—/);
  await choice(null,'603');
  assert.match(await lampDetail.innerText(),/目录号\s*—/);
  await choice(null,'492');
  assert.match(await lampDetail.innerText(),/981\.631\.233\.04/);
  await page.locator('[data-lamp-choice="sealL"]').click({timeout:4000});
  assert.match(await lampDetail.innerText(),/981\.631\.315\.00/);
  assert((await lampDetail.innerText()).includes('¥'+(42.45*fx).toFixed(2)));
  await page.locator('[data-lamp-choice="mainR"]').click();
  assert.match(await lampDetail.innerText(),/981\.631\.234\.04/);
  await page.locator('[data-lamp-choice="sealR"]').click({timeout:4000});
  assert.match(await lampDetail.innerText(),/981\.631\.316\.00/);
  assert.doesNotMatch(await lampDetail.innerText(),/315\.01/);
  checks.push('PET 905 #2 left/right headlamp seals via the existing lens row, no cross-side quote');
  for(const [side,num] of [['L','201'],['R','202']]){
    await page.locator('[data-lamp-choice="main'+side+'"]').click();
    await page.locator('[data-lamp-choice="mount'+side+'"]').click();
    const text=await lampDetail.innerText();
    assert(text.includes('981.631.'+num+'.00') && text.includes('后继号 981.631.'+num+'.01') && text.includes('¥'+(107.48*fx).toFixed(2)),text);
    await page.waitForFunction(side=>{
      const root=window.__rt.pickRoot;
      const tray=root.getObjectByName('Headlamp__mount'+side);
      const wing=root.getObjectByName('Exterior__other__718__GEO_Chassis_SUB0_Part_003__Car_Paint');
      return tray?.visible && tray.material.emissive.getHex()===0xb45028 && wing.material.opacity<0.1;
    },side,{timeout:4000});
  }
  await page.locator('[data-lamp-choice="mainR"]').click();
  await page.waitForFunction(()=>window.__rt.pickRoot.getObjectByName('Exterior__other__718__GEO_Chassis_SUB0_Part_003__Car_Paint').material.opacity===1,null,{timeout:4000});
  checks.push('905-000/001/002 shared headlamp trays: separate highlight, successor CNY and shell restoration');
  await page.locator('[data-lamp-choice="projectR"]').click();
  for (const [pr, kind, oem, amount] of [
    ['603','D3S','999.631.070.90',202.5], ['601','DLS','999.631.071.90',202.41],
    ['-601,-603,-620','H9','999.631.143.90',62.62], ['603','D3S','999.631.070.90',202.5],
  ]) {
    if (!await config.locator('[data-code="'+pr+'"]').count()) await choice(null,pr);
    const text=await lampDetail.innerText();
    assert(text.includes('右') && text.includes(kind) && text.includes(oem) && text.includes('¥'+(amount*fx).toFixed(2)),text);
    await page.waitForFunction(profile=>{
      const lamp=side=>window.__rt.pickRoot.getObjectByName('Headlamp__project'+side);
      const l=lamp('L'),r=lamp('R');
      return l?.visible && r?.visible && r.geometry===l.geometry && r.geometry.name===profile &&
        r.material.emissive.getHex()===0xb45028 && r.material.opacity===1 && l.material.opacity<0.1;
    },kind==='H9'?'H9':'xenon',{timeout:4000});
  }
  checks.push('905 position 3: independent projector bulbs, H9 / DLS / D3S swaps, exact OEM and CNY');
  for (const [pr,key,oem,price] of [
    ['603','servoR','991.631.327.02',237.74],['620','servoR','991.631.327.03',237.74],
    ['620','leadR','991.631.323.00',39.95],['601','leadR','981.631.323.00',80.78],
    ['603','levelR','991.618.321.04',null],['620','levelR','991.618.321.18',825.63],
    ['620','ballastR','991.618.323.03',1145.99],['601','ballastR','8K0.941.597.F',180.88],
  ]) {
    if (!await config.locator('[data-code="'+pr+'"]').count()) await choice(null,pr);
    await page.locator('[data-lamp-choice="'+key+'"]').click();
    const text=await lampDetail.innerText();
    if (key==='servoR') assert(text.includes('后继号 9P1941298'),text);
    assert(text.includes(oem) && text.includes(pr) && (price==null || text.includes('¥'+(price*fx).toFixed(2))),text);
    await page.waitForFunction(key=>{
      const m=window.__rt.pickRoot.getObjectByName('Headlamp__'+key);
      return m.visible && m.material.emissive.getHex()===0xb45028 && m.material.opacity===1;
    },key,{timeout:4000});
  }
  assert.equal(await page.locator('[data-lamp-choice="levelR"]').count(),0);
  await choice(null,'603');
  checks.push('905 servo #6 and cables #7/#9, distinct successor price and selection');
  checks.push('905 control units: PR601, 603 and 620 selection, exact OEM and CNY');
  for(const [side,num,amount] of [['L','311',21.98],['R','312',22.16]]){
    await page.locator('[data-lamp-choice="main'+side+'"]').click();
    await page.locator('[data-lamp-choice="hood'+side+'"]').click();
    const text=await lampDetail.innerText();
    assert(text.includes('981.631.'+num+'.00') && text.includes('¥'+(amount*fx).toFixed(2)),text);
    await page.waitForFunction(side=>{
      const root=window.__rt.pickRoot;
      const hood=root.getObjectByName('Headlamp__hood'+side);
      const other=root.getObjectByName('Headlamp__hood'+(side==='L'?'R':'L'));
      return hood?.visible && hood.material.emissive.getHex()===0xb45028 &&
        hood.material.opacity===1 && other.material.opacity<0.1 && other.material.emissiveIntensity===0;
    },side,{timeout:4000});
  }
  await choice('603','620');
  assert.match(await lampDetail.innerText(),/981\.631\.312\.01/);
  assert((await lampDetail.innerText()).includes('¥'+(21.05*fx).toFixed(2)));
  await removeCode('620');await removeCode('492');
  assert.match(await lampDetail.innerText(),/目录号\s*—/);
  checks.push('905 rear headlamp covers: independent L/R, 603 vs 620 OEM and exact CNY, PR removal clears number');
  for (const side of ['L','R']) {
    await page.locator('[data-lamp-choice="main'+side+'"]').click();
    for (const [kind,label,oem,price] of [
      ['vent','主大灯通风阀','997.631.267.01',21.73],
      ['beam','远光灯防护盖','991.631.313.00',17.91], ['turn','前转向灯防护盖','991.631.313.00',17.91],
      ['high','远光灯泡 H7','999.631.133.91',34.69], ['flash','前转向灯泡 HY21W','999.631.305.90',15.04],
    ]) {
      const key = kind+side;
      await page.locator('[data-lamp-choice="'+key+'"]').click();
      const detail = await lampDetail.innerText();
      assert(detail.includes((side==='L'?'左':'右')+label) && detail.includes(oem) &&
        detail.includes('¥'+(price*fx).toFixed(2)),detail);
      await page.waitForFunction(key=>{
        const parts=[];
        window.__rt.pickRoot.traverse(m=>{if(/^(beam|turn|high|flash|vent)/.test(m.userData.lampService))parts.push(m)});
        return parts.length===10 && parts.filter(m=>m.userData.lampService===key).length===1 &&
          parts.every(m=>m.visible && (m.userData.lampService===key ?
            m.material.opacity===1 && m.material.emissive.getHex()===0xb45028 :
            m.material.opacity<0.1 && !m.material.emissiveIntensity));
      },key,{timeout:4000});
    }
  }
  checks.push('905: paired underside ventilation valves, same OEM, independent focus and CNY');
  checks.push('905: four independent high beam and front indicator caps with exact CNY');
  checks.push('905: H7 and HY21W, independent left and right bulbs, exact SKU CNY');
  await page.locator('[data-lamp-choice="lowerR"]').click();
  assert.match(await lampDetail.innerText(),/981\.631\.152\.03/);
  await headlamp.click();
  assert.deepEqual(await configRows(),initialCodes);
  checks.push('Front lamp list: separate main/auxiliary regions, no guessed part from 288, traffic side and 603, restore default configuration');
  {
    const profiles=[];
    for(const pr of ['-601,-603,-620','601','603','620']){
      await choice(null,pr);
      await page.waitForFunction(pr=>document.querySelector('li[data-code="'+pr+'"]'),pr);
      const sides=await page.evaluate(()=>['L','R'].map(s=>{
        const ring=window.__rt.pickRoot.getObjectByName('Headlamp__main'+s);
        return [ring.visible,ring.geometry.attributes.position.count,ring.material.color.getHex()];
      }));
      assert.deepEqual(sides[0],sides[1]);assert.equal(sides[0][0],true);
      profiles.push(sides[0].join(':'));
    }
    assert.equal(new Set(profiles).size,4);
    await removeCode('620');
    checks.push('Headlight trim: paired projection collars, halogen / 601 / 603 / black 620');
    const tip='Exterior__other__718__GEO_Chassis_SUB8';
    const row=page.locator('[data-model-key="mesh:'+tip+'"]');
    const pipe=async number=>{
      await page.waitForFunction(({tip,number})=>document.querySelector('[data-model-key="mesh:'+tip+'"]')?.textContent.includes(number),{tip,number},{timeout:4000});
      return page.evaluate(tip=>window.__rt.pickRoot.getObjectByName(tip).geometry.attributes.position.count,tip);
    };
    const twin=await pipe('981.111.361.00');
    await choice('009','008');
    assert.equal(2*await pipe('981.111.261.00'),twin);
    await choice(null,'XLS');
    assert.equal(await pipe('981.111.961.00'),twin);
    await row.click();assert.match(await row.locator('..').innerText(),/镀铬双圆尾喉/);
    await removeCode('XLS');
    await choice('008','009');
    await choice(null,'XLF');
    assert.equal(await pipe('981.111.961.01'),twin);
    await removeCode('XLF');
    assert.equal(await pipe('981.111.361.00'),twin);
    checks.push('PET 202-000: 008 oval / 009 brushed twin / XLS and XLF chrome, restore after removal');
  }

  const rearPrefix='Exterior__rear-bumper__SM_RearKit_0000003_MAT_';
  const rearSides=[['Glass067_0__part_001','Light030_0__left_rear_light','98163198402'],
    ['Glass067_0__part_002','Light030_0__right_rear_light','98163198302']];
  const standardTailPair=async()=>{
    for(const [lens,light,oem] of rearSides){
      for(const ref of [lens,light]){
        const row=page.locator('[data-model-key="mesh:'+rearPrefix+ref+'"]');
        assert((await row.innerText()).includes(oem==='98163198302'?'981.631.141.12':'981.631.142.12'));
      }
      const optics=await page.evaluate(name=>{
        const m=window.__rt.pickRoot.getObjectByName(name);
        const color=m.geometry.attributes.color;
        // Compare one facet in each bank and a point in the clear strip.
        const offset=name.endsWith('__right_rear_light')?0:93;
        return [1119,1219,900].map(i=>[color.getX(i+offset),color.getY(i+offset)]);
      },rearPrefix+light);
      assert(optics.slice(0,2).every(([r,g])=>r>0.1&&g<.02));
      assert(optics[2][0]===optics[2][1]&&optics[2][0]>.4);
    }
  };
  await standardTailPair();
  await choice(null,'-XXR');
  await standardTailPair();
  await choice('-XXR','XXR');
  await removeCode('XXR');
  assert.deepEqual(await configRows(),initialCodes);
  await standardTailPair();
  checks.push('Standard 981 tails: default and explicit red, twin red banks, clear reversing strip, removing XXR restores both OEM pairs');
  await choice(null,'XXR');


  const rearEvidence=[];
  for(const [lens,light,oem] of rearSides){
    for(const layer of [lens,light]){
      const ref=rearPrefix+layer,row=page.locator(`[data-model-key="mesh:${ref}"]`);
      await row.click();
      const detail=await row.locator('..').innerText();
      assert(detail.replace(/[.]/g,'').includes(oem),`${ref}: fitted OEM`);
      assert.match(detail,/尾灯/);assert.match(detail,/PR[\s\S]*XXR/);
      const source=fresh.prices.find(p=>p.sku==='981-'+oem);
      const successor=fresh.prices.find(p=>p.sku==='981-'+oem.replace(/02$/,'03'));
      const quote=source.oem_price!=null?source:successor;
      const rate=JSON.parse(fs.readFileSync(path.join(root,'data/seed/fx.json'))).rates_to_cny.EUR;
      const expected='¥'+(Math.round(quote.oem_price*rate*100)/100).toFixed(2);
      assert(detail.includes(expected),`${ref}: ${expected}`);
      assert(!/EUR|GBP|€|£/.test(detail));
      if(source.oem_price==null){
        assert(detail.includes('后继号')&&detail.includes('参考价'));
        assert(detail.replace(/[.]/g,'').includes(oem.replace(/02$/,'03')));
      }else assert(!detail.includes('后继号'));
      if(layer===light)assert(detail.includes('不单独计价'));
      await page.waitForFunction(({prefix,pair})=>{
        const lit=[];
        window.__rt.pickRoot.traverseVisible(m=>{
          if(!m.isMesh)return;
          const mats=Array.isArray(m.material)?m.material:[m.material];
          if(mats.some(mat=>mat.emissiveIntensity>0&&mat.emissive?.getHex()===0xb45028))
            lit.push(m.userData.garagePartName||m.name);
        });
        return lit.length===2&&pair.every(name=>lit.includes(prefix+name));
      },{prefix:rearPrefix,pair:[lens,light]},{timeout:3500});
      rearEvidence.push({ref,oem,expected,detail});
    }
  }
  const rearLinksPath=path.join(local,'model-oem-links.json');
  const rearLinksBefore=fs.readFileSync(rearLinksPath);
  const customRef=rearPrefix+rearSides[0][1];
  try{
    await page.evaluate(async ref=>{
      await window.porsche981.modelOemLinksUpsert({kind:'mesh',ref,assemblyId:'body',skus:['981-98163198302']});
      window.dispatchEvent(new Event('focus'));
    },customRef);
    await page.waitForFunction(ref=>document.querySelector(`[data-model-key="mesh:${ref}"]`)?.textContent.replace(/[.]/g,'').includes('98163198302'),customRef);
    const customLinks=await page.evaluate(()=>window.porsche981.modelOemLinksGet());
    assert.equal(customLinks.links.filter(link=>link.kind==='mesh'&&link.ref===customRef&&link.assemblyId==='body').length,1);
    await page.evaluate(async ref=>{
      await window.porsche981.modelOemLinksRemove('mesh',ref,undefined,'body');
      window.dispatchEvent(new Event('focus'));
    },customRef);
    await page.waitForFunction(ref=>document.querySelector(`[data-model-key="mesh:${ref}"]`)?.textContent.includes('未关联'),customRef);
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(ref=>document.querySelector(`[data-model-key="mesh:${ref}"]`)?.textContent.includes('未关联'),customRef);
    const unlinked=await page.evaluate(()=>window.porsche981.modelOemLinksGet());
    assert(!unlinked.links.some(link=>link.kind==='mesh'&&link.ref===customRef&&link.assemblyId==='body'));
    rearEvidence.push({customRef,customOverride:true,unlinkAfterFocus:true,persistentDuplicates:0});
  }finally{
    fs.writeFileSync(rearLinksPath,rearLinksBefore);
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(ref=>document.querySelector(`[data-model-key="mesh:${ref}"]`)?.textContent.replace(/[.]/g,'').includes('98163198402'),customRef);
  }
  assert.equal(await page.locator('[data-model-key]').count(),expectedExterior);
  fs.writeFileSync(path.join(output,'rear-lamps.json'),JSON.stringify(rearEvidence,null,2));
  await removeCode('XXR');
  assert.deepEqual(await configRows(),initialCodes);
  checks.push('rear lamp lens/light bidirectional same-side selection, opposite side unlit, fitted OEM/XXR and CNY successor reference without duplicate assembly');
  const exteriorLinked=await page.locator('[data-model-key]').evaluateAll(es=>es.filter(e=>!e.dataset.lampGroup&&!e.dataset.tire&&!e.textContent.includes('未关联')).length);
  checks.push('soft top and left/right window OEM labels',existingOem?'existing local OEM upgrade':'fresh OEM seed');
  assert(exterior.some(m=>m.mats.some(x=>x.reviewed?.finish==='wheel-black')));
  await page.screenshot({path:path.join(output,'exterior.png')});
  await page.getByRole('button',{name:'内饰',exact:true}).click();await page.waitForTimeout(250);
  const cabinKeys=await page.locator('[data-model-key]').evaluateAll(es=>es.map(e=>e.getAttribute('data-model-key')));
  const dashPrefix='Cabin__dashboard__', dialKey=dashPrefix+'sportChronoClock__035_003_005__assembly';
  const centerCover=dashPrefix+'Source__hq_body_116_T__part_010';
  const vents=['Left','Right'].map(side=>dashPrefix+'airVent__center'+side+'__combined__assembly');
  const centerChildren=new Set([
    ...['072','073'].map(id=>dashPrefix+'Source__hq_body_116_T__part_'+id),
    ...['002','003'].map(id=>dashPrefix+'airVent__right__combined__assembly__part_'+id),
    ...['004','006'].map(id=>dashPrefix+'dashboard__interior_080__sportChrono__assembly__part_'+id),
    ...Object.entries({'083':['010','011','021','022','023','024'],'086':['010','013','014','016'],
      '092':['007','008','014','015'],'094':['004'],'053':['003']}).flatMap(([id,parts])=>
        parts.map(p=>dashPrefix+'dashboard__interior_'+id+'__01__part_'+p))
  ]);
  const mediaPrefix='Cabin__console__centerConsole__interior_';
  const stackKey=id=>mediaPrefix+'009__01__part_'+id;
  const receiver=stackKey('230'), leftDial=stackKey('082'), rightDial=stackKey('361'), hvac=mediaPrefix+'006__01';
  const panelRefs=await page.evaluate(()=>{
    const refs=[];
    window.__rt.pickRoot.traverse(o=>{
      if(!o.isMesh || !o.name.startsWith("Cabin__"))return;
      const p=o.geometry.attributes.position,v=o.position.clone();
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).multiplyScalar(1000);
        if(Math.abs(v.x)>115 || v.y<480 || v.y>685 || v.z<310 || v.z>460)return;
      }
      if(p.count)refs.push(o.name);
    });
    return refs;
  });
  assert.equal(panelRefs.length,402);
  for(const k of panelRefs)if(![receiver,leftDial,rightDial,hvac].includes(k))centerChildren.add(k);
  const shifterKey=id=>'Cabin__console__manualShifter__interior_'+id+'__01';
  for(const id of ['066','068','069'])centerChildren.add(shifterKey(id));
  for(const id of [280,274,164,163,172,179,277,183,278,282,263,284,166,283,160,273,169,275,171,267,286,146,115,128,335,108,173,167,162,285,161])centerChildren.add(stackKey(id));
  for(const id of [123,124,125,126,127])centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+id);
  centerChildren.add(mediaPrefix+'086__01');
  const footPanel=dashPrefix+'dashboard__interior_011__01';
  const storageBox='Cabin__console__centerConsole__hq_body_116_T__rearSwitchBox';
  for(const id of ['007','430','217','218','219','004','435'])centerChildren.add(stackKey(id));
  centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_036');
  const dashPanel=dashPrefix+'dashboard__interior_',outlet=dashPrefix+'airVent__';
  const outerL=outlet+'left__combined__assembly',outerR=outlet+'right__combined__assembly';
  const boxKey=dashPanel+'079__part_06',lockKey=dashPanel+'092__01__part_009';
  for(const name of ['058__01','056__01','079__part_05'])centerChildren.add(dashPanel+name);
  for(const [part,ids] of Object.entries({'083':['006','007','016','017','018','019'],'086':['007','008'],'092':['003','006']}))
    for(const id of ids)centerChildren.add(dashPanel+part+'__01__part_'+id);
  for(const suffix of ['009__01__part_036','009__01__part_037','086__01__part_009'])
    centerChildren.add('Cabin__door-trim__leftDoorTrim__interior_'+suffix);
  for(const id of ['057','069','071'])centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+id);
  centerChildren.add(outlet+'left__source114_inner');
  for(const id of ['001','004','013','019','021','026','033','034'])centerChildren.add(outerR+'__part_'+id);
  const bandKey=dashPanel+'041__01__分块',cupKey=bandKey+'03_04_05',demisterCap=dashPanel+'demisterCap';
  const bridgeKey=dashPanel+'064__corrected__part_002';
  centerChildren.add(bridgeKey);
  const gauges=dashPrefix+'instrumentCluster__',clusterFace=gauges+'interior_032_033_036__assembly';
  const clusterTrim=gauges+'hq_body_116_T__002_023_043_044__assembly';
  const trip=dashPanel+'088__01';
  for(const id of ['030','031','037'])centerChildren.add(gauges+'interior_'+id+'__01');
  for(const id of ['001','002','003','005'])centerChildren.add(dashPanel+'094__01__part_'+id);
  for(const id of ['104','111','112','129','130'])centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+id);
  centerChildren.add(dashPanel+'095__01');
  centerChildren.add(dashPanel+'083__01__part_014');
  const steering=dashPrefix+'steeringWheel__',rimRef=steering+'005_070__assembly';
  const spokes=Array.from({length:6},(_,i)=>steering+'interior_072__分块0'+(i+1));
  for(const key of [...spokes,steering+'interior_073',steering+'interior_074',steering+'interior_006__01',
    dashPanel+'064__corrected__part_014',dashPanel+'008__01'])centerChildren.add(key);
  for(const id of ['093','095','100','101'])centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+id);
  centerChildren.add('Cabin__door-trim__leftDoorTrim__switchPanel__assembly');
  for(const name of ['057__01','079__part_02','083__01__part_002','086__01__part_004','101__01','105__01','106__01','107__01'])
    centerChildren.add(dashPanel+name);
  const ignitionInsert=dashPanel+'099_100__assembly';
  for(const part of ['001','008','009','020'])centerChildren.add(dashPanel+'083__01__part_'+part);
  for(const id of ['001','003','060','075','076','078','087','088','114','115','116'])
    centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+id);
  centerChildren.add(dashPrefix+'steeringWheel__interior_085__01');
  for(const side of ['left','rightUpper','rightLower'])centerChildren.add(dashPrefix+'steeringColumnStalkBase__'+side+'__source115');
  for(const n of ['041','058'])centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+n);
  for(const n of ['075','076'])centerChildren.add(dashPrefix+'pedalAssembly__interior_'+n+'__01');
  for(const n of ['003','004','005','013','015','025'])centerChildren.add(dashPrefix+'dashboard__interior_083__01__part_'+n);
  centerChildren.add(mediaPrefix+'083__01');
  for(const id of ['062','064','077','081','082','105'])
    centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_'+id);
  centerChildren.add(dashPrefix+'Source__hq_body_284');
  centerChildren.add(dashPrefix+'Source__hq_body_119_T__part_003');
  centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_128');
  centerChildren.add('Cabin__liner__981__passengerAirbagIndicator__C');
  const powerCap=dashPrefix+'Source__hq_body_116_T__part_079';
  const powerSocket=dashPrefix+'Source__hq_body_116_T__part_131';
  for(const id of ['064__corrected__part_010','064__corrected__part_011','086__01__part_015'])centerChildren.add(dashPanel+id);
  centerChildren.add(dashPrefix+'Source__hq_body_116_T__part_113');
  const fuseMesh=n=>dashPanel+'064__corrected__part_'+n;
  for(const n of ['016','017'])centerChildren.add(fuseMesh(n));
  const upperLayers=['007__01','013__01','016__01','064__corrected__part_012','064__corrected__part_013'].map(n=>dashPanel+n);
  for(const id of upperLayers)centerChildren.add(id);
  const netPanel=dashPrefix+'cabinFloor__interior_050__01',netCord=dashPrefix+'cabinFloor__interior_051__01';
  const netFrame=dashPrefix+'Source__hq_body_116_T__part_024',footTread=dashPrefix+'Source__hq_body_116_T__part_029';
  const restShell=dashPanel+'092__01__part_002',floorChildren=[netCord,netFrame,footTread];
  const matEdge=dashPrefix+'cabinFloor__interior_045__01',pileKey=dashPrefix+'cabinFloor__matPile';
  floorChildren.push(dashPrefix+'cabinFloor__interior_089__01','Cabin__console__centerConsole__interior_055__01',
    ...['066','067','068','070','117','118','119','120'].map(n=>dashPrefix+'Source__hq_body_116_T__part_'+n));
  for (const ref of floorChildren) centerChildren.add(ref);
  const windBase='Cabin__liner__718__GEO_',netId=i=>windBase+'EXT_GRID_COCKPIT_Part_00'+i;
  const mouldId=i=>windBase+'INT_PLASTIC_BLACK_SUB0_Part_'+String(i).padStart(3,'0');
  const latchKeys=['left','right'].map(side=>'Cabin__seats__'+side+'Seat__interior_');
  for (const key of latchKeys) centerChildren.add(key+'082__01');
  centerChildren.add(latchKeys[1]+'009__01__mirrored_from_left');
  const strapBase='Cabin__liner__718__CINTURE_';
  const seatStraps=[strapBase+'OFF_SUB0',strapBase+'Passanger'];
  const looseSliders=['115','118'].map(id=>'Cabin__dashboard__seatBelts__interior_'+id+'__01');
  for(const k of [...looseSliders,strapBase+'OFF_SUB1',strapBase+'OFF_SUB2']) centerChildren.add(k);
  const windParts=[
    [netId(2),netId(1),mouldId(5)], [mouldId(61)],
    [433,71,72,399,400,434,447,448,814,815,874,875].map(mouldId),
    [netId(5),netId(6),mouldId(43),mouldId(52)], [netId(4),netId(3),mouldId(41),mouldId(51)]];
  for(const set of windParts)for(const ref of set.slice(1))centerChildren.add(ref);
  const flapRef=(kind,side)=>'Cabin__liner__981__topFlap'+kind+'__'+side;
  const flapUnits=[[75,781,782],[74,701,702]].map(([lid,a,b],i)=>{
    const s=i?'R':'L';
    centerChildren.add(mouldId(a));centerChildren.add(mouldId(b));
    return [mouldId(lid),mouldId(a),mouldId(b),flapRef('Mount',s),flapRef('Support',s),flapRef('Cable',s)];
  });
  const barCorner=windBase+'INT_LEATHER_SUB1_Part_037';
  const barRefs=['Cabin__liner__981__rolloverHoopTrim__C',windBase+'EXT_ROLLCAGE',
    ...['L','R'].map(s=>'Cabin__liner__981__rolloverWing__'+s)];
  centerChildren.add(barCorner);
  const doorLights=['L','R'].map(s=>'Cabin__liner__981__courtesyLamp__'+s);
  const oldPins=['L','R'].map(s=>'Cabin__liner__981__doorStriker__'+s);
  const doorPins=['Door981__striker','Door981__R_striker'];
  for(const side of ['left','right'])for(const suffix of ['048__01','090__01','164__01','064__corrected__part_007'])
    centerChildren.add('Cabin__door-trim__'+side+'DoorTrim__interior_'+suffix);
  for(const ref of oldPins)centerChildren.add(ref);
  for(const ref of [...doorLights,...doorPins])assert(cabinKeys.includes('mesh:'+ref));
  const doorRows=await page.evaluate(()=>{
    const aliases=[];
    window.__rt.pickRoot.traverse(m=>{
      if(m.isMesh && m.name.startsWith('Cabin__') && m.userData.door981 && m.userData.door981!==m.name)
        aliases.push([m.name,m.userData.door981]);
    });
    return aliases;
  });
  const fragments=doorRows.filter(([k])=>!centerChildren.has(k));
  assert.equal(fragments.length,59);
  for(const [key,owner] of fragments){
    assert(!cabinKeys.includes('mesh:'+key));
    assert(cabinKeys.includes('mesh:'+owner)||/^Door981__(R_)?loop/.test(owner));
    centerChildren.add(key);
  }
  const sillBase='Cabin__door-trim__leftDoorTrim__interior_',passBase='Cabin__door-trim__rightDoorTrim__';
  const sillKeys=[sillBase+'011__01',passBase+'interior_011__01',sillBase+'007__01',passBase+'sillInsert__01'];
  const fixedSill=['012__01','064__corrected__part_008','086__01__part_012','086__01__part_013','092__01__part_005','092__01__part_006'];
  for(const ref of fixedSill)centerChildren.add(sillBase+ref);
  const hingeRefs=['upper','lower'].flatMap(id=>['L','R'].map(side=>'Cabin__liner__981__doorHinge_'+id+'__'+side));
  for(const key of hingeRefs)centerChildren.add(key);
  checks.push('Cabin all: 59 V19 door fragments resolve to configured targets, no duplicate hinge rows');
  const headerPrefix='Cabin__liner__981__windshield';
  const headers=['C','R'].map(s=>headerPrefix+'InnerFrame__'+s);
  const postBacks=['L','R'].map(s=>headerPrefix+'PillarBack__'+s);
  centerChildren.add(headerPrefix+'CenterTrim__C');
  const visorPath='Cabin__seats__718__GEO_INT_',vSkin=n=>visorPath+'LEATHER_SUB1_Part_'+n,vBlack=n=>visorPath+'PLASTIC_BLACK_SUB0_Part_'+n;
  const visorUnits=[[vSkin('009'),vSkin('007'),vSkin('019'),...['056','111','118'].map(vBlack),'Cabin__liner__981__visorArm__L'],
    [vSkin('008'),vSkin('006'),vSkin('018'),...['055','110','116','112'].map(vBlack)]];
  for(const key of visorUnits.flatMap(group=>group.slice(1)))if(key.startsWith(visorPath))centerChildren.add(key);
  const visorMounts=[vBlack('086'),'Cabin__liner__981__visorCover__R',...['L','R'].map(side=>'Cabin__liner__981__visorMount__'+side)];
  const seatStarts=['left','right'].map(side=>'Cabin__seats__'+side+'Seat__');
  for(const start of seatStarts) centerChildren.add(start+'interior_062__01');
  const cabinNames=cabinParts.filter(p=>p.name!==dialKey&&p.name!==ignitionInsert&&!centerChildren.has(p.name)).map(p=>'mesh:'+p.name).sort();
  assert.equal(cabinNames.length+centerChildren.size+2,cabinParts.length);
  cabinNames.push(...visorMounts.slice(1).map(k=>'mesh:'+k));
  const wallKey='Cabin__liner__rearCabin__interior_055__01';
  const backGrilles=['L','R'].map(side=>'Cabin__liner__981__rearSpeakerCover__'+side);
  const socketRef=headerPrefix+'Socket__C';
  const gpsRefs=['L','R','C','Frame'].map(k=>headerPrefix+'GPS__'+k);
  cabinNames.push('mesh:'+sillKeys[3],'mesh:'+passBase+'beltCover__01');
  cabinNames.push('mesh:'+headers[1],'mesh:'+socketRef,...gpsRefs.slice(0,2).map(k=>'mesh:'+k));
  cabinNames.push(...barRefs.slice(2).map(n=>"mesh:"+n));
  for (const unit of flapUnits) cabinNames.push(...unit.slice(4).map(k=>'mesh:'+k));
  const shieldRef=dashPanel+'lowerPassenger__098';
  cabinNames.push('mesh:'+shieldRef,...backGrilles.map(k=>'mesh:'+k));
  cabinNames.push('mesh:'+dashPanel+'055__01__right','mesh:'+footPanel+'__right','mesh:'+demisterCap+'L','mesh:'+demisterCap+'R');
  const releaseKeys=latchKeys.flatMap(key=>[key+'080__01',key+'080__01__inside']);
  const bezels=releaseKeys.map(k=>k+'__housing');
  cabinNames.push(...[releaseKeys[1],releaseKeys[3],...bezels].map(k=>'mesh:'+k));
  for(const start of seatStarts)for(const ref of ['cushion','carrier','switchCover','hingeInner','hingeOuter'])cabinNames.push('mesh:'+start+ref);
  const seatHardwareKeys=seatStarts.flatMap(start=>
    ['heightLever','heightCap','backSwitch','backRocker','seatFrame','outerRailCap','innerRailCap'].map(ref=>start+ref));
  cabinNames.push(...seatHardwareKeys.map(key=>'mesh:'+key));
  assert.deepEqual(cabinKeys.filter(k=>k.startsWith('mesh:Cabin__')).sort(),cabinNames.sort());
  const allDoors=cabinKeys.filter(k=>k.startsWith('mesh:Exterior__'));
  assert.equal(new Set(cabinKeys).size,cabinKeys.length);
  assert.equal(allDoors.length,24);
  for (const side of ['L','R']) {
    for(const part of ['GEO_'+side+'_door_SUB0__Car_Paint','handle'+side+'__Car_Paint','MIRROR_'+side,'EXT_GLASS_'+(side==='L'?'LEFT':'RIGHT')])
      assert(allDoors.some(key=>key.endsWith(part)),part);
  }
  assert(await page.evaluate(names=>names.every(key=>{
    const mesh=window.__rt.pickRoot.getObjectByName(key.slice(5));
    return mesh?.visible && !mesh.userData.pickIgnore;
  }),allDoors));
  assert.deepEqual(cabinKeys.filter(k=>k.startsWith('asm:')).sort(),seed.assemblies.filter(a=>a.interiorZone&&fs.existsSync(path.join(local,a.glbRel))).map(a=>'asm:'+a.id).sort());
  const cabin=await state(page);
  assert(!cabin.some(m=>m.name===removedStrip || m.part===removedStrip));
  assert(cabin.some(m=>m.name==='Cabin__liner__718__GEO_INT_PLASTIC_BLACK_SUB0_Part_005'&&m.mats.every(x=>x.reviewed?.finish==='polymer')));
  await page.screenshot({path:path.join(output,'interior.png')});
  const leftTab=page.getByRole('button',{name:'车门',exact:true});
  const leftPose=()=>page.evaluate(()=>{
    const root=window.__rt.pickRoot;
    root.updateMatrixWorld(true);
    return ['GEO_L_door_SUB0','GEO_R_door_SUB0','doorSill__L','Door981__striker','rightDoorTrim__interior_065__01','Door981__R_lever','Door981__R_check_arm'].map(id=>{
      let pose;
      root.traverse(o=>{if(o.isMesh&&o.name.includes(id))pose=o.matrixWorld.toArray()});
      return pose;
    });
  });
  const doorState=()=>page.evaluate(()=>{
    const root=window.__rt.pickRoot;
    root.updateMatrixWorld(true);
    const hinges=[],sill=[],trim=[],stationary=[],outer=[],pocket=[];
    root.traverseVisible(m=>{
      if(!m.isMesh)return;
      if(m.name.startsWith('Cabin__console__') || m.name==='Cabin__door-trim__leftDoorTrim__interior_064__corrected__part_004')
        stationary.push([m.name,m.matrixWorld.toArray()]);
      if(m.name.startsWith('Door981__pocket'))pocket.push(m.name);
      if(m.userData.door981?.startsWith('Exterior__')&&!m.userData.pickIgnore)
        outer.push(m.name);
      if(/^Door981__(upper|lower)/.test(m.name))hinges.push([m.uuid,m.geometry.uuid]);
      if(m.name.startsWith('Cabin__door-trim__leftDoorTrim__')&&
        /interior_((007|011|012)__01|064__corrected__part_008|086__01__part_01[23]|092__01__part_00[56])$/.test(m.name))
        sill.push(m.matrixWorld.toArray());
      if(m.userData.door981==='Cabin__door-trim__leftDoorTrim__interior_065__01')
        trim.push([m.material].flat().every(mat=>mat.depthTest&&mat.depthWrite&&mat.emissiveIntensity>0));
    });
    const switches=root.getObjectByName("Cabin__door-trim__leftDoorTrim__mainPanel__assembly");
    const face=[switches.material].flat()[0].map;
    const legends=[[33.6,46],[35.3,27.8],[66.7,44.8],[84.5,36]].map(([u,v])=>{
      const rgba=face.image.getContext('2d').getImageData(8*u-48,8*v-48,96,96).data;
      return rgba.some((value,i)=>i%4===0&&value>190);
    });
    return {hinges,sill,trim,stationary,outer,pocket,atlas:face?.uuid,icons:face?.image?.width,legends};
  });
  const stopPose=()=>page.evaluate(()=>{
    const root=window.__rt.pickRoot;
    root.updateMatrixWorld(true);
    return ["check","check_dark","check_arm"].map(k=>root.getObjectByName("Door981__"+k).matrixWorld.toArray());
  });
  const homeStop=await stopPose();
  const closedParts=await doorState();
  assert.equal(closedParts.hinges.length,6);
  assert.equal(closedParts.icons,1024);
  assert(closedParts.legends.every(Boolean));
  assert.equal(closedParts.sill.length,8);
  const closedLeft=await leftPose();
  assert(closedLeft.every(Boolean));
  await leftTab.click();
  await page.waitForTimeout(1050);
  const openedLeft=await leftPose();
  const openedParts=await doorState();
  const outStop=await stopPose();
  assert.deepEqual(outStop[0],homeStop[0]);
  assert.notDeepEqual(outStop[1],homeStop[1]);
  assert.notDeepEqual(outStop[2],homeStop[2]);
  assert(closedParts.stationary.some(([name])=>name.endsWith('leftDoorTrim__interior_064__corrected__part_004')));
  assert.deepEqual(openedParts.stationary,closedParts.stationary);
  assert.deepEqual(openedParts.pocket.sort(),['Door981__pocketEnd','Door981__pocketLip']);
  for(const name of ['GEO_L_door_SUB0__Car_Paint','handleL__Car_Paint','MIRROR_L','EXT_GLASS_LEFT']){
    const mesh=openedParts.outer.find(n=>n.endsWith(name));
    assert(mesh,name);
    assert.equal(await page.locator('[data-model-key="mesh:'+mesh+'"]').count(),1);
  }
  assert.deepEqual(openedParts.sill,closedParts.sill);
  assert.equal((await doorState()).atlas,closedParts.atlas);
  assert.deepEqual((await doorState()).hinges,closedParts.hinges);
  assert.equal(await page.locator('[data-model-key$="doorSill__L"]').count(),0);
  await page.locator('[data-model-key="mesh:Cabin__door-trim__leftDoorTrim__interior_065__01"]').click();
  const selectedTrim=(await doorState()).trim;
  assert(selectedTrim.length && selectedTrim.every(Boolean));
  assert.notDeepEqual(openedLeft[0],closedLeft[0]);
  assert.deepEqual(openedLeft.slice(1),closedLeft.slice(1));
  for(const [key,id] of [['airbag','99155568300'],['releaseCap','97055552301'],['scraper','98153737702'],['upper','99153131900'],['lower','99153131900'],['check','99153715100']]){
    const button=page.locator('[data-model-key="mesh:Door981__'+key+'"]');
    assert((await button.innerText()).replace(/[. ]/g,'').includes(id));
  }
  const doorNumber=async (key,oem)=>{
    const item=page.locator('[data-model-key="mesh:'+key+'"]');
    assert((await item.innerText()).replace(/[. ]/g,'').includes(oem),oem);
  };
  for(const k of doorPins)await doorNumber(k,'3C0837767A');
  for(const k of doorLights)await doorNumber(k,'1K0947419A');
  const actuator='Cabin__door-trim__leftDoorTrim__interior_049__01';
  const passengerActuator=actuator.replace("leftDoorTrim","rightDoorTrim");
  const checkRelease=async spyder=>{
    await doorNumber(passengerActuator,spyder?'99155552206N13':'99155552201');
    await doorNumber('Cabin__door-trim__rightDoorTrim__hq_body_115__passengerButtons__assembly',spyder?'958959855':'7PP959855B');
    await page.locator('.locator-glb-overlay').waitFor({state:'hidden',timeout:20000});
    await state(page);
    const sides=await page.evaluate(keys=>keys.map(([key,prefix])=>{
      const root=window.__rt.pickRoot;
      const lever=root.getObjectByName(prefix+'lever');
      const strap=root.getObjectByName(key);
      const visible=m=>m.visible && m.userData.door981===key;
      const material=[strap.material].flat()[0];
      const rgb=strap.visible && material.map?.image?.getContext('2d').getImageData(22,120,1,1).data;
      return [visible(lever),visible(strap),!!root.getObjectByName(prefix+'loop'),lever.material.metalness>.5,
        !!rgb && rgb[0]>150 && rgb[1]<65 && rgb[2]<80 && material.metalness===0];
    }),[[actuator,'Door981__'],[passengerActuator,'Door981__R_']]);
    for(const side of sides)assert.deepEqual(side,[!spyder,spyder,false,true,spyder]);
  };
  await doorNumber(actuator,'99155552101');
  await checkRelease(false);
  await reveal();await addCode.click();
  for(const code of ['811','980','981','975','AD','GQ','UD','UZ'])
    assert.equal(await config.locator('[data-value="'+code+'"]').count(),0);
  await page.keyboard.press('Escape');
  await choice(null,'680');
  await doorNumber('Door981__bose','7PP945699');
  await doorNumber('Door981__R_bose','7PP945699');
  await choice('680','682');
  await doorNumber('Door981__frame','99155558100');
  await doorNumber('Door981__R_frame','99155558200');
  assert.equal(await page.locator('[data-model-key="mesh:Door981__bose"]').count(),0);
  await removeCode('682');
  await doorNumber('Door981__releaseCap','97055552301');
  await doorNumber(actuator,'99155552101');
  await page.mouse.move(2,2);
  await page.getByRole('button',{name:'内衬',exact:true}).click();
  await page.waitForTimeout(1050);
  assert.deepEqual(await leftPose(),closedLeft);
  assert.deepEqual(await stopPose(),homeStop);
  assert.deepEqual((await doorState()).hinges,closedParts.hinges);
  checks.push('804-000 left door: independent hinges, check, fixed sill and striker; close on leaving');
  // A model change recreates the scene, so validate hinge identity before changing variants.
  await leftTab.click();
  await choice(null,'981SP');
  await doorNumber(actuator,'99155552106N13');
  for(const k of doorLights)await doorNumber(k,'零件号待核对');
  await checkRelease(true);
  await doorNumber('Door981__loopTrim','99155558900');
  await doorNumber('Door981__R_loopTrim','99155559000');
  assert.equal(await page.locator('[data-model-key="mesh:Door981__releaseCap"]').count(),0);
  await choice('981SP','009');
  await doorNumber(actuator,'99155552101');
  await checkRelease(false);
  await page.getByRole('button',{name:'内衬',exact:true}).click();
  await page.waitForTimeout(1050);
  assert.deepEqual(await leftPose(),closedLeft);
  assert.deepEqual(await stopPose(),homeStop);
  await state(page);
  const liner=await page.evaluate(()=>{
    const keys=Array.from(document.querySelectorAll('[data-model-key]'),b=>b.dataset.modelKey);
    const parts=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if(!m.isMesh)return;
      const id=m.userData.assemblyId,ref=m.userData.garagePartName||m.name;
      if(!keys.includes('mesh:'+ref)&&!keys.includes('asm:'+id))return;
      const g=m.geometry;
      const v=g.getAttribute('position');
      if(!v || !g.index || !Array.from(v.array).every(Number.isFinite)) throw Error('invalid geometry: '+ref);
      parts.push({id,ref,n:g.index.count/3});
    });
    return {keys,parts};
  });
  const cabinTrim=liner.parts.filter(p=>p.id==='body');
  assert.equal(cabinTrim.length,48);
  for(const ref of [...oldPins,...doorPins,...doorLights])assert(!liner.keys.includes('mesh:'+ref));
  assert(await page.evaluate(({oldPins,doorPins})=>{
    const get=k=>window.__rt.pickRoot.getObjectByName(k);
    return oldPins.every(k=>!get(k).visible && get(k).userData.pickIgnore) &&
      doorPins.every(k=>get(k).visible && get(k).userData.pickIgnore);
  },{oldPins,doorPins}));
  checks.push('804-000 and 808: fixed strikers and door reflectors are door parts, no duplicated liner entries');
  assert(cabinTrim.some(p=>p.ref==='Cabin__dashboard__cabinFloor__interior_064__corrected' && p.n===1552));
  assert(!liner.keys.includes('mesh:Cabin__liner__981__passengerAirbagIndicator__C'));
  assert(!liner.keys.includes('mesh:'+removedStrip));
  assert(cabinTrim.some(p=>p.ref==='Cabin__liner__rearCabin__interior_055__01'));
  assert.equal(new Set(cabinTrim.map(p=>p.ref)).size,cabinTrim.length);
  const frunk=liner.parts.filter(p=>p.id==='pm-807-000');
  const fixtures=['trim807_11','trim807_12','trim807_13','trim807_tool','lamp903_front'];
  assert.deepEqual(frunk.map(p=>p.ref).sort(),[...Array.from({length:10},(_,i)=>'tripo_part_'+i),...fixtures].sort());
  // Installed vehicle mm. PET #7 constrains the floor of #1 and #7; keep all other datums.
  const sourceBounds=[
    [-438,90,1417,452,583,1848],[-603,552,900,599,689,1462],
    [-649,628,701,669,706,1134],[-373,96,1826,374,480,1933],
    [-106,351,1248,133,556,1439],[-671,413,718,-349,656,1921],
    [370,394,776,621,652,1899],[-416,308,1423,-274,526,1692],
    [-102,496,1263,126,574,1436],[-390,405,1864,382,479,2035],
  ];
  const installedBounds=async id=>page.evaluate(id=>{
    const bounds={};
    window.__rt.pickRoot.updateMatrixWorld(true);
    window.__rt.pickRoot.traverseVisible(m=>{
      if(!m.isMesh||m.userData.assemblyId!==id)return;
      const g=m.geometry,p=g.getAttribute('position'),v=m.position.clone();
      const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
      for(const i of new Set(g.index.array)){
        v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
        for(let j=0;j<3;j++){
          lo[j]=Math.min(lo[j],v.getComponent(j));hi[j]=Math.max(hi[j],v.getComponent(j));
        }
      }
      bounds[m.name]=[...lo,...hi];
    });
    return bounds;
  },id);
  const installedFront=await installedBounds('pm-807-000');
  sourceBounds.forEach((box,i)=>{
    const ref='tripo_part_'+i;
    assert(box.every((x,j)=>Math.abs(installedFront[ref][j]-x)<1),ref+': '+installedFront[ref]);
  });
  const linerFloor=installedFront.tripo_part_0, lockFace=installedFront.tripo_part_3;
  assert(linerFloor[1]>64 && Math.abs(lockFace[4]-lockFace[1]-384)<2);
  assert(Math.abs(lockFace[1]-linerFloor[1]-6.5)<1);
  checks.push('807-000: ten installed liners; PET carrier height, floor above shield and unchanged rim');
  const lockSeat=await page.evaluate(()=>{
    const edges=[], closures=[0,0];
    window.__rt.pickRoot.traverseVisible(m=>{
      if (!m.isMesh || m.userData.assemblyId!=='pm-807-000') return;
      if (!['tripo_part_0','tripo_part_3'].includes(m.name)) return;
      const g=m.geometry, pos=g.getAttribute('position'), ix=g.index.array;
      const pts=Array.from({length:pos.count},(_,i)=>m.position.clone().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
      if (m.name==='tripo_part_0') {
        for (let j=0;j<ix.length;j+=3) {
          const tri=[pts[ix[j]],pts[ix[j+1]],pts[ix[j+2]]];
          if (tri.every(p=>Math.abs(p.y-141.79)<.1 && p.z>1831 && Math.abs(p.x)>260))
            closures[Number(tri[0].x>0)]++;
        }
      } else {
        for (const p of pts) {
          if (p.y>139 && p.y<142 && Math.abs(p.x)<285) edges.push(p.z);
          if (p.y>430 && p.y<454 && Math.abs(p.x-6.78)<345 && p.z<1846.4)
            throw Error('807-000: upper return cuts the carpet');
        }
      }
    });
    return [closures,edges.length,Math.min(...edges),Math.max(...edges)];
  });
  assert(lockSeat[0].every(n=>n>=14) && lockSeat[1]>=45 && lockSeat[2]>1847.1 && lockSeat[3]<1848.1,JSON.stringify(lockSeat));
  checks.push('807-000 carrier: both carpet corners joined, lower lip seated and upper returns clear');
  const linerHeights=(parts,probes,section=false,id='pm-807-000')=>page.evaluate(({parts,probes,section,id})=>{
    const rows=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if (!m.isMesh || m.userData.assemblyId!==id || !parts.includes(m.name)) return;
      const g=m.geometry,ix=g.index.array;
      const v=Array.from({length:g.attributes.position.count},(_,i)=>m.position.clone().fromBufferAttribute(g.attributes.position,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
      if (section==='depth') for (const p of v) [p.y,p.z]=[p.z,p.y];
      if (section==='width') for (const p of v) [p.x,p.y]=[p.y,p.x];
      rows.push([m.name,probes.map(([x,z])=>{
        let top=null; const hits=[];
        for(let i=0;i<ix.length;i+=3){
          const a=v[ix[i]],b=v[ix[i+1]],c=v[ix[i+2]];
          const det=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
          if(Math.abs(det)<1e-8) continue;
          const u=((x-a.x)*(c.z-a.z)-(z-a.z)*(c.x-a.x))/det;
          const w=((z-a.z)*(b.x-a.x)-(x-a.x)*(b.z-a.z))/det;
          if(u<0 || w<0 || u+w>1) continue;
          const y=a.y+u*(b.y-a.y)+w*(c.y-a.y);
          if (section) hits.push(Math.round(y*100)/100);
          if(top===null || y>top)top=y;
        }
        return section?[...new Set(hits)].sort((a,b)=>a-b):top;
      })]);
    });
    return Object.fromEntries(rows);
  },{parts,probes,section,id});
  const latchSections=await linerHeights(['tripo_part_3','tripo_part_9'],[[-4,1918],[-4,1926],[-4,1958],[-30,1926],[30,1926],[-240,1918],[240,1918],[-30,1918],[30,1918]]);
  const below=latchSections.tripo_part_3,above=latchSections.tripo_part_9;
  assert.deepEqual(above.slice(0,3),[null,null,null]);
  assert.deepEqual(below.slice(0,5),[null,null,null,null,null]);
  assert(above.slice(3).every(h=>h>440) && below.slice(5).every((y,i)=>y>420 && y<above[i+5]-.5),JSON.stringify(latchSections));
  checks.push('807-000 latch: cross slot open, carrier below recess and both trim flanks');
  const wing=await linerHeights(['tripo_part_5','tripo_part_9'],[
    [-355,1875],[-370,1888],[-375,1899],[-360,1905],[-340,1888],
  ]);
  const lip=wing.tripo_part_5,trimTop=wing.tripo_part_9;
  assert(lip.slice(0,4).every((y,i)=>trimTop[i]>470 && y>trimTop[i]+1 && y<trimTop[i]+10),JSON.stringify(wing));
  assert(lip[4]===null && trimTop[4]>470);
  checks.push('807-000 RH cover: overlaps the latch without clipping or hiding the exposed trim');
  for (const [key,xs,x,z] of [
    ['tripo_part_5',[-452,-471,-491],-411,1876],
    ['tripo_part_6',[448,466,485],431,1857],
  ]) {
    const probes=xs.flatMap(cx=>[cx-8,cx,cx+8].map(px=>[px,1423]));
    const cuts=(await linerHeights([key],[...probes,[x,z]],'vertical'))[key];
    assert(cuts.every(row=>row.length===1),JSON.stringify({key,cuts}));
    for (let i=0;i<9;i+=3) {
      const rise=cuts[i+1][0]-(cuts[i][0]+cuts[i+2][0])/2;
      assert(rise>2.5 && rise<5,JSON.stringify({key,rise}));
    }
    assert(Math.abs(cuts[9][0]-(z===1876?496.57:481.45))<.25);
  }
  checks.push('807-000 wings: three raised ribs and a single stop surface per side');
  const rim=await linerHeights(['tripo_part_0','tripo_part_5','tripo_part_6'],[
    [-383,1450],[-377,1800],[381,1447],[394,1800],
  ]);
  const carpetTop=rim.tripo_part_0;
  for (const [i,key] of ['tripo_part_5','tripo_part_6'].entries()) {
    for (const j of [2*i,2*i+1]) {
      const gap=rim[key][j]-carpetTop[j];
      assert(carpetTop[j]>450 && gap>1 && gap<10,JSON.stringify(rim));
    }
  }
  checks.push('807-000 rim: both side covers clear the front and rear carpet corners');
  const deckHeights=await linerHeights(['tripo_part_0','tripo_part_1','tripo_part_5','tripo_part_6'],[
    [-360,1442],[360,1442],[-350,1434],[350,1434],[-564,1180],[-564,1200],[560,1180],[560,1200],
  ]);
  const upperPanelY=deckHeights.tripo_part_1;
  assert.deepEqual(upperPanelY.slice(0,2),[null,null]);
  assert(deckHeights.tripo_part_0.slice(0,2).every(y=>y>570) && upperPanelY.slice(2,4).every(y=>y>560));
  for (const j of [4,5,6,7]) {
    const rail=(j<6?deckHeights.tripo_part_5:deckHeights.tripo_part_6)[j];
    assert(rail>580 && upperPanelY[j]-rail>1 && upperPanelY[j]-rail<12,JSON.stringify(deckHeights));
  }
  checks.push('807-000 deck: clear carpet corners, side channels under both strut shoulders');
  const ventCuts=await linerHeights(['tripo_part_1'],
    [-296.3,292.3].flatMap(x=>Array.from({length:10},(_,i)=>[x,1161+7*i])),
    'vertical');
  for (const [i,levels] of ventCuts.tripo_part_1.entries()) {
    const open=i%2===1;
    assert(levels.length===(open?1:2) && levels[0]<600,JSON.stringify({i,levels}));
    if (!open) assert(levels[1]>615,JSON.stringify({i,levels}));
  }
  checks.push('807-000 grille: all five blades reach each outer rib, slots open to the deflector');
  const gripCuts=await linerHeights(['tripo_part_1'],[[595,1241],[595,1251],[595,1261]],'width');
  for (const section of gripCuts.tripo_part_1) {
    for (const centre of [-407.63,403.63]) {
      const walls=section.filter(x=>Math.abs(x-centre)<30);
      assert(walls.length===2 && Math.abs((walls[0]+walls[1])/2-centre)<.4 &&
        Math.abs(walls[1]-walls[0]-35)<1,JSON.stringify({centre,walls}));
    }
  }
  checks.push('807-000 handholds: two aligned walls per side at three stations beside the crowns');
  const domeCounts=await page.evaluate(()=>{
    const seen=[new Set(),new Set()];
    window.__rt.pickRoot.traverseVisible(m=>{
      if (!m.isMesh || m.userData.assemblyId!=='pm-807-000' || m.name!=='tripo_part_1') return;
      const {position,normal}=m.geometry.attributes,v=m.position.clone();
      for (let i=0;i<position.count;i++) {
        v.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
        if (v.y<660 || Math.abs(v.z-1194)>64 || Math.abs(Math.abs(v.x)-487)>55) continue;
        const side=seen[Number(v.x>0)], key=v.toArray().map(x=>x.toFixed(3)).join(',');
        if (side.has(key) || v.fromBufferAttribute(normal,i).lengthSq()<.99)
          throw Error('807-000 split dome seam or missing normal: '+key);
        side.add(key);
      }
    });
    return seen.map(s=>s.size);
  });
  assert(domeCounts.every(n=>n>48),JSON.stringify(domeCounts));
  checks.push('807-000 upper cover: both crowns share their seam and pole with valid normals');
  const cowlHeights=await linerHeights(['tripo_part_1','tripo_part_2'],[
    [0,1030],[0,1046],[115,1090],[112,1122],[165,1040],[-130,1039],[-520,945],[520,945],
  ]);
  const {tripo_part_1:deckEdge,tripo_part_2:cowlEdge}=cowlHeights;
  assert(deckEdge[0]===null && cowlEdge[0]>690);
  for (let j=1;j<deckEdge.length;j++) {
    const gap=deckEdge[j]-cowlEdge[j];
    assert(cowlEdge[j]>640 && gap>1 && gap<13,JSON.stringify(cowlHeights));
  }
  checks.push('807-000 cowl: cover clears the scuttle return, pivot shoulder and both sides');
  const sealant=await linerHeights(['tripo_part_7'],[
    [-326,1435],[-350,1445],[-326,1469],[-351,1500],[-397,1560],[-380,1664],[-290,1500],
  ]);
  const [tongue,beside,rootY,high,mid,low,shoulder]=sealant.tripo_part_7;
  assert(tongue>440 && tongue<450 && beside===null && rootY>515);
  assert(high>mid && mid>low && low>480 && shoulder>490,JSON.stringify(sealant));
  checks.push('807-000 sealant: locating tongue fits bulkhead, rounded shoulder and descending roof');
  const bulkheadCuts=await linerHeights(['tripo_part_0'],[
    [0,394],[-190,420],[190,420],[7,495],[-33,496],[44,496],[-197,546],[197,546],[-324,449],[336,449],
  ],'depth');
  const wallSections=bulkheadCuts.tripo_part_0;
  assert(wallSections.slice(0,8).every(h=>h.length===1 && h[0]>1440 && h[0]<1490),JSON.stringify(wallSections));
  assert(wallSections[3][0]<1479 && wallSections[4][0]>1480 && wallSections[5][0]>1480);
  for (const h of wallSections.slice(8)) assert(h.length===3 && h[1]>1840 && h[2]-h[1]>1 && h[2]<1847);
  checks.push('807-000 bulkhead: one carpet skin around the recess, lamp and seal; two distinct shoulder returns');
  const installedRear=await installedBounds('pm-807-005');
  [
    [-550,315,-2069,617,807,-1249],[225,551,-1444,428,770,-1245],
    [-165,467,-2115,204,650,-1979],[-518,698,-1482,-153,819,-1279],
    [-201,666,-1397,202,762,-1222],[214,701,-1482,498,815,-1269],
    [-428,548,-1476,-206,768,-1254],[420,362,-1646,601,751,-1348],
    [-652,407,-1651,-409,719,-1346],
  ].forEach((box,i)=>{
    const ref='tripo_part_'+i;
    assert(box.every((x,j)=>Math.abs(installedRear[ref][j]-x)<1),ref+': '+installedRear[ref]);
  });
  checks.push('807-005: nine individual original rear trim envelopes, both sides in installed vehicle mm');
  const supportCuts=await linerHeights(['tripo_part_0','tripo_part_4'],[
    [-15,-1379],[15,-1379],[41,-1379],[-177,-1338],[140,-1329],[183,-1321],
  ],'vertical','pm-807-005');
  for (const [i,bracket] of supportCuts.tripo_part_4.entries()) {
    const carpet=supportCuts.tripo_part_0[i];
    const gap=i<3 ? bracket[0]-carpet.filter(y=>y>665 && y<700).at(-1) : carpet[0]-bracket.at(-1);
    assert(gap>.35 && gap<2,JSON.stringify({i,bracket,carpet,gap}));
  }
  checks.push('807-005 support: lower lip clears the lamp recess and both ends seat beneath the carpet');
  const sideCuts=await linerHeights(['tripo_part_0','tripo_part_7','tripo_part_8'],[
    [696,-1453],[698,-1452],[700,-1451],[680,-1464],[686,-1456],[686,-1452],
    [566,-1642],[568,-1644],[570,-1641],
  ],'width','pm-807-005');
  for (const [i,carpet] of sideCuts.tripo_part_0.entries()) {
    const gap=i<3 ? sideCuts.tripo_part_7[i][0]-carpet.at(-1) : carpet[0]-sideCuts.tripo_part_8[i].at(-1);
    assert(gap>.5 && gap<6,JSON.stringify({i,sideCuts}));
  }
  checks.push('807-005 sides: both shoulders and right foot behind carpet, original service openings');
  const frameEnds=await linerHeights(['tripo_part_0','tripo_part_1','tripo_part_6'],[
    [232,-1378],[229,-1372],[234,-1375],[-219,-1411],[-217,-1410],[-216,-1409],
  ],'vertical','pm-807-005');
  for (const [i,carpet] of frameEnds.tripo_part_0.entries()) {
    const gap=carpet.at(-2)-(i<3 ? frameEnds.tripo_part_1 : frameEnds.tripo_part_6)[i].at(-1);
    assert(gap>.5 && gap<5,JSON.stringify({i,frameEnds}));
  }
  const frameFoot=await linerHeights(['tripo_part_0','tripo_part_6'],[
    [-359,565],[-357,563],[-364,573],
  ],'depth','pm-807-005');
  for (const [i,carpet] of frameFoot.tripo_part_0.entries()) {
    const gap=frameFoot.tripo_part_6[i][0]-carpet.at(-1);
    assert(gap>.5 && gap<4,JSON.stringify({i,frameFoot}));
  }
  checks.push('807-005 frame: shoulders and RH foot behind the carpet');
  const lips=await linerHeights(['tripo_part_0','tripo_part_5','tripo_part_3'],[
    [240,-1365],[233,-1350],[230,-1330],[229,-1315],
    [-203,-1385],[-189,-1370],[-177,-1355],[-172,-1330],[-175,-1320],
  ],'vertical','pm-807-005');
  for (const [i,carpet] of lips.tripo_part_0.entries()) {
    const lid=(i<4 ? lips.tripo_part_5 : lips.tripo_part_3)[i];
    const gap=lid[0]-carpet.at(-1);
    assert(gap>.25 && gap<2.5,JSON.stringify({i,lid,carpet,gap}));
  }
  checks.push('807-005 inboard lips: both service covers follow the carpet ledges');
  const lockSlot=await linerHeights(['tripo_part_2'],[
    [20,-2075],[16,-2071],[24,-2071],[16,-2062],[24,-2062],[16,-2052],[24,-2052],[20,-2048],
    [13,-2062],[27,-2062],[20,-2045],[20,-2029],
  ],'vertical','pm-807-005');
  const throat=lockSlot.tripo_part_2.map(row=>row.filter(y=>y>610));
  assert(throat.slice(0,8).every(row=>!row.length),JSON.stringify(throat));
  assert(throat.slice(8).every(row=>row.length===2 && row[0]>628 && row[1]>640));
  assert(Math.abs(throat[8][1]-throat[9][1])<.1 && throat[11][1]>649);
  checks.push('807-005 lock: continuous rounded slot, both lips and raised entry');
  const serviceFits=await page.evaluate(()=>{
    const seen=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if (!m.isMesh || m.userData.assemblyId!=='pm-807-005') return;
      const part=Number(m.name.slice(11)), p=m.geometry.attributes.position, v=m.position.clone();
      for (const [lid,frame,cx,cz] of [[3,6,-289.5,-1358],[5,1,320,-1345]]) {
        if (![0,frame,lid].includes(part)) continue;
        const ring=Array(12).fill(Infinity);let clear=Infinity;
        for (let i=0;i<p.count;i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
          const x=v.x-cx, z=(v.z-cz+.3*(v.y-755))/Math.hypot(1,.3);
          const h=(v.y-755-.3*(v.z-cz))/Math.hypot(1,.3);
          if (part===frame) clear=Math.min(clear,Math.hypot(x,z));
          if (h<-60 || h>40) continue;
          const j=Math.floor((Math.atan2(z,x)*6/Math.PI+12)%12);
          ring[j]=Math.min(ring[j],Math.hypot(x,z));
        }
        if (clear<28) throw new Error("off-centre service access "+part);
        seen.push([lid,part,Math.min(...ring),part===lid?Math.max(...ring):null]);
      }
    });
    return seen;
  });
  assert.equal(serviceFits.length,6);
  for (const [lid,part,min,max] of serviceFits)
    assert(part===lid ? min>37.8 && max<39.2 : min>40, JSON.stringify({lid,part,min,max}));
  checks.push('807-005 service covers: both inclined bores, carpet and frame clearances');
  const folds=await page.evaluate(()=>{
    const checked=[];
    window.__rt.pickRoot.traverseVisible(m=>{
      if (!m.isMesh || m.userData.assemblyId!=='pm-807-005') return;
      const part=Number(m.name.slice(11)), g=m.geometry, ix=g.index.array;
      const sites=[
        [0,519,422,-1953],[0,125,797,-1302],[5,346,738,-1371],
        [6,-235,704,-1325],[6,-323,561,-1441],[8,-607,590,-1565],
      ].filter(([id])=>id===part);
      if (!sites.length) return;
      const points=Array.from({length:g.attributes.position.count},(_,i)=>
        m.position.clone().fromBufferAttribute(g.attributes.position,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
      const vec=()=>m.position.clone(), e=vec(), f=vec(), v=vec(), s=vec(), h=vec(), u=vec();
      function intersects(face,[a,b,c]) {
        e.subVectors(b,a); f.subVectors(c,a);
        return face.some((p,i)=>{
          v.subVectors(face[(i+1)%3],p); s.subVectors(p,a);
          h.crossVectors(v,f); u.crossVectors(s,e);
          const det=e.dot(h);
          if (Math.abs(det)<1e-9) return false;
          const x=h.dot(s)/det, y=u.dot(v)/det, t=u.dot(f)/det;
          return x>=0 && y>=0 && x+y<=1 && t>0 && t<1;
        });
      }
      for (const [,x,y,z] of sites) {
        const faces=[], centre=vec().set(x,y,z);
        for (let j=0;j<ix.length;j+=3) {
          const tri=[points[ix[j]],points[ix[j+1]],points[ix[j+2]]];
          if (tri.some(v=>v.distanceToSquared(centre)<18*18)) faces.push(tri);
        }
        if (faces.length<4) throw new Error('missing rear return '+part);
        for (const [i,a] of faces.entries()) for (let j=0;j<i;j++) {
          const b=faces[j];
          if (a.some(p=>b.some(q=>p.distanceToSquared(q)<1e-6))) continue;
          if (intersects(a,b) || intersects(b,a)) throw new Error('rear trim self-intersection '+[part,x,y,z]);
        }
        checked.push(part);
      }
    });
    return checked;
  });
  assert.deepEqual(folds.sort(),[0,0,5,6,6,8]);
  checks.push('807-005 returns: carpet, cover, frame foot and side support free of local self-intersections');
  const frontTrim=await page.locator('[data-model-key="asm:pm-807-000"]');
  await frontTrim.click();
  for (const {ref} of frunk) {
    const control=page.locator('[data-model-key="mesh:pm-807-000:'+ref+'"]');
    await control.click({timeout:4000});
    await page.waitForFunction(name=>{
      const hits=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if (m.isMesh && m.userData.assemblyId==='pm-807-000' &&
          [m.material].flat().some(t=>t.emissiveIntensity>0 && t.emissive?.getHex()===0xb45028)) hits.push(m.name);
      });
      return hits.length===1 && hits[0]===name;
    },ref,{timeout:3500});
  }
  checks.push('807-000: ten liners, three retainers, LH tool cover and front lamp independently highlighted');
  const luggageRows = id => page.locator('[data-model-key^="mesh:pm-807-'+id+':"]').allInnerTexts();
  const trunkRow = (id,i) => page.locator('[data-model-key="mesh:pm-807-'+id+':tripo_part_'+i+'"]');
  const checkTrunk = async (id,i,num) => assert((await trunkRow(id,i).innerText()).includes(num),num);
  await checkTrunk('000',0,'981.551.045.00 A31');
  await checkTrunk('000',4,'991.555.575.03 1E0');
  await checkTrunk('000',8,'991.555.765.02 1E0');
  assert.equal((await luggageRows('000')).length,15);
  for (const [i,sku] of ['991.551.802.00 1E0','991.551.801.00 1E0','997.551.741.00'].entries()) {
    const ref=fixtures[i];
    const row=page.locator('[data-model-key="mesh:pm-807-000:'+ref+'"]');
    assert((await row.innerText()).includes(sku));
    const [x,y,z,X,Y,Z]=installedFront[ref];
    assert(y>470 && Y<545 && Math.abs(z-1453)<1 && Z>1490 && Z<1610);
    assert(i===0 ? X<0 : x>0);
    if (i===2) assert(Z-z>130 && x>installedFront[fixtures[1]][3]);
  }
  checks.push('807-000 fittings: PET 11 right / 12 left, 13 first aid on bulkhead');
  const fittingRow=ref=>page.locator('[data-model-key="mesh:pm-807-000:'+ref+'"]');
  assert((await fittingRow('trim807_tool').innerText()).includes('991.551.421.05 1E0'));
  const [toolBoxx,toolBoxy,toolBoxz,toolBoxX,toolBoxY,toolBoxZ]=installedFront.trim807_tool;
  assert(toolBoxx>300 && toolBoxX<420 && toolBoxy>370 && toolBoxY<520 && toolBoxz>1480 && toolBoxZ>1710);
  const [frunkLampx,frunkLampy,frunkLampz,frunkLampX,frunkLampY,frunkLampZ]=installedFront.lamp903_front;
  assert(Math.abs((frunkLampx+frunkLampX)/2-6.8)<.5 && Math.abs((frunkLampy+frunkLampY)/2-496.6)<.5 && frunkLampz>1480 && frunkLampZ<1488);
  const verifyFrontLamp=async led=>{
    const names=['lamp903_front','lamp903_led'];
    await page.waitForFunction(([refs,active])=>refs.every((name,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(name);
      return m && m.visible===(i===active) && !!m.userData.pickIgnore===(i!==active) && m.material.map;
    }),[names,+led],{timeout:4500});
    assert((await fittingRow(names[+led]).innerText({timeout:4000})).includes(led?'991.632.137.00':'991.632.020.00'));
    assert.equal(await fittingRow(names[+!led]).count(),0);
  };
  await verifyFrontLamp(false);
  const rearTrimTab=page.locator('[data-model-key="asm:pm-807-005"]');
  await rearTrimTab.click();
  assert.equal((await luggageRows('005')).length,10);
  const verifyRearLamp=async led=>{
    const names=['lamp903_rear','lamp903_rear_led'];
    await page.waitForFunction(([refs,active])=>refs.every((name,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(name);
      return m && m.userData.assemblyId==='pm-807-005' && m.visible===(i===active)
        && !!m.userData.pickIgnore===(i!==active) && !!m.material.map;
    }),[names,+led],{timeout:4500});
    const rearRow=ref=>page.locator('[data-model-key="mesh:pm-807-005:'+ref+'"]');
    const row=rearRow(names[+led]);
    assert((await row.innerText({timeout:4000})).includes(led?'991.632.137.00':'991.632.020.00'));
    assert.equal(await rearRow(names[+!led]).count(),0);
    await row.click();
    await page.waitForFunction(name=>{
      const picked=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if (m.isMesh && ['pm-807-000','pm-807-005'].includes(m.userData.assemblyId) &&
            [m.material].flat().some(t=>t.emissiveIntensity>0 && t.emissive?.getHex()===0xb45028)) picked.push(m.name);
      });
      return picked.length===1 && picked[0]===name;
    },names[+led],{timeout:4000});
  };
  const rearBounds=installedRear.lamp903_rear;
  assert(rearBounds[0]>-26 && rearBounds[3]<53 && rearBounds[3]-rearBounds[0]>72);
  assert(rearBounds[1]>650 && rearBounds[4]<665 && rearBounds[2]>-1422 && rearBounds[5]<-1396);
  await verifyRearLamp(false);
  await checkTrunk('005',0,'981.551.053.00 A31');
  await checkTrunk('005',3,'981.551.382.00 1E0');
  await checkTrunk('005',5,'981.551.381.00 1E0');
  await rearTrimTab.click();
  checks.push('807-000/005: Boxster liners, separate compressor carrier and lid, service covers');
  await choice(null,'553');
  const releaseRefs=['trim807_17','trim807_19','trim807_20'];
  const verifyRelease=async enabled=>page.waitForFunction(([names,on])=>{
    const root=window.__rt.pickRoot;
    return names.every(n=>{
      const m=root.getObjectByName(n);
      return m && m.visible===on && !!m.userData.pickIgnore!==on;
    });
  },[releaseRefs,enabled],{timeout:4500});
  await verifyRelease(true);
  await frontTrim.click();
  for(const [i,sku] of ['991.551.828.00','991.551.424.00 1E0','997.504.087.00'].entries()){
    const row=page.locator('[data-model-key="mesh:pm-807-000:'+releaseRefs[i]+'"]');
    assert((await row.innerText({timeout:4000})).includes(sku));
  }
  await removeCode('553');
  await verifyRelease(false);
  await frontTrim.click();
  assert.equal((await luggageRows('000')).length,15);
  await frontTrim.click();
  checks.push('807-000 553: bracket, cover and handle leave both picker and visible scene on removal');
  await choice(null,'630');
  await frontTrim.click();
  await verifyFrontLamp(true);
  await rearTrimTab.click();
  await verifyRearLamp(true);
  await removeCode('630');
  await frontTrim.click();
  await verifyFrontLamp(false);
  await frontTrim.click();
  checks.push('807-000 / 903-004: LH tool cover, 630 swaps front lamp, picker and OEM both ways');
  await rearTrimTab.click();
  await verifyRearLamp(false);
  await rearTrimTab.click();
  checks.push('807-005 / 903-004: rear pocket, separate front/rear highlights and reversible 630');
  assert.equal(liner.parts.filter(p=>p.id==='pm-807-005').length,10);
  assert(liner.parts.every(p=>p.n>=4));
  assert.equal(liner.keys.length,50);
  for(const key of hingeRefs)assert(!liner.keys.includes('mesh:'+key));
  for(const [i,key] of sillKeys.entries()){
    const row=page.locator('[data-model-key="mesh:'+key+'"]');
    assert((await row.innerText()).includes(['991.555.019.041E0','991.555.122.041E0','991.613.105.01A05','991.555.613.00'][i]));
    await row.click();await page.waitForFunction(([keys,selected])=>keys.every(([n,target])=>{
      const m=window.__rt.pickRoot.getObjectByName(n);
      return m?.visible && !m.userData.pickIgnore && !m.userData.door981 &&
        [m.material].flat().every(a=>(a.emissive.getHex()===0xb45028)===(target===selected));
    }),[[...sillKeys.map(n=>[n,n]),...fixedSill.map((id,j)=>[sillBase+id,sillKeys[j?2:0]])],key],{timeout:4500});
    await row.click();
  }
  checks.push('807-015 #7-10 fixed inner sills, passenger insert and grouped 903-005 #16 switches');
  const grainKeys=[sillKeys[0],sillBase+'012__01',sillKeys[1],sillKeys[3]];
  const stockMaps=await page.evaluate(keys=>keys.map(key=>{
    const m=window.__rt.pickRoot.getObjectByName(key);
    return [m.material].flat()[0].normalMap?.uuid||null;
  }),grainKeys);
  const checkSill=async leather=>{
    const row=page.locator('[data-model-key="mesh:'+sillKeys[0]+'"]');
    assert((await row.innerText()).includes(leather?'991.555.985.00A11':'991.555.019.041E0'));
    await page.waitForFunction(([keys,on,maps])=>{
      const [left,right,buttons,rubber,mid]=keys.map(k=>window.__rt.pickRoot.getObjectByName(k));
      const mat=m=>[m.material].flat()[0];
      return right.geometry.index.count>2520 && rubber.geometry.index.count<6000 &&
        [left,mid,right,rubber].every((m,i)=>{
          const id=mat(m).normalMap?.uuid||null;
          return on && i<2 ? id && id!==maps[i] : id===maps[i];
        }) && [left,mid].every(m=>Math.abs(mat(m).roughness-(on ? .54 : .58))<.01) &&
        mat(right).color.getHex()===0x1a1a1c && mat(rubber).roughness>.8 && buttons.visible;
    },[[...sillKeys,sillBase+'012__01'],leather,stockMaps],{timeout:4500});
  };
  await choice(null,'XTG');await checkSill(true);
  await removeCode('XTG');await checkSill(false);
  checks.push('807-015 recessed tray and XTG: left leather, right 1E0, rubber and switches independent');
  const checkEntry=async(code,suffix)=>{
    for(const side of ['L','R']){
      const ref='Cabin__liner__981__doorSill__'+side;
      const group=code?(side==='L'?'981':'982'):(side==='L'?'467':'468');
      const row=page.locator('[data-model-key="mesh:'+ref+'"]');
      assert((await row.innerText()).includes('981.504.'+group+'.'+suffix+'1E0'));
      await page.waitForFunction(([ref,key])=>{
        const m=window.__rt.pickRoot.getObjectByName(ref);
        return m.visible && !m.userData.door981 && !m.userData.pickIgnore &&
          [m.material].flat()[0].map?.name===key;
      },[ref,'guard:'+(code||'standard')+':Boxster S'],{timeout:4000});
    }
  };
  await checkEntry(null,'06');
  await choice(null,'X70');await checkEntry('X70','20');
  await choice('X70','XXD');await checkEntry('XXD','07');
  await removeCode('XXD');await checkEntry(null,'06');
  checks.push('801-090 entry guards: both fixed 009 sides, X70, XXD and standard restored');
  const foldedKey = 'Cabin__liner__718__GEO_Chassis_SUB5';
  const foldedRow = page.locator('[data-model-key="mesh:'+foldedKey+'"]');
  assert.match(await foldedRow.innerText(),/981\.561\.015\.00A27\s+活动顶篷盖 · 黑色$/);
  await foldedRow.click();
  const foldedDetail = await foldedRow.locator('..').locator('.parts-browser-part-expand').innerText();
  assert.match(foldedDetail,/981\.561\.015\.00A27[\s\S]*811-000 · 1/);
  assert.doesNotMatch(foldedDetail,/装配套件|G25|L25|R25|981\.561\.025/);
  checks.push('811-000 folded cover: default A27, position 1, separate from raised headliner and fitting kit');
  const carpetKey = 'Cabin__liner__718__GEO_INT_PLASTIC_BLACK_SUB0_Part_277';
  const carpetRow = page.locator('[data-model-key="mesh:'+carpetKey+'"]');
  await carpetRow.click();
  const panelTopology = key => page.evaluate(key => {
    const geometry = window.__rt.pickRoot.getObjectByName(key).geometry;
    const {position, normal} = geometry.attributes, index = geometry.index.array;
    const ids = [], corners = new Map(), edges = new Set();
    for (let i = 0; i < position.count; i++) {
      const point = [position.getX(i), position.getY(i), position.getZ(i)].map(x => x.toFixed(6)).join(',');
      if (!corners.has(point)) corners.set(point, corners.size);
      ids.push(corners.get(point));
      if (!(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) >= .99)) throw Error('807-025 invalid normal');
    }
    for (let i = 0; i < index.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = ids[index[i+j]], b = ids[index[i+(j+1)%3]];
        edges.add(a * position.count + b);
      }
    }
    let boundary = 0;
    for (const edge of edges) {
      const a = Math.floor(edge / position.count), b = edge % position.count;
      if (!edges.has(b * position.count + a)) boundary++;
    }
    return {unused: position.count - new Set(index).size, repeatedEdges: index.length - edges.size, boundary};
  }, key);
  const checkLinerTopology = async (key, boundary) => {
    assert.deepEqual(await panelTopology(key), {unused: 0, repeatedEdges: 0, boundary}, key);
  };
  await checkLinerTopology(carpetKey, 412);
  await checkLinerTopology(wallKey, 416);
  for (const key of backGrilles) await checkLinerTopology(key, 150);
  const rearJoint = await page.evaluate(([wall, carpet]) => {
    const sample = key => {
      const mesh = window.__rt.pickRoot.getObjectByName(key);
      const pos = mesh.geometry.attributes.position, point = mesh.position.clone();
      const heights = [[], [], []], returns = [[], []];
      for (let i = 0; i < pos.count; i++) {
        const {x, y, z} = point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
        const ax = Math.abs(x);
        if (Math.abs(z + 644) < (key === wall ? 1 : 6) && y > 760) {
          if (ax < 45) heights[0].push(y);
          if (ax > 260 && ax < 380) heights[x < 0 ? 1 : 2].push(y);
        }
        if (ax > 240 && ax < 410 && y < 753 && y > 710) returns[x < 0 ? 0 : 1].push(z);
      }
      return {heights, returns};
    };
    const a = sample(wall), b = sample(carpet);
    return {
      gaps: a.heights.map((h,i) => Math.min(...h) - Math.max(...b.heights[i])),
      folds: b.returns.map(z => Math.max(...z))
    };
  }, [wallKey, carpetKey]);
  assert(rearJoint.gaps.every(gap => gap > 1 && gap < 3));
  assert(rearJoint.folds.every(z => z > -614 && z < -606));
  checks.push('807-025 carpet joint: under centre and shoulders, clear of both speaker recesses');
  const shoulderDepth = await page.evaluate(([wall, hoop]) => {
    const edge = (key, side) => {
      const mesh = window.__rt.pickRoot.getObjectByName(key);
      const pos = mesh.geometry.attributes.position, point = mesh.position.clone();
      const depths = [];
      for (let i = 0; i < pos.count; i++) {
        const {x, y, z} = point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
        if (side*x >= 335 && side*x < 465 && (key === wall ? y >= 804 : y <= 806)) depths.push(z);
      }
      return depths;
    };
    return [-1, 1].map(side => Math.min(...edge(hoop, side)) - Math.max(...edge(wall, side)));
  }, [wallKey, barRefs[0]]);
  assert(shoulderDepth.every(d => d > 0 && d < 2));
  checks.push('807-030 hoop seam: both rear wall shoulders tuck under the front trim');
  const lowerCorners = await page.evaluate(key => {
    const mesh = window.__rt.pickRoot.getObjectByName(key);
    const {index, attributes: {position}} = mesh.geometry;
    const points = Array.from({length: position.count}, (_, i) =>
      mesh.position.clone().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
    return [-478, 478].map(x => {
      const side = (a, b) => (b.x - a.x) * (810 - a.y) - (b.y - a.y) * (x - a.x);
      for (let i = 0; i < index.count; i += 3) {
        const a = points[index.getX(i)], b = points[index.getX(i+1)], c = points[index.getX(i+2)];
        if (Math.max(Math.abs(a.z+610), Math.abs(b.z+610), Math.abs(c.z+610)) > 10) continue;
        if (side(a,b) > 0 && side(b,c) > 0 && side(c,a) > 0) return true;
      }
      return false;
    });
  }, barRefs[0]);
  assert.deepEqual(lowerCorners, [true, true]);
  checks.push('807-030 front hoop: both lower corners covered by front-facing triangles');
  const hoopOpenings = await page.evaluate(key => {
    const mesh = window.__rt.pickRoot.getObjectByName(key);
    const {index,attributes:{position}} = mesh.geometry;
    const points = Array.from({length:position.count},(_,i)=>
      mesh.position.clone().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
    const ids = new Map();
    const welded = points.map((p,i)=>{
      const k=p.toArray().join(',');
      if(!ids.has(k)) ids.set(k,i);
      return ids.get(k);
    });
    return [-1,1].map(sign=>{
      const rim=p=>sign*p.x>245 && sign*p.x<430 && p.y>870 && p.y<1040 && p.z>-656 && p.z< -615;
      const edges=new Map();
      let blocked=false;
      for(let i=0;i<index.count;i+=3){
        const tri=[0,1,2].map(j=>welded[index.getX(i+j)]);
        const turns=tri.map((a,j)=>{
          const b=tri[(j+1)%3], p=points[a], q=points[b];
          if(rim(p) && rim(q)){
            const edge=Math.min(a,b)*points.length+Math.max(a,b);
            edges.set(edge,(edges.get(edge)||0)+1);
          }
          return (q.x-p.x)*(950-p.y)-(q.y-p.y)*(sign*330-p.x);
        });
        if(turns.every(v=>v>=0)||turns.every(v=>v<=0)) blocked=true;
      }
      return !blocked && edges.size>80 && Array.from(edges.values()).every(count=>count===2);
    });
  },barRefs[0]);
  assert.deepEqual(hoopOpenings,[true,true]);
  checks.push('807-030 apertures: paired lips continuously joined, both centres remain open');
  const hoopCrossings = await page.evaluate(key => {
    const mesh = window.__rt.pickRoot.getObjectByName(key);
    const {index, attributes: {position}} = mesh.geometry;
    const points = Array.from({length: position.count}, (_, i) =>
      mesh.position.clone().fromBufferAttribute(position, i).multiplyScalar(1000));
    const faces = [];
    for (let i = 0; i < index.count; i += 3) {
      const tri = [0,1,2].map(j => points[index.getX(i+j)]);
      const [a,b,c] = tri, lo = a.clone().min(b).min(c), hi = a.clone().max(b).max(c);
      if (lo.x > 250 || hi.x < -250 || hi.y < -55) continue;
      faces.push({tri, lo, hi, normal: b.clone().sub(a).cross(c.clone().sub(a)).normalize()});
    }
    const edge = mesh.position.clone(), delta = edge.clone(), hit = edge.clone();
    let count = 0;
    for (const {tri, lo, hi, normal} of faces) for (const other of faces) {
      if (other.tri === tri || ['x','y','z'].some(k => other.lo[k] > hi[k] || other.hi[k] < lo[k])) continue;
      const dist = other.tri.map(v => normal.dot(delta.subVectors(v,tri[0])));
      for (let j=0; j<3; j++) {
        const k = (j+1)%3;
        if (dist[j]*dist[k] >= 0 || Math.min(Math.abs(dist[j]),Math.abs(dist[k])) < 1e-5) continue;
        hit.copy(other.tri[j]).lerp(other.tri[k], dist[j]/(dist[j]-dist[k]));
        if (tri.every((v,i) => edge.subVectors(tri[(i+1)%3],v).cross(delta.subVectors(hit,v)).dot(normal) > 1e-6)) count++;
      }
    }
    return {count, sampled: faces.length};
  }, barRefs[0]);
  assert(hoopCrossings.sampled > 100);
  assert.equal(hoopCrossings.count, 0);
  checks.push('807-030 thin returns: no edge crosses the inner hoop skin');
  const sideSeams = await page.evaluate(keys => keys.map(key => {
    const mesh = window.__rt.pickRoot.getObjectByName(key);
    const {index, attributes: {position}} = mesh.geometry;
    const pts = Array.from({length: position.count}, (_,i) =>
      mesh.position.clone().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
    const sections = [[860,-659],[885,-663],[930,-658],[1010,-646],[1045,-640]];
    return sections.flatMap(([y,z]) => {
      const outer = [-Infinity,-Infinity];
      for(let i=0;i<index.count;i+=3) {
        const a=pts[index.getX(i)], b=pts[index.getX(i+1)], c=pts[index.getX(i+2)];
        if(y<Math.min(a.y,b.y,c.y) || y>Math.max(a.y,b.y,c.y)) continue;
        const det=(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y);
        if(Math.abs(det)<1e-8) continue;
        const u=((y-a.y)*(c.z-a.z)-(z-a.z)*(c.y-a.y))/det;
        const v=((z-a.z)*(b.y-a.y)-(y-a.y)*(b.z-a.z))/det;
        if(u<0 || v<0 || u+v>1) continue;
        const x=a.x+u*(b.x-a.x)+v*(c.x-a.x);
        outer[0]=Math.max(outer[0],x);
        outer[1]=Math.max(outer[1],-x);
      }
      return outer;
    });
  }), barRefs.slice(0,2));
  const [frontSeam, rearSeam] = sideSeams;
  assert(frontSeam.every((x,i) => x>400 && rearSeam[i]>x && rearSeam[i]-x<11), JSON.stringify(sideSeams));
  checks.push('807-030 side returns: rear trim covers both front flanges at five heights');
  const rearLip = await page.evaluate(keys => keys.map(key => {
    const mesh = window.__rt.pickRoot.getObjectByName(key);
    const pos = mesh.geometry.attributes.position;
    const step = mesh.position.clone(), end = step.clone();
    for (let i = pos.count - 151; i < pos.count; i++) {
      step.fromBufferAttribute(pos, i - 151).applyMatrix4(mesh.matrixWorld);
      end.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      step.sub(end);
      if (Math.hypot(step.x, step.y) > 1e-6 || Math.abs(step.z - .0021) > 1e-6) return false;
    }
    return true;
  }), backGrilles);
  assert.deepEqual(rearLip, [true, true]);
  checks.push('807-025 speaker lips: both inner returns enter the opening without a diagonal across the panel');
  checks.push('807-025 wall mesh: matching side returns, twin apertures and oriented speaker rims');
  checks.push('807-025 slot mesh: referenced vertices, valid normals and consistent winding across folds');
  const carpetDetail = await carpetRow.locator('..').locator('.parts-browser-part-expand').innerText();
  assert.match(carpetDetail,/OEM 981\.551\.039\.00 A31 · 发动机舱地毯内衬 · 黑色[\s\S]*807-025 · 1/);
  await page.waitForFunction(key=>!window.__rt.pickRoot.getObjectByName(key)?.visible,foldedKey);
  assert(await page.evaluate(key=>{
    const m=window.__rt.pickRoot.getObjectByName(key),p=m.geometry.attributes.position,v=m.position.clone();
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<p.count;i++){
      const x=v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).x;
      lo=Math.min(lo,x);hi=Math.max(hi,x);
    }
    return m.visible && lo<-.60 && hi>.60 && [m.material].flat().some(a=>a.userData.garageInteriorSurface?.finish==='carpet');
  },carpetKey));
  await carpetRow.click();
  checks.push('807-025 #1: full-width engine carpet, 981.551.039.00 A31, folded top cleared');
  checks.push("Liner filter: 48 cabin trims (GPS pair, two rear grilles, net and footrest grouped, accelerator side pad, both upper A pillars, 060 removed, 055 retained, indicator in 903-006), 10 front and 9 rear luggage parts, indexed and finite");

  const floorMat='Cabin__dashboard__cabinFloor__interior_055__01';
  const dashboardPiece='Cabin__dashboard__dashboard__interior_055__01';
  const consolePiece='Cabin__console__centerConsole__hazardLockButtons__assembly';
  const zoneRow=ref=>page.locator('[data-model-key="mesh:'+ref+'"]');
  const sourcePart=id=>'Cabin__dashboard__Source__hq_body_116_T__part_'+id;
  const seatRefs=[sillBase+'009__01__part_033',passBase+'beltCover__01',sourcePart('048'),sourcePart('049'),
    ...seatStraps];
  const matRefs=['Cabin__console__centerConsole__interior_055__01',
    ...['066','067','068','070','117','118','119','120'].map(sourcePart)];
  const upperPillars=['03','04'].map(id=>dashPanel+'079__part_'+id);
  const checkGroup=async inConsole=>{
    const linerRefs=['Cabin__dashboard__cabinFloor__interior_064__corrected',...upperPillars,...matRefs,floorMat,...['045','089','050','051'].map(id=>'Cabin__dashboard__cabinFloor__interior_'+id+'__01'),
      'Cabin__dashboard__dashboard__interior_092__01__part_002',
      ...['024','029'].map(id=>'Cabin__dashboard__Source__hq_body_116_T__part_'+id)];
    const parts=[...linerRefs,dashboardPiece,consolePiece,'Cabin__dashboard__pedalAssembly__interior_078__01',
      'Cabin__dashboard__cabinFloor__interior_092__01',...seatRefs];
    const want=parts.map((key,i)=>!seatRefs.includes(key) && (i<linerRefs.length?!inConsole:inConsole));
    for(const [i,key] of parts.entries()) assert.equal(await zoneRow(key).count(),Number(want[i] && !floorChildren.includes(key)),key);
    assert.deepEqual(await page.evaluate(keys=>keys.map(k=>{
      const m=window.__rt.pickRoot.getObjectByName(k);
      return !!(m.visible && m.userData.zoneFocus && !m.userData.pickIgnore);
    }),parts),want);
  };
  assert.equal(await page.getByRole('button',{name:'仪表板',exact:true}).count(),0);
  await checkGroup(false);
  const coverId='Cabin__liner__981__windCover__C';
  const checkWind=async (mode)=>{
    const nums=mode==='spy'?['621.061E0','730.03','650.031E0']:
      mode==='on'?['621.041E0','730.02','650.031E0','583.02','584.02']:[];
    await page.waitForFunction(([sets,nums,strip])=>{
      const row=k=>document.querySelector('[data-model-key="mesh:'+k+'"]');
      const active=(ref,shown)=>{
        const m=window.__rt.pickRoot.getObjectByName(ref);
        return m && m.visible===shown && !!m.userData.pickIgnore!==shown;
      };
      return active(strip,!nums.length) && (nums.length?!row(strip):row(strip)?.textContent.includes('981.555.751.021E0')) &&
        sets.every(([root,...rest],i)=>active(root,i<nums.length) &&
          (nums[i]?row(root)?.textContent.includes('981.561.'+nums[i]):!row(root)) &&
          rest.every(k=>!row(k)&&active(k,i<nums.length)));
    },[windParts,nums,coverId],{timeout:5000});
  };
  await checkWind('on');await removeCode('551');await checkWind('off');
  const channelClearance = await page.evaluate(keys => {
    const heights = keys.map((key,part) => {
      const mesh=window.__rt.pickRoot.getObjectByName(key);
      const {index,attributes:{position}}=mesh.geometry;
      const points=Array.from({length:position.count},(_,i)=>
        mesh.position.clone().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
      return [-150,-100,-50,0,50,100,150].map(x=>{
        const levels=[];
        for(let i=0;i<index.count;i+=3){
          const a=points[index.getX(i)], b=points[index.getX(i+1)], c=points[index.getX(i+2)];
          const det=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
          if(Math.abs(det)<1e-8) continue;
          const u=((x-a.x)*(c.z-a.z)-(-682-a.z)*(c.x-a.x))/det;
          const v=((-682-a.z)*(b.x-a.x)-(x-a.x)*(b.z-a.z))/det;
          if(u>=0 && v>=0 && u+v<=1) levels.push(a.y+u*(b.y-a.y)+v*(c.y-a.y));
        }
        return part ? Math.min(...levels) : Math.max(...levels);
      });
    });
    return heights[1].map((y,i)=>y-heights[0][i]);
  }, [barRefs[0],coverId]);
  assert(channelClearance.every(gap=>gap>.5 && gap<2), JSON.stringify(channelClearance));
  checks.push('807-030 centre seat: blanking strip clears front trim across the channel');
  await choice(null,'551');await checkWind('on');
  const screenFit = await page.evaluate(keys => {
    const [rear,...sides]=keys.map(key=>{
      const mesh=window.__rt.pickRoot.getObjectByName(key);
      const pos=mesh.geometry.attributes.position;
      return Array.from({length:pos.count},(_,i)=>
        mesh.position.clone().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
    });
    return sides.map(points=>({
      joined:points.filter(p=>rear.some(r=>p.distanceToSquared(r)<.002**2)).length,
      low:Math.min(...points.map(p=>p.y)),
      inside:Math.min(...points.map(p=>Math.abs(p.x)))
    }));
  },[barRefs[1],mouldId(52),mouldId(51)]);
  for(const {joined,low,inside} of screenFit){
    assert.equal(joined,44);
    assert(low>881 && low<882 && inside>251 && inside<252, JSON.stringify(screenFit));
  }
  checks.push('811-055 side flanges: both lower lips clear the sill and seat on the rear hoop');
  const insertFit = await page.evaluate(keys => {
    const [frame, insert] = keys.map(key => {
      const mesh = window.__rt.pickRoot.getObjectByName(key);
      const {index, attributes: {position}} = mesh.geometry;
      const boundary = new Map();
      for (let i=0; i<index.count; i+=3) for (let j=0; j<3; j++) {
        const a=index.getX(i+j), b=index.getX(i+(j+1)%3);
        if (!boundary.delete(b*position.count+a)) boundary.set(a*position.count+b,[a,b]);
      }
      return [...boundary.values()].map(edge=>edge.map(i=>
        mesh.position.clone().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)));
    });
    return [frame.length,insert.length,frame.filter(([a,b])=>
      insert.some(([c,d])=>a.distanceToSquared(d)<1e-12 && b.distanceToSquared(c)<1e-12)).length];
  },[mouldId(5),mouldId(61)]);
  assert.deepEqual(insertFit,[80,156,80]);
  checks.push('811-055 centre insert: all 80 frame edges meet reversed insert edges');
  const guideFit = await page.evaluate(keys => {
    const [insert,...rails]=keys.map(key=>{
      const m=window.__rt.pickRoot.getObjectByName(key), {index,attributes:{position}}=m.geometry;
      const pts=Array.from({length:position.count},(_,i)=>
        m.position.clone().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000));
      return {pts,ids:Array.from(index.array)};
    });
    const rim=new Map();
    for(let i=0;i<insert.ids.length;i+=3)for(let j=0;j<3;j++){
      const a=insert.ids[i+j],b=insert.ids[i+(j+1)%3];
      if(!rim.delete(b+':'+a))rim.set(a+':'+b,[a,b]);
    }
    const next=new Map(rim.values()), ends=[];
    while(next.size){
      const loop=[];
      let id=next.keys().next().value;
      while(next.has(id)){loop.push(insert.pts[id]);const a=id;id=next.get(a);next.delete(a)}
      if(loop.length===76)ends.push(...loop);
    }
    return rails.map(({pts,ids},k)=>{
      const side=k===1?-1:1;
      const d=pts[0].clone().set(...(k?[side,0,0]:[0,-.97,-.2425]));
      const endsHere=ends.filter(p=>k ? side*p.x>172 && p.y>909 : Math.abs(p.x)<155);
      const gaps=endsHere.map(p=>{
        let gap=Infinity;
        for(let i=0;i<ids.length;i+=3){
          const a=pts[ids[i]], b=pts[ids[i+1]].clone().sub(a), c=pts[ids[i+2]].clone().sub(a);
          const h=d.clone().cross(c), det=b.dot(h);
          if(Math.abs(det)<1e-9)continue;
          const s=p.clone().sub(a), q=s.clone().cross(b);
          const u=h.dot(s)/det,v=q.dot(d)/det;
          if(u>=0 && v>=0 && u+v<=1)gap=Math.min(gap,q.dot(c)/det);
        }
        return gap;
      });
      return [endsHere.length,gaps.filter(x=>x>.1 && x<4).length];
    });
  },[61,400,433,448].map(mouldId));
  assert.deepEqual(guideFit,[[26,26],[15,15],[15,15]]);
  checks.push('811-055 guide groove: insert lip clears the base and both side channels');
  const checkBar=async (rearNo,wingNo,frontNo='021E0')=>{
    const codes=['981.555.311.'+frontNo,'981.555.331.'+rearNo,'981.555.263.'+wingNo,'981.555.264.'+wingNo];
    await page.waitForFunction(([keys,numbers])=>keys.every((ref,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(ref);
      return m?.visible && !m.userData.pickIgnore && (!i || m.geometry.index.count===[0,13356,1824,1836][i])
        && document.querySelector('[data-model-key="mesh:'+ref+'"]')?.textContent.includes(numbers[i]);
    }),[barRefs,codes],{timeout:5000});
  };
  const pillars=[10,11,13,12].map(n=>'Cabin__door-trim__718__GEO_INT_LEATHER_SUB1_Part_0'+n);
  const checkPillars=async spy=>{
    const tail=spy?'08OK1':'041E0';
    const numbers=['451.'+tail,'452.'+tail,'215.021E0','216.021E0'];
    for(const [i,key] of pillars.entries()){
      const text=await zoneRow(key).innerText();
      assert(text.includes('981.555.'+numbers[i]) && text.includes(i%2?'右侧 B 柱':'左侧 B 柱'),text);
    }
  };
  await checkPillars(false);
  const checkVisors=async (rev,tail='OF7')=>{
    for(const [i,unit] of visorUnits.entries()){
      const row=await zoneRow(unit[0]).innerText();
      assert(row.includes('981.731.'+(i?'032':'031')+'.'+rev[i]+tail),row);
    }
  };
  await checkVisors(['28','28']);
  await choice(null,'630');await checkVisors(['26','26']);await removeCode('630');
  for(const [i,ref] of visorMounts.entries()){
    const row=await zoneRow(ref).innerText();
    assert(row.includes('981.731.'+['831.031E0','832.031E0','931.00','932.00'][i]),row);
  }
  const visorSets=[...visorUnits,...visorMounts.map(k=>[k])];
  for(const [ref] of visorSets){
    await zoneRow(ref).click();
    await page.waitForFunction(([sets,target])=>sets.every(set=>set.every(key=>{
      const m=window.__rt.pickRoot.getObjectByName(key);
      return m?.visible && !m.userData.pickIgnore &&
        [m.material].flat().every(a=>(a.emissive.getHex()===0xb45028)===(target===set[0]));
    })),[visorSets,ref],{timeout:4500});
    await zoneRow(ref).click();
  }
  checks.push('807-065: paired visor assemblies, separate mounts and covers, 630 and standard');
  for(const key of pillars){
    await zoneRow(key).click();
    await page.waitForFunction(([refs,target])=>refs.every(ref=>{
      const m=window.__rt.pickRoot.getObjectByName(ref);
      return m?.visible && !m.userData.pickIgnore && !m.userData.door981 &&
        [m.material].flat().every(a=>(a.emissive.getHex()===0xb45028)===(target===ref));
    }),[pillars,key],{timeout:4500});
    await zoneRow(key).click();
  }
  await checkBar('021E0','021E0');
  for (const ref of barRefs.slice(1)) {
    await zoneRow(ref).click();
    await page.waitForFunction(([keys,ref])=>keys.every((key,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(key);
      return [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028)===(ref===(i===4?keys[1]:key));
    }),[[...barRefs,barCorner],ref],{timeout:4000});
    await zoneRow(ref).click();
  }
  await choice(null,'546');await choice('546','547');await checkBar('04V04','04V04');
  assert.equal(await config.locator('[data-code="546"]').count(),0);
  await removeCode('547');await checkBar('021E0','021E0');
  checks.push('807-030: front, rear and two independent upper trims; 546/547, black, Spyder');
  const checkFlaps=async spy=>{
    await page.waitForFunction(([units,spy,blades])=>{
      const root=window.__rt.pickRoot;
      return blades.every(k=>!root.getObjectByName(k)) && units.every((keys,i)=>keys.every((k,j)=>{
        const m=root.getObjectByName(k);
        const row=document.querySelector('[data-model-key="mesh:'+k+'"]');
        const oem=[i?'981.561.176.031E0':'981.561.175.031E0',null,null,null,i?'981.580.464.02':'981.580.463.02','981.561.431.00'][j];
        return m && m.visible!==spy && !!m.userData.pickIgnore===spy &&
          (!spy && oem ? row?.textContent.includes(oem) : !row);
      }));
    },[flapUnits,spy,legacyBlades],{timeout:5000});
  };
  await checkFlaps(false);
  for(const unit of flapUnits) {
    await zoneRow(unit[0]).click();
    await page.waitForFunction(keys=>keys.every((key,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(key);
      return [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028)===(i<4);
    }),unit,{timeout:4500});
    await zoneRow(unit[0]).click();
  }
  const checkMats=async (code)=>{
    await page.waitForFunction(([edge,parts,pr])=>{
      const row=document.querySelector('[data-model-key="mesh:'+edge+'"]');
      return (pr ? row?.textContent.includes(pr==='810'?'981.551.613.00DK4':'真皮镶边') : !row) &&
        parts.every(k=>{
          const m=window.__rt.pickRoot.getObjectByName(k);
          return m && m.visible===!!pr && !!m.userData.pickIgnore!==!!pr;
        });
    },[matEdge,[matEdge,pileKey,...floorChildren.slice(3)],code],{timeout:4500});
    assert((await zoneRow(floorMat).innerText()).includes('981.551.011.04GDE'));
  };
  const wearPadRef=dashPrefix+'cabinFloor__interior_064__corrected';
  const checkWearPad=async()=>{
    const row=zoneRow(wearPadRef);
    await row.click();
    await page.waitForFunction(([pad,floor,pile,gas])=>{
      const get=k=>window.__rt.pickRoot.getObjectByName(k);
      const lit=k=>[get(k).material].flat().some(m=>m.emissive?.getHex()===0xb45028);
      const m=get(pad);
      return m.visible && !m.userData.pickIgnore && lit(pad) && ![floor,pile,gas].some(lit)
        && m.geometry.index.count===4656 && document.querySelector('.parts-browser-part-expand')?.innerText.includes('807-010 未单列防磨垫');
    },[wearPadRef,floorMat,pileKey,dashPrefix+'cabinFloor__interior_092__01'],{timeout:4500});
    await row.click();
  };
  await checkMats('810');await checkWearPad();
  await choice('810','XX1');await checkMats('XX1');
  await removeCode('XX1');await checkMats(null);await checkWearPad();
  await choice(null,'810');await checkMats('810');
  checks.push('807-010: tunnel wear pad is selectable with or without floor mats');
  checks.push('810 / XX1 mats: switch, remove and refit pair independently of 807-010');
  const checkRearTrim=async spy=>{
    for(const [ref,num] of [[carpetKey,spy?'039.04 A31':'039.00 A31'],[wallKey,spy?'035.12A75':'035.21A75'],
      ...backGrilles.map(k=>[k,spy?'037.021E0':'037.011E0'])]){
      assert((await zoneRow(ref).innerText()).includes('981.551.'+num),num);
    }
    for(const ref of backGrilles){
      await zoneRow(ref).click();
      await page.waitForFunction(([refs,key])=>refs.every(k=>{
        const m=window.__rt.pickRoot.getObjectByName(k);
        return m.visible && !m.userData.pickIgnore && [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028)===(k===key);
      }),[[...backGrilles,wallKey,carpetKey],ref],{timeout:4500});
      await zoneRow(ref).click();
    }
  };
  await checkRearTrim(false);
  const checkSocket=async spy=>{
    const row=zoneRow(socketRef);
    assert((await row.innerText()).includes(spy?'991.561.235.045Q0':'991.561.235.025Q0'));
    await row.click();
    await page.waitForFunction(keys=>keys.every((k,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(k);
      return m.visible && !m.userData.pickIgnore && [m.material].flat().every(a=>(a.emissive.getHex()===0xb45028)===(i===0));
    }),[socketRef,...headers],{timeout:4500});
    await row.click();
  };
  await checkSocket(false);
  const checkHeaders=async camera=>{
    for(const [i,key] of gpsRefs.entries()){
      const row=zoneRow(key);
      const active=(i>=2)===camera;
      assert.equal(await row.count(),Number(active),key);
      if(!active)continue;
      assert((await row.innerText()).includes('981.555.'+['525.00','526.00','525.01','825.01'][i]+'1E0'));
      await row.click();
      await page.waitForFunction(([keys,cam,pick])=>keys.every((ref,j)=>{
        const part=window.__rt.pickRoot.getObjectByName(ref),visible=(j>=2)===cam;
        return part.visible===visible && !!part.userData.pickIgnore!==visible &&
          (j!==3||[part.material].flat().every(mat=>mat.depthTest===(ref!==pick))) &&
          (!visible||[part.material].flat().every(mat=>(mat.emissive.getHex()===0xb45028)===(ref===pick)));
      }),[gpsRefs,camera,key],{timeout:4500});
      await row.click();
    }
    for(const [i,key] of headers.entries()){
      const row=zoneRow(key);
      assert((await row.innerText()).includes('981.555.'+(i?'060':'059')+(camera?'.02':'.03')+'1E0'));
      await row.click();
      await page.waitForFunction(([keys,target])=>keys.every(k=>{
        const m=window.__rt.pickRoot.getObjectByName(k);
        return m.visible && !m.userData.pickIgnore && [m.material].flat().every(a=>(a.emissive.getHex()===0xb45028)===(k===target));
      }),[[...headers,...upperPillars,...postBacks],key],{timeout:4500});
      await row.click();
    }
  };
  assert(!liner.keys.includes('mesh:'+headerPrefix+'CenterTrim__C'));
  await checkHeaders(false);
  for(const [i,key] of upperPillars.entries()){
    const row=zoneRow(key);
    assert((await row.innerText()).includes('981.555.'+(181+i)+'.051E0'));
    await row.click();
    await page.waitForFunction(([groups,side])=>groups.every((keys,j)=>keys.every((ref,n)=>{
      const mesh=window.__rt.pickRoot.getObjectByName(ref);
      return mesh.visible && !mesh.userData.pickIgnore && mesh.geometry.index.count===(n ? (j ? 5442 : 5445) : 2304) &&
        [mesh.material].flat().every(m=>(m.emissive.getHex()===0xb45028)===(j===side));
    })),[upperPillars.map((ref,j)=>[ref,postBacks[j]]),i],{timeout:4500});
    await row.click();
  }
  checks.push('807-055 A pillar backing: recessed pair follows its own trim');
  const returns=await page.evaluate(groups=>groups.map(pair=>pair.map(([name,i])=>{
    const mesh=window.__rt.pickRoot.getObjectByName(name);
    return mesh.position.clone().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld).toArray();
  })),[[[postBacks[0],928],[headers[0],752]],[[postBacks[1],896],[headers[1],687]]]);
  for(const [post,frame] of returns){
    assert(Math.hypot(...post.map((x,i)=>x-frame[i]))<.00001);
    assert(Math.abs(post[1]-1.0488)<.0002 && Math.abs(post[2]-.2482)<.0002);
  }
  const crowns=await page.evaluate(refs=>refs.map(ref=>{
    const m=window.__rt.pickRoot.getObjectByName(ref),p=m.geometry.attributes.position,v=m.position.clone();
    let crest=-Infinity;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
      crest=Math.max(crest,v.y+.5*v.z);
    }
    return crest*1000;
  }),[...headers,...gpsRefs,...['022','052','065','128'].map(n=>'Cabin__dashboard__Source__hq_body_116_T__part_'+n),'Mirror981__roofRight']);
  for(const [i,target] of [1235.08,1235.08,1242.41,1242.41,1242.41,1233.80,1244.01,1244.01,1237.11,1230.75,1237.11].entries()){
    assert(Math.abs(crowns[i]-target)<.1,'windshield centre '+i+': '+crowns[i]);
  }
  checks.push('807-055 windshield centre: split and 631 covers, retainer, mirror and lamp seats');
  checks.push('807-055 windshield returns: both upper joints share the recessed glass edge');
  const pillarSeats=await page.evaluate(pairs=>pairs.map(([face,back],side)=>{
    const at=(name,i)=>{
      const m=window.__rt.pickRoot.getObjectByName(name);
      return m.position.clone().fromBufferAttribute(m.geometry.attributes.position,i).applyMatrix4(m.matrixWorld).multiplyScalar(1000);
    };
    return [at(face,side?1:161).y,Math.abs(at(face,side?192:219).x),Math.abs(at(back,25).x)];
  }),upperPillars.map((ref,i)=>[ref,postBacks[i]]));
  for(const [i,[lip,foot,edge]] of pillarSeats.entries()){
    assert(Math.abs(lip-1016.94)<.1 && Math.abs(foot-658.78)<.1 && Math.abs(edge-(i?641.59:639.30))<.1);
  }
  checks.push('807-055 pillar seats: paired glass lips, dashboard feet and asymmetric side returns');
  checks.push('807-055 upper A pillars: liner only, distinct OEM and independent picks');
  assert((await zoneRow(floorMat).innerText()).includes('981.551.011.04GDE'));
  for(const [key,oem] of [[netPanel,'981.551.547.001E0'],[restShell,'991.551.611.011E0']]){
    assert((await zoneRow(key).innerText()).includes(oem));
    await zoneRow(key).click();
    await page.waitForFunction(([refs,net])=>refs.every((ref,j)=>{
      const m=window.__rt.pickRoot.getObjectByName(ref);
      return m.visible && !m.userData.pickIgnore && [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028) === (net ? j<3 : j>=3);
    }),[[netPanel,netCord,netFrame,restShell,footTread],key===netPanel],{timeout:4000});
    await zoneRow(key).click();
  }
  await choice('009','981SP');
  const expectNet=async shown=>{
    await page.locator('.locator-glb-overlay').waitFor({state:'hidden',timeout:20000});
    await state(page);
    await page.waitForFunction(([refs,shown])=>{
      const count=refs.filter(k=>document.querySelector('[data-model-key="mesh:'+k+'"]')).length;
      return count===Number(shown) && refs.every(key=>{
        const m=window.__rt.pickRoot.getObjectByName(key);
        return m.visible===shown && !!m.userData.pickIgnore!==shown;
      });
    },[[netPanel,netCord,netFrame],shown],{timeout:4500});
  };
  await expectNet(false);
  await checkHeaders(false);
  await checkSocket(true);
  checks.push('807-055 #12 and 807-050 #7: roof socket selectable separately from both header trims');
  await choice(null,'631');await checkHeaders(true);await removeCode('631');await checkHeaders(false);
  checks.push('807-055 GPS: L/R, Spyder 631 assembly with separate frame and back to L/R');
  checks.push('807-055 #8 and 807-050 #2: distinct left/right header panels, Spyder 631 variant and no second mirror stem');
  await checkRearTrim(true);await checkWind("spy");await checkFlaps(true);await checkBar('06OK1','13OK1','03OK1');
  await checkPillars(true);
  await checkVisors(['56','59']);
  await choice(null,'XLU');
  assert((await zoneRow(visorUnits[0][0]).innerText()).includes('981.731.981.252W0'));
  await choice('XLU','XMP');
  assert((await zoneRow(visorUnits[1][0]).innerText()).includes('981.731.982.23A11'));
  await removeCode('XMP');await checkVisors(['56','59']);
  checks.push('807-067: Spyder XLU, XMP and standard visors');
  checks.push('807-020: both fixed B pillars and belt guides, independent selection and Spyder 08OK1');
  checks.push('807-025 #1 #4 #7: Boxster/Spyder A31 carpet and rear wall, separate speaker covers');
  await choice(null,'581');await expectNet(true);
  await zoneRow(netPanel).click();
  await removeCode('581');await expectNet(false);
  await choice('981SP','009');await expectNet(true);await checkWind("on");await checkFlaps(false);
  checks.push('811-050: separate flap, support and actuator on each side; no Boxster units on Spyder');
  checks.push('811-055: center, insert, guide and both sides; Spyder without side nets, -551 strip');
  checks.push('807-010 #1 carpet GDE, #2 single footrest, #10 selectable net with rim and elastic, Spyder 581');
  await page.getByRole('button',{name:'中控台',exact:true}).click();
  await page.waitForFunction(k=>window.__rt.pickRoot.getObjectByName(k)?.userData.zoneFocus,dashboardPiece);
  await checkGroup(true);
  const buttonDetail='Cabin__door-trim__leftDoorTrim__switchPanel__assembly';
  assert.equal(await zoneRow(buttonDetail).count(),0);
  await zoneRow(consolePiece).click();
  await page.waitForFunction(([button,lamp])=>{
    const root=window.__rt.pickRoot;
    const lit=k=>[root.getObjectByName(k).material].flat().some(m=>m.emissive?.getHex()===0xb45028);
    return root.getObjectByName(button).geometry.attributes.position.count===40 && lit(button) && !lit(lamp);
  },[buttonDetail,dashPanel+'092__01__part_004'],{timeout:4500});
  await zoneRow(consolePiece).click();
  assert.equal(await zoneRow('Cabin__dashboard__Source__hq_body_116_T__part_046').count(),0);
  await zoneRow(dashboardPiece).click();
  await page.waitForFunction(k=>[window.__rt.pickRoot.getObjectByName(k).material].flat().some(m=>m.emissive?.getHex()),dashboardPiece,{timeout:3500});
  await zoneRow(dashboardPiece).click();
  checks.push('Console includes dashboard; PET 807-010 carpet, net and footrest are selectable in liner only');
  for(const [i,key] of vents.entries()) {
    assert((await zoneRow(key).innerText()).includes(i?'981.552.142.02':'981.552.141.02'));
    await zoneRow(key).click();
    await page.waitForFunction(keys=>keys.every(k=>[window.__rt.pickRoot.getObjectByName(k).material].flat().some(m=>m.emissive?.getHex())),
      [key,dashPrefix+'Source__hq_body_116_T__part_'+(i?'072':'073')],{timeout:3500});
    await zoneRow(key).click();
  }
  const topSurface=dashPanel+'_assembly';
  const checkTop = async chrono => {
    await page.waitForFunction(([k,number])=>document.querySelector('[data-model-key="mesh:'+k+'"]')?.innerText.includes(number),
      [topSurface,'981.552.101.'+(chrono?'22':'20')+'A11'],{timeout:4500});
    await zoneRow(topSurface).click();
    await page.waitForFunction(keys=>{
      const root=window.__rt.pickRoot;
      const lit=name=>[root.getObjectByName(name)?.material].flat().some(m=>m?.emissive?.getHex()===0xb45028);
      return keys.every(lit) && !lit('Cabin__dashboard__dashboard__interior_079__part_06');
    },[topSurface,...upperLayers,'Dash981__passengerThread'],{timeout:4500});
    await zoneRow(topSurface).click();
  };
  await checkTop(false);
  const checkChrono=async on=>{
    await page.waitForFunction(([key,on])=>{
      const root=window.__rt.pickRoot;
      const plain=['Centre981__blank'];
      const dash=root.getObjectByName('Cabin__dashboard__dashboard__interior__assembly').geometry;
      if(dash.drawRange.count!==(on?46512:Infinity) || dash.index.count!==46626)return false;
      const midpoint=(ref,axis="y")=>{
        const m=root.getObjectByName(ref),v=m.position.clone(),p=m.geometry.attributes.position;
        m.updateWorldMatrix(true,false);
        let lo=Infinity,hi=-Infinity;
        for(let i=0;i<p.count;i++){
          const value=v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld)[axis];
          lo=Math.min(lo,value);hi=Math.max(hi,value);
        }
        return (lo+hi)/2;
      };
      const buttons='Cabin__console__centerConsole__hazardLockButtons__assembly';
      const y=midpoint(buttons);
      if(!on){
        const tab=(side,index)=>{
          const vent=root.getObjectByName('Cabin__dashboard__airVent__center'+side+'__combined__assembly');
          vent.updateWorldMatrix(true,false);
          return vent.position.clone().fromBufferAttribute(vent.geometry.attributes.position,index).applyMatrix4(vent.matrixWorld);
        };
        const centre=tab('Left',1691).lerp(tab('Right',1037),.5);
        if(Math.abs(y-centre.y)>.0005 || Math.abs(midpoint(buttons,'z')-centre.z)>.0005
          || Math.abs(midpoint(buttons,'x'))>.0005)return false;
      }
      const lampY=midpoint('Cabin__door-trim__leftDoorTrim__switchPanel__assembly');
      if((on && Math.abs(y-.774)>.0015) || lampY<=y || lampY-y>.009)return false;
      if(!on && Math.abs(midpoint('Centre981__blank')-y)>.004)return false;
      const sport=[key,'Centre981__timer','Centre981__rim','Centre981__needle','Centre981__hub',
        'Cabin__dashboard__Source__hq_body_116_T__part_010'];
      return [...plain,...sport].every(ref=>{
        const m=root.getObjectByName(ref),shown=plain.includes(ref)?!on:on;
        return m && m.visible===shown && !!m.userData.pickIgnore!==shown;
      });
    },[dialKey,on],{timeout:4500});
    assert.equal(await zoneRow(dialKey).count(),Number(on));
    if(on)assert((await zoneRow(dialKey).innerText()).includes('981.641.301.01DAP'));
    assert((await zoneRow(centerCover).innerText()).includes(on?'981.552.397.02':'981.552.397.00'));
    assert((await zoneRow(consolePiece).innerText()).includes('991.613.330.01'));
  };
  await checkChrono(false);
  await choice(null,'639');await checkChrono(true);await checkTop(true);
  await choice('639','640');await checkChrono(true);
  assert.equal(await config.locator('[data-code="639"]').count(),0);
  await removeCode('640');await checkChrono(false);await checkTop(false);
  checks.push('809-000 upper dashboard label, passenger seam, clock and focus');
  checks.push('809-005 centre outlets, 903-005 switch and 906-000 timer: 639/640 upper switch, switch aligned with vent tabs, lamp and frame without Chrono');
  const stackNumber=async(key,num)=>{
    await page.waitForFunction(([k,n])=>document.querySelector('[data-model-key="mesh:'+k+'"]')?.innerText.includes(n),[key,num],{timeout:4000});
  };
  assert.equal(await zoneRow(mediaPrefix+'091__01').count(),0);
  const checkFuses=async spy=>{
    const refs=[dashboardPiece,dashboardPiece+'__right',fuseMesh('008'),fuseMesh('009')];
    const numbers=spy?['101.01A75','102.02A75','421.031E0','622.021E0']:['101.01A75','102.01A75','621.011E0','622.011E0'];
    for(const [i,k] of refs.entries())await stackNumber(k,'991.555.'+numbers[i]);
    await stackNumber(dashPanel+'062__01','991.653.243.00');
    const keys=[...refs,fuseMesh('016'),fuseMesh('017')];
    for(const [i,key] of refs.entries()){
      await zoneRow(key).click();
      await page.waitForFunction(([names,i])=>names.every((name,j)=>{
        const m=window.__rt.pickRoot.getObjectByName(name);
        return m?.visible && !m.userData.pickIgnore &&
          [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028)===(j===i || (j>=4 && j-2===i));
      }),[keys,i],{timeout:4000});
      await zoneRow(key).click();
    }
  };
  await checkFuses(false);
  const middleGrille=dashPanel+'042__hq_body_116_T_011__assembly';
  const upperGrille=dashPrefix+'dashboard__hq_body_116_T_033__interior_046__assembly';
  await stackNumber(middleGrille,'981.552.151.015Q0');
  await stackNumber(upperGrille,'981.552.345.001E0');
  await page.waitForFunction(names=>names.every((key,i)=>{
    const m=window.__rt.pickRoot.getObjectByName(key),uv=m.geometry.attributes.uv;
    return m.visible && !m.userData.pickIgnore && [m.material].flat()[0].map?.image.width===1024 &&
      uv.getX(0)<.01 && uv.getX(i?192:514)>.02;
  }),[middleGrille,upperGrille],{timeout:4000});
  await choice(null,'680');
  await zoneRow(middleGrille).click();
  await page.locator('.parts-browser-part-expand').filter({hasText:'7PP.035.828.D'}).waitFor({timeout:4000});
  await zoneRow(middleGrille).click();
  await removeCode('680');
  checks.push('809-005 13/22: black grilles, solid rims and separate PR 680 speaker 911-005 4');
  await stackNumber(hvac,'991.653.201.15');
  await choice(null,'696');
  await stackNumber(receiver,'991.645.130.03DML');
  await stackNumber(leftDial,'970.645.929.00');
  await stackNumber(rightDial,'970.645.930.00');
  await choice(null,'619');await stackNumber(receiver,'991.645.134.03DML');
  await choice(null,'692');await stackNumber(receiver,'991.645.136.03DML');
  await removeCode('619');await stackNumber(receiver,'991.645.132.03DML');
  await choice('696','665');
  assert.equal(await config.locator('[data-code="692"]').count(),0);
  await stackNumber(leftDial,'970.642.929.01');await stackNumber(rightDial,'970.642.930.01');
  await choice(null,'IY1');await stackNumber(receiver,'991.642.952.01DML');
  await choice(null,'672');
  await stackNumber(receiver,'991.642.970.11DML');
  await choice('IY1','IY2');await stackNumber(receiver,'991.642.970.12DML');
  await choice(null,'690');await stackNumber(receiver,'991.642.963.12DML');
  assert.equal(await config.locator('[data-code="672"]').count(),1);
  await choice(null,'693');await stackNumber(receiver,'991.642.966.12DML');
  await removeCode('672');await stackNumber(receiver,'991.642.955.01DML');
  await choice(null,'672');await stackNumber(receiver,'991.642.966.12DML');
  await choice('690','688');await stackNumber(receiver,'991.642.965.12DML');
  await choice('688','691');await stackNumber(receiver,'991.642.951.01DML');
  await choice('691','686');await stackNumber(receiver,'991.642.964.12DML');
  await choice('693','692');await stackNumber(receiver,'991.645.148.03DML');
  assert.equal(await config.locator('[data-code="672"],[data-code="693"]').count(),0);
  await choice(null,'619');await stackNumber(receiver,'991.645.152.03DML');
  await removeCode('619');await removeCode('686');await choice(null,'672');
  await stackNumber(receiver,'991.642.970.12DML');
  checks.push('911-000 radio: retain NAVI both orders, separate 692/693, CDR XM and PCM HD/DAB');
  await removeCode('IY2');await removeCode('665');
  assert.equal(await config.locator('[data-code="672"]').count(),0);
  await choice(null,'342');await stackNumber(hvac,'991.653.203.15');
  await choice(null,'541');await stackNumber(hvac,'991.653.205.15');
  await choice(null,'572');await stackNumber(hvac,'981.653.205.15');
  await choice('572','573');await removeCode('342');
  assert.equal(await config.locator('[data-code="541"]').count(),0);
  await removeCode('573');await stackNumber(hvac,'991.653.201.15');
  checks.push('911-000 and 903-005: grouped display, independent knobs, CDR/PCM and climate PR variants');
  const pedalKey=n=>dashPrefix+'pedalAssembly__interior_0'+n+'__01';
  const checkPedals=async spy=>{
    await stackNumber(pedalKey(78),spy?'991.423.041.01':'991.423.041.21');
    await stackNumber(pedalKey(77),spy?'997.423.910.00':'997.423.912.00');
    await stackNumber(dashPrefix+'cabinFloor__interior_092__01',spy?'970.423.019.01':'970.423.021.01');
    for(const k of [75,76])assert.equal(await zoneRow(pedalKey(k)).count(),Number(spy));
    if(spy)await stackNumber(pedalKey(75),'991.423.039.01');
    await page.waitForFunction(([spy,clutch,pad])=>{
      const root=window.__rt.pickRoot;
      return [clutch,pad].every(key=>root.getObjectByName(key)?.visible===spy) &&
        root.getObjectByName('Saddle981__open')?.visible===!spy &&
        !root.getObjectByName('Cabin__dashboard__airVent__right__combined__assembly__part_035');
    },[spy,pedalKey(75),pedalKey(76)],{timeout:5000});
  };
  const checkSelector=async spy=>{
    await stackNumber(stackKey('221'),spy?'991.553.651.01':'991.553.245.01');
    await stackNumber(stackKey('220'),spy?'991.613.961.07DML':'991.613.961.01DML');
    await stackNumber(mediaPrefix+'052__01',spy?'981.553.255.04':'981.553.255.02');
    await page.locator('.locator-glb-overlay').waitFor({state:'hidden',timeout:20000});
    await state(page);
    await page.waitForFunction(expected=>{
      const root=window.__rt.pickRoot;
      return !document.querySelector('.locator-glb-overlay') &&
        root.getObjectByName('Shift981__grip')?.visible===!expected &&
        root.getObjectByName('Cabin__console__manualShifter__interior_067__01')?.visible===expected;
    },spy,{timeout:6000});
    const counts=await page.evaluate(()=>{
      const n=[0,0];
      window.__rt.pickRoot.traverse(m=>{
        if(m.isMesh&&m.visible&&m.userData.shiftPDK!==undefined)n[+m.userData.shiftPDK]++;
      });
      return n;
    });
    assert.deepEqual(counts,spy?[6,0]:[0,11]);
    assert(await page.evaluate(([spy,emblem,plate])=>{
      const get=n=>window.__rt.pickRoot.getObjectByName(n);
      const cover=get('Shift981__gate'), script=get('Letter981__'+(spy?'Spyder':'Boxster'));
      return script?.visible && script.userData.garagePartName===emblem &&
        !get('Letter981__'+(spy?'Boxster':'Spyder'))?.visible &&
        get(plate)?.visible===spy && cover?.visible===!spy && cover.userData.garagePartName===plate &&
        cover.geometry.index.count>3000 && !get(emblem).material.map;
    },[spy,mediaPrefix+'052__01',stackKey('221')]));
    await checkPedals(spy);
  };
  await checkSelector(false);
  await choice(null,'XLN');await stackNumber(shifterKey('067'),'9G1.426.069.25');
  await choice(null,'981SP');await checkSelector(true);
  await stackNumber(shifterKey('067'),'981.424.075.12');
  await removeCode('XLM');await stackNumber(shifterKey('067'),'981.424.075.20');
  await choice('981SP','009');await checkSelector(false);
  checks.push('V19 console switches, clutch only 480 and 702-000/010 pedal variants');
  checks.push('809-020 DRZ PDK 718 gate and V08 Boxster / Spyder inlay');
  const innerMirror = sourcePart('016');
  const checkMirror = async (suffix, manual) => {
    await stackNumber(innerMirror,'991.731.511.'+suffix);
    await state(page);
    await page.waitForFunction(flip=>{
      const root=window.__rt.pickRoot;
      const visible=id=>root.getObjectByName('Mirror981__'+id)?.visible;
      return visible('lever')===flip && visible('switch')===!flip && visible('roofRight');
    },manual,{timeout:4500});
  };
  await checkMirror('00',false);
  await choice(null,'275');await checkMirror('01',true);
  await choice(null,'260');await checkMirror('00',false);
  await choice('276','275');await checkMirror('01',true);
  assert.equal(await config.locator('[data-code="258"]').count(),1);
  await removeCode('258');await choice('275','276');
  await choice('009','981SP');await checkMirror('02',false);
  await removeCode('276');await checkMirror('01',true);
  await choice('981SP','009');await checkMirror('00',false);
  checks.push('809-050 interior mirror 275/276, Boxster/Spyder, separate roof');
  const seatError=await page.evaluate(key=>{
    const points=name=>{
      const m=window.__rt.pickRoot.getObjectByName(name),p=m.geometry.attributes.position;
      return Array.from({length:p.count},(_,i)=>m.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld));
    };
    const right=points('Mirror981__roofRight');
    return Math.max(...points(key).map(a=>Math.min(...right.map(b=>Math.hypot(a.x+b.x,a.y-b.y,a.z-b.z)))));
  },sourcePart('065'));
  assert(seatError<.000002,'roof and mirror centreline '+seatError);
  checks.push('809-050 / 903-006: both overhead shell halves aligned to the mirror seat');
  const roofPart = sourcePart('065');
  const checkRoof = async (num,home,park) => {
    await stackNumber(roofPart, '991.613.' + num + '1E0');
    await state(page);
    await page.waitForFunction(([home,park])=>{
      const root=window.__rt.pickRoot;
      const seen=id=>root.getObjectByName('Roof981__'+id)?.visible;
      return seen('leftLens') && seen('rightLens') && seen('parkMark')===park &&
        [1,2,3].every(n=>seen('home'+n+'Mark')===home);
    },[home,park],{timeout:4500});
  };
  await checkRoof('123.05',false,false);
  assert(await page.evaluate(()=>{
    const led=window.__rt.pickRoot.getObjectByName('Cabin__liner__981__passengerAirbagIndicator__C');
    return led?.visible && led.userData.zoneFocus && !led.userData.pickIgnore;
  }));
  await choice(null,'607');await checkRoof('124.05',true,false);
  await choice('607','608');await choice(null,'630');await checkRoof('224.05',true,false);
  await choice(null,'636');await checkRoof('235.05',true,true);
  await choice('636','638');await checkRoof('235.05',true,true);
  await choice('009','981SP');await checkRoof('224.10',true,false);
  await removeCode('630');await removeCode('608');await checkRoof('123.10',false,false);
  await choice('981SP','009');await checkRoof('123.05',false,false);
  checks.push('903-006 overhead console, reading lenses, HomeLink, lighting and park assist');
  checks.push('981 PDK donor only, Spyder manual only; fixed 250/480, XLN/XLM, 809-020 and 903-005');
  const storageFrame=mediaPrefix+'041__01', storageLid=mediaPrefix+'079__01';
  await stackNumber(storageBox,'991.553.143.00A05');
  await stackNumber(storageFrame,'991.553.261.00V08');
  await stackNumber(stackKey('221'),'991.553.245.01DRZ');
  await stackNumber(consolePiece,'991.613.330.01A05');
  await stackNumber(centerCover,'981.552.397.005Q0');
  await stackNumber(hvac,'991.653.201.15DML');
  await stackNumber(shifterKey('067'),'9G1.426.069.06DLC');
  checks.push('981 console: colour-specific guard, switch, fascia, climate, storage and PDK SKUs');
  await stackNumber(storageLid,'991.553.231.00A11');
  await stackNumber(stackKey('003'),'991.553.131.01A11');
  await stackNumber(stackKey('436'),'991.553.132.01A11');
  await stackNumber(powerCap,'997.652.104.00');
  await stackNumber(powerSocket,'970.652.105.00');
  await stackNumber(footPanel,'991.553.151.021E0');
  await stackNumber(footPanel+'__right','991.553.152.051E0');
  for(const [key,count]of [[storageBox,4],[stackKey('003'),2],[stackKey('436'),2],[footPanel,2],[footPanel+'__right',2],[powerCap,2],[powerSocket,2]]) {
    const cell=zoneRow(key);
    await cell.click();
    await page.waitForFunction(({key,count,footPanel})=>{
      const names=[];
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.isMesh&&[m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028))names.push(m.name);
      });
      return names.length===count && names.includes(key) &&
        (!key.startsWith(footPanel) || (window.__rt.pickRoot.getObjectByName(key).geometry.index.count===894 &&
          window.__rt.pickRoot.getObjectByName(key).geometry.groups[0]?.count===894));
    },{key,count,footPanel},{timeout:4500});
    await cell.click();
  }
  await stackNumber(stackKey('229'),'981.553.251.001E0');
  await choice(null,'XHB');await stackNumber(storageFrame,'991.553.981.01A11');
  await choice('XHB','XHM');await stackNumber(storageFrame,'991.553.981.02BX3');
  await choice('XHM','809');await stackNumber(storageFrame,'991.553.261.91OR2');
  await choice(null,'981SP');await checkSelector(true);
  await stackNumber(storageFrame,'991.553.261.90OR2');
  await stackNumber(stackKey('229'),'981.553.251.011E0');
  await stackNumber(storageLid,'991.553.231.01');
  await checkFuses(true);
  checks.push('807-010 fuse panel and cover L/R, isolated grip selection, 903-005 sun sensor');
  await stackNumber(footPanel,'991.553.151.041E0');
  await stackNumber(powerCap,'997.652.104.00');
  await stackNumber(powerSocket,'970.652.105.00');
  checks.push('903-005 footwell socket and retaining ring with cover, separate from 809-020 panel recesses');
  await removeCode('809');
  await choice('981SP','009');await checkSelector(false);
  await stackNumber(storageFrame,'991.553.261.00');
  checks.push('809-020: console trim, armrest, tray, separate foot outlets and lateral panels');
  const smokerKeys=['ashtray','ashtrayInsert','lighter','sleeve'].map(k=>mediaPrefix+k);
  const smokerNums=['991.553.141.02DML','991.553.341.011E0','970.652.101.00A05','7PP.919.341'];
  const checkPocket=async enabled=>{
    if(!enabled)await stackNumber(storageBox,'991.553.143.00A05');
    assert.equal(await zoneRow(storageBox).count(),enabled?0:1);
    for(const [i,key] of smokerKeys.entries()){
      if(enabled)await stackNumber(key,smokerNums[i]);
      else assert.equal(await zoneRow(key).count(),0);
    }
    await page.waitForFunction(({enabled,storageBox})=>{
      const root=window.__rt.pickRoot;
      return root.getObjectByName(storageBox)?.visible===!enabled &&
        root.getObjectByName('Smoker981__rim')?.visible===enabled;
    },{enabled,storageBox},{timeout:4000});
  };
  await choice(null,'583');await checkPocket(true);
  for(const key of smokerKeys){
    await zoneRow(key).click();
    await page.waitForFunction(ref=>{
      const lit=new Set();
      window.__rt.pickRoot.traverseVisible(m=>{
        if(m.isMesh && [m.material].flat().some(t=>t.emissiveIntensity>0 && t.emissive?.getHex()===0xb45028))
          lit.add(m.userData.garagePartName ?? m.name);
      });
      return lit.size===1 && lit.has(ref);
    },key,{timeout:4000});
    await zoneRow(key).click();
  }
  checks.push('583 pocket: four independent selections, DML / 1E0 / A05 and unsuffixed sleeve');
  await choice(null,'XPT');await stackNumber(storageLid,'991.553.982.01A11');
  await choice('XPT','XUV');await stackNumber(storageLid,'981.553.982.02A11');
  await choice(null,'981SP');await checkSelector(true);await checkPocket(false);
  await choice(null,'087');await stackNumber(storageLid,'991.553.231.90');
  await choice('981SP','009');await checkSelector(false);
  await stackNumber(storageLid,'991.553.231.00');
  await choice(null,'583');await removeCode('583');await checkPocket(false);
  checks.push('809-020 storage: XHB XHM 809 XPT XUV and rear extension by model');
  checks.push('809-020 and 903-005: 583 vs storage, XPT vs XUV, 087 Spyder only');
  for(const key of [outerL,outerR])await stackNumber(key,'981.552.131.04');
  await stackNumber(shieldRef,'991.552.414.00');
  await zoneRow(shieldRef).click();
  await page.waitForFunction(([key,...adj])=>{
    const part=k=>window.__rt.pickRoot.getObjectByName(k);
    const selected=k=>part(k)?.material?.emissive?.getHex()===0xb45028;
    return part(key)?.visible && selected(key) && !adj.some(selected);
  },[shieldRef,boxKey,powerCap,powerSocket,footPanel+'__right'],{timeout:4000});
  await zoneRow(shieldRef).click();
  await stackNumber(boxKey,'991.552.204.07');await stackNumber(lockKey,'996.552.915.01');
  await stackNumber(dashPanel+'079__part_01','991.552.201.11');
  const checkEndPanels=async spy=>{
    for(const [side,number] of [['left','405'],['right','406']]){
      const base='Cabin__door-trim__'+side+'DoorTrim__interior_';
      const key=base+'064__corrected__part_004',rim=base+'079__01';
      await stackNumber(key,'991.552.'+number+(spy?'.025Q0':'.011E0'));
      await stackNumber(rim,'零件号待核对');
      const pair=await page.evaluate(([a,b])=>[a,b].map(k=>{
        const m=window.__rt.pickRoot.getObjectByName(k);
        return [m.userData.endFitted===true,m.geometry.index.count,[m.material].flat()[0].color.getHexString()];
      }),[key,rim]);
      assert.deepEqual(pair,[[true,1920,'1a1a1c'],[false,456,'1a1a1c']]);
    }
  };
  await checkEndPanels(false);
  for(const [key,names] of [[outerL,[outlet+'left__source114_inner',outerR+'__part_001']],
    [outerR,[outerR+'__part_013',outerR+'__part_026']],[lockKey,[dashPanel+'092__01__part_006']],
    [boxKey,[dashPanel+'056__01',dashPanel+'092__01__part_003']]]){
    await zoneRow(key).click();
    await page.waitForFunction(({key,names})=>[key,...names].every(k=>{
      const m=window.__rt.pickRoot.getObjectByName(k);
      return m?.visible && m.userData.zoneFocus && [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028);
    }),{key,names},{timeout:4500});
    await zoneRow(key).click();
  }
  await choice(null,'682');
  for(const key of [outerL,outerR])await stackNumber(key,'981.552.131.05');
  await removeCode('682');
  await choice(null,'981SP');await checkSelector(true);
  await stackNumber(boxKey,'991.552.204.95');
  await checkEndPanels(true);
  await stackNumber(shieldRef,'991.552.414.00');
  checks.push('809-010 #22 LHD Boxster and Spyder, independent of glove box and 12V socket');
  await choice('981SP','009');await checkSelector(false);
  await stackNumber(boxKey,'991.552.204.07');
  await checkEndPanels(false);
  checks.push('809-010 end panels: independent side trims, paired finish, Boxster and Spyder');
  checks.push('809-005 side outlets, 809-010 glove aperture, independent cylinder and end panels');
  const independentBands=async spy=>{
    for(const [ref,oem] of [[bandKey+'01','381.02'],[bandKey+'02','383.01'],[cupKey,spy?'194.02':'194.01'],[bandKey+'06',spy?'388.01':'388.00']])
      await stackNumber(ref,'991.552.'+oem+'V08');
  };
  await independentBands(false);
  await stackNumber(demisterCap+'L','991.552.711.00');
  await stackNumber(demisterCap+'R','991.552.712.00');
  await stackNumber(sourcePart('028'),'981.552.375.005Q0');
  await stackNumber(sourcePart('027'),'981.552.376.005Q0');
  await choice(null,'XVP');await stackNumber(cupKey,'991.552.980.20A11');
  await choice('XVP','XGB');await stackNumber(cupKey,'991.552.980.21BX3');
  for(const i of ['01','02','06'])assert.equal(await zoneRow(bandKey+i).count(),0);
  await zoneRow(cupKey).click();
  await page.waitForFunction(({bandKey,bridgeKey})=>{
    const rt=window.__rt.pickRoot;
    return [bridgeKey,...['01','02','03','04','05','06'].map(i=>bandKey+i)].every(key=>{
      const m=rt.getObjectByName(key);
      return m?.visible && [m.material].flat().some(a=>a.emissive?.getHex()===0xb45028);
    });
  },{bandKey,bridgeKey},{timeout:4500});
  await zoneRow(cupKey).click();
  await choice('XGB','XYD');await stackNumber(cupKey,'991.552.980.23U03');
  await choice('XYD','893');await stackNumber(cupKey,'991.552.281.90OR2');
  await choice('893','XHE');await stackNumber(cupKey,'991.552.980.22S65');
  await choice(null,'981SP');await checkSelector(true);await independentBands(true);
  await choice('981SP','009');await checkSelector(false);await independentBands(false);
  checks.push('809-005 LHD dashboard inlays, combined cup holder set, left/right demister service covers');
  checks.push('809-005 complete V08, XVP, XGB, XYD, 893, XHE and paired demister codes');
  const dialSwitch=dashPanel+'092__01__part_004';
  const checkIgnition=async (spy,keyless)=>{
    await stackNumber(dialSwitch,spy?'970.613.533.08DML':'970.613.533.06DML');
    await stackNumber(dashPanel+'006__01','991.613.251.001E0');
    await stackNumber(dashPanel+'092_096_097_104__assembly','7PP.905.865.F');
    await stackNumber(dashPanel+'098__01','970.618.959.00');
    if(keyless)await stackNumber(ignitionInsert,'7PP.919.157.A');
    assert.equal(await zoneRow(ignitionInsert).count(),Number(keyless));
    await state(page);
    await page.waitForFunction(([key,visible])=>{
      const m=window.__rt.pickRoot.getObjectByName(key);
      return m?.visible===visible && !!m.userData.pickIgnore!==visible;
    },[ignitionInsert,keyless],{timeout:4500});
  };
  await checkIgnition(false,false);
  await choice(null,'625');await checkIgnition(false,true);
  await choice(null,'981SP');await checkIgnition(true,false);
  await choice('981SP','009');await checkIgnition(false,false);
  checks.push('903-005 driver light and EPB, 901-004 ignition slot, 625 insert excluded on Spyder and reset');
  await stackNumber(clusterFace,'981.641.154.08A05');
  await stackNumber(clusterTrim,'981.552.525.01');
  await stackNumber(trip,'991.641.911.00');
  await zoneRow(clusterFace).click();
  await page.waitForFunction(([face,right,trip,trim])=>{
    const root=window.__rt.pickRoot;
    const on=k=>[root.getObjectByName(k).material].flat().some(m=>m.emissive?.getHex()===0xb45028);
    return on(face)&&on(right)&&!on(trip)&&!on(trim);
  },[clusterFace,dashPanel+'094__01__part_001',trip,clusterTrim],{timeout:4500});
  await zoneRow(clusterFace).click();
  await choice(null,'XNG');await stackNumber(clusterTrim,'981.552.978.00');await removeCode('XNG');
  await choice('009','008');await checkSelector(false);await stackNumber(clusterFace,'981.641.144.08A05');
  await choice(null,'981SP');await checkSelector(true);await stackNumber(clusterFace,'981.641.213.00A05');
  await choice('981SP','009');await checkSelector(false);await stackNumber(clusterFace,'981.641.154.08A05');
  checks.push('906-000 A05, 639/640 DAP and 911-000 DML with independent original radio knobs');
  checks.push('906-000 gauge assembly, independent reset, 809-005 surround XNG, Base/S/Spyder');
  const bagRef=steering+'interior_004__01',upperRef=steering+'interior_063__01';
  const checkSteer=async (num,blades,multi)=>{
    await stackNumber(rimRef,num);
    await state(page);
    await page.waitForFunction(([shift,buttons,removed])=>{
      if (removed.some(k=>window.__rt.pickRoot.getObjectByName(k))) return false;
      const on=tag=>window.__rt.pickRoot.getObjectByName('Steer982__'+tag)?.visible;
      return on('paddleL')===shift && on('paddleR')===shift && on('keys')===buttons && ['dialFace','dialGrip','dialMount'].every(t=>on(t)===undefined);
    },[blades,multi,legacyBlades],{timeout:4500});
  };
  await checkSteer('9P1.419.091.EGA34',true,false);
  await stackNumber(bagRef,'982.880.201.B');await stackNumber(upperRef,'991.552.473.01');
  await zoneRow(rimRef).click();
  await page.waitForFunction(([spokes,bag])=>{
    const root=window.__rt.pickRoot;
    const lit=k=>[root.getObjectByName(k).material].flat().some(m=>m.emissive?.getHex()===0xb45028);
    return spokes.every(lit)&&lit('Steer982__paddleL')&&lit('Steer982__paddleR')&&!lit(bag+'_1');
  },[spokes,bagRef],{timeout:4500});
  await zoneRow(rimRef).click();
  await choice(null,'858');await checkSteer('9P1.419.091.FDA34',true,false);
  await choice(null,'489');await checkSteer('9P1.419.091.FFA34',true,true);
  await choice('858','XLL');await checkSteer('9P1.419.091.FJ2W0',true,true);
  await choice(null,'640');
  await checkSteer('9P1.419.091.FJ2W0',true,true);
  await choice(null,'981SP');await checkSelector(true);await checkSteer('9P1.419.091.FA2W0',false,true);
  await choice('XLL','878');await checkSteer('9P1.419.091.FRA34',false,false);
  await stackNumber(bagRef,'9P1.880.201.H');
  await removeCode('640');await removeCode('878');
  await checkSteer('9P1.419.091.FS2W0',false,false);
  await choice('981SP','009');await checkSelector(false);await checkSteer('9P1.419.091.EGA34',true,false);
  checks.push('982 steering wheel: 855/858/XLL, 489, no Chrono dial, old GT; 480 without paddles, 250 restored');
  const leverRef=sourcePart('006'),plugRef=sourcePart('106');
  const columnBase=sourcePart('009'),edgeRef188=sourcePart('110');
  await stackNumber(columnBase,'991.552.475.001E0');
  await stackNumber(upperRef,'991.552.473.011E0');
  await stackNumber(plugRef,'零件号待核对');
  await stackNumber(edgeRef188,'零件号待核对');
  await page.waitForFunction(keys=>keys.every(k=>window.__rt.pickRoot.getObjectByName(k)?.userData.columnFitted),[plugRef,edgeRef188],{timeout:4500});
  await choice(null,'XNS');await stackNumber(upperRef,'991.552.984.00A11');
  await stackNumber(columnBase,'991.552.983.02A11');
  const checkStalk=async (part,lever,distance,washer=true)=>{
    await stackNumber(leverRef,part);
    await state(page);
    await page.waitForFunction(([plug,lever,distance,washer])=>{
      const root=window.__rt.pickRoot;
      const show=k=>root.getObjectByName(k)?.visible;
      return show(plug)===!lever && show('Stalk981__cruise')===lever &&
        show('Stalk981__distance')===distance && show('Stalk981__washer')===washer;
    },[plugRef,lever,distance,washer],{timeout:4500});
    assert.equal(await zoneRow(plugRef).count(),Number(!lever));
  };
  await checkStalk('991.613.043.501E0',false,false);
  await choice(null,'454');await checkStalk('970.613.043.501E0',true,false);
  await stackNumber(columnBase,'991.552.983.00A11');
  await choice(null,'456');await checkStalk('970.613.047.501E0',true,true);
  await stackNumber(columnBase,'991.552.983.00A11');
  assert.equal(await config.locator('[data-code="454"]').count(),0);
  await zoneRow(leverRef).click();
  await page.waitForFunction(keys=>keys.every(k=>[window.__rt.pickRoot.getObjectByName(k).material].flat().some(m=>m.emissive?.getHex()===0xb45028)),
    [leverRef,sourcePart('001'),sourcePart('003'),'Stalk981__cruise','Stalk981__distance'],{timeout:4500});
  await zoneRow(leverRef).click();
  await removeCode('288');await checkStalk('970.613.015.501E0',true,true,false);
  await choice(null,'671');await checkStalk('970.613.023.501E0',true,true,false);
  await removeCode('671');await choice(null,'288');
  await choice(null,'981SP');await checkSelector(true);await checkStalk('991.613.043.501E0',false,false);
  await stackNumber(plugRef,'991.552.675.001E0');
  await stackNumber(columnBase,'991.552.983.10A11');
  await choice(null,'454');await checkStalk('970.613.043.501E0',true,false);
  await stackNumber(columnBase,'991.552.983.08A11');
  await removeCode('454');await removeCode('XNS');
  await stackNumber(columnBase,'991.552.475.001E0');
  await choice('981SP','009');await checkSelector(false);
  checks.push('903-010 column fit: independent plug and edge, 454/456/XNS and Spyder revisions');
  await checkStalk('991.613.043.501E0',false,false);
  checks.push('903-010 switch assembly: 288 / 454 / 456 / 671 and Spyder cap; linked 3D focus');



  await page.getByRole('button',{name:'座椅',exact:true}).click();
  await page.waitForFunction(k=>window.__rt.pickRoot.getObjectByName(k)?.userData.zoneFocus,seatRefs[0],{timeout:3500});
  for(const key of [...seatRefs,...matRefs,consolePiece]) {
    const expected=seatRefs.includes(key);
    assert.equal(await zoneRow(key).count(),Number(expected),key);
    assert.equal(await page.evaluate(ref=>{
      const m=window.__rt.pickRoot.getObjectByName(ref);
      return m.visible && !!m.userData.zoneFocus && !m.userData.pickIgnore;
    },key),expected,key);
  }
  for(const key of seatRefs){
    await zoneRow(key).click();
    await page.waitForFunction(ref=>[window.__rt.pickRoot.getObjectByName(ref).material].flat().some(m=>m.emissive?.getHex()),key,{timeout:3500});
    await zoneRow(key).click();
  }
  checks.push('Seats: both cushion front trims and belt pieces selectable; mat anchors stay in liner');
  const beltGroups=seatStraps.map((ref,i)=>[ref,...[1,2].map(j=>(i?ref:strapBase+'OFF')+'_SUB'+j)]);
  assert(await page.evaluate(keys=>keys.every(k=>!window.__rt.pickRoot.getObjectByName(k)),looseSliders));
  for(const [side,ref] of seatStraps.entries()){
    const row=zoneRow(ref);
    assert.match(await row.innerText(),/981\.803\.033\.00A23/);
    await row.click();
    await page.waitForFunction(([groups,side])=>groups.every((keys,i)=>keys.every(k=>{
      const m=window.__rt.pickRoot.getObjectByName(k);
      return m?.visible && !m.userData.pickIgnore && m.userData.zoneFocus &&
        [m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028)===(i===side);
    })),[beltGroups,side],{timeout:4500});
    await row.click();
  }
  checks.push('812-000 belts: independent left/right webbing, slider and tongue highlights without loose copies');
  const buckleSets=latchKeys.map(key=>['009__01','082__01','083__01__slot'].map(s=>key+s));
  const edgeSets=['048','049'].map(id=>[sourcePart(id),sourcePart(id)+'__inset']);
  const seatParts=[...buckleSets,...edgeSets];
  for (const [index,[key]] of seatParts.entries()) {
    const row=zoneRow(key);
    if (index<2) assert((await row.innerText()).includes(index?'991.803.184.06':'991.803.183.00'));
    await row.click();
    await page.waitForFunction(([sets,selected])=>sets.every((keys,i)=>keys.every(k=>{
      const mesh=window.__rt.pickRoot.getObjectByName(k);
      return mesh?.visible && mesh.userData.zoneFocus && !mesh.userData.pickIgnore &&
        [mesh.material].flat().some(m=>m.emissive?.getHex()===0xb45028)===(i===selected);
    })),[seatParts,index],{timeout:4500});
    await row.click();
  }
  checks.push('812-000 locks: PR 098, both release buttons and slot inserts separate from cushion trims');
  const shoulders981=[...releaseKeys,...bezels];
  const units981=[...releaseKeys.map(k=>[k]),...bezels.map(k=>[k,k+'__floor'])];
  for(const [i,key] of shoulders981.entries()){
    const row=zoneRow(key),left=[0,3].includes(i%4);
    const sku=i<4?(left?'623.00V08':'624.00V08'):(left?'621.00D20':'622.00D20');
    assert((await row.innerText()).includes('991.521.'+sku));
    await row.click();
    await page.waitForFunction(([sets,selected])=>sets.every((keys,j)=>keys.every(k=>{
      const mesh=window.__rt.pickRoot.getObjectByName(k);
      return mesh?.visible && mesh.userData.zoneFocus && !mesh.userData.pickIgnore &&
        [mesh.material].flat().some(m=>m.emissive?.getHex()===0xb45028)===(j===selected);
    })),[units981,i],{timeout:4500});
    await row.click();
  }
  checks.push('817-004: four independent V08 buttons, D20 sockets include the recessed floor, on both seats');
  const covers981=seatStarts.flatMap(start=>[
    ['assembly','assembly__thread'],['base__assembly'],['cushion','cushion__wings','cushion__thread'],
    ['carrier'],['interior_013__01','airbagFace'],['switchCover'],['hingeInner'],['hingeOuter'],['interior_083__01','interior_062__01']
  ].map(group=>group.map(k=>start+k)));
  for(const [i,[key]] of covers981.entries()){
    const row=zoneRow(key);
    const right=i>=9;
    const sku=[right?'142.13GDC':'141.13GDC','151.018YR',right?'162.27GDC':'161.27GDC'][i%9];
    if(sku)assert((await row.innerText()).includes('991.521.'+sku),key);
    await row.click();
    await page.waitForFunction(([groups,index])=>groups.every((keys,j)=>keys.every(k=>{
      const mesh=window.__rt.pickRoot.getObjectByName(k);
      return mesh?.visible && mesh.userData.zoneFocus && !mesh.userData.pickIgnore &&
        [mesh.material].flat().some(m=>m.emissive?.getHex()===0xb45028)===(j===index);
    })),[covers981,i],{timeout:4500});
    await row.click();
  }
  checks.push('817-002: both seat covers, rear carriers, jambs and airbag markings resolve to independent positions');
  for(const [i,key] of seatHardwareKeys.entries()){
    const row=zoneRow(key), right=i>=7;
    const oem=['981.521.'+(right?'628':'627')+'.001E0','981.521.629.001E0','997.613.'+(right?'714':'713')+'.01',
      '981.613.713.001E0','981.521.'+(right?'202':'201')+'.00','991.521.'+(right?'360':'359')+'.001E0',
      '991.521.'+(right?'361':'362')+'.001E0'][i%7];
    assert((await row.innerText()).includes(oem),key);
    await row.click();
    await page.waitForFunction(([refs,selected])=>refs.every(k=>{
      const m=window.__rt.pickRoot.getObjectByName(k);
      return m?.visible && m.userData.zoneFocus && !m.userData.pickIgnore &&
        [m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028)===(k===selected);
    }),[[...seatHardwareKeys,...seatStarts.map(start=>start+'switchCover')],key],{timeout:4500});
    await row.click();
  }
  checks.push('817-008 / 817-025: height levers, caps, recline switches, rockers, frames and rail covers on both seats');
  for(const [from,to,letter] of [[null,'P06','P'],['P06','P07','Q']]){
    await choice(from,to);
    await page.waitForFunction(([key,code])=>document.querySelector('[data-model-key="mesh:'+key+'"]')?.innerText.includes(code)&&
      !document.querySelector('.locator-glb-overlay'),[seatStarts[0]+'powerSwitch','747.'+letter+'DMN'],{timeout:12000});
    await state(page);
    for(const [side,start] of seatStarts.entries()){
      const key=start+'powerSwitch';
      assert((await zoneRow(key).innerText()).includes('7PP.959.'+(side?'748':'747')+'.'+letter+'DMN'));
      assert.equal(await zoneRow(start+'heightLever').count(),0);
      await zoneRow(key).click();
      await page.waitForFunction(key=>['','__trim','__base'].every(s=>{
        const m=window.__rt.pickRoot.getObjectByName(key+s);
        return m?.visible && m.userData.zoneFocus && [m.material].flat().some(mat=>mat.emissive?.getHex()===0xb45028);
      }),key,{timeout:4500});
      await zoneRow(key).click();
    }
  }
  await removeCode('P07');
  await zoneRow(seatStarts[1]+'heightLever').waitFor({timeout:12000});
  await state(page);
  assert.equal(await zoneRow(seatStarts[0]+'powerSwitch').count(),0);
  checks.push('817 power seats: P06 and P07 paired switch modules, no manual levers, original seats restored');


  await page.getByRole('button',{name:'外观',exact:true}).click();await page.waitForTimeout(200);
  const before=await page.locator('.locator-glb canvas').screenshot();
  await page.evaluate(async()=>{const v=await window.porsche981.getVehicle();await window.porsche981.setVehicleSettings({paint_name:'Guards Red',paint_code:'L84A',interior:v.interior,top:v.top});window.dispatchEvent(new Event('focus'));});
  await page.getByRole('button',{name:'外观',exact:true}).click();await page.waitForTimeout(500);
  const painted=await state(page);assert(painted.some(m=>m.mats.some(x=>x.reviewed?.finish==='body-paint')));
  assert.notDeepEqual(before,await page.locator('.locator-glb canvas').screenshot());checks.push('vehicle paint');
  const cachedCanvas=await page.locator('.locator-glb canvas').elementHandle();
  const redPaint=await cachedCanvas.screenshot();
  await page.locator('[data-tab="settings"]').click();
  await page.locator('.parts-browser').waitFor({state:'hidden'});
  const vehicleSettings=page.locator('[data-page="vehicle-settings"]');
  await vehicleSettings.locator('.chip:enabled').first().waitFor();
  assert.equal(await vehicleSettings.locator('.chip-row').count(),8);
  assert.match(await vehicleSettings.locator('section').first().locator('.chip.active').innerText(),/Guards Red/);
  for(const name of ['GT Silver Metallic','DSN ·','R25/6V']){
    await vehicleSettings.locator('.chip').filter({hasText:name}).click();
  }
  await vehicleSettings.getByRole('button',{name:'保存',exact:true}).click();
  await vehicleSettings.getByText('已保存',{exact:false}).waitFor();
  const savedAppearance=await page.evaluate(async()=>{
    const {paint_name,paint_code,interior,top}=await window.porsche981.getVehicle();
    return [paint_name,paint_code,interior,top];
  });
  assert.deepEqual(savedAppearance,['GT Silver Metallic','LM7Z','DSN','R25']);
  checks.push('Vehicle settings: eight groups, paint OEM code, interior and roof selection saved');
  await page.locator('[data-tab="parts"]').click();
  await page.locator('.parts-browser').waitFor({state:'visible'});
  assert(await cachedCanvas.evaluate(c=>c===document.querySelector('.locator-glb canvas')));
  assert.notDeepEqual(redPaint,await cachedCanvas.screenshot());
  checks.push('Garage reuses the canvas and applies saved vehicle settings on return');
  const idleDraws=await cachedCanvas.evaluate(async c=>{
    const gl=c.getContext("webgl2"), frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    for(let n=0;n<4;n++)await frame();
    const calls=["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"];
    let draws=0;
    for(const key of calls){
      const draw=gl[key].bind(gl);
      gl[key]=(...args)=>{draws++;return draw(...args)};
    }
    try{for(let n=0;n<10;n++)await frame()}finally{for(const key of calls)delete gl[key]}
    return draws;
  });
  assert.equal(idleDraws,0);
  checks.push('Idle garage canvas: zero WebGL draws after returning from settings');
  const base=page.url().split('#')[0];await page.goto(base+'#xray-tune?asset=garage-primary');await page.reload();
  const edited=JSON.parse(fs.readFileSync(path.join(root,'data/seed/flat-six/garage-exterior-edits.json')));
  await page.getByRole('button',{name:edited.merged[0].name,exact:true}).waitFor({timeout:45000});
  for(const part of edited.merged)assert.equal(await page.getByRole('button',{name:part.name,exact:true}).count(),1);
  await state(page);await page.screenshot({path:path.join(output,'tune.png')});
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({ok:true,exterior:expectedExterior,exteriorLinked,interior:expectedInterior,links:fresh.links.links.length,prices:fresh.prices.length,checks,errors},null,2));
  console.log(JSON.stringify({ok:true,output,exterior:expectedExterior,exteriorLinked,interior:expectedInterior,links:fresh.links.links.length,prices:fresh.prices.length}));
}finally{clearTimeout(timer);if(app)await app.close();}
