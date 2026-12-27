import {Engine as E,Data as D,Core} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
const S=D.Ships, B=E.Base, P=E.Production;
const types=[...Object.keys(S.BASE_MODULES),...Object.keys(S.MODULE_TIER2)];
for(const key of types){
  const s=E.State.defaultState(Date.now(),D);
  s.base.bodyLevel=3;
  s.base.fuel=1e8;
  const cost=S.moduleBuildCost(key);
  for(const [k,v] of Object.entries(cost))s.res[k]=v*12;
  if(S.MODULE_TIER2[key]){
    assert.equal(P.enqueueModule(s,key,1).ok,false);
    s.ownedBlueprints.push('module:'+key);
  }
  const count=t=>t.base.modules.owned.filter(m=>S.moduleKeyOf(m)===key).length;
  const before=count(s);
  for(const n of [1,5]){
    const r=P.enqueueModule(s,key,n);
    assert.equal(r.count,n,key+' '+r.err);
  }
  P.processModuleQueue(s,Date.now()+86400000);
  const saved=Core.normalize(JSON.parse(JSON.stringify(s)));

  B.normalize(saved);
  assert.equal(count(saved),before+6,key);
  assert.equal(new Set(saved.base.modules.owned.map(x=>x.id)).size,saved.base.modules.owned.length,key);
  if(['command2_ii','invent2_ii','energy2_ii'].includes(key)){
    if(key==='invent2_ii'){
      const gen=B.finishModuleBuild(saved,'energy').module;
      const cell=B.stateSlots(saved).find(c=>!c.core&&!saved.base.modules.installed.some(x=>x.slotId===c.id));
      assert.ok(B.installModule(saved,cell.id,gen.id).ok);
    }
    const old=saved.base.modules.installed.length;
    const items=saved.base.modules.owned.filter(m=>S.moduleKeyOf(m)===key);
    for(const item of items.slice(0,2)){
      const slot=B.stateSlots(saved).find(c=>!c.core&&!saved.base.modules.installed.some(x=>x.slotId===c.id));
      const r=B.installModule(saved,slot.id,item.id);
      assert.ok(r.ok,key+r.err);
    }
    B.normalize(saved);
    assert.equal(saved.base.modules.installed.length,old+2);
  }
}
console.log('PASS',types.length,'module recipes, queues, reload and installation');
