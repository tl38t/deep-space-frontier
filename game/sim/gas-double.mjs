import assert from 'node:assert/strict';
import {Engine as E,Data,Core} from './economy_runtime.mjs';
const B=E.Booster,now=Date.now(),base=E.State.defaultState(now,Data);
const gas='crude_fullerene';
const node=base.starMap.nodes.find(n=>n.bodies.some(b=>b.kind==='gas'&&b.abundance?.[gas]>0));
const body=node.bodies.find(b=>b.kind==='gas'&&b.abundance?.[gas]>0);
base.base.nodeId=node.id;
base.tech.levels.gas_theory=5;
E.Fleet.ensure(base);
const m=base.members[0],ship=base.ships.find(h=>h.id===m.shipUid);
ship.shipId=m.shipId='gas_frigate';
m.fitted.high=[Core.EquipInstances.create(base,'t1_gas_harvester',[],0)];
assert.ok(E.Dispatch.assign(base,m.id,'mine',{nodeId:node.id,bodyId:body.id,oreId:gas}).ok);
function run(quality,step,chance){
  const s=structuredClone(base);
  E.Fleet.ensure(s);
  if(quality){
    const item=B.getItem('fullerene_nucleation_'+quality);
    B.addToInventory(s,item.itemId,1);
    assert.ok(B.equip(s,'gasYield',item.itemId).ok);
    const fx=B.getEffectState(s);
    assert.equal(fx.doubleGasChance,chance);
    assert.equal(fx.doubleMineralChance,0);
  }
  const start=s.res[gas]||0;
  for(let i=step;i<=60;i+=step)E.Settle.settle(s,now+i*1000);
  const output=s.res[gas]-start;
  assert.ok(output>0);
  if(quality){
    B.unequip(s,'gasYield');
    assert.equal(B.getEffectState(s).doubleGasChance,0);
  }
  return output;
}
for(const step of [1,60]){
  const normal=run(null,step);
  for(const [q,chance] of [['n',.1],['r',.2],['l',.3]]){
    const ratio=run(q,step,chance)/normal;
    assert.ok(Math.abs(ratio-1-chance)<1e-6,String(ratio));
    console.log(step,q,ratio.toFixed(2));
  }
}
