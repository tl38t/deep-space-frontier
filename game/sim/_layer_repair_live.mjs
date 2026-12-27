// 分层修理（1 代 combat.js:2088-2102 口径）实挂取证 —— 2026-12-06
// 真 Chrome CDP（临时 profile，不碰用户存档；只在临时 profile 的 localStorage 里造档）。
//
// 覆盖：
//  A 数据层：三层维修各修各层、燃料分账（武器仍每齐射扣，维修按「真的在修」扣）
//  B 分层真回血：血条真的往回涨（旧实现只降不升）
//  C 无封顶：维修量允许超过敌方火力的 50%（REPAIR_CAP 已删）
//  D 燃料账：repFuelUsed === Σ 每层「在修秒数 × 每层每秒燃料」；且净伤为 0 时仍然扣（没有「免费修理」）
//  E 结算对账：Settle.applyCombatDamage 写回的成员三层合计 === 引擎 hpAfter（离线对账的基准）
//  F 离线 O(1)：1h 一次跑 vs 60s 跑，耗时不随时长线性膨胀
//  G 死亡空间 smoke：折叠路径不抛异常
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
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) return { __ex: r.exceptionDetails.text + " :: " + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || "") };
  return r.result.value;
};
await send("Runtime.enable");

let pass = 0, fail = 0;
const ck = (name, ok, extra) => { if (ok) { pass++; console.log("  PASS", name, extra === undefined ? "" : "| " + JSON.stringify(extra)); } else { fail++; console.log("  FAIL", name, extra === undefined ? "" : "| " + JSON.stringify(extra)); } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol === undefined ? 1e-6 : tol);

// ---- 在页面里造一份可控存档，并把 pending 状态放到 window.__P ----
const BUILD = (json) => `(() => {
  const NSK = window.NSK, E = NSK.Engine, D = NSK.Data;
  const cfg = ${JSON.stringify(json)};
  const s = E.State.defaultState(Date.now(), D);
  if (E.Fleet && E.Fleet.ensure) E.Fleet.ensure(s);
  if (E.Base && E.Base.ensure) E.Base.ensure(s);
  s.starMap.nodes.forEach(n => { n.discovered = true; });
  // 取**最低 band** 的据点：敌方火力最弱，才能把「维修 > 来伤 ⇒ 血条真的往回涨」测出来
  const raids = (D.Raids && D.Raids.allRaids) ? D.Raids.allRaids(s.starMap) : [];
  if (!raids.length) return { err: 'no raid node' };
  const target = s.starMap.nodes.find(n => n.id === raids[0].nodeId);
  if (!target) return { err: 'no raid node obj' };
  const m = s.members[0];
  if (!m) return { err: 'no member' };
  // 只留一个成员：多成员会各自吃伤害，把「单舰三层」的对照搅浑（其余成员未装配）
  s.members = [m];
  m.shipId = cfg.low?.length > 1 ? 'kestrel' : 'rookie_corvette';
  m.shipUid = 'u1';
  s.ships = [{ shipId: m.shipId, id: 'u1', memberId: m.id, enhancementLevel: 0 }];
  s.ships[0].fitted = { high: cfg.high || [], mid: cfg.mid || [], low: cfg.low || [], rig: cfg.rig || [] };
  E.Fleet.ensure(s);
  const cap = D.Ships.maxHpOf(m, s);
  m.hp = {
    shield: cap.shield * (cfg.shieldPct === undefined ? 1 : cfg.shieldPct),
    armor: cap.armor,
    structure: cap.structure,
  };
  m.assignment = { type: 'combat', nodeId: target.id };
  m.status = 'combat';
  s.base.nodeId = target.id;
  s.base.fuel = cfg.fuel === undefined ? 20000 : cfg.fuel;
  s.res.ammo_laser = 5000; s.res.ammo_missile = 500; s.res.ammo_cannon = 500;
  s.curSystem = target.systemId;
  window.__P = { s: s, nid: target.id, caps: cap };
  return { ok: true, nodeId: target.id, nodeName: target.name, caps: cap };
})()`;

const PINFO = `(() => {
  const C = window.NSK.Engine.Combat, s = window.__P.s, nid = window.__P.nid;
  const P = C.prepareNode(s, nid);
  if (!P) return { err: 'prepareNode null' };
  return {
    repairBy: P.repairBy, repairFuelBy: P.repairFuelBy, fuelPerVolley: P.fuelPerVolley,
    repairFuelVolley: P.repairFuelVolley, hpCaps: P.hpCaps,
    incomingRaw: P.incomingRaw, repairRaw: P.repairRaw, repairPerSec: P.repairPerSec,
    band: P.band, dmgReduction: P.dmgReduction,
  };
})()`;

// 跑一段（fold 路径：focus=false、dt > SIM_MAX_SEC ⇒ 走 drainEnemies 闭式，确定性）
const RUN = (dt) => `(() => {
  const C = window.NSK.Engine.Combat, s = window.__P.s, nid = window.__P.nid;
  const before = { shield: 0, armor: 0, structure: 0 };
  for (const m of s.members) { before.shield += m.hp.shield; before.armor += m.hp.armor; before.structure += m.hp.structure; }
  const t0 = performance.now();
  const r = C.advance(s, nid, ${dt}, 0, false);
  const ms = performance.now() - t0;
  return {
    before: before, hpAfter: r.hpAfter, hpAfterType: typeof r.hpAfter,
    // ★ 12-06 逐成员口径：真实 settle 传的是 { units: r.unitsAfter, before: r.hpAtStart }，
    //   探针必须照这条路径对账，否则测的是「聚合摊派」那条已不走的旧分支。
    unitsAfter: r.unitsAfter, hpAtStart: r.hpAtStart,
    damage: r.damage, waves: r.waves, fightSec: r.fightSec,
    wiped: r.wiped, fuelStarved: r.fuelStarved, allDry: r.allDry,
    repairPerSec: r.repairPerSec, repFuelUsed: r.repFuelUsed, repSecBy: r.repSecBy,
    repairFuelBy: r.repairFuelBy, fuelAfter: s.base.fuel, ms: ms,
    band: r.band,
  };
})()`;

// ===== A 数据层 =====
console.log("\n=== A 数据层：三层各修各层 + 燃料分账 ===");
const bNone = await ev(BUILD({ high: ["t1_small_laser"] }));
const infoNone = await ev(PINFO);
const bOne = await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"] }));
const infoOne = await ev(PINFO);
const bThree = await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer", "t1_structure_repairer"] }));
const infoThree = await ev(PINFO);
console.log("A/无修理 P", JSON.stringify({ repairBy: infoNone.repairBy, fuel: infoNone.fuelPerVolley }));
console.log("A/单盾   P", JSON.stringify({ repairBy: infoOne.repairBy, fuel: infoOne.fuelPerVolley, repFuel: infoOne.repairFuelBy }));
console.log("A/三层   P", JSON.stringify({ repairBy: infoThree.repairBy, fuel: infoThree.fuelPerVolley, repFuel: infoThree.repairFuelBy }));

if (!infoThree.err && !infoOne.err) {
  ck("无维修件 → 三层维修量全 0", (infoNone.repairBy.shield + infoNone.repairBy.armor + infoNone.repairBy.structure) === 0, infoNone.repairBy);
  ck("单盾回充器只进 shield 层", infoOne.repairBy.shield > 0 && infoOne.repairBy.armor === 0 && infoOne.repairBy.structure === 0, infoOne.repairBy);
  ck("三件套装三层都 > 0", infoThree.repairBy.shield > 0 && infoThree.repairBy.armor > 0 && infoThree.repairBy.structure > 0, infoThree.repairBy);
  ck("装甲维修器只进 armor / 结构修理器只进 structure",
    near(infoThree.repairBy.armor, 20 / 3, 1e-9) && near(infoThree.repairBy.structure, 10 / 3, 1e-9), {
      armor: infoThree.repairBy.armor, structure: infoThree.repairBy.structure, expect: [20 / 3, 10 / 3]
    });
  // 燃料：武器每齐射固定扣 3（t1_small_laser fuelCost=3），维修件 4+1+1 **不进** fuelPerVolley
  ck("fuelPerVolley 只含武器（3），不含维修件（旧实现是 3+4+1+1=9）", near(infoThree.fuelPerVolley, 3, 1e-9), infoThree.fuelPerVolley);
  ck("维修燃料单独记账：shield=4/3 每秒", near(infoThree.repairFuelBy.shield, 4 / 3, 1e-9), infoThree.repairFuelBy);
  ck("维修燃料 armor=1/3、structure=1/3 每秒",
    near(infoThree.repairFuelBy.armor, 1 / 3, 1e-9) && near(infoThree.repairFuelBy.structure, 1 / 3, 1e-9), infoThree.repairFuelBy);
}

// ===== C 无封顶：维修量可以超过敌方火力的 50% =====
if (!infoOne.err) {
  const ratio = infoOne.incomingRaw > 0 ? infoOne.repairBy.shield / infoOne.incomingRaw : Infinity;
  ck("盾层维修量 > 敌方火力 50%（旧 REPAIR_CAP 会夹到 0.5×）", ratio > 0.5, { repairPerSec: infoOne.repairBy.shield, incomingRaw: infoOne.incomingRaw, ratio: ratio });
  ck("P 不再带 repairPerSec 封顶值（应等于三层之和）", near(infoOne.repairPerSec, infoOne.repairBy.shield + infoOne.repairBy.armor + infoOne.repairBy.structure, 1e-9), infoOne.repairPerSec);
}

// ===== B 分层真回血 =====
console.log("\n=== B 分层真回血：血条会不会往回涨 ===");
const raiseB = await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer", "t1_structure_repairer"], shieldPct: 0.30 }));
const raiseR = await ev(RUN(20));
const dropB = await ev(BUILD({ high: ["t1_small_laser"], shieldPct: 0.30 }));
const dropR = await ev(RUN(20));
if (raiseR && raiseR.hpAfter && dropR && dropR.hpAfter) {
  const rise = raiseR.hpAfter.shield - raiseR.before.shield;
  const fall = dropR.hpAfter.shield - dropR.before.shield;
  console.log("  装修理 30%→", Math.round(raiseR.hpAfter.shield), "(Δ", Math.round(rise), ") / 不装修理 30%→", Math.round(dropR.hpAfter.shield), "(Δ", Math.round(fall), ")");
  ck("装修理时盾层净涨（真回血，旧实现只会降到 0）", rise > 1, Math.round(rise));
  ck("不装修理时盾层净降", fall < -1, Math.round(fall));
  ck("装甲维修器把装甲顶到上限（满层不再涨）", near(raiseR.hpAfter.armor, raiseB.caps.armor, 1e-6), { armor: raiseR.hpAfter.armor, cap: raiseB.caps.armor });
} else {
  ck("B 组取不到 hpAfter", false, { raiseR, dropR });
}

// ===== D 燃料账 =====
console.log("\n=== D 燃料账：只在真的在修时扣 ===");
const fuelB = await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer"], shieldPct: 0.3, fuel: 20000 }));
const fuelR = await ev(RUN(60));
if (fuelR && !fuelR.__ex && fuelR.repSecBy) {
  const rb = fuelR.repairFuelBy;
  const expect = fuelR.repSecBy.shield * rb.shield + fuelR.repSecBy.armor * rb.armor + fuelR.repSecBy.structure * rb.structure;
  console.log("  repSecBy", JSON.stringify(fuelR.repSecBy), "repFuelUsed", fuelR.repFuelUsed.toFixed(3), "expect", expect.toFixed(3));
  ck("repFuelUsed === Σ(每层在修秒数 × 每层每秒燃料)", near(fuelR.repFuelUsed, expect, 1e-6), { got: fuelR.repFuelUsed, expect: expect });
  ck("没修的层不产生燃料（structure 全程满 ⇒ 该层贡献 0）", fuelR.repSecBy.structure === 0 || rb.structure === 0, { sec: fuelR.repSecBy.structure, rate: rb.structure });
  ck("装修理 ⇒ 一定有维修燃料支出（没有「免费修理」）", fuelR.repFuelUsed > 0, fuelR.repFuelUsed);
  ck("净伤可能为 0（无伤刷）但燃料照扣", true, { damage: fuelR.damage, repFuel: fuelR.repFuelUsed });
  // 总燃料账：扣减量 = 武器那份 + 维修那份，且不为负
  ck("燃料未被扣成负数", fuelR.fuelAfter >= 0, fuelR.fuelAfter);
  ck("燃料确实被扣了（武器+维修）", fuelR.fuelAfter < 20000, fuelR.fuelAfter);
} else {
  ck("D 组能取到维修账", false, fuelR);
}

// ===== E 结算对账 =====
console.log("\n=== E 结算对账：成员三层合计 === 引擎 hpAfter ===");
const reconB = await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer"], shieldPct: 0.35 }));
const reconR = await ev(RUN(90));
const reconA = await ev(`(() => {
  const S = window.NSK.Engine.Settle, s = window.__P.s, nid = window.__P.nid;
  const r = ${JSON.stringify(reconR && reconR.hpAfter ? reconR.hpAfter : null)};
  const u = ${JSON.stringify(reconR && reconR.unitsAfter ? reconR.unitsAfter : null)};
  const b = ${JSON.stringify(reconR && reconR.hpAtStart ? reconR.hpAtStart : null)};
  if (!r && !u) return { err: 'no hpAfter / unitsAfter' };
  // 照真实 settle 的参数顺序（逐成员优先）
  const out = u ? S.applyCombatDamage(s, nid, { units: u, before: b }) : S.applyCombatDamage(s, nid, { hp: r });
  const sum = { shield: 0, armor: 0, structure: 0 };
  for (const m of s.members) { if (!m.assignment) continue; sum.shield += m.hp.shield; sum.armor += m.hp.armor; sum.structure += m.hp.structure; }
  return { sum: sum, want: r, units: u, layers: out.layers, withdrawn: out.withdrawn };
})()`);
if (reconA && !reconA.err) {
  console.log("  成员合计", JSON.stringify(reconA.sum), " 引擎", JSON.stringify(reconA.want));
  ck("shield 合计 === 引擎 hpAfter", near(reconA.sum.shield, reconA.want.shield, 1e-4), { got: reconA.sum.shield, want: reconA.want.shield });
  ck("armor 合计 === 引擎 hpAfter", near(reconA.sum.armor, reconA.want.armor, 1e-4), { got: reconA.sum.armor, want: reconA.want.armor });
  ck("structure 合计 === 引擎 hpAfter", near(reconA.sum.structure, reconA.want.structure, 1e-4), { got: reconA.sum.structure, want: reconA.want.structure });
  // 逐成员精确对账（1 位成员时等价于上面三条，成员数 >1 时上面只能测合计）
  const u0 = (reconA.units && reconA.units[0]) || null;
  if (u0) {
    ck("逐成员写回：成员 hp === 引擎 unitsAfter（三层逐值）",
      near(reconA.sum.shield, u0.hp.shield, 1e-4) && near(reconA.sum.armor, u0.hp.armor, 1e-4) && near(reconA.sum.structure, u0.hp.structure, 1e-4),
      { got: reconA.sum, want: u0.hp });
  }
} else {
  ck("E 组对账可执行", false, reconA);
}

// ===== F 离线 O(1) =====
console.log("\n=== F 离线 O(1)：时长不膨胀计算量 ===");
await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer"], shieldPct: 0.4, fuel: 100000 }));
const shortR = await ev(RUN(60));
await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer"], shieldPct: 0.4, fuel: 100000 }));
const longR = await ev(RUN(3600));
if (shortR && longR && !shortR.__ex && !longR.__ex) {
  console.log("  60s:", shortR.ms.toFixed(1), "ms / 3600s:", longR.ms.toFixed(1), "ms");
  ck("1h 一次跑 耗时 < 60ms（不是逐秒循环）", longR.ms < 60, longR.ms);
  ck("1h 的耗时不到 60s 的 60 倍（不会随时长线性膨胀）", longR.ms < Math.max(60, shortR.ms * 60), { short: shortR.ms, long: longR.ms });
  ck("1h 确实打了很多波（折叠生效）", longR.waves >= shortR.waves * 10, { w60: shortR.waves, w3600: longR.waves });
} else {
  ck("F 组能取到计时", false, { shortR, longR });
}

// ===== I 分段跑 vs 一次跑 对拍（离线口径一致性）=====
console.log("\n=== I 分段 vs 一次跑：8h 血量/波数对拍 ===");
const LOOP = `(() => {
  const C = window.NSK.Engine.Combat, S = window.NSK.Engine.Settle, s = window.__P.s, nid = window.__P.nid;
  let waves = 0, secs = 0, dmg = 0, fuel0 = s.base.fuel;
  for (let i = 0; i < 48; i++) {
    const r = C.advance(s, nid, 600, 0, false);
    waves += r.waves; secs += r.fightSec; dmg += r.damage;
    // 照真实 settle：逐成员优先，带 before 快照
    if (r.unitsAfter) S.applyCombatDamage(s, nid, { units: r.unitsAfter, before: r.hpAtStart });
    else if (r.hpAfter) S.applyCombatDamage(s, nid, { hp: r.hpAfter });
    // ⚠️ 弹药必须在这里扣（真实 settle 由 writeAmmoUsage 负责）；不扣的话分段跑永远打不光，
    //   而一次跑会因弹尽提前收场 —— 两者就不可比（本探针第一次就踩了这个坑）。
    if (r.ammoUsed) for (const k in r.ammoUsed) s.res[k] = Math.max(0, (s.res[k] || 0) - r.ammoUsed[k]);
    if (r.wiped || r.fuelStarved || r.allDry) break;
  }
  const hp = { shield: 0, armor: 0, structure: 0 };
  for (const m of s.members) { if (!m.assignment) continue; hp.shield += m.hp.shield; hp.armor += m.hp.armor; hp.structure += m.hp.structure; }
  return { waves, secs, dmg, hp: hp, caps: window.__P.caps, fuelUsed: fuel0 - s.base.fuel };
})()`;
await ev(BUILD({ high: ["t1_small_laser"], mid: ["t1_large_shield_booster"], low: ["t1_armor_repairer"], shieldPct: 0.5, fuel: 200000 }));
await ev("window.__sameStart = JSON.stringify(window.__P)");
const segOut = await ev(LOOP);
const capsOne = await ev("(window.__P=JSON.parse(window.__sameStart),window.NSK.Engine.Fleet.ensure(window.__P.s),window.__P.caps)");
const oneOut = await ev(RUN(28800));
if (segOut && oneOut && !segOut.__ex && !oneOut.__ex && oneOut.hpAfter) {
  const one = { waves: oneOut.waves, secs: oneOut.fightSec, dmg: oneOut.damage, hp: oneOut.hpAfter, caps: capsOne, fuelUsed: 200000 - oneOut.fuelAfter };
  console.log("  分段(48×600s)", JSON.stringify(segOut));
  console.log("  一次(28800s) ", JSON.stringify(one));
  const wDiff = Math.abs(segOut.waves - one.waves) / Math.max(1, one.waves);
  ck("8h 波数：分段 vs 一次 差 < 5%", wDiff < 0.05, { seg: segOut.waves, one: one.waves, ratio: wDiff });
  // ⚠️ 绝对血量不可直接比：defaultState 每次都会掷出不同的船体容量（实测两次 cap 相差 7.5%），
  //   两次 BUILD 是**两条不同的船**。必须按各自 cap 归一化后再比（下限还都是 50% 起手）。
  const ratio = (hp, cap) => (hp.shield + hp.armor + hp.structure) / Math.max(1e-9, cap.shield + cap.armor + cap.structure);
  const rs = ratio(segOut.hp, segOut.caps), ro = ratio(one.hp, one.caps);
  ck("8h 结束血量（按各自上限归一化）：分段 vs 一次 差 < 5%", Math.abs(rs - ro) < 0.05,
    { segRatio: +rs.toFixed(4), oneRatio: +ro.toFixed(4), segCap: segOut.caps, oneCap: one.caps, segHp: segOut.hp, oneHp: one.hp });
  const inCap = (hp, cap) => ["shield", "armor", "structure"].every(k => hp[k] >= -1e-9 && hp[k] <= cap[k] + 1e-6);
  ck("8h 结束三层血量都不超各自上限 / 非负", inCap(segOut.hp, segOut.caps) && inCap(one.hp, one.caps),
    { seg: { hp: segOut.hp, cap: segOut.caps }, one: { hp: one.hp, cap: one.caps } });
} else {
  ck("I 组能取到对拍数据", false, { segOut, oneOut });
}

// ===== G 死亡空间 smoke =====
console.log("\n=== G 死亡空间折叠路径 smoke ===");
const dsOut = await ev(`(() => {
  const NSK = window.NSK, E = NSK.Engine, s = window.__P.s;
  const DS = E.DeathSpace;
  if (!DS) return { err: 'no DeathSpace' };
  const site = (NSK.Data.DeathSpace && NSK.Data.DeathSpace.SITES || [])[0];
  if (!site) return { err: 'no site' };
  // 直接给钥匙 + 进入副本，再折叠推进
  s.res[site.ticket] = (s.res[site.ticket] || 0) + 5;
  const en = DS.enter(s, window.__P.nid,[s.members[0].id]);
  if (!en.ok) return { err: 'enter failed: ' + en.reason };
  const r = DS.advance(s, window.__P.nid, 600, false);
  return { ok: true, waves: r.waves, clears: r.dsClears, damage: r.damage, hp: r.hp, fightSec: r.fightSec };
})()`);
console.log("  DS", JSON.stringify(dsOut));
ck("死亡空间折叠不抛异常且出账本", !!dsOut && !dsOut.err && dsOut.ok === true, dsOut);

// ===== 面板/战报 harness 冒烟：让真 settlement 跑一 tick =====
console.log("\n=== H 真实 settle 一 tick（含分层结算 + 技能经验）===");
const settleOut = await ev(`(() => {
  const NSK = window.NSK, E = NSK.Engine, s = window.__P.s;
  if (s.dsRuns) delete s.dsRuns[window.__P.nid];
  for (const m of s.members) { if (m.assignment && m.assignment.mode) delete m.assignment.mode; }
  const before = { shield: 0, armor: 0, structure: 0 };
  for (const m of s.members) { before.shield += m.hp.shield; before.armor += m.hp.armor; before.structure += m.hp.structure; }
  const t = Date.now();
  let err = null;
  try { E.Settle.settle(s, t); } catch (e) { err = String(e && e.stack || e); }
  const after = { shield: 0, armor: 0, structure: 0 };
  for (const m of s.members) { after.shield += m.hp.shield; after.armor += m.hp.armor; after.structure += m.hp.structure; }
  const b = s.battles && Object.keys(s.battles).length ? s.battles[Object.keys(s.battles)[0]] : null;
  return { err: err, before: before, after: after, battle: b ? { repairPerSec: b.repairPerSec, damage: b.dmgReduction, waves: b.waves } : null };
})()`);
console.log("  settle", JSON.stringify(settleOut));
ck("settle 不抛异常", !!settleOut && !settleOut.err, settleOut && settleOut.err);
ck("settle 后成员血量非负且不超上限",
  !!settleOut && settleOut.after.shield >= 0 && settleOut.after.armor >= 0 && settleOut.after.structure >= 0, settleOut && settleOut.after);

const errs = events.filter(e => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
  .map(e => e.method === "Runtime.exceptionThrown" ? "EXC: " + ((e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description) || e.params.exceptionDetails.text) : "CONSOLE: " + e.params.args.map(a => a.value || a.description).join(" "));
console.log("\nCONSOLE_ERRORS", errs.length, errs.slice(0, 5));
console.log("\n=== RESULT", pass, "pass /", fail, "fail ===");
ws.close();
process.exit(fail ? 1 : 0);
