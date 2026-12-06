// 定向自检：逐单位承伤账本（1 代 legion-combat-squad.js 编队口径，2026-12-06 改造）
// 覆盖：
//   ① 账本形态（每单位独立 hp/caps/red/维修，caps 不低于 hp）
//   ② 敌方总伤害**不随人数增长**（1 代 selectLegionCombatTarget + share = 1/n）
//   ③ 每个单位按**自己的闪避**结算（不是队均闪避）
//   ④ 减伤逐单位各自封顶（3 件 12% ≠ 36%，不是求和后封 50%）
//   ⑤ 薄船先被打穿、厚船继续；全员打穿才 wiped
//   ⑥ 修理不跨单位（A 的维修器不会修 B）
//   ⑦ drainEnemies：打死成员的武器立刻停火 / 全员打穿即停手
//   ⑧ O(1)：dt 放大 100 倍，耗时基本不变（段数与 dt 无关）
//   ⑨ 折叠路径逐成员失血（waveOutcomeOfFleet.perUnit / expectedRound.lossByUnit）
// ⚠️ 只读断言，不写盘。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = process.cwd();
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/equip-instances.js",
  "js/core/ammo-stacks.js", "js/core/store.js", "js/core/save-envelope.js",
  "js/platform/ad-platform-config.js", "js/platform/providers/noop-ad-provider.js",
  "js/platform/providers/taptap-ad-provider.js", "js/core/ad-service.js",
  "js/lib/eveidle/data/implants.js", "js/lib/eveidle/data/cargo.js",
  "js/data/resources.js", "js/data/implants.js", "js/data/starmap.js", "js/data/ships.js",
  "js/data/recipes.js", "js/data/equipment.js", "js/data/pirates.js", "js/data/raids.js",
  "js/data/tech.js", "js/data/factions.js", "js/data/names.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js",
  "js/engine/npc.js", "js/engine/booster.js", "js/engine/mastery.js", "js/engine/tech.js",
  "js/engine/ad-buff.js", "js/engine/research-ad.js",
  "js/engine/production.js", "js/engine/combat.js", "js/engine/logistics.js", "js/engine/sites.js",
  "js/narrative/events.js", "js/engine/settle.js", "js/engine/ship-enhancement.js",
  "js/engine/rig-resonance.js", "js/engine/archaeology.js", "js/engine/repair.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite };
let _seed = 0;
const seededRandom = () => { _seed = (_seed * 1103515245 + 12345) & 0x7fffffff; return _seed / 0x80000000; };
const SMath = Object.create(Math);
SMath.random = seededRandom;
sandbox.Math = SMath;
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const C = Engine.Combat;

let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };
const near = (a, b, eps) => Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps);
const T0 = 1764800000000;

// ---------- 合成夹具：直接搭 P.units（不依赖装备数据，方便逐值对账） ----------
const ROUND = C.ROUND_SEC;
function unit(id, over) {
  const o = over || {};
  const hp = o.hp || { shield: 1000, armor: 1000, structure: 1000 };
  const caps = o.caps || { shield: hp.shield, armor: hp.armor, structure: hp.structure };
  return {
    id: o.id === undefined ? id : o.id, name: "U" + id, shipId: o.shipId || "rookie_corvette",
    hp: { shield: hp.shield, armor: hp.armor, structure: hp.structure },
    caps: { shield: caps.shield, armor: caps.armor, structure: caps.structure },
    dodge: o.dodge === undefined ? 30 : o.dodge,
    red: o.red === undefined ? 0 : o.red,
    repBy: o.repBy || { shield: 0, armor: 0, structure: 0 },
    repFuelBy: o.repFuelBy || { shield: 0, armor: 0, structure: 0 },
    emergencyRepair: o.emergencyRepair || 0,
    capitalTrait: o.capitalTrait || null,
    dpsByType: o.dpsByType || { laser: 0, missile: 0, cannon: 0 },
    ammoRate: o.ammoRate || { laser: 0, missile: 0, cannon: 0 },
    weapons: [], fuelPerVolley: 0,
  };
}
function fakeP(units, over) {
  const o = over || {};
  const dps = o.dps || { laser: 101.2, missile: 0, cannon: 0 };
  return {
    playerDodge: 30,
    units: units,
    members: units.map(u => ({ id: u.id, hp: u.hp, shipId: u.shipId })),
    dpsByType: dps,
    ammoRate: o.ammoRate || { laser: 0.1, missile: 0, cannon: 0 },
    fleet: { ships: o.ships || [] },
    weapons: [],
    fuelPerVolley: 0,
    capitalTrait: { overdrive: null, deflection: null, reactive: null },
    emergencyRepair: 0,
    repairRaw: 0,
    repairBy: { shield: 0, armor: 0, structure: 0 },
    repairFuelBy: { shield: 0, armor: 0, structure: 0 },
    dmgReduction: 0,
    hpCaps: { shield: 0, armor: 0, structure: 0 },
  };
}
// ⚠️ drainEnemies 的敌方 profile 不是外部传入，而是从 `P.fleet.ships` 现算
//    （enemyShotProfile(P, P.fleet)），且按 list 下标取 ⇒ 夹具必须让「我方目标编队」
//    与「敌人 list」同源。首版直接塞了个假 list，profile 长度 0 → 敌方零伤害、单位永不阵亡。
function fakeFleet(specs) {
  const ships = specs.map((sp, i) => {
    const mh = sp.maxHp || { shield: 2e6, armor: 2e6, structure: 2e6 };
    return {
      id: "E" + i, name: "E" + i, kind: sp.kind || "raider", kindCn: "劫掠者",
      hit: sp.hit === undefined ? 100 : sp.hit,
      baseDamage: sp.baseDamage === undefined ? 40 : sp.baseDamage,
      maxHp: { shield: mh.shield, armor: mh.armor, structure: mh.structure },
      total: mh.shield + mh.armor + mh.structure,
    };
  });
  return { ships: ships };
}

const PROFILE = [
  { hitRaw: 100, baseDamage: 40, aura: 0, suppr: 0, enrageMul: 0, enrageAt: 0, maxTotal: 363, hit: 0, dps: 0 },
  { hitRaw: 100, baseDamage: 40, aura: 0, suppr: 0, enrageMul: 0, enrageAt: 0, maxTotal: 363, hit: 0, dps: 0 },
  { hitRaw: 130, baseDamage: 59, aura: 0, suppr: 0, enrageMul: 0, enrageAt: 0, maxTotal: 880, hit: 0, dps: 0 },
];
const ENEMIES = [
  { k: "e1", hp: [2200000, 2200000, 2200000] },   // 血厚：本组只测「我方承伤」，不让敌舰死
  { k: "e2", hp: [2200000, 2200000, 2200000] },
  { k: "e3", hp: [2400000, 2400000, 2400000] },
];
const expectRaw = (dodge) => {
  let s = 0;
  for (const p of PROFILE) s += p.baseDamage * C.hitCoeff(p.hitRaw, dodge) / ROUND;
  return s;
};

// ---------- 1. 账本形态 ----------
{
  const u = [unit("a"), unit("b")];
  const led = C.squadLedgerNew(fakeP(u), PROFILE, {});
  ok("形态:单位数与 P.units 一致", led.units.length === 2);
  ok("形态:每单位独立 hp 对象（不同引用）", led.units[0].hp !== led.units[1].hp);
  ok("形态:每单位红字独立", near(led.units[0].red, 0) && near(led.units[1].red, 0));
  ok("形态:nAlive = 2", led.nAlive === 2);
  ok("形态:聚合 hp = 各单位之和", near(led.hp.shield, 2000) && near(led.hp.armor, 2000) && near(led.hp.structure, 2000));
  ok("形态:聚合 caps 同", near(led.caps.shield, 2000));
  // caps 低于 hp 时必须抬到 hp（否则「满血」被当成超上限，修理永不触发）
  const led2 = C.squadLedgerNew(fakeP([unit("c", { hp: { shield: 500, armor: 500, structure: 500 }, caps: { shield: 100, armor: 100, structure: 100 } })]), PROFILE, {});
  ok("形态:caps 低于 hp → 抬到 hp", near(led2.units[0].caps.shield, 500) && near(led2.units[0].caps.structure, 500));
  // 全零血 = 已打穿、不参与
  const led3 = C.squadLedgerNew(fakeP([unit("d", { hp: { shield: 0, armor: 0, structure: 0 } }), unit("e")]), PROFILE, {});
  ok("形态:结构全零 → 视为已撤离", led3.units[0].alive === false && led3.nAlive === 1);
}

// ---------- 2. 敌方总伤害不随人数增长（share = 1/n） ----------
{
  const one = C.squadLedgerNew(fakeP([unit("s1")]), PROFILE, {});
  const t1 = C.squadTick(one, ENEMIES);
  const three = C.squadLedgerNew(fakeP([unit("t1"), unit("t2"), unit("t3")]), PROFILE, {});
  const t3 = C.squadTick(three, ENEMIES);
  ok("总伤害:同配置 3 单位 ≈ 1 单位（不是 ×3）", near(t1.dmgRate, t3.dmgRate, 1e-9),
    "1=" + t1.dmgRate.toFixed(4) + " 3=" + t3.dmgRate.toFixed(4));
  ok("总伤害:原始火力也相等", near(t1.raw, t3.raw, 1e-9), t1.raw.toFixed(4) + " / " + t3.raw.toFixed(4));
  ok("总伤害:share = 1/3", near(t3.share, 1 / 3));
  ok("总伤害:每单位只挨 1/3", near(t3.units[0].raw, t1.raw / 3, 1e-9));
}

// ---------- 3. 每个单位按**自己的闪避**结算 ----------
{
  const led = C.squadLedgerNew(fakeP([unit("lo", { dodge: 30 }), unit("hi", { dodge: 300 })]), PROFILE, {});
  const tk = C.squadTick(led, ENEMIES);
  const expLo = expectRaw(30) / 2, expHi = expectRaw(300) / 2;
  ok("闪避:低闪避单位按 30 算", near(tk.units[0].raw, expLo, 1e-9), tk.units[0].raw.toFixed(4) + " vs " + expLo.toFixed(4));
  ok("闪避:高闪避单位按 300 算", near(tk.units[1].raw, expHi, 1e-9), tk.units[1].raw.toFixed(4) + " vs " + expHi.toFixed(4));
  ok("闪避:高闪避挨得更少", tk.units[1].raw < tk.units[0].raw * 0.6, tk.units[1].raw.toFixed(3) + " vs " + tk.units[0].raw.toFixed(3));
}

// ---------- 4. 减伤逐单位各自封顶 ----------
{
  const r = 0.12;
  const led = C.squadLedgerNew(fakeP([unit("r1", { red: r }), unit("r2", { red: r }), unit("r3", { red: r })]), PROFILE, {});
  const tk = C.squadTick(led, ENEMIES);
  ok("减伤:每个单位各自 12%", near(tk.units[0].dmgRate, tk.units[0].raw * 0.88, 1e-9));
  ok("减伤:合计 = ×0.88（不是 ×0.64）", near(tk.dmgRate, tk.raw * 0.88, 1e-9),
    "dmg=" + tk.dmgRate.toFixed(3) + " raw=" + tk.raw.toFixed(3));
  // 单件就能超过 50% 时仍各自封 50%
  const led2 = C.squadLedgerNew(fakeP([unit("h1", { red: 0.8 })]), PROFILE, {});
  ok("减伤:单件超 50% → 夹到 50%", near(led2.units[0].red, C.DMG_RED_CAP));
  const tk2 = C.squadTick(led2, ENEMIES);
  ok("减伤:夹顶后按 50% 打", near(tk2.units[0].dmgRate, tk2.units[0].raw * 0.5, 1e-9));
}

// ---------- 5. 薄船先被打穿，厚船继续；全员打穿才 wiped ----------
{
  const thin = unit("thin", { hp: { shield: 0, armor: 0, structure: 100 }, caps: { shield: 0, armor: 0, structure: 100 } });
  const thick = unit("thick", { hp: { shield: 5000, armor: 5000, structure: 5000 }, caps: { shield: 5000, armor: 5000, structure: 5000 } });
  const P = fakeP([thin, thick]);
  const led = C.squadLedgerNew(P, PROFILE, {});
  const tk = C.squadTick(led, ENEMIES);
  const cap = C.squadCap(led, tk, 120);
  ok("打穿:预测到有单位会先撤", cap.cut === true, JSON.stringify(cap));
  ok("打穿:撤的是薄船（idx 0）", cap.cutIdx === 0);
  const ev = C.evolveLayers(thin.hp, thin.caps, tk.units[0].repBy, tk.units[0].dmgRate, 120);
  ok("打穿:结构归零 → withdrew", ev.withdrew === true && near(ev.hp.structure, 0));
  ok("打穿:耗时 ≈ 结构/(单位承伤速率)", near(cap.sec, 100 / tk.units[0].dmgRate, 1e-6),
    "sec=" + cap.sec.toFixed(4) + " 期望=" + (100 / tk.units[0].dmgRate).toFixed(4));
  // 推进到薄船撤走后：nAlive 减 1，剩余单位 share 变大
  C.squadPost(led, tk, cap.sec);
  C.squadDropUnit(led, 0);
  ok("打穿:薄船已撤离", led.units[0].alive === false && led.units[0].withdrew === true);
  ok("打穿:厚船仍在，未 wiped", led.wiped === false && led.nAlive === 1);
  const tk2 = C.squadTick(led, ENEMIES);
  ok("打穿:剩余单位 share 变 1（承伤翻倍）", near(tk2.share, 1) && near(tk2.units[1].raw, expectRaw(30), 1e-9));
  // 全部打穿 → wiped
  C.squadDropUnit(led, 1);
  ok("打穿:全打穿 → wiped", led.wiped === true && led.nAlive === 0);
}

// ---------- 6. 修理不跨单位 ----------
// ⚠️ 首版夹具把两位都设成「盾 1000 满」，10 秒内伤害全被盾吃掉，甲根本没掉 → 假红。
//    要测甲层修理，必须把盾清零（三层射击顺序 盾→甲→构）。
{
  const a = unit("A", {
    hp: { shield: 0, armor: 800, structure: 1000 }, caps: { shield: 0, armor: 1000, structure: 1000 },
    repBy: { shield: 0, armor: 100, structure: 0 }, repFuelBy: { shield: 0, armor: 2, structure: 0 },
  });
  const b = unit("B", {
    hp: { shield: 0, armor: 200, structure: 1000 }, caps: { shield: 0, armor: 1000, structure: 1000 },
  });
  const led = C.squadLedgerNew(fakeP([a, b]), PROFILE, {});
  const tk = C.squadTick(led, ENEMIES);
  C.squadPost(led, tk, 10);
  ok("修理:A 有维修器 → 甲修回上限（1000）", near(led.units[0].hp.armor, 1000, 1e-6), "A.armor=" + led.units[0].hp.armor.toFixed(3));
  ok("修理:B 没维修器 → 甲仍掉", led.units[1].hp.armor < 200, "B.armor=" + led.units[1].hp.armor.toFixed(3));
  ok("修理:维修秒数只记在 A 上", led.repSecBy.armor > 0 && near(led.units[1].repSecBy.armor, 0), JSON.stringify(led.repSecBy));
  ok("修理:维修燃料按 A 自己的速率 × 自己的维修秒数", led.repFuelUsed > 0 && near(led.repFuelUsed, 2 * led.units[0].repSecBy.armor, 1e-9),
    "fuel=" + led.repFuelUsed.toFixed(4) + " repSec=" + led.units[0].repSecBy.armor.toFixed(4));
  ok("修理:队级聚合只算存活单位（2 位都活 → 甲 = 1000 + B 残余）", near(led.hp.armor, 1000 + led.units[1].hp.armor, 1e-6), "agg=" + led.hp.armor.toFixed(3));
}

// ---------- 7. drainEnemies：成员死后停火 / 全员打穿即停 ----------
{
  const RES = { ammo_laser: 1e9, ammo_missile: 1e9, ammo_cannon: 1e9 };
  // ① 全员打穿 → 立刻停手，不再「替死人打敌人」
  const f1 = fakeFleet([{ maxHp: { shield: 1e9, armor: 1e9, structure: 1e9 } }]);
  const dead = [unit("z1", { hp: { shield: 0, armor: 0, structure: 1 }, caps: { shield: 1, armor: 1, structure: 1 } })];
  const r1 = C.drainEnemies(fakeP(dead, { ships: f1.ships }), C.enemiesFromFleet(f1), 600, RES, null, "formation", {});
  ok("停火:全员打穿 → wiped", r1.wiped === true);
  ok("停火:停手时刻 = 结构被打穿的秒数（不是 600s）", r1.fireSec < 5, "fireSec=" + r1.fireSec.toFixed(3));
  ok("停火:停手后没再打死敌人", r1.killed.length === 0, "killed=" + r1.killed.length);

  // ② 薄船被打穿 → 它的武器从输出里被摘掉（剩余火力减半 ⇒ 全程耗时变长）
  const mk = (structure, name) => unit(name, {
    hp: { shield: 0, armor: 0, structure: structure }, caps: { shield: 0, armor: 0, structure: structure },
    dpsByType: { laser: 100, missile: 0, cannon: 0 }, ammoRate: { laser: 0.1, missile: 0, cannon: 0 },
  });
  const f2 = fakeFleet([{ maxHp: { shield: 300, armor: 0, structure: 0 } }]);
  const runPair = (s1) => {
    const P2 = fakeP([mk(s1, "k1"), mk(9000, "k2")], { ships: f2.ships });
    return C.drainEnemies(P2, C.enemiesFromFleet(f2), 60, RES, null, "formation", {});
  };
  const thin = runPair(10);        // 1 秒内就被打穿
  const thick = runPair(9000);     // 全程存活（对照）
  ok("停火:两船都在时有输出", thin.dmg > 0 && thin.fireSec > 0, "dmg=" + thin.dmg.toFixed(1));
  ok("停火:敌舰被完整打掉（dmg = 300）", near(thin.dmg, 300, 1e-6) && near(thick.dmg, 300, 1e-6),
    "thin=" + thin.dmg.toFixed(3) + " thick=" + thick.dmg.toFixed(3));
  ok("停火:薄船阵亡后火力减半 ⇒ 耗时比全程双船更久", thin.fireSec > thick.fireSec + 1e-6,
    "thin=" + thin.fireSec.toFixed(3) + " thick=" + thick.fireSec.toFixed(3));
  ok("停火:阵亡单位确实被移出（账本 nAlive=1）", thin.ledger.nAlive === 1 && thick.ledger.nAlive === 2,
    "thin=" + thin.ledger.nAlive + " thick=" + thick.ledger.nAlive);
}

// ---------- 8. O(1)：dt 放大 100 倍，耗时基本不变 ----------
{
  function timeIt(dt) {
    const us = [unit("o1"), unit("o2"), unit("o3")];
    const P = fakeP(us);
    const list = [{ k: "big", hp: [4e9, 4e9, 4e9] }];
    const t0 = Date.now();
    const r = C.drainEnemies(P, list, dt, { ammo_laser: 1e12, ammo_missile: 1e12, ammo_cannon: 1e12 }, null, "formation", {});
    return { ms: Date.now() - t0, sec: r.fireSec, dmg: r.dmg };
  }
  const a = timeIt(60), b = timeIt(6000);
  ok("O(1):dt 100 倍 → 推进时间按倍率放大", near(b.sec, a.sec * 100, 1),
    "a=" + a.sec.toFixed(2) + " b=" + b.sec.toFixed(2));
  ok("O(1):dt 100 倍 → 承伤按倍率放大（线性、不是逐轮循环）", near(b.dmg, a.dmg * 100, 1),
    "a=" + a.dmg.toFixed(2) + " b=" + b.dmg.toFixed(2));
  ok("O(1):耗时几乎不随 dt 涨（<3×）", b.ms <= Math.max(3, a.ms * 3) + 5, "a=" + a.ms + "ms b=" + b.ms + "ms");
}

// ---------- 9. 折叠路径逐成员失血 ----------
{
  const st = Engine.State.defaultState(T0, Data);
  st.rngSeed = 0x5EED0521 >>> 0;
  // ⚠️ 机身陈设要点：rookie_corvette + 单炮打不穿 band1 编队（承伤先把自己打没），
  //    waveOutcomeOfFleet 会正确地返回 null（「打不动某组合 → 不能折叠」）→ 假红。
  //    折叠路径的夹具必须是**真能打完**的配置。
  st.base.bodyLevel = 9;
  st.res.credits = 1e9;
  const node = st.starMap.nodes.find(n => n.raid);
  ok("折叠:星图上有具名据点", !!node, node ? node.id : "none");
  // ⚠️ prepareNode 只收「已派往该据点战斗」的成员，光在星图上找节点不够（首版返回 null）
  const m = st.members[0];
  m.shipId = "heron";
  m.enhancementLevel = 0;
  Engine.Dispatch.assign(st, m.id, "combat", { nodeId: node.id });
  m.fitted.high = ["t1_medium_laser", "t1_medium_laser", "t1_medium_laser"];
  const P = C.prepareNode(st, node.id);
  ok("折叠:prepareNode 产出 P", !!P);
  if (P) {
    ok("折叠:P.units 与参战成员同数", Array.isArray(P.units) && P.units.length === P.members.length,
      (P.units || []).length + " / " + P.members.length);
    const fleet = Data.Pirates.fleetFor(node.band || 1, node.faction || "angel", "normal");
    const o = C.waveOutcomeOfFleet(P, fleet, null, "formation");
    ok("折叠:waveOutcomeOfFleet 给出逐成员失血", !!(o && Array.isArray(o.perUnit)), JSON.stringify(o && typeof o.perUnit));
    if (o && Array.isArray(o.perUnit)) {
      const ids = o.perUnit.map(x => String(x.id)).sort();
      const want = P.units.map(u => String(u.id)).sort();
      ok("折叠:逐成员 id 与 P.units 一一对应", JSON.stringify(ids) === JSON.stringify(want), JSON.stringify(ids));
      ok("折叠:每项带三层 loss 与 withdrew", o.perUnit.every(x => x.loss && "shield" in x.loss && "armor" in x.loss && "structure" in x.loss && "withdrew" in x));
      // 逐成员失血之和 ≈ 聚合失血（同一次推进，不应分叉）
      let s = 0;
      for (const x of o.perUnit) s += x.loss.shield + x.loss.armor + x.loss.structure;
      ok("折叠:逐成员失血之和 = 聚合失血", near(s, o.loss.shield + o.loss.armor + o.loss.structure, 1e-6),
        s.toFixed(4) + " vs " + (o.loss.shield + o.loss.armor + o.loss.structure).toFixed(4));
    }
    // expectedRound：有逐成员每轮失血，供折叠段逐船约束 k
    const er = C.expectedRound(P, node.band || 1, P.faction, null, st, node.id, "formation");
    ok("折叠:expectedRound 带 lossByUnit", !!(er && er.lossByUnit), er ? Object.keys(er.lossByUnit || {}).join(",") : "null");
    if (er && er.lossByUnit) {
      ok("折叠:lossByUnit 键 = 参战成员 id",
        P.units.every(u => er.lossByUnit[String(u.id)]),
        Object.keys(er.lossByUnit).join(","));
    }
  }
}

console.log("RESULT", pass, "PASS", fail, "FAIL");
if (fail > 0) process.exitCode = 1;
