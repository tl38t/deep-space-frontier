// 装备物料差异清单（只读）：1 代 EQUIPMENT_DB cost → 本作 cost 目标值
// 用法：node sim/_equip_cost_diff.mjs [--json]
import fs from "fs";
import vm from "vm";
import path from "path";

const ONE = "D:/EVE-IDLE/EVEIDLE-WORKBUDDY-FRESH";
const ROOT = process.cwd();

function loadOne() {
  const sb = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite };
  sb.window = sb; sb.globalThis = sb; sb.self = sb;
  const ctx = vm.createContext(sb);
  const src = ["js/data/ships.js", "js/data/combat.js", "js/data/equipment.js", "js/data/ammunition.js"]
    .map(f => fs.readFileSync(path.join(ONE, f), "utf8")).join("\n;\n")
    + "\n;\nwindow.__ONE = { EQUIPMENT_DB, AMMO_ENG_RECIPES };";
  vm.runInContext(src, ctx, { filename: "one.js" });
  return sb.__ONE;
}
const ONE_D = loadOne();

const files2 = ["js/core/rng.js","js/core/codec.js","js/core/storage.js","js/core/equip-instances.js","js/core/ammo-stacks.js","js/core/store.js","js/core/save-envelope.js","js/platform/ad-platform-config.js","js/platform/providers/noop-ad-provider.js","js/platform/providers/taptap-ad-provider.js","js/core/ad-service.js","js/lib/eveidle/data/implants.js","js/lib/eveidle/data/cargo.js","js/data/resources.js","js/data/implants.js","js/data/starmap.js","js/data/ships.js","js/data/recipes.js","js/data/equipment.js","js/data/pirates.js","js/data/raids.js","js/data/tech.js","js/data/factions.js","js/data/names.js"];
const sb2 = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite };
sb2.window = sb2; sb2.self = sb2; sb2.globalThis = sb2;
const ctx2 = vm.createContext(sb2);
for (const f of files2) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx2, { filename: f });
const D = sb2.NSK.Data;

// 1 代中文键 → 本作 ASCII 键（权威映射，与 recipes.js 注释一致）
const MAP = {
  "三钛合金":"fe_alloy", "类银超金属":"ni_alloy", "重金属":"planet_lava", "稀有气体":"planet_gas",
  "同位素":"planet_ice", "等离子体":"planet_plasma", "磁场聚合物":"planet_mag",
  "类晶体胶矿":"mx_alloy", "同位聚合体":"bo_alloy", "超新星诺克石":"no_alloy",
  "基腹断岩":"zr_alloy", "超噬矿":"px_alloy", "莫尔石":"morph_alloy",
  "铷":"rb_moon", "聚合气体":"poly_gas", "超纯聚合气体":"ultra_pure_poly_gas",
  "粗制富勒烯":"crude_fullerene", "稳定富勒烯":"stable_fullerene", "高纯富勒烯":"high_purity_fullerene",
  "镓":"ga_moon", "铂":"pt_moon", "铪":"hf_moon", "锇":"os_moon", "钷":"pm_moon",
  "生物质":"planet_bio", "氦同位素":"he_gas", "氢同位素":"hy_gas",
  "星骸钛晶":"star_corpse_titanium", "相位铱核":"phase_iridium_core",
};
function xlat(cost) {
  const out = {}; const unmapped = [];
  for (const k in (cost || {})) {
    let kk = MAP[k];
    if (!kk) {
      if (k.indexOf("calibration:") === 0) kk = "art:" + k.slice(12);
      else if (/^[\x00-\x7F]+$/.test(k)) kk = k;
      else { unmapped.push(k); continue; }
    }
    out[kk] = (out[kk] || 0) + Number(cost[k]);
  }
  return { out, unmapped };
}
const ALIAS = {};
["analyzer", "stabilizer", "decoder"].forEach(kind => {
  ["i", "ii", "iii", "iv", "v"].forEach((rn, i) => { ALIAS["archaeo_" + kind + "_" + rn] = kind + "_t" + (i + 1); });
});
const oneE = ONE_D.EQUIPMENT_DB;
const nowE = D.Equipment.EQUIPMENT;
const ALL_ONE = Object.keys(oneE).length;

const rows = []; const unmappedAll = new Set(); const skipped = [];
for (const id1 of Object.keys(oneE)) {
  const o = oneE[id1];
  if (o.droppableOnly || o.sourceDeathspaceId) { skipped.push(id1); continue; }
  const id2 = ALIAS[id1] || id1;
  const n = nowE[id2];
  if (!n) continue;
  const a = xlat(o.cost).out;
  xlat(o.cost).unmapped.forEach(k => unmappedAll.add(k));
  const b = Object.assign({}, n.cost || {});
  // 许可类键（本作独有，豁免）
  const lic = Object.keys(b).filter(k => /许可/.test(k));
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const onlyA = {}, onlyB = {};
  for (const k of keys) {
    if (lic.indexOf(k) >= 0) continue;
    const va = a[k] || 0, vb = b[k] || 0;
    if (va > vb) onlyA[k] = va - vb; else if (vb > va) onlyB[k] = vb - va;
  }
  if (!Object.keys(onlyA).length && !Object.keys(onlyB).length) continue;
  // 目标 cost = 1代映射 + 保留许可键
  const target = Object.assign({}, a);
  for (const k of lic) target[k] = b[k];
  rows.push({ id: id2, oneId: id1, cur: b, target, onlyA, onlyB, lic });
}

const json = process.argv.includes("--json");
if (json) {
  console.log(JSON.stringify(rows, null, 1));
} else {
  console.log("1代装备总数", ALL_ONE, " 跳过(droppable/deathspace)", skipped.length, " 本作缺对偶", Object.keys(oneE).filter(id => {
    const o = oneE[id]; if (o.droppableOnly || o.sourceDeathspaceId) return false;
    return !nowE[ALIAS[id] || id];
  }).join(",") || "无");
  console.log("差异件数", rows.length);
  for (const r of rows) {
    const f = o => Object.keys(o).sort().map(k => k + ":" + o[k]).join(",");
    console.log("\n■ " + r.id + (r.oneId !== r.id ? "（1代 " + r.oneId + "）" : ""));
    console.log("  现 ", f(r.cur));
    console.log("  目标", f(r.target));
    if (r.lic.length) console.log("  保留", r.lic.join(","));
  }
  if (unmappedAll.size) console.log("\n未映射中文键：", Array.from(unmappedAll).join(","));
}
