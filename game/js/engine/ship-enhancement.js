// ================================================================
// 深空星疆 —— Engine.ShipEnhancement：舰船强化等级加成（§14 舰船装配）
// 机制复刻 1 代（EVE-IDLE）getShipEnhancementBonuses：每 5 级一档，blocks=floor(L/5)、rem=L%5。
// IP 解耦：无 EVE 裸名。中文名由 UI 层处理。
// 适配：深空星疆成员以单舰执行全部活动（考古/战斗/工业），故所有舰都同时给
//   hp / 伤害 / 考古扫描 三项倍率（1 代考古舰才给扫描，此处放宽以让强化对考古有意义）。
//   工业倍率仅工业舰生效（当前成员舰无工业舰，恒 1）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.ShipEnhancement = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.ShipEnhancement = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function normalizeLevel(value) { return Math.max(0, Math.floor(Number(value) || 0)); }

  // 强化倍率（纯函数，存档无关）
  // 返回 { hpMultiplier, damageMultiplier, archaeologyScanMultiplier, industryMultiplier }
  function getBonuses(shipId, enhancementLevel) {
    const level = normalizeLevel(enhancementLevel);
    const blocks = Math.floor(level / 5);
    const remainder = level % 5;
    const growth = 1 + blocks * 0.05 + remainder * 0.005;          // +5%/档，+0.5%/余级
    const damage = 1 + blocks * 0.025 + remainder * 0.0025;         // +2.5%/档
    return {
      hpMultiplier: growth,
      damageMultiplier: damage,
      archaeologyScanMultiplier: growth,                            // 放宽：成员舰均享扫描成长
      industryMultiplier: 1,                                        // 工业舰另行开启
    };
  }

  // 是否为里程碑等级（每 5 级）
  function isMilestone(level) {
    const n = normalizeLevel(level);
    return n > 0 && n % 5 === 0;
  }

  // ---- ② 2 代强化系统：成本 / 成功率预览 / 入队前置（实装 2026-11-10）----
  // 材料曲线：指数 N(L)=2^floor(L/5)（用户选定「最陡硬核墙」）。
  function N(L) { return Math.pow(2, Math.floor(normalizeLevel(L) / 5)); }

  // 强化需求使用舰船数据中的实际制造技能要求，不再使用简化的舰级刻度。
  function reqOf(shipId) {
    const Ships = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
    const ship = Ships && Ships.shipById ? Ships.shipById(shipId) : null;
    return Math.max(1, Number(ship && ship.manufactureLevelReq) || 1);
  }

  // 成员某技能等级（经验→等级，无封顶，复用 Settle.levelOf；Settle 晚注册则惰性取用）
  function memberSkillLevel(member, key) {
    const Settle = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
    const xp = (member && member.skills) ? (member.skills[key] || 0) : 0;
    if (Settle && Settle.levelOf) return Settle.levelOf(xp);
    return 1 + Math.floor(Math.log(xp / 1000 + 1) / Math.log(1.1)); // 兜底（与 Settle.levelOf 同口径）
  }

  // 强化概率使用总装船坞当前驻舱成员；无人驻舱按基础 Lv1 计算。
  function enhancementWorker(state, fallbackMember, slotId) {
    const Base = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    if (state && Base && Base.stationWorker) {
      const w = Base.stationWorker(state, "build", slotId);
      return { member: w ? w.member : null, name: w && w.member ? w.member.name : null };
    }
    return { member: fallbackMember || null, name: fallbackMember ? fallbackMember.name : null };
  }
  function skillInfo(state, fallbackMember, slotId) {
    const w = enhancementWorker(state, fallbackMember, slotId);
    return { eng: memberSkillLevel(w.member, "manufacture"), workerName: w.name };
  }

  // 升到 L→L+1 的单次成本（强化「每次尝试」=升一级，失败照扣）。返回资源键→数量 的 dict。
  //   · 三件套组件：ship.cost 全部键 × N(L)（与造船同源，随等级指数递增）
  //   · 星币：按舰级基础 × N(L)（提议值，待标定；7 档表逐值对齐拆档前 classTier）
  //   · 泰坦舰额外料：星骸钛晶×2 / 相位铱核×1 × N(L)（虫洞事件产出，暂挂虫洞）
  function getCost(state, member, shipId, L) {
    L = normalizeLevel(L);
    const Ships = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
    const ship = Ships ? Ships.shipById(shipId) : null;
    if (!ship) return null;
    const n = N(L);
    const cost = {};
    // 2026-11-29：造船已走 shipBuildCost()（含 SHIP_MATERIAL_COST 的加密数据/深层数据），
    // 强化报价必须同源，否则 L0 强化漏掉这批料。
    const buildCost = Ships.shipBuildCost ? Ships.shipBuildCost(shipId) : ship.cost;
    for (const k in (buildCost || {})) cost[k] = (buildCost[k] || 0) * n;
    const cls = Ships ? Ships.shipClassOf(shipId) : 1;
    // ★ 2026-12-04：本表是 1 代 SHIP_ENHANCEMENT_ISK_BY_TIER 的 ISK 量级（5万~200万），
    //   必须 ÷46 换成本作星币（唯一汇率见 data/resources.js ISK_TO_CREDITS）。
    //   1 代设计锚点「单次 ≈ 该档满装小时收入的 2.5%，0→20 满强化 ≈ 2 小时 farm」，
    //   换算后本作同样成立（band1 约 6 万星币/小时 ⇒ 单次 1,087 ≈ 1.8%）。
    //   不换算的话相对战斗收益会贵 46 倍（满强化从 2 小时变 33 小时），强化单酬劳也跟着虚高。
    const creditsBaseIsk = ({ 1: 50000, 2: 50000, 3: 200000, 4: 600000, 5: 600000, 6: 1000000, 7: 2000000 })[cls] || 50000;
    const R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const rate = (R && Number(R.ISK_TO_CREDITS) > 0) ? Number(R.ISK_TO_CREDITS) : 46;
    const creditsBase = Math.max(1, Math.round(creditsBaseIsk / rate));
    cost.credits = creditsBase * n;
    if (cls >= 7) {
      cost.star_corpse_titanium = (cost.star_corpse_titanium || 0) + 2 * n;
      cost.phase_iridium_core = (cost.phase_iridium_core || 0) + 1 * n;
    }
    return cost;
  }

  // 强化预览：成本 + 成功率 + 升后加成（供 UI 展示，不落库）
  function getPreview(state, member, shipId, L, slotId) {
    const cost = getCost(state, member, shipId, L);
    if (!cost) return null;
    const Ships = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
    const ship = Ships ? Ships.shipById(shipId) : null;
    if (!ship) return null;
    const req = reqOf(shipId);
    const info = skillInfo(state, member, slotId);
    const eng = info.eng;
    const Ch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.EnhancementChance : null;
    const chanceVal = Ch ? Ch.chance(eng, req, L) : 0;
    const bonusAfter = getBonuses(shipId, L + 1);
    return { cost: cost, chance: chanceVal, req: req, eng: eng, workerName: info.workerName, fromLevel: L, toLevel: L + 1, bonusAfter: bonusAfter };
  }

  // 强化队列每次结算都读取当前总装船坞驻舱成员。
  function successChance(state, shipId, L, fallbackMember, slotId) {
    const info = skillInfo(state, fallbackMember, slotId);
    const Ch = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.EnhancementChance : null;
    return Ch ? Ch.chance(info.eng, reqOf(shipId), L) : 0;
  }

  return { normalizeLevel, getBonuses, isMilestone, N, reqOf, memberSkillLevel, successChance, getCost, getPreview };
});
