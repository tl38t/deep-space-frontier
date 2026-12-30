import assert from "node:assert/strict";
import {Data, Engine} from "./economy_runtime.mjs";

const S = Engine.Settle, now = Date.now();
const from = "node_121", mid = "node_119", target = "node_125";
function sample() {
  const s = Engine.State.defaultState(now, Data);
  s.frontierPermit.unlocked = true;
  for (const n of s.starMap.nodes) n.trialOpen = true;
  s.base.nodeId = from;
  s.res.fuel = s.base.fuel = 10000;
  for (const n of s.starMap.nodes) n.discovered = [from,mid,target].includes(n.id);
  s.starMap.discovered = [from,mid,target];
  return s;
}
// 扣除同一时段的母舰日常消耗。
function checkFuel(s, ms, cost, initial = 10000) {
  const idle = sample();
  idle.res.fuel = idle.base.fuel = initial;
  S.settle(idle, now + ms);
  assert.ok(Math.abs(idle.base.fuel - s.base.fuel - cost) < 1e-6);
}
let s = sample();
const plan = S.planRoute(s,target);
assert.deepEqual(Array.from(plan.steps,x=>x.to),[mid,target]);
assert.equal(plan.fuel,2800);
S.startRoute(s,target,now);
S.settle(s,now+4999);
assert.equal(s.base.nodeId,from);
S.settle(s,now+5000);
assert.equal(s.base.nodeId,mid);
s = JSON.parse(JSON.stringify(s));
S.settle(s,now+10000);
assert.equal(s.base.nodeId,target);
checkFuel(s,10000,2800);
assert.ok(!s.base.navigation);
s = sample();
S.startRoute(s,target,now);
assert.equal(S.settle(s,now+8*3600000).report.seconds,28800);
assert.equal(s.base.nodeId,target);
checkFuel(s,8*3600000,2800);
s = sample();
s.res.fuel = s.base.fuel = 1100;
S.startRoute(s,target,now);
S.settle(s,now+15000);
assert.equal(s.base.nodeId,mid);
assert.match(s.base.navNotice,/燃料不足/);
checkFuel(s,15000,1000,1100);
s = sample();
S.startRoute(s,target,now);
assert.ok(S.moveBase(s,mid).ok);
assert.ok(!s.base.navigation);
S.settle(s,now+12000);
assert.equal(s.base.nodeId,mid);
const n = Data.StarMap.nodeById(s.starMap,target);
n.discovered = false;
assert.equal(S.planRoute(s,target),null);
n.discovered = true;
n.trialOpen = false;
assert.equal(S.planRoute(s,target),null);
s = sample();
s.base.nodeId = "node_0";
Data.StarMap.nodeById(s.starMap,"node_33").discovered = true;
assert.equal(S.planRoute(s,"node_33").steps[0].gate,true);
S.startRoute(s,"node_33",now);
S.settle(s,now+5000);
checkFuel(s,5000,S.GATE_FUEL);
assert.equal(s.base.nodeId,"node_33");
console.log("navigation OK");
