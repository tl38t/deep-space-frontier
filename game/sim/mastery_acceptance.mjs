// Run from any directory: node game/sim/mastery_acceptance.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sandbox={console};
sandbox.window=sandbox;sandbox.self=sandbox;
const ctx=vm.createContext(sandbox);
for (const [,f] of read('index.html').matchAll(/<script src="(js\/[^"?]+)\?[^"]*"/g))
  if (!f.includes('/ui/')) vm.runInContext(read(f),ctx,{filename:f});
const {Data,Engine:E,Core}=sandbox.NSK,M=E.Mastery, T=Date.UTC(2026,11,16,5);
const spec=JSON.parse(read('../DS-军团精通/01-节点配置.json'));
let pass=0,fail=0;
function test(label,fn){
  try{fn();pass++}catch(e){fail++;console.error('FAIL',label,e.message.slice(0,200))}
}
const copy=o=>JSON.parse(JSON.stringify(o));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' expected '+b);
function fresh(n=180){
  const s=E.State.defaultState(T,Data);
  E.Base.normalize(s);
  s.res.credits=1e8;
  s.tech.hourAwards=Object.fromEntries(Data.Achievements.slice(0,n).map(x=>[x.id,1]));
  M.refresh(s,T);
  return s;
}
function plan(...paths){
  return Object.fromEntries(spec.paths.filter(p=>paths.includes(p.id)).flatMap(p=>p.nodes.map(n=>[n.id,n.maxRank])));
}
function apply(s,nodes){
  const r=M.confirm(s,nodes,{now:s.lastSeen});assert.ok(r.ok,r.err);
}
function full(...paths){const s=fresh();apply(s,plan(...paths));return s}
function reset(s,now=s.lastSeen){
  let r=M.reset(s,{token:M.resetQuote(s,now).token,now});
  assert.ok(r.ok,r.err);
}
for(const p of spec.paths){
  const s=full(p.id);
  for(const n of p.nodes)test('配置和生效等级 '+n.id,()=>{
    const live=M.index().nodes[n.id];
    for(const k of Object.keys(n))assert.equal(live[k],n[k],k);
    assert.equal(M.levelOf(s,n.id),n.maxRank);
  });
  test(p.id+' 满线与称号',()=>{
    assert.equal(M.totals(s).spent,35);assert.ok(M.setTitle(s,p.id).ok);
    reset(s);assert.ok(s.mastery.titles.unlocked[p.id]);assert.equal(M.totals(s).spent,0);
  });
}
for(const n of [0,1,2,179,180])test('成就 '+n,()=>{
  const s=fresh(n);s.tech.hourAwards.unknown=500;assert.equal(M.refresh(s).earned,Math.floor(n/2));
});
test('全来源上限与去重',()=>{
  const s=fresh();s.base.bodyLevel=3;s.frontierPermit.unlocked=s.deepSpacePermit.unlocked=true;
  s.factions.forEach(x=>x.rep=25200);s.members[0].potential.unlocked=true;
  assert.equal(M.refresh(s).earned,120);s.members.shift();s.factions.forEach(x=>x.rep=0);
  assert.equal(M.refresh(s).earned,120);
  assert.ok(!M.validatePlan(s,plan('industry','mining','support','trade')).ok);
});
test('旧档 37 点及二次恢复',()=>{
  const s=fresh(51);s.base.bodyLevel=2;s.frontierPermit.unlocked=true;
  s.factions.filter(x=>x.id!=='sansha').slice(0,2).forEach(x=>x.rep=25200);
  s.members[0].potential.unlocked=true;
  s.mastery={earned:1000000,points:999982,spent:18,nodes:{industry:3,combat:3,piloting:3}};
  for(let i=0;i<2;i++){Core.normalize(s);assert.equal(M.totals(s).available,37);assert.equal(s.mastery.reset.legacyFree,1)}
});
test('终极顺序和非法互锁',()=>{
  const s=fresh(),n={mining_ore:5,mining_gas:5,mining_moon:5,mining_companion:1};
  assert.ok(!M.validatePlan(s,{...n,mining_resonance:1}).ok);apply(s,n);
  assert.ok(!M.validatePlan(s,{...n,mining_companion:0}).ok);
  apply(s,{...n,mining_survey:5,mining_resonance:1});assert.equal(M.totals(s).spent,30);
});
test('重置价格和周一刷新',()=>{
  const s=fresh();
  for(const price of [0,0,100000,500000,2000000,2000000]){
    apply(s,{mining_ore:1});const before=s.res.credits;
    reset(s);assert.equal(before-s.res.credits,price);
  }
  apply(s,{mining_ore:1});
  const t=Date.UTC(2026,11,20,16);assert.equal(M.resetQuote(s,t-1).cost,2000000);assert.equal(M.resetQuote(s,t).cost,0);
});
test('保存失败不扣点',()=>{
  const s=fresh();assert.equal(M.confirm(s,{mining_ore:1},{now:T,save:()=>false}).ok,false);
  assert.equal(M.totals(s).spent,0);
});
test('全采集和伴生余数',()=>{
  const s=full('mining');for(const k of ['ore','gas','moon'])near(M.miningYieldMult(s,k),k==='moon'?1.2:1.32);
  const old=s.res.ni_ore||0;M.companionAdd(s,'fe_ore',1320);near(s.res.ni_ore-old,105);
  reset(s);apply(s,plan('mining'));M.companionAdd(s,'fe_ore',5);near(s.res.ni_ore-old,106);
});
test('返料余数跨洗点',()=>{
  const s=full('industry'),n=s.res.fe_ore||0,c=s.res.credits;
  M.recycleReturn(s,{fe_ore:19,credits:100});reset(s);apply(s,plan('industry'));M.recycleReturn(s,{fe_ore:1});
  near(s.res.fe_ore-n,1);near(s.res.credits,c);
});
test('精炼真实工期与支付快照',()=>{
  const s=fresh();s.res.fe_ore=100;const P=E.Production;
  assert.ok(P.enqueue(s,'smelt','smelt_fe_alloy',1).ok);
  const it=s.base.industry.smeltQueue[0];it.startedAt=T;
  const dur=()=>P.processQueue(s,'smelt',T,E.Base.powerMult(s),it);
  const before=dur();apply(s,plan('industry'));near(dur(),before/1.2);
  assert.ok(!it.paidExtra&&!it.paidRecycle);
});
for(const on of [false,true])test('中途断油 '+(on?'应急供能':'普通'),()=>{
  const s=on?full('support'):fresh();
  E.Base.setFuel(s,E.Base.maintenance(s).hourly/2);
  s.base.industry.smeltQueue=[{recipeId:'smelt_fe_alloy',dur:10000,startedAt:T,repeat:1,done:0}];
  const b=copy(s);
  function work(x,steps){for(const t of steps)E.Settle.settle(x,T+t*1000);return (T+3600000-x.base.industry.smeltQueue[0].startedAt)/1000}
  const a=work(s,[3600]),d=work(b,[1800,3600]);assert.deepEqual([a,d],[on?2700:2340,on?2700:2340]);
});
test('贸易报价与首单',()=>{
  const s=full('trade');s.factions.forEach(x=>x.rep=600);
  for(let i=0;i<5;i++){
    s.factionSupply={version:1,day:Math.floor((Date.now()+288e5)/864e5),counts:{fe_alloy:i}};
    const q=E.FactionShop.quoteSupply(s,'federation','fe_alloy');
    near(q.credits.now,4275*[1,2,3,8,16][i]);near(q.lp.now,4*[1,2,3,8,16][i]);
  }
  assert.ok(M.claimFirstOrder(s,'angel',T).bonus);reset(s);apply(s,plan('trade'));
  assert.ok(!M.claimFirstOrder(s,'angel',T).bonus);assert.ok(M.claimFirstOrder(s,'blood',T).bonus);
});
test('作战与防线边界',()=>{
  const s=full('combat');near(M.combatFireMult(s,'normal'),1.1);near(M.combatFireMult(s,'elite'),1.32);
  near(M.combatHitAdd(s),5);near(M.combatDodgeAdd(s),5);
  assert.ok(M.lastDefenseActive(s,.29)&&!M.lastDefenseActive(s,.30));
});
test('探索参数',()=>{
  const s=full('explore');near(M.exploreSpeedMult(s),1.15);near(M.exploreSuccessAdd(s),.05);
  near(M.probeCostMult(s),.85);near(M.exploreRareMult(s),1.2);near(M.cosmicMult(s),1.5);assert.ok(M.secondParseActive(s));
});
test('演训实际经验',()=>{
  const s=fresh(),m=s.members[0];m.assignment={type:'station',slotType:'habitat',trainSkill:'mining',nodeId:s.base.nodeId};m.status='stationed';
  const b=copy(s);apply(s,plan('management','mining'));
  const gain=x=>{const before=x.members[0].skills.mining;E.Settle.settle(x,T+4000);return x.members[0].skills.mining-before};
  near(gain(s),gain(b)*1.65);
});
test('自然招募与免薪',()=>{
  const s=full('management');const r=E.Recruit.ensureRecruitState(s,Data,T);
  assert.equal(r.candidates.length,3);E.Recruit.refreshDue(s,Data,r.nextFreeAt);
  assert.equal(r.candidates.length,4);assert.ok(r.candidates[3].profile.rank>=2);
  assert.ok(E.Wage.isFreeAt(4,s)&&!E.Wage.isFreeAt(5,s));reset(s);assert.ok(!E.Wage.isFreeAt(4,s));
});
test('首单声望最终半入',()=>{
  const s=full('trade'),q={mode:'dispatch',reward:{credits:100,rep:100}};
  const r=E.Faction.previewReward(s,'angel',q);
  assert.equal(r.credits,120);assert.equal(r.rep,173);
});
test('普通矿实际结算',()=>{
  const s=fresh(),m=s.members[0],node=Data.StarMap.nodeById(s.starMap,s.base.nodeId);
  m.status='dispatched';m.assignment={type:'mine',nodeId:node.id,bodyId:node.bodies.find(x=>x.kind==='belt').id,oreId:'fe_ore'};
  const b=copy(s);apply(s,plan('mining'));
  const gain=x=>{const before=x.res.fe_ore||0;E.Settle.settle(x,T+60000);return x.res.fe_ore-before};
  const base=gain(b);assert.ok(base>0);near(gain(s),1.32*base);
});
test('科技、日薪和招募价格',()=>{
  const s=fresh(),m=s.members[0],t=E.Tech.researchSpeedMult(s),salary=E.Wage.salary(m,s),hire=E.Recruit.priceOf(s,m).credits;
  apply(s,plan('management'));
  near(E.Tech.researchSpeedMult(s),t/1.1);near(E.Recruit.priceOf(s,m).credits,Math.round(hire*.8));
  near(E.Wage.salary(m,s),Math.round(salary*.85));
});
test('后勤岗位与油耗',()=>{
  const s=fresh(),dur=E.Repair.repairDuration(s.members[0].shipId,s);
  apply(s,plan('support'));near(E.Base.maintenance(s).hourly,25.5);
  near(E.Logistics.hopPenaltyOf(s),.15);near(E.Repair.repairDuration(s.members[0].shipId,s),dur/1.25);
  near(M.supportAmmoMult(s),.85);near(M.supportCombatFuelMult(s),.85);
});
test('二次解析只出普通物资',()=>{
  const s=full('explore'),a=Data.ArchaeologyContent;
  let got=0;
  for(let i=0;i<1000;i++){
    const r=E.Archaeology.resolveSecondParse(s,1,null,a.locationOfBand(1),{},a.tierOfBand(1),i);
    if(r){got++;assert.ok(r.kind==='cargo'||r.category==='common_isk')}
  }
  assert.ok(got>0&&got<1000);
});
test('工业实际扣料、洗点后按付款时状态结算',()=>{
  const s=full('industry');
  for(const k of Object.keys(Data.Recipes.COMPONENT[0].in))s.res[k]=10000;
  assert.ok(E.Production.enqueue(s,'manufacture','mk_integrated_hull',1).ok);
  const it=s.base.industry.manufactureQueue[0];it.startedAt=T;
  assert.equal(s.res.fe_alloy,9962);assert.ok(it.paidRecycle&&it.paidExtra);
  reset(s);E.Settle.settle(s,T+200000);
  assert.equal(s.res.fe_alloy,9963);
});
test('双队列超额产出离线一致',()=>{
  const s=full('industry');s.rngSeed=42;s.res.fe_ore=500;s.res.crude_fullerene=500;
  assert.ok(E.Production.enqueue(s,'smelt','smelt_fe_alloy',50).ok);
  assert.ok(E.Production.enqueueFuel(s,'fuel_t1',50).ok);
  for(const key of ['smeltQueue','equipQueue'])s.base.industry[key][0].startedAt=T;
  const b=copy(s);E.Settle.settle(s,T+1500000);
  for(let j=1;j<=150;j++)E.Settle.settle(b,T+j*10000);
  assert.equal(s.mastery.extraSeq,b.mastery.extraSeq);
  assert.equal(s.res.fe_alloy,b.res.fe_alloy);near(s.base.fuel,b.base.fuel);
});
test('旧档额外产出计数迁移、交错结算及中途读档',()=>{
  const a=full('industry');a.rngSeed=42;a.mastery.extraSeq=91;
  delete a.mastery.extraLines;
  let b=copy(a);
  const roll=(s,line)=>M.rollExtra(s,true,line);
  const first=Array.from({length:200},()=>roll(a,'smelt:1'));
  const second=Array.from({length:200},()=>roll(a,'smelt:2'));
  assert.ok(first.some(Boolean)&&second.some(Boolean));
  assert.notDeepEqual(first,second);
  for(let i=0;i<200;i++){
    if(i===90){b=copy(b);M.ensure(b)}
    assert.equal(roll(b,'smelt:2'),second[i]);
    assert.equal(roll(b,'smelt:1'),first[i]);
  }
  assert.equal(b.mastery.extraSeq,491);
  assert.equal(b.mastery.extraLines.counts['smelt:1'],291);
});
console.log({pass,fail});if(fail)process.exitCode=1;
