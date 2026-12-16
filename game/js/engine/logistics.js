// ================================================================
// 深空星疆 —— Engine.Logistics：物流效率系统（§1.2）
// 公式：最终效率 = clamp(100% − 20%×跳数 + 物流补偿, 0%, 100%)；补偿软顶 40%。
// ★ 2026-12-07 用户定案：物流岗改为驻「舰队泊位 · 星际物流」岗位，补偿改**瞬时模型**：
//   补偿 = min(40%, 1% × 驻员驾驶等级)，人在就有、撤员即失效，不累积、不存盘。
//   旧「派到星系 + 每秒累积 + 自动抽缓冲」整套退役（累积 3 分钟就永久满额，会让距离惩罚形同虚设）。
// 远程提取（Sites.remoteCollect）与远程采矿的产出 × 物流效率（独立乘区）。
//
// ⚠️ 标定待定：HOP_PENALTY / COMP_CAP / COMP_PER_LEVEL 为提议值，改这里即可。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Logistics = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Logistics = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);

  // —— 标定常量（2026-12-07 定案，数值为提议值）——
  const HOP_PENALTY = 0.20;   // 每跳距离惩罚 -20%
  const COMP_CAP = 40;        // 物流补偿软顶 40%（L40 驾驶封顶）
  const COMP_PER_LEVEL = 1;   // 每级驾驶给 1% 补偿：L10 抵消 1 跳、L20 抵消 2 跳、L40 封顶

  function ensure(state) { if (!state.logistics) state.logistics = { compensation: 0 }; }

  // 成员技能等级（惰性取 Settle：本模块在 settle.js 之前加载，运行时已就绪）
  function skillLvOf(m, key) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const S = E && E.Settle;
    if (!S || !S.levelOf || !m || !m.skills) return 1;
    return S.levelOf(m.skills[key] || 0);
  }

  // 母舰到作业节点的最短跳数（BFS，复用 StarMap.shortestHops）
  function hopsTo(state, nodeId) {
    if (!state.starMap || !Data || !Data.StarMap || !Data.StarMap.shortestHops) return 0;
    if (!nodeId) return 0;
    return Data.StarMap.shortestHops(state.starMap, state.base.nodeId, nodeId);
  }

  // 物流补偿软顶：基准 COMP_CAP（40%）；装了「物流泊位」2 级舱段 +10pp → 50%（2026-12-14 v6）
  function compCapOf(state) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const ME = E ? E.ModuleEvolution : null;
    const bonus = (ME && ME.logisticsCompCapBonus) ? (Number(ME.logisticsCompCapBonus(state)) || 0) : 0;
    return COMP_CAP + Math.max(0, bonus);
  }
  // 物流补偿（瞬时）：只认「舰队泊位 · 星际物流」驻员，按驾驶等级即时给出，不累积、不存盘。
  // 旧存档残留的 logistics.compensation 在这里清掉，避免 UI 读过期值。
  function compensationOf(state) {
    ensure(state);
    if (state.logistics.compensation) state.logistics.compensation = 0;
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const B = E && E.Base;
    const w = (B && B.dockDutyOf) ? B.dockDutyOf(state, "logistics") : null;
    if (!w) return 0;
    const S = E && E.Settle;
    const lv = (S && S.skillLvOf) ? S.skillLvOf(state, w, "piloting") : skillLvOf(w, "piloting");
    // 2026-12-15 单位统一：词条/潜能均以**小数**存（词条 0.05 = +5 个百分点、潜能 0.03 = +3pp），
    //   这里 ×100 换算成百分点（此前漏乘让 +5pp 词条只值 0.05pp ⇒ 存量实际收益按说明值恢复，见交付偏离项）。
    return Math.min(compCapOf(state), COMP_PER_LEVEL * lv + (w.mods?.logistics || 0) * 100);
  }

  // 兼容旧调用点：补偿已不需要按 dt 累积，这里只清残留值。
  function accumulate(state, dt) { compensationOf(state); }

  // 距离惩罚：基础 HOP_PENALTY，受精通点「航线优化」按级下调（惰性取用 Mastery，最低 5%），
  //   再被科技树·航线优化减项进一步下压（两条独立减项，非重复逻辑）。
  function hopPenaltyOf(state) {
    const M = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
    // 军团精通·航线优化：每级减 1 个百分点（保留既有每跳下限 5%）
    let pen = HOP_PENALTY - ((M && M.supportRoutePenalty) ? M.supportRoutePenalty(state) : 0);
    pen = Math.max(0.05, pen);
    const T = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    if (T && T.hopReduce) pen = Math.max(0.05, pen - T.hopReduce(state));
    return pen;
  }

  // 最终物流效率（独立乘区）：clamp(1 − penalty×hops + comp/100, 0, 1)
  function efficiency(hops, compensation) {
    return Math.max(0, Math.min(1, 1 - HOP_PENALTY * (hops || 0) + (compensation || 0) / 100));
  }

  // 给定作业节点，返回该作业受物流影响后的效率（含精通点强化后的距离惩罚）
  //   军团精通·物流网络：已在补偿与距离之后，对「可达且正在作业」的远程岗位保底 60%。
  //   hops<0（不可达）不套保底；未开放/停工由调用方门禁决定（本函数不绕过）。
  function jobEfficiency(state, nodeId) {
    ensure(state);
    const pen = hopPenaltyOf(state);
    const hops = hopsTo(state, nodeId);
    let eff = Math.max(0, Math.min(1, 1 - pen * hops + compensationOf(state) / 100));
    const M = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
    if (M && M.supportNetwork && M.supportNetwork(state) && hops >= 0 && nodeId) {
      const node = (state.starMap && Data && Data.StarMap && Data.StarMap.nodeById) ? Data.StarMap.nodeById(state.starMap, nodeId) : null;
      if (node) eff = Math.max(eff, 0.60);
    }
    return eff;
  }

  // 行星开发产出资源：由 planetType 映射 PLANET 资源 id（planet_lava…）
  function resourceForPlanetType(type) {
    if (!Data || !Data.Resources || !Data.Resources.PLANET) return null;
    const P = Data.Resources.PLANET;
    for (const k in P) { if (P[k].planetType === type) return k; }
    return null;
  }

  // 行星开发丰度（2026-12-15）：优先读星图行星的 body.abundance（按节点 band 定档 0.80~2.40，
  //   由 Data.StarMap.planetAbundance 生成，UI 直接显示这个值）。
  //   旧档/外部构造的 body 没有该字段时，回退旧口径「body.id 哈希 0.8~1.4」兜底。
  function planetRichness(body) {
    if (!body) return 1;
    const ab = Number(body.abundance);
    if (ab > 0) return ab;
    if (!body.id) return 1;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < body.id.length; i++) { h ^= body.id.charCodeAt(i); h = Math.imul(h, 16777619); }
    const r = ((h >>> 0) % 1000) / 1000; // 0..1
    return 0.8 + r * 0.6;
  }

  return { ensure, accumulate, efficiency, hopsTo, jobEfficiency, hopPenaltyOf, compensationOf, compCapOf, resourceForPlanetType, planetRichness, HOP_PENALTY, COMP_CAP, COMP_PER_LEVEL };
});
