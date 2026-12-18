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

const s=Engine.State.defaultState(100000,Data), A=Engine.Achievements;


const rows=Data.Achievements;
assert.equal(new Set(rows.map(r=>r.id)).size,183);
assert.equal(rows.reduce((n,r)=>n+r.hours,0),246);
assert.equal(Object.values(A.sync(s)).filter(x=>x.done).length,1);
assert.equal(Engine.Settle.settle(s,102000).dt,2);
s.res.fe_ore=5000;
Engine.Base.normalize(s);
assert.ok(Engine.Production.enqueue(s,"smelt","smelt_fe_alloy",1).ok);
assert.equal(A.sync(s).B08.done,false);
Engine.Production.processQueue(s,"smelt",Date.now()+120000,1);
assert.ok(A.sync(s).B08.done);
assert.equal(A.sync(s).B01.done,false);
const away = Engine.State.defaultState(Date.now()-9*3600000,Data);
Engine.Base.normalize(away);
away.res.fe_ore=5000;
assert.ok(Engine.Production.enqueue(away,"smelt","smelt_fe_alloy",1).ok);
away.base.industry.smeltQueue[0].startedAt=away.lastSeen;
A.resume(away);
Engine.Settle.settle(away,Date.now());
assert.ok(away.tech.hourAwards.H15 && away.tech.hourAwards.J03);
const bank=s.tech.hourBank;
const restored=JSON.parse(JSON.stringify(s));
A.sync(restored); A.sync(restored);
assert.equal(restored.tech.hourBank,bank);
assert.ok(bank >= rows.find(r=>r.id==="B08").hours*3600);
const P={band:1,faction:"angel"};
s.combatWave={abc:1};
A.raid(s,"abc",P,0,500000,0,{ammo_laser:5},false);
s.combatWave.abc=20;
A.raid(s,"abc",P,0,500000,5,{ammo_missile:1},false);
A.finish(s,"abc",P);
let p=A.sync(s);
assert.ok(p.E01.done && p.E20.done && p.E30.done);
assert.ok(!p.E21.done && !p.E23.done && !p.E29.done);
s.combatWave.abc=1;
for(const faction of ["angel","blood","sansha"]) for(let band=1;band<=5;band++) {
  A.raid(s,"abc",{faction,band},0,123,0,{[["laser","missile","cannon"][band%3]]:1},true);
}
s.dsClears=Object.fromEntries(Data.DeathSpace.SITES.map(x=>[x.id,1]));
for(const id in Data.Resources.ORE) A.mine(s,id,1e8,false);
A.mine(s,"he_gas",1e6,true);
for(const id in Data.Resources.MINERAL) { A.make(s,"smelt",id,10); s.res[id]=1000; }
for(const id in Data.Resources.MOON_ORE) s.res[id]=1;
s.res.fe_ore=1e6; s.res.credits=1e9;
for(const id in Data.Ships.SHIPS) for(let j=0;j<50;j++) A.build(s,id);
A.make(s,"manufacture","integrated_hull",1);
s.ownedBlueprints.push("equipment:earned");
for(const id in sandbox.BOOSTER_ITEMS) A.make(s,"booster","booster:"+id,100);
for(const id in Data.Equipment.EQUIPMENT) A.make(s,"equip",id,1,"equipment");
for(const type of ["fuel","ammoStack"]) A.make(s,"equip",type,1,type);
for(let band=1;band<=4;band++) for(const name of Data.Archaeology.SITE_NAMES[band]) A.scan(s,{band,name},{success:true,drops:{rep:1000}},1);
for(const k of Object.values(Data.Implants.ARCH_COSMIC)) s.res[k]=1;
A.add(s,"sold",100); s.archBand3Success=100;
s.members=Array.from({length:20},(_,i)=>({...s.members[0],id:"m"+i}));
for(const k in s.members[0].skills) s.members[0].skills[k]=1e8;
s.counters.recruited=20; s.counters.delivered=50;
s.factions.forEach(f=>f.rep=12600);
s.starMap.discovered=Array.from({length:207},(_,i)=>"n"+i);
s.frontierPermit={unlocked:true};s.deepSpacePermit={unlocked:true};
s.tech.levels=Object.fromEntries(Array.from({length:20},(_,i)=>["tech"+i,1]));
s.tech.cycle={test:1};s.tech.researchSec=500*3600;s.tech.queue=[1,2,3,4,5];
s.sites={};
s.base.bodyLevel=3;
s.base.ownedHullBlueprints=[s.base.hullId,"hull_2","hull_3"];
s.base.modules=s.base.modules||{}; s.base.modules.installed=Array.from({length:8},(_,i)=>({slotId:"test"+i,moduleId:"t1_mining"}));
for(const n of s.starMap.nodes) for (const b of n.bodies || []) if(b.planetType) {
  s.sites[b.id]={bodyId:b.id,nodeId:n.id,level:3,deployedAt:Date.now(),duration:86400,active:true};
}
A.add(s,"G09",1e6);
for(const id of ["D16","H15","J03","J06","K03","K09","K10","K13"]) A.mark(s,id);
p=A.sync(s);
assert.deepEqual(Object.keys(p).filter(id=>!p[id].done),[]);
assert.equal(s.tech.hourBank,246*3600);
assert.equal(s.tech.reservedSec,246*3600);
console.log("PASS: 183 achievements, 246 hours, duplicate checks, smelting and raid tracking");
