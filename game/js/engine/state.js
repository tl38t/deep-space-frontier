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
    const usedLines = [];  // 台词池去重（2026-12-15）：同批/在役同谈吐不重复用句
    for (let i = 0; i < START_MEMBERS; i++) {
      members.push(makeMember(Data, rng, "node_0", usedNames, null, START_HULL_SHIP, usedLines));
    }

    // 势力任务板（每势力 1 个初始任务）
    //   2026-12-01：relation(0~100) → rep（该势力独立声望，八档见 data/reputation.js）；
    //   lastMissionAt 是势力共享补单时钟：每 30 分钟最多补 1 单、最多囤到板容量（科技「委托席位」）。
    //   静默集群 questGiver:false —— 不发任务、不上任务板、不记声望（纯野怪）。
    const factions = Data.Factions.FACTIONS.map(f => ({
      id: f.id,
      rep: 0,             // 势力声望：只做门槛（八档），**不可花费**；付账走全局 state.res.lp（功勋）
      lastMissionAt: 0,
      quests: [],
    }));
    const baseIdentity = Data.Ships.createInitialBase();

    // 注意：这里先建对象再返回，因为「蓝图授予」需要拿到半成品 state 引用（1 代 ownedBlueprints）
    const st = {
      // 2026-12-15（STATE_VERSION 12）：人生志向 / 觉醒潜能 / 固定台词（成员级新字段）
      version: 12,
      createdAt: now,
      lastSeen: now,
      // 游戏进度时间轴。默认与现实时间同速；APK 变体按现实秒数 ×2 推进。
      gameClock: now,
      rngSeed: (Math.random() * 4294967296) >>> 0,
      archCounter: 0,        // 考古结算确定性计数器（每次遗址周期 +1，存档持久化）
      archBand3Success: 0,   // Band 3 考古成功次数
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
        { id: "am2", type: "missile", tier: "T1", name: "导弹弹药",     props: { dmgMult: 1, hitMult: 1 }, qty: 300, loaded: true },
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
      frontierPermit: { v: 2, accepted: false, currentStep: 0, boostersDelivered: false, feePaid: false, unlocked: false },
      deepSpacePermit: { v: 3, accepted: false, step: 0, equipmentMade: false,
        industryDelivered: false, waves: 0, unlocked: false },
      // 每日委托刷新额度（2026-12-02）：全局共享 3 次/天，UTC+8 零点按 date 自动归零。
      questRefresh: { date: "", used: 0 },
      reports: [
        { ts: now, title: "序章 · 拓荒启航", lines: [
          "边疆拓荒协议已激活，唯一舰基核心「" + baseIdentity.coreId + "」上线运行。",
          "成员名册已就绪（起始 3 人 · 名册上限 25）；演训舱完成部署，可驻舱按时间训练技能。",
          "舰队已配属 2 艘「启程级」；第 3 名成员暂无舰船 —— 在总装船坞造出启程级后到「舰队」页交付。",
          "可派遣成员采矿 / 勘探，或在行星部署采集装置持续产出（回星系回收）；母舰精炼与总装已可运转。",
          "升级舰基核心可解锁更大电网、更多工业槽与更高级舰种。",
        ] },
      ],             // [{ts, title, lines:[str]}] 最多 30
      logistics: { compensation: 0 },  // 物流补偿百分比，由 logistics 岗累积，软顶见 Logistics.COMP_CAP
      sites: {},                       // 行星采集设施（EVE 式收菜）：bodyId → {nodeId, level, buffer}，见 engine/sites.js
      checkIn: {lastClaimDay:-1,lastPopupDay:-1,total:0,progress:0,cycle:0,special:[],pending:[]},
      mastery: null,                   // 军团精通 v2 账本（见 engine/mastery.js；defaultState 末尾初始化）
      pendingEvents: [],               // 待决事件（含 options / chain）→ 玩家在「日报」页决策
      scheduledEvents: [],             // 预约事件：[{uid,eventId,memberId,dueAt}]，到点转 pendingEvents（废弃海盗补给站-2）
      eventCooldowns: {},              // 1B：冷却台账 {eventId:{memberId: 到点 rollIndex}}，按判定次数计
      eventBudgetDay: null,            // 1B：每日事件总计账 {anchor,day,used}，见 settle.settle
      eventMemberBudget: {},           // 1B：逐成员日预算 {memberId:{day,used}}，在线/离线同源
      eventResolved: {},               // 1D：待决事件结算凭据 {uid: 时间戳}，防重复发奖
      worldClock: null,                // 2A：全局事件独立时钟 {nextAt,counter,fired}，见 engine/world-events.js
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

    // 军团精通 v2：新档初始化空白账本（不使用旧版 points/earned/spent 结构；不触发旧档迁移）
    {
      const MEng = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
      if (MEng && MEng.blankShape) { st.mastery = MEng.blankShape(); MEng.ensure(st, now); }
      else st.mastery = { version: 2, nodes: {}, sources: { achCount: 0, corePts: 0, permitLow: false, permitZero: false, factions: {}, awakened: false },
        titles: { unlocked: {}, equipped: null }, reset: { week: 0, weekFreeUsed: false, firstFreeUsed: false, legacyFree: 0, paidCount: 0 },
        firstOrders: {}, remainders: { recycle: {}, companion: {} }, extraSeq: 0, legacyMigrated: false, legacySummary: null,
        noticeSeen: false, anomaly: "", cache: { earned: 0, spent: 0, available: 0, levels: {}, pathSpent: {} } };
      // 三防上限快照（用于刷新时区分「精通改上限 → 不回血」与「技能涨上限 → 满血层跟随」）
      for (const m of st.members) {
        if (!m || !Data.Ships || !Data.Ships.maxHpOf) continue;
        const cap = Data.Ships.maxHpOf(m, st);
        const _cm0 = (MEng && MEng.combatDefenseMult) ? MEng.combatDefenseMult(st) : 1;
        m.capSnap = { shield: cap.shield || 0, armor: cap.armor || 0, structure: cap.structure || 0,
          cm: _cm0, full: { shield: cap.shield || 0, armor: cap.armor || 0, structure: cap.structure || 0 } };
      }
    }

    // 等星图、初始舰船和免费蓝图就绪，再按正常补单规则发首单。
    window.NSK.Engine.Faction?.refreshFactions(st, now);
    window.NSK.Core.ensureCorpsUid?.(st);
    return st;
  }

  // 技能 = 轻量化复用 1 代技能树（采集 / 战斗 / 工业 / 科研 / 后勤），共 13 项。
  // 2026-11-01 用户定案（见 深空星疆·技能体系_13项设计稿.md）：
  //   战斗攻击三系独立 → combatLaser / combatTurret / missile（原 command 已删，导弹不再借用指挥）；
  //   gas 承担气体采集（原 scanning 并入）、research 取代 invent（科研 = 科技研究 / 增强剂 / 蓝图）；
  //   capacitor 为 combat 系技能（对回 1 代：战斗涨经验、效果降战斗/考古燃料消耗）；piloting 为 combat 系技能（对回 1 代驾驶：战斗涨经验、每级 +1 闪避，并统管物流效率）。
  // ⚠️ drones（无人机）用户定「以后再说」，**不进本表** —— 有 key 但无人读就是死技能，本轮的
  //    全部目的就是消灭死技能（13 项每项都必须既「能涨」又「有用」，见 sim/skill_matrix.mjs）。
  const SKILL_KEYS = ["mining", "gas", "archaeology", "combatLaser", "combatTurret", "missile", "droneControl", "defense", "refine", "manufacture", "research", "capacitor", "piloting"];
  function freshSkills() {
    return { mining: 0, gas: 0, archaeology: 0, combatLaser: 0, combatTurret: 0, missile: 0, droneControl: 0, defense: 0, refine: 0, manufacture: 0, research: 0, capacitor: 0, piloting: 0 };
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

  // 词条按编号保存，数值在读档时重建。职业先确定，首个兴趣与职业匹配。
  const commandKeys=["combatLaser","combatTurret","missile","defense","piloting","capacitor"];
  const combatKeys=[...commandKeys,"droneControl"];
  const careers={
    mine:["采集专家",["mining","gas"]],industry:["工业工程师",["refine","manufacture"]],
    science:["遗迹研究员",["archaeology","research"]],combat:["舰队战斗员",combatKeys],
    command:["舰队参谋",combatKeys],support:["后勤教官",["piloting","manufacture"]]
  };
  const quality=["普通","优秀","稀有","史诗","传奇"];
  const defs={};
  function define(group,rows) {
    for(const [id,name,desc,effects] of rows) defs[id]={id,group,name,desc,effects};
  }
  define("mine",[
    ["vein_guide","矿脉直觉","自身采矿时，矿石产量 +12%（含月矿）",{ore:.12}],
    ["cloud","气云猎手","自身采气时，气体产量 +12%",{gas:.12}],
    ["rich","富矿专家","自身采矿时，伴生矿触发率 +5 个百分点",{rich:.05}],
    ["moon","月矿专家","自身开采月矿时，月矿产量 +18%",{moon:.18}],
    ["survey","资源勘探员","自身采矿、采气时，产量 +7%",{ore:.07,gas:.07}]
  ]);
  define("industry",[
    ["forge_master","冶炼宗师","驻守精炼环时，该舱段冶炼产量 +8%",{smelt:.08}],
    ["assembly_ace","装配大师","驻守总装船坞时，该舱段舰船部件制造速度 +15%",{manufacture:.15}],
    ["shipwright","造舰大师","驻守总装船坞时，该舱段舰船总装速度 +20%",{build:.20}],
    ["precision","精密加工","驻守制造车间时，该舱段装备制造材料消耗 -5%",{equipCut:.05}],
    ["chemist","化学天才","驻守反应实验室时，该舱段增强剂产量 +10%",{booster:.10}],
    ["frugal","节约主义","驻守精炼环、总装船坞、制造车间或反应实验室时，对应生产材料消耗 -3%",{cut:.03}]
  ]);
  define("science",[
    ["inventor_wind","科研天才","驻守科研舱时，科技研究速度 +15%",{research:.15}],
    ["deep_diver","遗迹嗅觉","自身解析遗址时，成功率 +5 个百分点",{chance:.05}],
    ["ghost_signals","信号敏感","自身解析遗址时，考古速度 +15%",{arch:.15}],
    ["relic_fanatic","文物鉴赏家","自身考古时，稀有文物获取概率相对提高 20%",{rare:.2}],
    ["decoder","节能解析","自身考古时，燃料消耗 -25%",{archFuel:.25}]
  ]);
  define("combat",[
    ["laser","激光专精","自身作战时，激光伤害 +12%",{laser:.12}],
    ["vet_gunner","炮台专精","自身作战时，炮台伤害 +12%",{cannon:.12}],
    ["missile","导弹专精","自身作战时，导弹伤害 +12%",{missile:.12}],
    ["drone_strike","蜂群突击","自身无人机伤害 +12%",{wingStrike:.12}],
    ["drone_repair","机群维护","自身无人机维修量 +12%",{wingRepair:.12}],
    ["drone_ew","电子压制","自身无人机干扰和目标标记效果 +12%",{wingEW:.12}],
    ["iron_wall","铁壁","自身舰船护盾、装甲、结构上限各 +10%",{hp:.1}],
    ["ace","王牌驾驶员","自身作战时，闪避值 +5",{dodge:5}],
    ["ammo","弹药专家","自身作战时，弹药消耗 -15%",{ammo:.15}],
    ["black_broker","赏金猎人","自身参与剿匪时，个人赏金贡献 +15%",{bounty:.15}],
    ["medic","战地医师","自身作战时，舰载维修装备的维修量 +15%",{repair:.15}]
  ]);
  define("command",[
    ["leader","天生领袖","驻守母舰指挥塔时，基础指挥提供的伤害、命中和三防加成提高 20%",{lead:.2}],
    ["war_surgeon","战术大师","驻守母舰指挥塔时，全体作战团员伤害 +5%",{teamDmg:.05}],
    ["guard","防御专家","驻守母舰指挥塔时，全队舰船三防上限 +5%",{teamHp:.05}],
    ["aim","火控专家","驻守母舰指挥塔时，全体作战团员命中 +5",{hit:5}],
    ["supply","后勤大师","驻守母舰指挥塔时，全体作战团员弹药消耗 -8%",{teamAmmo:.08}],
    ["mentor","身先士卒","驻守母舰指挥塔时，全队战斗技能经验获取 +10%",{teamXp:.10}]
  ]);
  define("support",[
    ["logistics","物流专家","在舰队泊位负责物流时，物流补偿 +5 个百分点",{logistics:.05}],
    ["coach","刻苦钻研","自身在演训舱训练时，所练技能经验获取 +20%",{train:.20}],
    ["technician","维修技师","在舰队泊位负责维修时，舰船维修速度 +15%",{service:.15}]
  ]);
  define("diplomacy",[
    ["negotiator","谈判专家","驻守母舰指挥塔时，势力委托星币奖励 +20%",{credits:.2}],
    ["envoy","外交能手","驻守母舰指挥塔时，势力委托声望奖励 +15%",{rep:.15}],
    ["diplomat","八面玲珑","驻守母舰指挥塔时，势力委托星币和声望奖励各 +10%",{credits:.10,rep:.10}],
    ["contacts","人脉广泛","驻守母舰指挥塔时，突发委托成功率 +10 个百分点",{urgent:.10}],
    ["trader","商业奇才","驻守母舰指挥塔时，势力商店购买价格 -5%（含母舰）",{shop:.05}]
  ]);
  define("nature",[
    ["diligent","勤奋","自身采矿与采气产量、考古速度、驻舱生产与科研速度、泊位维修速度及演训经验 +8%；自身日薪 +20%",{work:.08,wage:.2}],
    ["lazy","懒惰","自身采矿与采气产量、考古速度、驻舱生产与科研速度、泊位维修速度及演训经验 -8%；自身日薪 -30%",{work:-.08,wage:-.30}],
    ["fast_learner","天才","自身所有技能经验获取 +30%；自身日薪 +50%",{learn:.3,wage:.5}],
    ["outlaw","亡命徒","自身舰船三防上限 -10%；自身作战伤害 +15%",{damage:.15,hp:-.1}],
    ["careful","谨慎","自身舰船三防上限 +15%；自身作战伤害 -8%",{hp:.15,damage:-.08}],
    ["miser","守财奴","自身所有技能经验获取 -10%；自身日薪 -40%",{wage:-.4,learn:-.1}],
    ["perfect","完美主义","驻守工业舱段时，该舱段材料消耗 -5%，制造速度 -10%",{cut:.05,industry:-.1}],
    ["rough","粗心大意","驻守工业舱段时，该舱段材料消耗 +5%，制造速度 +20%",{cut:-.05,industry:.2}],
    ["scholar","学者","自身驻守科研舱时的研究速度、解析遗址时的考古速度 +10%；自身作战伤害 -10%",{research:.1,arch:.1,damage:-.1}],
    ["veteran","身经百战","自身非战斗技能经验获取 -20%；自身作战伤害 +10%",{damage:.1,civilXp:-.2}]
  ]);
  const TRAIT_DEFS=Object.values(defs).map(trait=>({id:trait.id,title:trait.name,trait}));
  const groups=group=>Object.values(defs).filter(t=>t.group===group).map(t=>t.id);
  const excludes=[["diligent","lazy"],["outlaw","careful"],["perfect","rough"],["lazy","perfect"],["diligent","rough"]];
  function rollProfile(rng,legacy,forceRank,legendChance) {
    const pick=list=>list[Math.floor(rng()*list.length)];
    const r=rng();
    let rank;
    if(forceRank!=null) rank=Math.max(0,Math.min(4,forceRank|0));
    else if(legendChance!=null&&Number.isFinite(Number(legendChance))){
      const p=Math.max(0,Math.min(1,Number(legendChance))),scale=(1-p)/.99;
      rank=r<.5*scale?0:r<.8*scale?1:r<.95*scale?2:r<.99*scale?3:4;
    }else rank=r<.5?0:r<.8?1:r<.95?2:r<.99?3:4;
    const former=defs[legacy], keep=former && careers[former.group];
    const role=keep?former.group:pick(Object.keys(careers));
    const main=keep?[legacy]:[],nature=legacy==="fast_learner"?[legacy]:[];
    const pool=Object.values(defs).filter(t=>careers[t.group]);
    while(main.length<[1,1,2,3,3][rank]){
      const local=rng()<.7;
      const candidates=pool.filter(t=>!main.includes(t.id) && (t.group===role)===local);
      main.push(pick(candidates).id);
    }
    while(nature.length<[0,1,1,1,2][rank]){
      nature.push(pick(groups("nature").filter(id=>!nature.includes(id)&&!excludes.some(pair=>pair.includes(id)&&nature.some(x=>pair.includes(x))))));
    }
    const diplomacy=main.some(id=>defs[id].group==="command") && rng()<.5 ? pick(groups("diplomacy")) : null;
    return {role,rank:nature.length && !rank?1:rank,main,nature,diplomacy};
  }
  function applyProfile(m,p) {
    const effects={};
    for(const id of [...p.main,...p.nature,p.diplomacy]){
      for(const [k,v] of Object.entries(defs[id]?.effects||{})) effects[k]=(effects[k]||0)+v;
    }
    // 觉醒潜能（2026-12-15）：与普通词条同类合并（幂等重算；潜能只存 m.potential，不进 profile，
    //   否则 migrateProfiles 会把它判成非法词条而重抽）。作用域由读取点天然限定（岗位/驻舱键）。
    let pot = null;
    const _Npc = globalThis.window?.NSK?.Engine?.Npc;
    if (m.potential && m.potential.unlocked && _Npc && _Npc.potentialDef) pot = _Npc.potentialDef(m);
    if (pot && pot.effects) for (const [k,v] of Object.entries(pot.effects)) effects[k]=(effects[k]||0)+v;
    const xpMult={};
    for(const key of SKILL_KEYS) if(!combatKeys.includes(key)) xpMult[key]=1+(effects.civilXp||0);
    m.profile=p;
    m.mods={...effects,xpMult,learnMult:1+(effects.learn||0),goalXp:m.mods?.goalXp||1,
      creditMult:{combat:1+(effects.bounty||0)},yieldMult:{}};
    const primary=defs[p.main[0]];
    m.trait={id:primary.id,name:primary.name,desc:primary.desc};
    m.backstory ||= {};
    m.backstory.adulthood={id:primary.id,title:careers[p.role][0],desc:p.main.map(id=>defs[id].name).join("、")};
    return m;
  }
  function migrateProfiles(state) {
    for(const m of [...(state.members||[]),...(state.recruit?.candidates||[])]){
      if(!m) continue;
      let p=m.profile;
      if(!p || !careers[p.role] || !Array.isArray(p.main) || !p.main.length || !Array.isArray(p.nature) || [...p.main,...p.nature].some(id=>!defs[id])){
        let seed=0x9e3779b9;
        for(const c of String(m.id||m.name)) seed=Math.imul(seed^c.charCodeAt(0),16777619);
        p=rollProfile(()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296,m.trait?.id);
      }
      applyProfile(m,p);
    }
  }
  function commander(state) {
    return state?.members?.find(m=>!m.destroyed && m.assignment?.type==="station" && m.assignment.slotType==="command") || null;
  }
  function commandStats(state) {
    const m=commander(state), E=globalThis.window?.NSK?.Engine;
    if(!m) return {level:0,hitAdd:0,dmgMult:1,hp:0,ammo:0,xp:0};
    const level=commandKeys.reduce((n,k)=>n+(E?.Settle?.skillLvOf(state,m,k)??skillLevel(m.skills[k])),0)/6;
    const e=m.mods||{}, grid=E?.Base?.boost?.(state,"command",m.assignment.slotId)||1;
    const power=level*(1+(e.lead||0));
    return {level,hitAdd:(power*.2+(e.hit||0))*grid,dmgMult:1+(power*.002+(e.teamDmg||0))*grid,
      hp:(power*.001+(e.teamHp||0))*grid,ammo:(e.teamAmmo||0)*grid,xp:(e.teamXp||0)*grid};
  }
  // 状态按团员当前岗位、采集目标和装配判断，不要求此刻恰好完成一个生产周期。
  function traitContext(state,m) {
    const {Data,Engine,Core}=globalThis.window.NSK;
    const a=m.assignment||{}, live=!m.destroyed, combat=a.type==="combat";
    const station=a.type==="station"?a.slotType:null;
    const body=(a.type==="mine"||a.type==="explore") && Engine.Dispatch.bodyById(state.starMap,a.nodeId,a.bodyId);
    let ore;
    if(a.type==="mine"){
      const node=Data.StarMap.nodeById(state.starMap,a.nodeId);
      const ab=body?.abundance||node?.abundance||{};
      ore=ab[a.oreId]>0?a.oreId:Object.keys(ab).sort((x,y)=>ab[y]-ab[x])[0]||Object.keys(node?.abundance||{})[0];
    }
    const gas=!!Data.Resources.GAS[ore],mine=!!ore&&!gas;
    const arch=a.type==="explore"&&body?.kind==="derelict";
    const production=["smelt","manufacture","equip","booster"].includes(station);
    const repair=station==="dock" && Engine.Base.dockDutyOf(state,"maintain")===m;
    const assigned=commander(state)===m;
    const wing=combat?Engine.Drones?.active(state,m):null;
    const fit=combat?["high","mid","low","rig"].flatMap(k=>m.fitted?.[k]||[]).map(ref=>{
      const id=Core.EquipInstances?.itemIdOf(state,ref)||ref;
      return Data.Equipment.byId(id)?.combat;
    }).filter(Boolean):[];
    const armed=fit.some(c=>c.kind==="weapon")||m.shipId==="titan";
    const free=Engine.Wage.isFreeAt(state.members.indexOf(m), state);
    return {live,assigned,free,combat,armed,production,station,arch,repair,gas,mine,
      work:!!ore||arch||production||station==="invent"||repair||station==="habitat"&&!!a.trainSkill,
      matches:{
        vein_guide:mine,cloud:gas,rich:mine,moon:!!Data.Resources.MOON_ORE[ore],survey:!!ore,
        forge_master:station==="smelt",assembly_ace:station==="manufacture",shipwright:station==="manufacture",
        precision:station==="equip",chemist:station==="booster",frugal:production,inventor_wind:station==="invent",
        logistics:station==="dock"&&Engine.Base.dockDutyOf(state,"logistics")===m,
        coach:station==="habitat"&&!!a.trainSkill,technician:repair,
        laser:fit.some(c=>c.weaponType==="laser"),vet_gunner:fit.some(c=>c.weaponType==="cannon"),missile:fit.some(c=>c.weaponType==="missile"),
        drone_strike:!!wing?.damage,drone_repair:!!wing?.repair,drone_ew:!!(wing?.jam||wing?.mark),
        medic:fit.some(c=>c.kind==="repair"),ammo:armed,iron_wall:true,ace:combat,black_broker:combat,
        perfect:production,rough:production
      }};
  }
  function traitDisplay(id,ctx) {
    const d=defs[id], c=ctx||{}, parts=[];
    function add(label,text,on,exempt=false){
      parts.push({label,text,status:!ctx?"":exempt?"免薪":c.live&&on?"已生效":"未生效"});
    }
    if(d.group==="command"||d.group==="diplomacy"){
      add(d.group==="command"?"指挥官":"外交",d.desc,c.assigned);
    }else if(d.effects.wage){
      const [effect,wage]=d.desc.split("；");
      add(d.effects.work?"工作":"自身",effect,d.effects.work?c.work:true);
      add("薪资",wage,!c.free,c.free);
    }else if(["careful","outlaw","scholar","veteran"].includes(id)){
      const [effect,damage]=d.desc.split("；");
      add(id==="scholar"?"科研 / 考古":"自身",effect,id==="scholar"?c.station==="invent"||c.arch:true);
      add("作战",damage,c.combat&&c.armed);
    }else{
      const label=id==="iron_wall"?"自身":d.group==="mine"?"采集":d.group==="combat"?"作战":
        d.group==="science"&&id!=="inventor_wind"?"考古":"驻舱";
      add(label,d.desc,c.matches?.[id]??c.arch);
    }
    return parts;
  }
  const Traits={traitContext,traitDisplay,quality,careers,defs,combatKeys,rollProfile,applyProfile,migrateProfiles,commander,commandStats};
  function makeMember(Data, rng, nodeId, usedNames, state, fixedShipId, usedLines, opts) {
    // 先随机性别（用户 12-01 拍板）：名字池（Data.Names 的 *F）与立绘（v1/reveal=女，v2/v4=男）都据此挑选。
    const gender = rng() < 0.5 ? "female" : "male";
    const pid = Data.Names.PERSONALITIES[Math.floor(rng() * Data.Names.PERSONALITIES.length)].id;
    const pool = originPool(Data);
    const origin = pool[Math.floor(rng() * pool.length)];
    const passion = rollPassion(rng);
    // 抽经历（RimWorld 式 出身+经历 双槽）
    const bs = {childhood:BACKSTORY_DEFS[Math.floor(rng()*BACKSTORY_DEFS.length)]};
    const profile=rollProfile(rng, undefined, opts && opts.rank != null ? opts.rank : undefined,
      opts && opts.legendChance != null ? opts.legendChance : undefined);
    const relevant=careers[profile.role][1];
    if(!relevant.some(k=>passion[k]==="major")) passion[relevant[Math.floor(rng()*relevant.length)]]="major";
    if (bs.childhood && bs.childhood.forcePassion) passion[bs.childhood.forcePassion] = "major";
    const affinity = (bs.childhood && bs.childhood.affinity) || { repMult: 1, creditMult: 1, urgentSuccess: 0 };
    const skills = seedSkills(rng, passion);
    // 词条一次性初始经验加值（startXp，生成时撒入，不进 mods）
    clampSkills(skills, passion);
    const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
    if (Npc) Npc.rollGoals(rng);   // 兼容旧消耗量：占位 4 次 rng（后续 shipId/name/id 序列不变），结果丢弃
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
    const member = {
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
      assignment: null,                            // {type, nodeId, startedAt} 见 dispatch
      status: "idle",                              // idle | dispatched | traveling | stationed；舰船维修见 shipRepairing
      shipRepairing: false,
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
      goals: [],                                   // 人生志向（2026-12-15）：固定 3 项 [{id,cat,name,done,item?}]，见 Engine.Npc
    };
    applyProfile(member,profile);
    // 2026-12-15：志向 / 潜能 / 固定台词按成员 ID 独立稳定序列生成（不消耗外部 rng）
    if (Npc) {
      member.goals = Npc.rollGoalsFor(member.id, {
        personalityId: pid, role: profile.role,
        traits: [...profile.main, ...profile.nature, ...(profile.diplomacy ? [profile.diplomacy] : [])],
        passion: passion,
        forcePassion: bs.childhood && bs.childhood.forcePassion ? bs.childhood.forcePassion : null,
        skills: skills,
      });
      member.potential = Npc.rollPotentialFor(member.id, profile.role);
      Npc.ensureStats(member);
      Npc.recomputeGoalXp(member);
    }
    const Names = Data.Names;
    if (Names && Names.assignLineFor) {
      let usedL = Array.isArray(usedLines) ? usedLines : [];
      if (!Array.isArray(usedLines) && state) {
        for (const x of state.members || []) if (x && x.lineId) usedL.push(x.lineId);
        if (state.recruit && Array.isArray(state.recruit.candidates)) for (const x of state.recruit.candidates) if (x && x.lineId) usedL.push(x.lineId);
      }
      const lid = Names.assignLineFor(member, usedL);
      if (lid) usedL.push(lid);
    }
    member.hp=Data.Ships.maxHpOf(member,state);
    return member;
  }

  // 招募一名新成员（名册 < 25）。cost 暂为 0（经济平衡待架构跑通后标定）
  // #82（2027-01-01）：借入团员（rented）不占名册上限；此处内联过滤避免与 Recruit 循环依赖。
  const ROSTER_CAP = 25;  // 与 Engine.Recruit.ROSTER_CAP 同步（2027-01-01 20→25）
  function recruitMember(state, Data, rng) {
    const occ = state.members.filter(m => !m || !m.rented).length;
    if (occ >= ROSTER_CAP) return { ok: false, err: "名册已满（" + ROSTER_CAP + "）" };
    const m = makeMember(Data, rng, state.base.nodeId, state.members.map(x => x.name), state);
    state.members.push(m);
    state.counters.recruited = (state.counters.recruited || 0) + 1;
    return { ok: true, member: m };
  }

  // 解雇一名成员：必须同步清理三处对成员的引用，否则结算/战斗会悬空崩。
  // 1) assignment（若有派遣，先 recall 取消，避免悬挂任务）2) 战斗小队 members 里的 id 引用 3) members 数组本体。
  // destroyed（已阵亡）成员也允许解雇，用于清理名册。
  // ★ 2026-12-25：辞退前必须把 m.fitted 交回船实例（或退回库存），否则装备会变成
  //   state.equipInstances 里的无主游离实例 —— 船变空壳，玩家只看见「装备消失」。
  //   口径与 Rental.expire（ship.fitted = member.fitted）、Fleet.assign 完全一致：
  //   在役装配由驾驶员持有，船入库时由船实例持有。
  const FIT_SLOTS = ["high", "mid", "low", "rig"];
  function fireMember(state, id) {
    if (!state || !state.members) return { ok: false, err: "state" };
    const idx = state.members.findIndex(m => m.id === id);
    if (idx < 0) return { ok: false, err: "not-found" };
    const m = state.members[idx];
    // 1) 取消派遣（Dispatch.recall 对 destroyed 也安全：仅置 assignment=null/status=idle）
    const Dispatch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Dispatch) || null;
    if (Dispatch && m.assignment) Dispatch.recall(state, id);
    // 1.5) 装配移交：优先交回本人驾驶且未损失的船；无船/船已损失则按越界回收口径退回库存
    //     （强化/带词条实例保留为游离实例，不销毁，与 Fleet.reclaimOverflow / store.js 同口径）。
    const fitted = m.fitted;
    const hasFit = !!(fitted && FIT_SLOTS.some(k => Array.isArray(fitted[k]) && fitted[k].length));
    if (hasFit) {
      const ship = (Array.isArray(state.ships) ? state.ships : [])
        .find(s => s && s.id === m.shipUid && s.memberId === m.id && s.status !== "lost");
      if (ship) {
        const prev = ship.fitted;
        const prevHasFit = !!(prev && FIT_SLOTS.some(k => Array.isArray(prev[k]) && prev[k].length));
        if (prevHasFit) {
          // 防御异常态（船上竟已有装配）：并集去重，绝不静默覆盖丢件
          for (const k of FIT_SLOTS) {
            const a = Array.isArray(prev[k]) ? prev[k] : [];
            const b = Array.isArray(fitted[k]) ? fitted[k] : [];
            prev[k] = a.concat(b.filter(x => a.indexOf(x) < 0));
          }
        } else {
          ship.fitted = {};
          for (const k of FIT_SLOTS) ship.fitted[k] = Array.isArray(fitted[k]) ? fitted[k].slice() : [];
        }
      } else {
        const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
          ? window.NSK.Core.EquipInstances : null;
        if (!state.equipment || typeof state.equipment !== "object") state.equipment = {};
        for (const k of FIT_SLOTS) {
          for (const ref of (Array.isArray(fitted[k]) ? fitted[k] : [])) {
            const itemId = EI ? EI.itemIdOf(state, ref) : ref;
            const key = itemId || ref;
            const keep = !!(EI && EI.isPersistent && EI.isPersistent(state, ref));
            if (!keep) state.equipment[key] = (state.equipment[key] || 0) + 1;
            if (EI && EI.looksLikeUid && EI.looksLikeUid(ref) && !keep) EI.remove(state, ref);
          }
        }
      }
      state._dirty = true;
    }
    // 2) 从名册移除
    state.members.splice(idx, 1);
    // 提前解雇借入团员时同步解除全局借用锁；否则租期倒计时仍会占住唯一借用位。
    if (state.rentedNpc && state.rentedNpc.id === id) state.rentedNpc = null;
    if (state.counters) state.counters.fired = (state.counters.fired || 0) + 1;
    state._dirty = true;
    return { ok: true, member: m };
  }

  return {
    defaultState, freshSkills, makeMember, recruitMember, fireMember, Traits, EMPTY_MODS, BACKSTORY_DEFS, TRAIT_DEFS,
    SKILL_KEYS, SKILL_LEVEL_CAP, SKILL_LEVEL_SUM_CAP, clampSkills, skillLevel, xpAtLevel,
  };
});
