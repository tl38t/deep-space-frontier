// 第 50 项「势力战斗任务（击杀指定舰级 N 艘）」抽样核验（2026-12-03）。
// 覆盖：killCreditsOf 逐值 / rollKillBand 门禁 / generateQuest 击杀单结构 /
//       recordKillProgress / killQuestReady / abandonQuest 冷却 / questKeptOnReroll / deliverQuest 领奖。
// 全部走真实 UMD 模块；cwd 必须是 game/，跑法：node sim/_kill_quest_probe.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const Core = require("../js/core/rng.js");
const Res = require("../js/data/resources.js");
const Rep = require("../js/data/reputation.js");
const Pirates = require("../js/data/pirates.js");
const Ships = require("../js/data/ships.js");
const Recipes = require("../js/data/recipes.js");
global.window = { NSK: { Core, Data: { Resources: Res, Reputation: Rep, Pirates, Ships, Recipes } } };
const F = require("../js/data/factions.js");
const E = require("../js/engine/faction.js");

let FAILS = 0, N = 0;
const ok = (c, m) => { N++; console.log((c ? "PASS  " : "FAIL  ") + m); if (!c) FAILS++; };
const eq = (a, b, m) => ok(a === b, m + "  [实际 " + a + " / 期望 " + b + "]");

// ---------- A. 星币逐值 = iskDrop × 40 × 难度系数 ÷ 46 ----------
// ★ 2026-12-04：iskDrop 是 1 代 ISK，必须 ÷46 换成本作星币（data/resources.js ISK_TO_CREDITS）。
//   旧断言编码的是「直接当星币用」的口径，与真实战斗收益（band1 一轮 670 星币）差 46 倍。
console.log("\n[A] killCreditsOf 逐值（band × 难度档）");
const DIFFS = ["D", "C", "B", "A", "S"];
const RATE = 46;
const iskOf = (b) => {
  const fl = Pirates.fleetFor(b, "angel");
  const nm = fl && fl.ships && fl.ships.find(s => s.kind === "normal");
  return (nm && nm.iskDrop) || 0;
};
for (let b = 1; b <= 7; b++) {
  const isk = iskOf(b);
  for (const d of DIFFS) {
    const exp = Math.max(1, Math.round(isk * F.KILL_QTY * F.KILL_CREDIT_MULT[d] / RATE));
    eq(F.killCreditsOf(b, d), exp, "band" + b + " " + d + " = " + isk + "×40×" + F.KILL_CREDIT_MULT[d] + "÷" + RATE);
  }
}
eq(F.KILL_QTY, 40, "qty 统一 40");
ok(F.KILL_BAND_CAP === 7 && F.KILL_FIGHTABLE_BAND === 5, "门禁上限 7 / 可打封顶 5");

// ---------- B. rollKillBand 抽单封顶 ----------
console.log("\n[B] rollKillBand 门禁（maxShipClass → band 上限）");
for (const maxCls of [1, 2, 3, 4, 5, 6, 7, 99]) {
  const rng = Core.makeRng(20261203 + maxCls);
  let hi = 0, lo = 9;
  for (let i = 0; i < 400; i++) { const b = F.rollKillBand(rng, maxCls); hi = Math.max(hi, b); lo = Math.min(lo, b); }
  const cap = Math.min(7, Math.max(1, maxCls), 5);
  ok(hi <= cap && lo >= 1, "maxShipClass=" + maxCls + " → band " + lo + "~" + hi + "（上限 " + cap + "）");
}
// 权重递减：band1 应显著多于 band5
{
  const rng = Core.makeRng(777), cnt = {};
  for (let i = 0; i < 1500; i++) { const b = F.rollKillBand(rng, 5); cnt[b] = (cnt[b] || 0) + 1; }
  ok(cnt[1] > cnt[5], "权重递减：band1 " + cnt[1] + " > band5 " + cnt[5]);
}

// ---------- C. generateQuest 击杀单结构（钉桩 rng：rollTier / kill 判定 / band / id）----------
console.log("\n[C] generateQuest 击杀单结构");
const meta = F.FACTIONS[0];
function killQuestWith(rollForTier, bandRoll) {
  const rngSeq = [rollForTier, 0.01, bandRoll, 0.5]; // 第 2 抽 <0.22 必进击杀分支
  let i = 0;
  return F.generateQuest(() => rngSeq[i++], meta, 1, rollForTier > 0.9 ? 60 : 1, 5, null, null, null, null);
}
for (const [roll, tier] of [[0.5, "D"], [0.95, "S"]]) {
  const q = killQuestWith(roll, 0.5);
  eq(q.mode, "kill", "tier=" + tier + " mode=kill");
  eq(q.qty, 40, "tier=" + tier + " qty=40");
  eq(q.progress, 0, "tier=" + tier + " 初始进度 0");
  eq(q.reward.rep, Rep.repOfTier(tier), "tier=" + tier + " 声望 = 任务份 " + Rep.repOfTier(tier));
  eq(q.reward.credits, F.killCreditsOf(q.band, tier), "tier=" + tier + " 星币 = killCreditsOf(band" + q.band + ")");
  ok(q.band >= 1 && q.band <= 5, "tier=" + tier + " band=" + q.band + " 在可打范围");
}

// ---------- D. 进度累计 ----------
console.log("\n[D] recordKillProgress / killQuestReady");
function mkState() {
  return {
    factions: [
      { id: meta.id, name: meta.name, rep: 0, quests: [], lastMissionAt: 0, refreshCount: 0 },
      { id: "f2", name: "对照势力", rep: 0, quests: [], lastMissionAt: 0, refreshCount: 0 },
    ],
    res: { credits: 0, fe_ore: 0 }, members: [], ships: [], counters: {}, reports: [],
    rngSeed: 12345, questRefresh: { date: "", used: 0 }, base: { bodyLevel: 1 },
    ownedBlueprints: [], tech: { levels: {} }, equipment: {}, equipInstances: {},
  };
}
{
  const st = mkState();
  const q1 = killQuestWith(0.5, 0.5), q2 = killQuestWith(0.95, 0.5);
  q1.band = 2; q2.band = 2;
  st.factions[0].quests = [q1];
  st.factions[1].quests = [q2];
  eq(E.recordKillProgress(st, 2, 7.5), 2, "两个势力同 band 单均累加");
  eq(q1.progress, 7.5, "进度保留浮点 7.5");
  eq(E.recordKillProgress(st, 3, 10), 0, "band 不匹配不累加");
  eq(E.recordKillProgress(st, 2, 100), 2, "第二笔再累加");
  eq(q1.progress, 40, "满额封顶 40");
  ok(st._dirty === true, "累计后置 _dirty");
  ok(E.killQuestReady(q1) === true && E.killQuestReady(q2) === true, "两单均判定可领奖");
  q2.progress = 39.9;
  ok(E.killQuestReady(q2) === false, "39.9 < 40 不可领奖");
  eq(E.recordKillProgress(st, 2, 5), 1, "满额单不再涨，另一单继续");
  eq(q1.progress, 40, "满额单保持 40");
  eq(q2.progress, 40, "未满单补到 40");
}

// ---------- E. 放弃委托 + 冷却 ----------
console.log("\n[E] abandonQuest 与 30min 补单冷却");
{
  const st = mkState();
  const q = killQuestWith(0.5, 0.5); q.progress = 12;
  st.factions[0].quests = [q];
  const T = 1_700_000_000_000;
  const r = E.abandonQuest(st, meta.id, q.id, T);
  ok(r.ok === true, "未完成悬赏可放弃");
  eq(r.lostProgress, 12, "返回作废进度 12");
  eq(r.cooldownMs, 1_800_000, "冷却 30min");
  eq(st.factions[0].quests.length, 0, "放弃后任务板移除该单");
  eq(st.factions[0].lastMissionAt, T, "lastMissionAt = 放弃时刻");
  eq(st.res.credits, 0, "不扣星币");
  eq(E.abandonQuest(st, meta.id, q.id, T).ok, false, "连点第二次放弃 → 任务不存在，不能刷单");
  eq(E.cooldownLeft(st, st.factions[0], T), 1_800_000, "放弃当刻冷却剩 1800000ms");
  eq(E.cooldownLeft(st, st.factions[0], T + 1_799_999), 1, "差 1ms 不补");
  eq(E.cooldownLeft(st, st.factions[0], T + 1_800_000), 0, "满 30min 冷却归零");
  // 满进度拒绝放弃（防止误点丢奖励）
  const q2 = killQuestWith(0.5, 0.5); q2.progress = 40;
  st.factions[0].quests = [q2];
  const r2 = E.abandonQuest(st, meta.id, q2.id, T);
  ok(r2.ok === false && /领取/.test(r2.err), "满进度拒绝放弃：" + r2.err);
  eq(st.factions[0].quests.length, 1, "拒绝后任务仍在板上");
}

// ---------- F. 刷新保留判据 ----------
console.log("\n[F] questKeptOnReroll / rerollPreview");
{
  const st = mkState();
  const noProg = killQuestWith(0.5, 0.5);
  const withProg = killQuestWith(0.5, 0.5); withProg.progress = 3;
  const readySubmit = { mode: "submit", item: "fe_ore", qty: 5, source: "res" };
  const shortSubmit = { mode: "submit", item: "fe_ore", qty: 6, source: "res" };
  st.res.fe_ore = 5;
  ok(E.questKeptOnReroll(st, noProg) === false, "无进度击杀单 → 可重掷");
  ok(E.questKeptOnReroll(st, withProg) === true, "有进度击杀单 → 保留");
  ok(E.questKeptOnReroll(st, readySubmit) === true, "已备齐物资单 → 保留");
  ok(E.questKeptOnReroll(st, shortSubmit) === false, "未备齐物资单 → 可重掷");
  st.factions[0].quests = [noProg, withProg, readySubmit, shortSubmit];
  const pv = E.rerollPreview(st, meta.id, 1_700_000_000_000);
  eq(pv.kept, 2, "预览保留 2 单");
  eq(pv.rerollable, 2, "预览可重掷 2 单");
  eq(pv.remaining, Rep.QUEST_REFRESH_DAILY, "今日刷新次数余额 " + Rep.QUEST_REFRESH_DAILY);
}

// ---------- G. 领奖（只发任务份声望，不扣库存）----------
console.log("\n[G] deliverQuest 击杀单领奖");
{
  const st = mkState();
  const q = killQuestWith(0.95, 0.5); q.progress = 20;
  st.factions[0].quests = [q];
  const bad = E.deliverQuest(st, meta.id, q.id);
  ok(bad.ok === false && /进度/.test(bad.err), "未满进度拒绝领奖：" + bad.err);
  q.progress = 40;
  st.res.credits = 100; st.res.fe_ore = 999;
  const got = E.deliverQuest(st, meta.id, q.id);
  ok(got.ok === true && got.kill === true, "进度满可领奖");
  eq(got.reward.credits, q.reward.credits, "星币 = 任务份（无战斗零头加成）");
  eq(got.reward.rep, q.reward.rep, "声望 = 任务份 " + q.reward.rep + "（战斗零头不补）");
  eq(st.factions[0].rep, q.reward.rep, "声望进势力 rep");
  eq(st.res.credits, 100 + q.reward.credits, "星币入账");
  eq(st.res.fe_ore, 999, "不扣任何物资");
  eq(st.factions[0].quests.length, 0, "领奖后任务出板");
}

console.log("\n=== 合计 " + N + " 断言，FAIL " + FAILS + " ===");
process.exit(FAILS ? 1 : 0);
