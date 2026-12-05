// 定向自检：发明树（多棵科技树分区） + 改装件强化（1 代 invention.js:470-899 原式）
// 覆盖：功能线归属 / tierOf 回归 / 成功率·焦点·品质公式 / 科技节点加成 /
//      完整强化流程（扣费→掷骰→pending→落地→实例带词条） / 失败路径 / 存档幂等 / 装配游离实例
// ⚠️ 本探针会跑，但只做只读断言，不写任何落盘文件。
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
  "js/engine/rig-resonance.js", "js/engine/rig-enhance.js", "js/engine/archaeology.js", "js/engine/repair.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const T = Data.Tech, RE = Engine.RigEnhance, EI = Core.EquipInstances;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };

// ---------- 1. 科技树功能线（2026-12-04 起按 LINES 分标签，旧 PACKS/COLS 已删） ----------
ok("功能线 8 条且 key 唯一", T.LINES.length === 8 && new Set(T.LINES.map(l => l.key)).size === 8);
for (const id of ["inv_root", "inv_rig_quality", "inv_rig_theory", "inv_rig_focus", "inv_rig_catalyst",
                 "inv_lab_speed", "inv_lab_matrix", "inv_lab_reduce", "inv_lab_xp"]) {
  ok("节点存在 " + id, !!T.byId(id));
}
ok("发明线节点 12 个（三支柱齐备）", T.all().filter(n => T.lineOf(n) === "invention").length === 12);
ok("非发明线 57 节点（主线 49 + 外交 6 + 拆分）", T.all().filter(n => T.lineOf(n) !== "invention").length === 57);
ok("发明线覆盖 era 0~4", [...new Set(T.all().filter(n => T.lineOf(n) === "invention").map(n => n.era))].sort().join(",") === "0,1,2,3,4");
// 列号 = 前置深度（同线递归 + 跨线只顶一层）
ok("tierOf inv_root=0", T.tierOf(T.byId("inv_root"), {}) === 0);
ok("tierOf inv_rig_theory=2", T.tierOf(T.byId("inv_rig_theory"), {}) === 2);
ok("tierOf inv_rig_catalyst=4", T.tierOf(T.byId("inv_rig_catalyst"), {}) === 4);
ok("tierOf combat_squad_1=0（战斗线根）", T.tierOf(T.byId("combat_squad_1"), {}) === 0);
ok("tierOf titan_command=4（泰坦门禁链尾）", T.tierOf(T.byId("titan_command"), {}) === 4);
ok("每条功能线都有节点（无空标签页）", T.LINES.every(l => T.all().some(n => T.lineOf(n) === l.key)));
// 前置链逐条照 1 代
ok("theory←quality Lv1", T.byId("inv_rig_theory").requires[0].id === "inv_rig_quality" && T.byId("inv_rig_theory").requires[0].level === 1);
ok("focus←theory Lv3", T.byId("inv_rig_focus").requires[0].level === 3);
ok("catalyst←focus Lv3", T.byId("inv_rig_catalyst").requires[0].level === 3);

// ---------- 2. 公式（用实测 crewLevel 反推期望值，不钉死假设）----------
{
  const st = Engine.State.defaultState(1000, Data);
  const L = RE.crewLevel(st, "research");
  const M = RE.crewLevel(st, "manufacture");
  const base = 0.25 + 0.006 * L + 0.003 * M;
  ok("成功率 T1", Math.abs(RE.successChance(st, 1) - base) < 1e-9, "v=" + RE.successChance(st, 1));
  // 每档 −0.06（T5 共 −0.24），但受 0.05 下限钳制 —— 默认成员 Lv5/Lv3 时 base=0.289，T5=0.049→0.05，
  // 断言必须带上钳制，否则差 0.001 就红（2026-11-29 修正）。
  ok("成功率 T5 低 0.24（含 0.05 下限）", Math.abs(RE.successChance(st, 5) - Math.max(0.05, base - 0.24)) < 1e-9, "v=" + RE.successChance(st, 5));
  ok("成功率下限 0.05", RE.successChance(st, 5) >= 0.05);
  ok("焦点率", Math.abs(RE.focusChance(st) - (0.40 + 0.005 * L)) < 1e-9, "v=" + RE.focusChance(st));
  const qw = RE.qualityWeights(st);
  ok("品质权重和=1", Math.abs(qw.common + qw.fine + qw.superb - 1) < 1e-9);
  const c3 = RE.costOf(3);
  ok("T3 isk=18000", c3.isk === 18000);
  ok("T3 bp=4（1+tier）", c3.matrix === 4);
  ok("T3 校准=art_iii_calib", c3.calibId === "art_iii_calib");
  ok("T5 校准=art_v_calib", RE.costOf(5).calibId === "art_v_calib");
  // 科技节点加成
  st.tech.levels.inv_rig_theory = 5;
  ok("theory Lv5 +0.10", Math.abs(RE.successChance(st, 1) - (base + 0.10)) < 1e-9);
  st.tech.levels.inv_rig_focus = 5;
  ok("focus Lv5 +0.10", Math.abs(RE.focusChance(st) - (0.40 + 0.005 * L + 0.10)) < 1e-9);
  st.tech.levels.inv_rig_quality = 1;
  ok("quality 卓越 +0.10", Math.abs(RE.qualityWeights(st).superb - (qw.superb + 0.10)) < 1e-9);
  // 词条池 13 系
  ok("词条池 13 系", RE.rigAffixSeries().length === 13, "n=" + RE.rigAffixSeries().length);
  ok("词条池含 mining_speed", RE.rigAffixSeries().some(s => s.series === "rig_mining_speed"));
}

// ---------- 3. 完整强化流程（rng 注入全 0 = 必成功 + 焦点命中 + 普通品质）----------
{
  const st = Engine.State.defaultState(1000, Data);
  st.res.credits = 1e9; st.res.bp = 1e9;
  st.archaeology.artifacts["art_i_calib"] = 10;
  st.equipment["rig_mining_speed_i"] = 3;
  const isk0 = st.res.credits, bp0 = st.res.bp, cal0 = st.archaeology.artifacts["art_i_calib"];
  const r = RE.enhance(st, { itemId: "rig_mining_speed_i", focus: "rig_mining_speed", rng: () => 0 });
  ok("强化成功", r.ok === true && r.success === true, JSON.stringify({ ok: r.ok, reason: r.reason }));
  ok("扣 isk 6000", st.res.credits === isk0 - 6000);
  ok("扣 bp 2", st.res.bp === bp0 - 2);
  ok("扣校准基体 1", st.archaeology.artifacts["art_i_calib"] === cal0 - 1);
  ok("成功时库存未动（两段式）", st.equipment["rig_mining_speed_i"] === 3);
  const pend = RE.pendingOf(st);
  ok("pending 存在", !!pend && pend.itemId === "rig_mining_speed_i");
  ok("pending 系列=焦点", pend.affix.series === "rig_mining_speed", pend.affix.series);
  ok("pending 品质=普通", pend.affix.quality === "普通");
  // T1 值 0.05、T5 值 0.15 ⇒ 普通档 0.05×(0.03/0.15)=0.01
  ok("词条值按 T5 归一=0.01", Math.abs(pend.affix.value - 0.01) < 1e-9, "v=" + pend.affix.value);
  ok("统计 attempts/success", RE.stats(st).attempts === 1 && RE.stats(st).success === 1);
  const r2 = RE.enhance(st, { itemId: "rig_mining_speed_i", rng: () => 0 });
  ok("pending 期间拒绝再强化", r2.ok === false && r2.reason === "PENDING_EXISTS", r2.reason);
  const p = RE.place(st, "append");
  ok("落地成功", p.ok === true && p.placed === true, JSON.stringify({ ok: p.ok, reason: p.reason }));
  ok("落地扣 1 件库存", st.equipment["rig_mining_speed_i"] === 2);
  ok("新实例带 1 条词条", !!st.equipInstances[p.uid] && st.equipInstances[p.uid].affixes.length === 1);
  ok("pending 已清", RE.pendingOf(st) === null);
  const b = EI.bonusesOf(st, p.uid);
  ok("bonusesOf 基础+词条直加", Math.abs((b.miningEfficiency || 0) - (0.05 + 0.01)) < 1e-9, JSON.stringify(b));
  ok("游离实例可被列出", RE.looseInstances(st).some(x => x.uid === p.uid));
  // 装配游离实例
  const m = st.members[0];
  const cap = (Data.Ships.slotLayout(m.shipId).rig) || 0;
  if (cap > 0) {
    const fr = Engine.Production.fitInstance(st, m.id, "rig", p.uid);
    ok("fitInstance 装配成功", fr.ok === true, fr.err || "");
    ok("装配后不再游离", !RE.looseInstances(st).some(x => x.uid === p.uid));
    ok("fitted 存的是 uid", (m.fitted.rig || []).indexOf(p.uid) >= 0);
    ok("同一实例不能装两处", Engine.Production.fitInstance(st, m.id, "rig", p.uid).ok === false);
  } else {
    console.log("SKIP fitInstance：默认成员舰无 rig 槽");
  }
}

// ---------- 4. 失败路径（rng 全 1 = 必失败）----------
{
  const st = Engine.State.defaultState(1000, Data);
  st.res.credits = 1e9; st.res.bp = 1e9;
  st.archaeology.artifacts["art_ii_calib"] = 5;
  st.equipment["rig_gas_speed_ii"] = 2;
  const gate = RE.check(st, { itemId: "rig_gas_speed_ii" });
  ok("T2 门槛拦截（manufacture<15）", gate.ok === false && gate.reason === "LEVEL_GATE", gate.reason);
  const xpFor = lv => Math.ceil(1000 * (Math.pow(1.1, lv - 1) - 1));
  st.members[0].skills.manufacture = xpFor(20);
  ok("T2 门槛通过（manufacture Lv20）", RE.check(st, { itemId: "rig_gas_speed_ii" }).ok === true);
  const isk0 = st.res.credits;
  const r = RE.enhance(st, { itemId: "rig_gas_speed_ii", rng: () => 1 });
  ok("必失败", r.ok === true && r.success === false);
  ok("失败照扣 isk 12000", st.res.credits === isk0 - 12000);
  ok("失败不损库存", st.equipment["rig_gas_speed_ii"] === 2);
  ok("失败无 pending", RE.pendingOf(st) === null);
  ok("失败不建实例", Object.keys(st.equipInstances).length === 0);
}

// ---------- 5. 存档幂等 ----------
{
  const st = Engine.State.defaultState(1000, Data);
  delete st.invention;
  const n1 = Core.normalize(st);
  ok("normalize 补 invention", !!n1.invention && !!n1.invention.rigEnhance);
  ok("rigEnhance 三字段齐", n1.invention.rigEnhance.attempts === 0 && n1.invention.rigEnhance.success === 0 && n1.invention.rigEnhance.pending === null);
  n1.invention.rigEnhance.pending = "脏值";
  const n2 = Core.normalize(n1);
  ok("脏 pending 被清空", n2.invention.rigEnhance.pending === null);
  ok("幂等二次 normalize", n2.invention.rigEnhance.attempts === 0);
}

console.log("\n=== " + pass + " PASS / " + fail + " FAIL ===");
process.exit(fail ? 1 : 0);
