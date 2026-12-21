// ================================================================
// 深空星疆 —— Data.StarMap：固定星图生成（EVE 式有机簇团结构）
// 设计要点（§5/§11）：
//  - 系统名复用前作命名池（中文诗意名 + 风格译名），解耦后不含 EVE 裸名
//  - 【固定星图】全量 207 系统，命名不洗牌不抽样（NODE_NAMES[i] 固定对应 node_i）
//  - 【有机云团】不画领地圆盘、不留规则虚空：各区域用「重叠高斯团」散布，
//      核心区 sigma 小 + 节点多 → 高密度核心；外围 sigma 大 + 节点少 → 稀疏长散，
//      相邻团大面积重叠 → 颜色互相犬牙交错（EVE 星图那种融合感，而非分明地界）。
//      区域靠「密度 + 颜色 + 漂浮文字标签」自然区分，无硬边界。
//  - 【层级】207 系统 -> 12 区域(Region) -> 每域 3~6 星座(Constellation)（域内 k-means 聚类）
//  - 【连边三层】星座内密网(MST+近邻) + 星座间桥 + 区域间长途星门(高燃料/战略要冲)
//  - 同一张图每次新存档完全一致（固定种子 mulberry32）
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.StarMap = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.StarMap = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // —— 207 个系统名（解耦命名池，固定全量）——
  const NODE_NAMES = ["灰之域","烬之扉","星之海","白昼尽头","落日幽谷","蓝晶原","银河浅滩","寒星湾","沉默边境","远方灯塔","黑潮","碎星带","流光海","无声深渊","孤城","雾隐之地","铁幕","冰火边境","暮色航道","日出港","羽落川","黑石湾","远古门庭","翠灭星海","玛蒂尔","维拉克斯","诺伊萨","阿尔忒","塞拉菲","卡洛恩","伊斯塔尔","泽布隆","奥瑞斯","塔维恩","米拉赫","科尔萨","尤弥尔","瓦伦特","利奥斯","艾斯卡","赫利俄","萨恩特","普罗米亚","德拉维","昆塔尔","奥菲兰","拉格纳","梅尔希","埃尔诺","贝洛辛","卡西尔","德尔塔","弗拉克","戈尔宁","赫斯塔","伊诺维","拉斐尔","科瑞恩","莱斯特","莫拉克","纳维斯","奥兰德","佩拉辛","阿斯特","布雷恩","塞尔瓦","托勒恩","乌尔萨","希格玛","泽里昂","卡斯佩","伊沃尔","诺坎","维瑟尔","阿洛恩","赫塔尔","米瑞克","萨沃斯","奥德林","贝尔塔","科维恩","莱昂斯","德维卡","塔洛斯","艾玛尔","璃安","霁川","弥珀","洛迦","赫岚","缇欧","维岚","萨芮","澜序","诺弥","塞芙","柯岚","伊泽尔","塔弥","莱芙","奥迦","米妲","泽恩","卡洛斯","瑟琳","尤格","贝芮","德索","弗恩","戈拉","赫洛","伊芙宁","拉乌","科塔","莱弥","莫恩","纳迦","奥芙","佩洛","阿斯洛","布伦","塞勒","托恩","乌弥","希洛","泽芙","卡岚","伊萨","诺泽","维洛恩","阿洛斯","赫因","米莱","萨洛","奥汀","贝恩","科洛斯","莱塔","德恩","塔芙","艾洛","芮安","洛珊","弥洛斯","澈影","烬歌","星阙","暮岚","霜庭","青砾","玄湾","流烁","寂光","远烬","寒穹","烁庭","云岫","沉弦","苍澜","夜汐","微烬","赤霄","青冥","银岚","幽棘","裂穹","眠星","雾棱","临渊","归墟","无垠","长昼","残响","静潮","晦光","白砾","深蓝","映岚","星渡","烬原","霁野","荒庭","流霜","寒汐","澄湾","玄星","暮河","黯潮","辉岑","离歌","朔风","青燧","孤烛","天陨","月蚀","曜痕","寰影","辰砂","星陇","迦南","弥塞","洛希","维塔","瑟昂","欧律","诺瓦恩","阿尔戈斯"];

  // —— 9 个区域（原创名 + 领域色 + 资源偏置 rich + 锚点/散布 sigma/系统数）——
  //    锚点密集的核心三区（苍曜/霜环/玄渊）→ 高密度核心；外围六区 sigma 大、节点少 → 稀疏融合
  //    stage：进度档（1 初期 / 2 中期 / 3 后期，由 rich 推导）；sec：安全度 1.0(高安)→0.05(0.0 死寂)；
  //    pirate：主导海盗势力（复用 3 大雇佣势力 id，设定上它们也是星区劫掠者）。
  //    secLevel：EVE 式安全等级分档（复用 EVE-IDLE combat 区 schema 的 band 命名）。
  //    软进度：不硬锁后期区，但连边燃料按目的地区 stage 加价（见 addEdge），高威胁区自然劝退。
  //    安全等级分档表（iskMult 赏金倍率 / repMult 声望倍率 / fuelMult 燃料倍率 / band 敌舰强弱档）：
  //    ⚠️ 2026-11-01 清理：删掉 requiredCL 与 PIRATE_POWER/piratePower。
  //       前者是自创的「推荐战斗等级」序列（1/15/35/55/80，与 1 代敌舰 level 1/20/40/60/80 不符），
  //       后者是自创的「海盗战力」标量（14/28/46/72/110），与真实编队血量/火力毫无关系。
  //       1 代没有任何「战力」概念——敌方强弱就是编队里每艘船的 hp/hit/dodge/baseDamage 本身，
  //       所以这里只保留 band（指向 1 代 ENEMY_DATABASE 的档位），强度一律从 pirates.fleetFor 读。
  const SECLEVEL_TABLE = {
    "1.0-0.8": { name: "高安", iskMult: 1.0, repMult: 1.0, fuelMult: 1.0,  band: 1 },
    "0.7-0.5": { name: "边境", iskMult: 1.5, repMult: 1.2, fuelMult: 1.1,  band: 2 },
    "0.4-0.3": { name: "低安", iskMult: 2.0, repMult: 1.5, fuelMult: 1.2,  band: 3 },
    "0.2-0.1": { name: "深空", iskMult: 2.5, repMult: 1.8, fuelMult: 1.35, band: 4 },
    "0.0":     { name: "0.0", iskMult: 3.5, repMult: 2.5, fuelMult: 1.8,  band: 4 },
  };

  // 12-21 玩家可见安等文案唯一出口：内部 band 数字不露到 UI。
  //   band4 = 0.0 星域普通节点（深空档在此无星域使用）；band5 = 0.0 星域高档节点（每域每 4 个 1 个）。
  //   高档节点按用户定案显示 -0.2～-0.1，比 0.0 更低一档；只改显示，不动 band/secLevel 数据与数值。
  const BAND_SEC_LABEL = {
    1: "高安（1.0～0.8）",
    2: "边境（0.7～0.5）",
    3: "低安（0.4～0.3）",
    4: "0.0",
    5: "-0.2～-0.1",
  };
  function bandSecLabel(band) { return BAND_SEC_LABEL[Math.max(1, Math.min(5, Math.floor(Number(band) || 1)))]; }

  // 富裕度完全由安等决定（EVE 式：高安贫瘠、低安富、0.0 最肥），不再有独立 T 评级
  const SEC_RICHNESS = { "1.0-0.8": 1, "0.7-0.5": 2, "0.4-0.3": 3, "0.2-0.1": 4, "0.0": 4 };
  function richnessOf(secLevel) { return SEC_RICHNESS[secLevel] || 1; }
  // 节点富裕度读取：新档走 richness，旧档回退 tier，再不济取 1（兼容老存档）
  function nodeRich(n) { return n.richness != null ? n.richness : (n.tier != null ? n.tier : 1); }
  // 海盗强度不再有独立标量：由 band → pirates.fleetFor(band, faction) 取 1 代 ENEMY_DATABASE 原值
  // 2026-11-27 定稿：12 星域 = 4 安等（高安/边境/低安/00）× 3 势力（苍/赤/静），
  //   每势力 4 域、每域 17~18 星系，合计 207。四个安等各出一档 band：
  //   高安 band1 / 边境 band2 / 低安 band3 / 00 band4；
  //   band5 由各域内 1/4 的「高档节点」产生（见 data/raids.js attach），不占独立安等。
  //   ⇒ 1 代档4/5/6 三档压进本作 band4/5：00 普通节点=档4，高档节点=档5。
  //
  // 2026-11-28 布局改版（用户定案）：弃用 4×3 等距阵列，改「径向分层 + 先驱遗迹居中」——
  //   径向序（由内向外）：先驱遗迹 ⊘（纯空，后续接遗迹玩法）→ 00 → 低安 → 边境 → 高安。
  //   ring 0=00（紧贴遗迹） 1=低安 2=边境 3=高安（最外圈）；deg/half = 该域在环带上的
  //   角度中心与半宽（度）。同层三个域宽度刻意不等，段与段之间留深空缺口 ——
  //   外圈因此天然断成三段，读作「文明的孤岛带」，而不是一整圈靶环。
  //   几何实现在下方 LAY_* 常量 + layBandR/laySegOK/layWarp。
  //   旧档强制升级（STATE_VERSION 10 / SAVE_KEY v9）：星图整体重排，无兼容负担。
  const REGION_DEFS = [
    // 高安 band1（stage1 试玩开放）—— ring 3：最外圈
    { name: "苍曜星域", color: "#5ad1a0", rich: 2, stage: 1, secLevel: "1.0-0.8", pirate: "angel",  ring: 3, deg: 137, half: 34, size: 17 },
    { name: "霜环星域", color: "#5fb8ff", rich: 2, stage: 1, secLevel: "1.0-0.8", pirate: "blood",  ring: 3, deg: 250, half: 26, size: 17 },
    { name: "沉沙星域", color: "#e8b45a", rich: 1, stage: 1, secLevel: "1.0-0.8", pirate: "sansha", ring: 3, deg: 20,  half: 30, size: 17 },
    // 边境 band2（stage1 试玩开放）—— ring 2
    { name: "远寂星域", color: "#cfd8e3", rich: 2, stage: 1, secLevel: "0.7-0.5", pirate: "angel",  ring: 2, deg: 92,  half: 42, size: 17 },
    { name: "烬晓星域", color: "#e0935a", rich: 2, stage: 1, secLevel: "0.7-0.5", pirate: "blood",  ring: 2, deg: 222, half: 38, size: 17 },
    { name: "缚沙星域", color: "#c9d45a", rich: 2, stage: 1, secLevel: "0.7-0.5", pirate: "sansha", ring: 2, deg: 335, half: 36, size: 17 },
    // 低安 band3 —— ring 1
    { name: "裂穹星域", color: "#4aa8c8", rich: 3, stage: 2, secLevel: "0.4-0.3", pirate: "angel",  ring: 1, deg: 47,  half: 52, size: 17 },
    { name: "幽烬星域", color: "#9b8cff", rich: 3, stage: 2, secLevel: "0.4-0.3", pirate: "blood",  ring: 1, deg: 177, half: 42, size: 17 },
    { name: "玄渊星域", color: "#b07cff", rich: 3, stage: 2, secLevel: "0.4-0.3", pirate: "sansha", ring: 1, deg: 290, half: 44, size: 17 },
    // 00 band4（ring 0：紧贴遗迹；死亡空间 8/10/10/10 的钥匙挂高档节点）
    { name: "碧落星域", color: "#7ee0c0", rich: 4, stage: 3, secLevel: "0.0", pirate: "angel",  ring: 0, deg: 2,   half: 60, size: 18 },
    { name: "残辉星域", color: "#e879a8", rich: 4, stage: 3, secLevel: "0.0", pirate: "blood",  ring: 0, deg: 132, half: 64, size: 18 },
    { name: "赤潮星域", color: "#ef6b5a", rich: 4, stage: 3, secLevel: "0.0", pirate: "sansha", ring: 0, deg: 245, half: 56, size: 18 },
  ];

  // ============================================================
  // 星图布局几何（2026-11-28 布局改版）
  //   极坐标：t = 角度(rad)；r = 半径（纵向未压缩）；落地坐标 y 再乘 LAY_YS 压成椭圆视角。
  //   5 条层边界全部由角度决定（正弦叠加）⇒ 每层都是「歪的环带」，没有任何一段正圆弧。
  // ============================================================
  const LAY_YS = 0.72;      // 纵向压缩（16:10 视野）
  const LAY_STEP = 20;      // 格点步长（只用于归属判定与相邻统计，不进入最终坐标）
  const LAY_LIM = 1900;     // 格点扫描半径（> 最外缘 1830）
  const LAY_GAP = [92, 82, 72, 60];   // 域内点间最小间距，ring 0(00) → 3(高安)：越靠外越密
  const LAY_ADJ_MIN = 9;    // 相邻判定阈值：两域共享的格点边数 ≥ 9（≈180px 实际边界）

  function layBandR(t) {
    const s = Math.sin;
    return [
      365 + 62 * s(3 * t + 0.9) + 34 * s(5 * t - 2.1),    // 0 遗迹边界（= 00 内界）
      905 + 96 * s(2 * t + 0.5) + 48 * s(4 * t + 1.9),    // 1 00 外边界
      1245 + 88 * s(2 * t + 2.6) + 44 * s(5 * t + 0.7),   // 2 低安外边界
      1500 + 78 * s(3 * t + 1.5) + 38 * s(4 * t - 0.6),   // 3 边境外边界
      1720 + 70 * s(2 * t - 1.1) + 36 * s(5 * t + 2.4),   // 4 高安外缘
    ];
  }
  const LAY_BY_RING = [[], [], [], []];
  REGION_DEFS.forEach((rd, i) => LAY_BY_RING[rd.ring].push(i));
  // 段窗口判定：窗口边界加正弦抖动，避免「刀切直线」的角度切口
  function laySegOK(ring, tDeg) {
    const a = tDeg * Math.PI / 180;
    const jit = 6.0 * Math.sin(a * 6 + ring * 1.7) + 3.2 * Math.sin(a * 11 - ring);
    for (const di of LAY_BY_RING[ring]) {
      const rd = REGION_DEFS[di];
      const d = ((tDeg - rd.deg + 540) % 360) - 180;
      if (Math.abs(d) <= rd.half + jit) return true;
    }
    return false;
  }
  // 坐标扰动：域界不能是直线中垂线，否则 12 个域会被切成规整的扇形
  function layWarp(x, y) {
    return {
      x: x + 42 * Math.sin(y / 205 + 1.7) + 23 * Math.sin(y / 81 + 0.3),
      y: y + 42 * Math.sin(x / 193 + 2.4) + 23 * Math.sin(x / 77 + 1.5),
    };
  }

  // —— 初始开放 stage 1；stage 2 由拓荒许可任务开放，stage 3（0.0）保留后续门禁 ——
  // 地图数据先按 stage 生成初始 trialOpen；存档规范化会叠加已签发的拓荒许可。
  const TRIAL_STAGE_MAX = 1;
  // 行星类型按区域 stage 分层（2026-12-15 用户改：低安与 0.0 要有所有产出的星球）：
  //   · stage1（高安/边境）仍只出 lava/gas/ice —— 试玩期固定星图与新手引导的类型分布不变；
  //   · stage2/3（低安/0.0）改为全 6 种池 → 低安与 00 同时能采到 lava/gas/ice + plasma/temperate/storm。
  //   ⚠️ pool 变长但 rand() 消耗次数仍恰好 1 次 ⇒ 后续天体/角度序列不动；stage2/3 的 planetType 会重掷。
  // 每颗行星天体固定 1 个 planetType → 只产其对应产物（满足「每种行星只产出其对应产品」）。
  const TRIAL_PLANET_TYPES = ["lava", "gas", "ice"];
  const LOCKED_PLANET_TYPES = ["plasma", "temperate", "storm"];
  const ALL_PLANET_TYPES = TRIAL_PLANET_TYPES.concat(LOCKED_PLANET_TYPES);
  //   ⚠️ stage1 仍用主 PRNG 抽 3 选 1（固定星图逐位不变）；stage2/3 照旧消耗 1 次 rand 后，
  //      改用 hashPrng(bodyId+"_pt") 从 6 种池抽 —— 这样旧档 ensureBodies 迁移能算出同一个类型。
  function planetTypeForStage(stage, rand, bodyId) {
    if ((stage || 1) <= TRIAL_STAGE_MAX) return TRIAL_PLANET_TYPES[Math.floor(rand() * TRIAL_PLANET_TYPES.length)];
    rand();   // 主序列照旧消耗 1 次 rand → 轨道/角度/后续天体序列不动
    const pr = hashPrng(bodyId + "_pt");
    return ALL_PLANET_TYPES[Math.floor(pr() * ALL_PLANET_TYPES.length)];
  }
  // 行星产物丰度（2026-12-15）：按节点 band 给区间（高安低、低安/00 高；提议值待标定）。
  //   · 与矿/气同思路「band 越高越肥」，但区间对齐旧 planetRichness 的 0.8~1.4 基线（高安不变档）。
  //   · 个体值走 hashPrng(body.id + "_planet")，独立于 makeBodies 主 PRNG（不耗 rand，固定星图不重排）。
  const PLANET_RANGE = {
    1: [0.80, 1.20],
    2: [0.95, 1.40],
    3: [1.15, 1.70],
    4: [1.40, 2.00],
    5: [1.65, 2.40],
  };
  function planetAbundance(nodeBand, bodyId) {
    const rng = PLANET_RANGE[nodeBand] || PLANET_RANGE[1];
    const pr = hashPrng(bodyId + "_planet");
    return +(rng[0] + pr() * (rng[1] - rng[0])).toFixed(3);
  }

  // —— 星座名池（原创，足够多，避免与系统名/星域名撞车）——
  const CONST_NAMES = ["北辰","落霞","寒霜","幽蓝","赤焰","银辉","玄墨","青冥","暮光","星澜","沉沙","破晓","孤星","霜河","远岚","流光","寂夜","苍梧","丹曦","残月","长庚","太微","天枢","瑶光","玄戈","招摇","织火","陨星","蜃楼","瀚海","墟烟","晗光","望舒","烛龙","溟海","玦影","穹苍","离朱","幽都","丹宸","白藏","玄英","青阳","广漠","封狼","天驷","天苑","天街","天津","天渊","天潢","天关","天钺","天棓","天枪","天厨","天船","天毕","天节","天相","天柱","天泉","天沚","北落","参宿"];

  // 矿种分带（解耦内部键）：仅作「矿种→tier」映射；节点 abundance 含【全部】矿种，
  // 由 oreAbundance(...) 按节点 band × 资源组直接给区间（2026-12-12 丰度重定，见函数定义处）。
  const ORE_BY_TIER = { 1: ["fe_ore", "ni_ore"], 2: ["bo_ore", "mx_ore"], 3: ["no_ore", "zr_ore"], 4: ["px_ore"] };
  // 气体分带（复用 EVE-IDLE 7 气解锁序）：低阶节点富产低阶气，高阶节点解锁高阶气（越级稀缺可采）
  const GAS_BY_TIER = { 1: ["crude_fullerene"], 2: ["he_gas", "stable_fullerene"], 3: ["hy_gas", "high_purity_fullerene"], 4: ["poly_gas", "ultra_pure_poly_gas"] };
  const ALL_ORES = [], ORE_TIER = {}, ORE_SUB = {};
  for (const t in ORE_BY_TIER) ORE_BY_TIER[t].forEach((o, i) => { ALL_ORES.push(o); ORE_TIER[o] = +t; ORE_SUB[o] = i; });
  const ALL_GASES = [], GAS_TIER = {};
  for (const t in GAS_BY_TIER) for (const g of GAS_BY_TIER[t]) { ALL_GASES.push(g); GAS_TIER[g] = +t; }

  // ============================================================
  // 月岩区（2026-11-06 用户定，1 代原式）：每星系 1 块，挂在行星外侧。
  //   · **不做额外机制**：无钻机、无采掘周期、无碎裂、无临时矿带。
  //     它就是一个采矿作业点，产出直接走既有连续采矿结算
  //     （settle.js: dt / COLLECT_SEC[key] × 丰度 × 成员技能 × 各乘区），不新增任何结算分支。
  //   · **富集度只由安等 band 定，高安相当低**：1 代是「月矿专属高级星带，按采矿等级 20/40/55/70 解锁」，
  //     本作技能无硬上限但试玩期到不了 70，故改用安等当唯一门槛 —— 高安能挖，但挖得极慢。
  //   · 矿种丰寡沿用 1 代的稀有度直觉（镓/铂常见、铷最稀有）。数字可直接标定，不动机制。
  // ============================================================
  const MOON_ORES = ["ga_moon", "pt_moon", "hf_moon", "os_moon", "pm_moon", "rb_moon"];
  // ─────────────────────────────────────────────────────────────────────────
  // 2026-12-12 丰度重定（用户定稿）：矿 / 气不再用「band1 基准 × BAND_YIELD 连乘」，
  // 改为「按 band × 资源组」直接给区间。资源组按数组顺序每 2 个一组：
  //   组0 = 第1、2种（低档）/ 组1 = 第3、4种（中档）/ 组2 = 第5、6、7种（高档，第7种并入）。
  // 迁移规律：低档随 band 温和涨（×1.25~1.33）、中档快涨（×1.5~2.0）、高档从无到有快速爬升，
  // 结构随 band 由低档向高档迁移（高安挖低矿、深空挖高矿）；顶底（band5/band1）总丰度 6 倍。
  // 月矿**不动**（仍走 MOON_BASE × BAND_YIELD），BAND_YIELD 现仅月矿为唯一消费方。
  // 节点 band = 区域 baseBand + (域内序号 %4===3 ? 1 : 0)，与 raids.js:79 同规则。
  // ─────────────────────────────────────────────────────────────────────────
  const BAND_YIELD = { 1: 1.00, 2: 1.25, 3: 1.55, 4: 1.90, 5: 2.30 };   // 仅月矿仍使用
  // 资源 → 组（矿 / 气各自按 ALL_ORES / ALL_GASES 数组下标分组）
  const RES_GROUP = {};
  ALL_ORES.forEach((o, i) => { RES_GROUP[o] = i < 2 ? 0 : (i < 4 ? 1 : 2); });
  ALL_GASES.forEach((g, i) => { RES_GROUP[g] = i < 2 ? 0 : (i < 4 ? 1 : 2); });
  // 区间表 [band][组] = [下限, 上限]；band1 高档组 = 0（高安不产高档矿）
  const RES_RANGE = {
    1: [[0.5, 1.3], [0.2, 0.5], [0, 0]],
    2: [[0.7, 1.7], [0.4, 1.0], [0.05, 0.1]],
    3: [[0.9, 2.0], [0.7, 1.5], [0.2, 0.4]],
    4: [[1.2, 2.6], [1.2, 2.3], [0.5, 1.0]],
    5: [[1.5, 3.2], [2.0, 3.5], [1.2, 2.0]],
  };
  // ★ 2026-12-17：开采算法对齐 1 代（y = dt / COLLECT_SEC × 丰度），基准速率由 0.5/s 改为 1/90/s（镓）。
  //   为保持原有产出（镓 band1 ≈ 36/h），丰度基数同比放大 45 倍：0.02 → 0.9。
  //   即月矿丰度也改成「倍率口径」，与普通矿/气完全同一算法，不再是一套独立绝对速率。
  const MOON_BASE = 0.9;
  // 兼容导出：保留 MOON_SEC_ABUND 名字，值改为 BAND_YIELD 派生（外部若有引用不会拿到旧 25 倍表）
  const MOON_SEC_ABUND = Object.fromEntries([1, 2, 3, 4, 5].map(b => [b, +(MOON_BASE * BAND_YIELD[b]).toFixed(4)]));
  // 月矿种丰度差异（镓/铂常见 → 铷最稀有）：与矿/气的分组丰度同性质，是「丰度」本身，保留。
  // 2026-12-17：曾误当二次压制全改 1.0，实为删掉月矿丰度；已按用户指示恢复原值。
  // 月矿产量 = 1代基准(COLLECT_SEC) × 此丰度 × band 系数 × 个体抖动，与矿/气同一算法。
  const MOON_ORE_MULT = { ga_moon: 1.0, pt_moon: 1.0, hf_moon: 0.6, os_moon: 0.5, pm_moon: 0.35, rb_moon: 0.25 };
  // 月岩区轨道：贴宿主行星外侧 9px（行星间距 ≥40，不会与下一颗行星撞）
  const MOON_ORBIT_GAP = 9;
  // 无行星星系（207 个里有 6 个）的兜底轨道：落在小行星带(72)与最内行星(112+)之间的空档
  const MOON_ORBIT_FALLBACK = 88;

  function moonAbundance(band, prng) {
    const base = MOON_BASE * (BAND_YIELD[band] || BAND_YIELD[1]);
    const out = {};
    for (const o of MOON_ORES) out[o] = +(base * MOON_ORE_MULT[o] * (0.7 + prng() * 0.6)).toFixed(4);  // ±30% 个体抖动（2026-12-11 波动 ×2）
    return out;
  }
  // 幂等纯函数：同一 node.id + band 永远得到同一块月岩区（不依赖调用顺序）。
  // ⚠️ 内部只用 hashPrng，**绝不消耗 makeBodies 的主 PRNG** —— 那里少/多一次 rand()
  //    会让其后的行星与空间站整体错位、整张固定星图重排（同 makeDerelict 的 void rand() 注释）。
  function makeMoonBody(node, band, nodeBand) {
    const pr = hashPrng(node.id + "_moon");
    return {
      id: node.id + "_moon", kind: "moon", name: node.name + " 月岩区",
      orbit: MOON_ORBIT_FALLBACK, ang: Math.floor(pr() * 360), size: 6,
      tier: nodeRich(node), band: band, abundance: moonAbundance(nodeBand || band, pr),
    };
  }
  // 定位：贴到第一颗行星外侧；无行星则用兜底轨道。
  // ⚠️ 只挪月岩区自己，**不让残骸场为它让位** —— placeDerelict 的候选角度一旦把月岩区算进邻居，
  //    207 个星系里就有星系的最优角翻转，残骸场位置跟着变（实测 1 个）。为了「固定星图逐位不变」
  //    这条硬线，改成：残骸场忽略月岩区，月岩区自己按「宿主行星旁 → 逐步往两侧让开」找空档。
  function placeMoon(node, bodies) {
    const m = bodies && bodies.find(b => b.kind === "moon");
    if (!m) return bodies;
    const R2D = Math.PI / 180;
    const host = bodies.find(b => b.kind === "planet");
    const orbit = host ? Math.min(196, (host.orbit || 112) + MOON_ORBIT_GAP) : MOON_ORBIT_FALLBACK;
    const baseAng = host ? host.ang : m.ang;
    const offsets = [14, -14, 30, -30, 48, -48, 68, -68, 90, -90, 120, -120, 150, -150, 180];
    let best = baseAng, bestGap = -Infinity;
    for (const off of offsets) {
      const ang = ((baseAng + off) % 360 + 360) % 360;
      const x = 200 + orbit * Math.cos(ang * R2D);
      const y = 200 + orbit * Math.sin(ang * R2D);
      let gap = Infinity;
      for (const b of bodies) {
        if (b === m || !b.orbit || b.kind === "belt") continue;   // 环状天体铺满整圈，点对点比距离没有意义
        const bx = 200 + b.orbit * Math.cos(b.ang * R2D);
        const by = 200 + b.orbit * Math.sin(b.ang * R2D);
        gap = Math.min(gap, Math.hypot(x - bx, y - by) - ((b.size || 8) + m.size + 6));
      }
      if (gap > bestGap) { bestGap = gap; best = ang; }
      if (gap >= 10) break;
    }
    m.orbit = orbit;
    m.ang = Math.round(best) % 360;
    return bodies;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2026-12-12 丰度重定：按资源 key 查组 → 按节点 band 查区间 → 一次 rand() 定值。
  //   · 组 0/1/2 见 RES_GROUP（数组顺序每 2 个一组，第 7 种并入高档组）
  //   · 区间见 RES_RANGE（band1~5 三组各自给 [下限, 上限]）
  // ⚠️ 每条资源**恰好消耗 1 次 rand()**（连退化区间 [0,0] 也空掷一次）——
  //    保持与旧实现相同的随机数消耗次数，固定星图逐位不重排。
  // ─────────────────────────────────────────────────────────────────────────
  function oreAbundance(key, rand, nodeBand) {
    const table = RES_RANGE[nodeBand] || RES_RANGE[1];
    const rng = table[RES_GROUP[key] || 0];
    const lo = rng[0], hi = rng[1];
    if (hi <= lo) { rand(); return +lo.toFixed(3); }   // 退化区间仍空掷，保序列不变
    return +(lo + rand() * (hi - lo)).toFixed(3);
  }

  // 坐标空间不再有固定 W/H：径向布局的 extent 完全由 layBandR 决定，生成后回填 width/height。

  // —— 星系内部天体（程序化、确定性）——
  // 每个星系 = 1 恒星 + 1 必带小行星带（采矿点，继承节点矿种）+ 2~4 其他天体。
  // 行星=勘探目标 / 残骸=考古目标 / 空间站=势力·工业锚点（后续接入）。
  // 种子化：ensureBodies 用 node.id 哈希 prng（与生成顺序无关、跨存档可复现）；
  // generateStarMap 内部用同一固定 rand 注入，保证「固定星图」每次一致。
  function hashPrng(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    let s = h >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 残骸场轨道半径。早期写的是 200 + rand()*18，但星系视图 viewBox 是 400×400
  // （中心 200，半径 200 正好就是画布边缘），实测 207 个残骸场里 85 个圆心落在画布外、
  // 150 个贴边。现收到 104：落在气云(50) / 小行星带(72) / 行星(112+) 三者之间的空档，
  // 且距四边都有充足余量（104 + 视觉半径 15 = 119 << 200）。
  const DR_ORBIT = 104;
  const DR_RADIUS = 15;   // 残骸场视觉半径（后续图形改造按此展开碎块，当前 size 仍为 9）
  const DR_MIN_GAP = 12;  // 与邻近天体边缘的最小间隙（角度避让的目标值）

  // 残骸场（每个节点恰好 1 个）：风味名（多起点名字给观感）+ 安等 band（遗址 I–V）。
  // 玩家在 UI 自选考古焦点，band 决定掉落肥度，与焦点正交。
  function makeDerelict(node, rand, band) {
    const rt = nodeRich(node);
    const ArchData = (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Archaeology) ? window.NSK.Data.Archaeology : null;
    const an = ArchData ? ArchData.siteName(band, rand) : (node.name + " 残骸场");
    // ⚠️ 下面两次 rand() 必须照旧消耗：makeBodies 里所有天体共用同一条 PRNG 序列，
    //    少调一次会让其后的行星/空间站全部错位，整张固定星图重排。
    void rand();                             // 原 orbit: 200 + rand()*18（值已废弃，仅保留序列消耗）
    const ang0 = Math.floor(rand() * 360);   // 原 ang
    return {
      id: node.id + "_dr", kind: "derelict", name: an,
      orbit: DR_ORBIT, ang: ang0, size: 9, tier: rt, band: band,
      abundance: {},
    };
  }
  // 残骸场定位：用独立 prng 挑角度（不消耗主序列 → 不惊动其它天体），
  // 并在候选角度里挑一个与同星系天体边缘间隙最大的，避免叠在一起点不到。
  // 纯函数 + 幂等：同一 node.id 永远得到同一个角度。
  function placeDerelict(node, bodies) {
    const dr = bodies && bodies.find(b => b.kind === "derelict");
    if (!dr) return bodies;
    const pr = hashPrng(node.id + "_drpos");
    const R2D = Math.PI / 180;
    let bestAng = dr.ang || 0, bestGap = -Infinity;
    for (let k = 0; k < 36; k++) {
      const ang = Math.floor(pr() * 360);
      const x = 200 + DR_ORBIT * Math.cos(ang * R2D);
      const y = 200 + DR_ORBIT * Math.sin(ang * R2D);
      let gap = Infinity;
      for (const b of bodies) {
        if (b === dr) continue;
        if (b.kind === "moon") continue;                // 月岩区不参与：残骸场角度必须与改前逐位一致（它自己避让）
        if (!b.orbit || b.kind === "belt") continue;   // 环状天体铺满整圈，点对点比距离没有意义
        const bx = 200 + b.orbit * Math.cos(b.ang * R2D);
        const by = 200 + b.orbit * Math.sin(b.ang * R2D);
        gap = Math.min(gap, Math.hypot(x - bx, y - by) - ((b.size || 8) + DR_RADIUS));
      }
      if (gap > bestGap) { bestGap = gap; bestAng = ang; }
      if (gap >= DR_MIN_GAP) break;
    }
    dr.orbit = DR_ORBIT;
    dr.ang = bestAng;
    return bodies;
  }
  function makeBodies(node, rand, regionStage, band, nodeBand) {
    const bodies = [];
    const rt = nodeRich(node);
    // 节点 band（1~5）决定矿/气/月矿丰度；区域 band（1~4）仍只用于遗址难度与旧档兜底。
    // 新档必传 nodeBand；旧调用（ensureBodies 补天体等）缺省时回退区域 band，不崩。
    const yldBand = nodeBand || band;
    bodies.push({ id: node.id + "_star", kind: "star", name: node.name + " 主星", orbit: 0, ang: 0, size: 26, tier: rt });
    // 必带小行星带（采矿点）：继承节点矿种 abundance
    const beltOres = {};
    for (const o in node.abundance) beltOres[o] = node.abundance[o];
    bodies.push({ id: node.id + "_belt", kind: "belt", name: node.name + " 小行星带", orbit: 72, ang: Math.floor(rand() * 360), size: 17, tier: rt, abundance: beltOres });
    // 气云（采气点）：**每个星系必有**（2026-11-01 用户定：采矿/采气/考古/海盗四类作业点全星系齐全）。
    // ⚠️ rand() 消耗次数必须与原「40% 概率出现」完全一致 —— 那 131 个原本没气云的星系，
    //    一旦去掉 if 直接生成，会凭空多消耗「角度 1 次 + 每气体 1 次」的随机数，
    //    其后残骸场/行星/空间站全部错位，整张固定星图重排。
    //    做法：仍先掷一次判定（消耗照旧），命中分支沿用原 rand 序列，
    //    未命中的星系改用独立 hashPrng 补一个 —— 主序列一次都不多消耗。
    //    用 node.id+"_gas" 作种子还带来一个好处：ensureBodies 给旧档补的气云与本函数算出的完全同参数。
    if (rand() < 0.4) {
      const gasOres = {};
      for (const g of ALL_GASES) gasOres[g] = oreAbundance(g, rand, yldBand);
      bodies.push({ id: node.id + "_gas", kind: "gas", name: node.name + " 气云", orbit: 50, ang: Math.floor(rand() * 360), size: 22, tier: rt, abundance: gasOres });
    } else {
      const gr = hashPrng(node.id + "_gas");
      const gasOres = {};
      for (const g of ALL_GASES) gasOres[g] = oreAbundance(g, gr, yldBand);
      bodies.push({ id: node.id + "_gas", kind: "gas", name: node.name + " 气云", orbit: 50, ang: Math.floor(gr() * 360), size: 22, tier: rt, abundance: gasOres });
    }
    // —— 每个节点恰好 1 个残骸场（玩家自选考古焦点）——
    bodies.push(makeDerelict(node, rand, band));
    // 其余：2~3 个行星 + 可能 1 空间站（随机池不再含 derelict）
    const pool = ["planet", "planet", "planet", "station"];
    const nExtra = 2 + Math.floor(rand() * 2); // 2~3
    for (let i = 0; i < nExtra; i++) {
      const k = pool[Math.floor(rand() * pool.length)];
      const orbit = 72 + (i + 1) * 40 + rand() * 10;
      const ang = Math.floor(rand() * 360);
      const size = k === "planet" ? 11 + Math.floor(rand() * 8) : 12;
      const b = {
        id: node.id + "_b" + i, kind: k,
        name: node.name + "-" + (i + 1) + (k === "planet" ? " 行星" : " 空间站"),
        orbit: Math.round(orbit), ang: ang, size: size, tier: rt,
      };
      if (k === "planet") {
        b.planetType = planetTypeForStage(regionStage, rand, b.id);
        if ((regionStage || 1) > TRIAL_STAGE_MAX) b.ptPool = 2;   // 低安/00 已按全 6 种池生成（旧档迁移判据）
        b.abundance = planetAbundance(yldBand, b.id);   // 2026-12-15：行星产物也有丰度（按节点 band）
      }
      bodies.push(b);
    }
    // 残骸场先定角度（此时月岩区还没入列表 → 候选角与改前逐位一致）。
    placeDerelict(node, bodies);
    // 月岩区（1 个/星系，2026-11-06）：行星就位后再挂，由 placeMoon 自己避让残骸场。
    bodies.push(makeMoonBody(node, band, yldBand));
    placeMoon(node, bodies);
    return bodies;
  }
  // 旧档/外部构造补天体（幂等）：缺 bodies 才生成；已存在则补全全矿种/全气体（O(1) 不破坏新档确定性）
  function ensureBodies(map, opts) {
    if (!map || !map.nodes) return map;
    // 老档补全节点 band：按 map.nodes 顺序分域计数（与 raids.js:79 同规则），band5 高档节点同样生效。
    const nbByNode = {};
    const regionSeen = {};
    for (const n of map.nodes) {
      const reg = (map.regions || []).find(r => r.id === n.region);
      const bb = (reg && SECLEVEL_TABLE[reg.secLevel]) ? SECLEVEL_TABLE[reg.secLevel].band : 1;
      const i = regionSeen[n.region] || 0;
      regionSeen[n.region] = i + 1;
      nbByNode[n.id] = Math.min(5, bb + (i % 4 === 3 ? 1 : 0));
    }
    for (const n of map.nodes) {
      const nodeBand2 = nbByNode[n.id] || 1;
      if (!n.bodies || !n.bodies.length) {
        const reg2 = (map.regions || []).find(r => r.id === n.region) || {};
        const stage2 = reg2.stage || 1;
        const band2 = SECLEVEL_TABLE[reg2.secLevel] ? SECLEVEL_TABLE[reg2.secLevel].band : 1;
        n.bodies = makeBodies(n, hashPrng(n.id), stage2, band2, nodeBand2); continue;
      }
      // 节点 abundance 补全（缺某矿种则按 tier 补丰寡倍率）
      if (!n.abundance) n.abundance = {};
      let needFill = false;
      for (const o of ALL_ORES) if (!(o in n.abundance)) needFill = true;
      if (needFill) {
        const ar = hashPrng(n.id + "_ab");
        for (const o of ALL_ORES) if (!(o in n.abundance)) n.abundance[o] = oreAbundance(o, ar, nodeBand2);
      }
      // 小行星带同步节点全矿种
      const belt = n.bodies.find(b => b.kind === "belt");
      if (belt) { belt.abundance = {}; for (const o in n.abundance) belt.abundance[o] = n.abundance[o]; }
      // 气云：每星系必有（旧档缺则补，插回小行星带之后，位置与新档一致）；
      // 已存在则补齐缺的气体（O(1)，不破坏新档确定性）。
      let gas = n.bodies.find(b => b.kind === "gas");
      const gr = hashPrng(n.id + "_gas");
      if (!gas) {
        const gasOres = {};
        for (const g of ALL_GASES) gasOres[g] = oreAbundance(g, gr, nodeBand2);
        const gasBody = { id: n.id + "_gas", kind: "gas", name: n.name + " 气云", orbit: 50, ang: Math.floor(gr() * 360), size: 22, tier: nodeRich(n), abundance: gasOres };
        const bi = n.bodies.findIndex(b => b.kind === "belt");
        if (bi >= 0) n.bodies.splice(bi + 1, 0, gasBody); else n.bodies.push(gasBody);
      } else {
        for (const g of ALL_GASES) if (!(g in gas.abundance)) gas.abundance[g] = oreAbundance(g, gr, nodeBand2);
      }
      // 迁移：保证每个节点恰好 1 个残骸场（旧档可能缺失或多余，缺则补，多则保留首条不删）
      if (!n.bodies.some(b => b.kind === "derelict")) {
        const rr = hashPrng(n.id + "_dr");
        const reg2 = (map.regions || []).find(r => r.id === n.region) || {};
        const band2 = SECLEVEL_TABLE[reg2.secLevel] ? SECLEVEL_TABLE[reg2.secLevel].band : 1;
        n.bodies.push(makeDerelict(n, rr, band2));
        placeDerelict(n, n.bodies);   // 新补的残骸场同样要做角度避让
      } else if (n.bodies.some(b => b.kind === "derelict" && b.orbit > 180)) {
        // 旧档迁移（幂等，不升 STATE_VERSION）：早期残骸场轨道是 200+rand()*18，
        // 压在画布边缘外，圆心出界看不见也点不到。orbit>180 是「旧值」的唯一特征。
        placeDerelict(n, n.bodies);
      }
      // 月岩区（2026-11-06）：每星系恰好 1 块，旧档缺则补（幂等，不升 STATE_VERSION）。
      // 新档在 makeBodies 里就带，这里只服务已有存档。
      if (!n.bodies.some(b => b.kind === "moon")) {
        const reg3 = (map.regions || []).find(r => r.id === n.region) || {};
        const band3 = SECLEVEL_TABLE[reg3.secLevel] ? SECLEVEL_TABLE[reg3.secLevel].band : 1;
        n.bodies.push(makeMoonBody(n, band3));
        placeMoon(n, n.bodies);   // 残骸场角度不动，月岩区自己避让
      }
      // 行星（2026-12-15）：① 低安/0.0 旧档行星（无 ptPool 标记）按同一 hashPrng 重掷进全 6 种池；
      //   已部署采集装置的 body（opts.protect，由 store.js 传 state.sites 的键）保留原 planetType，免得在运产物被换；
      //   ② 缺 abundance 的旧档行星按 nodeBand 补丰度。打标记后幂等，不升 STATE_VERSION。
      const regP = (map.regions || []).find(r => r.id === n.region) || {};
      for (const b of n.bodies) {
        if (!b || b.kind !== "planet") continue;
        if ((regP.stage || 1) > TRIAL_STAGE_MAX && b.ptPool !== 2) {
          const prot = opts && opts.protect;
          const hasSite = prot && (typeof prot.has === "function" ? prot.has(b.id) : Array.prototype.indexOf.call(prot, b.id) >= 0);
          if (!hasSite) {
            const pr = hashPrng(b.id + "_pt");
            b.planetType = ALL_PLANET_TYPES[Math.floor(pr() * ALL_PLANET_TYPES.length)];
          }
          b.ptPool = 2;
        }
        if (!(Number(b.abundance) > 0)) b.abundance = planetAbundance(nodeBand2, b.id);
      }
    }
    return map;
  }

  // 简单 k-means（域内星座聚类；farthest-point 初始化 + 8 轮）
  function kmeans(pts, k, rand) {
    const n = pts.length;
    if (n <= k) return { assign: pts.map((_, i) => i), centers: pts.map(p => ({ x: p.x, y: p.y })) };
    const seeds = [pts[Math.floor(rand() * n)]];
    while (seeds.length < k) {
      let best = pts[0], bestD = -1;
      for (const p of pts) {
        let d = Infinity;
        for (const s of seeds) { const dd = (p.x - s.x) * (p.x - s.x) + (p.y - s.y) * (p.y - s.y); if (dd < d) d = dd; }
        if (d > bestD) { bestD = d; best = p; }
      }
      seeds.push(best);
    }
    let assign = new Array(n).fill(0);
    for (let iter = 0; iter < 10; iter++) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        let bi = 0, bd = Infinity;
        for (let j = 0; j < k; j++) { const d = (pts[i].x - seeds[j].x) ** 2 + (pts[i].y - seeds[j].y) ** 2; if (d < bd) { bd = d; bi = j; } }
        if (assign[i] !== bi) { assign[i] = bi; changed = true; }
      }
      for (let j = 0; j < k; j++) {
        let sx = 0, sy = 0, c = 0;
        for (let i = 0; i < n; i++) if (assign[i] === j) { sx += pts[i].x; sy += pts[i].y; c++; }
        if (c) { seeds[j] = { x: sx / c, y: sy / c }; }
      }
      if (!changed) break;
    }
    // 组装分组：丢弃空簇 + 合并过小簇(<3 成员)到最近簇
    //（高斯离群点会让 k-means 切出大小为 1 的簇，导致「单点星座」与质心几乎重合）
    const groups = [];
    for (let j = 0; j < k; j++) groups.push({ x: seeds[j].x, y: seeds[j].y, ids: [] });
    for (let i = 0; i < n; i++) {
      let bi = 0, bd = Infinity;
      for (let j = 0; j < groups.length; j++) { const d = (pts[i].x - groups[j].x) ** 2 + (pts[i].y - groups[j].y) ** 2; if (d < bd) { bd = d; bi = j; } }
      groups[bi].ids.push(i);
    }
    // 合并过小簇（<3 成员）——注意下限放到 1，否则只剩两组时会残留 1 人星座
    for (let guard = 0; guard < 80; guard++) {
      let small = -1;
      for (let i = 0; i < groups.length; i++) if (groups[i].ids.length < 3) { small = i; break; }
      if (small < 0 || groups.length <= 1) break;
      let bj = -1, bd = Infinity;
      for (let j = 0; j < groups.length; j++) {
        if (j === small) continue;
        const d = (groups[small].x - groups[j].x) ** 2 + (groups[small].y - groups[j].y) ** 2;
        if (d < bd) { bd = d; bj = j; }
      }
      groups[bj].ids = groups[bj].ids.concat(groups[small].ids);
      groups.splice(small, 1);
    }
    // 拆分巨簇（>9 成员）——沿最大投影轴二分 + 4 轮 Lloyd 细化，避免单个星座塞十几颗星
    for (let guard = 0; guard < 30; guard++) {
      let big = -1;
      for (let i = 0; i < groups.length; i++) if (groups[i].ids.length > 9) { big = i; break; }
      if (big < 0 || groups.length >= 8) break;
      const ids = groups[big].ids;
      let mx = 0, my = 0;
      for (const i of ids) { mx += pts[i].x; my += pts[i].y; }
      mx /= ids.length; my /= ids.length;
      let sxx = 0, syy = 0, sxy = 0;
      for (const i of ids) { const dx = pts[i].x - mx, dy = pts[i].y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
      const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(theta), uy = Math.sin(theta);
      const arr = ids.map(i => ({ i: i, p: (pts[i].x - mx) * ux + (pts[i].y - my) * uy })).sort((a, b) => a.p - b.p);
      const h = Math.ceil(arr.length / 2);
      let A = arr.slice(0, h).map(o => o.i), B = arr.slice(h).map(o => o.i);
      for (let it = 0; it < 4; it++) {
        let ax = 0, ay = 0, bx = 0, by = 0;
        for (const i of A) { ax += pts[i].x; ay += pts[i].y; }
        for (const i of B) { bx += pts[i].x; by += pts[i].y; }
        ax /= A.length || 1; ay /= A.length || 1; bx /= B.length || 1; by /= B.length || 1;
        const nA = [], nB = [];
        for (const i of ids) {
          const da = (pts[i].x - ax) ** 2 + (pts[i].y - ay) ** 2, db = (pts[i].x - bx) ** 2 + (pts[i].y - by) ** 2;
          (da <= db ? nA : nB).push(i);
        }
        if (!nA.length || !nB.length) break;
        A = nA; B = nB;
      }
      groups.splice(big, 1, { x: 0, y: 0, ids: A }, { x: 0, y: 0, ids: B });
    }
    const assign2 = new Array(n).fill(0);
    groups.forEach((g, gi) => {
      let cx = 0, cy = 0;
      for (const i of g.ids) { cx += pts[i].x; cy += pts[i].y; }
      g.x = cx / g.ids.length; g.y = cy / g.ids.length;
      for (const i of g.ids) assign2[i] = gi;
    });
    return { assign: assign2, centers: groups.map(g => ({ x: g.x, y: g.y })) };
  }

  function generateStarMap(rng, opts) {
    opts = opts || {};
    const names = NODE_NAMES;
    // 区域互连规则（可选）：(nodeIdA, nodeIdB, regions) => bool。缺省 null = 全允许。
    // 传规则可禁跨档直连（让 00 域只能从低安进，EVE 语义）。
    const adjacencyRule = opts.adjacency || null;
    const count = Math.min(opts.count || names.length, names.length);

    // 固定种子 PRNG（mulberry32）——保证每次新存档都是「同一张固定星图」
    let _s = (2071900 ^ 0x9e3779b1) >>> 0;
    function rand() {
      _s = (_s + 0x6D2B79F5) | 0;
      let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    // ---- 1) 区域：径向分层（ring 0=00 贴遗迹 → ring 3=高安 最外）----
    // 种子落在各层中线的角度位置上；cx/cy 即「域心」，供星座桥 / 起点 hub / UI 标签使用。
    const regions = REGION_DEFS.map((rd, i) => {
      const t = rd.deg * Math.PI / 180;
      const b = layBandR(t);
      const rMid = (b[rd.ring] + b[rd.ring + 1]) / 2;
      return {
        id: "region_" + i,
        name: rd.name,
        color: rd.color,
        rich: rd.rich,
        stage: rd.stage,            // 进度档（1 初期 / 2 中期 / 3 后期）
        secLevel: rd.secLevel,      // EVE 式安全等级分档（见 SECLEVEL_TABLE）
        pirate: rd.pirate,          // 主导海盗势力 id
        trialOpen: rd.stage <= TRIAL_STAGE_MAX,  // MVP 试玩门禁：仅 stage1 开放
        ring: rd.ring,              // 0=00（贴遗迹）… 3=高安（最外圈）
        cx: Math.round(Math.cos(t) * rMid),
        cy: Math.round(Math.sin(t) * rMid * LAY_YS),
        radius: Math.round((b[rd.ring + 1] - b[rd.ring]) * 0.8),
        _cons: 0,                   // 显式星座数（0 = 按节点数自动）
        _size: rd.size,
      };
    });

    // ---- 2) 格点归属：层带 ∩ 角度窗口 → 同层最近种子（带坐标扰动）----
    //   遗迹核心（r < 第一条边界）一格都不生成 ⇒ 中心是真空洞，留给后续「先驱遗迹」玩法。
    //   段窗口之外同样是空洞 ⇒ 外圈高安天然断成三段孤岛带，而不是一整圈靶环。
    const seedXY = regions.map(r => ({ x: r.cx, y: r.cy }));
    const cells = [];
    for (let gx = -LAY_LIM; gx <= LAY_LIM; gx += LAY_STEP) {
      for (let gy = -Math.round(LAY_LIM * LAY_YS); gy <= Math.round(LAY_LIM * LAY_YS); gy += LAY_STEP) {
        const t = Math.atan2(gy / LAY_YS, gx), r = Math.hypot(gx, gy / LAY_YS);
        const b = layBandR(t);
        if (r < b[0]) continue;                             // 遗迹核心：全空
        let ring = -1;
        for (let k = 0; k < 4; k++) if (r <= b[k + 1]) { ring = k; break; }
        if (ring < 0) continue;                             // 外缘之外
        if (!laySegOK(ring, t * 180 / Math.PI)) continue;   // 段间缺口 = 深空
        const w = layWarp(gx, gy);
        let bi = -1, bd = Infinity;
        for (const di of LAY_BY_RING[ring]) {
          const dx = seedXY[di].x - w.x, dy = seedXY[di].y - w.y;
          const dd = dx * dx + dy * dy;
          if (dd < bd) { bd = dd; bi = di; }
        }
        cells.push({ x: gx, y: gy, slot: bi });
      }
    }
    // 相邻域统计：两域共享的格点边数（供区域间星门判断「几何上是否贴在一起」）
    const gidx = new Map();
    cells.forEach((c, i) => gidx.set((c.x / LAY_STEP) + "," + (c.y / LAY_STEP), i));
    const layAdj = {};
    for (const c of cells) {
      for (let d = 0; d < 2; d++) {
        const nx = c.x + (d ? 0 : LAY_STEP), ny = c.y + (d ? LAY_STEP : 0);
        const n = gidx.get((nx / LAY_STEP) + "," + (ny / LAY_STEP));
        if (n == null) continue;
        const o2 = cells[n].slot;
        if (o2 === c.slot) continue;
        const k = c.slot < o2 ? c.slot + "|" + o2 : o2 + "|" + c.slot;
        layAdj[k] = (layAdj[k] || 0) + 1;
      }
    }
    const poolBySlot = regions.map(() => []);
    for (const c of cells) if (c.slot >= 0) poolBySlot[c.slot].push(c);

    // ---- 2b) 系统落点：从所属域的格点池里抽，带最小间距（Poisson-disk 式均匀铺满）----
    const nodes = [];
    let sysIdx = 0;
    regions.forEach((reg, ri) => {
      const pool = poolBySlot[ri];
      const gap = LAY_GAP[reg.ring];
      const picked = [];
      const want = Math.min(reg._size, count - sysIdx);
      for (let g = 0; g < 240000 && picked.length < want && pool.length; g++) {
        const p = pool[Math.floor(rand() * pool.length)];
        const x = p.x + (rand() - 0.5) * LAY_STEP * 1.4;
        const y = p.y + (rand() - 0.5) * LAY_STEP * 1.4;
        if (picked.some(q => (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < gap * gap)) continue;
        picked.push({ x: x, y: y });
      }
      // 兜底：域面积偏小时逐步放松最小间距（先保点数，形态次要）
      for (let g = 0; picked.length < want && pool.length && g < 400000; g++) {
        const p = pool[Math.floor(rand() * pool.length)];
        const f = Math.max(0.34, 1 - g / 400000 * 0.85);
        const x = p.x + (rand() - 0.5) * LAY_STEP, y = p.y + (rand() - 0.5) * LAY_STEP;
        if (picked.some(q => (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < (gap * f) * (gap * f))) continue;
        picked.push({ x: x, y: y });
      }
      // 富裕度完全由安等决定（EVE 式：高安贫、0.0 富），不再有独立 T 评级
      const richness = richnessOf(reg.secLevel);
      const baseBand = SECLEVEL_TABLE[reg.secLevel].band;
      for (let pi = 0; pi < picked.length; pi++) {
        const p = picked[pi];
        // 节点 band：域内序号每 4 个取 1 个高档（pi%4===3），与 raids.js:79 同规则 → band5 在这 12 个节点生效。
        const nodeBand = Math.min(5, baseBand + (pi % 4 === 3 ? 1 : 0));
        // 全矿种 abundance：按节点 band × 资源组直接给区间（2026-12-12 丰度重定）
        const abundance = {};
        for (const ore of ALL_ORES) abundance[ore] = oreAbundance(ore, rand, nodeBand);
        const nd = {
          id: "node_" + sysIdx,
          name: names[sysIdx],
          richness: richness,
          abundance: abundance,
          x: Math.round(p.x),
          y: Math.round(p.y),
          region: reg.id,
          constellation: null,
          discovered: false,
          faction: null,
          trialOpen: reg.stage <= TRIAL_STAGE_MAX,  // MVP 试玩门禁：仅 stage1 开放
        };
        nd.bodies = makeBodies(nd, rand, reg.stage, baseBand, nodeBand);   // 星系内部天体（确定性；band=安等分档→遗址 I–V，nodeBand→丰度）
        nodes.push(nd);
        sysIdx++;
      }
    });

    // ---- 3) 星座：域内 k-means 聚类（每域 3~5 座），建二级层级 ----
    const constellations = [];
    let constNameIdx = 0;
    regions.forEach((reg) => {
      const idxs = [];
      nodes.forEach((n, i) => { if (n.region === reg.id) idxs.push(i); });
      if (!idxs.length) return;
      const pts = idxs.map(i => ({ x: nodes[i].x, y: nodes[i].y }));
      const k = reg._cons > 0 ? reg._cons : Math.max(3, Math.min(6, Math.round(idxs.length / 6)));
      const r = kmeans(pts, k, rand);
      const local = [];
      for (let c = 0; c < r.centers.length; c++) {
        const cname = CONST_NAMES[constNameIdx % CONST_NAMES.length] + "座";
        constNameIdx++;
        const con = { id: "c_" + reg.id + "_" + c, name: cname, regionId: reg.id, cx: Math.round(r.centers[c].x), cy: Math.round(r.centers[c].y) };
        constellations.push(con);
        local.push(con);
      }
      idxs.forEach((i, j) => { nodes[i].constellation = local[r.assign[j]].id; });
    });

    // ---- 3b) 【已移除】星座收紧 ----
    // 旧版把每个星座成员往其质心拉 42% 造「EVE 团簇质感」。径向分层布局下这一步有害：
    // 节点已由「域格点池 + 最小间距」均匀铺满层带，再拉向星座质心会把层带塌成若干个点簇，
    // 域边界与层厚一起被破坏（2026-11-28 布局改版实测）。层带形态优先，收紧取消。

    // ---- 3c) 松弛：把距离过近的节点对推开（防收紧后圆点重叠糊成一坨）----
    for (let it = 0; it < 8; it++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[j].x - nodes[i].x, dy = nodes[j].y - nodes[i].y;
          const d = Math.hypot(dx, dy) || 0.001;
          if (d < 14) {
            const push = (14 - d) / 2 / d;
            nodes[i].x -= dx * push; nodes[i].y -= dy * push;
            nodes[j].x += dx * push; nodes[j].y += dy * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    for (const n of nodes) { n.x = Math.round(n.x); n.y = Math.round(n.y); }
    // 松弛后回填星座质心
    constellations.forEach((con) => {
      const ids = [];
      nodes.forEach((n, i) => { if (n.constellation === con.id) ids.push(i); });
      if (!ids.length) return;
      let cx = 0, cy = 0;
      for (const i of ids) { cx += nodes[i].x; cy += nodes[i].y; }
      con.cx = Math.round(cx / ids.length); con.cy = Math.round(cy / ids.length);
    });

    // ---- 4) 连边（三层：星座内密网 / 星座间桥 / 区域间长途星门）----
    const idxOf = {}; nodes.forEach((n, i) => (idxOf[n.id] = i));
    const edges = [];
    const used = new Set();
    const deg = new Array(nodes.length).fill(0);
    function dist(a, b) { return Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y); }
    function connected(a, b) { const key = a < b ? a + "|" + b : b + "|" + a; return used.has(key); }
    function addEdge(a, b, kind) {
      if (a === b) return;
      const ka = nodes[a].id, kb = nodes[b].id;
      const key = a < b ? a + "|" + b : b + "|" + a;
      if (used.has(key)) return;
      used.add(key);
      const d = dist(a, b);
      // 软进度：目的地区 stage 越高，单跳燃料越贵（后期星域自然劝退，不硬锁）
      const rsa = regions.find(r => r.id === nodes[a].region), rsb = regions.find(r => r.id === nodes[b].region);
      const extra = (Math.max((rsa && rsa.stage) || 1, (rsb && rsb.stage) || 1) - 1) * 3;
      const fc = Math.max(2, Math.round(d / 82)) + extra;
      edges.push({ from: ka, to: kb, fuelCost: fc, kind: kind || "intra" });
      deg[a]++; deg[b]++;
    }
    function mstOver(ids, kind) {
      const inT = new Set([ids[0]]);
      while (inT.size < ids.length) {
        let ba = -1, bj = -1, bd = Infinity;
        for (const a of inT) for (const b of ids) {
          if (inT.has(b)) continue;
          const d = dist(a, b);
          if (d < bd) { bd = d; ba = a; bj = b; }
        }
        addEdge(ba, bj, kind); inT.add(bj);
      }
    }
    function nearestExtra(ids, maxDeg, kind) {
      for (const a of ids) {
        if (deg[a] >= maxDeg) continue;
        let bj = -1, bd = Infinity;
        for (const b of ids) { if (b === a || connected(a, b)) continue; const d = dist(a, b); if (d < bd) { bd = d; bj = b; } }
        if (bj >= 0) addEdge(a, bj, kind);
      }
    }
    function closestIdx(ids, px, py) {
      let bi = ids[0], bd = Infinity;
      for (const i of ids) { const d = Math.hypot(nodes[i].x - px, nodes[i].y - py); if (d < bd) { bd = d; bi = i; } }
      return bi;
    }
    const allIdx = nodes.map((n, i) => i);

    // 星座内：密网
    constellations.forEach(c => {
      const ids = allIdx.filter(i => nodes[i].constellation === c.id);
      if (ids.length < 2) return;
      mstOver(ids, "intra");
      nearestExtra(ids, 3, "intra");
    });
    // 星座间桥（同域内）：星座枢纽(离域心最近) 连 MST + 1 近邻
    regions.forEach(reg => {
      const hubs = constellations.filter(c => c.regionId === reg.id).map(c => closestIdx(allIdx.filter(i => nodes[i].constellation === c.id), reg.cx, reg.cy));
      if (hubs.length >= 2) { mstOver(hubs, "bridge"); nearestExtra(hubs, 2, "bridge"); }
    });
    // 区域间长途星门：**几何相邻的域**之间各连一条，端点取「边界上最近的一对节点」。
    //   · 相邻由格点共边数判定（layAdj ≥ LAY_ADJ_MIN），不是拿域心距离拍脑袋；
    //   · 端点不用 hub：hub 落在弧带中段，相邻两域的 hub 可能隔着上千像素，
    //     星门会变成一条贯穿全图的斜长线（2026-11-28 布局改版实测的观感问题）。
    //   · adjacency 规则缺省 null = 全允许；传规则可禁跨档直连（让 00 只能从低安进，EVE 语义）。
    const regHubs = regions.map(reg => {
      const ids = allIdx.filter(i => nodes[i].region === reg.id);
      return ids.length ? closestIdx(ids, reg.cx, reg.cy) : -1;
    });
    const regIdxOf = {};
    regions.forEach((r, i) => { regIdxOf[r.id] = i; });
    const allowLink = (ia, ib) => !adjacencyRule || adjacencyRule(nodes[regHubs[ia]].region, nodes[regHubs[ib]].region, regions);
    function chokePair(ia, ib) {
      const A = allIdx.filter(i => nodes[i].region === regions[ia].id);
      const B = allIdx.filter(i => nodes[i].region === regions[ib].id);
      if (!A.length || !B.length) return false;
      let ba = -1, bb = -1, bd = Infinity;
      for (const a of A) for (const b of B) {
        if (connected(a, b)) continue;
        const d = dist(a, b);
        if (d < bd) { bd = d; ba = a; bb = b; }
      }
      if (ba < 0) return false;
      addEdge(ba, bb, "choke");
      return true;
    }
    (function linkRegions() {
      // 1) 几何相邻 → 各连一条关口感
      for (const k in layAdj) {
        if (layAdj[k] < LAY_ADJ_MIN) continue;
        const parts = k.split("|");
        const ia = Number(parts[0]), ib = Number(parts[1]);
        if (ia === ib || ia < 0 || ib < 0) continue;
        if (regHubs[ia] < 0 || regHubs[ib] < 0) continue;
        if (!allowLink(ia, ib)) continue;
        chokePair(ia, ib);
      }
      // 2) 兜底连通：几何阈值把某域滤成孤岛时，按域心距离补最近的一对，直到全图连通
      const parent = regions.map((_, i) => i);
      const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      const uni = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
      for (const e of edges) {
        if (e.kind !== "choke") continue;
        uni(regIdxOf[nodes[idxOf[e.from]].region], regIdxOf[nodes[idxOf[e.to]].region]);
      }
      for (let guard = 0; guard < 24; guard++) {
        let bi = -1, bj = -1, bd = Infinity;
        for (let i = 0; i < regions.length; i++) for (let j = i + 1; j < regions.length; j++) {
          if (find(i) === find(j)) continue;
          const dd = (regions[i].cx - regions[j].cx) ** 2 + (regions[i].cy - regions[j].cy) ** 2;
          if (dd < bd) { bd = dd; bi = i; bj = j; }
        }
        if (bi < 0) break;
        chokePair(bi, bj);
        uni(bi, bj);
      }
    })();

    // ---- 5) 起点 = 起始区域(region_0)枢纽；揭示起点 + 直接邻居 ----
    const startIdx = regHubs[0] >= 0 ? regHubs[0] : (allIdx.filter(i => nodes[i].trialOpen)[0] || 0);
    const startId = nodes[startIdx].id;
    nodes[startIdx].discovered = true;
    for (const e of edges) {
      if (e.from === startId) nodes[idxOf[e.to]].discovered = true;
      else if (e.to === startId) nodes[idxOf[e.from]].discovered = true;
    }

    // ---- 6) 实际 extent 回填（更紧的 viewBox）+ 平移到 0 原点 ----
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    const minX = Math.min.apply(null, xs) - 60, minY = Math.min.apply(null, ys) - 60;
    const maxX = Math.max.apply(null, xs) + 60, maxY = Math.max.apply(null, ys) + 60;
    for (const n of nodes) { n.x = Math.round(n.x - minX); n.y = Math.round(n.y - minY); }
    for (const r of regions) { r.cx = Math.round(r.cx - minX); r.cy = Math.round(r.cy - minY); }
    for (const c of constellations) { c.cx = Math.round(c.cx - minX); c.cy = Math.round(c.cy - minY); }

    return {
      nodes: nodes,
      edges: edges,
      regions: regions,
      constellations: constellations,
      startId: startId,
      discovered: nodes.filter(n => n.discovered).map(n => n.id),
      width: Math.round(maxX - minX),
      height: Math.round(maxY - minY),
    };
  }

  // 邻接表（移动可达判定 / UI 高亮）
  function adjacency(map) {
    const adj = {};
    for (const n of map.nodes) adj[n.id] = [];
    for (const e of map.edges) {
      adj[e.from].push({ to: e.to, fuelCost: e.fuelCost, kind: e.kind });
      adj[e.to].push({ to: e.from, fuelCost: e.fuelCost, kind: e.kind });
    }
    return adj;
  }

  function nodeById(map, id) { return map.nodes.find(n => n.id === id) || null; }

  // 母舰 → 作业节点的最短跳数（无向 BFS，O(V+E)，确定性；物流效率周三复用）。
  // 返回整数跳数；不可达 / 节点缺失返回 -1。试玩门禁（trialOpen=false）不影响图连通性——
  // 仍按完整星图算跳数，UI 用 trialOpen 做可达灰显即可（保持物流公式「距离」语义稳定）。
  function shortestHops(map, fromId, toId) {
    if (!fromId || !toId || fromId === toId) return fromId === toId ? 0 : -1;
    const adj = adjacency(map);
    if (!adj[fromId] || !adj[toId]) return -1;
    const seen = Object.create(null);
    seen[fromId] = true;
    let frontier = [fromId];
    let hops = 0;
    while (frontier.length) {
      const next = [];
      for (const u of frontier) {
        for (const e of adj[u]) {
          if (seen[e.to]) continue;
          if (e.to === toId) return hops + 1;
          seen[e.to] = true;
          next.push(e.to);
        }
      }
      frontier = next;
      hops++;
    }
    return -1;
  }

  // 星系海盗据点参数（复用 EVE-IDLE combat 区 secLevel 分级 + 死亡空间 enemyPool 思路）：
  //   - 安全等级越低（band 越大）→ 赏金/声望倍率越高（iskMult/repMult），敌舰也换更高档的 1 代原值。
  //   - 敌舰强度/推荐等级不在这里算：UI 一律从 pirates.fleetFor(band, faction) 现取。
  // O(1)，不依赖 now/调用频率（确定性）。
  function pirateRaid(map, nodeId) {
    const node = nodeById(map, nodeId);
    if (!node) return null;
    const region = (map.regions || []).find(r => r.id === node.region) || {};
    const p = SECLEVEL_TABLE[region.secLevel] || SECLEVEL_TABLE["1.0-0.8"];
    return {
      faction: region.pirate || "sansha",
      secLevel: region.secLevel,
      secName: p.name,
      band: p.band,
      iskMult: p.iskMult,
      repMult: p.repMult,
    };
  }

  return { generateStarMap, adjacency, nodeById, shortestHops, ensureBodies, makeBodies, makeDerelict, placeDerelict, DR_ORBIT, pirateRaid, ORE_BY_TIER, REGION_DEFS, SECLEVEL_TABLE,
    makeMoonBody, placeMoon, MOON_ORES, MOON_SEC_ABUND, MOON_ORE_MULT, moonAbundance,
    PLANET_RANGE, ALL_PLANET_TYPES, planetAbundance,
    BAND_YIELD, MOON_BASE, BAND_SEC_LABEL, bandSecLabel };
});
