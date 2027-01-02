// ================================================================
// 深空星疆 —— UI.FactionShopView：势力商店重做界面（2026-12-16）
//   设计正本：DS-势力商店重做/00-实装说明.md、03-逐店货架.md、04-验收.md
//   引擎唯一入口 Engine.FactionShop（目录/报价/校验/扣款/落档），本层只负责渲染与交互：
//     · 桌面：左侧势力列表（名称+声望档）+ 右侧顶部联系人/声望进度/星币/功勋/下一档解锁数
//     · 手机：势力选择器 + 可横滑分类，商品单列
//     · 固定分类顺序：每日补给 → 装备蓝图 → 舰船蓝图 → 舱段蓝图 → 母舰（隐藏空类）
//     · 每日补给默认分组：未锁可购 / 缺钱 / 锁定 / 售罄（组内按声望与清单顺序）
//     · 「仅看已解锁」+ 跨势力按名称查找（同物资合并，列明各供货店/门槛/当前实价）
//     · 首份直接点选支付；第二份起或单笔 ≥50,000 星币 / ≥50 功勋弹确认
//     · 操作后保持滚动锚点（卡片留在原视口位置，避免移动导致误购）
// ================================================================
(function (root) {
  "use strict";
  var NSK = root.NSK = root.NSK || {};
  NSK.UI = NSK.UI || {};
  var VIEW = {};
  NSK.UI.FactionShopView = VIEW;

  var ctx = null;
  var curStore = "federation";
  var curCat = "supply";
  var query = "";
  var onlyUnlocked = false;
  var focusKey = null;
  var refocusSearch = false;
  var savedScrollY = null;
  var lastDay = null;
  var CAT_ORDER = ["supply", "equip", "ship", "modulebp", "hull"];
  var CAT_LABEL = { paint: "专属涂装", supply: "每日补给", equip: "装备蓝图", ship: "舰船蓝图", modulebp: "舱段蓝图", hull: "母舰" };
  var GROUP_ORDER = ["buyable", "poor", "locked", "soldout"];
  var GROUP_LABEL = { buyable: "未锁可购", poor: "缺钱", locked: "锁定", soldout: "售罄" };
  var KIND_LABEL = { res: "原料", fuel: "燃料", ammo: "弹药", probe: "探针", booster: "增强剂" };

  function E() { return (root.NSK && root.NSK.Engine) || null; }
  function D() { return (root.NSK && root.NSK.Data) || null; }
  function FS() { var e = E(); return e && e.FactionShop; }
  function S() { return ctx && ctx.getState ? ctx.getState() : null; }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function fmt(n) {
    if (ctx && ctx.fmt) return ctx.fmt(n);
    var v = Math.floor((Number(n) || 0) * 100) / 100;
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function fmtCd(ms) {
    var s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    function p2(x) { return (x < 10 ? "0" : "") + x; }
    return p2(h) + ":" + p2(m) + ":" + p2(sec);
  }
  function toast(msg) { if (ctx && ctx.toast) ctx.toast(msg); }
  function facColor(hex) { return /^#[0-9a-fA-F]{3,8}$/.test(hex || "") ? hex : "#4fc4d3"; }

  // ---------- 初始化 / 外部入口 ----------
  function init(c) {
    ctx = c || {};
    if (!ctx.fmt) ctx.fmt = function (n) { return String(Math.floor((Number(n) || 0) * 100) / 100); };
  }
  function openFaction(fid, cat) {
    if (fid) curStore = fid;
    if (cat) curCat = cat;
    query = ""; focusKey = null;
    syncStoreCat();
  }
  function selectStore(fid) { if (fid) curStore = fid; syncStoreCat(); }
  function setQuery(v) {
    query = String(v == null ? "" : v);
    refocusSearch = true;
    savedScrollY = (typeof window !== "undefined" && window.scrollY) || 0;
  }
  function getState() { return { curStore: curStore, curCat: curCat, query: query, onlyUnlocked: onlyUnlocked }; }

  function stores() { var F = FS(); return (F && F.supplyStores) ? F.supplyStores() : []; }
  function storeMetaOf(fid) {
    var list = stores();
    for (var i = 0; i < list.length; i++) if (list[i].id === fid) return list[i];
    return null;
  }
  function catalogRow() {
    var F = FS();
    if (!F || !F.catalog) return null;
    var cat = F.catalog();
    return cat.byId[curStore] || null;
  }
  function availCats() {
    var row = catalogRow();
    if (!row) return ["supply"];
    var out = ["supply"];
    if(FS().liveries?.some(x=>x.store===curStore))out.push("paint");
    if (row.equip && row.equip.length) out.push("equip");
    if (row.ship && row.ship.length) out.push("ship");
    if (row.modulebp && row.modulebp.length) out.push("modulebp");
    if (row.hull && row.hull.length) out.push("hull");
    return out;
  }
  function syncStoreCat() {
    var list = stores();
    var ok = false;
    for (var i = 0; i < list.length; i++) if (list[i].id === curStore) ok = true;
    if (!ok && list.length) curStore = list[0].id;
    var av = availCats();
    if (av.indexOf(curCat) < 0) curCat = av[0] || "supply";
  }

  // 势力声望 / 进度
  function repInfo(state, fid) {
    var Ent = (state.factions || []).find(function (x) { return x && x.id === fid; }) || null;
    var rep = Ent ? (Number(Ent.rep) || 0) : 0;
    var Rep = D().Reputation;
    var tier = Rep && Rep.tierOf ? Rep.tierOf(rep) : { name: "中立", color: "#8894a6" };
    var prog = Rep && Rep.progressOf ? Rep.progressOf(rep) : null;
    return { rep: rep, tier: tier, prog: prog, hasAccount: !!Ent };
  }

  // ---------- 顶层概览 ----------
  function topBar(state) {
    var meta = storeMetaOf(curStore) || { id: curStore, name: curStore, color: "#4fc4d3", theme: "" };
    var Fac = D().Factions;
    var fm = (Fac && Fac.factionById) ? Fac.factionById(curStore) : null;
    var contact = (meta && meta.contact) || (fm && fm.contact) || null;
    var ri = repInfo(state, curStore);
    var Rep = D().Reputation;
    var prog = ri.prog;
    var tierName = ri.tier ? ri.tier.name : "中立";
    var tierColor = facColor(ri.tier && ri.tier.color);
    var nextTxt = "";
    if (prog) {
      nextTxt = "距「" + Rep.tierName(prog.next) + "」还差 " + fmt(prog.remain);
    } else nextTxt = "已达最高档「崇拜」";
    var ratio = prog ? Math.round(Math.max(0, Math.min(1, prog.ratio)) * 100) : 100;
    var nextUnlock = (FS() && FS().supplyNextTier) ? FS().supplyNextTier(state, curStore) : { full: true, count: 0 };
    var unlockTxt = nextUnlock.full
      ? "已达最高声望档，补给全部解锁"
      : ("下一档「" + nextUnlock.tier + "」解锁 " + nextUnlock.count + " 件补给");
    var curC = (E() && E().FactionShop) ? E().FactionShop.curMeta("credits") : { name: "星币", icon: "" };
    var curL = (E() && E().FactionShop) ? E().FactionShop.curMeta("lp") : { name: "功勋", icon: "" };
    var avatar = contact && contact.img
      ? '<img class="sr-avatar" src="' + esc(contact.img) + '" alt="">'
      : '<span class="sr-avatar sr-avatar-ph">' + esc((contact && contact.name || "?").slice(0, 1)) + '</span>';
    return '<div class="sr-top" style="--fac-color:' + facColor(meta.color) + '">'
      + '<div class="sr-contact">' + avatar
      + '<div class="sr-contact-txt"><small>CONTACT / 联系人</small><b>' + esc(contact && contact.name || "—") + '</b>'
      + '<span>' + esc(contact && contact.title || meta.theme || "势力联络人") + '</span></div></div>'
      + '<div class="sr-rep">'
      + '<div class="sr-rep-line"><b class="sr-tier" style="color:' + tierColor + '">' + esc(tierName) + '</b>'
      + '<span class="sr-rep-num">' + (ri.hasAccount ? fmt(ri.rep) : "缺失") + '</span>'
      + '<em>' + esc(nextTxt) + '</em></div>'
      + '<div class="sr-rep-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + ratio + '"><i style="width:' + ratio + '%"></i></div>'
      + '<small class="sr-unlock-note">' + esc(unlockTxt) + '</small></div>'
      + '<div class="sr-bals">'
      + '<div class="sr-bal"><small>' + esc(curC.name) + '</small><b>' + esc(curC.icon || "") + " " + fmt(Math.floor(Number(state.res && state.res.credits) || 0)) + '</b></div>'
      + '<div class="sr-bal"><small>' + esc(curL.name) + '</small><b>' + esc(curL.icon || "") + " " + fmt(Math.floor(Number(state.res && state.res.lp) || 0)) + '</b></div>'
      + '</div></div>';
  }

  function storeList(state) {
    var list = stores();
    var html = '<aside class="sr-stores" role="listbox" aria-label="可交易势力">';
    list.forEach(function (s) {
      var ri = repInfo(state, s.id);
      var on = s.id === curStore;
      html += '<button type="button" role="option" aria-selected="' + on + '" class="sr-store' + (on ? " on" : "") + '"'
        + ' style="--fac-color:' + facColor(s.color) + '" data-act="shopRwStore:' + esc(s.id) + '">'
        + '<i class="sr-store-dot"></i><span class="sr-store-name">' + esc(s.name) + '</span>'
        + '<em class="sr-store-tier" style="color:' + facColor(ri.tier && ri.tier.color) + '">' + esc(ri.tier ? ri.tier.name : "") + '</em></button>';
    });
    html += '</aside>';
    return html;
  }

  function catTabs(state) {
    var row = catalogRow();
    var av = availCats();
    var html = '<div class="sr-cats" role="tablist" aria-label="商店分类">';
    av.forEach(function (k) {
      var n = 0;
      if (k === "supply") {
        var prods = (FS() && FS().supplyProducts) ? FS().supplyProducts().filter(function (p) { return p.factionIds.indexOf(curStore) >= 0; }) : [];
        n = prods.length;
      } else if (row) {
        n = k==="paint"?1:(row[k] || []).length;
      }
      html += '<button type="button" role="tab" aria-selected="' + (curCat === k) + '" class="sr-cat' + (curCat === k ? " on" : "")
        + '" data-act="shopRwCat:' + k + '">' + esc(CAT_LABEL[k] || k) + '<b>' + n + '</b></button>';
    });
    html += '</div>';
    return html;
  }

  // ---------- 每日补给卡片 ----------
  function priceButton(q, cur, state) {
    var F = FS();
    var meta = F.curMeta(cur);
    var pw = q[cur];
    var can = pw.can;
    var reason = "";
    if (q.locked) reason = q.missing.map(function (m) { return m.text; }).join("；") || q.why;
    else if (q.soldOut) reason = "今日已售罄";
    else if (!pw.enough) reason = meta.name + "不足（还差 " + fmt(Math.ceil(pw.shortfall)) + "）";
    else reason = "支付 " + pw.now + " " + meta.name + "（第 " + (q.bought + 1) + " 份）";
    var label = '<i>' + esc(meta.icon || "") + '</i><b>' + fmt(pw.now) + '</b><span>' + esc(meta.name) + '</span>';
    if (!can) return '<button type="button" class="sr-pay" disabled title="' + esc(reason) + '">' + label + '</button>';
    return '<button type="button" class="sr-pay" title="' + esc(reason) + '" data-act="shopRwBuy:' + esc(q.storeId + "|" + q.product.key + "|" + cur) + '">' + label + '</button>';
  }

  function lockList(q) {
    if (!q.locked) return "";
    var html = '<div class="sr-lock-list">';
    q.missing.forEach(function (m) {
      html += '<div class="sr-lock-row"><span>⚠ ' + esc(m.text) + '</span>';
      if (m.code === "rep") html += '<button type="button" class="sr-mini" data-act="shopRwGoQuest:' + esc(q.storeId) + '">前往委托</button>';
      else if (m.code === "permit_low") html += '<button type="button" class="sr-mini" data-act="shopRwGoPermit:frontier">前往许可</button>';
      else if (m.code === "permit_zero") html += '<button type="button" class="sr-mini" data-act="shopRwGoPermit:deep">前往许可</button>';
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  function supplyCard(q, state) {
    var p = q.product;
    var mult = (q.mult != null) ? q.mult : Math.pow(2, q.bought);
    var names = (q.stores || []).map(function (id) { var m = storeMetaOf(id); return m ? m.name : "其他商店"; });
    var tierBadge = '<span class="sr-tier-badge">' + esc(q.rep.requiredTier || "中立") + '</span>';
    var permitBadge = q.permit.type === "zero" ? '<span class="sr-permit-badge">0.0 许可</span>'
      : q.permit.type === "low" ? '<span class="sr-permit-badge">低安许可</span>' : "";
    var shared = q.shared ? '<span class="sr-shared">多店共享今日次数</span>' : "";
    var foot = "";
    if (q.soldOut) {
      foot = '<div class="sr-next sr-soldout">库存 ' + fmt(Math.floor(q.stock)) + ' · 北京时间 00:00 刷新（剩 <span data-shop-cd>' + fmtCd(q.resetInMs) + '</span>）' + shared + '</div>';
    } else {
      var nextTxt = "";
      if (q.credits.next != null) {
        nextTxt = '<span class="sr-next">下次 ' + fmt(q.credits.next) + ' ' + esc(FS().curMeta("credits").name) + ' / ' + fmt(q.lp.next) + ' ' + esc(FS().curMeta("lp").name) + '</span>';
      } else {
        nextTxt = '<span class="sr-next">今日最后一份</span>';
      }
      foot = '<div class="sr-next-line">' + nextTxt + shared + '</div>';
      if (q.group === "poor") {
        foot += '<div class="sr-poor-hint">还差 ' + fmt(Math.ceil(q.credits.shortfall)) + ' 星币 / ' + fmt(Math.ceil(q.lp.shortfall)) + ' 功勋</div>';
      }
    }
    var tipName = p.name + "（" + names.join(" / ") + "）";
    return '<article class="sr-card sr-g-' + q.group + (focusKey === p.key ? " sr-focus" : "") + '" data-shop-card="' + esc(p.key) + '" data-shop-key="' + esc(p.key) + '">'
      + '<div class="sr-card-head"><div class="sr-card-title"><b>' + esc(p.name) + '</b><span class="sr-qty">×' + fmt(q.qty) + '</span>'
      + '<span class="sr-kind">' + esc(KIND_LABEL[p.kind] || p.kind) + '</span></div>'
      + '<div class="sr-badges">' + tierBadge + permitBadge + '</div></div>'
      + '<div class="sr-card-meta"><span>库存 ' + fmt(Math.floor(q.stock)) + '</span>'
      + '<span>今日已购 ' + q.bought + '/' + q.limit + ' · 本次 ×' + mult + '</span></div>'
      + lockList(q)
      + '<div class="sr-pay-row">' + priceButton(q, "credits", state) + priceButton(q, "lp", state) + '</div>'
      + foot
      + '<span class="sr-sr-only" title="' + esc(tipName) + '"></span>'
      + '</article>';
  }

  function renderDaily(state) {
    var F = FS();
    if (!F) return '<div class="shop-note">势力商店引擎未加载。</div>';
    if (query.trim()) return renderSearch(state, query);
    var prods = F.supplyProducts().filter(function (p) { return p.factionIds.indexOf(curStore) >= 0; });
    var quotes = [];
    prods.forEach(function (p) {
      var q = F.quoteSupply(state, curStore, p.key);
      if (q && q.ok) quotes.push(q);
    });
    if (onlyUnlocked) quotes = quotes.filter(function (q) { return q.allowed; });
    if (!quotes.length) return '<div class="shop-note">' + (onlyUnlocked ? "本店暂无已解锁的每日补给。" : "本店暂无每日补给。") + '</div>';
    var buckets = { buyable: [], poor: [], locked: [], soldout: [] };
    quotes.forEach(function (q) { (buckets[q.group] || buckets.locked).push(q); });
    var html = "";
    GROUP_ORDER.forEach(function (g) {
      var list = buckets[g];
      if (!list || !list.length) return;
      list.sort(function (x, y) {
        var d = (Number(x.rep.required) || 0) - (Number(y.rep.required) || 0);
        if (d) return d;
        return (x.product.index || 0) - (y.product.index || 0);
      });
      html += '<div class="sr-group-head sr-gh-' + g + '"><b>' + GROUP_LABEL[g] + '</b><span>' + list.length + ' 件</span></div>'
        + '<div class="sr-grid">' + list.map(function (q) { return supplyCard(q, state); }).join("") + '</div>';
    });
    return html;
  }

  // 跨势力搜索：同一物资合并为一条，列明各供货店、门槛及当前实价
  function renderSearch(state, qstr) {
    var F = FS();
    var ql = qstr.trim().toLowerCase();
    if (!ql) return "";
    var prods = F.supplyProducts().filter(function (p) {
      return p.name.toLowerCase().indexOf(ql) >= 0 || p.key.toLowerCase().indexOf(ql) >= 0;
    });
    if (!prods.length) return '<div class="shop-note">未找到名称匹配「' + esc(qstr.trim()) + '」的每日补给。</div>';
    var c1 = F.curMeta("credits"), c2 = F.curMeta("lp");
    var html = "", matches = 0;
    prods.forEach(function (p) {
      var rows = "";
      p.factionIds.forEach(function (fid) {
        var q = F.quoteSupply(state, fid, p.key);
        if (!q || !q.ok || (onlyUnlocked && !q.allowed)) return;
        var sm = storeMetaOf(fid);
        var reqTxt = q.rep.requiredTier + (q.permit.type === "zero" ? " + 0.0 许可" : q.permit.type === "low" ? " + 低安许可" : "");
        var stateTxt = q.locked ? '<em class="sr-ss-lock">未解锁</em>' : q.soldOut ? '<em class="sr-ss-lock">已售罄</em>' : "";
        rows += '<div class="sr-ss-row">'
          + '<span class="sr-ss-name" style="color:' + facColor(sm && sm.color) + '">' + esc(sm ? sm.name : fid) + '</span>'
          + '<span class="sr-ss-req">' + esc(reqTxt) + '</span>'
          + '<span class="sr-ss-price">' + esc(c1.icon || "") + ' ' + fmt(q.credits.now) + ' / ' + esc(c2.icon || "") + ' ' + fmt(q.lp.now) + ' ' + stateTxt + '</span>'
          + '<button type="button" class="sr-mini" data-act="shopRwJump:' + esc(fid + "|" + p.key) + '">前往该店</button>'
          + '</div>';
      });
      if (!rows) return;
      matches++;
      html += '<article class="sr-search-card"' + (focusKey === p.key ? ' data-shop-focus="1"' : '') + '>'
        + '<div class="sr-card-head"><div class="sr-card-title"><b>' + esc(p.name) + '</b><span class="sr-qty">×' + fmt(p.qty) + '</span>'
        + '<span class="sr-kind">' + esc(KIND_LABEL[p.kind] || p.kind) + '</span></div>'
        + (p.factionIds.length > 1 ? '<span class="sr-shared">多店共享今日次数</span>' : '')
        + '</div>' + rows + '</article>';
    });
    if (!matches) return '<div class="shop-note">没有符合筛选条件的补给，取消“仅看已解锁”可查看全部供货店。</div>';
    return '<div class="sr-search-head">跨势力搜索 · 命中 ' + matches + ' 种物资（同一物资合并显示各供货店）</div>' + html;
  }

  function renderSupplyToolbar() {
    var html = '<div class="sr-tools">'
      + '<label class="sr-search"><span>查找</span><input type="search" id="sr-search-input" placeholder="按名称跨势力查找每日补给…" value="' + esc(query) + '" autocomplete="off" spellcheck="false"></label>';
    if (query) html += '<button type="button" class="sr-filter" data-act="shopRwClear">清除搜索</button>';
    html += '<button type="button" class="sr-filter' + (onlyUnlocked ? " on" : "") + '" aria-pressed="' + onlyUnlocked + '" data-act="shopRwOnly">仅看已解锁</button>';
    html += '</div>';
    return html;
  }

  // ---------- 永久品（装备 / 舰船 / 舱段蓝图 / 母舰） ----------
  // 2026-12-17 排版：名字独占标题行右侧只留短类别标签；效果单独一块、说明完整不截断；
  //   价格行只放价格与附加材料（千分位走 fmt），门槛/状态/按钮放最下方一行。
  function permCard(it, state) {
    var F = FS();
    var r = F.check(state, it);
    var owned = r.tone === "owned";
    var cur = F.curMeta(it.currency);
    var paid = F.priceOf ? F.priceOf(state, it) : it.price;
    var cut = paid < it.price;
    var matName = it.reqMat ? (F.matNameOf ? F.matNameOf(it.reqMat.key) : it.reqMat.key) : "";
    var tip = it.name + "\n" + it.tag + "\n" + (it.effect ? it.effect + "\n" : "") + it.desc + "\n价格：" + paid + " " + cur.name
      + (cut ? "（原价 " + it.price + "，外交折扣 " + Math.round((1 - paid / it.price) * 100) + "%）" : "")
      + (it.relMin ? "\n声望门槛：" + (F.relText ? F.relText(it.relMin) : it.relMin) : "")
      + (it.reqMat ? "\n另付：" + matName + " ×" + it.reqMat.qty : "");
    return '<article class="shop-card sr-perm-card' + (owned ? " owned" : "") + (r.tone === "lock" ? " locked" : "") + '" data-perm-key="' + esc(it.key || it.id) + '">'
      + '<div class="shop-card-head">' + (it.img ? '<img width="36" height="36" alt="" src="' + esc(it.img) + '">' : '') + '<b>' + esc(it.name) + '</b><span class="shop-tag">' + esc(it.tag) + '</span></div>'
      + (it.effect ? '<div class="shop-card-effect">' + esc(it.effect) + '</div>' : '')
      + '<p class="shop-card-desc" title="' + esc(tip) + '">' + esc(it.desc) + '</p>'
      + '<div class="shop-card-foot"><span class="shop-price">' + esc(cur.icon || "") + " " + fmt(paid)
      + (cut ? ' <s class="shop-price-old">' + fmt(it.price) + "</s>" : "")
      + ' <small>' + esc(cur.name) + '</small></span>'
      + (it.reqMat ? '<span class="shop-reqmat">+ ' + esc(matName) + ' ×' + fmt(it.reqMat.qty) + '</span>' : '')
      + '</div>'
      + '<div class="shop-card-bar">'
      + (owned
        ? '<span class="shop-state ok">已拥有</span>'
        : (r.ok
          ? '<button class="sm primary" data-act="shopRwBuyBp:' + esc(it.kind + "|" + it.id) + '">购买</button>'
          : '<span class="shop-state lock" title="' + esc(r.why) + '">' + esc(r.why) + '</span>'))
      + '</div></article>';
  }

  function renderPerm(state, cat) {
    var row = catalogRow();
    var list = row ? (row[cat] || []) : [];
    if (!list.length) return '<div class="shop-note dim">本势力无此类蓝图。</div>';
    return '<div class="sr-group-head"><b>' + esc(CAT_LABEL[cat] || cat) + '</b><span>' + list.length + ' 件</span></div>'
      + '<div class="sr-grid sr-perm-grid">' + list.map(function (it) { return permCard(it, state); }).join("") + '</div>';
  }

  function renderHull(state) {
    var row = catalogRow();
    var list = row ? (row.hull || []) : [];
    if (!list.length) return '<div class="shop-note dim">本势力无势力母舰。</div>';
    var Base = E() && E().Base;
    var Ship = D() && D().Ships;
    var html = '<div class="sr-group-head"><b>势力母舰</b><span>' + list.length + ' 艘</span></div><div class="sr-grid sr-hull-grid">';
    list.forEach(function (h) {
      var status = Base.hullStatus(state, h);
      var price = Base.hullPrice(state, h);
      var cells = Ship && Ship.hullCells ? Ship.hullCells(h) : [];
      var specials = cells.filter(function (c) { return c && c.special; }).length;
      var relName = (D().Reputation && D().Reputation.tierName) ? D().Reputation.tierName(h.relationReq) : String(h.relationReq);
      var c1 = FS().curMeta("credits"), c2 = FS().curMeta("lp");
      html += '<article class="panel hull-offer sr-hull-card" data-hull-id="' + esc(h.id) + '">'
        + '<div class="sr-card-head"><div class="sr-card-title"><b>' + esc(h.name) + '</b></div>'
        + '<span class="sr-tier-badge">' + esc(relName) + '</span></div>'
        + '<p class="sr-hull-desc">' + esc(h.tagline || h.desc || "") + '</p>'
        + '<div class="sr-card-meta"><span>核心 Lv.' + ((h.bodyLevelReq || 0) + 1) + '</span>'
        + '<span>' + Math.max(0, cells.length - 1) + ' 格 · 含 ' + specials + ' 特殊格</span></div>'
        + '<div class="sr-hull-cost">' + esc(c1.icon || "") + ' ' + fmt(price.credits) + ' ' + esc(c1.name)
        + ' + ' + esc(c2.icon || "") + ' ' + fmt(price.lp) + ' ' + esc(c2.name) + '</div>'
        + '<div class="sr-pay-row">'
        + '<button type="button" class="sr-btn" data-act="hullPreview:' + esc(h.id) + '">查看布局</button>'
        + (status.owned
          ? '<span class="shop-state ok">已拥有</span>'
          : '<button type="button" class="sr-btn primary" data-act="shopRwHullBuy:' + esc(h.id) + '"' + (status.available ? '' : ' disabled') + ' title="' + esc(status.label) + '">' + esc(status.label) + '</button>')
        + '</div></article>';
    });
    html += '</div>';
    return html;
  }

  // ---------- 主渲染 ----------
  function render() {
    var state = S();
    var F = FS();
    if (!F) return '<div class="fac-empty">势力商店未加载（js/engine/faction-shop.js 缺失）。</div>';
    if (!state) return '<div class="fac-empty">存档未就绪。</div>';
    if (!ctx) init({ getState: function () { return null; } });
    syncStoreCat();
    var meta = storeMetaOf(curStore) || { id: curStore, name: curStore, color: "#4fc4d3", theme: "" };
    var FSN = E().FactionShop;
    var resetMs = FSN.msUntilReset ? FSN.msUntilReset(FSN.supplyNow()) : 0;
    lastDay = FSN.dayOf ? FSN.dayOf(FSN.supplyNow()) : null;
    var html = '<div class="sr-root" style="--fac-color:' + facColor(meta.color) + '">';
    html += '<div class="sr-banner"><span>每日补给 · 北京时间 00:00 刷新</span><b>剩 <span data-shop-cd>' + fmtCd(resetMs) + '</span></b></div>';
    html += topBar(state);
    html += '<div class="sr-layout">' + storeList(state);
    html += '<main class="sr-main">' + catTabs(state);
    if(curCat==='paint'){
      const x=F.liveries.find(x=>x.store===curStore);
      html+='<div class="sr-content"><p>永久解锁下列两款舰船的涂装 · 固定功勋价 · 无属性加成</p>'+NSK.UI.TowerPaint.offer(state,x,false)+'</div>';
    }else if (curCat === "supply") {
      html += renderSupplyToolbar();
      html += '<div class="sr-content">' + renderDaily(state) + '</div>';
    } else if (curCat === "hull") {
      html += '<div class="sr-content">' + renderHull(state) + '</div>';
    } else {
      html += '<div class="sr-content">' + renderPerm(state, curCat) + '</div>';
    }
    html += '<div class="shop-tips">'
      + '<span>每日补给：每次买一份整份入库，共享今日次数（跨店、跨币种同记）。</span>'
      + '<span>声望优惠：友善 5% / 尊敬 10% / 崇敬 15% / 崇拜 20%；与外交科技、指挥官加成合计最高 40%。</span>'
      + '<span>警戒、敌对、死敌只看不买；低安与 0.0 补给需对应已签发许可。</span>'
      + '<span>每日 00:00（北京时间）刷新次数与价格倍率；购物不触发生产/采集/任务进度。</span>'
      + '</div>';
    html += '</main></div></div>';
    return html;
  }

  // 重绘后：恢复搜索焦点与滚动位置
  function afterRender() {
    if (!refocusSearch) return;
    refocusSearch = false;
    var inp = document.getElementById("sr-search-input");
    if (inp) {
      try { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* ignore */ }
    }
    if (savedScrollY != null) {
      try { window.scrollTo(0, savedScrollY); } catch (e2) { /* ignore */ }
      savedScrollY = null;
    }
  }

  // 倒计时与跨日刷新（由 app 主循环调用）
  function tick() {
    var F = FS();
    if (!F || !F.dayOf || !F.msUntilReset) return;
    var now = F.supplyNow ? F.supplyNow() : Date.now();
    var day = F.dayOf(now);
    var txt = fmtCd(F.msUntilReset(now));
    var els = document.querySelectorAll("[data-shop-cd]");
    for (var i = 0; i < els.length; i++) els[i].textContent = txt;
    if (lastDay != null && day !== lastDay) {
      lastDay = day;
      // 跨日停在商店：立即按新日号刷新次数/价格
      if (document.querySelector(".sr-root") && ctx && ctx.renderView) ctx.renderView();
    } else {
      lastDay = day;
    }
  }

  // ---------- 交易 ----------
  function cssAttr(v) { return String(v == null ? "" : v).replace(/\\/g, "\\\\").replace(/"/g, '\\"'); }
  function captureAnchor(key) {
    var el = document.querySelector('[data-shop-card="' + cssAttr(key) + '"]');
    return { top: el ? el.getBoundingClientRect().top : null, y: (typeof window !== "undefined" && window.scrollY) || 0 };
  }
  function restoreAnchor(key, a) {
    if (!a) return;
    var el = document.querySelector('[data-shop-card="' + cssAttr(key) + '"]');
    if (a.top != null && el) {
      var dy = el.getBoundingClientRect().top - a.top;
      if (Math.abs(dy) > 1 && typeof window !== "undefined") window.scrollBy(0, dy);
    } else if (typeof window !== "undefined") {
      window.scrollTo(0, a.y);
    }
  }
  function refreshAll() {
    if (ctx && ctx.renderHUD) ctx.renderHUD();
    if (ctx && ctx.renderTabs) ctx.renderTabs();
    if (ctx && ctx.renderView) ctx.renderView();
  }
  function doBuy(sid, key, currency, quoteNow) {
    var state = S(), F = FS();
    var anchor = captureAnchor(key);
    var ref = { day: quoteNow.day, bought: quoteNow.bought, price: quoteNow[currency].now, mult: quoteNow.mult, sig: quoteNow.sig };
    var r = F.buySupply(state, sid, key, currency, ref);
    var info = F.curMeta(currency);
    if (!r.ok) {
      if (r.stale) toast("报价已更新，请重新确认");
      else toast(r.err || "购买失败");
      refreshAll();
      return;
    }
    toast("已购入 " + r.item.name + " ×" + r.qty + "（-" + fmt(r.paid) + " " + info.name + "）· 今日剩余 " + r.remaining + " 次");
    refreshAll();
    restoreAnchor(key, anchor);
  }
  function startBuy(sid, key, currency) {
    var state = S(), F = FS();
    if (currency !== "credits" && currency !== "lp") { toast("无效支付币种"); return; }
    var q = F.quoteSupply(state, sid, key);
    if (!q.ok) { toast(q.err || "商品不存在"); return; }
    var pw = q[currency];
    if (!pw.can) { toast(q.why || "当前不可购买"); refreshAll(); return; }
    var info = F.curMeta(currency);
    if (!pw.confirm || !ctx || typeof ctx.confirmBox !== "function") { doBuy(sid, key, currency, q); return; }
    ctx.confirmBox({
      kicker: "势力商店 · 每日补给",
      titleHtml: "确认购买 " + esc(q.product.name) + " ×" + q.qty + "？",
      lines: [
        "商品：" + esc(q.product.name) + " ×" + q.qty + "（库存 " + fmt(Math.floor(q.stock)) + "）",
        "支付：" + fmt(pw.now) + " " + info.name + "（第 " + (q.bought + 1) + " 份，本次 ×" + ((q.mult != null) ? q.mult : Math.pow(2, q.bought)) + "）",
        "购买后余额：" + fmt(Math.floor(pw.balance - pw.now)) + " " + info.name,
        "购买后剩余次数：" + (q.remaining - 1) + " / " + q.limit,
      ],
      okText: "确认支付 " + fmt(pw.now) + " " + info.name,
      onOk: function () {
        // 确认框打开期间可能跨日 / 换指挥官 / 掉声望：重新报价比对，不一致由 buySupply 拒绝并提示
        var q2 = FS().quoteSupply(S(), sid, key);
        if (!q2.ok || q2.day !== q.day || q2.bought !== q.bought || q2[currency].now !== pw.now || (q2.sig != null && q2.sig !== q.sig)) {
          toast("报价已更新，请重新确认");
          refreshAll();
          return;
        }
        doBuy(sid, key, currency, q2);
      },
      onCancel: function () { /* 取消不扣款、保持滚动位置 */ },
    });
  }

  function saveNow() {
    try {
      if (ctx && typeof ctx.save === "function") return ctx.save() !== false;
      var P = root.Persistence;
      if (P && typeof P.save === "function") return P.save(S()) === true;
    } catch (e) { /* ignore */ }
    return false;
  }

  // ---------- 操作分发 ----------
  function handleAction(act) {
    if (!act || act.indexOf("shopRw") !== 0) return false;
    var state = S(), F = FS();
    if (!state || !F) return true;
    var i = act.indexOf(":");
    var cmd = i < 0 ? act : act.slice(0, i);
    var rest = i < 0 ? "" : act.slice(i + 1);
    if(cmd==='shopRwPaint'){
      const [op,num]=rest.split(':'),x=F.liveries.find(a=>a.store===curStore&&a.id===Number(num));
      if(!x||curCat!=='paint')return true;
      if(op==='try0'||op==='try1')NSK.UI.TowerPaint.preview(x,Number(op.at(-1)));
      if(op==='buy'&&!F.liveryQuote(state,x.id,curStore))ctx.confirmBox({kicker:'专属涂装',titleHtml:'兑换「'+x.name+'」？',
        lines:['消耗 '+x.price+' 功勋，永久解锁两艘适配舰船的涂装。'],okText:'确认兑换',onOk:()=>{
          if(S()!==state||curStore!==x.store)return;
          toast(F.buyLivery(state,x.id,x.store,saveNow)||'已兑换「'+x.name+'」，点击舰队中的舰船缩略图换装。');refreshAll();
        }});
      return true;
    }
    if (cmd === "shopRwStore") {
      curStore = rest; query = ""; onlyUnlocked = false; focusKey = null;
      syncStoreCat(); refreshAll(); return true;
    }
    if (cmd === "shopRwCat") {
      curCat = rest; query = ""; focusKey = null; syncStoreCat(); refreshAll(); return true;
    }
    if (cmd === "shopRwOnly") { onlyUnlocked = !onlyUnlocked; refreshAll(); return true; }
    if (cmd === "shopRwClear") { query = ""; refreshAll(); return true; }
    if (cmd === "shopRwGoQuest") {
      if (ctx && ctx.gotoFactionMissions) ctx.gotoFactionMissions(rest);
      return true;
    }
    if (cmd === "shopRwGoPermit") {
      if (ctx && ctx.gotoPermit) ctx.gotoPermit(rest);
      return true;
    }
    if (cmd === "shopRwJump") {
      var parts = rest.split("|");
      var sid = parts[0], key = parts[1];
      curStore = sid; curCat = "supply"; query = ""; onlyUnlocked = false; focusKey = key;
      syncStoreCat(); refreshAll();
      var el = document.querySelector('[data-shop-card="' + cssAttr(key) + '"]');
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: "center" }); } catch (e) { el.scrollIntoView(); } }
      return true;
    }
    if (cmd === "shopRwBuy") {
      var bp = rest.split("|");
      startBuy(bp[0], bp[1], bp[2]);
      return true;
    }
    if (cmd === "shopRwBuyBp") {
      var pp = rest.split("|");
      var kind = pp[0], id = pp[1];
      var r = F.buy(state, kind, id);
      if (!r.ok) { toast(r.err || "购买失败"); return true; }
      var cur = F.curMeta(r.currency);
      if (kind === "modulebp") {
        var cr = (r.item.reqMat && r.item.reqMat.key === "credits") ? r.item.reqMat.qty : 0;
        toast("已解锁蓝图：" + r.item.name + "（-" + r.paid + " " + cur.name + (cr ? " / -" + fmt(cr) + " 星币" : "") + "）· 可到「总装船坞 → 舱段」制造");
      } else {
        toast("已解锁蓝图：" + r.item.name + "（-" + r.paid + " " + cur.name + "）");
      }
      saveNow();
      refreshAll();
      return true;
    }
    if (cmd === "shopRwHullBuy") {
      var Base = E() && E().Base, Ship = D() && D().Ships;
      var h = Ship && Ship.baseHullById ? Ship.baseHullById(rest) : null;
      if (!h || !Base) return true;
      var st = Base.hullStatus(state, h);
      if (st.owned) { toast("已拥有该母舰"); return true; }
      if (!st.available) { toast(st.label || "暂不可购买"); return true; }
      var cost = Base.hullPrice(state, h);
      var c1 = F.curMeta("credits"), c2 = F.curMeta("lp");
      ctx.confirmBox({
        kicker: "势力母舰 · 永久蓝图",
        titleHtml: "购买母舰蓝图「" + esc(h.name) + "」？",
        lines: [
          "花费：" + fmt(cost.credits) + " " + c1.name + " + " + fmt(cost.lp) + " " + c2.name,
          "购买后永久拥有，当前母舰不变；制造与切换规则不变。",
        ],
        okText: "确认购买",
        onOk: function () {
          var rr = Base.buyBlueprint(state, h.id);
          toast(rr.ok ? "已购买母舰蓝图：" + h.name : (rr.err || "购买失败"));
          if (rr.ok) { saveNow(); refreshAll(); }
        },
      });
      return true;
    }
    return false;
  }

  VIEW.init = init;
  VIEW.render = render;
  VIEW.afterRender = afterRender;
  VIEW.tick = tick;
  VIEW.handleAction = handleAction;
  VIEW.openFaction = openFaction;
  VIEW.selectStore = selectStore;
  VIEW.setQuery = setQuery;
  VIEW.getState = getState;
})(typeof self !== "undefined" ? self : this);
