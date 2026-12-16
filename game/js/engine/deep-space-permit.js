// 0.0 开拓许可。低安许可签发后，按顺序完成五项评估。
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  const target = typeof window !== "undefined" ? window : root;
  if (target) {
    target.NSK = target.NSK || {};
    target.NSK.Engine = target.NSK.Engine || {};
    target.NSK.Engine.DeepSpacePermit = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const VERSION = 3, SKILL_LEVEL = 60, ARCH_TARGET = 100;
  const MATERIALS = 1000, WAVES = 30, FEE = 3000000;
  const EQUIPMENT = "t4_gas_harvester";
  const PROFESSIONS = { mining: "采矿", gas: "采气", archaeology: "考古", manufacture: "制造" };
  const COMBAT = ["combatLaser", "combatTurret", "missile"];
  const ORES = ["no_ore", "zr_ore", "px_ore"];
  const GASES = ["hy_gas", "high_purity_fullerene", "poly_gas", "ultra_pure_poly_gas"];
  const engine = () => typeof window !== "undefined" && window.NSK && window.NSK.Engine || {};
  const data = () => typeof window !== "undefined" && window.NSK && window.NSK.Data || {};
  const count = n => Math.max(0, Math.floor(Number(n) || 0));

  function raw(state) {
    if (!state || typeof state !== "object") return null;
    if (!state.deepSpacePermit || typeof state.deepSpacePermit !== "object" || Array.isArray(state.deepSpacePermit)) {
      state.deepSpacePermit = {};
    }
    const p = state.deepSpacePermit;
    if (Number(p.v) === 1) {
      // 原勘测项取消，已完成的后续进度向前移一项。
      p.step = Number(p.step) >= 3 ? Number(p.step) - 1 : Number(p.step);
      p.v = 2;
      delete p.surveys; delete p.surveyDelivered;
    }
    if (Number(p.v) === 2) {
      // 已簽發的許可保持有效，其餘進度保留並補做考古評估。
      p.step = p.unlocked ? 6 : Math.min(3, count(p.step));
      p.v = VERSION;
    } else if (Number(p.v) !== VERSION) {
      state.deepSpacePermit = { v: VERSION };
      return raw(state);
    }
    p.accepted = p.accepted === true;
    p.step = Math.min(6, count(p.step));
    p.waves = Math.min(WAVES, count(p.waves));
    for (const k of ["equipmentMade", "industryDelivered", "unlocked"]) p[k] = p[k] === true;
    if (p.unlocked) { p.accepted = true; p.step = 6; }
    return p;
  }
  function level(xp) {
    const S = engine().Settle;
    if (S && S.levelOf) return S.levelOf(Number(xp) || 0);
    return 1 + Math.floor(Math.log(count(xp) / 1000 + 1) / Math.log(1.1));
  }
  function crew(state) {
    const members = (state.members || []).filter(m => m && !m.destroyed);
    const professions = Object.keys(PROFESSIONS).map(key => {
      const m = members.find(x => level((x.skills || {})[key]) >= SKILL_LEVEL);
      return { key, name: PROFESSIONS[key], member: m ? m.name || "团员" : "", level: m ? level(m.skills[key]) : 0 };
    });
    const fighters = members.filter(m => COMBAT.some(k => level((m.skills || {})[k]) >= SKILL_LEVEL))
      .slice(0, 2).map(m => ({ name: m.name || "团员", level: Math.max(...COMBAT.map(k => level((m.skills || {})[k]))) }));
    return { professions, fighters };
  }
  function reputation(state) {
    const f = (state.factions || []).find(x => x && x.id === "federation");
    const R = data().Reputation;
    return { value: Math.floor(Number(f && f.rep) || 0), target: R && R.thresholdOf ? R.thresholdOf(3) : 12600 };
  }
  function lowsecOpen(state) { return !!(state.frontierPermit && state.frontierPermit.unlocked); }
  function band4Clear(state) {
    const D = data().DeathSpace, clears = state.dsClears || {};
    return !!(D && D.SITES && D.SITES.some(s => s.band === 4 && count(clears[s.id]) > 0));
  }
  function archaeologyWonder(state) {
    const I = data().Implants;
    if (!I || !I.ARCH_COSMIC) return false;
    return Object.entries(I.ARCH_COSMIC).some(([id, key]) =>
      !!(state.implants && state.implants[id]) || count((state.res || {})[key]) > 0);
  }
  function archaeologyQualified(state) {
    // 已按旧版完成 Band 4 指标的存档保留达标资格。
    return count(state.archBand3Success) >= ARCH_TARGET || count(state.archBand4Success) >= ARCH_TARGET || archaeologyWonder(state);
  }
  function total(items) { return items.reduce((n, x) => n + x.qty, 0); }
  function resourceList(state, keys) { return keys.map(key => ({ key, qty: count((state.res || {})[key]) })); }
  function take(stock, items, amount) {
    for (const item of items) {
      const n = Math.min(amount, item.qty);
      if (n) stock[item.key] = (Number(stock[item.key]) || 0) - n;
      amount -= n;
      if (!amount) break;
    }
  }
  function sync(state) {
    const p = raw(state);
    if (!p || !p.accepted || p.unlocked) return p;
    const before = p.step;
    if (p.step === 1) {
      const c = crew(state);
      if (c.professions.every(x => x.level >= SKILL_LEVEL) && c.fighters.length >= 2) p.step = 2;
    }
    if (p.step === 2 && p.industryDelivered) p.step = 3;
    if (p.step === 3 && archaeologyQualified(state)) p.step = 4;
    if (p.step === 4 && (band4Clear(state) || p.waves >= WAVES)) p.step = 5;
    if (p.step !== before) state._dirty = true;
    return p;
  }
  function view(state) {
    const p = sync(state), rep = reputation(state), c = crew(state);
    return { ...p, rep: rep.value, target: rep.target, lowsecOpen: lowsecOpen(state), ...c,
      skillLevel: SKILL_LEVEL, materialTarget: MATERIALS,
      ores: total(resourceList(state, ORES)), gases: total(resourceList(state, GASES)),
      archSuccess: count(state.archBand3Success), archTarget: ARCH_TARGET, archWonder: archaeologyWonder(state),
      band4Clear: band4Clear(state), waveTarget: WAVES, fee: FEE, credits: count((state.res || {}).credits) };
  }
  function accept(state) {
    const p = raw(state), rep = reputation(state);
    if (!p) return { ok: false, err: "存档尚未就绪" };
    if (p.unlocked || p.accepted) return { ok: true };
    if (!lowsecOpen(state)) return { ok: false, err: "请先完成低安拓荒许可" };
    if (rep.value < rep.target) return { ok: false, err: "联邦拓殖公社声望达到崇敬后才能接取" };
    p.accepted = true; p.step = 1; state._dirty = true; sync(state);
    return { ok: true };
  }
  function inLowsec(state, nodeId) {
    const map = state.starMap || {}, node = (map.nodes || []).find(n => n.id === nodeId);
    const region = node && (map.regions || []).find(r => r.id === node.region);
    return !!(region && Number(region.stage) === 2);
  }
  function recordEquipment(state, id) {
    let p = raw(state);
    if (p && p.accepted && p.step === 1) p = sync(state);
    if (!p || !p.accepted || p.step !== 2 || id !== EQUIPMENT || p.equipmentMade) return;
    p.equipmentMade = true; state._dirty = true;
  }
  function recordWaves(state, nodeId, band, waves) {
    // 考古可能刚达标，先推进阶段再记入同一轮战斗的清剿进度。
    const p = sync(state);
    if (!p || !p.accepted || p.step !== 4 || Number(band) !== 4 || !inLowsec(state, nodeId)) return;
    const n = count(waves);
    if (n) { p.waves = Math.min(WAVES, p.waves + n); state._dirty = true; sync(state); }
  }
  function deliverIndustry(state) {
    const p = sync(state), ores = resourceList(state, ORES), gases = resourceList(state, GASES);
    if (!p || p.step !== 2 || !p.equipmentMade || total(ores) < MATERIALS || total(gases) < MATERIALS)
      return { ok: false, err: "请先制造指定装备并备齐矿石与气体" };
    take(state.res, ores, MATERIALS); take(state.res, gases, MATERIALS);
    p.industryDelivered = true; state._dirty = true; sync(state); return { ok: true };
  }
  function payFee(state) {
    const p = sync(state), credits = Math.max(0, Number((state.res || {}).credits) || 0);
    if (!p || p.step !== 5) return { ok: false, err: "许可审查费尚未开放" };
    if (credits < FEE) return { ok: false, err: "星币不足" };
    state.res.credits = credits - FEE; p.unlocked = true; p.step = 6; state._dirty = true;
    { const _MgD = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null;
      if (_MgD && _MgD.refresh) { try { _MgD.refresh(state); } catch (e) {} } }
    if (!Array.isArray(state.reports)) state.reports = [];
    state.reports.unshift({ ts: Date.now(), title: "0.0 开拓许可已签发", lines: ["联邦拓殖公社已开放 0.0 星域航路。"] });
    if (state.reports.length > 30) state.reports.length = 30;
    const F = engine().FrontierPermit;
    if (F && F.sync) F.sync(state);
    return { ok: true };
  }
  return { view, sync, accept, recordEquipment, recordWaves, deliverIndustry, payFee };
});
