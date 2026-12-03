// 临时核验：gas_toxic_drift 三分支（撤离停收 / 强制清理成败 / 词条门槛）
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const ALL = {};
const TECH = { addResearchHours: () => ({ ok: true }) };
const SETTLE = {
  skillLvOf: () => 80,
  grantMiningYield: (s, m, min) => { if (!(min > 0)) return 0; s.gained = (s.gained || 0) + min; return min; },
  addDebuff: (s, m, k, mult, dur) => { s.debuffs.push({ kind: k, memberId: m.id, mult, durationSec: dur }); },
  passionMult: () => 1,
  xpMultOf: () => 1,
};
const TRAIT_DEFS = [{ id: "forge_master", title: "冶炼宗师", trait: { id: "forge_master", name: "冶炼宗师" } }];

global.window = {
  NSK: {
    Data: { Resources: { ALL, meta: (k) => ({ name: k }) }, Ships: { maxHpOf: () => ({ shield: 1, armor: 1, structure: 1 }) } },
    Engine: { Settle: SETTLE, Tech: TECH, State: { TRAIT_DEFS } },
  },
};

const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);

const ev = N.findById("gas_toxic_drift");
console.log("EV", !!ev, "activity=" + ev.activity, "tier=" + ev.tier, "opts=" + ev.options.length);

function mk(withTrait) {
  return {
    res: {}, debuffs: [], reports: [], tech: { hourBank: 0 },
    members: [{ id: "m1", name: "测试矿工", skills: {}, hp: { shield: 1, armor: 1, structure: 1 }, trait: withTrait ? { id: "forge_master" } : null }],
  };
}
const inst = {};

let st = mk(true);
let r = N.resolveOption(st, ev, 0, "m1", () => 0.5, inst);
console.log("RETREAT", "ok=" + r.ok, "debuff=" + JSON.stringify(st.debuffs), "gained=" + (st.gained || 0));

SETTLE.skillLvOf = () => 80; // 80/80 = 100% 成功
st = mk(true);
r = N.resolveOption(st, ev, 1, "m1", () => 0.5, inst);
console.log("CLEAN_OK", "success=" + r.success, "debuff=" + st.debuffs.length, "gained=" + (st.gained || 0));

SETTLE.skillLvOf = () => 16; // 16/80 = 20%，rng .9 → 失败
st = mk(true);
r = N.resolveOption(st, ev, 1, "m1", () => 0.9, inst);
console.log("CLEAN_FAIL", "success=" + r.success, "debuff=" + JSON.stringify(st.debuffs));

st = mk(false);
r = N.resolveOption(st, ev, 2, "m1", () => 0.5, inst);
console.log("GATE_BLOCK", "ok=" + r.ok, "err=" + r.err);

st = mk(true);
r = N.resolveOption(st, ev, 2, "m1", () => 0.5, inst);
console.log("GATE_PASS", "ok=" + r.ok, "debuff=" + st.debuffs.length, "gained=" + (st.gained || 0));

// 反证：minutesOfOre 传负数会不会被吞（说明为什么改停收）
st = mk(true);
N.resolveOption(st, ev, 5, "m1", () => 0.5, inst); // 越界选项，预期 ok=false
console.log("OOB", "ok=" + st.reports.length /*报告数*/, "res=" + JSON.stringify(st.res));
