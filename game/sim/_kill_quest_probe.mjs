// 第 50 项「势力战斗任务（击杀指定舰级 N 艘）」抽样核验（2026-12-03）。
// 覆盖：killCreditsOf 逐值 / rollKillBand 门禁 / generateQuest 击杀单结构 /
//       recordKillProgress / killQuestReady / abandonQuest 冷却 / questKeptOnReroll / deliverQuest 领奖。
// 全部走真实 UMD 模块；cwd 必须是 game/，跑法：node sim/_kill_quest_probe.mjs
//
// 2026-12-16 第 1 轮可达性核查校正：
//   · 旧版把 KILL_QTY=40 当全局常量，但 12-03 已改为「每单随机 40~200」（KILL_QTY_MIN/MAX），
//     且 12-04 起 killCreditsOf/killRewardCreditsOf 需要显式 qty 参数、isk 需 ÷46；
//     faction.js 的难度档也改为「目标舰级决定档位」（killTierOfBand(band)），不再用 rollTier 结果。
//   · 校正原则：固定夹具（显式 qty=40 的对象）保留原断言；真实生成订单一律按 q.qty 验证。
//   · 不删除任何原有断言类别，不降低期望；仅把过期口径改成当前真实口径并补齐
//     「领取前一击 / 刚满 / 超额封顶 / 重复领奖 / 错误敌方 / 错误目标 / 奖励只发一次」。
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

// ---------- A. 星币逐值 = iskDrop × qty × 难度系数 ÷ 46 ----------
// ★ 2026-12-04：iskDrop 是 1 代 ISK，必须 ÷46 换成本作星币（data/resources.js ISK_TO_CREDITS）。
//   旧断言编码的是「直接当星币用」的口径，与真实战斗收益（band1 一轮 670 星币）差 46 倍。
// ★ 2026-12-03：数量不再固定 40，改为每单 40~200 随机；40 只作基准量（KILL_QTY_MIN）。
console.log("\n[A] killCreditsOf 逐值（band × 难度档 × qty）");
const DIFFS = ["D", "C", "B", "A", "S"];
const RATE = 46;
const KILL_QTY_BASE = 40; // 固定基准夹具（= KILL_QTY_MIN）
const iskOf = (b) => {
  const fl = Pirates.fleetFor(b, "angel");
  const nm = fl && fl.ships && fl.ships.find(s => s.kind === "normal");
  return (nm && nm.iskDrop) || 0;
};
for (let b = 1; b <= 7; b++) {
  const isk = iskOf(b);
  for (const d of DIFFS) {
    const exp = Math.max(1, Math.round(isk * KILL_QTY_BASE * F.KILL_CREDIT_MULT[d] / RATE));
    eq(F.killCreditsOf(b, d, KILL_QTY_BASE), exp, "band" + b + " " + d + " = " + isk + "×" + KILL_QTY_BASE + "×" + F.KILL_CREDIT_MULT[d] + "÷" + RATE);
  }
}
// 真实生成订单的 qty 区间与等比性：qty 40 / 120 / 200 逐值
eq(F.KILL_QTY_MIN, 40, "qty 下限 KILL_QTY_MIN = 40");
eq(F.KILL_QTY_MAX, 200, "qty 上限 KILL_QTY_MAX = 200");
for (let b = 1; b <= 5; b++) {
  const isk = iskOf(b);
  for (const qty of [40, 120, 200]) {
    const exp = Math.max(1, Math.round(isk * qty * F.KILL_CREDIT_MULT.C / RATE));
    eq(F.killCreditsOf(b, "C", qty), exp, "band" + b + " C qty=" + qty + " = " + isk + "×" + qty + "×" + F.KILL_CREDIT_MULT.C + "÷" + RATE);
  }
}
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

// ---------- C. generateQuest 击杀单结构（钉桩 rng：rollTier / kill 判定 / band / qty / id）----------
console.log("\n[C] generateQuest 击杀单结构（真实生成订单按 q.qty 验证）");
const meta = F.FACTIONS[0];
// rng 消耗序：① rollTier ② rng()<KILL_CHANCE ③ rollKillBand ④ qty ⑤ id
function killQuestWith(rollForTier, bandRoll, qtyRoll) {
  const rngSeq = [rollForTier, 0.01, bandRoll, qtyRoll === undefined ? 0.5 : qtyRoll, 0.5];
  let i = 0;
  return F.generateQuest(() => rngSeq[i++], meta, 1, rollForTier > 0.9 ? 60 : 1, 5, null, null, null, null);
}
for (const [roll, rolledTier] of [[0.5, "D"], [0.95, "S"]]) {
  const q = killQuestWith(roll, 0.5, 0.5);
  const expQty = F.KILL_QTY_MIN + Math.floor(0.5 * (F.KILL_QTY_MAX - F.KILL_QTY_MIN + 1)); // 120
  const band = 2; // bandRoll=0.5, cap=5, 权重 5/4/3/2/1 → band2
  const tier = F.killTierOfBand(band); // "C"
  eq(q.mode, "kill", "rollTier=" + rolledTier + " mode=kill");
  eq(q.band, band, "rollTier=" + rolledTier + " band=" + band);
  eq(q.targetBand, band, "rollTier=" + rolledTier + " targetBand=band");
  eq(q.qty, expQty, "rollTier=" + rolledTier + " qty 按 rng 落点 = " + expQty + "（区间 " + F.KILL_QTY_MIN + "~" + F.KILL_QTY_MAX + "）");
  ok(q.qty >= F.KILL_QTY_MIN && q.qty <= F.KILL_QTY_MAX, "rollTier=" + rolledTier + " qty 在 40~200 内");
  eq(q.progress, 0, "rollTier=" + rolledTier + " 初始进度 0");
  eq(q.difficulty, tier, "rollTier=" + rolledTier + " 难度档由目标舰级决定 = " + tier + "（不随 rollTier）");
  eq(q.reward.rep, F.killRepOf(tier, q.qty), "rollTier=" + rolledTier + " 声望 = killRepOf(" + tier + "," + q.qty + ")");
  eq(q.reward.credits, F.killCreditsOf(q.band, tier, q.qty), "rollTier=" + rolledTier + " 星币 = killCreditsOf(band" + q.band + "," + tier + "," + q.qty + ")");
  ok(q.band >= 1 && q.band <= 5, "rollTier=" + rolledTier + " band=" + q.band + " 在可打范围");
}
// 真实生成订单 qty 分布：大量抽样必须覆盖 40 与 200 端点且不越界
{
  const rng = Core.makeRng(20261216);
  let lo = 1e9, hi = -1;
  for (let i = 0; i < 4000; i++) {
    const q = F.generateQuest(rng, meta, 1, 1, 5, null, null, null, null);
    if (q.mode !== "kill") continue;
    lo = Math.min(lo, q.qty); hi = Math.max(hi, q.qty);
  }
  ok(lo >= F.KILL_QTY_MIN && hi <= F.KILL_QTY_MAX && lo < hi, "4000 抽样击杀单 qty 落点 " + lo + "~" + hi + "（在 40~200 内）");
}
// 联邦海军（killOnly）：只发击杀单，带 targetFaction，星币 ×2
// （目标敌方阵营表未从 factions.js 导出，按真实数据 pirates 三阵营核对：angel/blood/sansha）
const NAVY_TARGETS = ["angel", "blood", "sansha"];
{
  const navy = F.factionById("fed_navy");
  ok(!!navy && navy.killOnly === true, "联邦海军 killOnly=true");
  // 消耗序：① rollTier ② rollKillBand ③ targetFaction ④ qty ⑤ id
  const seq = [0.5, 0.5, 0.1, 0.5, 0.5]; let i = 0;
  const q = F.generateQuest(() => seq[i++], navy, 1, 1, 5, null, null, null, null);
  eq(q.mode, "kill", "海军 mode=kill");
  eq(q.targetFaction, NAVY_TARGETS[0], "海军 targetFaction = " + NAVY_TARGETS[0]);
  ok(NAVY_TARGETS.indexOf(q.targetFaction) >= 0 && q.targetFaction !== "fed_navy", "海军目标阵营属于真实敌方三家且不含自己");
  ok(!!Pirates.fleetFor(q.band, q.targetFaction), "海军目标 band" + q.band + " × " + q.targetFaction + " 有真实编队");
  eq(q.band, 2, "海军 band=2");
  eq(q.qty, 120, "海军 qty=120");
  eq(q.reward.credits, F.killCreditsOf(2, "C", 120) * 2, "海军星币 = 正常 ×2（NAVY_CREDITS_MULT=2）");
  eq(q.reward.rep, F.killRepOf("C", 120), "海军声望不双倍 = killRepOf(C,120)");
}

// ---------- D. 进度累计 ----------
console.log("\n[D] recordKillProgress / killQuestReady");
function mkState() {
  return {
    factions: [
      { id: meta.id, name: meta.name, rep: 0, quests: [], lastMissionAt: 0, refreshCount: 0 },
      { id: "f2", name: "对照势力", rep: 0, quests: [], lastMissionAt: 0, refreshCount: 0 },
    ],
    res: { credits: 0, fe_ore: 0, lp: 0 }, members: [], ships: [], counters: {}, reports: [],
    rngSeed: 12345, questRefresh: { date: "", used: 0 }, base: { bodyLevel: 1 },
    ownedBlueprints: [], tech: { levels: {} }, equipment: {}, equipInstances: {},
  };
}
// D1. 固定夹具（显式 qty=40，保留原断言数值）
{
  const st = mkState();
  const fx = () => ({ id: "fx_" + Math.random().toString(36).slice(2), mode: "kill", kind: "kill", band: 2, qty: 40, progress: 0, difficulty: "C", reward: { credits: 1000, rep: 18 } });
  const q1 = fx(), q2 = fx();
  st.factions[0].quests = [q1];
  st.factions[1].quests = [q2];
  eq(E.recordKillProgress(st, 2, 7.5), 2, "[固定夹具 qty=40] 两个势力同 band 单均累加");
  eq(q1.progress, 7.5, "[固定夹具] 进度保留浮点 7.5");
  eq(E.recordKillProgress(st, 3, 10), 0, "[固定夹具] band 不匹配不累加");
  eq(E.recordKillProgress(st, 2, 100), 2, "[固定夹具] 第二笔再累加");
  eq(q1.progress, 40, "[固定夹具] 满额封顶 40");
  ok(st._dirty === true, "[固定夹具] 累计后置 _dirty");
  ok(E.killQuestReady(q1) === true && E.killQuestReady(q2) === true, "[固定夹具] 两单均判定可领奖");
  q2.progress = 39.9;
  ok(E.killQuestReady(q2) === false, "[固定夹具] 39.9 < 40 不可领奖");
  eq(E.recordKillProgress(st, 2, 5), 1, "[固定夹具] 满额单不再涨，另一单继续");
  eq(q1.progress, 40, "[固定夹具] 满额单保持 40");
  eq(q2.progress, 40, "[固定夹具] 未满单补到 40");
}
// D2. 真实生成订单（qty=120，按 q.qty 验证；覆盖领取前一击 / 刚满 / 超额封顶）
{
  const st = mkState();
  const q = killQuestWith(0.5, 0.5, 0.5); // qty=120, band=2
  const Q = q.qty;
  st.factions[0].quests = [q];
  eq(Q, 120, "[生成订单] 固定 rng 落点 qty=120");
  E.recordKillProgress(st, q.band, Q - 0.1);
  eq(q.progress, Q - 0.1, "[生成订单] 领取前一击：进度 = qty-0.1");
  ok(E.killQuestReady(q) === false, "[生成订单] 领取前一击不可领奖");
  ok(E.deliverQuest(st, meta.id, q.id).ok === false, "[生成订单] 领取前一击 deliverQuest 拒绝");
  eq(E.recordKillProgress(st, q.band, 0.1), 1, "[生成订单] 刚满那一击被计入");
  eq(q.progress, Q, "[生成订单] 刚满：进度 = qty");
  ok(E.killQuestReady(q) === true, "[生成订单] 刚满可领奖");
  eq(E.recordKillProgress(st, q.band, 999), 0, "[生成订单] 超额封顶：已满单不再累计");
  eq(q.progress, Q, "[生成订单] 超额后进度仍 = qty");
  // 同一 tick 大额击坠：直接封顶到 qty，不溢出
  const q3 = killQuestWith(0.5, 0.5, 0.5); st.factions[1].quests = [q3];
  E.recordKillProgress(st, q3.band, 9999);
  eq(q3.progress, q3.qty, "[生成订单] 单笔 9999 击坠封顶到 qty=" + q3.qty);
  ok(E.killQuestReady(q3) === true, "[生成订单] 单笔超额后仍可领奖");
}
// D3. 错误敌方 / 错误目标 / 非击杀单不受影响
{
  const st = mkState();
  const navy = F.factionById("fed_navy");
  const seq = [0.5, 0.5, 0.0, 0.5, 0.5]; let i = 0; // targetFaction = NAVY_TARGET_FACTIONS[0] = angel
  const q = F.generateQuest(() => seq[i++], navy, 1, 1, 5, null, null, null, null);
  const other = NAVY_TARGETS.find(f => f !== q.targetFaction);
  const sub = { id: "sub1", mode: "submit", kind: "ore", item: "fe_ore", qty: 5, source: "res" };
  const dsp = { id: "dsp1", mode: "dispatch", skill: "mining", difficulty: "D" };
  st.factions[0].quests = [q, sub, dsp];
  eq(E.recordKillProgress(st, q.band, 10, other), 0, "错误敌方（" + other + "）不累计（目标 " + q.targetFaction + "）");
  eq(q.progress, 0, "错误敌方后进度仍 0");
  eq(E.recordKillProgress(st, q.band, 10, undefined), 0, "缺敌方阵营不累计（指定势力单只认对应来源）");
  eq(E.recordKillProgress(st, q.band + 1, 10, q.targetFaction), 0, "错误目标 band（" + (q.band + 1) + "≠" + q.band + "）不累计");
  eq(q.progress, 0, "错误 band 后进度仍 0");
  eq(E.recordKillProgress(st, q.band, 10, q.targetFaction), 1, "正确敌方 + 正确 band 只命中击杀单");
  eq(q.progress, 10, "正确组合进度 +10");
  ok(!("progress" in sub) && !("progress" in dsp), "提交单/派遣单不被写入 progress");
}

// ---------- E. 放弃委托 + 冷却 ----------
console.log("\n[E] abandonQuest 与 30min 补单冷却");
{
  const st = mkState();
  // E1. 固定夹具（显式 qty=40，保留原断言数值）
  const q = { id: "fx_abandon", mode: "kill", kind: "kill", band: 2, qty: 40, progress: 12, difficulty: "C", reward: { credits: 1000, rep: 18 } };
  st.factions[0].quests = [q];
  const T = 1_700_000_000_000;
  const r = E.abandonQuest(st, meta.id, q.id, T);
  ok(r.ok === true, "[固定夹具] 未完成悬赏可放弃");
  eq(r.lostProgress, 12, "[固定夹具] 返回作废进度 12");
  eq(r.cooldownMs, 1_800_000, "[固定夹具] 冷却 30min");
  eq(st.factions[0].quests.length, 0, "[固定夹具] 放弃后任务板移除该单");
  eq(st.factions[0].lastMissionAt, T, "[固定夹具] lastMissionAt = 放弃时刻");
  eq(st.res.credits, 0, "[固定夹具] 不扣星币");
  eq(E.abandonQuest(st, meta.id, q.id, T).ok, false, "[固定夹具] 连点第二次放弃 → 任务不存在，不能刷单");
  eq(E.cooldownLeft(st, st.factions[0], T), 1_800_000, "[固定夹具] 放弃当刻冷却剩 1800000ms");
  eq(E.cooldownLeft(st, st.factions[0], T + 1_799_999), 1, "[固定夹具] 差 1ms 不补");
  eq(E.cooldownLeft(st, st.factions[0], T + 1_800_000), 0, "[固定夹具] 满 30min 冷却归零");
  // 满进度拒绝放弃（防止误点丢奖励）——固定夹具 qty=40
  const q2 = { id: "fx_ready", mode: "kill", kind: "kill", band: 2, qty: 40, progress: 40, difficulty: "C", reward: { credits: 1000, rep: 18 } };
  st.factions[0].quests = [q2];
  const r2 = E.abandonQuest(st, meta.id, q2.id, T);
  ok(r2.ok === false && /领取/.test(r2.err), "[固定夹具] 满进度拒绝放弃：" + r2.err);
  eq(st.factions[0].quests.length, 1, "[固定夹具] 拒绝后任务仍在板上");
  // E2. 真实生成订单：领取前一击可放弃；刚满拒绝放弃
  const st2 = mkState();
  const g = killQuestWith(0.5, 0.5, 0.5);
  g.progress = g.qty - 0.1;
  st2.factions[0].quests = [g];
  const ra = E.abandonQuest(st2, meta.id, g.id, T);
  ok(ra.ok === true && ra.lostProgress === g.qty - 0.1, "[生成订单] 领取前一击（qty-0.1）可放弃，作废进度 " + ra.lostProgress);
  const g2 = killQuestWith(0.5, 0.5, 0.5);
  g2.progress = g2.qty;
  st2.factions[0].quests = [g2];
  const rb = E.abandonQuest(st2, meta.id, g2.id, T);
  ok(rb.ok === false && /领取/.test(rb.err), "[生成订单] 刚满（qty=" + g2.qty + "）拒绝放弃：" + rb.err);
  eq(st2.factions[0].quests.length, 1, "[生成订单] 拒绝后任务仍在板上");
}

// ---------- F. 刷新保留判据 ----------
console.log("\n[F] questKeptOnReroll / rerollPreview");
{
  const st = mkState();
  const noProg = killQuestWith(0.5, 0.5, 0.5);
  const withProg = killQuestWith(0.5, 0.5, 0.5); withProg.progress = 3;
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
  // 满进度击杀单也按「有进度」保留
  const fullKill = killQuestWith(0.5, 0.5, 0.5); fullKill.progress = fullKill.qty;
  ok(E.questKeptOnReroll(st, fullKill) === true, "满进度击杀单 → 保留");
}

// ---------- G. 领奖（只发任务份声望，不扣库存；奖励只发一次）----------
console.log("\n[G] deliverQuest 击杀单领奖");
{
  const st = mkState();
  const q = killQuestWith(0.95, 0.5, 0.5); // qty=120, band=2, 难度 C
  q.progress = q.qty - 1;
  st.factions[0].quests = [q];
  const bad = E.deliverQuest(st, meta.id, q.id);
  ok(bad.ok === false && /进度/.test(bad.err), "未满进度拒绝领奖：" + bad.err);
  eq(st.res.credits, 0, "拒绝领奖不发星币");
  eq(st.factions[0].rep, 0, "拒绝领奖不发声望");
  q.progress = q.qty;
  st.res.credits = 100; st.res.fe_ore = 999;
  const got = E.deliverQuest(st, meta.id, q.id);
  ok(got.ok === true && got.kill === true, "进度满可领奖");
  eq(got.reward.credits, q.reward.credits, "星币 = 任务份（无战斗零头加成）");
  eq(got.reward.rep, q.reward.rep, "声望 = 任务份 " + q.reward.rep + "（战斗零头不补）");
  eq(st.factions[0].rep, q.reward.rep, "声望进势力 rep");
  eq(st.res.credits, 100 + q.reward.credits, "星币入账");
  eq(st.res.fe_ore, 999, "不扣任何物资");
  eq(st.factions[0].quests.length, 0, "领奖后任务出板");
  // 重复领奖：同 questId 再领 → 任务不存在；奖励只发一次
  const creditsAfter = st.res.credits, repAfter = st.factions[0].rep, deliveredAfter = st.counters.delivered;
  const again = E.deliverQuest(st, meta.id, q.id);
  ok(again.ok === false && /不存在/.test(again.err), "重复领奖被拒：" + again.err);
  eq(st.res.credits, creditsAfter, "重复领奖不再发星币");
  eq(st.factions[0].rep, repAfter, "重复领奖不再发声望");
  eq(st.counters.delivered, deliveredAfter, "重复领奖不计交付次数");
}

console.log("\n=== 合计 " + N + " 断言，FAIL " + FAILS + " ===");
process.exit(FAILS ? 1 : 0);
