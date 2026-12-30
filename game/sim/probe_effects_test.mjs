import assert from "node:assert/strict";
import {Data, Engine, Core} from "./economy_runtime.mjs";

const now = Date.now(), A = Engine.Archaeology, S = Engine.Settle;
const s = Engine.State.defaultState(now, Data);
const m = s.members[0], n = s.starMap.nodes[0], body = n.bodies.find(b => b.kind === "derelict");
const arch = A.ensureArch(s);
const scan = () => A.scanStrength(m, null, s);
const chance = () => A.successChance(m, body, "salvage", null, s);
const period = () => S.archaeologyPeriod(s, m, n.id, body.band);
const base = [scan(), chance(), period()];
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-7, x+" vs "+y);
for (const p of Data.ArchaeologyContent.PROBES) {
  arch.selectedProbe = p.id;
  arch.probes = {[p.id]:1};
  near(scan(),base[0]+p.scanBonus);
  near(chance(),Math.min(.95,base[1]+p.scanBonus/100));
  near(period(),base[2]*(1-p.cycleReduction));
}
// 第一轮的随机数落在基础与强化成功率之间，验证扣掉最后一支后仍用强化值。
arch.selectedProbe = "faction_probe_iii";
arch.probes = {faction_probe_iii:1, core_probe_i:20};
s.archCounter = 0;
for (let seed=1;seed<100000;seed++) {
  const roll = Core.makeRng((seed ^ 0xA21C) >>> 0)();
  if (roll > base[1] && roll < chance()) { s.rngSeed=seed; break; }
}
const copy = structuredClone(s);
assert.ok(A.cycle(s,m,body,"salvage").success);
assert.equal(A.selectedProbeOf(s).id,"core_probe_i");
near(period(),base[2]);
const first = Math.round(base[2]*850);
const end = first + Math.round(base[2]*930);
Engine.Dispatch.assign(copy,copy.members[0].id,"explore",{nodeId:n.id,bodyId:body.id,focus:"salvage"});
const online = structuredClone(copy);
S.settle(copy,now+end);
S.settle(online,now+first);
S.settle(online,now+end);
for(const state of [copy,online]) {
  assert.equal(state.archCounter,1);
  assert.equal(state.archaeology.probes.core_probe_i,20);
  near(state.members[0].assignment.exploreProgress,.93);
}
console.log("probe effects OK");
