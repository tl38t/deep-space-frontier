(function(N){
  "use strict";
  const C=N.Engine.CheckIn, gifts=N.Data.CheckIn;
  let ctx, box, owner, view, shownDay, busy=false, confirming=false, message="";
  const blocked=()=>ctx.persistence?.tempReadOnly || ctx.persistence?.switching || ctx.persistence?.deleting;
  const free=()=>N.Engine.AdFree?.isActive(owner,ctx.persistence?.deviceId);
  const esc=t=>String(t).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const quantity=r=>r.kind==="hours"?r.qty+" 小时":r.qty>=1000?r.qty/1000+"K":"×"+r.qty;
  function icon(r){
    if(r.icon) return '<img alt="" src="assets/icons/'+r.icon+'.webp">';
    return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5">'+
      (r.kind==="points"?'<path d="M24 3L43 14V34L24 45L5 34V14Z M24 12L27 21L36 24L27 27L24 36L21 27L12 24L21 21Z"/>':
      '<circle cx="24" cy="26" r="17"/><path d="M24 14V26L33 31M18 4H30M24 4V9"/>')+'</svg>';
  }
  function draw(){
    const c=owner.checkIn, v=C.status(owner), r=gifts[view-1];
    shownDay=v.day;
    const repeated=x=>c.progress<30 && c.special.includes(x.day) && x.day>v.progress;
    const buttons=gifts.map(x=>{
      const done=x.day<=v.progress, today=!v.claimed && !v.blocked && v.next===x.day;
      const label=({ship:"三选一",rare:"稀有团员",epic:"史诗团员",relic:"宇宙奇珍"})[x.kind]||quantity(x);
      return '<button data-day="'+x.day+'" class="ci-cell '+(x.special||x.day===30?'bonus ':'')+(done?'done ':'')+(today?'today ':'')+'" aria-pressed="'+(view===x.day)+'" aria-label="第'+x.day+'天 '+x.name+' '+quantity(x)+'"><small>'+(today?'今日':String(x.day).padStart(2,'0'))+'</small>'+icon(x)+'<span>'+(repeated(x)?'本轮已领':label)+'</span></button>';
    }).join("");
    const pending=c.pending.map((p,i)=>{
      const ship=p.kind==="ship";
      return '<div class="ci-pending">第 '+(p.cycle+1)+' 轮 · '+gifts[p.day-1].name+
        (ship?C.ships.map((id,j)=>'<button data-get="'+i+'" data-ship="'+id+'">'+N.Data.Ships.shipById(id).name+' · '+["护盾激光","装甲导弹","结构火炮"][j]+'</button>').join(""):
        '<button data-get="'+i+'">领取团员</button>')+'</div>';
    }).join("");
    let actions="";
    if (blocked()) actions="当前存档不可写，请恢复正常存档后领取。";
    else if(v.blocked) actions="设备时间早于上次签到，请检查时间设置。";
    else if(v.claimed) actions=v.progress===30?"本轮已完成，明天开启下一轮":"今日已签到";
    else if(v.broken) actions=confirming?
      '<p>确定放弃 '+v.progress+' 天进度，重新领取第 1 天补给吗？本轮已领的特殊奖励不会重发。</p><button data-do="back">取消</button><button data-do="restart">确认重新开始</button>':
      '<p>补给中断 · 已缺席 '+(v.day-c.lastClaimDay-1)+' 天。复连后直接领取第 '+v.next+' 天补给，不补发缺席奖励。</p><button class="ci-main" data-do="resume">'+(free()?'免广复连并领取':'观看广告复连并领取')+'</button><button data-do="confirm">重新开始</button>';
    else actions='<button class="ci-main" data-do="'+(view===v.next?'normal':'back')+'">'+(view!==v.next?'返回今日补给':repeated(r)?'签到并继续进度':'领取今日补给')+'</button>';
    const tip=repeated(r)?"本轮已领取，重新签到仅推进进度。":({
      relic:"随机获得一件宇宙奇珍，重复时转为 5 分钟小型提取剂。",
      ship:"疾风级、血刺级、暗影级任选一艘。",rare:"名册已满时暂存，空出位置后可领。",
      epic:"名册已满时暂存，空出位置后可领。",hours:"自动存入科研工时账户。",
      chip:"可在科研舱解码。",large:"每个提供 30 分钟脑突触加速。",points:"用于军团精通。"
    })[r.kind]|| (r.kind.startsWith("art_")?"制造改装件所需的考古材料。":"领取后直接入库。");
    box.innerHTML='<header><strong>星疆补给计划</strong><b>连续签到 '+v.progress+' / 30</b><button data-do="close" aria-label="关闭">×</button></header>'+
      '<progress max="30" value="'+v.progress+'"></progress><div class="ci-layout"><div class="ci-grid">'+buttons+'</div><section>'+
      '<div class="ci-gift">'+icon(r)+'<div><small>第 '+view+' 天'+(view<=v.progress?' · 已签到':'')+'</small><h3>'+r.name+' '+quantity(r)+'</h3><p>'+tip+'</p></div></div>'+
      '<div class="ci-actions">'+(busy?'正在处理，请稍候…':actions)+'</div><div role="status">'+esc(message)+'</div>'+pending+
      '<details><summary>签到规则 · 北京时间零点刷新</summary>连续签到 30 天后开启下一轮。断签可看一次广告复连，或从第 1 天重新开始。团员、舰船、精通点及奇珍每档每轮限领一次。暂存的奖励可跨轮领取。</details></section></div>';
    if(busy||blocked()) box.querySelectorAll("[data-get]").forEach(b=>b.disabled=true);
  }
  async function act(e){
    const b=e.target.closest("button");
    if(!b||busy||owner!==ctx.state()) return;
    const mode=b.dataset.do;
    if(mode==="close"){box.close();return;}
    const v=C.status(owner);
    message="";
    if(shownDay!==v.day){view=v.next;confirming=false;draw();return;}
    if(b.dataset.day){view=Number(b.dataset.day);confirming=false;draw();return;}
    if(mode==="confirm"||mode==="back"){confirming=mode==="confirm";view=v.next;draw();return;}
    if(blocked()) return;
    busy=true;draw();
    const st=owner;
    try{
      if(mode==="resume"&&!free()){
        const ad=window.getAdStatus?.();
        if(ad?.mode!=="taptap"||!ad.connected||!window.showRewardedAd) throw Error("广告暂不可用，进度已保留，请稍后重试");
        const result=await window.showRewardedAd("rewarded_default",{});
        if(!result?.rewarded) throw Error("未完成广告，进度已保留");
      }
      if(ctx.state()!==st||blocked()||ctx.story()) throw Error("存档状态已变化，请重新打开签到");
      // 在副本中发放，写入失败时保留原进度。仅合并奖励涉及的字段。
      const kind=b.dataset.get!==undefined ? st.checkIn.pending[Number(b.dataset.get)]?.kind
        : gifts[mode==="restart"?0:v.next-1].kind;
      const fields=["checkIn",...({
        credits:["res"],fuel:["base","res"],hours:["tech"],points:["mastery"],
        large:["adBuffs"],chip:["res"],relic:["implants","res","adBuffs"],
        rare:["members"],epic:["members"],ship:["ships"]
      }[kind]||["archaeology"])];
      const staged={...st};
      for(const k of fields) {
        if(st[k]==null) continue;
        if(k==="members"||k==="ships") staged[k]=st[k].slice();
        else if(k==="base"||k==="res") staged[k]={...st[k]};
        else staged[k]=JSON.parse(JSON.stringify(st[k]));
      }
      const result=b.dataset.get!==undefined?C.receive(staged,Number(b.dataset.get),b.dataset.ship):C.claim(staged,mode,v.day);
      const old={};
      for(const k of fields){old[k]=st[k];st[k]=staged[k];}
      let accepted=false;
      try{accepted=ctx.persistence?ctx.persistence.save(st):N.Core.save(st);}
      finally{if(!accepted) Object.assign(st,old);}
      if(!accepted) throw Error("保存失败，未领取，请重试");
      message=result;
      confirming=false;view=C.status(st).next;
      ctx.refresh();
      if(N.Core.Storage?.flush && !await N.Core.Storage.flush(N.Core.SAVE_KEY).catch(()=>false)) message+="。本地写入未完成，请手动保存";
    }catch(err){message=err.message||"领取失败，请稍后重试";}
    finally{busy=false;if(box?.open&&owner===st)draw();}
  }
  function open(){
    if(!ctx||ctx.story()||box?.open) return;
    owner=ctx.state();
    const v=C.status(owner);
    view=v.next;confirming=false;message="";
    const d=document.createElement("dialog");
    box=d;d.className="ci-panel";d.setAttribute("aria-label","星疆补给计划");
    d.onclick=act;
    d.oncancel=e=>{if(busy)e.preventDefault();};
    d.onclose=()=>d.remove();
    document.body.append(d);draw();d.showModal();
    if(!blocked()&&!v.blocked)owner.checkIn.lastPopupDay=v.day;
  }
  function tick(){
    if(!ctx||document.hidden) return;
    const st=ctx.state(), v=C.status(st), c=st.checkIn;
    const btn=document.querySelector(".ci-launch");
    const intro=ctx.story();
    if(btn)btn.classList.toggle("ready",!intro&&(!v.claimed&&!v.blocked||c.pending.length>0));
    if(box?.open){
      if(owner!==st||intro)box.close();
      else if(v.day!==shownDay&&!busy){view=v.next;confirming=false;message="";draw();}
      return;
    }
    if(intro||v.claimed||v.blocked||blocked()||c.lastPopupDay>=v.day) return;
    if(document.querySelector("dialog[open],.or-mask,.nsk-overlay.show,.wh-detail-mask,.wb-overlay.active,.bi-overlay.active,.save-picker,.fo-overlay.active")) return;
    open();
  }
  N.UI.CheckIn={init:options=>{ctx=options;},open,tick};
})(window.NSK);
