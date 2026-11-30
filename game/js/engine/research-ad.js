// ================================================================
// 深空星疆 —— Engine.ResearchAd：科研工时广告（「认知萃取」）
// ----------------------------------------------------------------
// 1 代正本：`EVE-IDLE/js/systems/research-ad.js`。本作适配：
//   · 额度池走 `Engine.AdBuff`（与脑突触加速共用 20 次/日，玩家需取舍）；
//   · 发奖落点 = `Engine.Tech.addResearchHours(state, 3600)`（本作科技树是真实时间队列）；
//   · 广告平台走 `window.showRewardedAd("rewarded_default", ...)`，本作默认 noop + debug 模拟。
// ⚠️ 发奖时机只有一个：广告 `isEnded === true`（由 ad-service 保证只在 onReward 回调里）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.ResearchAd = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.ResearchAd = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const REWARD_SECONDS = 3600;   // 每看完一次广告 +1 小时（research-ad.js:23）

  function E() { return (typeof window !== "undefined" && window.NSK) ? window.NSK.Engine : null; }
  function Ad() { const e = E(); return e ? e.AdBuff : null; }
  function Tech() { const e = E(); return e ? e.Tech : null; }

  function canWatch(state, atTime) {
    const A = Ad();
    return !!(A && A.canUse && A.canUse(state, atTime));
  }

  function dailyOf(state) {
    const A = Ad();
    if (!A || !A.status) return { count: 0, cap: 0, remaining: 0 };
    const s = A.status(state);
    return { count: s.dailyCount, cap: s.dailyCap, remaining: s.dailyRemaining };
  }

  // 直接发放（debug 模拟 / 兜底）：存银行 + 扣额度
  function grantDirect(state, atTime) {
    const A = Ad(), T = Tech();
    if (!A || !T || !T.addResearchHours) return { ok: false, reason: "no-tech" };
    if (!A.canUse(state, atTime)) return { ok: false, reason: "quota" };
    const r = T.addResearchHours(state, REWARD_SECONDS);
    if (!r || !r.ok) return { ok: false, reason: (r && r.reason) || "add-failed" };
    A.consume(state, atTime);
    return { ok: true, seconds: REWARD_SECONDS, bankSeconds: r.bankSeconds };
  }

  // 主入口：看完广告发奖。handlers: { onGranted(sec), onSkip(), onError(err), onLimit(reason) }
  function watch(state, handlers) {
    handlers = handlers || {};
    if (!canWatch(state)) {
      const s = dailyOf(state);
      const reason = (s.count >= s.cap) ? "daily-cap" : "interval";
      if (typeof handlers.onLimit === "function") handlers.onLimit(reason);
      return { ok: false, reason: "not-allowed" };
    }
    if (typeof window === "undefined" || typeof window.showRewardedAd !== "function") {
      if (typeof handlers.onError === "function") handlers.onError(new Error("广告功能未就绪"));
      return { ok: false, reason: "no-ad-service" };
    }
    return window.showRewardedAd("rewarded_default", {
      onReward() {
        const r = grantDirect(state);
        if (r.ok) { if (typeof handlers.onGranted === "function") handlers.onGranted(r.seconds); }
        else if (typeof handlers.onError === "function") handlers.onError(new Error("发放失败：" + r.reason));
      },
      onSkip() { if (typeof handlers.onSkip === "function") handlers.onSkip(); },
      onError(err) { if (typeof handlers.onError === "function") handlers.onError(err); }
    });
  }

  return { REWARD_SECONDS, canWatch, dailyOf, grantDirect, watch };
});
