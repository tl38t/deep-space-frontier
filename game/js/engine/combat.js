// ================================================================
// 深空星疆 —— Engine.Combat：齐射战斗内核
// ----------------------------------------------------------------
// ⚠️ 铁则：能复用 1 代就复用，禁止自创战斗机制。
//
// 伤害 100% 来自装配的武器。没有武器 = 没有伤害（1 代同规则）。
//   2026-10-31 修正：此前有一个自创的「本能输出」（技能直接产生伤害、
//   不吃弹、不需武器），它只是 Phase 2-A 时没有武器数据可读留下的占位，
//   造成「武器只占一成伤害、弹药系统形同虚设」。已整段删除。
//
// 公式全部照搬 1 代 js/systems/combat.js：
//   命中率   hit^1.4 / (hit^1.4 + dodge^1.4)          ← calcCombatDamage
//   伤害浮动 0.90 + (r1+r2)*0.10                        ← calcCombatDamageVariance
//   克制     目标当前最外层对应武器 ×1.25，其余 ×1.0    ← calcWeaponCounterMultiplier
//   维修器   每轮恢复 amount 点绝对值（不乘任何系数）    ← kind:"repair" 的 amount
//   敌舰     hp/hit/dodge/baseDamage 全部 1 代原值      ← data/pirates.js
//
// 唯一真相 = 血量。我方伤害打敌方编队血量，编队血空即清场 → 结算掉落 → 下一队进场。
//
// 两条推进路径，共用同一个状态量 state.combatWaveHp[nodeId]（已打进的伤害）：
//   · 焦点战场（玩家正看着的节点）：逐轮真掷骰（命中/伤害浮动），1 轮 = ROUND_SEC 秒
//   · 非焦点 / 离线 / 大 dt：事件驱动分段闭式（按「换层」「弹尽」切段，最多 6 段）
//   两条路径读写同一个 waveHp 累加器，所以切页签不会白打，也不会重复结算。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Combat = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Combat = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- 常量 ----
  // ★ 2026-12-04 星币回到 1 代**逐杀**口径，删除「每波固定 6 星币」的自创基数（DROP_CREDIT_BASE）。
  //   1 代 js/systems/combat.js:1015 → rawIsk = round(enemy.iskDrop × zone.iskMulti × mtu × getEliteDropMult)：
  //   每击毁一艘敌舰，发它自己表里的 iskDrop（500/1500/4000 …，见 data/pirates.js）乘悬赏倍率等乘区。
  //   自创版本的后果（实测 band1 一轮 20 波）：星币只给 120，而本作自己的击杀任务按 iskDrop×40 给 20,000 ——
  //   同一件事差 167 倍。取值出口统一为 Pirates.iskDropOf，本文件不另抄一张表。
  // ★ 2026-12-01 功勋产出口径对回 1 代（删除本作自创的「每波每参战成员 1 点」）：
  //   1 代 js/systems/combat.js:1019-1041 的 LP 只有**逐杀比例**，既不分波、也不乘人数：
  //     精英 = max(1, round(clearLp × 0.10))   · boss = max(2, round(clearLp × 0.50))
  //   另外两条：整轮肃清 = clearLp（advance 发）、死亡空间 = 每波 waveLp + 全通 clearLpBonus（deathspace.js 发）。
  //   自创口径的后果（实测）：每波固定 1 点把 1 代 clearLp 3:25 的 8.3 倍档差压成 2 倍（低安通胀、高安偏紧），
  //   且按参战人数线性放大 —— 5 人一轮 band2 = 106 点，1 代同轮仅 14.7 点（7.2 倍）。
  const KILL_LP_ELITE_RATIO = 0.10;   // 1 代 combat.js:1035 ratio（精英）
  const KILL_LP_BOSS_RATIO = 0.50;    // 1 代 combat.js:1035 ratio（boss）
  const KILL_LP_ELITE_FLOOR = 1;      // 1 代 combat.js:1034 floor（精英）
  const KILL_LP_BOSS_FLOOR = 2;       // 1 代 combat.js:1034 floor（boss）
  // 战术材料掉落：band N 的据点掉落 tactic:tN（1 代 special:战术残液 等 5 档 → 本作 tactic:t1..t5）。
  // 这是 tactic 的唯一获取途径，喂给对应 tier 的增强剂配方。
  // ★ 2026-12-04 回到 1 代**逐杀整数**口径（1 代 js/systems/combat.js:604-614 配置 / 881-907 掷骰）：
  //     普通怪 70% × 1 · 精英 100% × 2~3（期望 2.5）· 首领 100% × 6~10（期望 8）
  //   自创版本（0.08/波 的浮点速率）的后果：库存里真的会出现「战术残液 1.6 个」，
  //   因为 settle 把浮点直接累加进 state.res，仓库只是把显示截到 2 位 —— 资源必须永远是整数。
  const TACTIC_NORMAL_CHANCE = 0.70;   // 1 代 normalChance
  const TACTIC_ELITE_AVG = 2.5;        // 1 代 eliteQtyMin 2 / eliteQtyMax 3 的期望
  const TACTIC_BOSS_AVG = 8;           // 1 代 bossQtyMin 6 / bossQtyMax 10 的期望
  // 以下四项为 1 代原式（见文件头），不是标定值：
  const COUNTER_MULT = 1.25;     // 1 代 calcWeaponCounterMultiplier：克制层 ×1.25
  const HIT_EXP = 1.4;           // 1 代 calcCombatDamage：hit^1.4 / (hit^1.4 + dodge^1.4)
  const DMG_VAR_MIN = 0.90;      // 1 代 calcCombatDamageVariance：0.90 + (r1+r2)*0.10
  const DMG_VAR_SPAN = 0.20;     // 浮动区间宽度（三角分布）
  // 以下为防溢出安全阀（不是数值标定，是保证不出负数/无敌）：
  // ★ 12-06：REPAIR_CAP（维修最多抵消 50% 火力）**已删除** —— 1 代没有这个概念，
  //   维修只受「各层 maxHp」与「燃料」约束（1 代 combat.js:2088-2102）。
  //   删掉后「能否无伤」只取决于维修量与敌方火力的比较，不再有硬顶。
  const DMG_RED_CAP = 0.50;      // 损伤控制减伤总上限（1 代 combat.js:1584 / offline-combat.js:1188 均 Math.min(0.5, dc)）
  // ★ 时基：一轮 = 几秒。这是全文件唯一的时间刻度，改它等于整体时间膨胀。
  //   1 代 = setInterval(runScheduledGameTick, 1000) 每秒一回合（js/core/tick.js:172 → combatTick）。
  //   本作按「放慢到 1 代 1/3 节奏」的要求改成 3 秒一轮：
  //   单发伤害 / 命中 / 克制 / 浮动 / 维修绝对值 / 每轮弹耗 全部照 1 代原值一字不动，
  //   只是「一秒里能开几轮」变成 1/3 ⇒ 一波耗时 ×3、双方火力/秒 ÷3、弹耗/秒 ÷3、每波收益不变。
  //   ⚠️ 想再调快慢只改这一个数，不要另外乘任何伤害系数（那会同时改掉弹药经济）。
  const ROUND_SEC = 3;
  const SIM_MAX_ROUNDS = 2;      // 焦点仿真单 tick 最多掷几轮（成本封顶，与秒数无关）
  const SIM_MAX_SEC = ROUND_SEC * SIM_MAX_ROUNDS;   // = 6s；dt 超过它就退回闭式，保证成本恒定
  // 闭式分段的 guard 上限：3 层推进 + 1 次整波跳 + 3 层推进 + 3 次弹尽 = 10，取 14 留余量。
  // 这个常数是「O(1) 与 dt 无关」的硬保证，不要按 dt 调大。
  const SEG_GUARD = 14;
  // ★ 2026-11-27 P0 波次系统：一轮波数（1 代 maxWave=20，全据点统一；19 普通 + 第 20 波 boss）。
  //   打穿第 20 波 ≠ 结束：发肃清功勋、combatClears++、wave 回 1，然后立刻继续（1 代 combat.js:1395-1407）。
  const MIN_WAVE_SEC = 2; // 普通据点两波开战的最短间隔，含首领波
  const MAX_WAVE = 20;
  // 仅对连续不推进时间的异常波次设限，不能用波数估计实际耗时。
  const WAVE_GUARD = 48;
  function premiumRareDropMult(state) {
    const A = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.AdFree : null;
    const value = A && A.perkMultiplier ? Number(A.perkMultiplier(state, "rareDrop")) : 1;
    return Number.isFinite(value) && value > 0 ? value : 1;
  }
  // 燃料唯一写入口（2026-11-26）：与 settle / 剧情 / 燃料制造共用 Base.setFuel，保证 res.fuel 镜像同步。
  function setCombatFuel(state, v) {
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    if (B && B.setFuel) return B.setFuel(state, v);
    if (!state || !state.base) return 0;
    state.base.fuel = Math.max(0, Number(v) || 0);   // 无容量上限，仅钳非负
    return state.base.fuel;
  }

  const AMMO_TYPES = ["laser", "missile", "cannon"];
  const AMMO_OF = { laser: "ammo_laser", missile: "ammo_missile", cannon: "ammo_cannon" };
  const AMMO_CN = { laser: "聚能弹药", missile: "导弹弹药", cannon: "射弹装药" };
  // 三防克制：激光打盾、导弹破甲、射弹拆结构（1 代 WEAPON_CONFIG.counterType）
  const COUNTER_OF = { laser: "shield", missile: "armor", cannon: "structure" };
  const LAYER_ORDER = ["shield", "armor", "structure"];

  function _Data() { return (typeof window !== "undefined" && window.NSK) ? window.NSK.Data : null; }
  function _Settle() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null; }
  function _Arch() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Archaeology : null; }
  function _Mastery() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null; }
  function _Pirates() {
    const D = _Data();
    return (D && D.Pirates) ? D.Pirates : null;
  }

  // ★ 12-04 修正：1 代 ISK → 本作星币的换算比。
  //   唯一真源在 data/resources.js 的 ISK_TO_CREDITS（46），来历是
  //   「1 代最低档行星部署费 138,000 ISK ↔ 本作统一部署费 3,000 星币」。
  //   战斗赏金必须走同一换算：1 代 band1 一轮给 30,815 ISK，本作部署一颗行星要 3,000 星币，
  //   若不换算则 0.1 轮就能部署（比 1 代的 4.5 轮便宜 46 倍），整个星币池当场失衡。
  //   取不到 Data.Resources 时用 46 兜底（只在引擎尚未装配的极端时序发生）。
  const ISK_TO_CREDITS_FALLBACK = 46;
  function iskToCredits() {
    const D = _Data();
    const R = D && D.Resources;
    const v = R ? Number(R.ISK_TO_CREDITS) : NaN;
    if (v > 0) return v;
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const C = E && E.Cargo;
    const cv = C ? Number(C.ISK_TO_CREDITS) : NaN;
    return (cv > 0) ? cv : ISK_TO_CREDITS_FALLBACK;
  }
  function _Eq() {
    const D = _Data();
    return (D && D.Equipment) ? D.Equipment : null;
  }

  // ---- 据点编制（不是战斗公式）----
  // ⚠️ 2026-11-01 清理：删除 squadPower / squadPowerAtNode / resolveSquad（自创「战斗力标量」），
  //    并删除 getSquadCapacity / canJoinSquad（配合 state.squad 一起退役）。
  //    编制上限现在是科技解锁的：Engine.Tech.squadCapacity(state) = 1 + 已研究「战斗编制」级数。
  //    门禁真正生效的地方在 Engine.Dispatch.assign（唯一的派遣入口），不在这里。
  function squadCapacity(state) {
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    return Tech ? Tech.squadCapacity(state) : 1;
  }

  // 由「总剩余血量」反推三防分布（编队血条快照用）。
  // 填充顺序 structure→armor→shield：挨打顺序是 shield→armor→structure，
  // 所以剩余血量少时应当只剩结构（护盾、装甲先被打空），血条观感才正确。
  function drainHp(maxHp, remainTotal) {
    let r = Math.max(0, remainTotal || 0);
    const out = {};
    for (const k of ["structure", "armor", "shield"]) {
      const keep = Math.min(maxHp[k] || 0, r);
      out[k] = keep;
      r -= keep;
    }
    return out;
  }

  // ---- 1 代战斗公式（逐字照搬 js/systems/combat.js，禁止改写）----

  // 命中系数：hit^1.4 / (hit^1.4 + dodge^1.4)   ← 1 代 calcCombatDamage
  function hitCoeff(hit, dodge) {
    const hp = Math.pow(Math.max(1, hit), HIT_EXP);
    const dp = Math.pow(Math.max(0, dodge), HIT_EXP);
    return hp / (hp + dp);
  }

  // 伤害浮动 0.90 + (r1+r2)*0.10   ← 1 代 calcCombatDamageVariance
  function damageVariance(random = Math.random) {
    return DMG_VAR_MIN + (random() + random()) * (DMG_VAR_SPAN / 2);
  }

  // 当前编队打到哪一层（按 shield → armor → structure 顺序消耗）
  // 传入「已打进本队的累计伤害」，返回当前最外层剩余的防线名。
  function layerAt(P, waveHp) {
    if (!P || !P.fleetHp) return "structure";
    const remain = Math.max(0, P.fleetHp - Math.max(0, waveHp || 0));
    const sum = P.fleetHpSum;   // { shield, armor, structure }
    if (remain > sum.armor + sum.structure) return "shield";
    if (remain > sum.structure) return "armor";
    return "structure";
  }

  // 武器克制倍率：目标当前最外层对应武器 ×1.25，其余 ×1.0
  // ← 1 代 calcWeaponCounterMultiplier（玩家与军团 NPC 共用唯一口径）
  function counterMult(weaponType, layer) {
    const c = COUNTER_OF[weaponType];
    return (c && c === layer) ? COUNTER_MULT : 1.0;
  }

  // 武器 → 技能键。1 代 WEAPON_CONFIG.skillKey（js/data/combat.js:89-91）原样：
  //   laser → laserOps / missile → missileOperations / cannon → cannonOps
  // 本作三个战斗技能对应：laser → combatLaser，cannon → combatTurret，missile → command。
  // 每门炮只吃自己类型的技能，不做跨类型平均（1 代 selectors.js:2575/2603 即如此）。
  // 2026-11-01：导弹不再借用 command（该技能已删除），改用独立的 missile 键。
  const SKILL_OF_WEAPON = { laser: "combatLaser", missile: "missile", cannon: "combatTurret" };

  function _Base() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
  }

  // 指挥塔全局战斗加成（2026-11-01 用户定）。
  // 指挥塔战斗加成统一由 State.Traits.commandStats 计算。
  // 两个系数都是 1 代单兵（+4 命中 / 2% 伤害）的一半 —— 受益的是全队 5 人而不是自己一人。
  // ⚠️ 闪避唯一技能来源 = 驾驶（piloting，1 代同：每级 +1 闪避）；defense 归减伤、其余技能不碰闪避，避免双源。
  function stationCommandBuff(state) {
    return globalThis.window?.NSK?.Engine?.State?.Traits?.commandStats(state) || {hitAdd:0,dmgMult:1};
  }

  // 扫某成员的装配，汇总「武器 / 维修 / 减伤」三类战斗贡献。
  // 返回 { weapons:[{type,dmg,hitChance,ammoCost}], dpsByType, ammoRate, repair, dmgRed }
  //   dpsByType 为「未计克制」的基础 DPS；克制按当前层在 dpsAt() 里实时乘。
  // 技能加成按 1 代原样**逐门武器取自己类型的技能**（selectors.js:2575 / 2603）：
  //   命中 = baseHit + lv×4     伤害 = baseDamage × (1 + lv×0.02)
  // ⚠️ 旧实现是「三技能 skillBonus 取算术平均」再统一乘到所有武器：既不按类型分，
  //    练指挥也会让激光炮变强，与 1 代不符，已删（见架构设计「六次修订」之前的一节）。
  function warHas(s,key){return (s?.res?.["cosmic_war_"+key]||0)>0}
  function warLedger(state,previous,count){
    const active=(state?.towerRewards?.active||[]).slice(0,2);
    const enabled=k=>active.includes("cosmic_war_"+k)&&warHas(state,k);
    return {
      startCount:previous?.startCount||count,elapsed:previous?.elapsed||0,spent:{...previous?.spent},
      hunter:warHas(state,"hunter"),lance:warHas(state,"lance"),life:warHas(state,"lifepod"),
      phoenix:enabled("phoenix"),forge:enabled("warforge"),dawn:enabled("dawn"),verdict:enabled("verdict"),
      wolf:enabled("lonewolf"),trinity:enabled("trinity"),last:enabled("sentinel")
    };
  }
  function warDamage(led,target,ship){
    const w=led.war;
    let mul=(target.k==="e"&&w.hunter||target.k==="b"&&w.lance)?1.08:1;
    if(w.wolf&&w.startCount===1)mul*=1.1;
    if(w.last&&w.startCount>1&&led.nAlive===1)mul*=1.2;
    if(w.dawn&&w.elapsed<3*ROUND_SEC-1e-8)mul*=1.15;
    if(w.forge)mul*=1+.02*Math.min(5,Math.floor((w.elapsed+1e-8)/(5*ROUND_SEC)));
    if(w.verdict&&enemyTotalHp(target)<=warThreshold(ship)+1e-8)mul*=1.2;
    return mul;
  }
  function warThreshold(ship){
    const hp=ship?.maxHp;
    return hp?((hp.shield||0)+(hp.armor||0)+(hp.structure||0))*.2:0;
  }
  function warBoundary(w,target,ship,d){
    let dt=Infinity;
    if(w.dawn&&w.elapsed<3*ROUND_SEC-1e-8)dt=3*ROUND_SEC-w.elapsed;
    if(w.forge&&w.elapsed<25*ROUND_SEC-1e-8){
      const size=5*ROUND_SEC;
      dt=Math.min(dt,(Math.floor((w.elapsed+1e-8)/size)+1)*size-w.elapsed);
    }
    if(w.verdict){
      const above=enemyTotalHp(target)-warThreshold(ship);
      if(above>1e-8)dt=Math.min(dt,above/d);
    }
    return dt;
  }
  function relicFuel(s,kind) {
    const r=s?.res;
    const specific=kind==="weapon"?r?.cosmic_stellar:
      (kind==="repair"||kind==="damageControl")?r?.cosmic_cycle:0;
    return (specific>0?0.9:1)*(r?.cosmic_dyson>0?0.95:1);
  }
  function scanFit(m, evasion, split, cmd, state, formation, combatTechProfile) {
    const Eq = _Eq(), Arch = _Arch(), Settle = _Settle();
    const Bm = (state && window.NSK && window.NSK.Engine && window.NSK.Engine.Booster) ? window.NSK.Engine.Booster : null;
    const eff = (Bm && Bm.getEffectState) ? Bm.getEffectState(state) : null;
    const Mg = _Mastery();
    const mgHit = (warHas(state,"redstar")?5:0) + ((Mg && Mg.combatHitAdd) ? Mg.combatHitAdd(state) : 0);      // 军团精通·精准射击（数值）
    const mgFire = (Mg && Mg.combatFireMult) ? Mg.combatFireMult(state, "normal") : 1;  // 军团精通·火力集中（全敌）
    const mgAmmo = (Mg && Mg.supportAmmoMult) ? Mg.supportAmmoMult(state) : 1;        // 军团精通·弹药管理
    const hitAdd = (cmd && cmd.hitAdd) || 0;      // 指挥塔给全队的命中加成
    // 脑突触加速（2026-11-30 广告系统）：玩家战斗伤害 ×1.3 独立乘区。
    // 1 代消费点：在线 combat.js:1702/1794/1932、离线 offline-combat.js:948、面板 selectors.js:2785。
    // 本作 scanFit 是唯一装配快照入口（在线/离线共用），故在此乘一次即可覆盖武器与泰坦主炮（:318）。
    const _adB = (state && typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.AdBuff : null;
    const _adDmg = _adB ? _adB.multiplier(state) : 1;
    const Th = (state && typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const techAmmoSave = (tier, weaponType) => {
      const tierKey = String(tier || "T1").toUpperCase() === "T2" ? "T2" : "T1";
      const byType = combatTechProfile && combatTechProfile["ammoSave" + tierKey + "ByType"];
      if (byType && byType[weaponType] != null) return Math.max(0, Number(byType[weaponType]) || 0);
      const legacyKey = "ammoSave" + tierKey;
      if (combatTechProfile && combatTechProfile[legacyKey] != null) return Math.max(0, Number(combatTechProfile[legacyKey]) || 0);
      return (Th && Th.ammoSaveChance) ? Th.ammoSaveChance(state, tierKey, weaponType) : 0;
    };
    const ammoSaveOf=(tier,weaponType)=>1-(1-techAmmoSave(tier,weaponType))*(1-(m.mods?.ammo||0))*(1-(cmd?.ammo||0));
    const repairFuelFactor = relicFuel(state,"repair") * (combatTechProfile ? combatTechProfile.repairFuelFactor : ((Th && Th.repairFuelMult) ? Th.repairFuelMult(state) : 1));
    // 1 代主树补完（2026-11-30）：科研伤害乘区必须**按武器类型**在武器循环里取
    //   （1 代 selectors.js:2461-2464 COMBAT_RESEARCH_GROUPS：allWeapon+weaponDmg+
    //   该型专精+tactical 同组相加）。在这里统一乘一次会让分武器专精失效，
    //   且与循环内相乘形成双重加成，故此处只留指挥塔 × 脑突触。
    // 2026-12-14 v6：指挥塔海军型 —— 全队武器伤害 +10%（独立乘区，与指挥塔/脑突触同层相乘）
    const _MEw = (state && typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
    const _meWpnDmg = (_MEw && _MEw.weaponDamageMult) ? _MEw.weaponDamageMult(state) : 1;
    const hullDamage = 1 + (globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"damage") || 0);
    const dmgMult = (1+(m.mods?.damage||0)) * ((cmd && cmd.dmgMult) || 1) * (_adDmg > 1 ? _adDmg : 1) * _meWpnDmg * hullDamage * mgFire;
    // ⚡ 性能（2026-11-30 全量回归抓到）：researchWeaponMult 内部 4 次 bonusSum，
    //   每次 O(全树 49 节点)。若在每门武器循环里直接调用，单段 scanFit 会从 1 次涨到
    //   「武器数×4」次 → 闭式 advance 实测 0.166ms→0.859ms（arch_probe 阈值 0.5ms）。
    //   按武器类型在段首一次性快照，段内不变（与 T2 弹药的「段首快照」同口径）。
    const techWCache = Object.create(null);
    const techWOf = (wt) => {
      if (!Th || !Th.researchWeaponMult) return 1;
      const k = wt || "";
      if (techWCache[k] === undefined) techWCache[k] = Th.researchWeaponMult(state, k);
      return techWCache[k];
    };
    // ★ T2 弹药乘区（1 代 combat.js:1783/1792 原式：hit×hitMult、damage×dmgMult）。
    //   按「每船开关 + 该型 T2 栈有货」逐武器判定（在下方武器循环内取），段首快照、闭式段内不变。
    //   AS.prefOf(m.id) 默认 true=照搬 1 代全局优先高级；关闭则只用 T1、不吃乘区。
    const AS = (state && window.NSK && window.NSK.Core) ? window.NSK.Core.AmmoStacks : null;
    const shipPrefT2 = !!(AS && m && AS.prefOf(state, m.id));
    const techHit = (Th && Th.hitBonus) ? Th.hitBonus(state) : 0;   // 科技树·精准瞄准（加性，独立于指挥塔）
    // 潜能芯片·索敌（2026-11-29）：本作无索敌技能，1 代该芯片 +5 级改为「全武器命中 +10 点」10 分钟，
    // 与科技树 hitBonus 同一加性位（1 代 targeting 也是加性进命中）。
    const ChipsC = (state && typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Chips) ? window.NSK.Engine.Chips : null;
    const chipHit = (ChipsC && ChipsC.hitAdd) ? ChipsC.hitAdd(state) : 0;
    // 植入体（2026-11-29）：1 代 getImplantBonuses 是**账号级一次性聚合**，这里每船取一次。
    //   weaponDamage → 乘进该型武器伤害；repair → 乘进维修池。均为独立乘区连乘。
    const ImpC = (state && typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) ? window.NSK.Engine.Implants : null;
    const impB = (ImpC && ImpC.bonuses) ? ImpC.bonuses(state) : null;
    const out = {
      weapons: [], dpsByType: { laser: 0, missile: 0, cannon: 0 },
      ammoRate: { laser: 0, missile: 0, cannon: 0 },
      repair: 0, dmgRed: 0, fuelPerVolley: 0, xRepair: 0,
      // ★ 12-06 分层修理（1 代 combat.js:2088-2102 口径）：维修器按 combat.target 各修自己那层。
      //   repairBy      = 每秒恢复量（每层独立，已乘全部乘区）
      //   repairFuelBy  = 每秒燃料（只在「该层真的在修」时计耗）
      //   repairFuelVolley = 每齐射燃料原值（不除 ROUND_SEC，供经验/账面口径）
      repairBy: { shield: 0, armor: 0, structure: 0 },
      repairFuelBy: { shield: 0, armor: 0, structure: 0 },
      repairFuelVolley: 0,
    };
    const fit = m && m.fitted;
    if (!fit) return out;
    // 舰船级战斗加成（1 代 STARTER_SHIPS.bonuses，仅搬引擎真读活键）：
    //   weaponType+Damage → 乘进该型武器伤害；hitBonus → 加进命中；structure/armorRepair → 乘进维修池；
    //   structureEmergencyRepair → 留待 advance 按我方结构比<0.7 触发。
    const _D = _Data();
    const _shipDef = (_D && _D.Ships && _D.Ships.shipById && m.shipId) ? _D.Ships.shipById(m.shipId) : null;
    const shipB = (_shipDef && _shipDef.bonuses) || {};
    // ② 强化系统：船实例强化等级的伤害倍率（damageMultiplier）。惰性取 ShipEnhancement（晚注册安全）。
    //   2026-12-02：等级改从船实例读（Ships.enhLevelOf），成员字段已作废。
    const SE = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ShipEnhancement : null;
    const _enhLvl = (_D && _D.Ships && _D.Ships.enhLevelOf) ? _D.Ships.enhLevelOf(state, m) : 0;
    const enhDmg = (SE && _enhLvl > 0) ? SE.getBonuses(m.shipId, _enhLvl).damageMultiplier : 1;
    const slots = ["high", "mid", "low", "rig"];
    const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
    for (const slot of slots) {
      const arr = fit[slot] || [];
      for (const ref of arr) {
        const itemId = EI ? EI.itemIdOf(state, ref) : ref;
        const eq = (Eq && itemId) ? Eq.byId(itemId) : null;
        if (!eq || !eq.combat) continue;
        const c = eq.combat;
        // 装备等级强化倍率（1 代 selectors.js:3051/2755：基础伤害与维修量乘 resolved.multiplier）。
        const eqMult = (EI && EI.effectMultiplierOf) ? EI.effectMultiplierOf(state, ref) : 1;
        // ★ 12-06：维修装备的燃料**不再**进每齐射固定扣（1 代 combat.js:2091/2098 只在「实际修了」时
        //   spend fuelCost）。武器与损伤控制仍是每齐射固定扣。维修那份走 repairFuelBy，见下方 repair 分支。
        if (c.kind !== "repair") out.fuelPerVolley += (c.fuelCost || 0) * relicFuel(state,c.kind);
        if (c.kind === "weapon") {
          const skKey = SKILL_OF_WEAPON[c.weaponType];
          const lv = (Settle && Settle.skillLvOf && skKey) ? Settle.skillLvOf(state, m, skKey) : 1;
          // T2 弹药是否可用：该船开关开 + 该型 T2 栈有货（逐型判定，段首快照）
          const useT2 = shipPrefT2 && !!(AS && AS.getSelectedHasT2(state, c.weaponType));
          const ammoProps = (useT2 && AS) ? AS.getAmmoTierProps("T2") : null;
          const ammoHit = ammoProps ? ammoProps.hitMult : 1;
          const ammoDmg = ammoProps ? ammoProps.dmgMult : 1;
          const ht = ((c.baseHit || 100) + lv * 4 + hitAdd + techHit + chipHit + (shipB.hitBonus || 0) + mgHit) * ammoHit;  // 1 代命中加值 × T2 hitMult（combat.js:1783）
          const hitChance = hitCoeff(ht, evasion);                  // 1 代命中公式 hit^1.4/(hit^1.4+dodge^1.4)
          // 增强剂武器伤害乘区（忠实 1 代 combat.js:1788-1792：按主武器 weaponType 查 weaponDamageMultiplier 表）
          const wbm = (eff && eff.weaponDamageMultiplier && eff.weaponDamageMultiplier[c.weaponType]) ? eff.weaponDamageMultiplier[c.weaponType] : 1;
          // 植入体武器伤害乘区（1 代 getImplantBonuses().weaponDamage[type]，账号级独立乘区连乘）
          const impW = impB ? (impB.weaponDamage[c.weaponType] || 1) : 1;
          // 科研按型乘区（1 代 researchGroups，与 allWeapon/weaponDmg 同组相加）
          const techW = techWOf(c.weaponType);
          let dmg = (1+(m.mods?.[c.weaponType]||0)) * (c.baseDamage || 0) * eqMult * (1 + lv * 0.02) * dmgMult * techW * wbm * impW * (1 + (shipB[c.weaponType + "Damage"] || 0)) * enhDmg * ammoDmg; // 1 代伤害乘区 × 指挥塔 × 脑突触 × 科研(按型) × 增强剂 × 植入体 × 舰船武器伤害加成 × 强化 × T2 dmgMult
          // 死亡空间 X 型武器小技能（1 代 systems/combat.js:955-995）在本作 O(1) 闭式下的口径：
          //   1 代是逐轮状态机（dot 每轮首 tick / vuln 2 轮 / lifesteal 即时回甲），离线侧也逐轮仿真，
          //   与本作「O(1) 纯闭式、绝不逐秒回放」铁律冲突。这里按 1 代**持续开火稳定态**折算：
          //     vulnerability → 常驻 1+rate 受伤乘区（1 代每轮重挂，稳定态等价）；
          //     dot            → 每轮一次 round(baseDamage×rate)，直接并入每轮 dmg；
          //     lifesteal      → 每轮 dealtTotal×rate 回甲，折成 /ROUND_SEC 的独立修理 DPS，
          //                      刻意不参与下方舰船/植入体维修乘区（1 代是独立效果）。
          //   与 1 代离线 r=0.5 期望口径同性质；首/末轮边界差按期望消掉。
          if (c.xEffect) {
            const xf = c.xEffect;
            const rate = Math.max(0, Number(xf.rate) || 0);
            if (xf.kind === "vulnerability") dmg *= (1 + rate);
            else if (xf.kind === "lifesteal") out.xRepair += dmg * rate / ROUND_SEC;
          }
          const ammoSave = ammoSaveOf(useT2 ? "T2" : "T1", c.weaponType);
          const ammoCost = Math.max(0, Number(c.ammoCost) || 0) * (1 - ammoSave) * mgAmmo;
          out.weapons.push({ type: c.weaponType, dmg: dmg, hitChance: hitChance, ammoCost: ammoCost, tier: useT2 ? "T2" : "T1", mid: m.id });
          // 每轮 → 每秒：一轮占 ROUND_SEC 秒，故「每秒」量一律再除一次 ROUND_SEC。
          out.dpsByType[c.weaponType] = (out.dpsByType[c.weaponType] || 0) + dmg * hitChance / ROUND_SEC;
          // dot（灼蚀）：1 代轮首 tick 固定伤害，不掷命中、不吃克制，按层顺延。
          // 故只进 dpsByType、不进 out.weapons —— 保持「必中」语义，否则会被 hitChance 二次打折。
          if (c.xEffect && c.xEffect.kind === "dot") {
            const dot = Math.max(1, Math.round((Number(c.baseDamage) || 0) * eqMult * Math.max(0, Number(c.xEffect.rate) || 0) * mgFire));
            out.dpsByType[c.weaponType] += dot / ROUND_SEC;
          }
          out.ammoRate[c.weaponType] = (out.ammoRate[c.weaponType] || 0) + ammoCost / ROUND_SEC;
        } else if (c.kind === "repair") {
          // ★ 12-06 回到 1 代分层（combat.js:2088-2102）：每件维修器只修自己 combat.target 那一层，
          //   增强剂 repairMultiplier 也按层取（旧实现取三层平均，是自创）。
          const tgt = (c.target === "armor" || c.target === "structure") ? c.target : "shield";
          const rpm = (eff && eff.repairMultiplier && eff.repairMultiplier[tgt]) ? eff.repairMultiplier[tgt] : 1;
          const perSec = (c.amount || 0) * eqMult / ROUND_SEC * rpm;   // 1 代每轮恢复绝对值 → 每秒
          out.repairBy[tgt] += perSec;
          out.repair += perSec;                                        // 兼容：三层之和
          out.repairFuelBy[tgt] += (c.fuelCost || 0) / ROUND_SEC * repairFuelFactor;
          out.repairFuelVolley += (c.fuelCost || 0) * repairFuelFactor;
        }
      }
    }
    // ================================================================
    // ★ 泰坦专属齐射 P5（1 代 combat.js:1663-1752 / offline-combat.js:1091）
    //   1 代是离散逐轮齐射（主命中 + sweep/layerPierce/retrigger + 每 2 轮核心），
    //   本作 O(1) 铁律不允许逐轮回放 ⇒ 按 1 代离线期望口径折算成连续 DPS：
    //     暴击 = 1+chance×(mult−1)；retriggerSweep 伤害预乘 chance；核心 ÷everyRounds 均摊。
    //   所有折算都进同一条 dpsByType/fuelPerVolley/ammoRate 管线，在线与离线天然同源。
    // ================================================================
    {
      const D0 = _Data();
      const TIT = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Titans : null;
      const shipDef = (D0 && D0.Ships && D0.Ships.shipById && m && m.shipId) ? D0.Ships.shipById(m.shipId) : null;
      if (TIT && shipDef && (shipDef.id === "titan" || (D0.Ships.shipClassOf && D0.Ships.shipClassOf(m.shipId) >= 7))) {
        const w = TIT.weaponById(shipDef.titanWeapon || TIT.DEFAULT_WEAPON);
        const core = TIT.coreById(shipDef.titanCore || TIT.DEFAULT_CORE);
        if (w) {
          const titanAmmoSaveT1 = ammoSaveOf("T1", w.weaponType);
          const auraDmg = (core && core.squadDamageBonus) ? 1 + core.squadDamageBonus : 1;
          const auraHit = (core && core.squadHitBonus) ? core.squadHitBonus : 0;
          const skT = SKILL_OF_WEAPON[w.weaponType];
          const lvT = (Settle && Settle.skillLvOf && skT) ? Settle.skillLvOf(state, m, skT) : 1;
          const htT = (w.baseHit || 100) + lvT * 4 + hitAdd + techHit + chipHit + (shipB.hitBonus || 0) + auraHit + mgHit;
          const hitT = hitCoeff(htT, evasion);
          const critT = TIT.critExpected(w);
          const rd = TIT.getTitanWeaponRoundDamage(w, { round: 1 });
          const wbT = (eff && eff.weaponDamageMultiplier && eff.weaponDamageMultiplier[w.weaponType]) ? eff.weaponDamageMultiplier[w.weaponType] : 1;
          const impT = impB ? (impB.weaponDamage[w.weaponType] || 1) : 1;
          const base = rd.mainDamage * (1 + lvT * 0.02) * dmgMult * wbT * impT
            * (1 + (shipB[w.weaponType + "Damage"] || 0)) * enhDmg * auraDmg * critT;
          out.dpsByType[w.weaponType] = (out.dpsByType[w.weaponType] || 0) + base * hitT / ROUND_SEC;
          const ammoCost = Math.max(0, Number(w.ammoCost) || 0) * (1 - titanAmmoSaveT1) * mgAmmo;
          out.weapons.push({ type: w.weaponType, dmg: base, hitChance: hitT, ammoCost: ammoCost, tier: "T1", mid: m.id, titan: true });

          // 附带打击：1 代 sweep / layerPierce / retriggerSweep 全部按期望并入同型 DPS。
          // retrigger 的 chance 预缩放与 1 代离线 TITAN_ZERO_RNG 口径一致。
          let extraDmg = 0;
          for (const ex of TIT.getTitanExtraAttacks(w, { round: 1 })) {
            let d0 = ex.damage * auraDmg * dmgMult * wbT * impT * enhDmg;
            if (w.crit && w.crit.appliesToSweep) d0 *= critT;
            if (ex.kind === "retriggerSweep") d0 *= Math.max(0, Number(ex.chance) || 0);
            extraDmg += d0;
          }
          out.dpsByType[w.weaponType] += extraDmg / ROUND_SEC;

          // 核心打击：everyRounds 触发一次 → 伤害均摊到每轮（群体部分按 1 个额外目标计）。
          if (core && core.everyRounds) {
            let coreDmg = 0;
            for (const c0 of TIT.getTitanCoreStrikes(core, w, { round: core.everyRounds })) {
              coreDmg += c0.damage * auraDmg * dmgMult * wbT * impT * enhDmg;
              if (c0.othersDamage) coreDmg += c0.othersDamage * auraDmg;
            }
            out.dpsByType[w.weaponType] += coreDmg / core.everyRounds / ROUND_SEC;
          }

          // 资源：主武器每轮燃料 + 核心持续燃料；弹药按秒（perTrigger 核心按 everyRounds 均摊）。
          const coreFuelPct = (core && core.consumption && core.consumption.fuelPctOfVolley) || 0;
          out.fuelPerVolley += ((w.fuelCost || 0) + Math.round((w.fuelCost || 0) * coreFuelPct)) * relicFuel(state,"weapon");
          out.ammoRate[w.weaponType] = (out.ammoRate[w.weaponType] || 0) + ammoCost / ROUND_SEC;
          if (core && core.consumption && core.consumption.mode === "perTrigger") {
            out.ammoRate[w.weaponType] += (core.consumption.ammoPerTrigger || 0) * (1 - titanAmmoSaveT1) * mgAmmo / (core.everyRounds || 2) / ROUND_SEC;
          }
        }
      }
    }

    // 舰船级 + 装备级维修加成（1 代 selectors.js:2681-2694：shipRepairMult = 1 + roleBonus + Σ装备 repairBonus）。
    //   1 代按 shield/armor/structure 三层各自吃 bonuses[target+"Repair"]；本作是单一维修池，
    //   故 shieldRepair + armorRepair 合并进同一加数（两件势力 DCU 各 +1% / +3%）。
    //   fittedBonuses 一次扫三槽 + rig，结果复用给下方减伤，避免每成员重复扫两遍。
    const ArchB = (Arch && Arch.fittedBonuses) ? Arch.fittedBonuses(m, state) : null;
    // ★ 12-06 分层：1 代 selectors.js:2681-2694 是「每层各吃 bonuses[target+"Repair"]」。
    //   本作船体只有 structureRepair / armorRepair 两个活键；装备侧 ArchB 有 shieldRepair / armorRepair。
    //   旧实现把 shieldRepair + armorRepair 合成一个加数再乘整池，是自创的平均口径。
    const repMul = {
      shield: 1 + (ArchB ? (ArchB.shieldRepair || 0) : 0),
      armor: 1 + (shipB.armorRepair || 0) + (ArchB ? (ArchB.armorRepair || 0) : 0),
      structure: 1 + (shipB.structureRepair || 0),
    };
    // 1 代主树补完·战场维修理论（archaeology.js:206）+ 植入体维修量：都是**全局**乘区，三层各乘一次。
    //   只乘主动维修池、不进 X 型回流/xRepair（后者是独立修理流，不进任何维修乘区）。
    let gRepair = 1;
    gRepair *= 1+(m.mods?.repair||0);
    if (Th && Th.repairMult) { const tr = Th.repairMult(state); if (tr !== 1) gRepair *= tr; }
    if (m && m.shipId === "titan" && Th && Th.titanRepairMult) gRepair *= Th.titanRepairMult(state);
    if (impB && impB.repair && impB.repair !== 1) gRepair *= impB.repair;
    for (const rk of ["shield", "armor", "structure"]) {
      if (out.repairBy[rk]) out.repairBy[rk] *= repMul[rk] * gRepair;
    }
    // X 型「装甲回流」：1 代 lifesteal 回的是装甲层，故只进 armor，且不进任何维修乘区。
    if (out.xRepair) out.repairBy.armor += out.xRepair;
    for(const [type,key] of [["laser","focus"],["cannon","ballistic"],["missile","guidance"]]){
      if(!warHas(state,key))continue;
      out.dpsByType[type]*=1.05;
      for(const weapon of out.weapons)if(weapon.type===type)weapon.dmg*=1.05;
    }
    for(const [layer,key] of [["shield","field"],["armor","living"],["structure","nanites"]]){
      if(warHas(state,key))out.repairBy[layer]*=1.08;
    }
    out.repair = out.repairBy.shield + out.repairBy.armor + out.repairBy.structure;
    out.emergencyRepair = out.repair > 0 ? (shipB.structureEmergencyRepair || 0) : 0;
    out.dmgRed = (ArchB?.globalDamageReduction||0)*(warHas(state,"resolve")?1.1:1);
    if (formation) {
      const damageMult = Math.max(1, Number(formation.damageMult) || 1);
      if (damageMult > 1) {
        for (const ty of AMMO_TYPES) out.dpsByType[ty] *= damageMult;
        for (const w of out.weapons) w.dmg *= damageMult;
      }
      const hitMult = Math.max(1, Number(formation.hitMult) || 1);
      if (hitMult > 1) {
        for (const w of out.weapons) {
          const before = Math.max(0, Math.min(1, Number(w.hitChance) || 0));
          const after = Math.min(1, before * hitMult);
          out.dpsByType[w.type] += (Number(w.dmg) || 0) * (after - before) / ROUND_SEC;
          w.hitChance = after;
        }
      }
      const repairMult = Math.max(1, Number(formation.repairMult) || 1);
      if (repairMult > 1) {
        for (const rk of ["shield", "armor", "structure"]) out.repairBy[rk] *= repairMult;
        out.repair *= repairMult;
        out.emergencyRepair *= repairMult;
      }
      out.dmgRed += Math.max(0, Number(formation.dmgRed) || 0);
    }
    // 独立编队没有弹药类型，使用相同的战斗时钟和母舰燃料池。
    const wing = combatTechProfile?.droneFleet?.byId.get(m.id) || globalThis.window?.NSK?.Engine?.Drones?.active(state,m);
    if (wing) {
      out.wing = wing;
      wing.evasion=evasion;
      wing.enh=enhDmg * hullDamage;
      wing.fuelFactor=1;
      out.fuelPerVolley += wingFuel(wing,combatTechProfile?.droneFleet);
      for(const part of wing.parts) if(part.damage){
        const dmg=part.damage*part.count*wing.enh, chance=hitCoeff(part.hit,evasion);
        out.weapons.push({type:"drone",partId:part.id,mid:m.id,dmg,hitChance:chance,ammoCost:0});
        out.dpsByType.drone=(out.dpsByType.drone||0)+dmg*chance/ROUND_SEC;
      }
    }
    // 泰坦推进与供能只减泰坦自身战斗燃料；电容回充协议减全舰队战斗燃料（含实际发生的维修耗油）。
    if (m && m.shipId === "titan" && Th && Th.titanFuelMult) {out.fuelPerVolley *= Th.titanFuelMult(state);if(wing)wing.fuelFactor*=Th.titanFuelMult(state);}
    if (Th && Th.titanCapFuelMult) {
      const capFuel = Th.titanCapFuelMult(state);
      if(wing)wing.fuelFactor*=capFuel;
      out.fuelPerVolley *= capFuel;
      out.repairFuelVolley *= capFuel;
      for (const rk of ["shield", "armor", "structure"]) out.repairFuelBy[rk] *= capFuel;
    }
    // 军团精通·节能航行：战斗（含维修）燃料消耗 ×(1−3%×级)
    const mgFuel = (Mg && Mg.supportCombatFuelMult) ? Mg.supportCombatFuelMult(state) : 1;
    if (mgFuel !== 1) {
      if(wing)wing.fuelFactor*=mgFuel;
      out.fuelPerVolley *= mgFuel;
      out.repairFuelVolley *= mgFuel;
      for (const rk of ["shield", "armor", "structure"]) out.repairFuelBy[rk] *= mgFuel;
    }
    return out;
  }

  // UI 用：成员装配的「主武器技能」（1 代玩家看的就是「我 laserOps 多少级」）。
  // 按 high → mid → low → rig 找第一门武器，返回 { key, weaponType, level }；没武器返回 null。
  // s = state（装备实例化后 fitted 存 uid，需实例层解析）。
  function weaponSkillOf(m, s) {
    const Eq = _Eq(), Settle = _Settle();
    if (!m || !m.fitted) return null;
    const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
    for (const slot of ["high", "mid", "low", "rig"]) {
      for (const ref of (m.fitted[slot] || [])) {
        const itemId = EI ? EI.itemIdOf(s, ref) : ref;
        const eq = (Eq && itemId) ? Eq.byId(itemId) : null;
        const c = eq && eq.combat;
        if (!c || c.kind !== "weapon") continue;
        const key = SKILL_OF_WEAPON[c.weaponType];
        if (!key) continue;
        return { key: key, weaponType: c.weaponType,
                 level: (Settle && Settle.skillLvOf) ? Settle.skillLvOf(s, m, key) : 1 };
      }
    }
    return null;
  }

  // 成员战斗装配的「每齐射燃料」（对回 1 代 getVolleyFuelCostState / 考古 getArchaeologyFuelCostState 的 baseFuel）。
  // 船绑定成员：m.fitted 即该成员舰的装配，与 1 代「考古舰装载装备」完全等价，无需区分舰/成员。
  function wingFuel(wing, fleet) {
    let cost=0;
    for(const p of wing?.parts||[]){
      if(p.repair||p.loot)continue;
      const key=p.jam?"jam":p.mark?"mark":null;
      const total=key?(fleet?.[key]||wing[key]*wing.count):0;
      cost+=p.fuel*p.count*(total?Math.min(1,_Data().Equipment.JAM_CAP/total):1);
    }
    return cost;
  }

  function fittedFuelCost(m, s) {
    const Eq = _Eq();
    let sum = 0;
    if (!m || !m.fitted || !Eq) return sum;
    const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
    for (const slot of ["high", "mid", "low", "rig"]) {
      for (const ref of (m.fitted[slot] || [])) {
        const itemId = EI ? EI.itemIdOf(s, ref) : ref;
        const eq = itemId ? Eq.byId(itemId) : null;
        const c = eq && eq.combat;
        if (!c) continue;
        sum += (c.fuelCost || 0) * relicFuel(s,c.kind);
      }
    }
    const wing = globalThis.window?.NSK?.Engine?.Drones?.active(s,m);
    return sum + wingFuel(wing);
  }

  // ★ 2026-12-07：考古舰油耗求和。与 fittedFuelCost 的区别——
  //   考古装备的油耗写在独立字段 archFuelCost（不进 combat.fuelCost，避免污染战斗）；
  //   混装的战斗装备仍按 combat.fuelCost 计入（1 代口径：按装载装备付费）。
  function fittedArchFuelCost(m, s) {
    const Eq = _Eq();
    let sum = 0;
    if (!m || !m.fitted || !Eq) return sum;
    const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
    for (const slot of ["high", "mid", "low", "rig"]) {
      for (const ref of (m.fitted[slot] || [])) {
        const itemId = EI ? EI.itemIdOf(s, ref) : ref;
        const eq = itemId ? Eq.byId(itemId) : null;
        if (!eq) continue;
        sum += (eq.archFuelCost || 0);
        const c = eq.combat;
        if (c) sum += (c.fuelCost || 0);
      }
    }
    return sum;
  }

  // 舰队最高电容管理等级（1 代 squad 取最优电容管理成员统筹能效）。
  function maxCapacitorLevel(state) {
    const S = _Settle();
    let lv = 0;
    if (!state || !state.members || !S) return lv;
    for (const m of state.members) {
      if (!m || m.destroyed || !m.skills) continue;
      const l = S.skillLvOf(state, m, "capacitor");   // xp=0 → Lv1（Lv1 电容即有 2% 折扣）
      if (l > lv) lv = l;
    }
    return lv;
  }

  // 预聚合某节点战斗参数（O(成员) 一次）。无参战成员返回 null。
  // ★ 2026-11-27 P0：第三参 compId 指定本波编队（"2_normal" / "3_normal_1_elite" / "boss" …）。
  //   省略时 pirates.fleetFor 退回 BAND_COMPOSITION 默认编队 —— 保证探针与旧调用点行为不变。
  // ★ 2026-11-27 死亡空间：`override` 为可选注入（仅 deathspace.js 传），普通调用不传 → 零影响。
  //   { fleet, band, faction, iskMult, repMult, noLoot } —— 用来替换据点默认的 band/faction 编队与掉落。
  function prepareNode(state, nodeId, compId, override) {
    const Data = _Data(), Settle = _Settle(), Pirates = _Pirates();
    if (!Data || !Settle) return null;
    const Tch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    // 战斗只发生在星图上的具名据点（node.raid，见 data/raids.js）。
    // 普通采矿节点不再产战斗：否则「去哪个节点打」不构成决策，207 个节点等于难度自选菜单。
    const Raids = (Data && Data.Raids) ? Data.Raids : null;
    const raid = (Raids && state.starMap) ? Raids.raidAt(state.starMap, nodeId) : null;
    if (!raid && !(override && override.fleet)) return null;

    // ★ 死亡空间注入：用自定义编队/档位/势力，跳过据点 band 编队池。
    //   ⚠️ 现状（12-04 审计）：DS 传 ov.noLoot=true ⇒ 星币与战术材料在副本里都不发。
    //      但 1 代副本**是发的**（resolveCombatEnemyDefeat 收 sourceZone 的 iskMulti 与 tactical 配置，
    //      只有货柜/特殊/装备/密钥在副本里被显式关掉）—— 这是一处待拍板的差异，见 2026-12-04 日志。
    const ov = override || {};
    const band = ov.band || (raid && raid.band) || 1;
    // ★ 12-04 精英难度：按 nodeId 读倍率，敌舰三防/伤害/闪避缩放。死亡空间注入的 ov.fleet 同样缩放。
    //   注意 siteOverride 有独立 stateKey（ds@nodeId），但难度按 nodeId 存（同一节点两个 tab 共用一档）。
    const dm = (Pirates && Pirates.difficultyOf) ? Pirates.difficultyOf(state, nodeId) : null;
    let fleet = ov.fleet || (Pirates ? Pirates.fleetFor(band, (raid && raid.faction), compId) : null);
    if (!fleet) return null;
    if (dm && Pirates && Pirates.scaleFleet) fleet = Pirates.scaleFleet(fleet, dm);
    const faction = ov.faction || (raid && raid.faction);

    // ⚠️ 2026-11-01：这里原本算过一个 masteryYield（精通点 combat 节点 +8% 赏金/级），
    //    但既没乘进掉落也没别的用处 —— 纯死变量，已删。精通点 combat 节点目前**未接线**。
    let cnt = 0;
    const members = [];
    // ★ 12-06 逐单位血池：与 members 一一对应（同下标），承伤/修理各自独立推进。
    const units = [];
    const combatants = [];   // 战斗经验归属：每成员装配了哪些武器技能键（按舰归驾驶成员）
    let dpsByType = { laser: 0, missile: 0, cannon: 0 };
    let ammoRate = { laser: 0, missile: 0, cannon: 0 };
    let weapons = [];
    // T2 弹耗占比（每型 0 或 1）：由 scanFit 的武器 tier 标记聚合，段首快照。
    // settle 写回时按此比例把 ammoUsed 分摊到 T2/T1 实例栈，战斗内部单池逻辑零改动。
    const ammoTier2Rate = { laser: 0, missile: 0, cannon: 0 };
    const ammoAllRate = { laser: 0, missile: 0, cannon: 0 };
    let repairRaw = 0, dmgRedRaw = 0, modCreditSum = 0, fuelPerVolley = 0, emergencyRepairSum = 0;
    // ★ 12-06 分层修理聚合（1 代 combat.js:2088-2102）：三层各自累计，不再合并成单池。
    const repairByTotal = { shield: 0, armor: 0, structure: 0 };
    const repairFuelByTotal = { shield: 0, armor: 0, structure: 0 };
    let repairFuelVolleyTotal = 0;
    // 指挥塔全局加成只算一次（驻塔者不参战，是远程指挥）
    const cmdBuff = stationCommandBuff(state);
    const formation = formationStatsOf(state, nodeId);
    const combatTechProfile = {
      ammoSaveT1ByType: {
        laser: (Tch && Tch.ammoSaveChance) ? Tch.ammoSaveChance(state, "T1", "laser") : 0,
        missile: (Tch && Tch.ammoSaveChance) ? Tch.ammoSaveChance(state, "T1", "missile") : 0,
        cannon: (Tch && Tch.ammoSaveChance) ? Tch.ammoSaveChance(state, "T1", "cannon") : 0,
      },
      ammoSaveT2ByType: {
        laser: (Tch && Tch.ammoSaveChance) ? Tch.ammoSaveChance(state, "T2", "laser") : 0,
        missile: (Tch && Tch.ammoSaveChance) ? Tch.ammoSaveChance(state, "T2", "missile") : 0,
        cannon: (Tch && Tch.ammoSaveChance) ? Tch.ammoSaveChance(state, "T2", "cannon") : 0,
      },
      repairFuelFactor: (Tch && Tch.repairFuelMult) ? Tch.repairFuelMult(state) : 1,
    };

    for (const m of state.members) {
      if (m.destroyed || !m.assignment || m.assignment.type !== "combat" || m.assignment.nodeId !== nodeId) continue;
      // ★ 12-06：结构已归零 = 已失去战力（1 代目标池「打穿即移出」）——
      //   不再计入输出 / 血池 / 维修。原先靠 settle 撤离后才生效，多段推进里会白算火力。
      if (m.hp && (Number(m.hp.structure) || 0) <= 1e-9) continue;
      members.push(m);
    }
    // 按小队实际生效比例分摊干扰耗油，不影响武器或其他无人机。
    const drones = globalThis.window?.NSK?.Engine?.Drones;
    const droneFleet=combatTechProfile.droneFleet=drones?.fleet(state,members);
    const jam=Math.min(Data.Equipment.JAM_CAP,droneFleet?.jam||0);
    const mark=Math.min(Data.Equipment.JAM_CAP,droneFleet?.mark||0);
    for (const m of members) {
      cnt++;
      modCreditSum += (m.mods && m.mods.creditMult && m.mods.creditMult.combat) || 1;

      // 装配战斗贡献（每门武器按自己的类型取技能：命中 +lv×4、伤害 ×(1+lv×0.02)，见 scanFit）
      const f = scanFit(m, Math.max(0,fleet.evasion-mark), fleet.split, cmdBuff, state, formation, combatTechProfile);
      if (f.dpsByType.drone) dpsByType.drone = (dpsByType.drone || 0) + f.dpsByType.drone;
      fuelPerVolley += f.fuelPerVolley;
      emergencyRepairSum += f.emergencyRepair || 0;
      for (const rk of ["shield", "armor", "structure"]) {
        repairByTotal[rk] += (f.repairBy && f.repairBy[rk]) || 0;
        repairFuelByTotal[rk] += (f.repairFuelBy && f.repairFuelBy[rk]) || 0;
      }
      repairFuelVolleyTotal += f.repairFuelVolley || 0;
      for (const t of AMMO_TYPES) {
        dpsByType[t] += f.dpsByType[t] || 0;
        ammoRate[t] += f.ammoRate[t] || 0;
      }
      for (const w of f.weapons) {
        weapons.push(w);
        ammoAllRate[w.type] = (ammoAllRate[w.type] || 0) + (w.ammoCost || 0);
        if (w.tier === "T2") ammoTier2Rate[w.type] = (ammoTier2Rate[w.type] || 0) + (w.ammoCost || 0);
      }
      // 战斗经验归属（按舰归驾驶成员）：记录该成员装配了哪些武器技能键（去重）
      const keys = [];
      for (const w of f.weapons) { const k = SKILL_OF_WEAPON[w.type]; if (k && keys.indexOf(k) < 0) keys.push(k); }
      if (f.wing?.parts.length) keys.push("droneControl");
      combatants.push({ id:m.id, keys, scavengers:f.wing?.parts.filter(p=>p.loot) });
      // ★ 12-06 逐单位血池（1 代 legion-combat-squad.js 编队口径）：
      //   每个参战成员一份独立的 hp/caps/减伤/维修，承伤与修理都**不再求和**。
      //   dodge 在下面「队均闪避」那个循环里补（那里本来就要调 skillLvOf，避免重复调用）。
      {
        const shpU = (Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(m.shipId) : null;
        const mxU = (Data.Ships && Data.Ships.maxHpOf) ? Data.Ships.maxHpOf(m, state) : null;
        const hU = m.hp || {};
        const hpU = {
          shield: Math.max(0, hU.shield || 0),
          armor: Math.max(0, hU.armor || 0),
          structure: Math.max(0, hU.structure || 0),
        };
        units.push({
          id: m.id, name: m.name, shipId: m.shipId, wing:f.wing,
          hp: hpU,
          caps: mxU ? {
            shield: Math.max(0, mxU.shield || 0),
            armor: Math.max(0, mxU.armor || 0),
            structure: Math.max(0, mxU.structure || 0),
          } : { shield: hpU.shield, armor: hpU.armor, structure: hpU.structure },
          dodge: 0,
          // 减伤各自封顶（1 代每目标各自 Math.min(0.5, dc)，不是全队求和后封顶）
          red: Math.max(0, Math.min(DMG_RED_CAP, f.dmgRed || 0)),
          repBy: {
            shield: Math.max(0, (f.repairBy && f.repairBy.shield) || 0),
            armor: Math.max(0, (f.repairBy && f.repairBy.armor) || 0),
            structure: Math.max(0, (f.repairBy && f.repairBy.structure) || 0),
          },
          repFuelBy: {
            shield: Math.max(0, (f.repairFuelBy && f.repairFuelBy.shield) || 0),
            armor: Math.max(0, (f.repairFuelBy && f.repairFuelBy.armor) || 0),
            structure: Math.max(0, (f.repairFuelBy && f.repairFuelBy.structure) || 0),
          },
          emergencyRepair: Math.max(0, f.emergencyRepair || 0),
          capitalTrait: shpU ? (shpU.capitalTrait || null) : null,
          // ★ 12-06：逐成员输出/弹耗/武器（口径与上面聚合值同源，供按存活成员重算用）
          dpsByType: {
            drone: f.dpsByType.drone || 0,
            laser: f.dpsByType.laser || 0,
            missile: f.dpsByType.missile || 0,
            cannon: f.dpsByType.cannon || 0,
          },
          ammoRate: {
            laser: f.ammoRate.laser || 0,
            missile: f.ammoRate.missile || 0,
            cannon: f.ammoRate.cannon || 0,
          },
          weapons: f.weapons.slice(),
          fuelPerVolley: f.fuelPerVolley || 0,
        });
      }
      repairRaw += f.repair;
      // 减伤：只来自装配（损伤控制单元 globalDamageReduction，1 代同）。
      // ⚠️ 2026-11-27 定案 A：defense 技能**不再进减伤**。1 代四个防御技能中
      //    shieldOperation/armorReinforcement/hullEngineering 是三层容量、defense 是维修量，
      //    没有任何一个产生减伤（selectors.js:2532/2544/2555/2705）；本作三合一后
      //    由 Data.Ships.maxHpOf → Settle.defenseCapBonus 接为三围容量上限。
      dmgRedRaw += f.dmgRed;
    }
    if (!cnt) return null;

    // ★ 12-06：参战成员三层上限之和 —— 修理封顶的唯一真值（maxHpOf 必须传 state，
    //   否则漏掉防御技能 / rig 谐振 / 科研 / 芯片的容量乘区）。
    const hpCaps = { shield: 0, armor: 0, structure: 0 };
    for (const u of units) {
      hpCaps.shield += u.caps.shield;
      hpCaps.armor += u.caps.armor;
      hpCaps.structure += u.caps.structure;
    }

    // ★ 舰体固有特性（2026-11-30）：三条全部按队伍聚合（不叠加，各取最优一条）。
    //   ⚠️ 结构过载**不在这里算倍率** —— 它取决于「我方自己当前的结构比」，只能由承伤账本
    //   逐段现算（见 playerStructureRatio / drainEnemies / volleyEnemies）。
    //   因此 P 里不带 structOverdriveMult，fullWaveSec / waveSec 一律按**满结构基准**（倍率 1）。
    const capTraits = squadCapitalTraits(members);

    // 我方每秒伤害 = 所有装配武器的伤害之和。
    // ⚠️ 伤害 100% 来自武器：没有武器 = 没有伤害（1 代同规则）。
    //    此前这里有一项自创的「本能输出」，已整段删除（见文件头说明）。
    let weaponDps = dpsByType.drone || 0;
    for (const t of AMMO_TYPES) weaponDps += dpsByType[t];
    const squadDps = weaponDps;

    // 我方闪避（对回 1 代 getCombatPlayerDodgeFromState：ship.dodge + piloting 等级）：
    // 取参战成员「舰船闪避 + 驾驶等级」均值（1 代 piloting 每级 +1 闪避，selectors.js:2619）。
    // 顺带取队内最高舰级供舰级统计；索敌模式门禁现在由 combat_targeting 研究等级控制。
    let dodgeSum = 0, maxTier = 0;
    const MgP = _Mastery();
    const mgDodge = (warHas(state,"phantom")?5:0) + ((MgP && MgP.combatDodgeAdd) ? MgP.combatDodgeAdd(state) : 0);   // 军团精通·战术机动
    for (let mi = 0; mi < members.length; mi++) {
      const m = members[mi];
      const shp = (Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(m.shipId) : null;
      const shipDodge = (shp && typeof shp.dodge === "number") ? shp.dodge : 20;
      const pilotLv = Settle.skillLvOf(state, m, "piloting") + (m.mods?.dodge||0) + mgDodge;   // 驾驶：每级 +1 闪避（含潜能芯片 +5）

      dodgeSum += shipDodge + pilotLv;
      // ★ 12-06：逐单位闪避（1 代每个目标各自 calcDamage(attacker.hit, 该目标 dodge)）
      if (units[mi]) units[mi].dodge = shipDodge + pilotLv;
      const cls = (Data.Ships && Data.Ships.shipClassOf) ? Data.Ships.shipClassOf(m.shipId) : 1;
      if (cls > maxTier) maxTier = cls;
    }
    const playerDodge = cnt > 0 ? dodgeSum / cnt : 20;

    // 敌方每秒伤害 = Σ 每艘敌舰 baseDamage × 命中系数（1 代 calcCombatDamage 逐敌判定）
    //   baseDamage 是「每轮」量，一轮 ROUND_SEC 秒 ⇒ 除 ROUND_SEC 得每秒。
    // ★ P1b 编队光环（1 代 combat.js:1967）：指挥舰在场时其余敌舰伤害 ×auraDamage（自身不吃）。
    // ⚠️ 这里算的是「**满编**起手值」，只用于 UI 展示与探针；
    //   真正结算的承伤走 squadLedger（逐段只统计存活者，且逐单位各自结算）。
    //   两者不等是正常的：敌舰陆续阵亡后实际火力低于此值。
    const auraMult = fleetAuraMult(fleet);
    let incomingRaw = 0;
    // 每轮期望命中次数 K = Σ 存活敌舰 hitCoeff —— 偏导护盾按它分摊「前 N 发减伤」。
    let hitsPerRound = 0;
    for (const s of (fleet.ships || [])) {
      const hc = hitCoeff(Math.max(1,s.hit-jam), playerDodge);
      hitsPerRound += hc;
      const base = (Number(s.baseDamage) || 0) * (Number(s.auraDamage) ? 1 : auraMult);
      incomingRaw += base * hc / ROUND_SEC;
    }

    // 敌方对我方的压力（维修器每轮恢复绝对值，1 代 kind:"repair" 的 amount 直接用）
    // ★ 12-06 逐单位后减伤**各自封顶**（不再全队求和后再封顶）⇒ 展示口径取队均，
    //   否则 3 艘各装 12% 会显示成 36%，与实际结算（每船 12%）不符。
    const dmgReduction = cnt > 0 ? Math.min(DMG_RED_CAP, dmgRedRaw / cnt) : 0;
    // ★ P1b 抑制修理（1 代 combat.js:284-290）：存活 boss 带 repairSuppr ⇒ 我方回复 ×(1 - repairSuppr)
    const repairSuppr = fleetRepairSuppr(fleet);
    const repairRawEff = repairRaw * (1 - repairSuppr);
    // ★ 12-06：删掉 REPAIR_CAP = 0.50 的「维修最多抵消 50% 火力」硬顶 —— 1 代没有这个概念，
    //   维修只受 maxHp 封顶与燃料约束（combat.js:2088-2102）。三层各自被抑制修理折一次。
    const supMul = 1 - repairSuppr;
    const repairByEff = {
      shield: repairByTotal.shield * supMul,
      armor: repairByTotal.armor * supMul,
      structure: repairByTotal.structure * supMul,
    };
    const repairPerSec = repairRawEff;   // 展示口径：三层之和（未扣封顶，因为封顶已删）
    // 偏导护盾（满盾起手的乘区）：只用于面板与探针估算，真正结算在 squadTick 里按每个单位实时盾量判。
    const deflFactor = deflectionFactor(capTraits.deflection, hitsPerRound, 1);
    // 面板净伤害：满盾起手时伤害先打盾，故只看盾的净速率（负则夹 0）。
    const incomingDps = Math.max(0, incomingRaw * (1 - dmgReduction) * deflFactor - repairByEff.shield);

    // 每波掉落（成员星币倍率进掉落，声望不吃）
    // ⚠️ 科技树·战利品协议是赏金**唯一**活乘区；精通点的 combatYieldMult 是死代码（本作不接）。
    const bountyMult = (Tch && Tch.bountyMult) ? Tch.bountyMult(state) : 1;
    // ★ 12-04 精英难度：星币也吃 drop ×1.2（1 代 systems/combat.js:1015 `rawIsk × getEliteDropMult`，
    //   与 592-596 那段旧注释写的「稀缺项豁免」不一致 —— 以实际代码为准，1 代是**全乘**）。
    //   死亡空间逐波走 ov.noLoot → 0，乘多少仍是 0，不动。
    // ★ 12-04：星币走逐杀口径后，这里只保留**乘区bundle**，具体每艘值多少由 Pirates.iskDropOf 给。
    const iskMultV = (ov.iskMult !== undefined) ? ov.iskMult : (raid ? raid.iskMult : 1);
    const creditFactor = ov.noLoot ? 0 : iskMultV * modCreditSum * bountyMult * (dm ? dm.drop : 1);
    // 本波编队被全歼能给多少星币（逐敌 iskDrop 之和 × 乘区）—— 只用于面板/探针展示；
    //   真实结算在 advance 收尾按 acc.kills 逐类折算，两者同源（同一张敌舰表、同一乘区）。
    let creditsPerWave = 0;
    if (creditFactor > 0) {
      if (Pirates && (Pirates.iskDropOfType || Pirates.iskDropOf)) {
        // ★ 12-12：按敌舰模板 key 取（1 代逐只 `enemy.iskDrop`），无 type 的旧编队退回按 kind
        for (const s of (fleet.ships || [])) {
          creditsPerWave += (s.type && Pirates.iskDropOfType)
            ? Pirates.iskDropOfType(faction, s.type)
            : (Pirates.iskDropOf ? Pirates.iskDropOf(band, s.kind || "normal", faction) : 0);
        }
        creditsPerWave *= creditFactor;
      }
    }
    // ★ 12-04：1 代 ISK → 本作星币（÷46，见文件头 iskToCredits 注释）。结算与展示必须同一除法。
    creditsPerWave = creditsPerWave / iskToCredits();
    // ⚠️ 功勋不在这里算：1 代 LP 只由「逐杀（精英/boss 按 clearLp 比例）」+「整轮肃清」给，
    //    与波数、人数都无关。见文件头 KILL_LP_* 常量与 advance 收尾的 killLpOf 结算。

    const fleetHp = fleet.totalHp;
    // 一波真实耗时 = 盾段 + 甲段 + 构段，每段含该层克制（与 fireSegments 同一口径）。
    // ⚠️ 旧写法 `fleetHp / squadDps` 是「无克制」的，会让 UI 的一波时长比实际偏长
    //    （ROUND_SEC=1 时实测激光队：无克制 2.12s vs 真实 1.86s；改时基后两者同比例放大）。
    let waveSec = 0;
    for (const L of LAYER_ORDER) {
      const d = layerDps(dpsByType, L, null, 1);   // 结构过载按满结构基准（倍率 1）估值
      if (!(d > 0)) { waveSec = Infinity; break; }
      waveSec += (fleet.hpSum[L] || 0) / d;
    }

    return {
      nodeId: nodeId,
      members: members,
      // ★ 12-06 逐单位血池（与 members 同下标）：承伤账本 squadLedgerNew 的唯一输入
      units: units,
      combatants: combatants,
      cnt: cnt,

      weaponDps: weaponDps,
      squadDps: squadDps,
      playerDodge: playerDodge,
      fleetHpSum: fleet.hpSum,   // 三防总量（layerAt 判定当前层用）
      dpsByType: dpsByType, jam, mark, swarm:droneFleet?.n||0,
      ammoRate: ammoRate,
      // T2 弹耗占比（每型 0~1）：段首按每船开关快照，供 settle 把 ammoUsed 分摊到两栈。
      ammoTier2Share: {
        laser:   ammoAllRate.laser   > 0 ? ammoTier2Rate.laser   / ammoAllRate.laser   : 0,
        missile: ammoAllRate.missile > 0 ? ammoTier2Rate.missile / ammoAllRate.missile : 0,
        cannon:  ammoAllRate.cannon  > 0 ? ammoTier2Rate.cannon  / ammoAllRate.cannon  : 0,
      },
      weapons: weapons,
      // ★ 12-04 精英难度：燃料显式 ×1.5（1 代 selectors.js:2666 eliteFuelMult）。
      //   叠加 HP×1.5 带来的齐射数 ×1.5 ⇒ 总燃料 ×2.25，与 1 代设计锚一致。
      fuelPerVolley: fuelPerVolley * (dm ? dm.fuel : 1),
      elite: dm,   // ★ 12-04：xp/drop 乘区由此透传给结算层（settle），普通档为 null
      masteryState: state,   // 军团精通：承伤账本按本舰结构比判最后防线时读取
      repairPerSec: repairPerSec,
      dmgReduction: dmgReduction,
      // ★ 舰体固有特性（2026-11-30）：三条特性的聚合结果与派生量。
      //   capitalTrait 供 squadTick 逐单位取（偏导/应激）；结构过载按账本现算，故不在此。
      capitalTrait: capTraits,
      deflectFactor: deflFactor,
      hitsPerRound: hitsPerRound,
      repairRaw: repairRaw,
      repairRawEff: repairRawEff,      // P1b：已扣抑制修理（emergencyRepair 分支要用这个）
      // ★ 12-06：成员三层上限之和（账本修理封顶与压力测试用）
      hpCaps: hpCaps,
      // ★ 12-06 分层修理（每秒恢复量，已扣抑制修理）：战斗账本按层作用，settle 不再看到单一池。
      repairBy: repairByEff,
      // 维修燃料（每秒，只在「该层真的在修」时计耗）：精英难度燃料 ×dm.fuel（1 代 calcFuelMult 同源）。
      repairFuelBy: {
        shield: repairFuelByTotal.shield * (dm ? dm.fuel : 1),
        armor: repairFuelByTotal.armor * (dm ? dm.fuel : 1),
        structure: repairFuelByTotal.structure * (dm ? dm.fuel : 1),
      },
      repairFuelVolley: repairFuelVolleyTotal * (dm ? dm.fuel : 1),
      repairSuppr: repairSuppr,        // P1b：boss 抑制修理强度（UI 提示用）
      auraMult: auraMult,              // P1b：编队光环倍率（UI 提示用）
      incomingRaw: incomingRaw,
      emergencyRepair: emergencyRepairSum,
      incomingDps: incomingDps,

      // 索敌模式门禁由作战理论·索敌研究等级决定；targetTier 仅用于观测与其他战斗规则。
      targetTier: maxTier,
      targetUnlocked: targetUnlockedFor(state, nodeId),

      // ★ 12-04：星币改逐杀后，这里给「本波编队期望星币」与「乘区 bundle」两件东西；
      //   结算层用 kills × iskDrop × creditFactor，展示层用 creditsPerWave（二者同源）。
      creditsPerWave: creditsPerWave,
      creditFactor: creditFactor,

      fleet: fleet,
      fleetHp: fleetHp,
      fleetDps: fleet.dps,
      evasion: fleet.evasion,
      split: fleet.split,
      band: band,
      compId: compId || "default",
      faction: faction,
      waveSec: waveSec,
    };
  }

  // ================================================================
  // 舰体固有特性 capitalTrait（1 代 systems/capital-combat.js:62-92 纯函数层）
  // ----------------------------------------------------------------
  // 1 代是**逐轮事件**：每轮敌方攻击阶段首 N 次命中护盾减伤 / 阶段末按甲损修甲 /
  //   按我方结构缺失层数提伤。本作铁律是 O(1) 纯闭式、绝不逐轮回放，故三条全部按
  //   「稳态等效」折算到**速率 / 乘区**，不改分段结构（整波跳除仍然成立）：
  //     deflection_shield   → 护盾段敌方伤害 ×(1 − reduction×min(hits,K)/K)。
  //                           K = 每轮期望命中次数（Σ 存活敌舰 hitCoeff）。推导：
  //                           一轮 K 发命中里前 hits 发各打 (1−red) 折，加权平均即上式（精确，非近似）。
  //     reactive_armor      → 装甲段额外维修速率 min(甲段净伤×restoreRate,
  //                           最大装甲×maxArmorRate/ROUND_SEC)；盾段/构段恒为 0。
  //     structure_overdrive → 全队火炮最终伤害 ×(1+layers×perLayer)，
  //                           layers 由**我方**结构缺失比例分档（见 structureOverdriveMult）。
  // 生效门禁：1 代 isCapitalCombatShip（type = capital|supercapital|titan）。本作没有
  //   type 字段，改为「船体数据带 capitalTrait」—— data/ships.js 已逐值照搬 6 艘
  //   （天穹/重垒/裂界 + 星冕/恒城/裁决）。泰坦未搬 hull 选择系统，故暂不给。
  // 小队聚合：本作是「队伍聚合血池」（没有单一一艘「本舰」），多艘旗舰的特性
  //   **不叠加**，同一条按强度取最优（与 P1b 索敌门禁「取队内最高舰级」同源）。
  // ================================================================
  const CAPITAL_TRAIT_IDS = ["deflection_shield", "reactive_armor", "structure_overdrive"];

  // 同 id 的两条特性谁更「强」——只用于小队聚合取最优，不参与任何数值计算。
  function traitStrength(t) {
    if (!t) return -1;
    if (t.id === "deflection_shield") return (Number(t.shieldHits) || 0) * 1000 + (Number(t.reduction) || 0);
    if (t.id === "reactive_armor") return (Number(t.restoreRate) || 0) * 1000 + (Number(t.maxArmorRate) || 0);
    if (t.id === "structure_overdrive") return (Number(t.maxLayers) || 0) * 1000 + (Number(t.perLayer) || 0);
    return -1;
  }

  // 从参战成员聚合三条特性（各取最优一条；缺失为 null）。
  function squadCapitalTraits(members) {
    const Data = _Data();
    const Ships = (Data && Data.Ships) ? Data.Ships : null;
    const out = { deflection: null, reactive: null, overdrive: null };
    if (!Ships || !Ships.shipById) return out;
    const best = { deflection: -1, reactive: -1, overdrive: -1 };
    for (const m of (members || [])) {
      const shp = Ships.shipById(m && m.shipId);
      const t = shp && shp.capitalTrait;
      if (!t || CAPITAL_TRAIT_IDS.indexOf(t.id) < 0) continue;
      const key = (t.id === "deflection_shield") ? "deflection"
        : (t.id === "reactive_armor") ? "reactive" : "overdrive";
      const s = traitStrength(t);
      if (s > best[key]) { best[key] = s; out[key] = t; }
    }
    return out;
  }

  // 偏导护盾乘区。盾见底（shieldLeft<=0）或没有命中 → 不触发（1 代 :69 同判定）。
  function deflectionFactor(trait, hitsPerRound, shieldLeft) {
    if (!trait || trait.id !== "deflection_shield") return 1;
    if (!(shieldLeft > 0) || !(hitsPerRound > 0)) return 1;
    const red = Math.max(0, Math.min(1, Number(trait.reduction) || 0));
    const hits = Math.max(0, Math.min(Number(trait.shieldHits) || 0, hitsPerRound));
    return 1 - red * (hits / hitsPerRound);
  }

  // 应激装甲：装甲段每秒额外维修。1 代是「每轮末按本轮甲损恢复」，
  // 除以 ROUND_SEC 即同一速率的连续表达（段内速率恒定 ⇒ 积分与逐轮求和精确相等）。
  function reactiveArmorRepairRate(trait, armorLossRate, maxArmor) {
    if (!trait || trait.id !== "reactive_armor") return 0;
    const loss = Math.max(0, Number(armorLossRate) || 0);
    if (!(loss > 0)) return 0;
    const restored = loss * Math.max(0, Number(trait.restoreRate) || 0);
    const cap = Math.max(0, Number(maxArmor) || 0) * Math.max(0, Number(trait.maxArmorRate) || 0) / ROUND_SEC;
    return Math.min(restored, cap);
  }

  // 结构过载：**按我方自己的结构缺失层数**提升全队火炮最终伤害。
  //   ⚠️ 1 代 gate 是 `getCapitalWeaponTraitMultiplier(ship, weaponType, c.hp, c.maxHp)`（combat.js:1787），
  //   c 是**玩家自己**的战斗状态，且这个倍率直接乘进 `damage`，对**敌方所有层**一视同仁 ——
  //   不是「敌方结构段才生效」，也不是按敌舰缺失血量算。本函数逐值照 1 代 :84-92。
  //   layers = min(maxLayers, floor((1 − 我方结构比 + 1e-9) / 0.10))。
  function structureOverdriveMult(trait, structureRatio) {
    if (!trait || trait.id !== "structure_overdrive") return 1;
    const perLayer = Math.max(0, Number(trait.perLayer) || 0);
    const maxLayers = Math.max(0, Math.floor(Number(trait.maxLayers) || 0));
    if (!(perLayer > 0) || maxLayers <= 0) return 1;
    const r = Number(structureRatio);
    const ratio = isFinite(r) ? Math.max(0, Math.min(1, r)) : 1;
    const layers = Math.min(maxLayers, Math.floor((1 - ratio + 1e-9) / 0.10));
    return layers > 0 ? (1 + layers * perLayer) : 1;
  }

  // 我方结构剩余比例（承伤账本口径）。shield/armor 是账本创建时抓的**当前**三防总量，
  //   账本内 layerEaten 只累计本 tick 的净伤 ⇒ 溢出到结构的部分 = net − 盾 − 甲。
  function playerStructureRatio(led) {
    if (!led || !(led.structure > 0)) return 1;
    const lost = Math.max(0, led.net - led.shield - led.armor);
    return Math.max(0, Math.min(1, (led.structure - lost) / led.structure));
  }

  // 当前「有弹 + 该层克制」下的实际 DPS
  //   dryMask 省略 = 全部弹种有弹（用于 prepareNode 预算「一波真实耗时」）
  //   cannonMult：结构过载的火炮倍率（**所有层**都乘，与 1 代一致；省略 = 无过载）
  function layerDps(dpsByType, layer, dryMask, cannonMult) {
    let d = dpsByType.drone || 0;
    const od = (cannonMult > 1) ? cannonMult : 1;
    for (const t of AMMO_TYPES) {
      let v = dpsByType[t] || 0;
      if (v <= 0) continue;
      if (dryMask && dryMask[t]) continue;
      if (od !== 1 && t === "cannon") v *= od;
      d += v * counterMult(t, layer);
    }
    return d;
  }

  // odMult 省略 = 1（满结构基准：fullWaveSec / fireSegments / 面板估值都走这条）。
  //   真正接线在 drainEnemies / volleyEnemies，逐段按 playerStructureRatio(led) 现算。
  function dpsAtLayer(P, layer, dryMask, odMult) {
    return layerDps(P.dpsByType, layer, dryMask, odMult);
  }

  // 一整波的耗时 = 盾段 + 甲段 + 构段（每段按该层克制后的 DPS 算）。
  // 这是闭式跳波的基础量：同一 dryMask 下它恒定，所以可以整除跳过 n 波。
  // 任意一层无火力（不可能有武器却 dps=0，只有「一件武器都没装」）→ Infinity。
  function fullWaveSec(P, dryMask) {
    const hs = P.fleetHpSum || { shield: 0, armor: 0, structure: 0 };
    let s = 0;
    for (const L of LAYER_ORDER) {
      const d = dpsAtLayer(P, L, dryMask);
      if (!(d > 0)) return Infinity;
      s += (hs[L] || 0) / d;
    }
    return s;
  }

  // ---- 闭式：把 dt 切成「换层」「某弹种打尽」「整波跳过」为界的若干段 ----
  // 事件上限 = 3 次换层 + 1 次整波跳 + 3 次换层 + 3 次弹尽 ≈ 10 段（SEG_GUARD=14），
  // 成本与 dt 完全无关（§14.5 红线）。
  //
  // ★ 2026-11-01 修「层不回卷」：旧实现在一次 dt 内 hp 单调增长且从不取模，
  //   一旦 hp ≥ fleetHp，layerAt 里的 remain 被 Math.max(0,…) 夹成 0，
  //   于是永久返回 "structure" —— 打穿第一支编队之后，新编队的护盾再也不会被考虑。
  //   后果：克制对「打盾」的武器（激光/导弹）永久失效、对「打结构」的武器（射弹）永久生效。
  //   修法两条：① 打穿一波立刻把刻度回卷（hp -= fleetHp）；
  //             ② 波首时三段耗时是恒定的，直接整除跳过 n 波，段数仍是常数。
  // 返回 { segs:[{sec,dps,layer,waves?}], dmg, waves, fireSec, ammoUsed, allDry, noWeapon }
  function fireSegments(P, res, dt, waveHp) {
    const stock = {};
    let hasWeapon = P.dpsByType.drone > 0;
    for (const t of AMMO_TYPES) {
      if (P.dpsByType[t] > 0) hasWeapon = true;
      stock[t] = Math.max(0, (res && res[AMMO_OF[t]]) || 0);
    }
    // 没武器 = 打不动（1 代同规则：无武器无伤害）
    if (!hasWeapon) return { segs: [], dmg: 0, waves: 0, fireSec: 0, ammoUsed: null, allDry: false, noWeapon: true };
    if (!(dt > 0)) return { segs: [], dmg: 0, waves: 0, fireSec: 0, ammoUsed: null, allDry: false, noWeapon: false };

    const dryMask = { laser: false, missile: false, cannon: false };
    const dryAt = {};
    for (const t of AMMO_TYPES) {
      const rate = P.ammoRate[t] || 0;
      dryAt[t] = (P.dpsByType[t] > 0 && rate > 0) ? (stock[t] / rate) : Infinity;
    }

    // 三防层边界（累计伤害刻度）：shield → armor → structure
    const b = P.fleetHpSum || { shield: 0, armor: 0, structure: 0 };
    const hpOf = [b.shield || 0, b.armor || 0, b.structure || 0];
    const bound = [hpOf[0], hpOf[0] + hpOf[1], P.fleetHp];

    // 传入刻度已经是「本队累计伤害」，理论上应在 [0, fleetHp)；越界则先折算成完整波
    let hp = Math.max(0, waveHp || 0);
    let waves = 0;
    if (P.fleetHp > 0 && hp >= P.fleetHp) {
      const k = Math.floor(hp / P.fleetHp);
      hp -= k * P.fleetHp;
      waves += k;
    }

    let t = 0, dmg = 0;
    const segs = [];
    const usedAmmo = { laser: 0, missile: 0, cannon: 0 };
    let allDry = false;

    // 波首整波跳除：同一 dryMask 下每波耗时恒定 → 一次整除跨过任意多波
    function skipWholeWaves() {
      const tf = fullWaveSec(P, dryMask);
      if (!isFinite(tf) || tf <= 1e-9) return 0;
      let k = Math.floor((dt - t) / tf);
      if (k < 1) return 0;
      // 弹药约束：跳过的波不能跨过任何弹种的打空时刻
      for (const ty of AMMO_TYPES) {
        if (P.dpsByType[ty] > 0 && !dryMask[ty] && isFinite(dryAt[ty])) {
          const ka = Math.floor(Math.max(0, dryAt[ty] - t) / tf);
          if (ka < k) k = ka;
        }
      }
      if (k < 1) return 0;
      waves += k;
      dmg += k * P.fleetHp;
      t += k * tf;
      for (const L of LAYER_ORDER) {
        const d = dpsAtLayer(P, L, dryMask);
        const sec = (hpOf[LAYER_ORDER.indexOf(L)] || 0) / d;
        if (!(sec > 0)) continue;
        segs.push({ sec: sec * k, dps: d, layer: L, waves: k });
        for (const ty of AMMO_TYPES) {
          if (P.dpsByType[ty] > 0 && !dryMask[ty]) usedAmmo[ty] += (P.ammoRate[ty] || 0) * sec * k;
        }
      }
      // 跳完必须补做「打空翻转」：t 可能正好落在 dryAt 上，不翻的话下一段会拿已耗尽的
      // 弹种继续开火（实测：弹药只够 3 波时会白打一段盾，开火 6.615s 而非 5.571s）。
      for (const ty of AMMO_TYPES) {
        if (!dryMask[ty] && isFinite(dryAt[ty]) && dryAt[ty] <= t + 1e-9) dryMask[ty] = true;
      }
      return k;
    }

    for (let guard = 0; guard < SEG_GUARD && t < dt - 1e-9; guard++) {
      // A) 波首 → 尝试整波跳除
      if (hp < 1e-9 && skipWholeWaves() > 0) continue;

      const layer = layerAt(P, hp);
      const dps = dpsAtLayer(P, layer, dryMask);
      if (dps <= 0) { allDry = true; break; }

      const li = LAYER_ORDER.indexOf(layer);
      const needDmg = Math.max(0, bound[li] - hp);
      // ⚠️ hp 必须吸到层边界上再继续：needDmg/dps 的除法往返会让 hp 停在边界下方 1e-12 处，
      //    那时 layerAt 仍判「当前层」而 needDmg≈0 —— 若把 tLayer 当 Infinity，整段剩余时间都会
      //    按这一层算。实测：dt=900 的纯导弹一场因此少算 19 波（−1.26%），段里出现 898 秒的 shield。
      if (needDmg <= 1e-9) {
        if (li < 2) { hp = bound[li]; continue; }   // 空层 / 贴合边界 → 跨到下一层
        hp = 0; waves++; continue;                   // 已经打穿 → 回卷
      }
      const tLayer = needDmg / dps;

      let tDry = Infinity;
      for (const ty of AMMO_TYPES) {
        if (P.dpsByType[ty] > 0 && !dryMask[ty] && isFinite(dryAt[ty]) && dryAt[ty] > t + 1e-9) {
          if (dryAt[ty] < tDry) tDry = dryAt[ty];
        }
      }

      const step = Math.max(0, Math.min(dt - t, tLayer, tDry - t));
      if (step <= 1e-9) {
        // 事件正好落在当前时刻：先结算弹尽，避免空转
        let flipped = false;
        for (const ty of AMMO_TYPES) {
          if (!dryMask[ty] && isFinite(dryAt[ty]) && dryAt[ty] <= t + 1e-9) { dryMask[ty] = true; flipped = true; }
        }
        if (!flipped) break;
        continue;
      }

      const d = dps * step;
      dmg += d;
      hp += d;
      for (const ty of AMMO_TYPES) {
        if (P.dpsByType[ty] > 0 && !dryMask[ty]) usedAmmo[ty] += (P.ammoRate[ty] || 0) * step;
      }
      segs.push({ sec: step, dps: dps, layer: layer });
      t += step;

      for (const ty of AMMO_TYPES) {
        if (!dryMask[ty] && isFinite(dryAt[ty]) && dryAt[ty] <= t + 1e-9) dryMask[ty] = true;
      }

      // ★ 回卷：本波打穿 → 刻度归零，下一轮 layerAt 从 shield 重新开始
      if (P.fleetHp > 0 && hp >= bound[2] - 1e-9) {
        hp -= P.fleetHp;
        if (hp < 1e-9) hp = 0;
        waves++;
      }
    }

    if (!allDry) {
      let anyLive = P.dpsByType.drone > 0;
      for (const ty of AMMO_TYPES) if (P.dpsByType[ty] > 0 && !dryMask[ty]) anyLive = true;
      allDry = !anyLive;
    }

    const ammoUsed = {};
    for (const ty of AMMO_TYPES) {
      if (usedAmmo[ty] > 0) ammoUsed[AMMO_OF[ty]] = Math.min(stock[ty], usedAmmo[ty]);
    }
    return { segs: segs, dmg: dmg, waves: waves, fireSec: t, ammoUsed: ammoUsed, allDry: allDry, noWeapon: false };
  }

  // ---- 焦点战场：逐轮真掷骰（1 轮 = ROUND_SEC 秒）。成本 = 轮数 × 武器数，有封顶 ----
  // 公式与 1 代 combatTick 一致：逐武器判命中（hit^1.4 系数）→ 乘当前层克制 → 乘伤害浮动。
  // 与闭式同量纲：E[单轮伤害] = Σ 单发伤害 × 命中率 × 克制 = dpsByType × 克制，故两路长期收益一致。
  function simulateVolley(P, res, sec, waveHp) {
    const span = Math.max(0, sec || 0);
    const roundsF = span / ROUND_SEC;                                  // 这段时长等于多少轮
    const rounds = Math.max(1, Math.min(SIM_MAX_ROUNDS, Math.ceil(roundsF)));
    const roundSec = roundsF / rounds;         // 每轮实际占比（<1 = 本 tick 只够打零点几轮）
    const stock = {};
    for (const t of AMMO_TYPES) stock[t] = Math.max(0, (res && res[AMMO_OF[t]]) || 0);
    let dmg = 0, hits = 0, misses = 0, hp = Math.max(0, waveHp || 0);
    if (P.fleetHp > 0) hp %= P.fleetHp;
    for (let r = 0; r < rounds; r++) {
      const layer = layerAt(P, hp);
      let roundDmg = 0;
      for (const w of P.weapons) {
        const t = w.type;
        // 一轮打一发；本 tick 只覆盖零点几轮时，伤害与弹耗都按 roundSec 折算（两者同步，弹药经济不漂）
        const cost = (w.ammoCost || 0) * roundSec;
        if (cost > 1e-12 && stock[t] < cost) { misses++; continue; }   // 该弹种打空 → 这门炮哑火
        if (cost > 1e-12) stock[t] -= cost;
        if (Math.random() < w.hitChance) {
          hits++;
          // ⚠️ 本函数已不是生产路径（生产走 volleyEnemies，带承伤账本）。结构过载需要「我方
          //   结构比」，这里没有账本 ⇒ 保持满结构基准（倍率 1），禁止在此自造第二条口径。
          roundDmg += w.dmg * counterMult(t, layer) * damageVariance() * roundSec;
        } else {
          misses++;
        }
      }
      dmg += roundDmg;
      hp += roundDmg;
      // ★ 回卷（与闭式同一规则）：打穿本波 → 刻度归零，下一轮 layerAt 从 shield 重新开始。
      //   不修的话跨波后 layer 永远锁死 structure，焦点战场与非焦点战场会算出两套结果。
      if (P.fleetHp > 0) {
        hp %= P.fleetHp;
        // 层边界吸附（同闭式）：停在边界下方会被 layerAt 判成上一层
        const hs2 = P.fleetHpSum || {};
        const b0 = hs2.shield || 0, b1 = b0 + (hs2.armor || 0);
        if (Math.abs(hp - b0) < 1e-6) hp = b0;
        else if (Math.abs(hp - b1) < 1e-6) hp = b1;
      }
    }
    const ammoUsed = {};
    for (const t of AMMO_TYPES) {
      const before = Math.max(0, (res && res[AMMO_OF[t]]) || 0);
      const used = before - stock[t];
      if (used > 0) ammoUsed[AMMO_OF[t]] = used;
    }
    let anyLeft = P.weapons.some(w=>w.type==="drone");
    for (const t of AMMO_TYPES) if (P.ammoRate[t] > 0 && stock[t] > 0) anyLeft = true;
    return { dmg: dmg, hits: hits, misses: misses, ammoUsed: ammoUsed, allDry: P.weapons.length > 0 && !anyLeft };
  }

  // ================================================================
  // 逐敌实例（2026-11-27 P1a，用户拍板 D1 = 路线 B）
  // ----------------------------------------------------------------
  // 1 代 combat.js 敌方是 c.enemies[]，每只独立三防、独立判死（defeated）。
  // 本作 P0 之前只有一条聚合血条（state.combatWaveHp 一个数字），UI 的三张敌舰卡
  // 是按「总进度百分比」线性摊算的 —— 后果是「谁先死」恒等于 ships[] 数组顺序，
  // 克制 ×1.25 也只能作用在整队总量上，无法表达「第 2 只已在打结构、精英还满盾」。
  //
  // P1a 起真实状态 = state.combatEnemies[nodeId] = [{k, hp:[盾,甲,构]}]
  //   · k = "n" | "e" | "b"（kind 短码，存档省字节，同时用于「档期编队是否变了」的校验）
  //   · hp 下标与 LAYER_ORDER 对齐（0=shield 1=armor 2=structure）
  //   · 「已死」= 三层全 ≤ 0，不另存 defeated（避免脏档出现「hp>0 但 defeated」两本账）
  //   · 当前目标 = 第一个还活着的（P1a 不做玩家选目标，那是 P1b）
  //
  // ★ 耗时等价性（本轮最关键的推导，保证 P0 的整轮折叠一行都不用改）：
  //     聚合一波 = Σ_层 总血[层] / 该层DPS
  //     逐敌一波 = Σ_船 Σ_层 该船[层] / 该层DPS
  //   两者恒等（每只船的三层都要完整打穿，线性可加）。
  //   ⇒ waveSecFrom / fullWaveSec / expectedRound 全部沿用，离线折叠精度不变。
  //   层间「时序」不同（聚合是全队一起换层，逐敌是一船只一只船换层），但总时长相同。
  // ================================================================

  // ================================================================
  // P1b · 索敌模式：combat_targeting Lv1–3 逐级开放策略，Lv4–5 继续加命中；阵型选择独立设置。
  // ================================================================
  const TARGET_MODES = [
    { id: "formation", name: "顺序索敌", desc: "永远打第一个还活着的目标；默认策略", level: 0 },
    { id: "highest_damage", name: "优先最高攻击", desc: "先打 baseDamage 最高的目标", level: 1 },
    { id: "elite", name: "优先精英", desc: "先打精英，没有精英则回落到顺序索敌", level: 2 },
    { id: "lowest_hp", name: "优先最低生命", desc: "先打剩余总血最少的目标，快速减员", level: 2 },
    { id: "boss", name: "优先 BOSS", desc: "先打 BOSS，没有 BOSS 则回落", level: 3 },
    { id: "highest_hp", name: "优先最高生命", desc: "先啃最硬的目标，配 AOE 时避免溢出浪费", level: 3 },
  ];
  const FORMATION_MODES = [
    { id: "standard", name: "标准阵型", desc: "不附加阵型效果" },
    { id: "assault", name: "突击阵列", desc: "提高小队武器伤害", tech: "formation_assault" },
    { id: "bastion", name: "壁垒阵列", desc: "降低小队成员受到的伤害", tech: "formation_bastion" },
    { id: "volley", name: "协同轮射", desc: "提高小队命中与主动维修", tech: "formation_volley" },
  ];
  const KIND_OF_CODE = { n: "normal", e: "elite", b: "boss" };

  function targetingLevelOf(state) {
    const T = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    return (T && T.levelOf) ? T.levelOf(state, "combat_targeting") : 0;
  }

  function targetModeUnlockedFor(state, nodeId, mode) {
    const id = normalizeTargetMode(mode);
    const def = TARGET_MODES.find(x => x.id === id);
    return !!def && targetingLevelOf(state) >= (def.level || 0);
  }

  function formationLevelOf(state, mode) {
    const def = FORMATION_MODES.find(x => x.id === mode);
    const T = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    return def && def.tech && T && T.levelOf ? Math.max(0, T.levelOf(state, def.tech)) : 0;
  }

  function formationUnlockedModes(state) {
    return FORMATION_MODES.filter(x => x.id === "standard" || formationLevelOf(state, x.id) > 0);
  }

  function formationModeOf(state, nodeId) {
    const raw = state && state.combatFormations ? state.combatFormations[nodeId] : "standard";
    const mode = FORMATION_MODES.some(x => x.id === raw) ? raw : "standard";
    return mode === "standard" || formationLevelOf(state, mode) > 0 ? mode : "standard";
  }

  function formationStatsOf(state, nodeId) {
    const mode = formationModeOf(state, nodeId);
    return formationStatsAt(mode, formationLevelOf(state, mode));
  }

  function formationStatsAt(mode, level) {
    return {
      mode: mode, level: level,
      damageMult: mode === "assault" ? 1 + level * 0.015 : 1,
      dmgRed: mode === "bastion" ? level * 0.01 : 0,
      hitMult: mode === "volley" ? 1 + level * 0.01 : 1,
      repairMult: mode === "volley" ? 1 + level * 0.01 : 1,
    };
  }

  function normalizeTargetMode(mode) {
    const v = String(mode || "formation");
    for (const m of TARGET_MODES) if (m.id === v) return v;
    return "formation";                      // 非法值 → 1 代同规则 `normalizeCapitalTargetingMode`
  }

  function targetModeName(mode) {
    const m = normalizeTargetMode(mode);
    for (const x of TARGET_MODES) if (x.id === m) return x.name;
    return TARGET_MODES[0].name;
  }

  // 未研究到对应等级时强制回落顺序索敌；保留存档选择，研究完成后自动恢复。
  function targetModeOf(state, nodeId, unlocked) {
    const raw = (state && state.combatTargeting) ? state.combatTargeting[nodeId] : "";
    const mode = normalizeTargetMode(raw);
    return targetModeUnlockedFor(state, nodeId, mode) ? mode : "formation";
  }

  // 索敌理论 Lv1 起开放额外索敌模式，不再依赖参战舰船等级。
  function targetUnlockedFor(state, nodeId) {
    return targetingLevelOf(state) >= 1;
  }

  // 写入索敌模式（UI 唯一入口）。非法值 / 未解锁 → 拒绝。
  //   · 选 "formation" = 删 key（存档不存默认值，保持干净）
  //   · 未解锁但存档里已有旧值（例如旗舰撤退了）→ 不在这里清，让 targetModeOf 强制回落，
  //     这样玩家把旗舰调回来时模式自动恢复。
  function setTargetMode(state, nodeId, mode) {
    const m = normalizeTargetMode(mode);
    if (m !== mode) return { ok: false, reason: "invalid" };
    if (!targetModeUnlockedFor(state, nodeId, m)) return { ok: false, reason: "locked" };
    if (!state.combatTargeting || typeof state.combatTargeting !== "object") state.combatTargeting = {};
    if (m === "formation") delete state.combatTargeting[nodeId];
    else state.combatTargeting[nodeId] = m;
    return { ok: true, mode: m };
  }

  function setFormationMode(state, nodeId, mode) {
    const m = String(mode || "");
    if (!FORMATION_MODES.some(x => x.id === m)) return { ok: false, reason: "invalid" };
    if (m !== "standard" && formationLevelOf(state, m) < 1) return { ok: false, reason: "locked" };
    if (!state.combatFormations || typeof state.combatFormations !== "object") state.combatFormations = {};
    if (m === "standard") delete state.combatFormations[nodeId];
    else state.combatFormations[nodeId] = m;
    return { ok: true, mode: m };
  }

  function enemyTotalHp(e) {
    if (!e || !e.hp) return 0;
    return Math.max(0, e.hp[0] || 0) + Math.max(0, e.hp[1] || 0) + Math.max(0, e.hp[2] || 0);
  }

  // 从逐敌数组里挑目标 → 下标；全灭返回 -1。
  // ships = P.fleet.ships（**同序**，enemiesFromFleet 保序），只用来取 baseDamage。
  function pickTarget(list, mode, ships) {
    if (!Array.isArray(list) || !list.length) return -1;
    const m = normalizeTargetMode(mode);
    let firstAlive = -1, byKind = -1, bestIdx = -1, bestVal = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!enemyAlive(e)) continue;
      if (firstAlive < 0) firstAlive = i;
      if (m === "formation") return i;                    // 第一个活的，直接返回
      const kind = KIND_OF_CODE[e.k] || "normal";
      if (byKind < 0 && ((m === "elite" && kind === "elite") || (m === "boss" && kind === "boss"))) byKind = i;
      if (m === "highest_damage") {
        const v = (ships && ships[i] && Number(ships[i].baseDamage)) || 0;
        if (bestIdx < 0 || v > bestVal) { bestIdx = i; bestVal = v; }
      } else if (m === "lowest_hp") {
        const v = enemyTotalHp(e);
        if (bestIdx < 0 || v < bestVal) { bestIdx = i; bestVal = v; }
      } else if (m === "highest_hp") {
        const v = enemyTotalHp(e);
        if (bestIdx < 0 || v > bestVal) { bestIdx = i; bestVal = v; }
      }
    }
    if (firstAlive < 0) return -1;
    if (m === "elite" || m === "boss") return byKind >= 0 ? byKind : firstAlive;   // 1 代回落 living[0]
    return bestIdx >= 0 ? bestIdx : firstAlive;
  }

  // ================================================================
  // P1b · boss 特殊机制（1 代 combat.js 逐字段照搬）
  // ----------------------------------------------------------------
  // 1 代 ENEMY_DATABASE 里带这些字段的**只有两条**：
  //   precursor_warden（先驱守望者 lv95） / deathspace_10_overlord（亡灵统御者 lv110，死亡空间第 10 层）
  //   五字段：bossHealPct / bossHealEvery / enrageMul / enrageAt / repairSuppr
  // 本作现有 15 条据点 boss 在 1 代**全都没有**这些字段（已逐条核过），所以数据层保持不放，
  //   机制在此实装，供 P4 搬死亡空间 boss 时直接挂数据。
  // ================================================================

  // 编队光环：1 代 combat.js:1967 —— `maxAura = max(存活敌 auraDamage || 1)`，非 aura 单位伤害 ×maxAura。
  function fleetAuraMult(fleet) {
    let m = 1;
    for (const s of ((fleet && fleet.ships) || [])) {
      const a = Number(s && s.auraDamage) || 1;
      if (a > m) m = a;
    }
    return m;
  }

  // 抑制修理：1 代 combat.js:284-290 —— 存活 boss 带 repairSuppr 时，我方回复 ×(1 - repairSuppr)。
  function fleetRepairSuppr(fleet) {
    let s = 0;
    for (const sh of ((fleet && fleet.ships) || [])) {
      const v = Number(sh && sh.repairSuppr) || 0;
      if (v > s) s = v;
    }
    return Math.min(0.95, s);      // 1 代原值 0.4，这里只做兜底防止配成 1 变成「永不维修」
  }

  // 该编队是否含「相位重构」boss（每 N 轮回血）—— 回血让单波时长不再是解析式
  function fleetHasHealer(fleet) {
    for (const s of ((fleet && fleet.ships) || [])) if (s && Number(s.bossHealPct) > 0) return true;
    return false;
  }

  const REMAIN_PROBE_MAX = 3600;      // 有回血时「一波时长」试算上限（1 小时一波已属荒谬 → 打不穿）
  const INF_AMMO_RES = { ammo_laser: 1e15, ammo_missile: 1e15, ammo_cannon: 1e15 };

  const KIND_CODE = { normal: "n", elite: "e", boss: "b" };

  // ================================================================
  // P1c · 敌方火力变量化（2026-11-27，用户拍板 A：严格 1 代口径，不做平衡补偿）
  // ----------------------------------------------------------------
  // 1 代 `systems/combat.js` 每轮重算「存活敌舰」的火力，本作 P1b 之前是「按满编一次算」，
  // 后果：① 索敌模式只有进攻收益、打掉最凶的那只不减少挨打；② aura 持有者死后光环不消失；
  // ③ enrageMul 是「随自身血量变化」的量，火力不变量化就无处落脚。
  //
  // 关键约束（§14.5 红线）：敌方火力是**分段常数** —— 一套编队至多 6 舰，每死一舰变一次，
  // 所以一整波最多 6 段闭式，成本 O(6) 而非 O(dt)。**禁止逐 volley 模拟**。
  // 与耗时的等价性：段内火力恒定 ⇒ ∫DPS·dt = Σ(该段存活者火力 × 该段时长)，是精确值不是近似。
  // ================================================================

  // 每舰的静态系数（一次算，逐段复用）。hitCoeff 内含 Math.pow(hit^1.4)，
  // 放进逐段循环会让 6 舰 × 数十段 = 数百次 pow，故预计算。
  function enemyShotProfile(P, fleet) {
    const ships = (fleet && fleet.ships) || [];
    const out = [];
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i] || {};
      const mh = s.maxHp || {};
      const maxTotal = (Math.max(0, mh.shield || 0) + Math.max(0, mh.armor || 0) + Math.max(0, mh.structure || 0))
        || (Number(s.total) || 0);
      out.push({
        dps: (Number(s.baseDamage) || 0) * hitCoeff(Math.max(1,s.hit-(P.jam||0)), P.playerDodge) / ROUND_SEC,
        // 命中概率单独留存：偏导护盾要按「每轮期望命中次数 K」分摊前 N 发减伤，
        // K 只由存活者的命中率决定（与伤害量无关）。
        hit: hitCoeff(Math.max(1,s.hit-(P.jam||0)), P.playerDodge),
        // ★ 12-06 逐单位承伤：上面的 dps/hit 用的是**队均闪避**（P.playerDodge），
        //   只够队级估算与面板。逐单位账本要按每个单位自己的闪避现算
        //   （1 代 resolveTargetDamage:1910 对每个目标各自 calcDamage(attacker.hit, 该目标 dodge)），
        //   故这里把原始命中值与 baseDamage 一并留出来。
        hitRaw: Math.max(1, Number(s.hit) || 0),
        baseDamage: Number(s.baseDamage) || 0,
        aura: Number(s.auraDamage) || 0,
        suppr: Number(s.repairSuppr) || 0,
        enrageMul: Number(s.enrageMul) || 0,
        enrageAt: Number(s.enrageAt) || 0,
        maxTotal: maxTotal,
      });
    }
    return out;
  }

  // 当前**存活者**的瞬时火力（含光环 / 狂暴）+ 抑制修理强度。
  // ★ 光环只由存活者提供（1 代 :1967），持有者被打死 → 其余敌舰立刻掉回原伤害。
  // ★ 狂暴按「自身」血量比判定（不是队伍均值），1 代 useEnrage 的语义。
  function aliveFire(profile, list) {
    const n = list ? list.length : 0;
    let aura = 1, suppr = 0;
    for (let i = 0; i < n; i++) {
      if (!enemyAlive(list[i])) continue;
      const p = profile[i];
      if (!p) continue;
      if (p.aura > aura) aura = p.aura;
      if (p.suppr > suppr) suppr = p.suppr;
    }
    let raw = 0, hits = 0;
    for (let i = 0; i < n; i++) {
      if (!enemyAlive(list[i])) continue;
      const p = profile[i];
      if (!p) continue;
      let d = p.dps * (p.aura > 0 ? 1 : aura);
      if (p.enrageMul > 1 && p.enrageAt > 0 && p.maxTotal > 0) {
        if (enemyTotalHp(list[i]) / p.maxTotal < p.enrageAt) d *= p.enrageMul;
      }
      raw += d;
      hits += p.hit || 0;              // 每轮期望命中次数（偏导护盾分摊用）
    }
    return { raw: raw, suppr: Math.min(0.95, suppr), hitsPerRound: hits };
  }

  // ★ 12-06 三层血量分段闭式 —— 1 代 combat.js:2088-2102 分层修理的连续化口径。
  //   1 代：每轮「伤害按盾→甲→构逐层溢出」后「每件维修器修自己 combat.target 那层，满则不修」。
  //   本作战斗早已连续化（fireSegments 按秒推进），故等价成净速率模型：
  //     · 承伤层 L = 第一个还有血的层，伤害全打在它身上
  //     · L 的净速率 = dmgRate − rep[L]（> 0 表示在掉）
  //     · L 打穿后它的 rep 继续有效（修了立刻被打掉）⇒ 溢出给内层前先扣掉 rep[L]
  //     · 非承伤层按各自 rep 涨，封顶 caps（1 代「满则不修」）
  //   段内四大速率都是常数 ⇒ 拐点只有「某层归零 / 某层涨满 / 时间到」，段数 ≤ 3×2，
  //   与 dt 无关 —— 离线 O(1) 红线守住。
  // 返回 { hp, sec, withdrew, repSec }；repSec = 每层「真的在修」的秒数（燃料账与防御经验用）。
  function evolveLayers(hpIn, capsIn, repIn, dmgRate, sec) {
    const hp = {
      shield: Math.max(0, (hpIn && hpIn.shield) || 0),
      armor: Math.max(0, (hpIn && hpIn.armor) || 0),
      structure: Math.max(0, (hpIn && hpIn.structure) || 0),
    };
    const caps = {
      shield: Math.max(0, (capsIn && capsIn.shield) || 0),
      armor: Math.max(0, (capsIn && capsIn.armor) || 0),
      structure: Math.max(0, (capsIn && capsIn.structure) || 0),
    };
    const rep = {
      shield: Math.max(0, (repIn && repIn.shield) || 0),
      armor: Math.max(0, (repIn && repIn.armor) || 0),
      structure: Math.max(0, (repIn && repIn.structure) || 0),
    };
    const repSec = { shield: 0, armor: 0, structure: 0 };
    const total = Math.max(0, sec || 0);
    let left = total;
    let dmg = Math.max(0, dmgRate || 0);
    let withdrew = false;
    if (hp.structure <= 1e-9 && hp.shield + hp.armor <= 1e-9)
      return { hp, sec: 0, withdrew: true, repSec };
    // 已耗尽的外层维修只抵消来伤，不能同时回填血量再抵消一次。
    // 每个时间段只推进到当前层耗尽，随后把剩余火力交给下一层。
    for (let li = 0; li < 3 && left > 0; li++) {
      const k = LAYER_ORDER[li];
      if (caps[k] <= 0 && hp[k] <= 0) continue;
      const net = dmg - rep[k];
      const step = net > 0 ? Math.min(left, hp[k] / net) : left;
      for (let i = 0; i < 3; i++) {
        const key = LAYER_ORDER[i];
        if (!(rep[key] > 0) || !(caps[key] > 0)) continue;
        if (i <= li && dmg > 0) {
          repSec[key] += step;
        } else if (i >= li) {
          const active = Math.min(step, Math.max(0, caps[key] - hp[key]) / rep[key]);
          repSec[key] += active;
          hp[key] += rep[key] * active;
        }
      }
      if (dmg > 0) hp[k] = Math.max(0, Math.min(caps[k], hp[k] - net * step));
      left -= step;
      if (net <= 0) break;
      dmg = net;
      if (k === "structure" && hp[k] <= 1e-9) withdrew = true;
    }
    return { hp: hp, sec: Math.max(0, total - left), withdrew: withdrew, repSec: repSec };
  }

  // ================================================================
  // 逐单位承伤账本（1 代 legion-combat-squad.js 编队口径）
  // ----------------------------------------------------------------
  // 1 代编队 = **每个单位独立三层血池**：
  //     · 玩家 state.combat.hp；NPC npc.combatHp（legion-combat-squad.js:936）
  //     · 敌人每次攻击单独随机选一个目标（:916 selectLegionCombatTarget，等概率，
  //       无嘲讽/仇恨/玩家保护），伤害按**目标自身**的闪避/护盾缓解/DCU 结算（:1888）
  //     · 离线用 1/N 期望分摊（:1819 distribute，:1897 share = 1/n）
  //   本作是分段闭式推进（不逐轮回放），故统一采用 1 代**离线口径**：
  //     · 每个存活单位承受「按**自己闪避**算出的原始火力」× 1/N ——
  //       注意不是 Σraw/N：1 代每个目标各自 calcDamage，再乘 share（:1910 与 :1897）
  //     · 单位三层各自 evolveLayers 闭式推进；减伤/维修/应急/偏导/应激**各自独立**
  //       （不再全队求和后统一封顶 —— 那会把 3 件 12% 减伤变成 36% 打进一个 50% 顶）
  //     · 某单位三层打空 → 该单位退出战斗，N 减小，剩余单位继续
  //     · 全员退出 → wiped（全队瓦解才撤离返港）
  // 段数上界 = 单位数 × 3 层 × (3 拐点 + 守卫) ≤ 3×3×4 = 36，与 dt 无关，O(1) 守住。
  // ================================================================
  function squadLedgerNew(P, profile, opts) {
    const o = opts || {};
    // hpBudget 逐成员覆盖（advance 多段推进时血量已不是 prepareNode 读到的那个）
    const budget = (o.units && Array.isArray(o.units)) ? o.units : null;
    const byId = {};
    if (budget) for (const b of budget) if (b && b.id != null) byId[String(b.id)] = b;
    const src = (P && Array.isArray(P.units)) ? P.units : [];
    const units = [];
    for (let i = 0; i < src.length; i++) {
      const s = src[i];
      const bh = (byId[String(s.id)] && byId[String(s.id)].hp) ? byId[String(s.id)].hp : null;
      const hp = {
        shield: Math.max(0, (bh ? bh.shield : (s.hp && s.hp.shield)) || 0),
        armor: Math.max(0, (bh ? bh.armor : (s.hp && s.hp.armor)) || 0),
        structure: Math.max(0, (bh ? bh.structure : (s.hp && s.hp.structure)) || 0),
      };
      const caps = {
        shield: Math.max(0, (s.caps && s.caps.shield) || 0),
        armor: Math.max(0, (s.caps && s.caps.armor) || 0),
        structure: Math.max(0, (s.caps && s.caps.structure) || 0),
      };
      // 上限不得低于当前血量（否则「满血」会被判成超上限、修理永远不触发）
      for (const k of LAYER_ORDER) if (caps[k] < hp[k]) caps[k] = hp[k];
      // 预计算「本单位 × 本编队每只敌舰」的命中系数与每秒伤害（一次算，逐段复用）
      const dodge = Math.max(0, s.dodge || 0);
      const hitOf = new Array(profile.length);
      const dpsOf = new Array(profile.length);
      for (let j = 0; j < profile.length; j++) {
        const p = profile[j] || {};
        const hc = hitCoeff(p.hitRaw || 0, dodge);
        hitOf[j] = hc;
        dpsOf[j] = (Number(p.baseDamage) || 0) * hc / ROUND_SEC;
      }
      const alive = (hp.shield + hp.armor + hp.structure) > 1e-9;
      units.push({
        id: s.id, name: s.name, shipId: s.shipId, wing:s.wing,
        hp: hp, hp0: { shield: hp.shield, armor: hp.armor, structure: hp.structure },
        caps: caps, dodge: dodge,
        red: Math.max(0, Math.min(DMG_RED_CAP, s.red || 0)),
        repBy: {
          shield: Math.max(0, (s.repBy && s.repBy.shield) || 0),
          armor: Math.max(0, (s.repBy && s.repBy.armor) || 0),
          structure: Math.max(0, (s.repBy && s.repBy.structure) || 0),
        },
        repFuelBy: {
          shield: Math.max(0, (s.repFuelBy && s.repFuelBy.shield) || 0),
          armor: Math.max(0, (s.repFuelBy && s.repFuelBy.armor) || 0),
          structure: Math.max(0, (s.repFuelBy && s.repFuelBy.structure) || 0),
        },
        emergency: Math.max(0, s.emergencyRepair || 0),
        trait: s.capitalTrait || null,
        hitOf: hitOf, dpsOf: dpsOf,
        alive: alive, withdrew: !alive,
        rawSec: 0, dmgSec: 0, repSec: 0, traitRep: 0,
        repSecBy: { shield: 0, armor: 0, structure: 0 },
        repFuelUsed: 0,
      });
    }
    const led = {
      war:warLedger(P.masteryState||o.masteryState,o.war,units.length),
      profile: profile,
      units: units,
      masteryState: P.masteryState || (o && o.masteryState) || null,
      nAlive: 0,
      // 队级只剩「结构过载」（它作用于**输出侧**，而输出侧仍用聚合 dps）；
      // 偏导 / 应激装甲逐单位各自（见 squadTick）
      trait: { overdrive: (P && P.capitalTrait && P.capitalTrait.overdrive) || null },
      // 队均减伤（只用于面板展示 / 旧估算入口，结算不用它）
      red: Math.max(0, Math.min(1, (P && P.dmgReduction) || 0)),
      repairRaw: Math.max(0, (P && P.repairRaw) || 0),
      emergency: 0,
      hpPool: Infinity,
      hp: { shield: 0, armor: 0, structure: 0 },
      caps: { shield: 0, armor: 0, structure: 0 },
      rawSec: 0, repSec: 0, dmgSec: 0, traitRep: 0, net: 0, layerEaten: 0,
      repSecBy: { shield: 0, armor: 0, structure: 0 },
      repFuelUsed: 0,
      repBy: { shield: 0, armor: 0, structure: 0 },
      repFuelBy: { shield: 0, armor: 0, structure: 0 },
      wiped: false,
    };
    squadRefresh(led);
    return led;
  }

  // 聚合字段刷新（纯派生，O(单位数)）。
  //   血量 / 上限 / 维修速率只统计**存活**单位（已撤离的成员不再承伤也不再修）；
  //   累计量（rawSec/dmgSec/repSec/repSecBy/repFuelUsed）统计**全部**单位 ——
  //   已撤离的成员在死前修过、挨过，那些燃料与经验必须记账，不能丢。
  function squadRefresh(led) {
    const agg = { shield: 0, armor: 0, structure: 0 };
    const caps = { shield: 0, armor: 0, structure: 0 };
    const repBy = { shield: 0, armor: 0, structure: 0 };
    const repFuelBy = { shield: 0, armor: 0, structure: 0 };
    const repSecBy = { shield: 0, armor: 0, structure: 0 };
    let rawSec = 0, dmgSec = 0, repSec = 0, traitRep = 0, repFuelUsed = 0, n = 0;
    for (const u of led.units) {
      rawSec += u.rawSec; dmgSec += u.dmgSec; repSec += u.repSec;
      traitRep += u.traitRep; repFuelUsed += u.repFuelUsed;
      for (const k of LAYER_ORDER) repSecBy[k] += u.repSecBy[k];
      if (!u.alive) continue;
      n++;
      for (const k of LAYER_ORDER) {
        agg[k] += u.hp[k];
        caps[k] += u.caps[k];
        repBy[k] += u.repBy[k];
        repFuelBy[k] += u.repFuelBy[k];
      }
    }
    led.nAlive = n;
    led.hp = agg;
    led.caps = caps;
    led.repBy = repBy;
    led.repFuelBy = repFuelBy;
    led.repSecBy = repSecBy;
    led.rawSec = rawSec; led.dmgSec = dmgSec; led.repSec = repSec;
    led.traitRep = traitRep; led.repFuelUsed = repFuelUsed;
    led.layerEaten = dmgSec - repSec;
    led.net = led.layerEaten - traitRep;
    led.wiped = (n <= 0);
  }

  // 队级结构比（结构过载倍率用；只算存活单位的合计）
  function squadStructureRatio(led) {
    const cap = (led && led.caps && led.caps.structure) || 0;
    if (!(cap > 0)) return 1;
    return Math.max(0, Math.min(1, ((led.hp && led.hp.structure) || 0) / cap));
  }

  // 段首取一次：每个存活单位各自的瞬时承伤 / 维修 / 拐点参数。
  //   段内敌方火力恒定（只随敌舰阵亡变化），N 也恒定 ⇒ 每个单位的 dmgRate 是常数，
  //   故 evolveLayers 的闭式推进在段内严格成立（不是近似）。
  function squadTick(led, list) {
    const n = Math.max(1, led.nAlive);
    const share = 1 / n;
    // 存活敌舰的光环 / 抑制修理（与目标无关，逐敌取）
    let aura = 1, suppr = 0;
    for (let j = 0; j < list.length; j++) {
      if (!enemyAlive(list[j])) continue;
      const p = led.profile[j];
      if (!p) continue;
      if (p.aura > aura) aura = p.aura;
      if (p.suppr > suppr) suppr = p.suppr;
    }
    suppr = Math.min(0.95, suppr);
    const supMul = 1 - suppr;
    // 只有存活舰船能提供支援。按护盾比例索敌，同值优先友舰。
    let jam = 0;
    for (const src of led.units) {
      src.droneRep={shield:src.drainRate||0,armor:0,structure:0};
      src.droneFuel={shield:0,armor:0,structure:0};
      if (src.alive && src.wing?.jam) jam += src.wing.jam * src.wing.count;
    }
    jam = Math.min(_Data().Equipment.JAM_CAP,jam);
    for (const src of led.units) {
      if(!src.alive)continue;
      for(const p of src.wing?.parts||[]){
        if(!p.repair)continue;
        const k=p.layer||"shield";
        let target=null,ratio=Infinity;
        for(const dst of led.units){
          if(!dst.alive||!(dst.caps[k]>0))continue;
          const r=dst.hp[k]/dst.caps[k];
          if(r<ratio||(r===ratio&&target===src)){target=dst;ratio=r;}
        }
        if(target){
          target.droneRep[k]+=p.repair*p.count*(target===src?p.self:1)/ROUND_SEC;
          target.droneFuel[k]+=p.fuel*p.count/ROUND_SEC;
        }
      }
    }
    const uticks = new Array(led.units.length);
    let sumRaw = 0, sumDmg = 0, sumRep = 0, sumRepT = 0;
    for (let i = 0; i < led.units.length; i++) {
      const u = led.units[i];
      if (!u.alive) { uticks[i] = null; continue; }
      // 该单位按**自己闪避**算出的原始火力（再乘 1/N —— 1 代 resolveTargetDamage + share）
      let rawI = 0, hitsI = 0;
      for (let j = 0; j < list.length; j++) {
        if (!enemyAlive(list[j])) continue;
        const p = led.profile[j];
        if (!p) continue;
        const hc = jam ? hitCoeff(Math.max(1,p.hitRaw-jam), u.dodge) : u.hitOf[j];
        let d = (jam ? p.baseDamage*hc/ROUND_SEC : u.dpsOf[j]) * (p.aura > 0 ? 1 : aura);
        if (p.enrageMul > 1 && p.enrageAt > 0 && p.maxTotal > 0) {
          if (enemyTotalHp(list[j]) / p.maxTotal < p.enrageAt) d *= p.enrageMul;
        }
        rawI += d;
        hitsI += hc || 0;
      }
      const rawShare = rawI * share;
      const kU = hitsI * share;              // 本单位期望挨的命中数（偏导护盾分摊用）
      const shieldLeft = Math.max(0, u.hp.shield);
      // ⚠️ u.trait 是**单条特性对象**（prepareNode 存的 shp.capitalTrait，带 id:"deflection_shield"…），
      //   不是 P.capitalTrait 那个 {deflection,reactive,overdrive} 三元组。两个辅助函数都按
      //   trait.id 自判类型，所以这里必须整条传（传 u.trait.deflection 恒为 undefined ⇒ 静默失效）。
      const defl = deflectionFactor(u.trait, kU, shieldLeft);
      // 军团精通·最后防线：本舰结构比严格 <30% 时受伤 ×0.75（段首状态判定；跨线由 squadCap 切段）
      let lastMul = 1;
      const MgL = _Mastery();
      if (MgL && MgL.lastDefenseActive && led.masteryState && u.caps.structure > 0) {
        const ratioS = Math.max(0, u.hp.structure || 0) / u.caps.structure;
        if (MgL.lastDefenseActive(led.masteryState, ratioS)) lastMul = MgL.LAST_DEFENSE_MULT || 0.75;
      }
      const war=led.war;
      let defense=war.wolf&&war.startCount===1?.95:1;
      if(war.trinity&&war.startCount===3)defense*=1-.03*(n-1);
      if(war.spent[u.id]>war.elapsed+1e-9)defense=0;
      const dmgRate = rawShare * (1 - u.red) * defl * lastMul * defense;
      // 应急维修（1 代 structureEmergencyRepair）：按**本单位**结构比 < 0.7 提速
      let mult = 1;
      if (u.emergency > 0 && u.caps.structure > 0 && u.hp.structure / u.caps.structure < 0.7) mult = 1 + u.emergency;
      if(war.last&&war.startCount>1&&n===1)mult*=1.2;
      if(war.life&&u.hp.shield+u.hp.armor+u.hp.structure<=.3*(u.caps.shield+u.caps.armor+u.caps.structure))mult*=1.15;
      const repBy = {
        shield: (Math.max(0, u.repBy.shield) * mult + u.droneRep.shield) * supMul,
        armor: (Math.max(0,u.repBy.armor)*mult+u.droneRep.armor)*supMul,
        structure: (Math.max(0,u.repBy.structure)*mult+u.droneRep.structure)*supMul,
      };
      // 应激装甲：只在「本单位盾已破且还有甲」的段生效（1 代按每轮甲损恢复的连续化）。
      //   封顶基数用**本单位甲上限**（1 代 capital-combat.js:80 传的是 maxArmor，不是当前甲）。
      let repT = 0;
      const inArmor = !(shieldLeft > 0) && u.hp.armor > 0;
      if (inArmor) {
        repT = reactiveArmorRepairRate(u.trait, Math.max(0, dmgRate - repBy.armor), u.caps.armor);
        repBy.armor += repT;
      }
      const rep = repBy.shield + repBy.armor + repBy.structure;
      uticks[i] = {
        raw: rawShare, hits: kU, dmgRate: dmgRate, repBy: repBy, rep: rep, repT: repT,
        netRate: dmgRate - rep - repT,
      };
      sumRaw += rawShare; sumDmg += dmgRate; sumRep += rep; sumRepT += repT;
    }
    return {
      raw: sumRaw, dmgRate: sumDmg, rep: sumRep, repT: sumRepT,
      suppr: suppr, share: share, units: uticks,
      netRate: sumDmg - sumRep - sumRepT,
    };
  }

  // 本段最多能走多久：取「最早有单位三层打空」的时刻（无单位死亡则走满 sec）。
  function squadCap(led, tick, sec) {
    if (!(sec > 0)) return { sec: 0, cut: false, cutIdx: -1, cross: false };
    let best = sec, cutIdx = -1, crossAt = Infinity;
    const MgL = _Mastery();
    const T = (MgL && MgL.LAST_DEFENSE_RATIO) || 0.30;
    const canLast = !!(MgL && MgL.lastDefenseActive && led.masteryState && MgL.lastDefenseActive(led.masteryState, 0));
    for (let i = 0; i < led.units.length; i++) {
      const u = led.units[i];
      if (!u.alive) continue;
      const ut = tick.units[i];
      if (!ut) continue;
      const grace=led.war.spent[u.id]-led.war.elapsed;
      if(grace>1e-9)crossAt=Math.min(crossAt,grace);
      const ev = evolveLayers(u.hp, u.caps, ut.repBy, ut.dmgRate, sec);
      if(led.war.life){
        const threshold=.3*(u.caps.shield+u.caps.armor+u.caps.structure);
        const total=h=>h.shield+h.armor+h.structure;
        if(total(u.hp)>threshold+1e-7&&total(ev.hp)<=threshold){
          let lo=0,hi=ev.withdrew?ev.sec:sec;
          for(let j=0;j<36;j++){
            const mid=(lo+hi)/2;
            if(total(evolveLayers(u.hp,u.caps,ut.repBy,ut.dmgRate,mid).hp)>threshold)lo=mid;else hi=mid;
          }
          crossAt=Math.min(crossAt,hi);
        }
      }
      if (ev.withdrew) {
        const at = Math.max(0, Math.min(sec, ev.sec || 0));
        if (cutIdx < 0 || at < best - 1e-12) { best = at; cutIdx = i; }
      }
      // 最后防线阈值穿越：结构比跨过 30% 的时刻作为切段点（不丢单位、不追溯已结算段）
      if (canLast && u.caps.structure > 0) {
        const cst = u.caps.structure;
        const r0 = Math.max(0, u.hp.structure || 0) / cst - T;
        const endT = ev.withdrew ? Math.min(sec, ev.sec || 0) : sec;
        const r1 = Math.max(0, (ev.hp && ev.hp.structure) || 0) / cst - T;
        if (endT > 1e-9 && ((r0 < -1e-12 && r1 > 1e-12) || (r0 > 1e-12 && r1 < -1e-12))) {
          let lo = 0, hi = endT;
          for (let it = 0; it < 30; it++) {
            const mid = (lo + hi) / 2;
            const e2 = evolveLayers(u.hp, u.caps, ut.repBy, ut.dmgRate, mid);
            const rm = Math.max(0, (e2.hp && e2.hp.structure) || 0) / cst - T;
            if ((r0 < 0) === (rm < 0)) lo = mid; else hi = mid;
          }
          const at = Math.max(0, Math.min(endT, (lo + hi) / 2));
          if (at > 1e-9 && at < crossAt - 1e-12) crossAt = at;
        }
      }
    }
    if (cutIdx >= 0 && best <= crossAt + 1e-12) return { sec: best, cut: true, cutIdx: cutIdx, cross: false };
    if (crossAt < sec - 1e-12) return { sec: crossAt, cut: false, cutIdx: -1, cross: true };
    return { sec: best, cut: cutIdx >= 0, cutIdx: cutIdx >= 0 ? cutIdx : -1, cross: false };
  }

  // 推进 sec 秒：每个存活单位各自 evolveLayers，按「本单位真的在修的秒数」累计维修燃料。
  function squadPost(led, tick, sec) {
    if (!(sec > 0)) return;
    led.war.elapsed+=sec;
    for (let i = 0; i < led.units.length; i++) {
      const u = led.units[i];
      if (!u.alive) continue;
      const ut = tick && tick.units ? tick.units[i] : null;
      if (!ut) continue;
      u.rawSec += ut.raw * sec;
      u.dmgSec += ut.dmgRate * sec;
      u.repSec += ut.rep * sec;
      u.traitRep += ut.repT * sec;
      const ev = evolveLayers(u.hp, u.caps, ut.repBy, ut.dmgRate, sec);
      u.hp = ev.hp;
      for (const k of LAYER_ORDER) {
        const s = (ev.repSec && ev.repSec[k]) || 0;
        u.repSecBy[k] += s;
        u.repFuelUsed += ((u.repFuelBy[k] || 0) + u.droneFuel[k]) * s;
      }
      if (ev.withdrew&&!reviveWar(led,u)) { u.alive = false; u.withdrew = true; }
    }
    squadRefresh(led);
  }

  // 某单位被打穿 → 退出战斗（剩余单位继续，N 由 squadRefresh 更新）
  function reviveWar(led,u){
    const w=led.war;
    if(!w.phoenix||Object.hasOwn(w.spent,u.id))return false;
    w.spent[u.id]=Math.ceil(w.elapsed/ROUND_SEC)*ROUND_SEC;
    u.hp={shield:0,armor:0,structure:1};
    u.revivedAt=w.elapsed;
    u.alive=true;u.withdrew=false;
    return true;
  }
  function squadDropUnit(led, idx) {
    const u = led.units[idx];
    if(u&&(u.revivedAt===led.war.elapsed||reviveWar(led,u))){squadRefresh(led);return}
    if (u) {
      u.alive = false;
      u.withdrew = true;
      u.hp = { shield: 0, armor: 0, structure: 0 };
    }
    squadRefresh(led);
  }

  function enemiesFromFleet(fleet) {
    if (!fleet || !Array.isArray(fleet.ships)) return null;
    const list = [];
    for (const s of fleet.ships) {
      const m = s.maxHp || {};
      list.push({ k: KIND_CODE[s.kind] || "n", hp: [m.shield || 0, m.armor || 0, m.structure || 0] });
    }
    return list;
  }

  function enemyAlive(e) {
    return !!(e && e.hp && (e.hp[0] + e.hp[1] + e.hp[2]) > 0);
  }

  function enemiesAliveCount(list) {
    let n = 0;
    if (list) for (const e of list) if (enemyAlive(e)) n++;
    return n;
  }

  function enemiesRemainTotal(list) {
    let s = 0;
    if (list) for (const e of list) {
      if (!e || !e.hp) continue;
      s += Math.max(0, e.hp[0] || 0) + Math.max(0, e.hp[1] || 0) + Math.max(0, e.hp[2] || 0);
    }
    return s;
  }

  function cloneEnemies(list) {
    const out = [];
    for (const e of (list || [])) out.push({ k: e.k, hp: [e.hp[0], e.hp[1], e.hp[2]] });
    return out;
  }

  // 确保逐敌状态与「当前这一波的编队」一致。
  // 长度/种类不符（换波、换档、脏档）→ 重建满血。
  // legacyWaveHp：旧档只有 combatWaveHp（本波已打掉的累计伤害）→ 按进度摊成逐敌血量（一次性迁移）。
  function ensureEnemies(state, nodeId, fleet, legacyWaveHp) {
    if (!state.combatEnemies || typeof state.combatEnemies !== "object") state.combatEnemies = {};
    const want = enemiesFromFleet(fleet);
    if (!want) return { list: [], rebuilt: false };

    const cur = state.combatEnemies[nodeId];
    let ok = Array.isArray(cur) && cur.length === want.length;
    if (ok) {
      for (let i = 0; i < want.length; i++) {
        const c = cur[i];
        if (!c || c.k !== want[i].k || !Array.isArray(c.hp) || c.hp.length < 3) { ok = false; break; }
      }
    }
    if (ok) return { list: cur, rebuilt: false };

    const list = cloneEnemies(want);
    const total = enemiesRemainTotal(list);
    let left = Math.max(0, Math.min(total, Number(legacyWaveHp) || 0));
    if (left > 0) {
      for (const e of list) {
        for (let L = 0; L < 3 && left > 0; L++) {
          const take = Math.min(Math.max(0, e.hp[L]), left);
          e.hp[L] -= take;
          left -= take;
        }
      }
    }
    state.combatEnemies[nodeId] = list;
    return { list: list, rebuilt: true };
  }

  // 把一笔伤害按「当前目标 → 其余存活敌舰」顺序摊到三防上（sh→ar→st），返回死亡索引。
  // startIdx：本次伤害的**起点目标**（P1b 索敌模式决定）。从它开始向后扫，扫到尾再从头扫回
  //   到 startIdx 之前 —— 保证溢出不浪费（与 P1a「carry 到下一只」同口径）。
  //   ⚠️ 溢出目标按「数组顺序」而不是「重新按模式挑」，与 1 代一致：1 代一次齐射打在单一目标上，
  //   只有「本次伤害溢出」才顺延，不会为一发子弹重新算索敌。
  // ★ 溢出必须 carry 到下一只：闭式路径天然守恒（按层扣不浪费），焦点路径若丢弃溢出，
  //   两条路会算出两套结果，直接破坏 parity。
  function applyDamage(list, amount, startIdx) {
    let left = Math.max(0, amount || 0);
    const killed = [];
    const n = list ? list.length : 0;
    if (!n || left <= 1e-12) return { killed: killed, wasted: left };
    const from = (typeof startIdx === "number" && startIdx >= 0 && startIdx < n) ? startIdx : 0;
    for (let pass = 0; pass < 2 && left > 1e-12; pass++) {
      const lo = pass === 0 ? from : 0;
      const hi = pass === 0 ? n : from;          // 第二遍只补扫 startIdx 之前那几只，不重复
      for (let i = lo; i < hi && left > 1e-12; i++) {
        const e = list[i];
        if (!enemyAlive(e)) continue;
        for (let L = 0; L < 3 && left > 1e-12; L++) {
          if (!(e.hp[L] > 0)) continue;
          const take = Math.min(e.hp[L], left);
          e.hp[L] -= take;
          left -= take;
        }
        if (!enemyAlive(e) && killed.indexOf(i) < 0) killed.push(i);
      }
    }
    killed.sort(function (a, b) { return a - b; });
    return { killed: killed, wasted: left };
  }

  // ---- 闭式：逐敌按时间推进（替代 fireSegments 的主路径）----
  // 在副本上推，**不改入参** —— 因为外层还要按血池/燃料比例截断，确定后才能提交。
  // 成本 = 船数 × 3 层 × (弹尽段数 + 回血次数 + 1) 次除法，与 dt 完全无关。
  // mode：索敌模式（P1b），省略 = "formation"（1 代默认，行为与 P1a 完全一致）。
  function drainEnemies(P, list, dtSec, res, dryMaskIn, mode, opts) {
    const dt = Math.max(0, dtSec || 0);
    const next = cloneEnemies(list);
    const ships = (P.fleet && P.fleet.ships) || [];
    const tMode = normalizeTargetMode(mode);
    const profile = enemyShotProfile(P, P.fleet);     // ★ P1c：逐舰静态系数（一次算，逐段复用）
    const led = squadLedgerNew(P, profile, opts);     // ★ 12-06：逐单位承伤账本（1 代编队口径）
    const stock = {};
    let hasWeapon = P.dpsByType.drone > 0;
    for (const t of AMMO_TYPES) {
      if (P.dpsByType[t] > 0) hasWeapon = true;
      stock[t] = Math.max(0, (res && res[AMMO_OF[t]]) || 0);
    }
    if (!hasWeapon) {
      return { next: next, fireSec: 0, dmg: 0, killed: [], ammoUsed: null, allDry: false, noWeapon: true, ledger: led, wiped: false };
    }
    if (!(dt > 0)) {
      return { next: next, fireSec: 0, dmg: 0, killed: [], ammoUsed: null, allDry: false, noWeapon: false, ledger: led, wiped: led.wiped };
    }

    const dryMask = {
      laser: !!(dryMaskIn && dryMaskIn.laser),
      missile: !!(dryMaskIn && dryMaskIn.missile),
      cannon: !!(dryMaskIn && dryMaskIn.cannon),
    };
    // ★ 12-06 逐单位口径：某艘船被结构打穿后要**立刻停止开火与耗弹**（1 代「打穿即移出目标池」，
    //   它的武器不再算进输出）。P 本身是共享的（advanceCore 后面还要读），故在这里用一份**本段私有**的
    //   存活输出/弹耗副本，丢弃单位时按它自己的 dpsByType / ammoRate 扣减。
    const dpsLive = { drone:P.dpsByType.drone || 0, laser: P.dpsByType.laser || 0, missile: P.dpsByType.missile || 0, cannon: P.dpsByType.cannon || 0 };
    const ammoRateLive = { laser: P.ammoRate.laser || 0, missile: P.ammoRate.missile || 0, cannon: P.ammoRate.cannon || 0 };
    // tNow：本段已过的秒数（重算「某个弹种还能打多久」要基于它）。
    //   ⚠️ 弹耗速率变小后，打空时刻必须**推后**，否则会提前判「弹尽」白停火。
    function dropUnitOutput(idx, tNow) {
      const us = (P.units && P.units[idx]) ? P.units[idx] : null;
      if (!us) return;
      // 阵亡时重算存活编队，避免继续享受密涅瓦或标记机加成。
      const live=led.units.filter(u=>u.alive);
      const api=globalThis.window?.NSK?.Engine?.Drones;
      const n=live.some(u=>u.shipId==="minerva")?Math.min(8,new Set(live.flatMap(u=>u.wing?.parts.map(p=>p.role)||[])).size):0;
      for(const u of live)if(u.wing?.raw)u.wing={...api.profile(u.wing.raw,n),enh:u.wing.enh};
      const ev=Math.max(0,P.fleet.evasion-Math.min(45,live.reduce((a,u)=>a+(u.wing?.mark||0)*(u.wing?.count||0),0)));
      dpsLive.drone=0;
      for(const u of live)if(u.wing){
        u.wing.evasion=ev;
        for(const p of u.wing.parts)if(p.damage)dpsLive.drone+=p.damage*p.count*u.wing.enh*hitCoeff(p.hit,ev)/ROUND_SEC;
      }
      for (const t of AMMO_TYPES) {
        const dv = (us.dpsByType && us.dpsByType[t]) || 0;
        const av = (us.ammoRate && us.ammoRate[t]) || 0;
        dpsLive[t] = Math.max(0, dpsLive[t] - dv);
        ammoRateLive[t] = Math.max(0, ammoRateLive[t] - av);
        if (dryMask[t]) continue;
        const left = Math.max(0, stock[t] - (usedAmmo[t] || 0));
        const rate = ammoRateLive[t];
        dryAt[t] = rate > 1e-12 ? (tNow + left / rate) : Infinity;
      }
    }
    const dryAt = {};
    for (const t of AMMO_TYPES) {
      const rate = ammoRateLive[t] || 0;
      if (!(P.dpsByType[t] > 0)) { dryAt[t] = Infinity; dryMask[t] = true; continue; }
      if (rate <= 0) { dryAt[t] = Infinity; continue; }
      if (stock[t] <= 0) dryMask[t] = true;
      dryAt[t] = dryMask[t] ? 0 : (stock[t] / rate);
    }

    // ★ P1b 相位重构（回血）：1 代按整场累计 roundSeq 计节拍（`c.roundSeq % every === 0`），
    //   本作无该字段 ⇒ 按「本波内已过秒数」计（每 every × ROUND_SEC 秒一次）。
    //   ⚠️ 已知差异：1 代的节拍跨波连续，本作每波重置；且 1Hz 焦点每条 tick 都从 t=0 起算，
    //   若真给 boss 配了回血，必须同时持久化「本波已过秒数」才会触发。现有 15 条 boss 无此字段 ⇒ 零影响。
    const healers = [];
    for (let i = 0; i < next.length; i++) {
      const s = ships[i];
      if (!s || !(Number(s.bossHealPct) > 0)) continue;
      const every = Math.max(1, Number(s.bossHealEvery) || 5);
      healers.push({ i: i, everySec: every * ROUND_SEC, pct: Number(s.bossHealPct), maxHp: s.maxHp || null, done: 0 });
    }

    let t = 0, dmg = 0, guard = 0;
    const killed = [];
    const usedAmmo = { laser: 0, missile: 0, cannon: 0 };
    const GUARD = 6 * 3 * 4 + 128;   // 船×层×弹尽段 + 回血段，防呆上界（远大于真实需要）

    function flipDry() {
      let flipped = false;
      for (const ty of AMMO_TYPES) {
        if (!dryMask[ty] && isFinite(dryAt[ty]) && dryAt[ty] <= t + 1e-9) { dryMask[ty] = true; flipped = true; }
      }
      return flipped;
    }

    // 下一个「存活回血 boss 的」回血时刻（未发生过的节拍）
    function nextHeal() {
      let at = Infinity, h = null;
      for (const x of healers) {
        if (!enemyAlive(next[x.i])) continue;
        const a = (x.done + 1) * x.everySec;
        if (a >= t - 1e-9 && a < at) { at = a; h = x; }
      }
      return { at: at, h: h };
    }

    while (t < dt - 1e-9 && guard++ < GUARD) {
      if (led.wiped) break;                    // 全员已打穿（浮点/早退兜底）→ 不再替死人开火
      const ti = pickTarget(next, tMode, ships);      // ★ P1b：按索敌模式挑目标
      if (ti < 0) break;                       // 全灭 → 本波结束
      const target = next[ti];

      let L = -1;
      // 与 enemyAlive 一致，正数残血必须通过伤害结算才能记击杀。
      for (let i = 0; i < 3; i++) { if (target.hp[i] > 0) { L = i; break; } }
      if (L < 0) { target.hp = [0, 0, 0]; continue; }

      // 结构过载（capitalTrait）：按**我方**当前结构比现算火炮倍率，逐段重取。
      //   1 代是逐发武器取一次（c.hp 实时），这里退到「段首取一次」——段内视为常数，
      //   段数 ≤ 船×层×弹尽，与 dt 无关；段首口径与闭式跳波/焦点两条路径共用，不会分叉。
      const odMult = structureOverdriveMult(led.trait && led.trait.overdrive, squadStructureRatio(led));
      const MgE = _Mastery();
      const kindMul = ((target.k === "e" || target.k === "b") && MgE && MgE.combatEliteMult && led.masteryState)
        ? MgE.combatEliteMult(led.masteryState) : 1;   // 斩首行动：仅精英/首领吃额外 ×1.20
      const finalMult=kindMul*warDamage(led,target,ships[ti]);
      const d=layerDps(dpsLive,LAYER_ORDER[L],dryMask,odMult)*finalMult;
      // 每段只推进到当前层耗尽，按该段实际命中伤害吸盾，零血后无溢出。
      for(const u of led.units)if(u.alive&&u.wing){
        u.drainRate=0;
        for(const p of u.wing.parts)if(p.drain)u.drainRate+=p.damage*p.count*u.wing.enh*hitCoeff(p.hit,u.wing.evasion)*p.drain*finalMult/ROUND_SEC;
      }
      if (!(d > 0)) break;                     // 该层无火力 → 停（对回聚合「当前层打不动就停」）

      // 本段的时间上限：dt / 最近一个还没打空的弹种 / 下一次 boss 回血
      let tEnd = dt, why = "dt";
      for (const ty of AMMO_TYPES) {
        if (dpsLive[ty] > 0 && !dryMask[ty] && isFinite(dryAt[ty]) && dryAt[ty] > t + 1e-9) {
          if (dryAt[ty] < tEnd) { tEnd = dryAt[ty]; why = "dry"; }
        }
      }
      let healH = null;
      if (healers.length) {
        const hh = nextHeal();
        if (hh.at < tEnd) { tEnd = Math.max(t, hh.at); why = "heal"; healH = hh.h; }
      }

      const tLayer = target.hp[L] / d;
      // ★ 12-06 逐单位承伤：每段先按**各单位自己的闪避/减伤/维修**结算敌方火力，
      //   再取「最早有单位被打穿」的时刻作为本段上限（1 代目标池：打穿即退出，剩余继续）。
      const boundary=warBoundary(led.war,target,ships[ti],d);
      if(t+boundary<tEnd-1e-9){tEnd=t+boundary;why="war"}
      // 无弹药消耗时 tEnd 可能为 Infinity，承伤最多推到当前敌方层被打穿。
      const maxSec=Math.min(tLayer,Math.max(0,tEnd-t));
      const tick = squadTick(led, next);
      const cap = squadCap(led, tick, maxSec);
      const step = Math.min(cap.sec, maxSec);

      // ⓪ 最后防线阈值穿越（先于敌舰层耗尽且非单位阵亡）→ 推进至切点后重取受伤速率
      if (cap.cross && !cap.cut && step < maxSec - 1e-9 && cap.sec <= tLayer + 1e-12) {
        if (step > 1e-12) {
          const ddC = d * step;
          t += step;
          dmg += ddC;
          target.hp[L] = Math.max(0, target.hp[L] - ddC);
          for (const ty of AMMO_TYPES) if (dpsLive[ty] > 0 && !dryMask[ty]) usedAmmo[ty] += (ammoRateLive[ty] || 0) * step;
          squadPost(led, tick, step);
          if (!enemyAlive(target)) killed.push(ti);
          flipDry();
        }
        continue;
      }
      // ① 有单位先于敌舰层被打空就被打穿 → 切到那一刻、移除该单位、重算 N
      if (cap.cut && step <= tLayer + 1e-12) {
        const adv = Math.max(0, Math.min(step, tLayer));
        if (adv > 1e-12) {
          t += adv;
          const dd = d * adv;
          dmg += dd;
          target.hp[L] = Math.max(0, target.hp[L] - dd);
          for (const ty of AMMO_TYPES) if (dpsLive[ty] > 0 && !dryMask[ty]) usedAmmo[ty] += (ammoRateLive[ty] || 0) * adv;
          squadPost(led, tick, adv);
          if (adv >= tLayer - 1e-12) target.hp[L] = 0;
          if (!enemyAlive(target)) killed.push(ti);
          flipDry();
        }
        squadDropUnit(led, cap.cutIdx);
        if(!led.units[cap.cutIdx].alive)dropUnitOutput(cap.cutIdx,t);
        if (led.wiped) break;                     // 全员打穿 → 本场撤离
        continue;
      }

      if (tLayer <= step + 1e-12) {
        // 打空这一层（该层血量精确归零，避免 1e-12 残留让下一轮又选中它）
        t += tLayer;
        dmg += target.hp[L];
        for (const ty of AMMO_TYPES) if (dpsLive[ty] > 0 && !dryMask[ty]) usedAmmo[ty] += (ammoRateLive[ty] || 0) * tLayer;
        squadPost(led, tick, tLayer);
        target.hp[L] = 0;
        if (!enemyAlive(target)) killed.push(ti);
        flipDry();
        continue;
      }

      const dd = d * step;
      t += step;
      dmg += dd;
      target.hp[L] = Math.max(0, target.hp[L] - dd);
      for (const ty of AMMO_TYPES) if (dpsLive[ty] > 0 && !dryMask[ty]) usedAmmo[ty] += (ammoRateLive[ty] || 0) * step;
      squadPost(led, tick, step);
      if (!enemyAlive(target)) killed.push(ti);
      if (t >= dt - 1e-9) break;

      // 相位重构：按 maxTotal × bossHealPct 补血，盾→甲→构顺序，受各自上限（1 代 :2032-2043）
      if (why === "heal" && healH) {
        healH.done++;
        const mh = healH.maxHp;
        const maxTotal = mh ? (Math.max(0, mh.shield || 0) + Math.max(0, mh.armor || 0) + Math.max(0, mh.structure || 0)) : 0;
        let rem = maxTotal * healH.pct;
        const e2 = next[healH.i];
        for (let Li = 0; Li < 3 && rem > 1e-12; Li++) {
          const capHp = mh ? Math.max(0, (mh[LAYER_ORDER[Li]] || 0) - e2.hp[Li]) : 0;
          const add = Math.max(0, Math.min(capHp, rem));
          e2.hp[Li] += add;
          rem -= add;
        }
        continue;
      }

      if(why==="war"&&step>0)continue;
      if (!flipDry()) break;                   // 既没到 dt 也不是弹尽/回血 → 防呆退出
    }

    let allDry = !(dpsLive.drone > 0);
    for (const ty of AMMO_TYPES) { if (P.dpsByType[ty] > 0 && !dryMask[ty]) { allDry = false; break; } }

    const ammoUsed = {};
    for (const ty of AMMO_TYPES) {
      if (!(usedAmmo[ty] > 0)) continue;
      ammoUsed[AMMO_OF[ty]] = Math.min(stock[ty], usedAmmo[ty]);
    }
    return { next: next, fireSec: t, dmg: dmg, killed: killed, ammoUsed: ammoUsed, allDry: allDry, noWeapon: false, ledger: led, wiped: led.wiped };
  }

  // ---- 焦点火力账本：按「轮内击杀」切分，而不是按轮首火力记满整轮 ----
  // 2026-11-28 P1 修：drainEnemies 在敌舰死亡瞬间就切到存活者火力（段内常数），
  // volleyEnemies 原先每轮只取一次 tick.raw 再乘整轮秒数 ⇒ 轮内死掉的那只仍按满编
  // 火力算了剩余时间。实测 dt=6s 网段：volley 253.293 / drain 234.478（+8.02%），
  // 长程 900s 累积成 +8.8%~10% 的承伤偏差。
  // 修法：用轮首/轮末血量差反推每只被杀舰「在本轮承受了多少伤害」，按伤害占比
  // 推出死亡时刻，逐段重算存活者火力。段数 ≤ 舰数（≤6），成本与 dt 无关。
  // 无击杀 / 零伤害时退化为原来的整轮单段，行为逐值不变。
  // 按「成员被打穿」切段推进 span 秒。
  // ★ 12-06：焦点路径一次推进的 span 可达一整轮（≤3s），段内若有单位被打穿，
  //   N 变化会让剩下单位的 share 立刻变大 —— 必须切段重算（1 代目标池是逐发更新的）。
  //   段数上界 = 单位数 + 1 ≤ 4，与 dt 无关。
  function squadAdvanceSpan(led, list, span) {
    let left = Math.max(0, span || 0), guard = 0;
    while (left > 1e-9 && guard++ < 40) {
      if (led.nAlive <= 0) break;
      const tick = squadTick(led, list);
      const cap = squadCap(led, tick, left);
      const step = Math.max(0, Math.min(cap.sec, left));
      if (step > 1e-12) squadPost(led, tick, step);
      left -= step;
      if (cap.cut) { squadDropUnit(led, cap.cutIdx); continue; }
      if (cap.cross) continue;   // 最后防线阈值穿越 → 重取段首受伤速率
      break;
    }
  }

  function postVolleyFire(led, before, after, startIdx, killed, roundDmg, span) {
    if (!(span > 0)) return;
    if (!killed || !killed.length || !(roundDmg > 0)) {
      squadAdvanceSpan(led, after, span);
      return;
    }
    const n = before.length;
    // 每只本轮承受的伤害（轮首 - 轮末）。必须含**活着的那几只**：
    // 只累计被杀舰会把死亡时刻提前（实测 dt=6s 从 +8.02% 过冲到 -2.06%）。
    const taken = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      if (!before[i] || !after[i]) continue;
      for (let L = 0; L < 3; L++) taken[i] += Math.max(0, before[i].hp[L] - after[i].hp[L]);
    }
    const isKilled = {};
    for (const idx of killed) isKilled[idx] = true;
    // 复现 applyDamage 的摊伤顺序：从目标起点扫到尾，再从扫到起点之前
    let cum = 0, prevAt = 0;
    const cuts = [];
    for (let pass = 0; pass < 2; pass++) {
      const lo = pass === 0 ? Math.max(0, startIdx) : 0;
      const hi = pass === 0 ? n : Math.max(0, startIdx);
      for (let i = lo; i < hi; i++) {
        cum += taken[i];
        if (!isKilled[i]) continue;
        const at = Math.max(prevAt, Math.min(span, Math.max(0, cum / roundDmg * span)));
        cuts.push({ idx: i, at: at });
        prevAt = at;
      }
    }
    const virtual = cloneEnemies(before);
    let segStart = 0;
    for (const c of cuts) {
      if (c.at > segStart + 1e-9) squadAdvanceSpan(led, virtual, c.at - segStart);
      if (virtual[c.idx]) virtual[c.idx].hp = [0, 0, 0];
      segStart = c.at;
    }
    if (segStart < span - 1e-9) squadAdvanceSpan(led, virtual, span - segStart);
  }

  // ---- 焦点：逐敌逐轮真掷骰（替代 simulateVolley 的主路径）----
  // 每轮按索敌模式挑目标、按它当前层判克制，再逐武器掷命中；
  // 一轮内打死后剩余伤害 carry 到下一只（与 applyDamage 同口径）。
  // 成本 = 轮数(≤2) × 武器数，与 dt 无关（SIM_MAX_ROUNDS 封顶）。
  function volleyEnemies(P, list, res, sec, mode, opts) {
    const random = (opts && opts.random) || Math.random;
    const span = Math.max(0, sec || 0);
    const next = cloneEnemies(list);
    const ships = (P.fleet && P.fleet.ships) || [];
    const tMode = normalizeTargetMode(mode);
    const profile = enemyShotProfile(P, P.fleet);      // ★ P1c
    const led = squadLedgerNew(P, profile, opts);      // ★ 12-06：逐单位承伤账本
    const healers = [];
    for (let i = 0; i < next.length; i++) {
      const s = ships[i];
      if (!s || !(Number(s.bossHealPct) > 0)) continue;
      healers.push({ i: i, every: Math.max(1, Number(s.bossHealEvery) || 5), pct: Number(s.bossHealPct), maxHp: s.maxHp || null });
    }
    const roundsF = span / ROUND_SEC;
    const rounds = Math.max(1, Math.min(opts && opts.trial ? 100 : SIM_MAX_ROUNDS, Math.ceil(roundsF)));
    const roundSec = roundsF / rounds;      // 每轮占「几轮」（伤害与弹耗都按它折算，原 simulateVolley 口径）
    const roundSecTotal = roundSec * ROUND_SEC;   // ⚠️ 换算成「秒」才能累积 fireSec：
                                                  //    roundSec 是轮数比例（1s ≈ 0.333 轮），直接加到
                                                  //    秒数上会把战斗时长压成 1/ROUND_SEC（实测 1s tick 只记 0.333s）。
    const stock = {};
    for (const t of AMMO_TYPES) stock[t] = Math.max(0, (res && res[AMMO_OF[t]]) || 0);

    let dmg = 0, hits = 0, misses = 0, fireSec = 0;
    const killed = [];
    for (let r = 0; r < rounds; r++) {
      const ti = pickTarget(next, tMode, ships);          // ★ P1b：按索敌模式挑目标
      if (ti < 0) break;                                  // 全灭 → 提前收
      const target = next[ti];
      let L = 0;
      for (let i = 0; i < 3; i++) { if (target.hp[i] > 0) { L = i; break; } }
      const layer = LAYER_ORDER[L];
      const MgV = _Mastery();
      const kindMulV = ((target.k === "e" || target.k === "b") && MgV && MgV.combatEliteMult && led.masteryState)
        ? MgV.combatEliteMult(led.masteryState) : 1;
      // ★ P1 修：轮首快照用于反推「本轮内哪只舰在何时死」，按击杀切分火力段
      const before = cloneEnemies(next);
      // 结构过载（capitalTrait）：与我方结构比挂钩，轮首取一次（上一轮末账本值）。
      //   只乘 cannon，且**不区分敌舰当前层**（1 代 combat.js:1787 就是这个口径）。
      const odMult = structureOverdriveMult(led.trait && led.trait.overdrive, squadStructureRatio(led));

      let roundDmg = 0;
      const live=led.units.filter(u=>u.alive);
      const swarm=live.some(u=>u.shipId==="minerva")?Math.min(8,new Set(live.flatMap(u=>u.wing?.parts.map(p=>p.role)||[])).size):0;
      for(const u of live){
        u.drainRate=0;
        const base=u.wing;
        if(!base?.raw)continue;
        // 逐轮模式每舰掷一次过载，额外攻击单独判定命中。离线解析模式保留期望倍率。
        if(base.over>0){
          const extra=random()<base.over?1:0;
          const api=globalThis.window.NSK.Engine.Drones;
          const expected=api.profile(base.raw,swarm);
          const actual=api.profile(base.raw,swarm,extra);
          const diff=wingFuel(actual)-wingFuel(expected);
          led.overFuel=(led.overFuel||0)+diff*base.fuelFactor*roundSec;
          u.wing={...actual,enh:base.enh,fuelFactor:base.fuelFactor,actions:1+extra};
        }else if(swarm!==P.swarm){
          u.wing={...globalThis.window.NSK.Engine.Drones.profile(base.raw,swarm),enh:base.enh,fuelFactor:base.fuelFactor};
        }
      }
      const marked=Math.min(45,live.reduce((a,u)=>a+(u.wing?.mark||0)*(u.wing?.count||0),0));
      for (const w of P.weapons) {
        if (w.mid!=null && led.units.length && !led.units.some(u => u.id === w.mid && u.alive)) continue;
        const ty = w.type;
        const cost = (w.ammoCost || 0) * roundSec;
        if (cost > 1e-12 && stock[ty] < cost) { misses++; continue; }
        if (cost > 1e-12) stock[ty] -= cost;
        const owner=w.partId&&live.find(u=>u.id===w.mid);
        const part=owner?.wing?.parts.find(p=>p.id===w.partId);
        const chance=part?hitCoeff(part.hit,Math.max(0,P.fleet.evasion-marked)):w.hitChance;
        const actions=part?(owner.wing.actions||1):1;
        for(let shot=0;shot<actions;shot++)if (random() < chance) {
          hits++;
          const od = (odMult > 1 && ty === "cannon") ? odMult : 1;
          const hit=(part?part.damage*part.count*owner.wing.enh/actions:w.dmg)*od*counterMult(ty,layer)*damageVariance(random)*roundSec*kindMulV;
          roundDmg+=hit;
          if(part?.drain)owner.drainRate+=hit*part.drain;
        } else {
          misses++;
        }
      }
      const beforeMult=roundDmg;
      roundDmg*=warDamage(led,target,ships[ti]);
      if (opts && opts.trial && opts.onRound) roundDmg *= opts.onRound(r+1,next,ti,led);
      dmg += roundDmg;
      const res2 = applyDamage(next, roundDmg, ti);        // 从当前目标起摊，溢出向后顺延
      for(const u of live)u.drainRate*=beforeMult>0&&roundSecTotal>0?Math.max(0,roundDmg-res2.wasted)/beforeMult/roundSecTotal:0;
      for (const idx of res2.killed) killed.push(idx);
      fireSec += roundSecTotal;
      // ★ P1 修：敌舰在轮内阵亡时按死亡时刻切段重算存活者火力，与 drainEnemies 同口径
      postVolleyFire(led, before, next, ti, res2.killed, roundDmg, roundSecTotal);

      // 单位被逐个打穿：本条腿是随机路径，结果不作数 —— 交给 advanceCore 用解析式重推（保证确定性）
      // ★ 12-06：逐单位后「有没有被打穿」由账本自己在 squadPost / squadDropUnit 里判定（led.wiped = 全员撤离），
      //   旧的 led.net >= hpPool 判据在真回血下会永远不成立（净伤可为 0），故两个都留。
      if (led.wiped) break;
      if (!led.war.phoenix && isFinite(led.hpPool) && led.net >= led.hpPool - 1e-9) { led.wiped = true; break; }

      // 相位重构（焦点路径）：每 every 轮回一次。⚠️ 用**本段内**轮序，不是 1 代整场 roundSeq
      //   （本作无该字段）；详见 drainEnemies 同名注释。
      if (healers.length) {
        const roundSeq = r + 1;
        for (const h of healers) {
          if (roundSeq % h.every !== 0) continue;
          const e2 = next[h.i];
          if (!enemyAlive(e2)) continue;
          const mh = h.maxHp;
          const maxTotal = mh ? (Math.max(0, mh.shield || 0) + Math.max(0, mh.armor || 0) + Math.max(0, mh.structure || 0)) : 0;
          let rem = maxTotal * h.pct;
          for (let Li = 0; Li < 3 && rem > 1e-12; Li++) {
            const capHp = mh ? Math.max(0, (mh[LAYER_ORDER[Li]] || 0) - e2.hp[Li]) : 0;
            const add = Math.max(0, Math.min(capHp, rem));
            e2.hp[Li] += add;
            rem -= add;
          }
        }
      }
    }

    let anyLeft = led.units.some(u => u.alive && u.wing?.damage);
    for (const t of AMMO_TYPES) if (P.ammoRate[t] > 0 && stock[t] > 0) anyLeft = true;
    const ammoUsed = {};
    for (const t of AMMO_TYPES) {
      const before = Math.max(0, (res && res[AMMO_OF[t]]) || 0);
      const used = before - stock[t];
      if (used > 0) ammoUsed[AMMO_OF[t]] = used;
    }
    return {
      next: next, dmg: dmg, hits: hits, misses: misses, fireSec: fireSec,
      killed: killed, ammoUsed: ammoUsed, allDry: P.weapons.length > 0 && !anyLeft,
      ledger: led, wiped: led.wiped,
    };
  }

  // 本波「还剩多久打完」（逐敌版，与 remainingWaveSec 数学等价，见文件头推导）
  // ★ P1b：含「相位重构」回血 boss 时，血量不再单调 → 上式不成立，改让 drainEnemies 实算
  //   （弹药给足，回血与弹药无关）。实算仍未全灭 ⇒ 打不穿，返回 Infinity 让外层停。
  function enemiesRemainSec(P, list, dryMask, mode) {
    if (!list) return Infinity;
    if (fleetHasHealer(P.fleet)) {
      const rr = drainEnemies(P, list, REMAIN_PROBE_MAX, INF_AMMO_RES, dryMask, mode || "formation");
      if (enemiesAliveCount(rr.next) > 0) return Infinity;
      return rr.fireSec;
    }
    let s = 0;
    for (const e of list) {
      if (!enemyAlive(e)) continue;
      for (let L = 0; L < 3; L++) {
        if (!(e.hp[L] > 0)) continue;
        const d = dpsAtLayer(P, LAYER_ORDER[L], dryMask);
        if (!(d > 0)) return Infinity;
        s += e.hp[L] / d;
      }
    }
    return s;
  }

  // 结算某节点 dtSec 秒的战斗（**单波原语**）。
  // waveHp = 已打进当前这支编队的累计伤害（跨 tick 持久，切页签/离线都靠它衔接）。
  // focus = 该节点是否正被玩家注视（真仿真），返回 O(1)。
  // ★ 2026-11-27 P0：本函数被降级为「只负责推进当前这一波」的原语，由外层 advance() 做
  //   波次循环 / 整轮折叠 / 抽签。新增 compId 参数指定本轮编队（省略则走默认编队）。
  function advanceCore(state, nodeId, dtSec, waveHp, focus, compId, resOverride, hpBudget, siteOverride, prepared) {
    const dt = Math.max(0, dtSec || 0);
    let wHp = Math.max(0, waveHp || 0);
    // ★ 2026-11-27 P0：多波循环时外层要传「已扣过前几段弹药」的虚拟资源视图，
    //   否则第二段会读到未扣的存量而白打（本函数只读 res 的弹药，不写回）。
    const resView = resOverride || state.res;
    const P = prepared || prepareNode(state, nodeId, compId, siteOverride);
    if (!P) {
      return {
        waves: 0, credits: 0, rep: 0, waveHp: wHp, damage: 0, fightSec: 0,
        wiped: false, allDry: false, ammoUsed: null, simmed: false, hits: 0, misses: 0,
        waveSec: 0, progress: 0, fleet: null, fleetHp: 0,
        squadDps: 0, weaponDps: 0, fleetDps: 0, incomingDps: 0,
        repairPerSec: 0, dmgReduction: 0, band: 1,
        combatants: [],
        drops: null,
        killed: [], enemiesLeft: 0,
      };
    }

    // 血池：参战成员当前剩余三防分层统计（盾→甲→构，供紧急维修结构比判定）
    let pool = 0, shieldTotal = 0, armorTotal = 0, structureTotal = 0;
    for (const m of P.members) {
      const sh = (m.hp && m.hp.shield) || 0, ar = (m.hp && m.hp.armor) || 0, st = (m.hp && m.hp.structure) || 0;
      pool += Math.max(0, sh) + Math.max(0, ar) + Math.max(0, st);
      shieldTotal += Math.max(0, sh); armorTotal += Math.max(0, ar); structureTotal += Math.max(0, st);
    }

    // ★ P1c：承伤账本参数。hpBudget 由外层逐段传（多段循环里血量已被前几段吃掉）。
    //   ★ 12-06 逐单位改造：hpBudget 可以是**逐成员血量数组** `{ units: [{id, hp}] }`
    //   （advance 逐段维护）；数字 / 三层对象 / 缺省 都退回「prepareNode 读到的当前血量」。
    //   逐单位后 ledOpts 不再需要聚合 caps（squadLedgerNew 从 P.units 逐成员取各自的 maxHpOf）。
    const hpUnits = (hpBudget && typeof hpBudget === "object" && Array.isArray(hpBudget.units)) ? hpBudget.units : null;
    const ledOpts = {
      hpPool: (typeof hpBudget === "number" && isFinite(hpBudget)) ? hpBudget : pool,
      units: hpUnits,
      // 兼容旧形态（三层聚合对象）：逐单位改造后它只用于兜底单池退化的探针调用
      hp: (!hpUnits && hpBudget && typeof hpBudget === "object") ? hpBudget : null,
      emergencyRepair: P.emergencyRepair || 0,
    };

    let dmg = 0, fireSec = 0, ammoUsed = null, allDry = false, hits = 0, misses = 0, simmed = false, fuelStarved = false;
    let noWeapon = false;
    let led = null;
    let wiped = false;

    // ★ P1a：逐敌状态（缺失 / 与当前编队不符 → 重建；旧档 combatWaveHp 作一次性迁移源）
    //   ★ 死亡空间：siteOverride.stateKey 用独立键，与同节点普通据点完全隔离。
    const stKey = (siteOverride && siteOverride.stateKey) || nodeId;
    const ens = ensureEnemies(state, stKey, P.fleet, wHp);
    const enemies = ens.list;
    ledOpts.war=enemies[0]?.war;
    // 索敌模式由 combat_targeting 研究等级控制，未解锁时回落顺序索敌。
    const tMode = targetModeOf(state, nodeId, P.targetUnlocked);
    let nextEnemies = enemies;
    let killed = [];

    if (focus && dt > 0 && dt <= SIM_MAX_SEC) {
      simmed = true;
      const sv = volleyEnemies(P, enemies, resView, dt, tMode, ledOpts);
      fireSec = P.weapons.length > 0 ? sv.fireSec : 0;   // 没武器 = 打不动（1 代同规则）
      dmg = sv.dmg;
      ammoUsed = sv.ammoUsed;
      allDry = sv.allDry;
      hits = sv.hits;
      misses = sv.misses;
      noWeapon = P.weapons.length === 0;
      nextEnemies = sv.next;
      killed = sv.killed;
      led = sv.ledger;
      wiped = sv.wiped;
    } else {
      const fp = drainEnemies(P, enemies, dt, resView, null, tMode, ledOpts);
      fireSec = fp.fireSec;
      ammoUsed = fp.ammoUsed;
      allDry = fp.allDry;
      noWeapon = fp.noWeapon;
      dmg = fp.dmg;
      nextEnemies = fp.next;
      killed = fp.killed;
      led = fp.ledger;
      wiped = fp.wiped;
    }

    // 全员被打穿：当场撤离，剩余时间不再产出（离线 8 小时不会凭空吃伤害）。
    // ★ P1c：截断点已经由账本（squadCap）在闭式循环里精确求出，不再「先算 fireSec 再按
    //   pool/incoming 截断重推」——那个办法要求承伤速率恒定，火力变量化后不成立。
    //   焦点路径例外：掷骰结果不可复现，改用解析式重推一遍（同一份逐单位血量，截断点确定）。
    if (wiped && simmed) {
      const rr = drainEnemies(P, enemies, dt, resView, null, tMode, ledOpts);
      nextEnemies = rr.next;
      killed = rr.killed;
      dmg = rr.dmg;
      fireSec = rr.fireSec;
      ammoUsed = rr.ammoUsed;
      led = rr.ledger;
      wiped = rr.wiped;
      allDry = false;                       // 这次不是弹尽，是血尽
    }

    // 燃料截断（对回 1 代「燃料耗尽即停火」：战斗燃料按每齐射扣，烧光则本场停火）。
    // 本作唯一燃料池 = base.fuel（与跃迁共用，资源描述已声明「派遣小队与基地迁移」）。
    // perSec = 参战装备每齐射燃料 × 电容折扣 ÷ ROUND_SEC；capMult = 1/(1+最高电容等级×0.02)（1 代 selectors.js:2671）。
    const fuelPool = (state.base && typeof state.base.fuel === "number") ? state.base.fuel : 0;
    const fuelPerVolley = (P.fuelPerVolley || 0) + (fireSec>0?(led?.overFuel||0)*ROUND_SEC/fireSec:0);
    if (fuelPerVolley > 0 && fuelPool > 0) {
      const capLv = maxCapacitorLevel(state);   // 舰队最高电容等级统筹能效（1 代 squad 取最优）
      const capMult = 1 / (1 + capLv * 0.02);
      // ★ 2026-12-07：维修整备岗制造等级降战斗油耗（用户定「战斗加上」，与电容叠乘）。
      const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
      const R = E && E.Repair;
      const save = (R && R.fuelSaveOf) ? R.fuelSaveOf(state) : 0;
      const perSec = fuelPerVolley * capMult * (1 - save) / ROUND_SEC;
      const fuelMaxSec = fuelPool / perSec;
      if (fuelMaxSec < fireSec - 1e-9) {
        const rr = drainEnemies(P, enemies, Math.max(0, fuelMaxSec), resView, null, tMode, ledOpts);
        nextEnemies = rr.next;
        killed = rr.killed;
        dmg = rr.dmg;
        fireSec = rr.fireSec;
        ammoUsed = rr.ammoUsed;
        led = rr.ledger;
        setCombatFuel(state, 0);      // 烧光（1 代 clamp 到 0 后门禁停火）
        fuelStarved = true;
        allDry = false;
        wiped = rr.wiped;             // 燃料先于血池打空 ⇒ 这不是战败
      } else {
        setCombatFuel(state, fuelPool - perSec * fireSec);
      }
    }

    // ★ P1a：提交逐敌状态；旧口径 combatWaveHp 彻底退役（不留两本账）
    //   ★ 死亡空间：stKey 在 ensureEnemies 处已按 siteOverride.stateKey 算好，写进独立键。
    if(nextEnemies.length&&led?.war){
      const {startCount,elapsed,spent}=led.war;
      nextEnemies[0].war={startCount,elapsed,spent};
    }
    state.combatEnemies[stKey] = nextEnemies;
    if (state.combatWaveHp) delete state.combatWaveHp[stKey];

    const remainTotal = enemiesRemainTotal(nextEnemies);
    const allDead = remainTotal <= 1e-9;
    const waves = allDead ? 1 : 0;                              // 单波原语：本段最多打穿 1 波
    wHp = allDead ? 0 : Math.max(0, P.fleetHp - remainTotal);   // 本波已打掉的伤害（兼容口径）

    // ★ P1c：damage 不再是「一个速率 × 总时长」，而是账本逐段累加的净伤
    //   （敌舰阵亡 → 火力递减 → 同样的秒数挨得更少）。这是本轮唯一的数值变化来源。
    const damage = led ? Math.max(0, led.net) : 0;
    // 面板显示的「敌方火力 /s」用本段平均（起手满编值会一直骗人）。无战斗时长时回落到满编值。
    const avgIncoming = fireSec > 1e-9 ? (damage / fireSec) : P.incomingDps;
    const progress = P.fleetHp > 0 ? Math.max(0, Math.min(1, wHp / P.fleetHp)) : 1;

    // ★ 12-04：星币与战术材料**不再**在本原语里按波结算 —— 二者都改成 1 代的逐杀口径，
    //   由外层 advance() 收尾按 acc.kills 一次性折算（三条推进路径共用一本击杀账）。
    //   本原语只如实回报「这一刀砍死了谁」，掉什么、掉几件由上层决定。
    const credits = (function () {
      if (!(P.creditFactor > 0) || !killed.length) return 0;
      const Pi = _Pirates();
      if (!Pi || !(Pi.iskDropOfType || Pi.iskDropOf)) return 0;
      const ships = (P.fleet && P.fleet.ships) || [];
      let sum = 0;
      for (const idx of killed) {
        const s = ships[idx];
        // ★ 12-12：按模板 key 取（1 代逐只 enemy.iskDrop），无 type 时退回按 kind
        sum += (s && s.type && Pi.iskDropOfType)
          ? Pi.iskDropOfType(P.faction, s.type)
          : (Pi.iskDropOf ? Pi.iskDropOf(P.band, (s && s.kind) || "normal", P.faction) : 0);
      }
      // ⚠️ 本字段仅作「本段击杀了多少赏金」的参考值，**外层不累加**（见 absorb 的注释）。
      //   仍按 ÷46 换算，避免日后有人接上它时拿到 46 倍的 ISK 原值。
      return sum * P.creditFactor / iskToCredits();
    })();

    return {
      waves: waves,
      credits: credits,
      // 功勋恒 0：本原语只负责「推进这一波」，逐杀/肃清统一由外层 advance 结算（1 代口径见 killLpOf）。
      rep: 0,
      waveHp: wHp,
      damage: damage,
      // ★ 12-06：本段结束后的三层血量与维修燃料消耗（外层 advance 逐段接管）
      hpAfter: led && led.hp ? { shield: led.hp.shield, armor: led.hp.armor, structure: led.hp.structure } : null,
      // ★ 12-06 逐单位血量终值：settle 按成员写回（不再按比例摊），
      //   结构归零的成员由 settle 撤离返港（1 代目标池「打穿即退出」的本作落点）。
      unitsAfter: led ? led.units.map(function (u) {
        return {
          id: u.id, alive: u.alive,
          hp: { shield: u.hp.shield, armor: u.hp.armor, structure: u.hp.structure },
        };
      }) : null,
      repFuelUsed: (led && led.repFuelUsed) || 0,
      repFuelBy: (led && led.repFuelBy) ? { shield: led.repFuelBy.shield, armor: led.repFuelBy.armor, structure: led.repFuelBy.structure } : null,
      repSecBy: (led && led.repSecBy) ? led.repSecBy : null,
      fightSec: fireSec,
      wiped: wiped,
      fuelStarved: fuelStarved,
      allDry: allDry,
      noWeapon: noWeapon,
      ammoUsed: ammoUsed,
      simmed: simmed,
      hits: hits,
      misses: misses,
      waveSec: P.waveSec,
      progress: progress,
      fleet: P.fleet,
      fleetHp: P.fleetHp,
      squadDps: P.squadDps,
      weaponDps: P.weaponDps,
      fleetDps: P.fleetDps,
      incomingDps: avgIncoming,
      // ★ 12-06：改报**本段真的修出来的量 / 本段时长**（0 表示这一段根本没修：满血或没装维修器）。
      //   旧口径是 P.repairPerSec（潜在能力值），会让人以为「一直在修」，与燃料账也对不上。
      repairPerSec: (led && fireSec > 1e-9) ? (Math.max(0, led.repSec) / fireSec) : (P.repairPerSec || 0),
      repairBy: (led && led.repBy) ? { shield: led.repBy.shield, armor: led.repBy.armor, structure: led.repBy.structure } : (P.repairBy || null),
      dmgReduction: P.dmgReduction,
      band: P.band,
      combatants: P.combatants,
      // 参战装备每齐射燃料（未乘电容折扣）。settle 用它算电容管理经验（1 代 volleyFuel×0.3）。
      fuelPerVolley: P.fuelPerVolley || 0,
      // 战术材料/星币已改为逐杀口径，由外层 advance() 按 acc.kills 统一发放（本原语不再产 drops）。
      drops: null,
      // ★ P1a：本段击杀的敌舰索引（升序，对应当前波 fleet.ships 下标）；P2 掉落按它逐只结算
      killed: killed,
      enemiesLeft: enemiesAliveCount(nextEnemies),
    };
  }

  // ================================================================
  // 波次系统（2026-11-27 P0）
  // ----------------------------------------------------------------
  // 1 代 combat.js:318-322 / :1374-1408 原样：
  //   · 每个据点 maxWave = 20，一轮 = 19 个普通波 + 第 20 波 boss
  //   · 第 20 波编队固定 { boss:1, normal:bossEscortCount }，不抽签
  //   · 打穿第 20 波 → 发 clearLp、zoneClears++、c.wave = 1 → **立刻继续生成下一波（永不停）**
  // 本作：state.combatWave 记 1..20，state.combatClears 记肃清轮数。
  // 编队：每个 band 用不同的池（pirates.BAND_FORMATION_POOLS），只在「波开始时」抽一次
  //       并存进 state.combatWavePlan —— 绝不每 tick 重抽（否则同波血量两次刷新间会跳）。
  // ================================================================

  function _waveRaid(state, nodeId) {
    const Data = _Data();
    const Raids = (Data && Data.Raids) ? Data.Raids : null;
    return (Raids && state && state.starMap) ? Raids.raidAt(state.starMap, nodeId) : null;
  }

  function _waveBand(state, nodeId) {
    const raid = _waveRaid(state, nodeId);
    return raid ? (raid.band || 1) : 1;
  }

  // 敌方阵营：负声望精英率只对三家有编队的势力生效（见 pirates.formationPoolFor）
  function _waveFaction(state, nodeId) {
    const raid = _waveRaid(state, nodeId);
    return raid ? raid.faction : null;
  }

  // 该波次应有的编队：第 20 波固定 boss，其余按 band 抽签
  // faction/state 透传给 pirates.rollFormation 做负声望权重重分配；不传 = 原池。
  function planForWave(wave, band, faction, state) {
    const Pirates = _Pirates();
    const w = Math.max(1, Math.min(MAX_WAVE, Math.round(wave || 1)));
    if (!Pirates) return { compId: "2_normal_1_elite" };
    if (w >= MAX_WAVE) return Pirates.bossFormation(band);   // 不抽签
    return Pirates.rollFormation(band, undefined, faction, state);
  }

  // 确保当前波有合法编队。缺失/非法/与波次不符 → 重抽一次（幂等，可在每 tick 安全调用）。
  // 返回 compId。
  function ensureWavePlan(state, nodeId, band) {
    if (!state.combatWave || typeof state.combatWave !== "object") state.combatWave = {};
    if (!state.combatWavePlan || typeof state.combatWavePlan !== "object") state.combatWavePlan = {};
    if (!state.combatClears || typeof state.combatClears !== "object") state.combatClears = {};

    let w = Math.round(Number(state.combatWave[nodeId]) || 1);
    if (!isFinite(w)) w = 1;
    w = Math.min(MAX_WAVE, Math.max(1, w));
    state.combatWave[nodeId] = w;

    const cur = state.combatWavePlan[nodeId];
    let ok = !!(cur && cur.compId);
    if (ok) {
      // 第 20 波必须是 boss；非第 20 波不能是 boss（跨轮/脏档纠正）
      if (w >= MAX_WAVE && cur.compId !== "boss") ok = false;
      if (w < MAX_WAVE && cur.compId === "boss") ok = false;
    }
    if (!ok) {
      const p = planForWave(w, band, _waveFaction(state, nodeId), state);
      state.combatWavePlan[nodeId] = { compId: p.compId };
    }
    return state.combatWavePlan[nodeId].compId;
  }

  // 打穿 n 波后推进指针：wave++；从第 20 波跨出时 clears++（肃清一轮）并把 wave 归 1。
  // ⚠️ 不清空 combatWaveHp —— 调用方负责归零（新波从 0 血开始）。
  function advanceWavePointer(state, nodeId, band, n) {
    const steps = Math.max(1, Math.round(n || 1));
    let rounds = 0;
    for (let i = 0; i < steps; i++) {
      const w = Math.min(MAX_WAVE, Math.max(1, Math.round(Number(state.combatWave[nodeId]) || 1)));
      if (w >= MAX_WAVE) {
        state.combatClears[nodeId] = (state.combatClears[nodeId] || 0) + 1;   // 对应 1 代 zoneClears++
        state.combatWave[nodeId] = 1;                                         // 对应 1 代 c.wave = 1
        rounds++;
      } else {
        state.combatWave[nodeId] = w + 1;
      }
      const p = planForWave(state.combatWave[nodeId], band, _waveFaction(state, nodeId), state);
      state.combatWavePlan[nodeId] = { compId: p.compId };
    }
    return rounds;   // ★ P2：本次推进完成了几轮（0/1/…），用于发肃清功勋
  }

  // 一整波耗时（任意 dpsByType / 三防总量 / 弹种掩码）—— 折叠与逐波都用它
  //   cannonMult：结构过载的火炮倍率（省略 = 满结构基准 1；所有层都乘，与 1 代一致）
  function waveSecFrom(dpsByType, hpSum, dryMask, cannonMult) {
    const hs = hpSum || { shield: 0, armor: 0, structure: 0 };
    let s = 0;
    for (const L of LAYER_ORDER) {
      const d = layerDps(dpsByType, L, dryMask, cannonMult);
      if (!(d > 0)) return Infinity;
      s += (hs[L] || 0) / d;
    }
    return s;
  }

  // ★ 本波「还剩多久打完」——不能按血量比例折算！
  //   ⚠️ 血条是线性的，但时间是按层算的（各层 dps 不同：克制 ×1.25 只作用于对应层）。
  //   用 tf*(1-hp/fleetHp) 会系统性偏短：实测 1 秒 tick 下永远差一点点打不穿，
  //   于是「波次推进」全靠浮点兜底，waves 计数恒为 0（波在推进但战报不认）。
  function remainingWaveSec(P, waveHp, dryMask) {
    const hs = P.fleetHpSum || { shield: 0, armor: 0, structure: 0 };
    let hp = Math.max(0, waveHp || 0);
    let s = 0;
    for (const L of LAYER_ORDER) {
      const d = dpsAtLayer(P, L, dryMask);
      if (!(d > 0)) return Infinity;
      const layerHp = hs[L] || 0;
      const take = Math.min(layerHp, Math.max(0, hp));
      hp -= take;
      s += (layerHp - take) / d;
    }
    return s;
  }

  // 某个编队「打穿一次」的耗时 + **我方净承伤**（P1c 起两者一次算完）。
  // ★ 为什么不再用 waveSecFrom：承伤现在是逐段积分（敌舰阵亡 → 火力递减），
  //   「一次打穿的净伤」不再等于 速率 × 总时长，必须顺着同一个分段闭式走一遍。
  //   成本 = ≤6 舰 × 3 层 = 常数段（GUARD ≈200 是防呆上界，真实段数远小于它），与 dt 无关。
  //   dt 传 Infinity：走的分支与「打穿为止」完全一致；回血 boss 打不穿时由存活判定返回 null。
  function waveOutcomeOfFleet(Pc, f, dryMask, mode, carryUnits) {
    const list = enemiesFromFleet(f);
    if (!list) return null;
    // ★ 12-06：折叠段的承伤改成分层 —— 取「起手三层」与「打完三层」的差，而不是单池净伤。
    //   修理能盖住时差为 0（旧单池净伤会被 repSec 冲成负数再被 max(0) 抹平，口径不同）。
    const before = { shield: 0, armor: 0, structure: 0 };
    for (const m of (Pc.members || [])) {
      const h = m.hp || {};
      before.shield += Math.max(0, h.shield || 0);
      before.armor += Math.max(0, h.armor || 0);
      before.structure += Math.max(0, h.structure || 0);
    }
    const rr = drainEnemies(Pc, list, Infinity, INF_AMMO_RES, dryMask, normalizeTargetMode(mode), { hpPool: Infinity, units: carryUnits });
    if (enemiesAliveCount(rr.next) > 0) return null;    // 打不穿（无火力 / 某层打不动 / 回血抵过输出）
    if (!isFinite(rr.fireSec)) return null;
    // 维修无人机会按护盾比例换目标。仅当每种编队战后每艘船的三层耐久均不变，才可复用整轮。
    if (!carryUnits && Pc.units.some(u => u.wing?.repair||u.wing?.parts.some(p=>p.drain)) && (!rr.ledger?.units?.length ||
        rr.ledger.units.some(u => u.withdrew || LAYER_ORDER.some(k => u.hp0[k] !== u.hp[k])))) return null;
    const after = (rr.ledger && rr.ledger.hp) || before;
    const loss = {
      shield: Math.max(0, before.shield - (after.shield || 0)),
      armor: Math.max(0, before.armor - (after.armor || 0)),
      structure: Math.max(0, before.structure - (after.structure || 0)),
    };
    return {
      // 死亡空间逐层传递实际剩余耐久，普通据点仍只复用状态不变的维修编队。
      unitsAfter: carryUnits ? rr.ledger.units.map(u=>({id:u.id,hp:{...u.hp},withdrew:u.withdrew})) : null,
      sec: rr.fireSec, net: loss.shield + loss.armor + loss.structure, loss: loss,
      // ★ 12-06 逐单位失血：折叠段要按**每艘船各自**的可撑轮数约束 k，并逐成员扣血，
      //   否则「一艘快死的船」会被聚合均值盖住，折叠会把它算成活着的。
      perUnit: (rr.ledger && rr.ledger.units) ? rr.ledger.units.map(function (u) {
        return {
          id: u.id,
          loss: {
            shield: Math.max(0, ((u.hp0 && u.hp0.shield) || 0) - ((u.hp && u.hp.shield) || 0)),
            armor: Math.max(0, ((u.hp0 && u.hp0.armor) || 0) - ((u.hp && u.hp.armor) || 0)),
            structure: Math.max(0, ((u.hp0 && u.hp0.structure) || 0) - ((u.hp && u.hp.structure) || 0)),
          },
          withdrew: Boolean(u.withdrew),
        };
      }) : null,
      // ★ 12-06：本编队一轮的**维修燃料**（只在真的在修时产生）。折叠段要按它扣燃料，
      //   否则离线折叠完全不烧维修燃料 = 「免费修理」（与逐段路径口径分叉）。
      repFuel: (rr.ledger && rr.ledger.repFuelUsed) || 0,
      // ★ 12-06：本编队一轮的**维修秒数**（三层合计，只计「真的在修」的秒）。折叠段靠它发防御经验
      //   （1 代 combat.js:2098 修一次 +1 的连续化），否则副本折叠路径永远不涨修理经验。
      repSec: (rr.ledger && rr.ledger.repSec) || 0,
    };
  }

  // 某个编队对我方的有效每秒伤害（与 prepareNode 同口径，但可对任意编队求值）
  function effIncomingOf(P, fleet) {
    const aura = fleetAuraMult(fleet);
    let raw = 0, hits = 0;
    for (const s of (fleet.ships || [])) {
      const hc = hitCoeff(Math.max(1,s.hit-(P.jam||0)), P.playerDodge);
      hits += hc;
      const base = (Number(s.baseDamage) || 0) * (Number(s.auraDamage) ? 1 : aura);
      raw += base * hc / ROUND_SEC;
    }
    // ★ 12-06：REPAIR_CAP 封顶已删（1 代无此概念）。这里是**估算**口径：维修三层之和直接抵扣，
    //   实际是否溢到内层由 evolveLayers 按层判 —— 本函数只用于面板/压力测试的近似值。
    const repair = (P.repairRawEff !== undefined ? P.repairRawEff : P.repairRaw) || 0;
    // 偏导护盾（满盾起手）：与 prepareNode.incomingDps 同一乘区，避免面板与实际结算两套口径。
    const defl = deflectionFactor(P.capitalTrait && P.capitalTrait.deflection, hits, 1);
    return Math.max(0, raw * (1 - P.dmgReduction) * defl - repair);
  }

  // ==================================================================
  // ★ 2026-12-12 击杀账本（与 1 代「逐只记账」对齐）
  // ----------------------------------------------------------------
  // 1 代掉落全部读**敌舰实例字段**：赏金 `enemy.iskDrop`、货柜船级 `enemy.type`、
  //   掉率档 `enemy.kind`（systems/combat.js:1015 / data/cargo.js:537,543）。
  // 本作折叠段没有实例，只有计数 ⇒ 账本必须同时记住「按模板 key」与「按 kind」两个视图：
  //   byType  —— 唯一权威（货柜/赏金按模板取值，多模板时也不会串档）
  //   normal/elite/boss —— 派生汇总（10 个只关心 kind 的出口继续零改动）
  // ⚠️ 两侧**只准**由下面两个函数写，禁止任何地方单独 `kills.normal += …`；
  //   否则 byType 与汇总会漂，而漂了的症状是「货柜按错的船级发」，很难查。
  // ==================================================================
  function mergeKill(kills, type, kind, w) {
    if (!kills || !(Number(w) > 0)) return;
    const n = Number(w);
    const kk = (kind === "elite" || kind === "boss") ? kind : "normal";
    if (!kills.byType) kills.byType = {};
    if (type) kills.byType[type] = (Number(kills.byType[type]) || 0) + n;
    kills[kk] = (Number(kills[kk]) || 0) + n;
  }

  // 把 src 账本按倍率 k 并入 dst（逐波折叠跨 k 轮、逐波路径合并整轮期望都走这里）
  function mergeKills(dst, src, k) {
    if (!dst || !src) return;
    const mult = (Number(k) > 0) ? Number(k) : 1;
    if (src.byType && typeof src.byType === "object") {
      if (!dst.byType) dst.byType = {};
      for (const t in src.byType) {
        const v = Number(src.byType[t]) || 0;
        if (!(v > 0)) continue;
        dst.byType[t] = (Number(dst.byType[t]) || 0) + v * mult;
      }
    } else {
      // 兼容：老账本没有 byType（理论不发生）—— 汇总照并，货柜侧会因缺 byType 显式告警
      for (const kk of ["normal", "elite", "boss"]) {
        const v = Number(src[kk]) || 0;
        if (v > 0) dst[kk] = (Number(dst[kk]) || 0) + v * mult;
      }
      return;
    }
    for (const kk of ["normal", "elite", "boss"]) {
      const v = Number(src[kk]) || 0;
      if (v > 0) dst[kk] = (Number(dst[kk]) || 0) + v * mult;
    }
  }

  // 一轮的期望：**(MAX_WAVE-1) 个普通波 + 1 个 boss 波**。
  // ⚠️ 普通波必须乘 19 —— 只算一个普通波是「一波的期望」，整轮会小 19 倍（实测离线波数虚高 7 倍）。
  // 编队组合只有 4 种且概率已知 ⇒ 期望是**精确可算**的，不是抽样近似。
  //
  // ★ 2026-11-27 P1a 修：dpsByType 不是「我方火力」，而是「**对阵某支编队**的有效火力」
  //   （命中率分母含该编队按血量加权的闪避 evasion）。精英/boss 闪避更高 ⇒ 同一队人打不同编队
  //   dps 不同（band2 实测：普通 109.51 / 带精英 104.34 / boss 96.31）。原实现复用当前波的 P
  //   去算池里全部编队，导致整轮期望偏短 4~5%（表现为「离线比在线多算 4% 波数」）。
  //   ⇒ 传入 state + nodeId 后，逐编队 prepareNode 取各自 dps；不传则退回旧口径（仅兼容）。
  // ★ 2026-11-27 P1c：承伤也改成逐编队积分（第 7 参 mode = 索敌模式）。
  //   ⚠️ 之前折叠用「满编火力 × 时长」，在线逐波用同一条公式 ⇒ 两边一致但都高估。
  //   P1c 之后在线逐波按存活者递减，折叠若仍用满编公式，8h 离线会系统性多算承伤
  //   ⇒ 必须把 tMode 一起透传，让在线与离线走**同一条**分段路径。
  function expectedRound(P, band, faction, dryMask, state, nodeId, mode) {
    const Pirates = _Pirates();
    if (!Pirates) return null;
    // ★ 12-04：与在线 rollFormation 读同一个重分配后的池，离线也享受负声望精英率。
    //   无加成时 formationPoolFor 原样返回原数组，旧折叠结果不变。
    const pool = (Pirates.formationPoolFor)
      ? Pirates.formationPoolFor(band, faction, state)
      : (Pirates.BAND_FORMATION_POOLS[band] || Pirates.BAND_FORMATION_POOLS[1]);
    // ★ 12-04：离线折叠与在线 prepareNode 读同一难度倍率，避免「在线精英、离线普通」分叉。
    const dm = (Pirates.difficultyOf) ? Pirates.difficultyOf(state, nodeId) : null;
    const sf = function (f) { return (dm && Pirates.scaleFleet) ? Pirates.scaleFleet(f, dm) : f; };
    const np = MAX_WAVE - 1;                       // 普通波数量（第 20 波是 boss）
    const tMode = normalizeTargetMode(mode);
    let wPeriod = 0, wSec = 0, wHp = 0, wDmg = 0, wRepFuel = 0;
    const wLoss = { shield: 0, armor: 0, structure: 0 };
    // ★ 12-06 逐成员每轮期望失血（id → 三层）。折叠 k 轮要逐成员扣，不能只用聚合均值。
    const wLossUnit = {};
    function addUnitLoss(src, mult) {
      for (const pu of (src || [])) {
        if (!pu || pu.id == null) continue;
        const key = String(pu.id);
        const acc = wLossUnit[key] || (wLossUnit[key] = { shield: 0, armor: 0, structure: 0 });
        acc.shield += mult * ((pu.loss && pu.loss.shield) || 0);
        acc.armor += mult * ((pu.loss && pu.loss.armor) || 0);
        acc.structure += mult * ((pu.loss && pu.loss.structure) || 0);
      }
    }
    const wAmmo = { laser: 0, missile: 0, cannon: 0 };
    for (const c of pool) {
      const f = sf(Pirates.fleetFor(band, faction, c.id));
      if (!f || !(f.totalHp > 0)) continue;
      const Pi = (state && nodeId) ? (prepareNode(state, nodeId, c.id) || P) : P;
      const o = waveOutcomeOfFleet(Pi, f, dryMask, tMode);
      if (!o) return null;                           // 打不动某组合 → 不能折叠
      // 先对每种编队分别加等待，再按出现概率加权。弹药、燃料和经验只算交火。
      wPeriod += c.chance * Math.max(MIN_WAVE_SEC, o.sec);
      wSec += c.chance * o.sec;
      wHp += c.chance * f.totalHp;
      wDmg += c.chance * o.net;
      wRepFuel += c.chance * (o.repFuel || 0);
      if (o.loss) {
        wLoss.shield += c.chance * o.loss.shield;
        wLoss.armor += c.chance * o.loss.armor;
        wLoss.structure += c.chance * o.loss.structure;
      }
      addUnitLoss(o.perUnit, c.chance * np);
      for (const ty of AMMO_TYPES) {
        if (dryMask && dryMask[ty]) continue;
        wAmmo[ty] += c.chance * (Pi.ammoRate[ty] || 0) * o.sec;
      }
    }
    if (!(wSec > 0)) return null;

    let period = wPeriod * np;
    let sec = wSec * np, hp = wHp * np, dmgTaken = wDmg * np, repFuel = wRepFuel * np;
    // ★ 12-06：每轮三层失血量（折叠 k 轮就按它线性扣三层，不再用单池标量）
    const dmgLoss = {
      shield: wLoss.shield * np, armor: wLoss.armor * np, structure: wLoss.structure * np,
    };
    const ammo = { laser: 0, missile: 0, cannon: 0 };
    for (const ty of AMMO_TYPES) ammo[ty] = wAmmo[ty] * np;

    // ★ P2 货柜：折叠路径拿不到真实击坠，用「每轮期望击坠数（**按敌舰模板 key**）」代替。
    //   与折叠本身同口径（整轮用期望、余数真抽签），误差量级同样是 CV/√轮数。
    //   ⚠️ 必须按模板 key 记账，不能按 kind 汇总：同一 kind 下可能有多个船级，
    //      汇总会把大箱子摊给小船（1 代逐只查的是 enemy.type）。
    const kills = { normal: 0, elite: 0, boss: 0, byType: {} };
    for (const c of pool) {
      const f = Pirates.fleetFor(band, faction, c.id);
      for (const s of ((f && f.ships) || [])) {
        mergeKill(kills, s.type, s.kind, c.chance);
      }
    }
    // ⚠️ 不能写 `for (const k in kills) kills[k] *= np` —— byType 是对象，会被乘成 NaN。
    for (const t in kills.byType) kills.byType[t] *= np;
    for (const k of ["normal", "elite", "boss"]) kills[k] *= np;

    // 第 20 波：boss 固定编队（不抽签）
    const bf = sf(Pirates.fleetFor(band, faction, "boss"));
    if (bf && bf.totalHp > 0) {
      const Pb = (state && nodeId) ? (prepareNode(state, nodeId, "boss") || P) : P;
      const ob = waveOutcomeOfFleet(Pb, bf, dryMask, tMode);
      if (!ob) return null;
      period += Math.max(MIN_WAVE_SEC, ob.sec);
      sec += ob.sec;
      hp += bf.totalHp;
      dmgTaken += ob.net;
      repFuel += ob.repFuel || 0;
      if (ob.loss) {
        dmgLoss.shield += ob.loss.shield;
        dmgLoss.armor += ob.loss.armor;
        dmgLoss.structure += ob.loss.structure;
      }
      addUnitLoss(ob.perUnit, 1);
      for (const ty of AMMO_TYPES) {
        if (dryMask && dryMask[ty]) continue;
        ammo[ty] += (Pb.ammoRate[ty] || 0) * ob.sec;
      }
      for (const s of ((bf.ships) || [])) {
        mergeKill(kills, s.type, s.kind, 1);
      }
    }
    // ★ 12-06 逐成员每轮失血（pool 部分已乘 np、boss 部分 ×1）：折叠时逐成员约束 k 并逐成员扣血
    const lossByUnit = {};
    for (const id in wLossUnit) {
      const l = wLossUnit[id];
      lossByUnit[id] = { shield: l.shield, armor: l.armor, structure: l.structure };
    }
    return {
      period: Math.max(MAX_WAVE * MIN_WAVE_SEC, period), sec: sec, hp: hp, dmgTaken: dmgTaken, dmgLoss: dmgLoss, ammo: ammo,
      waves: MAX_WAVE, kills: kills, repFuel: repFuel, lossByUnit: lossByUnit,
    };
  }

  // ------------------------------------------------------------------
  // advance：波次外壳（抽签 / 逐波 / 整轮折叠）
  //   · 焦点 + dt ≤ SIM_MAX_SEC → 真仿真（advanceCore 内部走 simulateVolley）
  //   · 非焦点 → 逐波闭式；处于「轮首」且 dt 很大时用期望折叠整轮
  //   返回值字段与旧版完全一致（settle.js 依赖），另外多带 wave / clears / compId。
  // ------------------------------------------------------------------
  // ★ A4（2026-11-29）势力加密数据 / 深层舰船数据掉落 —— 1 代 combat.js:700-710 等价映射
  //   1 代：仅 elite/boss 掉，加密数据 elite 0.5% / boss 3.5%；深层数据 elite 5% / boss 100%。
  //   档位随战区安等：band1 高安禁用 / band2 边境低阶 / band3 低安中阶 / band4 深空高阶 /
  //                    band5 0.0 深层 → 深层舰船数据（按势力三选一）。
  //   本作闭式：按 kills 算期望 λ，整数部分直发、小数部分用「节点确定性种子」掷一次
  //   （在线/离线同序列，O(1) 不随离线时长变化）。
  //   ⚠️ 死亡空间走 advanceCore 不经本函数（1 代 deathspace ? null 明确禁用）。
  function encryptedDataDropOf(st, nid, bnd, fac, kills, dropMult, rareMult) {
    let R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
    if (!R && typeof require === "function") {
      try { R = require("../data/resources.js"); } catch (e) { R = null; }
    }
    if (!R || !kills) return null;
    const band = Number(bnd) || 0;
    const tier = band === 2 ? "low" : band === 3 ? "mid" : band === 4 ? "high" : null;
    const deep = band >= 5;
    if (!tier && !deep) return null;             // band0/1：1 代 encryptedDataDisabled
    // ★ 12-04 精英难度：加密数据属「普通掉落」，λ 同吃 drop ×1.2（1 代 combat.js:803-810）。
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
    const eliteChance = Math.min(1, (deep ? 0.05 : 0.005) * rm) * em;
    const bossChance = Math.min(1, (deep ? 1.0 : 0.035) * rm) * em;
    const lam = (kills.elite || 0) * eliteChance + (kills.boss || 0) * bossChance;
    if (!(lam > 0)) return null;
    const key = deep
      ? (R.deepDataKey ? R.deepDataKey(fac) : "deep_data_rift")
      : (R.encKey ? R.encKey(fac, tier) : "enc_sansha_low");
    let h = 0;
    const k = String(nid || "");
    for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) >>> 0;
    const seed = (((st && st.rngSeed) || 0) ^ h ^ 0x454E4344) >>> 0;   // "ENCD"
    let x = seed >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    const u = (x >>> 0) / 4294967296;
    const whole = Math.floor(lam);
    const qty = whole + ((lam - whole) > u ? 1 : 0);
    return qty > 0 ? { key: key, qty: qty } : null;
  }

  // ★ 2026-12-12 势力装备生产许可掉落（1 代 COMBAT_ZONES.gearDrops 逐值原样）
  //   1 代按战区登记「<势力>装备生产许可 D/C/B/A/S」，本作 band 与 1 代战区档一一对应：
  //     band1→D（高安） / band2→C（边境） / band3→B（低安） / band4→A（深空） / band5→S（外环）
  //     band6 / band7（深域、先驱源区）1 代**没有** gearDrops ⇒ 不掉。
  //   掉率：精英 1% / 首领 7%（前三档）、4%（后两档），精英难度 drop 倍率同乘。
  //   整数部分直发、小数用节点确定性种子掷一次（与加密数据同口径，O(1) 不随离线时长变化）。
  function licenseDropOf(st, nid, band, faction, kills, dropMult, rareMult) {
    if (!kills) return null;
    const TIER = { 1: "d", 2: "c", 3: "b", 4: "a", 5: "s" };
    const tier = TIER[Number(band) || 0];
    if (!tier) return null;
    let R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
    if (!R && typeof require === "function") {
      try { R = require("../data/resources.js"); } catch (e) { R = null; }
    }
    if (!R || !R.licKey) return null;
    const key = R.licKey(faction, tier);
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
    const bossChance = Math.min(1, ((Number(band) || 0) <= 3 ? 0.07 : 0.04) * rm) * em;
    const lam = (kills.elite || 0) * Math.min(1, 0.01 * rm) * em + (kills.boss || 0) * bossChance;
    if (!(lam > 0)) return null;
    const whole = Math.floor(lam);
    const qty = whole + ((lam - whole) > nodeNoise(st, nid, 0x4C49434B) ? 1 : 0);   // "LICK"
    return qty > 0 ? { key: key, qty: qty } : null;
  }

  // ★ 2026-12-12 暗质晶核（1 代 mineral:莫尔石）战斗掉落回填
  //   1 代只有外环三区带这段 specialDrops（js/data/combat.js:166-168）：精英 5% ×1 / 首领 100% ×1。
  //   本作此前改成「极星矿精炼副产物」（recipes.smelt_morph_alloy），等于开了一条不用打的获取路，
  //   12-12 按 1 代**删掉精炼产出**、加回本掉落（货柜奖池不含暗质晶核）。
  //   ⚠️ 只 band5（外环）：1 代深域三区（band6）走的是「深层舰船数据」，不出莫尔石。
  function morphAlloyDropOf(st, nid, band, kills, dropMult, rareMult) {
    if (!kills || (Number(band) || 0) !== 5) return null;
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
    const lam = (kills.elite || 0) * Math.min(1, 0.05 * rm) * em + (kills.boss || 0) * Math.min(1, 1.0 * rm) * em;
    if (!(lam > 0)) return null;
    const whole = Math.floor(lam);
    const qty = whole + ((lam - whole) > nodeNoise(st, nid, 0x4D4F5250) ? 1 : 0);   // "MORP"
    return qty > 0 ? { key: "morph_alloy", qty: qty } : null;
  }

  // ★ 2026-12-13 空间站核心掉落（1 代 stationCoresObtained 的获取来源）
  //   1 代每 zone 有 coreChance 逐杀判定（js/systems/combat.js:790-810），四种核心分别绑在外环/深域等区，
  //   先驱核核来自 10/10 死亡空间。本作映射到 band：3 炉心 / 4 龙骨 / 5 装配 / 6 反应 / 7 先驱。
  //   ⚠️ 1 代概率（0.0794% 精英 / 0.397% 首领）是「可重复掉落」口径，做成**全游戏唯一**后
  //      等效约 12.6 万只精英才出一枚 = 事实上永不出现。故本作按「可达成」标定：
  //      首领 2% / 精英 0.2%，期望 50 次首领击杀出一枚（band3 一轮 1 首领 ⇒ 约 50 轮）。待标定。
  //   ⚠️ 唯一性锁定：state.res[key] > 0 时直接不再出 —— 不靠低概率自然限制，
  //      否则玩家会刷出第二枚（1 代靠布尔 obtained + 库存>0 双判，这里单真源就是库存）。
  const COSMIC_CORE_BY_BAND = { 3: "cosmic_smelt", 4: "cosmic_ship_eng", 5: "cosmic_equip_eng", 6: "cosmic_booster", 7: "cosmic_precursor" };
  function cosmicCoreDropOf(st, nid, band, kills, dropMult, rareMult) {
    if (!kills) return null;
    const key = COSMIC_CORE_BY_BAND[Number(band) || 0];
    if (!key) return null;
    if (st && st.res && (Number(st.res[key]) || 0) > 0) return null;   // 已持有 ⇒ 不再掉
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
    const lam = (kills.elite || 0) * Math.min(1, 0.002 * rm) * em + (kills.boss || 0) * Math.min(1, 0.02 * rm) * em;
    if (!(lam > 0)) return null;
    const whole = Math.floor(lam);
    const hit = whole + ((lam - whole) > nodeNoise(st, nid, 0x434F5245) ? 1 : 0);   // "CORE"
    // 唯一 ⇒ 无论掷出几次都只发 1 枚（多余部分直接丢弃，不叠成 x2）
    return hit > 0 ? { key: key, qty: 1 } : null;
  }

  // ★ 2026-12-13 B 组：排队深度奇珍（一个奇珍对应一条产线）掉落
  //   按「越早解锁的产线越早掉」铺在低安三档（用户 12-13 定：放进 band1-band3）：
  //     band1 → 凯伯棱晶（精炼环，本体 Lv1 即有的第一条产线）
  //             原序母质（总装船坞，同为 Lv1）
  //     band2 → 零素镜阵（制造车间）
  //     band3 → 香脉催化（反应实验室，基础位最少、最晚成形）
  //   ⚠️ 与 A 组同掉率（精英 0.2% / 首领 2%）但**各自独立掷骰**：同一 band 有多枚时，
  //      每枚一个独立盐，否则一次结算里两枚会同步命中（共享 nodeNoise 输入）。
  //   ⚠️ 唯一性锁定同 A 组：state.res[key] > 0 即不再出，且一 tick 最多 1 枚/每键。
  const QUEUE_CORE_BY_BAND = {
    1: ["cosmic_kaiber", "cosmic_primordium"],
    2: ["cosmic_zerofield"],
    3: ["cosmic_spice"],
  };
  function queueCoreDropOf(st, nid, band, kills, dropMult, rareMult) {
    if (!kills) return null;
    const keys = QUEUE_CORE_BY_BAND[Number(band) || 0];
    if (!keys || !keys.length) return null;
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
    const lam = (kills.elite || 0) * Math.min(1, 0.002 * rm) * em + (kills.boss || 0) * Math.min(1, 0.02 * rm) * em;
    if (!(lam > 0)) return null;
    const whole = Math.floor(lam);
    const out = [];
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (st && st.res && (Number(st.res[key]) || 0) > 0) continue;      // 已持有 ⇒ 不再掉
      // 每枚独立盐（"QUEU"+序号），保证同 band 两枚不会共用一个噪声值
      const u = nodeNoise(st, nid, (0x51554555 + i) >>> 0);
      // 整数部分对每枚「必中」；小数部分用各自的 u 掷。唯一 ⇒ 命中即 1 枚。
      const hit = whole + ((lam - whole) > u ? 1 : 0);
      if (hit > 0) out.push({ key: key, qty: 1 });
    }
    return out.length ? out : null;
  }

  // ★ 2026-12-01 静默集群蓝图掉落（用户口径：静默不设声望，其图纸改为纯打怪掉落）。
  //   掉率照 1 代 COMBAT_ZONES.gearDrops 原值（js/data/combat.js:159-175）：
  //     低三档 {elite:0.01, boss:0.07} / 高两档 {elite:0.01, boss:0.04}。
  //   掉哪一件不另建表 —— 直接从 equipment 里取 faction:"sansha" 且「等级落在该 band」的条目，
  //   等级→band = 1:≤20 / 2:≤30 / 3:≤50 / 4:≤70 / 5:其余（与敌人表 band 的 lv 分档一致）。
  //   整数部分直发、小数用节点确定性种子掷一次（在线/离线同序列，O(1) 不随离线时长变化）。
  // 静默蓝图池（按 band 取「等级落在该 band」的 sansha 装备）。
  // ⚠️ 唯一出口：掉落（sanshaBlueprintDrops）与掉落预览（combatDropPreview 的 bpPool）**必须**同用这一份，
  //   否则面板列出的池子和真掉的池子会分叉。改分档只改这里。
  function sanshaBlueprintPoolOf(bnd) {
    const Eq = _Eq();
    if (!Eq || !Eq.all) return [];
    const band = Number(bnd) || 0;
    if (band < 1 || band > 5) return [];
    const lo = band === 1 ? 0 : band === 2 ? 20 : band === 3 ? 30 : band === 4 ? 50 : 70;
    const hi = band === 1 ? 20 : band === 2 ? 30 : band === 3 ? 50 : band === 4 ? 70 : 999;
    return Eq.all().filter(e => e && e.faction === "sansha" && e.requiresBlueprint
      && (Number(e.level) || 0) > lo - (band === 1 ? 1 : 0) && (Number(e.level) || 0) <= hi);
  }

  function sanshaBlueprintDrops(st, nid, bnd, fac, kills, dropMult, rareMult) {
    if (String(fac || "") !== "sansha" || !kills) return null;
    const Eq = _Eq();
    if (!Eq || !Eq.all || !Eq.bpKey) return null;
    const band = Number(bnd) || 0;
    if (band < 1 || band > 5) return null;
    const pool = sanshaBlueprintPoolOf(band);
    if (!pool.length) return null;
    // ★ 12-04 精英难度：区域特殊装备料属「普通掉落」，λ 同吃 drop ×1.2（1 代 combat.js:708/725/756）。
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
    const bossChance = Math.min(1, (band <= 3 ? 0.07 : 0.04) * rm) * em;
    const lam = (kills.elite || 0) * Math.min(1, 0.01 * rm) * em + (kills.boss || 0) * bossChance;
    if (!(lam > 0)) return null;
    let h = 0;
    const k = String(nid || "");
    for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) >>> 0;
    let x = ((((st && st.rngSeed) || 0) ^ h ^ 0x53414E53) >>> 0);   // "SANS"
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    const u = (x >>> 0) / 4294967296;
    const whole = Math.floor(lam);
    let qty = whole + ((lam - whole) > u ? 1 : 0);
    if (qty <= 0) return null;
    if (qty > 32) qty = 32;                      // 单次结算的封顶，防止极端离线时长刷爆战报
    const out = [];
    let s = x >>> 0;
    for (let i = 0; i < qty; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const it = pool[(s >>> 8) % pool.length];
      const key = Eq.bpKey(it.id);
      if (out.indexOf(key) < 0) out.push(key);
    }
    return out.length ? out : null;
  }

  // ==================================================================
  // ★ 2026-12-04 星币 / 战术材料的逐杀结算（1 代正本，替换掉「每波固定基数」的自创口径）
  //   两个函数都收 (kills{normal,elite,boss}, 乘区)，返回整数：
  //     折叠段的 kills 是浮点期望 ⇒ 整数部分直发、小数部分用「节点确定性种子」掷一次
  //     （与 encryptedDataDropOf / chipDropOf 同一套做法：在线离线同序列、O(1) 不随离线时长变化）。
  //   逐波/焦点路径的 kills 本来就是整数 ⇒ 小数部分为 0，等价于「逐只发」，与 1 代完全一致。
  // ==================================================================
  function nodeNoise(st, nid, salt) {
    let h = 0;
    const k = String(nid || "");
    for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) >>> 0;
    // ⚠️ 必须掺进 time：只用「节点 + rngSeed」的话，同一节点每次结算拿到的 u 完全相同，
    //   小数位补不补这一件就变成「永远补 / 永远不补」——每 tick 只杀 1 只时等于 0% 或 100% 掉率。
    //   lastSeen 每次结算都会更新 ⇒ 逐次去相关；而同一份状态重放（探针的可复现断言）拿到的是同一个值。
    const t = Math.floor(Number(st && st.lastSeen) || 0);
    let x = (((st && st.rngSeed) || 0) ^ h ^ t ^ salt) >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }

  // 星币：Σ(击杀数 × 该类型敌舰 iskDrop) × 乘区（1 代 systems/combat.js:1015 rawIsk 的逐杀版）
  function creditDropOf(st, nid, band, faction, kills, factor) {
    if (!kills || !(Number(factor) > 0)) return 0;
    const Pi = _Pirates();
    if (!Pi) return 0;
    // ★ 12-12：按模板 key 逐项取 iskDrop（= 1 代 `Σ enemy.iskDrop`，每艘发自己表里的值）。
    //   按 kind 反查只在「每 kind 单模板」时等价；多模板时会把高赏金的船按低档发。
    let lam = 0, any = false;
    if (kills.byType && typeof kills.byType === "object" && Pi.iskDropOfType) {
      for (const t in kills.byType) {
        const n = Number(kills.byType[t]) || 0;
        if (!(n > 0)) continue;
        lam += n * Pi.iskDropOfType(faction, t);
        any = true;
      }
    }
    if (!any) {
      // 兼容：无 byType 的旧账本（理论不发生）退回按 kind 取该档模板值
      if (!Pi.iskDropOf) return 0;
      lam = (Number(kills.normal) || 0) * Pi.iskDropOf(band, "normal", faction)
        + (Number(kills.elite) || 0) * Pi.iskDropOf(band, "elite", faction)
        + (Number(kills.boss) || 0) * Pi.iskDropOf(band, "boss", faction);
    }
    // ★ 12-04：iskDrop 是 1 代 ISK，必须 ÷46 换成星币（唯一锚点见文件头 iskToCredits）。
    const v = lam * Number(factor) / iskToCredits();
    if (!(v > 0)) return 0;
    const whole = Math.floor(v);
    return whole + (nodeNoise(st, nid, 0x43524544) < (v - whole) ? 1 : 0);   // "CRED"
  }

  // 战术材料：1 代 systems/combat.js:881-907 逐杀配置（普通 70%×1 / 精英 2~3 / 首领 6~10）
  //   ⚠️ 只有 5 档材料（1 代 TACTICAL_MATERIAL_BY_LAYER 的 highsec…nullsec），band6/7 复用第 5 档，
  //      否则会产出未注册的 tactic:t6/t7 —— 存档清洗（store.js 按 Resources.ALL 删非注册键）会直接吃掉。
  function tacticDropOf(st, nid, band, kills, dropMult) {
    const b = Number(band) || 0;
    if (!kills || !(b >= 1)) return null;
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const Tch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    const tacticMult = (Tch && Tch.tacticalDropMult) ? Tch.tacticalDropMult(st) : 1;
    const lam = ((Number(kills.normal) || 0) * TACTIC_NORMAL_CHANCE
      + (Number(kills.elite) || 0) * TACTIC_ELITE_AVG
      + (Number(kills.boss) || 0) * TACTIC_BOSS_AVG) * em * tacticMult;
    if (!(lam > 0)) return null;
    const whole = Math.floor(lam);
    const qty = whole + (nodeNoise(st, nid, 0x54414354) < (lam - whole) ? 1 : 0);   // "TACT"
    return qty > 0 ? { key: "tactic:t" + Math.min(5, b), qty: qty } : null;
  }

  // ==================================================================
  // ★ 2026-12-04 战斗掉落预览（1 代 getCombatDropPreview 的职责，本作结构重写）
  //   1 代分两层：数据层 selectors.getCombatDropPreview 只算「有哪些通道、各自多少」，
  //   渲染层 combat-render.renderCombatDropPreview 只摆版面。本函数照这个切分，
  //   概率一律读真实结算所用的常量/表，不另抄一份数字（抄一份就必然漂移）：
  //     星币       ← 逐杀：Pirates.iskDropOf × 乘区（creditDropOf 同式）
  //     战术材料   ← 逐杀：TACTIC_NORMAL_CHANCE / TACTIC_ELITE_AVG / TACTIC_BOSS_AVG（tacticDropOf 同式）
  //     潜能芯片   ← Chips.CHIP_DROP_ELITE/BOSS（chipDropOf 同常量，且同吃精英 ×1.2）
  //     加密数据   ← encryptedDataDropOf 同一组掉率与 band 空档
  //     静默蓝图   ← sanshaBlueprintDrops 同一组（elite 0.01 / boss 0.07 或 0.04）
  //     货柜       ← Cargo.dropChance() 原表（打捞臂放大到 50% 上限由 drawKills 内部处理）
  //     副本密钥   ← data/deathspace.js site.ticketChances（dropTickets 同表）
  //   ★ 12-04 精英难度：drop 倍率（×1.2）现在作用于以上**全部**通道 + 星币 + 战术材料，
  //     照 1 代实际代码（1 代 592-596 那句「稀缺独占项豁免」的注释与实现不符，以实现为准：
  //     cargo.js:537 / combat.js:679/862/868/1015/1033 全都乘 getEliteDropMult）。
  //   拿不到据点 → valid:false（1 代 fail-closed：绝不回退显示别的区域数据）。
  //   单项配置缺失 → 该项为 null，UI 显示「—」，不猜。
  // ==================================================================
  function combatDropPreview(state, nodeId, mode) {
    const Data = _Data(), Pirates = _Pirates();
    const out = { mode: (mode === "ds") ? "ds" : "belt", valid: false, reason: "no-raid" };
    const Raids = (Data && Data.Raids) ? Data.Raids : null;
    if (!Raids || !state || !state.starMap) return out;
    const raid = Raids.raidAt(state.starMap, nodeId);
    if (!raid) return out;
    const band = Number(raid.band) || 1;
    const faction = raid.faction || null;
    const dm = (Pirates && Pirates.difficultyOf) ? Pirates.difficultyOf(state, nodeId) : null;
    const elite = !!dm;
    // ★ 12-04：drop 倍率现在作用于**全部**掉落通道（星币/战术材料/加密数据/静默蓝图/货柜/密钥/核心/协议），
    //   与结算层逐项同源；预览的每一项都必须乘同一个 em，否则玩家看到的概率与实收对不上。
    const dropMult = (dm && Number(dm.drop) > 0) ? Number(dm.drop) : 1;
    const rareDropMult = premiumRareDropMult(state);
    const rareChanceOf = function (chance) { return Math.min(1, Math.max(0, Number(chance) || 0) * rareDropMult) * dropMult; };
    const Eng = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : {};
    const R = (Data && Data.Resources) ? Data.Resources : null;
    const DSd = (Data && Data.DeathSpace) ? Data.DeathSpace : null;

    // ---- 死亡空间 ----
    if (out.mode === "ds") {
      if (!DSd || !DSd.SITES) { out.reason = "no-ds-data"; return out; }
      const site = DSd.SITES.filter(function (s) { return s.band === band && s.faction === faction; })[0];
      if (!site) { out.reason = "no-site"; return out; }
      const DSe = Eng.DeathSpace || null;
      const titan = (DSe && DSe.TITAN_ORE_DROP) ? (DSe.TITAN_ORE_DROP[site.dedTier] || null) : null;
      const probes = ((DSd.probeDropsFor ? DSd.probeDropsFor(site) : []) || []).map(function (p) {
        return Object.assign({}, p, {
          bossChance: Math.min(1, (Number(p.bossChance) || 0) * rareDropMult),
          normalChance: Math.min(1, (Number(p.normalChance) || 0) * rareDropMult),
        });
      });
      const matKey = function (kind) { return (R && R.dsMatKey) ? R.dsMatKey(site.faction, site.dedTier, kind) : null; };
      // ★ 12-04：核心/协议同吃 drop ×1.2（与 foldSiteDrops 第五参同源）
      const waves = (site.waves || []).map(function (w) {
        return { name: w.name, coreChance: rareChanceOf(w.coreChance) };
      });
      let coreSum = 0;
      for (const w of waves) coreSum += w.coreChance;
      const protoChance = rareChanceOf(site.protocolChance);
      return {
        mode: "ds", valid: true, band: band, faction: faction, elite: elite, dropMult: dropMult, rareDropMult: rareDropMult,
        site: {
          id: site.id, name: site.name, dedTier: site.dedTier, maxWave: site.maxWave,
          waveLp: site.waveLp, clearLpBonus: site.clearLpBonus,
        },
        lp: {
          perWave: Number(site.waveLp) || 0,
          clear: Number(site.clearLpBonus) || 0,
          perBook: (Number(site.waveLp) || 0) * (site.waves || []).length + (Number(site.clearLpBonus) || 0),
        },
        waves: waves,
        cores: {
          key: matKey("core"), sum: coreSum,
          label: site.coreMaterial || null,
        },
        protocol: {
          key: matKey("proto"), chance: protoChance,
          expected: protoChance * (site.waves || []).length,
          label: site.protocolMaterial || null,
        },
        titan: titan,
        probes: probes,
        ticket: site.ticket ? {
          key: site.ticket, name: site.ticketName || null,
          have: Math.max(0, Number(state.res && state.res[site.ticket]) || 0),
          elite: rareChanceOf((site.ticketChances && site.ticketChances.elite) || 0),
          boss: rareChanceOf((site.ticketChances && site.ticketChances.boss) || 0),
        } : null,
      };
    }

    // ---- 海盗星带 ----
    let modCreditSum = 0;
    for (const m of (state.members || [])) {
      if (!m || m.destroyed || !m.assignment) continue;
      if (m.assignment.type !== "combat" || m.assignment.nodeId !== nodeId) continue;
      modCreditSum += (m.mods && m.mods.creditMult && m.mods.creditMult.combat) || 1;
    }
    if (!(modCreditSum > 0)) modCreditSum = 1;
    const iskMult = Number(raid.iskMult) || 1;
    // 科技树·战利品协议是赏金唯一活乘区（prepareNode 的 bountyMult 同源），必须一起算，
    //   否则预览会比实收少一档（玩家点了战利品协议却看不到变化）。
    const Tch0 = Eng.Tech || null;
    const bountyMult = (Tch0 && Tch0.bountyMult) ? Tch0.bountyMult(state) : 1;
    const tacticalDropMult = (Tch0 && Tch0.tacticalDropMult) ? Tch0.tacticalDropMult(state) : 1;
    const cargoTechBonus = (Tch0 && Tch0.combatCargoBonus) ? Tch0.combatCargoBonus(state) : 0;
    const creditFactor = iskMult * modCreditSum * bountyMult * dropMult;
    // 星币 / 战术材料改成逐杀后，「每波」不再是一个有意义的单位 —— 面板改报**每艘敌舰**与**每轮 20 波**。
    // 每轮期望 = 19 个普通波（按该 band 的编队池抽签）+ 第 20 波首领（1 boss + BOSS_ESCORT 护卫）。
    const killsPerRound = (function () {
      const Pir = Pirates || null;
      const pool = (Pir && Pir.BAND_FORMATION_POOLS) ? Pir.BAND_FORMATION_POOLS[band] : null;
      if (!pool || !pool.length) return null;
      let en = 0, ee = 0, ch = 0;
      for (const p of pool) {
        en += (Number(p.normal) || 0) * (Number(p.chance) || 0);
        ee += (Number(p.elite) || 0) * (Number(p.chance) || 0);
        ch += Number(p.chance) || 0;
      }
      if (!(ch > 0)) return null;
      en /= ch; ee /= ch;
      const escort = (Pir && Pir.BOSS_ESCORT && Pir.BOSS_ESCORT[band] != null) ? Number(Pir.BOSS_ESCORT[band]) : 1;
      return { normal: en * (MAX_WAVE - 1) + escort, elite: ee * (MAX_WAVE - 1), boss: 1 };
    })();

    // 加密数据：band0/1 空档（1 代 encryptedDataDisabled），2/3/4 分低/中/高，≥5 走深层
    let enc = null;
    const encTier = band === 2 ? "low" : band === 3 ? "mid" : band === 4 ? "high" : null;
    const deep = band >= 5;
    if (R && (encTier || deep)) {
      enc = {
        key: deep ? (R.deepDataKey ? R.deepDataKey(faction) : null) : (R.encKey ? R.encKey(faction, encTier) : null),
        elite: rareChanceOf(deep ? 0.05 : 0.005),
        boss: rareChanceOf(deep ? 1.0 : 0.035),
      };
    }
    // 静默蓝图：只有 sansha，按 band 门禁与 boss 档差（1 代 gearDrops 原值）
    const bp = (String(faction) === "sansha" && band >= 1 && band <= 5)
      ? { elite: rareChanceOf(0.01), boss: rareChanceOf(band <= 3 ? 0.07 : 0.04) } : null;
    // ★ 12-12 势力装备生产许可（band1→D … band5→S；band6/7 无）与暗质晶核（仅外环 band5）。
    //   与 licenseDropOf / morphAlloyDropOf 同常量，面板改这里必须同改那两个。
    let lic = null;
    if (R && R.licKey && band >= 1 && band <= 5) {
      lic = {
        key: R.licKey(faction, ["", "d", "c", "b", "a", "s"][band]),
        elite: rareChanceOf(0.01),
        boss: rareChanceOf(band <= 3 ? 0.07 : 0.04),
      };
    }
    const morph = (band === 5)
      ? { key: "morph_alloy", elite: rareChanceOf(0.05), boss: rareChanceOf(1.0) } : null;
    // ★ 12-13 空间站核心（宇宙奇珍）：与 cosmicCoreDropOf 同常量（0.002 精英 / 0.02 首领）。
    //   已持有时 owned=true，面板改显示「已持有」——否则玩家会以为还能再出一枚。
    let cosmic = null;
    {
      // ⚠️ 与掉落同用 COSMIC_CORE_BY_BAND（唯一表），不另写一份 band→键映射。
      const ck = COSMIC_CORE_BY_BAND[band];
      if (ck) cosmic = {
        key: ck, elite: rareChanceOf(0.002), boss: rareChanceOf(0.02),
        owned: (Number(state.res && state.res[ck]) || 0) > 0,
      };
    }
    // ★ 12-13 B 组：排队深度奇珍（band1-3，同 band 可能多枚，各自独立掷骰）。
    let qcore = null;
    {
      const ks = QUEUE_CORE_BY_BAND[band];    // 与掉落共用同一张表
      if (ks && ks.length) {
        qcore = ks.map(function (k) {
          return {
            key: k, elite: rareChanceOf(0.002), boss: rareChanceOf(0.02),
            owned: (Number(state.res && state.res[k]) || 0) > 0,
          };
        });
      }
    }
    // 潜能芯片（1 代精英 3% / 首领 20%）
    const Chips = Eng.Chips || null;
    const chipElite = (Chips && Chips.CHIP_DROP_ELITE != null) ? rareChanceOf(Chips.CHIP_DROP_ELITE) : null;
    const chipBoss = (Chips && Chips.CHIP_DROP_BOSS != null) ? rareChanceOf(Chips.CHIP_DROP_BOSS) : null;
    // 货柜基础掉率（打捞臂可把它放大到 50% 上限，属队伍装配，不在据点预览里体现）
    // ★ 12-04：与 drawKills 同序 —— 先乘 em 再封 50%（预览不含打捞臂那一段）
    const Cargo = Eng.Cargo || null;
    const cargoRaw = (Cargo && Cargo.dropChance) ? Cargo.dropChance() : null;
    const cargoBase = cargoRaw ? {
      normal: Math.min(0.5, ((cargoRaw.normal || 0) + cargoTechBonus) * dropMult),
      elite: Math.min(0.5, ((cargoRaw.elite || 0) + cargoTechBonus) * dropMult),
      boss: Math.min(0.5, ((cargoRaw.boss || 0) + cargoTechBonus) * dropMult),
    } : null;
    // 副本密钥：本 band + 本势力那一种副本的通行密钥（据点精英/首领各 5%）
    let tk = null;
    if (DSd && DSd.SITES) {
      const site = DSd.SITES.filter(function (s) { return s.band === band && s.faction === faction && s.ticket; })[0];
      if (site) {
        tk = {
          key: site.ticket, name: site.ticketName || null,
          elite: rareChanceOf((site.ticketChances && site.ticketChances.elite) || 0),
          boss: rareChanceOf((site.ticketChances && site.ticketChances.boss) || 0),
        };
      }
    }

    // 逐杀通道：一次击杀该类型敌舰的**确定**收益（星币）与期望件数（战术材料）。
    //   1 代预览里这两项也是逐杀列出的（战术材料 70%×1 / 2~3 / 6~10），不按波折算。
    const iskOf = function (kind) {
      // ★ 12-04：iskDrop 是 1 代 ISK，必须 ÷46（与 creditDropOf 同一除法，否则面板比实际高 46 倍）
      // ★ 12-12：按模板加权 —— 预览列的是「该 kind 一艘敌舰的期望赏金」，
      //   多模板时取算术平均（1 代 enemyPool 同 kind 各模板等权抽取）。
      //   今天每 (band, kind) 恒 1 个模板 ⇒ 与逐杀账本的取值完全相同。
      if (!Pirates || !Pirates.iskDropOfType || !Pirates.templatesOf) return 0;
      const types = Pirates.templatesOf(band, kind, faction);
      if (!types.length) return 0;
      let sum = 0;
      for (const t of types) sum += Pirates.iskDropOfType(faction, t);
      return (sum / types.length) * creditFactor / iskToCredits();
    };
    const ch = function (kind, label, chip, encC, bpC, cargoC, tkC) {
      return {
        kind: kind, label: label,
        credits: iskOf(kind),
        tactic: (kind === "boss" ? TACTIC_BOSS_AVG
          : kind === "elite" ? TACTIC_ELITE_AVG
            : TACTIC_NORMAL_CHANCE) * dropMult * tacticalDropMult,
        chip: chip, enc: encC, bp: bpC, cargo: cargoC, ticket: tkC,
        // ★ 12-12：货柜尺寸构成（该 kind 的敌舰模板 → 船级 → 尺寸权重；多模板按模板加权合并）。
        //   与结算同源：Cargo.cargoMixOf 内部走 cargoClassOf + CARGO_CLASS_SIZES，
        //   预览不再只显示掉率而藏起「掉出来多大」——那是这轮改动的核心手感。
        cargoMix: (Cargo && Cargo.cargoMixOf) ? Cargo.cargoMixOf(faction, band, kind) : null,
      };
    };
    const chNormal = iskOf("normal"), chElite = iskOf("elite"), chBoss = iskOf("boss");
    return {
      mode: "belt", valid: true, band: band, faction: faction, iskMult: iskMult, rareDropMult: rareDropMult,
      bountyMult: bountyMult, tacticalDropMult: tacticalDropMult, elite: elite, dropMult: dropMult,
      tacticKey: "tactic:t" + Math.min(5, band),
      // 每轮 20 波期望（19 普通波 + 首领波）：面板的主口径。拿不到编队池时给 null，UI 显示「—」。
      perRound: killsPerRound ? {
        waves: MAX_WAVE,
        kills: killsPerRound,
        credits: chNormal * killsPerRound.normal + chElite * killsPerRound.elite + chBoss * killsPerRound.boss,
        tacticQty: (TACTIC_NORMAL_CHANCE * killsPerRound.normal
          + TACTIC_ELITE_AVG * killsPerRound.elite
          + TACTIC_BOSS_AVG * killsPerRound.boss) * dropMult * tacticalDropMult,
      } : { waves: MAX_WAVE, kills: null, credits: null, tacticQty: null },
      // 逐杀通道：一次击杀该类型敌舰的期望（0 表示该 band/势力没有这条通道）
      channels: [
        ch("normal", "普通敌舰", 0, 0, 0, cargoBase ? cargoBase.normal : null, 0),
        ch("elite", "精英敌舰",
          chipElite != null ? chipElite * dropMult : null,
          enc ? enc.elite : 0,
          bp ? bp.elite : 0,
          cargoBase ? cargoBase.elite : null,
          tk ? tk.elite : 0),
        ch("boss", "首领（第20波）",
          chipBoss != null ? chipBoss * dropMult : null,
          enc ? enc.boss : 0,
          bp ? bp.boss : 0,
          cargoBase ? cargoBase.boss : null,
          tk ? tk.boss : 0),
      ],
      enc: enc, bp: bp, ticket: tk, lic: lic, morph: morph, cosmic: cosmic, qcore: qcore,
      // ★ 12-12 掉落预览可点：静默蓝图是「一池多件随机」，单元格只有一个总概率，
      //   面板必须能把池子摊开（1 代 signatureDrop 的「掉落池…点名称看属性」同款）。
      //   池条目取 sanshaBlueprintPoolOf —— 与真掉落同源，不另写一份筛选。
      bpPool: (bp && bp.elite > 0)
        ? sanshaBlueprintPoolOf(band).map(e => ({ id: e.id, name: e.name })) : null,
    };
  }

  // 逐杀功勋（1 代 systems/combat.js:1027-1036 原式）：
  //   killLp = max(floor, round(clearLp × ratio))，精英 ratio 0.10 / floor 1，boss ratio 0.50 / floor 2。
  //   1 代是「每只敌舰阵亡时立刻发」，本作把计数统一收在 acc.kills（三条推进路径共用），
  //   在 advance 收尾一次性结算 —— 逐波路径的 kills 是整数（与 1 代逐只发完全等价），
  //   折叠路径是浮点期望（O(1) 离线所需），故返回前 caller 需 round。
  //   与「整轮肃清 clearLp」互不抵扣：1 代同样两条并行发（combat.js:1032 注释明确写了不冲突）。
  function killLpOf(band, eliteKills, bossKills, dropMult) {
    const Pirates0 = _Pirates();
    const clp = (Pirates0 && Pirates0.clearLpOf) ? Pirates0.clearLpOf(band) : 0;
    if (!(clp > 0)) return 0;
    // ★ 12-04 精英难度：逐杀功勋也乘 drop ×1.2（1 代 combat.js:1033
    //   `Math.max(floor, Math.round(clearLp * ratio * mtuLpMult * getEliteDropMult))` 同结构）。
    //   ⚠️ 只乘逐杀这份；整轮肃清的 clearLp 1 代不乘（combat.js:1231 无 getEliteDropMult）。
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const pe = Math.max(KILL_LP_ELITE_FLOOR, Math.round(clp * KILL_LP_ELITE_RATIO * em));
    const pb = Math.max(KILL_LP_BOSS_FLOOR, Math.round(clp * KILL_LP_BOSS_RATIO * em));
    return pe * (eliteKills || 0) + pb * (bossKills || 0);
  }

  function advance(state, nodeId, dtSec, waveHp, focus) {
    const dt = Math.max(0, dtSec || 0);
    // 存档可能仍指向退出前的星系。必须在拆成单波之前按总时长判断，
    // 否则每个短波都走焦点仿真，整轮折叠失效，达到波数保护后会丢失剩余时间。
    focus = !!focus && dt <= SIM_MAX_SEC;
    const band = _waveBand(state, nodeId);
    let compId = ensureWavePlan(state, nodeId, band);

    const P0 = prepareNode(state, nodeId, compId);
    // ★ 12-04：从 prepareNode 带出的难度倍率（普通档 null），供返回值透传 xp/drop 结算。
    const dm = (P0 && P0.elite) ? P0.elite : null;
    const rareDropMult = premiumRareDropMult(state);
    const EMPTY = {
      waves: 0, credits: 0, rep: 0, waveHp: Math.max(0, waveHp || 0), damage: 0, fightSec: 0,
      wiped: false, allDry: false, ammoUsed: null, simmed: false, hits: 0, misses: 0,
      waveSec: 0, progress: 0, fleet: null, fleetHp: 0,
      squadDps: 0, weaponDps: 0, fleetDps: 0, incomingDps: 0,
      repairPerSec: 0, dmgReduction: 0, band: band,
      combatants: [], drops: null, fuelStarved: false, noWeapon: false, fuelPerVolley: 0,
      wave: state.combatWave[nodeId] || 1, clears: state.combatClears[nodeId] || 0,
      compId: compId, isBossWave: compId === "boss",
      killed: [], kills: { normal: 0, elite: 0, boss: 0, byType: {} }, enemiesLeft: 0,
    };
    if (!P0) return EMPTY;

    let wHp = Math.max(0, waveHp || 0);
    if (P0.fleetHp > 0 && wHp >= P0.fleetHp) wHp = wHp % P0.fleetHp;

    // ★ P1a：即使 dt = 0 也要把逐敌状态建好（含旧档迁移）。
    //   原因：settle 在 advance 返回后会丢弃 combatWaveHp（迁移源），若这里不迁移，
    //   「同一次结算里 dt=0」或者「首次读档立即暂停」的半截进度会白丢。
    ensureEnemies(state, nodeId, P0.fleet, wHp);
    // 迁移成功即作废旧口径（引擎层自洽：不依赖 settle 是否清理）
    if (state.combatWaveHp && state.combatWaveHp[nodeId] !== undefined
        && Array.isArray(state.combatEnemies && state.combatEnemies[nodeId])) {
      delete state.combatWaveHp[nodeId];
    }

    // 弹药虚拟视图（多段循环里逐段扣减；本函数不改 state.res，由 settle 统一扣）
    const resView = {};
    if (state.res) for (const k in state.res) resView[k] = state.res[k];
    for (const t of AMMO_TYPES) if (resView[AMMO_OF[t]] === undefined) resView[AMMO_OF[t]] = 0;

    const acc = {
      waves: 0, credits: 0, rep: 0, damage: 0, fightSec: 0, hits: 0, misses: 0,
      simmed: false, wiped: false, allDry: false, fuelStarved: false,
      killed: [],
      // ★ P2 货柜：按**敌舰模板 key** 的击坠账（byType 为权威）+ kind 汇总派生
      //   （折叠路径是浮点期望值，逐波路径是整数真实值）。只准经 mergeKill/mergeKills 写。
      kills: { normal: 0, elite: 0, boss: 0, byType: {} },
    };
    const ammoTotal = {};
    const ammoTier2Total = {};   // 按 type 的 T2 分摊量（settle 写回实例栈用）
    const dropsTotal = {};
    let lastFight = null;
    // 潜能芯片（1 代 combat.js:1179-1187）：每只精英 3% / 首领 20%。
    // 2 代战斗是闭式（折叠段给出浮点期望、逐波段给出整数），故直接按 acc.kills 取期望，
    // 小数部分用「节点确定性种子」掷一次（在线/离线同种子同结果，O(1) 不随离线时长变化）。
    function chipDropOf(st, nid, kills, dropMult, rareMult) {
      const C = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Chips : null;
      if (!C || !kills) return 0;
      const rm = (Number(rareMult) > 0) ? Number(rareMult) : 1;
      const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
      const lam = ((Number(kills.elite) || 0) * Math.min(1, C.CHIP_DROP_ELITE * rm)
        + (Number(kills.boss) || 0) * Math.min(1, C.CHIP_DROP_BOSS * rm)) * em;
      if (!(lam > 0)) return 0;
      let h = 0;
      const key = String(nid || "");
      for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
      const seed = (((st && st.rngSeed) || 0) ^ h ^ 0x43484950) >>> 0;   // "CHIP"
      let x = seed >>> 0;
      x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
      x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
      x ^= x >>> 16;
      const u = (x >>> 0) / 4294967296;
      const whole = Math.floor(lam);
      return whole + ((lam - whole) > u ? 1 : 0);
    }

    // A4 加密数据掉落函数已提升为模块级纯函数（本文件 advance 之前定义并导出），
    // 便于探针端到端验证 band 映射与在线/离线同源；本处只消费其结果。

    function absorb(r, share) {
      if (!r) return;
      acc.waves += r.waves || 0;
      // ★ 12-04：星币不在逐段累加 —— 收尾统一按 acc.kills × iskDrop 折算（三个推进路径共用一本击杀账，
      //   否则折叠段的浮点期望与逐波段的整数会各记一份、口径不一致）。
      acc.rep += r.rep || 0;
      acc.damage += r.damage || 0;
      acc.fightSec += r.fightSec || 0;
      acc.hits += r.hits || 0;
      acc.misses += r.misses || 0;
      if (r.simmed) acc.simmed = true;
      if (r.wiped) acc.wiped = true;
      if (r.allDry) acc.allDry = true;
      if (r.fuelStarved) acc.fuelStarved = true;
      if (r.ammoUsed) {
        for (const k in r.ammoUsed) {
          ammoTotal[k] = (ammoTotal[k] || 0) + r.ammoUsed[k];
          // T2 分摊：按本段 P 的 tier 占比（段首快照）；type 由 res 键反查
          let share2 = 0;
          if (share) {
            for (const ty of AMMO_TYPES) if (AMMO_OF[ty] === k) { share2 = share[ty] || 0; break; }
          }
          ammoTier2Total[k] = (ammoTier2Total[k] || 0) + r.ammoUsed[k] * share2;
          resView[k] = Math.max(0, (resView[k] || 0) - r.ammoUsed[k]);   // 下一段看到的是扣后余量
        }
      }
      if (r.drops) for (const k in r.drops) dropsTotal[k] = (dropsTotal[k] || 0) + r.drops[k];
      // ★ P1a：把「本段击杀的索引」翻成 kind 序列（P2 按 kind 逐只结算掉落，索引跨波会失效）
      if (r.killed && r.killed.length) {
        const fships = (r.fleet && r.fleet.ships) || [];
        for (const idx of r.killed) {
          const sh = fships[idx];
          const kd = sh ? (sh.kind || "normal") : "normal";
          // ★ 12-12：账本按敌舰模板 key 记（= 1 代 enemy.type），kind 汇总由 mergeKill 派生
          mergeKill(acc.kills, sh ? sh.type : null, kd, 1);
          acc.killed.push(kd);
        }
      }
      lastFight = r;
    }

    // ★ 12-06：三层血量状态（舰队总量）。多段循环必须逐段推进 —— 否则每段都以为自己满血，
    //   离线大 dt 会算出远超血池的总承伤。分层后不能再只记总和：修理按层作用，层边界决定溢出。
    //   ⚠️ 必须声明在 `if (dt > 0)` **之外** —— 末尾 return 要读它（hpAfter）。
    // ★ 12-06 逐单位血量状态（1 代编队：每艘船各自一个血池，不再是全队合并池）。
    //   与 P0.units 同序（id 对应）；被打穿的成员结构归零后仍留在表里（settle 据此撤离）。
    //   ⚠️ 必须声明在 `if (dt > 0)` **之外** —— 末尾 return 要读它（unitsAfter）。
    const unitHp = [];
    for (const u of (P0.units || [])) {
      unitHp.push({
        id: u.id,
        hp: {
          shield: Math.max(0, u.hp.shield || 0),
          armor: Math.max(0, u.hp.armor || 0),
          structure: Math.max(0, u.hp.structure || 0),
        },
      });
    }
    const hpSum = function () {
      let s = 0;
      for (const x of unitHp) s += Math.max(0, x.hp.shield) + Math.max(0, x.hp.armor) + Math.max(0, x.hp.structure);
      return s;
    };
    // ★ 12-06：本 tick 起手血量快照。多段推进会把真实血量同步回 state.members（让下一段
    //   prepareNode 看到「谁已经打穿、该被剔除」），所以 settle 不能再用「当时的成员血量」当 before，
    //   否则防御经验的「掉层」判定会漏掉前几段 —— 用这份快照当 before。
    const hpAtStart = {};
    for (const u of (P0.units || [])) {
      hpAtStart[String(u.id)] = {
        shield: Math.max(0, u.hp.shield || 0),
        armor: Math.max(0, u.hp.armor || 0),
        structure: Math.max(0, u.hp.structure || 0),
      };
    }

    if (dt > 0) {
      // 等待刷新不耗油。逐波燃料限制由 advanceCore 按实际开火时间处理。
      let remaining = dt;
      let waitSec = 0;
      const fuelPerVolley = P0.fuelPerVolley || 0;
      // ★ 12-06：武器燃料「每秒」提成块内变量 —— 折叠段也要按它扣燃料（见下方 fold 分支）。
      const capLv0 = maxCapacitorLevel(state);
      // ★ 2026-12-07：折叠段同接制造折减（与逐段路径同一口径，避免双路径分叉）。
      const E0 = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
      const R0 = E0 && E0.Repair;
      const save0 = (R0 && R0.fuelSaveOf) ? R0.fuelSaveOf(state) : 0;
      const perSecFuel = fuelPerVolley * (1 / (1 + capLv0 * 0.02)) * (1 - save0) / ROUND_SEC;
      let stalled = 0, priorRemaining = Infinity;
      const dryMask = null; // 整轮折叠仍要求弹药足够。
      // 只在本次据点结算内复用装配与科技计算。成员阵亡后必须重算编队加成。
      const formations = new Map();
      function currentFormation(id) {
        const cached = formations.get(id);
        if (cached && cached.members.every(m => !m.hp || m.hp.structure > 1e-9)) {
          for (const u of cached.units) {
            const hp = cached.members.find(m => m.id === u.id)?.hp;
            if (hp) u.hp = { ...hp };
          }
          return cached;
        }
        const fresh = prepareNode(state, nodeId, id);
        if (fresh) formations.set(id, fresh);
        return fresh;
      }
      while (remaining > 1e-9) {
        // 高火力编队单波可远短于一秒。正常推进的波次不消耗防空转额度。
        if (priorRemaining - remaining > 1e-9) stalled = 0;
        else if (++stalled >= WAVE_GUARD) break;
        priorRemaining = remaining;
        const plan = state.combatWavePlan[nodeId];
        // 计时随该据点编队存档，跨 tick、离线重进都不重新起算。
        if (plan.waitSec > 0) {
          const wait = Math.min(remaining, MIN_WAVE_SEC, plan.waitSec);
          remaining -= wait;
          waitSec += wait;
          plan.waitSec = Math.max(0, Math.min(MIN_WAVE_SEC, plan.waitSec) - wait);
          if (remaining <= 1e-9) break;
        }
        const curComp = plan.compId;
        const P = currentFormation(curComp);
        if (!P) break;

        // ---- 整轮折叠：只允许在「轮首 + 满血 + 大 dt」发生 ----
        if (!focus && !plan.elapsedSec && !acc.allDry && wHp <= 1e-9 && (state.combatWave[nodeId] || 1) === 1 && remaining > SIM_MAX_SEC) {
          const e = expectedRound(P, band, P.faction, dryMask, state, nodeId, targetModeOf(state, nodeId, P.targetUnlocked));
          if (e && isFinite(e.sec) && e.sec > 1e-9) {
            // 弹药约束：折叠不能跨过最早打空时刻
            let foldSec = Infinity;
            for (const ty of AMMO_TYPES) {
              const rate = P.ammoRate[ty] || 0;
              if (!(rate > 0)) continue;
              const stock = Math.max(0, resView[AMMO_OF[ty]] || 0);
              const limit = stock / rate;
              if (limit < foldSec) foldSec = limit;
            }
            let k = Math.min(Math.floor(remaining / e.period), Math.floor(foldSec / e.sec));
            // ★ 12-06 逐成员血约束：每艘船各自「哪一层最先见底」，取全体最小值。
            //   用聚合三层是不够的 —— 一艘快死的船会被队均掩盖，折叠会把它当活着。
            const dl = e.dmgLoss || { shield: 0, armor: 0, structure: 0 };
            const lbu = e.lossByUnit || null;
            if (lbu) {
              for (const x of unitHp) {
                const l = lbu[String(x.id)];
                if (!l) continue;
                for (const lk of LAYER_ORDER) {
                  const per = l[lk] || 0;
                  if (per > 1e-9) k = Math.min(k, Math.floor(Math.max(0, x.hp[lk]) / per));
                }
              }
            } else {
              // 兼容：没有逐成员数据时退回聚合三层
              let sShield = 0, sArmor = 0, sStructure = 0;
              for (const x of unitHp) { sShield += x.hp.shield; sArmor += x.hp.armor; sStructure += x.hp.structure; }
              const aggHP = { shield: sShield, armor: sArmor, structure: sStructure };
              for (const lk of LAYER_ORDER) {
                const per = dl[lk] || 0;
                if (per > 1e-9) k = Math.min(k, Math.floor(Math.max(0, aggHP[lk]) / per));
              }
            }
            // ★ 12-06 燃料约束（修掉「折叠段不烧燃料」的老 bug）：一轮燃料 = 武器每秒×轮时长 + 维修燃料。
            //   旧实现只用 `maxByFuel` 截断 remaining，却从不真正扣 —— 燃料永不减少 ⇒ 离线可以无限续航。
            const waveFuel = perSecFuel * e.sec + (Number(e.repFuel) || 0);
            const fuelNowFold = (state.base && typeof state.base.fuel === "number") ? state.base.fuel : 0;
            if (waveFuel > 1e-12) k = Math.min(k, Math.floor(fuelNowFold / waveFuel));
            if (k >= 2) {                                  // ≥2 轮才值得折叠（1 轮交给下面的逐波更准）
              if (waveFuel > 1e-12) {
                acc.repFuelUsed = (acc.repFuelUsed || 0) + (Number(e.repFuel) || 0) * k;
                const leftFuel = fuelNowFold - waveFuel * k;
                setCombatFuel(state, Math.max(0, leftFuel));
                if (leftFuel <= 1e-9) acc.fuelStarved = true;
              }
              acc.waves += k * e.waves;
              globalThis.window?.NSK?.Engine?.Achievements?.raid(state,nodeId,P,0,e.hp,e.dmgTaken,e.ammo,true);
              acc.damage += e.dmgTaken * k;
              acc.fightSec += e.sec * k;
              // ★ 12-06 逐成员扣血（有逐成员数据时）；否则退回聚合三层按比例摊
              if (lbu) {
                for (const x of unitHp) {
                  const l = lbu[String(x.id)];
                  if (!l) continue;
                  for (const lk of LAYER_ORDER) x.hp[lk] = Math.max(0, x.hp[lk] - (l[lk] || 0) * k);
                }
              } else {
                let sShield = 0, sArmor = 0, sStructure = 0;
                for (const x of unitHp) { sShield += x.hp.shield; sArmor += x.hp.armor; sStructure += x.hp.structure; }
                const aggHP = { shield: sShield, armor: sArmor, structure: sStructure };
                for (const lk of LAYER_ORDER) {
                  const want = Math.max(0, aggHP[lk] - (dl[lk] || 0) * k);
                  if (aggHP[lk] > 1e-9) {
                    const ratio = want / aggHP[lk];
                    for (const x of unitHp) x.hp[lk] = Math.max(0, x.hp[lk] * ratio);
                  }
                }
              }
              for (const ty of AMMO_TYPES) {
                if (!(e.ammo[ty] > 0)) continue;
                const kk = AMMO_OF[ty];
                ammoTotal[kk] = (ammoTotal[kk] || 0) + e.ammo[ty] * k;
                resView[kk] = Math.max(0, (resView[kk] || 0) - e.ammo[ty] * k);
              }
              state.combatClears[nodeId] = (state.combatClears[nodeId] || 0) + k;
              state.combatWave[nodeId] = 1;
              // ★ P2 肃清功勋：折叠跨过的 k 轮各发一次 clearLp（与逐波口径一致）
              {
                const Pirates0 = _Pirates();
                const clp = (Pirates0 && Pirates0.clearLpOf) ? Pirates0.clearLpOf(P.band) : 0;
                if (clp > 0) acc.rep += clp * k;
              }
              // ★ P2 货柜：折叠跨过的 k 轮，其击坠按「每轮期望 × k」记账（浮点，settle 再抽样）
              //   ★ 12-12：整本账按模板 key 并（byType 才是货柜/赏金的取值依据）
              if (e.kills) mergeKills(acc.kills, e.kills, k);
              const np = planForWave(1, band, _waveFaction(state, nodeId), state);
              state.combatWavePlan[nodeId] = { compId: np.compId };
              // ★ P1a：整轮折叠跨过 k 轮 → 逐敌状态必须作废（下轮按新编队满血重建）
              if (state.combatEnemies) delete state.combatEnemies[nodeId];
              remaining -= k * e.period;
              waitSec += k * (e.period - e.sec);
              if (hpSum() <= 1e-9) { acc.wiped = true; break; }   // 血打空 → 当场撤离
              if (acc.fuelStarved) break;                        // 燃料烧光 → 本场停火（1 代同）
              continue;
            }
          }
        }

        // ---- 逐波：只打到本波结束，绝不跨波（跨波编队不同，会算错）----
        // ★ P1a：本波还剩多久要按「逐敌血」算（与聚合版 remainingWaveSec 数学等价，见文件头推导）
        const ensW = ensureEnemies(state, nodeId, P.fleet, wHp);
        // 按本段剩余弹药估时，避免某弹种耗尽后仍按满火力预测，反复切出微秒级尾段。
        const spent = {};
        for (const ty of AMMO_TYPES) spent[ty] = P.ammoRate[ty] > 0 && !(resView[AMMO_OF[ty]] > 0);
        const active = P.dpsByType.drone > 0 || AMMO_TYPES.some(ty => !spent[ty] && P.dpsByType[ty] > 0);
        const need = enemiesRemainSec(P, ensW.list, active && !focus ? spent : null, targetModeOf(state, nodeId, P.targetUnlocked));
        if (!isFinite(need)) break; // 无有效输出
        // 旧档可能在最后一击后因断油/撤离中断，敌舰已空血但波次尚未推进。
        // 只恢复指针，不重发已入账的击杀和掉落。
        if (ensW.list.length && !enemiesAliveCount(ensW.list)) {
          delete state.combatEnemies[nodeId];
          wHp = 0;
          advanceWavePointer(state, nodeId, band, 1);
          continue;
        }
        // ★ P1c：血池截断不再预判「hpLeft / incomingDps」（那要求承伤速率恒定，
        //   而敌舰陆续阵亡后速率是递减的）—— 改把逐单位血量交账本，
        //   由 squadCap 在段内精确求出「打到第几秒有单位被打穿」。
        // 高输出打残血时预计耗时可能小于循环精度。给最后一击至少 1 微秒的
        // 结算窗口，仍按实际命中、弹药和燃料判定，且不超过本次剩余时间。
        const segSec = Math.min(Math.max(need, 1e-6), remaining);
        if (segSec <= 1e-9) break;

        const r = advanceCore(state, nodeId, segSec, wHp, focus, curComp, resView, { units: unitHp }, null, P);
        absorb(r, P.ammoTier2Share);
        globalThis.window?.NSK?.Engine?.Achievements?.raid(state,nodeId,P,wHp,(r.waves ? P.fleetHp : r.waveHp)-wHp,r.damage,r.ammoUsed,false);
        wHp = r.waveHp || 0;
        remaining -= (r.fightSec || 0);
        plan.elapsedSec = Math.min(MIN_WAVE_SEC, (Number(plan.elapsedSec) || 0) + (r.fightSec || 0));
        // ★ 12-06 逐单位血量由账本演化后回传（每艘船各自三层，不再是一个合并池）
        if (r.unitsAfter) {
          const byId = {};
          for (const x of unitHp) byId[String(x.id)] = x;
          const memById = {};
          for (const m of (state.members || [])) memById[String(m.id)] = m;
          for (const ua of r.unitsAfter) {
            const x = byId[String(ua.id)];
            if (!x || !ua.hp) continue;
            x.hp.shield = Math.max(0, ua.hp.shield || 0);
            x.hp.armor = Math.max(0, ua.hp.armor || 0);
            x.hp.structure = Math.max(0, ua.hp.structure || 0);
            // ★ 12-06：同步回成员，让下一段的 prepareNode 看到真实血量；
            //   结构归零的成员会被 prepareNode 直接剔除（1 代「打穿即移出目标池/停止开火」）。
            const mem = memById[String(ua.id)];
            if (mem) {
              mem.hp = mem.hp || {};
              mem.hp.shield = x.hp.shield;
              mem.hp.armor = x.hp.armor;
              mem.hp.structure = x.hp.structure;
            }
          }
        } else if (r.hpAfter) {
          // 兜底（不该发生）：按当前比例把聚合三层摊回各成员
          let sShield = 0, sArmor = 0, sStructure = 0;
          for (const x of unitHp) { sShield += x.hp.shield; sArmor += x.hp.armor; sStructure += x.hp.structure; }
          const want = { shield: Math.max(0, r.hpAfter.shield || 0), armor: Math.max(0, r.hpAfter.armor || 0), structure: Math.max(0, r.hpAfter.structure || 0) };
          const cur = { shield: sShield, armor: sArmor, structure: sStructure };
          for (const lk of LAYER_ORDER) {
            if (!(cur[lk] > 1e-9)) continue;
            const ratio = want[lk] / cur[lk];
            for (const x of unitHp) x.hp[lk] = Math.max(0, x.hp[lk] * ratio);
          }
        } else {
          // 兜底（无武器/无账本等早退路径）：退化成旧的总量扣减
          const tot = Math.max(0, hpSum() - (r.damage || 0));
          const rec = hpSum() > 1e-9 ? tot / hpSum() : 0;
          for (const x of unitHp) {
            x.hp.shield *= rec; x.hp.armor *= rec; x.hp.structure *= rec;
          }
        }
        // ★ 12-06：维修燃料按「本段真的有哪几层在修」的秒数扣（1 代 combat.js:2098 每次修理 spend 的连续化）。
        //   advanceCore 内部已扣过武器燃料，这里只追加维修那份；烧光即本场停火（1 代 clamp 到 0 后门禁停火）。
        //   ⚠️ 必须写在下面的 break 之前 —— 本段就算收场（打穿/撤离），修过的燃料仍要记账。
        if (r.repSecBy) {
          acc.repSecBy = acc.repSecBy || { shield: 0, armor: 0, structure: 0 };
          for (const lk of LAYER_ORDER) acc.repSecBy[lk] += Math.max(0, r.repSecBy[lk] || 0);
        }
        const repFuel = r.repFuelUsed || 0;
        if (repFuel > 0 && !acc.fuelStarved) {
          acc.repFuelUsed = (acc.repFuelUsed || 0) + repFuel;
          const fuelNow = (state.base && typeof state.base.fuel === "number") ? state.base.fuel : 0;
          if (repFuel >= fuelNow - 1e-9) {
            setCombatFuel(state, 0);
            acc.fuelStarved = true;
          } else {
            setCombatFuel(state, fuelNow - repFuel);
          }
        }
        if (hpSum() <= 1e-9) acc.wiped = true;
        const stopAfterWave = acc.allDry || acc.wiped || acc.fuelStarved;

        const cleared = r.waves || 0;
        // 浮点兜底：分段误差可能让 wHp 差一点点没到 fleetHp，此时仍应判定打穿，
        // 否则会永远卡在这一波、离线剩余时间全部白丢。
        const nearly = P.fleetHp > 0 && wHp >= P.fleetHp - 1e-6;
        if (cleared >= 1 || nearly) {
          if (cleared < 1) {                              // 兜底打穿要自己记数，否则战报/掉落漏一波
            // ★ 12-04：这里不再补发星币/战术材料 —— 二者已改为逐杀口径，
            //   本段的击杀早已由 absorb 计进 acc.kills，收尾会一并折算（再补就重复了）。
            acc.waves += 1;
          }
          wHp = 0;                                        // 新波从 0 血开始
          // ★ P1a：必须在这里作废逐敌状态。否则「旧波全灭 + 新波 kind 序列相同」
          //   （如 3_normal → 3_normal）会通过 ensureEnemies 的结构校验，留下全 0 血的编队，
          //   下一段 enemiesRemainSec 返回 0 → 永远卡在「打不动」，实测在线 8h 只推进 1 波。
          if (state.combatEnemies) delete state.combatEnemies[nodeId];
          const roundDone = advanceWavePointer(state, nodeId, band, 1);
          state.combatWavePlan[nodeId].waitSec = MIN_WAVE_SEC - plan.elapsedSec;
          // ★ P2 肃清功勋：打穿第 20 波（= 完成一轮）额外发 clearLp（1 代 :1374-1380）
          if (roundDone > 0) {
            const Pirates0 = _Pirates();
            globalThis.window?.NSK?.Engine?.Achievements?.finish(state,nodeId,P);
            const clp = (Pirates0 && Pirates0.clearLpOf) ? Pirates0.clearLpOf(P.band) : 0;
            if (clp > 0) acc.rep += clp * roundDone;
          }
          if (stopAfterWave) break;
          continue;                                       // 继续下一波
        }
        if (stopAfterWave) break;
        // ★ 2026-11-28 修「在线弹药少扣 28.7%」：焦点路径（focus=true）是**随机**逐轮仿真，
        //   enemiesRemainSec 给的是解析预测，实打 segSec 秒后未必真打穿。旧代码在这里无条件
        //   break，把本 tick 的剩余时间整段丢掉 —— 实测 1s tick 只记 0.54~0.96s 开火，
        //   弹药随之少扣（600s：855.7 发 vs 应扣 1200 发）。离线闭式是确定性算术，
        //   segSec 到点必打穿，所以只有在线会漏。
        if (!(r.fightSec > 1e-9)) break;                  // 真打不动（本段零产出）→ 停，避免空转
        continue;                                         // 时间还没用完：按新余量重算本波
      }

      acc.waitSec = waitSec;
    }

    // 收尾用「当前波」的编队做展示（fleet/fleetHp/progress 等 UI 字段）
    const curC = state.combatWavePlan[nodeId] ? state.combatWavePlan[nodeId].compId : compId;
    const Pf = prepareNode(state, nodeId, curC) || P0;
    // ★ P1a：进度按逐敌真实剩余血算（wHp 只是兼容口径，波刚推进时会滞后一格）
    const ensF = ensureEnemies(state, nodeId, Pf.fleet, 0);
    const remainF = enemiesRemainTotal(ensF.list);
    const progress = Pf.fleetHp > 0 ? Math.max(0, Math.min(1, (Pf.fleetHp - remainF) / Pf.fleetHp)) : 1;

    // ★ 2026-12-01 逐杀功勋（1 代 combat.js:1019-1041）：按 acc.kills 一次性结算。
    //   折叠路径的 kills 是浮点期望 ⇒ 这里 round 成整数（LP 是整数货币，1 代也是 round）。
    //   注意 acc.rep 此时已含「整轮肃清 clearLp」（折叠 k 轮各一次 / 逐波 roundDone 次），两者不抵扣。
    {
      const killLp = killLpOf(band, acc.kills.elite, acc.kills.boss, dm ? dm.drop : 1);
      if (killLp > 0) acc.rep += Math.round(killLp);
    }

    // ★ 2026-12-04 星币：1 代逐杀口径（js/systems/combat.js:1015）。
    //   每击毁一艘敌舰发它自己表里的 iskDrop × 乘区（悬赏倍率 × 成员信用加成 × 战利品协议 × 精英难度）。
    //   三条推进路径（焦点真仿真 / 逐波闭式 / 整轮折叠）共用 acc.kills 一本账，
    //   折叠段的浮点期望由「整数部分直发 + 小数位节点确定性掷一次」收成整数 ⇒ 星币永远是整数。
    acc.credits = (1+(globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"bounty") || 0)) * creditDropOf(state, nodeId, band, P0.faction, acc.kills, P0.creditFactor);
    // ★ 2026-12-04 战术材料：同样回到 1 代逐杀整数口径（普通 70%×1 / 精英 2~3 / 首领 6~10）。
    const tacDrop = tacticDropOf(state, nodeId, band, acc.kills, dm ? dm.drop : 1);
    if (tacDrop) dropsTotal[tacDrop.key] = (dropsTotal[tacDrop.key] || 0) + tacDrop.qty;

    // ★ A4：势力加密数据 / 深层数据掉落（按本轮累计击坠期望，节点种子定点）。
    //   与 chipDrop 同位置、同口径；死亡空间不走本函数（advanceCore 直调）故天然禁用。
    const combatRareMult = rareDropMult;
    const encDrop = encryptedDataDropOf(state, nodeId, band, P0.faction, acc.kills, dm ? dm.drop : 1, combatRareMult);
    if (encDrop) dropsTotal[encDrop.key] = (dropsTotal[encDrop.key] || 0) + encDrop.qty;
    // ★ 2026-12-01 静默集群蓝图掉落（静默无声望，图纸只从它的船身上捞）
    const bpDrops = sanshaBlueprintDrops(state, nodeId, band, P0.faction, acc.kills, dm ? dm.drop : 1, combatRareMult);
    // ★ 12-12 回填两条 1 代通道（此前缺失）：势力装备生产许可 / 暗质晶核（1 代莫尔石）。
    //   都在 drops 账本里入账 ⇒ settle 的 wageOut 折减、战报、探针全部自动跟上，无需改 settle。
    const licDrop = licenseDropOf(state, nodeId, band, P0.faction, acc.kills, dm ? dm.drop : 1, combatRareMult);
    if (licDrop) dropsTotal[licDrop.key] = (dropsTotal[licDrop.key] || 0) + licDrop.qty;
    const morphDrop = morphAlloyDropOf(state, nodeId, band, acc.kills, dm ? dm.drop : 1, combatRareMult);
    if (morphDrop) dropsTotal[morphDrop.key] = (dropsTotal[morphDrop.key] || 0) + morphDrop.qty;
    // ★ 12-13 空间站核心（宇宙奇珍）：全游戏唯一。同一 tick 内即使多次推进也只记 1 枚
    //   （state.res 要到 settle 才写入，函数内的「已持有」判定挡不住同 tick 的重复）。
    const coreDrop = cosmicCoreDropOf(state, nodeId, band, acc.kills, dm ? dm.drop : 1, combatRareMult);
    if (coreDrop && !dropsTotal[coreDrop.key]) dropsTotal[coreDrop.key] = coreDrop.qty;
    // ★ 12-13 B 组排队深度奇珍：band1-3，同 tick 每键最多 1 枚（dropsTotal 去重）。
    const qCoreDrops = queueCoreDropOf(state, nodeId, band, acc.kills, dm ? dm.drop : 1, combatRareMult);
    if (qCoreDrops) {
      for (const d of qCoreDrops) {
        if (d && d.key && !dropsTotal[d.key]) dropsTotal[d.key] = d.qty;
      }
    }

    const ammoOut = {};
    const ammoTier2Out = {};
    for (const k in ammoTotal) {
      if (!(ammoTotal[k] > 0)) continue;
      const have = Math.max(0, (state.res && state.res[k]) || 0);
      const v = Math.min(ammoTotal[k], have);
      if (v > 0) ammoOut[k] = v;
      // T2 分摊量按同比例封顶，不得超过总消耗
      const t2 = Math.max(0, Math.min(v, ammoTier2Total[k] || 0));
      if (t2 > 0) ammoTier2Out[k] = t2;
    }

    return {
      waves: acc.waves,
      credits: acc.credits,
      rep: acc.rep,
      waveHp: wHp,
      damage: acc.damage,
      // ★ 12-06：本 tick 结束时我方三层血量（舰队合计，仅用于面板/旧调用对账）。
      //   真正的写回走下面的 unitsAfter（逐成员），不再按比例摊。
      hpAfter: (function () {
        let s = 0, a = 0, st = 0;
        for (const x of unitHp) { s += x.hp.shield; a += x.hp.armor; st += x.hp.structure; }
        return { shield: s, armor: a, structure: st };
      })(),
      // ★ 12-06 逐单位血量终值：settle 按成员写回；结构归零的成员会被撤离返港。
      unitsAfter: unitHp.map(function (x) {
        return { id: x.id, hp: { shield: x.hp.shield, armor: x.hp.armor, structure: x.hp.structure } };
      }),
      // ★ 12-06：本 tick 起手血量（settle 用它当 before 判「掉哪层」，因为多段推进已同步过成员血量）
      hpAtStart: hpAtStart,
      fightSec: acc.fightSec, waitSec: acc.waitSec || 0,
      wiped: acc.wiped,
      fuelStarved: acc.fuelStarved,
      allDry: acc.allDry,
      noWeapon: (lastFight && lastFight.noWeapon) || false,
      ammoUsed: Object.keys(ammoOut).length ? ammoOut : null,
      ammoTier2: Object.keys(ammoTier2Out).length ? ammoTier2Out : null,  // 实例栈写回分摊
      simmed: acc.simmed,
      hits: acc.hits,
      misses: acc.misses,
      waveSec: Pf.waveSec,
      progress: progress,
      fleet: Pf.fleet,
      fleetHp: Pf.fleetHp,
      squadDps: Pf.squadDps,
      weaponDps: Pf.weaponDps,
      fleetDps: Pf.fleetDps,
      incomingDps: (lastFight && lastFight.incomingDps) || Pf.incomingDps,
      repairPerSec: (lastFight && lastFight.repairPerSec) || Pf.repairPerSec,
      // ★ 12-06：本 tick 真的修出来的量 / 真的在修的秒数（燃料账据此对账）
      repFuelUsed: acc.repFuelUsed || 0,
      repSecBy: acc.repSecBy || null,
      dmgReduction: Pf.dmgReduction,
      band: band,
      combatants: Pf.combatants,
      difficulty: dm,   // ★ 12-04：精英难度倍率透传给 settle 的 xp/drop 结算
      // 参战装备每齐射燃料（未乘电容折扣）：settle 用 r.fuelPerVolley × capMult × 0.3
      // 复刻 1 代电容管理经验（combat.js:1771 volleyFuel×0.3）。装配不变 ⇒ 取 P0 即可。
      fuelPerVolley: P0.fuelPerVolley || 0,
      // ★ 12-06：维修燃料每层每秒（只在「该层真的在修」时计耗）。UI 可显示「维修燃料 x/s」。
      repairFuelBy: P0.repairFuelBy || null,
      drops: Object.keys(dropsTotal).length ? dropsTotal : null,
      wave: state.combatWave[nodeId] || 1,
      clears: state.combatClears[nodeId] || 0,
      compId: curC,
      isBossWave: curC === "boss",
      killed: acc.killed,
      kills: acc.kills,          // ★ P2 货柜：byType 按敌舰模板 key（权威）+ kind 汇总（折叠段为浮点期望）
      // ★ 2026-12-01 击坠声望：本 tick 的击坠按 band（= 舰级）折成声望分。
      //   走 acc.kills 而不是逐只记账，是因为 acc.kills 已经被三条路径（焦点真仿真 / 逐波闭式 /
      //   整轮折叠）统一维护好了 —— 取它就不用再往 fireSegments 里塞第二套计数器，
      //   在线与离线的口径也就天然一致（折叠段是浮点期望，与 1 代「期望记账」同源）。
      repPoints: (function () {
        const P0x = _Pirates();
        if (!P0x || !P0x.repPerKill) return 0;
        const n = (acc.kills.normal || 0) + (acc.kills.elite || 0) + (acc.kills.boss || 0);
        return n * P0x.repPerKill(band);
      })(),
      faction: P0.faction,
      blueprintDrops: bpDrops,   // ★ 2026-12-01 静默集群图纸（settle 写入 ownedBlueprints）
      chipDrop: chipDropOf(state, nodeId, acc.kills, dm ? dm.drop : 1, combatRareMult),   // 潜能芯片掉率受稀有掉落加成（按期望 O(1)）
      enemiesLeft: enemiesAliveCount(ensF.list),
    };
  }

  // 编队血条快照（UI 用）。第二参两种形态：
  //   · 逐敌数组 state.combatEnemies[nodeId]  → P1a 默认，**真实每只三防**（谁死了就是谁死了）
  //   · 数字 progress(0~1)                    → 旧口径，按总血线性摊算（保留给探针/对照）
  // 纯读、零副作用、O(艘数)；只在 UI 需要绘制时调用，不进结算热路径。
  function fleetSnapshot(fleet, progressOrEnemies, mode) {
    if (!fleet || !fleet.ships) return null;

    if (Array.isArray(progressOrEnemies)) {
      const arr = progressOrEnemies;
      let remainTotal = 0, cleared = 0;
      const ships = fleet.ships.map(function (s, i) {
        const e = arr[i];
        const hp = (e && e.hp)
          ? { shield: Math.max(0, e.hp[0] || 0), armor: Math.max(0, e.hp[1] || 0), structure: Math.max(0, e.hp[2] || 0) }
          : { shield: s.maxHp.shield, armor: s.maxHp.armor, structure: s.maxHp.structure };
        const remain = hp.shield + hp.armor + hp.structure;
        remainTotal += remain;
        const dead = remain <= 0;
        if (dead) cleared++;
        return {
          id: s.id, type: s.type, modelId: s.modelId, name: s.name, kind: s.kind, kindCn: s.kindCn,
          maxHp: s.maxHp, total: s.total, hp: hp, remaining: remain, cleared: dead,
        };
      });
      // ★ P1b：高亮框必须指向「按索敌模式真正在打的那只」，否则面板与结算两套目标
      const targetIdx = pickTarget(arr, mode, fleet.ships);
      const p = fleet.totalHp > 0 ? Math.max(0, Math.min(1, 1 - remainTotal / fleet.totalHp)) : 1;
      return {
        title: fleet.title, factionName: fleet.factionName, band: fleet.band,
        totalHp: fleet.totalHp, dps: fleet.dps, ships: ships,
        targetIdx: targetIdx, cleared: cleared, progress: p,
      };
    }

    const p = Math.max(0, Math.min(1, progressOrEnemies || 0));
    let done = fleet.totalHp * p;
    let targetIdx = -1;
    const ships = fleet.ships.map(function (s, i) {
      const take = Math.min(s.total, done);
      done -= take;
      const remain = s.total - take;
      if (targetIdx < 0 && remain > 0) targetIdx = i;
      return {
        id: s.id, type: s.type, modelId: s.modelId, name: s.name, kind: s.kind, kindCn: s.kindCn,
        maxHp: s.maxHp, total: s.total,
        hp: drainHp(s.maxHp, remain),
        cleared: remain <= 0,
      };
    });
    let cleared = 0;
    for (const s of ships) if (s.cleared) cleared++;
    return { title: fleet.title, factionName: fleet.factionName, band: fleet.band, totalHp: fleet.totalHp, dps: fleet.dps, ships: ships, targetIdx: targetIdx, cleared: cleared, progress: p };
  }

  return {
    squadCapacity,
    // ★ 12-04：星币/战术材料已改逐杀口径，导出这两个纯函数供预览与探针复用（不导出自创基数常量）
    creditDropOf, tacticDropOf,
    TACTIC_NORMAL_CHANCE, TACTIC_ELITE_AVG, TACTIC_BOSS_AVG,
    // ★ 2026-12-01 功勋口径（1 代）：逐杀比例 + 整轮肃清；无「每波每成员」这一项
    KILL_LP_ELITE_RATIO, KILL_LP_BOSS_RATIO, KILL_LP_ELITE_FLOOR, KILL_LP_BOSS_FLOOR, killLpOf,
    // 1 代原式常量（不是标定值）
    COUNTER_MULT, HIT_EXP, DMG_VAR_MIN, DMG_VAR_SPAN,
    // 安全阀
    DMG_RED_CAP, ROUND_SEC, SIM_MAX_ROUNDS, SIM_MAX_SEC, SEG_GUARD,
    AMMO_TYPES, AMMO_OF, AMMO_CN, COUNTER_OF, LAYER_ORDER,
    SKILL_OF_WEAPON, weaponSkillOf,
    hitCoeff, counterMult, layerAt, layerDps, fullWaveSec,
    // ★ 2026-11-30 舰体固有特性（capitalTrait）
    CAPITAL_TRAIT_IDS, squadCapitalTraits, traitStrength,
    deflectionFactor, reactiveArmorRepairRate, structureOverdriveMult, playerStructureRatio,
    // ★ 12-06 逐单位承伤账本（1 代编队口径）—— 探针直接对账用
    evolveLayers, squadLedgerNew, squadTick, squadCap, squadPost, squadDropUnit, squadRefresh, squadStructureRatio,
    prepareNode, advance, advanceCore, fleetSnapshot, fireSegments, simulateVolley, drainHp, fittedFuelCost, fittedArchFuelCost, scanFit,
    encryptedDataDropOf,
    // ★ 12-12 回填的两条 1 代通道（导出以便探针逐通道验掉率与 band 门禁）
    licenseDropOf, morphAlloyDropOf, cosmicCoreDropOf, queueCoreDropOf,
    sanshaBlueprintDrops,   // ★ 12-04 导出以便探针逐通道验证精英掉率倍率
    // ★ 12-15 导出：击杀账本唯一写入口（死亡空间折叠/逐波也走 mergeKill/mergeKills）
    mergeKill, mergeKills,
    combatDropPreview,   // ★ 2026-12-04 掉落预览（只读纯函数，照 1 代 getCombatDropPreview）
    // ★ 2026-11-27 P0 波次系统
    MIN_WAVE_SEC, MAX_WAVE, WAVE_GUARD, ensureWavePlan, advanceWavePointer, planForWave, waveSecFrom, remainingWaveSec, expectedRound, effIncomingOf,
    // ★ 2026-11-27 P1a 逐敌实例（D1 = 路线 B）
    KIND_CODE, enemiesFromFleet, ensureEnemies, enemyAlive, enemiesAliveCount, enemiesRemainTotal,
    drainEnemies, volleyEnemies, applyDamage, enemiesRemainSec,
    // ★ 2026-11-27 P1b 索敌模式 + boss 特殊机制
    TARGET_MODES, normalizeTargetMode, targetModeName, targetModeOf,
    targetModeUnlockedFor, targetUnlockedFor, setTargetMode,
    FORMATION_MODES, formationModeOf, formationStatsOf, formationStatsAt, formationUnlockedModes, setFormationMode, pickTarget,
    // ★ 2026-11-27 P1c 敌方火力变量化
    enemyShotProfile, aliveFire, waveOutcomeOfFleet,
    fleetAuraMult, fleetRepairSuppr, fleetHasHealer,
    maxCapacitorLevel, enemiesFromFleet,   // ★ 死亡空间 A3 折叠：燃料闸门 + 逐敌重建
  };
});
