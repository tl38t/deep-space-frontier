// 探针：科技研究队列（2026-12-05）—— 入队校验 / 投影前置 / 队列上限 / 调序 /
// 完成自动衔接（含离线连续推进）/ 循环共用队列 / 老档兼容。走 vm sandbox，不碰真实存档。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/store.js",
  "js/core/starmap-slim.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/ships.js", "js/data/recipes.js",
  "js/data/raids.js", "js/data/pirates.js", "js/data/equipment.js", "js/data/factions.js",
  "js/data/names.js", "js/data/tech.js",
  "js/engine/tech.js", "js/engine/state.js", "js/engine/base.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, setTimeout, clearTimeout, Set, Map };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f }); }
  catch (e) { console.log("LOADFAIL", f, e.message); process.exit(1); }
}
const NSK = sandbox.NSK;
const Tech = NSK.Engine.Tech, Data = NSK.Data, State = NSK.Engine.State, T = Data.Tech;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra).slice(0, 300) : "")); }
}
function fresh(credits) {
  const s = State.defaultState(Date.now(), Data);
  Tech.ensure(s);
  s.res.credits = credits === undefined ? 1e9 : credits;
  return s;
}
// 一条 5 级、前置是单级节点的科技；把前置直接置为满足，方便测多级队列。
const NODE = T.all().find(n => T.maxLevelOf(n) >= 5 && n.requires && n.requires.length === 1 && T.maxLevelOf(T.byId(n.requires[0].id)) === 1);
function ready(credits) {
  const s = fresh(credits);
  for (const r of NODE.requires) s.tech.levels[r.id] = r.level || 1;
  return s;
}
ok("找到 5 级测试节点 " + (NODE ? NODE.id : "-"), !!NODE);

console.log("\n=== 1. 队列字段与老档兼容 ===");
{
  const s = fresh();
  ok("新档有 queue 数组", Array.isArray(s.tech.queue), s.tech);
  delete s.tech.queue;
  Tech.ensure(s);
  ok("老档补 queue=[]", Array.isArray(s.tech.queue) && s.tech.queue.length === 0);
  const s2 = fresh();
  s2.tech.queue = ["bad@0", "nope@1", "smelt_1@1", "smelt_1@1"];
  Tech.ensure(s2);
  ok("坏键/未知节点被清洗", !s2.tech.queue.some(k => k === "bad@0" || k === "nope@1"), s2.tech.queue);
  ok("重复项去掉", s2.tech.queue.filter(k => k === "smelt_1@1").length === 1, s2.tech.queue);
}

console.log("\n=== 2. 入队校验（不扣钱 / 不跳级 / 上限 5）===");
{
  const s = ready();
  const before = s.res.credits;
  const r = Tech.enqueue(s, NODE.id, 1);
  ok("入队成功", r.ok, r);
  ok("入队不扣星币", s.res.credits === before, [before, s.res.credits]);
  ok("队列记 1 项", s.tech.queue.length === 1, s.tech.queue);
  const r2 = Tech.enqueue(s, NODE.id, 1);
  ok("同一项不能重复入队", !r2.ok && /已在队列/.test(r2.err), r2);
  const r3 = Tech.enqueue(s, NODE.id, 3);
  ok("不能跳级", !r3.ok && /跳级/.test(r3.err), r3);
  for (let i = 2; i <= 6; i++) Tech.enqueue(s, NODE.id, i);
  ok("队列上限 5", s.tech.queue.length === Tech.QUEUE_LIMIT && Tech.QUEUE_LIMIT === 5, s.tech.queue.length);
  const full = Tech.enqueue(s, "syseng", 1);
  ok("满队列拒绝", !full.ok && /已满/.test(full.err), full);
}

console.log("\n=== 3. 调序：上移 / 下移 / 置顶 / 置底 ===");
{
  const s = ready();
  for (let i = 1; i <= 4; i++) Tech.enqueue(s, NODE.id, i);
  const k = s.tech.queue.slice();
  const m = Tech.moveQueue(s, 3, 0);
  ok("move 3→0 成功", m.ok && s.tech.queue[0] === k[3], s.tech.queue);
  const t = Tech.moveQueueToTop(s, 2);
  ok("置顶", t.ok && s.tech.queue[0] === "planfin@2", s.tech.queue);
  const b = Tech.moveQueueToBottom(s, 0);
  ok("置底", b.ok && s.tech.queue[s.tech.queue.length - 1] === "planfin@2", s.tech.queue);
  ok("越界位置拒绝", !Tech.moveQueue(s, -1, 0).ok && !Tech.moveQueue(s, 0, 99).ok);
}

console.log("\n=== 4. 完成 → 自动衔接队首 ===");
{
  const s = ready();
  const t0 = 1_700_000_000_000;
  const st = Tech.start(s, NODE.id, t0);
  ok("start 成功", st.ok, st);
  const firstEnd = st.endsAt;                 // 实际完成时刻（含技能/驻舱乘数）
  Tech.enqueue(s, NODE.id, 2);
  ok("排队 Lv2", s.tech.queue.length === 1, s.tech.queue);
  const done = Tech.advance(s, firstEnd + 1);
  ok("到点完成 Lv1", !!done && done.level === 1, done && done.level);
  ok("Lv1 落盘", Tech.levelOf(s, NODE.id) === 1, Tech.levelOf(s, NODE.id));
  ok("自动衔接：active=Lv2", !!s.tech.active && s.tech.active.id === NODE.id && s.tech.active.targetLevel === 2, s.tech.active);
  ok("队列已出队", s.tech.queue.length === 0, s.tech.queue);
  ok("新项起点 = 上一项完成时刻（虚拟游标）", s.tech.active && s.tech.active.startedAt === firstEnd, s.tech.active && s.tech.active.startedAt);
}

console.log("\n=== 5. 离线连续推进：一次 advance 完成多项，O(队列长度) ===");
{
  const s = ready();
  const t0 = 1_700_000_000_000;
  const st = Tech.start(s, NODE.id, t0);
  for (let i = 2; i <= 4; i++) Tech.enqueue(s, NODE.id, i);
  const far = t0 + 100 * 86400 * 1000;   // 离线 100 天
  const t1 = Date.now();
  const done = Tech.advance(s, far);
  const elapsed = Date.now() - t1;
  ok("一次结算完成首项", !!done && done.level === 1, done && done.level);
  ok("链式完成挂 chained", Array.isArray(done.chained) && done.chained.length === 3, done.chained && done.chained.length);
  ok("等级连续到 Lv4", Tech.levelOf(s, NODE.id) === 4, Tech.levelOf(s, NODE.id));
  ok("队列清空", s.tech.queue.length === 0, s.tech.queue);
  ok("结算耗时与离线时长无关（<200ms）", elapsed < 200, elapsed);
}

console.log("\n=== 6. 投影前置：前序队列项满足后序项 ===");
{
  const target = T.all().find(n => n.requires && n.requires.length === 1 && T.maxLevelOf(T.byId(n.requires[0].id)) === 1 && n.id !== NODE.id);
  const preId = target.requires[0].id;
  const s2 = fresh();
  const r2 = Tech.enqueue(s2, target.id, 1);
  ok("无前置时后置项被拒", !r2.ok && /需先完成|前置/.test(r2.err), r2);
  s2.tech.levels[preId] = 1;
  const r3 = Tech.enqueue(s2, target.id, 1);
  ok("前置完成后可入队", r3.ok, r3);
}

console.log("\n=== 7. 取消 / 移除队列项 / 循环共用队列 ===");
{
  const s = ready();
  Tech.enqueue(s, NODE.id, 1);
  const key = s.tech.queue[0];
  const rm = Tech.dequeue(s, key);
  ok("移除队列项", rm.ok && s.tech.queue.length === 0, rm);
  ok("移除不存在的项拒绝", !Tech.dequeue(s, key).ok);
  s.tech.researchSec = T.CYCLE_UNLOCK_SEC || (1800 * 3600);
  const cyc = T.CYCLE && T.CYCLE[0] ? T.CYCLE[0] : null;
  if (cyc) {
    const r = Tech.enqueue(s, "cycle:" + cyc.id, 1);
    ok("循环研究可入队（与普通科技共用队列）", r.ok, r);
    ok("队列键带 cycle: 前缀", r.ok && r.key.indexOf("cycle:") === 0, r.key);
  } else ok("（无循环定义，跳过）", true);
}

console.log("\n=== 8. 存档往返（队列不丢）===");
{
  const s = ready();
  Tech.enqueue(s, NODE.id, 1);
  Tech.enqueue(s, NODE.id, 2);
  const enc = NSK.Core.encodeLocalSave(s);
  const dec = NSK.Core.decodeLocalSave(enc);
  Tech.ensure(dec);
  ok("编码后队列仍在", dec.tech.queue.length === 2, dec.tech.queue);
  ok("队列项内容一致", JSON.stringify(dec.tech.queue) === JSON.stringify(s.tech.queue));
}

console.log("\n=== 9. 级联入队（1 代 enqueueResearchCascade：一键补齐前置）===");
{
  const pre = NODE.requires[0].id;
  const k = (id, lv) => Tech.formatStepKey(id, lv);
  const s = fresh();
  const before = s.res.credits;
  const r = Tech.enqueueCascade(s, NODE.id, 1);
  ok("级联入队成功", r.ok && Array.isArray(r.enqueued), r);
  ok("前置 + 目标一起排（共 2 项）", r.enqueued.length === 2, r.enqueued);
  ok("前置在前、目标在后", s.tech.queue[0] === k(pre, 1) && s.tech.queue[1] === k(NODE.id, 1), s.tech.queue);
  ok("级联入队不扣星币", s.res.credits === before, [before, s.res.credits]);
  const nx = Tech.startNextFromQueue(s, Date.now());
  ok("队首前置能直接启动", nx.ok && s.tech.active && s.tech.active.id === pre, nx);
}

{
  // 真实三级链：probe 需 signal Lv2；signal 又需 dataan Lv1。
  const s = fresh();
  const r = Tech.enqueueCascade(s, "probe", 1);
  const want = ["dataan@1", "signal@1", "signal@2", "probe@1"];
  ok("多级前置链按拓扑序展开", r.ok && JSON.stringify(s.tech.queue) === JSON.stringify(want), [r, s.tech.queue]);
  ok("多级链共 4 项", r.enqueued.length === 4, r.enqueued);
}

{
  const s = ready();                       // 前置已满足
  const r = Tech.enqueueCascade(s, NODE.id, 1);
  ok("前置已满足只排目标", r.ok && r.enqueued.length === 1 && s.tech.queue[0] === Tech.formatStepKey(NODE.id, 1), r);
  const again = Tech.enqueueCascade(s, NODE.id, 1);
  ok("重复点击不重复入队（无需补排）", again.ok && again.enqueued.length === 0 && s.tech.queue.length === 1, again);
  const next = Tech.enqueueCascade(s, NODE.id, 2);
  ok("显式传下一级可续排", next.ok && next.enqueued.length === 1 && s.tech.queue.length === 2, next);
}

{
  const s = ready();                       // 先占 4 个队列位
  for (let i = 1; i <= 4; i++) Tech.enqueue(s, NODE.id, i);
  const r = Tech.enqueueCascade(s, "probe", 1);
  ok("队列只剩 1 位时只补 1 项", s.tech.queue.length === Tech.QUEUE_LIMIT && r.enqueued.length === 1, [r, s.tech.queue]);
  ok("队列满标记 failed/queueFull", !r.ok && r.queueFull && r.failed.length > 0, r);
  ok("队列满时 reason=QUEUE_FULL", r.reason === "QUEUE_FULL", r.reason);
}

{
  const s = fresh();
  s.tech.researchSec = T.CYCLE_UNLOCK_SEC || (1800 * 3600);
  const cyc = T.CYCLE && T.CYCLE[0];
  if (cyc) {
    const r = Tech.enqueueCascade(s, "cycle:" + cyc.id);
    ok("循环科技走级联不报错", r.ok && r.enqueued.length === 1 && s.tech.queue[0] === "cycle:" + cyc.id + "@1", r);
  } else ok("（无循环定义，跳过）", true);
  const bad = Tech.enqueueCascade(s, "nope", 1);
  ok("未知节点返回失败", !bad.ok && bad.reason === "UNKNOWN_TECH", bad);
}

console.log("\n=== 10. 队列项立即开始（原子启动，失败不丢项）===");
{
  const s = fresh();
  const r = Tech.enqueueCascade(s, "combat_squad_2", 1);
  ok("级联排出战斗编制 I + II", r.ok && r.enqueued.length === 2, r);
  Tech.moveQueue(s, 0, 1);                 // 模拟玩家把前置拖到后面：II 在前、I 在后
  const before = s.tech.queue.slice();
  const bad = Tech.startQueued(s, "combat_squad_2@1", Date.now());
  ok("前置未满足时拒绝启动", !bad.ok && /前置|需先完成/.test(bad.err), bad);
  ok("启动失败不丢队列项", JSON.stringify(s.tech.queue) === JSON.stringify(before), s.tech.queue);
  const good = Tech.startQueued(s, "combat_squad_1@1", Date.now());
  ok("队首前置可原子启动", good.ok && good.targetLevel === 1, good);
  ok("启动后只出队这一项", s.tech.queue.length === 1 && s.tech.queue[0] === "combat_squad_2@1", s.tech.queue);
  ok("有进行中研究时拒绝再启动", !Tech.startQueued(s, "combat_squad_2@1", Date.now()).ok);
}

console.log("\n结果: " + pass + " PASS / " + fail + " FAIL");
if (fail) process.exit(1);
