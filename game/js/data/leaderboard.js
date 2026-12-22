// ================================================================
// 深空星疆 —— Data.Leaderboard：军团技能排行榜数据层（只读，2026-12-22）
// 参考 1 代 deep-space-idle/js/data/leaderboard.js「标准服技能排行榜」移植：
//   · 单项榜 skill:<id> —— 12 项技能各一榜
//   · 聚合榜 total / combat.total / production.total / gathering.total / research.total
// 本作口径（与 1 代差异）：1 代技能挂在单一角色 state.skills 上；本作技能挂在团员身上
//   （state.members[].skills[key] = 累计经验 xp 累加器），玩家维度 = 军团：
//   · 单项榜分数 = 全体在役团员（!destroyed）该技能累计经验之和
//   · 聚合榜分数 = 对应分类技能分数之和
//   · 等级 = 由总经验按本作技能曲线反推（与 state.js skillLevel 同式）
// 设计纪律：只读——不写 state、不建定时器、不接平台 SDK、不触 TapTap/Steam。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Leaderboard = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Leaderboard = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 12 项技能：id 与 state.js SKILL_KEYS / app.js SKILL_CN 一致；分类供聚合榜用。
  const SKILLS = [
    { id: "mining",       name: "采矿",     category: "gathering" },
    { id: "gas",          name: "采气",     category: "gathering" },
    { id: "archaeology",  name: "考古",     category: "gathering" },
    { id: "refine",       name: "冶炼",     category: "production" },
    { id: "manufacture",  name: "制造",     category: "production" },
    { id: "research",     name: "科研",     category: "research" },
    { id: "combatLaser",  name: "激光",     category: "combat" },
    { id: "combatTurret", name: "炮台",     category: "combat" },
    { id: "missile",      name: "导弹",     category: "combat" },
    { id: "defense",      name: "防御",     category: "combat" },
    { id: "capacitor",    name: "电容管理", category: "combat" },
    { id: "piloting",     name: "驾驶",     category: "combat" },
  ];

  // 聚合榜（固定，不替代任何单项榜）。名称与 TapTap 后台已建榜一致。
  const AGGREGATE_BOARDS = [
    { boardId: "total",            name: "综合总经验", category: null },
    { boardId: "combat.total",     name: "战斗总经验", category: "combat" },
    { boardId: "production.total", name: "生产总经验", category: "production" },
    { boardId: "gathering.total",  name: "采集总经验", category: "gathering" },
    { boardId: "research.total",   name: "科研总经验", category: "research" },
  ];

  function playerNameOf(state) {
    return (state && typeof state.legionName === "string" && state.legionName) ? state.legionName : "指挥官";
  }

  // 在役团员（与成就统计同口径：阵亡成员不计）
  function aliveMembers(state) {
    const ms = (state && state.members) || [];
    const out = [];
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      if (m && !m.destroyed) out.push(m);
    }
    return out;
  }

  // 某技能经验 = 全体在役团员该技能 xp 之和（防御性读取）
  function skillXpOf(state, skillId) {
    const ms = aliveMembers(state);
    let total = 0;
    for (let i = 0; i < ms.length; i++) {
      const sk = ms[i].skills;
      const v = sk ? sk[skillId] : 0;
      if (typeof v === "number" && isFinite(v) && v > 0) total += v;
    }
    return total;
  }

  // 等级反推：与 state.js skillLevel 同式（1 + floor(log(x/1000+1)/log(1.1))）
  function levelOfXp(xp) {
    const x = Number(xp) || 0;
    if (x <= 0) return 1;
    return 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }

  function readUpdatedAt(state) {
    if (state && typeof state === "object") {
      if (typeof state.lastSeen === "number" && isFinite(state.lastSeen)) return state.lastSeen;
    }
    return null;
  }

  function makeEntry(boardId, name, score, updatedAt, state) {
    const s = Math.floor(Number(score) || 0);
    return {
      boardId: boardId,
      name: name,
      playerName: playerNameOf(state),
      score: s,
      level: levelOfXp(s),
      xp: s,
      updatedAt: updatedAt,
      platformGroup: "standard",
    };
  }

  function getLeaderboardDefinitions(state) {
    const single = SKILLS.map(function (s) {
      return { boardId: "skill:" + s.id, name: s.name, type: "single", skillId: s.id, category: s.category };
    });
    const agg = AGGREGATE_BOARDS.map(function (ab) {
      return { boardId: ab.boardId, name: ab.name, type: "aggregate", category: ab.category };
    });
    return single.concat(agg);
  }

  function getLeaderboardScore(state, boardId) {
    if (!boardId) return null;
    const updatedAt = readUpdatedAt(state);
    for (let i = 0; i < AGGREGATE_BOARDS.length; i++) {
      const ab = AGGREGATE_BOARDS[i];
      if (ab.boardId !== boardId) continue;
      let total = 0;
      for (let j = 0; j < SKILLS.length; j++) {
        if (!ab.category || SKILLS[j].category === ab.category) total += skillXpOf(state, SKILLS[j].id);
      }
      return makeEntry(ab.boardId, ab.name, total, updatedAt, state);
    }
    if (boardId.indexOf("skill:") === 0) {
      const sid = boardId.slice(6);
      let reg = null;
      for (let k = 0; k < SKILLS.length; k++) if (SKILLS[k].id === sid) { reg = SKILLS[k]; break; }
      if (!reg) return null;
      return makeEntry(boardId, reg.name, skillXpOf(state, sid), updatedAt, state);
    }
    return null;
  }

  function getLeaderboardSnapshot(state) {
    const defs = getLeaderboardDefinitions(state);
    const out = [];
    for (let i = 0; i < defs.length; i++) {
      const e = getLeaderboardScore(state, defs[i].boardId);
      if (e) out.push(e);
    }
    return out;
  }

  return {
    SKILLS: SKILLS,
    AGGREGATE_BOARDS: AGGREGATE_BOARDS,
    playerNameOf: playerNameOf,
    levelOfXp: levelOfXp,
    getLeaderboardDefinitions: getLeaderboardDefinitions,
    getLeaderboardScore: getLeaderboardScore,
    getLeaderboardSnapshot: getLeaderboardSnapshot,
  };
});
