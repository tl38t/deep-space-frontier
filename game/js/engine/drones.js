(function(root){
  "use strict";
  const {Data,Engine,Core}=root.NSK;
  const def=s=>Data.Ships.shipById(s?.shipId);
  const models=s=>def(s)?.wingLimit || 1;
  function research(state,key){
    const id="drone_"+key;
    return state ? Engine.Tech?.bonusOfNode?.(state,id,id)||0 : 0;
  }
  function gear(state,ship){
    const g={link:0,damage:0,repair:0,ew:0,hit:0,save:0,self:0,drain:0}, amps=[];
    const EI=Core?.EquipInstances;
    const fit=ship.memberId && state?.members?.find(m=>m.id===ship.memberId && m.shipUid===ship.id)?.fitted || ship.fitted;
    for(const slot of ["high","mid","low","rig"]) for(const ref of fit?.[slot]||[]){
      const eq=Data.Equipment.byId(state && EI ? EI.itemIdOf(state,ref) : ref);
      if(!eq?.droneGear) continue;
      const mult=state && EI ? EI.effectMultiplierOf(state,ref) : 1;
      if(eq.group==="amp"){amps.push(eq.droneGear.damage*mult);continue;}
      for(const [k,v] of Object.entries(eq.droneGear)){
        if(k==="link"){g.link+=v;g.save+=Math.max(0,mult-1)*10;}
        else g[k]+=v*mult;
      }
    }
    amps.sort((a,b)=>b-a).slice(0,4).forEach((v,i)=>g.damage+=v*[1,.7,.4,.2][i]);
    return g;
  }
  function capacity(ship,state,g){
    const base=def(ship)?.linkMbps||0;
    return base+(def(ship)?.wingLimit?research(state,"link"):0)+Math.min(Math.floor(base/10)*5,(g||gear(state,ship)).link);
  }
  // 兼容旧版单编队。带宽装备被拆时保留库存归属，超限编队停飞，可一键回收。
  function wings(ship){
    const stored=ship?.droneWing;
    return (Array.isArray(stored)?stored:stored?[stored]:[]).flatMap(w=>{
      const eq=Data.Equipment.byId(w?.id);
      if(!eq?.drone||!Number.isSafeInteger(w.count)||w.count<1)return [];
      return [{...eq.drone,id:eq.id,name:eq.name,count:w.count,used:w.count*eq.drone.mbps}];
    });
  }
  const wing=ship=>wings(ship)[0]||null;
  const used=ws=>ws.reduce((a,w)=>a+w.used,0);
  function limit(ship,eq,state){
    if(!eq?.drone||Data.Ships.shipClassOf(ship?.shipId)<eq.drone.minClass)return 0;
    const rest=models(ship)>1?wings(ship).filter(w=>w.id!==eq.id):[];
    return rest.length>=models(ship)?0:Math.max(0,Math.floor((capacity(ship,state)-used(rest))/eq.drone.mbps));
  }
  function deploy(state,uid,id,count){
    const ship=state.ships.find(s=>s.id===uid),eq=Data.Equipment.byId(id);
    if(!ship||!eq?.drone||!Number.isSafeInteger(count)||count<0)return {ok:false,err:"无效编队"};
    const all=wings(ship),old=all.find(w=>w.id===id);
    if(count>limit(ship,eq,state)&&count>=(old?.count||0))return {ok:false,err:"舰级、型号数量或带宽超限"};
    const stock=state.equipment||={};
    if((stock[id]||0)+(old?.count||0)<count)return {ok:false,err:"库存不足，请先制造无人机"};
    const next=[];
    for(const w of all){
      if(w.id===id||(count && models(ship)===1))stock[w.id]=(stock[w.id]||0)+w.count;
      else next.push({id:w.id,count:w.count});
    }
    if(count){
      stock[id]-=count;
      if(!stock[id])delete stock[id];
      next.push({id,count});
    }
    if(!next.length)delete ship.droneWing;
    else ship.droneWing=next.length===1?next[0]:next;
    return {ok:true};
  }
  function recall(state,ship){
    for(const w of wings(ship))deploy(state,ship.id,w.id,0);
  }
  function prepare(state,m){
    if(!m?.shipUid)return null;
    const ship=state.ships?.find(s=>s.id===m.shipUid);
    if(!ship||ship.shipId!==m.shipId||ship.memberId!==m.id||!ship.droneWing)return null;
    const ws=wings(ship),g=gear(state,ship);
    if(!ws.length||ws.length>models(ship)||used(ws)>capacity(ship,state,g)||ws.some(w=>w.minClass>Data.Ships.shipClassOf(ship.shipId)))return null;
    // Lv1 保留原值，混编按驾驶员计算一次，避免多型号重复叠加。
    const steps=Math.max(0,(Engine.Settle?.skillLvOf(state,m,"droneControl")||1)-1);
    const mixed=ws.length>1?research(state,"swarm"):0;
    g.damage+=research(state,"control")+mixed;
    g.repair+=research(state,"repair")+mixed;
    g.ew+=research(state,"ew");
    g.save+=research(state,"energy");
    g.extra=research(state,"auto")/100;
    g.damage+=steps*2+100*(m.mods?.wingStrike||0);
    g.repair+=steps*2+100*(m.mods?.wingRepair||0);
    g.ew+=steps+100*(m.mods?.wingEW||0);
    return {ws,g,b:def(ship).bonuses||{}};
  }
  function role(w){return w.role||(w.damage?"attack":w.jam?"jam":"shield");}
  function profile(raw,n=0,extra){
    if(!raw)return null;
    const {ws,g,b}=raw;
    const over=Math.min(.6,(g.extra||0)+ws.reduce((v,w)=>v+(w.over||0)*w.count,0));
    const out={...ws[0],raw,parts:[],count:1,damage:0,repair:0,jam:0,mark:0,fuel:0,loot:0,over};
    for(const w of ws){
      // 连续时间战斗按额外行动的期望倍率计入伤害、维修和耗油，不递归触发。
      const rate=w.damage||w.repair?1+(extra??over):1;
      const p={...w,role:role(w),fuel:w.fuel*rate*(1-Math.min(.5,g.save/100+n*.02))};
      if(w.damage){
        p.damage=w.damage*rate*(1+(b.droneDamage||0)+g.damage/100+n*.06);
        p.hit=w.hit+g.hit;
        if(w.drain)p.drain=Math.min(1,w.drain+g.drain/100);
        out.damage+=p.damage*w.count;
      }
      if(w.repair){
        p.repair=w.repair*rate*(1+(b.droneRepair||0)+g.repair/100+n*.06);
        p.self=Math.min(1,.7+g.self/100);
        out.repair+=p.repair*w.count;
      }
      for(const k of ["jam","mark"])if(w[k])out[k]+=w[k]*w.count*(1+g.ew/100+n*.03);
      if(w.loot)out.loot+=w.loot*w.count;
      out.parts.push(p);
    }
    if(ws.length===1){out.count=ws[0].count;for(const k of ["damage","repair","jam","mark","loot"])out[k]/=out.count;}
    return out;
  }
  function fleet(state,members){
    const raws=members.map(m=>prepare(state,m));
    const n=members.some(m=>m.shipId==="minerva")?Math.min(8,new Set(raws.flatMap(r=>r?r.ws.map(role):[])).size):0;
    const byId=new Map(members.map((m,i)=>[m.id,profile(raws[i],n)]));
    const totals={jam:0,mark:0};
    for(const p of byId.values())if(p)for(const k in totals)totals[k]+=p[k]*p.count;
    return {byId,n,...totals};
  }
  const active=(state,m)=>profile(prepare(state,m));
  // 仅给普通货柜判定增加次数，击杀账、声望、票券和首通记录保持原值。
  function salvage(state,result,rng=Math.random){
    const parts=(result.combatants||[]).flatMap(m=>m.scavengers||[]);
    if(!parts.length||!result.kills?.byType)return result.kills;
    const probability=parts.reduce((sum,p)=>sum+p.count*p.loot,0);
    const price=parts.reduce((sum,p)=>sum+p.count*p.loot*p.fuel,0)/probability;
    let budget=Math.max(0,state.base.fuel||0);
    const byType={...result.kills.byType};
    for(const key of Object.keys(byType)){
      const n=Math.min(Math.floor(budget/price),Engine.Cargo.drawCount(byType[key],Math.min(.5,probability),rng));
      byType[key]+=n;
      budget-=price*n;
    }
    Engine.Base.setFuel(state,budget);
    return {...result.kills,byType};
  }
  Engine.Drones={salvage,capacity,models,limit,wing,wings,active,deploy,recall,fleet,profile,role,used};
})(window);
