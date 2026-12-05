// 探针：存档码 / 文件导出也走星图瘦身（2026-12-05）
// 断言：对外载荷体积、四种.importFromText 分支往返、老格式存档码兼容、体积告警阈值。
// 走 vm sandbox，不碰真实存档。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/store.js",
  "js/core/starmap-slim.js", "js/core/save-envelope.js", "js/core/cloud-save-contract.js",
  "js/core/cloud-providers.js", "js/core/cloud-save-service.js", "js/core/persistence.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/ships.js", "js/data/recipes.js",
  "js/data/raids.js", "js/data/pirates.js", "js/data/equipment.js", "js/data/factions.js",
  "js/data/names.js", "js/data/tech.js",
  "js/engine/tech.js", "js/engine/state.js", "js/engine/base.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f }); }
  catch (e) { console.log("LOADFAIL", f, e.message); process.exit(1); }
}

const N = sandbox.NSK, Core = N.Core, Slim = Core.StarMapSlim, P = Core.Persistence;
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra !== undefined ? "  → " + extra : "")); }
}

const st = N.Engine.State.defaultState(Date.now(), N.Data);
st.members[0].name = "导出往返验证员";
st.res.fe_ore = 424242;
for (let i = 0; i < 7; i++) st.starMap.nodes[i].discovered = true;
st.starMap.discovered = st.starMap.nodes.slice(0, 7).map(n => n.id);
P.state = st;

console.log("\n=== 1. 对外载荷体积（应接近本地档的 ~24KB，而非整图 540KB）===");
const code = P.exportCode(false);
const plain = P.exportCode(true);
const fileText = P.exportFileText();
ok("混淆存档码 < 60KB", code.length < 60 * 1024, (code.length / 1024).toFixed(1) + "KB");
ok("明文存档码 < 60KB", plain.length < 60 * 1024, (plain.length / 1024).toFixed(1) + "KB");
ok("文件导出 < 80KB", fileText.length < 80 * 1024, (fileText.length / 1024).toFixed(1) + "KB");
ok("存档码前缀未变 NSK1.", code.indexOf("NSK1.") === 0, code.slice(0, 12));
ok("明文前缀未变 NSK1P.", plain.indexOf("NSK1P.") === 0, plain.slice(0, 12));
console.log("    实测：混淆码 " + (code.length / 1024).toFixed(1) + "KB / 明文码 " +
  (plain.length / 1024).toFixed(1) + "KB / 文件 " + (fileText.length / 1024).toFixed(1) + "KB");

console.log("\n=== 2. 四种导入分支往返 ===");
function check(name, text) {
  let back = null;
  try { back = P.importFromText(text); } catch (e) { ok(name + " 可导入", false, e.message); return; }
  ok(name + " 可导入", !!back);
  if (!back) return;
  ok(name + " 星图 207 节点", back.starMap.nodes.length === 207, back.starMap.nodes.length);
  ok(name + " 成员名保住", back.members[0].name === "导出往返验证员", back.members[0].name);
  ok(name + " 资源保住", back.res.fe_ore === 424242, back.res.fe_ore);
  // 默认档自带 6 个探明节点，与这里新增的 7 个有重叠 ⇒ 断言「新增的 7 个全在」
  const ids = st.starMap.nodes.slice(0, 7).map(n => n.id);
  const afterIds = new Set(back.starMap.nodes.filter(n => n.discovered).map(n => n.id));
  ok(name + " 新增探明全保住", ids.every(id => afterIds.has(id)) && afterIds.size >= 7, afterIds.size);
}
check("混淆存档码", code);
check("明文存档码", plain);
check("文件导出", fileText);
check("裸 state JSON（瘦身格式）", JSON.stringify(Slim.slim(st)));

console.log("\n=== 3. 本地档 NSK2 分支仍可导入（不重复展开）===");
const local = Core.encodeLocalSave(st);
check("NSK2 本地档文本", local);

console.log("\n=== 4. 老格式存档码兼容（整图 Payload）===");
const keep = Core.StarMapSlim;
delete Core.StarMapSlim;
const fatCode = P.exportCode(false);
Core.StarMapSlim = keep;
ok("对照：老格式确实更大", fatCode.length > code.length * 5,
   (fatCode.length / 1024).toFixed(1) + "KB vs " + (code.length / 1024).toFixed(1) + "KB");
check("老格式存档码", fatCode);

console.log("\n=== 5. 体积告警阈值 ===");
ok("软阈值 = 256KB", Core.SAVE_SOFT_LIMIT_BYTES === 256 * 1024, Core.SAVE_SOFT_LIMIT_BYTES);
ok("真实档不触发告警", Core.saveStats().bytes < Core.SAVE_SOFT_LIMIT_BYTES, Core.saveStats().kb + "KB");

console.log("\n合计 " + pass + " 通过 / " + fail + " 失败");
process.exit(fail ? 1 : 0);
