/* 深空星疆 · 舰队卡片漂浮动效弹窗（NSK.UI.FleetFx）
 * 方案 B（2026-12-17 定稿）：
 *   - 舰队卡片列表只显示静态海报 poster.webp（0 个 WebGL 上下文、0 次 GPU 采样）；
 *   - 点击卡片头部缩略图 → 打开本弹窗，按需挂载 1 个 NSK.UI.ShipFx 实例（同屏最多 1 个上下文）；
 *   - 关闭弹窗（✕ / 点遮罩 / Esc）立即 destroy()，回落为 0 上下文。
 * 弹窗挂在 document.body 上，不受 app.js 每秒 renderView() 重写 #nsk-view 影响。
 *
 * 接口：
 *   NSK.UI.FleetFx.open({ uid, shipId, name, alias, sub })  // name 舰名；alias 舰种名（自定义名时）；sub 副标题
 *   NSK.UI.FleetFx.close()      // 关闭并归还焦点
 *   NSK.UI.FleetFx.isOpen()
 *   NSK.UI.FleetFx.getState()   // { open, uid, fx }（验收抓手，不参与 UI）
 */
(function () {
  "use strict";

  const root = window.NSK = window.NSK || {};
  root.UI = root.UI || {};

  const HINT_DEFAULT = "移动指针倾斜视角 · 点击舰体触发护盾受击";
  let active = null;   // { uid, mask, el, fx, returnFocus, oldOverflow, onKey }

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;";
    });
  }

  function close(restoreFocus) {
    if (!active) return false;
    const s = active;
    active = null;
    try { if (s.fx) s.fx.destroy(); } catch (e) { /* ignore */ }
    if (s.onKey) document.removeEventListener("keydown", s.onKey);
    if (s.mask.parentNode) s.mask.parentNode.removeChild(s.mask);
    document.body.style.overflow = s.oldOverflow;
    if (restoreFocus !== false) {
      let target = s.returnFocus;
      if (!(target && target.isConnected) || target === document.body) {
        // 有些浏览器点按钮不聚焦（activeElement=body），或 1Hz 重绘已把原按钮换掉：
        // 按舰船 uid 找回同一张卡的缩略图按钮
        try {
          const safe = String(s.uid || "").replace(/["\\]/g, "\\$&");
          target = safe ? document.querySelector('[data-fleet-fx="' + safe + '"]') : null;
        } catch (e) { target = null; }
      }
      if (target && typeof target.focus === "function") {
        try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
    }
    return true;
  }

  function open(info) {
    if (!info) return false;
    const SFX = root.UI.ShipFx;
    const assets = (SFX && SFX.assetsFor) ? SFX.assetsFor(info.shipId) : null;
    if (!assets) return false;
    close(false);

    const name = String(info.name || "舰船");
    const sub = [info.alias, info.sub].filter(Boolean).map(String).join(" · ");

    const mask = document.createElement("div");
    mask.className = "wh-detail-mask fleet-fx-mask";
    mask.innerHTML = '<section class="wh-detail fleet-fx" role="dialog" aria-modal="true" aria-labelledby="fxm-title" tabindex="-1">'
      + '<button type="button" class="whd-x" data-fxclose="1" title="关闭" aria-label="关闭舰船动效">✕</button>'
      + '<header class="fxm-head"><span class="fxm-kicker">SHIP VISUAL · 深空漂浮动效</span>'
      + '<h3 id="fxm-title">' + escHtml(name) + (sub ? ' <small>' + escHtml(sub) + '</small>' : '') + '</h3></header>'
      + '<div class="fxm-stage" data-fxm-stage>'
      + '<img class="fxm-poster" data-fxm-poster alt="" draggable="false" width="960" height="540" hidden>'
      + '</div>'
      + '<footer class="fxm-foot"><span class="fxm-tag" data-fxm-tag>漂浮动效</span>'
      + '<span class="fxm-note" data-fxm-note>正在加载舰船贴图…</span></footer>'
      + '</section>';

    const el = mask.querySelector(".fleet-fx");
    const stage = mask.querySelector("[data-fxm-stage]");
    if(info.paint)stage.dataset.paint=info.paint;
    const tag = mask.querySelector("[data-fxm-tag]");
    const note = mask.querySelector("[data-fxm-note]");
    const poster = mask.querySelector("[data-fxm-poster]");

    const session = {
      uid: info.uid || "",
      mask: mask,
      el: el,
      fx: null,
      onKey: null,
      returnFocus: document.activeElement,
      oldOverflow: document.body.style.overflow
    };
    active = session;
    document.body.appendChild(mask);
    document.body.style.overflow = "hidden";

    function setTag(text, warn) {
      tag.textContent = text;
      tag.classList.toggle("warn", !!warn);
    }
    // ShipFx 模块缺失 / 挂载异常时的兜底：只显示静态海报（仍为 0 个 WebGL 上下文）
    function showStatic(reason) {
      try { if (session.fx) session.fx.destroy(); } catch (e) { /* ignore */ }
      session.fx = null;
      poster.hidden = false;
      poster.src = assets.poster;
      setTag("静态海报", true);
      note.textContent = reason || "动效不可用，已显示静态海报。";
    }

    // 按素材风格选渲染模块：laser=ShipFx / missile=ShipFxMissile / cannon=ShipFxCannon
    const FX = assets.style === "missile" ? root.UI.ShipFxMissile
      : (assets.style === "cannon" ? root.UI.ShipFxCannon : SFX);
    if (!FX || typeof FX.mount !== "function") {
      showStatic("动效模块未加载，已显示静态海报。");
    } else {
      try {
        session.fx = FX.mount(stage, Object.assign({}, assets.fxOptions, {
          mode: info.paint||info.unlocked?"attack":"float",
          paint:info.paint||0,
          ...(info.paint?{cycle:{charge:.62,fire:1.06,recover:.54}}:{}),
          working: info.working,
          commandState: info.commandState,
          exploreProgress: info.exploreProgress,
          onCommandMode(title, hint) {
            if (active !== session) return;
            setTag(title, false);
            note.textContent = hint;
          },
          onIndustrialMode(mode, working) {
            if (active !== session) return;
            const cruise = mode === "cruise";
            setTag(cruise ? "巡航" : assets.label + (working ? "中" : "预览"), false);
            note.textContent = working ? "点击舰体强化作业特效" :
              cruise ? "点击舰体预览" + assets.label : "点击舰体返回巡航";
          },
          pointerTilt: true,
          tapShieldHit: true,
          // 弹窗舞台很宽（约 792px CSS 宽）：封顶 1.5× 已足够清晰，避免 2× 下逐片元 13 次采样开销翻倍
          maxDpr: 1.5,
          mobileMaxDpr: 1.5,
          onReady: function () {
            if (active !== session) return;
            setTag("漂浮动效", false);
            note.textContent = HINT_DEFAULT;
          },
          onFallback: function (why) {
            if (active !== session) return;
            setTag("降级 · 静态舰体", true);
            if (assets.style === "industrial") { note.textContent = "当前设备显示静态舰体"; return; }
            note.textContent = "WebGL 不可用（" + (why || "unavailable") + "）：舰体以静态图兜底，护盾 / 尾焰由 2D 层继续绘制，点击舰体仍可触发护盾受击。";
          }
        }));
        // 挂载瞬间弹窗刚进 DOM，量一次尺寸；下一帧再补一次（whPop 入场位移结束 / 字体回流后）
        session.fx.resize();
        requestAnimationFrame(function () {
          if (active === session && session.fx) session.fx.resize();
        });
      } catch (e) {
        showStatic("动效初始化失败，已显示静态海报。");
      }
    }

    if(info.paint||info.unlocked){
      const controls=document.createElement("div");
      controls.className="tw-paint-controls";
      const label=document.createElement("strong");
      label.textContent=(info.preview?"试穿 · ":"涂装 · ")+root.UI.TowerPaint.names[info.paint||0];
      controls.append(label);
      function add(text,fn){
        const b=document.createElement("button");
        b.type="button";b.textContent=text;b.onclick=fn;controls.append(b);
      }
      add("试射",()=>session.fx?.fire?.());
      add("护盾受击",()=>session.fx?.hit?.());
      if(info.setPaint&&info.paints?.length){
        for(const n of [0,...info.paints]){
          if(n!==info.paint)add(n?root.UI.TowerPaint.names[n]:"恢复原厂",()=>info.setPaint(n));
        }
      }
      el.append(controls);
    }
    session.onKey = function (ev) {
      if (active !== session) return;
      if (ev.key === "Escape" || ev.key === "Esc") {
        ev.preventDefault();
        close(true);
        return;
      }
      if (ev.key === "Tab") {
        // 涂装操作和关闭按钮一同参与键盘导航。
        ev.preventDefault();
        const buttons=Array.from(el.querySelectorAll("button:not(:disabled)"));
        buttons[(buttons.indexOf(document.activeElement)+(ev.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
      }
    };
    document.addEventListener("keydown", session.onKey);

    mask.addEventListener("click", function (ev) {
      // 点关闭按钮 / 点遮罩关闭；点弹窗内容（含舰体画布）不关
      if (ev.target.closest("[data-fxclose]") || !ev.target.closest(".fleet-fx")) close(true);
    });

    const closeBtn = el.querySelector("[data-fxclose]");
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (e) { closeBtn.focus(); }
    }
    return true;
  }

  root.UI.FleetFx = {
    open: open,
    close: function () { return close(true); },
    isOpen: function () { return !!active; },
    getState: function () {
      return {
        open: !!active,
        uid: active ? active.uid : null,
        fx: (active && active.fx) ? active.fx.getState() : null
      };
    }
  };
})();
