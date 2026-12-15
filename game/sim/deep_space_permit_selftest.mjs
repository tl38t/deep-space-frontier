// 0.0 许可条件与旧档进度回归检查。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script\s+src="([^"?]+)(?:\?[^"]*)?"/g)]
  .map(x => x[1]).filter(x => !x.startsWith("js/ui/"));
const env = { console, Date, Math, JSON, Number, String, Object, Array, Set, Map, RegExp, Promise, Error, Symbol,
  parseInt, parseFloat, isFinite, setTimeout, clearTimeout };
env.window = env; env.self = env; env.globalThis = env;
const ctx = vm.createContext(env);
for (const file of scripts) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, { filename: file });
const { Data, Engine, Core } = env.NSK;
const p = Engine.DeepSpacePermit;
const fresh = () => Engine.State.defaultState(Date.now(), Data);
function atArchaeology() {
  const st = fresh();
  st.deepSpacePermit = { v: 3, accepted: true, step: 3, industryDelivered: true };
  return st;
}
{
  const st = atArchaeology();
  st.archBand3Success = 99; assert.equal(p.sync(st).step, 3);
  st.archBand3Success = 100; assert.equal(p.sync(st).step, 4);
}
{
  const st = atArchaeology();
  const id = Object.keys(Data.Implants.ARCH_COSMIC)[0];
  assert.equal(Engine.Implants.grant(st, id).ok, true);
  assert.equal(st.res[Data.Implants.ARCH_COSMIC[id]], 1);
  assert.equal(p.sync(st).step, 4);
}
{
  const st = atArchaeology(); st.archBand4Success = 100;
  assert.equal(p.sync(st).step, 4); // 旧版已完成的指标保留资格
}
{
  const st = atArchaeology(); st.archBand3Success = 100;
  const regions = new Map(st.starMap.regions.map(r => [r.id, r]));
  const node = st.starMap.nodes.find(n => Number(regions.get(n.region)?.stage) === 2);
  p.recordWaves(st, node.id, 4, 30);
  assert.equal(st.deepSpacePermit.waves, 30); assert.equal(st.deepSpacePermit.step, 5);
}
{
  const st = fresh(); st.deepSpacePermit = { v: 2, unlocked: true };
  Core.normalize(st); assert.equal(st.deepSpacePermit.step, 6); assert.equal(st.deepSpacePermit.unlocked, true);
}
console.log("0.0 许可回归检查通过");
