// 工业顺序队列回归检查，保留原文件名供现有入口调用。
import fs from "fs";
import vm from "vm";
import path from "path";

import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const ROOT = fileURLToPath(new URL("../",import.meta.url));
const files = [...fs.readFileSync(path.join(ROOT,"index.html"),"utf8").matchAll(/<script src="(js\/[^"?]+)\?[^"]*"/g)].map(m=>m[1]).filter(x=>!x.includes("/ui/"));
const sandbox = { URLSearchParams, console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;


const B=Engine.Base,D=Data.Ships;
const create=()=>{const s=Engine.State.defaultState(Date.now(),Data);B.normalize(s);return s;};
assert.equal(D.BASE_HULLS.length,11);
const s=create(),b=s.base;
const orig=b.modules.installed.map(e=>e.moduleId+"@"+e.slotId).sort();
assert.equal(orig.length,9);
for(const [i,h] of D.BASE_HULLS.entries()){
  const cells=D.hullCells(h),n=[0,1,1,1,2,2,2,3,3,4,4][i];
  assert.equal(cells.length,13+4*n);
  assert.equal(cells.filter(c=>c.special).length,[0,2,3,4,6][n]);
  assert.equal(cells.find(c=>c.core).id,"3,3");
  assert.ok(h.grid.every(x=>x.length===7));
  if(!i)continue;
  const f=s.factions.find(f=>f.id===h.factionId);
  assert.ok(f,h.name);
  b.bodyLevel=0;
  Object.assign(s.res,h.blueprintCost);
  f.rep = h.relationReq-1;assert.ok(!B.buyBlueprint(s,h.id).ok);
  f.rep++;s.res.lp--;assert.ok(!B.buyBlueprint(s,h.id).ok);
  s.res.lp++;assert.ok(B.buyBlueprint(s,h.id).ok);
  assert.equal(s.res.lp+s.res.credits,0);
  assert.ok(!B.buyBlueprint(s,h.id).ok);
  assert.ok(!B.switchHull(s,h.id).ok);
  b.bodyLevel=h.bodyLevelReq;
  assert.ok(B.switchHull(s,h.id).ok);
  assert.ok(!B.switchHull(s,"hull_frontier").ok);
  const gen=b.modules.owned.find(x=>x.type==="energy");
  const ec=cells.find(c=>c.special?.id==="E") || cells.find(c=>!c.core&&!c.special);
  const power=B.energyBudget(s);
  assert.ok(B.installModule(s,ec.id,gen.id).ok);
  assert.equal(B.energyBudget(s)-power,D.energyOutputOf(gen)*(ec.special?1.3:1));
  for (const [id,type] of Object.entries({I:"smelt",M:"command",L:"dock",R:"invent",S:"equip"})){
    const c=cells.find(c=>c.special?.id===id);if(!c)continue;
    const mod=b.modules.owned.find(x=>x.type===type),used=B.energyUsed(s);
    assert.ok(B.installModule(s,c.id,mod.id).ok);
    if(id==="S")assert.equal(B.energyUsed(s)-used,D.moduleSpecOf(mod).energy*.6);
    else assert.ok(B.boost(s,type)>1);
  }
  Engine.Settle.settle(s,s.lastSeen+1000);
  b.switchReadyAt=0;assert.ok(B.switchHull(s,"hull_frontier").ok);
  assert.deepEqual(b.modules.installed.map(e=>e.moduleId+"@"+e.slotId).sort(),orig);
  b.switchReadyAt=0;
}
const old=create();delete old.base.gridVersion;old.base.modules.installed[0].slotId="5,5";
B.normalize(old);assert.equal(old.base.modules.installed.length,9);
B.normalize(old);assert.equal(old.base.modules.installed.length,9);
console.log("PASS 11 hulls, 10 stores, gates, special slots, layout restore, migration");

const sample=create(), m=sample.members[0];
// 隔离随机人物三防词条，避免对已取整的数值二次取整。
m.mods.hp=0;
const normalHp=D.maxHpOf(m,sample), normalFuel=B.maintenance(sample).hourly;
const normalResearch=Engine.Tech.researchSpeedMult(sample);
sample.base.hullId="hull_blood_oath";
for (const k of ["shield","armor","structure"]) assert.equal(D.maxHpOf(m,sample)[k],Math.round(normalHp[k]*1.2));
sample.base.hullId="hull_expedition";
assert.equal(B.maintenance(sample).hourly,normalFuel*.8);
sample.base.hullId="hull_abyssal";
assert.ok(Engine.Tech.researchSpeedMult(sample)<=normalResearch/1.2);
sample.base.hullId="hull_colony";
assert.equal(Engine.Sites.slots(sample),3);
const restored=JSON.parse(JSON.stringify(s)); B.normalize(restored);
assert.ok(B.switchHull(restored,"hull_navy").ok);
assert.equal(restored.base.modules.installed.length,3);
console.log("PASS hull traits and saved layout after reload");

// 固定同一套舱段与驻员，单独比较舰体乘区。剔除工业特化格，避免混入格位加成。
const P=Engine.Production;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" != "+b);
function batch(hull,pump) {
  const st=create(),r=Data.Recipes.SMELT[0];
  st.base.hullId=hull;
  const slot=P.unitStats(st,"smelt").slotId;
  assert.equal(B.boost(st,"smelt",slot),1);
  if(pump)st.members[0].fitted.mid=[sandbox.NSK.Core.EquipInstances.create(st,"refinery_pump",[],0)];
  for(const k in r.in)st.res[k]=10000;
  assert.ok(P.enqueue(st,"smelt",r.id,1,slot).ok);
  const it=st.base.industry.smeltQueue[0],d=P.liveDurOf(st,"smelt",it,undefined,slot);
  const end=it.startedAt+d*1000;
  P.processQueue(st,"smelt",end-1,B.powerMult(st));assert.equal(it.done,0);
  P.processQueue(st,"smelt",end+1,B.powerMult(st));assert.equal(it.done,1);
  return d;
}
const basic=batch("hull_frontier",false);
near(batch("hull_expedition",false),basic/1.2);
near(batch("hull_expedition",true),basic/1.2/1.1);
const yard=create(),yardSlot=P.unitStats(yard,"manufacture").slotId;
const normal=P.shipBuildMultiplier(yard,yardSlot);
yard.base.hullId="hull_navy";
near(P.shipBuildMultiplier(yard,yardSlot),normal/1.25);
console.log("PASS smelting duration, refinery pump stacking and ship assembly");
const mining=create();
const miner=mining.members[0];
assert.ok(Engine.Dispatch.assign(mining,miner.id,"mine",{nodeId:mining.base.nodeId}).ok);
const snapshot=sandbox.NSK.Core.encodeLocalSave(mining);
function collected(hull,ore){
  const st=sandbox.NSK.Core.normalize(sandbox.NSK.Core.decodeLocalSave(snapshot));
  st.base.hullId=hull;
  const a=st.members[0].assignment;
  a.oreId=ore;delete a.bodyId;
  Data.StarMap.nodeById(st.starMap,a.nodeId).abundance[ore]=1;
  const before=st.res[ore]||0;
  Engine.Settle.settle(st,st.lastSeen+10000);
  return st.res[ore]-before;
}
for(const ore of ["fe_ore","he_gas"]){
  const amount=collected("hull_frontier",ore);
  assert.ok(amount>0);
  near(collected("hull_mining_ark",ore),amount*1.12);
  near(collected("hull_expedition",ore),amount*1.2);
}
console.log("PASS mining and gas yield");
