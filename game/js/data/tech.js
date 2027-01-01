// ================================================================
// 深空星疆 —— Data.Tech：科技树数据（T1 扩展版：战斗编制 + 6 个新乘区）
// ----------------------------------------------------------------
// 1 代有完整研究系统（js/data/research.js：45 节点 / 6 大类 / era 0~4 / 前置树，
// 主树时间预算 ≈ 92.77 天）。本作按同一 schema 逐步扩，不改引擎。
//
// 本次扩展（方案 A）：在原有「战斗编制」支线之外，新增 6 个乘区节点，
// 分别接进 命中 / 剿匪赏金 / 冶炼产出 / 制造耗时 / 跳数惩罚 / 燃料 六条引擎热路径。
// 分类列仍为 战斗 / 工业 / 后勤 三列（UI 按 cat 分列，不改布局）。
//
// 节点字段：
//   id       稳定键（不含中文，存档直接存它）
//   name     显示名
//   cat      节点分类（combat / industry / exploration / logistics …），默认映射到功能线
//   maxLevel 最高等级（1 = 单级节点，边「单级」徽章；>1 在方块内画等级 pip）
//   requires 前置 [{id, level}]，空数组 = 无前置
//   treeLayer / treeRow 可选：显式指定展示层级与层内行位；treeLayer 同时决定研究时长倍率
//   cost     星币花费（1 代研究不花星币只花时间；本作无科研工时货币，故用星币做门槛）
//   rank     领域乘子（1 代 RANK_MULT）；**不写在节点里**，由 TIME_MODEL 按 cat/特例推导
//   sec      第 1 级时长（秒），加载时由 1 代公式算出，数据里不再手写
//   secByLevel 各级时长（秒，数组下标 = 等级-1），同由公式生成
//   bonus    { squadCap: n } = **每级**给同一据点增加的派遣上限（容量 = BASE + Σ bonus×当前级）
//   effects  每级效果文案（数组下标 = 等级-1），详情面板逐行列出、已获得/下一级上色
//   desc     说明
//
// ⚠️ 数值（cost）全部是**提议值**，待试玩标定，不是最终数值。
// ✅ 基础时长沿用 1 代公式（UNIT × [1,3,9,27,81] × rank），再按层级乘以层数：第 N 层 ×N。
// ⚠️ xp 例外：2026-11-08 已按「研究时长分档」定稿（1 代科技树无「完成给技能经验」链路，
//    无真值可搬，故由本作定稿）：1,800s→40 / 2,700s→50 / 3,600s→60 / 7,200s→120。
//    bounty_1 继续沿用 60 / 级的既有经验值；各节点 XP 仍按节点定义，不随本次等级上限调整。
//    ⚠️ 2026-12-04 时长改由 1 代公式生成后，**这条分档依据已失效**（例如 combat_aim L1
//    从 1,800s 变 2,417s、L3 变 21,756s，xp 仍是每级 40）。xp 是逐节点写死的值，未随本次
//    改动调整 —— 要不要按新时长重排 xp 档，属独立标定项，等拍板。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Tech = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Tech = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 编制基础容量：未研究任何科技时，一个据点只能派 1 人
  const BASE_SQUAD_CAP = 1;

  // ----------------------------------------------------------------
  // 功能线（2026-12-04 用户拍板）：科技页改成「标签页」，一条线一个 tab，
  // 不再把两棵树纵向堆在同一张画布上。
  //   ① 1 代研究页本来就是两档（普通研究 / 循环研究 ∞，shell-render.js:4263），
  //     本作把「普通研究」按玩法域再拆细，是同一思路的延伸，不是新发明。
  //   ② 每个 tab 内部**按前置深度分层**（tier 0 在左），与 1 代「按时代 era 分列」同构：
  //     1 代 INV_COLS 就是 era0→era4 从左到右，前置天然从左流向右侧。
  //   ③ 不定义子分支列，避免「采集/制造」两套列语义互相打架；分层数由数据自动推导。
  //   ④ 跨线前置（例如作战理论 ← 系统工程）不在本线画连线，详情面板照旧逐条列出。
  // ----------------------------------------------------------------
  const LINES = [
    { key: "foundation", label: "基础", code: "FOUNDATION", color: "#23323a", desc: "跨线底层理论：采集 / 制造 / 武器 / 考古的公共前置" },
    { key: "combat",     label: "战斗", code: "COMBAT", color: "#4a2430", desc: "攻击 · 防御 · 小队编制；收益与掉落为独立支线" },
    { key: "gather",     label: "采集", code: "GATHER",     color: "#1f4436", desc: "矿石与气云 · 月岩 · 行星采集与续费 · 舰队协同" },
    { key: "industry",   label: "制造", code: "INDUSTRY",   color: "#4a3a22", desc: "冶炼 / 制造 / 拆解 / 造船与强化自动化" },
    { key: "explore",    label: "考古", code: "ARCHAEOLOGY",color: "#2c3a4a", desc: "遗迹解析 · 稀有发现 · 焦点收益 · 探针 · 反冲 · 自动协议" },
    { key: "diplomacy",  label: "外交", code: "DIPLOMACY",  color: "#3d2b46", desc: "势力经营 · 航线与燃料 · 工程统筹 · 委托容量" },
    { key: "titan",      label: "泰坦", code: "TITAN",      color: "#51412b", desc: "首艘泰坦装配后解锁：槽位扩展、推进供能、维修与泰坦制造工艺" },
    { key: "invention",  label: "发明", code: "INVENTION",  color: "#2a1f38", desc: "改装件强化 / 蓝图效率 / 芯片解码" },
  ];

  // 节点 → 功能线。默认按 cat 映射，个别节点显式改写（不改节点本体，集中一处便于审）。
  //   · arch 系列归考古；自动控制 autocon 保留在基础线
  //   · planfin / planind / planauto 归采集；造船与强化自动化归制造；野外维修归战斗防御
  //   · 所有泰坦专项研究归泰坦线；制造线只保留首舰所需的泰坦生产许可。
  const LINE_BY_CAT = { foundation: "foundation", combat: "combat", industry: "industry",
                        exploration: "explore", logistics: "diplomacy", titan: "titan", invention: "invention",
                        diplomacy: "diplomacy" };
  const LINE_OVERRIDE = {
    arch: "explore", deeparch: "explore", signal: "explore", backlash: "explore",
    probe: "explore", dataarch: "explore", arch_rare_signal: "explore",
    arch_salvage_spec: "explore", arch_research_spec: "explore", arch_cache_spec: "explore",
    arch_exchange_value: "explore", autoconv: "explore",
    planfin: "gather", planind: "gather", planet_scan: "gather", planauto: "gather",
    mining_all: "gather", gas_theory: "gather", mining_survey: "gather", gas_survey: "gather", moon_deep: "gather", asteroid_core: "gather",
    planet_survey: "gather", mining_fleet: "gather", ind_command_battleship: "gather", ind_command_flagship: "gather",
    ind_mining_cruiser: "gather", ind_mining_battleship: "gather", ind_mining_flagship: "gather",
    ind_gas_cruiser: "gather", ind_gas_battleship: "gather", ind_gas_flagship: "gather",
    smelt_1: "industry", manu_1: "industry",
    boostereng: "industry", shipcomp: "industry", shipasm: "industry", reclaim: "industry",
    fuel_materials: "industry", ammo_materials: "industry", component_materials: "industry", probe_materials: "industry",
    booster_materials: "industry", booster_double: "industry",
    fuel_double: "industry", ammo_double: "industry", probe_double: "industry",
    queue_smelt_1: "industry", queue_smelt_2: "industry",
    queue_equip_1: "industry", queue_equip_2: "industry",
    queue_shipyard_1: "industry", queue_shipyard_2: "industry",
    queue_reaction_1: "industry", queue_reaction_2: "industry",
    titan_license: "industry",
    intship: "industry", autoenh: "industry", autorepair: "combat",
    hop_1: "diplomacy", fuel_1: "diplomacy", englog: "diplomacy",
    questslot_1: "diplomacy", questslot_2: "diplomacy",
  };
  // 战斗只有一个顶层分类，内部按三棵子树浏览。收益/掉落节点留在攻击树，
  // 作为独立支线从作战理论与战利品协议展开，不另增第四棵树。
  // 数值以百分点计，带宽以 Mbit/s 计。
  const droneResearch = [
    ["control","无人机控制理论","无人机伤害",2,2,0,"combat_theory",1],
    ["repair","远程维修技术","无人机维修量",3,3,0,"control",2],
    ["ew","电子战算法","干扰和标记强度",2,3,1,"control",2],
    ["energy","无人机能源学","无人机节油率",2,3,2,"control",2],
    ["swarm","蜂群协同技术","混编伤害和维修量",2,4,0,"repair",3],
    ["link","通信链路优化","无人机母舰控制带宽",5,4,2,"energy",3],
    ["auto","自主作战智能","攻击和维修额外行动概率",1,5,1,"swarm",3],
  ].map(([key,name,label,value,treeLayer,treeRow,parent,level])=>{
    const requires=[{id:parent==="combat_theory"?parent:"drone_"+parent,level}];
    if(key==="auto") requires.push({id:"drone_ew",level:3},{id:"drone_link",level:3});
    const unit=key==="link"?" Mbit/s":"%";
    const notes={swarm:"同舰部署至少两种型号时生效。",link:"带宽决定能同时部署多少架无人机。轻、中、重型每架占 5、10、25 Mbit/s。满级可多带 5 架轻型或 1 架重型，仍受舰级和型号数限制，不占装备加成上限。",
      energy:"与装备及集群节油合计最高 50%。",auto:"与过载合计最高 60%，额外行动照常耗油。"};
    return {id:"drone_"+key,name,cat:"combat",maxLevel:5,treeLayer,treeRow,requires,
      cost:{credits:6000*treeLayer},xp:15*treeLayer,bonus:{["drone_"+key]:value},
      desc:label+"每级 +"+value+unit+"。"+(notes[key]||""),
      effects:Array.from({length:5},(_,i)=>label+" +"+value*(i+1)+unit)};
  });
  const COMBAT_TREES = [
    { key: "attack", label: "攻击", color: "#8a4654", desc: "火控 · 命中 · 武器专精 · 弹药配给 · 收益支线" },
    { key: "defense", label: "防御", color: "#477080", desc: "舰体容量 · 护盾装甲结构 · 战场维修 · 补给效率" },
    { key: "drone", label: "无人机工程", color: "#396e85", desc: "操控 · 维修 · 电子战 · 集群协同" },
    { key: "squad", label: "小队编制", color: "#4d8067", desc: "扩编 · 索敌 · 阵型" },
  ];
  const COMBAT_TREE_BY_ID = {
    ...Object.fromEntries(droneResearch.map(n=>[n.id,"drone"])),
    combat_theory: ["attack", "defense", "squad", "drone"], firectrl: "attack", combat_aim: "attack",
    laser_spec: "attack", missile_spec: "attack", proj_spec: "attack",
    ammo_supply_laser: "attack", ammo_supply_missile: "attack", ammo_supply_cannon: "attack",
    advanced_ammo_supply_laser: "attack", advanced_ammo_supply_missile: "attack", advanced_ammo_supply_cannon: "attack",
    advanced_laser_spec: "attack", advanced_missile_spec: "attack", advanced_proj_spec: "attack",
    tactical: ["attack", "defense"], bounty_1: "attack",
    combat_tactic_recovery: "attack", combat_cargo_survey: "attack", combat_component_recovery: "attack",
    defense_engineering: "defense", battlefield_repair: "defense", shield_spec: "defense",
    armor_spec: "defense", structure_spec: "defense", repair_fuel_efficiency: "defense",
    core_defense: "defense", large_core_defense: "defense", three_layer_repair: "defense", autorepair: "defense",
    combat_squad_1: "squad", combat_targeting: "squad", combat_squad_2: "squad",
    combat_formation: "squad", formation_assault: "squad", formation_bastion: "squad", formation_volley: "squad",
  };
  function combatTreeKeysOf(node) {
    if (!node || node.cat !== "combat") return [];
    const value = COMBAT_TREE_BY_ID[node.id] || "attack";
    return Array.isArray(value) ? value.slice() : [value];
  }
  function combatTreeOf(node) {
    return combatTreeKeysOf(node)[0] || "";
  }
  function lineOf(node) {
    if (!node) return "foundation";
    if (node.line) return node.line;
    const ov = LINE_OVERRIDE[node.id];
    if (ov) return ov;
    return LINE_BY_CAT[node.cat] || "diplomacy";
  }
  function lineDef(key) { return LINES.find(l => l.key === key) || null; }

  // 科技线开关：按一代各领域的早期研究前置整理为「任一组满足即可开放」。
  // 这只控制整条标签页是否可进入；线内节点仍逐项校验自己的 requires。
  // 协议不在此表中——它们保留在后期节点，并继续由各自前置解锁。
  const LINE_UNLOCKS = {
    combat: {
      anyOf: [[{ id: "syseng", level: 1 }, { id: "matsci", level: 1 }]],
      reason: "完成系统工程 I 与材料科学 I 后解锁战斗科技。",
    },
    gather: {
      // 当前采集线合并了采矿/采气（系统工程 + 材料科学）与行星财政（数据分析）。
      anyOf: [[{ id: "syseng", level: 1 }], [{ id: "matsci", level: 1 }], [{ id: "dataan", level: 1 }]],
      reason: "完成系统工程 I、材料科学 I 或数据分析 I 后解锁采集科技树。",
    },
    industry: {
      // 一代制造初阶包含材料科学支撑的冶炼、数据分析支撑的增强剂工程。
      anyOf: [[{ id: "matsci", level: 1 }], [{ id: "dataan", level: 1 }]],
      reason: "完成材料科学 I 或数据分析 I 后解锁制造科技树。",
    },
    explore: {
      // 一代探索初阶分别由系统工程、材料科学、数据分析引出。
      anyOf: [[{ id: "syseng", level: 1 }], [{ id: "matsci", level: 1 }], [{ id: "dataan", level: 1 }]],
      reason: "完成系统工程 I、材料科学 I 或数据分析 I 后解锁考古科技树。",
    },
    diplomacy: {
      // 合并原外交与后勤两线；任一基础技术即可开始研究。
      anyOf: [[{ id: "syseng", level: 1 }], [{ id: "matsci", level: 1 }], [{ id: "dataan", level: 1 }]],
      reason: "完成系统工程 I、材料科学 I 或数据分析 I 后解锁外交科技树。",
    },
    invention: {
      anyOf: [[{ id: "syseng", level: 1 }, { id: "dataan", level: 1 }]],
      reason: "完成系统工程 I 与数据分析 I 后解锁发明科技树。",
    },
  };
  function lineUnlockOf(key) { return LINE_UNLOCKS[key] || null; }

  // 前置深度（0 = 线内根节点）。用于把一条线分成若干列。
  //   · 同线前置递归累加，得真实深度；
  //   · **跨线前置只顶一层**（不递归、不拉平）：例如「作战理论」要「系统工程」，
  //     系统工程在基础线、深度未知且与本线无关，把它整个深度搬过来会让本线整排右移。
  //     只 +1 表达「它毕竟不是白送的」，实际位置仍由本线链决定。
  //   · 0 层可能因此变空，UI 侧会压缩空列（techLineModel 的 tierMap），层号不跳号。
  //   数据无环（前置表是 DAG），加 memo 防重复递归。
  function tierOf(node, memo) {
    const cache = memo || {};
    function depth(n, seen) {
      if (!n) return 0;
      if (cache[n.id] !== undefined) return cache[n.id];
      const line = lineOf(n);
      let best = 0;
      for (const r of (n.requires || [])) {
        const p = byId(r.id);
        if (!p) continue;
        if (lineOf(p) !== line) { if (best < 1) best = 1; continue; }
        if (seen[n.id]) continue;            // 兜底：数据若成环，不递归爆栈
        seen[n.id] = 1;
        const d = depth(p, seen) + 1;
        if (d > best) best = d;
        delete seen[n.id];
      }
      cache[n.id] = best;
      return best;
    }
    return depth(node, {});
  }

  // 科技树层级与画布列一致：按所属线的原始前置深度排序并压缩空层，再转为 1 起算。
  function layerOf(node) {
    if (!node) return 1;
    if (node.treeLayer != null && Number.isInteger(Number(node.treeLayer)) && Number(node.treeLayer) > 0) return Number(node.treeLayer);
    const line = lineOf(node);
    const raw = tierOf(node);
    const tiers = [];
    for (const n of NODES) {
      if (lineOf(n) !== line) continue;
      const t = tierOf(n);
      if (tiers.indexOf(t) < 0) tiers.push(t);
    }
    tiers.sort((a, b) => a - b);
    return Math.max(1, tiers.indexOf(raw) + 1);
  }

  // 2026-12-04 清账：旧布局的 COLS（主树按 cat 分列）/ INV_COLS（发明树按 era 分列）
  //   已随「一张画布堆两棵树」一起删掉。现在列 = 前置深度（tierOf），线的颜色/名称走 LINES，
  //   节点不再需要 colOf 归列 —— 留着只会让下一个改布局的人误以为它还在生效。
  //   节点上的 pack / era 字段保留为内容元数据（发明线仍是五个时代），但布局不再读它。

  // ================================================================
  //  1 代时长模型（2026-12-04 全量接入）
  // ----------------------------------------------------------------
  //  1 代不手写节点时长，只用一条公式生成每一级（js/data/research.js:771-800）：
  //      duration(第 n 级) = UNIT × LEVEL_WEIGHTS[n-1] × rank × researchLayer
  //    · UNIT = TARGET_SECONDS / 主树总权重 = 2197.5413310724884（92.77 天 ÷ 3647.4）
  //    · LEVEL_WEIGHTS = [1,3,9,27,81]：V 级独占整组的 81/121，I 级只占 1/121
  //    · rank = 领域复杂度乘子（1 代 RANK_MULT）
  //    · researchLayer = 科技树所在层（第 N 层 ×N）；固定秒数节点也乘这一层级系数
  //
  //  本作此前把 sec / secByLevel 手写在每个节点上，于是出现三类偏差：
  //    ① 6 个多级节点写成「每级同长」（精准瞄准 / 战利品协议 / 精炼工艺 / 柔性产线 /
  //       航线优化 / 燃料效率），直接违反 1:3:9 的等级曲线；
  //    ② 25 处 sec 与 secByLevel 对不上（详情面板显示 45 min，实际按 33 min 推进）；
  //    ③ 新增节点时无从判断该写多少，只能再抄一遍数字。
  //  等级曲线与 rank 沿用 1 代，再乘本作的层级系数：展示第几层就乘几。
  //
  //  rank 映射（等号为 1 代原值，→ 为本作线的对应关系）：
  //    foundation 0.6 / industry 1.0 / exploration 0.9 / logistics 0.9 / combat 1.1
  //    protocol 2.5（单级协议与门禁）
  //    · 战斗 → combat 1.1；制造 → industry 1.0；后勤、考古 → logistics 0.9
  //    · 外交 → industry 1.0（**1 代无外交线**，取数值线的中位 rank，属提议值）
  //    · 发明 → 1 代 invention pack 五档：5 级 0.15 / 3 级 0.4 / 单级根 0.6 /
  //      单级数值 1.0 / 单级协议 2.5
  //  ⚠️ 泰坦专项节点是本作独有内容：仍沿用原固定基础时长，再乘所在科技树层级。
  // ================================================================
  const TIME_MODEL = {
    UNIT: 2197.5413310724884,        // 1 代反解值，逐位照抄，勿四舍五入
    TARGET_DAYS: 92.76981771937261,  // 1 代主树预算（40 节点 / 160 级 / 2226.5h）
    LEVEL_WEIGHTS: [1, 3, 9, 27, 81],
    RANK_BY_CAT: {
      foundation: 0.6, combat: 1.1, industry: 1.0, exploration: 0.9, logistics: 0.9,
      diplomacy: 1.0, invention: 0.15,
    },
    // 单级节点不走本线 rank 的那几类（1 代 protocol 档 = rank 2.5 = 1.53h）
    RANK_BY_ID: {
      autoconv: 2.5, planauto: 2.5, intship: 2.5, autoenh: 2.5, autorepair: 2.5,
      planfin: 0.9, planind: 0.9, planet_survey: 0.9, planet_scan: 0.9, mining_fleet: 0.9,
      hop_1: 0.9, fuel_1: 0.9, englog: 0.9,
      combat_squad_2: 2.5, questslot_1: 2.5, questslot_2: 2.5,
      inv_root: 0.6, inv_rig_quality: 1.0, inv_dec_auto: 2.5, inv_lab_xp: 2.5,
      inv_dec_bulk: 0.4, inv_lab_reduce: 0.4,
      tt_root: 0.6,
      tt_high: 1.5, tt_mid: 1.5, tt_low: 1.5, tt_rig: 1.5,
      tt_eff: 0.9, tt_repair: 0.9, tt_forge: 0.9,
      tt_matcost: 2.5, tt_cap: 2.5,
    },
    // 本作独有节点：指定各级基础时长（秒），再乘所在科技树层级系数
    SEC_BY_ID: {
      titan_license: [10800],
      titan_materials: [10800], titan_metallurgy: [14400], titan_structures: [14400],
      titan_propulsion: [14400], titan_assembly: [21600], titan_weapons: [25200],
      titan_shielding: [25200], titan_command: [32400],
    },
  };

  function rankOf(node) {
    if (!node) return 0;
    if (typeof node.rank === "number") return node.rank;
    if (TIME_MODEL.RANK_BY_ID[node.id] !== undefined) return TIME_MODEL.RANK_BY_ID[node.id];
    return TIME_MODEL.RANK_BY_CAT[node.cat] || 0.9;
  }

  const NODES = [
    ...droneResearch,
    {
      id: "combat_squad_1",
      name: "战斗编制 I",
      cat: "combat",
      maxLevel: 1,
      requires: [{ id: "combat_theory", level: 1 }],
      treeLayer: 1, treeRow: 1,
      cost: { credits: 6000 },
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档 40 / 级，与增强剂同量级
      bonus: { squadCap: 1 },
      effects: ["同一据点可同时派遣 2 名成员。"],
      desc: "为剿匪小队配一名副手。两人可以互相掩护，也让据点能在同一轮里多打一发齐射。",
    },
    {
      id: "combat_targeting",
      name: "索敌理论",
      cat: "combat",
      maxLevel: 5,
      requires: [{ id: "combat_squad_1", level: 1 }],
      treeLayer: 2, treeRow: 0,
      cost: { credits: 12000 },
      xp: 50,
      bonus: { hitAdd: 1 },
      effects: ["解锁优先最高攻击；命中 +1", "解锁优先精英、优先低生命；命中 +2（累计）", "解锁优先 BOSS、优先高生命；命中 +3（累计）", "命中 +4（累计）", "命中 +5（累计）"],
      desc: "前三级逐步开放目标筛选策略，后两级继续提高命中。基础的顺序索敌始终可用；索敌研究取代原先的战列舰等级门槛。",
    },
    {
      id: "combat_squad_2",
      name: "战斗编制 II",
      cat: "combat",
      maxLevel: 1,
      requires: [{ id: "combat_targeting", level: 3 }],
      treeLayer: 3, treeRow: 0,
      cost: { credits: 36000 },
      xp: 120,                   // 本作定稿值 2026-11-08：2 h 档 120，单节点最高
      bonus: { squadCap: 1 },
      effects: ["同一据点可同时派遣 3 名成员。"],
      desc: "把小队扩到满员三船。三船齐射的收益不是线性的：编队越厚，越能顶住精英据点的第一轮爆发。",
    },
    {
      id: "combat_formation", name: "阵型基础", cat: "combat", maxLevel: 1,
      requires: [{ id: "combat_squad_2", level: 1 }], treeLayer: 4, treeRow: 0,
      cost: { credits: 18000 }, xp: 60, bonus: {},
      effects: ["解锁战斗阵型选择"],
      desc: "三人编制完成后可为每个战斗据点选择一种已研究阵型。阵型效果不会叠加。",
    },
    {
      id: "formation_assault", name: "突击阵列", cat: "combat", maxLevel: 5,
      requires: [{ id: "combat_formation", level: 1 }, { id: "firectrl", level: 3 }],
      treeLayer: 5, treeRow: 0, cost: { credits: 18000 }, xp: 60, bonus: {},
      effects: ["所选阵型武器伤害 +1.5%", "伤害 +3.0%（累计）", "伤害 +4.5%（累计）", "伤害 +6.0%（累计）", "伤害 +7.5%（累计）"],
      desc: "启用时提高小队武器伤害；要求火控预测 Lv3。",
    },
    {
      id: "formation_bastion", name: "壁垒阵列", cat: "combat", maxLevel: 5,
      requires: [{ id: "combat_formation", level: 1 }, { id: "defense_engineering", level: 3 }],
      treeLayer: 5, treeRow: 1, cost: { credits: 18000 }, xp: 60, bonus: {},
      effects: ["所受伤害 -1%", "所受伤害 -2%（累计）", "所受伤害 -3%（累计）", "所受伤害 -4%（累计）", "所受伤害 -5%（累计）"],
      desc: "启用时降低小队成员受到的伤害；要求防御工程 Lv3。",
    },
    {
      id: "formation_volley", name: "协同轮射", cat: "combat", maxLevel: 5,
      requires: [{ id: "combat_formation", level: 1 }, { id: "combat_targeting", level: 3 }],
      treeLayer: 5, treeRow: 2, cost: { credits: 18000 }, xp: 60, bonus: {},
      effects: ["命中与维修 +1%", "命中与维修 +2%（累计）", "命中与维修 +3%（累计）", "命中与维修 +4%（累计）", "命中与维修 +5%（累计）"],
      desc: "启用时小队命中与主动维修效果提高；要求索敌理论 Lv3。",
    },
    {
      id: "combat_aim",
      name: "精准瞄准",
      cat: "combat",
      maxLevel: 5,
      requires: [{ id: "firectrl", level: 2 }],
      treeLayer: 3, treeRow: 0,
      cost: { credits: 12000 },
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档，每级 40
      bonus: { hitAdd: 2 },
      effects: ["命中 +2", "命中 +4（累计）", "命中 +6（累计）", "命中 +8（累计）", "命中 +10（累计）"],
      desc: "校准瞄具与弹道计算机，让每一发都更可能咬住目标。与指挥塔的全局命中加成叠加（不同乘区，非双源）。",
    },
    {
      id: "bounty_1",
      name: "战利品协议",
      cat: "combat",
      maxLevel: 5,
      requires: [{ id: "combat_theory", level: 1 }],
      treeLayer: 2, treeRow: 4,
      cost: { credits: 18000 },
      xp: 60,                    // 本作既有经验值；战斗收益线扩至五级，单级值不变
      bonus: { bountyMult: 0.06 },
      effects: ["剿匪星币赏金 +6%", "赏金 +12%（累计）", "赏金 +18%（累计）", "赏金 +24%（累计）", "赏金 +30%（累计）"],
      desc: "与据点谈妥分成、优化战利品处置流程。本作剿匪赏金的**唯一**乘区来源（精通点的赏金节点已弃用，不在此重复接线）。",
    },
    {
      id: "combat_tactic_recovery", name: "战术物资回收", cat: "combat", maxLevel: 5,
      requires: [{ id: "bounty_1", level: 1 }, { id: "shipcomp", level: 1 }],
      treeLayer: 3, treeRow: 4, cost: { credits: 18000 }, xp: 50,
      bonus: { tacticalDrop: 0.04 },
      effects: ["战术材料产出 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提高战斗获得的战术材料数量；要求战利品协议 I 与舰船组件工程 I。",
    },
    {
      id: "combat_cargo_survey", name: "战场残骸勘察", cat: "combat", maxLevel: 5,
      requires: [{ id: "bounty_1", level: 1 }, { id: "arch", level: 3 }],
      treeLayer: 3, treeRow: 5, cost: { credits: 18000 }, xp: 50,
      bonus: { combatCargo: 0.01 },
      effects: ["战斗货柜掉率 +1%", "+2%（累计）", "+3%（累计）", "+4%（累计）", "+5%（累计）"],
      desc: "提高普通战斗货柜掉率，仍受现有 50% 上限约束；要求遗迹分析效率 Lv3。",
    },
    {
      id: "combat_component_recovery", name: "舰船组件回收", cat: "combat", maxLevel: 5,
      requires: [{ id: "bounty_1", level: 1 }, { id: "reclaim", level: 1 }],
      treeLayer: 3, treeRow: 6, cost: { credits: 18000 }, xp: 50,
      bonus: { combatSalvageParts: 0.02 },
      effects: ["主动打捞组件产出 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "提高主动打捞获得的舰船组件数量；要求拆解回收工程 I。",
    },
    {
      id: "ammo_supply_laser", name: "激光弹药配给", cat: "combat", maxLevel: 5,
      requires: [{ id: "laser_spec", level: 5 }, { id: "shipcomp", level: 1 }],
      treeLayer: 4, treeRow: 1, cost: { credits: 18000 }, xp: 50,
      bonus: { ammoSaveLaserT1: 0.02 },
      effects: ["T1 激光弹药免耗概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "只作用于激光武器使用的 T1 弹药；每次开火独立判定，在线与离线按期望值折算。要求激光物理 V、舰船组件工程 I。",
    },
    {
      id: "ammo_supply_missile", name: "导弹弹药配给", cat: "combat", maxLevel: 5,
      requires: [{ id: "missile_spec", level: 5 }, { id: "shipcomp", level: 1 }],
      treeLayer: 4, treeRow: 2, cost: { credits: 18000 }, xp: 50,
      bonus: { ammoSaveMissileT1: 0.02 },
      effects: ["T1 导弹弹药免耗概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "只作用于导弹武器使用的 T1 弹药；每次开火独立判定，在线与离线按期望值折算。要求导弹动力学 V、舰船组件工程 I。",
    },
    {
      id: "ammo_supply_cannon", name: "射弹弹药配给", cat: "combat", maxLevel: 5,
      requires: [{ id: "proj_spec", level: 5 }, { id: "shipcomp", level: 1 }],
      treeLayer: 4, treeRow: 3, cost: { credits: 18000 }, xp: 50,
      bonus: { ammoSaveCannonT1: 0.02 },
      effects: ["T1 射弹弹药免耗概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "只作用于射弹武器使用的 T1 弹药；每次开火独立判定，在线与离线按期望值折算。要求射弹弹道学 V、舰船组件工程 I。",
    },
    {
      id: "advanced_ammo_supply_laser", name: "高级激光弹药配给", cat: "combat", maxLevel: 5,
      requires: [{ id: "ammo_supply_laser", level: 5 }, { id: "shipcomp", level: 2 }],
      treeLayer: 5, treeRow: 1, cost: { credits: 24000 }, xp: 60,
      bonus: { ammoSaveLaserT2: 0.02 },
      effects: ["T2 激光弹药免耗概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "只作用于激光武器使用的 T2 弹药；要求激光弹药配给 V、舰船组件工程 II。",
    },
    {
      id: "advanced_ammo_supply_missile", name: "高级导弹弹药配给", cat: "combat", maxLevel: 5,
      requires: [{ id: "ammo_supply_missile", level: 5 }, { id: "shipcomp", level: 2 }],
      treeLayer: 5, treeRow: 2, cost: { credits: 24000 }, xp: 60,
      bonus: { ammoSaveMissileT2: 0.02 },
      effects: ["T2 导弹弹药免耗概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "只作用于导弹武器使用的 T2 弹药；要求导弹弹药配给 V、舰船组件工程 II。",
    },
    {
      id: "advanced_ammo_supply_cannon", name: "高级射弹弹药配给", cat: "combat", maxLevel: 5,
      requires: [{ id: "ammo_supply_cannon", level: 5 }, { id: "shipcomp", level: 2 }],
      treeLayer: 5, treeRow: 3, cost: { credits: 24000 }, xp: 60,
      bonus: { ammoSaveCannonT2: 0.02 },
      effects: ["T2 射弹弹药免耗概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "只作用于射弹武器使用的 T2 弹药；要求射弹弹药配给 V、舰船组件工程 II。",
    },
    {
      id: "advanced_laser_spec", name: "高级激光物理", cat: "combat", maxLevel: 10,
      requires: [{ id: "laser_spec", level: 5 }, { id: "advanced_ammo_supply_laser", level: 5 }],
      treeLayer: 6, treeRow: 1, cost: { credits: 40000 }, xp: 100,
      bonus: { laserDmg: 0.02 },
      effects: ["激光伤害 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）", "+12%（累计）", "+14%（累计）", "+16%（累计）", "+18%（累计）", "+20%（累计）"],
      desc: "深化激光物理研究；激光武器伤害每级 +2%，最高 +20%。要求激光物理 V 与高级激光弹药配给 V。",
    },
    {
      id: "advanced_missile_spec", name: "高级导弹动力学", cat: "combat", maxLevel: 10,
      requires: [{ id: "missile_spec", level: 5 }, { id: "advanced_ammo_supply_missile", level: 5 }],
      treeLayer: 6, treeRow: 2, cost: { credits: 40000 }, xp: 100,
      bonus: { missileDmg: 0.02 },
      effects: ["导弹伤害 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）", "+12%（累计）", "+14%（累计）", "+16%（累计）", "+18%（累计）", "+20%（累计）"],
      desc: "深化导弹动力学研究；导弹武器伤害每级 +2%，最高 +20%。要求导弹动力学 V 与高级导弹弹药配给 V。",
    },
    {
      id: "advanced_proj_spec", name: "高级射弹弹道学", cat: "combat", maxLevel: 10,
      requires: [{ id: "proj_spec", level: 5 }, { id: "advanced_ammo_supply_cannon", level: 5 }],
      treeLayer: 6, treeRow: 3, cost: { credits: 40000 }, xp: 100,
      bonus: { projDmg: 0.02 },
      effects: ["射弹伤害 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）", "+12%（累计）", "+14%（累计）", "+16%（累计）", "+18%（累计）", "+20%（累计）"],
      desc: "深化射弹弹道研究；射弹武器伤害每级 +2%，最高 +20%。要求射弹弹道学 V 与高级射弹弹药配给 V。",
    },
    //    冶炼产出（仅 smelt 队列）、制造耗时（装备/部件/舱段制造队列，与精通点·工业调度的独立乘区叠加）
    {
      id: "smelt_1",
      name: "精炼工艺",
      cat: "industry",
      maxLevel: 5,
      requires: [{ id: "matsci", level: 1 }],
      treeRow: 0,
      cost: { credits: 9000 },
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档，每级 40
      bonus: { smeltYield: 0.05 },
      effects: ["冶炼产出 +5%", "+10%（累计）", "+15%（累计）", "+20%（累计）", "+25%（累计）"],
      desc: "更好的坩埚与溶剂配比，让每炉矿材多炼出一点金属。只作用于冶炼队列。",
    },
    {
      id: "manu_1",
      name: "柔性产线",
      cat: "industry",
      maxLevel: 5,
      requires: [{ id: "syseng", level: 1 }, { id: "dataan", level: 1 }],
      treeRow: 1,
      cost: { credits: 15000 },
      xp: 50,                    // 本作定稿值 2026-11-08：45 min 档，每级 50
      bonus: { manuSpeed: 0.03 },
      effects: ["制造耗时 -3%", "-6%（累计）", "-9%（累计）", "-12%（累计）", "-15%（累计）"],
      desc: "模块化工位与并行调度，压缩装备、舰船组件和舱段制造工时。与精通点·工业调度是两条独立耗时乘区。",
    },
    //    跳数惩罚（在精通点·航线优化之后再减，最低地板 0.05）、燃料（跃迁消耗乘区）
    {
      id: "hop_1",
      name: "航线优化",
      cat: "diplomacy",
      maxLevel: 5,
      treeRow: 0,
      requires: [],
      cost: { credits: 8000 },
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档，每级 40
      bonus: { hopReduce: 0.02 },
      effects: ["每跳距离惩罚 -2%", "惩罚 -4%（累计）", "惩罚 -6%（累计）", "惩罚 -8%（累计）", "惩罚 -10%（累计）"],
      desc: "预计算捷径与中继点，削弱远程派遣的物流衰减。在精通点·航线优化的基础上再减（两条独立减项，非重复逻辑）。",
    },
    {
      id: "fuel_1",
      name: "跃迁增效",
      cat: "diplomacy",
      maxLevel: 5,
      treeLayer: 2,
      treeRow: 0,
      requires: [{ id: "hop_1", level: 3 }],
      cost: { credits: 12000 },
      xp: 50,                    // 本作定稿值 2026-11-08：45 min 档，每级 50
      bonus: { fuelEff: 0.03 },
      effects: ["跃迁燃料消耗 -3%", "消耗 -6%（累计）", "消耗 -9%（累计）", "消耗 -12%（累计）", "消耗 -15%（累计）"],
      desc: "在完成航线优化后，继续降低星际跃迁的燃料消耗；每级 -3%，最多 -15%。",
    },
    // ★ 2026-11-27 行星财政管理：1 代 research.js:281 planfin 逐值（每级 -1.8%，5 级 -9%）。
    //   前置 dataan@1 照 1 代 research.js:282（本作 dataan 已于 11-30 补入 foundation 列）。
    //   cost/sec 为本作提议值（待标定）。消费点现成：sites.js renewCostOf 已走 Tech.bonusSum(state,"planCost")。
    //   另作考古自动兑换协议的前置（1 代要求 planfin@4）。
    {
      id: "planfin",
      name: "行星财政管理",
      cat: "industry",
      maxLevel: 5,
      requires: [{ id: "dataan", level: 1 }],
      cost: { credits: 10000 },
            xp: 50,                    // 45 min 档，每级 50（全树定稿分档）
      bonus: { planCost: 0.018 },
      effects: [
        "行星基地维护费 -1.8%",
        "维护费 -3.6%（累计）",
        "维护费 -5.4%（累计）",
        "维护费 -7.2%（累计）",
        "维护费 -9%（累计）",
      ],
      desc: "统筹行星基地的进销账目，按级降低采集装置的续期费用；也是文物自动兑换的前置。",
    },
    // ===== 考古支线（2026-11-27 S4）：1 代 research.js 的 arch / signal / deeparch /
    //   backlash / probe / dataarch / autoconv 逐值搬，自动出售协议并入手动回收。考古节点归 exploration 类，
    //   科技树位置由 explore 功能线控制；物流类只保留航线、燃料与委托容量。
    //   cost/sec 为本作提议值待标定；xp 按 45min→50 / 60min→60 档。
    {
      id: "arch", name: "遗迹分析效率", cat: "exploration", maxLevel: 5, treeLayer: 1, treeRow: 0, requires: [{ id: "syseng", level: 1 }],
      cost: { credits: 9000 }, xp: 50,
            bonus: { archEff: 0.012 },
      effects: ["考古效率 +1.2%", "效率 +2.4%（累计）", "效率 +3.6%（累计）", "效率 +4.8%（累计）", "效率 +6%（累计）"],
      desc: "提升遗址解析速度；与深层解析同乘区相加。",
    },
    {
      id: "deeparch", name: "深层遗迹解析", cat: "exploration", maxLevel: 5, treeLayer: 2, treeRow: 0, requires: [{ id: "arch", level: 5 }],
      cost: { credits: 18000 }, xp: 60,
            bonus: { archEff: 0.024 },
      effects: ["考古效率 +2.4%", "效率 +4.8%（累计）", "效率 +7.2%（累计）", "效率 +9.6%（累计）", "效率 +12%（累计）"],
      desc: "深层遗迹的高密度数据结构解析，大幅压缩考古周期。",
    },
    {
      id: "signal", name: "信号解析", cat: "exploration", maxLevel: 5, treeLayer: 1, treeRow: 1, requires: [{ id: "dataan", level: 1 }],
      cost: { credits: 8000 }, xp: 50,
            bonus: { archSuccess: 0.006 },
      effects: ["考古成功率 +0.6%", "成功率 +1.2%（累计）", "+1.8%", "+2.4%", "+3%"],
      desc: "提高信号解码准确率，直接抬升遗址解析成功率。",
    },
    {
      id: "backlash", name: "反冲隔离", cat: "exploration", maxLevel: 5, treeLayer: 1, treeRow: 2, requires: [{ id: "matsci", level: 1 }],
      cost: { credits: 8000 }, xp: 50,
            bonus: { backlash: 0.012 },
      effects: ["反噬伤害 -1.2%", "伤害 -2.4%（累计）", "-3.6%", "-4.8%", "-6%"],
      desc: "降低遗迹反噬对舰体的破坏性。",
    },
    {
      id: "probe", name: "探针经济学", cat: "exploration", maxLevel: 5, treeLayer: 2, treeRow: 1, requires: [{ id: "signal", level: 2 }],
      cost: { credits: 12000 }, xp: 60,
            bonus: { probe: 0.012 },
      effects: ["探针消耗 -1.2%", "消耗 -2.4%（累计）", "-3.6%", "-4.8%", "-6%"],
      desc: "优化探针使用，每周期攒下的小数节省会累计到免扣一整支。",
    },
    {
      id: "arch_exchange_value", name: "文物兑换价格", cat: "exploration", maxLevel: 5, treeLayer: 3, treeRow: 1,
      requires: [{ id: "probe", level: 3 }],
      cost: { credits: 20000 }, xp: 60,
      bonus: { archRecycleValue: 0.02 },
      effects: ["文物兑换价格 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "提高普通文物、独特文物与功勋信标的回收/兑换所得；手动结算和自动兑换协议均生效。",
    },
    {
      id: "dataarch", name: "数据归档", cat: "exploration", maxLevel: 5, treeLayer: 3, treeRow: 0, requires: [{ id: "signal", level: 3 }, { id: "probe", level: 3 }],
      cost: { credits: 20000 }, xp: 60,
            bonus: { archExp: 0.012 },
      effects: ["考古经验 +1.2%", "经验 +2.4%（累计）", "+3.6%", "+4.8%", "+6%"],
      desc: "优化考古数据的存储与分析效率；也是文物自动协议的前置。",
    },
    {
      id: "arch_rare_signal", name: "稀有信号识别", cat: "exploration", maxLevel: 5, treeLayer: 4, treeRow: 0,
      requires: [{ id: "dataarch", level: 3 }],
      cost: { credits: 26000 }, xp: 70,
      bonus: { archRareChance: 0.03 },
      effects: ["稀有发现率 +3%（相对）", "+6%（相对累计）", "+9%（相对累计）", "+12%（相对累计）", "+15%（相对累计）"],
      desc: "提升稀有蓝图、探针与凭证的发现率。按遗址基础稀有率作相对乘算，不增加百分点。",
    },
    {
      id: "arch_salvage_spec", name: "安全打捞专精", cat: "exploration", maxLevel: 5, treeLayer: 4, treeRow: 1,
      requires: [{ id: "dataarch", level: 3 }],
      cost: { credits: 24000 }, xp: 70,
      bonus: { archSalvageExtraChance: 0.02 },
      effects: ["安全打捞星币文物复制概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "仅选择「安全打捞」时生效；出现星币文物后，有对应概率额外获得一件相同文物。",
    },
    {
      id: "arch_research_spec", name: "科研遗迹专精", cat: "exploration", maxLevel: 5, treeLayer: 4, treeRow: 2,
      requires: [{ id: "dataarch", level: 3 }],
      cost: { credits: 24000 }, xp: 70,
      bonus: { archResearchExtraChance: 0.02 },
      effects: ["科研遗迹功勋信标复制概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "仅选择「科研遗迹」时生效；出现功勋信标后，有对应概率额外获得一件相同信标。",
    },
    {
      id: "arch_cache_spec", name: "危险秘藏专精", cat: "exploration", maxLevel: 5, treeLayer: 4, treeRow: 3,
      requires: [{ id: "dataarch", level: 3 }],
      cost: { credits: 24000 }, xp: 70,
      bonus: { archCacheExtraChance: 0.02 },
      effects: ["危险秘藏货柜复制概率 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "仅选择「危险秘藏」时生效；发现货柜后，有对应概率额外获得一个同规格货柜。",
    },
    {
      id: "autoconv", name: "文物自动兑换协议", cat: "exploration", maxLevel: 1, treeLayer: 5, treeRow: 0,
      requires: [{ id: "dataarch", level: 5 }, { id: "planfin", level: 4 }],
      cost: { credits: 30000 }, xp: 60,
            bonus: {},
      effects: ["解锁文物自动兑换：星币文物→星币、功勋信标→功勋"],
      desc: "研究后可在考古面板开启：每次成功解析后，自动回收普通/独特文物并兑换功勋信标；校准基体不自动处理。",
    },
    // 首艘泰坦的生产许可留在制造线；部件、合金、子总成与整舰配方统一由它开放。
    {
      id: "titan_license", name: "泰坦生产许可", cat: "industry", maxLevel: 1,
      requires: [
        { id: "boostereng", level: 5 }, { id: "shipcomp", level: 5 }, { id: "shipasm", level: 5 },
        { id: "mining_all", level: 5 }, { id: "smelt_1", level: 3 }, { id: "manu_1", level: 2 },
      ],
      cost: { credits: 200000 }, xp: 120, bonus: {},
      effects: ["解锁泰坦合金冶炼、部件/子总成制造与整舰装配"],
      desc: "完成高阶采矿与制造研究后取得泰坦生产许可，开放首艘泰坦所需的全部冶炼、制造和总装配方。",
    },
    // 泰坦专项研究在首舰装配后开放，提升后续泰坦的材料、制造与系统性能。
    {
      id: "titan_materials",
      name: "泰坦材料学",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "tt_root", level: 1 }],
      cost: { credits: 200000 },
      xp: 60,
      bonus: { manuSpeed: 0.02 },
      effects: ["制造耗时 -2%"],
      desc: "研究星骸钛晶与相位铱核的材料特性，提升舰船制造工艺。",
    },
    {
      id: "titan_metallurgy",
      name: "泰坦冶金学",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_materials", level: 1 }],
      cost: { credits: 320000 },
      xp: 60,
      bonus: { smeltYield: 0.05 },
      effects: ["冶炼产出 +5%"],
      desc: "优化坩埚配比，提升各类矿材的冶炼产出。",
    },
    {
      id: "titan_structures",
      name: "泰坦结构工程",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_materials", level: 1 }],
      cost: { credits: 320000 },
      xp: 60,
      bonus: { manuSpeed: 0.02 },
      effects: ["制造耗时 -2%"],
      desc: "研究舰体承载框架的拓扑，为后续 3×3×3 总装打下结构基础。",
    },
    {
      id: "titan_propulsion",
      name: "泰坦推进系统",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_materials", level: 1 }],
      cost: { credits: 320000 },
      xp: 60,
      bonus: { manuSpeed: 0.02 },
      effects: ["制造耗时 -2%"],
      desc: "解析相位铱核的能量释放特性，研发泰坦级推进与供能架构。",
    },
    {
      id: "titan_assembly",
      name: "泰坦总装工艺",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_structures", level: 1 }, { id: "titan_propulsion", level: 1 }],
      cost: { credits: 600000 },
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["制造耗时 -3%"],
      desc: "把舰体/武器/核心三类部件合成为子总成，是泰坦整舰组装的前一阶。",
    },
    {
      id: "titan_weapons",
      name: "泰坦武器系统",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_assembly", level: 1 }],
      cost: { credits: 800000 },
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["制造耗时 -3% · 泰坦指挥核心前置"],
      desc: "整合泰坦武器总成与末日武器接口，为指挥核心解锁做准备。",
    },
    {
      id: "titan_shielding",
      name: "泰坦护盾矩阵",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_assembly", level: 1 }],
      cost: { credits: 800000 },
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["制造耗时 -3% · 泰坦指挥核心前置"],
      desc: "布设泰坦级护盾发生器阵列，与武器系统共同解锁指挥核心。",
    },
    {
      id: "titan_command",
      name: "泰坦指挥核心",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_weapons", level: 1 }, { id: "titan_shielding", level: 1 }],
      cost: { credits: 1500000 },
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["制造耗时 -3%"],
      desc: "完成泰坦指挥核心研究，进一步提升舰船制造工艺。首舰生产资格由制造线的泰坦生产许可开放。",
    },
    // ===== 泰坦专项研究（首艘泰坦装配后开放） =====
    {
      id: "tt_root", name: "泰坦工程学", cat: "titan", line: "titan", maxLevel: 1,
      requires: [{ id: "titan_license", level: 1 }], cost: { credits: 1500000 }, xp: 120, bonus: {},
      effects: ["解锁泰坦研究线"],
      desc: "完成首艘泰坦整舰装配后，解析先驱泰坦工程体系，开放槽位、供能、维修与制造研究。",
    },
    {
      id: "tt_high", name: "末日武器小型化", cat: "titan", line: "titan", maxLevel: 2,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1200000 }, xp: 60,
      bonus: { titanHighSlot: 1 },
      effects: ["泰坦可用高槽 +1", "泰坦可用高槽 +2（累计）"],
      desc: "缩小末日武器接口占用，每级为泰坦释放 1 个高槽。",
    },
    {
      id: "tt_mid", name: "中槽扩展", cat: "titan", line: "titan", maxLevel: 2,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1200000 }, xp: 60,
      bonus: { titanMidSlot: 1 },
      effects: ["泰坦中槽 +1", "泰坦中槽 +2（累计）"],
      desc: "扩展泰坦中槽结构，每级增加 1 个中槽。",
    },
    {
      id: "tt_low", name: "低槽扩展", cat: "titan", line: "titan", maxLevel: 2,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1200000 }, xp: 60,
      bonus: { titanLowSlot: 1 },
      effects: ["泰坦低槽 +1", "泰坦低槽 +2（累计）"],
      desc: "扩展泰坦低槽结构，每级增加 1 个低槽。",
    },
    {
      id: "tt_rig", name: "改装槽扩展", cat: "titan", line: "titan", maxLevel: 1,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1200000 }, xp: 60,
      bonus: { titanRigSlot: 1 },
      effects: ["泰坦改装槽 +1"],
      desc: "为泰坦增设 1 个改装槽。",
    },
    {
      id: "tt_eff", name: "泰坦推进与供能", cat: "titan", line: "titan", maxLevel: 5,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1500000 }, xp: 60,
      bonus: { titanConsumption: 0.03 },
      effects: ["泰坦燃料消耗 -3%", "-6%（累计）", "-9%（累计）", "-12%（累计）", "-15%（累计）"],
      desc: "优化泰坦主武器与指挥核心的燃料消耗，每级降低 3%。",
    },
    {
      id: "tt_repair", name: "泰坦维修理论", cat: "titan", line: "titan", maxLevel: 5,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1500000 }, xp: 60,
      bonus: { titanRepair: 0.03 },
      effects: ["泰坦维修量 +3%", "+6%（累计）", "+9%（累计）", "+12%（累计）", "+15%（累计）"],
      desc: "完善泰坦损伤控制理论，每级提升泰坦三层维修量 3%。",
    },
    {
      id: "tt_forge", name: "泰坦制造工艺", cat: "titan", line: "titan", maxLevel: 5,
      requires: [{ id: "tt_root", level: 1 }], cost: { credits: 1500000 }, xp: 60,
      bonus: { titanForge: 0.03 },
      effects: ["泰坦组件与总装速度 +3%", "+6%（累计）", "+9%（累计）", "+12%（累计）", "+15%（累计）"],
      desc: "改良泰坦部件、子总成与整舰的制造工艺，每级提升制造速度 3%。",
    },
    {
      id: "tt_matcost", name: "泰坦材料精算", cat: "titan", line: "titan", maxLevel: 1,
      requires: [{ id: "tt_forge", level: 3 }], cost: { credits: 3000000 }, xp: 120,
      bonus: { titanMatCost: 0.1 },
      effects: ["泰坦材料需求 -10%"],
      desc: "精算泰坦部件、子总成与整舰的投料配比，所需泰坦材料降低 10%。",
    },
    {
      id: "tt_cap", name: "先驱科技电容回充协议", cat: "titan", line: "titan", maxLevel: 1,
      requires: [{ id: "tt_eff", level: 3 }], cost: { credits: 3000000 }, xp: 120,
      bonus: { titanCapFuel: 0.1 },
      effects: ["战斗与考古燃料消耗 -10%"],
      desc: "将先驱电容回充结构的理论转化为效率提升，所有舰船的战斗与考古燃料消耗降低 10%。",
    },
    // ================================================================
    //  发明树（pack: "invention"，2026-11-29）
    //  1 代原式：js/data/research.js 的 category:"invention" + contentPack:"invention"，
    //  12 节点 / era 0~4 / 独立成区。本作已接其中两支柱共 9 个节点：
    //   · 支柱②「改装件强化」5 个：根 + 品质精炼 + 强化工艺论 + 焦点锁定 + 催化增效
    //   · 支柱③「蓝图效率」4 个：研究加速 + 矩阵循环 + 减免扩容 + 研习精进
    //  支柱①「潜能芯片解码」3 个：双生解码 + 批量解码 + 自动解码协议
    //  （2026-11-29 随 Engine.Chips 一起落地，三支柱至此齐 12 节点）。
    //
    //  ⚠️ cost / sec / xp 全部是**提议值待标定**，按本作现有量级对齐
    //     （入门 6k~12k / 30~45min → 中期 18k~36k / 1h → 后期 60k / 2h）。
    //  ⚠️ 效果数值逐字照搬 1 代：成功率 +2%/级（满 +10%）、焦点 +2%/级（满 +10%）、
    //     卓越概率 +10%（单级）、催化 3%/级免耗校准基体（满 15%）；
    //     研究加速 +5%/级（满 25%）、矩阵循环 5%/级免耗（满 25%）、
    //     减免扩容 −400 星币/级（满 −1200）、研习精进 经验 ×1.25（单级）。
    // ================================================================
    {
      id: "inv_root",
      name: "发明学基础",
      cat: "invention", era: 0,
      maxLevel: 1,
      requires: [],
      cost: { credits: 8000 },
            xp: 40,
      bonus: null,
      effects: ["解锁发明研究分支（改装件强化）"],
      desc: "建立蓝图发明的理论框架，解锁发明树：改装件强化词条的工艺基础。",
    },
    {
      id: "inv_rig_quality",
      name: "品质精炼",
      cat: "invention", era: 1,
      maxLevel: 1,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 15000 },
            xp: 50,
      bonus: null,
      effects: ["卓越品质概率 +10%"],
      desc: "精炼改装件强化工艺，使产出「卓越」品质的概率 +10%（从普通品质平移过来，优良不变）。",
    },
    {
      id: "inv_rig_theory",
      name: "强化工艺论",
      cat: "invention", era: 2,
      maxLevel: 5,
      requires: [{ id: "inv_rig_quality", level: 1 }],
      cost: { credits: 30000 },
            xp: 60,
      bonus: null,
      effects: ["强化成功率 +2%", "强化成功率 +4%", "强化成功率 +6%", "强化成功率 +8%", "强化成功率 +10%"],
      desc: "每级提升改装件强化基础成功率 +2%（满 5 级 +10%）。",
    },
    {
      id: "inv_rig_focus",
      name: "焦点锁定",
      cat: "invention", era: 3,
      maxLevel: 5,
      requires: [{ id: "inv_rig_theory", level: 3 }],
      cost: { credits: 45000 },
            xp: 60,
      bonus: null,
      effects: ["焦点命中 +2%", "焦点命中 +4%", "焦点命中 +6%", "焦点命中 +8%", "焦点命中 +10%"],
      desc: "每级提升改装件强化焦点命中率 +2%（满 5 级 +10%），更易命中玩家指定的词条系列。",
    },
    {
      id: "inv_rig_catalyst",
      name: "催化增效",
      cat: "invention", era: 4,
      maxLevel: 5,
      requires: [{ id: "inv_rig_focus", level: 3 }],
      cost: { credits: 60000 },
            xp: 120,
      bonus: null,
      effects: ["3% 几率免耗校准基体", "6% 几率免耗校准基体", "9% 几率免耗校准基体", "12% 几率免耗校准基体", "15% 几率免耗校准基体"],
      desc: "每级强化有 3% 概率不消耗「校准基体」（满 5 级 15%）；星币与解析矩阵仍照常扣除。",
    },
    // —— 支柱①：潜能芯片解码（2026-11-29，随 ④ 潜能芯片一起落地）——
    // 1 代 research.js:653-680。三条正交：双生只加产出、批量只清存量、自动只解新掉落。
    {
      id: "inv_dec_double",
      name: "双生解码",
      cat: "invention", era: 1,
      maxLevel: 5,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 18000 },
            xp: 50,
      bonus: null,
      effects: ["解码额外产出概率 +1%", "解码额外产出概率 +2%", "解码额外产出概率 +3%", "解码额外产出概率 +4%", "解码额外产出概率 +5%"],
      desc: "每级解码时 +1% 概率触发双生效应：额外再消耗 1 片「未知的潜能芯片」并多得 1 份奖励（满 5 级 5%）。存量不足时自动跳过，绝不凭空造片。",
    },
    {
      id: "inv_dec_bulk",
      name: "批量解码",
      cat: "invention", era: 1,
      maxLevel: 3,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 20000 },
            xp: 50,
      bonus: null,
      effects: ["单次批量上限 ×5", "单次批量上限 ×10", "单次批量上限 ×25（解锁自动解码协议）"],
      desc: "解锁「全部解码」：一次清空持有的「未知的潜能芯片」。每级提升单次批量上限 5 / 10 / 25 片；满 3 级解锁「自动解码协议」。",
    },
    {
      id: "inv_dec_auto",
      name: "自动解码协议",
      cat: "invention", era: 2,
      maxLevel: 1,
      requires: [{ id: "inv_dec_bulk", level: 3 }],
      cost: { credits: 40000 },
            xp: 60,
      bonus: null,
      effects: ["解锁自动解码开关（默认关）"],
      desc: "解锁自动解码开关（默认关）：战斗掉落的「未知的潜能芯片」当场自动解码——只解新掉落，不动存量。开关在科研舱「芯片解码」页。",
    },
    // —— 支柱③：蓝图效率研究（ME / TE）——
    // 1 代真值：research.js:715-745；消费方 = 1 代 systems/invention.js
    //   labSpeedParts()（研究加速）/ payOneCycle()（矩阵循环·减免扩容）/ settleOneCycle()（研习精进）。
    // 本作对应：Engine.Invention 的 labSpeedMult / creditPerCycle / matrixFreeChance / xpForBlueprintIn。
    {
      id: "inv_lab_speed",
      name: "研究加速",
      cat: "invention", era: 1,
      maxLevel: 5,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 18000 },
            xp: 50,
      bonus: null,
      effects: ["实验室速度 +5%", "实验室速度 +10%", "实验室速度 +15%", "实验室速度 +20%", "实验室速度 +25%"],
      desc: "每级提升蓝图实验室速度 +5%（满 5 级 +25%），单循环耗时按 ÷(1+加成) 下降；对已入队未跑完的循环同样即时生效。",
    },
    {
      id: "inv_lab_matrix",
      name: "矩阵循环",
      cat: "invention", era: 2,
      maxLevel: 5,
      requires: [{ id: "inv_lab_speed", level: 3 }],
      cost: { credits: 32000 },
            xp: 60,
      bonus: null,
      effects: ["5% 几率免耗解析矩阵", "10% 几率免耗解析矩阵", "15% 几率免耗解析矩阵", "20% 几率免耗解析矩阵", "25% 几率免耗解析矩阵"],
      desc: "每级蓝图效率研究循环有 5% 概率不消耗解析矩阵（满 5 级 25%）；星币照常扣除，循环数照常累计。逐批确定性掷骰，在线 / 离线结果一致。",
    },
    {
      id: "inv_lab_reduce",
      name: "减免扩容",
      cat: "invention", era: 2,
      maxLevel: 3,
      requires: [{ id: "inv_lab_speed", level: 3 }],
      cost: { credits: 24000 },
            xp: 60,
      bonus: null,
      effects: ["星币 / 循环 −400", "星币 / 循环 −800", "星币 / 循环 −1200"],
      desc: "每级降低蓝图循环消耗的星币 −400（满 3 级 −1200，下限 0）。门槛判定按减免后的金额计。",
    },
    {
      id: "inv_lab_xp",
      name: "研习精进",
      cat: "invention", era: 3,
      maxLevel: 1,
      requires: [{ id: "inv_lab_matrix", level: 3 }, { id: "inv_lab_reduce", level: 3 }],
      cost: { credits: 70000 },
            xp: 120,
      bonus: null,
      effects: ["蓝图循环经验 ×1.25"],
      desc: "每个蓝图循环获得的科研经验 ×1.25（向上取整）；科研等级随之上升，反哺蓝图解锁门槛与改装件强化的成功率、焦点命中（跨支柱协同）。",
    },
    // ===== 1 代主树补完（2026-11-30，A 方案第一批 14 节点）=====
    // 时长逐值照 1 代 durationByLevel（secByLevel 引擎优先取，sec 保留首级值兼容旧探针）。
    // 效果逐值照 1 代 bonus.group / perLevel（见 research.js）；本作引擎只认 bonus 键，
    // 故 group 名即 bonus 键，perLevel 即每级增量。xp 按本作 45min→50 / 60min→60 定稿分档。
    // 基础层：1 代 foundation 分类、flat 2%（非每级）；本作 maxLevel=1，bonusSum 每级×1 等价。
    {
      id: "syseng", name: "系统工程", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, xp: 40,
      bonus: { allMining: 0.02 },
      effects: ["所有采集效率 +2%"],
      desc: "基础工程方法论，为所有科技领域提供理论支撑。",
    },
    {
      id: "matsci", name: "材料科学", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, xp: 40,
      bonus: { allMfg: 0.02 },
      effects: ["所有制造效率 +2%"],
      desc: "研究材料的微观结构与宏观性能。",
    },
    {
      id: "dataan", name: "数据分析", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, xp: 40,
      bonus: { allWeapon: 0.02 },
      effects: ["全武器伤害 +2%"],
      desc: "大规模数据处理与模式识别技术。",
    },
    {
      id: "autocon", name: "自动控制", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, xp: 40,
      bonus: { archEff: 0.02 },
      effects: ["考古效率 +2%"],
      desc: "自动化系统与反馈控制理论。与遗迹分析效率同乘区相加。",
    },
    // 战斗层：1 代 combat/firectrl/defense/repair rank 1.1 五级。
    {
      id: "combat_theory", name: "作战理论", cat: "combat", maxLevel: 5, requires: [{ id: "syseng", level: 1 }, { id: "matsci", level: 1 }],
      treeLayer: 1, treeRow: 0,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { combatExp: 0.012 },
      effects: ["战斗经验 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "提升战斗经验获取效率；作用于四门战斗技能（含电容管理）。",
    },
    {
      id: "firectrl", name: "火控预测", cat: "combat", maxLevel: 5, requires: [{ id: "combat_theory", level: 2 }],
      treeLayer: 2, treeRow: 0,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { weaponDmg: 0.006 },
      effects: ["武器伤害 +0.6%", "+1.2%", "+1.8%", "+2.4%", "+3%"],
      desc: "提高武器命中预测精度；按 1 代真值作用于伤害（group=weaponDmg）。",
    },
    {
      id: "defense_engineering", name: "防御工程", cat: "combat", maxLevel: 5, requires: [{ id: "combat_theory", level: 2 }],
      treeLayer: 1, treeRow: 1,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { tierHp: 0.006 },
      effects: ["舰船三围容量 +0.6%", "+1.2%", "+1.8%", "+2.4%", "+3%"],
      desc: "增强舰船综合防御能力。按项目铁律：容量不是减伤。",
    },
    {
      id: "battlefield_repair", name: "战场维修理论", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      treeLayer: 2, treeRow: 3,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { repair: 0.012 },
      effects: ["主动维修效率 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "提升主动维修效率，与装备/舰船维修乘区平行叠加。",
    },
    {
      id: "repair_fuel_efficiency", name: "战地补给学", cat: "combat", maxLevel: 5,
      requires: [{ id: "battlefield_repair", level: 3 }, { id: "fuel_1", level: 2 }],
      treeLayer: 3, treeRow: 3, cost: { credits: 18000 }, xp: 60,
      bonus: { repairFuel: 0.02 },
      effects: ["维修燃料消耗 -2%", "消耗 -4%（累计）", "消耗 -6%（累计）", "消耗 -8%（累计）", "消耗 -10%（累计）"],
      desc: "优化战斗维修器的燃料配给；要求战场维修理论 III 与跃迁增效 II。",
    },
    // 战斗专精层（2026-11-30 补全）：1 代 research.js:215-270 七个节点逐值，
    //   时长同为 rank 1.1 五级曲线；bonus 组名与 1 代 COMBAT_RESEARCH_GROUPS
    //   （selectors.js:2457-2471）一致：伤害按武器类型、容量按层，tactical 同时进两边。
    {
      id: "laser_spec", name: "激光物理", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }],
      treeLayer: 3, treeRow: 1,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { laserDmg: 0.012 },
      effects: ["激光伤害 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "研究激光武器能量输出；与全武器伤害、火控预测同组相加。",
    },
    {
      id: "missile_spec", name: "导弹动力学", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }],
      treeLayer: 3, treeRow: 2,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { missileDmg: 0.012 },
      effects: ["导弹伤害 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "优化导弹飞行与制导；与全武器伤害、火控预测同组相加。",
    },
    {
      id: "proj_spec", name: "射弹弹道学", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }],
      treeLayer: 3, treeRow: 3,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { projDmg: 0.012 },
      effects: ["射弹伤害 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "改进射弹武器的弹道特性；本作火炮沿用 1 代 projDmg 组。",
    },
    {
      id: "shield_spec", name: "护盾谐振", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      treeLayer: 2, treeRow: 0,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { shield: 0.012 },
      effects: ["护盾容量 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "优化护盾发生器频率；只加护盾层，与防御工程同组相加，不是减伤。",
    },
    {
      id: "armor_spec", name: "装甲复合材料", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      treeLayer: 2, treeRow: 1,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { armor: 0.012 },
      effects: ["装甲容量 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "研发新型装甲合金；只加装甲层，与防御工程同组相加，不是减伤。",
    },
    {
      id: "structure_spec", name: "结构应力控制", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      treeLayer: 2, treeRow: 2,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { structure: 0.012 },
      effects: ["结构容量 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "改进舰船骨架结构；只加结构层，与防御工程同组相加，不是减伤。",
    },
    {
      id: "core_defense", name: "核心防御", cat: "combat", maxLevel: 5,
      requires: [{ id: "shield_spec", level: 3 }, { id: "armor_spec", level: 3 }, { id: "structure_spec", level: 3 }],
      treeLayer: 3, treeRow: 0, cost: { credits: 24000 }, xp: 60,
      bonus: { coreDefenseCruiserBattleship: 0.02 },
      effects: ["巡洋舰、战列舰三围容量 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "强化巡洋舰与战列舰的护盾、装甲、结构容量；要求护盾谐振、装甲复合材料、结构应力控制均达到 III。",
    },
    {
      id: "three_layer_repair", name: "三层维修强化", cat: "combat", maxLevel: 10,
      requires: [{ id: "core_defense", level: 3 }],
      treeLayer: 4, treeRow: 1, cost: { credits: 40000 }, xp: 100,
      bonus: { repair: 0.01 },
      effects: ["维修效果 +1%", "+2%（累计）", "+3%（累计）", "+4%（累计）", "+5%（累计）", "+6%（累计）", "+7%（累计）", "+8%（累计）", "+9%（累计）", "+10%（累计）"],
      desc: "强化三层防御系统的协同维修；每级维修效果 +1%，最高 +10%。",
    },
    {
      id: "large_core_defense", name: "大型核心防御", cat: "combat", maxLevel: 5,
      requires: [{ id: "core_defense", level: 5 }],
      treeLayer: 5, treeRow: 0, cost: { credits: 40000 }, xp: 100,
      bonus: { coreDefenseFlagship: 0.02 },
      effects: ["旗舰、超级旗舰三围容量 +2%", "+4%（累计）", "+6%（累计）", "+8%（累计）", "+10%（累计）"],
      desc: "强化旗舰与超级旗舰的护盾、装甲、结构容量；要求核心防御 V。",
    },
    {
      id: "tactical", name: "综合战术模型", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }, { id: "defense_engineering", level: 3 }],
      treeLayer: 4, treeRow: 0,
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { tactical: 0.003 },
      effects: ["伤害与三层生命 +0.3%", "+0.6%", "+0.9%", "+1.2%", "+1.5%"],
      desc: "火控与防御的交叉研究；同一组加成同时进武器伤害与三层容量。",
    },
    // 采集基础：保留 mining_all 稳定 ID，拆开矿石/气云专精；旧档等级在 Engine.Tech.ensure 中迁移到 gas_theory。
    //   boostereng ← dataan@1；shipcomp ← mine@3(→mining_all@3) + smelt@3(→smelt_1@3)；
    //   shipasm ← shipcomp@4（本作 smelt_1/manu_1 顶替原 smelt/equipeng）。
    //   时长取 rank 1.0 五级曲线；每路增量沿用 1 代 1.2%。mine ← syseng，gas ← matsci。
    //   reclaim ← smelt@3(→smelt_1@3) + equipeng@3(→manu_1@3)。
    {
      id: "mining_all", name: "采矿学", cat: "industry", maxLevel: 5, requires: [{ id: "syseng", level: 1 }],
      cost: { credits: 14000 },
      xp: 50,
      bonus: { mining: 0.012 },
      effects: ["采矿效率 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "研究矿带结构与采集节拍，提高矿石采集效率。",
    },
    {
      id: "gas_theory", name: "气云采集专精", cat: "industry", maxLevel: 5, requires: [{ id: "matsci", level: 1 }],
      cost: { credits: 14000 }, xp: 50,
      bonus: { gas: 0.012 },
      effects: ["采气效率 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "解析气云结构与采集参数，独立提高气体采集效率。",
    },
    // 同层顺序决定 PC 科技树的纵向位置；放在采矿支线之前，与行星财政管理对齐。
    {
      id: "planind", name: "行星工业管理", cat: "industry", maxLevel: 5, requires: [{ id: "planfin", level: 2 }],
      cost: { credits: 14000 },
      xp: 50,
      bonus: { planProd: 0.018 },
      effects: ["行星采集装置产率 +1.8%", "产率 +3.6%（累计）", "产率 +5.4%（累计）", "产率 +7.2%（累计）", "产率 +9%（累计）"],
      desc: "提高行星基地采集装置的产率，与芯片/宇宙奇珍行星乘区平行叠加。",
    },
    {
      id: "mining_survey", name: "矿脉勘测", cat: "industry", maxLevel: 5,
      requires: [{ id: "mining_all", level: 3 }, { id: "probe", level: 2 }],
      cost: { credits: 16000 }, xp: 50,
      bonus: { miningRichChance: 0.01 },
      effects: ["矿脉伴生资源概率 +1%", "+2%（累计）", "+3%（累计）", "+4%（累计）", "+5%（累计）"],
      desc: "结合探针数据定位富集矿脉，提高采矿触发伴生矿物的概率。",
    },
    {
      id: "gas_survey", name: "气云勘测", cat: "industry", maxLevel: 5,
      requires: [{ id: "gas_theory", level: 3 }, { id: "probe", level: 2 }],
      cost: { credits: 16000 }, xp: 50,
      bonus: { gasRichChance: 0.01 },
      effects: ["气云伴生资源概率 +1%", "+2%（累计）", "+3%（累计）", "+4%（累计）", "+5%（累计）"],
      desc: "结合探针数据定位富集气云，提高采气触发伴生气体的概率。",
    },
    {
      id: "planet_survey", name: "行星资源测绘", cat: "industry", maxLevel: 3, treeRow: 0,
      requires: [{ id: "planind", level: 2 }, { id: "signal", level: 2 }],
      cost: { credits: 18000 }, xp: 60,
      bonus: { planBuildCost: 0.03 },
      effects: ["行星基地建设资源消耗 -3%", "-6%（累计）", "-9%（累计）"],
      desc: "将信号解析用于行星资源分布测绘，降低部署与升级行星采集装置所需的星币和材料。",
    },
    {
      // 2026-12-15：行星丰度探测（采集线行星分支，位于行星资源测绘之后、行星维护自动化之前）。
      //   未研究时 UI 只显示丰度档位（贫瘠/普通/丰富/非常丰富）；研究后显示精确倍率 ×x.xx。
      id: "planet_scan", name: "行星丰度探测", cat: "industry", maxLevel: 1, treeRow: 1,
      requires: [{ id: "planind", level: 3 }],
      cost: { credits: 18000 }, xp: 60,
      bonus: {},
      effects: ["解锁查看行星精确丰度"],
      desc: "在行星轨道部署丰度扫描阵列：研究后可查看每颗行星的精确丰度倍率；未研究时只按档位显示（贫瘠 <1.0、普通 1.0–1.5、丰富 1.5–2.0、非常丰富 ≥2.0）。",
    },
    {
      id: "ind_mining_cruiser", name: "工业驱逐舰采矿效率", cat: "industry", maxLevel: 5,
      requires: [{ id: "mining_survey", level: 3 }],
      cost: { credits: 22000 }, xp: 60,
      bonus: { indMineCruiser: 0.04 },
      effects: ["采矿效率 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提升凿岩级的采矿效率；只在使用工业驱逐舰采矿时生效。",
    },
    {
      id: "ind_gas_cruiser", name: "工业驱逐舰采气效率", cat: "industry", maxLevel: 5,
      requires: [{ id: "gas_survey", level: 3 }],
      cost: { credits: 22000 }, xp: 60,
      bonus: { indGasCruiser: 0.04 },
      effects: ["采气效率 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提升采集者级的采气效率；只在使用工业驱逐舰采气时生效。",
    },
    {
      id: "ind_mining_battleship", name: "工业巡洋舰采矿效率", cat: "industry", maxLevel: 5,
      requires: [{ id: "ind_mining_cruiser", level: 3 }],
      cost: { credits: 26000 }, xp: 70,
      bonus: { indMineBattleship: 0.04 },
      effects: ["采矿效率 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提升岩脊级的采矿效率；只在使用工业巡洋舰采矿时生效。",
    },
    {
      id: "ind_gas_battleship", name: "工业巡洋舰采气效率", cat: "industry", maxLevel: 5, treeRow: 2,
      requires: [{ id: "ind_gas_cruiser", level: 3 }],
      cost: { credits: 26000 }, xp: 70,
      bonus: { indGasBattleship: 0.04 },
      effects: ["采气效率 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提升云舶级的采气效率；只在使用工业巡洋舰采气时生效。",
    },
    {
      id: "ind_mining_flagship", name: "工业战列舰采矿效率", cat: "industry", maxLevel: 5,
      requires: [{ id: "ind_mining_battleship", level: 3 }],
      cost: { credits: 30000 }, xp: 80,
      bonus: { indMineFlagship: 0.04 },
      effects: ["采矿效率 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提升巨像级的采矿效率；只在使用工业战列舰采矿时生效。",
    },
    {
      id: "ind_gas_flagship", name: "工业战列舰采气效率", cat: "industry", maxLevel: 5, treeRow: 2,
      requires: [{ id: "ind_gas_battleship", level: 3 }],
      cost: { credits: 30000 }, xp: 80,
      bonus: { indGasFlagship: 0.04 },
      effects: ["采气效率 +4%", "+8%（累计）", "+12%（累计）", "+16%（累计）", "+20%（累计）"],
      desc: "提升云海级的采气效率；只在使用工业战列舰采气时生效。",
    },
    {
      id: "moon_deep", name: "深钻", cat: "industry", maxLevel: 5,
      requires: [{ id: "mining_all", level: 3 }, { id: "smelt_1", level: 3 }],
      cost: { credits: 20000 }, xp: 60,
      bonus: { moonMining: 0.012 },
      effects: ["月矿采集效率 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "把矿带勘测与材料预处理技术用于卫星深层矿脉，提高月矿采集效率。",
    },
    {
      id: "asteroid_core", name: "小行星核钻取", cat: "industry", maxLevel: 10, treeLayer: 5, treeRow: 3,
      requires: [{ id: "moon_deep", level: 5 }],
      cost: { credits: 40000 }, xp: 100,
      bonus: { asteroidMiningAbundance: 0.05 },
      effects: [
        "全宇宙采矿丰度 +0.05", "全宇宙采矿丰度 +0.10（累计）", "全宇宙采矿丰度 +0.15（累计）",
        "全宇宙采矿丰度 +0.20（累计）", "全宇宙采矿丰度 +0.25（累计）", "全宇宙采矿丰度 +0.30（累计）",
        "全宇宙采矿丰度 +0.35（累计）", "全宇宙采矿丰度 +0.40（累计）", "全宇宙采矿丰度 +0.45（累计）",
        "全宇宙采矿丰度 +0.50（累计）",
      ],
      desc: "每级使全宇宙小行星矿石丰度增加 0.05；不影响气云与月矿。",
    },
    {
      id: "boostereng", name: "增强剂工程", cat: "industry", maxLevel: 5,
      requires: [{ id: "dataan", level: 1 }], treeRow: 2,
      cost: { credits: 14000 }, xp: 50,
      bonus: { booster: 0.012 },
      effects: ["增强剂制造效率 +1.2%", "+2.4%（累计）", "+3.6%（累计）", "+4.8%（累计）", "+6%（累计）"],
      desc: "提高增强剂合成速率；只作用于增强剂制造队列。",
    },
    {
      id: "shipcomp", name: "舰船组件工程", cat: "industry", maxLevel: 5,
      requires: [{ id: "mining_all", level: 3 }, { id: "smelt_1", level: 3 }], treeRow: 0,
      cost: { credits: 16000 }, xp: 50,
      bonus: { shipComp: 0.012 },
      effects: ["舰船组件制造效率 +1.2%", "+2.4%（累计）", "+3.6%（累计）", "+4.8%（累计）", "+6%（累计）"],
      desc: "提升舰船组件的制造速度；要求采矿学 III 与精炼工艺 III。",
    },
    {
      id: "shipasm", name: "舰船装配工程", cat: "industry", maxLevel: 5,
      requires: [{ id: "shipcomp", level: 4 }], treeRow: 0,
      cost: { credits: 18000 }, xp: 60,
      bonus: { shipAsm: 0.012 },
      effects: ["舰船总装效率 +1.2%", "+2.4%（累计）", "+3.6%（累计）", "+4.8%（累计）", "+6%（累计）"],
      desc: "加速舰船总装生产线；要求舰船组件工程 IV。",
    },
    {
      id: "reclaim", name: "拆解回收工程", cat: "industry", maxLevel: 5, requires: [{ id: "smelt_1", level: 3 }, { id: "manu_1", level: 3 }],
      cost: { credits: 14000 }, 
      xp: 50,
      bonus: { reclaim: 0.01 },
      effects: ["拆解回收率 +1%", "+2%", "+3%", "+4%", "+5%"],
      desc: "优化残骸与组件的逆向拆解工艺，在冶炼技能决定的回收率上按每级 +1 个百分点叠加，合计封顶 100%。",
    },
    {
      id: "fuel_materials", name: "燃料配料精算", cat: "industry", maxLevel: 5, treeRow: 1,
      requires: [{ id: "manu_1", level: 3 }, { id: "gas_theory", level: 3 }],
      cost: { credits: 18000 }, xp: 50,
      bonus: { fuelMaterialCost: 0.02 },
      effects: ["燃料制造材料消耗 -2%", "-4%（累计）", "-6%（累计）", "-8%（累计）", "-10%（累计）"],
      desc: "优化燃料单元配料比例；只减少燃料配方的原料消耗，不降低星币费用。",
    },
    {
      id: "ammo_materials", name: "弹药材料精算", cat: "industry", maxLevel: 5, treeRow: 2,
      requires: [{ id: "manu_1", level: 3 }, { id: "combat_theory", level: 3 }],
      cost: { credits: 20000 }, xp: 60,
      bonus: { ammoMaterialCost: 0.02 },
      effects: ["T1/T2 弹药材料消耗 -2%", "-4%（累计）", "-6%（累计）", "-8%（累计）", "-10%（累计）"],
      desc: "改进三类武器弹药的材料配比；同时适用于 T1 与 T2，不降低星币费用，可与蓝图材料效率叠加。",
    },
    {
      id: "component_materials", name: "舰船组件精益制造", cat: "industry", maxLevel: 5, treeRow: 1,
      requires: [{ id: "shipcomp", level: 3 }, { id: "smelt_1", level: 3 }],
      cost: { credits: 22000 }, xp: 60,
      bonus: { componentMaterialCost: 0.02 },
      effects: ["舰船组件材料消耗 -2%", "-4%（累计）", "-6%（累计）", "-8%（累计）", "-10%（累计）"],
      desc: "减少常规舰船组件配方的矿材消耗；泰坦部件由泰坦材料精算单独处理。",
    },
    {
      id: "probe_materials", name: "探针制造精算", cat: "industry", maxLevel: 5, treeRow: 3,
      requires: [{ id: "manu_1", level: 2 }, { id: "probe", level: 3 }],
      cost: { credits: 18000 }, xp: 50,
      bonus: { probeMaterialCost: 0.02 },
      effects: ["探针制造材料消耗 -2%", "-4%（累计）", "-6%（累计）", "-8%（累计）", "-10%（累计）"],
      desc: "优化可制造考古探针的材料投料；只减少原料消耗，不降低星币或势力声望费用。",
    },
    {
      id: "probe_reuse", name: "探针回收再利用", cat: "industry", maxLevel: 1, treeLayer: 3, treeRow: 3,
      requires: [{ id: "probe_materials", level: 3 }, { id: "probe", level: 3 }],
      cost: { credits: 24000 }, xp: 70,
      bonus: { probeReuseChance: 0.03 },
      effects: ["考古探针消耗时有 3% 概率不消耗"],
      desc: "连接探针制造与考古探测技术；每个考古周期独立判定一次，触发时保留本周期使用的探针。",
    },
    {
      id: "booster_materials", name: "增强剂配料精算", cat: "industry", maxLevel: 5, treeLayer: 3, treeRow: 4,
      requires: [{ id: "boostereng", level: 3 }, { id: "gas_theory", level: 3 }],
      cost: { credits: 22000 }, xp: 60,
      bonus: { boosterMaterialCost: 0.02 },
      effects: ["增强剂制造材料消耗 -2%", "-4%（累计）", "-6%（累计）", "-8%（累计）", "-10%（累计）"],
      desc: "优化增强剂配方的原料配比；只减少制造原料，不降低星币费用，可与蓝图材料效率叠加。",
    },
    {
      id: "booster_double", name: "增强剂批次增产", cat: "industry", maxLevel: 5, treeLayer: 4, treeRow: 4,
      requires: [{ id: "boostereng", level: 3 }, { id: "booster_materials", level: 3 }],
      cost: { credits: 30000 }, xp: 80,
      bonus: { boosterDoubleChance: 0.02 },
      effects: ["增强剂制造时有 2% 概率产出 ×2", "4%（累计）", "6%（累计）", "8%（累计）", "10%（累计）"],
      desc: "每完成一批增强剂制造，按概率额外产出一份；每批最多产出两份，概率与其它双倍产出效果相加。",
    },
    {
      id: "fuel_double", name: "燃料批次增产", cat: "industry", maxLevel: 5, treeLayer: 4, treeRow: 5,
      requires: [{ id: "fuel_materials", level: 3 }], cost: { credits: 30000 }, xp: 80,
      bonus: { fuelDoubleChance: 0.02 },
      effects: ["燃料制造时有 2% 概率产出 ×2", "4%（累计）", "6%（累计）", "8%（累计）", "10%（累计）"],
      desc: "每完成一批燃料制造，按概率额外产出一批；每批最多产出两倍配方数量。",
    },
    {
      id: "ammo_double", name: "弹药批次增产", cat: "industry", maxLevel: 5, treeLayer: 4, treeRow: 6,
      requires: [{ id: "ammo_materials", level: 3 }], cost: { credits: 30000 }, xp: 80,
      bonus: { ammoDoubleChance: 0.02 },
      effects: ["弹药制造时有 2% 概率产出 ×2", "4%（累计）", "6%（累计）", "8%（累计）", "10%（累计）"],
      desc: "每完成一批 T1/T2 弹药制造，按概率额外产出一批；每批最多产出两倍配方数量。",
    },
    {
      id: "probe_double", name: "探针批次增产", cat: "industry", maxLevel: 5, treeLayer: 4, treeRow: 7,
      requires: [{ id: "probe_materials", level: 3 }], cost: { credits: 30000 }, xp: 80,
      bonus: { probeDoubleChance: 0.02 },
      effects: ["探针制造时有 2% 概率产出 ×2", "4%（累计）", "6%（累计）", "8%（累计）", "10%（累计）"],
      desc: "每完成一批探针制造，按概率额外产出一批；每批最多产出两倍配方数量。",
    },
    // 排产管理增加可预排订单数，不提升每条队列的并行产能；总装船坞订单仍由部件、整舰与强化共用。
    {
      id: "queue_smelt_1", name: "精炼排产 I", cat: "industry", maxLevel: 1, treeLayer: 3, treeRow: 5,
      requires: [{ id: "smelt_1", level: 3 }], cost: { credits: 24000 }, xp: 70,
      bonus: { smeltQueueSlot: 1 }, effects: ["精炼可排订单数 +1"],
      desc: "扩展精炼环的排产清单，可多预排一个精炼订单。",
    },
    {
      id: "queue_equip_1", name: "制造车间排产 I", cat: "industry", maxLevel: 1, treeLayer: 3, treeRow: 6,
      requires: [{ id: "manu_1", level: 3 }], cost: { credits: 24000 }, xp: 70,
      bonus: { equipQueueSlot: 1 }, effects: ["制造车间可排订单数 +1"],
      desc: "扩展制造车间的排产清单，可多预排一个装备、燃料、弹药或探针订单。",
    },
    {
      id: "queue_shipyard_1", name: "船坞排产 I", cat: "industry", maxLevel: 1, treeLayer: 3, treeRow: 7,
      requires: [{ id: "shipcomp", level: 3 }, { id: "smelt_1", level: 3 }], cost: { credits: 24000 }, xp: 70,
      bonus: { manufactureQueueSlot: 1 }, effects: ["总装船坞可排订单数 +1"],
      desc: "扩展总装船坞的排产清单，可多预排一个部件、整舰、舱段或强化订单。",
    },
    {
      id: "queue_reaction_1", name: "反应排产 I", cat: "industry", maxLevel: 1, treeLayer: 3, treeRow: 8,
      requires: [{ id: "boostereng", level: 3 }], cost: { credits: 24000 }, xp: 70,
      bonus: { boosterQueueSlot: 1 }, effects: ["反应实验室可排订单数 +1"],
      desc: "扩展反应实验室的排产清单，可多预排一个增强剂制造订单。",
    },
    {
      id: "queue_smelt_2", name: "精炼排产 II", cat: "industry", maxLevel: 1, treeLayer: 5, treeRow: 5,
      requires: [{ id: "queue_smelt_1", level: 1 }, { id: "smelt_1", level: 5 }], cost: { credits: 40000 }, xp: 100,
      bonus: { smeltQueueSlot: 1 }, effects: ["精炼可排订单数 +1"],
      desc: "进一步扩展精炼环排产清单，累计可多预排两个精炼订单。",
    },
    {
      id: "queue_equip_2", name: "制造车间排产 II", cat: "industry", maxLevel: 1, treeLayer: 5, treeRow: 6,
      requires: [{ id: "queue_equip_1", level: 1 }, { id: "manu_1", level: 5 }], cost: { credits: 40000 }, xp: 100,
      bonus: { equipQueueSlot: 1 }, effects: ["制造车间可排订单数 +1"],
      desc: "进一步扩展制造车间排产清单，累计可多预排两个订单。",
    },
    {
      id: "queue_shipyard_2", name: "船坞排产 II", cat: "industry", maxLevel: 1, treeLayer: 5, treeRow: 7,
      requires: [{ id: "queue_shipyard_1", level: 1 }, { id: "shipasm", level: 5 }], cost: { credits: 40000 }, xp: 100,
      bonus: { manufactureQueueSlot: 1 }, effects: ["总装船坞可排订单数 +1"],
      desc: "进一步扩展总装船坞排产清单，累计可多预排两个订单。",
    },
    {
      id: "queue_reaction_2", name: "反应排产 II", cat: "industry", maxLevel: 1, treeLayer: 5, treeRow: 8,
      requires: [{ id: "queue_reaction_1", level: 1 }, { id: "boostereng", level: 5 }], cost: { credits: 40000 }, xp: 100,
      bonus: { boosterQueueSlot: 1 }, effects: ["反应实验室可排订单数 +1"],
      desc: "进一步扩展反应实验室排产清单，累计可多预排两个增强剂订单。",
    },
    // 行星续费自动化放在采集线；工程统筹与委托席位并入合并后的外交线。
    //   planauto 前置沿用 1 代 planfin@5 + planind@5 + autocon@1（本作无 fuellog 节点）。
    {
      id: "englog", name: "工程统筹", cat: "diplomacy", maxLevel: 5, requires: [{ id: "syseng", level: 1 }],
      cost: { credits: 14000 }, 
      xp: 50,
      bonus: { build: 0.018 },
      effects: ["舰基模块、舰船与装备强化耗时 -1.8%", "-3.6%（累计）", "-5.4%（累计）", "-7.2%（累计）", "-9%（累计）"],
      desc: "缩短舰基模块建造、舰船制造与装备强化的队列耗时；每级减少 1.8%，最多 9%。",
    },
    {
      id: "mining_fleet", name: "采集舰队协同：指挥巡洋舰", cat: "industry", maxLevel: 5,
      requires: [{ id: "mining_all", level: 3 }, { id: "englog", level: 2 }],
      cost: { credits: 20000 }, xp: 60,
      bonus: { commandCruiserMining: 0.01, commandCruiserGas: 0.01, commandCruiserAura: 0.01 },
      effects: ["采矿效率 +1% · 采气效率 +1% · 光环强度 +1%（相对）", "采矿效率 +2% · 采气效率 +2% · 光环强度 +2%（相对，累计）", "采矿效率 +3% · 采气效率 +3% · 光环强度 +3%（相对，累计）", "采矿效率 +4% · 采气效率 +4% · 光环强度 +4%（相对，累计）", "采矿效率 +5% · 采气效率 +5% · 光环强度 +5%（相对，累计）"],
      desc: "训练驮星级工业指挥巡洋舰的采集协同；每级同时提升本舰采矿、采气效率与所选采集光环强度（相对）。",
    },
    {
      id: "ind_command_battleship", name: "采集舰队协同：指挥战列舰", cat: "industry", maxLevel: 5, treeRow: 4,
      requires: [{ id: "mining_fleet", level: 3 }],
      cost: { credits: 26000 }, xp: 70,
      bonus: { commandBattleshipMining: 0.01, commandBattleshipGas: 0.01, commandBattleshipAura: 0.01 },
      effects: ["采矿效率 +1% · 采气效率 +1% · 光环强度 +1%（相对）", "采矿效率 +2% · 采气效率 +2% · 光环强度 +2%（相对，累计）", "采矿效率 +3% · 采气效率 +3% · 光环强度 +3%（相对，累计）", "采矿效率 +4% · 采气效率 +4% · 光环强度 +4%（相对，累计）", "采矿效率 +5% · 采气效率 +5% · 光环强度 +5%（相对，累计）"],
      desc: "训练云津级工业指挥战列舰的采集协同；每级同时提升本舰采矿、采气效率与所选采集光环强度（相对）。",
    },
    {
      id: "ind_command_flagship", name: "采集舰队协同：指挥旗舰", cat: "industry", maxLevel: 5, treeRow: 4,
      requires: [{ id: "ind_command_battleship", level: 3 }],
      cost: { credits: 30000 }, xp: 80,
      bonus: { commandFlagshipMining: 0.01, commandFlagshipGas: 0.01, commandFlagshipAura: 0.01 },
      effects: ["采矿效率 +1% · 采气效率 +1% · 光环强度 +1%（相对）", "采矿效率 +2% · 采气效率 +2% · 光环强度 +2%（相对，累计）", "采矿效率 +3% · 采气效率 +3% · 光环强度 +3%（相对，累计）", "采矿效率 +4% · 采气效率 +4% · 光环强度 +4%（相对，累计）", "采矿效率 +5% · 采气效率 +5% · 光环强度 +5%（相对，累计）"],
      desc: "训练山海级工业指挥旗舰的采集协同；每级同时提升本舰采矿、采气效率与所选采集光环强度（相对）。",
    },
    {
      id: "planauto", name: "行星维护自动化", cat: "industry", maxLevel: 1, treeRow: 2, requires: [{ id: "planfin", level: 5 }, { id: "planind", level: 5 }, { id: "autocon", level: 1 }],
      cost: { credits: 30000 }, xp: 60,
      bonus: {},
      effects: ["解锁行星采集装置自动续费"],
      desc: "研究后可在行星面板开启自动续费（sites.js 已预留解锁钩子）。",
    },
    // ★ 2026-11-30 协议节点补完（1 代 research.js:310-357）：
    //   maxLevel 1 / type 解锁型 / bonus 空 / rank protocol=2.5 → sec 5493.85，逐值照 1 代。
    //   前置映射：1 代 shipcomp/shipasm/boostereng 保持独立；
    //   mine→mining_all、gas→gas_theory、smelt→smelt_1、equipeng→manu_1；
    //   repair→battlefield_repair、combat→combat_theory、backlash→backlash。
    //   制造节点现均恢复 5 级，协议前置按 1 代满级要求接入。
    {
      id: "intship", name: "一体化造船协议", cat: "industry", maxLevel: 1,
      requires: [{ id: "shipcomp", level: 5 }, { id: "shipasm", level: 5 }, { id: "mining_all", level: 5 }, { id: "smelt_1", level: 5 }, { id: "manu_1", level: 5 }, { id: "boostereng", level: 5 }],
      cost: { credits: 36000 }, xp: 70,
      bonus: {},
      effects: ["解锁一体化造船：自动补缺件→制造→总装"],
      desc: "研究后可在总装船坞开启：选定舰船与数量，自动计算缺少的部件，依次制造，齐全后自动总装。",
    },
    {
      id: "autoenh", name: "自动强化协议", cat: "industry", maxLevel: 1,
      requires: [{ id: "shipcomp", level: 5 }, { id: "shipasm", level: 5 }, { id: "mining_all", level: 5 }, { id: "gas_theory", level: 5 }, { id: "smelt_1", level: 5 }, { id: "manu_1", level: 5 }, { id: "boostereng", level: 5 }],
      cost: { credits: 38000 }, xp: 70,
      bonus: {},
      effects: ["解锁自动强化：一键连续强化到材料耗尽"],
      desc: "研究后可在强化页开启：消费仓库已有材料，对选定成员自动连续执行舰船强化，直到材料不足或达到次数上限。",
    },
    {
      id: "autorepair", name: "野外自动维修协议", cat: "combat", maxLevel: 1, treeLayer: 5, treeRow: 1,
      requires: [{ id: "backlash", level: 5 }, { id: "battlefield_repair", level: 5 }, { id: "combat_theory", level: 4 }],
      cost: { credits: 32000 }, xp: 70,
      bonus: {},
      effects: ["解锁野外自动维修：考古反噬后自动修复三防"],
      desc: "研究后可在舰队面板开启：考古失败但未毁舰时，用舰上维修器当场修复护盾/装甲/结构（燃料已在装船时按维修器预付，不重复扣）。",
    },
    // ★ 2026-12-01 委托席位（势力声望系统配套）：任务板容量 1 → 2 → 3。
    //   口径：每势力每 30 分钟补 1 单（data/reputation.js 的 MISSION_CD_MS），板满了就不再累积；
    //   容量只决定「离线/挂机期间最多能囤几单」，不提高每小时声望上限（上限由 CD 决定）。
    //   所以这两个节点是**给不在线的人补收益**，不是给在线猛刷的人加速。
    {
      id: "questslot_1", name: "委托席位 I", cat: "diplomacy", maxLevel: 1,
      requires: [{ id: "englog", level: 1 }],
      cost: { credits: 9000 }, xp: 40,
      bonus: { questSlot: 1 },
      effects: ["所有势力的委托板容量 +1（最多同时挂 2 单）。"],
      desc: "为每个势力增设一个对外窗口，使其委托板能多存一单。挂机或离线期间累积的委托不再溢出。",
    },
    {
      id: "questslot_2", name: "委托席位 II", cat: "diplomacy", maxLevel: 1,
      requires: [{ id: "questslot_1", level: 1 }],
      cost: { credits: 26000 }, xp: 70,
      bonus: { questSlot: 1 },
      effects: ["所有势力的委托板容量再 +1（最多同时挂 3 单）。"],
      desc: "把委托窗口扩成常设办事处，容量再提一档。",
    },
    // ===== 外交线（2026-12-04 用户拍板新增，1 代无此类研究）=====
    // ⚠️ 1 代 research.js 没有 faction / standing / diplomacy 任何节点（已全文件搜过），
    //   所以这条线是本作新增，**没有 1 代真值可搬**。设计原则：
    //   ① 每个节点必须挂到 Engine.Faction / FactionShop 的**真实活路径**，禁死数据；
    //   ② 只加「经营效率」不加「势力数量/新势力」—— 势力本身是数据层，不该被科技改；
    //   ③ 乘区口径与既有科研一致：同组纯加法，唯一乘子 1+Σ（engine/tech.js 的 bonusSum）。
    //   cost / sec / 每级幅度全部是**提议值待标定**。
    //
    // 可挂点（全部在 engine 侧真实存在）：
    //   dipRep      → grantAndRefresh 的声望份（交付/派遣/击杀单领取）
    //   dipCredit   → grantAndRefresh 的星币份
    //   dipDiscount → FactionShop 的蓝图售价
    //   dipCd       → cooldownLeft / 补单节奏（MISSION_CD_MS 的乘数）
    {
      id: "dip_contact", name: "外交联络", cat: "diplomacy", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, xp: 40,
      bonus: { dipRep: 0.05 },
      effects: ["所有势力的委托声望 +5%"],
      desc: "在各势力设立常驻联络官，交付与领取委托时声望获取 +5%。势力商店的声望门槛判定用实际声望值，不受此加成影响结算顺序。",
    },
    {
      id: "dip_contract", name: "委托议价", cat: "diplomacy", maxLevel: 3,
      requires: [{ id: "dip_contact", level: 1 }],
      cost: { credits: 12000 }, 
      xp: 50,
      bonus: { dipCredit: 0.04 },
      effects: ["委托星币报酬 +4%", "+8%（累计）", "+12%（累计）"],
      desc: "把交付物的处置权拿回来一部分，换更高的现金结算。只加委托单的星币，不影响战斗掉落与任务外的收入。",
    },
    {
      id: "dip_network", name: "关系网络", cat: "diplomacy", maxLevel: 3,
      requires: [{ id: "dip_contact", level: 1 }],
      cost: { credits: 14000 }, 
      xp: 50,
      bonus: { dipRep: 0.04 },
      effects: ["委托声望 +4%", "+8%（累计）", "+12%（累计）"],
      desc: "把一次交付做成一条关系：中间人、担保人、收货方都记你一份。与「外交联络」同组相加。",
    },
    {
      id: "dip_market", name: "市场准入", cat: "diplomacy", maxLevel: 3,
      requires: [{ id: "dip_network", level: 2 }],
      cost: { credits: 24000 }, 
      xp: 60,
      bonus: { dipDiscount: 0.03 },
      effects: ["势力商店蓝图售价 -3%", "-6%（累计）", "-9%（累计）"],
      desc: "以长期采购承诺换取批发价。作用于势力商店的**所有**蓝图（装备 / 舰船），按折后价判定余额并扣款；功勋单价的商品同样适用。",
    },
    {
      id: "dip_pressure", name: "施压谈判", cat: "diplomacy", maxLevel: 2,
      requires: [{ id: "dip_contract", level: 2 }],
      cost: { credits: 30000 }, 
      xp: 70,
      bonus: { dipCd: 0.10 },
      effects: ["委托补单间隔 -10%", "-20%（累计）"],
      desc: "让对接人把你的单子往前提。每势力的补单间隔从 30 分钟缩短；板满时仍然不补、不累积（容量规则不变）。",
    },
    {
      id: "dip_leverage", name: "杠杆谈判", cat: "diplomacy", maxLevel: 1,
      requires: [{ id: "dip_contract", level: 3 }, { id: "dip_market", level: 2 }],
      cost: { credits: 60000 }, xp: 120,
      bonus: { dipCredit: 0.15, dipRep: 0.10 },
      effects: ["委托星币 +15%、委托声望 +10%"],
      desc: "议价与准入都握在手里之后，才有资格谈条件。这一级给的是「一次性大跳」，与前面各级同组相加。",
    },
  ];

  // 逐节点生成各级时长：1 代基础曲线 × 本作树层级系数。
  //   · secByLevel = 全部等级，长度 = maxLevel（1 代的 durationByLevel）—— **唯一来源**；
  //   · rank       = 落库一份，便于详情面板/探针核对「这个数凭什么」。
  // ⚠️ 2026-12-04 收敛：不再另写 `node.sec` 镜像。以前 `sec` 与 `secByLevel[0]` 各存一份，
  //   一旦只改一处就会出现「面板显示 45min、实际按 33min 推进」这类静默错位（正是本轮
  //   修掉的问题）。读第 1 级时长一律走 Tech.secOf(node, 1)。
  for (const n of NODES) {
    const layer = layerOf(n);
    n.researchLayer = layer;
    n.researchTimeMultiplier = layer;
    const fixed = TIME_MODEL.SEC_BY_ID[n.id];
    if (Array.isArray(fixed) && fixed.length) {
      n.secByLevel = fixed.map(sec => sec * layer);
      n.rank = null;                       // 本作独有节点：没有 1 代 rank
      continue;
    }
    const rank = rankOf(n);
    const arr = [];
    for (let lv = 1; lv <= n.maxLevel; lv++) {
      const weights = TIME_MODEL.LEVEL_WEIGHTS;
      const weight = lv <= weights.length
        ? weights[lv - 1]
        : weights[weights.length - 1] * Math.pow(3, lv - weights.length);
      arr.push(TIME_MODEL.UNIT * weight * rank * layer);
    }
    n.rank = rank;
    n.secByLevel = arr;
  }

  const CAT_CN = {
    combat: "战斗", industry: "工业", exploration: "探索", logistics: "后勤", foundation: "基础",
    titan: "泰坦", invention: "发明", diplomacy: "外交",
  };

  // ================================================================
  //  循环研究（2026-12-04 落地）
  // ----------------------------------------------------------------
  //  1 代是**正式系统**不是 demo：js/data/research.js:748-762 CYCLE_RESEARCHES +
  //  js/systems/research.js:329-470（enqueueCycleResearch / 完成结算）+
  //  js/ui/shell-render.js:4263-4310（∞ 环面板）。本作逐字段照搬五条分支与成长曲线：
  //    · 五条：武器 / 防御 / 工业 / 探索 / 后勤
  //    · 每级 +0.5%（1 代 perLevel 0.5，getResearchBonusValue 统一 ÷100 → 0.005 分数）
  //    · 第 1 级 baseDurationHours 12，之后 ×1.1/级，**无等级上限**
  //    · 解锁门：累计实际研究 + 实际抵扣科研工时 ≥ CYCLE_RESEARCH_UNLOCK_HOURS(1800)
  //    · 与普通研究**共用同一个研究槽位**（1 代同一队列；本作单线槽位照此）
  //
  //  ⚠️ 2026-12-04 修正：此前把「本作全树 192.9h」当基准折算成 1h / 156h 解锁门，
  //     那个 192.9h 是错的（把每个节点只算了一级、漏乘等级）。科技节点时间接入 1 代
  //     公式后实测全树 1915h ≈ 79.8 天，与 1 代主树 2226h 同量级，折算依据不复存在，
  //     故时长与解锁门**回到 1 代原值**：
  //     · 首级 12h（CYCLE_RESEARCH baseDurationHours）、×1.1/级、无上限
  //     · 解锁门 1800h（CYCLE_RESEARCH_UNLOCK_HOURS）
  //     唯一保留的本作值：星币。1 代研究不花星币（只花时间），本作研究花星币（自创门禁），
  //     循环若不收费就是零成本无限研究；按本作既有节点约 5 星币/秒。
  //     ⚠️ 由此首级循环星币 = 12h × 5 = 216,000（旧值 18,000），是「时长回到 1 代」的直接后果。
  //
  //  bonus 键直接复用引擎既有乘区（不做第二套）：
  //    allWeapon → researchWeaponMult / allWeaponMult
  //    tierHp    → tierHpMult
  //    allMfg    → allMfgMult
  //    archEff   → 考古效率（与考古科技同组）
  //    fuelEff   → fuelMult（负号语义：per 为负 → 减耗）
  // ================================================================
  const CYCLE_BASE_SEC = 12 * 3600;       // 第 1 级耗时（1 代 baseDurationHours 12）
  const CYCLE_GROWTH = 1.1;               // 每级递增倍率（1 代 CYCLE_RESEARCH_GROWTH）
  const CYCLE_UNLOCK_SEC = 1800 * 3600;   // 累计科研时长解锁门（1 代 CYCLE_RESEARCH_UNLOCK_HOURS）
  const CYCLE_CREDITS_PER_SEC = 5;        // 星币 / 秒（本作研究门禁的既有量级）

  const CYCLE = [
    { id: "cycle_weapon",      name: "循环武器研究", icon: "⚡", bonusKey: "allWeapon", per: 0.005,
      effect: "全武器伤害 +0.5% / 级" },
    { id: "cycle_defense",     name: "循环防御研究", icon: "◈", bonusKey: "tierHp",    per: 0.005,
      effect: "舰船三围容量 +0.5% / 级" },
    { id: "cycle_industry",    name: "循环工业研究", icon: "⚙", bonusKey: "allMfg",    per: 0.005,
      effect: "制造效率 +0.5% / 级" },
    { id: "cycle_exploration", name: "循环探索研究", icon: "⌁", bonusKey: "archEff",   per: 0.005,
      effect: "考古效率 +0.5% / 级" },
    { id: "cycle_logistics",   name: "循环后勤研究", icon: "◌", bonusKey: "fuelEff",   per: 0.005,
      effect: "燃料消耗 -0.5% / 级" },
  ];

  function cycleById(id) { return CYCLE.find(c => c.id === id) || null; }
  // 目标等级耗时：base × 1.1^(level-1)（1 代 getCycleResearchDuration 逐值同式）
  function cycleDurationSec(id, level) {
    const it = cycleById(id);
    const n = Math.max(1, Math.floor(Number(level) || 1));
    if (!it) return 0;
    return CYCLE_BASE_SEC * Math.pow(CYCLE_GROWTH, n - 1);
  }
  // 目标等级星币：与时长同曲线（本作自创门禁，见上方 ③）
  function cycleCostOf(id, level) {
    return Math.round(cycleDurationSec(id, level) * CYCLE_CREDITS_PER_SEC);
  }

  function byId(id) { return NODES.find(n => n.id === id) || null; }
  function all() { return NODES.slice(); }
  function byCat(cat) { return NODES.filter(n => n.cat === cat); }
  function maxLevelOf(node) { return (node && node.maxLevel > 0) ? node.maxLevel : 1; }
  function isSingle(node) { return maxLevelOf(node) === 1; }
  // 前置是否全满足（lv 由调用方给出 getLevel(id) 函数，避免数据层依赖 state）
  function prereqOk(node, getLevel) {
    return (node.requires || []).every(r => (getLevel(r.id) || 0) >= (r.level || 1));
  }

  return {
    NODES, BASE_SQUAD_CAP, CAT_CN,
    LINES, lineOf, lineDef, lineUnlockOf, LINE_UNLOCKS, tierOf, layerOf, LINE_BY_CAT, LINE_OVERRIDE,
    COMBAT_TREES, combatTreeOf, combatTreeKeysOf,
    TIME_MODEL, rankOf, UNIT: TIME_MODEL.UNIT, LEVEL_WEIGHTS: TIME_MODEL.LEVEL_WEIGHTS,
    CYCLE, CYCLE_BASE_SEC, CYCLE_GROWTH, CYCLE_UNLOCK_SEC, CYCLE_CREDITS_PER_SEC,
    cycleById, cycleDurationSec, cycleCostOf,
    byId, all, byCat, maxLevelOf, isSingle, prereqOk,
  };
});
