// 制造车间二级子标签实挂验证（2026-12-06）
// 连真 Chrome CDP（临时 profile，不碰用户存档）：四个槽位逐一检查
// ① 一级数字 = 卡片数 ② 二级标签存在且数字求和 = 一级 ③ 点每个子标签后卡片数与标签数字一致
// ④ 改槽位后子标签自动复位「全部」⑤ 弹药/燃料/探针不出二级
const CDP_HTTP = "http://127.0.0.1:9225";
const list = await (await fetch(CDP_HTTP + "/json/list")).json();
const page = list.find(t => t.type === "page" && t.url.includes("index.html"));
if (!page) throw new Error("no index.html page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0; const pending = new Map();
ws.addEventListener("message", ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
const send = (method, params = {}) => { const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); };
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, userGesture: true }); if (r.exceptionDetails) return { __ex: r.exceptionDetails.text + " :: " + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || "") }; return r.result.value; };
const errs = [];
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.text + " :: " + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || "")); if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errs.push(m.params.args.map(a => a.value || a.description).join(" ")); });
await send("Runtime.enable");
await new Promise(r => setTimeout(r, 900));

let pass = 0, fail = 0;
const ck = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? "  ok   " : "  FAIL ") + n + (x === undefined ? "" : "  " + JSON.stringify(x))); };

// 打开制造车间
const openRes = await ev(`(() => {
  const NSK = window.NSK, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  const insts = (s.base && s.base.modules && s.base.modules.installed) || [];
  const m = insts.find(x => /equip/.test(x.moduleId || ""));
  if (!m) return { err: "no equip module" };
  NSK.UI.Workbench.open(m.slotId, function () { return ""; });
  return { slotId: m.slotId, isOpen: NSK.UI.Workbench.isOpen() };
})()`);
console.log("OPEN", JSON.stringify(openRes));
ck("制造车间已打开", !!(openRes && openRes.isOpen), openRes);
await new Promise(r => setTimeout(r, 700));

function snapExpr() {
  return `(() => {
    const root = document.querySelector(".wb-overlay.active");
    if (!root) return { err: "no overlay" };
    const lv1 = Array.from(root.querySelectorAll(".wb-cats:not(.sub):not(.sub2) .wb-cat")).map(n => ({ name: n.childNodes[0].textContent.trim(), n: Number(n.querySelector("small").textContent), sel: n.classList.contains("sel") }));
    const lv2 = Array.from(root.querySelectorAll(".wb-cats.sub:not(.sub2) .wb-cat")).map(n => ({ name: n.childNodes[0].textContent.trim(), n: Number(n.querySelector("small").textContent), sel: n.classList.contains("sel"), act: n.getAttribute("data-act") }));
    const cards = root.querySelectorAll(".wb-recipes .wb-recipe").length;
    const cnt = (root.querySelector(".wb-catcount") || {}).textContent || "";
    return { lv1: lv1, lv2: lv2, cards: cards, cnt: cnt.trim() };
  })()`;
}

const SLOTS = [["high", "高槽"], ["mid", "中槽"], ["low", "低槽"], ["rig", "改装件"]];
const detail = {};
for (const [id, cn] of SLOTS) {
  await ev(`NSK.UI.Workbench.handle("workbench:cat:${id}")`);
  await new Promise(r => setTimeout(r, 420));
  let s = await ev(snapExpr());
  const sel = s.lv1.find(x => x.sel) || {};
  ck(cn + " · 一级标签选中", sel.name === cn, sel);
  ck(cn + " · 一级数字 = 卡片数（同池）", sel.n === s.cards, { n: sel.n, cards: s.cards });
  ck(cn + " · 出二级标签", s.lv2.length >= 2, s.lv2.map(x => x.name + "/" + x.n));
  const sum = s.lv2.filter(x => x.name !== "全部").reduce((a, b) => a + b.n, 0);
  const allChip = s.lv2.find(x => x.name === "全部");
  ck(cn + " · 二级求和 = 全部 chip = 一级", !!(allChip && sum === allChip.n && sum === sel.n), { sum: sum, all: allChip && allChip.n, lv1: sel.n });
  ck(cn + " · 默认选中「全部」且卡片数吻合", !!(allChip && allChip.sel && s.cards === allChip.n), { cards: s.cards });
  // 逐个点二级标签，验卡片数
  const subs = s.lv2.filter(x => x.name !== "全部");
  const rows = [];
  for (const sub of subs) {
    await ev(`NSK.UI.Workbench.handle("${sub.act}")`);
    await new Promise(r => setTimeout(r, 300));
    const s2 = await ev(snapExpr());
    const hit = s2.lv2.find(x => x.sel) || {};
    rows.push({ name: sub.name, labelN: sub.n, cards: s2.cards, selName: hit.name, cnt: s2.cnt });
  }
  detail[cn] = rows;
  ck(cn + " · 每个子标签卡片数 = 标签数字", rows.every(r => r.labelN === r.cards && r.selName === r.name), rows);
  console.log("  " + cn + " 明细", JSON.stringify(rows));
  if (id === "high" || id === "rig") {
    const sh = await send("Page.captureScreenshot", { format: "png" });
    if (sh && sh.data) { const fs = await import("node:fs"); fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-subtab-" + id + ".png", Buffer.from(sh.data, "base64")); console.log("SHOT " + id + " saved"); }
  }
}

// 切回高槽 → 子标签必须复位到「全部」（不能残留上一个槽位的子类）
await ev(`NSK.UI.Workbench.handle("workbench:cat:high")`);
await new Promise(r => setTimeout(r, 400));
const reset = await ev(snapExpr());
ck("换槽位后子标签复位「全部」", ((reset.lv2.find(x => x.sel) || {}).name === "全部"), (reset.lv2.find(x => x.sel) || {}).name);
ck("复位后卡片数 = 高槽全部", reset.cards === (reset.lv2.find(x => x.name === "全部") || {}).n, { cards: reset.cards });

// 弹药 / 燃料 / 探针：不应有二级
for (const c of ["ammo", "fuel", "probe"]) {
  await ev(`NSK.UI.Workbench.handle("workbench:cat:${c}")`);
  await new Promise(r => setTimeout(r, 320));
  const s = await ev(snapExpr());
  ck(c + " · 无二级标签", s.lv2.length === 0, { lv2: s.lv2.length, cards: s.cards });
}

console.log("CONSOLE_ERRORS", errs.length, errs.slice(0, 4));
ck("无页面异常", errs.length === 0, errs.slice(0, 3));
console.log("RESULT " + pass + " pass / " + fail + " fail");
ws.close();
process.exit(fail ? 1 : 0);
