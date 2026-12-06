// 探针：舱段势力进化（2026-12-05）—— 三路线门禁 / 独立图纸字段 / 施工队列 /
// 回退不退款 / 互斥 / 经验与精炼倍率取最高 / 老档兼容。走 vm sandbox，不碰真实存档。
// 只写不跑（用户授权后才执行）。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/store.js",
  "js/core/starmap-slim.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/ships.js", "js/data/recipes.js",
  "js/data/raids.js", "js/data/pirates.js", "js/data/equipment.js",
  "js/data/reputation.js", "js/data/factions.js", "js/data/names.js", "js/data/tech.js",
  "js/data/module-evolution.js",
  "js/engine/faction-shop.js", "js/engine/state.js", "js/engine/base.js",
  "js/engine/tech.js", "js/engine/module-evolution.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, setTimeout, clearTimeout, Set, Map };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f }); }
  catch (e) { console.log("LOADFAIL", f, e.message); process.exit(1); }
}
const NSK = sandbox.NSK;
const D = NSK.Data, E = NSK.Engine;
const ME = E.ModuleEvolution, MD = D.ModuleEvolution, State = E.State, Base = E.Base;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra).slice(0, 300) : "")); }
}
function fresh() {
  const s = State.defaultState(Date.now(), D);
  s.res.credits = 1e9;
  return s;
}
function rep(s, id, v) {
  const f = s.factions.find(x => x.id === id);
  if (f) f.rep = v;
}
function modOf(s, type) { return (s.base.modules.owned || []).find(m => m.type === type); }
function slotOfInstalled(s, moduleId) {
  const e = (s.base.modules.installed || []).find(x => x.moduleId === moduleId);
  return e ? e.slotId : null;
}
// 确保该类型模块「已装在某个格子里」，返回它真正所在的格子 id。
// 默认存档通常已经装好，这时不能另找空格（会拿到空位、判定失败）。
function ensureInstalled(s, inst) {
  if (!inst) return null;
  let sid = slotOfInstalled(s, inst.id);
  if (sid) return sid;
  const free = Base.stateSlots(s).find(x => !x.core && !Base.moduleAt(s, x.id));
  if (!free) return null;
  Base.installModule(s, free.id, inst.id);
  return slotOfInstalled(s, inst.id);
}
function rich(s) {
  for (const k of ["lp", "bp", "he_gas", "ni_alloy"]) s.res[k] = 1e6;
  rep(s, "abyssal_inst", 25200);
  rep(s, "lone_star", 25200);
  rep(s, "mining_guild", 25200);
}
// 完成「队首那项进化」，并按真实结算流程把它从队列摘掉
// （production.processModuleQueue 完成即移除；探针直接调 finish 时必须手动摘）。
function completeFirst(s) {
  const q = s.base.industry.moduleQueue;
  const i = q.findIndex(x => x.kind === "evolution");
  if (i < 0) return { ok: false };
  const it = q[i];
  const r = ME.finish(s, it);
  q.splice(i, 1);
  return r;
}

console.log("\n=== 1. 数据目录与六种范围 ===");
ok("三条路线齐备", MD.ORDER.join(",") === "study,speed,yield", MD.ORDER);
ok("研究院覆盖 6 种", MD.BRANCHES.study.types.length === 6, MD.BRANCHES.study.types);
ok("研究院含 habitat", MD.BRANCHES.study.types.indexOf("habitat") >= 0);
ok("研究院不含 command/dock/energy", ["command", "dock", "energy"].every(t => MD.BRANCHES.study.types.indexOf(t) < 0));
ok("商社/矿业仅精炼环", MD.BRANCHES.speed.types.join() === "smelt" && MD.BRANCHES.yield.types.join() === "smelt");
ok("门槛复用既有档位", MD.BRANCHES.study.relMin === 12600 && MD.BRANCHES.speed.relMin === 3800 && MD.BRANCHES.yield.relMin === 600);
ok("三级成本齐备", MD.ORDER.every(id => MD.BRANCHES[id].steps.length === 3));

console.log("\n=== 2. 存档字段与老档兼容 ===");
{
  const s = fresh();
  ok("新档有独立蓝图字段", Array.isArray(s.base.modules.evolutionBlueprints));
  ok("新档有改造实例表", s.base.modules.evolutions && typeof s.base.modules.evolutions === "object");
  ok("不污染 ownedBlueprints", !s.ownedBlueprints.some(k => /^(study|speed|yield)$/.test(k)), s.ownedBlueprints);
  delete s.base.modules.evolutionBlueprints;
  delete s.base.modules.evolutions;
  ME.ensure(s);
  ok("老档幂等补齐", Array.isArray(s.base.modules.evolutionBlueprints) && !!s.base.modules.evolutions);
  s.base.modules.evolutionBlueprints = ["study", "bogus"];
  s.base.modules.evolutions[modOf(s, "smelt").id] = { branch: "bogus", level: 99 };
  ME.ensure(s);
  ok("未知路线被清洗", s.base.modules.evolutionBlueprints.join() === "study");
  ok("越级改造被剔除", Object.keys(s.base.modules.evolutions).length === 0);
}

console.log("\n=== 3. 声望门禁与扣费 ===");
{
  const s = fresh();
  rich(s);
  const m = modOf(s, "smelt");
  const before = { lp: s.res.lp, he_gas: s.res.he_gas };
  const r = ME.upgrade(s, m.id, "speed");
  ok("达标可开工", r.ok, r);
  ok("开工即扣功勋", s.res.lp === before.lp - 45, [before.lp, s.res.lp]);
  ok("开工即扣气体", s.res.he_gas === before.he_gas - 12);
  ok("图纸登记为独立分支键", s.base.modules.evolutionBlueprints.indexOf("speed") >= 0);
  ok("未写进 ownedBlueprints", !s.ownedBlueprints.includes("speed"));
  const q = s.base.industry.moduleQueue.find(x => x.kind === "evolution");
  ok("进入共用施工队列", !!q && q.moduleId === m.id && q.targetLevel === 1, q);
  ok("改造未完成时等级仍为 0", ME.evolutionOf(s, m.id) === null);
  const fin = ME.finish(s, q);
  ok("完成回调写入 Lv.1", fin.ok && ME.evolutionOf(s, m.id).level === 1);
  ok("完成不重复扣费", s.res.lp === before.lp - 45);
}
{
  const s = fresh();
  for (const k of ["lp", "he_gas"]) s.res[k] = 1e6;
  rep(s, "lone_star", 0);
  const r = ME.upgrade(s, modOf(s, "smelt").id, "speed");
  ok("声望不足被拒", !r.ok && /尊敬/.test(r.err), r);
  ok("拒绝时不扣费", s.res.lp === 1e6);
}
{
  const s = fresh();
  rich(s);
  const r = ME.upgrade(s, modOf(s, "habitat").id, "speed");
  ok("不适用的舱段类型被拒", !r.ok && /不适用/.test(r.err), r);
}

console.log("\n=== 4. 互斥、回退与图纸保留 ===");
{
  const s = fresh();
  rich(s);
  const m = modOf(s, "smelt");
  ME.upgrade(s, m.id, "speed");
  completeFirst(s);
  const r2 = ME.canUpgrade(s, m.id, "yield");
  ok("互斥：已有速炼环不能改富矿", !r2.ok && /回退/.test(r2.why), r2);
  const before = s.res.lp;
  const rb = ME.rollback(s, m.id);
  ok("回退成功", rb.ok);
  ok("回退不返还资源", s.res.lp === before);
  ok("回退后图纸仍保留", s.base.modules.evolutionBlueprints.indexOf("speed") >= 0);
  const r3 = ME.canUpgrade(s, m.id, "speed");
  ok("图纸保留可直接再改造", r3.ok, r3);
  ok("满级后拒绝继续", (function () {
    s.base.modules.evolutions[m.id] = { branch: "speed", level: 3 };
    return !ME.canUpgrade(s, m.id, "speed").ok;
  })());
}

console.log("\n=== 5. 倍率：只在已装实例上生效，同类取最高 ===");
{
  const s = fresh();
  rich(s);
  const sm = modOf(s, "smelt");
  ME.upgrade(s, sm.id, "speed");
  completeFirst(s);
  ok("未安装时加速不生效", ME.refineSpeedMult(s) === 1);
  ensureInstalled(s, sm);
  ok("安装后加速生效（×0.95）", Math.abs(ME.refineSpeedMult(s) - 0.95) < 1e-9, ME.refineSpeedMult(s));
  // 第二个精炼环改造到 Lv3，仍取最低不叠加（初始只有 1 个同类实例，这里手工造一个）
  const bm = { id: "module_smelt_02", type: "smelt" };
  s.base.modules.owned.push(bm);
  s.res.lp = 1e6; s.res.he_gas = 1e6;
  const upB = ME.upgrade(s, bm.id, "speed");
  ok("第二个环可开工", upB.ok, upB);
  completeFirst(s);
  s.base.modules.evolutions[bm.id] = { branch: "speed", level: 3 };
  ensureInstalled(s, bm);   // 必须装「第二个」环，按 type 取第一个会拿到已成 Lv1 的那个
  ok("多环取最低不连乘（0.95³）", Math.abs(ME.refineSpeedMult(s) - Math.pow(0.95, 3)) < 1e-9, ME.refineSpeedMult(s));
}
{
  const s = fresh();
  rich(s);
  const man = modOf(s, "manufacture"), eq = modOf(s, "equip");
  ME.upgrade(s, man.id, "study");
  completeFirst(s);
  const sidMan = ensureInstalled(s, man);
  const memMan = s.members[0];
  ok("有新成员可派 + 总装坞已装", !!memMan && !!sidMan);
  memMan.assignment = { type: "station", slotId: sidMan, slotType: "manufacture" };
  ok("研习总装坞加制造经验（按人）", Math.abs(ME.xpMultOfMember(s, memMan, "manufacture") - 1.15) < 1e-9, ME.xpMultOfMember(s, memMan, "manufacture"));
  ok("不影响科研经验", ME.xpMultOfMember(s, memMan, "research") === 1);
  // 同技能但人在另一个未改造的舱段：不该吃到总装坞那份加成
  s.res.lp = 1e6; s.res.bp = 1e6;
  ME.upgrade(s, eq.id, "study");
  completeFirst(s);
  s.base.modules.evolutions[eq.id] = { branch: "study", level: 3 };
  const sidEq = ensureInstalled(s, eq);
  // 两个人分别站两个不同舱段才能验「不串人」，成员不够就补个夹具
  while (s.members.length < 2) s.members.push({ id: "probe_m" + s.members.length, name: "夹具成员", skills: {}, assignment: null });
  const memEq = s.members[1];
  if (sidEq && memEq) {
    memEq.assignment = { type: "station", slotId: sidEq, slotType: "equip" };
    ok("制造车间 Lv3 管制造技能 → 1.45", Math.abs(ME.xpMultOfMember(s, memEq, "manufacture") - 1.45) < 1e-9, ME.xpMultOfMember(s, memEq, "manufacture"));
    ok("总装坞工头仍是 1.15（不串人）", Math.abs(ME.xpMultOfMember(s, memMan, "manufacture") - 1.15) < 1e-9, ME.xpMultOfMember(s, memMan, "manufacture"));
  }
}

console.log("\n=== 6. 精炼产出倍率 ===");
{
  const s = fresh();
  rich(s);
  const m = modOf(s, "smelt");
  ME.upgrade(s, m.id, "yield");
  completeFirst(s);
  ok("未安装时产出不生效", ME.refineYieldMult(s) === 1);
  ensureInstalled(s, m);
  ok("安装后产出 +8%", Math.abs(ME.refineYieldMult(s) - 1.08) < 1e-9, ME.refineYieldMult(s));
  s.base.modules.evolutions[m.id].level = 3;
  ok("三级 +24%", Math.abs(ME.refineYieldMult(s) - 1.24) < 1e-9, ME.refineYieldMult(s));
}

console.log("\n结果: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
