import { createRequire } from "module";
const require = createRequire(import.meta.url);
const ALL = { credits: { name: "星币" }, he_gas: { name: "氦同位素" } };
const TRAIT_DEFS = [{ id: "war_surgeon", trait: { id: "war_surgeon", name: "战术素养" } }];
const S = {
  grantMiningYield: (s, m, min) => { s.res.he_gas = (s.res.he_gas || 0) + min * 60; return min * 60; },
  addDebuff: (s, m, k, mult, dur) => { s.debuffs.push({ kind: k, memberId: m.id, mult, until: Date.now() + dur * 1000 }); },
  skillLvOf: () => 80,
};
global.window = { NSK: {
  Data: { Resources: { ALL, GAS: { he_gas: {} }, meta: k => ALL[k] || { name: k } } },
  Engine: { Settle: S, State: { TRAIT_DEFS } },
} };
const N = require("../js/narrative/events.js");
const M = require("../js/narrative/mining-events.js");
N.registerEvents(M.EVENTS);
const ev = N.findById("gas_distress_signal");
console.log("EV", !!ev, ev && ev.activity, ev && ev.tier, "opts", ev && ev.options.length,
  "descKeys", ev && ev.options.filter(o => "desc" in o).length);
function mk() { return { res: {}, debuffs: [], reports: [], members: [{ id: "m1", name: "测试矿工", trait: { id: "war_surgeon" }, skills: { gas: 1e6 } }] }; }
const inst = { factionId: "abyssal_inst", factionName: "深空研究院" };
let st = mk(); let r = N.resolveOption(st, ev, 0, "m1", () => 0.5, inst);
console.log("HELP_OK", "ok=" + r.ok, "gas=" + st.res.he_gas, "title=" + r.title, "has30min=" + r.lines.join("").includes("30 分钟"));
st = mk(); r = N.resolveOption(st, ev, 0, "m1", () => 1.5, inst);
console.log("HELP_FAIL", JSON.stringify(st.debuffs.map(d => ({ kind: d.kind, mult: d.mult, memberId: d.memberId }))), "title=" + r.title);
st = mk(); r = N.resolveOption(st, ev, 1, "m1", () => 0.5, inst);
console.log("COORDINATE", "ok=" + r.ok, "gas=" + st.res.he_gas);
st = mk(); r = N.resolveOption(st, ev, 2, "m1", () => 0.5, inst);
console.log("KEEP_DIST", "ok=" + r.ok, "gas=" + (st.res.he_gas || 0), "debuffs=" + st.debuffs.length);
