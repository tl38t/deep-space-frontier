// 配方明细「制造材料」行点击 → 物品卡 实挂验证（2026-12-06）
// 连真 Chrome CDP（临时 profile，不碰用户存档）：打开精炼环 → 选配方 → 用**真实鼠标事件**
// 点材料名 → 断言物品卡弹层出现、含「出产位置」与跳转按钮、且配方详情弹窗仍在。
// 刻意用 Input.dispatchMouseEvent 而不是 element.click()：要一并证明命中测试没被遮罩吃掉。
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
  if (r.exceptionDetails) return { __exception: r.exceptionDetails.text + " :: " + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || "") };
  return r.result.value;
}
const errs = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.text + " :: " + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || ""));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errs.push(m.params.args.map(a => a.value || a.description).join(" "));
});
await send("Runtime.enable");
await new Promise(r => setTimeout(r, 900));

let pass = 0, fail = 0;
function ck(name, ok, extra) {
  if (ok) pass++; else fail++;
  console.log((ok ? "  ok   " : "  FAIL ") + name + (extra === undefined ? "" : "  " + JSON.stringify(extra)));
}

// 1) 打开精炼环（按已装实例找 slotId，不硬编码格位）
const openRes = await evaluate(`(() => {
  const NSK = window.NSK, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  const insts = (s.base && s.base.modules && s.base.modules.installed) || [];
  const sm = insts.find(m => /smelt/.test(m.moduleId || ""));
  if (!sm) return { err: "no smelt installed" };
  NSK.UI.Workbench.open(sm.slotId, function () { return ""; });
  return { slotId: sm.slotId, isOpen: NSK.UI.Workbench.isOpen() };
})()`);
console.log("OPEN", JSON.stringify(openRes));
ck("精炼环工作台已打开", !!(openRes && openRes.isOpen), openRes);

await new Promise(r => setTimeout(r, 600));

// 2) 选一张有材料的配方（取第一张「可制造」且成本非空的）
const selRes = await evaluate(`(() => {
  const root = document.querySelector(".wb-overlay.active");
  if (!root) return { err: "no overlay" };
  const cards = Array.from(root.querySelectorAll(".wb-recipe[data-act^='workbench:sel:']"));
  if (!cards.length) return { err: "no recipe cards" };
  // 优先挑带 cost 的：明细里 .wb-mat 数量 > 0
  for (const c of cards) {
    const id = c.getAttribute("data-act").slice("workbench:sel:".length);
    NSK.UI.Workbench.handle("workbench:sel:" + id);
    const mats = document.querySelectorAll(".wb-rd-panel .wb-mat");
    if (mats.length >= 1) return { id: id, mats: mats.length };
  }
  return { err: "no recipe with materials" };
})()`);
console.log("SELECT", JSON.stringify(selRes));
ck("已选中带材料的配方", !!(selRes && selRes.mats > 0), selRes);
await new Promise(r => setTimeout(r, 400));

// 3) 材料行结构：每个名字都是可点的 button，且带 data-act
const struct = await evaluate(`(() => {
  const rows = Array.from(document.querySelectorAll(".wb-rd-panel .wb-mat"));
  return rows.map(function (r) {
    const n = r.querySelector(".wb-mat-name");
    return { tag: n ? n.tagName : null, act: n ? n.getAttribute("data-act") : null,
             txt: n ? n.textContent.trim() : null, cursor: n ? getComputedStyle(n).cursor : null,
             hasInfo: !!(n && n.querySelector(".wb-mat-more")) };
  });
})()`);
console.log("MAT_ROWS", JSON.stringify(struct));
ck("每行材料名都是 BUTTON", Array.isArray(struct) && struct.length > 0 && struct.every(x => x.tag === "BUTTON"));
ck("data-act 前缀正确", Array.isArray(struct) && struct.every(x => String(x.act || "").indexOf("workbench:mat:") === 0), struct.map(x => x.act));
ck("cursor:pointer", Array.isArray(struct) && struct.every(x => x.cursor === "pointer"), struct.map(x => x.cursor));
ck("ⓘ 提示常驻", Array.isArray(struct) && struct.every(x => x.hasInfo));

// 4) 真实鼠标点击第一行材料名 → 物品卡
async function realClick(selector) {
  const rc = await evaluate(`(() => { const n = document.querySelector(${JSON.stringify(selector)}); if (!n) return null;
    const b = n.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
  if (!rc) return null;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rc.x, y: rc.y, button: "none", clickCount: 0 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: rc.x, y: rc.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rc.x, y: rc.y, button: "left", clickCount: 1 });
  return rc;
}

const pt = await realClick(".wb-rd-panel .wb-mat-name");
console.log("CLICK_AT", JSON.stringify(pt));
ck("点到了材料名（有坐标）", !!pt);
await new Promise(r => setTimeout(r, 500));

const card = await evaluate(`(() => {
  const m = document.querySelector(".wi-mask");
  if (!m) return { open: false };
  const nm = m.querySelector(".wi-nm");
  const catT = m.querySelector(".wi-cat");
  const secT = Array.from(m.querySelectorAll(".wi-sec-t")).map(n => n.textContent.trim());
  const srcLabel = m.querySelector(".wi-src b");
  const jump = m.querySelector(".wi-jump");
  return { open: true, name: nm ? nm.textContent.trim() : null, cat: catT ? catT.textContent.trim() : null,
           sections: secT, srcLabel: srcLabel ? srcLabel.textContent.trim() : null,
           jump: jump ? { text: jump.textContent.trim(), tab: jump.getAttribute("data-wijump") } : null,
           zMask: getComputedStyle(m).zIndex,
           stillRdOpen: window.NSK.UI.Workbench.rdIsOpen() };
})()`);
console.log("ITEM_CARD", JSON.stringify(card));
ck("物品卡已弹出", !!(card && card.open));
ck("卡片含「物品介绍」", !!(card && card.sections && card.sections.indexOf("物品介绍") >= 0), card && card.sections);
ck("卡片含「出产位置」", !!(card && card.sections && card.sections.indexOf("出产位置") >= 0), card && card.sections);
ck("出产位置有标签文案", !!(card && card.srcLabel && card.srcLabel.length > 1), card && card.srcLabel);
ck("有跳转页签按钮", !!(card && card.jump && card.jump.tab), card && card.jump);
ck("层高于配方详情弹窗（z=10050）", !!(card && Number(card.zMask) > 10003), card && card.zMask);
ck("配方详情弹窗没被关掉", !!(card && card.stillRdOpen));

const shot1 = await send("Page.captureScreenshot", { format: "png" });
if (shot1 && shot1.data) {
  const fs = await import("node:fs");
  fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-mat-click.png", Buffer.from(shot1.data, "base64"));
  console.log("SHOT1 saved");
}

// 5) 关掉物品卡，点第二行（换个品类：行星/气云类材料），验证不同出产位置文案
await evaluate(`document.querySelector(".wi-x").click()`);
await new Promise(r => setTimeout(r, 300));
const pt2 = await evaluate(`(() => {
  const rows = Array.from(document.querySelectorAll(".wb-rd-panel .wb-mat-name"));
  if (rows.length < 2) return null;
  const b = rows[1].getBoundingClientRect();
  return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), act: rows[1].getAttribute("data-act") };
})()`);
if (pt2) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt2.x, y: pt2.y, button: "none", clickCount: 0 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt2.x, y: pt2.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt2.x, y: pt2.y, button: "left", clickCount: 1 });
  await new Promise(r => setTimeout(r, 450));
  const card2 = await evaluate(`(() => {
    const m = document.querySelector(".wi-mask");
    if (!m) return { open: false };
    const srcLabel = m.querySelector(".wi-src b");
    const nm = m.querySelector(".wi-nm");
    return { open: true, name: nm ? nm.textContent.trim() : null, srcLabel: srcLabel ? srcLabel.textContent.trim() : null,
             hasUsage: Array.from(m.querySelectorAll(".wi-sec-t")).some(n => /可制造|用途/.test(n.textContent)) };
  })()`);
  console.log("ITEM_CARD2", JSON.stringify(pt2.act), JSON.stringify(card2));
  ck("第二行也能弹卡", !!(card2 && card2.open));
  ck("第二行出产位置非空", !!(card2 && card2.srcLabel), card2 && card2.srcLabel);
}

// 6) ESC / 点遮罩关闭物品卡后工作台仍在
await evaluate(`document.querySelector(".wi-mask") && document.querySelector(".wi-mask").click()`);
await new Promise(r => setTimeout(r, 250));
const after = await evaluate(`({ mask: !!document.querySelector(".wi-mask"), rdOpen: window.NSK.UI.Workbench.rdIsOpen(), overlay: !!document.querySelector(".wb-overlay.active") })`);
console.log("AFTER_CLOSE", JSON.stringify(after));
ck("点遮罩关掉物品卡", !after.mask);
ck("工作台与详情窗仍开", after.rdOpen && after.overlay);

// 7) 多材料配方（用户在截图中看到的场景：标准钛材/银镍合金/重金属/稀有气体 四行）
//    走总装船坞页签，逐行点过去，逐个断言弹卡且出产位置互不相同。
const multi = await evaluate(`(() => {
  const NSK = window.NSK;
  NSK.UI.Workbench.close();
  NSK.UI.Workbench.open("3,2", function () { return ""; });
  NSK.UI.Workbench.handle("workbench:tab:component");
  const cards = Array.from(document.querySelectorAll(".wb-overlay.active .wb-recipe[data-act^='workbench:sel:']"));
  for (const c of cards) {
    const id = c.getAttribute("data-act").slice("workbench:sel:".length);
    NSK.UI.Workbench.handle("workbench:sel:" + id);
    const n = document.querySelectorAll(".wb-rd-panel .wb-mat").length;
    if (n >= 3) return { id: id, mats: n, names: Array.from(document.querySelectorAll(".wb-rd-panel .wb-mat-name")).map(x => x.textContent.trim()) };
  }
  return { err: "no recipe with >=3 materials", tried: cards.length };
})()`);
console.log("MULTI_SELECT", JSON.stringify(multi));
ck("找到 >=3 材料的配方", !!(multi && multi.mats >= 3), multi);
await new Promise(r => setTimeout(r, 450));

if (multi && multi.mats >= 3) {
  const labels = [];
  for (let i = 0; i < multi.mats; i++) {
    const rc = await evaluate(`(() => { const rows = document.querySelectorAll(".wb-rd-panel .wb-mat-name");
      if (rows.length <= ${i}) return null; const b = rows[${i}].getBoundingClientRect();
      return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), act: rows[${i}].getAttribute("data-act") }; })()`);
    if (!rc) { labels.push(null); continue; }
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rc.x, y: rc.y, button: "none", clickCount: 0 });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: rc.x, y: rc.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rc.x, y: rc.y, button: "left", clickCount: 1 });
    await new Promise(r => setTimeout(r, 380));
    const got = await evaluate(`(() => { const m = document.querySelector(".wi-mask"); if (!m) return null;
      const nm = m.querySelector(".wi-nm"), sb = m.querySelector(".wi-src b"), jp = m.querySelector(".wi-jump");
      return { name: nm && nm.textContent.trim(), src: sb && sb.textContent.trim(), jump: jp && jp.getAttribute("data-wijump") }; })()`);
    labels.push(got);
    if (i === 0) {
      const s2 = await send("Page.captureScreenshot", { format: "png" });
      if (s2 && s2.data) { const fs2 = await import("node:fs"); fs2.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-mat-click-multi.png", Buffer.from(s2.data, "base64")); console.log("SHOT2 saved"); }
    }
    await evaluate(`document.querySelector(".wi-mask") && document.querySelector(".wi-mask").click()`);
    await new Promise(r => setTimeout(r, 220));
  }
  console.log("MULTI_LABELS", JSON.stringify(labels));
  ck("每行都弹出物品卡", labels.every(x => x && x.name), labels.map(x => x && x.name));
  ck("每行出产位置非空", labels.every(x => x && x.src && x.src.length > 1), labels.map(x => x && x.src));
  ck("出产位置能区分品类（非全同一句）", new Set(labels.map(x => x && x.src)).size >= 2, labels.map(x => x && x.src));
  ck("每行都有跳转页签", labels.every(x => x && x.jump), labels.map(x => x && x.jump));
}

console.log("CONSOLE_ERRORS", errs.length, errs.slice(0, 5));
ck("无页面异常", errs.length === 0, errs.slice(0, 3));
console.log("RESULT " + pass + " pass / " + fail + " fail");
ws.close();
process.exit(fail ? 1 : 0);
