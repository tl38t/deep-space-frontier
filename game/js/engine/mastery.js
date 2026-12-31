// ================================================================
// 深空星疆 —— Engine.Mastery v2：军团精通（49 节点 / 7 路线）
// ----------------------------------------------------------------
// 数据源：Data.Mastery（js/data/mastery.js，运行时离线可用）。
// 账本：state.mastery = {
//   version: 2,
//   nodes: { nodeId: confirmedRank },          // 已确认；可用点由有效来源总额 − 已投推导
//   sources: { achCount, corePts, permitLow, permitZero, factions:{}, awakened },
//   titles: { unlocked:{pathId:true}, equipped:pathId|null },
//   reset: { week, weekFreeUsed, firstFreeUsed, legacyFree, paidCount },
//   firstOrders: { "bjDay": { factionId:true } }, // 长期合作首单记录（北京时间）
//   remainders: { recycle:{res:frac}, companion:{res:frac} },
//   extraSeq, legacyMigrated, legacySummary, noticeSeen, anomaly
// }
// 旧版 3 节点（points/earned/spent/nodes）只作迁移摘要，不兑换新点；
// 迁移完成后按当前存档可验证状态补发，旧档额外发一张一次性免费重置权益。
// 无 DOM 依赖；Node 探针可 require（与浏览器 UMD 同名 NSK.Engine.Mastery）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Mastery = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Mastery = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = 2;
  const RESET_COSTS = [100000, 500000, 2000000];
  const WEEK_MS = 7 * 24 * 3600 * 1000;
  const BJ_OFFSET_MS = 8 * 3600 * 1000;
  const DAY_MS = 24 * 3600 * 1000;
  const WORSHIP_REP = 25200;
  const CORE_PTS = [0, 2, 5, 10];   // bodyLevel 0..3 → Lv1..Lv4
  const PERMIT_LOW_PTS = 3;
  const PERMIT_ZERO_PTS = 5;
  const AWAKEN_PTS = 2;
  const TITLE_AT = 30;
  const COMPANION_MAP = {
    fe_ore: "ni_ore", ni_ore: "fe_ore",
    bo_ore: "mx_ore", mx_ore: "bo_ore",
    no_ore: "zr_ore", zr_ore: "no_ore",
    px_ore: "px_ore",
  };
  const COMBAT_KEYS = ["combatLaser", "combatTurret", "missile", "droneControl", "defense", "piloting", "capacitor"];
  const MINING_KEYS = ["mining", "gas"];
  const TITLE_NAMES = {};

  function _Cfg() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Mastery)
      return window.NSK.Data.Mastery;
    if (typeof require === "function") {
      try { return require("../data/mastery.js"); } catch (e) { /* ignore */ }
    }
    return null;
  }
  function _Data() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data) return window.NSK.Data;
    if (typeof require === "function") {
      try {
        return {
          Reputation: require("../data/reputation.js"),
          Factions: require("../data/factions.js"),
          Resources: require("../data/resources.js"),
          Achievements: (function () { try { return require("../data/achievements.js"); } catch (e) { return []; } })(),
        };
      } catch (e) { /* ignore */ }
    }
    return null;
  }
  function _Eng() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Engine) return window.NSK.Engine;
    if (typeof globalThis !== "undefined" && globalThis.NSK && globalThis.NSK.Engine) return globalThis.NSK.Engine;
    return null;
  }

  // ---- 配置索引 ----
  let IDX = null;
  function index() {
    if (IDX) return IDX;
    const cfg = _Cfg();
    const nodes = {}, paths = {}, pathList = [], order = [];
    if (cfg && Array.isArray(cfg.paths)) {
      for (const p of cfg.paths) {
        const path = { id: p.id, name: p.name, title: p.title, nodes: [] };
        for (const n of (p.nodes || [])) {
          const def = {
            id: n.id, name: n.name, effect: n.effect, perLevel: Number(n.perLevel) || 0,
            unit: n.unit || "%", requiresSpent: Number(n.requiresSpent) || 0,
            maxRank: Math.max(1, Math.floor(Number(n.maxRank) || 1)),
            cost: Math.max(1, Math.floor(Number(n.cost) || 1)),
            ultimate: !!n.ultimate, pathId: p.id, pathName: p.name,
            title: p.title, order: order.length,
          };
          nodes[def.id] = def;
          path.nodes.push(def);
          order.push(def.id);
        }
        paths[p.id] = path;
        pathList.push(path);
        TITLE_NAMES[p.id] = p.title || "";
      }
    }
    IDX = {
      cfg: cfg || { version: 2, paths: [] }, nodes, paths, pathList, order,
      ultimateThresholds: (cfg && cfg.ultimateThresholds) || [15, 25],
      titleAt: (cfg && cfg.titleAt) || TITLE_AT,
    };
    return IDX;
  }

  function blankShape() {
    return {
      version: VERSION,
      nodes: {},
      sources: { achCount: 0, corePts: 0, permitLow: false, permitZero: false, factions: {}, awakened: false, rentalPts: 0, checkInPts: 0, towerPts: 0, advancedTasks: 0 },
      titles: { unlocked: {}, equipped: null },
      reset: { week: 0, weekFreeUsed: false, firstFreeUsed: false, legacyFree: 0, paidCount: 0 },
      firstOrders: {},
      remainders: { recycle: {}, companion: {} },
      extraSeq: 0,
      legacyMigrated: false,
      legacySummary: null,
      noticeSeen: false,
      anomaly: "",
      cache: { earned: 0, spent: 0, available: 0, levels: {}, pathSpent: {}, derived: {} },
    };
  }

  function finiteInt(v, d) { const n = Number(v); return isFinite(n) ? Math.floor(n) : (d || 0); }
  function ensureObject(o) { return (o && typeof o === "object" && !Array.isArray(o)) ? o : {}; }

  function sanitizeShape(M) {
    M.version = VERSION;
    if (!M.nodes || typeof M.nodes !== "object" || Array.isArray(M.nodes)) M.nodes = {};
    if (!M.sources || typeof M.sources !== "object" || Array.isArray(M.sources)) M.sources = {};
    M.sources.achCount = Math.max(0, finiteInt(M.sources.achCount, 0));
    M.sources.corePts = Math.max(0, finiteInt(M.sources.corePts, 0));
    M.sources.permitLow = M.sources.permitLow === true;
    M.sources.permitZero = M.sources.permitZero === true;
    M.sources.factions = ensureObject(M.sources.factions);
    M.sources.awakened = M.sources.awakened === true;
    M.sources.checkInPts = Math.max(0, Math.floor(Number(M.sources.checkInPts) || 0));
    M.sources.rentalPts = Math.max(0, Number(M.sources.rentalPts) || 0);
    M.sources.towerPts = Math.max(0, Math.floor(Number(M.sources.towerPts)||0));
    M.sources.advancedTasks = Math.max(0, Math.floor(Number(M.sources.advancedTasks) || 0));
    if (!M.titles || typeof M.titles !== "object" || Array.isArray(M.titles)) M.titles = { unlocked: {}, equipped: null };
    M.titles.unlocked = ensureObject(M.titles.unlocked);
    if (M.titles.equipped != null && !M.titles.unlocked[M.titles.equipped]) M.titles.equipped = null;
    if (!M.reset || typeof M.reset !== "object") M.reset = {};
    M.reset.week = Math.max(0, finiteInt(M.reset.week, 0));
    M.reset.weekFreeUsed = M.reset.weekFreeUsed === true;
    M.reset.firstFreeUsed = M.reset.firstFreeUsed === true;
    M.reset.legacyFree = Math.max(0, finiteInt(M.reset.legacyFree, 0));
    M.reset.paidCount = Math.max(0, finiteInt(M.reset.paidCount, 0));
    M.firstOrders = ensureObject(M.firstOrders);
    if (!M.remainders || typeof M.remainders !== "object") M.remainders = {};
    M.remainders.recycle = ensureObject(M.remainders.recycle);
    M.remainders.companion = ensureObject(M.remainders.companion);
    M.extraSeq = Math.max(0, finiteInt(M.extraSeq, 0));
    if (M.extraLines) {
      const lines = M.extraLines = ensureObject(M.extraLines);
      lines.offset = Math.max(0, finiteInt(lines.offset, M.extraSeq));
      lines.counts = ensureObject(lines.counts);
    }
    if (!M.cache || typeof M.cache !== "object") M.cache = {};
    M.legacyMigrated = M.legacyMigrated === true;
    M.noticeSeen = M.noticeSeen === true;
    if (typeof M.anomaly !== "string") M.anomaly = "";
    return M;
  }

  // ---- 有效来源核对（一次性永久奖励只看真实存档；只增不减）----
  function achievementDoneCount(state) {
    const D = _Data();
    const rows = (D && Array.isArray(D.Achievements)) ? D.Achievements : [];
    const awards = state && state.tech && state.tech.hourAwards ? state.tech.hourAwards : {};
    let n = 0;
    for (const r of rows) {
      if (r && r.id && Object.prototype.hasOwnProperty.call(awards, r.id) && awards[r.id]) n++;
    }
    // 容错：无目录数据时退化为 hourAwards 非空键数（仅探针环境）
    if (!rows.length) for (const k in awards) if (awards[k]) n++;
    return n;
  }
  function corePtsOf(state) {
    const bl = Math.max(0, Math.min(3, finiteInt(state && state.base && state.base.bodyLevel, 0)));
    return CORE_PTS[bl] || 0;
  }
  function reconciledSources(state) {
    const M = state.mastery;
    const S = M.sources;
    const D = _Data();
    const ach = achievementDoneCount(state);
    if (ach > S.achCount) S.achCount = ach;
    const core = corePtsOf(state);
    if (core > S.corePts) S.corePts = core;
    if (state.frontierPermit && state.frontierPermit.unlocked === true) S.permitLow = true;
    if (state.deepSpacePermit && state.deepSpacePermit.unlocked === true) S.permitZero = true;
    // 开放势力首次崇拜（静默集群 questGiver:false 排除）
    const list = (D && D.Factions && Array.isArray(D.Factions.FACTIONS)) ? D.Factions.FACTIONS : [];
    const openIds = list.filter(f => f && f.id && f.questGiver !== false).map(f => f.id);
    for (const fid of openIds) {
      if (S.factions[fid]) continue;
      const acct = (state.factions || []).find(f => f && f.id === fid);
      if (acct && Number(acct.rep) >= WORSHIP_REP) S.factions[fid] = true;
    }
    // 缘分触发时也检查动态声望来源
    if (typeof S.factions === "object") {
      for (const acct of (state.factions || [])) {
        if (!acct || !acct.id) continue;
        if (openIds.length && openIds.indexOf(acct.id) < 0) continue;
        if (Number(acct.rep) >= WORSHIP_REP) S.factions[acct.id] = true;
      }
    }
    // 首名正式团员觉醒（候选不算；解雇不扣）
    if (!S.awakened) {
      for (const m of (state.members || [])) {
        if (m && m.potential && m.potential.unlocked === true) { S.awakened = true; break; }
      }
    }
    return S;
  }
  function achPointsOf(S) { return Math.floor((S && S.achCount || 0) / 2); }
  function factionPointsOf(S) {
    let n = 0; for (const k in (S && S.factions || {})) if (S.factions[k]) n++;
    return n;
  }
  function earnedOf(S) {
    if (!S) return 0;
    const ach = achPointsOf(S);
    const cap = index().cfg.maxAchievementPoints; // 不硬夹 120；无此字段则按目录算
    const achCap = (typeof cap === "number" && cap > 0) ? Math.min(ach, cap) : ach;
    return achCap + (S.corePts || 0) + (S.permitLow ? PERMIT_LOW_PTS : 0) + (S.permitZero ? PERMIT_ZERO_PTS : 0)
      + factionPointsOf(S) + (S.awakened ? AWAKEN_PTS : 0) + (Number(S.checkInPts) || 0) + (Number(S.rentalPts) || 0) + (Number(S.towerPts)||0) + (Number(S.advancedTasks) || 0);
  }

  function rebuild(state) {
    const I = index();
    if (!state || !state.mastery) return null;
    const M = state.mastery;
    const levels = {}, pathSpent = {};
    let spent = 0;
    const nodes = M.nodes;
    for (const p of I.pathList) pathSpent[p.id] = 0;
    for (const id in nodes) {
      const def = I.nodes[id];
      if (!def) continue;
      const r = Math.max(0, Math.min(def.maxRank, finiteInt(nodes[id], 0)));
      if (!r) continue;
      levels[id] = r;
      pathSpent[def.pathId] = (pathSpent[def.pathId] || 0) + r * def.cost;
      spent += r * def.cost;
    }
    const earned = earnedOf(M.sources);
    M.cache = {
      earned: earned, spent: spent, available: Math.max(0, earned - spent),
      levels: levels, pathSpent: pathSpent,
    };
    // 称号：已确认投入首次达到 30 点永久解锁
    for (const p of I.pathList) {
      if ((pathSpent[p.id] || 0) >= I.titleAt && p.title) M.titles.unlocked[p.id] = true;
    }
    if (M.titles.equipped && !M.titles.unlocked[M.titles.equipped]) M.titles.equipped = null;
    return M.cache;
  }

  // 可达顺序复验（逐路线）：普通节点看 requiresSpent；终极按已分配总额阈值
  //   首枚终极需 ≥15；已有终极在树中时次枚需 ≥25（前一枚 5 点计入 allocated）。
  //   待买项自身费用不计入判断（只用已分配额比较）。返回 {ok, spent, err}
  function reachablePath(defs, target, thresholds) {
    const rem = {}, costs = {};
    let left = 0, spent = 0;
    for (const def of defs) {
      const t = Math.max(0, finiteInt(target[def.id], 0));
      if (t > def.maxRank) return { ok: false, err: "节点「" + def.name + "」等级越界", spent: 0 };
      rem[def.id] = t; left += t; costs[def.id] = def.cost;
      spent += t * def.cost;
    }
    let allocated = 0, ultCount = 0, guard = 0;
    while (left > 0) {
      if (guard++ > 500) return { ok: false, err: "前置校验死循环" };
      let moved = false, blocked = null;
      for (const def of defs) {
        if (rem[def.id] <= 0) continue;
        let need = def.requiresSpent;
        if (def.ultimate) need = thresholds[Math.min(1, ultCount)];
        if (allocated >= need) {
          rem[def.id]--;
          allocated += def.cost;
          if (def.ultimate) ultCount++;
          left--;
          moved = true;
          break;
        }
        if (!blocked) { blocked = def; blocked.need = need; }
      }
      if (!moved) {
        return {
          ok: false,
          err: "前置不足：「" + (blocked ? blocked.name : "节点") + "」需本路线已投 " + (blocked ? blocked.need : 0) + " 点（当前可计 " + allocated + " 点）",
          spent: spent,
        };
      }
    }
    if (spent !== allocated) return { ok: false, err: "点数核算异常", spent: spent };
    return { ok: true, spent: spent };
  }

  // 校验已确认节点：非法节点/等级/超支/前置不合法 → 清空已投回未分配并提示；永久权益保留
  function validateConfirmed(state) {
    const I = index();
    const M = state.mastery;
    const problems = [];
    let rawInvalid = false;
    for (const id in (M.nodes || {})) {
      const def = I.nodes[id];
      const r = M.nodes[id];
      if (!def) { problems.push("未知节点：" + id); rawInvalid = true; continue; }
      if (typeof r !== "number" || !isFinite(r) || r < 0 || Math.floor(r) !== r || r > def.maxRank) {
        problems.push("非法等级：" + id + "=" + r); rawInvalid = true;
      }
    }
    if (rawInvalid) return { ok: false, problems: problems };
    const target = {};
    for (const id in M.nodes) { const def = I.nodes[id]; if (def) target[id] = finiteInt(M.nodes[id], 0); }
    for (const p of I.pathList) {
      const rc = reachablePath(p.nodes, target, I.ultimateThresholds);
      if (!rc.ok) problems.push(rc.err + "（" + p.name + "）");
    }
    const totalSpent = sumSpent(target);
    const earned = earnedOf(M.sources);
    if (totalSpent > earned) problems.push("已投超过累计点数：" + totalSpent + "/" + earned);
    if (problems.length) return { ok: false, problems: problems };
    return { ok: true };
  }
  function pathSpentOf(nodesMap, pathId) {
    const I = index();
    const p = I.paths[pathId];
    if (!p) return 0;
    let s = 0;
    for (const def of p.nodes) s += Math.max(0, finiteInt(nodesMap[def.id], 0)) * def.cost;
    return s;
  }
  function sumSpent(nodesMap) {
    const I = index();
    let s = 0;
    for (const id in nodesMap) { const def = I.nodes[id]; if (def) s += Math.max(0, finiteInt(nodesMap[id], 0)) * def.cost; }
    return s;
  }

  // ---- 旧档迁移 + 幂等读档入口 ----
  function ensure(state, now) {
    if (!state || typeof state !== "object") return null;
    let raw = state.mastery;
    let migrated = false;
    if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
      // 完全没有 mastery 字段（新档/极旧畸形容档）：直接建空账本，不发旧档补偿
      state.mastery = blankShape();
    } else if (raw.version !== VERSION) {
      const old = raw;
      const oldNodes = ensureObject(old.nodes);
      const summary = {
        points: finiteInt(old.points, 0), earned: finiteInt(old.earned, 0), spent: finiteInt(old.spent, 0),
        nodes: Object.assign({}, oldNodes),
      };
      state.mastery = blankShape();
      state.mastery.legacyMigrated = true;
      state.mastery.legacySummary = summary;
      state.mastery.reset.legacyFree = 1;
      state.mastery.noticeSeen = false;
      migrated = true;
    }
    let M = sanitizeShape(state.mastery);
    // 异常清洗：先按真实来源核对，再校验已确认树
    reconciledSources(state);
    const chk = validateConfirmed(state);
    if (!chk.ok) {
      const msg = chk.problems.slice(0, 3).join("；");
      M.anomaly = "精通配置异常，已退回未分配（" + msg + "）";
      M.nodes = {};
      M.titles.equipped = null;
    } else if (M.anomaly && chk.ok && Object.keys(M.nodes).length > 0) {
      // 保留提示直到玩家读下一次干净状态
    }
    rebuild(state);
    if (migrated) {
      // 迁移后按新规则补发点数，不保留旧点
      M.cache.migrated = true;
    }
    return M;
  }

  function refresh(state, now) {
    if (!state || !state.mastery || state.mastery.version !== VERSION) return ensure(state, now);
    reconciledSources(state);
    rebuild(state);
    return state.mastery.cache;
  }

  function levelOf(state, nodeId) {
    if (!state || !state.mastery) return 0;
    const M = state.mastery;
    if (M.version !== VERSION) ensure(state);
    const lv = M.cache && M.cache.levels ? M.cache.levels[nodeId] : 0;
    return lv || 0;
  }
  function pathSpent(state, pathId) {
    if (!state || !state.mastery) return 0;
    if (state.mastery.version !== VERSION) ensure(state);
    return (state.mastery.cache && state.mastery.cache.pathSpent && state.mastery.cache.pathSpent[pathId]) || 0;
  }
  function totals(state) {
    if (!state || !state.mastery) return { earned: 0, spent: 0, available: 0 };
    if (state.mastery.version !== VERSION) ensure(state);
    const c = state.mastery.cache || rebuild(state);
    return { earned: c.earned || 0, spent: c.spent || 0, available: c.available || 0 };
  }

  // ---- 草稿校验（确认时按可达顺序复验整份草稿）----
  function validatePlan(state, draft, opts) {
    const I = index();
    if (!state || !state.mastery) return { ok: false, err: "存档未就绪" };
    if (state.mastery.version !== VERSION) ensure(state);
    const M = state.mastery;
    refresh(state);
    const confirmed = M.cache.levels || {};
    const target = {};
    for (const id in (draft || {})) {
      const def = I.nodes[id];
      if (!def) return { ok: false, err: "未知节点：" + id };
      const v = draft[id];
      if (typeof v !== "number" || !isFinite(v) || Math.floor(v) !== v) return { ok: false, err: "等级非法：" + id };
      if (v < 0 || v > def.maxRank) return { ok: false, err: "节点「" + def.name + "」等级越界" };
      if (v > 0) target[id] = v;
    }
    for (const id in confirmed) {
      if ((target[id] || 0) < confirmed[id]) {
        return { ok: false, err: "已确认的「" + I.nodes[id].name + "」只能通过重置降低" };
      }
    }
    // 可达顺序复验（逐路线；按已投总额判断前置，不含本次待买项自身费用）
    const waypoints = {};
    for (const p of I.pathList) {
      const rc = reachablePath(p.nodes, target, I.ultimateThresholds);
      if (!rc.ok) return { ok: false, err: rc.err };
      waypoints[p.id] = rc.spent;
    }
    const totalCost = sumSpent(target);
    const earned = M.cache.earned;
    if (totalCost > earned) return { ok: false, err: "精通点不足（需 " + (totalCost - M.cache.spent) + "，可用 " + M.cache.available + "）" };
    const newTitles = [];
    for (const p of I.pathList) {
      if ((waypoints[p.id] || 0) >= I.titleAt && p.title && !M.titles.unlocked[p.id]) newTitles.push(p.title);
    }
    return {
      ok: true, nodes: target, cost: totalCost, delta: totalCost - M.cache.spent,
      earned: earned, available: M.cache.available, pathSpent: waypoints, newTitles: newTitles,
    };
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function _speedsOf(state) {
    return {
      smelt: industrySpeedMult(state, "smelt"),
      manufacture: industrySpeedMult(state, "manufacture"),
      equip: industrySpeedMult(state, "equip"),
      booster: industrySpeedMult(state, "booster"),
      build: industrySpeedMult(state, "build"),
    };
  }
  function _rebaseProd(state, now, fromSp, toSp) {
    const E = _Eng();
    if (!E || !E.Production || !E.Production.rebaseMasteryProgress) return;
    try { E.Production.rebaseMasteryProgress(state, now, fromSp, toSp); } catch (e) { /* ignore */ }
  }
  function _rebaseTech(state, now) {
    const E = _Eng();
    if (!E || !E.Tech || !E.Tech.rebaseResearchSpeed) return;
    try { E.Tech.rebaseResearchSpeed(state, now); } catch (e) { /* ignore */ }
  }

  // 确认加点（原子：校验 → 结算到当前 → 应用 → 存档；存档失败回滚）
  function confirm(state, draft, opts) {
    opts = opts || {};
    const now = typeof opts.now === "number" ? opts.now : Date.now();
    const oldSpC = _speedsOf(state);
    // 先结算到变更时刻（已付款批次保持快照，过去收益不重算）
    if (!opts.noSettle) {
      const S = _Eng() && _Eng().Settle;
      if (S && S.settle) { try { S.settle(state, now); } catch (e) { /* 结算失败不阻断确认，交由存档校验 */ } }
    }
    if (state.mastery.version !== VERSION) ensure(state, now);
    const check = validatePlan(state, draft, opts);
    if (!check.ok) return { ok: false, err: check.err };
    const M = state.mastery;
    const snap = clone(M);
    const hpChange = (M.nodes.combat_defense || 0) !== (check.nodes.combat_defense || 0)
      ? globalThis.window?.NSK?.Data?.Ships?.captureHpChange?.(state) : null;
    // 应用已确认节点（draft 仅包含非零）
    M.nodes = clone(check.nodes);
    const unlockedNow = [];
    for (const p of index().pathList) {
      if ((check.pathSpent[p.id] || 0) >= index().titleAt && p.title && !M.titles.unlocked[p.id]) {
        M.titles.unlocked[p.id] = true;
        unlockedNow.push(p.id);
      }
    }
    rebuild(state);
    hpChange?.apply();
    const newSpC = _speedsOf(state);
    _rebaseProd(state, now, oldSpC, newSpC);
    _rebaseTech(state, now);
    if (typeof opts.save === "function") {
      let ok = false;
      try { ok = opts.save() !== false; } catch (e) { ok = false; }
      if (!ok) {
        state.mastery = snap;
        rebuild(state);
        hpChange?.restore();
        // 存档失败回滚：把时间锚按反向比值恢复
        _rebaseProd(state, now, newSpC, oldSpC);
        _rebaseTech(state, now);
        return { ok: false, err: "存档写入失败，加点已回滚" };
      }
    }
    return {
      ok: true, nodes: clone(M.nodes), cost: check.cost, delta: check.delta,
      available: M.cache.available, newTitles: unlockedNow,
    };
  }

  // ---- 重置（全树洗点）----
  function bjDayKey(now) { return String(Math.floor((Number(now || Date.now()) + BJ_OFFSET_MS) / DAY_MS)); }
  // 北京时间周一 00:00 为界的周号（相对 epoch）
  function weekOf(now) {
    const local = Number(now || Date.now()) + BJ_OFFSET_MS;
    const day = Math.floor(local / DAY_MS);              // 北京日序号
    // 1970-01-01 是周四；周一为起点 ⇒ (day + 3) % 7
    const dow = ((day + 3) % 7 + 7) % 7;                 // 0=周一
    return Math.floor((day - dow) / 7);
  }
  function resetQuote(state, now) {
    if (!state || !state.mastery || state.mastery.version !== VERSION) ensure(state, now);
    const M = state.mastery;
    const R = M.reset;
    const nowMs = typeof now === "number" ? now : Date.now();
    const rawWeek = weekOf(nowMs);
    const effWeek = Math.max(rawWeek, R.week || 0);
    const newWeek = effWeek > (R.week || 0);
    const weekUsed = newWeek ? false : R.weekFreeUsed === true;
    const paidCount = newWeek ? 0 : (R.paidCount || 0);
    let free = false, kind = "", cost = 0, left = 0;
    if (!weekUsed) { free = true; kind = "weekly"; }
    else if (!R.firstFreeUsed) { free = true; kind = "first"; }
    else if ((R.legacyFree || 0) > 0) { free = true; kind = "legacy"; }
    else { kind = "paid"; cost = RESET_COSTS[Math.min(RESET_COSTS.length - 1, paidCount)]; }
    const spent = M.cache.spent || 0;
    let next = null;
    {
      const w2 = (kind === "weekly") ? true : weekUsed;
      const f2 = (kind === "first") ? true : R.firstFreeUsed;
      const l2 = (kind === "legacy") ? Math.max(0, (R.legacyFree || 0) - 1) : (R.legacyFree || 0);
      const p2 = (kind === "paid") ? paidCount + 1 : paidCount;
      if (!w2) next = { free: true, kind: "weekly", cost: 0 };
      else if (!f2) next = { free: true, kind: "first", cost: 0 };
      else if (l2 > 0) next = { free: true, kind: "legacy", cost: 0 };
      else next = { free: false, kind: "paid", cost: RESET_COSTS[Math.min(RESET_COSTS.length - 1, p2)] };
    }
    const token = [effWeek, kind, cost, spent, M.cache.earned || 0].join("|");
    return {
      ok: true, week: effWeek, rawWeek: rawWeek, newWeek: newWeek,
      free: free, kind: kind, cost: cost, refund: spent,
      paidCount: paidCount, next: next, token: token,
      credits: Math.max(0, Number(state.res && state.res.credits) || 0),
      canAfford: free || (Number(state.res && state.res.credits) || 0) >= cost,
      emptyTree: spent <= 0,
    };
  }
  function reset(state, opts) {
    opts = opts || {};
    const now = typeof opts.now === "number" ? opts.now : Date.now();
    if (!state || !state.mastery) return { ok: false, err: "存档未就绪" };
    ensure(state, now);
    const M = state.mastery;
    const q = resetQuote(state, now);
    if (opts.token != null && opts.token !== q.token) return { ok: false, stale: true, err: "重置报价已更新，请重新确认", quote: q };
    if (q.emptyTree) return { ok: false, err: "尚未投入任何精通点，无需重置", quote: q };
    if (!q.free && q.credits < q.cost) return { ok: false, short: true, err: "星币不足（需 " + q.cost.toLocaleString("en-US") + "）", quote: q };
    const oldSpR = _speedsOf(state);
    // 先结算到变更时刻
    if (!opts.noSettle) {
      const S = _Eng() && _Eng().Settle;
      if (S && S.settle) { try { S.settle(state, now); } catch (e) { /* ignore */ } }
    }
    // 结算后重取报价（避免状态变化）
    const q2 = resetQuote(state, now);
    if (!q2.free && (Number(state.res && state.res.credits) || 0) < q2.cost)
      return { ok: false, short: true, err: "星币不足", quote: q2 };
    const snap = clone(M);
    const creditsBefore = Number(state.res && state.res.credits) || 0;
    const hpChange = M.nodes.combat_defense ? globalThis.window?.NSK?.Data?.Ships?.captureHpChange?.(state) : null;
    let newSpR = null;
    try {
      if (!q2.free) state.res.credits = creditsBefore - q2.cost;
      const R = M.reset;
      if (q2.newWeek) { R.week = q2.week; R.weekFreeUsed = false; R.paidCount = 0; }
      if (q2.kind === "weekly") R.weekFreeUsed = true;
      else if (q2.kind === "first") R.firstFreeUsed = true;
      else if (q2.kind === "legacy") R.legacyFree = Math.max(0, R.legacyFree - 1);
      else R.paidCount = (q2.newWeek ? 0 : (R.paidCount || 0)) + 1;
      if (!R.week) R.week = q2.week;
      M.nodes = {};
      // 称号纯展示，重置保留已解锁与佩戴（reset 不清称号）
      rebuild(state);
      hpChange?.apply();
      newSpR = _speedsOf(state);
      _rebaseProd(state, now, oldSpR, newSpR);
      _rebaseTech(state, now);
      if (typeof opts.save === "function") {
        let ok = false;
        try { ok = opts.save() !== false; } catch (e) { ok = false; }
        if (!ok) throw new Error("存档写入失败，重置已回滚");
      }
    } catch (e) {
      state.mastery = snap;
      hpChange?.restore();
      state.res.credits = creditsBefore;
      rebuild(state);
      if (newSpR) { _rebaseProd(state, now, newSpR, oldSpR); _rebaseTech(state, now); }
      return { ok: false, err: e.message || "重置失败" };
    }
    return { ok: true, refund: q2.refund, paid: q2.free ? 0 : q2.cost, kind: q2.kind, free: q2.free, quote: resetQuote(state, now) };
  }

  // ---- 称号 ----
  function titleInfo(state) {
    if (!state.mastery || state.mastery.version !== VERSION) ensure(state);
    const I = index();
    const M = state.mastery;
    const unlocked = I.pathList.filter(p => M.titles.unlocked[p.id]).map(p => ({ id: p.id, title: p.title }));
    return { unlocked: unlocked, equipped: M.titles.equipped || null, equippedTitle: M.titles.equipped && M.titles.unlocked[M.titles.equipped] ? I.paths[M.titles.equipped].title : null };
  }
  function setTitle(state, pathId, opts) {
    opts = opts || {};
    ensure(state);
    const M = state.mastery;
    if (pathId != null && pathId !== "") {
      if (!M.titles.unlocked[pathId]) return { ok: false, err: "称号尚未解锁" };
    } else pathId = null;
    const snap = clone(M);
    M.titles.equipped = pathId;
    if (typeof opts.save === "function") {
      let ok = false;
      try { ok = opts.save() !== false; } catch (e) { ok = false; }
      if (!ok) { state.mastery = snap; return { ok: false, err: "存档写入失败" }; }
    }
    return { ok: true, equipped: pathId, title: pathId ? index().paths[pathId].title : null };
  }

  // 纯查询：该势力在当日是否尚未产生首单记录（预览用，不写入）
  function isFirstOrderPending(state, factionId, now) {
    if (!state || !state.mastery) return true;
    if (state.mastery.version !== VERSION) ensure(state);
    const key = bjDayKey(now == null ? Date.now() : now);
    const day = state.mastery.firstOrders[key];
    return !(day && day[factionId]);
  }
  // ---- 跨日首单（贸易·长期合作）----
  function claimFirstOrder(state, factionId, now) {
    if (!state.mastery || state.mastery.version !== VERSION) ensure(state);
    const M = state.mastery;
    const key = bjDayKey(now);
    const day = M.firstOrders[key] || (M.firstOrders[key] = {});
    // 清理旧日记录（保留最近 7 天）
    for (const k of Object.keys(M.firstOrders)) if (Number(k) < Number(key) - 7) delete M.firstOrders[k];
    if (day[factionId]) return { first: false, bonus: false, key: key };
    day[factionId] = true;
    const active = levelOf(state, "trade_partner") >= 1;
    return { first: true, bonus: active, key: key };
  }

  // ---- 资源余量（重置不清）----
  function companionAdd(state, mainOre, amount) {
    if (!state || !state.mastery) return 0;
    const target = COMPANION_MAP[mainOre];
    if (!target || !(amount > 0)) return 0;
    if (!state.mastery || state.mastery.version !== VERSION) ensure(state);
    if (!state.mastery.remainders.companion) state.mastery.remainders.companion = {};
    const rem = state.mastery.remainders.companion;
    const total = (Number(rem[target]) || 0) + amount * 0.08;
    const give = Math.floor(total + 1e-9);
    rem[target] = Math.max(0, total - give);
    if (give > 0) {
      if (!state.res) state.res = {};
      state.res[target] = (state.res[target] || 0) + give;
    }
    return give;
  }
  // 零损耗工艺返还：按实际支付白名单材料，每资源累计余数，满 20 返 1
  function recycleReturn(state, paidCost) {
    if (!state || !state.mastery) return [];
    if (state.mastery.version !== VERSION) ensure(state);
    if (!state.mastery.remainders.recycle) state.mastery.remainders.recycle = {};
    const rem = state.mastery.remainders.recycle;
    const got = [];
    for (const k in (paidCost || {})) {
      if (!isWhitelistMaterial(k)) continue;
      const amt = Math.max(0, Number(paidCost[k]) || 0);
      if (!(amt > 0)) continue;
      const total = (Number(rem[k]) || 0) + amt * 0.05;
      const give = Math.floor(total + 1e-9);
      rem[k] = Math.max(0, total - give);
      if (give > 0) {
        if (!state.res) state.res = {};
        state.res[k] = (state.res[k] || 0) + give;
        got.push({ key: k, qty: give });
      }
    }
    return got;
  }
  function isWhitelistMaterial(key) {
    if (typeof key !== "string") return false;
    if (key === "credits" || key === "fuel" || key === "lp") return false;
    if (key.indexOf("art:") === 0 || key.indexOf("calibration:") === 0 || key.indexOf("blueprint:") === 0) return false;
    const D = _Data();
    const R = D && D.Resources;
    if (!R) return /^(fe|ni|bo|mx|no|zr|px)_(ore|alloy)$/.test(key) || /_gas$|_fullerene$/.test(key) || /^planet_/.test(key);
    if (R.ORE && R.ORE[key]) return true;
    if (R.GAS && R.GAS[key]) return true;
    if (R.MINERAL && R.MINERAL[key]) return key !== "morph_alloy";
    if (R.PLANET && R.PLANET[key]) return true;
    return false;
  }

  // ---- 确认配置缓存 ----
  function lv(state, id) { return levelOf(state, id); }

  function miningYieldMult(state, kind) {
    // kind: "ore" | "gas" | "moon"
    const survey = lv(state, "mining_survey") * 0.01;
    let pct = 0;
    if (kind === "ore") pct = lv(state, "mining_ore") * 0.03 + survey;
    else if (kind === "gas") pct = lv(state, "mining_gas") * 0.03 + survey;
    else if (kind === "moon") pct = lv(state, "mining_moon") * 0.04;
    let m = 1 + pct;
    if ((kind === "ore" || kind === "gas") && lv(state, "mining_resonance") >= 1) m *= 1.10;
    return m;
  }
  function companionActive(state) { return lv(state, "mining_companion") >= 1; }

  // 工业
  function industrySpeedMult(state, kind) {
    // kind: "smelt" | "manufacture" (component) | "equip" | "build" | "booster"
    let pct = 0;
    if (kind === "smelt") pct = lv(state, "industry_refine") * 0.04;
    else if (kind === "manufacture" || kind === "equip") pct = lv(state, "industry_line") * 0.03;
    else if (kind === "build") pct = lv(state, "industry_dock") * 0.04;
    else if (kind === "booster") pct = lv(state, "industry_chem") * 0.04;
    return 1 + pct;
  }
  function precisionRate(state) { return lv(state, "industry_precision") * 0.01; }
  function recycleActive(state) { return lv(state, "industry_recycle") >= 1; }
  function extraActive(state) { return lv(state, "industry_extra") >= 1; }
  const EXTRA_CHANCE = 0.08;
  // 每条生产线独立计数，离线逐队列结算与在线交错结算使用相同的随机序列。
  function rollExtra(state, eligible, line = "default") {
    if (!eligible) return false;
    if (!state.mastery || state.mastery.version !== VERSION) ensure(state);
    const M = state.mastery;
    // 旧存档只记录总批数，首次升级时固定起点，后续新生产线不受其他线进度影响。
    if (!M.extraLines) M.extraLines = { offset: M.extraSeq || 0, counts: {} };
    const { offset, counts } = M.extraLines;
    const seq = (counts[line] = Math.max(offset, finiteInt(counts[line], offset)) + 1);
    M.extraSeq = (M.extraSeq || 0) + 1;
    let salt = 0xE87A;
    for (let i = 0; i < line.length; i++) salt = Math.imul(salt ^ line.charCodeAt(i), 16777619);
    const seed = ((state.rngSeed || 0) ^ Math.imul(seq >>> 0, 0x9E3779B1) ^ salt) >>> 0;
    let x = seed || 1;
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    return (x / 4294967296) < EXTRA_CHANCE;
  }

  // 战斗
  function combatFireMult(state, enemyKind) {
    let m = 1 + lv(state, "combat_fire") * 0.02;
    if ((enemyKind === "elite" || enemyKind === "boss") && lv(state, "combat_elite") >= 1) m *= 1.20;
    return m;
  }
  function combatEliteMult(state) { return lv(state, "combat_elite") >= 1 ? 1.20 : 1; }
  function combatDefenseMult(state) { return 1 + lv(state, "combat_defense") * 0.03; }
  function combatHitAdd(state) { return lv(state, "combat_aim") * 1; }
  function combatDodgeAdd(state) { return lv(state, "combat_dodge") * 1; }
  function lastDefenseActive(state, structureRatio) {
    return lv(state, "combat_last") >= 1 && structureRatio != null && structureRatio < LAST_DEFENSE_RATIO;
  }
  const LAST_DEFENSE_MULT = 0.75;
  const LAST_DEFENSE_RATIO = 0.30;

  // 探索
  function exploreSpeedMult(state) { return 1 + lv(state, "explore_speed") * 0.03; }
  function exploreSuccessAdd(state) { return lv(state, "explore_success") * 0.01; }
  function probeCostMult(state) { return 1 - lv(state, "explore_probe") * 0.03; }
  function exploreRareMult(state) { return 1 + lv(state, "explore_rare") * 0.04; }
  function secondParseActive(state) { return lv(state, "explore_second") >= 1; }
  const SECOND_PARSE_CHANCE = 0.10;
  function cosmicMult(state) { return lv(state, "explore_cosmic") >= 1 ? 1.50 : 1; }

  // 贸易
  function tradeCreditMult(state) { return 1 + lv(state, "trade_credits") * 0.04; }
  function tradeRepMult(state) { return 1 + lv(state, "trade_rep") * 0.03; }
  function tradeLpMult(state) { return 1 + lv(state, "trade_lp") * 0.03; }
  function tradeBountyMult(state) { return 1 + lv(state, "trade_bounty") * 0.03; }
  // 只返回额外乘区（1−0.02×lv）；最终 clamp 最低 0.60 在 faction-shop.supplyFactor 统一做
  function tradeSupplyFactor(state) { return 1 - lv(state, "trade_supply") * 0.02; }
  function tradePartnerMult(state) { return lv(state, "trade_partner") >= 1 ? 1.5 : 1; }
  function strategicPurchase(state) { return lv(state, "trade_purchase") >= 1; }

  // 后勤
  function supportBaseFuelMult(state) { return 1 - lv(state, "support_base") * 0.03; }
  function supportCombatFuelMult(state) { return 1 - lv(state, "support_fuel") * 0.03; }
  function supportRoutePenalty(state) { return lv(state, "support_route") * 0.01; }
  function supportRepairMult(state) { return 1 + lv(state, "support_repair") * 0.05; }
  function supportAmmoMult(state) { return 1 - lv(state, "support_ammo") * 0.03; }
  function supportEmergency(state) { return lv(state, "support_emergency") >= 1; }
  function supportNetwork(state) { return lv(state, "support_network") >= 1; }

  // 管理
  function managementXpPct(state, key, training) {
    let pct = lv(state, "management_training") * 0.03;
    if (key === "mining" || key === "gas") pct += lv(state, "mining_training") * 0.05;
    else if (key === "archaeology") pct += lv(state, "explore_training") * 0.05;
    else if (COMBAT_KEYS.indexOf(key) >= 0) pct += lv(state, "combat_training") * 0.05;
    if (training) pct += lv(state, "management_drill") * 0.05;
    return pct;
  }
  function xpMult(state, key, training) { return 1 + managementXpPct(state, key, training); }
  function wageMult(state) { return 1 - lv(state, "management_wage") * 0.03; }
  function recruitPriceMult(state) { return 1 - lv(state, "management_recruit") * 0.04; }
  function researchSpeedMult(state) { return 1 + lv(state, "management_research") * 0.02; }
  function hunterActive(state) { return lv(state, "management_hunter") >= 1; }
  function freeWageSlots(state) { return lv(state, "management_staff") >= 1 ? 5 : 3; }

  // ---- 摘要（UI 唯一数据出口）----
  function summary(state) {
    if (!state || !state.mastery || state.mastery.version !== VERSION) ensure(state);
    const I = index();
    const M = state.mastery;
    refresh(state);
    const src = M.sources;
    const breakdown = {
      achievements: { count: src.achCount, points: achPointsOf(src) },
      core: { level: Math.max(0, Math.min(3, finiteInt(state.base && state.base.bodyLevel, 0))), points: src.corePts || 0 },
      permitLow: { unlocked: !!src.permitLow, points: src.permitLow ? PERMIT_LOW_PTS : 0 },
      permitZero: { unlocked: !!src.permitZero, points: src.permitZero ? PERMIT_ZERO_PTS : 0 },
      factions: { count: factionPointsOf(src), points: factionPointsOf(src), ids: Object.keys(src.factions || {}) },
      awakened: { done: !!src.awakened, points: src.awakened ? AWAKEN_PTS : 0 },
    };
    const total = earnedOf(src);
    const nextAchPts = (Math.floor((src.achCount || 0) / 2) + 1) * 2;
    const paths = I.pathList.map(p => {
      const confirmedPath = (M.cache.pathSpent && M.cache.pathSpent[p.id]) || 0;
      let ultCount = 0;
      for (const d of p.nodes) if (d.ultimate && ((M.cache.levels && M.cache.levels[d.id]) || 0) > 0) ultCount++;
      // 按已确认投入判断各节点前置是否满足（已达最大级也算 reached）
      let alloc = confirmedPath;
      const maxedIds = {};
      for (const d of p.nodes) if (((M.cache.levels && M.cache.levels[d.id]) || 0) >= d.maxRank) maxedIds[d.id] = true;
      const nodes = p.nodes.map((def, idx) => {
        const cur = (M.cache.levels && M.cache.levels[def.id]) || 0;
        const need = def.ultimate ? I.ultimateThresholds[Math.min(1, ultCount)] : def.requiresSpent;
        const prereq = confirmedPath >= need;
        const maxed = cur >= def.maxRank;
        const nextCost = maxed ? null : def.cost;
        const affordable = !maxed && M.cache.available >= def.cost;
        let status;
        if (maxed) status = "maxed";
        else if (!prereq) status = "locked";
        else if (!affordable) status = "nopoints";
        else status = "ready";
        return {
          id: def.id, name: def.name, effect: def.effect, perLevel: def.perLevel, unit: def.unit,
          requiresSpent: def.requiresSpent, prereqNeed: need, maxRank: def.maxRank, cost: def.cost, ultimate: def.ultimate,
          level: cur, nextCost: nextCost, maxed: maxed, prereq: prereq, status: status,
        };
      });
      const spent = confirmedPath;
      const maxSpent = p.nodes.reduce((s, d) => s + d.maxRank * d.cost, 0);
      return {
        id: p.id, name: p.name, title: p.title,
        spent: spent, max: maxSpent,
        titleUnlocked: !!M.titles.unlocked[p.id],
        titleReached: spent >= I.titleAt,
        nodes: nodes,
      };
    });
    return {
      version: VERSION,
      earned: total, spent: M.cache.spent, available: M.cache.available,
      breakdown: breakdown, nextAchievementAt: nextAchPts,
      paths: paths, titles: titleInfo(state),
      legacyMigrated: M.legacyMigrated === true,
      legacySummary: M.legacySummary || null, noticeSeen: M.noticeSeen === true,
      anomaly: M.anomaly || "",
      reset: resetQuote(state),
    };
  }

  function markNoticeSeen(state, opts) {
    ensure(state);
    state.mastery.noticeSeen = true;
    if (opts && typeof opts.save === "function") { try { opts.save(); } catch (e) { /* ignore */ } }
  }

  return {
    VERSION, RESET_COSTS, CORE_PTS, PERMIT_LOW_PTS, PERMIT_ZERO_PTS, AWAKEN_PTS, TITLE_AT,
    EXTRA_CHANCE, SECOND_PARSE_CHANCE, COMPANION_MAP, LAST_DEFENSE_MULT, LAST_DEFENSE_RATIO,
    index, blankShape, ensure, refresh, rebuild, reconcile: refresh, validateConfirmed,
    levelOf, pathSpent, totals, summary, validatePlan, confirm, resetQuote, reset, titleInfo, setTitle,
    markNoticeSeen, claimFirstOrder, isFirstOrderPending, companionAdd, recycleReturn, isWhitelistMaterial, rollExtra,
    miningYieldMult, companionActive, industrySpeedMult, precisionRate, recycleActive, extraActive,
    combatFireMult, combatEliteMult, combatDefenseMult, combatHitAdd, combatDodgeAdd, lastDefenseActive,
    exploreSpeedMult, exploreSuccessAdd, probeCostMult, exploreRareMult, secondParseActive, cosmicMult,
    tradeCreditMult, tradeRepMult, tradeLpMult, tradeBountyMult, tradeSupplyFactor, tradePartnerMult, strategicPurchase,
    supportBaseFuelMult, supportCombatFuelMult, supportRoutePenalty, supportRepairMult, supportAmmoMult, supportEmergency, supportNetwork,
    managementXpPct, xpMult, wageMult, recruitPriceMult, researchSpeedMult, hunterActive, freeWageSlots,
    weekOf, bjDayKey, achievementDoneCount, earnedOf, resetCosts: RESET_COSTS,
    // 兼容旧 UI/旧探测的只读别名（禁止写余额）
    MAX_LEVEL: 5, NODES: [],
  };
});
