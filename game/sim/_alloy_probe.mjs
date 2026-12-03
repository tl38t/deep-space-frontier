// 临时核验（2026-12-03）：randomAlloy 抽取分布 + 「误打误撞」事件接线与文案固化。
// 覆盖：
//   1) 事件在 refine 池、weight=5、不带 tier
//   2) 池子只含矿材第 2~4 档（ni_alloy / bo_alloy / mx_alloy），三键等概率
//   3) 每次恰好入账 50 个（不是 1 个）
//   4) 日报文案里的「随机矿材」被替换成具体名称，不再出现「随机」
//   5) 选项 2 给 4000 精炼经验、不产生矿材；选项 1 不给经验
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const CoreMod = require("../js/core/rng.js");
const ResourcesMod = require("../js/data/resources.js");   // 模块本体即 Data.Resources（含 ALL / meta）

let FAILS = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS  " : "FAIL  ") + msg); if (!cond) FAILS++; };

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
const ev = N.findById("ref_misjudged_alloy");
ok(!!ev, "事件 ref_misjudged_alloy 已注册");
if (ev) {
  ok(ev.activity === "refine", "activity = refine（驻舱精炼池）");
  ok(ev.weight === 5, "weight = 5");
  ok(ev.tier == null, "不带 tier（refine 池必须保持权重模式，否则整池退化为等概率）");
  ok(ev.options.length === 2, "两个选项");
  const o1 = ev.options[0].dels || ev.options[0];
  const o2 = ev.options[1].dels || ev.options[1];
  ok(o1.randomAlloy === 50, "选项 1 randomAlloy = 50  [实际 " + o1.randomAlloy + "]");
  ok(o1.deltas == null, "选项 1 不带固定 deltas（矿材走随机抽取）");
  ok(o1.skill == null && o1.skillKey == null, "选项 1 不额外给经验");
  ok(String(o1.lines.join("")).indexOf("随机矿材") >= 0, "选项 1 文案写了「随机矿材」四字（替换匹配的唯一字面量）");
  ok(o2.skillKey === "refine" && o2.skill === 4000, "选项 2 = refine 技能 4000 点  [实际 " + o2.skillKey + " / " + o2.skill + "]");
  ok(o2.randomAlloy == null && o2.deltas == null, "选项 2 不发矿材");
  ok(String(o2.lines.join("")).indexOf("4000") >= 0, "选项 2 文案写明了 4000 点经验");
}

// ============================================================
// 二、分布（走真实 resolveOption 路径，20000 次）
// 2~4 档池：ni_alloy 银镍合金 / bo_alloy 同位复材 / mx_alloy 晶格聚合物，等概率
// ============================================================
const N_ROLL = 20000;
const POOL = ["ni_alloy", "bo_alloy", "mx_alloy"];
const HIT = { ni_alloy: 0, bo_alloy: 0, mx_alloy: 0 };
let stray = 0;          // 出现池外矿材的次数
let wrongQty = 0;       // 数量不等于 50 的次数

for (let i = 0; i < N_ROLL; i++) {
  const st = mkState();
  const r = N.resolveOption(st, ev, 0, "m1", () => 0.5, null);
  if (!r.ok) { wrongQty++; continue; }
  const keys = Object.keys(st.res || {});
  if (keys.length !== 1) { stray++; continue; }
  const k = keys[0];
  if (!(k in HIT)) { stray++; continue; }
  HIT[k]++;
  if (Number(st.res[k]) !== 50) wrongQty++;
}

let sum = 0;
for (const k in HIT) sum += HIT[k];
ok(sum === N_ROLL, "每次结算都恰好给出 1 种矿材  [" + sum + " / " + N_ROLL + "]");
ok(stray === 0, "没有抽到池外的矿材（标准钛材 / 诺瓦陶金 / 重锆晶材 / 奇点合金 / 暗质晶核）  [越界 " + stray + " 次]");
ok(wrongQty === 0, "每次恰好入账 50 个  [数量异常 " + wrongQty + " 次]");
console.log("      分布实测：" + Object.keys(HIT).map(k => k + " " + (HIT[k] / N_ROLL * 100).toFixed(2) + "%").join("  "));
for (const k of POOL) {
  const got = HIT[k] / N_ROLL;
  const dev = Math.abs(got - 1 / 3);
  ok(dev < 0.015, "权重 " + k + " 期望 33.33% 实测 " + (got * 100).toFixed(2) + "%（偏差 " + (dev * 100).toFixed(2) + "pt）");
}

// ============================================================
// 三、文案固化：日报里不能再出现「随机」
// ============================================================
let randLeft = 0, nameSeen = {}, sampleLine = "";
const NAME_RX = { ni_alloy: "银镍合金", bo_alloy: "同位复材", mx_alloy: "晶格聚合物" };
for (let i = 0; i < 300; i++) {
  const st = mkState();
  const r = N.resolveOption(st, ev, 0, "m1", () => 0.5, null);
  if (!r.ok) { randLeft++; continue; }
  const txt = (r.lines || []).join("");
  if (txt.indexOf("随机") >= 0) randLeft++;
  for (const k in NAME_RX) if (txt.indexOf(NAME_RX[k]) >= 0) { nameSeen[k] = (nameSeen[k] || 0) + 1; }
  if (!sampleLine && txt.indexOf("50") >= 0) sampleLine = txt;
}
ok(randLeft === 0, "300 次结算里日报文案不再出现「随机」字样  [" + randLeft + " 条残留]");
ok(Object.keys(nameSeen).length >= 2, "日报里能看到具体矿材名（至少两种）  [" + JSON.stringify(nameSeen) + "]");
ok(sampleLine.indexOf("50 份") >= 0, "日报写明「50 份」");
console.log("      样例：" + (sampleLine.length > 90 ? sampleLine.slice(0, 90) + "…" : sampleLine));

// ============================================================
// 四、选项 2：4000 精炼经验，不发矿材
// ============================================================
const stXp = mkState();
const rXp = N.resolveOption(stXp, ev, 1, "m1", () => 0.5, null);
const xpGot = Number((stXp.members[0].skills || {}).refine) || 0;
ok(rXp.ok && xpGot === 4000, "「研究判断逻辑」写入 refine 经验 4000  [" + xpGot + "]");
ok(Object.keys(stXp.res || {}).length === 0, "「研究判断逻辑」不产生任何矿材  [" + JSON.stringify(stXp.res) + "]");
const txtXp = (rXp.lines || []).join("");
ok(txtXp.indexOf("4000 点经验") >= 0, "日报写明「4000 点经验」");

// ============================================================
// 五、refine 池里能抽到这条（不被 tier 切分挡掉）
// ============================================================
let seen = 0;
const stPick = mkState();
const N_PICK = 4000;
for (let i = 0; i < N_PICK; i++) {
  const p = N.pick("refine", Math.random, stPick, stPick.members[0]);
  if (!p) break;
  if (p.id === "ref_misjudged_alloy") seen++;
}
ok(seen > 0, "refine 池随机抽取能命中 ref_misjudged_alloy  [" + seen + " / " + N_PICK + "]");

// ============================================================
// 六、矿材档位名单核对：确认本作矿材确实没有 tier 字段
// ============================================================
const metaOf = k => (ResourcesMod.meta ? ResourcesMod.meta(k) : null);
for (const k of POOL) {
  const m = metaOf(k);
  ok(!!m, "矿材 " + k + " 在 Resources.meta 里存在（" + (m && m.name) + "）");
  ok(m && m.tier == null, "矿材 " + k + " 没有 tier 字段（所以档位只能是显式名单）");
}
ok(metaOf("morph_alloy") && !POOL.includes("morph_alloy"), "暗质晶核不在池内（极星矿副产物，不属常规档）");

console.log(FAILS === 0 ? "\n全部通过（0 失败）" : "\n失败 " + FAILS + " 项");
process.exit(FAILS === 0 ? 0 : 1);
