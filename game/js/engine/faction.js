// ================================================================
// 深空星疆 —— Engine.Faction：势力任务刷新 / 交付
// questBoard 是工业链外部消费者（§10 C-1）：提交矿石/矿材/部件/图纸换星币+声望。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Faction = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Faction = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);
  const Core = (typeof window !== "undefined" ? window.NSK.Core : null);

  // faction.js 在 settle.js 之前加载；不能在模块初始化时缓存 Settle，否则浏览器里
  // 永远拿到 null，所有委托成功率都按 Lv1 算。运行时惰性读取，未加载时用同一等级曲线兜底。
  function skillLevelOf(xp) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const S = E && E.Settle;
    if (S && S.levelOf) return S.levelOf(xp || 0);
    const x = Number(xp) || 0;
    return x <= 0 ? 1 : 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }

  function findFaction(state, id) { return state.factions.find(f => f.id === id) || null; }

  // ---- 声望档位 API（唯一真源 js/data/reputation.js）----
  // 取不到的降级策略：冷却当 0、声望当 0 → 宁可多给一次也不锁死玩家。
  function repApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Reputation) return window.NSK.Data.Reputation;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("../data/reputation.js"); } catch (e) { return null; }
    }
    return null;
  }
  function factionRep(f) { return (f && Number(f.rep)) || 0; }

  // 科技引擎（委托席位容量用）。浏览器走 NSK.Engine.Tech，node 探针走同目录 require。
  function techApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) return window.NSK.Engine.Tech;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./tech.js"); } catch (e) { return null; }
    }
    return null;
  }

  // 委托板容量：基础 1 + 科技「委托席位 I/II」，上限 3（数字全在 data/reputation.js）。
  function boardCap(state) {
    const R = repApi();
    const base = (R && R.BOARD_CAP_BASE) || 1;
    const max = (R && R.BOARD_CAP_MAX) || 3;
    const Th = techApi();
    const extra = (Th && Th.questSlots) ? Th.questSlots(state) : 0;
    return Math.max(1, Math.min(max, base + extra));
  }

  // 击坠声望（2026-12-01 用户口径）：
  //   打苍穹劫团 → 苍穹 −p、赤誓 +p（互斥，对称）
  //   打赤誓教团 → 赤誓 −p、苍穹 +p
  //   打静默集群 → 苍穹 +p、赤誓 +p（野怪，不选边；静默自己无声望、不显示）
  //   联邦海军 / 七家中型势力**没有敌方单位**，只能靠任务与事件涨。
  //   ⚠️ 与 1 代的偏差：1 代是 `分数 = 总击杀 − 3×自家击杀`（打 X 时 X −2p、其余各 +p），
  //      本作改成对称 ±p（两家对打的退化形态），这是用户 2026-12-01 明确拍板的口径。
  const KILL_MATRIX = {
    angel:  { angel: -1, blood: 1 },
    blood:  { blood: -1, angel: 1 },
    sansha: { angel: 1, blood: 1 },
  };
  function applyKillRep(state, faction, points) {
    const p = Number(points) || 0;
    if (!(p > 0)) return null;
    const row = KILL_MATRIX[faction];
    if (!row) return null;
    const out = {};
    for (const fid in row) {
      const f = findFaction(state, fid);
      if (!f) continue;
      f.rep = factionRep(f) + p * row[fid];
      out[fid] = p * row[fid];
    }
    const Mg = masteryApi();
    if (Mg && Mg.refresh) { try { Mg.refresh(state); } catch (e) { /* ignore */ } }
    return out;
  }

  // 该势力委托冷却剩余毫秒（0 = 可接）。每家独立计时，以最后一次补单为起点。
  //   ⚠️ 这不是「完成锁」：交任务不受任何冷却限制，玩家随时能交。
  //   2026-12-01 口径：每 30 分钟给该势力补 1 单，板满即停（板满期间时间不累积）。
  //   2026-12-04 外交线「施压谈判」：间隔按 Tech.questCdMult 缩短（下限 0.2，见引擎）。
  function missionCdMs(state) {
    const R = repApi();
    const base = (R && R.MISSION_CD_MS) || 1800000;
    const Th = techApi();
    const m = (Th && Th.questCdMult) ? Th.questCdMult(state) : 1;
    return Math.max(1000, Math.round(base * m));
  }

  function cooldownLeft(state, f, now) {
    const R = repApi();
    if (!R) return 0;
    const cap = boardCap(state);
    if (Array.isArray(f && f.quests) && f.quests.length >= cap) return 0;
    const last = Number(f && f.lastMissionAt) || 0;
    const left = last + missionCdMs(state) - (now || 0);
    return left > 0 ? left : 0;
  }

  // 全团技能等级上限（难度档抽取权重用，1 代 chooseTier 的 skillCeiling）。
  //   O(成员 × 12)，20 人规模 = 240 次取值，每 6 小时刷新时才调一次，不在 tick 里。
  // 玩家拥有过的最高船级（击杀任务门禁，2026-12-03）。
  //   取当前船坞 state.ships 里每艘船的舰级最大值；舰级口径唯一走 Data.Ships.shipClassOf。
  //   门禁上限 7（泰坦），但实际抽单还受 Data.Factions.KILL_FIGHTABLE_BAND 限制（入口未开）。
  function highestShipClass(state) {
    const S = Data && Data.Ships;
    let best = 1;
    for (const s of (state && state.ships) || []) {
      const cls = (S && S.shipClassOf && s && s.shipId) ? S.shipClassOf(s.shipId) : 1;
      if (cls > best) best = cls;
    }
    return Math.min(7, best);
  }

  // 玩家当前「造得出来」的舰船 id 白名单（2026-12-03 用户拍板：交付船单按可造门禁）。
  //   判据与造舰入口 production.buildShip 同序：
  //     ① 蓝图（SHIP_BLUEPRINT_DEFS 里的 14 艘必须在 state.ownedBlueprints 里）
  //     ② 核心等级（bodyLevelReq ≤ state.base.bodyLevel）
  //     ③ requiresTech / requiresAlliance / requiresStarMap（泰坦等终局舰）
  //   返回全量白名单，数据层只与船模板求交，不关心具体条目。
  function buildableShipIds(state) {
    const S = (Data && Data.Ships) ? Data.Ships : null;
    if (!S || !S.SHIPS) return [];
    const lv = Number(state && state.base && state.base.bodyLevel) || 0;
    const bps = (state && Array.isArray(state.ownedBlueprints)) ? state.ownedBlueprints : [];
    const techs = (state && state.tech && state.tech.levels) ? state.tech.levels : {};
    const legionOk = !!(state && state.legion && state.legion.formed);
    const mapOk = !!(state && state.starMapDone);
    const out = [];
    for (const id of Object.keys(S.SHIPS)) {
      const d = S.SHIPS[id];
      if (!d) continue;
      if (S.canBuildAt && !S.canBuildAt(id, lv)) continue;
      if (S.shipNeedsBlueprint && S.shipNeedsBlueprint(id) && bps.indexOf(id) < 0) continue;
      if (d.requiresTech != null && (Number(techs[d.requiresTech]) || 0) < 1) continue;
      if (d.requiresAlliance && !legionOk) continue;
      if (d.requiresStarMap && !mapOk) continue;
      out.push(id);
    }
    return out;
  }

  // 装备可造白名单（2026-12-03）：与 buildableShipIds 同构，供装备交付单门禁。
  //   · 数据候选来自 Data.Factions.equipCatalog()（已剔除吃考古文物的 rig 改装件）；
  //   · 核心等级门禁与 production.buildEquipment 同源（equipGateLevel，取不到时按同一公式复算）；
  //   · requiresBlueprint 的件要 state.ownedBlueprints 里有 `equipment:<id>` 才放行（设计稿第 78 行键格式）。
  function buildableEquipIds(state) {
    const F = Data && Data.Factions;
    if (!F || !F.equipCatalog) return [];
    const ids = F.equipCatalog();
    const lv = Number(state && state.base && state.base.bodyLevel) || 0;
    const bps = (state && Array.isArray(state.ownedBlueprints)) ? state.ownedBlueprints : [];
    const Prod = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Production : null;
    const gateOf = (Prod && Prod.equipGateLevel) ? Prod.equipGateLevel : function (l) { return Math.min(3, Math.floor((Number(l) - 1) / 20)); };
    const E = Data.Equipment;
    const out = [];
    for (const id of ids) {
      const d = (E && E.byId) ? E.byId(id) : null;
      if (!d) continue;
      if (d.requiresBlueprint && bps.indexOf("equipment:" + id) < 0) continue;
      if (lv < gateOf(d.level)) continue;
      out.push(id);
    }
    return out;
  }

  // 增强剂可造白名单（2026-12-03）：与装备同构 —— 常规配方全集（boosterCatalog 已剔除战术材料），
  //   再按 state.ownedBlueprints 的 `booster:<id>` 过滤 requiresBlueprint 的配方。
  function buildableBoosterIds(state) {
    const F = Data && Data.Factions;
    if (!F || !F.boosterCatalog) return [];
    const ids = F.boosterCatalog();
    const bps = (state && Array.isArray(state.ownedBlueprints)) ? state.ownedBlueprints : [];
    const out = [];
    for (const id of ids) {
      const r = (F.boosterRecipeOf) ? F.boosterRecipeOf(id) : null;
      if (!r) continue;
      if (r.requiresBlueprint && bps.indexOf(id) < 0) continue;
      out.push(id);
    }
    return out;
  }

  function bestSkillLv(state) {
    let best = 1;
    for (const m of (state.members || [])) {
      if (m.destroyed) continue;
      for (const k in (m.skills || {})) {
        const lv = skillLevelOf(m.skills[k] || 0);
        if (lv > best) best = lv;
      }
    }
    return best;
  }

  // 资源交付单可产白名单（2026-12-03）：与 buildableShipIds/EquipIds 同构的第三道门禁。
  //   · 候选来自 Data.Factions.resourceCatalog()（TEMPLATES 里 source:"res" 的全集）；
  //   · 门槛由 Data.Factions.resourceRequirementOf() 给出（本作生产真值 Recipes.SMELT.bodyLevelReq）；
  //   · 数据层缺失时返回 null = 不设门禁（旧探针/无 Data 环境不回归）。
  function buildableResourceIds(state) {
    const F = Data && Data.Factions;
    if (!F || !F.resourceCatalog || !F.resourceRequirementOf) return null;
    const ids = F.resourceCatalog();
    const lv = Number(state && state.base && state.base.bodyLevel) || 0;
    const out = [];
    for (const id of ids) {
      const req = F.resourceRequirementOf(id);
      if (req.bodyLevel != null && lv < req.bodyLevel) continue;
      out.push(id);
    }
    return out;
  }

  // 取名册中对某势力亲和最高的成员（用于「缴纳任务」自动享受声望/收入加成，§13.7）
  function bestAffinityMember(state, factionId) {
    let best = null, bestRep = 1;
    for (const m of state.members) {
      if (m.destroyed) continue;
      if (m.factionAffinity === factionId && m.affinity && m.affinity.repMult > bestRep) { best = m; bestRep = m.affinity.repMult; }
    }
    return best;
  }

  // 派遣任务成功率（O(1)，§14.5 红线无关，因只在玩家派遣时算一次）：
  // 各难度档对应技能达到目标等级时，技能本身给出 100% 基础成功率；舰级 / 势力亲和可提前补足。
  const MISSION_SKILL_TARGET = Object.freeze({ D: 30, C: 50, B: 70, A: 90, S: 120 });
  function missionSkillTarget(difficulty) { return MISSION_SKILL_TARGET[difficulty] || MISSION_SKILL_TARGET.D; }

  function missionSuccessChance(member, quest, state) {
    if (!member || !quest) return 0;
    const skillLv = skillLevelOf(member.skills && member.skills[quest.skill] || 0);
    const S = Data && Data.Ships ? Data.Ships : null;
    const cls = S && S.shipClassOf ? S.shipClassOf(member.shipId) : 1;
    // 零回归映射：旧 classTier 1/2/3/4/5 → 新舰级 1-2/3/4-5/6/7；加成逐值不变（最高 +0.28）。
    const legacyTier = ({ 1: 1, 2: 1, 3: 2, 4: 3, 5: 3, 6: 4, 7: 5 })[cls] || 1;
    const targetLv = missionSkillTarget(quest.difficulty);
    // Lv1 约 30% 起步，按该档目标等级线性增长；技能到目标等级时恰好 100%。
    let chance = 0.30 + 0.70 * skillLv / targetLv;
    chance += (legacyTier - 1) * 0.07; // 舰级加成
    if (member.factionAffinity === quest.factionId && member.affinity) chance += (member.affinity.urgentSuccess || 0); // 出身对该势力突发任务加值
    chance += commanderMods(state).urgent || 0;
    return Math.max(0.05, Math.min(1, chance));
  }

  // 冷却文案（秒级）。剩余 > 0 才调用。
  function cooldownText(ms) {
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + " 分 " + (s % 60 < 10 ? "0" : "") + (s % 60) + " 秒";
  }

  // ================================================================
  // 每日委托刷新（2026-12-02 用户拍板）
  //   范围：按势力单独刷（每个面板一个按钮），额度全局共享 3 次/天，UTC+8 零点重置。
  //   效果：只重掷「库存尚未备齐」的提交单与全部派遣单；已备齐物资的单原样保留。
  //   ⚠️ 不重置 30min 补单 CD、不加板容量、不额外补单——否则等于绕过整套补单节奏。
  // ================================================================
  function now_(t) { return (typeof t === "number" && isFinite(t)) ? t : Date.now(); }

  function ensureQuestRefresh(state) {
    if (!state || typeof state !== "object") return null;
    if (!state.questRefresh || typeof state.questRefresh !== "object" || Array.isArray(state.questRefresh)) {
      state.questRefresh = { date: "", used: 0 };
    }
    const q = state.questRefresh;
    if (typeof q.date !== "string") q.date = "";
    if (!isFinite(Number(q.used)) || Number(q.used) < 0) q.used = 0;
    return q;
  }

  // UTC+8 当日 key（与 ad-buff.js:172-179 同口径）
  function questRefreshKey(atTime) {
    const utc8 = new Date(now_(atTime) + 8 * 3600 * 1000);
    return utc8.getUTCFullYear() + "-" + String(utc8.getUTCMonth() + 1).padStart(2, "0")
      + "-" + String(utc8.getUTCDate()).padStart(2, "0");
  }

  function dailyRefreshCap() {
    const R = repApi();
    return (R && R.QUEST_REFRESH_DAILY) || 3;
  }

  function questRefreshUsed(state, atTime) {
    const q = ensureQuestRefresh(state);
    if (!q || q.date !== questRefreshKey(atTime)) return 0;
    return Math.min(dailyRefreshCap(), Number(q.used) || 0);
  }

  function questRefreshRemaining(state, atTime) {
    return Math.max(0, dailyRefreshCap() - questRefreshUsed(state, atTime));
  }

  // 刷新时是否保留该单 —— rerollFaction 与 rerollPreview 共用的唯一判据。
  //   保留：①已备齐物资的提交单（玩家攒好货，换掉等于白攒）
  //        ②已有击坠进度的击杀单（打了一半，换掉等于白打）
  function questKeptOnReroll(state, q) {
    if (!q) return false;
    const readySubmit = q.mode === "submit" && q.item
      && questStockOf(state, q) >= (Number(q.qty) || 0);
    const inProgressKill = q.mode === "kill" && (Number(q.progress) || 0) > 0;
    return !!(readySubmit || inProgressKill);
  }

  // 刷新预览（UI 弹窗用）：这次刷新会换掉几单、保留几单、今日还剩几次。
  function rerollPreview(state, factionId, atTime) {
    const f = findFaction(state, factionId);
    if (!f) return { ok: false, err: "势力不存在", rerollable: 0, kept: 0, remaining: 0 };
    const quests = Array.isArray(f.quests) ? f.quests : [];
    let kept = 0;
    for (const q of quests) if (questKeptOnReroll(state, q)) kept++;
    return {
      ok: true, rerollable: quests.length - kept, kept: kept,
      remaining: questRefreshRemaining(state, atTime),
      // ready = 现在点刷新真的会生效（有可换的单 + 还有额度），UI 只认这一个标志
      ready: (quests.length - kept) > 0 && questRefreshRemaining(state, atTime) > 0,
    };
  }

  function rerollFaction(state, factionId, atTime) {
    const t = now_(atTime);
    const f = findFaction(state, factionId);
    if (!f) return { ok: false, err: "势力不存在" };
    const meta = Data && Data.Factions ? Data.Factions.factionById(factionId) : null;
    if (!meta || meta.questGiver === false) return { ok: false, err: "该势力不发布委托" };
    if (!Array.isArray(f.quests) || !f.quests.length) return { ok: false, err: "当前没有可刷新委托" };
    if (questRefreshRemaining(state, t) <= 0) return { ok: false, err: "今日刷新次数已用完（每日 3 次）" };

    // 已备齐物资的提交单不动；已有进度的击杀单不动（保留玩家打了一半的任务）；派遣单一律重掷。
    const keep = [], reroll = [];
    for (const q of f.quests) (questKeptOnReroll(state, q) ? keep : reroll).push(q);
    if (!reroll.length) return { ok: false, err: "没有可刷新的委托（已备齐物资的单会保留）" };

    const rng = factionRng(state, f);
    const ceil = bestSkillLv(state);
    const hint = (state.base && Number(state.base.bodyLevel) + 1) || 1;
    const gate = highestShipClass(state);
    const ships = buildableShipIds(state);
    const equips = buildableEquipIds(state);
    const boosters = buildableBoosterIds(state);
    const resources = buildableResourceIds(state);
    f.quests = keep.concat(reroll.map(() => Data.Factions.generateQuest(rng, meta, hint, ceil, gate, ships, equips, boosters, resources)));

    const q = ensureQuestRefresh(state);
    const key = questRefreshKey(t);
    if (q.date !== key) { q.date = key; q.used = 0; }
    q.used = (Number(q.used) || 0) + 1;
    state._dirty = true;
    return { ok: true, rerolled: reroll.length, kept: keep.length, remaining: dailyRefreshCap() - q.used };
  }

  // 内部：发奖 + 从任务板移除该单（submit / dispatch 共用）。
  //   2026-12-01：声望改为「进该势力 f.rep」，不再有全局 state.res.rep。
  //   ⚠️ 这里**只负责移除，不负责补单** —— 补单节奏由 refreshFactions 的累积计时器唯一管。
  //   曾经在发奖时无条件 push 一单，等于「交完立刻有货」，30 分钟 CD 与板容量科技双双失效。
  // ---- 任务库存来源（2026-12-02 资产交付）----
  // 资源类：state.res[item]（不变）。
  // 装备类：q.enhance>0 → state.equipInstances 里同 itemId 且 level≥门槛的件；
  //         q.enhance=0 → state.equipment[itemId] 计数池（1 代 inventory 的 +0 件）。
  // 舰船类：state.ships 里 shipId 匹配、memberId 为空（无驾驶员）、无装配的库存船。
  //   ⚠️ 与 1 代 star-map-trial 同口径：已配驾驶员 / 已装配的船不可交（避免把主力舰交掉）。
  // 已装配的装备 uid（1 代 availableEquipment 排除 installedOn；本作对应 member.fitted）
  function fittedUidsOf(state) {
    const set = new Set();
    for (const m of (state && state.members) || []) {
      const f = m && m.fitted || {};
      for (const k of ["high", "mid", "low", "rig"]) {
        for (const uid of (Array.isArray(f[k]) ? f[k] : [])) if (uid) set.add(String(uid));
      }
    }
    return set;
  }
  function equipInstancesOf(state) {
    if (!state || !state.equipInstances || typeof state.equipInstances !== "object") return [];
    const fitted = fittedUidsOf(state);
    return Object.keys(state.equipInstances)
      .filter(uid => !fitted.has(uid))
      .map(uid => Object.assign({ uid: uid }, state.equipInstances[uid]));
  }
  function questStockOf(state, q) {
    if (!q) return 0;
    const src = q.source || "res";
    if (src === "equipment") {
      const need = Math.max(0, Number(q.enhance) || 0);
      if (need > 0) return equipInstancesOf(state).filter(e => e.itemId === q.item && (Number(e.level) || 0) >= need).length;
      return Math.max(0, Number(state.equipment && state.equipment[q.item]) || 0);
    }
    if (src === "ship") {
      if (!Array.isArray(state.ships)) return 0;
      const need = Math.max(0, Number(q.enhance) || 0);
      return state.ships.filter(s => s && !s.memberId && s.shipId === q.item
        && !shipHasFitted(state, s)
        && (!need || (Number(s.enhancementLevel) || 0) >= need)).length;
    }
    return Math.max(0, Number(state.res && state.res[q.item]) || 0);
  }
  function shipHasFitted(state, ship) {
    for (const m of (state.members || [])) {
      if (m.shipUid !== ship.id || m.destroyed) continue;
      const f = m.fitted || {};
      return ["high", "mid", "low", "rig"].some(k => Array.isArray(f[k]) && f[k].some(Boolean));
    }
    return false;
  }
  // 扣除资产（调用前 questStockOf 已确认足够）。按强化等级从低到高扣，保护高强化件。
  function questSpendOf(state, q) {
    const src = q.source || "res";
    const qty = Math.max(1, Number(q.qty) || 1);
    if (src === "equipment") {
      const need = Math.max(0, Number(q.enhance) || 0);
      if (need > 0) {
        const picked = equipInstancesOf(state)
          .filter(e => e.itemId === q.item && (Number(e.level) || 0) >= need)
          .sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0)).slice(0, qty);
        if (picked.length < qty) return false;
        for (const e of picked) delete state.equipInstances[e.uid];
        return true;
      }
      if ((state.equipment[q.item] || 0) < qty) return false;
      state.equipment[q.item] -= qty;
      if (state.equipment[q.item] <= 0) delete state.equipment[q.item];
      return true;
    }
    if (src === "ship") {
      const need = Math.max(0, Number(q.enhance) || 0);
      const picked = state.ships
        .filter(s => s && !s.memberId && s.shipId === q.item && !shipHasFitted(state, s)
          && (!need || (Number(s.enhancementLevel) || 0) >= need))
        // 按强化等级从低到高扣，保护高强化船（1 代 legion-starmap-trial.js:1506 同口径）
        .sort((a, b) => (Number(a.enhancementLevel) || 0) - (Number(b.enhancementLevel) || 0))
        .slice(0, qty);
      if (picked.length < qty) return false;
      const ids = new Set(picked.map(s => s.id));
      state.ships = state.ships.filter(s => !ids.has(s.id));
      return true;
    }
    if ((state.res[q.item] || 0) < qty) return false;
    state.res[q.item] -= qty;
    return true;
  }

  // 击杀任务进度：战斗结算按 band 累加到「已发布、band 匹配」的击杀单。
  //   · 调用点唯一：settle.js 在 Combat.advance 拿到 r.kills / r.band 后调用；在线离线同口径。
  //   · count 可带小数（离线折叠段的期望击坠），进度保留浮点，领取时按 qty 判定。
  //   · 只累加未完成单；满额后不再涨，避免重复发奖。
  // enemyFaction（第 4 参，可选）：本 tick 被击毁的敌方阵营（r.faction）。
  //   · 联邦海军的击杀单带 targetFaction：只有阵营匹配才累计（用户 12-04 口径「特定某势力某船级」）。
  //   · 旧单无 targetFaction：保持原行为，任意阵营来源都算（不回归既有探针/存档）。
  function recordKillProgress(state, band, count, enemyFaction) {
    const b = Math.max(1, Math.min(7, Math.round(Number(band) || 0)));
    const n = Number(count) || 0;
    if (!(n > 0) || !state || !Array.isArray(state.factions)) return 0;
    let touched = 0;
    for (const f of state.factions) {
      for (const q of (Array.isArray(f && f.quests) ? f.quests : [])) {
        if (!q || q.mode !== "kill" || Number(q.band) !== b) continue;
        // 指定势力单：船级 + 阵营双条件；targetFaction 空则只认船级（旧口径）。
        if (q.targetFaction && q.targetFaction !== enemyFaction) continue;
        const qty = Math.max(1, Number(q.qty) || 0);
        const cur = Math.max(0, Number(q.progress) || 0);
        if (cur >= qty) continue;
        q.progress = Math.min(qty, cur + n);
        touched++;
      }
    }
    if (touched) state._dirty = true;
    return touched;
  }

  // 击杀任务是否可领取（进度达标）。
  function killQuestReady(q) {
    return !!(q && q.mode === "kill" && (Number(q.progress) || 0) >= Math.max(1, Number(q.qty) || 0));
  }

  // 放弃委托（2026-12-03 用户拍板）：
  //   · 从板上移除该单，已累计的击坠进度随单作废（不退还任何东西）。
  //   · 把补单计时器推到当前时刻 → 该势力进入 30 分钟补单冷却，下一单要等满 30 分钟。
  //     这是放弃的唯一代价，也是「不能靠放弃无限刷单」的唯一闸门。
  //   · 已完成（进度满）的击杀单拒绝放弃，避免误点丢掉打完的奖励。
  function abandonQuest(state, factionId, questId, atTime) {
    if (!state || typeof state !== "object") return { ok: false, err: "存档不可用" };
    const t = now_(atTime);
    const f = findFaction(state, factionId);
    if (!f) return { ok: false, err: "势力不存在" };
    if (!Array.isArray(f.quests)) return { ok: false, err: "委托板为空" };
    const q = f.quests.find(x => x && x.id === questId);
    if (!q) return { ok: false, err: "任务不存在" };
    if (q.mode === "kill" && killQuestReady(q)) return { ok: false, err: "该悬赏已完成，请先领取奖励" };
    const lostProgress = Math.max(0, Number(q.progress) || 0);
    f.quests = f.quests.filter(x => x && x.id !== questId);
    f.lastMissionAt = t;
    state._dirty = true;
    const R = repApi();
    return { ok: true, mode: q.mode, band: Number(q.band) || 0,
      lostProgress: lostProgress, cooldownMs: missionCdMs(state) };
  }

  function masteryApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Mastery) return window.NSK.Engine.Mastery;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./mastery.js"); } catch (e) { return null; }
    }
    return null;
  }
  function commanderMods(state) {return globalThis.window?.NSK?.Engine?.State?.Traits?.commander(state)?.mods || {};}
  // firstRepMult：贸易·长期合作首单（激活时 1.5，否则 1）；精通普通同类加成先并入自身乘区，
  //   再与人物亲和/外交科技/长期合作等既有独立乘区相乘。
  function quoteReward(state,quest,repMult,creditMult,firstRepMult) {
    const mods=commanderMods(state);
    // 外交线（2026-12-04）：声望 / 星币两条真实乘区，和成员亲和（repMult/creditMult）连乘。
    //   两个访问器缺省 1，旧调用点行为不变。
    const Th = techApi();
    const dipRep = (Th && Th.dipRepMult) ? Th.dipRepMult(state) : 1;
    const dipCred = (Th && Th.dipCreditMult) ? Th.dipCreditMult(state) : 1;
    const Mg = masteryApi();
    const mgRep = (Mg && Mg.tradeRepMult) ? Mg.tradeRepMult(state) : 1;
    const mgCred = (Mg && Mg.tradeCreditMult) ? Mg.tradeCreditMult(state) : 1;
    const fm = (firstRepMult > 0) ? firstRepMult : 1;
    const rawRep = quest.reward.rep * (repMult+(mods.rep||0)) * dipRep * mgRep * fm;
    // 连乘可能把 172.5 算成 172.49999999999997，仅补偿浮点舍入误差。
    const rep = Math.max(1, Math.round(rawRep + Number.EPSILON * rawRep));
    const credits = Math.max(0, Math.round(quest.reward.credits * (creditMult+(mods.credits||0)+(globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"questCredits") || 0)) * dipCred * mgCred));
    const lp = Math.round(rep * (globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"questLp") || 0));
    return {rep,credits,lp};
  }
  function previewReward(state,factionId,q,m) {
    if(!m && q.mode!=="dispatch") m=bestAffinityMember(state,factionId);
    const a=m?.factionAffinity===factionId?m.affinity:null;
    const Mg = masteryApi();
    let firstMul = 1;
    if (Mg && Mg.tradePartnerMult) {
      const pm = Mg.tradePartnerMult(state);
      if (pm > 1) {
        const pending = Mg.isFirstOrderPending ? Mg.isFirstOrderPending(state, factionId, Date.now()) : true;
        if (pending) firstMul = pm;
      }
    }
    return quoteReward(state,q,a?.repMult||1,a?.creditMult||1,firstMul);
  }
  function grantAndRefresh(state,f,quest,repMult,creditMult) {
    const Mg = masteryApi();
    let firstMul = 1;
    if (Mg && Mg.claimFirstOrder) {
      // 无论长期合作是否激活都记录当日该势力首单；失败不调用本函数故不消耗
      const cl = Mg.claimFirstOrder(state, f.id, Date.now());
      if (cl && cl.bonus && Mg.tradePartnerMult) firstMul = Mg.tradePartnerMult(state);
    }
    const {rep,credits,lp}=quoteReward(state,quest,repMult,creditMult,firstMul);
    if(lp) state.res.lp=(state.res.lp||0)+lp;
    f.rep = factionRep(f) + rep;
    state.res.credits += credits;
    state.counters.delivered = (state.counters.delivered || 0) + 1;
    const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "diplomacyMission", 1);
    f.quests = f.quests.filter(x => x.id !== quest.id);
    // 势力声望变化后刷新精通来源（首次崇拜等），不再发旧精通点
    if (Mg && Mg.refresh) { try { Mg.refresh(state); } catch (e) { /* ignore */ } }
    // 人生志向（2026-12-15）：「指挥期间完成势力委托」归属驻守指挥塔者
    const NpcQ = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Npc : null;
    const TraitsQ = globalThis.window?.NSK?.Engine?.State?.Traits;
    const cmdQ = TraitsQ && TraitsQ.commander ? TraitsQ.commander(state) : null;
    if (NpcQ && NpcQ.recordQuest && cmdQ) NpcQ.recordQuest(state, cmdQ);
    return { rep, credits, lp };
  }

  // 交付「提交类」任务（囤够物品→缴纳）。memberId 可省：省略时自动取该势力最高亲和成员享受加成。
  //   ⚠️ 无冷却门禁：每 30 分钟只补 1 单的限制在「补单」侧，不在「交付」侧。
  function deliverQuest(state, factionId, questId, memberId) {
    const f = findFaction(state, factionId);
    if (!f) return { ok: false, err: "势力不存在" };
    const q = f.quests.find(x => x.id === questId);
    if (!q) return { ok: false, err: "任务不存在" };
    if (q.mode === "dispatch") return { ok: false, err: "这是派遣任务，需用「派遣」执行" };
    // 击杀任务：进度达标即可领取，不扣库存、不受冷却；声望只给任务份（战斗那份已由 applyKillRep 发过）。
    if (q.mode === "kill") {
      if (!killQuestReady(q)) return { ok: false, err: "击坠进度未完成" };
      const mk = memberId ? state.members.find(x => x.id === memberId) : bestAffinityMember(state, factionId);
      const am = (mk && mk.factionAffinity === factionId && mk.affinity) ? mk.affinity : { repMult: 1, creditMult: 1 };
      const got = grantAndRefresh(state, f, q, am.repMult, am.creditMult);
      return { ok: true, reward: got, affinity: !!(mk && mk.factionAffinity === factionId), kill: true };
    }
    if (questStockOf(state, q) < (Number(q.qty) || 1)) return { ok: false, err: "库存不足，无法交付" };
    if (!questSpendOf(state, q)) return { ok: false, err: "扣除失败，请重试" };
    const m = memberId ? state.members.find(x => x.id === memberId) : bestAffinityMember(state, factionId);
    const am = (m && m.factionAffinity === factionId && m.affinity) ? m.affinity : { repMult: 1, creditMult: 1 };
    const got = grantAndRefresh(state, f, q, am.repMult, am.creditMult);
    return { ok: true, reward: got, affinity: !!(m && m.factionAffinity === factionId) };
  }

  // 执行「派遣类」突发任务（玩家自选团员，掷一次骰判定成败，O(1)）
  function attemptMission(state, factionId, questId, memberId, atTime) {
    const f = findFaction(state, factionId);
    if (!f) return { ok: false, err: "势力不存在" };
    const q = f.quests.find(x => x.id === questId);
    if (!q) return { ok: false, err: "任务不存在" };
    if (q.mode !== "dispatch") return { ok: false, err: "这是缴纳任务，请用「交付」" };
    if (!memberId) return { ok: false, err: "需指定执行团员" };
    const m = state.members.find(x => x.id === memberId);
    if (!m || m.destroyed) return { ok: false, err: "团员不存在/已阵亡" };
    const chance = missionSuccessChance(m, q, state);
    // 单次确定性掷骰（种子含 rngSeed + questId + memberId，**不掺真实时间**）。
    //   ⚠️ 原来这里有 `^ Date.now()`，导致同一个任务同一个人点两次结果不同 ——
    //   那就没法做「接单时算好、离线到点揭晓」，而且失败可以无限重掷。去掉后结果可复现。
    let h = state.rngSeed >>> 0;
    for (const c of (questId + memberId)) h = (Math.imul(h, 0x9E3779B1) ^ c.charCodeAt(0)) >>> 0;
    const roll = Core.makeRng(h)();
    const success = roll < chance;
    let result;
    if (success) {
      const am = (m.factionAffinity === factionId && m.affinity) ? m.affinity : { repMult: 1, creditMult: 1 };
      const got = grantAndRefresh(state, f, q, am.repMult, am.creditMult);
      result = { ok: true, success: true, chance: chance, reward: got, affinity: !!(m.factionAffinity === factionId) };
      pushMissionReport(state, m.name + " 完成「" + q.title + "」", ["成功率 " + Math.round(chance * 100) + "%，掷骰 " + Math.round(roll * 100) + "% 通过，获得 💠" + got.credits + " · 声望 +" + got.rep + (am.repMult > 1 ? "（出身加成）" : "")]);
    } else {
      // 派遣失败即作废，不能通过重复点击或换人重试同一委托；与主动放弃一样，
      // 该势力进入一轮补单冷却，避免失败后立刻刷出替代单绕过委托节奏。
      const failedAt = now_(atTime);
      f.quests = f.quests.filter(x => x && x.id !== q.id);
      f.lastMissionAt = failedAt;
      state._dirty = true;
      const cooldownMs = missionCdMs(state);
      result = { ok: true, success: false, chance: chance, removed: true, cooldownMs: cooldownMs };
      pushMissionReport(state, m.name + " 折戟「" + q.title + "」", [
        "成功率 " + Math.round(chance * 100) + "%，掷骰 " + Math.round(roll * 100) + "% 未过。委托已失效，无收益；该势力 " + cooldownText(cooldownMs) + " 后补下一单。"
      ]);
    }
    return result;
  }

  function pushMissionReport(state, title, lines) {
    state.reports.unshift({ ts: Date.now(), title: title, lines: lines });
    if (state.reports.length > 30) state.reports.length = 30;
  }

  // 派生势力刷新专用 rng：种子基于 rngSeed + 势力 id + 该势力刷新次数（与 now/调用频率无关 → 在线离线 parity）
  function factionRng(state, f) {
    let idh = 0;
    const id = f.id || "";
    for (let i = 0; i < id.length; i++) idh = (idh * 31 + id.charCodeAt(i)) >>> 0;
    f.refreshCount = (f.refreshCount || 0) + 1;
    let s = (state.rngSeed ^ Math.imul(idh, 0x9E3779B1) ^ Math.imul(f.refreshCount, 0x85EBCA77)) >>> 0;
    return Core.makeRng(s);
  }

  // 旧存档的击杀悬赏曾把档位随机抽取；迁移到「目标舰级决定档位」后，
  // 同步修正尚未完成的旧委托档位与对应报酬，避免同一目标仍显示不同等级。
  function normalizeKillQuestTier(q, meta) {
    const F = Data && Data.Factions;
    if (!q || q.mode !== "kill" || !F || !F.killTierOfBand || !F.killRewardCreditsOf) return false;
    const band = Number(q.targetBand) || Number(q.band) || 1;
    const tier = F.killTierOfBand(band);
    const reward = q.reward || (q.reward = {});
    const credits = F.killRewardCreditsOf(band, tier, !!(meta && meta.killOnly), q.qty);
    const R = repApi();
    const rep = F.killRepOf ? F.killRepOf(tier, q.qty) : (R && R.repOfTier ? R.repOfTier(tier) : 10);
    let changed = false;
    if (q.difficulty !== tier) { q.difficulty = tier; changed = true; }
    if (Number(reward.credits) !== credits) { reward.credits = credits; changed = true; }
    if (Number(reward.rep) !== rep) { reward.rep = rep; changed = true; }
    return changed;
  }

  // 到期刷新任务板（rng 内部派生，不依赖调用频率 → 在线离线一致）
  //   2026-12-01 改累积口径：每 30 分钟补 1 单，最多囤到 boardCap 单。
  //   与旧版「每 6 小时整板重掷」的区别：旧版会把你没接的单直接冲掉，且交掉即补 = 无限刷；
  //   新版只增不减，板满即停（板满期间时间不累积，否则取走一单能瞬间补满）。
  //   静默集群 questGiver:false，永远不发任务，active 只保留空板。
  function refreshFactions(state, now) {
    const R = repApi();
    const cd = missionCdMs(state);
    let ceil = null;   // 全团技能上限：整轮只算一次（9 家共用同一权重语境）
    let cap = 0;
    for (const f of state.factions) {
      const meta = Data.Factions.factionById(f.id);
      if (!meta || meta.questGiver === false) { f.quests = []; continue; }
      if (!Array.isArray(f.quests)) f.quests = [];
      for (const q of f.quests) if (normalizeKillQuestTier(q, meta)) state._dirty = true;
      if (!cap) cap = boardCap(state);
      if (ceil === null) ceil = bestSkillLv(state);
      const gate = highestShipClass(state);
      // 船单/装备单可造白名单：整轮只算一次（同一次 refresh 内场上资产不变）。
      const shipAllow = buildableShipIds(state);
      const equipAllow = buildableEquipIds(state);
      const boostAllow = buildableBoosterIds(state);
      const resAllow = buildableResourceIds(state);
      // 首次（新档 / 老档迁移后 lastMissionAt 为 0）：把起点推到「刚好可以补一单」，即刻补满。
      if (!(Number(f.lastMissionAt) > 0)) f.lastMissionAt = now - cd;
      let guard = 0;
      while (f.quests.length < cap && (now - (Number(f.lastMissionAt) || 0)) >= cd && guard++ < 32) {
        f.quests.push(Data.Factions.generateQuest(factionRng(state, f), meta, state.base.bodyLevel + 1, ceil, gate, shipAllow, equipAllow, boostAllow, resAllow));
        f.lastMissionAt = (Number(f.lastMissionAt) || 0) + cd;
      }
      // 板满：把计时器贴到当前时刻，杜绝「离线攒了 8 小时 → 取走一单立刻补满」的无限存货。
      if (f.quests.length >= cap && (now - (Number(f.lastMissionAt) || 0)) >= cd) f.lastMissionAt = now;
    }
  }

  return {
    previewReward, deliverQuest, attemptMission, missionSuccessChance, missionSkillTarget, refreshFactions,
    findFaction, cooldownLeft, cooldownText, factionRep, boardCap, applyKillRep,
    missionCdMs,
    ensureQuestRefresh, questRefreshUsed, questRefreshRemaining, rerollFaction, rerollPreview,
    questStockOf, questSpendOf,
    highestShipClass, buildableShipIds, buildableEquipIds, buildableBoosterIds, buildableResourceIds, recordKillProgress, killQuestReady, abandonQuest,
    questKeptOnReroll,
  };
});
