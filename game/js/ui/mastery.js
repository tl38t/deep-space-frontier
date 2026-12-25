// ================================================================
// 深空星疆 —— UI.MasteryView：成就页并列「成就｜军团精通」面板
//   数据唯一出口：Engine.Mastery（summary / validatePlan / confirm / reset / setTitle）
//   草稿保存在模块变量中（不依赖 DOM），1Hz 重绘不丢草稿；未确认不加点、不发称号。
// ================================================================
(function (root) {
  "use strict";
  var NSK = root.NSK = root.NSK || {};
  NSK.UI = NSK.UI || {};
  var MV = {};
  NSK.UI.MasteryView = MV;

  var ctx = null;
  var sub = "ach";              // "ach" | "mastery"
  var pathSel = "mining";
  var nodeSel = null;
  var draft = null;             // { nodeId: level }（含已确认 + 草稿增量）
  var draftDirty = false;
  var sourcesOpen = false;

  var EXCEPTIONS = {
    mining_resonance: "仅普通矿石与气体；月矿不吃。按 10% 双倍期望折算为 ×1.10。",
    mining_companion: "仅普通矿石主产量的 8% 额外给同阶映射矿：铁硅↔赤镍、蓝硼↔同位、诺瓦↔重锆、极星返同种；不扣主产、不递归、不出气体/月矿/特殊物品，不重复给经验与进度。分数余量按资源保留。",
    industry_recycle: "仅白名单基础材料（普通矿、气、精炼材、行星原料）按实际已扣量累计，满 20 返 1；排除星币、蓝图、月矿、装备本体、组件成品、稀有掉落、任务品、泰坦专材；停工与取消不返；按批付款快照结算。",
    industry_extra: "仅精炼、舰船组件、弹药、燃料、增强剂完成后 8% 概率额外产 1 批基础配方数量；不复制暴击/装备/舰船/奇珍，不触发经验、成就、志向与教程；稳定批次序列。",
    combat_elite: "仅精英与首领吃额外 ×1.20，普通敌人不吃。",
    combat_last: "本舰结构严格低于 30% 时受到伤害 ×0.75；跨线的那次伤害按受击前状态计算、不追溯；回复到阈值即失效。",
    explore_second: "成功后 10% 概率额外抽 1 件普通可重复资源/普通文物；排除宇宙奇珍、独占品、蓝图、LP、经验与二次触发；不二次收费、不额外记成功/经验/许可进度。",
    explore_cosmic: "仅影响考古宇宙奇珍的正式抽取（基础 0.1% → 0.15%），不改变唯一性。",
    trade_partner: "北京时间每日每势力首个成功委托声望额外 ×1.50（按成功结算时刻记录，未激活也记录首单，失败不消耗；重置/补点不能多领）。",
    trade_purchase: "每日补给当天第 1~5 份倍率：1、2、3、8、16…（覆盖报价/下次价/卡片/确认/成交/搜索/跨店）；永久蓝图与母舰不打折。",
    support_emergency: "缺油时母舰工作速度由 30% 提升到 50%（真实生产、自制燃料恢复、预计完成时间与离线工时同源）。",
    support_network: "在补偿与距离之后计算，已可达且正在作业的远程岗位效率保底 60%；不绕过未开放、不可达或停工条件。",
    management_hunter: "招募中心 4h 自然换批额外追加 1 人（3→4，普通候选不减少）；猎头候选传奇基础率 2%。所有新生成候选共用保底：第 1～12 名按基础率，第 13 名起逐名提高，第 30 名必出。",
    management_staff: "免薪名额 3→5（名册前 5 名）；欠薪/预算/人物卡/安稳生活同步；不追溯免除旧欠款、不重置发薪日。"
  };

  function E() { return (root.NSK && root.NSK.Engine) || null; }
  function Mg() { var e = E(); return e && e.Mastery; }
  function S() { return ctx && ctx.getState ? ctx.getState() : null; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function fmt(n) { return ctx && ctx.fmt ? ctx.fmt(n) : String(Math.floor(Number(n) || 0)); }
  function toast(m) { if (ctx && ctx.toast) ctx.toast(m); }
  function save() {
    if (ctx && ctx.save) { try { return ctx.save(); } catch (e) { return false; } }
    return false;
  }
  function rerender() { if (ctx && ctx.renderView) ctx.renderView(); }

  function init(c) {
    ctx = c || {};
  }
  function setSub(v) { sub = (v === "mastery") ? "mastery" : "ach"; if (sub === "mastery") syncDraftIfClean(); }
  function active() { return sub === "mastery"; }
  function isSub() { return sub; }

  // ---------- 草稿辅助 ----------
  function confirmedMap(sum) {
    var map = {};
    (sum.paths || []).forEach(function (p) {
      (p.nodes || []).forEach(function (n) { if (n.level > 0) map[n.id] = n.level; });
    });
    return map;
  }
  function syncDraftIfClean(sum) {
    var s = S(); if (!s) return;
    if (!sum) sum = Mg().summary(s);
    if (!draft || !draftDirty) {
      draft = confirmedMap(sum);
      draftDirty = false;
    }
  }
  function cloneMap(m) { var o = {}; for (var k in m) if (m[k] > 0) o[k] = m[k]; return o; }
  function mapCost(map) {
    var I = Mg().index(), c = 0;
    for (var id in map) { var d = I.nodes[id]; if (d) c += (map[id] || 0) * d.cost; }
    return c;
  }
  function pathSpentDraft(map, pathId) {
    var I = Mg().index(), p = I.paths[pathId], s = 0;
    if (!p) return 0;
    p.nodes.forEach(function (d) { s += (map[d.id] || 0) * d.cost; });
    return s;
  }
  function ultCountIn(map, pathId) {
    var I = Mg().index(), p = I.paths[pathId], n = 0;
    if (!p) return 0;
    p.nodes.forEach(function (d) { if (d.ultimate && (map[d.id] || 0) > 0) n++; });
    return n;
  }
  // 可达顺序校验（同引擎口径），返回 {ok, err, spent}
  function checkReachable(map, pathId) {
    var I = Mg().index(), p = I.paths[pathId];
    var thr = I.ultimateThresholds || [15, 25];
    var rem = {}, left = 0, spent = 0;
    p.nodes.forEach(function (d) {
      var t = Math.max(0, Math.floor(Number(map[d.id]) || 0));
      rem[d.id] = t; left += t; spent += t * d.cost;
    });
    var allocated = 0, ult = 0, guard = 0;
    while (left > 0) {
      if (guard++ > 500) return { ok: false, err: "前置校验异常", spent: spent };
      var moved = false, blocked = null, needB = 0;
      for (var i = 0; i < p.nodes.length; i++) {
        var d = p.nodes[i];
        if (rem[d.id] <= 0) continue;
        var need = d.ultimate ? thr[Math.min(1, ult)] : d.requiresSpent;
        if (allocated >= need) { rem[d.id]--; allocated += d.cost; if (d.ultimate) ult++; left--; moved = true; break; }
        if (!blocked) { blocked = d; needB = need; }
      }
      if (!moved) {
        return { ok: false, err: "前置不足：「" + (blocked ? blocked.name : "节点") + "」需本路线已投入 " + needB + " 点（当前可计 " + allocated + " 点）", spent: spent };
      }
    }
    return { ok: true, spent: spent };
  }
  function confirmedLevelOf(id) {
    var I = Mg().index();
    return null;
  }

  // ---------- 动作 ----------
  function addNode(id) {
    var s = S(); if (!s) return;
    var sum = Mg().summary(s);
    if (!draft || !draftDirty) draft = confirmedMap(sum);
    var I = Mg().index(), def = I.nodes[id];
    if (!def) return;
    var cur = draft[id] || 0;
    if (cur >= def.maxRank) { toast("「" + def.name + "」已满级"); return; }
    var pathId = def.pathId;
    var allocated = pathSpentDraft(draft, pathId);
    var ultCount = ultCountIn(draft, pathId);
    var need = def.ultimate ? I.ultimateThresholds[Math.min(1, ultCount)] : def.requiresSpent;
    if (allocated < need) {
      toast("前置不足：「" + def.name + "」需本路线已投入 " + need + " 点（当前 " + allocated + " 点）");
      return;
    }
    var totalCost = mapCost(draft) + def.cost;
    if (totalCost > sum.spent + sum.available) {
      toast("精通点不足：「" + def.name + "」需 " + def.cost + " 点（可用 " + Math.max(0, sum.available - (mapCost(draft) - sum.spent)) + "）");
      return;
    }
    draft[id] = cur + 1;
    draftDirty = mapCost(draft) !== sum.spent;
    nodeSel = id;
    rerender();
  }
  function subNode(id) {
    var s = S(); if (!s) return;
    var sum = Mg().summary(s);
    if (!draft || !draftDirty) { toast("该等级已确认，只能通过重置降低"); return; }
    var base = confirmedMap(sum);
    var cur = draft[id] || 0;
    var curBase = base[id] || 0;
    if (cur <= curBase) { toast("已确认等级只能通过重置降低"); return; }
    var test = cloneMap(draft);
    if (cur - 1 <= 0) delete test[id]; else test[id] = cur - 1;
    var I = Mg().index(), def = I.nodes[id];
    var chk = checkReachable(test, def.pathId);
    if (!chk.ok) { toast("无法撤销「" + def.name + "」：" + chk.err); return; }
    draft = test;
    draftDirty = mapCost(draft) !== sum.spent;
    nodeSel = id;
    rerender();
  }
  function undoDraft() {
    var s = S(); if (!s) return;
    var sum = Mg().summary(s);
    draft = confirmedMap(sum);
    draftDirty = false;
    toast("已撤销未确认的草稿改动");
    rerender();
  }
  function openConfirm() {
    var s = S(); if (!s) return;
    var sum = Mg().summary(s);
    if (!draft || !draftDirty) { toast("没有未确认的改动"); return; }
    var chk = Mg().validatePlan(s, draft);
    if (!chk.ok) { toast(chk.err || "草稿不合法"); return; }
    var lines = [
      "消耗精通点：<b>" + chk.delta + "</b>（确认后可用 " + Math.max(0, sum.available - chk.delta) + "）",
      "确认前会先按当前配置结算到此刻；确认后新的加成只影响后续批次与收益",
      "未确认前不扣点、不发称号、不产生任何实际收益"
    ];
    if (chk.newTitles && chk.newTitles.length) lines.push("将解锁称号：" + esc(chk.newTitles.join("、")));
    ctx.confirmBox({
      kicker: "LEGION MASTERY / 确认加点",
      title: "确认应用这份精通配置？",
      okText: "确认加点",
      lines: lines,
      onOk: function () {
        var r = Mg().confirm(s, draft, { save: save });
        if (!r.ok) { toast(r.err || "确认失败"); rerender(); return; }
        draft = null; draftDirty = false;
        toast("已确认加点：消耗 " + r.delta + " 点" + (r.newTitles && r.newTitles.length ? "，解锁称号「" + r.newTitles.join("、") + "」" : ""));
        rerender();
      }
    });
  }
  function openReset() {
    var s = S(); if (!s) return;
    var q = Mg().resetQuote(s, Date.now());
    if (q.emptyTree) { toast("尚未投入任何精通点，无需重置"); return; }
    var sum = Mg().summary(s);
    var keyNodes = [];
    (sum.paths || []).forEach(function (p) {
      (p.nodes || []).forEach(function (n) {
        if (n.level > 0 && (n.ultimate || n.level * n.perLevel >= 6)) keyNodes.push(p.name + "·" + n.name + (n.ultimate ? "" : " Lv" + n.level));
      });
    });
    var costText = q.free ? "免费（" + (q.kind === "weekly" ? "本周免费" : q.kind === "first" ? "首次免费" : "旧档补偿免费") + "）" : "星币 " + fmt(q.cost);
    var nextText = q.next ? (q.next.free ? "下一次：免费（" + (q.next.kind === "weekly" ? "周免" : q.next.kind === "first" ? "首次" : "旧档") + "）" : "下一次：星币 " + fmt(q.next.cost)) : "";
    var lines = [
      "返还全部已投点数：<b>" + q.refund + "</b>",
      "本次花费：" + costText,
      nextText,
      "重置保留：称号、每日首单记录、材料余量与已确认的历史记录",
      "将失去的关键加成：" + (keyNodes.length ? esc(keyNodes.slice(0, 12).join("、")) + (keyNodes.length > 12 ? " 等" : "") : "（无）")
    ];
    ctx.confirmBox({
      kicker: "LEGION MASTERY / 重置整棵树",
      title: "确认重置全部军团精通？",
      danger: true,
      okText: q.free ? "确认免费重置" : "确认花费 " + fmt(q.cost) + " 重置",
      lines: lines,
      onOk: function () {
        var r = Mg().reset(s, { token: q.token, save: save });
        if (!r.ok) { toast(r.err || "重置失败"); rerender(); return; }
        draft = null; draftDirty = false;
        toast("已重置：返还 " + r.refund + " 点" + (r.free ? "（免费）" : "（花费 " + fmt(r.paid) + " 星币）"));
        rerender();
      }
    });
  }
  function setTitle(pathId) {
    var s = S(); if (!s) return;
    var r = Mg().setTitle(s, pathId || null, { save: save });
    if (!r.ok) { toast(r.err || "设置称号失败"); rerender(); return; }
    toast(r.title ? "已佩戴称号「" + r.title + "」" : "已隐藏称号");
    rerender();
  }

  function handleAction(act) {
    if (!act) return false;
    var parts = String(act).split(":");
    var cmd = parts[0], a = parts[1];
    if (cmd === "achTab") {
      var go = a === "mastery" ? "mastery" : "ach";
      if (sub === "mastery" && go === "ach" && draftDirty) {
        ctx.confirmBox({
          kicker: "军团精通",
          title: "放弃未确认的加点草稿？",
          okText: "放弃并离开",
          lines: ["未确认的草稿改动不会生效；已确认配置保持不变。"],
          onOk: function () { draft = null; draftDirty = false; sub = "ach"; rerender(); }
        });
        return true;
      }
      sub = go;
      if (sub === "mastery") syncDraftIfClean();
      rerender();
      return true;
    }
    if (cmd === "mvSources") { sourcesOpen = !sourcesOpen; rerender(); return true; }
    if (cmd === "mvPath") { pathSel = a || "mining"; nodeSel = null; rerender(); return true; }
    if (cmd === "mvNode") { nodeSel = a || null; rerender(); return true; }
    if (cmd === "mvAdd") { addNode(a); return true; }
    if (cmd === "mvSub") { subNode(a); return true; }
    if (cmd === "mvUndo") { undoDraft(); return true; }
    if (cmd === "mvConfirm") { openConfirm(); return true; }
    if (cmd === "mvReset") { openReset(); return true; }
    if (cmd === "mvTitle") { setTitle(a || ""); return true; }
    if (cmd === "mvNoticeSeen") {
      var s = S(); if (s) { Mg().markNoticeSeen(s, { save: save }); }
      rerender(); return true;
    }
    return false;
  }

  // ---------- 渲染 ----------
  function unitTxt(unit) { return unit === "%" ? "%" : (unit === "百分点" ? " pp" : (unit || "")); }
  function fmtNum(n) { var v = Math.round((Number(n) || 0) * 100) / 100; return String(v); }
  function nodeBenefit(n, lv) {
    if (!(lv > 0)) return "未生效";
    if (n.ultimate) return "已激活";
    return (n.perLevel * lv >= 0 ? "+" : "") + fmtNum(n.perLevel * lv) + unitTxt(n.unit);
  }
  function nodeNextBenefit(n, lv) {
    if (lv >= n.maxRank) return null;
    return (n.perLevel * (lv + 1) >= 0 ? "+" : "") + fmtNum(n.perLevel * (lv + 1)) + unitTxt(n.unit);
  }

  function activeSummaryHtml(sum, map) {
    var I = Mg().index();
    var parts = [];
    (I.pathList || []).forEach(function (p) {
      var active = [];
      p.nodes.forEach(function (d) {
        var lv = (map && map[d.id]) || 0;
        if (lv > 0) active.push(d.name + (d.ultimate ? "" : " Lv" + lv + "（" + nodeBenefit(d, lv) + "）"));
      });
      if (active.length) parts.push('<div class="mv-ov-row"><span class="mv-ov-path">' + esc(p.name) + '</span><span>' + esc(active.join(" · ")) + '</span></div>');
    });
    return parts.length ? parts.join("") : '<div class="dim">当前尚未投入任何精通点，未产生加成。</div>';
  }

  function sourcesHtml(sum, s) {
    if (!sourcesOpen) return "";
    var b = sum.breakdown || {};
    var rows = [];
    rows.push("成就：" + (b.achievements ? b.achievements.count : 0) + " 个已完成 → <b>" + (b.achievements ? b.achievements.points : 0) + "</b> 点（每 2 个成就 1 点）");
    rows.push("母舰核心 Lv." + ((b.core ? b.core.level : 0) + 1) + " → <b>" + (b.core ? b.core.points : 0) + "</b> 点（Lv2/3/4 累计 2/3/5，共 10）");
    rows.push("拓荒许可（低安）：" + (b.permitLow && b.permitLow.unlocked ? "已签发" : "未签发") + " → <b>" + (b.permitLow ? b.permitLow.points : 0) + "</b> 点");
    rows.push("0.0 深空许可：" + (b.permitZero && b.permitZero.unlocked ? "已签发" : "未签发") + " → <b>" + (b.permitZero ? b.permitZero.points : 0) + "</b> 点");
    rows.push("开放势力首次崇拜：" + (b.factions ? b.factions.count : 0) + " 家 → <b>" + (b.factions ? b.factions.points : 0) + "</b> 点（每家 1 点，静默集群不计）");
    rows.push("首名正式团员觉醒：" + (b.awakened && b.awakened.done ? "已达成" : "未达成") + " → <b>" + (b.awakened ? b.awakened.points : 0) + "</b> 点");
    var achPts = b.achievements ? b.achievements.points : 0;
    var doneAch = b.achievements ? b.achievements.count : 0;
    var nextAt = (achPts + 1) * 2;
    rows.push("下一个点数条件：再完成 <b>" + Math.max(0, nextAt - doneAch) + "</b> 个成就（每 2 个成就 1 点；后续扩充成就按目录计算）");
    if (sum.anomaly) rows.push('<span class="mv-warn">' + esc(sum.anomaly) + "</span>");
    return '<div class="mv-sources panel">' + rows.map(function (x) { return "<div>" + x + "</div>"; }).join("") + "</div>";
  }

  function legacyHtml(sum) {
    if (!sum.legacyMigrated || sum.noticeSeen) return "";
    var ls = sum.legacySummary || {};
    var oldNodes = ls.nodes && typeof ls.nodes === "object" ? Object.keys(ls.nodes).length : 0;
    return '<div class="mv-legacy panel">'
      + '<strong>旧版军团精通已替换</strong>'
      + '<div>旧余额 ' + fmt(ls.points || 0) + ' 点、旧节点 ' + oldNodes + ' 项不兑换为新点数（仅作迁移摘要保留）。当前点数已按成就/核心/许可/势力崇拜/觉醒重新核定，并额外发放 <b>1 张旧档免费重置权益</b>（仅一次）。</div>'
      + '<button class="sm" data-act="mvNoticeSeen">知道了</button></div>';
  }

  function titleSelectorHtml(sum) {
    var t = sum.titles || { unlocked: [] };
    var un = t.unlocked || [];
    if (!un.length) return '<div class="mv-title-row dim">称号：路线已确认投入达到 30 点可永久解锁（纯展示，重置保留）</div>';
    var btns = un.map(function (x) {
      return '<button class="sm' + (t.equipped === x.id ? " primary" : " ghost") + '" data-act="mvTitle:' + esc(x.id) + '" aria-pressed="' + (t.equipped === x.id) + '">' + esc(x.title) + "</button>";
    }).join("");
    btns += '<button class="sm' + (!t.equipped ? " primary" : " ghost") + '" data-act="mvTitle:" aria-pressed="' + (!t.equipped) + '">隐藏</button>';
    return '<div class="mv-title-row"><span>军团称号</span>' + btns + '<small class="dim">仅展示，不覆盖原成就进度；重置保留</small></div>';
  }

  function nodeStatus(sum, map, I, def, baseMap) {
    var cur = map[def.id] || 0;
    if (cur >= def.maxRank) return { key: "maxed", txt: "已满级" };
    var pathId = def.pathId;
    var allocated = pathSpentDraft(map, pathId);
    var ultCount = ultCountIn(map, pathId);
    var need = def.ultimate ? I.ultimateThresholds[Math.min(1, ultCount)] : def.requiresSpent;
    if (allocated < need) return { key: "locked", txt: "前置不足" };
    var deltaCost = mapCost(map) - sum.spent;
    if (deltaCost + def.cost > sum.available) return { key: "nopoints", txt: "点数不足" };
    return { key: "ready", txt: (cur > (baseMap[def.id] || 0)) ? "草稿待确认" : "可升级" };
  }

  function detailHtml(sum, I, map, s) {
    var id = nodeSel || (I.paths[pathSel] && I.paths[pathSel].nodes[0] && I.paths[pathSel].nodes[0].id);
    var def = id && I.nodes[id];
    if (!def) return "";
    var p = I.paths[def.pathId];
    var baseMap = confirmedMap(sum);
    var curConf = baseMap[def.id] || 0;
    var curDraft = map[def.id] || 0;
    var need = def.ultimate ? I.ultimateThresholds[Math.min(1, ultCountIn(map, def.pathId))] : def.requiresSpent;
    var th = I.ultimateThresholds || [15, 25];
    var h = '<div class="mv-detail panel" id="mv-detail">';
    h += '<header><span class="mv-detail-path">' + esc(p.name) + (p.title ? " · " + esc(p.title) : "") + '</span><h3>' + esc(def.name) + '</h3></header>';
    h += '<div class="mv-detail-eff">作用对象：' + esc(def.effect) + '</div>';
    h += '<dl>';
    h += '<dt>当前等级</dt><dd>Lv.' + curDraft + ' / ' + def.maxRank + (curDraft !== curConf ? "（已确认 Lv." + curConf + " · 草稿）" : "（已确认）") + '</dd>';
    h += '<dt>当前收益</dt><dd>' + esc(nodeBenefit(def, curConf)) + (curDraft !== curConf ? " → 草稿 Lv." + curDraft + "：" + esc(nodeBenefit(def, curDraft)) : "") + '</dd>';
    var nb = nodeNextBenefit(def, curDraft);
    h += '<dt>下一级收益</dt><dd>' + (nb ? esc(nb) : "已满级") + '</dd>';
    h += '<dt>等级上限</dt><dd>' + def.maxRank + ' 级</dd>';
    h += '<dt>下一等级消耗</dt><dd>' + (curDraft >= def.maxRank ? "—" : (def.cost + " 精通点")) + '</dd>';
    if (def.ultimate) {
      h += '<dt>触发条件</dt><dd>首枚终极：本路线已确认投入 ≥ ' + th[0] + ' 点可任选；另一枚：≥ ' + th[1] + ' 点（前一枚终极 5 点计入）。待买项自身费用不计入前置。</dd>';
    } else {
      h += '<dt>前置条件</dt><dd>本路线已确认投入 ≥ ' + def.requiresSpent + ' 点（当前 ' + pathSpentDraft(map, def.pathId) + ' 点）</dd>';
    }
    if (EXCEPTIONS[def.id]) h += '<dt>例外与范围</dt><dd>' + esc(EXCEPTIONS[def.id]) + '</dd>';
    h += '</dl></div>';
    return h;
  }

  function nodeCardHtml(sum, map, I, def, baseMap, selected) {
    var cur = map[def.id] || 0;
    var conf = baseMap[def.id] || 0;
    var st = nodeStatus(sum, map, I, def, baseMap);
    var added = cur > conf;
    var canSub = added;
    var detailId = def.id;
    var html = '<div class="mv-node mv-st-' + st.key + (selected ? " on" : "") + (def.ultimate ? " ult" : "") + (cur > 0 ? " has" : "") + '" data-act="mvNode:' + detailId + '" role="button" tabindex="0">';
    html += '<div class="mv-node-top"><b>' + esc(def.name) + '</b><span class="mv-lv">Lv.' + cur + '/' + def.maxRank + '</span></div>';
    html += '<div class="mv-node-eff">' + esc(def.effect) + '</div>';
    html += '<div class="mv-node-val">' + esc(nodeBenefit(def, cur)) + '</div>';
    html += '<div class="mv-node-foot"><span class="mv-status mv-s-' + st.key + '">' + esc(st.txt) + '</span><span class="mv-cost">' + (cur >= def.maxRank ? "" : def.cost + " 点") + '</span></div>';
    html += '<div class="mv-node-btns">';
    html += '<button type="button" class="sm mv-btn-sub" data-act="mvSub:' + def.id + '"' + (canSub ? "" : " disabled") + ' title="' + (canSub ? "撤销 1 级草稿" : (conf > 0 ? "已确认等级只能通过重置降低" : "无草稿可撤销")) + '">−</button>';
    html += '<button type="button" class="sm mv-btn-add" data-act="mvAdd:' + def.id + '"' + (cur >= def.maxRank ? " disabled" : "") + ' title="草稿 +1 级">+</button>';
    html += '</div></div>';
    return html;
  }

  function treeHtml(sum, I, map, baseMap, pathId) {
    var p = I.paths[pathId];
    if (!p) return "";
    var normals = p.nodes.filter(function (d) { return !d.ultimate; });
    var ults = p.nodes.filter(function (d) { return d.ultimate; });
    var h = '<div class="mv-tree">';
    h += '<div class="mv-tree-row mv-row-norm">';
    normals.forEach(function (d, i) {
      if (i > 0) h += '<div class="mv-link" aria-hidden="true">›</div>';
      h += nodeCardHtml(sum, map, I, d, baseMap, nodeSel === d.id);
    });
    h += '</div>';
    h += '<div class="mv-tree-row mv-row-ult"><div class="mv-branch-tag">终极节点（各 5 点 / 1 级）</div>';
    ults.forEach(function (d) {
      h += nodeCardHtml(sum, map, I, d, baseMap, nodeSel === d.id);
    });
    h += '</div></div>';
    return h;
  }

  function html(s) {
    var M = Mg();
    if (!s || !M) return '<div class="panel dim">军团精通引擎未加载。</div>';
    var sum = M.summary(s);
    if (!pathSel || !M.index().paths[pathSel]) pathSel = M.index().pathList[0] ? M.index().pathList[0].id : "mining";
    syncDraftIfClean(sum);
    var map = draft || {};
    var baseMap = confirmedMap(sum);
    var I = M.index();
    var draftDelta = mapCost(map) - sum.spent;
    var availNow = Math.max(0, sum.available - draftDelta);
    var $ = "";
    $ += '<div class="mv-wrap">';
    $ += '<section class="mv-head panel">';
    $ += '<div class="mv-head-main"><h2>军团精通</h2><span class="dim">全军团共享 · 7 条路线 · 49 个节点</span></div>';
    $ += '<div class="mv-stats">'
      + '<div class="mv-stat"><small>可用</small><b>' + availNow + '</b>' + (draftDelta ? '<em>已确认可用 ' + sum.available + ' · 草稿 -' + draftDelta + '</em>' : '') + '</div>'
      + '<div class="mv-stat"><small>已投</small><b>' + (sum.spent + draftDelta) + '</b>' + (draftDelta ? '<em>已确认 ' + sum.spent + '</em>' : '') + '</div>'
      + '<div class="mv-stat"><small>累计</small><b>' + sum.earned + '</b></div>'
      + '<button class="sm" data-act="mvSources" aria-expanded="' + (sourcesOpen ? "true" : "false") + '">' + (sourcesOpen ? "收起来源" : "点数来源") + ' ›</button>'
      + '</div></section>';
    $ += sourcesHtml(sum, s);
    $ += legacyHtml(sum);
    $ += titleSelectorHtml(sum);
    $ += '<div class="mv-body">';
    $ += '<aside class="mv-paths" aria-label="路线选择">';
    (I.pathList || []).forEach(function (p) {
      var spent = pathSpentDraft(map, p.id);
      var confSpent = sum.paths.find(function (x) { return x.id === p.id; });
      var max = confSpent ? confSpent.max : 35;
      var on = p.id === pathSel;
      var hasTitle = !!(sum.titles && (sum.titles.unlocked || []).some(function (x) { return x.id === p.id; }));
      $ += '<button type="button" class="mv-path' + (on ? " on" : "") + '" data-act="mvPath:' + p.id + '" aria-pressed="' + on + '">'
        + '<span class="mv-path-name">' + esc(p.name) + (hasTitle ? ' <i class="mv-title-dot" title="称号已解锁">称号</i>' : '') + '</span>'
        + '<span class="mv-path-spent">' + spent + ' / ' + max + '</span>'
        + '<span class="mv-path-title">' + esc(p.title || "") + '</span></button>';
    });
    $ += '</aside>';
    $ += '<main class="mv-main">';
    $ += '<div class="mv-main-head"><b>' + esc(I.paths[pathSel].name) + '</b><span class="dim">首枚终极需本路线 15 点；另一枚需 25 点（前一枚 5 点计入）· 单线 35 点</span></div>';
    $ += '<div class="mv-content"><div class="mv-tree-wrap">' + treeHtml(sum, I, map, baseMap, pathSel) + '</div>';
    $ += detailHtml(sum, I, map, s) + '</div>';
    $ += '<div class="mv-overview panel"><h4>已生效加成总览（已确认）</h4>' + activeSummaryHtml(sum, baseMap) + '<div class="dim" style="margin-top:6px">草稿未确认前不产生任何实际收益；点数不足/前置不足/已满/可升级节点状态见卡片文字。</div></div>';
    $ += '</main></div>';
    $ += '<div class="mv-bar">';
    $ += '<div class="mv-bar-info"><span>可用 <b>' + availNow + '</b></span><span>草稿消耗 <b>' + Math.max(0, draftDelta) + '</b></span>' + (draftDirty ? '<em class="mv-dirty">有未确认改动</em>' : '<em class="dim">无草稿改动</em>') + '</div>';
    $ += '<div class="mv-bar-acts">'
      + '<button class="sm" data-act="mvUndo"' + (draftDirty ? "" : " disabled") + '>撤销草稿</button>'
      + '<button class="sm primary" data-act="mvConfirm"' + (draftDirty ? "" : " disabled") + '>确认加点</button>'
      + '<button class="sm danger" data-act="mvReset"' + (sum.spent <= 0 ? " disabled" : "") + '>重置整棵树</button>'
      + '</div></div>';
    $ += '</div>';
    return $;
  }

  MV.init = init;
  MV.setSub = setSub;
  MV.active = active;
  MV.isSub = isSub;
  MV.handleAction = handleAction;
  MV.html = html;
})(typeof window !== "undefined" ? window : this);
