// ================================================================
// 深空星疆 —— UI.Tutorial：微信式新手任务会话 + 任务追踪
// ----------------------------------------------------------------
// 挂载点：index.html 的「任务」页签（与剧情回放共用该页签，二级切换）。
// 渲染纯函数 html(state) -> HTML；状态全部在 Engine.Tutorial / state.tutorial，
// 本模块只保留一个 UI 临时变量 selected（当前查看哪个会话），不进存档。
// 悬浮追踪条 #nsk-quest-float 由 renderFloat(state) 每帧刷新，任何页签都常驻。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.UI = window.NSK.UI || {};
    window.NSK.UI.Tutorial = mod;   // 命名子键，禁 flat assign
  }
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  let selected = null;
  // 2026-12-22：培训会话列表的 UI 临时筛选/展开状态（不进存档，刷新回默认）。
  let sessHideDone = false;     // 隐藏已完成
  let sessHideLocked = false;   // 隐藏未解锁
  let sessExpanded = false;     // 手机端 260px → 712px
  let floatExpanded = false;    // 悬浮任务追踪的操作步骤展开状态，不进存档
  let lastCount = {};
  let lastChatId = null;
  let chatScroll = { valid: false, top: 0, pinned: true, listValid: false, listTop: 0 };
  let scrollIntent = null;
  let scrollRaf = 0;
  let ctx = { toast: function () {}, goto: function () {}, refresh: function () {}, openSystem: function () {} };

  function setCtx(next) { ctx = Object.assign({}, ctx, next || {}); }
  function T() {
    const w = (typeof window !== "undefined") ? window : null;
    return (w && w.NSK && w.NSK.Engine && w.NSK.Engine.Tutorial) || null;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[ch]));
  }
  // 台词显示名解析：资源名走 Data.Resources.meta，星系名走当前母舰所在节点。
  // 不写回 state.tutorial.chat，因此玩家跃迁后会话里的星系名跟随当前母舰；
  // 老存档中已固化的旧字面（原矿名/旧合金名/[星域名]）也在此统一兜底。
  function names(state) {
    const w = (typeof window !== "undefined") ? window : null;
    const D = (w && w.NSK && w.NSK.Data) || null;
    const R = D && D.Resources;
    const meta = (R && typeof R.meta === "function") ? R.meta : null;
    const ore = (meta && meta("fe_ore") && meta("fe_ore").name) || "铁硅原矿";
    const alloy = (meta && meta("fe_alloy") && meta("fe_alloy").name) || "标准钛材";
    let system = "";
    if (D && D.StarMap && typeof D.StarMap.nodeById === "function" && state && state.starMap) {
      const node = D.StarMap.nodeById(state.starMap, state.base && state.base.nodeId);
      if (node && node.name) system = node.name;
    }
    if (!system) system = "当前星系";
    return { ore: ore, alloy: alloy, system: system };
  }
  // 组件清单（真源）：
  //   1) 章节声明 buildShip 时，从船只蓝图 cost 逐条展开「要做哪些组件 × 需要几个」；
  //   2) 章节声明 kit 时，逐条列出装配套件（与 Engine.Tutorial.hasKit 同口径），
  //      同时显示「已装 / 已造 / 仓存」，解决「只写一句话、玩家卡住不知道缺哪件」；
  //   3) 强化剂全部装填章节按 8 组逐项显示已装槽数 / 总槽数。
  // 显示名走 Data.Resources.meta / Data.Equipment.byId，已有量实时读 state，不写死文案。
  const BOOSTER_GROUP_CN = {
    miningSpeed: "采矿", miningYield: "采矿",
    gasSpeed: "采气", gasYield: "采气",
    archaeologySpeed: "考古", archaeologyRare: "考古",
    smeltSpeed: "冶炼", smeltYield: "冶炼",
    shipSpeed: "舰船工程", shipYield: "舰船工程",
    equipmentSpeed: "装备制造", equipmentYield: "装备制造",
    boosterSpeed: "增幅剂制造", boosterYield: "增幅剂制造",
    combatWeapon: "战斗", combatRepair: "战斗",
  };
  function boosterPartsOf(state, ch) {
    if (!ch || ch.id !== "boosterFullSlots") return [];
    const keys = (typeof window !== "undefined" && Array.isArray(window.BOOSTER_SLOTS)) ? window.BOOSTER_SLOTS : [];
    const active = (state && state.boosters && state.boosters.active) || {};
    const groups = {};
    for (const key of keys) {
      const g = BOOSTER_GROUP_CN[key] || key;
      if (!groups[g]) groups[g] = { have: 0, need: 0 };
      groups[g].need++;
      const a = active[key];
      if (a && a.itemId && Number(a.remainingMs) > 0) groups[g].have++;
    }
    return Object.keys(groups).map(g => ({
      key: g, name: g, icon: "⚗", have: groups[g].have, need: groups[g].need,
      met: groups[g].have >= groups[g].need,
      detail: "已装 " + groups[g].have + " / " + groups[g].need,
    }));
  }
  function kitPartsOf(state, ch) {
    if (!ch || !Array.isArray(ch.kit) || !ch.kit.length) return [];
    const D = window.NSK.Data;
    const plan = T().kitPlan(state,ch);
    const pilot = state.members?.find(m => m.id === plan.ship?.memberId);
    const crew = {key:"pilot",name:plan.shipName + " · 驾驶员",icon:"♟",met:!!pilot,
      detail:pilot ? "✓ " + pilot.name : plan.ship ? "待配属" : "待造舰"};
    return [crew, ...plan.parts.map(p => {
      const meta = D.Resources.meta(p.id === "core_probe_i" ? "probe:" + p.id : p.id);
      const resource = p.kind === "res";
      const met = p.made && (resource ? p.have > 0 : p.fitted);
      return {key:p.id, name:p.label || D.Resources.displayName(p.id, resource ? "所需物资" : "所需装备"),
        icon:meta?.icon || (resource ? "▫" : "🔧"), have:p.have, need:1, met,
        detail:(met ? "✓ " : "") + (resource ? "持有 " + (p.have > 0 && p.have < 1 ? "不足 1" : Math.floor(p.have).toLocaleString("zh-CN")) : (p.fitted ? "已装" : "未装") + " · 仓 " + Math.floor(p.have)) + (p.made ? " · 已造" : " · 未造")};
    })];
  }
  function partsOf(state, ch) {
    if (!ch) return [];
    const out = [];
    const w = (typeof window !== "undefined") ? window : null;
    const D = (w && w.NSK && w.NSK.Data) || null;
    if (ch.buildShip) {
      const sp = D && D.Ships && D.Ships.SHIPS && D.Ships.SHIPS[ch.buildShip];
      const R = D && D.Resources;
      const meta = (R && typeof R.meta === "function") ? R.meta : null;
      const res = (state && state.res) || {};
      if (sp && sp.cost) {
        for (const k of Object.keys(sp.cost)) {
          const need = Number(sp.cost[k]) || 0;
          if (!(need > 0)) continue;
          const m = meta ? meta(k) : null;
          const have = Math.floor(Number(res[k]) || 0);
          out.push({ key: k, name: D.Resources.displayName(k, "舰船组件"), icon: (m && m.icon) || "", need: need, have: have, met: have >= need });
        }
      }
    }
    return out.concat(kitPartsOf(state, ch), boosterPartsOf(state, ch));
  }
  function rewardItemsOf(ch) {
    if (!ch) return [];
    const w = (typeof window !== "undefined") ? window : null;
    const D = (w && w.NSK && w.NSK.Data) || null;
    const R = D && D.Resources;
    const out = [];
    const resources = ch.reward && ch.reward.resources || {};
    for (const id of Object.keys(resources)) {
      const qty = Math.floor(Number(resources[id]) || 0);
      if (qty <= 0) continue;
      const meta = R && typeof R.meta === "function" ? R.meta(id) : null;
      const name = meta?.name || window.NSK.Data.Resources.displayName(id);
      out.push({ icon: meta && meta.icon || "◆", label: name + " ×" + qty.toLocaleString("zh-CN") });
    }
    const ships = ch.reward && ch.reward.ships || {};
    for (const id of Object.keys(ships)) {
      const qty = Math.floor(Number(ships[id]) || 0);
      if (qty <= 0) continue;
      const ship = D && D.Ships && typeof D.Ships.shipById === "function" ? D.Ships.shipById(id) : null;
      out.push({ icon: "🚀", label: (ship && ship.name || "奖励舰船") + " ×" + qty.toLocaleString("zh-CN") });
    }
    if (ch.id === "research") out.push({ icon: "⌬", label: "科研工时 ×2 小时" });
    const basic = { mining: true, refine: true, planet: true, assembly: true, research: true };
    if (!basic[ch.id]) out.push({ icon: "✦", label: "精通点 ×1" });
    return out;
  }
  function display(state, text) {
    const n = names(state);
    return String(text == null ? "" : text)
      .split("{ore}").join(n.ore)
      .split("铁硅原矿").join(n.ore)
      .split("{alloy}").join(n.alloy)
      .split("基本铁材").join(n.alloy)
      .split("{system}").join(n.system)
      .split("[星域名]").join(n.system)
      .split("{boosterSlots}").join(String((typeof window !== "undefined" && window.BOOSTER_SLOTS) ? window.BOOSTER_SLOTS.length : 0));
  }
  // 会话正文专用：把 {system}/[星域名] 渲染成可点击星系名，点它跳到星系视图并
  // 显示母舰当前所在星系（quest:sys）。先用令牌占位避开转义，再把令牌换成按钮；
  // 其余文本走与 display 同样的替换后再 esc，保证老存档字面兜底且不引 HTML。
  function displayRich(state, text) {
    const n = names(state);
    const TOK = "\u0001NSKSYS\u0001";
    let s = String(text == null ? "" : text)
      .split("{system}").join(TOK).split("[星域名]").join(TOK)
      .split("{ore}").join(n.ore).split("铁硅原矿").join(n.ore)
      .split("{alloy}").join(n.alloy).split("基本铁材").join(n.alloy);
    s = esc(s);
    const link = '<button type="button" class="qx-syslink" data-act="quest:sys" title="查看母舰所在星系">' + esc(n.system) + '</button>';
    return s.split(TOK).join(link);
  }

  const AV = '<img src="assets/portraits/guides/nsk_guide_flora_bust.webp" alt="F.I.O.N.A"'
    + ' onerror="this.style.display=\'none\';this.parentNode.textContent=\'F\'">';

  function unlockedCount(state) {
    const t = T();
    return t ? t.ensure(state).done.length : 0;
  }
  function activeId(state) {
    const t = T();
    if (!t) return null;
    const cur = t.current(state);
    return cur ? cur.id : null;
  }
  function pick(state) {
    const t = T();
    if (!t) return null;
    const all = t.chapters();
    const cur = t.current(state);
    const want = selected || (cur && cur.id) || (all[0] && all[0].id);
    let ch = null;
    for (let i = 0; i < all.length; i++) if (all[i].id === want) ch = all[i];
    if (!ch || !isUnlocked(state, ch)) {
      ch = cur || all[all.length - 1] || null;
    }
    selected = ch ? ch.id : null;
    return ch;
  }
  function isUnlocked(state, ch) {
    const t = T();
    return !!(t && ch && (t.chapterDone(state, ch) || t.chapterUnlocked(state, ch)));
  }

  function fmtStep(st, state) {
    const t = T();
    const v = t ? Math.min(st.max || 1, t.valueOf(state, st.key)) : 0;
    const max = Number(st.max || 1);
    if (v >= max) return "已完成";               // 满了就显示已完成，不再往上加数字
    return max > 1 ? (Math.floor(v) + " / " + max) : "待办";
  }
  function barPct(got, max) { return max > 0 ? Math.round(Math.min(1, got / max) * 100) : 0; }

  // 会话滚动位置（2026-12-11，2026-12-25 扩到会话列表）：主视图 1Hz 重建会把
  // #qx-msgs / #qx-s-list 连同 scrollTop 一起清掉。若不恢复，玩家读历史或翻列表时被每秒拽回顶部。
  function captureChatScroll() {
    const doc = (typeof document !== "undefined") ? document : null;
    const el = doc ? doc.getElementById("qx-msgs") : null;
    chatScroll.valid = !!el;
    if (el) {
      chatScroll.pinned = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
      chatScroll.top = el.scrollTop;
    }
    const listEl = doc ? doc.getElementById("qx-s-list") : null;
    chatScroll.listValid = !!listEl;
    if (listEl) chatScroll.listTop = listEl.scrollTop;
  }
  function restoreChatScroll(toBottom) {
    if (typeof requestAnimationFrame !== "function") return;
    const wantBottom = !!toBottom || chatScroll.pinned;
    if (!scrollIntent) scrollIntent = {
      bottom: false, top: chatScroll.top, valid: chatScroll.valid,
      listTop: chatScroll.listTop, listValid: chatScroll.listValid
    };
    scrollIntent.bottom = scrollIntent.bottom || wantBottom;
    if (!scrollIntent.valid && chatScroll.valid) {
      scrollIntent.valid = true;
      scrollIntent.top = chatScroll.top;
    }
    if (!scrollIntent.listValid && chatScroll.listValid) {
      scrollIntent.listValid = true;
      scrollIntent.listTop = chatScroll.listTop;
    }
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(function () {
      scrollRaf = 0;
      const intent = scrollIntent;
      scrollIntent = null;
      if (!intent) return;
      const doc = (typeof document !== "undefined") ? document : null;
      const el = doc ? doc.getElementById("qx-msgs") : null;
      if (el) {
        if (intent.bottom) el.scrollTop = el.scrollHeight;
        else if (intent.valid) el.scrollTop = intent.top;
      }
      const listEl = doc ? doc.getElementById("qx-s-list") : null;
      if (listEl && intent.listValid) listEl.scrollTop = intent.listTop;
    });
  }

  function sessionItemHtml(state, ch, cur, t) {
    const ok = isUnlocked(state, ch), fin = t.chapterDone(state, ch);
    const lines = ok ? t.chatOf(state, ch.id) : [];
    const last = lines.length ? lines[lines.length - 1].text : "";
    return '<div class="qx-s-item' + (selected === ch.id ? " on" : "") + (ok ? "" : " lock") + '" data-act="quest:sel:' + esc(ch.id) + '">'
      + (ok ? '<div class="qx-av">' + AV + "</div>" : '<div class="qx-av">🔒</div>')
      + '<div class="qx-s-txt">' + (ch.branchLabel ? '<small class="qx-branch-label">' + esc(ch.branchLabel) + '</small>' : '')
      + '<b>' + esc(ch.title) + "</b><span>" + esc(display(state, last)) + "</span></div>"
      + '<div class="qx-s-meta">'
      + (fin ? '<span class="qx-badge done">已完成</span>'
        : !ok ? '<span class="qx-badge">未解锁</span>'
          : '<span class="qx-badge on">' + (cur === ch.id ? "进行中" : "可查看") + "</span>")
      + "</div></div>";
  }

  function renderSessions(state) {
    const t = T();
    if (!t) return "";
    const all = t.chapters();
    const done = unlockedCount(state);
    const cur = activeId(state);
    // 2026-12-25（编号 9）：进行中会话置顶，新手一进任务页就能看见「下一个任务」，
    // 不再被 37 章长列表和长聊天简报埋住；主列表跳过它避免重复。
    const curCh = (cur && t.byId) ? t.byId(cur) : null;
    const pinned = (curCh && isUnlocked(state, curCh) && !t.chapterDone(state, curCh)) ? curCh : null;
    const groups = [];
    const groupMap = {};
    const defaultGroup = function (ch, i) {
      if (ch.branchLabel) return ch.branchLabel;
      if (i < 4) return "基础主线";
      return "基础主线";
    };
    for (let i = 0; i < all.length; i++) {
      const key = defaultGroup(all[i], i);
      if (!groupMap[key]) { groupMap[key] = []; groups.push(key); }
      groupMap[key].push(all[i]);
    }
    // 2026-12-22：标题行加「展开/收起」（桌面由 CSS 隐藏，仅手机端显示），
    // 下面一行加两个筛选开关（隐藏已完成 / 隐藏未解锁，独立可叠）；
    // 分组过滤后为空则整组隐藏；top「7 / 37」保持总进度不变。
    let h = '<div class="qx-s-head">培训会话 <small>' + done + " / " + all.length + "</small>"
      + '<button type="button" class="qx-s-expand" data-act="quest:expand" aria-expanded="' + (sessExpanded ? "true" : "false") + '">'
      + (sessExpanded ? "收起 ▴" : "展开 ▾") + "</button></div>"
      + '<div class="qx-s-flt">'
      + '<button type="button" class="qx-tog' + (sessHideDone ? " on" : "") + '" data-act="quest:flt:done" aria-pressed="' + (sessHideDone ? "true" : "false") + '">隐藏已完成</button>'
      + '<button type="button" class="qx-tog' + (sessHideLocked ? " on" : "") + '" data-act="quest:flt:locked" aria-pressed="' + (sessHideLocked ? "true" : "false") + '">隐藏未解锁</button>'
      + "</div>"
      + '<div class="qx-s-list" id="qx-s-list">';
    let shown = 0;
    if (pinned) {
      shown++;
      h += '<div class="qx-s-pinned"><div class="qx-s-pin-hd">▶ 进行中 · 下一个任务</div>'
        + sessionItemHtml(state, pinned, cur, t) + "</div>";
    }
    for (let g = 0; g < groups.length; g++) {
      const group = groups[g], items = groupMap[group];
      const groupDone = items.filter(ch => t.chapterDone(state, ch)).length;
      // 过滤：已完成 / 未解锁各自独立跳过；整组无可见项则不渲染组头
      const vis = items.filter(function (ch) {
        if (pinned && ch.id === pinned.id) return false;
        if (sessHideDone && t.chapterDone(state, ch)) return false;
        if (sessHideLocked && !isUnlocked(state, ch)) return false;
        return true;
      });
      if (!vis.length) continue;
      h += '<div class="qx-s-group"><div class="qx-s-group-head"><span>' + esc(group) + '</span><small>' + groupDone + ' / ' + items.length + '</small></div>';
      for (let j = 0; j < vis.length; j++) {
        shown++;
        h += sessionItemHtml(state, vis[j], cur, t);
      }
      h += '</div>';
    }
    if (!shown) h += '<div class="qx-s-empty">当前筛选下没有培训会话</div>';
    return h + "</div>";
  }

  function renderMessages(state, ch) {
    const t = T();
    if (!t || !ch) return '<div class="qx-act" style="margin-top:70px">完成前置培训后解锁</div>';
    const msgs = t.chatOf(state, ch.id);
    let h = "";
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i] || {};
      if (m.type === "act") h += '<div class="qx-act">' + displayRich(state, m.text) + "</div>";
      else if (m.type === "sys") h += '<div class="qx-sys">' + displayRich(state, m.text) + "</div>";
      else if (m.type === "event") h += '<div class="qx-msg right"><div class="qx-bubble ev">' + displayRich(state, m.text) + "</div></div>";
      else if (m.type === "task") h += '<div class="qx-msg right"><div class="qx-bubble task">' + displayRich(state, m.text) + "</div></div>";
      else h += '<div class="qx-msg"><div class="qx-av">' + AV + '</div><div class="qx-bubble">'
        + '<div class="qx-who">F.I.O.N.A</div>' + displayRich(state, m.text) + "</div></div>";
    }
    const id = ch.id;
    const prevCount = lastCount[id];
    const grew = prevCount === undefined || msgs.length > prevCount;
    const reentered = lastChatId !== id;
    lastChatId = id;
    lastCount[id] = msgs.length;
    // 切会话 / 新台词跟到底；同会话仅回执文案变化则原样保留玩家看到的行。
    if (reentered) restoreChatScroll(true);
    else if (grew) restoreChatScroll(chatScroll.pinned);
    else if (chatScroll.valid) restoreChatScroll(false);
    return h;
  }

  function renderTrackerPanel(state, ch) {
    const t = T();
    if (!t) return "";
    const tr = t.track(state);
    const fin = ch && t.chapterDone(state, ch);
    const steps = ch ? (ch.steps || []) : [];
    const got = steps.reduce((a, s) => a + Math.min(Number(s.max || 1), t.valueOf(state, s.key)), 0);
    const max = steps.reduce((a, s) => a + Number(s.max || 1), 0);
    const cur = ch ? t.stepOf(ch, state) : null;
    let h = '<div class="qx-t-head"><span class="qx-led' + (tr.track ? "" : " off") + '"></span>任务追踪'
      + '<span class="qx-t-state">' + (tr.track ? "已开启" : "已关闭") + "</span></div>"
      + '<div class="qx-t-body"><div class="qx-t-chap">' + esc(display(state, ch ? ch.title : "全部完成")) + "</div>"
      + '<div class="qx-t-goal">' + (fin ? "本章已完成" : cur ? esc(display(state, cur.label)) : "—") + "</div>"
      + '<div class="qx-bar"><i style="width:' + barPct(got, max) + '%"></i></div>';
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i], v = t.valueOf(state, s.key), d = v >= Number(s.max || 1);
      h += '<div class="qx-step' + (d ? " done" : s.key === cur?.key ? " cur" : "") + '">'
        + '<span class="qx-ck">' + (d ? "✓" : s.key === cur?.key ? "•" : "") + "</span><span>" + esc(display(state, s.label)) + "</span>"
        + '<span class="qx-pv">' + fmtStep(s, state) + "</span></div>";
    }
    h += '<div class="qx-t-nav"><div class="qx-lb">目标位置</div><div class="qx-path">'
      + esc(ch ? pathForStep(ch, cur) : "新手训练已完成") + "</div>";
    // 目标位置下逐条列明要做哪些组件 / 装配套件 / 强化剂槽位，已有/需要实时读仓库。
    const parts = partsOf(state, ch);
    if (parts.length) {
      let partsTitle = "需要组件 · " + parts.length + " 种";
      if (ch && ch.id === "boosterFullSlots") {
        const slots = (typeof window !== "undefined" && Array.isArray(window.BOOSTER_SLOTS)) ? window.BOOSTER_SLOTS : [];
        const active = (state && state.boosters && state.boosters.active) || {};
        const filled = slots.filter(k => active[k] && active[k].itemId && Number(active[k].remainingMs) > 0).length;
        partsTitle = "强化剂槽位 · 已装 " + filled + " / " + slots.length;
      } else if (ch && Array.isArray(ch.kit) && ch.kit.length) {
        partsTitle = "配属与装配 · " + parts.length + " 项";
      }
      h += '<div class="qx-parts"><div class="qx-lb">' + esc(partsTitle) + "</div>";
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        h += '<div class="qx-part' + (p.met ? " met" : "") + '">'
          + '<span class="qx-pic">' + esc(p.icon || "▫") + "</span>"
          + '<span class="qx-pname">' + esc(p.name) + "</span>"
          + '<span class="qx-pv">' + (p.detail ? esc(p.detail) : (p.met ? "✓ " : "") + p.have + " / " + p.need) + "</span></div>";
      }
      h += "</div>";
    }
    if (ch) {
      const rewards = rewardItemsOf(ch);
      h += '<div class="qx-rewards"><div class="qx-lb">完成奖励</div>'
        + (rewards.length
          ? '<div class="qx-reward-list">' + rewards.map(function (item) {
            return '<span class="qx-reward-chip"><span aria-hidden="true">' + esc(item.icon) + '</span> '
              + esc(display(state, item.label)) + '</span>';
          }).join("") + '</div><small>本章完成后自动发放</small>'
          : '<div class="qx-reward-empty">无额外奖励</div>')
        + '</div>';
    }
    h += '<button class="sm" data-act="quest:goto:' + esc(ch ? ch.id : "") + '">前往目标 ›</button></div></div>'
      + '<div class="qx-t-foot">' + (tr.track ? '<span class="on">◉ 追踪中</span> · 目标进度实时更新' : "○ 追踪已关闭 · 点聊天右上角重新开启") + "</div>";
    return h;
  }

  function html(state) {
    const t = T();
    if (!t) return '<div class="panel"><div class="dim">任务引擎未加载（js/engine/tutorial.js）。</div></div>';
    const ch = pick(state);
    const tr = t.track(state);
    captureChatScroll();
    let h = '<div class="qx-wrap">';
    h += '<aside class="qx-col qx-sessions' + (sessExpanded ? " qx-expanded" : "") + '">' + renderSessions(state) + "</aside>";
    h += '<section class="qx-col qx-chat"><div class="qx-head">'
      + '<b>' + esc(display(state, ch ? ch.title : "培训会话")) + "</b>"
      + '<span class="qx-sub">' + (ch && t.chapterDone(state, ch) ? "已完成" : "F.I.O.N.A · 在线") + "</span>"
      + '<span class="qx-sp"></span>'
      + '<button class="sm ghost" data-act="quest:toggle">' + (tr.track ? "◉ 追踪中" : "○ 未追踪") + "</button></div>"
      + '<div class="qx-msgs" id="qx-msgs">' + renderMessages(state, ch) + "</div>"
      + '<div class="qx-goal"><span class="qx-lb">当前目标</span><b>'
      + esc(display(state, tr.allDone ? "全部新手训练已完成" : (t.stepOf(ch, state) || {}).label || "已完成")) + "</b>"
      + '<span class="qx-sp"></span><div class="qx-mini"><i style="width:' + barPct(tr.got || 0, tr.total || 1) + '%"></i></div>'
      + '<button class="sm" data-act="quest:goto:' + esc(ch ? ch.id : "") + '">前往目标 ›</button></div></section>';
    h += '<aside class="qx-col qx-tracker">' + renderTrackerPanel(state, ch) + "</aside>";
    return h + "</div>";
  }

  // 悬浮条：任何页签常驻；完成全部或关闭追踪时隐藏
  function renderFloat(state) {
    const el = (typeof document !== "undefined") ? document.getElementById("nsk-quest-float") : null;
    if (!el) return;
    const t = T();
    if (!t) { el.style.display = "none"; return; }
    const tr = t.track(state);
    if (!tr.track || tr.allDone) { floatExpanded = false; el.style.display = "none"; el.classList.remove("qx-expanded"); el.innerHTML = ""; return; }
    el.style.display = "flex";
    el.classList.toggle("qx-expanded", floatExpanded);
    const ch = t.byId(tr.id) || tr.chapter || t.current(state);
    let h = '<div class="qx-float-head"><span class="qx-dot"></span><b>'
      + '<span class="qx-float-chapter">' + esc(display(state, tr.title || "").replace("新手任务：", "")) + '</span>'
      + '<span class="qx-float-goal">' + esc(display(state, tr.goal)) + '</span></b>'
      + '<button class="sm qx-float-goto" data-act="quest:goto:' + esc(tr.id || "") + '">前往</button>'
      + '<button class="sm ghost qx-float-expand" data-act="quest:floatExpand" aria-expanded="' + (floatExpanded ? "true" : "false") + '">'
      + (floatExpanded ? "收起步骤 ▲" : "操作步骤 ▼") + '</button><button class="qx-x" data-act="quest:toggle" aria-label="关闭追踪">✕</button></div>';
    if (floatExpanded) {
      h += '<div class="qx-float-guide"><div class="qx-float-guide-title">怎么完成</div><ol>';
      operationSteps(state, ch, tr).forEach(function (line) { h += "<li>" + esc(line) + "</li>"; });
      h += '</ol></div>';
    }
    el.innerHTML = h;
  }

  function pathForStep(ch, cur) {
    return cur?.path || ch?.path || "";
  }

  function operationSteps(state, ch, tr) {
    const cur = ch && T().stepOf(ch, state);
    const path = pathForStep(ch, cur) || tr.path;
    const [page, ...rest] = (path || "").split("→").map(x => x.trim()).filter(Boolean);
    const lines = page ? ["点击「" + page + "」标签。"] : [];
    if (page === "舰基") {
      if (rest[0] === "舱段布局") rest.shift();
      if (rest.length) lines.push("在舱段布局中点击「" + rest.shift() + "」。");
    }
    const guide = cur?.guide || tr.goal || "";
    for (const name of rest) {
      if (page === "星系" && /^(小行星带|气云|行星|遗迹)$/.test(name) && guide.includes(name)) continue;
      if (page === "舰队" && name === "装配") continue;
      lines.push((page === "星系" ? "打开" : "点击") + "「" + name + "」。");
    }
    lines.push(...guide.split("\n").filter(Boolean));
    return lines.map(x => display(state, x));
  }

  function targetFor(state, ch) {
    const step = T().stepOf(ch,state);
    const dest = {diplomacyRecruit:"members:recruit",diplomacyMission:"factions:missions",diplomacyBlueprint:"factions:shop"};
    if (dest[ch.id]) return dest[ch.id];
    const target = step?.target || ch.steps[0]?.target;
    return target?.tab || ({body:"system",starNode:"starmap",baseModule:"base"})[target?.kind] || "quest";
  }

  function handle(state, cmd, arg) {
    const t = T();
    if (!t) return false;
    if (cmd === "sel") {
      const all = t.chapters();
      for (let i = 0; i < all.length; i++) {
        if (all[i].id !== arg) continue;
        if (!isUnlocked(state, all[i])) { ctx.toast("完成该任务线的前置培训后解锁"); return true; }
        selected = arg;
        if (t.setActive) t.setActive(state, arg);
        t.markBadgeRead(state);
        ctx.refresh();
        return true;
      }
      return true;
    }
    if (cmd === "toggle") { t.toggleTrack(state); floatExpanded = false; ctx.refresh(); return true; }
    if (cmd === "floatExpand") { floatExpanded = !floatExpanded; renderFloat(state); return true; }
    // 2026-12-22：培训会话筛选开关与展开/收起（纯 UI 临时状态，不写存档）
    if (cmd === "flt") {
      if (arg === "done") sessHideDone = !sessHideDone;
      else if (arg === "locked") sessHideLocked = !sessHideLocked;
      ctx.refresh();
      return true;
    }
    if (cmd === "expand") { sessExpanded = !sessExpanded; ctx.refresh(); return true; }
    // 会话正文里的星系名：点它直接切到星系视图并显示母舰当前所在星系。
    // 走 app.js 注入的 openSystem 回调（curSystem 是 app 模块私有变量）。
    if (cmd === "sys") {
      const n = names(state);
      if (ctx.openSystem) ctx.openSystem(state.base && state.base.nodeId);
      else ctx.goto("system");
      ctx.toast("已显示母舰所在星系 · " + n.system);
      return true;
    }
    if (cmd === "goto") {
      const requested = t.byId(arg);
      const ch = requested && t.stepOf(requested,state) && isUnlocked(state,requested) ? requested : t.current(state);
      if (!ch) { ctx.toast("新手训练已完成"); return true; }
      if (t.setActive) t.setActive(state,ch.id);
      const target = targetFor(state, ch);
      // 前往星系类目标时，同样定位到母舰所在星系（否则停在上次查看的星系）。
      if (target === "system" && ctx.openSystem) {
        const node = ctx.findSystem?.(ch, t.stepOf(ch,state));
        if (node === false) return true;
        ctx.openSystem(node || state.base.nodeId);
      }
      else ctx.goto(target, t.stepOf(ch,state)?.target);
      ctx.toast("操作路径「" + pathForStep(ch,t.stepOf(ch,state)) + "」");
      return true;
    }
    return false;
  }

  return { html, renderFloat, handle, setCtx };
});
