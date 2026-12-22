/* ================================================================
   NoopLeaderboardProvider — 无平台排行榜能力时的本地回退（2026-12-22）

   普通浏览器 / 未来 Steam 未接入时，排行榜完全由本地快照驱动：
   - 不访问网络、不调用 TapTap / Steam / Electron SDK。
   - 不修改 state / 存档 / skills。
   - 只读写独立 localStorage key（nsk_leaderboard_local_v1，与 ui/leaderboard.js 共用，
     不碰游戏存档 nsk_save_v9）。
   - getProviderStatus 明确返回 mode:"local-only"，供 UI 显示「本地预览」。

   参考 1 代 deep-space-idle/js/platform/providers/noop-leaderboard-provider.js。
   ================================================================ */
(function (root) {
  "use strict";

  const LB_LOCAL_KEY = "nsk_leaderboard_local_v1";
  const LB_SNAPSHOT_VERSION = 1;

  function hasLocalStorage() {
    try { return (typeof localStorage !== "undefined") && !!localStorage; } catch (e) { return false; }
  }

  function NoopLeaderboardProvider() {
    this._lastError = null;
    this._mode = "local-only";
    this._fallbackLocalKey = LB_LOCAL_KEY;
  }

  NoopLeaderboardProvider.prototype.isAvailable = function () { return false; };

  NoopLeaderboardProvider.prototype.initialize = function () {
    return Promise.resolve(false);
  };

  // 提交快照：本地模式不上报平台，只把快照写入独立 localStorage key
  NoopLeaderboardProvider.prototype.submitSnapshot = function (snapshot) {
    if (!snapshot || !Array.isArray(snapshot) || snapshot.length === 0) {
      this._lastError = "invalid-snapshot";
      return Promise.resolve({ ok: false, status: "local-only", reason: "invalid-snapshot" });
    }
    if (!hasLocalStorage()) {
      this._lastError = "localStorage-unavailable";
      return Promise.resolve({ ok: false, status: "error", reason: "localStorage-unavailable" });
    }
    try {
      const payload = {
        version: LB_SNAPSHOT_VERSION,
        platformGroup: "standard",
        snapshotAt: Date.now(),
        officerName: (snapshot[0] && snapshot[0].playerName) || "指挥官",
        entries: snapshot.map(function (e) {
          return {
            boardId: e.boardId,
            playerName: e.playerName || "指挥官",
            score: e.score,
            level: e.level,
            xp: e.xp,
            updatedAt: e.updatedAt,
            platformGroup: e.platformGroup || "standard",
          };
        }),
      };
      localStorage.setItem(this._fallbackLocalKey, JSON.stringify(payload));
      this._lastError = null;
      return Promise.resolve({
        ok: true,
        status: "local-only",
        submittedAt: payload.snapshotAt,
        entries: payload.entries.length,
        message: "本地快照已保存（未连接平台，不会上传）",
      });
    } catch (e) {
      this._lastError = String(e && e.message ? e.message : e);
      return Promise.resolve({ ok: false, status: "error", reason: "write-failed", error: this._lastError });
    }
  };

  // 拉取榜单：未连接平台时安全返回空 rows（不伪造玩家数据）
  NoopLeaderboardProvider.prototype.fetchLeaderboard = function (boardId, options) {
    options = options || {};
    return Promise.resolve({
      boardId: boardId || null,
      rows: [],
      status: "local-only",
      connected: false,
      reason: "no-platform-connected",
      message: "未连接平台，仅显示本地预览",
    });
  };

  NoopLeaderboardProvider.prototype.deleteLocalSnapshot = function () {
    if (!hasLocalStorage()) {
      this._lastError = "localStorage-unavailable";
      return Promise.resolve({ ok: false, status: "error", reason: "localStorage-unavailable" });
    }
    try {
      localStorage.removeItem(this._fallbackLocalKey);
      this._lastError = null;
      return Promise.resolve({ ok: true, status: "local-only", removed: true });
    } catch (e) {
      this._lastError = String(e && e.message ? e.message : e);
      return Promise.resolve({ ok: false, status: "error", reason: "remove-failed", error: this._lastError });
    }
  };

  NoopLeaderboardProvider.prototype.getProviderStatus = function () {
    return {
      connected: false,
      mode: "local-only",
      lastError: this._lastError,
      platformName: "local",
      message: "本地预览模式：尚未连接 TapTap 排行榜",
    };
  };

  root.NoopLeaderboardProvider = NoopLeaderboardProvider;
  if (typeof window !== "undefined") window.NoopLeaderboardProvider = NoopLeaderboardProvider;
  if (typeof module !== "undefined" && module.exports) module.exports = NoopLeaderboardProvider;
})(typeof window !== "undefined" ? window : globalThis);
