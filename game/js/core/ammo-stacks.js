// ================================================================
// 深空星疆 —— Core.AmmoStacks：弹药实例栈层
// ----------------------------------------------------------------
// 2026-11-28「弹药实例栈」：1 代 state.ammo[] 原式移植（js/data/ammo.js）。
//   { id, type:"laser"|"missile"|"cannon", tier:"T1"|"T2", name,
//     props:{dmgMult,hitMult}, qty, loaded }
// 与 1 代逐值一致：T1 {1,1} / T2 {1.1,1.1}；loaded 默认 true；
// 同型同档严格分栈；产出并同档堆；消耗从 loaded 栈按 tier 降序（优先高级）。
//
// 本作扩展（非 1 代原式，仅为迁移/接入）：
//   · migrateFromRes(state)：旧档 state.res.ammo_* 三计数 → T1 实例栈，幂等；
//     迁移后三个 res 键仍保留为「缓存镜像」，由战斗写回同步，避免全项目读点（UI/探针）瞬间失效。
//   · state.ammoSeq 持久化分配器（1 代是模块级 _ammoSeq；本作存档要可复现，故落 state）。
//   · 每船 ammoPref 开关由 state.ammoPrefs[mid] 存（默认 true=优先高级），见战斗引擎。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Core = window.NSK.Core || {};
    window.NSK.Core.AmmoStacks = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Core = root.NSK.Core || {};
    root.NSK.Core.AmmoStacks = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const AMMO_TIER_PROPS = Object.freeze({
    T1: Object.freeze({ dmgMult: 1.0, hitMult: 1.0 }),
    T2: Object.freeze({ dmgMult: 1.1, hitMult: 1.1 })   // 1 代用户定：独立乘区 ×1.10
  });
  const AMMO_TYPE_NAMES = Object.freeze({ laser: "激光晶体弹药", missile: "导弹", cannon: "炮台弹药" });
  const AMMO_DISPLAY_NAMES = Object.freeze({
    laser:   { T1: "激光晶体弹药", T2: "聚焦相位激光弹" },
    missile: { T1: "导弹",         T2: "高爆制导导弹" },
    cannon:  { T1: "炮台弹药",     T2: "重型轨道弹药" }
  });
  const TYPES = Object.freeze(["laser", "missile", "cannon"]);
  const RES_OF = Object.freeze({ laser: "ammo_laser", missile: "ammo_missile", cannon: "ammo_cannon" });

  function ammoDisplayName(type, tier) {
    const m = AMMO_DISPLAY_NAMES[type];
    return (m && m[tier]) || AMMO_TYPE_NAMES[type] || "弹药";
  }
  function getAmmoTierProps(tier) { return AMMO_TIER_PROPS[tier] || AMMO_TIER_PROPS.T1; }
  function ammoTierRank(t) { return t === "T2" ? 2 : 1; }

  // 分配器：1 代 _ammoSeq 是模块级；本作落 state 保证存档可复现。
  function nextId(state) {
    if (!state) return "am1";
    const n = ((Number(state.ammoSeq) || 0) + 1) | 0;
    state.ammoSeq = n;
    return "am" + n;
  }
  function seedSeq(state) {
    if (!state) return;
    let max = Number(state.ammoSeq) || 0;
    for (const s of (state.ammo || [])) {
      const m = /^am(\d+)$/.exec((s && s.id) || "");
      if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
    }
    state.ammoSeq = max;
  }

  function ensure(state) {
    if (!state || typeof state !== "object") return [];
    if (!Array.isArray(state.ammo)) state.ammo = [];
    return state.ammo;
  }
  function getAmmoStacks(state, type) { return ensure(state).filter(s => s && s.type === type); }
  function getAmmoCount(state, type) {
    return getAmmoStacks(state, type).reduce((a, s) => a + (Number(s.qty) || 0), 0);
  }
  // 已装载且有量的栈，按 tier 降序（1 代 getSelectedStacks）
  function getSelectedStacks(state, type, opts) {
    const o = opts || {};
    let arr = ensure(state).filter(s => s && s.type === type && s.loaded !== false && (Number(s.qty) || 0) > 0);
    // 本作每船开关：onlyTier="T1"→只用 T1（关）；onlyTier="T2"→只用 T2（账本 T2 分摊，不降 T1）
    if (o.onlyTier) arr = arr.filter(s => s.tier === o.onlyTier);
    else if (o.preferTier === "T1") arr = arr.filter(s => s.tier === "T1");
    return arr.sort((a, b) => ammoTierRank(b.tier) - ammoTierRank(a.tier));
  }
  function getSelectedCount(state, type, opts) {
    return getSelectedStacks(state, type, opts).reduce((a, s) => a + s.qty, 0);
  }
  function hasSelectedAmmo(state, type, opts) {
    return getSelectedStacks(state, type, opts).length > 0;
  }
  function getSelectedTotal(state) {
    return ensure(state).filter(s => s && s.loaded !== false && (Number(s.qty) || 0) > 0)
      .reduce((a, s) => a + s.qty, 0);
  }
  function getSelectedHasT2(state, type) {
    return ensure(state).some(s => s && s.type === type && s.tier === "T2" && s.loaded !== false && (Number(s.qty) || 0) > 0);
  }

  // 优先高级消耗：返回 {ok, tier, hitMult, dmgMult}。opts.preferTier="T1" 时只用 T1 栈。
  function consumeForType(state, type, amount, opts) {
    const stacks = getSelectedStacks(state, type, opts);
    if (stacks.length === 0) return { ok: false, tier: "T1", hitMult: 1, dmgMult: 1 };
    let need = amount, usedTier = stacks[0].tier;
    for (const s of stacks) {
      if (need <= 0) break;
      const take = Math.min(need, s.qty);
      s.qty -= take; need -= take;
    }
    state.ammo = state.ammo.filter(s => (s.qty || 0) > 0);
    const p = getAmmoTierProps(usedTier);
    return { ok: true, tier: usedTier, hitMult: p.hitMult, dmgMult: p.dmgMult };
  }
  // 离线/账本 flush 回写净消耗（1 代 applyAmmoDelta）
  function applyDelta(state, type, used, opts) {
    if (!(used > 0)) return;
    const stacks = getSelectedStacks(state, type, opts);
    // 战斗按 res 总量消耗 T1，装填栈耗尽后同步扣除仓储栈。
    if (opts?.onlyTier === "T1") stacks.push(...reserveStacks(state, type));
    let need = used;
    for (const s of stacks) {
      if (need <= 0) break;
      const take = Math.min(need, s.qty);
      s.qty -= take; need -= take;
    }
    state.ammo = state.ammo.filter(s => (s.qty || 0) > 0);
  }

  // 产出：同型同档优先并「已装载」堆、其次未装载堆；否则新建（默认 loaded=true）。
  function add(state, opts) {
    const arr = ensure(state);
    if (!opts || !AMMO_TYPE_NAMES[opts.type]) return null;
    const t = opts.tier === "T2" ? "T2" : "T1";
    const p = opts.props || AMMO_TIER_PROPS[t];
    const nm = opts.name || ammoDisplayName(opts.type, t);
    const qty = Number(opts.qty) || 0;
    if (qty <= 0) return null;
    const loadedMatch = arr.find(s => s && s.type === opts.type && s.tier === t && s.loaded !== false);
    const unloadedMatch = arr.find(s => s && s.type === opts.type && s.tier === t && s.loaded === false);
    const existing = opts.loaded === false ? unloadedMatch : (loadedMatch || unloadedMatch);
    if (existing) { existing.qty += qty; return existing; }
    const st = {
      id: nextId(state), type: opts.type, tier: t, name: nm,
      props: { dmgMult: (p && p.dmgMult != null) ? p.dmgMult : 1, hitMult: (p && p.hitMult != null) ? p.hitMult : 1 },
      qty: qty, loaded: opts.loaded !== false
    };
    arr.push(st);
    return st;
  }

  function reserveStacks(state, type) {
    return (state.ammo || []).filter(s => s && s.type === type && s.tier === "T1" && s.loaded === false);
  }
  // 可交付弹药（2026-12-17 修）：**res 总量 − T2 栈数量**。
  // ⚠️ 旧口径 = res − (T2 栈 + 已装 T1 栈) → 货柜开出来的 T1、旧档迁移出来的 T1 全被整批减掉，
  //   玩家仓库里明明有 587 发以上，势力委托的弹药交付进度却只显示 300，任务卡住交不了。
  // 现在口径：res 是总量权威（战斗读点/UI/存档都读它），栈只是分档明细；
  //   T1 与 T2 是两种商品（T2 = 聚焦相位激光弹），只有 T2 需要从 T1 交付量里剔出去。
  function deliverable(state, type) {
    const res = Number(state.res?.[RES_OF[type]]) || 0;
    let t2 = 0;
    for (const s of state.ammo || []) {
      if (s && s.type === type && s.tier !== "T1") t2 += Math.max(0, Number(s.qty) || 0);
    }
    return Math.max(0, Math.floor(res - t2));
  }
  // 交付扣减：res 是总量权威，直接扣 res；同时按「先削 T1 栈」的顺序削栈明细。
  // ⚠️ 必须同步削 T1 栈：否则 Σ栈 > res，读档时 migrateFromRes 的「res ≤ 0 用栈上抬」会把
  //   已交付的弹药复活（白送）。T2 栈不碰（交付的是 T1 货，T2 是另一种商品）。
  function spendReserve(state, type, qty) {
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > deliverable(state, type)) return false;
    const resKey = RES_OF[type];
    state.res[resKey] = Math.max(0, (Number(state.res[resKey]) || 0) - qty);
    // 削 T1 栈明细，削到不再超过剩余总量（res ≥ Σ栈 是读档对齐的前提）
    let t1Total = 0;
    for (const s of state.ammo || []) if (s && s.type === type && s.tier === "T1") t1Total += Math.max(0, Number(s.qty) || 0);
    let allTotal = 0;
    for (const s of state.ammo || []) if (s && s.type === type) allTotal += Math.max(0, Number(s.qty) || 0);
    let over = allTotal - state.res[resKey];
    if (over > 0) {
      const order = (state.ammo || []).filter(s => s && s.type === type && s.tier === "T1" && s.loaded === false)
        .concat((state.ammo || []).filter(s => s && s.type === type && s.tier === "T1"));
      for (const s of order) {
        if (over <= 0) break;
        const take = Math.min(over, Math.max(0, Number(s.qty) || 0));
        s.qty -= take;
        over -= take;
      }
      if (state.ammo) state.ammo = state.ammo.filter(s => !((Number(s.qty) || 0) <= 0));
    }
    return true;
  }

  // 读档规范化（幂等）：字段纠正 / 按档位重命名 / 重复 id 修复 / 播种分配器。
  function normalize(state) {
    if (!state || typeof state !== "object") return;
    ensure(state);
    seedSeq(state);
    const seen = new Set();
    let maxSeq = Number(state.ammoSeq) || 0;
    for (const s of state.ammo) {
      if (!s || typeof s !== "object") continue;
      if (!AMMO_TYPE_NAMES[s.type]) s.type = "laser";
      if (s.tier !== "T2") s.tier = "T1";
      const tp = AMMO_TIER_PROPS[s.tier];
      if (!s.props || typeof s.props !== "object") s.props = { dmgMult: tp.dmgMult, hitMult: tp.hitMult };
      else {
        s.props.dmgMult = (s.props.dmgMult != null) ? Number(s.props.dmgMult) : tp.dmgMult;
        s.props.hitMult = (s.props.hitMult != null) ? Number(s.props.hitMult) : tp.hitMult;
      }
      if (typeof s.qty !== "number" || !isFinite(s.qty) || s.qty < 0) s.qty = 0;
      if (s.loaded === undefined) s.loaded = true;
      s.name = ammoDisplayName(s.type, s.tier);
      let id = s.id;
      if (typeof id !== "string" || !/^am\d+$/.test(id) || seen.has(id)) { id = nextId(state); }
      else { const n = parseInt(id.slice(2), 10); if (n > maxSeq) maxSeq = n; }
      seen.add(id); s.id = id;
    }
    state.ammoSeq = Math.max(state.ammoSeq || 0, maxSeq);
    state.ammo = state.ammo.filter(s => (s.qty || 0) > 0);
  }

  // 本作迁移：旧档 state.res.ammo_* 三计数 → T1 实例栈（每型一栈）+ 启动对齐。
  // 迁移条件：state.ammo 为空且未打 bootstrapped 标志；res 三键任一 >0。
  // res 三键保留为**总量权威**（战斗读点 / UI / 探针都读它），不 delete。
  function migrateFromRes(state) {
    if (!state || typeof state !== "object") return;
    ensure(state);
    seedSeq(state);
    normalize(state);
    if (!state.ammoBootstrapped) {
      if (state.ammo.length === 0) {
        for (const t of TYPES) {
          const qty = Number(state.res && state.res[RES_OF[t]]) || 0;
          if (qty > 0) add(state, { type: t, tier: "T1", qty: qty });
        }
      }
      state.ammoBootstrapped = true;
    }
    // ★ 12-06 启动对齐（幂等，每次读档都跑）：只在 res 键**缺失或 ≤0** 而栈里还有货时用栈补，
    //   用于救「被旧 syncMirror 覆盖 bug 抹成 0 的 T1 库存」（此时 T2 明细还在栈里）。
    //   ⚠️ 不在 res 有值时用栈上抬 —— 迁移留下的 T1 栈是过期快照，上抬会把已消耗的弹药补回来。
    if (!state.res) return;
    for (const t of TYPES) {
      const k = RES_OF[t];
      const cur = Number(state.res[k]);
      if (!isFinite(cur) || cur <= 0) {
        const stacked = getSelectedCount(state, t);
        if (stacked > 0) state.res[k] = stacked;
      }
    }
  }

  // 缓存镜像（2026-12-06 起 = **纯 no-op**，只保留调用点兼容）。
  // ⚠️ 用户实测「一千多导弹进战斗立刻清空」的根因就在这个函数：
  //   本作弹药是**双源**——T1 生产只写 res 计数、根本不进实例栈（production.js res 分支），
  //   只有 T2 走栈（ammoStack 分支）。旧实现 `res.ammo_* = 栈已装载合计` 会：
  //     ① 把只存 res 的 T1 库存整个抹成 0（实测 {1200, 栈空} → 扣 30 后 1170 → **0**）；
  //     ② 一次覆盖三型，激光/炮台陪着归零 → 引擎下一 tick 读到 stock=0 判 allDry 直接撤离。
  //   改成「只上抬」仍不够：T1 栈是迁移留下的一次性快照，会过期（res 已打到 500、栈还写 1000），
  //   上抬等于把已消耗的弹药**补回来**（免费弹）。故彻底不写回。
  //   res 是**总量权威**，由生产 / 拾取 / 战斗扣减各自显式记账；
  //   受损档（res 被旧 bug 抹成 0、T2 明细还在）由 migrateFromRes 的启动对齐救回。
  function syncMirror(state) {
    if (!state || typeof state !== "object" || !state.res) return;
  }

  // 每船「优先高级弹药」开关：默认 true（1 代全局优先高级）；关闭后该船只用 T1 栈。
  function prefOf(state, mid) {
    if (!state || !state.ammoPrefs || typeof state.ammoPrefs !== "object") return true;
    return state.ammoPrefs[mid] !== false;   // 缺省/未登记 → 开
  }
  function setPref(state, mid, on) {
    if (!state) return;
    if (!state.ammoPrefs || typeof state.ammoPrefs !== "object" || Array.isArray(state.ammoPrefs)) state.ammoPrefs = {};
    state.ammoPrefs[mid] = !!on;
  }

  return {
    deliverable, spendReserve,
    AMMO_TIER_PROPS: AMMO_TIER_PROPS, AMMO_TYPE_NAMES: AMMO_TYPE_NAMES, TYPES: TYPES, RES_OF: RES_OF,
    ammoDisplayName: ammoDisplayName, getAmmoTierProps: getAmmoTierProps, ammoTierRank: ammoTierRank,
    nextId: nextId, seedSeq: seedSeq, ensure: ensure,
    getAmmoStacks: getAmmoStacks, getAmmoCount: getAmmoCount,
    getSelectedStacks: getSelectedStacks, getSelectedCount: getSelectedCount,
    hasSelectedAmmo: hasSelectedAmmo, getSelectedTotal: getSelectedTotal, getSelectedHasT2: getSelectedHasT2,
    consumeForType: consumeForType, applyDelta: applyDelta, add: add, normalize: normalize,
    migrateFromRes: migrateFromRes, syncMirror: syncMirror,
    prefOf: prefOf, setPref: setPref
  };
});
