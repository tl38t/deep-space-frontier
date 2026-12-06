// ================================================================
// 深空星疆 —— Data.ModuleEvolution：舱段势力进化图纸目录（2026-12-05）
//
// 设计正本：_demo/smelt-evolution-demo.html（用户 2026-12-05 拍板）
//   三条互斥路线，分别归属一家势力：
//     · study  深空研究院 → 全船 6 种有经验出口的舱段，加经验
//     · speed  孤星商社   → 仅精炼环，加速度
//     · yield  边陲矿业公会 → 仅精炼环，加产出
//
// ★ 覆盖范围铁律（用户拍板「确定是这六种」）：
//   study.types 只允许有真实经验出口的 6 种舱段。能源舱不驻舱；
//   泊位/指挥塔驻舱不涨技能（settle.js:1067「驻舱不涨技能」）。
//   给那三种发图纸就是死数据，禁加入。
//
// ★ 成本与门槛全部复用既有真值，不自创：
//   · relMin 取 Reputation.THRESHOLD 的友善600/尊敬3800/崇敬12600，
//     与各势力母舰蓝图的 relationReq 一致（见 ships.js BASE_HULLS）。
//   · 资源键取 Resources.ALL 已注册：lp / bp / he_gas / ni_alloy。
//   · 效率数值（0.15 / 0.05 / 0.08）与施工秒数是**提议值，待标定**。
//
// ⚠️ 图纸解锁状态**绝不写进 state.ownedBlueprints** —— FactionShop.migrate
//    会清空重建那个数组。本系统用 state.base.modules.evolutionBlueprints。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.ModuleEvolution = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.ModuleEvolution = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_LEVEL = 3;

  // steps[lv-1] = 升到 Lv.n 的一次性成本（首级即首次改造，不另收「图纸费」）。
  // 回退到 Lv0 时图纸分支仍保留，重新升级照价付，不返还已付资源。
  const BRANCHES = {
    study: {
      id: "study", factionId: "abyssal_inst", name: "研习型", tag: "加经验",
      icon: "◇", color: "#9b8fd0",
      types: ["smelt", "manufacture", "invent", "equip", "booster", "habitat"],
      relMin: 12600,                       // 崇敬（与深空研习母舰蓝图同门槛）
      valuePerLevel: 0.15,                 // 对应技能经验 +15%/级（提议值）
      effect: "对应技能经验 +15%/级",
      detail: "六种有经验出口的舱段通用；同类技能取最高，不连乘。",
      steps: [
        { lp: 50,  bp: 2, sec: 900 },
        { lp: 110, bp: 4, sec: 1800 },
        { lp: 200, bp: 7, sec: 3600 },
      ],
    },
    speed: {
      id: "speed", factionId: "lone_star", name: "速炼环", tag: "加速度",
      icon: "⚡", color: "#d8c07a",
      types: ["smelt"],
      relMin: 3800,                        // 尊敬（与孤星商队母舰蓝图同门槛）
      valuePerLevel: 0.05,                 // 精炼耗时 ×0.95/级（提议值）
      effect: "精炼耗时 ×0.95/级",
      detail: "与特化格/组合等乘区同层，最外层夹在 0.65~1；其他加速堆满后收益会被吃掉。",
      steps: [
        { lp: 45,  he_gas: 12, sec: 900 },
        { lp: 100, he_gas: 26, sec: 1800 },
        { lp: 180, he_gas: 44, sec: 3600 },
      ],
    },
    yield: {
      id: "yield", factionId: "mining_guild", name: "富矿精炼环", tag: "加产出",
      icon: "⚗", color: "#b5793f",
      types: ["smelt"],
      relMin: 600,                         // 友善（与矿脉工造方舟蓝图同门槛）
      valuePerLevel: 0.08,                 // 矿材产量 +8%/级（提议值）
      effect: "矿材产量 +8%/级",
      detail: "所有精炼配方的矿材产出连乘；经验按批发，不会被削。",
      steps: [
        { lp: 40,  ni_alloy: 20, sec: 900 },
        { lp: 90,  ni_alloy: 50, sec: 1800 },
        { lp: 160, ni_alloy: 90, sec: 3600 },
      ],
    },
  };

  const ORDER = ["study", "speed", "yield"];

  function branchOf(id) { return BRANCHES[id] || null; }
  function all() { return ORDER.map(id => BRANCHES[id]); }
  // 某舱段类型可走哪些路线（UI 与引擎共用，禁各写一份白名单）
  function branchesFor(type) { return ORDER.filter(id => BRANCHES[id].types.indexOf(type) >= 0); }
  function costOf(id, level) {
    const b = BRANCHES[id];
    if (!b || !Number.isFinite(level) || level < 1 || level > MAX_LEVEL) return null;
    return b.steps[level - 1] || null;
  }
  function costLabel(id, level) {
    const c = costOf(id, level);
    if (!c) return "";
    const NM = (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Resources)
      ? window.NSK.Data.Resources : null;
    const nameOf = k => (NM && NM.meta ? (NM.meta(k) || {}).name : null) || k;
    const out = [];
    for (const k in c) {
      if (k === "sec") continue;
      out.push(nameOf(k) + " " + c[k]);
    }
    return out.join(" + ");
  }

  return {
    MAX_LEVEL, BRANCHES, ORDER, branchOf, all, branchesFor, costOf, costLabel,
  };
});
