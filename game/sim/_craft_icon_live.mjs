// 制造车间产物图标实挂验证（2026-12-06）：连真 Chrome CDP（临时 profile），
// 注入默认存档 → 打开制造车间 → 切「弹药」分类 → 统计卡片图标加载/亮态 + 截图。
// 只读验证：不写用户存档，不改 state 之外的任何东西。
const CDP_HTTP = "http://127.0.0.1:9225";

async function getPageWs() {
  const list = await (await fetch(CDP_HTTP + "/json/list")).json();
  const page = list.find(t => t.type === "page" && t.url.includes("index.html"));
  if (!page) throw new Error("no index.html page: " + JSON.stringify(list.map(t => t.url)));
  return page.webSocketDebuggerUrl;
}

const ws = new WebSocket(await getPageWs());
let seq = 0;
const pending = new Map();
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  }
});
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) return { __exception: r.exceptionDetails.text + " :: " + (r.exceptionDetails.exception?.description || "") };
  return r.result.value;
}
const errs = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.text + " :: " + (m.params.exceptionDetails.exception?.description || ""));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errs.push(m.params.args.map(a => a.value || a.description).join(" "));
});
await send("Runtime.enable");
await new Promise(r => setTimeout(r, 900));

// 1) 注入默认存档，探测舱段结构
const probe = await evaluate(`(() => {
  const NSK = window.NSK, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  window.__probeState = s;
  const owned = (s.base && s.base.modules && s.base.modules.owned) || [];
  return { ownedCount: owned.length, sample: owned.slice(0, 6), hasIconMap: !!(D.IconMap), iconCount: D.IconMap ? Object.keys(D.IconMap.BY_NAME).length : 0 };
})()`);
console.log("PROBE", JSON.stringify(probe));

// 2) 找到制造舱段所在槽位并打开工作台
const openRes = await evaluate(`(() => {
  const NSK = window.NSK;
  const s = window.__probeState;
  const Wb = NSK.UI && NSK.UI.Workbench;
  if (!Wb) return { err: "no workbench" };
  const insts = (s.base && s.base.modules && s.base.modules.installed) || [];
  const man = insts.find(m => /equip/.test(m.moduleId || ""));
  if (!man) return { err: "no equip installed", insts: insts.slice(0, 4) };
  const slotId = man.slotId;
  Wb.open(slotId, function () { return ""; });
  return { slotId: slotId, isOpen: Wb.isOpen ? Wb.isOpen() : null };
})()`);
console.log("OPEN", JSON.stringify(openRes));

// 3) 遍历制造车间全部分类，逐类统计图标
const cats = ["high","mid","low","rig","ammo","fuel","probe"];
for (const c of cats) {
  await evaluate(`NSK.UI.Workbench.handle("workbench:cat:${c}")`);
  await new Promise(r => setTimeout(r, 420));
  // 懒加载图在滚动区外不会拉取 → 先强制 eager 再统计，避免把「未加载」误判为「404」
  await evaluate(`(() => { document.querySelectorAll(".wb-ric img").forEach(i => { i.loading = "eager"; const s = i.src; i.src = ""; i.src = s; }); return true; })()`);
  await new Promise(r => setTimeout(r, 900));
  const d = await evaluate(`(() => {
    const root = document.querySelector(".wb-overlay.active");
    if (!root) return { err: "no overlay" };
    const cards = Array.from(root.querySelectorAll(".wb-recipe"));
    const imgs = Array.from(root.querySelectorAll(".wb-ric img"));
    const bad = imgs.filter(i => !i.naturalWidth);
    return { cards: cards.length, can: cards.filter(x=>x.classList.contains("can")).length,
             dis: cards.filter(x=>x.classList.contains("dis")).length,
             imgs: imgs.length, bad: bad.length,
             sample: cards[0] ? cards[0].textContent.trim().slice(0, 26) : "",
             badList: bad.slice(0,3).map(i=>i.getAttribute("src")), cls: cards.map(x=>x.className) };
  })()`);
  console.log("CAT", c, JSON.stringify(d).replace(/"cls":\[[^\]]*\],/, ""));
  if (c === "ammo" || c === "high" || c === "rig") {
    const shot0 = await send("Page.captureScreenshot", { format: "png" });
    if (shot0 && shot0.data) {
      const fs0 = await import("node:fs");
      fs0.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-cat-" + c + ".png", Buffer.from(shot0.data, "base64"));
    }
  }
}
// 5) 反应实验室（增强剂）与总装船坞（造船 / 舱段）
const extra = [
  ["BOOSTER", '(function(){const s=window.__probeState;const i=(s.base.modules.installed||[]).find(x=>/booster/.test(x.moduleId||""));if(!i)return null;NSK.UI.Workbench.open(i.slotId,function(){return "";});return i.slotId;})()'],
  ["SHIP", '(function(){NSK.UI.Workbench.open("3,2",function(){return "";});NSK.UI.Workbench.handle("workbench:tab:ship");return "3,2";})()'],
  ["MODULE", '(function(){NSK.UI.Workbench.open("3,2",function(){return "";});NSK.UI.Workbench.handle("workbench:tab:module");return "3,2";})()'],
  ["COMPONENT", '(function(){NSK.UI.Workbench.open("3,2",function(){return "";});NSK.UI.Workbench.handle("workbench:tab:component");return "3,2";})()'],
  ["SMELT", '(function(){const s=window.__probeState;const i=(s.base.modules.installed||[]).find(x=>/smelt/.test(x.moduleId||""));if(!i)return null;NSK.UI.Workbench.open(i.slotId,function(){return "";});return i.slotId;})()'],
];
for (const [label, expr] of extra) {
  const slot = await evaluate(expr);
  await new Promise(r => setTimeout(r, 500));
  await evaluate(`(() => { document.querySelectorAll(".wb-ric img").forEach(i => { i.loading = "eager"; const s = i.src; i.src = ""; i.src = s; }); return true; })()`);
  await new Promise(r => setTimeout(r, 700));
  const d = await evaluate(`(() => {
    const root = document.querySelector(".wb-overlay.active");
    if (!root) return { err: "no overlay" };
    const cards = Array.from(root.querySelectorAll(".wb-recipe"));
    const imgs = Array.from(root.querySelectorAll(".wb-ric img, .wb-ric img.res-img"));
    const bad = imgs.filter(i => !i.naturalWidth);
    return { slot: "${slot}", cards: cards.length, can: cards.filter(x=>x.classList.contains("can")).length,
             imgs: imgs.length, bad: bad.length,
             sample: cards[0] ? cards[0].textContent.trim().slice(0, 26) : "",
             badList: bad.slice(0,3).map(i=>i.getAttribute("src")) };
  })()`);
  console.log("PANEL", label, JSON.stringify(d));
}

console.log("CONSOLE_ERRORS", errs.length, errs.slice(0, 5));

const shot = await send("Page.captureScreenshot", { format: "png" });
if (shot && shot.data) {
  const fs = await import("node:fs");
  fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-live-craft.png", Buffer.from(shot.data, "base64"));
  console.log("SHOT saved");
}
ws.close();
