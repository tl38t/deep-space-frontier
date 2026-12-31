// ================================================================
// 深空星疆 —— Engine.Settle：时间戳结算核心（§14）
// 单一入口 settle(state, now)。无 DOM 依赖、纯函数式（给定 state+now 可复现）。
// 处理：燃料回复 / 成员连续产出+经验 / 工业批次 / 势力刷新 / 活动事件触发。
// 离线 = 同一次调用（dt 可能很大，但全部 O(1) 或 O(批次数上限)）。
//
// 地基纪律（2026-10-14 固化，参考 Kittens Game 闭式 + EVE-IDLE 教训）：
//  1) 时间戳驱动：dt = (now - lastSeen)/1000，零 tick 累加器。
//  2) 在线离线同核：不分在线/离线，dt 大即离线 → 根治 parity bug。
//  3) dt 封顶：MAX_OFFLINE_SECONDS，超出截断（防数值爆炸 + 异常）。
//  4) rng 解耦：随机源种子只依赖 rngSeed + 语义盐 + 单调计数器，
//     与 now / 调用频率无关 → 同样 elapsed 在线离线随机序列一致。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Settle = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Settle = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Core = (typeof window !== "undefined" ? window.NSK.Core : null);
  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);
  // 工资 / 欠薪（2026-12-07）：产出乘区唯一出口，避免各引擎各写一份。
  function _Wage() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Wage : null; }

  // 弹药写回（2026-11-28，12-06 修正口径）：res.ammo_* 是**总量权威**，实例栈只是 T2 明细。
  //   · 扣减：res 一律按 used 扣；T2 明细按 ammoTier2（**数量**，from Combat.advance.ammoTier2）
  //     扣 T2 栈，剩余部分扣 T1 栈（T1 通常不在栈里 → applyDelta 无匹配即跳过，不影响 res）。
  //   · ⚠️ 12-06 修：末尾 syncMirror 曾无条件 `res = 栈合计`，把只存 res 的 T1 库存清零
  //     （用户实测：1200 发导弹进战斗立刻清空）。现 syncMirror 只上抬、不拉低，见 ammo-stacks.js。
  function writeAmmoUsage(state, ammoUsed, ammoTier2) {
    if (!state || !ammoUsed) return;
    const AS = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.AmmoStacks : null;
    const canStack = AS && Array.isArray(state.ammo);
    for (const k in ammoUsed) {
      let used = Math.max(0, Number(ammoUsed[k]) || 0);
      if (used <= 0) continue;
      if (canStack) {
        let ty = null;
        for (const t of AS.TYPES) if (AS.RES_OF[t] === k) { ty = t; break; }
        if (ty) {
          const t2 = Math.max(0, Math.min(used, Number(ammoTier2 && ammoTier2[k]) || 0));
          const t1 = used - t2;
          // onlyTier 精确分摊：t2 只扣 T2 栈、t1 只扣 T1 栈（不互相降级，保持账本口径）
          if (t2 > 0) AS.applyDelta(state, ty, t2, { onlyTier: "T2" });
          if (t1 > 0) AS.applyDelta(state, ty, t1, { onlyTier: "T1" });
          state.res[k] = Math.max(0, (Number(state.res[k]) || 0) - used);
          continue;
        }
      }
      state.res[k] = Math.max(0, (Number(state.res[k]) || 0) - used);
    }
    // ⚠️ 12-06：此处**不得**再调 syncMirror 写回 res —— res 就是权威，栈是 T2 明细。
    //   旧实现在这里 `res = 栈合计`，导致纯 T1 库存在每 tick 结算后被清零。
  }
  const Dispatch = (typeof window !== "undefined" ? window.NSK.Engine.Dispatch : null);
  const Production = (typeof window !== "undefined" ? window.NSK.Engine.Production : null);
  const Faction = (typeof window !== "undefined" ? window.NSK.Engine.Faction : null);
  const Narrative = (typeof window !== "undefined" ? window.NSK.Narrative : null);
  const Logistics = (typeof window !== "undefined" ? window.NSK.Engine.Logistics : null);
  const Npc = (typeof window !== "undefined" ? window.NSK.Engine.Npc : null);
  const Sites = (typeof window !== "undefined" ? window.NSK.Engine.Sites : null);

  // ---- 标定常量（§13 默认，待平衡） ----
  // 燃料无自动再生（2026-11-27 用户定案）：唯一来源 = 制造车间「燃料」分类制造（recipes.FUEL）。
  //   原 FUEL_REGEN=0.02/s 无上限累积已删除——它让燃料永远溢出，跃迁/战斗/考古的燃料成本失去约束。
  //   取消再生不死锁：采矿/采气本身不耗燃料，crude_fullerene×3 → 100 燃料（15s）自开局即通。
  // 燃料唯一写入口（2026-11-26）：浏览器走 Engine.Base.setFuel 同步镜像 res.fuel，
  // Node 探针无 Base 时保持同口径（无上限，仅钳非负），不依赖 base.fuelMax。
  function _setFuel(st, v) {
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    if (B && B.setFuel) return B.setFuel(st, v);
    if (!st || !st.base) return 0;
    const fuel = Math.max(0, Number(v) || 0);
    st.base.fuel = fuel;
    if (st.res) st.res.fuel = fuel;
    return fuel;
  }
  // ★ 2026-12-17 用户裁决：单人开船的「基准开采速度」逐值对齐 1 代 baseTime，丰度只作为独立乘区。
  //   旧式 y = BASE_MINE(0.5) × 丰度；新式 y = dt / COLLECT_SEC[key] × 丰度 × 其余乘区。
  //   矿 7 / 气 7 / 月矿 6 全部同源一张表（1 代 systems/production.js:2-8,950-956 与 data/archaeology.js 无关）。
  //   月矿丰度已按同口径放大 45 倍（starmap.js MOON_BASE 0.02→0.9），产出不变但算法与矿/气完全一致。
  const COLLECT_SEC = Object.freeze({
    fe_ore: 15, ni_ore: 30, bo_ore: 52.5, mx_ore: 90, no_ore: 135, zr_ore: 195, px_ore: 285,
    crude_fullerene: 22.5, he_gas: 45, stable_fullerene: 75, hy_gas: 112.5,
    high_purity_fullerene: 165, poly_gas: 240, ultra_pure_poly_gas: 337.5,
    ga_moon: 90, pt_moon: 90, hf_moon: 180, os_moon: 180, pm_moon: 315, rb_moon: 540
  });
  function collectSecOf(key) { return COLLECT_SEC[key] || COLLECT_SEC.fe_ore; }
  // ① 异地采集衰减（考古版）：远处遗址解析周期放大的下限。jobEfficiency 在远距可趋近 0，
  //   其倒数会发散，故用 max(FLOOR, je) 兜底；FLOOR=0.4 ⇒ 最远解析周期 ≤ 2.5×。
  // ★ 2026-12-07 10:53 用户裁决：考古基础周期按 1 代 30/60/120/180/300s **减半**。
  //   1 代 band I–V = 30/60/120/180/300s（js/data/archaeology.js:9-13 site.time）→ 15/30/60/90/150s。
  //   残骸天体 makeDerelict 带 band 字段（starmap.js:270），结算与 UI 都从它取。
  const ARCH_PERIOD_BY_BAND = { 1: 15, 2: 30, 3: 60, 4: 90, 5: 150 };
  const ARCH_FUEL_SHARE = { 1: 0.4, 2: 0.5, 3: 0.5, 4: 0.5, 5: 0.5 };
  const ARCH_HOP_FLOOR = 0.4;   // 异地物流效率下限（周期 ÷ 该值，最远解析周期 ≤ 2.5×）
  //   跃迁基础油耗 ×200（用户定）；只作用于扣费与显示，不改星图 edge.fuelCost（写进存档格式）。
  const WARP_FUEL_MULT = 200;
  // 经验速率（每技能 /秒，MVP 周五落地提案值，待标定）。train = 演训 dispatch，增长所选技能。
  // 2026-10-30 调慢：原值约 ×10 会导致 1 分钟内冲到 Lv5、半小时破 Lv10；
  //   现约 ÷10，使「试玩周期可见成长但不瞬满」——Lv5 约需 6~9 分钟专注（含专精 passion），Lv10 约需 17~25 分钟。
  //   曲线仍复用 EVE-IDLE 玩家升级曲线（xpForLevel 指数），无 NPC 等级、技能等级无硬上限。
  // 采集（采矿/采气）经验已改为按节点富裕度查表（见 MINING_XP_RATE / GAS_XP_RATE），
  // 考古经验改为按遗址档位查表（见 ARCH_XP_BY_BAND），均不再连续 ×dt；
  // 故此处移除 mining/gas/archaeology 三项，避免双源；其余 10 项仍用于批量经验白名单与训练。
  // ⚠️ 2026-11-08：本表**不是当前产率表** —— 战斗按齐射、工业按逐配方 xp、采集按富裕度查表。
  //    这里的值只作 grantBatchXp 的技能白名单 + 异形队列项兜底，改它不会改变正常经验速率。
  const XP_RATE = { refine: 0.9, manufacture: 0.7, research: 0.6, combatLaser: 0.8, combatTurret: 0.8, missile: 0.8, droneControl: 0.8, defense: 0.6, capacitor: 0.5, piloting: 0.7, train: 1.4 };

  // 采集经验对回 1 代（2026-11-03）：1 代每秒 = area.baseXP / area.baseTime（eff=1）。
  // 用户定调：baseTime 砍到 1/3 → 每秒 ×3，即下方数值已含 ×3。
  // 按节点富裕度（StarMap.nodeRich，安等→1~4）分档；v1 节点内 XP 不随成员技能缩放。
  const MINING_XP_RATE = { 1: 2.0,   2: 4.0,   3: 5.111, 4: 6.105 }; // 凡晶石/水硼砂/干焦岩/艾克诺岩 (baseXP/baseTime ×3)
  const GAS_XP_RATE    = { 1: 1.333, 2: 3.2,   3: 4.0,   4: 4.622 }; // 富勒烯/稳定富勒烯/高纯/超纯 (baseXP/baseTime ×3)

  // 考古经验对回 1 代（2026-11-04，用户纠正：1 代 systems/archaeology.js:696 是「每次成功解析周期发固定 site.xp」）。
  // 1 代 ARCHAEOLOGY_SITES 每档 3 遗址共用同一 site.xp：I=50 / II=150 / III=400 / IV=900 / V=2000。
  // 2 代残骸场 band(安等分档 1–5) 与 1 代遗址档位 I–V 1:1 对齐，故 xp 直接取 1 代真值；
  // 经验只在 Arch.cycle 成功时发放（与 1 代 if(success) 块一致），不再连续 ×dt。
  const ARCH_XP_BY_BAND = { 1: 50, 2: 150, 3: 400, 4: 900, 5: 2000 };
  function archXpForBand(band) { return ARCH_XP_BY_BAND[band] || ARCH_XP_BY_BAND[1]; }

  // 遗址解析周期（秒）：结算主循环与 UI 浮层共用同一公式，禁止在 UI 复制第二份（避免数值漂移）。
  // 乘区顺序与 1 代一致：基础周期(按 band 15/30/60/90/150s) × 装配缩短 × 科技 ÷ 增强剂 × 异地物流衰减。
  function archaeologyPeriod(state, m, nodeId, band, probe) {
    const Arch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Archaeology) || null;
    const cycRed = Arch ? Arch.cycleReduction(m, state) : 0;
    // 1 代原式：分析仪 0.50 + rig 无封顶，总封顶 0.95（cycleReduction 已封顶，此处不再压 0.50）
    const base = ARCH_PERIOD_BY_BAND[band] || ARCH_PERIOD_BY_BAND[1];
    let period = base * (1 - Math.min(0.95, cycRed));
    if (Arch && Arch.archResearchMult) period /= Arch.archResearchMult(state);
    const Booster = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Booster) || null;
    const bEff = (Booster && Booster.getEffectState) ? Booster.getEffectState(state) : null;
    if (bEff) period *= bEff.archaeologySpeedMultiplier;
    // 植入体解析速度乘区（1 代 archaeology.js:137 `cycle = ... / implantSpeed`，账号级）
    const ImpM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) || null;
    if (ImpM) { const sp = ImpM.bonuses(state).archaeology.speed; if (sp > 0) period /= sp; }
    if (Logistics) period /= Math.max(ARCH_HOP_FLOOR, Logistics.jobEfficiency(state, nodeId));
    period = period / (1 + Data.Ships.hullBonus(state,"arch")) / (1+(m.mods?.arch||0)+(m.mods?.work||0));
    // 军团精通·快速解析：考古速度 +3%/级 ⇒ 周期 ÷(1+3%×级)
    const Mg = _Mastery();
    if (Mg && Mg.exploreSpeedMult) period /= Mg.exploreSpeedMult(state);
    const active = probe === undefined ? Arch?.selectedProbeOf?.(state) : probe;
    return period * (1 - (active?.cycleReduction || 0));
  }

  // 战斗经验对回 1 代：按「齐射」发（1 代每齐射普通武器 +2 / defense +1，combat.js 真值）。
  //   1 代 1 齐射 = ROUND_SEC 秒；2 代锚点取 advance 的 r.fightSec（本次实际战斗秒数，O(1)，离线同在线），
  //   故每成员每武器技能经验 = VOLLEY_XP × (fightSec/ROUND_SEC) × 烈度(band)。不复用 ×dt 占位。
  //   之所以不用「按波」：高安等敌舰血量约为 band1 的 70 倍，按波会让高安等反而拿 ~25× 更少经验，
  //   与「烈度」目标（危险处更值钱）相反；按齐射(战斗秒)则天然让高安等经验更高。
  const COMBAT_VOLLEY_XP = 2;
  const COMBAT_DEF_XP = 1;
  // 电容管理经验系数（1 代 combat.js:1771 真值）：每齐射 volleyFuel × 0.3。
  const COMBAT_CAP_XP_RATIO = 0.3;
  // 安等烈度：高安等敌舰更硬（每波耗时↑→同时间清波数↓），故按 band 给额外烈度乘区补偿，
  // 使高安等剿匪经验回报高于低安等（提议值，待标定）。
  const COMBAT_INTENSITY_BY_BAND = { 1: 1.0, 2: 1.4, 3: 1.9, 4: 2.6, 5: 3.5 };
  function combatIntensity(band) { return COMBAT_INTENSITY_BY_BAND[band] || COMBAT_INTENSITY_BY_BAND[1]; }

  // ★ 战斗技能经验：普通据点与死亡空间**共用同一条循环**。
  //   1 代副本战斗走的就是同一段 combat tick 经验（combat.js:1771 电容 / :1808 武器 /
  //   :2018-2020 三围防御 / :2022 驾驶 / :2100 维修），不存在第二套；本作若给副本另起
  //   一条路，后果是「刷副本完全不涨战斗技能」，与 1 代相反。
  //   ledger 需要的字段：fightSec / combatants([{id,keys}]) / fuelPerVolley / damage。
  //   hitLayers[成员id] = 本段实际掉血层数（0–3），防御经验按层计份（三合一技能对回三代技能）。
  //   锚点取 fightSec（齐射数 = fightSec/ROUND_SEC），O(1)，与离线时长无关。
  function grantCombatSkillXp(state, ledger, memberById, band, hitLayers, adMult, xpMult, nodeId) {
    const Combat = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Combat : null;
    if (!Combat || !ledger || !(ledger.fightSec > 0) || !ledger.combatants) return;
    // ★ 2026-12-06：战斗技能经验记账（1 代 runLog.skillXp 口径 —— 在发经验处显式累加，
    //   不用「开局快照差」：快照差会混入演训/采矿/考古等本作成员级经验，对不上账）。
    //   startLv 取发经验前的等级，仅用于日志标「↑升级」；xp 用 grantBatchXp 的**实际写入量**
    //   （含激情/词条/增强剂乘区），与技能面板上的真实数字严格一致。
    //   账本挂在 state.battles[nodeId]，与战报同生命周期；快照/存档自动带上。
    const giveXp = (m, key, amount) => {
      if (!(amount > 0) || !m || !m.id || !nodeId) return;
      const before = (m.skills && m.skills[key]) || 0;
      const got = grantBatchXp(state, m, key, amount);
      if (!(got > 0)) return;
      // 普通据点路径的战报对象在本函数之后才建，这里按需建账，避免顺序依赖。
      if (!state.battles) state.battles = {};
      const b = state.battles[nodeId] || (state.battles[nodeId] = { waves: 0, credits: 0, rep: 0, lastTs: 0 });
      if (!b.skillXp) b.skillXp = {};
      let byKey = b.skillXp[m.id];
      if (!byKey) byKey = b.skillXp[m.id] = {};
      let e = byKey[key];
      if (!e) e = byKey[key] = { xp: 0, startLv: levelOf(before) };
      e.xp += got;
    };
    // ★ 12-04 精英难度：技能经验显式烈度 ×1.5（1 代 station.js:1779 eliteIntensityMult）。
    //   叠加 HP×1.5 带来的 volley 自然 ×1.5 ⇒ 总 ×2.25；电容经验因 fuelPerVolley 已含 ×1.5
    //   再叠此烈度，与 1 代同幅。默认 1（普通档/旧调用零影响）。
    const eliteXp = (xpMult && xpMult > 1) ? xpMult : 1;
    // 脑突触加速：只作用于**战斗技能经验**（1 代 production.js:916 同口径：
    // 仅 meta.source === "station-combat-command" 的经验吃增益，生产/考古/制造不吃）。
    const xpAd = (adMult && adMult > 1) ? adMult : 1;
    // 1 代主树补完·作战理论（2026-11-30）：combatExp 科研乘子（1 代 station.js:1769，
    //   只乘一次、不与精通/增强剂复利）。作用于四门战斗技能 + 电容管理。
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    const xpTech = Tech ? Tech.combatExpMult(state) : 1;
    // 2026-12-14 v6：指挥塔通用效果 —— 全队战斗经验 ×1.2（装了任意 2 级指挥塔即生效）
    const _MEc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
    const traits=globalThis.window?.NSK?.Engine?.State?.Traits, commander=traits?.commander(state);
    const xpME = ((_MEc && _MEc.teamCombatXpMult) ? _MEc.teamCombatXpMult(state) : 1)*(1+(commander?traits.commandStats(state).xp:0));
    const inten = combatIntensity(band);
    const volleys = ledger.fightSec / Combat.ROUND_SEC;   // 1 代 1 齐射 = ROUND_SEC 秒
    // 电容管理经验锚（1 代 combat.js:1771 `volleyFuel × 0.3`）：volleyFuel 已含电容折扣 capMult。
    const capLv = Combat.maxCapacitorLevel ? Combat.maxCapacitorLevel(state) : 0;
    const volleyFuel = (ledger.fuelPerVolley || 0) / (1 + capLv * 0.02);
    // ★ 12-06 修理经验：1 代 combat.js:2088-2102 每「真的修了一次」给 defense +1。
    //   连续化口径 = 实际修理秒数 ÷ ROUND_SEC（一层一算，同层多件维修器合并计一次，
    //   避免堆装备把经验刷成 N 倍；满血没修则 0）。
    //   两种账本形态都收：逐波/在线给 repSecBy（按层秒数），副本折叠给 repSec（三层合计秒数）。
    let repairSec = 0;
    if (ledger.repSecBy) {
      for (const k of ["shield", "armor", "structure"]) repairSec += Math.max(0, ledger.repSecBy[k] || 0);
    } else if (ledger.repSec > 0) {
      repairSec = ledger.repSec;
    }
    const repairRounds = repairSec / Combat.ROUND_SEC;
    // 每支实际作战的小队按战斗时长计一次，各项获得单项武器基础经验的 10%。
    if(commander && ledger.combatants.length) for(const key of traits.combatKeys)
      giveXp(commander,key,COMBAT_VOLLEY_XP*.1*volleys*inten*xpAd*xpTech*eliteXp*xpME);
    for (const c of ledger.combatants) {
      const m = memberById[c.id];
      if (!m || m.destroyed) continue;
      for (const key of c.keys) giveXp(m, key, COMBAT_VOLLEY_XP * volleys * inten * xpAd * xpTech * eliteXp * xpME);
      // 受创才发的两项（1 代同源：受创事件触发）
      if (ledger.damage > 0) {
        const nl = hitLayers ? (hitLayers[m.id] || 0) : 1;
        if (nl > 0) giveXp(m, "defense", COMBAT_DEF_XP * volleys * inten * nl * xpAd * xpTech * eliteXp * xpME);
        giveXp(m, "piloting", COMBAT_DEF_XP * volleys * inten * xpAd * xpTech * eliteXp * xpME);
      }
      // ★ 12-06 修理经验（1 代 combat.js:2098）：修过才发，与上面「受创」项可叠加
      //   （1 代也是双计：掉层涨三防技能、修理动作涨 defense）。
      //   口径沿用本函数既有的「聚合量 → 全员」惯例（电容管理经验同样按全队 volleyFuel 发全员）；
      //   1 代 defense 是账号级单技能，没有「谁的维修器」这一层，故不按成员拆。
      if (repairRounds > 0) giveXp(m, "defense", COMBAT_DEF_XP * repairRounds * inten * xpAd * xpTech * eliteXp * xpME);
      giveXp(m, "capacitor", volleyFuel * volleys * COMBAT_CAP_XP_RATIO * inten * xpAd * xpTech * eliteXp * xpME);
    }
  }
  function miningXpRate(node, isGas) {
    const rich = node ? (node.richness != null ? node.richness : (node.tier != null ? node.tier : 1)) : 1;
    const tbl = isGas ? GAS_XP_RATE : MINING_XP_RATE;
    return tbl[rich] || tbl[1];
  }
  // 复用 EVE-IDLE 玩家曲线：xpForLevel(lv)=floor(100*1.1^(lv-1))，技能等级无上限（无 NPC 等级）。
  const LV_THRESHOLD = 100;      // （保留兼容常量；等级改用 levelOf 闭式）
  // 2026-12-01 用户拍板：连续 1 小时同一行动才判一次，命中率 3%（≈0.72 次/天/人）。
  // 旧值 25s 且必出（144 次/小时/人），会把待决队列（上限 5）瞬间刷爆。
  // a.eventRoll 在 Dispatch.assign 每次派遣时归零 → 换行动自动重新计时，天然满足「连续」。
  const EVENT_INTERVAL = 3600;    // 每成员同一行动事件 roll 间隔（秒）
  const EVENT_HIT_CHANCE = 0.03;  // 每次判定命中率
  // 驻舱成员（精炼/制造/发明）的事件池映射（12-03）：
  // 精炼、制造、发明不是派遣，做这些的人 assignment.type === "station"，真正的模块类型在 slotType。
  // 事件池按 activity 取，若不映射就永远查 pick("station") —— 该池恒空，导致 events.js 里
  // refine/manufacture/invent 共 9 条事件从写下那天起从未触发过（实测 pick("station") → null）。
  // 只做「取池名」这一层翻译，不动 assignment.type / 存档 / UI；energy/command/habitat/dock 不接队列，不出事件。
  // ⚠️ 池名 ≠ 技能键（base.js QUEUE_SKILL 里 invent 对应技能是 "research"、增强剂 booster 也走 research），
  //    但事件池名是 refine / manufacture / invent，不能直接复用 QUEUE_SKILL。
  const STATION_EVENT_POOL = {
    smelt: "refine",                                  // 精炼环
    manufacture: "manufacture", equip: "manufacture", // 总装船坞 / 制造车间（equip 复用制造池）
    invent: "invent", booster: "invent",              // 科研舱 / 反应实验室（booster 复用发明池）
  };
  const MAX_EVENTS_PER_SETTLE = 4;       // legacy：旧「按每次结算限流」常量，1B 起不再用于限流
  const MAX_EVENTS_PER_MEMBER_PER_DAY = 1; // 1B：逐成员日上限，在线/离线同源（提议值待标定）
  const MAX_PENDING_EVENTS = 5;   // 待决事件（含选项/链式）上限：满了不再入队，防刷屏
  // 12-22 用户定案：离线封顶由 24h 改 12h（超出不补，防数值爆炸 + 异常）。
  const MAX_OFFLINE_SECONDS = 12 * 3600;

  // 精通点惰性取用（mastery.js 可能晚于本文件注册）
  function _Mastery() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null; }
  function gameNow(state, wallNow) {
    const GT = globalThis.window?.NSK?.Engine?.GameTime;
    return GT && GT.now ? GT.now(state, wallNow) : (Number.isFinite(wallNow) ? wallNow : Date.now());
  }

  // 事件内随机派系：入队时抽一次并固化，之后面板/报表/声望奖励共用同一派系。
  function eventFactionCtx() {
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const FL = (D && D.Factions && D.Factions.FACTIONS) ? D.Factions.FACTIONS : [];
    if (!FL.length) return { factionId: null, factionName: null };
    const f = FL[Math.floor(Math.random() * FL.length) % FL.length];
    return { factionId: f.id, factionName: f.name };
  }

  // 待决事件入队（有 options / chain 的事件不自动结算，等玩家在日报页决策）
  // ctx（可选）：链式后续透传上一条事件已固化的派系，避免同一任务链换派系。
  function enqueuePending(state, ev, memberId, now, ctx) {
    if (!ev) return false;
    if (!Array.isArray(state.pendingEvents)) state.pendingEvents = [];
    if (state.pendingEvents.length >= MAX_PENDING_EVENTS) return false;
    for (const p of state.pendingEvents) if (p.eventId === ev.id && p.memberId === (memberId || null)) return false;
    const fc = (ctx && ctx.factionName) ? { factionId: ctx.factionId, factionName: ctx.factionName } : eventFactionCtx();
    state.pendingEvents.push({
      uid: "pe_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e6).toString(36),
      eventId: ev.id,
      memberId: memberId || null,
      queuedAt: now || gameNow(state),
      factionId: fc.factionId,
      factionName: fc.factionName,
    });
    return true;
  }

  // ---- NPC 采矿事件辅助（2026-12-01）----
  // 预约链：{uid,eventId,memberId,dueAt} 到期转入 pendingEvents。惰性扫描 O(n)，无定时器。
  function processScheduledEvents(state, now) {
    if (!state || !Array.isArray(state.scheduledEvents) || !state.scheduledEvents.length) return 0;
    const due = state.scheduledEvents.filter(x => x && x.dueAt != null && x.dueAt <= now);
    if (!due.length) return 0;
    // 1B-D2：到期项先尝试入队，失败时**保留预约**（队列满则下次结算重试）。
    // 只有「已重复存在」才丢弃——留着也永远塞不进去。
    const dueSet = new Set(due);
    const retry = [];
    let n = 0;
    for (const s of due) {
      const ev = Narrative && Narrative.findById ? Narrative.findById(s.eventId) : null;
      if (!ev) continue;
      const dup = (state.pendingEvents || []).some(p => p && p.eventId === ev.id && p.memberId === (s.memberId || null));
      if (dup) continue;
      if (enqueuePending(state, ev, s.memberId, now, s)) n++;
      else retry.push(s);
    }
    state.scheduledEvents = state.scheduledEvents.filter(x => x && !dueSet.has(x) || retry.indexOf(x) >= 0);
    if (n) pushReport(state, "事件后续", ["此前埋下的线索有了下文，前往「日报」页处理。"]);
    return n;
  }
  function scheduleEvent(state, eventId, memberId, delaySec, ctx) {
    if (!state || !eventId) return false;
    if (!Array.isArray(state.scheduledEvents)) state.scheduledEvents = [];
    state.scheduledEvents.push({
      uid: "se_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e6).toString(36),
      eventId: eventId, memberId: memberId || null,
      dueAt: gameNow(state) + Math.max(1, Number(delaySec) || 3600) * 1000,
      factionId: ctx && ctx.factionId,
      factionName: ctx && ctx.factionName,
    });
    return true;
  }
  // 临时减益乘区：同 kind 多条连乘，clamp 0..1，惰性判活（与 chips 的 endAt 同口径）。
  function debuffMultOf(state, m, kind, nowMs) {
    if (!state || !m || !Array.isArray(state.debuffs) || !state.debuffs.length) return 1;
    const now = nowMs == null ? Date.now() : nowMs;
    let mult = 1;
    for (const d of state.debuffs) {
      if (!d || d.kind !== kind || d.memberId !== m.id || !(d.until > now)) continue;
      mult *= (typeof d.mult === "number" ? d.mult : 1);
    }
    return Math.max(0, Math.min(1, mult));
  }
  function addDebuff(state, m, kind, mult, durationSec) {
    if (!state || !m) return false;
    if (!Array.isArray(state.debuffs)) state.debuffs = [];
    const now = gameNow(state);
    // from（12-03）：精炼停摆要按时间窗扣掉「已流逝但没产出」的那段（production.js smeltLostSec）。
    // 只有 until 无法反推窗口起点，老档缺 from 时按 until-durationSec 兜底。
    state.debuffs.push({ kind: kind, memberId: m.id, mult: mult, from: now, until: now + Math.max(1, Number(durationSec) || 1800) * 1000 });
    return true;
  }
  // 事件奖励「N 分钟开采量」：用最近一次 settle 记下的该成员每秒产量，避免重复推导 abundance/装配。
  function grantMiningYield(state, m, minutes) {
    if (!state || !m || !(minutes > 0)) return 0;
    const ore = m.lastMineOre || "fe_ore";
    const amt = (Number(m.lastMineRate) || 0) * minutes * 60;
    if (!(amt > 0)) return 0;
    if (!state.res) state.res = {};
    state.res[ore] = (state.res[ore] || 0) + amt;
    return amt;
  }
  // 采矿效率（1 代口径：技能 × 装配 × 舰船 × 增强剂 × 植入体 × 科研 × 广告倍率）。
  // 与 settle 主循环共用同一套乘区；adMult 由调用方传入（主循环里是当 tick 的广告倍率）。
  function miningEfficiencyOf(state, m, isGas, adMult) {
    if (!m) return 0;
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const fitB = (E && E.Archaeology && E.Archaeology.fittedBonuses) ? E.Archaeology.fittedBonuses(m, state) : null;
    let fitEff = 1;
    if (fitB) fitEff = isGas
      ? 1 + (fitB.gasEfficiency || 0) + (fitB.gasLaserEfficiency || 0)
      : 1 + (fitB.miningEfficiency || 0) + (fitB.miningLaserEfficiency || 0);
    let shipEff = 1;
    const ship = (Data && Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(m.shipId) : null;
    if (ship && ship.bonuses) {
      shipEff = 1 + (isGas ? (ship.bonuses.gasLaserEfficiency || 0) : (ship.bonuses.miningLaserEfficiency || 0));
      if (E && E.Tech && E.Tech.industrialShipEfficiencyMult) {
        shipEff *= E.Tech.industrialShipEfficiencyMult(state, ship.industrialClass, isGas ? "gas" : "mining");
      }
    }
    const bEff = (E && E.Booster && E.Booster.getEffectState) ? E.Booster.getEffectState(state) : null;
    const bSpeed = bEff ? (isGas ? bEff.gasSpeedMultiplier : bEff.miningSpeedMultiplier) : 1;
    const bDouble = bEff ? (isGas ? bEff.doubleGasChance : bEff.doubleMineralChance) : 0;
    const impCollect = (E && E.Implants && E.Implants.collectMult) ? E.Implants.collectMult(state, isGas ? "gas" : "mining") : 1;
    const impDouble = (E && E.Implants && E.Implants.doubleChanceOf) ? E.Implants.doubleChanceOf(state, isGas ? "gas" : "mining") : 0;
    const techMining = (E && E.Tech && E.Tech.allMiningMult) ? E.Tech.allMiningMult(state) : 1;
    // ★ 2026-12-04 星系采矿光环（与主循环同源，保证 UI 预览与实收一致）；未派遣 → 无光环。
    const auraB = (Data && Data.Ships && Data.Ships.starMiningAuraOf && m.assignment)
      ? Data.Ships.starMiningAuraOf(state, m.assignment.nodeId, isGas ? "gas" : "mining") : null;
    const auraMult = 1 + ((auraB && auraB.bonus) || 0);
    return skillBonusOf(state, m, isGas ? "gas" : "mining") * fitEff * shipEff * bSpeed
      * (1 + bDouble + impDouble) * impCollect * techMining * auraMult * (adMult == null ? 1 : adMult);
  }

  // 复用 EVE-IDLE 玩家升级曲线；技能等级无上限（无 NPC 等级）。
  // 累计到等级 L 所需 xp ≈ 1000*(1.1^(L-1) - 1)，闭式反解 → O(1)，不踩 §14.5 红线。
  function xpForLevel(lv) { return Math.floor(100 * Math.pow(1.1, lv - 1)); }
  function levelOf(xp) {
    const x = xp || 0;
    if (x <= 0) return 1;                  // 玩家技能起始 Lv1（无 NPC 等级）
    return 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }
  function skillBonus(skills, key) { return 1 + levelOf(skills[key]) * 0.02; }

  // ---- 技能取级统一口（2026-11-29，潜能芯片）----
  // 1 代技能是**账号级**（state.skills[key].lvl），潜能芯片「+5 级 / 10 分钟」直接改那一份；
  // 本作技能挂在成员身上，用户拍板「芯片 = 全团生效」，因此所有**效果类**读级必须走
  // skillLvOf(state, m, key) = 成员自身等级 + 全团芯片临时等级。
  // ⚠️ 新代码禁止再写 levelOf(m.skills[key]) 取效果等级 —— 否则芯片会「界面 +5、引擎不加」。
  function skillBuffLv(state, key, nowMs) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const C = E && E.Chips;
    return (C && C.buffLevelsOf) ? C.buffLevelsOf(state, key, nowMs) : 0;
  }
  // nowMs 可选：tick 管线一律不传（走真实时间）；探针/预览可注入以验证到期行为。
  function skillLvOf(state, m, key, nowMs) {
    const xp = (m && m.skills && typeof m.skills[key] === "number") ? m.skills[key] : 0;
    return levelOf(xp) + skillBuffLv(state, key, nowMs);
  }
  function skillBonusOf(state, m, key, nowMs) { return 1 + skillLvOf(state, m, key, nowMs) * 0.02; }
  // 防御技能的三围容量加成（2026-11-27 定案 A：从「减伤」改为「三围容量」）。
  // 1 代真值：shieldOperation/armorReinforcement/hullEngineering 各 lv×0.03 作用于对应一层
  //   （selectors.js:2532 / 2544 / 2555）；本作三合一为单个 defense 键，故同一系数作用三层。
  // ⚠️ 系数 0.02 是**提议值待标定**：1 代单技能真值 0.03，但本作一个技能吃三层收益，
  //    取 0.02 是「每层略弱于 1 代、但不用分练三个技能」的折中；调平衡只改这一个常量。
  const DEFENSE_CAP_PER_LEVEL = 0.02;
  function defenseCapBonus(m, state) {
    if (!m || !m.skills) return 0;
    // state 可选：老调用方（无 state）退化为「只算成员自身等级」，行为与旧版逐值一致。
    const lv = state ? skillLvOf(state, m, "defense") : levelOf(m.skills.defense || 0);
    // 2026-11-30 口径校正：1 代技能组（priority 20）与科研组（priority 60）是
    //   **独立乘区连乘**（selectors.js:2532/2544/2555 + 2468-2470），tierHp 不等于技能容量。
    //   全部科研加成（tierHp + 分科 + tactical）统一走 Tech.researchHpMult(state, layer)，
    //   在 ships.js maxHpOf 按层乘；这里只保留防御技能本身的 lv×0.02。
    return lv * DEFENSE_CAP_PER_LEVEL;
  }
  // ⚠️ 已删 combatBonus()（三技能 skillBonus 的算术平均）：无调用方，且与 1 代不符。
  //    1 代是每门武器按自己的 skillKey 取技能（命中 +lv×4、伤害 ×(1+lv×0.02)），
  //    见 engine/combat.js scanFit / SKILL_OF_WEAPON。这里保留注释，防有人再把它加回来。

  // 战斗产出规范（2026-12-04 对齐 1 代逐杀口径）：
  //   星币     = Σ(击毁的每艘敌舰 iskDrop) × 悬赏倍率 × Σ成员赏金倍率 × 战利品协议 × 精英难度
  //   战术材料 = 逐杀整数掉落（普通 70%×1 / 精英 2~3 / 首领 6~10，同乘精英难度）
  //   ⇒ 二者都由 Combat.advance 按 acc.kills 一次算好放在 r.credits / r.drops 里，本文件只入账。
  // 战斗技能不进掉落，而进武器伤害（波变短 → 单位时间击杀变多），不重复乘。
  // ⚠️ 已删除：`eff`（小队战力/海盗战力）与 `underCL`（等级不足 ×0.5）两个乘区——
  //    1 代没有「战力」概念，也没有把等级门槛做成软惩罚（它是硬解锁条件）。
  //    这两个量从未参与结算，只在 UI 上承诺过效果，属自创残留。
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  // RimWorld 式经验倍率：major ×1.5 / minor ×1.0 / none ×0.35（只影响成长速度）
  // 再叠成员词条 learnMult（全局学习速度，O(1) 预聚合于 member.mods）
  function passionMult(m, key) {
    const p = m && m.passion && m.passion[key];
    const base = p === "major" ? 1.5 : p === "minor" ? 1.0 : 0.35;
    return base * ((m && m.mods && m.mods.learnMult) || 1);
  }
  // 词条技能经验倍率（O(1) 查预聚合 mods）；再叠人生目的全局乘区 goalXp（⑤）；
  // 末接增强剂神经训练催化器乘区（Engine.Booster.skillXpMultiplierFor，按本作技能键读取，combat 桶已广播到战斗子键）。
  function xpMultOf(state, m, key, training) {
    const base = (m && m.mods && m.mods.xpMult && m.mods.xpMult[key]) || 1;
    const goal = (m && m.mods && m.mods.goalXp) || 1;
    const Bm = (state && window.NSK && window.NSK.Engine && window.NSK.Engine.Booster) ? window.NSK.Engine.Booster : null;
    const bXp = Bm ? Bm.skillXpMultiplierFor(state, key) : 1;
    // 1 代 production.js:885-893：神经训练 rig 的 skillXpBonus 只作用于「该舰当前被指派的工作」。
    // xpMultOf 的调用点正是各工作分支的技能发放处，故在此乘一层天然满足 job 作用域。
    const ArchM = (window.NSK && window.NSK.Engine && window.NSK.Engine.Archaeology) ? window.NSK.Engine.Archaeology : null;
    const fit = (ArchM && ArchM.fittedBonuses && m) ? ArchM.fittedBonuses(m, state) : null;
    const rigXp = fit ? (1 + Math.max(0, fit.skillXpBonus || 0)) : 1;
    // 军团管理：经验集中同一入口（training 仅演训/演训舱为真，集中演训只在 true 时生效）
    const Mg = _Mastery();
    const mgXp = (Mg && Mg.xpMult) ? Mg.xpMult(state, key, !!training) : 1;
    const AdFree = window.NSK && window.NSK.Engine && window.NSK.Engine.AdFree;
    const premiumXp = AdFree && AdFree.perkMultiplier ? AdFree.perkMultiplier(state, "npcXp") : 1;
    return base * goal * bXp * rigXp * mgXp * premiumXp;
  }

  // ============================================================
  // 志向门槛分段（2026-12-15 修复，离线跨门槛 parity）
  //   单次大 dt 结算若整段使用旧 goalXp，会让「门槛之后」的产出仍按旧倍率算；
  //   分成两次结算（或在线逐 tick）时门槛完成后会换新倍率。故按「当前连续推进的统计/技能
  //   何时首次触达未完成目标门槛」求下一个切片点，切片内用当前倍率，切片尾 refreshGoals
  //   刷新 goalXp，后续切片自然拿到新倍率。只求下一门槛、不遍历全部进度，保持 O(1) 量级。
  // ============================================================
  const TIME_STAT_SPEC = {
    work_hours: { stat: "workSec" },
    work_00_hours: { stat: "workByStratum", idx: 4 },
    mine_lowsec_hours: { stat: "mineByStratum", idx: 3 },
    mine_00_hours: { stat: "mineByStratum", idx: 4 },
    industry_hours: { stat: "industrySec" },
    train_hours: { stat: "trainSec" },
    logistics_hours: { stat: "logisticsSec" },
    cmd_combat_hours: { stat: "cmdCombatSec" },
  };
  function _skillXpAtLevel(lv) {
    if (lv <= 1) return 0;
    return Math.ceil(1000 * (Math.pow(1.1, lv - 1) - 1));
  }
  function _continuousSkillProgress(state, m, node, a) {
    if (!m || !a) return null;
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const BaseM = E && E.Base;
    const ME = E && E.ModuleEvolution;
    if (a.type === "train") {
      const sk = (a.trainSkill && m.skills && m.skills[a.trainSkill] !== undefined) ? a.trainSkill : "combatLaser";
      const rate = XP_RATE.train * passionMult(m, sk) * xpMultOf(state, m, sk, true);
      return rate > 0 ? { key: sk, rate: rate } : null;
    }
    if (a.type === "logistics") {
      const sk = "piloting";
      const rate = XP_RATE.piloting * passionMult(m, sk) * xpMultOf(state, m, sk);
      return rate > 0 ? { key: sk, rate: rate } : null;
    }
    if (a.type === "mine" && node) {
      const body = (Dispatch && Dispatch.bodyById) ? Dispatch.bodyById(state.starMap, a.nodeId, a.bodyId) : null;
      const ab = (body && body.abundance) ? body.abundance : (node.abundance || {});
      const ore = (a.oreId && ab[a.oreId] > 0) ? a.oreId : (Object.keys(ab).sort((x, y) => ab[y] - ab[x])[0] || Object.keys(ab)[0]);
      if (!ore) return null;
      const isGas = !!(Data && Data.Resources && Data.Resources.GAS && Data.Resources.GAS[ore]);
      const key = isGas ? "gas" : "mining";
      const rate = miningXpRate(node, isGas) * passionMult(m, key) * xpMultOf(state, m, key);
      return rate > 0 ? { key: key, rate: rate } : null;
    }
    if (a.type === "station") {
      if (a.slotType === "dock") {
        const sk = (a.duty === "logistics") ? "piloting" : "manufacture";
        const meDockXp = (ME && ME.dockJobXpMult) ? ME.dockJobXpMult(state) : 1;
        const rate = XP_RATE[sk] * passionMult(m, sk) * xpMultOf(state, m, sk) * meDockXp;
        return rate > 0 ? { key: sk, rate: rate } : null;
      }
      if (a.slotType === "habitat" && a.trainSkill && a.trainSkill !== "train" && m.skills && m.skills[a.trainSkill] !== undefined) {
        const sk = a.trainSkill;
        const comboXp = (BaseM && BaseM.comboXpMult) ? BaseM.comboXpMult(state) : 1;
        const meXp = (ME && ME.xpMultOfMember) ? ME.xpMultOfMember(state, m, sk) : 1;
        const meHabXp = (ME && ME.habitatXpMult) ? ME.habitatXpMult(state) : 1;
        const boost = (BaseM && BaseM.boost) ? BaseM.boost(state, "habitat", a.slotId) : 1;
        const rate = XP_RATE.train * passionMult(m, sk) * xpMultOf(state, m, sk, true) * comboXp * meXp * meHabXp
          * (1 + (m.mods?.train || 0) + (m.mods?.work || 0)) * (boost || 1);
        return rate > 0 ? { key: sk, rate: rate } : null;
      }
    }
    return null;
  }
  function nextGoalCut(state, m, node, pdt, nowEnd) {
    if (!(pdt > 0) || !m) return pdt;
    const N = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Npc : Npc;
    if (!N || !N.goalSatisfied || !N.GOAL_BY_ID) return pdt;
    const goals = (Array.isArray(m.goals) ? m.goals : []).filter(g => g && !g.done);
    if (!goals.length) return pdt;
    // 基线已满足的目标（由本 tick 前序系统完成）不制造 0 时长切片，留待切片尾 refreshGoals 结算
    const pending = [];
    for (const g of goals) {
      let sat = false;
      try { sat = !!N.goalSatisfied(m, g); } catch (e) { sat = false; }
      if (!sat) pending.push(g);
    }
    if (!pending.length) return pdt;
    let cut = pdt;
    const stats = m.goalStats || {};
    let wp = null;
    try { if (N.workProfile) wp = N.workProfile(state, m, node, nowEnd); } catch (e) { wp = null; }
    if (wp && wp.worked) {
      const kind = wp.kind;
      const stratum = Number(wp.stratum) || 0;
      const increments = (spec) => {
        if (spec.stat === "workSec") return true;
        if (spec.stat === "workByStratum") return stratum >= 1 && stratum <= 4;
        if (spec.stat === "mineByStratum") return kind === "mine" && stratum >= 1 && stratum <= 4;
        if (spec.stat === "trainSec") return kind === "train";
        if (spec.stat === "logisticsSec") return kind === "logistics";
        if (spec.stat === "industrySec") return kind === "industry";
        if (spec.stat === "cmdCombatSec") return kind === "command";
        return false;
      };
      for (const g of pending) {
        const def = N.GOAL_BY_ID[g.id];
        if (!def) continue;
        const spec = TIME_STAT_SPEC[def.behavior];
        if (!spec || !increments(spec)) continue;
        const cur = (spec.stat === "workByStratum" || spec.stat === "mineByStratum")
          ? Number(stats[spec.stat] && stats[spec.stat][spec.idx]) || 0
          : Number(stats[spec.stat]) || 0;
        const need = (Number(def.target) || 0) - cur;
        if (need > 0) {
          const eta = Math.max(1e-6, need);      // 统计按 1 秒/秒 推进
          if (eta < cut) cut = eta;
        }
      }
    }
    // 连续技能经验（演训 / 泊位双岗 / 演训舱 / 采矿）：找到下一档技能等级门槛是否会让目标达成
    let sp = null;
    try { sp = _continuousSkillProgress(state, m, node, m.assignment); } catch (e) { sp = null; }
    if (sp && sp.rate > 0 && m.skills) {
      const key = sp.key;
      const oldXp = Number(m.skills[key]) || 0;
      const curLv = levelOf(oldXp);
      try {
        for (let lv = curLv + 1; lv <= 80; lv++) {
          const needXp = _skillXpAtLevel(lv);
          if (!(needXp > oldXp)) continue;
          const eta = Math.max(1e-6, (needXp - oldXp) / sp.rate);
          if (eta >= cut) break;
          m.skills[key] = needXp + 1e-6;
          let hit = false;
          for (const g of pending) {
            try { if (N.goalSatisfied(m, g)) { hit = true; break; } } catch (e) { /* 忽略单项判定异常 */ }
          }
          if (hit) { cut = eta; break; }
        }
      } finally {
        m.skills[key] = oldXp;
      }
    }
    if (!(cut > 0)) return pdt;
    return cut > pdt ? pdt : cut;
  }

  // rng 解耦：种子只依赖存档 rngSeed + 语义盐 + 单调计数器，与 now/调用频率无关 → 在线离线 parity。
  // （旧实现用 rngSeed^now 且多语义源共用一个 rng 实例，导致在线/离线随机序列分歧、事件触发不一致）
  function deriveRng(state, salt, counter) {
    let s = (state.rngSeed ^ Math.imul(salt >>> 0, 0x9E3779B1)) >>> 0;
    s = (s ^ Math.imul(counter >>> 0, 0x85EBCA77)) >>> 0;
    return Core.makeRng(s);
  }

  function pushReport(state, title, lines) {
    state.reports.unshift({ ts: Date.now(), title: title, lines: lines });
    if (state.reports.length > 30) state.reports.length = 30;
  }

  // 移动舰基（消耗燃料，跃迁）
  const GATE_FUEL = 3000;
  const GATE_IDS = Object.freeze(["node_0", "node_33", "node_43"]);
  function isGate(n) {
    const i = n ? GATE_IDS.indexOf(n.id) : -1;
    return i >= 0 && n.region === "region_" + i && n.trialOpen !== false;
  }
  function warpCost(state, edge, viaGate) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const T = E ? E.Tech : null;
    const fuelMult = (T && T.fuelMult) ? T.fuelMult(state) : 1;
    // 维修整备岗的制造等级降跃迁油耗（2026-12-07）；校验与扣减共用 need 一个值。
    // 战斗 / 考古 / 死亡空间燃油不接这里：已归电容管理，避免双源。
    const R = E ? E.Repair : null;
    const save = (R && R.fuelSaveOf) ? R.fuelSaveOf(state) : 0;
    return  viaGate ? GATE_FUEL : edge.fuelCost * (1-Data.Ships.hullBonus(state,"warp")) * WARP_FUEL_MULT * fuelMult * (1 - save);
  }

  const HOP_MS = 5000;
  // 按跳数分层，同层到达同一节点只保留油耗最低的路径。
  function planRoute(state, target) {
    const map = state.starMap, origin = state.base.nodeId;
    const open = new Set(map.nodes.filter(n => n.discovered && n.trialOpen !== false).map(n => n.id));
    if (origin === target || !open.has(target)) return null;
    const adj = Data.StarMap.adjacency(map);
    const gates = map.nodes.filter(isGate).map(n => n.id);
    const unit = warpCost(state, {fuelCost:1}, false);
    let layer = new Map([[origin, {steps:[], fuel:0}]]);
    const seen = new Set([origin]);
    while (layer.size) {
      const next = new Map();
      for (const [from, route] of layer) {
        function visit(to, gate, cost) {
          if (seen.has(to) || !open.has(to)) return;
          const fuel = route.fuel + cost;
          if (next.has(to) && next.get(to).fuel <= fuel) return;
          next.set(to, {steps:route.steps.concat({from, to, gate}), fuel});
        }
        for (const e of adj[from] || []) visit(e.to, false, e.fuelCost * unit);
        if (gates.includes(from)) for (const to of gates) visit(to, true, GATE_FUEL);
      }
      if (next.has(target)) return next.get(target);
      for (const id of next.keys()) seen.add(id);
      layer = next;
    }
    return null;
  }

  function startRoute(state, target, now = Date.now()) {
    const route = planRoute(state, target);
    if (!route) return {ok:false, err:"没有已探索且可通行的航线"};
    state.base.navigation = {steps:route.steps, index:0, nextAt:now + HOP_MS};
    state._dirty = true;
    return {ok:true};
  }

  function stopRoute(state, notice) {
    delete state.base.navigation;
    if (notice) state.base.navNotice = notice;
    state._dirty = true;
  }

  function advanceRoute(state, now) {
    const nav = state.base.navigation;
    if (!nav) return;
    if (!Array.isArray(nav.steps) || !Number.isFinite(nav.nextAt) || nav.steps.length > state.starMap.nodes.length)
      return stopRoute(state, "航线失效，请重新导航");
    while (nav.nextAt <= now) {
      const step = nav.steps[nav.index];
      const node = step && Data.StarMap.nodeById(state.starMap, step.to);
      if (!node?.discovered || step.from !== state.base.nodeId)
        return stopRoute(state, "航线已变化，导航停止");
      const result = moveBase(state, step.to, step.gate, true);
      if (!result.ok) return stopRoute(state, "导航停止 · " + result.err);
      state._dirty = true;
      if (++nav.index >= nav.steps.length) return stopRoute(state, "母舰已抵达「" + node.name + "」");
      nav.nextAt += HOP_MS;
    }
  }

  function moveBase(state, toNodeId, viaGate = false, automatic = false) {
    if (toNodeId === state.base.nodeId) return { ok: false, err: "已在目标节点" };
    const adj = Data.StarMap.adjacency(state.starMap);
    const edge = (adj[state.base.nodeId] || []).find(e => e.to === toNodeId);
    if (!viaGate && !edge) return { ok: false, err: "无直达航线" };
    const node = Data.StarMap.nodeById(state.starMap, toNodeId);
    if (viaGate && (!isGate(Data.StarMap.nodeById(state.starMap, state.base.nodeId)) || !isGate(node)))
      return { ok: false, err: "请从高安星门前往另一座高安星门" };
    if (node && node.trialOpen === false) {
      const region = (state.starMap.regions || []).find(r => r && r.id === node.region);
      return { ok: false, err: region && Number(region.stage) === 2
        ? "完成「拓荒许可」评估后开放低安星域" : region && Number(region.stage) === 3
          ? "完成「0.0 开拓许可」后开放该星域" : "该星域尚未开放" };
    }
    const need = warpCost(state, edge, viaGate);
    if (!Number.isFinite(need)) return {ok:false, err:"航线油耗异常"};
    if (state.base.fuel < need) return { ok: false, err: "燃料不足" };
    _setFuel(state, state.base.fuel - need);
    if (!automatic && state.base.navigation) stopRoute(state);
    state.base.nodeId = toNodeId;
    globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"K10");
    if (node && !node.discovered) { node.discovered = true; state.starMap.discovered.push(toNodeId); }
    // 新手任务·星际跃迁：只在一次跃迁真实成功、燃料已扣除后记进度。
    const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "warp", 1);
    return { ok: true, fuelCost: need };
  }

  // ★ 2026-11-27 P0：清空某节点的「本场」战斗进度。
  // 与 1 代一致：撤离/断弹后再进场，是从第 1 波重新开始（1 代 tryResumeCombatAfterRepair
  // 也是回到「第 1 波继续累计清波」），不会接着上次的第 7 波打。
  // ⚠️ combatClears（已肃清轮数）是历史战绩，**不清**。
  function resetWaveOf(state, nodeId) {
    if (state.combatWaveHp) delete state.combatWaveHp[nodeId];
    if (state.combatWave) delete state.combatWave[nodeId];
    if (state.combatWavePlan) delete state.combatWavePlan[nodeId];
    if (state.combatEnemies) delete state.combatEnemies[nodeId];   // ★ P1a 逐敌状态
    // ★ 12-06：撤离原因已由 saveBattleSnapshot 收进快照（调用顺序保证），这里兜底清掉 ——
    //   否则「本场没有战报、快照早退」时原因会残留，下一场结束时被误读成上一场的原因。
    if (state.combatEndReason) delete state.combatEndReason[nodeId];
  }

  // ★ 2026-12-06：战斗结束原因（面板要回答「为什么回港」）。
  //   写在 state.combatEndReason[nodeId]，由 saveBattleSnapshot 收进上一场快照后清除。
  //   why：hull = 结构被打穿撤离 / ammo = 弹药耗尽撤离 / recall = 指挥官召回
  //   ⚠️ 先到先得：已被打穿的节点不会被随后的「召回」覆盖成 recall。
  function noteCombatEndReason(state, nodeId, why) {
    if (!state || !nodeId || !why) return;
    if (!state.combatEndReason || typeof state.combatEndReason !== "object") state.combatEndReason = {};
    if (!state.combatEndReason[nodeId]) state.combatEndReason[nodeId] = why;
  }

  // ★ 2026-12-06：把「本场」战报连同最后一波编队/逐敌血量存成上一场快照。
  //   必须在 resetWaveOf 之前调用（后者会删掉 combatWavePlan/combatEnemies）。
  //   UI 的战斗观测面板在参战成员撤离后回退到这份快照，否则整块消失。
  function saveBattleSnapshot(state, nodeId, now) {
    const b = state.battles && state.battles[nodeId];
    if (!b) return;
    state.lastBattles = state.lastBattles || {};
    const snap = Object.assign({}, b, { ended: true, endedAt: now });
    // 结束原因一并入快照（见 noteCombatEndReason），面板据此说明撤离原因
    if (state.combatEndReason && state.combatEndReason[nodeId]) {
      snap.endReason = state.combatEndReason[nodeId];
      delete state.combatEndReason[nodeId];
    }
    if (state.combatWavePlan && state.combatWavePlan[nodeId]) snap.compId = state.combatWavePlan[nodeId].compId;
    if (state.combatWave && state.combatWave[nodeId]) snap.wave = state.combatWave[nodeId];
    if (state.combatEnemies && state.combatEnemies[nodeId]) snap.enemies = state.combatEnemies[nodeId].slice();
    state.lastBattles[nodeId] = snap;
  }

  // ★ 12-06 逐成员写回（1 代 legion-combat-squad 编队口径）。
  //   引擎给的就是**每个成员自己**的三层终值，直接写，**不再按比例摊**——
  //   摊派会把「某艘船被打穿」摊成「全员各掉一点」，1 代的「单舰撤离」机制就消失了。
  //   结构归零 → 该成员当场撤出剿匪返港（其余成员继续打）。
  function applyCombatDamageUnits(state, nodeId, unitsIn, beforeIn) {
    const KEYS = ["shield", "armor", "structure"];
    const fighters = (state.members || []).filter(function (m) {
      return m && !m.destroyed && m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === nodeId;
    });
    if (!fighters.length) return { withdrawn: [], layers: {} };
    const byId = {};
    for (const m of fighters) byId[String(m.id)] = m;
    const hitLayers = { shield: false, armor: false, structure: false };
    const withdrawn = [];
    const layers = {};
    for (const ua of unitsIn) {
      if (!ua || ua.id == null) continue;
      const m = byId[String(ua.id)];
      if (!m || !ua.hp) continue;
      m.hp = m.hp || {};
      // before 优先用引擎给的「本 tick 起手血量」——多段推进已把成员血量同步过，
      //   用当前值会把前几段的掉血漏掉（防御经验按掉层发，会少发）。
      const b0 = (beforeIn && beforeIn[String(ua.id)]) ? beforeIn[String(ua.id)] : m.hp;
      for (const k of KEYS) {
        const before = Math.max(0, Number(b0[k]) || 0);
        const after = Math.max(0, Number(ua.hp[k]) || 0);
        if (before - after > 1e-6) hitLayers[k] = true;
        m.hp[k] = after;
      }
    }
    let hit = 0;
    for (const k of KEYS) if (hitLayers[k]) hit++;
    for (const m of fighters) {
      m.hp = m.hp || {};
      layers[m.id] = hit;
      // 浮点容差：血池封顶后 damage 恰等于血池，逐项相减会残留 ~1e-13，不能因此判定「还有结构」
      if ((m.hp.structure || 0) <= 1e-6) {
        m.hp.structure = 0;
        m.achievementRecovery = "damaged";
        m.assignment = null;
        m.status = "idle";
        // ★ 12-06：结构打穿 = 本节点的撤离原因（面板要说清「为什么回港」）
        noteCombatEndReason(state, nodeId, "hull");
        // ⚠️ 模块顶部的 Data 是**加载时快照**（settle.js 可能先于 data/*.js 加载 → null），
        //   撤离原因这里必须现取，否则早加载环境（探针 / 首屏重排）会 TypeError。
        const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
        const ship = (D && D.Ships && D.Ships.shipById) ? D.Ships.shipById(m.shipId) : null;
        pushReport(state, "战斗撤离", [
          m.name + " 的" + ((ship && ship.name) || "舰船") + "结构被打穿，已撤出剿匪返港，等待船坞修复。",
        ]);
        withdrawn.push(m.id);
      }
    }
    return { withdrawn: withdrawn, layers: layers };
  }

  // 战斗受击：把该节点本段的三层结算结果写回参战成员。
  // 结构归零 → 舰体失去战力，撤出剿匪返港（不阵亡：人是活的，船进船坞修）。
  //
  // ★ 2026-12-06 分层真回血改造：入参从「一个总伤害标量」改为**引擎算出的三层终值**
  //   （`{ hp: {shield, armor, structure} }`，即 Combat 的 `r.hpAfter`）。
  //   原因：1 代是逐层「伤害 → 按 combat.target 修自己那层」，净效果不再是单一标量，
  //   而且维修可能让某层**净涨**（血条真的往回涨），标量无法表达。
  //   传数字时（死亡空间折叠等旧调用）退回旧口径：单池按 shield→armor→structure 溢出。
  // 摊派：引擎只产出**舰队合计的三层值**，故按「每层现有量等比」写回各成员
  //   （任意成员都不会被摊成负数，合计严格等于引擎值 —— 离线对账靠这一条）。
  // O(参战成员 × 3)，与离线时长无关。
  function applyCombatDamage(state, nodeId, payload) {
    const obj = (payload && typeof payload === "object") ? payload : null;
    // ★ 12-06 逐成员口径（1 代编队：每艘船各自血池）：引擎直接给每个成员自己的三层终值。
    if (obj && Array.isArray(obj.units)) return applyCombatDamageUnits(state, nodeId, obj.units, obj.before || null);
    const afterIn = (obj && obj.hp && typeof obj.hp === "object") ? obj.hp : null;
    const legacy = (!obj) ? Math.max(0, Number(payload) || 0) : Math.max(0, Number(obj.damage) || 0);
    if (!afterIn && !(legacy > 0)) return { withdrawn: [], layers: {} };
    const fighters = (state.members || []).filter(function (m) {
      return m && !m.destroyed && m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === nodeId;
    });
    if (!fighters.length) return { withdrawn: [], layers: {} };
    const KEYS = ["shield", "armor", "structure"];
    const before = { shield: 0, armor: 0, structure: 0 };
    for (const m of fighters) {
      m.hp = m.hp || {};
      for (const k of KEYS) before[k] += Math.max(0, m.hp[k] || 0);
    }
    let target;
    if (afterIn) {
      target = { shield: 0, armor: 0, structure: 0 };
      for (const k of KEYS) target[k] = Math.max(0, Number(afterIn[k]) || 0);
    } else {
      // 旧口径兜底：从一个标量里按 盾→甲→构 顺序溢出
      target = { shield: before.shield, armor: before.armor, structure: before.structure };
      let dmg = legacy;
      for (const k of KEYS) {
        if (dmg <= 0) break;
        const take = Math.min(target[k], dmg);
        target[k] -= take;
        dmg -= take;
      }
    }
    // 该层是否「本段有损失」（防御经验按层发；1 代 combat.js:2018-2020 掉哪层涨哪门）
    const hitLayers = {};
    for (const k of KEYS) hitLayers[k] = before[k] - target[k] > 1e-6;

    // 逐层把各成员的现有量按比例调到 target[k]（可增可减，增的部分受各自上限约束）
    const Ships = Data && Data.Ships;
    const capOf = function (m) {
      const mx = (Ships && Ships.maxHpOf) ? Ships.maxHpOf(m, state) : null;
      return mx || null;
    };
    for (const k of KEYS) {
      let cur = 0;
      for (const m of fighters) cur += Math.max(0, m.hp[k] || 0);
      const want = target[k];
      if (!(cur > 1e-9)) {
        // 全员该层为 0：只有引擎说应该回血时才按上限平分补回（修理过冲）
        if (want > 1e-9) {
          const per = want / fighters.length;
          for (const m of fighters) {
            const cap = capOf(m);
            m.hp[k] = Math.max(0, Math.min(cap ? (cap[k] || 0) : per, per));
          }
        }
        continue;
      }
      if (Math.abs(want - cur) <= 1e-9) continue;
      const ratio = want / cur;
      if (ratio < 1) {
        for (const m of fighters) m.hp[k] = Math.max(0, Math.max(0, m.hp[k] || 0) * ratio);
      } else {
        // 净回血：按现有量比例分配增量，再逐成员夹到自己的上限，剩下的二次分配（最多 3 轮）
        let rem = want - cur;
        let guard = 0;
        while (rem > 1e-9 && guard++ < 3) {
          let room = 0;
          const rooms = fighters.map(function (m) {
            const cap = capOf(m);
            const c = cap ? Math.max(0, cap[k] || 0) : Infinity;
            const r = Math.max(0, c - Math.max(0, m.hp[k] || 0));
            room += isFinite(r) ? r : 0;
            return isFinite(r) ? r : 0;
          });
          if (!(room > 1e-9)) break;
          const take = Math.min(rem, room);
          for (let i = 0; i < fighters.length; i++) {
            if (!(rooms[i] > 1e-9)) continue;
            fighters[i].hp[k] = Math.max(0, fighters[i].hp[k] || 0) + take * (rooms[i] / room);
          }
          rem -= take;
        }
      }
    }

    const withdrawn = [];
    const layers = {};
    let hit = 0;
    for (const k of KEYS) if (hitLayers[k]) hit++;
    for (const m of fighters) {
      m.hp = m.hp || {};
      layers[m.id] = hit;
      // 浮点容差：血池封顶后 damage 恰等于血池，逐项相减会残留 ~1e-13，不能因此判定「还有结构」
      if ((m.hp.structure || 0) <= 1e-6) {
        m.hp.structure = 0;
        m.achievementRecovery = "damaged";
        m.assignment = null;
        m.status = "idle";
        // ★ 12-06：结构打穿 = 本节点的撤离原因（面板要说清「为什么回港」）
        noteCombatEndReason(state, nodeId, "hull");
        // ⚠️ 模块顶部的 Data 是**加载时快照**（settle.js 可能先于 data/*.js 加载 → null），
        //   撤离原因这里必须现取，否则早加载环境（探针 / 首屏重排）会 TypeError。
        const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
        const ship = (D && D.Ships && D.Ships.shipById) ? D.Ships.shipById(m.shipId) : null;
        pushReport(state, "战斗撤离", [
          m.name + " 的" + ((ship && ship.name) || "舰船") + "结构被打穿，已撤出剿匪返港，等待船坞修复。",
        ]);
        withdrawn.push(m.id);
      }
    }
    return { withdrawn: withdrawn, layers: layers };
  }

  // 防御技能容量提升后，把「原本满血」的层抬到新上限（O(members)，与离线时长无关）。
  // 2026-11-27 定案 A：defense 从减伤改为三围容量，容量随时可涨（技能无等级上限），
  // 而成员 hp 存的是**当前剩余值**（state.js 招募时一次性写入），不刷新就永远停留在旧上限。
  // 口径：满血层跟随上限（扩容即补满），受伤层不动（避免战斗中凭空回血），超过上限则夹回。
  function refreshHpCaps(state) {
    const Ships = Data && Data.Ships;
    if (!Ships || !Ships.maxHpOf || !Ships.maxHp) return;
    const Mg = _Mastery();
    const cm = (Mg && Mg.combatDefenseMult) ? Mg.combatDefenseMult(state) : 1;
    for (const m of (state.members || [])) {
      if (!m || m.destroyed || !m.hp) continue;
      const cap = Ships.maxHpOf(m, state);   // 含 rig 谐振容量 + 军团精通防御矩阵
      // 潜能解锁带来的上限增量不算「免费回血」：满血层只补到扣除潜能增量后的目标
      const capped = (Npc && Npc.noFillCap) ? Npc.noFillCap(m, state, cap) : cap;
      const prev = m.capSnap;
      const nextFull = {};
      for (const k of ["shield", "armor", "structure"]) {
        const c = cap[k] || 0;
        if (!(c > 0)) { nextFull[k] = 0; continue; }
        const target = (capped && capped[k] > 0) ? capped[k] : c;
        const thr = (prev && prev.full && prev.full[k] != null) ? Number(prev.full[k]) : target;
        // 扣除潜能的上限只限制自动扩容，不能抹掉船坞或战斗实际修回的耐久。
        // 仅在基准上升时补到新基准，减容时只按真实上限裁剪。
        if (target > thr && m.hp[k] >= thr - 1e-6) m.hp[k] = Math.max(m.hp[k], target);
        if (m.hp[k] > c) m.hp[k] = c;
        nextFull[k] = target;
      }
      m.capSnap = { shield: cap.shield || 0, armor: cap.armor || 0, structure: cap.structure || 0, cm: cm, full: nextFull };
    }
  }

  // 整队撤退（断弹）：该节点所有参战成员解除派遣返港待命。
  // 与「结构被打穿」不同——船没坏，是人没弹了。战利品保留（已在逐波结算时入账）。
  function withdrawSquad(state, nodeId, reason) {
    const out = [];
    for (const m of (state.members || [])) {
      if (!m || m.destroyed) continue;
      if (!m.assignment || m.assignment.type !== "combat" || m.assignment.nodeId !== nodeId) continue;
      m.assignment = null;
      m.status = "idle";
      out.push(m.id);
    }
    if (out.length) pushReport(state, "战斗撤退", [reason]);
    return out;
  }

  // 主结算
  // —— 燃料效率乘区（对回 1 代 getArchaeologyFuelCostState 的两项减免）——
  // 1) 船体燃料效率 ship.fuelEfficiency（本作扩展字段，1 代无对应；提议值待标定）
  // 2) 考古燃料效率改装件（rig 槽，bonuses.archaeologyFuelEfficiency，与 archaeologyScan 等同置于 bonuses）
  // 两者均乘性叠加进 eff；调用方 archaeologyFuelCost 不变。
  // 1 代原式照搬（selectors.js:2634-2658 / archaeology.js:550-563）：
  //   油耗系数 = max(0, 船体系数 − 改装件节省 − 其它装备节省)
  //   archaeologyFuelEfficiency 是「节省比例」(0.04~0.10)，不是乘性系数。
  //   ⚠️ 2026-11-28 用户拍板：本作原乘性口径(0.92~0.68)是自造机制，撤回；改回 1 代加算。
  function fuelEfficiencyMult(state, m) {
    const Data = (typeof window !== "undefined" && window.NSK) ? window.NSK.Data : null;
    let shipMult = 1;
    // 船体燃料效率：smaller 探索舰更省、capital/supercapital 更费（提议值，见数值标定清单）
    if (Data && Data.Ships && Data.Ships.shipById && m && m.shipId) {
      const ship = Data.Ships.shipById(m.shipId);
      if (ship && typeof ship.fuelEfficiency === "number") shipMult = ship.fuelEfficiency;
    }
    let saving = 0;
    // 改装件节省：遍历四槽累加（1 代加算，非乘性）
    const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
    if (Data && Data.Equipment && Data.Equipment.byId && m && m.fitted) {
      for (const slot of ["high", "mid", "low", "rig"]) {
        for (const ref of (m.fitted[slot] || [])) {
          const itemId = EI ? EI.itemIdOf(state, ref) : ref;
          const eq = itemId ? Data.Equipment.byId(itemId) : null;
          const v = eq && eq.bonuses && eq.bonuses.archaeologyFuelEfficiency;
          if (typeof v === "number") saving += v;
        }
      }
    }
    // 其它装备节省（1 代 equipmentFuelSaving）：本作暂无装备产出该键，留接口
    return Math.max(0, shipMult - saving);
  }

  // 考古每周期燃料（对回 1 代 getArchaeologyFuelCostState：baseFuel = Σ上场装备油耗，
  //   × 船体燃料效率 × 考古燃料效率改装件 × 电容折扣）。
  //   ★ 2026-12-07：1 代考古装备只有 bonuses 无 fuelCost ⇒ 考古免费；用户裁决「按同级战斗装备标定油耗」，
  //     故 47 件考古装备补独立字段 archFuelCost（见 equipment.js ARCH_FUEL_BY_SLOT）。混装战斗装备按 combat.fuelCost 计入。
  // 按实际解析时长折算战斗轮次，单次倍率不超过原来的 40。
  function archaeologyFuelCost(state, m, band, period) {
    const Eng = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const Combat = Eng && Eng.Combat;
    const baseFuel = Combat && Combat.fittedArchFuelCost ? Combat.fittedArchFuelCost(m, state) : 0;
    const eff = fuelEfficiencyMult(state, m);
    const capLv = skillLvOf(state, m, "capacitor");   // xp=0 → Lv1（Lv1 电容即有 2% 折扣，对回 1 代）
    const capMult = 1 / (1 + capLv * 0.02);   // 1 代 selectors.js:2671：电容管理降燃料消耗 2%/级，战斗+考古通用
    const Tech = Eng && Eng.Tech;
    const titanCapMult = Tech && Tech.titanCapFuelMult ? Tech.titanCapFuelMult(state) : 1;
    const R = Eng && Eng.Repair;
    const save = (R && R.fuelSaveOf) ? R.fuelSaveOf(state) : 0;
    const Mg = _Mastery();
    const mgFuel = (Mg && Mg.supportCombatFuelMult) ? Mg.supportCombatFuelMult(state) : 1;
    const a = m.assignment;
    if (!band && a?.type === "explore") band = Dispatch.bodyById(state.starMap, a.nodeId, a.bodyId)?.band;
    band = band || 1;
    const seconds = period ?? (a?.type === "explore" ? archaeologyPeriod(state, m, a.nodeId, band) : ARCH_PERIOD_BY_BAND[band]);
    const mult = Math.min(40, seconds * ARCH_FUEL_SHARE[band] / (Combat?.ROUND_SEC || 3));
    // 考古混装按原始油耗汇总，仅应用考古与通用奇珍。
    const relics=(state.res?.cosmic_energy_matrix>0?0.85:1)*(state.res?.cosmic_dyson>0?0.95:1);
    return baseFuel * relics * (1-(m?.mods?.archFuel||0)) * mult * eff * capMult * titanCapMult * (1 - save) * mgFuel;
  }

  // 收益、消耗和时间游标一起提交。租期分段也属于同一次结算。
  const settling = new WeakSet();
  function settle(state, now, output) {
    if (settling.has(state)) throw new Error("重复进入结算");
    const before = typeof structuredClone === "function"
      ? structuredClone(state) : JSON.parse(JSON.stringify(state));
    settling.add(state);
    try {
      return settleBatch(state, now, output);
    } catch (error) {
      // 保留 UI 与存档服务持有的根对象，清掉本次新增的字段。
      for (const key of Object.keys(state)) {
        if (!Object.prototype.hasOwnProperty.call(before, key)) delete state[key];
      }
      Object.assign(state, before);
      throw error;
    } finally {
      settling.delete(state);
    }
  }
  function settleBatch(state, now, output) {
    const tutorial = globalThis.window?.NSK?.Engine?.Tutorial;
    // 离线积压可能分多个 250ms 帧补完，每帧都需要去重。
    if (tutorial?.duringSettlement)
      return tutorial.duringSettlement(state, () => settleCore(state, now, output));
    return settleCore(state, now, output);
  }
  function settleCore(state, now, output) {
    const wallNow = Number.isFinite(now) ? now : Date.now();
    // ★ 2026-12-25：结算游标自愈（战斗/采矿同时冻结的根因之一）。
    //   lastSeen 是「上次结算到的时刻」。跨设备云档时钟超前或本机校时回拨会让
    //   lastSeen > now，原 Math.max(0, 负数)=0 导致每 tick 提前 return 且游标永不前进
    //   ⇒ 战斗、采矿、制造全部静默停摆，燃料/弹药提示也写不出来。
    //   这里只在游标损坏或明显超前（>1s）时钳回 now，不补算未来时间，下一 tick 即恢复推进。
    if (!Number.isFinite(state.lastSeen) || state.lastSeen > wallNow + 1000) {
      state.lastSeen = wallNow;
      state._dirty = true;
    }
    const raw = Math.max(0, (wallNow - state.lastSeen) / 1000);
    const realDt = Math.min(raw, MAX_OFFLINE_SECONDS);
    const GT = globalThis.window?.NSK?.Engine?.GameTime;
    const speed = GT && GT.speed ? GT.speed() : 1;
    const totalDt = realDt * speed;
    let dt = totalDt;
    if (dt <= 0) return { dt: 0, produced: [], events: [] };
    const achievements = globalThis.window?.NSK?.Engine?.Achievements;
    const away = achievements?.wasAway(state) && { ...state.res };
    // 12-22 离线归来报告：结算前快照（库存 + 战斗账本），结算后 diff 出净额与战斗汇总。
    //   只统计本次 settle 的增量，不改存档结构；报告随返回值交给 UI，不落盘。
    const reportBase = dt >= 60 ? {
      res: { ...(state.res || {}) },
      stats: {
        combat: { ...((state.stats && state.stats.combat) || {}) },
        deathspace: { ...((state.stats && state.stats.deathspace) || {}) },
      },
      combatEnd: Object.assign({}, (state.combatEndReason || {})),
      lastBattles: Object.fromEntries(Object.entries(state.lastBattles || {})
        .map(([k, v]) => [k, v && v.endReason])),
    } : null;
    const produced = [];
    const events = [];
    // 先结算每段航行期间的作业，再跃迁。子段终点恰好是下一跳，不再细分。
    advanceRoute(state, state.lastSeen);
    while (state.base.navigation?.nextAt < wallNow && state.base.navigation.nextAt < state.lastSeen + dt / speed * 1000) {
      const until = state.base.navigation.nextAt;
      const part = settleCore(state, until, output);
      produced.push(...part.produced);
      events.push(...part.events);
      dt -= part.dt;
      if (state.lastSeen < until) break;
    }
    // 离线跨越租期时，先结算到期前的工作；外层保留整段报告和原离线上限。
    const rental = globalThis.window?.NSK?.Engine?.Rental;
    if (rental && state.rental && state.rental.day !== rental.dayKey(wallNow) && !state.rentedNpc)
      rental.ensure(state, wallNow);
    const end = state.rentedNpc?.expiresAt;
    if (rental && end < wallNow) {
      if (end > state.lastSeen && end - state.lastSeen < dt / speed * 1000) {
        const first = settleCore(state, end, output);
        produced.push(...first.produced);
        events.push(...first.events);
        dt -= first.dt;
      }
      rental.expire(state, wallNow);
    }
    now = gameNow(state, wallNow);
    // ★ 工资结算（2026-12-07）：24h 周期、全团一起判定。先扣薪/定欠薪态，再算本 tick 产出乘区。
    //   dt<=0 已提前返回 —— 工资锚点靠 now 推进，不依赖 dt，故无产物空转时也不漏结算
    //   （下次有 dt 的 settle 会用 now 追平所有到期周期，O(周期数)）。
    const Wg = _Wage();
    const wageResult = Wg ? Wg.settle(state, { now: wallNow }) : null;
    if (wageResult?.totalPaid > 0) achievements?.mark(state,"K03");
    // 欠薪惩罚：全产出 ×0.5（采矿/采气/战斗星币/考古星币图纸功勋/货柜掉落）。
    //   物品掉率概率 ×0.5 单独在各掉率出口接（dropChanceMult），两者不重复。
    const wageOut = Wg ? Wg.outputMult(state) : 1;
    // 植入体（账号级被动）：本 tick 的掉落与里程碑都走它
    const ImplantsRef = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Implants : null;
    // 脑突触加速（2026-11-30 广告系统）：本 tick 的全局乘区（采矿/采气/战斗技能经验）。
    // ⚠️ 离线大 dt 只取**结算时刻单点**判断，不做分段积分 —— 与 1 代 offline-combat.js:948
    //    `getAdBuffMultiplier(state, adBuffRef)` 同口径，保住 O(1)。
    const AdBuffRef = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.AdBuff : null;
    // 广告加成券及其 30 分钟有效期仍按现实时间走。
    const adMult = AdBuffRef ? AdBuffRef.multiplier(state, wallNow) : 1;

    // 舰基自动修复（§14）：受损成员回港后排队修复，每 tick 推进
    const Repair = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Repair : null;
    const tickStart = now - dt * 1000;
    const stationWork = Npc?.stationWorkLog?.(state, tickStart, now);
    const baseJobs = globalThis.window?.NSK?.Engine?.Base;
    const mechanic = baseJobs?.dockDutyOf?.(state,"maintain");
    if (Repair) Repair.tick(state, dt, mechanic && stationWork
      ? seconds => stationWork.add(mechanic,tickStart,tickStart + seconds * 1000)
      : null);

    // 增强剂计时（忠实 1 代逐瓶模型）：按当前在岗活动消耗对应槽位，工业四槽常驻运行。
    const Booster = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
    if (Booster && Booster.tick) Booster.tick(state, now);

    // 0) 剿匪结算：每个「有参战成员」的据点结算一次。
    //    焦点节点（state.combatFocus）走逐轮真仿真，其余（含离线大 dt）走一次乘除闭式；
    //    两条路共用 state.combatEnemies（逐敌血量，P1a 起），所以切页签不白打。
    const Combat = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Combat : null;
    const Raids = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Raids : null;
    state.combatWaveHp = state.combatWaveHp || {};
    state.battles = state.battles || {};
    if (Combat && Combat.advance) {
      const combatNodes = {};
      for (const m of state.members) {
        if (m.destroyed || !m.assignment || m.assignment.type !== "combat") continue;
        const nid = m.assignment.nodeId;
        // 2026-11-01 起每个星系都有据点，正常情况走不进这里；
        // 保留分支是为了挡住「存档 nodeId 指向已不存在的节点」这类脏数据，
        // 避免「派了兵但永远零产出」的静默失效。
        if (Raids && state.starMap && !Raids.raidAt(state.starMap, nid)) {
          const nm = m.name;
          m.assignment = null;
          m.status = "idle";
          pushReport(state, "剿匪目标失效", [nm + " 所在星系在星图中已不存在，已自动召回待命。"]);
          continue;
        }
        combatNodes[nid] = 1;
      }
      const memberById = {};
      for (const mm of state.members) memberById[mm.id] = mm;
      // ★ 2026-11-27 死亡空间：逐节点判断，副本节点走独立状态机（3~6 波 + A3 折叠），
      //   普通据点仍走 Combat.advance 的 20 波引擎。两套完全隔离。
      const DS = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.DeathSpace : null;
      for (const nid in combatNodes) {
        const dsRun = DS && state.dsRuns && state.dsRuns[nid];
        if (dsRun) {
          const FnKill = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Faction : null;
          const dr = DS.advance(state, nid, dt, state.combatFocus === nid);
          // 2026-12-01：副本肃清 LP → 功勋（1 代 currency:lp 原样），不再折星币；精通·功勋授予 +3%/级
          if (dr.rep) {
            const _MgL = _Mastery();
            const _lm = (_MgL && _MgL.tradeLpMult) ? _MgL.tradeLpMult(state) : 1;
            state.res.lp = (state.res.lp || 0) + dr.rep * wageOut * _lm;
          }
          writeAmmoUsage(state, dr.ammoUsed, dr.ammoTier2);
          let dsLayers = null;
          // ★ 12-06：优先用引擎的三层终值；死亡空间折叠路径可能只有标量 → 退回旧口径
          // ★ 12-06：优先逐成员口径（每艘船各自血池）；死亡空间折叠路径可能只有聚合三层 → 退回旧口径
          if (dr.unitsAfter) {
            dsLayers = (applyCombatDamage(state, nid, { units: dr.unitsAfter, before: dr.unitsBefore }) || {}).layers;
          } else if (dr.hp || dr.damage > 0) {
            dsLayers = (applyCombatDamage(state, nid, dr.hp ? { hp: dr.hp } : dr.damage) || {}).layers;
          }
          // 密钥掉落：据点精英/BOSS 5%（用普通战斗的击坠账本在下方另记，这里只处理副本内不重复掉）
          const b = state.battles[nid] || (state.battles[nid] = { waves: 0, credits: 0, rep: 0, lastTs: 0 });
          b.waves += dr.waves || 0;
          b.rep += dr.rep || 0;
          if (dr.dsClears) b.dsClears = (b.dsClears || 0) + dr.dsClears;
          for (const [key, count] of Object.entries(dr.drops || {})) {
            const amount = count * wageOut;
            if (!(amount > 0)) continue;
            state.res[key] = (state.res[key] || 0) + amount;
            b.dsDrops ||= {};
            b.dsDrops[key] = (b.dsDrops[key] || 0) + amount;
          }
          // 探针已由副本直接入库，战报只累加显示数量。
          for (const [id, count] of Object.entries(dr.probeDrops || {})) {
            if (!(count > 0)) continue;
            b.probeDrops ||= {};
            b.probeDrops[id] = (b.probeDrops[id] || 0) + count;
          }
          // 签名装掉落实物由 DS.advance 直接写 state.equipment；这里只留战报计数。
          if (dr.signatureDrops) for (const sid in dr.signatureDrops) {
            b.signatureDrops = b.signatureDrops || {};
            b.signatureDrops[sid] = (b.signatureDrops[sid] || 0) + dr.signatureDrops[sid];
          }
          // 12-19 副本失败收口：普通战斗在 allDry 分支写撤离原因+快照，DS 路径在这里补同款。
          if (dr.dsExitReason) {
            noteCombatEndReason(state, nid, dr.dsExitReason);
            saveBattleSnapshot(state, nid, now);
            if (dr.dsExitReason === "ammo") withdrawSquad(state, nid, "弹药耗尽，死亡空间小队已撤离返港（战利品保留）。");
          }
          if (dr.waves > 0) b.lastTs = now;
          b.simmed = !!dr.simmed;
          const dsSite = (window.NSK && window.NSK.Data && window.NSK.Data.DeathSpace)
            ? window.NSK.Data.DeathSpace.byId(dr.siteId) : null;
          if (dsSite) b.band = dsSite.band;
          // 战斗进阶只认完整通关：DS.advance 的 dsClears 在全部波次结算后才增加。
          if (dr.dsClears > 0 && dsSite && dsSite.dedTier === 2) {
            const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
            if (Tm) Tm.record(state, "combatDeathspace", dr.dsClears);
          }
          // ★ 2026-12-03 击杀任务进度：副本击坠也按 band 累加（10/10 band=0 则跳过，入口未开）。
          if (FnKill && dr.kills) {
            const dkn = (dr.kills.normal || 0) + (dr.kills.elite || 0) + (dr.kills.boss || 0);
            const dkb = Number(dr.band || (dsSite && dsSite.band) || 0);
            // 12-04：传敌方阵营，联邦海军「指定势力+船级」单只认对应来源。
            if (dkb > 0) window.NSK.Engine.DailyContracts?.kills(state,dr.kills,dsSite?.faction || dr.faction);
            if (dkn > 0 && dkb > 0) FnKill.recordKillProgress(state, dkb, dkn, (dsSite && dsSite.faction) || dr.faction);
          }
          // 第七轮战略合约第三阶段：只按 deathspace site.band===3 + 完整通关 dsClears 计数；副本击杀不重复计入据点目标。
          {
            const SgcDs = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.StrategicContract : null;
            if (SgcDs && typeof SgcDs.recordDsClears === "function" && dr.dsClears > 0) {
              window.NSK.Engine.DailyContracts?.record(state,"clear",dr.dsClears);
              SgcDs.recordDsClears(state, dr.siteId || (dsSite && dsSite.id), dr.dsClears);
            }
          }
          // ★ 战斗技能经验：1 代副本战斗和普通战斗是同一条循环（combat.js 同一段 tick 经验），
          //   此前这里直接 continue，导致「刷副本完全不涨战斗技能」。现与据点共用 grantCombatSkillXp。
          grantCombatSkillXp(state, dr, memberById, dr.band || (dsSite && dsSite.band) || 1, dsLayers, adMult, dr.difficulty ? dr.difficulty.xp : 1, nid);
          if (Npc && Npc.recordCombatResult) Npc.recordCombatResult(state, dr, dr.band || (dsSite && dsSite.band) || 1, nid, memberById);
          continue;
        }
        const focus = (state.combatFocus === nid);
        // ★ 2026-11-27 P1a：敌方状态真相已改为 state.combatEnemies（逐敌血量）。
        //   combatWaveHp 只作为**旧档一次性迁移源**传进去，advance 内部摊成逐敌血量后会自行删除。
        const legacyHp = (state.combatWaveHp && state.combatWaveHp[nid]) || 0;
        const r = Combat.advance(state, nid, dt, legacyHp, focus);
        if (state.combatWaveHp && state.combatWaveHp[nid] !== undefined) delete state.combatWaveHp[nid];
        if (r.waves > 0) {
          const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm) Tm.record(state, "combatWave", r.waves);
          const permit = window.NSK && window.NSK.Engine && window.NSK.Engine.DeepSpacePermit;
          if (permit) permit.recordWaves(state, nid, r.band, r.waves);
        }
        if (r.credits) {
          const _MgC = _Mastery();
          const _bm = (_MgC && _MgC.tradeBountyMult) ? _MgC.tradeBountyMult(state) : 1;   // 赏金仅剿匪星币
          state.res.credits += r.credits * wageOut * _bm;
        }
        // 2026-12-01：据点肃清 LP → 功勋（与星币分开两本账，1 代 currency:lp）；精通·功勋授予 +3%/级
        if (r.rep) {
          const _MgL2 = _Mastery();
          const _lm2 = (_MgL2 && _MgL2.tradeLpMult) ? _MgL2.tradeLpMult(state) : 1;
          state.res.lp = (state.res.lp || 0) + r.rep * wageOut * _lm2;
        }
        // ★ 2026-12-01 击坠声望：打谁掉谁的声望、对面涨（矩阵在 Engine.Faction.KILL_MATRIX）。
        //   走 r.repPoints（Combat.advance 按 acc.kills × band 舰级分值算出，在线离线同口径）。
        const Fn0 = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Faction : null;
        if (r.repPoints > 0) {
          if (Fn0 && Fn0.applyKillRep) Fn0.applyKillRep(state, r.faction, r.repPoints);
        }
        // ★ 2026-12-03 击杀任务进度：按本 tick 击坠数 × band 累加（在线离线同口径，r.kills 已被三条路径统一维护）。
        if (Fn0 && Fn0.recordKillProgress && r.kills) {
          const kn = (r.kills.normal || 0) + (r.kills.elite || 0) + (r.kills.boss || 0);
          // 12-04：传敌方阵营，联邦海军「指定势力+船级」单只认对应来源。
          window.NSK.Engine.DailyContracts?.kills(state,r.kills,r.faction);
          if (kn > 0) Fn0.recordKillProgress(state, r.band || 1, kn, r.faction);
        }
        // 第七轮战略合约第三阶段：普通据点（非死亡空间）击坠；低安按据点所属星域 stage===2 判定。
        {
          const SgcRaid = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.StrategicContract : null;
          if (SgcRaid && typeof SgcRaid.recordRaidKills === "function" && r.kills) {
            const sgk = (r.kills.normal || 0) + (r.kills.elite || 0) + (r.kills.boss || 0);
            if (sgk > 0) SgcRaid.recordRaidKills(state, nid, sgk);
          }
        }
        // 弹药扣除（按弹种+档位分摊到实例栈；某弹种打空该型武器哑火，全部打空则整队撤退）
        writeAmmoUsage(state, r.ammoUsed, r.ammoTier2);
        // ★ 2026-12-01 静默集群图纸掉落：写进 ownedBlueprints（已拥有则跳过，不刷战报）。
        if (r.blueprintDrops && r.blueprintDrops.length) {
          if (!Array.isArray(state.ownedBlueprints)) state.ownedBlueprints = [];
          for (const bk of r.blueprintDrops) {
            if (state.ownedBlueprints.indexOf(bk) >= 0) continue;
            state.ownedBlueprints.push(bk);
          }
        }
        // 战术材料掉落（band N → tactic:tN）：这是 tactic 唯一获取途径，喂给对应 tier 增强剂配方。
        // 势力加密数据/深层数据（A4）也在 Combat.advance 的 drops 里一并返回，同一处入账；
        // 直接累加进 state.res（tactic:t1..t5、enc_*、deep_data_* 均已在 Resources.ALL 注册，读档安全）。
        if (r.drops) {
          for (const k in r.drops) {
            state.res[k] = (state.res[k] || 0) + r.drops[k] * wageOut;
          }
        }
        // 潜能芯片（1 代 combat.js:1179-1187，精英 3% / 首领 20%）：Combat 已把 kills 折成期望整数，
        // 这里只入账；「自动解码协议」开启时当场解码 —— 只解新掉落，不动存量（1 代同口径）。
        if (r.chipDrop > 0) {
          state.res.chip_unknown = (state.res.chip_unknown || 0) + r.chipDrop * wageOut;
          const Cc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Chips : null;
          if (Cc && Cc.isAutoEnabled && Cc.isAutoEnabled(state)) {
            for (let ci = 0; ci < r.chipDrop; ci++) Cc.decodeOne(state);
          }
        }
        // ★ 2026-11-27 P2 货柜（S2）：按本 tick 击坠的**敌舰模板 key** 逐组掷（1 代掉率原值，
        //   与据点安等无关；折叠段用期望击坠数，见 Combat.expectedRound 的 kills.byType）。
        //   drawKills 内部直接把 cargo_* 写进 state.res，这里只留战报计数。
        //   第五参是打捞臂被动效率（1 代 data/cargo.js:539：×(1+Σeff)，上限 50%）。
        let cargoGot = 0;
        const Eng = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
        const Cargo = Eng ? Eng.Cargo : null;
        const Salvage = Eng ? Eng.Salvage : null;
        const Tch = Eng ? Eng.Tech : null;
        const salvageEff = (Salvage && Salvage.efficiencyOf) ? Salvage.efficiencyOf(state, nid) : 0;
        if (Cargo && Cargo.drawKills && r.kills) {
          // ★ 12-04 精英难度：货柜掉率同吃 drop ×1.2（第六参；1 代 cargo.js:537 同口径）
          // ★ 12-07 欠薪：物品掉率概率 ×0.5（第六参叠乘，与产出 ×0.5 为两个独立乘区）。
          // ★ 12-12：不再传 band —— 船级改由账本里的敌舰模板 key 直接查 1 代表，
          //   少一层「(band,kind) → 唯一模板」的反查（那层是折叠架构的权宜，多模板时会串档）。
          const wageDrop = Wg ? Wg.dropChanceMult(state) : 1;
          const got = Cargo.drawKills(state, Eng.Drones?.salvage(state,r) || r.kills, r.faction, Math.random, salvageEff,
            ((r.difficulty && r.difficulty.drop) ? r.difficulty.drop : 1) * wageDrop,
            (Tch && Tch.combatCargoBonus) ? Tch.combatCargoBonus(state) : 0);
          cargoGot = got.total || 0;
        }
        // ★ 2026-11-27 死亡空间密钥：据点精英/BOSS 按 1 代 ticketChances 各 5% 掉落。
        //   只从普通据点击坠产出（死亡空间内部不掉落，与 1 代 combat-render.js:1316 一致）。
        if (DS && DS.dropTickets && r.kills) {
          // ★ 12-04 精英难度：通行密钥同吃 drop ×1.2（第六参）
          // ★ 12-07 欠薪：物品掉率概率 ×0.5（第六参叠乘）。
          const wageDropTk = Wg ? Wg.dropChanceMult(state) : 1;
          const rareDropMult = Eng && Eng.AdFree && Eng.AdFree.perkMultiplier
            ? Eng.AdFree.perkMultiplier(state, "rareDrop") : 1;
          const tk = DS.dropTickets(state, r.kills, r.faction, r.band, Math.random,
            ((r.difficulty && r.difficulty.drop) ? r.difficulty.drop : 1) * wageDropTk, rareDropMult);
          if (tk > 0) {
            const bt = state.battles[nid] || (state.battles[nid] = { waves: 0, credits: 0, rep: 0, lastTs: 0 });
            bt.dsTickets = (bt.dsTickets || 0) + tk;
          }
        }
        // ★ 2026-11-27 打捞臂主动打捞：耗同位素 → 掉舰船组件（引擎/数值见 engine/salvage.js）
        //   与货柜并列、互不干扰：货柜是容器，组件是造船原料（本作 recipes.js 有真实消费点）。
        let salvaged = null;
        if (Salvage && Salvage.rollComponents && r.kills) {
          const rs = Salvage.rollComponents(state, nid, r.kills, r.faction, r.band, Math.random);
          if (rs && rs.ok) {
            let n = 0;
            for (const k in rs.parts) {
              state.res[k] = (state.res[k] || 0) + rs.parts[k];
              n += rs.parts[k];
            }
            rs.total = n;
            salvaged = rs;
          }
        }
        // 我方受击（离线同规则）：打到结构归零就当场撤离返港，下一 tick 进修复泊位
        // 返回值里的 layers 供下方防御经验按「实际掉血层数」加权（1 代每层各发一份）。
        // ★ 12-06：入参改传引擎的三层终值 r.hpAfter（分层真回血后，净效果不再是单一标量）。
        //   旧卫语句 `r.damage > 0` 会漏掉「伤害被维修完全抵掉、血条净涨」的那种 tick。
        let hitLayers = null;
        // ★ 12-06：优先走逐成员口径（每艘船各自血池，结构归零的成员单独撤离）
        if (r.unitsAfter) hitLayers = (applyCombatDamage(state, nid, { units: r.unitsAfter, before: r.hpAtStart }) || {}).layers;
        else if (r.hpAfter) hitLayers = (applyCombatDamage(state, nid, { hp: r.hpAfter }) || {}).layers;
        else if (r.damage > 0) hitLayers = (applyCombatDamage(state, nid, r.damage) || {}).layers;
        // 战斗经验：与死亡空间共用 grantCombatSkillXp（1 代副本战斗与普通战斗是同一条经验循环）
        // ★ 12-04：精英难度经验烈度透传（普通档 r.difficulty=null ⇒ ×1）
        grantCombatSkillXp(state, r, memberById, r.band, hitLayers, adMult, r.difficulty ? r.difficulty.xp : 1, nid);
        if (Npc && Npc.recordCombatResult) Npc.recordCombatResult(state, r, r.band || 1, nid, memberById);
        // 战报每 tick 刷新（含波内进度，供 UI 画编队血条）；只写标量，不拼字符串、不建数组
        const b = state.battles[nid] || (state.battles[nid] = { waves: 0, credits: 0, rep: 0, lastTs: 0 });
        b.waves += r.waves;
        b.credits += r.credits;
        b.rep += r.rep;
        if (cargoGot) b.cargo = (b.cargo || 0) + cargoGot;
        // 打捞臂战报：只写标量（与下方「只写标量、不建数组」同纪律），明细去仓库看
        if (salvaged) {
          b.parts = (b.parts || 0) + salvaged.total;
          b.isoSpent = (b.isoSpent || 0) + salvaged.isoSpent;
          b.salvageTier = Salvage ? Salvage.tierCn(salvaged.tier) : "";
        }
        if (r.waves > 0) b.lastTs = now;
        // ★ 2026-12-24：燃料耗尽停火时记标记，供战斗观测面板明示「燃料不足已停火」，
        //   避免玩家误判为战斗卡死；补足燃料后下一 tick 自动清 false 并继续。
        b.fuelStarved = !!r.fuelStarved;
        b.waveSec = r.waveSec;
        b.progress = r.progress;
        b.squadDps = r.squadDps;
        b.weaponDps = r.weaponDps;
        b.fleetDps = r.fleetDps;
        b.incomingDps = r.incomingDps;
        b.repairPerSec = r.repairPerSec;
        b.dmgReduction = r.dmgReduction;
        b.fleetHp = r.fleetHp;
        b.band = r.band;
        b.simmed = r.simmed;
        b.hits = r.hits;
        b.misses = r.misses;
        if (r.allDry) {
          noteCombatEndReason(state, nid, "ammo");
          saveBattleSnapshot(state, nid, now);
          resetWaveOf(state, nid);
          withdrawSquad(state, nid, "弹药耗尽，剿匪小队已撤离返港（保留已得战利品）。");
          delete state.battles[nid];
        }
        // ★ 2026-11-27 P3 战斗统计（1 代 statistics.combat 的本作子集）
        //   ⚠️ rounds 用「Σ 各节点 combatClears」重算而不是增量累加：
        //     折叠一次跨 k 轮、断弹重置、切节点都会让增量口径漂移，重算是唯一幂等的写法。
        const SC = (state.stats && state.stats.combat) ? state.stats.combat : null;
        if (SC) {
          SC.waves += Math.max(0, r.waves || 0);
          const curW = Math.round((state.combatWave && state.combatWave[nid]) || 1);
          if (curW > SC.maxWave) SC.maxWave = Math.min(20, curW);
          if (r.kills) {
            SC.bossKills += Math.max(0, Math.floor(r.kills.boss || 0));
            SC.eliteKills += Math.max(0, Math.floor(r.kills.elite || 0));
          }
          if (r.wiped) SC.defeats += 1;
          let rsum = 0;
          for (const cn in (state.combatClears || {})) rsum += Math.max(0, Number(state.combatClears[cn]) || 0);
          SC.rounds = Math.floor(rsum);
        }
      }
      // 战斗结束（节点已无参战成员）时清空「本场」战报与余量，但留一份上一场快照。
      // 面板只在「有存活 combat 成员」时才渲染，船被打穿/断弹撤离后 assignment 被清空 ⇒
      // 整块面板消失，玩家从头到尾看不到战斗详情。快照让面板在战斗结束后仍能显示最后战况。
      // ⚠️ 快照必须在 resetWaveOf（删 combatWavePlan/combatEnemies）之前取，否则丢最后一波编队。
      for (const k in state.battles) {
        if (combatNodes[k]) continue;
        saveBattleSnapshot(state, k, now);
        delete state.battles[k];
        resetWaveOf(state, k);
      }
      // 死亡空间的逐敌血量以 ds@星系ID 保存，参战名单只按星系ID索引。
      const activeBattle = key => {
        if (!key.startsWith("ds@")) return combatNodes[key];
        const nid = key.slice(3);
        return combatNodes[nid] && state.dsRuns?.[nid];
      };
      for (const k in state.combatWaveHp) { if (!activeBattle(k)) resetWaveOf(state, k); }
      if (state.combatEnemies) for (const k in state.combatEnemies) { if (!activeBattle(k)) resetWaveOf(state, k); }
    }

    // 0.5) 科技研究推进（单线队列，绝对时间戳 endsAt，离线同样完成）
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    if (Tech) {
      const researchStart = state.tech?.active?.startedAt;
      const done = Tech.advance(state, now);
      if (researchStart != null && stationWork) {
        // 连续排队的科技从上一项完工时接续；工时抵扣不会增加实际在岗时间。
        const finish = state.tech.active ? now : (done?.chained?.at(-1) || done)?.endedAt;
        stationWork.add(baseJobs?.stationedOfType?.(state,"invent"), researchStart, finish);
      }
      if (done && done.cycle) {
        // 循环研究：无上限，报「某线到 Lv.N」，不带编制那一行（与编制无关）
        pushReport(state, "循环研究完成 · " + done.def.name + " Lv." + done.level,
          [done.def.effect, "下一级耗时 ×1.1（研究槽位已空出）"]);
      } else if (done) {
        pushReport(state, "科技完成 · " + done.node.name,
          [done.node.desc || "", "编制上限现为 " + Tech.squadCapacity(state) + " 人/据点"].filter(Boolean));
      }
    }

    // 1) 燃料不自动回复（2026-11-27 定案）：删除原 FUEL_REGEN 每 tick 累加，唯一来源为制造车间制造。
    //    电容管理（capacitor）仍只降战斗/考古燃料消耗，见 Combat.advance / archaeologyFuelCost。

    // 1.5) 物流补偿累积（由 logistics 岗成员持续产生，软顶 70%）
    if (Logistics) Logistics.accumulate(state, dt);

    // 1.6) 行星采集设施（EVE 式收菜）：装置产缓冲 + 物流岗自动回收
    if (Sites && Sites.tick) Sites.tick(state, dt, output?.site, now);

    // 2) 成员连续产出 + 经验 + 事件
    // 1B-D5/D6：事件预算从「每次结算」改为「每个自然日」（状态里记账，重启/离线/在线同源）。
    // 掷骰次数不再受预算打断 —— 掷骰序号必须在线/离线同序，否则后续随机序列会分叉。
    // 用「首次结算锚点 + 24h 段号」而不是自然日：24h 窗口必然跨一次零点，
    // 自然日会让在线（逐分钟推进）与离线（一次推进）落在不同的预算日，再次破坏 parity。
    if (!state.eventBudgetDay || typeof state.eventBudgetDay.anchor !== "number") state.eventBudgetDay = { anchor: wallNow, day: 0, used: 0 };
    const __dayIdx = Math.floor(Math.max(0, wallNow - state.eventBudgetDay.anchor) / 86400000);
    if (state.eventBudgetDay.day !== __dayIdx) { state.eventBudgetDay.day = __dayIdx; state.eventBudgetDay.used = 0; }
    if (!state.eventMemberBudget || typeof state.eventMemberBudget !== "object") state.eventMemberBudget = {};
    const __dtBaseNow = now - dt * 1000;
    for (let mi = 0; mi < state.members.length; mi++) {
      const m = state.members[mi];
      if (m.destroyed || !m.assignment) continue;
      // 2026-12-15 离线跨志向门槛：按下一门槛切片结算（每片与原「一次小段结算」同式），
      //   切片尾 refreshGoals 刷新 goalXp，后续切片即自动获得新档奖励；无门槛时仍为单切片，行为不变。
      let __elapsed = 0, __sliceGuard = 0;
      while (__elapsed < dt && __sliceGuard++ < 128 && m.assignment && !m.destroyed) {
        const __rem = dt - __elapsed;
        if (!(__rem > 1e-12)) break;
        const __a0 = m.assignment;
        const __node = Data.StarMap.nodeById(state.starMap, __a0.nodeId);
        const __endNow = __dtBaseNow + (__elapsed + __rem) * 1000;
        let __cut = __rem;
        try {
          const c = nextGoalCut(state, m, __node, __rem, __endNow);
          if (c > 0 && c < __cut) __cut = c;
        } catch (e) { __cut = __rem; }
        if (!(__cut > 1e-9)) __cut = __rem;
        const __segNow = __dtBaseNow + (__elapsed + __cut) * 1000;
        {
          let dt = __cut;
          let now = __segNow;
          const a = m.assignment;
          const node = __node;
          // 人生志向归属（2026-12-15）：按实际在岗结算计工作秒 / 星域安等档 / 到访（不是下单即算）
          if (Npc && Npc.observeTick) Npc.observeTick(state, m, dt, node, now);
          // 物流效率（独立乘区）：远程派遣（采矿/行星开发）产出 × 此系数
      const effLogi = Logistics ? Logistics.jobEfficiency(state, a.nodeId) : 1;
      if (a.type === "mine" && node) {
        // 优先用星系内天体（belt）的 abundance 取矿；无 bodyId（旧档）回退节点 abundance
        const body = Dispatch.bodyById ? Dispatch.bodyById(state.starMap, a.nodeId, a.bodyId) : null;
        const ab = (body && body.abundance) ? body.abundance : node.abundance;
        // 目标矿：assignment.oreId 指定且在该带丰度 >0 才用之；丰度为 0（如高安高档矿）或越界则自动选最丰富。
        let ore = (a.oreId && ab[a.oreId] > 0) ? a.oreId : (Object.keys(ab).sort((x, y) => ab[y] - ab[x])[0] || Object.keys(node.abundance)[0]);
        const isGas = !!(Data.Resources && Data.Resources.GAS && Data.Resources.GAS[ore]);
        const isMoonOre = !!(Data.Resources && Data.Resources.MOON_ORE && Data.Resources.MOON_ORE[ore]);
        const isAsteroidOre = !!(Data.Resources && Data.Resources.ORE && Data.Resources.ORE[ore]);
        const abundanceBonus = isAsteroidOre && Tech && Tech.miningAbundanceBonus ? Tech.miningAbundanceBonus(state) : 0;
        const abv = (ab[ore] || 0) + abundanceBonus;
        const ym = (1+(m.mods?.[isGas?"gas":"ore"]||0)+(isMoonOre?m.mods?.moon||0:0)+(m.mods?.work||0)) * (m.mods?.yieldMult?.mine||1);
        // 装配加成（Phase 2）：气云与矿石走**不同乘区**，高槽采集器与低槽提升器叠加。
        //   气云 → gasEfficiency + gasLaserEfficiency
        //   矿石 → miningEfficiency + miningLaserEfficiency
        // 每成员每 tick 聚合一次（O(成员×槽位)，与离线时长无关，红线不破）。
        const ArchM = (window.NSK && window.NSK.Engine && window.NSK.Engine.Archaeology) || null;
        const fitB = (ArchM && ArchM.fittedBonuses) ? ArchM.fittedBonuses(m, state) : null;
        // 采气 / 采矿分流（2026-11-01 技能体系）：同一采矿派遣按目标矿种自动分派技能。
        // 判定用现成的 Data.Resources.GAS —— 与装配乘区用的是同一个标记，不另起一套判据。
        const mineKey = isGas ? "gas" : "mining";
        let fitEff = 1;
        if (fitB) {
          fitEff = isGas
            ? 1 + (fitB.gasEfficiency || 0) + (fitB.gasLaserEfficiency || 0)
            : 1 + (fitB.miningEfficiency || 0) + (fitB.miningLaserEfficiency || 0);
        }
        // 舰船工业加成：舰船基础采矿/采气效能与按工业舰级研究的专精，在独立乘区放大产出。
        // 普通战斗/考古舰无 bonuses 字段 → shipEff=1，零影响。
        let shipEff = 1;
        const mineShip = (Data && Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(m.shipId) : null;
        if (mineShip && mineShip.bonuses) {
          shipEff = isGas
            ? 1 + (mineShip.bonuses.gasLaserEfficiency || 0)
            : 1 + (mineShip.bonuses.miningLaserEfficiency || 0);
          // 工业舰级专精：采矿/采气作业舰与工业指挥舰分别读取对应系列。
          if (Tech && Tech.industrialShipEfficiencyMult) {
            shipEff *= Tech.industrialShipEfficiencyMult(state, mineShip.industrialClass, mineKey);
          }
        }
        // 增强剂（忠实 1 代）：采矿/气云速度与「翻倍概率」由全局 16 槽聚合。
        // 连续产出模型下，翻倍概率按期望值并入（×(1+chance)），避免离线大 dt 单次掷骰的剧烈波动。
        const Bm = (window.NSK && window.NSK.Engine && window.NSK.Engine.Booster) ? window.NSK.Engine.Booster : null;
        const bEff = Bm ? Bm.getEffectState(state) : null;
        const bSpeed = bEff ? (isGas ? bEff.gasSpeedMultiplier : bEff.miningSpeedMultiplier) : 1;
        const bDouble = bEff ? (isGas ? bEff.doubleGasChance : bEff.doubleMineralChance) : 0;
        // 植入体（2026-11-29，1 代 collect / doubleOutput 两类）：
        //   collect 采矿·采气增效 +3% → 独立乘区；
        //   doubleOutput 双生 4% 概率产出×2 → 与增强剂同口径按期望并入 ×(1+chance)。
        const ImpM = (window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) ? window.NSK.Engine.Implants : null;
        const impCollect = ImpM ? ImpM.collectMult(state, mineKey) : 1;
        const impDouble = ImpM ? ImpM.doubleChanceOf(state, mineKey) : 0;
        // 1 代主树补完·系统工程/采矿学（2026-11-30）：allMining + mining + gas 三键纯加法汇总，
        //   唯一乘子 1+Σ（1 代 core/research-state.js:418 口径，科研内部绝不复利）。矿/气共用同一乘子。
        const techMining = Tech ? Tech.allMiningMult(state) : 1;
        // 月岩深钻只作用于月矿，不放大普通矿石/气云；月矿本身仍吃通用采矿学加成。
        const moonMiningMult = isMoonOre && Tech ? 1 + Tech.bonusOfNode(state, "moon_deep", "moonMining") : 1;
        // 临时减益（碎石雨/海盗失败：采矿效率降低 20%，30min）：独立乘区，惰性判活。
        const debuffMult = debuffMultOf(state, m, "miningEff", now);
        // 星系采集光环按作业类型筛选：指挥舰可切换采矿/采气，同类型只取最高一艘。
        //   每成员每 tick 一次、成员数十级 ⇒ O(成员²) 常数级，§14.5「与离线时长无关」不破。
        const auraB = (Data && Data.Ships && Data.Ships.starMiningAuraOf) ? Data.Ships.starMiningAuraOf(state, a.nodeId, mineKey) : null;
        const auraMult = 1 + ((auraB && auraB.bonus) || 0);
        // 军团精通·资源开采：普通矿/气 +3%/级、勘测 +1%/级；月矿只吃深层开采 +4%/级；满级矿/气再乘富矿共鸣 1.10
        const MgMine = _Mastery();
        const mgKind = isMoonOre ? "moon" : (isGas ? "gas" : "ore");
        const mgYield = (MgMine && MgMine.miningYieldMult) ? MgMine.miningYieldMult(state, mgKind) : 1;
        // 单人基准速度 = 1/COLLECT_SEC[ore]（1 代 baseTime 倒数，逐矿种/气种/月矿种对齐）；
        // 丰度 abv 是独立乘区，不参与基准速度的定义。
        const y = (1 / collectSecOf(ore)) * (1+Data.Ships.hullBonus(state,isGas?"gas":"mine")) * skillBonusOf(state, m, mineKey) * abv * dt * ym * effLogi * fitEff * shipEff * bSpeed * (1 + bDouble + impDouble) * impCollect * techMining * moonMiningMult * adMult * debuffMult * auraMult * wageOut * mgYield;
        state.res[ore] = (state.res[ore] || 0) + y;
        output?.mine?.(m, ore, y);
        // 第五轮矿业公会专项委托（2026-12-16）：只认主矿实际入库这一行。
        //   grantMiningYield（事件奖励 N 分钟产量）不调用本钩子；伴生矿 / 气 / 月矿 / 购买 / 返料也不走这里。
        {
          const MGC = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
            ? window.NSK.Engine.MiningGuildContract : null;
          if (Object.hasOwn(window.NSK.Data.Resources.ORE,ore)) window.NSK.Engine.DailyContracts?.record(state,"ore",y);
          if (MGC && typeof MGC.recordMining === "function") MGC.recordMining(state, ore, y);
        }
        achievements?.mine(state,ore,y,isGas);
        // 军团精通·伴生矿脉：普通矿石（非气/非月矿）最终主矿 8% 额外同阶映射矿（不扣主产、不递归、无经验/进度）
        if (isAsteroidOre && MgMine && MgMine.companionActive && MgMine.companionActive(state)) {
          const extra = MgMine.companionAdd(state, ore, y);
          if (extra > 0) output?.mine?.(m, MgMine.COMPANION_MAP[ore], extra, true);
        }
        if (y > 0) {
          const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm) {
            const keys = { fe_ore: "industryore1", ni_ore: "industryore2", bo_ore: "industryore3", mx_ore: "industryore4", crude_fullerene: "industrygas1", he_gas: "industrygas2", stable_fullerene: "industrygas3", hy_gas: "industrygas4" };
            if (keys[ore]) Tm.record(state, keys[ore], y);
            if (auraB && auraB.bonus > 0) Tm.record(state, "industrialAura", 1);
          }
        }
        // 新手任务·采矿（2026-12-08）：真实采矿产出直接记进度，离线大 dt 也只调用一次 O(1)。
        // 只认基准矿 fe_ore；伴生矿奖励不算「采集 10 个铁硅原矿」的任务量。
        if (ore === "fe_ore" && y > 0) {
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm) {
            const got = Math.min(10, Tm.valueOf(state, "ore") + y);
            Tm.note(state, "ore", "已采集 " + Math.floor(got) + " / 10 个铁硅原矿");
            Tm.record(state, "ore", y);
          }
        }
        // 记下此刻每秒产量与矿种，供事件奖励「N 分钟开采量」直接兑现（O(1)，不重推 abundance）。
        if (dt > 0) { m.lastMineRate = y / dt; m.lastMineOre = ore; }
        // 采集节拍（2026-12-08）：本作矿/气是连续产出，没有 1 代那种离散激光周期。
        // 这里维护一个 0→1 名义周期累加器，只给「成员动态」抽屉的进度条一个真实随作业推进的读数，
        // 不参与产出 / RNG / 经验任何计算（与 richProgress / impProgress 的掷骰累加器彻底分离）。
        // 2026-12-17：时长改为该资源 1 代 baseTime（COLLECT_SEC），与伴生矿名义周期同源；
        // 跨 tick / 离线都靠余数续攒。
        {
          const MINE_T = collectSecOf(ore);
          const accC = (a.mineCycleProgress || 0) + dt / MINE_T;
          a.mineCycleProgress = accC - Math.floor(accC);
        }
        m.skills[mineKey] = (m.skills[mineKey] || 0) + miningXpRate(node, isGas) * dt * passionMult(m, mineKey) * xpMultOf(state, m, mineKey);

        // ★ 伴生矿/气 rig（1 代 miningRichChance/gasRichChance，2026-11-28 移植）
        //   1 代是离散周期制（每 baseTime 掷一次骰，命中发 qty 基准矿）；本作连续产出，
        //   故用累加器「假装离散」：每攒满一个名义周期 T 记一次骰机会。
        //   · 在线（单 tick 跨 <2 周期）：逐周期确定性掷骰，保留随机惊喜。
        //   · 离线（单 tick 跨 ≥2 周期）：直接发期望 n×chance×qty，O(1) 一次乘法不循环——
        //     离线可封顶 24h（5760 周期），逐周期掷骰会破坏 §14.5「与离线时长无关」红线。
        //   两者同均值、仅方差不同（用户 2026-11-28 拍板 A 方案）。
        //   奖励独立发放：不进任何乘区、不吃双倍/脑插、不给 XP（1 代 production.js:1000 同口径）。
        const richGearChance = fitB ? (Number(fitB[isGas ? "gasRichChance" : "miningRichChance"]) || 0) : 0;
        const richTechChance = (!isMoonOre && Tech)
          ? Tech.bonusOfNode(state, isGas ? "gas_survey" : "mining_survey", isGas ? "gasRichChance" : "miningRichChance")
          : 0;
        const richChance = Math.max(0, Math.min(1, richGearChance + richTechChance + (isGas?0:m.mods?.rich||0)));
        if (richChance > 0) {
          const RICH_SEC = collectSecOf(ore);  // 2026-12-17：1 代按当前区域 baseTime 掷骰（production.js:1001,1016）
          const richQty = Math.max(1, Math.round(RICH_SEC / (isGas ? 22.5 : 15)));
          const acc = (a.richProgress || 0) + dt / RICH_SEC;
          const n = Math.floor(acc);
          a.richProgress = acc - n;            // 保留余数，跨 tick 续攒
          if (n > 0) {
            const bonusRes = isGas ? "crude_fullerene" : "fe_ore";  // 基准矿（resources.js:32,43）
            if (n >= 2) {
              // 离线大步：期望一次发清，O(1)，与 dt 大小无关
              state.res[bonusRes] = (state.res[bonusRes] || 0) + n * richQty * richChance;
            } else {
              // 在线小步：确定性掷骰，种子 = rngSeed ^ 语义盐 ^ richCounter++
              state.richCounter = (state.richCounter || 0) + 1;
              const rng = deriveRng(state, 0x518C, state.richCounter);
              if (rng() < richChance) state.res[bonusRes] = (state.res[bonusRes] || 0) + richQty;
            }
          }
        }
        // 植入体掉落（2026-11-29，1 代 implants.js:438-445）：
        //   p = (baseTime / REF) / DROP_INV（基准区 ≈ 1.09e-6，满装单枚 ~24~31h）。
        //   与伴生矿同口径：名义周期累加器 —— 在线逐周期确定性掷骰、离线按期望 O(1) 一次发清。
        //   已拥有的脑插不再进池（1 代重复脑插转提取剂，本作提取剂延后 → 直接不掷，避免白给）。
        const IMPL = (window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) ? window.NSK.Engine.Implants : null;
        if (IMPL && IMPL.missingOfSource && IMPL.missingOfSource(state, isGas ? "gas" : "mining").length > 0) {
          const act = isGas ? "gas" : "mining";
          const IMP_T = isGas ? 22.5 : 15;
          const impP = IMPL.miningDropChance(IMP_T, act);
          const accI = (a.impProgress || 0) + dt / IMP_T;
          const nI = Math.floor(accI);
          a.impProgress = accI - nI;
          if (nI > 0 && impP > 0) {
            state.impCounter = (state.impCounter || 0) + 1;
            if (nI >= 2) {
              // 离线大步：n×p 的期望拆成整数部分 + 小数部分一次掷骰（与逐次掷骰同均值）
              const exp = nI * impP;
              let k = Math.floor(exp);
              if (deriveRng(state, 0x494D, state.impCounter)() < (exp - k)) k += 1;
              for (let i = 0; i < k; i++) IMPL.rollDrop(state, act, 1, () => 0);
            } else {
              IMPL.rollDrop(state, act, impP, deriveRng(state, 0x494D, state.impCounter));
            }
          }
        }
      } else if (a.type === "explore" && node) {
        // 残骸场考古周期：统一走 archaeologyPeriod()（浮层预览同一公式，避免两处漂移）。
        const Arch = (window.NSK && window.NSK.Engine && window.NSK.Engine.Archaeology) || null;
        const ebody = Dispatch.bodyById ? Dispatch.bodyById(state.starMap, a.nodeId, a.bodyId) : null;
        let probe = ebody?.kind === "derelict" ? Arch?.selectedProbeOf?.(state) : null;
        let period = archaeologyPeriod(state, m, a.nodeId, ebody && ebody.band, probe);
        a.exploreProgress += dt / period;
        if (ebody && ebody.kind === "derelict") {
          // —— 残骸场考古（焦点自选）：每个遗址周期按焦点算成功率/掉落/反噬（含船体损伤）——
          // 1 代 fidelity：经验按「每次成功解析周期」发固定 xp（ARCH_XP_BY_BAND[band]，1 代 site.xp 真值），
          // 不再连续 ×dt。band 1–5 = 遗址档位 I–V。失败（反噬）不发经验，与 1 代 if(success) 块一致。
          // while 补齐长 dt（在线逐 tick / 离线一次）下漏算的周期，保证在线/离线 parity；
          // 此前 if 单发会在离线大 dt 丢失其余周期，导致离线考古经验/掉落严重亏欠。
          // 安全上限 2000 次防止极端时长下的意外长循环（远小于 MAX_OFFLINE/period≈720）。
          // 阵亡（m.destroyed）立即停后续周期；report 由 pushReport 封顶 30 条，无刷屏风险。
          if (a.exploreProgress >= 1) {
            const focus = a.focus || "salvage";
            // 成员装配在一次结算内不变：fittedBonuses 提到循环外算一次，循环内复用（离线大批量结算性能）。
            // 成功率仍每周期按当前技能重算（cycle 内 successChance 读 m.skills.archaeology），保 1 代保真。
            const fit = Arch ? Arch.fittedBonuses(m, state) : null;
            let guard = 0;
            while (a.exploreProgress >= 1 && guard < 2000) {
              guard++;
              // 考古燃料扣减（对回 1 代 getArchaeologyFuelCostState：每成功解析周期扣 baseFuel×效率×电容折扣；
              //   不足则本周期不推进，保留进度待下 tick 重试）。后两项效率暂无字段 → 1.0 占位，留接口。
              const fuelPool = (state.base && typeof state.base.fuel === "number") ? state.base.fuel : 0;
              const fuelCost = archaeologyFuelCost(state, m, ebody.band, period);
              // 缺物资只保留已完成的一轮，避免补货后瞬间结算停工期间的周期。
              if (fuelPool < fuelCost) { a.exploreProgress = 1; break; }
              // ★ S3 探针门禁：预检库存，缺货则本周期不推进（1 代「照搬停摆」）。
              //   必须在扣燃料/扣进度**之前**判定，否则停摆会白烧燃料和进度。
              //   cycle 内部还会真扣（含节省累计器），这里预检只是提前 break。
              if (Arch && Arch.selectedProbeOf) {
                const pc = Arch.probeCostState(state);
                if (pc.charged >= 0.5 && !Arch.selectedProbeOf(state)) { a.exploreProgress = 1; break; }
              }
              _setFuel(state, fuelPool - fuelCost);
              a.exploreProgress -= 1;
              if (!Arch) break;
              const res = Arch.cycle(state, m, ebody, focus, fit);
              // 探针停摆（cycle 内二次判定，double-check）：撤销进度并退还本周期燃料
              if (res.probeBlocked) { a.exploreProgress = 1; _setFuel(state, fuelPool); break; }
              achievements?.scan(state,ebody,res,wageOut);
              if (res.drops.credits) state.res.credits = (state.res.credits || 0) + res.drops.credits * wageOut;
              if (res.drops.bp) state.res.bp = (state.res.bp || 0) + res.drops.bp * wageOut;
              if (res.drops.rep) state.res.lp = (state.res.lp || 0) + res.drops.rep * wageOut;
              if (res.success) {
                const band = ebody.band || 1;
                // 记录 Band 3 成功解析次数，接取许可前的成功也计入。
                window.NSK.Engine.DailyContracts?.record(state,"scan",1,a.nodeId+"/"+a.bodyId);
                if (Number(band) === 3) state.archBand3Success = (Number(state.archBand3Success) || 0) + 1;
                // ★ S4 dataarch 科技（1 代 archExp 组）：考古经验 ×(1+Σ archExp)
                m.skills.archaeology = (m.skills.archaeology || 0)
                  + archXpForBand(band) * passionMult(m, "archaeology") * xpMultOf(state, m, "archaeology")
                  * (Arch && Arch.archExpMult ? Arch.archExpMult(state) : 1);
                // 植入体·考古成功掉落（2026-11-29，1 代 `archaeology:success` 事件监听 4 枚）：
                // 每个成功周期掷一次，确定性种子（archCounter 派生），在线逐周期 / 离线逐周期同核。
                let cosmicId = null;
                if (ImplantsRef && ImplantsRef.missingOfSource && ImplantsRef.missingOfSource(state, "archaeology").length > 0) {
                  state.archImpCounter = (state.archImpCounter || 0) + 1;
                  const _MgCos = _Mastery();
                  const _cosChance = ImplantsRef.DROP_ARCH_PER_SUCCESS * ((_MgCos && _MgCos.cosmicMult) ? _MgCos.cosmicMult(state) : 1);
                  cosmicId = ImplantsRef.rollDrop(state, "archaeology", _cosChance,
                    deriveRng(state, 0x4152, state.archImpCounter));
                }
                // 人生志向归属（2026-12-15）：本次成功次数 / Band≥3 / 奇珍发现归本人
                if (Npc && Npc.recordArchResult) Npc.recordArchResult(state, m, band, cosmicId);
              }
              pushReport(state, "考古 · " + Data.Archaeology.profileById(focus).name, res.lines);
              // ★ 1 代考古干扰锁站（archaeology.js:310-317 / tick.js:602-603）：失败但舰未毁 ⇒ 锁站
              //   max(3, round(周期×0.15×(1−减免))) 秒。本作无 site.time，用 archaeologyPeriod() 代；
              //   减免取 rig 的 archaeologyInterferenceReduction（封顶 0.90）。O(1) 折算：进度压为负值，
              //   后续 dt 先填平负段才推进下一周期（等价 1 代时间戳门禁，与离线时长无关）。
              if (!res.success && !m.destroyed) {
                const red = Math.max(0, Math.min(0.90, (fit && fit.archaeologyInterferenceReduction) || 0));
                const sec = Math.max(3, Math.round(period * 0.15 * (1 - red)));
                // ★ 1 代原式（archaeology.js:1681）：失败只把「下次扫描时间」推迟 sec 秒，
                //   不抹掉已攒的进度。旧写法 `= -sec/period` 会把离线一次 dt 里剩余的所有周期
                //   清零（在线逐 tick 只丢 ~0，离线丢几十个）→ 在线/离线 parity 断裂。
                //   改为从当前剩余进度里扣 sec/period，且不 break —— 攒着的后续周期照常消费，
                //   等价于 1 代 nextScanAt += sec 后继续按时间戳推进。
                a.exploreProgress -= sec / period;
                if (state.archaeology) state.archaeology.interferenceUntil = now + sec * 1000;
              }
              if (m.destroyed) { a.exploreProgress = 0; break; }
              // 换探针时按剩余秒数（含失败干扰）换算进度，避免整段离线时间沿用首支加成。
              const nextProbe = Arch.selectedProbeOf(state);
              if (nextProbe?.cycleReduction !== probe?.cycleReduction) {
                const nextPeriod = archaeologyPeriod(state, m, a.nodeId, ebody.band, nextProbe);
                a.exploreProgress *= period / nextPeriod;
                period = nextPeriod;
              }
              probe = nextProbe;
            }
          }
        } else {
          // —— 旧逻辑：行星勘探 = 扫图发现新节点（UI 已下线，仅存量行星 explorer 兼容）——
          // 2026-11-01：不再增长任何技能。原 scanning 技能已并入 gas（气体采集），
          // 但「扫图发现节点」不是采气，塞给它等于语义污染；这条分支本就已下线，不配发经验。
          if (a.exploreProgress >= 1) {
            a.exploreProgress = 0;
            const adj = Data.StarMap.adjacency(state.starMap)[a.nodeId] || [];
            const hidden = adj.map(e => Data.StarMap.nodeById(state.starMap, e.to)).filter(n => n && !n.discovered);
            if (hidden.length) {
              state.exploreCounter = (state.exploreCounter || 0) + 1;
              const er = deriveRng(state, 0xED11, state.exploreCounter);
              const t = hidden[Math.floor(er() * hidden.length)];
              t.discovered = true; state.starMap.discovered.push(t.id);
              pushReport(state, "星图发现", [m.name + " 在「" + node.name + "」侦测到新节点：「" + t.name + "」"]);
            }
          }
        }
      } else if (a.type === "train") {
        // 演训 = 主动技能训练，增长所选技能。白名单校验：旧存档里可能写着已删除的键（command 等），
        // 直接当键名用会给一个不存在的技能发经验（白算），落到 combatLaser 更安全。
        // 门禁用「键真实存在于 m.skills（12 项）」而非 XP_RATE —— 采矿/采气经验已改查表，
        // 从 XP_RATE 移除后若仍用 XP_RATE 当门禁，演训舱选采矿/采气训练会静默落空（2026-11-03 回归）。
        const sk = (a.trainSkill && m.skills && m.skills[a.trainSkill] !== undefined) ? a.trainSkill : "combatLaser";
        m.skills[sk] = (m.skills[sk] || 0) + XP_RATE.train * dt * passionMult(m, sk) * xpMultOf(state, m, sk, true);
      } else if (a.type === "logistics") {
        // 物流岗：原地累积物流补偿（见 Logistics.accumulate），并训练「驾驶」技能——
        // 1 代 piloting 既降战斗受伤（闪避 +1/级）又统管物流效率，故双路涨经验（战斗块 + 本岗）。
        m.skills.piloting = (m.skills.piloting || 0) + XP_RATE.piloting * dt * passionMult(m, "piloting") * xpMultOf(state, m, "piloting");
      } else if (a.type === "station") {
        // 驻舱（2026-11-01，用户定「驻舱不涨技能」）：**只有演训舱按时间涨经验** ——
        // 全游戏唯一「不产出也涨」的通道，玩家付的是一个人力。
        // 其余舱段（精炼环/总装船坞/科研舱/指挥塔/仓储/能源）驻着**不涨**：
        // 工业经验只在「真的产出一批」时结算（见 production.js → Settle.grantBatchXp）。
        // ★ 2026-12-07 破例：舰队泊位两个岗位按各自技能涨经验 —— 物流补偿额度由驾驶决定、
        //   燃料折减由制造决定；若驻泊位不长技能，新人会永远停在 L1，机制死锁。
        if (a.slotType === "dock") {
          const sk = (a.duty === "logistics") ? "piloting" : "manufacture";
          // 2026-12-14 v6：舰队泊位通用效果 —— 双岗经验 ×1.2（修复/燃料/补偿数值不动）
          const MEd = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
          const meDockXp = (MEd && MEd.dockJobXpMult) ? MEd.dockJobXpMult(state) : 1;
          if (m.skills && m.skills[sk] !== undefined) {
            m.skills[sk] = (m.skills[sk] || 0) + XP_RATE[sk] * dt * passionMult(m, sk) * xpMultOf(state, m, sk) * meDockXp;
          }
        } else if (a.slotType === "habitat" && a.trainSkill && a.trainSkill !== "train" && m.skills && m.skills[a.trainSkill] !== undefined) {
          const sk = a.trainSkill;
          // 开罗化成套「指挥演训所」：演训经验 ×组合乘区（运行时生效，不烘进队列）。
          const BX = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : (typeof Base !== "undefined" ? Base : null);
          const comboXp = (BX && BX.comboXpMult) ? BX.comboXpMult(state) : 1;
          // 2026-12-05 深空研究院「研习型演训舱」：按时间训练的经验也吃 +15%/级。
          const EX = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
          const meXp = (EX && EX.xpMultOfMember) ? EX.xpMultOfMember(state, m, sk) : 1;
          // 2026-12-14 v6：演训舱通用效果 —— 演训经验 +20%（与研习型 +15% 相乘）
          const meHabXp = (EX && EX.habitatXpMult) ? EX.habitatXpMult(state) : 1;
          m.skills[sk] = (m.skills[sk] || 0) + XP_RATE.train * dt * passionMult(m, sk) * xpMultOf(state, m, sk, true) * comboXp * meXp * meHabXp * (1+(m.mods?.train||0)+(m.mods?.work||0)) * (globalThis.window?.NSK?.Engine?.Base?.boost?.(state,"habitat",a.slotId)||1);
        }
      }

      // 预约事件到期转待决（废弃海盗补给站-2 等）
      processScheduledEvents(state, now);

      // 活动事件 roll（六类 MVP 工作 + 演训/行星开发/物流）
      // 1B-D5/D6：预算按「成员×日」计，不按调用次数；掷骰循环与预算解耦，
      // 预算耗尽仍照常推进 rollIndex ⇒ 在线/离线命中同一批事件。
      let memberBudgetUsed = 0;
      if (Narrative && Narrative.pick) {
        const mb = state.eventMemberBudget[m.id] || (state.eventMemberBudget[m.id] = { day: __dayIdx, used: 0 });
        if (mb.day !== __dayIdx) { mb.day = __dayIdx; mb.used = 0; }
        memberBudgetUsed = mb.used;
        // 存档只应保留不足一轮的秒数。避免字符串拼接或异常累计值让 rolls-- 无法前进。
        const carry = Number(a.eventRoll);
        a.eventRoll = (Number.isFinite(carry) && carry > 0 ? carry % EVENT_INTERVAL : 0) + dt;
        let rolls = Math.floor(a.eventRoll / EVENT_INTERVAL);
        if (rolls > 0) {
          a.eventRoll -= rolls * EVENT_INTERVAL;
          // 12-02：采气从 mine 事件池分出独立 gas 池。判定沿用本 tick 产出循环刚写好的
          // lastMineOre（见上方 a.type==="mine" 分支），气体资源用 Resources.GAS 现成标记，
          // 不另起一套判据、不改 assignment.type（存档/派遣/UI 零改动）。
          // 12-03：驻舱（精炼/制造/发明）走 slotType → 事件池映射，见 STATION_EVENT_POOL 注释。
          const act = (a.type === "mine" && m.lastMineOre && Data.Resources
            && Data.Resources.GAS && Data.Resources.GAS[m.lastMineOre])
            ? "gas"
            : (a.type === "station" ? (STATION_EVENT_POOL[a.slotType || a.slotId] || a.type) : a.type); // mine/gas / explore / combat / refine / manufacture / invent / train / develop / logistics
          let rollIdx = a.rollIndex || 0;
          while (rolls-- > 0) {
            const er = deriveRng(state, 0xA11E + mi, rollIdx++);
            if (er() >= EVENT_HIT_CHANCE) continue; // 3% 命中门（消耗一次 rng，保持确定性）
            if (memberBudgetUsed >= MAX_EVENTS_PER_MEMBER_PER_DAY) continue; // 该成员今日已出事件：掷骰照常推进
            const ev = Narrative.pick(act, er, state, m);
            if (ev) {
              // 1B：flavor（无选项）即时结算；choice/chain 入待决队列，等玩家在日报页选择。
              // 只有真正发出/入队才扣预算、写冷却；入队失败（队列满）时不占预算，可下次重来。
              let placed = false;
              if (ev.kind === "flavor" || !(ev.options && ev.options.length)) {
                Narrative.applyEvent(state, ev, m);
                placed = true;
              } else {
                placed = enqueuePending(state, ev, m.id, now);
              }
              if (placed) {
                if (Narrative.markFired) Narrative.markFired(state, ev, m);
                state.eventMemberBudget[m.id].used = ++memberBudgetUsed;
                state.eventBudgetDay.used = (Number(state.eventBudgetDay.used) || 0) + 1;
                events.push(ev);
              }
            }
          }
          a.rollIndex = rollIdx;
        }
      }

      // 行为里程碑检查（仅对在岗成员；幂等，已得不再发）
      if (Npc && Npc.refreshGoals) Npc.refreshGoals(state, m);
      if (Npc && Npc.checkMilestones) Npc.checkMilestones(state, m);
        }
        __elapsed += __cut;
        if (__elapsed > dt - 1e-9) __elapsed = dt;
      }
    }

    // 3) 工业批次
    const batchLog = Production.processWithFuel(state, now, dt, stationWork?.add);
    stationWork?.commit();
    produced.push(...batchLog);
    // 精通点不再按工业批次发放（旧版 M.award 已移除；来源仅成就/核心/许可/崇拜/觉醒）
    // ★ 2026-11-30 一体化造船协议：工业批次结算后再推进一步作业（缺件制造→齐了总装）。
    //   放 processAll 之后，本 tick 到账的部件下一 tick 立即被重算为已齐，不会多吃一轮。
    const RP = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ResearchProtocols : null;
    if (RP && RP.advanceIntship) {
      const intshipLog = RP.advanceIntship(state, now);
      for (const a of intshipLog) produced.push({ out: a.action === "assembly" ? a.shipId : a.componentId, qty: 1, protocol: "intship" });
    }

    // 3.5) 全局世界事件（Layer B）：独立世界时钟，不依赖成员在岗（2A 原型）
    const WE = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.WorldEvents : null;
    if (WE && WE.tick) WE.tick(state, now);

    // 4) 势力刷新（rng 内部派生，见 faction.js）
    Faction.refreshFactions(state, now);

    // 人生志向自动完成（2026-12-15，含未在岗成员；3/3 觉醒潜能在 refreshHpCaps 之前生效，
    //   上限增量由 noFillCap 排除 ⇒ 三防变化不免费回血）
    if (Npc && Npc.refreshAll) Npc.refreshAll(state);

    // 防御技能容量刷新（放在经验发放之后：本 tick 涨的 defense 等级立刻体现在上限上）
    refreshHpCaps(state);

    // 植入体里程碑（2026-11-29）：任一成员任一技能到 L100 自动激活对应脑插。
    // 幂等（已拥有直接跳过），放在经验发放之后才能「本 tick 刚满级就立刻生效」。
    // 代价：每 tick 遍历 成员×4技能 的整数比较，量级 = 几十次，可忽略。
    if (ImplantsRef && ImplantsRef.reconcile) {
      const newly = ImplantsRef.reconcile(state);
      if (newly && newly.length) {
        for (const iid of newly) {
          const d = (window.NSK && window.NSK.Data && window.NSK.Data.Implants) ? window.NSK.Data.Implants : null;
          const def = d ? d.byId(iid) : null;
          events.push({ type: "implant", id: iid, name: def ? def.name : iid, desc: def ? def.desc : "" });
        }
      }
    }

    if (GT && GT.checkpoint) GT.checkpoint(state, wallNow, now);
    else state.lastSeen = wallNow;
    advanceRoute(state, wallNow);
    if (end === wallNow) rental?.expire(state, wallNow);
    if (achievements) {
      if (away && raw > 28800) achievements.mark(state,"H15");
      if (away && (produced.some(x => !x.protocol && x.ok !== false && x.qty !== 0) || Object.keys(state.res).some(k => state.res[k] > (away[k] || 0)))) achievements.mark(state,"J03");
      achievements.tick(state,now);
    }
    // 12-22 离线归来报告：从快照 diff 出净获得/净消耗（1 代 showOfflineToast 同口径：
    //   物品来自库存快照差，不是各系统报数相加），战斗汇总取 stats 增量。
    let report = null;
    if (reportBase) {
      const gained = [], consumed = [];
      const keys = new Set([...Object.keys(reportBase.res), ...Object.keys(state.res || {})]);
      for (const k of keys) {
        if (k === "credits" || k === "lp") continue; // 星币/功勋走战斗汇总，不重复列
        const d = (Number(state.res[k]) || 0) - (Number(reportBase.res[k]) || 0);
        if (Math.abs(d) < 1e-6) continue;
        (d > 0 ? gained : consumed).push({ key: k, qty: Math.abs(d) });
      }
      const cs = (state.stats && state.stats.combat) || {}, cb = reportBase.stats.combat;
      const ds = (state.stats && state.stats.deathspace) || {}, db = reportBase.stats.deathspace;
      const combat = {
        waves: Math.max(0, (cs.waves || 0) - (cb.waves || 0)),
        kills: Math.max(0, ((cs.bossKills || 0) + (cs.eliteKills || 0)) - ((cb.bossKills || 0) + (cb.eliteKills || 0))),
        clears: Math.max(0, (cs.rounds || 0) - (cb.rounds || 0)),
        dsClears: Math.max(0, (ds.clears || 0) - (db.clears || 0)),
        defeats: Math.max(0, (cs.defeats || 0) - (cb.defeats || 0)),
        maxWave: cs.maxWave || 0,
        stopReason: null,
      };
      // 撤离原因：本次 settle 新写的优先，其次结算前快照里还没被清理的。
      combat.stopReason = (() => {
        const nowEnd = state.combatEndReason || {};
        for (const nid in nowEnd) if (nowEnd[nid]) return nowEnd[nid];
        for (const nid in reportBase.combatEnd) if (reportBase.combatEnd[nid]) return reportBase.combatEnd[nid];
        for (const nid in reportBase.lastBattles) if (reportBase.lastBattles[nid]) return reportBase.lastBattles[nid];
        return null;
      })();
      // gains：工业按本 tick 真实生产日志计数；采矿/采气/冶炼是连续产出（没有离散批次），
      //   按库存净增的资源键归因（1 代 showOfflineToast 的 8 计数器口径，单位「类」而非「次」）。
      const gainMap = {};
      for (const x of produced) {
        if (!x || !(x.qty > 0)) continue;
        const t = x.outType || "";
        const k = t === "equipment" ? "equip" : t === "probe" ? "probe" : t === "ammoStack" ? "ammo"
          : t === "fuel" ? "fuel" : t === "study" ? "study" : "industry";
        gainMap[k] = (gainMap[k] || 0) + 1;
      }
      // 连续产出归因：矿石/气体/合金按资源键归类，只计本次净增的类别数。
      for (const x of gained) {
        const k = String(x.key || "");
        if (/alloy$/.test(k)) gainMap.smelt = (gainMap.smelt || 0) + 1;
        else if (/fullerene|_gas$|^gas_/.test(k)) gainMap.gas = (gainMap.gas || 0) + 1;
        else if (/_ore$|^ore_/.test(k)) gainMap.mining = (gainMap.mining || 0) + 1;
      }
      if (combat.waves > 0) gainMap.combat = combat.waves;
      if (combat.dsClears > 0) gainMap.deathspace = combat.dsClears;
      report = {
        seconds: totalDt,
        rawSeconds: raw,
        capped: raw > totalDt + 1e-6,
        gained: gained,
        consumed: consumed,
        combat: combat,
        gains: gainMap,
        produced: produced.filter(x => x && x.qty > 0).map(x => ({ out: x.out, qty: x.qty, outType: x.outType || "" })),
      };
    }
    return { dt: totalDt, produced: produced, events: events, report: report };
  }

  // 兼容旧调用：事件结算统一委托 Narrative（已修复「顶层 skillKey/skill 不生效」的历史 bug）
  function applyEvent(state, ev, member) {
    if (Narrative && Narrative.applyEvent) Narrative.applyEvent(state, ev, member);
  }

  // 批次经验（production.js 在「一批真的产出」时调用）——这才是 1 代「真正使用才涨」的工业侧口径。
  // 入参 xpAmount 已是「每批完整经验」（配方/舰船/装备自带的 xp，或旧逻辑 速率×时长×BATCH_XP_RATIO 的回退值），
  // 这里只叠加激情(passion)/词条(xpMult)乘区，不再内部乘 XP_RATE —— 配方 xp 本身就是 1 代移植真值（终值）。
  // 2026-11-08 科研经验四路全部定稿后，本常量**不再被任何正常队列使用**：
  // 精炼/制造/装备/整船/增强剂/发明(含 inv_bp) 均逐配方显式配 xp。
  // 保留仅为旧档里缺字段的异形队列项不至于拿 0 经验；探针 G 组断言正常路径命中 0 次。
  const BATCH_XP_RATIO = 0.5;
  function grantBatchXp(state, m, key, xpAmount) {
    if (!m || !key || key === "train" || !XP_RATE[key]) return 0;
    const gain = (xpAmount || 0);
    if (!m.skills) m.skills = {};
    // ★ 2026-12-06：返回**实际写入量**（含激情/词条乘区），供战斗日志记账。
    //   此前返回乘区前的 gain，只有「这批发了多少」的语义，日志显示会与真实技能条对不上。
    //   其它调用方均不接返回值，改口径无副作用。
    const actual = gain * passionMult(m, key) * xpMultOf(state, m, key);
    m.skills[key] = (m.skills[key] || 0) + actual;
    return actual;
  }

  // 解析某队列项每批应得经验：优先用配方/舰船/装备自带的 xp（1 代移植真值，已是「每批完整经验」）。
  // 2026-11-08：精炼/发明/增强剂/整船亦已全部补齐显式 xp，回退分支仅为兼容兜底。
  function recipeBatchXp(state, queueType, it) {
    const Data = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const Base = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    const skill = (Base && Base.QUEUE_SKILL && queueType) ? Base.QUEUE_SKILL[queueType] : null;
    let rxp = null;
    if (Data) {
      if (queueType === "smelt") {
        // 精炼对回 1 代：配方自带 xp（= 1 代 SMELTING_RECIPES.baseXP 真值），逐批定值，不再用 XP_RATE.refine×dur×0.5 占位。
        const r = (Data.Recipes && Data.Recipes.SMELT) ? Data.Recipes.SMELT.find(x => x.id === it.recipeId) : null;
        rxp = r ? r.xp : null;
      } else if (queueType === "manufacture") {
        // 燃料单元占同一总装队列，但配方表不同（1 代 fuel_t1/t2/t3 真值 xp）
        const r = Data.Recipes.COMPONENT.find(x => x.id === it.recipeId)
          || ((Data.Recipes.FUEL || []).find(x => x.id === it.recipeId));
        rxp = r ? r.xp : null;
      } else if (queueType === "equip") {
        // 装备工程产线：装备（xp 在 equipment 表）；2026-12-06 弹药迁入本队列，
        // 配方自带 xp（8/24），必须显式查表，否则会退化成回退公式，与配方真值不一致。
        // ⚠️ 燃料（FUEL）历史上未纳入本分支、一直走回退公式，属既有口径，本轮不动。
        const Eqm = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(it.recipeId) : null;
        const Am = (Data.Recipes && Data.Recipes.AMMO) ? Data.Recipes.AMMO.find(x => x.id === it.recipeId) : null;
        const r = Eqm || Am; rxp = r ? r.xp : null;
      } else if (queueType === "build" || queueType === "ship") {
        const r = (Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(it.shipId) : null; rxp = r ? r.xp : null;
      } else if (queueType === "booster") {
        // 增强剂制造 → 科研：配方 xp 已是 1 代正本真值（BOOSTER_RECIPES，booster.js:5「1 代正本，不动」），
        // 与制造/装备同口径「逐配方定值」，不再用 XP_RATE.research×dur×0.5 占位公式。
        const BR = (typeof window !== "undefined" && window.BOOSTER_RECIPES) ? window.BOOSTER_RECIPES : null;
        const r = BR ? BR.find(x => x.id === it.recipeId) : null; rxp = r ? r.xp : null;
      } else if (queueType === "invent") {
        // 科研舱两路（2026-11-08 定稿）：
        //  ① 蓝图效率研究 → 1 代 xpForBlueprint = ceil(0.4×1.1^E)，逐循环定值
        //     （发明树「研习精进」inv_lab_xp 再 ×1.25 向上取整）；
        //  ② inv_bp 图纸合成 → 配方显式 xp:12（原占位回退 0.6×40×0.5 转正，手感不变）。
        const I = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
          ? window.NSK.Engine.Invention : null;
        if (it && it.outType === "study") {
          const bp = I && I.blueprintByKey(it.studyKey);
          // 研习精进（inv_lab_xp）：每循环经验 ×1.25、向上取整（1 代 settleOneCycle:431-432 原式）。
          rxp = bp ? (I.xpForBlueprintIn ? I.xpForBlueprintIn(state, bp) : I.xpForBlueprint(bp)) : null;
        } else {
          const r = (Data.Recipes && Data.Recipes.INVENT)
            ? Data.Recipes.INVENT.find(x => x.id === (it && it.recipeId)) : null;
          rxp = r ? r.xp : null;
        }
      }
    }
    // 兼容兜底：四路科研经验 + 精炼/制造/装备/整船均已逐配方显式配 xp，
    // 正常路径**永不走这里**；保留仅为旧档异形队列项不会直接拿 0 经验。
    if (rxp == null) {
      const rate = (skill && XP_RATE[skill]) ? XP_RATE[skill] : 0.7;
      return rate * (it.dur || 0) * BATCH_XP_RATIO;
    }
    return rxp;
  }

  return {
    GATE_FUEL, isGate, planRoute, startRoute, stopRoute, HOP_MS,
    settle, moveBase, levelOf, skillBonus, skillLvOf, skillBonusOf, skillBuffLv, xpForLevel, XP_RATE, COLLECT_SEC, collectSecOf, LV_THRESHOLD, MAX_OFFLINE_SECONDS,
    defenseCapBonus, DEFENSE_CAP_PER_LEVEL, nextGoalCut,
    // ★ 12-06 导出：三防写回成员的唯一咽喉（探针要能对账「舰队合计 === 引擎 hpAfter」）
    applyCombatDamage, noteCombatEndReason,
    // ★ 12-06 导出：弹药扣减唯一咽喉（探针要对账「res 扣量 === 账本 ammoUsed」「T1 不被 syncMirror 吞」）
    writeAmmoUsage,
    passionMult, xpMultOf, enqueuePending, processScheduledEvents, scheduleEvent, MAX_PENDING_EVENTS, grantBatchXp, recipeBatchXp, BATCH_XP_RATIO,
    debuffMultOf, addDebuff, grantMiningYield, miningEfficiencyOf, EVENT_INTERVAL, EVENT_HIT_CHANCE,
    MINING_XP_RATE, GAS_XP_RATE, miningXpRate,
    ARCH_XP_BY_BAND, archXpForBand,
    COMBAT_VOLLEY_XP, COMBAT_DEF_XP, COMBAT_INTENSITY_BY_BAND, combatIntensity, grantCombatSkillXp,
    fuelEfficiencyMult, archaeologyFuelCost, archaeologyPeriod, ARCH_PERIOD_BY_BAND, ARCH_FUEL_SHARE, WARP_FUEL_MULT,
  };
});
