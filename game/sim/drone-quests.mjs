import {Data,Engine,Core} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
const s=Engine.State.defaultState(Date.now(),Data), rng=Core.makeRng(77);
const F=Data.Factions,types=Data.Equipment.bySlot('drone');
let ordinary,enhanced=0;
for(const item of [...types.map(x=>x.id),'t1_small_laser']){
 let found=0;
 for(let i=0;i<1000;i++){
  const q=F.generateQuest(rng,F.FACTIONS[0],5,60,5,[],[item],[]);
  if(q?.kind!=='equipment')continue;
  found++;
  if(item==='t1_small_laser'){if(q.enhance)enhanced++;continue}
  assert.equal(q.enhance,0);
  ordinary=q;
 }
 assert.ok(found>0,item);
}
assert.ok(enhanced>0);
s.factions[0].quests=[{...ordinary,enhance:5,desc:'交付（强化 +5 以上）',reward:{credits:999999,rep:999}}];
delete s.members[0].skills.droneControl;
delete s.members[0].passion.droneControl;
const loaded=Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s)));
const q=loaded.factions[0].quests[0];
assert.equal(q.id,ordinary.id);
assert.equal(q.enhance,0);
assert.ok(!q.desc.includes('+5'));
assert.equal(q.reward.credits,ordinary.reward.credits);
assert.equal(q.reward.rep,ordinary.reward.rep);
assert.equal(loaded.members[0].skills.droneControl,0);
assert.equal(loaded.members[0].passion.droneControl,'none');
console.log('PASS',types.length,'drone types, ordinary weapon enhancement, old quest and member migration');
