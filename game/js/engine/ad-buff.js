// ================================================================
// 深空星疆 —— Engine.AdBuff：脑突触加速（广告激励）系统
// ----------------------------------------------------------------
// 1 代正本：`EVE-IDLE/js/systems/ad-buff.js`（403 行）。本作照生效版搬，差异只有三处：
//   ① 不做 Steam `cerebralSlot` 槽位（用户 2026-11-30 决策 6：暂不做）；
//   ② 状态挂在 `state.adBuffs` / `state.adQuota`（1 代是 gameState 上的同名对象）；
//   ③ 时间一律显式传入（`atTime`），供离线结算复用 —— 1 代离线也是这样取单点。
//
// ⚠️ 本模块**不含任何广告 SDK 调用**：平台调用只在 `js/core/ad-service.js` 里。
// ⚠️ 纯乘区、不掷骰：离线 O(1) 不受影响（见方案定稿 §9）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.AdBuff = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.AdBuff = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- 数值（1 代原值，除 DAILY_CAP 按用户 12-22 定案上调）----
  const MULTIPLIER = 1.3;                     // 独立乘区（ad-buff.js:17）
  const LARGE_MS = 30 * 60 * 1000;            // 大型提取剂 30 分钟（:19）
  const SMALL_MS = 5 * 60 * 1000;             // 小型提取剂 5 分钟（:20）
  const DAILY_CAP = 30;                       // 每日共享额度：1 代原值 20，用户定案 30（12-22）
  const INTERVAL_MS = 60 * 1000;               // 最小间隔（:14）

  function now_(atTime) {
    return (typeof atTime === "number" && isFinite(atTime)) ? atTime : Date.now();
  }

  function touch(state) {
    if (state && typeof state === "object") state._dirty = true;
  }

  // ---- 状态容器 ----
  function ensure(state) {
    if (!state || typeof state !== "object") return null;
    if (!state.adBuffs || typeof state.adBuffs !== "object" || Array.isArray(state.adBuffs)) {
      state.adBuffs = { cerebralPlasma: 0, pausedAt: 0, extractors: { large: 0, small: 0 } };
    }
    const b = state.adBuffs;
    if (!isFinite(Number(b.cerebralPlasma)) || Number(b.cerebralPlasma) < 0) b.cerebralPlasma = 0;
    if (!isFinite(Number(b.pausedAt)) || Number(b.pausedAt) < 0) b.pausedAt = 0;
    if (!b.extractors || typeof b.extractors !== "object" || Array.isArray(b.extractors)) {
      b.extractors = { large: 0, small: 0 };
    }
    if (!isFinite(Number(b.extractors.large)) || Number(b.extractors.large) < 0) b.extractors.large = 0;
    if (!isFinite(Number(b.extractors.small)) || Number(b.extractors.small) < 0) b.extractors.small = 0;
    if (!state.adQuota || typeof state.adQuota !== "object" || Array.isArray(state.adQuota)) {
      state.adQuota = { dailyDate: "", dailyCount: 0, lastWatchAt: 0 };
    }
    const q = state.adQuota;
    if (typeof q.dailyDate !== "string") q.dailyDate = "";
    if (!isFinite(Number(q.dailyCount)) || Number(q.dailyCount) < 0) q.dailyCount = 0;
    if (!isFinite(Number(q.lastWatchAt)) || Number(q.lastWatchAt) < 0) q.lastWatchAt = 0;
    return b;
  }

  // ---- 增益状态 ----
  // 当前乘区（1.3 或 1.0）。atTime 供离线结算传虚拟时间戳。
  function multiplier(state, atTime) {
    const b = ensure(state);
    if (!b) return 1;
    const end = Number(b.cerebralPlasma) || 0;
    if (b.pausedAt) return 1;                        // 暂停不享增益
    return end > now_(atTime) ? MULTIPLIER : 1;
  }

  // 剩余毫秒（暂停时返回冻结剩余）
  function remainingMs(state, atTime) {
    const b = ensure(state);
    if (!b) return 0;
    const end = Number(b.cerebralPlasma) || 0;
    if (end <= 0) return 0;
    const ref = b.pausedAt ? Number(b.pausedAt) : now_(atTime);
    return Math.max(0, end - ref);
  }

  function isPaused(state) {
    const b = ensure(state);
    return !!(b && b.pausedAt);
  }

  function isActive(state, atTime) {
    return multiplier(state, atTime) > 1;
  }

  // 激活/刷新（照 1 代：覆盖写而非叠加，不会变 60 分钟）
  function activate(state, durMs, atTime) {
    const b = ensure(state);
    if (!b) return 0;
    const dur = Number(durMs) > 0 ? Number(durMs) : LARGE_MS;
    b.cerebralPlasma = now_(atTime) + dur;
    b.pausedAt = 0;
    touch(state);
    return dur;
  }

  // 暂停：仅生效中才允许，剩余冻结
  function pause(state, atTime) {
    const b = ensure(state);
    if (!b) return false;
    const t = now_(atTime);
    if ((Number(b.cerebralPlasma) || 0) <= t) return false;
    if (b.pausedAt) return false;
    b.pausedAt = t;
    touch(state);
    return true;
  }

  // 继续：把暂停期间流逝的时间补回结束戳，剩余不变
  function resume(state, atTime) {
    const b = ensure(state);
    if (!b || !b.pausedAt) return false;
    const t = now_(atTime);
    const pausedAt = Number(b.pausedAt) || t;
    const end = Number(b.cerebralPlasma) || 0;
    b.cerebralPlasma = Math.max(end, pausedAt) + (t - pausedAt);
    b.pausedAt = 0;
    touch(state);
    return true;
  }

  // ---- 提取剂 ----
  function extractors(state) {
    const b = ensure(state);
    return b ? { large: Number(b.extractors.large) || 0, small: Number(b.extractors.small) || 0 } : { large: 0, small: 0 };
  }

  function addExtractor(state, type, n) {
    const b = ensure(state);
    if (!b) return false;
    const key = (type === "small") ? "small" : "large";
    const add = Number(n);
    b.extractors[key] = Math.max(0, (Number(b.extractors[key]) || 0) + (isFinite(add) ? add : 0));
    touch(state);
    return true;
  }

  function totalExtractorMs(state) {
    const c = extractors(state);
    return c.large * LARGE_MS + c.small * SMALL_MS;
  }

  // 注入全部：累加进结束戳（暂停时累加进冻结剩余并保持暂停），清空库存
  function injectAll(state, atTime) {
    const b = ensure(state);
    if (!b) return 0;
    const total = totalExtractorMs(state);
    if (total <= 0) return 0;
    if (b.pausedAt) {
      b.cerebralPlasma = (Number(b.cerebralPlasma) || 0) + total;
    } else {
      const t = now_(atTime);
      const end = Number(b.cerebralPlasma) || 0;
      b.cerebralPlasma = (end > t ? end : t) + total;
    }
    b.extractors = { large: 0, small: 0 };
    touch(state);
    return total;
  }

  // ---- 每日共享额度池 ----
  // UTC+8 当日 key，跨天自动归零（ad-buff.js:231-238）
  function dailyKey(date) {
    const d = date || new Date();
    const utc8 = new Date(d.getTime() + 8 * 3600 * 1000);
    const y = utc8.getUTCFullYear();
    const m = String(utc8.getUTCMonth() + 1).padStart(2, "0");
    const day = String(utc8.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function dailyUsed(state, atTime) {
    const b = ensure(state);
    if (!b) return 0;
    const q = state.adQuota;
    if (q.dailyDate !== dailyKey(new Date(now_(atTime)))) return 0;
    return Math.min(DAILY_CAP, Number(q.dailyCount) || 0);
  }

  function dailyRemaining(state, atTime) {
    return Math.max(0, DAILY_CAP - dailyUsed(state, atTime));
  }

  function lastWatchAt(state) {
    const b = ensure(state);
    return b ? (Number(state.adQuota.lastWatchAt) || 0) : 0;
  }

  function canUse(state, atTime) {
    const b = ensure(state);
    if (!b) return false;
    const t = now_(atTime);
    if (t - (Number(state.adQuota.lastWatchAt) || 0) < INTERVAL_MS) return false;
    return dailyUsed(state, t) < DAILY_CAP;
  }

  function consume(state, atTime) {
    const b = ensure(state);
    if (!b) return false;
    const t = now_(atTime);
    const q = state.adQuota;
    const key = dailyKey(new Date(t));
    if (q.dailyDate !== key) { q.dailyDate = key; q.dailyCount = 0; }
    q.dailyCount = (Number(q.dailyCount) || 0) + 1;
    q.lastWatchAt = t;
    touch(state);
    return true;
  }

  // 看完一次广告的统一发奖：大型提取剂 +1 + 消耗额度。返回 { ok, large }
  function grantLargeFromAd(state, atTime) {
    if (!canUse(state, atTime)) return { ok: false, reason: "quota" };
    addExtractor(state, "large", 1);
    consume(state, atTime);
    return { ok: true, large: extractors(state).large };
  }

  // 状态快照（供 UI）
  function status(state, atTime) {
    const t = now_(atTime);
    const b = ensure(state);
    const ex = extractors(state);
    return {
      multiplier: multiplier(state, t),
      active: isActive(state, t),
      paused: isPaused(state),
      remainingMs: remainingMs(state, t),
      extractors: ex,
      totalExtractorMs: totalExtractorMs(state),
      dailyCount: dailyUsed(state, t),
      dailyCap: DAILY_CAP,
      dailyRemaining: dailyRemaining(state, t),
      canWatch: canUse(state, t),
      minIntervalMs: INTERVAL_MS,
      largeMs: LARGE_MS,
      smallMs: SMALL_MS
    };
  }

  return {
    MULTIPLIER, LARGE_MS, SMALL_MS, DAILY_CAP, INTERVAL_MS,
    ensure, multiplier, remainingMs, isPaused, isActive,
    activate, pause, resume,
    extractors, addExtractor, totalExtractorMs, injectAll,
    dailyKey, dailyUsed, dailyRemaining, lastWatchAt, canUse, consume,
    grantLargeFromAd, status
  };
});
