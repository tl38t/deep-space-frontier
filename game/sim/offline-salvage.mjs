import assert from 'node:assert/strict';
import {Data,Engine,Core,sandbox} from './economy_runtime.mjs';
const T=Date.UTC(2026,11,16,2);
sandbox.Date=class extends Date {static now(){return T}};
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(11)});
const base=Engine.State.defaultState(T,Data);
function run(seconds,step,focus,repair=false) {
  sandbox.Math.random=Core.makeRng(101);
  const s=structuredClone(base);
  s.rngSeed=101;s.lastSeen=T;s.res.credits=1e7;
  s.base.bodyLevel=3;Engine.Base.setFuel(s,1e6);
  s.frontierPermit={unlocked:true};s.deepSpacePermit={unlocked:true};Engine.FrontierPermit.sync(s);
  const n=s.starMap.nodes.find(n=>n.raid?.band===1&&n.raid.faction==="angel");
  s.base.nodeId=n.id;s.tech.levels.combat_squad_1=1;s.tech.levels.combat_squad_2=1;
  for(const m of s.members.slice(0,3)){
    let hull=s.ships.find(x=>x.id===m.shipUid&&x.memberId===m.id);
    if(!hull){hull={id:"test_"+m.id,memberId:m.id,nodeId:n.id,status:"idle",enhancementLevel:0};s.ships.push(hull)}
    m.shipUid=hull.id;m.pendingHull=false;m.shipId=hull.shipId="firmament";
    for(const k of ["combatLaser","defense","capacitor","piloting"])m.skills[k]=Engine.State.xpAtLevel(85);
    const gear=id=>Core.EquipInstances.create(s,id,[],0);
    m.fitted.high=Array.from({length:3},()=>gear("t1_capital_laser"));
    m.fitted.mid=[gear("t1_capital_shield_array")];
    m.hp=Data.Ships.maxHpOf(m,s);
    assert.ok(Engine.Dispatch.assign(s,m.id,"combat",{nodeId:n.id}).ok);
    m.fitted.low=[gear("t1_salvage_arm")];
    if(repair)hull.droneWing={id:"drone_firefly",count:1};
  }
  Core.AmmoStacks.add(s,{type:"laser",tier:"T1",qty:100000});s.res.ammo_laser+=100000;
  s.res.planet_ice=1e8;Engine.Salvage.setActive(s,true);
  s.combatFocus=focus?n.id:null;
  if(step===3){
    const copy=structuredClone(s), C=Engine.Combat;
    const first=C.advance(copy,n.id,0.5,0,true);
    assert.equal(first.waves,1);
    const saved=JSON.parse(JSON.stringify(copy));
    Core.normalize(saved);
    const fuel=saved.base.fuel;
    const waiting=C.advance(saved,n.id,1.5,0,true);
    assert.equal(waiting.waves,0);
    assert.equal(waiting.fightSec,0);
    assert.equal(waiting.damage,0);
    assert.equal(waiting.waitSec,1.5);
    assert.equal(saved.base.fuel,fuel);
    assert.equal(C.advance(saved,n.id,0.5,0,true).waves,1);
    sandbox.Math.random=Core.makeRng(101);
  }
  let wait=0,fight=0,waves=0,parts=0,tries=0;
  const advance=Engine.Combat.advance,roll=Engine.Salvage.rollComponents;
  Engine.Combat.advance=(...args)=>{const r=advance(...args);wait+=r.waitSec;fight+=r.fightSec;waves+=r.waves;return r};
  Engine.Salvage.rollComponents=(...args)=>{const r=roll(...args);tries+=r.attempts;parts+=Object.values(r.parts).reduce((a,b)=>a+b,0);return r};
  try{for(let t=step;t<=seconds;t+=step)Engine.Settle.settle(s,T+t*1000)}
  finally{Engine.Combat.advance=advance;Engine.Salvage.rollComponents=roll}
  console.log({seconds,step,focus,repair,fight,wait,waves,tries,parts});
  assert.ok(Math.abs(fight+wait-seconds)<1e-4 && tries>0 && parts>0 && wait>0);
  assert.equal(waves,seconds/2);
  return {waves,tries,parts,fuel:s.base.fuel,iso:s.res.planet_ice};
}
const online=run(600,3,true), offline=run(600,600,true);
assert.ok(Math.abs(online.tries/offline.tries-1)<0.05);
for(const repair of [false,true])assert.deepEqual(run(28800,28800,true,repair),run(28800,28800,false,repair));
