/* ================================================================
   ad-platform-config.js — 广告平台配置（本作「深空星疆」）

   与 1 代（EVE-IDLE/js/platform/ad-platform-config.js）结构一致，只改广告位表：
   ⚠️ 本作**尚未申请任何 TapTap 推广位**，TAPTAP_AD_SLOTS 全部留空字符串。
      空串 → resolveAdUnitId() 返回 null → isSlotConfigured() 为 false
      → TaptapAdProvider 即使被选中也会拒绝展示，业务层回到 debug 模拟。
      等本作在 Dirichlet 建好推广位后，只改这里的两个字符串即可。

   设计纪律（照 1 代）：
   - 不修改 state / 存档 / skills。
   - 不调用 SDK（仅只读探测 window.tap 是否存在）。
   - 不创建定时器，不发网络请求。
   ================================================================ */
(function (root) {
  "use strict";

  // ---- 聚合广告位：本地 slotKey -> TapTap adUnitId ----
  const TAPTAP_AD_SLOTS = Object.freeze({
    // 激励视频默认位（竖屏）：留空 = 未申请
    rewarded_default: "",
    // 横屏激励视频位（备用）
    rewarded_landscape: ""
  });

  const AD_PLACEHOLDER_PREFIX = "__TAPTAP_";

  function isPlaceholderAdUnitId(id) {
    return typeof id === "string" && id.indexOf(AD_PLACEHOLDER_PREFIX) === 0;
  }

  function resolveAdUnitId(slotKey) {
    if (!slotKey || typeof slotKey !== "string") return null;
    const id = TAPTAP_AD_SLOTS[slotKey];
    if (!id || typeof id !== "string") return null;
    if (id.trim() === "" || isPlaceholderAdUnitId(id)) return null;
    return id;
  }

  // 平台能力探测（只读，不调用 SDK）
  function detectTapTapAvailable() {
    try {
      const tap = (typeof window !== "undefined") ? window.tap : null;
      if (!tap) return false;
      if (typeof tap.createRewardedVideoAd !== "function") return false;
      // 有 tap 但没配广告位 → 视为不可用，避免 provider 反复创建失败
      return resolveAdUnitId("rewarded_default") !== null;
    } catch (e) {
      return false;
    }
  }

  function isSlotConfigured(slotKey) {
    return resolveAdUnitId(slotKey) !== null;
  }

  const api = {
    TAPTAP_AD_SLOTS,
    AD_PLACEHOLDER_PREFIX,
    isPlaceholderAdUnitId,
    resolveAdUnitId,
    detectTapTapAvailable,
    isSlotConfigured
  };

  root.AdPlatformConfig = api;
  if (typeof window !== "undefined") window.AdPlatformConfig = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
