// ================================================================
// 深空星疆 —— Data.Factions：势力定义 + questBoard 任务生成
// 势力周期性派发「提交物品」任务（矿石/矿材/部件/图纸），交付换星币+声望。
// 这是工业链的外部消费者（§10 C-1 / §11），链感总开关。
// 势力名复用 EVE-IDLE 解耦显示名（苍穹劫团/赤誓教团/静默集群）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Factions = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Factions = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 势力两层：
  //   tier:"major"  大型委托势力（苍穹劫团/赤誓教团，任务板置顶）
  //   tier:"minor"  中小型委托势力（6 家，都会发任务，任务类型按 bias 加权）
  //   questGiver:false 野怪势力（静默集群：只出现在战斗/海盗据点，不发布任务、不上任务板）
  // contact = 联络人（name 代号 / title 职务 / img 头像路径，UI 任务板展示）
  // bias = 任务类型权重（ore/mineral/component/blueprint/gas；缺省走旧随机逻辑）
  // dispatchChance = 派遣类突发任务概率（缺省 0.34）
  const FACTIONS = [
    {
      id: "angel", name: "苍穹劫团", color: "#5ad1a0", tier: "major",
      blurb: "游走星区边缘的劫掠者集群，乐见佣兵团壮大以分一杯羹。",
      contact: { name: "隼眼", title: "前线军需谈判官", img: "assets/portraits/factions/nsk_fac_angel_contact.webp" },
    },
    {
      id: "blood", name: "赤誓教团", color: "#e879a8", tier: "major",
      blurb: "军事化狂信守备，只信任肯交付军备与矿材的佣兵。",
      contact: { name: "瑟拉菲娜", title: "宣令官", img: "assets/portraits/factions/nsk_fac_blood_contact.webp" },
    },
    // ---- 中小型委托势力（tier minor）----
    {
      id: "mining_guild", name: "边陲矿业公会", color: "#b5793f", tier: "minor", scale: "中型",
      blurb: "务实蓝领工会，讲批量不讲情面；矿石与矿材的最大买家。",
      contact: { name: "戈登·黑尔", title: "工头", img: "assets/portraits/factions/nsk_fac_mining_guild_contact.webp" },
      bias: { ore: 6, mineral: 4, component: 0, blueprint: 0, gas: 1 }, dispatchChance: 0.25,
    },
    {
      id: "salvage_union", name: "拾荒者联合体", color: "#c9772e", tier: "minor", scale: "中型",
      blurb: "残骸回收老炮，什么都收；部件与打捞物资的主要去向。",
      contact: { name: "锈手玛拉", title: "首席回收官", img: "assets/portraits/factions/nsk_fac_salvage_union_contact.webp" },
      bias: { ore: 0, mineral: 1, component: 6, blueprint: 1, gas: 0 }, dispatchChance: 0.3,
    },
    {
      id: "lone_star", name: "孤星商社", color: "#d8c07a", tier: "minor", scale: "中型",
      blurb: "精明独立商队，价高者得；要部件、气体与稀缺贸易品。",
      contact: { name: "佩林·洛克", title: "商队总管", img: "assets/portraits/factions/nsk_fac_lone_star_contact.webp" },
      bias: { ore: 0, mineral: 1, component: 4, blueprint: 1, gas: 5 }, dispatchChance: 0.3,
    },
    {
      id: "abyssal_inst", name: "深空研究院", color: "#9b8fd0", tier: "minor", scale: "中型",
      blurb: "冷峻科研机构，为样本与数据付星币；气体与图纸的大主顾。",
      contact: { name: "伊-04", title: "首席研究员", img: "assets/portraits/factions/nsk_fac_abyssal_inst_contact.webp" },
      bias: { ore: 0, mineral: 0, component: 1, blueprint: 4, gas: 6 }, dispatchChance: 0.25,
    },
    {
      id: "bounty_league", name: "悬赏者同盟", color: "#b02a1f", tier: "minor", scale: "小型",
      blurb: "赏金猎人网络，专接脏活；突发派遣任务远多于缴纳。",
      contact: { name: "雷蒙德·万斯", title: "赏金经纪", img: "assets/portraits/factions/nsk_fac_bounty_league_contact.webp" },
      bias: { ore: 0, mineral: 0, component: 2, blueprint: 1, gas: 0 }, dispatchChance: 0.65,
    },
    {
      id: "settlers", name: "拓殖议会", color: "#b5c46a", tier: "minor", scale: "小型",
      blurb: "边境殖民镇议会，求生优先；需要补给、部件与人力。",
      contact: { name: "安禾", title: "镇长", img: "assets/portraits/factions/nsk_fac_settlers_contact.webp" },
      bias: { ore: 1, mineral: 1, component: 3, blueprint: 0.5, gas: 0.5 }, dispatchChance: 0.2,
    },
    // ---- 联邦拓殖公社（序章新增背景势力；玩家继承的家族关系使其初始关系值极高）----
    {
      id: "federation", name: "联邦拓殖公社", color: "#4d8fe0", tier: "minor", scale: "中小型",
      blurb: "统辖内星区的庞大官僚机器，名义上管辖边疆。你继承的家族关系让它在你档案里关系值很高——尽管登记人瑞瓦肖会说，它的光根本照不到这里。",
      contact: { name: "F.I.O.N.A", title: "边疆区统括助理AI", img: "assets/portraits/factions/nsk_fac_federation_contact.webp" },
      bias: { ore: 2, mineral: 2, component: 1, blueprint: 0.5, gas: 1 }, dispatchChance: 0.3,
    },
    // ---- 野怪势力（不发布任务，仅战斗/海盗据点身份）----
    {
      id: "sansha", name: "静默集群", color: "#e8b45a", tier: "major", questGiver: false,
      blurb: "高度同化的机械教团，用星币与资源衡量一切忠诚。（野怪势力，不发布任务）",
      contact: { name: "欧米伽", title: "同步枢机" },
    },
  ];

  // 任务模板：按 tier 决定要哪种产物；矿种/矿材名复用 EVE-IDLE 解耦名。
  // 2026-12-02 扩展（用户拍板）：删图纸单，加入行星产物/高阶部件/弹药/燃料/月矿/装备/舰船。
  //   · 舰船与装备单是「资产交付」：q.item 仍是 id，但库存源不是 state.res —— 见 faction.js 的
  //     questStockOf/questSpendOf。q.kind 用来让奖励映射与 UI 区分资产类。
  //   · 装备单 baseQty=1（1 代联盟目录 make("equipment",...,1,recipe.time)）。
  //   · 舰船单 baseQty=1（1 代星图 reqShip 默认 amount=1）。
  //   · 强化装备单（+3~+5）为稀有单：q.enhance 为门槛，只在 tierHint≥3 的星系出。
  const TEMPLATES = [
    { kind: "ore",      source: "res", items: ["fe_ore", "ni_ore", "bo_ore", "mx_ore", "no_ore", "zr_ore", "px_ore"], baseQty: 40 },
    { kind: "mineral",  source: "res", items: ["fe_alloy", "ni_alloy", "bo_alloy", "mx_alloy", "no_alloy", "zr_alloy", "px_alloy", "morph_alloy"], baseQty: 20 },
    { kind: "component",source: "res", items: ["integrated_hull", "power_core", "functional_system"], baseQty: 8 },
    { kind: "gas",      source: "res", items: ["crude_fullerene", "he_gas", "stable_fullerene", "hy_gas", "high_purity_fullerene", "poly_gas", "ultra_pure_poly_gas"], baseQty: 30 },
    // ---- 12-02 新增 ----
    { kind: "planet",   source: "res", items: ["planet_lava", "planet_gas", "planet_ice", "planet_plasma", "planet_bio", "planet_mag"], baseQty: 60 },
    { kind: "component_high", source: "res", items: [
      "destroyer_integrated_hull", "destroyer_power_core", "destroyer_functional_system",
      "cruiser_integrated_hull", "cruiser_power_core", "cruiser_functional_system",
      "battleship_integrated_hull", "battleship_power_core", "battleship_functional_system",
      "capital_integrated_hull", "capital_power_core", "capital_functional_system",
      "supercapital_integrated_hull", "supercapital_power_core", "supercapital_functional_system",
    ], baseQty: 3 },
    { kind: "ammo",     source: "res", items: ["ammo_laser", "ammo_missile", "ammo_cannon"], baseQty: 200 },
    { kind: "fuel",     source: "res", items: ["fuel"], baseQty: 200 },
    { kind: "moon_ore", source: "res", items: ["ga_moon", "pt_moon", "hf_moon", "os_moon", "pm_moon", "rb_moon"], baseQty: 20 },
    // 装备：T1/T3/T5 各取一件代表（本作装备池 214 件，只挑通用无特殊来源的）
    { kind: "equipment", source: "equipment", items: ["t1_small_laser", "t3_mining_laser", "t5_mining_laser"], baseQty: 1 },
    // 舰船：1 代星图外环（6 艘，全护卫）/ 中环（5 艘，全巡洋）同款 —— 本作均有对应 shipId。
    //   2026-12-02 补 T3（用户拍板「b」）：战列 10 + 旗舰 5 全部可造舰入池。
    //   1 代内环无船单，故超级旗舰 3 艘 / 泰坦 1 艘仍不入池。
    //   门禁自洽：ship 模板只在 tierHint≥3（state.base.bodyLevel≥2）出单，
    //   而这 15 艘的 bodyLevelReq 全部 = 2，玩家此刻刚好能造，不会出现交不起的单。
    //   蓝图例外：dawnbreaker / crimson_bastion 需势力商店 150 LP 蓝图；其余 13 艘无蓝图门禁。
    { kind: "ship", source: "ship", items: [
      // —— 1 代外环 6（全护卫，含矿/气/考古船）——
      "rookie_corvette", "rifter", "kestrel", "atron", "miner_frigate", "gas_frigate",
      // —— 1 代中环 5（全巡洋，含矿/气船）——
      "dawnlight", "warfalcon", "stormblade", "miner_cruiser", "gas_cruiser",
      // —— 战列 10（舰级 4）——
      "sunlance", "fortfalcon", "thunderblade", "dawnbreaker", "crimson_bastion",
      "spectre_frame", "farscope", "miner_battleship", "gas_battleship", "yunjin",
      // —— 旗舰 5（舰级 5）——
      "firmament", "heavy_bastion", "riftbreaker", "illuminator", "orca",
    ], baseQty: 1 },
  ];
  // 强化装备稀有单门槛（1 代星图唯一实例 = +5；+3/+4 为本作扩展梯度，待标定）
  const ENHANCE_TIERS = [3, 4, 5];

  function factionById(id) { return FACTIONS.find(f => f.id === id) || null; }

  // 声望档位 API（唯一真源 js/data/reputation.js）。
  // 双环境解析：浏览器走 window.NSK.Data（index.html 保证 reputation.js 先加载），
  // node 探针走同目录 require。两者都取不到时返回 null，由调用方降级为 D 档 —— 绝不复制一份阈值。
  function repApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Reputation) return window.NSK.Data.Reputation;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./reputation.js"); } catch (e) { return null; }
    }
    return null;
  }
  // 抽任务难度档（1 代 chooseTier：按该势力相关技能的等级上限加权，<20 / <50 / ≥50 三段）
  function rollTier(rng, skillLv) {
    const R = repApi();
    if (!R) return "D";
    return R.rollTier(rng, skillLv);
  }
  function repOfTier(tier) {
    const R = repApi();
    return R ? R.repOfTier(tier) : 10;
  }

  // 派遣任务（突发任务）可指向的技能 + 任务标题（成功率按该技能等级，§13.7）
  // 突发任务可能考察的技能（2026-11-01 技能体系重构：12 项全覆盖，键名与 SKILL_KEYS 一致）。
  // ⚠️ 只列「有成员在涨」的键 —— 列了死技能会让任务成功率恒在下限（levelOf(0)=1）。
  const DISPATCH_SKILLS = ["mining", "gas", "archaeology", "refine", "manufacture", "research", "combatLaser", "combatTurret", "missile", "defense", "capacitor", "piloting"];
  const DISPATCH_TITLE = {
    mining: "矿脉抢救", gas: "气井稳压", archaeology: "遗迹发掘", refine: "炉况抢修", manufacture: "产线救急",
    research: "图纸攻坚", combatLaser: "激光突袭", combatTurret: "炮台压制", missile: "导弹校射",
    defense: "防线死守", capacitor: "电容过载", piloting: "航道调度",
  };
  // 技能中文名（desc 用）：玩家可见文案里不允许出现 refine / manufacture 这类内部键。
  const DISPATCH_SKILL_CN = {
    mining: "采矿", gas: "采气", archaeology: "考古", refine: "冶炼", manufacture: "制造", research: "科研",
    combatLaser: "激光", combatTurret: "炮台", missile: "导弹", defense: "防御", capacitor: "电容管理", piloting: "驾驶",
  };

  // 资源中文名（数据层运行时查 Resources，避免文案裸露 id）
  function itemName(id) {
    const R = (typeof window !== "undefined" && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const m = R && R.meta ? R.meta(id) : null;
    return m ? m.name : id;
  }
  function itemTier(id) {
    const R = (typeof window !== "undefined" && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const m = R && R.meta ? R.meta(id) : null;
    // component / blueprint 无 tier：按最顶级（1 代 ship-component / equipment 的 ×4 语义）处理。
    return (m && m.tier) || 4;
  }

  // ================================================================
  // 任务星币酬劳 = 1 代建设点公式原样移植（alliance-task-model.js:18-37）× 汇率。
  // 2026-12-02 标定：用户选「照 1 代建设点公式折算」。
  //   1 代 rewardPoints 出的是联盟建设点（建筑造价 100~8000 点，联盟共享、不可换星币），
  //   本作没有联盟建筑，故折成星币需要汇率锚。取 100 星币/点：
  //     · 中技能段实测均 ≈15.88 点 ≈1588 星币/单（2 万单抽样），旧 (400+rng×500)×fat 只覆盖派遣单；
  //     · S 档部件/图纸可达 12800 星币 ≈ 中立舰船蓝图 50000 的 1/4，稀缺任务溢价合理。
  // ⚠️ 公式本体逐值照搬 1 代，只有「输入参数」用本作数据派生：
  //   · tier        = 难度档 D/C/B/A/S（已由 rollTier 按技能抽，1 代 chooseTier 同款）
  //   · materialValue = 1 代 valueByLevel(level)（alliance-task-catalog.js:12）
  //                     level 用本作资源 tier 映射 1 代采集区等级 [1,20,55,85]。
  //   · standardTimeSec = 1 代 baseTime × qty；baseTime 逐类取 1 代同 level 行（见下表），不再用一套混合值。
  //   · multiplier  = 1 代类别倍率：refining(矿材) 2 / equipment|ship-component(部件/图纸) 4 / 其余 1。
  //                   本作 ore→mineral(1) / mineral→refining(2) / gas→gas(1) / component→ship-component(4) / blueprint→equipment(4)。
  // 派遣任务无物资可交：materialValue 用成员技能上限映射，standardTimeSec 按派遣固定 600s。
  // ================================================================
  const CREDITS_PER_POINT = 100;
  const TIER_RANGE = {
    D: { min: 2, max: 4 }, C: { min: 5, max: 8 }, B: { min: 9, max: 13 },
    A: { min: 15, max: 21 }, S: { min: 24, max: 32 },
  };
  // 本作资源 tier1~4 → 1 代 level 1/20/55/85（tier2 取 20、tier3 取 55、tier4 取 85）。
  const TIER_LEVEL = [1, 20, 55, 85];
  // 1 代 production.js 同 level 行的 baseTime（秒）：
  //   矿石 MINING_AREAS:2-8 / 矿材 SMELTING_RECIPES:939-945 / 气体 GAS_AREAS:950-956
  const BASE_TIME_BY_KIND = {
    ore: [15, 52.5, 135, 285], mineral: [10, 35, 90, 190], gas: [22.5, 75, 165, 337.5],
  };
  // 部件按 1 代 SHIP_COMPONENT_RECIPES 的实际 level/time 取（本作配方 dur 与 1 代逐值相同）。
  //   ⚠️ 这是「本作物品 → 1 代输入」的映射，公式本体仍逐值照搬，不是新公式。
  const COMPONENT_RECIPE = {
    integrated_hull: { level: 1, time: 63 }, power_core: { level: 1, time: 42 },
    functional_system: { level: 1, time: 18 },
    destroyer_integrated_hull: { level: 15, time: 93 }, destroyer_power_core: { level: 15, time: 62 },
    destroyer_functional_system: { level: 15, time: 28 },
    cruiser_integrated_hull: { level: 35, time: 137 }, cruiser_power_core: { level: 35, time: 93 },
    cruiser_functional_system: { level: 35, time: 42 },
    battleship_integrated_hull: { level: 55, time: 195 }, battleship_power_core: { level: 55, time: 133 },
    battleship_functional_system: { level: 55, time: 60 },
    capital_integrated_hull: { level: 80, time: 420 }, capital_power_core: { level: 80, time: 300 },
    capital_functional_system: { level: 80, time: 180 },
    supercapital_integrated_hull: { level: 100, time: 630 }, supercapital_power_core: { level: 100, time: 450 },
    supercapital_functional_system: { level: 100, time: 270 },
  };
  // 行星产物 level/interval 取 1 代 planets.js（本作 tier 与 1 代 level 略有差异，按 1 代原表）。
  const PLANET_RECIPE = {
    planet_lava: { level: 1, time: 10 }, planet_gas: { level: 1, time: 10 },
    planet_ice: { level: 20, time: 15 }, planet_plasma: { level: 40, time: 18 },
    planet_bio: { level: 60, time: 22 }, planet_mag: { level: 80, time: 30 },
  };
  // 弹药/燃料取本作配方（1 代无对应任务品类，按公式和量纲照搬）。
  const AMMO_RECIPE = { ammo_laser: { level: 1, time: 15 }, ammo_missile: { level: 1, time: 15 }, ammo_cannon: { level: 1, time: 15 } };
  const FUEL_RECIPE = { fuel: { level: 1, time: 15 } };
  // 舰船按「建造所需部件耗时之和」作 standardTimeSec（1 代星图试炼交舰船，无建设点公式）。
  //   ⚠️ 2026-12-02 起船单**不再**套用 rewardPointsOf（见 SHIP_CREDITS_PER_SEC）；本表只保留
  //   buildTimeOf 的 level 输出，供探针/诊断读，不参与船单定价。
  const SHIP_CLASS_LEVEL = { 1: 1, 2: 1, 3: 20, 4: 55, 5: 55, 6: 85, 7: 100 };
  // 船单单价（星币 / 组件工时秒）。2026-12-02 新增，**取代**「船单套用 rewardPointsOf」。
  //   为什么必须换：rewardPointsOf 的 time 项是 clampNum(sec/900, 0, 1) —— 1 代拿它算
  //   「批量资源」（矿单 baseQty 40 × 15 秒 = 600 秒，逼近 900 但不过顶）。船单 qty=1、
  //   单件组件工时 123~8400 秒，除护卫外全部撞 900 秒天花板：
  //   实测 S 档启程级(123s)=1.00 万 vs 山海级(8400s)=1.24 万，68 倍工时差只换 24% 奖励。
  //   推导：T1 启程级 123 秒的现值逐档除 123 得单价 ⇒ T1 船单奖励**逐值不变（零回归）**，
  //   T2/T3 随真实工时线性上升。现值（1 代公式，effort=0.1447）：D 800 / C 2000 / B 4000
  //   / A 6400 / S 10000。
  //   结果：T2 曙光级(1181s) S=9.60 万；T3 天穹级(8040s) S=65.4 万；T3 山海级(8400s) S=68.3 万。
  //   ⚠️ 提议值，待标定。改这张表会同时改变 T1/T2/T3 全部船单奖励。
  const SHIP_CREDITS_PER_SEC = { D: 800 / 123, C: 2000 / 123, B: 4000 / 123, A: 6400 / 123, S: 10000 / 123 };
  function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function valueByLevel(level) { return Math.min(100, Math.round(12 + Math.sqrt(Math.max(1, level) / 90) * 88)); }

  // 1 代 alliance-task-model.js:29-37 原式，逐字等价（只把 var 换 const/let）。
  function rewardPointsOf(tier, materialValue, standardTimeSec, category) {
    const range = TIER_RANGE[tier] || TIER_RANGE.D;
    const material = clampNum(Number(materialValue) || 0, 0, 100) / 100;
    const time = clampNum((Number(standardTimeSec) || 0) / 900, 0, 1);
    const effort = material * 0.6 + time * 0.4;
    const base = range.min + Math.round(effort * (range.max - range.min));
    const multiplier = category === "refining" ? 2
      : (category === "equipment" || category === "ship-component") ? 4 : 1;
    return base * multiplier;
  }
  function creditsOf(tier, tplKind, itemId, qty, enhance) {
    const q = Math.max(1, Number(qty) || 1);
    let level, baseTime;
    if (tplKind === "component" || tplKind === "component_high") {
      const recipe = COMPONENT_RECIPE[itemId] || COMPONENT_RECIPE.power_core;
      level = recipe.level; baseTime = recipe.time;
    } else if (tplKind === "planet") {
      const recipe = PLANET_RECIPE[itemId] || PLANET_RECIPE.planet_lava;
      level = recipe.level; baseTime = recipe.time;
    } else if (tplKind === "ammo") {
      const recipe = AMMO_RECIPE[itemId] || AMMO_RECIPE.ammo_laser;
      level = recipe.level; baseTime = recipe.time;
    } else if (tplKind === "fuel") {
      const recipe = FUEL_RECIPE[itemId] || FUEL_RECIPE.fuel;
      level = recipe.level; baseTime = recipe.time;
    } else if (tplKind === "equipment") {
      // 装备：1 代 make("equipment",...,1,recipe.time) → level 用装备 def.level，time 用 def.time
      const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
      const def = (N && N.Equipment && N.Equipment.byId) ? N.Equipment.byId(itemId) : null;
      level = (def && def.level) || 1; baseTime = (def && def.time) || 18;
    } else if (tplKind === "ship") {
      // 舰船：等级取船体档位，工时取建造部件耗时之和（数据层缓存于 buildTimeOf）
      const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
      const built = buildTimeOf(itemId, N);
      // ⚠️ 2026-12-02：船单**提前返回**，不再走下面统一的 rewardPointsOf（原因见 SHIP_CREDITS_PER_SEC 注释）。
      //   built.time 在 node 探针里若未挂 Data.Recipes 会降级为 123 秒 —— 探针断言请先挂全 Data。
      return Math.max(1, Math.round(built.time * (SHIP_CREDITS_PER_SEC[tier] || SHIP_CREDITS_PER_SEC.D) * q));
    } else {
      const t = clampNum(itemTier(itemId), 1, 4);
      level = TIER_LEVEL[t - 1];
      baseTime = (BASE_TIME_BY_KIND[tplKind] || BASE_TIME_BY_KIND.ore)[t - 1];
    }
    const material = valueByLevel(level);
    const timeSec = baseTime * q;
    const category = tplKind === "mineral" ? "refining"
      : (tplKind === "component" || tplKind === "component_high" || tplKind === "equipment" || tplKind === "ship") ? "ship-component"
      : tplKind;
    // 强化稀有单：1 代没有强化品任务，用固定点数先例（1 代 tacticalTier×(amount/5)）的思路，
    //   按门槛档位 × 星币汇率加成，提议值待标定。
    //   ⚠️ 舰船强化单实际走 shipEnhanceRewardOf（按沉没成本定价），不走这里；本分支只服务装备单。
    const enhBonus = 1 + Math.max(0, Number(enhance) || 0) * 0.5;
    return Math.max(1, Math.round(rewardPointsOf(tier, material, timeSec, category) * CREDITS_PER_POINT * enhBonus));
  }

  // ================================================================
  // 舰船强化单定价（2026-12-02 用户拍板「保留但大幅提价」）
  // ----------------------------------------------------------------
  // 为什么不能用材料价值公式：船强化的真实成本是「星币硬烧」——
  //   单次成本 = 造船料×1 + 星币基数(T1 5万/T2 20万/T3 60万/T4 100万/T5 200万)×N(L)，N(L)=2^floor(L/5)；
  //   成功率随等级下降（制造 Lv20：38/29/24/20/17%），且**失败料照扣、等级不变**。
  //   故 0→+5 期望 21.1 次 ≈ T1 船 105.6 万星币，而旧公式只给 2 万 → 差 51 倍，无人承接。
  // 1 代没有价格锚可抄：星图那条 `+5 精炼泵`换的是试炼进度，不是钱（legion-starmap-pure.html:74）。
  // ⇒ 本作做成可再生星币单，必须覆盖沉没成本。定价 = 期望沉没星币 × 难度系数。
  //   · 基准制造技能取 Lv20（中等玩家）；玩家技能更高则净赚，更低则亏——这正是「技能换收益」。
  //   · 难度系数下限必须 ≥1.0：0.85 会让 D 档单的酬劳低于沉没成本（51.6 万沉没只给 43.9 万），
  //     那种单没人接，等于白占任务板。D 档保本、S 档溢价 45%。
  const ENH_BASELINE_ENG = 20;
  const ENH_DIFF_MULT = { D: 1.00, C: 1.05, B: 1.10, A: 1.25, S: 1.45 };
  // 期望沉没星币（只算 credits 部分；材料是自产，另行计入溢价空间）。
  function shipEnhSunkCost(shipId, targetLevel) {
    const N = (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
    const D = N && N.Data ? N.Data : null;
    const E = N && N.Engine ? N.Engine : null;
    const S = D && D.Ships, ES = E && E.ShipEnhancement, Ch = E && E.EnhancementChance;
    if (!S || !ES || !Ch || !S.shipById || !S.shipBuildCost) return 0;
    const ship = S.shipById(shipId);
    if (!ship) return 0;
    const cls = S.shipClassOf(shipId);
    const creditsBase = ({ 1: 50000, 2: 50000, 3: 200000, 4: 600000, 5: 600000, 6: 1000000, 7: 2000000 })[cls] || 50000;
    const req = ES.reqOf(shipId);
    let total = 0;
    for (let L = 0; L < targetLevel; L++) {
      const n = ES.N(L);
      const p = Math.max(0.05, Ch.chance(ENH_BASELINE_ENG, req, L) || 0.05);
      total += creditsBase * n * (1 / p);
    }
    return total;
  }
  function shipEnhanceRewardOf(shipId, targetLevel, difficulty, qty) {
    const lv = Math.max(0, Number(targetLevel) || 0);
    if (lv <= 0) return 0;
    const sunk = shipEnhSunkCost(shipId, lv);
    if (!sunk) return 0;
    const mult = ENH_DIFF_MULT[difficulty] || 1;
    // 向上取整：D 档系数 1.0 时不能让四舍五入把酬劳压到沉没成本以下（那单就没人接了）
    return Math.max(1, Math.ceil(sunk * mult * Math.max(1, Number(qty) || 1)));
  }

  // 舰船建造工时（部件配方 dur × 数量之和），带缓存；node 探针的 NSK.Data 上没挂 Ships/Recipes 时降级常量。
  const _shipBuildCache = {};
  function buildTimeOf(shipId, N) {
    if (_shipBuildCache[shipId]) return _shipBuildCache[shipId];
    let level = 1, time = 123;
    if (N && N.Ships && N.Recipes && N.Ships.shipBuildCost) {
      const cls = N.Ships.shipClassOf ? N.Ships.shipClassOf(shipId) : 1;
      level = SHIP_CLASS_LEVEL[cls] || SHIP_CLASS_LEVEL[1];
      const cost = N.Ships.shipBuildCost(shipId) || {};
      let sum = 0;
      for (const k in cost) {
        const r = (N.Recipes.COMPONENT || []).find(x => x.out === k);
        if (r) sum += (Number(r.dur) || 0) * (Number(cost[k]) || 0);
      }
      if (sum > 0) time = sum;
    }
    _shipBuildCache[shipId] = { level: level, time: time };
    return _shipBuildCache[shipId];
  }
  function dispatchCreditsOf(tier, skillLv) {
    const material = valueByLevel(Math.max(1, Number(skillLv) || 1) * 10);
    return Math.max(1, Math.round(rewardPointsOf(tier, material, 600, "mineral") * CREDITS_PER_POINT));
  }

  // 按势力 bias 加权挑任务模板（bias 缺省返回 null → 走旧随机链，老势力行为不变）。
  // 新增品类的权重缺省值（bias 里没写时用，保证 12-02 新增品类在所有势力都能出单）。
  //   · 高阶部件/装备/舰船需要 tierHint≥3 才进池（避免新手星系出现交不起的单）。
  //   · 强化装备稀有单单独按 ENHANCE_CHANCE 抽，不占模板权重。
  const EXTRA_KIND_WEIGHT = {
    planet: 3, component_high: 2, ammo: 2, fuel: 2, moon_ore: 2,
    equipment: 1.5, ship: 1,
  };
  // 无 bias 的大型势力（苍穹/赤誓）：1 代是均衡链，不能因为新增品类就把旧四类挤掉。
  //   给一套「接近等权」的缺省表（旧四类权重略高，因 1 代本就以矿材/部件为主）。
  const BALANCED_KIND_WEIGHT = {
    ore: 3, mineral: 3, component: 2.5, gas: 2,
    planet: 2, component_high: 1.5, ammo: 1.5, fuel: 1.5, moon_ore: 1.5,
    equipment: 1, ship: 0.8,
  };
  function weightedTpl(rng, faction, tierHint, allowEnhance) {
    const bias = faction && faction.bias;
    const pool = [];
    for (const t of TEMPLATES) {
      let w = bias
        ? (bias[t.kind] !== undefined ? bias[t.kind] : (EXTRA_KIND_WEIGHT[t.kind] || 0))
        : (BALANCED_KIND_WEIGHT[t.kind] || 0);
      if ((t.kind === "component_high" || t.kind === "equipment" || t.kind === "ship") && tierHint < 3) w = 0;
      if (w > 0) pool.push([t, w]);
    }
    if (!pool.length) return null;
    let total = 0;
    for (const p of pool) total += p[1];
    let r = rng() * total;
    for (const p of pool) { r -= p[1]; if (r <= 0) return p[0]; }
    return pool[pool.length - 1][0];
  }

  // 生成一个任务（确定性 rng）。派遣概率按势力 dispatchChance（缺省 0.34），其余为「提交类」。
  // tier 越高，越可能要部件/图纸、奖励越肥；有 bias 的势力按权重挑提交类型。
  // skillLv（第 4 参，可选）：该势力相关技能的等级上限，决定难度档抽取权重（1 代 chooseTier）。
  //   ⚠️ 2026-12-01：声望改由难度档决定（D/C/B/A/S → 10/18/30/45/65），不再按数量算；
  //   数量只影响星币。难度档同时是 UI 徽章与「任务值不值得做」的唯一判断依据。
  function generateQuest(rng, faction, tierHint, skillLv) {
    const isDispatch = rng() < ((faction && faction.dispatchChance) || 0.34);
    const difficulty = rollTier(rng, skillLv);
    if (isDispatch) {
      const skill = DISPATCH_SKILLS[Math.floor(rng() * DISPATCH_SKILLS.length)];
      const reward = {
        credits: dispatchCreditsOf(difficulty, skillLv),
        rep: repOfTier(difficulty),
      };
      return {
        id: "q_" + Date.now().toString(36) + "_" + Math.floor(rng() * 1e6).toString(36),
        factionId: faction.id,
        mode: "dispatch",
        skill: skill,
        difficulty: difficulty,
        title: DISPATCH_TITLE[skill] || "突发任务",
        reward: reward,
        desc: faction.name + " 发布「" + (DISPATCH_TITLE[skill] || "突发") + "」：需派遣擅长「" + (DISPATCH_SKILL_CN[skill] || "综合") + "」的团员执行（成功率按技能+舰船+出身）。",
      };
    }
    let tpl = weightedTpl(rng, faction, tierHint, true);
    if (!tpl) {
      // 兜底：tierHint 低时只在基础四类里抽（高阶部件/装备/舰船需 tierHint≥3）。
      const roll = rng();
      if (tierHint <= 2 && rng() < 0.28) tpl = TEMPLATES[3]; // 气体
      else if (tierHint >= 2 && roll > 0.25) tpl = TEMPLATES[1 + Math.floor(rng() * 2)];
      else tpl = TEMPLATES[Math.floor(rng() * 2)]; // 矿石/矿材
    }
    const item = tpl.items[Math.floor(rng() * tpl.items.length)];
    const qty = tpl.baseQty + Math.floor(rng() * tpl.baseQty);
    // 熔炼增产任务：矿材类提交任务有概率标记 smeltBoost → 星币 ×2（声望只由难度档给，不随行情浮动）
    const smeltBoost = tpl.kind === "mineral" && rng() < 0.6;
    const boostMult = smeltBoost ? 2 : 1;
    // 强化资产稀有单：tierHint≥3 的装备/舰船提交模板，10% 概率改为 +3~+5 门槛单。
    //   · 1 代星图生效配置里船单全是 +0，唯一强化单是装备 +5（legion-starmap-pure.html:67-74）；
    //     API 本身支持 reqShip(minEnhancement)（legion-starmap-trial.js:1489），
    //     本作 2026-12-02 把强化等级搬回船实例后，船单也具备可判定的强化字段，故一并对齐。
    //   · +3/+4 为梯度扩展，待标定。
    let enhance = 0;
    if ((tpl.kind === "equipment" || tpl.kind === "ship") && tierHint >= 3 && rng() < 0.10) {
      enhance = ENHANCE_TIERS[Math.floor(rng() * ENHANCE_TIERS.length)];
    }
    const reward = {
      // 舰船强化单：按「强化沉没成本 × 难度系数」定价（见 shipEnhanceRewardOf 注释），
      //   因为它的真实成本是星币硬烧 + 失败料照扣，材料价值公式会低估 50 倍。
      // 其余品类：1 代建设点公式（含类别倍率）× 汇率；熔炼增产的 ×2 只作用于矿材单。
      credits: (tpl.kind === "ship" && enhance > 0)
        ? shipEnhanceRewardOf(item, enhance, difficulty, qty)
        : creditsOf(difficulty, tpl.kind, item, qty, enhance) * boostMult,
      // 声望只由难度档给，熔炼增产的双倍只作用于星币（声望是关系凭证，不该被行情放大）
      rep: repOfTier(difficulty),
    };
    const label = (tpl.kind === "equipment" || tpl.kind === "ship")
      ? ((typeof window !== "undefined" && window.NSK && window.NSK.Data)
        ? assetName(tpl.kind, item) : item)
      : itemName(item);
    return {
      id: "q_" + Date.now().toString(36) + "_" + Math.floor(rng() * 1e6).toString(36),
      factionId: faction.id,
      mode: "submit",
      kind: tpl.kind,
      source: tpl.source || "res",
      item: item,
      qty: qty,
      enhance: enhance,
      smeltBoost: smeltBoost,
      difficulty: difficulty,
      reward: reward,
      desc: faction.name + " 需要 " + qty + " 单位「" + label + "」"
        + (enhance ? "（强化 +" + enhance + " 以上）" : "") + "，交付以换取酬劳。"
        + (smeltBoost ? "（熔炼增产 · 双倍星币）" : ""),
    };
  }

  // 装备/舰船显示名（node 探针里 NSK.Data 无对应表时降级为 id）
  function assetName(kind, id) {
    const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    if (!N) return id;
    if (kind === "ship" && N.Ships && N.Ships.shipById) {
      const d = N.Ships.shipById(id); return d ? d.name : id;
    }
    if (kind === "equipment" && N.Equipment && N.Equipment.byId) {
      const d = N.Equipment.byId(id); return d ? d.name : id;
    }
    return id;
  }

  return { FACTIONS, factionById, generateQuest, TEMPLATES, ENHANCE_TIERS, shipEnhSunkCost, shipEnhanceRewardOf };
});
