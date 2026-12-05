// 探针：三个研究协议（2026-11-30）——intship / autoenh / autorepair
// 覆盖：3 节点数据完整性 / 双门槛 / 缺件计算 / 作业推进 / 野外维修 / 存档幂等。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js",
  "js/core/save-envelope.js", "js/core/cloud-save-contract.js", "js/core/cloud-providers.js",
  "js/core/cloud-save-service.js", "js/core/persistence.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/planets.js", "js/data/ships.js", "js/data/recipes.js",
  "js/data/raids.js", "js/data/pirates.js", "js/data/equipment.js", "js/data/factions.js", "js/data/names.js",
  "js/data/tech.js", "js/engine/tech.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js",
  "js/engine/npc.js", "js/engine/booster.js", "js/engine/mastery.js",
  "js/engine/production.js", "js/engine/faction.js", "js/engine/combat.js", "js/engine/logistics.js",
  "js/narrative/events.js", "js/engine/settle.js", "js/engine/sites.js",
  "js/data/archaeology.js", "js/data/archaeology-content.js", "js/engine/archaeology.js",
  "js/engine/research-protocols.js",
  "js/lib/eveidle/host-stubs.js", "js/lib/eveidle/data/boosters.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const Tech = Engine.Tech, RP = Engine.ResearchProtocols, Prod = Engine.Production;

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; fails.push(name); console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
}
function state0() {
  const st = Engine.State.defaultState(Date.now(), Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  return st;
}
function unlock(st, id) { st.tech.levels[id] = 1; st.protocols[id] = true; }

console.log("== 三个研究协议探针 ==");

// ---------- ① 数据完整性 ----------
console.log("[① 三节点数据完整性]");
const PROTO = {
  intship:    { sec: 5493.85, req: ["prod_all", "mining_all", "smelt_1", "manu_1"] },
  autoenh:    { sec: 5493.85, req: ["prod_all", "mining_all", "smelt_1", "manu_1"] },
  autorepair: { sec: 5493.85, req: ["backlash", "battlefield_repair", "combat_theory"] },
};
for (const id of Object.keys(PROTO)) {
  const n = Data.Tech.byId(id);
  ok(id + " 节点存在且单级", !!n && n.maxLevel === 1);
  // 2026-12-05：时长由 Tech.TIME_MODEL 公式生成，5493.85 是保留两位小数的展示值，
  //   真值 5493.853327681221，改为容差比较（语义仍是「1 代 protocol rank 2.5」）。
  ok(id + " 时长 ≈ 5493.85（1 代 protocol rank 2.5）",
    !!n && n.secByLevel && Math.abs(n.secByLevel[0] - PROTO[id].sec) < 0.01,
    n && n.secByLevel && n.secByLevel[0]);
  ok(id + " bonus 为空（解锁型）", !!n && n.bonus && Object.keys(n.bonus).length === 0);
  ok(id + " 前置齐全", !!n && PROTO[id].req.every(r => (n.requires || []).some(x => x.id === r)));
}

// ---------- ② 双门槛 ----------
console.log("[② 解锁 + 开关双门槛]");
{
  const st = state0();
  ok("未研究：三协议均 isEnabled=false", !RP.isEnabled(st, "intship") && !RP.isEnabled(st, "autoenh") && !RP.isEnabled(st, "autorepair"));
  st.tech.levels.intship = 1;
  ok("研究但未开开关：仍 false", !RP.isEnabled(st, "intship"));
  st.protocols.intship = true;
  ok("研究 + 开关同时满足：true", RP.isEnabled(st, "intship"));
  st.tech.levels.intship = 0;
  ok("关掉研究但留开关：回落 false（fail closed）", !RP.isEnabled(st, "intship"));
}

// ---------- ③ intship 缺件计算 ----------
console.log("[③ 一体化造船：缺件计算]");
{
  const st = state0();
  unlock(st, "intship");
  const ship = Data.Ships.shipById("rookie_corvette"); // cost: hull1/core1/func1
  for (const k of Object.keys(ship.cost)) st.res[k] = 0;
  const p0 = RP.planIntship(st, "rookie_corvette", 1);
  ok("库存 0：三种部件各缺 1", !!p0 && Object.keys(p0.componentPlan).length === 3
    && Object.keys(ship.cost).every(k => p0.componentPlan[k] === ship.cost[k]), p0 && p0.componentPlan);
  st.res.integrated_hull = 1;
  const p1 = RP.planIntship(st, "rookie_corvette", 1);
  ok("已有 1 舰体：舰体不再缺、其余仍缺", p1 && !p1.componentPlan.integrated_hull && p1.componentPlan.power_core === 1);
  const p2 = RP.planIntship(st, "rookie_corvette", 3);
  ok("造 3 艘：舰体缺 3−1=2", p2 && p2.componentPlan.integrated_hull === 2);
  ok("数量非法（0 / 小数 / 超上限）返回 null", !RP.planIntship(st, "rookie_corvette", 0)
    && !RP.planIntship(st, "rookie_corvette", 1.5) && !RP.planIntship(st, "rookie_corvette", 999));
}

// ---------- ④ intship 作业推进（齐件→总装） ----------
console.log("[④ 一体化造船：作业推进]");
{
  const st = state0();
  unlock(st, "intship");
  const ship = Data.Ships.shipById("rookie_corvette");
  for (const k of Object.keys(ship.cost)) st.res[k] = ship.cost[k] * 2; // 部件直接给齐
  const before = (st.ships || []).length;
  const s = RP.startIntship(st, "rookie_corvette", 2, Date.now());
  ok("开工作业成功且 phase=assembly（无缺件）", s.ok && s.job.phase === "assembly", s);
  const log = RP.advanceIntship(st, Date.now());
  ok("推进：触发总装且作业完成", log.some(a => a.action === "assembly") && !st.protocols.intshipJob.active, log);
  // buildShip 是「一条队列项 + repeat=N」语义（production.js:455），不是入队 N 条。
  const queuedRepeat = (st.base.industry.buildQueue || [])
    .filter(q => q.shipId === "rookie_corvette")
    .reduce((sum, q) => sum + (q.repeat || 1), 0);
  ok("舰船入队（队列 repeat 合计 2）", queuedRepeat === 2, queuedRepeat);
  const s2 = RP.startIntship(st, "rookie_corvette", 1, Date.now());
  ok("作业完成后可再次开工", s2.ok, s2);
  const dup = RP.startIntship(st, "rookie_corvette", 1, Date.now());
  ok("已有进行中作业时拒绝重复开工", dup.ok === false && /已有/.test(dup.err || ""), dup);
  RP.cancelIntship(st);
  ok("取消作业清空 intshipJob", st.protocols.intshipJob === null);
}

// ---------- ⑤ autoenh 一键强化 ----------
console.log("[⑤ 自动强化协议]");
{
  const st = state0();
  const mid = (st.members[0] || {}).id;
  ok("未解锁：runAutoEnhance 拒绝", !RP.runAutoEnhance(st, mid, 1, Date.now()).ok);
  unlock(st, "autoenh");
  st.protocols.autoenhCfg = { memberId: mid, maxAttempts: 0 };
  ok("解锁但无材料：返回 attempts=0 而非抛异常", (() => {
    const r = RP.runAutoEnhance(st, mid, 1, Date.now());
    return r.ok === false && r.attempts === 0;
  })());
}

// ---------- ⑥ autorepair 野外维修 ----------
console.log("[⑥ 野外自动维修协议]");
{
  const st = state0();
  const m = st.members[0];
  ok("未解锁：applyFieldRepair 不改血", (() => {
    m.hp.armor = 0;
    const r = RP.applyFieldRepair(st, m);
    return !r.changed && m.hp.armor === 0;
  })());
  unlock(st, "autorepair");
  m.fitted = { high: [], mid: [], low: ["t1_armor_repairer"], rig: [] };
  const reps = RP.installedRepairers(st, m);
  ok("读到舰上装甲维修器（amount 20）", reps.length === 1 && reps[0].target === "armor" && reps[0].amount === 20, reps);
  const maxHp = Data.Ships.maxHpOf(m, st);
  m.hp.armor = Math.max(0, maxHp.armor - 100);
  const before = m.hp.armor;
  const r = RP.applyFieldRepair(st, m);
  ok("反噬后回血：装甲上升且不超上限", r.changed && m.hp.armor > before && m.hp.armor <= maxHp.armor, { before, after: m.hp.armor, max: maxHp.armor });
  m.hp.armor = maxHp.armor;
  ok("满血层跳过（changed=false）", !RP.applyFieldRepair(st, m).changed);
}

// ---------- ⑦ 存档幂等 ----------
console.log("[⑦ 协议状态存档幂等]");
{
  const st = state0();
  delete st.protocols;
  const clean = Core.normalize ? Core.normalize(st) : st;
  ok("旧档无 protocols → 幂等补三开关全关 + 子对象", clean.protocols
    && clean.protocols.intship === false && clean.protocols.autoenh === false && clean.protocols.autorepair === false
    && clean.protocols.intshipJob === null && clean.protocols.autoenhCfg);
  st.protocols = { intship: 1, autorepair: "yes", intshipJob: "bad", autoenhCfg: { maxAttempts: -5 } };
  const clean2 = Core.normalize ? Core.normalize(st) : st;
  ok("脏档清洗：开关强制布尔、job 非法归 null、次数非负整数",
    clean2.protocols.intship === true && clean2.protocols.autorepair === true
    && clean2.protocols.intshipJob === null && clean2.protocols.autoenhCfg.maxAttempts === 0, clean2.protocols);
}

console.log("== 汇总 ==");
console.log("PASS " + pass + " / FAIL " + fail);
if (fail) { console.log("失败项：\n - " + fails.join("\n - ")); process.exitCode = 1; }
