import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Data as D,Engine as E} from './economy_runtime.mjs';
const gear=D.Equipment.all().filter(e=>e.deathspaceTier<=6);
assert.equal(gear.length,48);
const all=D.Equipment.all();
const theta=all.filter(e=>e.name.includes('Θ'));
assert.equal(theta.length,6);
assert.ok(theta.every(e=>e.signature && e.sourceDeathspaceId==='precursor_ded_10_10' && e.deathspaceVariant==='supervisor'));
const x8=all.filter(e=>e.deathspaceTier===8);
assert.equal(x8.length,12);
assert.ok(x8.every(e=>e.name.includes('X型')));
for(const e of [...gear,...x8]){
  assert.equal(e.name.endsWith('·监督者改良型'),e.deathspaceVariant==='supervisor');
}
const catalog=E.FactionShop.catalog().list.flatMap(row=>row.equip);
for(const e of gear){
  const s=E.State.defaultState(Date.now(),D);
  const site=D.DeathSpace.byId(e.sourceDeathspaceId);
  assert.equal(site.dedTier,e.deathspaceTier);
  for(const kind of e.deathspaceVariant==='supervisor'?['core','proto']:['core']){
    assert.ok(e.cost[D.Resources.dsMatKey(site.faction,site.dedTier,kind)]>0);
  }
  assert.ok(D.Equipment.statLinesOf(e).length);
  assert.ok(D.Equipment.bySlot(e.slot).includes(e));
  assert.equal(D.IconMap.forEquipment(e),e.img);
  assert.match(readFileSync(new URL('../'+e.img,import.meta.url),'utf8'),/data:image\/webp;base64,UklGR/);
  assert.equal(catalog.filter(x=>x.id===e.id).length,1);
  s.res.lp=10000;
  s.base.bodyLevel=10;
  const build=()=>E.Production.buildEquipment(s,e.id,2);
  assert.match(build().err,/蓝图/);
  const buy=E.FactionShop.buy(s,'equip',e.id);
  assert.equal(buy.paid,({2:120,3:220,4:400,6:600})[site.dedTier]);
  assert.equal(E.FactionShop.buy(s,'equip',e.id).ok,false);
  for(const [k,q] of Object.entries(e.cost))s.res[k]=2*q;
  assert.match(build().err,/前置装备/);
  s.equipment[e.inputEquipment.itemId]=2;
  const result=build();
  assert.ok(result.ok,e.id+result.err);
  E.Production.processAll(s,Date.now()+3600000);
  assert.equal(s.equipment[e.id],2,e.id);
  assert.equal(s.equipment[e.inputEquipment.itemId]||0,0);
  const m=s.members[0];
  // 6/10 旗舰装备按正式舰种限制选用测试船。
  if(e.shipTypes?.includes('capital')){
    const ship=E.Fleet.newShip(s,'firmament',null);
    s.ships.push(ship);
    m.shipUid=ship.id;
    m.shipId=ship.shipId;
    ship.fitted=m.fitted;
  }
  const fit=E.Production.fitEquipment(s,m.id,e.slot,e.id);
  assert.ok(fit.ok,e.id+fit.err);
  const stats=E.Combat.scanFit(m,0,1,null,s);
  if(e.combat.kind==='weapon')assert.ok(stats.dpsByType[e.combat.weaponType]>0,e.id);
  else assert.ok(stats.repairBy[e.combat.target]>0,e.id);
  assert.equal(E.EquipmentEnhance.costOf(e.id,5).donor,e.id);
}
console.log('PASS: 48 deathspace equipment paths');

import {sandbox as w} from './economy_runtime.mjs';
import vm from 'node:vm';
w.NSK.UI={};
for(const file of ['tower-paint','tower'])vm.runInContext(readFileSync(new URL('../js/ui/'+file+'.js',import.meta.url),'utf8'),w);
const ui=w.NSK.UI.Tower;
const s=E.State.defaultState(Date.now(),D);
ui.init({getState:()=>s,renderView:()=>{},save:()=>true});
E.Mastery.ensure(s);
for(const z of [2,3]){
  const click=k=>ui.handleAction('tower:'+k);
  click(String(z));
  w.localStorage.setItem('nsk_tower_v2_'+z+'_1',JSON.stringify([{id:JSON.stringify([s.members[0].id]),f:30,life:.5,sec:50}]));
  click('peek:20');
  const options=gear.filter(e=>e.deathspaceTier===z);
  for(const e of options)assert.ok(ui.html(s).includes('loot:pick:20:'+e.id));
  const id=options[1].id,old=s.equipment[id]||0;
  for(let j=0;j<3;j++){click('loot:pick:20:'+id);click('loot:get:20:'+id)}
  assert.equal(s.equipment[id]-old,z-1);
}
console.log('PASS: tower gear selection and claim limits');
