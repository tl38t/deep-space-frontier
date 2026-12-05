// 战斗节奏标定探针（工作项 53「蓝图标定的真实队伍节奏」）
//
// 为什么需要这个文件：
//   12-01 定蓝图价 = clearLp×10「打满 10 轮换一张图」，但当时拿来换算时间的
//   「band1 一轮 94 秒」是极端夹具产物（技能 xp 20000 ≈ lv32、无限弹药燃料、血量 1e6）。
//   真实招募钳制是 SKILL_LEVEL_CAP=10，玩家永远不会有 lv32 队伍 ⇒ 94s 不能代表玩家节奏。
//   本探针用「正常招募钳制后的三档队伍」重测真实轮速，把 LP/星币换算成「每分钟」。
//
// 口径与 sim/combat_sim.html 完全同源（同一组产品 API）：
//   State.defaultState → prepareNode(overrides.fleet) → waveOutcomeOfFleet
//   整轮 = 19 个按 BAND_FORMATION_POOLS 加权的普通波 + 1 个 boss 波
//   LP   = killLpOf(band, elite, boss) + clearLp        （1 代逐杀比例 + 整轮肃清）
//   星币 = creditDropOf(...)                             （1 代 iskDrop ÷46 × 乘区）
//   ⚠️ 闭式按无限血池算，未计波间回复 ⇒ 承伤/血池 只是可行性信号，不是精确生存判定。
//
// 运行：cd game && node sim/pace_probe.mjs
import { createRequire } from "module";
import fs from "fs";
import path from "path";
const require = createRequire(import.meta.url);

global.window = global; global.self = global;
global.NSK = {}; window.NSK = global.NSK;
global.NSK.Core = {}; global.NSK.Data = {}; global.NSK.Engine = {};
// 引擎层不需要真 DOM，但少数模块在装载期会摸一下 document / localStorage
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }),
  addEventListener() {}, body: { appendChild() {}, style: {} }, head: { appendChild() {} },
};
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
// Node 22 自带 navigator（只读 getter），不要再赋值
global.location = { href: "file:///game/index.html" };

// 按 index.html 的真实脚本顺序装载引擎层（跳过 js/ui/）——
// 这样探针的口径永远跟着主页面走，不会因为手抄模块清单而漂移。
const ROOT = path.resolve(process.cwd());
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const srcs = [...html.matchAll(/<script src="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((s) => s.startsWith("js/") && !s.startsWith("js/ui/"))
  .map((s) => s.split("?")[0]);
for (const s of srcs) require(path.join(ROOT, s));

// pirates.js 的 UMD 在 Node 下优先走 module.exports（不进 NSK.Data），必须显式挂回去，
// 否则 combat/_Pirates() 与 factions/piratesDataApi() 都读不到（既有探针同做法）。
if (!global.NSK.Data.Pirates) {
  global.NSK.Data.Pirates = require(path.join(ROOT, "js/data/pirates.js"));
}


const D = window.NSK.Data;
const C = window.NSK.Engine.Combat;
const Ships = D.Ships, Pirates = D.Pirates, Eq = D.Equipment;
const EI = window.NSK.Core.EquipInstances, AS = window.NSK.Core.AmmoStacks;
const NODE_ID = "pace_node";
const SLOTS = ["high", "mid", "low", "rig"];

let fails = 0, passes = 0;
function ok(cond, label, detail) {
  if (cond) { passes++; console.log("  PASS " + label + (detail ? "  [" + detail + "]" : "")); }
  else { fails++; console.log("  FAIL " + label + (detail ? "  [" + detail + "]" : "")); }
}
const f2 = (v) => (Number(v) || 0).toFixed(2);
const f0 = (v) => Math.round(Number(v) || 0).toLocaleString("en-US");

// 技能等级 → 经验（与 state.js 的 levelOf 互逆：levelOf(xp)=1+floor(log(xp/1000+1)/log(1.1))）
function lvXp(lv) {
  const L = Math.max(1, Math.floor(Number(lv) || 1));
  return Math.round(((Math.pow(1.1, L - 1) + Math.pow(1.1, L)) / 2 - 1) * 1000);
}

const baseState = window.NSK.Engine.State.defaultState(Date.now(), D);

// ---- 队伍配置 ----
//   ⚠️ 几点必须照游戏现实来，否则又会变成 94s 那种「不能代表玩家」的夹具：
//   1) 新招募成员的起始舰船是 rifter（星矛级）/ raylight（雷光级），不是 rookie_corvette
//      —— 见 engine/state.js:402 `rng() < 0.34 ? "raylight" : "rifter"`；
//   2) 招募时技能经验只有 0~800（seedSkills），且「单项 ≤10 / 十项总和 ≤30」双钳制；
//   3) 技能成长无封顶（levelOf 连乘），所以中期队练到 6、成熟队练到 10 是真实的；
//   4) 装配按「每槽最多 2 件」与模拟器页同口径，只增加武器件数体现舰体差异。
const SQUADS = [
  {
    key: "novice", name: "新手队", shipId: "rifter", shipEnh: 0,
    skillLv: 3,           // seedSkills major 档 250~800 xp ≈ lv3~7，取中下
    ammo: "T1",
    fit: { high: ["t1_small_laser"], mid: [], low: [], rig: [] },
  },
  {
    key: "mid", name: "成长队", shipId: "raylight", shipEnh: 2,
    skillLv: 6,
    ammo: "T1",
    fit: {
      high: ["t1_small_laser", "t1_small_laser"],
      mid: ["t1_damage_control", "t1_shield_booster"],
      low: ["t1_armor_repairer"], rig: [],
    },
  },
  {
    key: "veteran", name: "成熟队", shipId: "dawnlight", shipEnh: 5,
    skillLv: 10,
    ammo: "T1",
    fit: {
      high: ["t1_medium_laser", "t1_medium_laser"],
      mid: ["t1_damage_control", "t1_shield_booster"],
      low: ["t1_armor_repairer", "t1_structure_repairer"], rig: [],
    },
  },
];


function makeState(cfg, crew) {
  const s = Object.assign({}, baseState);
  s.members = [];
  s.equipInstances = {};
  s.nextEquipUid = 1;
  s.ammo = [];
  s.ammoPrefs = {};
  s.res = Object.assign({}, baseState.res);
  s.base = Object.assign({}, baseState.base);
  s.base.fuel = 1e9;
  s.lastSeen = 1700000000;   // 钉桩：nodeNoise 掺 time，重放必须给同一个值

  const xp = lvXp(cfg.skillLv);
  const made = [];
  for (let i = 0; i < (crew || 1); i++) {
    const m = {
      id: "pace_" + cfg.key + "_" + (i + 1), status: "idle", destroyed: false,
      shipId: cfg.shipId, enhancementLevel: cfg.shipEnh,
      skills: {
        mining: 0, gas: 0, archaeology: 0, refine: 0, manufacture: 0, research: 0,
        combatLaser: xp, missile: xp, combatTurret: xp, defense: xp, capacitor: xp, logistics: 0,
      },
      passion: {}, mods: { creditMult: {}, yieldMult: {}, xpMult: {}, learnMult: 1 },
      hp: { shield: 1e9, armor: 1e9, structure: 1e9 },
      fitted: { high: [], mid: [], low: [], rig: [] },
      assignment: { type: "combat", nodeId: NODE_ID },
    };
    SLOTS.forEach((slot) => {
      (cfg.fit[slot] || []).forEach((id) => {
        const ref = EI.create(s, id, [], 0);
        if (ref) m.fitted[slot].push(ref);
      });
    });
    s.members.push(m);
    made.push(m);
  }
  C.AMMO_TYPES.forEach((ty) => AS.add(s, { type: ty, tier: cfg.ammo, qty: 1e9 }));
  return { s, m: made[0], crew: made };
}

// ---- 整轮闭式：与 combat_sim.html 的 simulate() 同式 ----
function simulate(cfg, band, faction, crew) {
  const { s, m } = makeState(cfg, crew);
  const pool = Pirates.BAND_FORMATION_POOLS[band] || [];
  let sec = 0, hpTotal = 0, dmg = 0, sample = null;
  const kills = { normal: 0, elite: 0, boss: 0 };
  let sampleP = null;

  function addWave(compId, weight) {
    const f = Pirates.fleetFor(band, faction, compId);
    if (!f || !(f.totalHp > 0)) return true;
    const P = C.prepareNode(s, NODE_ID, compId, { band, faction, fleet: f });
    if (!P) return false;
    if (!sampleP) sampleP = P;
    const o = C.waveOutcomeOfFleet(P, f, null, "formation");
    if (!o) return false;
    sec += weight * o.sec;
    hpTotal += weight * f.totalHp;
    dmg += weight * o.net;
    (f.ships || []).forEach((sh) => {
      const k = (sh.kind === "elite" || sh.kind === "boss") ? sh.kind : "normal";
      kills[k] += weight;
    });
    return true;
  }
  for (const c of pool) {
    if (!addWave(c.id, (c.chance || 0) * 19)) {
      return { ok: false, err: "打不穿编队「" + c.id + "」" };
    }
  }
  if (!addWave("boss", 1)) return { ok: false, err: "打不穿 boss 波" };

  const clearLp = Pirates.clearLpOf(band);
  const lp = Math.round(C.killLpOf(band, kills.elite, kills.boss)) + clearLp;
  const iskMult = (D.Raids && D.Raids.iskMultOf) ? D.Raids.iskMultOf(band) : 1;
  const credits = C.creditDropOf(s, NODE_ID, band, faction, kills, iskMult);
  // 血池按「整队合计」（每人都是一艘同型船）：承伤是整轮累计，未计波间回复
  let hpPool = 0;
  for (const mem of s.members) {
    const h = Ships.maxHpOf(mem, s);
    hpPool += h.shield + h.armor + h.structure;
  }
  return {
    ok: true, sec, lp, credits, kills, hpTotal, dmg, hpPool,
    waveSec: sampleP ? sampleP.waveSec : 0,
    dps: sampleP ? sampleP.dpsByType : null,
    tankRatio: hpPool > 0 ? (dmg / hpPool) : 0,
  };
}

// ==================================================================
console.log("战斗节奏标定 · 真实队伍（招募钳制：技能 ≤10）");
console.log("口径：19 个加权普通波 + 1 boss 波；闭式无限血池\n");

// 0) 口径自检：与 combat_sim.html 默认配置（启程级 + 小型激光 + 技能 10 + 电容1 + 防御0）对齐
console.log("[0] 口径自检（对齐 combat_sim.html 默认配置：整轮 7 分 3.3 秒 = 423.3s）");
{
  const ref = {
    key: "ref", name: "默认夹具", shipId: "rookie_corvette", shipEnh: 0, skillLv: 10, ammo: "T1",
    fit: { high: ["t1_small_laser"], mid: [], low: [], rig: [] },
  };
  const r = simulate(ref, 1, "angel");
  ok(r.ok, "默认配置可算", r.ok ? "sec=" + f2(r.sec) : r.err);
  if (r.ok) ok(Math.abs(r.sec - 423.3) < 1.5, "整轮耗时 ≈ 423.3s（与模拟器页一致）", f2(r.sec) + "s");
}

// 1) 三档队伍 × 小队人数（1/3/5）× 三档据点
//    小队人数是真实维度：多人都派到同一节点时 prepareNode 会把火力叠加（combat.js:532）。
const BANDS = [1, 3, 5];
const CREWS = [1, 3, 5];
const rows = [];
for (const sq of SQUADS) {
  for (const crew of CREWS) {
    for (const band of BANDS) {
      const r = simulate(sq, band, "angel", crew);
      rows.push({ sq, crew, band, r });
    }
  }
}

console.log("\n[1] 整轮耗时与单位时间收益");
console.log("  队伍      人数  据点    整轮耗时   每轮星币  每轮功勋  LP/分  星币/时   承伤/血池");
const out = [];
for (const { sq, crew, band, r } of rows) {
  if (!r.ok) { console.log("  " + sq.name + " " + crew + "人 band" + band + "  打不穿：" + r.err); continue; }
  const min = r.sec / 60;
  const lpPerMin = r.lp / min;
  const crPerHour = r.credits / min * 60;
  console.log("  " + sq.name.padEnd(8) + String(crew).padStart(4) + "  band" + band + "  "
    + (min.toFixed(1) + " 分").padEnd(10)
    + f0(r.credits).padStart(9)
    + f0(r.lp).padStart(9)
    + lpPerMin.toFixed(1).padStart(7)
    + f0(crPerHour).padStart(9)
    + (r.tankRatio * 100).toFixed(0).padStart(9) + "%");
  out.push({ name: sq.name, crew, band, min, sec: r.sec, credits: r.credits, lp: r.lp, lpPerMin, crPerHour, tank: r.tankRatio, kills: r.kills });
}

// 2) 蓝图时间：价 = clearLp × 10（打满 10 轮）
console.log("\n[2] 一张蓝图要多久（价格 = clearLp×10 =「打满 10 轮换一张图」）");
console.log("  队伍      人数  据点   图价(LP)  一张图耗时");
for (const o of out) {
  const price = Math.round(Pirates.clearLpOf(o.band) * 10);
  const min = o.lp > 0 ? (price / o.lp) * o.min : Infinity;
  const txt = (min < 60) ? min.toFixed(1) + " 分钟" : (min / 60).toFixed(2) + " 小时";
  console.log("  " + o.name.padEnd(8) + String(o.crew).padStart(4) + "  band" + o.band + "  "
    + String(price).padStart(7) + "  " + txt.padStart(12));
}

// 3) 单位时间收益的据点排序（同一队伍同一人数）
console.log("\n[3] 去哪打最划算（同队伍同人数，按 星币/时 排序）");
for (const sq of SQUADS) {
  for (const crew of CREWS) {
    const at = out.filter((o) => o.name === sq.name && o.crew === crew);
    if (at.length < 2) continue;
    const sorted = at.slice().sort((a, b) => b.crPerHour - a.crPerHour);
    const best = sorted[0];
    console.log("  " + sq.name + " " + crew + "人：最佳 band" + best.band
      + "（" + f0(best.crPerHour) + " 星币/时）· "
      + sorted.map((o) => "band" + o.band + " " + f0(o.crPerHour)).join(" · "));
  }
}

// 4) 断言
console.log("\n[4] 断言");
for (const o of out) {
  ok(o.sec > 0 && o.credits > 0 && o.lp > 0, o.name + o.crew + "人 band" + o.band + " 收益为正",
    "cred=" + o.credits + " lp=" + o.lp);
}
for (const band of BANDS) {
  for (const crew of CREWS) {
    const nov = out.find((o) => o.name === "新手队" && o.crew === crew && o.band === band);
    const vet = out.find((o) => o.name === "成熟队" && o.crew === crew && o.band === band);
    if (nov && vet) ok(vet.sec < nov.sec, "band" + band + " " + crew + "人：成熟队比新手队快",
      f2(nov.sec) + " → " + f2(vet.sec) + "s");
  }
}
// ⚠️ 不要断言「每波 ≥ ROUND_SEC」：ROUND_SEC 只是把「每轮伤害」折算成「每秒伤害」的时基
//   （combat.js:79 / 334），不是波间隔下限。敌方血量被连续时间 DPS 打空即可，波可以短于一"轮"。
//   实测 5 人成熟队 band1 是 0.92s/波 —— 这是模型的正确答案，不是 bug。
for (const band of BANDS) {
  for (const crew of CREWS) {
    const arr = [1, 3, 5].map((n) => out.find((o) => o.name === "成熟队" && o.crew === n && o.band === band)).filter(Boolean);
    if (arr.length === 3) {
      ok(arr[0].sec > arr[1].sec && arr[1].sec > arr[2].sec,
        "band" + band + "：人数越多轮时越短（1>3>5 人）",
        arr.map((o) => f2(o.sec) + "s").join(" → "));
    }
  }
}
for (const sq of SQUADS) {
  for (const crew of CREWS) {
    const b1 = out.find((o) => o.name === sq.name && o.crew === crew && o.band === 1);
    const b5 = out.find((o) => o.name === sq.name && o.crew === crew && o.band === 5);
    if (b1 && b5) ok(b5.sec > b1.sec, sq.name + crew + "人：band5 比 band1 慢（更高安等更难）",
      f2(b1.sec) + " → " + f2(b5.sec) + "s");
  }
}

console.log("\n总计 " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
