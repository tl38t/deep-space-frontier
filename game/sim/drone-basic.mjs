import {Data,Engine as E,Core,sandbox} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
const T=Date.UTC(2026,11,28), D=E.Drones,C=E.Combat;
sandbox.Date=class extends Date{static now(){return T}};
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(11)});
for(const ship of Object.values(Data.Ships.SHIPS))if(!ship.wingLimit)assert.equal(ship.linkMbps,[0,5,10,20,50,75,100,150][Data.Ships.shipClassOf(ship.id)]);
console.log('ships',Object.keys(Data.Ships.SHIPS).length);
const s=E.State.defaultState(T,Data);
// 固定无专精的 Lv1 基准，避免随机招募改变基础数值断言。
for (const m of s.members) {
  m.skills.droneControl=0;
  m.profile.main=m.profile.main.map(id=>id.startsWith("drone_")?"laser":id);
  E.State.Traits.applyProfile(m,m.profile);
}
s.base.hullId='hull_mining_ark';s.base.modules.installed=[{slotId:'4,4',moduleId:'module_equip_01'}];s.base.bodyLevel=3;E.Base.setFuel(s,100000);
Object.assign(s.res,{fe_alloy:1000,ni_alloy:1000,mx_alloy:1000});
const types=Data.Equipment.bySlot('drone');
assert.equal(types.filter(e=>!e.requiresBlueprint).length,27);
assert.equal(types.length,36);
for(const eq of types) {
 assert.ok(!eq.inputEquipment);
 for(const key of Object.keys(eq.cost))s.res[key]=50000;
}
for(const ship of Object.values(Data.Ships.SHIPS)){
 const cls=Data.Ships.shipClassOf(ship.id);
 for(const eq of types){
   const spec=[5,10,25].indexOf(eq.drone.mbps);
   assert.equal(D.limit({shipId:ship.id},eq),cls<[1,3,4][spec]?0:Math.floor(ship.linkMbps/eq.drone.mbps));
 }
}
for(const eq of types){
 if(eq.requiresBlueprint){
   s.res.lp=100000;
   const f=s.factions.find(x=>x.id===eq.faction);
   f.rep=eq.requiresRel[eq.faction]-1;
   assert.ok(!E.FactionShop.buy(s,"equip",eq.id).ok);
   f.rep++;
   assert.ok(!E.Production.buildEquipment(s,eq.id,1).ok);
   const bought=E.FactionShop.buy(s,"equip",eq.id);
   assert.ok(bought.ok,bought.err);
   assert.ok(!E.FactionShop.buy(s,"equip",eq.id).ok);
 }
 const build=E.Production.buildEquipment(s,eq.id,1);
 assert.ok(build.ok,build.err);E.Production.processAll(s,T+600000);
}
E.Production.processAll(s,T+600000);
for(const eq of types){assert.equal(s.equipment[eq.id],1);s.equipment[eq.id]=12}
s.tech.levels.combat_squad_1=1;s.tech.levels.combat_squad_2=1;
const node=s.starMap.nodes.find(n=>n.raid?.band===1).id;
s.base.nodeId=node;
const fleet=[];
for(const m of s.members.slice(0,3)){
 let h=s.ships.find(x=>x.id===m.shipUid&&x.memberId===m.id);
 if(!h){ h={id:'ship_'+m.id,memberId:m.id,nodeId:node,status:'idle'};s.ships.push(h); }
 m.shipUid=h.id;m.pendingHull=false;m.shipId=h.shipId='dawnlight';
 m.fitted.high=[];m.fitted.mid=[];m.hp=Data.Ships.maxHpOf(m,s);
 const r=E.Dispatch.assign(s,m.id,'combat',{nodeId:node});assert.ok(r.ok,r.err);
 fleet.push(h);
}
assert.equal(fleet.length,3);
const put=(i,id,n)=>assert.ok(D.deploy(s,fleet[i].id,'drone_'+id,n).ok);
{
 const copy=structuredClone(s),m=copy.members[0],h=copy.ships.find(x=>x.id===m.shipUid);
 h.shipId=m.shipId='minerva';
 h.droneWing=['wasp','firefly','jammer'].map(key=>({id:'drone_'+key,count:1}));
 const before=D.active(copy,m);
 const nodes=Data.Tech.all().filter(n=>Data.Tech.combatTreeOf(n)==='drone');
 assert.equal(nodes.length,7);
 copy.tech.levels.combat_theory=1;
 for(const n of nodes){
   const ready=id=>copy.tech.levels[id]||0;
   assert.ok(Data.Tech.prereqOk(n,ready),n.id);
   for(const req of n.requires){
     assert.ok(!Data.Tech.prereqOk(n,id=>id===req.id?req.level-1:ready(id)),n.id);
   }
   copy.tech.levels[n.id]=5;
 }
 const after=D.active(copy,m);
 assert.equal(D.capacity(h,copy),175);
 assert.equal(D.capacity({shipId:'dawnlight'},copy),20);
 assert.equal(after.over,.05);
 assert.ok(Math.abs(after.damage-(before.damage+24*.2)*1.05)<1e-8);
 assert.ok(Math.abs(after.repair-(before.repair+6*.25)*1.05)<1e-8);
 assert.ok(Math.abs(after.jam-before.jam-.3)<1e-8);
 assert.ok(after.parts[0].fuel<before.parts[0].fuel);
}
put(0,'wasp',4);
assert.equal(s.equipment.drone_wasp,8);
assert.ok(!D.deploy(s,fleet[0].id,'drone_jammer',5).ok);
assert.equal(D.wing(fleet[0]).used,20);
for(const focus of [true,false]){
 const copy=Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s)));
 const r=C.advance(copy,node,3,0,focus);
 console.log('wasp',focus,r.damage,r.fightSec,r.allDry,r.ammoUsed);
 assert.ok(r.damage>0&&!r.allDry);
}
const base=C.prepareNode(s,node);
s.base.hullId='hull_navy';
const navy=C.prepareNode(s,node);
assert.ok(base.dpsByType.drone>0);
assert.ok(Math.abs(navy.dpsByType.drone/base.dpsByType.drone-1.2)<1e-9);
s.base.hullId='hull_mining_ark';
for(let i=0;i<3;i++)put(i,'jammer',4);
const jam=C.prepareNode(s,node);
assert.equal(jam.jam,36);
assert.ok(jam.incomingRaw<base.incomingRaw);
assert.equal(s.equipment.drone_wasp,12);
put(0,'wasp',4);put(1,'firefly',4);put(2,'jammer',0);
s.members[0].hp.shield=10;
const without=structuredClone(s);
D.deploy(without,fleet[1].id,'drone_firefly',0);
const a=C.advance(s,node,1,0,false), b=C.advance(without,node,1,0,false);
console.log('repair',a.repFuelUsed,a.unitsAfter?.[0],b.unitsAfter?.[0]);
assert.ok(a.unitsAfter[0].hp.shield>b.unitsAfter[0].hp.shield);

assert.ok(a.repFuelUsed>0);
const mixed=structuredClone(s);
mixed.members[0].fitted.high=[Core.EquipInstances.create(mixed,'t1_medium_laser',[],0)];
mixed.res.ammo_laser=0;
for (const focus of [true,false]){
 const test=structuredClone(mixed);
 const result=C.advance(test,node,6,0,focus);
 console.log('dry laser + drones',focus,result.damage,result.fightSec,result.allDry);
 assert.ok(result.damage>0&&!result.allDry);
}
const hour=structuredClone(s);
for(const m of hour.members.slice(0,3)){
 m.skills.piloting=E.State.xpAtLevel(100);
 m.fitted.mid=[Core.EquipInstances.create(hour,'t1_medium_shield_booster',[],0)];
 m.hp=Data.Ships.maxHpOf(m,hour);
}
let report;
const advance=C.advance;
C.advance=(...args)=>report=advance(...args);
try {E.Settle.settle(hour,T+3600000)} finally {C.advance=advance}
console.log(report?.waves,report?.fightSec,report?.allDry,report?.wiped);
assert.ok(report.waves>0&&!report.allDry);
assert.ok(report.fightSec>3599);
console.log('hour',hour.combatWave[node],hour.combatClears[node],hour.members[0].status,hour.base.fuel);

const setup=C.prepareNode(s,node);
const led=C.squadLedgerNew(setup,[],{});
for(const u of led.units) u.hp={...u.caps};
C.squadPost(led,C.squadTick(led,[]),3);
assert.equal(led.repFuelUsed,0);
led.units[1].hp.shield-=100;
const tick=C.squadTick(led,[]);
assert.ok(Math.abs(tick.units[1].repBy.shield-5.6)<1e-6);
C.squadPost(led,tick,3);
assert.ok(Math.abs(led.repFuelUsed-1.2)<1e-6);
put(0,'wasp',0);
assert.equal(s.equipment.drone_wasp,12);
assert.equal(D.wing(fleet[0]),null);
console.log("PASS full shields, self repair, recall");

const heavy=structuredClone(s);
for(const m of heavy.members.slice(0,3)){
 const h=heavy.ships.find(x=>x.id===m.shipUid);
 m.shipId=h.shipId='sunlance';
 m.hp=Data.Ships.maxHpOf(m,heavy);
 assert.ok(D.deploy(heavy,h.id,'drone_nightmare',2).ok);
}
const h0=heavy.ships.find(x=>x.id===fleet[0].id);
const none=structuredClone(heavy);
for(const h of none.ships)if(h.droneWing)delete h.droneWing;
const hp=C.prepareNode(heavy,node),np=C.prepareNode(none,node);
assert.equal(hp.jam,45);
assert.ok(Math.abs(hp.fuelPerVolley-np.fuelPerVolley-18*45/120)<1e-6);
for(const eq of types){
 const n=D.limit(h0,eq);
 assert.ok(D.deploy(heavy,h0.id,eq.id,n).ok);
 assert.equal(D.wing(h0).id,eq.id);
 const profile=C.prepareNode(heavy,node);
 assert.equal(profile.units[0].wing.id,eq.id);
 if(eq.drone.damage)assert.ok(profile.dpsByType.drone>0);
 const before=JSON.stringify(heavy.equipment);
 assert.ok(!D.deploy(heavy,h0.id,eq.id,n+1).ok);
 assert.equal(JSON.stringify(heavy.equipment),before);
 assert.equal(D.wing(h0).count,n);
}
assert.ok(D.deploy(heavy,h0.id,'drone_nightmare',0).ok);
assert.equal(heavy.equipment.drone_nightmare,8);
const destroyer={ships:[{id:'x',shipId:'gale'}],equipment:{drone_hawk:1}};
assert.ok(!D.deploy(destroyer,'x','drone_hawk',1).ok);
console.log('PASS all 36, size restrictions, replacement, jam cap and proportional fuel');
