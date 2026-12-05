// 临时核验（2026-12-03）：ref_furnace_bet「炉前赌局」接线。
// 覆盖：
//   1) 事件在 refine 池、weight=5、不带 tier、两选项
//   2) 赌注没有写在选项顶层（顶层 deltas 会被 chance 分支丢弃 —— 这是本事件最初的写法错误）
//   3) 押注成功 = 净 +4000（赢回 5000 − 押注 1000）；失败 = −1000
//   4) 星币门槛：不足 1000 时 checkRequire 拒绝，且提示走中文名「星币」而不是内部键 credits
//   5) 成功率随精炼等级线性上升（lv/80）
//   6) 词条分支给 5000 精炼经验，且不污染 state.res（skillKey/skill 不进资源表）
//   7) refine 池能抽到这条
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const CoreMod = require("../js/core/rng.js");
const ResourcesMod = require("../js/data/resources.js");

let FAILS = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS  " : "FAIL  ") + msg); if (!cond) FAILS++; };

let SKILL_LV = 80;   // 可控：chanceOf 用 skillLvOf(state, member, "refine") / 80
const mockSettle = {
  skillLvOf: () => SKILL_LV,
  grantMiningYield: () => 0,
  addDebuff: () => {},
  passionMult: () => 1,
  xpMultOf: () => 1,
  scheduleEvent: () => {},
};
const mockBase = { stationWorker: () => null, stationSpeedMult: () => 1, powerMult: () => 1 };

global.window = { NSK: { Core: CoreMod, Data: { Resources: ResourcesMod }, Engine: { Base: mockBase, Settle: mockSettle } } };

const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);

function mkState(credits) {
  return {
    res: credits == null ? {} : { credits: credits },
    debuffs: [],
    reports: [],
    members: [{ id: "m1", name: "测试矿工", gender: "male", skills: {}, hp: { shield: 10, armor: 10, structure: 10 } }],
    factions: [],
    ships: [],
    nodes: [],
    base: {},
    tech: {},
  };
}
const creditsOf = st => Number((st.res || {}).credits || 0);

// ============================================================
// 一、事件骨架
// ============================================================
const ev = N.findById("ref_furnace_bet");
ok(!!ev, "事件 ref_furnace_bet 已注册");
if (ev) {
  ok(ev.activity === "refine", "activity = refine（驻舱精炼池）");
  ok(ev.weight === 5, "weight = 5");
  ok(ev.tier == null, "不带 tier（refine 池必须保持权重模式）");
  ok(ev.options.length === 2, "两个选项");

  const bet = ev.options[0];
  const xp = ev.options[1];

  // 关键回归：赌注不能写在选项顶层
  ok(bet.deltas == null, "押注选项顶层没有 deltas（顶层字段会被 chance 分支丢弃）");
  ok(!!bet.success && !!bet.fail, "押注选项有 success / fail 两分支");
  ok(bet.success.deltas && bet.success.deltas.credits === 4000,
    "成功分支 = 净 +4000  [实际 " + JSON.stringify(bet.success.deltas) + "]");
  ok(bet.fail.deltas && bet.fail.deltas.credits === -1000,
    "失败分支 = −1000  [实际 " + JSON.stringify(bet.fail.deltas) + "]");
  ok(bet.chanceFrom === "skillLevel" && bet.skill === "refine" && bet.chanceCap === 80,
    "成功率 = 精炼等级 / 80");
  ok(bet.require && bet.require.res && bet.require.res.k === "credits" && bet.require.res.qty === 1000,
    "押注带 1000 星币门槛");

  ok(xp.require && xp.require.trait === "fast_learner", "词条选项需要 fast_learner");
  ok(xp.skillKey === "refine" && xp.skill === 5000,
    "词条选项 = refine 5000 点  [实际 " + xp.skillKey + " / " + xp.skill + "]");
  ok(xp.deltas == null, "词条选项没有把 skillKey/skill 塞进 deltas");
  ok(String((xp.lines || []).join("")).indexOf("5000") >= 0, "词条选项文案写明 5000 点经验");
}

// ============================================================
// 二、押注成功：净 +4000
// ============================================================
SKILL_LV = 80;                       // chance = 1
const stWin = mkState(5000);
const rWin = N.resolveOption(stWin, ev, 0, "m1", () => 0.99, null);   // 骰子再差也必中
ok(rWin.ok && rWin.success === true, "lv80 时押注判定为成功");
ok(creditsOf(stWin) === 9000, "5000 起押注成功 → 9000（净 +4000）  [实际 " + creditsOf(stWin) + "]");
const txtWin = (rWin.lines || []).join("");
ok(txtWin.indexOf("净赚 4000") >= 0, "成功文案写明「净赚 4000 星币」");
ok(txtWin.indexOf("赢回 5000") >= 0, "成功文案写明「赢回 5000」");

// ============================================================
// 三、押注失败：−1000
// ============================================================
SKILL_LV = 40;                       // chance = 0.5
const stLose = mkState(5000);
const rLose = N.resolveOption(stLose, ev, 0, "m1", () => 0.99, null);  // 必定判失败
ok(rLose.ok && rLose.success === false, "lv40 + 骰 0.99 时判定为失败");
ok(creditsOf(stLose) === 4000, "5000 起押注失败 → 4000（−1000）  [实际 " + creditsOf(stLose) + "]");
const txtLose = (rLose.lines || []).join("");
ok(txtLose.indexOf("损失 1000") >= 0, "失败文案写明「损失 1000 星币」");

// ============================================================
// 四、成功率随等级上升（lv/80，封顶 1）
// ============================================================
const chOf = lv => { SKILL_LV = lv; return N.chanceOf(ev.options[0], mkState(5000), { id: "m1" }); };
const c20 = chOf(20), c40 = chOf(40), c80 = chOf(80), c120 = chOf(120);
ok(Math.abs(c20 - 0.25) < 1e-6, "lv20 → 25%  [实际 " + (c20 * 100).toFixed(1) + "%]");
ok(Math.abs(c40 - 0.5) < 1e-6, "lv40 → 50%  [实际 " + (c40 * 100).toFixed(1) + "%]");
ok(Math.abs(c80 - 1) < 1e-6, "lv80 → 100%  [实际 " + (c80 * 100).toFixed(1) + "%]");
ok(Math.abs(c120 - 1) < 1e-6, "lv120 → 仍封顶 100%  [实际 " + (c120 * 100).toFixed(1) + "%]");
SKILL_LV = 80;

// ============================================================
// 五、星币门槛：不足 1000 时拒绝，提示走中文名
// ============================================================
const rqPoor = N.checkRequire(mkState(300), { id: "m1" }, ev.options[0].require);
ok(!rqPoor.ok, "300 星币时押注门槛不通过");
ok(rqPoor.err.indexOf("星币") >= 0, "门槛提示用中文名「星币」  [err=" + rqPoor.err + "]");
ok(rqPoor.err.indexOf("credits") < 0, "门槛提示不再暴露内部键 credits");
const rqOk = N.checkRequire(mkState(1000), { id: "m1" }, ev.options[0].require);
ok(rqOk.ok, "1000 星币刚好可以押注");
// 门槛没过时 resolveOption 必须直接拒绝、不产生任何变动
const stBlocked = mkState(300);
const rBlocked = N.resolveOption(stBlocked, ev, 0, "m1", () => 0.0, null);
ok(!rBlocked.ok, "门槛未过时 resolveOption 拒绝结算");
ok(creditsOf(stBlocked) === 300, "被拒后星币保持不变  [实际 " + creditsOf(stBlocked) + "]");

// ============================================================
// 六、词条分支：5000 经验，且不污染资源表
// ============================================================
const stXp = mkState(0);
stXp.members[0].trait = { id: "fast_learner" };
const rXp = N.resolveOption(stXp, ev, 1, "m1", () => 0.5, null);
ok(rXp.ok, "词条分支结算成功");
const xpGot = Number((stXp.members[0].skills || {}).refine) || 0;
ok(xpGot === 5000, "refine 经验精确 +5000  [实际 " + xpGot + "]");
ok(stXp.res.skillKey === undefined, "state.res 里没有 skillKey 垃圾键");
ok(stXp.res.skill === undefined, "state.res 里没有 skill 垃圾键");
// 实现会给 credits 写 0 占位（键在、数值没变）；旧断言把「有 0 键」当污染会误报。
const dirtyRes = Object.entries(stXp.res).filter(([, v]) => Number(v) !== 0);
ok(dirtyRes.length === 0, "词条分支不动任何资源数值  [" + JSON.stringify(dirtyRes) + "]");
const txtXp = (rXp.lines || []).join("");
ok(txtXp.indexOf("5000 点精炼经验") >= 0, "词条分支文案写明「5000 点精炼经验」");

// ============================================================
// 七、refine 池能抽到（不被 tier 切分挡掉）
// ============================================================
let seen = 0;
const stPick = mkState(5000);
const N_PICK = 4000;
for (let i = 0; i < N_PICK; i++) {
  const p = N.pick("refine", Math.random, stPick, stPick.members[0]);
  if (!p) break;
  if (p.id === "ref_furnace_bet") seen++;
}
ok(seen > 0, "refine 池随机抽取能命中 ref_furnace_bet  [" + seen + " / " + N_PICK + "]");

console.log(FAILS === 0 ? "\n全部通过（0 失败）" : "\n失败 " + FAILS + " 项");
process.exit(FAILS === 0 ? 0 : 1);
