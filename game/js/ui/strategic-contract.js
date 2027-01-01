// ================================================================
// 深空星疆 —— UI.StrategicContractView：第七轮 · 联邦海军战略合约界面
//   只负责渲染与点击转发；额度、阶段、资产计划/扣除、进度、奖励在引擎。
//   通讯窗挂 body，1Hz 重绘不重排长文、不抢焦点；打开/关闭弹窗不推进任何状态。
// ================================================================
(function (root) {
  "use strict";
  var NSK = root.NSK = root.NSK || {};
  NSK.UI = NSK.UI || {};
  var VIEW = {};
  NSK.UI.StrategicContractView = VIEW;

  var ctx = null;
  var modal = null;         // { id, expanded }
  var modalEl = null;

  function E() { return (root.NSK && root.NSK.Engine) || null; }
  function D() { return (root.NSK && root.NSK.Data) || null; }
  function M() { var e = E(); return e && e.StrategicContract; }
  function S() { return ctx && ctx.getState ? ctx.getState() : null; }
  function esc(s) {
    if (ctx && ctx.esc) return ctx.esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function fmt(n) { return ctx && ctx.fmt ? ctx.fmt(n) : String(Math.floor(Number(n) || 0)); }
  function toast(m) { if (ctx && ctx.toast) ctx.toast(m); }
  function refresh() { if (ctx && ctx.renderView) ctx.renderView(); }
  function saveNow() { try { return !!(ctx && ctx.save && ctx.save() === true); } catch (e) { return false; } }
  function settleToClick() {
    var e = E();
    if (e && e.Settle && typeof e.Settle.settle === "function") {
      try { e.Settle.settle(S(), Date.now()); return true; } catch (err) { return false; }
    }
    return false;
  }
  function init(c) { ctx = c || {}; closeModal(); }

  function chapterOf(id) {
    var d = D(), sc = d && d.StrategicContract;
    return sc && sc.chapterById ? sc.chapterById(id) : null;
  }
  function stageOf(st) {
    var d = D(), sc = d && d.StrategicContract;
    return sc && sc.stageByNum ? sc.stageByNum(st) : null;
  }
  function stageDemandSummary(stage) {
    if (!stage) return "";
    if (stage.objectives) {
      return (stage.objectives.lowSecKillsLabel || "低安区域普通据点击杀") + " ×" + fmt(stage.objectives.lowSecKills)
        + " + " + (stage.objectives.dsBand3ClearsLabel || "完整通关低安（0.4～0.3）4/10 死亡空间") + " ×" + fmt(stage.objectives.dsBand3Clears);
    }
    return (stage.demands || []).map(function (d) {
      return (d.label || d.item) + " ×" + fmt(d.qty) + (d.kind === "ship" ? "（闲置/空装/未强化/未占用）" : d.kind === "equipment" ? "（库存或闲置未强化实例）" : "");
    }).join(" + ");
  }
  function statusLabel(v) {
    if (v.status === "ready") return "待领取最终奖励";
    if (v.status === "active") return "进行中 · 第" + (v.stage === 1 ? "一" : v.stage === 2 ? "二" : "三") + "阶段";
    if (v.status === "preview") return v.canAccept ? "待接取" : "条件未满足";
    return "本周已用尽";
  }
  function resultTone(ok, low) { return ok ? '<b class="sgc-ok">' + esc(low) + '</b>' : '<b class="sgc-low">' + esc(low) + '</b>'; }

  function weeklyCard(st,id) {
    const v=E().WeeklyContracts.view(st,id);
    if(!v) return "";
    const {cfg,key,a,plans,rows,reward:r}=v, meta=D().Factions.factionById(id);
    const chapter=(k,open=false)=>{
      const [title,...lines]=cfg.chapters[k];
      return `<details class="sgc-story" ${open?"open":""}><summary style="cursor:pointer;color:#bed9ee">${esc(title)}</summary>${lines.map(t=>`<p style="white-space:pre-line;margin:6px 0;line-height:1.65">${esc(t)}</p>`).join("")}</details>`;
    };
    const btn=(cmd,label,disabled=false)=>`<button class="sm ${cmd==="abandon"?"danger":""}" data-act="sgcWeekly:${key}:${cmd}" ${disabled?"disabled":""}>${label}</button>`;
    const focus=!a?[]:a.stage===1?["first"]:a.stage===2?["report","second"]:a.route==="station"?["delivery","station"]:[a.route];
    const archived=Object.keys(cfg.chapters).filter(k=>v.log.includes(k)&&!focus.includes(k));
    const last=st.weeklyContracts?.history?.find(h=>h.key.startsWith(id+"."));
    const status=a?"第 "+a.stage+" 阶段":!v.open?"额度已占用":v.permit&&v.rep>=3800?"可接取":"可预览";
    const names={report:"提交记录",repair:"A · 就地复航",tow:"B · 外站拖运",station:"交付物资",repairEnd:"交付并领奖",stationEnd:"交付并领奖",towEnd:"领取奖励"};
    return `<article class="sgc-card" data-weekly="${id}" style="margin:10px 0;border-color:${esc(meta.color)}">
      <header class="sgc-head"><div class="mgc-portrait"><img src="${esc(meta.contact.img)}" alt=""></div>
      <div class="sgc-head-main"><small>${esc(meta.name)}</small><h4>战略合约 · ${cfg.title}</h4><span>${esc(meta.contact.name)} · ${esc(meta.contact.title)}</span></div>
      <span class="sgc-status">${status}</span></header>
      ${chapter("intro")}
      <div class="sgc-cond"><div class="sgc-cond-row">尊敬 · ${Math.floor(v.rep)} / 3,800　拓荒许可${v.permit?"已取得":"未取得"}</div></div>
      <div class="sgc-allreq"><b>合约全程</b><ul>${cfg.preview.map((t,i)=>`<li><span>0${i+1}</span><i>${t}</i></li>`).join("")}</ul>
      <small>星币 ${r.credits.toLocaleString()} · 声望 +${r.rep} · LP +${r.lp}<br>首通 · ${cfg.gift} · 本势力委托星币 +5%</small></div>
      ${focus.map(k=>chapter(k,true)).join("")}
      ${rows.map(([name,n,m])=>`<div class="sgc-cond-row"><span>${esc(name)}</span>${resultTone(n>=m,Math.floor(n)+" / "+m)}</div>`).join("")}
      ${plans.map(p=>`<div class="sgc-ops">${p.items.map(i=>resultTone(i.have>=i.n,i.name+" "+Math.floor(i.have)+" / "+i.n)).join("")}${btn(p.action,names[p.action],!p.ok)}</div>`).join("")}
      <div class="sgc-ops">${a?btn("abandon","放弃合约"):btn("accept","接取合约",!v.open||!v.permit||v.rep<3800)}</div>
      ${last?`<div class="sgc-allreq"><b>上次结算 · 星币 ${last.reward.credits} · 声望 +${last.reward.rep} · LP +${last.reward.lp}</b>${!a?chapter(last.action,true):""}</div>`:""}
      ${archived.length?`<details class="sgc-story"><summary>通讯回看</summary>${archived.map(k=>chapter(k)).join("")}</details>`:""}
      </article>`;
  }
  function weeklyAction(st,key,action){
    const api=E().WeeklyContracts;
    const v=api.view(st,key.split(".")[0]);
    if(!v || v.key!==key){toast("请重新查看合约");refresh();return true;}
    function run(){
      if(S()!==st || !settleToClick()){toast("结算未完成，请重试");return;}
      const result=api.transact(st,key,action,Date.now(),saveNow);
      refresh();toast(result.ok?result.msg:result.err);
      if(result.ok) {
        const card=document.querySelector('[data-weekly="'+v.fid+'"]');
        const target=card?.querySelector(action.endsWith("End")?".sgc-allreq details[open]":"details[open]")||card;
        target?.scrollIntoView({block:"center"});
      }
    }
    const plan=v.plans.find(p=>p.action===action);
    const abandoning=action==="abandon";
    const spent={repair:"动力控制核心 ×6、舰船功能组件 ×6",tow:"燃料 ×600",station:"动力控制核心 ×8、舰船功能组件 ×16、燃料 ×400"};
    const lines=abandoning?["放弃会清空本单进度，不返还接取周额度。",v.a?.route?"已交付且不退还："+spent[v.a.route]:"尚未扣除物资。"]:
      (plan?.items||[]).map(i=>i.name+" ×"+i.n+"　预计剩余 "+Math.floor(i.have-i.n));
    if(plan?.items.length && v.plans.length>1) lines.push("确认后锁定本周路线，已交物资不返还。");
    if(action==="accept") lines.push("三份战略合约每周共接一份。跨周保留，放弃不返还接取周额度。");
    if(lines.length) ctx.confirmBox({kicker:"战略合约",titleHtml:(abandoning?"放弃":action==="accept"?"接取":"确认交付")+"《"+v.cfg.title+"》",lines,okText:abandoning?"确认放弃":"确认",danger:abandoning,onOk:run});
    else run();
    return true;
  }

  function renderSection() {
    var st = S(), m = M();
    if (!st || !m) return '<div class="sgc-card">战略合约模块未加载。</div>';
    var v = m.view(st, Date.now());
    if (!v) return '<div class="sgc-card">战略合约数据不可用。</div>';
    var d = D(), meta = (d.Factions && d.Factions.factionById) ? d.Factions.factionById(v.config.factionId) : {};
    var contact = meta.contact || {};
    var prologue = chapterOf("prologue");
    var brief = "";
    if (v.active && v.stageCfg) brief = v.stageCfg.brief;
    else if (prologue) brief = prologue.brief;

    // 条件（两个门槛始终可见）
    var repHtml = resultTone(v.eligible.repOk,
      (v.eligible.repOk ? "已达标 · 尊敬 " : "未达标 · ") + fmt(v.rep) + " / " + fmt(v.need)
        + (v.eligible.repOk ? "" : "（还差 " + fmt(v.eligible.shortfall) + "）"));
    var permitHtml = resultTone(v.permitOk, v.permitOk ? "已获低安许可" : "未获低安许可（需先完成拓荒许可）");
    var quotaHtml = '<b class="' + (v.quota.available ? "sgc-ok" : "sgc-low") + '">全团每周 1 份 · '
      + (v.quota.available ? "本周可用" : "本周已用 / 在途") + ' · W' + fmt(v.period) + '</b>';

    // 全部阶段需求（接取前一览）
    var allReq = '<div class="sgc-allreq"><b>全部阶段需求（接取前一览）</b><ul>'
      + v.stages.map(function (s) {
        return '<li><span>第' + (s.id === 1 ? "一" : s.id === 2 ? "二" : "三") + '阶段 · ' + esc(s.title) + '</span><i>'
          + esc(stageDemandSummary(s)) + '</i></li>';
      }).join("")
      + '</ul><small>奖励：◆ ' + fmt(v.reward.credits) + ' 星币 · 联邦海军声望 +' + fmt(v.reward.rep) + ' · LP +' + fmt(v.reward.lp)
      + ' · 首次完成纪念物（联邦海军委托星币 +5%）</small></div>';

    var progressHtml = "";
    var ops = "";
    if (v.status === "active" || v.status === "ready") {
      var a = v.active;
      if (v.stage < 3) {
        var plan = v.plan;
        var rows = plan && plan.demands ? plan.demands.map(function (dmd) {
          var haveTxt = dmd.kind === "resource"
            ? fmt(Math.floor(dmd.have)) + " / " + fmt(dmd.qty)
            : dmd.kind === "ship"
              ? fmt(Math.floor(dmd.have)) + " / " + fmt(dmd.qty) + " 艘闲置安全舰"
              : fmt(Math.floor(dmd.have)) + " / " + fmt(dmd.qty) + " 件（安全库存/实例）";
          return '<div class="sgc-plan-row' + (dmd.ok ? "" : " lack") + '"><span>' + esc(dmd.label) + '</span><b>' + haveTxt + '</b></div>';
        }).join("") : "";
        progressHtml = '<div class="sgc-stage-box"><div class="sgc-stage-head"><small>当前阶段</small><b>第' + (v.stage === 1 ? "一" : "二") + '阶段 · ' + esc(v.stageCfg.title) + '</b></div>'
          + '<p class="sgc-stage-brief">' + esc(v.stageCfg.brief) + '</p>'
          + '<div class="sgc-plan">' + rows + '</div>'
          + (plan && plan.allOk ? "" : '<small class="sgc-lack-hint">缺少：' + esc(plan ? (plan.shortfall || "物资不足") : "物资不足") + '</small>')
          + '</div>';
        ops = '<button class="sm primary" data-act="sgcDeliver:' + esc(a.id) + '"' + (plan && plan.allOk ? "" : " disabled") + '>交付本阶段物资</button>'
          + '<button class="sm" data-act="sgcOpen:stage' + v.stage + '">查看本阶段通讯</button>'
          + '<button class="sm danger" data-act="sgcAbandon:' + esc(a.id) + '" title="放弃后已交物资不返还，本周机会不恢复">放弃合约</button>';
      } else {
        var pr = v.progressText, tg = v.targets;
        var p1 = Math.min(100, Math.round(pr.lowSecKills / Math.max(1, tg.lowSecKills) * 100));
        var p2 = Math.min(100, Math.round(pr.dsBand3Clears / Math.max(1, tg.dsBand3Clears) * 100));
        progressHtml = '<div class="sgc-stage-box"><div class="sgc-stage-head"><small>当前阶段</small><b>第三阶段 · ' + esc(v.stageCfg.title) + '</b></div>'
          + '<div class="sgc-bar"><div><span>' + esc(tg.lowSecKillsLabel || "低安区域普通据点击杀") + '</span><b>' + fmt(pr.lowSecKills) + ' / ' + fmt(tg.lowSecKills) + ' 艘</b></div><i><b style="width:' + p1 + '%"></b></i></div>'
          + '<div class="sgc-bar"><div><span>' + esc(tg.dsBand3ClearsLabel || "完整通关低安（0.4～0.3）4/10 死亡空间") + '</span><b>' + fmt(pr.dsBand3Clears) + ' / ' + fmt(tg.dsBand3Clears) + ' 次</b></div><i><b style="width:' + p2 + '%"></b></i></div>'
          + '<small class="sgc-lack-hint">两项独立累计；第三阶段达标后手动领取最终奖励。旧战绩不追溯。</small></div>';
        ops = (v.ready
          ? '<button class="sm primary" data-act="sgcClaim:' + esc(a.id) + '">领取最终奖励</button>'
          : '')
          + '<button class="sm" data-act="sgcOpen:stage3">查看第三阶段通讯</button>'
          + (v.ready ? "" : '<button class="sm danger" data-act="sgcAbandon:' + esc(a.id) + '" title="放弃后已交物资不返还，本周机会不恢复">放弃合约</button>');
      }
    } else if (v.status === "preview") {
      ops = '<button class="sm primary" data-act="sgcAccept:' + esc(v.canAcceptId) + ':' + esc(v.canAcceptPeriod) + '"' + (v.canAccept ? "" : " disabled") + '>接受战略合约</button>'
        + '<button class="sm" data-act="sgcOpen:prologue">阅读序章</button>';
      if (!v.canAccept) {
        ops += '<span class="sgc-lack-hint">' + esc(!v.eligible.repOk ? "需联邦海军声望达到尊敬 3,800，并已获低安许可" : (!v.eligible.permitOk ? "需先获得低安许可" : "本周暂不可接取")) + '</span>';
      }
    } else {
      ops = '<span class="sgc-spent">本周接取机会已用尽（或合约进行中），北京时间周一 00:00 换周；跨周保留进度，不积攒旧周机会。</span>';
    }

    // 通讯档案
    var archive = '<div class="sgc-archive"><b>通讯档案（仅已解锁）</b><div>'
      + v.chapters.map(function (id) {
        var ch = chapterOf(id);
        if (!ch) return "";
        return '<button class="sgc-chip' + (v.seen[id] ? "" : " unseen") + '" data-act="sgcOpen:' + esc(id) + '">' + esc(ch.title) + '</button>';
      }).join("") + '</div></div>';

    // 奖励记录 / 独立收藏
    var hist = v.history.length
      ? '<div class="sgc-record"><b>奖励记录</b><ul>' + v.history.map(function (h) {
        return '<li>W' + fmt(h.period) + ' · 已完成三阶段 · ◆' + fmt(h.credits) + ' · 声望 +' + fmt(h.rep) + ' · LP +' + fmt(h.lp) + '</li>';
      }).join("") + '</ul></div>'
      : "";
    var mem = v.mementos.length
      ? '<div class="sgc-memento"><b>势力信物</b><span title="' + esc(v.config.mementoDesc) + '">' + esc(v.config.mementoName) + '</span><small>' + esc(v.config.mementoDesc) + ' · 联邦海军委托星币 +5% / 不占仓储 / 不可交易</small></div>'
      : "";

    const navy = '<article class="sgc-card" style="--fac-color:' + esc(meta.color || "#3f7fd0") + '">'
      + '<header class="sgc-head"><div class="sgc-portrait" aria-hidden="true">⚓</div>'
      + '<div class="sgc-head-main"><small>' + esc(v.config.sourceCode) + ' · W' + fmt(v.period) + '</small>'
      + '<h4>' + esc(v.config.sourceTitle) + '</h4>'
      + '<span>' + esc(v.config.signer) + ' · ' + esc(v.config.signerTitle) + ' · ' + esc((meta && meta.name) || "联邦海军") + '</span></div>'
      + '<span class="sgc-status">' + esc(statusLabel(v)) + '</span></header>'
      + '<div class="sgc-story"><small>' + (v.active ? "当前阶段简报" : "序章") + '</small><b>'
      + esc(v.active && v.stageCfg ? "第" + (v.stage === 1 ? "一" : v.stage === 2 ? "二" : "三") + "阶段 · " + v.stageCfg.title : (prologue ? prologue.title : "黎明之前"))
      + '</b><p>' + esc(brief || "") + '</p></div>'
      + '<div class="sgc-cond">'
      + '<div class="sgc-cond-row"><span>条件一 · 联邦海军声望（尊敬 ' + fmt(v.need) + '）</span>' + repHtml + '</div>'
      + '<div class="sgc-cond-row"><span>条件二 · 低安许可</span>' + permitHtml + '</div>'
      + '<div class="sgc-cond-row"><span>接取额度</span>' + quotaHtml + '</div>'
      + '</div>'
      + allReq
      + progressHtml
      + '<div class="sgc-ops">' + ops + '</div>'
      + archive + hist + mem
      + '</article>';
    if(!E().WeeklyContracts) return navy;
    const ids=Object.keys(D().WeeklyContracts);
    const current=st.weeklyContracts?.active?.fid;
    const cards=ids.filter(id=>id!==current).map(id=>weeklyCard(st,id)).join("");
    return '<p class="dim">每周共接一份战略合约 · 北京时间周一零点换周 · 跨周保留进度</p>'
      +(current?weeklyCard(st,current):"")+navy+cards;
  }

  // ---------- 通讯窗 ----------
  function closeModalDomOnly() {
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }
  function closeModal() { modal = null; closeModalDomOnly(); }
  function isUnlocked(st, id) {
    var m = M();
    if (!m) return false;
    var c = m.ensure(st);
    var list = m.unlockedChapterIds(c);
    return list.indexOf(id) >= 0;
  }
  function openChapter(id) {
    var st = S(), m = M();
    if (!st || !m) return;
    var ch = chapterOf(id);
    if (!ch) return;
    if (!isUnlocked(st, id)) { toast("该通讯尚未解锁"); return; }
    var first = !m.isSeen(st, id);
    m.markSeen(st, id);
    modal = { id: id, expanded: first };
    drawModal();
  }
  function drawModal() {
    closeModalDomOnly();
    if (!modal) return;
    var st = S(), m = M();
    var ch = chapterOf(modal.id);
    if (!ch) { modal = null; return; }
    var v = m.view(st, Date.now());
    var lines = modal.expanded ? ch.body : [ch.brief];
    var body = lines.map(function (t, i) {
      return '<p class="sgc-line' + (i === 0 ? " first" : "") + '">' + esc(t) + '</p>';
    }).join("");
    var accept = (modal.id === "prologue" && v && v.canAccept)
      ? '<button class="sm primary" data-act="sgcAccept:' + esc(v.canAcceptId) + ':' + esc(v.canAcceptPeriod) + '">接受战略合约</button>' : "";
    var expand = (!modal.expanded)
      ? '<button class="sm" data-act="sgcExpand:1">展开原文</button>' : "";
    var el = document.createElement("div");
    el.className = "wh-detail-mask sgc-mask";
    el.innerHTML = '<section class="wh-detail sgc-letter" role="dialog" aria-modal="true" aria-label="' + esc(ch.title) + '">'
      + '<button class="whd-x" data-act="sgcClose:1" title="关闭通讯" aria-label="关闭通讯">✕</button>'
      + '<div class="sgc-letter-head"><span>FEDERAL NAVY / COMMS ARCHIVE</span><h3>' + esc(ch.title) + '</h3></div>'
      + '<div class="sgc-letter-body">' + body + '</div>'
      + '<div class="sgc-letter-acts">' + accept + expand
      + (modal.id === "prologue" && v && !v.canAccept ? '<button class="sm" data-act="sgcClose:1">暂不介入</button>' : '')
      + '<button class="sm" data-act="sgcClose:1">' + (modal.expanded ? "关闭通讯" : "跳过") + '</button></div>'
      + '</section>';
    document.body.appendChild(el);
    modalEl = el;
  }

  function planConfirmLines(plan) {
    var lines = plan.demands.map(function (d) {
      if (d.kind === "resource") {
        return { html: '<b>' + esc(d.label) + '</b>：扣除 ' + fmt(d.qty) + '（当前可用 ' + fmt(Math.floor(d.have)) + '）' };
      }
      if (d.kind === "ship") {
        return { html: '<b>' + esc(d.label) + '</b>：扣除 ' + fmt(d.uids.length) + ' 艘闲置安全舰 · UID '
          + esc(d.uids.join(", ")) + '<br><small>仅闲置、空装、未强化、未占用；在役舰不参与</small>' };
      }
      var parts = "";
      if (d.stackUse > 0) parts += "库存 ×" + fmt(d.stackUse);
      if (d.uids.length) parts += (parts ? " + " : "") + "闲置实例 ×" + fmt(d.uids.length) + "（" + esc(d.uids.join(", ")) + "）";
      return { html: '<b>' + esc(d.label) + '</b>：扣除 ' + parts + '<br><small>已装配 / 强化实例不参与，库存与实例不重复计数</small>' };
    });
    lines.push({ html: '<small>确认时重查实例、阶段、库存与资产身份；有一项不足或变化则全部撤销。</small>' });
    return lines;
  }

  function runAction(action, at, args, onOkMsg) {
    var st = S(), m = M();
    if (!st || !m) return null;
    var res = m.transact(st, action, at, args, saveNow);
    if (!res.ok) { toast(res.err || "操作失败"); refresh(); return res; }
    toast(onOkMsg(res));
    refresh();
    return res;
  }

  function handleAction(act) {
    if (!act || act.indexOf("sgc") !== 0) return false;
    var st = S(), m = M();
    if (!st || !m) return true;
    var parts = String(act).split(":");
    if(parts[0]==="sgcWeekly") return weeklyAction(st,parts[1],parts[2]);
    var cmd = parts[0];
    if (cmd === "sgcOpen") { openChapter(parts[1]); return true; }
    if (cmd === "sgcClose" || cmd === "sgcSkip") { closeModal(); return true; }
    if (cmd === "sgcExpand") { if (modal) { modal.expanded = true; drawModal(); } return true; }
    if (cmd === "sgcAccept") {
      var iid = parts[1], period = Number(parts[2]);
      settleToClick();
      var v0 = m.view(st, Date.now());
      var r = m.transact(st, "accept", Date.now(), { instanceId: iid, period: period }, saveNow);
      if (!r.ok) { toast(r.err || "接取失败"); refresh(); return true; }
      closeModal();
      toast("已接取联邦海军战略合约《黎明之前》");
      refresh();
      if (!m.isSeen(st, "stage1")) openChapter("stage1");
      return true;
    }
    if (cmd === "sgcDeliver") {
      var did = parts[1];
      settleToClick();
      var p = m.stagePlan(st, Date.now(), did);
      if (!p.ok) { toast(p.err || "无法预览交付"); refresh(); return true; }
      if (!p.allOk) { toast("物资不足：" + (p.shortfall || "请检查库存与资产")); refresh(); return true; }
      var v = m.view(st, Date.now());
      var stageTitle = v && v.stageCfg ? v.stageCfg.title : ("第" + p.stage + "阶段");
      ctx.confirmBox({
        kicker: "STRATEGIC CONTRACT / 阶段交付",
        titleHtml: "确认交付第" + (p.stage === 1 ? "一" : "二") + "阶段物资？",
        lines: planConfirmLines(p),
        okText: "确认交付",
        onOk: function () {
          settleToClick();
          var rr = runAction("deliver", Date.now(), { instanceId: did, planToken: p.signature }, function (res) {
            return "已交付「" + stageTitle + "」，自动进入第" + (res.stage === 2 ? "二" : "三") + "阶段";
          });
          if (rr && rr.ok) {
            var nextId = rr.stage === 2 ? "stage1Done" : "stage2Done";
            if (!m.isSeen(st, nextId)) openChapter(nextId);
          }
        }
      });
      return true;
    }
    if (cmd === "sgcAbandon") {
      var aid = parts[1];
      var vv = m.view(st, Date.now());
      if (!vv || !vv.active || vv.active.id !== aid || vv.ready) { toast(vv && vv.ready ? "合约已完成，请先领取最终奖励" : "委托已更新"); refresh(); return true; }
      ctx.confirmBox({
        kicker: "STRATEGIC CONTRACT / 放弃合约",
        titleHtml: "放弃战略合约《黎明之前》？",
        lines: ["已交物资不返还", "未交物资不扣除", "本周已用接取机会不恢复；跨周放弃旧单不消耗本周机会"],
        okText: "确认放弃", danger: true,
        onOk: function () {
          settleToClick();
          runAction("abandon", Date.now(), { instanceId: aid }, function () { return "已放弃战略合约《黎明之前》"; });
          closeModal();
        }
      });
      return true;
    }
    if (cmd === "sgcClaim") {
      var cid = parts[1];
      settleToClick();
      var cr = runAction("claim", Date.now(), { instanceId: cid }, function (res) {
        return "已领取最终奖励 ◆" + fmt(res.reward.credits) + " · 联邦海军声望 +" + fmt(res.reward.rep) + " · LP +" + fmt(res.reward.lp)
          + (res.memento ? " · 获得「" + D().StrategicContract.CONFIG.mementoName + "」" : "");
      });
      if (cr && cr.ok && !m.isSeen(st, "final")) openChapter("final");
      return true;
    }
    return true;
  }

  VIEW.init = init;
  VIEW.renderSection = renderSection;
  VIEW.handleAction = handleAction;
  VIEW.openChapter = openChapter;
  VIEW.closeModal = closeModal;
})(typeof window !== "undefined" ? window : this);
