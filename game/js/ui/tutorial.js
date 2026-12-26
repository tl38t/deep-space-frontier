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
    const w = (typeof window !== "undefined") ? window : null;
    const D = (w && w.NSK && w.NSK.Data) || null;
    const Eq = D && D.Equipment;
    const R = D && D.Resources;
    const meta = (R && typeof R.meta === "function") ? R.meta : null;
    const EI = D && w.NSK.Core && w.NSK.Core.EquipInstances;
    const t = state && state.tutorial;
    const made = t && Array.isArray(t.manufactured) ? t.manufactured : [];
    const legacy = !!(t && t.manufacturingLegacy);
    const wasMade = id => legacy || made.indexOf(id) >= 0;
    // 已装配的装备 id 集合（fitted 存实例 uid，需经 EquipInstances 解析）
    const fittedIds = {};
    for (const m of (state && state.members) || []) {
      if (!m || !m.fitted) continue;
      for (const slot of ["high", "mid", "low", "rig"]) {
        for (const ref of (m.fitted[slot] || [])) {
          const inst = EI ? EI.resolve(state, ref) : null;
          const id = inst ? inst.itemId : (typeof ref === "string" ? ref : null);
          if (id) fittedIds[id] = true;
        }
      }
    }
    const out = [];
    for (const item of ch.kit) {
      const alts = Array.isArray(item.alts) && item.alts.length ? item.alts : [item.id];
      const m0 = meta ? meta(item.id) : null;
      if (item.kind === "res") {
        const probes = (state && state.archaeology && state.archaeology.probes) || {};
        const have = Number(state && state.res && state.res[item.id]) || Number(probes[item.id]) || 0;
        const madeRes = wasMade(item.id);
        const met = have > 0 && madeRes;
        out.push({ key: item.id, name: item.label || (m0 && m0.name) || item.id, icon: (m0 && m0.icon) || "▫",
          have: have, need: 1, met: met,
          detail: (met ? "✓ " : "") + "持有 " + have + " · " + (madeRes ? "已造" : "未造") });
        continue;
      }
      const chosen = alts.find(id => fittedIds[id]) || alts.find(id => wasMade(id)) || alts[0];
      const def = Eq && Eq.byId ? Eq.byId(chosen) : null;
      const have = Number(state && state.equipment && state.equipment[chosen]) || 0;
      const fitted = !!fittedIds[chosen];
      const made = wasMade(chosen);
      const met = fitted && made;
      out.push({ key: chosen, name: item.label || (def && def.name) || chosen, icon: "🔧",
        have: have, need: 1, met: met,
        detail: (met ? "✓ " : "") + (fitted ? "已装" : "未装") + " · " + (made ? "已造" : "未造") + " · 仓 " + have });
    }
    return out;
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
          const have = Number(res[k]) || 0;
          out.push({ key: k, name: (m && m.name) || k, icon: (m && m.icon) || "", need: need, have: have, met: have >= need });
        }
      }
    }
    return out.concat(kitPartsOf(state, ch), boosterPartsOf(state, ch));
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
    const v = t ? t.valueOf(state, st.key) : 0;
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
      h += '<div class="qx-step' + (d ? " done" : s === cur ? " cur" : "") + '">'
        + '<span class="qx-ck">' + (d ? "✓" : s === cur ? "•" : "") + "</span><span>" + esc(display(state, s.label)) + "</span>"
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
        partsTitle = "需要制造并装配 · " + parts.length + " 项";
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
    const parts = String(ch && ch.path || "").split("→").map(x => x.trim()).filter(Boolean);
    if (ch && ch.id === "assembly" && cur && cur.target && cur.target.workbenchTab && parts.length) {
      parts[parts.length - 1] = cur.target.workbenchTab === "ship" ? "造船" : "部件";
    }
    return parts.join(" → ");
  }

  // 悬浮条中的简明操作路径：来源于任务数据中的 path 和当前未完成目标，避免维护第二套流程文案。
  function operationSteps(state, ch, tr) {
    const t = T();
    const cur = t && ch ? t.stepOf(ch, state) : null;
    const parts = String(ch ? pathForStep(ch, cur) : tr && tr.path || "").split("→").map(x => x.trim()).filter(Boolean);
    const out = [];
    if (parts.length) {
      out.push("打开「" + display(state, parts[0]) + "」页签");
      if (parts.length > 1) {
        const tail = parts.slice(1).map(x => "「" + display(state, x) + "」").join(" → ");
        if (parts[0].indexOf("星图") >= 0) out.push("从星图进入 " + tail);
        else if (parts[0].indexOf("舰基") >= 0) out.push("在舰基中依次打开 " + tail);
        else out.push("继续进入 " + tail);
      }
    }
    const goal = cur && cur.label || tr && tr.goal;
    const instructions = (ch && Array.isArray(ch.lines) ? ch.lines : []).filter(line => line && line.type === "ai" && line.text);
    if (cur && cur.guide) out.push(display(state, cur.guide));
    else if (instructions.length) out.push(display(state, instructions[instructions.length - 1].text));
    if (goal) out.push("完成当前目标：「" + display(state, goal) + "」");
    if (!out.length) out.push("打开任务页，查看当前目标和任务条件");
    return out;
  }

  function targetFor(state, ch) {
    const id = String(ch && ch.id || "");
    const t = T();
    const cur = t && ch ? t.stepOf(ch, state) : null;
    const key = cur && cur.key || "";
    if (id === "diplomacyRecruit") return "members:recruit";
    if (id === "diplomacyMission") return "factions:missions";
    if (id === "diplomacyBlueprint") return "factions:shop";
    if (id === "diplomacyFriendly") return "factions";
    if (id === "archSell") return "warehouse";
    if (id === "research") return "tech";
    if (id === "combatWeapon" || ((id === "combatDestroyer" || id === "archDestroyer" || id === "industryDestroyer") && /Kit$/.test(key))) return "fleet";
    if (id === "industrialAura") return "members";
    if (id === "combatDispatch" || id === "warp" || id === "survey") return "starmap";
    if (id === "mining" || id === "gas" || id === "planet" || id === "combatWave" || id === "combatDeathspace"
        || id === "archExplore" || id === "archBlueprint" || id === "industryOres" || id === "industryGases" || id === "logisticsRemote") return "system";
    const path = String(ch && ch.path || "");
    if (path.indexOf("科技") >= 0) return "tech";
    if (path.indexOf("仓库") >= 0) return "warehouse";
    if (path.indexOf("成员") >= 0) return "members";
    if (path.indexOf("势力") >= 0) return "factions";
    if (path.indexOf("星图") >= 0) return "starmap";
    if (path.indexOf("舰队") >= 0 && /装配/.test(path) && /Kit$/.test(key)) return "fleet";
    return "base";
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
      const ch = t.byId(arg) || t.current(state);
      if (!ch) { ctx.toast("新手训练已完成"); return true; }
      const target = targetFor(state, ch);
      // 前往星系类目标时，同样定位到母舰所在星系（否则停在上次查看的星系）。
      if (target === "system" && ctx.openSystem) ctx.openSystem(state.base && state.base.nodeId);
      else ctx.goto(target);
      ctx.toast("已定位到「" + ch.path + "」");
      return true;
    }
    return false;
  }

  return { html, renderFloat, handle, setCtx };
});
