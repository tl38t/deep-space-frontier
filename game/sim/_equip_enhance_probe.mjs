// 定向自检：装备等级强化（2026-11-29）。只做纯函数/实例层断言，不跑 e2e。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();
const files = [
  "js/core/rng.js", "js/core/equip-instances.js",
  "js/data/resources.js", "js/data/ships.js", "js/data/equipment.js", "js/data/recipes.js",
  "js/engine/base.js", "js/engine/ship-enhancement.js", "js/engine/enhancement-chance.js",
  "js/engine/equipment-enhance.js", "js/engine/combat.js", "js/engine/production.js",
];
const sb = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map,
  isNaN, parseInt, parseFloat, isFinite, Proxy, Reflect };
sb.window = sb; sb.self = sb; sb.module = undefined; sb.globalThis = sb;
const ctx = vm.createContext(sb);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sb.NSK;
const EI = Core.EquipInstances, EE = Engine.EquipmentEnhance, Prod = Engine.Production, C = Engine.Combat;
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) pass++; else { fail++; console.log("FAIL " + name + (extra ? "  " + extra : "")); }
}
function near(a, b, eps) { return Math.abs(a - b) < (eps || 1e-9); }

// ---------- 效果倍率 ----------
ok("倍率 L0=1", near(EE.effectMultiplier(0), 1));
ok("倍率 L1=1.005", near(EE.effectMultiplier(1), 1.005));
ok("倍率 L5=1.05", near(EE.effectMultiplier(5), 1.05));
ok("倍率 L10=1.10", near(EE.effectMultiplier(10), 1.10));

// ---------- 精炼矿集合 ----------
const keys = EE.refinedKeys();
ok("精炼矿 8 键", keys.length === 8, "n=" + keys.length + " " + keys.join(","));
ok("精炼矿含 fe_alloy / morph_alloy", keys.indexOf("fe_alloy") >= 0 && keys.indexOf("morph_alloy") >= 0);
ok("精炼矿排除泰坦合金", keys.indexOf("titan_struct_alloy") < 0 && keys.indexOf("titan_phase_alloy") < 0);

// ---------- 成本 ----------
const a1 = EE.costOf("analyzer_t1", 1);
ok("analyzer_t1 L1 fe_alloy 40→24", a1.res.fe_alloy === 24, JSON.stringify(a1.res));
ok("analyzer_t1 L1 ni_alloy 15→9", a1.res.ni_alloy === 9, JSON.stringify(a1.res));
const laser = EE.costOf("t1_small_laser", 1);
ok("t1_small_laser L1 fe_alloy 45→27", laser.res.fe_alloy === 27, JSON.stringify(laser.res));
ok("t1_small_laser L1 mx_alloy 12→8", laser.res.mx_alloy === 8, JSON.stringify(laser.res));
ok("普通装 L5 无 donor", EE.costOf("t1_small_laser", 5).donor === null);
ok("势力装 L5 有 donor", EE.costOf("angel_damage_control", 5).donor === "angel_damage_control");
ok("签名装 L5 有 donor", EE.costOf(Data.Equipment.SIGNATURE_DROP_IDS[0], 5).donor !== null);

// ---------- 成功率（本作无封顶公式） ----------
const fakeMember = { skills: { manufacture: 1000000 } };
const p0 = EE.successChance(null, fakeMember, "t1_small_laser", 0);
// 本作公式是软饱和 g=gap/(gap+K)，g<1 恒成立 ⇒ 逼近但永不到 cap 0.90（这是 11-29 拍板的「永不封顶」口径）
ok("L0 软饱和：73 级 eng→0.65，严格 < 上限 0.90", near(p0, 0.65, 0.02) && p0 < 0.90, "p=" + p0);
const fakeHigh = { skills: { manufacture: 1e9 } };
ok("eng 更高成功率更高（无硬封顶）", EE.successChance(null, fakeHigh, "t1_small_laser", 0) > p0);
const low = { skills: { manufacture: 0 } };
ok("gap=0 落地板 0.05", near(EE.successChance(null, low, "t1_small_laser", 20), 0.05, 0.001));
ok("成功 XP = round(12×(1+0.2×5)×2) = 48", EE.successXp("t1_small_laser", 5) === 48, "xp=" + EE.successXp("t1_small_laser", 5));

// ---------- 实例层 ----------
const st = {
  res: { fe_alloy: 1000, mx_alloy: 1000 }, equipment: {}, equipInstances: {}, nextEquipUid: 1,
  rngSeed: 12345, members: [], base: { bodyLevel: 0, industry: {} }, techCompleted: {},
};
EI.ensure(st);
const uid = EI.create(st, "t1_small_laser", [], 0);
ok("create 默认 level=0", EI.levelOf(st, uid) === 0);
const uid5 = EI.create(st, "t1_small_laser", [], 5);
ok("create 指定 level=5", EI.levelOf(st, uid5) === 5);
ok("isPersistent level>0", EI.isPersistent(st, uid5) === true);
ok("isPersistent 裸 id 为 false", EI.isPersistent(st, "t1_small_laser") === false);

// bonusesOf：普通乘 mult；考古专用键 ×2 放大加成部分
EI.ensure(st);
const uidScan = EI.create(st, "analyzer_t1", [], 5);
const scan = EI.bonusesOf(st, uidScan).archaeologyScan;
ok("考古扫描 level5 ×1.10（5→5.5）", near(scan, 5.5, 1e-9), "scan=" + scan);
const uidDcu = EI.create(st, "t1_damage_control", [], 5);
const red = EI.bonusesOf(st, uidDcu).globalDamageReduction;
ok("普通加成 level5 ×1.05（0.05→0.0525）", near(red, 0.0525, 1e-9), "red=" + red);

// ---------- scanFit 吃装备强化倍率 ----------
const m0 = { id: "m0", name: "测试员", shipId: "rookie_corvette", skills: {}, status: "idle",
  fitted: { high: [uid], mid: [], low: [], rig: [] } };
const fit0 = C.scanFit(m0, 0, null, null, st);
st.equipInstances[uid].level = 5;
const fit5 = C.scanFit(m0, 0, null, null, st);
ok("武器伤害吃强化倍率 1.05", near(fit5.weapons[0].dmg / fit0.weapons[0].dmg, 1.05, 1e-9),
  "ratio=" + (fit5.weapons[0].dmg / fit0.weapons[0].dmg));

// ---------- 卸下保留强化实例 ----------
const m1 = { id: "m1", name: "测试员2", shipId: "rookie_corvette", skills: {}, status: "idle",
  fitted: { high: [uid5], mid: [], low: [], rig: [] } };
st.members.push(m1);
const beforeCount = st.equipment.t1_small_laser || 0;
const un = Prod.unfitEquipment(st, "m1", "high", uid5);
ok("卸下强化实例返回 keptInstance", un.ok && un.keptInstance === true, JSON.stringify(un));
ok("卸下后实例仍在表中", !!st.equipInstances[uid5]);
ok("卸下不回计数池", (st.equipment.t1_small_laser || 0) === beforeCount);
ok("卸下后成为游离实例", EI.looseInstances(st).some(e => e.uid === uid5));

// ---------- 舰船强化报价同源 ----------
const Ships = Data.Ships;
const SE = Engine.ShipEnhancement;
const cost = SE.getCost(st, m0, "gale", 0);
ok("舰船强化报价含 A4 加密数据键", cost && Object.keys(cost).some(k => k.indexOf("enc_") === 0 || k.indexOf("deep_") === 0),
  JSON.stringify(cost));

console.log("装备强化探针 PASS " + pass + " / FAIL " + fail);
if (fail) process.exitCode = 1;
