// 定向自检：舰体固有特性 capitalTrait（2026-11-30）
// 覆盖：①6 艘旗舰/超旗的数据逐值对照 1 代 ②小队聚合取最优 ③偏导护盾的期望式
//      ④应激装甲的 min(按损, 每轮上限) ⑤结构过载按**我方**结构缺失层数分档
//      ⑥闭式/焦点两条结算路径都吃到特性（不能只有一条）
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
// Math.random 钉死：焦点路径是真掷骰，两轮对比若各自取随机源会比出假差异。
// （与既有探针同一手法：Object.create(Math) 只遮蔽 random，floor/max 等走原型链。）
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

// ---------- 1. 数据：6 艘逐值对照 1 代 data/ships.js:436/449/462/475/488/501 ----------
{
  const want = {
    firmament:        { id: "deflection_shield",    shieldHits: 1, reduction: 0.30 },
    heavy_bastion:    { id: "reactive_armor",       restoreRate: 0.08, maxArmorRate: 0.02 },
    riftbreaker:      { id: "structure_overdrive",  perLayer: 0.03, maxLayers: 7 },
    starcrown:        { id: "deflection_shield",    shieldHits: 2, reduction: 0.30 },
    eternal_fortress: { id: "reactive_armor",       restoreRate: 0.12, maxArmorRate: 0.03 },
    arbiter:          { id: "structure_overdrive",  perLayer: 0.04, maxLayers: 8 },
  };
  let bad = "";
  for (const id of Object.keys(want)) {
    const t = (Data.Ships.shipById(id) || {}).capitalTrait;
    if (!t) { bad += id + ":缺 "; continue; }
    for (const k of Object.keys(want[id])) if (t[k] !== want[id][k]) bad += id + "." + k + "=" + t[k] + " ";
    if (!t.name || !t.description) bad += id + ":缺名/描述 ";
  }
  ok("数据:6 艘特性逐值照 1 代", bad === "", bad);
  const withTrait = Object.keys(Data.Ships.SHIPS).filter(k => Data.Ships.SHIPS[k].capitalTrait);
  ok("数据:只有这 6 艘带特性", withTrait.length === 6, "n=" + withTrait.length + " " + withTrait.join(","));
  ok("数据:非旗舰一律无特性", !Data.Ships.shipById("rookie_corvette").capitalTrait && !Data.Ships.shipById("dawnlight").capitalTrait);
}

// ---------- 2. 小队聚合：同 id 取最优、不叠加、缺省为空 ----------
{
  const mk = id => ({ shipId: id, destroyed: false });
  const g1 = C.squadCapitalTraits([mk("firmament"), mk("starcrown")]);
  ok("聚合:偏导取更强那条（星冕 2 发）", g1.deflection && g1.deflection.shieldHits === 2, JSON.stringify(g1.deflection));
  const g2 = C.squadCapitalTraits([mk("firmament"), mk("rookie_corvette")]);
  ok("聚合:天穹那条仍在", g2.deflection && g2.deflection.shieldHits === 1);
  ok("聚合:另两条为空", g2.reactive === null && g2.overdrive === null);
  const g3 = C.squadCapitalTraits([mk("heavy_bastion"), mk("eternal_fortress")]);
  ok("聚合:应激取恒城的 12%", g3.reactive && g3.reactive.restoreRate === 0.12, JSON.stringify(g3.reactive));
  const g4 = C.squadCapitalTraits([mk("rookie_corvette")]);
  ok("聚合:全非旗舰 → 三条皆空", g4.deflection === null && g4.reactive === null && g4.overdrive === null);
}

// ---------- 3. 偏导护盾：期望式 1 − red×min(hits,K)/K ----------
{
  const tr = Data.Ships.shipById("firmament").capitalTrait;
  ok("偏导:K=9,hits=1 → 1-0.3/9", near(C.deflectionFactor(tr, 9, 100), 1 - 0.30 / 9), "got=" + C.deflectionFactor(tr, 9, 100));
  ok("偏导:盾见底 → 不触发", C.deflectionFactor(tr, 9, 0) === 1);
  ok("偏导:无命中（K=0）→ 不触发", C.deflectionFactor(tr, 0, 100) === 1);
  const tr2 = Data.Ships.shipById("starcrown").capitalTrait;
  ok("偏导:星冕 hits=2 → 1-0.6/K", near(C.deflectionFactor(tr2, 4, 100), 1 - 0.6 / 4), "got=" + C.deflectionFactor(tr2, 4, 100));
  ok("偏导:K 小于 hits → 按 K 封顶", near(C.deflectionFactor(tr2, 1, 100), 1 - 0.30), "got=" + C.deflectionFactor(tr2, 1, 100));
  ok("偏导:非偏导特性恒 1", C.deflectionFactor(Data.Ships.shipById("heavy_bastion").capitalTrait, 9, 100) === 1);
}

// ---------- 4. 应激装甲：min(甲损×restoreRate, 最大甲×maxArmorRate/ROUND_SEC) ----------
// ⚠️ 封顶是「每轮量 ÷ ROUND_SEC」，不是每秒量：1000 甲 × 2% = 20/轮 ÷ 3s = 6.67/s。
//    首版探针漏了这个除法，把 8%/s 直接当答案，属夹具错。
{
  const tr = Data.Ships.shipById("heavy_bastion").capitalTrait;   // 8% / 封顶 2%
  const maxArmor = 1000;
  const cap8 = maxArmor * 0.02 / C.ROUND_SEC;                     // 6.667 /s
  // 甲损 50/s ⇒ 4/s，低于封顶 ⇒ 纯按损率
  ok("应激:按损 8%", near(C.reactiveArmorRepairRate(tr, 50, maxArmor), 4), "got=" + C.reactiveArmorRepairRate(tr, 50, maxArmor));
  // 甲损 1000/s ⇒ 80/s 超过封顶
  ok("应激:每轮上限封顶", near(C.reactiveArmorRepairRate(tr, 1000, maxArmor), cap8), "got=" + C.reactiveArmorRepairRate(tr, 1000, maxArmor));
  ok("应激:无甲损 → 0", C.reactiveArmorRepairRate(tr, 0, maxArmor) === 0);
  const tr2 = Data.Ships.shipById("eternal_fortress").capitalTrait;  // 12% / 封顶 3%
  const cap12 = maxArmor * 0.03 / C.ROUND_SEC;                    // 10 /s
  ok("应激:恒城按损 12%", near(C.reactiveArmorRepairRate(tr2, 50, maxArmor), 6), "got=" + C.reactiveArmorRepairRate(tr2, 50, maxArmor));
  ok("应激:恒城封顶 3%", near(C.reactiveArmorRepairRate(tr2, 1000, maxArmor), cap12), "got=" + C.reactiveArmorRepairRate(tr2, 1000, maxArmor));
  ok("应激:非应激特性恒 0", C.reactiveArmorRepairRate(Data.Ships.shipById("firmament").capitalTrait, 1000, 1000) === 0);
}

// ---------- 5. 结构过载：按我方结构缺失层数分档（1 代 :84-92） ----------
{
  const tr = Data.Ships.shipById("riftbreaker").capitalTrait;   // 3%/层, 最多 7 层
  ok("过载:满结构 → 1", C.structureOverdriveMult(tr, 1) === 1, "got=" + C.structureOverdriveMult(tr, 1));
  ok("过载:100% 结构（正好不含）→ 1", C.structureOverdriveMult(tr, 1.0) === 1);
  ok("过载:掉 5%（不足一档）→ 1", C.structureOverdriveMult(tr, 0.95) === 1, "got=" + C.structureOverdriveMult(tr, 0.95));
  ok("过载:掉 10% → 1 层", near(C.structureOverdriveMult(tr, 0.90), 1.03), "got=" + C.structureOverdriveMult(tr, 0.90));
  ok("过载:掉 30% → 3 层", near(C.structureOverdriveMult(tr, 0.70), 1.09), "got=" + C.structureOverdriveMult(tr, 0.70));
  ok("过载:掉 70% → 7 层（未封顶）", near(C.structureOverdriveMult(tr, 0.30), 1.21), "got=" + C.structureOverdriveMult(tr, 0.30));
  ok("过载:掉 90% → 仍 7 层（封顶）", near(C.structureOverdriveMult(tr, 0.10), 1.21), "got=" + C.structureOverdriveMult(tr, 0.10));
  ok("过载:结构见底 → 7 层", near(C.structureOverdriveMult(tr, 0), 1.21));
  const tr2 = Data.Ships.shipById("arbiter").capitalTrait;       // 4%/层, 最多 8 层
  ok("过载:裁决 8 层 = ×1.32", near(C.structureOverdriveMult(tr2, 0.15), 1.32), "got=" + C.structureOverdriveMult(tr2, 0.15));
  ok("过载:非过载特性恒 1", C.structureOverdriveMult(Data.Ships.shipById("firmament").capitalTrait, 0) === 1);
  // ratio 越界 / NaN 不应炸
  ok("过载:NaN 结构比按满结构", C.structureOverdriveMult(tr, NaN) === 1);
  ok("过载:负数结构比夹到 0", near(C.structureOverdriveMult(tr, -5), 1.21));
}

// ---------- 6. playerStructureRatio：账本净伤溢出到结构的部分 ----------
{
  // net 是**总净伤**，不是结构损失；结构损失 = net − 盾容量 − 甲容量。
  // 首版夹具把 net 当结构损失传 200，被实现夹成 0（lost=−1300）→ 假红。
  const led = { shield: 1000, armor: 500, structure: 1000, net: 0 };
  ok("结构比:未受伤 → 1", C.playerStructureRatio(led) === 1);
  ok("结构比:总净伤 1700（盾1000+甲500+结构200）→ 0.8", near(C.playerStructureRatio({ ...led, net: 1700 }), 0.8), "got=" + C.playerStructureRatio({ ...led, net: 1700 }));
  ok("结构比:只打盾/甲 → 仍 1", C.playerStructureRatio({ ...led, net: 1500 }) === 1);
  ok("结构比:结构打掉一半（net 2000）→ 0.5", near(C.playerStructureRatio({ ...led, net: 2000 }), 0.5), "got=" + C.playerStructureRatio({ ...led, net: 2000 }));
  ok("结构比:维修过冲（net 负）→ 夹到 1", C.playerStructureRatio({ ...led, net: -500 }) === 1);
}

// ---------- 7. 接线：prepareNode 带出特性；两条结算路径都吃到偏导 ----------
function scene(shipId, weapon) {
  const st = Engine.State.defaultState(T0, Data);
  st.rngSeed = 0x5EED0521 >>> 0;
  st.base.bodyLevel = 4;
  st.res.credits = 1e9;
  const node = st.starMap.nodes.find(n => n.raid);
  const m = st.members[0];
  m.shipId = shipId;
  m.enhancementLevel = 0;
  Engine.Dispatch.assign(st, m.id, "combat", { nodeId: node.id });
  m.fitted.high = [weapon];
  return { st: st, node: node, m: m };
}

{
  const sc = scene("firmament", "t1_small_laser");
  const P = C.prepareNode(sc.st, sc.node.id);
  ok("接线:fleet 型 ship 带特性 → P.capitalTrait.deflection 有值",
    !!(P && P.capitalTrait && P.capitalTrait.deflection), JSON.stringify(P && P.capitalTrait));
  ok("接线:满盾估值 deflectFactor < 1", P.deflectFactor < 1 && P.deflectFactor > 0.85,
    "K=" + (P.hitsPerRound || 0).toFixed(3) + " f=" + P.deflectFactor);
  ok("接线:hitsPerRound = Σ 敌舰 hitCoeff > 0", P.hitsPerRound > 0);
  ok("接线:P 不再携带已废弃的 structOverdriveMult", P.structOverdriveMult === undefined);

  const sc2 = scene("rookie_corvette", "t1_small_laser");
  const P2 = C.prepareNode(sc2.st, sc2.node.id);
  ok("接线:非旗舰 → 三条皆空 + 偏导不发力",
    P2.capitalTrait.deflection === null && P2.deflectFactor === 1, "f=" + P2.deflectFactor);
}

// ---------- 8. 闭式/焦点两条路径：带偏导比不带偏导挨得少（同种子同编队） ----------
//   §7 的写盘禁令不适用于内存：SHIPS[id].capitalTrait 只在本次进程内挂/摘，finally 复原。
// ⚠️ 三个夹具要点（首版全踩了，导致 4 条假红）：
//   ① `_seed` 必须在 `scene()` **之前**重置 —— scene 里的 defaultState/assign 会消耗随机源
//      （名字、成员属性），否则两次运行拿到不同舰队，输出伤害都会不同。
//   ② `list` 是**敌方**列表，不能用 P.fleet.ships（那是我们自己）——否则 aliveFire 拿我方血量
//      当敌人存活数，承伤速率完全跑偏。这里用固定 3 艘，保证两次完全一致。
//   ③ volleyEnemies 与 drainEnemies 参数顺序**不同**：
//      drain(P, list, dt, res, dryMask, mode, opts) / volley(P, list, res, sec, mode, opts)。
const PROBE_ENEMIES = [
  { k: "e1", hp: [4000, 4000, 3000] },
  { k: "e2", hp: [4000, 4000, 3000] },
  { k: "e3", hp: [4000, 4000, 3000] },
];
function runOnce(shipId, withTrait, focus, over) {
  _seed = 0x0BADC0DE;                                  // ① 必须在 scene 之前
  const sc = scene(shipId, "t1_small_laser");
  const st = sc.st, node = sc.node;
  const SHIPS = Data.Ships.SHIPS;
  const saved = SHIPS[shipId].capitalTrait;
  if (!withTrait) SHIPS[shipId].capitalTrait = null;
  _seed = 0x0BADC0DE;                                  // prepareNode 也从同一点起跑
  try {
    const P = C.prepareNode(st, node.id);
    let pool = 0, sh = 0, ar = 0, str = 0;
    for (const m of P.members) {
      const a = (m.hp && m.hp.shield) || 0, b = (m.hp && m.hp.armor) || 0, c = (m.hp && m.hp.structure) || 0;
      pool += a + b + c; sh += a; ar += b; str += c;
    }
    const o = over || {};
    const list = PROBE_ENEMIES.map(e => ({ k: e.k, hp: e.hp.slice() }));
    // ★ 12-06 逐单位改造：账本入参从「聚合三层 / hpPool」改成**逐成员血量数组**。
    //   · o.mul：把每个单位的血量整体放大/缩小（替代旧的 hpPool 无限大）
    //   · o.shield/armor/structure：只对**单成员**夹具生效，直接指定该单位的起手三层
    let unitsOv = null;
    if (o.shield !== undefined || o.armor !== undefined || o.structure !== undefined) {
      unitsOv = [{ id: P.units[0].id, hp: { shield: o.shield || 0, armor: o.armor || 0, structure: o.structure || 0 } }];
    } else if (o.mul !== undefined) {
      unitsOv = P.units.map(u => ({ id: u.id, hp: {
        shield: u.hp.shield * o.mul, armor: u.hp.armor * o.mul, structure: u.hp.structure * o.mul,
      } }));
    }
    const opts = unitsOv ? { units: unitsOv } : {};
    const res = { ammo_laser: 1e6, ammo_missile: 1e6, ammo_cannon: 1e6 };
    const r = focus
      ? C.volleyEnemies(P, list, res, 60, "formation", opts)     // ③ 顺序不同
      : C.drainEnemies(P, list, 60, res, null, "formation", opts);
    return { net: r.ledger.net, dmg: r.dmg, fireSec: r.fireSec, traitRep: r.ledger.traitRep, led: r.ledger };
  } finally {
    SHIPS[shipId].capitalTrait = saved;
  }
}

{
  // ④ 血池必须放开：逐单位账本下「会不会被打穿」由每个单位自己的血池决定，
  //    故这里用 mul 把每艘船的血量放大 1000 倍（不是旧的 hpPool = 1e9）。
  //    否则 60s 内单舰就会被自己那点血打穿，net 被夹成血池本身，偏导只表现为撤退更晚。
  const BIG = { mul: 1000 };
  const a = runOnce("firmament", true, false, BIG);
  const b = runOnce("firmament", false, false, BIG);
  ok("闭式:偏导让 60s 承伤下降", a.net < b.net - 1e-6, "有=" + a.net.toFixed(3) + " 无=" + b.net.toFixed(3));
  ok("闭式:敌方原始火力不变（偏导只乘我方承伤）", near(a.led.rawSec, b.led.rawSec, 1e-6), "有=" + a.led.rawSec.toFixed(3) + " 无=" + b.led.rawSec.toFixed(3));
  ok("闭式:偏导不增伤 → 输出与时间都不变", near(a.dmg, b.dmg, 1e-6) && near(a.fireSec, b.fireSec, 1e-6), "dmg " + a.dmg.toFixed(3) + " vs " + b.dmg.toFixed(3));
  // 血池有限时：两者都打满血池撤退，偏导的价值体现为「扛得更久」
  const wa = runOnce("firmament", true, false);
  const wb = runOnce("firmament", false, false);
  ok("闭式:血池打满 → 净伤同为血池量", near(wa.net, wb.net, 1e-6) && wa.led.wiped && wb.led.wiped, wa.net + " / " + wb.net);
  ok("闭式:偏导让撤退更晚（fireSec 更长）", wa.fireSec > wb.fireSec + 1e-6, "有=" + wa.fireSec.toFixed(3) + " 无=" + wb.fireSec.toFixed(3));
  const fa = runOnce("firmament", true, true, BIG);
  const fb = runOnce("firmament", false, true, BIG);
  ok("焦点:偏导让 60s 承伤下降", fa.net < fb.net - 1e-6, "有=" + fa.net.toFixed(3) + " 无=" + fb.net.toFixed(3));
}

// ---------- 9. 应激装甲：盾空后进甲段才回修，且 traitRep 不进 layerEaten ----------
{
  const over = { shield: 0, armor: 5000, structure: 5000 };
  const a = runOnce("heavy_bastion", true, false, over);
  const b = runOnce("heavy_bastion", false, false, over);
  ok("应激:有特性 → traitRep > 0", a.traitRep > 0, "traitRep=" + a.traitRep.toFixed(3));
  ok("应激:无特性 → traitRep = 0", b.traitRep === 0, "traitRep=" + b.traitRep);
  ok("应激:回复让净伤下降", a.net < b.net - 1e-9, "有=" + a.net.toFixed(3) + " 无=" + b.net.toFixed(3));
  // layerEaten 必须等于「伤害 − 常规维修」，把 traitRep 排除在外（否则层判定会回退）
  ok("应激:layerEaten 不含 traitRep", near(a.led.layerEaten, a.led.dmgSec - a.led.repSec, 1e-9),
    "layerEaten=" + a.led.layerEaten + " dmg=" + a.led.dmgSec + " rep=" + a.led.repSec);
  ok("应激:net = layerEaten − traitRep", near(a.led.net, a.led.layerEaten - a.led.traitRep, 1e-9));
}

// ---------- 10. 结构过载：结构被打掉后火炮倍率上升；激光船无 cannon 不吃 ----------
function odOf(shipId, weapon, net) {
  const sc = scene(shipId, weapon);
  const P = C.prepareNode(sc.st, sc.node.id);
  const ratio = C.playerStructureRatio({ shield: 0, armor: 0, structure: 1000, net: net || 0 });
  return {
    cannonDps: P.dpsByType.cannon || 0,
    laserDps: P.dpsByType.laser || 0,
    mult: C.structureOverdriveMult(P.capitalTrait.overdrive, ratio),
  };
}
{
  const r = odOf("riftbreaker", "t1_small_cannon", 0);
  ok("过载:装备了火炮", r.cannonDps > 0, "cannonDps=" + r.cannonDps);
  ok("过载:满结构 = ×1", near(r.mult, 1));
  const h = odOf("riftbreaker", "t1_small_cannon", 700);
  ok("过载:结构掉 70% = ×1.21", near(h.mult, 1.21), "got=" + h.mult);
  const l = odOf("riftbreaker", "t1_small_laser", 700);
  ok("过载:激光船没有 cannon dps（倍率对它无作用对象）", l.cannonDps === 0 && l.laserDps > 0, "L=" + l.laserDps);
}

console.log("RESULT", pass, "PASS", fail, "FAIL");
if (fail > 0) process.exitCode = 1;
