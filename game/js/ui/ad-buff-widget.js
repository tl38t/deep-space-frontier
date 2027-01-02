// ================================================================
// 深空星疆 —— UI.AdBuff：脑突触加速弹窗（照 1 代 ad-buff-widget.js）
// ----------------------------------------------------------------
// 与 1 代的差异：
//   · 不做 Steam cerebralSlot 槽位（用户 2026-11-30 决策 6）；
//   · 不搬广告失败诊断面板（本作暂无真实广告位，决策 1）；
//   · 入口由 app.js 的 HUD 状态条触发（data-act="adbuff"），本文件只负责弹窗。
// ⚠️ 发奖只有一个时机：广告 onReward（isEnded===true）；本作无真广告时走 debug 模拟。
// ================================================================
(function () {
  "use strict";
  if (typeof window === "undefined") return;
  const NSK = window.NSK = window.NSK || {};
  NSK.UI = NSK.UI || {};

  let overlay = null;
  let tickTimer = null;

  function AB() { return (NSK.Engine && NSK.Engine.AdBuff) ? NSK.Engine.AdBuff : null; }
  function RA() { return (NSK.Engine && NSK.Engine.ResearchAd) ? NSK.Engine.ResearchAd : null; }
  function isAdFree(st) {
    const A = NSK.Engine && NSK.Engine.AdFree;
    return !!(A && A.isActive && A.isActive(st, window.Persistence && window.Persistence.deviceId));
  }

  // 本地调试 / 无真实广告位时走模拟（1 代 ad-buff-widget.js:15-23 同判据）
  function isDebugAd() {
    try {
      if (typeof location !== "undefined" && new URLSearchParams(location.search).get("debugAd") === "1") return true;
    } catch (e) { /* ignore */ }
    try {
      if (typeof localStorage !== "undefined" && localStorage.getItem("debugAd") === "1") return true;
    } catch (e) { /* ignore */ }
    return false;
  }

  // 真实广告是否可用：有 AdService 且 provider 已连到 taptap 且广告位已配置
  function realAdAvailable() {
    try {
      if (typeof window.getAdStatus !== "function") return false;
      const st = window.getAdStatus();
      return !!(st && st.mode === "taptap" && st.connected);
    } catch (e) { return false; }
  }

  function toast(msg) {
    try {
      if (NSK.UI && typeof NSK.UI.toast === "function") { NSK.UI.toast(msg); return; }
    } catch (e) { /* ignore */ }
    const el = document.getElementById("nsk-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(function () { el.classList.remove("show"); }, 2200);
  }

  function fmt(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    const p2 = (n) => (n < 10 ? "0" + n : String(n));
    return h > 0 ? (h + ":" + p2(m) + ":" + p2(ss)) : (p2(m) + ":" + p2(ss));
  }

  function durText(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    const arr = [];
    if (h) arr.push(h + " 小时");
    if (m) arr.push(m + " 分");
    if (ss || !arr.length) arr.push(ss + " 秒");
    return arr.join(" ");
  }

  function state() {
    // ⚠️ Persistence.state 在本作是**属性**（当前存档对象），不是函数。
    //   最早写成 `state()` 会在点开弹窗时抛 TypeError（2026-11-30 浏览器实挂验证抓到）。
    //   这里两种形态都兼容，防止将来改成 getter 函数。
    const P = (NSK.Core && NSK.Core.Persistence) ? NSK.Core.Persistence : null;
    if (!P) return null;
    return (typeof P.state === "function") ? P.state() : (P.state || null);
  }

  // ---------------- DOM ----------------
  function build() {
    close();
    overlay = document.createElement("div");
    overlay.setAttribute("data-adbuff-modal", "1");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(3,8,12,.78);display:flex;align-items:center;justify-content:center;z-index:3200;";
    const box = document.createElement("div");
    box.style.cssText = "position:relative;width:min(440px,92vw);max-height:86vh;overflow:auto;background:#0b141c;"
      + "border:1px solid #24414f;border-radius:10px;padding:16px 18px;color:#d3e2e8;"
      + "font:13px/1.65 system-ui,-apple-system,'Microsoft YaHei',sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.55);";
    box.id = "adbuff-box";
    overlay.appendChild(box);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
    render();
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(render, 1000);
  }

  function close() {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    if (overlay) { overlay.remove(); overlay = null; }
  }

  function render() {
    const box = document.getElementById("adbuff-box");
    if (!box) return;
    const st = state();
    const A = AB();
    if (!st || !A) { box.innerHTML = '<div style="padding:12px">系统未就绪</div>'; return; }
    const s = A.status(st);
    const ex = s.extractors;
    const hasAny = (ex.large + ex.small) > 0;
    const debugAd = isDebugAd();
    const hasRealAd = realAdAvailable();
    const adFree = isAdFree(st);
    const Free = NSK.Engine && NSK.Engine.AdFree;
    const freeUsage = adFree && Free && Free.usageOf ? Free.usageOf(st) : null;
    const freeLeft = freeUsage ? freeUsage.remaining : 0;
    const freeCapReached = !!(adFree && freeUsage && freeUsage.remaining <= 0);

    const stateLine = s.active
      ? ('生效中 <b style="color:#b79cf0">×' + A.MULTIPLIER + '</b> · 剩余 <b>' + fmt(s.remainingMs) + "</b>")
      : (s.paused ? ("已暂停（冻结剩余 " + fmt(s.remainingMs) + "）") : "未激活");

    let h = '';
    h += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">'
      + '<div style="font-size:15px;font-weight:700;color:#e8f4f8;">🧠 脑突触加速</div>'
      + '<div data-adact="close" style="cursor:pointer;color:#7e94a0;font-size:16px;">✕</div></div>';

    h += '<div style="font-size:12px;color:#9fb3be;line-height:1.7;margin-bottom:10px;">'
      + (adFree && !freeCapReached ? '免广授权可直接领取大型提取剂（30 分钟）；重复获得的宇宙奇珍自动转小型提取剂（5 分钟）。<br>'
        : adFree ? '今日 ' + ((freeUsage && freeUsage.limit) || (Free && Free.DAILY_FREE_LIMIT) || 130)
          + ' 次免广额度已用完；接入广告的平台仍可看广告领取。<br>'
        : '看完<b>联盟泛银河娱乐广播</b>可得大型提取剂（30 分钟）；重复获得的宇宙奇珍自动转小型提取剂（5 分钟）。<br>')
      + '注入后生效：<b>采矿 / 采气 / 冶炼效率、玩家战斗伤害、战斗技能经验、发明速度 ×' + A.MULTIPLIER + '</b>。'
      + "</div>";
    // 12-22 两个奖励各自的用途说明（同一份额度池，玩家常问「这俩有啥用」）
    h += '<div style="font-size:11px;color:#8b9daa;line-height:1.7;margin-bottom:10px;padding:8px 10px;background:#0e1a23;border:1px solid #1e3542;border-radius:8px;">'
      + '<div>📺 <b>脑突触加速</b>：' + (adFree && !freeCapReached ? '免广直接领取' : '看广告领取') + '提取剂，注入后限时 ×' + A.MULTIPLIER + ' 全效率 —— 赶工期、冲战斗收益时用。</div>'
      + '<div style="margin-top:4px;">🔬 <b>科研工时</b>：' + (adFree && !freeCapReached ? '免广直接领取' : '看广告直接领取') + ' +1 小时，存进工时可以抵扣开研耗时 —— 缺工时开研究时用。</div>'
      + '<div style="margin-top:4px;">两者共用每日 ' + s.dailyCap + ' 次奖励额度' + (adFree ? '；免广操作另共用每日 ' + Free.DAILY_FREE_LIMIT + ' 次总额度。' : '，看一次广告二选一。') + '</div>'
      + "</div>";

    h += '<div style="background:#0e1a23;border:1px solid #1e3542;border-radius:8px;padding:9px 11px;margin-bottom:9px;font-size:12px;">'
      + '<div>状态：' + stateLine + "</div>"
      + '<div style="color:#9fb3be;margin-top:3px;">库存：大型 ×' + ex.large + "（30 分） · 小型 ×" + ex.small + "（5 分）"
      + (hasAny ? ' · 合计 <b>' + durText(s.totalExtractorMs) + "</b>" : "") + "</div>"
      + '<div style="color:#8b9daa;margin-top:3px;">今日奖励额度 ' + s.dailyCount + "/" + s.dailyCap + " —— 与「科研工时」共用同一个池</div>"
      + (adFree && freeUsage ? '<div style="color:#8b9daa;margin-top:3px;">今日免广额度 ' + freeUsage.used + '/' + freeUsage.limit + ' · 剩余 ' + freeLeft + ' 次</div>' : '')
      + "</div>";

    // 按钮组
    h += '<div style="display:flex;flex-direction:column;gap:8px;">';
    h += '<button data-adact="inject" class="primary"' + (hasAny ? "" : " disabled") + ">💉 注入脑突触加速提取剂"
      + (hasAny ? "" : "（无库存）") + "</button>";
    const adActionsEnabled = s.canWatch;
    const adActionLimitText = freeCapReached ? "今日免广次数已用完"
      : (s.dailyCount >= s.dailyCap ? "今日额度已用完" : "间隔中");
    const freeAdLabel = adFree && freeCapReached ? "📺 看广告领取大型提取剂（今日免广已用完）"
      : adFree ? "📺 免广领取大型提取剂" : "📺 获取（收看联盟泛银河娱乐广播）";
    const freeResearchLabel = adFree && freeCapReached ? "🔬 看广告领取科研工时 +1 小时（今日免广已用完）"
      : adFree ? "🔬 免广领取科研工时 +1 小时" : "🔬 科研工时 +1 小时（消耗同份额度）";
    h += '<button data-adact="obtain"' + (adActionsEnabled ? "" : " disabled") + ">" + freeAdLabel
      + (adActionsEnabled ? "" : ("（" + adActionLimitText + "）")) + "</button>";
    h += '<button data-adact="research"' + (adActionsEnabled ? "" : " disabled") + ">" + freeResearchLabel
      + (adActionsEnabled ? "" : ("（" + adActionLimitText + "）")) + "</button>";
    if (s.active || s.paused) {
      h += '<button data-adact="' + (s.paused ? "resume" : "pause") + '" class="ghost">'
        + (s.paused ? "▶ 继续加速" : "⏸ 暂停加速") + "</button>";
    }
    h += "</div>";

    if (!adFree && !hasRealAd && !debugAd) {
      h += '<div style="margin-top:9px;font-size:11px;color:#7e94a0;line-height:1.6;">'
        + "当前环境未接入广告平台，观看入口暂不可用（不发奖）。"
        + "</div>";
    } else if (!adFree && debugAd) {
      h += '<div style="margin-top:9px;font-size:11px;color:#7e94a0;line-height:1.6;">'
        + "🧪 调试模式：广告按模拟处理（仍扣每日额度与 60 秒间隔）。"
        + "</div>";
    }
    box.innerHTML = h;
  }

  // ---------------- 操作 ----------------
  function doInject() {
    const st = state(), A = AB();
    if (!st || !A) return;
    const ms = A.totalExtractorMs(st);
    if (ms <= 0) { toast("没有可注入的提取剂"); return; }
    A.injectAll(st);
    toast("已注入提取剂，加速剩余 " + fmt(A.remainingMs(st)) + (A.isPaused(st) ? "（已暂停）" : ""));
    render();
  }

  function doObtain() {
    const st = state(), A = AB();
    if (!st || !A) return;
    if (!A.canUse(st)) { toast("今日额度已用完或间隔未到"); return; }
    const Free = NSK.Engine && NSK.Engine.AdFree;
    if (isAdFree(st) && (!Free || !Free.usageOf || Free.usageOf(st).remaining > 0)) {
      const r = A.grantLargeFromAd(st);
      if (r.ok && Free && Free.consumeUse) Free.consumeUse(st, "extractor");
      toast(r.ok ? "免广领取成功：大型脑突触加速提取剂 ×1" : "发放失败：额度不可用");
      render();
      return;
    }
    // 真广告可用时永远走真广告；否则仅 debugAd 显式开启才模拟，杜绝白送。
    if (!realAdAvailable()) {
      if (!isDebugAd()) { toast("当前环境未接入广告平台，暂不可领取"); render(); return; }
      const r = A.grantLargeFromAd(st);
      if (r.ok) toast("🧪 [调试] 获得大型脑突触加速提取剂 ×1（30 分钟）");
      else toast("发放失败：额度不可用");
      render();
      return;
    }
    if (typeof window.showRewardedAd !== "function") { toast("广播功能未就绪"); return; }
    window.showRewardedAd("rewarded_default", {
      onReward: function () {
        const r = A.grantLargeFromAd(st);
        if (r.ok) toast("获得大型脑突触加速提取剂 ×1（30 分钟）");
        else toast("发放失败：额度不可用");
        render();
      },
      onSkip: function () { toast("未看完广播，未获得提取剂"); },
      onError: function (err) {
        const d = (err && err.message) ? err.message : String(err || "");
        toast("广播加载失败" + (d ? "：" + d.slice(0, 60) : ""));
      }
    });
  }

  function doResearch() {
    const st = state(), R = RA();
    if (!st || !R) { toast("科研工时系统未就绪"); return; }
    if (!R.canWatch(st)) { toast("今日额度已用完或间隔未到"); render(); return; }
    const Free = NSK.Engine && NSK.Engine.AdFree;
    if (isAdFree(st) && (!Free || !Free.usageOf || Free.usageOf(st).remaining > 0)) {
      const r = R.grantDirect(st);
      if (r.ok && Free && Free.consumeUse) Free.consumeUse(st, "research-hours");
      toast(r.ok ? "免广领取成功：科研工时 +1 小时" : (r.reason === "quota" ? "今日额度已用完或间隔未到" : "科研工时发放失败"));
      render();
      return;
    }
    // 真广告可用时永远走真广告；否则仅 debugAd 显式开启才模拟，杜绝白送。
    if (!realAdAvailable()) {
      if (!isDebugAd()) { toast("当前环境未接入广告平台，暂不可领取"); render(); return; }
      const r = R.grantDirect(st);
      if (r.ok) toast("🧪 [调试] 科研工时 +1 小时（银行：" + durText((r.bankSeconds || 0) * 1000) + "）");
      else toast(r.reason === "quota" ? "今日额度已用完或间隔未到" : "发放失败：" + (r.reason || "unknown"));
      render();
      return;
    }
    // 真实广告：发奖只在 isEnded===true 的 onGranted 回调里（由 ad-service 保证）。
    R.watch(st, {
      onGranted: function () {
        toast("收看广播获得科研工时 +1 小时（今日剩余 " + R.dailyOf(st).remaining + " 次）");
        render();
      },
      onSkip: function () { toast("未看完广播，未获得科研工时"); render(); },
      onError: function (err) {
        const d = (err && err.message) ? err.message : String(err || "");
        toast("广播加载失败" + (d ? "：" + d.slice(0, 60) : ""));
        render();
      },
      onLimit: function (reason) {
        toast(reason === "daily-cap" ? "今日广播额度已用完" : "请稍后再试（间隔未到）");
        render();
      }
    });
  }

  function onAdAct(act) {
    const st = state(), A = AB();
    if (!st || !A) return;
    if (act === "close") { close(); return; }
    if (act === "inject") { doInject(); return; }
    if (act === "obtain") { doObtain(); return; }
    if (act === "research") { doResearch(); return; }
    if (act === "pause") { if (A.pause(st)) toast("脑突触加速已暂停（不消耗时间、不享增益）"); render(); return; }
    if (act === "resume") { if (A.resume(st)) toast("脑突触加速已继续"); render(); return; }
  }

  // 事件委托（弹窗内容每秒重绘，不能绑在按钮上）
  document.addEventListener("click", function (e) {
    if (!overlay) return;
    const t = e.target && e.target.closest ? e.target.closest("[data-adact]") : null;
    if (!t || !overlay.contains(t)) return;
    if (t.disabled) return;
    onAdAct(t.getAttribute("data-adact"));
  });

  NSK.UI.AdBuff = { open: build, close: close, isDebugAd: isDebugAd, realAdAvailable: realAdAvailable };
})();
