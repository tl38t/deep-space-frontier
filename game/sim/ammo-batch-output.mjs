import assert from 'node:assert/strict';
import {Engine as E,Core,Data} from './economy_runtime.mjs';
const P=E.Production;
for(const recipe of Data.Recipes.AMMO){
  let s=E.State.defaultState(Date.now(),Data);
  s.base.bodyLevel=3;
  for(const k of Object.keys(recipe.in))s.res[k]=1e6;
  s.res[recipe.out]=0;s.ammo=[];
  assert.ok(P.enqueueAmmo(s,recipe.id,4).ok);
  const job=()=>s.base.industry.equipQueue[0];
  const start=job().startedAt;
  const duration=Math.ceil(P.liveDurOf(s,'equip',job(),start,job().slotId)*1000);
  P.processAll(s,start+duration);
  assert.equal(job().done,1);
  assert.equal(job().ammoProduced,recipe.qty);
  s=Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s)));
  assert.equal(job().ammoProduced,recipe.qty);
  const before=s.res[recipe.out];
  const orig=E.Tech.manufacturingDoubleChance;
  try{
    E.Tech.manufacturingDoubleChance=()=>1;
    P.processAll(s,start+duration*3);
  }finally{E.Tech.manufacturingDoubleChance=orig}
  assert.equal(job().done,3);
  assert.equal(s.res[recipe.out]-before,recipe.qty*4);
  assert.equal(job().ammoProduced,recipe.qty*5);
  P.processAll(s,start+duration*5);
  assert.equal(job(),undefined);
  assert.equal(s.res[recipe.out],recipe.qty*6);
  console.log('PASS',recipe.id);
}
