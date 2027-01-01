(function(nsk) {
  "use strict";
  const {Engine:E,Data:D}=nsk; const groups=D.DailyContracts;
  const giftStory={abyssal_inst:"lesson",lone_star:"signature",settlers:"moons",bounty_league:"stamp",fed_navy:"lights"};
  const targets={
    noise:{scan:8}, twins:{paired:2}, lesson:{same:10},
    boxes:{batch:3}, receipts:{types:2}, signature:{dispatch:1},
    bell:{smelt:3}, moons:{ore:5000,smelt:2}, table:{dispatch:1},
    pods:{kill:12}, frigates:{frigate:8}, stamp:{cash:1},
    textbook:{clear:1}, shifts:{kill:6,make:1}, lights:{clear:2}
  };
  const base={credits:45000,rep:180,lp:12};
  const faction=(s,id)=>s.factions.find(f=>f.id===id);
  function bonus(s,id){
    return {
      rep:id==="mining_guild"?!!s.miningGuildContract?.mementos?.gordon_whiskey:!!s.dailyContracts?.tokens?.[id],
      credits:id==="fed_navy" ? !!s.strategicContract?.mementos?.navy_patrol_letter : !!s.weeklyContracts?.tokens?.[id]
    };
  }
  function reward(s,{factionId,reward:r=base}){
    const b=bonus(s,factionId);
    return {...r,rep:b.rep?Math.round(r.rep*1.05):r.rep,credits:b.credits?Math.round(r.credits*1.05):r.credits};
  }
  function tokens(s){
    const mine=D.MiningGuildContract.CONFIG, navy=D.StrategicContract.CONFIG;
    function token(id,key,name,desc,source,credit=false){
      const fac=D.Factions.factionById(id).name;
      return {id:key,name,desc:desc+" · "+fac+"委托"+(credit?"星币":"声望")+" +5%",token:true,
        sourceName:fac+" · "+source,owned:bonus(s,id)[credit?"credits":"rep"],icon:"✦"};
    }
    return [token(mine.factionId,mine.mementoKey,mine.mementoName,mine.mementoDesc,"一场不太公平的赌局"),
      ...Object.entries(groups).map(([id,g])=>token(id,"daily_"+id,g.name,g.desc,g.stories.find(x=>x.id===giftStory[id]).title)),
      token(navy.factionId,navy.mementoKey,navy.mementoName,navy.mementoDesc,"黎明之前",true),
      ...Object.entries(D.WeeklyContracts||{}).map(([id,g])=>token(id,g.token,g.gift,g.desc,g.title,true))];
  }
  function eligible(s,f,id){
    const nodes=(s.starMap?.nodes||[]).filter(n=>n.trialOpen!==false && n.discovered);
    const goals=targets[id];
    if(goals.dispatch) return f.quests?.some(q=>q.mode==="dispatch" && s.members?.some(m=>!m.destroyed));
    if(goals.cash) return f.quests?.some(q=>q.mode==="kill" && !(q.progress>=q.qty));
    if(goals.clear) return nodes.some(n=>n.raid?.band>0 && D.DeathSpace.siteFor(n.raid.band,n.raid.faction)?.ticket);
    if(goals.scan||goals.paired||goals.same) return nodes.flatMap(n=>n.bodies||[]).filter(b=>b.kind==="derelict").length >= (goals.paired||1);
    if(goals.frigate) return nodes.some(n=>n.raid?.band===1);
    if(goals.kill && !nodes.some(n=>n.raid)) return false;
    if(goals.types||goals.make||goals.batch){
      const F=E.Faction, res=F.buildableResourceIds(s);
      return F.buildableEquipIds(s,res).length+F.buildableShipIds(s,res).length+F.buildableBoosterIds(s).length>=(goals.types||1);
    }
    return true;
  }
  function cards(s,at=Date.now()){
    const c=s.dailyContracts||{}, a=c.active, q=E.ContractQuota.inspect(s,"special",at);
    return Object.entries(groups).flatMap(([id,g])=>{
      const f=faction(s,id);
      if(!f) return [];
      const active=a?.fid===id?a:null;
      const pool=c.used?.[id]||[];
      let story;
      if(active) story=g.stories.find(x=>x.id===active.story);
      else {
        const valid=g.stories.filter(x=>eligible(s,f,x.id));
        let choices=valid.filter(x=>!pool.includes(x.id));
        if(!choices.length) choices=valid.filter(x=>x.id!==pool[pool.length-1]);
        if(!choices.length) choices=valid;
        story=choices[(q.day+id.length)%choices.length];
      }
      const key=active?.key||[id,q.day,story?.id].join(".");
      return [{id,story,key,active,available:q.available && f.rep>=600 && !!story,
        rep:f.rep||0,reward:reward(s,{factionId:id}),history:g.stories.filter(x=>c.history?.includes(x.id))}];
    }).sort((x,y)=>Number(!!y.active)-Number(!!x.active));
  }
  function progress(a){
    return Object.entries(targets[a.story]).map(([k,v])=>[k,Math.min(v,Math.floor(a.count[k]||0)),v]);
  }
  function ready(a){return progress(a).every(([,n,m])=>n>=m);}
  function record(s,type,n,key){
    if(s.weeklyContracts?.active) E.WeeklyContracts.record(s,type,n,key);
    const a=s.dailyContracts?.active;
    if(!a || !(n>0)) return;
    const t=targets[a.story], c=a.count;
    if(!t[type] && !(type==="scan" && (t.paired||t.same)) && !(type==="make" && (t.batch||t.types)) && !(type==="match" && t.cash)) return;
    if(ready(a)) return;
    if(type==="dispatch" && key!==a.fid) return;
    if(type==="match" && t.cash){a.matches[key]=true;return;}
    if(type==="cash" && !a.matches[key]) return;
    if(t[type]) c[type]=Math.min(t[type],(c[type]||0)+n);
    if((type==="scan" && (t.paired||t.same)) || (type==="make" && (t.batch||t.types))){
      a.parts[key]=(a.parts[key]||0)+n;
      const values=Object.values(a.parts);
      if(t.paired) c.paired=values.filter(x=>x>=3).length;
      if(t.same) c.same=Math.max(...values);
      if(t.types) c.types=values.length;
      if(t.batch) c.batch=Math.max(...values);
    }
  }
  function kills(s,k,fid){
    const tow=s.weeklyContracts?.active?.route==="tow";
    if(!s.dailyContracts?.active && !tow) return;
    record(s,"kill",(k.normal||0)+(k.elite||0)+(k.boss||0));
    if(tow || s.dailyContracts?.active?.story==="frigates")
      for(const [type,n] of Object.entries(k.byType||{}))
        if(E.Cargo.ENEMY_CARGO_CLASS[fid]?.[type]==="frigate") record(s,"frigate",n);
  }
  function transact(s,action,key,at,save){
    const v=cards(s,at).find(x=>x.key===key);
    if(!v || !v.story || (action==="accept"?!v.available:!v.active)) return "委托已更新，请重新选择";
    const f=faction(s,v.id),oldRep=f.rep,oldCredits=s.res.credits,oldLp=s.res.lp;
    const prev=["dailyContracts","contractQuota","mastery"].map(k=>[k,s[k] && JSON.parse(JSON.stringify(s[k]))]);
    const c=s.dailyContracts??={used:{},history:[],tokens:{}};
    let message;
    try{
      if(action==="accept"){
        if(!E.ContractQuota.take(s,"special",at,key,s.contractQuota.day)) return "今日已接取专项";
        const list=c.used[v.id]??=[];
        if(list.includes(v.story.id)) list.length=0;
        list.push(v.story.id);
        c.active={fid:v.id,story:v.story.id,key,count:{},parts:{},matches:{}};
        message="已接取「"+v.story.title+"」";
      }else{
        if(action!==(ready(v.active)?"claim":"abandon")) return "请核对委托进度";
        if(!E.ContractQuota.finish(s,"special",key)) return "委托记录不符";
        c.active=null;
        message="已放弃专项委托";
        if(action==="claim"){
          const r=v.reward;
          f.rep+=r.rep;
          s.res.credits+=r.credits;
          s.res.lp=(s.res.lp||0)+r.lp;
          E.Mastery?.refresh?.(s);
          if(!c.history.includes(v.story.id)) c.history.push(v.story.id);
          message="星币 +"+r.credits+" · 声望 +"+r.rep+" · LP +"+r.lp;
          const g=groups[v.id];
          if(!c.tokens[v.id] && giftStory[v.id]===v.story.id){
            c.tokens[v.id]=true;
            message+=" · 获得「"+g.name+"」";
          }
        }
      }
      if(save()===true) return message;
    }catch(e){console.error(e);}
    for(const [k,val] of prev) if(val===undefined) delete s[k]; else s[k]=val;
    f.rep=oldRep;s.res.credits=oldCredits;s.res.lp=oldLp;
    return "保存失败，操作已撤销";
  }
  E.DailyContracts={giftStory,bonus,reward,tokens,cards,record,kills,progress,ready,transact};
})(window.NSK);
