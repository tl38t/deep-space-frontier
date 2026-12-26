// ================================================================
// 深空星疆 —— Engine.Repair：舰基自动修复（§14 舰船装配·反噬修复回路）
// 设计：成员回舰基（idle）且三防未满即进入修复；舰基船坞限制并发维修数，超出排队。
// 修复时长基准 180s（驱逐级 3min），按舰级放大；修复按 shield→armor→structure 顺序回满。
// 阵亡（destroyed）成员不可修复（永久损失），与"自动回舰基修复"选项一致。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {}
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Repair = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Repair = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);

  const REPAIR_TIME_BASE = 180; // 驱逐级基准 180s（3min）

  // 各舰级修复时长倍率：2026-12-02 拆回 7 档，复原被 5 档合并掉的原意
  //   （战列 2.5 / 旗舰 3.5 原在 classTier 3 下被合并成 3.0）。
  //   护卫 1.0 / 驱逐 1.0 / 巡洋 1.5 / 战列 2.5 / 旗舰 3.5 / 超级旗舰 5.0 / 泰坦 8.0。
  const REPAIR_MULT_BY_CLASS = { 1: 1.0, 2: 1.0, 3: 1.5, 4: 2.5, 5: 3.5, 6: 5.0, 7: 8.0 };
  function classMultOf(shipId) {
    const S = (Data && Data.Ships) ? Data.Ships : null;
    const cls = S && S.shipClassOf ? S.shipClassOf(shipId) : 1;
    return REPAIR_MULT_BY_CLASS[cls] || 1.0;
  }

  // 修复时长。第二参 state 用于「泊位驻舱」加速（2026-11-01 技能体系）：
  // 维修是工程活，取驻泊位者的 manufacture 技能；**只缩短时长，不动 repairBays**
  // —— 并发格数已由 bodyLevel 产出（repairBays），再给一份就是双源。
  function repairDuration(shipId, state) {
    const m = classMultOf(shipId);
    const base = REPAIR_TIME_BASE * m / (1+(globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"repair") || 0)) / (globalThis.window?.NSK?.Engine?.Base?.boost?.(state,"dock")||1);
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const B = E ? E.Base : null;
    // 2026-12-14 v6：快修泊位 —— 修复耗时 ×0.85（独立相乘，与泊位维修整备岗技能加速同层）
    const ME = E ? E.ModuleEvolution : null;
    const meFix = (ME && ME.dockRepairMult) ? ME.dockRepairMult(state) : 1;
    // ★ 2026-12-07：泊位改为双岗位，修船加速只认「维修整备」岗（而不是泊位上随便哪个人）。
    const w = (state && B && B.dockDutyOf) ? B.dockDutyOf(state, "maintain") : null;
    // 军团精通·快速维修：维修速度 +5%/级 ⇒ 耗时 ÷(1+5%×级)
    const Mgr = (E && E.Mastery) || null;
    const mgRep = (Mgr && Mgr.supportRepairMult) ? Mgr.supportRepairMult(state) : 1;
    if (!w) return base * meFix / (mgRep > 0 ? mgRep : 1);
    const lv = B.memberSkillLv ? B.memberSkillLv(w, "manufacture", state) : 1;
    return (base / (1 + lv * 0.02)) * meFix / (1+(w.mods?.service||0)+(w.mods?.work||0)) / (mgRep > 0 ? mgRep : 1);
  }

  // 维修整备岗的燃料折减（2026-12-07 用户定案）：制造每级 −0.3%，L100 封顶 −30%。
  // ⚠️ 只接跃迁 warpFuel —— 战斗 / 考古 / 死亡空间的燃油已由「电容管理」降耗，
  //    再乘这里就是双源。数值是提议值，改下面两个常量即可标定。
  const FUEL_SAVE_PER_LEVEL = 0.003;
  const FUEL_SAVE_CAP = 0.30;
  function fuelSaveOf(state) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const B = E && E.Base;
    const w = (state && B && B.dockDutyOf) ? B.dockDutyOf(state, "maintain") : null;
    if (!w) return 0;
    const lv = B.memberSkillLv ? B.memberSkillLv(w, "manufacture", state) : 1;
    return Math.min(FUEL_SAVE_CAP, FUEL_SAVE_PER_LEVEL * lv);
  }

  // 舰基船坞并发维修格数（随本体等级提升；Lv1→2 格，每级 +1）
  function repairBays(state) {
    const bl = (state && state.base && typeof state.base.bodyLevel === "number") ? state.base.bodyLevel : 0;
    return Math.max(2, bl + 2);
  }

  // 成员是否需修复（在港 idle + 三防未满 + 未阵亡）
  // ⚠️ 12-06：`state` 必传。maxHpOf 的第二参决定「防御技能容量 / rig 谐振 / 科研 HP / 植入体」四层乘区，
  //   漏传 ⇒ 拿到的上限偏小 ⇒ 装容量件的船「修到 base 上限就停」且永远判不出还差多少。
  //   （本文件 5 处 maxHpOf 曾全部漏传，2026-12-06 一并修）
  function needsRepair(m, state) {
    if (!m || m.destroyed) return false;
    if (m.status === "dispatched" || m.status === "traveling") return false;
    const max = Data.Ships.maxHpOf(m, state);
    return m.hp.shield < max.shield || m.hp.armor < max.armor || m.hp.structure < max.structure;
  }

  // 舰船维修独立于船员岗位状态；兼容旧档中 status="repairing" 的写法。
  function isRepairing(m) { return !!(m && (m.shipRepairing || m.status === "repairing")); }

  // 当前三防已损比例（0–1），用于排队优先级（越残越优先）
  function damageRatio(m, state) {
    const max = Data.Ships.maxHpOf(m, state);
    const total = max.shield + max.armor + max.structure;
    const lost = (max.shield - m.hp.shield) + (max.armor - m.hp.armor) + (max.structure - m.hp.structure);
    return total > 0 ? lost / total : 0;
  }

  // 预估剩余修复秒数（基于已损总量 / 修复速率）。state 用于泊位加速，四处调用必须一起传。
  function repairETA(m, state) {
    if (!needsRepair(m, state)) return 0;
    const max = Data.Ships.maxHpOf(m, state);
    const totalMax = max.shield + max.armor + max.structure;
    const lost = (max.shield - m.hp.shield) + (max.armor - m.hp.armor) + (max.structure - m.hp.structure);
    return repairDuration(m.shipId, state) * (lost / totalMax);
  }

  // 每 tick 推进修复（settle 调用）。O(members)，幂等。
  function tick(state, dt, onWork) {
    const bays = repairBays(state);
    // 迁移旧档并修复不变量：维修中的船只能 idle / stationed。
    // 死亡空间旧入口曾允许维修成员出战，留下 shipRepairing=true + status=dispatched；
    // 该状态会被下面的修复循环跳过，ETA 永远不变。维修标记优先，召回冲突派遣后继续修。
    const repairDsNodes = new Set();
    for (const m of (state.members || [])) {
      if ((m && (m.shipRepairing || m.status === "repairing")) && m.assignment && m.assignment.mode === "deathspace" && m.assignment.nodeId) {
        repairDsNodes.add(m.assignment.nodeId);
      }
    }
    const Deathspace = globalThis.window?.NSK?.Engine?.DeathSpace;
    if (Deathspace && Deathspace.leave) {
      for (const nodeId of repairDsNodes) Deathspace.leave(state, nodeId, "维修状态冲突，自动撤离");
    }
    for (const m of (state.members || [])) {
      if (!m) continue;
      if (m.status === "repairing") m.shipRepairing = true;
      if (!m.shipRepairing) continue;
      const stationed = !!(m.assignment && m.assignment.type === "station");
      if (m.assignment && !stationed) m.assignment = null;
      m.status = stationed ? "stationed" : "idle";
    }
    // 1) 正在修复的成员继续回血（按 shield→armor→structure 顺序）
    let active = 0;
    for (const m of state.members) {
      if (!isRepairing(m) || m.destroyed || m.status === "dispatched" || m.status === "traveling") continue;
      m.shipRepairing = true;
      active++;
      const max = Data.Ships.maxHpOf(m, state);
      const rate = totalMaxHp(m, state) / repairDuration(m.shipId, state); // 每秒回血量（按总三防均摊）
      if (onWork && rate > 0) {
        const missing = ["shield","armor","structure"].reduce((sum,k)=>sum+Math.max(0,max[k]-m.hp[k]),0);
        onWork(Math.min(dt, missing / rate));
      }
      let heal = rate * dt;
      for (const key of ["shield", "armor", "structure"]) {
        if (heal <= 0) break;
        const gap = max[key] - m.hp[key];
        const add = Math.min(gap, heal);
        m.hp[key] += add;
        heal -= add;
      }
      if (m.hp.shield >= max.shield && m.hp.armor >= max.armor && m.hp.structure >= max.structure) {
        m.hp.shield = max.shield; m.hp.armor = max.armor; m.hp.structure = max.structure;
        if (m.achievementRecovery === "damaged") m.achievementRecovery = "ready";
        m.shipRepairing = false;
        m.status = (m.assignment && m.assignment.type === "station") ? "stationed" : "idle"; // 驻舱的人修好回 stationed，不能变 idle
        // 12-19 死亡空间战败返港：修好后自动回原节点**普通据点**继续剿匪（死亡空间本身不续、密钥不返还）。
        //   编制门禁仍走 Dispatch.assign 唯一入口；玩家若在维修期间另行派遣，标记已被 assign 清掉。
        const back = m.repairReturnNodeId;
        if (back && !m.assignment && !m.destroyed) {
          delete m.repairReturnNodeId;
          const Dp = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Dispatch : null;
          if (Dp && Dp.assign) {
            const r = Dp.assign(state, m.id, "combat", { nodeId: back });
            if (!r || !r.ok) m.repairReturnNodeId = back;  // 编制满/节点失效 → 留标记，下次满血仍可复职
          }
        }
        // 人生志向（2026-12-15）：整次维修完成归属舰队泊位「维修整备」岗成员，不是被维修者本人
        const NpcR = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Npc : null;
        const Bm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
        const worker = (Bm && Bm.dockDutyOf) ? Bm.dockDutyOf(state, "maintain") : null;
        if (NpcR && NpcR.recordRepair && worker) NpcR.recordRepair(state, worker);
      }
    }
    // 2) 空出格位后，从排队/待命的受损成员中按残损度优先补位
    const free = bays - active;
    if (free > 0) {
      const waiting = state.members
        .filter(m => needsRepair(m, state) && !isRepairing(m))
        .sort((a, b) => damageRatio(b, state) - damageRatio(a, state))
        .slice(0, free);
      for (const m of waiting) m.shipRepairing = true;
    }
  }

  function totalMaxHp(m, state) {
    const max = Data.Ships.maxHpOf(m, state);
    return max.shield + max.armor + max.structure;
  }

  // UI 辅助：舰基修复坞总览（泊位占用 + 在修/排队列表 + 每舰 ETA）。模型 C：保留并发泊位队列，同时每舰显示独立倒计时。
  function repairInfo(state) {
    const bays = repairBays(state);
    const repairing = [];
    const waiting = [];
    for (const m of (state.members || [])) {
      if (isRepairing(m)) {
        repairing.push({ id: m.id, name: m.name, shipId: m.shipId, ratio: damageRatio(m, state), eta: repairETA(m, state) });
      } else if (needsRepair(m, state)) {
        waiting.push({ id: m.id, name: m.name, shipId: m.shipId, ratio: damageRatio(m, state), eta: repairETA(m, state) });
      }
    }
    waiting.sort((a, b) => b.ratio - a.ratio); // 与 tick 补位一致：越残越优先
    // 排队舰的「预计开始修复」= 前面所有在修剩余 + 排在自己前面的待修完整时长
    let acc = repairing.reduce((s, e) => s + e.eta, 0);
    for (const e of waiting) { e.startEta = acc; acc += repairDuration(e.shipId, state); }
    return { bays: bays, used: repairing.length, repairing: repairing, waiting: waiting };
  }

  return {
    REPAIR_TIME_BASE, repairDuration, repairBays, needsRepair, damageRatio, repairETA, tick, repairInfo,
    fuelSaveOf, FUEL_SAVE_PER_LEVEL, FUEL_SAVE_CAP, isRepairing,
  };
});
