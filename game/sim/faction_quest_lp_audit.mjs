import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fork} from "node:child_process";
// Invoke via faction_shop_daily_sim.mjs --lp-audit
export async function audit({Engine,Data,EF,FS,Core,PROFILES,freshProfile,pickStore,BYKEY,clone,OUT,sandbox,setTime}){
 const P=Engine.Production,B=Engine.Base,day=86400000,start=Date.UTC(2026,11,15,16);
 const recipes=Object.fromEntries([Data.Recipes.FUEL.find(r=>r.id==="fuel_t1"),...Data.Recipes.SMELT.filter(r=>["fe_alloy","ni_alloy"].includes(r.out))].map(r=>[r.out,r]));
 const rows=[],summary=[],quick=process.argv.includes("--quick");
 function run(p,seed,visits,selective){
  setTime(start);sandbox.Math.random=Core.makeRng(seed);
  const st=freshProfile(p,seed),reserve=B.maintenance(st).hourly*24;
  st.res.lp=10000;st.res.credits=0;B.setFuel(st,reserve);st.lastSeen=start;
  const first=rows.length,held=new Map(),ind=st.base.industry;
  for(let d=0;d<(quick?3:30);d++){
   const row={stage:p.cfg,seed,visits,selective,d,startLP:st.res.lp,startC:st.res.credits,startFuel:st.base.fuel,paid:0,earned:0,credits:0,rep:0,fuel:0,fe_alloy:0,ni_alloy:0,bought:{},madeFuel:0,deliveredFuel:0};
   const end=start+(d+1)*day;
   function plan(item,qty){
    const r=recipes[item],[[key,n]]=Object.entries(r.in),fuel=item==="fuel";
    const batches=Math.max(0,Math.ceil((qty+(fuel?reserve+(end-st.lastSeen)*reserve/day:0)-EF.questStockOf(st,{item,source:"res"})-1e-6)/r.qty));
    const count=Math.ceil((batches*n-st.res[key])/BYKEY[key].qty);
    let price=0;const purchases=[];
    if(count>0){
     const shadow={...st,res:{...st.res},factionSupply:clone(st.factionSupply||{})};
     for(let i=0;i<count;i++){
      const sid=pickStore(shadow,key);if(!sid)return null;
      const q=FS.quoteSupply(shadow,sid,key);if(!q.lp.can)return null;
      price+=q.lp.now;shadow.res.lp-=q.lp.now;shadow.factionSupply.counts[key]=q.bought+1;
      purchases.push({sid,q});
     }
    }
    return {price,execute(){
     for(const {sid,q} of purchases){
      const result=FS.buySupply(st,sid,key,"lp",{...q,price:q.lp.now});
      assert.ok(result.ok,result.err);assert.equal(result.paid,q.lp.now);
      row.paid+=result.paid;row.bought[key]=(row.bought[key]||0)+1;
     }
     if(!batches)return;
     const res=fuel?P.enqueueFuel(st,r.id,batches):P.enqueue(st,"smelt",r.id,batches);
     assert.ok(res.ok,res.err);
    }};
   }
   for(let i=0;i<visits;i++){
    const now=start+d*day+i*day/visits;setTime(now);assert.equal(st.lastSeen,now);
    EF.refreshFactions(st,now);
    const relevant=q=>q.mode==="submit"&&Object.hasOwn(recipes,q.item);
    for(const f of st.factions){
     if(!f.quests.length)continue;
     if(!held.has(f.id)&&!f.quests.some(relevant)&&EF.questRefreshRemaining(st,now)>0)EF.rerollFaction(st,f.id,now);
     for(const q of f.quests.slice()){
      if(!relevant(q)){EF.abandonQuest(st,f.id,q.id,now);continue}
      const fuel=q.item==="fuel",queue=fuel?ind.equipQueue:ind.smeltQueue;
      if(held.has(f.id)&&held.get(f.id)!==q.id)continue;
      if(queue.length)continue;
      if([...held].some(([id])=>id!==f.id&&st.factions.find(x=>x.id===id).quests.some(x=>x.id===held.get(id)&&x.item===q.item)))continue;
      const ready=fuel&&held.has(f.id)&&st.base.fuel>=reserve+q.qty-1e-6;
      const offer=ready?{price:0,execute(){}}:plan(q.item,q.qty);
      if(!offer||(selective&&offer.price>EF.previewReward(st,f.id,q).lp)){
       assert.ok(!held.has(f.id));EF.abandonQuest(st,f.id,q.id,now);continue;
      }
      offer.execute();
      if(queue.length){held.set(f.id,q.id);continue}
      const result=EF.deliverQuest(st,f.id,q.id);assert.ok(result.ok,result.err);
      held.delete(f.id);row[q.item]++;row.earned+=result.reward.lp;row.credits+=result.reward.credits;row.rep+=result.reward.rep;
      if(fuel)row.deliveredFuel+=q.qty;
     }
    }
    if(i===0&&!ind.equipQueue.length){const upkeep=plan("fuel",0);assert.ok(upkeep,JSON.stringify(row));upkeep.execute()}
    const next=now+day/visits,before=st.base.fuel;setTime(next);
    P.processWithFuel(st,next,(next-now)/1000);st.lastSeen=next;
    const made=st.base.fuel-before+reserve/visits;
    assert.ok(Math.abs(made/100-Math.round(made/100))<1e-6);
    row.madeFuel+=Math.round(made);
    assert.ok(st.base.fuel>0);assert.equal(st.res.fuel,st.base.fuel);
   }
   assert.ok(st.base.fuel>=reserve-1e-5);
   assert.ok(Math.abs(st.base.fuel-row.startFuel-row.madeFuel+row.deliveredFuel+reserve)<1e-5);
   assert.equal(st.res.lp,row.startLP+row.earned-row.paid);
   assert.equal(st.res.credits,row.startC+row.credits);
   for(const [k,n] of Object.entries(row.bought))assert.ok(n<=BYKEY[k].limit);
   rows.push({...row,net:row.earned-row.paid,endFuel:st.base.fuel,maintenance:reserve,pending:held.size});
  }
  const a=rows.slice(first),sum=k=>a.reduce((s,x)=>s+x[k],0);
  const stat={stage:p.cfg,visits,selective,seed,credits:sum("credits"),net:sum("net"),paid:sum("paid"),earned:sum("earned"),positive:a.filter(x=>x.net>0&&x.credits>0).length,low:Math.min(...a.map(x=>x.startLP-x.paid)),orders:sum("fuel")+sum("fe_alloy")+sum("ni_alloy"),pending:held.size};
  summary.push(stat);console.log(p.cfg,visits,+selective,seed,stat.credits,stat.net,stat.orders);
 }
 if(quick){for(const p of PROFILES)for(const selective of [false,true])run(p,11,6,selective);return}
 if(process.send){
  const [stage,seed]=process.argv.slice(-2);
  for(const visits of [2,6,48])for(const selective of [false,true])run(PROFILES.find(p=>p.cfg===stage),+seed,visits,selective);
  await new Promise(resolve=>process.send({rows,summary},resolve));return;
 }
 const parts=await Promise.all(PROFILES.flatMap(p=>[11,29,47].map(seed=>new Promise((resolve,reject)=>{
  const child=fork(process.argv[1],["--lp-audit",p.cfg,String(seed)],{stdio:["ignore","ignore","inherit","ipc"]});
  let data;child.on("message",m=>data=m);child.on("error",reject);
  child.on("exit",code=>code===0&&data?resolve(data):reject(Error(p.cfg+" "+seed+" failed")));
 }))));
 for(const part of parts){rows.push(...part.rows);summary.push(...part.summary)}
 assert.equal(rows.length,2700);
 fs.writeFileSync(path.join(OUT,"04C-双币连续模拟.json"),JSON.stringify({summary,rows})+"\n");
 console.log("PASS",rows.length,summary.length);
}
