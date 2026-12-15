// ================================================================
// 深空星疆 —— Engine.Wage：成员工资 / 欠薪惩罚
// ----------------------------------------------------------------
// 机制对齐 1 代 js/systems/legion-npc.js 的工资结算（用户 2026-12-07 拍板）：
//   · 统一日薪 100,000 星币 / 人；结算周期 24h（1 代为 4h，本作按用户定稿改 24h）；
//   · 到点一次性结全团：余额够 → 全员 paid 并扣总额；不够 → 全员 overdue，
//     **不扣部分工资**（1 代 settleLegionNpcSalaries 原式）。
//   · 免费名额（本作新增，用户 2026-12-07 定稿）：名册顺序前 3 名免薪，不计入应付款、
//     也不参与欠薪判定；解雇后顺延补位。新档初始正是 3 人 ⇒ 开局零工资负担。
//   · 欠薪惩罚（本作新增，用户定稿）：全产出 ×0.5 + 战斗/考古「物品掉率概率」×0.5。
//     两个乘区独立，只作用于资源/物品产出，不碰技能经验与燃料。
// ----------------------------------------------------------------
// 单一状态出口：每个成员 m.salaryState = "paid" | "overdue"（缺省按 paid）；
// 结算锚点 state.wage = { lastSettlementAt }（首次排程为 now）。老档 ensure 不升版本。
// 零 DOM 依赖，Node 探针可 require（双环境 UMD 命名空间）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Wage = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Wage = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // —— 标定常量（用户 2026-12-07 定稿）——
  const WAGE_PER_MEMBER = 100000;          // 统一日薪：1 人 / 周期
  const SETTLEMENT_MS = 24 * 3600 * 1000;  // 24h 周期
  const OUTPUT_MULT_OVERDUE = 0.5;         // 欠薪：全产出 ×0.5
  const DROP_MULT_OVERDUE = 0.5;           // 欠薪：战斗/考古物品掉率概率 ×0.5
  // 免费名额（用户 2026-12-07 追加）：「军团里的前三个角色免费」——免薪、不计入应付款、
  //   也不参与欠薪判定。名额按名册顺序（state.members 下标 < 3），有人被解雇则顺延补位。
  //   新档初始正是 3 人 ⇒ 开局零工资负担，等第 4 人入职才需要发薪。
  const FREE_SLOTS = 3;

  function _now(opts) {
    const n = opts && opts.now;
    return typeof n === "number" ? n : Date.now();
  }

  // 免费名额恒为 paid：解雇后补位的人可能带着旧 overdue 状态顶上来，这里强制清账。
  function syncFreeSlots(state) {
    const list = (state && state.members) ? state.members : [];
    for (let i = 0; i < list.length && i < FREE_SLOTS; i++) list[i].salaryState = "paid";
  }

  // 老档补字段：salaryState 缺省 paid（保留原成员，不重置其它字段）；锚点首次排程。
  function ensure(state, now) {
    if (!state) return null;
    if (!state.wage || typeof state.wage !== "object") state.wage = {};
    if (typeof state.wage.lastSettlementAt !== "number") state.wage.lastSettlementAt = now;
    for (const m of (state.members || [])) {
      if (m.salaryState !== "paid" && m.salaryState !== "overdue") m.salaryState = "paid";
    }
    syncFreeSlots(state);
    return state.wage;
  }

  function isOverdue(m) { return !!m && m.salaryState === "overdue"; }

  // 免费名额判定：名册顺序前 FREE_SLOTS 名（下标 0..2）。UI 与结算共用这一处口径。
  function isFreeAt(index) { return index >= 0 && index < FREE_SLOTS; }

  // 应付薪成员（跳过免费名额）。返回数组保序，供结算与 UI 共用。
  function payroll(state) {
    const list = (state && state.members) ? state.members : [];
    const out = [];
    for (let i = 0; i < list.length; i++) if (!isFreeAt(i)) out.push(list[i]);
    return out;
  }

  // 全团是否欠薪（应付薪成员里任一 overdue 即触发 —— 免费名额永不欠薪）。
  function teamOverdue(state) {
    for (const m of payroll(state)) if (isOverdue(m)) return true;
    return false;
  }

  // 产出乘区（欠薪 ×0.5）。产出类：采矿/采气/战斗星币/考古星币图纸功勋/货柜。
  function outputMult(state) { return teamOverdue(state) ? OUTPUT_MULT_OVERDUE : 1; }
  // 掉率乘区（欠薪 ×0.5）。只作用于战斗/考古的「物品掉落概率」，不碰星币。
  function dropChanceMult(state) { return teamOverdue(state) ? DROP_MULT_OVERDUE : 1; }

  // 本期应付总额 = 应付薪人数 × 日薪（免费名额不计）。
  function salary(m) { return Math.round(WAGE_PER_MEMBER * (1+(m?.mods?.wage||0))); }
  function totalDue(state) {
    return payroll(state).reduce((sum,m)=>sum+salary(m),0);
  }

  // O(1) 离线结算：按到期周期数一次推进。周期数与离线时长线性，但每周期只做常数工作，
  // 且不逐 tick 循环 —— 与 §14.5「结算与离线时长无关」一致（周期数 ≤ 离线封顶/24h）。
  function settle(state, opts) {
    opts = opts || {};
    const now = _now(opts);
    if (!state) return { settled: false, reason: "no-state", periods: 0 };
    const W = ensure(state, now);
    if (!(W.lastSettlementAt > 0)) {
      W.lastSettlementAt = now;
      return { settled: false, reason: "scheduled", periods: 0, nextAt: now + SETTLEMENT_MS };
    }
    let periods = 0, totalPaid = 0;
    while (now >= W.lastSettlementAt + SETTLEMENT_MS) {
      W.lastSettlementAt += SETTLEMENT_MS;
      periods += 1;
      const due = totalDue(state);
      const have = (state.res && state.res.credits) || 0;
      if (due <= 0 || have >= due) {
        if (due > 0) state.res.credits = have - due;
        totalPaid += due;
        for (const m of payroll(state)) m.salaryState = "paid";
      } else {
        // 余额不足：不扣部分工资，应付薪成员全员转欠薪（1 代原式）。
        for (const m of payroll(state)) m.salaryState = "overdue";
      }
      syncFreeSlots(state);
      // 人生志向（2026-12-15）：「安稳生活」连续按时结算次数（paid/免薪 +1，欠薪清零）
      const NpcW = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Npc : null;
      if (NpcW && NpcW.recordWageTick) NpcW.recordWageTick(state);
    }
    return {
      settled: periods > 0,
      periods: periods,
      totalPaid: totalPaid,
      overdue: teamOverdue(state),
      due: totalDue(state),
      nextAt: W.lastSettlementAt + SETTLEMENT_MS,
    };
  }

  // 手动补发一整周期（对齐 1 代 payAllSalary）：无论距自动结算还有多久，按全体完整一周期收。
  function payNow(state, opts) {
    opts = opts || {};
    const now = _now(opts);
    if (!state) return { ok: false, reason: "no-state" };
    ensure(state, now);
    const due = totalDue(state);
    const have = (state.res && state.res.credits) || 0;
    if (have < due) return { ok: false, reason: "insufficient", due: due, have: have };
    if (due > 0) state.res.credits = have - due;
    for (const m of payroll(state)) m.salaryState = "paid";
    syncFreeSlots(state);
    if (due > 0) globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"K03");
    return { ok: true, paid: due };
  }

  function snapshot(state) {
    const now = Date.now();
    if (!state || !state.wage) {
      return { due: 0, nextAt: 0, overdue: false, paidCount: 0, overdueCount: 0,
               payingCount: 0, freeCount: 0, freeSlots: FREE_SLOTS };
    }
    const members = state.members || [];
    const paying = payroll(state);
    let paidCount = 0, overdueCount = 0;
    for (const m of paying) (isOverdue(m) ? overdueCount++ : paidCount++);
    return {
      due: totalDue(state),
      nextAt: (state.wage.lastSettlementAt || now) + SETTLEMENT_MS,
      overdue: overdueCount > 0,
      paidCount: paidCount,
      overdueCount: overdueCount,
      payingCount: paying.length,
      freeCount: Math.min(members.length, FREE_SLOTS),
      freeSlots: FREE_SLOTS,
      periodMs: SETTLEMENT_MS,
      wagePerMember: WAGE_PER_MEMBER,
    };
  }

  return {
    WAGE_PER_MEMBER, SETTLEMENT_MS, OUTPUT_MULT_OVERDUE, DROP_MULT_OVERDUE, FREE_SLOTS,
    ensure, isOverdue, isFreeAt, payroll, teamOverdue, outputMult, dropChanceMult,
    salary, totalDue, settle, payNow, snapshot,
  };
});
