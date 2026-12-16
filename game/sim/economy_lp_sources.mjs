import {Data,Engine,Core,sandbox} from "./economy_runtime.mjs";
import assert from "node:assert/strict";
// Diagnostic only. --strict fails on accounting disparities. No real saves loaded.
const issues=[];
const check=(condition,issue)=>{if(!condition)issues.push(issue)};
const T=Date.UTC(2026,11,16,2),A=Engine.Archaeology,AC=Data.ArchaeologyContent;
sandbox.Date=class extends Date {static now(){return T}};
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(11)});
const base=Engine.State.defaultState(T,Data);
base.lastSeen=T;base.rngSeed=11;base.res.lp=0;base.res.credits=1e7;
Engine.Base.setFuel(base,1e6);
const fresh=()=>structuredClone(base);
const art=AC.artifactsOfTier("I").find(a=>a.category==="common_isk");
function arch(auto,stock){
 const s=fresh(),a=A.ensureArch(s),n=s.starMap.nodes[0],b=n.bodies.find(b=>b.kind==="derelict"),m=s.members[0];
 a.protocols.autoconv=auto;a.probes[AC.DEFAULT_PROBE]=100;a.selectedProbe=AC.DEFAULT_PROBE;
 if(stock){a.artifacts.art_i_lp=1;a.artifacts[art.id]=1}
 m.skills.archaeology=Engine.State.xpAtLevel(40);
 const r=Engine.Dispatch.assign(s,m.id,"explore",{nodeId:n.id,bodyId:b.id,focus:"salvage"});assert.ok(r.ok,r.err);
 Engine.Settle.settle(s,T+1500000);
 if(!auto)A.recycleAll(s,"all");
 return [s.res.lp,s.res.credits,s.archCounter,a.artifacts.art_i_lp||0];
}
const deltas=[];
for(const auto of [false,true]){
 const plus=arch(auto,true),control=arch(auto,false);
 assert.ok(plus[2]>0&&plus[2]===control[2]&&plus[3]===0);
 const delta=[plus[0]-control[0],plus[1]-control[1]];
 console.log("artifact",auto?"auto":"manual",delta);
 deltas.push(delta);
}
assert.deepEqual(deltas[0],[50,art.iskValue]);
check(deltas[1][0]===deltas[0][0]&&deltas[1][1]===deltas[0][1],"artifact-auto-double");
const cargo={};
for(const size of ["S","M","L","XL"]){
 const totals=[];
 for(const seed of [11,29,47]){
 const s=fresh(),C=Engine.Cargo,id=C.itemIdOf(size);s.res[id]=500;
 C.openMany(s,size,500,Core.makeRng(seed));
 const direct=s.res.lp,quote=C.lootQuote(s),sold=C.sellLoot(s);
 assert.equal(s.res[id],0);assert.equal(sold.lp,quote.lp);assert.equal(s.res.lp,direct+sold.lp);
 assert.equal(C.sellLoot(s).lp,0);assert.equal(s.res.lp,direct+sold.lp);
 totals.push(s.res.lp);
 }
 cargo[size]=totals.reduce((a,b)=>a+b)/1500;
 console.log(size,totals,cargo[size]);
}
function fight(ds,overdue=false,tickets=20,focus=false,reserve=0,split=false){
 let s=fresh();const n=s.starMap.nodes[0],m=s.members[0];
 const site=Engine.DeathSpace.siteForNode(s,n.id);
 for(const k of ["combatLaser","defense","capacitor","piloting"])m.skills[k]=Engine.State.xpAtLevel(60);
 s.base.bodyLevel=2;
 m.shipId="sunlance";s.ships.find(x=>x.id===m.shipUid).shipId=m.shipId;
 m.fitted.high=Array.from({length:3},()=>Core.EquipInstances.create(s,"t1_large_laser",[],0));
 m.fitted.mid=[Core.EquipInstances.create(s,"t1_large_shield_booster",[],0)];
 Core.AmmoStacks.add(s,{type:"laser",tier:"T1",qty:100000});
 s.res.ammo_laser+=100000;
 assert.equal(s.res.ammo_laser,Core.AmmoStacks.getAmmoCount(s,"laser"));
 const r=Engine.Dispatch.assign(s,m.id,"combat",{nodeId:n.id});assert.ok(r.ok,r.err);
 if(overdue){s.members.at(-1).salaryState="overdue";assert.equal(Engine.Wage.outputMult(s),.5)}
 s.combatFocus=focus?n.id:null;
 if(ds){s.res[site.ticket]=tickets;s.dsTicketReserve=reserve;assert.ok(Engine.DeathSpace.enter(s,n.id).ok)}
 const api=ds?Engine.DeathSpace:Engine.Combat,fn=api.advance;let raw=0,clears=0;
 api.advance=function(...args){const v=fn(...args);raw+=v.rep||0;clears+=v.dsClears||v.zoneClears||0;return v};
 try{
  if(split){
   delete s.dsRuns[n.id].ticketPaid; // 入场时已付费的旧档
   let i=0;
   while(!clears&&i<180)Engine.Settle.settle(s,T+(++i)*1000);
   assert.equal(clears,1);assert.equal(s.res[site.ticket],tickets-1);
   s=Core.decodeLocalSave(Core.encodeLocalSave(s));
   assert.equal(s.dsRuns[n.id].ticketPaid,false);
   if(split==="focus")s.combatFocus=n.id;
   if(split==="focus")while(s.dsRuns[n.id]&&i<360)Engine.Settle.settle(s,T+(++i)*1000);
   else Engine.Settle.settle(s,T+3600000);
  }else if(focus){for(let i=1;i<=180&&s.dsRuns[n.id];i++)Engine.Settle.settle(s,T+i*1000)}
  else Engine.Settle.settle(s,T+3600000)
 }finally{api.advance=fn}
 if(ds){
  assert.equal(s.res.lp,clears*(site.waveLp*site.waves.length+site.clearLpBonus)*(overdue ? .5 : 1));
  assert.equal(s.res[site.ticket],reserve);
  assert.equal(clears,tickets-reserve);
  assert.ok(!s.dsRuns[n.id]);
 }
 console.log(ds?"deathspace":"raid",{overdue,tickets:ds?tickets:null,focus,raw,lp:s.res.lp,clears:ds?clears:null});
 return {raw,lp:s.res.lp,clears};
}
const raid=fight(false),ds=fight(true),debtRaid=fight(false,true),debtDs=fight(true,true);
assert.ok(raid.raw>0&&ds.raw>0&&debtRaid.raw>0&&debtDs.raw>0);
assert.equal(raid.lp,raid.raw);assert.equal(debtRaid.lp,debtRaid.raw*.5);
check(debtRaid.lp/debtRaid.raw===debtDs.lp/debtDs.raw,"overdue-multiplier-diff");
const off=fight(true,false,1),on=fight(true,false,1,true);
assert.equal(on.clears,1);
fight(true,false,7,false,3);
fight(true,false,7,false,3,true);
fight(true,false,5,false,3,"focus");
fight(true,true,1,true);
check(off.clears===on.clears&&off.lp===on.lp&&ds.clears===20,"prepaid-ticket-offline");
console.log("Findings",issues);
if(process.argv.includes("--strict")&&issues.length)process.exitCode=1;
