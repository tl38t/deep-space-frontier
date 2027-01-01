// 势力商店重做验收回归（2026-12-16）
// 覆盖：DS-势力商店重做/04-验收.md 的 A 目录与解锁 / B 交易与价格 / C 存档与时间 / D 真实入库与消费
// 运行：node sim/faction_shop_rework_selftest.mjs
// 说明：测试从 index.html 加载全部非 UI 脚本（与游戏同一执行顺序）；只读取交接目录的 02 快照做核对，
//       运行时代码不读交接目录。时间由 FS.setSupplyClock 注入。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HANDOFF = path.resolve(ROOT, "..", "DS-势力商店重做");
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
  .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));

const storage = {};
const sandbox = {
  console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite,
  Set, Map, RegExp, Promise, Error, Symbol, setTimeout, clearTimeout, Uint8Array, ArrayBuffer,
  TextEncoder, TextDecoder, URLSearchParams, btoa, atob,
};
sandbox.localStorage = {
  getItem: k => (k in storage ? storage[k] : null),
  setItem: (k, v) => { storage[k] = String(v); },
  removeItem: k => { delete storage[k]; },
  key: i => Object.keys(storage)[i] ?? null,
  get length() { return Object.keys(storage).length; },
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const FS = Engine.FactionShop, AS = Core.AmmoStacks, B = Engine.Booster, Prod = Engine.Production;
const Persistence = Core.Persistence;
const Supply = Data.Supply;
const Products = Supply.products;
const ByKey = {}; for (const p of Products) ByKey[p.key] = p;
const Snapshot = JSON.parse(fs.readFileSync(path.join(HANDOFF, "02-permanent.json"), "utf8"));

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; fails.push(name); console.log("  FAIL  " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}
function section(name) { console.log("[" + name + "]"); }

let clock = Date.UTC(2026, 11, 15, 4, 0, 0); // 北京时间 2026-12-15 12:00
FS.setSupplyClock(() => clock);
function setClock(ms) { clock = ms; }
function dayStartCST(y, m, d) { return Date.UTC(y, m, d, 16, 0, 0, 0) - 86400000; } // 前一日 UTC 16:00 = 北京当日 00:00

function fresh(patch) {
  const st = Engine.State.defaultState(clock, Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  for (const m of (st.members || [])) if (m && m.assignment && m.assignment.slotType === "command") m.assignment = null;
  if (patch) Object.assign(st, patch);
  return st;
}
function setAllRep(st, rep) { for (const f of st.factions) f.rep = rep; }
function setRep(st, id, rep) { const f = st.factions.find(x => x.id === id); if (f) f.rep = rep; }
function setPermits(st, low, deep) {
  st.frontierPermit = st.frontierPermit || {};
  st.deepSpacePermit = st.deepSpacePermit || {};
  st.frontierPermit.unlocked = !!low;
  st.deepSpacePermit.unlocked = !!deep;
}
function rich(st, rep = 25200, low = true, deep = true) {
  setAllRep(st, rep); setPermits(st, low, deep);
  st.res.credits = 1e12; st.res.lp = 1e12;
  return st;
}
function quote(st, store, key) { return FS.quoteSupply(st, store, key); }
function refOf(q, cur) { return { day: q.day, bought: q.bought, price: cur === "credits" ? q.credits.now : q.lp.now }; }
function buyNow(st, store, key, cur) {
  const q = FS.quoteSupply(st, store, key);
  if (!q.ok) return { ok: false, err: q.err, quote: q };
  return FS.buySupply(st, store, key, cur, refOf(q, cur));
}
function stockOf(st, p) { return FS.supplyStockOf(st, p); }
function setStock(st, p, v) {
  if (p.kind === "fuel") { st.base.fuel = v; if (st.res) st.res.fuel = v; }
  else if (p.kind === "res" || p.kind === "ammo" || p.kind === "booster") st.res[p.key] = v;
  else if (p.kind === "probe") { st.archaeology = st.archaeology || {}; st.archaeology.probes = st.archaeology.probes || {}; st.archaeology.probes[p.key] = v; }
}
function topDiffKeys(a, b) {
  const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out = [];
  for (const k of ks) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push(k);
  return out;
}

console.log("== 势力商店重做验收回归 ==");

// ============================================================
// A1. 补给目录：10 家 / 56 key / 105 上架位置；逐项核对展示与库存入口
// ============================================================
section("A1 补给目录");
ok("Data.Supply 已加载（离线打包）", !!Supply && Array.isArray(Supply.stores) && Array.isArray(Supply.products));
ok("10 家可交易势力", Supply.stores.length === 10 && FS.supplyStores().length === 10, Supply.stores.length);
{
  const storeIds = Supply.stores.map(s => s.id);
  const got = FS.supplyStores().map(s => s.id);
  ok("店铺顺序与配置一致", JSON.stringify(storeIds) === JSON.stringify(got), got);
  ok("无静默集群入口", !storeIds.includes("sansha"));
  ok("56 个唯一补给 key", Products.length === 56 && new Set(Products.map(p => p.key)).size === 56, Products.length);
  let listings = 0; const perStore = {};
  const errs = [];
  for (const p of Products) {
    listings += (p.factionIds || []).length;
    if (!p.name || !p.key) errs.push("meta:" + p.key);
    if (!["res", "fuel", "ammo", "probe", "booster"].includes(p.kind)) errs.push("kind:" + p.key);
    if (!(Number(p.qty) > 0)) errs.push("qty:" + p.key);
    if (!(Number(p.credits) > 0) || !(Number(p.lp) > 0)) errs.push("price:" + p.key);
    if (!(Number(p.limit) >= 1)) errs.push("limit:" + p.key);
    if (![0, 600, 3800, 12600, 25200].includes(Number(p.rep))) errs.push("rep:" + p.key + "=" + p.rep);
    if (!["none", "low", "zero"].includes(p.permit)) errs.push("permit:" + p.key);
    if (!Array.isArray(p.factionIds) || !p.factionIds.length) errs.push("stores:" + p.key);
    for (const fid of (p.factionIds || [])) {
      if (!storeIds.includes(fid)) errs.push("badStore:" + p.key + "@" + fid);
      perStore[fid] = (perStore[fid] || 0) + 1;
      const st = rich(fresh());
      const q = quote(st, fid, p.key);
      if (!q.ok) { errs.push("quote:" + fid + "/" + p.key); continue; }
      const disp = FS.supplyProducts().find(x => x.key === p.key).stores.find(x => x.id === fid);
      if (!disp || !disp.name) errs.push("display:" + fid + "/" + p.key);
      if (q.product.qty !== Number(p.qty) || q.limit !== Number(p.limit)) errs.push("qmeta:" + fid + "/" + p.key);
      if (q.credits.first !== FS.supplyFirstPrice(p.credits, q.factor) || q.lp.first !== FS.supplyFirstPrice(p.lp, q.factor)) errs.push("price:" + fid + "/" + p.key);
      if (q.stock !== stockOf(st, p)) errs.push("stock:" + fid + "/" + p.key);
    }
  }
  ok("105 个上架位置", listings === 105, listings);
  ok("逐项名称/类型/数量/双价/档位/许可/限购有效", errs.length === 0, errs.slice(0, 5));
  ok("10 家均有上架商品且每家均有中立可买", Supply.stores.every(s => {
    const st = rich(fresh(), 0, false, false);
    return Products.some(p => p.factionIds.includes(s.id) && Number(p.rep) === 0 && p.permit === "none" && quote(st, s.id, p.key).group === "buyable");
  }), perStore);
  // 库存入口逐类可读可改
  {
    const st = rich(fresh());
    const cases = [
      ["res", "fe_ore", 321], ["fuel", "fuel", 55], ["ammo", "ammo_laser", 77],
      ["probe", "core_probe_i", 9], ["booster", "booster:shield_recharge_n", 4],
    ];
    let allOk = true, detail = {};
    for (const [kind, key, val] of cases) {
      const p = ByKey[key]; setStock(st, p, val);
      const q = quote(st, p.factionIds[0], key);
      detail[key] = [q.stock, stockOf(st, p)];
      if (q.stock !== val || stockOf(st, p) !== val) allOk = false;
    }
    ok("五种库存入口读法一致", allOk, detail);
    // 燃料读取顺序：base.fuel 优先，缺失时回退 res.fuel
    const pf = ByKey.fuel;
    const s2 = rich(fresh()); s2.base.fuel = 33; s2.res.fuel = 33;
    ok("燃料以 base.fuel 为权威且镜像一致", quote(s2, "federation", "fuel").stock === 33);
    const s3 = rich(fresh()); delete s3.base.fuel; s3.res.fuel = 44;
    ok("燃料缺 base.fuel 时回退 res.fuel", quote(s3, "federation", "fuel").stock === 44);
  }
  // 挂起势力 / 非供货店 / 未知 key 直接请求拒绝
  {
    const st = rich(fresh());
    const bad = [
      ["sansha", "fe_ore"], ["sansha", "fuel"], ["abyssal_inst", "fe_ore"], ["federation", "no_such_key"], ["", "fe_ore"],
    ];
    let allReject = true;
    for (const [sid, key] of bad) {
      const q = fs ? FS.quoteSupply(st, sid, key) : null;
      const r = FS.buySupply(st, sid, key, "credits", { day: 1, bought: 0, price: 1 });
      if (q.ok !== false || r.ok !== false) allReject = false;
    }
    ok("挂起势力/非供货店/未知 key 报价与购买均拒绝", allReject);
    ok("sansha 不在补给店铺列表", !FS.supplyStores().some(s => s.id === "sansha"));
    ok("supplyProductFor 校验商品确实属于该店", FS.supplyProductFor("abyssal_inst", "fe_ore").ok === false && FS.supplyProductFor("sansha", "fuel").ok === false && FS.supplyProductFor("federation", "fe_ore").ok === true);
  }
}

// ============================================================
// A2. 永久品：126 蓝图 / 10 母舰；14 项门槛变更；其余与快照逐项一致
// ============================================================
section("A2 永久品目录与门槛");
{
  const all = FS.items();
  const cnt = k => all.filter(x => x.kind === k).length;
  ok("84 装备 / 14 舰船 / 28 舱段蓝图", cnt("equip") === 84 && cnt("ship") === 14 && cnt("modulebp") === 28, { equip: cnt("equip"), ship: cnt("ship"), modulebp: cnt("modulebp") });
  ok("共 126 张永久蓝图", all.length === 126, all.length);
  const cat = FS.catalog();
  const hulls = cat.list.reduce((n, r) => n + r.hull.length, 0);
  ok("10 艘势力母舰", hulls === 10, hulls);
  // 与快照逐项比对
  let mismatch = [];
  const changed = [];
  for (const b of Snapshot.blueprints) {
    const it = all.find(x => x.kind === b.kind && x.id === b.id);
    if (!it) { mismatch.push("missing:" + b.id); continue; }
    if (it.key !== b.key || it.name !== b.name || it.factionId !== b.factionId) mismatch.push("meta:" + b.id);
    if (it.price !== b.price || it.currency !== b.currency) mismatch.push("price:" + b.id + ":" + it.price + "/" + it.currency);
    if ((it.bodyLevel || 0) !== (b.bodyLevel || 0)) mismatch.push("body:" + b.id + ":" + it.bodyLevel + "/" + b.bodyLevel);
    if ((it.relMin || 0) !== b.rep) mismatch.push("rep:" + b.id + ":" + (it.relMin || 0) + "/" + b.rep);
    const ex = it.reqMat ? { key: it.reqMat.key, qty: it.reqMat.qty } : null;
    if (JSON.stringify(ex) !== JSON.stringify(b.extra)) mismatch.push("extra:" + b.id + ":" + JSON.stringify(ex));
    if (b.priorRep !== b.rep) changed.push(b.id + ":" + b.rep);
  }
  ok("69 张蓝图属性与快照逐项一致", mismatch.length === 0, mismatch.slice(0, 6));
  ok("门槛变更恰为 14 项", changed.length === 14, changed.length);
  const expectChanged = [
    "raider_mining_laser:600", "raider_gas_harvester:600",
    "alliance_drone_link:3800", "alliance_mineral_assimilation:3800", "alliance_gas_assimilation:3800", "alliance_salvage_injector:3800",
    "gale:600", "thunder:3800", "dawnbreaker:12600", "starcrown:25200",
    "bloodthorn:600", "crimson:3800", "crimson_bastion:12600", "eternal_fortress:25200",
  ];
  ok("14 项门槛变更清单正确（公社 2+4，苍穹/赤誓各 4 艘）", expectChanged.every(x => changed.includes(x)) && changed.length === expectChanged.length, changed);
  // 母舰快照
  let hullMis = [];
  for (const h of Snapshot.hulls) {
    const g = Data.Ships.BASE_HULLS.find(x => x.id === h.id);
    if (!g) { hullMis.push("missing:" + h.id); continue; }
    if (g.factionId !== h.factionId || g.relationReq !== h.rep) hullMis.push("rep:" + h.id);
    if (!g.blueprintCost || g.blueprintCost.credits !== h.price.credits || g.blueprintCost.lp !== h.price.lp) hullMis.push("price:" + h.id + ":" + JSON.stringify(g.blueprintCost));
    if (g.bodyLevelReq !== h.bodyLevel) hullMis.push("body:" + h.id);
  }
  ok("10 艘母舰声望/双币价/舰基等级与快照一致", hullMis.length === 0, hullMis);
  // 六艘中立舰船
  const neutral = all.filter(x => x.kind === "ship" && x.neutral);
  ok("6 艘中立舰船仍可买（星币 50000，无势力门槛，挂公社页）", neutral.length === 6
    && neutral.every(x => x.currency === "credits" && x.price === 50000 && (x.relMin || 0) === 0 && x.factionId === "federation")
    && cat.byId.federation.ship.filter(x => x.neutral).length === 6, neutral.map(x => x.id));
  // 公社六张装备门槛
  const proxy = all.filter(x => x.id.startsWith("ded_sansha_"));
  ok("静默死亡空间蓝图由公社代售", proxy.length === 16 && proxy.every(x => x.factionId === "federation" && x.relMin === 0));
  const wings = all.filter(x=>x.kind==="equip" && x.id.startsWith("drone_"));
  for(const fid of ["angel","blood","federation"]){
    const prices=wings.filter(x=>x.factionId===fid).map(x=>x.price).sort((a,b)=>a-b);
    ok(fid+" 三档无人机蓝图功勋",prices.join(",")==="300,700,1500",prices);
    const gates=wings.filter(x=>x.factionId===fid).map(x=>x.relMin).sort((a,b)=>a-b);
    ok(fid+" 三档无人机蓝图",gates.join(",")==="600,3800,12600",gates);
  }
  const fedEq = all.filter(x => !wings.includes(x) && x.kind === "equip" && x.factionId === "federation" && !proxy.includes(x));
  ok("公社装备蓝图 2 张友善 600 + 4 张尊敬 3800", fedEq.length === 6
    && fedEq.filter(x => x.relMin === 600).map(x => x.id).sort().join() === "raider_gas_harvester,raider_mining_laser"
    && fedEq.filter(x => x.relMin === 3800).length === 4, fedEq.map(x => x.id + ":" + x.relMin));
  // 旧档已购不撤销；降声望只锁后续购买
  {
    const st = rich(fresh(), 25200, true, true); st.base.bodyLevel = 3;
    const galeItem = all.find(x => x.id === "gale");
    ok("声望 25200 可买苍穹驱逐舰蓝图", FS.buy(st, "ship", "gale").ok === true);
    setRep(st, "angel", 0);
    ok("降声望后已购蓝图仍在且 check=owned", st.ownedBlueprints.includes("gale") && FS.check(st, galeItem).tone === "owned");
    ok("降声望只锁后续购买（雷霆级被拒）", FS.buy(st, "ship", "thunder").ok === false && !st.ownedBlueprints.includes("thunder"));
    // 已购舰船蓝图仍可造船（材料足够）
    const cost = (Data.Ships.shipBuildCost ? Data.Ships.shipBuildCost("gale") : Data.Ships.shipById("gale").cost) || {};
    for (const k in cost) st.res[k] = 1e9;
    const rb = Prod.buildShip(st, "gale");
    ok("已购蓝图降声望后仍可造船", rb.ok === true, rb.err);
  }
  // A2b. 新手进度可达：两段许可链所需物资都能在签发对应许可之前自采/自制，不反向依赖商店限购物资
  {
    const locked7 = ["no_ore", "zr_ore", "px_ore", "hy_gas", "high_purity_fullerene", "poly_gas", "ultra_pure_poly_gas"];
    const st0 = fresh();
    const sm = st0.starMap || {};
    const regionStage = {}; for (const r of (sm.regions || [])) regionStage[r.id] = Number(r.stage);
    const inStage = stage => (sm.nodes || []).filter(n => regionStage[n.region] === stage);
    // ① 七项「仅 0.0 许可可买」原料：低安(stage2)/边境(stage1 band2) 星带与气云均有正丰度，可自行采集
    const pos = { 1: {}, 2: {} };
    for (const k of locked7) { pos[1][k] = 0; pos[2][k] = 0; }
    for (const stage of [1, 2]) {
      for (const n of inStage(stage)) for (const b of (n.bodies || [])) {
        if (b.kind !== "belt" && b.kind !== "gas") continue;
        for (const k of locked7) if (Number((b.abundance || {})[k]) > 0) pos[stage][k]++;
      }
    }
    ok("低安(stage2)星带/气云产全部 7 项 0.0 许可原料（0.0 许可前可自采）", locked7.every(k => pos[2][k] > 0), pos[2]);
    ok("边境(stage1)星带/气云亦产 7 项高阶梯原料（新手期不会完全断供）", locked7.every(k => pos[1][k] > 0), pos[1]);

    // ② 低安许可（Friendly 600）：需交 50 采矿类 + 50 采气类增强剂。
    //    采矿类：mining_lubricant_n / ore_resonance_n（无蓝图）→ planet_lava + tactic:t1（band1 战斗掉落）。
    //    采气类：gas_rheology_n / fullerene_nucleation_n（考古 loc_i 蓝图）→ planet_ice + tactic:t2（band2 战斗掉落）。
    const minRec = B.recipes().filter(r => r.category === "mining" && !r.requiresBlueprint);
    const gasRec = B.recipes().filter(r => r.category === "gas" && !r.requiresBlueprint);
    const costsOk = (recs) => recs.some(r => {
      const c = B.craftCost(st0, r.id) || {};
      return Object.keys(c).every(k => locked7.indexOf(k) < 0);
    });
    ok("低安许可 · 采矿类增强剂有免蓝图且不吃 0.0 许可原料的配方", minRec.length > 0 && costsOk(minRec), minRec.map(r => r.id));
    const AC = Data.ArchaeologyContent;
    const locI = AC && AC.LOCATIONS.find(l => l.id === "loc_i");
    const gasBp = B.recipes().filter(r => r.category === "gas" && r.requiresBlueprint).map(r => r.id);
    const gasFromLocI = gasBp.filter(id => locI && (locI.boosterBlueprints || []).indexOf(id) >= 0);
    ok("低安许可 · 采气类增强剂虽有蓝图门禁，但蓝图出自 I 级考古点（高安可挖）", locI && locI.tier === "I" && gasFromLocI.length >= 2, { locI: locI && locI.tier, gasFromLocI });
    const gasOkRec = gasFromLocI.map(id => B.getRecipe(id)).filter(r => {
      const c = B.craftCost(st0, r.id) || {};
      return Object.keys(c).every(k => locked7.indexOf(k) < 0);
    });
    ok("低安许可 · 采气类增强剂配方不吃 0.0 许可原料", gasOkRec.length >= 1, gasOkRec.map(r => r.id));
    // 采气类配方原料可获取性：planet_ice 由 stage1 行星产出；tactic:t2 由 band2 战斗掉落（stage1 边境）
    const stage1PlanetTypes = new Set();
    for (const n of inStage(1)) for (const b of (n.bodies || [])) if (b.kind === "planet") stage1PlanetTypes.add(b.planetType);
    const gasIng = {}; for (const r of gasOkRec) for (const k of Object.keys(B.craftCost(st0, r.id) || {})) gasIng[k] = 1;
    const planetOk = Object.keys(gasIng).filter(k => k.indexOf("planet_") === 0).every(k => stage1PlanetTypes.has(k.slice("planet_".length)));
    const tacticOk = Object.keys(gasIng).filter(k => k.indexOf("tactic:") === 0).every(k => {
      const band = Number(k.slice("tactic:t".length));
      return band >= 1 && band <= 2 && (Data.DeathSpace.SITES || []).some(s => Number(s.band) === band);
    });
    ok("低安许可 · 采气类增强剂原料在 stage1 可获取（stage1 行星含 ice、tactic:t2 属 band2）", planetOk && tacticOk, { gasIng, stage1PlanetTypes: [...stage1PlanetTypes] });
    ok("低安许可 · 新手起点可买基础探针（中立/无许可/星币 3000）",
      ByKey.core_probe_i && Number(ByKey.core_probe_i.rep) === 0 && ByKey.core_probe_i.permit === "none" && Number(ByKey.core_probe_i.credits) === 3000);

    // ③ 0.0 许可（崇敬 12600）：需自制 t4_gas_harvester + 1000 总矿石 + 1000 总气体 + 3,000,000 星币。
    //    t4_gas_harvester 成本 = fe_alloy 500 + hy_gas 5 + high_purity_fullerene 10，全部在低安/高安自采自炼。
    const t4 = Data.Equipment.byId("t4_gas_harvester");
    const t4Cost = (t4 && t4.cost) || {};
    const t4Keys = Object.keys(t4Cost);
    const t4Bad = t4Keys.filter(k => locked7.indexOf(k) >= 0 && pos[2][k] <= 0 || k.indexOf("planet_plasma") === 0 || k.indexOf("planet_bio") === 0 || k.indexOf("planet_mag") === 0 || k.indexOf("_moon") >= 0);
    ok("0.0 许可 · t4_gas_harvester 成本只含高安/低安可自采资源（不含 0.0 独占或行星锁定产物）", !!t4 && t4Keys.length > 0 && t4Bad.length === 0, { t4Cost, t4Bad });
    ok("0.0 许可 · 1000 矿石与 1000 气体指标覆盖的 7 项原料在低安均有正丰度（与 ① 同源）", locked7.every(k => pos[2][k] > 0));
    ok("0.0 许可 · 崇敬门槛 12600 与 Reputation.thresholdOf(3) 一致", Data.Reputation.thresholdOf(3) === 12600);
  }
}

// ============================================================
// A3. 声望边界 / 跨店不互相解锁 / 确认期间掉声望 / 母舰直达
// ============================================================
section("A3 声望边界");
{
  const cases = [
    // store, key, baseRep, {boundary: expected allowed}
    ["federation", "fe_ore", 0, { "-8000": false, "-2000": false, "-200": false, "-199": true, "-1": true, "0": true, "599": true }],
    ["federation", "fe_alloy", 600, { "599": false, "600": true }],
    ["mining_guild", "bo_ore", 3800, { "3799": false, "3800": true }],
    ["mining_guild", "no_ore", 12600, { "12599": false, "12600": true }],
    ["mining_guild", "px_ore", 25200, { "25199": false, "25200": true }],
  ];
  let bad = [];
  for (const [sid, key, , map] of cases) {
    for (const repStr in map) {
      const rep = Number(repStr);
      const st = rich(fresh(), rep, true, true);
      const q = quote(st, sid, key);
      if (!!q.allowed !== map[repStr]) bad.push(sid + "/" + key + "@" + rep + "=" + q.allowed);
      if (!map[repStr] && !q.missing.some(m => m.code === "rep")) bad.push("noRepMissing:" + sid + "/" + key + "@" + rep);
      if (q.rep.sign !== Data.Reputation.signOf(rep)) bad.push("sign:" + rep);
    }
  }
  ok("声望边界 -8000/-2000/-200/-199/-1/0/599/600/3799/3800/12599/12600/25199/25200 全对", bad.length === 0, bad.slice(0, 4));
  {
    const st = rich(fresh(), 0, true, true);
    setRep(st, "federation", 25200); setRep(st, "mining_guild", 0);
    ok("某店崇拜不能替另一店解锁", quote(st, "federation", "fe_ore").allowed === true && quote(st, "mining_guild", "bo_ore").locked === true);
  }
  {
    const st = rich(fresh(), 600, true, true);
    const q = quote(st, "federation", "fe_alloy");
    setRep(st, "federation", 0);
    const before = st.res.credits, cnt = JSON.stringify(st.factionSupply);
    const r = FS.buySupply(st, "federation", "fe_alloy", "credits", refOf(q, "credits"));
    ok("确认期间声望下降 → 拒绝且不扣款（旧价先触发 stale，重报价转锁定）", r.ok === false && (r.locked === true || r.stale === true) && st.res.credits === before && JSON.stringify(st.factionSupply) === cnt && quote(st, "federation", "fe_alloy").locked === true, r.err);
  }
  {
    // 母舰页直达走 Base.buyBlueprint 再次校验
    const hull = Data.Ships.baseHullById("hull_angel_raider");
    const needRep = hull.relationReq;
    const mk = rep => { const st = rich(fresh(), 25200, true, true); st.base.bodyLevel = hull.bodyLevelReq; setRep(st, "angel", rep); return st; };
    const hCost = hull.blueprintCost || { credits: 0, lp: 0 };
    let st = mk(needRep - 1);
    const bad = Engine.Base.buyBlueprint(st, "hull_angel_raider");
    ok("母舰直达：声望差 1 被拒", bad.ok === false);
    st = mk(needRep);
    st.res.credits = hCost.credits + 10; st.res.lp = hCost.lp + 10;
    const good = Engine.Base.buyBlueprint(st, "hull_angel_raider");
    ok("母舰直达：声望达标且币足才放行并精确扣双币", good.ok === true && st.res.credits === 10 && st.res.lp === 10, { ok: good.ok, err: good.err, c: st.res.credits, l: st.res.lp });
  }
}

// ============================================================
// A4. 许可与七项原料 / 增强剂限制
// ============================================================
section("A4 许可限制");
{
  const ZERO_RAWS = ["no_ore", "zr_ore", "px_ore", "hy_gas", "high_purity_fullerene", "poly_gas", "ultra_pure_poly_gas"];
  ok("七项 0.0 许可原料均配置 permit=zero", ZERO_RAWS.every(k => ByKey[k] && ByKey[k].permit === "zero"), ZERO_RAWS.filter(k => !ByKey[k] || ByKey[k].permit !== "zero"));
  // 尊敬 + 仅低安许可：no_alloy 可买，no_ore 不可；补 0.0 许可才可
  let st = rich(fresh(), 12600, true, false);
  const qAlloy = quote(st, "mining_guild", "no_alloy");
  const qOre = quote(st, "mining_guild", "no_ore");
  ok("崇敬+仅低安许可：可买 no_alloy、不可买 no_ore", qAlloy.allowed === true && qOre.locked === true && qOre.missing.some(m => m.code === "permit_zero"), { alloy: qAlloy.allowed, ore: qOre.why });
  const qOre2 = quote(st, "mining_guild", "no_ore");
  const rNo = FS.buySupply(st, "mining_guild", "no_ore", "credits", { day: qOre.day, bought: 0, price: qOre.credits.now });
  ok("缺许可时引擎也拒绝（足额货币不能绕过）", rNo.ok === false && rNo.locked === true);
  setPermits(st, true, true);
  ok("补齐 0.0 许可后 no_ore 可买", quote(st, "mining_guild", "no_ore").allowed === true);
  st = rich(fresh(), 12600, true, true);
  ok("极星矿另需崇拜（12600 仍锁）", quote(st, "mining_guild", "px_ore").locked === true && quote(st, "mining_guild", "px_ore").rep.ok === false);
  setAllRep(st, 25200);
  ok("崇拜 + 双许可后极星矿可买", quote(st, "mining_guild", "px_ore").allowed === true);
  // 缺 low 但 deep 为真仍不可（zero 需两者）
  st = rich(fresh(), 25200, false, true);
  ok("zero 许可要求 low 与 deep 同时为真", quote(st, "mining_guild", "px_ore").missing.some(m => m.code === "permit_low"));
  // 七项原料在各自最低声望+仅低安许可时全锁，补 0.0 后全开
  let lockOk = true, openOk = true;
  for (const k of ZERO_RAWS) {
    const p = ByKey[k]; const sid = p.factionIds[0];
    const s1 = rich(fresh(), Number(p.rep), true, false);
    if (quote(s1, sid, k).allowed !== false) lockOk = false;
    const s2 = rich(fresh(), Number(p.rep), true, true);
    if (quote(s2, sid, k).allowed !== true) openOk = false;
  }
  ok("七项原料：仅低安许可全锁、补齐 0.0 许可全开", lockOk && openOk);
  // 低安仍可买成品 no_alloy / zr_alloy
  ok("低安仍可买诺瓦陶金/重锆晶材", ["no_alloy", "zr_alloy"].every(k => { const p = ByKey[k]; const s = rich(fresh(), 12600, true, false); return quote(s, p.factionIds[0], k).allowed === true; }));
  // 增强剂不在 low/zero 许可货架；全部 permit none，仅 600/3800
  const boosters = Products.filter(p => p.kind === "booster");
  ok("增强剂全部 permit=none，且不在低安许可货架", boosters.length > 0 && boosters.every(p => p.permit === "none" && [600, 3800].includes(Number(p.rep))));
  ok("low/zero 许可货架无增强剂/无超旗/泰坦专材/月矿/奇珍/钥匙/加密/T2 弹药", (() => {
    const badKeys = /(spice|moon|titan|key|enc_|ammo_.*t2)/;
    const uncovered = Products.filter(p => p.permit !== "none").filter(p => p.kind === "booster" || badKeys.test(p.key));
    return uncovered.length === 0;
  })());
  // 不把当前星系 Band 当通行证：把星图当前位置改到高安/低安都不改变许可判定
  st = rich(fresh(), 12600, false, false);
  if (st.starMap && st.starMap.nodes && st.starMap.nodes.length) {
    st.starMap.currentNode = st.starMap.nodes[st.starMap.nodes.length - 1].id;
  }
  ok("许可只看签发标志，不看当前 Band/母舰位置", quote(st, "mining_guild", "no_alloy").locked === true);
}

// ============================================================
// B5. 全部 105 个上架位置：分别从星币与 LP 入口买至上限
// ============================================================
section("B5 全货架买满（105 位置 × 双币种）");
{
  let failItems = [];
  let checks = 0;
  for (const p of Products) {
    for (const sid of p.factionIds) {
      for (const cur of ["credits", "lp"]) {
        const st = rich(fresh(), 25200, true, true);
        const balKey = cur;
        const startBal = st.res[balKey];
        const startStock = stockOf(st, p);
        let expectTotal = 0;
        const q0 = quote(st, sid, p.key);
        const first = q0[cur].first;
        for (let n = 0; n < Number(p.limit); n++) {
          const q = quote(st, sid, p.key);
          checks++;
          if (q.bought !== n || q.remaining !== Number(p.limit) - n) { failItems.push(sid + "/" + p.key + "/" + cur + " n=" + n + " bought=" + q.bought); break; }
          const expectPrice = first * Math.pow(2, n);
          if (q[cur].now !== expectPrice) { failItems.push(sid + "/" + p.key + "/" + cur + " price " + q[cur].now + "!=" + expectPrice); break; }
          if (q[cur].next !== (n + 1 < Number(p.limit) ? expectPrice * 2 : null)) failItems.push("next:" + sid + "/" + p.key + "/" + cur + "@" + n);
          const r = FS.buySupply(st, sid, p.key, cur, refOf(q, cur));
          if (!r.ok) { failItems.push(sid + "/" + p.key + "/" + cur + " buy@" + n + " " + r.err); break; }
          expectTotal += expectPrice;
          if (r.paid !== expectPrice || r.qty !== Number(p.qty)) failItems.push("paid/qty:" + sid + "/" + p.key + "/" + cur);
          if (Math.abs((startBal - st.res[balKey]) - expectTotal) > 1e-6) failItems.push("balance:" + sid + "/" + p.key + "/" + cur + "@" + n);
          const otherBal = cur === "credits" ? "lp" : "credits";
          if (st.res[otherBal] !== 1e12) failItems.push("otherCurrency:" + sid + "/" + p.key + "/" + cur);
          if (st.factionSupply.counts[p.key] !== n + 1) failItems.push("count:" + sid + "/" + p.key + "/" + cur + "@" + n);
          if (stockOf(st, p) - startStock !== (n + 1) * Number(p.qty)) failItems.push("stock:" + sid + "/" + p.key + "/" + cur + "@" + n + " got " + (stockOf(st, p) - startStock));
        }
        const qSold = quote(st, sid, p.key);
        if (!qSold.soldOut || qSold.group !== "soldout" || qSold.remaining !== 0) failItems.push("soldout:" + sid + "/" + p.key + "/" + cur);
        if (qSold[cur].next !== null) failItems.push("soldoutNext:" + sid + "/" + p.key + "/" + cur);
        const balBefore = st.res[cur], stockBefore = stockOf(st, p), cntBefore = st.factionSupply.counts[p.key];
        const rSold = FS.buySupply(st, sid, p.key, cur, refOf(qSold, cur));
        if (rSold.ok !== false || !rSold.soldOut) failItems.push("soldBuy:" + sid + "/" + p.key + "/" + cur);
        if (st.res[cur] !== balBefore || stockOf(st, p) !== stockBefore || st.factionSupply.counts[p.key] !== cntBefore) failItems.push("soldChanged:" + sid + "/" + p.key + "/" + cur);
      }
    }
  }
  ok("105 个上架位置 × 双币种买满：扣款/入库/共享次数/下一份/售罄不变全对（" + checks + " 次报价）", failItems.length === 0, failItems.slice(0, 6));
  // 铁硅原矿特定序列
  {
    const st = rich(fresh(), 0, false, false);
    st.res.credits = 200000; st.res.lp = 200;
    const seqC = [], seqL = [];
    const st2 = JSON.parse(JSON.stringify(st));
    for (let i = 0; i < 5; i++) { const q = quote(st, "federation", "fe_ore"); seqC.push(q.credits.now); buyNow(st, "federation", "fe_ore", "credits"); }
    for (let i = 0; i < 5; i++) { const q = quote(st2, "federation", "fe_ore"); seqL.push(q.lp.now); buyNow(st2, "federation", "fe_ore", "lp"); }
    ok("铁硅原矿星币序列 3000/6000/12000/24000/48000 合计 93000 得 1000", seqC.join(",") === "3000,6000,12000,24000,48000" && 200000 - st.res.credits === 93000 && st.res.fe_ore - (fresh().res.fe_ore || 0) === 1000, { seqC, spent: 200000 - st.res.credits });
    ok("铁硅原矿 LP 序列 3/6/12/24/48 合计 93", seqL.join(",") === "3,6,12,24,48" && 200 - st2.res.lp === 93, seqL);
  }
}

// ============================================================
// B6. 公会/公社共享示例（友好 600）
// ============================================================
section("B6 共享限购与切换折扣示例");
{
  const st = rich(fresh(), 0, false, false);
  setRep(st, "federation", 600); setRep(st, "mining_guild", 600);
  st.res.credits = 100000; st.res.lp = 100; st.res.fe_alloy = 0;
  const r1 = buyNow(st, "mining_guild", "fe_alloy", "credits");
  ok("公会付星币 4,750，余额 95,250，LP 不动，库存 100", r1.ok && r1.paid === 4750 && st.res.credits === 95250 && st.res.lp === 100 && st.res.fe_alloy === 100, { r1: r1.paid, c: st.res.credits, l: st.res.lp, s: st.res.fe_alloy });
  const r2 = buyNow(st, "federation", "fe_alloy", "lp");
  ok("公社付 LP 10，余额 90 LP，星币不动，库存 200", r2.ok && r2.paid === 10 && st.res.lp === 90 && st.res.credits === 95250 && st.res.fe_alloy === 200, { paid: r2.paid, l: st.res.lp, c: st.res.credits, s: st.res.fe_alloy });
  const qg = quote(st, "mining_guild", "fe_alloy"), qf = quote(st, "federation", "fe_alloy");
  ok("第三次任一店报价 19,000 星币或 20 LP，两处均剩 3 次", qg.credits.now === 19000 && qg.lp.now === 20 && qf.credits.now === 19000 && qf.lp.now === 20 && qg.remaining === 3 && qg.bought === 2);
  ok("卡片计数口径为已购 2/5 且本次 ×4", qg.bought === 2 && qg.limit === 5 && qg.credits.now === qg.credits.first * 4);
  setRep(st, "mining_guild", 25200); // 崇拜 20%：first 5000*0.8=4000 → ×4=16000；LP 5*0.8=4 → ×4=16
  const qg2 = quote(st, "mining_guild", "fe_alloy"), qf2 = quote(st, "federation", "fe_alloy");
  ok("切换公会为崇拜：公会第三份 16,000/16 LP，公社仍 19,000/20 LP", qg2.credits.now === 16000 && qg2.lp.now === 16 && qf2.credits.now === 19000 && qf2.lp.now === 20, { g: [qg2.credits.now, qg2.lp.now], f: [qf2.credits.now, qf2.lp.now] });
  const r3 = buyNow(st, "mining_guild", "fe_alloy", "credits");
  ok("购买后立即推进两家共享次数（bought=3）", r3.ok && r3.bought === 3 && quote(st, "federation", "fe_alloy").bought === 3 && st.factionSupply.counts.fe_alloy === 3);
  ok("赤镍矿仍是第一份（仅按本店友善95折 2850，不同 key 互不影响）", quote(st, "federation", "ni_ore").bought === 0 && quote(st, "federation", "ni_ore").credits.now === 2850, { b: quote(st, "federation", "ni_ore").bought, now: quote(st, "federation", "ni_ore").credits.now });
}

// ============================================================
// B7. 折扣公式、下限、旧报价过期、LP 半入
// ============================================================
section("B7 折扣与取整");
{
  // 系数 0.7695：尊敬 0.9 × 科技 0.9（用例指定）× 商业奇才 0.95
  let st = rich(fresh(), 0, false, false);
  setRep(st, "federation", 3800);
  st.res.credits = 100000; st.res.lp = 100;
  {
    const cm = st.members.find(x => !x.destroyed);
    cm.mods.shop = 0.05; cm.assignment = { type: "station", slotType: "command", slotId: "3,4" };
  }
  const origShop = Engine.Tech.shopPriceMult;
  Engine.Tech.shopPriceMult = () => 0.9;
  try {
    const q = quote(st, "federation", "fe_alloy");
    ok("尊敬+科技0.9+商业奇才0.05 系数 0.7695", Math.abs(q.factor - 0.7695) < 1e-9, q.factor);
    ok("首份 3,848 星币或 4 LP", q.credits.first === 3848 && q.lp.first === 4, { c: q.credits.first, l: q.lp.first });
    ok("第二份预告 7,696 星币或 8 LP", q.credits.next === 7696 && q.lp.next === 8, { c: q.credits.next, l: q.lp.next });
    const qb = quote(st, "federation", "fe_alloy"); buyNow(st, "federation", "fe_alloy", "credits");
    const qn = quote(st, "federation", "fe_alloy");
    ok("买一份后第二份报价 7,696 星币或 8 LP", qn.credits.now === 7696 && qn.lp.now === 8, { c: qn.credits.now, l: qn.lp.now });
  } finally { Engine.Tech.shopPriceMult = origShop; }
  // 真实科技节点（市场准入 lv3 → 0.91）
  st = rich(fresh(), 0, false, false); setRep(st, "federation", 3800);
  st.tech.levels = { dip_market: 3 };
  ok("真实外交科技 dip_market:3 → shopPriceMult 0.91 且补给随之重算", Engine.Tech.shopPriceMult(st) === 0.91 && Math.abs(quote(st, "federation", "fe_alloy").factor - 0.9 * 0.91) < 1e-9, quote(st, "federation", "fe_alloy").factor);
  // 崇拜 + 科技 0.5 + 商业奇才 0.05 → 0.38 触发 0.60 下限
  st = rich(fresh(), 0, false, false); setRep(st, "federation", 25200);
  st.tech.levels = { dip_market: 17 }; // 1-0.51 = 0.49 → shopPriceMult 夹到 0.5
  const m = st.members.find(x => !x.destroyed);
  m.mods.shop = 0.05; m.assignment = { type: "station", slotType: "command", slotId: "3,4" };
  const qc = quote(st, "federation", "fe_alloy");
  ok("崇拜+科技0.5+奇才0.05 触发 0.60 下限，首份 3,000 或 3 LP", qc.factor === 0.6 && qc.credits.first === 3000 && qc.lp.first === 3, { f: qc.factor, c: qc.credits.first, l: qc.lp.first });
  // 切换指挥官旧报价过期
  {
    const s = rich(fresh(), 600, false, false); s.res.credits = 100000; s.res.fe_alloy = 0;
    const q = quote(s, "federation", "fe_alloy"); // friendly: 4750
    const mm = s.members.find(x => !x.destroyed);
    mm.mods.shop = 0.05; mm.assignment = { type: "station", slotType: "command", slotId: "3,4" };
    const q2 = quote(s, "federation", "fe_alloy");
    ok("换指挥官后首价重算（4750→4513）", q2.credits.now === Math.floor(5000 * 0.95 * 0.95 + 0.5), q2.credits.now);
    const before = s.res.credits;
    const r = FS.buySupply(s, "federation", "fe_alloy", "credits", refOf(q, "credits"));
    ok("旧报价在换指挥官后失效且不扣款", r.ok === false && r.stale === true && s.res.credits === before, r.err);
  }
  // 提升科技旧报价过期
  {
    const s = rich(fresh(), 600, false, false); s.res.credits = 100000;
    const q = quote(s, "federation", "fe_alloy");
    s.tech.levels = { dip_market: 3 };
    const r = FS.buySupply(s, "federation", "fe_alloy", "credits", refOf(q, "credits"));
    ok("提升科技后旧报价失效", r.ok === false && r.stale === true, r.err);
  }
  // LP 1.5 向上取 2（首价公式整数半入）
  ok("首份公式 1.5 向上取 2", FS.supplyFirstPrice(3, 0.5) === 2 && FS.supplyFirstPrice(2, 0.75) === 2 && FS.supplyFirstPrice(2, 0.5) === 1, [FS.supplyFirstPrice(3, 0.5), FS.supplyFirstPrice(2, 0.75)]);
  {
    const s = rich(fresh(), 0, false, false); setRep(s, "federation", 600);
    ok("友善 5% 下 2 LP 燃料首份 1.9 取整为 2", quote(s, "federation", "fuel").lp.first === 2);
  }
  // 折扣不变精确翻倍，禁止重复四舍五入：LP 5 供应商 (3848/4?) 上面已验证 4→8；再验 5 折下 3 → 3,6,12
  {
    const s = rich(fresh(), 600, false, false);
    const p = quote(s, "federation", "fe_ore"); // LP first = floor(3*0.95+0.5)=3
    ok("低价 LP 折扣取整后精确翻倍（3→3/6/12）", p.lp.first === 3 && p.lp.next === 6 && buyNow(s, "federation", "fe_ore", "lp").paid === 3 && quote(s, "federation", "fe_ore").lp.now === 6 && quote(s, "federation", "fe_ore").lp.next === 12);
  }
}

// ============================================================
// B8. 拒绝与回滚
// ============================================================
section("B8 拒绝/双击/回滚");
{
  // 一种币不足另一种足够
  let st = rich(fresh(), 600, false, false); st.res.credits = 0; st.res.lp = 100; st.res.fe_alloy = 0;
  let q = quote(st, "federation", "fe_alloy");
  let r = FS.buySupply(st, "federation", "fe_alloy", "credits", refOf(q, "credits"));
  ok("星币不足但 LP 足够：只禁星币不自动切换", q.credits.can === false && q.lp.can === true && r.ok === false && r.short === true && st.res.lp === 100 && st.res.fe_alloy === 0);
  r = buyNow(st, "federation", "fe_alloy", "lp");
  ok("LP 通道仍可正常成交", r.ok === true && r.paid === 5 && st.res.lp === 95 && st.res.fe_alloy === 100, r.err);
  // 刚好 / 少 1 / 小数
  st = rich(fresh(), 0, false, false); st.res.credits = 3000; st.res.lp = 0; st.res.fe_ore = 0;
  q = quote(st, "federation", "fe_ore");
  r = FS.buySupply(st, "federation", "fe_ore", "credits", refOf(q, "credits"));
  ok("刚好足额可买，扣完余额 0", r.ok === true && st.res.credits === 0 && st.res.fe_ore === 200);
  st = rich(fresh(), 0, false, false); st.res.credits = 2999; st.res.lp = 0;
  q = quote(st, "federation", "fe_ore"); r = FS.buySupply(st, "federation", "fe_ore", "credits", refOf(q, "credits"));
  ok("少 1 拒绝且余额不变", r.ok === false && r.short === true && st.res.credits === 2999 && q.credits.shortfall === 1);
  st = rich(fresh(), 0, false, false); st.res.credits = 2999.5; st.res.lp = 0;
  q = quote(st, "federation", "fe_ore"); r = FS.buySupply(st, "federation", "fe_ore", "credits", refOf(q, "credits"));
  ok("小数余额差 0.5 拒绝且短差 0.5 精确", r.ok === false && st.res.credits === 2999.5 && q.credits.shortfall === 0.5);
  st.res.credits = 3000.25;
  q = quote(st, "federation", "fe_ore"); r = FS.buySupply(st, "federation", "fe_ore", "credits", refOf(q, "credits"));
  ok("余额含小数成交后保留 0.25", r.ok === true && st.res.credits === 0.25, st.res.credits);
  st = rich(fresh(), 0, false, false); st.res.credits = 0; st.res.lp = 0;
  q = quote(st, "federation", "fe_ore");
  ok("两种都不足：can 全 false，组=poor", q.credits.can === false && q.lp.can === false && q.group === "poor");
  // 非法参数 / 伪造价格数量
  st = rich(fresh(), 0, false, false); st.res.credits = 100000; st.res.lp = 100;
  q = quote(st, "federation", "fe_ore");
  const badCur = FS.buySupply(st, "federation", "fe_ore", "gold", refOf(q, "credits"));
  const badRef = FS.buySupply(st, "federation", "fe_ore", "credits", { day: q.day, bought: 0, price: 1 });
  const badDay = FS.buySupply(st, "federation", "fe_ore", "credits", { day: q.day + 1, bought: 0, price: 3000 });
  const badQty = FS.buySupply(st, "federation", "fe_ore", "credits", { day: q.day, bought: 0, price: 3000, qty: 99999, discount: 0 });
  const feBase = 200; // 新档初始持有 200 铁硅原矿
  ok("错误币种/伪造价格/伪造日期/伪造数量均无法绕过", badCur.ok === false && badRef.ok === false && badRef.stale === true && badDay.ok === false && badQty.ok === true && badQty.qty === 200 && st.res.fe_ore === feBase + 200 && st.res.credits === 97000, { badQty: badQty.qty, stock: st.res.fe_ore, c: st.res.credits });
  ok("拒绝未知 key/非供货店/非字符串参数", FS.buySupply(st, "federation", "nope", "credits", refOf(q, "credits")).ok === false && FS.buySupply(st, "abyssal_inst", "fe_ore", "credits", refOf(q, "credits")).ok === false && FS.buySupply(st, null, "fe_ore", "credits", refOf(q, "credits")).ok === false);
  // 连续两次同一报价只扣一份
  st = rich(fresh(), 0, false, false); st.res.credits = 100000; st.res.fe_ore = 0;
  q = quote(st, "federation", "fe_ore");
  const r1 = FS.buySupply(st, "federation", "fe_ore", "credits", refOf(q, "credits"));
  const r2 = FS.buySupply(st, "federation", "fe_ore", "credits", refOf(q, "credits"));
  ok("连续点两次同一报价只扣一份（第二次 stale）", r1.ok === true && r2.ok === false && r2.stale === true && st.res.credits === 97000 && st.res.fe_ore === 200 && st.factionSupply.counts.fe_ore === 1);
  // 取消确认（不调用购买）：无任何变化
  st = rich(fresh(), 0, false, false); quote(st, "federation", "fe_ore");
  const beforeCancel = JSON.stringify({ c: st.res.credits, s: st.res.fe_ore, f: st.factionSupply });
  quote(st, "federation", "fe_ore");
  ok("取消确认（只报价）不产生任何扣款或次数变化", beforeCancel === JSON.stringify({ c: st.res.credits, s: st.res.fe_ore, f: st.factionSupply }));
  // 模拟发货失败回滚：Base.setFuel 不写入足额
  st = rich(fresh(), 0, false, false); st.base.fuel = 10; st.res.fuel = 10; st.res.credits = 100000;
  const origSetFuel = Engine.Base.setFuel;
  Engine.Base.setFuel = (s) => 10;
  let rFuel;
  try { rFuel = buyNow(st, "federation", "fuel", "credits"); } finally { Engine.Base.setFuel = origSetFuel; }
  ok("发货失败完整回滚（燃料未变、货币未扣、次数未增）", rFuel.ok === false && rFuel.rolledBack === true && st.base.fuel === 10 && st.res.fuel === 10 && st.res.credits === 100000 && !(st.factionSupply.counts.fuel > 0), rFuel.err);
  // 模拟保存失败回滚
  st = rich(fresh(), 0, false, false); st.res.credits = 100000; st.res.fe_ore = 0;
  const origSave = Persistence.save;
  Persistence.save = () => false;
  let rSave;
  try { rSave = buyNow(st, "federation", "fe_ore", "credits"); } finally { Persistence.save = origSave; }
  ok("保存失败完整回滚且提示重试", rSave.ok === false && rSave.rolledBack === true && rSave.saved === false && st.res.credits === 100000 && st.res.fe_ore === 0 && !st.factionSupply.counts.fe_ore, rSave.err);
}

// ============================================================
// B9. 混用货币的限购序列 / 折扣变化不重置次数 / 买永久品不影响日常
// ============================================================
section("B9 限购序列混用币种");
{
  function seqTest(store, key, limit) {
    const st = rich(fresh(), 25200, true, true);
    const curs = ["credits", "lp", "credits", "lp", "credits"];
    for (let i = 0; i < limit; i++) {
      const r = buyNow(st, store, key, curs[i]);
      if (!r.ok || r.bought !== i + 1) return { ok: false, at: i, err: r.err, r };
    }
    const q = quote(st, store, key);
    const rExtra = FS.buySupply(st, store, key, "credits", refOf(q, "credits"));
    return { ok: q.soldOut === true && rExtra.ok === false && rExtra.soldOut === true && st.factionSupply.counts[key] === limit, soldOut: q.soldOut, extra: rExtra.err };
  }
  const r2 = seqTest("mining_guild", "px_ore", 2);
  const r3 = seqTest("mining_guild", "no_ore", 3);
  const r5 = seqTest("federation", "fe_ore", 5);
  ok("限购 2/3/5 商品混用星币与 LP 付满后被拒", r2.ok && r3.ok && r5.ok, { r2, r3, r5 });
  // 折扣变化不重置次数
  const st = rich(fresh(), 0, false, false);
  buyNow(st, "federation", "fe_ore", "credits");
  setRep(st, "federation", 25200);
  const q = quote(st, "federation", "fe_ore");
  ok("折扣变化后次数保留（bought=1，新首价×2）", q.bought === 1 && q.credits.first === 2400 && q.credits.now === 4800, { b: q.bought, first: q.credits.first, now: q.credits.now });
  // 买永久品不影响日常次数
  const st2 = rich(fresh(), 600, false, false);
  buyNow(st2, "federation", "fe_ore", "credits");
  const before = JSON.stringify(st2.factionSupply);
  const bp = FS.items().find(x => x.kind === "equip" && x.relMin <= 600 && !x.reqMat && !st2.ownedBlueprints.includes(x.key));
  const rb = FS.buy(st2, "equip", bp.id);
  ok("购买永久蓝图不改变日常次数/日号", rb.ok === true && JSON.stringify(st2.factionSupply) === before, { rb: rb.err, before, after: JSON.stringify(st2.factionSupply) });
}

// ============================================================
// C10. 时间：北京时间零点边界 / 页面保持 / 重开 / 离线 / 回拨
// ============================================================
section("C10 时间与重置");
{
  const lastMs = Date.UTC(2026, 11, 15, 15, 59, 59, 999); // 北京 2026-12-15 23:59:59.999
  const dBefore = FS.dayOf(lastMs), dAfter = FS.dayOf(lastMs + 1);
  ok("北京时间 23:59:59.999 边界：1ms 后即新日", dAfter === dBefore + 1 && FS.msUntilReset(lastMs) === 1 && FS.msUntilReset(lastMs + 1) === 86400000, { dBefore, dAfter, until: FS.msUntilReset(lastMs) });
  ok("日号公式 floor((UTC+8h)/24h) 与系统时区无关", [Date.UTC(2026, 11, 15, 15, 59, 59, 999), Date.UTC(2026, 11, 15, 16, 0, 0), Date.UTC(2026, 11, 15, 0, 0, 0)].every(ms => FS.dayOf(ms) === Math.floor((ms + 28800000) / 86400000)));
  // 保持页面打开跨日
  setClock(lastMs);
  const st = rich(fresh(), 0, false, false);
  const r = buyNow(st, "federation", "fe_ore", "credits");
  ok("23:59:59.999 买入成功计当日 1 次", r.ok === true && st.factionSupply.counts.fe_ore === 1);
  setClock(lastMs + 1);
  const q = quote(st, "federation", "fe_ore");
  ok("保持页面打开跨日：报价即显示新日清零", q.bought === 0 && q.day === dBefore + 1 && st.factionSupply.day === dAfter && Object.keys(st.factionSupply.counts).length === 0, { bought: q.bought, day: q.day, fs: st.factionSupply });
  // 旧日确认跨日失效
  setClock(lastMs);
  const s2 = rich(fresh(), 0, false, false); s2.res.credits = 100000;
  const oldQ = quote(s2, "federation", "fe_ore");
  setClock(lastMs + 1);
  const oldBuy = FS.buySupply(s2, "federation", "fe_ore", "credits", refOf(oldQ, "credits"));
  ok("跨日后旧报价确认失效（stale）且不扣款", oldBuy.ok === false && oldBuy.stale === true && s2.res.credits === 100000 && !s2.factionSupply.counts.fe_ore);
  // 保存后重开 / 切后台：新日自动清空
  setClock(lastMs);
  const s3 = rich(fresh(), 0, false, false);
  buyNow(s3, "federation", "fe_ore", "credits");
  Persistence.save(s3);
  setClock(lastMs + 1);
  const loaded = Persistence.load();
  ok("重开/切后台跨日：读档即清零", loaded && loaded.factionSupply && loaded.factionSupply.day === dAfter && Object.keys(loaded.factionSupply.counts).length === 0, loaded && loaded.factionSupply);
  // 离线三天：只重置一次，不补额度；未购不结转
  setClock(lastMs);
  const s4 = rich(fresh(), 0, false, false);
  buyNow(s4, "federation", "fe_ore", "credits"); buyNow(s4, "federation", "fe_ore", "credits");
  setClock(lastMs + 3 * 86400000 + 3600000);
  Core.normalize(s4);
  ok("离线跨三天：清零一次且 day 为新日", s4.factionSupply.counts.fe_ore === undefined && Object.keys(s4.factionSupply.counts).length === 0 && s4.factionSupply.day === FS.dayOf(clock));
  const q4 = quote(s4, "federation", "fe_ore");
  ok("离线三天后第一次报价为第一份价且额度为满", q4.bought === 0 && q4.credits.now === 3000 && q4.remaining === 5);
  Core.normalize(s4);
  ok("同日重复规范化不重置且幂等", Object.keys(s4.factionSupply.counts).length === 0 && s4.factionSupply.day === FS.dayOf(clock));
  // 回拨：保留较大日号与已记录次数；回到原日号不会再次清零
  setClock(lastMs);
  const s5 = rich(fresh(), 0, false, false); s5.res.credits = 100000;
  const rb1 = buyNow(s5, "federation", "fe_ore", "credits");
  ok("回拨测试：原日买入 1 次", rb1.ok === true && s5.factionSupply.day === dBefore && s5.factionSupply.counts.fe_ore === 1);
  setClock(lastMs - 2 * 86400000);
  const qBack = quote(s5, "federation", "fe_ore");
  ok("回拨两天：保留较大日号与已购 1 次（不领新日额度，有效日号不倒退）", s5.factionSupply.day === dBefore && s5.factionSupply.counts.fe_ore === 1 && qBack.bought === 1 && qBack.day === dBefore && qBack.resetInMs === 0, { fs: s5.factionSupply, b: qBack.bought, day: qBack.day, reset: qBack.resetInMs });
  const rbBack = FS.buySupply(s5, "federation", "fe_ore", "credits", refOf(qBack, "credits"));
  ok("回拨期间仍可续买第 2 份，且日号不被改小", rbBack.ok === true && rbBack.bought === 2 && s5.factionSupply.day === dBefore && s5.factionSupply.counts.fe_ore === 2, { ok: rbBack.ok, err: rbBack.err, fs: s5.factionSupply });
  setClock(lastMs);
  const qReturn = quote(s5, "federation", "fe_ore");
  ok("时钟回到原日号：不触发再次清零，已购 2 次保留", qReturn.bought === 2 && s5.factionSupply.counts.fe_ore === 2 && s5.factionSupply.day === dBefore, { b: qReturn.bought, fs: s5.factionSupply });
  setClock(lastMs + 86400000 + 1);
  const qNext = quote(s5, "federation", "fe_ore");
  ok("真正进入下一日才清零", qNext.bought === 0 && Object.keys(s5.factionSupply.counts).length === 0);
}

// ============================================================
// C11. 存档兼容 / 清洗 / 导入导出 / 既有字段保持一致
// ============================================================
section("C11 存档兼容");
{
  setClock(Date.UTC(2026, 11, 15, 4, 0, 0));
  // 缺字段
  let st = fresh(); delete st.factionSupply;
  Core.normalize(st);
  ok("缺 factionSupply 字段：补空对象并可交易", st.factionSupply && st.factionSupply.version === 1 && st.factionSupply.day === FS.dayOf(clock) && typeof st.factionSupply.counts === "object");
  // 脏数据清洗
  st = fresh();
  st.factionSupply = { version: 99, day: FS.dayOf(clock), counts: JSON.parse('{"__proto__":5,"fe_ore":-2,"ni_ore":2.9,"no_ore":99,"bad_key":3,"constructor":2}') };
  const fs1 = FS.ensureSupply(st, clock);
  const countEq = (c, a, b) => Object.keys(c).length === 2 && c.no_ore === a && c.ni_ore === b && !Object.prototype.hasOwnProperty.call(c, "__proto__") && !Object.prototype.hasOwnProperty.call(c, "constructor") && !Object.prototype.hasOwnProperty.call(c, "bad_key");
  ok("清洗负次数/小数/超限/无效键/原型键（幂等）", countEq(fs1.counts, 3, 2) && fs1.version === 1 && ({}).constructor === Object && ({}.polluted === undefined), fs1.counts);
  const again = FS.ensureSupply(st, clock);
  ok("清洗后再次规范化幂等", countEq(again.counts, 3, 2), again.counts);
  // 旧档其他字段保持一致
  st = fresh();
  st.base.hullId = "hull_mining_ark";
  st.ownedBlueprints = ["equipment:raider_mining_laser", "gale"];
  setRep(st, "federation", 3800); setRep(st, "angel", 600);
  setPermits(st, true, true);
  const profiles = JSON.stringify((st.members || []).map(m => [m.id, m.profile, m.skills]));
  delete st.factionSupply;
  Core.normalize(st);
  ok("旧档迁移保留母舰/已购蓝图/声望/角色/许可", st.base.hullId === "hull_mining_ark" && st.ownedBlueprints.includes("gale") && st.ownedBlueprints.includes("equipment:raider_mining_laser")
    && st.factions.find(f => f.id === "federation").rep === 3800 && st.frontierPermit.unlocked === true && st.deepSpacePermit.unlocked === true
    && JSON.stringify((st.members || []).map(m => [m.id, m.profile, m.skills])) === profiles && st.factionSupply && st.factionSupply.version === 1);
  // JSON 导入导出 / 保存重读两次
  st = rich(fresh(), 600, false, false);
  buyNow(st, "federation", "fe_ore", "credits");
  const snap = JSON.stringify({ counts: st.factionSupply.counts, day: st.factionSupply.day });
  const clone = JSON.parse(JSON.stringify(st));
  Core.normalize(clone); Core.normalize(clone);
  ok("JSON 往返 + 两次规范化：同日计数与跨店共享不丢", JSON.stringify({ counts: clone.factionSupply.counts, day: clone.factionSupply.day }) === snap);
  Persistence.save(st);
  const l1 = Persistence.load(), l2 = Persistence.load();
  ok("保存后连续读两次：计数/日号一致", l1 && l2 && l1.factionSupply.counts.fe_ore === 1 && l2.factionSupply.counts.fe_ore === 1 && l1.factionSupply.day === st.factionSupply.day && l2.factionSupply.day === st.factionSupply.day);
  // 跨店共享在读档后保留
  const lq = quote(l2, "mining_guild", "fe_ore");
  ok("读档后跨店共享次数保留（公会看到 bought=1，友善 5% 后 2850×2=5700）", lq.bought === 1 && lq.credits.now === 5700, { b: lq.bought, now: lq.credits.now });
  // 导出码/文件文本往返（走 Persistence 现成通道）
  if (Persistence.exportFileText && Persistence.importFromText) {
    Persistence.state = st;
    const txt = Persistence.exportFileText();
    const imp = Persistence.importFromText(txt);
    ok("导出文件文本再导入：日常次数保留", imp && imp.factionSupply && imp.factionSupply.counts.fe_ore === 1 && imp.factionSupply.day === st.factionSupply.day);
  }
}

// ============================================================
// D12. 真实入库与消费：燃料/弹药/探针/增强剂
// ============================================================
section("D12 真实入库与消费");
{
  // 燃料 0 → 100；两处一致；速度从 0.3 恢复 1
  let st = rich(fresh(), 0, false, false); st.base.fuel = 0; st.res.fuel = 0;
  const preSpeed = Engine.Base.maintenance(st).speed;
  const r = buyNow(st, "federation", "fuel", "credits");
  ok("燃料 0 买入 100：base/res 两处一致，缺油速度恢复", r.ok && st.base.fuel === 100 && st.res.fuel === 100 && preSpeed === 0.3 && Engine.Base.maintenance(st).speed === 1 && quote(st, "federation", "fuel").stock === 100, { f: st.base.fuel, rf: st.res.fuel, preSpeed, sp: Engine.Base.maintenance(st).speed });
  // 三类弹药各买 200：保留 T2 原栈，T1/总量各 +200，开火 + 读档无重复
  for (const [key, type] of [["ammo_laser", "laser"], ["ammo_missile", "missile"], ["ammo_cannon", "cannon"]]) {
    const s = rich(fresh(), 0, false, false);
    s.ammo = []; s.ammoSeq = 0; s.ammoBootstrapped = true; s.res[key] = 0;
    const t2 = AS.add(s, { type, tier: "T2", qty: 100 });
    const t2Before = t2.qty;
    const q = quote(s, "bounty_league", key);
    const b = FS.buySupply(s, "bounty_league", key, "credits", refOf(q, "credits"));
    const t1qty = s.ammo.filter(x => x.type === type && x.tier === "T1").reduce((n, x) => n + x.qty, 0);
    const t2qty = s.ammo.filter(x => x.type === type && x.tier === "T2").reduce((n, x) => n + x.qty, 0);
    const total = AS.getAmmoCount(s, type);
    ok(key + " 买入 200：T2 原栈不变，T1 与总量各 +200，res 镜像 +200", b.ok && t2qty === 100 && t1qty === 200 && total === 300 && s.res[key] === 200, { b: b.err, t2qty, t1qty, total, res: s.res[key] });
    // 实际开火结算写回（Settle 导出路径：同步扣 res 总量 + T1 栈）
    Engine.Settle.writeAmmoUsage(s, { [key]: 30 }, {});
    const afterFire = AS.getAmmoCount(s, type);
    Persistence.save(s); const loaded = Persistence.load();
    const reloadTotal = AS.getAmmoCount(loaded, type);
    const reloadT1 = loaded.ammo.filter(x => x.type === type && x.tier === "T1").reduce((n, x) => n + x.qty, 0);
    const reloadRes = loaded.res[key];
    ok(key + " 开火 30 后读档：res 与栈均 170/总量270，无重复入账", afterFire === 270 && reloadTotal === 270 && reloadT1 === 170 && reloadRes === 170 && s.res[key] === 170, { afterFire, reloadTotal, reloadT1, reloadRes, res: s.res[key] });
  }
  // 探针：买入 +10，真实考古 chargeProbe 消耗 1
  st = rich(fresh(), 0, false, false);
  st.archaeology = st.archaeology || {}; st.archaeology.probes = {};
  const rp = buyNow(st, "abyssal_inst", "core_probe_i", "credits");
  const probesBefore = st.archaeology.probes.core_probe_i;
  st.archaeology.selectedProbe = "core_probe_i";
  const ch = Engine.Archaeology.chargeProbe(st);
  ok("探针买入 10 并真实考古消耗 1（计数与背包一致）", rp.ok && probesBefore === 10 && ch.ok === true && ch.consumed === true && st.archaeology.probes.core_probe_i === 9 && quote(st, "abyssal_inst", "core_probe_i").stock === 9, { p: st.archaeology.probes, ch: ch && ch.consumed });
  // 普通增强剂：买入 5 与背包一致，实际装配 1 瓶
  st = rich(fresh(), 0, false, false); setRep(st, "blood", 600); st.res["booster:shield_recharge_n"] = 0;
  const rb = buyNow(st, "blood", "booster:shield_recharge_n", "credits");
  const eqCount = B.inventoryCount(st, "booster:shield_recharge_n");
  let eqSlot = null, eqTry = null;
  for (const sl of B.slots()) { const c = B.canEquip(st, sl, "booster:shield_recharge_n"); if (c.ok) { eqSlot = sl; eqTry = B.equip(st, sl, "booster:shield_recharge_n"); break; } }
  ok("普通增强剂买入 5、实际装配消耗 1 瓶且计数一致", rb.ok && eqCount === 5 && eqTry && eqTry.ok === true && B.inventoryCount(st, "booster:shield_recharge_n") === 4 && st.boosters.active[eqSlot].itemId === "booster:shield_recharge_n", { rb: rb.err, eqCount, eqTry, left: B.inventoryCount(st, "booster:shield_recharge_n") });
}

// ============================================================
// D13. 用于生产：原矿精炼、组件造舰、购物无副作用
// ============================================================
section("D13 生产消费与无副作用");
{
  // 精炼
  let st = rich(fresh(), 0, false, false);
  st.res.fe_ore = 0;
  buyNow(st, "federation", "fe_ore", "credits"); // +200
  const beforeOre = st.res.fe_ore;
  const re = Prod.enqueue(st, "smelt", "smelt_fe_alloy", 1);
  ok("买原矿后开一笔精炼，按配方精确扣 1 矿", re.ok === true && beforeOre === 200 && st.res.fe_ore === 199 && st.base.industry.smeltQueue.some(x => x.recipeId === "smelt_fe_alloy" && x.in.fe_ore === 1), { re, ore: st.res.fe_ore });
  // 组件造舰：启程级 = 1 集成舰体 + 1 动力核心 + 1 功能系统
  st = rich(fresh(), 600, false, false);
  st.res.integrated_hull = 0; st.res.power_core = 0; st.res.functional_system = 0;
  const r1 = buyNow(st, "salvage_union", "integrated_hull", "credits");
  const r2 = buyNow(st, "fed_navy", "power_core", "credits");
  const r3 = buyNow(st, "fed_navy", "functional_system", "credits");
  const rb = Prod.buildShip(st, "rookie_corvette");
  ok("商店买的组件可直接正常造舰，扣料各 -1", r1.ok && r2.ok && r3.ok && rb.ok === true && st.res.integrated_hull === 1 && st.res.power_core === 1 && st.res.functional_system === 1, { rb: rb.err, h: st.res.integrated_hull, p: st.res.power_core, f: st.res.functional_system });
  // 购物本身不推进任何其他状态：逐类买入后比对顶层差异
  // 保存不能推进结算时间；tech 只允许补齐空壳字段（levels/prog/active 不得变）
  const allowTop = new Set(["res", "factionSupply", "base", "ammo", "ammoSeq", "archaeology", "tech"]);
  let sideBad = [];
  for (const [store, key, cur] of [["federation", "fe_ore", "credits"], ["federation", "fuel", "credits"], ["bounty_league", "ammo_laser", "credits"], ["abyssal_inst", "core_probe_i", "credits"], ["blood", "booster:shield_recharge_n", "credits"]]) {
    const s = rich(fresh(), 600, false, false);
    const snap = JSON.parse(JSON.stringify(s));
    const q = quote(s, store, key);
    const b = FS.buySupply(s, store, key, cur, refOf(q, cur));
    const diff = topDiffKeys(snap, s);
    if (!b.ok) sideBad.push(key + ":buy");
    for (const k of diff) if (!allowTop.has(k)) sideBad.push(key + ":top:" + k);
    if (diff.includes("tech")) {
      const ta = snap.tech || {}, tc = s.tech || {};
      if (JSON.stringify(ta.levels) !== JSON.stringify(tc.levels) || JSON.stringify(ta.prog) !== JSON.stringify(tc.prog) || JSON.stringify(ta.active) !== JSON.stringify(tc.active)) sideBad.push(key + ":techProgress");
    }
    // base 只允许 fuel 变；archaeology 只允许 probes 变
    if (diff.includes("base")) {
      const a = JSON.parse(JSON.stringify(snap.base)), c = JSON.parse(JSON.stringify(s.base));
      delete a.fuel; delete c.fuel;
      if (JSON.stringify(a) !== JSON.stringify(c)) sideBad.push(key + ":baseOther");
    }
    if (diff.includes("archaeology")) {
      const a = JSON.parse(JSON.stringify(snap.archaeology || {})), c = JSON.parse(JSON.stringify(s.archaeology || {}));
      delete a.probes; delete c.probes;
      if (JSON.stringify(a) !== JSON.stringify(c)) sideBad.push(key + ":archOther");
    }
    // 入库量严格等于 qty（无翻倍/返利/赠品）
    const p = ByKey[key];
    const delta = stockOf(s, p) - stockOf(snap, p);
    if (delta !== Number(p.qty)) sideBad.push(key + ":delta=" + delta + "!=" + p.qty);
  }
  ok("购物无任何副作用：不推进成就/统计/任务/教程/志向/经验，入库严格等于配置数量", sideBad.length === 0, sideBad.slice(0, 8));
}

// ============================================================
section("保存与声望边界");
{
  const st = rich(fresh(), -200);
  const q = quote(st,"federation","fe_ore");
  ok("警戒到中立差 1 点，补给、蓝图与进度一致", !q.allowed && q.rep.gap === 1 &&
    FS.relationGate(st,"federation",0).gap===1 && Data.Reputation.progressOf(-200).remain===1 &&
    FS.supplyNextTier(st,"federation").threshold===-199);
  for(const rep of [-8000,-2000,-200,599,3799,12599,25199]){
    const p=Data.Reputation.progressOf(rep);
    ok("升档提示 "+rep,p.remain===1 && Data.Reputation.signOf(p.next)===p.sign+1);
  }
  setRep(st,"federation",-199);
  ok("升至 -199 立即开放",quote(st,"federation","fe_ore").allowed);
}
{
  const st=rich(fresh(),600), m=st.members[0];
  const slot=st.base.modules.installed.find(x=>st.base.modules.owned.some(y=>y.id===x.moduleId&&y.type==="habitat"));
  m.assignment={type:"station",slotType:"habitat",slotId:slot.slotId,nodeId:st.base.nodeId,trainSkill:"mining"};
  m.status="stationed";
  const start=st.lastSeen, before=m.skills.mining;
  const baseline=JSON.parse(JSON.stringify(st));
  Engine.Settle.settle(baseline,start+4000);
  const expected=baseline.members[0].skills.mining;
  const result=buyNow(st,"federation","fe_ore","credits");
  const loaded=Core.load();
  ok("成交与读档都保留未结算时间",result.ok && st.lastSeen===start && loaded?.lastSeen===start);
  const prev=sandbox.localStorage.setItem;
  let rejected;
  try {
    sandbox.localStorage.setItem=()=>{throw new Error("storage full")};
    rejected=buyNow(st,"federation","fe_ore","credits");
  } finally { sandbox.localStorage.setItem=prev; }
  ok("真实写入失败不跳过工时",rejected.rolledBack && st.lastSeen===start && st.factionSupply.counts.fe_ore===1);
  for(const x of [st,loaded]){
    Engine.Settle.settle(x,start+4000);
    Engine.Settle.settle(x,start+4000);
    ok("四秒演训完整且仅发一次",expected>before && x.members[0].skills.mining===expected);
  }
}
// 汇总
// ============================================================
console.log("\n结果：" + pass + " PASS / " + fail + " FAIL");
if (fail) { console.log("失败项：\n - " + fails.join("\n - ")); process.exit(1); }
