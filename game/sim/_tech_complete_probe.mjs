// 探针：1 代主树补完（2026-11-30 A 方案第一批）
// 覆盖：14 节点数据完整性 / 1 代时长公式逐值 / 12 乘区加法汇总 / 6 条引擎路径接线。
import fs from "fs";
import vm from "vm";
import path from "path";

const ROOT = path.resolve("D:/深空星疆：商业与战争/game");
const files = [
  "js/core/rng.js", "js/core/codec.js", "js/core/equip-instances.js", "js/core/ammo-stacks.js", "js/core/store.js", "js/engine/rig-resonance.js",
  "js/core/save-envelope.js", "js/core/cloud-save-contract.js",
  "js/core/cloud-providers.js", "js/core/cloud-save-service.js", "js/core/persistence.js",
  "js/data/resources.js", "js/data/starmap.js", "js/data/planets.js", "js/data/ships.js", "js/data/recipes.js",
  "js/data/raids.js", "js/data/pirates.js", "js/data/equipment.js", "js/data/factions.js", "js/data/names.js",
  "js/data/tech.js", "js/engine/tech.js",
  "js/engine/state.js", "js/engine/recruit.js", "js/engine/dispatch.js", "js/engine/base.js",
  "js/engine/npc.js", "js/engine/booster.js", "js/engine/mastery.js",
  "js/engine/production.js", "js/engine/faction.js", "js/engine/combat.js", "js/engine/logistics.js",
  "js/narrative/events.js", "js/engine/settle.js", "js/engine/sites.js",
  "js/data/archaeology.js", "js/data/archaeology-content.js", "js/engine/archaeology.js",
  "js/lib/eveidle/host-stubs.js", "js/lib/eveidle/data/boosters.js",
];
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine } = sandbox.NSK;
const Tech = Engine.Tech, Settle = Engine.Settle, Combat = Engine.Combat, Sites = Engine.Sites;

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; fails.push(name); console.log("  FAIL  " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 1e-9 : eps); }
function state0() {
  const st = Engine.State.defaultState(Date.now(), Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  return st;
}

console.log("== 1 代主树补完探针 ==");

// ---------- ① 14 节点数据 ----------
console.log("[① 14 节点数据完整性]");
const NEW = {
  syseng: ["allMining", 1, 0.02], matsci: ["allMfg", 1, 0.02],
  dataan: ["allWeapon", 1, 0.02], autocon: ["archEff", 1, 0.02],
  combat_theory: ["combatExp", 5, 0.012], firectrl: ["weaponDmg", 5, 0.006],
  defense_engineering: ["tierHp", 5, 0.006], battlefield_repair: ["repair", 5, 0.012],
  mining_all: ["mining", 5, 0.012], prod_all: ["shipComp", 5, 0.012],
  reclaim: ["reclaim", 5, 0.01], englog: ["build", 5, 0.018],
  planind: ["planProd", 5, 0.018], planauto: [null, 1, 0],
};
// 战斗专精 7 节点单独一组：用独立 state 测，避免污染上面 14 节点的既有断言。
const SPECIAL = [
  ["laser_spec", "laserDmg"], ["missile_spec", "missileDmg"], ["proj_spec", "projDmg"],
  ["shield_spec", "shield"], ["armor_spec", "armor"], ["structure_spec", "structure"],
  ["tactical", "tactical"],
];
const SPEC_SEC = [2417.3, 7251.89, 21755.66, 65266.98, 195800.93];
for (const id in NEW) {
  const n = Data.Tech.byId(id);
  const [key, lv, val] = NEW[id];
  ok("节点 " + id + " 存在且满级=" + lv, !!n && n.maxLevel === lv, n && n.maxLevel);
  if (key) ok("节点 " + id + " 含 bonus." + key + "=" + val, !!n && n.bonus && near(n.bonus[key], val, 1e-9), n && n.bonus);
}
ok("非发明线 57 节点（主线 49 + 外交 6 + 拆分）", Data.Tech.all().filter(n => Data.Tech.lineOf(n) !== "invention").length === 57);
for (const [id, key] of SPECIAL) {
  const n = Data.Tech.byId(id);
  ok("专精节点 " + id + " 存在/满级5/bonus." + key, !!n && n.maxLevel === 5
    && !!n.bonus && near(n.bonus[key], id === "tactical" ? 0.003 : 0.012, 1e-9), n && n.bonus);
}
ok("专精节点时长逐值照 1 代 rank1.1", SPECIAL.every(([id]) => {
  const n = Data.Tech.byId(id);
  return !!n && !!n.secByLevel && n.secByLevel.length === 5 && n.secByLevel.every((v, i) => near(v, SPEC_SEC[i], 0.02));
}));
ok("基础线 3 节点且都在第 0 层", ["syseng", "matsci", "dataan"].every(id => {
  const n = Data.Tech.byId(id);
  return !!n && Data.Tech.lineOf(n) === "foundation" && Data.Tech.tierOf(n, {}) === 0;
}));
// autocon 的 cat 仍是 foundation，但 2026-12-04 起显式归考古线（LINE_OVERRIDE），故不在上一条里
ok("autocon 归考古线", Data.Tech.lineOf(Data.Tech.byId("autocon")) === "explore");

// ---------- ② 1 代时长公式 ----------
  ok("前置链：第一批节点按 1 代映射回填（6 条抽查）", (() => {
    const req = (id) => {
      const n = Data.Tech.byId(id);
      return (n && n.requires) ? n.requires.map(x => x.id + "@" + x.level).sort().join(",") : "";
    };
    return req("combat_theory") === "matsci@1,syseng@1"
      && req("firectrl") === "combat_theory@2"
      && req("reclaim") === "manu_1@2,smelt_1@3"
      && req("planauto") === "autocon@1,planfin@5,planind@5"
      && req("planfin") === "dataan@1"
      && req("signal") === "dataan@1";
  })());

console.log("[② 1 代时长曲线]");
// 1 代 sec(n)=2197.541×rank×3^(n-1)；rank 0.6=1318.52 / 0.9=1977.79 / 1.0=2197.54 / 1.1=2417.30
const DUR = {
  syseng: [1318.52], combat_theory: [2417.3, 7251.89, 21755.66, 65266.98, 195800.93],
  mining_all: [2197.54, 6592.62, 19777.87, 59333.62, 178000.85],
  englog: [1977.79, 5933.36, 17800.08, 53400.25, 160200.76], planauto: [5493.85],
};
for (const id in DUR) {
  const n = Data.Tech.byId(id);
  ok(id + " secByLevel 逐值照 1 代", !!n && !!n.secByLevel && n.secByLevel.length === DUR[id].length
    && n.secByLevel.every((v, i) => near(v, DUR[id][i], 0.02)), n && n.secByLevel);
}
ok("secOf 逐级取时长：combat_theory L5 = 195800.93", near(Tech.secOf(Data.Tech.byId("combat_theory"), 5), 195800.93, 0.02));
ok("secOf 逐级取时长：smelt_1 L1 = 2197.54（1 代 rank 1.0）", near(Tech.secOf(Data.Tech.byId("smelt_1"), 1), 2197.5413310724884, 0.02));
// 标量 sec 兼容（2026-12-04：数据层已不再手写 sec，改由 1 代公式生成，
//   故这里用合成节点验证 secOf 的标量兜底分支本身，不再依赖具体节点）
ok("secOf 兼容标量 sec（无 secByLevel 时各级同长）", near(Tech.secOf({ sec: 1800 }, 3), 1800, 0.01));

// ---------- ③ 12 乘区加法汇总 ----------
console.log("[③ 12 乘区加法汇总]");
{
  const st = state0();
  // 全 0 时全为 1（0 加成）
  ok("allMiningMult 基线=1", near(Tech.allMiningMult(st), 1));
  ok("allWeaponMult 基线=1", near(Tech.allWeaponMult(st), 1));
  ok("bonusSum 纯加法：手动置 4 节点等级后汇总", (() => {
    st.tech.levels = st.tech.levels || {};
    st.tech.levels.syseng = 1; st.tech.levels.mining_all = 3;
    // syseng +2% + mining_all 的 mining/gas 两键各 3×1.2%=7.2% → 1.092
    return near(Tech.allMiningMult(st), 1 + 0.02 + 0.036 + 0.036, 1e-9);
  })(), Tech.allMiningMult(st));

  st.tech.levels.dataan = 1; st.tech.levels.firectrl = 2;
  ok("allWeaponMult = 1 + 2% + 2×0.6% = 1.032", near(Tech.allWeaponMult(st), 1.032, 1e-9), Tech.allWeaponMult(st));
  st.tech.levels.combat_theory = 5;
  ok("combatExpMult = 1 + 5×1.2% = 1.06", near(Tech.combatExpMult(st), 1.06, 1e-9), Tech.combatExpMult(st));
  st.tech.levels.defense_engineering = 4;
  ok("tierHpMult = 1 + 4×0.6% = 1.024", near(Tech.tierHpMult(st), 1.024, 1e-9), Tech.tierHpMult(st));
  st.tech.levels.battlefield_repair = 3;
  ok("repairMult = 1 + 3×1.2% = 1.036", near(Tech.repairMult(st), 1.036, 1e-9), Tech.repairMult(st));
  st.tech.levels.reclaim = 5;
  ok("reclaimBonus = 5×1% = 0.05", near(Tech.reclaimBonus(st), 0.05, 1e-9), Tech.reclaimBonus(st));
  st.tech.levels.englog = 5;
  ok("buildSpeedFactor = 1 - 5×1.8% = 0.91", near(Tech.buildSpeedFactor(st), 0.91, 1e-9), Tech.buildSpeedFactor(st));
  st.tech.levels.planind = 3;
  ok("planProdMult = 1 + 3×1.8% = 1.054", near(Tech.planProdMult(st), 1.054, 1e-9), Tech.planProdMult(st));
  st.tech.levels.matsci = 1; st.tech.levels.prod_all = 2;
  ok("allMfgMult = 1 + 2% + 2×(1.2%×3键) = 1.092", near(Tech.allMfgMult(st), 1.092, 1e-9), Tech.allMfgMult(st));

  ok("autoRenewUnlocked 未研究 planauto = false", !Tech.autoRenewUnlocked(st));
  st.tech.levels.planauto = 1;
  ok("autoRenewUnlocked 研究后 = true", Tech.autoRenewUnlocked(st));
}

// ---------- ④ 引擎接线 smoke：置全节点满级，关键函数值变化 ----------
console.log("[④ 引擎接线]");
{
  const s0 = state0();
  const s1 = state0();
  for (const id in NEW) { s1.tech.levels = s1.tech.levels || {}; s1.tech.levels[id] = NEW[id][1]; }

  ok("战斗伤害：allWeapon+weaponDmg 满级 → dps ×1.05", (() => {
    const m = {
      id: "m_scan", name: "测试", shipId: "rookie_corvette", destroyed: false,
      enhancementLevel: 0, skills: { laser: 1000 }, fitted: { high: ["t1_small_laser"], mid: [], low: [], rig: [] },
    };
    // 钉死同一成员，只切 state；满级 dataan(2%) + firectrl(5×0.6%=3%) = ×1.05
    const d0 = Combat.scanFit(m, 20, false, null, s0);
    const d1 = Combat.scanFit(m, 20, false, null, s1);
    const sum = f => Object.values(f.dpsByType).reduce((a, b) => a + b, 0);
    return near(sum(d1) / sum(d0), 1.05, 1e-6);
  })());
  ok("行星产率：planind 满级 → ×1.09", (() => {
    // 找一个有行星体的星系，部署装置后只切 state 对比 rateOf（5×1.8%=9%）
    let node = null, body = null;
    for (const n of s0.starMap.nodes) {
      const b = (n.bodies || []).find(x => x.kind === "planet");
      if (b) { node = n; body = b; break; }
    }
    if (!node || !body) return false;
    s0.base.nodeId = node.id; s1.base.nodeId = node.id;
    s0.res.credits = 1e6; s0.res.fe_alloy = 1e4;
    s1.res.credits = 1e6; s1.res.fe_alloy = 1e4;
    if (!Sites.deploy(s0, node.id, body.id).ok) return false;
    if (!Sites.deploy(s1, node.id, body.id).ok) return false;
    return near(Sites.rateOf(s1, body.id) / Sites.rateOf(s0, body.id), 1.09, 1e-6);
  })());
  // 1 代口径：rate = min(1, 0.35 + 0.002×(冶炼等级−1) + reclaim科研)；产出侧 smeltYield 不得串入。
  ok("回收率：冶炼 Lv1 无科研 = 0.35", (() => {
    const P = Engine.Production, s = state0();
    s.members = [{ id: "m_ref", skills: { refine: 0 } }];
    return near(P.recoverRate(s), 0.35, 1e-9);
  })());
  ok("回收率：冶炼 Lv1 + reclaim 5 级 = 0.40", (() => {
    const P = Engine.Production, s = state0();
    s.members = [{ id: "m_ref", skills: { refine: 0 } }];
    s.tech.levels = s.tech.levels || {}; s.tech.levels.reclaim = 5;
    return near(P.recoverRate(s), 0.40, 1e-9);
  })());
  ok("回收率：smelt_1 满级不串入回收侧（仍 0.35）", (() => {
    const P = Engine.Production, s = state0();
    s.members = [{ id: "m_ref", skills: { refine: 0 } }];
    s.tech.levels = s.tech.levels || {}; s.tech.levels.smelt_1 = 3;
    return near(P.recoverRate(s), 0.35, 1e-9);
  })());
  ok("回收率：冶炼满级封顶 1.00", (() => {
    const P = Engine.Production, s = state0();
    s.members = [{ id: "m_ref", skills: { refine: 1e300 } }];
    return near(P.recoverRate(s), 1.0, 1e-9);
  })());
  ok("回收率：基线未封顶 + reclaim 5 级 → 统一封顶 1.00", (() => {
    const P = Engine.Production, s = state0();
    // 1.1^324 → levelOf=325 → 基线 0.35+0.002×324 = 0.998；+0.05 后统一钳到 1
    s.members = [{ id: "m_ref", skills: { refine: 1000 * (Math.pow(1.1, 324) - 1) + 1 } }];
    s.tech.levels = s.tech.levels || {}; s.tech.levels.reclaim = 5;
    return near(P.recoverRate(s), 1.0, 1e-9);
  })());
  // 考古/后勤真实路径：必须调引擎导出的消费函数，不能只调科技模块自己的汇总访问器，
  // 否则就是 reclaim 那种「汇总全绿、引擎里没接线」的假验证。
  const Arch = Engine.Archaeology;
  ok("考古效率：arch 满级 → archResearchMult ×1.06", (() => {
    const s = state0();
    s.tech.levels = s.tech.levels || {}; s.tech.levels.arch = 5;
    return near(Arch.archResearchMult(s), 1.06, 1e-9);
  })());
  ok("考古成功率：signal 满级 → successBonus = 0.03", (() => {
    const s = state0();
    s.tech.levels = s.tech.levels || {}; s.tech.levels.signal = 5;
    return near(Arch.successBonus(s), 0.03, 1e-9);
  })());
  ok("反冲减免：backlash 满级 → 0.06", (() => {
    const s = state0();
    s.tech.levels = s.tech.levels || {}; s.tech.levels.backlash = 5;
    return near(Arch.backlashReduction(s), 0.06, 1e-9);
  })());
  ok("考古经验：dataarch 满级 → archExpMult ×1.06", (() => {
    const s = state0();
    s.tech.levels = s.tech.levels || {}; s.tech.levels.dataarch = 5;
    return near(Arch.archExpMult(s), 1.06, 1e-9);
  })());
  ok("探针节省：probe 满级 → 每周期省 0.06 支", (() => {
    const s = state0();
    s.tech.levels = s.tech.levels || {}; s.tech.levels.probe = 5;
    return near(Arch.probeCostState(s).reduction, 0.06, 1e-9);
  })());
  ok("行星维护费：planfin 满级 → renewCostOf 下降", (() => {
    let node = null, body = null;
    for (const n of s0.starMap.nodes) {
      const b = (n.bodies || []).find(x => x.kind === "planet");
      if (b) { node = n; body = b; break; }
    }
    if (!node || !body) return false;
    const a = state0(), b = state0();
    a.base.nodeId = b.base.nodeId = node.id;
    a.res.credits = b.res.credits = 1e6; a.res.fe_alloy = b.res.fe_alloy = 1e4;
    const da = Sites.deploy(a, node.id, body.id), db = Sites.deploy(b, node.id, body.id);
    if (!da.ok || !db.ok) return false;
    b.tech.levels = b.tech.levels || {}; b.tech.levels.planfin = 5;
    const c0 = Sites.renewCostOf(a, body.id), c1 = Sites.renewCostOf(b, body.id);
    return c0 > 0 && c1 < c0;   // c0>0 防止 Data.Planets 未加载时「两边都是 0」假绿/假红
  })());
  ok("战场维修：battlefield_repair 满级 → scanFit.repair ×1.06", (() => {
    const m = {
      id: "m_rep", name: "测试", shipId: "rookie_corvette", destroyed: false,
      enhancementLevel: 0, skills: { laser: 1000 }, fitted: { high: ["t1_small_laser"], mid: [], low: ["t1_armor_repairer"], rig: [] },
    };
    const r0 = Combat.scanFit(m, 20, false, null, s0).repair;
    const r1 = Combat.scanFit(m, 20, false, null, s1).repair;
    return r0 > 0 && near(r1 / r0, 1.06, 1e-9);
  })());
  ok("科研三围容量：tierHp 满级 → 三层各 ×1.03（技能乘区独立）", (() => {
    return ["shield", "armor", "structure"].every(layer =>
      near(Tech.researchHpMult(s1, layer) / Tech.researchHpMult(s0, layer), 1.03, 1e-9));
  })());
  ok("技能乘区不再吃 tierHp（1 代 priority20/60 独立）", (() => {
    const m = s0.members[0];
    return near(Settle.defenseCapBonus(m, s0), Settle.defenseCapBonus(m, s1), 1e-12);
  })());

  // —— 7 个战斗专精节点的引擎路径（独立 state，互不污染）——
  const sL = state0(); sL.tech.levels.laser_spec = 5;
  const sSh = state0(); sSh.tech.levels.shield_spec = 5;
  const sT = state0(); sT.tech.levels.tactical = 5;
  const mk = (wp) => ({
    id: "m_spec", name: "测试", shipId: "rookie_corvette", destroyed: false,
    enhancementLevel: 0, skills: {}, fitted: { high: [wp], mid: [], low: [], rig: [] },
  });
  ok("分武器伤害：激光专精只进激光组", (() => {
    return near(Tech.researchWeaponMult(sL, "laser"), 1.06, 1e-9)
      && near(Tech.researchWeaponMult(sL, "missile"), 1, 1e-9);
  })());
  ok("真实 DPS：激光专精 ×1.06、导弹武器不受影响", (() => {
    const laser = mk("t1_small_laser"), missile = mk("t1_light_missile_launcher");
    const l0 = Combat.scanFit(laser, 20, false, null, s0).dpsByType.laser;
    const l1 = Combat.scanFit(laser, 20, false, null, sL).dpsByType.laser;
    const m0 = Combat.scanFit(missile, 20, false, null, s0).dpsByType.missile;
    const m1 = Combat.scanFit(missile, 20, false, null, sL).dpsByType.missile;
    return l0 > 0 && m0 > 0 && near(l1 / l0, 1.06, 1e-9) && near(m1 / m0, 1, 1e-9);
  })());
  ok("分三围容量：护盾专精只加护盾层", (() => {
    const m = s0.members[0];
    const a = Data.Ships.maxHpOf(m, s0), b = Data.Ships.maxHpOf(m, sSh);
    return near(b.shield / a.shield, 1.06, 1e-9)
      && near(b.armor / a.armor, 1, 1e-9) && near(b.structure / a.structure, 1, 1e-9);
  })());
  ok("综合战术：同一加成同时进伤害与三层容量", (() => {
    const w = Tech.researchWeaponMult(sT, "laser") / Tech.researchWeaponMult(s0, "laser");
    const h = ["shield", "armor", "structure"].map(layer =>
      Tech.researchHpMult(sT, layer) / Tech.researchHpMult(s0, layer));
    return near(w, 1.015, 1e-9) && h.every(v => near(v, 1.015, 1e-9));
  })());
  ok("存档版本印：schemaVersion 默认 1，旧档幂等补齐", (() => {
    const a = state0(), b = state0();
    if (a.tech.schemaVersion !== 1) return false;
    delete b.tech.schemaVersion;
    return Tech.ensure(b).schemaVersion === 1;
  })());
}

// ---------- ⑤ 四条真实路径断言（汇总层绿 ≠ 引擎真消费）----------
console.log("[⑤ 采矿/制造/建造/战斗经验真实路径]");
{
  const P = Engine.Production;
  // ⚠️ defaultState 的 rngSeed = Math.random，两次 state0() 会生成**不同星图**（丰度不同）。
  // 所以这里先快照一份，所有分支深拷贝同一份星图，只切科技等级 —— 否则比值会被丰度差污染。
  const BASE_JSON = JSON.stringify(state0());
  // 采矿/采气：调真正的 settle，比较同成员同天体只切科研等级的资源增量。
  // 矿石在 belt 的 abundance，气体在 kind:"gas" 的 body，必须传 bodyId 才会走采气分支。
  function minedDelta(levels, oreId) {
    const s = JSON.parse(BASE_JSON);
    const isGas = oreId === "crude_fullerene";
    let node = null, body = null;
    for (const n of s.starMap.nodes) {
      const b = (n.bodies || []).find(x => x.kind === (isGas ? "gas" : "belt") && (x.abundance || {})[oreId] > 0);
      if (b) { node = n; body = b; break; }
    }
    if (!node || !body) return null;
    const m = s.members[0];
    s.members = [m];   // 清掉其他成员的物流/增强剂/植入体干扰
    m.skills = { [isGas ? "gas" : "mining"]: 0 };
    m.mods = {};
    m.fitted = { high: [], mid: [], low: [], rig: [] };
    m.shipId = "rookie_corvette";
    m.assignment = { type: "mine", nodeId: node.id, bodyId: body.id, oreId: oreId };
    s.base.nodeId = node.id;
    s.lastSeen = 1000000;
    s.tech.levels = Object.assign({}, levels);
    const before = s.res[oreId] || 0;
    Settle.settle(s, 1000000 + 60000);
    return (s.res[oreId] || 0) - before;
  }
  // 三级科技看**增量比**，对基线里的固定产出（月矿/伴生等不进乘区的量）免疫：
  //   M0=1（无科技）→ M1=1.02（syseng only）→ M2=1.14（+ mining_all 满级）
  //   (out2−out1)/(out1−out0) 必须 = (1.14−1.02)/(1.02−1) = 6
  const LV0 = {}, LV1 = { syseng: 1 }, LV2 = { syseng: 1, mining_all: 5 };
  const incRatio = (oreId) => {
    const a = minedDelta(LV0, oreId), b = minedDelta(LV1, oreId), c = minedDelta(LV2, oreId);
    return { a, b, c, ratio: (c - b) / (b - a) };
  };
  const oreR = incRatio("fe_ore");
  ok("真实采矿：科技乘区传导 → 增量比 (1.14−1.02)/(1.02−1)=6", oreR.a > 0 && near(oreR.ratio, 6, 1e-6), oreR);
  const gasR = incRatio("crude_fullerene");
  ok("真实采气：同一乘区 → 增量比 6", gasR.a > 0 && near(gasR.ratio, 6, 1e-6), gasR);

  // 通用制造：无人驻舱 ×1.4，100s 工期等效 140s；卡在 130s，无科技不完成、满科技完成。
  function mfgFinished(techOn) {
    const s = state0();
    s.members = [];   // 钉死驻舱/增强剂/植入体，避免随机招募影响阈值
    if (techOn) { s.tech.levels.matsci = 1; s.tech.levels.prod_all = 5; }
    const now = 1000000;
    s.base.industry.manufactureQueue = [{
      out: "fe_alloy", qty: 1, dur: 100, startedAt: now - 130000, done: 0, repeat: 1, in: {},
    }];
    return P.processQueue(s, "manufacture", now, 1).length > 0;
  }
  ok("真实制造：allMfg 满级 → 130s 未完队列本帧完成", !mfgFinished(false) && mfgFinished(true));

  // 建造：englog 满级 buildF=0.91；100s 工期卡在 95s。
  function buildFinished(techOn) {
    const s = state0();
    s.members = [];
    if (techOn) s.tech.levels.englog = 5;
    const now = 1000000;
    s.base.industry.buildQueue = [{ shipId: "rookie_corvette", dur: 100, startedAt: now - 95000, done: 0, repeat: 1 }];
    const before = s.ships.length;
    P.processBuildQueue(s, now);
    return s.ships.length > before;
  }
  ok("真实建造：englog 满级 → 95s 未完工期本帧完工", !buildFinished(false) && buildFinished(true));

  // 战斗经验：grantCombatSkillXp 刚加进 settle 导出，这里直接调真实发放路径。
  function combatXp(techOn) {
    const s = state0();
    if (techOn) s.tech.levels.combat_theory = 5;
    // XP_RATE 的真键是 combatLaser（不是 laser），writing laser 会被 grantBatchXp 当无效键丢掉。
    const m = { id: "m_x", mods: {}, fitted: {}, skills: { combatLaser: 0 }, destroyed: false };
    const ledger = { fightSec: 100, combatants: [{ id: "m_x", keys: ["combatLaser"] }], fuelPerVolley: 0, damage: 0 };
    Settle.grantCombatSkillXp(s, ledger, { m_x: m }, 1, null, 1);
    return m.skills.combatLaser;
  }
  const xp0 = combatXp(false), xp1 = combatXp(true);
  ok("真实战斗经验：combat_theory 满级 → 技能 XP ×1.06", xp0 > 0 && near(xp1 / xp0, 1.06, 1e-9), { xp0, xp1 });
}

console.log("== 汇总 ==");
console.log("PASS " + pass + " / FAIL " + fail);
if (fail) { console.log("失败项：" + fails.join(", ")); process.exit(1); }
