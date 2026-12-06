// ================================================================
// 配方对拍：本作 vs 1 代正本
//   覆盖：部件 / 整船 / 装备 / 弹药 / 燃料（冶炼值已逐条人工核对，见报告）
//   口径：time(dur) / xp / 输入物料（中文键→本作 ASCII 键权威映射） / 产量 qty / level
// 用法：node sim/_recipe_parity_probe.mjs
// ================================================================
import fs from "fs";
import vm from "vm";
import path from "path";

const ONE = "D:/EVE-IDLE/EVEIDLE-WORKBUDDY-FRESH";
const ROOT = process.cwd();

// ---------- 1 代：拼成同一 script，让 const 跨文件可见，再显式挂到 window ----------
function loadOne(files) {
  const sb = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite };
  sb.window = sb; sb.globalThis = sb; sb.self = sb;
  const ctx = vm.createContext(sb);
  const src = files.map(f => fs.readFileSync(path.join(ONE, f), "utf8")).join("\n;\n")
    + "\n;\nwindow.__ONE = { SHIP_COMPONENT_RECIPES: SHIP_COMPONENT_RECIPES, SHIP_ASSEMBLY_RECIPES: SHIP_ASSEMBLY_RECIPES, EQUIPMENT_DB: EQUIPMENT_DB, AMMO_ENG_RECIPES: AMMO_ENG_RECIPES };";
  vm.runInContext(src, ctx, { filename: "one-bundle.js" });
  return sb;
}
const one = loadOne(["js/data/ships.js", "js/data/combat.js", "js/data/equipment.js", "js/data/ammunition.js"]);
if (one.__ONE) Object.assign(one, one.__ONE);

// ---------- 本作 ----------
const files2 = ["js/core/rng.js","js/core/codec.js","js/core/storage.js","js/core/equip-instances.js","js/core/ammo-stacks.js","js/core/store.js","js/core/save-envelope.js","js/platform/ad-platform-config.js","js/platform/providers/noop-ad-provider.js","js/platform/providers/taptap-ad-provider.js","js/core/ad-service.js","js/lib/eveidle/data/implants.js","js/lib/eveidle/data/cargo.js","js/data/resources.js","js/data/implants.js","js/data/starmap.js","js/data/ships.js","js/data/recipes.js","js/data/equipment.js","js/data/pirates.js","js/data/raids.js","js/data/tech.js","js/data/factions.js","js/data/names.js"];
const sb2 = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite };
sb2.window = sb2; sb2.self = sb2; sb2.globalThis = sb2;
const ctx2 = vm.createContext(sb2);
for (const f of files2) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx2, { filename: f });
const D = sb2.NSK.Data;

// ---------- 中文键 → 本作 ASCII 键（权威映射，取自 recipes.js 部件段注释） ----------
const MAP = {
  "三钛合金":"fe_alloy", "类银超金属":"ni_alloy", "重金属":"planet_lava", "稀有气体":"planet_gas",
  "同位素":"planet_ice", "等离子体":"planet_plasma", "磁场聚合物":"planet_mag",
  "类晶体胶矿":"mx_alloy", "同位聚合体":"bo_alloy", "超新星诺克石":"no_alloy",
  "基腹断岩":"zr_alloy", "超噬矿":"px_alloy", "莫尔石":"morph_alloy",
  "铷":"rb_moon", "聚合气体":"poly_gas", "超纯聚合气体":"ultra_pure_poly_gas",
  "粗制富勒烯":"crude_fullerene", "稳定富勒烯":"stable_fullerene", "高纯富勒烯":"high_purity_fullerene",
  "镓":"ga_moon", "铂":"pt_moon", "铪":"hf_moon", "锇":"os_moon", "钷":"pm_moon",
  "天使低级加密数据":"enc_angel_low", "血袭者低级加密数据":"enc_blood_low", "萨沙低级加密数据":"enc_sansha_low",
  "天使中级加密数据":"enc_angel_mid", "血袭者中级加密数据":"enc_blood_mid", "萨沙中级加密数据":"enc_sansha_mid",
  "天使高级加密数据":"enc_angel_high", "血袭者高级加密数据":"enc_blood_high", "萨沙高级加密数据":"enc_sansha_high",
  "天穹深层舰船数据":"deep_data_firmament", "重垒深层舰船数据":"deep_data_bastion", "裂界深层舰船数据":"deep_data_rift",
  "生物质":"planet_bio", "氦同位素":"he_gas", "氢同位素":"hy_gas",
  "星骸钛晶":"star_corpse_titanium", "相位铱核":"phase_iridium_core",
};
// 考古校准件：1 代键带 `calibration:` 前缀，本作统一为 `art:`（memory 铁律：art: 前缀不是资源键，是文物计数键）
const PREFIX = [["calibration:", "art:"]];
// 1 代装备 id → 本作 id 改名别名（考古三件套 I~V 改成 t1~t5）
const ALIAS = {};
["analyzer","stabilizer","decoder"].forEach(kind => {
  const oneKind = "archaeo_" + kind;
  ["i","ii","iii","iv","v"].forEach((rn, i) => { ALIAS[oneKind + "_" + rn] = kind + "_t" + (i + 1); });
});

const unmapped = new Set();
function xlat(cost) {
  const out = {};
  for (const k in (cost || {})) {
    let kk = MAP[k];
    if (!kk) { for (const [a, b] of PREFIX) if (k.indexOf(a) === 0) { kk = b + k.slice(a.length); break; } }
    if (!kk) { if (/^[\x00-\x7F]+$/.test(k)) kk = k; else { unmapped.add(k); kk = "?" + k; } }
    out[kk] = (out[kk] || 0) + Number(cost[k]);
  }
  return out;
}
const flat = c => { const o = xlat(c); return Object.keys(o).sort().map(k => k + "×" + o[k]).join(", "); };
function multisetDiff(a, b) {   // a,b 已 xlat
  const onlyA = {}, onlyB = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k] || 0, vb = b[k] || 0;
    if (va > vb) onlyA[k] = va - vb;
    else if (vb > va) onlyB[k] = vb - va;
  }
  return { onlyA, onlyB, same: !Object.keys(onlyA).length && !Object.keys(onlyB).length };
}

let pass = 0, fail = 0; const fails = [], notes = [];
function eq(label, a, b) {
  if (String(a) === String(b)) { pass++; return; }
  fail++; fails.push({ label, one: a, now: b });
}
const KV = v => typeof v === "number" ? String(v) : (v == null ? "(无)" : String(v));

// ================= A. 冶炼（1代 SMELTING_RECIPES vs Recipes.SMELT）=================
console.log("===== A. 冶炼（1代 SMELTING_RECIPES vs Recipes.SMELT）=====");
{
  // 1 代冶炼表在 js/systems/production.js 里（巨型 IIFE），只抽数组本体重算，避免整文件求值
  const src = fs.readFileSync(path.join(ONE, "js/systems/production.js"), "utf8");
  const i0 = src.indexOf("var SMELTING_RECIPES = [");
  const i1 = src.indexOf("];", i0);
  const arr = vm.runInNewContext("(" + src.slice(i0 + "var SMELTING_RECIPES = ".length, i1 + 1) + ")");
  console.log("  1代 " + arr.length + " 条 / 本作 SMELT " + D.Recipes.SMELT.length + " 条（含 morph + 泰坦 3 条）");
  const byOut = {}; D.Recipes.SMELT.forEach(r => byOut[r.out] = r);
  for (const o of arr) {
    const key = MAP[o.outputMineral] || ("?" + o.outputMineral);
    const n = byOut[key];
    if (!n) { fail++; fails.push({ label: "冶炼缺失 " + key, one: o.name + " " + o.outputMineral, now: "缺失" }); continue; }
    eq("冶炼 " + key + " dur（1代 " + o.name + "）", o.baseTime, n.dur);
    eq("冶炼 " + key + " xp（1代 " + o.name + "）", o.baseXP, n.xp);
    eq("冶炼 " + key + " qty", o.baseOutput, n.qty);
    notes.push("冶炼 " + key + " 门禁：1代精炼技能 L" + o.level + " → 本作 bodyLevelReq=" + n.bodyLevelReq);
  }
}

// ================= B. 部件 =================
console.log("===== B. 部件（SHIP_COMPONENT_RECIPES vs Recipes.COMPONENT）=====");
{
  const oneC = one.SHIP_COMPONENT_RECIPES || [];
  const nowC = D.Recipes.COMPONENT.filter(r => !r.titan);
  console.log("  1代 " + oneC.length + " 条 / 本作 " + nowC.length + " 条（除泰坦）");
  const nowById = {}; nowC.forEach(r => nowById[r.id] = r);
  for (const o of oneC) {
    const id = "mk_" + o.id;
    const n = nowById[id];
    if (!n) { fail++; fails.push({ label: "部件缺失 " + id, one: "存在 " + o.name, now: "缺失" }); continue; }
    eq("部件 " + id + " dur", o.time, n.dur);
    eq("部件 " + id + " xp", o.xp, n.xp);
    eq("部件 " + id + " qty", 1, n.qty);
    eq("部件 " + id + " 物料", flat(o.cost), flat(n.in));
    notes.push("部件 " + id + " 门禁轴：1代 level=" + o.level + " → 本作 bodyLevelReq=" + KV(n.bodyLevelReq));
  }
}

// ================= C. 整船 =================
console.log("\n===== C. 整船（SHIP_ASSEMBLY_RECIPES vs Ships.SHIPS）=====");
{
  const oneS = (one.SHIP_ASSEMBLY_RECIPES || []).filter(r => r.productKind !== "deployable");
  const S = D.Ships.SHIPS;
  console.log("  1代 " + oneS.length + " 条（除部署物）/ 本作 SHIPS " + Object.keys(S).length + " 艘（含泰坦）");
  let hit = 0; const gate = [];
  for (const o of oneS) {
    const n = S[o.shipId];
    if (!n) { fail++; fails.push({ label: "整船缺失 " + o.shipId, one: "存在", now: "缺失" }); continue; }
    hit++;
    eq("整船 " + o.shipId + " 建造秒", o.time, n.buildTime);
    eq("整船 " + o.shipId + " xp", o.xp, n.xp);
    eq("整船 " + o.shipId + " 部件成本", flat(o.componentCost), flat(n.cost));
    if (o.materialCost) eq("整船 " + o.shipId + " 稀有料", flat(o.materialCost), flat(D.Ships.shipMaterialCost(o.shipId)));
    gate.push(o.shipId + ":L" + o.level + "→bL" + n.bodyLevelReq);
  }
  console.log("  匹配 " + hit + " 条");
  console.log("  门禁轴（1代舰船工程 level → 本作 bodyLevelReq）：" + gate.join(" "));
}

// ================= D. 装备 =================
console.log("\n===== D. 装备（EQUIPMENT_DB vs Equipment.EQUIPMENT）=====");
const swapPairs = {};          // "1代键→本作键" 计数
const swapComplex = [];        // 一对多/多对多
let licOnlyCnt = 0;            // 仅「本作删掉生产许可料」的件数
{
  const oneE = one.EQUIPMENT_DB || {};
  const nowE = D.Equipment.EQUIPMENT || {};
  const keys1 = Object.keys(oneE).filter(k => !oneE[k].droppableOnly && !oneE[k].sourceDeathspaceId);
  console.log("  1代可制造装备 " + keys1.length + " 条 / 本作 " + Object.keys(nowE).length + " 条");
  let hit = 0, renamed = 0; const missIds = [];
  for (const id1 of keys1) {
    const o = oneE[id1];
    const id2 = ALIAS[id1] || id1;
    const n = nowE[id2];
    if (!n) { missIds.push(id1); continue; }
    hit++; if (id2 !== id1) renamed++;
    eq("装备 " + id2 + " 秒", o.time, n.time);
    eq("装备 " + id2 + " xp", o.xp, n.xp);
    eq("装备 " + id2 + " level", o.level, n.level);
    const a = xlat(o.cost || {}), b = Object.assign({}, n.cost || {});
    const d = multisetDiff(a, b);
    if (!d.same) {
      let ak = Object.keys(d.onlyA), bk = Object.keys(d.onlyB);
      // 把「1 代有、本作没有」的势力生产许可单独剥离（本作用蓝图/声望门禁替代）
      const lic = ak.filter(k => /许可/.test(k));
      for (const k of lic) delete d.onlyA[k];
      ak = Object.keys(d.onlyA); bk = Object.keys(d.onlyB);
      if (lic.length) licOnlyCnt++;
      if (!ak.length && !bk.length) { pass++; continue; }   // 只差许可料 → 不计入物料差异
      if (ak.length === 1 && bk.length === 1 && d.onlyA[ak[0]] === d.onlyB[bk[0]]) {
        const key = ak[0] + " → " + bk[0];
        swapPairs[key] = (swapPairs[key] || 0) + 1;
      } else if (ak.length || bk.length) {
        swapComplex.push(id2 + "  1代多: " + ak.map(k => k + "×" + d.onlyA[k]).join(",") + "  本作多: " + bk.map(k => k + "×" + d.onlyB[k]).join(","));
      }
      fail++; fails.push({ label: "装备 " + id2 + " 物料", one: flat(o.cost), now: flat(n.cost) });
    } else pass++;
  }
  console.log("  匹配 " + hit + " / 改名 " + renamed + " / 本作缺 " + missIds.length + (missIds.length ? " → " + missIds.join(",") : ""));
  console.log("  只差「生产许可」料的件数：" + licOnlyCnt + "（本作已删该味料，改由蓝图/声望门禁）");
  console.log("  物料替换对（1代键 → 本作键，按件数计数）：");
  const pairs = Object.entries(swapPairs).sort((a, b) => b[1] - a[1]);
  for (const [p, c] of pairs) console.log("    " + String(c).padStart(3) + " 件   " + p);
  if (swapComplex.length) {
    console.log("  复杂差异（非单键对应）：" + swapComplex.length + " 件");
    for (const s of swapComplex.slice(0, 12)) console.log("    " + s);
  }
}

// ================= E. 弹药 + 燃料 =================
console.log("\n===== E. 弹药 / 燃料（AMMO_ENG_RECIPES vs Recipes.AMMO + FUEL）=====");
{
  const oneA = (one.AMMO_ENG_RECIPES || []).filter(r => r.category === "fuel" || r.category === "ammunition");
  console.log("  1代燃料+弹药 " + oneA.length + " 条");
  const rows = [];
  for (const o of oneA) {
    const isFuel = o.category === "fuel";
    const n = isFuel ? D.Recipes.FUEL.find(r => r.id === o.id) : D.Recipes.AMMO.find(r => r.id === "mk_" + o.id);
    if (!n) { fail++; fails.push({ label: (isFuel ? "燃料缺失 " : "弹药缺失 ") + o.id, one: o.name, now: "缺失" }); continue; }
    const pre = (isFuel ? "燃料 " : "弹药 ") + o.id;
    eq(pre + " 秒", o.time, n.dur);
    eq(pre + " xp", o.xp, n.xp);
    eq(pre + " 产量", o.output.qty, n.qty);
    eq(pre + " 物料", flat(o.cost), flat(n.in));
    if (isFuel) eq(pre + " level", o.level, n.level);
    rows.push([pre, o.time + "s/" + o.xp + "xp/" + o.output.qty + "发", n.dur + "s/" + n.xp + "xp/" + n.qty + "发",
      flat(o.cost), flat(n.in)]);
  }
  console.log("  id                1代(秒/xp/产量)          本作(秒/xp/产量)         1代物料 | 本作物料");
  for (const r of rows) console.log("  " + r[0].padEnd(20) + r[1].padEnd(22) + r[2].padEnd(22) + r[3] + " | " + r[4]);
}

// ================= F. 考古探针（1代 category:"probes" vs 本作 ARCH PROBES.craft）=================
console.log("\n===== F. 考古探针（1代 AMMO_ENG_RECIPES.probes vs 本作 PROBES.craft）=====");
{
  const acSrc = fs.readFileSync(path.join(ROOT, "js/data/archaeology-content.js"), "utf8");
  const p0 = acSrc.indexOf("const PROBES = Object.freeze([");
  const p1 = acSrc.indexOf("]);", p0);
  const arrTxt = acSrc.slice(p0 + "const PROBES = Object.freeze(".length, p1 + 1);
  const NOW = vm.runInNewContext(arrTxt, { Object, isk: x => x });
  const byId = {}; NOW.forEach(p => byId[p.id] = p);
  const oneP = (one.AMMO_ENG_RECIPES || []).filter(r => r.category === "probes");
  console.log("  1代 " + oneP.length + " 条 / 本作 " + NOW.filter(p => p.craft).length + " 条可制造（共 " + NOW.length + " 支探针）");
  for (const o of oneP) {
    const n = byId[o.output.itemId];
    if (!n) { fail++; fails.push({ label: "探针缺失 " + o.output.itemId, one: o.name, now: "缺失" }); continue; }
    if (!n.craft) { fail++; fails.push({ label: "探针不可制造 " + o.output.itemId, one: "可制造 " + o.name, now: "无 craft" }); continue; }
    eq("探针 " + o.output.itemId + " 秒", o.time, n.craft.time);
    eq("探针 " + o.output.itemId + " 批量", o.output.qty, n.craft.batch);
    const stripLic = c => { const o = xlat(c); for (const k of Object.keys(o)) if (/许可/.test(k)) delete o[k]; return o; };
    const flatNoLic = c => { const o = stripLic(c); return Object.keys(o).sort().map(k => k + "×" + o[k]).join(", "); };
    eq("探针 " + o.output.itemId + " 物料", flatNoLic(o.cost), flatNoLic(n.craft.cost));
    // 代价差：1代以「势力生产许可」为料，本作改声望；另有 credits（1代无）
    notes.push("探针 " + o.output.itemId + " 附加代价：本作 credits=" + n.craft.credits +
      (n.craft.repCost ? " / 声望 " + JSON.stringify(n.craft.repCost) : ""));
  }
  for (const k of Object.keys(byId)) if (byId[k].craft && !oneP.some(o => o.output.itemId === k))
    notes.push("探针 " + k + " 本作新增可制造（1代无对应）：" + JSON.stringify(byId[k].craft.cost));
}

// ================= 汇总 =================
console.log("\n================ RESULT ================");
console.log("PASS " + pass + " / FAIL " + fail);
if (unmapped.size) console.log("未映射中文键：" + Array.from(unmapped).join(", "));
if (notes.length) { console.log("\n--- 备注（门禁轴 / 附加代价，不计入 FAIL）---"); for (const n of notes) console.log("  · " + n); }
if (fails.length) {
  const bulkMat = fails.filter(f => /物料$/.test(f.label) && /^装备/.test(f.label));
  console.log("\n--- 差异明细：装备物料 " + bulkMat.length + " 项已折叠为上方替换对，其余 " + (fails.length - bulkMat.length) + " 项 ---");
  for (const f of fails) { if (bulkMat.includes(f)) continue; console.log("  ✗ " + f.label + "\n      1代: " + f.one + "\n      本作: " + f.now); }
}
