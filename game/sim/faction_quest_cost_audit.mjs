import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
// Run through faction_shop_daily_sim.mjs --cost-audit to share the 4A fixtures.
export function audit({Engine,Data,EF,FS,PROFILES,freshProfile,options,pickStore,BYKEY,clone,OUT,NOW}){
 const P=Engine.Production,B=Engine.Base,rows=[];
 const recipes=[Data.Recipes.FUEL.find(r=>r.id==="fuel_t1"),...Data.Recipes.SMELT.filter(r=>["fe_alloy","ni_alloy"].includes(r.out))];
 for(const p of PROFILES){
  const s=freshProfile(p,11),hourly=B.maintenance(s).hourly;
  const pool=Array.from({length:25},(_,d)=>s.factions.flatMap(f=>options(s,f,"credits-process",d))).flat();
  for(const r of recipes){
   const fuel=r.out==="fuel",[[key,n]]=Object.entries(r.in);
   const qs=pool.filter(q=>q.item===r.out).sort((a,b)=>a.qty-b.qty);
   assert.ok(qs.length);
   const q=qs[Math.floor(qs.length/2)], reward=EF.previewReward(s,q.factionId,q);
   const unit=BYKEY[key].qty;
   function buy(st,cur,count){
    let cost=0;
    for(let i=0;i<count;i++){
     const sid=pickStore(st,key),quote=FS.quoteSupply(st,sid,key);
     const result=FS.buySupply(st,sid,key,cur,{...quote,price:quote[cur].now});
     assert.ok(result.ok,result.err);cost+=result.paid;
    }
    return cost;
   }
   const first=buy(clone(s),"credits",1);
   const costs=[0];
   const orders=qs.map(x=>{
    const raw=Math.ceil(x.qty/r.qty)*n,count=Math.ceil(raw/unit);
    if(costs[count]===undefined)costs[count]=buy(clone(s),"credits",count);
    return {raw,pay:EF.previewReward(s,x.factionId,x).credits,cost:costs[count]};
   });
   const sensitivity=[100,90,80].map(pct=>{
    const pay=x=>Math.round(x.pay*pct/100);
    return {pct,positiveCash:orders.filter(x=>pay(x)>x.cost).length,
     positiveAllocated:orders.filter(x=>pay(x)*unit>first*x.raw).length,
     avgReward:Math.round(orders.reduce((sum,x)=>sum+pay(x),0)/orders.length)};
   });
   const margin=qs.map(x=>EF.previewReward(s,x.factionId,x).credits-first*Math.ceil(x.qty/r.qty)*n/unit).sort((a,b)=>a-b);
   function test(mode){
    const st=clone(s),cold=mode==="cold";
    const batches=Math.ceil(q.qty/r.qty),need=batches*n;
    const cur=mode==="lp"?"lp":"credits";
    const start=st.res[cur];
    if(mode==="own"||cold) st.res[key]=need;
    else buy(st,cur,Math.ceil(need/unit));
    const cost=start-st.res[cur],stock=st.res[key];
    const reserve=cold?0:hourly*24;
    B.setFuel(st,reserve);st.lastSeen=NOW;
    const queue=st.base.industry[fuel?"equipQueue":"smeltQueue"];
    assert.equal(queue.length,0);
    function enqueue(count){
     const x=fuel?P.enqueueFuel(st,r.id,count):P.enqueue(st,"smelt",r.id,count);
     assert.ok(x.ok,x.err);queue[0].startedAt=st.lastSeen;
    }
    enqueue(batches);
    let secs=0,extra=0;
    do{
     while(queue.length){
      secs+=5;assert.ok(secs<86400);
      P.processWithFuel(st,NOW+secs*1000,5);st.lastSeen=NOW+secs*1000;
     }
     if(!fuel||st.base.fuel>=reserve+q.qty)break;
     assert.ok(++extra<=2);
     if(st.res[key]<n){
      if(mode==="own"||cold) st.res[key]+=n;
      else throw Error("insufficient purchased stock");
     }
     enqueue(1);
    }while(true);
    const used=stock+((mode==="own"||cold)?extra*n:0)-st.res[key];
    assert.ok(used>0&&used<=(batches+extra)*n);
    assert.equal(st.res.fuel,st.base.fuel);
    if(!cold)assert.ok(Math.abs(st.base.fuel-reserve+hourly*secs/3600-(fuel?(batches+extra)*r.qty:0))<1e-5);
    const f=st.factions.find(f=>f.id===q.factionId);f.quests=[clone(q)];
    const before=st.res.credits,lp=st.res.lp;
    const result=EF.deliverQuest(st,f.id,q.id);
    assert.ok(result.ok,result.err);
    assert.equal(st.res.credits-before,reward.credits);assert.equal(st.res.lp-lp,reward.lp);
    assert.ok(st.base.fuel>=0&&st.base.fuel===st.res.fuel);
    return {secs,used,cost,extra,left:st.res[key]};
   }
   const own=test("own"),credits=test("credits"),lp=test("lp"),cold=test("cold");
   for(const a of [credits,lp]){assert.equal(a.used,own.used);assert.equal(a.secs,own.secs)}
   const row={stage:p.cfg,item:q.item,samples:qs.length,hourly,sensitivity,qty:q.qty,credits:reward.credits,lp:reward.lp,rep:reward.rep,
    key,unit,first,own,creditsBuy:credits,lpBuy:lp,cold,net:reward.credits-credits.cost,netLP:reward.lp-lp.cost,
    medianAllocatedMargin:Math.round(margin[Math.floor(margin.length/2)]),withinFirst:qs.filter(x=>Math.ceil(x.qty/r.qty)*n<=unit).length};
   rows.push(row);console.log(p.cfg,r.out,qs.length,q.qty,reward.credits,credits.cost,row.net,own.used,own.secs,cold.secs,row.medianAllocatedMargin,row.withinFirst);
  }
 }
 assert.equal(rows.length,15);
 fs.writeFileSync(path.join(OUT,"04B-生产成本明细.json"),JSON.stringify(rows,null,2)+"\n");
}
