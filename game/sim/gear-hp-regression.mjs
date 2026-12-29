import assert from 'node:assert/strict';
import {Engine as E, Data as D, Core} from './economy_runtime.mjs';
const P=E.Production, I=Core.EquipInstances, S=D.Ships, T=Date.now();
function fresh(){
  const s=E.State.defaultState(T,D);
  E.Base.normalize(s);
  E.Fleet.ensure(s);
  s.base.bodyLevel=3;
  s.tech.hourAwards=Object.fromEntries(D.Achievements.slice(0,180).map(a=>[a.id,1]));
  E.Mastery.refresh(s,T);
  for(const m of s.members) m.hp={...S.maxHpOf(m,s)};
  return s;
}
function full(s,m){
  assert.deepEqual({...m.hp},{...S.maxHpOf(m,s)});
  assert.equal(E.Repair.needsRepair(m,s),false);
}
{
  const s=fresh(), [a,b]=s.members;
  a.skills.defense=30000; b.skills.defense=10000;
  for(const m of [a,b]) m.hp={...S.maxHpOf(m,s)};
  assert.ok(E.Fleet.assign(s,a.shipUid,b.id).ok);
  E.Repair.tick(s,1);
  for(const m of [a,b]) { full(s,m); assert.ok(!m.shipRepairing); }
  const ship=E.Fleet.newShip(s,'miner_cruiser',null);
  s.ships.push(ship);
  a.hp.armor*=0.5;
  assert.ok(E.Fleet.assign(s,ship.id,a.id).ok);
  assert.equal(a.hp.armor,S.maxHpOf(a,s).armor*0.5);
  assert.equal(a.hp.shield,S.maxHpOf(a,s).shield);
}
{
  const s=fresh(), [a,b]=s.members;
  b.hp.shield*=0.5;
  const hp=b.hp.shield,base=a.hp.shield;
  const plan={combat_defense:1};
  assert.ok(!E.Mastery.confirm(s,plan,{now:T,noSettle:true,save:()=>false}).ok);
  assert.equal(a.hp.shield,base);
  const r=E.Mastery.confirm(s,plan,{now:T,noSettle:true});
  assert.ok(r.ok,r.err); full(s,a); assert.ok(a.hp.shield>base); assert.equal(b.hp.shield,hp);
  const before=a.hp.shield;
  assert.ok(!E.Mastery.reset(s,{now:T,noSettle:true,save:()=>false}).ok);
  assert.equal(a.hp.shield,before); full(s,a);
  s.tech.active={id:'shield_spec',startedAt:T-10000,endsAt:T,targetLevel:1};
  E.Tech.advance(s,T);
  assert.ok(a.hp.shield>before); full(s,a); assert.equal(b.hp.shield,hp);
  E.Repair.tick(s,1); assert.ok(!a.shipRepairing);
  assert.ok(E.Mastery.reset(s,{now:T,noSettle:true}).ok); full(s,a);
}
{
  const s=fresh(), eq=D.Equipment.all().filter(x=>x.inputEquipment).at(-1), id=eq.inputEquipment.itemId;
  for(const k in eq.cost)s.res[k]=1e8;
  s.ownedBlueprints.push(D.Equipment.bpKey(eq.id));
  const uid=I.create(s,id,[{label:'测试',value:0.1}],3);
  const raw=JSON.stringify(s.equipInstances[uid]);
  const build=()=>P.buildEquipment(s,eq.id,1,undefined,uid);
  s.equipment[id]=0;
  assert.ok(!P.buildEquipment(s,eq.id,1).ok);
  assert.ok(!P.dismantleEquipment(s,id,1).ok);
  s.ships[0].fitted.mid.push(uid);
  assert.ok(!build().ok && !P.dismantleEquipment(s,id,1,uid).ok);
  s.ships[0].fitted.mid.pop();
  s.base.industry.equipEnhanceQueue=[{uid}];
  assert.ok(!build().ok && !P.dismantleEquipment(s,id,1,uid).ok);
  s.base.industry.equipEnhanceQueue=[];
  s.equipment[id]=2;
  const first=P.buildEquipment(s,eq.id,1);
  assert.ok(first.ok,first.err);
  assert.ok(!P.buildEquipment(s,eq.id,2,undefined,uid).ok);
  const next=build(); assert.ok(next.ok,next.err);
  assert.equal(s.equipment[id],1); assert.ok(!s.equipInstances[uid]);
  const restored=JSON.parse(JSON.stringify(s));
  Core.normalize(restored);
  assert.ok(P.cancelJob(restored,'equip',1,T));
  assert.equal(JSON.stringify(restored.equipInstances[uid]),raw);
  assert.ok(P.cancelJob(s,'equip',1,T));
  assert.equal(JSON.stringify(s.equipInstances[uid]),raw);
  assert.equal(s.equipment[id],1);
  assert.ok(P.dismantleEquipment(s,id,1,uid).ok);
  assert.ok(!P.dismantleEquipment(s,id,1,uid).ok);
  assert.equal(s.equipment[id],1);
}
console.log('PASS 舰船换乘、精通回滚与重置、科技扩容、独立装备制造/退回/拆解');
