// ================================================================
// 深空星疆 —— Engine.State：初始状态 schema（§9 状态模型）
// 单一真相源。无 DOM 依赖（Node 探针可 require）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.State = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.State = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ⚠️ 2026-11-01 删除 createDefaultSquad / state.squad / base.squadTier。
  //    原因：squad 与 member.assignment 是两套重复的「谁在打」状态，容量门禁挂在 squad 上
  //    却管不住 assign 直派的人（实测容量 1 能派出 6 人，6 倍收益）。
  //    现在唯一权威 = member.assignment，编制上限由 Engine.Tech.squadCapacity 提供（科技解锁）。

  // 新档开局配发（用户 2026-12-07 定稿）：3 名成员 + 2 艘「启程级」。
  //   · makeMember 默认 pendingHull=true（全员待配船，**招人也不送船**）；
  //   · defaultState 只给前 START_HULLS 人发舰并清标记，其余保持待配船。
  const START_MEMBERS = 3;
  const START_HULLS = 2;
  const START_HULL_SHIP = "rookie_corvette";   // 启程级

  function defaultState(now, Data) {
    const rng = (window.NSK.Core.makeRng)((Math.random() * 4294967296) >>> 0);
    const map = Data.StarMap.generateStarMap(rng);   // 固定 207 节点全量星图
    // 挂海盗据点（战斗节点）：**每个星系 1 个**（采矿/采气/考古/海盗四类作业点齐全），见 data/raids.js
    if (Data.Raids && Data.Raids.attach) Data.Raids.attach(map);
    // 2026-12-04：把这张刚生成的图直接收作「存档瘦身」的基线，
    //   省掉首次存盘时再做一次 207 节点重算（实测 ~100ms，手机上更久）。
    try {
      const Slim = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core.StarMapSlim : null;
      if (Slim && Slim.adoptBaseline) Slim.adoptBaseline(map);
    } catch (e) { /* 瘦身模块缺失不影响开局 */ }

    // 起始 3 名成员（用户 2026-12-07 定：开局只给 3 人；名册上限仍为 20，见 §13/§14）
    //   · 前 3 名同时是工资系统的免费名额（Engine.Wage.FREE_SLOTS=3）⇒ 开局零工资负担；
    //   · 全员固定「启程级」rookie_corvette（不掷 星矛 分支），舰队实体只发 2 艘，第 3 人待配船。
    const members = [];
    const usedNames = [];  // 起始 3 人也走名册去重（同名同姓在同一个军团里太假）
    for (let i = 0; i < START_MEMBERS; i++) {
      members.push(makeMember(Data, rng, "node_0", usedNames, null, START_HULL_SHIP));
    }

    // 势力任务板（每势力 1 个初始任务）
    //   2026-12-01：relation(0~100) → rep（该势力独立声望，八档见 data/reputation.js）；
    //   lastMissionAt 是「补单计时器」，每 30 分钟补 1 单、最多囤到板容量（科技「委托席位」）。
    //   静默集群 questGiver:false —— 不发任务、不上任务板、不记声望（纯野怪）。
    const factions = Data.Factions.FACTIONS.map(f => ({
      id: f.id,
      rep: 0,             // 势力声望：只做门槛（八档），**不可花费**；付账走全局 state.res.lp（功勋）
      lastMissionAt: 0,
      quests: f.questGiver === false ? [] : [Data.Factions.generateQuest(rng, f, 1, 1)],
    }));
    const baseIdentity = Data.Ships.createInitialBase();

    // 注意：这里先建对象再返回，因为「蓝图授予」需要拿到半成品 state 引用（1 代 ownedBlueprints）
    const st = {
      version: 8,
      createdAt: now,
      lastSeen: now,
      rngSeed: (Math.random() * 4294967296) >>> 0,
      archCounter: 0,        // 考古结算确定性计数器（每次遗址周期 +1，存档持久化）
      // 伴生矿/气 rig（1 代 miningRichChance/gasRichChance）：全局掷骰计数器（存档，确定性种子）
      //   在线逐周期掷骰时 +1；离线走期望不掷骰 → 计数器不动（与 1 代逐周期骰序列口径一致）。
      richCounter: 0,
      legionName: "深空星疆军团",
      legion: { formed: false },   // ④ 泰坦子系统门禁：需成立军团（军团系统设置 formed=true）
      res: Data.Resources.startingResources(),
      implants: {},   // 植入体（2026-11-29，1 代 state.implants）：{ [id]: true }，拥有即永久生效
      equipment: {},            // 已制造的舰船装备库存：equipId -> 数量（§14 舰船装配，总装船坞制造）
      // 装备实例层（2026-11-28）：成员 fitted 存实例 uid，实例本体在这里。
      // 独立于 equipment 计数库存——后者被 UI Object.entries 遍历，塞实例键会产生幽灵条目。
      equipInstances: {},       // uid(eq_<N>) -> { itemId, affixes:[] }
      nextEquipUid: 1,          // 实例 uid 分配器（确定性递增）
      // 弹药实例栈（2026-11-28）：1 代 state.ammo[] 原式。res.ammo_* 退为缓存镜像。
      // 新档直接建三型 T1 栈（各 300，同 resources.js 起始镜像），不依赖 normalize；
      // 旧档 migrateFromRes 从 res 三计数补栈（store.js normalize 幂等迁移）。
      ammo: [
        { id: "am1", type: "laser",   tier: "T1", name: "激光晶体弹药", props: { dmgMult: 1, hitMult: 1 }, qty: 300, loaded: true },
        { id: "am2", type: "missile", tier: "T1", name: "导弹",         props: { dmgMult: 1, hitMult: 1 }, qty: 300, loaded: true },
        { id: "am3", type: "cannon",  tier: "T1", name: "炮台弹药",     props: { dmgMult: 1, hitMult: 1 }, qty: 300, loaded: true }
      ],
      ammoSeq: 3,               // 实例 id 分配器（am<N>），已用 am1~am3
      ammoBootstrapped: true,   // 新档已建栈，旧档迁移标志
      ammoPrefs: {},            // memberId -> bool（每船「优先高级弹药」，默认 true=照搬1代）
      base: Object.assign(baseIdentity, {
        nodeId: map.startId,
        fuel: 100,
        bodyLevel: 0,          // 0=空间站(Lv1 本体)，见 ships.BODY_LEVELS
        // 2026-11-25 舱段建造改为走总装队列：moduleQueue 与部件/造船/强化共享 manufacture 槽位。
        industry: { smeltQueue: [], manufactureQueue: [], inventQueue: [], buildQueue: [], boosterQueue: [], equipQueue: [], moduleQueue: [], enhanceQueue: [] },
      }),
      starMap: map,
      starMapDone: false,          // ④ 泰坦子系统门禁：需完成星图主线（星图进度系统设置 true）
      members: members,
      // 科技树研究（单线队列）：levels 已完成节点 / active 正在研究的 {id,startedAt,endsAt}
      // prog：取消研究后保留的半截进度（0~1），研究完成即清除
      // schemaVersion：科技数据格式版本；旧档由 Tech.ensure 按版本逐步迁移。
      tech: { levels: {}, prog: {}, active: null, schemaVersion: 3 },
      // 发明系统状态（2026-11-29）：1 代 state.invention.rigEnhance 原式（invention.js:594-600）。
      // 目前只有改装件强化用到 attempts / success / pending；将来接潜能芯片解码、
      // 蓝图效率研究时同在此对象下扩字段，不要再另开顶层键。
      invention: {
        rigEnhance: { attempts: 0, success: 0, pending: null },
      },
      combatWaveHp: {},         // 剿匪进度：nodeId → 已打进当前编队的伤害（见 combat.js advance）
      // ★ 2026-11-27 P0 波次系统（1 代 maxWave=20：一轮 19 普通波 + 第 20 波 boss，打穿后 wave=1 重开，永不停）
      combatWave: {},           // nodeId → 1..20（当前第几波，循环值）
      combatWavePlan: {},       // nodeId → { compId }（当前波的编队 id，波开始时抽一次，绝不每 tick 重抽）
      combatClears: {},         // nodeId → 已肃清轮数（对应 1 代 zoneClears，无限累加）
      // ★ 2026-11-27 P1a 逐敌实例（D1 = 路线 B）：nodeId → [{k:"n"|"e"|"b", hp:[盾,甲,构]}]
      //   · 这是战斗敌方的唯一真相；旧 combatWaveHp（聚合累计伤害）已退役，仅在迁移时读取一次
      combatEnemies: {},
      // 索敌模式：nodeId → "elite"|"boss"|"highest_damage"|"lowest_hp"|"highest_hp"
      //   · 顺序索敌（内部 id="formation"）是默认值，不写进存档；科技等级不足时暂时回落默认值
      combatTargeting: {},
      // 战斗阵型：nodeId → "assault"|"bastion"|"volley"；默认标准阵型不落盘。
      combatFormations: {},
      // ★ 2026-11-27 打捞臂：主动打捞开关（1 代 settings.salvageArmActive 的本作映射）
      //   关 = 仅被动（打捞效率放大货柜掉率）；开 = 每击杀耗同位素换舰船组件（见 engine/salvage.js）
      salvage: { active: false },
      // ★ 2026-11-30 研究协议（1 代 research.js:310-357 / research-state.js protocolJobs）：
      //   · 三个开关都是「研究解锁 + 开关」双门槛，未解锁时引擎强制视为关（fail closed）。
      //   · intshipJob：一体化造船作业 { shipId, quantity, phase:"component"|"assembly",
      //     componentPlan:{componentId:qty}, producedShips, active }；本作 O(1) 队列模型下
      //     由 processAll 每 tick 推进一步，不用 1 代的事件总线。
      protocols: {
        intship: false, autoenh: false, autorepair: false,
        intshipJob: null,
        autoenhCfg: { memberId: null, maxAttempts: 0 },  // 0 = 跑到材料不足
      },
      // ★ 2026-11-27 考古复刻（S2）：探针/文物/凭证独立库存（不进 state.res、不进 Resources.ALL）
      //   probes: {probeId: qty} / artifacts: {artId: qty} / vouchers: {voucherId: 1}（唯一）
      //   protocols: {autoconv:bool}；probeSavingRemainder ∈ [0,1) 确定性节省累计器
      archaeology: {
        probes: {}, artifacts: {}, vouchers: {},
        protocols: { autoconv: false },
        probeSavingRemainder: 0,
        // 1 代考古干扰锁站：失败但舰船未毁时 now+干扰秒数×1000，期间禁止开工（1 代 core/tick.js:603）
        interferenceUntil: 0,
        selectedProbe: null,   // 手动指定探针 id；null / 非法 / 缺货时引擎自动回退最强可用探针
      },
      // ★ 2026-11-27 死亡空间（1 代 DED 16 副本）：nodeId → {siteId, ticket, wave, startedAt}
      //   · 独立有限副本（3~6 波打穿 final 出本），与普通 20 波引擎（combatWave）零交叉。
      //   · 逐敌状态写 combatEnemies["ds@"+nodeId]，与同节点据点隔离。
      dsRuns: {},
      dsClears: {},             // siteId → 全通次数
      dsTicketReserve: 1,       // 钥匙保留阈值（A3 自动续本不刷光）
      combatFocus: null,        // 当前被玩家注视的战场节点（焦点走逐轮真仿真，其余走闭式）
      // ★ 2026-11-27 P3 战斗统计（1 代 core/statistics.js:214-253 的本作子集）
      //   maxWave 历史最高波数 / waves 累计打穿波数 / rounds 累计肃清轮数（Σ combatClears）
      //   bossKills·eliteKills 累计击坠 / defeats 战败次数（wiped）
      stats: {
        combat: { maxWave: 0, waves: 0, rounds: 0, bossKills: 0, eliteKills: 0, defeats: 0 },
        deathspace: { clears: 0, waves: 0, lastSite: null },
      },
      battles: {},              // 剿匪战报累计：nodeId → {waves,credits,rep,lastTs,waveSec,progress,squadDps,...}
      ships: [],               // {id, shipId, name, status:'idle'|'mission', nodeId}
      factions: factions,
      // 每日委托刷新额度（2026-12-02）：全局共享 3 次/天，UTC+8 零点按 date 自动归零。
      questRefresh: { date: "", used: 0 },
      reports: [
        { ts: now, title: "序章 · 拓荒启航", lines: [
          "边疆拓荒协议已激活，唯一舰基核心「" + baseIdentity.coreId + "」上线运行。",
          "成员名册已就绪（起始 3 人 · 名册上限 20）；演训舱完成部署，可驻舱按时间训练技能。",
          "舰队已配属 2 艘「启程级」；第 3 名成员暂无舰船 —— 在总装船坞造出启程级后到「舰队」页交付。",
          "可派遣成员采矿 / 勘探，或在行星部署采集装置持续产出（回星系回收）；母舰精炼与总装已可运转。",
          "升级舰基核心可解锁更大电网、更多工业槽与更高级舰种。",
        ] },
      ],             // [{ts, title, lines:[str]}] 最多 30
      logistics: { compensation: 0 },  // 物流补偿百分比，由 logistics 岗累积，软顶见 Logistics.COMP_CAP
      sites: {},                       // 行星采集设施（EVE 式收菜）：bodyId → {nodeId, level, buffer}，见 engine/sites.js
      mastery: { points: 0, earned: 0, spent: 0, nodes: {} }, // 精通点与全局强化（见 engine/mastery.js）
      pendingEvents: [],               // 待决事件（含 options / chain）→ 玩家在「日报」页决策
      scheduledEvents: [],             // 预约事件：[{uid,eventId,memberId,dueAt}]，到点转 pendingEvents（废弃海盗补给站-2）
      debuffs: [],                     // 临时减益：[{kind,memberId,mult,until}]，惰性判活，见 settle.debuffMultOf
      counters: { builtShips: 2, doneJobs: 0, recruited: 3, delivered: 0 },
      // 蓝图所有权（1 代同义，见 data/equipment.js bpKey）："equipment:<id>" 为装备，
      // 裸 shipId 为舰船。一次性解锁，解锁后该装备可无限制造。
      ownedBlueprints: [],
    };

    // 势力商店（2026-11-28 上线）：BP_GRANT_ALL 已关，全量授予是 no-op（调用点保留）。
    // 随后走一次性回落：新档 ownedBlueprints 本就是空，等价于「发初始免费集 + 打 shopMigrated」。
    if (Data.Equipment && Data.Equipment.grantAllBlueprints) Data.Equipment.grantAllBlueprints(st);
    const FS = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.FactionShop : null;
    if (FS && FS.migrate) FS.migrate(st);
    else {
      st.ownedBlueprints = (Data.Equipment && Data.Equipment.FREE_BLUEPRINT_KEYS)
        ? Data.Equipment.FREE_BLUEPRINT_KEYS.slice() : [];
      st.shopMigrated = true;
    }
    // 舱段「势力进化」旧档清账（2026-12-12 起该机制改为 2 级舱段制造件，ensure 只做作废）
    const ME = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.ModuleEvolution : null;
    if (ME && ME.ensure) ME.ensure(st);

    // 舰队实体（2026-12-07 用户定稿）：开局只发 2 艘「启程级」，前 2 名成员各领一艘，
    //   第 3 人 pendingHull=true 待配船（Fleet.ensure 不再自动补，Dispatch 拒绝其出征）。
    //   走 Fleet.newShip 保证与 ensure 生成的船结构逐字段一致（id/name/status/enhancementLevel）。
    const FleetE = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.Fleet : null;
    const newHull = (mid) => (FleetE && FleetE.newShip)
      ? FleetE.newShip(st, START_HULL_SHIP, mid)
      : {
        id: "s_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e9).toString(36),
        shipId: START_HULL_SHIP, name: "启程级", status: "idle", nodeId: st.base.nodeId,
        memberId: mid, enhancementLevel: 0,
      };
    for (let i = 0; i < st.members.length; i++) {
      const m = st.members[i];
      if (i < START_HULLS) {
        const ship = newHull(m.id);
        st.ships.push(ship);
        m.shipUid = ship.id;
        m.pendingHull = false;   // 已领舰（makeMember 默认待配船，见其字段注释）
      }
    }

    return st;
  }

  // 技能 = 轻量化复用 1 代技能树（采集 / 战斗 / 工业 / 科研 / 后勤），共 12 项。
  // 2026-11-01 用户定案（见 深空星疆·技能体系_13项设计稿.md）：
  //   战斗攻击三系独立 → combatLaser / combatTurret / missile（原 command 已删，导弹不再借用指挥）；
  //   gas 承担气体采集（原 scanning 并入）、research 取代 invent（科研 = 科技研究 / 增强剂 / 蓝图）；
  //   capacitor 为 combat 系技能（对回 1 代：战斗涨经验、效果降战斗/考古燃料消耗）；piloting 为 combat 系技能（对回 1 代驾驶：战斗涨经验、每级 +1 闪避，并统管物流效率）。
  // ⚠️ drones（无人机）用户定「以后再说」，**不进本表** —— 有 key 但无人读就是死技能，本轮的
  //    全部目的就是消灭死技能（12 项每项都必须既「能涨」又「有用」，见 sim/skill_matrix.mjs）。
  const SKILL_KEYS = ["mining", "gas", "archaeology", "combatLaser", "combatTurret", "missile", "defense", "refine", "manufacture", "research", "capacitor", "piloting"];
  function freshSkills() {
    return { mining: 0, gas: 0, archaeology: 0, combatLaser: 0, combatTurret: 0, missile: 0, defense: 0, refine: 0, manufacture: 0, research: 0, capacitor: 0, piloting: 0 };
  }

  // 招募来源池：9 星域 + 3 势力 + 人才市场
  function originPool(Data) {
    const regions = (Data.StarMap.REGION_DEFS || []).map(r => r.name);
    const factions = (Data.Factions.FACTIONS || []).map(f => f.name);
    return regions.concat(factions).concat(["人才市场"]);
  }

  // RimWorld 式 passion 分配：Major 1~2 / Minor 2~3 / 其余 None（经验倍率 0.35/1.0/1.5）
  function rollPassion(rng) {
    const keys = SKILL_KEYS.slice();
    for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = keys[i]; keys[i] = keys[j]; keys[j] = t; }
    const nMajor = 1 + Math.floor(rng() * 2);  // 1~2
    const nMinor = 2 + Math.floor(rng() * 2);  // 2~3
    const p = {};
    keys.forEach((k, i) => { p[k] = i < nMajor ? "major" : i < nMajor + nMinor ? "minor" : "none"; });
    return p;
  }

  // 初始经验种子：让成员一出场就有可见等级差异（major 高 / minor 中 / none 低）
  function seedSkills(rng, passion) {
    const sk = freshSkills();
    for (const k of SKILL_KEYS) {
      const pf = passion[k];
      const base = pf === "major" ? 250 + rng() * 550 : pf === "minor" ? 80 + rng() * 220 : rng() * 40;
      sk[k] = Math.round(base);
    }
    return sk;
  }

  // ============================================================
  // 招募技能钳制（2026-10-27 周六，F 决策：生成后 clamp，保 major 专精）
  //   · 单项等级 ≤ 10，十项等级总和 ≤ 30 —— 防止新候选一出场就碾压老成员；
  //   · 削减顺序：none → minor → major（同优先级取当前等级最高者），
  //     即优先砍「无关技能」，尽量保住 major 的专精手感；
  //   · 等级曲线与 Engine.Settle.levelOf 同一闭式（此处本地实现，避免 state ↔ settle 依赖）。
  // ============================================================
  const SKILL_LEVEL_CAP = 10;
  const SKILL_LEVEL_SUM_CAP = 30;
  const SKILL_MIN_LEVEL = 1;

  // 与 Settle.levelOf 一致：levelOf(xp) = 1 + floor(log(x/1000 + 1)/log(1.1))
  function skillLevel(xp) {
    const x = Number(xp) || 0;
    if (x <= 0) return 1;
    return 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }
  // 达到某等级所需的最低 xp（累计），用于把等级写回经验累加器
  function xpAtLevel(lv) {
    if (lv <= 1) return 0;
    return Math.ceil(1000 * (Math.pow(1.1, lv - 1) - 1));
  }
  function clampSkills(skills, passion) {
    if (!skills) return skills;
    const lv = {};
    for (const k of SKILL_KEYS) lv[k] = skillLevel(skills[k]);
    // 1) 单项封顶
    for (const k of SKILL_KEYS) if (lv[k] > SKILL_LEVEL_CAP) lv[k] = SKILL_LEVEL_CAP;
    // 2) 总和封顶（逐级削减，保 major）
    const rank = k => (passion && passion[k] === "major") ? 2 : (passion && passion[k] === "minor") ? 1 : 0;
    let guard = 0;
    const sum = () => SKILL_KEYS.reduce((a, k) => a + lv[k], 0);
    while (sum() > SKILL_LEVEL_SUM_CAP && guard++ < 500) {
      let pick = null;
      for (const k of SKILL_KEYS) {
        if (lv[k] <= SKILL_MIN_LEVEL) continue;
        if (!pick) { pick = k; continue; }
        if (rank(k) < rank(pick) || (rank(k) === rank(pick) && lv[k] > lv[pick])) pick = k;
      }
      if (!pick) break; // 全在最低等级仍超（理论不可能：10×1=10 ≤ 30）
      lv[pick] -= 1;
    }
    for (const k of SKILL_KEYS) skills[k] = xpAtLevel(lv[k]);
    return skills;
  }

  // ============================================================
  // 经历词条系统（RimWorld 式 出身/经历 双槽，2026-10-15 落地）
  // 出身 childhood：纯人设文案 + 可选 forcePassion（强制某技能专精，RimWorld 童年背景手感）。
  // 经历 adulthood：带一个「词条 trait」，trait.effects = 类型化 O(1) 修正（乘子/加值），
  //   结算热路径只乘预聚合成 member.mods，绝不遍历词条 → 不踩 §14.5 红线。
  // effects schema（穷举，便于 §14.6 守卫静态校验）：
  //   xpMult:{skillKey:mult}        某技能经验 ×mult（"all" 展开到 10 技能）
  //   yieldMult:{activity:mult}      某工作产出 ×mult（mine/combat/...）
  //   creditMult:{activity:mult}     某活动星币 ×mult
  //   learnMult:number               全局学习速度 ×mult（叠到 passion 上）
  //   startXp:{skillKey:amount}       一次性初始经验加值（生成时撒入，不进 mods）
  // ============================================================
  const EMPTY_MODS = { xpMult: {}, yieldMult: {}, creditMult: {}, learnMult: 1 };

  // 出身（childhood）绑定势力亲和（用户 2026-10-15 要求）：特定出身绑特定势力，也有不绑的。
  // factionAffinity = 势力 id（angel/blood/sansha）或 null（无亲和）。
  // affinity = 该势力任务的加成（预聚合，O(1)）：
  //   repMult/creditMult → 缴纳该势力任务时声望/收入倍率；urgentSuccess → 该势力突发任务成功率加值。
  const A_NEUTRAL = { repMult: 1, creditMult: 1, urgentSuccess: 0 };
  const A_BONDED = { repMult: 1.15, creditMult: 1.15, urgentSuccess: 0.2 };
  const BACKSTORY_DEFS = [
    { id: "orphan_void", title: "虚空孤儿", desc: "在废弃空间站长大，靠 scavenge 维生。", forcePassion: "gas", factionAffinity: "sansha", affinity: A_BONDED },
    { id: "fleet_brat", title: "舰队子弟", desc: "将门之后，从小泡在舰桥。", forcePassion: "missile", factionAffinity: "blood", affinity: A_BONDED },
    { id: "belt_nomad", title: "小行星带游牧", desc: "逐矿而居的流浪采矿家族。", forcePassion: "mining", factionAffinity: "angel", affinity: A_BONDED },
    { id: "station_rat", title: "空间站鼠辈", desc: "在船坞缝隙里偷学了一手装配。", forcePassion: "manufacture", factionAffinity: "sansha", affinity: A_BONDED },
    { id: "relic_kid", title: "遗迹猎人之后", desc: "父辈以倒卖先驱遗物为生。", forcePassion: "archaeology", factionAffinity: "angel", affinity: A_BONDED },
    { id: "corp_heir", title: "财团继承人", desc: "被家族放逐的旁支，识得市道。", forcePassion: "research", factionAffinity: null, affinity: A_NEUTRAL },
    { id: "defector", title: "叛逃者", desc: "从某势力舰队叛出，懂自保。", forcePassion: "defense", factionAffinity: "blood", affinity: A_BONDED },
    { id: "signal_orphan", title: "信号弃儿", desc: "在干扰带里长大的监听天才。", forcePassion: "gas", factionAffinity: null, affinity: A_NEUTRAL },
    // —— 2026-10-22 补 7 个出身：覆盖余下技能(refine/combatLaser/combatTurret) + 新建 6 家中型势力亲和 ——
    { id: "smelter_apprentice", title: "冶炼学徒", desc: "在矿冶殖民星的炉火边长大，闻得懂合金味。", forcePassion: "refine", factionAffinity: "mining_guild", affinity: A_BONDED },
    { id: "salvage_waif", title: "拾荒遗孤", desc: "在残骸带长大的拆解童子，什么破烂都能拼回原型。", forcePassion: "manufacture", factionAffinity: "salvage_union", affinity: A_BONDED },
    { id: "gas_drifter", title: "气井游商", desc: "跟着气态巨行星的勘探船跑单帮，识得湍流里的门道。", forcePassion: "gas", factionAffinity: "lone_star", affinity: A_BONDED },
    { id: "abyss_acolyte", title: "深空研习生", desc: "研究院附属学校的优等生，泡在先驱造物数据库里。", forcePassion: "archaeology", factionAffinity: "abyssal_inst", affinity: A_BONDED },
    { id: "bounty_foundling", title: "赏金猎徒", desc: "在悬赏船上长大的孩子，炮塔比摇篮还熟。", forcePassion: "combatTurret", factionAffinity: "bounty_league", affinity: A_BONDED },
    { id: "settler_scion", title: "拓殖农裔", desc: "边境拓殖星的第二代，从小跟着开矿拓荒。", forcePassion: "mining", factionAffinity: "settlers", affinity: A_BONDED },
    { id: "turret_child", title: "激光炮手之子", desc: "舰队炮战学校的子弟，激光校准刻进肌肉记忆。", forcePassion: "combatLaser", factionAffinity: "blood", affinity: A_BONDED },
  ];

  const TRAIT_DEFS = [
    { id: "vet_gunner", title: "退役舰队炮手", desc: "曾在巡逻线打满服役期，炮台手感极佳。", trait: { id: "vet_gunner", name: "炮台专精", desc: "炮台经验 ×1.3", effects: { xpMult: { combatTurret: 1.3 } } } },
    { id: "vein_guide", title: "矿脉向导", desc: "能凭岩层纹路预判富集矿囊。", trait: { id: "vein_guide", name: "矿脉直觉", desc: "采矿产出 ×1.15", effects: { yieldMult: { mine: 1.15 } } } },
    { id: "fast_learner", title: "速学者", desc: "记性奇好，干啥都上手快。", trait: { id: "fast_learner", name: "速学", desc: "全局学习 ×1.25", effects: { learnMult: 1.25 } } },
    { id: "ghost_signals", title: "幽灵信号员", desc: "擅长从噪声里抠出异常信号。", trait: { id: "ghost_signals", name: "信号敏感", desc: "扫描经验 ×1.3", effects: { xpMult: { scanning: 1.3 } } } },
    { id: "relic_fanatic", title: "残骸考古迷", desc: "对先驱造物有病态执着。", trait: { id: "relic_fanatic", name: "考古底子", desc: "考古初始经验 +200", effects: { startXp: { archaeology: 200 } } } },
    { id: "iron_wall", title: "铁壁护卫", desc: "几次死里逃生，深知怎么扛。", trait: { id: "iron_wall", name: "铁壁", desc: "防御经验 ×1.3", effects: { xpMult: { defense: 1.3 } } } },
    { id: "black_broker", title: "黑市掮客", desc: "战场缴获总能卖出好价。", trait: { id: "black_broker", name: "销赃能手", desc: "战斗星币 ×1.2", effects: { creditMult: { combat: 1.2 } } } },
    { id: "war_surgeon", title: "战地医师", desc: "在交火中学会保人保己。", trait: { id: "war_surgeon", name: "战术素养", desc: "指挥经验 ×1.2 · 战斗星币 ×1.1", effects: { xpMult: { command: 1.2 }, creditMult: { combat: 1.1 } } } },
    { id: "deep_diver", title: "深空潜行者", desc: "长的航时里专啃遗迹。", trait: { id: "deep_diver", name: "遗迹嗅觉", desc: "考古经验 ×1.3", effects: { xpMult: { archaeology: 1.3 } } } },
    { id: "forge_master", title: "冶炼宗师", desc: "摸过半条船的炉子。", trait: { id: "forge_master", name: "冶炼宗师", desc: "冶炼经验 ×1.3", effects: { xpMult: { refine: 1.3 } } } },
    { id: "assembly_ace", title: "装配能手", desc: "闭眼能装出整船部件。", trait: { id: "assembly_ace", name: "装配能手", desc: "制造经验 ×1.3", effects: { xpMult: { manufacture: 1.3 } } } },
    { id: "inventor_wind", title: "发明奇才", desc: "拆解样机常有顿悟。", trait: { id: "inventor_wind", name: "发明奇才", desc: "发明经验 ×1.3", effects: { xpMult: { invent: 1.3 } } } },
    // —— 2026-10-23 增补：义体改造词条（用户要求「加进词条 + 生图需求」）——
    { id: "aug_eye", title: "义眼", desc: "视觉增强义体，机械光学替代原生眼球。", tbd: true, trait: { id: "aug_eye", name: "义眼", desc: "义体·视觉增强（效果待定）", effects: {} } },
    { id: "aug_limb", title: "义肢", desc: "动力/外骨骼义体，替代原生肢体。", tbd: true, trait: { id: "aug_limb", name: "义肢", desc: "义体·肢体增强（效果待定）", effects: {} } },
    // —— 2026-10-23 增补：环世界（RimWorld）可借鉴词条，仅录入中文名，具体效果待定 ——
    { id: "rw_tough", title: "硬骨头", desc: "RimWorld Tough：减伤方向（效果待定）。", tbd: true, trait: { id: "rw_tough", name: "硬骨头", desc: "减伤向（待定）", effects: {} } },
    { id: "rw_industrious", title: "勤务标兵", desc: "RimWorld Industrious：工作速度 +（效果待定）。", tbd: true, trait: { id: "rw_industrious", name: "勤务标兵", desc: "工作速度 +（待定）", effects: {} } },
    { id: "rw_hardworker", title: "勤恳", desc: "RimWorld Hard Worker：工作速度 +（效果待定）。", tbd: true, trait: { id: "rw_hardworker", name: "勤恳", desc: "工作速度 +（待定）", effects: {} } },
    { id: "rw_jogger", title: "疾行", desc: "RimWorld Jogger：移动速度 +（效果待定）。", tbd: true, trait: { id: "rw_jogger", name: "疾行", desc: "移动速度 +（待定）", effects: {} } },
    { id: "rw_fastwalker", title: "快步", desc: "RimWorld Fast Walker：移动速度 +（效果待定）。", tbd: true, trait: { id: "rw_fastwalker", name: "快步", desc: "移动速度 +（待定）", effects: {} } },
    { id: "rw_carefulshooter", title: "稳枪手", desc: "RimWorld Careful Shooter：精度↑射速↓（效果待定）。", tbd: true, trait: { id: "rw_carefulshooter", name: "稳枪手", desc: "精度↑射速↓（待定）", effects: {} } },
    { id: "rw_triggerhappy", title: "连射狂", desc: "RimWorld Trigger-happy：射速↑精度↓（效果待定）。", tbd: true, trait: { id: "rw_triggerhappy", name: "连射狂", desc: "射速↑精度↓（待定）", effects: {} } },
    { id: "rw_sanguine", title: "乐天派", desc: "RimWorld Sanguine：心情 +（效果待定）。", tbd: true, trait: { id: "rw_sanguine", name: "乐天派", desc: "心情 +（待定）", effects: {} } },
    { id: "rw_optimist", title: "乐观", desc: "RimWorld Optimist：心情 +（效果待定）。", tbd: true, trait: { id: "rw_optimist", name: "乐观", desc: "心情 +（待定）", effects: {} } },
    { id: "rw_pessimist", title: "悲观", desc: "RimWorld Pessimist：心情 −（效果待定）。", tbd: true, trait: { id: "rw_pessimist", name: "悲观", desc: "心情 −（待定）", effects: {} } },
    { id: "rw_depressive", title: "抑郁", desc: "RimWorld Depressive：心情 −（效果待定）。", tbd: true, trait: { id: "rw_depressive", name: "抑郁", desc: "心情 −（待定）", effects: {} } },
    { id: "rw_ironwilled", title: "铁意志", desc: "RimWorld Iron-willed：精神阈值 −（效果待定）。", tbd: true, trait: { id: "rw_ironwilled", name: "铁意志", desc: "精神阈值 −（待定）", effects: {} } },
    { id: "rw_steadfast", title: "坚毅", desc: "RimWorld Steadfast：精神阈值 −（效果待定）。", tbd: true, trait: { id: "rw_steadfast", name: "坚毅", desc: "精神阈值 −（待定）", effects: {} } },
    { id: "rw_kind", title: "亲和", desc: "RimWorld Kind：社交 +（效果待定）。", tbd: true, trait: { id: "rw_kind", name: "亲和", desc: "社交 +（待定）", effects: {} } },
    { id: "rw_abrasive", title: "刻薄", desc: "RimWorld Abrasive：社交 −（效果待定）。", tbd: true, trait: { id: "rw_abrasive", name: "刻薄", desc: "社交 −（待定）", effects: {} } },
    { id: "rw_beautiful", title: "俊美", desc: "RimWorld Beautiful：外貌/魅惑 +（效果待定）。", tbd: true, trait: { id: "rw_beautiful", name: "俊美", desc: "魅惑 +（待定）", effects: {} } },
    { id: "rw_bloodlust", title: "嗜血", desc: "RimWorld Bloodlust：杀戮无罚/战斗增益（效果待定）。", tbd: true, trait: { id: "rw_bloodlust", name: "嗜血", desc: "战斗增益（待定）", effects: {} } },
    { id: "rw_psychopath", title: "冷血", desc: "RimWorld Psychopath：无情绪成本（效果待定）。", tbd: true, trait: { id: "rw_psychopath", name: "冷血", desc: "无情绪成本（待定）", effects: {} } },
    { id: "rw_bodymodder", title: "躯体改造狂热者", desc: "RimWorld Body Modder：装义体 +buff（效果待定）。", tbd: true, trait: { id: "rw_bodymodder", name: "躯体改造狂热者", desc: "义体 +buff（待定）", effects: {} } },
    { id: "rw_bodypurist", title: "躯体纯粹主义者", desc: "RimWorld Body Purist：装义体 −buff（效果待定）。", tbd: true, trait: { id: "rw_bodypurist", name: "躯体纯粹主义者", desc: "义体 −buff（待定）", effects: {} } },
    { id: "rw_nimble", title: "灵巧", desc: "RimWorld Nimble：闪避/近战（效果待定）。", tbd: true, trait: { id: "rw_nimble", name: "灵巧", desc: "闪避/近战（待定）", effects: {} } },
  ];

  // 把 trait.effects 预聚合成 settle 热路径只读的 mods（O(1)，生成时算一次）
  function compileMods(trait) {
    const e = (trait && trait.effects) || {};
    const xp = {};
    if (e.xpMult) {
      for (const k in e.xpMult) {
        if (k === "all") { for (const s of SKILL_KEYS) xp[s] = (xp[s] || 1) * e.xpMult.all; }
        else xp[k] = (xp[k] || 1) * e.xpMult[k];
      }
    }
    return { xpMult: xp, yieldMult: Object.assign({}, e.yieldMult || {}), creditMult: Object.assign({}, e.creditMult || {}), learnMult: e.learnMult || 1 };
  }

  // 抽 出身(童年) + 经历(成年，带词条)；childhood 可能强制某技能 passion 为 major
  function rollBackstory(rng) {
    const childhood = BACKSTORY_DEFS[Math.floor(rng() * BACKSTORY_DEFS.length)];
    // 2026-10-23：tbd 词条（环世界候选 / 义体改造）效果未定前不参与随机；定效果后即可进入随机池
    const pool = TRAIT_DEFS.filter(t => !t.tbd);
    const adulthood = pool[Math.floor(rng() * pool.length)];
    return { childhood: childhood, adulthood: adulthood };
  }

  // usedNames（可选）：名册已有名字数组，用于同团去重（makeName 会就地追加本次结果）
  // state（可选，12-06 加）：只用于把「科研 HP / 植入体三围」乘区算进初始 hp 池。
  //   开局 defaultState 阶段 state 还不存在 → 传 null（那时也没有科研/植入体，口径等价）。
  // fixedShipId（可选，12-07 加）：强制指定舰种，跳过随机（新档统一「启程级」用）。
  //   招募仍走随机分支（不传此参），保持既有手感。
  function makeMember(Data, rng, nodeId, usedNames, state, fixedShipId) {
    // 先随机性别（用户 12-01 拍板）：名字池（Data.Names 的 *F）与立绘（v1/reveal=女，v2/v4=男）都据此挑选。
    const gender = rng() < 0.5 ? "female" : "male";
    const pid = Data.Names.PERSONALITIES[Math.floor(rng() * Data.Names.PERSONALITIES.length)].id;
    const pool = originPool(Data);
    const origin = pool[Math.floor(rng() * pool.length)];
    const passion = rollPassion(rng);
    // 抽经历（RimWorld 式 出身+经历 双槽）
      const bs = rollBackstory(rng);
      if (bs.childhood && bs.childhood.forcePassion) passion[bs.childhood.forcePassion] = "major";
      const affinity = (bs.childhood && bs.childhood.affinity) || { repMult: 1, creditMult: 1, urgentSuccess: 0 };
      const skills = seedSkills(rng, passion);
    // 词条一次性初始经验加值（startXp，生成时撒入，不进 mods）
    const te = bs.adulthood && bs.adulthood.trait && bs.adulthood.trait.effects;
    if (te && te.startXp) { for (const k in te.startXp) skills[k] = (skills[k] || 0) + te.startXp[k]; }
    // 招募钳制（F 决策，2026-10-27）：单项≤10 / 总和≤30，生成后 clamp 且保 major 专精
    clampSkills(skills, passion);
    const mods = compileMods(bs.adulthood ? bs.adulthood.trait : null);
    mods.goalXp = 1; // 人生目的全局经验乘区（O(1），由 Engine.Npc 按完成个数给档：1个×1.1 / 2个×1.2 / 3个×1.3）
    // 人生目的系统（设计草案 ⑤）：入职确定性抽 3 个目的
    const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
    const goals = Npc ? Npc.rollGoals(rng) : [];
    // 初始舰船：多数启程级，约 1/3 星矛级（绑定舰船 → hp 上限来自舰船）
    // 替换 7 抽象桩为具名舰后，默认落到 rookie_corvette(启程级)/raylight(雷光级 T1 驱逐)
    const shipId = fixedShipId || (rng() < 0.34 ? "raylight" : "rifter");
    // 上限含防御技能容量：招募期成员尚未落库，用临时对象喂 maxHpOf（skills 已过 clampSkills 钳制）
    const hp = Data.Ships.maxHpOf({ shipId: shipId, skills: skills }, state || null);
    const name = Data.Names.makeName(rng, {
      childhood: bs.childhood ? bs.childhood.id : null,  // 出身决定命名制度（中文/罗马/西/法/德/日/部落/无籍代号）
      used: usedNames,
      gender: gender,                                    // 按性别选名字池
    });
    return {
      id: "m_" + Date.now().toString(36) + "_" + Math.floor(rng() * 1e6).toString(36),
      name: name,
      gender: gender,                                   // "male" | "female"：名字/立绘/文案 [他/她] 同源
      personalityId: pid,
      origin: origin,                               // 招募来源（星域/势力/人才市场）
      skills: skills,                              // 经验累加器（升级通道）
      passion: passion,                            // RimWorld 式学习偏好（只加速成长）
      backstory: bs,                               // { childhood, adulthood } RimWorld 式双槽
      factionAffinity: (bs.childhood && bs.childhood.factionAffinity) || null, // 出身绑定势力（突发任务+成功率/缴纳+声望收入）
      affinity: affinity,                          // 预聚合势力任务加成（O(1)）
      trait: bs.adulthood ? bs.adulthood.trait : null, // 经历词条（机械修正）
      mods: mods,                                  // 预聚合修正（settle 热路径只读，O(1)）
      assignment: null,                            // {type, nodeId, startedAt} 见 dispatch
      status: "idle",                              // idle | dispatched | traveling | repairing
      shipId: shipId,                              // 绑定舰船（EVE-IDLE 解耦名）
      // 待配船（2026-12-07 用户定稿：**招人不送船**）：生成即无舰，true 为默认。
      //   · 新档：defaultState 给前 START_HULLS 人发船后清 false，其余保持 true；
      //   · 招募：候选/入职一律 true —— 玩家须在总装船坞造出舰船后到「舰队」页交付；
      //   · Fleet.ensure 尊重此标记（不自动补船），Dispatch 拒绝其出征类派遣（驻舱不受限）。
      pendingHull: true,
      shipUid: null,                               // 舰队实体船 id（Fleet.ensure/assign 维护）
      hp: { shield: hp.shield, armor: hp.armor, structure: hp.structure }, // 上限 = 舰船三防
      fitted: { high: [], mid: [], low: [], rig: [] }, // 舰船装配：各槽存实例 uid（eq_<N>），实例本体在 state.equipInstances
      // ⚠️ 舰船强化等级不在成员上（2026-12-02 起）：真源 = state.ships[i].enhancementLevel，
      //    成员在 Fleet.ensure 里拿到船之后才有「当前驾驶船的强化等级」。见 Data.Ships.enhLevelOf。
      destroyed: false,
      wage: 0,                                     // 星币/周期（占位；统一日薪见 Engine.Wage.WAGE_PER_MEMBER）
      salaryState: "paid",                         // paid | overdue（1 代同名字段；欠薪由 Engine.Wage 全团判定）
      merit: 0,                                    // 个人功勋（晋升/薪资档，映射待定）
      milestones: [],                              // 行为里程碑（称号/勋章 id 列表，见 Engine.Npc.MILESTONES）
      repUntil: 0,
      memoryTags: [],
      goals: goals,                                // 人生目的（设计草案 ⑤）：[{type,target,targetName,targetTier,reward,done}]
    };
  }

  // 招募一名新成员（名册 < 20）。cost 暂为 0（经济平衡待架构跑通后标定）
  function recruitMember(state, Data, rng) {
    if (state.members.length >= 20) return { ok: false, err: "名册已满（20）" };
    const m = makeMember(Data, rng, state.base.nodeId, state.members.map(x => x.name), state);
    state.members.push(m);
    state.counters.recruited = (state.counters.recruited || 0) + 1;
    return { ok: true, member: m };
  }

  // 解雇一名成员：必须同步清理三处对成员的引用，否则结算/战斗会悬空崩。
  // 1) assignment（若有派遣，先 recall 取消，避免悬挂任务）2) 战斗小队 members 里的 id 引用 3) members 数组本体。
  // destroyed（已阵亡）成员也允许解雇，用于清理名册。
  function fireMember(state, id) {
    if (!state || !state.members) return { ok: false, err: "state" };
    const idx = state.members.findIndex(m => m.id === id);
    if (idx < 0) return { ok: false, err: "not-found" };
    const m = state.members[idx];
    // 1) 取消派遣（Dispatch.recall 对 destroyed 也安全：仅置 assignment=null/status=idle）
    const Dispatch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Dispatch) || null;
    if (Dispatch && m.assignment) Dispatch.recall(state, id);
    // 2) 从名册移除
    state.members.splice(idx, 1);
    if (state.counters) state.counters.fired = (state.counters.fired || 0) + 1;
    return { ok: true, member: m };
  }

  return {
    defaultState, freshSkills, makeMember, recruitMember, fireMember, EMPTY_MODS, BACKSTORY_DEFS, TRAIT_DEFS,
    SKILL_KEYS, SKILL_LEVEL_CAP, SKILL_LEVEL_SUM_CAP, clampSkills, skillLevel, xpAtLevel,
  };
});
