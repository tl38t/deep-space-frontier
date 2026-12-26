(function (root) {
  "use strict";
  function dayKey(ts) { const d = new Date((Number(ts) || Date.now()) + 8 * 3600000); return d.toISOString().slice(0, 10); }
  const HOUR = 3600000, DAY = 24 * HOUR;
  function ensure(s, now = Date.now()) {
    if (!s.rental || typeof s.rental !== "object") s.rental = { day: "", claims: 0, issued: {}, redeemed: {} };
    const r = s.rental;
    if (typeof r.day !== "string") r.day = "";
    if (!Number.isFinite(Number(r.claims)) || r.claims < 0) r.claims = 0;
    if (!r.issued || typeof r.issued !== "object") r.issued = {};
    if (!r.redeemed || typeof r.redeemed !== "object") r.redeemed = {};
    r.usedCodes ||= {};
    r.borrowedToday ||= {};
    // 兼容旧档：借入团员被提前解雇后，清除遗留的唯一借用锁。
    if (s.rentedNpc && !(Array.isArray(s.members) && s.members.some(m => m && m.id === s.rentedNpc.id && m.rented))) {
      s.rentedNpc = null;
      s._dirty = true;
    }
    const d = dayKey(now);
    if (r.day !== d) { r.day = d; r.claims = 0; r.borrowedToday = {}; }
    for (const [k, exp] of Object.entries(r.usedCodes)) if (exp <= now) delete r.usedCodes[k];
    for (const [k, entry] of Object.entries(r.issued)) if (!entry || entry.expiresAt + DAY <= now) delete r.issued[k];
    for (const [k, ts] of Object.entries(r.redeemed)) if (ts + 2 * DAY <= now) delete r.redeemed[k];
    return r;
  }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/=+$/, ""); }
  function unb64(s) { return decodeURIComponent(escape(atob(s))); }
  function checksum(s) { let h = 2166136261; for (let i=0;i<s.length;i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
  function makeCode(kind, payload) { const body = kind + "." + b64(JSON.stringify(payload)); return "NSKR." + body + "." + checksum(body); }
  function readCode(code) { const p = String(code || "").trim().split("."); if (p.length !== 4 || p[0] !== "NSKR") throw Error("出租码格式无效"); const body = p[1] + "." + p[2]; if (checksum(body) !== p[3]) throw Error("出租码校验失败"); const out = JSON.parse(unb64(p[2])); out.kind = out.kind || p[1]; return out; }
  // 随存档跨设备保留，旧码另查签发记录和原团员 ID。
  function ownerOf(s, now) {
    if (Number.isInteger(s.rngSeed)) return "save-" + checksum("rental:" + s.rngSeed);
    const r = ensure(s, now);
    return r.owner || (r.owner = Math.random().toString(36).slice(2));
  }
  function issue(state, memberId, now = Date.now()) {
    const m = (state.members || []).find(x => x.id === memberId);
    if (!m || m.destroyed || m.rented || state.rentedNpc?.id === memberId) return {ok:false,err:"成员不可出租"};
    const r = ensure(state, now);
    const expiresAt = now + DAY;
    const payload = {kind:"npc", owner:ownerOf(state, now), id:m.id, name:m.name,
      profile:m.profile||{}, skills:m.skills||{}, passion:m.passion||{}, expiresAt,
      nonce:Math.random().toString(36).slice(2)};
    const code = makeCode("npc", payload);
    r.issued[checksum(code)] = {memberId:m.id, expiresAt, nonce:payload.nonce};
    return {ok:true, code, expiresAt};
  }
  function borrow(state, code, now) {
    code = String(code || "").trim();
    let p;
    try { p = readCode(code); } catch (e) { return {ok:false,err:e.message}; }
    const at = now || Date.now();
    if (p.kind !== "npc" || !Number.isFinite(p.expiresAt) || p.expiresAt <= at || !p.id || !p.nonce)
      return {ok:false,err:"角色码无效或已过期"};
    const source = checksum(code);
    const r = ensure(state, at);
    const npcKey = JSON.stringify([p.owner, p.id]);
    const codeKey = JSON.stringify([p.owner, p.id, p.nonce]);
    if (r.usedCodes[codeKey]) return {ok:false,err:"该角色码已使用，请向出租方索取新码"};
    if (r.borrowedToday[npcKey]) return {ok:false,err:"今天已借过该团员，明天再试"};
    if (p.owner === ownerOf(state, at) || state.rental?.issued?.[source] || state.members.some(m=>m.id===p.id))
      return {ok:false,err:"不能借用自己军团的团员"};
    expire(state,at);
    if (state.rentedNpc) return {ok:false,err:"已有正在借用的角色"};
    if ((state.res.credits||0)<10000) return {ok:false,err:"星币不足，需要 10,000 星币"};
    const id = "rental_" + p.nonce;
    const base = {id,name:p.name,profile:p.profile,skills:p.skills||{},passion:p.passion||{},
      pendingHull:true,destroyed:false,status:"idle",rented:true,salaryState:"paid",
      fitted:{high:[],mid:[],low:[],rig:[]},hp:{shield:100,armor:100,structure:100}};
    if (Array.isArray(p.profile?.main) && Array.isArray(p.profile?.nature))
      root.NSK.Engine.State?.Traits?.applyProfile(base,p.profile);
    else delete base.profile;
    const receipt = makeCode("receipt",{kind:"receipt",source,memberId:p.id,nonce:p.nonce,expiresAt:p.expiresAt});
    state.res.credits -= 10000;
    state.members.push(base);
    r.usedCodes[codeKey] = p.expiresAt;
    r.borrowedToday[npcKey] = true;
    state.rentedNpc = {id,name:p.name,expiresAt:at + HOUR};
    return {ok:true,receipt};
  }
  function redeem(state, code, now = Date.now()) {
    let p;
    try { p = readCode(code); } catch(e) { return {ok:false,err:e.message}; }
    if (p.kind !== "receipt") return {ok:false,err:"不是回执码"};
    const r = ensure(state, now);
    const entry = r.issued[p.source];
    if (!entry || entry.memberId !== p.memberId || entry.expiresAt !== p.expiresAt ||
        (entry.nonce && entry.nonce !== p.nonce) || !(p.expiresAt + DAY > now))
      return {ok:false,err:"回执已过期或不属于本军团"};
    const legacy = checksum(makeCode("receipt",{kind:"receipt",source:p.source,memberId:p.memberId,nonce:p.nonce,expiresAt:p.expiresAt}));
    if (entry.claimed || r.redeemed[legacy]) return {ok:false,err:"该角色码的奖励已领取"};
    entry.claimed = true;
    r.claims++;
    if (r.claims <= 3) {
      const mastery = root.NSK.Engine.Mastery;
      if (!state.mastery?.sources) mastery?.ensure(state, now);
      if (state.mastery?.sources) {
        const sources = state.mastery.sources;
        sources.rentalPts = (sources.rentalPts || 0) + 0.5;
        mastery?.refresh(state, now);
      }
      return {ok:true,reward:"mastery",amount:0.5};
    }
    state.res.credits = (state.res.credits || 0) + 10000;
    return {ok:true,reward:"credits",amount:10000};
  }
  function expire(state, now = Date.now()) {
    const rental = state.rentedNpc;
    if (!rental || rental.expiresAt > now) return;
    const member = state.members.find(m => m.id === rental.id);
    const ship = (state.ships || []).find(s => s.memberId === rental.id);
    if (ship && member) {
      ship.fitted = member.fitted;
      ship.memberId = null;
    }
    state.members = state.members.filter(m => m.id !== rental.id);
    state.rentedNpc = null;
    ensure(state, now);
  }
  root.NSK=root.NSK||{}; root.NSK.Engine=root.NSK.Engine||{}; root.NSK.Engine.Rental={ensure,issue,borrow,redeem,expire,dayKey};
})(window);
