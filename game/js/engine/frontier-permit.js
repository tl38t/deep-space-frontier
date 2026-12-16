// ================================================================
// 深空星疆 —— Engine.FrontierPermit：友善声望后的低安准入任务链
// 四项依次考察专业团员、Band 2 死亡空间、采矿/采气制造与资金准备。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.FrontierPermit = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.FrontierPermit = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CHAIN_VERSION = 2;
  const SKILL_TARGET = 40;
  const BOOSTER_EACH = 50;
  const LICENSE_FEE = 500000;
  const PROFESSIONAL_SKILLS = {
    mining: "采矿", gas: "采气", archaeology: "考古", manufacture: "制造",
  };

  function reputationOf(state) {
    const f = (state && Array.isArray(state.factions))
      ? state.factions.find(x => x && x.id === "federation") : null;
    return Math.floor(Number(f && f.rep) || 0);
  }

  function isFriendly(state) {
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const R = D && D.Reputation;
    return R && R.signOf ? R.signOf(reputationOf(state)) >= 1 : reputationOf(state) >= 600;
  }

  function raw(state) {
    if (!state || typeof state !== "object") return null;
    if (!state.frontierPermit || typeof state.frontierPermit !== "object"
        || Array.isArray(state.frontierPermit) || Number(state.frontierPermit.v) !== CHAIN_VERSION) {
      // 旧的两项目标版本不等于新许可链的完成记录；从第 1 项重新开始。
      state.frontierPermit = {
        v: CHAIN_VERSION, accepted: false, currentStep: 0,
        boostersDelivered: false, feePaid: false, unlocked: false,
      };
    }
    const p = state.frontierPermit;
    p.accepted = p.accepted === true;
    p.currentStep = Math.max(0, Math.min(5, Math.floor(Number(p.currentStep) || 0)));
    p.boostersDelivered = p.boostersDelivered === true;
    p.feePaid = p.feePaid === true;
    p.unlocked = p.unlocked === true;
    if (p.unlocked) { p.accepted = true; p.currentStep = 5; }
    return p;
  }

  function skillLevel(xp) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    if (E && E.Settle && E.Settle.levelOf) return E.Settle.levelOf(Number(xp) || 0);
    const x = Number(xp) || 0;
    return x <= 0 ? 1 : 1 + Math.floor(Math.log(x / 1000 + 1) / Math.log(1.1));
  }

  function professionalCoverage(state) {
    const members = state && Array.isArray(state.members) ? state.members : [];
    const covered = [];
    for (const key of Object.keys(PROFESSIONAL_SKILLS)) {
      const m = members.find(x => x && !x.destroyed && skillLevel(x.skills && x.skills[key]) >= SKILL_TARGET);
      if (m) covered.push({ key: key, skill: PROFESSIONAL_SKILLS[key], member: m.name || "团员", level: skillLevel(m.skills && m.skills[key]) });
    }
    return covered;
  }

  function hasQualifiedTeam(state) {
    return professionalCoverage(state).length === Object.keys(PROFESSIONAL_SKILLS).length;
  }

  function hasBand2Clear(state) {
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const sites = D && D.DeathSpace && Array.isArray(D.DeathSpace.SITES) ? D.DeathSpace.SITES : [];
    const clears = state && state.dsClears || {};
    return sites.some(site => site && Number(site.band) === 2 && Number(clears[site.id]) > 0);
  }

  function boosterItems() {
    return (typeof window !== "undefined" && window.BOOSTER_ITEMS && typeof window.BOOSTER_ITEMS === "object")
      ? Object.keys(window.BOOSTER_ITEMS).map(k => window.BOOSTER_ITEMS[k]) : [];
  }

  function boosterCount(state, category) {
    const res = state && state.res || {};
    return boosterItems().filter(item => item && item.category === category).reduce((sum, item) => {
      const key = item.itemId || (item.id ? "booster:" + item.id : "");
      return sum + (key ? Math.max(0, Number(res[key]) || 0) : 0);
    }, 0);
  }

  function consumeBoosters(state, category, qty) {
    const res = state.res || (state.res = {});
    const order = { n: 0, r: 1, l: 2 };
    const items = boosterItems().filter(item => item && item.category === category)
      .sort((a, b) => (order[a.quality] || 0) - (order[b.quality] || 0));
    let remaining = qty;
    for (const item of items) {
      const key = item.itemId || (item.id ? "booster:" + item.id : "");
      if (!key) continue;
      const have = Math.max(0, Number(res[key]) || 0);
      const take = Math.min(have, remaining);
      if (take) { res[key] = have - take; remaining -= take; }
      if (!remaining) break;
    }
    return remaining === 0;
  }

  function syncMap(state, p) {
    const map = state && state.starMap;
    if (!map || !Array.isArray(map.regions) || !Array.isArray(map.nodes)) return;
    const byId = new Map();
    for (const r of map.regions) {
      if (!r) continue;
      r.trialOpen = Number(r.stage) <= 1 || (Number(r.stage) === 2 && p.unlocked)
        || (Number(r.stage) === 3 && p.unlocked && !!(state.deepSpacePermit && state.deepSpacePermit.unlocked));
      byId.set(r.id, r);
    }
    for (const n of map.nodes) {
      const region = n && byId.get(n.region);
      if (region) n.trialOpen = region.trialOpen !== false;
    }
  }

  function reportClearance(state) {
    if (!Array.isArray(state.reports)) state.reports = [];
    state.reports.unshift({ ts: Date.now(), title: "拓荒许可 · 低安航路准入", lines: [
      "专业团员评估、Band 2 死亡空间实战、采矿与采气物资验收均已通过。",
      "500,000 星币审查费已缴清，联邦拓殖公社正式签发低安通行许可。",
      "低安星域（安等 0.4–0.3）现已开放；0.0 星域仍需后续许可。",
    ] });
    if (state.reports.length > 30) state.reports.length = 30;
  }

  function sync(state) {
    const p = raw(state);
    if (!p) return null;
    if (p.accepted && !p.unlocked) {
      let advanced = true;
      let changed = false;
      while (advanced) {
        advanced = false;
        if (p.currentStep === 1 && hasQualifiedTeam(state)) { p.currentStep = 2; advanced = true; changed = true; }
        else if (p.currentStep === 2 && hasBand2Clear(state)) { p.currentStep = 3; advanced = true; changed = true; }
        else if (p.currentStep === 3 && p.boostersDelivered) { p.currentStep = 4; advanced = true; changed = true; }
        else if (p.currentStep === 4 && p.feePaid) {
          p.currentStep = 5;
          p.unlocked = true;
          reportClearance(state);
          { const _MgF = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
            if (_MgF && _MgF.refresh) { try { _MgF.refresh(state); } catch (e) {} } }
          advanced = true; changed = true;
        }
      }
      if (changed) state._dirty = true;
    }
    syncMap(state, p);
    return p;
  }

  function view(state) {
    const p = sync(state);
    if (!p) return null;
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const R = D && D.Reputation;
    return {
      rep: reputationOf(state), friendly: isFriendly(state),
      friendlyAt: R && R.thresholdOf ? R.thresholdOf(1) : 600,
      accepted: p.accepted, currentStep: p.currentStep, unlocked: p.unlocked,
      professionalSkills: professionalCoverage(state), professionalSkillCount: Object.keys(PROFESSIONAL_SKILLS).length,
      band2Cleared: hasBand2Clear(state),
      miningBoosters: boosterCount(state, "mining"), gasBoosters: boosterCount(state, "gas"),
      boosterEach: BOOSTER_EACH, boosterTotal: BOOSTER_EACH * 2,
      credits: Math.max(0, Number(state.res && state.res.credits) || 0), licenseFee: LICENSE_FEE,
    };
  }

  function accept(state) {
    const p = raw(state);
    if (!p) return { ok: false, err: "存档尚未就绪" };
    if (!isFriendly(state)) return { ok: false, err: "联邦拓殖公社声望达到友善后才能接取" };
    if (p.unlocked) return { ok: true, alreadyDone: true };
    p.accepted = true;
    if (p.currentStep < 1) p.currentStep = 1;
    state._dirty = true;
    sync(state);
    return { ok: true };
  }

  function deliverBoosters(state) {
    const p = raw(state);
    if (!p || !p.accepted || p.currentStep !== 3) return { ok: false, err: "增强剂验收尚未开放" };
    const mining = boosterCount(state, "mining"), gas = boosterCount(state, "gas");
    if (mining < BOOSTER_EACH || gas < BOOSTER_EACH) {
      return { ok: false, err: "材料不足：需要采矿类 " + BOOSTER_EACH + " 瓶、采气类 " + BOOSTER_EACH + " 瓶" };
    }
    if (!consumeBoosters(state, "mining", BOOSTER_EACH) || !consumeBoosters(state, "gas", BOOSTER_EACH)) {
      return { ok: false, err: "扣除增强剂失败，请重试" };
    }
    p.boostersDelivered = true;
    state._dirty = true;
    sync(state);
    return { ok: true };
  }

  function payFee(state) {
    const p = raw(state);
    if (!p || !p.accepted || p.currentStep !== 4) return { ok: false, err: "许可审查费尚未开放" };
    const credits = Math.max(0, Number(state.res && state.res.credits) || 0);
    if (credits < LICENSE_FEE) return { ok: false, err: "星币不足：需要 " + LICENSE_FEE.toLocaleString("zh-CN") };
    state.res.credits = credits - LICENSE_FEE;
    p.feePaid = true;
    state._dirty = true;
    sync(state);
    return { ok: true, unlocked: p.unlocked };
  }

  return { SKILL_TARGET, BOOSTER_EACH, LICENSE_FEE, view, accept, sync, deliverBoosters, payFee };
});
