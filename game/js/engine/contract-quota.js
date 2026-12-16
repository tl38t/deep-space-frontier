(function (engine) {
  "use strict";
  // 北京日号 0 是周四，日号 4 为首个周一。所有势力共用两本独立的接取记录。
  function period(kind, day) {
    if (kind === "special") return day;
    if (kind === "strategic") return Math.floor((day - 4) / 7);
    throw new Error("未知委托类型");
  }
  function inspect(state, kind, at = Date.now()) {
    if (!Number.isFinite(at)) throw new Error("无效委托时间");
    const day = Math.floor((at + 28800000) / 86400000);
    const book = state.contractQuota ??= { day };
    book.day = Math.max(book.day ?? day, day);
    const slot = book[kind] ??= { used: null, active: null };
    const current = period(kind, book.day);
    return { day: book.day, period: current, active: slot.active,
      available: !slot.active && (slot.used == null || slot.used < current) };
  }
  function take(state, kind, at, id, expectedPeriod) {
    const v = inspect(state, kind, at);
    if (!id || !v.available || v.period !== expectedPeriod) return false;
    state.contractQuota[kind] = { used: v.period, active: id };
    return true;
  }
  function finish(state, kind, id) {
    const slot = state.contractQuota?.[kind];
    if (!id || slot?.active !== id) return false;
    slot.active = null; // 只释放在途位置，保留接取周期
    return true;
  }
  engine.ContractQuota = { inspect, take, finish };
})(window.NSK.Engine);
