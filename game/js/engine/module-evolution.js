// ================================================================
// 深空星疆 —— Engine.ModuleEvolution：舱段「势力加成」效果出口（2026-12-12 重写）
//
// ★ 本次重构的来龙去脉：
//   2026-12-05 首版把这三条加成做成「挂在已装实例上的三级改造」——
//   每座舱段单独开一次工（研究点 + 蓝图 + 声望门槛 + 回退到 Lv.0），
//   数据在 Data.ModuleEvolution，状态在 state.base.modules.evolutions。
//   2026-12-12 用户拍板：「不要做成这种升级，也改成制造，现在设计的这些就作为 2 级舱段，
//   在总装船坞制造，按照 1 代的 2 级附属建筑标定」。
//   ⇒ 改造系统整体删除，三条加成改为 8 种可制造的**2 级舱段**（数据在 Ships.MODULE_TIER2），
//     「装上即生效、同类取一次不连乘」的效果语义原样保留，故本文件只剩效果出口。
//
// ★ 2 级舱段的实例结构（Ships.js 有完整说明）：
//     { id, type:<1 级类型>, tier:2, branch:"study"|"speed"|"yield" }
//   type 仍是 1 级类型 —— 这样 queueCap / 驻舱找工位 / 电网负载 / 成套组合全部无需改动。
//
// ★ 效果数值取原设计第 1 档（用户明确「这些加 +15% 的直接作为 2 级舱段」，不翻倍）：
//     study  +15% 对应技能经验
//     speed  ×0.95 精炼耗时
//     yield  +8%   矿材产出
//
// ★ 存档迁移（ensure）：evolutions / evolutionBlueprints 一次性清空，
//   队列里遗留的 kind:"evolution" 项一并剔除。旧档不升 STATE_VERSION（沿用 ensure* 惯例）。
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

  const STUDY_XP_BONUS = 0.15;   // 研习型：对应技能经验 +15%
  const SPEED_MULT = 0.95;       // 速炼环：精炼耗时 ×0.95
  const YIELD_BONUS = 0.08;      // 富矿精炼环：矿材产出 +8%

  function G() {
    if (typeof window !== "undefined" && window.NSK) return window.NSK;
    if (typeof globalThis !== "undefined" && globalThis.NSK) return globalThis.NSK;
    return null;
  }
  function B() { const n = G(); return (n && n.Engine && n.Engine.Base) || null; }

  // ⚠️ 这里**不创建** state.base.modules：Base.normalize 用「modules 是否存在」判断
  //    要不要铺初始装配，凭空造一个空对象会让新档变成「库存有件、一件没装」。
  function modules(state) {
    if (!state || !state.base) return null;
    const mm = state.base.modules;
    if (!mm || typeof mm !== "object" || Array.isArray(mm)) return null;
    return mm;
  }

  // 旧档迁移：作废原「势力进化」状态。幂等、只在真有残留时改，不升 STATE_VERSION。
  function ensure(state) {
    const m = modules(state);
    if (!m) return null;
    if (!Array.isArray(m.evolutionBlueprints)) m.evolutionBlueprints = [];
    else if (m.evolutionBlueprints.length) m.evolutionBlueprints = [];   // 已无「路线蓝图」概念
    if (!m.evolutions || typeof m.evolutions !== "object" || Array.isArray(m.evolutions)) m.evolutions = {};
    else if (Object.keys(m.evolutions).length) m.evolutions = {};        // 已付的研究点/材料不返还
    // 队列里遗留的进化改造项：剔除（否则会永远卡在队首等一个不存在的 finish）
    const q = state.base.industry && state.base.industry.moduleQueue;
    if (Array.isArray(q) && q.some(it => it && it.kind === "evolution")) {
      state.base.industry.moduleQueue = q.filter(it => !(it && it.kind === "evolution"));
    }
    return m;
  }

  // 已安装的 2 级舱段：[{ slotId, inst }]，inst 带 type / tier / branch。
  // 唯一真源：只认 installed（库存里没装上的 2 级不生效，与旧版「改造了不装不上不生效」一致）。
  function installedTier2(state) {
    const m = modules(state);
    if (!m) return [];
    const byId = new Map();
    for (const x of (m.owned || [])) if (x && x.id) byId.set(x.id, x);
    const out = [];
    for (const e of (m.installed || [])) {
      const inst = byId.get(e.moduleId);
      if (inst && inst.tier === 2 && inst.branch) out.push({ slotId: e.slotId, inst: inst });
    }
    return out;
  }

  // 该舱段类型（1 级类型名）对应哪一项技能经验。
  // habitat 走驻舱者当前所选技能；工业舱反查引擎的 QUEUE_MODULE / QUEUE_SKILL
  // （唯一真源，禁 UI 另抄一份）。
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

  // ★ 真正发经验用的：只看「这个人此刻所处的那个舱段」是不是研习型 2 级。
  //   参数 member 是驻舱者本人（Base.stationWorker / stationedOfType 的返回）。
  //   ⚠️ 不能按技能全局扫 —— 总装船坞的研习会串到制造车间的工头身上。
  function xpMultOfMember(state, member, skill) {
    if (!skill || !state || !member) return 1;
    const a = member.assignment;
    if (!a || a.type !== "station" || !a.slotId) return 1;
    const m = modules(state);
    if (!m) return 1;
    const slot = (m.installed || []).find(e => e.slotId === a.slotId);
    if (!slot) return 1;
    const inst = (m.owned || []).find(x => x && x.id === slot.moduleId);
    if (!inst || inst.tier !== 2 || inst.branch !== "study") return 1;
    if (skillOfModule(state, inst.type, a.slotId) !== skill) return 1;
    return 1 + STUDY_XP_BONUS;
  }

  // 精炼加速 / 加产出：多座 2 级精炼环同时装上时只取一个（精炼队列只有一条）。
  // 加速线越低越好取最小，产出线越高越好取最大；单档，故没有「按级乘算」。
  function refineMultOf(state, branch) {
    const list = installedTier2(state).filter(x => x.inst.type === "smelt" && x.inst.branch === branch);
    if (!list.length) return 1;
    if (branch === "speed") return SPEED_MULT;
    if (branch === "yield") return 1 + YIELD_BONUS;
    return 1;
  }
  function refineSpeedMult(state) { return refineMultOf(state, "speed"); }
  function refineYieldMult(state) { return refineMultOf(state, "yield"); }

  return {
    ensure, installedTier2, skillOfModule,
    xpMultOfMember, refineMultOf, refineSpeedMult, refineYieldMult,
    STUDY_XP_BONUS, SPEED_MULT, YIELD_BONUS,
  };
});
