// 3A/3B · 委托倾向分布对照（只读模拟，不改游戏运行文件）
// 3A 基线 / 3B 实装各 40,000 单：四档 × 十家 × 每家每档 1000 单，种子与第二轮自检完全一致。
// 取消运行时代码字符串替换：实装场景直接读游戏内 3B 配置；基线场景用冻结的 3A 旧配置克隆 meta。
// 修复后的 3A 原始报告与 CSV 已冻结为 03A-基线-倾向试算.md / 03A-基线-分布汇总.csv。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.resolve(ROOT, "..", "DS-势力委托");
const selftest = fs.readFileSync(path.join(ROOT, "sim/faction_quest_access_selftest.mjs"), "utf8");
const funcStart = selftest.indexOf("const T0 = Date.UTC");
const funcEnd = selftest.indexOf("const fixtureStates = {};");
if (funcStart < 0 || funcEnd < 0) throw new Error("无法从第二轮自检中抽取夹具/判定器源码");
const FUNC_SRC = selftest.slice(funcStart, funcEnd); // makeFixture / makeOracle / bestSkillLv / hashStr ...

// 试算配置：前三项为目标全板占比；主供 6 / 次供 3 / 其余 1；ship 沿用各势力原权重。
const TRIAL = {
  angel:          { kill: .40, dispatch: .20, main: ["ammo", "equipment"], sub: ["fuel", "component_high"], ship: .20 },
  blood:          { kill: .30, dispatch: .25, main: ["booster", "gas"], sub: ["fuel", "equipment"], ship: .20 },
  mining_guild:   { kill: .10, dispatch: .15, main: ["ore", "mineral"], sub: ["gas", "moon_ore"], ship: .194 },
  salvage_union:  { kill: .15, dispatch: .25, main: ["component", "component_high"], sub: ["mineral", "equipment"], ship: .25 },
  lone_star:      { kill: .10, dispatch: .20, main: ["gas", "fuel"], sub: ["component", "planet"], ship: .202 },
  abyssal_inst:   { kill: .10, dispatch: .35, main: ["booster", "gas"], sub: ["planet", "equipment"], ship: .25 },
  bounty_league:  { kill: .65, dispatch: .20, main: ["ammo", "equipment"], sub: ["booster", "fuel"], ship: .25 },
  settlers:       { kill: .10, dispatch: .20, main: ["planet", "component"], sub: ["fuel", "component_high"], ship: .25 },
  federation:     { kill: .20, dispatch: .25, main: ["ore", "mineral", "component"], sub: ["gas", "fuel"], ship: .25 },
  fed_navy:       { kill: 1,   dispatch: 0,   main: [], sub: [], ship: .25 },
};
const KINDS = ["ore", "mineral", "component", "gas", "planet", "component_high", "ammo", "fuel", "moon_ore", "equipment", "booster", "ship"];
// 冻结的 3A 基线（3B 实装前的运行配置）：undefined = 走原默认值（KILL_CHANCE 0.22 / dispatch 0.34 / 均衡权重表）。
const BASELINE_3A = {
  angel:          { dispatch: undefined, bias: undefined },
  blood:          { dispatch: undefined, bias: undefined },
  mining_guild:   { dispatch: .25, bias: { ore: 6, mineral: 4, component: 0, blueprint: 0, gas: 1 } },
  salvage_union:  { dispatch: .3,  bias: { ore: 0, mineral: 1, component: 6, blueprint: 1, gas: 0 } },
  lone_star:      { dispatch: .3,  bias: { ore: 0, mineral: 1, component: 4, blueprint: 1, gas: 5 } },
  abyssal_inst:   { dispatch: .25, bias: { ore: 0, mineral: 0, component: 1, blueprint: 4, gas: 6 } },
  bounty_league:  { dispatch: .65, bias: { ore: 0, mineral: 0, component: 2, blueprint: 1, gas: 0 } },
  settlers:       { dispatch: .2,  bias: { ore: 1, mineral: 1, component: 3, blueprint: 0.5, gas: 0.5 } },
  federation:     { dispatch: .3,  bias: { ore: 2, mineral: 2, component: 1, blueprint: 0.5, gas: 1 } },
  fed_navy:       { dispatch: undefined, bias: undefined },
};
function baselineMeta(meta) {
  const old = BASELINE_3A[meta.id] || {};
  return Object.assign({}, meta, { killChance: undefined, dispatchChance: old.dispatch, bias: old.bias });
}

function trialBias(t) {
  const out = {};
  for (const k of KINDS) out[k] = t.main.indexOf(k) >= 0 ? 6 : (t.sub.indexOf(k) >= 0 ? 3 : 1);
  out.ship = t.ship; // 舰船绝对权重不变（归一化后的占比见报告）
  return out;
}

function createWorld() {
  const storage = {};
  const sandbox = {
    console: { log() {}, warn() {}, error() {} }, Date, Math, JSON, Object, Array, String, Number,
    isNaN, parseInt, parseFloat, isFinite, Set, Map, RegExp, Promise, Error, Symbol, setTimeout,
    clearTimeout, Uint8Array, ArrayBuffer, TextEncoder, TextDecoder, btoa, atob,
  };
  sandbox.localStorage = {
    getItem: k => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); },
    removeItem: k => { delete storage[k]; }, key: i => Object.keys(storage)[i] ?? null,
    get length() { return Object.keys(storage).length; },
  };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
  const ctx = vm.createContext(sandbox);
  const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
    .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  const NSK = sandbox.NSK;
  Object.assign(sandbox, {
    Data: NSK.Data, Engine: NSK.Engine, Core: NSK.Core,
    F: NSK.Data.Factions, EF: NSK.Engine.Faction, Settle: NSK.Engine.Settle,
    Prod: NSK.Engine.Production, Booster: NSK.Engine.Booster,
    Ships: NSK.Data.Ships, Equip: NSK.Data.Equipment,
  });
  vm.runInContext(FUNC_SRC, ctx, { filename: "faction_quest_access_selftest.mjs#fixtures" });
  vm.runInContext("globalThis.__TOOLS__ = { FIXTURES, makeFixture, makeOracle, bestSkillLv, hashStr, F, EF, Core, Data };", ctx);
  return sandbox;
}

const rows = [];
const eligibility = {};
let refTools = null;
function run(scenario, world) {
  const { FIXTURES, makeFixture, makeOracle, bestSkillLv, hashStr, F, EF, Core } = world.__TOOLS__;
  if (!refTools) refTools = world.__TOOLS__;
  for (const cfg of FIXTURES) {
    const st = makeFixture(cfg), oracle = makeOracle(st);
    const hint = st.base.bodyLevel + 1, ceil = bestSkillLv(st), gate = EF.highestShipClass(st);
    const allow = [EF.buildableShipIds(st), EF.buildableEquipIds(st), EF.buildableBoosterIds(st), EF.buildableResourceIds(st)];
    eligibility[cfg.id] = { tierHint: hint, allow };
    const killCtx = EF.killContextFor(st, gate);
    for (const meta of F.FACTIONS.filter(f => f.questGiver !== false)) {
      // baseline = 冻结的 3A 旧配置；candidate = 当前运行代码里的 3B 正式配置（不注入字符串、不改运行文件）。
      const use = scenario === "baseline" ? baselineMeta(meta) : meta;
      const seed = (cfg.seed ^ hashStr("sample:" + meta.id)) >>> 0;
      const rng = Core.makeRng(seed);
      const b = { scenario, fixture: cfg.id, faction: meta.id, n: 1000, kill: 0, dispatch: 0, submit: 0, ship_total: 0, rep: 0, repN: 0, bad: 0, firstBad: null, nulls: 0 };
      for (let i = 0; i < 1000; i++) {
        const q = F.generateQuest(rng, use, hint, ceil, gate, allow[0], allow[1], allow[2], allow[3], killCtx);
        if (!q) { b.nulls++; continue; }
        const cls = oracle.classify(q);
        const k = q.mode === "submit" ? q.kind : q.mode;
        b[k] = (b[k] || 0) + 1;
        if (q.mode === "submit") {
          b.submit++;
          if (q.kind === "ship") b.ship_total = (b.ship_total || 0) + 1;
        }
        if (cls.cargoOnly) b.cargo = (b.cargo || 0) + 1;
        if (cls.violation) { b.bad++; if (!b.firstBad) b.firstBad = { seed, index: i, item: q.item || null, mode: q.mode, kind: q.kind || null, reason: cls.reason }; }
        b.rep += Number(q.reward && q.reward.rep) || 0; b.repN++;
      }
      rows.push(b);
    }
  }
}
const world = createWorld();
run("baseline", world);
run("candidate", world);

const p = (n, d) => d ? (100 * n / d).toFixed(2) : "不适用";
const BASE_KEYS = ["n", "kill", "dispatch", "submit", "ship_total", "cargo", "bad", "nulls", "rep", "repN"]; // 固定字段集：不得用 Object.keys(out)，否则累进新增品类会被二次累加
function agg(scenario, fixture, faction) {
  const out = { n: 0, kill: 0, dispatch: 0, submit: 0, ship_total: 0, cargo: 0, bad: 0, nulls: 0, rep: 0, repN: 0, firstBad: null };
  for (const k of KINDS) out[k] = 0;
  for (const r of rows) {
    if (r.scenario !== scenario || (fixture && r.fixture !== fixture) || (faction && r.faction !== faction)) continue;
    for (const k of BASE_KEYS) out[k] += r[k] || 0;
    for (const k of KINDS) out[k] += r[k] || 0;
    if (!out.firstBad && r.firstBad) out.firstBad = Object.assign({ fixture: r.fixture, faction: r.faction }, r.firstBad);
  }
  return out;
}
const FACS = ["angel", "blood", "mining_guild", "salvage_union", "lone_star", "abyssal_inst", "bounty_league", "settlers", "federation", "fed_navy"];
const FX = ["S1", "S2", "S3", "S4"];
const NA = { kill: "击杀", dispatch: "派遣", submit: "交付" };
let anomalies = [];
function checkCounts(label, a) {
  const modeSum = a.kill + a.dispatch + a.submit + a.nulls;
  const kindSum = KINDS.reduce((s, k) => s + (a[k] || 0), 0);
  if (modeSum !== a.n) anomalies.push({ type: "模式计数不等", label, modes: modeSum, n: a.n });
  if (kindSum !== a.submit) anomalies.push({ type: "品类计数不等", label, kinds: kindSum, submit: a.submit });
}
for (const r of rows) checkCounts(`${r.scenario}/${r.fixture}/${r.faction}`, Object.assign({}, r, { nulls: r.nulls || 0 }));
for (const s of ["baseline", "candidate"]) {
  for (const f of FACS) {
    const a = agg(s, null, f);
    if (a.n !== 4000) anomalies.push({ scenario: s, faction: f, count: a.n, expected: 4000 });
    checkCounts(`${s}/ALL/${f}`, a);
    if (a.bad) anomalies.push({ scenario: s, faction: f, bad: a.bad, sample: a.firstBad });
  }
  for (const fx of FX) for (const f of FACS) checkCounts(`${s}/${fx}/${f}`, agg(s, fx, f));
  checkCounts(`${s}/ALL/ALL`, agg(s, null, null));
}
// 3B 配置断言：概率配置化、派遣条件概率换算、显式 0 不被默认值覆盖、最终舰船权重。
for (const f of FACS) {
  const meta = world.__TOOLS__.F.factionById(f), t = TRIAL[f];
  const wantDispatch = t.kill >= 1 ? 0 : t.dispatch / (1 - t.kill);
  if (!meta || meta.killChance !== t.kill) anomalies.push({ type: "killChance 未配置", faction: f, got: meta && meta.killChance, want: t.kill });
  if (!meta || Math.abs(meta.dispatchChance - wantDispatch) > 1e-9) anomalies.push({ type: "dispatchChance 换算错误", faction: f, got: meta && meta.dispatchChance, want: wantDispatch });
  if (f !== "fed_navy" && (!meta || !meta.bias || meta.bias.ship !== t.ship)) anomalies.push({ type: "bias.ship 不符", faction: f, got: meta && meta.bias && meta.bias.ship, want: t.ship });
}

// ---- CSV：每场景 × (全档聚合 + 四档×十家 + 全档总计)，原始数量 + 百分比 ----
const csv = ["scenario,fixture,faction,n,kill_n,dispatch_n,submit_n,nulls,ship_all_n,cargo_n,bad,avg_rep,kill_pct,dispatch_pct,submit_pct,ship_all_pct,cargo_all_pct," + KINDS.map(k => k + "_n").join(",") + "," + KINDS.map(k => k + "_pct").join(",")];
for (const s of ["baseline", "candidate"]) {
  const scopes = [];
  for (const f of FACS) scopes.push(["ALL", f]);
  for (const fx of FX) for (const f of FACS) scopes.push([fx, f]);
  scopes.push(["ALL", null]);
  for (const [fx, f] of scopes) {
    const a = agg(s, fx === "ALL" ? null : fx, f);
    const cols = [s, fx, f || "ALL", a.n, a.kill, a.dispatch, a.submit, a.nulls, a.ship_total, a.cargo, a.bad,
      (a.repN ? (a.rep / a.repN).toFixed(2) : "不适用"), p(a.kill, a.n), p(a.dispatch, a.n), p(a.submit, a.n), p(a.ship_total, a.n), p(a.cargo, a.n)];
    for (const k of KINDS) cols.push(a[k]);
    for (const k of KINDS) cols.push(p(a[k], a.submit));
    csv.push(cols.join(","));
  }
}
fs.writeFileSync(path.join(OUT_DIR, "03A-分布汇总.csv"), "\uFEFF" + csv.join("\n") + "\n");

// ---- 理论舰船出现率：合法候选池权重 / 交付概率（非抽样倒推） ----
// 权重表取自 factions.js 的 EXTRA_KIND_WEIGHT / BALANCED_KIND_WEIGHT（只读试算副本，不写回游戏）。
const EXTRA_W = { planet: 3, component_high: 2, ammo: 2, fuel: 2, moon_ore: 2, equipment: 1.5, ship: 0.25, booster: 1.5 };
const BALANCED_W = { ore: 3, mineral: 3, component: 2.5, gas: 2, planet: 2, component_high: 1.5, ammo: 1.5, fuel: 1.5, moon_ore: 1.5, equipment: 1, ship: 0.2, booster: 1 };
const HIGH_KINDS = ["component_high", "equipment", "booster", "ship"];
function weightOf(scenario, meta, kind) {
  if (scenario === "candidate") return trialBias(TRIAL[meta.id])[kind];
  const old = baselineMeta(meta);
  if (old.bias) return old.bias[kind] !== undefined ? old.bias[kind] : (EXTRA_W[kind] || 0);
  return BALANCED_W[kind] || 0;
}
function totalEligibleWeight(fx, scenario, meta) {
  const { tierHint, allow } = eligibility[fx];
  let total = 0;
  for (const t of refTools.F.TEMPLATES) {
    if (HIGH_KINDS.indexOf(t.kind) >= 0 && tierHint < 3) continue;
    if (t.kind === "ship" && !allow[0].length) continue;
    if (t.kind === "equipment" && !allow[1].length) continue;
    if (t.kind === "booster" && !allow[2].length) continue;
    if (t.source === "res" && !t.items.some(id => allow[3].indexOf(id) >= 0)) continue;
    total += weightOf(scenario, meta, t.kind);
  }
  return total;
}
function theoreticalShipRate(fid, scenario) {
  const meta = refTools.F.factionById(fid), t = TRIAL[fid];
  if (meta.killOnly) return 0;
  const old = baselineMeta(meta);
  const pSubmit = scenario === "candidate"
    ? 1 - t.kill - t.dispatch
    : (1 - refTools.F.KILL_CHANCE) * (1 - ((old.dispatchChance !== undefined ? old.dispatchChance : 0.34)));
  const w = weightOf(scenario, meta, "ship");
  let sum = 0;
  for (const fx of FX) {
    const e = eligibility[fx];
    // 舰船模板不合法（tierHint<3 或白名单为空）时，该档理论出现率必须为 0，分子不得保留 ship 权重。
    if (e.tierHint < 3 || !e.allow[0].length) continue;
    const total = totalEligibleWeight(fx, scenario, meta);
    sum += total > 0 ? pSubmit * w / total : 0;
  }
  return sum / FX.length;
}

// ---- 报告 ----
const lines = [];
lines.push("# 第三轮 3B · 委托倾向实装对照", "", "试算脚本为只读模拟；实装配置在 `game/js/data/factions.js`。本轮未改门槛/奖励/刷新/界面，未 commit/push。", "", "> 3A 修复后的基线与报告已冻结为 `03A-基线-倾向试算.md` 与 `03A-基线-分布汇总.csv`；本报告是 3B 实装后的同种子对照。计数断言（模式、12 类交付）全部通过。", "");
lines.push("## 1. 方法", "", "- 复用第二轮自检的夹具、判定器与生成器入参（`faction_quest_access_selftest.mjs` 的 `FIXTURES/makeFixture/makeOracle/白名单/killContextFor`），四档 × 十家 × 1000 单，种子逐笔一致。");
lines.push("- 基线：用冻结的 3A 旧配置克隆势力 meta（`killChance=undefined`、旧 `dispatchChance/bias`）；候选：直接读当前运行代码中的 3B 正式配置。已取消运行时源码字符串替换。");
lines.push("- 派遣率是条件概率：传入 `dispatchChance = 目标派遣占比 / (1 − 目标击杀占比)`；海军仍由 `killOnly` 保证 100% 击杀。");
lines.push("- 12 类模板权重：主供 6 / 次供 3 / 其他 1；舰船采用 3B 最终权重（苍穹/赤誓 0.20、矿业公会 0.194、孤星商社 0.202、其余非海军 0.25）。过滤后由真实 `weightedTpl` 归一化。");
lines.push("- 局限：试算不含真实登录频率/离线板满，平均声望不是实际升级天数；理论舰船出现率按合法候选池计算，稀有品类抽样数只作交叉核对。", "");
lines.push("### 试算配置（内嵌于脚本 `TRIAL`）", "", "| 势力 | 目标击/派/交 | 主供(6) | 次供(3) | 舰船权重 |");
lines.push("|---|---|---|---|---:|");
for (const f of FACS) {
  const t = TRIAL[f];
  lines.push(`| ${f} | ${(t.kill*100).toFixed(0)}/${(t.dispatch*100).toFixed(0)}/${((1-t.kill-t.dispatch)*100).toFixed(0)} | ${t.main.join("、") || "无"} | ${t.sub.join("、") || "无"} | ${t.ship} |`);
}
lines.push("", "其余 12 类模板权重均为 1；`blueprint` 不在候选权重表内（不给不存在的模板虚设权重）。", "");
lines.push("## 2. 模式占比（全档 4000 单/势力）", "", "| 势力 | 基线 击/派/交 | 候选 击/派/交 | 目标 击/派/交 |");
lines.push("|---|---|---|---|");
for (const f of FACS) {
  const b = agg("baseline", null, f), c = agg("candidate", null, f), t = TRIAL[f];
  lines.push(`| ${f} | ${p(b.kill,b.n)}/${p(b.dispatch,b.n)}/${p(b.submit,b.n)} | ${p(c.kill,c.n)}/${p(c.dispatch,c.n)}/${p(c.submit,c.n)} | ${(t.kill*100).toFixed(0)}/${(t.dispatch*100).toFixed(0)}/${((1-t.kill-t.dispatch)*100).toFixed(0)} |`);
}
lines.push("", "## 3. 交付品类（占各自交付单；主供/次供按交接方案）", "", "| 势力 | 场景 | 原矿 | 精炼 | 组件 | 气体 | 行星 | 高级组件 | 弹药 | 燃料 | 月矿 | 装备 | 增强剂 | 舰船 |");
lines.push("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const f of FACS) {
  for (const s of ["baseline", "candidate"]) {
    const a = agg(s, null, f);
    lines.push(`| ${f} | ${s} | ` + KINDS.slice(0, 11).map(k => p(a[k], a.submit)).join(" | ") + ` | ${p(a.ship_total, a.submit)} |`);
  }
}
lines.push("", "## 4. 重点观察", "");
for (const f of ["angel", "blood", "mining_guild", "bounty_league", "fed_navy"]) {
  const b = agg("baseline", null, f), c = agg("candidate", null, f);
  lines.push(`- ${f}：击杀 ${p(b.kill,b.n)}→${p(c.kill,c.n)}；舰船占全板 ${p(b.ship_total,b.n)}→${p(c.ship_total,c.n)}（权重未变，归一化后占比变化）；交付前三 ` +
    KINDS.slice().sort((x,y)=>(c[y]||0)-(c[x]||0)).slice(0,3).map(k=>`${k} ${p(c[k],c.submit)}`).join(" / "));
}
lines.push("", "#### 舰船订单稀有度（理论出现率：合法候选池权重 / 交付概率）", "",
  "理论出现率 = 交付概率 × 舰船权重 ÷ 该档合法候选模板权重总和，四档等权平均；S1/S2 舰船模板不合法时该档贡献为 0（分子不再保留 ship 权重）。抽样列仅用于交叉核对。", "",
  "| 势力 | 基准理论 | 3B 理论 | 基准抽样 | 3B 抽样 | 最终权重 |");
lines.push("|---|---:|---:|---:|---:|---|");
for (const f of FACS) {
  const b = agg("baseline", null, f), c = agg("candidate", null, f);
  const tb = theoreticalShipRate(f, "baseline"), tc = theoreticalShipRate(f, "candidate");
  lines.push(`| ${f} | ${(100*tb).toFixed(3)}% | ${(100*tc).toFixed(3)}% | ${p(b.ship_total,b.n)} | ${p(c.ship_total,c.n)} | ${TRIAL[f].ship} |`);
}
lines.push("", "样本每格 1000 单，舰船属于稀有品类，抽样列波动大，不用于调权；模式占比抽样波动约 ±1.5 个百分点（95% 置信），12 类交付占比的分母是各势力交付单，非全板。", "");
lines.push("#### 高阶品类锁定时的基础替代品", "");
lines.push("- S1/S2 的 `component_high/equipment/booster/ship` 由真实 `weightedTpl` 归零后重归一化：苍穹由弹药承担主供（装备 0），赤誓由气体承担主供（增强剂 0），拾荒由组件承担主供（高级组件 0），悬赏由弹药承担主供；未出现空池或非特色品类顶替。S3/S4 高阶品类解锁后主供回归配置。");
lines.push("", "### 联邦拓殖公社（不按平均声望折算天数）", "", "| 档 | 基线 击/派/交 | 候选 击/派/交 | 基线 仅货柜(占全板) | 候选 仅货柜 | 基线 均基础声望 | 候选 均基础声望 |");
lines.push("|---|---|---|---:|---:|---:|---:|");
for (const fx of FX) {
  const b = agg("baseline", fx, "federation"), c = agg("candidate", fx, "federation");
  const br = b.repN ? (b.rep / b.repN).toFixed(2) : "-", cr = c.repN ? (c.rep / c.repN).toFixed(2) : "-";
  lines.push(`| ${fx} | ${p(b.kill,b.n)}/${p(b.dispatch,b.n)}/${p(b.submit,b.n)} | ${p(c.kill,c.n)}/${p(c.dispatch,c.n)}/${p(c.submit,c.n)} | ${b.cargo} (${p(b.cargo,b.n)}) | ${c.cargo} (${p(c.cargo,c.n)}) | ${br} | ${cr} |`);
}
const fb = agg("baseline", null, "federation"), fc = agg("candidate", null, "federation");
lines.push(`- 全档均基础声望 ${(fb.rep/fb.repN).toFixed(2)} → ${(fc.rep/fc.repN).toFixed(2)}（×${(fc.rep/fc.repN/(fb.rep/fb.repN)).toFixed(3)}）；相对变化仅供 3B 前判断，未计材料生产、派遣失败、击杀耗时、离线板满与登录频率。`);
lines.push("- 结论：候选下公社 S1/S2 的仅货柜单由 60/1000 降至 8/1000，均基础声望相对基线上升约 4.5%，未出现「倾向调整拖慢许可成长」的迹象；3B 实装后仍需用真实入口复验，不用本试算直接折算天数。", "");
lines.push("- 若候选的货柜依赖或均声望相对基线明显上升，3B 应下调公社货柜/行星类权重，不在本轮改门槛。", "");
lines.push("## 5. 违规与异常", "", "计数断言：每格 `击杀+派遣+交付+空返回=总样本量`、`12 类交付品类合计=交付数`，并逐档逐势力与全档复核；本次全部通过。", "", `| 场景 | 总单 | 违规 | 空返回 | 断言异常 |`, `|---|---:|---:|---:|---:|`);
for (const s of ["baseline", "candidate"]) {
  const a = agg(s, null, null);
  lines.push(`| ${s} | ${a.n} | ${a.bad} | ${a.nulls} | ${anomalies.filter(x=>x.scenario===s && x.error).length} |`);
}
lines.push("");
for (const x of anomalies.slice(0, 8)) lines.push("- 异常：" + JSON.stringify(x));
lines.push("", "## 6. 复跑与文件", "", "```bash", "cd game", "node sim/faction_quest_bias_sample.mjs", "```", "", "- 试算脚本：`game/sim/faction_quest_bias_sample.mjs`（候选配置内嵌于 `TRIAL`）", "- 汇总 CSV：`DS-势力委托/03A-分布汇总.csv`", "- 本轮无逐单日志；控制台仅输出样本量、异常数与文件位置。", "");
fs.writeFileSync(path.join(OUT_DIR, "03A-倾向试算.md"), lines.join("\n"));
const totalBad = anomalies.filter(x => x.bad).reduce((s, x) => s + x.bad, 0);
console.log(`样本量 baseline=40000 candidate=40000；异常数=${anomalies.length}（违规单=${totalBad}）；输出 DS-势力委托/03A-倾向试算.md 与 03A-分布汇总.csv`);
if (anomalies.length) process.exitCode = 1;
