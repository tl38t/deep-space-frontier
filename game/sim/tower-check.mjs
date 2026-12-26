import {Engine as E,Data as D,Core,sandbox} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(7)});
const s=E.State.defaultState(1760000000000,D);
sandbox.NSK.UI={};
vm.runInContext(fs.readFileSync(new URL('../js/ui/tower.js',import.meta.url),'utf8'),sandbox);
const ui=sandbox.NSK.UI.Tower;
ui.init({getState:()=>s,renderView:()=>{}});
const click=a=>ui.handleAction('tower:'+a);
for(const c of [2,3]){
  click(String(c));
  const key='nsk_tower_v2_'+c+'_';
  const before=JSON.stringify(s);
  click('peek:30');
  for(const l of [0,9,10]){
    click('demo:'+l);
    const r=E.Tower.run(s,c,30,null,'formation',l,l,[0,0,0]);
    assert.equal(r.win,l===10);
    assert.equal(sandbox.localStorage.getItem(key+3),null);
  }
  assert.equal(JSON.stringify(s),before);
  const template=s.members[0];
  s.members=[];s.ships=[];
  for(const [i,id] of E.Tower.tiers[c].entries()){
    const m={...template,id:'pilot'+i,shipUid:'h'+i,shipId:id,pendingHull:false,destroyed:false,mods:{},skills:{},fitted:{}};
    s.members.push(m);
    s.ships.push({id:m.shipUid,memberId:m.id,shipId:id,enhancementLevel:10,fitted:m.fitted});
    for(const k of [E.Combat.SKILL_OF_WEAPON[E.Tower.builds[i].weapon],'defense','capacitor','piloting'])m.skills[k]=E.State.xpAtLevel(100);
    const layout=D.Ships.slotLayout(id);
    for(const [k,item] of Object.entries(E.Tower.fitItems(i)))
      m.fitted[k]=Array.from({length:layout[k]},()=>Core.EquipInstances.create(s,item,[],10));
  }
  s.tech.levels.combat_squad_1=s.tech.levels.combat_squad_2=0;
  assert.throws(()=>E.Tower.run(s,c,1,['pilot0','pilot1']));
  s.tech.levels.combat_squad_1=s.tech.levels.combat_squad_2=1;
  assert.throws(()=>E.Tower.run(s,c,1,['pilot0','pilot0']));
  const saved=JSON.stringify(s);
  const top=n=>JSON.parse(sandbox.localStorage.getItem(key+n))[0];
  for(let n=1;n<=3;n++){
    if(n>1)click('pilot:pilot'+(n-1));
    const max=[0,c===2?17:16,c===2?25:19,20][n];
    for(let f=1;f<=max;f++){click('fight');assert.equal(top(n).f,f)}
    if(n<3){click('fight');assert.equal(top(n).f,max)}
  }
  assert.equal(top(1).f,c===2?17:16);
  assert.equal(top(2).f,c===2?25:19);
  assert.equal(top(3).f,20);
  assert.equal(JSON.stringify(s),saved);
  // 原班成员从旧版 20 层继续，改装三艘同型势力舰。
  for(const [i,m] of s.members.entries()){
    m.shipId=s.ships[i].shipId=E.Tower.tiers[c][0];
    m.skills.combatLaser=E.State.xpAtLevel(100);
    for(const [slot,items] of Object.entries(E.Tower.loadout(c,0,'dc')))
      m.fitted[slot]=items.map(item=>Core.EquipInstances.create(s,item,[],10));
  }
  const fitted=JSON.stringify(s);
  for(let f=21;f<=30;f++){click('fight');assert.equal(top(3).f,f)}
  click('fight');assert.equal(top(3).f,30);
  assert.equal(JSON.stringify(s),fitted);
}
console.log('PASS');
const tactics=structuredClone(s);
tactics.tech.levels.combat_targeting=3;
for(const c of [2,3]){
  const names=new Set();
  for(let f=1;f<=30;f++){
    const fleet=E.Tower.stage(c,f);
    assert.equal(fleet.faction,c===2?'angel':'blood');
    assert.equal(fleet.buff.to,Math.ceil(f/5)*5);
    names.add(fleet.buff.name);
    assert.equal(!!fleet.bossRule,f%5===0);
    assert.equal(new Set(fleet.ships.map(x=>x.id)).size,fleet.ships.length);
    if(fleet.buff.leader>=0)assert.equal(fleet.ships.filter(x=>x.auraDamage).length,1);
  }
  assert.equal(names.size,6);
}
assert.equal(E.Tower.stage(2,20).ships.length,9);
assert.equal(D.Pirates.fleetFor(4,'angel','boss').ships[0].auraDamage,undefined);
console.log('PASS tower effects');
// 构造轮首局面，验证每个首领的独立效果和退场解除。
const volley=E.Combat.volleyEnemies;
try{
 for(const c of [2,3])for(let f=5;f<=30;f+=5){
   const fleet=E.Tower.stage(c,f);
   E.Combat.volleyEnemies=(P,list,stock,sec,mode,opts)=>{
     const enemies=structuredClone(list);
     const led={units:[{dpsOf:list.map(()=>1)}]};
     const fire=()=>led.units[0].dpsOf;
     const dead=i=>enemies[i].hp=[0,0,0];
     let target=0,round=1;
     if(c===2&&f===10)round=2;
     if(c===2&&f===20)round=3;
     if(c===3&&f===10)dead(1);
     if(c===3&&f===15)target=enemies.length-1;
     if(c===3&&f===20)enemies[0].hp=[0,1,1];
     const mult=opts.onRound(round,enemies,target,led);
     const before=fire().slice();
     dead(0);
     const after=opts.onRound(round,enemies,target,led);
     const ratio=(i,n)=>assert.ok(Math.abs(before[i]/fire()[i]-n)<1e-8);
     if(c===2){
       if(f===5||f===15||f===30){assert.equal(mult,[.7,.65,.75][[5,15,30].indexOf(f)]);assert.equal(after,1)}
       else if(f===10)ratio(0,1.2);
       else if(f===20)ratio(0,2);
       else ratio(1,1.45);
     }else{
       if(f===5)ratio(1,1.3);
       if(f===10)ratio(0,1.2);
       if(f===15||f===25){assert.equal(mult,f===15?.6:.75);assert.equal(after,1)}
       if(f===20)ratio(1,1.5);
       if(f===30)ratio(0,1.6);
     }
     return volley(P,list,stock,sec,mode,{...opts,onRound:null});
   };
   E.Tower.run(s,c,f,null);
 }
}finally{E.Combat.volleyEnemies=volley}
console.log('PASS 12 boss rules');
