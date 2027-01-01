(function(N){
  "use strict";
  const D=N.Data,E=N.Engine,defs=D.WeeklyContracts;
  const costs={
    repair:{power_core:6,functional_system:6},tow:{fuel:600},
    station:{power_core:8,functional_system:16,fuel:400},
    repairEnd:{integrated_hull:12},stationEnd:{functional_system:24},towEnd:{},report:{}
  };
  const labels={power_core:"动力控制核心",functional_system:"舰船功能组件",integrated_hull:"综合舰体组件",fuel:"燃料"};
  const price={credits:1200000,rep:1200,lp:150};
  function record(s,type,n,key){
    const a=s.weeklyContracts?.active;
    if(!a || !(n>0) || !Number.isFinite(n)) return;
    const p=a.progress;
    function add(k,limit){p[k]=Math.min(limit,(p[k]||0)+n);}
    if(a.stage===1){
      if(a.fid==="salvage_union"){
        if(type==="scan" && key && !key.includes("undefined")) add(key,6);
      }else if(type==="ore") add("ore",30000);
      else if(type==="smelt") add("smelt",12);
    }else if(a.stage===3){
      if(a.route==="tow"){
        if(type==="kill") add("kill",36);
        if(type==="frigate") add("frigate",12);
      }else if(type==="make" && Object.hasOwn(costs[a.route+"End"],key)) add(key,costs[a.route+"End"][key]);
    }
  }
  function progress(s,a){
    const p=a.progress;
    if(a.stage===2) return [];
    if(a.stage===1 && a.fid==="salvage_union"){
      const best=Object.entries(p).sort((x,y)=>y[1]-x[1]).slice(0,2);
      return [0,1].map(i=>{
        const [key,n]=best[i]||["",0];
        const [node,body]=key.split("/");
        const place=s.starMap?.nodes?.find(x=>x.id===node);
        const name=place?.bodies?.find(x=>x.id===body)?.name;
        return [place?[place.name,name||body].join(" · "):key||"遗址 "+(i+1),n,6];
      });
    }
    if(a.stage===1) return [["普通原矿",p.ore||0,30000],["精炼周期",p.smelt||0,12]];
    if(a.route==="tow") return [["敌舰合计",p.kill||0,36],["其中护卫舰",p.frigate||0,12]];
    return Object.entries(costs[a.route+"End"]).map(([k,n])=>["新造"+labels[k],p[k]||0,n]);
  }
  function view(s,fid,at=Date.now()){
    const f=s.factions.find(x=>x.id===fid), cfg=defs[fid];
    if(!f || !Object.hasOwn(defs,fid)) return null;
    const q=E.ContractQuota.inspect(s,"strategic",at);
    const book=s.weeklyContracts, a=book?.active?.fid===fid?book.active:null;
    const key=a?.key||fid+"."+q.period;
    const rows=a?progress(s,a):[];
    const options=!a?[]:a.stage===1?["report"]:a.stage===3?[a.route+"End"]:fid==="federation"?["station"]:["repair","tow"];
    const plans=options.map(action=>{
      const items=Object.entries(costs[action]).map(([id,n])=>{
        const have=Number(id==="fuel"?s.base?.fuel:s.res[id])||0;
        return {id,name:labels[id],n,have};
      });
      return {action,items,ok:rows.every(([,n,m])=>n>=m)&&items.every(i=>i.have>=i.n)};
    });
    return {cfg,fid,key,a,rows,plans,rep:f.rep,permit:s.frontierPermit?.unlocked===true,
      open:q.available&&!s.strategicContract?.active&&!book?.active,period:q.period,
      reward:E.DailyContracts.reward(s,{factionId:fid,reward:price}),log:book?.log?.[fid]||[]};
  }
  function transact(s,key,action,at,save){
    const fid=key.split(".")[0], v=view(s,fid,at);
    const fail=err=>({ok:false,err});
    if(!v || key!==v.key) return fail("合约已更新，请重新查看");
    const {a,plans,period,reward}=v, f=s.factions.find(x=>x.id===fid);
    const plan=plans.find(x=>x.action===action);
    if(action==="accept"){
      if(!v.open||!(v.rep>=3800)||!v.permit) return fail("请核对本周额度、声望和拓荒许可");
    }else if(!a || s.contractQuota.strategic.active!==key || (action!=="abandon"&&!plan?.ok)) return fail("阶段或库存已变化，请核对进度");
    const prev=["weeklyContracts","contractQuota","mastery"].map(k=>[k,s[k]&&JSON.parse(JSON.stringify(s[k]))]);
    const resources={...s.res},fuel=s.base.fuel,rep=f.rep;
    const Q=E.ContractQuota;
    try{
      const c=s.weeklyContracts??={log:{},tokens:{},history:[]};
      const log=c.log[fid]??=[];
      function unlock(id){if(!log.includes(id)) log.push(id);}
      let msg="已接取《"+v.cfg.title+"》";
      if(action==="accept"){
        if(!Q.take(s,"strategic",at,key,period)) throw Error("quota");
        c.active={key,fid,stage:1,progress:{}};
        unlock("first");
      }else if(action==="abandon"){
        if(!Q.finish(s,"strategic",key)) throw Error("quota");
        c.active=null;
        msg="已放弃，已交付物资不退还";
      }else{
        for(const {id,n,have} of plan.items){
          if(id==="fuel") E.Base.setFuel(s,have-n);
          else s.res[id]=have-n;
        }
        unlock(action);
        if(a.stage===3){
          if(!Q.finish(s,"strategic",key)) throw Error("quota");
          s.res.credits+=reward.credits;
          s.res.lp=(s.res.lp||0)+reward.lp;
          f.rep+=reward.rep;
          const first=!c.tokens[fid];
          c.tokens[fid]=true;
          c.history.unshift({key,action,at,reward});
          c.history.length=Math.min(30,c.history.length);
          c.active=null;
          E.Mastery?.refresh?.(s);
          msg="星币 +"+reward.credits+" · 声望 +"+reward.rep+" · LP +"+reward.lp+(first?" · 获得"+v.cfg.gift:"");
        }else{
          if(a.stage===1) unlock("second");
          else {a.route=action;if(action==="station") unlock("delivery");}
          a.stage++;
          a.progress={};
          msg="已进入第"+a.stage+"阶段";
        }
      }
      if(save()===true) return {ok:true,msg};
    }catch(e){console.error(e);}
    for(const [k,val] of prev) if(val===undefined) delete s[k];else s[k]=val;
    for(const k in s.res) if(!(k in resources)) delete s.res[k];
    Object.assign(s.res,resources);s.base.fuel=fuel;f.rep=rep;
    return fail("保存或结算失败，本次操作已撤销");
  }
  E.WeeklyContracts={view,record,transact};
})(window.NSK);
