/* ================================================================
   植入体（脑插）引擎 —— 2026-11-29 复刻 1 代 `js/data/implants.js` 的三大函数
   ----------------------------------------------------------------
   1 代正本：`getImplantBonuses(state)` / `grantImplant(state,id)` /
             `grantImplantForSkill` / `reconcileImplantsFromSkills`（账号级，L99）。
   本作口径（用户已拍板的两处）：
   - 里程碑改 **任一成员任一技能 L100**（1 代账号级 L99）；
   - `manufacture` 一门合并 3 个 1 代技能，L100 只给 1 枚 `implant_shield`。

   硬性约束：内部键全 ASCII；tick 管线无 Math.random（里程碑检查纯函数）；
             不直接 localStorage；UMD 挂命名子键 `NSK.Engine.Implants`。
   ================================================================ */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Implants = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Implants = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {

  const W = () => (typeof window !== "undefined" && window.NSK) ? window.NSK : null;
  function D() { const w = W(); return (w && w.Data && w.Data.Implants) ? w.Data.Implants : null; }
  function S() { const w = W(); return (w && w.Engine && w.Engine.Settle) ? w.Engine.Settle : null; }
  function AD() { const w = W(); return (w && w.Engine && w.Engine.AdBuff) ? w.Engine.AdBuff : null; }

  // 掉落常量（1 代 `js/data/implants.js:438-445` 原值）
  // 采矿/采气：p = (area.baseTime / REF) / DROP_INV，满装战列单枚 ~24~31h
  const DROP_INV_MINING = 691200;
  const DROP_REF_MINING = 20;
  const DROP_INV_GAS = 691200;
  const DROP_REF_GAS = 20;
  // 考古成功（1 代 `archaeology:success` 事件监听，4 枚同池）
  const DROP_ARCH_PER_SUCCESS = 0.001;   // 考古宇宙奇珍基础概率 0.1%（军团精通·文明追寻者相对 ×1.50 ⇒ 0.15%）
  // 死亡空间 6/10 三处清场（1 代固定 5%）
  const DROP_DEATHSPACE = 0.05;

  function ensure(state) {
    if (!state) return null;
    if (!state.implants || typeof state.implants !== "object" || Array.isArray(state.implants)) state.implants = {};
    return state.implants;
  }
  function allIds() { const d = D(); return d ? d.all().map(i => i.id) : []; }
  function has(state, id) { return !!(state && state.implants && state.implants[id]); }
  function count(state) {
    const own = (state && state.implants) || {};
    return allIds().filter(id => !!own[id]).length;
  }

  // 授予。已拥有 → 不重复，**转 1 个小型脑突触加速提取剂（5 分钟）**。
  // 2026-11-30 起照 1 代 `data/implants.js:501-504`（`addExtractor(state,"small",1)`），
  // 不再折 200 功勋。返回 { ok, id } / { dup:true, extractor:"small" }。
  function grant(state, id) {
    const d = D();
    if (!state || !d || !d.byId(id)) return { ok: false, err: "BAD_ID" };
    ensure(state);
    if (state.implants[id]) {
      const A = AD();
      if (A && A.addExtractor) A.addExtractor(state, "small", 1);
      return { dup: true, extractor: "small" };
    }
    state.implants[id] = true;
    // 考古遗珍以宇宙奇珍入库，原标记继续用于永久增益与防重复掉落。
    const cosmic = d.ARCH_COSMIC && d.ARCH_COSMIC[id];
    if (cosmic) {
      if (!state.res || typeof state.res !== "object") state.res = {};
      state.res[cosmic] = 1;
    }
    if (typeof state._dirty !== "undefined") state._dirty = true;
    return { ok: true, id: id };
  }

  // 单技能里程碑判定：该技能是否有成员达到 L100。返回对应脑插 id（无则 null）。
  function skillMilestoneOf(state, skillKey) {
    const d = D(), st = S();
    if (!d || !st || !d.bySkill(skillKey)) return null;
    const lv = d.MILESTONE_LEVEL;
    const ms = (state && state.members) || [];
    for (const m of ms) {
      const xp = (m && m.skills && typeof m.skills[skillKey] === "number") ? m.skills[skillKey] : 0;
      if (st.levelOf(xp) >= lv) return d.bySkill(skillKey).id;
    }
    return null;
  }

  // 幂等补发：遍历 4 门技能，达标即授予。返回本次新授予的 id 数组。
  // ⚠️ 和 1 代一样必须「已拥有就跳过」——本函数会在读档/结算时反复调用，
  //    不做这个判断会导致「每次重载重复触发」。
  function reconcile(state) {
    const d = D();
    if (!d) return [];
    ensure(state);
    const granted = [];
    for (const sk of d.skillKeys()) {
      const id = skillMilestoneOf(state, sk);
      if (!id || state.implants[id]) continue;
      const r = grant(state, id);
      if (r && r.ok) granted.push(id);
    }
    return granted;
  }

  // ---- 聚合：**直接复用 1 代 `getImplantBonuses(state)`**（全局函数，`js/lib/eveidle/data/implants.js:425`）----
  // 1 代该函数覆盖 weaponDamage / hpCap / archaeology / repair / collect / refiningEff /
  // planetSpeed / planetSlot / shipMfgEff / boosterEff 十类，逐值同构，不再复制一份。
  // 唯一缺口：`doubleOutput`（双生概率）1 代不在聚合里（在 selectors 另接），这里补上。
  const EMPTY = () => ({
    weaponDamage: { laser: 1, cannon: 1, missile: 1 },
    hpCap: { shield: 1, armor: 1, structure: 1 },
    archaeology: { scan: 1, speed: 1, unique: 1 },
    repair: 1,
    collect: { mining: 1, gas: 1 },
    refiningEff: 1,
    planetSpeed: 1,
    planetSlot: 0,
    shipMfgEff: 1,
    boosterEff: 1,
    doubleChance: { mining: 0, gas: 0, smelt: 0, booster: 0 },
  });

  function bonuses(state) {
    const out = EMPTY();
    out.doubleChance = { mining: 0, gas: 0, smelt: 0, booster: 0 };
    const d = D();
    if (!d || !state) return out;
    // 1) 主体走 1 代
    if (typeof getImplantBonuses === "function") {
      try { Object.assign(out, getImplantBonuses(state)); } catch (e) { /* 兜底走 EMPTY */ }
    }
    // 2) 补 doubleOutput（1 代 `selectors.js` 另接；本作统一进聚合，各消费点只读这一份）
    for (const id of Object.keys(d.DB)) {
      if (!state.implants || !state.implants[id]) continue;
      const imp = d.DB[id];
      if (!imp || imp.type !== "doubleOutput") continue;
      const acts = Array.isArray(imp.activity) ? imp.activity : [imp.activity];
      for (const a of acts) {
        if (out.doubleChance[a] === undefined) out.doubleChance[a] = 0;
        out.doubleChance[a] += (Number(imp.doubleChance) || 0);
      }
    }
    return out;
  }

  // 便捷取单值（各消费点用，避免到处解构）
  function weaponMult(state, weapon) { return bonuses(state).weaponDamage[weapon] || 1; }
  function hpCapMult(state, layer) { return bonuses(state).hpCap[layer] || 1; }
  function collectMult(state, activity) { return bonuses(state).collect[activity] || 1; }
  function doubleChanceOf(state, activity) { return bonuses(state).doubleChance[activity] || 0; }

  // ---- 掉落（1 代概率原值）----
  // 采矿/采气：p = (baseTime / REF) / DROP_INV。baseTime 取该作业的单批基础秒数。
  function miningDropChance(baseTime, activity) {
    const ref = activity === "gas" ? DROP_REF_GAS : DROP_REF_MINING;
    const inv = activity === "gas" ? DROP_INV_GAS : DROP_INV_MINING;
    const bt = Number(baseTime) || 0;
    if (!(bt > 0)) return 0;
    return Math.min(1, (bt / ref) / inv);
  }
  // 该来源尚未拥有的脑插（已拥有的不再参与掷骰，避免「抽到重复」白给）
  function missingOfSource(state, src) {
    const d = D();
    if (!d) return [];
    return d.ofSource(src).filter(i => !has(state, i.id));
  }
  // 按来源掷一次掉落（确定性 rng 由调用方注入）。返回授予的 id 或 null。
  function rollDrop(state, src, chance, rng) {
    if (!(chance > 0)) return null;
    const pool = missingOfSource(state, src);
    if (!pool.length) return null;
    const u = (typeof rng === "function") ? rng() : Math.random();
    if (!(u < chance)) return null;
    const idx = Math.min(pool.length - 1, Math.floor(((typeof rng === "function" ? rng() : Math.random()) * pool.length)));
    const r = grant(state, pool[idx].id);
    return r && r.ok ? r.id : null;
  }

  // ---- 死亡空间 6/10 三处清场（1 代 `IMPLANT_SHIP_MFG_DEATHSPACES`，固定 5%）----
  const DEATHSPACE_IDS = ["angel_ded_6_10", "blood_ded_6_10", "sansha_ded_6_10"];
  // 清 1 本 → 掷 1 次
  function dropDeathspace(state, siteId, rng, chanceMult) {
    if (DEATHSPACE_IDS.indexOf(String(siteId)) === -1) return null;
    const mult = Math.max(1, Number(chanceMult) || 1);
    return rollDrop(state, "deathspace", Math.min(1, DROP_DEATHSPACE * mult), rng);
  }
  // 折叠清 k 本 → 只掷 1 次，概率取 1-(1-p)^k（与逐本独立掷同分布，O(1) 不随 k 变大）
  function dropDeathspaceMany(state, siteId, k, rng, chanceMult) {
    if (DEATHSPACE_IDS.indexOf(String(siteId)) === -1) return null;
    const n = Math.max(0, Math.floor(Number(k) || 0));
    if (n <= 0) return null;
    const mult = Math.max(1, Number(chanceMult) || 1);
    const perBook = Math.min(1, DROP_DEATHSPACE * mult);
    const p = 1 - Math.pow(1 - perBook, n);
    return rollDrop(state, "deathspace", p, rng);
  }

  return {
    DROP_INV_MINING, DROP_REF_MINING, DROP_INV_GAS, DROP_REF_GAS,
    DROP_ARCH_PER_SUCCESS, DROP_DEATHSPACE, DEATHSPACE_IDS,
    ensure, has, count, allIds, grant, reconcile, skillMilestoneOf,
    bonuses, weaponMult, hpCapMult, collectMult, doubleChanceOf,
    miningDropChance, missingOfSource, rollDrop, dropDeathspace, dropDeathspaceMany,
  };
});
