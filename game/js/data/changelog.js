// ================================================================
// 深空星疆 —— Data.Changelog：版本号 + 玩家可见更新日志（Release Notes）
// 参考 1 代 js/data/changelog.js：数据驱动、最新版排在最前，设置面板读取渲染。
//   · VERSION：当前版本号，设置面板「关于 · 当前版本」唯一真源（展示为 Ver0.7）。
//   · LOG：按时间倒序，每条 { date, items[] }；date 即该版条目标题，items 为更新内容。
//   · 新增版本时在 LOG 头部追加一项并改 VERSION 即可，UI 不用动。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Changelog = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Changelog = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = "0.7";
  const LOG = [
    { date: "2026-12-22", items: ["正式上线"] },
  ];

  return { VERSION, LOG };
});
