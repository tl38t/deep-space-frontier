// ================================================================
// 深空星疆 —— Engine.Archaeology：残骸场考古结算（§13 扩展，§14 接舰船装配）
// 机制复刻 1 代（EVE-IDLE）扫描强度模型；纯函数 + 确定性 RNG（state.archCounter + state.rngSeed），
// 存档重载可复现。全部中文解耦（IP 铁律）。
//
// 成功率 = clamp(0.50 + (扫描强度 − 难度) × 0.01, 0.05, 0.95)
//   扫描强度 = 考古技能等级 + 舰船扫描×强化倍率 + 装配 archaeologyScan
// 周期缩短 = 装配 archaeologyCycleReduction（封顶 0.50）
// 稀有掉率 = 装配 archaeologyDecoder（1 代通用键）
// 反噬：失败按档位比例扣成员三防船体（shield→armor→structure），受稳定器减免；
//   非致命免伤（archaeologyNonFatalAvoid）概率完全规避；扣空置 destroyed。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Archaeology = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Archaeology = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);
  const Core = (typeof window !== "undefined" ? window.NSK.Core : null);
  const Settle = (typeof window !== "undefined" ? window.NSK.Engine ? window.NSK.Engine.Settle : null : null);
  const ShipEnh = (typeof window !== "undefined" && window.NSK.Engine) ? window.NSK.Engine.ShipEnhancement : null;
  // 欠薪掉率乘区（2026-12-07）：只作用于考古「物品掉落概率」，不扰动 rng 消耗次数。
  function _wageDrop(state) {
    const W = (typeof window !== "undefined" && window.NSK.Engine) ? window.NSK.Engine.Wage : null;
    return W ? W.dropChanceMult(state) : 1;
  }

  // 考古评分：等级 + 热忱加成（major +0.6 / minor +0.2 等效等级）
  // state 可选：传了就把「潜能芯片 · 考古」的全团 +5 级算进去。
  function skillScore(m, state) {
    const lvl = (Settle && state && Settle.skillLvOf)
      ? Settle.skillLvOf(state, m, "archaeology")
      : (Settle ? Settle.levelOf(m.skills.archaeology || 0) : Math.floor((m.skills.archaeology || 0) / 1000));
    const p = m && m.passion && m.passion.archaeology;
    const bonus = p === "major" ? 0.6 : p === "minor" ? 0.2 : 0;
    return lvl + bonus;
  }

  // 聚合成员装配的全部装备加成（按 bonus 键求和）。返回 { archaeologyScan, archaeologyStabilizer, ... }
  // s = state（2026-11-28 装备实例化：fitted 存实例 uid，须经实例层解析成 itemId）。
  function fittedBonuses(m, s) {
    const out = {};
    if (!m || !m.fitted) return out;
    const NSK = (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
    const EI = NSK && NSK.Core ? NSK.Core.EquipInstances : null;
    const RR = NSK && NSK.Engine ? NSK.Engine.RigResonance : null;
    // high/mid/low 三槽：普通装备加成同键求和（实例解析）
    for (const slot of ["high", "mid", "low"]) {
      const arr = m.fitted[slot] || [];
      for (const ref of arr) {
        // 实例层解析：真实存档 ref=uid → itemId；探针裸 id → 原样回退。
        const b = EI ? EI.bonusesOf(s, ref) : _fallbackBonuses(ref);
        for (const k in b) out[k] = (out[k] || 0) + b[k];
      }
    }
    // rig 槽：走谐振聚合（基础值按 stackGroup 分组降序施惩罚 + 词条谐振外直加）
    if (RR && RR.modifiersOf) {
      const rigMods = RR.modifiersOf(s, m);
      for (const k in rigMods) out[k] = (out[k] || 0) + rigMods[k];
    } else {
      // 谐振模块未加载时的兜底（探针旧加载列表）：rig 槽按普通求和
      for (const ref of (m.fitted.rig || [])) {
        const b = EI ? EI.bonusesOf(s, ref) : _fallbackBonuses(ref);
        for (const k in b) out[k] = (out[k] || 0) + b[k];
      }
    }
    return out;
  }
  // 无实例模块时的兜底：直接按裸 id 查定义（与改造前等价）。
  function _fallbackBonuses(id) {
    const Eq = (typeof window !== "undefined" && window.NSK.Data) ? window.NSK.Data.Equipment : null;
    const eq = Eq ? Eq.byId(id) : null;
    return (eq && eq.bonuses) ? eq.bonuses : {};
  }

  // 扫描强度（成功率分子）：技能 + 舰船扫描×强化倍率 + 装配扫描
  // s = state（装备实例化后 fitted 解析需要）；preFit 传入时跳过装配聚合。
  function scanStrength(m, preFit, s, probe = s ? selectedProbeOf(s) : null) {
    const score = skillScore(m, s);
    let shipScan = 0, shipMul = 1;
    if (m && m.shipId) {
      const shipCfg = Data && Data.Ships ? Data.Ships.shipById(m.shipId) : null;
      shipScan = (shipCfg && (shipCfg.archaeologyScanStrength || (shipCfg.bonuses && shipCfg.bonuses.archaeologyScanStrength))) || 0;
      if (ShipEnh) {
        // 2026-12-02：强化等级从船实例读（Ships.enhLevelOf），成员字段已作废
        const enhLvl = (Data && Data.Ships && Data.Ships.enhLevelOf) ? Data.Ships.enhLevelOf(s, m) : 0;
        const enh = ShipEnh.getBonuses(m.shipId, enhLvl);
        shipMul = (enh && enh.archaeologyScanMultiplier) || 1;
      }
    }
    const fit = preFit || fittedBonuses(m, s);
    // 1 代 archaeology.js:73-80：rig 的 archaeologyScanPercent 乘在扫描强度总量上（非绝对值加）
    const base = score + shipScan * shipMul + (fit.archaeologyScan || 0);
    // 植入体扫描强度乘区（1 代 archaeology.js:79 `implantScan`，账号级）
    const IMP = _Imp();
    const impScan = (IMP && s) ? (IMP.bonuses(s).archaeology.scan || 1) : 1;
    return base * (1 + Math.max(0, fit.archaeologyScanPercent || 0)) * impScan + (probe?.scanBonus || 0);
  }

  // 周期缩短总减免（1 代 archaeology.js:110-134）：
  //   分析仪装配键 archaeologyCycleReduction 封顶 0.50；rig 的 archaeologyCycleReductionPercent
  //   无封顶（谐振已衰减），两者相加后总封顶 0.95 防周期 ≤0。
  function cycleReduction(m, s) {
    const fit = fittedBonuses(m, s);
    return Math.min(0.95,
      Math.min(0.50, fit.archaeologyCycleReduction || 0) +
      Math.max(0, fit.archaeologyCycleReductionPercent || 0));
  }

  // ★ S4 科技乘区访问器（全走 Tech.bonusSum 的「每级增量×等级」口径）
  function _techSum(state, key) {
    const T = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    return (T && T.bonusSum) ? T.bonusSum(state, key) : 0;
  }
  // 1 代 getArchaeologyCycleSeconds：researchMult = 1 + Σ archEff（arch 与 deeparch 同组相加）
  function archResearchMult(state) { return 1 + _techSum(state, "archEff"); }
  function successBonus(state) { return _techSum(state, "archSuccess")+(globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"chance") || 0); }   // 概率值（0.006/级）
  function backlashReduction(state) { return Math.min(0.95, _techSum(state, "backlash")); }
  function archExpMult(state) { return 1 + _techSum(state, "archExp"); }

  // 单次遗址周期成功率（0–1）。difficulty = 遗址难度(band) + 焦点修正
  function successChance(m, body, focusId, preFit, state, probe) {
    const profile = Data.Archaeology.profileById(focusId);
    const band = body.band || 1;
    const difficulty = Data.Archaeology.difficultyFor(band) + (profile.difficultyMod || 0);
    const ss = scanStrength(m, preFit, state, probe);
    const percentBonus = state ? successBonus(state) : 0;
    const MgS = _Mastery();
    const mgChance = (MgS && MgS.exploreSuccessAdd) ? MgS.exploreSuccessAdd(state) : 0;   // 军团精通·信号增强 +1pp/级
    return Math.max(0.05, Math.min(0.95, 0.50 + (ss - difficulty) * 0.01 + percentBonus + (m?.mods?.chance||0) + mgChance));
  }

  // 对成员三防船体施加比例伤害（shield→armor→structure 顺序）。考古反噬不致死。
  function applyHullDamage(m, frac, state) {
    // 用含防御技能容量的上限算总血池：frac 是「满血的比例」，取错上限会让实际扣血比例失真。
    const maxHp = Data.Ships.maxHpOf(m, state);
    const total = maxHp.shield + maxHp.armor + maxHp.structure;
    const structureNow = Math.max(0, Number(m.hp.structure) || 0);
    const safeStructure = structureNow > 0 ? 1 : 0;
    const available = Math.max(0,
      (Number(m.hp.shield) || 0) + (Number(m.hp.armor) || 0) + structureNow - safeStructure);
    let dmg = Math.min(Math.max(0, frac) * total, available);
    const order = ["shield", "armor", "structure"];
    for (const key of order) {
      if (dmg <= 0) break;
      const current = Math.max(0, Number(m.hp[key]) || 0);
      const floor = key === "structure" ? safeStructure : 0;
      const take = Math.min(Math.max(0, current - floor), dmg);
      m.hp[key] = current - take;
      dmg -= take;
    }
    if (safeStructure) m.hp.structure = Math.max(1, Number(m.hp.structure) || 0);
    return false;
  }

  // ================================================================
  // ★ 2026-11-27 考古复刻 S3：探针 / 文物 / 货柜 / 稀有发现 / 协议
  //   真值：1 代 systems/archaeology.js + data/archaeology.js（逐值见 data/archaeology-content.js）
  //   所有掉落走确定性 RNG（state.archCounter 派生），在线逐 tick / 离线一次同核
  // ================================================================
  function _AC() { return (Data && Data.ArchaeologyContent) ? Data.ArchaeologyContent : null; }
  // 植入体聚合（账号级被动，2026-11-29）。惰性取，Umd 注册顺序无关。
  function _Imp() { return (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Implants : null; }
  function _Cargo() { return (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Cargo : null; }
  function _Mastery() { return (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null; }
  function ensureArch(state) {
    if (!state.archaeology || typeof state.archaeology !== "object") state.archaeology = {};
    const A = state.archaeology;
    if (!A.probes || typeof A.probes !== "object") A.probes = {};
    if (!A.artifacts || typeof A.artifacts !== "object") A.artifacts = {};
    if (!A.vouchers || typeof A.vouchers !== "object") A.vouchers = {};
    if (!A.protocols || typeof A.protocols !== "object") A.protocols = { autoconv: false };
    else {
      A.protocols.autoconv = !!A.protocols.autoconv;
      delete A.protocols.autosell;
    }
    return A;
  }

  // 探针成本：确定性小数节省累计器（1 代 getArchaeologyProbeCostState 同式）。
  // reduction 来自 Tech.bonusSum(state,"probe")，上限 0.95；每周期攒 reduction 支，
  // 攒满 1 支免扣 1 支，余数存档，无随机、防 save-scumming。
  function probeCostState(state) {
    const AC = _AC();
    const Tech = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
    const raw = (Tech && Tech.bonusSum) ? Tech.bonusSum(state, "probe") : 0;
    let reduction = Math.max(0, Math.min(0.95, Number(raw) || 0));
    // 军团精通·探针维护：预期消耗 ×(1−3%×级)（最低0.85）⇒ 等效节省率叠加后再夹既有上限
    const MgP = _Mastery();
    const mgProbe = (MgP && MgP.probeCostMult) ? MgP.probeCostMult(state) : 1;
    if (mgProbe !== 1) reduction = Math.max(0, Math.min(0.95, 1 - (1 - reduction) * mgProbe));
    const A = ensureArch(state);
    const prev = Number(A.probeSavingRemainder);
    const previousRemainder = (isFinite(prev) && prev > 0) ? (prev - Math.floor(prev)) : 0;
    const balance = previousRemainder + reduction;              // baseProbe = 1
    let saved = Math.floor(balance + 1e-9);
    saved = Math.max(0, Math.min(1, saved));
    const charged = Math.max(0, 1 - saved);
    let remainder = balance - saved;
    if (!isFinite(remainder) || remainder < 0) remainder = 0;
    remainder -= Math.floor(remainder);
    return { charged: charged, remainder: remainder, reduction: reduction };
  }

  // 工业交叉科技：探针回收再利用（独立于探针经济学的小数累计节省）。
  // 用 archCounter 派生独立随机流，避免影响成功率、反噬和掉落的既有随机序列。
  function probeReuseChance(state) {
    return Math.max(0, Math.min(0.95, _techSum(state, "probeReuseChance")));
  }

  // 当前选择探针：未选 / 非法 / 缺货 → 依次回退到「库存里 scanBonus 最高且够级」的探针，
  // 全无 → null（停摆）。旧档零库存即 null（用户拍板：照搬停摆）。
  function selectedProbeOf(state) {
    const AC = _AC();
    if (!AC) return null;
    const A = ensureArch(state);
    const want = A.selectedProbe || AC.DEFAULT_PROBE;
    const p = AC.probeById(want);
    if (p && (A.probes[want] || 0) >= 1) return p;
    // 回退：库存中按 scanBonus 降序（同级比 cycleReduction）
    let best = null;
    for (const id in A.probes) {
      if (!(A.probes[id] >= 1)) continue;
      const q = AC.probeById(id);
      if (!q) continue;
      if (!best || (q.scanBonus || 0) > (best.scanBonus || 0)
        || ((q.scanBonus || 0) === (best.scanBonus || 0) && (q.cycleReduction || 0) > (best.cycleReduction || 0))) best = q;
    }
    return best;
  }

  // 扣探针（含节省累计器）。返回 {ok, probeId, probe, consumed}。
  // ⚠️ 必须在 cycle 成功判定**之前**调用：1 代缺货是「本周期不推进」，不是「推进但不掉」。
  function chargeProbe(state) {
    const A = ensureArch(state);
    const cost = probeCostState(state);
    A.probeSavingRemainder = cost.remainder;
    // 节省只免扣库存，仍用本轮选中的探针。最后一支扣完后也保留本轮属性。
    const p = selectedProbeOf(state);
    if (cost.charged < 0.5) return { ok: true, probeId: p?.id || null, consumed: false, probe: p };
    if (!p) return { ok: false, probeId: null, consumed: false, probe: null };
    const reuse = probeReuseChance(state);
    if (reuse > 0) {
      const nextCounter = (state.archCounter || 0) + 1;
      const rng = Core.makeRng((state.rngSeed ^ Math.imul(0x51A7, nextCounter)) >>> 0);
      if (rng() < reuse) return { ok: true, probeId: p.id, probe: p, consumed: false, reused: true };
    }
    A.probes[p.id] = (A.probes[p.id] || 1) - 1;
    if (A.probes[p.id] <= 0) delete A.probes[p.id];
    return { ok: true, probeId: p.id, probe: p, consumed: true };
  }

  // 加权抽取（1 代 weightedPick 同式：权重非负、总和 >0）
  function weightedPick(list, rng) {
    let total = 0;
    for (const it of list) total += Math.max(0, Number(it.weight) || 0);
    if (!(total > 0)) return null;
    let r = rng() * total;
    for (const it of list) {
      r -= Math.max(0, Number(it.weight) || 0);
      if (r < 0) return it;
    }
    return list[list.length - 1];
  }

  // 焦点常规收益（1 代 resolveArchaeologyRegularYield 同式）：
  //   coin → 按 profile.commonWeights 抽 1 件普通文物
  //   merit → 该档 lp 文物 1 件
  //   cargo → 按地点 cargoWeights 抽尺寸，发 special:货柜X（走 Cargo ID_MAP → cargo_X）
  function resolveRegularYield(state, band, focusId, loc, fit, rng, dropFactor) {
    const AC = _AC();
    if (!AC) return { chosen: "", found: [] };
    const df = (typeof dropFactor === "number") ? dropFactor : 1;
    const weights = AC.FOCUS_WEIGHTS[focusId] || AC.FOCUS_WEIGHTS.salvage;
    const roll = rng();
    // ★ 12-07 欠薪：三选一改「有概率落空」（阈值×df 后总和<1 则掉空），rng 消耗次数不变。
    let chosen = "";
    if (roll < weights.coin * df) chosen = "coin";
    else if (roll < (weights.coin + weights.merit) * df) chosen = "merit";
    else if (roll < (weights.coin + weights.merit + (weights.cargo != null ? weights.cargo : (1 - weights.coin - weights.merit))) * df) chosen = "cargo";
    const found = [];
    const tier = AC.tierOfBand(band);
    const arts = AC.artifactsOfTier(tier);
    if (chosen === "coin") {
      const commons = arts.filter(a => a.category === "common_isk");
      const cw = AC.profileOf(focusId).commonWeights || [0.45, 0.35, 0.20];
      const idx = weightedPick(commons.map((a, i) => ({ a: a, weight: cw[i] || 0 })), rng);
      if (idx) {
        const A = ensureArch(state);
        A.artifacts[idx.a.id] = (A.artifacts[idx.a.id] || 0) + 1;
        found.push({ kind: "artifact", id: idx.a.id, name: idx.a.name, category: "common_isk" });
      }
    } else if (chosen === "merit") {
      const lp = arts.find(a => a.category === "lp");
      if (lp) {
        const A = ensureArch(state);
        A.artifacts[lp.id] = (A.artifacts[lp.id] || 0) + 1;
        found.push({ kind: "artifact", id: lp.id, name: lp.name, category: "lp" });
      }
    } else if (chosen === "cargo") {
      const pick = weightedPick(loc.cargoWeights, rng);
      if (pick) {
        const resId = "cargo_" + pick.size;
        state.res[resId] = (state.res[resId] || 0) + 1;
        found.push({ kind: "cargo", id: resId, size: pick.size });
        // 装配 copyChance：额外复制一个（1 代 fitted.copyChance）
        const copy = (fit && fit.archaeologyCopyChance) || 0;
        if (copy > 0 && rng() < copy) {
          state.res[resId] = (state.res[resId] || 0) + 1;
          found.push({ kind: "cargo", id: resId, size: pick.size, copied: true });
        }
      }
    }
    return { chosen: chosen, found: found };
  }

  // 三种考古焦点专精：只复制本焦点对应的常规奖励，不改变主掉落 RNG 序列。
  function resolveFocusExtra(state, focusId, regular, dropFactor, seed) {
    if (!regular) return null;
    const AC = _AC();
    if (!AC) return null;
    const spec = {
      salvage:  { chosen: "coin",  key: "archSalvageExtraChance", category: "common_isk" },
      research: { chosen: "merit", key: "archResearchExtraChance", category: "lp" },
      cache:    { chosen: "cargo", key: "archCacheExtraChance", category: "cargo" },
    }[focusId];
    if (!spec || regular.chosen !== spec.chosen) return null;
    const chance = Math.max(0, Math.min(0.95, _techSum(state, spec.key) * Math.max(0, Number(dropFactor) || 0)));
    if (!(chance > 0)) return null;
    const rng = Core.makeRng(seed);
    if (!(rng() < chance)) return null;
    const reward = (regular.found || []).find(x => spec.category === "cargo"
      ? x.kind === "cargo"
      : x.kind === "artifact" && AC.artifactById(x.id) && AC.artifactById(x.id).category === spec.category);
    if (!reward) return null;
    if (spec.category === "cargo") {
      state.res[reward.id] = (state.res[reward.id] || 0) + 1;
      return { kind: "cargo", id: reward.id, size: reward.size, copied: true, source: "focus" };
    }
    const A = ensureArch(state);
    A.artifacts[reward.id] = (A.artifacts[reward.id] || 0) + 1;
    return { kind: "artifact", id: reward.id, name: reward.name, category: spec.category, copied: true };
  }

  // ★ 打捞臂·考古被动货柜（2026-11-29，1 代 systems/archaeology.js:343,703-712 逐值照搬）：
  //   每次解析**成功**周期，若该成员装配打捞臂（Σ salvageEfficiency > 0），按
  //   min(0.06 × (1 + Σeff), 0.5) 独立掷一个货柜，尺寸按地点 cargoWeights 抽。
  //   与「焦点常规收益」的货柜是两套独立源，可同周期各掉一个（1 代原式即如此）。
  //   ⚠️ 调用点必须在 resolveRare 之后 —— 保证既有掷骰序列（成功判定/星币/图纸/功勋/
  //      焦点三选一/校准/稀有）逐值不变；在线逐 tick 与离线一次结算共用本周期 rng，同核。
  const ARCH_SALVAGE_CARGO_CHANCE = 0.06;   // 1 代 ARCHAEOLOGY_SALVAGE_CARGO_CHANCE
  const ARCH_SALVAGE_CARGO_CAP = 0.5;       // 1 代 min(..., 0.5)
  function resolveSalvageCargo(state, loc, fit, rng, dropFactor) {
    const eff = (fit && fit.salvageEfficiency) || 0;
    if (!(eff > 0) || !loc) return null;
    const chance = Math.min(ARCH_SALVAGE_CARGO_CHANCE * (1 + eff), ARCH_SALVAGE_CARGO_CAP)
      * ((typeof dropFactor === "number") ? dropFactor : 1);   // ★ 12-07 欠薪：掉率概率 ×df
    if (!(rng() < chance)) return null;
    const pick = weightedPick(loc.cargoWeights, rng);
    if (!pick) return null;
    const resId = "cargo_" + pick.size;
    state.res[resId] = (state.res[resId] || 0) + 1;
    return { kind: "cargo", id: resId, size: pick.size, source: "salvage" };
  }

  // 校准材料（1 代 resolveArchaeologyCalibration 同式）：
  // 概率 = tier.calibrationRate × profile.calibrationMultiplier；数量 = tier.calibrationAmount
  function resolveCalibration(state, band, focusId, rng, dropFactor) {
    const AC = _AC();
    if (!AC) return null;
    const tier = AC.tierConfig(band);
    const rate = Math.min(0.99, tier.calibrationRate * AC.profileOf(focusId).calibrationMultiplier)
      * ((typeof dropFactor === "number") ? dropFactor : 1);   // ★ 12-07 欠薪：掉率概率 ×df
    if (!(rng() < rate)) return null;
    const art = AC.artifactsOfTier(tier.tier).find(a => a.category === "calibration");
    if (!art) return null;
    const A = ensureArch(state);
    const qty = Math.max(1, Math.round(tier.calibrationAmount));
    A.artifacts[art.id] = (A.artifacts[art.id] || 0) + qty;
    return { kind: "calibration", id: art.id, name: art.name, qty: qty };
  }

  // 稀有发现（1 代 resolveArchaeologyRare 同式）：每次成功最多一次。
  // rate = location.rareRate × decoderMul × rareShift × labMult，封顶 0.99；
  // 本作无脑插/军团/增强剂 rareShift 字段 → 后两者取 1（decoder 走装配）。
  function resolveRare(state, band, loc, fit, rng, tier, dropFactor, member) {
    const AC = _AC();
    if (!AC || !loc) return null;
    const decoderMul = 1 + ((fit && fit.archaeologyDecoder) || 0);
    const booster = (window.NSK && window.NSK.Engine && window.NSK.Engine.Booster)
      ? window.NSK.Engine.Booster : null;
    const bEff = (booster && booster.getEffectState) ? booster.getEffectState(state) : null;
    const rareShift = (bEff && Number(bEff.rareShiftMultiplier)) ? bEff.rareShiftMultiplier : 1;
    // 植入体独特文物掉率乘区（1 代 archaeology.js:484 `implantUnique`，账号级）
    const IMP = _Imp();
    const impUnique = (IMP && state) ? (IMP.bonuses(state).archaeology.unique || 1) : 1;
    const techRareMult = 1 + Math.max(0, _techSum(state, "archRareChance"));
    const MgR = _Mastery();
    const mgRare = (MgR && MgR.exploreRareMult) ? MgR.exploreRareMult(state) : 1;   // 军团精通·文物鉴定（相对提高 ×）
    const AdFree = window.NSK && window.NSK.Engine && window.NSK.Engine.AdFree;
    const premiumRare = AdFree && AdFree.perkMultiplier ? AdFree.perkMultiplier(state, "rareDrop") : 1;
    const rate = Math.min(0.99, loc.rareRate * (1+(member?.mods?.rare||0)) * decoderMul * rareShift * impUnique * techRareMult * mgRare * premiumRare)
      * ((typeof dropFactor === "number") ? dropFactor : 1);   // ★ 12-07 欠薪：掉率概率 ×df
    if (!(rng() < rate)) return null;
    const rw = loc.rareWeights || {};
    const cats = [
      { key: "equipment", weight: rw.blueprint || 0 },
      { key: "booster",   weight: rw.booster || 0 },
      { key: "probe",     weight: rw.probe || 0 },
      { key: "credential",weight: rw.credential || 0 },
    ];
    const picked = weightedPick(cats, rng);
    if (!picked) return null;
    const A = ensureArch(state);
    const owned = state.ownedBlueprints || (state.ownedBlueprints = []);
    const ownedSet = {};
    for (const k of owned) ownedSet[k] = 1;
    function compensate() {
      const c = Number(loc.compensation) || 0;
      state.res.credits = (state.res.credits || 0) + c;
      return { kind: "compensation", credits: c };
    }
    if (picked.key === "equipment" || picked.key === "booster") {
      const pool = (picked.key === "equipment" ? loc.equipmentBlueprints : loc.boosterBlueprints) || [];
      const avail = pool.filter(id => !ownedSet[picked.key === "equipment" ? "equipment:" + id : "booster:" + id]);
      if (!avail.length) return compensate();
      const id = avail[Math.floor(rng() * avail.length) % avail.length];
      owned.push(picked.key === "equipment" ? "equipment:" + id : "booster:" + id);
      return { kind: "blueprint", blueprintType: picked.key, id: id };
    }
    if (picked.key === "probe") {
      const pool = loc.probeBlueprints || [];
      if (!pool.length) return compensate();
      const id = pool[Math.floor(rng() * pool.length) % pool.length];
      if (!AC.probeById(id)) return compensate();
      // 1 代 rollProbeDropQuantity 逐值：I[1,1] / II[2,4] / III[4,8] / IV[2,4] / V[5,10]
      const ranges = { I:[1,1], II:[2,4], III:[4,8], IV:[2,4], V:[5,10] };
      const r = ranges[tier] || [1,1];
      const qty = r[0] + Math.floor(rng() * (r[1] - r[0] + 1));
      A.probes[id] = (A.probes[id] || 0) + qty;
      return { kind: "probe", id: id, qty: qty };
    }
    if (picked.key === "credential") {
      const id = loc.credential;
      if (!id || !AC.VOUCHERS[id] || A.vouchers[id]) return compensate();
      A.vouchers[id] = 1;
      return { kind: "credential", id: id, name: AC.VOUCHERS[id].name };
    }
    return compensate();
  }

  // 文物回收（1 代统一回收入口同式）：
  //   common_isk / unique → credits = iskValue × voucherMult(credits)
  //   lp → rep = lpValue × voucherMult(rep)
  //   calibration 永不自动回收（S7 消费点）
  function voucherMult(state, effect) {
    const AC = _AC();
    if (!AC) return 1;
    const A = ensureArch(state);
    let m = 1 + Math.max(0, _techSum(state, "archRecycleValue"));
    for (const id in A.vouchers) {
      const v = AC.VOUCHERS[id];
      if (v && v.effect === effect) m *= 1.10;
    }
    return m;
  }
  function recycleArtifact(state, artId, qty) {
    const AC = _AC();
    if (!AC) return null;
    const art = AC.artifactById(artId);
    const A = ensureArch(state);
    const n = Math.min(A.artifacts[artId] || 0, Math.max(1, Math.floor(qty || 1)));
    if (!art || n <= 0) return null;
    A.artifacts[artId] -= n;
    if (A.artifacts[artId] <= 0) delete A.artifacts[artId];
    if (art.category === "lp") {
      // 2026-12-01：功勋信标 → state.res.lp（1 代 LP 原样，唯一用途是买蓝图）
      const lp = Math.round((art.lpValue || 0) * n * voucherMult(state, "rep"));
      state.res.lp = (state.res.lp || 0) + lp;
      globalThis.window?.NSK?.Engine?.Achievements?.add(state,"F20",lp);
      return { kind: "lp", qty: lp };
    }
    if (art.category === "common_isk" || art.category === "unique") {
      const credits = Math.round((art.iskValue || 0) * n * voucherMult(state, "credits"));
      state.res.credits = (state.res.credits || 0) + credits;
      globalThis.window?.NSK?.Engine?.Achievements?.add(state,"sold",n);
      const Tm = typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tutorial;
      if (Tm && credits > 0) Tm.record(state, "archSell", 1);
      return { kind: "credits", qty: credits };
    }
    return null;                         // calibration 不回收
  }
  function recycleAll(state, kind) {
    const AC = _AC();
    if (!AC) return { credits: 0, lp: 0, count: 0 };
    const A = ensureArch(state);
    const out = { credits: 0, lp: 0, count: 0 };
    for (const artId in A.artifacts) {
      const art = AC.artifactById(artId);
      if (!art) continue;
      // kind="all" = 手动「一键回收」：星币类 + 功勋信标一次清；calibration 永不回收（S7 消费点）
      const isSell = (kind === "all" && (art.category === "common_isk" || art.category === "unique"));
      const isConv = ((kind === "all" || kind === "autoconv") && art.category === "lp");
      if (!isSell && !isConv) continue;
      const n = A.artifacts[artId];
      const r = recycleArtifact(state, artId, n);
      if (!r) continue;
      out[r.kind] += r.qty;
      out.count += n;
    }
    return out;
  }

  // 军团精通·二次解析（explore_second）：成功周期后 10% 概率额外抽一次「普通可重复资源/普通文物」。
  //   用独立派生随机流（不影响既有掷骰序列）；只给普通可重复物——排除宇宙奇珍/unique/独占品/蓝图/LP/经验。
  function resolveSecondParse(state, band, focusId, loc, fit, tier, archCounter) {
    const AC = _AC();
    if (!AC || !loc) return null;
    const Mg = _Mastery();
    if (!Mg || !Mg.secondParseActive || !Mg.secondParseActive(state)) return null;
    const seed = (state.rngSeed ^ Math.imul(0x5EC0, (archCounter || 0) + 1) ^ 0x2D4F) >>> 0;
    const rng = Core.makeRng(seed);
    const chance = (typeof Mg.SECOND_PARSE_CHANCE === "number") ? Mg.SECOND_PARSE_CHANCE : 0.10;
    if (!(rng() < chance)) return null;
    const arts = AC.artifactsOfTier(tier).filter(a => a && a.category === "common_isk");
    const pickArt = arts.length && rng() < 0.5;
    if (pickArt) {
      const a = arts[Math.floor(rng() * arts.length) % arts.length];
      const A = ensureArch(state);
      A.artifacts[a.id] = (A.artifacts[a.id] || 0) + 1;
      return { kind: "artifact", id: a.id, name: a.name, category: "common_isk", second: true };
    }
    const pick = weightedPick(loc.cargoWeights || [], rng);
    if (!pick) return null;
    const resId = "cargo_" + pick.size;
    state.res[resId] = (state.res[resId] || 0) + 1;
    return { kind: "cargo", id: resId, size: pick.size, source: "second" };
  }

  // 单次遗址周期结算。确定性 RNG 种子 = rngSeed ^ (0xA21C * archCounter)。
  // preFit：调用方在「成员装配不变」的循环外预计算的 fittedBonuses，避免每周期重复扫装备（离线大批量结算性能）。
  //   成功率仍每周期按当前技能重算（scanStrength 内 skillScore 读 m.skills.archaeology），保证 1 代保真。
  function cycle(state, m, body, focusId, preFit) {
    const profile = Data.Archaeology.profileById(focusId);
    const band = body.band || 1;
    const AC = _AC();
    const fit = preFit || fittedBonuses(m, state);
    const drops = { credits: 0, bp: 0, rep: 0, artifacts: [], cargo: [], rare: null, calibration: null, probe: null };

    // ★ 探针门禁（1 代照搬「缺货停摆」）：先扣探针，扣不到就本周期不推进。
    //   ⚠️ 必须在 state.archCounter++ **之前**返回，否则停摆还会烧 RNG 序号（离线/在线不同步）。
    const charge = chargeProbe(state);
    if (!charge.ok) {
      return {
        success: false, blocked: true, probeBlocked: true,
        profileId: profile.id, drops: drops, hullDamage: { frac: 0, avoided: false },
        destroyed: false, lines: [m.name + " 缺少可用的考古探针，遗址解析停摆（需先在总装船坞制造探针）。"],
      };
    }

    state.archCounter = (state.archCounter || 0) + 1;
    const rng = Core.makeRng((state.rngSeed ^ Math.imul(0xA21C, state.archCounter)) >>> 0);
    const p = successChance(m, body, focusId, fit, state, charge.probe);
    const success = m.destroyed ? false : rng() < p;
    const hullDamage = { frac: 0, avoided: false };
    let destroyed = false;
    const lines = [];
    if (charge.reused) lines.push("探针回收再利用触发，本周期未消耗考古探针。");
    if (success) {
      // 保留本作原有的星币/图纸/功勋直发（老档经济不倒退）
      // 打捞臂不放大星币：1 代 salvageEfficiency 只作用于被动货柜掉率（systems/archaeology.js:703-714），星币无此乘区。
      drops.credits = profile.credits(band);
      // ★ 12-07 欠薪：图纸/功勋掉落概率 ×0.5（阈值乘因子，rng 消耗次数不变）。
      const archDrop = _wageDrop(state);
      if (profile.bpChance > 0 && rng() < profile.bpChance * archDrop) drops.bp += profile.bp(band);
      if (profile.repChance > 0 && rng() < profile.repChance * archDrop) drops.rep += profile.rep(band);
      lines.push(m.name + " 在「" + body.name + "」完成「" + profile.name + "」遗址解析，获得 " + drops.credits + "⛁");
      if (drops.bp) lines.push("并寻获 " + drops.bp + " 份解析矩阵（📐）。");
      if (drops.rep) lines.push("因英勇探勘获 " + drops.rep + " 🎖 功勋。");

      // ★ S3 新增：地点稀有池（1 代五地点表，band→tier 1:1）
      if (AC) {
        const loc = AC.locationOfBand(band);
        const tier = AC.tierOfBand(band);
        const reg = resolveRegularYield(state, band, focusId, loc, fit, rng, archDrop);
        drops.artifacts = reg.found.filter(x => x.kind === "artifact");
        drops.cargo = reg.found.filter(x => x.kind === "cargo");
        drops.calibration = resolveCalibration(state, band, focusId, rng, archDrop);
        drops.rare = resolveRare(state, band, loc, fit, rng, tier, archDrop,m);
        drops.probe = charge;
        // ★ 打捞臂被动货柜：最后掷，不扰动上面任何既有序列（1 代 archaeology.js:703 同位置）。
        const salvCargo = resolveSalvageCargo(state, loc, fit, rng, archDrop);
        if (salvCargo) drops.cargo.push(salvCargo);
        const focusSeed = (state.rngSeed ^ Math.imul(0xF0C05, state.archCounter)) >>> 0;
        const focusExtra = resolveFocusExtra(state, focusId, reg, archDrop, focusSeed);
        if (focusExtra) {
          if (focusExtra.kind === "artifact") drops.artifacts.push(focusExtra);
          else if (focusExtra.kind === "cargo") drops.cargo.push(focusExtra);
        }
        // 军团精通·二次解析：独立派生流，只抽普通可重复物；不记成功次数/经验/许可进度
        const second = resolveSecondParse(state, band, focusId, loc, fit, tier, state.archCounter);
        if (second) {
          if (second.kind === "artifact") drops.artifacts.push(second);
          else if (second.kind === "cargo") drops.cargo.push(second);
          drops.second = second;
        }

        const artCounts = {};
        for (const art of drops.artifacts) artCounts[art.name] = (artCounts[art.name] || 0) + 1;
        const artNames = Object.keys(artCounts).map(name => name + (artCounts[name] > 1 ? " ×" + artCounts[name] : "")).join("、");
        if (artNames) lines.push("寻获文物：" + artNames + "（入库，可在仓库回收）。");
        for (const c of drops.cargo) lines.push("发现未开启的货柜 " + c.size + "（📦，去仓库开启）" + (c.source === "salvage" ? "［打捞臂］" : c.copied ? "［焦点专精］" : "") + "。");
        if (drops.calibration) lines.push("取得 " + drops.calibration.name + " ×" + drops.calibration.qty + "（校准基体，待改造件强化使用）。");
        if (drops.rare) {
          if (drops.rare.kind === "blueprint") lines.push("★ 稀有发现：" + (drops.rare.blueprintType === "equipment" ? "装备" : "增强剂") + "蓝图「" + Data.Resources.displayName(drops.rare.id, "未识别蓝图") + "」已登记。");
          else if (drops.rare.kind === "credential") lines.push("★ 稀有发现：唯一凭证「" + drops.rare.name + "」已入库（回收收益 +10%）。");
          else if (drops.rare.kind === "probe") lines.push("★ 稀有发现：探针「" + Data.Resources.displayName(drops.rare.id, "考古探针") + "」×" + drops.rare.qty + " 已入库。");
          else if (drops.rare.kind === "compensation") lines.push("稀有池已空，折为 " + drops.rare.credits + "⛁ 补偿。");
        }
      }

      const Tm = typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tutorial;
      if (Tm) {
        Tm.record(state, "archExplore", 1);
        if (drops.rare && drops.rare.kind === "blueprint") Tm.record(state, "archBlueprint", 1);
      }

      // 文物自动兑换协议：成功周期后同时回收星币类文物并兑换功勋信标；校准基体不处理。
      const A = ensureArch(state);
      if (A.protocols.autoconv) {
        const r = recycleAll(state, "all");
        if (r.count) {
          // recycleAll 已入账并记录成就。这里只写通讯，drops 仅含待结算收益。
          const gains = [];
          if (r.credits) gains.push("+ " + r.credits + "⛁");
          if (r.lp) gains.push("+ " + r.lp + " 🎖 功勋");
          lines.push("自动兑换 " + r.count + " 件文物：" + gains.join("、") + "。");
        }
      }
    } else if (!m.destroyed) {
      // 反噬：先判非致命免伤，再判稳定器减免后的非致命船体损伤
      const fit = preFit || fittedBonuses(m, state);
      const avoidChance = Math.min(0.90, fit.archaeologyNonFatalAvoid || 0);
      if (avoidChance > 0 && rng() < avoidChance) {
        hullDamage.avoided = true;
        lines.push(m.name + " 在「" + body.name + "」的「" + profile.name + "」触发反噬，舰载稳定系统险险规避了船体损伤。");
      } else {
        const stabRed = Math.min(0.80, fit.archaeologyStabilizer || 0);
        // 舰船级失败损伤减免（1 代 archaeologyFailureDamageReduction）：与装配稳定器平行乘区；
        // 双读 flat 字段 / bonuses 对象，与 scanStrength 口径一致（archaeology.js:63）。
        const shipCfg2 = Data && Data.Ships ? Data.Ships.shipById(m.shipId) : null;
        const shipFdr = (shipCfg2 && (shipCfg2.archaeologyFailureDamageReduction || (shipCfg2.bonuses && shipCfg2.bonuses.archaeologyFailureDamageReduction))) || 0;
        // ★ S4 backlash 科技（1 代 research.js:172）：与稳定器/舰船减免平行乘区，只乘一次
        const frac = profile.hullDamageFrac(band) * (1 - stabRed) * (1 - shipFdr) * (1 - backlashReduction(state));
        hullDamage.frac = frac;
        applyHullDamage(m, frac, state);
        lines.push(m.name + " 在「" + body.name + "」的「" + profile.name + "」遇险，舰体受损（" + Math.round(frac * 100) + "%），生命信号稳定。");
        // ★ 2026-11-30 野外自动维修协议（1 代 systems/archaeology.js:232-287）：
        //   反噬后触发，用舰上维修器按层回血；燃料已在考古每周期按装载维修器预付，此处不重复扣。
        const RP = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ResearchProtocols : null;
        if (RP && RP.applyFieldRepair) {
          const fr = RP.applyFieldRepair(state, m);
          if (fr.changed) {
            const parts = fr.repaired.map(x => x.target + " +" + Math.round(x.amount));
            lines.push("野外自动维修启动：" + parts.join("、") + "。");
          }
        }
      }
    }
    return { success: success, profileId: profile.id, drops: drops, hullDamage: hullDamage, destroyed: destroyed, lines: lines };
  }

  return {
    skillScore, fittedBonuses, scanStrength, cycleReduction, successChance, applyHullDamage, cycle,
    // ★ S3 考古复刻
    ensureArch, probeCostState, selectedProbeOf, chargeProbe,
    resolveRegularYield, resolveSalvageCargo, resolveCalibration, resolveRare, resolveSecondParse,
    voucherMult, recycleArtifact, recycleAll,
    // ★ S4 科技乘区
    archResearchMult, successBonus, backlashReduction, archExpMult,
    protocolUnlocked: function (state, kind) {
      const T = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
      if (!T || !T.levelOf) return true;              // 探针缺门时按解锁处理，避免挡住 UI
      const lv = T.levelOf(state, kind);
      return (lv || 0) >= 1;
    },
  };
});
