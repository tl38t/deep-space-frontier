import {sandbox as w,Engine as E,Data as D} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const C=E.Combat,s=E.State.defaultState(Date.now(),D),m=s.members[0];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
const items=Object.values(D.Resources.COSMIC).filter(x=>x.gate);
assert.equal(items.length,22);
for(const x of items)assert.ok(fs.existsSync(new URL('../'+x.img,import.meta.url)));
m.shipId='gale';m.mods={};m.assignment={type:'combat',nodeId:'test'};
m.fitted={high:['t1_small_laser','t1_small_cannon','t1_light_missile_launcher'],mid:['t1_damage_control','t1_shield_booster','t1_armor_repairer','t1_structure_repairer'],low:[],rig:[]};
m.hp=D.Ships.maxHpOf(m,s);
const prep=()=>C.prepareNode(s,'test',null,{fleet:E.Tower.stage(2,1),band:1,noLoot:true});
const before=prep(),fit=()=>C.scanFit(m,100,1,{},s),base=fit();
w.NSK.UI={};
for(const name of ['tower-paint','tower'])vm.runInContext(fs.readFileSync(new URL('../js/ui/'+name+'.js',import.meta.url),'utf8'),w);
const ui=w.NSK.UI.Tower,click=x=>ui.handleAction('tower:'+x);
ui.init({getState:()=>s,renderView:()=>{},save:()=>true});
s.towerRewards={balance:100000,claims:{},highest:0};
click('page:shop');
const buy=x=>{click('select:'+x.id);click('buy:'+x.id)};
for(const x of items){
 s.towerRewards.highest=x.gate-1;buy(x);assert.equal(s.res[x.id],0);
 s.towerRewards.highest=x.gate;const bal=s.towerRewards.balance;buy(x);buy(x);
 assert.equal(s.towerRewards.balance,bal-x.medals);assert.equal(s.res[x.id],1)
}
for(const id of ['dawn','warforge','phoenix'])click('toggle:cosmic_war_'+id);
assert.equal(s.towerRewards.active.length,2);
assert.ok(!s.towerRewards.active.includes('cosmic_war_phoenix'));
const up=fit();
assert.equal(base.weapons.length,3);
for(const [i,v] of base.weapons.entries()){close(up.weapons[i].dmg,v.dmg*1.05);assert.ok(up.weapons[i].hitChance>v.hitChance)}
for(const layer of ['shield','armor','structure']){
 assert.ok(base.repairBy[layer]>0);close(up.repairBy[layer],base.repairBy[layer]*1.08);
 close(D.Ships.maxHpOf(m,s)[layer],Math.round(m.hp[layer]*1.05))
}
assert.ok(base.dmgRed>0);close(up.dmgRed,base.dmgRed*1.1);close(prep().units[0].dodge,before.units[0].dodge+5);
const P=prep(),unit=P.units[0];
P.fleet.ships=[{maxHp:{shield:1e9,armor:0,structure:0},baseDamage:0,hit:100}];
const ammo={ammo_laser:1e8,ammo_cannon:1e8,ammo_missile:1e8};
const run=(keys=[],sec=3,k='n',health=1e9,war={})=>{
 s.towerRewards.active=keys.map(x=>'cosmic_war_'+x);
 return C.drainEnemies(P,[{k,hp:[health,0,0]}],sec,ammo,null,'formation',{war});
};
const d=run().dmg;assert.ok(d>0);
for(const type of ['e','b'])close(run([],3,type).dmg,d*1.08);
close(run(['dawn'],12).dmg,d*4.45);
close(run(['warforge'],18).dmg,d*6.02);
close(run(['verdict'],3,'n',1e8).dmg,d*1.2);
close(run(['lonewolf']).dmg,d*1.1);
close(run(['sentinel'],3,'n',1e9,{startCount:3}).dmg,d*1.2);
const enemy=[{k:'n',hp:[1e9,0,0]}];
P.fleet.ships[0].baseDamage=1e6;
const tick=r=>C.squadTick(r.ledger,enemy).units[0];
close(tick(run(['lonewolf'],0)).dmgRate,tick(run([],0)).dmgRate*.95);
P.units=[unit,{...unit,id:'b'},{...unit,id:'c'}];
close(tick(run(['trinity'],0)).dmgRate,tick(run([],0)).dmgRate*.94);
P.units=[unit];unit.hp={shield:0,armor:0,structure:1};
close(tick(run([],0)).repBy.armor,unit.repBy.armor*1.15);
unit.repBy={shield:0,armor:0,structure:0};
assert.ok(run([],1).wiped);
const phoenix=run(['phoenix'],1);
assert.ok(!phoenix.wiped);assert.equal(phoenix.ledger.units[0].hp.structure,1);
assert.ok(run(['phoenix'],3,'n',1e9,phoenix.ledger.war).wiped);
console.log('PASS 22 relics, purchase gates, two slots, damage, HP, repairs, squad and phoenix');
