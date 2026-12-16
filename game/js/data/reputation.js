// ================================================================
// 深空星疆 —— Data.Reputation：势力声望八档 + 任务难度五档
// 2026-12-01 定稿：取消全局「宇宙声望」，改为每势力独立声望。
//   档名：负三档沿用 1 代原词（警戒/敌对/死敌）；正向四档用 WoW 顺序
//        （友善 < 尊敬 < 崇敬 < 崇拜），「友善」即 1 代唯一的正档，现降为最低正档。
//   阈值：上限 25,200 = 1 代 1:2:4:7 比例 × 18；首档单独下调到 600
//        （新玩家一天内可达），故整体呈 6.33× / 3.32× / 2.00× 递减。
//   负区比例照 1 代实值（友善 +100,000 : 警戒 −100,000 : 敌对 −1,000,000
//        : 死敌 −4,000,000 = 1:1:10:40），以 600 为基缩放。
// ⚠️ 本文件是阈值与档名的唯一真源，UI / 商店 / 任务引擎一律调这里，禁止再写死数字。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Reputation = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Reputation = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 八档定义（sign 为档序，-3 ~ +4；min 为「达到该档所需的声望下界」，负区是上界语义）
  // 判定统一走 signOf()，不要自己比 min/max —— 边界（−200 / 600 这类恰好等于的点）容易写反。
  const TIERS = [
    { sign: -3, key: "dead",     name: "死敌", color: "#b3352c", desc: "见即开火，全面封锁。" },
    { sign: -2, key: "hostile",  name: "敌对", color: "#d95a38", desc: "拒绝一切往来，巡逻队会主动拦截。" },
    { sign: -1, key: "wary",     name: "警戒", color: "#c9973f", desc: "不接委托、不开货架。" },
    { sign: 0,  key: "neutral",  name: "中立", color: "#8894a6", desc: "可接基础委托。" },
    { sign: 1,  key: "friendly", name: "友善", color: "#57a5dd", desc: "开放第一批蓝图与船体。" },
    { sign: 2,  key: "respected",name: "尊敬", color: "#45bccb", desc: "开放中阶蓝图。" },
    { sign: 3,  key: "revered",  name: "崇敬", color: "#6cc47a", desc: "开放高阶蓝图。" },
    { sign: 4,  key: "worship",  name: "崇拜", color: "#d8b455", desc: "开放全部货架与旗舰船体。" },
  ];

  // 累计阈值（进入该档所需的最低声望；负区是「达到或低于」）
  const THRESHOLD = Object.freeze({
    worship: 25200, revered: 12600, respected: 3800, friendly: 600,
    neutral: 0, wary: -200, hostile: -2000, dead: -8000,
  });

  // 任务难度五档发放的声望（1 代联盟任务 D/C/B/A/S 骨架，数值按本作刻度定）
  const MISSION_REP = Object.freeze({ D: 10, C: 18, B: 30, A: 45, S: 65 });

  // 抽档权重（照 1 代 alliance-task-model.js:77 的三段：技能上限 <20 / <50 / ≥50）
  const TIER_WEIGHTS = Object.freeze({
    low:  [55, 30, 12, 3, 0],   // D C B A S
    mid:  [25, 35, 27, 11, 2],
    high: [10, 20, 30, 27, 13],
  });
  const TIER_ORDER = ["D", "C", "B", "A", "S"];

  // 势力声望 CD：每家独立，30 分钟（单位 ms）。这是**任务板补单周期**，不是完成锁。
  //   口径（2026-12-01 用户定）：每 30 分钟给该势力补 1 单，最多囤到板容量；玩家随时可交。
  //   这样「离线按 A」（离线不自动完成、板上只有存货）+ 科技堆容量才都有意义。
  const MISSION_CD_MS = 30 * 60 * 1000;

  // 任务板容量：基础 1 单；科技「委托席位 I / II」各 +1，上限 3。
  const BOARD_CAP_BASE = 1;
  const BOARD_CAP_MAX = 3;

  // 每日委托刷新额度（2026-12-02 用户拍板：按势力单独刷、每天 3 次、全局共享、UTC+8 零点重置）。
  //   ⚠️ 刷新只重掷「库存尚未备齐」的提交单与派遣单，不动已备齐的单、不重置 MISSION_CD_MS、不加板容量。
  const QUEST_REFRESH_DAILY = 3;

  // 档序判定：返回 -3 ~ +4。边界点归「刚达到」的那一档（600 → 友善，-200 → 警戒）。
  function signOf(rep) {
    const r = Number(rep) || 0;
    if (r >= THRESHOLD.worship) return 4;
    if (r >= THRESHOLD.revered) return 3;
    if (r >= THRESHOLD.respected) return 2;
    if (r >= THRESHOLD.friendly) return 1;
    if (r > THRESHOLD.wary) return 0;        // −200 < r < 600
    if (r > THRESHOLD.hostile) return -1;    // −2000 < r ≤ −200
    if (r > THRESHOLD.dead) return -2;       // −8000 < r ≤ −2000
    return -3;
  }

  function tierOf(rep) { return TIERS[signOf(rep) + 3]; }
  function tierByKey(key) { return TIERS.find(t => t.key === key) || null; }
  function tierName(rep) { return tierOf(rep).name; }
  // 该档的进入门槛（负数档返回其绝对边界，用于 UI 显示「需 −2,000」）
  function thresholdOf(sign) {
    const t = TIERS[sign + 3];
    return t ? THRESHOLD[t.key] : 0;
  }

  // 负档的配置值是该档上界。向上跨档时要比上一档上界多 1 点。
  function entryRep(sign) {
    return sign <= 0 && sign > -3 ? thresholdOf(sign - 1) + 1 : thresholdOf(sign);
  }
  function progressOf(rep) {
    const r = Number(rep) || 0;
    const s = signOf(r);
    if (s >= 4) return null;
    const cur = entryRep(s);
    const next = entryRep(s + 1);
    const span = next - cur;
    const done = r - cur;
    return { sign: s, cur: cur, next: next, span: span, done: done, remain: Math.max(0, next - r), ratio: span > 0 ? Math.max(0, Math.min(1, done / span)) : 0 };
  }

  // 按技能上限抽任务难度档（rng 传入以便探针钉桩；权重照 1 代）
  function rollTier(rng, skillLv) {
    const lv = Math.max(1, Number(skillLv) || 1);
    const w = lv < 20 ? TIER_WEIGHTS.low : lv < 50 ? TIER_WEIGHTS.mid : TIER_WEIGHTS.high;
    const roll = rng() * 100;
    let sum = 0;
    for (let i = 0; i < w.length; i++) { sum += w[i]; if (roll < sum) return TIER_ORDER[i]; }
    return "D";
  }
  function repOfTier(tier) { return MISSION_REP[tier] || MISSION_REP.D; }

  // 旧档迁移：0~100 的 relation 按「旧档位」映射到新刻度下界，绝不按数值线性缩放。
  // 旧 25/45/70/90 是商店四档门槛，对应新刻度 友善/尊敬/崇敬/崇拜。
  // 返回新声望值；旧值 0 直接给 0（中立）。
  function migrateRelation(oldRelation) {
    const v = Number(oldRelation) || 0;
    if (v >= 90) return THRESHOLD.worship;
    if (v >= 70) return THRESHOLD.revered;
    if (v >= 45) return THRESHOLD.respected;
    if (v >= 25) return THRESHOLD.friendly;
    return 0;
  }

  return {
    TIERS, THRESHOLD, MISSION_REP, TIER_WEIGHTS, TIER_ORDER, MISSION_CD_MS,
    BOARD_CAP_BASE, BOARD_CAP_MAX, QUEST_REFRESH_DAILY,
    signOf, tierOf, tierByKey, tierName, thresholdOf, entryRep, progressOf,
    rollTier, repOfTier, migrateRelation,
  };
});
