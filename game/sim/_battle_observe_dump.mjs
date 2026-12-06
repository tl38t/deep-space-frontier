// 战斗观测面板数据体检（2026-12-06）：让引擎真跑一场战斗，抓面板每个数字与其真值源对照。
// 连真 Chrome CDP（临时 profile，不碰用户存档）。
// 关注点：① 左栏同一艘舰是否被画两遍（lead 环形 + 全舰列表）②「导弹 N」读的是哪个资源键
// ③ 敌方卡片 0% 是否为已清场 ④ 面板文本与 state 真值逐项比对
const CDP_HTTP = process.env.CDP_HTTP || "http://127.0.0.1:9225";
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
await send("Runtime.enable");
await new Promise(r => setTimeout(r, 800));

// 1) 造一场「正在打」的战斗：默认档 → 全员派到 raid 节点 → 满弹药燃料 → reload 让引擎自己跑
const build = await ev(`(() => {
  const NSK = window.NSK, C = NSK.Core, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  s.starMap.nodes.forEach(n => { n.discovered = true; });
  let target = null;
  for (const n of s.starMap.nodes) { if (D.Raids && D.Raids.raidAt(s.starMap, n.id)) { target = n; break; } }
  if (!target) return { err: 'no raid node' };
  // 成员上舰 + 派战斗
  const m = s.members[0];
  if (!m) return { err: 'no member' };
  m.shipId = m.shipId || 'rookie_corvette';
  // 舰船实例：state.ships 每船一对象
  s.ships = s.ships || [];
  if (!s.ships.length) s.ships.push({ shipId: m.shipId, uid: 'u1', enhancementLevel: 0 });
  m.shipUid = s.ships[0].uid;
  m.assignment = { type: 'combat', nodeId: target.id };
  m.status = 'combat';
  s.base.nodeId = target.id;
  s.res.ammo_laser = 500; s.res.ammo_missile = 30; s.res.ammo_cannon = 0;
  s.res.fuel = 5000;
  s.curSystem = target.systemId;
  localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
  return { ok: true, nodeId: target.id, nodeName: target.name, member: m.name, shipId: m.shipId,
           resAmmoMissile: s.res.ammo_missile, resMissileKeyExists: ('missile' in s.res) };
})()`);
console.log("BUILD", JSON.stringify(build));
if (!build || build.err) { console.log("abort"); ws.close(); process.exit(1); }

await ev("location.hash='#system'; location.reload();");
await new Promise(r => setTimeout(r, 2500));
// 让引擎跑一段，产生真实战斗数据（波次/清场/命中）
for (let i = 0; i < 12; i++) { await ev("1"); await new Promise(r => setTimeout(r, 700)); }

const state = await ev(`(() => {
  const s = NSK.Engine.State.state();
  const nid = Object.keys(s.battles || {})[0] || null;
  return { nid: nid,
    ammoMissile: s.res.ammo_missile || 0, ammoLaser: s.res.ammo_laser || 0, ammoCannon: s.res.ammo_cannon || 0,
    resHasMissile: ('missile' in s.res), resMissileVal: s.res.missile,
    battle: nid ? JSON.parse(JSON.stringify(s.battles[nid])) : null,
    wave: (s.combatWave||{})[nid] || null,
    members: s.members.map(m => ({ name: m.name, shipId: m.shipId, assignment: m.assignment })) };
})()`);
console.log("STATE", JSON.stringify(state, null, 1).slice(0, 2200));

// 2) 打开战斗观测，抓 DOM 里每个可疑文本
const opened = await ev(`(() => {
  const btn = document.querySelector('.bo-entry');
  if (!btn) return { err: 'no entry' };
  btn.click();
  return { clicked: true };
})()`);
await new Promise(r => setTimeout(r, 700));

const dump = await ev(`(() => {
  const root = document.querySelector('.bo-modal');
  if (!root) return { err: 'no modal' };
  const txt = (sel) => { const n = root.querySelector(sel); return n ? n.textContent.replace(/\\s+/g,' ').trim() : null; };
  return {
    sub: txt('.bo-sub'),
    wave: txt('.bo-wave'),
    ctrl: txt('.bo-ctrl'),
    tele: txt('.bo-tele'),
    playerNames: Array.from(root.querySelectorAll('.bo-side.player .bo-name, .bo-side.player div')).map(n => n.textContent.replace(/\\s+/g,' ').trim()).filter(x => x.length).slice(0, 12),
    kickers: Array.from(root.querySelectorAll('.bo-kicker')).map(n => n.textContent.trim()),
    nameNodes: Array.from(root.querySelectorAll('.bo-name')).map(n => n.textContent.trim()),
    // 左栏所有直接文本块（含 inline style 的 fighters 行）
    playerBlock: (root.querySelector('.bo-side.player') || {}).innerText,
    enemyName: txt('.bo-side.enemy .bo-name'),
    enemyType: txt('.bo-side.enemy .bo-type'),
    enemyBars: Array.from(root.querySelectorAll('.bo-side.enemy .bo-bar')).map(n => n.textContent.replace(/\\s+/g,' ').trim()),
    stats: (root.querySelector('.bo-stats') || {}).innerText,
    foot: txt('.bo-foot'),
    lock: txt('.bo-locktext'),
    cards: Array.from(root.querySelectorAll('.bo-card')).map(n => ({ cls: n.className, text: n.textContent.replace(/\\s+/g,' ').trim() })),
    rings: root.querySelectorAll('.bo-ring').length,
    playerBars: root.querySelectorAll('.bo-side.player .bo-bar').length
  };
})()`);
console.log("PANEL", JSON.stringify(dump, null, 1));

const sh = await send("Page.captureScreenshot", { format: "png" });
if (sh && sh.data) { const fs = await import("node:fs"); fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-bo-dump.png", Buffer.from(sh.data, "base64")); console.log("SHOT saved"); }

const errs = events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
  .map(e => e.method === "Runtime.exceptionThrown" ? "EXC: " + (e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description || e.params.exceptionDetails.text) : "CONSOLE: " + e.params.args.map(a => a.value || a.description).join(" "));
console.log("ERRORS", errs.length, errs.slice(0, 5));
ws.close();
process.exit(0);
