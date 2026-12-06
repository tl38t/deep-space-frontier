// 战斗观测重构实挂探针（2026-12-06）：连真 Chrome CDP，注入「正在战斗」存档，
// 验证：① 默认只有入口按钮、战场 DOM 不生成；② 点开弹 1 代式战场；
// ③ 日志弹窗技能经验读真实 state.battles[node].skillXp；④ 关闭销毁 DOM。
// 走临时 profile，不碰用户存档。
const CDP_HTTP = "http://127.0.0.1:9223";

async function getPageWs() {
  const list = await (await fetch(CDP_HTTP + "/json/list")).json();
  const page = list.find(t => t.type === "page" && t.url.includes("index.html"));
  if (!page) throw new Error("no index.html page: " + JSON.stringify(list.map(t => t.url)));
  return page.webSocketDebuggerUrl;
}

const ws = new WebSocket(await getPageWs());
let seq = 0;
const pending = new Map();
const events = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  } else if (m.method) events.push(m);
});
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression, awaitPromise = false) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise, userGesture: true });
  if (r.exceptionDetails) return { __exception: r.exceptionDetails.text + " :: " + (r.exceptionDetails.exception?.description || "") };
  return r.result.value;
}

await send("Runtime.enable");
await send("Log.enable");
await send("Page.enable");
await new Promise(r => setTimeout(r, 800));

// 构造「正在战斗」存档：技能经验账本按 settle 的真实结构塞入，验证 UI 取值/升级判定
const buildExpr = `(() => {
  const NSK = window.NSK, C = NSK.Core, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  const m = s.members[0];
  if (!m) return {err:'no members'};
  m.shipId = m.shipId || 'rookie_corvette';
  m.skills = m.skills || {};
  m.skills.missile = 100000;   // 高 xp，等级明显高于 startLv → 触发「↑升级」
  m.skills.defense = 20000;
  m.skills.capacitor = 3000;
  let target = null;
  for (const n of s.starMap.nodes) { n.discovered = true; if (D.Raids && D.Raids.raidAt(s.starMap, n.id)) { target = n; break; } }
  if (!target) return {err:'no raid node'};
  m.assignment = { type: 'combat', nodeId: target.id };
  m.status = 'combat';
  s.base.nodeId = target.id;
  s.res.missile = 1000; s.res.ammo = 1000;
  s.battles = s.battles || {};
  s.battles[target.id] = {
    waves: 12, credits: 3400, rep: 25, hits: 40, misses: 7, waveSec: 18.4,
    squadDps: 210, weaponDps: 180, incomingDps: 12.5, cargo: 3, parts: 2, simmed: true,
    skillXp: { [m.id]: {
      missile: { xp: 1180, startLv: 3 },
      defense: { xp: 420, startLv: 5 },
      capacitor: { xp: 260, startLv: 4 }
    } }
  };
  localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
  return { ok:true, nodeId: target.id, nodeName: target.name, member: m.name };
})()`;
console.log("BUILD", JSON.stringify(await evaluate(buildExpr)));

events.length = 0;
await evaluate("location.hash='#system'; location.reload();");
await new Promise(r => setTimeout(r, 2200));

const errs = events.filter(e =>
  e.method === "Runtime.exceptionThrown" ||
  (e.method === "Log.entryAdded" && e.params?.entry?.level === "error") ||
  (e.method === "Runtime.consoleAPICalled" && e.params?.type === "error")
).map(e => {
  if (e.method === "Runtime.exceptionThrown") {
    const d = e.params.exceptionDetails;
    return "EXCEPTION: " + d.text + " :: " + (d.exception?.description || "") + " @ " + (d.url || "") + ":" + d.lineNumber;
  }
  if (e.method === "Log.entryAdded") return "LOG: " + e.params.entry.text;
  return "CONSOLE: " + (e.params.args || []).map(a => a.value || a.description).join(" ");
});
console.log("ERRORS(" + errs.length + ")");
for (const e of errs) console.log("  " + e);

// 收起态：入口存在，战场 DOM 不存在
const collapsed = await evaluate(`(() => {
  const v = document.querySelector('#nsk-view');
  return {
    entry: document.querySelectorAll('.bo-entry').length,
    entryText: (document.querySelector('.bo-entry')||{}).textContent?.trim().slice(0,90) || '',
    battleModal: document.querySelectorAll('.bo-modal').length,
    oldPanel: document.querySelectorAll('.battle-panel').length,
    viewLen: v ? v.innerHTML.length : 0
  };
})()`);
console.log("COLLAPSED", JSON.stringify(collapsed, null, 2));

// 点开入口
await evaluate("document.querySelector('.bo-entry')?.click()");
await new Promise(r => setTimeout(r, 400));
const opened = await evaluate(`(() => {
  const m = document.querySelector('.bo-modal');
  return {
    modal: document.querySelectorAll('.bo-modal').length,
    title: (document.querySelector('.bo-title')||{}).textContent?.trim() || '',
    rings: document.querySelectorAll('.bo-ring').length,
    bars: document.querySelectorAll('.bo-bar').length,
    enemyCards: document.querySelectorAll('.bo-card').length,
    logBtn: document.querySelectorAll('[data-act="battle:log"]').length,
    ctrlBtns: document.querySelectorAll('.bo-ctrl .bo-tag.btn').length,
    wave: (document.querySelector('.bo-wave')||{}).textContent?.trim().slice(0,140) || ''
  };
})()`);
console.log("OPENED", JSON.stringify(opened, null, 2));

// 打开日志
await evaluate("document.querySelector('[data-act=\"battle:log\"]')?.click()");
await new Promise(r => setTimeout(r, 300));
const log = await evaluate(`(() => {
  const m = document.querySelector('.bo-logmodal');
  return {
    modal: document.querySelectorAll('.bo-logmodal').length,
    title: (m ? m.querySelector('.bo-title') : null)?.textContent?.trim() || '',
    stats: [...document.querySelectorAll('.bo-stat')].map(x=>x.textContent.trim()).slice(0,8),
    xpRows: [...document.querySelectorAll('.bo-xprow')].map(x=>x.textContent.replace(/\\s+/g,' ').trim()),
    loots: [...document.querySelectorAll('.bo-loot')].map(x=>x.textContent.trim())
  };
})()`);
console.log("LOG", JSON.stringify(log, null, 2));

// 关闭日志 + 关闭战场 → DOM 销毁
await evaluate("document.querySelector('[data-act=\"battle:logclose\"]')?.click()");
await new Promise(r => setTimeout(r, 200));
await evaluate("document.querySelector('[data-act=\"battle:close\"]')?.click()");
await new Promise(r => setTimeout(r, 300));
const closed = await evaluate(`(() => ({
  logModal: document.querySelectorAll('.bo-logmodal').length,
  battleModal: document.querySelectorAll('.bo-modal').length,
  entryStill: document.querySelectorAll('.bo-entry').length
}))()`);
console.log("CLOSED", JSON.stringify(closed, null, 2));

ws.close();
process.exit(0);
