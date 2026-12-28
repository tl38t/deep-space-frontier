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

  function _Mastery() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
  }
  // 动态免薪名额：默认 3；军团管理·军团编制（management_staff）生效时 5
  function freeSlotsOf(state) {
    const M = _Mastery();
    if (M && M.freeWageSlots) { try { return Math.max(0, M.freeWageSlots(state) | 0); } catch (e) { /* ignore */ } }
    return FREE_SLOTS;
  }

  // 免费名额：不强制清掉旧 overdue（免薪不追溯免除旧欠款）。新档/正常免费成员本就 paid。
  function syncFreeSlots(state) {
    const list = (state && state.members) ? state.members : [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      if (m.rented) m.salaryState = "paid";
      if (m.salaryState !== "paid" && m.salaryState !== "overdue") m.salaryState = "paid";
    }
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

  function isOverdue(m) { return !!m && !m.rented && m.salaryState === "overdue"; }

  // 免费名额判定：名册顺序前 freeSlotsOf(state) 名（默认 3；军团编制生效时 5）。
  //   state 省略时退回静态 3（兼容旧探针）。
  function isFreeAt(index, state) {
    if (!(index >= 0)) return false;
    const members = state?.members || [];
    if (members[index]?.rented) return true;
    let rank = index;
    for (let i=0; i<index && i<members.length; i++) if (members[i]?.rented) rank--;
    return rank < (state ? freeSlotsOf(state) : FREE_SLOTS);
  }

  // 应付薪成员 = 非免费名额；另保留「曾欠薪的免费成员」以便偿还旧欠款
  //   （免薪不追溯免除旧欠款：扩名额不会把已 overdue 的成员洗成 paid）。
  function payroll(state) {
    const list = (state && state.members) ? state.members : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      if (!m.rented && (!isFreeAt(i, state) || isOverdue(m))) out.push(m);
    }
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
  //   军团管理·薪资管理：日薪 ×(1−3%×级)，与人物词条 wage 独立相乘。
  function salary(m, state) {
    if (m?.rented) return 0;
    const M = _Mastery();
    const mg = (M && M.wageMult) ? M.wageMult(state) : 1;
    return Math.max(0, Math.round(WAGE_PER_MEMBER * (1+(m?.mods?.wage||0)) * mg));
  }
  function totalDue(state) {
    return payroll(state).reduce((sum,m)=>sum+salary(m, state),0);
  }
  // 当前欠款只由已标记 overdue 的成员构成；已付薪成员要到下一次 24h 结算才产生新一期费用。
  // 免费名额变动后仍欠着的旧成员也会被 payroll() 保留，确保旧欠款不会被免薪名额抹掉。
  function arrearsDue(state) {
    return payroll(state).reduce((sum,m)=>sum+(isOverdue(m)?salary(m,state):0),0);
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
    // 两个发薪日之间只补已欠成员，不移动下次发薪日，也不重复扣当期工资。
    if (!periods && teamOverdue(state)) {
      const result = payNow(state, { now });
      if (result.ok) totalPaid += result.paid;
    }
    return {
      settled: periods > 0 || totalPaid > 0,
      periods: periods,
      totalPaid: totalPaid,
      overdue: teamOverdue(state),
      due: totalDue(state),
      nextAt: W.lastSettlementAt + SETTLEMENT_MS,
    };
  }

  // 手动补发已欠薪成员的一整周期；尚未欠薪的新成员从下一个 24h 自动结算开始计薪。
  function payNow(state, opts) {
    opts = opts || {};
    const now = _now(opts);
    if (!state) return { ok: false, reason: "no-state" };
    ensure(state, now);
    const overdue = payroll(state).filter(isOverdue);
    const due = overdue.reduce((sum,m)=>sum+salary(m,state),0);
    const have = (state.res && state.res.credits) || 0;
    if (!overdue.length) return { ok: false, reason: "no-arrears", due: 0, have: have };
    if (have < due) return { ok: false, reason: "insufficient", due: due, have: have };
    if (due > 0) state.res.credits = have - due;
    for (const m of overdue) m.salaryState = "paid";
    syncFreeSlots(state);
    if (due > 0) globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"K03");
    return { ok: true, paid: due, paidCount: overdue.length };
  }

  function snapshot(state) {
    const now = Date.now();
    const fs = state ? freeSlotsOf(state) : FREE_SLOTS;
    if (!state || !state.wage) {
      return { due: 0, nextAt: 0, overdue: false, paidCount: 0, overdueCount: 0,
               arrearsDue: 0, payingCount: 0, freeCount: 0, freeSlots: fs };
    }
    const members = state.members || [];
    const paying = payroll(state);
    let paidCount = 0, overdueCount = 0;
    for (const m of paying) (isOverdue(m) ? overdueCount++ : paidCount++);
    return {
      due: totalDue(state),
      arrearsDue: arrearsDue(state),
      nextAt: (state.wage.lastSettlementAt || now) + SETTLEMENT_MS,
      overdue: overdueCount > 0,
      paidCount: paidCount,
      overdueCount: overdueCount,
      payingCount: paying.length,
      freeCount: Math.min(members.filter(m=>!m.rented).length, fs),
      freeSlots: fs,
      periodMs: SETTLEMENT_MS,
      wagePerMember: WAGE_PER_MEMBER,
    };
  }

  return {
    WAGE_PER_MEMBER, SETTLEMENT_MS, OUTPUT_MULT_OVERDUE, DROP_MULT_OVERDUE, FREE_SLOTS,
    ensure, isOverdue, isFreeAt, freeSlotsOf, payroll, teamOverdue, outputMult, dropChanceMult,
    salary, totalDue, arrearsDue, settle, payNow, snapshot,
  };
});
