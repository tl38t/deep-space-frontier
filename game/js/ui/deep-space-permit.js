// 0.0 开拓许可页面，与低安许可共用任务页。
(function (root) {
  "use strict";
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = n => Math.floor(Number(n) || 0).toLocaleString("zh-CN");
  const lines = [
    ["编制审查", "采矿、采气、考古、制造各有一项达到 Lv60，并有两名不同团员的激光、炮台或导弹任一技能达到 Lv60。"],
    ["资源与工业", "制造大型气云采集器，提交三阶及以上矿石和气体各 1,000 单位。"],
    ["考古认证", "在低安（0.4～0.3）遗址成功解析 100 次，或获得任意一枚考古宇宙奇珍。"],
    ["战斗认证", "通关一次 0.0（DED 6/10），或在 0.0 累计清剿据点 30 波。"],
    ["许可签发", "缴纳 3,000,000 星币，开放 0.0 星域。"],
  ];
  function html(state) {
    const E = typeof window !== "undefined" && window.NSK && window.NSK.Engine;
    const P = E && E.DeepSpacePermit;
    if (!P) return "";
    const v = P.view(state);
    let h = '<section class="fp-page" aria-label="0.0 开拓许可"><article class="fp-card">'
      + '<header class="fp-card-head"><div><h3>0.0 开拓许可</h3></div><span class="tag ' + (v.unlocked ? "good" : v.accepted || (v.lowsecOpen && v.rep >= v.target) ? "warn" : "") + '">'
      + (v.unlocked ? "许可已签发" : v.accepted ? "评估进行中" : "尚未接取") + '</span></header>'
      + '<p>联邦拓殖公社在低安许可之后，继续审核进入 0.0 星域所需的人员、勘测、工业和战斗能力。</p>';
    if (!v.accepted) {
      h += '<div class="fp-row"><span>接取条件</span><b>联邦拓殖公社声望 · 崇敬</b></div>'
        + '<div class="fp-progress"><i style="width:' + Math.max(0, Math.min(100, v.rep / Math.max(1, v.target) * 100)).toFixed(1) + '%"></i></div>'
        + '<div class="fp-row fp-muted"><span>当前声望 ' + num(v.rep) + '</span><span>需要 ' + num(v.target) + '</span></div>'
        + '<div class="fp-preview-list">' + lines.map((x, i) => '<div><b>0' + (i + 1) + '</b><span><strong>' + x[0] + '</strong><small>' + x[1] + '</small></span></div>').join("") + '</div>'
        + (!v.lowsecOpen ? '<div class="fp-reward">请先完成低安拓荒许可。</div>' : v.rep < v.target
          ? '<div class="fp-reward">声望达到崇敬后可接取。</div>'
          : '<button class="primary" type="button" data-act="deepPermit:accept">接取 0.0 开拓许可</button>');
    } else {
      const progress = [];
      progress[0] = '专业覆盖 ' + v.professions.filter(x => x.level >= v.skillLevel).length + ' / 4 · '
        + v.professions.map(x => esc(x.name) + (x.level ? '（' + esc(x.member) + ' Lv' + num(x.level) + '）' : '（未达标）')).join(' · ')
        + '<br>作战团员 ' + v.fighters.length + ' / 2' + (v.fighters.length ? ' · ' + v.fighters.map(x => esc(x.name) + ' Lv' + num(x.level)).join(' · ') : '');
      progress[1] = '高阶矿石 ' + num(v.ores) + ' / ' + num(v.materialTarget) + ' · 高阶气体 ' + num(v.gases) + ' / ' + num(v.materialTarget)
        + '<br>大型气云采集器 ' + (v.equipmentMade ? '已制造' : '待制造')
        + '<br>可交付诺瓦矿、重锆岩、极星矿，以及氢同位素、高纯富勒烯、聚合气体或超纯聚合气体。'
        + (v.step === 2 ? '<br><button class="sm primary" type="button" data-act="deepPermit:industry"' + (!v.equipmentMade || v.ores < v.materialTarget || v.gases < v.materialTarget ? " disabled" : "") + '>提交矿石与气体</button>' : "");
      progress[2] = '低安（0.4～0.3）考古成功 ' + num(v.archSuccess) + ' / ' + num(v.archTarget) + ' 次'
        + '<br>考古宇宙奇珍 ' + (v.archWonder ? '已获得' : '未获得') + ' · 满足任一条件即可。';
      progress[3] = v.band4Clear ? '已记录 0.0 死亡空间通关。' : '0.0 普通据点清剿 ' + v.waves + ' / ' + v.waveTarget + ' 波。高档节点（-0.2～-0.1）可出现 0.0 据点。';
      progress[4] = '当前星币 ' + num(v.credits) + ' / ' + num(v.fee)
        + (v.step === 5 ? '<br><button class="sm primary" type="button" data-act="deepPermit:pay"' + (v.credits < v.fee ? " disabled" : "") + '>缴费并签发许可</button>' : "");
      h += '<div class="fp-chain-head"><b>许可审查 · ' + (v.unlocked ? '5 / 5 完成' : '第 ' + v.step + ' / 5 项') + '</b><span>顺序完成</span></div><div class="fp-objectives">';
      lines.forEach((line, i) => {
        const done = v.unlocked || v.step > i + 1, current = v.step === i + 1 && !v.unlocked;
        h += '<article class="fp-task ' + (done ? "done" : current ? "cur" : "wait") + '"><div class="fp-objective' + (done ? " done" : current ? " cur" : "") + '">'
          + '<span class="fp-check">' + (done ? '✓' : '0' + (i + 1)) + '</span><span><b>' + line[0] + '</b><small>' + line[1] + '</small></span><strong>' + (done ? '已完成' : current ? '进行中' : '待前置') + '</strong></div>'
          + (current ? '<div class="fp-task-detail">' + progress[i] + '</div>' : '') + '</article>';
      });
      h += '</div>' + (v.unlocked ? '<div class="fp-issued"><b>0.0 开拓许可已签发</b><span>0.0 星域航路现已开放。</span></div>' : '');
    }
    return h + '</article></section>';
  }
  root.NSK = root.NSK || {}; root.NSK.UI = root.NSK.UI || {};
  root.NSK.UI.DeepSpacePermit = { html };
})(typeof window !== "undefined" ? window : this);
