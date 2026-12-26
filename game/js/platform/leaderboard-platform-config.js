/* ================================================================
   leaderboard-platform-config.js — 排行榜平台配置（本作「深空星疆」）

   参考 1 代（EVE-IDLE/js/platform/leaderboard-platform-config.js），只改榜表：
     · 17 个榜均于 2026-12-22 经 TapTap MCP create_leaderboard 在 app 1022880
       （深空放置2：军团）创建并自动发布（period=不重置 / numeric / desc / best）：
       聚合 5 + 技能单项 12（本作 12 项技能 = state.js SKILL_KEYS）。
     · 客户端 ID（字符串）→ 本地 boardId 映射；17 个经验榜已配置，战域 6 榜另见 TAPTAP_TOWER_IDS。

   设计纪律：
   - 不修改 state / 存档 / 技能。
   - 不直接调用 SDK（仅只读探测 window.tap 是否存在）。
   - 不创建定时器，不发网络请求。
   - 技能分类与 js/data/leaderboard.js 完全一致（聚合榜来源）。
   ================================================================ */
(function (root) {
  "use strict";

  // ---- 聚合榜：boardId -> TapTap 客户端排行榜 ID ----
  const TAPTAP_AGGREGATE_IDS = Object.freeze({
    "total":            "qhev1a3zgkjtfrm705", // 综合总经验 (db 34542)
    "combat.total":     "13hv49tmngwg7q3bbm", // 战斗总经验 (db 34543)
    "production.total": "y3ddpvlh8ttv9t0k0y", // 生产总经验 (db 34544)
    "gathering.total":  "d075i7jdiuexnmvswi", // 采集总经验 (db 34545)
    "research.total":   "oup2gcev4eiawwv0xm", // 科研总经验 (db 34546)
  });

  // ---- 技能单项榜：skillId -> TapTap 客户端排行榜 ID ----
  const TAPTAP_SKILL_IDS = Object.freeze({
    mining:            "yj431csokbdbaa0ydv", // 采矿 (db 34547)
    gas:               "fxq5z9qcizw7g9nm95", // 采气 (db 34548)
    archaeology:       "7zlb9m2m6ub0bwwmiz", // 考古 (db 34549)
    combatLaser:       "z90mwuyoh0jd8ux0mt", // 激光 (db 34550)
    combatTurret:      "vb1r9f49mtjfvbppxi", // 炮台 (db 34551)
    missile:           "v7puesxn0trin82t0g", // 导弹 (db 34552)
    defense:           "7l92sdx2gjfm8pexin", // 防御 (db 34553)
    refine:            "1wi2fcqrqa7nt9pylc", // 冶炼 (db 34554)
    manufacture:       "urbwefd41e0unlfhd7", // 制造 (db 34555)
    research:          "2w0x2kcy2jgmgncgmc", // 科研 (db 34556)
    capacitor:         "xvj3pv0kjtof081gid", // 电容管理 (db 34557)
    piloting:          "6ilfdtclqv1w625noo", // 驾驶 (db 34558)
  });

  const TAPTAP_PLACEHOLDER_PREFIX = "__TAPTAP_";

  // 分类归属（与 js/data/leaderboard.js 的 SKILLS[].category 一致）
  const SKILL_CATEGORY = Object.freeze({
    mining: "gathering", gas: "gathering", archaeology: "gathering",
    refine: "production", manufacture: "production",
    research: "research",
    combatLaser: "combat", combatTurret: "combat", missile: "combat",
    defense: "combat", capacitor: "combat", piloting: "combat",
  });

  function categoryOf(skillId) {
    return (SKILL_CATEGORY && SKILL_CATEGORY[skillId]) || "uncategorized";
  }

  // 本地 boardId -> TapTap 客户端排行榜 ID；返回 null 表示该 boardId 不应上报
  // 应用 1022880 · 永久数字榜，降序、最佳。只填客户端 ID，未配置则禁用。
  const TAPTAP_TOWER_IDS = Object.freeze({
    'tower:2:1': 'u9uvdvfacnq78nsi58', // 驱逐战域 · 单舰
    'tower:2:2': 'c79orsfu98eywxm6a8', // 驱逐战域 · 双舰
    'tower:2:3': 'yr46qeu1f2dyanwwbr', // 驱逐战域 · 三舰
    'tower:3:1': '81xysd80dd93iihl4g', // 巡洋战域 · 单舰
    'tower:3:2': 'mt39fzaghkk4oxbs4s', // 巡洋战域 · 双舰
    'tower:3:3': '19la5sckeu8rxbicv5', // 巡洋战域 · 三舰
  });
  function resolveTapTapLeaderboardId(boardId) {
    if (!boardId || typeof boardId !== "string") return null;
    if (boardId.startsWith('tower:')) {
      const id = TAPTAP_TOWER_IDS[boardId];
      if (!id || id.trim() !== id || isPlaceholderLeaderboardId(id) ||
          Object.values(TAPTAP_AGGREGATE_IDS).includes(id) || Object.values(TAPTAP_SKILL_IDS).includes(id) ||
          Object.values(TAPTAP_TOWER_IDS).filter(x=>x===id).length !== 1) return null;
      return id;
    }
    if (TAPTAP_AGGREGATE_IDS[boardId]) return TAPTAP_AGGREGATE_IDS[boardId];
    if (boardId.indexOf("skill:") === 0) {
      const skillId = boardId.slice(6);
      if (TAPTAP_SKILL_IDS[skillId]) return TAPTAP_SKILL_IDS[skillId];
      return null;
    }
    return null;
  }

  function isBoardReportable(boardId) {
    return resolveTapTapLeaderboardId(boardId) !== null;
  }

  function isPlaceholderLeaderboardId(leaderboardId) {
    return typeof leaderboardId === "string" && leaderboardId.indexOf(TAPTAP_PLACEHOLDER_PREFIX) === 0;
  }

  // 平台能力探测（只读，不调用 SDK）
  function detectTapTapAvailable() {
    try {
      const tap = (typeof window !== "undefined") ? window.tap : null;
      if (!tap) return false;
      if (typeof tap.getLeaderboardManager !== "function") return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  // 分数安全化：TapTap 只接受整数（安全整数、向下取整、非负）
  function sanitizeScore(value) {
    let n = (typeof value === "number") ? value : Number(value);
    if (!Number.isFinite(n)) n = 0;
    if (n < 0) n = 0;
    if (n > Number.MAX_SAFE_INTEGER) n = Number.MAX_SAFE_INTEGER;
    return Math.floor(n);
  }

  const api = {
    TAPTAP_TOWER_IDS,
    TAPTAP_AGGREGATE_IDS,
    TAPTAP_SKILL_IDS,
    TAPTAP_PLACEHOLDER_PREFIX,
    SKILL_CATEGORY,
    categoryOf,
    resolveTapTapLeaderboardId,
    isBoardReportable,
    isPlaceholderLeaderboardId,
    detectTapTapAvailable,
    sanitizeScore,
  };

  root.LeaderboardPlatformConfig = api;
  if (typeof window !== "undefined") window.LeaderboardPlatformConfig = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
