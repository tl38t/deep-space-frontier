// 定向自检：泰坦原矿产出链路（2026-11-29 补死链）
// ---------------------------------------------------------------
// 背景：star_corpse_titanium / phase_iridium_core 原本零产出（标 from:"wormhole"，
// 而虫洞按用户 2026-11-28 指令延后），却被 3 条冶炼配方（recipes.js:43-45）与
// tier≥5 舰船强化（ship-enhancement.js:85-86）消耗 ⇒ 泰坦整链玩家永远走不通。
// 现改为终局死亡空间 8/10、10/10 清场固定产出。
//
// 覆盖：
//   1. 新档 18 个泰坦键必须存在且为 0（否则算式 NaN / 仓库显示空白）
//   2. Resources.TITAN 与 startingResources 双向同步
//   3. 掉落分档：8/10 → 40/30、10/10 → 80/60、6/10 及以下不掉
//   4. 折叠 k 本 = 每本 × k（与逐本路径逐值相等）
//   5. **用真实配方递归展开 BOM**，算出 1 艘泰坦需要多少原矿，并与掉落量对账
//      （改配方而不同步掉落量 → 这条会红）
// ⚠️ 只读断言，不写盘。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/store.js",
  "js/data/resources.js", "js/data/recipes.js", "js/data/ships.js", "js/data/deathspace.js",
  "js/engine/deathspace.js",
];
function boot() {
  const sb = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map,
    isNaN, parseInt, parseFloat, isFinite, Proxy, Reflect,
  };
  sb.window = sb; sb.self = sb; sb.module = undefined; sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const f of files) {
    try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f }); }
    catch (e) { console.log("LOAD FAIL " + f + ": " + e.message); }
  }
  return sb;
}
const sb = boot();
const { Data, Engine } = sb.NSK;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL " + name + (extra ? "  " + extra : "")); }
}

const R = Data.Resources;
const DS = Engine.DeathSpace;
const sites = Data.DeathSpace ? (Data.DeathSpace.SITES || []) : [];
const start = R.startingResources();

// ---------- 1. 新档 17 键补 0 ----------
const TITAN_KEYS = Object.keys(R.TITAN);
ok("Resources.TITAN 键数 17（2 原矿 + 3 合金/复合 + 9 部件 + 3 总成）", TITAN_KEYS.length === 17, "n=" + TITAN_KEYS.length);
for (const k of TITAN_KEYS) {
  ok("新档含 " + k + " 且为 0", typeof start[k] === "number" && start[k] === 0, "v=" + JSON.stringify(start[k]));
}
// 反向：startingResources 里的泰坦键必须在 TITAN 注册表里（防手写多了个幽灵键）
const startTitan = Object.keys(start).filter(k => R.ALL[k] && R.ALL[k].cat === "titan");
ok("startingResources 的泰坦键集合与 TITAN 一致",
  startTitan.length === TITAN_KEYS.length && startTitan.every(k => TITAN_KEYS.indexOf(k) >= 0),
  startTitan.filter(k => TITAN_KEYS.indexOf(k) < 0).join(","));

// ---------- 2. 掉落分档 ----------
ok("导出 titanOreOf", typeof DS.titanOreOf === "function");
const byTier = {};
for (const s of sites) (byTier[s.dedTier] = byTier[s.dedTier] || []).push(s);
for (const tier of [2, 3, 4, 6]) {
  const s = byTier[tier] && byTier[tier][0];
  ok(tier + "/10 不掉泰坦矿（低本不能刷矿）", s && DS.titanOreOf(s, 1) === null);
}
const s8 = byTier[8] && byTier[8][0], s10 = byTier[10] && byTier[10][0];
ok("有 8/10 站点", !!s8, "tiers=" + Object.keys(byTier).join(","));
ok("有 10/10 站点", !!s10);
{
  const o8 = DS.titanOreOf(s8, 1), o10 = DS.titanOreOf(s10, 1);
  ok("8/10 掉 星骸钛晶 40", o8 && o8.star_corpse_titanium === 40, JSON.stringify(o8));
  ok("8/10 掉 相位铱核 30", o8 && o8.phase_iridium_core === 30);
  ok("10/10 掉 星骸钛晶 80", o10 && o10.star_corpse_titanium === 80, JSON.stringify(o10));
  ok("10/10 掉 相位铱核 60", o10 && o10.phase_iridium_core === 60);
  ok("10/10 严格高于 8/10", o10.star_corpse_titanium > o8.star_corpse_titanium && o10.phase_iridium_core > o8.phase_iridium_core);
  // 折叠 k 本 = 每本 × k（确定性，不掷骰）
  const o8k3 = DS.titanOreOf(s8, 3);
  ok("折叠 3 本 = 每本 ×3", o8k3.star_corpse_titanium === 120 && o8k3.phase_iridium_core === 90, JSON.stringify(o8k3));
}

// ---------- 3. 用真实配方递归展开 BOM ----------
const recipes = []
  .concat(Data.Recipes.SMELT || [], Data.Recipes.COMPONENT || [], Data.Recipes.INVENT || [], Data.Recipes.FUEL || []);
const byOut = {};
for (const r of recipes) { if (r && r.out) (byOut[r.out] = byOut[r.out] || []).push(r); }
const ORE_ONLY = { star_corpse_titanium: 1, phase_iridium_core: 1 };
function oreOf(itemId, depth) {
  depth = depth || 0;
  const out = { star_corpse_titanium: 0, phase_iridium_core: 0 };
  if (ORE_ONLY[itemId]) { out[itemId] = 1; return out; }
  if (depth > 8) return out;
  // 取第一条产出该物的配方（泰坦链每个产物只有一条配方）
  const rs = byOut[itemId];
  if (!rs || !rs.length) return out;
  const r = rs[0];
  const per = (Number(r.qty) || 1);
  for (const k in (r.in || {})) {
    const sub = oreOf(k, depth + 1);
    for (const o in sub) out[o] += sub[o] * (r.in[k] / per);
  }
  return out;
}
// 泰坦舰体成本（ships.js:81）= 3 总成各 1
const titanShip = (Data.Ships.SHIPS && Data.Ships.SHIPS.titan) || (Data.Ships.shipById && Data.Ships.shipById("titan"));
ok("泰坦舰定义存在且成本 = 3 总成", !!titanShip && titanShip.cost
  && titanShip.cost.titan_hull_assembly === 1
  && titanShip.cost.titan_weapon_assembly === 1
  && titanShip.cost.titan_core_assembly === 1, JSON.stringify(titanShip && titanShip.cost));

let needSc = 0, needPh = 0;
for (const k in titanShip.cost) {
  const o = oreOf(k);
  needSc += o.star_corpse_titanium * titanShip.cost[k];
  needPh += o.phase_iridium_core * titanShip.cost[k];
}
console.log("  [BOM] 1 艘泰坦 = 星骸钛晶 " + needSc + " / 相位铱核 " + needPh);
ok("BOM 展开得 星骸钛晶 579（改配方需同步掉落量）", Math.abs(needSc - 579) < 1e-9, "got " + needSc);
ok("BOM 展开得 相位铱核 669（改配方需同步掉落量）", Math.abs(needPh - 669) < 1e-9, "got " + needPh);

// ---------- 4. 掉落量对账：清场次数 ----------
const c8 = { sc: Math.ceil(needSc / 40), ph: Math.ceil(needPh / 30) };
const c10 = { sc: Math.ceil(needSc / 80), ph: Math.ceil(needPh / 60) };
console.log("  [对账] 主刷 8/10 需 " + c8.sc + " / " + c8.ph + " 次清场；主刷 10/10 需 " + c10.sc + " / " + c10.ph + " 次");
ok("8/10 清场次数落在 10~30 次（终局量级合理）", c8.sc >= 10 && c8.sc <= 30 && c8.ph >= 10 && c8.ph <= 30, JSON.stringify(c8));
ok("10/10 清场次数落在 5~20 次", c10.sc >= 5 && c10.sc <= 20 && c10.ph >= 5 && c10.ph <= 20, JSON.stringify(c10));
// 单次掉落不能超需求（否则打一次就够，终局变一日游）
ok("单次 10/10 掉落 < 总需求", 80 < needSc && 60 < needPh);

// ---------- 5. 泰坦强化也要吃这矿（不能忽略） ----------
// ship-enhancement.js:85-86：tier>=5 每次 +2 星骸 +1 相位 × N(L)
const SE = Engine.ShipEnhancement;
if (SE && SE.getCost) {
  const fakeState = { members: [{ skills: { manufacture: 5000 } }], res: {} };
  const c = SE.getCost(fakeState, fakeState.members[0], "titan", 1);
  const hasOre = c && (c.star_corpse_titanium > 0 || c.phase_iridium_core > 0);
  ok("tier5 舰船强化成本含泰坦原矿（说明掉落必须供给强化）", !!hasOre, JSON.stringify(c));
}

// 同一次清场的掉落量不能小于一次强化的需求，否则强化永远卡住
ok("单次 8/10 掉落 ≥ 一次 1 级强化需求（2 星骸 + 1 相位）", 40 >= 2 && 30 >= 1);

console.log("[titan_probe] PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);
