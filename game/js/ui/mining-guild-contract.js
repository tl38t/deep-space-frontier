// ================================================================
// 深空星疆 —— UI.MiningGuildContractView：第五轮专项委托界面
//   只负责渲染 / 点击转发；条件、计数、轮换、发奖全在 Engine.MiningGuildContract。
//   通讯窗挂 body（不在 #nsk-view 内），1Hz 整页重绘不会重排长文、不抢焦点。
// ================================================================
(function (root) {
  "use strict";
  var NSK = root.NSK = root.NSK || {};
  NSK.UI = NSK.UI || {};
  var VIEW = {};
  NSK.UI.MiningGuildContractView = VIEW;

  var ctx = null;
  var section = "regular";     // 常规默认选中；只存内存，不进存档、不影响抽故事
  var modal = null;            // { sid, phase, expanded }
  var modalEl = null;

  function E() { return (root.NSK && root.NSK.Engine) || null; }
  function D() { return (root.NSK && root.NSK.Data) || null; }
  function M() { var e = E(); return e && e.MiningGuildContract; }
  function S() { return ctx && ctx.getState ? ctx.getState() : null; }
  function esc(s) {
    if (ctx && ctx.esc) return ctx.esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function fmt(n) { return ctx && ctx.fmt ? ctx.fmt(n) : String(Math.floor(Number(n) || 0)); }
  function toast(m) { if (ctx && ctx.toast) ctx.toast(m); }
  function refresh() {
    if (ctx && ctx.renderView) ctx.renderView();
  }
  function saveNow() {
    try { return !!(ctx && ctx.save && ctx.save() === true); } catch (e) { return false; }
  }
  function settleToClick() {
    var e = E();
    if (e && e.Settle && typeof e.Settle.settle === "function") {
      try { e.Settle.settle(S(), Date.now()); return true; } catch (err) { console.error(err); return false; }
    }
  }

  function init(c) { ctx = c || {}; }
  function getSection() { return section === "special" ? "special" : (section === "strategic" ? "strategic" : "regular"); }
  function setSection(v) { section = v === "special" ? "special" : (v === "strategic" ? "strategic" : "regular"); }

  function contact() {
    var d = D(), cfg = d && d.MiningGuildContract;
    var fid = cfg ? cfg.CONFIG.factionId : "mining_guild";
    return (d && d.Factions && d.Factions.factionById) ? d.Factions.factionById(fid) : null;
  }

  function dailyCards(st) {
    const api=E().DailyContracts;
    if(!api) return "";
    const labels={paired:"遗址各3次",scan:"解析",same:"单处最高",batch:"同种最多",types:"品类",dispatch:"派遣",smelt:"精炼",ore:"原矿",kill:"击毁",frigate:"护卫舰",cash:"悬赏",clear:"通关",make:"制造"};
    const list=api.cards(st);
    const rows=list.map(v=>{
      const meta=D().Factions.factionById(v.id), a=v.active, x=v.story;
      const log=v.history.map(y=>`<details><summary>通讯回看 · ${esc(y.title)}</summary><p>${esc(y.before)}</p><p>${esc(y.done)}</p></details>`).join("");
      const done=a && api.ready(a);
      const action=done?"claim":a?"abandon":"accept";
      const button=a||v.available ? `<button type="button" class="sm" data-act="mgcDaily:${action}:${v.key}">${done?"领取奖励":a?"放弃委托":"接取专项"}</button>` :
        `<small>${v.rep<600?"友善还差 "+(600-v.rep)+" 声望":"今日额度已占用"}</small>`;
      let bar=a?api.progress(a).map(([k,n,m])=>`${labels[k]} ${n}/${m}`).join(" · "):"";
      if(a?.story==="twins"){
        const top=Object.values(a.parts).sort((x,y)=>y-x);
        bar=[0,1].map(i=>"遗址 "+(i+1)+" · "+Math.min(3,top[i]||0)+"/3").join("　");
      }
      const portrait=meta.contact.img?`<img src="${esc(meta.contact.img)}" alt="" loading="lazy">`:"<span>◈</span>";
      const status=done?"待领取":a?"进行中":v.available?"可接取":"可预览";
      const gift=D().DailyContracts[v.id];
      const giftHint=x?.id===api.giftStory[v.id] && !st.dailyContracts?.tokens?.[v.id]
        ? `<p>首次完成 · ${esc(gift.name)} · 本势力委托声望 +5%</p>`:"";
      return `<article class="mgc-card" style="--fac-color:${esc(meta.color)};margin:10px 0;border-color:var(--fac-color)">
        <header class="mgc-head"><div class="mgc-portrait">${portrait}</div>
        <div><h4>${esc(meta.name)}</h4><span>${esc(meta.contact.name)} · ${esc(meta.contact.title)}</span></div>
        <span class="mgc-status">${status}</span></header>
        ${x?`<div class="mgc-story"><b>${esc(x.title)}</b><p>${esc(done?x.done:x.before)}</p>
        <b>${esc(x.target)}</b>${bar?`<span class="mgc-rep-ok">${esc(bar)}</span>`:""}${giftHint}</div>
        <div class="mgc-rewards"><span>奖励</span><b>◆ ${fmt(v.reward.credits)} 星币</b><b>声望 +${v.reward.rep}</b><b>LP +${v.reward.lp}</b>${button}</div>`:"<p>暂无可执行目标，请先探索星系或查看常规委托。</p>"}
        ${log}</article>`;
    });
    return '<p class="dim">全势力每日共接一单 · 北京时间零点刷新 · 在途委托跨日保留</p>'+rows.join("");
  }
  function dailyAction(st,act){
    const [,action,key]=act.split(":");
    function run(){
      if(st!==S() || !settleToClick()){toast("结算未完成，请重试");return;}
      toast(E().DailyContracts.transact(st,action,key,Date.now(),saveNow));
      refresh();
    }
    if(action==="abandon") ctx.confirmBox({titleHtml:"放弃专项委托？",lines:["本单进度清零，接取日额度不返还。"],okText:"确认放弃",danger:true,onOk:run});
    else run();
    return true;
  }

  function renderSection() {
    var st = S(), m = M();
    if (!st || !m) return '<div class="mgc-card">专项委托模块未加载。</div>';
    var v = m.view(st, Date.now());
    if (!v) return '<div class="mgc-card">专项委托数据不可用。</div>';
    var meta = contact() || {};
    var c = meta.contact || {};
    var portrait = c.img
      ? '<img src="' + esc(c.img) + '" alt="" loading="lazy">'
      : '<span>◈</span>';
    var repTag = v.rep >= v.need
      ? '<b class="mgc-rep-ok">友善 ' + fmt(v.rep) + '</b>'
      : '<b class="mgc-rep-low">' + fmt(v.rep) + ' / ' + fmt(v.need) + '</b><small>距友善还差 ' + fmt(v.shortfall) + ' 点声望</small>';
    var pct = Math.min(100, Math.round(v.ratio * 100));
    var statusText = v.status === "accepted" ? "进行中"
      : v.status === "ready" ? "待领取"
        : v.status === "preview" ? "可预览" : "今日机会已用尽";
    var progressRow = v.active
      ? '<div class="mgc-progress"><div><span>实际采集 · ' + esc(v.config.itemName) + '</span><b>' + fmt(v.progressText) + ' / ' + fmt(v.target) + '</b></div><i><b style="width:' + pct + '%"></b></i></div>'
      : '<div class="mgc-progress mgc-progress-idle"><div><span>实际采集 · ' + esc(v.config.itemName) + '</span><b>0 / ' + fmt(v.target) + '</b></div><i><b style="width:0%"></b></i></div>';
    var ops = "";
    if (v.status === "ready") {
      ops = '<button class="sm primary" data-act="mgcClaim:' + esc(v.instanceId) + '">领取奖励</button>'
        + '<button class="sm" data-act="mgcOpen:1">查看通讯</button>';
    } else if (v.status === "accepted") {
      ops = '<button class="sm" data-act="mgcOpen:1">查看通讯</button>'
        + '<button class="sm danger" data-act="mgcAbandon:' + esc(v.instanceId) + '">放弃委托</button>';
    } else if (v.status === "preview") {
      ops = '<button class="sm primary" data-act="mgcAccept:' + esc(v.offerId) + '"' + (v.canAccept ? "" : " disabled") + '>' + (v.canAccept ? "接取委托" : "声望不足") + '</button>'
        + '<button class="sm" data-act="mgcOpen:1">阅读通讯</button>';
    } else {
      ops = '<span class="mgc-spent">今日已占用一次机会，北京时间零点刷新</span>';
    }
    var hist = v.history.length
      ? '<div class="mgc-history"><b>委托记录</b><div>' + v.history.map(function (h) {
        return '<button class="mgc-hist" data-act="mgcOpen:' + esc(h.storyId) + ':done">' + esc(h.title) + '</button>';
      }).join("") + '</div></div>'
      : "";
    var mem = v.mementos.length
      ? '<div class="mgc-memento"><b>势力信物</b><span title="' + esc((D().MiningGuildContract.CONFIG.mementoDesc) || "") + '">' + esc(D().MiningGuildContract.CONFIG.mementoName) + '</span><small>边陲矿业公会委托声望 +5% · 不占仓储 · 不可交易</small></div>'
      : "";
    const mine = '<article class="mgc-card" style="--fac-color:' + esc(meta.color || "#b5793f") + '">'
      + '<header class="mgc-head"><div class="mgc-portrait">' + portrait + '</div>'
      + '<div><small>SPECIAL CONTRACT / ' + esc(v.config.sourceCode) + '</small>'
      + '<h4>' + esc(v.config.sourceTitle) + '</h4>'
      + '<span>' + esc(c.name || "戈登·黑尔") + ' · ' + esc(c.title || "工头") + ' · ' + esc(meta.name || "边陲矿业公会") + '</span></div>'
      + '<span class="mgc-status">' + esc(statusText) + '</span></header>'
      + '<div class="mgc-story"><small>故事标题</small><b>' + esc(v.story ? v.story.title : "暂无通讯") + '</b><p>' + esc(v.story ? v.story.brief : "今日机会已用尽。") + '</p></div>'
      + '<div class="mgc-cond"><span>接取条件</span>' + repTag + '</div>'
      + '<div class="mgc-cond">全团每日限接 1 份专项委托 · 北京时间零点刷新</div>'
      + progressRow
      + '<div class="mgc-rewards"><span>奖励</span><b>◆ ' + fmt(v.reward.credits) + ' 星币</b><b>声望 +' + fmt(v.reward.rep) + '</b><b>LP +' + fmt(v.reward.lp) + '</b></div>'
      + '<div class="mgc-ops">' + ops + '</div>'
      + hist + mem
      + '</article>';
    const others=dailyCards(st);
    return st.dailyContracts?.active ? others+mine : mine+others;
  }

  function closeModal() {
    modal = null;
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }
  function openModal(storyId, phase) {
    var st = S(), m = M();
    if (!st || !m) return;
    var v = m.view(st, Date.now());
    var sid = storyId || (v && v.storyId);
    if (!sid) return;
    var mode = phase === "done" ? "done" : "before";
    var cfg = D().MiningGuildContract;
    var s = cfg.storyById(sid);
    if (!s) return;
    var first = mode === "before" ? m.markSeen(st, sid) : false;
    modal = { offerId: v.offerId, sid: sid, phase: mode, expanded: first || mode === "done" };
    drawModal();
  }
  function drawModal() {
    closeModalDomOnly();
    if (!modal) return;
    var st = S(), m = M();
    var cfg = D().MiningGuildContract;
    var s = cfg.storyById(modal.sid);
    if (!s) { modal = null; return; }
    var v = m.view(st, Date.now());
    var lines = modal.expanded ? m.paragraphs(modal.sid, modal.phase) : [s.brief];
    var title = modal.phase === "done" ? "通讯存档 · " + s.title : s.title;
    var accept = v && v.canAccept && v.offerId === modal.offerId && modal.phase === "before"
      ? '<button class="sm primary" data-act="mgcAccept:' + esc(modal.offerId) + '">接取委托</button>' : "";
    var expand = (!modal.expanded && modal.phase === "before")
      ? '<button class="sm" data-act="mgcExpand:1">展开原文</button>' : "";
    var body = lines.map(function (t, i) {
      return '<p class="mgc-line' + (i === 0 ? " first" : "") + '">' + esc(t) + '</p>';
    }).join("");
    var el = document.createElement("div");
    el.className = "wh-detail-mask mgc-mask";
    el.innerHTML = '<section class="wh-detail mgc-letter" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">'
      + '<button class="whd-x" data-act="mgcClose:1" title="关闭通讯" aria-label="关闭通讯">✕</button>'
      + '<div class="mgc-letter-head"><span>MINING GUILD / COMMS LOG</span><h3>' + esc(title) + '</h3></div>'
      + '<div class="mgc-letter-body">' + body + '</div>'
      + '<div class="mgc-letter-acts">' + accept + expand
      + '<button class="sm" data-act="mgcSkip:1">' + (modal.expanded ? "关闭通讯" : "跳过") + '</button></div>'
      + '</section>';
    document.body.appendChild(el);
    modalEl = el;
  }
  function closeModalDomOnly() {
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }

  function handleAction(act) {
    if (!act || act.indexOf("mgc") !== 0) return false;
    var st = S(), m = M();
    if (!st || !m) return true;
    if(act.startsWith("mgcDaily:")) return dailyAction(st,act);
    var parts = String(act).split(":");
    var cmd = parts[0], a = parts[1] || "";
    if (cmd === "mgcSection") { setSection(a); refresh(); return true; }
    if (cmd === "mgcOpen") { openModal(a === "1" ? null : a, parts[2] || "before"); return true; }
    if (cmd === "mgcClose" || cmd === "mgcSkip") { closeModal(); return true; }
    if (cmd === "mgcExpand") {
      if (modal) { modal.expanded = true; drawModal(); }
      return true;
    }
    const expected = parts.slice(1).join(":");
    function run(action) {
      if (S() !== st || !settleToClick()) { toast("结算未完成，请重试"); return; }
      const result = m.transact(st, action, Date.now(), expected, saveNow);
      if (!result.ok) toast(result.err);
      else if (action === "accept") { closeModal(); toast("已接取矿业公会专项委托"); }
      else if (action === "abandon") toast("已放弃专项委托，进度清零");
      else toast("已领取 ◆" + fmt(result.reward.credits) + " · 声望 +" + result.reward.rep + " · LP +" + result.reward.lp
        + (result.memento ? " · 获得「" + D().MiningGuildContract.CONFIG.mementoName + "」" : ""));
      refresh();
    }
    if (cmd === "mgcAccept") run("accept");
    if (cmd === "mgcClaim") run("claim");
    if (cmd === "mgcAbandon") {
      const v = m.view(st, Date.now());
      if (!v || v.instanceId !== expected || v.status !== "accepted") { toast("委托已更新"); return true; }
      ctx.confirmBox({
        kicker: "SPECIAL CONTRACT / 放弃委托",
        titleHtml: "放弃「" + esc(v.story.title) + "」？",
        lines: ["本单采集进度将清零", "接取日的机会不返还。放弃往日委托不占今天的额度。"],
        okText: "确认放弃", danger: true, onOk: function () { run("abandon"); }
      });
    }
    return true;
  }

  VIEW.init = init;
  VIEW.renderSection = renderSection;
  VIEW.handleAction = handleAction;
  VIEW.getSection = getSection;
  VIEW.setSection = setSection;
  VIEW.closeModal = closeModal;
})(typeof window !== "undefined" ? window : this);
