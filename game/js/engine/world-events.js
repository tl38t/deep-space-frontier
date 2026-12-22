// ================================================================
// 深空星疆 —— Engine.WorldEvents：Layer B 全局事件世界时钟（2A 原型）
// ----------------------------------------------------------------
// 独立时钟：state.worldClock.nextAt；独立 rng 盐 0xB0B，与活动事件 0xA11E+mi 互不干扰。
// 独立预算：MAX_GLOBAL_PER_SETTLE=1，不挤占活动事件的逐成员日预算。
// 离线补偿：错过的触发点最多补 OFFLINE_CAP=3 次，其余直接推进时钟，防挂机刷。
// 无成员依赖：即便全员待命，世界事件照常触发。
// 2026-12-22：触发间隔改为约 24 小时（22~26h 抖动）。修复旧版 MIN/MAX=180/480 当毫秒用、
//   导致实际每 0.18~0.48 秒就触发一次的 bug；现在常量以秒定义，落钟时统一 ×1000 转毫秒。
//   加 wc.v 版本号：旧存档的坏 nextAt 只自愈一次，不会改版后立刻补触发。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.WorldEvents = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.WorldEvents = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_GLOBAL_PER_SETTLE = 1;
  const OFFLINE_CAP = 3;
  // 触发间隔：22~26 小时（中心 24h，±2h 抖动），单位秒；落钟时 ×1000 转毫秒。
  const MIN_DELAY = 22 * 3600;
  const MAX_DELAY = 26 * 3600;
  const CLOCK_VERSION = 2;
  const SALT = 0xB0B;

  function rngOf(state, counter) {
    const Core = (typeof window !== "undefined" && window.NSK) ? window.NSK.Core : null;
    if (!Core || !Core.makeRng) return Math.random;
    let s = ((Number(state && state.rngSeed) || 0) ^ Math.imul(SALT, 0x9E3779B1)) >>> 0;
    s = (s ^ Math.imul(counter >>> 0, 0x85EBCA77)) >>> 0;
    return Core.makeRng(s);
  }
  function nextDelay(rng) {
    // 返回毫秒：常量是秒，这里 ×1000；旧版漏乘导致 180~480 被当成毫秒，0.18~0.48 秒就触发。
    return (MIN_DELAY + Math.floor(rng() * (MAX_DELAY - MIN_DELAY + 1))) * 1000;
  }
  function ensureClock(state, now) {
    if (!state.worldClock || typeof state.worldClock !== "object") state.worldClock = {};
    const wc = state.worldClock;
    if (typeof wc.counter !== "number") wc.counter = 0;
    if (typeof wc.fired !== "number") wc.fired = 0;
    // 旧存档（v1）的 nextAt 是按错误单位落的坏值：自愈一次，重置到 now + 22~26h，
    // 避免改版后立刻补触发。新档直接写 v=2。
    if (wc.v !== CLOCK_VERSION) {
      wc.v = CLOCK_VERSION;
      wc.nextAt = now + nextDelay(rngOf(state, wc.counter++));
    } else if (typeof wc.nextAt !== "number" || !(wc.nextAt > 0)) {
      wc.nextAt = now + nextDelay(rngOf(state, wc.counter++));
    }
    return wc;
  }
  function tick(state, now) {
    if (!state || !(now > 0)) return { fired: 0, queued: 0, capped: 0 };
    const N = (typeof window !== "undefined" && window.NSK) ? window.NSK.Narrative : null;
    const S = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
    if (!N || !N.pickGlobal) return { fired: 0, queued: 0, capped: 0 };
    const wc = ensureClock(state, now);
    let fired = 0, queued = 0, capped = 0, placedTotal = 0;

    while (wc.nextAt <= now && placedTotal < MAX_GLOBAL_PER_SETTLE) {
      const rng = rngOf(state, wc.counter++);
      const ev = N.pickGlobal(rng, state, now);
      if (ev) {
        let placed = false;
        if (ev.options && ev.options.length) {
          if (S && S.enqueuePending) placed = S.enqueuePending(state, ev, null, now);
        } else {
          N.applyEvent(state, ev, null);
          placed = true;
        }
        if (placed) {
          if (N.markFired) N.markFired(state, ev, null, now);
          wc.fired++;
          placedTotal++;
          if (ev.options && ev.options.length) queued++; else fired++;
        }
      }
      wc.nextAt += nextDelay(rng);
    }
    // 离线补偿：超出预算/上限的触发点只推进时钟，不发事件
    while (wc.nextAt <= now && capped < OFFLINE_CAP) {
      wc.nextAt += nextDelay(rngOf(state, wc.counter++));
      capped++;
    }
    if (wc.nextAt <= now) wc.nextAt = now + nextDelay(rngOf(state, wc.counter++));
    return { fired, queued, capped };
  }

  return { tick, ensureClock, MAX_GLOBAL_PER_SETTLE, OFFLINE_CAP, MIN_DELAY, MAX_DELAY };
});
