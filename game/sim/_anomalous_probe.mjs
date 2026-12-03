const ALL = { credits: { name: "星币" }, he_gas: { name: "氦同位素" } };
const TRAIT_DEFS = [{ id: "ghost_signals", trait: { id: "ghost_signals", name: "信号敏感" } }];
const S = {
  grantMiningYield: (s, m, min) => { s.res.he_gas = (s.res.he_gas || 0) + min * 60; return min * 60; },
  addDebuff: (s, m, k, mult, dur) => { s.debuffs.push({ kind: k, memberId: m.id, mult, until: Date.now() + dur * 1000 }); },
  skillLvOf: () => 80,
};
global.window = {
  NSK: {
    Data: { Resources: { ALL, GAS: { he_gas: {} }, meta: k => ALL[k] || { name: k } } },
    Engine: { Settle: S, State: { TRAIT_DEFS } },
  },
};
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);
const ev = N.findById("gas_anomalous_reading");
console.log("EV", !!ev, ev && ev.activity, ev && ev.tier, "opts", ev && ev.options.length);
function mk() {
  return {
    res: {}, debuffs: [], reports: [],
    factions: [{ id: "abyssal_inst", name: "深空研究院", rep: 0 }],
    members: [{ id: "m1", name: "测试矿工", trait: { id: "ghost_signals" }, skills: { gas: 1e6 } }],
  };
}
const inst = { factionId: "abyssal_inst", factionName: "深空研究院" };
let st = mk();
let r = N.resolveOption(st, ev, 0, "m1", () => 0.5, inst);
console.log("SELL", "ok=" + r.ok, "credits=" + st.res.credits, "rep=" + st.factions[0].rep);
console.log("SELL_LINES", JSON.stringify(r.lines));
st = mk(); r = N.resolveOption(st, ev, 1, "m1", () => 0.5, inst);
console.log("SEPARATE_OK", "gas=" + st.res.he_gas, "has15min=" + r.lines.join("").includes("15 分钟"));
st = mk(); r = N.resolveOption(st, ev, 1, "m1", () => 1.5, inst);
console.log("SEPARATE_FAIL", JSON.stringify(st.debuffs.map(d => ({ kind: d.kind, mult: d.mult, memberId: d.memberId }))));
st = mk(); r = N.resolveOption(st, ev, 2, "m1", () => 0.5, inst);
console.log("TRAIT_OPTION", "ok=" + r.ok, "gas=" + st.res.he_gas);
