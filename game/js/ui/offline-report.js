// 深空星疆 —— UI.OfflineReport：离线归来结算报告弹窗（2026-12-22）
// 照 1 代 offline.js:showOfflineToast + shell-render.js:openRewardResultModal 结构，
// 视觉用本作 wi-card 语言；数据来自 Settle.settle 返回的 report（库存快照 diff + stats 增量）。
// 零耦合：只依赖注入的 helpers，不直接读 state。
(function () {
  "use strict";
  if (typeof window === "undefined") return;
  const NSK = window.NSK = window.NSK || {};
  NSK.UI = NSK.UI || {};

  let backdrop = null;

  const GAIN_LABEL = {
    mining: "⛏ 采矿", gas: "☁ 气云", smelt: "🔥 冶炼",
    industry: "⚙ 生产批次", equip: "🔧 装备 / 部件", probe: "🔎 考古探针", ammo: "🔫 弹药",
    fuel: "⛽ 燃料", study: "🧬 发明研究", combat: "⚔ 战斗", deathspace: "💀 死亡空间",
  };
  // 采矿/采气/冶炼是连续产出，按净增资源「类」计；其余按作业「次」计。
  const GAIN_UNIT = { mining: "类", gas: "类", smelt: "类" };
  const STOP_LABEL = {
    hull: "舰体结构被打穿，已撤离返港", ammo: "弹药耗尽，战斗停止",
    recall: "由指挥官召回返港", "密钥见底出本": "通行密钥见底，已自动出本",
    "弹药耗尽出本": "弹药耗尽，已出本", "舰体重创出本": "舰体重创，已出本",
    "燃料不足": "燃料不足，已停火", "no-weapons": "未安装战斗武器",
  };

  function fmtDur(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    if (h > 0) return h + " 小时 " + m + " 分";
    if (m > 0) return m + " 分 " + ss + " 秒";
    return ss + " 秒";
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  function close() {
    if (!backdrop) return;
    backdrop.remove();
    backdrop = null;
    document.removeEventListener("keydown", onKey);
  }
  function onKey(ev) { if (ev && ev.key === "Escape") close(); }

  function itemHtml(x, h, sign) {
    const meta = h.resMeta ? h.resMeta(x.key) : null;
    const name = (meta && meta.name) ? meta.name : x.key;
    // 2026-12-22：有 webp 图标的资源（矿石/矿材/行星产物等）改用 <img class="res-img">，emoji 仅作回退。
    const icon = (meta && meta.img)
      ? '<img class="res-img" src="' + esc(meta.img) + '" alt="' + esc(name) + '" draggable="false">'
      : ((meta && meta.icon) ? meta.icon : "•");
    const qty = Number(x.qty) || 0;
    return '<div class="or-item" title="' + esc(name) + '">'
      + '<div class="or-ic2">' + icon + '</div>'
      + '<div><div class="or-nm">' + esc(name) + '</div>'
      + '<div class="or-qty">' + sign + esc(h.fmt ? h.fmt(qty) : qty) + '</div></div></div>';
  }

  function open(report, h) {
    if (!report) return;
    close();
    h = h || {};
    const gains = Object.keys(GAIN_LABEL)
      .filter(k => (report.gains && report.gains[k] || 0) > 0)
      .map(k => '<span class="or-gain">' + GAIN_LABEL[k] + " +" + report.gains[k] + " " + (GAIN_UNIT[k] || "次") + "</span>");
    const c = report.combat || {};
    const combatCells = [
      ["清剿波次", c.waves || 0], ["击坠", c.kills || 0], ["据点肃清", c.clears || 0],
      ["死亡空间全通", c.dsClears || 0], ["被击败", c.defeats || 0], ["最高波次", c.maxWave || 0],
    ].map(x => '<div class="orc-cell"><div class="k">' + x[0] + '</div><div class="v' + (x[0] === "被击败" && x[1] > 0 ? " bad" : '') + '">' + esc(x[1]) + '</div></div>').join("");
    const hasCombat = Object.keys(c).length > 0;
    const stop = c.stopReason ? (STOP_LABEL[c.stopReason] || ("结算状态：" + c.stopReason)) : "离线时间耗尽（正常结算）";
    const warn = (c.defeats || 0) > 0 || !!(c.stopReason && c.stopReason !== "time" && c.stopReason !== "time-pending");
    const gained = (report.gained || []).slice().sort((a, b) => b.qty - a.qty);
    const consumed = (report.consumed || []).slice().sort((a, b) => b.qty - a.qty);

    backdrop = document.createElement("div");
    backdrop.className = "or-mask";
    backdrop.innerHTML = '<div class="or-card" role="dialog" aria-modal="true">'
      + '<button class="or-x" data-orclose="1" title="关闭">✕</button>'
      + '<div class="or-head"><div class="or-ic">⏳</div><div>'
      + '<div class="or-title">离线结算完成</div>'
      + '<div class="or-sub">离线 <b>' + esc(fmtDur(report.seconds)) + '</b>，已自动结算：'
      + (gains.length ? gains.join(" · ") : "无新增作业")
      + ' —— 获得 ' + gained.length + ' 类 · 消耗 ' + consumed.length + ' 类</div></div></div>'
      + (report.capped ? '<div class="or-cap">⏱ 离线结算封顶 12 小时：本次实际离线 '
          + esc(fmtDur(report.rawSeconds)) + '，超出部分不计入。</div>' : '')
      + (hasCombat ? '<div class="or-sec"><div class="or-sec-t">⚔ 离线战斗</div>'
          + '<div class="orc' + (warn ? " warn" : "") + '"><div class="orc-head">战斗汇总</div>'
          + '<div class="orc-grid">' + combatCells + '</div>'
          + '<div class="orc-note' + (warn ? " warn" : "") + '">结算说明：' + esc(stop) + '</div></div></div>' : '')
      + '<div class="or-sec"><div class="or-sec-t">📥 获得（' + gained.length + '）</div>'
      + (gained.length ? '<div class="or-grid">' + gained.map(x => itemHtml(x, h, "+")).join("") + '</div>'
          : '<div class="or-empty">本次离线没有新增物品</div>') + '</div>'
      + '<div class="or-sec"><div class="or-sec-t">📤 消耗 / 损失（' + consumed.length + '）</div>'
      + (consumed.length ? '<div class="or-grid or-consumed">' + consumed.map(x => itemHtml(x, h, "−")).join("") + '</div>'
          : '<div class="or-empty">本次离线没有消耗</div>') + '</div>'
      + '<div class="or-foot"><button class="or-btn" data-orclose="1">收下</button></div>'
      + '</div>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", ev => {
      if (ev.target === backdrop || ev.target.closest("[data-orclose]")) close();
    });
    document.addEventListener("keydown", onKey);
  }

  NSK.UI.OfflineReport = { open: open, close: close };
})();
