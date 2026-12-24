// ================================================================
// 深空星疆 —— UI.Leaderboard：排行页（2026-12-22，参考 1 代标准服技能排行榜）
// - 纯 HTML 字符串渲染（配合 app.js renderView 的 html 比对机制：只有内容变化才重建 DOM）
// - 交互走 data-act="lb:..."（app.js onAction 顶部转发 handleAction）
// - 平台数据异步拉取：afterRender() 触发 ensureFetch()，完成后 ctx.renderView()
// - 不写存档；本地快照落独立 localStorage key（nsk_leaderboard_local_v1）
// ================================================================
(function (root) {
  "use strict";
  var NSK = root.NSK = root.NSK || {};
  NSK.UI = NSK.UI || {};
  var VIEW = {};
  NSK.UI.Leaderboard = VIEW;

  var LB_LOCAL_KEY = "nsk_leaderboard_local_v1";
  var LB_AUTO_SYNC_KEY = "nsk_leaderboard_auto_sync_v1";
  var SNAP_VERSION = 1;

  var ctx = { getState: function () { return null; }, renderView: function () {}, toast: function () {} };
  var selBoard = null;
  var platformRows = Object.create(null);   // boardId -> rows[]
  var platformDone = Object.create(null);   // boardId -> true（避免重复拉取）
  var diag = null;                          // { boardId, ok, count, code }
  var _svc = null;
  var autoSyncInFlight = false;

  var GROUP_ORDER = ["total", "gathering", "production", "combat", "research", "other"];
  var GROUP_LABEL = { total: "总榜", gathering: "采集", production: "生产", combat: "战斗", research: "研究", other: "其他" };
  var AGG_GROUP = { "total": "total", "gathering.total": "gathering", "production.total": "production", "combat.total": "combat", "research.total": "research" };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function DL() {
    var N = root.NSK;
    return (N && N.Data && N.Data.Leaderboard) || null;
  }
  function fmtInt(n) {
    var v = Number(n);
    if (!isFinite(v)) return "0";
    var r = Math.round(v);
    try { return r.toLocaleString("en-US"); } catch (e) { return String(r); }
  }
  function fmtTs(ts) {
    if (typeof ts !== "number" || !isFinite(ts) || ts <= 0) return "—";
    var d = new Date(ts), p = function (n) { return n < 10 ? "0" + n : "" + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function init(c) { if (c) ctx = Object.assign(ctx, c); }

  // ---------------- 本地快照（独立 key，不碰游戏存档） ----------------
  function loadLocalSnapshot() {
    try {
      if (typeof localStorage === "undefined" || !localStorage) return null;
      var raw = localStorage.getItem(LB_LOCAL_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return null;
      if (d.version !== SNAP_VERSION) return null;
      if (!Array.isArray(d.entries)) return null;
      return d;
    } catch (e) { return null; }
  }
  function saveLocalSnapshot(state) {
    var D = DL(); if (!D) return false;
    try {
      if (typeof localStorage === "undefined" || !localStorage) return false;
      var entries = D.getLeaderboardSnapshot(state);
      var payload = {
        version: SNAP_VERSION, platformGroup: "standard", snapshotAt: Date.now(),
        officerName: D.playerNameOf(state),
        entries: entries.map(function (e) {
          return { boardId: e.boardId, playerName: e.playerName, score: e.score, level: e.level, xp: e.xp, updatedAt: e.updatedAt };
        }),
      };
      localStorage.setItem(LB_LOCAL_KEY, JSON.stringify(payload));
      return true;
    } catch (e) { return false; }
  }
  function clearLocalSnapshot() {
    try { if (typeof localStorage !== "undefined" && localStorage) localStorage.removeItem(LB_LOCAL_KEY); } catch (e) { /* ignore */ }
  }
  function loadAutoSyncState() {
    try {
      if (typeof localStorage === "undefined" || !localStorage) return { scores: {} };
      var d = JSON.parse(localStorage.getItem(LB_AUTO_SYNC_KEY) || "null");
      return d && d.version === 1 && d.scores && typeof d.scores === "object" ? d : { scores: {} };
    } catch (e) { return { scores: {} }; }
  }
  function saveAutoSyncState(value) {
    try {
      if (typeof localStorage === "undefined" || !localStorage) return false;
      localStorage.setItem(LB_AUTO_SYNC_KEY, JSON.stringify({ version: 1, scores: value.scores || {} }));
      return true;
    } catch (e) { return false; }
  }
  function rememberSuccessfulSubmissions(snapshot, result) {
    if (!result || !Array.isArray(result.results)) return;
    var succeeded = Object.create(null);
    for (var i = 0; i < result.results.length; i++) {
      var row = result.results[i];
      if (row && row.ok && row.boardId) succeeded[row.boardId] = true;
    }
    if (!Object.keys(succeeded).length) return;
    var saved = loadAutoSyncState();
    for (var j = 0; j < snapshot.length; j++) {
      var entry = snapshot[j];
      if (entry && succeeded[entry.boardId]) saved.scores[entry.boardId] = Number(entry.score) || 0;
    }
    saveAutoSyncState(saved);
  }

  // ---------------- 同步服务（懒建单例） ----------------
  function getSvc() {
    if (_svc) return _svc;
    try {
      var Svc = root.LeaderboardSyncService;
      if (!Svc) return null;
      var picked = (typeof Svc.selectProvider === "function") ? Svc.selectProvider({ localSnapshotKey: LB_LOCAL_KEY }) : null;
      _svc = new Svc({
        provider: picked && picked.provider,
        platform: picked && picked.platform,
        snapshotFn: function (st) { var D = DL(); return D ? D.getLeaderboardSnapshot(st) : null; },
      });
      if (_svc.init) { var r = _svc.init(); if (r && typeof r.catch === "function") r.catch(function () {}); }
    } catch (e) { _svc = null; }
    return _svc;
  }

  function providerStatus() {
    var svc = getSvc();
    if (!svc || !svc.getProviderStatus) return { connected: false, mode: "local-only", platformName: "local", lastError: null };
    try { return svc.getProviderStatus(); } catch (e) { return { connected: false, mode: "local-only", platformName: "local", lastError: null }; }
  }

  // ---------------- 分组（总榜 → 采集 → 生产 → 战斗 → 研究 → 其他） ----------------
  function buildGroups(defs) {
    var buckets = {};
    for (var i = 0; i < GROUP_ORDER.length; i++) buckets[GROUP_ORDER[i]] = { single: [], agg: [] };
    for (var j = 0; j < defs.length; j++) {
      var d = defs[j], g;
      if (d.type === "aggregate") { g = AGG_GROUP[d.boardId] || "other"; buckets[g].agg.push(d); }
      else { g = (d.category && buckets[d.category]) ? d.category : "other"; buckets[g].single.push(d); }
    }
    var out = [];
    for (var k = 0; k < GROUP_ORDER.length; k++) {
      var gk = GROUP_ORDER[k];
      var items = buckets[gk].single.concat(buckets[gk].agg);
      if (items.length) out.push({ group: gk, label: GROUP_LABEL[gk] || gk, items: items });
    }
    return out;
  }

  // ---------------- 平台拉取 ----------------
  function ensureFetch(boardId, force) {
    if (!boardId) return;
    if (!force && platformDone[boardId]) return;
    var svc = getSvc();
    if (!svc || !svc.fetchLeaderboard) return;
    platformDone[boardId] = true;
    Promise.resolve(svc.fetchLeaderboard(boardId)).then(function (res) {
      diag = {
        boardId: boardId,
        ok: !!(res && res.status === "connected"),
        count: res && res.rows ? res.rows.length : 0,
        code: res && res.code,
      };
      if (res && res.status === "connected" && Array.isArray(res.rows)) platformRows[boardId] = res.rows;
      if (typeof ctx.renderView === "function") ctx.renderView();
    }).catch(function () {
      if (typeof ctx.renderView === "function") ctx.renderView();
    });
  }

  function afterRender() {
    if (typeof document === "undefined") return;
    if (!document.querySelector(".lb-page")) return;
    ensureFetch(selBoard);
  }

  // ---------------- 渲染 ----------------
  function html(state) {
    var D = DL();
    if (!D) return '<div class="panel"><div class="dim">排行榜数据层未加载（js/data/leaderboard.js 缺失）。</div></div>';
    var defs = D.getLeaderboardDefinitions(state);
    var groups = buildGroups(defs);
    var found = false;
    for (var i = 0; i < defs.length; i++) if (defs[i].boardId === selBoard) { found = true; break; }
    if (!selBoard || !found) selBoard = (groups.length && groups[0].items.length) ? groups[0].items[0].boardId : "total";
    var curDef = null;
    for (var m = 0; m < defs.length; m++) if (defs[m].boardId === selBoard) { curDef = defs[m]; break; }

    var ps = providerStatus();
    var connected = !!(ps && ps.connected && ps.mode === "taptap");

    // 榜单数据：平台行优先；否则本地快照（记录过才会有）；都没有则空态
    var snap = loadLocalSnapshot();
    var snapEntry = null;
    if (snap && snap.entries) {
      for (var si = 0; si < snap.entries.length; si++) if (snap.entries[si].boardId === selBoard) { snapEntry = snap.entries[si]; break; }
    }
    var prow = platformRows[selBoard];
    var usePlatform = Array.isArray(prow);
    var rows = [];
    if (usePlatform) {
      rows = prow;
    } else if (snapEntry) {
      rows = [{ rank: 1, name: snapEntry.playerName || "指挥官", level: snapEntry.level, xp: snapEntry.xp, updatedAt: snapEntry.updatedAt, isCurrentPlayer: true }];
    }

    var h = '<div class="lb-page">';
    h += '<div class="row" style="align-items:center;gap:10px;margin-bottom:8px"><h2 style="margin:0">排行</h2>'
      + '<span class="dim">' + esc(connected ? "TapTap 排行榜 · 实时数据" : "本地预览 · 记录后上榜") + '</span></div>';

    // 平台状态条
    h += '<div class="lb-status' + (connected ? " on" : "") + '"><span class="lb-dot"></span><span>'
      + esc(connected ? "已连接 TapTap 排行榜（显示平台实时数据）"
        : (ps && ps.platformName === "TapTap" ? "TapTap 环境未就绪/未登录 · 当前为本地预览"
          : "本地预览 · 尚未连接平台排行榜（TapTap 客户端内可用）"))
      + '</span>';
    if (ps && ps.lastError && !connected) h += '<span class="lb-ps-err">（' + esc(String(ps.lastError)) + '）</span>';
    h += '</div>';

    h += '<div class="lb-layout">';
    // 左列：分组 + 榜按钮
    h += '<aside class="lb-side">';
    for (var gi = 0; gi < groups.length; gi++) {
      var grp = groups[gi];
      h += '<div class="lb-gtitle">' + esc(grp.label) + '</div>';
      for (var ii = 0; ii < grp.items.length; ii++) {
        var it = grp.items[ii];
        h += '<button type="button" class="lb-bit' + (it.boardId === selBoard ? " on" : "") + '" data-act="lb:sel:' + esc(it.boardId) + '">' + esc(it.name) + '</button>';
      }
    }
    h += '</aside>';

    // 右列：当前榜
    h += '<section class="lb-main">';
    h += '<div class="lb-bname">' + esc(curDef ? curDef.name : "—") + '</div>';
    h += '<div class="lb-bmeta">' + (usePlatform ? "TapTap 实时数据" : "本地快照预览") + ' · 更新：' + fmtTs(snapEntry ? snapEntry.updatedAt : null) + '</div>';

    h += '<div class="lb-table">';
    h += '<div class="lb-row head"><span class="lb-c-rank">#</span><span class="lb-c-name">指挥官</span><span class="lb-c-lvl">等级</span><span class="lb-c-xp">经验</span><span class="lb-c-time">更新</span></div>';
    if (!rows.length) {
      h += '<div class="lb-empty">该榜暂无数据 · 点下方「记录当前排行榜数据」上榜</div>';
    } else {
      for (var ri = 0; ri < rows.length; ri++) {
        var r = rows[ri];
        var lv = (r.level !== null && r.level !== undefined && isFinite(Number(r.level))) ? Number(r.level) : D.levelOfXp(r.xp != null ? r.xp : r.score);
        var xv = (r.xp != null) ? r.xp : (r.score != null ? r.score : 0);
        h += '<div class="lb-row' + (r.isCurrentPlayer ? " me" : "") + '">'
          + '<span class="lb-c-rank">' + esc(Number(r.rank) || (ri + 1)) + '</span>'
          + '<span class="lb-c-name">' + esc(r.name || "玩家") + (r.isCurrentPlayer ? '<span class="lb-you">你</span>' : '') + '</span>'
          + '<span class="lb-c-lvl">Lv.' + esc(lv) + '</span>'
          + '<span class="lb-c-xp">' + fmtInt(xv) + '</span>'
          + '<span class="lb-c-time">' + fmtTs(r.updatedAt) + '</span>'
          + '</div>';
      }
    }
    h += '</div>';

    // 快照状态
    h += '<div class="lb-snapbar">';
    if (snap) h += '<span>上次记录：<b>' + fmtTs(snap.snapshotAt) + '</b>（' + (snap.entries ? snap.entries.length : 0) + ' 项）</span>';
    else h += '<span>尚未记录本地快照</span>';
    if (diag) h += '<span>读取：' + (diag.ok ? "成功 · " + diag.count + " 条" : "失败" + (diag.code ? " (code " + diag.code + ")" : "")) + '</span>';
    h += '</div>';

    // 操作
    h += '<div class="lb-acts">'
      + '<button class="sm primary" data-act="lb:save">💾 记录当前排行榜数据</button>'
      + '<button class="sm" data-act="lb:refresh">↻ 刷新榜单</button>'
      + '<button class="sm danger" data-act="lb:del">删除本地数据</button>'
      + '</div>';
    h += '</section></div></div>';
    return h;
  }

  // ---------------- 动作 ----------------
  function doSave() {
    var state = ctx.getState ? ctx.getState() : null;
    if (!state) return;
    var svc = getSvc();
    var snapshot = svc && svc.buildSnapshot ? svc.buildSnapshot(state) : null;
    if (!svc || !svc.submitSnapshot || !snapshot) {
      saveLocalSnapshot(state);
      if (ctx.renderView) ctx.renderView();
      if (ctx.toast) ctx.toast("已记录本地排行榜数据");
      return;
    }
    Promise.resolve(svc.submitSnapshot(snapshot)).then(function (res) {
      rememberSuccessfulSubmissions(snapshot, res);
      if (ctx.renderView) ctx.renderView();
      if (res && res.ok && res.status === "submitted") ctx.toast("已记录并上传至 TapTap 排行榜");
      else if (res && res.reason === "config-missing") ctx.toast("已记录本地数据（TapTap 榜单未配置，未上传）");
      else ctx.toast("已记录本地排行榜数据（当前未连接平台，不会上传）");
    }).catch(function () {
      if (ctx.renderView) ctx.renderView();
      ctx.toast("已记录本地排行榜数据");
    });
  }
  function doDelete() {
    var svc = getSvc();
    if (svc && svc.deleteLocalSnapshot) {
      var r = svc.deleteLocalSnapshot();
      if (r && typeof r.catch === "function") r.catch(function () {});
    }
    clearLocalSnapshot();
    try { if (typeof localStorage !== "undefined" && localStorage) localStorage.removeItem(LB_AUTO_SYNC_KEY); } catch (e) { /* ignore */ }
    if (ctx.renderView) ctx.renderView();
    if (ctx.toast) ctx.toast("已删除本地排行榜数据");
  }

  // 十分钟自动记录：本地快照每轮更新；TapTap 只提交有新分数的榜单。
  function autoRecord() {
    var state = ctx.getState ? ctx.getState() : null;
    if (!state) return;
    saveLocalSnapshot(state);
    if (autoSyncInFlight) return;
    var svc = getSvc();
    if (!svc || !svc.buildSnapshot || !svc.submitSnapshot || !svc.getProviderStatus) return;
    var status = svc.getProviderStatus();
    if (!status || status.platformName !== "TapTap") return;
    var snapshot = svc.buildSnapshot(state);
    if (!snapshot || !snapshot.length) return;
    var saved = loadAutoSyncState();
    var changed = snapshot.filter(function (entry) {
      var score = Number(entry && entry.score) || 0;
      return entry && entry.boardId && score > 0 && Number(saved.scores[entry.boardId]) !== score;
    });
    if (!changed.length) return;
    autoSyncInFlight = true;
    Promise.resolve(svc.submitSnapshot(changed)).then(function (res) {
      rememberSuccessfulSubmissions(changed, res);
      autoSyncInFlight = false;
      if (typeof ctx.renderView === "function") ctx.renderView();
    }, function () { autoSyncInFlight = false; });
  }

  function handleAction(act) {
    if (typeof act !== "string" || act.indexOf("lb:") !== 0) return false;
    var rest = act.slice(3);
    if (rest.indexOf("sel:") === 0) { selBoard = rest.slice(4); if (ctx.renderView) ctx.renderView(); return true; }
    if (rest === "refresh") {
      delete platformRows[selBoard]; delete platformDone[selBoard];
      ensureFetch(selBoard, true);
      if (ctx.renderView) ctx.renderView();
      return true;
    }
    if (rest === "save") { doSave(); return true; }
    if (rest === "del") { doDelete(); return true; }
    return true;
  }

  VIEW.init = init;
  VIEW.html = html;
  VIEW.afterRender = afterRender;
  VIEW.handleAction = handleAction;
  VIEW.autoRecord = autoRecord;
})(typeof window !== "undefined" ? window : globalThis);
