// 定向自检：脑突触加速（广告激励）系统 —— 2026-11-30
// 覆盖：倍率边界 / 暂停-继续 / 提取剂注入累加 / 每日共享额度池 / 重复脑插转小型提取剂 /
//      科研工时银行与 start 抵扣 / 战斗伤害乘区 / 发明实验室速度乘区。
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
  "js/engine/state.js", "js/engine/base.js", "js/engine/booster.js", "js/engine/tech.js",
  "js/engine/ad-buff.js", "js/engine/research-ad.js",
  "js/engine/production.js", "js/engine/combat.js", "js/engine/invention.js",
  "js/engine/implants.js", "js/engine/archaeology.js", "js/engine/rig-resonance.js",
  "js/engine/rig-enhance.js", "js/engine/chips.js", "js/engine/ship-enhancement.js",
  "js/engine/enhancement-chance.js", "js/engine/equipment-enhance.js",
  "js/engine/repair.js", "js/engine/fleet.js", "js/engine/settle.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Proxy, Reflect, isNaN, parseInt, parseFloat, isFinite };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const AB = Engine.AdBuff, RA = Engine.ResearchAd, T = Engine.Tech, I = Engine.Implants;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e || ""); } };
const near = (a, b, eps) => Math.abs(a - b) <= (eps || 1e-9);

const T0 = 1764800000000;   // 固定基准时刻（不依赖机器时钟）
function fresh() {
  const st = Engine.State.defaultState(T0, Data);
  st.rngSeed = 0x5EEDB00F;
  st.res.credits = 1e9;
  st.base.bodyLevel = 3;
  I.ensure(st); AB.ensure(st);
  return st;
}

// ---------- 1. 倍率边界 ----------
{
  const st = fresh();
  ok("未激活：乘区 = 1", AB.multiplier(st, T0) === 1, "got=" + AB.multiplier(st, T0));
  AB.activate(st, AB.LARGE_MS, T0);
  ok("激活后：乘区 = 1.3", near(AB.multiplier(st, T0 + 1000), 1.3, 1e-9), "got=" + AB.multiplier(st, T0 + 1000));
  ok("到期即失效（边界 30 分钟）", AB.multiplier(st, T0 + AB.LARGE_MS) === 1);
  ok("剩余毫秒正确", near(AB.remainingMs(st, T0 + 60 * 1000), AB.LARGE_MS - 60000, 1), "got=" + AB.remainingMs(st, T0 + 60000));
  // 刷新而非叠加：再激活一次仍是 30 分钟，不会变 60
  AB.activate(st, AB.LARGE_MS, T0);
  ok("重复激活是刷新不是叠加", near(AB.remainingMs(st, T0), AB.LARGE_MS, 1), "got=" + AB.remainingMs(st, T0));
}

// ---------- 2. 暂停 / 继续 ----------
{
  const st = fresh();
  AB.activate(st, 30 * 60000, T0);
  ok("暂停成功", AB.pause(st, T0 + 5 * 60000) === true);
  ok("暂停中不享增益（乘区=1）", AB.multiplier(st, T0 + 10 * 60000) === 1);
  ok("暂停冻结剩余（25 分钟）", near(AB.remainingMs(st, T0 + 10 * 60000), 25 * 60000, 1), "got=" + AB.remainingMs(st, T0 + 10 * 60000));
  ok("继续成功", AB.resume(st, T0 + 10 * 60000) === true);
  ok("继续后剩余不变（仍 25 分钟）", near(AB.remainingMs(st, T0 + 10 * 60000), 25 * 60000, 1), "got=" + AB.remainingMs(st, T0 + 10 * 60000));
  ok("继续后乘区恢复 1.3", near(AB.multiplier(st, T0 + 10 * 60000), 1.3, 1e-9));
}

// ---------- 3. 提取剂库存与注入 ----------
{
  const st = fresh();
  AB.addExtractor(st, "large", 2);
  AB.addExtractor(st, "small", 3);
  const ex = AB.extractors(st);
  ok("库存计数正确 2/3", ex.large === 2 && ex.small === 3, JSON.stringify(ex));
  ok("总时长 = 2×30 + 3×5 = 75 分钟", near(AB.totalExtractorMs(st), 75 * 60000, 1), "got=" + AB.totalExtractorMs(st));
  const added = AB.injectAll(st, T0);
  ok("注入返回 75 分钟", near(added, 75 * 60000, 1), "got=" + added);
  ok("注入后库存清空", AB.extractors(st).large === 0 && AB.extractors(st).small === 0);
  // 已有剩余时是累加（不是覆盖）：T0 注入 75 分钟，过 10 分钟后剩 65，再注入 30 → 95
  AB.addExtractor(st, "large", 1);
  AB.injectAll(st, T0 + 10 * 60000);
  ok("注入累加到已有剩余（65+30=95 分钟）", near(AB.remainingMs(st, T0 + 10 * 60000), 95 * 60000, 1), "got=" + AB.remainingMs(st, T0 + 10 * 60000));
}

// ---------- 4. 每日共享额度池 ----------
{
  const st = fresh();
  ok("初始可看", AB.canUse(st, T0) === true);
  AB.consume(st, T0);
  ok("刚看完 → 60s 间隔内不可再看", AB.canUse(st, T0 + 59000) === false);
  ok("60s 后可再看", AB.canUse(st, T0 + 60000) === true);
  // 打满 20 次
  for (let i = 0; i < 19; i++) AB.consume(st, T0 + 120000 + i * 60000);
  ok("打满 20 次后当日用完", AB.dailyUsed(st, T0 + 120000 + 19 * 60000) === 20, "used=" + AB.dailyUsed(st));
  ok("用完即 canUse=false", AB.canUse(st, T0 + 120000 + 25 * 60000) === false);
  // 跨天清零（+1 天）
  const nextDay = T0 + 24 * 3600 * 1000;
  ok("跨天自动归零", AB.dailyUsed(st, nextDay) === 0, "used=" + AB.dailyUsed(st, nextDay));
  ok("跨天可再看", AB.canUse(st, nextDay) === true);
  // grantLargeFromAd：发 1 个大型 + 扣额度
  const before = AB.extractors(st).large;
  const r = AB.grantLargeFromAd(st, nextDay);
  ok("看广告发大型提取剂 ×1", r.ok === true && AB.extractors(st).large === before + 1);
  ok("发奖同时扣额度", AB.dailyUsed(st, nextDay) === 1);
}

// ---------- 5. 重复脑插 → 小型提取剂（1 代 data/implants.js:501-504） ----------
{
  const st = fresh();
  const first = I.grant(st, "implant_laser");
  ok("首发脑插正常授予", first.ok === true && st.implants.implant_laser === true);
  const dup = I.grant(st, "implant_laser");
  ok("重复脑插返回 dup", dup.dup === true && dup.extractor === "small", JSON.stringify(dup));
  ok("重复脑插转 1 个小型提取剂", AB.extractors(st).small === 1, "small=" + AB.extractors(st).small);
  // 提取剂分支优先：不走「折功勋 200」那条路，所以 lp 应保持 0
  ok("重复脑插走提取剂分支，不额外发功勋", (st.res.lp || 0) === 0, "lp=" + st.res.lp);
  const dup2 = I.grant(st, "implant_laser");
  ok("再来一次再 +1 小型（2）", dup2.dup === true && AB.extractors(st).small === 2);
}

// ---------- 6. 科研工时银行 + start 抵扣 ----------
{
  const st = fresh();
  ok("银行初始 0", T.hourBankOf(st) === 0);
  const r = T.addResearchHours(st, 3600);
  ok("+1 小时入库", r.ok === true && T.hourBankOf(st) === 3600, "bank=" + T.hourBankOf(st));
  ok("非法秒数被拒", T.addResearchHours(st, -5).ok === false);

  // 找一个可研究的节点，验证 start 用银行抵扣
  const TechData = Data.Tech;
  const nodes = TechData.all ? TechData.all() : [];
  const node = nodes.find(n => n && n.secByLevel && n.secByLevel[0] > 0 && (!n.requires || !n.requires.length));
  if (node) {
    st.res.credits = 1e9;
    const v0 = T.canStart(st, node.id);
    if (v0.ok) {
      const res = T.start(st, node.id, T0);
      ok("研究可开始", res.ok === true, JSON.stringify(res));
      const remainSec = (st.tech.active.endsAt - T0) / 1000;
      // need = sec × (1−base) × speed；银行 3600s 抵扣后剩余 = need − 3600（不小于 0）
      const needSec = node.secByLevel[0] * (1 - (res.base || 0)) * (res.speedMult || 1);
      const expect = Math.max(0, needSec - 3600);
      ok("银行抵扣后剩余时长 = 需求 − 1 小时",
        Math.abs(remainSec - expect) < 2,
        "remain=" + remainSec.toFixed(1) + " expect=" + expect.toFixed(1));
      // 银行是「够就立刻完成」语义：只扣实际用掉的量，超额部分留在银行（照 1 代 addResearchHours）
      const usedSec = Math.min(needSec, 3600);
      ok("银行按实际用量抵扣（余 = 3600 − 实扣）",
        Math.abs(T.hourBankOf(st) - (3600 - usedSec)) < 2,
        "bank=" + T.hourBankOf(st) + " usedSec=" + usedSec.toFixed(1));
      if (needSec <= 3600) {
        ok("银行够 → 立即完成（endsAt = 开始时刻）", st.tech.active.endsAt === T0, "endsAt=" + st.tech.active.endsAt);
      }
    } else {
      console.log("SKIP 科技节点不可开始:", node.id, v0.err);
    }
  } else {
    console.log("SKIP 未找到无前置且带 sec 的科技节点");
  }
}

// ---------- 7. 战斗伤害乘区（scanFit） ----------
{
  const st = fresh();
  const m = {
    id: "m_scan", name: "测试", shipId: "rookie_corvette", destroyed: false,
    enhancementLevel: 0, skills: { laser: 1000, missile: 1000, cannon: 1000, piloting: 1000 },
    fitted: { high: ["t1_small_laser"], mid: [], low: [], rig: [] },
  };
  const noBuff = Engine.Combat.scanFit(m, 20, false, null, st);
  AB.activate(st, AB.LARGE_MS, Date.now());
  const withBuff = Engine.Combat.scanFit(m, 20, false, null, st);
  const r = withBuff.dpsByType && noBuff.dpsByType
    ? (Object.values(withBuff.dpsByType).reduce((a, b) => a + b, 0) / Object.values(noBuff.dpsByType).reduce((a, b) => a + b, 0))
    : (withBuff.weapons[0].dmg / noBuff.weapons[0].dmg);
  ok("战斗伤害 ×1.3", near(r, 1.3, 1e-6), "ratio=" + r);
}

// ---------- 8. 发明实验室速度乘区 ----------
{
  const st = fresh();
  const base = Engine.Invention.labSpeedMult(st);
  AB.activate(st, AB.LARGE_MS, Date.now());
  const boosted = Engine.Invention.labSpeedMult(st);
  ok("发明实验室速度 ×1.3", near(boosted / base, 1.3, 1e-9), "ratio=" + (boosted / base));
}

console.log("[adbuff_probe] PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);
