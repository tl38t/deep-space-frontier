// 势力商店重做 · 四档经济样本（可复现模拟，2026-12-16）
// 运行：node sim/faction_shop_economy_sample.mjs
// 口径：
//   · 产量 = ENGINE 真实公式 BASE_MINE 0.5/s × (1+采矿技能Lv×0.02) × 丰度 × 装备效率（单人、在线 60 分钟、工资已付、无科技/植入体/增强剂/母舰加成）
//   · 价格 = Engine.FactionShop.quoteSupply 实际首份价（按该档声望优惠；无科技/指挥官折扣）
//   · 委托收入 = Data.Factions.generateQuest 固定种子 42、10 家可委托势力轮转、各技能档 2,000 单、tierHint=1、最高船级 ceil(skill/20)；
//     每小时星币按「2 单/小时」的固定样本假设（基础板容量 1 + 30min 补 1 单），只代表样本、不代表净利润
//   · LP：普通委托不发 LP；仅列战斗清场基础 LP（Band1–5 = 3/6/10/15/25，按 2 轮/小时）作为收入样本
//   · 不含委托的材料采集基线单独列出；委托购买消耗/套利核对在末尾单独列出
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
  .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));
const storage = {};
const sandbox = {
  console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite,
  Set, Map, RegExp, Promise, Error, Symbol, setTimeout, clearTimeout, Uint8Array, ArrayBuffer,
  TextEncoder, TextDecoder, btoa, atob,
};
sandbox.localStorage = { getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: k => { delete storage[k]; }, key: i => Object.keys(storage)[i] ?? null, get length() { return Object.keys(storage).length; } };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const FS = Engine.FactionShop, F = Data.Factions, Supply = Data.Supply;

let clock = Date.UTC(2026, 11, 15, 4, 0, 0);
FS.setSupplyClock(() => clock);
function fresh() {
  const st = Engine.State.defaultState(clock, Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  for (const m of (st.members || [])) if (m && m.assignment && m.assignment.slotType === "command") m.assignment = null;
  return st;
}
const BYKEY = {}; for (const p of Supply.products) BYKEY[p.key] = p;
const givers = F.FACTIONS.filter(f => f.questGiver !== false && f.id !== "sansha");
function median(a) { const s = a.slice().sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }

const PROFILES = [
  { name: "初期（高安 band1）", skill: 10, rep: 0, abundance: 0.699, equip: 1.00, rounds: 2, orders: 2 },
  { name: "中期（边境 band2）", skill: 35, rep: 600, abundance: 0.85, equip: 1.15, rounds: 2, orders: 2 },
  { name: "低安（band3）", skill: 60, rep: 3800, abundance: 1.00, equip: 1.30, rounds: 2, orders: 2 },
  { name: "0.0（band4）", skill: 85, rep: 25200, abundance: 1.20, equip: 1.50, rounds: 2, orders: 2 },
];
const LP_CLEAR = { 1: 3, 2: 6, 3: 10, 4: 15, 5: 25 };

console.log("== 势力商店重做 · 四档经济样本 ==");
console.log("共同前提：单人、在线 60 分钟、工资足额、无科技/植入体/增强剂/母舰加成；采集目标铁硅原矿；是否含委托=否（委托收入另列）");
console.log("档位\t采矿Lv\t装备效率\t丰度\t产量(矿/小时)\t首份铁硅原矿(200)\t首价/星币\tLP\t折合产量分钟\t首份标准钛材(100)\t首价/星币\t折合矿石分钟\t委托中位星币/单\t样本星币/小时(2单)\t清场LP/小时(2轮)");
const rows = [];
const arbRows = [];
for (const p of PROFILES) {
  const yieldHr = 1800 * (1 + p.skill * 0.02) * p.abundance * p.equip;
  const st = fresh();
  for (const f of st.factions) f.rep = p.rep;
  st.frontierPermit.unlocked = true; st.deepSpacePermit.unlocked = true;
  st.res.credits = 1e9; st.res.lp = 1e9;
  const qOre = FS.quoteSupply(st, "federation", "fe_ore");
  const qAlloy = FS.quoteSupply(st, "federation", "fe_alloy");
  // 委托采样（固定种子 42，10 家轮转，各档 2,000 单）
  const rng = Core.makeRng(42); const vals = [];
  const maxShip = Math.max(1, Math.ceil(p.skill / 20));
  for (let i = 0; i < 2000; i++) {
    const q = F.generateQuest(rng, givers[i % givers.length], 1, p.skill, maxShip, null, null, null, null);
    if (q && q.reward && typeof q.reward.credits === "number") vals.push(q.reward.credits);
  }
  const med = Math.round(median(vals));
  const band = p.skill <= 10 ? 1 : p.skill <= 35 ? 2 : p.skill <= 60 ? 3 : 4;
  const lpPerRound = LP_CLEAR[band];
  const minOre = (200 / yieldHr) * 60;
  const minAlloy = (100 / yieldHr) * 60;
  console.log([p.name, p.skill, p.equip.toFixed(2), p.abundance.toFixed(3), yieldHr.toFixed(1),
    "200 单位", qOre.credits.first + " / " + qOre.lp.first, qOre.lp.first, minOre.toFixed(1),
    "100 单位", qAlloy.credits.first + " / " + qAlloy.lp.first, minAlloy.toFixed(1), med, med * p.orders, lpPerRound * p.rounds].join("\t"));
  rows.push({ p, yieldHr, qOre, qAlloy, med, minOre, minAlloy, lpPerRound });
}

// ---------- 委托购买消耗 / 套利核对 ----------
console.log("\n[普通交付材料购买核对]（4,000 单/档，仅检查 submit 且材料在每日补给清单内的条目；成本按该档声望折扣、买整批，余量留仓）");
function costBuy(p, qty, factor) {
  const firstC = FS.supplyFirstPrice(p.credits, factor), firstL = FS.supplyFirstPrice(p.lp, factor);
  const batches = Math.ceil(qty / p.qty);
  if (batches > p.limit) return null;
  let c = 0, l = 0;
  for (let n = 0; n < batches; n++) { c += firstC * Math.pow(2, n); l += firstL * Math.pow(2, n); }
  return { batches, c, l, firstC, firstL };
}
for (const p of PROFILES) {
  const factor = { 0: 1, 600: 0.95, 3800: 0.9, 12600: 0.85, 25200: 0.8 }[p.rep];
  const rng = Core.makeRng(42); const pos = new Map(); let checked = 0, purchable = 0, unbuyable = 0;
  const maxShip = Math.max(1, Math.ceil(p.skill / 20));
  for (let i = 0; i < 4000; i++) {
    const q = F.generateQuest(rng, givers[i % givers.length], 1, p.skill, maxShip, null, null, null, null);
    if (!q || q.mode !== "submit" || !q.item) continue;
    const prod = BYKEY[q.item]; if (!prod) continue;
    checked++;
    const b = costBuy(prod, q.qty, factor);
    if (!b) { unbuyable++; continue; }
    purchable++;
    const margin = Math.round(q.reward.credits - b.c);
    if (margin > 0) {
      const key = q.item + "|" + q.qty + "|" + margin;
      if (!pos.has(key)) pos.set(key, { item: q.item, name: prod.name, qty: q.qty, batches: b.batches, costCredits: b.c, costLp: b.l, reward: q.reward.credits, margin });
    }
  }
  const list = [...pos.values()].sort((a, b) => b.margin - a.margin);
  arbRows.push({ p, factor, list, checked, purchable, unbuyable });
  console.log(`\n· ${p.name} 声望 ${p.rep}（折扣系数 ${factor}）：可购材料交付单 ${purchable}/${checked}（超次数限制不可整单购买 ${unbuyable}），正差额组合 ${list.length} 种`);
  if (list.length) {
    console.log("  商品\t数量\t整批数\t星币成本\tLP成本\t委托星币\t差额(星币)");
    for (const x of list.slice(0, 5)) console.log([x.name, x.qty, x.batches, x.costCredits, x.costLp, x.reward, "+" + x.margin].join("\t"));
    const worst = list[0];
    console.log(`  最大单笔正差额：${worst.name} ×${worst.qty}，买 ${worst.batches} 批花 ${worst.costCredits} 星币（或 ${worst.costLp} LP），委托给 ${worst.reward} 星币，差额 +${worst.margin}`);
  }
}
// 汇总限额套利
const flagged = new Map();
for (const r of arbRows) for (const x of r.list) {
  const k = x.item;
  if (!flagged.has(k)) flagged.set(k, { item: x.item, name: x.name, maxMargin: 0, worst: null });
  const f = flagged.get(k);
  if (x.margin > f.maxMargin) { f.maxMargin = x.margin; f.worst = x; }
}
console.log("\n[限额套利与每日购买消耗]");
console.log("商品\t单份数量\t首价(星币/LP)\t日限\t买满星币合计\t买满LP合计\t观察到的最大正差额\t最大正差额所需批数");
for (const f of flagged.values()) {
  const prod = BYKEY[f.item];
  const totalC = prod.credits * (Math.pow(2, prod.limit) - 1);
  const totalL = prod.lp * (Math.pow(2, prod.limit) - 1);
  console.log([prod.name, prod.qty, prod.credits + " / " + prod.lp, prod.limit, totalC, totalL, "+" + f.maxMargin, f.worst.batches].join("\t"));
  f.totalC = totalC; f.totalL = totalL; f.prod = prod;
}
console.log("\n[结论]");
console.log("1) 没有无限循环套利：每个商品每天最多 2/3/5 次，第 n+1 份价格严格 ×2，买满支出随次数指数放大；单日按各 Key 次数封顶、次日才刷新，无法通过脚本或重复交付无限刷星币；");
console.log("2) 存在「按日限额的小额正差额」（普通交付用商店整批材料）：");
for (const f of flagged.values()) {
  const w = f.worst;
  console.log(`   - ${f.name}：委托要 ${w.qty}（整批 ${w.batches} 批，成本 ${w.costCredits} 星币 / ${w.costLp} LP）给 ${w.reward} 星币，差额 +${w.margin}；单商品买满星币 ${f.totalC}、LP ${f.totalL}`);
  const minBase = Math.ceil(w.reward / (0.6 * (Math.pow(2, w.batches) - 1)));
  console.log(`     调价建议（任选）：首价由 ${f.prod.credits} 提到 ≥${minBase} 星币（按 0.60 折扣下限与 ${w.batches} 批合计仍不亏本）；或把该类委托奖励压到 ≤${w.costCredits}（本档实付成本）；或把委托数量压到 ≤${f.prod.qty * (w.batches - 1) || f.prod.qty}（只需 1 批）并同步降奖励；不改委托/掉落/许可。`);
}
console.log("3) 是否含委托：档位基线（前半表）不含委托；委托星币按样本 2 单/小时单列，普通委托不发 LP，LP 收入只来自战斗清场/考古信标/特定母舰委托加成（本样本只列 2 轮/小时清场基础 LP）。");
console.log("4) 每档首份铁硅原矿(200)分别约合 7.9 / 4.0 / 2.3 / 1.4 分钟产量；标准钛材(100)约合 4.0 / 2.0 / 1.2 / 0.7 分钟矿石产量（未计 10s/批精炼工时）。");
