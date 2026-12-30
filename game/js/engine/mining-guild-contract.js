// ================================================================
// 深空星疆 —— Engine.MiningGuildContract：第五轮矿业公会专项委托
//   唯一数据入口：Data.MiningGuildContract；使用共享接取额度与 state.miningGuildContract，
//   不碰常规委托 / 商店 / 声望门槛 / 经济公式 / 常规首单记录。
//   计数入口 recordMining 只由 settle 主矿入库那一行调用：
//     · 只认 Data.Resources.ORE（普通原矿），气 / 月矿 / 伴生 / 事件奖励 / 购买 / 返料都不走这里；
//     · 接取前不计数（active 不存在）；达标封顶；小数留余量，展示层再取整。
//   日号 = 北京时间（UTC+8）零点；有效日号不得倒退（只向前推进）。
// ================================================================
(function (root, factory) {
  var mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.MiningGuildContract = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var clock = null;
  function nowMs() { return clock ? Number(clock()) : Date.now(); }
  function setClock(fn) { clock = (typeof fn === "function") ? fn : null; }
  function D() {
    var n = (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
    return n && n.Data ? n.Data : null;
  }
  function E() {
    var n = (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
    return n && n.Engine ? n.Engine : null;
  }
  function C() {
    var d = D();
    return d && d.MiningGuildContract ? d.MiningGuildContract : null;
  }
  function dayOf(ms) {
    var FS = E() && E().FactionShop;
    if (FS && typeof FS.dayOf === "function") return FS.dayOf(ms);
    return Math.floor((Number(ms || 0) + 8 * 3600 * 1000) / (24 * 3600 * 1000));
  }
  function hash32(text) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  function blank(d) {
    return {
      version: 2, day: d, pendingDay: -1, pendingStoryId: null,
      active: null, used: [], lastStoryId: null, round: 0,
      history: [], seen: [], mementos: {}, lastAbandonDay: null
    };
  }
  function ensure(state, at) {
    if (!state) return null;
    var d = dayOf(at == null ? nowMs() : at);
    var c = state.miningGuildContract;
    if (!c || typeof c !== "object" || Array.isArray(c)) { c = blank(d); state.miningGuildContract = c; }
    if (c.version !== 2) {
      // 旧版在预览时就把本篇放进了轮换池。
      if (!c.active && c.pendingStoryId && Array.isArray(c.used)) c.used = c.used.filter(id => id !== c.pendingStoryId);
      c.version = 2;
    }
    var b = blank(d);
    for (var k in b) if (!Object.prototype.hasOwnProperty.call(c, k)) c[k] = b[k];
    if (!Array.isArray(c.used)) c.used = [];
    if (!Array.isArray(c.history)) c.history = [];
    if (!Array.isArray(c.seen)) c.seen = [];
    if (!c.mementos || typeof c.mementos !== "object" || Array.isArray(c.mementos)) c.mementos = {};
    if (c.active && c.active.status !== "accepted" && c.active.status !== "ready") c.active = null;
    // 有效日号只能前进，禁止系统回拨 / 读旧档把日号拉回去重抽。
    if (Number(c.day) > d) d = Number(c.day);
    if (c.active) d = Math.max(d, Number(c.active.acceptedDay) || d);
    const Q = E().ContractQuota;
    const quota = Q.inspect(state, "special", d * 86400000);
    const slot = state.contractQuota.special;
    if (c.active && !slot.active) {
      slot.active = c.active.id;
      slot.used = Math.max(slot.used ?? -1, c.active.acceptedDay);
      c.lastStoryId = c.active.storyId;
    } else if (!c.active && !c.pendingStoryId && c.pendingDay >= 0 && slot.used == null) {
      slot.used = c.pendingDay;
    }
    c.day = quota.day;
    // 没有在途单时：新的一天（或首次初始化）才发一张新故事；放弃 / 当天领取都不补空缺。
    // pendingDay === 当天 且 pendingStoryId 为空 ⇒ 今日额度已用掉（接取/放弃/当天领取），不补空缺。
    if (!c.active && quota.available && Number(c.pendingDay) !== c.day) rollStory(state, c, c.day);
    return c;
  }
  function validDay(state, at) {
    var c = state && state.miningGuildContract;
    var d = dayOf(at == null ? nowMs() : at);
    if (c && Number(c.day) > d) return Number(c.day);
    return d;
  }
  function rollStory(state, c, d) {
    var cfg = C();
    if (!cfg) return null;
    var all = cfg.STORY_IDS.slice();
    var pool = all.filter(function (id) { return c.used.indexOf(id) < 0; });
    if (!pool.length) pool = all;
    var seed = ((Number(state.rngSeed) || 0) ^ Math.imul(d, 0x9E3779B1) ^ Math.imul(c.round || 0, 0x85EBCA6B)) >>> 0;
    var pick = pool[hash32(String(seed)) % pool.length];
    // 轮换边界不得紧邻同篇：上一轮最后一篇与新一轮首篇相同则顺移一位。
    if (pool.length > 1 && pick === c.lastStoryId) {
      var i = pool.indexOf(pick);
      pick = pool[(i + 1) % pool.length];
    }
    c.pendingStoryId = pick;
    c.pendingDay = d;
    c.day = d;

    return pick;
  }
  function factionOf(state) {
    var cfg = C();
    if (!cfg || !state || !Array.isArray(state.factions)) return null;
    for (var i = 0; i < state.factions.length; i++) {
      if (state.factions[i] && state.factions[i].id === cfg.CONFIG.factionId) return state.factions[i];
    }
    return null;
  }
  function repOf(state) { var f = factionOf(state); return Number(f && f.rep) || 0; }
  function friendlyAt() {
    var d = D();
    return d && d.Reputation && d.Reputation.THRESHOLD ? Number(d.Reputation.THRESHOLD.friendly) || 600 : 600;
  }

  function view(state, at) {
    var c = ensure(state, at);
    var cfg = C();
    if (!c || !cfg) return null;
    var d = validDay(state, at);
    var cfgTop = cfg.CONFIG;
    const available = E().ContractQuota.inspect(state, "special", d * 86400000).available;
    const preview = available && c.pendingStoryId != null && Number(c.pendingDay) === d;
    var rep = repOf(state);
    var need = friendlyAt();
    var prog = c.active ? Math.min(cfgTop.target, Math.max(0, Number(c.active.progress) || 0)) : 0;
    var history = c.history.map(function (h) {
      var s = cfg.storyById(h.storyId);
      return { storyId: h.storyId, title: s ? s.title : h.storyId, day: h.day, at: h.at };
    });
    var sid = c.active ? c.active.storyId
      : ((c.pendingStoryId != null && Number(c.pendingDay) === d) ? c.pendingStoryId
        : (history.length ? history[history.length - 1].storyId : null));
    var story = cfg.storyById(sid);
    return {
      config: cfgTop, day: d, rep: rep, need: need, shortfall: Math.max(0, need - rep),
      canAccept: rep >= need && !c.active && preview,
      offerId: preview ? "mgc:" + d + ":" + sid : null,
      status: c.active ? c.active.status : (preview ? "preview" : "spent"),
      instanceId: c.active ? c.active.id : null,
      storyId: story ? story.id : null,
      story: story ? { id: story.id, title: story.title, brief: story.brief } : null,
      progress: prog, progressText: Math.floor(prog), target: cfgTop.target,
      ratio: Math.min(1, prog / cfgTop.target),
      reward: E().DailyContracts?.reward(state, cfgTop) ?? cfgTop.reward,
      active: c.active, history: history,
      mementos: Object.keys(c.mementos).filter(function (k) { return !!c.mementos[k]; }),
      lastAbandonDay: c.lastAbandonDay
    };
  }

  // 接取前必须先 settle 到点击时刻：本函数不结算任何离线产量。
  function accept(state, at, expected) {
    var c = ensure(state, at);
    var cfg = C();
    if (!c || !cfg) return { ok: false, err: "专项委托未加载" };
    var d = validDay(state, at);
    if (c.active) return { ok: false, err: "已有进行中的专项委托" };
    if (c.pendingStoryId == null || Number(c.pendingDay) !== d) return { ok: false, err: "今日机会已用尽" };
    var rep = repOf(state), need = friendlyAt();
    if (rep < need) return { ok: false, err: "声望不足：还需 " + (need - rep) + " 点友善声望", shortfall: need - rep };
    var sid = c.pendingStoryId;
    const id = "mgc:" + d + ":" + sid;
    if (id !== expected || !E().ContractQuota.take(state, "special", d * 86400000, id, d))
      return { ok:false, err:"委托已更新，请重新查看" };
    if (cfg.STORY_IDS.every(key => c.used.includes(key))) { c.used = []; c.round++; }
    if (!c.used.includes(sid)) c.used.push(sid);
    c.lastStoryId = sid;
    c.active = {
      id,
      storyId: sid, acceptedDay: d, progress: 0, status: "accepted"
    };
    c.day = d;
    c.pendingStoryId = null;
    c.pendingDay = d;
    return { ok: true, storyId: sid, instanceId: c.active.id };
  }

  function abandon(state, at, expected) {
    var c = ensure(state, at);
    if (!c || !c.active) return { ok: false, err: "没有进行中的专项委托" };
    var d = validDay(state, at);
    if (c.active.status !== "accepted" || c.active.id !== expected || !E().ContractQuota.finish(state,"special",expected))
      return {ok:false,err:"委托已更新，请重新查看"};
    c.lastAbandonDay = d;
    endContract(state,c,d);
    return { ok: true, day: d };
  }

  // 唯一采矿计数入口：只由 settle 的主矿入库行调用。
  function recordMining(state, ore, amount) {
    var c = state && state.miningGuildContract;
    var cfg = C();
    if (!c || !c.active || c.active.status !== "accepted" || !cfg) return 0;
    if (!Object.prototype.hasOwnProperty.call(cfgData().ORE, ore)) return 0;
    var amt = Number(amount);
    if (!(amt > 0)) return 0;
    var target = cfg.CONFIG.target;
    var before = Math.min(target, Math.max(0, Number(c.active.progress) || 0));
    var after = Math.min(target, before + amt);
    c.active.progress = after;
    if (after >= target) c.active.status = "ready";
    return after - before;
  }
  function cfgData() { var d = D(); return (d && d.Resources) || { ORE: {} }; }

  function endContract(state,c,d) {
    c.active = null;
    c.pendingDay = c.day = d;
    c.pendingStoryId = null;
    if (E().ContractQuota.inspect(state,"special",d * 86400000).available) rollStory(state,c,d);
  }

  function claim(state, at, expected) {
    var c = ensure(state, at);
    var cfg = C();
    if (!c || !c.active) return { ok: false, err: "没有可领取的专项委托" };
    if (c.active.status !== "ready") return { ok: false, err: "尚未达成实际采集目标" };
    var a = c.active;
    if (!factionOf(state) || a.id !== expected || !E().ContractQuota.finish(state,"special",expected))
      return {ok:false,err:"委托已更新，请重新查看"};
    var story = cfg.storyById(a.storyId);
    var rw = E().DailyContracts?.reward(state, cfg.CONFIG) ?? cfg.CONFIG.reward;
    if (!state.res) state.res = {};
    state.res.credits = (Number(state.res.credits) || 0) + rw.credits;
    state.res.lp = (Number(state.res.lp) || 0) + rw.lp;
    var f = factionOf(state);
    if (f) f.rep = (Number(f.rep) || 0) + rw.rep;
    // 声望入账后按已有规则刷新精通来源；不调用 grantAndRefresh（会删常规单 / 记首单 / 教程次数）。
    var Mg = E() && E().Mastery;
    if (Mg && typeof Mg.refresh === "function") { try { Mg.refresh(state); } catch (e) { /* 不影响发奖 */ } }
    var dup = c.history.some(function (h) { return h.storyId === a.storyId; });
    var d = validDay(state, at);
    if (!dup) c.history.push({ storyId: a.storyId, day: d, at: at == null ? nowMs() : at });
    var gotMemento = false;
    var mkey = cfg.CONFIG.mementoKey;
    if (story && story.memento && !c.mementos[mkey]) { c.mementos[mkey] = true; gotMemento = true; }
    endContract(state,c,d);
    return { ok: true, reward: { credits: rw.credits, rep: rw.rep, lp: rw.lp }, storyId: a.storyId, memento: gotMemento, historyAdded: !dup };
  }

  // 结算完成后才取快照，保存失败不撤销已采集的矿物。
  function transact(state, action, at, expected, save) {
    const fn = {accept, abandon, claim}[action];
    if (!fn || !expected || typeof save !== "function") return {ok:false,err:"委托已更新"};
    ensure(state,at);
    const f = factionOf(state), rep = f?.rep;
    const before = {credits:state.res.credits,lp:state.res.lp};
    const keys = ["miningGuildContract","contractQuota","mastery"];
    const snapshot = keys.map(k=>state[k] == null ? state[k] : JSON.parse(JSON.stringify(state[k])));
    try {
      const result = fn(state,at,expected);
      if (!result.ok || save() === true) return result;
    } catch (error) { console.error(error); }
    keys.forEach((k,i)=>{ if(snapshot[i] === undefined) delete state[k]; else state[k]=snapshot[i]; });
    Object.assign(state.res,before);
    if (f) f.rep = rep;
    return {ok:false,err:"保存失败，本次操作已撤销，请重试"};
  }

  function markSeen(state, storyId) {
    var c = ensure(state);
    if (!c || !storyId) return false;
    if (c.seen.indexOf(storyId) >= 0) return false;
    c.seen.push(storyId);
    return true;
  }
  function isSeen(state, storyId) {
    var c = state && state.miningGuildContract;
    return !!(c && Array.isArray(c.seen) && c.seen.indexOf(storyId) >= 0);
  }

  function paragraphs(storyId, phase) {
    var cfg = C();
    var s = cfg && cfg.storyById(storyId);
    if (!s) return [];
    return (phase === "done" ? s.done : s.before).slice();
  }

  return {
    CONFIG: (C() || {}).CONFIG,
    setClock: setClock, dayOf: dayOf, ensure: ensure, validDay: validDay, view: view,
    transact: transact, accept: accept, abandon: abandon, recordMining: recordMining, claim: claim,
    paragraphs: paragraphs, markSeen: markSeen, isSeen: isSeen, repOf: repOf, friendlyAt: friendlyAt
  };
});
