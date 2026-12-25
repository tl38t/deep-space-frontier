// 分离现实时间与游戏进度时间。租借、兑换码、每日额度和招募自然刷新仍由 Date.now() 计时。
(function (root) {
  "use strict";
  function build() { return root.NSK && root.NSK.Build ? root.NSK.Build : null; }
  function speed() {
    const n = Number(build() && build().gameSpeed);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }
  function realNow() { return Date.now(); }
  function now(state, wallNow) {
    const wall = Number.isFinite(wallNow) ? wallNow : realNow();
    if (!state) return wall;
    const anchor = Number.isFinite(Number(state.lastSeen)) ? Number(state.lastSeen) : wall;
    const base = Number.isFinite(Number(state.gameClock)) ? Number(state.gameClock) : anchor;
    return base + Math.max(0, wall - anchor) * speed();
  }
  function checkpoint(state, wallNow, gameNow) {
    if (!state) return 0;
    const wall = Number.isFinite(wallNow) ? wallNow : realNow();
    const game = Number.isFinite(gameNow) ? gameNow : now(state, wall);
    state.gameClock = game;
    state.lastSeen = wall;
    return game;
  }
  const api = Object.freeze({ speed, realNow, now, checkpoint });
  root.NSK = root.NSK || {};
  root.NSK.Engine = root.NSK.Engine || {};
  root.NSK.Engine.GameTime = api;
})(window);
