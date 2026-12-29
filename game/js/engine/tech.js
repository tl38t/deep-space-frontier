// ================================================================
// 深空星疆 —— Engine.Tech：科技树研究（单线队列）
// ----------------------------------------------------------------
// 1 代研究系统的核心是「花时间」而不是「花点」。本作使用游戏进度时间推进，
// 离线期间继续研究（与生产队列一致），但因为一个节点只研究一次，
// 不存在 §14.5 那种「按 tick 累加货币」的红线问题。
//
// 状态（state.tech）：
//   { levels: { techId: 1 },
//     prog:   { techId: 0.42 },                  ← 取消研究后**保留下来的进度**（0~1，相对当前目标等级）
//     active: { id, targetLevel, base, startedAt, endsAt } | null }
//
// 为什么用绝对时间戳 endsAt 而不是剩余秒数递减：
//   离线结算时只需要比较 now >= endsAt，不需要按 dt 累计，精度不受 tick 粒度影响。
//
// 取消研究（cancel）：已花的星币**不退**，但把「已过时间占比」折进 prog[id] 保存下来；
// 下次对同一节点 start 时从 base=prog[id] 接着走，只需再熬剩下的 (1-base) 时长。
// 为什么存「比例」而不是「已熬秒数」：等级/时长改数值时比例仍然成立，秒数会失真。
//
// ⚠️ 存档不升 STATE_VERSION：state.tech 是 additive 字段，ensure() 补齐（同剧情系统做法）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Tech = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Tech = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function _Tech() {
    const D = (typeof window !== "undefined" && window.NSK) ? window.NSK.Data : null;
    return (D && D.Tech) ? D.Tech : null;
  }
  function gameNow(state) {
    const GT = typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.GameTime;
    return GT && GT.now ? GT.now(state) : Date.now();
  }

  const TITAN_RESEARCH_LOCK_TEXT = "完成一艘泰坦装配后解放";
  function isTitanResearchNode(node, T) {
    return !!node && ((node.line || "") === "titan" || (!!(T && T.lineOf) && T.lineOf(node) === "titan"));
  }
  function titanResearchUnlocked(state) {
    if (!state) return false;
    const t = ensureShape(state);
    if (t.titanResearchUnlocked) return true;
    // 兼容接入前已拥有泰坦的存档；首舰后来损失也保留解锁状态。
    const hasTitan = Array.isArray(state.ships) && state.ships.some(s => s && s.shipId === "titan");
    if (hasTitan) {
      t.titanResearchUnlocked = true;
      state._dirty = true;
      return true;
    }
    return false;
  }
  function recordTitanAssembly(state) {
    if (!state) return false;
    const t = ensureShape(state);
    if (t.titanResearchUnlocked) return false;
    t.titanResearchUnlocked = true;
    state._dirty = true;
    return true;
  }

  let _lineNodeCacheTech = null;
  let _lineNodeIdsByKey = null;
  function lineNodeIds(T, key) {
    if (_lineNodeCacheTech !== T || !_lineNodeIdsByKey) {
      _lineNodeCacheTech = T;
      _lineNodeIdsByKey = Object.create(null);
      const nodes = T && T.all ? T.all() : [];
      for (const node of nodes) {
        const line = T.lineOf ? T.lineOf(node) : (node.line || "");
        (_lineNodeIdsByKey[line] || (_lineNodeIdsByKey[line] = [])).push(node.id);
      }
    }
    return _lineNodeIdsByKey[key] || [];
  }
  function hasLineProgress(state, T, key) {
    if (!state || !state.tech) return false;
    const ids = lineNodeIds(T, key);
    for (const id of ids) if (levelOf(state, id) > 0) return true;
    const isInLine = id => {
      const node = T.byId && T.byId(id);
      return !!node && (T.lineOf ? T.lineOf(node) : (node.line || "")) === key;
    };
    if (state.tech.active && isInLine(state.tech.active.id)) return true;
    for (const queued of (state.tech.queue || [])) {
      const step = parseStepKey(queued);
      if (step && isInLine(step.id)) return true;
    }
    return false;
  }
  function lineUnlockState(state, key) {
    if (key === "titan") {
      const unlocked = titanResearchUnlocked(state);
      return { unlocked: unlocked, reason: unlocked ? "" : TITAN_RESEARCH_LOCK_TEXT };
    }
    const T = _Tech();
    const rule = T && T.lineUnlockOf ? T.lineUnlockOf(key) : null;
    if (!rule) return { unlocked: true, reason: "" };
    const groups = Array.isArray(rule.anyOf) ? rule.anyOf : [];
    const unlocked = groups.some(group => Array.isArray(group) && group.every(req =>
      levelOf(state, req.id) >= (req.level || 1)));
    if (unlocked || hasLineProgress(state, T, key)) return { unlocked: true, reason: "" };
    return { unlocked: false, reason: rule.reason || "完成基础科技后解锁。" };
  }

  // ⚡ 读路径轻量守卫（2026-11-30 全量回归：arch_probe 闭式 0.166ms→0.859ms 的性能回退根因）。
  //   bonusSum/levelOf 在战斗热路径每门武器×每层血量被调用，原来每次跑完整 ensure
  //   （含 for-in levels/prog 全量清洗 + T.byId 查表），profile 里 ensure 占 19006 采样 / _Tech 12367。
  //   读路径只需保证「结构在」即可安全取值为 0；深度清洗属于写路径职责（start/cancel/UI）。
  function ensureShape(state) {
    if (!state || !state.tech || typeof state.tech !== "object") {
      if (!state) return { levels: {}, prog: {}, cycle: {}, active: null, queue: [], schemaVersion: 7, hourBank: 0, researchSec: 0, titanResearchUnlocked: false };
      state.tech = { levels: {}, prog: {}, cycle: {}, active: null, queue: [], schemaVersion: 7, hourBank: 0, researchSec: 0, titanResearchUnlocked: false };
    }
    const t = state.tech;
    if (!t.levels || typeof t.levels !== "object") t.levels = {};
    if (!t.prog || typeof t.prog !== "object") t.prog = {};
    if (!t.cycle || typeof t.cycle !== "object") t.cycle = {};
    if (t.active === undefined) t.active = null;
    if (t.titanResearchUnlocked === undefined) t.titanResearchUnlocked = false;
    // 2026-12-05 研究队列（1 代 pendingQueue 等价物）：老档补空数组，不升 STATE_VERSION。
    if (!Array.isArray(t.queue)) t.queue = [];
    return t;
  }

  // —— 循环研究（2026-12-04，照 1 代 techId="cycle:<id>" 的前缀约定）——
  const CYCLE_PREFIX = "cycle:";
  function isCycleId(id) { return typeof id === "string" && id.indexOf(CYCLE_PREFIX) === 0; }
  function cycleIdOf(id) { return String(id).slice(CYCLE_PREFIX.length); }

  // 累计科研时长（秒）：已完成研究的时长总和，循环研究的解锁门读它。
  //   1 代口径是「实际完成的研究 + 实际抵扣的科研工时」（systems/research.js:64-67 读
  //   state.research.accumulatedResearchSeconds）。本作把「完成」作为唯一累加点：
  //   银行抵扣只是加速，抵扣的那段时间在完成时随 fullSec 一并计入，不重复计算。
  function accumulatedResearchSec(state) {
    const t = ensureShape(state);
    return Math.max(0, Number(t.researchSec) || 0);
  }
  // 旧档没有 researchSec 时的反推（只跑一次，之后写回存档）：
  //   = 各节点「已完成等级」的时长之和。取消中未完成的进度不计（1 代同样只算完成）。
  function deriveResearchSec(state) {
    const T = _Tech();
    const t = ensureShape(state);
    if (!T) return 0;
    let sum = 0;
    for (const node of T.all()) {
      const lv = t.levels[node.id] || 0;
      for (let n = 1; n <= lv; n += 1) sum += secOf(node, n);
    }
    return sum;
  }
  function cycleOf(state, cid) {
    const T = _Tech();
    return (T && T.cycleById) ? T.cycleById(cid) : null;
  }
  function cycleLevelOf(state, cid) {
    return Math.max(0, Math.floor(Number(ensureShape(state).cycle[cid]) || 0));
  }
  function cycleUnlocked(state) {
    const T = _Tech();
    const gate = (T && T.CYCLE_UNLOCK_SEC) || 0;
    return accumulatedResearchSec(state) >= gate;
  }
  function cycleDurationSec(cid, level) {
    const T = _Tech();
    return (T && T.cycleDurationSec) ? T.cycleDurationSec(cid, level) : 0;
  }
  function cycleCostOf(cid, level) {
    const T = _Tech();
    return (T && T.cycleCostOf) ? T.cycleCostOf(cid, level) : 0;
  }

  function ensure(state) {
    const t = ensureShape(state);
    // 科技数据格式版本：不升 STATE_VERSION，研究系统内部做一次性迁移。
    // v1→v2 将旧 mining_all 的已完成等级同步到新气云专精，保持旧档原有气体加成。
    // 不必让引擎永远背着旧算法兼容分支。
    if (!isFinite(Number(t.schemaVersion)) || Number(t.schemaVersion) < 1) t.schemaVersion = 1;
    if (Number(t.schemaVersion) < 2) {
      const legacyMiningLv = Math.min(5, Math.max(0, Math.floor(Number(t.levels.mining_all) || 0)));
      const gasLv = Math.max(0, Math.floor(Number(t.levels.gas_theory) || 0));
      if (legacyMiningLv > gasLv) t.levels.gas_theory = legacyMiningLv;
      t.schemaVersion = 2;
      if (state) state._dirty = true;
    }
    // v2→v3 拆分矿脉/气云勘测：旧「矿脉勘测」同时给两类伴生资源概率，
    // 将已有等级复制到新气云节点，保持旧档已获得的采气伴生概率不变。
    if (Number(t.schemaVersion) < 3) {
      const legacySurveyLv = Math.min(5, Math.max(0, Math.floor(Number(t.levels.mining_survey) || 0)));
      const gasSurveyLv = Math.max(0, Math.floor(Number(t.levels.gas_survey) || 0));
      if (legacySurveyLv > gasSurveyLv) t.levels.gas_survey = legacySurveyLv;
      t.schemaVersion = 3;
      if (state) state._dirty = true;
    }
    // v3→v4：索敌改由科技等级解锁。旧档已经研究三人编制或存有索敌设置时，
    // 自动补齐索敌理论 III，保持既有编制与已选策略可用。
    if (Number(t.schemaVersion) < 4) {
      const legacyTargeting = state && state.combatTargeting && Object.keys(state.combatTargeting).length > 0;
      if ((Number(t.levels.combat_squad_2) || 0) >= 1 || legacyTargeting)
        t.levels.combat_targeting = Math.max(3, Number(t.levels.combat_targeting) || 0);
      t.schemaVersion = 4;
      if (state) state._dirty = true;
    }
    // v4→v5：通用弹药配给拆成激光 / 导弹 / 射弹三条专属分支。
    // 已完成等级复制到三种武器，保证原先的通用免耗收益不丢；未完成进度、当前研究和队列转到激光分支承接。
    if (Number(t.schemaVersion) < 5) {
      const legacyAmmoIds = {
        ammo_supply: "ammo_supply_laser",
        advanced_ammo_supply: "advanced_ammo_supply_laser",
      };
      const weaponTypes = ["laser", "missile", "cannon"];
      for (const oldId of Object.keys(legacyAmmoIds)) {
        const oldLevel = Math.min(5, Math.max(0, Math.floor(Number(t.levels[oldId]) || 0)));
        const oldProg = Math.max(0, Math.min(0.999999, Number(t.prog[oldId]) || 0));
        const suffix = oldId === "ammo_supply" ? "ammo_supply_" : "advanced_ammo_supply_";
        for (const type of weaponTypes) {
          const id = suffix + type;
          t.levels[id] = Math.max(oldLevel, Math.floor(Number(t.levels[id]) || 0));
        }
        const continuationId = legacyAmmoIds[oldId];
        if (oldProg > (Number(t.prog[continuationId]) || 0)) t.prog[continuationId] = oldProg;
        if (t.active && t.active.id === oldId) t.active.id = continuationId;
        t.queue = t.queue.map(key => {
          const step = parseStepKey(key);
          return step && step.id === oldId ? formatStepKey(continuationId, step.targetLevel) : key;
        });
        delete t.levels[oldId];
        delete t.prog[oldId];
      }
      t.schemaVersion = 5;
      if (state) state._dirty = true;
    }
    // v5→v6：把旧版合并节点 prod_all 拆为 boostereng / shipcomp / shipasm。
    // 已完成等级复制到三条专精；进行中的等级与队列转到增强剂工程续接，之后各专精只作用于对应产线。
    if (Number(t.schemaVersion) < 6) {
      const oldLevel = Math.min(5, Math.max(0, Math.floor(Number(t.levels.prod_all) || 0)));
      for (const id of ["boostereng", "shipcomp", "shipasm"])
        t.levels[id] = Math.max(oldLevel, Math.floor(Number(t.levels[id]) || 0));
      const oldProg = Math.max(0, Math.min(0.999999, Number(t.prog.prod_all) || 0));
      if (oldProg > (Number(t.prog.boostereng) || 0)) t.prog.boostereng = oldProg;
      if (t.active && t.active.id === "prod_all") t.active.id = "boostereng";
      t.queue = (Array.isArray(t.queue) ? t.queue : []).map(key => {
        const step = parseStepKey(key);
        return step && step.id === "prod_all" ? formatStepKey("boostereng", step.targetLevel) : key;
      });
      delete t.levels.prod_all;
      delete t.prog.prod_all;
      t.schemaVersion = 6;
      if (state) state._dirty = true;
    }
    // v6→v7：首舰制造许可独立留在制造线，原泰坦专项研究统一归入首舰装配后解锁的泰坦线。
    // 已研究过旧泰坦制造链的存档自动获得新许可；只排队/正在研究旧材料学时转为许可研究。
    if (Number(t.schemaVersion) < 7) {
      const oldTitanIds = ["titan_materials", "titan_metallurgy", "titan_structures", "titan_propulsion",
        "titan_assembly", "titan_weapons", "titan_shielding", "titan_command"];
      const hasOldTitanLevel = oldTitanIds.some(id => (Number(t.levels[id]) || 0) > 0);
      const activeOldTitan = t.active && oldTitanIds.indexOf(t.active.id) >= 0;
      if (!Number(t.levels.titan_license) && hasOldTitanLevel) t.levels.titan_license = 1;
      if (!Number(t.levels.titan_license) && activeOldTitan) {
        const base = Math.max(0, Math.min(0.999999, Number(t.active.base) || 0));
        t.active.id = "titan_license";
        if (base > (Number(t.prog.titan_license) || 0)) t.prog.titan_license = base;
        t.queue = (Array.isArray(t.queue) ? t.queue : []).filter(key => {
          const step = parseStepKey(key);
          return !step || oldTitanIds.indexOf(step.id) < 0;
        });
      } else if (!hasOldTitanLevel && !activeOldTitan && !Number(t.levels.titan_license)) {
        let addedLicense = false;
        t.queue = (Array.isArray(t.queue) ? t.queue : []).reduce((out, key) => {
          const step = parseStepKey(key);
          if (!step || oldTitanIds.indexOf(step.id) < 0) { out.push(key); return out; }
          if (!addedLicense) { out.push(formatStepKey("titan_license", 1)); addedLicense = true; }
          return out;
        }, []);
      }
      t.schemaVersion = 7;
      if (state) state._dirty = true;
    }
    // v7→v8：移除文物自动出售协议，只保留第五层的自动兑换协议；清理旧等级、研究和队列项。
    if (Number(t.schemaVersion) < 8) {
      delete t.levels.autosell;
      delete t.prog.autosell;
      if (t.active && t.active.id === "autosell") t.active = null;
      t.queue = (Array.isArray(t.queue) ? t.queue : []).filter(key => {
        const step = parseStepKey(key);
        return !step || step.id !== "autosell";
      });
      t.schemaVersion = 8;
      if (state) state._dirty = true;
    }
    // 科研工时银行（2026-11-30 广告系统）：1 代 researchHourBank 的等价物，单位秒。
    // 只在 start() 时抵扣，不自动消耗；跨天不清零（与 1 代一致）。
    if (!isFinite(Number(t.hourBank)) || Number(t.hourBank) < 0) t.hourBank = 0;
    // 清洗：非法 id / NaN 等级
    for (const k in t.levels) {
      const v = t.levels[k];
      if (!isFinite(v) || v <= 0) delete t.levels[k];
    }
    // 清洗：保留进度越界/垃圾值。
    // ⚠️ 只在「该节点已修满 maxLevel」时才删掉半截进度 —— 多级节点 Lv1 已完成、
    // Lv2 研究到一半后取消时 levels[k]=1 仍然存在，误删会丢掉玩家已熬的时间。
    const T0 = _Tech();
    for (const k in t.prog) {
      const v = t.prog[k];
      if (!isFinite(v) || v <= 0 || v >= 1) { delete t.prog[k]; continue; }
      // 循环研究没有等级上限，永远不会「修满」→ 只要定义还在就保留
      if (isCycleId(k)) {
        if (!cycleOf(state, cycleIdOf(k))) delete t.prog[k];
        continue;
      }
      const nd = T0 ? T0.byId(k) : null;
      if (!nd) { delete t.prog[k]; continue; }
      const maxLv = T0.maxLevelOf ? T0.maxLevelOf(nd) : 1;
      if ((t.levels[k] || 0) >= maxLv) delete t.prog[k];
    }
    // 循环等级清洗：非正/非法删，合法取整（1 代 core/research-state.js:227-231 同口径）
    for (const k in t.cycle) {
      const lv = Math.floor(Number(t.cycle[k]));
      if (!isFinite(lv) || lv <= 0) delete t.cycle[k];
      else t.cycle[k] = lv;
    }
    // 累计科研时长：旧档没有 → 按已完成等级反推一次并写回（此后只由 advance 累加）
    if (!isFinite(Number(t.researchSec)) || Number(t.researchSec) < 0) {
      t.researchSec = deriveResearchSec(state);
    }
    const a = t.active;
    if (a && (!a.id || !isFinite(a.endsAt))) t.active = null;
    // 队列清洗（1 代 buildProjectedResearchLevels 同口径）：坏格式/未知节点/已满级/重复项移除。
    // 不改存档版本；旧档没有 queue 时上面已补空数组。
    if (t.queue.length) {
      const T1 = _Tech();
      const seen = new Set();
      const cleaned = [];
      for (const key of t.queue) {
        const p = parseStepKey(key);
        if (!p || seen.has(key)) continue;
        const lv = levelOf(state, p.id);
        if (lv >= p.targetLevel) continue;          // 已完成 / 倒序 → 丢
        const nd = T1 ? T1.byId(p.id) : null;
        if (!isCycleId(p.id) && (!nd || p.targetLevel > (T1.maxLevelOf ? T1.maxLevelOf(nd) : 1))) continue;
        seen.add(key);
        cleaned.push(key);
      }
      t.queue = cleaned.slice(0, QUEUE_LIMIT);
    }
    return t;
  }

  // ── 研究队列（2026-12-05，照 1 代 pendingQueue）──────────────────────────
  // 队列项格式 "id@targetLevel"，循环研究是 "cycle:<cid>@<level>"（本作 id 自带前缀）。
  // 队列只存「等待项」；正在研究的那一项在 active 里，完成时才从队首取出顶上。
  const QUEUE_LIMIT = 5;   // 初期 5（用户 2026-12-05 定）；以后扩容只改这里

  function formatStepKey(id, targetLevel) { return String(id) + "@" + targetLevel; }
  function parseStepKey(key) {
    if (typeof key !== "string") return null;
    const i = key.lastIndexOf("@");
    if (i <= 0) return null;
    const id = key.slice(0, i);
    const lv = Number(key.slice(i + 1));
    if (!id || !Number.isInteger(lv) || lv < 1) return null;
    return { id: id, targetLevel: lv, key: key };
  }

  // 投影等级：已完成 + 正在研究 + 队列里的每一项都算作「到手后」的等级。
  // 前置校验用它 ⇒ 前序队列项可以满足后序项的前置（1 代 buildProjectedResearchLevels）。
  function projectedLevels(state) {
    ensure(state);
    const p = {};
    for (const id in state.tech.levels) p[id] = state.tech.levels[id];
    const bump = (id, lv) => { if (isFinite(lv) && lv > (p[id] || 0)) p[id] = lv; };
    if (state.tech.active) bump(state.tech.active.id, state.tech.active.targetLevel);
    for (const key of state.tech.queue) {
      const s = parseStepKey(key);
      if (s) bump(s.id, s.targetLevel);
    }
    return p;
  }

  function levelOfProjected(state, id) {
    if (isCycleId(id)) {
      const cur = cycleLevelOf(state, cycleIdOf(id));
      let mx = cur;
      for (const key of state.tech.queue) {
        const s = parseStepKey(key);
        if (s && s.id === id && s.targetLevel > mx) mx = s.targetLevel;
      }
      const a = state.tech.active;
      if (a && a.id === id && a.targetLevel > mx) mx = a.targetLevel;
      return mx;
    }
    return projectedLevels(state)[id] || 0;
  }

  // 已积累但尚未完成的研究进度（0~1）——取消研究后保留
  function savedProgressOf(state, id) {
    ensure(state);
    const v = state.tech.prog[id];
    return (isFinite(v) && v > 0 && v < 1) ? v : 0;
  }

  function levelOf(state, id) {
    return ensureShape(state).levels[id] || 0;
  }

  // 单项是否已研究到顶（单级节点 = 研究过一级；多级节点 = 修满 maxLevel）
  function isDone(state, id) {
    const T = _Tech();
    const node = T ? T.byId(id) : null;
    if (!node) return false;
    return levelOf(state, id) >= (T.maxLevelOf ? T.maxLevelOf(node) : 1);
  }

  // 编制容量 = 基础 1 + Σ（每级的 squadCap 增量 × 当前等级）
  // 单级节点等价于「研究过就 +n」；多级节点每级 +n（1 代也是按级线性叠加）。
  function squadCapacity(state) {
    const T = _Tech();
    if (!T) return 1;
    ensure(state);
    let cap = T.BASE_SQUAD_CAP;
    for (const node of T.all()) {
      const lv = levelOf(state, node.id);
      if (lv < 1) continue;
      cap += ((node.bonus && node.bonus.squadCap) || 0) * lv;
    }
    return cap;
  }

  // 研究某目标等级所需时长（秒）。
  // 1 代原式：durationByLevel = 2197.541 × rank × 3^(n-1)（逐级 ×3，全 83 节点零误差）。
  // 本作数据层只产 `secByLevel`（长度 = maxLevel），第 n 级 = 数组[n-1]；
  //   超出数组长度（数据只给了前几级）沿用末级 ×3^(超出)，这是 1 代曲线的自然延伸。
  // ⚠️ 标量 `sec` 兜底分支**不是生产路径**：2026-12-04 起数据层不再写 `node.sec`。
  //   留着只为「外部传入的合成节点」（探针构造 {sec:1800} 验算）仍有定义，别据此以为
  //   节点数据里有 sec 字段可用 —— 那样又会回到「两处各存一份、只改一处」的老问题。
  // 取消续研时 base 是比例，与本函数无关，照旧乘在 needMs 上。
  function secOf(node, targetLevel) {
    if (!node) return 0;
    const arr = node.secByLevel;
    if (Array.isArray(arr) && arr.length) {
      const n = Math.max(1, Math.floor(Number(targetLevel) || 1));
      if (n <= arr.length) return Math.max(0, Number(arr[n - 1]) || 0);
      const last = Math.max(0, Number(arr[arr.length - 1]) || 0);
      return last * Math.pow(3, n - arr.length);
    }
    return Math.max(0, Number(node.sec) || 0);
  }

  // 通用：把某 bonus 键按「每级增量 × 当前等级」汇总（全节点求和，与 squadCap 同一口径）。
  // 新乘区（命中 / 赏金 / 冶炼 / 制造 / 跳数 / 燃料）都走这里聚合，引擎热路径只消费下面的派生访问器。
  function bonusSum(state, key) {
    const T = _Tech();
    if (!T) return 0;
    const t = ensureShape(state);
    const levels = t.levels;
    let s = 0;
    for (const node of T.all()) {
      const lv = levels[node.id] || 0;
      if (lv < 1) continue;
      const b = (node.bonus && node.bonus[key]) || 0;
      if (b) s += b * lv;
    }
    // 循环研究：五条无限分支各自挂一个既有乘区键（1 代 core/research-state.js:376-379
    // 也是把 cycleResearchLevels 直接并进同一个 group 汇总，没有第二套乘区）。
    if (Array.isArray(T.CYCLE) && t.cycle) {
      for (const c of T.CYCLE) {
        const lv = t.cycle[c.id] || 0;
        if (lv > 0 && c.bonusKey === key) s += (Number(c.per) || 0) * lv;
      }
    }
    return s;
  }

  // 热路径需要读取单一节点加成时，避免 bonusSum 扫描整棵科技树。
  function bonusOfNode(state, id, key) {
    const T = _Tech();
    const node = T && T.byId ? T.byId(id) : null;
    const perLevel = node && node.bonus ? Number(node.bonus[key]) || 0 : 0;
    return levelOf(state, id) * perLevel;
  }

  // 小行星核钻取：全宇宙普通矿石丰度的加性增量（不作用于气云或月矿）。
  function miningAbundanceBonus(state) {
    return bonusOfNode(state, "asteroid_core", "asteroidMiningAbundance");
  }

  const INDUSTRIAL_SHIP_TECH = {
    mining: {
      cruiser: ["ind_mining_cruiser", "indMineCruiser"],
      battleship: ["ind_mining_battleship", "indMineBattleship"],
      flagship: ["ind_mining_flagship", "indMineFlagship"],
      command_cruiser: ["mining_fleet", "commandCruiserMining"],
      command_battleship: ["ind_command_battleship", "commandBattleshipMining"],
      command_flagship: ["ind_command_flagship", "commandFlagshipMining"],
    },
    gas: {
      cruiser: ["ind_gas_cruiser", "indGasCruiser"],
      battleship: ["ind_gas_battleship", "indGasBattleship"],
      flagship: ["ind_gas_flagship", "indGasFlagship"],
      command_cruiser: ["mining_fleet", "commandCruiserGas"],
      command_battleship: ["ind_command_battleship", "commandBattleshipGas"],
      command_flagship: ["ind_command_flagship", "commandFlagshipGas"],
    },
  };
  const INDUSTRIAL_COMMAND_AURA_TECH = {
    command_cruiser: ["mining_fleet", "commandCruiserAura"],
    command_battleship: ["ind_command_battleship", "commandBattleshipAura"],
    command_flagship: ["ind_command_flagship", "commandFlagshipAura"],
  };
  // 工业作业舰与工业指挥舰分别按工业级别读取采矿/采气效率专精。
  function industrialShipEfficiencyMult(state, industrialClass, operation) {
    const group = INDUSTRIAL_SHIP_TECH[operation];
    const entry = group && group[industrialClass];
    return entry ? 1 + bonusOfNode(state, entry[0], entry[1]) : 1;
  }
  // 指挥舰光环强度科技是相对加成，由 Ships.starMiningAuraOf 乘到舰船基础光环上。
  function industrialShipAuraBonus(state, industrialClass) {
    const entry = INDUSTRIAL_COMMAND_AURA_TECH[industrialClass];
    return entry ? bonusOfNode(state, entry[0], entry[1]) : 0;
  }

  // —— 方案 A 六乘区访问器（纯 O(节点)，热路径可安全调用）——
  // 命中：加性叠加到武器 hit（独立于指挥塔的命中加成，不同乘区）
  function hitBonus(state) { return bonusSum(state, "hitAdd"); }
  // 剿匪赏金：连乘（1 + Σ 每级比例）。本作赏金的**唯一**活源，不接精通点死代码 combatYieldMult。
  function bountyMult(state) { return 1 + bonusSum(state, "bountyMult"); }
  // T1/T2 弹药免耗概率，按激光 / 导弹 / 射弹分别研究；战斗按期望值结算连续弹耗。
  function ammoSaveChance(state, tier, weaponType) {
    const tierKey = String(tier || "T1").toUpperCase() === "T2" ? "T2" : "T1";
    const typeKey = { laser: "Laser", missile: "Missile", cannon: "Cannon" }[String(weaponType || "").toLowerCase()];
    const key = typeKey ? "ammoSave" + typeKey + tierKey : "ammoSave" + tierKey;
    // 旧档迁移或外部调用留下的通用值仍能安全叠加；正常科技树只写入类型专属键。
    const legacy = typeKey ? bonusSum(state, "ammoSave" + tierKey) : 0;
    return Math.max(0, Math.min(0.5, bonusSum(state, key) + legacy));
  }
  function repairFuelMult(state) { return Math.max(0.1, 1 - bonusSum(state, "repairFuel")); }
  function tacticalDropMult(state) { return 1 + bonusSum(state, "tacticalDrop"); }
  function combatCargoBonus(state) { return Math.max(0, bonusSum(state, "combatCargo")); }
  function combatSalvagePartsMult(state) { return 1 + bonusSum(state, "combatSalvageParts"); }
  // 冶炼产出：连乘（仅 smelt 队列）
  function smeltYieldMult(state) { return 1 + bonusSum(state, "smeltYield"); }
  // 制造耗时：缩短因子（<1 缩短；封顶 90% 缩减，防止除零/反向）。仅 manufacture 分支。
  function manuSpeedFactor(state) { return Math.max(0.1, 1 - bonusSum(state, "manuSpeed")); }
  // 常用制造配方的原料节省；星币、势力声望与文物不受影响，实际扣料由生产队列按重复批次累计取整。
  function manufacturingMaterialDiscount(state, category) {
    const key = {
      fuel: "fuelMaterialCost", ammo: "ammoMaterialCost",
      component: "componentMaterialCost", probe: "probeMaterialCost",
      booster: "boosterMaterialCost",
    }[String(category || "")];
    return key ? Math.max(0, Math.min(0.5, bonusSum(state, key))) : 0;
  }
  // 生产队列可预排订单数加成；产线仍按顺序逐项运行，不会提高并行产能。
  function queueOrderBonus(state, queueType) {
    const key = {
      smelt: "smeltQueueSlot", equip: "equipQueueSlot",
      manufacture: "manufactureQueueSlot", booster: "boosterQueueSlot",
    }[String(queueType || "")];
    return key ? Math.max(0, Math.floor(bonusSum(state, key))) : 0;
  }
  // 强化剂双倍产出几率，与植入体/增强剂效果相加后统一掷骰。
  function boosterDoubleChance(state) { return Math.max(0, Math.min(1, bonusSum(state, "boosterDoubleChance"))); }
  // 制造车间内的燃料、弹药、探针分别读取自己的双倍产出专精。
  function manufacturingDoubleChance(state, category) {
    const key = {
      fuel: "fuelDoubleChance", ammo: "ammoDoubleChance", probe: "probeDoubleChance",
    }[String(category || "")];
    return key ? Math.max(0, Math.min(1, bonusSum(state, key))) : 0;
  }
  // 跳数惩罚：在精通点·航线优化之后再减的百分比（最低值由 logistics.hopPenaltyOf 收口）
  function hopReduce(state) { return bonusSum(state, "hopReduce"); }
  // 燃料消耗：缩短因子（<1 减耗；封顶 90% 缩减）
  function fuelMult(state) { return Math.max(0.1, 1 - bonusSum(state, "fuelEff")); }

  // 一代 Frontier 泰坦研究支线的专属效果。
  function titanSlotBonus(state, slot) {
    const key = { high: "titanHighSlot", mid: "titanMidSlot", low: "titanLowSlot", rig: "titanRigSlot" }[slot];
    return key ? Math.max(0, Math.floor(bonusSum(state, key))) : 0;
  }
  function titanFuelMult(state) { return Math.max(0.1, 1 - bonusSum(state, "titanConsumption")); }
  function titanRepairMult(state) { return 1 + bonusSum(state, "titanRepair"); }
  function titanForgeTimeFactor(state) { return 1 / (1 + bonusSum(state, "titanForge")); }
  function titanMaterialCostMult(state) { return Math.max(0.1, 1 - bonusSum(state, "titanMatCost")); }
  function titanCapFuelMult(state) { return Math.max(0.1, 1 - bonusSum(state, "titanCapFuel")); }

  // —— 1 代主树补完 12 乘区（2026-11-30）——
  // 口径全照 1 代 core/research-state.js:418：同类加成纯加法汇总，唯一乘子 1+Σ，科研内部绝不复利。
  // researchGroups 分组表见 1 代 core/selectors.js:2461-2470 / systems/manufacturing.js:170。
  function allMiningMult(state) { return 1 + bonusSum(state, "allMining") + bonusSum(state, "mining") + bonusSum(state, "gas"); }
  // 全制造乘区与三条队列专精分开，避免把增强剂/组件/总装加成互相串到别的产线。
  function allMfgMult(state) { return 1 + bonusSum(state, "allMfg"); }
  function boosterMfgMult(state) { return 1 + bonusSum(state, "booster"); }
  function shipCompMfgMult(state) { return 1 + bonusSum(state, "shipComp"); }
  function shipAsmMfgMult(state) { return 1 + bonusSum(state, "shipAsm"); }
  function allWeaponMult(state) { return 1 + bonusSum(state, "allWeapon") + bonusSum(state, "weaponDmg"); }
  function combatExpMult(state) { return 1 + bonusSum(state, "combatExp"); }
  function tierHpMult(state) { return 1 + bonusSum(state, "tierHp"); }
  function repairMult(state) { return 1 + bonusSum(state, "repair"); }
  function reclaimBonus(state) { return bonusSum(state, "reclaim"); }
  function buildSpeedFactor(state) { return Math.max(0.1, 1 - bonusSum(state, "build")); }
  function planProdMult(state) { return 1 + bonusSum(state, "planProd"); }
  function planBuildCostMult(state) { return Math.max(0.1, 1 - bonusSum(state, "planBuildCost")); }
  function autoRenewUnlocked(state) { return levelOf(state, "planauto") >= 1; }
  // 行星丰度探测（2026-12-15）：未研究只显示档位，研究后可看精确丰度倍率（UI app.js planetAbTxt）。
  function planetAbundanceUnlocked(state) { return levelOf(state, "planet_scan") >= 1; }
  // 势力委托板容量加成（2026-12-01）：每级 +1 单，上限由 data/reputation.js 的 BOARD_CAP_MAX 收口。
  //   这里只返回「加多少」，基础值与上限都在数据层，避免两处各自写死数字。
  function questSlots(state) { return bonusSum(state, "questSlot"); }

  // —— 外交线四乘区（2026-12-04，1 代无此类研究，取值全在本作提议值）——
  //   与既有科研同一口径：同组纯加法，唯一乘子 1+Σ；消费方分别在
  //   Engine.Faction.grantAndRefresh（声望/星币）、cooldownLeft（补单）、Engine.FactionShop（售价）。
  function dipRepMult(state) { return 1 + bonusSum(state, "dipRep"); }
  function dipCreditMult(state) { return 1 + bonusSum(state, "dipCredit"); }
  // 售价折扣：下限 0.5，防止叠成 0 元购（三档 3% + 顶级单级，理论上限远低于此）
  function shopPriceMult(state) { return Math.max(0.5, 1 - bonusSum(state, "dipDiscount")); }
  // 补单间隔：下限 0.2（30min → 最短 6min），同样防除零/反向
  function questCdMult(state) { return Math.max(0.2, 1 - bonusSum(state, "dipCd")); }

  // 战斗专精（2026-11-30 补全 7 节点）：1 代 COMBAT_RESEARCH_GROUPS
  //   （core/selectors.js:2457-2471）——同组纯加法汇总，唯一乘子 1+Σ，科研内部绝不复利。
  //   伤害按武器类型：allWeapon + weaponDmg + 该型专精 + tactical；
  //   容量按层：tierHp + 该层专精 + tactical。本作火炮沿用 1 代 projDmg 组。
  function researchWeaponMult(state, weaponType) {
    const key = weaponType === "cannon" ? "projDmg" : ((weaponType || "") + "Dmg");
    return 1 + bonusSum(state, "allWeapon") + bonusSum(state, "weaponDmg")
      + bonusSum(state, key) + bonusSum(state, "tactical");
  }
  function researchHpMult(state, layer, shipClass) {
    const cls = Math.floor(Number(shipClass) || 0);
    const coreDefense = (cls === 3 || cls === 4)
      ? bonusSum(state, "coreDefenseCruiserBattleship")
      : ((cls === 5 || cls === 6) ? bonusSum(state, "coreDefenseFlagship") : 0);
    return 1 + bonusSum(state, "tierHp") + bonusSum(state, layer) + bonusSum(state, "tactical") + coreDefense;
  }

  // 循环研究的可行性（与 canStart 同构，规则差异只有「无 maxLevel」与「累计时长解锁门」）
  function cycleCanStart(state, id) {
    const T = _Tech();
    const cid = cycleIdOf(id);
    const def = cycleOf(state, cid);
    if (!def) return { ok: false, err: "没有这项循环研究" };
    ensure(state);
    if (!cycleUnlocked(state)) {
      const gate = (T && T.CYCLE_UNLOCK_SEC) || 0;
      const leftH = Math.max(0, (gate - accumulatedResearchSec(state)) / 3600);
      return { ok: false, err: "累计科研达 " + Math.round(gate / 3600) + " 小时解锁（还差 " + Math.ceil(leftH) + " 小时）" };
    }
    if (state.tech.active) {
      const cur = state.tech.active.id;
      const nm = isCycleId(cur) ? ((cycleOf(state, cycleIdOf(cur)) || {}).name || cur) : (((T && T.byId(cur)) || {}).name || cur);
      return { ok: false, err: "正在研究「" + nm + "」" };
    }
    const targetLevel = cycleLevelOf(state, cid) + 1;
    const cost = cycleCostOf(cid, targetLevel);
    if ((state.res.credits || 0) < cost) return { ok: false, err: "星币不足（需 " + cost + "）" };
    return { ok: true, node: def, cycleId: cid, cost: cost, targetLevel: targetLevel, sec: cycleDurationSec(cid, targetLevel) };
  }

  // 研究某项的可行性（不扣费，纯判定，供 UI 与 start 共用）
  function canStart(state, id) {
    const T = _Tech();
    if (!T) return { ok: false, err: "科技数据缺失" };
    if (isCycleId(id)) return cycleCanStart(state, id);
    const node = T.byId(id);
    if (!node) return { ok: false, err: "没有这项科技" };
    ensure(state);
    const lineKey = T.lineOf ? T.lineOf(node) : (node.line || "");
    const lineGate = lineUnlockState(state, lineKey);
    if (!lineGate.unlocked) return { ok: false, err: lineGate.reason };
    const maxLv = T.maxLevelOf ? T.maxLevelOf(node) : 1;
    if (levelOf(state, id) >= maxLv) return { ok: false, err: "已研究完成" };
    if (state.tech.active) {
      return { ok: false, err: "正在研究「" + ((T.byId(state.tech.active.id) || {}).name || state.tech.active.id) + "」" };
    }
    if (!T.prereqOk(node, key => levelOf(state, key))) {
      const miss = (node.requires || []).find(r => levelOf(state, r.id) < (r.level || 1));
      const mn = miss ? (T.byId(miss.id) || {}).name || miss.id : "前置";
      return { ok: false, err: "需先完成「" + mn + "」" };
    }
    const cost = (node.cost && node.cost.credits) || 0;
    if ((state.res.credits || 0) < cost) return { ok: false, err: "星币不足（需 " + cost + "）" };
    return { ok: true, node: node, cost: cost, targetLevel: levelOf(state, id) + 1 };
  }

  // ── 队列动作（2026-12-05，照 1 代 systems/research.js 的入队/移除/队首衔接）──
  // 入队只校验不扣钱：真正轮到它、由 start() 启动时才扣（1 代同口径）。
  // 校验用「投影等级」⇒ 前序队列项可以满足后序项的前置；但仍要求逐项升一级，不许跳级。
  function enqueue(state, id, targetLevel, now) {
    const T = _Tech();
    if (!T) return { ok: false, reason: "DATA_MISSING", err: "科技数据缺失" };
    ensure(state);
    const cyc = isCycleId(id);
    const cid = cyc ? cycleIdOf(id) : id;
    const def = cyc ? cycleOf(state, cid) : T.byId(id);
    if (!def) return { ok: false, reason: "UNKNOWN_TECH", err: "没有这项科技" };
    if (!cyc) {
      const lineKey = T.lineOf ? T.lineOf(def) : (def.line || "");
      const lineGate = lineUnlockState(state, lineKey);
      if (!lineGate.unlocked) return {
        ok: false,
        reason: lineKey === "titan" ? "TITAN_RESEARCH_LOCKED" : "TECH_LINE_LOCKED",
        err: lineGate.reason,
      };
    }
    const maxLv = cyc ? Infinity : (T.maxLevelOf ? T.maxLevelOf(def) : 1);
    const cur = levelOfProjected(state, id);
    const want = (isFinite(targetLevel) && targetLevel > 0) ? Math.floor(targetLevel) : cur + 1;
    // 重复检查要早于「倒序」判断：否则同一项排第二遍时投影已把它算进去，
    // 会先撞上 want<=cur 而报「已完成」，误导玩家（真因是「已在队列中」）。
    if (state.tech.queue.indexOf(formatStepKey(id, want)) >= 0) {
      return { ok: false, reason: "ALREADY_QUEUED", err: "这项已在队列中" };
    }
    if (want <= cur) {
      const a = state.tech.active;
      const activeSame = a && a.id === id && a.targetLevel === want;
      return { ok: false, reason: activeSame ? "ALREADY_ACTIVE" : "ALREADY_COMPLETED", err: "已在研究中或已完成" };
    }
    if (want !== cur + 1) return { ok: false, reason: "SKIP_LEVEL", err: "不能跳级，需先排到 Lv." + (cur + 1) };
    if (want > maxLv) return { ok: false, reason: "LEVEL_OUT_OF_RANGE", err: "已达最高等级" };
    if (cyc && !cycleUnlocked(state)) return { ok: false, reason: "CYCLE_LOCKED", err: "循环研究尚未解锁" };
    if (!cyc && !T.prereqOk(def, k => levelOfProjected(state, k))) {
      const miss = (def.requires || []).find(r => levelOfProjected(state, r.id) < (r.level || 1));
      return { ok: false, reason: "PREREQ_UNMET", err: "需先完成「" + (((miss && T.byId(miss.id)) || {}).name || (miss ? miss.id : "前置")) + "」" };
    }
    // 只有「同一等级已经在研究」才算重复；1 代允许给正在研究的科技排下一等级
    // （activeResearch=Lv1 时可以把 Lv2 排进队列，完成后自动衔接）。
    if (state.tech.active && state.tech.active.id === id && state.tech.active.targetLevel === want) {
      return { ok: false, reason: "ALREADY_ACTIVE", err: "这一级正在研究中" };
    }
    if (state.tech.queue.length >= QUEUE_LIMIT) {
      return { ok: false, reason: "QUEUE_FULL", err: "队列已满（最多 " + QUEUE_LIMIT + " 项）" };
    }
    const key = formatStepKey(id, want);
    state.tech.queue.push(key);
    if (state.tech.queue.length === QUEUE_LIMIT) globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"J05");
    state._dirty = true;
    return { ok: true, reason: null, key: key, id: id, targetLevel: want, name: (cyc ? def.name : def.name) };
  }

  // 级联入队（一键补齐前置，1 代 systems/research.js 的 enqueueResearchCascade）：
  // 把「把 id 升到 targetLevel」缺的每一步按拓扑序排队——前置在前、目标在后。
  // 每一步仍走 enqueue()（投影校验 / 逐项升一级 / 轮到才扣钱），不另造一套规则。
  // 返回 { ok, enqueued, skipped, failed, queueFull, reason }，与 1 代同口径。
  function enqueueCascade(state, id, targetLevel) {
    const empty = { ok: false, enqueued: [], skipped: [], failed: [], queueFull: false };
    const T = _Tech();
    if (!T) return Object.assign({}, empty, { reason: "DATA_MISSING", err: "科技数据缺失" });
    ensure(state);
    const cyc = isCycleId(id);
    const def = cyc ? cycleOf(state, cycleIdOf(id)) : T.byId(id);
    if (!def) return Object.assign({}, empty, { reason: "UNKNOWN_TECH", err: "没有这项科技" });
    const maxLv = cyc ? Infinity : (T.maxLevelOf ? T.maxLevelOf(def) : 1);
    // 未指定等级时取详情里的「下一级」：普通科技看真实等级，循环科技看循环等级。
    // 与 1 代 detail 的 nextTarget 一致（队列里已有的等级不算已修完）。
    const fallback = cyc ? levelOfProjected(state, id) + 1 : levelOf(state, id) + 1;
    const want = (isFinite(targetLevel) && targetLevel > 0) ? Math.floor(targetLevel) : fallback;
    if (want < 1 || want > maxLv) return Object.assign({}, empty, { reason: "LEVEL_OUT_OF_RANGE", err: "等级超出范围" });

    // 循环科技没有前置链：退回单项入队（1 代 enqueueCycleResearch 同效果）。
    if (cyc) {
      const r = enqueue(state, id, want);
      return {
        ok: r.ok,
        enqueued: r.ok ? [r.key] : [],
        skipped: [],
        failed: r.ok ? [] : [formatStepKey(id, want) + "(" + (r.reason || r.err) + ")"],
        queueFull: r.reason === "QUEUE_FULL",
        reason: r.ok ? null : (r.reason || "PARTIAL"),
        err: r.err,
      };
    }

    const projected = projectedLevels(state); // 快照：已排队项也算「到手后」（1 代同口径）
    const steps = [];
    const visiting = new Set();               // 只在坏数据成环时兜底，正常链路不触发
    (function gather(tid, tgt) {
      const n = T.byId(tid);
      if (!n) return;
      const cur = Number(projected[tid]) || 0;
      if (tgt <= cur) return;                 // 已完成 / 已排队 / 正在研究 → 不用补
      if (visiting.has(tid)) return;
      visiting.add(tid);
      for (const p of (n.requires || [])) gather(p.id, p.level || 1); // 先铺前置链
      for (let lv = cur + 1; lv <= tgt; lv++) {
        const k = formatStepKey(tid, lv);
        if (steps.indexOf(k) < 0) steps.push(k);                       // 跨分支去重
      }
      visiting.delete(tid);
    })(id, want);

    const enqueued = [], skipped = [], failed = [];
    let queueFull = false;
    for (const key of steps) {
      const s = parseStepKey(key);
      if (!s) continue;
      const r = enqueue(state, s.id, s.targetLevel); // 每次重算投影，前序项自动满足后序
      if (r.ok) { enqueued.push(key); continue; }
      if (r.reason === "ALREADY_QUEUED" || r.reason === "ALREADY_ACTIVE" || r.reason === "ALREADY_COMPLETED") {
        skipped.push(key);                    // 非致命：投影快照与实际略有出入
      } else {
        failed.push(key + "(" + (r.reason || r.err) + ")");
        queueFull = r.reason === "QUEUE_FULL";
        break;                                // 容量/前置硬阻断，后续同样排不进
      }
    }
    return {
      ok: failed.length === 0,
      enqueued, skipped, failed, queueFull,
      reason: failed.length ? (queueFull ? "QUEUE_FULL" : "PARTIAL") : null,
    };
  }

  // 从队列移除一项（按 stepKey 精确匹配，只删一项，其余顺序不动）
  function dequeue(state, key) {
    ensure(state);
    const i = state.tech.queue.indexOf(key);
    if (i < 0) return { ok: false, err: "队列中没有这一项" };
    state.tech.queue.splice(i, 1);
    state._dirty = true;
    return { ok: true, key: key };
  }

  // 调整顺序：from/to 是队列数组下标（0 = 队首）。不校验前置——顺序是玩家的决定，
  // 前置在真正启动时由 canStart 兜底；非法前置的项会被跳过（不会卡死整条队列）。
  function moveQueue(state, from, to) {
    ensure(state);
    const q = state.tech.queue;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= q.length || to < 0 || to >= q.length) {
      return { ok: false, err: "无效的位置" };
    }
    if (from === to) return { ok: true };
    const item = q.splice(from, 1)[0];
    q.splice(to, 0, item);
    state._dirty = true;
    return { ok: true, from: from, to: to };
  }
  function moveQueueToTop(state, from) { return moveQueue(state, from, 0); }
  function moveQueueToBottom(state, from) { return moveQueue(state, from, state.tech.queue.length - 1); }

  // 队列项详情（UI 用）：解出名称 / 目标等级 / 预计耗时 / 费用
  function queueView(state) {
    ensure(state);
    const T = _Tech();
    const now = gameNow(state);
    return state.tech.queue.map(function (key, idx) {
      const s = parseStepKey(key);
      if (!s) return null;
      const cyc = isCycleId(s.id);
      const def = cyc ? cycleOf(state, cycleIdOf(s.id)) : (T ? T.byId(s.id) : null);
      if (!def) return null;
      const sec = cyc ? cycleDurationSec(cycleIdOf(s.id), s.targetLevel) : secOf(def, s.targetLevel);
      const cost = cyc ? cycleCostOf(cycleIdOf(s.id), s.targetLevel) : ((def.cost && def.cost.credits) || 0);
      const speed = researchSpeedMult(state);
      return {
        index: idx, key: key, id: s.id, name: def.name, targetLevel: s.targetLevel,
        isCycle: cyc, sec: sec, needSec: sec * speed, cost: cost, now: now,
      };
    }).filter(Boolean);
  }

  // 完成当前项后，把队首合法项顶上（1 代 startNextFromQueue）。
  // 用「上一项完成时刻」作虚拟起点：离线一次性结算时，队列里的多项能连续按点完成，
  // 而且 guard 只按队列长度走 —— 结算 O(队列长度)，与离线时长无关。
  // 返回 { ok, started } 供结算播报；失败不崩、不自动丢弃队列项（玩家能看见并处理）。
  function startNextFromQueue(state, atMs) {
    ensure(state);
    if (state.tech.active) return { ok: false, err: "已有进行中的研究" };
    const q = state.tech.queue;
    const base = isFinite(atMs) ? atMs : gameNow(state);
    // guard 用初始长度：每项最多尝试一次；非法/钱不够的项留在队列里供玩家处理，
    // 但不再往下试（否则钱不够时会跳过前面那项，破坏「队首优先」语义）。
    if (!q.length) return { ok: false, err: "队列为空" };
    const s = parseStepKey(q[0]);
    if (!s) { q.shift(); state._dirty = true; return { ok: false, err: "队列项格式无效，已移除" }; }
    const v = canStart(state, s.id);
    if (!v.ok) return { ok: false, err: v.err, key: s.key };
    if (v.targetLevel !== s.targetLevel) {
      // 投影与实际不符（例如玩家取消了前置队列项）⇒ 把这项的非下一等级版本重排进队首
      q.shift(); q.unshift(formatStepKey(s.id, v.targetLevel)); state._dirty = true;
      return { ok: false, err: "前置变化，已重排目标等级" };
    }
    const r = start(state, s.id, base);
    if (!r.ok) return { ok: false, err: r.err, key: s.key };
    // ⚠️ start() 内部会调 ensure()，而 ensure 的队列清洗会「重建数组」——
    // 上面缓存的 q 引用此刻已失效，直接 q.shift() 删的是旧数组，队首出不来。
    // 必须重新取引用并按 key 精确删除（顺带防前置变化时目标等级被重排）。
    const q2 = state.tech.queue;
    const idx = q2.indexOf(s.key);
    if (idx >= 0) q2.splice(idx, 1);
    state._dirty = true;
    return { ok: true, started: s.key, id: s.id };
  }

  // 从队列原子启动一项（1 代 startQueuedResearch）：校验通过才出队 + 启动，
  // 失败时队列原位不动（前置没满足 / 星币不足都不会丢项）。
  function startQueued(state, key, atMs) {
    ensure(state);
    if (state.tech.active) return { ok: false, err: "已有进行中的研究" };
    const q = state.tech.queue;
    const idx = q.indexOf(key);
    if (idx < 0) return { ok: false, err: "队列中没有这一项" };
    const s = parseStepKey(key);
    if (!s) return { ok: false, err: "队列项格式无效", key: key };
    const v = canStart(state, s.id);
    if (!v.ok) return { ok: false, err: v.err, key: key };
    if (v.targetLevel !== s.targetLevel) return { ok: false, err: "前置变化，请先调整队列", key: key };
    const r = start(state, s.id, isFinite(atMs) ? atMs : gameNow(state));
    if (!r.ok) return { ok: false, err: r.err, key: key };
    // start() 内 ensure 可能重建数组，必须重新取引用按 key 删（与 startNextFromQueue 同款）
    const q2 = state.tech.queue;
    const i2 = q2.indexOf(key);
    if (i2 >= 0) q2.splice(i2, 1);
    state._dirty = true;
    return { ok: true, key: key, id: s.id, targetLevel: s.targetLevel };
  }

  // 开始研究：扣星币（**全额，即使已保留进度也照收**），写 active
  // base = 之前取消时留下来的进度；本次只需要熬剩下的 (1-base) 时长。
  // 科研技能对研究时长的乘数：由科研舱驻舱者的 research（＝发明等级）决定。
  // 2026-11-30 用户拍板：**每级 +0.5% 科研效率**（原 2%）。理由见下。
  //   1 代科技树时长是冻结的（systems/research.js:77 直取 durationByLevel，全引擎无速度乘区），
  //   本作节点时长已按 1 代表照搬，若再挂 2%/级 会把基线整体压掉 25%+（Lv17 → ×0.746），
  //   等于变相推翻「时长按一代来」。0.5%/级 的量级 = Lv50 ×0.80 / Lv100 ×0.667，
  //   是「边际回馈」而非「重标定」。等级来源见 settle 的 XP_RATE / 科技节点 xp / 发明循环，
  //   实际能到 Lv60~100，故本乘区上限约 −23%~−33%。
  // 无人驻舱 → ×1.4，与生产队列的无人惩罚同一口径（用户定的规则 2）。
  const RESEARCH_SPEED_PER_LV = 0.005;
  function researchSpeedMult(state) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const B = E ? E.Base : null;
    if (!state || !B || !B.stationedOfType) return 1;
    // 2026-12-14 v6：迅捷科研舱（×0.95）+ 2 级通用效果（÷1.2），两者相乘；只作用科技研究耗时
    const ME = E.ModuleEvolution || null;
    const meFactor = (ME && ME.researchSpeedFactor) ? ME.researchSpeedFactor(state) : 1;
    const w = B.stationedOfType(state, "invent");
    const base = !w ? (B.UNMANNED_PENALTY || 1.4)
      : 1 / (1 + (B.memberSkillLv ? B.memberSkillLv(w, "research", state) : 1) * RESEARCH_SPEED_PER_LV);
    const Mgr = (E && E.Mastery) || null;
    const mg = (Mgr && Mgr.researchSpeedMult) ? Mgr.researchSpeedMult(state) : 1;
    return base * meFactor / (1+(w?.mods?.research||0)+(w?.mods?.work||0)) / (1+(globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"research") || 0)) / (B.boost?.(state,"invent")||1) / (mg > 0 ? mg : 1);
  }

  function start(state, id, now) {
    const v = canStart(state, id);
    if (!v.ok) return v;
    const t = isFinite(now) ? now : gameNow(state);
    const base = savedProgressOf(state, id);
    const cyc = isCycleId(id);
    const full = cyc ? v.sec : secOf(v.node, v.targetLevel);
    state.res.credits -= v.cost;
    // 科研技能只作用于**本次剩余**时长；base 是比例，与技能无关，取消/续研都仍成立。
    const speed = researchSpeedMult(state);
    const needMs = Math.max(0, full * (1 - base) * 1000 * speed);
    // 科研工时银行抵扣（2026-11-30 广告系统，1 代 addResearchHours 语义）：
    //   先扣银行，剩余才走真实时间。银行够则 endsAt=t，下一次 advance 立即完成（照 1 代）。
    const bankMs = Math.max(0, (Number(state.tech.hourBank) || 0) * 1000);
    // 成就部分留给玩家手动投入，广告和事件工时仍沿用开研自动抵扣。
    const usedMs = Math.min(needMs, Math.max(0, bankMs - reservedHoursSec(state) * 1000));
    if (usedMs > 0) {
      state.tech.hourBank = Math.max(0, (bankMs - usedMs) / 1000);
      state._dirty = true;
    }
    state.tech.active = {
      id: id,
      targetLevel: v.targetLevel,
      base: base,
      startedAt: t,
      endsAt: t + (needMs - usedMs),
      speed: speed,
      hourCapSec: full / 2, appliedSec: 0,
    };
    return {
      ok: true, node: v.node, base: base, speedMult: speed, fullSec: full,
      endsAt: state.tech.active.endsAt, targetLevel: v.targetLevel, bankUsedMs: usedMs,
    };
  }

  // 军团精通确认/重置时：科研统筹速度变化只作用于剩余时间（保留已消耗工时/已完成比例）。
  function rebaseResearchSpeed(state, now) {
    const t0 = ensure(state);
    const a = t0 && t0.active;
    if (!a) return;
    const nowMs = isFinite(now) ? now : gameNow(state);
    const cur = researchSpeedMult(state);
    const old = (Number(a.speed) > 0) ? Number(a.speed) : cur;
    if (!(Math.abs(cur - old) > 1e-12)) { a.speed = cur; return; }
    if (a.endsAt > nowMs) {
      a.endsAt = nowMs + Math.max(0, a.endsAt - nowMs) * (cur / old);
    }
    a.speed = cur;
    state._dirty = true;
  }

  // 科研工时入库（2026-11-30 广告系统）：1 代 `ResearchSystem.addResearchHours` 等价物。
  // 只累加不消耗；无进行中研究时也可存着（下个 start 抵扣）。
  function addResearchHours(state, seconds) {
    ensure(state);
    const add = Number(seconds);
    if (!isFinite(add) || add <= 0) return { ok: false, reason: "INVALID_SECONDS" };
    state.tech.hourBank = Math.max(0, (Number(state.tech.hourBank) || 0) + add);
    state._dirty = true;
    return { ok: true, addedSeconds: add, bankSeconds: state.tech.hourBank };
  }

  // 共用余额，成就部分不自动花掉。每个成就只记一次，保留实际发放秒数。
  function reservedHoursSec(state) {
    return Math.max(0, Math.min(Number(state.tech.hourBank) || 0, Number(state.tech.reservedSec) || 0));
  }
  function grantAchievementHours(state, id, seconds) {
    const t = ensure(state);
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(id) || !Number.isFinite(seconds) || seconds <= 0) return false;
    const ledger = t.hourAwards || (t.hourAwards = {});
    if (id in ledger) return false;
    const reserved = reservedHoursSec(state);
    addResearchHours(state, seconds);
    t.reservedSec = reserved + seconds;
    ledger[id] = seconds;
    return true;
  }
  function hourAllowance(state, now) {
    const t = ensure(state), a = t.active;
    if (!a) return 0;
    const cap = a.hourCapSec ?? Math.max(0, (a.endsAt - a.startedAt) / 2000);
    return Math.max(0, Math.min(cap - (a.appliedSec || 0), (a.endsAt - now) / 1000, hourBankOf(state)));
  }
  function applyHours(state, now, seconds, id) {
    const used = Math.min(seconds, hourAllowance(state, now));
    const t = state.tech, a = t.active;
    if (!a || a.id !== id || !Number.isFinite(used) || used <= 0) return 0;
    const reserved = reservedHoursSec(state), fromAwards = Math.min(used, reserved);
    t.reservedSec = reserved - fromAwards;
    t.hourBank -= used;
    globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"K13");
    a.awardUsed = (a.awardUsed || 0) + fromAwards;
    a.appliedSec = (a.appliedSec || 0) + used;
    // 同步平移起止点，投入的时间立即体现在进度上。
    a.startedAt -= used * 1000;
    a.endsAt -= used * 1000;
    state._dirty = true;
    if (a.endsAt <= now) advance(state, now);
    return used;
  }

  // 取消研究：**不退星币**，但把已熬的进度折成比例存进 prog[id]，下次接着来。
  // 为什么进度封顶 0.999：刚好压到 1 会让「重新开始 → 立刻完成」，等于白嫖一次判定。
  // id 可选：传了就校验「当前研究的确实是它」，防止 UI 上的陈旧按钮误取消别的项目。
  function cancel(state, now, id) {
    const T = _Tech();
    ensure(state);
    const a = state.tech.active;
    if (!a) return { ok: false, err: "当前没有进行中的研究" };
    const node = isCycleId(a.id) ? cycleOf(state, cycleIdOf(a.id)) : (T ? T.byId(a.id) : null);
    if (id && a.id !== id) {
      return { ok: false, err: "正在研究的是「" + ((node && node.name) || a.id) + "」" };
    }
    const t = isFinite(now) ? now : gameNow(state);
    const refund = Math.max(0, Math.min(a.appliedSec || 0, a.hourCapSec ?? (a.endsAt - a.startedAt) / 2000));
    if (refund > 0) {
      if (t >= a.endsAt) return { ok:false, err:"研究已完成" };
      const reserved = reservedHoursSec(state);
      addResearchHours(state, refund);
      state.tech.reservedSec = reserved + Math.min(refund, a.awardUsed || 0);
      a.startedAt += refund * 1000;
      a.endsAt += refund * 1000;
    }
    const reached = progress(state, t);          // 仅保留实际研究进度
    if (reached > 0) state.tech.prog[a.id] = Math.min(0.999, reached);
    state.tech.active = null;
    return { ok: true, node: node, id: a.id, progress: savedProgressOf(state, a.id) };
  }

  // 完成「当前这一项」（不衔接队列）。返回 { …report, endedAt }；未到时间 / 无项返回 null。
  function _completeActive(state, now) {
    const T = _Tech();
    ensure(state);
    const a = state.tech.active;
    if (!a || !T) return null;
    const t = isFinite(now) ? now : gameNow(state);

    // —— 循环研究完成：写 state.tech.cycle，等级无上限 ——
    if (isCycleId(a.id)) {
      const cid = cycleIdOf(a.id);
      const def = cycleOf(state, cid);
      if (!def) { state.tech.active = null; return null; }
      if (t < a.endsAt) return null;
      const cur = cycleLevelOf(state, cid);
      const want = (isFinite(a.targetLevel) && a.targetLevel > cur) ? a.targetLevel : cur + 1;
      state.tech.cycle[cid] = want;
      if (state.tech.prog[a.id] !== undefined) delete state.tech.prog[a.id];
      state.tech.active = null;
      state.tech.researchSec = accumulatedResearchSec(state) + cycleDurationSec(cid, want);
      // 循环研究同样发研究经验（与普通节点同口径：真的完成才给、发给科研舱驻舱者）
      const E3 = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
      const B3 = E3 ? E3.Base : null, S3 = E3 ? E3.Settle : null;
      if (B3 && B3.stationedOfType && S3 && S3.grantBatchXp) {
        const w = B3.stationedOfType(state, "invent");
        const ME = (E3 && E3.ModuleEvolution) ? E3.ModuleEvolution : null;
        if (w) S3.grantBatchXp(state, w, "research", 60 * (ME && ME.xpMultOfMember ? ME.xpMultOfMember(state, w, "research") : 1));   // 与 60min 档同量级
      }
      // 新手任务·科技研究：循环科技也属于真实完成的研究等级。
      const Tm3 = E3 ? E3.Tutorial : null;
      if (Tm3) Tm3.record(state, "research", 1);
      return { cycle: true, def: def, level: want, bonus: { [def.bonusKey]: def.per }, endedAt: a.endsAt };
    }

    const node = T.byId(a.id);
    if (!node) { state.tech.active = null; return null; }
    if (t < a.endsAt) return null;
    // 多级节点：+1 级（旧档没有 targetLevel 字段时按「当前级 + 1」推）
    const cur = state.tech.levels[a.id] || 0;
    const want = (isFinite(a.targetLevel) && a.targetLevel > cur) ? a.targetLevel : cur + 1;
    // 与 researchHpMult 使用相同的容量加成项，在维修检测之前同步。
    const hpChange = ["tierHp","shield","armor","structure","tactical","coreDefenseCruiserBattleship","coreDefenseFlagship"]
      .some(k => node.bonus?.[k]) ? globalThis.window?.NSK?.Data?.Ships?.captureHpChange?.(state) : null;
    state.tech.levels[a.id] = want;
    hpChange?.apply();
    if (state.tech.prog[a.id] !== undefined) delete state.tech.prog[a.id];  // 升级后进度归零
    state.tech.active = null;
    // 累计科研时长（循环研究解锁门）：这一级真的走完了才计入，与 1 代 accumulatedResearchSeconds 同口径。
    state.tech.researchSec = accumulatedResearchSec(state) + secOf(node, want);
    // 科研经验（2026-11-01）：研究**真的完成**才给，与「真正使用才涨」同口径。
    // 发给科研舱驻舱者；无人驻舱则没人涨。
    // 2026-11-08 定稿：8 个节点已按 sec 分档显式配 xp（data/tech.js），全树 900 xp；
    // 原「节点漏配 xp 时按 sec×0.03 估」的回退分支已成永远走不到的死代码，删除避免误读。
    const rxp = node.xp;
    const E2 = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const B2 = E2 ? E2.Base : null, S2 = E2 ? E2.Settle : null;
    if (B2 && B2.stationedOfType && S2 && S2.grantBatchXp) {
      const w = B2.stationedOfType(state, "invent");
      const ME = (E2 && E2.ModuleEvolution) ? E2.ModuleEvolution : null;
      if (w) S2.grantBatchXp(state, w, "research", rxp * (ME && ME.xpMultOfMember ? ME.xpMultOfMember(state, w, "research") : 1));
    }
    // 新手任务·科技研究：只有科技等级真正写入后才算完成。
    const Tm2 = E2 ? E2.Tutorial : null;
    if (Tm2) Tm2.record(state, "research", 1);
    return { node: node, bonus: node.bonus || {}, level: want, endedAt: a.endsAt };
  }

  // 推进：反复完成「到点的项」并把队首顶上，直到没有到点项或队列走完。
  // 关键：用各次的 endedAt（不是 now）作下一次的虚拟起点 ⇒ 离线一次性补算时，
  // 队列里排队的 N 项能按真实完成时刻连续推进，而不是全挤在 now 这一个点。
  // guard = QUEUE_LIMIT+2，与离线时长无关（铁律：结算复杂度不看 dt）。
  // 返回第一个完成项给 settle 打日报（与旧行为一致），其余完成项挂在 chained 上。
  function advance(state, now) {
    const T = _Tech();
    ensure(state);
    if (!T || !state.tech.active) return null;
    const t = isFinite(now) ? now : gameNow(state);
    let first = null;
    const chained = [];
    for (let guard = 0; guard <= QUEUE_LIMIT + 1; guard++) {
      if (!state.tech.active) break;
      // 只完成「到点」的项；若起点被虚拟回拨，active.endsAt 可能仍 > t，停下等下一次真实 tick。
      if (state.tech.active.endsAt > t) break;
      const done = _completeActive(state, t);
      if (!done) break;
      if (!first) first = done; else chained.push(done);
      const nx = startNextFromQueue(state, done.endedAt);
      if (!nx.ok) break;   // 队列空 / 前置不满足 / 星币不足 ⇒ 停下，项留在队列里等玩家处理
    }
    if (first) first.chained = chained;
    return first;
  }

  // UI 用：当前研究项的**总体**进度 0~1（含取消前保留的那部分；无研究返回 0）
  function progress(state, now) {
    ensure(state);
    const a = state.tech.active;
    if (!a) return 0;
    const base = (isFinite(a.base) && a.base > 0) ? a.base : 0;
    const total = Math.max(1, a.endsAt - a.startedAt);
    const t = isFinite(now) ? now : gameNow(state);
    const p = Math.max(0, Math.min(1, (t - a.startedAt) / total));
    return Math.min(1, base + (1 - base) * p);
  }

  const STATUS_CN = { completed: "已完成", active: "研究中", available: "可研究", locked: "前置未满足" };

  // 单项科技的完整视图（科技树方块 + 详情弹窗共用，避免两处各算一套状态）
  //   状态只有 4 种（本作单线队列，没有 1 代的 queued）：
  //   completed 已到顶 / active 正在研究 / available 可研究 / locked 前置未满足
  function nodeView(state, id, now) {
    const T = _Tech();
    ensure(state);
    if (!T) return null;
    const node = T.byId(id);
    if (!node) return null;
    const t = isFinite(now) ? now : gameNow(state);
    const maxLevel = T.maxLevelOf ? T.maxLevelOf(node) : 1;
    const level = levelOf(state, id);
    const isSingle = maxLevel === 1;
    const a = state.tech.active;
    const isActive = !!(a && a.id === id);
    const topLevel = level >= maxLevel;
    const lineKey = T.lineOf ? T.lineOf(node) : (node.line || "");
    const lineGate = lineUnlockState(state, lineKey);
    const branchLocked = !lineGate.unlocked;
    const verdict = topLevel ? { ok: false, err: "已研究完成" } : canStart(state, id);

    let status;
    if (topLevel) status = "completed";
    else if (isActive) status = "active";
    else if (!branchLocked && T.prereqOk(node, k => levelOf(state, k))) status = "available";
    else status = "locked";

    const targetLevel = topLevel ? maxLevel : (isActive && isFinite(a.targetLevel) ? a.targetLevel : level + 1);

    // 等级 pip：已修 filled / 研究中 active / 未修 empty（与 1 代同一套语汇）
    const levelMarks = [];
    if (!isSingle) {
      for (let lv = 1; lv <= maxLevel; lv += 1) {
        if (lv <= level) levelMarks.push("filled");
        else if (isActive && lv === targetLevel) levelMarks.push("active");
        else levelMarks.push("empty");
      }
    }
    const effects = Array.isArray(node.effects) ? node.effects : [];
    const eff = effects.length ? String(effects[Math.min(Math.max(targetLevel, 1) - 1, effects.length - 1)]) : (node.desc || "");
    const saved = savedProgressOf(state, id);
    const fullSec = secOf(node, targetLevel);

    return {
      node: node,
      id: id,
      level: level,
      maxLevel: maxLevel,
      isSingle: isSingle,
      status: status,
      statusLabel: branchLocked ? "未解锁" : (STATUS_CN[status] || status),
      targetLevel: targetLevel,
      levelMarks: levelMarks,
      shortEffect: eff,
      cost: (node.cost && node.cost.credits) || 0,
      sec: fullSec,
      // 取消研究留下来的进度（0~1）；active 时也保留这个值，便于文案区分「本次」与「已有」
      savedProgress: saved,
      // 这次开始研究实际要熬多久：已保留的部分不再重复付时间
      needSec: fullSec * (1 - saved),
      remainSec: isActive ? Math.max(0, Math.ceil((a.endsAt - t) / 1000)) : 0,
      progress: isActive ? progress(state, t) : saved,
      canStart: verdict.ok,
      reason: branchLocked ? lineGate.reason : (verdict.ok ? "" : verdict.err),
    };
  }

  // UI 用：整棵树（按数据顺序，坐标由 UI 算）
  function list(state, now) {
    const T = _Tech();
    if (!T) return [];
    const t = isFinite(now) ? now : gameNow(state);
    return T.all().map(node => nodeView(state, node.id, t)).filter(Boolean);
  }

  // 循环研究的单项视图（∞ 无等级上限，故没有 completed 状态）
  //   status: active 研究中 / available 可研究 / locked 未解锁（累计科研时长不足）
  //   与 nodeView 同一套字段名，UI 可复用同一张卡片的取数逻辑。
  function cycleView(state, cid, now) {
    const T = _Tech();
    if (!T) return null;
    const def = cycleOf(state, cid);
    if (!def) return null;
    ensure(state);
    const t = isFinite(now) ? now : gameNow(state);
    const id = CYCLE_PREFIX + cid;
    const level = cycleLevelOf(state, cid);
    const a = state.tech.active;
    const isActive = !!(a && a.id === id);
    const unlocked = cycleUnlocked(state);
    const targetLevel = isActive && isFinite(a.targetLevel) ? a.targetLevel : level + 1;
    const verdict = cycleCanStart(state, id);
    const status = isActive ? "active" : (unlocked ? "available" : "locked");
    const saved = savedProgressOf(state, id);
    const fullSec = cycleDurationSec(cid, targetLevel);
    return {
      id: id, cycleId: cid, def: def, isCycle: true,
      name: def.name, icon: def.icon || "∞", effect: def.effect,
      bonusKey: def.bonusKey, per: def.per,
      level: level, targetLevel: targetLevel, maxLevel: Infinity,
      status: status,
      statusLabel: status === "active" ? "研究中" : (status === "available" ? "可研究" : "未解锁"),
      cost: cycleCostOf(cid, targetLevel),
      sec: fullSec,
      savedProgress: saved,
      needSec: fullSec * (1 - saved),
      remainSec: isActive ? Math.max(0, Math.ceil((a.endsAt - t) / 1000)) : 0,
      progress: isActive ? progress(state, t) : saved,
      canStart: verdict.ok,
      reason: verdict.ok ? "" : verdict.err,
      unlocked: unlocked,
    };
  }
  function cycleList(state, now) {
    const T = _Tech();
    if (!T || !Array.isArray(T.CYCLE)) return [];
    const t = isFinite(now) ? now : gameNow(state);
    return T.CYCLE.map(c => cycleView(state, c.id, t)).filter(Boolean);
  }
  // 循环研究总览（UI 头部一行字：解锁门 / 累计科研时长）
  function cycleGate(state) {
    const T = _Tech();
    const gate = (T && T.CYCLE_UNLOCK_SEC) || 0;
    const got = accumulatedResearchSec(state);
    return { gateSec: gate, gotSec: got, unlocked: got >= gate, leftSec: Math.max(0, gate - got) };
  }

  // 清空（设置页「删除存档」/ 探针用）
  function reset(state) {
    state.tech = { levels: {}, prog: {}, cycle: {}, active: null, queue: [], schemaVersion: 7, hourBank: 0, researchSec: 0, titanResearchUnlocked: false };
    return state.tech;
  }

  function hourBankOf(state) {
    ensure(state);
    return Math.max(0, Number(state.tech.hourBank) || 0);
  }

  return {
    ensure, levelOf, isDone, squadCapacity, canStart, start, cancel, advance,
    titanResearchUnlocked, recordTitanAssembly, TITAN_RESEARCH_LOCK_TEXT, lineUnlockState,
    progress, savedProgressOf, nodeView, list, reset, STATUS_CN, researchSpeedMult, rebaseResearchSpeed, secOf,
    RESEARCH_SPEED_PER_LV,
    addResearchHours, hourBankOf, grantAchievementHours, reservedHoursSec, hourAllowance, applyHours,
    // 研究队列（2026-12-05）
    QUEUE_LIMIT, enqueue, enqueueCascade, dequeue, moveQueue, moveQueueToTop, moveQueueToBottom,
    queueView, startNextFromQueue, startQueued, formatStepKey, parseStepKey, levelOfProjected,
    bonusSum, bonusOfNode, miningAbundanceBonus, hitBonus, bountyMult, ammoSaveChance, repairFuelMult,
    manufacturingMaterialDiscount, queueOrderBonus, boosterDoubleChance, manufacturingDoubleChance,
    tacticalDropMult, combatCargoBonus, combatSalvagePartsMult, smeltYieldMult, manuSpeedFactor, hopReduce, fuelMult,
    titanSlotBonus, titanFuelMult, titanRepairMult, titanForgeTimeFactor,
    titanMaterialCostMult, titanCapFuelMult,
    allMiningMult, allMfgMult, boosterMfgMult, shipCompMfgMult, shipAsmMfgMult,
    allWeaponMult, combatExpMult, tierHpMult, repairMult,
    reclaimBonus, buildSpeedFactor, planProdMult, planBuildCostMult, industrialShipEfficiencyMult, industrialShipAuraBonus, autoRenewUnlocked, planetAbundanceUnlocked, questSlots,
    researchWeaponMult, researchHpMult,
    // 循环研究
    CYCLE_PREFIX, isCycleId, cycleIdOf, cycleView, cycleList, cycleLevelOf, cycleUnlocked,
    cycleGate, cycleDurationSec, cycleCostOf, accumulatedResearchSec,
    // 外交线
    dipRepMult, dipCreditMult, shopPriceMult, questCdMult,
  };
});
