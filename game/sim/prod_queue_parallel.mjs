// 工业顺序队列回归检查，保留原文件名供现有入口调用。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js", "js/engine/rig-resonance.js",
  "js/core/save-envelope.js", "js/core/cloud-save-contract.js",
  "js/core/cloud-providers.js", "js/core/cloud-save-service.js", "js/core/persistence.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/ships.js", "js/data/recipes.js",
  "js/data/raids.js", "js/data/pirates.js", "js/data/equipment.js", "js/data/factions.js", "js/data/names.js",
  "js/data/tech.js", "js/engine/tech.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js", "js/engine/module-evolution.js",
  "js/engine/npc.js", "js/engine/booster.js", "js/engine/mastery.js",
  "js/engine/production.js", "js/engine/research-protocols.js", "js/engine/faction.js", "js/engine/combat.js", "js/engine/logistics.js",
  "js/narrative/events.js", "js/engine/settle.js",
  "js/lib/eveidle/host-stubs.js",
  "js/lib/eveidle/data/boosters.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const Prod = Engine.Production;

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; fails.push(name); console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
}

// 2026-12-06：槽位走 Base.queueCap = bodyLevelPlan(基线恒 2) + 已装同类舱段数−1。
//   extraSmelt=n 表示额外装 n 个精炼环（每多 1 个 +1 槽），用于复现「3 槽并发」场景。
function state0(bodyLevel, extraSmelt) {
  const st = Engine.State.defaultState(1234567890, Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  st.base.bodyLevel = bodyLevel == null ? 2 : bodyLevel;
  st.res.fe_ore = 5000; st.res.ni_ore = 5000; st.res.bo_ore = 5000; st.res.px_ore = 5000;
  st.base.industry.smeltQueue.length = 0;
  for (let i = 0; i < (extraSmelt || 0); i++) {
    st.base.modules.owned.push({ id: "module_smelt_probe_" + i, type: "smelt" });
    // 装到一个空闲非核心格（用 hull 的可用格，避开已占）
    const used = new Set(st.base.modules.installed.map(e => e.slotId));
    const free = Engine.Base.stateSlots(st).find(s => !s.core && !used.has(s.id));
    if (free) st.base.modules.installed.push({ slotId: free.id, moduleId: "module_smelt_probe_" + i });
  }
  return st;
}
const snap = (st, ks) => ks.reduce((o, k) => (o[k] = st.res[k] || 0, o), {});
const delta = (a, b, k) => (b[k] || 0) - (a[k] || 0);

const T0 = Date.now();
function setup() {
  const st = state0(2);
  const a = Prod.enqueue(st, "smelt", "smelt_fe_alloy", 2);
  const b = Prod.enqueue(st, "smelt", "smelt_ni_alloy", 100);
  if (!a.ok || !b.ok) throw new Error("入队失败 " + JSON.stringify([a, b]));
  for (const item of st.base.industry.smeltQueue) item.startedAt = T0;
  return st;
}
console.log("== 工业顺序队列检查 ==");
{
  const st = setup(), q = st.base.industry.smeltQueue;
  const before = snap(st, ["fe_alloy", "ni_alloy"]);
  Prod.processQueue(st, "smelt", T0 + q[0].dur * 1000 * 0.1, 1);
  ok("等待中的项目不推进", q.length === 2 && q[1].done === 0, q.map(x => x.done));
  Prod.processQueue(st, "smelt", T0 + 120000, 1);
  ok("队首完成后下一项接力", q.length === 1 && q[0].recipeId === "smelt_ni_alloy" && q[0].done > 0, q.map(x => [x.recipeId, x.done]));
  ok("两项均有产出", delta(before, st.res, "fe_alloy") > 0 && delta(before, st.res, "ni_alloy") > 0);
  Prod.processQueue(st, "smelt", T0 + 10000000, 1);
  ok("完成后释放全部排队位", q.length === 0, q.length);
}
{
  const st = setup(), before = st.res.ni_alloy || 0;
  st.res.fe_ore = 0;
  Prod.processQueue(st, "smelt", T0 + 120000, 1);
  ok("队首断料后下一项继续", (st.res.ni_alloy || 0) > before);
  ok("断料项释放位置", !st.base.industry.smeltQueue.some(x => x.recipeId === "smelt_fe_alloy"));
}
{
  const a = setup(), b = setup();
  Prod.processQueue(a, "smelt", T0 + 300000, 1);
  for (let t = 1; t <= 30; t++) Prod.processQueue(b, "smelt", T0 + t * 10000, 1);
  for (const key of ["fe_alloy", "ni_alloy"]) ok("分次与一次结算一致 " + key, Math.abs((a.res[key] || 0) - (b.res[key] || 0)) < 1e-8, [a.res[key], b.res[key]]);
  ok("剩余队列批次一致", JSON.stringify(a.base.industry.smeltQueue.map(x => [x.recipeId,x.done])) === JSON.stringify(b.base.industry.smeltQueue.map(x => [x.recipeId,x.done])));
}
// 队首尚未完成时，后续已扣料的任务必须保留，且起表时间不应被提前改写。
for (const [key, process] of [
  ["moduleQueue", Prod.processModuleQueue],
  ["enhanceQueue", Prod.processEnhanceQueue],
  ["equipEnhanceQueue", Prod.processEquipEnhanceQueue],
]) {
  const st = state0(2);
  const first = { dur: 1000000, startedAt: T0, repeat: 1, done: 0 };
  const second = { dur: 1000000, startedAt: T0 + 1, repeat: 1, done: 0 };
  const q = st.base.industry[key] = [first, second];
  process(st, T0 + 10);
  ok(key + " 保留后续排队项", q.length === 2 && q[0] === first && q[1] === second && second.startedAt === T0 + 1);
}
function stock(st, cost, count) {
  for (const [k, n] of Object.entries(cost)) st.res[k] = n * count;
}
{
  const st = state0(2), id = "rookie_corvette";
  const cost = Data.Ships.shipBuildCost(id);
  stock(st, cost, 3);
  const before = st.ships.length;
  const r = Prod.buildShip(st, id, 3);
  const q = st.base.industry.buildQueue;
  if (!r.ok) throw new Error("造船入队失败 " + JSON.stringify(r));
  q[0].startedAt = T0;
  Prod.processBuildQueue(st, T0 + 1000000000);
  ok("批量造船逐艘完成并扣料", st.ships.length === before + 3 && q.length === 0 && Object.keys(cost).every(k => st.res[k] === 0));
}
{
  const st = state0(2), id = "rookie_corvette";
  const cost = Data.Ships.shipBuildCost(id);
  stock(st, cost, 1);
  const before = st.ships.length;
  const r = Prod.buildShip(st, id, 3);
  if (!r.ok) throw new Error("造船入队失败 " + JSON.stringify(r));
  st.base.industry.buildQueue[0].startedAt = T0;
  Prod.processBuildQueue(st, T0 + 1000000000);
  ok("造船断料后停止", st.ships.length === before + 1 && st.base.industry.buildQueue.length === 0);
}
{
  const st = state0(2), id = "fe_rig_t1", cost = Data.Equipment.byId(id).cost;
  for (const [k, n] of Object.entries(cost)) {
    if (k.startsWith("art:")) {
      st.archaeology.artifacts[k.slice(4)] = n * 3;
    } else st.res[k] = n * 3;
  }
  const before = st.equipment[id] || 0;
  const r = Prod.buildEquipment(st, id, 3);
  if (!r.ok) throw new Error("装备入队失败 " + JSON.stringify(r));
  st.base.industry.equipQueue[0].startedAt = T0;
  Prod.processQueue(st, "equip", T0 + 1000000000, 1);
  ok("装备续批扣除考古材料", (st.equipment[id] || 0) === before + 3 && Object.entries(cost).every(([k]) => k.startsWith("art:") ? !(st.archaeology.artifacts[k.slice(4)] || 0) : st.res[k] === 0));
}
{
  const st = state0(2), id = "fe_rig_t1", cost = Data.Equipment.byId(id).cost;
  for (const [k, n] of Object.entries(cost)) {
    if (k.startsWith("art:")) st.archaeology.artifacts[k.slice(4)] = n * 3;
    else st.res[k] = n * 3;
  }
  const before = st.equipment[id] || 0;
  const r = Prod.buildEquipment(st, id, 3);
  if (!r.ok) throw new Error("装备入队失败");
  const item = st.base.industry.equipQueue[0];
  item.startedAt = T0;
  item.inEquip = { itemId: "test_input", quantity: 1 };
  st.equipment.test_input = 1;
  Prod.processQueue(st, "equip", T0 + 1000000000, 1);
  ok("前置装备不足时停止续批", (st.equipment[id] || 0) === before + 2 && !(st.equipment.test_input || 0) && st.base.industry.equipQueue.length === 0);
}
{
  const st = state0(2), rp = Engine.ResearchProtocols;
  st.tech.levels.intship = 1;
  st.protocols.intship = true;
  const ship = Data.Ships.shipById("rookie_corvette");
  for (const k of Object.keys(ship.cost)) st.res[k] = 0;
  for (const recipe of Data.Recipes.COMPONENT) for (const [k, n] of Object.entries(recipe.in)) st.res[k] = Math.max(st.res[k] || 0, n * 10);
  const start = rp.startIntship(st, "rookie_corvette", 1, T0);
  if (!start.ok) throw new Error("协议启动失败");
  rp.advanceIntship(st, T0);
  const q = st.base.industry.manufactureQueue;
  const first = q[0], count = q.length;
  rp.advanceIntship(st, T0 + 1);
  ok("自动造船等待已排部件且不重复扣料", count === 1 && q.length === 2 && q[0] === first && q[1].out !== first.out);
}
{
  const st = state0(2), id = "fe_rig_t1";
  st.equipment[id] = 1;
  for (const k of Object.keys(Data.Equipment.byId(id).cost)) {
    if (k.startsWith("art:")) delete st.archaeology.artifacts[k.slice(4)];
    else st.res[k] = 0;
  }
  const instances = Object.keys(st.equipInstances || {}).length;
  const r = Prod.enhanceEquipment(st, st.members[0].id, id, 1);
  ok("强化失败不移走库存装备", !r.ok && st.equipment[id] === 1 && Object.keys(st.equipInstances || {}).length === instances);
}
{
  const st = state0(2), m = st.members[0];
  st.ships.push({ id: "test_ship", shipId: "rookie_corvette" });
  m.shipUid = "test_ship";
  st.base.industry.enhanceQueue.push({ shipUid: "test_ship" });
  ok("同一舰船拒绝重复强化任务", !Prod.enhanceShip(st, m.id, 1).ok);
  const rp = Engine.ResearchProtocols, original = Prod.enhanceShip;
  st.tech.levels.autoenh = 1; st.protocols.autoenh = true;
  const calls = [];
  Prod.enhanceShip = (...args) => { calls.push(args); return { ok: true }; };
  try {
    const r = rp.runAutoEnhance(st, m.id, 4, T0);
    ok("自动强化使用单条连续任务", r.ok && r.attempts === 4 && calls.length === 1 && calls[0][2] === 4);
  } finally { Prod.enhanceShip = original; }
}
for (const mode of ["full", "short", "legacy"]) {
  const st = state0(2), cost = Data.Ships.moduleBuildCost("energy");
  stock(st, cost, mode === "short" ? 1 : 2);
  Engine.Base.setFuel(st, st.res.fuel);
  const before = Object.keys(st.res).reduce((o, k) => (o[k] = st.res[k], o), {});
  const r = Prod.enqueueModule(st, "energy", 2);
  if (!r.ok) throw new Error("舱段入队失败 " + JSON.stringify(r));
  const q = st.base.industry.moduleQueue;
  ok(mode + " 入队只扣首件", Object.keys(cost).every(k => st.res[k] === before[k] - cost[k]));
  if (mode === "legacy") {
    delete q[0].payPerBatch;
    Engine.Base.payBaseCost(st, cost); // 模拟旧档入队时已扣第二件
  }
  const restored = JSON.parse(JSON.stringify(st));
  restored.base.industry.moduleQueue[0].startedAt = T0;
  const log = Prod.processModuleQueue(restored, T0 + 1000000000);
  ok(mode + " 读档后产出与扣料正确", log.length === (mode === "short" ? 1 : 2)
    && restored.base.fuel === 0 && restored.base.industry.moduleQueue.length === 0 && Object.keys(cost).every(k => restored.res[k] === 0));
}
{
  const st = state0(0), B = Engine.Base, S = Data.Ships;
  ok("核心各级星币消耗", [0, 1, 2].every((lv, i) => S.upgradeCost(lv).credits === [200000, 1000000, 8000000][i]));
  const cost = S.upgradeCost(0);
  for (const [k, n] of Object.entries(cost)) st.res[k] = n;
  B.setFuel(st, cost.fuel - 1);
  const credits = st.res.credits;
  ok("核心升级燃料不足时不扣其他材料", !B.upgradeCore(st).ok && st.res.credits === credits && st.base.bodyLevel === 0);
  B.setFuel(st, cost.fuel);
  const r = B.upgradeCore(st);
  ok("核心升级扣除全部材料及权威燃料池", r.ok && st.base.bodyLevel === 1 && st.base.fuel === 0 && st.res.fuel === 0
    && Object.keys(cost).every(k => st.res[k] === 0));
  for (let lv = 1; lv < 3; lv++) {
    const c = S.upgradeCost(lv);
    for (const [k, n] of Object.entries(c)) st.res[k] = n;
    B.setFuel(st, c.fuel);
    ok("核心升至 Lv." + (lv + 2), B.upgradeCore(st).ok && st.base.bodyLevel === lv + 1);
  }
  ok("终级无额外费用", !S.upgradeCost(3) && !B.upgradeCore(st).ok);
  for (let lv = 0; lv < 3; lv++) {
    const c = S.upgradeCost(lv);
    ok("核心升级材料已注册 Lv." + (lv + 2), Object.keys(c).every(k => !!Data.Resources.ALL[k]));
    ok("核心升级包含组件和燃料 Lv." + (lv + 2), c.fuel > 0 && Object.keys(c).some(k =>
      Data.Recipes.COMPONENT.some(r => r.out === k)));
  }
}
{
  const st = state0(0), B = Engine.Base, S = Data.Ships;
  const hull = S.baseHullById("hull_bounty");
  st.factions = [{ id: hull.factionId, rep: hull.relationReq }];
  st.res.credits = hull.blueprintCost.credits;
  st.res.lp = hull.blueprintCost.lp;
  const bought = B.buyBlueprint(st, hull.id);
  const oldHull = st.base.hullId, slots = JSON.stringify(st.base.modules.installed);
  ok("可先购买高阶母舰", bought.ok && st.base.ownedHullBlueprints.includes(hull.id));
  ok("核心不足不能转移且原布局保留", !B.switchHull(st, hull.id).ok && st.base.hullId === oldHull && JSON.stringify(st.base.modules.installed) === slots);
  st.base.bodyLevel = hull.bodyLevelReq;
  ok("核心达标后可以转移", B.switchHull(st, hull.id).ok && st.base.hullId === hull.id);
}
{
  const st = state0(0), B = Engine.Base;
  st.base.modules.owned.push({ id: "test_t2", type: "energy", tier: 2, branch: "fusion" });
  const slot = B.stateSlots(st).find(s => !s.core && !B.moduleAt(st, s.id));
  ok("低核心不能装配高阶舱段", !!slot && !B.installModule(st, slot.id, "test_t2").ok);
  ok("低核心不能制造高阶舱段", !Prod.enqueueModule(st, "energy2_fusion", 1).ok);
  st.base.bodyLevel = 1;
  ok("核心达标可以装配高阶舱段", B.installModule(st, slot.id, "test_t2").ok);
  st.base.bodyLevel = 0;
  B.normalize(st);
  ok("旧档超阶舱段退回库存", st.base.modules.owned.some(m => m.id === "test_t2") && !st.base.modules.installed.some(x => x.moduleId === "test_t2"));
}
{
  const B = Engine.Base, S = Data.Ships;
  const st = state0(0);
  ok("一阶全套用电 160，初始供电 180", B.energyUsed(st) === 160 && B.energyBudget(st) === 180);
  ok("二阶全套用电 245", Object.keys(S.BASE_MODULES).reduce((sum,k)=>sum+S.moduleSpec(k+"2_ii").energy,0) === 245);
  for (let i=0;i<4;i++) {
    st.base.bodyLevel=i;
    ok("核心供电及耗油 Lv."+(i+1), B.energyBudget(st) === [180,210,240,260][i] && B.maintenance(st).hourly === 30+i*20);
  }
  const slots=B.stateSlots(st).filter(s=>!s.core&&!B.moduleAt(st,s.id));
  for (const [i,branch] of ["fusion","ii"].entries()) {
    st.base.modules.owned.push({id:branch,type:"energy",tier:2,branch});
    B.installModule(st,slots[i].id,branch);
  }
  ok("三台能源舱只叠一次供电加成", B.energyBudget(st)===580 && B.maintenance(st).hourly===115);
  B.uninstallModule(st,"3,1");
  ok("库存能源舱不耗油", B.energyBudget(st)===460 && B.maintenance(st).hourly===105);
  const a=state0(0); a.lastSeen=T0; B.setFuel(a,15);
  a.base.industry.smeltQueue=[{recipeId:"smelt_fe_alloy",dur:10000,startedAt:T0,repeat:1,done:0}];
  Engine.Settle.settle(a,T0+3600000);
  ok("半小时有油、半小时断油，进度折合 2340 秒", a.base.fuel===0 && a.res.fuel===0 && a.base.industry.smeltQueue[0].startedAt===T0+1260000);
  const b=state0(0); b.lastSeen=T0; B.setFuel(b,0); b.res.crude_fullerene=6;
  Prod.enqueueFuel(b,"fuel_t1",2); b.base.industry.equipQueue[0].startedAt=T0;
  const c=JSON.parse(JSON.stringify(b));
  Engine.Settle.settle(b,T0+120000);
  for(let i=1;i<=120;i++) Engine.Settle.settle(c,T0+i*1000);
  ok("断油自产恢复，在线离线相符", b.base.fuel>199 && b.base.fuel<200 && Math.abs(c.base.fuel-b.base.fuel)<0.001 && b.base.fuel===b.res.fuel, [b.base.fuel,c.base.fuel]);
}
// 两座已安装精炼环可同时运行不同配方，额外排队位等待空闲环。
{
  const st = state0(2, 1);
  const q = st.base.industry.smeltQueue;
  for (const k of ["fe_alloy", "ni_alloy", "mx_alloy"]) st.res[k] = 0;
  ok("已安装两座精炼环", Engine.Base.installedTypeCount(st, "smelt") === 2);
  for (const id of ["smelt_fe_alloy", "smelt_ni_alloy", "smelt_mx_alloy"]) {
    st.res.mx_ore = 100;
    const r = Prod.enqueue(st, "smelt", id, 10);
    if (!r.ok) throw new Error("精炼入队失败 " + JSON.stringify(r));
  }
  q.forEach(it => { it.startedAt = T0; });
  ok("两项运行、一项等待", q[0].smeltActive && q[1].smeltActive && !q[2].smeltActive);
  const split = JSON.parse(JSON.stringify(st));
  Prod.processQueue(st, "smelt", T0 + 30000, 1);
  ok("不同配方同时产出", st.res.fe_alloy > 0 && st.res.ni_alloy > 0 && !(st.res.mx_alloy > 0));
  const canceled = JSON.parse(JSON.stringify(split));
  Prod.cancelSmelt(canceled, 0, T0 + 5000);
  const cq = canceled.base.industry.smeltQueue;
  ok("取消后另一环保留进度，等待项从取消时刻启动", cq[0].smeltActive && cq[0].startedAt === T0
    && cq[1].smeltActive && cq[1].startedAt === T0 + 5000);
  for (let t = 1; t <= 30; t++) Prod.processQueue(split, "smelt", T0 + t * 1000, 1);
  ok("双环分次与一次结算一致", ["fe_alloy", "ni_alloy", "mx_alloy"].every(k =>
    Math.abs((st.res[k] || 0) - (split.res[k] || 0)) < 1e-8));
  ok("双环剩余进度一致", JSON.stringify(q.map(x => [x.recipeId, x.done, x.smeltActive])) ===
    JSON.stringify(split.base.industry.smeltQueue.map(x => [x.recipeId, x.done, x.smeltActive])));
}
{
  const st = state0(2, 1);
  st.lastSeen = T0;
  Engine.Base.setFuel(st, 0);
  for (const id of ["smelt_fe_alloy", "smelt_ni_alloy"]) {
    const r = Prod.enqueue(st, "smelt", id, 100);
    if (!r.ok) throw new Error("精炼入队失败");
  }
  st.base.industry.smeltQueue.forEach(it => { it.startedAt = T0; });
  Prod.processWithFuel(st, T0 + 5000, 5);
  ok("断油时两环均减速", st.base.industry.smeltQueue.every(it => it.startedAt === T0 + 3500));
  ok("两环进度均可查询", Prod.queueStatus(st, "smelt", T0 + 6000).every(it => it.progress > 0));
  ok("造船进度查询正常", Array.isArray(Prod.buildStatus(st, T0)));
}
{
  const st = state0(2, 1);
  st.res.ni_alloy = 0;
  st.base.industry.smeltQueue = [
    { recipeId: "smelt_fe_alloy", out: "fe_alloy", qty: 1, in: { fe_ore: 1 }, dur: 10, startedAt: T0, repeat: 1, done: 0 },
    { recipeId: "smelt_ni_alloy", out: "ni_alloy", qty: 1, in: { ni_ore: 1 }, dur: 20, startedAt: T0, repeat: 10, done: 0 },
  ];
  Prod.processQueue(st, "smelt", T0 + 30000, 1);
  const q = st.base.industry.smeltQueue;
  ok("旧档等待项从空闲时刻启动", q.length === 1 && q[0].smeltActive && q[0].done === 0
    && q[0].startedAt > T0 && !(st.res.ni_alloy > 0));
}

for (const type of ["smelt","manufacture","equip","invent","booster"]) {
  const st=state0(3), m=st.base.modules, B=Engine.Base;
  const slots=()=>m.installed.filter(e=>B.moduleAt(st,e.slotId)?.type===type);
  while (slots().length<2) {
    const free=B.stateSlots(st).find(x=>!x.core&&!B.moduleAt(st,x.id));
    const id=type+"_test_"+slots().length;
    m.owned.push({id,type}); m.installed.push({slotId:free.id,moduleId:id});
  }
  const [a,b]=slots(), q=st.base.industry[type+"Queue"];
  const item=e=>({unitId:e.moduleId,startedAt:T0,dur:10,done:0,repeat:10,in:{},out:"fe_alloy",qty:1});
  q.push(item(a),item(a),item(b));
  Prod.processQueue(st,type,T0+20000,1);
  ok(type+" 两舱并行，同舱依次生产",q[0].done>0 && q[1].done===0 && q[2].done>0);
  ok(type+" 分舱计数",Prod.unitStats(st,type,a.slotId).used===2 && Prod.unitStats(st,type,b.slotId).used===1);
  ok(type+" 禁止跨舱取消",!Prod.cancelJob(st,type,2,T0+21000,a.slotId));
  const start=q[2].startedAt;
  Prod.cancelJob(st,type,0,T0+21000,a.slotId);
  ok(type+" 取消只推进本舱",q[0].startedAt===T0+21000 && q[1].startedAt===start);
}
{
  const st=state0(2,1), B=Engine.Base;
  const [a,b]=st.base.modules.installed.filter(e=>B.moduleAt(st,e.slotId)?.type==="smelt");
  const add=e=>Prod.enqueue(st,"smelt","smelt_fe_alloy",10,e.slotId).ok;
  ok("指定精炼环排满不占另一环",add(b)&&add(b)&&!add(b)&&add(a));
  const q=st.base.industry.smeltQueue;
  ok("订单绑定所选实例",q[0].unitId===b.moduleId&&q[1].unitId===b.moduleId&&q[2].unitId===a.moduleId);
}
for (const mixed of [false,true]) {
  const st=state0(2), m=st.members[0], id="integrated_hull";
  const slotId=st.base.modules.installed.find(e=>Engine.Base.moduleAt(st,e.slotId)?.type==="smelt").slotId;
  const assign=()=>Engine.Dispatch.assign(st,m.id,"station",{slotId});
  const q=st.base.industry.smeltQueue, tick=ms=>Prod.processQueue(st,"smelt",T0+ms,1);
  st.res[id]=12;
  const add=()=>Prod.enqueueRecovery(st,slotId,id,3).ok;
  ok("精炼环入队",assign().ok && add() && (mixed ? Prod.enqueue(st,"smelt","smelt_fe_alloy",10,slotId).ok : add()));
  for (const it of q) it.startedAt=T0;
  tick(1000);
  Engine.Dispatch.recall(st,m.id);
  tick(2000); tick(3600000);
  ok("撤岗保留拆解和排队订单",q.length===2 && q[0].pausedAt-q[0].startedAt===1000 && st.res[id]===12);
  assign(); tick(3601000);
  ok("重新驻舱保留进度且不补产",q.length===2 && T0+3601000-q[0].startedAt===1000 && st.res[id]===12);
  tick(4601000);
  ok("拆解恢复并接续后单",q.length===0 && st.res[id]===(mixed?9:6));
}
{
  const st=setup(), m=st.members[0], q=st.base.industry.smeltQueue;
  const slotId=st.base.modules.installed.find(e=>e.moduleId===q[0].unitId).slotId;
  Engine.Dispatch.assign(st,m.id,"station",{slotId});
  Engine.Dispatch.recall(st,m.id);
  Prod.processQueue(st,"smelt",T0+1000,1);
  ok("普通冶炼撤岗不清队",q.length===2 && q[0].pausedAt==null);
  Prod.processQueue(st,"smelt",T0+300000,1);
  ok("普通冶炼无人时仍接续生产",q.length===1 && q[0].done>0);
}
console.log("\n结果：" + pass + " PASS / " + fail + " FAIL");
if (fail) process.exit(1);
