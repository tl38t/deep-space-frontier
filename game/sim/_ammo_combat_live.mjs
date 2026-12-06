// ================================================================
// 弹药「进战斗立刻清空」实挂回归（2026-12-06 用户报障）
// ----------------------------------------------------------------
// 真 Chrome headless + CDP + 临时 profile（绝不碰用户存档）。
// 复现路径：纯 T1 导弹库存（res 计数、不进实例栈）→ 派遣开战 → 页面自身 settle 多 tick
//           → 读回存档，弹药必须按量递减，**不得归 0**。
// 对照组：旧实现下第一次 writeAmmoUsage 就 syncMirror 覆盖成 0。
//
// 断言：
//  A. 开战后 res.ammo_missile 仍 > 0 且 <= 初始值（不清零）
//  B. 手动连续 settle（+3s ×10）单调不增、仍在合理区间
//  C. 未使用的激光/炮台弹药不被导弹结算牵连清零
//  D. console 无异常
// ================================================================
const CDP_HTTP = process.env.CDP_HTTP || "http://127.0.0.1:9236";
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
await send("Runtime.enable");
await sleep(600);

let pass = 0, fail = 0;
const ok = (n, c, extra) => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + (extra !== undefined ? "  => " + JSON.stringify(extra) : "")); } };

// ---------- 造档：纯 T1 导弹 1200 发 + 装配导弹发射器 + 派遣 ----------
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
  // 只装导弹发射器（高槽），避免激光/炮台混入消耗
  m.fitted = m.fitted || {};
  m.fitted.high = ['t1_light_missile_launcher'];
  m.fitted.mid = []; m.fitted.low = []; m.fitted.rig = [];
  m.assignment = { type: 'combat', nodeId: target.id };
  m.status = 'combat';
  s.base.nodeId = target.id;
  s.res.ammo_missile = 1200;
  s.res.ammo_laser = 500;
  s.res.ammo_cannon = 500;
  s.res.fuel = 9000;
  // 纯 T1：清空实例栈，标记已迁移（等价用户档：T1 只在 res）
  s.ammo = []; s.ammoSeq = 0; s.ammoBootstrapped = true;
  s.curSystem = target.systemId;
  s.lastBattles = {}; s.combatEndReason = {};
  localStorage.setItem(C.SAVE_KEY, C.encodeLocalSave(s));
  return { ok: true, nodeId: target.id, nodeName: target.name, memberId: m.id, shipId: m.shipId };
})()`);
console.log("BUILD", JSON.stringify(build));
if (!build || build.err || build.__ex) { console.log("abort"); ws.close(); process.exit(1); }

await ev("location.hash='#system'; location.reload();");
await sleep(3000);
for (let i = 0; i < 10; i++) { await ev("1"); await sleep(700); }

// ---------- A. 页面自身结算 10+ tick 后仍不该清零 ----------
const snapA = await ev(`(() => {
  const C = NSK.Core, E = NSK.Engine, D = NSK.Data;
  const raw = localStorage.getItem(C.SAVE_KEY);
  const s = C.decodeLocalSave(raw);
  const Cb = E.Combat;
  const prep = (Cb && Cb.prepareNode) ? Cb.prepareNode(s, ${JSON.stringify(build.nodeId)}, null) : null;
  return {
    missile: s.res.ammo_missile, laser: s.res.ammo_laser, cannon: s.res.ammo_cannon,
    stackMissile: (NSK.Core.AmmoStacks ? NSK.Core.AmmoStacks.getSelectedCount(s, 'missile') : null),
    ammoRateMissile: prep && prep.ammoRate ? prep.ammoRate.missile : null,
    ammoRateLaser: prep && prep.ammoRate ? prep.ammoRate.laser : null,
    fighters: (function(){ try { return (Cb.prepareNode(s, ${JSON.stringify(build.nodeId)}, null) || {}).weapons ? Cb.prepareNode(s, ${JSON.stringify(build.nodeId)}, null).weapons.length : -1; } catch(e) { return 'ERR'; } })(),
    battle: s.battles && s.battles[${JSON.stringify(build.nodeId)}] ? Object.assign({}, s.battles[${JSON.stringify(build.nodeId)}]) : null
  };
})()`);
console.log("SNAP-A", JSON.stringify(snapA));

console.log("\n=== A. 页面跑了 ~10 tick 后 ===");
ok("导弹未被清零", snapA.missile > 0, snapA);
ok("导弹不超过初始 1200", snapA.missile <= 1200, snapA.missile);
ok("激光未被牵连清零", snapA.laser > 0, snapA.laser);
ok("炮台未被牵连清零", snapA.cannon > 0, snapA.cannon);

// ---------- B. 手动连续 settle（纯函数，+3s ×10），检查单调性 ----------
const snapB = await ev(`(() => {
  const C = NSK.Core, E = NSK.Engine;
  const s = C.decodeLocalSave(localStorage.getItem(C.SAVE_KEY));
  const series = [];
  let now = Date.now();
  for (let i = 0; i < 10; i++) {
    now += 3000;
    try { E.Settle.settle(s, now); } catch (e) { return { err: String(e && e.message || e) }; }
    series.push(s.res.ammo_missile);
  }
  return { series: series, final: s.res.ammo_missile, laser: s.res.ammo_laser, cannon: s.res.ammo_cannon,
           stack: NSK.Core.AmmoStacks.getSelectedCount(s, 'missile') };
})()`);
console.log("SNAP-B", JSON.stringify(snapB));

console.log("\n=== B. 连续 10 次 settle（每次 +3s） ===");
if (snapB.err) { ok("settle 不抛异常", false, snapB.err); }
else {
  ok("settle 不抛异常", true);
  const mono = snapB.series.every((v, i) => i === 0 || v <= snapB.series[i - 1] + 1e-9);
  ok("弹量单调不增", mono, snapB.series);
  ok("10 次后仍有余弹", snapB.final > 0, snapB.final);
  ok("回写后栈 <= res（不变量）", snapB.stack <= snapB.final + 1e-9, { stack: snapB.stack, res: snapB.final });
  ok("激光仍未被牵连", snapB.laser > 0, snapB.laser);
  ok("炮台仍未被牵连", snapB.cannon > 0, snapB.cannon);
}

// ---------- C. console 异常 ----------
const errs = events.filter(e => e.method === "Runtime.exceptionThrown");
console.log("\n=== C. 控制台 ===");
ok("无未捕获异常", errs.length === 0, errs.slice(0, 2).map(e => e.params && e.params.exceptionDetails && e.params.exceptionDetails.text));

console.log("\n================================================");
console.log(fail === 0 ? `ALL PASS: ${pass} / 0 fail` : `FAIL: ${pass} pass / ${fail} fail`);
ws.close();
process.exit(fail === 0 ? 0 : 1);
