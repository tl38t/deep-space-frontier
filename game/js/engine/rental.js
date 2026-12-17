(function (root) {
  "use strict";
  function dayKey(ts) { const d = new Date((Number(ts) || Date.now()) + 8 * 3600000); return d.toISOString().slice(0, 10); }
  function ensure(s) {
    if (!s.rental || typeof s.rental !== "object") s.rental = { day: "", claims: 0, issued: {}, redeemed: {} };
    const r = s.rental;
    if (typeof r.day !== "string") r.day = "";
    if (!Number.isFinite(Number(r.claims)) || r.claims < 0) r.claims = 0;
    if (!r.issued || typeof r.issued !== "object") r.issued = {};
    if (!r.redeemed || typeof r.redeemed !== "object") r.redeemed = {};
    const d = dayKey(Date.now()); if (r.day !== d) { r.day = d; r.claims = 0; }
    return r;
  }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/=+$/, ""); }
  function unb64(s) { return decodeURIComponent(escape(atob(s))); }
  function checksum(s) { let h = 2166136261; for (let i=0;i<s.length;i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
  function makeCode(kind, payload) { const body = kind + "." + b64(JSON.stringify(payload)); return "NSKR." + body + "." + checksum(body); }
  function readCode(code) { const p = String(code || "").trim().split("."); if (p.length !== 4 || p[0] !== "NSKR") throw Error("出租码格式无效"); const body = p[1] + "." + p[2]; if (checksum(body) !== p[3]) throw Error("出租码校验失败"); const out = JSON.parse(unb64(p[2])); out.kind = out.kind || p[1]; return out; }
  function issue(state, memberId, now) { const m = (state.members || []).find(x => x.id === memberId); if (!m || m.destroyed) return { ok:false, err:"成员不可出租" }; const r=ensure(state); const exp=(now||Date.now())+3600000; const payload={kind:"npc", id:m.id, name:m.name, profile:m.profile||{}, skills:m.skills||{}, passion:m.passion||{}, expiresAt:exp, nonce:Math.random().toString(36).slice(2)}; const code=makeCode("npc",payload); r.issued[checksum(code)]={memberId:m.id, expiresAt:exp}; return {ok:true,code,expiresAt:exp}; }
  function borrow(state, code, now) { let p; try { p=readCode(code); } catch(e){return {ok:false,err:e.message};} if(p.kind!=="npc" || p.expiresAt < (now||Date.now())) return {ok:false,err:"角色码已过期"}; if((state.res.credits||0)<10000) return {ok:false,err:"星币不足，需要 10,000 星币"}; if(state.rentedNpc) return {ok:false,err:"已有正在借用的角色"}; state.res.credits-=10000; const id="rental_"+p.nonce; const base={id,name:p.name,profile:p.profile||{},skills:p.skills||{},passion:p.passion||{},pendingHull:true,destroyed:false,status:"idle",rented:true,hp:{shield:100,armor:100,structure:100}}; state.members=state.members||[]; state.members.push(base); state.rentedNpc={id,expiresAt:p.expiresAt}; return {ok:true,receipt:makeCode("receipt",{kind:"receipt",source:checksum(code), memberId:p.id, nonce:p.nonce, expiresAt:p.expiresAt})}; }
  function redeem(state, code, now) { let p; try {p=readCode(code);} catch(e){return {ok:false,err:e.message};} if(p.kind!=="receipt") return {ok:false,err:"不是回执码"}; const r=ensure(state), key=checksum(code); if(r.redeemed[key]) return {ok:false,err:"该回执码已经领取过"}; r.redeemed[key]=Date.now(); r.claims++; if(r.claims<=3){ if(window.NSK.Engine.Mastery && state.mastery){ state.mastery.sources.rentalPts=(state.mastery.sources.rentalPts||0)+0.5; window.NSK.Engine.Mastery.refresh(state); } return {ok:true,reward:"mastery",amount:0.5}; } state.res.credits=(state.res.credits||0)+10000; return {ok:true,reward:"credits",amount:10000}; }
  function expire(state, now) { if(state.rentedNpc && state.rentedNpc.expiresAt <= (now||Date.now())) { state.members=(state.members||[]).filter(m=>m.id!==state.rentedNpc.id); state.rentedNpc=null; } }
  root.NSK=root.NSK||{}; root.NSK.Engine=root.NSK.Engine||{}; root.NSK.Engine.Rental={ensure,issue,borrow,redeem,expire,dayKey};
})(window);
