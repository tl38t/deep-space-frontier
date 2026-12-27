import {Engine as E, Data as D} from './economy_runtime.mjs';
import assert from 'node:assert/strict';

for (const fleetBonus of [false,true]) {
  const t=Date.now(),s=E.State.defaultState(t,D),m=s.members[0];
  m.shipId='thunderblade';
  m.status='idle';m.assignment=null;
  if(fleetBonus){
    const c=s.members[1];
    c.assignment={type:'station',slotType:'command'};c.status='stationed';
    c.potential={id:'pot_steel_fleet',unlocked:true};c.mods={teamHp:.03};
  }else{
    m.mods={hp:.1};m.potential={id:'pot_unyielding',unlocked:true};
  }
  const cap=D.Ships.maxHpOf(m,s),base=E.Npc.noFillCap(m,s,cap);
  assert.ok(cap.shield>base.shield);
  m.hp={...base,armor:0,structure:1};m.shipRepairing=true;
  const tick=i=>E.Settle.settle(s,t+i*1000);
  const eta=E.Repair.repairETA(m,s);
  for(let i=1;i<=30;i++)tick(i);
  assert.ok(m.hp.armor>0 && E.Repair.repairETA(m,s)<eta);
  console.log(fleetBonus?'fleet':'personal',m.hp);
  tick(500);tick(501);
  assert.equal(m.shipRepairing,false);
  assert.equal(E.Repair.needsRepair(m,s),false);
  assert.equal(m.hp.structure,D.Ships.maxHpOf(m,s).structure);
  m.hp.shield-=5;m.status='dispatched';m.assignment={type:'mining',nodeId:s.base.nodeId};
  const damaged=m.hp.shield;
  tick(502);
  assert.equal(m.hp.shield,damaged);
}
