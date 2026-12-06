// ================================================================
// 深空星疆 —— Engine.ModuleEvolution：舱段势力进化（2026-12-05）
//
// 三条互斥路线（每实例一条），数据与成本见 Data.ModuleEvolution：
//   study  深空研究院 · 6 种舱段加技能经验
//   speed  孤星商社   · 精炼环加速
//   yield  边陲矿业公会 · 精炼环加产出
//
// ★ 存档字段（与 ownedBlueprints 彻底隔离，后者会被 FactionShop.migrate 清空）：
//   state.base.modules.evolutionBlueprints : ["study", ...]   永久解锁的路线
//   state.base.modules.evolutions         : { moduleId: {branch, level} }
//
// ★ 升级走现有 moduleQueue（1 代单条施工队列），项带 kind:"evolution"，
//   由 production.js 的 processModuleQueue 在完成时回调 finish()。
//   开工即扣费；回退即时生效、不返还任何资源，但图纸分支保留。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.ModuleEvolution = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.ModuleEvolution = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function G() {
    if (typeof window !== "undefined" && window.NSK) return window.NSK;
    if (typeof globalThis !== "undefined" && globalThis.NSK) return globalThis.NSK;
    return null;
  }
  function D() { const n = G(); return (n && n.Data && n.Data.ModuleEvolution) || null; }
  function B() { const n = G(); return (n && n.Engine && n.Engine.Base) || null; }
  // ⚠️ 这里**不创建** state.base.modules：Base.normalize 用「modules 是否存在」判断
  //    要不要铺初始装配，凭空造一个空对象会让新档变成「库存有件、一件没装」。
  //    缺就返回 null，等 Base.normalize 建好后再惰性补字段。
  function modules(state) {
    if (!state || !state.base) return null;
    const mm = state.base.modules;
    if (!mm || typeof mm !== "object" || Array.isArray(mm)) return null;
    return mm;
  }

  // 旧档幂等补字段，不升 STATE_VERSION。脏数据（未知路线 / 越级 / 重复实例）当场清洗。
  function ensure(state) {
    const m = modules(state);
    if (!m) return null;
    if (!Array.isArray(m.evolutionBlueprints)) m.evolutionBlueprints = [];
    if (!m.evolutions || typeof m.evolutions !== "object" || Array.isArray(m.evolutions)) m.evolutions = {};
    const def = D();
    if (!def) return m;   // 数据层未就绪：只补字段、不清洗，避免把已购图纸误判成脏数据清空
    if (!Array.isArray(m.owned)) return m;   // 舱段清单还没铺（Base.normalize 未跑）：先别清洗，否则会把改造全删掉
    const owned = new Set(m.owned.map(x => x && x.id));
    m.evolutionBlueprints = m.evolutionBlueprints.filter(id => !!def.BRANCHES[id]);
    for (const id in m.evolutions) {
      const e = m.evolutions[id];
      const b = def && def.BRANCHES[e && e.branch];
      const lv = e ? Math.floor(Number(e.level) || 0) : 0;
      if (!owned.has(id) || !b || lv < 1 || lv > def.MAX_LEVEL) { delete m.evolutions[id]; continue; }
      m.evolutions[id] = { branch: e.branch, level: lv };
    }
    return m;
  }

  function evolutionOf(state, moduleId) {
    const m = ensure(state);
    return m ? (m.evolutions[moduleId] || null) : null;
  }
  function blueprintsOf(state) {
    const m = ensure(state);
    return m ? m.evolutionBlueprints.slice() : [];
  }
  function repOf(state, factionId) {
    const f = ((state && state.factions) || []).find(x => x.id === factionId);
    return f ? (Number(f.rep) || 0) : 0;
  }
  function repName(v) {
    const n = G();
    const R = n && n.Data && n.Data.Reputation;
    return R && R.tierOf ? (R.tierOf(v).name || String(v)) : String(Math.round(v));
  }

  // 该模块类型对应哪一项技能经验。habitat 走驻舱者当前所选技能；
  // 工业舱反查引擎的 QUEUE_MODULE / QUEUE_SKILL（唯一真源，禁 UI 另抄一份）。
  function skillOfModule(state, type, slotId) {
    const base = B();
    if (type === "habitat") {
      if (!base || !base.stationedAt || !slotId) return null;
      const m = base.stationedAt(state, slotId);
      return (m && m.assignment && m.assignment.trainSkill) || null;
    }
    const qm = (base && base.QUEUE_MODULE) || {};
    const qs = (base && base.QUEUE_SKILL) || {};
    for (const q in qm) if (qm[q] === type) return qs[q] || null;
    return null;
  }

  // 已安装模块的改造实例（库存里改造了不生效，必须装上）
  function installedEvolution(state, moduleId) {
    const m = ensure(state);
    if (!m) return null;
    const slot = (m.installed || []).find(e => e.moduleId === moduleId);
    if (!slot) return null;
    const ev = m.evolutions[moduleId];
    if (!ev) return null;
    const inst = (m.owned || []).find(x => x.id === moduleId);
    return inst ? { ev: ev, slot: slot, inst: inst } : null;
  }

  // 研习倍率（按技能汇总，取最高不连乘）—— 仅用于展示「这条技能最高能吃到多少」。
  // ⚠️ 真正发经验时必须用 xpMultOfMember：按技能匹配会串人（总装坞的研习会加成到制造车间工头）。
  function xpMultOf(state, skill) {
    const def = D();
    if (!def || !skill || !state) return 1;
    const m = ensure(state);
    if (!m) return 1;
    let best = 1;
    for (const id in m.evolutions) {
      const e = m.evolutions[id];
      if (e.branch !== "study" || !e.level) continue;
      const ie = installedEvolution(state, id);
      if (!ie) continue;
      if (skillOfModule(state, ie.inst.type, ie.slot.slotId) !== skill) continue;
      best = Math.max(best, 1 + def.BRANCHES.study.valuePerLevel * e.level);
    }
    return best;
  }

  // ★ 真正发经验用的：只看「这个人此刻所处的那个舱段」有没有研习改造。
  //   参数 member 是驻舱者本人（Base.stationWorker / stationedOfType 的返回）。
  function xpMultOfMember(state, member, skill) {
    const def = D();
    if (!def || !skill || !state || !member) return 1;
    const a = member.assignment;
    if (!a || a.type !== "station" || !a.slotId) return 1;
    const m = ensure(state);
    if (!m) return 1;
    const slot = (m.installed || []).find(e => e.slotId === a.slotId);
    if (!slot) return 1;
    const ev = m.evolutions[slot.moduleId];
    if (!ev || ev.branch !== "study" || !ev.level) return 1;
    const inst = (m.owned || []).find(x => x.id === slot.moduleId);
    if (!inst) return 1;
    if (skillOfModule(state, inst.type, a.slotId) !== skill) return 1;
    return 1 + def.BRANCHES.study.valuePerLevel * ev.level;
  }

  // 精炼加速 / 加产出：多个精炼环同时改造时只取一个（精炼队列只有一条）。
  // 加速线按「×0.95/级」逐级乘算（越低越好，取最小）；产出线按「+8%/级」线性累加（越高越好，取最大）。
  function refineMultOf(state, branchId) {
    const def = D();
    if (!def || !def.BRANCHES[branchId] || !state) return 1;
    const b = def.BRANCHES[branchId];
    const m = ensure(state);
    if (!m) return 1;
    const speed = branchId === "speed";
    const vals = [];
    for (const id in m.evolutions) {
      const e = m.evolutions[id];
      if (e.branch !== branchId || !e.level) continue;
      const ie = installedEvolution(state, id);
      if (!ie || ie.inst.type !== "smelt") continue;
      vals.push(speed ? Math.pow(1 - b.valuePerLevel, e.level) : (1 + b.valuePerLevel * e.level));
    }
    if (!vals.length) return 1;
    return speed ? Math.min.apply(null, vals) : Math.max.apply(null, vals);
  }
  function refineSpeedMult(state) { return refineMultOf(state, "speed"); }
  function refineYieldMult(state) { return refineMultOf(state, "yield"); }

  function findModule(state, moduleId) {
    const m = ensure(state);
    return m ? (m.owned || []).find(x => x.id === moduleId) || null : null;
  }
  // 同一舱段已在施工队列里时不重复开工（否则连点两次会扣两遍钱）
  function queuedItemOf(state, moduleId) {
    const q = (state && state.base && state.base.industry && state.base.industry.moduleQueue) || [];
    return q.find(it => it && it.kind === "evolution" && it.moduleId === moduleId) || null;
  }

  // 可升级性：UI 与升级共用同一套判据（避免按钮亮着却点不动）
  function canUpgrade(state, moduleId, branchId) {
    const def = D();
    const b = def && def.BRANCHES[branchId];
    if (!b) return { ok: false, why: "未知进化路线" };
    const inst = findModule(state, moduleId);
    if (!inst) return { ok: false, why: "舱段不存在" };
    if (b.types.indexOf(inst.type) < 0) return { ok: false, why: "该路线不适用于「" + (inst.type) + "」舱段" };
    const cur = evolutionOf(state, moduleId);
    if (cur && cur.branch !== branchId) return { ok: false, why: "需先回退当前路线" };
    if (queuedItemOf(state, moduleId)) return { ok: false, why: "该舱段正在施工中" };
    const level = cur ? cur.level : 0;
    if (level >= def.MAX_LEVEL) return { ok: false, why: "已满级" };
    const m = ensure(state);
    if (!m) return { ok: false, why: "舰基舱段数据未就绪" };
    if (m.evolutionBlueprints.indexOf(branchId) < 0) {
      const need = repOf(state, b.factionId);
      if (need < b.relMin) return { ok: false, why: "需「" + repName(b.relMin) + "」（当前「" + repName(need) + "」）" };
    }
    const cost = def.costOf(branchId, level + 1);
    // 与「造舱段」共用总装船坞那几格施工位：槽位满了就不许再开一项，避免同时改满整船。
    // 槽位口径只有 Production.manufactureUsed 一处真源（含 moduleQueue 自身）。
    const Prod = G() && G().Engine && G().Engine.Production;
    const ShipsD = G() && G().Data && G().Data.Ships;
    if (Prod && Prod.manufactureUsed && ShipsD && ShipsD.bodyLevelPlan) {
      const plan = ShipsD.bodyLevelPlan(state.base.bodyLevel);
      if (Prod.manufactureUsed(state) >= plan.manufacture) {
        return { ok: false, why: "总装船坞槽位已满（需升级舰基）", cost: cost, level: level + 1 };
      }
    }
    const res = (state && state.res) || {};
    for (const k in cost) {
      if (k === "sec") continue;
      // 材料不足也把成本一起回给 UI，否则按钮只写「材料不足」、看不到缺什么
      if ((Number(res[k]) || 0) < cost[k]) return { ok: false, why: "材料不足", cost: cost, level: level + 1 };
    }
    return { ok: true, why: level ? "升级到 Lv." + (level + 1) : "改造为「" + b.name + "」Lv.1", level: level + 1, cost: cost };
  }

  // 开工：原子扣费 + 入 moduleQueue（与造舱段共用那一条施工队列）
  function upgrade(state, moduleId, branchId) {
    const chk = canUpgrade(state, moduleId, branchId);
    if (!chk.ok) return { ok: false, err: chk.why };
    const def = D(), b = def.BRANCHES[branchId], m = ensure(state);
    if (!m) return { ok: false, err: "舰基舱段数据未就绪" };
    const res = state.res || (state.res = {});
    for (const k in chk.cost) {
      if (k === "sec") continue;
      res[k] = Math.max(0, (Number(res[k]) || 0) - chk.cost[k]);
    }
    if (m.evolutionBlueprints.indexOf(branchId) < 0) m.evolutionBlueprints.push(branchId);
    const base = B();
    const dur = chk.cost.sec * (base && base.queueDurationMultiplier ? base.queueDurationMultiplier(state, "manufacture") : 1);
    const ind = state.base.industry || (state.base.industry = {});
    const q = ind.moduleQueue || (ind.moduleQueue = []);
    q.push({
      kind: "evolution", moduleId: moduleId, branchId: branchId, targetLevel: chk.level,
      dur: dur, startedAt: Date.now(), repeat: 1, done: 0,
    });
    state._dirty = true;
    return { ok: true, branch: b, level: chk.level, cost: chk.cost, dur: dur };
  }

  // 施工完成回调（由 production.processModuleQueue 调用）
  function finish(state, item) {
    const m = ensure(state);
    const def = D();
    const b = def && def.BRANCHES[item && item.branchId];
    if (!m || !b || !(item && item.moduleId)) return { ok: false };
    if (!findModule(state, item.moduleId)) return { ok: false };
    m.evolutions[item.moduleId] = { branch: item.branchId, level: Math.max(1, Math.min(def.MAX_LEVEL, item.targetLevel || 1)) };
    state._dirty = true;
    return { ok: true, branch: b, level: m.evolutions[item.moduleId].level };
  }

  // 回退：即时降级到 Lv0、不退款、图纸保留。施工中的项不撤（已付的钱不白花）。
  function rollback(state, moduleId) {
    const m = ensure(state);
    if (!m || !m.evolutions[moduleId]) return { ok: false, err: "该舱段没有进化改造" };
    if (queuedItemOf(state, moduleId)) return { ok: false, err: "该舱段正在施工中，无法回退" };
    delete m.evolutions[moduleId];
    state._dirty = true;
    return { ok: true };
  }

  // UI 视图：一次取齐路线、当前等级、门禁、成本
  function viewOf(state, moduleId) {
    const def = D();
    const inst = findModule(state, moduleId);
    if (!def || !inst) return [];
    const m = ensure(state);
    if (!m) return [];
    const cur = evolutionOf(state, moduleId);
    return def.branchesFor(inst.type).map(id => {
      const b = def.BRANCHES[id];
      const chk = canUpgrade(state, moduleId, id);
      const active = !!(cur && cur.branch === id);
      return {
        id: id, branch: b, active: active,
        level: active ? cur.level : 0,
        owned: m.evolutionBlueprints.indexOf(id) >= 0,
        canUpgrade: chk.ok, why: chk.why,
        costText: chk.cost ? def.costLabel(id, chk.level) : "",
        effect: b.effect,
      };
    });
  }

  return {
    ensure, evolutionOf, blueprintsOf, skillOfModule,
    xpMultOf, xpMultOfMember, refineSpeedMult, refineYieldMult,
    canUpgrade, upgrade, finish, rollback, viewOf,
  };
});
