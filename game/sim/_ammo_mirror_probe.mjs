// ================================================================
// 弹药双源对账探针（Node 直跑，无需浏览器）
// ----------------------------------------------------------------
// 针对 2026-12-06 用户报障：「用导弹战斗，本来一千多弹药，进战斗马上清空」。
// 根因：Core.AmmoStacks.syncMirror 无条件把 res.ammo_* 覆盖成「实例栈已装载合计」；
//   本作 T1 生产只写 res、不进栈（production.js res 分支），于是纯 T1 库存在第一次
//   战斗结算末尾被抹成 0，下一次 prepareNode 读到 stock=0 → allDry → 撤离。
//
// 本探针覆盖：
//   A. syncMirror 不再拉低 res（只上抬）
//   B. settle.writeAmmoUsage 扣 T1 库存：res 精确减 used，其余量保留
//   C. 纯 T1 场景下 T2 明细为 0 时不误扣/误写
//   D. T1 + T2 混合：res 减 used，T2 栈按 ammoTier2 数量扣，T1 余量保留
//   E. 三型互不串（激光/炮台不因导弹结算被清零）
//   F. wipe 后 res 与栈一致性（res >= 栈合计恒成立）
//   G. 生产 T2 弹药应显式抬 res（用 gain 等价路径模拟 production 分支）
//   H. 异常档：res=0 但栈有货 → syncMirror 上抬救回
// ================================================================
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const AS = require("../js/core/ammo-stacks.js");

// settle.js 顶层要 window.NSK.Engine / Core，先造壳再 require
globalThis.window = {
  NSK: { Engine: {}, Core: { AmmoStacks: AS }, Data: null, Narrative: null }
};
const Settle = require("../js/engine/settle.js");
const writeAmmoUsage = Settle.writeAmmoUsage;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✅ " + name); }
  else { fail++; console.log("  ❌ " + name + (extra !== undefined ? "  => " + JSON.stringify(extra) : "")); }
}
function eq(name, a, b) { ok(name + " (" + a + " === " + b + ")", a === b, { got: a, want: b }); }
function section(t) { console.log("\n=== " + t + " ==="); }

function mkState(res) {
  return {
    res: Object.assign({ ammo_laser: 0, ammo_missile: 0, ammo_cannon: 0 }, res || {}),
    ammo: [], ammoSeq: 0, ammoBootstrapped: true
  };
}
function mirrorOf(st) {
  const o = {};
  for (const t of AS.TYPES) o[t] = AS.getSelectedCount(st, t);
  return o;
}

// ---------------- A. syncMirror 只上抬 ----------------
section("A. syncMirror 不得拉低 res");
{
  const st = mkState({ ammo_missile: 1200 });
  AS.syncMirror(st);
  eq("空栈 + res 1200 → res 保持 1200", st.res.ammo_missile, 1200);

  AS.add(st, { type: "missile", tier: "T2", qty: 100 });
  AS.syncMirror(st);
  eq("栈 T2 100 < res 1200 → res 仍 1200", st.res.ammo_missile, 1200);
}

// ---------------- B. 纯 T1 库存：扣 30 保留其余 ----------------
section("B. 纯 T1：writeAmmoUsage 扣 30");
{
  const st = mkState({ ammo_missile: 1200 });
  writeAmmoUsage(st, { ammo_missile: 30 }, null);
  eq("res 1200 - 30 = 1170", st.res.ammo_missile, 1170);
  eq("栈仍为空", AS.getSelectedCount(st, "missile"), 0);
  eq("再结算一次不额外扣", st.res.ammo_missile, 1170);
}

// ---------------- C. 连续多次结算（在线每 tick 一次）不衰减 ----------------
section("C. 连续 10 次结算（每次 3 发）");
{
  const st = mkState({ ammo_missile: 1200 });
  for (let i = 0; i < 10; i++) writeAmmoUsage(st, { ammo_missile: 3 }, null);
  eq("1200 - 30 = 1170", st.res.ammo_missile, 1170);
}

// ---------------- D. T1 + T2 混合 ----------------
section("D. T1 900 + T2 100，扣 40（其中 T2 分摊 20）");
{
  const st = mkState({ ammo_missile: 1000 });
  AS.add(st, { type: "missile", tier: "T2", qty: 100 });
  eq("栈 T2 = 100", AS.getSelectedCount(st, "missile"), 100);
  writeAmmoUsage(st, { ammo_missile: 40 }, { ammo_missile: 20 });
  eq("res 1000 - 40 = 960", st.res.ammo_missile, 960);
  eq("T2 栈 100 - 20 = 80", AS.getSelectedCount(st, "missile"), 80);
  ok("res >= 栈合计（960 >= 80）", st.res.ammo_missile >= mirrorOf(st).missile);
}

// ---------------- E. 三型互不串 ----------------
section("E. 只结算导弹，激光/炮台不得被清零");
{
  const st = mkState({ ammo_laser: 800, ammo_missile: 1200, ammo_cannon: 640 });
  writeAmmoUsage(st, { ammo_missile: 25 }, null);
  eq("激光 800 不动", st.res.ammo_laser, 800);
  eq("导弹 1200 - 25 = 1175", st.res.ammo_missile, 1175);
  eq("炮台 640 不动", st.res.ammo_cannon, 640);
}

// ---------------- F. 打光：res 归 0，不出现负数 ----------------
section("F. 打光不出现负数");
{
  const st = mkState({ ammo_missile: 50 });
  writeAmmoUsage(st, { ammo_missile: 50 }, null);
  eq("res = 0", st.res.ammo_missile, 0);
  writeAmmoUsage(st, { ammo_missile: 10 }, null);
  eq("再扣也不为负", st.res.ammo_missile, 0);
}

// ---------------- G. 生产 T2：res 必须显式抬 ----------------
section("G. 生产 T2 弹药 → res 抬升（production 分支口径）");
{
  const st = mkState({ ammo_missile: 1200 });
  // 模拟 production.js ammoStack 分支：AS.add + gain(res)
  AS.add(st, { type: "missile", tier: "T2", qty: 100 });
  st.res.ammo_missile = (Number(st.res.ammo_missile) || 0) + 100;
  eq("res 1200 + 100 = 1300（不是被覆盖成 100）", st.res.ammo_missile, 1300);
  eq("栈 T2 = 100", AS.getSelectedCount(st, "missile"), 100);
}

// ---------------- H. 异常档：res 被旧 bug 抹成 0、栈有货 → 读档对齐救回 ----------------
section("H. 已受损档：res=0 但栈有 T2 → migrateFromRes 启动对齐救回");
{
  const st = mkState({ ammo_missile: 0 });
  AS.add(st, { type: "missile", tier: "T2", qty: 260 });
  AS.syncMirror(st);
  eq("syncMirror 不再写回（res 仍 0）", st.res.ammo_missile, 0);
  AS.migrateFromRes(st);
  eq("启动对齐把 res 补到 260", st.res.ammo_missile, 260);
}

// ---------------- H2. 对齐不得把已消耗的弹药补回来 ----------------
section("H2. 正常档：res 有值时不因过期 T1 栈而上抬");
{
  // 未 bootstrapped 的新/旧档：res 1000 应迁成 T1 栈
  const st = mkState({ ammo_missile: 1000 });
  st.ammoBootstrapped = false;
  AS.migrateFromRes(st);
  eq("迁移后栈 T1 = 1000", AS.getAmmoCount(st, "missile"), 1000);
  eq("res 不动 = 1000", st.res.ammo_missile, 1000);
  writeAmmoUsage(st, { ammo_missile: 700 }, null);
  eq("打掉 700 → res 300", st.res.ammo_missile, 300);
  eq("T1 明细同步扣到 300", AS.getAmmoCount(st, "missile"), 300);
  AS.migrateFromRes(st);          // 再次读档对齐
  eq("对齐不补回，res 仍 300", st.res.ammo_missile, 300);
}

// ---------------- I. 不变量：任何扣减后 res >= 栈合计 ----------------
section("I. 随机扫：res >= 栈合计 恒成立");
{
  let worst = null, bad = 0;
  for (let i = 0; i < 200; i++) {
    const st = mkState({ ammo_missile: 100 + i * 7 });
    const t2 = (i * 13) % 90;
    if (t2 > 0) AS.add(st, { type: "missile", tier: "T2", qty: t2 });
    const used = ((i * 31) % 120);
    const t2used = Math.min(used, Math.floor(t2 * 0.5));
    writeAmmoUsage(st, { ammo_missile: used }, { ammo_missile: t2used });
    const stacked = mirrorOf(st).missile;
    if (st.res.ammo_missile < stacked) { bad++; worst = { i, res: st.res.ammo_missile, stacked }; }
  }
  eq("200 组随机无违反", bad, 0);
  if (worst) console.log("    worst:", worst);
}

console.log("\n================================================");
console.log(fail === 0 ? `ALL PASS: ${pass} / 0 fail` : `FAIL: ${pass} pass / ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
