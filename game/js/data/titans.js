// ================================================================
// 深空星疆 —— Data.Titans：泰坦自带主武器与核心（P5）
// 逐值照搬 1 代正本 data/titans.js:69-135、557-675；名称去 EVE 裸名。
//
// ⚠️ 口径说明：1 代泰坦齐射是**离散逐轮事件**（主命中 + sweep/layerPierce/retrigger
//    + 每 2 轮核心打击 + 跨轮易伤/眩晕），离线侧靠逐轮虚拟仿真（offline-combat.js:1091）。
//    本作铁律是「O(1) 纯闭式、绝不逐秒回放」，不能整段搬。此处只落 1 代真值数据与
//    纯函数，由 engine/combat.js 的 scanFit 按 1 代**期望值口径**折算成连续 DPS：
//      · 暴击 → 1+chance×(mult−1)（1 代 rollTitanCritMultiplier 无 rng 时的返回值）
//      · retriggerSweep → 伤害预乘 chance（1 代离线同款）
//      · 核心 everyRounds → 伤害 ÷ everyRounds 均摊
//    首/末轮边界差与跨轮眩晕/易伤按期望消掉，与 1 代离线 r=0.5 同性质。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Titans = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Titans = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 1 代 TITAN_WEAPONS（:69-105）逐值
  const WEAPONS = {
    titan_weapon_dawn_spear: {
      id: "titan_weapon_dawn_spear", name: "破晓之矛", weaponType: "laser",
      baseDamage: 12000, baseHit: 100, fuelCost: 105, ammoCost: 7,
      perShotSweep: { mode: "next", damagePct: 0.35, count: 1 },
      extraAttack: { trigger: "perShot", kind: "layerPierce", damagePct: 0.25 },
    },
    titan_weapon_skyfire_salvo: {
      id: "titan_weapon_skyfire_salvo", name: "天火齐射", weaponType: "missile",
      baseDamage: 10000, baseHit: 130, fuelCost: 70, ammoCost: 7,
      perShotSweep: { mode: "all", damagePct: 0.12 },
      crit: { chance: 0.25, multiplier: 2.0, appliesToSweep: true },
    },
    titan_weapon_throne_quake: {
      id: "titan_weapon_throne_quake", name: "王座震击", weaponType: "cannon",
      baseDamage: 8000, baseHit: 80, fuelCost: 35, ammoCost: 7,
      perShotSweep: { mode: "next", damagePct: 0.20, count: 2, boostedPct: 0.30, boostTargetHpAbovePct: 0.70 },
      extraAttack: { trigger: "chancePerRound", chance: 0.25, retrigger: "perShotSweep" },
    },
  };

  // 1 代 TITAN_CORES（:107-135）逐值
  const CORES = {
    titan_core_command_matrix: {
      id: "titan_core_command_matrix", name: "统御矩阵", kind: "aura",
      squadDamageBonus: 0.10, squadHitBonus: 15, stacking: "max",
      consumption: { mode: "sustain", fuelPctOfVolley: 0.30 },
    },
    titan_core_doom_judgment: {
      id: "titan_core_doom_judgment", name: "末日裁决", kind: "doomTarget",
      everyRounds: 2, damagePctOfWeaponBase: 1.20, stunRounds: 1,
      stunDiminishing: { resistAfterFirst: 0.50 }, targetSelection: "highestBaseDamageAlive",
      consumption: { mode: "perTrigger", fuelPctOfVolley: 1.00, ammoPerTrigger: 7 },
    },
    titan_core_rift_erosion: {
      id: "titan_core_rift_erosion", name: "裂隙侵蚀", kind: "aoeErosion",
      everyRounds: 2, mode: "all", mainDamagePct: 0.30, othersDamagePct: 0.15,
      vulnerability: { type: "damageTakenUp", pct: 0.12, rounds: 2 },
      consumption: { mode: "perTrigger", fuelPctOfVolley: 0.60, ammoPerTrigger: 4 },
    },
  };

  // 1 代 getTitanWeaponRoundDamage（:557-571）。本作三把武器都无 rampPassive，
  // 保留分支以便未来扩展；无 rng 时 crit 只回传参数，由调用方取期望。
  function getTitanWeaponRoundDamage(weapon, s) {
    const st = s || {};
    const round = st.round || 1;
    let mult = 1;
    const p = weapon && weapon.rampPassive;
    if (p && p.trigger === "cycle") {
      if (round % p.cycleRounds === 0) mult *= p.burstMultiplier;
    } else if (p && p.trigger === "targetHpAbove") {
      if (typeof st.targetHpRatio === "number" && st.targetHpRatio > p.targetHpAbovePct) mult += p.bonus;
    }
    const out = { mainDamage: Math.round((weapon && weapon.baseDamage || 0) * mult), mult: mult };
    if (weapon && weapon.crit) out.crit = { chance: weapon.crit.chance, multiplier: weapon.crit.multiplier };
    return out;
  }

  // 1 代 getTitanExtraAttacks（:584-610）逐值照搬。
  function getTitanExtraAttacks(weapon, s) {
    const st = s || {};
    const round = st.round || 1;
    const out = [];
    const sw = weapon && weapon.perShotSweep;
    let sweepPct = null;
    if (sw) {
      const boosted = Boolean(sw.boostedPct && typeof st.targetHpRatio === "number" && st.targetHpRatio > sw.boostTargetHpAbovePct);
      sweepPct = boosted ? sw.boostedPct : sw.damagePct;
      const n = sw.count || 1;
      for (let i = 0; i < n; i++) out.push({ kind: "sweep", damage: Math.round(weapon.baseDamage * sweepPct), target: sw.mode, boosted: boosted });
    }
    const e = weapon && weapon.extraAttack;
    if (!e) return out;
    if (e.kind === "layerPierce") {
      out.push({ kind: "layerPierce", damage: Math.round(weapon.baseDamage * e.damagePct), target: "current" });
    } else if (e.trigger === "chancePerRound" && e.retrigger === "perShotSweep" && sw) {
      out.push({ kind: "retriggerSweep", chance: e.chance, damage: Math.round(weapon.baseDamage * sweepPct), count: sw.count || 1, target: sw.mode, boosted: sweepPct === sw.boostedPct });
    } else if (e.trigger === "perRound") {
      for (let i = 0; i < e.missiles; i++) out.push({ kind: "extra", damage: Math.round(weapon.baseDamage * e.damagePct), target: e.target });
    } else if (e.everyRounds && round % e.everyRounds === 0) {
      out.push({ kind: "extra", damage: Math.round(weapon.baseDamage * e.damagePct), target: e.target, debuff: e.debuff || null });
    }
    return out;
  }

  // 1 代 getTitanCoreStrikes（:630-652）逐值照搬。
  function getTitanCoreStrikes(core, weapon, s) {
    const st = s || {};
    const round = st.round || 1;
    const out = [];
    if (!core || !core.everyRounds || (round % core.everyRounds !== 0)) return out;
    if (core.kind === "doomTarget") {
      out.push({ kind: "doomStrike", damage: Math.round(weapon.baseDamage * core.damagePctOfWeaponBase), target: core.targetSelection });
    } else if (core.kind === "aoeErosion") {
      out.push({ kind: "coreAoe", damage: Math.round(weapon.baseDamage * core.mainDamagePct), othersDamage: Math.round(weapon.baseDamage * core.othersDamagePct), target: core.mode, vulnerability: core.vulnerability });
    }
    return out;
  }

  // 1 代 getTitanCoreConsumption（:663-675）逐值照搬。
  function getTitanCoreConsumption(core, weapon, rounds) {
    const c = core && core.consumption;
    if (!c || !(rounds > 0)) return { fuel: 0, ammo: 0 };
    const mainFuel = (weapon && weapon.fuelCost) || 0;
    if (c.mode === "sustain") {
      return { fuel: Math.round(mainFuel * (c.fuelPctOfVolley || 0)) * rounds, ammo: 0 };
    }
    const triggers = Math.floor(rounds / ((core && core.everyRounds) || 2));
    return {
      fuel: Math.round(mainFuel * (c.fuelPctOfVolley || 0)) * triggers,
      ammo: ((c.ammoPerTrigger || 0) * triggers),
    };
  }

  // 1 代 rollTitanCritMultiplier（capital-combat.js:247-251）：rng 非函数时取期望乘数。
  function critExpected(weapon) {
    const c = weapon && weapon.crit;
    if (!c) return 1;
    return 1 + Math.max(0, Number(c.chance) || 0) * (Math.max(1, Number(c.multiplier) || 1) - 1);
  }

  // 本作泰坦固定配装：破晓之矛 + 统御矩阵（1 代三套齐全，本作无选择 UI）。
  // ships.js 的 titan 条目通过这两个 id 引用，换装只改这里一行。
  const DEFAULT_WEAPON = "titan_weapon_dawn_spear";
  const DEFAULT_CORE = "titan_core_command_matrix";

  return {
    WEAPONS: WEAPONS, CORES: CORES,
    DEFAULT_WEAPON: DEFAULT_WEAPON, DEFAULT_CORE: DEFAULT_CORE,
    weaponById: function (id) { return WEAPONS[id] || null; },
    coreById: function (id) { return CORES[id] || null; },
    getTitanWeaponRoundDamage: getTitanWeaponRoundDamage,
    getTitanExtraAttacks: getTitanExtraAttacks,
    getTitanCoreStrikes: getTitanCoreStrikes,
    getTitanCoreConsumption: getTitanCoreConsumption,
    critExpected: critExpected,
  };
});
