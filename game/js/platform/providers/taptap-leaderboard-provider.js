/* ================================================================
   taptap-leaderboard-provider.js — TapTap 排行榜 Provider（2026-12-22）

   参考 1 代 deep-space-idle/js/platform/providers/taptap-leaderboard-provider.js。

   平台接入事实（来自 TapTap 小游戏官方文档 / MCP 接入指南）：
   - 全局对象 tap（无需 SDK，TapTap 运行时自动注入）
   - 管理器：tap.getLeaderboardManager()
   - 上报：mgr.submitScores({ scores:[{leaderboardId, score}], callback:{ onSuccess, onFailure } })
   - 读取：mgr.loadLeaderboardScores({ leaderboardId, maxSize, continuationToken, collection:"public", callback })
   - onFailure(code, message)：500001 = leaderboard not found（榜未创建）

   设计纪律：
   - 不改 state / 存档 / skills。
   - 不写 AppKey/Secret；仅经 window.tap 调用。
   - 所有异常安全捕获，结构化返回，绝不抛未处理异常。
   - Provider 不自行建定时器；由上层按需触发提交，不做后台轮询。
   - 分数一律经 config.sanitizeScore 转安全整数；只上报已配置真实 ID 的榜。
   ================================================================ */
(function (root) {
  "use strict";

  function getConfig() {
    try {
      if (typeof window !== "undefined" && window.LeaderboardPlatformConfig) return window.LeaderboardPlatformConfig;
    } catch (e) { /* ignore */ }
    try {
      if (typeof require !== "undefined") return require("../leaderboard-platform-config.js");
    } catch (e) { /* ignore */ }
    return null;
  }

  function getTap() {
    try {
      if (typeof window !== "undefined" && window.tap) return window.tap;
    } catch (e) { /* ignore */ }
    return null;
  }

  function getManager() {
    const tap = getTap();
    if (!tap) return null;
    if (typeof tap.getLeaderboardManager !== "function") return null;
    try { return tap.getLeaderboardManager(); } catch (e) { return null; }
  }

  function TaptapLeaderboardProvider(opts) {
    opts = opts || {};
    this._lastError = null;
    this._mode = "local-only";
    this._connected = false;
    this._available = false;
    this._fallbackLocalKey = opts.localSnapshotKey || "nsk_leaderboard_local_v1";
  }

  TaptapLeaderboardProvider.prototype.isAvailable = function () {
    return !!getManager();
  };

  TaptapLeaderboardProvider.prototype.initialize = function () {
    const mgr = getManager();
    this._available = !!mgr;
    this._connected = !!mgr;
    this._mode = mgr ? "taptap" : "local-only";
    if (mgr) this._lastError = null;
    return Promise.resolve(this._available);
  };

  // 上报失败也不丢本地数据：把快照写进独立 localStorage 备用 key
  TaptapLeaderboardProvider.prototype._writeLocalFallback = function (snapshot) {
    if (!snapshot || !Array.isArray(snapshot) || snapshot.length === 0) return false;
    try {
      if (typeof localStorage === "undefined" || !localStorage) return false;
      const entriesByBoard = Object.create(null);
      try {
        const previous = JSON.parse(localStorage.getItem(this._fallbackLocalKey) || "null");
        if (previous && Array.isArray(previous.entries)) {
          previous.entries.forEach(function (e) { if (e && e.boardId) entriesByBoard[e.boardId] = e; });
        }
      } catch (e) { /* invalid old snapshot is replaced */ }
      snapshot.forEach(function (e) {
        if (!e || !e.boardId) return;
        entriesByBoard[e.boardId] = {
          boardId: e.boardId,
          playerName: e.playerName || "指挥官",
          score: e.score,
          level: e.level,
          xp: e.xp,
          updatedAt: e.updatedAt,
          platformGroup: e.platformGroup || "standard",
        };
      });
      const entries = Object.keys(entriesByBoard).map(function (boardId) { return entriesByBoard[boardId]; });
      const payload = {
        version: 1,
        platformGroup: "standard",
        snapshotAt: Date.now(),
        officerName: (snapshot[0] && snapshot[0].playerName) || "指挥官",
        entries: entries,
      };
      localStorage.setItem(this._fallbackLocalKey, JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  };

  // 上报快照：逐条 submitScores（每条 1 个分数，避开单次上限）
  TaptapLeaderboardProvider.prototype.submitSnapshot = function (snapshot) {
    const self = this;
    const mgr = getManager();
    if (!mgr) {
      self._lastError = "tap-unavailable";
      self._mode = "local-only";
      self._writeLocalFallback(snapshot);
      return Promise.resolve({
        ok: false,
        status: "local-only",
        mode: "local-only",
        reason: "unavailable",
        message: "TapTap 环境不可用（tap 对象不存在），已回退本地预览",
      });
    }
    if (!snapshot || !Array.isArray(snapshot) || snapshot.length === 0) {
      self._lastError = "invalid-snapshot";
      return Promise.resolve({ ok: false, status: "local-only", mode: "local-only", reason: "invalid-snapshot" });
    }

    const cfg = getConfig();
    const results = [];
    let pending = 0;
    let done = false;
    let anySuccess = false;
    let anyConfigMissing = false;
    let anyFailure = false;

    return new Promise(function (resolve) {
      function settle() {
        if (done) return;
        if (pending > 0) return;
        done = true;
        self._writeLocalFallback(snapshot);
        if (anySuccess) {
          self._connected = true;
          self._mode = "taptap";
          self._lastError = null;
          return resolve({
            ok: true,
            status: "submitted",
            mode: "taptap",
            submittedAt: Date.now(),
            entries: results.length,
            results: results,
            message: "已上报 TapTap 排行榜",
          });
        }
        if (anyConfigMissing && !anyFailure) {
          self._lastError = "config-missing";
          self._mode = "local-only";
          return resolve({
            ok: false,
            status: "local-only",
            mode: "local-only",
            reason: "config-missing",
            message: "TapTap 榜单尚未配置排行榜 ID",
          });
        }
        self._lastError = "taptap-submit-failed";
        self._mode = "local-only";
        return resolve({
          ok: false,
          status: "local-only",
          mode: "local-only",
          reason: "unavailable",
          message: "TapTap 上报失败（可能未登录），已保留本地数据",
        });
      }

      for (let i = 0; i < snapshot.length; i++) {
        const entry = snapshot[i];
        if (!entry || !entry.boardId) continue;
        if (!cfg || !cfg.isBoardReportable || !cfg.isBoardReportable(entry.boardId)) continue;
        const lbId = cfg.resolveTapTapLeaderboardId(entry.boardId);
        if (!lbId || (cfg.isPlaceholderLeaderboardId && cfg.isPlaceholderLeaderboardId(lbId))) {
          anyConfigMissing = true;
          continue;
        }
        const score = cfg.sanitizeScore ? cfg.sanitizeScore(entry.score) : Math.floor(Number(entry.score) || 0);
        pending++;
        try {
          mgr.submitScores({
            scores: [{ leaderboardId: lbId, score: score }],
            callback: {
              onSuccess: function (response) {
                anySuccess = true;
                const result = Array.isArray(response?.results) && response.results.find(x=>x?.leaderboardId===lbId);
                results.push({ boardId: entry.boardId, ok: true, rawScore: result?.scoreResult?.rawScore });
                pending--;
                settle();
              },
              onFailure: function (code, message) {
                if (code === 500001) anyConfigMissing = true;
                else anyFailure = true;
                results.push({ boardId: entry.boardId, ok: false, code: code, message: message });
                pending--;
                settle();
              },
            },
          });
        } catch (e) {
          anyFailure = true;
          pending--;
          self._lastError = String(e && e.message ? e.message : e);
          settle();
        }
      }
      settle();
    });
  };

  // 拉取某榜单：TapTap 读取；不可用 / 缺失 -> local-only 空结果
  TaptapLeaderboardProvider.prototype.fetchLeaderboard = function (boardId, options) {
    options = options || {};
    const self = this;
    const mgr = getManager();
    if (!mgr) {
      return Promise.resolve({
        boardId: boardId || null,
        taptapLeaderboardId: null,
        rows: [],
        status: "local-only",
        mode: "local-only",
        connected: false,
        reason: "unavailable",
        message: "TapTap 环境不可用",
      });
    }
    const cfg = getConfig();
    if (!boardId || !cfg || !cfg.isBoardReportable || !cfg.isBoardReportable(boardId)) {
      return Promise.resolve({
        boardId: boardId || null,
        rows: [],
        status: "local-only",
        mode: "local-only",
        connected: false,
        reason: "board-not-reportable",
      });
    }
    const lbId = cfg.resolveTapTapLeaderboardId(boardId);
    if (!lbId || (cfg.isPlaceholderLeaderboardId && cfg.isPlaceholderLeaderboardId(lbId))) {
      return Promise.resolve({
        boardId: boardId || null,
        rows: [],
        status: "local-only",
        mode: "local-only",
        connected: false,
        reason: "config-missing",
        message: "TapTap 榜单尚未配置排行榜 ID",
      });
    }

    return new Promise(function (resolve) {
      let settled = false;
      function fail(reason, code, sdkMessage) {
        if (settled) return;
        settled = true;
        self._lastError = reason;
        self._mode = "local-only";
        resolve({
          boardId: boardId || null,
          taptapLeaderboardId: lbId,
          rows: [],
          status: "local-only",
          mode: "local-only",
          connected: false,
          reason: reason,
          code: code, sdkMessage: sdkMessage,
          message: "TapTap 读取失败，已回退本地预览",
        });
      }
      try {
        if (typeof mgr.loadLeaderboardScores !== "function") return fail("list-missing");
        mgr.loadLeaderboardScores({
          leaderboardId: lbId,
          maxSize: (typeof options.limit === "number" && options.limit > 0) ? options.limit : 50,
          continuationToken: (options && options.continuationToken) || "",
          collection: (options && options.collection) || "public",
          periodToken: undefined,
          callback: {
            onSuccess: function (res) {
              if (settled) return;
              if (!Array.isArray(res?.scores) || res.scores.some(item => !item || typeof item !== "object")) return fail("invalid-list");
              settled = true;
              const list = res.scores;
              const rows = list.map(function (item, idx) {
                return {
                  ...(options.includeOwner && typeof item.user?.openid==="string" ? {owner:item.user.openid} : {}),
                  rank: Number(item.rank) > 0 ? Number(item.rank) : idx + 1,
                  name: (item.user && (item.user.name || item.user.nickname || item.user.nickName || item.user.displayName)) || item.name || item.nickname || item.nickName || item.displayName || ("玩家" + (idx + 1)),
                  level: item.level != null ? item.level : null,
                  xp: item.score != null ? item.score : null,
                  score: item.score != null ? item.score : null,
                  updatedAt: item.updatedAt || null,
                  isCurrentPlayer: !!item.isCurrentPlayer,
                  isLocalPreview: false,
                };
              });
              self._connected = true;
              self._mode = "taptap";
              self._lastError = null;
              resolve({
                boardId: boardId || null,
                taptapLeaderboardId: lbId,
                rows: rows,
                status: "connected",
                mode: "taptap",
                connected: true,
                message: "已从 TapTap 获取榜单",
              });
            },
            onFailure: function (code, message) {
              if (code === 500001) return fail("config-missing", code, message);
              return fail("unavailable", code, message);
            },
          },
        });
      } catch (e) {
        return fail("taptap-fetch-error", e?.code, String(e && e.message ? e.message : e));
      }
    });
  };

  TaptapLeaderboardProvider.prototype.deleteLocalSnapshot = function () {
    try {
      if (typeof localStorage !== "undefined" && localStorage) localStorage.removeItem(this._fallbackLocalKey);
      this._lastError = null;
      return Promise.resolve({ ok: true, status: "local-only", removed: true });
    } catch (e) {
      this._lastError = String(e && e.message ? e.message : e);
      return Promise.resolve({ ok: false, status: "error", reason: "remove-failed", error: this._lastError });
    }
  };

  TaptapLeaderboardProvider.prototype.getProviderStatus = function () {
    const mgr = getManager();
    if (!mgr) {
      return {
        connected: false,
        mode: "local-only",
        lastError: this._lastError || "tap-unavailable",
        platformName: "TapTap",
        message: "本地预览模式：TapTap 未连接",
      };
    }
    return {
      connected: this._connected,
      mode: this._mode,
      lastError: this._lastError,
      platformName: "TapTap",
      available: true,
      message: this._connected ? "TapTap 在线" : "TapTap 可用但未确认登录",
    };
  };

  root.TaptapLeaderboardProvider = TaptapLeaderboardProvider;
  if (typeof window !== "undefined") window.TaptapLeaderboardProvider = TaptapLeaderboardProvider;
  if (typeof module !== "undefined" && module.exports) module.exports = TaptapLeaderboardProvider;
})(typeof window !== "undefined" ? window : globalThis);
