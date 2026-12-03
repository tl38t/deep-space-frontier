// 临时核验（2026-12-03）：精炼停摆 smeltSpeed 的时间窗扣减 + 炉温失控/炉渣堆积 奖罚接线。
// 覆盖：
//   1) 无 debuff / 停摆 900s / 减速 0.8 三组产出批次数对比（停摆窗口必须零产出且不补产）
//   2) 两条事件的选项 payload（停摆参数、成功=无事发生仍带 title/lines、1000 精炼经验）
//   3) settle.addDebuff 是否写 from 字段（停摆窗口起点，没有就无法做时间窗计算）
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);

const CoreMod = require("../js/core/rng.js");
const ResourcesMod = require("../js/data/resources.js");   // 模块本体即 Data.Resources（含 ALL / meta）

const T0 = 1_000_000;            // 统一基准时刻（ms）
let SKILL_LV = 80;               // chanceFrom skillLevel：80/80 = 必成功
let FAILS = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS  " : "FAIL  ") + msg); if (!cond) FAILS++; };
const eq = (a, b, msg) => ok(a === b, msg + "  [实际 " + a + " / 期望 " + b + "]");

// ---- 最小 Base：stationWorker 决定 debuff 挂在谁头上，stationSpeedMult 固定 1（不吃驻舱技能） ----
const mockBase = {
  stationWorker: (state, qt) => (qt === "smelt" ? { member: { id: "m1" }, skill: "refine" } : null),
  stationSpeedMult: () => 1,
  powerMult: () => 1,
};
// ---- 最小 Settle：事件层要 addDebuff / skillLvOf / 经验乘区；批次层要 grantBatchXp ----
const mockSettle = {
  skillLvOf: () => SKILL_LV,
  grantMiningYield: () => 0,
  addDebuff: (s, m, k, mult, dur) => {
    const now = Date.now();
    s.debuffs.push({ kind: k, memberId: m.id, mult: mult, from: now, until: now + dur * 1000 });
  },
  passionMult: () => 1,
  xpMultOf: () => 1,
  grantBatchXp: () => {},
  recipeBatchXp: () => 10,
};

global.window = { NSK: { Core: CoreMod, Data: { Resources: ResourcesMod }, Engine: { Base: mockBase, Settle: mockSettle } } };

const Prod = require("../js/engine/production.js");
const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);

// ============================================================
// 一、停摆窗口的产出对照（smelt_fe_alloy：dur=10s、1 批次 = 1 钛材）
// ============================================================
function mkState() {
  return {
    res: { fe_ore: 0, fe_alloy: 0 },
    debuffs: [],
    base: { industry: { smeltQueue: [{
      recipeId: "smelt_fe_alloy", in: { fe_ore: 0 }, out: "fe_alloy", qty: 1,
      dur: 10, repeat: 1000, done: 0, startedAt: T0,
    }] } },
    members: [{ id: "m1" }],
    rngSeed: 1,
  };
}
const batches = (s) => s.res.fe_alloy;

// 对照：全程不停摆
let s = mkState();
Prod.processAll(s, T0 + 30_000);      // 30s → 3 批
const base30 = batches(s);
Prod.processAll(s, T0 + 330_000);     // 再 300s → +30 批
Prod.processAll(s, T0 + 1_030_000);   // 再 700s → +70 批
eq(base30, 3, "对照 30s 产 3 批");
eq(batches(s), 103, "对照到 T0+1030s 累计 103 批");

// 停摆 900s：T0+30s 起，到 T0+930s
s = mkState();
Prod.processAll(s, T0 + 30_000);
eq(batches(s), 3, "停摆组 停摆前产 3 批");
s.debuffs.push({ kind: "smeltSpeed", memberId: "m1", mult: 0, from: T0 + 30_000, until: T0 + 930_000 });
Prod.processAll(s, T0 + 330_000);     // 停摆中（已过 300s）
eq(batches(s), 3, "停摆中 300s 零产出（时钟冻结）");
Prod.processAll(s, T0 + 930_000);     // 停摆刚结束
eq(batches(s), 3, "停摆结束那一刻仍是 3 批（不补产）");
Prod.processAll(s, T0 + 1_030_000);   // 停摆后再跑 100s → +10 批
eq(batches(s), 13, "停摆后 100s 补 10 批（净损失正好 90 批 = 900s）");
eq(103 - batches(s), 90, "总损失 = 900s / 10s = 90 批");

// 减速 0.8：同样 300s 窗口只损失 20%
s = mkState();
Prod.processAll(s, T0 + 30_000);
s.debuffs.push({ kind: "smeltSpeed", memberId: "m1", mult: 0.8, from: T0 + 30_000, until: T0 + 330_000 });
Prod.processAll(s, T0 + 330_000);
eq(batches(s), 27, "减速 0.8 的 300s 窗口产 24 批（累计 27，损失 6 批 = 300×0.2/10）");

// 换人不受影响：debuff 挂 m2，当前驻舱是 m1
s = mkState();
Prod.processAll(s, T0 + 30_000);
s.debuffs.push({ kind: "smeltSpeed", memberId: "m2", mult: 0, from: T0 + 30_000, until: T0 + 930_000 });
Prod.processAll(s, T0 + 330_000);
eq(batches(s), 33, "停摆挂别人头上 → 本队列照跑（33 批）");

// 非 smelt 队列不受影响
s = mkState();
s.base.industry.manufactureQueue = [];
eq(Prod.penaltySecOf(s, "manufacture", { startedAt: T0 }, T0 + 600_000), 0, "penaltySecOf 对非 smelt 队列恒返回 0");

// ============================================================
// 二、两条事件的选项接线
// ============================================================
function mkEvState(trait) {
  return {
    res: { credits: 20000 }, debuffs: [], reports: [],
    members: [{ id: "m1", skills: {}, trait: trait ? { id: trait } : null }],
  };
}
const evOven = N.findById("ref_furnace_overheat");
const evSlag = N.findById("ref_slag_blockage");
ok(!!evOven && !!evSlag, "两条事件已注册（ref_furnace_overheat / ref_slag_blockage）");
ok(!evOven.tier && !evSlag.tier, "两条都未标 tier（refine 池禁分档）");
eq(evOven.options.length, 3, "炉温失控 3 个选项");
eq(evSlag.options.length, 3, "炉渣堆积 3 个选项");

// 炉温失控：紧急停炉 = 停摆 900s
let st = mkEvState();
let r = N.resolveOption(st, evOven, 0, "m1", () => 0.5, {});
const d0 = st.debuffs[0];
ok(d0 && d0.kind === "smeltSpeed" && d0.mult === 0 && (d0.until - d0.from) === 900_000,
  "紧急停炉 → debuff smeltSpeed mult:0 且窗口 900s  [" + JSON.stringify(d0 && { kind: d0.kind, mult: d0.mult, sec: (d0.until - d0.from) / 1000 }) + "]");
ok(!(st.res.fe_alloy > 0) && st.res.credits === 20000, "紧急停炉不再扣库存/扣星币");

// 炉温失控：强行调整成功 = 无事发生（无 debuff、无资源变动，但必须有 title/lines）
st = mkEvState();
r = N.resolveOption(st, evOven, 1, "m1", () => 0.0, {});
ok(r.success === true, "强行调整 roll=0 → 成功");
eq(st.debuffs.length, 0, "成功分支不加 debuff");
eq(st.res.credits, 20000, "成功分支不加/扣星币");
ok(!st.res.fe_alloy, "成功分支不给实物");
const rep = st.reports[0];
ok(rep && rep.lines.length === 2 && rep.lines[1].indexOf("没有中断") >= 0, "成功分支日报写了自己的 lines（不是事件正文）  [" + (rep && rep.lines[1]) + "]");

// 炉温失控：强行调整失败 = 停摆 1800s
SKILL_LV = 16;   // chance = 16/80 = 0.2
st = mkEvState();
r = N.resolveOption(st, evOven, 1, "m1", () => 0.95, {});
ok(r.success === false, "低技能 roll=0.95 → 失败");
const d1 = st.debuffs[0];
ok(d1 && d1.mult === 0 && (d1.until - d1.from) === 1_800_000, "失败 → 停摆 1800s");
SKILL_LV = 80;

// 炉温失控：手动修复（forge_master）= 无事发生
st = mkEvState();
r = N.resolveOption(st, evOven, 2, "m1", () => 0.5, {});
ok(!r.ok && /forge_master|宗师/.test(r.err || ""), "无词条时手动修复被门槛拦住  [" + r.err + "]");
st = mkEvState("forge_master");
r = N.resolveOption(st, evOven, 2, "m1", () => 0.5, {});
ok(r.ok, "有 forge_master → 可选");
eq(st.debuffs.length, 0, "宗师手动修复不加 debuff");
eq(st.res.credits, 20000, "宗师手动修复不扣星币");

// 炉渣堆积：停炉清理 = 停摆 900s
st = mkEvState();
r = N.resolveOption(st, evSlag, 0, "m1", () => 0.5, {});
const d2 = st.debuffs[0];
ok(d2 && d2.kind === "smeltSpeed" && d2.mult === 0 && (d2.until - d2.from) === 900_000, "停炉清理 → 停摆 900s");

// 炉渣堆积：分析运行记录（fast_learner）= 无事发生 + 1000 精炼经验
st = mkEvState("fast_learner");
r = N.resolveOption(st, evSlag, 2, "m1", () => 0.5, {});
ok(r.ok, "有 fast_learner → 可选分析运行记录");
eq(st.debuffs.length, 0, "分析运行记录不加 debuff");
eq(st.members[0].skills.refine || 0, 1000, "分析运行记录给 1000 精炼经验");
eq(st.res.credits, 20000, "分析运行记录不扣星币");

// ============================================================
// 三、addDebuff 必须写 from（时间窗起点）
// ============================================================
const settleSrc = fs.readFileSync(new URL("../js/engine/settle.js", import.meta.url), "utf8");
ok(/from:\s*now/.test(settleSrc), "settle.addDebuff 写入 from 字段");
ok(/penaltySecOf/.test(fs.readFileSync(new URL("../js/engine/production.js", import.meta.url), "utf8")),
  "production.js 暴露 penaltySecOf");
const appSrc = fs.readFileSync(new URL("../js/ui/app.js", import.meta.url), "utf8");
ok(/cmd === "evopt"[\s\S]{0,900}Persistence\.save/.test(appSrc), "evopt 分支结算后立即落档");

console.log("\n" + (FAILS ? "❌ " + FAILS + " 项失败" : "✅ 全部通过"));
process.exit(FAILS ? 1 : 0);
