// ================================================================
// 深空星疆 —— Engine.Npc：成员人生志向 / 觉醒潜能 / 里程碑
// 2026-12-15 重做（用户定稿 47 目标 + 18 潜能 + 固定台词）：
//   · 每人 3 项志向：个人心愿 / 职业理想 / 人生夙愿，并行推进、永久、不可刷。
//   · 志向只存固定 id（+ 赠礼指定物品），进度读成员级统计 m.goalStats 或真实技能等级。
//   · 3/3 完成 → 永久解锁 1 条职业潜能（生成时按成员 ID 独立随机序列等权固定），不占词条槽。
//   · 潜能效果与普通词条同类合并（Traits.applyProfile），并按岗位作用域生效。
//   · 纯函数 + O(1) 聚合，不新增定时器 / 逐帧扫描；在线离线同规则。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Npc = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Npc = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);

  // 三档经验倍率（达成 1/2/3 项）：×1.1 / ×1.2 / ×1.3（只乘一次，非连乘）
  const COUNT_REWARDS = [1.1, 1.2, 1.3];

  // ---- 确定性 rng（按 member id 稳定派生）----
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || "seed");
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function _St() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.State : null; }
  function _Stl() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null; }
  function _Data() { return (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : Data; }

  // ---- 技能 / 职业常量（与 State 同一口径）----
  const ALL_SKILLS = ["mining", "gas", "archaeology", "combatLaser", "combatTurret", "missile", "droneControl", "defense", "refine", "manufacture", "research", "capacitor", "piloting"];
  const COMBAT_SKILLS = ["combatLaser", "combatTurret", "missile", "droneControl", "defense", "piloting", "capacitor"];
  const CAREER_KEYS = ["mine", "industry", "science", "combat", "command", "support"];
  const CAREER_NAMES = { mine: "采集专家", industry: "工业工程师", science: "遗迹研究员", combat: "舰队战斗员", command: "舰队参谋", support: "后勤教官" };
  const CAREER_SKILLS = {
    mine: ["mining", "gas"], industry: ["refine", "manufacture"], science: ["archaeology", "research"],
    combat: COMBAT_SKILLS.slice(), command: COMBAT_SKILLS.slice(), support: ["piloting", "manufacture"],
  };
  const PRODUCTION_STATIONS = ["smelt", "manufacture", "equip", "booster"];

  // 技能真实成长等级（排除 Chips 临时加成；技能无成长上限）
  function levelOf(xp) {
    const x = Number(xp) || 0;
    if (x <= 0) return 1;
    return 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }
  function skillLv(m, key) { return levelOf(m && m.skills ? m.skills[key] : 0); }
  function countSkillsAt(m, n) { let c = 0; for (const k of ALL_SKILLS) if (skillLv(m, k) >= n) c++; return c; }
  function maxSkillLv(m) { let mx = 1; for (const k of ALL_SKILLS) { const l = skillLv(m, k); if (l > mx) mx = l; } return mx; }
  function combatAvg(m) { let s = 0; for (const k of COMBAT_SKILLS) s += skillLv(m, k); return s / COMBAT_SKILLS.length; }
  function careerSkillsOf(m) { const role = m && m.profile && m.profile.role; return CAREER_SKILLS[role] || ALL_SKILLS; }
  function careerMaxLv(m) { let mx = 1; for (const k of careerSkillsOf(m)) { const l = skillLv(m, k); if (l > mx) mx = l; } return mx; }

  // ============================================================
  // 成员级统计（唯一记账出口；旧档缺字段补 0）
  // ============================================================
  const NUM_STATS = ["workSec", "industrySec", "trainSec", "logisticsSec", "archSuccess", "archBand3", "cosmicFinds", "kills", "dsClearsBand2", "dsClearsBand4", "cmdKills", "cmdQuests", "cmdCombatSec", "repairs", "shipsBuilt", "wageStreak"];
  function ensureStats(m) {
    if (!m) return null;
    let s = m.goalStats;
    if (!s || typeof s !== "object") s = m.goalStats = {};
    if (!Array.isArray(s.visits)) s.visits = [];
    if (!Array.isArray(s.regions)) s.regions = [];
    for (const k of NUM_STATS) if (typeof s[k] !== "number" || !isFinite(s[k]) || s[k] < 0) s[k] = 0;
    for (const k of ["workByStratum", "mineByStratum"]) {
      if (!s[k] || typeof s[k] !== "object") s[k] = { 1: 0, 2: 0, 3: 0, 4: 0 };
      for (const b of [1, 2, 3, 4]) if (typeof s[k][b] !== "number" || !isFinite(s[k][b])) s[k][b] = 0;
    }
    if (typeof s.destroyerSortie !== "boolean") s.destroyerSortie = false;
    if (typeof s.battleshipCombat !== "boolean") s.battleshipCombat = false;
    if (typeof s.supercapitalCombat !== "boolean") s.supercapitalCombat = false;
    return s;
  }

  // 星域安等档（低安=3 / 00=4；与节点 band 分开判定，覆盖 Band 3/4 边界）
  function nodeStratum(state, node) {
    if (!node || !state || !state.starMap) return 0;
    const reg = (state.starMap.regions || []).find(r => r && r.id === node.region) || null;
    if (reg) {
      const D = _Data();
      const T = D && D.StarMap && D.StarMap.SECLEVEL_TABLE;
      const b = (T && T[reg.secLevel]) ? T[reg.secLevel].band : 0;
      if (b) return b;
    }
    return Number(node.band) || 0;
  }
  function shipClassOf(shipId) {
    const D = _Data();
    const S = D && D.Ships;
    return (S && S.shipClassOf) ? S.shipClassOf(shipId) : 1;
  }
  function anyFleetCombat(state) {
    for (const m of (state && state.members) || []) {
      if (m && !m.destroyed && m.assignment && m.assignment.type === "combat") return true;
    }
    return false;
  }

  // 实际到达/工作才记到访（派遣下单不算抵达）
  function recordVisit(state, m, nodeId) {
    if (!m || !nodeId) return;
    const s = ensureStats(m);
    let node = null;
    try { const D = _Data(); node = (D && D.StarMap && state && state.starMap) ? D.StarMap.nodeById(state.starMap, nodeId) : null; } catch (e) { node = null; }
    if (s.visits.indexOf(nodeId) < 0) s.visits.push(nodeId);
    const rid = node && node.region;
    if (rid && s.regions.indexOf(rid) < 0) s.regions.push(rid);
  }

  // 有效工作判定（2026-12-15 修复）：按真实岗位与当前作业状态判定，不是「有 assignment 就算」。
  //   · 工业、科研和维修由 stationWorkLog 记录实际区间。
  //   · 演训：驻训舱必须指定了真实可训练技能；演训派遣始终落到有效技能（含兜底战斗激光）。
  //   · 考古：必须真是残骸场且燃料/探针允许推进；缺燃料或缺探针停摆不计。
  //   · 指挥塔：仅全团存在作战岗时计。
  //   · 采矿：节点存在且目标矿丰度 > 0（实际会产出）才计。
  function _Eng() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null; }
  // 有明确完工时刻的驻舱任务由结算器收集时间段，合并同一人的并发工作。
  function stationWorkLog(state, from, until) {
    const intervals = new Map();
    function add(member, start, end) {
      if (!member || member.destroyed || member.assignment?.type !== "station") return;
      start = Math.max(start, from);
      end = Math.min(end, until);
      if (!(end > start)) return;
      if (!intervals.has(member)) intervals.set(member, []);
      intervals.get(member).push([start,end]);
    }
    function commit() {
      const node = _Data().StarMap.nodeById(state.starMap,state.base.nodeId);
      const stratum = nodeStratum(state,node);
      for (const [member,ranges] of intervals) {
        let cursor = from, ms = 0;
        for (const [start,end] of ranges.sort((a,b)=>a[0]-b[0])) {
          ms += Math.max(0,end-Math.max(cursor,start));
          cursor = Math.max(cursor,end);
        }
        const stats = ensureStats(member), seconds = ms / 1000;
        stats.workSec += seconds;
        if (stratum >= 1 && stratum <= 4) stats.workByStratum[stratum] += seconds;
        if (PRODUCTION_STATIONS.includes(member.assignment?.slotType)) stats.industrySec += seconds;
      }
      intervals.clear();
    }
    return {add,commit};
  }
  function workProfile(state, m, node, now) {
    const out = { worked: false, kind: null, stratum: 0 };
    if (!state || !m || m.destroyed || !m.assignment) return out;
    const a = m.assignment;
    out.stratum = nodeStratum(state, node);
    const E = _Eng(); const D = E && E.Dispatch;
    const type = a.type;
    if (type === "mine") {
      if (!node) return out;
      let body = null;
      try { body = (D && D.bodyById) ? D.bodyById(state.starMap, a.nodeId, a.bodyId) : null; } catch (e) { body = null; }
      const ab = (body && body.abundance) ? body.abundance : (node.abundance || null);
      if (!ab) return out;
      const keys = Object.keys(ab).filter(k => Number(ab[k]) > 0);
      if (!keys.length) return out;
      keys.sort((x, y) => Number(ab[y]) - Number(ab[x]));
      const ore = (a.oreId && Number(ab[a.oreId]) > 0) ? a.oreId : keys[0];
      if (!ore) return out;
      out.worked = true; out.kind = "mine"; return out;
    }
    if (type === "explore") {
      if (!node) return out;
      let body = null;
      try { body = (D && D.bodyById) ? D.bodyById(state.starMap, a.nodeId, a.bodyId) : null; } catch (e) { body = null; }
      if (!body || body.kind !== "derelict") return out;
      const S = E && E.Settle;
      const fuel = (state.base && typeof state.base.fuel === "number") ? state.base.fuel : 0;
      let fuelCost = 0;
      try { fuelCost = (S && S.archaeologyFuelCost) ? S.archaeologyFuelCost(state, m) : 0; } catch (e) { fuelCost = 0; }
      if (fuelCost > 0 && fuel < fuelCost) return out;
      const ArchM = E && E.Archaeology;
      if (ArchM && ArchM.probeCostState && ArchM.selectedProbeOf) {
        try {
          const pc = ArchM.probeCostState(state);
          if (pc && pc.charged >= 0.5 && !ArchM.selectedProbeOf(state)) return out;
        } catch (e) { /* 探针判定异常时按可推进处理 */ }
      }
      out.worked = true; out.kind = "explore"; return out;
    }
    if (type === "train") { out.worked = true; out.kind = "train"; return out; }
    if (type === "logistics") { out.worked = true; out.kind = "logistics"; return out; }
    if (type === "combat") { if (!node) return out; out.worked = true; out.kind = "combat"; return out; }
    if (type === "station") {
      const st = a.slotType;
      if (st === "dock") {
        const duty = a.duty || "maintain";
        if (duty === "logistics") { out.worked = true; out.kind = "logistics"; return out; }
        return out;
      }
      if (st === "habitat") {
        const sk = a.trainSkill;
        if (sk && sk !== "train" && m.skills && m.skills[sk] !== undefined) { out.worked = true; out.kind = "train"; }
        return out;
      }
      if (st === "command") {
        if (anyFleetCombat(state)) { out.worked = true; out.kind = "command"; }
        return out;
      }
      return out;
    }
    return out;
  }

  // 每 tick 有效工作观察（O(1)，与离线时长无关；不重复计同一时段）
  function observeTick(state, m, dt, nodeArg, now) {
    if (!m || m.destroyed || !m.assignment || !(dt > 0)) return;
    const s = ensureStats(m);
    const a = m.assignment;
    let node = nodeArg;
    // 驻舱岗位跟随舰基当前星系（舰基跃迁后旧 assignment.nodeId 可能滞后）
    const nodeId = (a.type === "station" && state && state.base && state.base.nodeId) ? state.base.nodeId : a.nodeId;
    if (!node) {
      const D = _Data();
      try { node = (D && D.StarMap && state && state.starMap) ? D.StarMap.nodeById(state.starMap, nodeId) : null; } catch (e) { node = null; }
    }
    if (node) recordVisit(state, m, nodeId);
    const wp = workProfile(state, m, node, now);
    if (!wp.worked) return;
    const stratum = wp.stratum;
    s.workSec += dt;
    if (stratum >= 1 && stratum <= 4) s.workByStratum[stratum] += dt;
    if (wp.kind === "mine") {
      // 采集（矿/气）按星域安等档累计（低安=3 / 00=4）
      if (stratum >= 1 && stratum <= 4) s.mineByStratum[stratum] += dt;
    } else if (wp.kind === "train") s.trainSec += dt;
    else if (wp.kind === "logistics") s.logisticsSec += dt;
    else if (wp.kind === "command") s.cmdCombatSec += dt;
    // 初次远航：实际驾驶驱逐舰(class≥2)及以上出航（驻舱不算）
    if (!s.destroyerSortie && shipClassOf(m.shipId) >= 2 && ["mine", "explore", "combat", "train", "logistics"].indexOf(a.type) >= 0) {
      s.destroyerSortie = true;
    }
  }

  // 战斗结果归属（参与者与指挥官分开；实际结算处调用）
  function recordCombatResult(state, ledger, band, nodeId, memberById) {
    if (!state || !ledger) return;
    const s = ledger.kills || {};
    const killsTotal = (Number(s.normal) || 0) + (Number(s.elite) || 0) + (Number(s.boss) || 0);
    const dsClears = Math.max(0, Number(ledger.dsClears) || 0);
    const fightSec = Number(ledger.fightSec) || 0;
    const ids = [];
    if (Array.isArray(ledger.combatants)) {
      for (const c of ledger.combatants) if (c && c.id != null && ids.indexOf(String(c.id)) < 0) ids.push(String(c.id));
    } else {
      for (const m of state.members || []) {
        if (m && !m.destroyed && m.assignment && m.assignment.type === "combat" && (!nodeId || m.assignment.nodeId === nodeId)) ids.push(String(m.id));
      }
    }
    const byId = memberById || {};
    for (const mm of state.members || []) byId[mm.id] = mm;
    for (const id of ids) {
      const m = byId[id];
      if (!m || m.destroyed) continue;
      const st = ensureStats(m);
      if (killsTotal > 0) st.kills += killsTotal;
      if (fightSec > 0 && killsTotal >= 0) {
        const cls = shipClassOf(m.shipId);
        if (cls >= 4) st.battleshipCombat = true;
        if (cls >= 6) st.supercapitalCombat = true;
        if (cls >= 2) st.destroyerSortie = true;
      }
      if (dsClears > 0 && (Number(band) || 0) >= 2) {
        st.dsClearsBand2 += dsClears;
        if ((Number(band) || 0) >= 4) st.dsClearsBand4 += dsClears;
      }
    }
    // 指挥官：驻守指挥塔期间舰队击毁海盗单独归属（不混入参战者）
    if (killsTotal > 0) {
      const Traits = (_St() || {}).Traits;
      const cmd = Traits && Traits.commander ? Traits.commander(state) : null;
      if (cmd && !cmd.destroyed) {
        const cs = ensureStats(cmd);
        cs.cmdKills += killsTotal;
      }
    }
  }

  function recordArchResult(state, m, band, cosmicImplantId) {
    if (!m) return;
    const s = ensureStats(m);
    s.archSuccess += 1;
    if ((Number(band) || 0) >= 3) s.archBand3 += 1;
    if (cosmicImplantId) {
      const D = _Data();
      const cosmic = D && D.Implants && D.Implants.ARCH_COSMIC;
      if (cosmic && cosmic[cosmicImplantId]) s.cosmicFinds += 1;
    }
  }
  function recordShipBuilt(state, m) { if (m) ensureStats(m).shipsBuilt += 1; }
  function recordRepair(state, m) { if (m) ensureStats(m).repairs += 1; }
  function recordQuest(state, m) { if (m) ensureStats(m).cmdQuests += 1; }
  // 工资结算：每周期对全团记一次连续按时（paid 或免薪）次数，欠薪清零
  function recordWageTick(state) {
    const list = (state && state.members) || [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i]; if (!m || m.destroyed) continue;
      const s = ensureStats(m);
      const Wg = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Wage : null;
      const free = (Wg && Wg.isFreeAt) ? Wg.isFreeAt(i, state) : i < 3;
      // 免薪成员（未被旧欠款拖累）或已支付均计连续按时；欠薪清零
      if ((free && m.salaryState !== "overdue") || m.salaryState === "paid") s.wageStreak += 1;
      else s.wageStreak = 0;
    }
  }

  // ============================================================
  // 目标定义（47 = 心愿 10 + 职业理想 24 + 夙愿 13）
  // ============================================================
  const HOUR = 3600;
  const fmt1 = v => (Math.round((Number(v) || 0) * 10) / 10).toFixed(1);
  const hrsText = (sec, need) => "有效工作 " + fmt1((sec || 0) / HOUR) + "/" + need + " 小时";
  const skillTxt = (name, cur, target) => name + " Lv." + cur + "/" + target;
  const countTxt = (label, cur, target, unit) => label + " " + Math.floor(cur || 0) + "/" + target + (unit || "");

  function artifactWhitelist() {
    const D = _Data();
    const AC = D && D.ArchaeologyContent;
    let list = [];
    if (AC && AC.artifactsOfTier) {
      list = AC.artifactsOfTier("I").filter(a => a && a.category === "common_isk").map(a => a.id);
    }
    return list.length ? list : ["art_i_common_a", "art_i_common_b", "art_i_common_c"];
  }
  function artifactName(id) {
    const D = _Data();
    const AC = D && D.ArchaeologyContent;
    const a = AC && AC.artifactById ? AC.artifactById(id) : null;
    return a ? a.name : "未知文物";
  }

  // ---- 个人心愿（10）----
  const WISH_DEFS = [
    { id: "wish_first_gold", cat: "wish", name: "第一桶金", desc: "赠予本人 20,000 星币", target: 20000, behavior: "gift_credits", gift: "credits", amount: 20000, traits: ["miser"], skills: [],
      progress: (m, g) => (g.done ? 20000 : 0), text: (m, cur, target) => "赠予星币 " + Math.floor(cur || 0).toLocaleString("en-US") + "/" + target.toLocaleString("en-US") },
    { id: "wish_steady_life", cat: "wish", name: "安稳生活", desc: "连续 7 次日薪结算已支付或免薪，欠薪中断", target: 7, behavior: "wage_streak", traits: [], skills: [],
      progress: m => Math.min(7, ensureStats(m).wageStreak), text: (m, cur, target) => "连续按时结算 " + cur + "/" + target + " 次" },
    { id: "wish_wander", cat: "wish", name: "漫游星海", desc: "本人到访 5 个不同星系", target: 5, behavior: "visit_distinct", traits: [], skills: ["piloting"],
      progress: m => ensureStats(m).visits.length, text: (m, cur, target) => "到访不同星系 " + cur + "/" + target },
    { id: "wish_thirst", cat: "wish", name: "求知若渴", desc: "任意 3 技能达到 10 级", target: 3, behavior: "skills_lv10", traits: ["fast_learner"], skills: ["research"],
      progress: m => countSkillsAt(m, 10), text: (m, cur, target) => "达到 10 级的技能 " + cur + "/" + target + " 项" },
    { id: "wish_first_voyage", cat: "wish", name: "初次远航", desc: "本人实际驾驶驱逐舰或以上出航", target: 1, behavior: "sortie_destroyer", traits: [], skills: ["piloting"],
      progress: m => (ensureStats(m).destroyerSortie ? 1 : 0), text: (m, cur, target) => "驾驶驱逐舰及以上出航 " + cur + "/" + target + " 次" },
    { id: "wish_explore", cat: "wish", name: "探索未知", desc: "本人成功考古 10 次", target: 10, behavior: "arch_success", traits: [], skills: ["archaeology"],
      progress: m => ensureStats(m).archSuccess, text: (m, cur, target) => "成功考古 " + Math.floor(cur) + "/" + target + " 次" },
    { id: "wish_work", cat: "wish", name: "勤劳致富", desc: "本人有效工作 4 小时", target: 4 * HOUR, behavior: "work_hours", traits: ["diligent"], skills: ["mining", "gas", "refine", "manufacture"],
      progress: m => ensureStats(m).workSec, text: (m, cur, target) => hrsText(cur, 4) },
    { id: "wish_regions", cat: "wish", name: "星海见闻", desc: "本人到访 3 个不同星域", target: 3, behavior: "visit_regions", traits: [], skills: ["piloting"],
      progress: m => ensureStats(m).regions.length, text: (m, cur, target) => "到访不同星域 " + cur + "/" + target + " 个" },
    { id: "wish_collect", cat: "wish", name: "收藏爱好", desc: "赠予 1 件指定普通考古产物（高安可再获取）", target: 1, behavior: "gift_artifact", gift: "artifact", traits: [], skills: ["archaeology"],
      itemPicker: rng => { const wl = artifactWhitelist(); return wl[Math.floor(rng() * wl.length)]; },
      progress: (m, g) => (g.done ? 1 : 0), text: (m, cur, target, g) => "赠予「" + artifactName(g.item) + "」 " + cur + "/" + target + " 件" },
    { id: "wish_small", cat: "wish", name: "小有成就", desc: "任意技能达到 20 级", target: 20, behavior: "skill_max20", traits: [], skills: ["research"],
      progress: m => maxSkillLv(m), text: (m, cur, target) => "最高技能 Lv." + cur + "/" + target },
  ];

  // ---- 职业理想（6 职业 × 4 = 24）----
  const IDEAL_DEFS = [
    // 采集专家
    { id: "ideal_miner40", cat: "ideal", career: "mine", name: "资深矿工", desc: "采矿 40 级", target: 40, behavior: "skill_mining", progress: m => skillLv(m, "mining"), text: (m, c, t) => skillTxt("采矿", c, t) },
    { id: "ideal_gas40", cat: "ideal", career: "mine", name: "气云猎手", desc: "采气 40 级", target: 40, behavior: "skill_gas", progress: m => skillLv(m, "gas"), text: (m, c, t) => skillTxt("采气", c, t) },
    { id: "ideal_gather30", cat: "ideal", career: "mine", name: "采集能手", desc: "采矿与采气均 30 级", target: 30, behavior: "skills_mining_gas30", progress: m => Math.min(skillLv(m, "mining"), skillLv(m, "gas")), text: m => "采矿 Lv." + skillLv(m, "mining") + " / 采气 Lv." + skillLv(m, "gas") + "（均需 30）" },
    { id: "ideal_lowsec_mine", cat: "ideal", career: "mine", name: "深空矿工", desc: "低安星系采集 12 小时", target: 12 * HOUR, behavior: "mine_lowsec_hours", progress: m => ensureStats(m).mineByStratum[3], text: (m, c, t) => "低安采集 " + fmt1(c / HOUR) + "/12 小时" },
    // 工业工程师
    { id: "ideal_manufacture40", cat: "ideal", career: "industry", name: "工业骨干", desc: "制造 40 级", target: 40, behavior: "skill_manufacture", progress: m => skillLv(m, "manufacture"), text: (m, c, t) => skillTxt("制造", c, t) },
    { id: "ideal_refine40", cat: "ideal", career: "industry", name: "精炼专家", desc: "精炼 40 级", target: 40, behavior: "skill_refine", progress: m => skillLv(m, "refine"), text: (m, c, t) => skillTxt("精炼", c, t) },
    { id: "ideal_shipbuild10", cat: "ideal", career: "industry", name: "造船工程师", desc: "参与造舰 10 艘", target: 10, behavior: "ships_built", progress: m => ensureStats(m).shipsBuilt, text: (m, c, t) => countTxt("参与造舰", c, t, " 艘") },
    { id: "ideal_industry24h", cat: "ideal", career: "industry", name: "工业流水线", desc: "工业驻舱生产 24 小时", target: 24 * HOUR, behavior: "industry_hours", progress: m => ensureStats(m).industrySec, text: (m, c, t) => "工业驻舱生产 " + fmt1(c / HOUR) + "/24 小时" },
    // 遗迹研究员
    { id: "ideal_arch40", cat: "ideal", career: "science", name: "遗迹专家", desc: "考古 40 级", target: 40, behavior: "skill_archaeology", progress: m => skillLv(m, "archaeology"), text: (m, c, t) => skillTxt("考古", c, t) },
    { id: "ideal_research40", cat: "ideal", career: "science", name: "学术研究", desc: "科研 40 级", target: 40, behavior: "skill_research", progress: m => skillLv(m, "research"), text: (m, c, t) => skillTxt("科研", c, t) },
    { id: "ideal_arch100", cat: "ideal", career: "science", name: "文明探寻者", desc: "成功考古 100 次", target: 100, behavior: "arch_success", progress: m => ensureStats(m).archSuccess, text: (m, c, t) => countTxt("成功考古", c, t, " 次") },
    { id: "ideal_arch_band3_50", cat: "ideal", career: "science", name: "深空学者", desc: "Band 3 及以上成功考古 50 次", target: 50, behavior: "arch_band3_success", progress: m => ensureStats(m).archBand3, text: (m, c, t) => "Band≥3 成功考古 " + Math.floor(c) + "/" + t + " 次" },
    // 舰队战斗员
    { id: "ideal_combat_two40", cat: "ideal", career: "combat", name: "王牌飞行员", desc: "两项战斗技能 40 级", target: 2, behavior: "combat_two40", progress: m => COMBAT_SKILLS.filter(k => skillLv(m, k) >= 40).length, text: (m, c, t) => "战斗技能 ≥40 级 " + c + "/" + t + " 项" },
    { id: "ideal_kills500", cat: "ideal", career: "combat", name: "海盗克星", desc: "参与击毁海盗舰船 500 艘", target: 500, behavior: "kills_total", progress: m => ensureStats(m).kills, text: (m, c, t) => countTxt("参与击毁海盗", c, t, " 艘") },
    { id: "ideal_ds5", cat: "ideal", career: "combat", name: "死亡空间探索者", desc: "参与通关 Band 2 及以上死亡空间 5 次", target: 5, behavior: "ds_clear_band2", progress: m => ensureStats(m).dsClearsBand2, text: (m, c, t) => "通关 Band≥2 死亡空间 " + c + "/" + t + " 次" },
    { id: "ideal_battleship", cat: "ideal", career: "combat", name: "战列舰长", desc: "驾驶战列舰及以上参战", target: 1, behavior: "battleship_combat", progress: m => (ensureStats(m).battleshipCombat ? 1 : 0), text: (m, c, t) => "驾驶战列舰及以上参战 " + c + "/" + t + " 次" },
    // 舰队参谋
    { id: "ideal_cmd_avg30", cat: "ideal", career: "command", name: "战术指挥官", desc: "七项战斗技能均值 30", target: 30, behavior: "combat_avg_level", progress: m => combatAvg(m), text: (m, c, t) => "七项战斗技能均值 " + fmt1(c) + "/" + t },
    { id: "ideal_cmd_kills1000", cat: "ideal", career: "command", name: "舰队统帅", desc: "指挥期间舰队击毁海盗 1,000 艘", target: 1000, behavior: "cmd_kills", progress: m => ensureStats(m).cmdKills, text: (m, c, t) => "指挥期间击毁海盗 " + Math.floor(c || 0) + "/" + t.toLocaleString("en-US") + " 艘" },
    { id: "ideal_cmd_quests30", cat: "ideal", career: "command", name: "外交使节", desc: "指挥期间完成势力委托 30 次", target: 30, behavior: "cmd_quests", progress: m => ensureStats(m).cmdQuests, text: (m, c, t) => countTxt("指挥期间完成势力委托", c, t, " 次") },
    { id: "ideal_cmd_combat12h", cat: "ideal", career: "command", name: "运筹帷幄", desc: "指挥舰队作战 12 小时", target: 12 * HOUR, behavior: "cmd_combat_hours", progress: m => ensureStats(m).cmdCombatSec, text: (m, c, t) => "指挥舰队作战 " + fmt1(c / HOUR) + "/12 小时" },
    // 后勤教官
    { id: "ideal_logistics24h", cat: "ideal", career: "support", name: "后勤骨干", desc: "物流岗工作 24 小时", target: 24 * HOUR, behavior: "logistics_hours", progress: m => ensureStats(m).logisticsSec, text: (m, c, t) => "物流岗工作 " + fmt1(c / HOUR) + "/24 小时" },
    { id: "ideal_repair100", cat: "ideal", career: "support", name: "维修专家", desc: "完成 100 次舰船维修", target: 100, behavior: "repairs_done", progress: m => ensureStats(m).repairs, text: (m, c, t) => countTxt("完成舰船维修", c, t, " 次") },
    { id: "ideal_train24h", cat: "ideal", career: "support", name: "刻苦训练", desc: "演训 24 小时", target: 24 * HOUR, behavior: "train_hours", progress: m => ensureStats(m).trainSec, text: (m, c, t) => "演训 " + fmt1(c / HOUR) + "/24 小时" },
    { id: "ideal_four_skills30", cat: "ideal", career: "support", name: "多面手", desc: "任意 4 项技能 30 级", target: 4, behavior: "skills_four30", progress: m => countSkillsAt(m, 30), text: (m, c, t) => "达到 30 级的技能 " + c + "/" + t + " 项" },
  ];

  // ---- 人生夙愿（13）----
  const ASP_DEFS = [
    { id: "asp_grandmaster", cat: "aspiration", pool: "generic", name: "一代宗师", desc: "本职业相关技能任一 80 级", target: 80, behavior: "career_skill80", progress: m => careerMaxLv(m), text: (m, c, t) => "本职业相关技能最高 Lv." + c + "/" + t },
    { id: "asp_polymath", cat: "aspiration", pool: "generic", name: "博学多才", desc: "6 项技能 50 级", target: 6, behavior: "skills_six50", progress: m => countSkillsAt(m, 50), text: (m, c, t) => "达到 50 级的技能 " + c + "/" + t + " 项" },
    { id: "asp_pioneer", cat: "aspiration", pool: "generic", name: "深空拓荒者", desc: "00 星系有效工作 24 小时", target: 24 * HOUR, behavior: "work_00_hours", progress: m => ensureStats(m).workByStratum[4], text: (m, c, t) => "00 星系有效工作 " + fmt1(c / HOUR) + "/24 小时" },
    { id: "asp_traveler", cat: "aspiration", pool: "generic", name: "星海旅人", desc: "到访 50 个不同星系", target: 50, behavior: "visit_distinct", progress: m => ensureStats(m).visits.length, text: (m, c, t) => "到访不同星系 " + c + "/" + t + " 个" },
    { id: "asp_veteran", cat: "aspiration", pool: "generic", name: "军团元老", desc: "有效工作 168 小时", target: 168 * HOUR, behavior: "work_hours", progress: m => ensureStats(m).workSec, text: (m, c, t) => "有效工作 " + fmt1(c / HOUR) + "/168 小时" },
    { id: "asp_legend_miner", cat: "aspiration", pool: "mine", name: "传奇矿工", desc: "00 星系采集 48 小时", target: 48 * HOUR, behavior: "mine_00_hours", progress: m => ensureStats(m).mineByStratum[4], text: (m, c, t) => "00 星系采集 " + fmt1(c / HOUR) + "/48 小时" },
    { id: "asp_industry_giant", cat: "aspiration", pool: "industry", name: "工业巨匠", desc: "参与造舰 100 艘", target: 100, behavior: "ships_built", progress: m => ensureStats(m).shipsBuilt, text: (m, c, t) => countTxt("参与造舰", c, t, " 艘") },
    { id: "asp_lost_civ", cat: "aspiration", pool: "science", name: "失落的文明", desc: "本人发现 1 件考古宇宙奇珍，或在 Band 3 及以上成功考古 500 次（任一达成）", target: 1, behavior: "arch_band3_success",
      parts: m => {
        const s = ensureStats(m);
        return [
          { label: "奇珍", cur: Math.min(1, s.cosmicFinds), target: 1, text: "本人发现宇宙奇珍 " + Math.min(1, s.cosmicFinds) + "/1 件" },
          { label: "考古", cur: Math.min(500, s.archBand3), target: 500, text: "Band≥3 成功考古 " + Math.floor(s.archBand3) + "/500 次" },
        ];
      }, anyDone: (m, parts) => parts.some(p => p.cur >= p.target) },
    { id: "asp_legend_captain", cat: "aspiration", pool: "combat", name: "传奇舰长", desc: "驾驶超级旗舰参战", target: 1, behavior: "supercapital_combat", progress: m => (ensureStats(m).supercapitalCombat ? 1 : 0), text: (m, c, t) => "驾驶超级旗舰参战 " + c + "/" + t + " 次" },
    { id: "asp_ds_conqueror", cat: "aspiration", pool: "combat", name: "死亡征服者", desc: "参与通关 Band 4 及以上死亡空间 10 次", target: 10, behavior: "ds_clear_band4", progress: m => ensureStats(m).dsClearsBand4, text: (m, c, t) => "通关 Band≥4 死亡空间 " + c + "/" + t + " 次" },
    { id: "asp_war_veteran", cat: "aspiration", pool: "combat", name: "百战老兵", desc: "参与击毁海盗 10,000 艘", target: 10000, behavior: "kills_total", progress: m => ensureStats(m).kills, text: (m, c, t) => "参与击毁海盗 " + Math.floor(c || 0) + "/" + t.toLocaleString("en-US") + " 艘" },
    { id: "asp_legend_commander", cat: "aspiration", pool: "command", name: "传奇统帅", desc: "指挥值 60", target: 60, behavior: "combat_avg_level", progress: m => combatAvg(m), text: (m, c, t) => "指挥值 " + fmt1(c) + "/" + t },
    { id: "asp_diplomat", cat: "aspiration", pool: "command", name: "星际外交家", desc: "指挥期间完成势力委托 150 次", target: 150, behavior: "cmd_quests", progress: m => ensureStats(m).cmdQuests, text: (m, c, t) => "指挥期间完成势力委托 " + Math.floor(c) + "/" + t + " 次" },
  ];

  const GOAL_DEFS = WISH_DEFS.concat(IDEAL_DEFS, ASP_DEFS);
  const GOAL_BY_ID = {};
  for (const d of GOAL_DEFS) GOAL_BY_ID[d.id] = d;

  const IDEAL_BY_CAREER = {};
  for (const r of CAREER_KEYS) IDEAL_BY_CAREER[r] = IDEAL_DEFS.filter(d => d.career === r);
  const ASP_GENERIC = ASP_DEFS.filter(d => d.pool === "generic");
  const ASP_BY_CAREER = {};
  for (const r of CAREER_KEYS) ASP_BY_CAREER[r] = ASP_DEFS.filter(d => d.pool === r);
  // 后勤职业池复用军团元老 / 一代宗师 / 博学多才（按已选行为去重）
  ASP_BY_CAREER.support = ["asp_veteran", "asp_grandmaster", "asp_polymath"].map(id => GOAL_BY_ID[id]);

  // ============================================================
  // 觉醒潜能（6 职业 × 3 = 18）
  // ============================================================
  const POTENTIALS = [
    // 采集
    { id: "pot_earth_child", career: "mine", name: "大地之子", desc: "自身采矿产量 +8%", effects: { ore: 0.08 }, scope: "mine" },
    { id: "pot_gas_resonance", career: "mine", name: "气云共鸣", desc: "自身采气产量 +8%", effects: { gas: 0.08 }, scope: "mine" },
    { id: "pot_resource_intuition", career: "mine", name: "资源直觉", desc: "自身采矿与采气产量各 +5%", effects: { ore: 0.05, gas: 0.05 }, scope: "mine" },
    // 工业
    { id: "pot_craft_master", career: "industry", name: "匠心独运", desc: "驻守工业舱生产速度 +10%", effects: { industry: 0.10 }, scope: "industry" },
    { id: "pot_thrifty", career: "industry", name: "精打细算", desc: "驻守工业舱时该舱材料消耗 -3%", effects: { cut: 0.03 }, scope: "industry" },
    { id: "pot_industry_giant", career: "industry", name: "工业巨擘", desc: "驻守工业舱时该舱生产速度 +5%、材料消耗 -2%", effects: { industry: 0.05, cut: 0.02 }, scope: "industry" },
    // 科研
    { id: "pot_truth_seeker", career: "science", name: "真理追寻", desc: "自身科研速度 +10%", effects: { research: 0.10 }, scope: "research" },
    { id: "pot_civ_resonance", career: "science", name: "文明共鸣", desc: "自身考古成功率 +3 个百分点", effects: { chance: 0.03 }, scope: "arch" },
    { id: "pot_relic_eye", career: "science", name: "遗迹之眼", desc: "自身考古稀有产物概率相对提高 15%", effects: { rare: 0.15 }, scope: "arch" },
    // 战斗
    { id: "pot_war_instinct", career: "combat", name: "战争本能", desc: "自身作战伤害 +8%", effects: { damage: 0.08 }, scope: "combat" },
    { id: "pot_unyielding", career: "combat", name: "不屈意志", desc: "自身三防上限 +10%", effects: { hp: 0.10 }, scope: "always" },
    { id: "pot_ace_captain", career: "combat", name: "王牌舰长", desc: "自身作战伤害 +5%，闪避 +3", effects: { damage: 0.05, dodge: 3 }, scope: "combat" },
    // 指挥
    { id: "pot_born_commander", career: "command", name: "天生统帅", desc: "驻守指挥塔时全体作战团员伤害 +3%", effects: { teamDmg: 0.03 }, scope: "command" },
    { id: "pot_steel_fleet", career: "command", name: "钢铁舰队", desc: "驻守指挥塔时全队舰船三防上限 +3%", effects: { teamHp: 0.03 }, scope: "command" },
    { id: "pot_statesman", career: "command", name: "星际政治家", desc: "驻守指挥塔时势力委托星币与声望各 +8%", effects: { credits: 0.08, rep: 0.08 }, scope: "command" },
    // 后勤
    { id: "pot_dispatcher", career: "support", name: "调度能手", desc: "物流岗补偿 +3 个百分点", effects: { logistics: 0.03 }, scope: "logistics" },
    { id: "pot_nano_repair", career: "support", name: "纳米修复", desc: "维修岗速度 +15%", effects: { service: 0.15 }, scope: "maintain" },
    { id: "pot_lifelong", career: "support", name: "终身学习", desc: "自身所有技能经验 +15%", effects: { learn: 0.15 }, scope: "always" },
  ];
  const POTENTIAL_BY_ID = {};
  for (const p of POTENTIALS) POTENTIAL_BY_ID[p.id] = p;
  function potentialsOfCareer(role) { return POTENTIALS.filter(p => p.career === role); }

  // ============================================================
  // 抽取：独立稳定随机序列（按成员 ID 派生；与人物生成 rng 序列解耦）
  // ============================================================
  function traitsOfProfile(p) {
    if (!p) return [];
    const out = [];
    for (const id of (p.main || [])) out.push(id);
    for (const id of (p.nature || [])) out.push(id);
    if (p.diplomacy) out.push(p.diplomacy);
    return out;
  }
  function normalizeCtx(ctx, memberId) {
    let c = ctx || {};
    if (c && c.profile && c.skills) { // 直接传成员对象
      const m = c;
      c = { personalityId: m.personalityId, role: m.profile.role, traits: traitsOfProfile(m.profile), passion: m.passion, forcePassion: m.backstory && m.backstory.childhood ? m.backstory.childhood.forcePassion : null, skills: m.skills };
    }
    return {
      memberId: String(memberId || c.memberId || "anon"),
      personalityId: c.personalityId || "",
      role: CAREER_KEYS.indexOf(c.role) >= 0 ? c.role : "mine",
      traits: Array.isArray(c.traits) ? c.traits : traitsOfProfile(c.profile),
      passion: c.passion || {},
      forcePassion: c.forcePassion || (c.backstory && c.backstory.childhood && c.backstory.childhood.forcePassion) || null,
      skills: c.skills || {},
    };
  }
  function ctxOfMember(m) {
    return normalizeCtx({
      personalityId: m && m.personalityId, role: m && m.profile && m.profile.role,
      traits: traitsOfProfile(m && m.profile),
      passion: m && m.passion,
      forcePassion: m && m.backstory && m.backstory.childhood ? m.backstory.childhood.forcePassion : null, skills: m && m.skills,
    }, m && m.id);
  }
  function defReachable(def, ctx) {
    if (!def) return { ok: false, reason: "未知目标" };
    if (def.gift === "artifact" && artifactWhitelist().length === 0) return { ok: false, reason: "缺少高安可再获取的普通考古产物白名单" };
    return { ok: true };
  }
  function wishWeight(def, ctx) {
    let w = 1;
    const traits = ctx.traits || [];
    if ((def.traits || []).some(t => traits.indexOf(t) >= 0)) w *= 3;
    const maj = ctx.passion || {};
    const force = ctx.forcePassion;
    if ((def.skills || []).some(k => force === k || maj[k] === "major")) w *= 2;
    return Math.min(6, w);
  }
  function pickBehaviorFree(pool, ctx, taken) {
    const ok = pool.filter(d => defReachable(d, ctx).ok && !taken[behaviorOf(d)]);
    if (!ok.length) return null;
    return ok[Math.floor(ctx.__rng() * ok.length)];
  }
  function behaviorOf(d) {
    if (d.behavior) return d.behavior;
    if (d.progress) return d.id;
    return d.id;
  }
  function toGoal(def, ctx) {
    const g = { id: def.id, cat: def.cat, name: def.name, done: false };
    if (def.itemPicker) g.item = def.itemPicker(ctx.__rng);
    return g;
  }

  // 抽取三项志向：心愿（加权）→ 职业理想（本职业 4 项等权）→ 夙愿（70% 职业池 / 30% 通用池，池内等权）
  function rollGoalsFor(memberId, ctx) {
    const c = normalizeCtx(ctx, memberId);
    c.__rng = mulberry32(hashSeed(String(memberId || "anon") + "|goals"));
    const rng = c.__rng;
    // 1) 个人心愿（按加权）
    const wishPool = WISH_DEFS.filter(d => defReachable(d, c).ok);
    const weights = wishPool.map(d => wishWeight(d, c));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng() * total, wish = wishPool[0];
    for (let i = 0; i < wishPool.length; i++) { r -= weights[i]; if (r < 0) { wish = wishPool[i]; break; } }
    // 2) 职业理想（本职业四项等权）
    const ideals = IDEAL_BY_CAREER[c.role] || IDEAL_BY_CAREER.mine;
    const ideal = ideals[Math.floor(rng() * ideals.length)];
    // 3) 人生夙愿
    const taken = {};
    taken[behaviorOf(wish)] = true; taken[behaviorOf(ideal)] = true;
    const careerPool = ASP_BY_CAREER[c.role] || [];
    const pick = (pool, enforce) => {
      const ok = pool.filter(d => defReachable(d, c).ok && (!enforce || !taken[behaviorOf(d)]));
      if (!ok.length) return null;
      return ok[Math.floor(rng() * ok.length)];
    };
    let asp = null;
    if (rng() < 0.7) asp = pick(careerPool, true) || pick(ASP_GENERIC, true) || pick(ASP_GENERIC, false);
    else asp = pick(ASP_GENERIC, true) || pick(careerPool, true) || pick(ASP_GENERIC, false);
    if (!asp) asp = ASP_GENERIC[0];
    const out = [toGoal(wish, c), toGoal(ideal, c), toGoal(asp, c)];
    delete c.__rng;
    return out;
  }
  // 潜能：每职业三选一等权（独立盐：id|potential）
  function rollPotentialFor(memberId, role) {
    const pool = potentialsOfCareer(role);
    const use = pool.length ? pool : potentialsOfCareer("mine");
    const rng = mulberry32(hashSeed(String(memberId || "anon") + "|potential"));
    const d = use[Math.floor(rng() * use.length)];
    return { id: d.id, unlocked: false };
  }
  // 兼容旧调用：原 rollGoals(rng) 消耗 4 次 rng（保证同种子后续属性序列不变）；返回值不再用于新成员。
  function rollGoals(rng) {
    const regs = []; // 只消耗 rng，不触碰游戏状态
    const r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng();
    return [
      { type: "visit", target: "region_" + Math.floor(r1 * 12), targetName: "", done: false },
      { type: "bindShip", targetTier: 2 + Math.floor(r2 * 3), done: false },
      { type: "giveItem", target: (r3 < 0.5 ? "credits" : "fe_alloy"), done: false, _unused: regs.length + r4 },
    ];
  }

  // ============================================================
  // 进度 / 完成判定
  // ============================================================
  function doneCount(m) {
    let n = 0;
    for (const g of (m && m.goals) || []) if (g && g.done) n++;
    return n;
  }
  function defSatisfied(m, g, def) {
    if (!def || def.gift) return false;
    if (def.parts) {
      const parts = def.parts(m, g);
      return def.anyDone ? def.anyDone(m, parts) : parts.every(p => p.cur >= p.target);
    }
    return def.progress(m, g) >= def.target;
  }
  function progressOf(m, g) {
    const def = g ? GOAL_BY_ID[g.id] : null;
    if (!def) {
      // 旧档已完成记录（保留原名，占已完成槽）
      return { cur: g && g.done ? 1 : 0, target: 1, done: !!(g && g.done), text: (g && g.name) || "旧目标记录", legacy: true, title: (g && g.name) || "旧目标记录", cat: "legacy", desc: "旧版人生目的已完成记录" };
    }
    let cur, parts = null, done = !!g.done;
    if (def.parts) {
      parts = def.parts(m, g);
      done = done || (def.anyDone ? def.anyDone(m, parts) : parts.every(p => p.cur >= p.target));
      cur = parts.reduce((a, p) => a + p.cur, 0);
    } else {
      cur = def.progress(m, g);
      if (cur > def.target) cur = def.target;
      done = done || cur >= def.target;
    }
    const text = def.text ? def.text(m, done ? def.target : cur, def.target, g) : (def.desc || def.name);
    return { cur, target: def.target, done, text, parts, def, title: def.name, desc: def.desc, cat: def.cat };
  }
  function catName(cat) {
    return ({ wish: "个人心愿", ideal: "职业理想", aspiration: "人生夙愿", legacy: "旧志向记录" })[cat] || "人生志向";
  }
  function goalTitle(g) { const d = g && GOAL_BY_ID[g.id]; return d ? d.name : (g && g.name) || "旧目标"; }
  function goalDesc(g) { const d = g && GOAL_BY_ID[g.id]; return d ? d.desc : "旧版已完成目标（保留记录）"; }

  // 当前状态下该志向是否「已满足」（赠礼类必须走 completeGift）
  function goalSatisfied(m, g) {
    const def = g && GOAL_BY_ID[g.id];
    if (!def || def.gift) return false;
    return defSatisfied(m, g, def);
  }

  // ============================================================
  // 潜能：读取 / 作用域 / 无回血上限
  // ============================================================
  function potentialDef(m) {
    if (!m || !m.potential || !m.potential.id) return null;
    return POTENTIAL_BY_ID[m.potential.id] || null;
  }
  function potentialActive(m, state) {
    const def = potentialDef(m);
    if (!def || !m.potential || !m.potential.unlocked || !m || m.destroyed) return false;
    const a = m.assignment || {};
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const Base = E && E.Base;
    switch (def.scope) {
      case "mine": return a.type === "mine";
      case "industry": return a.type === "station" && PRODUCTION_STATIONS.indexOf(a.slotType) >= 0;
      case "research": return a.type === "station" && a.slotType === "invent";
      case "arch": return a.type === "explore";
      case "combat": return a.type === "combat";
      case "command": { const T = _St() && _St().Traits; return !!(T && T.commander && T.commander(state) === m); }
      case "logistics": return !!(Base && Base.dockDutyOf && Base.dockDutyOf(state, "logistics") === m);
      case "maintain": return !!(Base && Base.dockDutyOf && Base.dockDutyOf(state, "maintain") === m);
      default: return true;
    }
  }
  // 「三防变化不免费回血」：refreshHpCaps 的补满目标扣除潜能带来的上限增量（按绝对值保留当前 hp）
  function noFillCap(m, state, cap) {
    if (!m || !cap) return cap;
    let ratio = 1;
    const def = potentialDef(m);
    if (def && m.potential && m.potential.unlocked && def.effects && def.effects.hp) {
      const cur = (m.mods && m.mods.hp) || 0;
      const without = Math.max(-0.99, cur - def.effects.hp);
      ratio *= (1 + without) / (1 + cur);
    }
    // 指挥塔全队三防上限（来自指挥官觉醒潜能 teamHp）：对全体成员同样不算免费回血
    const Traits = (_St() || {}).Traits;
    const cs = (Traits && Traits.commandStats && state) ? Traits.commandStats(state) : null;
    if (cs && cs.hp > 0) {
      const cmd = Traits.commander ? Traits.commander(state) : null;
      const cdef = cmd ? potentialDef(cmd) : null;
      if (cmd && cmd.potential && cmd.potential.unlocked && cdef && cdef.effects && cdef.effects.teamHp) {
        const grid = (globalThis.window?.NSK?.Engine?.Base?.boost?.(state, "command", cmd.assignment && cmd.assignment.slotId) || 1);
        const eff = Math.max(0, cs.hp - cdef.effects.teamHp * grid);
        ratio *= (1 + eff) / (1 + cs.hp);
      }
    }
    if (ratio === 1) return cap;
    const out = {};
    for (const k in cap) out[k] = Math.max(0, Math.round(cap[k] * ratio * 1000) / 1000);
    return out;
  }
  function applyPotentialFallback(m) {
    const def = potentialDef(m);
    if (!def || !m.mods) return;
    if (!m.potential.unlocked) return;
    for (const k in def.effects || {}) m.mods[k] = (m.mods[k] || 0) + def.effects[k];
    if (def.effects && def.effects.learn) m.mods.learnMult = 1 + ((def.effects.learn || 0) + (m.profile ? 0 : 0));
  }

  // 重算全局经验档 + 3/3 觉醒（幂等）。返回当前 goalXp 倍率。
  function recomputeGoalXp(m) {
    if (!m) return 1;
    const n = doneCount(m);
    const mult = (n >= 1 && n <= COUNT_REWARDS.length) ? COUNT_REWARDS[n - 1] : 1;
    const def = potentialDef(m);
    if (n >= 3 && def && m.potential && !m.potential.unlocked) {
      m.potential.unlocked = true;
      m._awakenedNow = true;   // 供上层刷新精通来源（首名正式团员觉醒）
      const St = _St();
      if (St && St.Traits && St.Traits.applyProfile && m.profile) St.Traits.applyProfile(m, m.profile);
      else applyPotentialFallback(m);
    }
    if (!m.mods) m.mods = {};
    m.mods.goalXp = mult;
    return mult;
  }

  // ============================================================
  // 自动完成检查（幂等；批量完成合并成一条日报）
  // ============================================================
  function reportGoals(state, m, newly) {
    if (!state || !Array.isArray(state.reports) || !newly.length) return;
    const lines = newly.map(g => goalTitle(g) + "：" + goalDesc(g));
    state.reports.unshift({ ts: Date.now(), title: "人生志向达成 · " + (m.name || "成员"), lines: lines });
    if (state.reports.length > 30) state.reports.length = 30;
  }
  function _noteAwakened(state, list) {
    let any = false;
    for (const x of (list || [])) if (x && x._awakenedNow) { delete x._awakenedNow; any = true; }
    if (!any) return;
    const Mg = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
    if (Mg && Mg.refresh) { try { Mg.refresh(state); } catch (e) { /* ignore */ } }
  }
  function refreshGoals(state, m, opts) {
    if (!m || !Array.isArray(m.goals)) { _noteAwakened(state, [m]); return []; }
    ensureStats(m);
    const newly = [];
    for (const g of m.goals) {
      if (!g || g.done) continue;
      if (goalSatisfied(m, g)) { g.done = true; newly.push(g); }
    }
    if (newly.length) {
      recomputeGoalXp(m);
      if (!(opts && opts.silent)) reportGoals(state, m, newly);
      checkMilestones(state, m);
    }
    _noteAwakened(state, [m]);
    return newly;
  }
  function refreshAll(state, opts) {
    const out = [];
    for (const m of (state && state.members) || []) {
      if (!m || m.destroyed) continue;
      const got = refreshGoals(state, m, opts);
      if (got.length) out.push({ id: m.id, goals: got });
    }
    return out;
  }

  // ============================================================
  // 赠礼（需 confirmBox 确认；确认时重查库存并原子扣除；幂等）
  // ============================================================
  function giftInfo(state, m, g) {
    const def = g && GOAL_BY_ID[g.id];
    if (!m || !g || !def || !def.gift) return { ok: false, reason: "该志向无需赠礼" };
    if (g.done) return { ok: false, reason: "该志向已达成" };
    if (def.gift === "credits") {
      const amount = def.amount || 20000;
      const have = (state && state.res && Number(state.res.credits)) || 0;
      return { ok: have >= amount, kind: "credits", name: "星币", qty: amount, inventory: have, itemId: null, reason: have >= amount ? "" : "星币不足（需 " + amount.toLocaleString("en-US") + "，当前 " + Math.floor(have).toLocaleString("en-US") + "）" };
    }
    if (def.gift === "artifact") {
      const itemId = g.item || "art_i_common_a";
      const A = state && state.archaeology && state.archaeology.artifacts ? state.archaeology.artifacts : {};
      const have = Number(A[itemId]) || 0;
      return { ok: have >= 1, kind: "artifact", name: artifactName(itemId), qty: 1, inventory: have, itemId: itemId, reason: have >= 1 ? "" : "库存不足：缺少「" + artifactName(itemId) + "」（当前 " + have + "/1）" };
    }
    return { ok: false, reason: "未知赠礼类型" };
  }
  function goalAffordable(state, m, g) {
    const def = g && GOAL_BY_ID[g.id];
    if (!def) return true;
    if (!def.gift) return true;
    return !!giftInfo(state, m, g).ok;
  }
  function completeGift(state, m, goalId) {
    if (!state || !m || !Array.isArray(m.goals)) return { ok: false, err: "参数无效" };
    const g = m.goals.find(x => x && x.id === goalId);
    const def = g && GOAL_BY_ID[g.id];
    if (!g || !def || !def.gift) return { ok: false, err: "该志向不可赠礼" };
    if (g.done) return { ok: false, err: "该志向已达成" };
    const info = giftInfo(state, m, g);
    if (!info.ok) return { ok: false, err: info.reason };
    if (def.gift === "credits") {
      state.res.credits = Math.max(0, Number(state.res.credits) - info.qty);
    } else if (def.gift === "artifact") {
      const A = state.archaeology && state.archaeology.artifacts;
      if (!A || (Number(A[info.itemId]) || 0) < info.qty) return { ok: false, err: "库存不足" };
      A[info.itemId] = Number(A[info.itemId]) - info.qty;
      if (A[info.itemId] <= 0) delete A[info.itemId];
    }
    g.done = true;
    recomputeGoalXp(m);
    reportGoals(state, m, [g]);
    checkMilestones(state, m);
    return { ok: true, goal: g, info: info };
  }

  // ============================================================
  // 旧档迁移（幂等）：保留已完成 N 项为记录占前 N 槽、未完成槽按新规则补齐；
  //                   3/3 直接觉醒；能用可靠状态（技能等）立即认可的马上认可。
  // ============================================================
  function legacyLabel(g) {
    if (!g) return "旧目标";
    const D = _Data();
    const R = D && D.Resources;
    if (g.type === "visit") return "参观 " + (g.targetName || g.target || "星域");
    if (g.type === "bindShip") {
      const S = D && D.Ships;
      const cls = ({ 2: 3, 3: 4, 4: 6 })[g.targetTier] || g.targetTier;
      let name = "舰船";
      if (S && S.SHIPS) for (const k of Object.keys(S.SHIPS)) if (S.shipClassOf && S.shipClassOf(k) === cls) { name = S.SHIPS[k].name; break; }
      return "配备 " + name + "（及以上）";
    }
    if (g.type === "giveItem") return g.target === "credits" ? "赠予 500 星币" : "赠予 " + (R && R.meta && R.meta(g.target) ? R.meta(g.target).name : g.target);
    return (g.name || g.type || "旧目标");
  }
  function isNewGoal(g) {
    return !!(g && typeof g === "object" && typeof g.id === "string" && (g.cat === "wish" || g.cat === "ideal" || g.cat === "aspiration" || g.cat === "legacy"));
  }
  function migrateMember(state, m) {
    if (!m) return;
    ensureStats(m);
    const ctx = ctxOfMember(m);
    const old = Array.isArray(m.goals) ? m.goals : null;
    const newFmt = old && old.length ? old.every(isNewGoal) : false;
    if (!newFmt) {
      const doneOld = (old || []).filter(g => g && g.done).slice(0, 3);
      const kept = doneOld.map((g, i) => ({ id: "legacy_" + i, cat: "legacy", name: legacyLabel(g), done: true, legacy: true }));
      let fresh = [];
      if (kept.length < 3) {
        const rolled = rollGoalsFor(m.id, ctx);
        // 2026-12-15 修复：保留旧完成项的占槽规则 ——
        //   完成 0 项：补 wish + ideal + aspiration；
        //   完成 1 项：保留 legacy + 补职业理想(ideal) + 人生夙愿(aspiration)（不补个人心愿）；
        //   完成 2 项：保留 2 legacy + 补人生夙愿(aspiration)；
        //   完成 3 项：仅保留 3 legacy，直接觉醒（不补）。
        let picks;
        if (kept.length === 0) picks = rolled.slice(0, 3);
        else if (kept.length === 1) picks = rolled.filter(g => g.cat === "ideal" || g.cat === "aspiration");
        else picks = rolled.filter(g => g.cat === "aspiration");
        fresh = picks.slice(0, 3 - kept.length).map(g => ({ id: g.id, cat: g.cat, name: g.name, done: false, item: g.item }));
      }
      m.goals = kept.concat(fresh);
    } else {
      if (m.goals.length > 3) m.goals = m.goals.slice(0, 3);
      if (m.goals.length < 3) {
        const rolled = rollGoalsFor(m.id, ctx);
        const haveCat = {};
        for (const g of m.goals) if (g && g.cat) haveCat[g.cat] = true;
        for (const g of rolled) {
          if (m.goals.length >= 3) break;
          if (haveCat[g.cat]) continue;               // 不重复同一类别（缺哪类补哪类）
          m.goals.push({ id: g.id, cat: g.cat, name: g.name, done: false, item: g.item });
          haveCat[g.cat] = true;
        }
      }
    }
    // 潜能：已有合法 id 不重抽（保留）；缺失/非法才按职业等权固定
    if (!m.potential || !m.potential.id || !POTENTIAL_BY_ID[m.potential.id]) {
      m.potential = rollPotentialFor(m.id, ctx.role);
    } else if (typeof m.potential.unlocked !== "boolean") m.potential.unlocked = false;
    if (doneCount(m) >= 3) m.potential.unlocked = true;
    // 立即认可可靠状态（技能等级等）；累计类统计从迁移后起算
    refreshGoals(state, m, { silent: true });
  }
  function migrateRoster(state) {
    if (!state) return;
    // 旧档职业/词条迁移必须先于志向/潜能生成（即使调用方未先跑 Traits.migrateProfiles）：
    //   缺 profile 的成员此时会按 legacy 词条/稳定种子补回职业，后续 ctx.role 才能抽到本职业理想与潜能。
    try {
      const St0 = _St();
      if (St0 && St0.Traits && St0.Traits.migrateProfiles) St0.Traits.migrateProfiles(state);
    } catch (e) { /* 迁移失败不阻断后续 */ }
    const all = [];
    for (const m of state.members || []) all.push(m);
    if (state.recruit && Array.isArray(state.recruit.candidates)) for (const c of state.recruit.candidates) all.push(c);
    for (const m of all) { if (m) migrateMember(state, m); }
    const St = _St();
    if (St && St.Traits && St.Traits.applyProfile) {
      for (const m of all) { if (m && m.profile) St.Traits.applyProfile(m, m.profile); }
    }
    for (const m of all) if (m) recomputeGoalXp(m);
    _noteAwakened(state, all);
  }

  // ============================================================
  // 里程碑（保留原 8 项 + 幂等发奖/日报/功勋）
  // ============================================================
  function lv(m, k) { return levelOf(m && m.skills ? m.skills[k] : 0); }
  function maxSkillLevel(m) { return maxSkillLv(m); }
  function countAtLeast(m, n) { return countSkillsAt(m, n); }

  const MILESTONES = [
    { id: "ms_first_goal", title: "初心得偿", icon: "🎖", desc: "达成第 1 个人生志向", test: m => doneCount(m) >= 1 },
    { id: "ms_all_goals", title: "此生无憾", icon: "🏅", desc: "达成全部 3 个人生志向", test: m => doneCount(m) >= 3 },
    { id: "ms_lv5", title: "熟练工", icon: "◆", desc: "任一技能达到 Lv5", test: m => maxSkillLevel(m) >= 5 },
    { id: "ms_lv10", title: "行家", icon: "◆◆", desc: "任一技能达到 Lv10", test: m => maxSkillLevel(m) >= 10 },
    { id: "ms_multi5", title: "多面手", icon: "✦", desc: "3 项技能达到 Lv5", test: m => countAtLeast(m, 5) >= 3 },
    { id: "ms_combat8", title: "百战老兵", icon: "⚔", desc: "战斗技能（激光/炮台/导弹/无人机操控）任一达到 Lv8", test: m => Math.max(lv(m, "combatLaser"), lv(m, "combatTurret"), lv(m, "missile"), lv(m, "droneControl")) >= 8 },
    { id: "ms_industry8", title: "工业骨干", icon: "⚙", desc: "冶炼/制造/科研任一达到 Lv8", test: m => Math.max(lv(m, "refine"), lv(m, "manufacture"), lv(m, "research")) >= 8 },
    { id: "ms_explorer6", title: "深空测绘师", icon: "🛰", desc: "采气/考古任一达到 Lv6", test: m => Math.max(lv(m, "gas"), lv(m, "archaeology")) >= 6 },
  ];
  function milestoneById(id) { for (const ms of MILESTONES) if (ms.id === id) return ms; return null; }
  function milestoneList(m) {
    const ids = (m && m.milestones) || [];
    const out = [];
    for (const id of ids) { const ms = milestoneById(id); if (ms) out.push(ms); }
    return out;
  }
  // 幂等检查：返回本次新获得的里程碑数组（已得的跳过）。
  function checkMilestones(state, m) {
    if (!m) return [];
    if (!Array.isArray(m.milestones)) m.milestones = [];
    const got = [];
    for (const ms of MILESTONES) {
      if (m.milestones.indexOf(ms.id) >= 0) continue;
      let hit = false;
      try { hit = !!ms.test(m); } catch (e) { hit = false; }
      if (!hit) continue;
      m.milestones.push(ms.id);
      m.merit = (m.merit || 0) + 1;
      got.push(ms);
      if (state && Array.isArray(state.reports)) {
        state.reports.unshift({
          ts: Date.now(),
          title: "里程碑 · " + ms.title,
          lines: [m.name + " 获得称号「" + ms.title + "」（" + ms.desc + "），个人功勋 +1。"],
        });
        if (state.reports.length > 30) state.reports.length = 30;
      }
    }
    return got;
  }

  return {
    COUNT_REWARDS, hashSeed, mulberry32, shuffle, rollGoals, rollGoalsFor, rollPotentialFor,
    // 定义表
    GOAL_DEFS, GOAL_BY_ID, WISH_DEFS, IDEAL_DEFS, ASP_DEFS, IDEAL_BY_CAREER, ASP_BY_CAREER, ASP_GENERIC,
    POTENTIALS, POTENTIAL_BY_ID, potentialsOfCareer, CAREER_KEYS, CAREER_NAMES, CAREER_SKILLS, ALL_SKILLS, COMBAT_SKILLS,
    // 进度 / 判定 / 文案
    doneCount, progressOf, goalSatisfied, goalTitle, goalDesc, catName, catNameOf: catName, goalAffordable,
    recomputeGoalXp, refreshGoals, refreshAll, reportGoals,
    // 记账
    ensureStats, observeTick, workProfile, stationWorkLog, recordVisit, recordCombatResult, recordArchResult, recordShipBuilt, recordRepair, recordQuest, recordWageTick,
    // 赠礼
    giftInfo, completeGift,
    // 潜能
    potentialDef, potentialUnlocked: m => !!(m && m.potential && m.potential.unlocked), potentialActive, noFillCap,
    // 迁移
    migrateMember, migrateRoster, legacyLabel,
    // 兼容旧导出
    goalIcon: g => (g && GOAL_BY_ID[g.id] ? (GOAL_BY_ID[g.id].cat === "wish" ? "🌌" : GOAL_BY_ID[g.id].cat === "ideal" ? "🎯" : "🚀") : "🎖"),
    goalLabel: g => goalTitle(g),
    MILESTONES, milestoneById, milestoneList, checkMilestones,
    levelOf, skillLv,
  };
});
