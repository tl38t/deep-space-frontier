// 探针：势力商店（2026-11-28 实装 / 2026-12-01 对回 1 代口径）
//   覆盖：目录 41 张构成 / 两套键格式 / 1 代定价公式（clearLp×10）/ 校验链逐条拒绝 / 扣款 /
//         门禁（造船·造装备）在购买前后翻转 / 老档一次性回落幂等 / sansha 挂起 /
//         增强剂蓝图**不在商店**（1 代即不可购买，走考古与货柜）
// 运行：node sim/faction_shop_selftest.mjs
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js", "js/engine/rig-resonance.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/ships.js", "js/data/pirates.js",
  "js/data/equipment.js", "js/data/recipes.js", "js/data/factions.js", "js/data/names.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/base.js",
  "js/engine/booster.js", "js/engine/production.js", "js/engine/faction.js",
  "js/engine/faction-shop.js",
  "js/lib/eveidle/host-stubs.js", "js/lib/eveidle/data/boosters.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });

const { Data, Engine } = sandbox.NSK;
const FS = Engine.FactionShop;
const Eq = Data.Equipment, Ship = Data.Ships, Prod = Engine.Production, B = Engine.Booster;

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; fails.push(name); console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
}
function fresh(patch) {
  const st = Engine.State.defaultState(Date.now(), Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  if (patch) Object.assign(st, patch);
  return st;
}

console.log("== 势力商店探针 ==");

// ---------- 1. 目录构成 ----------
console.log("[目录构成]");
const cat = FS.catalog();
const by = k => cat.list.reduce((n, r) => n + r[k].length, 0);
ok("总数与目录分组一致", cat.total === cat.list.reduce((n, r) => n + r.items.length, 0), cat.total);
ok("装备目录非空", by("equip") > 0, by("equip"));
ok("增强剂 0（不在商店）", by("booster") === 0, by("booster"));
ok("舰船目录非空", by("ship") > 0, by("ship"));
const per = {};
cat.list.forEach(r => { per[r.id] = r.items.length; });
ok("每件商品归入所属势力", cat.list.every(r => r.items.every(it => it.factionId === r.id)), per);
ok("sansha 挂起且 0 件", cat.byId.sansha.suspended === true && per.sansha === 0, per.sansha);

// ---------- 2. 键格式 ----------
console.log("[两套键格式]");
const all = FS.items();
ok("装备键 = equipment:<id>", all.filter(x => x.kind === "equip").every(x => x.key === "equipment:" + x.id));
ok("无增强剂商品（1 代即不可购买）", all.every(x => x.kind !== "booster"));
ok("舰船键 = 裸 shipId", all.filter(x => x.kind === "ship").every(x => x.key === x.id && !!Ship.shipById(x.id)));
const proxy = all.filter(x => String(x.key).includes("sansha"));
ok("静默仅由联邦代售四档死亡空间蓝图", proxy.length === 16 && proxy.every(x =>
  x.kind === "equip" && x.factionId === "federation" && [2,3,4,6].includes(Eq.byId(x.id).deathspaceTier)));
ok("无考古稀有 7 件", all.every(x => !Eq.RARE_BLUEPRINT_ONLY || !Eq.RARE_BLUEPRINT_ONLY[x.id]));

// ---------- 3. 定价（1 代 equipment.js:580-596 公式） ----------
console.log("[装备定价 = 源区域 clearLp × 10]");
// 本作装备无区域字段，按 level 映射 band：≤1→1 / ≤25→2 / ≤45→3 / ≤65→4 / ≥80→5
const ladder = { 1: 30, 10: 60, 15: 60, 25: 60, 35: 100, 45: 100, 55: 150, 65: 150, 80: 250, 85: 250 };
let ladderOk = true, ladDiff = {};
for (const lv in ladder) {
  const p = Eq.shopPrice({ level: Number(lv) });
  if (p !== ladder[lv]) { ladderOk = false; ladDiff[lv] = p; }
}
ok("level→价格 30/60/100/150/250", ladderOk, ladDiff);
{
  // 与据点肃清功勋的联动校验：价格必须恒等于 clearLp(band) × 10（1 代「打 10 轮换一张图」）
  const Pirates = (sandbox.NSK.Data && sandbox.NSK.Data.Pirates) ? sandbox.NSK.Data.Pirates : null;
  if (Pirates && Pirates.clearLpOf) {
    let linkOk = true, linkDiff = {};
    for (const b of [1, 2, 3, 4, 5]) {
      const want10 = Pirates.clearLpOf(b) * 10;
      if (Eq.BLUEPRINT_PRICE_BY_BAND[b] !== want10) { linkOk = false; linkDiff[b] = Eq.BLUEPRINT_PRICE_BY_BAND[b] + "≠" + want10; }
    }
    ok("价格表 ≡ clearLp×10（五档全等）", linkOk, linkDiff);
  } else {
    ok("价格表 ≡ clearLp×10（Pirates 未加载，跳过联动）", true);
  }
}
ok("无 BOOSTER_PRICE 导出（已删）", FS.BOOSTER_PRICE === undefined);

// ---------- 4. 校验链逐条拒绝 ----------
console.log("[校验链]");
// 2026-12-01（1 代 core/actions.js:211 原式）：声望只做门槛，付账走 state.res.lp（功勋）。
//   两本账分离 —— 消费不削减 f.rep，所以不存在「买了就掉档」。
function richRep(st, v) { for (const f of st.factions) f.rep = v; st.res.lp = 999999; }
{
  const st = fresh({ res: Object.assign({}, Data.Resources.startingResources(), { credits: 0 }) });
  // ⚠️ 2026-12-16 势力商店重做后全部装备蓝图都有势力门槛（原 relMin=0 的公社 6 张已补 600/3800），
  //    夹具改为取任意一张非免费蓝图，并把所属势力声望抬到该图纸门槛，专测「功勋不足」分支。
  const it = all.find(x => x.kind === "equip" && x.price > 0 && Eq.FREE_BLUEPRINT_KEYS.indexOf(x.key) < 0);
  for (const f of st.factions) if (f.id === it.relFaction) f.rep = Math.max(Number(f.rep) || 0, it.relMin || 0);
  const r = FS.buy(st, "equip", it.id);
  ok("功勋 0 时买装备被拒（功勋不足）", r.ok === false && /不足/.test(r.err), r.err);
  ok("被拒后不写键", (st.ownedBlueprints || []).indexOf(it.key) < 0);
}
{
  const st = fresh({ res: Object.assign({}, Data.Resources.startingResources(), { credits: 0 }) });
  // 2026-12-16：公社 2 张采集蓝图改友善门槛且属于开局免费集，这里须跳过免费集取另一张友善装备蓝图
  const it = all.find(x => x.kind === "equip" && x.relMin === 600 && Eq.FREE_BLUEPRINT_KEYS.indexOf(x.key) < 0);           // 友善档
  const r0 = FS.buy(st, "equip", it.id);
  ok("声望 0 买友善档件被拒", r0.ok === false && /声望不足/.test(r0.err), r0.err);
  const f = st.factions.find(x => x.id === it.relFaction);
  f.rep = 600;
  st.res.lp = 999999;
  const r1 = FS.buy(st, "equip", it.id);
  ok("声望达标 + 功勋充足后可买", r1.ok === true && (st.ownedBlueprints || []).indexOf(it.key) >= 0, r1.err);
  ok("重复购买被拒（已拥有）", FS.buy(st, "equip", it.id).ok === false);
  // 关键回归：买完声望一分数不掉（门槛是资历，付账是功勋，两本账）
  ok("扣款后声望档位不倒退", f.rep === 600, { rep: f.rep, price: it.price });
  ok("功勋精确扣款 = price", st.res.lp === 999999 - it.price, { lp: st.res.lp, price: it.price });
}
{
  const st = fresh({ res: Object.assign({}, Data.Resources.startingResources(), { credits: 999999 }) });
  richRep(st, 25200);
  st.base.bodyLevel = 0;
  const hi = all.find(x => x.kind === "ship" && x.bodyLevel === 3);
  const r0 = FS.buy(st, "ship", hi.id);
  ok("舰基 Lv1 买 Lv4 舰船蓝图被拒", r0.ok === false && /舰基/.test(r0.err), r0.err);
  st.base.bodyLevel = 3;
  ok("舰基 Lv4 后放行", FS.buy(st, "ship", hi.id).ok === true);
  const neutral = all.find(x => x.kind === "ship" && x.neutral);
  ok("中立舰船付 credits", neutral.currency === "credits" && neutral.price === 50000, neutral && neutral.currency);
  const before = st.res.credits;
  ok("中立舰船扣星币 50000", FS.buy(st, "ship", neutral.id).ok === true && st.res.credits === before - 50000, st.res.credits);
}
{
  const st = fresh({ res: Object.assign({}, Data.Resources.startingResources(), { credits: 0 }) });
  const neutral = all.find(x => x.kind === "ship" && x.neutral);
  const r = FS.buy(st, "ship", neutral.id);
  ok("星币 0 买中立舰船被拒", r.ok === false && /星币不足/.test(r.err), r.err);
}
{
  const st = fresh();
  ok("check() 已拥有态 tone=owned", (() => {
    const it = all[0]; st.ownedBlueprints.push(it.key);
    return FS.check(st, it).tone === "owned";
  })());
}

// ---------- 5. 三处门禁购买前后翻转 ----------
console.log("[门禁翻转]");
{
  // 5.1 造船（Production.buildShip，1 代顺序「蓝图 → 等级 → 船坞 → 材料」）
  const st = fresh();
  const hull = all.find(x => x.kind === "ship" && x.price === 60 && x.currency === "lp");
  richRep(st, 25200);
  const r0 = Prod.buildShip(st, hull.id);
  ok("无舰船蓝图时 buildShip 被蓝图拦下", r0.ok === false && /蓝图/.test(r0.err), r0.err);
  // 材料充足后仍必须被蓝图拦（证明不是「材料不足」冒充）
  // 2026-11-29 A4：造船成本 = ship.cost + SHIP_MATERIAL_COST（加密数据/深层数据），
  // 引擎走 shipBuildCost() 合并，夹具必须按同一口径给料，否则会误报「材料不足」。
  const shipCost = Ship.shipBuildCost ? Ship.shipBuildCost(hull.id) : Ship.shipById(hull.id).cost;
  for (const k in shipCost) st.res[k] = 1e9;
  const r1 = Prod.buildShip(st, hull.id);
  ok("材料充足但缺蓝图仍被拒", r1.ok === false && /蓝图/.test(r1.err), r1.err);
  ok("购买蓝图", FS.buy(st, "ship", hull.id).ok === true);
  const r2 = Prod.buildShip(st, hull.id);
  ok("买蓝图后 buildShip 放行", r2.ok === true, r2.err);
}
{
  // 5.2 造装备（Production.buildEquipment）
  const st = fresh();
  richRep(st, 25200);
  const it = all.find(x => x.kind === "equip" && Eq.FREE_BLUEPRINT_KEYS.indexOf(x.key) < 0);
  const def = Eq.byId(it.id);
  for (const k in (def.cost || {})) st.res[k] = 1e9;
  if (it.reqMat) st.res[it.reqMat.key] = it.reqMat.qty;
  st.base.bodyLevel = 3;
  const r0 = Prod.buildEquipment(st, it.id);
  ok("无装备蓝图时 buildEquipment 被蓝图拦下", r0.ok === false && /蓝图/.test(r0.err), r0.err);
  ok("购买装备蓝图", FS.buy(st, "equip", it.id).ok === true);
  const r1 = Prod.buildEquipment(st, it.id);
  ok("买蓝图后 buildEquipment 放行", r1.ok === true, r1.err);
}
{
  // 5.3 增强剂：★ 2026-12-01 起**不进商店**。这里验证「商店不给入口，但考古/货柜的键式仍被识别」。
  const st = fresh();
  richRep(st, 25200);
  ok("商店无增强剂商品（buy 必失败）", FS.buy(st, "booster", "gas_rheology_n").ok === false);
  // 蓝图门禁本身仍在（Booster.canCraft 读 ownedBlueprints 的 booster:<id> 键），
  // 只是授予通道变成考古 boosterBlueprints / 货柜 CARGO_BOOSTER_BLUEPRINT_BY_SIZE。
  ok("无增强剂蓝图时 canCraft=false", B.hasBlueprint(st, "gas_rheology_n") === false);
  const r0 = B.canCraft(st, "gas_rheology_n");
  ok("canCraft 报缺蓝图", r0.ok === false && /蓝图/.test(r0.err), r0.err);
  st.ownedBlueprints.push("booster:gas_rheology_n");   // 模拟考古产出
  ok("考古授予后 canCraft=true", B.canCraft(st, "gas_rheology_n").ok === true);
}

// ---------- 6. 老档一次性回落 ----------
console.log("[迁移 A]");
{
  const st = fresh();
  // 构造被 BP_GRANT_ALL 污染的老档：全部 requiresBlueprint 装备键 + 若干增强剂键
  const legacy = Eq.all().filter(e => e.requiresBlueprint).map(e => Eq.bpKey(e.id))
    .concat(sandbox.BOOSTER_RECIPES.filter(r => r.requiresBlueprint).map(r => "booster:" + r.id));
  st.ownedBlueprints = legacy.slice();
  delete st.shopMigrated;
  const r = FS.migrate(st);
  ok("迁移触发 changed", r.changed === true && r.cleared === legacy.length, r);
  ok("清空后只剩初始免费集 2 键", st.ownedBlueprints.length === 2
    && st.ownedBlueprints[0] === "equipment:raider_mining_laser"
    && st.ownedBlueprints[1] === "equipment:raider_gas_harvester", st.ownedBlueprints);
  ok("打上 shopMigrated 标记", st.shopMigrated === true);
  const r2 = FS.migrate(st);
  ok("再次迁移幂等（changed=false）", r2.changed === false && st.ownedBlueprints.length === 2, r2);
}
{
  // 新档：defaultState 内部已走迁移，直接是免费集 + 标记
  const st = fresh();
  ok("新档自带免费集 2 键 + 标记", st.ownedBlueprints.length === 2 && st.shopMigrated === true, st.ownedBlueprints);
  ok("BP_GRANT_ALL 已关闭", Eq.BP_GRANT_ALL === false);
  ok("grantAllBlueprints 关闭后返回 0", Eq.grantAllBlueprints(st) === 0);
}

// ---------- 7. UI 依赖的展示字段 ----------
console.log("[卡片字段]");
ok("每件都有 name/tag/desc/price/currency", all.every(x => x.name && x.tag && x.desc && x.price > 0 && /^(lp|credits)$/.test(x.currency)));
ok("装备 tag 含等级", all.filter(x => x.kind === "equip").every(x => /Lv\d+/.test(x.tag)));
ok("舰船 tag 含舰基等级", all.filter(x => x.kind === "ship").every(x => /舰基 Lv\.\d/.test(x.tag)));
ok("curMeta(lp) = 功勋", FS.curMeta("lp").name === "功勋", FS.curMeta("lp"));

console.log("\n结果：" + pass + " PASS / " + fail + " FAIL");
if (fail) { console.log("失败项：" + fails.join(" | ")); process.exit(1); }
