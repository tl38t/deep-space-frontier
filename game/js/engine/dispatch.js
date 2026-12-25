// ================================================================
// 深空星疆 —— Engine.Dispatch：成员派遣（assignment 层，§4/§13）
// 每个成员是并发活动单元：可派往节点做 mine/explore/combat/train/transport。
// 无并发上限（名册 20 全员可同时干活）。召回回基地待命。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Dispatch = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Dispatch = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);
  function gameNow(state) {
    const GT = typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.GameTime;
    return GT && GT.now ? GT.now(state) : Date.now();
  }

  function findMember(state, id) { return state.members.find(m => m.id === id) || null; }

  // 某据点当前参战人数（权威来源 = member.assignment，不是任何名册副本）
  function fightingAt(state, nodeId) {
    let n = 0;
    for (const m of (state.members || [])) {
      if (m.destroyed || !m.assignment || m.assignment.type !== "combat") continue;
      if (m.assignment.nodeId === nodeId) n++;
    }
    return n;
  }

  // 编制上限（科技解锁 1→2→3，见 engine/tech.js）
  function squadCapOf(state) {
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    return Tech ? Tech.squadCapacity(state) : 1;
  }

  function assign(state, memberId, type, opts) {
    const m = findMember(state, memberId);
    if (!m) return { ok: false, err: "成员不存在" };
    if (m.destroyed) return { ok: false, err: "成员已阵亡" };
    // ★ 2026-12-24 一人一岗：死亡空间成员只能由副本撤离释放，星带/采矿/驻舱不得抢人
    if (m.assignment && m.assignment.mode) return { ok: false, err: "该成员正在死亡空间中，请先撤离副本" };
    opts = opts || {};
    if (type !== "station" && (m.shipRepairing || m.status === "repairing"))
      return { ok: false, err: "该舰船正在维修，无法离舰" };
    if (m.status === "repairing") {
      m.shipRepairing = true;
      m.status = (m.assignment && m.assignment.type === "station") ? "stationed" : "idle";
    }
    // 12-19 玩家手动改派即取消「修好回原据点」的待复战标记（维修完成自动派遣也走这里，幂等）。
    delete m.repairReturnNodeId;
    // ===== 驻舱（2026-11-01 技能体系）：一人一岗，与出征互斥 =====
    // 驻舱不离开舰基，所以不走下面 nodeId 那一套；单独处理，避免和采矿/剿匪混在一条分支里。
    if (type === "station") {
      const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
      const Base = E ? E.Base : null;
      const slotId = opts.slotId;
      if (!slotId) return { ok: false, err: "未指定舱段" };
      if (!Base || !Base.slotById || !Base.moduleAt) return { ok: false, err: "舱段系统未就绪" };
      const slot = Base.slotById(state, slotId);
      const installed = Base.moduleAt(state, slotId);
      if (!slot || !installed) return { ok: false, err: "该舱段没有安装模块" };
      // 舰队泊位 = 双岗位（用户 2026-12-07 定）：星际物流 / 维修整备各一人，互不占位。
      // 其余舱段仍是一舱一人；判重按「岗位」而非「舱段」，避免撤回整备工时把物流岗一起顶掉。
      const isDock = installed.type === "dock";
      let duty = null;
      if (isDock) {
        if (opts.duty !== undefined && opts.duty !== "logistics" && opts.duty !== "maintain")
          return { ok: false, err: "未知泊位岗位" };
        duty = opts.duty || "maintain";   // 老档/旧调用缺省 = 维修整备
        const occupant = Base.stationedAt(state, slotId, duty);
        if (occupant && occupant.id !== m.id)
          return { ok: false, err: "该岗位已有人（" + occupant.name + "）" };
      } else {
        const occupant = Base.stationedAt(state, slotId);
        if (occupant && occupant.id !== m.id) return { ok: false, err: "该舱段已有人（" + occupant.name + "）" };
      }

      // 演训舱必须指定训练技能，且必须在 SKILL_KEYS 白名单内（防旧存档传已删除的键）
      let trainSkill = null;
      if (installed.type === "habitat") {
        trainSkill = opts.trainSkill || null;
        if (!trainSkill) return { ok: false, err: "演训舱需要选择训练技能" };
        const keys = (E && E.State && E.State.SKILL_KEYS) ? E.State.SKILL_KEYS : null;
        if (keys && keys.indexOf(trainSkill) < 0) return { ok: false, err: "未知技能" };
      }

      m.assignment = {
        type: "station",
        slotId: slotId,
        slotType: installed.type,
        duty: duty,
        trainSkill: trainSkill,
        nodeId: state.base.nodeId,
        startedAt: gameNow(state),
        eventRoll: 0,
        // 1B-D7：rollIndex 跨派遣延续，避免召回再派从头掷同一串骰子（rngSeed 固定）
        rollIndex: (m.assignment && m.assignment.rollIndex) || 0,
      };
      // status 用 "stationed" 而不是 "dispatched"：人在舰基里，应照常参与 autorepair。
      m.status = "stationed";
      // 新手任务·冶炼（2026-12-08）：给精炼环派驻操作人即记一步；只认已装模块 type=smelt。
      if (installed.type === "smelt") {
        const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
        if (Tm) Tm.record(state, "operator", 1);
      }
      // 中级教程·探索：舰队泊位的星际物流岗位成功驻员后才完成设置任务。
      if (isDock && duty === "logistics") {
        const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
        if (Tm) Tm.record(state, "logistics", 1);
      }
      return { ok: true, member: m };
    }
    // 旧「物流派遣到星系」已退役（2026-12-07 改为舰队泊位岗位），堵住旧入口，避免绕过门禁。
    if (type === "logistics") return { ok: false, err: "物流已改为舰队泊位岗位，请在舰基派驻「星际物流」" };
    // develop 已退役（2026-10-27 设施化）：行星产出走 Engine.Sites 采集装置，成员不再驻留行星
    if (type === "mine" || type === "explore" || type === "combat" || type === "train" || type === "transport") {
      const nodeId = opts.nodeId || state.base.nodeId;

      // 待配船门禁（2026-12-07）：成员生成/招募即无舰（招人不送船），出征前必须先有实体船。
      //   驻舱（station）不走这里，所以无船成员仍可驻舱做后勤/制造岗。
      if (m.pendingHull) {
        return { ok: false, err: "该成员尚未配属舰船：请先在总装船坞生产舰船，再到「舰队」页交付" };
      }

      // 战斗 = 唯一有门禁的派遣类型（2026-11-01）：
      //   ① 目标必须是星图上的具名据点（node.raid），普通采矿节点不能剿匪
      //   ② 该据点参战人数不得超过编制上限（Engine.Tech.squadCapacity）
      //   门禁放在这里而不是 UI：容量原本挂在 state.squad 上，被 assign 直派完全绕过
      //   （实测容量 1 能派 6 人，收益 6 倍）。现在只有这一条路，绕不过去。
      if (type === "combat") {
        const Raids = (Data && Data.Raids) ? Data.Raids : null;
        const raid = (Raids && state.starMap) ? Raids.raidAt(state.starMap, nodeId) : null;
        if (!raid) return { ok: false, err: "目标星系不存在，无法剿匪" };
        const cap = squadCapOf(state);
        const already = !!(m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === nodeId);
        if (!already && fightingAt(state, nodeId) >= cap) {
          return { ok: false, err: "据点编制已满（上限 " + cap + " 人，研究「战斗编制」可提升）" };
        }
      }

      m.assignment = {
        type: type,
        nodeId: nodeId,
        bodyId: opts.bodyId || null,   // 星系内天体（belt/planet/derelict）：采矿/勘探/考古精确落点
        focus: opts.focus || null,     // 考古焦点（残骸场自选：salvage/research/cache）；非残骸场为 null
        oreId: opts.oreId || null,     // 采矿目标矿（null=自动选最丰富）；belt 含全矿种，可指定稀缺矿
        startedAt: gameNow(state),
        trainSkill: opts.trainSkill || "combatLaser",
        exploreProgress: 0,
        eventRoll: 0,
        // 1B-D7：rollIndex 跨派遣延续，避免召回再派从头掷同一串骰子（rngSeed 固定）
        rollIndex: (m.assignment && m.assignment.rollIndex) || 0,
        richProgress: 0,       // 伴生矿/气 rig 名义周期累加器（0→1，满则掷骰；见 settle.js）
        mineCycleProgress: 0,  // 采集节拍（0→1，纯 UI 进度条用；见 settle.js 的 mine 分支）
      };
      m.status = "dispatched";
      if (type === "combat") {
        const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
        if (Tm) Tm.record(state, "combatDispatch", 1);
        if (m.achievementRecovery === "ready") { globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"J06"); delete m.achievementRecovery; }
      }
      // 2026-12-15：到访记录改为「实际在岗结算」时记（Settle 主循环 → Npc.observeTick），
      //   派遣下单不算抵达（避免「派出去还没干活就达成到访/星域见闻」）。
      return { ok: true, member: m };
    }
    return { ok: false, err: "未知工作类型" };
  }

  // ★ 2026-12-06：手动召回也要记「本场结束原因」，否则战斗观测只能看到「已撤离」而说不出为什么。
  //   唯一实现在 Settle.noteCombatEndReason（惰性取，避免加载顺序耦合）；取不到就地退化。
  //   ⚠️ 先到先得：已被打穿撤出的节点不会被召回覆盖成 recall。
  function _noteEndReason(state, nodeId, why) {
    if (!state || !nodeId || !why) return;
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const S = E && E.Settle;
    if (S && S.noteCombatEndReason) { S.noteCombatEndReason(state, nodeId, why); return; }
    if (!state.combatEndReason || typeof state.combatEndReason !== "object") state.combatEndReason = {};
    if (!state.combatEndReason[nodeId]) state.combatEndReason[nodeId] = why;
  }

  function recall(state, memberId) {
    const m = findMember(state, memberId);
    if (!m) return { ok: false, err: "成员不存在" };
    if (m.assignment && m.assignment.mode) return { ok: false, err: "该成员正在死亡空间中，请先撤离副本" };
    if (m.assignment && m.assignment.type === "combat" && m.assignment.nodeId)
      _noteEndReason(state, m.assignment.nodeId, "recall");
    m.assignment = null;
    m.status = "idle";
    return { ok: true };
  }

  // ⚠️ 2026-11-01 删除 squadUpgrade / squadAdd / squadRemove / squadDeploy / squadRecall。
  //    那套「持久小队名册 + 部署」与 member.assignment 是两套重复状态：
  //    容量门禁写在 squad 上，assign 直派完全绕过；recall 单人后 id 残留在名册里；
  //    squad.targetId 与 assignment 脱节后 UI 判定「这里有小队」而实际无人。
  //    现在唯一权威 = assignment；派多少人由据点派遣面板一次选定（见 ui/app.js raidPanel）。

  // 批量派遣到同一据点（派遣面板一次提交）：逐个走上方的 assign，任一人失败不影响其他人，
  // 但整体若一个人都没派出去则返回失败。
  function assignGroup(state, memberIds, nodeId) {
    const ok = [], fail = [];
    for (const id of (memberIds || [])) {
      const r = assign(state, id, "combat", { nodeId: nodeId });
      if (r.ok) ok.push(id); else fail.push({ id: id, err: r.err });
    }
    if (!ok.length) return { ok: false, err: (fail[0] && fail[0].err) || "无可派遣成员", fail: fail };
    return { ok: true, assigned: ok.length, fail: fail };
  }

  // 召回该据点全部参战成员
  function recallGroup(state, nodeId) {
    let n = 0;
    for (const m of (state.members || [])) {
      if (m.destroyed || !m.assignment || m.assignment.type !== "combat") continue;
      if (m.assignment.mode) continue;
      if (m.assignment.nodeId !== nodeId) continue;
      if (recall(state, m.id).ok) n++;
    }
    return { ok: n > 0, recalled: n };
  }

  // 节点主矿（abundance 最高）— 采矿默认目标（无 bodyId 时回退）
  function primaryOre(map, nodeId) {
    const node = Data.StarMap.nodeById(map, nodeId);
    if (!node) return null;
    let best = null, bv = -1;
    for (const ore in node.abundance) if (node.abundance[ore] > bv) { bv = node.abundance[ore]; best = ore; }
    return best;
  }

  // 星系内天体查找（bodyId 对应）
  function bodyById(map, nodeId, bodyId) {
    if (!bodyId) return null;
    const n = Data.StarMap.nodeById(map, nodeId);
    if (!n || !n.bodies) return null;
    return n.bodies.find(b => b.id === bodyId) || null;
  }

  return {
    assign, recall, findMember, primaryOre, bodyById,
    fightingAt, squadCapOf, assignGroup, recallGroup,
  };
});
