/* ================================================================
   LeaderboardSyncService — 平台无关的排行榜同步服务（2026-12-22）

   参考 1 代 deep-space-idle/js/core/leaderboard-sync-service.js：
   - 把 Data.Leaderboard 生成的只读快照经 provider 契约同步到平台
     （TapTap 优先；无平台 -> Noop 本地快照）。
   - 拉取榜单委托 provider；未连接平台安全返回空 rows（不造数据）。
   - 所有 provider 异常一律结构化返回（{ok:false,status:"error"}），绝不抛出。
   - 不建定时器、不自动上传、不改 state / 存档。
   ================================================================ */
(function (root) {
  "use strict";

  function resolveSnapshotFn() {
    try {
      const N = (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
      const LB = N && N.Data && N.Data.Leaderboard;
      if (LB && typeof LB.getLeaderboardSnapshot === "function") return LB.getLeaderboardSnapshot;
    } catch (e) { /* ignore */ }
    return null;
  }

  function LeaderboardSyncService(opts) {
    opts = opts || {};
    this.provider = opts.provider || null;
    this.platform = opts.platform || "local";
    this._snapshotFn = (typeof opts.snapshotFn === "function") ? opts.snapshotFn : null;
    this._status = { connected: false, mode: "local-only", lastError: null, platformName: "local" };
    this._lastError = null;
    this._initialized = false;
  }

  LeaderboardSyncService.prototype.init = function () {
    const self = this;
    if (!this.provider || typeof this.provider.initialize !== "function") {
      this._updateStatus();
      return Promise.resolve(false);
    }
    return Promise.resolve(this.provider.initialize()).then(function () {
      self._initialized = true;
      self._updateStatus();
      return !!(self.provider && self.provider.isAvailable && self.provider.isAvailable());
    }).catch(function (err) {
      self._lastError = err;
      self._status.lastError = String(err && err.message ? err.message : err);
      self._status.mode = "error";
      return false;
    });
  };

  LeaderboardSyncService.prototype._updateStatus = function () {
    if (this.provider && typeof this.provider.getProviderStatus === "function") {
      const ps = this.provider.getProviderStatus();
      this._status = {
        connected: !!(ps && ps.connected),
        mode: (ps && ps.mode) || "local-only",
        lastError: (ps && ps.lastError) || null,
        platformName: (ps && ps.platformName) || "local",
      };
    } else {
      this._status = { connected: false, mode: "local-only", lastError: null, platformName: "local" };
    }
    if (this._lastError) this._status.lastError = this._lastError;
  };

  LeaderboardSyncService.prototype.getProviderStatus = function () {
    this._updateStatus();
    return this._status;
  };

  LeaderboardSyncService.prototype.getLastError = function () { return this._lastError; };
  LeaderboardSyncService.prototype.isInitialized = function () { return this._initialized; };
  LeaderboardSyncService.prototype.isConnected = function () {
    this._updateStatus();
    return this._status.connected;
  };

  LeaderboardSyncService.prototype.buildSnapshot = function (state) {
    let fn = this._snapshotFn;
    if (!fn || typeof fn !== "function") fn = resolveSnapshotFn();
    if (!fn || typeof fn !== "function") {
      this._lastError = "snapshot-fn-unavailable";
      return null;
    }
    try { return fn(state); } catch (e) {
      this._lastError = String(e && e.message ? e.message : e);
      return null;
    }
  };

  LeaderboardSyncService.prototype.submitSnapshot = function (snapshot) {
    const self = this;
    if (!this.provider || typeof this.provider.submitSnapshot !== "function") {
      this._lastError = "provider-unavailable";
      return Promise.resolve({ ok: false, status: "error", reason: "provider-unavailable" });
    }
    return Promise.resolve(this.provider.submitSnapshot(snapshot)).then(function (res) {
      self._lastError = null;
      return res || { ok: false, status: "error", reason: "empty-response" };
    }).catch(function (err) {
      self._lastError = err;
      return { ok: false, status: "error", reason: "provider-error", error: String(err && err.message ? err.message : err) };
    });
  };

  LeaderboardSyncService.prototype.fetchLeaderboard = function (boardId, options) {
    const self = this;
    if (!this.provider || typeof this.provider.fetchLeaderboard !== "function") {
      return Promise.resolve({
        boardId: boardId || null,
        rows: [],
        status: "local-only",
        connected: false,
        reason: "provider-unavailable",
      });
    }
    return Promise.resolve(this.provider.fetchLeaderboard(boardId, options)).then(function (res) {
      self._lastError = null;
      if (!res || typeof res !== "object") {
        return { boardId: boardId || null, rows: [], status: "local-only", connected: false };
      }
      if (!Array.isArray(res.rows)) res.rows = [];
      return res;
    }).catch(function (err) {
      self._lastError = err;
      return {
        boardId: boardId || null,
        rows: [],
        status: "error",
        connected: false,
        reason: "provider-error",
        error: String(err && err.message ? err.message : err),
      };
    });
  };

  LeaderboardSyncService.prototype.deleteLocalSnapshot = function () {
    const self = this;
    if (!this.provider || typeof this.provider.deleteLocalSnapshot !== "function") {
      this._lastError = "provider-unavailable";
      return Promise.resolve({ ok: false, status: "error", reason: "provider-unavailable" });
    }
    return Promise.resolve(this.provider.deleteLocalSnapshot()).then(function (res) {
      self._lastError = null;
      return res || { ok: false, status: "error", reason: "empty-response" };
    }).catch(function (err) {
      self._lastError = err;
      return { ok: false, status: "error", reason: "provider-error", error: String(err && err.message ? err.message : err) };
    });
  };

  // 一键「记录当前排行榜数据」：生成快照 -> 提交
  LeaderboardSyncService.prototype.recordLocalSnapshot = function (state) {
    const snap = this.buildSnapshot(state);
    if (!snap) return Promise.resolve({ ok: false, status: "error", reason: "snapshot-build-failed" });
    return this.submitSnapshot(snap);
  };

  // Provider 自动选择：TapTap 可用 -> TapTap；否则 Noop 本地
  LeaderboardSyncService.selectProvider = function (opts) {
    opts = opts || {};
    try {
      const Tap = (typeof window !== "undefined" && window.TaptapLeaderboardProvider) || null;
      const Noop = (typeof window !== "undefined" && window.NoopLeaderboardProvider) || null;
      const Config = (typeof window !== "undefined" && window.LeaderboardPlatformConfig) || null;

      let tapUsable = false;
      if (Tap && Config && typeof Config.detectTapTapAvailable === "function") tapUsable = Config.detectTapTapAvailable();
      else if (Tap) {
        try {
          const tap = window.tap;
          tapUsable = !!(tap && typeof tap.getLeaderboardManager === "function");
        } catch (e) { tapUsable = false; }
      }
      if (tapUsable && Tap) return { provider: new Tap(opts), platform: "taptap" };
      if (Noop) return { provider: new Noop(opts), platform: "local" };
      return { provider: null, platform: "local" };
    } catch (e) {
      try {
        const Noop = (typeof window !== "undefined" && window.NoopLeaderboardProvider) || null;
        if (Noop) return { provider: new Noop(opts), platform: "local" };
      } catch (e2) { /* ignore */ }
      return { provider: null, platform: "local" };
    }
  };

  root.LeaderboardSyncService = LeaderboardSyncService;
  if (typeof window !== "undefined") window.LeaderboardSyncService = LeaderboardSyncService;
  if (typeof module !== "undefined" && module.exports) module.exports = LeaderboardSyncService;
})(typeof window !== "undefined" ? window : globalThis);
