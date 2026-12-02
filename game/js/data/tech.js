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
//   cat      分类（combat / industry / exploration / logistics …），**同时决定科技树列号**
//   maxLevel 最高等级（1 = 单级节点，边「单级」徽章；>1 在方块内画等级 pip）
//   requires 前置 [{id, level}]，空数组 = 无前置
//   cost     星币花费（1 代研究不花星币只花时间；本作无科研工时货币，故用星币做门槛）
//   sec      研究时长（秒，真实时间，离线同样推进）
//   bonus    { squadCap: n } = **每级**给同一据点增加的派遣上限（容量 = BASE + Σ bonus×当前级）
//   effects  每级效果文案（数组下标 = 等级-1），详情面板逐行列出、已获得/下一级上色
//   desc     说明
//
// ⚠️ 数值（cost / sec）全部是**提议值**，待试玩标定，不是最终数值。
// ⚠️ xp 例外：2026-11-08 已按「研究时长分档」定稿（1 代科技树无「完成给技能经验」链路，
//    无真值可搬，故由本作定稿）：1,800s→40 / 2,700s→50 / 3,600s→60 / 7,200s→120。
//    唯一反例 bounty_1（3,600s 却给 30min 档的 40）修正为 60，全树 840→900 xp，量级不变。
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
  // 多树分区（2026-11-29）：照 1 代 contentPack 的「同画布分区」做法 ——
  // 1 代把主研究树 / 军团 / 深空开拓 / 发明各排成独立 Y 区，每区带区域标题、
  // 区内再分列、跨区不画连线（shell-render.js:3560-3579）。
  // 本作沿用同一结构：主研究树（main）+ 发明树（invention）。
  // 以后再加分支（例如军团 / 星图线）时，只需往 PACKS 里加一项 + 给出该区的列定义，
  // 不要往主树里硬塞分类列 —— 这正是 1 代避免混乱的做法。
  // ----------------------------------------------------------------
  const PACKS = [
    { key: "main", label: "主研究树", code: "MAIN", color: "#0d1c24", desc: "战斗 / 工业 / 后勤 / 泰坦 —— 舰队与基地的通用成长线" },
    { key: "invention", label: "发明树", code: "INVENTION", color: "#2a1f38", desc: "三支柱：改装件强化 / 蓝图效率 / 芯片解码 —— 科研舱的全部产出" },
  ];

  // 主研究树的列（1 代用「时代 era」分列，本作用「分类」分列，其余布局/连线算法完全同构）。
  // 列顺序 = 屏幕从左到右；color 是列头条的底色（1 代也是每列一个色块）。
  const COLS = [
    { cat: "foundation", label: "基础", code: "FOUNDATION", color: "#23323a" },
    { cat: "combat", label: "战斗", code: "COMBAT", color: "#4a2430" },
    { cat: "industry", label: "工业", code: "INDUSTRY", color: "#4a3a22" },
    { cat: "logistics", label: "后勤", code: "LOGISTICS", color: "#1f3d4a" },
    // ④ 泰坦子系统（2026-11-10）：泰坦专属研究支线，解锁泰坦制造链各级门禁
    { cat: "titan", label: "泰坦", code: "TITAN", color: "#3a2a4a" },
  ];

  // 发明树的列（照 1 代：分支区内部仍按时代 era 分层，era 0 在左、era 4 在右）
  const INV_COLS = [
    { era: 0, label: "基础", code: "ERA I", color: "#2a1f38" },
    { era: 1, label: "应用", code: "ERA II", color: "#332644" },
    { era: 2, label: "工程", code: "ERA III", color: "#3b2c50" },
    { era: 3, label: "尖端", code: "ERA IV", color: "#43325c" },
    { era: 4, label: "集成", code: "ERA V", color: "#4b3868" },
  ];

  const NODES = [
    {
      id: "combat_squad_1",
      name: "战斗编制 I",
      cat: "combat",
      maxLevel: 1,
      requires: [],
      cost: { credits: 6000 },
      sec: 30 * 60,
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档 40 / 级，与增强剂同量级
      bonus: { squadCap: 1 },
      effects: ["同一据点可同时派遣 2 名成员。"],
      desc: "为剿匪小队配一名副手。两人可以互相掩护，也让据点能在同一轮里多打一发齐射。",
    },
    {
      id: "combat_squad_2",
      name: "战斗编制 II",
      cat: "combat",
      maxLevel: 1,
      requires: [{ id: "combat_squad_1", level: 1 }],
      cost: { credits: 36000 },
      sec: 2 * 3600,
      xp: 120,                   // 本作定稿值 2026-11-08：2 h 档 120，单节点最高
      bonus: { squadCap: 1 },
      effects: ["同一据点可同时派遣 3 名成员。"],
      desc: "把小队扩到满员三船。三船齐射的收益不是线性的：编队越厚，越能顶住精英据点的第一轮爆发。",
    },

    // —— 以下 6 个节点是方案 A 新增乘区。bonus 字段即引擎消费的乘区键 ——
    //    命中（加性，独立于指挥塔的命中加成）、剿匪赏金（唯一赏金源，不接精通点死代码）
    {
      id: "combat_aim",
      name: "精准瞄准",
      cat: "combat",
      maxLevel: 3,
      requires: [{ id: "combat_squad_1", level: 1 }],
      cost: { credits: 12000 },
      sec: 30 * 60,
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档，每级 40
      bonus: { hitAdd: 3 },
      effects: ["命中 +3", "命中 +6（累计）", "命中 +9（累计）"],
      desc: "校准瞄具与弹道计算机，让每一发都更可能咬住目标。与指挥塔的全局命中加成叠加（不同乘区，非双源）。",
    },
    {
      id: "bounty_1",
      name: "战利品协议",
      cat: "combat",
      maxLevel: 3,
      requires: [{ id: "combat_squad_1", level: 1 }],
      cost: { credits: 18000 },
      sec: 60 * 60,
      xp: 60,                    // 本作定稿值 2026-11-08：60 min 档 60 / 级（原 40，全树唯一反例）
      bonus: { bountyMult: 0.10 },
      effects: ["剿匪星币赏金 +10%", "赏金 +20%（累计）", "赏金 +30%（累计）"],
      desc: "与据点谈妥分成、优化战利品处置流程。本作剿匪赏金的**唯一**乘区来源（精通点的赏金节点已弃用，不在此重复接线）。",
    },

    //    冶炼产出（仅 smelt 队列）、制造耗时（仅 manufacture 队列，与精通点·工业调度的独立乘区叠加）
    {
      id: "smelt_1",
      name: "精炼工艺",
      cat: "industry",
      maxLevel: 3,
      requires: [],
      cost: { credits: 9000 },
      sec: 30 * 60,
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档，每级 40
      bonus: { smeltYield: 0.08 },
      effects: ["冶炼产出 +8%", "产出 +16%（累计）", "产出 +24%（累计）"],
      desc: "更好的坩埚与溶剂配比，让每炉矿材多炼出一点金属。只作用于冶炼队列。",
    },
    {
      id: "manu_1",
      name: "柔性产线",
      cat: "industry",
      maxLevel: 2,
      requires: [],
      cost: { credits: 15000 },
      sec: 45 * 60,
      xp: 50,                    // 本作定稿值 2026-11-08：45 min 档，每级 50
      bonus: { manuSpeed: 0.05 },
      effects: ["制造耗时 -5%", "耗时 -10%（累计）"],
      desc: "模块化工位与并行调度，压缩装备制造（总装/部件）的工时。与精通点·工业调度是两条独立耗时乘区。",
    },

    //    跳数惩罚（在精通点·航线优化之后再减，最低地板 0.05）、燃料（跃迁消耗乘区）
    {
      id: "hop_1",
      name: "航线优化",
      cat: "logistics",
      maxLevel: 3,
      requires: [],
      cost: { credits: 8000 },
      sec: 30 * 60,
      xp: 40,                    // 本作定稿值 2026-11-08：30 min 档，每级 40
      bonus: { hopReduce: 0.02 },
      effects: ["每跳距离惩罚 -2pp", "惩罚 -4pp（累计）", "惩罚 -6pp（累计）"],
      desc: "预计算捷径与中继点，削弱远程派遣的物流衰减。在精通点·航线优化的基础上再减（两条独立减项，非重复逻辑）。",
    },
    {
      id: "fuel_1",
      name: "跃迁增效",
      cat: "logistics",
      maxLevel: 2,
      requires: [],
      cost: { credits: 12000 },
      sec: 45 * 60,
      xp: 50,                    // 本作定稿值 2026-11-08：45 min 档，每级 50
      bonus: { fuelEff: 0.08 },
      effects: ["跃迁消耗 -8%", "消耗 -16%（累计）"],
      desc: "回收跃迁余辉、优化曲速包络，让每次跃迁少喝一口燃料。",
    },
    // ★ 2026-11-27 行星财政管理：1 代 research.js:281 planfin 逐值（每级 -1.8%，5 级 -9%）。
    //   前置 dataan@1 照 1 代 research.js:282（本作 dataan 已于 11-30 补入 foundation 列）。
    //   cost/sec 为本作提议值（待标定）。消费点现成：sites.js renewCostOf 已走 Tech.bonusSum(state,"planCost")。
    //   另作考古协议 autosell/autoconv 的前置（1 代要求 planfin@4）。
    {
      id: "planfin",
      name: "行星财政管理",
      cat: "logistics",
      maxLevel: 5,
      requires: [{ id: "dataan", level: 1 }],
      cost: { credits: 10000 },
      sec: 45 * 60,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      xp: 50,                    // 45 min 档，每级 50（全树定稿分档）
      bonus: { planCost: 0.018 },
      effects: [
        "行星基地维护费 -1.8%",
        "维护费 -3.6%（累计）",
        "维护费 -5.4%（累计）",
        "维护费 -7.2%（累计）",
        "维护费 -9%（累计）",
      ],
      desc: "统筹行星基地的进销账目，按级降低采集装置的续期费用；也是文物自动出售/兑换的前置。",
    },

    // ===== 考古支线（2026-11-27 S4）：1 代 research.js 的 arch / signal / deeparch /
    //   backlash / probe / dataarch / autosell / autoconv 逐值搬。1 代 cat=exploration/protocol，
    //   本作无这两列 → 统一归 logistics（不新增列，避免改 UI 布局；planfin 同列）。
    //   cost/sec 为本作提议值待标定；xp 按 45min→50 / 60min→60 档。
    {
      id: "arch", name: "遗迹分析效率", cat: "logistics", maxLevel: 5, requires: [{ id: "syseng", level: 1 }],
      cost: { credits: 9000 }, sec: 45 * 60, xp: 50,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      bonus: { archEff: 0.012 },
      effects: ["考古效率 +1.2%", "效率 +2.4%（累计）", "效率 +3.6%（累计）", "效率 +4.8%（累计）", "效率 +6%（累计）"],
      desc: "提升遗址解析速度；与深层解析同乘区相加。",
    },
    {
      id: "deeparch", name: "深层遗迹解析", cat: "logistics", maxLevel: 5, requires: [{ id: "arch", level: 5 }],
      cost: { credits: 18000 }, sec: 60 * 60, xp: 60,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      bonus: { archEff: 0.024 },
      effects: ["考古效率 +2.4%", "效率 +4.8%（累计）", "效率 +7.2%（累计）", "效率 +9.6%（累计）", "效率 +12%（累计）"],
      desc: "深层遗迹的高密度数据结构解析，大幅压缩考古周期。",
    },
    {
      id: "signal", name: "信号解析", cat: "logistics", maxLevel: 5, requires: [{ id: "dataan", level: 1 }],
      cost: { credits: 8000 }, sec: 45 * 60, xp: 50,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      bonus: { archSuccess: 0.006 },
      effects: ["考古成功率 +0.6pp", "成功率 +1.2pp（累计）", "+1.8pp", "+2.4pp", "+3pp"],
      desc: "提高信号解码准确率，直接抬升遗址解析成功率。",
    },
    {
      id: "backlash", name: "反冲隔离", cat: "logistics", maxLevel: 5, requires: [{ id: "matsci", level: 1 }],
      cost: { credits: 8000 }, sec: 45 * 60, xp: 50,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      bonus: { backlash: 0.012 },
      effects: ["反噬伤害 -1.2%", "伤害 -2.4%（累计）", "-3.6%", "-4.8%", "-6%"],
      desc: "降低遗迹反噬对舰体的破坏性。",
    },
    {
      id: "probe", name: "探针经济学", cat: "logistics", maxLevel: 5, requires: [{ id: "signal", level: 2 }],
      cost: { credits: 12000 }, sec: 60 * 60, xp: 60,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      bonus: { probe: 0.012 },
      effects: ["探针消耗 -1.2%", "消耗 -2.4%（累计）", "-3.6%", "-4.8%", "-6%"],
      desc: "优化探针使用，每周期攒下的小数节省会累计到免扣一整支。",
    },
    {
      id: "dataarch", name: "数据归档", cat: "logistics", maxLevel: 5, requires: [{ id: "signal", level: 3 }, { id: "probe", level: 3 }],
      cost: { credits: 20000 }, sec: 60 * 60, xp: 60,
      secByLevel: [1977.79,5933.36,17800.08,53400.25,160200.76],
      bonus: { archExp: 0.012 },
      effects: ["考古经验 +1.2%", "经验 +2.4%（累计）", "+3.6%", "+4.8%", "+6%"],
      desc: "优化考古数据的存储与分析效率；也是文物自动协议的前置。",
    },
    {
      id: "autosell", name: "文物自动出售协议", cat: "logistics", maxLevel: 1,
      requires: [{ id: "dataarch", level: 4 }, { id: "planfin", level: 4 }],
      cost: { credits: 24000 }, sec: 45 * 60, xp: 50,
      secByLevel: [5493.85],
      bonus: {},
      effects: ["解锁自动出售协议"],
      desc: "研究后可在考古面板开启：每次成功周期自动把普通/独特文物换成星币。校准基体永不自动处理。",
    },
    {
      id: "autoconv", name: "文物自动兑换协议", cat: "logistics", maxLevel: 1,
      requires: [{ id: "dataarch", level: 5 }, { id: "planfin", level: 4 }],
      cost: { credits: 30000 }, sec: 60 * 60, xp: 60,
      secByLevel: [5493.85],
      bonus: {},
      effects: ["解锁自动兑换协议"],
      desc: "研究后可在考古面板开启：每次成功周期自动把功勋信标换成功勋。",
    },

    // ===== ④ 泰坦子系统（2026-11-10）：8 研究节点，门禁泰坦制造链 =====
    // 基础 4（无前置或仅 titan_materials）→ 进阶 4（需基础分支）。
    // requiresTech 字段由 recipes.js / ships.js 引用，production.js enqueue/buildShip 校验。
    // bonus 用引擎活字段（manuSpeed/smeltYield），无死数据。数值均为提议值待标定。
    {
      id: "titan_materials",
      name: "泰坦材料学",
      cat: "titan",
      maxLevel: 1,
      requires: [],
      cost: { credits: 200000 },
      sec: 3 * 3600,
      xp: 60,
      bonus: { manuSpeed: 0.02 },
      effects: ["解锁泰坦部件制造许可"],
      desc: "掌握星骸钛晶与相位铱核的锻造前处理，开放 9 种泰坦部件的制造许可。",
    },
    {
      id: "titan_metallurgy",
      name: "泰坦冶金学",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_materials", level: 1 }],
      cost: { credits: 320000 },
      sec: 4 * 3600,
      xp: 60,
      bonus: { smeltYield: 0.05 },
      effects: ["泰坦合金冶炼产出 +5%", "解锁泰坦合金冶炼"],
      desc: "优化坩埚配比，提升结构/相位/复合三类泰坦合金的精炼产出，并开放合金冶炼配方。",
    },
    {
      id: "titan_structures",
      name: "泰坦结构工程",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_materials", level: 1 }],
      cost: { credits: 320000 },
      sec: 4 * 3600,
      xp: 60,
      bonus: { manuSpeed: 0.02 },
      effects: ["泰坦总装工艺的前置"],
      desc: "研究舰体承载框架的拓扑，为后续 3×3×3 总装打下结构基础。",
    },
    {
      id: "titan_propulsion",
      name: "泰坦推进系统",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_materials", level: 1 }],
      cost: { credits: 320000 },
      sec: 4 * 3600,
      xp: 60,
      bonus: { manuSpeed: 0.02 },
      effects: ["泰坦总装工艺的前置"],
      desc: "解析相位铱核的能量释放特性，研发泰坦级推进与供能架构。",
    },
    {
      id: "titan_assembly",
      name: "泰坦总装工艺",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_structures", level: 1 }, { id: "titan_propulsion", level: 1 }],
      cost: { credits: 600000 },
      sec: 6 * 3600,
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["解锁泰坦 3×3×3 子总成制造许可"],
      desc: "把舰体/武器/核心三类部件合成为子总成，是泰坦整舰组装的前一阶。",
    },
    {
      id: "titan_weapons",
      name: "泰坦武器系统",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_assembly", level: 1 }],
      cost: { credits: 800000 },
      sec: 7 * 3600,
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["泰坦指挥核心的前置"],
      desc: "整合泰坦武器总成与末日武器接口，为指挥核心解锁做准备。",
    },
    {
      id: "titan_shielding",
      name: "泰坦护盾矩阵",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_assembly", level: 1 }],
      cost: { credits: 800000 },
      sec: 7 * 3600,
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["泰坦指挥核心的前置"],
      desc: "布设泰坦级护盾发生器阵列，与武器系统共同解锁指挥核心。",
    },
    {
      id: "titan_command",
      name: "泰坦指挥核心",
      cat: "titan",
      maxLevel: 1,
      requires: [{ id: "titan_weapons", level: 1 }, { id: "titan_shielding", level: 1 }],
      cost: { credits: 1500000 },
      sec: 9 * 3600,
      xp: 120,
      bonus: { manuSpeed: 0.03 },
      effects: ["解锁泰坦整舰制造许可（需同时成立军团、完成星图主线）"],
      desc: "合成泰坦指挥核心，集齐权限后开放渊灭级泰坦的整舰组装。仍须军团成立且星图主线贯通。",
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
    //     卓越概率 +10pp（单级）、催化 3%/级免耗校准基体（满 15%）；
    //     研究加速 +5%/级（满 25%）、矩阵循环 5%/级免耗（满 25%）、
    //     减免扩容 −400 星币/级（满 −1200）、研习精进 经验 ×1.25（单级）。
    // ================================================================
    {
      id: "inv_root",
      name: "发明学基础",
      pack: "invention", cat: "invention", era: 0,
      maxLevel: 1,
      requires: [],
      cost: { credits: 8000 },
      sec: 30 * 60,
      secByLevel: [1318.52],
      xp: 40,
      bonus: null,
      effects: ["解锁发明研究分支（改装件强化）"],
      desc: "建立蓝图发明的理论框架，解锁发明树：改装件强化词条的工艺基础。",
    },
    {
      id: "inv_rig_quality",
      name: "品质精炼",
      pack: "invention", cat: "invention", era: 1,
      maxLevel: 1,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 15000 },
      sec: 45 * 60,
      secByLevel: [2197.54],
      xp: 50,
      bonus: null,
      effects: ["卓越品质概率 +10%"],
      desc: "精炼改装件强化工艺，使产出「卓越」品质的概率 +10%（从普通品质平移过来，优良不变）。",
    },
    {
      id: "inv_rig_theory",
      name: "强化工艺论",
      pack: "invention", cat: "invention", era: 2,
      maxLevel: 5,
      requires: [{ id: "inv_rig_quality", level: 1 }],
      cost: { credits: 30000 },
      sec: 60 * 60,
      secByLevel: [329.63,988.89,2966.68,8900.04,26700.13],
      xp: 60,
      bonus: null,
      effects: ["强化成功率 +2%", "强化成功率 +4%", "强化成功率 +6%", "强化成功率 +8%", "强化成功率 +10%"],
      desc: "每级提升改装件强化基础成功率 +2%（满 5 级 +10%）。",
    },
    {
      id: "inv_rig_focus",
      name: "焦点锁定",
      pack: "invention", cat: "invention", era: 3,
      maxLevel: 5,
      requires: [{ id: "inv_rig_theory", level: 3 }],
      cost: { credits: 45000 },
      sec: 60 * 60,
      secByLevel: [329.63,988.89,2966.68,8900.04,26700.13],
      xp: 60,
      bonus: null,
      effects: ["焦点命中 +2%", "焦点命中 +4%", "焦点命中 +6%", "焦点命中 +8%", "焦点命中 +10%"],
      desc: "每级提升改装件强化焦点命中率 +2%（满 5 级 +10%），更易命中玩家指定的词条系列。",
    },
    {
      id: "inv_rig_catalyst",
      name: "催化增效",
      pack: "invention", cat: "invention", era: 4,
      maxLevel: 5,
      requires: [{ id: "inv_rig_focus", level: 3 }],
      cost: { credits: 60000 },
      sec: 2 * 3600,
      secByLevel: [329.63,988.89,2966.68,8900.04,26700.13],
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
      pack: "invention", cat: "invention", era: 1,
      maxLevel: 5,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 18000 },
      sec: 45 * 60,
      secByLevel: [329.63,988.89,2966.68,8900.04,26700.13],
      xp: 50,
      bonus: null,
      effects: ["解码额外产出概率 +1%", "解码额外产出概率 +2%", "解码额外产出概率 +3%", "解码额外产出概率 +4%", "解码额外产出概率 +5%"],
      desc: "每级解码时 +1% 概率触发双生效应：额外再消耗 1 片「未知的潜能芯片」并多得 1 份奖励（满 5 级 5%）。存量不足时自动跳过，绝不凭空造片。",
    },
    {
      id: "inv_dec_bulk",
      name: "批量解码",
      pack: "invention", cat: "invention", era: 1,
      maxLevel: 3,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 20000 },
      sec: 45 * 60,
      secByLevel: [879.02,2637.05,7911.15],
      xp: 50,
      bonus: null,
      effects: ["单次批量上限 ×5", "单次批量上限 ×10", "单次批量上限 ×25（解锁自动解码协议）"],
      desc: "解锁「全部解码」：一次清空持有的「未知的潜能芯片」。每级提升单次批量上限 5 / 10 / 25 片；满 3 级解锁「自动解码协议」。",
    },
    {
      id: "inv_dec_auto",
      name: "自动解码协议",
      pack: "invention", cat: "invention", era: 2,
      maxLevel: 1,
      requires: [{ id: "inv_dec_bulk", level: 3 }],
      cost: { credits: 40000 },
      sec: 90 * 60,
      secByLevel: [5493.85],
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
      pack: "invention", cat: "invention", era: 1,
      maxLevel: 5,
      requires: [{ id: "inv_root", level: 1 }],
      cost: { credits: 18000 },
      sec: 45 * 60,
      secByLevel: [329.63,988.89,2966.68,8900.04,26700.13],
      xp: 50,
      bonus: null,
      effects: ["实验室速度 +5%", "实验室速度 +10%", "实验室速度 +15%", "实验室速度 +20%", "实验室速度 +25%"],
      desc: "每级提升蓝图实验室速度 +5%（满 5 级 +25%），单循环耗时按 ÷(1+加成) 下降；对已入队未跑完的循环同样即时生效。",
    },
    {
      id: "inv_lab_matrix",
      name: "矩阵循环",
      pack: "invention", cat: "invention", era: 2,
      maxLevel: 5,
      requires: [{ id: "inv_lab_speed", level: 3 }],
      cost: { credits: 32000 },
      sec: 60 * 60,
      secByLevel: [329.63,988.89,2966.68,8900.04,26700.13],
      xp: 60,
      bonus: null,
      effects: ["5% 几率免耗改装图纸", "10% 几率免耗改装图纸", "15% 几率免耗改装图纸", "20% 几率免耗改装图纸", "25% 几率免耗改装图纸"],
      desc: "每级蓝图循环有 5% 概率不消耗「改装图纸」（满 5 级 25%）；星币照常扣除，循环数照常累计。逐批确定性掷骰，在线 / 离线结果一致。",
    },
    {
      id: "inv_lab_reduce",
      name: "减免扩容",
      pack: "invention", cat: "invention", era: 2,
      maxLevel: 3,
      requires: [{ id: "inv_lab_speed", level: 3 }],
      cost: { credits: 24000 },
      sec: 60 * 60,
      secByLevel: [879.02,2637.05,7911.15],
      xp: 60,
      bonus: null,
      effects: ["星币 / 循环 −400", "星币 / 循环 −800", "星币 / 循环 −1200"],
      desc: "每级降低蓝图循环消耗的星币 −400（满 3 级 −1200，下限 0）。门槛判定按减免后的金额计。",
    },
    {
      id: "inv_lab_xp",
      name: "研习精进",
      pack: "invention", cat: "invention", era: 3,
      maxLevel: 1,
      requires: [{ id: "inv_lab_matrix", level: 3 }, { id: "inv_lab_reduce", level: 3 }],
      cost: { credits: 70000 },
      sec: 2.5 * 3600,
      secByLevel: [5493.85],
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
      cost: { credits: 8000 }, sec: 1318.52, secByLevel: [1318.52], xp: 40,
      bonus: { allMining: 0.02 },
      effects: ["所有采集效率 +2%"],
      desc: "基础工程方法论，为所有科技领域提供理论支撑。",
    },
    {
      id: "matsci", name: "材料科学", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, sec: 1318.52, secByLevel: [1318.52], xp: 40,
      bonus: { allMfg: 0.02 },
      effects: ["所有制造效率 +2%"],
      desc: "研究材料的微观结构与宏观性能。",
    },
    {
      id: "dataan", name: "数据分析", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, sec: 1318.52, secByLevel: [1318.52], xp: 40,
      bonus: { allWeapon: 0.02 },
      effects: ["全武器伤害 +2%"],
      desc: "大规模数据处理与模式识别技术。",
    },
    {
      id: "autocon", name: "自动控制", cat: "foundation", maxLevel: 1, requires: [],
      cost: { credits: 8000 }, sec: 1318.52, secByLevel: [1318.52], xp: 40,
      bonus: { archEff: 0.02 },
      effects: ["考古效率 +2%"],
      desc: "自动化系统与反馈控制理论。与遗迹分析效率同乘区相加。",
    },

    // 战斗层：1 代 combat/firectrl/defense/repair rank 1.1 五级。
    {
      id: "combat_theory", name: "作战理论", cat: "combat", maxLevel: 5, requires: [{ id: "syseng", level: 1 }, { id: "matsci", level: 1 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { combatExp: 0.012 },
      effects: ["战斗经验 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "提升战斗经验获取效率；作用于四门战斗技能（含电容管理）。",
    },
    {
      id: "firectrl", name: "火控预测", cat: "combat", maxLevel: 5, requires: [{ id: "combat_theory", level: 2 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { weaponDmg: 0.006 },
      effects: ["武器伤害 +0.6%", "+1.2%", "+1.8%", "+2.4%", "+3%"],
      desc: "提高武器命中预测精度；按 1 代真值作用于伤害（group=weaponDmg）。",
    },
    {
      id: "defense_engineering", name: "防御工程", cat: "combat", maxLevel: 5, requires: [{ id: "combat_theory", level: 2 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { tierHp: 0.006 },
      effects: ["舰船三围容量 +0.6%", "+1.2%", "+1.8%", "+2.4%", "+3%"],
      desc: "增强舰船综合防御能力。按项目铁律：容量不是减伤。",
    },
    {
      id: "battlefield_repair", name: "战场维修理论", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { repair: 0.012 },
      effects: ["主动维修效率 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "提升主动维修效率，与装备/舰船维修乘区平行叠加。",
    },

    // 战斗专精层（2026-11-30 补全）：1 代 research.js:215-270 七个节点逐值，
    //   时长同为 rank 1.1 五级曲线；bonus 组名与 1 代 COMBAT_RESEARCH_GROUPS
    //   （selectors.js:2457-2471）一致：伤害按武器类型、容量按层，tactical 同时进两边。
    {
      id: "laser_spec", name: "激光物理", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { laserDmg: 0.012 },
      effects: ["激光伤害 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "研究激光武器能量输出；与全武器伤害、火控预测同组相加。",
    },
    {
      id: "missile_spec", name: "导弹动力学", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { missileDmg: 0.012 },
      effects: ["导弹伤害 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "优化导弹飞行与制导；与全武器伤害、火控预测同组相加。",
    },
    {
      id: "proj_spec", name: "射弹弹道学", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { projDmg: 0.012 },
      effects: ["射弹伤害 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "改进射弹武器的弹道特性；本作火炮沿用 1 代 projDmg 组。",
    },
    {
      id: "shield_spec", name: "护盾谐振", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { shield: 0.012 },
      effects: ["护盾容量 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "优化护盾发生器频率；只加护盾层，与防御工程同组相加，不是减伤。",
    },
    {
      id: "armor_spec", name: "装甲复合材料", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { armor: 0.012 },
      effects: ["装甲容量 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "研发新型装甲合金；只加装甲层，与防御工程同组相加，不是减伤。",
    },
    {
      id: "structure_spec", name: "结构应力控制", cat: "combat", maxLevel: 5, requires: [{ id: "defense_engineering", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { structure: 0.012 },
      effects: ["结构容量 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "改进舰船骨架结构；只加结构层，与防御工程同组相加，不是减伤。",
    },
    {
      id: "tactical", name: "综合战术模型", cat: "combat", maxLevel: 5, requires: [{ id: "firectrl", level: 3 }, { id: "defense_engineering", level: 3 }],
      cost: { credits: 12000 }, sec: 2417.3,
      secByLevel: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93], xp: 50,
      bonus: { tactical: 0.003 },
      effects: ["伤害与三层生命 +0.3%", "+0.6%", "+0.9%", "+1.2%", "+1.5%"],
      desc: "火控与防御的交叉研究；同一组加成同时进武器伤害与三层容量。",
    },

    // 工业层（合并版）：1 代 8 节点 → 3 节点。mining_all 合并 mine+gas；
    //   prod_all 合并 boostereng+shipcomp+shipasm（本作 smelt_1/manu_1 顶替原 smelt/equipeng）。
    //   时长取 rank 1.0 五级曲线；加成为「两路相加」故每路增量沿用 1 代 1.2%。
    //   前置按 1 代映射取并集：mining_all ← syseng@1 + matsci@1（mine/gas 各自的根）；
    //   prod_all ← dataan@1 + mine@3(→mining_all@3) + smelt@3(→smelt_1@3)；
    //   reclaim ← smelt@3(→smelt_1@3) + equipeng@3(→manu_1 满级 2)。
    {
      id: "mining_all", name: "采矿学", cat: "industry", maxLevel: 5, requires: [{ id: "syseng", level: 1 }, { id: "matsci", level: 1 }],
      cost: { credits: 14000 }, sec: 2197.54,
      secByLevel: [2197.54, 6592.62, 19777.87, 59333.62, 178000.85], xp: 50,
      bonus: { mining: 0.012, gas: 0.012 },
      effects: ["采矿/采气效率 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "合并 1 代「采矿理论」「气云动力学」：矿与气两条采集线同步提升。",
    },
    {
      id: "prod_all", name: "生产工程", cat: "industry", maxLevel: 5, requires: [{ id: "dataan", level: 1 }, { id: "mining_all", level: 3 }, { id: "smelt_1", level: 3 }],
      cost: { credits: 16000 }, sec: 2197.54,
      secByLevel: [2197.54, 6592.62, 19777.87, 59333.62, 178000.85], xp: 50,
      bonus: { booster: 0.012, shipComp: 0.012, shipAsm: 0.012 },
      effects: ["增强剂/部件/总装制造速度 +1.2%", "+2.4%", "+3.6%", "+4.8%", "+6%"],
      desc: "合并 1 代「增强剂工程理论」「舰船组件工程」「舰船装配工程」。",
    },
    {
      id: "reclaim", name: "拆解回收工程", cat: "industry", maxLevel: 5, requires: [{ id: "smelt_1", level: 3 }, { id: "manu_1", level: 2 }],
      cost: { credits: 14000 }, sec: 2197.54,
      secByLevel: [2197.54, 6592.62, 19777.87, 59333.62, 178000.85], xp: 50,
      bonus: { reclaim: 0.01 },
      effects: ["拆解回收率 +1%", "+2%", "+3%", "+4%", "+5%"],
      desc: "优化残骸与组件的逆向拆解工艺，在冶炼技能决定的回收率上按每级 +1 个百分点叠加，合计封顶 100%。",
    },

    // 后勤层：1 代 englog/planind rank 0.9 五级 + planauto 单级解锁。
    //   前置按 1 代映射：englog 原 syseng@1+fuellog@2，本作无维护燃料节点 → 仅留 syseng@1；
    //   planauto 原 planfin@5+planind@5+fuellog@4+autocon@1，缺 fuellog → 保留其余三项。
    {
      id: "englog", name: "工程统筹", cat: "logistics", maxLevel: 5, requires: [{ id: "syseng", level: 1 }],
      cost: { credits: 14000 }, sec: 1977.79,
      secByLevel: [1977.79, 5933.36, 17800.08, 53400.25, 160200.76], xp: 50,
      bonus: { build: 0.018 },
      effects: ["空间站建造效率 +1.8%", "+3.6%", "+5.4%", "+7.2%", "+9%"],
      desc: "提高空间站建设工程效率，作用于舰基模块/舰船/强化的建造队列。",
    },
    {
      id: "planind", name: "行星工业管理", cat: "logistics", maxLevel: 5, requires: [{ id: "planfin", level: 2 }],
      cost: { credits: 14000 }, sec: 1977.79,
      secByLevel: [1977.79, 5933.36, 17800.08, 53400.25, 160200.76], xp: 50,
      bonus: { planProd: 0.018 },
      effects: ["行星基地生产效率 +1.8%", "+3.6%", "+5.4%", "+7.2%", "+9%"],
      desc: "提高行星基地采集装置的产率，与芯片/植入体行星乘区平行叠加。",
    },
    {
      id: "planauto", name: "行星维护自动化", cat: "logistics", maxLevel: 1, requires: [{ id: "planfin", level: 5 }, { id: "planind", level: 5 }, { id: "autocon", level: 1 }],
      cost: { credits: 30000 }, sec: 5493.85, secByLevel: [5493.85], xp: 60,
      bonus: {},
      effects: ["解锁行星采集装置自动续费"],
      desc: "研究后可在行星面板开启自动续费（sites.js 已预留解锁钩子）。",
    },

    // ★ 2026-11-30 协议节点补完（1 代 research.js:310-357）：
    //   maxLevel 1 / type 解锁型 / bonus 空 / rank protocol=2.5 → sec 5493.85，逐值照 1 代。
    //   前置映射：1 代 shipcomp/shipasm/boostereng 三节点本作合并为 prod_all（生产工程）；
    //   mine/gas→mining_all、smelt→smelt_1、equipeng→manu_1、
    //   repair→battlefield_repair、combat→combat_theory、backlash→backlash。
    //   本作各前置节点满级低于 1 代 5 级，等级按「本作满级」取（同 reclaim 的 equipeng 处理）。
    {
      id: "intship", name: "一体化造船协议", cat: "logistics", maxLevel: 1,
      requires: [{ id: "prod_all", level: 5 }, { id: "mining_all", level: 5 }, { id: "smelt_1", level: 3 }, { id: "manu_1", level: 2 }],
      cost: { credits: 36000 }, sec: 5493.85, secByLevel: [5493.85], xp: 70,
      bonus: {},
      effects: ["解锁一体化造船：自动补缺件→制造→总装"],
      desc: "研究后可在总装船坞开启：选定舰船与数量，自动计算缺少的部件，依次制造，齐全后自动总装。",
    },
    {
      id: "autoenh", name: "自动强化协议", cat: "logistics", maxLevel: 1,
      requires: [{ id: "prod_all", level: 5 }, { id: "mining_all", level: 5 }, { id: "smelt_1", level: 3 }, { id: "manu_1", level: 2 }],
      cost: { credits: 38000 }, sec: 5493.85, secByLevel: [5493.85], xp: 70,
      bonus: {},
      effects: ["解锁自动强化：一键连续强化到材料耗尽"],
      desc: "研究后可在强化页开启：消费仓库已有材料，对选定成员自动连续执行舰船强化，直到材料不足或达到次数上限。",
    },
    {
      id: "autorepair", name: "野外自动维修协议", cat: "logistics", maxLevel: 1,
      requires: [{ id: "backlash", level: 5 }, { id: "battlefield_repair", level: 5 }, { id: "combat_theory", level: 4 }],
      cost: { credits: 32000 }, sec: 5493.85, secByLevel: [5493.85], xp: 70,
      bonus: {},
      effects: ["解锁野外自动维修：考古反噬后自动修复三防"],
      desc: "研究后可在舰队面板开启：考古失败但未毁舰时，用舰上维修器当场修复护盾/装甲/结构（燃料已在装船时按维修器预付，不重复扣）。",
    },
    // ★ 2026-12-01 委托席位（势力声望系统配套）：任务板容量 1 → 2 → 3。
    //   口径：每势力每 30 分钟补 1 单（data/reputation.js 的 MISSION_CD_MS），板满了就不再累积；
    //   容量只决定「离线/挂机期间最多能囤几单」，不提高每小时声望上限（上限由 CD 决定）。
    //   所以这两个节点是**给不在线的人补收益**，不是给在线猛刷的人加速。
    {
      id: "questslot_1", name: "委托席位 I", cat: "logistics", maxLevel: 1,
      requires: [{ id: "englog", level: 1 }],
      cost: { credits: 9000 }, sec: 1800, secByLevel: [1800], xp: 40,
      bonus: { questSlot: 1 },
      effects: ["所有势力的委托板容量 +1（最多同时挂 2 单）。"],
      desc: "为每个势力增设一个对外窗口，使其委托板能多存一单。挂机或离线期间累积的委托不再溢出。",
    },
    {
      id: "questslot_2", name: "委托席位 II", cat: "logistics", maxLevel: 1,
      requires: [{ id: "questslot_1", level: 1 }],
      cost: { credits: 26000 }, sec: 5400, secByLevel: [5400], xp: 70,
      bonus: { questSlot: 1 },
      effects: ["所有势力的委托板容量再 +1（最多同时挂 3 单）。"],
      desc: "把委托窗口扩成常设办事处，容量再提一档。",
    },
  ];

  const CAT_CN = {
    combat: "战斗", industry: "工业", exploration: "探索", logistics: "后勤", foundation: "基础",
    titan: "泰坦", invention: "发明",
  };

  function byId(id) { return NODES.find(n => n.id === id) || null; }
  function all() { return NODES.slice(); }
  function byCat(cat) { return NODES.filter(n => n.cat === cat); }
  function maxLevelOf(node) { return (node && node.maxLevel > 0) ? node.maxLevel : 1; }
  function isSingle(node) { return maxLevelOf(node) === 1; }
  // 分区键（节点没写 pack → 主研究树；1 代也是 contentPack 缺省即主树）
  function packOf(node) { return (node && node.pack) || "main"; }
  // 某分区的列定义（主树按 cat，发明树按 era）
  function colsOf(pack) { return pack === "invention" ? INV_COLS : COLS; }
  // 区内列号：main 按分类 cat、invention 按时代 era（照 1 代分支区内部按 era 分层）。
  // 找不到 → 该区最后一列，避免节点凭空消失。
  function colOf(node) {
    const pack = packOf(node);
    const cols = colsOf(pack);
    if (pack === "invention") {
      const i = INV_COLS.findIndex(c => c.era === (Number(node && node.era) || 0));
      return i < 0 ? cols.length - 1 : i;
    }
    const i = COLS.findIndex(c => c.cat === (node && node.cat));
    return i < 0 ? cols.length - 1 : i;
  }
  // 前置是否全满足（lv 由调用方给出 getLevel(id) 函数，避免数据层依赖 state）
  function prereqOk(node, getLevel) {
    return (node.requires || []).every(r => (getLevel(r.id) || 0) >= (r.level || 1));
  }

  return {
    NODES, BASE_SQUAD_CAP, COLS, CAT_CN,
    PACKS, INV_COLS, packOf, colsOf,
    byId, all, byCat, maxLevelOf, isSingle, colOf, prereqOk,
  };
});
