// ================================================================
// 深空星疆 —— Engine.Chips：潜能芯片（未知芯片 → 解码 → 三类芯片 → 各自消费）
// ----------------------------------------------------------------
// 1 代正本：js/systems/invention.js:1152-1320（奖池 / 加权抽 / 双生 / 批量 / 自动 / 技能临时等级）
//           js/core/combat.js:1179-1187（掉落：精英 3% / 首领 20%，eliteTier≥2 才掉）
//           js/core/resources.js:321-350（道具注册）
//
// 本作映射（2026-11-29，用户拍板两条）：
//   ① 技能模块的「+5 级 / 10 分钟」= **全团生效**（1 代是账号级技能，本作技能在成员身上，
//      故取「所有成员该技能 +5 级」保全 1 代语义）。读级统一走 Settle.skillLvOf(state, m, key)。
//   ② 1 代 18 个技能芯片里，行星工业 / 索敌 在本作**没有对应技能**（行星是采集装置机制、
//      命中是数值不是技能），改做两条独立 10 分钟 buff：
//        行星工业 → 「行星采集装置产出 ×1.10」
//        索敌     → 「全武器命中 +10 点」（与科技树 hitBonus 同一加性位）
//      权重均保留 6，奖池总权重与 1 代一致 = 128。
//   其余 16 条按「本作有的技能」合并：舰船/装备/增效剂工程 → manufacture(18)、
//      护盾/装甲/舰体 + 防御 → defense(24)，单技能各 6，合计 96。
//
// 与 1 代一致的硬口径：
//   · 抽奖权重：技能 96 / 催化 15 / 词条 5 = 128；双生每级 1%（满 5%），消耗第 2 片。
//   · 批量上限 ×5/×10/×25（inv_dec_bulk），满 3 级解锁自动解码协议（inv_dec_auto）。
//   · 自动解码只解**新掉落**，不动存量；默认关。
//   · 技能芯片 +5 级持续 10 分钟，重复激活只刷新 endAt、不叠加。
//   · 强化催化芯片：成功率 +10%（钳到 0.90 上限），**成功才消耗**（1 代 actions.js:1903-1914）。
//   · 词条芯片：中奖时当场抽一个词条系列并记账；强化时用它 ⇒ 词条必为该系列 + 品质必卓越。
//
// RNG：解码 / 掉落都是玩家主动或战斗事件，不是 tick 结算，照 1 代用 Math.random，
//      并统一支持 opts.rng 注入（探针复现用），与 rig-enhance 同一先例。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Chips = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Chips = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- 1 代真值常量 ----
  const SOURCE = "chip_unknown";        // 未知的潜能芯片
  const CATALYST = "chip_cat";          // 强化催化芯片
  const AFFIX = "chip_affix";           // 高级词条芯片（系列记账走 state.chips.affix）
  const SKILL_PREFIX = "chip_sk_";      // 技能模块：chip_sk_<skillKey>
  const BUFF_PLANET = "chip_buff_planet";     // 行星工业（本作 → 采集装置产出）
  const BUFF_TARGET = "chip_buff_targeting";  // 索敌（本作 → 全武器命中）
  const SKILL_LEVELS = 5;               // 1 代 SKILL_BUFF_AMOUNT
  const SKILL_MS = 10 * 60 * 1000;      // 1 代 SKILL_BUFF_DURATION_MS
  const BUFF_MS = 10 * 60 * 1000;       // 行星 / 索敌同档
  const PLANET_MULT = 1.10;             // 采集装置产出 ×1.10（≈ 技能 +5 级 × 2%/级）
  const TARGET_HIT = 10;                // 命中 +10 点（≈ 技能 +5 级 × 2 点/级）
  const CHIP_DROP_ELITE = 0.03;         // 1 代精英怪 3%
  const CHIP_DROP_BOSS = 0.20;          // 1 代首领 20%
  const MILE_DOUBLE_PER_LV = 0.01;      // 双生解码 1%/级
  const BULK_CAPS = Object.freeze([5, 10, 25]);   // inv_dec_bulk 三级上限

  function W() { return (typeof window !== "undefined") ? window : null; }
  function _Tech() {
    const w = W();
    return (w && w.NSK && w.NSK.Engine) ? (w.NSK.Engine.Tech || null) : null;
  }
  function techLv(state, id) {
    const T = _Tech();
    if (!T || !T.levelOf) return 0;
    return Math.max(0, Number(T.levelOf(state, id)) || 0);
  }
  // 2 代没有 ResourceRegistry：库存是 state.res 计数表（键必须登记进 Resources.ALL，否则读档被清洗）。
  function bag(state) { return state.res || (state.res = {}); }
  function resOf(state, id) { const n = Number(bag(state)[id]); return (isFinite(n) && n > 0) ? n : 0; }
  function resGain(state, id, n) { const b = bag(state); b[id] = resOf(state, id) + Math.max(0, Number(n) || 0); }
  function resTake(state, id, n) {
    const b = bag(state); const q = Math.max(0, Number(n) || 0);
    if (resOf(state, id) < q) return false;
    b[id] = resOf(state, id) - q;
    return true;
  }
  function _RE() {
    const w = W();
    return (w && w.NSK && w.NSK.Engine) ? (w.NSK.Engine.RigEnhance || null) : null;
  }

  // ----------------------------------------------------------------
  //  状态（幂等清洗；不升 STATE_VERSION，additive）
  // ----------------------------------------------------------------
  function ensure(state) {
    if (!state) return null;
    if (!state.skillBuffs || typeof state.skillBuffs !== "object" || Array.isArray(state.skillBuffs)) {
      state.skillBuffs = {};
    }
    const c = state.chips;
    if (!c || typeof c !== "object" || Array.isArray(c)) state.chips = {};
    const s = state.chips;
    if (typeof s.decodes !== "number" || !isFinite(s.decodes) || s.decodes < 0) s.decodes = 0;
    if (!s.affix || typeof s.affix !== "object" || Array.isArray(s.affix)) s.affix = {};
    if (!s.buffs || typeof s.buffs !== "object" || Array.isArray(s.buffs)) s.buffs = {};
    if (typeof s.auto !== "boolean") s.auto = false;
    for (const k in s.affix) {
      if (!Object.prototype.hasOwnProperty.call(s.affix, k)) continue;
      const n = Math.floor(Number(s.affix[k]) || 0);
      if (n > 0) s.affix[k] = n; else delete s.affix[k];
    }
    for (const k in state.skillBuffs) {
      if (!Object.prototype.hasOwnProperty.call(state.skillBuffs, k)) continue;
      const b = state.skillBuffs[k];
      if (!b || typeof b !== "object" || !(Number(b.endAt) > 0)) { delete state.skillBuffs[k]; continue; }
      b.levels = Math.max(0, Math.floor(Number(b.levels) || 0));
      b.endAt = Number(b.endAt);
    }
    return s;
  }

  // ----------------------------------------------------------------
  //  奖池（权重逐值守恒 128）
  // ----------------------------------------------------------------
  const POOL = Object.freeze([
    { id: SKILL_PREFIX + "mining", type: "skill", skill: "mining", weight: 6 },
    { id: SKILL_PREFIX + "gas", type: "skill", skill: "gas", weight: 6 },
    { id: SKILL_PREFIX + "archaeology", type: "skill", skill: "archaeology", weight: 6 },
    { id: SKILL_PREFIX + "refine", type: "skill", skill: "refine", weight: 6 },
    { id: SKILL_PREFIX + "manufacture", type: "skill", skill: "manufacture", weight: 18 },  // 舰船+装备+增效剂工程
    { id: SKILL_PREFIX + "combatLaser", type: "skill", skill: "combatLaser", weight: 6 },
    { id: SKILL_PREFIX + "combatTurret", type: "skill", skill: "combatTurret", weight: 6 },
    { id: SKILL_PREFIX + "missile", type: "skill", skill: "missile", weight: 6 },
    { id: SKILL_PREFIX + "defense", type: "skill", skill: "defense", weight: 24 },          // 防御+护盾+装甲+舰体
    { id: SKILL_PREFIX + "piloting", type: "skill", skill: "piloting", weight: 6 },
    { id: SKILL_PREFIX + "capacitor", type: "skill", skill: "capacitor", weight: 6 },
    { id: BUFF_PLANET, type: "planet", weight: 6 },
    { id: BUFF_TARGET, type: "targeting", weight: 6 },
    { id: CATALYST, type: "catalyst", weight: 15 },
    { id: AFFIX, type: "affix", weight: 5 },
  ]);
  const POOL_WEIGHT = POOL.reduce((s, p) => s + p.weight, 0);   // 128

  function byId(id) { return POOL.find(p => p.id === id) || null; }
  function skillKeys() { return POOL.filter(p => p.type === "skill").map(p => p.skill); }

  function pickWeighted(rng) {
    let roll = (typeof rng === "function" ? rng() : Math.random()) * POOL_WEIGHT;
    for (const p of POOL) { roll -= p.weight; if (roll < 0) return p; }
    return POOL[POOL.length - 1];
  }

  // ----------------------------------------------------------------
  //  发奖（不扣源芯片；由 decode 统一扣）
  // ----------------------------------------------------------------
  function award(state, p, rng) {
    const out = { prizeId: p.id, prizeType: p.type, skill: p.skill || null, series: null };
    if (p.type === "affix") {
      // 1 代：中奖牌 → 当场随机抽一个改装件词条系列，记账；品质恒卓越。
      const RE = _RE();
      const list = (RE && RE.rigAffixSeries) ? RE.rigAffixSeries() : [];
      const chosen = list.length ? list[Math.floor((typeof rng === "function" ? rng() : Math.random()) * list.length) || 0] : null;
      const series = chosen ? chosen.series : "";
      if (series) state.chips.affix[series] = (state.chips.affix[series] || 0) + 1;
      resGain(state, AFFIX, 1);
      out.series = series || null;
      out.seriesLabel = chosen ? (chosen.label || series) : null;
      return out;
    }
    resGain(state, p.id, 1);
    return out;
  }

  function decodeOne(state, opts) {
    if (!state) return { ok: false, reason: "NO_STATE" };
    ensure(state);
    if (resOf(state, SOURCE) < 1) return { ok: false, reason: "NO_CHIP" };
    const rng = (opts && typeof opts.rng === "function") ? opts.rng : Math.random;
    resTake(state, SOURCE, 1);
    const first = award(state, pickWeighted(rng), rng);
    // 双生解码（inv_dec_double）：每级 1%，额外消耗 1 片再抽 1 次；存量不足则跳过，绝不凭空造片。
    let second = null;
    const dl = techLv(state, "inv_dec_double");
    if (dl > 0 && resOf(state, SOURCE) >= 1 && rng() < MILE_DOUBLE_PER_LV * dl) {
      resTake(state, SOURCE, 1);
      second = award(state, pickWeighted(rng), rng);
    }
    state.chips.decodes += (second ? 2 : 1);
    return { ok: true, prize: first, second: second };
  }

  // 批量解码：opts.limit = 芯片上限（inv_dec_bulk 等级给 5/10/25；未解锁时只允许单次解码）。
  function bulkCap(state) {
    const lv = techLv(state, "inv_dec_bulk");
    return lv > 0 ? BULK_CAPS[Math.min(BULK_CAPS.length, lv) - 1] : 1;
  }
  function decodeAll(state, opts) {
    if (!state) return { ok: false, reason: "NO_STATE" };
    ensure(state);
    const rng = (opts && typeof opts.rng === "function") ? opts.rng : Math.random;
    const cap = (opts && Number(opts.limit) > 0) ? Number(opts.limit) : bulkCap(state);
    let times = 0, chips = 0;
    while (times < cap && resOf(state, SOURCE) >= 1) {
      const r = decodeOne(state, { rng: rng });
      if (!r.ok) break;
      times += 1;
      chips += (r.second ? 2 : 1);
    }
    return { ok: true, times: times, chips: chips, cap: cap };
  }

  // 自动解码协议（inv_dec_auto）：只解**新掉落**，存量不动；默认关。
  function isAutoUnlocked(state) { return techLv(state, "inv_dec_auto") >= 1; }
  function isAutoEnabled(state) {
    ensure(state);
    return isAutoUnlocked(state) && !!state.chips.auto;
  }
  function setAutoEnabled(state, on) {
    ensure(state);
    if (!isAutoUnlocked(state)) return false;
    state.chips.auto = !!on;
    return state.chips.auto;
  }

  // ----------------------------------------------------------------
  //  技能临时等级（全团，10 分钟）
  // ----------------------------------------------------------------
  function grantSkillBuff(state, key, nowMs) {
    if (!state || !key) return { ok: false };
    ensure(state);
    const now = (nowMs > 0) ? nowMs : Date.now();
    const endAt = now + SKILL_MS;
    const cur = state.skillBuffs[key];
    // 不叠时长：只把 endAt 拉满（1 代 activateSkillBuff 同口径）。
    state.skillBuffs[key] = { endAt: endAt, levels: SKILL_LEVELS };
    return { ok: true, endAt: endAt, levels: SKILL_LEVELS, refreshed: !!cur };
  }
  function buffLevelsOf(state, key, nowMs) {
    if (!state || !state.skillBuffs) return 0;
    const b = state.skillBuffs[key];
    if (!b || !(Number(b.endAt) > 0)) return 0;
    const now = (nowMs > 0) ? nowMs : Date.now();
    if (now >= b.endAt) return 0;
    return Math.max(0, Math.floor(Number(b.levels) || 0));
  }
  function buffRemainingSec(state, key, nowMs) {
    const b = state && state.skillBuffs ? state.skillBuffs[key] : null;
    if (!b) return 0;
    const now = (nowMs > 0) ? nowMs : Date.now();
    return Math.max(0, Math.ceil((Number(b.endAt) - now) / 1000));
  }
  // 清理过期 buff（读档 / 结算时调；幂等）
  function pruneExpired(state, nowMs) {
    if (!state || !state.skillBuffs) return 0;
    const now = (nowMs > 0) ? nowMs : Date.now();
    let n = 0;
    for (const k in state.skillBuffs) {
      const b = state.skillBuffs[k];
      if (!b || !(Number(b.endAt) > now)) { delete state.skillBuffs[k]; n += 1; }
    }
    return n;
  }

  // 使用一个技能模块芯片：扣 1 片 → 全团 +5 级 / 10 分钟
  function useSkillChip(state, skillKey, nowMs) {
    if (!state || !skillKey) return { ok: false, reason: "BAD_ARGS" };
    ensure(state);
    const id = SKILL_PREFIX + skillKey;
    if (!byId(id)) return { ok: false, reason: "NO_SUCH_CHIP" };
    if (resOf(state, id) < 1) return { ok: false, reason: "NO_CHIP" };
    resTake(state, id, 1);
    const g = grantSkillBuff(state, skillKey, nowMs);
    return { ok: true, endAt: g.endAt, levels: g.levels, refreshed: g.refreshed };
  }

  // ----------------------------------------------------------------
  //  行星工业 / 索敌 两条独立 buff
  // ----------------------------------------------------------------
  function grantStatBuff(state, kind, nowMs) {
    if (!state || (kind !== "planet" && kind !== "targeting")) return { ok: false };
    ensure(state);
    const now = (nowMs > 0) ? nowMs : Date.now();
    state.chips.buffs[kind] = { endAt: now + BUFF_MS };
    return { ok: true, endAt: state.chips.buffs[kind].endAt };
  }
  function statBuffActive(state, kind, nowMs) {
    const b = state && state.chips && state.chips.buffs ? state.chips.buffs[kind] : null;
    if (!b || !(Number(b.endAt) > 0)) return false;
    const now = (nowMs > 0) ? nowMs : Date.now();
    return now < b.endAt;
  }
  function planetMult(state, nowMs) { return statBuffActive(state, "planet", nowMs) ? PLANET_MULT : 1; }
  function hitAdd(state, nowMs) { return statBuffActive(state, "targeting", nowMs) ? TARGET_HIT : 0; }
  function useStatChip(state, kind, nowMs) {
    if (!state) return { ok: false, reason: "NO_STATE" };
    ensure(state);
    const id = kind === "planet" ? BUFF_PLANET : (kind === "targeting" ? BUFF_TARGET : null);
    if (!id) return { ok: false, reason: "BAD_KIND" };
    if (resOf(state, id) < 1) return { ok: false, reason: "NO_CHIP" };
    resTake(state, id, 1);
    return grantStatBuff(state, kind, nowMs);
  }

  // ----------------------------------------------------------------
  //  词条芯片记账（给 RigEnhance 消费）
  // ----------------------------------------------------------------
  function affixStock(state, series) {
    ensure(state);
    return Math.max(0, Math.floor(Number(state.chips.affix[series] || 0)));
  }
  function affixTotal(state) {
    ensure(state);
    let n = 0;
    for (const k in state.chips.affix) n += state.chips.affix[k];
    return n;
  }
  // 取一张指定系列的词条芯片（返回 true = 已扣）。调用方负责「成功后才扣」的两段式。
  function takeAffixChip(state, series) {
    ensure(state);
    if (affixStock(state, series) < 1) return false;
    if (resOf(state, AFFIX) < 1) return false;
    if (state.chips.affix[series] <= 1) delete state.chips.affix[series];
    else state.chips.affix[series] -= 1;
    resTake(state, AFFIX, 1);
    return true;
  }

  // ----------------------------------------------------------------
  //  掉落（战斗）：1 代每击杀判定，本作 combat 是闭式波次，按「该波编队构成」折算等价概率，
  //  再按整场波数取期望（O(1)，不逐敌循环）。expChips = 精英×0.03 + 首领×0.20。
  // ----------------------------------------------------------------
  function chipsFromKills(eliteKills, bossKills) {
    const e = Math.max(0, Number(eliteKills) || 0);
    const b = Math.max(0, Number(bossKills) || 0);
    return e * CHIP_DROP_ELITE + b * CHIP_DROP_BOSS;
  }
  // 期望值 → 整数发放（整数部分直接给，小数部分掷一次；在线离线同种子同结果由调用方保证）
  function settleExpected(state, expected, rng) {
    const lam = Math.max(0, Number(expected) || 0);
    if (lam <= 0) return 0;
    const whole = Math.floor(lam);
    const frac = lam - whole;
    let n = whole;
    if (frac > 0 && (typeof rng === "function" ? rng() : Math.random()) < frac) n += 1;
    if (n > 0) resGain(state, SOURCE, n);
    return n;
  }

  return {
    SOURCE, CATALYST, AFFIX, SKILL_PREFIX, BUFF_PLANET, BUFF_TARGET,
    SKILL_LEVELS, SKILL_MS, BUFF_MS, PLANET_MULT, TARGET_HIT,
    CHIP_DROP_ELITE, CHIP_DROP_BOSS, BULK_CAPS,
    POOL, POOL_WEIGHT, byId, skillKeys,
    ensure, resOf, resGain, resTake, pickWeighted, decodeOne, decodeAll, bulkCap,
    isAutoUnlocked, isAutoEnabled, setAutoEnabled,
    grantSkillBuff, buffLevelsOf, buffRemainingSec, pruneExpired, useSkillChip,
    grantStatBuff, statBuffActive, planetMult, hitAdd, useStatChip,
    affixStock, affixTotal, takeAffixChip,
    chipsFromKills, settleExpected,
  };
});
