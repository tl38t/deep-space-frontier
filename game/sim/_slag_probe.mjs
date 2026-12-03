// 临时核验：ref_slag_blockage 三分支（停炉清理扣钱 / 调整流程成败 / 速学者门槛）+ refine 池加权
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const ALL = { credits: { name: "星币" } };
let SKILL_LV = 80;   // 可调：80 级时 chance=80/80=1，永远成功，测失败分支须调低
const SETTLE = {
  skillLvOf: () => SKILL_LV,
  grantMiningYield: (s, m, min) => { if (!(min > 0)) return 0; s.gained = (s.gained || 0) + min; return min; },
  addDebuff: (s, m, k, mult, dur) => { s.debuffs.push({ kind: k, memberId: m.id, mult, durationSec: dur }); },
  passionMult: () => 1,
  xpMultOf: () => 1,
};
const TRAIT_DEFS = [{ id: "fast_learner", title: "速学者", trait: { id: "fast_learner", name: "速学" } }];

global.window = {
  NSK: {
    Data: { Resources: { ALL, meta: (k) => ALL[k] || { name: k } } },
    Engine: { Settle: SETTLE, State: { TRAIT_DEFS } },
  },
};

const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);

const ev = N.findById("ref_slag_blockage");
console.log("EV", !!ev, "activity=" + ev.activity, "tier=" + (ev.tier || "none"), "weight=" + ev.weight, "opts=" + ev.options.length);

function mk(credits, trait) {
  return {
    res: { credits: credits }, debuffs: [], reports: [],
    members: [{ id: "m1", name: "炉工", skills: {}, trait: trait ? { id: trait } : null }],
  };
}

let st = mk(20000, null);
let r = N.resolveOption(st, ev, 0, "m1", () => 0.5, {});
console.log("STOP   ok=" + r.ok, "credits=" + st.res.credits, "(期望 17000)", "title=" + (st.reports[0] && st.reports[0].title));

st = mk(20000, null);
r = N.resolveOption(st, ev, 1, "m1", () => 0.5, {});
console.log("OK     success=" + r.success, "refXp=" + (st.members[0].skills.refine || 0), "credits=" + st.res.credits, "title=" + (st.reports[0] && st.reports[0].title));

st = mk(20000, null);
SKILL_LV = 16;   // chance = 16/80 = 0.2
r = N.resolveOption(st, ev, 1, "m1", () => 0.95, {});
console.log("FAIL   success=" + r.success, "credits=" + st.res.credits, "(期望 14000)", "title=" + (st.reports[0] && st.reports[0].title));

st = mk(1000, null);
r = N.resolveOption(st, ev, 1, "m1", () => 0.95, {});
console.log("CLAMP  credits=" + st.res.credits, "(期望 0，不出现负库存)");
SKILL_LV = 80;

st = mk(20000, null);
r = N.resolveOption(st, ev, 2, "m1", () => 0.5, {});
console.log("GATE   ok=" + r.ok, "err=" + r.err);

st = mk(20000, "fast_learner");
r = N.resolveOption(st, ev, 2, "m1", () => 0.5, {});
console.log("TRAIT  ok=" + r.ok, "refXp=" + (st.members[0].skills.refine || 0), "credits=" + st.res.credits, "(期望不变)");

// refine 池加权分布（5 条：6/4/5/5/5 = 25）
let seed = 12345;
function rng() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
const cnt = {};
for (let i = 0; i < 500; i++) {
  const p = N.pick("refine", rng, {}, null);
  const k = p ? p.id : "null";
  cnt[k] = (cnt[k] || 0) + 1;
}
console.log("POOL   " + JSON.stringify(cnt), "(权重 6/4/5/5/5 → 120/80/100/100/100)");
