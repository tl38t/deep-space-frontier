(function () {
  "use strict";

  const root = window.NSK = window.NSK || {};
  root.UI = root.UI || {};

  const SHIP_ASSET = {
    src: "assets/ships/concepts/destroyer-v5-space-angled.png?v=1",
    alt: "驱逐舰 V5 侧前方 3/4 参考舰影",
  };
  let active = null;

  function close() {
    if (!active) return;
    const session = active;
    active = null;
    if (session.onKey) session.modal.removeEventListener("keydown", session.onKey);
    session.modal.remove();
    document.body.style.overflow = session.oldOverflow;
    if (session.returnFocus && session.returnFocus.isConnected) session.returnFocus.focus();
  }

  function open() {
    close();
    const modal = document.createElement("div");
    modal.className = "shipview-mask";
    modal.innerHTML = '<section class="shipview-dialog" role="dialog" aria-modal="true" aria-labelledby="shipview-title" tabindex="-1">'
      + '<header class="shipview-head"><div class="shipview-titleblock"><span class="shipview-kicker">DESTROYER / V5 SPACE DRIFT</span>'
      + '<h2 id="shipview-title">驱逐舰 · 深空漂浮</h2></div>'
      + '<button class="shipview-close" type="button" aria-label="关闭舰船预览">×</button></header>'
      + '<div class="shipview-stage" aria-label="驱逐舰 V5 在星空中漂浮">'
      + '<div class="shipview-stars" aria-hidden="true"></div>'
      + '<div class="shipview-ship"><span class="shipview-flare shipview-flare-top" aria-hidden="true"></span>'
      + '<span class="shipview-flare shipview-flare-bottom" aria-hidden="true"></span>'
      + '<img src="' + SHIP_ASSET.src + '" alt="' + SHIP_ASSET.alt + '" draggable="false"></div>'
      + '<div class="shipview-id" aria-hidden="true"><span>DESTROYER / REF</span><b>V5</b></div>'
      + '<div class="shipview-status" role="status">失重漂浮 · 姿态稳定</div></div></section>';

    const session = {
      modal: modal,
      status: modal.querySelector(".shipview-status"),
      returnFocus: document.activeElement,
      oldOverflow: document.body.style.overflow,
    };
    active = session;
    document.body.appendChild(modal);
    document.body.style.overflow = "hidden";

    const shipImage = modal.querySelector(".shipview-ship img");
    shipImage.addEventListener("error", function () {
      session.status.classList.add("error");
      session.status.textContent = "舰影资源未能读取，请刷新游戏";
    });
    modal.querySelector(".shipview-close").addEventListener("click", close);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) close();
    });
    session.onKey = function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const items = Array.from(modal.querySelectorAll("button:not([disabled])"));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    modal.addEventListener("keydown", session.onKey);

    modal.querySelector(".shipview-close").focus();
  }

  root.UI.ShipPreview = { open: open, close: close };
})();
