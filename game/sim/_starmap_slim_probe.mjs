// 探针：星图瘦身（starmap-slim）—— 往返一致性 / 体积 / 老档兼容 / 指纹防换图
// 走 vm sandbox（同 tech_tree_selftest），不碰任何真实存档。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/store.js",
  "js/core/starmap-slim.js",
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
const NSK = sandbox.NSK;
const Store = NSK.Core, Slim = NSK.Core.StarMapSlim, Data = NSK.Data, State = NSK.Engine.State;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra).slice(0, 300) : "")); }
}
function kb(n) { return (n / 1024).toFixed(1) + "KB"; }

// 深比较：只比「玩家数据」，星图的 discovered 数组顺序允许不同（展开时按并集重建）
function deepEq(a, b, pathStr) {
  pathStr = pathStr || "$";
  if (a === b) return null;
  if (typeof a !== typeof b) return pathStr + " 类型不同 " + typeof a + "≠" + typeof b;
  if (a === null || b === null) return pathStr + " 空值不同";
  if (typeof a !== "object") return pathStr + " 值不同 " + JSON.stringify(a) + "≠" + JSON.stringify(b);
  if (Array.isArray(a) !== Array.isArray(b)) return pathStr + " 数组/对象 类型不同";
  if (Array.isArray(a)) {
    if (a.length !== b.length) return pathStr + " 长度不同 " + a.length + "≠" + b.length;
    for (let i = 0; i < a.length; i++) { const r = deepEq(a[i], b[i], pathStr + "[" + i + "]"); if (r) return r; }
    return null;
  }
  const ka = Object.keys(a), kb2 = Object.keys(b);
  for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k)) return pathStr + "." + k + " 丢失";
  for (const k of kb2) if (!Object.prototype.hasOwnProperty.call(a, k)) return pathStr + "." + k + " 多出";
  for (const k of ka) { const r = deepEq(a[k], b[k], pathStr + "." + k); if (r) return r; }
  return null;
}

console.log("\n=== 0. 基线：模块与星图生成 ===");
ok("StarMapSlim 已挂载", !!Slim && typeof Slim.slim === "function" && typeof Slim.expand === "function");
ok("版本号 = 1", Slim.VERSION === 1, Slim.VERSION);
const fp1 = Slim.fingerprint(Data.StarMap.generateStarMap(null, {}).nodes);
const fp2 = Slim.fingerprint(Data.StarMap.generateStarMap(null, {}).nodes);
ok("星图指纹两次一致（生成确定）", fp1 === fp2, [fp1, fp2]);

console.log("\n=== 1. 空档往返：体积与逐字段一致 ===");
const st0 = State.defaultState(Date.now(), Data);
const full0 = JSON.stringify(st0);
const slim0 = Slim.slim(st0);
const slimTxt0 = JSON.stringify(slim0);
const enc0 = Store.encodeLocalSave(st0);
console.log("    原始 JSON      ", kb(Buffer.byteLength(full0)));
console.log("    瘦身 JSON      ", kb(Buffer.byteLength(slimTxt0)));
console.log("    落盘编码       ", kb(enc0.length));
ok("瘦身档 JSON < 40KB", Buffer.byteLength(slimTxt0) < 40 * 1024, Buffer.byteLength(slimTxt0));
ok("落盘体积 < 60KB", enc0.length < 60 * 1024, enc0.length);
ok("落盘体积至少缩 5 倍", Buffer.byteLength(full0) / enc0.length > 5,
  (Buffer.byteLength(full0) / enc0.length).toFixed(2));

const back0 = Store.decodeLocalSave(enc0);
ok("解码后 starMap 有 207 节点", back0.starMap.nodes.length === 207, back0.starMap.nodes.length);
ok("解码后首个节点有 bodies", Array.isArray(back0.starMap.nodes[0].bodies) && back0.starMap.nodes[0].bodies.length > 3);
ok("空档往返逐字段一致", deepEq(JSON.parse(full0), back0) === null, deepEq(JSON.parse(full0), back0));
ok("slim() 不改原状态", JSON.stringify(st0) === full0);

console.log("\n=== 2. 玩过之后：探明 / 改动 / 新增字段 都要保住 ===");
const st1 = JSON.parse(full0);
// ① 探明 37 个节点（settle 会同时写节点标记与顶层数组）
for (let i = 0; i < 37; i++) {
  st1.starMap.nodes[i].discovered = true;
  if (!st1.starMap.discovered.includes(st1.starMap.nodes[i].id)) st1.starMap.discovered.push(st1.starMap.nodes[i].id);
}
// ② 改一个天体的名字（模拟某次迁移改写静态数据）
st1.starMap.nodes[5].bodies[0].name = "被改名的主星";
// ③ 给一个节点加一个全新的运行时字段（模拟以后新功能）
st1.starMap.nodes[9].customFlag = { hello: "world", n: 3 };
// ④ 删掉一个基线字段（模拟某次字段下线）
delete st1.starMap.nodes[11].richness;
// ⑤ 非星图数据也要照常保存
st1.res.fe_ore = 123456;
st1.members[0].name = "测试员甲";
st1.sites = { node_0_b1: { id: "site_x", level: 2 } };

const enc1 = Store.encodeLocalSave(st1);
const back1 = Store.decodeLocalSave(enc1);
ok("玩过之后：落盘仍 < 60KB", enc1.length < 60 * 1024, enc1.length);
ok("玩过之后：37 个探明标记都在", back1.starMap.nodes.slice(0, 37).every(n => n.discovered === true));
ok("玩过之后：顶层 discovered 数组覆盖 37 个", back1.starMap.discovered.length >= 37, back1.starMap.discovered.length);
ok("玩过之后：改名后的天体名保住", back1.starMap.nodes[5].bodies[0].name === "被改名的主星", back1.starMap.nodes[5].bodies[0].name);
ok("玩过之后：新加的字段保住", back1.starMap.nodes[9].customFlag && back1.starMap.nodes[9].customFlag.n === 3, back1.starMap.nodes[9].customFlag);
ok("玩过之后：被删的字段没回来", !("richness" in back1.starMap.nodes[11]), Object.keys(back1.starMap.nodes[11]).join(","));
ok("玩过之后：资源 / 成员 / 自建装置都在",
  back1.res.fe_ore === 123456 && back1.members[0].name === "测试员甲" && !!back1.sites.node_0_b1);
ok("玩过之后：整体逐字段一致", deepEq(st1, back1) === null, deepEq(st1, back1));

console.log("\n=== 3. 老档（整张星图）照读，不需要搬家 ===");
delete NSK.Core.StarMapSlim;                    // 临时摘掉瘦身模块 ⇒ 编出「老格式」
const fatText = Store.encodeLocalSave(st1);
NSK.Core.StarMapSlim = Slim;                    // 装回来
ok("老格式落盘是 400KB 量级", fatText.length > 300 * 1024, kb(fatText.length));
const backFat = Store.decodeLocalSave(fatText);
ok("老档照读：207 节点", backFat.starMap.nodes.length === 207);
ok("老档照读：逐字段一致", deepEq(st1, backFat) === null, deepEq(st1, backFat));

console.log("\n=== 4. 指纹不符：降级加载（不废档）+ 记录待归档 ===");
const bad = JSON.parse(JSON.stringify(slim0));
bad.starMap.fp = "deadbeef:207";
let threw = null, expBad = null;
try { expBad = Slim.expand(bad); } catch (e) { threw = e.message; }
ok("指纹不符不抛错（不废档）", threw === null, threw);
const mm = Slim.lastMismatch();
ok("记录了指纹不符", !!mm && mm.stored === "deadbeef:207", mm);
ok("星图仍按当前版本重建出 207 节点", expBad && expBad.starMap.nodes.length === 207,
  expBad && expBad.starMap.nodes.length);
ok("指纹相符时不记录不符", (function () {
  Slim.expand(JSON.parse(JSON.stringify(slim0)));
  return Slim.lastMismatch() === null;
})());
const bad2 = JSON.parse(JSON.stringify(slim0));
bad2.starMap.nodes = {};                        // 节点差异被清空也不能换图
const exp2 = Slim.expand(JSON.parse(JSON.stringify(bad2)));
ok("空差异展开仍得到 207 节点", exp2.starMap.nodes.length === 207);

console.log("\n=== 5. 幂等：重复存读不该越滚越大 ===");
const e1 = Store.encodeLocalSave(back1);
const b1 = Store.decodeLocalSave(e1);
const e2 = Store.encodeLocalSave(b1);
ok("第二次落盘体积不增长", e2.length <= e1.length + 8, [e1.length, e2.length]);
ok("两次往返结果一致", deepEq(b1, Store.decodeLocalSave(e2)) === null);

console.log("\n=== 6. 编码契约未变（云存档 / 存档码走同一对函数）===");
ok("落盘前缀仍是 NSK2.", enc0.indexOf("NSK2.") === 0, enc0.slice(0, 6));
ok("摘要段 8 位", enc0.split(".")[1].length === 8, enc0.split(".")[1]);

console.log("\n========================================");
console.log("通过 " + pass + " / 失败 " + fail);
if (fail) process.exit(1);
