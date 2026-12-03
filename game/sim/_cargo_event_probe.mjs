// 临时核验（2026-12-03）：randomCargo 抽取分布 + 「垃圾也是钱」事件接线与文案固化。
// 覆盖：
//   1) randomCargo 的 S/M/L/XL 分布是否命中 45/30/17/8
//   2) 抽到的货柜是否真的写进 state.res（结算即入账，不是只改文案）
//   3) 日报文案里的「随机货柜」是否被替换成具体尺寸（固化，不再显示「随机」）
//   4) 事件在 refine 池里、weight=5、第二个选项不动星币
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const CoreMod = require("../js/core/rng.js");
const ResourcesMod = require("../js/data/resources.js");   // 模块本体即 Data.Resources（含 ALL / meta）

let FAILS = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS  " : "FAIL  ") + msg); if (!cond) FAILS++; };

// ---- 最小依赖：事件层只用得到这几个 ----
const mockSettle = {
  skillLvOf: () => 80,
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

function mkState() {
  return {
    res: {},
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

// ============================================================
// 一、事件是否在框里
// ============================================================
const ev = N.findById("ref_scrap_business");
ok(!!ev, "事件 ref_scrap_business 已注册");
if (ev) {
  ok(ev.activity === "refine", "activity = refine（驻舱精炼池）");
  ok(ev.weight === 5, "weight = 5");
  ok(ev.tier == null, "不带 tier（refine 池必须保持权重模式，否则整池退化为等概率）");
  ok(ev.options.length === 2, "两个选项");
  const o2 = ev.options[1].dels || ev.options[1];
  ok(o2.randomCargo === 1, "第二个选项 randomCargo = 1");
  ok(o2.deltas == null, "第二个选项不带固定 deltas（货柜走随机抽取）");
  ok(String(o2.lines.join("")).indexOf("随机货柜") >= 0, "文案里写了「随机货柜」四字（替换匹配的唯一字面量）");
  const o1 = ev.options[0].dels || ev.options[0];
  ok(o1.deltas && o1.deltas.credits === 5000, "第一个选项 = 5000 星币");
}

// ============================================================
// 二、分布（直接打 payload 分支，20000 次）
// ============================================================
const N_ROLL = 20000;
const WANT = { cargo_S: 0.45, cargo_M: 0.30, cargo_L: 0.17, cargo_XL: 0.08 };
const HIT = { cargo_S: 0, cargo_M: 0, cargo_L: 0, cargo_XL: 0 };
// 走真实路径（resolveOption），不直连 applyPayload，避免「探针测的是另一条代码」
function rollOnce() {
  const st = mkState();
  const r = N.resolveOption(st, ev, 1, "m1", () => 0.5, null);
  if (!r.ok) return null;
  const keys = Object.keys(st.res).filter(k => /^cargo_/.test(k));
  return keys.length ? keys[0] : null;
}
for (let i = 0; i < N_ROLL; i++) {
  const k = rollOnce();
  if (k && HIT[k] != null) HIT[k]++;
}
let sum = 0;
for (const k in HIT) sum += HIT[k];
ok(sum === N_ROLL, "每次结算都恰好给出 1 个货柜  [" + sum + " / " + N_ROLL + "]");
console.log("      分布实测：" + Object.keys(HIT).map(k => k + " " + (HIT[k] / N_ROLL * 100).toFixed(2) + "%").join("  "));
for (const k in WANT) {
  const got = HIT[k] / N_ROLL;
  const dev = Math.abs(got - WANT[k]);
  // 2 万次抽样，±1.5 个百分点足够判定权重表接对了
  ok(dev < 0.015, "权重 " + k + " 期望 " + (WANT[k] * 100).toFixed(0) + "% 实测 " + (got * 100).toFixed(2) + "%（偏差 " + (dev * 100).toFixed(2) + "pt）");
}

// ============================================================
// 三、文案固化：日报里不能再出现「随机」
// ============================================================
let randLeft = 0, sizeSeen = {}, sampleLine = "";
for (let i = 0; i < 300; i++) {
  const st = mkState();
  const r = N.resolveOption(st, ev, 1, "m1", () => 0.5, null);
  if (!r.ok) { randLeft++; continue; }
  const txt = (r.lines || []).join("");
  if (txt.indexOf("随机") >= 0) randLeft++;
  const m = txt.match(/货柜 (S|M|L|XL)/);
  if (m) sizeSeen[m[1]] = (sizeSeen[m[1]] || 0) + 1;
  if (!sampleLine && m) sampleLine = txt;
}
ok(randLeft === 0, "300 次结算里日报文案不再出现「随机」字样  [" + randLeft + " 条残留]");
ok(Object.keys(sizeSeen).length >= 2, "日报里能看到具体尺寸（S/M/L/XL 至少两种）  [" + JSON.stringify(sizeSeen) + "]");
console.log("      样例：" + (sampleLine.length > 90 ? sampleLine.slice(0, 90) + "…" : sampleLine));

// ============================================================
// 四、第一个选项照旧走星币，不被货柜污染
// ============================================================
const stCash = mkState();
const rCash = N.resolveOption(stCash, ev, 0, "m1", () => 0.5, null);
ok(rCash.ok && stCash.res.credits === 5000, "「直接卖掉」入账 5000 星币  [" + stCash.res.credits + "]");
ok(!Object.keys(stCash.res).some(k => /^cargo_/.test(k)), "「直接卖掉」不产生货柜");

// ============================================================
// 五、refine 池里能抽到这条（不被 tier 切分挡掉）
// ============================================================
let seen = 0;
const stPick = mkState();
for (let i = 0; i < 4000; i++) {
  const p = N.pick("refine", Math.random, stPick, stPick.members[0]);
  if (!p) break;
  if (p.id === "ref_scrap_business") seen++;
}
ok(seen > 0, "refine 池随机抽取能命中 ref_scrap_business  [" + seen + " / 4000]");

console.log(FAILS === 0 ? "\n全部通过（0 失败）" : "\n失败 " + FAILS + " 项");
process.exit(FAILS === 0 ? 0 : 1);
