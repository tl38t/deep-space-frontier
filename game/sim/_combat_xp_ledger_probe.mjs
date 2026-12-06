// 战斗技能经验记账实挂探针（2026-12-06）：构造「有武器、正在剿匪」存档，
// 让真浏览器跑 8 秒战斗，读存档验证 settle 是否把经验写进 state.battles[node].skillXp。
const CDP_HTTP = process.env.CDP_HTTP || "http://127.0.0.1:9223";
async function getPageWs() {
  const list = await (await fetch(CDP_HTTP + "/json/list")).json();
  const page = list.find(t => t.type === "page" && t.url.includes("index.html"));
  if (!page) throw new Error("no page");
  return page.webSocketDebuggerUrl;
}
const ws = new WebSocket(await getPageWs());
let seq = 0; const pending = new Map(); const events = [];
ws.addEventListener("message", ev => { const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
  else if (m.method) events.push(m);
});
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
function send(method, params = {}) { const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
async function evaluate(expression) { const r = await send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) return { __exception: r.exceptionDetails.text + " :: " + (r.exceptionDetails.exception?.description || "") }; return r.result.value; }
await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable");
await new Promise(r => setTimeout(r, 600));

const build = `(() => {
  const NSK = window.NSK, C = NSK.Core, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  const m = s.members[0];
  m.shipId = 'rookie_corvette';
  m.fitted = { high: ['t1_small_laser'], mid: [], low: [], rig: [] };
  m.skills = m.skills || {};
  for (const k of ['combatLaser','missile','defense','capacitor','piloting']) m.skills[k] = 0;
  let target = null;
  for (const n of s.starMap.nodes) { n.discovered = true; if (D.Raids && D.Raids.raidAt(s.starMap, n.id)) { target = n; break; } }
  if (!target) return {err:'no raid node'};
  m.assignment = { type:'combat', nodeId: target.id }; m.status = 'combat';
  s.base.nodeId = target.id;
  s.base.fuel = 100000;
  s.res.laser = 100000; s.res.missile = 100000; s.res.ammo = 100000;
  s.battles = {};
  localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
  return { ok:true, nodeId: target.id, nodeName: target.name, member: m.name, fitted: m.fitted.high };
})()`;
console.log("BUILD", JSON.stringify(await evaluate(build)));

events.length = 0;
await evaluate("location.hash='#system'; location.reload();");
await new Promise(r => setTimeout(r, 9000));   // 跑战斗 + 等 5 秒自动存档

const errs = events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params?.entry?.level === "error"))
  .map(e => e.method === "Runtime.exceptionThrown" ? ("EXCEPTION: " + e.params.exceptionDetails.exception?.description) : ("LOG: " + e.params.entry.text));
console.log("ERRORS(" + errs.length + ")"); for (const e of errs.slice(0, 5)) console.log("  " + e);

const read = `(() => {
  const C = window.NSK.Core;
  const raw = localStorage.getItem(C.SAVE_KEY);
  if (!raw) return {err:'no save'};
  let s;
  try { s = C.decodeLocalSave(raw); } catch(e) { return {err:'decode: '+e.message}; }
  const out = { keys: Object.keys(s.battles || {}), waves: null, skillXp: null, credits: null };
  for (const nid of Object.keys(s.battles || {})) {
    const b = s.battles[nid];
    out.nodeId = nid; out.waves = b.waves; out.credits = b.credits;
    out.skillXp = b.skillXp || null;
  }
  out.members = (s.members || []).map(m => ({ name: m.name, skills: m.skills, assignment: m.assignment })).slice(0,2);
  return out;
})()`;
console.log("LEDGER", JSON.stringify(await evaluate(read), null, 2));

ws.close(); process.exit(0);
