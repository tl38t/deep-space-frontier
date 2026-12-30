// ================================================================
// 深空星疆 —— Engine.EquipmentEnhance：装备等级强化（2026-11-29，照 1 代生效版）
// 真值：1 代 lib/systems/equipment-enhancement.js + core/selectors.js:2681-2694。
// 本作适配：等级存实例 state.equipInstances[uid].level；库存是 itemId→计数池，
//   里程碑「同型号 +0 件」从计数池扣；精炼矿集合由 recipes.js SMELT 派生，排除泰坦合金。
//   成功率共用本作 EnhancementChance（用户两次否决 1 代硬封顶 0.30）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.EquipmentEnhance = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.EquipmentEnhance = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function NSK() { return (typeof window !== "undefined" && window.NSK) ? window.NSK : null; }

  function normalizeLevel(v) {
    const n = Math.floor(Number(v) || 0);
    return n > 0 ? n : 0;
  }

  // 效果倍率与考古例外，统一走实例层（单一真值，防两处公式漂移）。
  function effectMultiplier(level) {
    const EI = NSK() && NSK().Core ? NSK().Core.EquipInstances : null;
    return EI ? EI.effectMultiplier(level) : (1 + 0.005 * normalizeLevel(level) + 0.025 * Math.floor(normalizeLevel(level) / 5));
  }

  // 精炼矿集合：SMELT 中「原矿 → 矿材」的 8 键，数据驱动，泰坦合金不入（本作扩展决定）。
  function refinedKeys() {
    const N = NSK(), R = N && N.Data ? N.Data.Recipes : null;
    if (!R || !Array.isArray(R.SMELT)) return [];
    const out = [];
    for (const r of R.SMELT) {
      const ins = Object.keys(r.in || {});
      if (ins.some(k => /_ore$/.test(k)) && r.out && out.indexOf(r.out) < 0) out.push(r.out);
    }
    return out;
  }

  function defOf(itemId) {
    const N = NSK(), Eq = N && N.Data ? N.Data.Equipment : null;
    return (Eq && Eq.byId && itemId) ? Eq.byId(itemId) : null;
  }

  // 1 代分类：势力 / 联盟 / 死亡空间（标准、监督者）/ 签名装 才在里程碑额外收同型号 +0 件。
  function categoryOf(def) {
    if (!def || !def.id) return "normal";
    if (def.signature) return "signature";
    if (def.sourceDeathspaceId || def.deathspaceVariant) {
      return def.deathspaceVariant === "supervisor" ? "deathspace-supervisor" : "deathspace-standard";
    }
    if (def.faction === "alliance") return "alliance";
    if (def.faction === "angel" || def.faction === "blood" || def.faction === "sansha") return "faction";
    return "normal";
  }

  function needsDonor(def) {
    const c = categoryOf(def);
    return c === "signature" || c === "alliance" || c === "faction"
      || c === "deathspace-standard" || c === "deathspace-supervisor";
  }

  // 目标等级 L = 当前等级 + 1，单次尝试成本（失败照扣）。
  // 返回 { res:{矿键:数量}, donor:itemId|null, targetLevel:L }，无定义返回 null。
  function costOf(itemId, L) {
    const def = defOf(itemId);
    if (!def) return null;
    L = Math.max(1, normalizeLevel(L));
    const n = 0.5 + 0.10 * L + 0.5 * Math.floor(L / 5);
    const res = {};
    for (const k of refinedKeys()) {
      if (!(k in (def.cost || {}))) continue;
      res[k] = Math.max(1, Math.ceil((Number(def.cost[k]) || 0) * n));
    }
    return {
      res: res,
      donor: (L % 5 === 0 && needsDonor(def)) ? String(itemId) : null,
      targetLevel: L
    };
  }

  function memberSkillLevel(member, key) {
    const N = NSK(), S = N && N.Engine ? N.Engine.Settle : null;
    const xp = (member && member.skills) ? (member.skills[key] || 0) : 0;
    if (S && S.levelOf) return S.levelOf(xp);
    return 1 + Math.floor(Math.log(xp / 1000 + 1) / Math.log(1.1));
  }

  function enhancementSkillInfo(state, fallbackMember, slotId) {
    const N = NSK(), Base = N && N.Engine ? N.Engine.Base : null;
    if (state && Base && Base.stationWorker) {
      const w = Base.stationWorker(state, "build", slotId);
      const member = w ? w.member : null;
      return { member: member, name: member ? member.name : null, level: memberSkillLevel(member, "manufacture") };
    }
    return { member: fallbackMember || null, name: fallbackMember ? fallbackMember.name : null,
      level: memberSkillLevel(fallbackMember, "manufacture") };
  }

  function successChance(state, member, itemId, L, slotId) {
    const def = defOf(itemId);
    if (!def) return 0;
    const N = NSK();
    const Ch = (N && N.Engine) ? N.Engine.EnhancementChance : null;
    if (!Ch || !Ch.chance) return 0;
    const info = enhancementSkillInfo(state, member, slotId);
    return Ch.chance(info.level, Math.max(1, Number(def.manufactureLevelReq || def.level) || 1), normalizeLevel(L));
  }

  // 成功给 manufacture 经验（1 代：round(baseXp×(1+0.2L)×2)；失败 0）。
  function successXp(itemId, L) {
    const def = defOf(itemId);
    return Math.round(((def && Number(def.xp)) || 0) * (1 + 0.2 * normalizeLevel(L)) * 2);
  }

  function preview(state, member, itemId, L, slotId) {
    const def = defOf(itemId);
    if (!def) return null;
    L = normalizeLevel(L);
    const cost = costOf(itemId, L + 1);
    const info = enhancementSkillInfo(state, member, slotId);
    return {
      itemId: String(itemId), name: def.name || "未知装备", fromLevel: L, toLevel: L + 1,
      cost: cost, chance: successChance(state, member, itemId, L, slotId),
      req: Math.max(1, Number(def.manufactureLevelReq || def.level) || 1),
      eng: info.level, workerName: info.name,
      multiplier: effectMultiplier(L), previewMultiplier: effectMultiplier(L + 1),
      milestone: (L + 1) % 5 === 0, xp: successXp(itemId, L), category: categoryOf(def)
    };
  }

  return {
    normalizeLevel, effectMultiplier, refinedKeys, defOf, categoryOf, needsDonor,
    costOf, memberSkillLevel, successChance, successXp, preview
  };
});
