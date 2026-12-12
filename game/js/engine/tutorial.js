// ================================================================
// 深空星疆 —— Engine.Tutorial：新手引导任务运行时（零 DOM 依赖）
// ----------------------------------------------------------------
// 状态：state.tutorial = {
//   v:1, progress:{ore,operator,smelt,base,collect,component,ship},
//   done:[chapterId], active:chapterId|null, chat:{chapterId:[line]},
//   badge:bool, track:bool
// }
//   · 挂在 state 上随存档走；ensure 幂等补字段，不升 STATE_VERSION。
//   · 完成判定唯一出口 = record(state,key,amount) → sync(state)，
//     全部由真实游戏事件调用（采矿结算 / 驻舱指派 / 冶炼出仓 / 行星部署收取 / 部件出仓 / 造船入库）。
//
// 对外 API：
//   ensure(state) / chapters() / byId(id)
//   record(state,key,amount)  -> { changed, completed:[{id,title,next}] }
//   note(state,key,text)      聊天右侧回执（同 key 连续事件合并，防刷屏）
//   chatOf(state,id) / current(state) / track(state)
//   markBadgeRead(state) / hasBadge(state) / toggleTrack(state) / reset(state)
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Tutorial = mod;   // 命名子键，禁 flat assign
  }
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const BOOL_KEYS = { operator: true, base: true, collect: true, component: true, ship: true };
  const NUM_KEYS = { ore: true, smelt: true };

  function data() {
    const w = (typeof window !== "undefined") ? window : null;
    return (w && w.NSK && w.NSK.Data && w.NSK.Data.Tutorial) || null;
  }
  function chapters() {
    const d = data();
    return (d && Array.isArray(d.chapters)) ? d.chapters : [];
  }
  function byId(id) {
    if (!id) return null;
    const list = chapters();
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  function ensure(state) {
    if (!state || typeof state !== "object") return null;
    if (!state.tutorial || typeof state.tutorial !== "object") {
      state.tutorial = { v: 1, progress: {}, done: [], active: null, chat: {}, badge: false, track: true };
    }
    const t = state.tutorial;
    if (!t.progress || typeof t.progress !== "object") t.progress = {};
    if (!Array.isArray(t.done)) t.done = [];
    if (!t.chat || typeof t.chat !== "object") t.chat = {};
    if (t.active === undefined) t.active = null;
    if (typeof t.badge !== "boolean") t.badge = false;
    if (typeof t.track !== "boolean") t.track = true;
    for (const k in NUM_KEYS) {
      const v = Number(t.progress[k]);
      t.progress[k] = (isFinite(v) && v > 0) ? v : 0;
    }
    for (const k in BOOL_KEYS) t.progress[k] = t.progress[k] === true;
    return t;
  }

  // 步骤上限唯一出口：按 key 找到它所属 step 的 max（一个 key 只属一个 step）。
  // 用于把进度读值/写入钳在 max 内——满 10/10 后不再往上加；老存档里已存超的值读出即钳住。
  function capOf(key) {
    const list = chapters();
    for (let i = 0; i < list.length; i++) {
      const steps = list[i].steps || [];
      for (let j = 0; j < steps.length; j++) {
        if (steps[j] && steps[j].key === key) return Number(steps[j].max || 1);
      }
    }
    return Infinity;  // 无 step 定义的 key 不钳
  }
  function valueOf(state, key) {
    const t = ensure(state);
    if (!t) return 0;
    if (BOOL_KEYS[key]) return t.progress[key] ? 1 : 0;
    return Math.min(capOf(key), Number(t.progress[key]) || 0);
  }
  // 组件 id 唯一真源 = Data.Recipes.COMPONENT[].out，不另抄一份键表
  function isComponentId(id) {
    if (!id) return false;
    const w = (typeof window !== "undefined") ? window : null;
    const R = (w && w.NSK && w.NSK.Data && w.NSK.Data.Recipes) || null;
    const list = (R && Array.isArray(R.COMPONENT)) ? R.COMPONENT : [];
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].out === id) return true;
    return false;
  }
  function chapterDone(state, ch) {
    const t = ensure(state);
    return !!(t && ch && t.done.indexOf(ch.id) >= 0);
  }
  function stepOf(ch, state) {
    if (!ch || !Array.isArray(ch.steps)) return null;
    for (let i = 0; i < ch.steps.length; i++) {
      const st = ch.steps[i];
      if (valueOf(state, st.key) < Number(st.max || 1)) return st;
    }
    return null;
  }
  function chapterMet(state, ch) {
    return !stepOf(ch, state);
  }

  function chatOf(state, chapterId) {
    const t = ensure(state);
    const ch = byId(chapterId);
    if (!t || !ch) return [];
    if (!Array.isArray(t.chat[ch.id])) {
      t.chat[ch.id] = (ch.lines || []).map(x => ({ type: x.type, text: x.text }));
    }
    return t.chat[ch.id];
  }

  function current(state) {
    const list = chapters();
    for (let i = 0; i < list.length; i++) {
      if (!chapterDone(state, list[i])) return list[i];
    }
    return null;
  }

  // 章节完成：追加原文完成台词 + 一条系统解锁提示（系统提示不是用户文案，仅 UI 提示）
  function markDone(state, ch, out) {
    const t = ensure(state);
    if (!t || chapterDone(state, ch)) return;
    const idx = chapters().indexOf(ch);
    t.done.push(ch.id);
    const a = chatOf(state, ch.id);
    (ch.doneLines || []).forEach(x => a.push({ type: x.type, text: x.text }));
    const nx = chapters()[idx + 1] || null;
    a.push({
      type: "sys",
      text: nx ? ("✓ 拓殖第 " + (idx + 1) + " 步完成 · 解锁「" + nx.title + "」")
               : "✓ 初级拓殖培训全部完成",
    });
    t.active = nx ? nx.id : null;
    t.badge = true;
    out.push({ id: ch.id, title: ch.title, next: nx ? nx.id : null });
  }

  // 唯一的完成判定出口：按依赖顺序推进，可一次跨多章（离线批量结算时不会卡住）
  function sync(state) {
    const out = [];
    const t = ensure(state);
    if (!t) return { changed: false, completed: out };
    const before = t.done.length;
    for (let i = 0; i < chapters().length; i++) {
      const ch = chapters()[i];
      if (chapterDone(state, ch)) continue;
      if (!chapterMet(state, ch)) break;
      markDone(state, ch, out);
    }
    return { changed: t.done.length !== before, completed: out };
  }

  function record(state, key, amount) {
    const t = ensure(state);
    if (!t || !(key in t.progress)) return { changed: false, completed: [] };
    if (BOOL_KEYS[key]) t.progress[key] = true;
    else {
      const n = Math.max(0, Number(amount) || 0);
      if (n <= 0) return { changed: false, completed: [] };
      // 封顶到该 step 的 max：满了就停在 10/10，不再往上加（否则 UI 会显示 12/10）。
      t.progress[key] = Math.min(capOf(key), (Number(t.progress[key]) || 0) + n);
    }
    return sync(state);
  }

  // 右侧事件回执：按 key 回写它所属章节（不是当前 active，避免越章串台），
  // 同 key 连续事件只更新最后一条，避免采集每秒刷屏。
  function note(state, key, text) {
    const t = ensure(state);
    if (!t) return;
    let owner = null;
    const list = chapters();
    for (let i = 0; i < list.length && !owner; i++) {
      const steps = list[i].steps || [];
      for (let j = 0; j < steps.length; j++) if (steps[j].key === key) { owner = list[i]; break; }
    }
    if (!owner || chapterDone(state, owner)) return;
    const a = chatOf(state, owner.id);
    const last = a[a.length - 1];
    if (last && last.type === "event" && last.key === key) last.text = text;
    else a.push({ type: "event", key: key, text: String(text || "") });
  }

  function track(state) {
    const t = ensure(state);
    const ch = current(state);
    const chapterCount = chapters().length;
    if (!t || !ch) return { allDone: true, doneCount: chapterCount, total: chapterCount, track: !!(t && t.track) };
    const st = stepOf(ch, state);
    const list = ch.steps || [];
    const got = list.reduce((a, s) => a + Math.min(Number(s.max || 1), valueOf(state, s.key)), 0);
    const max = list.reduce((a, s) => a + Number(s.max || 1), 0);
    return {
      allDone: false, chapter: ch, title: ch.title, id: ch.id,
      goal: st ? st.label : "已完成", value: valueOf(state, st ? st.key : ""), max: st ? Number(st.max || 1) : 1,
      got: got, total: max, path: ch.path || "", doneCount: t.done.length, chapterCount: chapterCount,
      track: t.track,
    };
  }

  function markBadgeRead(state) { const t = ensure(state); if (t) t.badge = false; }
  function hasBadge(state) { const t = ensure(state); return !!(t && t.badge); }
  function toggleTrack(state) { const t = ensure(state); if (!t) return false; t.track = !t.track; return t.track; }

  function reset(state) {
    const t = ensure(state);
    if (!t) return;
    const keepTrack = t.track;
    state.tutorial = { v: 1, progress: {}, done: [], active: null, chat: {}, badge: false, track: keepTrack };
    const first = chapters()[0];
    if (first) state.tutorial.active = first.id;
  }

  return {
    ensure, chapters, byId, chapterDone, stepOf, chapterMet, chatOf, current, isComponentId,
    record, sync, note, track, valueOf,
    markBadgeRead, hasBadge, toggleTrack, reset,
  };
});
