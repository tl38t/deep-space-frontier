import assert from 'node:assert/strict';
import {Engine as E,Data as D} from './economy_runtime.mjs';
const P=E.Production, T='booster2_speed';
function fresh(){
  const s=E.State.defaultState(Date.now(),D);
  s.base.bodyLevel=3;
  s.ownedBlueprints.push(D.Ships.tier2BlueprintKey(T));
  for(const k of Object.keys(s.res))s.res[k]=1e7;
  return s;
}
{
  const s=fresh(),q=s.base.industry.moduleQueue;
  assert.ok(P.enqueueModule(s,'smelt',1).ok);
  const before=JSON.stringify(s.res);
  assert.ok(P.enqueueModule(s,T,99).ok);
  const paid=P.cancelQuote(s,'module',1);
  assert.equal(paid.refund.credits,60000);
  assert.equal(Object.keys(paid.refund).length,6);
  assert.equal(P.cancelJob(s,'module',1,100,'wrong-slot'),false);
  assert.ok(P.cancelJob(s,'module',1,100));
  assert.equal(JSON.stringify(s.res),before);
  assert.equal(P.cancelJob(s,'module',1,100),false);
  assert.equal(q.length,1);
  assert.ok(P.cancelJob(s,'module',0,101));
  assert.equal(JSON.stringify(s.res),before);
}
for(const key of ['module','build','manufacture','enhance','equipEnhance','equip','invent','booster','smelt']){
  const s=fresh(),q=s.base.industry[key+'Queue']=[];
  const order=()=>({unitId:'a',in:{credits:137},repeat:60,done:0,startedAt:11});
  q.push(order(),{...order(),unitId:'b'},order(),order());
  const before=s.res.credits;
  assert.ok(P.cancelQuote(s,key,1).active);
  assert.ok(P.moveJob(s,key,2,3,100));
  assert.equal(q[0].startedAt,11);
  assert.ok(P.cancelJob(s,key,3,100));
  assert.equal(s.res.credits,before+137);
  assert.ok(P.moveJob(s,key,0,2,100));
  assert.ok(P.cancelQuote(s,key,2).started);
  assert.ok(P.cancelJob(s,key,2,100));
  assert.ok(P.cancelJob(s,key,0,101));
  assert.equal(s.res.credits,before+137);
}
{
  const s=fresh(),q=s.base.industry.equipQueue=[];
  const k='t1_small_laser', before=s.equipment[k]||0;
  s.archaeology={artifacts:{test:3}};
  q.push({unitId:'a'},{unitId:'a',in:{'art:test':4},inEquip:{itemId:k,quantity:2}});
  assert.ok(P.cancelJob(s,'equip',1,100));
  assert.equal(s.archaeology.artifacts.test,7);
  assert.equal(s.equipment[k],before+2);
  q.push({unitId:'a',outType:'componentRecovery',in:{}});
  assert.equal(Object.keys(P.cancelQuote(s,'equip',1).refund).length,0);
}
console.log('PASS 9 queues, prepaid batch, active work, reorder, separate lines, double cancellation, artifacts and input equipment');
