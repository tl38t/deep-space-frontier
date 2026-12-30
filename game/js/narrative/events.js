// ================================================================
// 深空星疆 —— Narrative.Events：活动事件库（Layer A 规则事件，零 API）
// ----------------------------------------------------------------
// schema（向后兼容旧字段）：
//   { id, activity, weight, title, lines:[],
//     deltas?: {resKey: ±n}, skillKey?, skill?: n,
//     options?: [ option ],                  // 有 options → 交由玩家选择（进 state.pendingEvents）
//     kind?: "chain", chainOnly?: bool, chain?: { next?: eventId },
//     unique?: string }                      // 唯一组标签：触发即全团占用；失败释放；终点成功永久封死
//   option:
//   { id?, label, require?: { trait?, skill?, min?, res?: {k, qty} }, note?,
//     chance?: 0..1, chanceBonus?: {traitId: +delta},
//     success?: payload, fail?: payload,      // 有 success/fail → 掷一次骰
//     dels?: payload }                        // 无 success/fail → 直接结算（payload = {deltas,skillKey,skill,lines,title}）
//
// 触发点（settle.js）：mine / explore / combat / refine / manufacture / invent / train / logistics。
// 无 options 的事件仍由 settle 直接 applyEvent；有 options / chain 的事件入 state.pendingEvents 等玩家决策。
//
// 2026-10-27 周六重写要点：
//   1. 每个 MVP 工作 ≥3 个事件；
//   2. 加 options 分支（含词条/技能门槛 + 成功率 + 成败不同结果）；
//   3. 加 kind:"chain" 三阶段短战斗任务链（chain_combat_1→2→3）；
//   4. 修复历史 bug：旧 applyEvent 只认 deltas，顶层 skillKey/skill 从未生效（事件只出文案不涨经验）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Narrative = window.NSK.Narrative || {};
    Object.assign(window.NSK.Narrative, mod);
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Narrative = Object.assign(root.NSK.Narrative || {}, mod);
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- 轻量工具（避免 narrative → engine 的加载期依赖）----
  function _Settle() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
  }
  function _Engine() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
  }
  function _Ships() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
  }
  function _Mastery() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
  }
  // 科研工时（12-03）：事件发「N 秒科研工时」走 Tech.addResearchHours 唯一出口，
  // 单位是**秒**（tech.js:277），与广告系统同一条入库路径，不新建计数器。
  function _Tech() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
  }
  // 资源显示名（12-02）：随机奖励抽到 key 后写进文案，玩家要看到「抽到了什么」而不是「随机」。
  function _resName(k) {
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const m = (D && D.Resources && D.Resources.meta) ? D.Resources.meta(k) : null;
    return (m && m.name) ? m.name : k;
  }
  function levelOf(xp) {
    const x = Number(xp) || 0;
    if (x <= 0) return 1;
    return 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }

  const EVENTS = [
    // ================= 采集 mine =================
    { id: "mine_cache", activity: "mine", weight: 10, title: "矿脉伴生发现", lines: ["勘探仪在岩层夹缝里扫到富集矿囊。"], deltas: { fe_ore: 30, ni_ore: 20 } },
    { id: "mine_ups", activity: "mine", weight: 4, title: "手法精进", lines: ["反复作业让采矿动作愈发流畅。"], skillKey: "mining", skill: 60 },
    { id: "mine_gas_pocket", activity: "mine", weight: 3, title: "气囊夹层", lines: ["矿层深处封着一小袋稀有气体，被一并抽出。"], deltas: { he_gas: 12, crude_fullerene: 8 } },
    {
      id: "mine_rich_choice", activity: "mine", weight: 5, title: "富矿囊 · 取舍",
      lines: ["钻头前方是一处异常富集的矿囊，但顶板不稳，塌方风险肉眼可见。"],
      options: [
        { label: "冒险深挖（有塌方风险）", chance: 0.6, chanceBonus: { vein_guide: 0.2 },
          success: { deltas: { fe_ore: 120, ni_ore: 60 }, skillKey: "mining", skill: 80, title: "富矿囊 · 满载而归", lines: ["顶板撑住了，满载出矿。"] },
          fail: { skillKey: "mining", skill: 20, title: "富矿囊 · 塌方撤离", lines: ["碎石落下前撤出，只带回少量矿石。"] } },
        { label: "稳妥回收现有矿石（无风险）", dels: { deltas: { fe_ore: 40 }, skillKey: "mining", skill: 30, lines: ["按标准流程收走表层矿，稳妥但不惊艳。"] } },
        { label: "凭矿脉直觉直取（需「矿脉直觉」）", require: { trait: "vein_guide" },
          dels: { deltas: { fe_ore: 90, ni_ore: 40 }, skillKey: "mining", skill: 60, lines: ["顺着岩层纹路直取富集核，效率极高。"] } },
      ],
    },

    // ================= 探索 explore =================
    { id: "exp_relic", activity: "explore", weight: 8, title: "遗迹残片", lines: ["扫描到先驱文明的零散造物，或可交付势力。"], deltas: { credits: 500 }, skillKey: "archaeology", skill: 50 },
    { id: "exp_signal", activity: "explore", weight: 6, title: "异常信号", lines: ["截获一段加密广播，破译后是一笔星币转账。"], deltas: { credits: 800 }, skillKey: "gas", skill: 40 },
    { id: "exp_quiet_scan", activity: "explore", weight: 3, title: "乏味航段", lines: ["连续数小时只有背景噪声，倒也积累了不少滤波器参数。"], skillKey: "gas", skill: 30 },
    {
      id: "exp_derelict_choice", activity: "explore", weight: 5, title: "残骸场 · 进与退",
      lines: ["一艘断成两截的旧式运输舰漂在航道边，货舱似乎还有人封存过。"],
      options: [
        { label: "深入残骸搜索", chance: 0.55, chanceBonus: { deep_diver: 0.2 },
          success: { deltas: { bp: 1, credits: 300 }, skillKey: "archaeology", skill: 60, title: "残骸场 · 找到封存货柜", lines: ["切开舱壁，找到一枚解析矩阵和少量货款。"] },
          fail: { skillKey: "gas", skill: 20, title: "残骸场 · 空手而归", lines: ["舱室早被扫空，只留下锈蚀的支架。"] } },
        { label: "标记坐标后撤离（无风险）", dels: { deltas: { credits: 150 }, skillKey: "gas", skill: 20, lines: ["把坐标上报给航道局，换了一笔情报费。"] } },
        { label: "老手拆解（需「遗迹嗅觉」）", require: { trait: "deep_diver" },
          dels: { deltas: { bp: 1 }, skillKey: "archaeology", skill: 80, lines: ["熟门熟路地拆走核心数据模块，提取出一枚解析矩阵。"] } },
      ],
    },
    {
      id: "exp_cache_choice", activity: "explore", weight: 4, title: "遗物箱 · 开与封",
      lines: ["废墟角落里锁着一只未标注的容器，封条还完好。"],
      options: [
        { label: "强行开封", chance: 0.55,
          success: { deltas: { bp: 1, credits: 200 }, skillKey: "archaeology", skill: 60, title: "遗物箱 · 内有乾坤", lines: ["锁扣崩开，里面是一枚解析矩阵和一小笔货款。"] },
          fail: { skillKey: "archaeology", skill: 20, title: "遗物箱 · 徒劳", lines: ["封条下的机括早已锈死，只留下一手划痕。"] } },
        { label: "封存上交（无风险）", dels: { deltas: { credits: 120 }, skillKey: "archaeology", skill: 30, lines: ["按规程封存上报，换了一笔登记费。"] } },
      ],
    },

    // ================= 战斗 combat =================
    { id: "com_win", activity: "combat", weight: 10, title: "巡逻交火", lines: ["小队清剿了一股走私武装，缴获战利品。"], deltas: { credits: 600, lp: 3 } },
    { id: "com_intel", activity: "combat", weight: 5, title: "俘获情报官", lines: ["审讯得到敌方部署，全员战术素养提升。"], skillKey: "missile", skill: 50 },
    { id: "com_skirmish", activity: "combat", weight: 3, title: "零星骚扰", lines: ["海盗试探性打了几个照面就退走，正好练手。"], skillKey: "defense", skill: 40 },
    {
      id: "com_salvage_choice", activity: "combat", weight: 5, title: "战果 · 追与收",
      lines: ["残余敌舰拖着火光逃向碎石带，甲板上还留着未及带走的战利品。"],
      options: [
        { label: "追击残敌", chance: 0.6, chanceBonus: { vet_gunner: 0.15 },
          success: { deltas: { credits: 500, lp: 4 }, skillKey: "combatTurret", skill: 50, title: "战果 · 全歼", lines: ["追上并击毁残敌，缴获额外赏金。"] },
          fail: { skillKey: "defense", skill: 30, title: "战果 · 追之不及", lines: ["残敌跃迁逃脱，小队只带回少量战利品。"] } },
        { label: "回收残骸（无风险）", dels: { deltas: { credits: 250, mx_alloy: 2 }, skillKey: "manufacture", skill: 20, lines: ["拆回可用的结构与部件。"] } },
        { label: "联系黑市销赃（需「销赃能手」）", require: { trait: "black_broker" },
          dels: { deltas: { credits: 800 }, skillKey: "missile", skill: 30, lines: ["黑市不问货源，价格给得很痛快。"] } },
      ],
    },
    {
      id: "com_ambush_choice", activity: "combat", weight: 4, title: "遭遇伏击",
      lines: ["航道两翼的陨石后突然亮起引擎尾焰——是个早就摆好的口袋。"],
      options: [
        { label: "正面强攻", chance: 0.65, chanceBonus: { iron_wall: 0.15 },
          success: { deltas: { credits: 700, lp: 5 }, skillKey: "combatLaser", skill: 50, title: "遭遇伏击 · 正面击穿", lines: ["顶着火力撕开缺口，反把伏击者围歼。"] },
          fail: { skillKey: "defense", skill: 30, title: "遭遇伏击 · 被迫脱离", lines: ["硬扛着撤出交战，没吃到战利品。"] } },
        { label: "绕后突袭（风险更高，收益更大）", chance: 0.5,
          success: { deltas: { credits: 1000, lp: 6 }, skillKey: "missile", skill: 60, title: "遭遇伏击 · 反包围", lines: ["从陨石背面绕出，反把伏击者钉在航道上。"] },
          fail: { skillKey: "defense", skill: 20, title: "遭遇伏击 · 绕行失败", lines: ["绕行路线被预判，只能仓促脱离。"] } },
        { label: "谨慎脱离（无风险）", dels: { skillKey: "defense", skill: 40, lines: ["果断掉头脱离，保存战力。"] } },
      ],
    },
    // ---- 三阶段短战斗链（stage1 进随机池；2/3 仅由上一阶段成功后接续）----
    {
      id: "chain_combat_1", activity: "combat", weight: 3, title: "断链行动 · 一阶段：截获补给线",
      kind: "chain", chain: { next: "chain_combat_2" },
      lines: ["情报显示走私团在三个节点之间用固定航线补给。指挥层决定掐断这条链。"],
      options: [
        { label: "伏击运输队", chance: 0.6, chanceBonus: { vet_gunner: 0.1 },
          success: { deltas: { credits: 400, lp: 2 }, skillKey: "combatLaser", skill: 40, title: "断链行动 · 一阶段完成", lines: ["补给船被截停，货单指向下一处据点。"] },
          fail: { skillKey: "defense", skill: 30, title: "断链行动 · 一阶段失利", lines: ["运输队提前跃迁，线索中断，行动告吹。"] } },
        { label: "放弃行动", dels: { lines: ["指挥部撤销了这次行动。"] } },
      ],
    },
    {
      id: "chain_combat_2", activity: "combat", weight: 3, title: "断链行动 · 二阶段：突入据点",
      kind: "chain", chainOnly: true, chain: { next: "chain_combat_3" },
      lines: ["货单指向一处隐蔽据点。守军不多，但入口只有一个。"],
      options: [
        { label: "强攻入口", chance: 0.55,
          success: { deltas: { credits: 700, lp: 3 }, skillKey: "combatTurret", skill: 50, title: "断链行动 · 二阶段完成", lines: ["据点被攻破，守军溃散。"] },
          fail: { skillKey: "defense", skill: 40, title: "断链行动 · 二阶段受阻", lines: ["入口火力太密，小队被迫退出，行动中止。"] } },
        { label: "施放干扰后突入", chance: 0.7,
          success: { deltas: { credits: 600, lp: 3 }, skillKey: "missile", skill: 50, title: "断链行动 · 二阶段完成", lines: ["干扰弹压下火控，小队贴墙突入。"] },
          fail: { skillKey: "defense", skill: 20, title: "断链行动 · 二阶段受阻", lines: ["干扰未生效，只能撤离。"] } },
      ],
    },
    {
      id: "chain_combat_3", activity: "combat", weight: 3, title: "断链行动 · 三阶段：斩首",
      kind: "chain", chainOnly: true, chain: { next: null },
      lines: ["据点深处是指挥舰的对接舱。走私团头目就在里面。"],
      options: [
        { label: "突入斩首", chance: 0.5, chanceBonus: { war_surgeon: 0.1 },
          success: { deltas: { credits: 2000, lp: 12, bp: 1 }, skillKey: "combatLaser", skill: 80, title: "断链行动 · 完成", lines: ["头目被击毙，整条走私链瓦解。缴获一枚解析矩阵，指挥部发来嘉奖令。"] },
          fail: { deltas: { lp: 2 }, skillKey: "defense", skill: 40, title: "断链行动 · 功亏一篑", lines: ["头目从应急通道逃走，只留下一地残骸。"] } },
      ],
    },

    // ================= 冶炼 refine =================
    { id: "ref_eff", activity: "refine", weight: 6, title: "炉况优化", lines: ["熔炉温度曲线调平，精炼更顺。"], skillKey: "refine", skill: 50 },
    { id: "ref_slag", activity: "refine", weight: 4, title: "炉渣回收", lines: ["从炉渣里再筛出一批可用矿材。"], deltas: { fe_alloy: 5, credits: 100 } },
    {
      id: "ref_temp_choice", activity: "refine", weight: 5, title: "炉温 · 稳与险",
      lines: ["这一炉的温控余量还有空间，是拉满搏产量，还是按标准流程走？"],
      options: [
        { label: "提高炉温搏产量", chance: 0.65, chanceBonus: { forge_master: 0.2 },
          success: { deltas: { fe_alloy: 8 }, skillKey: "refine", skill: 60, title: "炉温 · 超产", lines: ["温度压在临界线上，多出了一批矿材。"] },
          fail: { skillKey: "refine", skill: 20, title: "炉温 · 结渣", lines: ["局部过热结渣，这一炉产量打了折扣。"] } },
        { label: "稳守标准流程（无风险）", dels: { deltas: { fe_alloy: 4 }, skillKey: "refine", skill: 30, lines: ["按标准曲线走完，产量稳定。"] } },
        { label: "宗师手法（需「冶炼宗师」）", require: { trait: "forge_master" },
          dels: { deltas: { fe_alloy: 12 }, skillKey: "refine", skill: 70, lines: ["凭手感微调风门，产量远超标准。"] } },
      ],
    },

    // ================= 制造 manufacture =================
    { id: "mfg_break", activity: "manufacture", weight: 5, title: "良品出炉", lines: ["一批部件公差极小，额外溢出。"], deltas: { mx_alloy: 3, power_core: 2 } },
    { id: "mfg_skill", activity: "manufacture", weight: 5, title: "装配手感", lines: ["重复装配让手法更稳。"], skillKey: "manufacture", skill: 50 },
    {
      id: "mfg_rush_choice", activity: "manufacture", weight: 5, title: "产线 · 赶工与精工",
      lines: ["订单催得紧，产线可以赶工，也可以慢工出细活。"],
      options: [
        { label: "赶工交付", chance: 0.6,
          success: { deltas: { credits: 400, mx_alloy: 2 }, skillKey: "manufacture", skill: 50, title: "产线 · 赶工成功", lines: ["按期交付，客户很满意。"] },
          fail: { skillKey: "manufacture", skill: 20, title: "产线 · 返工", lines: ["公差超标被退回返工，白忙一场。"] } },
        { label: "精工细作（无风险）", dels: { deltas: { mx_alloy: 4 }, skillKey: "manufacture", skill: 30, lines: ["放慢节拍，成品质量扎实。"] } },
        { label: "能手装配（需「装配能手」）", require: { trait: "assembly_ace" },
          dels: { deltas: { mx_alloy: 6, power_core: 3 }, skillKey: "manufacture", skill: 60, lines: ["闭眼装配，又快又准。"] } },
      ],
    },
    { id: "mfg_calibration", activity: "manufacture", weight: 4, title: "量具校准", lines: ["把卡尺重新对了一遍零，后续几批件都顺手了。"], skillKey: "manufacture", skill: 45 },
    {
      id: "mfg_overtime_choice", activity: "manufacture", weight: 4, title: "产线 · 加班与保养",
      lines: ["交期还有余量，是趁热多赶一批，还是停机做一次保养？"],
      options: [
        { label: "加班多赶一批", chance: 0.6,
          success: { deltas: { credits: 350, mx_alloy: 2 }, skillKey: "manufacture", skill: 50, title: "产线 · 超额交付", lines: ["多出的一批件被立刻收走，账面很好看。"] },
          fail: { skillKey: "manufacture", skill: 20, title: "产线 · 返工", lines: ["夜班公差飘了，返工吃掉大半收益。"] } },
        { label: "停机保养（无风险）", dels: { deltas: { power_core: 1 }, skillKey: "manufacture", skill: 30, lines: ["换掉磨损件，顺手回收了一枚还能用的电源核心。"] } },
      ],
    },

    // ================= 发明 invent =================
    { id: "inv_insight", activity: "invent", weight: 6, title: "逆向顿悟", lines: ["拆解样机时提取出一枚解析矩阵，捕捉到关键工艺节点。"], deltas: { bp: 1 } },
    { id: "inv_skill", activity: "invent", weight: 4, title: "图纸推演", lines: ["在草图上反复推演，思路逐渐清晰。"], skillKey: "research", skill: 50 },
    {
      id: "inv_risk_choice", activity: "invent", weight: 5, title: "解析矩阵 · 破译与复刻",
      lines: ["一份加密的先驱工艺档案摆在面前：强行破译可能拿到更多，也可能一无所获。"],
      options: [
        { label: "强行破译先驱协议", chance: 0.5, chanceBonus: { inventor_wind: 0.2 },
          success: { deltas: { bp: 2 }, skillKey: "research", skill: 70, title: "解析矩阵 · 破译成功", lines: ["协议被解开，提取出两枚解析矩阵。"] },
          fail: { skillKey: "research", skill: 20, title: "解析矩阵 · 破译失败", lines: ["自毁程序触发，档案清空。"] } },
        { label: "稳妥复刻现有矩阵（无风险）", dels: { deltas: { bp: 1 }, skillKey: "research", skill: 25, lines: ["按现有解析矩阵复刻一枚，稳妥推进。"] } },
      ],
    },
    { id: "inv_notes", activity: "invent", weight: 4, title: "旧图纸批注", lines: ["在样机夹层里找到前人的手写批注，少走了不少弯路。"], skillKey: "research", skill: 45 },
    {
      id: "inv_prototype_choice", activity: "invent", weight: 4, title: "原型机 · 通电与复查",
      lines: ["样机已经装好，通电验证可能出成果，也可能烧掉保险。"],
      options: [
        { label: "通电验证", chance: 0.5,
          success: { deltas: { bp: 1 }, skillKey: "research", skill: 70, title: "原型机 · 一次点亮", lines: ["读数稳住了，从中提取出一枚解析矩阵。"] },
          fail: { skillKey: "research", skill: 20, title: "原型机 · 保险丝", lines: ["电流窜了，样机黑屏，只留下焦糊味。"] } },
        { label: "对照图纸复查（无风险）", dels: { deltas: { credits: 150 }, skillKey: "research", skill: 30, lines: ["逐项复核后把勘误卖给了研究所。"] } },
      ],
    },

    // ================= 演训 train =================
    { id: "trn_drill", activity: "train", weight: 6, title: "例行演训", lines: ["按课表完成一轮战术演练。"], skillKey: "missile", skill: 40 },
    { id: "trn_doc", activity: "train", weight: 4, title: "战术复盘", lines: ["复盘上一场交火，纠正了几处协同失误。"], skillKey: "missile", skill: 50 },
    {
      id: "trn_spar_choice", activity: "train", weight: 5, title: "对练 · 全力与留手",
      lines: ["演训舱里空着，要不要来一场不带护具的对练？"],
      options: [
        { label: "全力对练", chance: 0.7,
          success: { skillKey: "combatLaser", skill: 60, lines: ["高强度对练，手感提升明显。"] },
          fail: { skillKey: "defense", skill: 40, title: "对练 · 吃了点亏", lines: ["被对手抓住破绽，倒是把防御练明白了。"] } },
        { label: "按标准课表练（无风险）", dels: { skillKey: "missile", skill: 40, lines: ["标准课表走完，稳稳积累。"] } },
      ],
    },
    { id: "trn_endurance", activity: "train", weight: 4, title: "长航演训", lines: ["连续值守一个换班周期，偏差修正的手感稳了下来。"], skillKey: "defense", skill: 45 },
    {
      id: "trn_duel_choice", activity: "train", weight: 4, title: "对抗演练 · 全力与收手",
      lines: ["陪练愿意再上一轮，强度可以自己定。"],
      options: [
        { label: "全力对抗", chance: 0.65,
          success: { skillKey: "combatLaser", skill: 60, title: "对抗演练 · 压制", lines: ["把陪练压在第二轮，射击节奏彻底顺了。"] },
          fail: { skillKey: "defense", skill: 30, title: "对抗演练 · 被压制", lines: ["被全场压制，倒是把闪避时机摸清了。"] } },
        { label: "按课表收手（无风险）", dels: { skillKey: "piloting", skill: 40, lines: ["按课表走完，操作更稳。"] } },
      ],
    },

    // 行星开发 develop 事件已随「设施化」退役（2026-10-27 方案 B）：行星产出走 Engine.Sites 采集装置，
    // 成员不再驻留行星 → dev_* 事件失去触发源，整段移除（设施玩法的事件后置）。

    // ================= 物流 logistics =================
    { id: "log_route", activity: "logistics", weight: 6, title: "航线优化", lines: ["重新规划了运输航线，周转更顺。"], skillKey: "missile", skill: 40 },
    { id: "log_delay", activity: "logistics", weight: 4, title: "航道拥堵", lines: ["航道上排起了队，来回调度耗掉不少精力。"], skillKey: "missile", skill: 30 },
    {
      id: "log_bottleneck_choice", activity: "logistics", weight: 4, title: "调度 · 绕行与等待",
      lines: ["主航道临时管制，货物要么绕远路，要么排队等放行。"],
      options: [
        { label: "绕行远航道", chance: 0.65,
          success: { deltas: { credits: 200 }, skillKey: "missile", skill: 40, title: "调度 · 绕行顺利", lines: ["绕行路线通畅，按期送达。"] },
          fail: { skillKey: "missile", skill: 20, title: "调度 · 绕行遇阻", lines: ["远航道也不好走，耽搁了半程。"] } },
        { label: "排队等放行（无风险）", dels: { deltas: { credits: 80 }, skillKey: "missile", skill: 30, lines: ["老老实实排队，损失了一点时效。"] } },
      ],
    },
    { id: "log_manifest", activity: "logistics", weight: 4, title: "货单复核", lines: ["逐票核对货单，少了一次返工，路上也熟了。"], skillKey: "piloting", skill: 45 },
    {
      id: "log_detour_choice", activity: "logistics", weight: 4, title: "调度 · 临时改道",
      lines: ["前方航道临时限流，是绕行还是按原计划等？"],
      options: [
        { label: "绕行", chance: 0.6,
          success: { deltas: { credits: 250 }, skillKey: "piloting", skill: 50, title: "调度 · 绕行顺利", lines: ["外圈航线通畅，货物按时送到。"] },
          fail: { skillKey: "piloting", skill: 20, title: "调度 · 绕行遇阻", lines: ["外圈也不好走，白耗了半程。"] } },
        { label: "按原航线等（无风险）", dels: { deltas: { credits: 80 }, skillKey: "piloting", skill: 30, lines: ["排队等放行，损失了一点时效。"] } },
      ],
    },
  ];

  const BY_ID = {};
  for (const e of EVENTS) BY_ID[e.id] = e;

  function findById(id) { return BY_ID[id] || null; }
  function byActivity(activity) { return EVENTS.filter(e => e.activity === activity); }

  // ---- 唯一组（2026-12-04 用户拍板语义）--------------------------------------
  // `unique: "<groupId>"`：同一唯一组的所有段写同一个字符串（默认用最终产出物的键）。
  //   · 一旦触发（进 pendingEvents）→ **全团**都不再抽到同组任何一段；
  //   · 任一步失败/放弃 → 链没有下一段预约、队列里也没有本组事件 → 自动释放，回池可重抽；
  //   · 走到终点且成功 → 写 state.uniqueDone[groupId]，此后**任何人**都不再触发。
  // 与 once 的区别：once 是「结算一次就永久占用」（失败也占死），unique 是「失败可重来、通关才封死」。
  function uniqueInFlight(state, gid) {
    if (!state || !gid) return false;
    const inGroup = (eid) => { const e = BY_ID[eid]; return !!(e && e.unique === gid); };
    if (Array.isArray(state.pendingEvents) && state.pendingEvents.some(p => p && inGroup(p.eventId))) return true;
    if (Array.isArray(state.scheduledEvents) && state.scheduledEvents.some(x => x && inGroup(x.eventId))) return true;
    return false;
  }
  function uniqueLocked(state, gid) {
    if (!state || !gid) return false;
    if (state.uniqueDone && state.uniqueDone[gid] === true) return true;
    return uniqueInFlight(state, gid);
  }
  // 每个活动的事件数（探针/后台自检用）
  function countsByActivity() {
    const out = {};
    for (const e of EVENTS) out[e.activity] = (out[e.activity] || 0) + 1;
    return out;
  }

  // ================================================================
  // 事件三档（2026-12-04 用户拍板的口径，取代 12-01 版「档内等概率」）
  //   · 档概率是**绝对值**：普通 60% / 稀有 30% / 罕见 10%。
  //   · 某档池里没有事件时，那份概率**回落到普通**，不摊给别的档 ——
  //     若按「按现存档重新归一」算，只有普通+罕见的池会变成 85.7%/14.3%，
  //     「罕见」就不再是 10% 了。这里保证：罕见永远只拿 10%。
  //   · 档内按 weight 加权（weight = 档内相对权重，不再是全池权重）。
  //     全档 weight 都为 1 时等价于「档内等概率」，与 12-01 的行为一致。
  //   · 唯一事件（unique）**只允许在罕见档**：tierOf() 会把它强制算作 ultra 并告警。
  //     它若按 60% 的频次出现，全游戏唯一的东西就毁了（见 uniqueLocked 上方注释）。
  // ================================================================
  const TIER_ORDER = ["normal", "rare", "ultra"];
  const TIER_SHARE = { normal: 0.60, rare: 0.30, ultra: 0.10 };
  const TIER_CN = { normal: "普通", rare: "稀有", ultra: "罕见" };

  // ---- 1B 事件可选结构 ----------------------------------------------------
  // rarity 是唯一档位字段；冷却值为提议值待标定，只拦「同一事件短期内重复出现」。
  // · chainOnly 段不进随机池，给 0；其余按档位给 6h / 12h / 24h。
  // · kind 归一化优先级：chain > choice（有选项） > flavor（无选项）。
  // · unlock 沿用 checkRequire 的门槛 schema（trait/backstory/skill/res/shipType/baseSupport）。
  const COOLDOWN_BY_RARITY = { normal: 6 * 3600, rare: 12 * 3600, ultra: 24 * 3600 };
  // 2B 全局事件规则：权重乘子沿用设计稿 common/rare/epic 的 1.0/0.15/0.05，
  // 只映射到本作唯一 rarity 枚举（normal/rare/ultra），不引入第二套稀有度名。
  const GLOBAL_RARITY_WEIGHT = { normal: 1.0, rare: 0.15, ultra: 0.05 };
  // 全局事件单事件冷却 600/1800/3600s（10/30/60 分钟），只拦同一条短期内重复；
  // 触发间隔由 WorldEvents 独立时钟控制（2026-12-22 起约 24h），两者不是一回事。活动事件仍用上面的 6/12/24h。
  const GLOBAL_COOLDOWN_BY_RARITY = { normal: 600, rare: 1800, ultra: 3600 };
  function normalizeEvent(e) {
    if (!e || !e.id) return e;
    if (e.scope === undefined) e.scope = "activity";   // 2A：全局事件显式写 scope:"global"
    if (e.tier !== undefined && e.rarity === undefined) e.rarity = e.tier;
    delete e.tier;                       // 统一到 rarity，杜绝两套真值
    let r = e.rarity || "normal";
    if (!COOLDOWN_BY_RARITY[r]) r = "normal";
    e.rarity = r;
    const cdTable = (e.scope === "global") ? GLOBAL_COOLDOWN_BY_RARITY : COOLDOWN_BY_RARITY;
    if (e.cooldown == null) e.cooldown = e.chainOnly ? 0 : cdTable[r];
    if (e.unlock === undefined) e.unlock = null;
    if (e.options === undefined) e.options = null;
    if (e.chain === undefined) e.chain = null;
    if (!e.kind) e.kind = e.chain ? "chain" : ((e.options && e.options.length) ? "choice" : "flavor");
    return e;
  }
  // 冷却按「该成员的判定次数」计（1 次 = 连续工作 1 小时），不用墙上时钟：
  // 离线一次结算里所有虚拟小时共享同一个 now，用墙钟会让离线比在线少出事件。
  function memberRollIdx(member) {
    return (member && member.assignment && Number(member.assignment.rollIndex)) || 0;
  }
  function cooldownLeftOf(state, id, member, now) {
    const perMember = state && state.eventCooldowns && state.eventCooldowns[id];
    if (!member) {
      // 2A 全局事件无执行人：冷却按世界时钟的秒数计
      const until = perMember && perMember.__global;
      const t = (now == null) ? Date.now() : now;
      return (until > t) ? (until - t) : 0;
    }
    const until = perMember && perMember[member.id];
    return (until > memberRollIdx(member)) ? (until - memberRollIdx(member)) : 0;
  }
  function markFired(state, ev, member, now) {
    if (!state || !ev || !(ev.cooldown > 0)) return false;
    if (!state.eventCooldowns || typeof state.eventCooldowns !== "object" || Array.isArray(state.eventCooldowns)) state.eventCooldowns = {};
    const byMember = state.eventCooldowns[ev.id] || (state.eventCooldowns[ev.id] = {});
    if (!member) {
      // 全局事件：日志里没有成员，用固定键记账；时钟基准由调用方传入（与 settle 的 now 同源）
      byMember.__global = ((now == null) ? Date.now() : now) + ev.cooldown * 1000;
    } else {
      byMember[member.id] = memberRollIdx(member) + Math.ceil(ev.cooldown / 3600);
    }
    return true;
  }
  function unlocked(state, member, ev) {
    if (!ev || !ev.unlock) return true;
    // 原有 require schema（trait/backstory/skill/res/shipType/baseSupport）
    if (!checkRequire(state, member, ev.unlock).ok) return false;
    const u = ev.unlock;
    // 2B 全局门禁：flag / rep / tech / security。均只读 state，不改活动事件规则。
    if (u.flag) {
      const flags = state && state.story && state.story.flags;
      let ok = !!(flags && flags[u.flag]);
      // 2C：本作没有 state.story（2B 时只按设计稿写了 story.flags，实际恒为空）；
      // 已知的世界进度旗标映射到真实字段，其余仍回落 story.flags。
      if (!ok && state) {
        if (u.flag === "mainline_done") ok = state.starMapDone === true;
        else if (u.flag === "legion_formed") ok = !!(state.legion && state.legion.formed);
      }
      if (!ok) return false;
    }
    if (u.rep != null) {
      const factions = state && state.factions;
      const need = (typeof u.rep === "object") ? (u.rep.min || 0) : u.rep;
      const fid = (typeof u.rep === "object") ? u.rep.id : null;
      const hit = Array.isArray(factions) && factions.some(f => f && (!fid || f.id === fid) && (Number(f.rep) || 0) >= need);
      if (!hit) return false;
    }
    if (u.tech != null) {
      const levels = state && state.tech && state.tech.levels;
      const need = (typeof u.tech === "object") ? (u.tech.min || 1) : u.tech;
      const tid = (typeof u.tech === "object") ? u.tech.id : null;
      if (!tid || !levels || !(Number(levels[tid]) >= need)) return false;
    }
    if (u.security != null) {
      const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
      const node = (D && D.StarMap && D.StarMap.nodeById && state && state.starMap && state.base)
        ? D.StarMap.nodeById(state.starMap, state.base.nodeId) : null;
      // ⚠️ 节点本身没有 secLevel，安等挂在 region 上（starmap.js:626）；
      // 活动成员的安等也通过 node.region → state.starMap.regions[].secLevel 解析。
      const region = (node && Array.isArray(state.starMap.regions))
        ? state.starMap.regions.find(r => r && r.id === node.region) : null;
      const sec = region && region.secLevel;
      const allow = Array.isArray(u.security) ? u.security : [u.security];
      if (!sec || allow.indexOf(sec) < 0) return false;
    }
    return true;
  }
  // 未声明 rarity 的旧事件按「普通」计；唯一事件一律按「罕见」计（写错档也要拉回来）。
  function tierOf(e) {
    if (!e) return "normal";
    if (e.unique) return "ultra";
    return e.rarity || e.tier || "normal";
  }
  // 唯一事件写成非 ultra 是数据错误：强制按罕见处理，但要在控制台喊一声，别让它静默通过。
  function auditTiers(list) {
    if (typeof console === "undefined" || !console.warn) return 0;
    let n = 0;
    for (const e of (list || [])) {
      if (e && e.unique && e.rarity !== "ultra") {
        n++;
        console.warn("[Narrative] 唯一事件必须写 rarity:\"ultra\"，已按罕见处理：" + e.id
          + "（当前 rarity=" + (e.rarity || "未声明") + "）");
      }
    }
    return n;
  }
  function memberSecLevel(state, member) {
    const a = member && member.assignment;
    if (!a || !a.nodeId || !state || !state.starMap) return null;
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const node = (D && D.StarMap && D.StarMap.nodeById) ? D.StarMap.nodeById(state.starMap, a.nodeId) : null;
    // 星图节点只保存 region id，安等定义在 state.starMap.regions[].secLevel。
    // 浏览器入口可用 Data.StarMap.nodeById，探针/Node 入口则直接查 state.starMap。
    const rawNode = node || (Array.isArray(state.starMap.nodes)
      ? state.starMap.nodes.find(n => n && n.id === a.nodeId) : null);
    if (!rawNode) return null;
    const region = Array.isArray(state.starMap.regions)
      ? state.starMap.regions.find(r => r && r.id === rawNode.region) : null;
    return (region && region.secLevel) || rawNode.secLevel || null;
  }
  // 按 activity 抽取（确定性 rng）。
  // · chainOnly 事件不进随机池（只由上一阶段成功接续）。
  // · secLevels 白名单按成员所在星域 secLevel 过滤（低安/00 海盗事件）。
  // · 档位一律按三档制：先掷档（60/30/10），档内按 weight 加权。见 TIER_SHARE 上方注释。
  function pick(activity, rng, state, member) {
    if (!rng) return null;
    const sec = memberSecLevel(state, member);
    // 唯一组（2026-12-04）：`unique` 事件的排除口径见 uniqueLocked 上方的注释。
    //   · 进行中 → 全团排除（含「已触发、玩家还没点」的待决项，以及「到期前」的预约项）；
    //   · 通关 → state.uniqueDone 永久排除；
    //   · 失败 → 两者都不成立，自动回池。
    //   注意这里**不再看物品持有**：物品持有只可能晚于通关，且旧 onceItem 口径在链式事件上
    //   本身就是失效的（物品在链尾才给 → 链根可无限重抽 → 能刷出第二枚唯一物品）。
    let pool = EVENTS.filter(e => e.activity === activity && !e.chainOnly
      && (!e.secLevels || (sec && e.secLevels.indexOf(sec) >= 0))
      && !(e.unique && uniqueLocked(state, e.unique))
      && !(e.cooldown > 0 && cooldownLeftOf(state, e.id, member) > 0)
      && unlocked(state, member, e));
    if (!pool.length) return null;

    // 先分桶。唯一事件都在 ultra，rare 档可能为空 —— 空档见下方回落逻辑。
    const bands = { normal: [], rare: [], ultra: [] };
    for (const e of pool) bands[tierOf(e)].push(e);
    const hasNormal = bands.normal.length > 0;
    const hasRare = bands.rare.length > 0;
    const hasUltra = bands.ultra.length > 0;

    // 单档池（现存的 combat/train/explore/refine… 只有普通事件）：不掷档位、只掷权重，
    //   行为与「纯 weight 加权」完全一致，也不多消耗一次 rng。
    let tier;
    if (hasNormal && !hasRare && !hasUltra) tier = "normal";
    else if (!hasNormal && hasRare && !hasUltra) tier = "rare";
    else if (!hasNormal && !hasRare && hasUltra) tier = "ultra";
    else {
      const r = rng();
      tier = (r < TIER_SHARE.normal) ? "normal"
        : (r < TIER_SHARE.normal + TIER_SHARE.rare) ? "rare" : "ultra";
      // 抽到空档 → 回落到普通（普通是这个回落的兜底档，除非它本身也空）
      if (!bands[tier].length) tier = hasNormal ? "normal" : (hasRare ? "rare" : "ultra");
    }
    return weightPick(bands[tier], rng);
  }

  // 档内抽取：weight 是档内相对权重；权重全 0 时退化为等概率（防退化成永远抽第一条）。
  function weightPick(list, rng) {
    if (!list || !list.length) return null;
    let total = 0;
    for (const e of list) { const w = Number(e.weight); if (w > 0) total += w; }
    if (!(total > 0)) return list[Math.floor(rng() * list.length) % list.length];
    let r = rng() * total;
    let last = null;
    for (const e of list) {
      const w = Number(e.weight);
      if (!(w > 0)) continue;
      last = e;
      r -= w;
      if (r <= 0) return e;
    }
    return last;
  }

  // 2A/2B：全局事件池（Layer B）——只从 scope:"global" 抽，与活动池完全隔离。
  // 2B：按 weight × GLOBAL_RARITY_WEIGHT[rarity] 加权；门禁与冷却在池过滤阶段生效。
  function pickGlobal(rng, state, now) {
    if (!rng) return null;
    const t = (now == null) ? Date.now() : now;
    const pool = EVENTS.filter(e => e.scope === "global" && !e.chainOnly
      && !(e.unique && uniqueLocked(state, e.unique))
      && !(e.cooldown > 0 && cooldownLeftOf(state, e.id, null, t) > 0)
      && unlocked(state, null, e));
    if (!pool.length) return null;
    let total = 0;
    const rows = [];
    for (const e of pool) {
      const w = Math.max(0, Number(e.weight)) * (GLOBAL_RARITY_WEIGHT[tierOf(e)] || 1);
      if (w > 0) { rows.push({ e, w }); total += w; }
    }
    if (!(total > 0)) return pool[Math.floor(rng() * pool.length) % pool.length] || null;
    let r = rng() * total;
    for (const row of rows) { r -= row.w; if (r <= 0) return row.e; }
    return rows[rows.length - 1].e;
  }

  // 门槛报错要把 id 翻成中文名（2026-12-02）：玩家不该在按钮提示里看到 vein_guide 这种内部键。
  function traitIds(m) {
    return m?.profile ? [...m.profile.main,...m.profile.nature] : [m?.trait?.id];
  }
  function traitNameOf(id) {
    const E = _Engine();
    const T = (E && E.State && E.State.TRAIT_DEFS) ? E.State.TRAIT_DEFS : null;
    if (T) for (const t of T) if (t.id === id && t.trait && t.trait.name) return t.trait.name;
    return id;
  }
  function backstoryNameOf(id) {
    const E = _Engine();
    const B = (E && E.State && E.State.BACKSTORY_DEFS) ? E.State.BACKSTORY_DEFS : null;
    if (B) for (const b of B) if (b.id === id && b.title) return b.title;
    return id;
  }

  // ---- 条件检查（词条 / 出身 / 技能等级 / 库存 / 舰型 / 舰基支援）----
  function checkRequire(state, member, req) {
    if (!req) return { ok: true };
    if (req.trait) {
      const tid = member && member.trait ? member.trait.id : null;
      if (!traitIds(member).includes(req.trait)) return { ok: false, err: "需要词条「" + traitNameOf(req.trait) + "」" };
    }
    // 2026-12-02：出身门槛（childhood.id）。与经历词条(trait)是两套槽位，互不替代。
    if (req.backstory) {
      const bid = (member && member.backstory && member.backstory.childhood) ? member.backstory.childhood.id : null;
      if (bid !== req.backstory) return { ok: false, err: "需要出身「" + backstoryNameOf(req.backstory) + "」" };
    }
    if (req.skill) {
      const mink = req.min == null ? 1 : req.min;
      // 潜能芯片的全团 +5 级也算「当前等级」（state 在本函数作用域内，见下方 req.res 分支）
      const _E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
      const _S = _E ? _E.Settle : null;
      const lv = (member && member.skills)
        ? ((state && _S && _S.skillLvOf) ? _S.skillLvOf(state, member, req.skill) : levelOf(member.skills[req.skill]))
        : 0;
      if (lv < mink) return { ok: false, err: "需要技能等级 " + mink + "（当前 " + lv + "）" };
    }
    if (req.res) {
      const have = (state && state.res && state.res[req.res.k]) || 0;
      const need = req.res.qty || 1;
      // 文案走 _resName：直接拼 req.res.k 会把 credits 这种内部键露给玩家（2026-12-03）。
      if (have < need) return { ok: false, err: "库存不足：" + _resName(req.res.k) + " " + Math.floor(have) + "/" + need };
    }
    // 2026-12-01：船型门槛。1 代 type:"industrial_capital" → 本作 ships.js 已补同名字段。
    if (req.shipType) {
      const S = _Ships();
      const sh = (S && S.shipById && member) ? S.shipById(member.shipId) : null;
      if (!sh || sh.type !== req.shipType) return { ok: false, err: "需要指定舰型（当前：" + ((sh && sh.name) || "无") + "）" };
    }
    // 2026-12-01「呼叫支援」：用户澄清「母舰」= 舰基。舰基位于当前星系 1 跳内（含同系 0 跳），
    // 或同星系有成员正在战斗，二者任一成立即可。两个量都是现成接口，不新造状态。
    if (req.baseSupport) {
      const E = _Engine();
      const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
      const nid = member && member.assignment ? member.assignment.nodeId : null;
      const baseNode = state && state.base ? state.base.nodeId : null;
      const SM = D && D.StarMap;
      const hops = (SM && SM.shortestHops && state && state.starMap && nid && baseNode)
        ? SM.shortestHops(state.starMap, baseNode, nid) : -1;
      const fighting = !!(E && E.Dispatch && E.Dispatch.fightingAt && nid && state)
        ? (E.Dispatch.fightingAt(state, nid) > 0) : false;
      if (!((hops >= 0 && hops <= 1) || fighting))
        return { ok: false, err: "需要舰基在 1 跳以内，或同星系正在战斗" };
    }
    return { ok: true };
  }

  // ---- 成功率（2026-12-01）：动态来源 + 凹曲线 p = 2t - t² ----
  // t = 当前值 / 满档门槛，t<=1 时封顶 100%；低值段斜率 2/cap，高值段趋于 0。
  // 静态 chance 仍沿用旧 clamp 0.05~0.97；动态 chanceFrom 允许精确 100%。
  function chanceOf(opt, state, member) {
    if (!opt) return 0;
    let chance = opt.chance == null ? 0.6 : opt.chance;
    const S = _Settle(), E = _Engine();
    if (opt.chanceFrom === "miningEff") {
      const cap = opt.chanceCap || 400;
      const eff = (S && S.miningEfficiencyOf) ? S.miningEfficiencyOf(state, member, false) : 0;
      const t = Math.max(0, Math.min(1, eff / cap));
      chance = 2 * t - t * t;
    } else if (opt.chanceFrom === "skillLevel") {
      const lv = (E && S && S.skillLvOf) ? S.skillLvOf(state, member, opt.skill) : 0;
      chance = Math.max(0, Math.min(1, lv / (opt.chanceCap || 80)));
    } else if (opt.chanceFrom === "skillSum") {
      let lv = 0;
      for (const k of (opt.skills || [])) lv += (E && S && S.skillLvOf) ? S.skillLvOf(state, member, k) : 0;
      chance = Math.max(0, Math.min(1, lv / (opt.chanceCap || 160)));
    }
    if (opt.chanceBonus && member) for(const id of traitIds(member)) chance+=opt.chanceBonus[id]||0;
    // 2026-12-02：出身加成（childhood.id）。与 chanceBonus 同口径——绝对加值（0.3 = +30 个百分点）。
    if (opt.backstoryBonus && member && member.backstory && member.backstory.childhood) {
      const bv = opt.backstoryBonus[member.backstory.childhood.id];
      if (bv) chance += bv;
    }
    if (opt.chanceFrom) return Math.max(0, Math.min(1, chance));
    return Math.max(0.05, Math.min(0.97, chance));
  }

  // ---- 文案占位符插值（用户细化稿里的 [触发Npc名]/[所在星系名]/[他/她]/[当前绑定船名]/[随机派系名]）----
  function interpolate(text, state, member, evInst) {
    if (typeof text !== "string" || text.indexOf("[") < 0) return text;
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const S = _Ships();
    const node = (member && member.assignment && D && D.StarMap && D.StarMap.nodeById && state && state.starMap)
      ? D.StarMap.nodeById(state.starMap, member.assignment.nodeId) : null;
    const ship = (S && S.shipById && member) ? S.shipById(member.shipId) : null;
    const FL = (D && D.Factions && D.Factions.FACTIONS) ? D.Factions.FACTIONS : [];
    // 派系名在事件入队时抽一次并固化在 pending 记录上：同一事件的面板/报表/奖励永远同一个派系。
    // 无 evInst（旧调用）才回退到每次现抽，保持向后兼容。
    let fName = evInst && evInst.factionName;
    if (!fName && FL.length) {
      const f = FL[Math.floor(Math.random() * FL.length) % FL.length];
      fName = f && f.name;
    }
    const rep = {
      "[触发Npc名]": (member && member.name) || "某位矿工",
      "[所在星系名]": (node && node.name) || "当前星系",
      "[他/她]": (member && member.gender === "female") ? "她" : "他",
      "[当前绑定船名]": (ship && ship.name) || "当前座舰",
      "[随机派系名]": fName || "某派系",
      "[派系名]": fName || "某派系",
    };
    let out = text;
    for (const k in rep) out = out.split(k).join(rep[k]);
    return out;
  }

  // ---- 增量应用（资源 deltas + 技能经验；技能走 passion/词条/人生目的乘区）----
  function applyDeltas(state, deltas, member) {
    if (!deltas) return;
    for (const k in deltas) {
      const v = deltas[k];
      if (!state.res) state.res = {};
      state.res[k] = (state.res[k] || 0) + v;
      if (state.res[k] < 0) state.res[k] = 0; // 资源不出现负数
    }
  }
  function applySkill(state, member, key, amount) {
    if (!member || !key || !amount) return;
    const S = _Settle();
    let mult = 1;
    if (S && S.passionMult) mult = S.passionMult(member, key);
    if (S && S.xpMultOf) mult *= S.xpMultOf(state, member, key);
    if (!member.skills) member.skills = {};
    member.skills[key] = (member.skills[key] || 0) + amount * mult;
  }
  // 一笔开采量的词条/出身乘区（minutesBonus: { trait?: id, backstory?: id, mult: 1.15 }）。
  // 未命中返回 1，命中返回 mult；resolveOption 用它决定是否追加一行「加成已计入」的说明。
  function minutesBonusMultOf(payload, member) {
    const b = payload && payload.minutesBonus;
    if (!b || !member) return 1;
    const tid = member.trait && member.trait.id;
    const bid = member.backstory && member.backstory.childhood && member.backstory.childhood.id;
    const hit = (b.trait && traitIds(member).includes(b.trait)) || (b.backstory && b.backstory === bid);
    return hit ? (Number(b.mult) || 1) : 1;
  }

  // 返回本次抽到的随机奖励 key（12-02）：resolveOption 用它把「随机驱逐舰组件 / 随机高级矿石 / 随机货柜 / 随机矿材」
  // 替换成真实名称后写入日报 —— 事件结算即固化，玩家看到的是抽到了什么，不再是一句「随机」。
  function applyPayload(state, payload, member, evInst) {
    if (!payload) return {};
    const grants = {};
    applyDeltas(state, payload.deltas, member);
    if (payload.skillKey && payload.skill) applySkill(state, member, payload.skillKey, payload.skill);
    // 科研工时（12-03）：techHoursSec 单位秒，进 state.tech.hourBank，只在 Tech.start() 抵扣。
    // 唯一出口 Tech.addResearchHours（与广告系统同一条入库路径），失败不报错、不阻塞结算。
    if (payload.techHoursSec) {
      const T = _Tech();
      if (T && T.addResearchHours) T.addResearchHours(state, payload.techHoursSec);
    }
    const S = _Settle();
    // 「额外获得 N min 开采量」：按遭遇时该成员每秒真实产量兑现，O(1)。
    // minutesBonus（2026-12-02）：词条/出身对该笔开采量的乘区，矿脉直觉 = ×1.15。
    if (payload.minutesOfOre && S && S.grantMiningYield) {
      S.grantMiningYield(state, member, payload.minutesOfOre * minutesBonusMultOf(payload, member));
    }
    // 驾驶经验（拔锚逃走成功）：piloting 键走统一乘区。
    if (payload.pilotXp) applySkill(state, member, "piloting", payload.pilotXp);
    // 燃料真值在 base.fuel，res.fuel 是镜像（store.js:447），两处同步。
    if (payload.fuelDelta && state && state.base) {
      const before = Number(state.base.fuel) || 0;
      state.base.fuel = Math.max(0, before + payload.fuelDelta);
      if (state.res) state.res.fuel = state.base.fuel;
    }
    // 临时减益（碎石雨 / 海盗失败：采矿效率 ×0.8，30min）。
    if (payload.debuff && S && S.addDebuff) {
      S.addDebuff(state, member, payload.debuff.kind || "miningEff",
        payload.debuff.mult == null ? 0.8 : payload.debuff.mult,
        payload.debuff.durationSec || 1800);
    }
    // 「舰船需维修」：按当前最大三防的给定比例扣血，交给已有 Repair 回路（不新建机制）。
    // 事件伤害不致命：只要结构值原本大于 0，就至少保留 1 点，避免事件击杀团员。
    if (payload.damageFrac && member && member.hp) {
      const Ships = _Ships();
      const max = (Ships && Ships.maxHpOf) ? Ships.maxHpOf(member, state) : null;
      for (const layer of ["shield", "armor", "structure"]) {
        const full = max ? (max[layer] || 0) : (Number(member.hp[layer]) || 0);
        const current = Math.max(0, Number(member.hp[layer]) || 0);
        const floor = layer === "structure" && current > 0 ? 1 : 0;
        member.hp[layer] = Math.max(floor, current - full * Math.max(0, Number(payload.damageFrac) || 0));
      }
    }
    // 派系声望（老矿工遗物）：state.factions[].rep，走加法并与 reputation 档位表同源。
    if (payload.repFaction && payload.repAmount && state && Array.isArray(state.factions)) {
      const f = payload.repFaction === "random"
        ? (state.factions.find(x => x.id === (evInst && evInst.factionId))
            || state.factions[Math.floor(Math.random() * state.factions.length) % state.factions.length])
        : state.factions.find(x => x.id === payload.repFaction);
      if (f) { f.rep = (Number(f.rep) || 0) + payload.repAmount;
        const _MgR = _Mastery(); if (_MgR && _MgR.refresh) { try { _MgR.refresh(state); } catch (e) {} } }
    }
    // 「随机高级矿石 ×N」：二~四阶矿石等概率抽一种（bo/mx/no/zr/px）。
    if (payload.randomAdvancedOre) {
      const ORES = ["bo_ore", "mx_ore", "no_ore", "zr_ore", "px_ore"];
      const k = ORES[Math.floor(Math.random() * ORES.length) % ORES.length];
      applyDeltas(state, { [k]: payload.randomAdvancedOre }, member);
      grants.oreKey = k;
    }
    // 「随机矿材 ×N」：**矿材第 2~4 档**等概率抽一种，给 N 个（12-03 用户拍板「矿材 2-4 档，别太高了」）。
    // 档位口径 = 本作 8 种矿材按稀有度排序取第 2~4 档：
    //   ① fe_alloy 标准钛材（1 档，太基础，不进池）
    //   ② ni_alloy 银镍合金  ③ bo_alloy 晶格聚合物  ④ mx_alloy 同位复材   ← 本池
    //   ⑤ no_alloy 诺瓦陶金  ⑥ zr_alloy 重锆晶材  ⑦ px_alloy 奇点合金（5~7 档，太贵，禁入池）
    //   ⑧ morph_alloy 暗质晶核是外环战斗掉落物，不属常规档位，禁入池。
    // ⚠️ 矿材在 resources.js 里**没有 tier 字段**（有 tier 的是 ore/gas/planet），
    //   所以档位只能按这张显式名单表达，禁写成「按 tier 过滤」。
    if (payload.randomAlloy) {
      const ALLOYS = ["ni_alloy", "bo_alloy", "mx_alloy"];
      const k = ALLOYS[Math.floor(Math.random() * ALLOYS.length) % ALLOYS.length];
      applyDeltas(state, { [k]: payload.randomAlloy }, member);
      grants.alloyKey = k;
    }
    // 「随机驱逐舰组件 ×N」：three 独立键等概率抽一种，给 N 个（用户 12-01 拍板）。
    if (payload.randomComp) {
      const KEYS = ["destroyer_integrated_hull", "destroyer_power_core", "destroyer_functional_system"];
      const k = KEYS[Math.floor(Math.random() * KEYS.length) % KEYS.length];
      applyDeltas(state, { [k]: payload.randomComp }, member);
      grants.compKey = k;
    }
    // 「随机货柜 ×N」：S/M/L/XL 按权重抽一档，给 N 个（12-03 用户拍板 45/30/17/8）。
    // 权重方向与 1 代战斗掉落漏斗一致（船越大越出大尺寸，故小尺寸占多数）：
    //   CARGO_CLASS_SIZES 里 S 出现在 frigate/destroyer，XL 只在 capital/supercapital 且仅 20~30%。
    //   S 的权重不取更高（如 60）：S 货柜只开 1 次、75% 落在 T1 保底档，六成概率不如同事件的现金选项。
    // 抽中结果写进 grants.cargoKey，日报把「随机货柜」换成真实尺寸（结算即固化，不再是「随机」）。
    if (payload.randomCargo) {
      const CARGOS = [
        { k: "cargo_S", w: 45 },
        { k: "cargo_M", w: 30 },
        { k: "cargo_L", w: 17 },
        { k: "cargo_XL", w: 8 },
      ];
      let total = 0;
      for (let i = 0; i < CARGOS.length; i++) total += CARGOS[i].w;
      let r = Math.random() * total;
      let k = CARGOS[CARGOS.length - 1].k;
      for (let i = 0; i < CARGOS.length; i++) {
        if (r < CARGOS[i].w) { k = CARGOS[i].k; break; }
        r -= CARGOS[i].w;
      }
      applyDeltas(state, { [k]: payload.randomCargo }, member);
      grants.cargoKey = k;
    }
    // 预约后续（废弃海盗补给站-2：1 小时后触发）。
    if (payload.scheduleNext && S && S.scheduleEvent) {
      S.scheduleEvent(state, payload.scheduleNext.eventId, member && member.id, payload.scheduleNext.delaySec || 3600, evInst);
    }
    return grants;
  }

  // ctx（可选）：事件实例的 factionId/factionName/memberId，让日报日志也能按派系色/人名色渲染。
  function pushReport(state, title, lines, ctx) {
    if (!state || !Array.isArray(state.reports) || !title) return;
    state.reports.unshift({ ts: Date.now(), title: title, lines: lines || [],
      factionId: ctx && ctx.factionId, factionName: ctx && ctx.factionName, memberId: ctx && ctx.memberId });
    if (state.reports.length > 30) state.reports.length = 30;
  }

  // 结算一个「无选项」事件（供 settle 调用；也兼容旧调用方）
  function applyEvent(state, ev, member) {
    if (!ev) return;
    applyDeltas(state, ev.deltas, member);
    if (ev.skillKey && ev.skill) applySkill(state, member, ev.skillKey, ev.skill);
    pushReport(state, ev.title, ev.lines || []);
  }

  // ---- 选项结算（玩家决策后调用）----
  // 返回 { ok, success?, next?, title, lines, err? }
  // evInst（可选）：来自 pendingEvents 的记录，携带入队时固化的 factionId/factionName。
  function resolveOption(state, ev, optIdx, memberId, rng, evInst, committed) {
    // 1D-D4：待决项带 uid 时查重；settlePending 两阶段提交已先写凭据并置 committed=true。
    const uid = evInst && evInst.uid;
    if (!committed && uid && state && state.eventResolved && state.eventResolved[uid])
      return { ok: false, duplicate: true, err: "该事件已结算" };
    if (!ev || !Array.isArray(ev.options)) return { ok: false, err: "事件无选项" };
    const opt = ev.options[optIdx];
    if (!opt) return { ok: false, err: "选项不存在" };
    const member = memberId ? (state.members || []).find(m => m.id === memberId) : null;
    // 1B-D3：执行人已离职 → 这张卡永远点不动，标记为死卡让 UI 摘除
    if (memberId && !member) return { ok: false, err: "执行成员不在名册", deadlock: true };
    // 1B-D1：全部选项都带门槛且当前全不满足 → 无路可走，标记为死卡让 UI 摘除。
    // 只判「结构全门槛」的事件，混合事件仍允许玩家等条件满足后再点。
    const allGated = ev.options.length > 0 && ev.options.every(o => o.require && Object.keys(o.require).length);
    if (allGated && !ev.options.some(o => checkRequire(state, member, o.require).ok))
      return { ok: false, err: "当前成员不满足任何选项条件，已放弃该事件", deadlock: true };
    const rq = checkRequire(state, member, opt.require);
    if (!rq.ok) return { ok: false, err: rq.err };

    let payload, success = null, title = ev.title, lines = ev.lines || [];
    if (opt.success || opt.fail) {
      const chance = chanceOf(opt, state, member);
      const roll = (typeof rng === "function" ? rng() : Math.random());
      success = roll < chance;
      payload = success ? opt.success : opt.fail;
      if (!payload) payload = {};
      title = payload.title || (success ? ev.title + " · 成功" : ev.title + " · 失败");
      lines = payload.lines || lines;
    } else {
      payload = opt.dels || opt;
      title = payload.title || ev.title;
      lines = payload.lines || lines;
    }
    const grants = applyPayload(state, payload, member, evInst) || {};
    // 12-02：随机奖励抽到的具体物品名写进日报，替换掉「随机驱逐舰组件 / 随机高级矿石」字样。
    // 结算只抽一次，日报 lines 随即固化 —— 同一事件不会再显示成「随机」或换一个名字。
    if (grants.compKey || grants.oreKey || grants.cargoKey || grants.alloyKey) {
      lines = (lines || []).map(l => {
        let s = String(l);
        if (grants.compKey) s = s.split("随机驱逐舰组件").join(_resName(grants.compKey));
        if (grants.oreKey) s = s.split("随机高级矿石").join(_resName(grants.oreKey));
        if (grants.cargoKey) s = s.split("随机货柜").join(_resName(grants.cargoKey));
        if (grants.alloyKey) s = s.split("随机矿材").join(_resName(grants.alloyKey));
        return s;
      });
    }
    // 词条/出身把一笔开采量放大了：在结果正文里明说，否则玩家看到「10 分钟」却到账更多会以为算错。
    const mbMult = minutesBonusMultOf(payload, member);
    if (payload.minutesOfOre && mbMult > 1) {
      const who = payload.minutesBonus && payload.minutesBonus.trait
        ? traitNameOf(payload.minutesBonus.trait)
        : backstoryNameOf(payload.minutesBonus && payload.minutesBonus.backstory);
      lines = (lines || []).concat([
        "（" + who + "：本次开采量 ×" + mbMult.toFixed(2) + " 已计入，实际相当于 "
        + (payload.minutesOfOre * mbMult).toFixed(1) + " 分钟产量。）",
      ]);
    }
    // 链后置 delaySec：不立即返回 next，改为预约到点入队（废弃海盗补给站-2）。
    // ⚠️ 必须由选项显式声明 chainNext 才预约：否则同一事件的「路过 / 拆建筑」也会引出后续
    //    （success 对无骰选项是 null，`success !== false` 拦不住，2026-12-02 修）。
    if (ev.kind === "chain" && ev.chain && ev.chain.delaySec && ev.chain.next && opt.chainNext && success !== false) {
      const S = _Settle();
      if (S && S.scheduleEvent) S.scheduleEvent(state, ev.chain.next, member && member.id, ev.chain.delaySec, evInst);
      lines = (lines || []).concat(["一小时后再回来看看。"]);
    }
    // 唯一组封口（2026-12-04）：只有「走到终点且成功」才永久占用 state.uniqueDone。
    //   · 链根 / 中段成功不写 —— 链还在跑，排除靠 uniqueInFlight（pending/scheduled 里的本组事件）；
    //   · 任一步失败或放弃不写 —— 没有下一段预约、队列也就空了 → 自动释放，回池可重抽；
    //   · 没有 chain.next 的事件视为终点（单段事件、链的末段）。
    //   写在 pushReport 之前，让日报与标记同一笔存档落盘（app.js 的 evopt 分支结算后立刻 save）。
    if (ev.unique && state && success !== false
      && !(ev.kind === "chain" && ev.chain && ev.chain.next)) {
      if (!state.uniqueDone || typeof state.uniqueDone !== "object") state.uniqueDone = {};
      state.uniqueDone[ev.unique] = true;
    }
    title = interpolate(title, state, member, evInst);
    lines = (lines || []).map(l => interpolate(l, state, member, evInst));
    // 方案 A：一笔到底——标题是事件名（payload.title 已含），正文首行记你的选择，后面是结果。
    if (opt.label) lines = ["你的选择：" + interpolate(opt.label, state, member, evInst)].concat(lines);
    pushReport(state, title, lines, { factionId: evInst && evInst.factionId, factionName: evInst && evInst.factionName, memberId: member && member.id });

    const delayed = !!(ev.kind === "chain" && ev.chain && ev.chain.delaySec);
    const next = (!delayed && ev.kind === "chain" && ev.chain && success) ? (ev.chain.next || null) : null;
    if (uid && state) {
      if (!state.eventResolved || typeof state.eventResolved !== "object" || Array.isArray(state.eventResolved)) state.eventResolved = {};
      state.eventResolved[uid] = Date.now();
    }
    return { ok: true, success: success, next: next, title: title, lines: lines };
  }

  // 1D-D4/C1：待决事件的唯一结算出口（UI 与探针都必须走这里）。
  // 两阶段提交：先「摘卡 + 写已结算凭据」并落档，成功才发奖；落档失败整笔回滚，绝不重复发奖。
  function settlePending(state, uid, optIdx, saveFn, rng) {
    if (!state || !uid) return { ok: false, err: "参数错误" };
    // 先查结算凭据：重复点击/旧弹窗即使卡已摘除也要明确识别为 duplicate
    if (state.eventResolved && state.eventResolved[uid]) return { ok: false, duplicate: true, err: "该事件已结算" };
    const list = Array.isArray(state.pendingEvents) ? state.pendingEvents : [];
    const p = list.find(x => x && x.uid === uid);
    if (!p) return { ok: false, err: "待决事件不存在" };
    const ev = findById(p.eventId);
    if (!ev) {
      state.pendingEvents = list.filter(x => x.uid !== uid);
      try { if (saveFn) saveFn(state); } catch (e) {}
      return { ok: false, err: "事件定义不存在" };
    }
    // 2D：唯一组已通关时，即便旧档里遗留了同组待决卡也绝不再发一次唯一奖励。
    if (ev.unique && state.uniqueDone && state.uniqueDone[ev.unique])
      return { ok: false, duplicate: true, err: "该唯一事件已通关" };
    const snapshot = list.slice();
    if (!state.eventResolved || typeof state.eventResolved !== "object" || Array.isArray(state.eventResolved)) state.eventResolved = {};
    state.eventResolved[uid] = Date.now();
    state.pendingEvents = list.filter(x => x.uid !== uid);
    let saved = true;
    try { if (saveFn) saved = (saveFn(state) !== false); } catch (e) { saved = false; }
    if (!saved) {
      state.pendingEvents = snapshot;
      delete state.eventResolved[uid];
      return { ok: false, saveFailed: true, err: "存档失败，本次事件未结算" };
    }
    const r = resolveOption(state, ev, optIdx, p.memberId, rng, p, true);
    if (!r.ok && !r.deadlock) {
      // 未发奖的错误：连同凭据一起回滚，允许玩家重试；死卡则保持已摘除。
      state.pendingEvents = snapshot;
      delete state.eventResolved[uid];
      return r;
    }
    if (r.ok && r.next) {
      const nxt = findById(r.next);
      const S = _Settle();
      if (nxt && S && S.enqueuePending) S.enqueuePending(state, nxt, p.memberId, Date.now(), p);
    }
    if (r.ok) { try { if (saveFn) saveFn(state); } catch (e) {} }
    return r;
  }

  // 后注册事件（如 2026-12-01 采矿专项）：只追加，不改动既有 id/权重。
  function registerEvents(list) {
    if (!Array.isArray(list)) return 0;
    let n = 0;
    for (const e of list) {
      if (!e || !e.id || BY_ID[e.id]) continue;
      normalizeEvent(e);
      EVENTS.push(e); BY_ID[e.id] = e; n++;
    }
    if (n) auditTiers(list);
    return n;
  }

  // 启动归一化：把 events.js 自带的 31 条补齐 1B 结构；后注册事件走 registerEvents。
  for (const e of EVENTS) normalizeEvent(e);
  // 启动自检：若把 unique 写成非罕见，先喊一声（mining-events 注册时另查）。
  auditTiers(EVENTS);

  return {
    EVENTS, pick, pickGlobal, applyEvent, resolveOption, settlePending, applyDeltas, applySkill,
    checkRequire, findById, byActivity, countsByActivity,
    chanceOf, interpolate, registerEvents,
    normalizeEvent, cooldownLeftOf, markFired, memberRollIdx, unlocked, checkUnlock: unlocked,
    COOLDOWN_BY_RARITY, GLOBAL_RARITY_WEIGHT, GLOBAL_COOLDOWN_BY_RARITY,
    TIER_ORDER, TIER_SHARE, TIER_CN, tierOf, auditTiers,
  };
});
