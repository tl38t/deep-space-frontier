import {sandbox as w,Engine as E,Data as D} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
w.NSK.UI={};
for(const file of ['tower-paint','tower'])vm.runInContext(fs.readFileSync(new URL('../js/ui/'+file+'.js',import.meta.url),'utf8'),w);
const ui=w.NSK.UI.Tower;
let s=E.State.defaultState(Date.now(),D),ok=false;
ui.init({getState:()=>s,renderView:()=>{},save:()=>ok});
const click=k=>ui.handleAction('tower:'+k);
const get=(f,id)=>{click('loot:pick:'+f+':'+id);click('loot:get:'+f+':'+id)};
E.Mastery.ensure(s);
const pts=s.mastery.cache.earned;
for(const z of [2,3]){
  click(String(z));
  const before=s.res.credits,bank=s.tech.hourBank||0,chips=s.res.chip_unknown||0,ships=s.ships.length;
  click('loot:all');assert.equal(s.res.credits,before);
  w.localStorage.setItem('nsk_tower_v2_'+z+'_1',JSON.stringify([{id:JSON.stringify([s.members[0].id]),f:30,life:.5,sec:50}]));
  ok=false;click('loot:all');assert.equal(s.res.credits,before);assert.equal(s.tech.hourBank||0,bank);
  ok=true;click('loot:all');
  assert.equal(s.res.credits-before,800000*(z-1),ui.html(s).match(/role="status">([^<]*)/)?.[1]);
  assert.equal(s.tech.hourBank-bank,70*3600*(z-1));
  assert.equal(s.res.chip_unknown-chips,z===2?52:80);
  assert.equal(s.mastery.cache.earned-pts,z===2?1:3);
  assert.equal(s.towerRewards.first[z][25],z-1);
  get(15,'invalid');assert.equal(s.ships.length,ships);
  get(15,E.Tower.tiers[z][0]);get(15,E.Tower.tiers[z][1]);assert.equal(s.ships.length,ships+1);
  const id='angel_damage_control',old=s.equipment[id]||0;
  for(let j=0;j<3;j++)get(20,id);
  assert.equal(s.equipment[id]-old,z-1);
  s=JSON.parse(JSON.stringify(s));E.Mastery.refresh(s);assert.equal(s.mastery.cache.earned-pts,z===2?1:3);
  click('loot:all');assert.equal(s.res.credits-before,800000*(z-1));
  for(let i=1;i<=30;i++){click('peek:'+i);assert.ok(ui.html(s).includes(E.Tower.firstReward(z,i).label))}
}
console.log('PASS 60 previews, old saves, independent claims, rollback, totals, choices, reload');
