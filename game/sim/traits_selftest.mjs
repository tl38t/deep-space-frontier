// 工业顺序队列回归检查，保留原文件名供现有入口调用。
import fs from "fs";
import vm from "vm";
import path from "path";

import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const ROOT = fileURLToPath(new URL("../",import.meta.url));
const files = [...fs.readFileSync(path.join(ROOT,"index.html"),"utf8").matchAll(/<script src="(js\/[^"?]+)\?[^"]*"/g)].map(m=>m[1]).filter(x=>!x.includes("/ui/"));
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;


const T=Engine.State.Traits, Core=sandbox.NSK.Core;
const rng=Core.makeRng(82341),counts=[0,0,0,0,0];
let local=0,n=0,commands=0,extras=0;
for(let i=0;i<20000;i++){
  const p=T.rollProfile(rng);
  counts[p.rank]++;
  assert.equal(p.main.length,[1,1,2,3,3][p.rank]);
  assert.equal(p.nature.length,[0,1,1,1,2][p.rank]);
  assert.equal(new Set([...p.main,...p.nature]).size,p.main.length+p.nature.length);
  for(const [a,b] of [["diligent","lazy"],["outlaw","careful"],["perfect","rough"]]) assert.ok(!(p.nature.includes(a)&&p.nature.includes(b)));
  for(const id of p.main){n++;if(T.defs[id].group===p.role)local++;}
  const cmd=p.main.some(id=>T.defs[id].group==="command");
  if(cmd) commands++;
  if(p.diplomacy){assert.ok(cmd);extras++;}
}
console.log("20000 profiles",counts,local/n,extras/commands);
assert.ok(Math.abs(local/n-.7)<.015);
assert.ok(Math.abs(extras/commands-.5)<.025);
const s=Engine.State.defaultState(Date.now(),Data);
Engine.Base.normalize(s);
Engine.Recruit.ensureRecruitState(s,Data,Date.now());
for(const m of [...s.members,...s.recruit.candidates]) assert.ok(T.careers[m.profile.role][1].some(k=>m.passion[k]==="major"));
const m=s.members[0], pilot=s.members[1];
const p={role:"command",main:["leader","aim","supply"],rank:4,nature:["fast_learner","miser"],age:45,diplomacy:"diplomat"};
T.applyProfile(m,p);
assert.equal(Engine.Wage.salary(m),110000);
for(const k of T.combatKeys)m.skills[k]=0;
const cell=s.base.modules.installed.find(e=>Engine.Base.moduleAt(s,e.slotId).type==="command");
m.assignment={type:"station",slotType:"command",slotId:cell.slotId};m.status="stationed";
const stats=T.commandStats(s);
assert.equal(stats.level,1);assert.equal(stats.hitAdd,5.24);assert.equal(stats.ammo,.08);
const f=s.factions[0],q={id:"test",mode:"kill",progress:1,qty:1,reward:{credits:1000,rep:100}};
f.quests=[q];
for(const x of s.members)x.factionAffinity=null;
const reward=Engine.Faction.previewReward(s,f.id,q);
assert.equal(reward.credits,1100);assert.equal(reward.rep,110);
assert.deepEqual(Engine.Faction.deliverQuest(s,f.id,q.id).reward,reward);
Engine.Settle.grantCombatSkillXp(s,{fightSec:20,combatants:[{id:pilot.id,keys:["combatLaser"]}]},{[pilot.id]:pilot},1,{},1,1,"test");
for(const k of T.combatKeys)assert.ok(m.skills[k]>0,k);
const old=JSON.parse(JSON.stringify(s));
delete old.members[1].profile;old.members[1].trait={id:"vein_guide"};
const before=JSON.stringify(old.members[1].skills);
Core.normalize(old);
assert.ok(old.members[1].profile.main.includes("vein_guide"));
assert.equal(JSON.stringify(old.members[1].skills),before);
const snapshot=JSON.stringify(old.members.map(m=>m.profile));
Core.normalize(old);assert.equal(JSON.stringify(old.members.map(m=>m.profile)),snapshot);
assert.equal(old.members[0].mods.learnMult,1.2);
m.assignment=null;assert.equal(T.commandStats(s).dmgMult,1);
assert.equal(Engine.Faction.previewReward(s,f.id,q).credits,1000);
console.log("PASS interests, wages, commander, rewards, combat experience and migration");

const industrial=s.base.modules.installed.find(e=>Engine.Base.moduleAt(s,e.slotId).type==="manufacture");
const slot=industrial.slotId;
const op={rank:3,main:["frugal","assembly_ace","shipwright"],nature:["perfect"],role:"industry",age:37};
T.applyProfile(m,op);
assert.ok(Engine.Dispatch.assign(s,m.id,"station",{slotId:slot}).ok);
let plan=Engine.Production.operatorPlan(s,{fe_ore:100,credits:100},"manufacture",slot);
assert.equal(plan.first.fe_ore,92);assert.equal(plan.first.credits,100);
assert.equal(Engine.Production.maxBatchesForCost({res:{fe_ore:184}}, {fe_ore:100},plan.rate),2);
T.applyProfile(m,{...op,main:["assembly_ace"],nature:["rough"],rank:1});
plan=Engine.Production.operatorPlan(s,{fe_ore:100},"manufacture",slot);
assert.equal(plan.first.fe_ore,105);
assert.equal(Engine.Production.maxBatchesForCost({res:{fe_ore:209}}, {fe_ore:100},plan.rate),1);
m.assignment={type:"station",slotType:"command",slotId:cell.slotId};
T.applyProfile(m,{...p,diplomacy:"trader"});
assert.equal(Engine.Base.hullPrice(s,Data.Ships.BASE_HULLS[1]).lp,475);
assert.equal(Engine.FactionShop.priceOf(s,{price:1000}),950);
assert.ok(Engine.Combat.scanFit(pilot,20,null,T.commandStats(s),s));
console.log("PASS station costs, surcharges, shop prices and combat fitting");

for(const id of Object.keys(T.defs)){
  const preview=T.traitDisplay(id,null);
  assert.ok(preview.every(part=>part.text&&part.label&&!part.status),id);
}
const currentStatus=id=>T.traitDisplay(id,T.traitContext(s,m))[0].status;
assert.equal(currentStatus("trader"),"已生效");
assert.equal(currentStatus("leader"),"已生效");
m.assignment={type:"station",slotType:"habitat",trainSkill:"mining"};
assert.equal(currentStatus("trader"),"未生效");
assert.equal(currentStatus("coach"),"已生效");
m.assignment=null;
assert.equal(currentStatus("coach"),"未生效");
const traitCtx=T.traitContext(s,m);
assert.equal(T.traitDisplay("diligent",traitCtx)[0].status,"未生效");
assert.equal(T.traitDisplay("fast_learner",{...traitCtx,free:true})[1].status,"免薪");
assert.equal(T.traitDisplay("fast_learner",{...traitCtx,free:false})[1].status,"已生效");
console.log("PASS trait previews, command, training and salary status");
