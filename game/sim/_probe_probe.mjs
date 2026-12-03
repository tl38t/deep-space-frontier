// 临时核验：gas_abandoned_probe 三选项结算（科研工时 / research 经验 / 炸船扣血）
// 用完即删，不入库。
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const ALL = { credits: { name: "星币" } };
const TECH = {
  addResearchHours(state, sec) {
    state.tech = state.tech || { hourBank: 0 };
    state.tech.hourBank = (Number(state.tech.hourBank) || 0) + sec;
    return { ok: true, addedSeconds: sec, bankSeconds: state.tech.hourBank };
  },
};
const SETTLE = {
  skillLvOf: () => 80,
  grantMiningYield: () => 0,
  addDebuff: (s, m, k, mult, dur) => { s.debuffs.push({ kind: k, memberId: m.id, mult, durationSec: dur }); },
  passionMult: () => 1,
  xpMultOf: () => 1,
};
const SHIPS = { maxHpOf: () => ({ shield: 1000, armor: 500, structure: 500 }) };

global.window = {
  NSK: {
    Data: { Resources: { ALL, meta: (k) => ALL[k] || { name: k } }, Ships: SHIPS },
    Engine: { Settle: SETTLE, Tech: TECH, State: { TRAIT_DEFS: [] } },
  },
};

const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);

const ev = N.findById("gas_abandoned_probe");
console.log("EV", !!ev, "activity=" + (ev && ev.activity), "tier=" + (ev && ev.tier), "opts=" + (ev && ev.options.length));

function mk(withTrait) {
  const m = {
    id: "m1", name: "测试矿工", skills: {}, hp: { shield: 1000, armor: 500, structure: 500 },
    trait: withTrait ? { id: "fast_learner" } : null,
  };
  return { res: {}, debuffs: [], reports: [], tech: { hourBank: 0 }, members: [m] };
}
const inst = { factionId: "abyssal_inst", factionName: "深空研究院" };

// 1) 成功
let st = mk(false);
let r = N.resolveOption(st, ev, 0, "m1", () => 0.5, inst);
console.log("OK_CASE", "ok=" + r.ok, "success=" + r.success,
  "hourBank=" + st.tech.hourBank, "researchXp=" + (st.members[0].skills.research || 0),
  "line=" + r.lines.join(""));

// 2) 失败（rng 0.99，cap80 + skillLv 80 → 成功率 100%，改用 skillLvOf 低值重测）
SETTLE.skillLvOf = () => 1;
st = mk(false);
r = N.resolveOption(st, ev, 0, "m1", () => 0.99, inst);
const m0 = st.members[0];
console.log("FAIL_CASE", "ok=" + r.ok, "success=" + r.success, "hourBank=" + st.tech.hourBank,
  "hp=" + JSON.stringify(m0.hp), "title=" + JSON.stringify(st.reports[0] && st.reports[0].title),
  "line=" + r.lines.join(""));

// 3) 词条门槛（无词条应报错）
st = mk(false);
r = N.resolveOption(st, ev, 1, "m1", () => 0.5, inst);
console.log("GATE_BLOCK", "ok=" + r.ok, "err=" + r.err);

// 4) 词条放行
st = mk(true);
r = N.resolveOption(st, ev, 1, "m1", () => 0.5, inst);
console.log("GATE_PASS", "ok=" + r.ok, "gasXp=" + (st.members[0].skills.gas || 0));

// 5) 继续作业
st = mk(false);
r = N.resolveOption(st, ev, 2, "m1", () => 0.5, inst);
console.log("IDLE", "ok=" + r.ok, "hourBank=" + st.tech.hourBank,
  "anyXp=" + JSON.stringify(st.members[0].skills), "hpIntact=" + (st.members[0].hp.shield === 1000));

// 6) 池子归属
const pool = M.EVENTS.filter((e) => e.activity === "gas" && !e.chainOnly);
console.log("GAS_POOL", pool.length, pool.map((e) => e.id + ":" + e.tier).join(" "));
