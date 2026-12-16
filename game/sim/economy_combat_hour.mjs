import {Data,Engine,Core,sandbox} from "./economy_runtime.mjs";
import assert from "node:assert/strict";
const T=Date.UTC(2026,11,16,2),A=Core.AmmoStacks,DS=Engine.DeathSpace;
sandbox.Date=class extends Date {static now(){return T}};
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(11)});
const base=Engine.State.defaultState(T,Data);
const ammoRecipe=Data.Recipes.AMMO.find(r=>r.id==="mk_ammo_laser");
const fuelRecipe=Data.Recipes.FUEL.find(r=>r.id==="fuel_t1");
const profiles=[
 ["raylight",10,"small",2,0],
 ["dawnlight",35,"medium",3,1],
 ["sunlance",60,"large",3,2],
 ["firmament",85,"capital",3,3]
];
function sample(band,profile,ds,seed,count) {
 sandbox.Math.random=Core.makeRng(seed);
 const [ship,lv,size,guns,core]=profiles[profile],s=structuredClone(base);
 s.rngSeed=seed;s.lastSeen=T;s.res.credits=1e7;s.res.lp=0;
 s.base.bodyLevel=core;Engine.Base.setFuel(s,1e6);
 s.frontierPermit={unlocked:true};s.deepSpacePermit={unlocked:true};Engine.FrontierPermit.sync(s);
 const n=s.starMap.nodes.find(n=>n.raid?.band===band&&n.raid.faction==="angel")||s.starMap.nodes.find(n=>n.raid?.band===band);
 assert.ok(n);s.base.nodeId=n.id;
 const site=DS.siteForNode(s,n.id),m=s.members[0];
 if(count>1){
  s.tech.levels.combat_squad_1=1;s.tech.levels.combat_squad_2=1;
  assert.ok(Engine.Tech.squadCapacity(s)>=count);
 }
 for(const m of s.members.slice(0,count)){
 let hull=s.ships.find(x=>x.id===m.shipUid&&x.memberId===m.id);
 if(!hull){hull={id:"test_"+m.id,memberId:m.id,nodeId:n.id,status:"idle",enhancementLevel:0};s.ships.push(hull)}
 m.shipUid=hull.id;m.pendingHull=false;m.shipId=hull.shipId=ship;
 for(const k of ["combatLaser","defense","capacitor","piloting"])m.skills[k]=Engine.State.xpAtLevel(lv);
 m.fitted.high=Array.from({length:guns},()=>Core.EquipInstances.create(s,"t1_"+size+"_laser",[],0));
 m.fitted.mid=[Core.EquipInstances.create(s,size==="capital"?"t1_capital_shield_array":"t1_"+(size==="small"?"":size==="medium"?"medium_":"large_")+"shield_booster",[],0)];
 m.hp=Data.Ships.maxHpOf(m,s);
 const r=Engine.Dispatch.assign(s,m.id,"combat",{nodeId:n.id});assert.ok(r.ok,r.err);
 }
 A.add(s,{type:"laser",tier:"T1",qty:100000});s.res.ammo_laser+=100000;assert.equal(A.getAmmoCount(s,"laser"),s.res.ammo_laser);
 const ammo=A.getAmmoCount(s,"laser"),fuel=s.base.fuel,maintenance=Engine.Base.maintenance(s).hourly;
 s.combatFocus=null;
 if(ds){assert.ok(site);s.res[site.ticket]=100;s.dsTicketReserve=0;assert.ok(DS.enter(s,n.id).ok)}
 const api=ds?DS:Engine.Combat,fn=api.advance;let result;
 api.advance=(...args)=>result=fn(...args);
 try{Engine.Settle.settle(s,T+3600000)}finally{api.advance=fn}
 assert.ok(result);assert.equal(s.res.lp,result.rep);
 const spent=ds?100-s.res[site.ticket]:0;
 if(ds)assert.equal(spent,result.dsClears+(s.dsRuns[n.id]?.ticketPaid?1:0));
 const out={count,band,ship,ds,seed,faction:n.raid.faction,sec:Math.round(result.fightSec),waves:result.waves,credits:s.res.credits-1e7,lp:s.res.lp,
 ammo:ammo-A.getAmmoCount(s,"laser"),fuel:Math.round(fuel-s.base.fuel-maintenance),maintenance,spent,clears:ds?result.dsClears:s.combatClears?.[n.id]||0,status:m.status};
 assert.ok(out.ammo>=0&&out.fuel>=0);
 const a=Math.ceil(out.ammo/ammoRecipe.qty),b=Math.ceil((fuel-s.base.fuel-1e-6)/fuelRecipe.qty);
 out.workMin=(a*ammoRecipe.dur+b*fuelRecipe.dur)/60;
 out.titanium=a*ammoRecipe.in.fe_alloy;
 out.gas=a*ammoRecipe.in.planet_gas;
 out.fullerene=b*fuelRecipe.in.crude_fullerene;
 return out;
}
const rows=[];
for(const count of [1,3])for(let i=1;i<=5;i++)for(const ds of [false,true])for(const seed of [11,29,47])rows.push(sample(i,Math.min(i-1,3),ds,seed,count));
const keys=["sec","waves","credits","lp","ammo","fuel","maintenance","spent","clears","workMin","titanium","gas","fullerene"];
console.log("crew band ship mode faction",keys.join(" "),"status");
for(const a of Object.values(Object.groupBy(rows,r=>r.count+"-"+r.band+"-"+r.ds))){
 const avg=k=>Math.round(a.reduce((n,r)=>n+r[k],0)/a.length);
 console.log(a[0].count,a[0].band,a[0].ship,a[0].ds?"DS":"raid",a[0].faction,...keys.map(avg),[...new Set(a.map(x=>x.status))].join("/"));
}

assert.equal(rows.length,60);

