// 常规委托可达性核查（第 1 轮，2026-12-16）
// 范围：四档成长阶段 × 十家委托势力 × 每档每势力 ≥1000 单；另跑自动补单 refreshFactions /
//       手动刷新 rerollFaction 两条真实入口、静默集群零委托、海军实际战斗跑到领取、
//       高技能低许可定向档、缺蓝图/缺舱段/空池兜底。
// 运行：cd game && node sim/faction_quest_access_selftest.mjs
// 说明：
//   · 加载 index.html 里全部非 UI 脚本（与游戏同一执行顺序）；不修改任何游戏逻辑/数据。
//   · 判定器独立于生成器白名单：直接从开放星域节点/天体/敌人 band/配方/装备与舰船门禁重算，
//     再与「生成器实际产出」对照。真实违规 → 明确失败并返回非零；环境/脚本异常单独报错。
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
sandbox.localStorage = {
  getItem: k => (k in storage ? storage[k] : null),
  setItem: (k, v) => { storage[k] = String(v); },
  removeItem: k => { delete storage[k]; },
  key: i => Object.keys(storage)[i] ?? null,
  get length() { return Object.keys(storage).length; },
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const F = Data.Factions, EF = Engine.Faction, Settle = Engine.Settle;
const Prod = Engine.Production, Booster = Engine.Booster, Ships = Data.Ships, Equip = Data.Equipment;
const T0 = Date.UTC(2026, 11, 16, 2, 0, 0); // 2026-12-16 10:00 UTC+8
const SKILLS = ["mining", "gas", "archaeology", "combatLaser", "combatTurret", "missile", "defense", "refine", "manufacture", "research", "capacitor", "piloting"];
const QUEST_GIVERS = F.FACTIONS.filter(f => f.questGiver !== false);

function xpForLevel(L) {
  if (!(L > 1)) return 0;
  return Math.ceil(1000 * (Math.pow(1.1, L - 1) - 1)) + 2;
}
function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function repOf(st, fid) { const f = (st.factions || []).find(x => x.id === fid); return f ? Number(f.rep) || 0 : 0; }
function bestSkillLv(st) {
  let best = 1;
  for (const m of (st.members || [])) {
    if (m.destroyed) continue;
    for (const k of SKILLS) { const lv = Settle.levelOf(m.skills && m.skills[k] || 0); if (lv > best) best = lv; }
  }
  return best;
}

// ---------------------------------------------------------------
// 四档夹具 + 高技能低许可定向档
// ---------------------------------------------------------------
const FREE_BP = (Equip.FREE_BLUEPRINT_KEYS || []).slice();
const NEUTRAL_SHIPS = ["rifter", "kestrel", "atron", "miner_frigate", "gas_frigate"];
const FIXTURES = [
  {
    id: "S1", label: "新档", seed: 0x51A10001, bodyLevel: 0, skillLv: 1, shipId: "rookie_corvette",
    low: false, deep: false,
    rep: {}, repDefault: 0,
    blueprints: FREE_BP.slice(),
  },
  {
    id: "S2", label: "边境未开低安", seed: 0x51A20002, bodyLevel: 1, skillLv: 30, shipId: "dawnlight",
    low: false, deep: false,
    rep: { federation: 700, angel: 300, blood: 300, sansha: 0 }, repDefault: 150,
    // 中立舰蓝图 + 1 张声望 600 的装备蓝图（货柜掉落/声望回落后仍持有 → 触发 requiresRel 漏检）
    blueprints: FREE_BP.concat(NEUTRAL_SHIPS, ["equipment:angel_mining_laser_outpost"]),
  },
  {
    id: "S3", label: "已开低安未开 0.0", seed: 0x51A30003, bodyLevel: 2, skillLv: 55, shipId: "sunlance",
    low: true, deep: false,
    rep: { federation: 4200, angel: 1200, blood: 1200, sansha: 0 }, repDefault: 800,
    blueprints: FREE_BP.concat(NEUTRAL_SHIPS, ["dawnbreaker", "crimson_bastion"],
      ["equipment:angel_mining_laser", "equipment:alliance_drone_link"]),
  },
  {
    id: "S4", label: "已开 0.0", seed: 0x51A40004, bodyLevel: 3, skillLv: 75, shipId: "firmament",
    low: true, deep: true,
    rep: { federation: 13000, angel: 4000, blood: 4000, sansha: 0 }, repDefault: 2000,
    blueprints: FREE_BP.concat(NEUTRAL_SHIPS,
      ["gale", "thunder", "dawnbreaker", "starcrown", "bloodthorn", "crimson", "crimson_bastion", "eternal_fortress"],
      ["equipment:angel_mining_laser", "equipment:alliance_drone_link", "equipment:blood_gas_harvester_iron"]),
  },
];
// 定向：高技能/高舰级/核心 Lv3，但未开低安许可（S1 星图）。检验「高技能低许可」下的出单
const FIX_H = {
  id: "H", label: "高技能低许可（未开低安·核心Lv3·战列）", seed: 0x51A50005, bodyLevel: 2, skillLv: 75, shipId: "sunlance",
  low: false, deep: false,
  rep: { federation: 4200, angel: 1200, blood: 1200, sansha: 0 }, repDefault: 800,
  blueprints: FREE_BP.concat(NEUTRAL_SHIPS, ["dawnbreaker", "crimson_bastion"],
    ["equipment:angel_mining_laser", "equipment:alliance_drone_link"]),
};

function makeFixture(cfg) {
  const st = Engine.State.defaultState(T0, Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  st.rngSeed = cfg.seed;
  st.base.bodyLevel = cfg.bodyLevel;
  // 技能
  const xp = xpForLevel(cfg.skillLv);
  for (const m of st.members) for (const k of SKILLS) m.skills[k] = cfg.skillLv > 1 ? xp : (m.skills[k] || 0);
  // 势力声望 / 任务板清空（后续由真实入口 refreshFactions 重填）
  for (const f of st.factions) {
    f.rep = Object.prototype.hasOwnProperty.call(cfg.rep, f.id) ? cfg.rep[f.id] : cfg.repDefault;
    f.lastMissionAt = 0; f.quests = []; f.refreshCount = 0;
  }
  // 蓝图
  st.ownedBlueprints = cfg.blueprints.slice();
  // 许可（走真实 raw/sync 结构）
  st.frontierPermit = { v: 2, accepted: !!cfg.low, currentStep: cfg.low ? 5 : 0, boostersDelivered: false, feePaid: false, unlocked: !!cfg.low };
  st.deepSpacePermit = { v: 3, accepted: !!cfg.deep, step: cfg.deep ? 6 : 0, unlocked: !!cfg.deep };
  Engine.FrontierPermit.sync(st);
  // 舰队：成员 0 换目标舰级（最高舰级门禁走真实 shipClassOf）
  const s0 = st.ships[0];
  if (s0 && cfg.shipId && cfg.shipId !== s0.shipId) {
    const def = Ships.shipById(cfg.shipId);
    s0.shipId = cfg.shipId; s0.name = def ? def.name : cfg.shipId;
    if (st.members[0]) st.members[0].shipId = cfg.shipId;
  }
  // 起始资源清零（隔离存档，避免「已备齐」干扰出单/保留判据）
  for (const k of Object.keys(st.res)) if (k !== "credits") st.res[k] = 0;
  st.res.credits = 1000;
  return st;
}

// ---------------------------------------------------------------
// 独立来源判定器（不读生成器白名单）
// ---------------------------------------------------------------
function buildSources(st) {
  const map = st.starMap;
  const openRegions = map.regions.filter(r => r.trialOpen !== false);
  const openIds = new Set(openRegions.map(r => r.id));
  const nodes = map.nodes.filter(n => openIds.has(n.region) && n.trialOpen !== false);
  const ore = {}, gas = {}, planetTypes = {}, combos = {}, bands = {};
  let moon = false, maxBand = 0, gasBody = 0, planetBodies = 0, moonBodies = 0;
  for (const n of nodes) {
    for (const k in (n.abundance || {})) if (n.abundance[k] > 0) ore[k] = true;
    for (const b of (n.bodies || [])) {
      if (b.kind === "gas") { gasBody++; for (const k in (b.abundance || {})) if (b.abundance[k] > 0) gas[k] = true; }
      if (b.kind === "planet") { planetBodies++; if (b.planetType) planetTypes[b.planetType] = true; }
      if (b.kind === "moon") { moonBodies++; if (Object.values(b.abundance || {}).some(v => v > 0)) moon = true; }
    }
    const raid = Data.Raids.raidAt(map, n.id);
    if (raid) {
      bands[raid.band] = (bands[raid.band] || 0) + 1;
      combos[raid.band + ":" + raid.faction] = (combos[raid.band + ":" + raid.faction] || 0) + 1;
      if (raid.band > maxBand) maxBand = raid.band;
    }
  }
  // 可进入的死亡空间（band × faction 与开放节点 raid 对齐）
  const sites = {};
  for (const key of Object.keys(combos)) {
    const [b, fac] = key.split(":");
    const site = Data.DeathSpace.siteFor(Number(b), fac);
    if (site) sites[site.id] = site;
  }
  return { openRegions, nodes, ore, gas, planetTypes, combos, bands, moon, maxBand, sites, gasBody, planetBodies, moonBodies };
}

function makeOracle(st) {
  const src = buildSources(st);
  const tech = (st.tech && st.tech.levels) || {};
  const bodyLv = Number(st.base && st.base.bodyLevel) || 0;
  const memo = {};
  const cache = {};
  // 货柜 T2 奖池里的行星产物（cargo.js:178-191：planetary:等离子体/生物质/磁场聚合物，权重各 8/138）
  const CARGO_PLANET_IDS = ["planet_plasma", "planet_bio", "planet_mag"];
  const cargoPath = Object.keys(src.bands).length > 0; // 任一开放据点击杀 → 掉货柜 → 开箱
  function can(id, depth) {
    depth = depth || 0;
    if (memo[id] !== undefined) return memo[id];
    memo[id] = false;
    if (depth > 10) return false;
    const meta = Data.Resources.meta ? Data.Resources.meta(id) : null;
    const cat = meta && meta.cat;
    let r = false;
    if (id === "fuel") r = can("crude_fullerene", depth + 1); // 燃料池：fuel_t1 门禁 0
    else if (cat === "ore") r = !!src.ore[id];
    else if (cat === "gas") r = !!src.gas[id];
    else if (cat === "moon_ore") r = src.moon;
    else if (cat === "planet") r = !!(meta.planetType && src.planetTypes[meta.planetType])
      || (cargoPath && CARGO_PLANET_IDS.indexOf(id) >= 0); // 行星产物另一来源：货柜 T2 奖池（cargo.js:178-191）
    else if (cat === "mineral") {
      const rec = Data.Recipes.SMELT.find(x => x.out === id);
      if (rec) {
        r = bodyLv >= (Number(rec.bodyLevelReq) || 0)
          && (!rec.requiresTech || (Number(tech[rec.requiresTech]) || 0) >= 1)
          && Object.keys(rec.in || {}).every(k => can(k, depth + 1));
      } else if (id === "morph_alloy") {
        r = src.maxBand >= 5; // 仅 band5 精英 5% / 首领 100% 掉落；无冶炼配方、货柜池不含
      }
    } else if (cat === "component") {
      const rec = Data.Recipes.COMPONENT.find(x => x.out === id);
      if (rec) r = (!rec.requiresTech || (Number(tech[rec.requiresTech]) || 0) >= 1)
        && Object.keys(rec.in || {}).every(k => can(k, depth + 1));
    } else if (cat === "ammo") {
      const rec = Data.Recipes.AMMO.find(x => x.out === id && !x.tier);
      if (rec) r = Object.keys(rec.in || {}).every(k => can(k, depth + 1));
    } else if (cat === "tactic") {
      const n = Number(String(id).split(":")[1]) || 0;
      r = !!src.bands[n]; // band N 战斗掉落
    } else if (cat === "ds_mat" || /^ds_(core|proto)_/.test(id)) {
      const m = /^ds_(?:core|proto)_([a-z]+)_(\d+)$/.exec(id);
      if (m) {
        const site = Data.DeathSpace.SITES.find(s => s.faction === m[1] && Number(s.dedTier) === Number(m[2]));
        r = !!(site && src.sites[site.id]);
      }
    } else if (/^enc_/.test(id) || /^deep_data_/.test(id)) {
      // combat.js:3450-3458：band2→low / band3→mid / band4→high / band≥5→deep_data
      let m = /^enc_([a-z]+)_(low|mid|high)$/.exec(id);
      if (m) {
        const need = m[2] === "low" ? 2 : m[2] === "mid" ? 3 : 4;
        r = Object.keys(src.bands).some(b => Number(b) >= need && src.combos[b + ":" + m[1]]);
      } else if ((m = /^deep_data_/.exec(id))) {
        const fac = id === "deep_data_firmament" ? "angel" : id === "deep_data_bastion" ? "blood" : "sansha";
        r = Object.keys(src.bands).some(b => Number(b) >= 5 && src.combos[b + ":" + fac]);
      }
    } else if (cat === "lic" || /^lic_/.test(id)) {
      // combat.js:3107-3110：band1→d / 2→c / 3→b / 4→a / 5→s，按势力掉落
      const m = /^lic_([a-z]+)_([dcbas])$/.exec(id);
      if (m) { const band = { d: 1, c: 2, b: 3, a: 4, s: 5 }[m[2]]; r = !!src.combos[band + ":" + m[1]]; }
    } else if (cat === "titan") {
      // 原矿由 8/10 清场直接产出（band5）；合金需先研究泰坦生产许可再冶炼（Recipes.SMELT.requiresTech）
      const alloy = /^titan_.*_alloy$/.test(id);
      r = src.maxBand >= 5 && (!alloy || (Number(tech.titan_license) || 0) >= 1);
    } else if (id === "credits" || id === "lp") r = true;
    memo[id] = r;
    return r;
  }
  // 该资源是否只能经「货柜获取」路径（当前开放星域无对应行星生产）
  const cargoMemo = {};
  function needsCargo(id, depth) {
    depth = depth || 0;
    if (cargoMemo[id] !== undefined) return cargoMemo[id];
    cargoMemo[id] = false;
    if (depth > 10) return false;
    const meta = Data.Resources.meta ? Data.Resources.meta(id) : null;
    const cat = meta && meta.cat;
    let r = false;
    if (id === "fuel") r = needsCargo("crude_fullerene", depth + 1);
    else if (cat === "planet") r = !(meta.planetType && src.planetTypes[meta.planetType]) && CARGO_PLANET_IDS.indexOf(id) >= 0 && cargoPath;
    else if (cat === "mineral") { const rec = Data.Recipes.SMELT.find(x => x.out === id); if (rec) r = Object.keys(rec.in || {}).some(k => needsCargo(k, depth + 1)); }
    else if (cat === "component") { const rec = Data.Recipes.COMPONENT.find(x => x.out === id); if (rec) r = Object.keys(rec.in || {}).some(k => needsCargo(k, depth + 1)); }
    else if (cat === "ammo") { const rec = Data.Recipes.AMMO.find(x => x.out === id && !x.tier); if (rec) r = Object.keys(rec.in || {}).some(k => needsCargo(k, depth + 1)); }
    cargoMemo[id] = r;
    return r;
  }
  function costNeedsCargo(cost) {
    for (const k in (cost || {})) {
      if (String(k).indexOf("art:") === 0) continue;
      if (needsCargo(k, 0)) return true;
    }
    return false;
  }
  function missingOf(cost) {
    const out = [];
    for (const k in (cost || {})) {
      if (String(k).indexOf("art:") === 0) continue;
      if (!can(k, 0)) out.push(k);
    }
    return out;
  }
  function costOk(cost, depth) {
    const m = missingOf(cost);
    return m.length ? m[0] : null;
  }
  function equipCheck(id, depth) {
    depth = depth || 0;
    const key = "eq:" + id + ":" + depth;
    if (cache[key]) return cache[key];
    const d = Equip.byId ? Equip.byId(id) : null;
    let res;
    if (!d) res = { ok: false, cat: "数据缺失", reason: "装备不存在" };
    else if (d.requiresBlueprint && (st.ownedBlueprints || []).indexOf("equipment:" + id) < 0)
      res = { ok: false, cat: "缺蓝图", reason: "缺 equipment:" + id + " 蓝图" };
    else if (d.requiresRel && Object.keys(d.requiresRel).some(fid => repOf(st, fid) < d.requiresRel[fid]))
      res = { ok: false, cat: "声望不足", reason: "需 " + Object.keys(d.requiresRel).map(f => f + " 声望 " + d.requiresRel[f] + "（当前 " + repOf(st, f) + "）").join(" / ") };
    else if (d.inputEquipment && d.inputEquipment.itemId && depth < 4) {
      const inId = d.inputEquipment.itemId;
      const inChk = equipCheck(inId, depth + 1);
      if (!inChk.ok) res = { ok: false, cat: "缺前置装备", reason: "前置装备 " + inId + " 不可得（" + inChk.reason + "）" };
      else res = finishEquip(d, id);
    } else res = finishEquip(d, id);
    cache[key] = res;
    return res;
  }
  function finishEquip(d, id) {
    const gate = Prod.equipGateLevel ? Prod.equipGateLevel(d.level) : Math.min(3, Math.floor((Number(d.level) - 1) / 20));
    if (bodyLv < gate) return { ok: false, cat: "核心等级不足", reason: "需核心 Lv" + (gate + 1) + "（当前 Lv" + (bodyLv + 1) + "）" };
    const miss = missingOf(d.cost);
    if (miss.length) return { ok: false, cat: "材料不可得", reason: "缺 " + miss.join("+") + "（当前核心 Lv" + (bodyLv + 1) + "，开放最高 band" + src.maxBand + "）" };
    const cg = costNeedsCargo(d.cost);
    return { ok: true, cargoOnly: cg, path: "制造：装备等级 " + d.level + "（核心门禁 Lv" + (gate + 1) + "），材料链可达" + (cg ? "（其中部分行星产物仅货柜 T2 奖池获取，非行星生产，效率另行评估）" : "") };
  }
  function boosterCheck(id) {
    const r = F.boosterRecipeOf ? F.boosterRecipeOf(id) : null;
    if (!r) return { ok: false, cat: "数据缺失", reason: "增强剂配方不存在" };
    if (r.requiresBlueprint && (st.ownedBlueprints || []).indexOf("booster:" + r.id) < 0)
      return { ok: false, cat: "缺蓝图", reason: "缺 booster:" + r.id + " 蓝图" };
    const cost = Booster.craftCost ? Booster.craftCost(st, id) : null;
    const miss = missingOf(cost);
    if (miss.length) return { ok: false, cat: "材料不可得", reason: "配方缺 " + miss.join("+") + "（当前开放行星 " + Object.keys(src.planetTypes).join("/") + "，最高 band" + src.maxBand + "）" };
    const cg = costNeedsCargo(cost);
    return { ok: true, cargoOnly: cg, path: "制造：增强剂 " + r.id + "（配方等级 " + r.level + "），材料链可达" + (cg ? "（其中部分行星产物仅货柜 T2 奖池获取，效率另行评估）" : "") };
  }
  function shipCheck(id) {
    const d = Ships.SHIPS[id];
    if (!d) return { ok: false, cat: "数据缺失", reason: "舰船不存在" };
    if (Ships.shipNeedsBlueprint && Ships.shipNeedsBlueprint(id) && (st.ownedBlueprints || []).indexOf(id) < 0)
      return { ok: false, cat: "缺蓝图", reason: "缺舰船蓝图 " + id };
    if (!Ships.canBuildAt(id, bodyLv)) return { ok: false, cat: "核心等级不足", reason: "需核心 Lv" + (d.bodyLevelReq + 1) };
    if (d.requiresTech != null && (Number(tech[d.requiresTech]) || 0) < 1) return { ok: false, cat: "缺科技", reason: "需科技 " + d.requiresTech };
    if (d.requiresAlliance && !(st.legion && st.legion.formed)) return { ok: false, cat: "缺军团", reason: "需成立军团" };
    if (d.requiresStarMap && !st.starMapDone) return { ok: false, cat: "缺主线", reason: "需完成星图主线" };
    const cost = Ships.shipBuildCost(id);
    const miss = missingOf(cost);
    if (miss.length) return { ok: false, cat: "材料不可得", reason: "造船材料缺 " + miss.join("+") + "（当前核心 Lv" + (bodyLv + 1) + "，开放最高 band" + src.maxBand + "）" };
    const cg = costNeedsCargo(cost);
    return { ok: true, cargoOnly: cg, path: "制造：舰船 " + id + "（舰级 " + Ships.shipClassOf(id) + "，核心 Lv" + (d.bodyLevelReq + 1) + "），材料链可达" + (cg ? "（其中部分行星产物仅货柜 T2 奖池获取，效率另行评估）" : "") };
  }
  // 汇总：把检查结果转成四类结论
  function classify(q) {
    if (q.mode === "dispatch") {
      const alive = (st.members || []).filter(m => !m.destroyed);
      if (!alive.length) return { category: "当前阶段不可达", reason: "无存活成员可执行派遣", violation: true, key: "dispatch_no_member" };
      return { category: "可完成", path: "派遣：任意存活成员可执行（成功率下限 5%）", reason: "可执行" };
    }
    if (q.mode === "kill") {
      const b = Number(q.band) || 0;
      if (q.targetFaction) {
        if (!src.combos[b + ":" + q.targetFaction])
          return { category: "当前阶段不可达", reason: "开放星域无 band" + b + "×" + q.targetFaction + " 敌人/死亡空间", violation: true, key: "kill_combo_missing:" + b + ":" + q.targetFaction };
        return { category: "可完成", path: "击杀：开放星域 band" + b + " 存在 " + q.targetFaction + " 据点（死亡空间 " + ((src.sites[(Data.DeathSpace.siteFor(b, q.targetFaction) || {}).id] || {}).id || "-") + " 亦可）" };
      }
      if (!src.bands[b]) return { category: "当前阶段不可达", reason: "开放星域无 band" + b + " 敌人", violation: true, key: "kill_band_missing:" + b };
      return { category: "可完成", path: "击杀：开放星域 band" + b + " 敌人存在（据点/死亡空间）" };
    }
    const source = q.source || "res";
    let r;
    if (source === "equipment") {
      r = equipCheck(q.item, 0);
      if (r.ok && q.enhance > 0) r.path += "；另需强化到 +" + q.enhance + "（可强化，需同型底件/材料，成本高）";
    } else if (source === "booster") {
      r = boosterCheck(q.item);
    } else if (source === "ship") {
      r = shipCheck(q.item);
      if (r.ok && q.enhance > 0) r.path += "；另需舰船强化到 +" + q.enhance + "（可强化，成本高）";
    } else {
      const meta = Data.Resources.meta ? Data.Resources.meta(q.item) : null;
      const cat = meta && meta.cat;
      if (can(q.item)) {
        const cargoOnly = needsCargo(q.item, 0);
        r = { ok: true, cargoOnly: cargoOnly, path: cargoOnly
          ? "资源链可达（其中行星产物仅货柜 T2 奖池获取）：" + q.item + "（" + cat + "；非行星生产，效率另行评估）"
          : "资源链可达：" + q.item + "（" + cat + "）" };
        if (q.enhance > 0) r.path += "；强化门槛 +" + q.enhance;
      } else if (cat === "planet") {
        r = { ok: false, cat: "行星产物阶段缺失", reason: "当前开放星域行星类型仅 " + Object.keys(src.planetTypes).join("/") + "，不含 " + meta.planetType + "，且无可用货柜获取路径" };
      } else if (q.item === "morph_alloy") {
        r = { ok: false, cat: "无配方材料阶段缺失", reason: "morph_alloy 无冶炼配方、货柜池不含，仅 band5 精英 5%/首领 100% 掉落；当前开放星域最高 band" + src.maxBand };
      } else if (cat === "mineral") {
        const rec = Data.Recipes.SMELT.find(x => x.out === q.item);
        r = { ok: false, cat: "核心等级不足", reason: "矿材 " + q.item + (rec ? " 需精炼核心 Lv" + ((Number(rec.bodyLevelReq) || 0) + 1) + "（当前 Lv" + (bodyLv + 1) + "）" : " 无冶炼配方") };
      } else if (cat === "component") {
        const rec = Data.Recipes.COMPONENT.find(x => x.out === q.item);
        const miss = rec ? missingOf(rec.in) : [];
        r = { ok: false, cat: "部件材料阶段缺失", reason: "部件 " + q.item + " 缺 " + (miss.join("+") || "配方") + "（当前核心 Lv" + (bodyLv + 1) + "，开放最高 band" + src.maxBand + "）" };
      } else {
        r = { ok: false, cat: "材料阶段缺失", reason: "资源 " + q.item + "（" + cat + "）当前阶段不可得" };
      }
    }
    if (r.ok) return { category: "可完成", path: r.path, reason: r.path, cargoOnly: !!r.cargoOnly };
    // 泰坦料（star_corpse_titanium / phase_iridium_core / titan_*_alloy）：band5 死亡空间可出，但冶炼需科技 titan_license
    if (r.cat === "材料不可得" && /titan_|star_corpse|phase_iridium/.test(r.reason) && src.maxBand >= 5)
      return { category: "暂时缺条件", reason: "泰坦材料需先研究「泰坦生产许可」并清 8/10 死亡空间：" + r.reason, violation: true, key: source + ":" + q.item + ":" + r.cat + ":titan_tech" };
    // 分类：缺蓝图/核心/声望等「本阶段可补齐」→ 暂时缺条件；阶段外来源 → 当前阶段不可达
    const fillable = ["缺蓝图", "核心等级不足", "声望不足", "缺科技", "缺军团", "缺主线", "缺前置装备"];
    const isFillable = fillable.indexOf(r.cat) >= 0;
    const isWhitelistLeak = source === "equipment" || source === "booster" || source === "ship";
    const cat = isFillable ? "暂时缺条件" : "当前阶段不可达";
    return {
      category: cat,
      reason: r.cat + "：" + r.reason,
      violation: (isWhitelistLeak && isFillable) || !isFillable, // 生成器白名单漏检 或 阶段不可达 → 违规
      key: source + ":" + q.item + ":" + r.cat + ":" + cat,
    };
  }
  return { src, can, classify, equipCheck, boosterCheck, shipCheck };
}

// ---------------------------------------------------------------
// 汇总容器
// ---------------------------------------------------------------
const results = []; // 每条：{ fixture, faction, entry, q, cls }
const violations = new Map(); // key -> {count, sample}
let totalSampled = 0;
function record(fixture, faction, entry, q, cls) {
  results.push({ fixture, faction, entry, q, cls });
  if (cls.violation) {
    const fid = fixture.id;
    const k = fid + "|" + faction + "|" + cls.key;
    if (!violations.has(k)) violations.set(k, {
      count: 0, fixture: fid, faction, entry, key: cls.key, category: cls.category, reason: cls.reason,
      sample: { seed: fixture.seed, sampleIndex: q.__idx, mode: q.mode, kind: q.kind || q.mode, item: q.item || null, qty: q.qty, enhance: q.enhance || 0, band: q.band || null, targetFaction: q.targetFaction || null, difficulty: q.difficulty, reward: q.reward || null },
    });
    violations.get(k).count++;
  }
}

// ---------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------
const fixtureStates = {};
for (const cfg of FIXTURES.concat([FIX_H])) {
  const st = makeFixture(cfg);
  fixtureStates[cfg.id] = { cfg, st, oracle: makeOracle(st) };
  const src = fixtureStates[cfg.id].oracle.src;
  console.log(`\n== 夹具 ${cfg.id} ${cfg.label} ==`);
  console.log(JSON.stringify({
    seed: cfg.seed, bodyLevel: cfg.bodyLevel, skillLv: cfg.skillLv, bestSkillLv: bestSkillLv(st),
    shipId: cfg.shipId, highestShipClass: EF.highestShipClass(st), low: cfg.low, deep: cfg.deep,
    rep: Object.fromEntries(st.factions.map(f => [f.id, f.rep])),
    blueprints: st.ownedBlueprints,
    openRegions: src.openRegions.map(r => r.name + "(stage" + r.stage + ")"),
    openNodes: src.nodes.length, maxOpenBand: src.maxBand, bands: src.bands, combos: src.combos,
    planetTypes: Object.keys(src.planetTypes), moon: src.moon, oreKinds: Object.keys(src.ore).length, gasKinds: Object.keys(src.gas).length,
    accessibleSites: Object.keys(src.sites),
  }));
}

// ---- 1) 直接抽样：每档十家各 1000 单（带完整白名单的生成器）----
const SAMPLE_N = 1000;
for (const cfg of FIXTURES) {
  const { st, oracle } = fixtureStates[cfg.id];
  const hint = st.base.bodyLevel + 1, ceil = bestSkillLv(st), gate = EF.highestShipClass(st);
  const shipAllow = EF.buildableShipIds(st), equipAllow = EF.buildableEquipIds(st), boostAllow = EF.buildableBoosterIds(st), resAllow = EF.buildableResourceIds(st);
  for (const meta of QUEST_GIVERS) {
    const seed = (cfg.seed ^ hashStr("sample:" + meta.id)) >>> 0;
    const rng = Core.makeRng(seed);
    for (let i = 0; i < SAMPLE_N; i++) {
      const q = F.generateQuest(rng, meta, hint, ceil, gate, shipAllow, equipAllow, boostAllow, resAllow, EF.killContextFor(st, gate));
      q.__idx = i; q.__seed = seed;
      const cls = oracle.classify(q);
      record(cfg, meta.id, "direct", q, cls);
      totalSampled++;
    }
  }
}
// ---- 1b) 高技能低许可定向档：每势力 200 单 ----
{
  const cfg = FIX_H, { st, oracle } = fixtureStates.H;
  const hint = st.base.bodyLevel + 1, ceil = bestSkillLv(st), gate = EF.highestShipClass(st);
  const shipAllow = EF.buildableShipIds(st), equipAllow = EF.buildableEquipIds(st), boostAllow = EF.buildableBoosterIds(st), resAllow = EF.buildableResourceIds(st);
  for (const meta of QUEST_GIVERS) {
    const seed = (cfg.seed ^ hashStr("sample:" + meta.id)) >>> 0;
    const rng = Core.makeRng(seed);
    for (let i = 0; i < 200; i++) {
      const q = F.generateQuest(rng, meta, hint, ceil, gate, shipAllow, equipAllow, boostAllow, resAllow, EF.killContextFor(st, gate));
      q.__idx = i; q.__seed = seed;
      record(cfg, meta.id, "direct-H", q, oracle.classify(q));
    }
  }
}

// ---- 2) 真实入口 A：自动补单 refreshFactions（每档每家 25 次补单 + 首次补满）----
const AUTO_ROUNDS = 25;
for (const cfg of FIXTURES) {
  const { st, oracle } = fixtureStates[cfg.id];
  const work = clone(st);
  // 静默集群断言：清空后刷新必须恒为空板
  let T = T0;
  for (const f of work.factions) { f.quests = []; f.lastMissionAt = 0; f.refreshCount = 0; }
  EF.refreshFactions(work, T);
  const sansha = work.factions.find(f => f.id === "sansha");
  if (!sansha || sansha.quests.length !== 0) { console.log("FAIL 静默集群零委托（首次刷新）"); process.exitCode = 1; }
  for (const meta of QUEST_GIVERS) {
    const f = work.factions.find(x => x.id === meta.id);
    for (const q of f.quests) { q.__idx = 0; q.__seed = cfg.seed; record(cfg, meta.id, "auto:init", q, oracle.classify(q)); }
    if (f.quests.length !== 1) console.log("FAIL 首次补单应恰好 1 单 " + cfg.id + "/" + meta.id + " 实际 " + f.quests.length);
  }
  for (let r = 0; r < AUTO_ROUNDS; r++) {
    T += 30 * 60 * 1000;
    for (const meta of QUEST_GIVERS) {
      const f = work.factions.find(x => x.id === meta.id);
      f.quests = []; // 模拟已交付/已放弃 → 等待补单冷却
      f.lastMissionAt = T - EF.missionCdMs(work);
    }
    EF.refreshFactions(work, T);
    for (const meta of QUEST_GIVERS) {
      const f = work.factions.find(x => x.id === meta.id);
      for (const q of f.quests) { q.__idx = r; q.__seed = cfg.seed; record(cfg, meta.id, "auto:refill", q, oracle.classify(q)); }
    }
    if (work.factions.find(f => f.id === "sansha").quests.length !== 0) { console.log("FAIL 静默集群在自动补单后出现委托"); process.exitCode = 1; }
  }
}

// ---- 3) 真实入口 B：手动刷新 rerollFaction（每档每家最多 3 次/日）----
for (const cfg of FIXTURES) {
  const { st, oracle } = fixtureStates[cfg.id];
  const work = clone(st);
  for (const f of work.factions) { f.quests = []; f.lastMissionAt = 0; f.refreshCount = 0; }
  EF.refreshFactions(work, T0);
  // 静默集群拒绝刷新
  const sr = EF.rerollFaction(work, "sansha", T0);
  if (sr.ok !== false || !/不发布委托/.test(sr.err || "")) { console.log("FAIL 静默集群 reroll 应被拒：" + JSON.stringify(sr)); process.exitCode = 1; }
  for (const meta of QUEST_GIVERS) {
    const dayIdx = QUEST_GIVERS.indexOf(meta);
    const Td = T0 + dayIdx * 86400000; // 每日刷新额度全局共享 3 次 → 每家换一天再刷
    let okCount = 0;
    for (let k = 0; k < 3; k++) {
      const res = EF.rerollFaction(work, meta.id, Td + k * 1000);
      if (!res.ok) { console.log("WARN reroll 未成功 " + cfg.id + "/" + meta.id + " k=" + k + " " + res.err); break; }
      okCount++;
      const f = work.factions.find(x => x.id === meta.id);
      for (const q of f.quests) { q.__idx = k; q.__seed = cfg.seed; record(cfg, meta.id, "reroll", q, oracle.classify(q)); }
    }
    const res4 = EF.rerollFaction(work, meta.id, Td + 9000);
    if (res4.ok !== false) { console.log("FAIL reroll 第 4 次应被每日次数拒绝 " + cfg.id + "/" + meta.id); process.exitCode = 1; }
    if (okCount !== 3) console.log("WARN reroll 次数不足 3：" + cfg.id + "/" + meta.id + " = " + okCount);
  }
}

// ---- 4) 定向：静默集群零委托 / 空池兜底 / 缺蓝图 / 缺舱段 ----
const targeted = [];
function tcheck(name, cond, detail) {
  targeted.push({ name, ok: !!cond, detail });
  if (!cond) { console.log("FAIL " + name + (detail !== undefined ? " -> " + JSON.stringify(detail) : "")); process.exitCode = 1; }
  else console.log("PASS " + name + (detail !== undefined ? " -> " + JSON.stringify(detail) : ""));
}
{
  // 不清板，不调用 makeFixture，直接检查生产入口返回的第一张订单。
  const failures = [];
  function checkInitial(st, boards, seed) {
    const oracle = makeOracle(st);
    for (const f of boards) {
      const q = f.quests[0];
      if (f.id === "sansha" ? f.quests.length !== 0 :
          f.quests.length !== 1 || !q || q.factionId !== f.id ||
          (f.id === "fed_navy" && q.mode !== "kill") ||
          (q.mode === "kill" && q.band > EF.highestShipClass(st)) ||
          oracle.classify(q).category !== "可完成") {
        failures.push([seed, f.id, q?.item || q?.mode]);
      }
    }
  }
  const originalMath = sandbox.Math;
  try {
    for (let seed = 1; seed <= 51; seed++) {
      sandbox.Math = Object.assign(Object.create(originalMath), { random: Core.makeRng(seed) });
      const st = Engine.State.defaultState(T0, Data);
      if (st.factions.length !== F.FACTIONS.length) failures.push([seed, "missing"]);
      checkInitial(st, st.factions, seed);
      if (seed !== 7) continue;
      const missing = ["angel", "fed_navy"];
      st.factions = st.factions.filter(f => !missing.includes(f.id));
      const old = st.factions.find(f => f.id === "blood");
      old.quests = [];
      old.lastMissionAt = T0 - 7200000;
      const before = JSON.stringify(st.factions);
      Core.normalize(st);
      const added = st.factions.filter(f => missing.includes(f.id));
      checkInitial(st, added, "migration");
      tcheck("补齐旧档缺失势力，不影响原单和已到期空板", added.length === 2 &&
        JSON.stringify(st.factions.filter(f => !missing.includes(f.id))) === before);
      const restored = JSON.stringify(st.factions);
      Core.normalize(st);
      tcheck("再次读档不重复发单或重置计时", JSON.stringify(st.factions) === restored);
    }
  } finally { sandbox.Math = originalMath; }
  tcheck("真实新档种子1至51（含7）和旧档补齐首单均合法", !failures.length, failures.slice(0, 5));
}
{
  const s1 = fixtureStates.S1.st;
  tcheck("静默集群 questGiver=false 且默认空板", F.factionById("sansha").questGiver === false && s1.factions.find(f => f.id === "sansha").quests.length === 0);
  tcheck("十家委托势力数量 = 10", QUEST_GIVERS.length === 10, QUEST_GIVERS.map(f => f.id));
  // 空池兜底（2026-12-16 补查校正）：
  //   旧标准「物品在 Resources 中存在即合法」错误——必须验证是否绕过白名单。
  //   实测：四类白名单全传空数组时，兜底会落到未过滤的 TEMPLATES[0].items（factions.js:870），
  //   产出白名单之外的交付单；但正常游戏 buildableResourceIds 永不返回空数组（静态 56 项，核心 Lv1 至少 52 项），
  //   故该分支仅在异常入参下触发。分别断言：①异常入参确实绕过 ②正常白名单绝不绕过。
  {
    const rng = Core.makeRng(0xE001);
    let nullCnt = 0, submitCnt = 0, bypassCnt = 0;
    for (let i = 0; i < 300; i++) {
      const q = F.generateQuest(rng, F.factionById("angel"), 1, 1, 1, [], [], [], []);
      if (!q) { nullCnt++; continue; }
      if (q.mode === "submit") {
        submitCnt++;
        if (["ore", "mineral", "component", "gas", "planet", "component_high", "ammo", "fuel", "moon_ore"].indexOf(q.kind) >= 0) bypassCnt++;
      }
    }
    tcheck("空池兜底（异常入参 allowRes=[]）：300 次抽样不得绕过白名单产出交付单", nullCnt >= 0 && submitCnt === 0 && bypassCnt === 0, { nullCnt, submitCnt, bypassCnt });
    // 正常状态：四档 + H 的资源白名单均非空（静态 56 项，按核心等级过滤矿材后仍 ≥52）
    const lens = {};
    let minLen = 1e9;
    for (const cfg of FIXTURES.concat([FIX_H])) {
      const n = EF.buildableResourceIds(fixtureStates[cfg.id].st).length;
      lens[cfg.id] = n; if (n < minLen) minLen = n;
    }
    tcheck("正常状态：资源白名单恒非空（≥39 项，2A 收紧后仍非空）", minLen >= 39, lens);
    // 真实白名单 + 其余为空：2000 次抽样交付单物品必须全部在白名单内（不得绕过）
    const s1Allow = { s: EF.buildableShipIds(fixtureStates.S1.st), e: EF.buildableEquipIds(fixtureStates.S1.st), b: EF.buildableBoosterIds(fixtureStates.S1.st), r: EF.buildableResourceIds(fixtureStates.S1.st) };
    const rngN = Core.makeRng(0xE003);
    let nSub = 0, nOut = 0;
    for (let i = 0; i < 2000; i++) {
      const q = F.generateQuest(rngN, F.factionById("angel"), 1, 1, 1, s1Allow.s, s1Allow.e, s1Allow.b, s1Allow.r, EF.killContextFor(fixtureStates.S1.st, 1));
      if (q && q.mode === "submit" && q.source === "res") { nSub++; if (s1Allow.r.indexOf(q.item) < 0) nOut++; }
    }
    tcheck("正常白名单：2000 次抽样交付单 0 次越界（兜底不触发）", nSub > 0 && nOut === 0, { nSub, nOut, allowRes: s1Allow.r.length });
  }
  // 货柜实测：新档状态开 500 个 S 型货柜，走真实 Engine.Cargo.openMany 路径
  {
    const stC = clone(fixtureStates.S1.st);
    const cid = Engine.Cargo.itemIdOf("S");
    stC.res[cid] = 500;
    const res = Engine.Cargo.openMany(stC, "S", 500, Core.makeRng(0xCA460001));
    const got = {
      containerKey: cid,
      planet_plasma: Number(stC.res.planet_plasma) || 0,
      planet_bio: Number(stC.res.planet_bio) || 0,
      planet_mag: Number(stC.res.planet_mag) || 0,
      rolls: res && res.rolls ? res.rolls.length : (Array.isArray(res) ? res.length : null),
    };
    tcheck("货柜实测（新档 500 个 S 货柜）：三种低安/0.0 行星产物均可获得", got.planet_plasma > 0 && got.planet_bio > 0 && got.planet_mag > 0, got);
  }
  // 缺蓝图：S4 移除 gale 蓝图 → buildableShipIds 剔除，且 3000 次抽样不出 gale 船单
  const s4 = fixtureStates.S4.st;
  const stNoGale = clone(s4);
  stNoGale.ownedBlueprints = stNoGale.ownedBlueprints.filter(x => x !== "gale");
  const shipAllow = EF.buildableShipIds(stNoGale);
  tcheck("缺蓝图：移除 gale 后 buildableShipIds 不含 gale", shipAllow.indexOf("gale") < 0 && EF.buildableShipIds(s4).indexOf("gale") >= 0, { allow: shipAllow.length });
  const rng2 = Core.makeRng(0xE002);
  const s4Allow = { s: EF.buildableShipIds(stNoGale), e: EF.buildableEquipIds(stNoGale), b: EF.buildableBoosterIds(stNoGale), r: EF.buildableResourceIds(stNoGale) };
  let galeHit = 0, shipCnt = 0;
  for (let i = 0; i < 4000; i++) {
    const q = F.generateQuest(rng2, F.factionById("angel"), 4, 75, 5, s4Allow.s, s4Allow.e, s4Allow.b, s4Allow.r);
    if (q.source === "ship") { shipCnt++; if (q.item === "gale") galeHit++; }
  }
  tcheck("缺蓝图：4000 次抽样无 gale 船单", galeHit === 0 && shipCnt > 0, { galeHit, shipCnt });
  // 缺舱段：清空已装舱段不改变可造白名单（舱段属可补齐条件，不视为死单）
  const stNoMod = clone(s4);
  stNoMod.base.modules = { owned: [], slots: {} };
  const same = JSON.stringify([EF.buildableShipIds(stNoMod), EF.buildableEquipIds(stNoMod), EF.buildableBoosterIds(stNoMod), EF.buildableResourceIds(stNoMod)])
    === JSON.stringify([EF.buildableShipIds(s4), EF.buildableEquipIds(s4), EF.buildableBoosterIds(s4), EF.buildableResourceIds(s4)]);
  tcheck("缺舱段：白名单不依赖已装舱段（可自行建舱，不算死单）", same);
  // 低核心不得出高阶矿材单（resourceRequirementOf 门禁）
  const s1Allow = EF.buildableResourceIds(fixtureStates.S1.st);
  const gated = ["bo_alloy", "no_alloy", "zr_alloy", "px_alloy"];
  tcheck("S1 可产资源白名单不含核心门禁矿材", gated.every(x => s1Allow.indexOf(x) < 0), { gatedPresent: gated.filter(x => s1Allow.indexOf(x) >= 0) });
  // 装备白名单漏检对照：S2 持有 angel_mining_laser_outpost 蓝图但 angel 声望 300 < 600
  const eqAllowOf = id => EF.buildableEquipIds(fixtureStates[id].st);
  const s2AllowEq = eqAllowOf("S2"), s3AllowEq = eqAllowOf("S3"), s4AllowEq = eqAllowOf("S4");
  tcheck("2B 装备声望门禁：S2 不足剔除 / S3 达标放行+不足剔除 / S4 达标放行+崇拜不足剔除",
    s2AllowEq.indexOf("angel_mining_laser_outpost") < 0
    && s3AllowEq.indexOf("alliance_drone_link") >= 0 && s3AllowEq.indexOf("angel_mining_laser") < 0
    && s4AllowEq.indexOf("angel_mining_laser") >= 0 && s4AllowEq.indexOf("blood_gas_harvester_iron") < 0,
    { S2_outpost: s2AllowEq.indexOf("angel_mining_laser_outpost") >= 0, S3_alliance: s3AllowEq.indexOf("alliance_drone_link") >= 0, S3_angel: s3AllowEq.indexOf("angel_mining_laser") >= 0, S4_angel: s4AllowEq.indexOf("angel_mining_laser") >= 0, S4_blood: s4AllowEq.indexOf("blood_gas_harvester_iron") >= 0 });
  // 独立制造条件判断：生产系统本身仍按真实 requiresRel 拒绝（未反向修改制造规则）
  const stIndep = clone(fixtureStates.S2.st);
  const prodCheck = Prod.buildEquipment(stIndep, "angel_mining_laser_outpost", 1);
  tcheck("2B 独立制造规则仍拒绝声望不足（制造系统未被改动）", prodCheck.ok === false && /声望/.test(prodCheck.err || ""), prodCheck.err);
  // 泰坦科技正反：签名 Θ 装（含 titan_*_alloy）未解锁科技不出单，解锁后可出单
  const supId = "ded_precursor_10_weapon_laser_supervisor";
  const stTitan = clone(fixtureStates.S4.st); stTitan.tech.levels.titan_license = 1;
  const titanOff = s4AllowEq.indexOf(supId) < 0, titanOn = EF.buildableEquipIds(stTitan).indexOf(supId) >= 0;
  tcheck("2B 泰坦科技未解锁不出单 / 已解锁可出单（签名 Θ 装）", titanOff && titanOn, { off: titanOff, on: titanOn });
  // 前置装备链正反：X8 Θ 需前置标准件 + 死亡空间 8/10 核心/协议；S3（无 band5）不出，S4 可出
  const x8 = "ded_angel_8_weapon_laser_supervisor";
  tcheck("2B 前置装备链：S3 缺 band5 料不出 X8 Θ / S4 前置满足可出", s3AllowEq.indexOf(x8) < 0 && s4AllowEq.indexOf(x8) >= 0,
    { S3: s3AllowEq.indexOf(x8) >= 0, S4: s4AllowEq.indexOf(x8) >= 0 });
}
// ---- 2C 定向：真实击杀目标组合 + 空池兜底修复 ----
{
  const hCtx = EF.killContextFor(fixtureStates.H.st, 4);
  const s4Ctx = EF.killContextFor(fixtureStates.S4.st, 5);
  tcheck("2C H 未开低安：killContext 仅 band1-3", hCtx.bands.join(",") === "1,2,3" && hCtx.combos.every(c => Number(c.split(":")[0]) < 4), hCtx);
  const hKills = results.filter(r => r.entry === "direct-H" && r.fixture.id === "H" && r.q.mode === "kill");
  const hBad = hKills.filter(r => r.q.band >= 4);
  tcheck("2C H 直接抽样无 band4 击杀单（含海军）", hBad.length === 0, { total: hKills.length, bad: hBad.length });
  const bandsOf = id => EF.killContextFor(fixtureStates[id].st, 5).bands.join(",");
  tcheck("2C 许可逐步开放：S1=1,2,3 / S3=1,2,3,4 / S4=1,2,3,4,5",
    bandsOf("S1") === "1,2,3" && bandsOf("S3") === "1,2,3,4" && bandsOf("S4") === "1,2,3,4,5",
    { S1: bandsOf("S1"), S3: bandsOf("S3"), S4: bandsOf("S4") });
  const lowCtx = EF.killContextFor(fixtureStates.S4.st, 1);
  tcheck("2C 低舰级高许可：最高舰级 1 → 仅 band1 目标", lowCtx.bands.join(",") === "1" && lowCtx.combos.every(c => c.indexOf("1:") === 0), lowCtx);
  const navyMeta = F.factionById("fed_navy");
  const filtered = { bands: s4Ctx.bands.slice(), combos: s4Ctx.combos.filter(c => c !== "4:angel") };
  const rngF = Core.makeRng(0x2C0001);
  let badCombo = 0, gotNavy = 0;
  for (let i = 0; i < 1000; i++) {
    const q = F.generateQuest(rngF, navyMeta, 4, 75, 5, null, null, null, null, filtered);
    if (!q) continue;
    gotNavy++;
    if (q.band === 4 && q.targetFaction === "angel") badCombo++;
  }
  tcheck("2C 指定阵营不存在：剔除 4:angel 后 1000 次海军单无该组合", gotNavy > 0 && badCombo === 0, { gotNavy, badCombo });
  const empty = { bands: [], combos: [] };
  const rngE = Core.makeRng(0x2C0002);
  let normalKill = 0, navyNull = 0, navyGot = 0;
  for (let i = 0; i < 300; i++) {
    const a = F.generateQuest(rngE, F.factionById("angel"), 4, 75, 5, null, null, null, null, empty);
    if (a && a.mode === "kill") normalKill++;
    const b = F.generateQuest(rngE, navyMeta, 4, 75, 5, null, null, null, null, empty);
    if (b === null) navyNull++; else navyGot++;
  }
  tcheck("2C 无合法目标：普通 300 次 0 击杀 / 海军 300 次全 null（空板）", normalKill === 0 && navyNull === 300 && navyGot === 0, { normalKill, navyNull, navyGot });
  const stOld = clone(fixtureStates.H.st);
  const fA = stOld.factions.find(x => x.id === "angel");
  const oldKill = { id: "old_band4", mode: "kill", kind: "kill", band: 4, qty: 80, progress: 0, difficulty: "A", targetBand: 4, targetFaction: null, reward: { credits: 5000, rep: 90 }, factionId: "angel" };
  fA.quests = [oldKill]; fA.lastMissionAt = T0;
  EF.refreshFactions(stOld, T0 + 60000);
  tcheck("2C 已有击杀订单保持不变（旧 band4 单不被移除）", fA.quests.some(q => q.id === "old_band4"), { quests: fA.quests.map(q => q.id) });
  const stShut = clone(fixtureStates.S4.st);
  for (const n of stShut.starMap.nodes) n.trialOpen = false;
  for (const r of stShut.starMap.regions) r.trialOpen = false;
  const fN = stShut.factions.find(x => x.id === "fed_navy");
  fN.quests = [{ id: "navy_old", mode: "kill", kind: "kill", band: 1, qty: 40, progress: 0, difficulty: "D", targetFaction: "angel", targetBand: 1, reward: { credits: 100, rep: 10 }, factionId: "fed_navy" }];
  fN.lastMissionAt = T0;
  const beforeUsed = EF.questRefreshUsed(stShut, T0);
  const rr = EF.rerollFaction(stShut, "fed_navy", T0);
  tcheck("2C 无合法目标：海军 reroll 失败且刷新次数/任务板不变", rr.ok === false && EF.questRefreshUsed(stShut, T0) === beforeUsed && fN.quests.length === 1 && fN.quests[0].id === "navy_old",
    { rr, used: EF.questRefreshUsed(stShut, T0), quests: fN.quests.map(q => q.id) });
}
// ---- 2A 定向：morph_alloy（band5 可及性）与 component_high（真实配方门槛）----
{
  const resOf = id => EF.buildableResourceIds(fixtureStates[id].st);
  const r1 = resOf("S1"), r2 = resOf("S2"), r3 = resOf("S3"), r4 = resOf("S4"), rh = resOf("H");
  tcheck("2A morph_alloy 白名单：S1/S2/S3/H 不含；S4 含", [r1, r2, r3, rh].every(a => a.indexOf("morph_alloy") < 0) && r4.indexOf("morph_alloy") >= 0,
    { S1: r1.indexOf("morph_alloy") >= 0, S2: r2.indexOf("morph_alloy") >= 0, S3: r3.indexOf("morph_alloy") >= 0, S4: r4.indexOf("morph_alloy") >= 0, H: rh.indexOf("morph_alloy") >= 0 });
  const bbs = ["battleship_integrated_hull", "battleship_power_core", "battleship_functional_system"];
  const caps = ["capital_integrated_hull", "capital_power_core", "capital_functional_system"];
  const sups = ["supercapital_integrated_hull", "supercapital_power_core", "supercapital_functional_system"];
  const reqCap = F.resourceRequirementOf("capital_integrated_hull");
  const reqSup = F.resourceRequirementOf("supercapital_integrated_hull");
  const reqBb = F.resourceRequirementOf("battleship_integrated_hull");
  tcheck("2A component_high 配方门槛推导：旗舰 bodyLevel=3 / 超旗 needBand5 / 战列 bodyLevel=1（含 bo_alloy）",
    reqCap.bodyLevel === 3 && reqSup.needBand5 === true && reqSup.bodyLevel === 3 && reqBb.bodyLevel === 1 && reqBb.needBand5 === false, { reqCap, reqSup, reqBb });
  tcheck("2A component_high 白名单：S3 不含旗舰/超旗但含战列部件", [...caps, ...sups].every(x => r3.indexOf(x) < 0) && bbs.every(x => r3.indexOf(x) >= 0), { len: r3.length });
  tcheck("2A component_high 白名单：H 不含旗舰/超旗但含战列部件", [...caps, ...sups].every(x => rh.indexOf(x) < 0) && bbs.every(x => rh.indexOf(x) >= 0), { len: rh.length });
  tcheck("2A component_high 白名单：S4 含全部 15 件高级部件", [...bbs, ...caps, ...sups].every(x => r4.indexOf(x) >= 0), { len: r4.length });
  const countBy = (fid, pred) => results.filter(r => r.entry === (fid === "H" ? "direct-H" : "direct") && r.fixture.id === fid && pred(r.q)).length;
  tcheck("2A 负例：S1/S2/S3/H 直接抽样 morph_alloy 订单 = 0", ["S1", "S2", "S3", "H"].every(f => countBy(f, q => q.item === "morph_alloy") === 0));
  const nS4Morph = countBy("S4", q => q.item === "morph_alloy");
  tcheck("2A 正例：S4 直接抽样仍生成 morph_alloy 订单 > 0", nS4Morph > 0, { n: nS4Morph });
  tcheck("2A 负例：S3/H 直接抽样旗舰/超旗部件订单 = 0", ["S3", "H"].every(f => countBy(f, q => [...caps, ...sups].indexOf(q.item) >= 0) === 0));
  const nS3bb = countBy("S3", q => bbs.indexOf(q.item) >= 0), nHbb = countBy("H", q => bbs.indexOf(q.item) >= 0), nS4cap = countBy("S4", q => [...caps, ...sups].indexOf(q.item) >= 0);
  tcheck("2A 正例：S3/H 仍生成战列部件订单；S4 仍生成旗舰/超旗部件订单", nS3bb > 0 && nHbb > 0 && nS4cap > 0, { S3_bb: nS3bb, H_bb: nHbb, S4_cap: nS4cap });
  // 已有订单保持不变（不做旧单迁移）：S1 板上放一张旧 morph_alloy 单，refreshFactions 后仍在
  const stOld = clone(fixtureStates.S1.st);
  const fA = stOld.factions.find(x => x.id === "angel");
  const oldQ = { id: "old_morph", mode: "submit", kind: "mineral", source: "res", item: "morph_alloy", qty: 20, enhance: 0, difficulty: "D", reward: { credits: 800, rep: 20 }, factionId: "angel" };
  fA.quests = [oldQ]; fA.lastMissionAt = T0;
  EF.refreshFactions(stOld, T0 + 60000);
  tcheck("2A 已有订单保持不变（旧 morph_alloy 单不被移除）", fA.quests.length === 1 && fA.quests[0].id === "old_morph", { quests: fA.quests.map(x => x.id) });
  // 自动补单 + 手动刷新共用门槛：S1 两条入口均不出 morph_alloy / 旗舰部件
  const autoRows = results.filter(r => r.entry.indexOf("auto") === 0 && r.fixture.id === "S1");
  const rerRows = results.filter(r => r.entry === "reroll" && r.fixture.id === "S1");
  tcheck("2A 自动补单+手动刷新（S1）均不出 morph_alloy/旗舰部件", autoRows.length > 0 && rerRows.length > 0 && autoRows.concat(rerRows).every(r => r.q.item !== "morph_alloy" && [...caps, ...sups].indexOf(r.q.item) < 0), { auto: autoRows.length, reroll: rerRows.length });
  // 货柜行星产物订单保留，且不增加库存要求
  const nS1Planet = countBy("S1", q => ["planet_plasma", "planet_bio", "planet_mag"].indexOf(q.item) >= 0);
  tcheck("2A 货柜行星产物订单保留：S1 白名单含三种且抽样仍生成", ["planet_plasma", "planet_bio", "planet_mag"].every(x => r1.indexOf(x) >= 0) && nS1Planet > 0, { n: nS1Planet });
}

// ---- 5) 海军：敌方×舰级组合存在性 + 至少一条真实战斗进度跑到领取 ----
let navyCombat = { ok: false };
{
  const cfg = FIXTURES[3];
  const base = fixtureStates.S4.st;
  const st = clone(base);
  const navy = F.factionById("fed_navy");
  // 抽样 1000 条海军单核对组合存在性（由主抽样已覆盖，此处再做一次显式断言）
  const hint = st.base.bodyLevel + 1, ceil = bestSkillLv(st), gate = EF.highestShipClass(st);
  const allow = [EF.buildableShipIds(st), EF.buildableEquipIds(st), EF.buildableBoosterIds(st), EF.buildableResourceIds(st)];
  const oracle = fixtureStates.S4.oracle;
  const rng = Core.makeRng((cfg.seed ^ hashStr("sample:fed_navy")) >>> 0);
  let missing = 0;
  for (let i = 0; i < 1000; i++) {
    const q = F.generateQuest(rng, navy, hint, ceil, gate, allow[0], allow[1], allow[2], allow[3], EF.killContextFor(st, gate));
    if (!q.targetFaction || !oracle.src.combos[q.band + ":" + q.targetFaction]) missing++;
  }
  tcheck("海军 1000 单：band×targetFaction 在 S4 开放星域全部存在", missing === 0, { missing });

  // 真实战斗：构造一条 band1 海军单（targetFaction=angel），派 1 名满装成员到开放 band1×angel 据点，
  // 走 Dispatch.assign → Settle.settle（Combat.advance → recordKillProgress）直到领奖。
  // （选 band1 是为了让真实战斗在可控时间内打完；band2~5 的敌方×舰级组合存在性由上面 1000 单断言覆盖）
  const node = st.starMap.nodes.find(n => {
    const r = Data.Raids.raidAt(st.starMap, n.id);
    return r && r.band === 1 && r.faction === "angel" && n.trialOpen !== false;
  });
  tcheck("S4 存在开放 band1×angel 据点", !!node, node && node.id);
  // 生成一条 band1、targetFaction=angel 的海军单（钉桩 rng 反复抽直到命中，记录种子）
  let qNavy = null, seedUsed = 0;
  for (let s = 1; s < 200 && !qNavy; s++) {
    const r2 = Core.makeRng(0x4E415659 + s);
    for (let i = 0; i < 80; i++) {
      const q = F.generateQuest(r2, navy, hint, ceil, gate, allow[0], allow[1], allow[2], allow[3], EF.killContextFor(st, gate));
      if (q.band === 1 && q.targetFaction === "angel") { qNavy = q; seedUsed = 0x4E415659 + s; break; }
    }
  }
  tcheck("钉桩生成 band1×angel 海军单", !!qNavy, qNavy && { id: qNavy.id, qty: qNavy.qty, credits: qNavy.reward.credits, rep: qNavy.reward.rep, seed: seedUsed });
  if (node && qNavy) {
    const fN = st.factions.find(f => f.id === "fed_navy");
    fN.quests = [qNavy];
    // 给成员 0 装最强非签名武器（实例层）
    let bestW = null, bestDmg = 0;
    for (const id of Object.keys(Equip.EQUIPMENT || {})) {
      const d = Equip.EQUIPMENT[id];
      if (!d || !d.combat || d.combat.kind !== "weapon" || d.signature || d.droppableOnly) continue;
      const dmg = Number(d.combat.baseDamage) || 0;
      if (dmg > bestDmg) { bestDmg = dmg; bestW = id; }
    }
    const m = st.members[0];
    const uid = Core.EquipInstances.create(st, bestW, [], 0);
    m.fitted = { high: [uid], mid: [], low: [], rig: [] };
    m.status = "idle"; m.assignment = null;
    // 舰船换同型/保留；燃料与弹药充足
    st.base.fuel = 1e6; st.res.fuel = 1e6;
    for (const a of (st.ammo || [])) a.qty = 1e6;
    // combat.js 的弹药库存读 state.res 镜像（res.ammo_*），夹具起始清零过，这里补满
    st.res.ammo_laser = 1e6; st.res.ammo_missile = 1e6; st.res.ammo_cannon = 1e6;
    st.members.forEach(x => { if (x !== m && x.assignment) x.assignment = null; });
    const asg = Engine.Dispatch.assign(st, m.id, "combat", { nodeId: node.id });
    tcheck("海军实战：Dispatch.assign 派往据点成功", asg.ok === true, asg.err || node.id);
    if (asg.ok) {
      let now = T0, ticks = 0, maxProg = 0;
      const before = st.factions.find(f => f.id === "fed_navy").rep;
      // 战斗前未满进度不可领
      const pre = EF.deliverQuest(st, "fed_navy", qNavy.id);
      tcheck("海军实战：未满进度拒绝领奖", pre.ok === false);
      while (qNavy.progress < qNavy.qty && ticks < 6000) {
        now += 1000;
        Settle.settle(st, now);
        ticks++;
        if (qNavy.progress > maxProg) maxProg = qNavy.progress;
        if (!m.assignment || m.assignment.type !== "combat") break;
      }
      tcheck("海军实战：真实战斗累计进度达到 qty", qNavy.progress >= qNavy.qty, { progress: qNavy.progress, qty: qNavy.qty, ticks, weapon: bestW, baseDamage: bestDmg, wave: st.combatWave && st.combatWave[node.id] });
      const got = EF.deliverQuest(st, "fed_navy", qNavy.id);
      const fAfter = st.factions.find(f => f.id === "fed_navy");
      const again = EF.deliverQuest(st, "fed_navy", qNavy.id);
      tcheck("海军实战：进度满后领取成功且只发一次", got.ok === true && got.kill === true
        && fAfter.rep === before + got.reward.rep && again.ok === false
        && fAfter.quests.find(x => x.id === qNavy.id) === undefined,
        { reward: got.reward, repBefore: before, repAfter: fAfter.rep, secondDeliver: again.err });
      navyCombat = { ok: got.ok === true, node: node.id, weapon: bestW, ticks, qty: qNavy.qty, progress: qNavy.progress, seed: seedUsed };
    }
  }
}

// ---------------------------------------------------------------
// 汇总输出
// ---------------------------------------------------------------
console.log("\n===== 汇总 =====");
const byFix = {};
for (const r of results) {
  const fid = r.fixture.id;
  byFix[fid] = byFix[fid] || { total: 0, cats: {}, modes: {}, kinds: {}, factions: {}, direct: 0, directCats: {} };
  const b = byFix[fid];
  b.total++;
  b.cats[r.cls.category] = (b.cats[r.cls.category] || 0) + 1;
  const isDirect = r.entry === "direct" || r.entry === "direct-H";
  if (isDirect) { b.direct++; b.directCats[r.cls.category] = (b.directCats[r.cls.category] || 0) + 1; }
  const mode = r.q.mode;
  b.modes[mode] = (b.modes[mode] || 0) + 1;
  const kind = r.q.mode === "submit" ? (r.q.kind || "submit") : r.q.mode;
  b.kinds[kind] = (b.kinds[kind] || 0) + 1;
  const fk = r.faction;
  b.factions[fk] = b.factions[fk] || { total: 0, cats: {} };
  b.factions[fk].total++;
  b.factions[fk].cats[r.cls.category] = (b.factions[fk].cats[r.cls.category] || 0) + 1;
}
function pct(n, d) { return d ? (100 * n / d).toFixed(2) + "%" : "-"; }
for (const fid of Object.keys(byFix)) {
  const b = byFix[fid];
  console.log(`\n[${fid}] 总记录 ${b.total}（其中生成器直接抽样 ${b.direct}）| 模式 ${JSON.stringify(b.modes)}`);
  console.log("  直接抽样结论: " + Object.keys(b.directCats).map(k => k + " " + b.directCats[k] + " (" + pct(b.directCats[k], b.direct) + ")").join(" | "));
  console.log("  全部记录结论: " + Object.keys(b.cats).map(k => k + " " + b.cats[k] + " (" + pct(b.cats[k], b.total) + ")").join(" | "));
  console.log("  品类分布(含入口样本): " + JSON.stringify(b.kinds));
  console.log("  分势力: " + Object.keys(b.factions).map(f => f + "=" + b.factions[f].total + "(" + Object.keys(b.factions[f].cats).map(c => c[0] + b.factions[f].cats[c]).join(",") + ")").join(" "));
  if (fid !== "H") console.log("  直接抽样(各1000)不可完成: " + QUEST_GIVERS.map(m => { const rr = results.filter(r => r.entry === "direct" && r.fixture.id === fid && r.faction === m.id); return m.id + "=" + rr.filter(r => r.cls.category !== "可完成").length; }).join(" "));
}
// 强化门槛订单覆盖（+3/+4/+5）：低概率品类定向核对
{
  const enh = results.filter(r => r.entry === "direct" && r.q.enhance > 0);
  const g = {};
  for (const r of enh) { const k = r.fixture.id + ":" + (r.q.kind || r.q.mode) + ":+" + r.q.enhance + ":" + r.cls.category; g[k] = (g[k] || 0) + 1; }
  console.log("\n[强化门槛订单（直接抽样）] 共 " + enh.length + " 单: " + JSON.stringify(g));
}
// 真实入口 vs 直接抽样
const entryAgg = {};
for (const r of results) {
  const e = r.entry;
  entryAgg[e] = entryAgg[e] || { total: 0, cats: {}, bad: 0 };
  entryAgg[e].total++;
  entryAgg[e].cats[r.cls.category] = (entryAgg[e].cats[r.cls.category] || 0) + 1;
  if (r.cls.violation) entryAgg[e].bad++;
}
console.log("\n[入口分布]");
for (const e of Object.keys(entryAgg)) console.log("  " + e + ": " + JSON.stringify(entryAgg[e]));

// 违规清单（按 夹具 × 阻挡键 聚合；每类给一个复现样例）
console.log("\n[违规/阻挡清单] 共 " + violations.size + " 个 夹具×势力×阻挡键 组合");
let totalBad = 0;
const agg = new Map();
for (const v of violations.values()) {
  totalBad += v.count;
  const k = v.fixture + "|" + v.key;
  if (!agg.has(k)) agg.set(k, { count: 0, fixture: v.fixture, key: v.key, category: v.category, reason: v.reason, sample: v.sample, factions: new Set() });
  const a = agg.get(k); a.count += v.count; a.factions.add(v.faction);
}
console.log("违规订单总数 " + totalBad + " / 总抽样 " + results.length + " = " + pct(totalBad, results.length) + "；聚合后 " + agg.size + " 类");
for (const a of [...agg.values()].sort((x, y) => y.count - x.count)) {
  console.log("  - [" + a.fixture + "] " + a.category + " ×" + a.count + "（" + a.factions.size + " 家）| " + a.reason);
  console.log("    样例: " + JSON.stringify(Object.assign({ fixture: a.fixture }, a.sample)));
}
// 定向检查
console.log("\n[定向检查]");
for (const t of targeted) console.log("  " + (t.ok ? "PASS" : "FAIL") + " " + t.name + (t.detail !== undefined ? " -> " + JSON.stringify(t.detail) : ""));
console.log("  海军实战: " + JSON.stringify(navyCombat));

// 直接抽样（四档 × 十家 × 1000 = 40,000）按阻挡项明细
console.log("\n[直接抽样 40,000 单 · 分档分项阻挡明细]");
for (const cfg of FIXTURES.concat([FIX_H])) {
  const rows = results.filter(r => r.entry === (cfg.id === "H" ? "direct-H" : "direct") && r.fixture.id === cfg.id);
  const bad = rows.filter(r => r.cls.category !== "可完成");
  const cargoOnlyN = rows.filter(r => r.cls.cargoOnly).length;
  console.log(`  ${cfg.id} ${cfg.label}: 总 ${rows.length} | 可完成 ${rows.length - bad.length} (${pct(rows.length - bad.length, rows.length)}) [其中仅货柜路径 ${cargoOnlyN}] | 不可完成 ${bad.length} (${pct(bad.length, rows.length)})`);
  const g = {};
  for (const r of bad) {
    const k = r.cls.category + " | " + r.cls.key;
    g[k] = g[k] || { n: 0, reason: r.cls.reason, sample: { seed: r.q.__seed, sampleIndex: r.q.__idx, faction: r.faction, mode: r.q.mode, kind: r.q.kind || r.q.mode, item: r.q.item || null, qty: r.q.qty, enhance: r.q.enhance || 0, band: r.q.band || null, targetFaction: r.q.targetFaction || null, difficulty: r.q.difficulty, reward: r.q.reward || null } };
    g[k].n++;
  }
  for (const k of Object.keys(g).sort((a, b) => g[b].n - g[a].n)) {
    console.log(`    ${g[k].n} × [${k.split(" | ")[0]}] ${k.split(" | ")[1]} | ${g[k].reason}`);
    console.log(`        样例: ${JSON.stringify(g[k].sample)}`);
  }
}

// 联邦公社成长线（友善 600 / 崇敬 12600）—— 仅理论估算，非实测经济模拟
console.log("\n[联邦拓殖公社成长线 · 理论估算] 假设每日 48 单全部完成；未计材料生产耗时/派遣失败/击杀耗时/离线板满/登录频率，仅作上限参考");
for (const cfg of FIXTURES) {
  const rows = results.filter(r => r.fixture.id === cfg.id && r.faction === "federation" && r.entry === "direct");
  const okRows = rows.filter(r => r.cls.category === "可完成");
  const badRows = rows.filter(r => r.cls.category !== "可完成");
  const avgRepOk = okRows.length ? okRows.reduce((s, r) => s + (Number(r.q.reward && r.q.reward.rep) || 0), 0) / okRows.length : 0;
  const avgRepBad = badRows.length ? badRows.reduce((s, r) => s + (Number(r.q.reward && r.q.reward.rep) || 0), 0) / badRows.length : 0;
  const p = rows.length ? okRows.length / rows.length : 0;
  const questsPerDay = 48; // 板容量 1 + 30min 补单：理论最大 48 次/日（未计手动刷新额外 3 次）
  const repPerDay = questsPerDay * p * avgRepOk;
  const days600 = repPerDay > 0 ? (600 / repPerDay).toFixed(1) : "∞";
  const days12600 = repPerDay > 0 ? (12600 / repPerDay).toFixed(1) : "∞";
  console.log(`  ${cfg.id}: 联邦单 ${rows.length} | 可完成 ${okRows.length} (${pct(okRows.length, rows.length)}) | 不可完成 ${badRows.length} | 可完成均声望 ${avgRepOk.toFixed(1)} | 估计可完成单/日 ${(questsPerDay * p).toFixed(1)} | 声望/日 ${repPerDay.toFixed(0)} | 到 600 约 ${days600} 天 / 到 12600 约 ${days12600} 天`);
  const bd = {};
  for (const r of badRows) { const k = r.cls.reason; bd[k] = (bd[k] || 0) + 1; }
  for (const k of Object.keys(bd)) console.log("      阻挡: " + bd[k] + " × " + k);
}

console.log("\n=== 抽样合计 " + results.length + " 单；违规 " + totalBad + " 单；违规类 " + violations.size + " ===");
if (violations.size > 0) process.exitCode = 1;
