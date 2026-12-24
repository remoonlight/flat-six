import * as THREE from "three";
import type { FrontFit } from "./exterior-981";
import { axisTube, between, brakeTube, bush, cast, deck, install, masterSeats, openBush, outline, refit } from "./front-axle-981";

type Geo=THREE.BufferGeometry;
type Layer=[number,...Geo[]];
const charcoal="pm-201-020",fuel="pm-fuel",brakes="pm-604-000";
const rubber=0x24272b,nylon=0x393e43,steel=0x989da0,plastic=0xede8d4;
const reservoirSeats=[["Service981__reservoirSealFront",1316,"前"],["Service981__reservoirSealRear",1250,"后"]] as const;
const masterSeal="Service981__masterSeal";
const vacuumCenter="Service981__vacuumCenter",vacuumRear="Service981__vacuumRear";
const servicePrices:Readonly<Record<string,number|undefined>>={
  "991.423.171.00":267.89,"991.423.039.01":98.67,
  "991.355.510.02":10.63,
  "7PP.907.275.G":157.84,"WHT.010.188":29.4,"WHT.010.187":25.72,"WHT.006.913":2.05,
  "991.618.259.00":8.96,"991.618.103.02":136.2,"7PP.907.283":131.47,"991.606.242.00":8.83,
  "7PP.907.279.AN":573.72,"7PP.907.279.BD":306.25,"7PP.907.279.CH":306.25,
  "991.618.185.04":436.92,"95B.919.475.B":624.08,"95B.919.475.C":274.3,
  "981.618.133.00":30.36,"981.618.255.02":13.13,
  "991.610.340.00":104.49,"7PP.907.064.EP":343.56,"7PP.907.064.GF":343.56,
  "7PP.907.064.JL":343.56,"7PP.907.064.FK":653.62,"7PP.907.064.FL":653.62,
  "991.610.101.00":61.61,"991.610.103.00":42.98,"999.650.750.40":7.66,"991.610.102.00":26.98,"991.610.120.00":22.46,
  "981.610.108.00":24.15,"999.656.311.40":12.03,"999.650.538.40":3.88,"958.615.010.00":21.74,"981.612.851.01":257.36,
  "9P1.201.543":33.76,"991.201.241.01":21.37,"000.044.001.91":178.51,"981.201.351.00":138.79,"991.201.251.00":54.18,
  "991.504.151.10":228.47,"9P1.804.825":263.92,"991.618.023.02":354.31,"991.611.212.00":39.32,"999.607.095.00":7.75,
};
const capName="Service981__reservoirCap";

const distributorLinks=[
  [20,"999.607.054.00","100/60",[-60,-48]],
  [21,"999.607.099.00","40",[-36]],
  [22,"999.607.095.00","80",[-12]],
  [23,"999.607.055.00","100/40",[0,12]],
  [24,"999.607.092.00","60",[24]],
  [25,"999.607.053.00","100/80/100",[36,48,60]],
] as const;
const distributorParts=new Map<string,[number,string,string]>([
  ["",[13,"电源分配器","991.610.301.03"]],
  ["Cover",[15,"电源分配器罩盖","991.610.305.00"]],
  ["Lower",[16,"电缆导管 · 下部","991.610.307.00"]],
  ["Upper",[17,"电缆导管 · 上部","991.610.309.00"]],
  ["Unit",[18,"电源分配器控制单元","991.618.075.01"]],
  ["Fuse26",[26,"分配器熔丝 · 5 A","999.607.082.00"]],
  ["Relay29",[29,"控制单元继电器","8D0.951.253"]],
  ["Relay30A",[30,"分配器继电器（1）","999.657.020.90"]],
  ["Relay30B",[30,"分配器继电器（2）","999.657.020.90"]],
  ["Relay31",[31,"分配器插接继电器","999.657.021.90"]],
]);
for(const [pos,oem,amps] of distributorLinks)distributorParts.set("Fuse"+pos,[pos,"分配器熔丝 · "+amps+" A",oem]);

const batteries=[
  {code:"194",ah:60,length:242,oem:"9A7.915.105.00",spy:"9A7.915.105.00"},
  {code:"195",ah:70,length:278,oem:"999.611.070.10",spy:"999.611.070.12"},
  {code:"196",ah:80,length:315,oem:"999.611.080.10",spy:"999.611.080.12"},
  {code:"200",ah:95,length:353,oem:"999.611.095.11",spy:"999.611.095.11"},
].map(b=>({...b,name:b.ah+" Ah 蓄电池"}));

const boxsterBatteries=batteries.filter(b=>b.code!=="194");
const spyderBatteries=batteries.filter(b=>b.code!=="200");
export function batteryChoices(spy:boolean){
  return spy?spyderBatteries:boxsterBatteries;
}

export function batterySpec(spy:boolean,pr:string){
  return batteryChoices(spy).find(b=>b.code===pr)??batteries[1];
}

const dashPrefix="Service981__fuelDash";
const dashParts=new Map<string,[number,string,string,string?]>([
  ["Control",[1,"前端控制单元支架","991.610.111.00","PR 098"]],
  ["Relay",[4,"仪表板继电器保持框架","991.610.105.00"]],
  ["BlankR",[16,"右侧保险丝架上护盖","991.610.104.00"]],
  ["ExtraL",[17,"左侧保险丝上支架","991.610.102.00"]],
  ["ContactL",[24,"前盖紧急供电触点","991.610.340.00"]],
  ["PlugL",[18,"诊断插头支座","991.610.120.00","PET 另列 9P1.937.539，按实车核对"]],
]);
for(const side of ["L","R"]){
  const label=side==="L"?"左侧":"右侧";
  dashParts.set("Rack"+side,[11,label+"保险丝盒支架","991.610.101.00"]);
  dashParts.set("Shield"+side,[12,label+"保险丝盒后护盖","991.610.103.00"]);
  dashParts.set("BankA"+side,[15,label+"保险丝支架 · A 排","999.650.750.40"]);
  for(const row of ["B","C","D"])dashParts.set("Bank"+row+side,[14,label+"保险丝支架 · "+row+" 排","999.650.209.40"]);
}

const entryPrefix="Service981__fuelEntry";
const tpmPrefix="Service981__fuelTpm";
const rearElectrical="Service981__fuelRear";
export function serviceVisible(id:string,name:string,orvr:boolean,spy=false,xyb=false,pasm=false,options?:ServiceOptions){
  if(id===fuel){
    if(name.startsWith(entryPrefix))return !spy && !!options?.keyless && (options.year??0)>=2014;
    if(name.startsWith(tpmPrefix))return !!options?.tpm;
    if(name==="Service981__fuelParkAssist")return !spy && (options?.rearOption==="635" || !!options?.park);
    if(name==="Service981__fuelStabilizer")return !spy && !!options?.startStop;
    if(spy && name.startsWith(dashPrefix+"Shield"))return false;
    if(spy && name.startsWith(rearElectrical)){
      const key=name.slice(rearElectrical.length);
      return key==="Bcm" || key==="BcmMount" || key==="Dme" || key==="DmeMount" || key==="Frame" || key==="SocketK2" || (key==="Right" && pasm);
    }
    if(name==="Service981__fuelNvld"||name==="Service981__fuelNvldMount")return orvr;
    if(name==="Service981__fuelBatteryFuse80")return !spy;
    if(name==="Service981__fuelCap")return !xyb;
    if(name==="Service981__fuelCapXYB")return xyb;
  }
  if(id===brakes&&(name==="Service981__clutchSleeveL"||name==="Service981__clutchSleeveR"))return spy;
  if(id===brakes&&(name==="Service981__clutchMaster"||name==="Service981__clutchHead"))return spy;
  if(id===brakes&&name==="Service981__supportRear2")return !spy;
  return orvr || id!==charcoal || !/^tripo_part_[126]$/.test(name);
}

type ServiceOptions=Pick<FrontFit,"pasm"|"padm"> & Partial<Pick<FrontFit,
  "year"|"keyless"|"tpm"|"tpmValve"|"period"|"bcmPr"|"version"|"inlet"|"park"|"camera"|"rearOption"|"startStop"|"doorAudio">>;

function dashModule(gateway:boolean,spy:boolean,options?:ServiceOptions,sku?:string){
  const {year,period,bcmPr}=options??{};
  const prefix=gateway?"7PP.907.530.":"7PP.907.064.";
  const candidates=new Map<string,string>();
  const add=(suffix:string,pr:string)=>candidates.set(prefix+suffix,pr);
  if(gateway){
    if(spy || (year && year>2014))add("S","MJ 2014 起");
    else{
      if((!year || year<2014) && period!=="IY2")add("L","−IY2");
      if(period!=="IY1")add("Q","IY2 · 至 MJ 2014");
      if(!year || year===2014)add("S","MJ 2014 起");
    }
  }else{
    for(const [code,early,first,second,spyder] of [
      ["523","","EN","GD","JJ"],["524","FK","ES","GE","JK"],["525","FL","EP","GF","JL"],
    ]){
      if(bcmPr && bcmPr!==code)continue;
      const pr="PR "+code;
      if(spy){add(spyder,pr);continue}
      if(early && (!year || year<=2013))add(early,pr+" · 早期");
      if(early && year && year<2013)continue;
      const later=early && (!year || year===2013)?" · 后期":"";
      if(period!=="IY2" || (year && year<2013))add(first,pr+later+" · −IY2");
      if(period!=="IY1" && (!year || year>=2013))add(second,pr+later+" · IY2");
    }
  }
  return moduleCandidate(candidates,sku);
}

function rearBcm(spy:boolean,options?:ServiceOptions,sku?:string){
  const {year,period}=options??{};
  const candidates=new Map<string,string>();
  if(spy)candidates.set("7PP.907.279.CH","Spyder");
  else{
    if(!year || year<=2013)candidates.set("7PP.907.279.AN","按车架号 · 早期");
    if(!year || year===2013)candidates.set("7PP.907.279.AR","按车架号 · 后期");
    if(!year || year>=2014){
      if(period!=="IY2")candidates.set("7PP.907.279.BD","MJ 2014 起 · −IY2");
      if(period!=="IY1")candidates.set("7PP.907.279.BF","MJ 2014 起 · IY2");
    }
  }
  return moduleCandidate(candidates,sku);
}

function moduleCandidate(candidates:Map<string,string>,sku?:string,hint="按生产信息核对："){
  const keys=[...candidates.keys()];
  const oem=(sku?keys.find(k=>"981-"+k.replaceAll(".","")===sku):keys.length===1?keys[0]:"")??"";
  const alternate=oem?candidates.get(oem):hint+keys.map(k=>k+" ("+candidates.get(k)+")").join(" / ");
  return {oem,alternate};
}

export function servicePart(id:string,target:string,spy:boolean,orvr:boolean,sku?:string,batteryPr="195",northAmerica=false,options?:ServiceOptions){
  const row=(pos:number|string,name:string,oem:string,alternate="",source=oem,
    group=id===fuel?"201-000":id===charcoal?"201-020":"604-000")=>{
    if(sku && sku!=="981-"+source.replaceAll(".",""))return;
    return {target,name,oem,pos:group+" · "+pos,
      successor:null,alternate,eur:servicePrices[oem]};
  };
  if(id===fuel){
    if(target.startsWith(entryPrefix)){
      if(!serviceVisible(id,target,orvr,spy,false,false,options))return;
      const end=target.slice(entryPrefix.length);
      if(end!=="Front" && end!=="Rear")return;
      return row(25,(end==="Front"?"前":"后")+"包围无钥匙进入接近传感器","991.637.133.01","PR 625 · 2014 款起",undefined,"901-004");
    }
    if(target.startsWith(tpmPrefix)){
      const pr=options?.tpm;
      if(!pr)return;
      const key=target.slice(tpmPrefix.length);
      const item=(pos:number,name:string,oem:string)=>row(pos,name,oem,"PR "+pr,undefined,"601-005");
      if(key==="Mount")return item(7,"胎压监测中央天线支架","991.618.259.00");
      if(key==="Center"){
        const code=pr==="482"?"104":"103";
        return item(8,"胎压监测控制单元（中央天线）","991.618."+code+(spy?".02":".01"));
      }
      if(key==="RightHolder")return item(10,"右前胎压发送单元支架","991.606.242.00");
      const corner=({FL:"左前",FR:"右前",RL:"左后",RR:"右后"} as Record<string,string>)[key.slice(-2)];
      if(!corner)return;
      const kind=key.slice(0,-2);
      if(!kind)return item(9,corner+"胎压发送单元（触发天线）","7PP.907.283");
      if(kind==="Sensor")return item(1,corner+"轮内胎压传感器",pr==="482"?"7PP.907.275.F":"7PP.907.275.G");
      if(kind!=="Valve" && kind!=="Cap")return;
      const cap=kind==="Cap",finish=options.tpmValve;
      const variants=new Map<string,string>();
      if(finish!=="UX7")variants.set(cap?"N.908.729.01":"WHT.010.188","UX6 · 银色");
      if(finish!=="UX6")variants.set(cap?"WHT.006.913":spy?"9P1.601.361.G":"WHT.010.187","UX7 · 黑色");
      const {oem,alternate}=moduleCandidate(variants,sku,"按气门嘴颜色核对：");
      const paired=oem==="WHT.010.188"?"WHT.010.174":oem==="WHT.010.187"?"WHT.010.175":null;
      const details=paired?alternate+" · 配套阀盖 "+paired:alternate;
      return row(cap?3:2,corner+(cap?"气门嘴盖":"金属气门嘴"),oem,details,undefined,"601-005");
    }
    if(target==="Service981__fuelParkAssist"){
      if(!serviceVisible(id,target,orvr,spy,false,false,options))return;
      const rear=options?.rearOption==="635",gts=options?.version==="boxster-sport" && options.inlet==="011";
      const code=rear?"635":options?.camera?"638":"636";
      const oem=rear?"991.618.185.04":gts?"95B.919.475.C":"95B.919.475.B";
      return row(14,"泊车辅助系统控制单元",oem,"PR "+code+(rear?"":gts?" · 011":" · −011"),undefined,"901-003");
    }
    if(target==="Service981__fuelStabilizer"){
      if(!serviceVisible(id,target,orvr,spy,false,false,options))return;
      const audio=options?.doorAudio,base="7PP.959.663.D",premium="7PP.959.663.E";
      const oem=audio?(audio==="441"?base:premium):[base,premium].find(n=>"981-"+n.replaceAll(".","")===sku)??"";
      const note=audio?"PR 642 · "+audio:"PR 642 · 441："+base+" / 490、680、682："+premium;
      return row(15,oem===base?"自动启停电压转换器":"自动启停稳压器",oem,note,undefined,"901-003");
    }
    if(target.startsWith(dashPrefix)){
      if(!serviceVisible(id,target,orvr,spy))return;
      const part=target.slice(dashPrefix.length);
      if(part==="Gateway"||part==="Bcm"){
        const gateway=part==="Gateway";
        const {oem,alternate}=dashModule(gateway,spy,options,sku);
        return gateway?row(11,"网关控制单元",oem,alternate,undefined,"901-003"):
          row(1,"前端车身控制单元 BCM",oem,alternate,undefined,"901-004");
      }
      const def=dashParts.get(part);
      if(def)return row(def[0],def[1],def[2],def[3],undefined,"902-000");
      return;
    }
    if(target.startsWith(rearElectrical)){
      if(!serviceVisible(id,target,orvr,spy,false,options?.pasm))return;
      const key=target.slice(rearElectrical.length);
      if(key==="Bcm"){
        const {oem,alternate}=rearBcm(spy,options,sku);
        return row(5,"后端车身控制单元（BCM）",oem,alternate,undefined,"901-004");
      }
      if(key==="BcmMount")return row(6,"后端 BCM 泡沫支架","991.618.325.00","",undefined,"901-004");
      const unit=(pos:number,label:string,oem:string,pr="")=>row(pos,label,oem,pr,undefined,"901-003");
      if(key==="Dme")return unit(1,"DME 发动机控制单元","991.618.602.03");
      if(key==="DmeMount")return unit(2,"DME 控制单元支架","981.618.133.00");
      if(key==="PdkMount")return unit(7,"PDK 控制单元支架","981.618.255.02","PR 250");
      if(key==="Pdk"){
        const early="991.618.270.03",late="991.618.270.04",year=options?.year;
        const oem=year && year!==2013?(year<2013?early:late):
          [early,late].find(n=>"981-"+n.replaceAll(".","")===sku)??"";
        return unit(6,"PDK 变速箱控制单元",oem,oem?"PR 250":
          "PR 250 · 按车架号核对："+early+"（早期） / "+late+"（后期）");
      }
      const rear=(pos:number,label:string,oem:string,pr="")=>row(pos,label,oem,pr,undefined,"902-001");
      if(key==="Frame")return rear(1,"后行李厢中央继电器保持框架",spy?"981.610.108.01":"981.610.108.00");
      if(key==="Right"){
        if(spy)return rear(3,"后行李厢右侧继电器座","981.612.850.02","PR 475");
        return options?.pasm||options?.padm?rear(4,"后行李厢右侧继电器座","981.612.851.01",options.pasm?"PR 475":"PR 140"):
          rear(4,"后行李厢右侧继电器座","981.612.850.01","PR 029 / X73 · −140");
      }
      if(key==="SocketK2")return rear(2,"中央继电器座 · K2","999.650.538.40");
      if(key==="K2")return rear(3,"后窗加热继电器 · K2","958.615.010.00");
      if(/^(Socket)?K1[AB]$/.test(key)){
        const side=key.endsWith("A")?"（1）":"（2）";
        return key.startsWith("Socket")?rear(2,"中央继电器座 · K1"+side,"999.656.311.40"):
          rear(3,"折叠式车顶扣锁继电器 · K1"+side,"999.657.014.90");
      }
      return;
    }
    if(target==="Service981__fuelPumpControl"){
      const oem=northAmerica?(spy?"991.618.023.02":"991.618.023.01"):(spy?"991.618.025.02":"991.618.025.01");
      return row(9,"燃油泵控制单元",oem,northAmerica?"北美目录 · 按实车核对":"PETKA · 按实车核对",undefined,"901-003");
    }
    if(target.startsWith("Service981__fuelDistributor")){
      const part=distributorParts.get(target.slice("Service981__fuelDistributor".length));
      if(part)return row(...part,"",undefined,"902-006");
    }
    if(target==="Service981__fuelBattery"){
      const b=batterySpec(spy,batteryPr);
      return row(3,b.name,spy?b.spy:b.oem,"PR "+b.code+(spy&&b.code!=="194"?" · −BR":""),undefined,"902-006");
    }
    if(target==="Service981__fuelBatteryRail")return row(4,"蓄电池固定轨道","991.611.209.01","PR 098",undefined,"902-006");
    if(target==="Service981__fuelBatteryBar")return row(6,"蓄电池固定卡箍","991.611.212.00","",undefined,"902-006");
    if(target==="Service981__fuelBatteryFuseBox")return row(9,"蓄电池保险盒","991.610.321.00","",undefined,"902-006");
    if(target==="Service981__fuelBatteryFuse60A"||target==="Service981__fuelBatteryFuse60B")
      return row(10,"蓄电池熔丝 · 60 A（"+(target.endsWith("A")?"1":"2")+"）","999.607.092.00","",undefined,"902-006");
    if(!spy&&target==="Service981__fuelBatteryFuse80")return row(10,"蓄电池熔丝 · 80 A","999.607.095.00","",undefined,"902-006");
    if(target==="Service981__fuelBatteryTray"){
      const small=batterySpec(spy,batteryPr).code==="194";
      return row(2,"蓄电池托架",spy?(small?"9P1.804.825.D":"9P1.804.825"):"991.504.151.10",
        spy?(small?"PR 098、194 · 60 Ah":"PR 098、195/196 · 70/80 Ah"):"PR 098",undefined,"801-005");
    }
    if(orvr&&target==="Service981__fuelNvld"){
      const old=!spy&&sku==="981-99160663001";
      return row(9,"油箱泄漏诊断温度传感器",old?"991.606.630.01":"991.606.630.02",
        spy?"PR 664":old?"PR 664 · 另列 991.606.630.02":"PR 664 · 原图 991.606.630.01",undefined,"201-020");
    }
    if(orvr&&target==="Service981__fuelNvldMount")
      return row(10,"油箱泄漏诊断温度传感器支架","991.606.635.00","PR 664",undefined,"201-020");
    if(target==="Service981__fuelPressure")return row(1,"燃油压力管 · 前段","981.201.261.00","",undefined,"201-005");
    if(target==="Service981__fuelPurge")return row(2,"净化空气管 · 前段","981.201.351.00","",undefined,"201-005");
    if(target==="Service981__fuelCoupling"){
      if(sku==="981-99120181200")return row(13,"加注接管连接软管","991.201.812.00","另列 9P1.201.543");
      return row(13,"加注接管连接软管","9P1.201.543","原号 991.201.812.00");
    }
    if(target==="Service981__fuelCap")return row(15,"燃油箱盖（带系带）","991.201.241.01","PR −XYB");
    if(target==="Service981__fuelCapXYB"){
      if(spy&&sku==="981-9P1201550")return row(15,"铝质外观燃油箱盖（带系带）","9P1.201.550","PR XYB");
      return row(15,"铝质外观燃油箱盖（带系带）","000.044.001.91",spy?"PR XYB · 另列 9P1.201.550":"PR XYB");
    }
    if(target==="Service981__fuelSender")return row(1,"燃油油位传感器","991.620.831.00");
    if(target==="Service981__fuelFlange")return row(3,"燃油箱法兰","991.201.421.00");
    if(target==="Service981__fuelSeal")return row(4,"燃油箱法兰密封环","991.201.733.01");
    if(target==="Service981__fuelPump"){
      const has00=!spy&&sku==="981-99162014100";
      return row(5,"燃油箱内燃油泵",has00?"991.620.141.00":"991.620.141.01",
        spy?"":has00?"另列 991.620.141.01":"另列 991.620.141.00，按实车核对");
    }
    if(target==="Service981__fuelCapSeal")return row(6,"燃油箱盖密封环","1K0.201.557.A");
    if(target==="tripo_part_0_201")return row(7,"燃油箱 · 左舵","991.201.021.04",spy?"PR 098、085 · 64 L":"PR 098");
    if(target==="tripo_part_1_201")return row(8,"燃油箱底部护板","991.201.331.00","PR 098");
    if(target==="tripo_part_2_201")return row(11,"燃油加注接管",orvr?"991.201.044.07":"991.201.044.06",orvr?"PR 664":"PR −664");
  }
  if(id===charcoal){
    if(target==="tripo_part_0"){
      if(!orvr)return row(1,"活性炭罐","991.201.221.02","PR −664");
      return row(1,"活性炭罐 · ORVR",spy?"991.201.223.06":"",
        spy?"PR 664":"PR 664 · 991.201.223.04 / 991.201.223.05，具体件号待核对","991.201.221.02");
    }
    if(target==="tripo_part_2")return row(2,"诊断泵压力开关","991.606.621.05","PR 664 · 仅此配置适用");
    if(target==="tripo_part_6")return row(6,"活性炭罐滤芯",spy?"991.201.501.02":"991.201.501.01","PR 664");
    if(target==="tripo_part_1")return row(7,"活性炭罐罩盖","991.201.861.00","PR 664");
    if(target==="tripo_part_3")return row(5,"净化空气管路",orvr?(spy?"991.201.361.06":"991.201.361.01"):"991.201.361.03",
      orvr?"PR 664":"PR 098、−664","991.201.361.03");
    if(target==="tripo_part_4"){
      const oem=orvr?"991.201.251.03":"991.201.251.00";
      return row(4,"燃油箱排气管路",oem,orvr?"PR 664":"PR 098、−664",
        sku==="981-99120125104"?"991.201.251.04":oem);
    }
  }
  if(id!==brakes||!serviceVisible(id,target,orvr,spy))return;
  if(target==="Service981__supportBridge")return row(spy?8:9,"制动硬管与助力真空管共用支架","991.355.510.02",
    spy?"兼 604-010 · 3":"兼 604-010",undefined,"604-015");
  if(target==="Service981__supportComb")return row(6,"制动助力真空管 · 多槽支架","991.355.507.50","",undefined,"604-015");
  const floor=/^Service981__supportFloor([1-6])$/.exec(target);
  if(floor)return row(7,"制动助力真空管 · 底板支架 "+floor[1],"991.355.512.02","",undefined,"604-015");
  const rear=/^Service981__supportRear([12])$/.exec(target);
  if(rear)return row(5,"制动助力真空管 · 后段支架 "+rear[1],"999.591.964.40","15 mm",undefined,"604-015");
  if(target==="tripo_part_3")return row(1,"制动助力真空管 · 前段","991.355.577.10","PR 098",undefined,"604-015");
  if(target===vacuumCenter)return row(2,"制动助力真空管 · 中段","991.355.571.02","",undefined,"604-015");
  const pumpPart=(pos:number,name:string,oem:string,info="")=>row(pos,name,oem,info,oem,"104-010");
  if(target==="Service981__vacuumPump")return pumpPart(7,"制动助力真空泵","9A1.110.090.07","气缸列 4–6");
  if(target==="Service981__vacuumOilSeal")return pumpPart(8,"真空泵小密封圈","999.701.504.40","10 × 2.5 mm");
  if(target==="Service981__vacuumDriveSeal")return pumpPart(9,"真空泵大密封圈","999.701.505.40","54 × 2.5 mm");
  if(target==="Service981__vacuumRigid")return pumpPart(13,"制动助力真空硬管 · 泵端","9A1.110.065.21");
  if(target===vacuumRear)return row(3,"制动助力真空管 · 后段","981.355.575.02","",undefined,"604-015");
  const joint=(pos:number,name:string,oem:string,info="")=>row(spy?pos+1:pos,name,oem,info,oem,"702-000");
  if(target==="Service981__clutchMaster")return row(13,"离合器主动缸","991.423.171.00","PR 480 · 含集成开关",undefined,"702-008");
  if(target==="Service981__clutchHead")return row(3,"离合器踏板 · 上臂","991.423.039.01","PR 098 / 480 · 与内饰离合器踏板同件",undefined,"702-000");
  if(target==="Service981__pedalCarrier")return row(1,"踏板轴承座","991.423.065.01","PR 098",undefined,"702-000");
  if(target==="Service981__pedalPivot")return joint(4,"制动踏板轴承螺栓","991.423.283.00","PR 098");
  if(spy&&(target==="Service981__clutchSleeveL"||target==="Service981__clutchSleeveR"))
    return row(7,"离合器踏板衬套 · "+(target.endsWith("L")?"左":"右"),"7PP.721.113","PR 480",undefined,"702-000");
  if(target==="Service981__pedalSleeves")return joint(6,"制动踏板衬套（2 件）",spy?"7PP.721.113":"7PP.721.113.A",
    spy?"PR 480":"PR 250 · 自 2013-11-06，早期为 7PP.721.113");
  if(target==="Service981__pedalLock")return row(spy?16:"−","制动踏板防松垫片","999.166.092.01",
    spy?"KL 16":"KL 16 · 随轴承螺栓列出，无独立图位",undefined,"702-000");
  if(target==="Service981__pedalHead")return joint(3,"制动踏板 · 上臂",spy?"991.423.041.01":"991.423.041.21",
    "踏板一体件 · 与内饰制动踏板同件");
  if(target==="Service981__rodSupport")return joint(11,"制动踏板推杆支座","1J0.721.165");
  if(target==="Service981__rodCup")return joint(12,"推杆支座轴瓦","955.423.341.00");
  const seat=reservoirSeats.find(([key])=>key===target);
  if(seat)return row(spy?7:6,"制动液补偿罐密封套 · "+seat[2],spy?"996.355.901.01":"970.355.922.00");
  if(target===masterSeal)return row(9,"制动主缸与助力器密封圈","993.355.212.00");
  if(target==="tripo_part_0")return row(spy?6:4,"制动助力器（大力鼓）","991.355.125.28",spy?"":"2014-01-21 起");
  if(target==="tripo_part_1")return row(spy?2:1,"制动液补偿罐",spy?"991.355.013.02":"991.355.013.01","","991.355.013.02");
  if(target===capName)return row(spy?4:2,"补偿罐锁紧盖",spy?"5Q0.611.349.B":"958.355.351.00",spy?"PR −553":"");
  if(target==="tripo_part_2")return row(spy?13:5,"制动主缸",spy?"991.355.130.29":"981.355.130.27",spy?"":"2014-01-21 起","991.355.130.29");
  if(target==="tripo_part_6")return row(spy?11:12,"制动助力器防尘罩","970.355.969.00");
}

function datum(x:number,y:number,z:number,angle:number,scale=1,tilt=0){
  return new THREE.Matrix4().makeRotationY(angle).premultiply(new THREE.Matrix4().makeRotationX(tilt))
    .scale(new THREE.Vector3(scale,scale,scale)).setPosition(x/1000,y/1000,z/1000);
}

function fit(m:THREE.Mesh,basis:THREE.Matrix4,...layers:Layer[]){
  install(m,layers.map(([, ...parts])=>parts),false,basis);
  m.userData.serviceColors=layers.map(([color])=>color);
}

function canister([body,cover,pump,purge,vent,filter]:THREE.Mesh[]){
  const datumAt=(x:number,y:number,z:number)=>datum(x,y,z,-2.6415);
  const pose=datumAt(-6.4,408.34,1284.35);
  const housing=(depth:number)=>cast(outline([[-62,-80],[62,-80],[62,31],[37,72],[-36,72],[-62,45]],23),depth,3,8)
    .rotateY(Math.PI/2).translate(-9,414,1286);
  const bands:Geo[]=[];
  for(const x of [-91,-16,59]){
    bands.push(housing(7).scale(1,1.035,1.045).translate(x+9,-14.49,-57.87));
    for(const sign of [-1,1])bands.push(between([x,441,1350],[x+30*sign,344,1350],3.4));
  }
  fit(body,pose,[nylon,housing(275),...bands,
    between([127,443,1286],[145,443,1286],34,31),
    between([127,389,1286],[144,389,1286],21,14),
    between([-146,399,1286],[-169,399,1286],15,10)],
    [rubber,between([144,389,1286],[175,389,1286],9),between([145,443,1286],[174,443,1286],8),
      between([167,389,1286],[178,389,1286],12),between([-177,399,1286],[-165,399,1286],12)]);
  fit(cover,datumAt(-63.74,302.89,1265.74),[nylon,deck([[-123,1237],[14,1237],[14,1335],[-123,1335]],308,34,[],12,4)]);
  fit(filter,datumAt(-57.91,326.88,1265.93),[0x787d79,deck([[-126,1235],[16,1235],[16,1337],[-126,1337]],329,10,[],7,1)]);
  const dp=datumAt(1411.13,386.29,1047.6);
  fit(pump,dp,[rubber,refit(pump,(x,y,z)=>[-220+(x-1411)*.7,407+(y-386)*.7,1285+(z-1048)*.7],dp),
    between([-198,399,1286],[-177,399,1286],10)]);
  const route:THREE.Vector3Tuple[]=[
    [-232,387,1210],[-275,397,1190],[-357,387,1170],[-381,311,1121],[-392,245,1070],[-381,161,988],
    [-329,143,935],[-301,108,848],[-267,86,776],[-212,85,709],[-92,86,681],[-42,114,661],[44,126,628],[70,115,551],[75,100,445]
  ];
  fit(purge,datum(71.86,289.01,991.97,-2.6415,1,.0806),
    [rubber,brakeTube([[-174,399,1286],[-198,389,1286],...route],6)],
    [rubber,brakeTube([[-220,410,1284],...route],6)]);
  purge.userData.orvrRoutes=true;
  const branches=tankBreather();
  fit(vent,datumAt(-158.14,255.72,1091.1),
    [rubber,...canisterInlet(false),...branches],[rubber,...canisterInlet(true),...branches]);
  vent.userData.orvrRoutes=true;
}

const tankPort:RoutePoint=[-22,365,1078];
const fillerMouth:RoutePoint=[-735,542,822],fillerAxis:RoutePoint=[-766,567,810];

function fuelFlange():Layer[]{
  const lid=new THREE.Shape().absarc(0,0,66,0,2*Math.PI,false);
  const ports=[[-24,-20,9],[4,-25,6]];
  for(const [x,z,r] of ports)lid.holes.push(new THREE.Path().absarc(x,z,r-2,0,2*Math.PI,true));
  const plate:Geo[]=[cast(lid,5,1,32).rotateX(Math.PI/2).translate(0,8.5,0),
    axisTube([0,0,0],[0,1,0],[[-10,56],[-10,58],[-8,59],[5,59],[6,62],[8,62],[8,55],[-8,55]]),
    axisTube([0,0,0],[0,1,0],[[10,63],[10,66],[12,66],[13,65],[13,64]])];
  for(const [x,z,r] of ports){
    plate.push(axisTube([x,0,z],[x,1,z],[[-22,r-3],[-22,r],[-19,r+1],[-17,r],[-10,r],[-9,r+2],
      [12,r+2],[14,r+1],[15,r],[31,r],[32,r+.8],[34,r+.8],[35,r],[35,r-3]]));
  }
  for(const [x,z,w,h] of [[-7,30,51,17],[30,6,19,13]]){
    const slot=(a:number,b:number)=>outline([[-a,-b],[a,-b],[a,b],[-a,b]],b*.78);
    const wall=slot(w/2,h/2);
    wall.holes.push(new THREE.Path(slot(w/2-2,h/2-2).getPoints(6).reverse()));
    plate.push(cast(wall,15,.45,6).rotateX(Math.PI/2).translate(x,18,z),
      deck([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],-7,27,[],3,.75).translate(x,0,z));
  }
  plate.push(deck([[28,-18],[47,-18],[48,-6],[40,5],[29,5]],-8,29,[],3,.75));
  return [[0xd4d0bd,...plate]];
}

function fuelPump():Layer[]{
  const turn=(profile:THREE.Vector2Tuple[])=>axisTube([-15,0,0],[-15,1,0],profile);
  const cup:Geo[]=[turn([[-205,0],[-205,17],[-212,17],[-212,38],[-210,42],[-206,43],[-130,43],
    [-129,44],[-124,44],[-123,42],[-123,39],[-202,39],[-205,37],[-205,21],[-200,19],[-200,0]])];
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const fin=outline([[37,-211],[41,-211],[44,-205],[44,-186],[42,-182],[40,-186]],1.5);
    cup.push(cast(fin,3,.38).rotateY(a).translate(-15,0,0));
  }
  const motor=turn([[-204,0],[-204,32],[-193,35],[-129,35],[-126,37],[-121,37],[-119,35],
    [-74,35],[-68,34],[-62,31],[-58,26],[-55,18],[-54,8],[-54,0]]);
  for(let i=0;i<6;i++){
    const rad=i*Math.PI/3;
    cup.push(cast(outline([[33,-142],[42,-142],[42,-126],[39,-116],[33,-112]],2),4,.45)
      .rotateY(rad).translate(-15,0,0));
  }
  const hoses:Geo[]=[];
  for(const [x,z,r] of [[-24,-20,5],[4,-25,3.5]]){
    hoses.push(brakeTube([[x,-19,z],[x,-31,z],[x-10,-38,z-16],[x-16,-46,z-21],
      [x-15,-62,z-19],[x-6,-65,z-9],[x,-66,z+12]],r));
  }
  return [[0xcac5ab,...cup],[0x969995,motor],[nylon,...hoses]];
}

function fuelSender():Layer[]{
  const stem=outline([[31,-21],[46,-21],[46,-43],[43,-53],[43,-190],[45,-196],
    [43,-202],[34,-202],[32,-196],[35,-188],[35,-56],[31,-45]],2);
  const pivot=outline([[-29,-12],[-26,-21],[-7,-23],[5,-19],[13,-10],[13,10],
    [4,16],[-18,15],[-29,6]],4);
  const shell=cast(pivot,13,1).rotateY(-Math.PI/2).translate(39,-78,-20);
  const arc=axisTube([39,-78,-31],[40,-78,-31],[[-10,0],[-10,7],[-8,9],[8,9],[10,7],[10,0]]);
  const arm=brakeTube([[48,-78,-31],[53,-78,-31],[54,-98,-45],[52,-151,-60],
    [49,-191,-68],[46,-205,-87],[45,-206,-111]],1.55);
  const float=deck([[23,-129],[62,-129],[66,-125],[66,-99],[61,-96],[23,-96]],-206,13,[],5,2);
  const rails:Geo[]=[];
  for(const x of [35,43])rails.push(between([x,-43,-15],[x,-195,-15],1.8));
  return [[nylon,cast(stem,9,.8).translate(0,0,-10),shell,arc,...rails],[steel,arm],[0x555956,float]];
}

const fillerJoint:RoutePoint=[-292,292,990],jointAxis:RoutePoint=[-355,318,993];

function neckFrame(){
  const y=new THREE.Vector3(...fillerAxis).sub(new THREE.Vector3(...fillerMouth)).normalize();
  const z=new THREE.Vector3(0,0,1).cross(y).normalize();
  return new THREE.Matrix4().makeBasis(y.clone().cross(z),y,z).setPosition(...fillerMouth);
}

function breatherTube(path:RoutePoint[],radius:number){
  const curve=new StationCurve(path.map(p=>new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve,5*(path.length-1),radius,14);
}

function breatherEnd(at:RoutePoint,toward:RoutePoint,profile:THREE.Vector2Tuple[]){
  const axis=new THREE.Vector3(...toward).sub(new THREE.Vector3(...at)).normalize();
  const turn=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  const ring=[...profile,profile[0]].map(([t,r])=>new THREE.Vector2(r,t));
  return new THREE.LatheGeometry(ring,20).applyQuaternion(turn).translate(...at);
}

function canisterInlet(orvr:boolean){
  const sleeve=breatherEnd([159,389,1286],[160,389,1286],[
    [0,9],[0,14],[1,15],[6,15],[7,14],[12,14],[13,15],[17,15],[18,13],
    [22,13],[24,11],[27,11],[28,10],[28,6.6],[19,6.6],[19,12],[8,12],[8,9]]);
  const outlet:RoutePoint[]=orvr?[[187,389,1286],[209,389,1286],[237,388,1273],[243,388,1244]]:
    [[187,389,1286],[195,389,1286],[205,389,1278],[207,389,1256]];
  const elbow=breatherTube([...outlet,[205,390,1210],[184,395,1176],[163,405,1135],[144,413,1107],[123,413,1107]],7);
  return [sleeve,elbow];
}

function fillerVentSpigot(){
  const boss=breatherEnd([0,-59,0],[1,-59,0],[[16,4],[16,12],[21,12],[24,11],[25,9],[29,9],[30,7],[30,4]]);
  const elbow=breatherTube([[30,-59,0],[36,-59,0],[41,-64,0],[41,-73,0],[41,-88,0]],5);
  return [boss,elbow].map(g=>g.applyMatrix4(neckFrame()));
}

function tankBreather(){
  const tee=breatherEnd([123,413,1107],[122,413,1107],[[0,6.6],[0,10],[2,11],[30,11],[32,10],[32,6.6]]);
  const flange=breatherEnd([-46,381,1058],[-46,382,1058],[
    [0,9],[0,13],[1,14],[5,14],[6,12],[12,12],[13,13],[16,13],[17,12],
    [20,12],[21,11],[23,11],[25,9],[25,6.6],[19,6.6],[19,9],[16,10],[15,10],[14,9]]);
  const hose=breatherTube([[91,413,1107],[69,414,1106],[46,430,1082],[27,442,1040],
    [8,443,1023],[-13,443,1029],[-38,443,1050],[-46,435,1058],[-46,418,1058],[-46,406,1058]],7);
  const cuff=breatherEnd([-38,443,1050],[-13,443,1029],[[2,6],[2,8],[4,9.5],[6,9.5],[7,8.5],
    [10,8.5],[11,9.5],[13,9.5],[14,8.5],[17,8.5],[18,9.5],[20,9.5],[22,8],[22,6]]);
  const frame=neckFrame();
  const local=(y:number):RoutePoint=>new THREE.Vector3(41,y,0).applyMatrix4(frame).toArray();
  const fork=breatherEnd([104,413,1116],[104,413,1117],[[0,4],[0,7],[8,7],[10,6],[12,6],[13,4]]);
  const branch=breatherTube([[104,413,1129],[104,413,1140],[91,411,1150],[16,399,1163],
    [-98,389,1160],[-208,379,1136],[-314,372,1066],[-439,387,1022],
    [-516,414,995],[-568,414,933],[-604,440,915],local(-133),local(-108)],4);
  const neck=breatherEnd([41,-78,0],[41,-79,0],[[0,5],[0,9],[2,10],[7,10],[8,9],[14,9],[16,7],
    [19,7],[20,6],[22,6],[23,7],[25,7],[26,6],[28,6],[30,3.7],[10,3.7],[10,5]]).applyMatrix4(frame);
  return [tee,flange,hose,cuff,fork,branch,neck];
}

function fillerBracket(){
  const plate=deck([[-55,-20],[-53,-29],[-44,-33],[44,-33],[53,-29],[55,-20],
    [52,-13],[37,-10],[31,17],[16,31],[-16,31],[-31,17],[-37,-10],[-52,-13]],
    -34,4,[[-44,-21,4],[44,-21,4],[0,0,23.5]],4,.65,10);
  return plate.applyMatrix4(neckFrame());
}

function fillerCoupling(){
  const profile:THREE.Vector2Tuple[]=[[-2,18],[-2,20],[-1,21.5],[11,21.5],
    [12,22],[13,24],[15,25],[18,25],[18.8,24.3],[20,24.3],[21,25],[62,25],
    [63,24.3],[64.2,24.3],[65,25],[68,25],[70,24],[71,22],[72,21.5],[85,21.5],
    [86,21],[86,18],[65,18],[61,20],[22,20],[18,18]];
  return axisTube(fillerJoint,jointAxis,profile);
}

function capLetters(){
  const paths=[
    "00 06 86 82 22 20","00 06 86 80","00 06 86 83 53 80 60 33 23 20",
    "00 01 61 62 02 06 86 85 25 24 84 80","00 06 86 85 25 21 81 80",
    "00 06 26 24 64 66 86 80 60 62 22 20","00 06 86 85 25 24 74 72 22 21 81 80",
  ];
  const glyphs=paths.map((path,i)=>{
    const ring=(points:string)=>points.split(" ").map(v=>new THREE.Vector2(i*6.6+Number(v[0])*.7,Number(v[1])*.7));
    const shape=new THREE.Shape(ring(path));
    if(i===1)shape.holes.push(new THREE.Path(ring("21 61 65 25")));
    if(i===0||i===2)shape.holes.push(new THREE.Path(ring("24 64 65 25")));
    return shape;
  });
  return new THREE.ShapeGeometry(glyphs).translate(-22.6,-2.1,0).rotateX(-Math.PI/2).translate(0,38.1,0);
}

function fillerCap(xyb:boolean):Layer[]{
  const turn=(profile:THREE.Vector2Tuple[])=>axisTube([0,0,0],[0,1,0],profile);
  const plug=turn([[-23,0],[-23,9],[-21,15],[-18,18],[-8,18],[-7,19],
    [4,19],[5,21],[5,31],[6,34],[10,34],[11,32],[13,32],[14,34],[16,34],[16,0]]);
  const band=turn([[10,32],[10,35],[11,36],[13,36],[14,35],[14,32]]);
  const tether=brakeTube([[-34,12,0],[-44,11,1],[-57,4,4],[-64,-12,8],
    [-62,-25,5],[-54,-29,-5],[-49,-30,-17]],1.9);
  const eye=axisTube([-44,-32,-21],[-44,-31,-21],[[0,4],[0,7],[1,7.8],[3,7.8],[4,7],[4,4]]);
  const face=turn(xyb?[[15,0],[15,35],[16,37],[20,37],[21,36],[22,32],[22,28],[21,27],[21,0]]:
    [[15,0],[15,34],[17,35],[19,34],[20,31],[20,26],[21,25],[21,0]]);
  const grip=outline(xyb?[[-31,20],[-29,33],[-25,37],[25,37],[29,33],[31,20]]:
    [[-31,19],[-29,27],[-23,32],[-10,34],[10,34],[23,32],[29,27],[31,19]],4);
  const handle=cast(grip,xyb?19:22,xyb?1:2,7);
  const layers:Layer[]=[[rubber,plug,band,tether,eye],[xyb?steel:nylon,face,handle]];
  if(xyb)layers.push([rubber,capLetters()]);
  const frame=neckFrame();
  for(const [, ...parts] of layers)for(const part of parts)part.applyMatrix4(frame);
  return layers;
}

function frontFuelLine(purge:boolean):Layer[]{
  const radius=purge?6:4;
  const route:RoutePoint[]=purge?[
    [181,443,1286],[220,443,1286],[220,443,1196],[189,428,1140],[181,427,1010],
    [105,411,967],[105,321,949],[95,257,876],[95,247,797],[95,146,739],
    [79,92,703],[79,84,590],[58,84,502],[58,84,-294],[73,95,-337],
    [73,148,-399],[101,150,-441],[144,208,-493],[156,208,-550],[216,208,-550]
  ]:[
    [-18,405,1053],[-18,419,1053],[50,419,1014],[67,403,971],[67,317,945],
    [57,250,873],[57,244,793],[57,143,738],[41,92,696],[41,84,579],
    [36,84,507],[36,84,-296],[50,94,-333],[50,117,-388],[64,117,-403],
    [64,183,-449],[95,183,-475],[122,232,-495],[138,232,-537],[216,232,-537]
  ];
  const points=route.map(p=>new THREE.Vector3(...p));
  const stations=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const trim=Math.min(30,b.distanceTo(a)*.46,b.distanceTo(c)*.46);
    const corner=new THREE.QuadraticBezierCurve3(b.clone().lerp(a,trim/b.distanceTo(a)),b,
      b.clone().lerp(c,trim/b.distanceTo(c)));
    stations.push(...corner.getPoints(5));
  }
  stations.push(points[points.length-1]);
  const pipe=new THREE.TubeGeometry(new StationCurve(stations),stations.length-1,radius,12);
  const socket=purge?axisTube([159,443,1286],[160,443,1286],
    [[0,8],[0,11],[1,12],[4,12],[5,11],[10,11],[11,12],[14,12],[15,10],[19,10],[22,7],[22,6],[16,6],[15,8]]):
    axisTube([-18,381,1053],[-18,382,1053],
      [[0,6],[0,10],[1,11],[5,11],[6,10],[14,10],[15,11],[18,11],[19,9],[22,9],[24,7],[24,4],
       [19,4],[19,6],[16,7],[15,7],[14,6]]);
  const [x,y,z]=route[route.length-1];
  const end=axisTube([x,y,z],[x+1,y,z],[[0,radius-1],[0,radius+1],[2,radius+1],[4,radius],
    [10,radius],[11,radius+1.5],[13,radius+1.5],[14,radius],[26,radius],[28,radius-.5],[28,radius-1]]);
  return [[nylon,pipe],[rubber,socket],[steel,end]];
}

function pumpController():Layer[]{
  const rim:THREE.Vector2Tuple[]=[[-31,-24],[-27,-28],[26,-28],[32,-23],[32,23],[26,28],[-27,28],[-31,24]];
  const shell=deck(rim,-13,19,[],5,1.6);
  const lid=deck(rim,-2.9,3.6,[],4,.7);
  const seam=deck([[-34,-26],[-29,-30],[28,-30],[34,-24],[34,24],[28,30],[-29,30],[-34,26]],-5,2,[],5,.48);
  const ears:Geo[]=[];
  for(const side of [-1,1]){
    const tab=outline([[-15,26],[14,26],[10,38],[6,44],[-7,44],[-11,40]],5);
    tab.holes.push(side<0?new THREE.Path().absarc(0,36,3.65,0,Math.PI*2,true):
      new THREE.Path(outline([[-5,32.4],[5,32.4],[5,39.6],[-5,39.6]],3.6).getPoints(6).reverse()));
    const ear=cast(tab,4.5,.45,6).rotateX(Math.PI/2).translate(0,-2.25,0);
    if(side<0)ear.rotateY(Math.PI);
    ears.push(ear);
  }
  const fins=Array.from({length:8},(_,i)=>cast(outline([[-32,-6],[-37,-6],[-36,-21],[-32,-22]],1),
    2.3,.35,2).translate(0,0,(i-3.5)*6));
  const socket=outline([[-22,-6],[22,-6],[22,-18],[18,-23],[-18,-23],[-22,-18]],4);
  socket.holes.push(new THREE.Path(outline([[-19.8,-8],[19.8,-8],[19.8,-17],[16.5,-21],[-16.5,-21],[-19.8,-17]],3)
    .getPoints(4).reverse()));
  const mouth=cast(socket,18,.42).rotateY(Math.PI/2).translate(41,-.3,2);
  const latch=cast(outline([[34,-22],[46,-22],[46,-25],[43,-26],[39,-24],[34,-24]],.8),11,.3,2).translate(0,0,2);
  const keys=[-12,12].map(z=>cast(outline([[33,-8],[49,-8],[49,-9],[47,-10],[33,-10]],.6),2,.25,2).translate(0,0,z+2));
  const blades=[-14,-7,0,7,14].map(z=>cast(outline([[33,-16],[44,-16],[45,-14],[33,-14]],.45),
    .9,.18,2).translate(0,0,z+2));
  return [[rubber,shell,mouth,...keys,...fins],[nylon,lid,seam,latch,...ears],[0xb99660,...blades]];
}

function batteryCase(length:number):Layer[]{
  const end=length/2;
  const slab=(a:number,b:number,c:number,d:number,y:number,h:number,r=3,e=.6)=>
    deck([[a,c],[b,c],[b,d],[a,d]],y,h,[],r,e,3);
  const base=slab(1-end,end-1,-86.5,86.5,5.25,10.5,6,1);
  const body=slab(8-end,end-8,-79,79,82,149,6,1.3);
  const rim=slab(3-end,end-3,-84,84,155,7,5,1);
  const lid=slab(4-end,end-4,-83,83,164,12,5,1.3);
  const cap=deck([[6-end,-31],[60-end,-31],[60-end,-81],[end-60,-81],[end-60,-31],
    [end-6,-31],[end-6,80],[6-end,80]],179,18,[],5,1.4);
  const ribs:Geo[]=[],handles:Geo[]=[],poles:Geo[]=[];
  for(const side of [-1,1]){
    const x=side*(end-30);
    poles.push(between([x,171,-57],[x,190,-57],side<0?9.8:8.9,side<0?8.9:8));
    ribs.push(between([x,169,-57],[x,172,-57],15,13));
    const mark=slab(x-6,x+6,-18,-16,188.5,1.5,1,.25);
    handles.push(mark);
    if(side<0)handles.push(slab(x-1,x+1,-23,-11,188.5,1.5,1,.25));
    const hinge=Math.min(52,end-82);
    const path:THREE.Vector2Tuple[]=[[hinge,-75],[end-62,-75],[end-62,-67],[hinge+8,-67],[hinge+8,66],
      [end-32,66],[end-32,74],[hinge,74]];
    handles.push(deck(path.map(([u,z])=>[side*u,z]),188,4,[],3,.6));
    for(let i=1;i<6;i++){
      const u=(length-22)*(i/6-.5);
      ribs.push(slab(u-1.3,u+1.3,79,82,81,141,1,.35).translate(0,0,side<0?-161:0));
    }
    ribs.push(slab(-end+11,end-11,-3,3,143,4,1,.5).translate(0,0,side*80));
  }
  return [[rubber,base,body,rim,...ribs],[0x30363b,lid,cap],[0x51565b,...handles],[steel,...poles]];
}

function batteryRail():Layer[]{
  const shoe=deck([[-8,-67],[4,-65],[7,-42],[11,-28],[11,27],[7,43],[4,65],[-8,67]],
    3,3,[[0,0,4.3]],5,.55,7);
  const lip=cast(outline([[-19,16.5],[-15,16.5],[-9,4],[-5,4],[-12,19],[-19,19]],1.1),125,.5);
  const folds=[-45,45].map(z=>cast(outline([[-12,13],[-5,4],[2,4],[-11,17]],1.4),4,.45).translate(0,0,z));
  return [[0x747a7d,shoe,lip,...folds]];
}

function batteryBar():Layer[]{
  const spine=cast(outline([[-115,190.5],[-88,190.5],[-80,195.9],[78,195.9],[91,190],
    [99,181],[99,125],[103,125],[103,183],[93,194],[79,200],[-81,200],[-90,194.5],[-115,194.5]],4),
    29,.4).rotateY(-Math.PI/2);
  openBush(spine,0,-105,4.6);
  const tab=cast(outline([[-14,129],[-14,110],[-10,104],[10,104],[14,110],[14,129]],4),4,.55);
  tab.translate(0,0,101);
  openBush(tab,0,115,4.6,true);
  const rib=cast(outline([[81,199],[91,193],[102,182],[102,147],[106,144],[106,184],[93,197],[82,203]],3),
    12,.6).rotateY(-Math.PI/2);
  const pad=deck([[-12,34],[12,34],[12,57],[-12,57]],202,4,[],3,.6);
  const seats=[-51,51].map(z=>deck([[-13,z-10],[13,z-10],[13,z+10],[-13,z+10]],194.5,2,[],2,.4));
  return [[0x555d64,spine,tab,rib,pad],[rubber,...seats]];
}

function batteryCarrier():Layer[]{
  const blank=outline([[-201,93],[-199,81],[-187,53],[-187,-87],[-178,-98],[172,-98],
    [191,-84],[201,-47],[201,20],[191,65],[184,96],[167,103],[148,89],
    [37,89],[27,96],[-23,96],[-34,89],[-174,89],[-184,103],[-199,102]],7);
  for(const [x,z,r] of [[-190,91,4.7],[172,90,4.7],[72,-58,4.7],[114,-58,4.7],
      [-147,26,5.8],[111,0,4.3],[148,0,4.3],[186,0,4.3]])
    blank.holes.push(new THREE.Path(new THREE.Path().absarc(x,z,r+.45,0,Math.PI*2,true).getPoints(10)));
  const edge=deck([[-185,50],[-185,-84],[-174,-95],[168,-95],[181,-85],[181,-79],
    [168,-91],[-171,-91],[-181,-81],[-181,42]],10,17,[],6,.7);
  const rail=cast(outline([[-155,10],[-141,23],[121,23],[135,10]],4),4,.65).translate(0,0,-93);
  const press=(p:THREE.Vector2Tuple[])=>{
    blank.holes.push(new THREE.Path(outline(p,10).getPoints(3).reverse()));
    return deck(p,3.5,4,[],10,1.65,3);
  };
  const bead=press([[-168,42],[-168,-12],[-160,-25],[-160,-58],[-136,-70],[-86,-70],
    [-76,-77],[-54,-77],[-45,-68],[43,-68],[43,-44],[12,-44],[0,-31],[-11,-31],
    [-23,-44],[-122,-44],[-130,-28],[-130,-12],[-144,5],[-144,10],[-113,10],
    [-106,-13],[-63,-13],[-51,-1],[-51,23],[-72,23],[-82,8],[-98,8],[-110,31],[-131,31],[-135,15],[-154,15],[-161,26],[-160,42]]);
  const foot=press([[-167,71],[-164,48],[145,48],[162,62],[155,72]]);
  const center=press([[-28,-24],[34,-24],[51,-15],[51,11],[-28,11]]);
  const rim=press([[138,-70],[169,-70],[182,-55],[177,-37],[138,-37]]);
  const panel=cast(blank,3,.45,3).rotateX(Math.PI/2);
  const fence=deck([[-149,-76],[-145,-76],[-145,67],[-149,67]],17,23,[],2,.7);
  const flange=deck([[-173,-68],[-164,-80],[-146,-80],[-146,69],[-168,69],[-173,58]],
    7,3,[[-160,-55,3.4],[-160,55,3.4]],6,.55,4);
  const gussets=[-71,-14,34].map(z=>cast(outline([[-167,8],[-148,8],[-148,26]],2),2,.4).translate(0,0,z));
  return [[0x40454a,panel,edge,rail,bead,foot,center,rim],[nylon,fence,flange,...gussets]];
}

function nvldBracket():Layer[]{
  const flat=outline([[-43,-20],[43,-20],[43,16],[31,16],[31,32],[-31,32],[-31,16],[-43,16]],2);
  const arms:Geo[]=[];
  for(const side of [-1,1]){
    const slot=(x:number,z:number,w:number,h:number)=>outline([[x-w,z-h],[x+w,z-h],[x+w,z+h],[x-w,z+h]],1.5);
    for(const hole of [slot(side*34,-2,4,12),slot(side*22,25,3.5,5)])
      flat.holes.push(new THREE.Path(hole.getPoints(2).reverse()));
    const ear=deck([[44,-19],[56,-17],[68,-10],[71,-3],[69,8],[61,14],[44,15]],
      -2.5,2,[[58,0,3.4]],7,.4,8);
    const fold=cast(outline([[41,-9.9],[43,-9.9],[46,-2.8],[46,-1.7],[44,-1.7],[41,-8]],1),
      34,.4).translate(0,0,-2);
    if(side<0){ear.rotateY(Math.PI);fold.rotateY(Math.PI);}
    arms.push(ear,fold);
  }
  return [[steel,cast(flat,2,.35,3).rotateX(Math.PI/2).translate(0,-9,0),...arms]];
}

function nvldSensor():Layer[]{
  const casing=(w:number,h:number,y:number,d:number)=>
    deck([[-w,-h],[w,-h],[w,h],[-w,h]],y,d,[],4,.55);
  const socket=outline([[-16,-28],[-12,-33],[12,-33],[16,-28],[16,-18],[-16,-18]],3);
  socket.holes.push(new THREE.Path(outline([[-13,-27],[-10,-30],[10,-30],[13,-27],[13,-21],[-13,-21]],2).getPoints(3).reverse()));
  const webs=[-11,0,11].map(x=>cast(outline([[-7,-24],[-17,-33],[-23,-33],[-23,-23]],1),2,.35)
    .rotateY(Math.PI/2).translate(x,0,0));
  const clips=[-1,1].flatMap(s=>[
    deck([[31,-9],[34,-9],[34,6],[31,6]].map(([x,z]):THREE.Vector2Tuple=>[x*s,z]),-11,9,[],1,.3),
    breatherEnd([18*s,-25,0],[18*s,-24,0],[[0,1.45],[0,2.7],[.4,3.1],[1.5,3.1],[1.5,1.45]])
  ]);
  return [[rubber,casing(30,20,-17.5,13),casing(32,22,-11.3,2.6),...clips],
    [nylon,cast(socket,24,.5,5).translate(0,0,30),casing(15,4,-25,13).translate(0,0,19),
      casing(5,5,-33,2).translate(0,0,32),...webs]];
}

function fuseFace(shape:THREE.Shape,x:number,depth:number){
  return cast(shape,depth,.2,5).rotateY(-Math.PI/2).translate(x,0,0);
}

function batteryFuseBox():Layer[]{
  const back=outline([[-11,-11],[48,-11],[48,-64],[44,-68],[39,-68],[36,-64],
    [3,-64],[0,-68],[-7,-68],[-11,-64]],2);
  const divider=(z:number)=>cast(outline([[-31,-11],[-48,-11],[-48,-71],[-42,-71],[-39,-67],
    [-34,-67],[-34,-50],[-31,-46]],1.5),2,.3).translate(0,0,z);
  const top=deck([[-48,-11],[-29,-11],[-29,49],[-48,49]],-10,2,[],2,.3);
  const tongue=deck([[-36,-8],[-17,-8],[-8,-13],[8,-13],[14,-7],[14,7],[8,13],[-8,13],
    [-17,8],[-36,8]],-6,2,[[0,0,9.3]],4,.3,12);
  const bridge=cast(outline([[-37,-6],[-35,-5],[-35,-14],[-37,-14]],.7),16,.25);
  const feed=outline([[-8,-13],[8,-13],[12,-17],[43,-17],[45,-20],[45,-29],[-7,-29]],2);
  const seats=[0,19,38].map(z=>{
    feed.holes.push(new THREE.Path().absarc(z,-24,3,0,Math.PI*2,true));
    const seat=outline([[-7,-47],[7,-47],[7,-62],[4,-64],[-7,-64]],2);
    seat.holes.push(new THREE.Path().absarc(0,-54,3,0,Math.PI*2,true));
    return fuseFace(seat,-36,3).translate(0,0,z);
  });
  const lid=fuseFace(outline([[-12,-9],[-9,-9],[-9,-1],[10,-1],[10,-9],[50,-9],
    [50,-72],[47,-74],[-12,-74]],2),-49,2.4);
  const ribs=[-19,-43].map(y=>fuseFace(outline([[-5,-3],[42,-3],[42,3],[-5,3]],1.6),-51,2)
    .translate(0,y,0));
  const edges=[-11,49].map(z=>cast(outline([[-50,-10],[-39,-10],[-39,-17],[-47,-19],
    [-47,-25],[-39,-25],[-39,-57],[-47,-59],[-47,-65],[-39,-65],[-39,-72],[-50,-72]],1),1.8,.25)
    .translate(0,0,z));
  return [[rubber,fuseFace(back,-31,7),top,...[-10,9.5,28.5,48].map(divider)],
    [0xb6a58e,tongue,bridge,fuseFace(feed,-36,3),...seats],[nylon,lid,...ribs,...edges]];
}

function batteryFuse(high:boolean):Layer[]{
  const strip=outline([[-6,-20],[6,-20],[6,-8],[4,-5],[4,5],[6,8],[6,20],[-6,20],
    [-6,8],[-4,5],[-4,-5],[-6,-8]],2);
  for(const y of [-15,15])strip.holes.push(new THREE.Path().absarc(0,y,3,0,Math.PI*2,true));
  const sleeve=outline([[-7,-7],[7,-7],[7,7],[-7,7]],1.4);
  const ridge=outline([[-7,-1],[7,-1],[7,2],[-7,2]],.8);
  return [[steel,fuseFace(strip,-38.2,1.4)],[high?0x473b32:0x414953,
    fuseFace(sleeve,-39.7,4.4),fuseFace(ridge,-42.6,1.8)]];
}

function powerDistributor(add:(name:string,at:RoutePoint,...layers:Layer[])=>THREE.Mesh){
  const plane=new THREE.Matrix4().makeRotationX(.615).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  const mount=(key:string,...layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const g of parts)g.applyMatrix4(plane);
    add("Distributor"+key,[-304,205,810],...layers);
  };
  type Point=THREE.Vector2Tuple;
  const plate=(points:Point[],z:number,h:number,r=2,holes:RoutePoint[]=[])=>{
    const profile=outline(points,r);
    for(const [u,v,bore] of holes)profile.holes.push(new THREE.Path().absarc(u,v,bore+.35,0,Math.PI*2,true));
    return new THREE.ExtrudeGeometry(profile,{depth:h-.7,bevelSize:.35,bevelThickness:.35,
      bevelSegments:1,curveSegments:holes.length?8:2}).translate(0,0,z-h/2+.35);
  };
  const pad=(l:number,b:number,r:number,t:number,z:number,h:number,holes:RoutePoint[]=[])=>
    !holes.length&&Math.min(r-l,t-b)<3
      ?new THREE.BoxGeometry(r-l,t-b,h).translate((l+r)/2,(b+t)/2,z)
      :plate([[l,b],[r,b],[r,t],[l,t]],z,h,2,holes);
  const ears=[[-159,-14],[-57,84],[-57,-84]].map(([x,y])=>
    pad(x-8.5,y-10,x+8.5,y+10,-32,9,[[x,y,3.4]]));
  const socket=plate([[-152,-77],[22,-77],[22,75],[-23,75],[-28,67],[-35,67],[-38,77],
    [-149,77],[-152,71]],-40,6,4);
  const side=plate([[-152,73],[-152,-77],[22,-77],[22,-74],[-149,-74],[-149,73]],-20,34);
  const channels=Array.from({length:12},(_,i)=>i*12-66);
  const seats=channels.map(y=>pad(7,y-.8,22,y+.8,-22,30));
  const posts=[-133,-104].map(x=>pad(x-12,51,x+12,73,-11,4,[[x,62,4.3]]));
  const bridge=pad(-148,48,-90,75,-25,24,[[-133,62,4.3],[-104,62,4.3]]);
  const rails=[-147,-105,-65].map(x=>pad(x,-72,x+2,12,-27,20));
  rails.push(pad(-23,-72,-21,73,-20,34));
  const sockets=[pad(-61,-69,-29,-33,-32,10),
    pad(-148,-73,-65,-70,-27,20),pad(-89,71,-39,75,-20,34)];
  const contacts:Geo[]=[];
  for(const [pos,,,rows] of distributorLinks){
    const low=rows[0]-5,high=rows[rows.length-1]+5,mid=(low+high)/2;
    const input:RoutePoint=[-15,mid,2.8];
    contacts.push(pad(-20,low,-8,high,-26,22,[input]));
    const common=pad(-20,low,-3,high,-14.2,1.6,[input]);
    const tabs:Geo[]=[],links:Geo[]=[];
    for(const y of rows){
      const output:RoutePoint=[15,y,2.8];
      contacts.push(pad(8,y-5,21,y+5,-26,22,[output]));
      tabs.push(plate([[-4,y-3],[5,y-3],[9,y-5],[20,y-5],[20,y+5],[9,y+5],[5,y+3],[-4,y+3]],
        -14.2,1.6,1.6,[output]));
      links.push(pad(-6,y-5,6,y+5,-14,5),pad(-2,y-5,1,y+5,-11,1.8));
    }
    mount("Fuse"+pos,[steel,common,...tabs],[0x21599b,...links]);
  }
  mount("",[rubber,socket,side,bridge,...sockets,...ears],
    [nylon,...rails,...seats,...contacts],[0xab9a78,...posts]);

  const housing=plate([[-63,-29],[-25,-29],[-25,64],[-37,64],[-41,70],[-63,70],
    [-63,65],[-87,65],[-87,14],[-63,14]],-27,20,2.5);
  const pocket=plate([[-47,38],[-30,38],[-30,9],[-47,9],[-47,12],[-33,12],[-33,35],[-47,35]],-13,8);
  const pins=Array.from({length:6},(_,i)=>pad(-42,15+i*3.2,-34,16+i*3.2,-13,1.2));
  const plug=pad(-59,49,-43,61,-13,8);
  const cheeks=[-86,-66].map(x=>pad(x,15,x+2,37,-16,12));
  mount("Unit",[nylon,housing,pad(-61,-26,-27,6,-16,2)],
    [rubber,pocket,plug,...cheeks,pad(-85,16,-65,35,-15,4)],[steel,...pins]);
  const blade=plate([[-84,20],[-66,20],[-66,32],[-68,32],[-68,34],[-82,34],[-82,32],[-84,32]],-10,6,1);
  mount("Fuse26",[0xa78252,blade,pad(-84,24,-66,28,-6.6,1.3)],
    [steel,...[-81,-71].map(x=>pad(x,23,x+2,29,-14,4))]);
  const relay=(key:string,x:number,y:number,z:number,w:number,h:number,depth:number)=>{
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
    const body=plate([[l,b+2],[l+2,b],[r,b],[r,t-3],[r-3,t],[l,t]],z+depth/2,depth,1.8);
    const tongues=[-7,-2,3,8].map(d=>pad(l-6,y+d,l+1,y+d+1,z+3,4));
    mount(key,[0x494d50,body],[rubber,pad(l-1,b-1,r+1,t+1,z+1,2)],[steel,...tongues]);
  };
  relay("Relay29",-75,53,-17,20,21,11);
  relay("Relay31",-46,-51,-27,29,32,18);
  for(const [key,x] of [["Relay30A",-124],["Relay30B",-85]] as const){
    const foot=plate([[-10,-66],[10,-66],[10,-8],[17,-8],[17,5],[10,5],[10,12],
      [-10,12],[-10,5],[-17,5],[-17,-8],[-10,-8]],-33,8,1.3,[[-13,-1.5,2],[13,-1.5,2]]);
    const shroud=plate([[-11,12],[11,12],[11,0],[8,-4],[8,-40],[-8,-40],[-8,-4],[-11,0]],-23,12);
    const end=pad(-6,-64,6,-41,-24,10,[[0,-55,3]]);
    const shoulder=pad(-10,-38,10,-7,-15.5,4);
    mount(key,[rubber,foot.translate(x,0,0),end.translate(x,0,0)],
      [0x464a4d,shroud.translate(x,0,0),shoulder.translate(x,0,0)]);
  }

  const access=[-141,-106,-68].flatMap(x=>[-42,-8,x===-68?53:23].map((y):RoutePoint=>[x,y,6.2]));
  const lid=plate([[-152,-77],[-152,49],[-90,49],[-90,77],[-38,77],[-35,67],[-25,67],
    [-22,75],[-2,75],[-2,-77]],-1.5,3,2.5,access);
  const flap=pad(-151,50,-91,76,-2,4);
  const hinge=pad(-148,49,-93,51,-1.7,2.4);
  const returns=access.slice(0,-1).map(([x,y,r])=>{
    const section=[[r,-3],[r,-13],[7.8,-13],[7.8,-3]].map(([u,v])=>new THREE.Vector2(u,v));
    return new THREE.LatheGeometry(section,16).rotateX(Math.PI/2).translate(x,y,0);
  });
  const marks=channels.slice(1).map(y=>pad(-14,y-9,-4,y-8,-.1,1.1));
  mount("Cover",[0x393e42,lid,hinge,...marks,...returns],[0x2b3035,flap]);

  const edge:Point[]=[[-1,-77],[151,-77],[151,-43],[46,75],[-1,75]];
  const tray=plate([[22,-77],[151,-77],[151,-43],[46,75],[22,75]],-40,6,4,[[84.5,-19.5,2.8]]);
  const rail=plate([[22,75],[46,75],[151,-43],[151,-49],[148,-49],[148,-44],[44,72],[22,72]],-20,34);
  const sill=pad(22,-77,151,-74,-20,34);
  const guides=[[-6,33,-65],[34,68,-42]].map(([y,u,end])=>plate([[22,y],[u,y],[122,end],[143,end],
    [143,end-2],[121,end-2],[u-1,y-2],[22,y-2]],-27,20,4));
  const boss=pad(76,-28,93,-11,-20,34,[[84.5,-19.5,2.8]]);
  mount("Lower",[rubber,tray,rail,sill,boss,...guides]);
  const stamp=plate([[72,-20],[84,-7],[97,-19],[85,-32]],-2.1,2.4,1,[[84.5,-19.5,3]]);
  const top=plate(edge,-1.5,3,3,[[84.5,-19.5,8]]);
  mount("Upper",[0x33383c,top],[nylon,stamp]);
}

type ServiceMount=(name:string,at:RoutePoint,...layers:Layer[])=>THREE.Mesh;
type XY=THREE.Vector2Tuple;
const rect=(x:number,y:number,w:number,h:number,r=1)=>outline([
  [x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2],
],r);
const mould=(face:THREE.Shape,z:number,depth:number,b=.23)=>
  new THREE.ExtrudeGeometry(face,{depth:depth-2*b,bevelSize:b,bevelThickness:b,
    bevelSegments:1,curveSegments:face.holes.length===1?6:2}).translate(0,0,z-depth/2+b);
const rib=(x:number,y:number,z:number,w:number,h:number,d:number)=>
  new THREE.BoxGeometry(w,h,d).translate(x,y,z);

function dashElectrics(add:ServiceMount){
  const pair=[-1,1];
  const mount=(key:string,...layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const g of parts)g.rotateY(-Math.PI/2);
    add("Dash"+key,[522,542,636],...layers);
  };
  const back=outline([[-89,-69],[-64,-69],[-58,-54],[78,-54],[82,-49],[82,52],
    [91,59],[91,72],[68,72],[60,56],[-77,56],[-83,51],[-83,-42],[-89,-47]],5);
  back.holes.push(rect(0,2,147,88,6),rect(-78,-58,12,7.6,3.7),rect(80,63,12,8,4));
  const shell:Geo[]=[mould(back,-26,4)];
  const channels:Geo[]=[];
  for(const side of pair){
    shell.push(rib(side*80,1,-3,3,101,46));
    const gusset=outline([[-25,-45],[19,-45],[21,-40],[21,-35],[3,-33],[-15,-5],[-19,24],[-24,28]],4);
    channels.push(mould(gusset,0,2.8).rotateY(-Math.PI/2).translate(side*78,0,0));
    const ear=outline([[-11,-4],[-8,-12],[9,-12],[11,-6],[9,12],[-11,12]],2);
    ear.holes.push(rect(0,0,13,9,4));
    channels.push(mould(ear,-20,8).translate(side*(side>0?80:78),side>0?63:-58,0));
  }
  const band=outline([[-82,-47],[-82,-17],[-61,-17],[-54,-11],[-54,-3],[54,-3],
    [58,-15],[82,-15],[82,-47]],3.5);
  for(const side of pair){
    band.holes.push(rect(side*36,-21,33,15,3),rect(side*30,-38,4,6,.8));
    channels.push(rib(side*69,-43,-2,21,3,49));
  }
  shell.push(mould(band,21,3.2),rib(0,-50,-5,163,3,43),rib(0,51,-15,159,4,22));
  const rail=rect(0,0,109,17,2);
  for(const u of [-30,30])rail.holes.push(rect(u,0,12,7,1));
  channels.push(mould(rail,0,3).rotateX(Math.PI/2).translate(0,-52,23),
    rib(0,53,-6,68,3,11),rib(0,49,-7,44,5,4));
  mount("Control",[rubber,...shell],[nylon,...channels]);

  const tray=outline([[-69,-22],[-69,11],[-63,11],[-63,19],[63,19],[63,11],[69,11],
    [69,-22],[60,-22],[60,-27],[22,-27],[18,-22],[-18,-22],[-22,-27],[-60,-27]],2);
  const webs:Geo[]=[],tabs:Geo[]=[];
  for(const side of pair){
    for(const offset of [18,49]){
      const u=side*offset;
      tray.holes.push(rect(u,-2,28,28,1));
      for(const k of pair)webs.push(rib(u+k*13,8,41,2.2,26,4),rib(u+k*12,-2,30,4,5,3));
    }
    const shoe=outline([[-12,-4],[10,-4],[13,-2],[13,2],[9,4],[-12,4]],1.6);
    tabs.push(mould(shoe,19,10).translate(side*36,1,0),
      rib(side*36,1,15,28,11,3));
    const tab=outline([[-9,-14],[9,-14],[9,9],[5,14],[-5,14],[-9,10]],2);
    tab.holes.push(rect(0,4,8,10,2));
    tabs.push(mould(tab,25,3).translate(side*41,22,0),rib(side*41,26,28,2.3,17,5));
    const hook=outline([[-5,-16],[6,-16],[6,8],[3,15],[-3,15],[-5,4]],2);
    hook.holes.push(rect(0,7,5,9,1));
    tabs.push(mould(hook,0,4).rotateX(Math.PI/2).translate(side*48,-12,73));
  }
  const bridge=outline([[-17,-10],[-16,3],[-13,7],[-7,10],[7,10],[13,7],[16,3],[17,-10],
     [13,-10],[12,2],[9,5],[4,6],[-4,6],[-9,5],[-12,2],[-13,-10]],2);
  tabs.push(mould(bridge,0,24).rotateX(Math.PI/2).translate(0,-1,68));
  for(const g of [...webs,...tabs])g.translate(0,-22,0);
  mount("Relay",[rubber,mould(tray,0,31).rotateX(-Math.PI/2).translate(0,-21,42),...webs],[nylon,...tabs]);

  const housing=outline([[-76,-38],[-76,43],[-72,46],[71,46],[76,40],[76,-38],
    [68,-38],[65,-47.5],[-65,-47.5],[-68,-38]],3);
  const moduleBody:Geo[]=[mould(housing,-11.25,25.5,1),mould(housing,2.5,2,.5)];
  const sockets:Geo[]=[];
  for(const [x,y,w,h] of [[-47,-19,13,36],[-8,-34,31,10],[-1,0,34,39],[46,0,32,39]]){
    const flange=rect(x,y,w,h,1.8);
    flange.holes.push(rect(x,y,w-3.8,h-3.8,.9));
    sockets.push(mould(flange,8,9),rib(x+w/2+.9,y,8,2,6,9));
    moduleBody.push(rib(x-w/2+2.8,y+h*.18,7,2,2,7));
    if(h>36)sockets.push(rib(x,y,7,2,h-3,7),rib(x,y+h/2,12,w-5,2,3));
  }
  const catchFace=rect(20,41,50,9,1.4);
  catchFace.holes.push(rect(20,41,39,4,1));
  mount("Bcm",[rubber,...moduleBody],[nylon,...sockets,mould(catchFace,7,7),
    rib(4,41,11,6,10,3),rib(41,41,11,6,10,3)]);

  const caseFace=outline([[-38,-39],[-38,21],[-32,27],[32,27],[38,21],[38,-39],
    [17,-39],[14,-36],[-14,-36],[-17,-39]],3);
  const caseParts:Geo[]=[mould(caseFace,89,20,1.2),mould(caseFace,81,1.7,.45)];
  const rims:Geo[]=[];
  for(const side of pair){
    const ear=outline([[-11,-7],[-6,-10],[6,-10],[9,-5],[9,7],[-11,10]],2);
    ear.holes.push(rect(0,0,5,9,1));
    const foot=mould(ear,0,3).rotateX(Math.PI/2);
    const fin=mould(outline([[-11,0],[7,0],[6,4],[-11,13]],1),0,1.8);
    if(side<0){foot.rotateY(Math.PI);fin.rotateY(Math.PI)}
    caseParts.push(foot.translate(side*48,-30.5,80),fin.translate(side*48,-29,86));
    rims.push(rib(side*26,-40,89,15,3,14),rib(side*26,-42,87,10,1.5,6));
  }
  const port=rect(0,0,29,14,1.6);
  port.holes.push(rect(0,0,25,10,.9));
  rims.push(mould(port,0,8).rotateX(Math.PI/2).translate(0,-40,89),
    rib(0,-41,96,7,4,2),rib(0,26,90,29,3,15));
  mount("Gateway",[rubber,...caseParts],[nylon,...rims]);
}

function footwellElectrics(add:ServiceMount,side:"L"|"R"){
  const left=side==="L", sign=left?1:-1;
  const mount=(key:string,...layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const g of parts)g.rotateY(-sign*(Math.PI/2+Math.atan(.52)));
    add("Dash"+key+side,[sign*592,286,681],...layers);
  };
  const rows=[["A",40,37],["B",7,23],["C",-20,23],["D",-47,23]] as const;
  const rim=outline([[-48,-62],[48,-62],[48,57],[45,62],[-45,62],[-48,57]],2);
  const tracks:Geo[]=[],teeth:Geo[]=[];
  for(const [,y,h] of rows){
    rim.holes.push(rect(0,y,89,h+1.2,1.4));
    for(const k of [-1,1]){
      tracks.push(rib(k*46,y,-25,3,h,39),rib(k*44,y,-50,8,7,5));
      const latch=outline([[-4,-4],[4,-4],[4,1],[1,4],[-4,4]],.8);
      teeth.push(mould(latch,0,4).rotateY(Math.PI/2).translate(k*49,y,-16));
    }
    tracks.push(rib(0,y-h/2-1.3,-26,94,2.2,44));
  }
  const top=rect(0,0,95,46,2);
  for(const x of [-36,-25,25,36])top.holes.push(rect(x,0,5,22,1));
  tracks.push(mould(top,0,2.4).rotateX(Math.PI/2).translate(0,60.5,-26));
  for(const k of [-1,1]){
    tracks.push(rib(k*46,0,-47,4,124,4),rib(k*41,65,-19,2,10,26));
    const guide=rect(0,0,8,18,1);
    guide.holes.push(rect(0,2,4,9,.6));
    teeth.push(mould(guide,-39,2.4).translate(k*41,65,0));
  }
  mount("Rack",[nylon,mould(rim,-4,6),...tracks],[rubber,...teeth]);

  const loops:Geo[]=[],ties:Geo[]=[];
  for(const k of [-1,1]){
    const path:XY[]=[];
    for(const r of [22,19])for(let i=0;i<=12;i++){
      const a=(r===22?i:12-i)*Math.PI/12;
      path.push([k*23+r*Math.cos(a),-59-r*Math.sin(a)]);
    }
    const arch=new THREE.Shape(path.map(([x,y])=>new THREE.Vector2(x,y)));
    loops.push(mould(arch,0,106,.16).rotateX(Math.PI/2));
    for(const y of [-43,0,43]){
      ties.push(rib(k*45,y,-53,4,7,14));
      loops.push(mould(arch,0,3,.15).rotateX(Math.PI/2).translate(0,y,0).scale(1.014,1,1.01));
    }
    const wing=rect(0,0,13,49,2);
    for(const y of [-12,12])wing.holes.push(rect(0,y,7,16,1.2));
    ties.push(mould(wing,-58,3).translate(k*51,1,0));
  }
  loops.push(rib(0,0,-54,4,108,12));
  for(const y of [-42,0,42])ties.push(rib(0,y,-49,12,6,4));
  mount("Shield",[rubber,...loops],[nylon,...ties]);

  for(const [id,y,h] of rows){
    const maxi=id==="A";
    const bank=rect(0,0,87.5,h,1.2);
    const ledges:Geo[]=[],contacts:Geo[]=[];
    const slots=maxi?[-20,20].flatMap(x=>[-8,8].map(v=>[x,v])):
      Array.from({length:10},(_,i)=>[8.35*(i-4.5),0]);
    for(const [x,v] of slots){
      const w=maxi?33:6.9,b=maxi?12:19.8;
      bank.holes.push(rect(x,v,w,b,.7));
      ledges.push(rib(x,v,-13,w+.4,b+.4,2));
      for(const pin of [-1,1]){
        const u=maxi?x+pin*10:x,t=maxi?v:v+pin*5.5;
        contacts.push(rib(u,t,-10,maxi?2.4:4.8,maxi?6:1.5,4));
      }
    }
    const ribs=[-1,1].map(k=>rib(k*42,0,-45,3,h-4,6));
    const move=(g:Geo)=>g.translate(0,y,0);
    mount("Bank"+id,[maxi?0x423f40:0x353a3e,move(mould(bank,-23,42)),...ribs.map(move)],
      [rubber,...ledges.map(move)],[0xa38654,...contacts.map(move)]);
  }
  if(left){
    const cap=rect(0,0,78,21,1.6);
    for(const x of [-19,19])cap.holes.push(rect(x,0,32,15,1));
    const fins=[-31,-19,-7,7,19,31].map(x=>rib(x,84,-20,1.5,5,26));
    mount("Extra",[nylon,mould(cap,-23,40).translate(0,72,0),...fins]);
    const tongue=outline([[-14,-6],[14,-6],[14,4],[9,4],[8,6],[-8,6],[-9,4],[-14,4]],1.1);
    for(const k of [-1,1])tongue.holes.push(rect(k*7,-1,8,4,1));
    const blade=outline([[-11,0],[11,0],[11,-36],[8,-40],[8,-54],[-8,-54],[-8,-40],[-11,-36]],2);
    blade.holes.push(rect(0,-47,7,6,2.8));
    mount("Contact",[0xc9342b,mould(tongue,0,7).translate(-19,72,0),
      ...[-1,1].map(k=>rib(-19+k*12,71,-22,3,12.5,38)),rib(-19,76,-20,23,2,36)],
      [0xb18b51,mould(blade,0,1.5).rotateX(Math.PI/2).translate(-19,68,-3)]);
    const jack=outline([[-32,10],[32,10],[27,-10],[-27,-10]],2.4);
    jack.holes.push(outline([[-25,7],[25,7],[21,-7],[-21,-7]],1.4));
    const feet=[-1,1].map(k=>rib(k*28,-64,-19,4,5,26));
    mount("Plug",[rubber,mould(jack,-19,28).translate(0,-75,0),...feet],
      [nylon,rib(0,-84,-15,17,2,7)]);
  }else{
    const cover=outline([[-39,-10],[-39,10],[39,10],[39,-10],[23,-10],[23,1],[-23,1],[-23,-10]],2);
    const tongue=rect(0,0,30,23,2);
    for(const x of [-8,8])tongue.holes.push(rect(x,1,6,13,.7));
    mount("Blank",[nylon,mould(cover,-22,39).translate(0,72,0),mould(tongue,-40,3).translate(0,87,0)]);
  }
}

function controllerHole(x:number,y:number,r:number){
  return new THREE.Path(Array.from({length:16},(_,i)=>{
    const a=i*Math.PI/8;
    return new THREE.Vector2(x+r*Math.cos(a),y+r*Math.sin(a));
  }));
}

function controllerSocket(width:number,depth:number){
  const rim=outline([[-width/2,-10],[width/2,-10],[width/2,6],[width/2-4,10],
    [6,10],[6,12],[-6,12],[-6,10],[-width/2+4,10],[-width/2,6]],1.5);
  rim.holes.push(rect(0,0,width-5,15,2));
  const key=rect(0,0,9,4,.5);
  key.holes.push(rect(0,0,5,1.7,.3));
  return [mould(rim,depth/2,depth),mould(rect(0,0,width+3,22,2),1,2),
    mould(key,depth-3,4).translate(0,12,0),rib(0,0,depth*.42,2,16,depth*.8)];
}

function entrySensors(add:ServiceMount){
  for(const front of [true,false]){
    const face=outline([[-116,-14],[12,-14],[19,-10],[30,-9],[30,9],[19,10],[12,14],[-116,14]],2.4);
    const neck:XY[]=[[17,0],[17,8.4],[22,9.5],[36,9.5],[38,8.1],[78,8.1],[80,9.6],
      [94,9.6],[95,10.3],[99,10.3],[100,8.4],[113,8.4],[115,7.8],[115,6.3],[99,6.3],[99,0]];
    const plug=new THREE.LatheGeometry(neck.map(([x,r])=>new THREE.Vector2(r,x)),24)
      .rotateZ(-Math.PI/2).translate(0,0,-5);
    const loop=outline([[29,3],[46,3],[48,37],[46,43],[41,46],[35,46],[30,43],[28,37]],4);
    loop.holes.push(outline([[32,10],[43,10],[45,36],[42,41],[38,42],[33,41],[31,36]],3));
    const pull=mould(loop,0,3.2,.46).rotateX(-1.12).translate(0,-6,-5);
    const key=outline([[79,8],[83,11],[93,11],[94,8]],.7);
    const shell:Geo[]=[mould(face,0,12,1),plug,pull,
      mould(key,-5,6),mould(rect(89,-9.8,12,2.1,.6),-5,5.4),
      mould(rect(22,0,9,19,2),-3,16,.6)];
    const seal=[mould(rect(-50,0,130,26,2),6.8,1.6),mould(rect(-50,0,128,25,2),-6.6,1.2)];
    for(const g of [...shell,...seal])g.rotateX(front?-.99:Math.PI+.76);
    add(front?"EntryFront":"EntryRear",front?[0,476,2116]:[0,592,-2099],[nylon,...shell],[rubber,...seal]);
  }
}

function pressureSensor():Layer[]{
  const outer=outline([[-32,-31],[-13,-31],[-8,-27],[-4,-13],[-4,13],[-8,27],[-13,31],
    [-32,31],[-32,15],[-29,12],[-29,-12],[-32,-15]],2.2);
  const cover=outline([[-31,-30],[-14,-30],[-9,-26],[-5,-13],[-5,13],[-9,26],[-14,30],
    [-31,30],[-31,15],[-28,12],[-28,-12],[-31,-15]],2);
  const saddle=outline([[-26,-5],[-12,-6],[-12,6],[-26,5]],1.5);
  outer.holes.push(saddle);
  cover.holes.push(rect(-19,0,14,11,1.8));
  const shell:Geo[]=[mould(outer,4,8,1.2),mould(cover,9,2,.6)];
  const shoulders:Geo[]=[];
  for(const side of [-1,1]){
    const wing=outline([[-27,7],[-11,7],[-9,13],[-13,26],[-26,27]],2);
    const part=mould(wing,11,3,1);
    if(side<0)part.rotateX(Math.PI).translate(0,0,22);
    shoulders.push(part);
    shell.push(mould(rect(-9,side*8,10,3),11,5,.6));
  }
  for(const g of [...shell,...shoulders])g.rotateX(-Math.PI/2);
  shell.push(mould(outline([[-28,0],[-12,0],[-12,3],[-25,6],[-28,5]],1),0,12,.5));
  const boss=axisTube([0,0,0],[1,-1,0],[[-15,3],[-15,6],[-13,7],[-9,7],[-7,5],[-7,3],[-15,3]]);
  return [[0x42464a,...shell,boss],[0x64696b,...shoulders]];
}

function wheelPressureUnits(root:THREE.Object3D){
  root.updateWorldMatrix(true,false);
  const local=root.matrixWorld.clone().invert();
  for(const corner of ["FL","FR","RL","RR"]){
    const pivot=new THREE.Group();
    pivot.visible=false;
    pivot.matrixAutoUpdate=false;
    root.add(pivot);
    const part=(kind:string,...layers:Layer[])=>{
      const mesh=new THREE.Mesh();
      mesh.name=tpmPrefix+kind+corner;
      pivot.add(mesh);
      fit(mesh,new THREE.Matrix4(),...layers);
      return mesh;
    };
    const sensor=part("Sensor",...pressureSensor());
    const turn=(path:XY[])=>axisTube([0,0,0],[1,-1,0],path);
    const stem=turn([[-11,2],[-11,4.5],[-9,6.8],[-7,7.2],[-6,7.2],[-5,5.3],[6,5.3],
      [7,4.1],[12,4.1],[13,4.6],[21,4.6],[22,4],[22,2],[-11,2]]);
    const valve=part("Valve",[steel,stem]);
    const capParts:Geo[]=[turn([[14,4.7],[14,6.1],[15,6.3],[16,5.7],[25,5.5],[26,.1],[24,.1],[23,4.7],[14,4.7]])];
    for(let i=0;i<16;i++){
      capParts.push(rib(20.5,5.6,0,9,.65,.8).rotateX(i*Math.PI/8).rotateZ(-Math.PI/4));
    }
    const cap=part("Cap",[steel,...capParts]);
    let last:THREE.Matrix4|undefined;
    sensor.userData.fitTpm=(seats:Map<string,THREE.Matrix4>|undefined,finish:FrontFit["tpmValve"])=>{
      const seat=seats?.get(corner);
      pivot.visible=!!seat;
      if(seat && last!==seat){
        pivot.matrix.multiplyMatrices(local,seat);
        pivot.matrixWorldNeedsUpdate=true;
        last=seat;
      }
      const color=finish==="UX7"?rubber:finish==="UX6"?steel:0x656b70;
      valve.userData.serviceColors[0]=cap.userData.serviceColors[0]=color;
    };
  }
}

function tpmReceiver(add:ServiceMount){
  const mount=(key:string,...layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const g of parts)g.rotateX(-Math.PI/2).rotateY(-Math.PI/2);
    add("Tpm"+key,[0,53,-282],...layers);
  };
  const rim=rect(0,0,99,68,4);
  rim.holes.push(rect(0,0,94,63,3));
  const shell:Geo[]=[mould(rect(0,0,97,66,4),4,8,.8),mould(rim,7,2),
    mould(outline([[-48,-32],[44,-32],[48,-27],[48,26],[41,32],[-48,32]],3),14,13,1),
    mould(rect(34,0,30,58,3),21,4,1)];
  const base=outline([[-70,-22],[-64,-30],[-53,-30],[-53,-36],[-23,-36],[-23,-28],
    [6,-28],[6,-36],[55,-36],[55,-28],[48,-28],[48,12],[64,12],[70,21],
    [65,32],[21,32],[21,26],[-22,26],[-22,34],[-58,34],[-58,-6],[-70,-6]],2);
  base.holes.push(rect(-2,0,40,39,3));
  const cradle:Geo[]=[];
  for(const side of [-1,1]){
    const lug=outline([[38,9],[56,10],[65,14],[69,20],[67,26],[60,30],[38,31]],3);
    lug.holes.push(controllerHole(59,20,4));
    shell.push(mould(lug,17,6,.5).rotateZ(side<0?Math.PI:0));
    base.holes.push(controllerHole(59*side,20*side,3.6));
    const boss=rect(59*side,20*side,14,14,6);
    boss.holes.push(controllerHole(59*side,20*side,3.6));
    cradle.push(mould(boss,21.5,3));
    for(const x of [-37,0,37])shell.push(rib(x,side*33,10,6,2.5,6));
    for(const x of [-43,35]){
      const rail=outline([[24,24],[24,30],[15,37],[12,46],[15,55],[19,59],[17,52],
        [17,45],[22,39],[30,36],[33,24]],1.8);
      for(const t of [-7,0,7])cradle.push(mould(rail,0,2.8,.35)
        .rotateX(Math.PI/2).rotateZ(side*Math.PI/2).translate(x+t,0,0));
      cradle.push(rib(x,side*27,30,18,4,4));
    }
  }
  const plug=rect(0,0,16,30,6);
  plug.holes.push(rect(0,0,11,25,4));
  const port=[mould(plug,9,18,.5).rotateY(Math.PI/2).translate(47,0,12),
    rib(53,0,12,11,2,11),mould(rect(54,0,13,8),20,3)];
  mount("Center",[rubber,...shell],[nylon,...port]);
  cradle.push(mould(base,25,4,.6));
  for(const x of [-23,19])cradle.push(rib(x,0,35,3,47,19),rib(x,0,45,6,46,2));
  mount("Mount",[0x4c5054,...cradle]);
}

function tpmWheelUnit():Layer[]{
  const caseFace=outline([[-30,-23],[30,-23],[29,21],[26,25],[-26,25],[-29,21]],2.5);
  const body:Geo[]=[mould(caseFace,9,16,1),mould(rect(0,-23,62,4,1),9,18,.6),
    mould(rect(0,1,55,42,3),17,1.4,.4)];
  const ears:Geo[]=[];
  for(const side of [-1,1]){
    const lug=outline([[-30,17],[-30,33],[-27,39],[-21,41],[-15,38],[-13,33],[-11,17]],3);
    lug.holes.push(controllerHole(-21,32,3.9));
    ears.push(mould(lug,2,4,.55).rotateZ(side<0?Math.PI:0));
    for(const x of [-29,-13]){
      const web=outline([[22,3],[35,3],[24,13],[22,13]],1);
      ears.push(mould(web,0,1.7).rotateX(Math.PI/2).rotateZ(Math.PI/2)
        .translate(x,0,0).rotateZ(side<0?Math.PI:0));
    }
  }
  const socket=rect(0,0,21,14,5);
  socket.holes.push(rect(0,0,17,10,4));
  const port=[mould(socket,8,16,.4).rotateX(Math.PI/2).translate(0,-24,8),
    rib(0,-29,8,1.8,10,10),rib(0,-35,15,7,3,2)];
  return [[rubber,...body],[nylon,...ears,...port]];
}

function tpmRightHolder(){
  const plate=outline([[-36,-30],[-36,44],[32,44],[36,40],[36,-41],[20,-44],
    [12,-35],[12,-24],[-14,-24],[-14,-30]],3);
  plate.holes.push(rect(0,0,48,36,3),controllerHole(-21,32,4),controllerHole(21,-32,4));
  const base:Geo[]=[mould(plate,-2,4,.6)];
  for(const side of [-1,1]){
    const rail=outline([[-26,-8],[34,-8],[42,-3],[42,1],[35,4],[-26,4]],2);
    base.push(mould(rail,0,4,.6).rotateX(Math.PI/2).rotateZ(Math.PI/2).translate(side*34,0,0));
  }
  const lip=outline([[27,-2],[40,-2],[40,18],[25,20],[19,17],[27,14],[34,14],[34,3],[27,3]],2);
  base.push(mould(lip,0,11,.7).rotateX(Math.PI/2).rotateZ(Math.PI/2),rib(0,39,1,60,4,4));
  return base;
}

function tirePressureElectrics(add:ServiceMount){
  tpmReceiver(add);
  for(const [key,x,angle,r] of [
    ["FL",690,117,391],["FR",-704,162,380],["RL",632,9,386],["RR",-632,9,386],
  ] as const){
    const rear=key.startsWith("R"),a=angle*Math.PI/180;
    const at:RoutePoint=[x,249+r*Math.sin(a),(rear?-1241:1224)+r*Math.cos(a)];
    const mount=(name:string,...layers:Layer[])=>{
      for(const [, ...parts] of layers)for(const g of parts){
        if(rear)g.rotateY(Math.PI);
        g.rotateX((rear?0:Math.PI)-a);
      }
      add("Tpm"+name,at,...layers);
    };
    mount(key,...tpmWheelUnit());
    if(key==="FR")mount("RightHolder",[0x474b4e,...tpmRightHolder()]);
  }
}

function rearBcmElectrics(add:ServiceMount){
  const mount=(key:string,...layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const g of parts)
      g.rotateX(-Math.PI/2).rotateZ(-.06).rotateY(Math.PI/2);
    add("RearBcm"+key,[318,50,-123],...layers);
  };
  const lid=rect(0,0,177,144,3);
  lid.holes.push(
    outline([[-49,12],[-31,12],[-31,4],[-13,4],[-13,13],[6,13],[6,42],
      [-11,42],[-11,59],[-40,59],[-40,47],[-49,47]],2),
    outline([[21,4],[31,4],[31,17],[57,17],[57,4],[66,4],[66,58],[21,58]],2),
    rect(43,65,54,4,1)
  );
  for(const x of [-77,77])lid.holes.push(controllerHole(x,-59,5));
  const seam=rect(0,0,179,146,3);
  seam.holes.push(rect(0,0,173,140,2));
  const casing:Geo[]=[mould(rect(0,0,176,143,3),7.5,15,1),mould(seam,14,1.6),mould(lid,16.5,3,.45)];
  for(const side of [-1,1]){
    casing.push(mould(rect(side*89,2,3,99,1),6,10));
    for(const y of [-48,36,59])casing.push(rib(side*88,y,10,3,9,6));
  }
  const ports:Geo[]=[],keys:Geo[]=[];
  for(const [x,y,w,h] of [[-6,23,55,28],[48,23,55,28],[-62,36,38,15],[-30,60,40,12],[42,-59,48,14],[76,-60,16,12]]){
    const face=rect(0,0,w,h,1.6);
    face.holes.push(rect(0,0,w-4,h-4,1));
    const depth=y<0?5:14;
    const socket=[mould(face,-depth/2,depth),rib(0,0,-depth*.44,2,h-3,depth*.88)];
    if(h>20){
      for(const side of [-1,1]){
        socket.push(rib(side*12,-5,-5,2,15,10),rib(side*25,4,-7,4,3,12));
        keys.push(rib(x+side*4,y,-4,3,46,8));
      }
      socket.push(mould(rect(0,-h/2,9,5),-10,6));
    }
    for(const g of socket)ports.push(g.rotateZ(y>0 && y<55?Math.PI/2:0).translate(x,y,0));
  }
  mount("",[rubber,...casing],[0x15191e,...ports],[nylon,...keys]);

  const frame=outline([[-106,-89],[107,-89],[107,90],[87,90],[87,76],
    [9,76],[9,81],[-31,81],[-31,76],[-93,76],[-93,88],[-106,88]],3);
  frame.holes.push(outline([[-80,-69],[82,-69],[82,68],[24,68],[24,57],
    [-2,57],[-2,69],[-80,69]],3));
  const foam=[mould(frame,-10,20,1)];
  const tongue=outline([[-76,-87],[75,-87],[75,-152],[52,-178],[41,-178],[37,-173],[-39,-173],
    [-43,-178],[-54,-178],[-76,-154]],5);
  foam.push(mould(tongue,-21,8,1));
  for(const side of [-1,1]){
    const cheek=outline([[-157,-18],[-157,-7],[-145,2],[-117,2],[-100,14],[-87,14],[-87,-18]],3);
    foam.push(mould(cheek,0,17,1).rotateX(Math.PI/2).rotateZ(Math.PI/2).translate(side*66,0,0),
      mould(rect(side*99,-6,12,164,2),7,14,1),
      mould(rect(side*76,-81,29,11,2),6,12,1));
    foam.push(mould(rect(side*54,-130,10,22,2),-13,9,1));
    for(const y of [-67,-32,4,41,76])foam.push(mould(rect(side*107,y,5,7),-8,23,.7));
  }
  foam.push(mould(rect(-50,79,80,8,2),4,8,.8),mould(rect(36,79,47,8,2),4,8,.8));
  mount("Mount",[0x414346,...foam]);
}

function parkingElectrics(add:ServiceMount){
  const shell=outline([[-53,-32],[-50,-36],[50,-36],[53,-32],[53,38],
    [48,43],[-48,43],[-53,38]],4);
  const cover=rect(0,5,107,77,3.8);
  const seam=rect(0,4,108,78,4);
  seam.holes.push(rect(0,4,102,72,3));
  const body:Geo[]=[mould(shell,-2,19,1),mould(cover,10,6,.9),mould(seam,7,1.6)];
  const ears:Geo[]=[],sockets:Geo[]=[];
  for(const side of [-1,1]){
    const tab=outline([[-10,-19],[4,-19],[11,-12],[11,6],[6,12],[6,19],[-10,19]],2.2);
    tab.holes.push(controllerHole(1,-6,4.4));
    const post=rect(0,0,10,10,3);
    post.holes.push(controllerHole(0,0,2.3));
    const foot=mould(tab,-9,3.2);
    if(side<0)foot.rotateZ(Math.PI);
    ears.push(foot.translate(side*61,side*4,0),mould(post,-2,12).translate(side*62,side*17,0));
    for(const y of [-23,32])ears.push(rib(side*53,y,-2,3,7,14));
    body.push(rib(side*33,43,1,15,2,5));
  }
  for(const [x,w] of [[-32,31],[2,29],[34,25]]){
    for(const g of controllerSocket(w,15))sockets.push(g.rotateX(Math.PI/2).translate(x,-35,-1));
  }
  for(const g of [...body,...ears,...sockets])g.rotateX(-Math.PI/2-.08);
  add("ParkAssist",[360,92,137],[rubber,...body],[nylon,...ears],[0x1c2024,...sockets]);
}

function startStopElectrics(add:ServiceMount){
  const caseFace=outline([[-40,-36],[-38,-40],[38,-40],[40,-36],[40,38],
    [36,42],[-36,42],[-40,38]],4);
  const body:Geo[]=[mould(caseFace,-5,16,1.2),mould(rect(0,-8,82,63,4),6,7,1.3),
    mould(rect(0,-12,80,52,4),10.5,3,.8)];
  const tabs:Geo[]=[],sockets:Geo[]=[];
  for(const side of [-1,1]){
    const lug=outline([[-7,-12],[4,-12],[12,-5],[12,5],[4,12],[-7,12]],3);
    lug.holes.push(controllerHole(3,0,3.5));
    const ear=mould(lug,-10,4);
    if(side<0)ear.rotateZ(Math.PI);
    tabs.push(ear.translate(side*46,-7,0),rib(side*36,32,4,3,18,4));
    for(const y of [-17,3]){
      const fin=outline([[-6,-9],[6,-9],[-6,4]],1);
      const web=mould(fin,0,2).rotateX(Math.PI/2);
      if(side<0)web.rotateZ(Math.PI);
      tabs.push(web.translate(side*45,y,0));
    }
  }
  for(const y of [27,32,37])tabs.push(rib(0,y,4,69,1.5,3));
  for(const g of controllerSocket(46,18))sockets.push(g.rotateX(Math.PI/2).translate(0,-39,-1));
  for(const g of [...body,...tabs,...sockets])g.rotateY(Math.PI/2+Math.atan(.48));
  add("Stabilizer",[-439,308,1747],[rubber,...body],[nylon,...tabs],[0x1d2024,...sockets]);
}

function dmeElectrics(add:ServiceMount){
  const mount=(key:string,...layers:Layer[])=>{
    // Front wall of the rear luggage well, just right of the car centreline
    // (negative X). The carrier and ECU share the slope of the 807-005 trim.
    for(const [, ...parts] of layers)for(const g of parts)g.rotateX(-.23);
    add("RearDme"+key,[-170,554,-1436],...layers);
  };
  const bridge=outline([[-82,-82],[-82,-59],[-73,-43],[-73,65],[-68,78],[-54,78],
    [-54,91],[-13,91],[-13,78],[71,78],[84,73],[124,73],[120,36],[111,30],[74,30],[74,-25],
    [111,-44],[116,-55],[116,-82],[76,-82],[76,-65],[69,-65],[69,-77],[-38,-77],[-38,-66],[-45,-66],[-45,-82]],4);
  bridge.holes.push(rect(8,0,63,80,9));
  const plate:Geo[]=[],pads:Geo[]=[];
  for(const y of [-69,69])for(const x of [-18,24,62]){
    const hole=()=>controllerHole(x,y,3.65);
    bridge.holes.push(hole());
    const shoulder=rect(x,y,15,14,6);
    shoulder.holes.push(hole());
    pads.push(mould(shoulder,-2,4));
  }
  plate.push(mould(bridge,1.2,2.4));
  for(const x of [-63.5,96]){
    const foot=rect(0,0,37,44,6);
    foot.holes.push(rect(0,-7,8,14,3.9));
    const fold=outline([[-81,0],[-81,2.4],[-85,3],[-94,14],[-98,15],[-98,12.6],[-96,12],[-87,1]],1);
    plate.push(mould(foot,13.8,2.4).translate(x,-119,0),
      mould(fold,0,37).rotateZ(Math.PI/2).rotateY(Math.PI/2).translate(x,0,0));
  }
  for(const [x,y] of [[-33,90],[103,72]]){
    const shelf=rect(0,0,40,36,5);
    shelf.holes.push(rect(0,2,10,8,4));
    plate.push(mould(shelf,0,2.4).rotateX(Math.PI/2).translate(x,y,17));
  }
  mount("Mount",[steel,...plate]);

  const base=rect(0,0,177,185,9);
  const lid=rect(0,0,163,170,12);
  lid.holes.push(rect(0,0,149,156,9));
  const metal:Geo[]=[mould(base,-17,26,2.4),mould(rect(0,0,180,188,9),-28,3,.7),
    mould(rect(0,0,174,182,9),-32,4,1),mould(lid,-35,3,1),...pads];
  const stamp=rect(-42,0,33,35,4);
  stamp.holes.push(rect(-42,0,28,30,3));
  metal.push(mould(stamp,-34.6,1.5,.45));
  for(const sign of [-1,1]){
    metal.push(mould(rect(0,0,29,3,1.5),-34.7,1.8,.5).rotateZ(sign*.79).translate(-42,0,0));
    for(const x of [-65,-33,0,33,65])metal.push(rib(x,sign*90,-15,4,6,19));
  }
  const sockets:Geo[]=[];
  for(const [y,w] of [[28,84],[-44,54]]){
    for(const g of controllerSocket(w,27))
      sockets.push(g.rotateZ(Math.PI/2).rotateY(-Math.PI/2).translate(-88,y,-17));
  }
  mount("",[0xb4b7b7,...metal],[rubber,...sockets]);
}

function pdkElectrics(add:ServiceMount){
  const mount=(key:string,...layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const g of parts)g.rotateY(-Math.PI/2).rotateZ(-1.29);
    add("RearPdk"+key,[565,565,-1696],...layers);
  };
  const frame=outline([[-92,-56],[-60,-56],[-60,-70],[-36,-70],[-36,-56],
    [9,-56],[9,-68],[41,-68],[41,-56],[92,-56],[92,55],[-92,55]],4);
  frame.holes.push(rect(0,0,148,85,4),rect(25,-61,20,7,1.5),
    controllerHole(-48,-62,4));
  const tray:Geo[]=[mould(frame,-2,4),rib(0,53,5,172,4,11),rib(0,-53,1,147,3,3)];
  const clips:Geo[]=[];
  for(const side of [-1,1]){
    const rail=outline([[-55,0],[-55,9],[-49,15],[-30,15],[-26,9],[-12,9],
      [-8,17],[7,17],[11,8],[25,8],[30,16],[52,16],[54,0]],2);
    tray.push(mould(rail,0,4).rotateZ(Math.PI/2).rotateY(Math.PI/2).translate(89*side,0,0));
    for(const y of [-41,0,39]){
      const hook=outline([[-6,11],[-1,11],[-1,3],[3,3],[3,16],[-4,16]],.9);
      const lip=mould(hook,0,10).rotateX(Math.PI/2);
      if(side<0)lip.rotateZ(Math.PI);
      clips.push(lip.translate(side*88,y,0));
    }
    tray.push(rib(80*side,-53,5,15,4,10));
  }
  mount("Mount",[rubber,...tray],[nylon,...clips]);

  const flange=outline([[-85,-50],[-75,-50],[-75,-23],[56,-23],[56,-50],[85,-50],[85,50],[-85,50]],2);
  const lid=outline([[-80,-23],[58,-23],[62,-18],[78,-18],[81,-13],[81,45],[-80,45]],5);
  const alloy:Geo[]=[mould(flange,3,6,1),mould(rect(0,13,166,69,5),8,6,1),
    mould(lid,19,18,2.8),mould(rect(-4,12,135,44,4),28.4,1.6,.5)];
  for(const y of [2,19])alloy.push(mould(rect(-6,y,97,3,1.4),29.6,1.4,.45));
  const sockets:Geo[]=[];
  for(const x of [-42,23]){
    for(const g of controllerSocket(58,27))
      sockets.push(g.rotateX(Math.PI/2).translate(x,-23,17));
  }
  mount("",[0xa2a6a6,...alloy],[rubber,...sockets]);
}

function luggageElectrics(add:ServiceMount){
  const centre=(key:string,...layers:Layer[])=>{
    for(const [, ...elements] of layers)for(const g of elements)g.rotateX(-Math.PI/2);
    add("Rear"+key,[0,548,-1351],...layers);
  };
  const bays=[75,45,15,-15,-45,-75];
  const body=outline([[-91,-16],[91,-16],[91,19],[2,19],[-6,15],[-91,15]],1.8);
  const guides:Geo[]=[],locks:Geo[]=[];
  for(const x of bays){
    const deep=x>0;
    const y=deep?1:0;
    body.holes.push(rect(x,y,28.6,deep?30.6:27,.9));
    for(const side of [-1,1]){
      guides.push(rib(x+side*12.8,y-11,-10.7,3.1,4,4));
      if(deep){
        guides.push(rib(x+side*9,17.5,0,6,3.7,25.4));
        locks.push(mould(outline([[-3,-2],[3,-2],[3,.6],[1,2],[-3,2]],.4),-1,21)
          .translate(x+side*9,-15.8,0));
      }
    }
    if(deep){
      const catchFace=outline([[-5,-3],[5,-3],[5,-1],[3,0],[3,2],[-3,2],[-3,0],[-5,-1]],.5);
      locks.push(mould(catchFace,1,22).translate(x,-17,0),rib(x,-20,-9.8,9,3,3));
    }
  }
  centre("Frame",[rubber,mould(body,0,26),...guides],[nylon,...locks]);
  for(const [i,key] of ["K1A","K1B","K2"].entries()){
    const x=bays[i],wide=i===2;
    const block=outline([[-13,-14],[-6,-14],[-6,-12],[6,-12],[6,-14],[13,-14],
      [13,8],[11,8],[11,14],[-11,14],[-11,8],[-13,8]],.7);
    const terminals:XY[]=wide?[[-8,0],[0,8],[8,0],[0,-8]]:[[-6,0],[6,0],[0,-7],[0,7]];
    const wells:Geo[]=[];
    for(const [u,v] of terminals){
      const across=v!==0;
      block.holes.push(rect(u,v,across?6.8:2.6,across?2.6:6.8,.45));
      wells.push(rib(u,v,5,across?5.9:1.8,across?1.8:5.9,1.5));
    }
    const base=[mould(block,1,22),...[-1,1].map(k=>rib(k*12,11,2,2.4,5,17))];
    const rim=rect(0,0,27,28,1.6);
    rim.holes.push(rect(0,0,24,25,.8));
    base.push(mould(rim,12.6,1.6));
    const move=(g:Geo)=>g.translate(x,1,0);
    centre("Socket"+key,[0x505456,...base.map(move)],[0xac8453,...wells.map(move)]);
    const w=wide?24:16,h=wide?26:22;
    const relay=outline([[-w/2,-11],[w/2,-11],[w/2,9],[w/2-2,11],[-w/2,11]],1);
    const cap=rect(0,0,w-1.8,20,.9);
    const shell=[mould(relay,14+h/2,h,.48),mould(cap,14+h,.75)];
    const flange=[mould(rect(0,0,w+1,23.5,1),13.65,1.45),rib(0,-10.7,14+h,.95,1,1.3)];
    centre(key,[wide?0x454c53:0x292e34,...shell.map(move)],[nylon,...flange.map(move)]);
  }

  const face=outline([[-62,81],[62,81],[62,-24],[34,-24],[34,-52],[62,-52],[62,-81],
    [-1,-81],[-1,-53],[-31,-53],[-31,53],[-62,53]],2);
  const shelves:Geo[]=[],webs:Geo[]=[],ears:Geo[]=[];
  for(const [x,y,w,h] of [[-46,67,27,24],[-15,67,27,24],[30,68,57,21],[30,44,57,20],
    ...[40,14,-12,-38].map(y=>[-15,y,27,23]),[15,-10,25,23],[47,-10,25,23],
    [15,-38,25,23],[15,-67,25,23],[47,-67,25,23]]){
    face.holes.push(rect(x,y,w,h,1.2));
    if(w>30)continue;
    for(const side of [-1,1]){
      const u=x+side*(w/2-1);
      webs.push(rib(u,y-6,1,2.6,5,29),rib(u,y+7,-8,2.6,4,15));
    }
    shelves.push(rib(x,y-h/2+1,-13,w,2.4,5));
  }
  for(const x of [15,46]){
    for(const y of [8,17,26]){
      face.holes.push(rect(x,y,25,6,.6));
      for(const u of [-10,10])shelves.push(rib(x+u,y,-3,1.3,6.3,25));
      shelves.push(rib(x,y,-12,25,6,2),rib(x,y-2.3,6,6,1.7,13));
    }
  }
  for(const [x,y] of [[-43,26],[-43,-30],[43,-34]]){
    const tab=outline([[-10,-10],[13,-10],[15,-6],[15,8],[4,11],[-10,11]],2.6);
    tab.holes.push(new THREE.Path().absarc(0,0,3.8,0,Math.PI*2,true));
    const flange=mould(tab,-13,6);
    if(x>0)flange.rotateZ(Math.PI);
    ears.push(flange.translate(x,y,0));
    const boss=new THREE.Shape().absarc(0,0,7,0,Math.PI*2,false);
    boss.holes.push(new THREE.Path().absarc(0,0,3.8,0,Math.PI*2,true));
    ears.push(mould(boss,-8.6,3).translate(x,y,0));
  }
  const parts=[mould(face,0,32),...webs];
  const returns=[...ears,...shelves];
  for(const y of [26,-30]){
    const buttress=outline([[-9,0],[0,0],[0,14],[-3,12],[-9,4]],.7);
    returns.push(mould(buttress,0,2).rotateX(Math.PI/2).translate(-31,y+6,-11));
  }
  for(const y of [56,67,78])returns.push(rib(63,y,0,2.8,2,22));
  for(const g of [...parts,...returns])g.rotateY(Math.PI/2);
  add("RearRight",[-602,483,-1755],[rubber,...parts],[nylon,...returns]);
}

function tankService(root:THREE.Object3D){
  const add=(name:string,at:RoutePoint,...layers:Layer[])=>{
    const mesh=new THREE.Mesh();
    mesh.name="Service981__fuel"+name;
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
    if(layers.length)place(mesh,mesh.matrixWorld,at,layers);
    return mesh;
  };
  const place=(mesh:THREE.Mesh,basis:THREE.Matrix4,at:RoutePoint,layers:Layer[])=>{
    for(const [, ...parts] of layers)for(const part of parts)part.translate(...at);
    fit(mesh,basis,...layers);
  };
  add("Flange",tankPort,...fuelFlange());
  add("Seal",tankPort,[rubber,axisTube([0,0,0],[0,1,0],
    [[0,60],[0,65],[1,66],[4,66],[6,65],[6,60],[5,59],[1,59]])]);
  add("Pump",tankPort,...fuelPump());
  add("Sender",tankPort,...fuelSender());
  add("Coupling",[0,0,0],[rubber,fillerCoupling()]);
  add("Cap",[0,0,0],...fillerCap(false));
  add("CapXYB",[0,0,0],...fillerCap(true));
  add("CapSeal",[0,0,0],[rubber,axisTube(fillerMouth,fillerAxis,
    [[0,22],[0,27],[1,28],[4,28],[5,26],[5,23],[4,22]])]);
  add("Pressure",[0,0,0],...frontFuelLine(false));
  add("Purge",[0,0,0],...frontFuelLine(true));
  const tray=add("BatteryTray",[-32,504,1104],...batteryCarrier());
  const battery=add("Battery",[0,0,0]),rail=add("BatteryRail",[0,0,0]);
  add("BatteryBar",[-68,504,1104],...batteryBar());
  const fuseBox=add("BatteryFuseBox",[0,0,0]);
  const fuses=["60A","60B","80"].map(key=>add("BatteryFuse"+key,[0,0,0]));
  const basis=tray.matrixWorld.clone();
  let active="";
  const resize=(spy:boolean,pr:string)=>{
    const b=batterySpec(spy,pr);
    if(active===b.code)return;
    const small=b.code==="194",start=small?-144:-180;
    tray.geometry.setDrawRange(0,small?Infinity:tray.geometry.groups[0].count);
    place(battery,basis,[-32+start+b.length/2,509.5,1104],batteryCase(b.length));
    place(rail,basis,[-32+start+b.length+13,504,1104],batteryRail());
    if(!active||(active==="194")!==small){
      const post=start-2;
      place(fuseBox,basis,[post,699.5,1047],batteryFuseBox());
      fuses.forEach((m,i)=>place(m,basis,[post,660.5,1047+i*19],batteryFuse(i===2)));
    }
    active=b.code;
  };
  tray.userData.fitBattery=resize;
  resize(false,"195");
  powerDistributor(add);
  luggageElectrics(add);
  entrySensors(add);
  wheelPressureUnits(root);
  tirePressureElectrics(add);
  rearBcmElectrics(add);
  parkingElectrics(add);
  startStopElectrics(add);
  dmeElectrics(add);
  pdkElectrics(add);
  dashElectrics(add);
  footwellElectrics(add,"L");
  footwellElectrics(add,"R");
  add("PumpControl",[-119,502.5,1104],...pumpController());
  const mount:RoutePoint=[51,504,1128];
  add("NvldMount",mount,...nvldBracket());
  add("Nvld",mount,...nvldSensor());
}

function tank([body,shield,filler]:THREE.Mesh[]){
  const pose=datum(-49.82,223.95,1007.97,Math.PI/2,1.38);
  const bottom=datum(-35.64,89.55,959.72,Math.PI/2,1.38);
  const level=(x:number,z:number)=>{
    const left=THREE.MathUtils.smoothstep(x,-145,145);
    const flank=THREE.MathUtils.smoothstep(Math.abs(x),65,145);
    const curve=z<975 ? .0033 : .0061;
    return Math.min(93,21+left*14+curve*(z-975)**2)-flank*9;
  };
  const shell=refit(body,(x,y,z)=>{
    const {smoothstep,lerp}=THREE.MathUtils;
    const base=1-smoothstep(y,102,230);
    const lateral=x+23*base;
    const height=lerp(y,level(x+23,z-49)+13.8+Math.max(0,y)*.46,base);
    const depth=z-49*base;
    const footwell=(66+40*smoothstep(lateral,-80,28))*smoothstep(height,102,148);
    const steering=(111-56*smoothstep(lateral,114,211))*smoothstep(height,124,188);
    const advance=lerp(footwell,steering,smoothstep(depth,853,1120));
    const z1=depth+advance*(1-smoothstep(height,255,357));
    const radial=Math.hypot(lateral-tankPort[0],z1-tankPort[2]);
    const land=(1-smoothstep(radial,78,121))*smoothstep(height,200,256);
    return [lateral,lerp(height,tankPort[1]-9,land),z1];
  },pose);
  shell.rotateX(Math.PI/2);
  openBush(shell,tankPort[0],-tankPort[2],61,true,220);
  shell.rotateX(-Math.PI/2);
  const pedestal=axisTube([0,0,0],[0,1,0],[[-18,18],[-18,29],[-13,28],
    [-4,26],[-1,26],[0,25],[0,19],[-1,18]]);
  const seat=pedestal.attributes.position;
  for(let i=0;i<seat.count;i++){
    if(seat.getY(i)<-10)seat.setY(i,seat.getY(i)+seat.getZ(i)*.41-2);
  }
  pedestal.computeVertexNormals();
  pedestal.translate(tankPort[0]-15,tankPort[1]-212,tankPort[2]);
  const throat=axisTube([0,0,0],[0,1,0],[[-18,59],[-18,66],[-11,74],[-9,78],[-6,78],
    [-3,73],[-3,69],[0,68],[0,59]]).translate(...tankPort);
  const tray=refit(shield,(x,y,z)=>{
    const offset=.68*(1-THREE.MathUtils.smoothstep(x+31,-145,0))-7.14*THREE.MathUtils.smoothstep(x+31,0,145);
    return [x+31,level(x+31,z-50)+(y-29)*.30+offset,z-50];
  },bottom);
  const spout=axisTube(fillerJoint,jointAxis,[[-24,15],[-24,24],[-12,24],[-6,21],
    [-4,21],[-2,18],[14,18],[16,17],[16,15]]);
  fit(body,pose,[nylon,shell,throat,pedestal,spout]);
  fit(shield,bottom,[0x515458,tray]);
  fit(filler,datum(-615.1,452.94,873.93,1.2141,1.38),[rubber,...fillerVentSpigot(),
    brakeTube([[-725,534,826],[-683,500,842],[-604,439,872],[-558,390,884],[-510,380,960],[-440,356,988],[-377,327,994]],21),
    axisTube(fillerJoint,jointAxis,[[71,15],[71,17],[73,18],[86,18],[89,21],[94,21],[94,15]])],
    [steel,fillerBracket(),axisTube(fillerMouth,fillerAxis,[[-42,20],[-42,23],[-36,25],[-32,25],[-10,27],[-7,30],
      [-2,30],[0,28],[0,21],[-3,20]]),between([-570,409,878],[-561,401,879],23)]);
}

function pedalBridge(){
  const frame:Geo[]=[
    deck([[302,861],[330,855],[351,840],[404,841],[418,858],[421,907],[407,943],[357,963],[305,950]],
      589,6,[[377,909,14],[336,901,7]],8,.65,10),
    deck([[300,943],[343,947],[406,930],[409,939],[355,958],[306,954]],596,11,[],3,.65)
  ];
  for(const x of [353,411]){
    const cheek=outline([[827,562],[839,545],[864,546],[881,560],[946,561],[926,590],[843,590]],6);
    cheek.holes.push(new THREE.Path().absarc(847,563,9.2,0,Math.PI*2,true),
      outline([[877,581],[891,567],[924,567],[916,581]],3));
    frame.push(cast(cheek,7,.65,12).rotateY(-Math.PI/2).translate(x,0,0),
      axisTube([x,563,847],[x+1,563,847],[[-5,8.4],[-5,14],[-4,15],[4,15],[5,14],[5,8.4]]),
      deck([[x-2,855],[x+2,855],[x+2,937],[x-2,937]],596,10,[],2,.5));
  }
  for(const z of [868,937])frame.push(deck([[301,z-2],[416,z-2],[416,z+2],[301,z+2]],596,10,[],1,.45));
  return frame;
}

function clutchUpperArm(){
  const hub=axisTube([382,563,847],[383,563,847],[[-24,11],[-24,17],[-22,19],[22,19],[24,17],[24,11]]);
  const web=outline([[825,433],[863,433],[874,476],[870,505],[858,555],[833,555],[827,499]],4);
  const parts=[hub,cast(web,5,.7).rotateY(-Math.PI/2).translate(382,0,0),
    deck([[364,825],[392,825],[392,863],[364,863]],434,3,[],1,.45)];
  for(const x of [367,397]){
    const wall=outline([[825,435],[863,435],[874,476],[869,509],[857,553],[832,553],[827,488]],4);
    wall.holes.push(outline([[837,507],[858,507],[850,538],[839,538]],4),
      outline([[834,445],[856,445],[861,464],[834,464]],3));
    parts.push(cast(wall,4,.55).rotateY(-Math.PI/2).translate(x,0,0));
  }
  for(const y of [440,469,502,543])parts.push(deck([[366,832],[398,832],[398,858],[366,858]],y,3,[],1,.45));
  for(const [y,z,d] of [[440,832,25],[469,861,-28],[505,833,22],[522,855,-20]]){
    const rib=outline([[z,y],[z+d,y+19],[z+d,y+22],[z,y+3]],1);
    parts.push(cast(rib,29,.45).rotateY(-Math.PI/2).translate(382,0,0));
  }
  parts.push(bush(382,488,857,15,9.5,29,true));
  return parts;
}

// WM 300519: the switch is integral. Fit the pushrod to the stock pedal;
// the firewall angle is estimated, not a measured mounting dimension.
function clutchMaster():Layer[]{
  const tube=(profile:XY[])=>axisTube([0,0,0],[0,0,1],profile);
  const shell:Geo[]=[
    tube([[78,7],[78,10],[83,12],[99,17],[109,18],[112,21],[118,21],[118,28],[120,29],
      [124,29],[125,21],[131,21],[133,18],[168,17],[178,15],[180,12],[180,7]]),
    tube([[179,5],[179,11],[184,11],[185,12],[188,12],[189,10],[189,5]]),
    axisTube([0,14,161],[0,15,161],[[0,4],[0,8],[5,8],[7,6],[18,6],[19,7],[22,6],[22,4]])
  ];
  for(const a of [0,Math.PI*.5,Math.PI,Math.PI*1.5]){
    shell.push(cast(outline([[13,130],[22,130],[20,164],[15,176],[13,176]],1.6),3,.4)
      .rotateX(Math.PI/2).rotateZ(a));
  }
  for(const a of [0,Math.PI*2/3,Math.PI*4/3]){
    shell.push(cast(outline([[17,-6],[24,-6],[25,5],[17,6]],1),6,.4).translate(0,0,108).rotateZ(a));
  }
  const port=outline([[-11,-7],[11,-7],[11,4],[7,8],[-8,8],[-11,4]],2);
  port.holes.push(outline([[-9,-5],[9,-5],[9,3],[6,6],[-7,6],[-9,3]],1));
  const socket=[
    cast(port,33,.36).translate(0,-19,174),
    cast(outline([[-11,-24],[11,-24],[11,-12],[6,-6],[-6,-6],[-11,-12]],2),32,.6).translate(0,0,143),
    deck([[-5,161],[5,161],[5,183],[-5,183]],-27,3,[],1,.45),
    tube([[72,5],[72,9],[75,11],[83,11],[86,13],[89,13],[89,6]])
  ];
  const rod=[tube([[9,.1],[9,5],[29,5],[31,6],[47,6],[47,8],[50,8],[50,5],[68,5],[69,7],[77,7],[77,.1]]),
    cast(outline([[-7,-7],[7,-7],[7,5],[4,8],[-6,8],[-7,5]],1.6),23,.7).translate(0,0,4)];
  const pins=[-6,-2,2,6].map(x=>between([x,-19,158],[x,-19,184],.75));
  const layers:Layer[]=[[0x32373c,...shell],[0x202428,...socket],[0x73797b,...rod],[0xb4a181,...pins]];
  for(const [, ...parts] of layers)for(const g of parts)g.rotateX(.58).translate(382,488,857);
  return layers;
}

function pedalJoint(body:THREE.Mesh,pose:THREE.Matrix4,spy:boolean){
  const add=(name:string,color:number,...pieces:Geo[])=>{
    const m=new THREE.Mesh();
    m.name="Service981__"+name;
    body.add(m);
    fit(m,pose,[color,...pieces]);
  };
  const box=(x:number,y:number,z:number,w:number,h:number,d:number)=>
    new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  const shaft=(profile:THREE.Vector2Tuple[])=>axisTube([265,563,847],[266,563,847],profile);
  const ring=(r:number,bore:number,w:number)=>shaft([[-w/2,bore],[-w/2,r-1],[-w/2+1,r],[w/2-1,r],[w/2,r-1],[w/2,bore]]);
  const stem=outline([[-9.7,433.3],[9.7,433.3],[16,476],[17,488],[-17,488],[-16,476]],1.5);
  stem.holes.push(new THREE.Path().absarc(0,469,5,0,Math.PI*2,true));
  const web=cast(stem,37,.65);
  web.applyMatrix4(new THREE.Matrix4().makeShear(0,0,.147,0,0,0)).translate(256.5-.147*433,0,850.8);
  const seam=deck([[245.8,830.5],[267.3,830.5],[267.3,871.1],[245.8,871.1]],434.5,3.4,[],1.8,.45);
  const arm:Geo[]=[web,seam,ring(20,11,46),box(265,543,848,32,12,34)];
  const sides=outline([[-18,477],[18,477],[18,533],[14,551],[-17,551]],4);
  for(const [x,y] of [[5,527],[-5,511],[4,496]])sides.holes.push(new THREE.Path().absarc(x,y,3.2,0,Math.PI*2,true));
  for(const s of [-1,1]){
    arm.push(cast(sides,4,.6).rotateY(Math.PI/2).translate(265+18*s,0,851));
  }
  add("pedalHead",nylon,...arm);
  const sleeve:Geo[]=[];
  const carrier:Geo[]=[
    bush(265,512,1017,65,41,16,true),
    deck([[227,846],[303,846],[320,930],[318,996],[310,1017],[220,1017],[210,945]],589,6,
      [[265,908,13],[265,966,10]],7,.7)
  ];
  for(const s of [-1,1]){
    const x=265+s*31;
    const ear=outline([[-21,588],[-21,561],[-11,546],[6,544],[24,553],[37,589]],6);
    ear.holes.push(new THREE.Path().absarc(0,563,8.7,0,Math.PI*2,true));
    carrier.push(cast(ear,10,.5,16).rotateY(-Math.PI/2).translate(x,0,847),
      ring(15,8.2,12).translate(31*s,0,0));
    const rib=outline([[885,586],[945,478],[1017,479],[1017,586]],6);
    rib.holes.push(outline([[910,572],[948,513],[997,570]],5),
      outline([[951,491],[1001,491],[1001,549]],5));
    carrier.push(cast(rib,6,.7).rotateY(-Math.PI/2).translate(265+46*s,0,0),
      between([x,553,857],[265+46*s,523,943],5),
      between([265+46*s,579,1007],[265+43*s,550,1016],7),
      between([x,600,864],[265+43*s,593,994],3.5));
    const insert=shaft([[4,8.1],[4,10.2],[6,10.95],[23,10.95],[23,15],[25,15],[26,14],[26,8.1]]);
    if(s<0)insert.rotateY(Math.PI).translate(530,0,1694);
    if(spy)add(s>0?"clutchSleeveL":"clutchSleeveR",rubber,insert.clone().translate(382-265+s,0,0));
    sleeve.push(insert);
  }
  for(const z of [882,940,992])carrier.push(box(265,596,z,84,9,4));
  add("pedalCarrier",nylon,...carrier,...pedalBridge());
  if(spy){
    add("clutchHead",nylon,...clutchUpperArm());
    const cylinder=new THREE.Mesh();
    cylinder.name="Service981__clutchMaster";
    body.add(cylinder);
    fit(cylinder,pose,...clutchMaster());
  }
  add("pedalSleeves",rubber,...sleeve);
  add("pedalPivot",steel,shaft([[-42,.1],[-42,6],[-40,7.9],[-39,7.9],[-39,7.2],[-37,7.2],
    [-37,7.9],[37,7.9],[37,11.5],[41,11.5],[42,10],[42,.1]]));
  add("pedalLock",steel,shaft([[-39,7.3],[-39,12],[-37,12],[-37,7.3]]));
  const clips:Geo[]=[box(265,512,839,31,43,5),bush(265,512,849,15.4,13.65,15,true)];
  for(const s of [-1,1]){
    clips.push(box(265,512+s*18,853,31,7,28),box(265,512+s*22,850,22,5.7,22),
      box(265+15*s,512,850,2,35,20),box(265+14*s,512,863,4,19,7));
  }
  for(const y of [498,506,518,526])clips.push(box(265,y,835,29,2,4));
  add("rodSupport",0xd6cfba,...clips);
  const cup:THREE.Vector2Tuple[]=[[841.5,.1],[841.5,12.5],[842.5,13.5],[856.5,13.5],[858,11],[858,8.45]];
  for(let i=0;i<=24;i++){
    const a=THREE.MathUtils.lerp(.95,Math.PI-.01,i/24);
    cup.push([852+10.2*Math.cos(a),10.2*Math.sin(a)]);
  }
  add("rodCup",0xccaa73,axisTube([265,512,0],[265,512,1],cup));
}

type RoutePoint=THREE.Vector3Tuple;

class StationCurve extends THREE.CatmullRomCurve3 {
  override getUtoTmapping(u:number){return u;}
}

function vacuumTube(points:RoutePoint[],radius=7.5){
  const path=new StationCurve(points.map(p=>new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(path,(points.length-1)*9,radius,14);
}

function vacuumSocket(at:RoutePoint,toward:RoutePoint){
  const sleeve=axisTube(at,toward,[[0,7.5],[0,12.2],[1,13],[4,13],[5,12],[5,10.8],
    [9,10.8],[9,12],[12,12],[13,10.6],[22,10.6],[25,9],[26,7.5]]);
  const rib=axisTube(at,toward,[[27,7.5],[27,8.8],[28,9.4],[30,9.4],[31,8.8],[31,7.5]]);
  return [sleeve,rib];
}

const vacuumMouth:RoutePoint=[226,148,-599];
const pumpOrigin:RoutePoint=[154,191,-655];
const pumpInlet:RoutePoint=[104,203,-631];

function pumpCasting():Layer[]{
  const bore=(x:number,y:number,r:number)=>new THREE.Path().absarc(x,y,r,0,Math.PI*2,true);
  const face=outline([[-48,8],[-43,21],[-43,36],[-39,41],[-30,42],[-20,39],
    [-12,41],[16,41],[27,37],[36,40],[43,36],[43,26],[39,17],[42,7],
    [42,-10],[37,-22],[41,-30],[38,-36],[30,-40],[21,-36],[11,-41],
    [-8,-42],[-25,-35],[-36,-23],[-41,-10],[-42,1]],6);
  const mounts:THREE.Vector2Tuple[]=[[-35,33],[35,32],[33,-31]];
  for(const [x,y] of mounts)face.holes.push(bore(x,y,4.1));
  face.holes.push(bore(0,0,25.8),bore(-22,31,5.6));
  const base:Geo[]=[cast(face,9,.65,8).translate(0,0,4.5)];
  const spin=(profile:THREE.Vector2Tuple[])=>axisTube([0,0,0],[0,0,1],profile);
  base.push(spin([[-6,18],[-6,24],[-5,25.6],[0,25.6],[0,25.2],[3,25.2],
    [3,25.6],[9,25.6],[9,36],[10,38],[15,39.5],[20,39.5],[21,41],
    [24,41],[25,39],[25,18]]));
  const land=outline([[-30,22],[-18,20],[-11,25],[-12,37],[-26,39],[-30,34]],4);
  land.holes.push(bore(-22,31,5.6));
  base.push(cast(land,12,.5,6).translate(0,0,15));
  for(const [x,y] of mounts){
    base.push(bush(x,y,13,7.5,3.45,26,true));
    const angle=Math.atan2(y,x),length=Math.hypot(x,y);
    const gusset=outline([[35,8],[length-4,8],[length-4,24],[38,29],[35,29]],2);
    base.push(cast(gusset,4,.45).rotateX(Math.PI/2).rotateZ(angle));
  }
  const cap=(profile:THREE.Vector2Tuple[])=>new THREE.LatheGeometry(
    profile.map(([z,r])=>new THREE.Vector2(r,z)),56).rotateX(Math.PI/2);
  const cover=cap([[25,0],[25,39.3],[26,40.3],[28,40.3],[29,39.3],[30,39.1],
    [47,38.6],[49,38.2],[50.5,37.1],[51.4,35.6],[51.9,33],[52.3,26],[52.5,17],[52.55,6],[52.55,0]]);
  const emboss=cap([[0,0],[0,9.8],[.9,9.7],[1.2,9],[1.2,6],[1.2,0]]).translate(12,-3,52);
  const lip=spin([[24,38.8],[24,40.5],[25.2,40.5],[25.2,38.8]]);
  const inlet=axisTube([-50,12,24],[-49,12,24],[[0,6],[0,10],[1.5,11],[5,11],
    [6,10.2],[11,10.2],[13,12.1],[18,12.1],[18,6]]);
  const lug=outline([[-55,-8],[-51,-12],[-43,-11],[-33,-5],[-32,17],[-43,16],[-54,9]],4);
  lug.holes.push(bore(-48,-4,3.85));
  base.push(inlet,cast(lug,17,.45,8).translate(0,0,16));
  for(const g of [...base,cover,emboss,lip])g.translate(...pumpOrigin);
  return [[0x8c8f92,...base],[0xb5b7b9,cover,emboss],[0x505355,lip]];
}

function pumpLine():Layer[]{
  const path:RoutePoint[]=[[91,203,-631],[91,215,-630],[93,232,-627],[103,240,-622],
    [121,241,-618],[161,238,-610],[181,236,-606],[193,231,-602],[202,217,-599],
    [210,196,-599],[219,169,-599],vacuumMouth];
  const union=axisTube(pumpInlet,path[0],[[0,5.8],[0,10.8],[2,11.4],[5,11.4],
    [6,10],[12,10],[15,8],[15,5.8]]);
  const saddle=outline([[82,195],[87,187],[101,181],[109,181],[113,185],[113,191],
    [101,199],[98,211],[84,211]],3.8);
  saddle.holes.push(new THREE.Path().absarc(106,187,3.9,0,Math.PI*2,true));
  const ear=outline([[-17,0],[-9,-3],[0,1],[8,13],[7,23],[2,28],[-6,27],[-13,15]],4);
  ear.holes.push(new THREE.Path().absarc(0,20,3.9,0,Math.PI*2,true));
  const foot=cast(ear,3,.45,7).rotateY(Math.PI/2).translate(217,202,-618);
  const flange=cast(outline([[0,0],[15,3],[16,14],[6,18],[0,16]],3),3,.4,5)
    .rotateX(Math.PI/2).translate(202,211,-616);
  const end=axisTube(vacuumMouth,[225,151,-599],[[0,8],[0,10],[1,10.5],[4,10.5],
    [5,10],[6,10],[7,10.3],[17,10.3],[18,9.8],[18,7.4],[21,6.4],[21,5.5],[14,5.5],[14,8]]);
  return [[0x90979b,vacuumTube(path,6.5),union,end],[steel,
    cast(saddle,3,.45,7).translate(0,0,-629),foot,flange]];
}

function installPump(parent:THREE.Mesh,basis:THREE.Matrix4){
  const add=(name:string,...layers:Layer[])=>{
    const m=new THREE.Mesh();
    m.name="Service981__vacuum"+name;
    parent.add(m);
    fit(m,basis,...layers);
  };
  add("Pump",...pumpCasting());
  add("Rigid",...pumpLine());
  for(const [name,x,y,r] of [["OilSeal",-22,31,5],["DriveSeal",0,0,27]] as const){
    const torus=new THREE.TorusGeometry(r+1.25,1.25,12,r===5?32:64);
    add(name,[rubber,torus.translate(x,y,-.95).translate(...pumpOrigin)]);
  }
}

function vacuumSaddle(radius:number,width:number,opening:number,angle:number){
  const band=new THREE.Shape().absarc(0,0,radius+2.15,opening,2*Math.PI-opening,false);
  band.absarc(0,0,radius+.47,2*Math.PI-opening,opening,true).closePath();
  return cast(band,width,.24,12).rotateZ(angle);
}

function supportEye(radius:number,bore:number,height:number){
  const a=height/2;
  const profile=[[radius-.3,-a],[radius,.3-a],[radius,a-.3],[radius-.3,a],
    [bore+.3,a],[bore,a-.3],[bore,.3-a],[bore+.3,-a],[radius-.3,-a]];
  return new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),24);
}

function brakeVacuumBridge(){
  // 604-015 and 604-010 share this carrier; distances are relative to the vacuum pipe.
  const base=deck([[-6,-6],[-1,-8],[12,-8],[17,-10],[23,-8],[35,-7],[40,-5],[54,-6],
    [57,-4],[57,4],[54,6],[40,5],[35,7],[23,8],[17,10],[12,8],[-1,8],[-6,6]],
    -10.4,2.8,[[17,0,3.1]],2.6,.3,8);
  const parts:Geo[]=[base,supportEye(6.3,2.85,16).translate(17,-3,0),
    vacuumSaddle(7.5,15,.93,Math.PI/2)];
  for(const x of [32,52]){
    parts.push(vacuumSaddle(2.375,11,.8,Math.PI/2).translate(x,-1,0));
  }
  for(const z of [-4.3,4.3]){
    const cheek=outline([[3,-10],[7,-5],[10,-2],[15,-2],[15,-10]],1);
    const rib=outline([[20,-10],[20,-1],[24,-2],[30,-5],[35,-5],[39,-7],
      [45,-7],[50,-5],[55,-4],[56,-10]],1.2);
    parts.push(cast(cheek,1.6,.22).translate(0,0,z),cast(rib,1.6,.22).translate(0,0,z));
  }
  return parts;
}

function vacuumComb(){
  const beam=deck([[-48,-5],[-44,-6],[36,-6],[43,-4],[43,4],[36,6],[-44,6],[-48,5]],
    -10.9,6,[[-15,0,2.8],[37,0,2.8]],2,.35,8);
  const parts:Geo[]=[beam,vacuumSaddle(7.5,14,.85,Math.PI/2)];
  for(const x of [-36,-24,16,27]){
    parts.push(vacuumSaddle(3.1,10,.82,Math.PI/2).translate(x,-3.2,0));
  }
  for(const x of [-15,37]){
    parts.push(supportEye(5.4,2.7,16).translate(x,-6,0));
  }
  for(const z of [-6.25,6.25]){
    const rib=outline([[-45,-13],[-44,-9],[-19,-9],[-15,-11],[31,-11],[37,-13]],1);
    parts.push(cast(rib,1.45,.18).translate(0,0,z));
  }
  return parts;
}

function vacuumFloorBracket(){
  const web=outline([[-9,-21],[-9,-4],[-7,0],[7,0],[9,-4],[9,-21],[6,-24],[-6,-24]],2.4);
  web.holes.push(new THREE.Path().absarc(0,-14,4.05,0,Math.PI*2,true));
  const side=cast(web,3,.35,8).rotateY(Math.PI/2).translate(9.6,0,0);
  const eye=supportEye(5.9,3.7,7).rotateZ(-Math.PI/2).translate(9,-14,0);
  const toe=outline([[1,-24],[2,-21],[8,-20],[11,-19.5],[11,-24],[9,-27],[3,-27]],1.6);
  const parts:Geo[]=[vacuumSaddle(7.5,16,.91,Math.PI),side,eye,cast(toe,17,.4)];
  for(const z of [-7,7]){
    const rib=outline([[1,-10],[7,-6],[9,-6],[9,-22],[2,-22],[4,-19],[6,-12]],1);
    parts.push(cast(rib,1.7,.23).translate(0,0,z));
  }
  return parts;
}

function vacuumRearBracket(){
  const parts:Geo[]=[vacuumSaddle(7.5,12,.98,Math.PI),supportEye(5.3,2.85,18).translate(16,0,0)];
  for(const side of [-1,1]){
    parts.push(deck([[0,-6],[16,-6],[20,-4],[21,0],[20,4],[16,6],[0,6]],
      side*9.15,2.6,[[16,0,2.85]],1.6,.28,7));
  }
  return parts;
}

function vacuumSupports(body:THREE.Mesh,mount:THREE.Matrix4,center:THREE.TubeGeometry){
  const make=(key:string)=>{
    const m=new THREE.Mesh();
    m.name="Service981__support"+key;
    body.add(m);
    return m;
  };
  const place=(mesh:THREE.Mesh,tube:THREE.TubeGeometry,t:number,roll:number,parts:Geo[])=>{
    const curve=tube.parameters.path;
    const z=curve.getTangent(t).negate();
    const x=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),z).normalize();
    const y=new THREE.Vector3().crossVectors(z,x);
    const frame=new THREE.Matrix4().makeBasis(x,y,z).setPosition(curve.getPoint(t));
    for(const g of parts)g.rotateZ(roll).applyMatrix4(frame);
    fit(mesh,mount,[nylon,...parts]);
  };
  place(make("Comb"),center,2.42/16,0,vacuumComb());
  place(make("Bridge"),center,14.88/16,0,brakeVacuumBridge());
  const floor=vacuumFloorBracket();
  [10.84,13.36,14.38,15.32].forEach((k,i)=>{
    place(make("Floor"+(i+1)),center,k/16,i===0 ? .62 : 0,i===3?floor:floor.map(g=>g.clone()));
  });
  const rearFloor=[make("Floor5"),make("Floor6")];
  const near=make("Rear1"),far=make("Rear2");
  return (rear:THREE.TubeGeometry,spy:boolean)=>{
    const path=rear.parameters.path;
    const distances=path.getLengths();
    const at=(ratio:number)=>{
      const distance=distances[distances.length-1]*ratio;
      const i=distances.findIndex(d=>d>=distance);
      return (i-1+(distance-distances[i-1])/(distances[i]-distances[i-1]))/(distances.length-1);
    };
    const length=distances[distances.length-1];
    // PET 604-015: the two upright saddles on #3 match #7 (six total), not the single multi-slot #6.
    for(const [i,mm] of [39,183].entries()){
      place(rearFloor[i],rear,at(mm/length),0,vacuumFloorBracket());
    }
    place(near,rear,at(spy ? .56 : .47),spy ? -.12 : .48,vacuumRearBracket());
    if(!spy||!far.userData.frontAxle)place(far,rear,at(.78),0,vacuumRearBracket());
    far.visible=!spy;
  };
}

function servoVacuum(front:THREE.Mesh,basis:THREE.Matrix4,body:THREE.Mesh,mount:THREE.Matrix4){
  const elbow:RoutePoint=[-129,254,1296],joint:RoutePoint=[-154,74,-75];
  const neck:RoutePoint=[-119,318,1233];
  fit(front,basis,[rubber,
    vacuumTube([[172,512,1195],[172,512,1223],[123,485,1210],[116,412,1185],[84,353,1184],
      [-88,347,1180],neck,elbow],8),between([172,512,1193],[172,512,1213],13)],
    [nylon,...vacuumSocket(elbow,neck)]);
  const middle=new THREE.Mesh(),rear=new THREE.Mesh();
  middle.name=vacuumCenter;rear.name=vacuumRear;
  front.add(middle,rear);
  const center:RoutePoint[]=[elbow,[-134,222,1327.5],[-149,200,1343],[-203,183,1346],
    [-262,180,1314],[-319,163,1280],[-345,147,1232],[-351,136,1120],[-349,128,995],
    [-344,102,844],[-324,83,768],[-255,74,682],[-174,74,596],[-154,74,533],
    [-154,74,373],[-154,74,144],joint];
  const centerTube=vacuumTube(center);
  const supportRear=vacuumSupports(body,mount,centerTube);
  fit(middle,basis,[nylon,centerTube],[rubber,
    axisTube(elbow,center[1],[[0,7.5],[0,10],[3,10],[5,9],[12,9],[14,7.5]]),
    ...vacuumSocket(joint,center[center.length-2])]);
  installPump(front,basis);
  let previous:boolean|undefined;
  const update=(spy:boolean)=>{
    if(previous===spy)return;
    const bend:RoutePoint[]=spy?
      [[-154,74,-304],[-143,76,-347],[-98,84,-389],[-29,107,-421],
        [34,128,-470],[82,143,-468],[107,140,-488],[112,123,-536],
        [130,116,-572],[151,121,-591],[169,129,-599]]:
      [[-154,74,-285],[-148,76,-315],[-112,82,-338],[-101,95,-368],
        [-103,127,-399],[-73,139,-416],[-24,134,-438],[-7,136,-473],
        [24,140,-478],[46,145,-505],[77,145,-513],[98,151,-502],
        [110,139,-519],[119,114,-548],[135,108,-579],[155,123,-597],[167,129,-599]];
    const corner:RoutePoint=[232,130,-599];
    const path:RoutePoint[]=[joint,[-154,74,-146],...bend,[184,130,-599],corner];
    const elbow=axisTube(corner,vacuumMouth,[[-9,.001],[-9,9],[-8,10.5],[7,10.5],[8,11.8],
      [10,11.8],[11,10.3],[13,10.3],[14,11.2],[16,11.2],[17,10.7],[17,7.9],[30,7.9],[31,7],[31,5.6],[0,5.6],[0,.001]]);
    const neck=axisTube(corner,[231,130,-599],[[0,6],[0,10],[18,10],[18,11.5],
      [21,11.5],[22,10],[34,10],[37,8],[38,7.5],[38,6]]);
    const sole=outline([[-11,-5],[-8,-9],[6,-9],[10,-6],[10,6],[6,9],[-8,9],[-11,5]],3);
    const pad=cast(sole,3,.5,5).rotateX(-Math.PI/2).translate(0,-9,0)
      .rotateZ(Math.atan(1/3)).translate(...corner);
    const rearTube=vacuumTube(path);
    supportRear(rearTube,spy);
    fit(rear,basis,[rubber,rearTube],
      [nylon,axisTube(joint,path[1],[[0,7.5],[0,9.6],[3,9.6],[5,8.5],[12,8.5],[13,7.5]]),elbow,neck,pad]);
    previous=spy;
  };
  return update;
}

function servo([body,reservoir,master,vacuum,seal,boot]:THREE.Mesh[],spy:boolean){
  const pose=(x:number,y:number,z:number,tilt=0)=>datum(x,y,z,1.6621,1,tilt);
  const axial=(profile:THREE.Vector2Tuple[])=>axisTube([265,512,0],[265,512,1],profile);
  const drum=axial([[1034,18],[1034,77],[1047,113],[1057,128],[1069,136],[1080,139],[1145,139],
    [1154,136],[1164,126],[1172,104],[1198,63],[1202,49],[1202,17]]);
  const ribs=[1082,1093,1124,1135].map(z=>axial([[z,138],[z+1,141],[z+4,142],[z+6,138]]));
  const mount=pose(358.79,464.76,1104.04).multiply(new THREE.Matrix4().makeRotationZ(Math.PI/12));
  pedalJoint(body,mount,spy);
  fit(body,mount,[0x34373a,drum,...ribs,
    axial([[1197,34],[1203,43],[1209,42],[1211,40],[1211,21],[1207,21],[1207,17],[1197,17]]),
    between([172,512,1164],[172,512,1195],22,15),between([358,512,1164],[358,512,1191],21,15)],
    [steel,between([265,512,1039],[265,512,852],7),axial([[1034,6],[1034,19],[1045,19],[1045,6]]),new THREE.SphereGeometry(10,24,16).translate(265,512,852)]);
  fit(boot,pose(349.74,403.75,732.88),[rubber,axial([[942,8],[942,20],[950,22],[952,31],[959,32],[964,24],
    [969,33],[976,34],[981,26],[986,34],[993,35],[997,28],[1003,35],[1015,35],[1018,39],[1025,39],[1025,8]])]);
  fit(seal,pose(363.11,467.14,1025.94,.205),[rubber,bush(265,512,1029.5,70,17,9,true)]);
  const masterPose=pose(358.52,471.32,1263.38);
  const port=(z:number,path:THREE.Vector2Tuple[])=>axisTube([265,0,z],[265,1,z],path);
  fit(master,masterPose,[steel,
    axial([[1203,3],[1203,17],[1211,17],[1211,32],[1222,32],[1228,23],[1309,23],[1318,20],[1362,20],[1367,16],[1367,3]]),
    ...masterSeats(),...reservoirSeats.map(([,z])=>port(z,[
      [526,7],[526,14],[529,15],[540,15],[541,14],[541,11.5],[535,11.5],[535,7]]))]);
  const addSeal=(name:string,geometry:Geo)=>{
    const m=new THREE.Mesh();
    m.name=name;
    master.add(m);
    fit(m,masterPose,[rubber,geometry]);
  };
  for(const [key,z] of reservoirSeats)addSeal(key,port(z,[
    [535,8.6],[535,10.6],[536,11.5],[537.5,11.5],[538,11],[539.8,11],[541,11.5],
    [541,14.3],[541.6,15],[544.5,15],[545.5,14],[545.5,9.3],[544.2,8],[542,8],
    [541.6,8.4],[538,8.4],[537.5,8],[535.8,8]]));
  addSeal(masterSeal,new THREE.TorusGeometry(19,2,12,64).translate(265,512,1209));
  const base=pose(292.69,508.23,1284.15);
  const footprint:THREE.Vector2Tuple[]=[[129,1220],[197,1201],[288,1228],[307,1260],[298,1338],[264,1361],[152,1355],[120,1316]];
  const skin=(scale:number,y:number,h:number,e:number)=>deck(footprint,y,h,[],18,e).scale(scale,1,scale).translate(213*(1-scale),0,1283*(1-scale));
  fit(reservoir,base,[plastic,skin(.87,564,37,6),skin(1,584,5,1),skin(.95,595,18,5),
    between([201,602,1290],[201,622,1290],33,25),
    ...reservoirSeats.map(([,z])=>port(z,[[536,5.5],[536,7],[537,8],[551,8],[551,5.5]])),
    ...[1265,1302].map(z=>between([297,579,z],[316,575,z],5))]);
  const cap=new THREE.Mesh();
  cap.name=capName;reservoir.add(cap);
  const knurl=Array.from({length:28},(_,i)=>{
    const angle=i*Math.PI/14;
    return new THREE.BoxGeometry(2,10,3).rotateY(angle).translate(201+29*Math.sin(angle),626,1290+29*Math.cos(angle));
  });
  fit(cap,base,[rubber,between([201,619,1290],[201,634,1290],29,28),...knurl],
    [0xdca526,bush(201,634,1290,19,17,1.3)]);
  const update=servoVacuum(vacuum,pose(81.62,353.1,1236.28),body,mount);
  update(spy);
  return update;
}

export function prepareFrontSystems(root:THREE.Object3D,id:string,spy=false){
  const spec=id===charcoal ? [5409,1739,1530,1332,1285,916] : id===brakes ? [5424,2228,1382,1110,1009,702] : id===fuel ? [13658,5177,2008] : null;
  if(!spec)return;
  const list=spec.map((_,i)=>root.getObjectByName("tripo_part_"+(i===5 ? 6 : i)+(id===fuel?"_201":"")));
  if(!list.every((m,i):m is THREE.Mesh=>m instanceof THREE.Mesh && m.geometry.attributes.position.count===spec[i]))return;
  if(id===charcoal)canister(list);
  else if(id===brakes)return servo(list,spy);
  else {
    tank(list);
    tankService(root);
    const duplicate=root.getObjectByName("tripo_part_5_201");
    if(duplicate instanceof THREE.Mesh && duplicate.geometry.attributes.position.count===869){
      duplicate.removeFromParent();
      duplicate.geometry.dispose();
    }
  }
}
