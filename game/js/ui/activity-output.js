/* 会话统计仅驻留内存。采集按本次实际结算，批次按最近一分钟实际完工量折算。 */
(function ({UI, Engine, Data}) {
  const Sites = Engine.Sites;
  const number = n => n > 0 && n < 0.01 ? "<0.01" : n.toLocaleString("zh-CN",{maximumFractionDigits:2});
  const groups = ["采矿与采气","行星采集","精炼与制造"];
  let owner, elapsed = 0, rows = new Map(), unit = 3600, paused = false, first = true;
  function locationOf(id, nodeId, state = owner) {
    const node = Data.StarMap.nodeById(state.starMap,nodeId);
    return (node?.name || "未知星系") + " · " + (Sites.findBody(state,nodeId,id)?.name || "未知天体");
  }
  function add(group,key,source,qty,live) {
    if (!key || !(qty > 0)) return;
    const id = group + ":" + key;
    if (!rows.has(id)) rows.set(id,{group,key,total:0,sources:new Map(),history:new Map()});
    const row = rows.get(id);
    row.total += qty;
    row.sources.set(source,(row.sources.get(source)||0)+qty);
    if (live) row.live = (row.live || 0) + qty;
    else {
      const t = Math.floor(elapsed);
      row.history.set(t,(row.history.get(t)||0)+qty);
      for (const k of row.history.keys()) if (k <= t-60) row.history.delete(k);
    }
  }
  const hooks = {
    mine(m,key,qty,extra) {
      const a = m.assignment;
      add(0,key,m.name + " · " + locationOf(a.bodyId,a.nodeId) + (extra ? " · 伴生矿" : ""),qty,!extra);
    },
    site(id,qty) {
      add(1,Sites.resKeyOf(owner,id),locationOf(id,owner.sites[id].nodeId),qty,true);
    }
  };
  function settle(state,now) {
    if (owner !== state) {
      owner = state; elapsed = 0; rows.clear(); paused = false; first = true;
    }
    // 启动离线补算属于离线报告，不混入本次会话。
    const track = !paused && !(first && now-state.lastSeen >= 60000);
    const pending = [];
    const result = Engine.Settle.settle(state,now,track ? {
      mine: (...args) => pending.push(() => hooks.mine(...args)),
      site: (...args) => pending.push(() => hooks.site(...args))
    } : undefined);
    first = false;
    for (const record of pending) record();
    if (!track || !result.dt) return result;
    elapsed += result.dt;
    for (const row of rows.values()) {
      row.rate = (row.live || 0) / result.dt;
      row.live = 0;
    }
    for (const item of result.produced) {
      if (item.level != null || item.outType === "study") continue;
      if (item.moduleType) add(2,"module:"+item.moduleType,"总装船坞",1);
      else if (item.shipId) add(2,"ship:"+item.shipId,"总装船坞",1);
      else if (item.out) {
        const key = item.out + (item.outType === "ammoStack" && item.tier === "T2" ? "@t2" : "");
        const src = item.protocol ? "一体化造船" : item.outType === "probe" ? "探针制造" :
          item.outType === "equipment" ? "装备制造" : item.outType === "fuel" ? "燃料生产" :
          /_alloy$/.test(key) ? "精炼" : "工业生产";
        add(2,key,src,item.qty);
      }
    }
    return result;
  }
  function meta(key) {
    if (key.startsWith("ship:")) return Data.Ships.shipById(key.slice(5));
    if (key.startsWith("module:")) return Data.Ships.moduleSpec(key.slice(7));
    return Data.Resources.meta(key) || Data.Equipment.byId(key) || Data.ArchaeologyContent.probeById(key);
  }
  function render(root,state,page,ctx) {
    const {esc,resIcon,fmtLong,ammoMetaOf} = ctx;
    const val = n => esc(number(n));
    const rate = n => "+" + val(n*unit) + (unit === 3600 ? "/时" : "/分");
    const stat = (title,n) => '<div><small>'+title+'</small><b>'+n+'</b></div>';
    const icon = key => '<span class="ao-icon">'+resIcon(key)+'</span>';
    let html = "";
    if (page === "sites") {
      const sites = Object.entries(state.sites || {}).filter(([,s])=>s?.nodeId);
      const data = sites.map(([id,s])=>{
        const key = Sites.resKeyOf(state,id), cap = Sites.capOf(Sites.rateOf(state,id));
        const active = Sites.isActive(state,id), full = s.buffer >= cap && cap > 0;
        return {id,s,key,cap,active,full};
      });
      html = '<div class="ao-summary">'+stat("运行中",data.filter(x=>x.active&&!x.full).length+" / "+data.length)
        +stat("覆盖星系",new Set(data.map(x=>x.s.nodeId)).size)+stat("产物种类",new Set(data.map(x=>x.key).filter(Boolean)).size)+'</div>';
      html += data.length ? '<h4>已部署采集装置</h4>' : '<p>尚未部署采集装置。可前往星图，选择行星部署。</p>';
      for (const {id,s,key,cap,active,full} of data) {
        const status = !active ? "已到期" : full ? "缓存已满" : "剩余 "+fmtLong(Sites.remainingSecOf(state,id));
        const tint = {planet_lava:"#ff9450",planet_ice:"#80dff9",planet_plasma:"#bc96fa",planet_bio:"#6ce4b5",planet_mag:"#ed7188"}[key] || "#deb57a";
        html += '<button class="ao-base" data-act="body:'+esc(s.nodeId)+':'+esc(id)+'"><span class="ao-line"><span class="ao-orb" style="--orb:'+tint+'"></span>'
          +'<span class="ao-name">'+esc(locationOf(id,s.nodeId,state))+'<small>'+esc(Data.Resources.meta(key)?.name || "未知产物")+' · Lv.'+(s.level||1)+'</small></span>'
          +'<b class="'+(!active||full?"bad":"ao-green")+'">'+(!active||full?status:"+"+val(Sites.rateOf(state,id)*3600)+"/时")+' ›</b></span>'
          +'<span class="ao-fill"><i style="width:'+Math.min(100,100*(s.buffer||0)/(cap||1))+'%"></i></span><small>缓存 '+val(s.buffer||0)+' / '+val(cap)+' · '+(active?status:"请续费")+'</small></button>';
      }
    } else {
      const time = [Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,Math.floor(elapsed)%60].map(x=>String(x).padStart(2,"0")).join(":");
      html = '<div class="ao-summary">'+stat(paused?"已暂停统计":"本次统计时长",time)+stat("产出种类",rows.size)
        +'<button data-act="activityUnit">按'+(unit===3600?"小时":"分钟")+' ⇄</button></div>'
        +'<p>采集按当前速度，制造和伴生矿按近 60 秒均值。累计含基地缓存，不扣消耗。</p>';
      if (!rows.size) html += '<p>暂无产出。开始采集或完成制造后会自动显示。</p>';
      groups.forEach((title,g)=>{
        const list = [...rows.values()].filter(r=>r.group===g);
        if (!list.length) return;
        html += '<h4>'+title+'</h4>';
        for (const r of list) {
          const info = ammoMetaOf(r.key) || meta(r.key);
          let speed = r.rate || 0;
          for (const [t,n] of r.history) if (t > Math.floor(elapsed)-60) speed += n/Math.min(60,elapsed);
          html += '<details data-key="'+esc(g+":"+r.key)+'"><summary class="ao-line">'+icon(r.key)
            +'<span class="ao-name">'+esc(info?.name || r.key)+'</span><b class="ao-green">'+rate(speed)+'<small>累计 '+val(r.total)+'</small></b></summary>'
            +'<div class="ao-sources">'+[...r.sources].map(([name,n])=>'<div><span>'+esc(name)+'</span><b>'+val(n)+'</b></div>').join("")+'</div></details>';
        }
      });
      html += '<button class="ao-pause" data-act="activityPause">'+(paused?"继续统计":"暂停统计")+'</button>';
    }
    // 同一结构只更新数字，保留展开状态、滚动位置及按键焦点。
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    function patch(a,b) {
      if (a.nodeType===3) { if(a.data!==b.data) a.data=b.data; return; }
      for (const attr of b.attributes) if(a.getAttribute(attr.name)!==attr.value) a.setAttribute(attr.name,attr.value);
      while(a.childNodes.length>b.childNodes.length) a.lastChild.remove();
      for(let i=0;i<b.childNodes.length;i++){
        const x=a.childNodes[i],y=b.childNodes[i];
        if(!x) a.appendChild(y.cloneNode(true));
        else if(x.nodeName!==y.nodeName || x.dataset?.key!==y.dataset?.key) x.replaceWith(y.cloneNode(true));
        else patch(x,y);
      }
    }
    patch(root,tmp);
  }
  UI.ActivityOutput = {settle,render,toggleUnit(){unit=unit===3600?60:3600;},togglePause(){paused=!paused;}};
})(window.NSK);
