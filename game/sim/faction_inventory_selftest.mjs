import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const storage = new Map();
const box = {console, btoa, atob, TextEncoder, TextDecoder, localStorage: {
  setItem:(k,v)=>storage.set(k,v), getItem:k=>storage.get(k)??null, removeItem:k=>storage.delete(k)
}};
box.window = box.self = box;
vm.createContext(box);
for (const [,f] of read("index.html").matchAll(/<script src="(js\/[^"?]+)\?[^"]*"/g))
  if (!f.includes("/ui/")) vm.runInContext(read(f), box, {filename:f});
const {Core,Engine:E,Data}=box.NSK, A=Core.AmmoStacks, Q=E.Faction, shop=E.FactionShop;
const t=Date.now(), s=E.State.defaultState(t,Data);
E.Base.normalize(s);
s.res.credits=1e8;
for(const f of s.factions) f.rep=25200;
const f=s.factions.find(x=>x.id==="federation");
function submit(item,qty,ok=true) {
  const q={id:"test",mode:"submit",source:"res",item,qty,reward:{rep:10,credits:10},factionId:f.id};
  f.quests=[q];
  const before=Q.questStockOf(s,q), c=s.res.credits;
  assert.equal(Q.questKeptOnReroll(s,q),ok);
  const result=Q.deliverQuest(s,f.id,q.id);
  assert.equal(result.ok,ok,item+" "+result.err);
  assert.equal(Q.questStockOf(s,q),before-(ok?qty:0));
  assert.equal(Q.deliverQuest(s,f.id,q.id).ok,false);
  assert.equal(s.res.credits,c+(ok?result.reward.credits:0));
}
function buy(key){
  const prod=Data.Supply.products.find(p=>p.key===key);
  const id=prod.factionIds.find(i=>shop.quoteSupply(s,i,key).allowed);
  const q=shop.quoteSupply(s,id,key);
  const r=shop.buySupply(s,id,key,"credits",{day:q.day,bought:q.bought,price:q.credits.now,mult:q.mult,sig:q.sig});
  assert.ok(r.ok,r.err);
  return prod.qty;
}
function produce(id) {
  const p=E.Production;
  const r=id==="fuel_t1"?p.enqueueFuel(s,id,1):p.enqueueAmmo(s,id,1);
  assert.ok(r.ok,r.err);
  s.base.industry.equipQueue[0].startedAt=t;
  p.processAll(s,t+600000);
  assert.equal(s.base.industry.equipQueue.length,0);
}
E.Base.setFuel(s,100);
const hours=E.Base.maintenance(s).hours;
submit("fuel",101,false);
submit("fuel",10);
assert.equal(s.base.fuel,90);
assert.equal(s.res.fuel,90);
assert.ok(E.Base.maintenance(s).hours<hours);
submit("fuel",buy("fuel"));
s.res.crude_fullerene=500;
produce("fuel_t1");
submit("fuel",100);
assert.equal(s.base.fuel,90);
s.res.fe_alloy=s.res.planet_gas=s.res.planet_lava=500;
for(const type of ["laser","missile","cannon"]) {
  const item="ammo_"+type;
  s.res[item]=0;
  s.ammo=s.ammo.filter(x=>x.type!==type);
  const locked=s.res[item];
  A.add(s,{type,tier:"T2",qty:17});
  submit(item,1,false);
  const n=buy(item);
  const reserve=s.ammo.find(x=>x.type===type&&!x.loaded);
  reserve.qty-=5;
  s.ammo.push({...reserve,id:A.nextId(s),qty:5});
  submit(item,n+1,false);
  submit(item,Math.max(1,n-17));
  produce("mk_"+item);
  submit(item,50);
  assert.equal(s.res[item],locked+17);
  assert.equal(A.getSelectedCount(s,type,{onlyTier:"T1"}),locked);
  assert.equal(A.getSelectedCount(s,type,{onlyTier:"T2"}),17);
  assert.equal(Q.questStockOf(s,{item}),0);
}
Core.save(s);
const restored=Core.load();
assert.equal(restored.base.fuel,90);
assert.equal(restored.res.fuel,90);
for(const type of A.TYPES) assert.equal(Q.questStockOf(restored,{item:"ammo_"+type}),0);
E.Settle.settle(restored,restored.lastSeen+60000);
assert.ok(restored.base.fuel<=90 && restored.base.fuel===restored.res.fuel);
console.log("PASS fuel, T1 reserves, T2 protection, purchases, production, reroll, settlement and reload");
