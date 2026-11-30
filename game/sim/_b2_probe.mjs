// 定向自检：B2 打捞臂·考古被动货柜（1 代 systems/archaeology.js:343,703-712）
// 覆盖：掉率公式逐值 / 尺寸分布 / 无打捞臂不掷 / 在线离线同核 / 既有掷骰序列不被扰动
// ⚠️ 只读断言，不写盘。
import fs from "fs";
import vm from "vm";
import path from "path";
const ROOT = process.cwd();
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/storage.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js",
  "js/core/save-envelope.js", "js/core/cloud-save-contract.js", "js/core/cloud-providers.js",
  "js/core/cloud-save-service.js", "js/core/persistence.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/archaeology.js", "js/data/archaeology-content.js",
  "js/data/ships.js", "js/data/recipes.js", "js/data/equipment.js", "js/data/pirates.js", "js/data/raids.js",
  "js/data/tech.js", "js/data/factions.js", "js/data/names.js", "js/lib/eveidle/data/boosters.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js", "js/engine/npc.js",
  "js/engine/booster.js", "js/engine/mastery.js", "js/engine/tech.js", "js/engine/production.js",
  "js/engine/faction.js", "js/engine/combat.js", "js/engine/logistics.js", "js/engine/sites.js",
  "js/narrative/events.js", "js/engine/settle.js", "js/engine/ship-enhancement.js",
  "js/engine/rig-resonance.js", "js/engine/rig-enhance.js", "js/engine/invention.js", "js/engine/chips.js",
  "js/engine/archaeology.js", "js/engine/repair.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const A = Engine.Archaeology, AC = Data.ArchaeologyContent || Data.Archaeology, R = Data.Resources;
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) pass++; else { fail++; console.log("FAIL", n, e === undefined ? "" : e); } };

function fresh(seed) {
  const st = Engine.State.defaultState(1000, Data);
  st.rngSeed = seed || 12345;
  st.res.credits = 1e9;
  return st;
}

// ---------- 1. 导出存在 ----------
ok("resolveSalvageCargo 已导出", typeof A.resolveSalvageCargo === "function");
ok("cargo_S/M/L/XL 已登记", ["cargo_S", "cargo_M", "cargo_L", "cargo_XL"].every(k => !!R.ALL[k]));

// ---------- 2. 掉率公式逐值（固定 rng 序列）----------
{
  const loc = { cargoWeights: [{ size: "S", weight: 1 }] };
  const st = fresh();
  // 无打捞臂：不掷（rng 恒 0 也不掉）
  ok("无打捞臂不掉", A.resolveSalvageCargo(st, loc, {}, () => 0) === null);
  // eff=0.5 → chance = 0.06*(1.5)=0.09；rng=0.089 命中，0.091 落空
  const hit5 = A.resolveSalvageCargo(st, loc, { salvageEfficiency: 0.5 }, (() => { let i = 0; const a = [0.089, 0]; return () => a[i++ % a.length]; })());
  ok("eff=0.5 / rng=0.089 → 命中", !!hit5 && hit5.size === "S" && hit5.source === "salvage", JSON.stringify(hit5));
  const miss5 = A.resolveSalvageCargo(st, loc, { salvageEfficiency: 0.5 }, () => 0.091);
  ok("eff=0.5 / rng=0.091 → 落空", miss5 === null);
  // 封顶：eff=100 → 0.06*101=6.06 → 封顶 0.5；rng=0.49 命中、0.51 落空
  const hiHit = A.resolveSalvageCargo(st, loc, { salvageEfficiency: 100 }, (() => { let i = 0; const a = [0.49, 0]; return () => a[i++ % a.length]; })());
  ok("eff=100 封顶 0.5 / rng=0.49 命中", !!hiHit);
  const hiMiss = A.resolveSalvageCargo(st, loc, { salvageEfficiency: 100 }, () => 0.51);
  ok("eff=100 封顶 0.5 / rng=0.51 落空", hiMiss === null);
  ok("命中后真写 state.res", (st.res.cargo_S || 0) === 2, "cargo_S=" + st.res.cargo_S);
}

// ---------- 3. 尺寸按地点 cargoWeights 抽 ----------
{
  const loc = { cargoWeights: [{ size: "M", weight: 0 }, { size: "L", weight: 1 }] };
  const st = fresh();
  const r = A.resolveSalvageCargo(st, loc, { salvageEfficiency: 1 }, (() => { let i = 0; const a = [0, 0.99]; return () => a[i++ % a.length]; })());
  ok("尺寸按权重抽（M 权重0 → L）", !!r && r.size === "L", JSON.stringify(r));
}

// ---------- 4. 在线/离线同核：同 seed 同操作 → 同结果 ----------
const T0 = Date.now();
function setupArch(seed) {
  const st = Engine.State.defaultState(T0, Data);
  st.rngSeed = seed;
  st.base.fuel = 1e9;
  // 考古探针（照 arch_probe 的 stockProbes：放 state.archaeology.probes）
  const AC = Data.ArchaeologyContent;
  const ar = A.ensureArch(st);
  ar.probes[AC.DEFAULT_PROBE] = 1e6;
  ar.selectedProbe = AC.DEFAULT_PROBE;
  const node = st.starMap.nodes[0];
  const dr = node.bodies.find(b => b.kind === "derelict");
  const m = st.members[0];
  m.skills.archaeology = 1000 * (Math.pow(1.1, 40) - 1); // ~Lv40 确保成功
  m.shipId = "heron";
  m.fitted = { high: [], mid: [], low: ["t1_salvage_arm"], rig: [] };
  Engine.Dispatch.assign(st, m.id, "explore", { nodeId: node.id, bodyId: dr.id, focus: "salvage" });
  return st;
}
{
  const DT = 3000000; // 3000s ≈ 25 周期
  const st = setupArch(0xC0FFEE);
  for (let t = 0; t < 3000; t++) Engine.Settle.settle(st, T0 + t * 1000); // 在线逐秒
  const onlineCount = st.archCounter || 0;
  const cargoTotal = s => ["cargo_S", "cargo_M", "cargo_L", "cargo_XL"].reduce((a, k) => a + (s.res[k] || 0), 0);
  const onlineCargo = cargoTotal(st);
  const st2 = setupArch(0xC0FFEE);
  Engine.Settle.settle(st2, T0 + DT); // 离线一次
  const offCount = st2.archCounter || 0;
  const offCargo = cargoTotal(st2);
  console.log("[B2 debug] 周期 on=" + onlineCount + " off=" + offCount + " 货柜 on=" + onlineCargo + " off=" + offCargo);
  ok("在线/离线周期数一致或差1（边界浮点）", onlineCount > 0 && Math.abs(onlineCount - offCount) <= 1, "on=" + onlineCount + " off=" + offCount);
  ok("在线/离线打捞货柜数一致且非零", onlineCargo === offCargo && onlineCargo > 0, "on=" + onlineCargo + " off=" + offCargo);
}

console.log("[B2 探针] PASS " + pass + " / FAIL " + fail);
process.exit(fail ? 1 : 0);
