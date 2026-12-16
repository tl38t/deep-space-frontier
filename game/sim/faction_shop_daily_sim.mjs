// 4A-2 · 每日实际套利模拟（只读，不改游戏逻辑/数值）
// 默认仅运行 20 个单日样例。完整多日模拟需显式设置 DS4A2_FULL=1。
import assert from "node:assert/strict";
// 直接复用 4A-1 的夹具、极限加成与购买/加工函数（从源码前缀注入，不复制整份脚本）。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(ROOT, "..", "DS-势力委托");
let NOW = Date.UTC(2026, 11, 16, 2, 0, 0);
const realDateNow = Date.now; Date.now = () => NOW; // 模拟日界：首单/刷新/报价共用同一时钟
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
  .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));
const storage = {};
const sandbox = {
  console: { log() {}, warn() {}, error() {} }, Date, Math, JSON, Object, Array, String, Number,
  isNaN, parseInt, parseFloat, isFinite, Set, Map, RegExp, Promise, Error, Symbol, setTimeout,
  clearTimeout, Uint8Array, ArrayBuffer, TextEncoder, TextDecoder, btoa, atob,
};
sandbox.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; }, key: i => Object.keys(storage)[i] ?? null, get length() { return Object.keys(storage).length; } };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
Object.assign(sandbox, { Data, Engine, Core, F: Data.Factions, EF: Engine.Faction, Settle: Engine.Settle, Prod: Engine.Production, Booster: Engine.Booster, Ships: Data.Ships, Equip: Data.Equipment });
const FS = Engine.FactionShop, F = Data.Factions, EF = Engine.Faction, Supply = Data.Supply;
FS.setSupplyClock(() => NOW);
sandbox.Math = Object.assign(Object.create(Math), { random: Core.makeRng(0x46524131) });
Object.assign(sandbox, { fs, path, ROOT, CLOCK: NOW });
const BYKEY = {}, GIVERS = F.FACTIONS.filter(f => f.questGiver !== false);
for (const p of Supply.products) BYKEY[p.key] = p;
const selftest = fs.readFileSync(path.join(ROOT, "sim/faction_quest_access_selftest.mjs"), "utf8");
const FUNC_SRC = selftest.slice(selftest.indexOf("const T0 = Date.UTC"), selftest.indexOf("const fixtureStates = {};"));
vm.runInContext(FUNC_SRC + "\nglobalThis.__T__={FIXTURES,makeFixture,bestSkillLv,hashStr};", ctx);
const T = sandbox.__T__;
Object.assign(sandbox, { T });
const clone = o => JSON.parse(JSON.stringify(o));
Object.assign(sandbox, { FS, EF, F, Core, Engine, clone, Recipes: Data.Recipes, Supply: Data.Supply, BYKEY, GIVERS });
// 复用 4A-1 的有效前缀：夹具 / 极限组合 / buildPlans / buyCost / executePurchase / PROCESS
const src41 = fs.readFileSync(path.join(ROOT, "sim/faction_shop_quest_arb_sample.mjs"), "utf8");
const HEAD = src41.slice(src41.indexOf("const MASTERY_SPEC ="), src41.indexOf("const SAMPLE_N = 10000;"))
  .replace("const M = Engine.Mastery, Tech = Engine.Tech, Ships = Data.Ships;", "const M = Engine.Mastery, Tech = Engine.Tech, ShipsX = Data.Ships;")
  .replace(/Ships\.hullBonus/g, "ShipsX.hullBonus");
vm.runInContext(HEAD + "\nglobalThis.__H__={PROFILES,buildPlans,buyCost,executePurchase,PROCESS,bonusAssertions};", ctx);
const H = sandbox.__H__;
const PROFILES = H.PROFILES, PROCESS = H.PROCESS;
// 4A-2a：补齐真实配方工时；4A-1 的 PROCESS 未带 dur
for (const r of PROCESS) {
  const [group, id] = String(r.tag).split(":");
  const def = (Data.Recipes[group] || []).find(x => x.id === id);
  r.dur = Number(def && def.dur) || 0;
}
const WORK_BUDGET_SEC = 8 * 3600; // 单日模拟加工预算（账面，未计并行舱段）
if (H.bonusAssertions.some(x => !x.ok)) throw new Error("4A-1 加成断言未通过，禁止继续");

const FIXTURES_BY_ID = Object.fromEntries(T.FIXTURES.map(c => [c.id, c]));
function freshProfile(prof, seed) {
  const st = prof.cfg === "X" ? clone(PROFILES[PROFILES.length - 1].st) : T.makeFixture(FIXTURES_BY_ID[prof.cfg] || prof);
  st.rngSeed = seed >>> 0;
  st.res.credits = 1e9; st.res.lp = 1e7;
  // 独立采购试算以零库存开局，燃料、弹药两套表示同时清零。
  for (const k of Object.keys(BYKEY)) st.res[k] = 0;
  st.ammo = [];
  Engine.Base.setFuel(st, 0);
  return st;
}

// ---- 1) 定向混合支付测试：两店五批，星币/LP 交替，第六次拒绝，跨日恢复 ----
const mixChecks = [];
{
  const st = freshProfile(PROFILES[0], 0x4D49584D);
  const stores = BYKEY.fe_ore.factionIds.slice(0, 2);
  const detail = [];
  let spentC = 0, spentL = 0;
  for (let i = 0; i < 6; i++) {
    const store = stores[i % stores.length], cur = i % 2 === 0 ? "credits" : "lp";
    const q = FS.quoteSupply(st, store, "fe_ore");
    if (!q.ok || q.soldOut) { detail.push({ i, store, refused: true }); continue; }
    const r = FS.buySupply(st, store, "fe_ore", cur, { day: q.day, bought: q.bought, price: q[cur].now, mult: q.mult, sig: q.sig });
    if (!r.ok) { detail.push({ i, store, refused: true, err: r.err }); continue; }
    if (cur === "credits") spentC += r.paid; else spentL += r.paid;
    detail.push({ i, store, cur, paid: r.paid, bought: r.bought, mult: q.mult });
  }
  const sixth = detail[5] && detail[5].refused === true;
  const stock = Number(st.res.fe_ore || 0);
  NOW += 86400000;
  const next = FS.quoteSupply(st, stores[0], "fe_ore");
  mixChecks.push({ profile: "S1", spentC, spentL, stock, sixthRefused: sixth, nextDayBuyable: !!(next.ok && next.allowed && !next.soldOut), strategicThird: detail[2] && detail[2].mult, detail });
  // 战略采购：极限档第三份倍率应为 3（S1 为 4）
  const xs = freshProfile(PROFILES[PROFILES.length - 1], 11);
  for (let i = 0; i < 2; i++) {
    const q = FS.quoteSupply(xs, "federation", "fe_ore");
    FS.buySupply(xs, "federation", "fe_ore", "credits", { day: q.day, bought: q.bought, price: q.credits.now, mult: q.mult, sig: q.sig });
  }
  mixChecks[0].strategicThirdX = FS.quoteSupply(xs, "federation", "fe_ore").mult;
}
if (mixChecks.some(x => !x.sixthRefused || !x.nextDayBuyable || x.stock !== 1000 || x.strategicThird !== 4 || x.strategicThirdX !== 3 || x.spentC !== 63000 || x.spentL !== 30))
  throw new Error("混合支付定向测试失败：" + JSON.stringify(mixChecks));

// ---- 2) 策略模拟 ----
const STRATEGIES = ["credits-direct", "credits-process", "mixed", "lp-only"];
const LOGINS = { "2次/日": [0, 43200000], "6次/日": [0, 14400000, 28800000, 43200000, 57600000, 72000000], "持续在线": Array.from({ length: 48 }, (_, i) => i * 1800000) };
const SEEDS = [11, 29, 47], DAYS = 30, DAY_MS = 86400000;

function pickStore(st, key) {
  for (const sid of (BYKEY[key] || {}).factionIds || []) {
    const q = FS.quoteSupply(st, sid, key);
    if (q.ok && q.allowed && !q.soldOut) return sid;
  }
  return null;
}
function balance(st, item) {
  return EF.questStockOf(st, {source:"res", item});
}
function snapshotInventory(st) {
  return Object.fromEntries([...new Set([...Object.keys(BYKEY), ...PROCESS.map(r=>r.out)])]
    .map(k=>[k,balance(st,k)]));
}
function routeFor(q, strategy) {
  if (strategy !== "credits-process" && BYKEY[q.item]) return { type: "direct", item: q.item };
  if (strategy !== "credits-direct") {
    const r = PROCESS.find(x => x.out === q.item);
    if (r) return { type: "process", recipe: r };
  }
  return null;
}
// 逐批在同一个报价副本上推进共享次数，正式购买时逐笔复核。
function fulfill(st, q, strategy, spent, boughtLog, workLeft, ledger, phase) {
  const rt = routeFor(q, strategy);
  if (!rt) return {done:false,reason:"无可用路线"};
  const recipe = rt.recipe;
  // 同一批成品余量只可承诺给一个待交订单，完成后再参与下一单。
  if(st.reservedItems?.has(q.item) || recipe?.in.some(([k])=>st.reservedItems?.has(k)))
    return {done:false,reason:"库存已预留"};
  const missing = Math.max(0, q.qty - EF.questStockOf(st,q));
  const batches = recipe ? Math.ceil(missing / recipe.qty) : 0;
  const work = recipe ? recipe.dur * batches : 0;
  if (batches && !(work > 0)) throw Error("无有效工时 "+recipe.tag);
  if (work > workLeft) return {done:false,reason:"工时不足"};
  const needs = recipe ? recipe.in.map(([k,n])=>[k,n*batches-balance(st,k)]) : [[q.item,missing]];
  const shadow = {...st,res:{...st.res},factionSupply:clone(st.factionSupply || {})};
  const purchases = [];
  let mix = st.__mixCounter || 0;
  for (const [key,need] of needs) {
    for(let i=0;i<Math.ceil(need/BYKEY[key].qty);i++){
      const sid = pickStore(shadow,key);
      const cur = strategy==="lp-only" || (strategy==="mixed" && mix++ % 2===1) ? "lp":"credits";
      const quote = sid && FS.quoteSupply(shadow,sid,key);
      if(!quote || !quote[cur].can) return {done:false,reason:"限购或余额不足"};
      const price = quote[cur].now;
      shadow.res[cur] -= price;
      shadow.factionSupply.counts[key] = quote.bought+1;
      purchases.push({key,sid,cur,price,quote});
    }
  }
  const expected = EF.previewReward(st,q.factionId,q);
  if(strategy!=="lp-only" && st.res.credits-shadow.res.credits >= expected.credits)
    return {done:false,reason:"预计亏损"};
  if(phase==="preview") return {done:true,net:expected.credits-(st.res.credits-shadow.res.credits)};
  for(const {key,sid,cur,price,quote} of purchases){
    const r=FS.buySupply(st,sid,key,cur,{...quote,price});
    if(!r.ok || r.paid!==price) throw Error("报价与扣款不一致 "+key+" "+r.err);
    spent[cur]+=r.paid;
    boughtLog.push(key);
    ledger[key]+=r.qty;
  }
  st.__mixCounter=mix;
  if(batches){
    for(const [k,n] of recipe.in){
      if(balance(st,k)<n*batches) throw Error("原料不足 "+k);
      st.res[k]-=n*batches;
      ledger[k]-=n*batches;
    }
    const made=recipe.qty*batches;
    if(phase==="schedule") return {done:true,work,made};
    if(q.item==="fuel") Engine.Base.grantFuel(st,made);
    else st.res[q.item]=(st.res[q.item]||0)+made;
    ledger[q.item]+=made;
  }
  if(phase==="schedule") return {done:true,work:0};
  const got=EF.deliverQuest(st,q.factionId,q.id);
  if(!got.ok) throw Error("采购后交付失败 "+q.item+" "+got.err);
  ledger[q.item]-=q.qty;
  return {done:true,work,route:rt.type,got,item:q.item};
}

function simulateDay(st, strategy, logins, ideal) {
  const startC = st.res.credits, startL = Number(st.res.lp) || 0;
  const repBefore = Object.fromEntries(st.factions.map(f => [f.id, Number(f.rep) || 0]));
  const invBefore = snapshotInventory(st), ledger = {...invBefore};
  const spent = { credits: 0, lp: 0 }, boughtLog = [], income = { credits: 0, lp: 0 };
  const stat = { rep: 0, orders: 0, work: 0, workLeft: WORK_BUDGET_SEC, rejected: 0, routes: {}, skips: {}, topItem: "" };

  const dayStart = Math.floor(NOW / DAY_MS) * DAY_MS;
  for (const offset of logins) {
    NOW = dayStart + offset;
    for (const f of st.factions) {
      if (f.questGiver === false) continue;
      if (!(f.quests || []).length && NOW - (Number(f.lastMissionAt) || 0) >= EF.missionCdMs(st)) EF.refreshFactions(st, NOW, [f]);
      if ((f.quests || []).some(q => q.mode !== "submit" || !routeFor(q, strategy)) && EF.questRefreshRemaining(st) > 0) EF.rerollFaction(st, f.id, NOW);
      for (const q of (f.quests || []).slice()) {
        if (q.mode !== "submit" || !routeFor(q, strategy)) {
          if (EF.questRefreshRemaining(st) === 0) EF.abandonQuest(st, f.id, q.id, NOW);
          continue;
        }
        const r = fulfill(st, q, strategy, spent, boughtLog, stat.workLeft, ledger);
        if (r.done) {
          stat.orders++; stat.work += r.work; stat.workLeft -= r.work;
          const repGain = Number(r.got && r.got.reward && r.got.reward.rep) || 0;
          stat.rep += repGain;
          income.credits += Number(r.got && r.got.reward && r.got.reward.credits) || 0;
          income.lp += Number(r.got && r.got.reward && r.got.reward.lp) || 0;
          stat.routes[r.route] = (stat.routes[r.route] || 0) + 1;
          stat.topItem = r.item || stat.topItem;
        } else { stat.rejected++; const why = r.reason || "失败"; stat.skips[why] = (stat.skips[why] || 0) + 1; }
      }
    }
  }
  NOW = dayStart + DAY_MS;
  const endC = st.res.credits, endL = Number(st.res.lp) || 0;
  const repDelta = st.factions.reduce((s, f) => s + ((Number(f.rep) || 0) - (repBefore[f.id] || 0)), 0);
  const invAfter = snapshotInventory(st);
  for (const [k,v] of Object.entries(ledger)) {
    if(v < 0 || invAfter[k] !== v) throw Error("库存对账失败 "+k+" "+invAfter[k]+" / "+v);
  }
  if(st.base.fuel!==st.res.fuel || endC<0 || endL<0 || startC+income.credits-spent.credits!==endC ||
     startL+income.lp-spent.lp!==endL || repDelta!==stat.rep) throw Error("单日余额、声望或燃料对账失败");
  return {
    netC: endC - startC, netL: endL - startL,
    incomeC: income.credits, incomeL: income.lp, spentC: spent.credits, spentL: spent.lp,
    startC, startL, endC, endL, rep: stat.rep, repDelta, orders: stat.orders, rejected: stat.rejected,
    work: stat.work, workLeft: stat.workLeft, routes: stat.routes, skips: stat.skips, topItem: stat.topItem,
    bought: boughtLog.length, invBefore, invAfter, ideal,
    conserveC: Math.abs(startC + income.credits - spent.credits - endC) < 1e-6,
    conserveL: Math.abs(startL + income.lp - spent.lp - endL) < 1e-6,
    conserveRep: Math.abs(stat.rep - repDelta) < 1e-6,
  };
}

// 固定订单隔离工时、成品结转及支付币种，实际订单仍由生成器提供。
for (const [stock, lp, seconds, reward, ok, expectedCost] of [
  [10, 0, 0, 5000, true, 0],
  [0, 0, 100, 5000, true, 3000],
  [0, 100, 99, 5000, false, 0],
  [0, 100, 100, 1, false, 0],
  [9, 0, 10, 5000, true, 3000],
]) {
  const st=freshProfile(PROFILES[0],11), f=st.factions.find(x=>x.id==="federation");
  st.res.fe_alloy=stock;
  st.res.lp=lp;
  const q={id:"test",mode:"submit",source:"res",kind:"mineral",item:"fe_alloy",
    qty:10,factionId:f.id,reward:{credits:reward,rep:1}};
  f.quests=[q];
  const spent={credits:0,lp:0}, ledger=snapshotInventory(st);
  const result=fulfill(st,q,"credits-process",spent,[],seconds,ledger);
  assert.equal(result.done,ok);
  assert.equal(spent.credits,expectedCost);
  assert.equal(spent.lp,0);
  assert.equal(result.work || 0,ok?(10-stock)*10:0);
  assert.deepEqual(snapshotInventory(st),ledger);
}
// 单日定向守恒测试：强制逐项等式，不再使用宽松 OR
{
  const st = freshProfile(PROFILES[0], 101);
  const r = simulateDay(st, "mixed", LOGINS["2次/日"], false);
  const noNegative = Object.values(st.res).every(v => typeof v !== "number" || v >= 0);
  if (!r.conserveC || !r.conserveL || !r.conserveRep || !noNegative)
    throw new Error("单日守恒失败：" + JSON.stringify({ conserveC: r.conserveC, conserveL: r.conserveL, conserveRep: r.conserveRep, noNegative }));
}

// 4A-2a：只跑 5 档 × 4 策略 × 1 天 × 1 种子（种子 11），不跑完整多日模拟
if (process.argv.includes("--lp-audit")) {
  sandbox.NSK.Persistence={save:()=>true};
  const {audit}=await import("./faction_quest_lp_audit.mjs");
  await audit({Engine,Data,EF,FS,Core,PROFILES,freshProfile,pickStore,BYKEY,clone,OUT,sandbox,setTime:t=>NOW=t});
  process.exit(0);
}
if (process.argv.includes("--cost-audit")) {
  const {audit}=await import("./faction_quest_cost_audit.mjs");
  audit({Engine,Data,EF,FS,Core,PROFILES,freshProfile,options,pickStore,BYKEY,clone,OUT,NOW});
  process.exit(0);
}
if (process.env.DS4A2_FULL !== "1" || process.env.DS4A2A === "1") {
  const single = [];
  for (const prof of (process.env.DS4A2A_PROFILE ? PROFILES.filter(x => x.cfg === process.env.DS4A2A_PROFILE) : PROFILES)) for (const strategy of STRATEGIES) {
    console.error("single", prof.cfg, strategy);
    const st = freshProfile(prof, 11);
    const r = simulateDay(st, strategy, LOGINS["持续在线"], false);
    single.push(Object.assign({ profile: prof.cfg, strategy }, r));
  }
  const head = ["profile", "strategy", "start_credits", "income_credits", "spent_credits", "net_credits", "start_lp", "income_lp", "spent_lp", "net_lp", "rep", "rep_delta", "work_seconds", "work_left", "orders", "rejected", "top_item", "inventory_before", "inventory_after", "skips", "conserve_credits", "conserve_lp", "conserve_rep"];
  const lines = [head.join(",")];
  for (const r of single) lines.push([r.profile, r.strategy, r.startC, r.incomeC, r.spentC, r.netC, r.startL, r.incomeL, r.spentL, r.netL, r.rep, r.repDelta, Math.round(r.work), Math.round(r.workLeft), r.orders, r.rejected, r.topItem, JSON.stringify(r.invBefore), JSON.stringify(r.invAfter), JSON.stringify(r.skips), r.conserveC, r.conserveL, r.conserveRep].map(x => String(x).replace(/[",\n]/g, " ")).join(","));
  fs.writeFileSync(path.join(OUT, "04A-2a-单日样例.csv"), "\uFEFF" + lines.join("\n") + "\n");
  const md = ["# 第四轮 4A-2a · 单日模拟基础修复（20 个定向样例）", "", "仅修复经济模拟脚本；未运行 6,000 行完整模拟；未改游戏逻辑、配置、数值或界面；未 commit/push。", "", "## 口径", "", "- 净变化 = 期末余额 − 期初余额；收入与支出分别记录，采购支出不再重复加回。声望取 got.reward.rep，并独立对照势力账面增量。", "- 加工工时取配方真实 dur，单日预算 28,800 秒；工时不足时不采购、不生成成品、不允许交付。", "- 采购前预估全批次逐次价格、限购与余额；预计亏损或无法完成整单则跳过。理论场景不再替换 q.item，只用真实合法提交单。", "", "## 混合支付", "", `S1 第三份倍率 ${mixChecks[0].strategicThird}；极限档（战略采购生效）第三份倍率 ${mixChecks[0].strategicThirdX}；第五批后第六次拒绝 ${mixChecks[0].sixthRefused ? "PASS" : "FAIL"}，跨日恢复 ${mixChecks[0].nextDayBuyable ? "PASS" : "FAIL"}。`, "" , "## Codex 样例复现与差异", "", "按配方基础工时扣除每日 28,800 秒预算，未模拟逐时排队、燃料维护或真实在线产能。按实际支付币种扣款，星币和 LP 不折算。可交付库存逐项核对期初、采购、加工、交付与期末。", "", "## 20 个单日样例（种子 11，持续在线）", "", "| 档 | 策略 | 星币收入 | 星币支出 | 星币净变化 | LP收入 | LP支出 | LP净变化 | 声望(结算/账面) | 工时 | 订单 | 跳过原因 | 守恒 |", "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|"];
  for (const r of single) md.push(`| ${r.profile} | ${r.strategy} | ${r.incomeC} | ${r.spentC} | ${r.netC} | ${r.incomeL} | ${r.spentL} | ${r.netL} | ${r.rep}/${r.repDelta} | ${Math.round(r.work)} | ${r.orders} | ${JSON.stringify(r.skips)} | ${r.conserveC && r.conserveL && r.conserveRep ? "PASS" : "FAIL"} |`);
  md.push("", "复跑：`cd game && DS4A2A=1 node sim/faction_shop_daily_sim.mjs`", "", "- 明细：`DS-势力委托/04A-2a-单日样例.csv`", "- 本轮只输出 20 个定向样例，等待 Codex 验收后再跑完整模拟。", "");
  fs.writeFileSync(path.join(OUT, "04A-2a-单日修复.md"), md.join("\n"));
  console.log("单日样例=20 守恒=" + single.every(r => r.conserveC && r.conserveL && r.conserveRep));
  for (const r of single) console.log(`${r.profile}/${r.strategy} 收入${r.incomeC} 支出${r.spentC} 净${r.netC} 声望${r.rep}/${r.repDelta} 工时${Math.round(r.work)} 订单${r.orders}`);
  process.exit(0);
}

// 多日模拟：不写浏览器存档，所有交易和委托仍走引擎。
sandbox.NSK.Persistence = {save:()=>true};
const START = Date.UTC(2026,11,15,16);
const fullRows = [];
const products = new Map();
const compact = obj => Object.fromEntries(Object.entries(obj).filter(([,n])=>n));
function settleOrder(st,q,ledger,stat,job) {
  if(job) {
    if(job.end>NOW) throw Error("提前交付");
    if(q.item==="fuel") Engine.Base.grantFuel(st,job.made);
    else st.res[q.item]=(st.res[q.item]||0)+job.made;
    ledger[q.item]+=job.made;
  }
  const r=EF.deliverQuest(st,q.factionId,q.id);
  if(!r.ok) throw Error("交付失败 "+q.item+" "+r.err);
  ledger[q.item]-=q.qty;
  stat.incomeC+=r.reward.credits;
  stat.incomeL+=r.reward.lp;
  stat.rep+=r.reward.rep;
  stat.orders++;
  const row=product(stat,q.item);
  row.orders++; row.income+=r.reward.credits; row.lp+=r.reward.lp;
}
function product(stat,item) {
  const key=[stat.profile,stat.strategy,stat.logins,item].join(",");
  if(!products.has(key)) products.set(key,{orders:0,income:0,lp:0,cost:0,lpCost:0});
  return products.get(key);
}
function options(st,f,strategy,day) {
  const meta=F.factionById(f.id);
  if(!meta || meta.questGiver===false || meta.killOnly) return [];
  const rng=Core.makeRng((st.rngSeed ^ T.hashStr(f.id+"|"+day))>>>0);
  const gate=EF.highestShipClass(st),res=EF.buildableResourceIds(st);
  const args=[meta,st.base.bodyLevel+1,T.bestSkillLv(st),gate,EF.buildableShipIds(st,res),
    EF.buildableEquipIds(st,res),EF.buildableBoosterIds(st),res,EF.killContextFor(st,gate)];
  const pool=[];
  for(let i=0;i<40;i++){
    const q=F.generateQuest(rng,...args);
    if(q?.mode==="submit" && routeFor(q,strategy)) pool.push(q);
  }
  return pool;
}
function runSeries(prof,strategy,label,offsets,seed,ideal=false){
  NOW=START;
  sandbox.Math.random=Core.makeRng(seed);
  const st=freshProfile(prof,seed), pending=new Map();
  st.reservedItems=new Set();
  let endOfQueue=START;
  for(let day=0;day<DAYS;day++){
    const start=START+day*DAY_MS;
    NOW=start;
    const stat={profile:prof.cfg,strategy,logins:label,seed,day,
      startC:st.res.credits,startL:st.res.lp,incomeC:0,incomeL:0,orders:0,rep:0,work:0,
      skipped:0,invBefore:compact(snapshotInventory(st))};
    const ledger=snapshotInventory(st),spent={credits:0,lp:0},log=[];
    const beforeRep=st.factions.reduce((n,f)=>n+f.rep,0);
    for(const offset of offsets){
      NOW=start+offset;
      for(const [id,job] of pending){
        if(job.end>NOW) continue;
        settleOrder(st,job.q,ledger,stat,job);
        st.reservedItems.delete(job.q.item);
        pending.delete(id);
      }
      if(!ideal) EF.refreshFactions(st,NOW);
      for(const f of st.factions){
        if(pending.has(f.id)||F.factionById(f.id)?.questGiver===false) continue;
        const budget=Math.min(WORK_BUDGET_SEC-stat.work,(start+DAY_MS-Math.max(NOW,endOfQueue))/1000);
        const plan=q=>fulfill(st,q,strategy,spent,log,budget,ledger,"preview");
        if(ideal){
          let best=null,score=-Infinity;
          for(const q of options(st,f,strategy,day)){
            const p=plan(q);
            if(p.done && p.net>score){best=q;score=p.net}
          }
          f.quests=best?[best]:[];
        }else if(EF.questRefreshRemaining(st)>0 && f.quests.length &&
          f.quests.every(q=>q.mode!=="submit"||!plan(q).done)) EF.rerollFaction(st,f.id,NOW);
        for(const q of f.quests.slice()){
          const c=spent.credits,l=spent.lp;
          const p=q.mode==="submit" && fulfill(st,q,strategy,spent,log,budget,ledger,"schedule");
          if(!p?.done){
            stat.skipped++;
            if(!ideal) EF.abandonQuest(st,f.id,q.id,NOW);
            continue;
          }
          const row=product(stat,q.item);
          row.cost+=spent.credits-c;row.lpCost+=spent.lp-l;
          if(p.work){
            endOfQueue=Math.max(NOW,endOfQueue)+p.work*1000;
            pending.set(f.id,{q,end:endOfQueue,made:p.made});
            st.reservedItems.add(q.item);
            stat.work+=p.work;
            break;
          }
          settleOrder(st,q,ledger,stat);
        }
      }
    }
    if(ideal){
      NOW=start+DAY_MS-1;
      for(const [id,job] of pending) if(job.end<=NOW){settleOrder(st,job.q,ledger,stat,job);st.reservedItems.delete(job.q.item);pending.delete(id)}
    }
    const ending=snapshotInventory(st);
    assert.deepEqual(ending,ledger);
    assert.ok(Object.values(ledger).every(v=>v>=0));
    assert.equal(st.res.fuel,st.base.fuel);
    assert.equal(st.res.credits,stat.startC+stat.incomeC-spent.credits);
    assert.equal(st.res.lp,stat.startL+stat.incomeL-spent.lp);
    assert.equal(st.factions.reduce((n,f)=>n+f.rep,0)-beforeRep,stat.rep);
    assert.ok(st.res.lp>=0&&st.res.credits>=0&&stat.work<=WORK_BUDGET_SEC);
    const purchases={};
    for(const k of log) purchases[k]=(purchases[k]||0)+1;
    for(const [k,n] of Object.entries(purchases)) assert.ok(n<=BYKEY[k].limit);
    Object.assign(stat,{spentC:spent.credits,spentL:spent.lp,netC:st.res.credits-stat.startC,
      netL:st.res.lp-stat.startL,invAfter:compact(ending),pending:[...pending.values()].map(j=>[j.q.item,j.made,j.end]),purchases});
    fullRows.push(stat);
  }
}
for(const prof of PROFILES){
  for(const strategy of STRATEGIES) {
    for(const [label,offsets] of Object.entries(LOGINS)) for(const seed of SEEDS)runSeries(prof,strategy,label,offsets,seed);
    runSeries(prof,strategy,"理想选单",[0],101,true);
  }
  console.log(prof.cfg,fullRows.length);
}
assert.equal(fullRows.length,6000);
function write(name,rows){
  const keys=Object.keys(rows[0]);
  const cell=v=>'"'+String(typeof v==="object"?JSON.stringify(v):v).replaceAll('"','""')+'"';
  fs.writeFileSync(path.join(OUT,name),"\uFEFF"+[keys.join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(","))].join("\n")+"\n");
}
write("04A-2b-每日明细.csv",fullRows);
write("04A-2b-品类.csv",[...products].map(([key,v])=>{
  const [profile,strategy,logins,item]=key.split(",");
  return {profile,strategy,logins,item,...v,netC:v.income-v.cost,netL:v.lp-v.lpCost};
}));
const summary=Object.values(Object.groupBy(fullRows,r=>[r.profile,r.strategy,r.logins].join("|"))).map(rs=>{
  const {profile,strategy,logins}=rs[0],n=rs.length;
  assert.equal(n,logins==="理想选单"?30:90);
  const avg=k=>+(rs.reduce((s,r)=>s+r[k],0)/n).toFixed(2);
  const a=rs.map(r=>r.netC).sort((a,b)=>a-b);
  return {profile,strategy,logins,n,avgC:avg("netC"),min:a[0],median:(a[n/2-1]+a[n/2])/2,max:a.at(-1),avgLP:avg("netL"),spentLP:avg("spentL"),rep:avg("rep"),orders:avg("orders"),work:avg("work"),zeroDays:rs.filter(r=>!r.orders).length};
});
write("04A-2b-汇总.csv",summary);
console.log("PASS",summary.length,"groups",fullRows.length,"days");

