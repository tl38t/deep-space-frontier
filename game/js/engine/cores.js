// ================================================================
// 深空星疆 —— Engine.Cores：空间站核心（宇宙奇珍）效果出口（2026-12-13）
//
// ★ 来龙去脉：
//   1 代 js/systems/station.js:1941-1995 有「空间站四核心 + 先驱核心」，持有即给对应产线
//   **后勤倍率 +0.10**（先驱 +0.30，加算、非乘算），实质是「该产线周期时间 ÷(1+0.10…)」。
//   本作没有 1 代那套 logisticsMult 底座（state.base.bodyLevel 只做门禁与队列容量，不提供速度倍率），
//   硬造一层就是「全部产线提速」——用户 2026-12-13 明确否决：
//     「不能做全部产线提速，就是单纯强化所有同类舱段」。
//   ⇒ 作用点改到**舱段本身的驻舱工位**：
//     该类型每一座舱段（不论 1 级 / 2 级）的驻舱者技能系数 ×1.5，
//     即每级 2% → 3%（base.js stationSpeedMult 唯一接线点）。
//     不进 effDur 的任何产线乘区、不改产量 / 掉落 / 成功率 / 电网。
//
// ★ 为什么 A 组选「工位效率」而不是「队列槽」：
//   本作 queueCap = 本体等级基础位 + (同类座数 − 1)，是**顺序列队的排队位**（不是并行槽，见下）；
//   加位不增产能，只减少玩家回来手动续排的次数，因此它是独立的第二条轴（B 组），
//   与「让同一批做得更快」的工位效率互不替代。两条轴各自一套奇珍，A 组在 band3-7、B 组在 band1-3。
//
// ★ 2026-12-13 更正（此前本文件与对话里都写错过，以这段为准）：
//   「每座 +1 队列槽 = +50%~+75% 产能」是**错的**。本作 production.js:477-489 已是 1 代
//   activeIndex 单活动项模型 —— 一次只推队首，队列里后面的项 startedAt=cursor，等前项跑完才起表；
//   而且批量控件有「连续 ×9999」，单一项就能跑到原料耗尽。
//   ⇒ 排队位对产能的影响是 0。queueCap 的真实语义只有「同一队列能预排多少种不同配方」。
//   它自带成本：入队即扣原料（enqueue 里 spend），排得越多提前压住的原料越多。
//
// ★ 数值架构（唯一出口，禁在 UI / production 里另写一份）：
//     stationEffMult(state, type) → 1.5 或 1     ← A 组（工位效率）
//     queueBonusOf(state, queueType) → 2 或 0    ← B 组（排队深度）
//     SKILL_COEF_BASE=0.02 × stationEffMult ⇒ 该类驻舱者每级技能的实际系数
//   先驱核心只覆盖 A 组四类，与专属核心**取同一个系数**（1.5），不叠乘 —— 1 代先驱是「全局 +0.30」
//   而不是「四核心各 +0.10 再叠一层」，本作按「四类全给 1.5」对齐，避免 1.5² 的意外放大。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Cores = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Cores = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 该类舱段的驻舱技能系数倍率（1 = 无核心）。
  // ⚠️ 待标定：1.5 ⇒ 技能 10 级时耗时倍率 0.8333 → 0.7692，实测提速 +8.33%；
  //   技能 3 级 +2.83%、20 级 +14.29%。1 代核心是 +7.4%（本体满级）~+10%（本体 Lv0）。
  const STATION_EFF_MULT = 1.5;

  // 舱段类型 → 专属核心资源键（唯一映射表）。
  // 只覆盖 1 代真实存在的四条自动产线；energy / dock / command / habitat / invent 1 代无对应核心，
  // 故意不给（不是漏），否则又要自创五条新语义。
  const TYPE_CORE = {
    smelt: "cosmic_smelt",
    manufacture: "cosmic_ship_eng",
    equip: "cosmic_equip_eng",
    booster: "cosmic_booster",
  };
  const PRECURSOR_KEY = "cosmic_precursor";

  // 全部核心键（掉落 / 图鉴 / 仓库展示用；顺序 = 1 代 smelt→shipEng→equipEng→booster→precursor）。
  const CORE_KEYS = [TYPE_CORE.smelt, TYPE_CORE.manufacture, TYPE_CORE.equip, TYPE_CORE.booster, PRECURSOR_KEY];

  // ================================================================
  // B 组：排队深度（2026-12-13）—— 一个奇珍对应一条产线的顺序列队排队位
  // ----------------------------------------------------------------
  // ⚠️ 键名是**队列类型**（state.base.industry.<type>Queue 的 <type>），不是舱段类型名：
  //   队列类型与舱段类型今天是同名一一对应（smelt/manufacture/equip/booster），但两者
  //   语义不同（编制门禁 / 电网走舱段类型；排队位走队列类型），故分表登记，禁互相复用。
  // ⚠️ 不要给 invent（科研）配：用户 12-13 明确「科研不要」。
  // ================================================================
  const QUEUE_CORE = {
    smelt: "cosmic_kaiber",
    manufacture: "cosmic_primordium",
    equip: "cosmic_zerofield",
    booster: "cosmic_spice",
  };
  // 每枚给几位。⚠️ 待标定：+2 ⇒ 精炼/总装/制造 2→4 位、反应 3→5 位。
  //   取 +2 的理由：+1 在 2 位的底座上只多排一种配方，玩家几乎感知不到；
  //   +3 会让队列长到一屏看不完，且入队即扣料的预压成本翻倍。
  const QUEUE_BONUS = 2;

  function res(state) {
    if (!state || !state.res || typeof state.res !== "object") return null;
    return state.res;
  }

  // 持有判定：只认 state.res 真值（>0），与 1 代「obtained && 库存>0」同口径。
  // 不进 state.cosmic* 之类的镜像字段 —— 单真源，避免掉落后两处不同步。
  function held(state, key) {
    const r = res(state);
    if (!r || !key) return false;
    return (Number(r[key]) || 0) > 0;
  }

  function heldAny(state) {
    for (let i = 0; i < CORE_KEYS.length; i++) if (held(state, CORE_KEYS[i])) return true;
    return false;
  }

  // 该舱段类型由哪枚核心强化（无专属核心时返回先驱键或 null；UI 文案用）。
  function coreOfType(state, moduleType) {
    const own = TYPE_CORE[moduleType];
    if (!own) return null;                       // 非四条产线：1 代没有对应核心，先驱也不管
    if (held(state, own)) return own;
    if (held(state, PRECURSOR_KEY)) return PRECURSOR_KEY;
    return own;                                   // 未持有：返回「本该是哪一枚」，供 UI 提示
  }

  // ★ 唯一效果出口：该类舱段的驻舱技能系数倍率。
  //   base.js stationSpeedMult 用它把 0.02/级 变成 0.02×mult/级；其余任何地方要判断
  //   「这枚核心是否生效」都走这里，别自己读 state.res。
  // ⚠️ 非四条自动产线（energy / dock / command / habitat / invent）一律 1 —— **先驱核心也不扩到这里**。
  //   1 代只有冶炼/船坞/装备/增强剂四条自动线有核心（station.js LINE_CORE_TAG），
  //   给其余舱段加成就等于自创第五条语义，用户 12-13 明确只要「同类舱段」。
  function stationEffMult(state, moduleType) {
    if (!moduleType) return 1;
    const own = TYPE_CORE[moduleType];
    if (!own) return 1;
    if (held(state, own)) return STATION_EFF_MULT;
    if (held(state, PRECURSOR_KEY)) return STATION_EFF_MULT;
    return 1;
  }

  // UI 用：该类型当前生效的额外系数转成人话（没有核心时返回空串）。
  function effTextOf(state, moduleType) {
    const m = stationEffMult(state, moduleType);
    if (!(m > 1)) return "";
    const key = coreOfType(state, moduleType);
    const R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const name = (R && R.meta && key) ? ((R.meta(key) || {}).name || key) : key;
    return name + "：驻舱工位效率 ×" + m + "（技能每级 2% → " + (0.02 * m * 100).toFixed(0) + "%）";
  }

  // ★ B 组唯一出口：该产线的排队位加成（0 或 QUEUE_BONUS）。
  //   base.js queueCap 唯一接线点；其余地方判断「这枚排队奇珍是否生效」都走这里。
  function queueBonusOf(state, queueType) {
    if (!queueType) return 0;
    const key = QUEUE_CORE[queueType];
    if (!key) return 0;                 // 无对应奇珍的队列（invent / module）：恒 0，不猜
    return held(state, key) ? QUEUE_BONUS : 0;
  }

  // UI 用：该队列当前生效的排队位加成文案（没有时返回空串）。
  function queueTextOf(state, queueType) {
    const n = queueBonusOf(state, queueType);
    if (!(n > 0)) return "";
    const key = QUEUE_CORE[queueType];
    const R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const name = (R && R.meta && key) ? ((R.meta(key) || {}).name || key) : key;
    return name + "：排队位 +" + n;
  }

  return {
    STATION_EFF_MULT, TYPE_CORE, PRECURSOR_KEY, CORE_KEYS,
    QUEUE_CORE, QUEUE_BONUS,
    held, heldAny, coreOfType, stationEffMult, effTextOf, queueBonusOf, queueTextOf,
  };
});
