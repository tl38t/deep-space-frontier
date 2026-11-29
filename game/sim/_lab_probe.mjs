// 定向自检：发明树「支柱③ 蓝图效率」四节点（研究加速 / 矩阵循环 / 减免扩容 / 研习精进）
// 1 代正本：js/data/research.js:715-745（节点定义）
//           js/systems/invention.js:97-149（labSpeed）/ 386-407（payOneCycle）/ 431-432（xp×1.25）
// 覆盖：节点数据与前置链 / 四乘区纯函数 / 免耗掷骰确定性 / 入队扣费 / 续批扣费 /
//      耗时 1.25 倍 / 经验取整 / 在线-离线逐值一致 / 无节点时与旧口径逐值回归
// ⚠️ 只读断言，不写任何落盘文件。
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
  "js/engine/rig-resonance.js", "js/engine/rig-enhance.js", "js/engine/invention.js",
  "js/engine/archaeology.js", "js/engine/repair.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const T = Data.Tech, I = Engine.Invention, P = Engine.Production, S = Engine.Settle;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };
const clone = (o) => JSON.parse(JSON.stringify(o));

const KEY_T1 = "ammo:ammo_laser";   // E=1 / tier1 / gate 1 / xp=1
const KEY_T5 = (I.list().find(b => b.tier === 5) || {}).key;

function fresh(xpResearch) {
  const st = Engine.State.defaultState(1000, Data);
  // ⚠️ defaultState 里 rngSeed = Math.random()，两次 fresh 就是两个种子。
  //    凡是「同一存档两条路径结果必须相等」的断言（在线/离线、分帧无关）都必须先钉种子，
  //    否则比的是两个不同随机流，永远红（2026-11-29 踩过一次）。
  st.rngSeed = 0x5EED1234;
  st.res.credits = 1e9; st.res.bp = 1e7;
  I.ensure(st);
  // 发明舱槽位由舰基等级给（BODY_LEVELS：Lv1=0 / Lv2=1 / Lv3=2 / Lv4=3），默认 Lv1 是 0 槽。
  st.base.bodyLevel = 3;   // 深空要塞：3 个发明槽，够本探针用
  st.base.industry.inventQueue = [];
  if (xpResearch) st.members.forEach(m => { m.skills.research = xpResearch; });
  return st;
}

// ---------- 1. 节点数据（逐条照 1 代 research.js:715-745）----------
for (const [id, max, era] of [["inv_lab_speed", 5, 1], ["inv_lab_matrix", 5, 2], ["inv_lab_reduce", 3, 2], ["inv_lab_xp", 1, 3]]) {
  const n = T.byId(id);
  ok("节点存在 " + id, !!n);
  ok(id + " maxLevel=" + max, n && T.maxLevelOf(n) === max, n && n.maxLevel);
  ok(id + " era=" + era, n && n.era === era, n && n.era);
  ok(id + " 属发明区", n && T.packOf(n) === "invention");
}
ok("speed←root Lv1", T.byId("inv_lab_speed").requires.length === 1 && T.byId("inv_lab_speed").requires[0].id === "inv_root");
ok("matrix←speed Lv3", T.byId("inv_lab_matrix").requires[0].id === "inv_lab_speed" && T.byId("inv_lab_matrix").requires[0].level === 3);
ok("reduce←speed Lv3", T.byId("inv_lab_reduce").requires[0].id === "inv_lab_speed" && T.byId("inv_lab_reduce").requires[0].level === 3);
ok("xp←matrix3且reduce3", T.byId("inv_lab_xp").requires.length === 2
  && T.byId("inv_lab_xp").requires.every(r => r.level === 3)
  && T.byId("inv_lab_xp").requires.map(r => r.id).sort().join(",") === "inv_lab_matrix,inv_lab_reduce");
ok("invention 节点 12 个（支柱③ 4 + 改装件强化 5 + 芯片解码 3）", T.all().filter(n => T.packOf(n) === "invention").length === 12);
ok("effects 条数=等级数", ["inv_lab_speed", "inv_lab_matrix", "inv_lab_reduce", "inv_lab_xp"]
  .every(id => T.byId(id).effects.length === T.maxLevelOf(T.byId(id))));

// ---------- 2. 无节点基线：与旧静态口径逐值回归 ----------
{
  const st = fresh();
  ok("基线 labSpeedMult=1", I.labSpeedMult(st) === 1);
  ok("基线 cycleSecondsFor==cycleSecondsOf", I.cycleSecondsFor(st, I.blueprintByKey(KEY_T1)) === I.cycleSecondsOf(I.blueprintByKey(KEY_T1)));
  ok("基线 creditPerCycle=2000", I.creditPerCycle(st, I.blueprintByKey(KEY_T1)) === 2000);
  ok("基线免耗率=0", I.matrixFreeChance(st) === 0);
  const c1 = I.cycleCostFor(st, I.blueprintByKey(KEY_T1), false), c0 = I.cycleCostOf(I.blueprintByKey(KEY_T1));
  ok("基线 cycleCostFor 逐值等于 cycleCostOf", c1.credits === c0.credits && c1.bp === c0.bp, JSON.stringify([c1, c0]));
  ok("基线经验不放大", I.xpForBlueprintIn(st, I.blueprintByKey(KEY_T1)) === I.xpForBlueprint(I.blueprintByKey(KEY_T1)));
  ok("baseline rollFreeMatrix 恒 false", I.rollFreeMatrix(st, 123456) === false);
}

// ---------- 3. 四乘区生效 ----------
{
  const st = fresh();
  st.tech.levels.inv_lab_speed = 5;
  ok("speed Lv5 → ×1.25", Math.abs(I.labSpeedMult(st) - 1.25) < 1e-12);
  ok("speed Lv5 → T1 周期 30/1.25=24", Math.abs(I.cycleSecondsFor(st, I.blueprintByKey(KEY_T1)) - 24) < 1e-9,
    "v=" + I.cycleSecondsFor(st, I.blueprintByKey(KEY_T1)));
  ok("speed Lv5 不改静态 cycleSecondsOf", I.cycleSecondsOf(I.blueprintByKey(KEY_T1)) === 30);

  st.tech.levels.inv_lab_reduce = 3;
  // T1: 2000 − 1200 = 800；T3: 6000 − 1200 = 4800
  ok("reduce Lv3 → T1 800", I.creditPerCycle(st, I.blueprintByKey(KEY_T1)) === 800);
  const t3 = I.list().find(b => b.tier === 3);
  ok("reduce Lv3 → T3 4800", I.creditPerCycle(st, t3) === 4800, "v=" + I.creditPerCycle(st, t3));
  // 下限 0：T1 若减免 1200 不够扣成负数（2000−1200=800 仍正），这里用 clamp 逻辑直接验证
  ok("creditPerCycle 不为负", I.creditPerCycle(st, { tier: 0 }) === 0);

  st.tech.levels.inv_lab_matrix = 5;
  ok("matrix Lv5 → 25%", Math.abs(I.matrixFreeChance(st) - 0.25) < 1e-12);

  st.tech.levels.inv_lab_xp = 1;
  const bp = I.blueprintByKey(KEY_T1);
  ok("lab_xp → ceil(xp×1.25)", I.xpForBlueprintIn(st, bp) === Math.ceil(bp.xp * 1.25), "v=" + I.xpForBlueprintIn(st, bp));
}

// ---------- 4. 免耗掷骰：确定性 + 分布 ----------
{
  const st = fresh();
  st.tech.levels.inv_lab_matrix = 5;
  const a = I.rollFreeMatrix(st, 1700000000123), b = I.rollFreeMatrix(st, 1700000000123);
  ok("同一批次时刻 → 同一结果（确定性）", a === b);
  let hit = 0, N = 2000;
  for (let i = 0; i < N; i++) if (I.rollFreeMatrix(st, 1700000000000 + i * 24000)) hit++;
  const rate = hit / N;
  ok("Lv5 免耗率 ≈25%（±3pp）", Math.abs(rate - 0.25) <= 0.03, "rate=" + rate.toFixed(4));
  st.tech.levels.inv_lab_matrix = 1;
  let hit1 = 0;
  for (let i = 0; i < N; i++) if (I.rollFreeMatrix(st, 1700000000000 + i * 24000)) hit1++;
  ok("Lv1 免耗率 ≈5%（±2pp）", Math.abs(hit1 / N - 0.05) <= 0.02, "rate=" + (hit1 / N).toFixed(4));
}

// ---------- 5. 入队 / 续批扣费 ----------
// 5.1 无节点：与旧口径逐值回归（T1 每循环 2000 + 1）
{
  const st = fresh(1e6);
  const c0 = { credits: st.res.credits, bp: st.res.bp };
  const r = P.enqueueStudy(st, KEY_T1, "me", 1);
  ok("无节点入队 ok", r.ok === true, r.err || "");
  ok("无节点入队扣 2000/1", st.res.credits === c0.credits - 2000 && st.res.bp === c0.bp - 1,
    JSON.stringify([c0.credits - st.res.credits, c0.bp - st.res.bp]));
}
// 5.2 减免扩容：入队与续批都按减免后金额扣
{
  const st = fresh(1e6);
  st.tech.levels.inv_lab_reduce = 3;
  const t3 = I.list().find(b => b.tier === 3);
  const c0 = { credits: st.res.credits, bp: st.res.bp };
  const r = P.enqueueStudy(st, t3.key, "me", 4);
  ok("reduce 入队 ok", r.ok === true, r.err || "");
  ok("reduce 入队扣 4800+3", st.res.credits === c0.credits - 4800 && st.res.bp === c0.bp - 3,
    JSON.stringify([c0.credits - st.res.credits, c0.bp - st.res.bp]));
  const it = st.base.industry.inventQueue[0];
  const T0 = Date.now() - 4000000;
  it.startedAt = T0;
  P.processQueue(st, "invent", T0 + 4000000, 1);   // 一次大步跑完全部 4 批
  ok("reduce 4 批全跑完", st.base.industry.inventQueue.length === 0 && I.countOf(st, t3.key, "me") === 4,
    "done=" + I.countOf(st, t3.key, "me"));
  ok("reduce 4 批共扣 4×4800", st.res.credits === c0.credits - 4 * 4800, "spent=" + (c0.credits - st.res.credits));
  ok("无 matrix 节点 → 图纸 4×3", st.res.bp === c0.bp - 4 * 3, "spent=" + (c0.bp - st.res.bp));
}
// 5.3 矩阵循环：大批量下免耗率 ≈25%
{
  const st = fresh(1e6);
  st.tech.levels.inv_lab_matrix = 5;
  const bp = I.blueprintByKey(KEY_T1);
  const c0 = { credits: st.res.credits, bp: st.res.bp };
  const N = 200;
  const r = P.enqueueStudy(st, KEY_T1, "me", N);
  ok("matrix 入队 ok", r.ok === true, r.err || "");
  const it = st.base.industry.inventQueue[0];
  const T0 = Date.now() - 1e9;
  it.startedAt = T0;
  P.processQueue(st, "invent", T0 + 1e9, 1);
  const done = I.countOf(st, KEY_T1, "me");
  ok("matrix 200 循环跑完", done === N && st.base.industry.inventQueue.length === 0, "done=" + done);
  const savedBp = N * bp.tier - (c0.bp - st.res.bp);
  const savedRate = savedBp / (N * bp.tier);
  ok("matrix 图纸省下 ≈25%（±5pp）", Math.abs(savedRate - 0.25) <= 0.05, "savedRate=" + savedRate.toFixed(4));
  ok("matrix 不影响星币", st.res.credits === c0.credits - N * 2000, "spent=" + (c0.credits - st.res.credits));
  // 掷骰可复现性：同一 (key, 循环序号) 恒同值；序号变化必须真的改变结果（防哈希退化成常数）。
  const stR = fresh(); stR.tech.levels.inv_lab_matrix = 5;
  const s0a = I.rollFreeMatrix(stR, 0, KEY_T1), s0b = I.rollFreeMatrix(stR, 0, KEY_T1);
  ok("免耗掷骰同序号可复现", s0a === s0b);
  const seq = [];
  for (let i = 0; i < 40; i++) seq.push(I.rollFreeMatrix(stR, i, KEY_T1) ? 1 : 0);
  const ones = seq.reduce((a, b) => a + b, 0);
  ok("免耗分布跟随 25%（40 次 6~16 次）", ones >= 6 && ones <= 16, "ones=" + ones);
  ok("免耗序列非全同（序号真的参与种子）", new Set(seq).size === 2, seq.join(""));
}

// ---------- 6. 研究加速：同样时长内批数 ×1.25 ----------
{
  function run(nodes) {
    const st = fresh(1e6);
    Object.assign(st.tech.levels, nodes);
    P.enqueueStudy(st, KEY_T1, "me", 1000);
    const it = st.base.industry.inventQueue[0];
    const T0 = 1600000000000;
    it.startedAt = T0;
    P.processQueue(st, "invent", T0 + 3600 * 1000, 1);
    return I.countOf(st, KEY_T1, "me");
  }
  const a = run({});
  const b = run({ inv_lab_speed: 5 });
  ok("基线 3600s 有批数 > 0", a > 0, "a=" + a);
  ok("研究加速 Lv5 批数 ≈ ×1.25（±3%）", Math.abs(b / a - 1.25) <= 0.03, "a=" + a + " b=" + b + " r=" + (b / a).toFixed(4));
}

// ---------- 7. 经验：研习精进 ×1.25 且与 settle 同口径 ----------
{
  const st = fresh(1e6);
  const bp = I.blueprintByKey(KEY_T5);
  const before = S.recipeBatchXp(st, "invent", { outType: "study", studyKey: KEY_T5 });
  st.tech.levels.inv_lab_xp = 1;
  const after = S.recipeBatchXp(st, "invent", { outType: "study", studyKey: KEY_T5 });
  ok("settle 读到 lab_xp", after === Math.ceil(bp.xp * 1.25) && before === bp.xp, "b=" + before + " a=" + after);
  ok("settle 与 xpForBlueprintIn 同值", after === I.xpForBlueprintIn(st, bp));
}

// ---------- 8. 在线 / 离线逐值一致 ----------
{
  function scenario(steps) {
    const st = fresh(1e6);
    Object.assign(st.tech.levels, { inv_lab_speed: 3, inv_lab_matrix: 3, inv_lab_reduce: 2 });
    P.enqueueStudy(st, KEY_T1, "te", 6);
    const it = st.base.industry.inventQueue[0];
    const T0 = 1690000000000;
    it.startedAt = T0;
    const end = T0 + 3600 * 1000;
    if (steps) {
      for (let n = 1; n <= 60; n++) P.processQueue(st, "invent", T0 + (end - T0) * n / 60, 1);
    } else {
      P.processQueue(st, "invent", end, 1);
    }
    return { te: I.countOf(st, KEY_T1, "te"), credits: st.res.credits, bp: st.res.bp, left: st.base.industry.inventQueue.length };
  }
  const on = scenario(true), off = scenario(false);
  ok("在线/离线 计数一致", on.te === off.te && on.te === 6, JSON.stringify([on.te, off.te]));
  ok("在线/离线 星币一致", on.credits === off.credits);
  ok("在线/离线 图纸一致（免耗掷骰与分帧无关）", on.bp === off.bp, JSON.stringify([on.bp, off.bp]));
  ok("在线/离线 队列残留一致", on.left === off.left);
}

// ---------- 9. 存档清洗不破坏 tech.levels ----------
{
  const st = fresh();
  st.tech.levels.inv_lab_speed = 4;
  const n = sandbox.NSK.Core.normalize(clone(st));
  ok("normalize 保留 inv_lab_speed", n.tech.levels.inv_lab_speed === 4, JSON.stringify(n.tech.levels.inv_lab_speed));
}

console.log(`[lab_probe] PASS ${pass} / FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
