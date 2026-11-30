// 定向自检：植入体（脑插）—— 1 代 `js/lib/eveidle/data/implants.js` + `data/cargo.js:553`
// 覆盖：薄包装映射（29 枚 / 6 门技能 / manufacture 只给 1 枚）/ 里程碑 L100 幂等 /
//      聚合十类 / 消费点真接线（三围上限 / 武器伤害 / 维修 / 考古扫描·速度·独特 / 采矿采集 / 冶炼产出）/
//      掉落概率与去重 / 存档清洗
// ⚠️ 只读断言，不写盘。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js",
  "js/core/save-envelope.js", "js/core/cloud-save-contract.js", "js/core/cloud-providers.js",
  "js/core/cloud-save-service.js", "js/core/persistence.js",
  // 1 代库（薄包装的真值来源，必须先于 js/data/implants.js 提供 IMPLANT_DB）
  "js/lib/eveidle/data/implants.js", "js/lib/eveidle/data/cargo.js", "js/lib/eveidle/data/boosters.js",
  "js/data/resources.js", "js/data/implants.js", "js/data/starmap.js", "js/data/archaeology.js", "js/data/archaeology-content.js",
  "js/data/ships.js", "js/data/recipes.js", "js/data/equipment.js", "js/data/pirates.js", "js/data/raids.js",
  "js/data/tech.js", "js/data/factions.js", "js/data/names.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js", "js/engine/npc.js",
  "js/engine/booster.js", "js/engine/mastery.js", "js/engine/tech.js", "js/engine/production.js",
  "js/engine/faction.js", "js/engine/combat.js", "js/engine/logistics.js", "js/engine/sites.js",
  "js/narrative/events.js", "js/engine/settle.js", "js/engine/ship-enhancement.js",
  "js/engine/rig-resonance.js", "js/engine/rig-enhance.js", "js/engine/invention.js", "js/engine/chips.js",
  "js/engine/implants.js", "js/engine/archaeology.js", "js/engine/repair.js", "js/engine/fleet.js", "js/engine/cargo-bridge.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Proxy, Reflect, isNaN, parseInt, parseFloat, isFinite };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const D = Data.Implants, I = Engine.Implants, S = Engine.Settle, Sh = Data.Ships, C = Engine.Combat, A = Engine.Archaeology;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };

function fresh() {
  const st = Engine.State.defaultState(1000, Data);
  st.rngSeed = 0x5EED4321;
  st.res.credits = 1e9;
  st.base.bodyLevel = 3;
  I.ensure(st);
  return st;
}

// ---------- 1. 薄包装：不复制数据，复用 1 代 IMPLANT_DB ----------
ok("1 代 IMPLANT_DB 全局存在（薄包装前提）", typeof sandbox.IMPLANT_DB === "object" && sandbox.IMPLANT_DB !== null);
ok("getImplantBonuses 全局存在", typeof sandbox.getImplantBonuses === "function");
ok("总数 29 枚（1 代真值，含 7 枚虫洞系）", D.all().length === 29, "n=" + D.all().length);
ok("本作技能映射 6 门（1 代 6 枚数量守恒）", D.skillKeys().length === 6, D.skillKeys().join(","));
ok("mining → 激光植入体", D.bySkill("mining").id === "implant_laser");
ok("refine → 炮弹植入体", D.bySkill("refine").id === "implant_cannon");
ok("gas → 结构植入体", D.bySkill("gas").id === "implant_structure");
ok("manufacture 只给 1 枚（用户拍板）且是护盾那枚", D.bySkill("manufacture").id === "implant_shield");
// 2026-11-29 二次拍板：两枚换载体而非降级（各 1 枚，不新增总数）
ok("missile → 导弹植入体（换载体）", D.bySkill("missile").id === "implant_missile");
ok("defense → 装甲植入体（换载体）", D.bySkill("defense").id === "implant_armor");
ok("换载体的两枚已清掉 1 代 source（不重复进掉落池）", !D.byId("implant_missile").source && !D.byId("implant_armor").source);
ok("manufacture 掉落池 3 枚（原 5，两枚已升为技能成就）", D.ofSource("manufacture").length === 3, D.ofSource("manufacture").map(i => i.id).join(","));
ok("考古掉落池 4 枚", D.ofSource("archaeology").length === 4);
ok("采矿掉落池 1 枚", D.ofSource("mining").length === 1);
ok("采气掉落池 1 枚", D.ofSource("gas").length === 1);
ok("货柜池 6 枚（T3 2 + T4 4）", D.ofSource("cargo").length === 6);
ok("死亡空间池 1 枚", D.ofSource("deathspace").length === 1);
ok("虫洞系 7 枚保留但无来源", D.ofSource("wormholeShop").length === 7);

// ---------- 2. 里程碑：L100 才给，幂等 ----------
{
  const st = fresh();
  const m = st.members[0];
  // levelOf(xp)=1+floor(log(xp/1000+1)/log(1.1))；反解 L99 / L100 的 xp 门槛
  function xpFor(lv) { let x = 0; while (S.levelOf(x) < lv) x += 1; return x; }
  const xp99 = xpFor(99), xp100 = xpFor(100);
  ok("L99 未达里程碑", S.levelOf(xp99) === 99 && I.skillMilestoneOf(st, "mining") === null, "lv=" + S.levelOf(xp99));
  m.skills.mining = xp99;
  ok("L99 不授予", I.reconcile(st).length === 0 && !st.implants.implant_laser);
  m.skills.mining = xp100;
  ok("L100 达里程碑", S.levelOf(xp100) === 100 && I.skillMilestoneOf(st, "mining") === "implant_laser", "lv=" + S.levelOf(xp100));
  const g1 = I.reconcile(st);
  ok("L100 授予激光植入体", g1.length === 1 && g1[0] === "implant_laser" && st.implants.implant_laser === true);
  ok("重复 reconcile 幂等", I.reconcile(st).length === 0);
  // manufacture L100 只给 1 枚（不是 3 枚）
  m.skills.manufacture = xp100;
  const g2 = I.reconcile(st);
  ok("manufacture L100 只授予 1 枚", g2.length === 1 && g2[0] === "implant_shield", JSON.stringify(g2));
  ok("manufacture 未授予 missile/armor（它们改挂 missile / defense）", !st.implants.implant_missile && !st.implants.implant_armor);
  // 换载体的两枚：本作 missile / defense 技能 L100 各给 1 枚
  m.skills.missile = xp100;
  const g3 = I.reconcile(st);
  ok("missile L100 授予导弹植入体", g3.length === 1 && g3[0] === "implant_missile", JSON.stringify(g3));
  m.skills.defense = xp100;
  const g4 = I.reconcile(st);
  ok("defense L100 授予装甲植入体", g4.length === 1 && g4[0] === "implant_armor", JSON.stringify(g4));
  // 任意成员达标即可
  const st2 = fresh();
  st2.members[1].skills.gas = xp100;
  ok("任一成员达标即授予（队友 L100）", I.reconcile(st2).indexOf("implant_structure") >= 0);
  ok("植入体计数（laser/shield/missile/armor）", I.count(st) === 4, "n=" + I.count(st));
}

// ---------- 3. 聚合：十类逐值 ----------
{
  const st = fresh();
  const base = I.bonuses(st);
  ok("空档 hpCap.shield = 1", base.hpCap.shield === 1);
  ok("空档 doubleChance.mining = 0", base.doubleChance.mining === 0);
  I.grant(st, "implant_shield");
  I.grant(st, "implant_laser");
  I.grant(st, "implant_repair_alpha");
  I.grant(st, "implant_collect_mining");
  I.grant(st, "implant_double_mining");
  I.grant(st, "implant_refine_eff");
  I.grant(st, "implant_arch_scan");
  I.grant(st, "implant_arch_speed");
  I.grant(st, "implant_arch_unique");
  I.grant(st, "implant_planet_speed");
  I.grant(st, "implant_planet_slot");
  const b = I.bonuses(st);
  ok("护盾 +10%", Math.abs(b.hpCap.shield - 1.10) < 1e-12);
  ok("装甲不变", b.hpCap.armor === 1);
  ok("激光伤害 +5%", Math.abs(b.weaponDamage.laser - 1.05) < 1e-12);
  ok("维修 +10%", Math.abs(b.repair - 1.10) < 1e-12);
  ok("采矿增效 +3%", Math.abs(b.collect.mining - 1.03) < 1e-12);
  ok("采矿双生 4%", Math.abs(b.doubleChance.mining - 0.04) < 1e-12);
  ok("冶炼增效 +6%", Math.abs(b.refiningEff - 1.06) < 1e-12);
  ok("考古扫描 +10%", Math.abs(b.archaeology.scan - 1.10) < 1e-12);
  ok("考古速度 +10%", Math.abs(b.archaeology.speed - 1.10) < 1e-12);
  ok("考古独特 +10%", Math.abs(b.archaeology.unique - 1.10) < 1e-12);
  ok("行星加速 +5%", Math.abs(b.planetSpeed - 1.05) < 1e-12);
  ok("行星槽位 +1", b.planetSlot === 1);
  // 同类型叠加（两枚维修 = ×1.1×1.1）
  I.grant(st, "implant_repair_beta");
  ok("同类脑插连乘", Math.abs(I.bonuses(st).repair - 1.21) < 1e-12);
}

// ---------- 4. 消费点真接线 ----------
{
  // 4.1 三围上限（同一 state 前后对比：defaultState 的成员是 Math.random 生成的，跨档不可比）
  const stB = fresh();
  const mB = stB.members[0];
  const hpA = Sh.maxHpOf(mB, stB);
  I.grant(stB, "implant_shield");
  I.grant(stB, "implant_armor");
  I.grant(stB, "implant_structure");
  const hpB = Sh.maxHpOf(mB, stB);
  ok("maxHpOf 吃护盾脑插 ×1.10", Math.abs(hpB.shield / hpA.shield - 1.10) < 1e-9, hpA.shield + " → " + hpB.shield);
  ok("maxHpOf 吃装甲脑插 ×1.10", Math.abs(hpB.armor / hpA.armor - 1.10) < 1e-9);
  ok("maxHpOf 吃结构脑插 ×1.10", Math.abs(hpB.structure / hpA.structure - 1.10) < 1e-9);

  // 4.2 战斗：武器伤害 + 维修（scanFit(m, evasion, split, cmd, state)）
  const stC = fresh();
  const allEq = (Data.Equipment.all ? Data.Equipment.all() : []);
  const laserEq = allEq.find(e => e.combat && e.combat.kind === "weapon" && e.combat.weaponType === "laser");
  const repairEq = allEq.find(e => e.combat && e.combat.kind === "repair");
  ok("装备表里有激光武器", !!laserEq);
  ok("装备表里有维修器", !!repairEq);
  if (laserEq && repairEq) {
    const m = stC.members[0];
    m.fitted.high = [laserEq.id];
    m.fitted.low = [repairEq.id];
    const fitA = C.scanFit(m, 0, false, null, stC);
    ok("基线有激光 DPS", fitA.dpsByType.laser > 0, "dps=" + fitA.dpsByType.laser);
    ok("基线有维修量", fitA.repair > 0, "rep=" + fitA.repair);
    I.grant(stC, "implant_laser");
    I.grant(stC, "implant_repair_alpha");
    const fitB = C.scanFit(m, 0, false, null, stC);
    ok("战斗激光 DPS 吃脑插 ×1.05", Math.abs(fitB.dpsByType.laser / fitA.dpsByType.laser - 1.05) < 1e-9,
      fitA.dpsByType.laser + " → " + fitB.dpsByType.laser);
    ok("战斗维修吃脑插 ×1.10", Math.abs(fitB.repair / fitA.repair - 1.10) < 1e-9, fitA.repair + " → " + fitB.repair);
  }

  // 4.3 考古扫描强度
  const stD = fresh();
  const mD = stD.members[0];
  const scanA = A.scanStrength(mD, null, stD);
  I.grant(stD, "implant_arch_scan");
  const scanB = A.scanStrength(mD, null, stD);
  ok("考古扫描强度 ×1.10", scanA > 0 && Math.abs(scanB / scanA - 1.10) < 1e-9, scanA + " → " + scanB);

  // 4.4 考古周期 ÷1.10
  const pA = S.archaeologyPeriod(stD, mD, stD.base.nodeId);
  I.grant(stD, "implant_arch_speed");
  const pB = S.archaeologyPeriod(stD, mD, stD.base.nodeId);
  ok("考古周期 ÷1.10（速度脑插）", Math.abs(pA / pB - 1.10) < 1e-9, pA.toFixed(3) + " → " + pB.toFixed(3));
}

// ---------- 5. 掉落 ----------
{
  // 1 代公式：p = (baseTime / REF) / DROP_INV，基准区 baseTime=15 → ≈1.085e-6
  const p = I.miningDropChance(15, "mining");
  ok("采矿掉率 ≈1.085e-6（1 代公式）", Math.abs(p - 15 / 20 / 691200) < 1e-15, p.toExponential(3));
  ok("采气掉率同口径", Math.abs(I.miningDropChance(22.5, "gas") - 22.5 / 20 / 691200) < 1e-15);
  ok("baseTime=0 → 0", I.miningDropChance(0, "mining") === 0);

  const st = fresh();
  ok("未拥有时池非空", I.missingOfSource(st, "archaeology").length === 4);
  const got = I.rollDrop(st, "archaeology", 1, () => 0.0);
  ok("必中掷骰授予 1 枚", !!got && st.implants[got] === true, "got=" + got);
  ok("授予后池减 1", I.missingOfSource(st, "archaeology").length === 3);
  ok("概率 0 不授予", I.rollDrop(st, "archaeology", 0, () => 0) === null);
  // 全收齐后不再掷（1 代重复脑插转提取剂，本作提取剂延后 → 直接不掷，避免白给）
  for (const i of I.missingOfSource(st, "archaeology").slice()) I.grant(st, i.id);
  ok("池空后掷骰返回 null", I.rollDrop(st, "archaeology", 1, () => 0) === null);
}

// ---------- 6. settle 采矿实测（采集增效 + 双生是否真进口产出公式）----------
{
  function mineFixture() {
    const st = fresh();
    const m = st.members[0];
    const node = st.starMap.nodes.find(n => n.abundance && Object.keys(n.abundance).length);
    const ore = Object.keys(node.abundance).sort((a, b) => node.abundance[b] - node.abundance[a])[0];
    const r = Engine.Dispatch.assign(st, m.id, "mine", { nodeId: node.id, oreId: ore, bodyId: null });
    if (!r.ok) throw new Error("assign failed: " + JSON.stringify(r));
    st.lastSeen = 1000;
    return { st, m, ore };
  }
  // 同一成员跑两段等长 dt：第二段前授予脑插，比产出比值（技能微涨用 1e-3 容差）
  const f = mineFixture();
  let r0 = f.st.res[f.ore] || 0;
  S.settle(f.st, 1100);                       // 100s 基线
  const yA = (f.st.res[f.ore] || 0) - r0;
  ok("采矿基线有产出", yA > 0, "y=" + yA);
  I.grant(f.st, "implant_collect_mining");    // 采矿增效 +3%
  r0 = f.st.res[f.ore] || 0;
  S.settle(f.st, 1200);
  const yB = (f.st.res[f.ore] || 0) - r0;
  ok("settle 采矿吃「采集增效」×1.03", Math.abs(yB / yA - 1.03) < 1e-3, yA.toFixed(4) + " → " + yB.toFixed(4));

  I.grant(f.st, "implant_double_mining");      // 双生 4% 按期望并入 ×1.04
  r0 = f.st.res[f.ore] || 0;
  S.settle(f.st, 1300);
  const yC = (f.st.res[f.ore] || 0) - r0;
  ok("settle 采矿吃「双生」×(1+0.04)", Math.abs(yC / yB - 1.04) < 1e-3, yB.toFixed(4) + " → " + yC.toFixed(4));
}

// ---------- 7. 死亡空间 6/10 三处（1 代固定 5%）----------
{
  ok("三处 id 与 1 代一致", I.DEATHSPACE_IDS.join(",") === "angel_ded_6_10,blood_ded_6_10,sansha_ded_6_10");
  const st = fresh();
  ok("指定副本掷中授予", I.dropDeathspace(st, "angel_ded_6_10", () => 0.01) === "implant_ship_mfg");
  ok("已拥有不重复授予", I.dropDeathspace(st, "angel_ded_6_10", () => 0.01) === null);
  const st2 = fresh();
  ok("非指定副本永不掉落", I.dropDeathspace(st2, "angel_ded_10_10", () => 0.01) === null);
  ok("5% 门槛守住（掷 0.06 不给）", I.dropDeathspace(st2, "angel_ded_6_10", () => 0.06) === null);
  const st3 = fresh();
  ok("折叠 k=60 → 概率≈95%（1-(0.95)^60）", I.dropDeathspaceMany(st3, "blood_ded_6_10", 60, () => 0.01) === "implant_ship_mfg");
  const st4 = fresh();
  ok("折叠 k=0 不掷", I.dropDeathspaceMany(st4, "blood_ded_6_10", 0, () => 0.01) === null);
}

// ---------- 8. ensure / 存档清洗 ----------
{
  const st = fresh();
  st.implants = "broken";
  I.ensure(st);
  ok("脏值清成对象", st.implants && typeof st.implants === "object" && !Array.isArray(st.implants));
  st.implants = null;
  I.ensure(st);
  ok("null 清成对象", st.implants && typeof st.implants === "object");
  const st2 = fresh();
  ok("重复授予返回 dup", I.grant(st2, "implant_laser").ok === true && I.grant(st2, "implant_laser").dup === true);
  ok("非法 id 拒绝", I.grant(st2, "implant_nope").ok === false);

  // 货柜桥接契约（2026-11-30）：旧实现 `grantImplant=()=>null` 恒「已拥有」，
  // 导致 1 代 cargo.js:609 全部走 implantdup 分支、首发也被折 200 功勋，真发放分支不可达。
  const st3 = fresh();
  const g1 = sandbox.grantImplant(st3, "implant_laser");
  ok("货柜桥接:首发返回 id 且真写入 state.implants",
    g1 === "implant_laser" && st3.implants.implant_laser === true, "ret=" + g1);
  ok("货柜桥接:重复返回 null（cargo 据此产 implantdup → 折功勋）",
    sandbox.grantImplant(st3, "implant_laser") === null);
  ok("货柜桥接:未知 id 返回 null（不误发）",
    sandbox.grantImplant(st3, "implant_nope") === null);
}

console.log("[implant_probe] PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);
