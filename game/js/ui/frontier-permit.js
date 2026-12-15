// ================================================================
// 深空星疆 —— UI.FrontierPermit：拓荒许可四阶段任务链
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.UI = window.NSK.UI || {};
    window.NSK.UI.FrontierPermit = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.UI = root.NSK.UI || {};
    root.NSK.UI.FrontierPermit = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function esc(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  }
  function number(value) { return Math.floor(Number(value) || 0).toLocaleString("zh-CN"); }

  function html(state) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const P = E && E.FrontierPermit;
    if (!P || !P.view) return '<div class="panel"><div class="dim">拓荒许可系统尚未加载。</div></div>';
    const v = P.view(state);
    const ratio = Math.max(0, Math.min(100, v.rep / Math.max(1, v.friendlyAt) * 100));
    const status = v.unlocked ? "许可已签发" : v.accepted ? "任务链进行中" : v.friendly ? "可接取" : "声望未达标";
    const statusClass = v.unlocked ? "good" : v.friendly ? "warn" : "";
    const lines = [
      ["01", "专业团员评估", "采矿、采气、考古、制造各有一项 Lv40；同一团员具备多项可逐项满足"],
      ["02", "Band 2 实战认证", "通关一次边境 Band 2（DED 3/10）死亡空间"],
      ["03", "采集增幅剂验收", "缴纳采矿类 50 瓶与采气类 50 瓶，合计 100 瓶"],
      ["04", "许可审查费", "缴纳 500,000 星币，签发低安通行许可"],
    ];
    let body = '<section class="fp-page" aria-label="拓荒许可">'
      + '<article class="fp-card"><header class="fp-card-head"><div><small>FRONTIER CLEARANCE</small><h3>拓荒许可评估</h3></div>'
      + '<span class="tag ' + statusClass + '">' + status + '</span></header>'
      + '<p>联邦拓殖公社按顺序核验舰队专业能力、边境作战履历、采集制造产能与许可资金。</p>'
      + '<div class="fp-scope"><b>许可范围</b><span>低安星域 · 安等 0.4–0.3</span><small>'
      + (state.deepSpacePermit && state.deepSpacePermit.unlocked ? "0.0 开拓许可也已签发。" : "0.0 星域需要另行取得开拓许可。") + '</small></div>'
      + '</article>';

    if (!v.accepted && !v.unlocked) {
      body += '<article class="fp-card fp-gate"><div class="fp-row"><span>接取条件</span><b>联邦拓殖公社声望 · 友善</b></div>'
        + '<div class="fp-progress"><i style="width:' + ratio.toFixed(1) + '%"></i></div>'
        + '<div class="fp-row fp-muted"><span>当前声望 ' + number(v.rep) + '</span><span>需要 ' + number(v.friendlyAt) + '</span></div>'
        + '<div class="fp-preview-list">' + lines.map(x => '<div><b>' + x[0] + '</b><span><strong>' + x[1] + '</strong><small>' + x[2] + '</small></span></div>').join("") + '</div>'
        + (v.friendly
          ? '<button class="primary" type="button" data-act="frontierPermit:accept">接取拓荒许可任务链</button>'
          : '<div class="fp-reward">达到友善后，可在此接取四项连续评估。</div>')
        + '</article>';
    } else {
      const stateFor = step => v.unlocked || v.currentStep > step ? "done" : v.currentStep === step ? "cur" : "wait";
      const labelFor = step => stateFor(step) === "done" ? "已完成" : stateFor(step) === "cur" ? "进行中" : "待前置";
      const row = (step, title, detail, progress) => {
        const cls = stateFor(step);
        return '<article class="fp-task ' + cls + '"><div class="fp-objective' + (cls === "done" ? " done" : cls === "cur" ? " cur" : "") + '">'
          + '<span class="fp-check">' + (cls === "done" ? "✓" : lines[step - 1][0]) + '</span>'
          + '<span><b>' + title + '</b><small>' + detail + '</small></span>'
          + '<strong>' + labelFor(step) + '</strong></div>'
          + (progress ? '<div class="fp-task-detail">' + progress + '</div>' : '')
          + '</article>';
      };
      const professionalSkills = v.professionalSkills || [];
      const crewProgress = '专业覆盖 ' + professionalSkills.length + ' / ' + v.professionalSkillCount + '：'
        + Object.keys({ mining: "采矿", gas: "采气", archaeology: "考古", manufacture: "制造" }).map(key => {
          const entry = professionalSkills.find(x => x.key === key);
          return (entry ? '✓ ' + esc(entry.skill) + '（' + esc(entry.member) + ' Lv' + number(entry.level) + '）' : '○ ' + ({ mining: "采矿", gas: "采气", archaeology: "考古", manufacture: "制造" })[key]);
        }).join(' · ');
      let dsProgress = v.band2Cleared
        ? '已记录 Band 2 / DED 3/10 通关。'
        : '任意势力的边境 Band 2 / DED 3/10 均可。对应据点精英/首领各有 5% 概率掉钥匙；进入还需驻扎战斗团员。默认保留 1 把，通常需备 2 把。';
      const boosterProgress = '库存：采矿类 ' + number(v.miningBoosters) + ' / ' + v.boosterEach
        + ' · 采气类 ' + number(v.gasBoosters) + ' / ' + v.boosterEach
        + '<br><small>品质不限；纳米采掘润滑剂 / 富矿共振催化剂计入采矿类，气云流变剂 / 富勒烯成核剂计入采气类。</small>'
        + (v.currentStep === 3 ? '<br><button class="sm primary" type="button" data-act="frontierPermit:deliverBoosters"'
          + (v.miningBoosters < v.boosterEach || v.gasBoosters < v.boosterEach ? ' disabled' : '')
          + '>缴纳 100 瓶并进入下一项</button>' : '');
      const feeProgress = '当前星币 ' + number(v.credits) + ' / ' + number(v.licenseFee) + ' · 缴纳后开放低安'
        + (v.currentStep === 4 ? '<br><button class="sm primary" type="button" data-act="frontierPermit:payFee"'
          + (v.credits < v.licenseFee ? ' disabled' : '')
          + '>缴纳 500,000 星币并签发许可</button>' : '');
      body += '<article class="fp-card fp-chain"><div class="fp-chain-head"><b>许可审查 · ' + (v.unlocked ? '4 / 4 完成' : '第 ' + v.currentStep + ' / 4 项') + '</b>'
        + '<span>顺序完成，进度自动保存</span></div><div class="fp-objectives">'
        + row(1, lines[0][1], lines[0][2], crewProgress)
        + row(2, lines[1][1], lines[1][2], dsProgress)
        + row(3, lines[2][1], lines[2][2], boosterProgress)
        + row(4, lines[3][1], lines[3][2], feeProgress)
        + '</div>'
        + (v.unlocked ? '<div class="fp-issued"><b>低安通行许可已签发</b><span>低安星域现已开放。'
          + (state.deepSpacePermit && state.deepSpacePermit.unlocked ? '0.0 星域也已开放。' : '0.0 星域需要另行取得开拓许可。') + '</span></div>' : '')
        + '</article>';
    }
    body += '</section>';
    return body;
  }

  return { html };
});
