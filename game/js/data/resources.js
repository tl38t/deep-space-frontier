// ================================================================
// 深空星疆 —— Data.Resources：资源注册表
// 续作 Path B：复用 EVE-IDLE「IP 去相似化」解耦显示名（铁硅原矿/赤镍矿…星币/苍穹劫团…），
// 内部键用 ASCII 稳定键（fe_ore 等），代码层不出现任何 EVE 裸名（凡晶石/veldspar/ISK 等）。
// 资源 = 顶层(星币/燃料/声望) + 矿石(ore) + 矿材(mineral) + 部件(component) + 解析矩阵
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Resources = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Resources = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ================================================================
  // ★ 2026-12-04：1 代 ISK → 本作星币 的**唯一汇率出口**
  // ----------------------------------------------------------------
  // 来历（不是拍出来的）：1 代最低档行星部署费 138,000 ISK  ↔  本作统一部署费 3,000 星币
  //   ⇒ 138000 / 3000 = 46，即 **46 ISK = 1 星币**。
  // 本文件是资源/经济数据的最底层（index.html 最先加载），故汇率放这里做单一真源。
  //
  // ⚠️ 凡是「数值取自 1 代 isk/iskDrop/constructionCost.isk」的星币，
  //    **必须**除以本汇率再落库；否则相对本作自建价（模块 4,000 / 部署 3,000）会贵 46 倍。
  //    已知必须换算的位置：
  //      · 战斗星币 —— engine/combat.js creditDropOf / prepareNode（逐杀 iskDrop）
  //      · 击杀任务 —— data/factions.js killCreditsOf（iskDrop × 40）
  //      · 舰船强化星币 —— engine/ship-enhancement.js getCost（1 代 SHIP_ENHANCEMENT_ISK_BY_TIER）
  //      · 打捞回收 —— engine/cargo-bridge.js ISK_TO_CREDITS（读本常量）
  //      · 考古 —— data/archaeology-content.js isk()
  // 本作**自建**价（结构舱 MODULE_BUILD_COST、科技 tech.js cost、装备蓝图 BLUEPRINT_PRICE_BY_BAND）
  //   与 1 代 ISK 无对应关系，**不走**本换算。
  // ================================================================
  const ISK_TO_CREDITS = 46;
  // 1 代 ISK 金额 → 本作星币（四舍五入，最小 0；调用方自行决定是否兜底 1）
  function iskToCredits(n) { return Math.round((Number(n) || 0) / ISK_TO_CREDITS); }

  // 已完成图标的考古文物；其余文物沿用分类默认图标。
  const ARCHAEOLOGY_ARTIFACT_ICON_IDS = new Set([
    "art_i_common_a", "art_i_common_b", "art_i_common_c", "art_i_lp",
    "art_i_unique_a", "art_i_unique_b", "art_i_unique_c", "art_i_calib",
    "art_ii_common_a", "art_ii_common_b", "art_ii_common_c", "art_ii_lp",
    "art_ii_unique_a", "art_ii_unique_b", "art_ii_unique_c", "art_ii_calib",
    "art_iii_common_a", "art_iii_common_b", "art_iii_common_c", "art_iii_lp",
    "art_iii_unique_a", "art_iii_unique_b", "art_iii_unique_c", "art_iii_calib",
    "art_iv_common_a", "art_iv_common_b", "art_iv_common_c", "art_iv_lp",
    "art_iv_unique_a", "art_iv_unique_b", "art_iv_unique_c", "art_iv_calib",
    "art_v_common_a", "art_v_common_b", "art_v_common_c", "art_v_lp",
    "art_v_unique_a", "art_v_unique_b", "art_v_unique_c", "art_v_calib",
  ]);

  // 顶层资源（HUD 常驻）
  //   ⚠️ 2026-12-01 两套账彻底分离（1 代 core/actions.js:211 原式）：
  //     · 声望 = 每势力独立的 state.factions[].rep（八档门槛，见 data/reputation.js），**不可花费**；
  //     · 功勋 = 本文件顶层的 lp，**唯一用途是付蓝图的钱**（1 代 currency:lp 的等价物）。
  //   二者互不干涉：买蓝图只扣 lp，不会让任何势力掉档。
  const TOP = {
    credits: { id: "credits", name: "星币", icon: "💠", img: "assets/icons/top-resources/credits.webp", cat: "top", desc: "军团流通货币，用于制造、招募与势力交易。" },
    fuel:    { id: "fuel",    name: "燃料", icon: "⛽", img: "assets/icons/top-resources/fuel.webp",    cat: "top", desc: "跃迁 / 战斗 / 考古共用的燃料池：唯一来源是「制造车间 → 燃料」用富勒烯制造，不再自动回复；无容量上限，可无限囤积。" },
    lp:      { id: "lp",      name: "功勋", icon: "🎖", img: "assets/icons/top-resources/lp.webp",      cat: "top", desc: "清剿据点与死亡空间、回收功勋信标获得；唯一用途是向势力购买蓝图。不可直接兑换制造材料。" },
  };

  // 矿石（节点产出，受 tier + abundance；显示名复用 EVE-IDLE 解耦名）
  // img 指向本地 WebP 图标（assets/icons/，按内部 ASCII 键命名）；icon 保留 emoji 作文本场景回退
  const ORE = {
    fe_ore: { id: "fe_ore", name: "铁硅原矿", icon: "🔹", img: "assets/icons/ores/fe_ore.webp", cat: "ore", tier: 1, desc: "一阶基础矿石，恒星系常见，精炼产出标准钛材。" },
    ni_ore: { id: "ni_ore", name: "赤镍矿",   icon: "🔸", img: "assets/icons/ores/ni_ore.webp", cat: "ore", tier: 1, desc: "一阶基础矿石，精炼产出银镍合金。" },
    bo_ore: { id: "bo_ore", name: "蓝硼晶",   icon: "🔷", img: "assets/icons/ores/bo_ore.webp", cat: "ore", tier: 2, desc: "二阶矿石，精炼产出同位复材。" },
    mx_ore: { id: "mx_ore", name: "同位晶簇", icon: "⬡", img: "assets/icons/ores/mx_ore.webp", cat: "ore", tier: 2, desc: "二阶矿石，精炼产出晶格聚合物。" },
    no_ore: { id: "no_ore", name: "诺瓦矿",   icon: "🟠", img: "assets/icons/ores/no_ore.webp", cat: "ore", tier: 3, desc: "三阶矿石，精炼产出诺瓦陶金。" },
    zr_ore: { id: "zr_ore", name: "重锆岩",   icon: "🟤", img: "assets/icons/ores/zr_ore.webp", cat: "ore", tier: 3, desc: "三阶矿石，精炼产出重锆晶材。" },
    px_ore: { id: "px_ore", name: "极星矿",   icon: "⭐", img: "assets/icons/ores/px_ore.webp", cat: "ore", tier: 4, desc: "四阶稀有矿石，精炼产出奇点合金与暗质晶核。" },
  };

  // 气体（气云产出，受 tier；复用 EVE-IDLE 7 气体系：粗制富勒烯→氦同位素→稳定富勒烯→氢同位素→高纯富勒烯→聚合气体→超纯聚合气体，按解锁层级分带）
  const GAS = {
    crude_fullerene:    { id: "crude_fullerene",    name: "粗制富勒烯",   icon: "☁", img: "assets/icons/gases/crude_fullerene.webp",    cat: "gas", tier: 1, desc: "一阶气体，气云采集，富勒烯链起点。" },
    he_gas:            { id: "he_gas",            name: "氦同位素",     icon: "🌫", img: "assets/icons/gases/he_gas.webp",            cat: "gas", tier: 2, desc: "二阶同位素气体，气云采集。" },
    stable_fullerene:  { id: "stable_fullerene",  name: "稳定富勒烯",   icon: "🌫", img: "assets/icons/gases/stable_fullerene.webp",  cat: "gas", tier: 2, desc: "二阶富勒烯，由气云采集，精炼链中段。" },
    hy_gas:            { id: "hy_gas",            name: "氢同位素",     icon: "☁", img: "assets/icons/gases/hy_gas.webp",            cat: "gas", tier: 3, desc: "三阶同位素气体，气云采集。" },
    high_purity_fullerene: { id: "high_purity_fullerene", name: "高纯富勒烯", icon: "🌬", img: "assets/icons/gases/high_purity_fullerene.webp", cat: "gas", tier: 3, desc: "三阶富勒烯，高纯气体炼制产物。" },
    poly_gas:          { id: "poly_gas",          name: "聚合气体",     icon: "❄", img: "assets/icons/gases/poly_gas.webp",          cat: "gas", tier: 4, desc: "四阶聚合气体，气云高阶产物。" },
    ultra_pure_poly_gas: { id: "ultra_pure_poly_gas", name: "超纯聚合气体", icon: "❄", img: "assets/icons/gases/ultra_pure_poly_gas.webp", cat: "gas", tier: 4, desc: "四阶超纯聚合气体，气云顶端产物。" },
  };

  // 矿材（矿石精炼产出，与 ore 1:1 对应；px_ore 额外产暗质晶核）
  const MINERAL = {
    fe_alloy:    { id: "fe_alloy",    name: "标准钛材",   icon: "🟦", img: "assets/icons/minerals/fe_alloy.webp", cat: "mineral", from: "fe_ore",  desc: "标准钛材，由铁硅原矿精炼，制造部件的基础材料。" },
    ni_alloy:    { id: "ni_alloy",    name: "银镍合金",   icon: "🟧", img: "assets/icons/minerals/ni_alloy.webp", cat: "mineral", from: "ni_ore",  desc: "银镍合金，由赤镍矿精炼。" },
    bo_alloy:    { id: "bo_alloy",    name: "同位复材",   icon: "🟩", img: "assets/icons/minerals/bo_alloy.webp", cat: "mineral", from: "bo_ore",  desc: "同位复材，由蓝硼晶精炼。" },
    mx_alloy:    { id: "mx_alloy",    name: "晶格聚合物", icon: "🟪", img: "assets/icons/minerals/mx_alloy.webp", cat: "mineral", from: "mx_ore",  desc: "晶格聚合物，由同位晶簇精炼。" },
    no_alloy:    { id: "no_alloy",    name: "诺瓦陶金",   icon: "🟧", img: "assets/icons/minerals/no_alloy.webp", cat: "mineral", from: "no_ore",  desc: "诺瓦陶金，由诺瓦矿精炼。" },
    zr_alloy:    { id: "zr_alloy",    name: "重锆晶材",   icon: "🟫", img: "assets/icons/minerals/zr_alloy.webp", cat: "mineral", from: "zr_ore",  desc: "重锆晶材，由重锆岩精炼。" },
    px_alloy:    { id: "px_alloy",    name: "奇点合金",   icon: "🟥", img: "assets/icons/minerals/px_alloy.webp", cat: "mineral", from: "px_ore",  desc: "奇点合金，由极星矿精炼。" },
    morph_alloy: { id: "morph_alloy", name: "暗质晶核",   icon: "🟣", img: "assets/icons/minerals/morph_alloy.webp", cat: "mineral", from: "px_ore", desc: "0.0 高档节点（-0.2～-0.1）精英 5% / 首领 100% 掉落，货柜亦可开出。超旗组件与终焉型装备的必需材料，不可精炼。" },
  };

  // 行星产物（MVP 瘦移植 EVE-IDLE PLANET_TYPES 数据模型，2026-10-26 B 决策）：
  // 六类行星各产 1 种专属产物，挂到星系内 planet 天体上，由 Engine.Sites 采集装置时间戳结算产出（EVE 式收菜）。
  // 不搬 EVE-IDLE 殖民 Canvas / 维护费 mini-game；产物 tier 沿用 EVE-IDLE 各行星 level 语义。
  // 行星类型池（2026-12-15 用户定）：高安/边境（stage1）仍只生成 lava/gas/ice；
  // 低安（stage2）与 0.0（stage3）改为全 6 种池 —— 低安与 00 同时产出六类行星产物。
  // 每颗行星带 body.abundance（按节点 band 定档 0.80~2.40，见 starmap.js PLANET_RANGE），
  // 由 Sites.rateOf → Logistics.planetRichness 乘进采集装置产率，UI 直接显示。
  // ⚠️ 显示名必须逐字等于 1 代 js/data/planets.js 的 PLANET_TYPES[i].output
  // （重金属/稀有气体/同位素/等离子体/生物质/磁场聚合物，2026-11-06 修正：
  //  先前自创的「熔岩矿粹/凝析轻气/极地同位素/等离子流体/生态基质/磁聚合物」与 1 代全不匹配）。
  // 内部键仍 ASCII（planet_lava 等）；这几个是通用中文物质名，非 EVE 商标，不触发 IP 铁律。
  // img 暂留空（无图标资产），resIcon 自动回退 emoji，避免试玩期出现裂图。
  const PLANET = {
    planet_lava: { id: "planet_lava", name: "重金属",     icon: "🌋", img: "assets/icons/planetary/heavy_metal.webp", cat: "planet", planetType: "lava",       tier: 1, desc: "熔岩行星产物，重金属富集，采集装置产出。" },
    planet_gas:  { id: "planet_gas",  name: "稀有气体",   icon: "💨", img: "assets/icons/planetary/noble_gas.webp", cat: "planet", planetType: "gas",        tier: 1, desc: "气态行星产物，稀有气体凝析，采集装置产出。" },
    planet_ice:  { id: "planet_ice",  name: "同位素",     icon: "🧊", img: "assets/icons/planetary/iso.webp", cat: "planet", planetType: "ice",        tier: 2, desc: "冰行星产物，极地同位素富集，采集装置产出。" },
    planet_plasma:{ id: "planet_plasma", name: "等离子体", icon: "⚡", img: "assets/icons/planetary/plasma.webp", cat: "planet", planetType: "plasma",    tier: 3, desc: "等离子行星产物，低安与 0.0 星域可采。" },
    planet_bio:  { id: "planet_bio",  name: "生物质",     icon: "🌿", img: "assets/icons/planetary/biomass.webp", cat: "planet", planetType: "temperate",  tier: 4, desc: "温带行星产物，低安与 0.0 星域可采。" },
    planet_mag:  { id: "planet_mag",  name: "磁场聚合物", icon: "🧲", img: "assets/icons/planetary/magnetic_polymer.webp", cat: "planet", planetType: "storm",      tier: 4, desc: "风暴行星产物，低安与 0.0 星域可采。" },
  };

  // 月矿（卫星开采专属稀有金属）
  // ⚠️ 2026-11-06 并入 ALL：此前只注册显示名、不进 ALL，后果是 store.js 读档清洗按
  // 「不在 R.ALL 的键」处理 → 把 state.res 里的月矿键**直接 delete**，即使发到手也会被清空。
  // 2026-12-11 校正：月矿早已接入产出 —— 每星系 1 块月岩区（starmap.js makeMoonBody），
  // 派采矿成员即走既有连续采矿结算（settle.js 采矿分支，丰度取 body.abundance），
  // 无钻机、无独立机制。仅不进 HUD 常驻（HUD_ORDER 只保证仓库排序稳定）。
  const MOON_ORE = {
    ga_moon: { id: "ga_moon", name: "镓", icon: "⚪", img: "assets/icons/moon-ores/gallium.webp", cat: "moon_ore", tier: 4, desc: "月矿稀有金属，卫星开采产出。" },
    pt_moon: { id: "pt_moon", name: "铂", icon: "⚪", img: "assets/icons/moon-ores/platinum.webp", cat: "moon_ore", tier: 4, desc: "月矿稀有金属，卫星开采产出。" },
    hf_moon: { id: "hf_moon", name: "铪", icon: "⚪", img: "assets/icons/moon-ores/hafnium.webp", cat: "moon_ore", tier: 4, desc: "月矿稀有金属，卫星开采产出。" },
    os_moon: { id: "os_moon", name: "锇", icon: "⚪", img: "assets/icons/moon-ores/osmium.webp", cat: "moon_ore", tier: 4, desc: "月矿稀有金属，卫星开采产出。" },
    pm_moon: { id: "pm_moon", name: "钷", icon: "⚪", img: "assets/icons/moon-ores/promethium.webp", cat: "moon_ore", tier: 4, desc: "月矿稀有金属，卫星开采产出。" },
    rb_moon: { id: "rb_moon", name: "铷", icon: "⚪", img: "assets/icons/moon-ores/rubidium.webp", cat: "moon_ore", tier: 4, desc: "月矿稀有金属，卫星开采产出。" },
  };

  // 部件（矿材制造产出）
  // 显示名与图标复用 EVE-IDLE 基础版三件套（综合舰体组件 / 动力控制核心 / 舰船功能组件），
  // 内部键保持 ASCII（部件键 integrated_hull / power_core / functional_system 等 class 部件，符合 IP 解耦铁律），机制不变。
  // 2026-11-09 忠实移植 1 代 SHIP_COMPONENT_RECIPES 全 18 件产出键（6 舰种 × 3 部件）。
  // 原 3 通用件 struct/prop/weapon 弃用（由 frigate 级三件套 integrated_hull/power_core/functional_system 取代），
  // 避免与 1 代部件体系重复。icon/img 按三类部件功能复用原通用件图标。
  const COMPONENT = {
    integrated_hull:              { id: "integrated_hull",              name: "综合舰体组件",      icon: "🛡", img: "assets/icons/ship-components/base_hull.webp",      cat: "component", desc: "frigate 级综合舰体组件：舰船总装的结构主体。" },
    power_core:                   { id: "power_core",                   name: "动力控制核心",      icon: "⚙", img: "assets/icons/ship-components/base_powercore.webp", cat: "component", desc: "frigate 级动力控制核心：提供推进与能源。" },
    functional_system:            { id: "functional_system",            name: "舰船功能组件",      icon: "🔧", img: "assets/icons/ship-components/base_func.webp",      cat: "component", desc: "frigate 级舰船功能组件：承载武器与作战系统。" },
    destroyer_integrated_hull:    { id: "destroyer_integrated_hull",    name: "驱逐舰综合舰体组件", icon: "🛡", img: "assets/icons/ship-components/destroyer_hull.webp",      cat: "component", desc: "驱逐舰综合舰体组件：舰船总装的结构主体。" },
    destroyer_power_core:         { id: "destroyer_power_core",         name: "驱逐舰动力控制核心", icon: "⚙", img: "assets/icons/ship-components/destroyer_powercore.webp", cat: "component", desc: "驱逐舰动力控制核心：提供推进与能源。" },
    destroyer_functional_system:  { id: "destroyer_functional_system",  name: "驱逐舰舰船功能组件", icon: "🔧", img: "assets/icons/ship-components/destroyer_func.webp",      cat: "component", desc: "驱逐舰舰船功能组件：承载武器与作战系统。" },
    cruiser_integrated_hull:      { id: "cruiser_integrated_hull",      name: "巡洋舰综合舰体组件", icon: "🛡", img: "assets/icons/ship-components/cruiser_hull.webp",      cat: "component", desc: "巡洋舰综合舰体组件：舰船总装的结构主体。" },
    cruiser_power_core:           { id: "cruiser_power_core",           name: "巡洋舰动力控制核心", icon: "⚙", img: "assets/icons/ship-components/cruiser_powercore.webp", cat: "component", desc: "巡洋舰动力控制核心：提供推进与能源。" },
    cruiser_functional_system:    { id: "cruiser_functional_system",    name: "巡洋舰舰船功能组件", icon: "🔧", img: "assets/icons/ship-components/cruiser_func.webp",      cat: "component", desc: "巡洋舰舰船功能组件：承载武器与作战系统。" },
    battleship_integrated_hull:   { id: "battleship_integrated_hull",   name: "战列舰综合舰体组件", icon: "🛡", img: "assets/icons/ship-components/battleship_hull.webp",      cat: "component", desc: "战列舰综合舰体组件：舰船总装的结构主体。" },
    battleship_power_core:        { id: "battleship_power_core",        name: "战列舰动力控制核心", icon: "⚙", img: "assets/icons/ship-components/battleship_powercore.webp", cat: "component", desc: "战列舰动力控制核心：提供推进与能源。" },
    battleship_functional_system: { id: "battleship_functional_system", name: "战列舰舰船功能组件", icon: "🔧", img: "assets/icons/ship-components/battleship_func.webp",      cat: "component", desc: "战列舰舰船功能组件：承载武器与作战系统。" },
    capital_integrated_hull:      { id: "capital_integrated_hull",      name: "旗舰综合舰体组件",   icon: "🛡", img: "assets/icons/ship-components/capital_hull.webp",      cat: "component", desc: "旗舰综合舰体组件：舰船总装的结构主体。" },
    capital_power_core:           { id: "capital_power_core",           name: "旗舰动力控制核心",   icon: "⚙", img: "assets/icons/ship-components/capital_powercore.webp", cat: "component", desc: "旗舰动力控制核心：提供推进与能源。" },
    capital_functional_system:    { id: "capital_functional_system",    name: "旗舰舰船功能组件",   icon: "🔧", img: "assets/icons/ship-components/capital_func.webp",      cat: "component", desc: "旗舰舰船功能组件：承载武器与作战系统。" },
    supercapital_integrated_hull: { id: "supercapital_integrated_hull", name: "超级旗舰综合舰体组件", icon: "🛡", img: "assets/icons/ship-components/supercapital_hull.webp",      cat: "component", desc: "超级旗舰综合舰体组件：舰船总装的结构主体。" },
    supercapital_power_core:      { id: "supercapital_power_core",      name: "超级旗舰动力控制核心", icon: "⚙", img: "assets/icons/ship-components/supercapital_powercore.webp", cat: "component", desc: "超级旗舰动力控制核心：提供推进与能源。" },
    supercapital_functional_system:{ id: "supercapital_functional_system",name:"超级旗舰舰船功能组件",icon: "🔧", img: "assets/icons/ship-components/supercapital_func.webp",      cat: "component", desc: "超级旗舰舰船功能组件：承载武器与作战系统。" },
  };

  // 解析矩阵（发明合成、考古获得；供蓝图研究循环与改装件强化消耗）
  const BLUEPRINT = {
    bp: { id: "bp", name: "解析矩阵", icon: "📐", img: "assets/icons/top-resources/bp.webp", cat: "blueprint", desc: "可由发明合成或考古获得；用于蓝图效率研究循环与改装件强化。" },
  };

  // 弹药（2026-10-31 新增，分 3 弹种照搬 1 代）：武器每轮开火各吃自己弹种的弹药。
  // 某弹种打空 → 该弹种武器哑火；全部弹种打空 → 整队撤退（断弹即撤，保留已得战利品）。
  const AMMO = {
    ammo_laser:   { id: "ammo_laser",   name: "聚能弹药", icon: "🔆", img: "assets/icons/ammunition/laser_crystal.webp", cat: "ammo", desc: "激光武器专用弹药，由晶格聚合物压制。" },
    ammo_missile: { id: "ammo_missile", name: "导弹弹药", icon: "🚀", img: "assets/icons/ammunition/missile.webp", cat: "ammo", desc: "导弹发射器专用弹药，由银镍合金加工。" },
    ammo_cannon:  { id: "ammo_cannon",  name: "射弹装药", icon: "💥", img: "assets/icons/ammunition/turret_ammo.webp", cat: "ammo", desc: "射弹炮专用装药，由标准钛材浇铸。" },
  };

  // 战术材料（增强剂高阶配方消耗，step 2 战斗掉落才可得；此处仅注册键名与显示名，不进 HUD/初始库存）。
  // 内部键 tactic:t1..t5（IP 解耦，禁 EVE 裸名）；名称沿用 1 代 BOOSTER 系统语义。
  const TACTIC = {
    "tactic:t1": { id: "tactic:t1", name: "战术残液", icon: "🩸", img: "assets/icons/tactical-materials/tactic_t1.webp", cat: "tactic", desc: "高频战斗掉落材料（T1），高阶增强剂配方消耗。" },
    "tactic:t2": { id: "tactic:t2", name: "活性战术凝胶", icon: "🧫", img: "assets/icons/tactical-materials/tactic_t2.webp", cat: "tactic", desc: "高频战斗掉落材料（T2），高阶增强剂配方消耗。" },
    "tactic:t3": { id: "tactic:t3", name: "高能战术萃取物", icon: "⚗", img: "assets/icons/tactical-materials/tactic_t3.webp", cat: "tactic", desc: "高频战斗掉落材料（T3），高阶增强剂配方消耗。" },
    "tactic:t4": { id: "tactic:t4", name: "极化战术介质", icon: "🌑", img: "assets/icons/tactical-materials/tactic_t4.webp", cat: "tactic", desc: "高频战斗掉落材料（T4），高阶增强剂配方消耗。" },
    "tactic:t5": { id: "tactic:t5", name: "深层适应性样本", icon: "🧬", img: "assets/icons/tactical-materials/tactic_t5.webp", cat: "tactic", desc: "高频战斗掉落材料（T5），高阶增强剂配方消耗。" },
  };

  // 泰坦材料（④ 泰坦子系统，2026-11-10 新接入）：原矿 → 精炼合金 → 9 部件 → 3 子总成 → 泰坦。
  // 原矿来源（2026-11-29 改）：1 代是「虫洞采集」，本作虫洞延后 → 改由终局死亡空间 8/10、10/10
  //   清场固定产出（engine/deathspace.js TITAN_ORE_DROP）；其余为制造中间产物。
  //   cat:"titan" 独立类目，不进 HUD 常驻条。
  const TITAN = {
    // ⚠️ 原 `from:"wormhole"` 已删（2026-11-29）：wormhole 不是资源键，仓库详情卡会把它当
    //    「提炼自」上游渲染成裸英文 "wormhole"；且虫洞延后期间这会变成零产出死链。
    //    来源改写进 desc，产出改由终局死亡空间 8/10、10/10 清场（deathspace.js TITAN_ORE_DROP）。
    star_corpse_titanium: { id: "star_corpse_titanium", name: "星骸钛晶", icon: "💎", img: "assets/icons/titan-materials/starward_titanium.webp", cat: "titan", desc: "泰坦原生矿晶，泰坦结构合金的唯一来源。终局死亡空间（8/10 军事复合体等、10/10 先驱深渊回响）清场固定产出。" },
    phase_iridium_core:   { id: "phase_iridium_core",   name: "相位铱核", icon: "🔮", img: "assets/icons/titan-materials/starward_titanium.webp", cat: "titan", desc: "相位铱核，泰坦相能合金的来源。终局死亡空间（8/10 军事复合体等、10/10 先驱深渊回响）清场固定产出。" },
    titan_struct_alloy:   { id: "titan_struct_alloy",   name: "泰坦结构合金", icon: "🟦", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "由星骸钛晶冶炼的泰坦结构合金，制造舰体类部件。" },
    titan_phase_alloy:    { id: "titan_phase_alloy",    name: "泰坦相能合金", icon: "🟪", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "由相位铱核冶炼的泰坦相能合金，制造武器/核心类部件。" },
    titan_composite_plate: { id: "titan_composite_plate", name: "泰坦复合板", icon: "🟫", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "由两种原生矿复合冶炼的泰坦复合板，高强结构件。" },
    titan_hull_plate:         { id: "titan_hull_plate",         name: "泰坦舰体装甲板", icon: "🛡", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦舰体部件：装甲板。" },
    titan_hull_frame:         { id: "titan_hull_frame",         name: "泰坦舰体框架",   icon: "🛡", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦舰体部件：承载框架。" },
    titan_hull_reinforcement: { id: "titan_hull_reinforcement", name: "泰坦舰体加固件", icon: "🛡", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦舰体部件：加固节点。" },
    titan_weapon_barrel:      { id: "titan_weapon_barrel",      name: "泰坦武器炮管",   icon: "🔫", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦武器部件：主炮管。" },
    titan_weapon_core:        { id: "titan_weapon_core",        name: "泰坦武器核心",   icon: "🔫", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦武器部件：能量核心。" },
    titan_weapon_mount:       { id: "titan_weapon_mount",       name: "泰坦武器基座",   icon: "🔫", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦武器部件：挂载基座。" },
    titan_core_reactor:       { id: "titan_core_reactor",       name: "泰坦核心反应堆", icon: "⚙", img: "assets/icons/ship-components/base_powercore.webp", cat: "titan", desc: "泰坦核心部件：反应堆。" },
    titan_core_computer:      { id: "titan_core_computer",      name: "泰坦核心智脑",   icon: "⚙", img: "assets/icons/ship-components/base_powercore.webp", cat: "titan", desc: "泰坦核心部件：作战智脑。" },
    titan_core_shield:        { id: "titan_core_shield",        name: "泰坦核心护盾",   icon: "⚙", img: "assets/icons/ship-components/base_powercore.webp", cat: "titan", desc: "泰坦核心部件：护盾发生器。" },
    titan_hull_assembly:      { id: "titan_hull_assembly",      name: "泰坦舰体总成",   icon: "🛰", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦 3×3×3 总装第一阶：舰体类 3 部件合成。" },
    titan_weapon_assembly:    { id: "titan_weapon_assembly",    name: "泰坦武器总成",   icon: "🛰", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦 3×3×3 总装第二阶：武器类 3 部件合成。" },
    titan_core_assembly:      { id: "titan_core_assembly",      name: "泰坦核心总成",   icon: "🛰", img: "assets/icons/ship-components/base_hull.webp", cat: "titan", desc: "泰坦 3×3×3 总装第三阶：核心类 3 部件合成。" },
  };

  // ================================================================
  // 货柜（★ 2026-11-27 S1：接 1 代 cargo.js 的 special:货柜S/M/L/XL）
  // ⚠️ 这四键**必须进 ALL**（见下方 Object.assign）：否则 store.js 读档按「不在 ALL」清空，
  //    玩家开箱前后货柜凭空消失 —— 与月矿当年的坑同一个。
  // ⚠️ 不进 HUD_ORDER（顶部资源胶囊只放常驻产出，货柜是背包物）。
  // ⚠️ desc 只写「开启一次、内部抽几次」，**不写会出什么、不写倍率**：
  //    能出什么由 1 代 getCargoDropInfo 结构化给出（仓库卡片详情里的奖池权重 + 蓝图清单 + T1~T4 明细），
  //    倍率 CARGO_T1_SIZE_MUL 只缩放矿物/行星材料/弹药，写成「奖励量 ×N」是错的（12-03 修）。
  //    1 代 CARGO_SIZE_ROLLS = {S:1,M:1,L:2,XL:3} 是**一次开启内抽几次奖励**，openCargoContainer 恒 spend 1 个。
  // ================================================================
  // 宇宙奇珍（2026-12-03）：全游戏唯一物件，只由罕见一次性事件 ref_crystal_growth 授予。
  //   ⚠️ 必须进 ALL：store.js 读档会删掉不在 ALL 的 state.res 键；startingResources 也须补 0。
  //   持有即给精炼环 +5% 效率（production.js 的 smeltFit 唯一出口），不叠层、不可再得。
  const COSMIC = {
    cosmic_stellar: {id:"cosmic_stellar",img:"assets/icons/cosmic/cosmic_stellar.webp",name:"恒星聚能核心",icon:"☀️",cat:"cosmic",medals:2000,desc:"战斗中武器开火燃料消耗降低 10%，不影响弹药。"},
    cosmic_cycle: {id:"cosmic_cycle",img:"assets/icons/cosmic/cosmic_cycle.webp",name:"永动循环装置",icon:"♻️",cat:"cosmic",medals:2000,desc:"战斗中损管和护盾、装甲、结构维修燃料消耗降低 10%。"},
    cosmic_energy_matrix: {id:"cosmic_energy_matrix",img:"assets/icons/cosmic/cosmic_energy_matrix.webp",name:"先驱能源矩阵",icon:"🔷",cat:"cosmic",medals:2000,desc:"每次考古解析总燃料消耗降低 15%，含混装的战斗装备。"},
    cosmic_dyson: {id:"cosmic_dyson",img:"assets/icons/cosmic/cosmic_dyson.webp",name:"微型戴森球",icon:"🌐",cat:"cosmic",medals:5000,desc:"战斗及考古燃料消耗额外降低 5%，与专项减耗乘算。"},
    cosmic_arch_ore_yield: { id: "cosmic_arch_ore_yield", name: "矿脉·增产遗珍", icon: "⛏️", img: "assets/icons/cosmic/cosmic_arch_ore_yield.webp", cat: "cosmic", desc: "考古解析可寻获。获得后永久增加 3% 采矿效率，全游戏唯一。" },
    cosmic_arch_gas_yield: { id: "cosmic_arch_gas_yield", name: "气云·增产遗珍", icon: "☁️", img: "assets/icons/cosmic/cosmic_arch_gas_yield.webp", cat: "cosmic", desc: "考古解析可寻获。获得后永久增加 3% 采气效率，全游戏唯一。" },
    cosmic_arch_ore_twin: { id: "cosmic_arch_ore_twin", name: "矿脉·双生遗珍", icon: "✨", img: "assets/icons/cosmic/cosmic_arch_ore_twin.webp", cat: "cosmic", desc: "考古解析可寻获。获得后采矿有 4% 概率双倍产出，全游戏唯一。" },
    cosmic_arch_gas_twin: { id: "cosmic_arch_gas_twin", name: "气云·双生遗珍", icon: "🌟", img: "assets/icons/cosmic/cosmic_arch_gas_twin.webp", cat: "cosmic", desc: "考古解析可寻获。获得后采气有 4% 概率双倍产出，全游戏唯一。" },
    metal_crystal_core: { id: "metal_crystal_core", name: "金属枝晶母核", icon: "💠", img: "assets/icons/cosmic/metal_crystal_core.webp", cat: "cosmic", desc: "从异常金属锭中完整剥离的特殊结晶，内部结构仍在缓慢生长，这可能会是宇宙间仅此一枚的奇珍。持有后，精炼环效率 +5%。" },
    // 恒星锻核（12-04）：事件链「不可能的配方」三阶段通关唯一产出，全游戏唯一。
    //   ⚠️ 必须进 ALL + startingResources 补 0（见 12-03 母核同一坑）。
    //   持有即精炼环效率 +50%（production.js smeltFit 出口，与母核同维度叠加，不进 50% 封顶）。
    stellar_forge_core: { id: "stellar_forge_core", name: "恒星锻核", icon: "🌟", img: "assets/icons/cosmic/stellar_forge_core.webp", cat: "cosmic", desc: "理论模型里才存在的合金，在炉膛最深处凝成的一枚晶体。它不发光，也不发热，只是安静地让经过它的每一份物质都走得更省力一点。持有后，精炼环效率 +50%。" },
    // ★ 2026-12-13 空间站核心五件（1 代 stationCoresObtained 的四种核心 + 先驱核心）：
    //   用户定案「不做全部产线提速，就是单纯强化所有同类舱段」⇒ 作用点是**该类型舱段的驻舱工位效率**
    //   （Engine.Cores.stationEffMult → base.js stationSpeedMult 的技能系数 ×1.5），
    //   不进任何产线耗时乘区、不改变产量/掉落/成功率。
    //   ⚠️ 唯一出口 Engine.Cores；本表只登记名称与说明，效果数值在 cores.js，禁在这里写第二份。
    cosmic_smelt:      { id: "cosmic_smelt",      name: "炉心晶核", icon: "🔥", img: "assets/icons/cosmic/cosmic_smelt.webp", cat: "cosmic", desc: "取自低安废墟深处的冶炼核心残片。持有后，你装上/在用的每一座精炼环，其驻舱工位的效率 ×1.5（技能加成由每级 2% 提到 3%）。全游戏唯一。" },
    cosmic_ship_eng:   { id: "cosmic_ship_eng",   name: "龙骨晶核", icon: "⚓", img: "assets/icons/cosmic/cosmic_ship_eng.webp", cat: "cosmic", desc: "从深空船坞龙骨里长出的一枚结晶。持有后，每一座总装船坞的驻舱工位效率 ×1.5。全游戏唯一。" },
    cosmic_equip_eng:  { id: "cosmic_equip_eng",  name: "装配晶核", icon: "⚙", img: "assets/icons/cosmic/cosmic_equip_eng.webp", cat: "cosmic", desc: "外环装配线上凝成的校准晶体。持有后，每一座制造车间的驻舱工位效率 ×1.5。全游戏唯一。" },
    cosmic_booster:    { id: "cosmic_booster",    name: "反应晶核", icon: "🧪", img: "assets/icons/cosmic/cosmic_booster.webp", cat: "cosmic", desc: "深域反应堆里唯一存活的催化剂核心。持有后，每一座反应实验室的驻舱工位效率 ×1.5。全游戏唯一。" },
    cosmic_precursor:  { id: "cosmic_precursor",  name: "先驱晶核", icon: "🌌", img: "assets/icons/cosmic/cosmic_precursor.webp", cat: "cosmic", desc: "先驱者留下的产线总控核心。持有后，精炼环 / 总装船坞 / 制造车间 / 反应实验室四类舱段的驻舱工位效率同时 ×1.5（与四枚专属晶核不叠乘，取同一系数）。全游戏唯一。" },
    // ★ 2026-12-13 B 组「排队深度」四件（用户定「一个新奇珍对应一个舱段」）：
    //   效果 = **该产线的顺序列队排队位 +2**（Engine.Cores.queueBonusOf → base.js queueCap）。
    //   ⚠️ 与 A 组（驻舱工位效率 ×1.5）是两条完全独立的轴，不叠乘、不互替代：
    //     A 组让「同一批做得更快」，B 组让「一次能排更多不同配方」。
    //   ⚠️ 排队位 ≠ 并行槽：本作 production.js 的队列是 1 代 activeIndex 单活动项模型
    //     （一次只推队首，见 processQueue 的 cursor 接力），加位**不提产能**，只减少回来手动续排的次数。
    //   命名走科幻典故（用户 12-13 否掉古典器物与「核」字重复）：凯伯水晶 / 原分子 / 零号元素 / 香料。
    cosmic_kaiber:     { id: "cosmic_kaiber",     name: "凯伯棱晶", icon: "🔶", img: "assets/icons/cosmic/cosmic_kaiber.webp", cat: "cosmic", desc: "一束在晶体内部来回折返、很久都不衰减的冷光。它让精炼环的每道工序都能被单独排出来、各走各的那一列。持有后，精炼队列排队位 +2。全游戏唯一。" },
    cosmic_primordium: { id: "cosmic_primordium", name: "原序母质", icon: "🧬", img: "assets/icons/cosmic/cosmic_primordium.webp", cat: "cosmic", desc: "一团不肯安分的自组织物质，沿着看不见的次序把自己重组成结构。持有后，总装船坞（部件 / 造船 / 舱段共用队列）排队位 +2。全游戏唯一。" },
    cosmic_zerofield:  { id: "cosmic_zerofield",  name: "零素镜阵",  icon: "🪞", img: "assets/icons/cosmic/cosmic_zerofield.webp", cat: "cosmic", desc: "物质在它附近会短暂变轻，仿佛同一件活儿在好几个位置同时开工。持有后，制造车间排队位 +2。全游戏唯一。" },
    cosmic_spice:      { id: "cosmic_spice",      name: "香脉催化",   icon: "🟠", img: "assets/icons/cosmic/cosmic_spice.webp", cat: "cosmic", desc: "一撮让人同时握住更多变量的香。不是让反应变快，是让几路配比在一只手里互不打架。持有后，反应实验室排队位 +2。全游戏唯一。" },
  };

  const CARGO = {
    cargo_S:  { id: "cargo_S",  name: "货柜 S",  icon: "📦", img: "assets/icons/cargo/cargo_S.webp", cat: "cargo", desc: "小型货柜：开启后抽取 1 次奖励。战斗、考古与事件均可能获得。" },
    cargo_M:  { id: "cargo_M",  name: "货柜 M",  icon: "📦", img: "assets/icons/cargo/cargo_M.webp", cat: "cargo", desc: "中型货柜：开启后抽取 1 次奖励，可出内容见下方出率明细。" },
    cargo_L:  { id: "cargo_L",  name: "货柜 L",  icon: "🎁", img: "assets/icons/cargo/cargo_L.webp", cat: "cargo", desc: "大型货柜：开启后抽取 2 次奖励，可出内容见下方出率明细。" },
    cargo_XL: { id: "cargo_XL", name: "货柜 XL", icon: "🎁", img: "assets/icons/cargo/cargo_XL.webp", cat: "cargo", desc: "超大型货柜：开启后抽取 3 次奖励，可出内容见下方出率明细。" },
  };

  // ================================================================
  // 死亡空间通行密钥（2026-11-27：复用 1 代 ticketMaterial 命名结构）
  // ⚠️ 16 键**必须进 ALL**：否则 store.js 读档按「不在 ALL」清空 state.res，
  //    掉到手的密钥读档即消失（月矿/货柜踩过同一个坑）。
  // ⚠️ 显示名本作化：天使→苍穹劫团、血袭者→赤誓教团、萨沙→静默集群（IP 铁律）；
  //    内部键全 ASCII，与 data/deathspace.js 的 SITES[].ticket 一一对应。
  //    8/10 静默撞 6/10 已改「同化中枢」；4/10 静默按自身副本名「同化枢纽」避免二次撞名。
  // ⚠️ 掉落挂点与进入消耗属引擎接线（后续步骤），当前只注册资源，不产不耗。
  // ================================================================
  const DS_TICKET = {
    ds_tk_angel_2:  { id: "ds_tk_angel_2",  name: "苍穹劫团秘密补给站通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_angel_2.webp", cat: "special", desc: "进入苍穹劫团2/10秘密补给站的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_blood_2:  { id: "ds_tk_blood_2",  name: "赤誓教团仪式地窖通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_blood_2.webp", cat: "special", desc: "进入赤誓教团2/10仪式地窖的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_sansha_2: { id: "ds_tk_sansha_2", name: "静默集群控制哨所通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_sansha_2.webp", cat: "special", desc: "进入静默集群2/10控制哨所的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_angel_3:  { id: "ds_tk_angel_3",  name: "苍穹劫团劫掠者船坞通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_angel_3.webp", cat: "special", desc: "进入苍穹劫团3/10劫掠者船坞的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_blood_3:  { id: "ds_tk_blood_3",  name: "赤誓教团献祭圣所通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_blood_3.webp", cat: "special", desc: "进入赤誓教团3/10献祭圣所的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_sansha_3: { id: "ds_tk_sansha_3", name: "静默集群同步节点通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_sansha_3.webp", cat: "special", desc: "进入静默集群3/10同步节点的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_angel_4:  { id: "ds_tk_angel_4",  name: "苍穹劫团舰队集结区通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_angel_4.webp", cat: "special", desc: "进入苍穹劫团4/10舰队集结区的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_blood_4:  { id: "ds_tk_blood_4",  name: "赤誓教团深红修道院通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_blood_4.webp", cat: "special", desc: "进入赤誓教团4/10深红修道院的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_sansha_4: { id: "ds_tk_sansha_4", name: "静默集群同化中枢通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_sansha_4.webp", cat: "special", desc: "进入静默集群4/10同化中枢的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_angel_6:  { id: "ds_tk_angel_6",  name: "苍穹劫团军事复合体通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_angel_6.webp", cat: "special", desc: "进入苍穹劫团6/10军事复合体的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_blood_6:  { id: "ds_tk_blood_6",  name: "赤誓教团海军造船厂通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_blood_6.webp", cat: "special", desc: "进入赤誓教团6/10海军造船厂的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_sansha_6: { id: "ds_tk_sansha_6", name: "静默集群战争设施通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_sansha_6.webp", cat: "special", desc: "进入静默集群6/10战争设施的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_angel_8:  { id: "ds_tk_angel_8",  name: "苍穹劫团边疆堡垒通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_angel_8.webp", cat: "special", desc: "进入苍穹劫团8/10边疆堡垒的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_blood_8:  { id: "ds_tk_blood_8",  name: "赤誓教团深红圣所通行密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_blood_8.webp", cat: "special", desc: "进入赤誓教团8/10深红圣所的通行密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_sansha_8: { id: "ds_tk_sansha_8", name: "静默集群战争设施准入密钥",   icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_sansha_8.webp", cat: "special", desc: "进入静默集群8/10同化中枢的准入密钥。据点精英/BOSS 掉落，进入时消耗 1 枚。" },
    ds_tk_precursor_10: { id: "ds_tk_precursor_10", name: "先驱深渊回响通行密钥", icon: "🔑", img: "assets/icons/deathspace-keys/ds_tk_precursor_10.webp", cat: "special", desc: "进入先驱10/10深渊回响的通行密钥。先驱副本入口暂未开放，密钥数据先落库。" },
  };

  // 潜能芯片（2026-11-29，1 代 resources.js:321-350 + systems/invention.js 奖池）
  //   源芯片 chip_unknown = 1 代「未知的潜能芯片」，精英 3% / 首领 20% 掉落；
  //   解码奖池 15 项：9 技能模块 + 行星工业 / 索敌两条独立 buff + 强化催化芯片 + 高级词条芯片。
  //   ⚠️ 词条芯片是**单件**（系列记账在 state.chips.affix，由 Engine.Chips 管），
  //      与 1 代后期「13 个系列各成一件」的拆分不同 —— 本作资源键必须静态登记进 ALL，
  //      而系列名来自 Equipment 数据（加载顺序晚于本文件），拆 13 件会把显示名硬编码成副本。
  const CHIP = {
    chip_unknown: { id: "chip_unknown", name: "未知的潜能芯片", icon: "🧩", img: "assets/icons/chips/chip_unknown.webp", cat: "special", desc: "据点精英 3% / 首领 20% 掉落。在科研舱「芯片解码」里解出技能模块、催化芯片或词条芯片。" },
    chip_sk_mining: { id: "chip_sk_mining", name: "潜能芯片 · 采矿", icon: "⛏", img: "assets/icons/chips/chip_sk_mining.webp", cat: "special", desc: "使用后全团「采矿」技能 +5 级，持续 10 分钟（重复使用只刷新时长）。" },
    chip_sk_gas: { id: "chip_sk_gas", name: "潜能芯片 · 采气", icon: "💨", img: "assets/icons/chips/chip_sk_gas.webp", cat: "special", desc: "使用后全团「采气」技能 +5 级，持续 10 分钟。" },
    chip_sk_archaeology: { id: "chip_sk_archaeology", name: "潜能芯片 · 考古", icon: "🏺", img: "assets/icons/chips/chip_sk_archaeology.webp", cat: "special", desc: "使用后全团「考古」技能 +5 级，持续 10 分钟。" },
    chip_sk_refine: { id: "chip_sk_refine", name: "潜能芯片 · 冶炼", icon: "🔥", img: "assets/icons/chips/chip_sk_refine.webp", cat: "special", desc: "使用后全团「冶炼」技能 +5 级，持续 10 分钟。" },
    chip_sk_manufacture: { id: "chip_sk_manufacture", name: "潜能芯片 · 制造", icon: "⚙", img: "assets/icons/chips/chip_sk_manufacture.webp", cat: "special", desc: "使用后全团「制造」技能 +5 级，持续 10 分钟（对应 1 代舰船/装备/增效剂工程三条合并）。" },
    chip_sk_combatLaser: { id: "chip_sk_combatLaser", name: "潜能芯片 · 激光", icon: "🔆", img: "assets/icons/chips/chip_sk_combatLaser.webp", cat: "special", desc: "使用后全团「激光」技能 +5 级，持续 10 分钟。" },
    chip_sk_combatTurret: { id: "chip_sk_combatTurret", name: "潜能芯片 · 炮台", icon: "🔫", img: "assets/icons/chips/chip_sk_combatTurret.webp", cat: "special", desc: "使用后全团「炮台」技能 +5 级，持续 10 分钟。" },
    chip_sk_missile: { id: "chip_sk_missile", name: "潜能芯片 · 导弹", icon: "🚀", img: "assets/icons/chips/chip_sk_missile.webp", cat: "special", desc: "使用后全团「导弹」技能 +5 级，持续 10 分钟。" },
    chip_sk_defense: { id: "chip_sk_defense", name: "潜能芯片 · 防御", icon: "🛡", img: "assets/icons/chips/chip_sk_defense.webp", cat: "special", desc: "使用后全团「防御」技能 +5 级，持续 10 分钟（对应 1 代防御/护盾/装甲/舰体四条合并）。" },
    chip_sk_piloting: { id: "chip_sk_piloting", name: "潜能芯片 · 驾驶", icon: "🧭", img: "assets/icons/chips/chip_sk_piloting.webp", cat: "special", desc: "使用后全团「驾驶」技能 +5 级，持续 10 分钟。" },
    chip_sk_capacitor: { id: "chip_sk_capacitor", name: "潜能芯片 · 电容管理", icon: "🔋", img: "assets/icons/chips/chip_sk_capacitor.webp", cat: "special", desc: "使用后全团「电容管理」技能 +5 级，持续 10 分钟。" },
    chip_buff_planet: { id: "chip_buff_planet", name: "潜能芯片 · 行星工业", icon: "🪐", img: "assets/icons/chips/chip_buff_planet.webp", cat: "special", desc: "本作行星工业不是技能（采集装置产出不吃成员技能），故改为：使用后行星采集装置产出 ×1.10，持续 10 分钟。" },
    chip_buff_targeting: { id: "chip_buff_targeting", name: "潜能芯片 · 索敌", icon: "🎯", img: "assets/icons/chips/chip_buff_targeting.webp", cat: "special", desc: "本作无索敌技能，故改为：使用后全武器命中 +10 点，持续 10 分钟。" },
    chip_cat: { id: "chip_cat", name: "强化催化芯片", icon: "⚗", img: "assets/icons/chips/chip_cat.webp", cat: "special", desc: "改装件强化时勾选使用：本次成功率 +10%（上限 90%）；**成功才消耗**，失败不扣。" },
    chip_affix: { id: "chip_affix", name: "高级词条芯片", icon: "💎", img: "assets/icons/chips/chip_affix.webp", cat: "special", desc: "改装件强化时勾选使用：本次词条必为芯片对应的系列、品质必为「卓越」；成功才消耗。" },
  };

  // ================================================================
  // 死亡空间校准核心 / 改良协议（15 副本 × 2 = 30 键）
  //   ⚠️ 根因修复（2026-11-29）：data/deathspace.js 原本把中文显示名直接当 state.res 键
  //      （如 "劫团X型校准核心"），既违反「内部键全 ASCII」铁律，又会被 store.js:396
  //      的「不在 Resources.ALL 即删除」读档清洗抹掉 —— 副本刷到的核心一存盘就消失。
  //   这里统一登记 ASCII 键；中文名仍留在 data/deathspace.js 作为文案来源。
  //   掉落/消费统一走 dsMatKey(faction, tier, kind)，禁止再写中文键。
  // ================================================================
  const DS_MAT = {};
  (function () {
    const FACTION = { angel: "劫团", blood: "赤誓", sansha: "静默" };
    const TIER = {
      2: { core: "试制校准核心", proto: "试制协议" },
      3: { core: "强化校准核心", proto: "强化协议" },
      4: { core: "精锐校准核心", proto: "精锐协议" },
      6: { core: "A型校准核心", proto: "改良协议" },
      8: { core: "X型校准核心", proto: "X型改良协议" },
    };
    for (const fid in FACTION) for (const t in TIER) {
      const ck = "ds_core_" + fid + "_" + t;
      const pk = "ds_proto_" + fid + "_" + t;
      const core = { id: ck, name: FACTION[fid] + TIER[t].core, icon: "🔷", cat: "special", desc: "死亡空间掉落的校准核心，改进型装备的必需材料。" };
      const proto = { id: pk, name: FACTION[fid] + TIER[t].proto, icon: "📜", cat: "special", desc: "死亡空间掉落的改良协议，改进型装备的必需材料。" };
      core.img = "assets/icons/deathspace-materials/" + ck + ".webp";
      proto.img = "assets/icons/deathspace-materials/" + pk + ".webp";
      DS_MAT[ck] = core;
      DS_MAT[pk] = proto;
    }
  })();
  function dsMatKey(faction, tier, kind) {
    return "ds_" + (kind === "proto" ? "proto" : "core") + "_" + String(faction || "") + "_" + String(tier || "");
  }

  // ================================================================
  // 势力加密数据 / 深层舰船数据（2026-11-29，A4 闭环）
  //   1 代：加密数据喂舰船 materialCost（低10/中20/高30），深层数据喂旗舰+泰坦组件。
  //   本作：12 艘同名舰船加 materialCost，精英/BOSS 按 band 掉落（见 engine/combat.js）。
  //   ⚠️ 内部键全 ASCII；中文显示名沿用本作势力译名（劫团/赤誓/静默），禁写 1 代裸名。
  //   档位映射：band2 边境→低阶 / band3 低安→中阶 / band4 深空→高阶；
  //             band5 0.0 深层→深层舰船数据（按势力三选一）。
  // ================================================================
  const ENC = {};
  (function () {
    const F = { angel: "劫团", blood: "赤誓", sansha: "静默" };
    const TIER = { low: "低阶", mid: "中阶", high: "高阶" };
    for (const fid in F) for (const t in TIER) {
      const k = "enc_" + fid + "_" + t;
      ENC[k] = { id: k, name: F[fid] + TIER[t] + "加密数据", icon: "🔐", img: "assets/icons/encrypted-data/" + k + ".webp", cat: "special",
        desc: "据点精英/BOSS 掉落。舰船总装时作为稀有材料消耗。" };
    }
    // 深层舰船数据：1 代按势力谱系映射（angel→天穹 / blood→重垒 / sansha→裂界）
    const DEEP = { firmament: "天穹", bastion: "重垒", rift: "裂界" };
    for (const d in DEEP) {
      const k = "deep_data_" + d;
      ENC[k] = { id: k, name: DEEP[d] + "深层舰船数据", icon: "🛰", img: "assets/icons/deep-data/" + k + ".webp", cat: "special",
        desc: "0.0 深域精英/BOSS 掉落。旗舰与泰坦组件总装的必需材料。" };
    }
  })();
  function encKey(faction, tier) {
    const f = (faction === "angel" || faction === "blood" || faction === "sansha") ? faction : "sansha";
    return "enc_" + f + "_" + ((tier === "low" || tier === "mid" || tier === "high") ? tier : "low");
  }
  function deepDataKey(faction) {
    return "deep_data_" + (faction === "angel" ? "firmament" : faction === "blood" ? "bastion" : "rift");
  }

  // ================================================================
  // 势力装备生产许可（2026-12-12 回填，1 代 data/equipment.js 的 cost 键原样）
  //   1 代：3 势力 × D/C/B/A/S 五档，31 条势力装备配方各吃 2~10 个；
  //        掉落见 COMBAT_ZONES.gearDrops：精英 1% / BOSS 7%（前三档）或 4%（后两档）。
  //   本作此前把这条线**整条换成**「势力声望档门槛」（production.js 的 requiresRel），
  //   与 1 代不符 —— 本次按 1 代回填成真材料，掉落走 engine/combat.js 的 licenseDropOf。
  //   ⚠️ 内部键全 ASCII；档位字母保留 1 代 D/C/B/A/S，便于与掉落表/配方逐条对照。
  //   ⚠️ 必须进 ALL + startingResources 补 0（漏一个 = 新档 undefined，成本检查 NaN）。
  // ================================================================
  const LIC = {};
  (function () {
    const F = { angel: "劫团", blood: "赤誓", sansha: "静默" };
    const TIER = { d: "D", c: "C", b: "B", a: "A", s: "S" };
    const KIND = { d: "入门型", c: "标准型", b: "强化型", a: "精锐型", s: "终焉型" };
    for (const fid in F) for (const t in TIER) {
      const k = "lic_" + fid + "_" + t;
      LIC[k] = { id: k, name: F[fid] + "装备生产许可" + TIER[t], icon: "📄", img: "assets/icons/equipment-licenses/" + k + ".webp", cat: "special",
        desc: KIND[t] + "势力装备的制造许可（" + TIER[t] + " 档）。据点精英 / BOSS 掉落，制造对应档位的势力装备时消耗。" };
    }
  })();
  function licKey(faction, tier) {
    const f = (faction === "angel" || faction === "blood" || faction === "sansha") ? faction : "sansha";
    const t = String(tier || "d").toLowerCase();
    return "lic_" + f + "_" + ((t === "c" || t === "b" || t === "a" || t === "s") ? t : "d");
  }

  const warItems = [
    ["cosmic_war_redstar", "赤星瞄准镜", 1000, 5, "全舰队命中 +5"],
    ["cosmic_war_phantom", "幻影偏转器", 1000, 5, "全舰队闪避 +5"],
    ["cosmic_war_everalloy", "永固合金", 1000, 5, "结构上限 +5%"],
    ["cosmic_war_azure", "苍蓝壁垒", 1000, 5, "护盾上限 +5%"],
    ["cosmic_war_scales", "泰坦鳞片", 1000, 5, "装甲上限 +5%"],
    ["cosmic_war_focus", "恒星聚焦晶体", 2000, 10, "激光武器伤害 +5%"],
    ["cosmic_war_ballistic", "奇点弹道核心", 2000, 10, "火炮伤害 +5%"],
    ["cosmic_war_guidance", "末日制导矩阵", 2000, 10, "导弹伤害 +5%"],
    ["cosmic_war_hunter", "猎杀协议", 2000, 10, "对精英伤害 +8%"],
    ["cosmic_war_lance", "弑神之矛", 2000, 10, "对首领伤害 +8%"],
    ["cosmic_war_field", "永续力场", 2500, 15, "护盾维修量 +8%"],
    ["cosmic_war_living", "活性装甲", 2500, 15, "装甲维修量 +8%"],
    ["cosmic_war_nanites", "自愈纳米群", 2500, 15, "结构维修量 +8%"],
    ["cosmic_war_resolve", "不灭意志", 3000, 15, "损管减伤效果相对提高 10%，仍受减伤上限限制"],
    ["cosmic_war_lifepod", "深空维生舱", 3000, 15, "自身总耐久低于 30% 时维修量额外 +15%"],
    ["cosmic_war_phoenix", "凤凰之心", 6000, 20, "每波每艘船首次遭受致命伤害时保留 1 点结构，免伤至本轮结束"],
    ["cosmic_war_warforge", "战争熔炉", 5000, 20, "每满 5 轮伤害 +2%，最多 +10%"],
    ["cosmic_war_dawn", "破晓之光", 5000, 20, "每波前 3 轮伤害 +15%"],
    ["cosmic_war_verdict", "终焉裁决", 5000, 20, "对剩余耐久不超过 20% 的目标伤害 +20%"],
    ["cosmic_war_lonewolf", "孤狼之魂", 5000, 20, "单舰出战伤害 +10%，受到伤害降低 5%"],
    ["cosmic_war_trinity", "命运共同体", 5000, 20, "三舰出战时每存活一艘友舰，自身受到伤害降低 3%"],
    ["cosmic_war_sentinel", "最后的守望者", 5000, 20, "多舰出战仅剩自己时，伤害和维修量 +20%"]
  ];
  for(const [id,name,medals,gate,desc] of warItems){
    COSMIC[id]={id,name,medals,gate,desc,cat:"cosmic",icon:"◆",img:"assets/icons/cosmic/"+id+".webp",legend:gate===20};
  }
  const ALL = Object.assign({}, TOP, ORE, GAS, MINERAL, COMPONENT, BLUEPRINT, AMMO, PLANET, MOON_ORE, TACTIC, TITAN, CARGO, COSMIC, DS_TICKET, CHIP, DS_MAT, ENC, LIC);

  // 增强剂瓶身（booster:<id>）与战术材料（tactic:*）的显示名回退：
  // 增强剂数据由 js/lib/eveidle/data/boosters.js 运行时全局加载（window.BOOSTER_ITEMS），
  // 此处不在 ALL 静态展开，避免重复维护；meta() 在调用期（库已加载）查表即可。
  function meta(id) {
    if (!id) return null;
    if (ALL[id]) return ALL[id];
    if (typeof id === "string" && id.startsWith("booster:")) {
      const it = (typeof window !== "undefined" && window.BOOSTER_ITEMS) ? (window.BOOSTER_ITEMS[id.slice(8)] || null) : null;
      if (it) return { id: it.itemId, name: it.name, icon: "🧪", cat: "booster", desc: it.description || "" };
    }
    // 考古池（2026-11-27 S6）：文物/探针/凭证真值在 state.archaeology.*，不镜像进 state.res，
    // 故不进 ALL（否则 store.js 读档会按「不在 ALL」清空 state.res 里的同名键）。
    // 显示名走这里动态查表，与 booster 同模式；仓库分类按 1 代：
    //   文物(非校准)→trade 交易品 / 校准基体+凭证→special 特殊物资 / 探针→consumable 消耗品。
    if (typeof id === "string") {
      const NSK2 = (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
      const AC = NSK2 && NSK2.Data && NSK2.Data.ArchaeologyContent;
      if (AC) {
        if (id.startsWith("art:")) {
          const a = AC.artifactById ? AC.artifactById(id.slice(4)) : null;
          if (a) {
            const cal = a.category === "calibration";
            return {
              id: id, name: a.name,
              icon: a.category === "lp" ? "🎖" : (cal ? "🧪" : "📜"),
              img: ARCHAEOLOGY_ARTIFACT_ICON_IDS.has(a.id) ? "assets/icons/archaeology-artifacts/" + a.id + ".webp" : null,
              cat: cal ? "special" : "trade",
              tier: Math.max(1, ["I", "II", "III", "IV", "V"].indexOf(a.tier) + 1),
              desc: cal ? "考古校准基体：留给改造件强化，不回收"
                : (a.category === "lp" ? "考古功勋文物：可兑换 " + a.lpValue + " 功勋"
                  : "考古文物：可回收 " + a.iskValue + " 星币"),
            };
          }
        }
        if (id.startsWith("probe:")) {
          const p = AC.probeById ? AC.probeById(id.slice(6)) : null;
          if (p) return {
            id: id, name: p.name, icon: "🔬", cat: "consumable",
            tier: Math.max(1, Math.min(5, Math.floor((p.level - 1) / 20) + 1)),
            desc: "考古探针：扫描 +" + (p.scanBonus || 0) + "，周期 -" + Math.round((p.cycleReduction || 0) * 100) + "%",
          };
        }
        if (id.startsWith("voucher:")) {
          const v = AC.VOUCHERS[id.slice(8)];
          if (v) return { id: id, name: v.name, icon: "🎫", img: "assets/icons/archaeology-vouchers/" + id.slice(8) + ".webp", cat: "special", desc: v.desc || "考古凭证" };
        }
      }
    }
    return null;
  }

  // 仅用于界面和结算文案，不改变存档键或仓库分类。
  function displayName(id, fallback = "未知物品") {
    if (!id || typeof id !== "string") return fallback;
    const w = typeof window !== "undefined" ? window : null;
    const d = w?.NSK?.Data;
    const ac = d?.ArchaeologyContent;
    return meta(id)?.name || d?.Equipment?.byId?.(id.replace(/^equipment:/, ""))?.name
      || ac?.probeById?.(id)?.name || ac?.artifactById?.(id)?.name || ac?.VOUCHERS?.[id]?.name
      || w?.BOOSTER_ITEMS?.[id]?.name || d?.Ships?.SHIPS?.[id]?.name
      || (/[一-龥]/.test(id) ? id : fallback);
  }

  // 仓库初始资源
  function startingResources() {
    return {
      credits: 20000,
      fuel: 100,
      lp: 0,
      fe_ore: 200, ni_ore: 120, bo_ore: 0, mx_ore: 0, no_ore: 0, zr_ore: 0, px_ore: 0,
      hy_gas: 0, he_gas: 0, crude_fullerene: 0, stable_fullerene: 0, high_purity_fullerene: 0, poly_gas: 0, ultra_pure_poly_gas: 0,
      fe_alloy: 60, ni_alloy: 40, bo_alloy: 0, mx_alloy: 0, no_alloy: 0, zr_alloy: 0, px_alloy: 0, morph_alloy: 0,
      integrated_hull: 10, power_core: 6, functional_system: 4,
      bp: 0,
      ammo_laser: 300, ammo_missile: 300, ammo_cannon: 300,
      planet_lava: 0, planet_gas: 0, planet_ice: 0, planet_plasma: 0, planet_bio: 0, planet_mag: 0,
      ga_moon: 0, pt_moon: 0, hf_moon: 0, os_moon: 0, pm_moon: 0, rb_moon: 0,
      // 潜能芯片（2026-11-29）：解码产物，新档全 0。
      // ⚠️ 必须与 Resources.CHIP 的键集合同步 —— 漏一个就会让 state.res[key] 是 undefined
      //    （算式里 NaN、UI 显示 undefined），探针 _chip_probe 有专项断言守这条。
      chip_unknown: 0, chip_cat: 0, chip_affix: 0,
      chip_sk_mining: 0, chip_sk_gas: 0, chip_sk_archaeology: 0, chip_sk_refine: 0,
      chip_sk_manufacture: 0, chip_sk_combatLaser: 0, chip_sk_combatTurret: 0, chip_sk_missile: 0,
      chip_sk_defense: 0, chip_sk_piloting: 0, chip_sk_capacitor: 0,
      chip_buff_planet: 0, chip_buff_targeting: 0,
      // 泰坦材料（2026-11-29）：18 键全 0。此前漏在本表外 → 新档 state.res[键] 是 undefined，
      //   冶炼/强化成本检查读到 undefined（NaN 风险），且仓库面板显示空白。
      //   ⚠️ 与 Resources.TITAN 的键集合同步，_titan_probe 有双向守护断言。
      star_corpse_titanium: 0, phase_iridium_core: 0,
      titan_struct_alloy: 0, titan_phase_alloy: 0, titan_composite_plate: 0,
      titan_hull_plate: 0, titan_hull_frame: 0, titan_hull_reinforcement: 0,
      titan_weapon_barrel: 0, titan_weapon_core: 0, titan_weapon_mount: 0,
      titan_core_reactor: 0, titan_core_computer: 0, titan_core_shield: 0,
      titan_hull_assembly: 0, titan_weapon_assembly: 0, titan_core_assembly: 0,
      // 势力加密数据 / 深层舰船数据（2026-11-29）：12 键全 0，与 Resources.ENC 同步。
      //   ⚠️ startingResources 是硬编码列表，不会随 ALL 自动补键 —— 漏一个就 undefined。
      enc_angel_low: 0, enc_blood_low: 0, enc_sansha_low: 0,
      enc_angel_mid: 0, enc_blood_mid: 0, enc_sansha_mid: 0,
      enc_angel_high: 0, enc_blood_high: 0, enc_sansha_high: 0,
      deep_data_firmament: 0, deep_data_bastion: 0, deep_data_rift: 0,
      // 宇宙奇珍：全游戏唯一，新档为 0，只能由一次性事件授予。
      metal_crystal_core: 0, stellar_forge_core: 0,
      cosmic_arch_ore_yield: 0, cosmic_arch_gas_yield: 0, cosmic_arch_ore_twin: 0, cosmic_arch_gas_twin: 0,
      // 空间站核心五件（2026-12-13）：战斗掉落，全游戏唯一，与 Resources.COSMIC 同步。
      //   ⚠️ 漏登记 ⇒ 掉落写进 state.res 后被 store.js 按 ALL 清洗掉（掉落白给）。
      cosmic_smelt: 0, cosmic_ship_eng: 0, cosmic_equip_eng: 0, cosmic_booster: 0, cosmic_precursor: 0,
      // B 组排队深度四件（2026-12-13）：同一坑，漏登记 = 掉落白给。
      cosmic_kaiber: 0, cosmic_primordium: 0, cosmic_zerofield: 0, cosmic_spice: 0,
      ...Object.fromEntries(warItems.map(([id])=>[id,0])),
      cosmic_stellar: 0, cosmic_cycle: 0, cosmic_energy_matrix: 0, cosmic_dyson: 0,
      // 势力装备生产许可（2026-12-12 回填）：3 势力 × 5 档 = 15 键全 0，与 Resources.LIC 同步。
      lic_angel_d: 0, lic_angel_c: 0, lic_angel_b: 0, lic_angel_a: 0, lic_angel_s: 0,
      lic_blood_d: 0, lic_blood_c: 0, lic_blood_b: 0, lic_blood_a: 0, lic_blood_s: 0,
      lic_sansha_d: 0, lic_sansha_c: 0, lic_sansha_b: 0, lic_sansha_a: 0, lic_sansha_s: 0,
    };
  }

  // 资源元信息（HUD 顺序）
  const HUD_ORDER = ["credits", "fuel", "lp",
    "fe_ore", "ni_ore", "bo_ore", "mx_ore", "no_ore", "zr_ore", "px_ore",
    "crude_fullerene", "he_gas", "stable_fullerene", "hy_gas", "high_purity_fullerene", "poly_gas", "ultra_pure_poly_gas",
    "fe_alloy", "ni_alloy", "bo_alloy", "mx_alloy", "no_alloy", "zr_alloy", "px_alloy", "morph_alloy",
    "integrated_hull", "power_core", "functional_system",
    "destroyer_integrated_hull", "destroyer_power_core", "destroyer_functional_system",
    "cruiser_integrated_hull", "cruiser_power_core", "cruiser_functional_system",
    "battleship_integrated_hull", "battleship_power_core", "battleship_functional_system",
    "capital_integrated_hull", "capital_power_core", "capital_functional_system",
    "supercapital_integrated_hull", "supercapital_power_core", "supercapital_functional_system",
    "bp",
    "ammo_laser", "ammo_missile", "ammo_cannon",
    "planet_lava", "planet_gas", "planet_ice", "planet_plasma", "planet_bio", "planet_mag",
    "ga_moon", "pt_moon", "hf_moon", "os_moon", "pm_moon", "rb_moon"];

  return { TOP, ORE, GAS, MINERAL, MOON_ORE, COMPONENT, BLUEPRINT, AMMO, PLANET, TACTIC, TITAN, CARGO, COSMIC, CHIP, DS_MAT, dsMatKey, ENC, encKey, deepDataKey, LIC, licKey, ALL, HUD_ORDER, startingResources, meta, displayName, ISK_TO_CREDITS, iskToCredits };
});
