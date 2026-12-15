/* ================================================================
   植入体（脑插）—— 本作薄包装层（2026-11-29）
   ----------------------------------------------------------------
   ⚠️ **不复制 1 代数据**。1 代正本 `js/lib/eveidle/data/implants.js` 已在本作
      `index.html:150` 加载，全局 `IMPLANT_DB`（29 枚）与 `getImplantBonuses(state)`
      已存在，`js/lib/eveidle/data/cargo.js:553 openCargoContainer` 也直读它们。
      再造一份 `Data.Implants.DB` 会形成**双真值**（改一处不改另一处就静默漂移）。

   本层只做三件 1 代没有的事（均已用户拍板）：
   ① `MILESTONE_LEVEL = 100` —— 1 代是账号级技能 L99，本作技能挂成员，按成员等级判。
   ② 本作技能键映射：1 代 refining→refine、gasHarvesting→gas、equipmentEngineering→manufacture。
   ③ **manufacture 只给 1 枚**（用户 2026-11-29 拍板）：取 `implant_shield`（装备工程原配，
      本作 manufacture 主力也是造装备）。
      另两枚**换载体而非降级**（2026-11-29 二次拍板）：
        · `implant_missile`（弹道伤害 +5%，1 代挂 shipEngineering 造船，属凑数配对）
          → 本作 `missile` 技能。本作有独立导弹技能，语义比 1 代原配更贴。
        · `implant_armor`（装甲容量 +10%，1 代挂 boosterEngineering）
          → 本作 `defense` 技能。本作增强剂是独立 booster 队列、无成员技能；
            而 defense 技能语义就是三围容量（非减伤）。
      ⇒ 技能成就仍是 6 枚（1 代数量守恒），不是新增第 7/8 枚。

   来源归一化（给掉落到池子用）：
     1 代 `mining` → mining、`gas` → gas、
     `equipment` / `ship` / `booster` → manufacture（本作合并为一门）、
     `archaeology` → archaeology、`cargo` → cargo（货柜）、`deathspace` → deathspace、
     `wormholeShop` → 保留但本作无来源（虫洞延后），永不掉落。
   ================================================================ */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Implants = mod;
    // 同时挂一份到 root，便于 Node 探针在无 window 时取（与其它 data 模块同风格）
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Implants = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  // 本作里程碑：成员技能等级（1 代 L99 是账号级）
  const MILESTONE_LEVEL = 100;

  // 1 代技能 → 本作技能键的映射不单列成表：它只体现在下面 OVERRIDE 的 sourceSkill 上
  // （1 代 refining/gasHarvesting/equipmentEngineering → refine/gas/manufacture；
  //   shipEngineering / boosterEngineering 按效果语义改挂 missile / defense，理由见文件头 ③）。
  // 技能 → 脑插（本作口径：6 门技能各 1 枚，与 1 代 6 枚数量守恒，只换了两枚载体）
  const BY_SKILL = {
    mining: "implant_laser",
    refine: "implant_cannon",
    gas: "implant_structure",
    manufacture: "implant_shield",
    missile: "implant_missile",
    defense: "implant_armor",
  };
  // 合法技能键 = 本作 6 门（覆盖后写入的）+ 1 代原始键（未覆盖的条目仍是 1 代名）。
  // ⚠️ 别只拿「1 代→本作」的映射键校验：覆盖后写的是本作名（refine/gas/manufacture/missile/defense），
  //    只查 1 代名会把本作键当非法删掉 → 该枚掉进「掉落池」且丢失技能成就身份（2026-11-29 踩过）。
  const VALID_SKILL = {
    mining: 1, refine: 1, gas: 1, manufacture: 1, missile: 1, defense: 1,
    refining: 1, gasHarvesting: 1, shipEngineering: 1, equipmentEngineering: 1, boosterEngineering: 1,
  };

  function _base() {
    if (typeof IMPLANT_DB !== "undefined" && IMPLANT_DB) return IMPLANT_DB;
    // Node 探针兜底：从 globalThis 取（1 代库是顶层 const，vm 上下文里即全局）
    const g = (typeof globalThis !== "undefined") ? globalThis : null;
    return (g && g.IMPLANT_DB) ? g.IMPLANT_DB : {};
  }

  // 本作覆盖：把 1 代 source / sourceSkill 翻译成本作键，并执行 ③ 的降级。
  const OVERRIDE = {
    implant_laser:   { sourceSkill: "mining",      sourceSkillName: "采矿" },
    implant_cannon:  { sourceSkill: "refine",      sourceSkillName: "冶炼" },
    implant_structure: { sourceSkill: "gas",       sourceSkillName: "采气" },
    implant_shield:  { sourceSkill: "manufacture", sourceSkillName: "制造" },
    // 1 代挂在「舰船工程 / 增强剂制造」上，但配对是凑数的（造船技能给武器伤害）。
    // 本作按效果语义换载体：导弹伤害 → missile 技能；装甲容量 → defense（三围容量）技能。
    implant_missile: { sourceSkill: "missile", sourceSkillName: "导弹" },
    implant_armor:   { sourceSkill: "defense", sourceSkillName: "防御" },
    // 批次二三枚原本挂 1 代三个制造技能 → 统一归本作 manufacture
    implant_arch_scan:   { source: "manufacture", sourceName: "装备制造" },
    implant_arch_speed:  { source: "manufacture", sourceName: "舰船制造" },
    implant_arch_unique: { source: "manufacture", sourceName: "增强剂制造" },
  };

  // 来源归一化：1 代三个制造类技能来源 → manufacture（本作合并为一门）
  const SOURCE_ALIAS = {
    equipment: "manufacture",
    ship: "manufacture",
    booster: "manufacture",
  };

  let _db = null;
  function db() {
    if (_db) return _db;
    const base = _base();
    const out = {};
    for (const k of Object.keys(base)) {
      out[k] = Object.assign({}, base[k]);
      if (OVERRIDE[k]) Object.assign(out[k], OVERRIDE[k]);
      // 清理降级项遗留的 1 代 sourceSkill（有 sourceSkill 的会被当技能成就，必须删干净）
      if (out[k].source === "manufacture" && OVERRIDE[k] && !OVERRIDE[k].sourceSkill) delete out[k].sourceSkill;
      if (out[k].sourceSkill && !VALID_SKILL[out[k].sourceSkill]) delete out[k].sourceSkill;
      // 来源归一化（掉落到池子用本作键）
      if (out[k].source && SOURCE_ALIAS[out[k].source]) out[k].source = SOURCE_ALIAS[out[k].source];
    }
    _db = out;
    return _db;
  }

  const DB = new Proxy({}, {
    get(_, k) { return db()[k]; },
    has(_, k) { return k in db(); },
    ownKeys() { return Reflect.ownKeys(db()); },
    getOwnPropertyDescriptor(_, k) { return Object.getOwnPropertyDescriptor(db(), k); },
  });

  function all() { return Object.keys(db()).map(k => db()[k]); }
  function byId(id) { return db()[id] || null; }
  function bySkill(skillKey) { return BY_SKILL[skillKey] ? byId(BY_SKILL[skillKey]) : null; }
  function skillKeys() { return Object.keys(BY_SKILL); }
  // 按来源取（已归一化到本作键）；虫洞系 7 枚 source=wormholeShop，本作无来源 → 永不命中。
  function ofSource(src) { return all().filter(i => i.source === src); }

  // 考古遗珍在本作以宇宙奇珍入库，保留原植入体标记承载既有增益。
  const ARCH_COSMIC = {
    implant_collect_mining: "cosmic_arch_ore_yield",
    implant_collect_gas: "cosmic_arch_gas_yield",
    implant_double_mining: "cosmic_arch_ore_twin",
    implant_double_gas: "cosmic_arch_gas_twin",
  };
  return { MILESTONE_LEVEL, DB, BY_SKILL, ARCH_COSMIC, all, byId, bySkill, skillKeys, ofSource };
});
