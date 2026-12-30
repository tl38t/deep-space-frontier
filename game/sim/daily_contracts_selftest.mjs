// 每日专项与势力信物 · 使用隔离状态
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
  .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));

const storage = {};
const sandbox = {
  URLSearchParams, console, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite,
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
const dc=Engine.DailyContracts, now=Date.now(), state=Engine.State.defaultState(now,Data);
import assert from "node:assert/strict";
const day=86400000;
const steps={
 noise:[["scan",8,"a"]],twins:[["scan",3,"a"],["scan",3,"b"]],lesson:[["scan",10,"b"]],
 boxes:[["make",3,"x"]],receipts:[["make",1,"x"],["make",1,"y"]],signature:[["dispatch",1,"lone_star"]],
 bell:[["smelt",3]],moons:[["ore",5000],["smelt",2]],table:[["dispatch",1,"settlers"]],
 pods:[["kill",12]],frigates:[],stamp:[["match",1,"z"],["cash",1,"z"]],
 textbook:[["clear",1]],shifts:[["kill",6],["make",1,"x"]],lights:[["clear",2]]
};
const ok=()=>true;
for(const f of state.factions){
 f.rep=600;
 f.quests=[{id:"z",mode:"kill",qty:2,progress:0},{mode:"dispatch"}];
}
for(const n of state.starMap.nodes)n.discovered=true;
assert.equal(dc.tokens(state).length,7);
let t=now;
for(const [id,g] of Object.entries(Data.DailyContracts)){
 const seen=new Set();
 for(let i=0;i<3;i++){
   const v=dc.cards(state,t).find(x=>x.id===id);
   assert(v.available,id);
   const story=v.story.id;
   assert(!seen.has(story),id+" "+story);
   seen.add(story);
   assert.match(dc.transact(state,"accept",v.key,t,ok),/已接取/);
   assert(!Engine.MiningGuildContract.view(state,t).canAccept);
   const a=state.dailyContracts.active;
   assert(!dc.ready(a));
   if(story==="frigates") dc.kills(state,{byType:{scout:8}},"angel");
   for(const step of steps[story]) dc.record(state,...step);
   assert(dc.ready(a),story);
   const old=state.res.credits;
   assert.match(dc.transact(state,"claim",v.key,t,()=>false),/撤销/);
   assert.equal(state.res.credits,old);
   assert.match(dc.transact(state,"claim",v.key,t,ok),/星币/);
   dc.transact(state,"claim",v.key,t,ok);
   assert.equal(state.res.credits,old+v.reward.credits);
   assert(!dc.cards(state,t).some(v=>v.available));
   t+=day;
 }
 assert.equal(dc.reward(state,{factionId:id}).rep,189);
}
state.miningGuildContract.mementos.gordon_whiskey=true;
state.strategicContract={mementos:{navy_patrol_letter:true}};
assert.equal(dc.tokens(state).filter(i=>i.owned).length,7);
assert.equal(Engine.MiningGuildContract.view(state,t).reward.rep,189);
const navy=Engine.StrategicContract.view(state,t).reward;
assert.equal(navy.credits,1260000);
assert.equal(navy.rep,1260);
assert.equal(navy.lp,150);
const q={mode:"kill",reward:{rep:100,credits:1000}};
const r=Engine.Faction.previewReward(state,"fed_navy",q,{});
assert.equal(r.rep,105);assert.equal(r.credits,1050);
assert.equal(Engine.Faction.previewReward(state,"angel",q,{}).rep,100);
console.log("PASS 15 stories, 7 tokens, quota, rollback, duplicate claims and rewards");
const sample=Engine.State.defaultState(now,Data);
const council=sample.factions.find(f=>f.id==="settlers");
council.rep=600;
sample.dailyContracts={tokens:{},history:[],used:{settlers:["bell","table"]}};
const offer=dc.cards(sample,now).find(x=>x.id==="settlers");
assert.equal(offer.story.id,"moons");
dc.transact(sample,"accept",offer.key,now,ok);
const miner=sample.members[0];
const node=sample.starMap.nodes.find(n=>n.bodies?.some(b=>Object.keys(b.abundance||{}).some(k=>Data.Resources.ORE[k])));
const body=node.bodies.find(b=>Object.keys(b.abundance||{}).some(k=>Data.Resources.ORE[k]));
const ore=Object.keys(body.abundance).find(k=>Data.Resources.ORE[k]);
miner.assignment={type:"mine",nodeId:node.id,bodyId:body.id,oreId:ore,startedAt:now,eventRoll:0};
miner.status="dispatched";
sample.lastSeen=now;
Engine.Settle.settle(sample,now+600000);
assert(sample.dailyContracts.active.count.ore>0);
assert(Core.save(sample));
const restored=Core.load();
assert.equal(restored.dailyContracts.active.count.ore,sample.dailyContracts.active.count.ore);
assert(!dc.cards(restored,now+day).some(x=>x.available));
dc.record(restored,"ore",5000);
dc.record(restored,"smelt",2);
assert.match(dc.transact(restored,"claim",offer.key,now+day,ok),/小满/);
assert(dc.cards(restored,now+day).some(x=>x.available));
console.log("PASS mining settlement, save/load, overnight carry and next-day quota");
