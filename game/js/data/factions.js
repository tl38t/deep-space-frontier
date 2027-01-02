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
    // ---- 联邦海军（2026-12-04 用户拍板：第 11 家势力，只发战斗任务，不发提交/派遣单）----
    //   · killOnly:true 是「只发击杀单」的唯一标记，generateQuest 与 UI 均按此判断。
    //   · 它的击杀单必须指定 targetFaction（敌方阵营）+ targetBand（敌方船级），星币双倍。
    //   · raid:false：海军是本作新增势力， pirates.js 无其敌方编队，绝不能成为被击毁目标。
    {
      id: "fed_navy", name: "联邦海军", color: "#3f7fd0", tier: "minor", scale: "中型",
      killOnly: true, raid: false,
      blurb: "联邦正规舰队，只发布针对特定敌对势力与舰级的悬赏歼灭令——不问物资，只认战果。",
      contact: { name: "提督 维尔海姆", title: "舰队作战参谋部" },
    },
    // ---- 野怪势力（不发布任务，仅战斗/海盗据点身份）----
    {
      id: "sansha", name: "静默集群", color: "#e8b45a", tier: "major", questGiver: false,
      blurb: "高度同化的机械教团，用星币与资源衡量一切忠诚。（野怪势力，不发布任务）",
      contact: { name: "欧米伽", title: "同步枢机" },
    },
  ];

  // ================================================================
  // 3B · 常规委托倾向（用户确认的 3A 试算配置）
  //   mode[0] = 全板击杀概率，mode[1] = 全板派遣概率；dispatchChance 存的是
  //   「未抽到击杀后的条件概率」，故按 dispatch/(1-kill) 换算；kill=1 时显式 0。
  //   bias：主供 6 / 次供 3 / 其余 1；ship 为最终权重（保留各家稀有度）。
  //   只覆盖发单势力的配置，不改任务板/门槛/奖励/刷新逻辑；旧单不受影响。
  // ================================================================
  const QUEST_MODE_3B = {
    angel: [0.40, 0.20], blood: [0.30, 0.25], mining_guild: [0.10, 0.15],
    salvage_union: [0.15, 0.25], lone_star: [0.10, 0.20], abyssal_inst: [0.10, 0.35],
    bounty_league: [0.65, 0.20], settlers: [0.10, 0.20], federation: [0.20, 0.25],
    fed_navy: [1, 0],
  };
  const QUEST_BIAS_3B = {
    angel:          { main: ["ammo", "equipment"], sub: ["fuel", "component_high"], ship: 0.20 },
    blood:          { main: ["booster", "gas"], sub: ["fuel", "equipment"], ship: 0.20 },
    mining_guild:   { main: ["ore", "mineral"], sub: ["gas", "moon_ore"], ship: 0.194 },
    salvage_union:  { main: ["component", "component_high"], sub: ["mineral", "equipment"], ship: 0.25 },
    lone_star:      { main: ["gas", "fuel"], sub: ["component", "planet"], ship: 0.202 },
    abyssal_inst:   { main: ["booster", "gas"], sub: ["planet", "equipment"], ship: 0.25 },
    bounty_league:  { main: ["ammo", "equipment"], sub: ["booster", "fuel"], ship: 0.25 },
    settlers:       { main: ["planet", "component"], sub: ["fuel", "component_high"], ship: 0.25 },
    federation:     { main: ["ore", "mineral", "component"], sub: ["gas", "fuel"], ship: 0.25 },
  };
  const QUEST_KINDS_3B = ["ore", "mineral", "component", "gas", "planet", "component_high",
    "ammo", "fuel", "moon_ore", "equipment", "booster", "ship"];
  for (const f of FACTIONS) {
    const mode = QUEST_MODE_3B[f.id];
    if (!mode) continue;
    f.killChance = mode[0];
    f.dispatchChance = mode[0] >= 1 ? 0 : mode[1] / (1 - mode[0]); // 显式 0 不被默认值覆盖
    const b = QUEST_BIAS_3B[f.id];
    if (!b) continue; // 海军 killOnly，不发布交付单，无需 bias
    const bias = {};
    for (const k of QUEST_KINDS_3B) bias[k] = b.main.indexOf(k) >= 0 ? 6 : (b.sub.indexOf(k) >= 0 ? 3 : 1);
    bias.ship = b.ship;
    f.bias = bias;
  }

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
    // 装备：2026-12-03 起不再用 3 件代表，改为 equipCatalog() 全集（按制造等级定档，见 EQUIP_TIER_BY_LEVEL）。
    //   items 留空 = 由 equipCatalog 动态供给；传了 allowEquip 白名单则只在该白名单里抽。
    { kind: "equipment", source: "equipment", items: [], baseQty: 1 },
    // 增强剂：2026-12-03 新增。items 留空 = 由 boosterCatalog() 动态供给（常规 17 张）。
    { kind: "booster", source: "booster", items: [], baseQty: 1 },
    // 舰船：1 代星图外环（6 艘，全护卫）/ 中环（5 艘，全巡洋）同款 —— 本作均有对应 shipId。
    //   2026-12-02 补 T3（用户拍板「b」）：战列 10 + 旗舰 5 全部可造舰入池。
    //   1 代内环无船单，故超级旗舰 3 艘 / 泰坦 1 艘仍不入池。
    //   ⚠️ 2026-12-03 用户拍板：本数组只是「候选全集」，实际出单还要过 Engine.Faction.buildableShipIds 白名单
    //     （蓝图 → 核心等级 → 科技/军团/主线，与 production.buildShip 同序），且强化单走同一门禁。
    //     26 艘里有 7 艘需蓝图：rifter / kestrel / atron / miner_frigate / gas_frigate（中立 5 万星币）、
    //     dawnbreaker / crimson_bastion（150 LP）——玩家没买蓝图就不会刷出这些单。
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
  // ================================================================
  // 交付数量随难度档放大（2026-12-03 用户拍板：难度必须影响「任务内容」，不只影响钱）
  // ----------------------------------------------------------------
  // 倍数直接取声望档位比 10 : 18 : 30 : 45 : 65，以 D=1 归一化 ⇒ 1 / 1.8 / 3 / 4.5 / 6.5。
  //   · 只作用于「资源类」批量单（矿/矿材/部件/气体/行星/弹药/燃料/月矿）；
  //     装备、舰船、增强剂是「按件计价的资产」，数量本身已是 1 件，放大无意义
  //     （船按舰级定档、装备按制造等级定档、增强剂按配方等级定档）。
  //   · 星币只按 **√倍数** 放大（D 1 / C 1.34 / B 1.73 / A 2.12 / S 2.55），不 1:1 同步：
  //     1 代 rewardPointsOf 的时间项 clamp(sec/900, 0, 1) 会吃掉超量部分（矿单 40 单位已 600 秒），
  //     若钱完全不放大，S 档会变成「交 6.5 倍货拿同样的钱」的亏本单；若 1:1 放大则双重放大，
  //     实测整体委托收入涨 4.3 倍（高技能段）。取 √ ⇒ S 档价 = D 的 2.55 倍、单位价 = 0.39 倍（批量折扣），
  //     整体通胀压回 1.4~2.0 倍（用户 12-03 拍板「倍数压一压」）。
  //     做法 = 先用「基准量」走 1 代公式得价，再乘 √倍数（基准量与 1 代 qty 语义一致）。
  const QTY_MULT_BY_TIER = Object.freeze({ D: 1, C: 1.8, B: 3, A: 4.5, S: 6.5 });
  // 按件计价的资产类：不参与「难度档数量放大」
  //   · 增强剂**不看本表**：每单固定随机 20~50 瓶，档位只决定声望基准（见 questRepOf），
  //     星币/声望都按瓶数相对 20 等比放大（见 generateQuest 的 booster 分支）。
  const QTY_SCALED_KINDS = Object.freeze({
    ore: 1, mineral: 1, component: 1, component_high: 1, gas: 1,
    planet: 1, ammo: 1, fuel: 1, moon_ore: 1,
  });

  // 船单难度档 = 舰级（2026-12-03 用户拍板）：护卫/驱逐 D、巡洋 C、战列 B、旗舰/超旗 A、泰坦 S。
  //   · 船单 qty 恒为 1，无法用数量体现难度，故改由「造多大的一条船」决定档位。
  //   · 泰坦（舰级 7）目前无交付单（池内最高旗舰），此档为防御性预留。
  const SHIP_TIER_BY_CLASS = Object.freeze({ 1: "D", 2: "D", 3: "C", 4: "B", 5: "A", 6: "A", 7: "S" });

  // 装备单难度档 = 装备制造等级（2026-12-03 用户拍板，与船单「档位 = 舰级」同构）。
  //   · 旧状：装备单只出 3 件代表（t1_small_laser / t3 / t5），档位却由技能随机决定
  //     ⇒ 同一件小型激光炮 I 在 D 档 800、S 档 10000，交的东西与风险完全一样，差 12.5 倍（实测）。
  //   · 新状：先抽装备、再由它的制造等级定档，交旗舰装备才叫 S 档，名实相符。
  //   · 分层与制造门禁对齐（production.equipGateLevel：Lv1-20 核心1 / 21-40 核心2 / 41-60 核心3 / 61+ 核心4）。
  const EQUIP_TIER_BY_LEVEL = function (lv) {
    const l = Number(lv) || 1;
    return l <= 10 ? "D" : l <= 25 ? "C" : l <= 45 ? "B" : l <= 65 ? "A" : "S";
  };
  // 装备候选全集：可造、不含考古文物（`art:` 前缀是 rig 改装件的校准基体，1 代 RIG_TIER_META.calib）。
  //   · requiresBlueprint 的件仍留在全集里，最终由 Engine.Faction.buildableEquipIds 按
  //     「是否已拥有该装备蓝图（state.ownedBlueprints 的 `equipment:<id>` 键）+ 核心等级」过滤。
  //   · 这里只做数据层筛，不读存档（与 TEMPLATES 的定位一致）。
  function equipCatalog() {
    const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const E = N && N.Equipment;
    if (!E) return [];
    const all = E.ALL || E.EQUIPMENT;
    if (!all) return [];
    const arr = Array.isArray(all) ? all : Object.keys(all).map(k => all[k]);
    const out = [];
    for (const d of arr) {
      if (!d || !d.id) continue;
      const cost = d.cost || {};
      let art = false;
      for (const k in cost) { if (k.indexOf("art:") === 0) { art = true; break; } }
      if (art) continue;
      out.push(d.id);
    }
    return out;
  }
  // 从装备白名单里取「当前难度档」那一层的件。
  //   · 为什么先定档再抽件：若先抽件再按等级覆档，出单比例会被各层池子大小决定
  //     （实测 S 层 40 件 → S 档装备单占 41%，声望刷爆）；先定档则档位分布仍由技能段决定（1 代 chooseTier 同源）。
  //   · 该层在玩家白名单里为空（造不出）时，向「档位距离最近」的可用层靠一档，并把实际档位回写给 difficulty。
  function equipPoolForTier(ids, tier, setTier) {
    if (!Array.isArray(ids) || !ids.length) return [];
    const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const E = N && N.Equipment;
    if (!E || !E.byId) return [];
    const tiers = ["D", "C", "B", "A", "S"];
    const byTier = { D: [], C: [], B: [], A: [], S: [] };
    for (const id of ids) {
      const d = E.byId(id);
      if (!d) continue;
      byTier[EQUIP_TIER_BY_LEVEL(d.level)].push(id);
    }
    const idx = Math.max(0, tiers.indexOf(tier));
    let best = -1, bestDist = 99;
    for (let i = 0; i < tiers.length; i++) {
      if (!byTier[tiers[i]].length) continue;
      const dist = Math.abs(i - idx);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    if (best < 0) return [];
    if (typeof setTier === "function") setTier(tiers[best]);
    return byTier[tiers[best]];
  }

  // ================================================================
  // 增强剂（增幅剂 / booster）交付单 —— 2026-12-03 用户拍板新增
  // ----------------------------------------------------------------
  // 1 代无增强剂交付先例（增强剂在 1 代是自用 buff，不进任务目录），本作扩展。
  //   · 池子：只收「材料全是行星产物 + 气体」的常规配方（17 张）。
  //     其余 46 张要 special: 前缀的战术材料（tactic:tN，战斗掉落），会让单子卡在打不到的料上。
  //   · 档位：配方（蓝图）等级分层，与装备单（按制造等级）、船单（按舰级）同一套「档位 = 制造难度」逻辑。
  //   · 价格：1 代公式对增强剂没有类别倍率（装备 ×4、矿材 ×2），用户拍板补 ×1.5。
  //   · 瓶数：**每单随机 20–50 瓶，与难度档无关**（2026-12-03 六次拍板，最终口径）。
  //     难度档决定「20 瓶对应的声望」（D10/C18/B30/A45/S65），不决定瓶数；
  //     瓶数纯粹按 qty/20 等比放大星币与声望（50 瓶 = 20 瓶的 2.5 倍）。
  //     ⚠️ 不再乘 QTY_MULT_BY_TIER（那是资源类批量单口径），也不再走 √ 价格折扣。
  //     用户拍板理由：产增强剂简单，故每单多瓶、单价低；「一瓶给那么多声望」已由
  //     「20 瓶 = 档位基础声望 ×1」解决，声望不再跳到装备/舰船那档倍率。
  const BOOSTER_CREDITS_MULT = 1.5;
  const BOOSTER_QTY_MIN = 20;
  const BOOSTER_QTY_MAX = 50;
  function boosterRecipes() {
    return (typeof window !== "undefined" && window.BOOSTER_RECIPES) ? window.BOOSTER_RECIPES : [];
  }
  function boosterRecipeOf(itemId) {
    const id = String(itemId || "").replace(/^booster:/, "");
    const list = boosterRecipes();
    for (const r of list) if (r && r.id === id) return r;
    return null;
  }
  function boosterCatalog() {
    const out = [];
    for (const r of boosterRecipes()) {
      if (!r || !r.id) continue;
      const cost = r.cost || {};
      let special = false;
      for (const k in cost) { if (k.indexOf("special:") === 0) { special = true; break; } }
      if (special) continue;
      out.push("booster:" + r.id);
    }
    return out;
  }
  // 与 equipPoolForTier 同策：先按 rollTier 定档，再在同档配方里抽；该档无可造件时取最近可用档。
  function boosterPoolForTier(ids, tier, setTier) {
    if (!Array.isArray(ids) || !ids.length) return [];
    const tiers = ["D", "C", "B", "A", "S"];
    const byTier = { D: [], C: [], B: [], A: [], S: [] };
    for (const id of ids) {
      const r = boosterRecipeOf(id);
      if (!r) continue;
      byTier[EQUIP_TIER_BY_LEVEL(r.level)].push(id);
    }
    const idx = Math.max(0, tiers.indexOf(tier));
    let best = -1, bestDist = 99;
    for (let i = 0; i < tiers.length; i++) {
      if (!byTier[tiers[i]].length) continue;
      const dist = Math.abs(i - idx);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    if (best < 0) return [];
    if (typeof setTier === "function") setTier(tiers[best]);
    return byTier[tiers[best]];
  }


  // 强化装备稀有单门槛（1 代星图唯一实例 = +5；+3/+4 为本作扩展梯度，待标定）
  const ENHANCE_TIERS = [3, 4, 5];
  // 强化资产单声望倍率（2026-12-02 用户拍板：星币不提价，改用「发布方声望」补偿强化投入）。
  //   · 归属仍是发布任务的势力（grantAndRefresh 给 f.rep），装备/船自身的 faction 字段不参与。
  //   · 1 代无强化单额外声望先例（星图 +5 精炼泵换试炼进度、联盟任务只给建设点），本作为扩展。
  //   · 倍率乘在难度档 10/18/30/45/65 上，+0 单 ×1 不受影响；与星币定价完全解耦。
  const ENH_REP_MULT = { 3: 1.5, 4: 2, 5: 3 };
  // 交付类声望倍率（2026-12-02 用户拍板，替代原先「全品类同档」）。
  //   · 1 代建设点类别倍率是 1/2/4；本作用户下调为 1/2/2.5，故不照搬 4。
  //   · 矿/气/行星/弹药/燃料/月矿仍 ×1；派遣单无物资，也走 ×1。
  //   · 舰船单独按舰级给倍率（见 SHIP_REP_MULT），不再叠这里的品类倍率。
  const REP_MULT_BY_KIND = {
    ore: 1, gas: 1, planet: 1, ammo: 1, fuel: 1, moon_ore: 1,
    mineral: 2, component: 2.5, component_high: 2.5, equipment: 2.5,
    // 增强剂（2026-12-03 六次拍板）：20 瓶 = 档位基础声望（D10/C18/B30/A45/S65），
    //   故品类倍率退为 1，瓶数等比放大部分在 questRepOf 里按 qty/20 算（不在此表）。
    booster: 1,
  };
  // 舰船交付声望倍率：用户给的 6 档（护卫/驱逐/巡洋/战列/旗舰/超级旗舰）。
  //   ⚠️ 泰坦（舰级 7）不做交付任务：TEMPLATES 的 ship 池不含泰坦，这里也不设 7 档；
  //   若将来误入池，防御性按超旗上限 20 处理，绝不新增泰坦任务。
  const SHIP_REP_MULT = { 1: 2.5, 2: 4, 3: 6, 4: 9, 5: 13, 6: 20 };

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
  // 配方数据双环境解析：浏览器走 NSK.Data，node 探针走同目录 require。
  function recipesApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Recipes) return window.NSK.Data.Recipes;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./recipes.js"); } catch (e) { return null; }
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
  // 舰船数据双环境解析（浏览器走 NSK.Data，node 探针走同目录 require）。
  function shipDataApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Ships) return window.NSK.Data.Ships;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./ships.js"); } catch (e) { return null; }
    }
    return null;
  }
  // 海盗数据双环境解析（击杀任务取敌舰赏金 / 舰级中文名）。
  function piratesDataApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Pirates) return window.NSK.Data.Pirates;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./pirates.js"); } catch (e) { return null; }
    }
    return null;
  }

  // ★ 2026-12-04：1 代 ISK → 本作星币。唯一真源 data/resources.js 的 ISK_TO_CREDITS（46，
  //   由「1 代行星部署 138,000 ISK ↔ 本作 3,000 星币」推出）。
  //   凡取值来自 1 代 isk/iskDrop 的星币都必须过这里，否则相对本作自建价贵 46 倍。
  const ISK_TO_CREDITS_FALLBACK = 46;
  function iskToCredits(n) {
    const v = Number(n) || 0;
    if (!(v > 0)) return 0;
    let rate = ISK_TO_CREDITS_FALLBACK;
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Resources) {
      const r = Number(window.NSK.Data.Resources.ISK_TO_CREDITS);
      if (r > 0) rate = r;
    }
    return Math.round(v / rate);
  }
  // 任务声望唯一出口：难度档 × 品类/舰级倍率 × 强化倍率。
  // 舰船用舰级表（不再叠品类倍率），其余走品类表；派遣单无 kind 走 ×1。
  // 增强剂（12-03 六次拍板）：20 瓶 = 该档基础声望（D10/C18/B30/A45/S65），
  //   实际瓶数按 qty/20 等比放大（50 瓶 = ×2.5）；星币在同口径下等比，故单价不随瓶数变。
  function questRepOf(kind, item, difficulty, enhance, qty) {
    let mult = REP_MULT_BY_KIND[kind] || 1;
    if (kind === "ship") {
      const S = shipDataApi();
      const cls = (S && S.shipClassOf) ? S.shipClassOf(item) : 1;
      mult = SHIP_REP_MULT[cls] || SHIP_REP_MULT[6]; // 无泰坦单，越界按超旗封顶
    }
    const boost = (kind === "booster")
      ? Math.max(1, Number(qty) || BOOSTER_QTY_MIN) / BOOSTER_QTY_MIN : 1;
    return Math.max(1, Math.round(repOfTier(difficulty) * mult * (ENH_REP_MULT[enhance] || 1) * boost));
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
  // 资源交付单的「可产出门禁」（2026-12-03，对齐 1 代 eligible() 的职责）
  // ----------------------------------------------------------------
  // 1 代 alliance-task-model.js:45-48 用 skillLevel(state, item.skill) >= item.requiredLevel
  // 保证不会派发玩家还产不出的材料。本作此前只抄了 chooseTier（按技能抽难度档），漏了这一步，
  // 导致新档能抽到需核心 Lv4（bodyLevelReq 3）才能炼的 px_alloy（= 1 代超噬矿）。
  // ⚠️ 1 代的 requiredLevel 是「该材料的生产门槛」；本作同一职责的真值是 Recipes.SMELT.bodyLevelReq，
  //    不能照搬 1 代的 refining level —— 本作精炼在舰基端跑、无成员技能门禁，照搬会凭空砍掉
  //    ni/bo 等新档本来就能炼的材料。矿石/气体/月矿/行星产物在本作无硬门槛（越级稀缺可采 /
  //    星图 trialOpen 管阶段），高舰种部件与装备/舰船另有 tierHint + 可造白名单，故这里不重复加。
  // ================================================================
  function resourceCatalog() {
    const out = [], seen = Object.create(null);
    for (const t of TEMPLATES) {
      if (t.source !== "res") continue;
      for (const id of t.items) if (!seen[id]) { seen[id] = 1; out.push(id); }
    }
    return out;
  }
  function resourceRequirementOf(id, kind) {
    const R = (typeof window !== "undefined" && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const m = R && R.meta ? R.meta(id) : null;
    const cat = (m && m.cat) || kind;
    const Recipes = recipesApi();
    // 高级部件（component_high/component）：按真实制造配方推导门槛——
    //   核心等级取配方自身 bodyLevelReq 与各矿材输入（Recipes.SMELT.bodyLevelReq）的最大值；
    //   必要科技收集配方与矿材冶炼的 requiresTech；morph_alloy 输入标记 needBand5（由引擎按开放星域 band5 可及性放行）。
    if (cat === "component") {
      const cr = (Recipes && Recipes.COMPONENT) ? Recipes.COMPONENT.find(x => x.out === id) : null;
      if (!cr) return {};
      let bodyLevel = Number(cr.bodyLevelReq) || 0;
      const techs = [];
      let needBand5 = false;
      const addTech = (t) => { if (t && techs.indexOf(t) < 0) techs.push(t); };
      if (cr.requiresTech) addTech(cr.requiresTech);
      for (const k in (cr.in || {})) {
        const km = (R && R.meta) ? R.meta(k) : null;
        if (!km || km.cat !== "mineral") continue;
        const sr = (Recipes.SMELT) ? Recipes.SMELT.find(x => x.out === k) : null;
        if (sr) {
          bodyLevel = Math.max(bodyLevel, Number(sr.bodyLevelReq) || 0);
          addTech(sr.requiresTech);
        } else if (k === "morph_alloy") {
          needBand5 = true;
        }
      }
      return { bodyLevel: bodyLevel, requiresTech: techs, needBand5: needBand5 };
    }
    if (cat !== "mineral") return {}; // 其余品类无本作生产硬门槛，保持原行为
    const r = Recipes && Recipes.SMELT ? Recipes.SMELT.find(x => x.out === id) : null;
    return r ? { bodyLevel: Number(r.bodyLevelReq) || 0 } : {};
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
  // #87（2027-01-01 用户拍板方案 A）：矿石交付委托按资源 tier 乘稀有度系数——
  // 1 代 rewardPointsOf 的 time clamp(sec/900,0,1) 与 D 档区间 [2,4] 会把高阶矿压到顶格 4 点，
  // 导致极星矿(tier4)与一阶基础矿仅差 33%。只作用于 ore 品类；其余品类与 1 代公式本体不动，
  // 声望 questRepOf 也保持 1 代口径不变。
  const ORE_RARITY_MULT = Object.freeze([1.0, 1.2, 1.8, 3.0]);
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
  // ⚠️ 2026-12-03 起：船单档位改由舰级决定，**只有 S 项（10000/123）还参与定价**——
  //   档位若再参与价格，护卫（D）= 800、巡洋（C）= 1.92 万，均低于造舰料钱，成废单。
  //   D/C/B/A 四项保留仅为对照与探针基线，改它们不再影响船单价格。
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
    let level, baseTime, rarityMult = 1;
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
    } else if (tplKind === "booster") {
      // 增强剂：等级/工时取 1 代配方（boosters.js 的 level/time），价格另乘 BOOSTER_CREDITS_MULT。
      const r = boosterRecipeOf(itemId);
      level = (r && r.level) || 1; baseTime = (r && r.time) || 20;
    } else if (tplKind === "ship") {
      // 舰船：等级取船体档位，工时取建造部件耗时之和（数据层缓存于 buildTimeOf）
      const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
      const built = buildTimeOf(itemId, N);
      // ⚠️ 2026-12-02：船单**提前返回**，不再走下面统一的 rewardPointsOf（原因见 SHIP_CREDITS_PER_SEC 注释）。
      //   built.time 在 node 探针里若未挂 Data.Recipes 会降级为 123 秒 —— 探针断言请先挂全 Data。
      // ⚠️ 2026-12-03：船单价格与难度档**解耦**，统一用工时单价 SHIP_CREDITS_PER_SEC.S（= 10000/123 星币/秒）。
      //   原因：档位改由舰级决定后，若仍按档位单价查表，护卫（D 档）= 800 星币 / 巡洋（C 档）= 1.92 万，
      //   造一条船的料钱都不止这个数，直接成废单。改法 = 让「造多大的船」只由工时体现价格、
      //   「档位」只管声望与徽章；数值与 12-02 拍板的 S 档线性定价逐值一致（不新造价格体系）。
      return Math.max(1, Math.round(built.time * SHIP_CREDITS_PER_SEC.S * q));
    } else {
      const t = clampNum(itemTier(itemId), 1, 4);
      level = TIER_LEVEL[t - 1];
      baseTime = (BASE_TIME_BY_KIND[tplKind] || BASE_TIME_BY_KIND.ore)[t - 1];
      if (tplKind === "ore") rarityMult = ORE_RARITY_MULT[t - 1] || 1;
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
    // 增强剂：1 代公式无类别倍率，用户 12-03 拍板补 ×1.5（装备 ×4、矿材 ×2 同属该类倍率）。
    const kindMult = tplKind === "booster" ? BOOSTER_CREDITS_MULT : 1;
    return Math.max(1, Math.round(rewardPointsOf(tier, material, timeSec, category) * CREDITS_PER_POINT * enhBonus * kindMult * rarityMult));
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
    // ★ 2026-12-04：上表是 1 代 SHIP_ENHANCEMENT_ISK_BY_TIER 的 ISK 量级，必须 ÷46 换成本作星币，
    //   否则「强化一次的星币成本」与「一轮战斗的星币收益」会差 46 倍（强化单酬劳也跟着虚高 46 倍）。
    const creditsBaseC = iskToCredits(creditsBase);
    const req = ES.reqOf(shipId);
    let total = 0;
    for (let L = 0; L < targetLevel; L++) {
      const n = ES.N(L);
      const p = Math.max(0.05, Ch.chance(ENH_BASELINE_ENG, req, L) || 0.05);
      total += creditsBaseC * n * (1 / p);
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
    // 舰船单调稀（2026-12-02 用户拍板）：原 1 → 0.25，约 4× 稀有；
    // 声望倍率抬高后必须压出率，否则「交船刷声望」会挤掉整条工业链任务。
    equipment: 1.5, ship: 0.25,
    // 增强剂（2026-12-03）：与装备同权重；数量档位都放开后不宜太肥。
    booster: 1.5,
  };
  // 无 bias 的大型势力（苍穹/赤誓）：1 代是均衡链，不能因为新增品类就把旧四类挤掉。
  //   给一套「接近等权」的缺省表（旧四类权重略高，因 1 代本就以矿材/部件为主）。
  const BALANCED_KIND_WEIGHT = {
    ore: 3, mineral: 3, component: 2.5, gas: 2,
    planet: 2, component_high: 1.5, ammo: 1.5, fuel: 1.5, moon_ore: 1.5,
    equipment: 1, ship: 0.2, booster: 1,
  };
  // 资源模板的可交物品：传入白名单时只留玩家可产出的 id（1 代 eligible 口径）。
  function itemsForTpl(t, allowRes) {
    if (!allowRes || t.source !== "res") return t.items;
    return t.items.filter(id => allowRes.indexOf(id) >= 0);
  }
  function weightedTpl(rng, faction, tierHint, allowEnhance, skipShip, skipEquip, skipBooster, allowRes) {
    const bias = faction && faction.bias;
    const pool = [];
    for (const t of TEMPLATES) {
      let w = bias
        ? (bias[t.kind] !== undefined ? bias[t.kind] : (EXTRA_KIND_WEIGHT[t.kind] || 0))
        : (BALANCED_KIND_WEIGHT[t.kind] || 0);
      if ((t.kind === "component_high" || t.kind === "equipment" || t.kind === "booster" || t.kind === "ship") && tierHint < 3) w = 0;
      // 船单可造门禁：白名单为空时整类船单不出（避免刷出玩家造不出来的船）。
      if (skipShip && t.kind === "ship") w = 0;
      // 装备可造门禁（2026-12-03）：白名单为空时整类装备单不出，避免刷出核心等级/蓝图不够的件。
      if (skipEquip && t.kind === "equipment") w = 0;
      // 增强剂门禁：白名单为空（全是需蓝图但没买）时整类不出。
      if (skipBooster && t.kind === "booster") w = 0;
      // 资源门禁（2026-12-03）：整类物品全被过滤掉时该类不出，避免权重空耗。
      if (w > 0 && t.source === "res" && allowRes && !itemsForTpl(t, allowRes).length) w = 0;
      if (w > 0) pool.push([t, w]);
    }
    if (!pool.length) return null;
    let total = 0;
    for (const p of pool) total += p[1];
    let r = rng() * total;
    for (const p of pool) { r -= p[1]; if (r <= 0) return p[0]; }
    return pool[pool.length - 1][0];
  }

  // ================================================================
  // 战斗（击杀）任务 —— 2026-12-03 用户拍板的本作扩展（1 代无先例）。
  //   · A 口径：按舰种/band 出击杀单，不指定具体敌舰型号；band 即舰级 1~7。
  //   · 每单数量在 40~200 之间随机；星币与声望都按数量相对 40 等比例放大。
  //   · 门禁：按玩家拥有过的「最高船级」抽 band，上限 min(船级, 7)（见 faction.js 的 highestShipClass）。
  //   · 报酬：星币 = 该 band 普通敌舰赏金(iskDrop) × qty × 难度系数；声望 = 档位基础值 × qty/40。
  //   · 进度由战斗结算按 r.band 累加（settle.js → Faction.recordKillProgress），刷新保留有进度的单。
  // ================================================================
  const KILL_QTY_MIN = 40;
  const KILL_QTY_MAX = 200;
  const KILL_CHANCE = 0.22;                    // 提交/派遣之外的第三类占比（提议值待标定）
  const KILL_CREDIT_MULT = { D: 1.0, C: 1.15, B: 1.3, A: 1.5, S: 1.7 };
  const KILL_BAND_CAP = 7;
  // 玩家可打架的 band：星图据点封顶 5；band6/7 敌舰虽已搬入，但入口（死亡空间 10/10）未开。
  //   → 抽单上限取 min(玩家最高船级, KILL_FIGHTABLE_BAND)，杜绝刷出打不到的死单。
  const KILL_FIGHTABLE_BAND = 5;
  // 击杀悬赏按敌舰战斗 band 分档：band1~5（护卫→旗舰）依次对应 D/C/B/A/S。
  // 这是悬赏目标的战斗难度；交付舰船仍沿用 SHIP_TIER_BY_CLASS 的分组规则。
  const KILL_TIER_BY_BAND = Object.freeze({ 1: "D", 2: "C", 3: "B", 4: "A", 5: "S", 6: "S", 7: "S" });
  function killTierOfBand(band) {
    const b = Math.max(1, Math.min(KILL_BAND_CAP, Math.floor(Number(band) || 1)));
    return KILL_TIER_BY_BAND[b];
  }
  function killCreditsOf(band, difficulty, qty) {
    const P = piratesDataApi();
    let isk = 0;
    if (P && P.fleetFor) {
      const fl = P.fleetFor(band, "angel");
      const normal = fl && fl.ships && fl.ships.find(s => s.kind === "normal");
      isk = (normal && normal.iskDrop) || 0;
    }
    // ★ 2026-12-04：iskDrop 是 1 代 ISK，必须 ÷46 换成星币（唯一汇率见 data/resources.js ISK_TO_CREDITS）。
    //   此前直接用 iskDrop × 数量当星币发（band1 ×40 = 20,000），与真实战斗收益（band1 一轮 670 星币）
    //   差 46 倍 —— 同一件事两套价，和「星带打 50 艘给 120」是同一个 bug 的两头。
    const count = Math.max(1, Math.floor(Number(qty) || KILL_QTY_MIN));
    return Math.max(1, iskToCredits(isk * count * (KILL_CREDIT_MULT[difficulty] || 1)));
  }
  function killRepOf(difficulty, qty) {
    const count = Math.max(1, Math.floor(Number(qty) || KILL_QTY_MIN));
    return Math.max(1, Math.round(repOfTier(difficulty) * count / KILL_QTY_MIN));
  }
  // targetBand：从 1..min(maxShipClass, cap) 里按权重抽，越高档越稀有（近似 1 代的档位梯度）。
  // allowedBands（2C，可选）：当前许可下开放星域实际存在的 band；传入空数组表示无合法目标 → 返回 0。
  // 不传时保持旧探针/旧调用的原有序列与结果。
  function rollKillBand(rng, maxShipClass, allowedBands) {
    const cap = Math.min(KILL_BAND_CAP, Math.max(1, Number(maxShipClass) || 1), KILL_FIGHTABLE_BAND);
    if (Array.isArray(allowedBands)) {
      const legal = allowedBands.map(Number).filter(b => b >= 1 && b <= cap);
      if (!legal.length) return 0;
      const w = b => Math.max(1, 6 - b);
      let total = 0; for (const b of legal) total += w(b);
      let r = rng() * total;
      for (const b of legal) { r -= w(b); if (r <= 0) return b; }
      return legal[0];
    }
    const weights = [];
    let total = 0;
    for (let b = 1; b <= cap; b++) { const w = Math.max(1, 6 - b); weights.push(w); total += w; }
    let r = rng() * total;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i + 1; }
    return 1;
  }
  // 联邦海军击杀单的目标敌方阵营（pirates.js 真实存在的三家，绝不含 fed_navy 自己）。
  const NAVY_TARGET_FACTIONS = ["angel", "blood", "sansha"];
  const NAVY_CREDITS_MULT = 2;  // 2026-12-04 用户拍板：联邦海军任务星币 = 正常双倍
  function killRewardCreditsOf(band, difficulty, killOnly, qty) {
    return killCreditsOf(band, difficulty, qty) * (killOnly ? NAVY_CREDITS_MULT : 1);
  }
  // killCtx（2C，可选）：{bands:[开放 band], combos:["band:faction"]}。不传时完全保持旧序列。
  // 联邦海军在合法组合里先按原 band 权重抽 band、再在该 band 的合法阵营里等概率抽阵营（仍消耗 2 次 rng）。
  function makeKillQuest(rng, faction, rolledDifficulty, maxShipClass, killCtx) {
    const killOnly = !!(faction && faction.killOnly);
    const ctx = (killCtx && typeof killCtx === "object") ? killCtx : null;
    let band = 0, targetFaction = null;
    if (killOnly && ctx && Array.isArray(ctx.combos)) {
      const cap = Math.min(KILL_BAND_CAP, Math.max(1, Number(maxShipClass) || 1), KILL_FIGHTABLE_BAND);
      const legal = ctx.combos.map(String).filter(c => {
        const p = c.split(":");
        return Number(p[0]) >= 1 && Number(p[0]) <= cap && NAVY_TARGET_FACTIONS.indexOf(p[1]) >= 0;
      });
      if (!legal.length) return null;
      const bands = [];
      for (const c of legal) { const b = Number(c.split(":")[0]); if (bands.indexOf(b) < 0) bands.push(b); }
      const w = b => Math.max(1, 6 - b);
      let total = 0; for (const b of bands) total += w(b);
      let r = rng() * total;
      for (const b of bands) { r -= w(b); if (r <= 0) { band = b; break; } }
      if (!band) band = bands[0];
      const facs = legal.filter(c => Number(c.split(":")[0]) === band).map(c => c.split(":")[1]);
      targetFaction = facs[Math.floor(rng() * facs.length)];
    } else {
      band = rollKillBand(rng, maxShipClass, ctx && Array.isArray(ctx.bands) ? ctx.bands : undefined);
      if (!band) return null;
      // 联邦海军旧口径（无上下文）：band 与阵营分别随机，保持钉桩探针序列。
      if (killOnly) targetFaction = NAVY_TARGET_FACTIONS[Math.floor(rng() * NAVY_TARGET_FACTIONS.length)];
    }
    // 悬赏档位由实际目标舰级决定；rolledDifficulty 仍由调用方先抽取，以保持既有 RNG 序列稳定。
    const difficulty = killTierOfBand(band);
    const P = piratesDataApi();
    const cls = (P && P.CLASS_CN && P.CLASS_CN[band]) ? P.CLASS_CN[band] : ("舰级 " + band);
    const targetName = (P && P.FACTION_NAME && P.FACTION_NAME[targetFaction]) ? P.FACTION_NAME[targetFaction] : (targetFaction || "");
    const qty = KILL_QTY_MIN + Math.floor(rng() * (KILL_QTY_MAX - KILL_QTY_MIN + 1));
    const credits = killRewardCreditsOf(band, difficulty, killOnly, qty);
    return {
      id: "q_" + Date.now().toString(36) + "_" + Math.floor(rng() * 1e6).toString(36),
      factionId: faction.id,
      mode: "kill",
      kind: "kill",
      band: band,
      qty: qty,
      progress: 0,
      difficulty: difficulty,
      targetFaction: targetFaction,
      targetBand: band,
      reward: {
        credits: credits,
        rep: killRepOf(difficulty, qty),
      },
      desc: killOnly
        ? (faction.name + " 悬赏歼灭【" + targetName + "】" + cls + " " + qty + " 艘，仅击毁该势力该舰级计入进度。")
        : (faction.name + " 悬赏击沉 " + cls + " " + qty + " 艘，在据点战斗中累计击坠即可领取酬劳。"),
    };
  }

  // 生成一个任务（确定性 rng）。三类：击杀(kill) / 派遣(dispatch) / 提交(submit)。
  // tier 越高，越可能要部件/图纸、奖励越肥；有 bias 的势力按权重挑提交类型。
  // skillLv（第 4 参，可选）：该势力相关技能的等级上限，决定难度档抽取权重（1 代 chooseTier）。
  // maxShipClass（第 5 参，可选）：玩家拥有过的最高船级，用于击杀单门禁；缺省 1。
  // allowShips（第 6 参，可选）：玩家当前「造得出来」的舰船 id 白名单（Engine.Faction.buildableShipIds 算出）。
  //   2026-12-03 用户拍板：交付船单（含强化单）一律按「玩家能造的船」门禁，不刷造不出来的船。
  // allowEquip（第 7 参，可选）：玩家当前「造得出来」的装备 id 白名单（Engine.Faction.buildableEquipIds 算出）。
  //   2026-12-03 用户拍板：装备单档位改由装备制造等级决定（EQUIP_TIER_BY_LEVEL），同时按可造门禁过滤。
  //   传 null/undefined = 不限制（走 equipCatalog 全集，供探针与旧调用）；传空数组 = 整类不出。
  //   ⚠️ 2026-12-01：声望改由难度档决定（D/C/B/A/S → 10/18/30/45/65），不再按数量算；
  //   数量只影响星币。难度档同时是 UI 徽章与「任务值不值得做」的唯一判断依据。
  // allowBoost（第 8 参，可选）：增强剂可造白名单（Engine.Faction.buildableBoosterIds）。
  //   2026-12-03 用户拍板新增增强剂交付单：档位=配方等级、价格 ×1.5、数量随档放大。
  // 派遣单构造抽成独立函数：正常派遣与「无合法交付候选」兜底共用，避免重复代码。
  function makeDispatchQuest(rng, faction, difficulty, skillLv) {
    const skill = DISPATCH_SKILLS[Math.floor(rng() * DISPATCH_SKILLS.length)];
    return {
      id: "q_" + Date.now().toString(36) + "_" + Math.floor(rng() * 1e6).toString(36),
      factionId: faction.id,
      mode: "dispatch",
      skill: skill,
      difficulty: difficulty,
      title: DISPATCH_TITLE[skill] || "突发任务",
      reward: { credits: dispatchCreditsOf(difficulty, skillLv), rep: repOfTier(difficulty) },
      desc: faction.name + " 发布「" + (DISPATCH_TITLE[skill] || "突发") + "」：需派遣擅长「" + (DISPATCH_SKILL_CN[skill] || "综合") + "」的团员执行（成功率按技能、舰船、势力亲和及任务难度综合判定）。",
    };
  }
  // killCtx（第 10 参，可选，2C）：Engine.Faction.killContextFor 给出的开放星域敌人 band/阵营组合。
  // 不传时完全兼容旧探针与缺省调用（旧随机口径不变）。
  function generateQuest(rng, faction, tierHint, skillLv, maxShipClass, allowShips, allowEquip, allowBoost, allowRes, killCtx) {
    let difficulty = rollTier(rng, skillLv);
    // 联邦海军（killOnly）：只发击杀单；无合法目标时返回 null（空板），不生成其它类型。
    if (faction && faction.killOnly) return makeKillQuest(rng, faction, difficulty, maxShipClass, killCtx);
    // 抽取顺序固定：先难度档 → 再判定是否击杀单（消耗 1 次 rng）→ 派遣/提交。
    // 击杀目标不合法时沿用后续抽取（不在本 tick 重复掷骰），不写空订单。
    // 3B：势力击杀概率配置化；未配置的势力/旧调用仍走 KILL_CHANCE（0.22），保持兼容。
    const killChance = (faction && faction.killChance !== undefined) ? faction.killChance : KILL_CHANCE;
    if (rng() < killChance) {
      const kq = makeKillQuest(rng, faction, difficulty, maxShipClass, killCtx);
      if (kq) return kq;
    }
    // 显式 0 必须保留，不能被默认值 0.34 覆盖（海军 killOnly 在上文已返回）。
    const dispatchChance = (faction && faction.dispatchChance !== undefined) ? faction.dispatchChance : 0.34;
    const isDispatch = rng() < dispatchChance;
    if (isDispatch) return makeDispatchQuest(rng, faction, difficulty, skillLv);
    // 船单可造门禁（2026-12-03）：白名单与船模板求交，交为空则整类船单不出。
    //   白名单判据与造舰入口 production.buildShip 同序（蓝图 → 核心等级 → 科技/军团/主线），见 Engine.Faction.buildableShipIds。
    const shipTpl = TEMPLATES.find(t => t.kind === "ship") || null;
    const allow = Array.isArray(allowShips) ? allowShips : null;
    const shipPool = (allow && shipTpl)
      ? shipTpl.items.filter(sid => allow.indexOf(sid) >= 0)
      : (shipTpl ? shipTpl.items : []);
    // 装备可造门禁（2026-12-03）：与船单同构。allowEquip 未传则不限制（走全集，探针/旧调用）。
    const allowEq = Array.isArray(allowEquip) ? allowEquip : null;
    const equipPool = (allowEq && allowEq.length) ? allowEq : (allowEq ? [] : equipCatalog());
    // 增强剂可造门禁（2026-12-03）：同一套语义。
    const allowBo = Array.isArray(allowBoost) ? allowBoost : null;
    const boostPool = (allowBo && allowBo.length) ? allowBo : (allowBo ? [] : boosterCatalog());
    let tpl = weightedTpl(rng, faction, tierHint, true, !!(allow && !shipPool.length), !!(allowEq && !equipPool.length), !!(allowBo && !boostPool.length), allowRes);
    // 2C：候选池为空时不再回退到未过滤的完整模板池；改走合法派遣（无合法击杀也可回退）。
    if (!tpl) return makeDispatchQuest(rng, faction, difficulty, skillLv);
    // 船单按可造白名单抽具体船（含强化单同门禁）；装备单在「同档池」里抽；资源单在可产白名单里抽；其它照旧。
    let itemPool = itemsForTpl(tpl, allowRes);
    if (tpl.kind === "ship" && allow && shipPool.length) itemPool = shipPool;
    else if (tpl.kind === "equipment") itemPool = equipPoolForTier(equipPool, difficulty, function (t) { difficulty = t; });
    else if (tpl.kind === "booster") itemPool = boosterPoolForTier(boostPool, difficulty, function (t) { difficulty = t; });
    if (!itemPool || !itemPool.length) return makeDispatchQuest(rng, faction, difficulty, skillLv);
    const item = itemPool[Math.floor(rng() * itemPool.length)];
    // 船单：档位由舰级决定，不用 rollTier 的随机结果（上面那次 rng 消耗保留，序列不变）。
    if (tpl.kind === "ship") {
      const S = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
      const cls = (S && S.shipClassOf) ? S.shipClassOf(item) : 0;
      if (cls && SHIP_TIER_BY_CLASS[cls]) difficulty = SHIP_TIER_BY_CLASS[cls];
    }
    // 基准量 = 1 代口径的随机批量；资源类再按难度档放大（资产类恒 1，mult=1）。
    //   ⚠️ 这一行照常消耗一次 rng（即使增强剂不用它），保持抽取序列可复现。
    const baseQty = tpl.baseQty + Math.floor(rng() * tpl.baseQty);
    const qtyMult = QTY_SCALED_KINDS[tpl.kind] ? (QTY_MULT_BY_TIER[difficulty] || 1) : 1;
    // 增强剂：瓶数 = 每单随机 20~50，与难度档无关（2026-12-03 六次拍板）。
    //   上面 baseQty 那次 rng 消耗保留，这里只取增强剂自己的瓶数随机。
    const qty = (tpl.kind === "booster")
      ? BOOSTER_QTY_MIN + Math.floor(rng() * (BOOSTER_QTY_MAX - BOOSTER_QTY_MIN + 1))
      : Math.max(1, Math.round(baseQty * qtyMult));
    // 强化资产稀有单：tierHint≥3 的装备/舰船提交模板，10% 概率改为 +3~+5 门槛单。
    //   · 1 代星图生效配置里船单全是 +0，唯一强化单是装备 +5（legion-starmap-pure.html:67-74）；
    //     API 本身支持 reqShip(minEnhancement)（legion-starmap-trial.js:1489），
    //     本作 2026-12-02 把强化等级搬回船实例后，船单也具备可判定的强化字段，故一并对齐。
    //   · +3/+4 为梯度扩展，待标定。
    let enhance = 0;
    if ((tpl.kind === "equipment" || tpl.kind === "ship") && tierHint >= 3 && rng() < 0.10) {
      enhance = ENHANCE_TIERS[Math.floor(rng() * ENHANCE_TIERS.length)];
      if (tpl.kind === "equipment" && isDroneItem(item)) enhance = 0;
    }
    const reward = {
      // 舰船强化单：按「强化沉没成本 × 难度系数」定价（见 shipEnhanceRewardOf 注释），
      //   因为它的真实成本是星币硬烧 + 失败料照扣，材料价值公式会低估 50 倍。
      // 其余品类：1 代建设点公式（含类别倍率）× 汇率（矿材单已含 1 代 refining ×2，不再叠本作自创倍增）。
      //   ⚠️ 2026-12-03：公式吃「基准量」（1 代口径），再乘难度档数量倍数的 **平方根**。
      //     为什么是 √ 而不是 1:1：数量与价格同时 ×6.5 会双重放大，实测整体委托收入涨 4.3 倍（高技能段）；
      //     取 √ 后 S 档价格 = D 的 2.55 倍、单位价 = D 的 0.39 倍（批量折扣），
      //     既保留「难度影响内容」，又把整体通胀压回 1.4~2.0 倍（用户 12-03 拍板）。
      // 增强剂：1 代公式的 timeSec 有 clamp(sec/900, 0, 1)，整批算价会被 20 瓶一次打满
      //   （实测 20 瓶传奇与 1 瓶同价 4,800），等于「交 20 瓶拿 1 瓶的钱」。
      //   故改为**单瓶价 × 瓶数**（严格等比）：20 瓶拿 20 份、50 瓶拿 50 份，单价不随瓶数变，
      //   也不叠资源类那套 √ 批量折扣（增强剂瓶数不随难度档放大，难度只定单瓶价与声望基准）。
      credits: (tpl.kind === "ship" && enhance > 0)
        ? shipEnhanceRewardOf(item, enhance, difficulty, qty)
        : (tpl.kind === "booster")
          ? Math.max(1, Math.round(creditsOf(difficulty, "booster", item, 1, enhance) * qty))
          : Math.max(1, Math.round(creditsOf(difficulty, tpl.kind, item, baseQty, enhance) * Math.sqrt(qtyMult))),
      // 声望 = 难度档 × 品类/舰级倍率 × 强化倍率（唯一出口 questRepOf），进发布方 f.rep。
      //   增强剂按 qty 等比（20 瓶 = 该档基础声望），其余品类 qty 不参与。
      rep: questRepOf(tpl.kind, item, difficulty, enhance, qty),
    };
    const label = (tpl.kind === "equipment" || tpl.kind === "ship" || tpl.kind === "booster")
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
      difficulty: difficulty,
      reward: reward,
      desc: faction.name + " 需要 " + qty
        + (tpl.kind === "ship" ? " 艘" : tpl.kind === "equipment" ? " 件" : tpl.kind === "booster" ? " 瓶" : " 单位")
        + "「" + label + "」"
        + (enhance ? "（强化 +" + enhance + " 以上）" : "") + "，交付以换取酬劳。",
    };
  }

  // 装备/舰船显示名（node 探针里 NSK.Data 无对应表时降级为 id）
  function isDroneItem(id) {
    return !!globalThis.window?.NSK?.Data?.Equipment?.byId(id)?.drone || /^drone_/.test(id);
  }
  function normalizeDroneQuest(q) {
    if (q?.kind !== "equipment" || !(q.enhance > 0) || !isDroneItem(q.item)) return false;
    q.enhance = 0;
    q.desc = (q.desc || "").replace(/（强化 *[+]\d+ *以上）/g, "");
    q.reward = {...q.reward, credits: Math.max(1, Math.round(creditsOf(q.difficulty, q.kind, q.item, q.qty, 0))),
      rep: questRepOf(q.kind, q.item, q.difficulty, 0, q.qty)};
    return true;
  }
  function assetName(kind, id) {
    const N = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    if (!N) return id;
    if (kind === "ship" && N.Ships && N.Ships.shipById) {
      const d = N.Ships.shipById(id); return d ? d.name : id;
    }
    if (kind === "equipment" && N.Equipment && N.Equipment.byId) {
      const d = N.Equipment.byId(id); return d ? d.name : id;
    }
    if (kind === "booster" && N.Resources && N.Resources.meta) {
      const m = N.Resources.meta(id); return (m && m.name) ? m.name : id;
    }
    return id;
  }

  return { FACTIONS, factionById, normalizeDroneQuest, generateQuest, TEMPLATES, ENHANCE_TIERS,
    REP_MULT_BY_KIND, SHIP_REP_MULT, questRepOf,
    // 难度档 → 数量/船级/装备等级 → 档位（2026-12-03）
    QTY_MULT_BY_TIER, SHIP_TIER_BY_CLASS, EQUIP_TIER_BY_LEVEL, equipCatalog,
    // 资源交付单可产出门禁（2026-12-03，对齐 1 代 eligible）
    resourceCatalog, resourceRequirementOf,
    // 增强剂交付单（2026-12-03）
    BOOSTER_CREDITS_MULT, BOOSTER_QTY_MIN, BOOSTER_QTY_MAX, boosterCatalog, boosterRecipeOf,
    // 击杀任务常量/工具（引擎判定与探针共用唯一口径）
      KILL_QTY_MIN, KILL_QTY_MAX, KILL_CHANCE, KILL_CREDIT_MULT, KILL_BAND_CAP, KILL_FIGHTABLE_BAND,
      KILL_TIER_BY_BAND, killTierOfBand, killCreditsOf, killRepOf, killRewardCreditsOf, rollKillBand,
    shipEnhSunkCost, shipEnhanceRewardOf };
});
