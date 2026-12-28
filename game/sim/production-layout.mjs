import assert from 'node:assert/strict';
import {Engine as E, Data as D, Core, sandbox} from './economy_runtime.mjs';
const B=E.Base, P=E.Production,T=Date.UTC(2026,11,27,5);
let now=T;
sandbox.Date=class extends Date{static now(){return now}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<0.00001,a+' != '+b);
function setup(){
  now=T;
  const s=E.State.defaultState(T,D);
  s.base.hullId='hull_mining_ark';s.base.bodyLevel=3;s.res.fe_alloy=100000;
  s.base.modules.installed=Object.entries({equip:'4,4',smelt:'2,2',manufacture:'3,2',energy:'3,5',booster:'4,2',invent:'5,4'})
    .map(([type,slotId])=>({slotId,moduleId:'module_'+type+'_01'}));
  assert.ok(P.enqueueAmmo(s,'mk_ammo_cannon',3,'4,4').ok);
  assert.ok(P.enqueueAmmo(s,'mk_ammo_cannon',1,'4,4').ok);
  return s;
}
const jobs=s=>s.base.industry.equipQueue;
const dur=(s,slot)=>P.liveDurOf(s,'equip',jobs(s)[0],now,slot);
function check(s,slot,seconds){
  near(dur(s,slot),seconds);
  near((now-jobs(s)[0].startedAt)/1000/seconds,.5);
  near(jobs(s)[1].dur,jobs(s)[0].dur);
  assert.equal(jobs(s)[1].startedAt,T);
}
for(const [to,sec] of [['1,3',14/1.2],['2,3',12.6]]){
  const s=setup();now+=7000;
  check(s,'4,4',14);
  for(let i=0;i<5;i++){
    assert.ok(B.swapSlots(s,'4,4',to).ok);check(s,to,sec);
    assert.ok(B.moveModule(s,to,'4,4').ok);check(s,'4,4',14);
  }
  const old=structuredClone(s);old.base.modules.installed[0].slotId=to;
  old.gameClock=old.lastSeen=now;
  const restored=Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(old)));
  check(restored,to,sec);
  assert.ok(B.moveModule(s,'4,4',to).ok);
  const before=JSON.stringify(jobs(s));
  assert.ok(!B.moveModule(s,to,'3,3').ok);
  assert.equal(JSON.stringify(jobs(s)),before);
  const copy=structuredClone(s),start=s.res.ammo_cannon||0;
  for(let i=100;i<=30000;i+=100)P.processAll(s,now+i);
  P.processAll(copy,now+30000);
  assert.equal(s.res.ammo_cannon,copy.res.ammo_cannon);
  assert.equal(s.res.ammo_cannon-start,sec===12.6?100:150);
  console.log('PASS',to,'move, reverse, repeat, old save, queued job, online/offline');
}
{
  const s=setup();now+=7000;
  assert.ok(B.moveModule(s,'4,4','2,3').ok);
  check(s,'2,3',12.6);
  assert.ok(B.moveModule(s,'2,2','6,3').ok);
  check(s,'2,3',14);
  assert.ok(B.uninstallModule(s,'2,3').ok);now+=60000;
  P.processAll(s,now);
  assert.equal(jobs(s)[0].done,0);
  assert.ok(B.installModule(s,'1,3','module_equip_01').ok);
  near((now-jobs(s)[0].startedAt)/1000/dur(s,'1,3'),.5);
  console.log('PASS indirect combo, detach, pause, reinstall');
}
for(const [key,type,job,baseSec] of [
  ['smelt','smelt',{recipeId:'smelt_fe_alloy'},10],
  ['manufacture','manufacture',{recipeId:'mk_integrated_hull'},63],
  ['booster','booster',{recipeId:'mining_lubricant_n'},18],
  ['build','manufacture',{shipId:'gale'},60],
  ['module','manufacture',{moduleType:'smelt'},D.Ships.moduleBuildTime('smelt')],
  ['enhance','manufacture',{},30],['equipEnhance','manufacture',{},30],
  ['invent','invent',{recipeId:'inv_bp'},40]
]){
  const s=setup();
  const unit=s.base.modules.installed.find(e=>e.moduleId==='module_'+type+'_01');
  const old=unit.slotId;
  const row={...job,unitId:unit.moduleId,dur:baseSec*B.queueDurationMultiplier(s,type,old),done:0,repeat:2,startedAt:T};
  s.base.industry[key+'Queue']=[row];
  const d=P.liveDurOf(s,key,row,T,old);
  now+=d*500;
  assert.ok(B.moveModule(s,old,'1,3').ok);
  near(row.dur,baseSec*B.queueDurationMultiplier(s,type,'1,3'));
  near((now-row.startedAt)/1000/P.liveDurOf(s,key,row,now,'1,3'),.5);
  console.log('PASS',key);
}
{
  const s=setup(),m=B.finishModuleBuild(s,'smelt2_speed').module;
  assert.ok(B.replaceModule(s,'2,2',m.id).ok);
  s.res.fe_ore=10000;
  assert.ok(P.enqueue(s,'smelt','smelt_fe_alloy',3,'2,2').ok);
  const row=s.base.industry.smeltQueue[0];
  now+=P.liveDurOf(s,'smelt',row,T,'2,2')*500;
  assert.ok(B.swapSlots(s,'2,2','1,3').ok);
  near(row.dur,10*B.queueDurationMultiplier(s,'smelt','1,3'));
  near((now-row.startedAt)/1000/P.liveDurOf(s,'smelt',row,now,'1,3'),.5);
  console.log('PASS T2 smelt');
}
