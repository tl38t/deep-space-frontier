// ================================================================
// 深空星疆 —— Engine.Recruit：招募中心（候选市场）
// ----------------------------------------------------------------
// 机制对齐 EVE-IDLE 军团招募市场（用户 2026-10-25 拍板）：
//   · 每批 3 名候选人；
//   · 4 小时自然刷新（免费，并清零两条换批轨道的次数）；
//   · 「换一批」双轨计价、各自独立计数、×2 无上限（2026-12-08 定稿）：
//     星币轨 5,000×2^n / 功勋轨 100×2^n，两条轨道互不影响，按玩家选择扣其一；
//   · 招募候选按「名册序号」收一次性签约费（2026-12-08 定稿，见 RECRUIT_BASE_CREDITS）：
//     星币前 3 位免费、第 4 位 5,000 起每多一位 ×1.5（第 20 位 3,284,204）；
//     功勋第 6 位起 500 起每多一位 ×1.3（第 20 位 19,687）；不看技能。
//   · 招募界面确认激励视频完整播放后调用免费换批。
// 候选 = Engine.State.makeMember 产出的完整成员对象，仅暂存于 state.recruit.candidates，
// 招募时整体移入 state.members（零额外拷贝，字段权威）。
// 无 DOM 依赖，Node 探针可 require（双环境 UMD 命名空间）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Recruit = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Recruit = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // —— 标定常量（2026-12-07 用户定稿）——
  const REFRESH_MS = 4 * 3600 * 1000;   // 候选人自然刷新周期（4 小时）
  const APK_FREE_REROLLS_PER_CYCLE = 10;
  const BATCH = 3;                        // 每批候选人数
  const LEGEND_PITY_DEFAULT = 30;         // 未加载招募配置时的离线兜底值
  const LEGEND_SOFT_START_DEFAULT = 13;
  // 换一批（手动刷新）费用：用户 2026-12-08 定稿 —— 双轨、各自独立计数、×2 无上限。
  //   · 星币轨：5,000 × 2^c1，c1 = 本周期内「用星币换批」的次数；
  //   · 功勋轨：100   × 2^c2，c2 = 本周期内「用功勋换批」的次数；
  //   · 两条轨道互不影响：用星币换不涨价功勋轨，反之亦然；两轨都只被 4h 自然刷新清零。
  //   · 无封顶（旧 ×16 封顶已废）—— 换批是「主动买信息」，越换越贵直至玩家自行停手。
  //   ⚠️ 旧档只有单个 rerollCount，迁移时并入星币轨、功勋轨归零（次轮自然刷新后一致）。
  const REROLL_BASE_CREDITS = 5000;       // 星币轨基础费（1 代换批基础 = 1 个招募档）
  const REROLL_BASE_LP = 100;             // 功勋轨基础费
  const REROLL_GROWTH = 2;                // 两轨共用倍率，无上限
  const REROLL_MAX_MULT = Infinity;       // 兼容旧引用：无封顶（保留导出名，值改 Infinity）
  const ROSTER_CAP = 25;                  // 名册上限（2027-01-01 用户拍板：20→25）
  // #82（2027-01-01）：借入团员（m.rented，租借 1 小时）不占名册上限、不计签约费序号——
  // 与工资模块口径一致（wage.js 对 rented 全程 !m.rented 豁免）。唯一出口，禁止再手写 members.length。
  function rosterOccupancy(state) {
    return ((state && Array.isArray(state.members)) ? state.members.filter(m => !m || !m.rented).length : 0);
  }
  // 招募签约费（用户 2026-12-08 定稿）：按「招募后在名册的序号」递增，与技能无关，双轨计价。
  //   · 星币：序号 ≤ 3 免费（与工资 FREE_SLOTS 同口径，开局 3 人零成本）；
  //           第 4 位起 5,000，每多 1 位 ×1.5；
  //           第 20 位（名册上限）= 5000 × 1.5^16 = 3,284,204；4→20 位累计 9,842,614。
  //   · 功勋：序号 ≤ 5 不收；第 6 位起 500 LP，每多 1 位 ×1.3；
  //           第 20 位 = 500 × 1.3^14 = 19,687；6→20 位累计 83,643。
  //   ⚠️ 一次性闭式取整（round(base × growth^(n-offset))），禁逐级取整后连乘 —— 会漂移。
  //   ⚠️ 锚点是「当前名册人数」：解雇后人数下降价格会回落，但已付的签约费是沉没成本，
  //      解雇再招必然亏，不构成刷价漏洞（用户 2026-12-07 选定此口径）。
  const RECRUIT_BASE_CREDITS = 5000;      // 第 4 位的星币签约费
  const RECRUIT_GROWTH = 1.5;             // 星币每多 1 位翻 1.5 倍
  const RECRUIT_FREE_SLOTS = 3;           // 前 3 位星币免费（与 Wage.FREE_SLOTS 同口径）
  const RECRUIT_LP_BASE = 500;            // 第 6 位的功勋签约费
  const RECRUIT_LP_GROWTH = 1.3;          // 功勋每多 1 位翻 1.3 倍
  const RECRUIT_LP_START_SEQ = 6;         // 功勋从第 6 位开始收
  // 招募后名册序号（1-based）= 现有在册人数（借入团员不计）+ 1。
  function recruitSeqOf(state) {
    return (rosterOccupancy(state) + 1);
  }
  function _Mastery() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
  }
  function priceOf(state, m) {
    const seq = recruitSeqOf(state);
    const free = seq <= RECRUIT_FREE_SLOTS;
    const M = _Mastery();
    const pm = (M && M.recruitPriceMult) ? M.recruitPriceMult(state) : 1;   // 军团管理·招募渠道（仅签约费；刷新不乘）
    let credits = free
      ? 0
      : Math.round(RECRUIT_BASE_CREDITS * Math.pow(RECRUIT_GROWTH, seq - RECRUIT_FREE_SLOTS - 1));
    let lp = seq < RECRUIT_LP_START_SEQ
      ? 0
      : Math.round(RECRUIT_LP_BASE * Math.pow(RECRUIT_LP_GROWTH, seq - RECRUIT_LP_START_SEQ));
    if (pm !== 1) {
      credits = credits > 0 ? Math.max(1, Math.round(credits * pm)) : 0;
      lp = lp > 0 ? Math.max(1, Math.round(lp * pm)) : 0;
    }
    return { credits: credits, lp: lp, seq: seq, free: free };
  }

  function _Core() { return (typeof window !== "undefined" ? window.NSK.Core : null); }
  function _State() { return (typeof window !== "undefined" ? window.NSK.Engine.State : null); }

  // 候选生成专用 rng：由存档 rngSeed + 单调计数器派生，保证在线/离线一致且每次换批不重复序列。
  function genRng(state) {
    const c = (state.recruit.genCounter = (state.recruit.genCounter || 0) + 1);
    const seed = ((state.rngSeed >>> 0) ^ Math.imul(c >>> 0, 0x9E3779B1)) >>> 0;
    const core = _Core();
    return core ? core.makeRng(seed) : Math.random;
  }

  function legendPitySettingsOf(Data) {
    let D = Data;
    if (!D && typeof window !== "undefined" && window.NSK && window.NSK.Data) D = window.NSK.Data;
    const cfg = D && D.Mastery || {};
    const maxRaw = Math.floor(Number(cfg.legendPityMax));
    const max = Number.isFinite(maxRaw) && maxRaw >= 1 ? maxRaw : LEGEND_PITY_DEFAULT;
    const startRaw = Math.floor(Number(cfg.legendPitySoftStart));
    const softStart = Number.isFinite(startRaw) ? Math.max(1, Math.min(max, startRaw)) : LEGEND_SOFT_START_DEFAULT;
    return { max: max, softStart: softStart };
  }
  function legendChanceOf(count, baseRate, settings) {
    const max = Math.max(1, Number(settings && settings.max) || LEGEND_PITY_DEFAULT);
    const start = Math.max(1, Math.min(max, Number(settings && settings.softStart) || LEGEND_SOFT_START_DEFAULT));
    const pull = Math.max(1, Math.floor(Number(count) || 0) + 1);
    const base = Math.max(0, Math.min(1, Number(baseRate) || 0));
    if (pull < start) return base;
    const rampSize = Math.max(1, max - start + 1);
    const rampStep = Math.min(rampSize, pull - start + 1);
    return Math.min(1, base + (1 - base) * rampStep / rampSize);
  }
  function legendPityCountOf(state, max) {
    const R = state.recruit || (state.recruit = {});
    const n = Math.floor(Number(R.legendPityCount) || 0);
    R.legendPityCount = Math.max(0, Math.min(Math.max(1, max || LEGEND_PITY_DEFAULT) - 1, n));
    return R.legendPityCount;
  }
  function recordLegendCandidate(state, rank, max) {
    const limit = Math.max(1, max || LEGEND_PITY_DEFAULT);
    state.recruit.legendPityCount = rank >= 4 ? 0 : Math.min(limit - 1, legendPityCountOf(state, limit) + 1);
  }

  function generateBatch(state, Data, count) {
    const n = count || BATCH;
    const St = _State();
    if (!St || !St.makeMember) return [];
    const out = [];
    const pitySettings = legendPitySettingsOf(Data);
    // 名册 + 本批已生成候选 一起参与去重（makeMember 会把新名字就地推进这个数组）
    const used = (state.members || []).map(m => m.name);
    // 台词去重（2026-12-15）：名册与当前候选已用台词一并带入，同批 3 人之间也互不重复
    const usedLines = [];
    for (const m of state.members || []) if (m && m.lineId) usedLines.push(m.lineId);
    if (state.recruit && Array.isArray(state.recruit.candidates)) {
      for (const c of state.recruit.candidates) if (c && c.lineId) usedLines.push(c.lineId);
    }
    for (let i = 0; i < n; i++) {
      // makeMember 生成完整成员对象（id/技能/出身/词条/舰船/人生志向/潜能/台词），仅暂存候选，不进名册
      const legendChance = legendChanceOf(legendPityCountOf(state, pitySettings.max), 0.01, pitySettings);
      const member = St.makeMember(Data, genRng(state), state.base.nodeId, used, state, null, usedLines,
        { legendChance: legendChance });
      out.push(member);
      recordLegendCandidate(state, member && member.profile ? member.profile.rank : 0, pitySettings.max);
    }
    return out;
  }

  // 旧档/新档补默认招募状态；若尚无候选则立即生成一批（避免玩家空等一个周期）。
  function ensureRecruitState(state, Data, now) {
    if (!state) return null;
    if (!state.recruit || typeof state.recruit !== "object") {
      state.recruit = { candidates: [], rerollCreditsCount: 0, rerollLpCount: 0, nextFreeAt: now + REFRESH_MS, genCounter: 0, lastRefreshAt: now };
    }
    const R = state.recruit;
    if (!Array.isArray(R.candidates)) R.candidates = [];
    // 新保底字段；旧档首次读到时从 0 开始，之后跨刷新和各类换批累计。
    legendPityCountOf(state, legendPitySettingsOf(Data).max);
    // 双轨计数迁移（2026-12-08）：老档只有 rerollCount → 并入星币轨，功勋轨从 0 起。
    if (typeof R.rerollCreditsCount !== "number") {
      R.rerollCreditsCount = Math.max(0, Math.floor(R.rerollCount || 0));
    }
    if (typeof R.rerollLpCount !== "number") R.rerollLpCount = 0;
    R.rerollCount = R.rerollCreditsCount;   // 旧字段镜像（保留兼容读法）
    if (typeof R.nextFreeAt !== "number") R.nextFreeAt = now + REFRESH_MS;
    if (typeof R.apkFreeRerollCycleAt !== "number") R.apkFreeRerollCycleAt = R.nextFreeAt;
    if (R.apkFreeRerollCycleAt !== R.nextFreeAt) {
      R.apkFreeRerollCycleAt = R.nextFreeAt;
      R.apkFreeRerollsRemaining = APK_FREE_REROLLS_PER_CYCLE;
    }
    if (typeof R.apkFreeRerollsRemaining !== "number") R.apkFreeRerollsRemaining = APK_FREE_REROLLS_PER_CYCLE;
    if (typeof R.genCounter !== "number") R.genCounter = 0;
    if (typeof R.lastRefreshAt !== "number") R.lastRefreshAt = now;
    if (R.candidates.length === 0) {
      R.candidates = generateBatch(state, Data, BATCH);
      R.lastRefreshAt = now;
    }
    return R;
  }

  // 换批费用（双轨、各自独立计数、×2 无上限）。
  //   n = 该轨道本周期内已换批次数；base × 2^n，不封顶。
  function rerollCostOf(base, n) {
    const c = Math.max(0, Math.floor(n || 0));
    return Math.round(base * Math.pow(REROLL_GROWTH, c));
  }
  function rerollCostCredits(n) { return rerollCostOf(REROLL_BASE_CREDITS, n); }
  function rerollCostLp(n) { return rerollCostOf(REROLL_BASE_LP, n); }
  // 兼容旧调用点：单值签名默认走星币轨。
  function rerollCost(rerollCount) { return rerollCostCredits(rerollCount); }

  // 军团管理·人才猎头：自然刷新追加 1 名候选（普通候选不减少）。基础品质为稀有85%/史诗13%/传奇2%
  //   （rank 2/3/4），与普通招募候选共用 30 名保底，第 13 名起提高传奇概率。
  function generateHunterCandidate(state, Data) {
    const St = _State();
    if (!St || !St.makeMember) return null;
    const used = (state.members || []).map(m => m.name);
    const usedLines = [];
    for (const m of state.members || []) if (m && m.lineId) usedLines.push(m.lineId);
    if (state.recruit && Array.isArray(state.recruit.candidates)) {
      for (const c of state.recruit.candidates) {
        if (!c) continue;
        if (c.name) used.push(c.name);
        if (c.lineId) usedLines.push(c.lineId);
      }
    }
    // 品质先摇（同一确定性序列，读档不重掷）
    const qr = genRng(state)();
    const pitySettings = legendPitySettingsOf(Data);
    const pityCount = legendPityCountOf(state, pitySettings.max);
    const legendChance = legendChanceOf(pityCount, 0.02, pitySettings);
    const rareEnd = (1 - legendChance) * 85 / 98;
    const rank = qr < rareEnd ? 2 : qr < 1 - legendChance ? 3 : 4;
    const member = St.makeMember(Data, genRng(state), state.base.nodeId, used, state, null, usedLines, { rank: rank });
    member.recruitSource = "hunter";
    recordLegendCandidate(state, rank, pitySettings.max);
    return member;
  }

  // 4 小时自然刷新：到期则重摇一批 + 清零两条轨道的次数 + 重排计时器。
  function refreshDue(state, Data, now) {
    const R = ensureRecruitState(state, Data, now);
    if (now >= R.nextFreeAt) {
      R.candidates = generateBatch(state, Data, BATCH);
      const M = _Mastery();
      if (M && M.hunterActive && M.hunterActive(state)) {
        const extra = generateHunterCandidate(state, Data);
        if (extra) R.candidates.push(extra);
      }
      R.rerollCreditsCount = 0;
      R.rerollLpCount = 0;
      R.rerollCount = 0;
      R.nextFreeAt = now + REFRESH_MS;
      R.apkFreeRerollCycleAt = R.nextFreeAt;
      R.apkFreeRerollsRemaining = APK_FREE_REROLLS_PER_CYCLE;
      R.lastRefreshAt = now;
      return true;
    }
    return false;
  }

  // 手动换一批：按 opts.pay（"credits" 缺省 / "lp"）扣对应资源 → 重摇 → 该轨计数 +1。
  //   opts.free（广告位）免扣费、两轨计数都不加（免费途径不该涨价）。
  function reroll(state, Data, now, opts) {
    opts = opts || {};
    const R = ensureRecruitState(state, Data, now);
    const pay = opts.pay === "lp" ? "lp" : "credits";
    if (!opts.free) {
      if (pay === "lp") {
        const cost = rerollCostLp(R.rerollLpCount);
        const have = (state.res && state.res.lp) || 0;
        if (have < cost) return { ok: false, reason: "insufficient", pay: pay, cost: cost, have: have };
        state.res.lp = have - cost;
      } else {
        const cost = rerollCostCredits(R.rerollCreditsCount);
        const have = (state.res && state.res.credits) || 0;
        if (have < cost) return { ok: false, reason: "insufficient", pay: pay, cost: cost, have: have };
        state.res.credits = have - cost;
      }
    }
    R.candidates = generateBatch(state, Data, BATCH);
    if (!opts.free) {
      if (pay === "lp") R.rerollLpCount += 1;
      else R.rerollCreditsCount += 1;
      R.rerollCount = R.rerollCreditsCount;   // 旧字段镜像
    }
    R.lastRefreshAt = now;
    return { ok: true, free: !!opts.free, pay: pay };
  }

  // APK 每个自然 4 小时周期有 10 次免费换批；计数随存档码互通，计时仍是现实时间。
  function rerollApkFree(state, Data, now) {
    const R = ensureRecruitState(state, Data, now);
    if (now >= R.nextFreeAt) refreshDue(state, Data, now);
    if (R.apkFreeRerollCycleAt !== R.nextFreeAt) {
      R.apkFreeRerollCycleAt = R.nextFreeAt;
      R.apkFreeRerollsRemaining = APK_FREE_REROLLS_PER_CYCLE;
    }
    if (R.apkFreeRerollsRemaining <= 0)
      return { ok: false, reason: "quota", remaining: 0, resetAt: R.nextFreeAt };
    R.apkFreeRerollsRemaining -= 1;
    R.candidates = generateBatch(state, Data, BATCH);
    R.lastRefreshAt = now;
    state._dirty = true;
    return { ok: true, free: true, remaining: R.apkFreeRerollsRemaining, resetAt: R.nextFreeAt };
  }

  // 招募一名候选：按名册序号扣 星币 + 功勋，写入名册、移出候选。
  function recruit(state, candidateId) {
    const R = state.recruit;
    if (!R || !Array.isArray(R.candidates)) return { ok: false, reason: "no-recruit-state" };
    if (rosterOccupancy(state) >= ROSTER_CAP) return { ok: false, reason: "roster-full" };
    const idx = R.candidates.findIndex(c => c && c.id === candidateId);
    if (idx < 0) return { ok: false, reason: "candidate-not-found" };
    const m = R.candidates[idx];
    const price = priceOf(state, m);
    const haveC = (state.res && state.res.credits) || 0;
    const haveLp = (state.res && state.res.lp) || 0;
    if (haveC < price.credits || haveLp < price.lp) {
      return {
        ok: false, reason: "insufficient", price: price,
        lack: { credits: haveC < price.credits, lp: haveLp < price.lp },
        have: { credits: haveC, lp: haveLp },
      };
    }
    state.res.credits = haveC - price.credits;
    if (price.lp > 0) state.res.lp = haveLp - price.lp;
    state.members.push(m);
    R.candidates.splice(idx, 1);
    state.counters = state.counters || {};
    state.counters.recruited = (state.counters.recruited || 0) + 1;
    return { ok: true, member: m, price: price };
  }

  // 供 UI 读取的快照（不修改 state）。
  function getState(state) {
    const R = state.recruit || {};
    const pitySettings = legendPitySettingsOf();
    const pityMax = pitySettings.max;
    const pityCount = Math.max(0, Math.min(pityMax - 1, Math.floor(Number(R.legendPityCount) || 0)));
    const c1 = Math.max(0, Math.floor(R.rerollCreditsCount || 0));
    const c2 = Math.max(0, Math.floor(R.rerollLpCount || 0));
    const costCredits = rerollCostCredits(c1);
    const costLp = rerollCostLp(c2);
    const haveC = (state.res && state.res.credits) || 0;
    const haveLp = (state.res && state.res.lp) || 0;
    return {
      candidates: R.candidates || [],
      legendPityCount: pityCount,
      legendPityMax: pityMax,
      legendPitySoftStart: pitySettings.softStart,
      nextLegendRateNormal: legendChanceOf(pityCount, 0.01, pitySettings),
      nextLegendRateHunter: legendChanceOf(pityCount, 0.02, pitySettings),
      hasLegendaryCandidate: (R.candidates || []).some(c => c && c.profile && c.profile.rank >= 4),
      rerollCreditsCount: c1,
      rerollLpCount: c2,
      nextFreeAt: R.nextFreeAt || 0,
      apkFreeRerollsRemaining: Math.max(0, Math.floor(Number(R.apkFreeRerollsRemaining) || 0)),
      // 双轨换批（2026-12-08）：两条曲线各自独立、各自可能付不起。
      costCredits: costCredits,
      costLp: costLp,
      multCredits: Math.pow(REROLL_GROWTH, c1),
      multLp: Math.pow(REROLL_GROWTH, c2),
      canAffordCredits: haveC >= costCredits,
      canAffordLp: haveLp >= costLp,
      // 兼容旧读法
      cost: costCredits,
      mult: Math.pow(REROLL_GROWTH, c1),
      canAfford: haveC >= costCredits,
      rosterFull: rosterOccupancy(state) >= ROSTER_CAP,
      rosterCount: state.members.length,
      rosterCap: ROSTER_CAP,
      prices: (R.candidates || []).map(c => priceOf(state, c)),  // 与 candidates 同序，供 UI 显示招募价
    };
  }

  return {
    REFRESH_MS, BATCH, ROSTER_CAP, rosterOccupancy,
    REROLL_BASE_CREDITS, REROLL_BASE_LP, REROLL_GROWTH, REROLL_MAX_MULT,
    RECRUIT_BASE_CREDITS, RECRUIT_GROWTH, RECRUIT_FREE_SLOTS,
    RECRUIT_LP_BASE, RECRUIT_LP_GROWTH, RECRUIT_LP_START_SEQ,
    APK_FREE_REROLLS_PER_CYCLE,
    ensureRecruitState, refreshDue, reroll, rerollApkFree, recruit, getState, generateBatch, generateHunterCandidate,
    rerollCost, rerollCostCredits, rerollCostLp,
    recruitSeqOf, priceOf,
  };
});
