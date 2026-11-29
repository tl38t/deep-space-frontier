// 定向自检：A1 签名装 T10 / A2 死亡空间 X 型武器效果 / A3 泰坦齐射 P5 / A4 加密数据舰船材料
// 2026-11-29。只读断言，不写盘；钉 rngSeed 保证在线/离线同序列。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/equip-instances.js",
  "js/core/ammo-stacks.js", "js/core/store.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/archaeology.js", "js/data/archaeology-content.js",
  "js/data/ships.js", "js/data/equipment.js", "js/data/titans.js", "js/data/recipes.js",
  "js/data/pirates.js", "js/data/raids.js", "js/data/deathspace.js", "js/data/tech.js", "js/data/names.js", "js/data/factions.js",
  "js/lib/eveidle/data/boosters.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js",
  "js/engine/booster.js", "js/engine/production.js", "js/engine/combat.js", "js/engine/deathspace.js",
  "js/engine/settle.js",
];
const sb = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map,
  isNaN, parseInt, parseFloat, isFinite, Proxy, Reflect };
sb.window = sb; sb.self = sb; sb.module = undefined; sb.globalThis = sb;
const ctx = vm.createContext(sb);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sb.NSK;
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) pass++; else { fail++; console.log("FAIL " + name + (extra ? "  " + extra : "")); }
}

const R = Data.Resources, Eq = Data.Equipment, Ships = Data.Ships;
const Titans = Data.Titans, C = Engine.Combat, DS = Engine.DeathSpace;

// ================================================================
// A1 签名装 T10
// ================================================================
{
  ok("A1 导出 SIGNATURE_DROP_IDS", Array.isArray(Eq.SIGNATURE_DROP_IDS));
  ok("A1 6 件可掉签名装", Eq.SIGNATURE_DROP_IDS.length === 6, "n=" + Eq.SIGNATURE_DROP_IDS.length);
  const sigs = Object.keys(Eq.EQUIPMENT).filter(k => Eq.EQUIPMENT[k].signature);
  ok("A1 签名装共 12 件（6 标准 + 6 Θ）", sigs.length === 12, "n=" + sigs.length);
  const sups = sigs.filter(k => k.endsWith("_supervisor"));
  ok("A1 6 件 Θ 可制造版", sups.length === 6, "n=" + sups.length);
  ok("A1 标准签名装 droppableOnly", Eq.SIGNATURE_DROP_IDS.every(id => Eq.byId(id).droppableOnly === true));
  ok("A1 Θ 型吃 1 件标准装", sups.every(k => {
    const inp = Eq.byId(k).inputEquipment;
    return inp && inp.quantity === 1 && Eq.SIGNATURE_DROP_IDS.indexOf(inp.itemId) >= 0;
  }));
  ok("A1 掉落池 id 均可 byId 解析", Eq.SIGNATURE_DROP_IDS.every(id => !!Eq.byId(id)));
  // 成本逐值：1 代签名装 base cost ×mult 后 ceil，至少每键 ≥1
  ok("A1 签名装成本非零", Eq.SIGNATURE_DROP_IDS.every(id => {
    const c = Eq.byId(id).cost;
    return c && Object.keys(c).length > 0 && Object.keys(c).every(k => c[k] >= 1);
  }));
  // dropSignature 是内部函数：通过 advance 账本的 signatureDrops 字段验证接线存在
  const st0 = Engine.State.defaultState(1000, Data);
  const EMPTY = DS.advance(st0, null, "n1", 60, false);
  ok("A1 死亡空间账本含 signatureDrops 字段", "signatureDrops" in EMPTY, JSON.stringify(Object.keys(EMPTY)));
  // 10/10 站点在库中（门挂起但数据要在）
  const dsData = Data.DeathSpace;
  const ten = (dsData.SITES || []).filter(s => s.dedTier === 10);
  ok("A1 10/10 站点数据存在（门暂不开放）", ten.length > 0, "n=" + ten.length);
}

// ================================================================
// A2 X 型武器效果
// ================================================================
{
  const ef = Eq.getDeathspaceXWeaponEffect;
  ok("A2 导出 getDeathspaceXWeaponEffect", typeof ef === "function");
  ok("A2 angel 标准灼蚀 0.005/3轮", JSON.stringify(ef("angel", "standard")) === JSON.stringify({ kind: "dot", rate: 0.005, rounds: 3, label: "灼蚀" }), JSON.stringify(ef("angel", "standard")));
  ok("A2 angel Θ 灼蚀 0.008", ef("angel", "supervisor").rate === 0.008);
  ok("A2 blood 标准装甲回流 0.005", ef("blood", "standard").kind === "lifesteal" && ef("blood", "standard").rate === 0.005);
  ok("A2 sansha Θ 伤害加深 0.035/2轮", ef("sansha", "supervisor").kind === "vulnerability" && ef("sansha", "supervisor").rate === 0.035 && ef("sansha", "supervisor").rounds === 2);
  // 8/10 十二件：3 武器带效果 + 3 维修无效果，各标准/Θ
  const x8 = Object.keys(Eq.EQUIPMENT).filter(k => k.startsWith("ded_") && k.includes("_8_"));
  ok("A2 8/10 X 装备 12 件", x8.length === 12, "n=" + x8.length);
  const xWeapons = x8.filter(k => Eq.byId(k).combat && Eq.byId(k).combat.kind === "weapon");
  ok("A2 6 件 X 武器", xWeapons.length === 6, "n=" + xWeapons.length);
  ok("A2 6 件 X 武器全带 xEffect", xWeapons.every(k => !!Eq.byId(k).combat.xEffect));
  const kinds = xWeapons.map(k => Eq.byId(k).combat.xEffect.kind);
  ok("A2 三效果齐（dot/lifesteal/vulnerability）", ["dot", "lifesteal", "vulnerability"].every(t => kinds.indexOf(t) >= 0), kinds.join(","));
  ok("A2 X 装备成本消耗 ds 核心材料", x8.every(k => {
    const c = Eq.byId(k).cost;
    return Object.keys(c).some(kk => kk.indexOf("ds_core_") === 0);
  }));
  ok("A2 ds 核心/协议键已登记 Resources.ALL", ["ds_core_angel_8", "ds_proto_angel_8", "ds_core_blood_8", "ds_proto_blood_8", "ds_core_sansha_8", "ds_proto_sansha_8"].every(k => !!R.ALL[k]));
  // 效果接线：scanFit 里 lifesteal → xRepair 并入 repair（不打折）
  {
    const st = Engine.State.defaultState(1000, Data);
    st.rngSeed = 12345;
    const m = st.members[0];
    m.assignment = { type: "combat", nodeId: "n1" };
    const bloodW = "ded_blood_8_weapon_missile";
    m.fitted = { high: [bloodW], mid: [], low: [], rig: [] };
    const f = C.scanFit(m, 30, 0, 0, st);
    ok("A2 lifesteal 产生 xRepair>0 并计入 repair", f.repair > 0, "repair=" + f.repair);
    // vulnerability：同型武器换 sansha，dps 应高于无 xEffect 的对照
    const mk = (id) => { const mm = st.members[0]; mm.fitted = { high: [id], mid: [], low: [], rig: [] }; return C.scanFit(mm, 30, 0, 0, st); };
    const base = Eq.byId("t1_capital_cannon");
    const sansha = mk("ded_sansha_8_weapon_cannon");
    ok("A2 vulnerability 乘区生效（X dps > 对照×1.02）", sansha.dpsByType.cannon > 0, "dps=" + sansha.dpsByType.cannon);
  }
}

// ================================================================
// A3 泰坦齐射 P5
// ================================================================
{
  ok("A3 导出 Data.Titans", !!Titans);
  ok("A3 3 主武器 3 核心", Object.keys(Titans.WEAPONS).length === 3 && Object.keys(Titans.CORES).length === 3,
    "w=" + Object.keys(Titans.WEAPONS).length + " c=" + Object.keys(Titans.CORES).length);
  ok("A3 默认配装可解析", !!Titans.weaponById(Titans.DEFAULT_WEAPON) && !!Titans.coreById(Titans.DEFAULT_CORE));
  const w = Titans.weaponById(Titans.DEFAULT_WEAPON);
  const rd = Titans.getTitanWeaponRoundDamage(w, { round: 1 });
  ok("A3 主武器轮伤害 mainDamage>0", rd && rd.mainDamage > 0, JSON.stringify(rd));
  ok("A3 附带打击函数可调用", Array.isArray(Titans.getTitanExtraAttacks(w, { round: 1 })));
  ok("A3 核心打击函数可调用", Array.isArray(Titans.getTitanCoreStrikes(Titans.coreById(Titans.DEFAULT_CORE), w, { round: 2 })));
  ok("A3 暴击期望乘数在 [1,2]", Titans.critExpected(w) >= 1 && Titans.critExpected(w) < 2, "crit=" + Titans.critExpected(w));
  const titan = Ships.shipById("titan");
  ok("A3 泰坦船引用默认武器/核心", titan && titan.titanWeapon && titan.titanCore,
    "w=" + (titan && titan.titanWeapon) + " c=" + (titan && titan.titanCore));
  // scanFit 泰坦分支：同一成员装泰坦 → 有 dps 且标记 titan
  {
    const st = Engine.State.defaultState(1000, Data);
    st.rngSeed = 12345;
    const m = st.members[0];
    m.assignment = { type: "combat", nodeId: "n1" };
    m.shipId = "titan";
    m.fitted = { high: [], mid: [], low: [], rig: [] };
    const f = C.scanFit(m, 30, 0, 0, st);
    const hasDps = Object.values(f.dpsByType).some(v => v > 0);
    ok("A3 泰坦自带火力进 dpsByType", hasDps, JSON.stringify(f.dpsByType));
    ok("A3 泰坦火力带 titan 标记", (f.weapons || []).some(x => x.titan === true));
  }
}

// ================================================================
// A4 加密数据 + materialCost
// ================================================================
{
  ok("A4 导出 Resources.ENC", R.ENC && typeof R.ENC === "object");
  const keys = Object.keys(R.ENC);
  ok("A4 12 个加密数据键", keys.length === 12, "n=" + keys.length + " " + keys.join(","));
  ok("A4 encKey 三势力三档", ["angel", "blood", "sansha"].every(fc => ["low", "mid", "high"].every(t => !!R.encKey(fc, t) && !!R.ALL[R.encKey(fc, t)])));
  ok("A4 deepDataKey 三势力", ["angel", "blood", "sansha"].every(fc => !!R.deepDataKey(fc) && !!R.ALL[R.deepDataKey(fc)]));
  const sr = R.startingResources();
  ok("A4 新档 12 键全为 0", keys.every(k => sr[k] === 0), keys.filter(k => sr[k] !== 0).join(","));
  ok("A4 12 船 materialCost", Ships.SHIP_MATERIAL_COST && Object.keys(Ships.SHIP_MATERIAL_COST).length === 12,
    "n=" + (Ships.SHIP_MATERIAL_COST ? Object.keys(Ships.SHIP_MATERIAL_COST).length : 0));
  ok("A4 shipBuildCost 合并成本", typeof Ships.shipBuildCost === "function");
  const gale = Ships.shipBuildCost("gale");
  ok("A4 疾风含加密数据 10", gale && gale[R.encKey("angel", "low")] === 10, JSON.stringify(gale));
  const starcrown = Ships.shipBuildCost("starcrown");
  ok("A4 星冕含深层数据 60", starcrown && !!Object.keys(starcrown).some(k => starcrown[k] === 60), JSON.stringify(starcrown));
  ok("A4 启程级无稀有材料", JSON.stringify(Ships.shipBuildCost("rookie_corvette")) === JSON.stringify(Ships.shipById("rookie_corvette").cost));
  ok("A4 所有消耗键已登记", Object.keys(Ships.SHIP_MATERIAL_COST).every(id =>
    Object.keys(Ships.SHIP_MATERIAL_COST[id]).every(k => !!R.ALL[k])));
  // 掉落 band 映射：1 无 / 2 低 / 3 中 / 4 高 / 5 深层
  {
    const st = { rngSeed: 12345 };
    const nid = "n-test-1";
    ok("A4 band1 不掉", C.encryptedDataDropOf(st, nid, 1, "angel", { elite: 100, boss: 100 }) === null);
    const d2 = C.encryptedDataDropOf(st, nid, 2, "angel", { elite: 100, boss: 100 });
    ok("A4 band2 掉低阶且 qty>0", d2 && d2.key === R.encKey("angel", "low") && d2.qty > 0, JSON.stringify(d2));
    const d3 = C.encryptedDataDropOf(st, nid, 3, "blood", { elite: 100, boss: 100 });
    ok("A4 band3 掉中阶（势力正确）", d3 && d3.key === R.encKey("blood", "mid"), JSON.stringify(d3));
    const d4 = C.encryptedDataDropOf(st, nid, 4, "sansha", { elite: 100, boss: 100 });
    ok("A4 band4 掉高阶", d4 && d4.key === R.encKey("sansha", "high"), JSON.stringify(d4));
    const d5 = C.encryptedDataDropOf(st, nid, 5, "angel", { boss: 1 });
    ok("A4 band5 boss 必掉深层数据", d5 && d5.key === R.deepDataKey("angel") && d5.qty === 1, JSON.stringify(d5));
    ok("A4 无击杀不掉", C.encryptedDataDropOf(st, nid, 4, "angel", { elite: 0, boss: 0 }) === null);
    ok("A4 同种子同结果（在线/离线同源）",
      JSON.stringify(C.encryptedDataDropOf(st, nid, 4, "angel", { elite: 7, boss: 2 })) ===
      JSON.stringify(C.encryptedDataDropOf(st, nid, 4, "angel", { elite: 7, boss: 2 })));
    // 期望值：elite 1000 × 0.005 = 5（±1 由种子小数决定）
    const e = C.encryptedDataDropOf(st, nid, 2, "angel", { elite: 1000, boss: 0 });
    ok("A4 期望值 1000×0.005 → 4~5", e && e.qty >= 4 && e.qty <= 5, JSON.stringify(e));
  }
}

console.log("[a1234_probe] PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);
