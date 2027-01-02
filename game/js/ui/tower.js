(function(NSK){
  'use strict';
  let ctx;
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  // 通关进度按战域共享，榜单按舰数和实际参战成员独立记录。
  let zone=2, pilots=[],board=1,formation="standard",tactic='formation', report='', preview=0;
  const trialKey=(n,z=zone)=>'nsk_tower_v2_'+z+'_'+n;
  const cycle=()=>NSK.TowerBoards.period();
  const monthlyKey=(n,start=cycle().start)=>trialKey(n)+'_month_'+start;
  function trialRows(n,monthly=false,previous=false,z=zone){
    try{
      const raw=localStorage.getItem(previous?monthlyKey(n,cycle().previous):monthly?monthlyKey(n):trialKey(n,z));
      const data=JSON.parse(raw??(monthly&&!previous&&cycle().start===Date.UTC(2026,11,1)-28800000?localStorage.getItem(trialKey(n))||'[]':'[]'));
      return Array.isArray(data)?data.filter(x=>x&&Number.isInteger(x.f)&&x.f>=1&&x.f<=30&&Number.isFinite(x.sec)&&Number.isFinite(x.life)):[];
    }catch(e){return []}
  }
  // 与据点派遣同一口径：输出武装 = 装配武器 或 已部署攻击无人机；
  // 纯辅助无人机（维修/干扰/打捞）不输出但真实生效，允许在 2/3 艘编队中随队出战；
  // 只隐藏「既无武器也无任何无人机」的空船，避免名单冗长。
  function towerWing(s,m){return NSK.Engine.Drones?.active?.(s,m)}
  function towerOffense(s,m){
    if(!m||m.destroyed||m.pendingHull)return false;
    if(NSK.Engine.Combat.weaponSkillOf(m,s))return true;
    const wing=towerWing(s,m);
    return !!(wing?.parts?.some(p=>p.damage>0&&p.count>0));
  }
  function towerSupport(s,m){return !!(towerWing(s,m)?.parts?.length)}
  function towerRoleLabel(s,m){return towerOffense(s,m)?'输出武装':(towerSupport(s,m)?'辅助无人机':'无输出')}
  function trialInfo(s){
    const members=s.members.filter(m=>!m.destroyed&&!m.pendingHull&&m.shipUid&&NSK.Data.Ships.shipClassOf(m.shipId)===zone&&(towerOffense(s,m)||towerSupport(s,m)));
    const cap=Math.min(3,NSK.Engine.Tech.squadCapacity({...s,tech:JSON.parse(JSON.stringify(s.tech||{}))}));
    pilots=pilots.filter(id=>members.some(x=>x.id===id)).slice(0,cap);
    if(!pilots.length&&members.length)pilots=[(members.find(x=>towerOffense(s,x))||members[0]).id];
    const team=members.filter(x=>pilots.includes(x.id));
    const id=JSON.stringify([...pilots].sort());
    const rows=trialRows(team.length),cleared=clearedFloor(s);
    return {members,team,cap,id,rows,f:Math.min(30,cleared+1),cleared};
  }
  let page='fight',showMap=false;
  const pad=n=>String(n).padStart(2,'0');
  function btn(act,label,on=false,cls=''){
    return '<button type="button" class="'+cls+(on?' selected':'')+'" data-act="tower:'+esc(act)+'" aria-pressed="'+on+'">'+esc(label)+'</button>';
  }
  function options(label,body,cls=''){
    return '<div class="tw-field"><div class="tw-label">'+label+'</div><div class="tw-options '+cls+'">'+body+'</div></div>';
  }
  function saveBest(key,rows,entry){
    rows.push(entry);
    rows.sort((a,b)=>b.f-a.f||a.sec-b.sec||b.life-a.life);
    localStorage.setItem(key,JSON.stringify(rows.filter((x,i)=>rows.findIndex(y=>y.id===x.id)===i)));
  }
  function rankLine(team,id){
    const api=NSK.TowerBoards,v=api.view(api.key(zone,board));
    const local=trialRows(board,true).findIndex(x=>x.id===id);
    const offline=v.blocked||(page==='rank'&&!globalBoard);
    const prior=offline&&!cycle().first&&team.length===board?trialRows(board,true,true).findIndex(x=>x.id===id):-1;
    const value=offline?(team.length!==board?'—':local<0?'未上榜':'第 '+(local+1)+' 名'):
      v.mine||(v.loading?'查询中…':'暂不可查');
    const tier=!offline&&Number.isSafeInteger(v.place)&&v.place>0&&api.rewards.find(t=>v.place<=t.max);
    const reward=tier?'本榜预计 '+tier.medals+' 勋章':offline?'全服上榜奖励 300–3000 勋章 · 本机榜不结算':
      v.place===0?'未上榜 · 暂无奖励':'全服上榜奖励 300–3000 勋章';
    return '<div class="tw-season"><span>'+['','单舰','双舰','三舰'][board]+(offline?' · 本机小队排名':' · 我的全服排名')+
      ' <b>'+esc(value)+'</b></span><strong class="tw-estimate">'+reward+'</strong><small>下次结算 '+cycle().label+'（北京时间）</small>'+
      (!offline&&(v.mineError||v.error)?[v.mineError,v.error].filter(Boolean).map(msg=>'<small role="status" style="overflow-wrap:anywhere;color:#ffbf86">'+esc(msg)+'</small>').join('')+(v.loading?'':btn('refresh','重新查询')):'')+
      (prior>=0?'<small>上月本机排名 第 '+(prior+1)+' 名</small>':'')+
      (!offline&&v.last?'<small>上月全服排名 '+esc(v.last)+'</small>':'')+'</div>';
  }
  function submissionRows(n){
    return cycle().first?trialRows(n):trialRows(n,true);
  }
  function standings(){
    const api=NSK.TowerBoards,remote=api?.view(api.key(zone,board));
    const online=globalBoard&&remote&&!remote.blocked,local=submissionRows(board);
    let html='<div class="tw-pane tw-board"><h3>'+(zone===2?'驱逐':'巡洋')+'战域排行</h3><div class="tw-flex"><div class="tw-options">'+[1,2,3].map(n=>btn('board:'+n,['','单舰','双舰','三舰'][n],n===board)).join('')+'</div><div class="tw-options">'+btn('global','TapTap 全服榜',online)+btn('local','本机小队榜',!online)+'</div></div>';
    if(remote?.blocked)html+='<p>'+esc(remote.blocked)+'</p>';
    if(online){
      html+='<p>全服前 50 名 · 正式通关自动提交。</p><div class="tw-options">'+btn('refresh',remote.loading?'读取中…':'刷新全服榜')+(local.length?btn('sync','补交本机最佳'):'')+'</div>';
      if(confirmSync===api.key(zone,board)&&local.length)html+='<p>将第 '+local[0].f+' 层成绩提交到当前 TapTap 账号？</p>'+btn('confirm','确认提交')+btn('cancel','取消');
      if(remote.fleetError)html+='<p>'+esc(remote.fleetError)+'</p>';
      if(remote.error&&remote.rows.length)html+='<p>以下为上次成功读取的榜单。</p>';
    }
    const rows=online?remote.rows:local.slice(0,10);
    html+='<div class="tw-rank"><span>排名</span><span>'+(online?'指挥官':'小队')+'</span><span>最高层</span><span>用时</span><span>耐久</span></div>';
    html+=rows.map((x,i)=>'<div class="tw-rank"><b>'+esc(online?x.rank:i+1)+'</b><strong>'+esc(x.name)+(x.ship?'<small>'+esc(x.ship)+'</small>':'')+'</strong><span>'+x.f+'</span><span>'+x.sec+' s</span><span>'+(x.life*100).toFixed(2)+'%</span></div>').join('');
    return html+(rows.length?'':'<div class="tw-empty">'+(online?(remote.loading?'正在读取…':remote.error?'全服列表暂不可用':'暂无全服成绩'):'暂无本机成绩，正式挑战胜利后自动记录。')+'</div>')+'</div>';
  }
  let chosen=0,paintNotice='';
  function clearedFloor(s,z=zone){
    const w=wallet(s);
    if(w.clears?.[z]||w.skins?.[z])return 30;
    const saved=Number(w.progress?.[z]);
    let best=Number.isInteger(saved)&&saved>=1&&saved<=30?saved:0;
    // 旧存档可能只有首通领取记录。不能用跨战域的 highest 推断任意一座塔。
    for(let f=29;f>best;f--)if(w.first?.[z]?.[f]>0){best=f;break}
    for(const n of [1,2,3])for(const row of trialRows(n,false,false,z)){
      if(row.f<=best)continue;
      try{
        const ids=JSON.parse(row.id);
        if(Array.isArray(ids)&&ids.length===n&&new Set(ids).size===n&&ids.every(id=>s.members.some(m=>m.id===id)))best=row.f;
      }catch{}
    }
    return best;
  }
  function openTower(){
    const s=ctx.getState(),w=wallet(s),progress={...w.progress};
    let changed=false;
    for(const z of [2,3]){
      const f=clearedFloor(s,z);
      if(f>(progress[z]||0)){progress[z]=f;changed=true}
    }
    if(changed){
      try{commit(s,{...w,progress,highest:Math.max(w.highest||0,progress[2]||0,progress[3]||0)})}
      catch{report='旧进度暂未写入存档，请检查存储空间后重新进入战域。'}
    }
    preview=0;
    refreshBoard();
  }
  const finishes=s=>clearedFloor(s)===30;
  let lootMessage='',pickLoot='';
  const prizeOf=f=>NSK.Engine.Tower.firstReward(zone,f);
  function choices(f){
    if(f===15)return NSK.Engine.Tower.tiers[zone];
    const gear=NSK.Data.Equipment.all().filter(e=>e.deathspaceTier===zone);
    return ['angel_damage_control','blood_damage_control',...gear.map(e=>e.id)];
  }
  const choiceName=(f,id)=>f===15?NSK.Data.Ships.shipById(id).name:NSK.Data.Equipment.byId(id).name;
  function pendingFloors(s,best){
    const paid=wallet(s).first?.[zone]||{};
    const out=[];
    for(let i=1;i<=Math.min(29,best);i++)if((paid[i]||0)<prizeOf(i).q)out.push(i);
    return out;
  }
  function receiveFloor(s,f,id){
    const w=wallet(s),best=clearedFloor(s),pending=pendingFloors(s,best);
    const list=f?[f]:pending.filter(i=>i!==15&&i!==20);
    if(!list.length||!list.every(i=>pending.includes(i)))return;
    const paid={...w.first?.[zone]},E=NSK.Engine;
    const next={...w,progress:{...w.progress,[zone]:best},first:{...w.first,[zone]:paid}};
    const draft={...s},names=[];
    const keys=new Set();
    function copy(k){
      if(keys.has(k))return;
      keys.add(k);
      draft[k]=k==='ships'?s.ships.slice():s[k]==null?s[k]:JSON.parse(JSON.stringify(s[k]));
    }
    for(const i of list){
      const {kind,q,label}=prizeOf(i);
      let count=q;
      switch(kind){
        case 'credits':case 'chip':{
          copy('res');const key=kind==='chip'?'chip_unknown':'credits';
          draft.res[key]=(draft.res[key]||0)+q;break;
        }
        case 'hours':copy('tech');if(!E.Tech.addResearchHours(draft,q*3600).ok)throw Error('工时入库失败');break;
        case 'points':
          copy('mastery');E.Mastery.ensure(draft);
          draft.mastery.sources.towerPts=(draft.mastery.sources.towerPts||0)+q;
          E.Mastery.refresh(draft);break;
        case 'ship':case 'gear':
          if(!choices(i).includes(id))return;
          if(kind==='ship'){copy('ships');draft.ships.push(E.Fleet.newShip(draft,id,null))}
          else{copy('equipment');draft.equipment[id]=(draft.equipment[id]||0)+1}
          count=(paid[i]||0)+1;names.push(choiceName(i,id));break;
        case 'relic':{
          for(const key of ['implants','res','adBuffs','adQuota'])copy(key);
          const pool=E.Implants.allIds();
          for(let j=0;j<q;j++){
            const key=pool[Math.floor(Math.random()*pool.length)],r=E.Implants.grant(draft,key);
            if(!r.ok&&!r.dup)throw Error('奇珍入库失败');
            names.push(NSK.Data.Implants.byId(key).name+(r.dup?'（重复，折为小型提取剂 ×1）':''));
          }
          break;
        }
        default:return;
      }
      paid[i]=count;
      if(list.length===1&&!names.length)names.push(label);
    }
    const old={};
    for(const key of keys){old[key]=s[key];s[key]=draft[key]}
    try{commit(s,next)}catch(err){Object.assign(s,old);throw err}
    lootMessage=(list.length>1?'已领取 '+list.length+' 层首通奖励':'已领取')+(names.length?' · '+names.join('、'):'');
  }
  function floorReward(s,f){
    const w=wallet(s),best=clearedFloor(s),r=prizeOf(f),paid=w.first?.[zone]||{};
    const remaining=pendingFloors(s,best),normal=remaining.filter(i=>i!==15&&i!==20);
    const done=f===30?!!w.skins?.[zone]:paid[f]>=r.q;
    const status=done?'已领取':best<f?'未通关':f===30?'上方领取':'可领取';
    const unlock=f<=20&&f%5===0?'<small>另开放'+shelves[f/5]+'奇珍兑换</small>':'';
    const label=f===30&&!done&&NSK.UI.TowerPaint?.collection(s,zone).length===3?
      paintPrice+' 勋章 ＋ 称号「'+r.title+'」':r.label;
    let h='<div class="tw-reward" aria-live="polite"><div><small>第 '+f+' 层 · 首通奖励</small><strong>'+label+'</strong>'+unlock+'</div><b>'+status+'</b></div>';
    if(normal.length)h+=btn('loot:all','领取 '+normal.length+' 层首通奖励',true,'tw-take');
    for(const i of [15,20])if(remaining.includes(i)){
      if(f!==i){h+=btn('peek:'+i,'第 '+i+' 层 · 待自选',false,'tw-take');continue}
      h+='<div class="tw-loot"><small>剩余 '+(r.q-(paid[i]||0))+' 次选择</small><div class="tw-options">';
      for(const id of choices(i))h+=btn('loot:pick:'+i+':'+id,choiceName(i,id),pickLoot===id);
      if(choices(i).includes(pickLoot))h+=btn('loot:get:'+i+':'+pickLoot,'确认领取「'+choiceName(i,pickLoot)+'」',true);
      h+='</div></div>';
    }
    if(lootMessage)h+='<p role="status">'+esc(lootMessage)+'</p>';
    return h;
  }
  function prize(s,shown){
    const P=NSK.UI.TowerPaint;
    if(!P)return '';
    const own=wallet(s).skins?.[zone],ready=!own&&finishes(s);
    if(!own&&!ready&&shown!==30)return '';
    const label=zone===2?'驱逐舰':'巡洋舰';
    let html='<div class="tw-prize"><strong>第 30 层首通奖励 · '+label+'涂装</strong>';
    if(own==='medals')return html+'<p>涂装已集齐 · 已领取 '+paintPrice+' 勋章</p></div>';
    const has=P.collection(s,zone);
    if(!own&&has.length===3)return html+'<p>三款已集齐，首通可领取 '+paintPrice+' 勋章。</p>'+(ready?btn('compensate','领取 '+paintPrice+' 勋章',true):'')+esc(paintNotice)+'</div>';
    if(own)return html+'<p>已领取「'+P.names[own]+'」 · 战域商店可兑换其余涂装，点击舰队中的舰船缩略图换装。</p></div>';
    html+='<p>'+(ready?'已通关，任选一款':'通关后任选一款')+'。同级战斗舰共用，所有编队合计限领一次。</p><div class="tw-picks">';
    for(const n of [1,2,3]){
      html+='<section>'+paintPoster(n)+'<b>'+P.names[n]+'</b><small>'+['','冰晶棱盾','熔岩装甲','日冕星盾'][n]+'</small>'+btn('wear:'+n,'试穿')+(has.includes(n)?'<small>已拥有</small>':ready?btn('pick:'+n,chosen===n?'已选':'选择',chosen===n):'')+'</section>';
    }
    html+='</div>';
    if(chosen&&ready)html+='<p>永久解锁「'+P.names[chosen]+'」，自动应用到同级战斗舰。确认后不能改选。</p>'+btn('redeem:'+chosen,'确认领取「'+P.names[chosen]+'」',true)+btn('unpick','取消');
    return html+(paintNotice?'<p role="status">'+esc(paintNotice)+'</p>':'')+'</div>';
  }
  function prizeAction(s,key){
    const P=NSK.UI.TowerPaint,n=Number(key.split(':')[1]);
    if(!P||page!=='fight'||wallet(s).skins?.[zone])return;
    if(key==='compensate'&&finishes(s)&&P.collection(s,zone).length===3){
      const w=wallet(s);
      try{commit(s,{...w,balance:w.balance+paintPrice,skins:{...w.skins,[zone]:'medals'}})}
      catch(e){paintNotice=e.message}
      ctx.renderView();return;
    }
    if(key==='unpick'){chosen=0;ctx.renderView();return}
    if(![1,2,3].includes(n))return;
    if(key.startsWith('wear:')){
      const shipId=trialInfo(s).team[0]?.shipId||NSK.Engine.Tower.tiers[zone][0];
      NSK.UI.FleetFx.open({shipId,name:NSK.Data.Ships.shipById(shipId).name,paint:n,preview:true});
      return;
    }
    if(!finishes(s)||P.collection(s,zone).includes(n))return;
    if(key==='pick:'+n)chosen=n;
    if(key==='redeem:'+n&&chosen===n){
      const w=wallet(s);
      try{
        commit(s,{...w,skins:{...w.skins,[zone]:n}});
        chosen=0;paintNotice='';
      }catch(e){paintNotice=e.message}
    }
    ctx.renderView();
  }
  function trialHtml(s){
    const T=NSK.Engine.Tower,C=NSK.Engine.Combat;
    const {members,team,cap,f,cleared,id}=trialInfo(s);
    if(page==='fight')board=team.length||1;
    if(displayMonth!==cycle().phase){
      displayMonth=cycle().phase;
      confirmSync=null;
      refreshBoard();
    }
    const shown=preview||f, fleet=T.stage(zone,shown),buff=fleet.buff;
    const tabs=[['fight','正式挑战'],['rank','排行榜'],['shop','战域商店']];
    let h='<section class="tw"><div class="tw-head"><div class="tw-options">'+btn('2','驱逐舰',zone===2)+btn('3','巡洋舰',zone===3)+'</div><div class="tw-tabs">'+tabs.map(([k,v])=>btn('page:'+k,v,page===k)).join('')+'</div></div>';
    if(page==='shop')return h+shop(s)+'</section>';
    h+=rankLine(team,id);
    if(finishes(s))h+='<div class="tw-title">◆ '+prizeOf(30).title+'</div>';
    const msg=NSK.TowerBoards?.view(NSK.TowerBoards.key(zone,board))?.message;
    if(msg)h+='<div class="tw-sync">'+esc(msg)+'</div>';
    if(page==='rank')return h+'<div class="tw-grid tw-ranking">'+standings()+settlement(s)+'</div></section>';
    const art='assets/ships/fx/'+(zone===2?'angel':'blood')+'-t'+Math.ceil(shown/5)+'/color.webp';
    h+=prize(s,shown);
    h+='<div class="tw-grid"><div class="tw-intel"><div class="tw-hero '+(zone===3?'tw-red':'')+' "><img alt="" src="'+art+'"><div><small>第 '+pad(shown)+' 层　/　30　 ·　'+(shown===f?'当前进度':'敌情预览')+'</small><h2>'+esc(fleet.side)+'</h2><span>'+fleet.ships.length+' 艘敌舰　·　'+(fleet.bossRule?'首领战':'歼灭战')+'</span></div></div>';
    h+='<div class="tw-pane">'+btn('map',showMap?'收起航线':'选择楼层　·　第 '+shown+' 层　⌄',showMap,'map-toggle')+'<div class="tw-map'+(showMap?' expanded':'')+'"><div class="tw-flex"><h3>战域航线</h3><small>已通过 '+cleared+' / 30　<em>◆</em> 首领</small></div><div class="tw-floors">';
    for(let i=1;i<=30;i++)h+=btn('peek:'+i,pad(i),i===shown,'floor'+(i%5?'':' boss')+(i<=cleared?' cleared':'')+(i===f?' current':''));
    h+='</div></div>'+floorReward(s,shown)+'<div class="tw-effect"><strong>'+esc(buff.name)+'</strong><small>第 '+buff.from+'–'+buff.to+' 层'+(shown===30?' · 终战修正':'')+'</small><div>'+esc(buff.desc)+'</div></div>';
    if(fleet.bossRule)h+='<div class="tw-effect danger"><strong>'+esc(fleet.bossRule[0])+'</strong><small>首领技能</small><div>'+esc(fleet.bossRule[1])+' 首领被击沉后下一轮解除。</div></div>';
    const groups=new Map();
    fleet.ships.forEach((x,i)=>{
      const lead=i===buff.leader,key=x.type+(lead?'_lead':'');
      if(!groups.has(key))groups.set(key,{x,lead,count:0});
      groups.get(key).count++;
    });
    h+='<div class="tw-flex"><h3>敌方编队</h3><small>单舰基础数值</small></div>';
    for(const {x,lead,count} of groups.values()){
      const hp=x.maxHp;
      h+='<div class="tw-enemy"><div><strong>'+esc(x.name.replace(fleet.side,''))+' × '+count+'</strong><small>'+(lead?'领舰 · ':'')+esc(x.kindCn)+'　Lv.'+x.level+'</small></div><div class="tw-stat">'+['护盾','装甲','结构','伤害','命中','闪避'].map((k,i)=>'<span>'+k+'<b>'+[hp.shield,hp.armor,hp.structure,x.baseDamage,x.hit,x.dodge][i]+'</b></span>').join('')+'</div></div>';
    }
    h+='</div></div><div class="tw-pane tw-orders"><div class="tw-flex"><h3>出战小队</h3><small>'+team.length+' / '+cap+' 艘</small></div>';
    if(members.length)h+='<p>点击成员调整编队。同一战域共享通关进度，单舰、双舰、三舰分别排名，挑战不消耗物资。</p>';
    h+='<div class="tw-crew">'+members.map(x=>btn('pilot:'+x.id,(pilots.includes(x.id)?'✓　':'＋　')+x.name+' · '+NSK.Data.Ships.shipById(x.shipId).name+'（'+towerRoleLabel(s,x)+'）',pilots.includes(x.id))).join('')+'</div>';
    if(!members.length)h+='<div class="tw-empty">请为'+(zone===2?'驱逐舰':'巡洋舰')+'配属驾驶员，并装配武器或部署无人机。<button data-act="tab:fleet" class="tw-fit">前往舰队配船</button></div>';
    const modes=C.TARGET_MODES.filter(x=>C.targetModeUnlockedFor(s,'tower-trial',x.id)),forms=C.formationUnlockedModes(s);
    if(!forms.some(x=>x.id===formation))formation='standard';
    if(!modes.some(x=>x.id===tactic))tactic='formation';
    if(team.length){
    if(forms.length===1&&modes.length===1){
      h+='<div class="tw-defaults">阵型　<strong>'+esc(forms[0].name)+'</strong>　　索敌　<strong>'+esc(modes[0].name)+'</strong></div>';
    }else{
    h+='<div class="tw-tactics">';
    h+=options('阵型',forms.map(x=>btn('form:'+x.id,x.name,x.id===formation)).join(''))+options('索敌策略',modes.map(x=>btn('mode:'+x.id,x.name,x.id===tactic)).join(''),'tw-targets');
    h+="</div>";
    }
    }
    if(report)h+='<div role="status" class="tw-report">'+esc(report)+'</div>';
    if(shown!==f)h+=btn('peek:0','返回当前第 '+f+' 层',false,'launch');
    else if(team.length)h+=btn('fight',(cleared===30?'刷新纪录 · ':'挑战第 ')+f+' 层',false,'launch');
    return h+'</div></div></section>';
  }
  let displayMonth=null,globalBoard=true,confirmSync=null;
  function refreshBoard(){
    const api=NSK.TowerBoards;
    if(!api||(page==='rank'&&!globalBoard))return;
    if(page==='fight')board=trialInfo(ctx.getState()).team.length||1;
    const id=api.key(zone,board);
    if(!api.view(id).loading)api.fetchBoard(id,()=>ctx.renderView());
  }
  const wares=()=>Object.values(NSK.Data.Resources.COSMIC).filter(x=>x.medals);
  const wallet=s=>s.towerRewards||{balance:0,claims:{}};
  let notice='',pendingBuy='',claiming=false;
  function months(){
    const out=[];
    let c=cycle();
    while(!c.first&&out.length<3){
      out.push({token:c.previousToken,label:c.previousToken===NSK.TowerBoards.firstToken?'2026-12 · 首期':new Date(c.start-1).toISOString().slice(0,7)});
      c=NSK.TowerBoards.period(c.start-1);
    }
    return out;
  }
  function energyIcon(x){
    return '<span class="tw-energy-icon"><img alt="" src="'+esc(x.img)+'" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span hidden>'+x.icon+'</span></span>';
  }
  const paintPrice=2500;
  function paintPoster(n){
    return '<img class="tw-poster" width="640" height="380" decoding="async" alt="" src="assets/ships/paint-preview/'+zone+'-'+n+'.jpg">';
  }
  let designZone=0;
  function designAction(s,key){
    const [,op,num]=key.split(':'),id=Number(num),P=NSK.UI.TowerPaint;
    if(op==='tab'&&[2,3,4].includes(id)){designZone=id;pendingBuy='';notice='';ctx.renderView();return}
    const x=P.designs.find(a=>!a.store&&a.zone===(designZone||zone)&&a.id===id);
    if(!x)return;
    if(op==='try0'||op==='try1')return P.preview(x,Number(op.at(-1)));
    notice='';
    if(op==='ok'&&pendingBuy==='design'+id)notice=NSK.Engine.FactionShop.buyLivery(s,id,null,()=>ctx.save())||'已兑换「'+x.name+'」，点击舰队中的舰船缩略图换装。';
    pendingBuy=op==='buy'?'design'+id:'';ctx.renderView();
  }
  function paintShop(s){
    const P=NSK.UI.TowerPaint;
    if(!P)return '';
    const w=wallet(s),owned=P.collection(s,zone),z=designZone||zone;
    let html='<div class="tw-pane tw-awards"><h3>舰系专属涂装</h3><div class="tw-shelves">'+[2,3,4].map(i=>btn('design:tab:'+i,['','','驱逐舰','巡洋舰','战列舰'][i],i===z)).join('')+'</div><p>永久解锁卡片内两艘舰船的涂装 · 无属性加成</p><div class="paint-grid">'+P.designs.filter(x=>x.zone===z&&!x.store).map(x=>P.offer(s,x,pendingBuy==='design'+x.id)).join('')+'</div></div>';
    html+='<div class="tw-pane tw-awards"><h3>'+(zone===2?'驱逐舰':'巡洋舰')+' · 战域涂装</h3>';
    html+='<p>可直接兑换。首通第 30 层可选一款未拥有的涂装，已集齐则领取等值勋章。</p>';
    html+='<p>每款 '+paintPrice+' 勋章 · 同级战斗舰永久共用。兑换后在舰队点击舰船缩略图换装。</p><div class="tw-picks">';
    for(const n of [1,2,3]){
      const key=zone+'-'+n;
      html+='<section>'+paintPoster(n)+'<b>'+P.names[n]+'</b>'+btn('previewPaint:'+key,'试穿');
      if(owned.includes(n))html+='<small>'+(w.skins?.[zone]===n?'首通已领':'已拥有')+'</small>';
      else if(w.balance<paintPrice)html+='<small>还差 '+(paintPrice-w.balance)+'</small>';
      else html+=btn('choosePaint:'+key,'兑换',pendingBuy===key);
      html+='</section>';
    }
    html+='</div>';
    const pick=[1,2,3].find(n=>pendingBuy===zone+'-'+n&&!owned.includes(n));
    if(pick)html+=btn('buyPaint:'+pendingBuy,'确认花费 '+paintPrice+' 兑换「'+P.names[pick]+'」',true)+btn('cancelBuy','取消');
    return html+'</div>';
  }
  function paintAction(s,key){
    const [action,sku]=key.split(':'),n=Number(sku.split('-')[1]);
    const P=NSK.UI.TowerPaint,w=wallet(s),owned=P.collection(s,zone);
    if(sku!==zone+'-'+n||![1,2,3].includes(n))return;
    if(action==='previewPaint'){
      const shipId=trialInfo(s).team[0]?.shipId||NSK.Engine.Tower.tiers[zone][0];
      NSK.UI.FleetFx.open({shipId,name:NSK.Data.Ships.shipById(shipId).name,paint:n,preview:true});
      return;
    }
    if(owned.includes(n)||!(w.balance>=paintPrice))return;
    notice='';
    if(action==='choosePaint')pendingBuy=sku;
    else if(action==='buyPaint'&&pendingBuy===sku){
      pendingBuy='';
      try{
        const paints={...w.paints,[zone]:{...w.paints?.[zone],[n]:true}};
        commit(s,{...w,paints,balance:w.balance-paintPrice});
        notice='已兑换「'+P.names[n]+'」，可在舰队换装。';
      }catch(e){notice=e.message}
    }
    ctx.renderView();
  }
  let shelf=0;
  const shelves=['能源','基础','武器','防御','传奇'];
  function highest(s){
    return Math.max(wallet(s).highest||0,clearedFloor(s,2),clearedFloor(s,3));
  }
  function active(s){
    return [...new Set(wallet(s).active||[])].filter(id=>s.res[id]>0&&NSK.Data.Resources.COSMIC[id]?.legend).slice(0,2);
  }
  function shop(s){
    const w=wallet(s);
    let h='<div class="tw-season"><span>战域勋章　<b>'+w.balance+'</b></span><small>两座战域通用 · 永久保留</small></div>';
    const equipped=active(s),best=highest(s);
    if(notice)h+='<div class="tw-report" role="status">'+esc(notice)+'</div>';
    h+=paintShop(s);
    h+='<div class="tw-pane tw-awards"><h3>战域奇珍</h3><p>最高通关 '+best+' 层 · 任选战域推进。非传奇奇珍兑换后永久生效。</p><div class="tw-shelves">'+shelves.map((v,i)=>btn('shelf:'+i,v,shelf===i)).join('')+'</div><p>传奇已启用 '+equipped.length+'/2　'+equipped.map(id=>NSK.Data.Resources.COSMIC[id].name).join('、')+'</p>';
    h+='<div class="tw-goods">';
    for(const x of wares()){
      if((x.gate||0)!==shelf*5)continue;
      const owned=s.res[x.id]>0;
      h+='<article><div class="tw-flex"><strong>'+energyIcon(x)+' '+x.name+'</strong><small>'+x.medals+' 勋章</small></div><p>'+x.desc+'</p>';
      if(owned&&x.legend)h+=btn('toggle:'+x.id,equipped.includes(x.id)?'已启用 · 停用':'启用',equipped.includes(x.id));
      else if(owned)h+='<b>✓ 已拥有</b>';
      else if(best<x.gate)h+='<small>通关第 '+x.gate+' 层开放</small>';
      else if(w.balance<x.medals)h+='<small>还差 '+(x.medals-w.balance)+' 勋章</small>';
      else if(pendingBuy===x.id)h+=btn('buy:'+x.id,'确认花费 '+x.medals,true)+btn('cancelBuy','取消');
      else h+=btn('select:'+x.id,'兑换');
      h+='</article>';
    }
    return h+'</div></div>';
  }
  function settlement(s){
    const w=wallet(s),history=months(),api=NSK.TowerBoards;
    let h='<section class="tw-pane tw-awards tw-month"><h3>'+(zone===2?'驱逐':'巡洋')+'战域 · 月度结算</h3>';
    h+='<p>首期 2027 年 1 月 7 日 00:00 开放领奖，之后每月 1 日 00:00 结算（北京时间）。爬塔进度保留。</p>';

    h+='<p>首期如无历史榜，按领取时三张全服榜中的最佳名次发奖。名次会变动，请先确认成绩已上榜。</p>';
    h+='<p>驱逐、巡洋分别领奖。每座战域取单舰、双舰、三舰中最好的 TapTap 全服名次，只发一档。本机榜不参与。</p>';
    h+='<div class="tw-payout"><div><span>全服名次</span><span>战域勋章</span></div>';
    for(const {min,max,medals} of api.rewards){
      const label=max===Infinity?'第 '+min+' 名及以后':min===max?'第 '+min+' 名':'第 '+min+'–'+max+' 名';
      h+='<div><span>'+label+'</span><b>'+medals+'</b></div>';
    }
    h+='</div><p>结算后可在此领取最近 3 个月的奖励，未上榜无奖励。</p>';
    if(page==='rank'&&notice)h+='<div class="tw-report" role="status">'+esc(notice)+'</div>';
    const blocked=[1,2,3].some(n=>api.view(api.key(zone,n)).blocked);
    for(const m of history){
      const record=w.claims[zone+':'+m.token];
      h+='<div class="tw-flex"><strong>'+m.label+'</strong>'+(record?(record.live?'领取时':'')+'第 '+record.place+' 名 · 已领取 '+record.medals+' 勋章':blocked?'仅限全服榜':claiming?'查询中…':btn('claim:'+m.token,'查询并领取'))+'</div>';
    }
    return h+'</section>';
  }
  function commit(s,next,item){
    const prev=s.towerRewards,old=item?s.res[item.id]:0;
    s.towerRewards=next;
    if(item)s.res[item.id]=1;
    try{if(ctx.save())return;}catch(e){}
    s.towerRewards=prev;
    if(item)s.res[item.id]=old;
    throw Error('存档失败，本次操作已撤销。');
  }
  async function claim(s,z,token){
    const id=z+':'+token;
    if(claiming||wallet(s).claims[id]||!months().some(m=>m.token===token))return;
    claiming=true;notice='';ctx.renderView();
    try{
      const r=await NSK.TowerBoards.monthlyReward(z,token);
      if(ctx.getState()!==s||wallet(s).claims[id])return;
      const w=wallet(s);
      commit(s,{...w,balance:w.balance+r.medals,claims:{...w.claims,[id]:r}});
      notice=(z===2?'驱逐':'巡洋')+(r.live?'战域领取时第 ':'战域第 ')+r.place+' 名，获得 '+r.medals+' 勋章。';
    }catch(e){notice=e.message}
    finally{claiming=false;ctx.renderView()}
  }
  function shopAction(s,key){

    const [action,id]=key.split(':'),x=wares().find(v=>v.id===id),w=wallet(s);
    notice='';
    if(x?.legend&&action==='toggle'&&s.res[id]>0){
      const list=active(s),on=list.includes(id);
      if(!on&&list.length>=2)notice='已启用两件，请先停用一件。';
      else try{commit(s,{...w,active:on?list.filter(k=>k!==id):[...list,id]})}catch(e){notice=e.message}
    }
    if(x&&!(s.res[id]>0)&&w.balance>=x.medals&&highest(s)>=(x.gate||0)){
      if(action==='select'){pendingBuy=id;ctx.renderView();return}
      if(action==='buy'&&pendingBuy===id){
        try{
          commit(s,{...w,balance:w.balance-x.medals},x);
          notice='已兑换'+x.name+(x.legend?'，请点击启用。':'，全舰队已生效。');
        }catch(e){notice=e.message}
      }
    }
    pendingBuy='';ctx.renderView();
  }
  let replayOpen=false;
  function playBattle(state,team,floor,frames,result,summary){
    if(!NSK.UI.BattleStage || frames.length<2 || typeof document==="undefined")return;
    const fleet=NSK.Engine.Tower.stage(zone,floor);
    const paints=Object.fromEntries(team.map(m=>[m.id,NSK.UI.TowerPaint.current(state,state.ships.find(x=>x.id===m.shipUid))]));
    const dialog=document.createElement("dialog");
    dialog.className="tw-battle";
    dialog.setAttribute("aria-label","战域交战");
    dialog.innerHTML='<header><b>'+(zone===2?'驱逐':'巡洋')+'战域 · 第 '+floor+' 层</b><span class="tw-clock"></span></header>'+
      '<div class="tw-vitals"></div><div class="bs-space"></div><div class="tw-event" role="status"></div>'+
      '<footer><button type="button" data-speed="1" aria-pressed="true">1×</button><button type="button" data-speed="2">2×</button><button type="button" data-speed="4">4×</button><button type="button" class="tw-next">跳过战斗</button></footer>';
    const find=q=>dialog.querySelector(q);
    const event=find(".tw-event"),next=find(".tw-next");
    const last=frames.length-1;
    let stage,index=0,speed=1,clock=0,prev=0,raf=0,shot=false,closed=false;
    const scene=i=>({...frames[i],bt:{waves:1},wave:1,band:Math.ceil(floor/5),faction:fleet.faction,paints,replay:true,ended:i===last});
    function side(name,units){
      const alive=units.filter(u=>u.hp.structure>0).length;
      const bars=["shield","armor","structure"].map((k,i)=>{
        const total=prop=>units.reduce((v,u)=>v+u[prop][k],0);
        const pct=Math.min(100,Math.ceil(100*total("hp")/Math.max(1,total("maxHp"))));
        return '<div><span>'+["护盾","装甲","结构"][i]+'</span><i><em style="width:'+pct+'%"></em></i>'+pct+'%</div>';
      }).join("");
      return '<section><b>'+esc(name)+' · '+alive+'/'+units.length+'</b>'+bars+'</section>';
    }
    function draw(i){
      const f=frames[i];
      find(".tw-clock").textContent='第 '+Math.min(i+1,last)+' / '+last+' 轮 · '+Math.round(f.sec)+' 秒';
      find(".tw-vitals").innerHTML=side('我方',f.fighters)+side(fleet.side,f.snap.ships);
      const boss=fleet.bossRule;
      event.textContent=boss&&result.bossRound&&i+1>=result.bossRound
        ?'首领 · '+boss[0]+'（第 '+result.bossRound+' 轮触发）'
        :fleet.buff.name+' · '+(f.snap.ships[f.snap.targetIdx]?.name||fleet.side);
    }
    function close(){
      if(closed)return;
      closed=true;replayOpen=false;cancelAnimationFrame(raf);
      stage?.destroy();dialog.remove();
    }
    function finish(){
      if(index===last)return;
      cancelAnimationFrame(raf);index=last;stage.update(scene(last));draw(last);
      event.textContent=summary;event.classList.add(result.win?'won':'lost');
      next.textContent='返回战域';
      dialog.querySelectorAll('[data-speed]').forEach(b=>b.disabled=true);
    }
    function tick(now){
      if(closed||index===last)return;
      clock+=prev?Math.min(100,now-prev)*speed:0;prev=now;
      const duration=1000*(frames[index+1].sec-frames[index].sec);
      if(!shot&&clock>=duration*.32){
        stage.volley({...frames[index+1],snap:frames[index].snap},speed);shot=true;
      }
      if(clock>=duration){
        if(index+1===last){finish();return}
        clock-=duration;shot=false;index++;stage.update(scene(index));draw(index);
      }
      raf=requestAnimationFrame(tick);
    }
    dialog.onclick=e=>{
      e.stopPropagation();
      if(e.target===next){if(index===last)close();else finish();return}
      if(!e.target.dataset.speed)return;
      speed=Number(e.target.dataset.speed);
      dialog.querySelectorAll('[data-speed]').forEach(b=>b.setAttribute('aria-pressed',String(b===e.target)));
    };
    dialog.oncancel=e=>{e.preventDefault();if(index===last)close();else finish()};
    dialog.onclose=close;
    try{
      document.body.append(dialog);dialog.showModal();replayOpen=true;
      stage=NSK.UI.BattleStage.mount(find(".bs-space"),scene(0));
      draw(0);raf=requestAnimationFrame(tick);
    }catch(err){close();console.warn("战域画面加载失败",err)}
  }
  function trialAction(key){
    if(replayOpen)return true;
    const s=ctx.getState();
    lootMessage='';
    if(key.startsWith('loot:')){
      const [,op,num,id]=key.split(':'),f=Number(num);
      try{
        if(op==='all')receiveFloor(s,0);
        else if([15,20].includes(f)&&choices(f).includes(id)){
          if(op==='pick')pickLoot=id;
          else if(op==='get'&&id===pickLoot){pickLoot='';receiveFloor(s,f,id)}
        }
      }catch(e){lootMessage=e.message}
      ctx.renderView();return true;
    }
    pickLoot='';
    if(/^(compensate$|wear:|pick:|redeem:|unpick$)/.test(key)){prizeAction(s,key);return true}
    chosen=0;paintNotice='';
    if(page==='shop'&&key.startsWith('design:')){designAction(s,key);return true}
    if(page==='shop'&&/^(previewPaint|choosePaint|buyPaint):[23]-[123]$/.test(key)){paintAction(s,key);return true}
    if(page==='shop'&&/^shelf:[0-4]$/.test(key)){
      shelf=Number(key.slice(6));pendingBuy='';notice='';ctx.renderView();return true;
    }
    if(page==='rank'&&key.startsWith('claim:')){claim(s,zone,key.slice(6));return true}
    if(page==='shop'&&/^(toggle:|select:|buy:|cancelBuy$)/.test(key)){shopAction(s,key);return true}
    notice='';pendingBuy='';
    const api=NSK.TowerBoards,current=api?.key(zone,board);
    const approved=confirmSync===current&&displayMonth===cycle().phase;
    confirmSync=null;
    if(['global','local','refresh','sync','confirm','cancel'].includes(key)){
      if(key==='local')globalBoard=false;
      if(key==='refresh'||key==='global'){globalBoard=true;refreshBoard()}
      if(key==='sync')confirmSync=current;
      if(key==='confirm'&&approved&&api){
        const best=submissionRows(board)[0];
        if(best)api.submit(current,best,()=>ctx.renderView());
      }
      ctx.renderView();return true;
    }
    if(key==='map'){showMap=!showMap;ctx.renderView();return true}
    if(key.startsWith('peek:'))showMap=false;
    report='';
    if(/^page:(fight|rank|shop)$/.test(key)){
      page=key.slice(5);
      if(page==='fight')preview=0;
      if(page==='fight')refreshBoard();
    }
    else if(/^peek:([0-9]|[12][0-9]|30)$/.test(key))preview=Number(key.slice(5));
    else if(key==='2'||key==='3'){zone=Number(key);preview=0;pilots=[];board=1}
    else if(key.startsWith('pilot:')){
      const {cap,members}=trialInfo(s),id=members.find(x=>String(x.id)===key.slice(6))?.id;
      if(id==null)return true;
      if(pilots.includes(id)){if(pilots.length>1)pilots=pilots.filter(x=>x!==id)}
      else if(cap===1)pilots=[id];
      else if(pilots.length<cap)pilots.push(id);
      else report='已满编，请先移除一艘。';
      preview=0;board=pilots.length;
    }
    else if(/^board:[123]$/.test(key))board=Number(key.slice(6));
    else if(key.startsWith('form:'))formation=key.slice(5);
    else if(key.startsWith('mode:'))tactic=key.slice(5);
    else if(key==='fight'){
      const {team,id,rows,f:floor}=trialInfo(s);
      preview=0;
      if(!team.length)return true;
      if(!team.some(x=>towerOffense(s,x))){
        report='编队没有输出武装，无法开火';
        NSK.UI.showNoOffenseBox?.();
      }else try{
        const frames=[],previousRank=rows.findIndex(x=>x.id===id)+1;
        const r=NSK.Engine.Tower.run(s,zone,floor,pilots,tactic,undefined,undefined,undefined,undefined,formation,undefined,frames);
        report=r.ship+' · 第 '+floor+' 层 · '+(r.win?'胜利':'未通过，残敌 '+r.left+' 艘')+' · '+r.sec+' 秒 · 存活 '+r.alive+' 艘 · 剩余耐久 '+Math.round(r.life*100)+'%';
        if(floor%5===0){
          const title=NSK.Engine.Tower.stage(zone,floor).bossRule[0];
          report+=' · '+title+(r.bossRound?'于第 '+r.bossRound+' 轮首次触发':'未触发');
        }
        if(r.win){
          if(floor>(wallet(s).progress?.[zone]||0)||(floor===30&&!wallet(s).clears?.[zone])){
            const w=wallet(s);
            try{commit(s,{...w,progress:{...w.progress,[zone]:Math.max(floor,w.progress?.[zone]||0)},highest:Math.max(w.highest||0,floor),clears:floor===30?{...w.clears,[zone]:true}:w.clears})}
            catch(e){report+=' · 首通存档失败，请重试保存'}
          }
          board=team.length;
          const entry={...r,f:floor,id,hulls:team.map(m=>m.shipId),name:team.map(m=>m.name).join(' / ')};
          api?.submit(api.key(zone,board),entry,()=>ctx.renderView());
          try{
            const monthly=trialRows(board,true);
            saveBest(trialKey(board),rows,entry);
            saveBest(monthlyKey(board),monthly,entry);
            const rank=rows.findIndex(x=>x.id===id)+1;
            if(rank)report+=' · 本机排名 '+(previousRank&&previousRank!==rank?'第 '+previousRank+' → ':'')+'第 '+rank+' 名';
          }
          catch(e){report+=' · 本机榜记录写入失败'}
        }
        playBattle(s,team,floor,frames,r,report);
      }catch(e){report=e.message}
    }
    if(page==='fight')board=trialInfo(s).team.length||1;
    if((api?.key(zone,board)!==current||key==='page:rank')&&key!=='fight')refreshBoard();
    ctx.renderView();
    return true;
  }

  NSK.UI.Tower={energyIcon,init(c){ctx=c},open:openTower,html:trialHtml,handleAction(act){
    return typeof act==='string' && act.startsWith('tower:') && trialAction(act.slice(6));
  }};
})(window.NSK);
