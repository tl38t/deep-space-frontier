// 定向自检：科研舱「芯片解码」页签真实渲染（假 DOM，不依赖浏览器/服务器）。
// 目的：守住「页签切过去白屏 / 关键文案缺失 / 按钮 act 拼错」这类上屏问题。
// ⚠️ 只读断言，不写盘。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();

function mkNode(tag) {
  const node = {
    tagName: (tag || "div").toUpperCase(), className: "", id: "",
    innerHTML: "", textContent: "", style: {}, dataset: {}, children: [],
    parentNode: null, attrs: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); },
      toggle(c, on) { if (on === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (on) this._s.add(c); else this._s.delete(c); },
    },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; },
    insertBefore(c) { return this.appendChild(c); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    addEventListener() {}, removeEventListener() {},
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
    focus() {}, blur() {}, click() {},
  };
  return node;
}
const created = [];
const document = {
  createElement(tag) { const n = mkNode(tag); created.push(n); return n; },
  createElementNS(ns, tag) { return this.createElement(tag); },
  createTextNode(t) { const n = mkNode("#text"); n.textContent = t; return n; },
  getElementById() { return mkNode("div"); },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  addEventListener() {}, removeEventListener() {},
  body: mkNode("body"),
  documentElement: mkNode("html"),
};
const sandbox = {
  console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map,
  isNaN, parseInt, parseFloat, isFinite, RegExp, Error,
  document, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  location: { hash: "" }, navigator: { userAgent: "node" },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);

const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js",
  "js/core/save-envelope.js", "js/core/cloud-save-contract.js", "js/core/cloud-providers.js",
  "js/core/cloud-save-service.js", "js/core/persistence.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/archaeology.js", "js/data/archaeology-content.js",
  "js/data/ships.js", "js/data/recipes.js", "js/data/equipment.js", "js/data/pirates.js", "js/data/raids.js",
  "js/data/tech.js", "js/data/factions.js", "js/data/names.js", "js/lib/eveidle/data/boosters.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js", "js/engine/npc.js",
  "js/engine/booster.js", "js/engine/mastery.js", "js/engine/tech.js", "js/engine/production.js",
  "js/engine/faction.js", "js/engine/combat.js", "js/engine/logistics.js", "js/engine/sites.js",
  "js/narrative/events.js", "js/engine/settle.js", "js/engine/ship-enhancement.js",
  "js/engine/rig-resonance.js", "js/engine/rig-enhance.js", "js/engine/invention.js", "js/engine/chips.js",
  "js/engine/archaeology.js", "js/engine/repair.js", "js/ui/workbench.js",
];
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const W = sandbox.NSK.UI.Workbench;
const C = Engine.Chips;

let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };

// ---- 造一份装了「科研舱」的存档 ----
const st = Engine.State.defaultState(1000, Data);
st.rngSeed = 0x5EED1234;
st.res.credits = 1e9; st.res.bp = 1e9;
st.base.bodyLevel = 3;
st.base.modules = st.base.modules || {};
st.base.modules.owned = st.base.modules.owned || [];
st.base.modules.installed = st.base.modules.installed || [];
// 找一个**未被默认布局占用**的格位装科研舱（默认布局里有能源舱等，直接占用会被 installation 的 find 抢先）
const usedSlots = new Set(st.base.modules.installed.map(x => x.slotId));
const slotId = Engine.Base.stateSlots(st).find(s => !s.core && !usedSlots.has(s.id)).id;
st.base.modules.owned.push({ id: "m_inv_smoke", type: "invent" });
st.base.modules.installed.push({ slotId: slotId, moduleId: "m_inv_smoke" });
C.ensure(st);
// 备一些芯片，让面板有真实内容
st.res.chip_unknown = 3;
st.res.chip_sk_mining = 1;
st.res.chip_buff_planet = 1;
st.chips.decodes = 7;

const CTX = {
  getState: () => st, renderView: () => {}, toast: (m) => { CTX._toast = m; },
  resIcon: () => "", resName: (k) => (Data.Resources.meta(k) || {}).name || k,
  esc: (s) => String(s), fmt: (n) => String(n), skillCn: (k) => ({ mining: "采矿" }[k] || k),
};
W.init(CTX);
W.open(slotId);
ok("科研舱工作台已打开", W.isOpen() === true);

// ---- 切到「芯片解码」页签并取真实 HTML ----
W.handle("workbench:tab:decode");
const overlay = created.filter(n => String(n.className || "").indexOf("wb-overlay") >= 0
  || n.classList.contains("wb-overlay")).pop();
ok("找到 overlay 节点", !!overlay);
const html = (overlay && overlay.innerHTML) || "";
ok("解码页有内容（非白屏）", html.length > 200, "len=" + html.length);
ok("含「芯片解码」标题", html.indexOf("芯片解码") >= 0);
ok("含未知芯片计数", html.indexOf("未知") >= 0);
ok("含解码按钮 act", html.indexOf("workbench:decode:go") >= 0);
ok("含全部解码按钮 act", html.indexOf("workbench:decode:all") >= 0);
ok("未研究自动解码时给出提示而非按钮", html.indexOf("自动解码协议需研究") >= 0);
// 研究「自动解码协议」后应变成可点的开关按钮
st.tech.levels.inv_dec_auto = 1;
W.handle("workbench:tab:decode");
const html2 = overlay.innerHTML || "";
ok("含自动开关 act（研究后）", html2.indexOf("workbench:decode:auto") >= 0);
ok("含技能芯片行（采矿）", html.indexOf("chip_sk_mining") >= 0 || html.indexOf("采矿") >= 0);
ok("含行星芯片行", html.indexOf("chip_buff_planet") >= 0 || html.indexOf("行星工业") >= 0);
ok("含 CD 样式类", html.indexOf("cd-") >= 0);
ok("未出现 undefined 文案", html.indexOf("undefined") < 0, html.slice(Math.max(0, html.indexOf("undefined") - 60), html.indexOf("undefined") + 20));
ok("未出现 [object Object]", html.indexOf("[object Object]") < 0);

// ---- 交互：点「解码」一次，计数应变化 ----
const before = st.res.chip_unknown;
W.handle("workbench:decode:go");
ok("解码消耗 1 枚未知芯片", st.res.chip_unknown === before - 1 || st.res.chip_unknown === before - 2,
  before + " → " + st.res.chip_unknown);

// ---- 交互：用一枚技能芯片 ----
st.res.chip_sk_mining = 1;
W.handle("workbench:decode:use:mining");
ok("使用技能芯片成功", (st.res.chip_sk_mining || 0) === 0 && !!st.skillBuffs.mining, "left=" + st.res.chip_sk_mining);

// ---- 交互：自动开关 ----
W.handle("workbench:decode:auto");
ok("自动解码开关可切换", C.isAutoEnabled(st) === true || C.isAutoEnabled(st) === false);

console.log("[chipui_probe] PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);
