import assert from "node:assert/strict";
import fs from "node:fs";
const {rows,summary}=JSON.parse(fs.readFileSync(new URL("../../DS-势力委托/04C-双币连续模拟.json",import.meta.url),"utf8"));
const key=r=>[r.stage,r.visits,r.selective,r.seed].join("/");
const groups=Object.groupBy(rows,key);
assert.equal(Object.keys(groups).length,90);
assert.equal(new Set(summary.map(key)).size,90);
for(const s of summary){
 const a=groups[key(s)];
 assert.equal(a.length,30);
 let lp=10000,c=0,fuel=a[0].maintenance;
 for(const [i,x] of a.entries()){
  assert.equal(x.d,i);assert.equal(x.startLP,lp);assert.equal(x.startC,c);
  assert.ok(Math.abs(x.startFuel-fuel)<1e-5);
  lp+=x.earned-x.paid;c+=x.credits;fuel+=x.madeFuel-x.deliveredFuel-x.maintenance;
  assert.ok(Math.abs(fuel-x.endFuel)<1e-5&&fuel>=x.maintenance&&lp>=0);
  assert.equal(x.earned,x.stage==="X"?x.earned:0);
  if(x.stage==="X")assert.ok(Math.abs(x.earned-.15*x.rep)<=(x.fuel+x.fe_alloy+x.ni_alloy)*.5+1e-6);
 }
 assert.equal(lp-10000,s.net);assert.equal(c,s.credits);
}
for(const [id,a] of Object.entries(Object.groupBy(summary,s=>[s.stage,s.visits,+s.selective].join("/")))){
 assert.equal(a.length,3);
 const avg=k=>+(a.reduce((v,r)=>v+r[k],0)/90).toFixed(2);
 console.log(id,avg("credits"),avg("net"),avg("earned"),avg("paid"),avg("orders"),a.reduce((v,r)=>v+r.positive,0),Math.min(...a.map(r=>r.net)),Math.min(...a.map(r=>r.low)));
}
const depleted=summary.filter(s=>s.net < -1000);
console.log("Over 1000 LP spent net",depleted.map(s=>key(s)+"="+s.net).join(", "));
console.log("Both positive",summary.filter(s=>s.net>0&&s.credits>0).length);
for(const s of summary.filter(s=>s.stage==="X"&&s.visits===48)){
 const a=groups[key(s)];
 console.log(key(s),"LP break-even % without rounding",100*s.paid/a.reduce((n,r)=>n+r.rep,0),"net",s.net);
}
