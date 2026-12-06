// 临时定向自检：弹药实例栈（T1/T2 分栈 / 每船开关 / 乘区 / 产出 / 迁移）。
// 验证后删除，不进探针套件。用户 2026-11-28 拍板：T2 来源照搬 1 代、战斗界面每船开关。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();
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
  "js/engine/rig-resonance.js", "js/engine/archaeology.js", "js/engine/repair.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const AS = Core.AmmoStacks;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) { pass++; console.log("PASS", n, e || ""); } else { fail++; console.log("FAIL", n, e || ""); } };

// 1. 新档 T1 三栈 + 镜像
{
  const st = Engine.State.defaultState(1000, Data);
  ok("新档:三型T1栈", st.ammo.length === 3 && st.ammo.every(s => s.tier === "T1" && s.qty === 300), JSON.stringify(st.ammo.map(s => s.type + s.qty)));
  ok("新档:seq=3", st.ammoSeq === 3, "v=" + st.ammoSeq);
  ok("新档:bootstrapped", st.ammoBootstrapped === true, "v=" + st.ammoBootstrapped);
}

// 2. T1/T2 严格分栈 + 同档并栈
{
  const st = Engine.State.defaultState(1000, Data);
  AS.add(st, { type: "laser", tier: "T2", qty: 50 });
  AS.add(st, { type: "laser", tier: "T2", qty: 30 });
  const t2 = st.ammo.filter(s => s.type === "laser" && s.tier === "T2");
  ok("分栈:T2单栈并量", t2.length === 1 && t2[0].qty === 80, "n=" + t2.length + " qty=" + (t2[0] && t2[0].qty));
  ok("分栈:T1不受影响", AS.getAmmoCount(st, "laser") === 380, "总=" + AS.getAmmoCount(st, "laser"));
  ok("分栈:T2 props×1.1", t2[0].props.dmgMult === 1.1 && t2[0].props.hitMult === 1.1, JSON.stringify(t2[0].props));
  ok("分栈:T2专属名", t2[0].name === "聚焦相位激光弹", t2[0].name);
}

// 3. 消耗优先高级 / 关开关只用 T1
{
  const st = Engine.State.defaultState(1000, Data);
  AS.add(st, { type: "laser", tier: "T2", qty: 20 });
  const r1 = AS.consumeForType(st, "laser", 25);
  ok("消耗:默认优先T2", r1.tier === "T2" && r1.dmgMult === 1.1, "tier=" + r1.tier);
  const t2 = st.ammo.find(s => s.type === "laser" && s.tier === "T2");
  const t1 = st.ammo.find(s => s.type === "laser" && s.tier === "T1");
  ok("消耗:T2吃完降T1", !t2 && t1.qty === 295, "t1=" + (t1 && t1.qty));
  const r2 = AS.consumeForType(st, "laser", 10, { onlyTier: "T1" });
  ok("消耗:onlyTier=T1", r2.tier === "T1", "tier=" + r2.tier);
}

// 4. loaded=false 不参与消耗
{
  const st = Engine.State.defaultState(1000, Data);
  AS.add(st, { type: "missile", tier: "T2", qty: 10 });
  const t2 = st.ammo.find(s => s.type === "missile" && s.tier === "T2");
  t2.loaded = false;
  const r = AS.consumeForType(st, "missile", 5);
  ok("loaded:未装载不消耗", r.tier === "T1", "tier=" + r.tier);
}

// 5. 每船开关缺省 true / setPref 幂等
{
  const st = Engine.State.defaultState(1000, Data);
  ok("开关:缺省开", AS.prefOf(st, "m1") === true, "v=" + AS.prefOf(st, "m1"));
  AS.setPref(st, "m1", false);
  ok("开关:关闭生效", AS.prefOf(st, "m1") === false, "v=" + AS.prefOf(st, "m1"));
  AS.setPref(st, "m1", true);
  ok("开关:可重开", AS.prefOf(st, "m1") === true, "v=" + AS.prefOf(st, "m1"));
}

// 6. 旧档迁移：res 三计数 → T1 栈，幂等
{
  const st = Engine.State.defaultState(1000, Data);
  st.ammo = []; st.ammoSeq = 0; st.ammoBootstrapped = false;
  st.res.ammo_laser = 777; st.res.ammo_missile = 500; st.res.ammo_cannon = 250;
  AS.migrateFromRes(st);
  ok("迁移:三栈生成", st.ammo.length === 3, "n=" + st.ammo.length);
  ok("迁移:数值正确", AS.getAmmoCount(st, "laser") === 777 && AS.getAmmoCount(st, "cannon") === 250, "L=" + AS.getAmmoCount(st, "laser") + " C=" + AS.getAmmoCount(st, "cannon"));
  const before = st.ammoSeq;
  AS.migrateFromRes(st);
  ok("迁移:幂等不重复", st.ammo.length === 3 && st.ammoSeq === before, "n=" + st.ammo.length + " seq=" + st.ammoSeq);
}

// 7. T2 制造配方存在且 tier/weapon 字段正确
//    ⚠️ 2026-12-06：弹药配方已从 Recipes.COMPONENT 拆出独立 Recipes.AMMO（迁回制造车间时拆表），
//    本断言原来读 COMPONENT 恒 0 —— 已跟到新表，防再次读错源。
{
  const AMMO = Data.Recipes.AMMO || [];
  const t2s = AMMO.filter(r => r.tier === "T2");
  ok("制造:T2三配方", t2s.length === 3, "n=" + t2s.length);
  ok("制造:字段齐全", t2s.every(r => r.weapon && r.out && r.qty > 0 && r.dur > 0), JSON.stringify(t2s.map(r => r.id)));
}

// 8. 乘区：scanFit 对 T2 有货的船 ×1.1
{
  const st = Engine.State.defaultState(1000, Data);
  const m = st.members[0];
  Engine.Dispatch.assign(st, m.id, "combat", { nodeId: st.starMap.nodes.find(n => n.raid).id });
  m.fitted.high = ["t1_small_laser"];
  const f1 = Engine.Combat.scanFit(m, 20, 1, null, st);
  const dmg1 = f1.dpsByType.laser, hit1 = f1.weapons[0].hitChance;
  AS.add(st, { type: "laser", tier: "T2", qty: 100 });
  const f2 = Engine.Combat.scanFit(m, 20, 1, null, st);
  ok("乘区:T2提升dps", f2.dpsByType.laser > dmg1 * 1.05, dmg1.toFixed(2) + " -> " + f2.dpsByType.laser.toFixed(2));
  AS.setPref(st, m.id, false);
  const f3 = Engine.Combat.scanFit(m, 20, 1, null, st);
  ok("乘区:关开关回落", Math.abs(f3.dpsByType.laser - dmg1) < 1e-6, "关闭=" + f3.dpsByType.laser.toFixed(2));
}

console.log("RESULT", pass, "PASS", fail, "FAIL");
