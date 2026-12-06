// 制造车间三级子标签实挂验证（2026-12-06，A 方案：完全复刻 1 代三层结构）
// 连真 Chrome CDP（临时 profile，不碰用户存档）。验证：
// ① 只有高槽武器 / 中槽护盾 / 低槽维修三处出三级，其余二级不出
// ② 三级数字求和 = 该二级 chip 数字，逐项点开卡片数 = 标签数字
// ③ 停在「全部」二级时不渲染三级排（不给空维度）
// ④ 换二级 → 三级复位；换一级 → 三级消失
// ⑤ 标题随层级走：一级→二级→三级，最终显示最具体那一层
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
ck("制造车间已打开", !!(openRes && openRes.isOpen), openRes);
await new Promise(r => setTimeout(r, 700));

const snapExpr = `(() => {
  const root = document.querySelector(".wb-overlay.active");
  if (!root) return { err: "no overlay" };
  const grab = (sel) => Array.from(root.querySelectorAll(sel)).map(n => ({
    name: n.childNodes[0].textContent.trim(),
    n: Number(n.querySelector("small").textContent),
    sel: n.classList.contains("sel"),
    act: n.getAttribute("data-act")
  }));
  return {
    lv1: grab(".wb-cats:not(.sub):not(.sub2) .wb-cat"),
    lv2: grab(".wb-cats.sub .wb-cat"),
    lv3: grab(".wb-cats.sub2 .wb-cat"),
    cards: root.querySelectorAll(".wb-recipes .wb-recipe").length,
    cnt: ((root.querySelector(".wb-catcount") || {}).textContent || "").trim(),
    titles: Array.from(root.querySelectorAll(".wb-recipes .wb-recipe")).slice(0, 30).map(n => (n.querySelector(".wb-recipe-name") || n).textContent.trim())
  };
})()`;
const step = async (act, ms) => { await ev(`NSK.UI.Workbench.handle("${act}")`); await new Promise(r => setTimeout(r, ms || 340)); return ev(snapExpr); };

// ── 1. 高槽 → 武器 → 三级 7/7/7
await step("workbench:cat:high", 420);
let s = await step("workbench:eqsub:combat");
const weaponChip = s.lv2.find(x => x.name === "武器") || {};
ck("高槽武器 · 出三级", s.lv3.length === 4, s.lv3.map(x => x.name + "/" + x.n));
const wSum = s.lv3.filter(x => x.name !== "全部").reduce((a, b) => a + b.n, 0);
const wAll = s.lv3.find(x => x.name === "全部") || {};
ck("高槽武器 · 三级求和 = 全部 chip = 二级 chip", wSum === wAll.n && wSum === weaponChip.n, { sum: wSum, all: wAll.n, lv2: weaponChip.n });
ck("高槽武器 · 默认三级「全部」且卡片数吻合", !!(wAll.sel && s.cards === wAll.n), { cards: s.cards });
const wRows = [];
for (const t of s.lv3.filter(x => x.name !== "全部")) {
  const s2 = await step(t.act, 300);
  const hit = s2.lv3.find(x => x.sel) || {};
  wRows.push({ name: t.name, labelN: t.n, cards: s2.cards, selName: hit.name, cnt: s2.cnt, first: s2.titles[0] });
}
ck("高槽武器 · 每个三级卡片数 = 标签数字", wRows.every(r => r.labelN === r.cards && r.selName === r.name), wRows);
ck("高槽武器 · 三级标题进 catcount", wRows.every(r => r.cnt.indexOf(r.name) === 0), wRows.map(r => r.cnt));
console.log("  高槽武器明细", JSON.stringify(wRows));
const shot1 = await send("Page.captureScreenshot", { format: "png" });
if (shot1 && shot1.data) { const fs = await import("node:fs"); fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-tier3-high.png", Buffer.from(shot1.data, "base64")); console.log("SHOT high saved"); }

// ── 2. 高槽停在「全部」二级 → 不出三级
s = await step("workbench:eqsub:all");
ck("高槽「全部」二级 · 不出三级", s.lv3.length === 0, s.lv3.length);

// ── 3. 高槽其它二级（采矿/采气/考古）不出三级
for (const c of ["mining", "gas", "archaeology"]) {
  s = await step("workbench:eqsub:" + c, 300);
  ck("高槽 " + c + " · 不出三级", s.lv3.length === 0, s.lv3.length);
}

// ── 4. 中槽 → 护盾 → 护盾扩展 1 / 损伤控制 6
await step("workbench:cat:mid", 420);
s = await step("workbench:eqsub:shield");
ck("中槽护盾 · 出三级两项", s.lv3.length === 3, s.lv3.map(x => x.name + "/" + x.n));
const mRows = [];
for (const t of s.lv3.filter(x => x.name !== "全部")) {
  const s2 = await step(t.act, 300);
  mRows.push({ name: t.name, labelN: t.n, cards: s2.cards });
}
ck("中槽护盾 · 每个三级卡片数 = 标签数字", mRows.every(r => r.labelN === r.cards), mRows);
console.log("  中槽护盾明细", JSON.stringify(mRows));
// 中槽「维修」（护盾回充器，目标单一）不应出三级
s = await step("workbench:eqsub:repair", 300);
ck("中槽维修（护盾回充）· 不出三级", s.lv3.length === 0, s.lv3.length);

// ── 5. 低槽 → 维修 → 装甲 7 / 结构 7
await step("workbench:cat:low", 420);
s = await step("workbench:eqsub:repair");
ck("低槽维修 · 出三级两项", s.lv3.length === 3, s.lv3.map(x => x.name + "/" + x.n));
const lRows = [];
for (const t of s.lv3.filter(x => x.name !== "全部")) {
  const s2 = await step(t.act, 300);
  lRows.push({ name: t.name, labelN: t.n, cards: s2.cards });
}
ck("低槽维修 · 每个三级卡片数 = 标签数字", lRows.every(r => r.labelN === r.cards), lRows);
console.log("  低槽维修明细", JSON.stringify(lRows));
const shot2 = await send("Page.captureScreenshot", { format: "png" });
if (shot2 && shot2.data) { const fs = await import("node:fs"); fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-tier3-low.png", Buffer.from(shot2.data, "base64")); console.log("SHOT low saved"); }

// ── 6. 换二级 → 三级复位「全部」
await step("workbench:eqsub:mining", 300);
s = await step("workbench:eqsub:repair", 300);
ck("重进维修 · 三级复位「全部」", ((s.lv3.find(x => x.sel) || {}).name === "全部"), (s.lv3.find(x => x.sel) || {}).name);
ck("复位后卡片数 = 维修全部", s.cards === ((s.lv3.find(x => x.name === "全部") || {}).n), { cards: s.cards });

// ── 7. 改装件（二级=系列）不应出三级
await step("workbench:cat:rig", 420);
s = await ev(snapExpr);
ck("改装件 · 不出三级", s.lv3.length === 0, { lv2: s.lv2.length, lv3: s.lv3.length });

// ── 8. 弹药/燃料/探针：无二级无三级
for (const c of ["ammo", "fuel", "probe"]) {
  await step("workbench:cat:" + c, 320);
  const s2 = await ev(snapExpr);
  ck(c + " · 无二三级标签", s2.lv2.length === 0 && s2.lv3.length === 0, { lv2: s2.lv2.length, lv3: s2.lv3.length, cards: s2.cards });
}

console.log("CONSOLE_ERRORS", errs.length, errs.slice(0, 4));
ck("无页面异常", errs.length === 0, errs.slice(0, 3));
console.log("RESULT " + pass + " pass / " + fail + " fail");
ws.close();
process.exit(fail ? 1 : 0);
