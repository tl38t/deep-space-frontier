// ================================================================
// 深空星疆 —— Engine.StrategicContract：第七轮 · 联邦海军战略合约《黎明之前》
//   唯一数据入口：Data.StrategicContract；周额度唯一入口：Engine.ContractQuota("strategic")。
//   只写 state.strategicContract / contractQuota / 交付资产 / 奖励资源与声望；
//   不碰常规委托、商店、声望门槛公式、经济公式。
//   ★ 阶段推进不动额度；只有最终领取 / 确认放弃调用 ContractQuota.finish。
//     finish 失败时不得扣料、发奖或写历史。
//   ★ 所有交付走真实库存接口：Faction.questStockOf / questSpendOf（弹药/燃料），
//     舰船与装备使用本合约专用安全筛选（闲置/空装/未强化/未占用），不改常规委托规则。
// ================================================================
(function (root, factory) {
  var mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.StrategicContract = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var clock = null;
  function nowMs() { return clock ? Number(clock()) : Date.now(); }
  function setClock(fn) { clock = (typeof fn === "function") ? fn : null; }
  function D() { var n = (typeof window !== "undefined" && window.NSK) ? window.NSK : null; return n && n.Data ? n.Data : null; }
  function E() { var n = (typeof window !== "undefined" && window.NSK) ? window.NSK : null; return n && n.Engine ? n.Engine : null; }
  function C() { var d = D(); return d && d.StrategicContract ? d.StrategicContract : null; }
  function F() { var e = E(); return e && e.Faction ? e.Faction : null; }
  function Q() { var e = E(); return e && e.ContractQuota ? e.ContractQuota : null; }
  function CFG() { var c = C(); return c ? c.CONFIG : null; }
  function kindOf() { var c = CFG(); return c && c.quotaKind ? c.quotaKind : "strategic"; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  function factionOf(state) {
    var cfg = CFG();
    if (!cfg || !state || !Array.isArray(state.factions)) return null;
    for (var i = 0; i < state.factions.length; i++) {
      if (state.factions[i] && state.factions[i].id === cfg.factionId) return state.factions[i];
    }
    return null;
  }
  function permitOk(state) { return !!(state && state.frontierPermit && state.frontierPermit.unlocked === true); }
  function eligibility(state) {
    var cfg = CFG() || {};
    var rep = Number(factionOf(state) && factionOf(state).rep) || 0;
    var need = Number(cfg.requiredReputation) || 3800;
    var pOk = permitOk(state);
    return { rep: rep, need: need, repOk: rep >= need, permitOk: pOk, ok: rep >= need && pOk, shortfall: Math.max(0, need - rep) };
  }
  function instanceIdFor(period) {
    var cfg = CFG();
    return cfg.factionId + "." + cfg.contractId + ".w" + period;
  }
  function unlockOf(c, id) { return !!(c && c.unlocked && c.unlocked[id]); }

  function blank() {
    return {
      version: 1,
      active: null,
      unlocked: { prologue: true },
      seen: {},
      history: [],
      mementos: {},
      finalUnlocked: false,
      completedCount: 0,
      lastAbandonAt: null
    };
  }
  function ensure(state, at) {
    if (!state) return null;
    var c = state.strategicContract;
    if (!c || typeof c !== "object" || Array.isArray(c)) { c = blank(); state.strategicContract = c; }
    var b = blank();
    for (var k in b) if (!Object.prototype.hasOwnProperty.call(c, k)) c[k] = b[k];
    if (!c.unlocked || typeof c.unlocked !== "object" || Array.isArray(c.unlocked)) c.unlocked = { prologue: true };
    if (!c.seen || typeof c.seen !== "object" || Array.isArray(c.seen)) c.seen = {};
    if (!Array.isArray(c.history)) c.history = [];
    if (!c.mementos || typeof c.mementos !== "object" || Array.isArray(c.mementos)) c.mementos = {};
    c.unlocked.prologue = true;
    if (c.finalUnlocked) c.unlocked.final = true;
    if (c.active && (typeof c.active !== "object" || !c.active.id || !(Number(c.active.stage) >= 1 && Number(c.active.stage) <= 3))) c.active = null;
    if (c.active) {
      var p = c.active.progress;
      if (!p || typeof p !== "object") p = c.active.progress = { lowSecKills: 0, dsBand3Clears: 0 };
      p.lowSecKills = Math.max(0, Number(p.lowSecKills) || 0);
      p.dsBand3Clears = Math.max(0, Number(p.dsBand3Clears) || 0);
      c.active.ready = !!c.active.ready;
      c.active.stage = Number(c.active.stage);
      if (c.active.stage >= 1) c.unlocked.stage1 = true;
      if (c.active.stage >= 2) { c.unlocked.stage1Done = true; c.unlocked.stage2 = true; }
      if (c.active.stage >= 3) { c.unlocked.stage2Done = true; c.unlocked.stage3 = true; }
      if (c.active.ready) c.unlocked.stage3Done = true;
    }
    var Qm = Q();
    if (Qm && typeof Qm.inspect === "function") Qm.inspect(state, kindOf(), at == null ? nowMs() : at);
    return c;
  }

  // ---------- 安全资产筛选（只读；不改变常规委托规则） ----------
  function isSafeShip(state, ship) {
    if (!ship || !ship.id) return false;
    if (ship.memberId) return false;
    if (ship.status === "lost") return false;
    if (ship.status && ship.status !== "idle") return false;
    if (Number(ship.enhancementLevel) || 0) return false;
    if (ship.busy || ship.reserved || ship.locked || ship.inUse || ship.occupied || ship.assignment) return false;
    if (ship.droneWing) return false;
    if (Array.isArray(ship.fitted) && ship.fitted.length) return false;
    if (Object.values(ship.fitted || {}).some(arr => Array.isArray(arr) && arr.length)) return false;
    for (var i = 0; i < (state.members || []).length; i++) {
      var m = state.members[i];
      if (!m || m.destroyed) continue;
      if (m.shipUid && m.shipUid === ship.id) return false;
      if (m.shipUid && m.shipUid === ship.id) {
        var ft = m.fitted || {};
        var refs = [].concat(ft.high || [], ft.mid || [], ft.low || [], ft.rig || []);
        if (refs.some(Boolean)) return false;
      }
    }
    return true;
  }
  function safeShipIds(state, shipId) {
    var list = Array.isArray(state.ships) ? state.ships : [];
    return list.filter(function (s) { return s && s.shipId === shipId && isSafeShip(state, s); })
      .map(function (s) { return String(s.id); }).sort();
  }
  function fittedRefs(state) {
    var usedUids = Object.create(null), bare = Object.create(null);
    var holders = (state.members || []).concat(state.ships || []);
    for (var i = 0; i < holders.length; i++) {
      var m = holders[i], f = m && m.fitted || {};
      ["high", "mid", "low", "rig"].forEach(function (k) {
        var arr = Array.isArray(f[k]) ? f[k] : [];
        for (var j = 0; j < arr.length; j++) {
          var ref = arr[j];
          if (!ref) continue;
          if (typeof ref === "string" && /^eq_\d+$/.test(ref)) usedUids[ref] = true;
          else if (typeof ref === "string") bare[ref] = (bare[ref] || 0) + 1;
        }
      });
    }
    return { uid: usedUids, bare: bare };
  }
  function safeEquipmentPool(state, itemId) {
    var refs = fittedRefs(state);
    var rawStack = Math.max(0, Math.floor(Number(state.equipment && state.equipment[itemId]) || 0));
    var stack = Math.max(0, rawStack - (Number(refs.bare[itemId]) || 0));
    var uids = [];
    var eq = state.equipInstances || {};
    for (var uid in eq) {
      if (!Object.prototype.hasOwnProperty.call(eq, uid)) continue;
      if (refs.uid[uid]) continue;
      var e = eq[uid];
      if (!e || e.itemId !== itemId) continue;
      if ((Number(e.level) || 0) !== 0) continue;
      if (Array.isArray(e.affixes) && e.affixes.length) continue;
      if (e.locked || e.reserved || e.busy || e.inUse || e.occupied) continue;
      uids.push(String(uid));
    }
    uids.sort();
    return { stack: stack, rawStack: rawStack, uids: uids };
  }

  // ---------- 阶段计划 / 确认令牌 ----------
  function buildPlan(state, stageId) {
    var cfg = C();
    var st = cfg.stageByNum(stageId);
    if (!st) return { ok: false, err: "阶段不存在", demands: [], allOk: false, signature: "" };
    var Fm = F();
    var demands = (st.demands || []).map(function (d) {
      if (d.kind === "resource") {
        var q = { source: "res", item: d.item, qty: d.qty };
        var have = Fm && Fm.questStockOf ? Fm.questStockOf(state, q) : Math.max(0, Number(state.res && state.res[d.item]) || 0);
        return { kind: "resource", item: d.item, label: d.label, qty: d.qty, have: have, ok: have >= d.qty };
      }
      if (d.kind === "ship") {
        var ids = safeShipIds(state, d.item);
        var use = ids.slice(0, d.qty);
        return { kind: "ship", item: d.item, label: d.label, qty: d.qty, have: ids.length, uids: use, ok: ids.length >= d.qty };
      }
      var pool = safeEquipmentPool(state, d.item);
      var stackUse = Math.min(d.qty, pool.stack);
      var uids = pool.uids.slice(0, Math.max(0, d.qty - stackUse));
      return { kind: "equipment", item: d.item, label: d.label, qty: d.qty, have: pool.stack + pool.uids.length,
        stackUse: stackUse, uids: uids, ok: pool.stack + pool.uids.length >= d.qty };
    });
    var allOk = demands.every(function (d) { return d.ok; });
    var sig = demands.map(function (d) {
      if (d.kind === "resource") return "res:" + d.item + ":" + d.qty;
      if (d.kind === "ship") return "ship:" + d.item + ":" + d.uids.join(",");
      return "equip:" + d.item + ":" + d.stackUse + ":" + d.uids.join(",");
    }).join("|");
    return { ok: true, stage: Number(stageId), demands: demands, allOk: allOk, signature: sig };
  }
  function applyPlan(state, plan) {
    if (!plan || !plan.ok || !plan.allOk) return false;
    var Fm = F();
    for (var i = 0; i < plan.demands.length; i++) {
      var d = plan.demands[i];
      if (d.kind === "resource") {
        var q = { source: "res", item: d.item, qty: d.qty };
        if (!Fm || !Fm.questSpendOf || !Fm.questSpendOf(state, q)) return false;
      } else if (d.kind === "ship") {
        if (!Array.isArray(d.uids) || d.uids.length !== d.qty) return false;
        var safeNow = safeShipIds(state, d.item);
        for (var a = 0; a < d.uids.length; a++) if (safeNow.indexOf(d.uids[a]) < 0) return false;
        state.ships = (state.ships || []).filter(function (s) { return !(s && d.uids.indexOf(String(s.id)) >= 0); });
      } else if (d.kind === "equipment") {
        var pool = safeEquipmentPool(state, d.item);
        if (d.stackUse > pool.stack) return false;
        if (d.uids.some(function (u) { return pool.uids.indexOf(u) < 0; })) return false;
        if (d.stackUse > 0) {
          var cur = Number(state.equipment && state.equipment[d.item]) || 0;
          if (cur < d.stackUse) return false;
          state.equipment[d.item] = cur - d.stackUse;
          if (state.equipment[d.item] <= 0) delete state.equipment[d.item];
        }
        for (var b = 0; b < d.uids.length; b++) delete state.equipInstances[d.uids[b]];
      } else return false;
    }
    return true;
  }
  function shortfallText(plan) {
    if (!plan || !plan.demands) return "";
    return plan.demands.filter(function (d) { return !d.ok; }).map(function (d) {
      return (d.label || d.item) + " 还差 " + Math.ceil(d.qty - d.have);
    }).join("；");
  }

  // ---------- 查询 ----------
  function unlockedChapterIds(c) {
    var d = C();
    if (!d) return [];
    return d.CHAPTER_IDS.filter(function (id) { return id === "prologue" || unlockOf(c, id); });
  }
  function view(state, at) {
    var c = ensure(state, at);
    var cfg = CFG(), dc = C();
    var Qm = Q();
    if (!c || !cfg || !Qm) return null;
    var atMs = at == null ? nowMs() : Number(at);
    var qi = Qm.inspect(state, kindOf(), atMs);
    var active = c.active;
    var stageCfg = active ? dc.stageByNum(active.stage) : null;
    var plan = active && !active.ready && active.stage < 3 ? buildPlan(state, active.stage) : null;
    var elig = eligibility(state);
    var id = instanceIdFor(qi.period);
    var obj = (function () {
      var st3 = dc.stageByNum(3);
      return st3 && st3.objectives || { lowSecKills: 500, dsBand3Clears: 5 };
    })();
    return {
      config: cfg, quota: { period: qi.period, day: qi.day, available: qi.available, active: qi.active },
      day: qi.day, period: qi.period, weekId: id,
      eligible: elig, rep: elig.rep, need: elig.need,
      permitOk: elig.permitOk,
      status: active ? (active.ready ? "ready" : "active") : (qi.available ? "preview" : "spent"),
      active: active,
      stage: active ? active.stage : 0,
      stageCfg: stageCfg,
      ready: !!(active && active.ready),
      progress: active ? active.progress : { lowSecKills: 0, dsBand3Clears: 0 },
      progressText: { lowSecKills: Math.floor(Number(active && active.progress.lowSecKills) || 0), dsBand3Clears: Math.floor(Number(active && active.progress.dsBand3Clears) || 0) },
      targets: obj,
      plan: plan,
      canAccept: !active && qi.available && elig.ok,
      canAcceptId: id,
      canAcceptPeriod: qi.period,
      reward: E().DailyContracts?.reward(state, cfg) ?? cfg.reward,
      stages: cfg.stages,
      chapters: unlockedChapterIds(c),
      seen: c.seen,
      history: c.history,
      mementos: Object.keys(c.mementos).filter(function (k) { return !!c.mementos[k]; }),
      finalUnlocked: !!c.finalUnlocked,
      completedCount: Number(c.completedCount) || 0
    };
  }
  function stagePlan(state, at, instanceId) {
    var c = ensure(state, at);
    var dc = C();
    if (!c || !c.active) return { ok: false, err: "没有进行中的战略合约" };
    if (instanceId && c.active.id !== instanceId) return { ok: false, err: "委托已更新，请重新查看" };
    if (c.active.ready) return { ok: false, err: "合约已完成，请领取最终奖励" };
    if (c.active.stage >= 3) return { ok: false, err: "第三阶段按战况推进，无需交付物资" };
    var p = buildPlan(state, c.active.stage);
    if (!p.ok) return p;
    return { ok: true, stage: c.active.stage, demands: p.demands, allOk: p.allOk, signature: p.signature,
      shortfall: shortfallText(p), activeId: c.active.id };
  }

  // ---------- 动作（均由 transact 包裹；save 失败回滚） ----------
  function accept(state, at, args) {
    var c = ensure(state, at);
    var cfg = CFG(), Qm = Q();
    if (!c || !cfg || !Qm) return { ok: false, err: "战略合约未加载" };
    var atMs = at == null ? nowMs() : Number(at);
    if (c.active) return { ok: false, err: "已有进行中的战略合约" };
    var qi = Qm.inspect(state, kindOf(), atMs);
    if (!qi.available) return { ok: false, err: "本周战略合约机会已用尽" };
    var id = instanceIdFor(qi.period);
    if (!args || args.instanceId !== id || Number(args.period) !== Number(qi.period))
      return { ok: false, err: "委托已更新，请重新查看" };
    var elig = eligibility(state);
    if (!elig.repOk) return { ok: false, err: "联邦海军声望不足：还需 " + elig.shortfall + " 点达到尊敬 3,800", shortfall: elig.shortfall };
    if (!elig.permitOk) return { ok: false, err: "尚未获得低安许可（拓荒许可）" };
    if (!Qm.take(state, kindOf(), atMs, id, qi.period)) return { ok: false, err: "委托已更新，请重新查看" };
    c.active = { id: id, period: qi.period, acceptedAt: atMs, stage: 1, progress: { lowSecKills: 0, dsBand3Clears: 0 }, ready: false };
    c.unlocked.stage1 = true;
    return { ok: true, instanceId: id, period: qi.period, stage: 1 };
  }

  function deliver(state, at, args) {
    var c = ensure(state, at);
    var Qm = Q(), dc = C();
    if (!c || !c.active || !dc) return { ok: false, err: "没有进行中的战略合约" };
    var a = c.active;
    if (!args || args.instanceId !== a.id) return { ok: false, err: "委托已更新，请重新查看" };
    if (a.ready) return { ok: false, err: "合约已完成，请领取最终奖励" };
    if (a.stage >= 3) return { ok: false, err: "第三阶段按战况推进，无需交付物资" };
    if (Qm) {
      var qi = Qm.inspect(state, kindOf(), at == null ? nowMs() : Number(at));
      if (!qi.active || qi.active !== a.id) return { ok: false, err: "委托已更新，请重新查看" };
    }
    var plan = buildPlan(state, a.stage);
    if (!plan.ok) return { ok: false, err: plan.err || "阶段配置缺失" };
    if (!plan.allOk) return { ok: false, err: "物资不足：" + shortfallText(plan), plan: plan };
    if (!args.planToken || plan.signature !== args.planToken) return { ok: false, err: "资产清单已变化，请重新确认", plan: plan };
    if (!applyPlan(state, plan)) return { ok: false, err: "资产扣除失败，本次操作已撤销", plan: plan };
    if (a.stage === 1) {
      a.stage = 2;
      c.unlocked.stage1Done = true;
      c.unlocked.stage2 = true;
    } else {
      a.stage = 3;
      a.progress = { lowSecKills: 0, dsBand3Clears: 0 };
      a.ready = false;
      c.unlocked.stage2Done = true;
      c.unlocked.stage3 = true;
    }
    return { ok: true, stage: a.stage, unlocked: unlockedChapterIds(c), signature: plan.signature };
  }

  function abandon(state, at, args) {
    var c = ensure(state, at);
    var Qm = Q();
    if (!c || !c.active || !Qm) return { ok: false, err: "没有进行中的战略合约" };
    var a = c.active;
    if (!args || args.instanceId !== a.id) return { ok: false, err: "委托已更新，请重新查看" };
    if (a.ready) return { ok: false, err: "合约已完成，请先领取最终奖励" };
    if (!Qm.finish(state, kindOf(), a.id)) return { ok: false, err: "委托已更新，请重新查看" };
    c.active = null;
    c.lastAbandonAt = at == null ? nowMs() : Number(at);
    return { ok: true };
  }

  function claim(state, at, args) {
    var c = ensure(state, at);
    var cfg = CFG(), Qm = Q();
    if (!c || !c.active || !cfg || !Qm) return { ok: false, err: "没有可领取的战略合约" };
    var a = c.active;
    if (!args || args.instanceId !== a.id) return { ok: false, err: "委托已更新，请重新查看" };
    if (!a.ready) return { ok: false, err: "第三阶段尚未达标，无法领取最终奖励" };
    if (!Qm.finish(state, kindOf(), a.id)) return { ok: false, err: "委托已更新，请重新查看" };
    var rw = E().DailyContracts?.reward(state, cfg) ?? cfg.reward;
    if (!state.res) state.res = {};
    state.res.credits = (Number(state.res.credits) || 0) + Number(rw.credits || 0);
    state.res.lp = (Number(state.res.lp) || 0) + Number(rw.lp || 0);
    var f = factionOf(state);
    if (f) f.rep = (Number(f.rep) || 0) + Number(rw.rep || 0);
    var Mg = E() && E().Mastery;
    if (Mg && typeof Mg.refresh === "function") { try { Mg.refresh(state); } catch (e) { /* 不影响发奖 */ } }
    var first = !c.mementos[cfg.mementoKey];
    if (first) c.mementos[cfg.mementoKey] = true;
    var dup = c.history.some(function (h) { return h && h.instanceId === a.id; });
    if (!dup) {
      c.history.push({
        instanceId: a.id, period: a.period, stage: 3,
        at: at == null ? nowMs() : Number(at),
        credits: Number(rw.credits) || 0, rep: Number(rw.rep) || 0, lp: Number(rw.lp) || 0
      });
    }
    c.completedCount = (Number(c.completedCount) || 0) + (dup ? 0 : 1);
    c.finalUnlocked = true;
    c.unlocked.final = true;
    c.unlocked.stage3Done = true;
    c.active = null;
    return {
      ok: true, reward: { credits: Number(rw.credits) || 0, rep: Number(rw.rep) || 0, lp: Number(rw.lp) || 0 },
      memento: first, firstCompletion: first, historyAdded: !dup, instanceId: a.id, period: a.period
    };
  }

  // 事务：快照覆盖额度、合约、资源、舰船、装备栈、装备实例、弹药、燃料、精通、海军声望。
  function transact(state, action, at, args, save) {
    var fn = { accept: accept, deliver: deliver, abandon: abandon, claim: claim }[action];
    if (!fn || typeof save !== "function") return { ok: false, err: "操作无效" };
    var atMs = at == null ? nowMs() : Number(at);
    ensure(state, atMs);
    var keys = ["strategicContract", "contractQuota", "res", "equipment", "equipInstances", "ships", "ammo", "ammoSeq", "mastery"];
    var snap = {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      snap[k] = state[k] === undefined ? undefined : clone(state[k]);
    }
    var baseFuel = state.base ? state.base.fuel : undefined;
    var hasBase = !!(state && state.base);
    var fac = factionOf(state);
    var facRep = fac ? fac.rep : undefined;
    function rollback() {
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (snap[k] === undefined) delete state[k];
        else state[k] = snap[k];
      }
      if (hasBase) state.base.fuel = baseFuel;
      if (fac) fac.rep = facRep;
    }
    var result;
    try { result = fn(state, atMs, args || {}); } catch (e) { result = { ok: false, err: "内部错误，本次操作已撤销" }; }
    if (result && result.ok) {
      var saved = false;
      try { saved = save() === true; } catch (e) { saved = false; }
      if (saved) return result;
      rollback();
      return { ok: false, err: "保存失败，本次操作已撤销，请重试" };
    }
    rollback();
    return result || { ok: false, err: "操作失败" };
  }

  // ---------- 结算钩子（只由 settle 真实分支调用；不改常规进度与奖励） ----------
  function lowSecNode(state, nodeId) {
    var d = D();
    if (!state || !state.starMap || !d || !d.StarMap || !d.StarMap.nodeById) return false;
    var node = d.StarMap.nodeById(state.starMap, nodeId);
    if (!node) return false;
    var regions = Array.isArray(state.starMap.regions) ? state.starMap.regions : [];
    for (var i = 0; i < regions.length; i++) {
      if (regions[i] && regions[i].id === node.region) return Number(regions[i].stage) === 2;
    }
    return false;
  }
  function markReady(a) {
    var cfg = CFG(), st3 = (C() || {}).stageByNum ? C().stageByNum(3) : null;
    var o = (st3 && st3.objectives) || { lowSecKills: 500, dsBand3Clears: 5 };
    if (Number(a.progress.lowSecKills) >= o.lowSecKills && Number(a.progress.dsBand3Clears) >= o.dsBand3Clears) {
      a.ready = true;
    }
  }
  function recordRaidKills(state, nodeId, count) {
    var c = state && state.strategicContract;
    var a = c && c.active;
    if (!a || Number(a.stage) !== 3 || a.ready) return 0;
    if (!lowSecNode(state, nodeId)) return 0;
    var n = Number(count);
    if (!(n > 0)) return 0;
    var st3 = C().stageByNum(3), target = Number(st3.objectives.lowSecKills) || 500;
    var before = Math.min(target, Math.max(0, Number(a.progress.lowSecKills) || 0));
    var after = Math.min(target, before + n);
    a.progress.lowSecKills = after;
    markReady(a);
    if (a.ready) c.unlocked.stage3Done = true;
    return after - before;
  }
  function recordDsClears(state, siteId, clears) {
    var c = state && state.strategicContract;
    var a = c && c.active;
    if (!a || Number(a.stage) !== 3 || a.ready) return 0;
    var d = D();
    var site = d && d.DeathSpace && d.DeathSpace.byId ? d.DeathSpace.byId(siteId) : null;
    if (!site || Number(site.band) !== 3) return 0;
    var n = Number(clears);
    if (!(n > 0)) return 0;
    var st3 = C().stageByNum(3), target = Number(st3.objectives.dsBand3Clears) || 5;
    var before = Math.min(target, Math.max(0, Number(a.progress.dsBand3Clears) || 0));
    var after = Math.min(target, before + n);
    a.progress.dsBand3Clears = after;
    markReady(a);
    if (a.ready) c.unlocked.stage3Done = true;
    return after - before;
  }

  function markSeen(state, chapterId) {
    var c = ensure(state);
    if (!c || !chapterId) return false;
    if (!unlockOf(c, chapterId) && chapterId !== "prologue") return false;
    if (c.seen[chapterId]) return false;
    c.seen[chapterId] = true;
    return true;
  }
  function isSeen(state, chapterId) {
    var c = state && state.strategicContract;
    return !!(c && c.seen && c.seen[chapterId]);
  }

  return {
    CONFIG: (C() || {}).CONFIG,
    setClock: setClock, ensure: ensure, view: view, stagePlan: stagePlan, buildPlan: buildPlan,
    transact: transact, eligibility: eligibility, instanceIdFor: instanceIdFor,
    recordRaidKills: recordRaidKills, recordDsClears: recordDsClears, lowSecNode: lowSecNode,
    markSeen: markSeen, isSeen: isSeen, unlockedChapterIds: unlockedChapterIds,
    shipIsSafeForContract: isSafeShip, safeEquipmentPool: safeEquipmentPool
  };
});
