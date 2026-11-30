// 定向自检：潜能芯片（1 代 systems/invention.js:1152-1320 + combat.js:1179-1187）
// 覆盖：资源登记 / 奖池权重 128 / 加权抽 / 双生 / 批量上限 / 技能模块全团 +5（引擎真读）/
//      行星·索敌两条 buff / 催化芯片（+10% 且成功才扣）/ 词条芯片（必中+自选系列+卓越）/
//      战斗掉落期望 / 发明树 12 节点
// ⚠️ 只读断言，不写盘。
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
  "js/engine/rig-resonance.js", "js/engine/rig-enhance.js", "js/engine/invention.js", "js/engine/chips.js",
  "js/engine/archaeology.js", "js/engine/repair.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const C = Engine.Chips, T = Data.Tech, S = Engine.Settle, R = Data.Resources, RE = Engine.RigEnhance;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };

function fresh() {
  const st = Engine.State.defaultState(1000, Data);
  st.res.credits = 1e9; st.res.bp = 1e9;
  st.base.bodyLevel = 3;
  C.ensure(st);
  return st;
}

// ---------- 1. 资源登记 ----------
for (const id of ["chip_unknown", "chip_cat", "chip_affix", "chip_buff_planet", "chip_buff_targeting"]) {
  ok("资源已登记 " + id, !!R.ALL[id] && R.meta(id).cat === "special");
}
for (const k of C.skillKeys()) ok("技能芯片已登记 " + k, !!R.ALL["chip_sk_" + k]);
// 1 代真值 18 技能、权重 108；本作合并为 11 项、权重 96，
// 缺的 12 权重 = 行星工业 6 + 索敌 6（本作不是技能 → 改成两个独立 stat buff）。
ok("11 个技能芯片", C.skillKeys().length === 11, "n=" + C.skillKeys().length);
ok("奖池总权重 128（1 代真值）", C.POOL_WEIGHT === 128, "w=" + C.POOL_WEIGHT);
ok("技能权重合计 96", C.POOL.filter(p => p.type === "skill").reduce((s, p) => s + p.weight, 0) === 96);
ok("催化 15 / 词条 5", C.byId("chip_cat").weight === 15 && C.byId("chip_affix").weight === 5);
// 守护：CHIP 里每个键都必须出现在 startingResources（否则新档 state.res[key] === undefined）
{
  const sr = R.startingResources();
  const missing = Object.keys(R.CHIP).filter(k => !(k in sr));
  ok("startingResources 覆盖全部芯片键", missing.length === 0, "缺 " + missing.join(","));
  const stray = Object.keys(sr).filter(k => k.startsWith("chip_") && !(k in R.CHIP));
  ok("startingResources 无多余 chip_ 键", stray.length === 0, "多 " + stray.join(","));
}

// ---------- 2. 解码 ----------
{
  const st = fresh();
  st.res.chip_unknown = 1;
  const r = C.decodeOne(st, { rng: () => 0.001 });
  ok("解码消耗 1 片", st.res.chip_unknown === 0);
  ok("解码计数 +1", st.chips.decodes === 1);
  ok("必中第一档（rng≈0 → 采矿）", r.prize.prizeId === "chip_sk_mining" && st.res.chip_sk_mining === 1, r.prize.prizeId);
  ok("没片时拒绝", C.decodeOne(st).ok === false);
}
// 双生：inv_dec_double 5 级，rng 恒 0 → 首抽 + 双生必触发（0 < 0.05）
{
  const st = fresh();
  st.tech.levels.inv_dec_double = 5;
  st.res.chip_unknown = 2;
  const r = C.decodeOne(st, { rng: () => 0 });
  ok("双生触发并多耗 1 片", !!r.second && st.res.chip_unknown === 0, JSON.stringify(r.second));
  ok("双生计数 +2", st.chips.decodes === 2);
}
// 批量上限
{
  const st = fresh();
  ok("未研究批量 → 上限 1", C.bulkCap(st) === 1);
  st.tech.levels.inv_dec_bulk = 1; ok("Lv1 → 5", C.bulkCap(st) === 5);
  st.tech.levels.inv_dec_bulk = 3; ok("Lv3 → 25", C.bulkCap(st) === 25);
  st.res.chip_unknown = 40;
  const r = C.decodeAll(st, { rng: () => 0.999 });
  ok("批量按上限 25 次", r.times === 25 && st.res.chip_unknown === 15, JSON.stringify(r));
}
// 自动解码开关
{
  const st = fresh();
  ok("未研究 → 自动不可开", C.setAutoEnabled(st, true) === false);
  st.tech.levels.inv_dec_auto = 1;
  ok("研究后可开", C.setAutoEnabled(st, true) === true && C.isAutoEnabled(st) === true);
  ok("默认关（新档）", fresh().chips.auto === false);
}

// ---------- 3. 技能模块：全团 +5 级（引擎真读） ----------
{
  const st = fresh();
  const m = st.members[0];
  const baseLv = S.levelOf(m.skills.mining || 0);
  // 芯片窗口 = now + 10 分钟；skillLvOf 支持注入 nowMs（tick 管线不传 → 走真实时间）
  const NOW = Date.now();
  st.res.chip_sk_mining = 1;
  const r = C.useSkillChip(st, "mining", NOW);
  ok("使用技能芯片成功", r.ok === true && r.levels === 5);
  ok("芯片扣 1", st.res.chip_sk_mining === 0);
  ok("skillLvOf 全团 +5", S.skillLvOf(st, m, "mining", NOW) === baseLv + 5, baseLv + " → " + S.skillLvOf(st, m, "mining", NOW));
  ok("skillBonusOf 同步放大", Math.abs(S.skillBonusOf(st, m, "mining", NOW) - (1 + (baseLv + 5) * 0.02)) < 1e-12);
  ok("其它成员也 +5", S.skillLvOf(st, st.members[1] || m, "mining", NOW) === S.levelOf((st.members[1] || m).skills.mining || 0) + 5);
  // 过期后归零（窗口 10 分钟 → 11 分钟后读回原值）
  ok("过期后回落", S.skillLvOf(st, m, "mining", NOW + 11 * 60 * 1000) === baseLv, "now=+11min");
  // 刷新不叠加
  st.res.chip_sk_mining = 1;
  C.useSkillChip(st, "mining", NOW + 1000);
  st.res.chip_sk_mining = 1;
  const r2 = C.useSkillChip(st, "mining", NOW + 2000);
  ok("重复使用只刷新", r2.refreshed === true && st.skillBuffs.mining.levels === 5);
}

// ---------- 4. 行星 / 索敌 ----------
{
  const st = fresh();
  const NOW = Date.now();
  st.res.chip_buff_planet = 1; st.res.chip_buff_targeting = 1;
  ok("行星 buff 使用前 ×1", C.planetMult(st, NOW) === 1);
  C.useStatChip(st, "planet", NOW);
  ok("行星 buff 生效 ×1.10", Math.abs(C.planetMult(st, NOW) - 1.10) < 1e-12);
  ok("行星 buff 到期 ×1", C.planetMult(st, NOW + 11 * 60 * 1000) === 1);
  ok("索敌 buff 使用前 +0", C.hitAdd(st, NOW) === 0);
  C.useStatChip(st, "targeting", NOW);
  ok("索敌 buff +10", C.hitAdd(st, NOW) === 10);
  ok("索敌 buff 到期 +0", C.hitAdd(st, NOW + 11 * 60 * 1000) === 0);
}

// ---------- 5. 催化芯片（+10% 且成功才扣） ----------
{
  const st = fresh();
  st.equipment["rig_mining_speed_i"] = 5;
  st.archaeology.artifacts["art_i_calib"] = 5;
  st.res.chip_cat = 2;
  const base = RE.successChance(st, 1);
  // 失败路径：rng 恒 0.99 → 先消耗 calib 骰(0.99 不触发) → 成功率骰 0.99 > chance+0.1 → 失败
  const r1 = RE.enhance(st, { itemId: "rig_mining_speed_i", rng: () => 0.98, useCatalyst: true });
  ok("催化下失败不扣片", r1.ok === true && r1.success === false && st.res.chip_cat === 2,
    "cat=" + st.res.chip_cat + " base=" + base);
  // 成功路径：rng 恒 0 → 命中
  const r2 = RE.enhance(st, { itemId: "rig_mining_speed_i", rng: () => 0, useCatalyst: true });
  ok("催化下成功", r2.success === true);
  ok("成功扣 1 片", st.res.chip_cat === 1, "cat=" + st.res.chip_cat);
  ok("催化把成功率抬到 min(1, base+0.10)", Math.abs((r2.chance || 0) - Math.min(1, base + 0.10)) < 1e-12, "chance=" + r2.chance);
  RE.place(st, "discard");
}

// ---------- 6. 词条芯片（必中 + 自选系列 + 卓越 + 顶替校准基体） ----------
{
  const st = fresh();
  st.equipment["rig_mining_speed_i"] = 5;
  // 故意不放校准基体：词条芯片顶替，应当照样能强化
  st.res.chip_affix = 1;
  st.chips.affix["rig_mining_speed"] = 1;
  const r = RE.enhance(st, { itemId: "rig_mining_speed_i", rng: () => 0.99, useAffixChip: true, affixChipSeries: "rig_mining_speed" });
  ok("词条芯片必中（rng 0.99 也成功）", r.ok === true && r.success === true, JSON.stringify(r.reason || ""));
  ok("系列 = 自选", r.affix && r.affix.series === "rig_mining_speed", r.affix && r.affix.series);
  ok("品质 = 卓越", r.affix && r.affix.quality === "卓越", r.affix && r.affix.quality);
  ok("词条芯片已扣（总数归零）", C.affixTotal(st) === 0 && st.res.chip_affix === 0);
  ok("没有该系列时不可用", (function () {
    const s2 = fresh(); s2.equipment["rig_mining_speed_i"] = 2; s2.res.chip_affix = 1;
    const r2 = RE.enhance(s2, { itemId: "rig_mining_speed_i", rng: () => 0, useAffixChip: true, affixChipSeries: "rig_mining_speed" });
    return r2.ok === false || (r2.affix && r2.affix.quality !== "卓越");
  })());
  RE.place(st, "discard");
}

// ---------- 7. 战斗掉落期望 ----------
{
  ok("1 精英 = 3%", Math.abs(C.chipsFromKills(1, 0) - 0.03) < 1e-12);
  ok("1 首领 = 20%", Math.abs(C.chipsFromKills(0, 1) - 0.20) < 1e-12);
  ok("34 精英 ≈ 1.02", Math.abs(C.chipsFromKills(34, 0) - 1.02) < 1e-12);
  const st = fresh();
  const n = C.settleExpected(st, 3.0, () => 0.5);
  ok("期望 3.0 → 整 3 片", n === 3 && st.res.chip_unknown === 3, "n=" + n);
  const st2 = fresh();
  const n2 = C.settleExpected(st2, 0.5, () => 0.9);
  ok("期望 0.5 掷 0.9 → 0 片", n2 === 0 && st2.res.chip_unknown === 0, "n=" + n2);
}

// ---------- 8. 发明树 12 节点 / 支柱① 前置链 ----------
{
  ok("invention 12 节点", T.all().filter(n => T.packOf(n) === "invention").length === 12);
  for (const id of ["inv_dec_double", "inv_dec_bulk", "inv_dec_auto"]) ok("节点存在 " + id, !!T.byId(id));
  ok("double←root1", T.byId("inv_dec_double").requires[0].id === "inv_root");
  ok("bulk 三级", T.maxLevelOf(T.byId("inv_dec_bulk")) === 3);
  ok("auto←bulk3", T.byId("inv_dec_auto").requires[0].id === "inv_dec_bulk" && T.byId("inv_dec_auto").requires[0].level === 3);
  ok("主树 49（原 25 + 补 14 + 专精 7 + 协议 3）", T.all().filter(n => T.packOf(n) === "main").length === 49);
}

// ---------- 9. 存档：新资源 / 新状态字段不被清洗 ----------
{
  const st = fresh();
  st.res.chip_unknown = 7;
  st.skillBuffs.mining = { endAt: 9999999999999, levels: 5 };
  const n = sandbox.NSK.Core.normalize(JSON.parse(JSON.stringify(st)));
  ok("normalize 保留 chip_unknown", n.res.chip_unknown === 7, JSON.stringify(n.res.chip_unknown));
  C.ensure(n);
  ok("ensure 保留 skillBuffs", n.skillBuffs.mining.levels === 5);
}

console.log(`[chip_probe] PASS ${pass} / FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
