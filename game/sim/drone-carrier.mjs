import {Data,Engine as E,Core,sandbox} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const T=Date.UTC(2026,11,29), D=E.Drones,C=E.Combat;
sandbox.Date=class extends Date{static now(){return T}};
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(11)});
const s=E.State.defaultState(T,Data);
// 固定无专精的 Lv1 基准，避免随机招募改变基础数值断言。
for (const m of s.members) {
  m.skills.droneControl=0;
  m.profile.main=m.profile.main.map(id=>id.startsWith("drone_")?"laser":id);
  E.State.Traits.applyProfile(m,m.profile);
}
s.base.hullId='hull_mining_ark';s.base.modules.installed=[{slotId:'4,4',moduleId:'module_equip_01'}];s.base.bodyLevel=3;E.Base.setFuel(s,100000);
s.base.modules.installed.push({slotId:"4,3",moduleId:"module_manufacture_01"});
for(const id of ["hummingbird","hive","weaver","minerva"]){
 const ship=Data.Ships.shipById(id);
 for(const k of Object.keys(ship.cost))s.res[k]=9999;
 const r=E.Production.buildShip(s,id,1);
 assert.ok(r.ok,r.err);
 E.Production.processAll(s,T+600000);
 assert.ok(s.ships.some(x=>x.shipId===id),id);
}
const gear=Data.Equipment.byCategory('drone_gear');
assert.equal(gear.length,50);
for(const eq of gear){
 assert.ok(fs.existsSync(eq.img),eq.img);
 for(const key of Object.keys(eq.cost))s.res[key]=100000;
 const r=E.Production.buildEquipment(s,eq.id,1);
 assert.ok(r.ok,r.err);E.Production.processAll(s,T+600000);
 assert.equal(s.equipment[eq.id],1);
 s.equipment[eq.id]=10;
}
for(const eq of Data.Equipment.bySlot('drone')){
 assert.ok(fs.existsSync(eq.img),eq.img);s.equipment[eq.id]=100;
}
s.tech.levels.combat_squad_1=1;s.tech.levels.combat_squad_2=1;
const node=s.starMap.nodes.find(n=>n.raid?.band===1).id;
s.base.nodeId=node;
const team=s.members.slice(0,3);
const ships=team.map((m,i)=>{
 let h=s.ships.find(x=>x.id===m.shipUid&&x.memberId===m.id);
 if(!h){ h={id:'ship_'+m.id,memberId:m.id,nodeId:node,status:'idle'};s.ships.push(h); }
 m.shipUid=h.id;m.pendingHull=false;m.shipId=h.shipId=i===2?'sunlance':'minerva';
 h.fitted=m.fitted={high:[],mid:[],low:[],rig:[]};
 m.hp=Data.Ships.maxHpOf(m,s);
 const r=E.Dispatch.assign(s,m.id,'combat',{nodeId:node});assert.ok(r.ok,r.err);
 return h;
});
const [a,b,c]=ships;
const put=(h,key,n=1)=>assert.ok(D.deploy(s,h.id,'drone_'+key,n).ok,key);
const fit=(key)=>{const id='wing_'+key+'_v';return E.Production.fitEquipment(s,team[0].id,Data.Equipment.byId(id).slot,id)};
for(const key of ['control','control','amp','amp','amp','energy','fire','fire','service'])assert.ok(fit(key).ok,key);
assert.equal(D.capacity(a,s),200);
put(a,'hornet',8);
let P=C.prepareNode(s,node);
assert.equal(P.swarm,1);
assert.ok(Math.abs(P.weapons.find(w=>w.type==='drone').dmg-3238.4)<1e-6);
assert.ok(Math.abs(P.fuelPerVolley-31.68)<1e-6);
const ref=team[0].fitted.high.pop();
assert.equal(D.active(s,team[0]),null);
team[0].fitted.high.push(ref);
D.recall(s,a);
assert.equal(s.equipment.drone_hornet,100);
put(a,'hornet',3);put(a,'aegis');put(a,'drain_2');put(a,'over_2');
assert.ok(!D.deploy(s,a.id,'drone_wasp',1).ok);
put(b,'hornet',3);put(b,'armor_2');put(b,'structure_2');put(b,'nightmare');
put(c,'mark_2',2);
P=C.prepareNode(s,node);
assert.equal(P.swarm,8);
assert.equal(P.mark,45);
assert.equal(P.jam,24.8);
{
 const m=team[1], saved=m.profile, original=D.active(s,m);
 m.skills.droneControl=E.State.xpAtLevel(6);
 const trained=D.active(s,m);
 assert.ok(trained.damage>original.damage && trained.repair>original.repair && trained.jam>original.jam);
 E.State.Traits.applyProfile(m,{...saved,main:['drone_strike','drone_repair','drone_ew']});
 const expert=D.active(s,m);
 assert.ok(expert.damage>trained.damage && expert.repair>trained.repair && expert.jam>trained.jam);
 E.State.Traits.applyProfile(m,saved);
 m.skills.droneControl=0;
 const support=team[2];
 assert.equal(P.combatants.find(x=>x.id===support.id).keys.filter(k=>k==='droneControl').length,1);
 E.Settle.grantCombatSkillXp(s,{fightSec:6,combatants:P.combatants},{[support.id]:support},1,null,1,1,node);
 assert.ok(support.skills.droneControl>0);
 support.skills.droneControl=0;
}
assert.equal(D.wings(Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s))).ships.find(x=>x.id===a.id)).length,4);
for(const focus of [true,false]){
 const copy=Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s)));
 const r=C.advance(copy,node,6,0,focus);
 assert.ok(r.kills.normal>0&&!r.allDry);
}
for(const h of ships)D.recall(s,h);
// 逐轮与离线都要维修正确的层，寄生回血只按实际伤害结算。
for(const h of ships){const m=team.find(m=>m.shipUid===h.id);h.fitted=m.fitted={high:[],mid:[],low:[],rig:[]};}
put(a,'drain_2',2);put(a,'over_2');put(b,'armor_2');put(b,'structure_2');
team[0].hp.shield=0;team[2].hp.armor=100;team[2].hp.structure=100;
P=C.prepareNode(s,node);
const volley=random=>C.volleyEnemies(P,C.enemiesFromFleet(P.fleet),{},3,'formation',{random});
const fire=volley(()=>0),quiet=volley(()=>.99);
assert.ok(fire.ledger.overFuel>0 && quiet.ledger.overFuel<0);
assert.ok(fire.ledger.units[0].hp.shield>0);
assert.ok(fire.ledger.units[2].hp.armor>100&&fire.ledger.units[2].hp.structure>100);
assert.ok(fire.ledger.units[0].hp.shield<=C.enemiesFromFleet(P.fleet).reduce((a,e)=>a+e.hp.reduce((x,y)=>x+y,0),0)*.35+1e-6);
for(const h of ships)D.recall(s,h);
put(a,'loot_2',6);
P=C.prepareNode(s,node);
const kills={byType:{n:10}},fuel=s.base.fuel;
assert.equal(D.salvage(s,{combatants:P.combatants,kills},()=>.5).byType.n,15);
assert.equal(kills.byType.n,10);
assert.ok(Math.abs(fuel-s.base.fuel-35*.98)<1e-6);
D.recall(s,a);
team[0].shipId=a.shipId='weaver';a.fitted=team[0].fitted={high:[],mid:[],low:[],rig:[]};
put(a,'hawk',5);put(a,'watch',2);put(a,'jammer');
assert.ok(E.Tower.run(s,3,1,team[0].id).win);
console.log('PASS 50 recipes, 200 Mbps, mixed wings, 8 roles, saves, combat, cargo, tower');
