// ================================================================
// 深空星疆 —— Engine.ModuleEvolution：2 级舱段效果出口（2026-12-14 v6 扩充）
//
// ★ 沿革：
//   2026-12-05 首版把三条加成做成「挂在已装实例上的三级改造」（已删）。
//   2026-12-12 改为 8 种 2 级舱段（研习 +15% / 速炼 ×0.95 / 富矿 +8%）。
//   2026-12-14 v6 扩充到 **28 型**；12-15 v7 全部改为真蓝图：
//     · 现有 8 型（原名保留）+ 新增 11 型（势力商店蓝图，共 19 型）
//     · 拓殖议会「II 型」9 型（蓝图 → 船坞制造；只有通用效果）
//
// ★ 2 级舱段的实例结构仍是 { id, type:<1 级类型>, tier:2, branch:<分支> }：
//   type 保持 1 级类型 —— 电网负载 / 配套组合 / installedTypeCount 全部按 m.type 判定。
//   配方键由 Ships.moduleKeyOf() 合成（"<type>2_<branch>"），不写进实例。
//
// ★ 效果分两层：
//   ① 专属效果（表里各 branch 的独特效果：study / speed / yield / double / lucky / fusion / repair / logistics / fire）
//   ② 通用效果（**全部 2 级都带**，按 baseType 聚合并只取一次；II 型只有这一层）：
//        · 生产 5 类：对应产线排队位 +2（queueCap）、耗时 ÷1.2（GENERIC_SPEED_MULT）
//        · habitat：演训经验 +20%；energy：发电输出 ×1.2
//        · dock：泊位双岗经验 ×1.2；command：全队战斗经验 ×1.2
//   只认 installed（库存里躺着不生效）。
//
// ★ 数值全部为提议值，改这里常量即可标定。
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

  // —— 专属效果常量 ——
  const STUDY_XP_BONUS = 0.15;             // 研习型：对应技能经验 +15%
  const SPEED_MULT = 0.95;                 // 速度型：对应产线耗时 ×0.95
  const YIELD_BONUS = 0.08;                // 富矿精炼环 / 丰产反应实验室：产出 +8%
  const SMELT_DOUBLE_BONUS = 0.08;         // 循环精炼环：精炼双倍产出几率 +8pp
  const BOOSTER_YIELD_BONUS = 0.08;        // 丰产反应实验室：增强剂瓶数 +8%
  const LUCKY_COMPONENT_DOUBLE_CHANCE = 0.03; // 鸿运总装船坞：组件每批 3% 概率 ×2
  const LUCKY_ENHANCE_JUMP_CHANCE = 0.03;  // 鸿运总装船坞：强化成功时 3% 概率 +2（跳 1 级）
  const DOCK_REPAIR_MULT = 0.85;           // 快修泊位：修复耗时 ×0.85
  const LOGISTICS_CAP_BONUS = 10;          // 物流泊位：补偿软顶 40% → 50%（+10pp）
  const WEAPON_DAMAGE_MULT = 1.10;         // 指挥塔海军型：武器伤害 +10%

  // —— 2 级通用效果常量 ——
  const GENERIC_QUEUE_BONUS = 2;           // 对应产线排队位 +2（不叠加）
  const GENERIC_SPEED_MULT = 1.2;          // 对应产线速度 +20% ⇒ 耗时 ÷1.2（不叠加）
  const ENERGY_GENERIC_MULT = 1.2;         // 能源舱通用：发电输出 ×1.2
  const HABITAT_GENERIC_XP_BONUS = 0.20;   // 演训舱通用：演训经验 +20%
  const DOCK_JOB_XP_MULT = 1.2;            // 舰队泊位通用：双岗经验 ×1.2
  const TEAM_COMBAT_XP_MULT = 1.2;         // 指挥塔通用：全队战斗经验 ×1.2

  const GENERIC_QUEUE_TYPES = { smelt: 1, manufacture: 1, equip: 1, booster: 1, invent: 1 };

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
  // 某条产线（baseType）是否装了任意 2 级舱段 → 通用效果生效（按产线聚合并只取一次）。
  function hasTier2Base(state, baseType) {
    if (!baseType) return false;
    return installedTier2(state).some(x => x.inst.type === baseType);
  }
  // 某条产线上是否装了指定分支的 2 级舱段（专属效果判据）。
  function hasTier2Branch(state, baseType, branch) {
    if (!baseType || !branch) return false;
    return installedTier2(state).some(x => x.inst.type === baseType && x.inst.branch === branch);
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

  // —— 专属效果出口 ——
  // 精炼加速 / 加产出：多座 2 级精炼环同时装上时只取一个（精炼队列只有一条）。
  function refineMultOf(state, branch) {
    const list = installedTier2(state).filter(x => x.inst.type === "smelt" && x.inst.branch === branch);
    if (!list.length) return 1;
    if (branch === "speed") return SPEED_MULT;
    if (branch === "yield") return 1 + YIELD_BONUS;
    return 1;
  }
  function refineSpeedMult(state) { return refineMultOf(state, "speed"); }
  function refineYieldMult(state) { return refineMultOf(state, "yield"); }
  function refineDoubleChance(state) { return hasTier2Branch(state, "smelt", "double") ? SMELT_DOUBLE_BONUS : 0; }

  // 产线耗时乘数（专属速度型 × 通用 ÷1.2，两者相乘；只对精炼/制造/装备/增强剂队列）。
  //   强化耗时走 queueDurationMultiplier("manufacture")，自动吃 manufacture 的专属 + 通用。
  function moduleSpeedMult(state, queueType) {
    if (!queueType || queueType === "invent") return 1;   // 科研/发明走 researchSpeedFactor / inventionSpeedFactor
    if (!GENERIC_QUEUE_TYPES[queueType]) return 1;
    let m = 1;
    if (hasTier2Branch(state, queueType, "speed")) m *= SPEED_MULT;
    if (hasTier2Base(state, queueType)) m *= (1 / GENERIC_SPEED_MULT);
    return m;
  }

  // 科研舱：科技研究耗时乘数（≤1，直接乘在 needMs 上）
  function researchSpeedFactor(state) {
    let m = 1;
    if (hasTier2Branch(state, "invent", "speed")) m *= SPEED_MULT;
    if (hasTier2Base(state, "invent")) m *= (1 / GENERIC_SPEED_MULT);
    return m;
  }
  // 科研舱：发明循环速度倍率（≥1，乘在 labSpeedMult 上）
  function inventionSpeedFactor(state) {
    let m = 1;
    if (hasTier2Branch(state, "invent", "speed")) m *= (1 / SPEED_MULT);
    if (hasTier2Base(state, "invent")) m *= GENERIC_SPEED_MULT;
    return m;
  }

  function boosterYieldMult(state) { return hasTier2Branch(state, "booster", "yield") ? (1 + BOOSTER_YIELD_BONUS) : 1; }
  function luckyComponentDoubleChance(state) { return hasTier2Branch(state, "manufacture", "lucky") ? LUCKY_COMPONENT_DOUBLE_CHANCE : 0; }
  function luckyEnhanceJumpChance(state) { return hasTier2Branch(state, "manufacture", "lucky") ? LUCKY_ENHANCE_JUMP_CHANCE : 0; }
  function dockRepairMult(state) { return hasTier2Branch(state, "dock", "repair") ? DOCK_REPAIR_MULT : 1; }
  function logisticsCompCapBonus(state) { return hasTier2Branch(state, "dock", "logistics") ? LOGISTICS_CAP_BONUS : 0; }
  function weaponDamageMult(state) { return hasTier2Branch(state, "command", "fire") ? WEAPON_DAMAGE_MULT : 1; }

  // —— 通用效果出口 ——
  function genericQueueBonus(state, baseType) {
    if (!GENERIC_QUEUE_TYPES[baseType]) return 0;
    return hasTier2Base(state, baseType) ? GENERIC_QUEUE_BONUS : 0;
  }
  function genericEnergyMult(state) { return hasTier2Base(state, "energy") ? ENERGY_GENERIC_MULT : 1; }
  function habitatXpMult(state) { return hasTier2Base(state, "habitat") ? (1 + HABITAT_GENERIC_XP_BONUS) : 1; }
  function dockJobXpMult(state) { return hasTier2Base(state, "dock") ? DOCK_JOB_XP_MULT : 1; }
  function teamCombatXpMult(state) { return hasTier2Base(state, "command") ? TEAM_COMBAT_XP_MULT : 1; }

  return {
    ensure, installedTier2, skillOfModule,
    xpMultOfMember, refineMultOf, refineSpeedMult, refineYieldMult, refineDoubleChance,
    moduleSpeedMult, researchSpeedFactor, inventionSpeedFactor,
    boosterYieldMult, luckyComponentDoubleChance, luckyEnhanceJumpChance,
    dockRepairMult, logisticsCompCapBonus, weaponDamageMult,
    hasTier2Base, hasTier2Branch,
    genericQueueBonus, genericEnergyMult, habitatXpMult, dockJobXpMult, teamCombatXpMult,
    STUDY_XP_BONUS, SPEED_MULT, YIELD_BONUS,
    GENERIC_QUEUE_BONUS, GENERIC_SPEED_MULT, SMELT_DOUBLE_BONUS, BOOSTER_YIELD_BONUS,
    LUCKY_COMPONENT_DOUBLE_CHANCE, LUCKY_ENHANCE_JUMP_CHANCE,
    ENERGY_GENERIC_MULT, HABITAT_GENERIC_XP_BONUS, DOCK_JOB_XP_MULT, TEAM_COMBAT_XP_MULT,
    DOCK_REPAIR_MULT, LOGISTICS_CAP_BONUS, WEAPON_DAMAGE_MULT,
  };
});
