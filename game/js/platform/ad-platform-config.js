/* ================================================================
   ad-platform-config.js — 广告平台配置（本作「深空星疆」）

   与 1 代（EVE-IDLE/js/platform/ad-platform-config.js）结构一致，只改广告位表：
   推广位来源：TapTap MCP check_ads_status（2026-12-20，app_id 1022880「深空放置2：军团」）
     竖屏位 type=2 = 1065042（游戏方向=竖屏，业务实际使用 rewarded_default）
     横屏位 type=1 = 1065044（备用 rewarded_landscape）
   ⚠️ 推广位 ID 是账号级共享（音速工业 432323 下 5 个 app 通用），非本作专属。
   平台未接入（file:// / 普通浏览器无 window.tap）→ provider 回退 noop，
   UI 仍显示广告入口但不发奖（debugAd=1 时走模拟）。

   设计纪律（照 1 代）：
   - 不修改 state / 存档 / skills。
   - 不调用 SDK（仅只读探测 window.tap 是否存在）。
   - 不创建定时器，不发网络请求。
   ================================================================ */
(function (root) {
  "use strict";

  // ---- 聚合广告位：本地 slotKey -> TapTap adUnitId ----
  const TAPTAP_AD_SLOTS = Object.freeze({
    // 激励视频默认位（竖屏，type=2）：MCP check_ads_status 核验
    rewarded_default: "1065042",
    // 横屏激励视频位（备用，type=1）
    rewarded_landscape: "1065044"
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
