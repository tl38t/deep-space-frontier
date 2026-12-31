import {Data,Engine,Core,sandbox} from "./economy_runtime.mjs";
import assert from "node:assert/strict";
const T=Date.UTC(2026,11,16,2),A=Core.AmmoStacks,DS=Engine.DeathSpace;
sandbox.Date=class extends Date {static now(){return T}};
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(11)});
const s=Engine.State.defaultState(T,Data);
s.rngSeed=11;
s.res.credits=1e7;
Engine.Base.setFuel(s,1e6);
const n=s.starMap.nodes.find(n=>n.raid?.band===1&&n.raid.faction==="angel") || s.starMap.nodes.find(n=>n.raid?.band===1);
s.base.nodeId=n.id;
const site=DS.siteForNode(s,n.id),m=s.members[0];
Engine.Fleet.ensure(s);
const hull=s.ships.find(x=>x.id===m.shipUid);
m.shipId=hull.shipId="raylight";
for(const k of ["combatLaser","defense","capacitor","piloting"]) m.skills[k]=Engine.State.xpAtLevel(10);
hull.fitted={
  high:Array.from({length:2},()=>Core.EquipInstances.create(s,"t1_small_laser",[],0)),
  mid:[Core.EquipInstances.create(s,"t1_shield_booster",[],0)],low:[],rig:[]
};
m.hp=Data.Ships.maxHpOf(m,s);
A.add(s,{type:"laser",tier:"T1",qty:100000});
s.res.ammo_laser=100000;
s.res[site.ticket]=100;
assert.ok(DS.enter(s,n.id,[m.id]).ok);
// 真存档往返 + 自然掉率。检查回归报告、账本、库存和下一次读档。
const reload = state => Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(state)));
for (const kind of ["laser","drone","repair","siphon","empty","fuel","ammo"]) {
 const old=structuredClone(s), pilot=old.members[0], ship=old.ships.find(x=>x.id===pilot.shipUid);
 if (["drone","siphon","empty"].includes(kind)) {
  pilot.shipId=ship.shipId="minerva";
  pilot.fitted=ship.fitted={high:[],mid:[],low:[],rig:[]};
  pilot.hp=Data.Ships.maxHpOf(pilot,old);
 }
 const id=({drone:"drone_hornet",repair:"drone_firefly",siphon:"drone_drain_2"})[kind];
 if(id){
  const qty=kind==="repair"?1:6;
  old.equipment[id]=qty;
  assert.ok(Engine.Drones.deploy(old,ship.id,id,qty).ok);
 }
 if(kind==="fuel")Engine.Base.setFuel(old,0);
 if(kind==="ammo"){old.res.ammo_laser=0;old.ammo=old.ammo.filter(x=>x.type!=="laser");}
 old.combatFocus=n.id;
 const st=reload(old);
 Engine.Fleet.ensure(st);
 const result=Engine.Settle.settle(st,T+3600000);
 const clears=result.report.combat.dsClears;
 if(["fuel","empty","ammo"].includes(kind)){
  assert.equal(clears,0,kind);
  assert.equal(st.res[site.ticket],99,kind);
  continue;
 }
 assert.equal(clears,99,kind);
 assert.equal(st.res[site.ticket],1);
 const restored=reload(st);
 for(const key of [Data.Resources.dsMatKey(site.faction,site.dedTier,"core"),Data.Resources.dsMatKey(site.faction,site.dedTier,"proto")]){
  const delta=st.res[key]-(old.res[key]||0);
  assert.equal(delta,st.battles[n.id].dsDrops[key]||0);
  assert.equal(delta,result.report.gained.find(x=>x.key===key)?.qty||0);
  assert.equal(restored.res[key],st.res[key]);
 }
 console.log("PASS reload",kind,clears,st.battles[n.id].dsDrops);
}
// Force one drop of each material per completed layer to expose missed or duplicate writes.
const core=Data.Resources.dsMatKey(site.faction,site.dedTier,'core');
const proto=Data.Resources.dsMatKey(site.faction,site.dedTier,'proto');

for (const chance of [0,1]) {
 site.protocolChance=chance;
 for(const wave of site.waves)wave.coreChance=chance;
 for (const mode of ['watch','background','switch','offline']) {
  const st=structuredClone(s);Engine.Fleet.ensure(st);
  st.combatFocus=['watch','switch'].includes(mode)?n.id:null;
  st.res[core]=st.res[proto]=0;
  if(mode==='offline') Engine.Settle.settle(st,T+90000);
  else for(let i=1;i<=120&&!st.dsClears[site.id];i++){
   Engine.Settle.settle(st,T+i*1000);
   if(mode==='switch' && st.dsRuns[n.id]?.wave>1)st.combatFocus=null;
  }
  const clears=st.dsClears[site.id];
  assert.ok(clears>=(mode==='offline'?2:1),mode);
  if(mode==='switch')assert.equal(st.combatFocus,null);
  for(const key of [core,proto]){
   const expected=chance*site.waves.length*clears;
   assert.equal(st.res[key],expected,mode+' stock '+key);
   assert.equal(st.battles[n.id].dsDrops?.[key]||0,expected,mode+' report '+key);
   assert.equal(Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(st))).res[key],expected);
  }
  console.log('PASS',mode,chance,clears,st.res[core],st.res[proto]);
 }
}
