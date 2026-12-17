import {Data as D,Engine as E,Core as C,sandbox} from "./economy_runtime.mjs";
import assert from "node:assert/strict";
const T=Date.UTC(2026,11,16,2),H=3600000,B=E.Base,P=E.Production,A=C.AmmoStacks,S=E.Sites;
// 白昼尽头，Band 2 苍穹据点。每个场景均从同一份隔离存档开始。
let clock=T;
sandbox.Date=class extends Date {static now(){return clock}};
sandbox.Math.random=C.makeRng(11);
const base=E.State.defaultState(T,D);
const id="node_3";
function fresh(){
 clock=T;sandbox.Math.random=C.makeRng(11);
 const s=structuredClone(base);
 s.rngSeed=11;s.base.bodyLevel=1;s.base.nodeId=id;s.lastSeen=T;
 s.res.credits=1e7;s.res.fe_alloy=1e5;s.res.fe_ore=1e5;s.res.planet_gas=1e5;s.res.crude_fullerene=1e5;
 B.setFuel(s,1e6);
 return s;
}
function must(r){assert.ok(r.ok,r.err||r.reason);return r}
function worker(s,i,skill,lv){
 while(s.members.length<=i)must(E.State.recruitMember(s,D,sandbox.Math.random));
 const m=s.members[i];m.skills[skill]=E.State.xpAtLevel(lv);
 m.mods={creditMult:{},yieldMult:{},xpMult:{},learnMult:1};m.passion={};m.fitted={high:[],mid:[],low:[],rig:[]};return m;
}
function gather(key){
 const s=fresh(),n=s.starMap.nodes.find(n=>n.id===id),b=n.bodies.find(b=>b.abundance?.[key]>0);
 const m=worker(s,0,key==="fe_ore"?"mining":"gas",35);
 must(E.Dispatch.assign(s,m.id,"mine",{nodeId:id,bodyId:b.id,oreId:key}));
 const before=s.res[key];clock+=H;E.Settle.settle(s,clock);
 const amount=s.res[key]-before;assert.ok(amount>0);
 console.log(key,b.abundance[key],amount);return amount;
}
const ore=gather("fe_ore"),gas=gather("crude_fullerene");
function planet(level){
 const s=fresh(),b=s.starMap.nodes.find(x=>x.id===id).bodies.find(b=>b.planetType==="gas");
 must(S.deploy(s,id,b.id));
 for(let i=1;i<level;i++){Object.assign(s.res,{ni_alloy:100,bo_alloy:100});must(S.upgrade(s,b.id))}
 const before=s.res.planet_gas;clock+=H;E.Settle.settle(s,clock);
 const r=must(S.collect(s,b.id));assert.equal(r.resKey,"planet_gas");
 const amount=s.res.planet_gas-before;assert.ok(amount>0);
 console.log("planet",level,amount,S.renewCostOf(s,b.id),S.durationOf(s,b.id),S.capOfSite(s,b.id));return amount;
}
const planetGas=planet(1);planet(2);planet(3);
assert.ok(ore>=864&&gas>=1356&&planetGas>=648);
const nodes=base.starMap.nodes.filter(n=>n.trialOpen&&n.raid?.band===2);
const sources=nodes.filter(n=>n.bodies.some(b=>b.planetType==="gas")&&
 ["fe_ore","crude_fullerene"].every(k=>n.bodies.some(b=>b.abundance?.[k]>0)));
console.log("Band 2 nodes / all three local sources",nodes.length,sources.length);
function layout(s,sm,eq,level,lean=false){
 const ids={};let i=0;
 for(const [type,count] of [["smelt",sm],["equip",eq]]){
  const list=ids[type]=s.base.modules.installed.filter(x=>B.moduleAt(s,x.slotId).type===type).map(x=>x.slotId);
  while(list.length<count){
   const slot=B.stateSlots(s).find(x=>!x.core&&!B.moduleAt(s,x.id));
   const mod={id:type+"_"+list.length,type,tier:1};s.base.modules.owned.push(mod);
   must(B.installModule(s,slot.id,mod.id));list.push(slot.id);
  }
  if(level)for(const slotId of list){
   if(lean && type==="smelt" && slotId===list[1])continue;
   const m=worker(s,i++,B.QUEUE_SKILL[type],level);
   must(E.Dispatch.assign(s,m.id,"station",{slotId}));
   assert.equal(B.stationWorker(s,type,slotId).member.id,m.id);
  }
 }
 assert.ok(B.powerReport(s).ok);return ids;
}
function capacity(level,type){
 const s=fresh(),ids=layout(s,1,1,level);
 if(type==="smelt")must(P.enqueue(s,"smelt","smelt_fe_alloy",3000,ids.smelt[0]));
 if(type==="ammo")must(P.enqueueAmmo(s,"mk_ammo_laser",3000,ids.equip[0]));
 if(type==="fuel")must(P.enqueueFuel(s,"fuel_t1",3000,ids.equip[0]));
 const stock=()=>type==="smelt"?s.res.fe_alloy:type==="ammo"?s.res.ammo_laser:s.base.fuel;
 const before=stock();clock+=H;P.processWithFuel(s,clock,3600);
 return Math.round(stock()-before+(type==="fuel"?B.maintenance(s).hourly:0));
}
if(!process.argv.includes("--short")&&!process.argv.includes("--long"))for(const lv of [0,20,35,60])console.log("capacity",lv,...["smelt","ammo","fuel"].map(t=>capacity(lv,t)));

function fleetRun(level,lean=false,hours=1,requeue=true){
 const s=fresh(),n=s.starMap.nodes.find(n=>n.id===id);
 assert.equal(n.raid.band,2);assert.equal(n.raid.faction,"angel");
 const ids=layout(s,2,2,level,lean);
 s.tech.levels.combat_squad_1=1;s.tech.levels.combat_squad_2=1;
 for(let i=4;i<9;i++){
  const combat=i>=6,m=worker(s,i-Number(lean),combat?"combatLaser":i===4?"mining":"gas",35);
  m.pendingHull=false;m.shipUid="sim_ship_"+i;m.shipId=combat?"dawnlight":"rookie_corvette";
  s.ships.push({id:m.shipUid,shipId:m.shipId,memberId:m.id,nodeId:id,status:"idle",enhancementLevel:0});
  if(combat){
   for(const k of ["defense","capacitor","piloting"])m.skills[k]=E.State.xpAtLevel(35);
   m.fitted.high=Array.from({length:3},()=>C.EquipInstances.create(s,"t1_medium_laser",[],0));
   m.fitted.mid=[C.EquipInstances.create(s,"t1_medium_shield_booster",[],0)];
   m.hp=D.Ships.maxHpOf(m,s);
   must(E.Dispatch.assign(s,m.id,"combat",{nodeId:id}));
  }else{
   const key=i===4?"fe_ore":"crude_fullerene",b=n.bodies.find(b=>b.abundance?.[key]>0);
   must(E.Dispatch.assign(s,m.id,"mine",{nodeId:id,bodyId:b.id,oreId:key}));
  }
 }
 const planet=n.bodies.find(b=>b.planetType==="gas");must(S.deploy(s,id,planet.id));
 s.combatFocus=null;
 s.res.ammo_laser=12000;s.ammo=[];A.add(s,{type:"laser",tier:"T1",qty:12000});
 Object.assign(s.res,{fe_ore:864,fe_alloy:864,crude_fullerene:1356,planet_gas:648});
 B.setFuel(s,50000);
 const stocks=()=>[s.res.fe_ore,s.res.fe_alloy,s.res.crude_fullerene,s.res.planet_gas,s.res.ammo_laser,s.base.fuel,s.res.credits,s.res.lp];
 const start=stocks();
 function enqueue(){
 for(const [j,slot] of ids.smelt.entries())must(P.enqueue(s,"smelt","smelt_fe_alloy",lean?[610,254][j]:432,slot));
 for(const slot of ids.equip){
  must(P.enqueueAmmo(s,"mk_ammo_laser",108,slot));
  must(P.enqueueFuel(s,"fuel_t1",226,slot));
 }
 }
 enqueue();
 let result;const fn=E.Combat.advance;
 E.Combat.advance=(...args)=>result=fn(...args);
 try{
 for(let i=1;i<=(requeue?hours:1);i++){
  clock=T+H*(requeue?i:hours);E.Settle.settle(s,clock);
  must(S.collect(s,planet.id));
  console.log("checkpoint",i,Math.round(result.fightSec),stocks().map(Math.round));
  if(requeue)assert.ok(result.fightSec>=3599.99);
  if(i<hours&&requeue)enqueue();
 }
 }finally{E.Combat.advance=fn}
 if(hours>1){console.log("long-final",level,s.members.length,stocks().map(x=>Math.round(x)),s.res.credits,s.res.lp);return;}
 const change=stocks().map((v,i)=>v-start[i]);
 const delta=change.map(Math.round);
 const queues=[s.base.industry.smeltQueue,s.base.industry.equipQueue].map(q=>q.map(v=>[v.recipeId,v.done,v.repeat]));
 console.log("fleet",level,s.members.length,E.Wage.totalDue(s),B.powerReport(s),Math.round(result.fightSec),result.ammoUsed,Math.round(50000+45200-s.base.fuel),delta,queues);
 assert.ok(result.fightSec>=3599.99);
 assert.equal(s.members.length,lean?8:9);
 assert.ok(queues.every(q=>q.length===0));
 assert.ok(change.slice(0,6).every(x=>x>=-1e-6));
 assert.ok(Math.abs(change[4] + result.ammoUsed.ammo_laser - 10800)<1e-5);
 assert.equal(s.base.fuel,s.res.fuel);
 assert.ok(!E.Wage.teamOverdue(s));
}
if(process.argv.includes("--long")){fleetRun(35,true,6);fleetRun(35,true,6,false)}else{fleetRun(35);fleetRun(35,true);}



