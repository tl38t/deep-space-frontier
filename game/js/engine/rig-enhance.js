// ================================================================
// 深空星疆 —— Engine.RigEnhance：改装件强化（词条附魔）
// ----------------------------------------------------------------
// 逐字照搬 1 代 js/systems/invention.js:470-899 的「改装件强化」整段：
//   rigEnhanceSuccessChance / rigEnhanceFocusChance / rigEnhanceQualityWeights /
//   rigEnhanceCost / checkRigEnhance / enhanceRig / getPendingRigEnhance / placeRigEnhance
// 公式、常量、概率区间、两段式 pending 语义全部不改，只做下列 4 处**本作适配**：
//
//   ① 技能：1 代是账号级 state.skills[key].lvl；本作技能挂在成员身上。
//      取「全团最高等级」——本作已有同一先例（invention.js:235-252 researchLevel）。
//        blueprintInvention   → research
//        equipmentEngineering → manufacture
//   ② 解析矩阵：1 代 matrix:analysis_matrix；本作对应物是 res.bp（「解析矩阵」，
//      发明的硬通货，逐值等价，见《1代道具清理清单》§6）。
//   ③ 校准基体：1 代是普通资源；本作是**考古文物**，存 state.archaeology.artifacts[id]，
//      id 形如 art_i_calib ~ art_v_calib（与 RIG_TIER_META.calib 同一批键）。
//   ④ 实例：1 代双池（equipment.inventory[] 裸件 + equipment.instances[] 实例）；
//      本作库存是**计数表** state.equipment[id] = 数量，没有裸件实例池。
//      因此等价于 1 代的 inventory 路径：强化库存计数件 → 成功后 pending →
//      落地时扣 1 件库存并 create 一个**游离实例**（未装配，affixes 已写入）。
//      游离实例由 Production.fitInstance 装配（见 production.js）。
//
// ⚠️ 强化不是时间驱动结算，而是玩家主动点击的原子操作，所以随机数照 1 代用
//    Math.random，并通过 opts.rng 支持注入（探针复现用）。这与 settle 的
//    「确定性 RNG 种子」铁律不冲突——那条约束针对 tick 结算管线。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.RigEnhance = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.RigEnhance = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- 1 代常量（逐值照搬，不改）----
  const SKILL_KEY = "research";                 // 1 代 blueprintInvention
  const RIG_ENHANCE_MATERIAL_SKILL = "manufacture"; // 1 代 equipmentEngineering
  const RIG_ENHANCE_ISK_PER_TIER = 6000;
  const RIG_ENHANCE_MATRIX_PER_TIER = 1;        // 解析矩阵 ×(1+档位) ⇒ 2..6；本作 ⇒ bp
  const RIG_ENHANCE_AFFIX_VALUES = Object.freeze([0.03, 0.05, 0.08]); // 普通 / 优良 / 卓越
  const RIG_ENHANCE_AFFIX_LABELS = Object.freeze(["普通", "优良", "卓越"]);
  const RIG_AFFIX_MAX = 2;
  const RIG_TIER_ROMAN = Object.freeze(["", "i", "ii", "iii", "iv", "v"]);
  // 与 equipment.js RIG_TIER_META.level 同口径：制造门槛即强化门槛
  const RIG_TIER_GATES = Object.freeze([1, 15, 35, 55, 80]);

  function _W() { return (typeof window !== "undefined") ? window : null; }
  function _Eq() {
    const w = _W();
    return (w && w.NSK && w.NSK.Data && w.NSK.Data.Equipment) ? w.NSK.Data.Equipment : null;
  }
  function _EI() {
    const w = _W();
    return (w && w.NSK && w.NSK.Core && w.NSK.Core.EquipInstances) ? w.NSK.Core.EquipInstances : null;
  }
  function _Tech() {
    const w = _W();
    return (w && w.NSK && w.NSK.Engine && w.NSK.Engine.Tech) ? w.NSK.Engine.Tech : null;
  }
  function _Settle() {
    const w = _W();
    return (w && w.NSK && w.NSK.Engine && w.NSK.Engine.Settle) ? w.NSK.Engine.Settle : null;
  }

  // ---- 档位解析：优先读定义的 rigTier 字段（"I".."V"），退回 id 后缀 _i.._v ----
  const ROMAN_TO_INT = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
  function rigTierOf(itemId) {
    const Eq = _Eq();
    const def = (Eq && Eq.byId) ? Eq.byId(itemId) : null;
    if (def && def.slot === "rig" && def.rigTier && ROMAN_TO_INT[def.rigTier]) return ROMAN_TO_INT[def.rigTier];
    const id = String(itemId || "");
    const m = /_(i|ii|iii|iv|v)$/.exec(id);
    if (!m) return 0;
    const lookup = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
    return lookup[m[1]] || 0;
  }
  function clampRigTier(tier) { return Math.max(1, Math.min(5, Math.floor(Number(tier) || 1))); }
  function isRigItem(itemId) {
    const Eq = _Eq();
    const def = (Eq && Eq.byId) ? Eq.byId(itemId) : null;
    return Boolean(def && def.slot === "rig");
  }

  // ---- 技能等级：全团最高（1 代账号级技能的等价映射）----
  function levelOfXp(xp) {
    const S = _Settle();
    if (S && S.levelOf) return S.levelOf(xp);
    const x = Math.max(0, Number(xp) || 0);
    return 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }
  function crewLevel(state, key) {
    // 全团最高等级；潜能芯片是「全团 +5 级」，故最高值同样 +5（2026-11-29）。
    const C = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Chips : null;
    const buff = (C && C.buffLevelsOf) ? C.buffLevelsOf(state, key) : 0;
    let lv = 1;
    for (const m of ((state && state.members) || [])) {
      if (!m || m.destroyed) continue;
      const L = levelOfXp((m.skills && m.skills[key]) || 0) + buff;
      if (L > lv) lv = L;
    }
    return lv;
  }
  // 发明研究节点已完成等级（0 = 未解锁）。唯一事实来源 = state.tech.levels[id]。
  function researchLevel(state, id) {
    const T = _Tech();
    if (!T || !T.levelOf) return 0;
    return Math.max(0, Number(T.levelOf(state, id)) || 0);
  }

  // ---- 词条池（13 系列）：数据真值来自 EQUIPMENT，不硬编码 ----
  // 派生顺序冻结 = EQUIPMENT 里 stackGroup 首次出现顺序；缓存仅在非空后生效。
  let RIG_AFFIX_SERIES_CACHE = null;
  function rigAffixSeries() {
    if (RIG_AFFIX_SERIES_CACHE) return RIG_AFFIX_SERIES_CACHE;
    const Eq = _Eq();
    if (!Eq || !Eq.EQUIPMENT) return [];
    const seen = Object.create(null);
    const list = [];
    for (const key in Eq.EQUIPMENT) {
      const eq = Eq.EQUIPMENT[key];
      if (!eq || eq.slot !== "rig" || !eq.stackGroup) continue;
      if (seen[eq.stackGroup]) continue;
      seen[eq.stackGroup] = true;
      const bonusKey = (eq.bonuses && Object.keys(eq.bonuses).length) ? Object.keys(eq.bonuses)[0] : "";
      list.push({
        series: eq.stackGroup,
        label: String(eq.name || eq.stackGroup).replace(/\s*改装件\s*[IV]+\s*$/, ""),
        bonusKey: bonusKey,
        category: eq.rigCategory || "",
      });
    }
    if (list.length === 0) return [];
    RIG_AFFIX_SERIES_CACHE = Object.freeze(list);
    return RIG_AFFIX_SERIES_CACHE;
  }
  function isFocusValid(focus) {
    if (!focus) return false;
    return rigAffixSeries().some(item => item.series === focus);
  }

  // ---- 成功率（0.05..0.90）—— 1 代 invention.js:546-555 ----
  function successChance(state, tier) {
    const t = clampRigTier(tier);
    let raw = 0.25 + 0.006 * crewLevel(state, SKILL_KEY)
      + 0.003 * crewLevel(state, RIG_ENHANCE_MATERIAL_SKILL)
      - 0.06 * (t - 1);
    // 强化工艺论（inv_rig_theory）：每级 +2%（满 5 级 +10%）
    const theory = researchLevel(state, "inv_rig_theory");
    if (theory > 0) raw += 0.02 * theory;
    return Math.max(0.05, Math.min(0.90, raw));
  }

  // ---- 焦点命中率（0.40..0.85）—— 1 代 :558-564 ----
  function focusChance(state) {
    let raw = 0.40 + 0.005 * crewLevel(state, SKILL_KEY);
    // 焦点锁定（inv_rig_focus）：每级 +2%（满 5 级 +10%）
    const focus = researchLevel(state, "inv_rig_focus");
    if (focus > 0) raw += 0.02 * focus;
    return Math.max(0.40, Math.min(0.85, raw));
  }

  // ---- 词条品质概率（1 代 :567-579）：初始 50/30/20，装工 Lv0→100 线性偏移至 30/40/30 ----
  function qualityWeights(state) {
    const qw = Math.max(0, Math.min(100, Number(crewLevel(state, RIG_ENHANCE_MATERIAL_SKILL)) || 0)) / 100;
    let common = 0.50 - 0.20 * qw;
    const fine = 0.30 + 0.10 * qw;
    let superb = 1 - common - fine;
    // 品质精炼（inv_rig_quality）：卓越概率 +10 个百分点（从普通里平移，三项总和恒为 1）
    if (researchLevel(state, "inv_rig_quality") >= 1) {
      const shift = 0.10;
      common = Math.max(0, common - shift);
      superb = superb + shift;
    }
    return { common: common, fine: fine, superb: superb };
  }

  // 校准基体文物 id（本作口径）：art_<roman>_calib，与 RIG_TIER_META.calib 同一批键
  function calibrationIdOf(tier) {
    return "art_" + RIG_TIER_ROMAN[clampRigTier(tier)] + "_calib";
  }
  function calibrationQtyOf(state, artId) {
    const A = state && state.archaeology && state.archaeology.artifacts;
    return Math.max(0, Number(A && A[artId]) || 0);
  }

  // ---- 单次强化的报价（成败都扣）—— 1 代 :582-591 ----
  function costOf(tier) {
    const t = clampRigTier(tier);
    return {
      isk: RIG_ENHANCE_ISK_PER_TIER * t,
      matrix: RIG_ENHANCE_MATRIX_PER_TIER * (1 + t),   // 本作扣 bp
      calibId: calibrationIdOf(t),
      calibQty: 1,
    };
  }

  // ---- 累计统计（只读快照）----
  function _inv(state) {
    if (!state) return null;
    if (!state.invention || typeof state.invention !== "object") state.invention = {};
    if (!state.invention.rigEnhance || typeof state.invention.rigEnhance !== "object") {
      state.invention.rigEnhance = { attempts: 0, success: 0, pending: null };
    }
    return state.invention.rigEnhance;
  }
  function stats(state) {
    const r = _inv(state) || {};
    const attempts = Math.max(0, Math.floor(Number(r.attempts) || 0));
    const success = Math.min(attempts, Math.max(0, Math.floor(Number(r.success) || 0)));
    return Object.freeze({ attempts: attempts, success: success });
  }

  // ---- 目标解析（本作：库存计数件 + 可选游离实例）----
  function findTarget(state, opts) {
    const o = opts || {};
    if (o.uid) {
      const EI = _EI();
      if (!EI) return { kind: "none", reason: "NO_INSTANCE_MODULE" };
      const inst = EI.resolve(state, o.uid);
      if (!inst || !inst.uid) return { kind: "none", reason: "INSTANCE_NOT_FOUND" };
      if (isFitted(state, inst.uid)) return { kind: "none", reason: "INSTANCE_INSTALLED" };
      if (!rigTierOf(inst.itemId) || !isRigItem(inst.itemId)) return { kind: "none", reason: "NOT_RIG" };
      return { kind: "instance", uid: inst.uid, itemId: inst.itemId, affixes: (inst.affixes || []).slice() };
    }
    if (!o.itemId) return { kind: "none", reason: "NO_TARGET" };
    if (!rigTierOf(o.itemId) || !isRigItem(o.itemId)) return { kind: "none", reason: "NOT_RIG" };
    const have = Number((state && state.equipment && state.equipment[o.itemId]) || 0);
    if (have <= 0) return { kind: "none", reason: "NOT_OWNED" };
    return { kind: "inventory", itemId: o.itemId, affixes: [] };
  }
  // uid 是否已装配（遍历成员 fitted）
  function isFitted(state, uid) {
    for (const m of (state?.members || []).concat(state?.ships || [])) {
      const f = m && m.fitted;
      if (!f) continue;
      for (const slot in f) {
        const arr = f[slot];
        if (Array.isArray(arr) && arr.indexOf(uid) >= 0) return true;
      }
    }
    return false;
  }

  // ---- 准入校验（不修改任何状态）—— 1 代 :630-671 ----
  // ---- 潜能芯片（2026-11-29）：强化催化芯片 / 高级词条芯片 ----
  // 1 代 systems/invention.js:674-720 原式：
  //   · 催化 +10%（min(1.0)），**成功才消耗**，且与词条芯片互斥（词条是必中，催化无意义）；
  //   · 词条芯片：必中 + 用玩家自选系列 + 品质恒卓越 + **抵扣校准基体**（仍扣星币与 bp），消耗 1 张。
  function _Chips() {
    const w = _W();
    return (w && w.NSK && w.NSK.Engine) ? (w.NSK.Engine.Chips || null) : null;
  }
  function chipPlan(state, o) {
    const C = _Chips();
    const op = o || {};
    const catAvail = !!(C && C.resOf && C.resOf(state, C.CATALYST) > 0);
    const useCatalyst = !!op.useCatalyst && catAvail;
    const series = String(op.affixChipSeries || "");
    const affixAvail = !!(C && series && C.affixStock && C.affixStock(state, series) > 0);
    const useAffixChip = !!op.useAffixChip && affixAvail;
    return {
      useCatalyst: useCatalyst,
      useAffixChip: useAffixChip,
      affixSeries: series,
      // 词条芯片路径下催化无意义（必中），1 代即如此
      effectiveUseCatalyst: useCatalyst && !useAffixChip,
    };
  }

  function check(state, opts) {
    const target = findTarget(state, opts);
    if (target.kind === "none") return { ok: false, reason: target.reason };
    const itemId = target.itemId;
    const tier = rigTierOf(itemId);
    if (tier < 1) return { ok: false, reason: "NOT_RIG" };

    // 两段式：上一次的待定词条必须先处置（覆盖/放入/放弃），才能开下一次
    const inv0 = _inv(state);
    if (inv0 && inv0.pending) return { ok: false, reason: "PENDING_EXISTS" };

    const existing = (target.affixes || []).slice();

    // 门槛：与制造同口径（造不出来的档位不能强化）
    const gate = RIG_TIER_GATES[tier - 1];
    const mfgLv = crewLevel(state, RIG_ENHANCE_MATERIAL_SKILL);
    if (mfgLv < gate) return { ok: false, reason: "LEVEL_GATE", gate: gate, haveLevel: mfgLv, cost: costOf(tier) };

    const cost = costOf(tier);
    const isk = Number((state && state.res && state.res.credits) || 0);
    const bp = Number((state && state.res && state.res.bp) || 0);
    if (isk < cost.isk) return { ok: false, reason: "NO_ISK", need: cost.isk, cost: cost };
    if (bp < cost.matrix) return { ok: false, reason: "NO_MATRIX", need: cost.matrix, cost: cost };
    // 词条芯片顶替校准基体（1 代 rigEnhanceCost：calibrationQty = useAffixChip ? 0 : 1）
    const plan = chipPlan(state, opts);
    const needCalib = plan.useAffixChip ? 0 : cost.calibQty;
    const calibHave = calibrationQtyOf(state, cost.calibId);
    if (calibHave < needCalib) return { ok: false, reason: "NO_CALIBRATION", need: needCalib, cost: cost };

    return {
      ok: true, target: target, itemId: itemId, tier: tier,
      existing: existing, cost: cost,
      chance: successChance(state, tier),
      focusChance: focusChance(state),
    };
  }

  // ---- 原子入口：执行一次强化尝试 —— 1 代 :681-825 ----
  // opts = { itemId | uid, focus?, rng? }
  // ⚠️ 扣费在掷骰**之前**完成（成败都扣），调用方不得重复扣费。
  function enhance(state, opts) {
    const o = opts || {};
    const c = check(state, o);
    if (!c.ok) {
      return { ok: false, reason: c.reason, gate: c.gate, haveLevel: c.haveLevel, need: c.need, cost: c.cost, success: false, affixes: [] };
    }
    const target = c.target, itemId = c.itemId, tier = c.tier, existing = c.existing, cost = c.cost;
    const plan = chipPlan(state, o);

    // ① 扣费（先于掷骰）
    state.res.credits = Math.max(0, Number(state.res.credits || 0) - cost.isk);
    state.res.bp = Math.max(0, Number(state.res.bp || 0) - cost.matrix);
    // 催化增效（inv_rig_catalyst）：每级 3% 概率不消耗校准基体；星币与 bp 照扣。
    let draw = (typeof o.rng === "function") ? o.rng : Math.random;
    // 词条芯片顶替校准基体 ⇒ 本次不消耗、也不掷「催化增效」的免耗骰（保持 rng 序列与路径一一对应）
    let calibQty = plan.useAffixChip ? 0 : cost.calibQty;
    const freeLv = researchLevel(state, "inv_rig_catalyst");
    if (calibQty > 0 && freeLv > 0) {
      if (draw() < 0.03 * freeLv) calibQty = 0;
    }
    if (calibQty > 0) {
      if (!state.archaeology) state.archaeology = {};
      if (!state.archaeology.artifacts) state.archaeology.artifacts = {};
      const A = state.archaeology.artifacts;
      A[cost.calibId] = Math.max(0, Number(A[cost.calibId] || 0) - calibQty);
      if (!(A[cost.calibId] > 0)) delete A[cost.calibId];
    }

    // ② 掷骰（成功率 / 焦点 / 系列 / 品质共用同一 rng，保证注入时可复现）
    //    催化芯片：+10%，上限 1.0（1 代 enhanceRig 原式）；词条芯片：必中，不掷成功率骰。
    const roll = draw();
    const effChance = plan.effectiveUseCatalyst ? Math.min(1.0, c.chance + 0.10) : c.chance;
    const success = plan.useAffixChip ? true : (roll < effChance);

    // ②.5 统计（成败都算一次尝试）
    const inv = _inv(state);
    inv.attempts += 1;
    if (success) inv.success += 1;
    // 芯片消耗：催化「成功才扣」；词条芯片在判定前先行消耗（1 代同：先 spend 再掷骰，必中故等价）
    const C = _Chips();
    let catalystUsed = false, affixChipUsed = false;
    if (success && plan.effectiveUseCatalyst && C && C.resTake) {
      catalystUsed = C.resTake(state, C.CATALYST, 1);
    }
    if (plan.useAffixChip && C && C.takeAffixChip) {
      affixChipUsed = C.takeAffixChip(state, plan.affixSeries);
    }

    // ③ 失败零产出（资源已扣，目标件原样保留）
    if (!success) {
      return { ok: true, success: false, affixes: existing, itemId: itemId, uid: null, cost: cost, roll: roll, catalystSaved: calibQty === 0 && cost.calibQty > 0 };
    }

    // ④ 词条系列与品质
    const pool = rigAffixSeries();
    const seriesDef = pool.length ? pool : [{ series: "", label: "", bonusKey: "", category: "" }];
    let picked = null;
    let valueIdx = 0;
    if (plan.useAffixChip) {
      // 词条芯片：系列 = 玩家自选、品质恒卓越（valueIdx=2），**不消耗任何随机**（1 代同口径）
      picked = plan.affixSeries;
      valueIdx = 2;
    } else {
      if (isFocusValid(o.focus)) {
        if (draw() < c.focusChance) picked = o.focus;
      }
      if (!picked) {
        const idx = Math.floor(draw() * seriesDef.length);
        picked = seriesDef[Math.max(0, Math.min(seriesDef.length - 1, idx))].series;
      }
      const qw = qualityWeights(state);
      const qRoll = draw();
      valueIdx = qRoll < qw.common ? 0 : (qRoll < qw.common + qw.fine ? 1 : 2);
    }
    const def = seriesDef.find(item => item.series === picked) || seriesDef[0];

    // 词条强度：以「载体系列自己的 T5 基础值」归一
    //   affixValue = baseBonus × (DESIGN[q] / seriesMax) —— 1 代 :787-793
    const Eq = _Eq();
    const rigDef = (Eq && Eq.byId) ? Eq.byId(itemId) : null;
    const baseBonus = (rigDef && rigDef.bonuses) ? Number(Object.values(rigDef.bonuses)[0]) : null;
    const seriesT5 = (rigDef && rigDef.stackGroup && Eq && Eq.EQUIPMENT) ? Eq.EQUIPMENT[rigDef.stackGroup + "_v"] : null;
    const seriesMax = (seriesT5 && seriesT5.bonuses) ? Number(Object.values(seriesT5.bonuses)[0]) : null;
    const affixValue = (baseBonus != null && isFinite(baseBonus) && isFinite(seriesMax) && seriesMax > 0)
      ? baseBonus * (RIG_ENHANCE_AFFIX_VALUES[valueIdx] / seriesMax)
      : RIG_ENHANCE_AFFIX_VALUES[valueIdx];

    const affix = {
      series: def.series,
      label: def.label,
      bonusKey: def.bonusKey,
      quality: RIG_ENHANCE_AFFIX_LABELS[valueIdx] || RIG_ENHANCE_AFFIX_LABELS[0],
      value: affixValue,
    };

    // ⑤ 两段式：成功后不立即落地，先存 pending，等玩家选「覆盖槽1 / 覆盖槽2 / 放入空槽 / 放弃」
    inv.pending = {
      targetKind: target.kind,                  // "inventory" | "instance"
      uid: target.kind === "instance" ? target.uid : null,
      itemId: itemId, tier: tier, affix: affix,
      chance: c.chance, cost: cost,
      roll: roll,
      catalystUsed: catalystUsed, affixChipUsed: affixChipUsed,
    };

    return {
      ok: true, success: true, pending: true, affixes: existing.concat([affix]), affix: affix,
      itemId: itemId, uid: null, cost: cost, roll: roll,
      chance: effChance, catalystSaved: cost.calibQty > 0 && calibQty === 0,
      catalystUsed: catalystUsed, affixChipUsed: affixChipUsed,
    };
  }

  // ---- 待定词条读取（防御式拷贝）----
  function pendingOf(state) {
    const r = _inv(state);
    const p = r ? r.pending : null;
    return p ? JSON.parse(JSON.stringify(p)) : null;
  }

  // ---- 待定词条落地 —— 1 代 :836-899 ----
  // slot = 0|1 覆盖对应词条槽；"append" 放入空槽；null/"discard" 放弃（新词条丢弃，资源不退）
  function place(state, slot) {
    const inv = _inv(state);
    const pending = inv ? inv.pending : null;
    if (!pending) return { ok: false, reason: "NO_PENDING", success: false, affixes: [] };

    // 放弃：清 pending 即可，目标件原样保留
    if (slot === null || slot === "discard") {
      inv.pending = null;
      return { ok: true, placed: false, discarded: true, itemId: pending.itemId };
    }

    // 解析目标件（实例须仍游离）
    let existing = [];
    if (pending.targetKind === "instance") {
      const EI = _EI();
      const inst = EI ? EI.resolve(state, pending.uid) : null;
      if (!inst || !inst.uid) return { ok: false, reason: "INSTANCE_NOT_FOUND", success: false, affixes: [] };
      if (isFitted(state, inst.uid)) return { ok: false, reason: "INSTANCE_INSTALLED", success: false, affixes: [] };
      existing = (inst.affixes || []).slice();
    } else {
      const have = Number((state.equipment && state.equipment[pending.itemId]) || 0);
      if (have <= 0) return { ok: false, reason: "NOT_OWNED", success: false, affixes: [] };
      existing = [];
    }

    // 组装最终词条
    let finalAffixes = null;
    if (slot === "append") {
      if (existing.length >= RIG_AFFIX_MAX) return { ok: false, reason: "AFFIX_FULL", success: false, affixes: existing };
      finalAffixes = existing.concat([pending.affix]);
    } else {
      const s = Math.floor(Number(slot));
      if (!(s === 0 || s === 1) || existing.length < s + 1) {
        return { ok: false, reason: "BAD_SLOT", success: false, affixes: existing };
      }
      finalAffixes = existing.slice();
      finalAffixes[s] = pending.affix;
    }

    let newUid = null;
    if (pending.targetKind === "instance") {
      // 游离实例：直接改写它的词条
      const inst = state.equipInstances && state.equipInstances[pending.uid];
      if (!inst) return { ok: false, reason: "INSTANCE_NOT_FOUND", success: false, affixes: [] };
      inst.affixes = finalAffixes;
      newUid = pending.uid;
    } else {
      // 库存计数件：扣 1 件 → 建游离实例（未装配），带最终词条
      const EI = _EI();
      if (!EI) return { ok: false, reason: "NO_INSTANCE_MODULE", success: false, affixes: [] };
      state.equipment[pending.itemId] -= 1;
      if (state.equipment[pending.itemId] <= 0) delete state.equipment[pending.itemId];
      newUid = EI.create(state, pending.itemId, finalAffixes);
    }

    inv.pending = null;
    return {
      ok: true, placed: true, slot: slot, uid: newUid,
      affixes: finalAffixes, affix: pending.affix, itemId: pending.itemId,
    };
  }

  // ---- 未装配的实例列表（强化产物在这里等装配；UI 装配面板用）----
  function looseInstances(state) {
    const EI = _EI();
    const out = [];
    if (!EI || !state || !state.equipInstances) return out;
    for (const uid in state.equipInstances) {
      if (isFitted(state, uid)) continue;
      const r = EI.resolve(state, uid);
      if (r && r.uid) out.push({ uid: uid, itemId: r.itemId, affixes: (r.affixes || []).slice(), def: r.def });
    }
    return out;
  }

  return {
    SKILL_KEY, RIG_ENHANCE_MATERIAL_SKILL,
    RIG_ENHANCE_ISK_PER_TIER, RIG_ENHANCE_MATRIX_PER_TIER,
    RIG_ENHANCE_AFFIX_VALUES, RIG_ENHANCE_AFFIX_LABELS, RIG_AFFIX_MAX, RIG_TIER_GATES,
    rigTierOf, isRigItem, rigAffixSeries, isFocusValid,
    crewLevel, researchLevel,
    successChance, focusChance, qualityWeights,
    costOf, calibrationIdOf, stats,
    findTarget, isFitted, check, enhance, pendingOf, place, looseInstances,
  };
});
