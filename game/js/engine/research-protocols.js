// ================================================================
// 深空星疆 —— Engine.ResearchProtocols：三个研究协议（2026-11-30）
// ----------------------------------------------------------------
// 1 代正本：js/data/research.js:310-357（协议节点）+ js/systems/research-protocols.js
//   + js/systems/archaeology.js:195-287（野外自动维修）。
// 三个协议全部是「研究解锁 + 协议开关」双门槛，未解锁时引擎强制视为关（fail closed）。
//
// 本作适配（O(1) 闭式，无 1 代 currentAction / 事件总线）：
//   · intship：作业状态挂 state.protocols.intshipJob，由 Production.processAll
//     每 tick 推进一步（缺件制造 → 齐了总装），不引事件总线。
//   · autoenh：一键循环调 Production.enhanceShip（本身走队列，材料不足自动停）。
//   · autorepair：挂 archaeology.cycle 非致命反噬分支，用舰上维修器按层回血；
//     燃料已在考古每周期按装载维修器 combat.fuelCost 预付（1 代原式），此处不重复扣。
//
// ⚠️ 部件在本作是 state.res 的裸资源键（不是 1 代 "component:" 前缀）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.ResearchProtocols = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.ResearchProtocols = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function _Eng() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
  }
  function _Data() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
  }
  function _TechLevel(state, id) {
    const T = _Eng() && _Eng().Tech;
    return (T && T.levelOf) ? T.levelOf(state, id) : ((state && state.tech && state.tech.levels && state.tech.levels[id]) || 0);
  }

  // 解锁 + 开关双门槛。未研究或没开 → false。
  function isEnabled(state, id) {
    if (!state || !state.protocols) return false;
    if (_TechLevel(state, id) < 1) return false;
    return !!state.protocols[id];
  }

  // ---------------------------------------------------------------
  // 一体化造船协议
  // ---------------------------------------------------------------
  const INTSHIP_MAX_QTY = 20;  // 1 代 INTSHIP_MAX_QUANTITY 同量级上限（防一次入队爆槽）

  // 计算缺件：目标舰 cost × quantity − 仓库现有部件 → { componentId: 缺数 }。
  // 与 1 代 buildIntshipComponentPlanFromRecipe 同口径（required×qty − stock，向上取整）。
  function planIntship(state, shipId, quantity) {
    if (!isEnabled(state, "intship")) return null;
    const D = _Data();
    const ship = (D && D.Ships && D.Ships.shipById) ? D.Ships.shipById(shipId) : null;
    if (!ship || !ship.cost) return null;
    // 1 代 buildIntshipComponentPlan 明确拒绝非整数（research-protocols.js:881）：
    //   "2"、2.5、NaN、Infinity、0、负数、对象一律 null。这里不能 Math.floor 静默改数量。
    if (typeof quantity !== "number" || !Number.isFinite(quantity) || !Number.isInteger(quantity)
        || quantity < 1 || quantity > INTSHIP_MAX_QTY) return null;
    const q = quantity;
    const plan = {};
    for (const compId of Object.keys(ship.cost)) {
      const need = (Number(ship.cost[compId]) || 0) * q;
      const have = Number(state.res && state.res[compId]) || 0;
      const missing = Math.max(0, Math.ceil(need - have));
      if (missing > 0) plan[compId] = missing;
    }
    return { shipId: shipId, quantity: q, componentPlan: plan };
  }

  // 开工作业：写 job，随后由 advanceIntship 每 tick 推进。
  // 若一开始就无缺件 → 直接进 assembly 阶段，下一 tick 总装。
  function startIntship(state, shipId, quantity, now) {
    if (!isEnabled(state, "intship")) return { ok: false, err: "协议未解锁或未开启" };
    const existing = state.protocols.intshipJob;
    if (existing && existing.active) return { ok: false, err: "已有进行中的造船作业" };
    const plan = planIntship(state, shipId, quantity);
    if (!plan) return { ok: false, err: "舰船不存在或数量非法" };
    const at = (typeof now === "number" && isFinite(now)) ? now : Date.now();
    state.protocols.intshipJob = {
      active: true, shipId: plan.shipId, quantity: plan.quantity,
      phase: Object.keys(plan.componentPlan).length > 0 ? "component" : "assembly",
      componentPlan: plan.componentPlan, producedShips: 0, createdAt: at,
    };
    return { ok: true, job: state.protocols.intshipJob };
  }

  // 每 tick 推进一步（由 Production.processAll 末尾调用）：
  //   component 阶段：找一个仍缺的部件配方入 manufacture 队列（一次入一件，受槽位约束，
  //     队列结算后 res 到账，下一 tick 重算缺口）；缺件清零 → 转 assembly。
  //   assembly 阶段：部件齐则 buildShip(repeat=quantity)，作业完成。
  // 返回本次推进的动作数组（供日志）。
  function advanceIntship(state, now) {
    if (!isEnabled(state, "intship")) return [];
    const job = state.protocols.intshipJob;
    if (!job || !job.active) return [];
    const P = _Eng() && _Eng().Production;
    const D = _Data();
    if (!P || !D || !D.Recipes) return [];
    const log = [];
    const ship = D.Ships.shipById(job.shipId);
    if (!ship) { job.active = false; return log; }

    if (job.phase === "component") {
      // 重算真实缺口（玩家可能手动补了料 / 队列到了料）
      const plan = {};
      for (const compId of Object.keys(ship.cost)) {
        const need = (Number(ship.cost[compId]) || 0) * job.quantity;
        const have = Number(state.res && state.res[compId]) || 0;
        const missing = Math.max(0, Math.ceil(need - have));
        if (missing > 0) plan[compId] = missing;
      }
      job.componentPlan = plan;
      if (Object.keys(plan).length === 0) { job.phase = "assembly"; return log; }
      // 已排队的部件也覆盖缺口，避免每个 tick 重复提交相同部件。
      const queued = (state.base.industry.manufactureQueue || []).reduce((counts, item) => {
        if (item.out) counts[item.out] = (counts[item.out] || 0) + (item.qty || 1) * Math.max(0, (item.repeat || 1) - (item.done || 0));
        return counts;
      }, {});
      const compId = Object.keys(plan).find(id => plan[id] > (queued[id] || 0));
      if (!compId) return log;
      const recipe = D.Recipes.COMPONENT.find(r => r.out === compId);
      if (!recipe) return log; // 无配方的部件（如泰坦子总成）交给玩家手动，协议停在此
      const r = P.enqueue(state, "manufacture", recipe.id, 1);
      if (r.ok) log.push({ protocol: "intship", action: "component", componentId: compId, recipeId: recipe.id });
      return log;
    }

    if (job.phase === "assembly") {
      // 二次确认部件齐（防队列外的消耗）
      for (const compId of Object.keys(ship.cost)) {
        const need = (Number(ship.cost[compId]) || 0) * job.quantity;
        const have = Number(state.res && state.res[compId]) || 0;
        if (have < need) { job.phase = "component"; return log; } // 退回补件
      }
      const r = P.buildShip(state, job.shipId, job.quantity);
      if (r.ok) {
        job.producedShips += job.quantity;
        job.active = false;
        log.push({ protocol: "intship", action: "assembly", shipId: job.shipId, quantity: job.quantity });
      }
      return log;
    }
    return log;
  }

  function cancelIntship(state) {
    if (!state || !state.protocols) return { ok: false };
    state.protocols.intshipJob = null;
    return { ok: true };
  }

  // ---------------------------------------------------------------
  // 自动强化协议
  // ---------------------------------------------------------------
  // 一键连续强化使用一条重复队列，结算时逐次扣料。0 使用默认次数上限。
  // 1 代 runAutoEnhancement 的「跑到材料不足」→ 本作用 enhanceShip 的 canAfford 门禁实现。
  function runAutoEnhance(state, memberId, maxAttempts, now) {
    if (!isEnabled(state, "autoenh")) return { ok: false, err: "协议未解锁或未开启", attempts: 0 };
    const P = _Eng() && _Eng().Production;
    if (!P) return { ok: false, err: "生产系统未就绪", attempts: 0 };
    const cfg = state.protocols.autoenhCfg || {};
    const mid = memberId || cfg.memberId;
    if (!mid) return { ok: false, err: "未指定成员", attempts: 0 };
    let cap = Math.floor(Number(maxAttempts != null ? maxAttempts : cfg.maxAttempts) || 0);
    if (!isFinite(cap) || cap < 0) cap = 0;
    if (cap === 0) cap = INTSHIP_MAX_QTY; // 0 = 尽量跑（受槽位/材料限制）
    const r = P.enhanceShip(state, mid, cap);
    return { ok: r.ok, err: r.ok ? null : (r.err || "无法强化"), attempts: r.ok ? cap : 0 };
  }

  // ---------------------------------------------------------------
  // 野外自动维修协议
  // ---------------------------------------------------------------
  // 取成员舰上装的全部维修器 → [{target, amount, eqMult}]。
  // 与 1 代 getInstalledRepairersForShip 同口径：遍历 high/mid/low/rig，
  //   只认 combat.kind==="repair" 且 target ∈ {shield,armor,structure}。
  function installedRepairers(state, m) {
    if (!m || !m.fitted) return [];
    const D = _Data();
    const Eq = D && D.Equipment;
    const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
    const out = [];
    for (const slot of ["high", "mid", "low", "rig"]) {
      for (const ref of (m.fitted[slot] || [])) {
        const itemId = EI ? EI.itemIdOf(state, ref) : ref;
        const def = (Eq && itemId) ? Eq.byId(itemId) : null;
        const c = def && def.combat;
        if (!c || c.kind !== "repair") continue;
        if (c.target !== "shield" && c.target !== "armor" && c.target !== "structure") continue;
        const amount = Number(c.amount) || 0;
        if (!(amount > 0)) continue;
        const eqMult = (EI && EI.levelOf) ? EI.levelOf(state, ref) : 0; // 装备强化等级（词条预留，暂按等级无关）
        out.push({ target: c.target, amount: amount, multiplier: 1 + 0.005 * (eqMult || 0), itemId: itemId });
      }
    }
    return out;
  }

  // 非致命反噬后调用：用舰上维修器按层回血，绝不超 maxHp，燃料不重复扣（1 代 archaeology.js:268-278）。
  // 返回 { changed, repaired:[{target,amount}], reason }。
  function applyFieldRepair(state, m) {
    if (!isEnabled(state, "autorepair")) return { changed: false, repaired: [], reason: "disabled" };
    if (!m || m.destroyed || !m.hp) return { changed: false, repaired: [], reason: "no-ship" };
    const D = _Data();
    const maxHp = (D && D.Ships && D.Ships.maxHpOf) ? D.Ships.maxHpOf(m, state) : null;
    if (!maxHp) return { changed: false, repaired: [], reason: "no-maxhp" };
    const repairers = installedRepairers(state, m);
    if (!repairers.length) return { changed: false, repaired: [], reason: "no-repairers" };
    const T = _Eng() && _Eng().Tech;
    const rMult = (T && T.repairMult) ? T.repairMult(state) : 1;  // 1 代维修科研乘子（同组）
    const done = [];
    for (const rep of repairers) {
      const cur = Number(m.hp[rep.target]) || 0;
      const cap = Number(maxHp[rep.target]) || 0;
      if (cur >= cap) continue;
      const heal = Math.max(0, Math.min(rep.amount * rep.multiplier * rMult, cap - cur));
      if (!(heal > 0)) continue;
      m.hp[rep.target] = cur + heal;
      done.push({ target: rep.target, amount: heal, itemId: rep.itemId });
    }
    return { changed: done.length > 0, repaired: done, reason: done.length ? "field-repaired" : "full-hp" };
  }

  return {
    isEnabled, INTSHIP_MAX_QTY,
    planIntship, startIntship, advanceIntship, cancelIntship,
    runAutoEnhance,
    installedRepairers, applyFieldRepair,
  };
});
