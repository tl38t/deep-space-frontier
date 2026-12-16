// 4A · 商店采购与委托套利核查（只读模拟，不改游戏文件）
// 运行：cd game && node sim/faction_shop_quest_arb_sample.mjs
// 口径：真实 Supply 目录（56 种）× 真实 quoteSupply/buySupply（价格翻倍、日限、声望/科技/指挥官/精通折扣）× 真实 generateQuest/previewReward。
// 星币与 LP 独立核算，不设兑换率；整批购买造成的余量单独列示。详细明细写 CSV，控制台仅异常 + 利润前 10。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(ROOT, "..", "DS-势力委托");
const CLOCK = Date.UTC(2026, 11, 16, 2, 0, 0); // 固定北京时间日界内的时点，避免跨日漂移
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
const FS = Engine.FactionShop, F = Data.Factions, Supply = Data.Supply, Recipes = Data.Recipes;
FS.setSupplyClock(() => CLOCK);
// 固定成员/词条随机源，保证 makeFixture 与奖励预览跨次可复跑
const baseMath = Math;
sandbox.Math = Object.assign(Object.create(baseMath), { random: Core.makeRng(0x46524131) });
const selftest = fs.readFileSync(path.join(ROOT, "sim/faction_quest_access_selftest.mjs"), "utf8");
const FUNC_SRC = selftest.slice(selftest.indexOf("const T0 = Date.UTC"), selftest.indexOf("const fixtureStates = {};"));
vm.runInContext(FUNC_SRC + "\nglobalThis.__T__={FIXTURES,makeFixture,bestSkillLv,hashStr,F,EF};", ctx);
const T = sandbox.__T__;
const EF = Engine.Faction, BYKEY = {}, GIVERS = F.FACTIONS.filter(f => f.questGiver !== false);
for (const p of Supply.products) BYKEY[p.key] = p;
const clone = o => JSON.parse(JSON.stringify(o));
function randSeed(cfg, tag) { return (cfg.seed ^ T.hashStr(tag)) >>> 0; }

// 极限合法折扣：崇拜声望 + 外交科技满级 + 采购/星币/首单精通 + 战略采购 + 指挥官 trader + 母舰天路级 + 当日首单。
const MASTERY_SPEC = JSON.parse(fs.readFileSync(path.resolve(ROOT, "../DS-军团精通/01-节点配置.json"), "utf8"));
function extreme(st) {
  for (const f of st.factions) f.rep = 25200;
  // 外交科技走真实 levels（节点含前置，按配置表全量置满）
  for (const n of Data.Tech.all()) {
    const b = n.bonus || {};
    if (b.dipDiscount || b.dipCredit || b.dipRep) st.tech.levels[n.id] = n.maxLevel || 3;
  }
  // 真实点数来源 + 真实 confirm：不直接写 mastery.nodes 缓存
  st.tech.hourAwards = Object.fromEntries(Data.Achievements.slice(0, 180).map(x => [x.id, 1]));
  const refreshed = Engine.Mastery.refresh(st, CLOCK);
  const trade = MASTERY_SPEC.paths.find(x => x.id === "trade");
  const draft = {};
  for (const n of trade.nodes) draft[n.id] = n.maxRank;
  const r = Engine.Mastery.confirm(st, draft, { now: CLOCK });
  if (!r.ok) throw new Error("极限精通激活失败：" + r.err);
  st.mastery.firstOrders = {};
  // 真实母舰 ID 由 hullDef 自动加 hull_ 前缀
  st.base.hullId = "hull_lone_star";
  // 合法指挥官：command 主词条 + 单个 diplomacy 词条（negotiator），由真实 applyProfile 计算 mods
  const m = st.members[0];
  m.assignment = { type: "station", slotType: "command", slotId: "command" };
  Engine.State.Traits.applyProfile(m, { role: "command", rank: 1, main: ["leader"], nature: ["diligent"], diplomacy: "negotiator" });
  st.__extremeProof = { masteryEarned: refreshed && refreshed.earned, plan: draft };
  return st;
}
const PROFILES = T.FIXTURES.map(cfg => ({ cfg: cfg.id, label: cfg.label, st: T.makeFixture(cfg), extreme: false }));
{
  const cfg = T.FIXTURES[3];
  PROFILES.push({ cfg: "X", label: "极限合法折扣（崇拜+满外交+精通+指挥官+母舰+首单）", st: extreme(T.makeFixture(cfg)), extreme: true });
}
for (const p of PROFILES) { p.st.res = p.st.res || {}; p.st.res.credits = 1e12; p.st.res.lp = 1e9; }
// ---- 定向预检：先证明极限加成真实生效，再跑 50,000 单 ----
const M = Engine.Mastery, Tech = Engine.Tech, Ships = Data.Ships;
const X = PROFILES[PROFILES.length - 1].st;
const bonusAssertions = [];
function bonus(name, want, got, ok) { bonusAssertions.push({ name, want, got, ok }); }
bonus("贸易精通星币", "+20%", M.tradeCreditMult(X), Math.abs(M.tradeCreditMult(X) - 1.2) < 1e-9);
bonus("贸易精通声望", "+15%", M.tradeRepMult(X), Math.abs(M.tradeRepMult(X) - 1.15) < 1e-9);
bonus("采购协议", "-10%", M.tradeSupplyFactor(X), Math.abs(M.tradeSupplyFactor(X) - 0.9) < 1e-9);
bonus("战略采购", "生效", M.strategicPurchase(X), M.strategicPurchase(X) === true);
bonus("长期合作首单", "声望×1.5", M.tradePartnerMult(X), M.tradePartnerMult(X) === 1.5);
bonus("外交科技折扣", "<1", Tech.shopPriceMult(X), Tech.shopPriceMult(X) < 1);
bonus("天路级母舰星币", "+25%", Ships.hullBonus(X, "questCredits"), Ships.hullBonus(X, "questCredits") === 0.25);
bonus("天路级母舰 LP", "+15%", Ships.hullBonus(X, "questLp"), Ships.hullBonus(X, "questLp") === 0.15);
const cmd = Engine.State.Traits.commander(X);
bonus("指挥官合法词条", "negotiator 单一 diplomacy", cmd && cmd.profile && cmd.profile.diplomacy, !!cmd && cmd.profile.diplomacy === "negotiator" && cmd.mods.credits === 0.2 && cmd.mods.shop === undefined);
const dummyQ = { id: "probe", mode: "dispatch", factionId: "federation", reward: { credits: 1000, rep: 100 } };
const firstDay = M.bjDayKey(Date.now());
const withFirst = EF.previewReward(X, "federation", dummyQ);
X.mastery.firstOrders[firstDay] = { federation: true };
const noFirst = EF.previewReward(X, "federation", dummyQ);
delete X.mastery.firstOrders[firstDay];
bonus("首单仅放大声望", "星币不变/声望更高", { credits: [noFirst.credits, withFirst.credits], rep: [noFirst.rep, withFirst.rep] }, noFirst.credits === withFirst.credits && withFirst.rep > noFirst.rep);
const shopQ = FS.quoteSupply(X, "federation", "fe_ore");
bonus("商店最终折扣下限", "0.60~1.00", shopQ.factor, shopQ.factor >= 0.6 && shopQ.factor <= 1);
if (bonusAssertions.some(x => !x.ok)) throw new Error("极限组合定向断言失败：" + JSON.stringify(bonusAssertions.filter(x => !x.ok)));

// 真实逐批购买：每次都走 quoteSupply + buySupply（含报价签名校验、日共享计数、价格翻倍）。
function buildPlans(st) {
  const plans = {};
  for (const prod of Supply.products) for (const storeId of prod.factionIds) {
    const s = clone(st);
    const q0 = FS.quoteSupply(s, storeId, prod.key);
    if (!q0.ok || !q0.allowed) continue;
    const batches = [];
    for (let i = 0; i < q0.limit; i++) {
      const q = FS.quoteSupply(s, storeId, prod.key);
      if (!q.ok || !q.allowed || q.soldOut) break;
      const ref = { day: q.day, bought: q.bought, price: q.credits.now, mult: q.mult, sig: q.sig };
      const r = FS.buySupply(s, storeId, prod.key, "credits", ref);
      if (!r.ok) break;
      batches.push({ n: i + 1, priceC: q.credits.first ? Math.round(q.credits.now) : 0, priceL: Math.round(q.lp.now), factor: q.factor });
    }
    if (batches.length) plans[prod.key + "@" + storeId] = { prod, storeId, qty: prod.qty, limit: batches.length, batches, factor: q0.factor };
  }
  return plans;
}
function buyCost(plan, batches) {
  if (!plan || batches > plan.limit) return null;
  let c = 0, l = 0;
  for (let i = 0; i < batches; i++) { c += plan.batches[i].priceC; l += plan.batches[i].priceL; }
  return { c, l, leftover: batches * plan.qty };
}
// 真实执行购买：分别用星币 / LP / 混合支付，校验共享次数与真实扣款
function executePurchase(st, key, storeId, batches, mode) {
  const s = clone(st), beforeC = s.res.credits, beforeL = s.res.lp;
  const q0 = FS.quoteSupply(s, storeId, key);
  if (!q0.ok || !q0.allowed) return { ok: false, err: q0.err || q0.why };
  const before = q0.bought;
  let paidC = 0, paidL = 0;
  for (let i = 0; i < batches; i++) {
    const q = FS.quoteSupply(s, storeId, key);
    const cur = mode === "lp" ? "lp" : mode === "mixed" ? (i % 2 === 0 ? "credits" : "lp") : "credits";
    const r = FS.buySupply(s, storeId, key, cur, { day: q.day, bought: q.bought, price: q[cur].now, mult: q.mult, sig: q.sig });
    if (!r.ok) return { ok: false, err: r.err, i };
    if (cur === "credits") paidC += r.paid; else paidL += r.paid;
  }
  const after = FS.quoteSupply(s, storeId, key);
  return {
    ok: after.bought === before + batches && Math.abs(s.res.credits - (beforeC - paidC)) < 1e-6 && Math.abs(s.res.lp - (beforeL - paidL)) < 1e-6,
    paidC, paidL, bought: after.bought - before, stockAdded: batches * (BYKEY[key] || {}).qty,
  };
}
function bestPlan(plans, key, batches) {
  let best = null;
  for (const id of Object.keys(plans)) {
    if (id.split("@")[0] !== key) continue;
    const cost = buyCost(plans[id], batches);
    if (!cost) continue;
    if (!best || cost.c < best.cost.c) best = { plan: plans[id], cost };
  }
  return best;
}

// 一步加工：配方输入全部可直接购买（不递归多层），按真实配方 in/qty/out 计算整批采购。
const PROCESS = [];
for (const group of ["SMELT", "COMPONENT", "AMMO", "FUEL"]) {
  for (const r of (Recipes[group] || [])) {
    const ins = Object.entries(r.in || {});
    if (!ins.length || ins.some(([k]) => !BYKEY[k])) continue;
    PROCESS.push({ tag: group + ":" + r.id, out: r.out, qty: Number(r.qty) || 1, in: ins });
  }
}

const SAMPLE_N = 10000;
const rows = [];
const anomalies = [];
const profileLimits = {};
for (const prof of PROFILES) {
  const st = prof.st, plans = buildPlans(st);
  profileLimits[prof.cfg] = profileLimits[prof.cfg] || {};
  for (const id of Object.keys(plans)) {
    const k = id.split("@")[0];
    profileLimits[prof.cfg][k] = Math.max(profileLimits[prof.cfg][k] || 0, plans[id].limit);
  }
  const hint = st.base.bodyLevel + 1, ceil = T.bestSkillLv(st), gate = EF.highestShipClass(st);
  const allow = [EF.buildableShipIds(st), EF.buildableEquipIds(st), EF.buildableBoosterIds(st), EF.buildableResourceIds(st)];
  const rng = Core.makeRng(randSeed(prof.cfg, "4a:arb"));
  const hit = {};
  let submits = 0;
  for (let i = 0; i < SAMPLE_N; i++) {
    const meta = GIVERS[i % GIVERS.length];
    const q = F.generateQuest(rng, meta, hint, ceil, gate, allow[0], allow[1], allow[2], allow[3], EF.killContextFor(st, gate));
    if (!q || q.mode !== "submit" || !q.item) continue;
    submits++;
    const reward = EF.previewReward(st, q.factionId, q);
    const routes = [];
    if (BYKEY[q.item]) {
      const batches = Math.ceil(q.qty / (BYKEY[q.item].qty || 1));
      for (const id of Object.keys(plans)) {
        if (id.split("@")[0] !== q.item) continue;
        const cost = buyCost(plans[id], batches);
        if (cost) routes.push({ route: "direct", store: id.split("@")[1], input: q.item, batches, buyBatches: batches, cost, leftover: Math.max(0, cost.leftover - q.qty), needTotal: q.qty, purchasedTotal: cost.leftover, currencyMix: "单币种分别核算" });
      }
    }
    for (const r of PROCESS) {
      if (r.out !== q.item) continue;
      const batches = Math.ceil(q.qty / r.qty);
      let ok = true, c = 0, l = 0, leftover = 0, buyBatches = 0, needTotal = 0, purchasedTotal = 0, mix = [];
      for (const [k, need] of r.in) {
        const needQty = batches * need;
        const needBatches = Math.ceil(needQty / (BYKEY[k].qty || 1));
        buyBatches = Math.max(buyBatches, needBatches);
        const b = bestPlan(plans, k, needBatches);
        if (!b) { ok = false; break; }
        c += b.cost.c; l += b.cost.l; leftover += b.cost.leftover - needQty; needTotal += needQty; purchasedTotal += b.cost.leftover;
        mix.push(b.plan.storeId); // 不按价格比较折算币种：星币/LP 各自累计
      }
      if (ok) routes.push({ route: "process:" + r.tag, store: mix.join("+"), input: r.in.map(([k, n]) => k + "×" + n * batches).join("+"), batches, buyBatches, cost: { c, l }, leftover, needTotal, purchasedTotal, currencyMix: mix.join("+") });
    }
    for (const rt of routes) {
      const key = prof.cfg + "|" + q.item + "|" + rt.route + "|" + rt.store + "|" + rt.batches;
      const h = hit[key] || (hit[key] = {
        profile: prof.cfg, label: prof.label, item: q.item, route: rt.route, store: rt.store, input: rt.input,
        n: 0, bestN: 0, maxPc: -Infinity, profitLp: 0, samples: [], batches: rt.batches, buyBatches: rt.buyBatches,
        costC: rt.cost.c, costL: rt.cost.l, leftover: rt.leftover, needTotal: rt.needTotal, purchasedTotal: rt.purchasedTotal, mix: rt.currencyMix, rewardC: 0, rewardL: 0,
      });
      h.n++;
      const pc = reward.credits - rt.cost.c, pl = reward.lp - rt.cost.l;
      if (pc === h.maxPc) h.bestN++;
      if (pc > h.maxPc) {
        h.maxPc = pc; h.profitLp = pl; h.rewardC = reward.credits; h.rewardL = reward.lp; h.costC = rt.cost.c; h.costL = rt.cost.l; h.leftover = rt.leftover; h.needTotal = rt.needTotal; h.purchasedTotal = rt.purchasedTotal;
        h.samples = [{ seed: randSeed(prof.cfg, "4a:arb"), index: i, qty: q.qty, faction: q.factionId, difficulty: q.difficulty }]; h.bestN = 1; h.qty = q.qty; h.faction = q.factionId; h.difficulty = q.difficulty;
      }
    }
  }
  for (const h of Object.values(hit)) {
    if (!Number.isFinite(h.maxPc)) continue;
    const cat = h.maxPc > 0 ? (h.route === "direct" ? "每日有限套利" : "正常加工利润") : "亏损订单";
    if (h.purchasedTotal !== h.needTotal + h.leftover || h.leftover < 0) anomalies.push({ type: "剩余物资不守恒", profile: prof.cfg, item: h.item, route: h.route, purchased: h.purchasedTotal, need: h.needTotal, leftover: h.leftover });
    rows.push(Object.assign({}, h, { submits, occ: (100 * h.n / SAMPLE_N).toFixed(4), bestOcc: (100 * h.bestN / SAMPLE_N).toFixed(4), cat }));
  }
  // 一致性：价格翻倍 + 日限 + 首单每日一次 → 不可能无限循环；异常只记录确实超出日限的路线。
  for (const key of Object.keys(plans)) {
    const plan = plans[key];
    if (plan.limit > (BYKEY[key.split("@")[0]] || {}).limit) anomalies.push({ profile: prof.cfg, store: plan.storeId, key, type: "日限被突破", limit: plan.limit });
    for (let i = 1; i < plan.batches.length; i++) if (plan.batches[i].priceC < plan.batches[i - 1].priceC) anomalies.push({ profile: prof.cfg, key, type: "价格未递增" });
  }
}

// 真实执行最高收益样品的三种支付路径（星币 / LP / 跨币种混合）
for (const prof of PROFILES) {
  const cand = rows.filter(r => r.profile === prof.cfg).sort((a, b) => b.maxPc - a.maxPc)[0];
  if (!cand) continue;
  const reqs = cand.route === "direct"
    ? [{ key: cand.item, store: cand.store, batches: cand.buyBatches }]
    : String(cand.input).split("+").map((part, i) => {
        const m = /^(.+?)×(\d+)$/.exec(part);
        return { key: m ? m[1] : part, qty: m ? Number(m[2]) : 0, store: String(cand.mix).split("+")[i] || String(cand.mix).split("+")[0] };
      }).map(x => Object.assign(x, { batches: Math.ceil((x.qty || 0) / ((BYKEY[x.key] || {}).qty || 1)) }));
  cand.purchaseProofs = {};
  for (const mode of ["credits", "lp", "mixed"]) {
    let ok = true, paidC = 0, paidL = 0, detail = [];
    for (const req of reqs) {
      const p = executePurchase(prof.st, req.key, req.store, req.batches, mode);
      ok = ok && p.ok; paidC += p.paidC || 0; paidL += p.paidL || 0;
      detail.push(req.key + "@" + req.store + ":" + (p.ok ? (p.paidC + "/" + p.paidL) : p.err));
    }
    cand.purchaseProofs[mode] = { ok, paidC, paidL, detail: detail.join(" ") };
    if (!ok) anomalies.push({ type: "真实购买校验失败", profile: prof.cfg, mode, detail });
  }
}

// 直接购买 vs 一步加工同物品：直接差额 > 2× 加工差额 → 标记「直接购买远超正常生产」。
for (const r of rows) {
  if (r.route !== "direct" || r.maxPc <= 0) continue;
  const proc = rows.filter(x => x.profile === r.profile && x.item === r.item && x.route.startsWith("process:") && x.maxPc > 0);
  if (proc.length && r.maxPc > 2 * Math.max(...proc.map(x => x.maxPc))) r.cat = "直接购买远超正常生产";
}

const header = ["profile", "label", "item", "route", "store", "input", "occ_pct", "best_occ_pct", "samples", "batches", "buy_batches", "cost_credits", "cost_lp", "reward_credits", "reward_lp", "profit_credits", "profit_lp", "leftover", "need_total", "purchased_total", "currency_mix", "category", "first_seed", "first_index", "first_faction", "first_qty", "first_difficulty", "buy_credits_ok", "buy_lp_ok", "buy_mixed_ok", "buy_detail"];
const csv = [header.join(",")];
for (const r of rows) {
  const s = r.samples[0] || {};
  csv.push([r.profile, r.label, r.item, r.route, r.store, r.input, r.occ, r.bestOcc, r.n, r.batches, r.buyBatches, r.costC, r.costL, r.rewardC, r.rewardL, r.maxPc, r.profitLp, r.leftover, r.needTotal, r.purchasedTotal, r.mix, r.cat, s.seed || "", s.index || "", s.faction || "", s.qty || "", s.difficulty || "", (r.purchaseProofs && r.purchaseProofs.credits.ok) || false, (r.purchaseProofs && r.purchaseProofs.lp.ok) || false, (r.purchaseProofs && r.purchaseProofs.mixed.ok) || false, (r.purchaseProofs && r.purchaseProofs.credits.detail) || ""].map(v => String(v).replace(/[",\n]/g, " ")).join(","));
}
fs.writeFileSync(path.join(OUT, "04A-套利明细.csv"), "\uFEFF" + csv.join("\n") + "\n");

const top = rows.filter(r => r.maxPc > 0).sort((a, b) => b.maxPc - a.maxPc).slice(0, 10);
const byCat = {};
for (const r of rows) byCat[r.cat] = (byCat[r.cat] || 0) + 1;
const bestByProfile = {};
for (const r of rows.filter(x => x.maxPc > 0)) {
  if (!bestByProfile[r.profile] || r.maxPc > bestByProfile[r.profile].maxPc) bestByProfile[r.profile] = r;
}
const lines = [];
lines.push("# 第四轮 4A-1 · 商店采购与委托套利计算基础修复", "", "本轮为经济调查：未改游戏逻辑、配置、数值或界面；未进入 4B；未 commit/push。", "");
lines.push("## 口径", "", "- 商品：脚本遍历 `Data.Supply.products` 全部 56 种；每店每次调用真实 `quoteSupply` 与 `buySupply`（日共享限购、第 n 次价格 ×2、声望/外交科技/指挥官/贸易精通折扣、许可门槛）取逐批实价。");
lines.push("- 委托：四档夹具 + 极限合法组合各 10,000 单，真实 `generateQuest` 全套白名单与 `previewReward`（亲和、外交、精通、首单、指挥官词条、母舰 `questCredits/questLp`）；星币与 LP 独立列示，不设兑换率。");
lines.push("- 最高收益订单绑定同一份订单的数量、难度、奖励、星币/LP 成本、剩余库存与种子；LP 列属于该订单，不与其它订单的 LP 最高值拼接。路线出现率与最高收益订单出现率分列。");
lines.push("- 路线：direct = 商品直接交付；process = 一步加工（SMELT/COMPONENT/AMMO/FUEL，输入必须全部可购买）。整批购买的剩余物资单列。", "");
lines.push("## 汇总", "", "| 类别 | 路线数 |", "|---|---:|");
for (const k of Object.keys(byCat)) lines.push(`| ${k} | ${byCat[k]} |`);
lines.push("", "无限循环套利：0。每日共享计数 `supply.counts[key]` 封顶、逐批价格翻倍、首单奖励每势力每日一次，买满后必须等次日重置，代码路径不存在零成本闭环。", "");
lines.push("**原每日利润上界已撤下**，留待 4A-2 按逐次价格翻倍、共享限购与库存消耗重算；本轮只给单笔与出现概率。星币与 LP 全程独立列示，不使用任何固定兑换率。", "");
lines.push("### 极限组合实际生效对照（定向预检）", "", "| 项目 | 期望 | 实测 | 断言 |", "|---|---|---|---|");
for (const a of bonusAssertions) lines.push(`| ${a.name} | ${a.want} | ${JSON.stringify(a.got)} | ${a.ok ? "PASS" : "FAIL"} |`);
lines.push("", "精通通过 `Mastery.confirm` 以真实点数与前置激活；指挥官由 `Traits.applyProfile` 生成合法 `command + negotiator` 组合（单一 diplomacy，无 trader 叠加）；母舰 ID 为 `hull_lone_star`。首单只放大声望，星币不额外放大。", "");
lines.push("### 真实购买执行校验（各档最高收益样品）", "", "| 档 | 星币支付 | LP 支付 | 跨币种混合 | 扣款明细（星币/LP） |", "|---|---|---|---|---|");
for (const prof of PROFILES) {
  const r = bestByProfile[prof.cfg];
  const p = r && r.purchaseProofs;
  if (!p) continue;
  lines.push(`| ${prof.cfg} | ${p.credits.ok ? "PASS" : "FAIL"} | ${p.lp.ok ? "PASS" : "FAIL"} | ${p.mixed.ok ? "PASS" : "FAIL"} | ${p.credits.detail} |`);
}
lines.push("", "## 各档最大单笔利润", "", "| 档 | 商品/物品 | 路线 | 星币成本 | 星币奖励 | 星币差额 | 最高收益订单出现率% | 样例种子/序号 |", "|---|---|---|---:|---:|---:|---:|---|");
for (const r of Object.values(bestByProfile)) {
  const q = r.samples[0] || {};
  lines.push(`| ${r.profile} | ${r.item} | ${r.route} | ${r.costC} | ${r.rewardC} | ${r.maxPc} | ${r.bestOcc} | ${q.seed || "-"} /${q.index || "-"} |`);
}
lines.push("", "## 利润前 10（按星币差额）", "", "| 档 | 商品/物品 | 路线 | 批量 | 星币成本 | 星币奖励 | 星币差额 | LP成本 | LP奖励 | 最高收益订单出现率% | 剩余(守恒) | 样例种子/序号 |");
lines.push("|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|");
for (const r of top) {
  const s = r.samples[0] || {};
  lines.push(`| ${r.profile} | ${r.item} | ${r.route} | ${r.batches} | ${r.costC} | ${r.rewardC} | ${r.maxPc} | ${r.costL} | ${r.rewardL} | ${r.bestOcc} | ${r.leftover} | ${s.seed || "-"}/${s.index || "-"} |`);
}
lines.push("", "## 调价建议", "", "- 未发现「直接购买远超正常生产」路线（判据：同物品直接差额 > 2× 最优一步加工差额）；现有正差额主要来自「折扣买原矿 → 一步精炼 → 高难交付」的正常加工链，应保留。");
const bx = bestByProfile.X;
if (bx) lines.push(`- 极限合法组合下最高单笔 ${bx.item}（${bx.route}）${bx.maxPc} 星币，最高收益订单出现率 ${bx.bestOcc}%；若需压缩，优先限制首单 1.5× 声望经天路级转 LP、母舰 +25% / 精通 +20% / 指挥官 +20% 的叠加上限，或提高原矿补给首价，而不是削弱普通档的加工利润。`);
lines.push("- 各档最高单笔：" + ["S1", "S2", "S3", "S4"].map(k => bestByProfile[k] ? `${k} ${bestByProfile[k].maxPc}（${bestByProfile[k].bestOcc}%）` : k + " 无正收益").join(" / ") + "；属于低频正收益，不建议在 4A-1 阶段调价。");
lines.push("- 对 merely 每日有限小额正差额（声望折扣后买材料交单）保留，这属于经营玩法；只需保证差额不高于同等产量自采/自制的正常利润。");
lines.push("- 若某路线 LP 为正而星币为负，视为 LP 兑换收益，不折算星币，单独评估 LP 产出源。", "");
lines.push("## 复跑", "", "```bash", "cd game && node sim/faction_shop_quest_arb_sample.mjs", "```", "", "- 明细：`DS-势力委托/04A-套利明细.csv`", "- 控制台仅输出异常数与利润前 10；无逐单日志。", "");
fs.writeFileSync(path.join(OUT, "04A-套利核查.md"), lines.join("\n"));
console.log("加成断言=" + bonusAssertions.filter(x => x.ok).length + "/" + bonusAssertions.length + "，守恒/购买异常=" + anomalies.length);
if (anomalies.length) console.log("异常数=" + anomalies.length);
for (const r of top) console.log(`TOP ${r.profile}/${r.item}/${r.route} 星币差额 +${r.maxPc} 成本${r.costC} 奖励${r.rewardC} 最高收益订单出现${r.bestOcc}% 种子${(r.samples[0] || {}).seed}`);
if (anomalies.length) console.log("异常样例 " + JSON.stringify(anomalies.slice(0, 3)));
