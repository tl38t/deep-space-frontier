// 战斗观测「撤离原因」验证（2026-12-06）：真 Chrome CDP + 临时 profile（不碰用户存档）。
// A) 真路径：打一场 → 点「召回」→ dispatch 记 recall → settle 存快照 → 弹窗文案
// B) 文本层：把 endReason 改成 hull / ammo / 缺省、缺失字段，逐一核对话术（只验渲染，不验写入）
const CDP_HTTP = process.env.CDP_HTTP || "http://127.0.0.1:9235";
const list = await (await fetch(CDP_HTTP + "/json/list")).json();
const page = list.find(t => t.type === "page" && t.url.includes("index.html"));
if (!page) throw new Error("no index.html page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0; const pending = new Map(); const events = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
  else if (m.method) events.push(m);
});
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
const send = (method, params = {}) => { const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); };
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, userGesture: true }); if (r.exceptionDetails) return { __ex: r.exceptionDetails.text + " :: " + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || "") }; return r.result.value; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); if (s && s.data) { const fs = await import("node:fs"); fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/" + name, Buffer.from(s.data, "base64")); return true; } return false; };
await send("Runtime.enable");
await sleep(700);

// ---------- A) 真路径：召回 ----------
const build = await ev(`(() => {
  const NSK = window.NSK, C = NSK.Core, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  s.starMap.nodes.forEach(n => { n.discovered = true; });
  let target = null;
  for (const n of s.starMap.nodes) { if (D.Raids && D.Raids.raidAt(s.starMap, n.id)) { target = n; break; } }
  if (!target) return { err: 'no raid node' };
  const m = s.members[0];
  s.ships = s.ships || [];
  if (!s.ships.length) s.ships.push({ shipId: m.shipId || 'rookie_corvette', uid: 'u1', enhancementLevel: 0 });
  m.shipUid = s.ships[0].uid;
  m.assignment = { type: 'combat', nodeId: target.id };
  m.status = 'combat';
  s.base.nodeId = target.id;
  s.res.ammo_laser = 900; s.res.fuel = 9000;
  s.curSystem = target.systemId;
  s.lastBattles = {}; s.combatEndReason = {};
  localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
  return { ok: true, nodeId: target.id, nodeName: target.name, memberId: m.id };
})()`);
console.log("BUILD", JSON.stringify(build));
if (!build || build.err || build.__ex) { console.log("abort"); ws.close(); process.exit(1); }

await ev("location.hash='#system'; location.reload();");
await sleep(2600);
for (let i = 0; i < 8; i++) { await ev("1"); await sleep(600); }

// 真的点「召回」按钮（走 Dispatch.recall → noteCombatEndReason('recall')）
const clicked = await ev(`(() => {
  const b = document.querySelector('[data-act^="raidOut:"]');
  if (!b) return { err: 'no recall btn', acts: Array.from(document.querySelectorAll('[data-act]')).map(n=>n.getAttribute('data-act')).filter(a=>a.indexOf('raid')>=0).slice(0,10) };
  b.click();
  return { clicked: true, act: b.getAttribute('data-act') };
})()`);
console.log("RECALL", JSON.stringify(clicked));
await sleep(2500);   // 等 settle 存快照

const afterRecall = await ev(`(() => {
  const C = NSK.Core;
  const raw = localStorage.getItem(C.SAVE_KEY);
  return { rawLen: raw ? raw.length : 0 };
})()`);
console.log("AFTER", JSON.stringify(afterRecall));

// 打开战斗观测（参战成员已召回 → 走上一场快照）
const opened = await ev(`(() => {
  const btn = document.querySelector('.bo-entry');
  if (!btn) return { err: 'no entry', acts: Array.from(document.querySelectorAll('[data-act]')).map(n=>n.getAttribute('data-act')).filter(a=>a.indexOf('observe')>=0||a.indexOf('bo')>=0).slice(0,10) };
  btn.click(); return { clicked: true };
})()`);
console.log("OPEN", JSON.stringify(opened));
await sleep(900);

const dumpA = await ev(`(() => {
  const root = document.querySelector('.bo-modal');
  if (!root) return { err: 'no modal' };
  const t = sel => { const n = root.querySelector(sel); return n ? n.textContent.replace(/\\s+/g,' ').trim() : null; };
  return { tags: Array.from(root.querySelectorAll('.bo-wave .bo-tag')).map(n => n.textContent.replace(/\\s+/g,' ').trim()),
           hasWaveSec: (t('.bo-wave')||'').indexOf('一波') >= 0,
           hasSimmed: /逐轮仿真|闭式结算/.test(t('.bo-wave')||''),
           hasEndedChip: (t('.bo-wave')||'').indexOf('已结束') >= 0,
           playerName: t('.bo-side.player .bo-name'),
           empty: t('.bo-empty') };
})()`);
console.log("PANEL_RECALL", JSON.stringify(dumpA, null, 1));
await shot("nsk-end-reason-recall.png");

// ---------- B) 文本层：逐个 endReason 核对话术 ----------
const cases = ["hull", "ammo", "recall", null, "MISSING"];
for (const why of cases) {
  const r = await ev(`(() => {
    const C = NSK.Core;
    const s = C.load();
    if (!s) return { err: 'no save' };
    const k = Object.keys(s.lastBattles || {})[0];
    if (!k) return { err: 'no lastBattles' };
    ${why === "MISSING" ? "delete s.lastBattles[k].endReason;" : why === null ? "delete s.lastBattles[k].endReason;" : "s.lastBattles[k].endReason = '" + why + "';"}
    localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
    return { ok: true, key: k, why: ${why === "MISSING" ? "'(缺失字段)'" : why === null ? "'(通用)'" : "'" + why + "'"} };
  })()`);
  await ev("location.reload();");
  await sleep(2400);
  const got = await ev(`(() => {
    const b = document.querySelector('.bo-entry'); if (b) b.click();
    return true;
  })()`);
  await sleep(700);
  const txt = await ev(`(() => {
    const root = document.querySelector('.bo-modal');
    if (!root) return { err: 'no modal' };
    const n = root.querySelector('.bo-empty');
    return { empty: n ? n.textContent.replace(/\\s+/g,' ').trim() : null };
  })()`);
  console.log("CASE", JSON.stringify(r && r.why), "=>", JSON.stringify(txt));
}

const errs = events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
  .map(e => e.method === "Runtime.exceptionThrown" ? "EXC: " + (e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description || e.params.exceptionDetails.text) : "CONSOLE: " + e.params.args.map(a => a.value || a.description).join(" "));
console.log("ERRORS", errs.length, errs.slice(0, 5));
ws.close();
process.exit(0);
