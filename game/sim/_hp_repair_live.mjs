// 血量条配色 + 修理是否生效 的实挂取证（2026-12-06）
// 真 Chrome CDP（临时 profile，不碰用户存档）。
//
// 目的：
//  ① 确认 .fl.shield/.armor/.hull 的 computed background 不是 transparent（= 「血量全黑」的根因是否已修）
//  ② 确认环形 stroke 有颜色
//  ③ A/B 对照同一条装备槽位：无修理 vs 装修理，同 wall-clock 看 hp 下降量与战报 repairPerSec
const CDP_HTTP = process.env.CDP_HTTP || "http://127.0.0.1:9225";
const SHOT = "C:/Users/Administrator/AppData/Local/Temp/nsk-hp-repair.png";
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
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, userGesture: true, awaitPromise: true }); if (r.exceptionDetails) return { __ex: r.exceptionDetails.text + " :: " + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || "") }; return r.result.value; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await send("Runtime.enable");

let pass = 0, fail = 0;
const ck = (name, ok, extra) => { if (ok) { pass++; console.log("  PASS", name, extra === undefined ? "" : "| " + JSON.stringify(extra)); } else { fail++; console.log("  FAIL", name, extra === undefined ? "" : "| " + JSON.stringify(extra)); } };

// 构造一场战斗。repair=true 时 mid/low 各插一件维修装备，武器槽一律不变（保证 DPS 相同）。
const build = (repair) => `(() => {
  const NSK = window.NSK, C = NSK.Core, E = NSK.Engine, D = NSK.Data;
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  s.starMap.nodes.forEach(n => { n.discovered = true; });
  let target = null;
  for (const n of s.starMap.nodes) { if (D.Raids && D.Raids.raidAt(s.starMap, n.id)) { target = n; break; } }
  if (!target) return { err: 'no raid node' };
  const m = s.members[0];
  if (!m) return { err: 'no member' };
  m.shipId = 'rookie_corvette';
  s.ships = s.ships || [];
  s.ships = [{ shipId: m.shipId, uid: 'u1', enhancementLevel: 0 }];
  m.shipUid = 'u1';
  // 只装高槽武器；mid/low 按开关决定是否装维修件（裸 itemId，引擎 resolve 支持）
  m.fitted = { high: ['t1_small_laser'], mid: ${repair ? "['t1_shield_booster']" : "[]"}, low: ${repair ? "['t1_armor_repairer']" : "[]"}, rig: [] };
  // 两组必须同一起点：显式把三防灌满（不依赖 defaultState 给的初值）
  (function () { const c = D.Ships.maxHpOf(m); m.hp = { shield: c.shield, armor: c.armor, structure: c.structure }; })();
  m.assignment = { type: 'combat', nodeId: target.id };
  m.status = 'combat';
  s.base.nodeId = target.id;
  s.res.ammo_laser = 5000; s.res.ammo_missile = 500; s.res.ammo_cannon = 500;
  s.res.fuel = 20000;
  s.curSystem = target.systemId;
  localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
  return { ok: true, nodeId: target.id, nodeName: target.name, fitted: m.fitted };
})()`;

// 读一次战况：hp + 战报里的维修/伤害速率（Core.load 走每 5s 自动存档，拿得到近实时值）
const read = `(() => {
  const C = window.NSK && window.NSK.Core;
  if (!C || !C.load) return { err: 'no Core.load' };
  const s = C.load();
  if (!s || !s.members) return { err: 'no save' };
  const m = s.members[0];
  const nid = Object.keys(s.battles || {})[0] || (m.assignment && m.assignment.nodeId) || null;
  const b = nid ? s.battles[nid] : null;
  return {
    nid,
    hp: { shield: m.hp.shield, armor: m.hp.armor, structure: m.hp.structure },
    maxHp: (function () { const x = NSK.Data.Ships.maxHpOf(m); return { shield: x.shield, armor: x.armor, structure: x.structure }; })(),
    hasBattle: !!b,
    repairPerSec: b ? b.repairPerSec : null,
    incomingDps: b ? b.incomingDps : null,
    dmgReduction: b ? b.dmgReduction : null,
    squadDps: b ? b.squadDps : null,
    waves: b ? b.waves : null,
    alive: !!m.assignment && !m.destroyed
  };
})()`;

async function run(repair, tag, ms) {
  const b = await ev(build(repair));
  if (!b || b.err) { console.log("BUILD ERR", tag, JSON.stringify(b)); return null; }
  await ev("location.hash='#system'; location.reload();");
  await sleep(2200);
  const t0 = await ev(read);
  await sleep(ms);
  const t1 = await ev(read);
  if (!t0 || t0.__ex || !t1 || t1.__ex) { console.log(tag, "READ FAIL t0=", JSON.stringify(t0), " t1=", JSON.stringify(t1)); return null; }
  console.log(tag, "build", JSON.stringify({ node: b.nodeName, fitted: b.fitted }));
  console.log(tag, "t0", JSON.stringify(t0.hp), "t1", JSON.stringify(t1.hp), "battle", JSON.stringify({ repair: t1.repairPerSec, inc: t1.incomingDps, red: t1.dmgReduction, dps: t1.squadDps }));
  const lost = (a, c) => (a.shield + a.armor + a.structure) - (c.shield + c.armor + c.structure);
  return { t0: t0.hp, t1: t1.hp, lost: lost(t0.hp, t1.hp), battle: t1, t0raw: t0 };
}

console.log("\n=== A/B：无修理 vs 有修理（同武器槽、同 wall-clock） ===");
const noRep = await run(false, "A/无修理", 9000);
const wiRep = await run(true, "B/有修理", 9000);

if (noRep && wiRep) {
  ck("A 组战报 repairPerSec === 0", (noRep.battle.repairPerSec || 0) === 0, noRep.battle.repairPerSec);
  ck("B 组战报 repairPerSec > 0（修理真进引擎）", (wiRep.battle.repairPerSec || 0) > 0, wiRep.battle.repairPerSec);
  ck("B 组掉血少于 A 组（修理抵减了净伤）", wiRep.lost < noRep.lost, { A_掉血: Math.round(noRep.lost), B_掉血: Math.round(wiRep.lost) });
  console.log("  掉血对比 A/B =", Math.round(noRep.lost), "/", Math.round(wiRep.lost), "差 =", Math.round(noRep.lost - wiRep.lost));
}

// 打开弹窗：只在「有修理」那一场之后跑（DOM 里必然有战斗）
await ev("document.querySelectorAll('.bo-backdrop').forEach(n=>n.remove());");
const opened = await ev(`(() => { const b = document.querySelector('.bo-entry'); if (!b) return { err: 'no entry' }; b.click(); return { ok: true }; })()`);
await sleep(600);
console.log("open panel", JSON.stringify(opened));

const css = await ev(`(() => {
  const root = document.querySelector('.bo-modal');
  if (!root) return { err: 'no modal' };
  const g = (sel, prop) => { const n = root.querySelector(sel); if (!n) return null; return getComputedStyle(n)[prop]; };
  const barW = (sel) => { const n = root.querySelector(sel); return n ? { w: n.style.width, bg: getComputedStyle(n).backgroundColor } : null; };
  const cs = getComputedStyle(root);
  return {
    varShield: cs.getPropertyValue('--bo-shield').trim(),
    varArmor: cs.getPropertyValue('--bo-armor').trim(),
    varHull: cs.getPropertyValue('--bo-hull').trim(),
    flShield: barW('.bo-side.player .bo-bar .fl.shield'),
    flArmor: barW('.bo-side.player .bo-bar .fl.armor'),
    flHull: barW('.bo-side.player .bo-bar .fl.hull'),
    ringStroke: g('.bo-ring .val.shield', 'stroke'),
    legendShield: g('.bo-legend .shield i', 'backgroundColor'),
    miniShield: barW('.bo-mini .fl.shield'),
    // 面板上「我方」三条的数值文字：分母必须是含技能/rig/科研的真上限，否则掉血也会显示 100%
    playerBars: Array.from(root.querySelectorAll('.bo-side.player .bo-bar')).map(n => n.textContent.replace(/\\s+/g, ' ').trim()),
    legend: Array.from(root.querySelectorAll('.bo-legend span')).map(n => n.textContent.replace(/\\s+/g, ' ').trim()),
    // 同口径对照：面板分母应与 maxHpOf(m, state) 一致（这是引擎 refreshHpCaps 用的口径）
    expect: (function () {
      const C = window.NSK.Core;
      const s = C && C.load ? C.load() : null;
      if (!s || !s.members) return null;
      const m = s.members[0];
      return { hp: { ...m.hp }, withState: window.NSK.Data.Ships.maxHpOf(m, s), noState: window.NSK.Data.Ships.maxHpOf(m) };
    })()
  };
})()`);
console.log("CSS", JSON.stringify(css, null, 1));

if (css && !css.err) {
  ck("弹窗能取到 --bo-shield", !!css.varShield && css.varShield !== "", css.varShield);
  const opaque = (c) => !!c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent";
  ck("护盾条有背景色（不是黑/透明）", opaque(css.flShield && css.flShield.bg), css.flShield && css.flShield.bg);
  ck("装甲条有背景色", opaque(css.flArmor && css.flArmor.bg), css.flArmor && css.flArmor.bg);
  ck("结构条有背景色", opaque(css.flHull && css.flHull.bg), css.flHull && css.flHull.bg);
  ck("三色互不相同", new Set([css.flShield && css.flShield.bg, css.flArmor && css.flArmor.bg, css.flHull && css.flHull.bg]).size === 3);
  ck("环形 stroke 有颜色", !!css.ringStroke && css.ringStroke !== "none", css.ringStroke);
  ck("图例小方块有背景色", opaque(css.legendShield), css.legendShield);
  ck("敌舰迷你条盾色有背景", opaque(css.miniShield && css.miniShield.bg), css.miniShield && css.miniShield.bg);
  // 分母必须与 maxHpOf(m, state) 同口径（引擎 refreshHpCaps 也是这个口径），且百分比与 hp 自洽
  const nums = (css.playerBars || []).map(t => (t.match(/(\d+)\s*\/\s*(\d+)\s*\((\d+)%\)/) || []).slice(1).map(Number));
  ck("我方三条都能解出 当前/上限/%", nums.length === 3 && nums.every(a => a.length === 3), css.playerBars);
  const ex = css.expect;
  if (ex) {
    const R = Math.round;
    ck("分母 === maxHpOf(m,state).shield", nums[0] && nums[0][1] === R(ex.withState.shield), { 面板: nums[0] && nums[0][1], 引擎: ex.withState.shield, 旧口径: ex.noState.shield });
    ck("分母口径与引擎一致（三防）", nums.length === 3
      && nums[0][1] === R(ex.withState.shield) && nums[1][1] === R(ex.withState.armor) && nums[2][1] === R(ex.withState.structure),
      { 面板: nums.map(a => a[1]), 引擎: [R(ex.withState.shield), R(ex.withState.armor), R(ex.withState.structure)] });
    // 百分比不能把 hp 盖成 100%：若 hp < 上限，显示必须 <100
    const anyHurt = ex.hp.shield < ex.withState.shield - 1 || ex.hp.armor < ex.withState.armor - 1 || ex.hp.structure < ex.withState.structure - 1;
    ck(anyHurt ? "有掉血时百分比确实 <100（没有假满血）" : "此刻恰为满血，跳过假满血断言",
      anyHurt ? nums.some(a => a[2] < 100) : true, { hp: ex.hp, max: ex.withState, 面板: nums });
  }
}

const sh = await send("Page.captureScreenshot", { format: "png" });
if (sh && sh.data) { const fs = await import("node:fs"); fs.writeFileSync(SHOT, Buffer.from(sh.data, "base64")); console.log("SHOT", SHOT); }

const errs = events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
  .map(e => e.method === "Runtime.exceptionThrown" ? "EXC: " + ((e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description) || e.params.exceptionDetails.text) : "CONSOLE: " + e.params.args.map(a => a.value || a.description).join(" "));
console.log("\nCONSOLE_ERRORS", errs.length, errs.slice(0, 5));
console.log("\n=== RESULT", pass, "pass /", fail, "fail ===");
ws.close();
process.exit(fail ? 1 : 0);
