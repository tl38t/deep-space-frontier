import assert from 'node:assert/strict';
import {Engine as E,Data as D,Core} from './economy_runtime.mjs';
const P=E.Production,I=Core.EquipInstances;
for(const [slot,old,next] of [['low','decoder_t3','decoder_t4'],['high','t1_small_laser','t1_medium_laser'],['mid','refinery_pump','refinery_pump_dark'],['rig','fe_rig_t1','fe_rig_t2']]){
  const cap=D.Ships.slotLayout('thunder')[slot];
  for(const count of [1,cap])for(let index=0;index<count;index++){
    const s=E.State.defaultState(Date.now(),D),m=s.members[0],ship=s.ships.find(x=>x.id===m.shipUid);
    ship.shipId=m.shipId='thunder';E.Fleet.ensure(s);
    const arr=Array.from({length:count},(_,i)=>I.create(s,i===index?old:next,[],0));
    ship.fitted[slot]=arr.slice();
    const ref=arr[index],target={index,ref};
    s.equipment[next]=0;
    const before=JSON.stringify(s);
    assert.equal(P.fitEquipment(s,m.id,slot,next,target).ok,false);
    assert.equal(P.fitInstance(s,m.id,slot,ref,target).ok,false);
    assert.equal(P.fitEquipment(s,m.id,slot,next,{index,ref:'stale'}).ok,false);
    assert.equal(JSON.stringify(s),before);
    s.equipment[next]=1;
    const stock=s.equipment[old]||0;
    const r=P.fitEquipment(s,m.id,slot,next,target);assert.ok(r.ok);
    arr[index]=r.uid;
    assert.deepEqual([...ship.fitted[slot]],arr);
    assert.equal(s.equipment[next],0);
    assert.equal(s.equipment[old]||0,stock+(slot==='rig'?0:1));
    assert.equal(r.replaced.destroyed,slot==='rig');
    const uid=I.create(s,old,[{key:'test',value:1}],10);
    const original=JSON.stringify(I.resolve(s,uid));
    assert.ok(P.fitInstance(s,ship.id,slot,uid,{index,ref:r.uid}).ok);
    arr[index]=uid;assert.deepEqual([...ship.fitted[slot]],arr);
    s.equipment[next]=1;
    assert.ok(P.fitEquipment(s,ship.id,slot,next,{index,ref:uid}).replaced.keptInstance);
    assert.equal(JSON.stringify(I.resolve(s,uid)),original);
  }
}
console.log('PASS: selected slot, spare capacity, all four slot types, persistent instances and rejected swaps');
