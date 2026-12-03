import { createRequire } from "module";
const require = createRequire(import.meta.url);
const ALL = { credits: { name: "星币" }, he_gas: { name: "氦同位素" }, fe_alloy: { name: "标准钛材" } };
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
const ids = ["gas_distress_signal", "gas_pirates", "gas_pirates_lowsec", "gas_pirates_null", "gas_pirate_depot", "gas_pirate_depot_2a"];
for (const id of ids) {
  const ev = N.findById(id);
  console.log("REG", id, !!ev, ev && ev.activity, ev && ev.tier, ev && ev.chainOnly === true ? "chainOnly" : "");
}
const ev = N.findById("gas_distress_signal");
function mk() { return { res: {}, debuffs: [], reports: [], members: [{ id: "m1", name: "测试矿工", trait: { id: "war_surgeon" }, skills: { gas: 1e6 } }] }; }
const inst = { factionId: "abyssal_inst", factionName: "深空研究院" };
for (const [i, name] of [[1, "协调救援"], [2, "保持距离"]]) {
  const st = mk(); const r = N.resolveOption(st, ev, i, "m1", () => 0.5, inst);
  console.log("TITLE", name, "→", r.title, "| report", st.reports[0].title);
}
const depot = N.findById("gas_pirate_depot");
console.log("DEPOT_CHAIN", depot.chain.next, "chainNextOption", !!depot.options.find(o => o.chainNext));
