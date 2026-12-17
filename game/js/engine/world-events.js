// ================================================================
// 深空星疆 —— Engine.WorldEvents：Layer B 全局事件世界时钟（2A 原型）
// ----------------------------------------------------------------
// 独立时钟：state.worldClock.nextAt；独立 rng 盐 0xB0B，与活动事件 0xA11E+mi 互不干扰。
// 独立预算：MAX_GLOBAL_PER_SETTLE=1，不挤占活动事件的逐成员日预算。
// 离线补偿：错过的触发点最多补 OFFLINE_CAP=3 次，其余直接推进时钟，防挂机刷。
// 无成员依赖：即便全员待命，世界事件照常触发。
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
  const MIN_DELAY = 180;
  const MAX_DELAY = 480;
  const SALT = 0xB0B;

  function rngOf(state, counter) {
    const Core = (typeof window !== "undefined" && window.NSK) ? window.NSK.Core : null;
    if (!Core || !Core.makeRng) return Math.random;
    let s = ((Number(state && state.rngSeed) || 0) ^ Math.imul(SALT, 0x9E3779B1)) >>> 0;
    s = (s ^ Math.imul(counter >>> 0, 0x85EBCA77)) >>> 0;
    return Core.makeRng(s);
  }
  function nextDelay(rng) {
    return MIN_DELAY + Math.floor(rng() * (MAX_DELAY - MIN_DELAY + 1));
  }
  function ensureClock(state, now) {
    if (!state.worldClock || typeof state.worldClock !== "object") state.worldClock = {};
    const wc = state.worldClock;
    if (typeof wc.counter !== "number") wc.counter = 0;
    if (typeof wc.fired !== "number") wc.fired = 0;
    if (typeof wc.nextAt !== "number" || !(wc.nextAt > 0)) wc.nextAt = now + nextDelay(rngOf(state, wc.counter++));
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
