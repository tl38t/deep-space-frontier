/* ============================================================================
 * ShipFX —— 舰船 2.5D 动效渲染模块（从 t1_3d.html 样机拆出）
 * 无外部依赖（不依赖 three.js / Tailwind）；WebGL1 只画舰体，2D canvas 只画
 * 护盾 / 尾焰 / 激光，两层都是透明底，背景由宿主页面自己提供。
 *
 * 用法：
 *   var fx = NSK.UI.ShipFx.mount(containerEl, {
 *     color: "assets/ships/t1-frigate/color.jpg",
 *     maps:  "assets/ships/t1-frigate/maps.png",
 *     fallback: "assets/ships/t1-frigate/fallback.png",
 *     mode: "float",          // 详情页漂浮  |  "attack" 战斗页（待命，等 fire() 触发）
 *     pointerTilt: true,      // 桌面鼠标移动 → 视角倾斜
 *     tapShieldHit: true,     // 点击/轻点 → 护盾受击涟漪
 *     onPhase: fn, onStats: fn, onFallback: fn, onReady: fn
 *   });
 *   fx.fire();      // 战斗页：触发一轮 1.18s 齐射（蓄能→齐射→收束），不循环
 *   fx.hit();       // 触发一次护盾受击
 *   fx.setActive(false); // 切页/关窗时停 rAF（保持最后一帧）
 *   fx.destroy();   // 关闭弹窗时释放 rAF / 监听 / WebGL 上下文
 *
 * container 需要是定位元素（position: relative/absolute），模块会铺满它。
 * 每艘新船只换配置：color / maps / fallback 贴图 + hardpoints / fireDir / shieldCenter /
 * shieldRadius / bowGlowCenter / bob（可走 assetsFor(shipId).fxOptions 或手动传入）；渲染器代码不动。
 * ========================================================================== */
(function () {
  "use strict";

  var root = window.NSK = window.NSK || {};
  root.UI = root.UI || {};

  var TAU = Math.PI * 2;
  var TEX_ASPECT = 16 / 9;

  var DEFAULTS = {
    mode: "float",                 // "float" 漂浮 | "attack" 战斗待机（由 fire() 驱动）
    color: "",
    maps: "",
    fallback: "",
    // —— 单舰硬编码参数（按 T1 图抠出；新船重标这里）——
    hardpoints: {
      prongLeft: { x: 0.288, y: 0.708 },
      prongRight: { x: 0.318, y: 0.738 },
      bowSlot: { x: 0.305, y: 0.720 },
      nozzle: { x: 0.662, y: 0.362 }
    },
    shieldCenter: { x: 0.495, y: 0.502 },
    // 2026-12-18：护盾椭圆半径（相对舞台高度 h）与悬浮起伏改为逐船几何，随素材登记在 ASSET_GEOMETRY，缺省 = T1 值
    shieldRadius: { rx: 0.460, ry: 0.335 },
    bob: { xFreq: 1.75, xAmp: 0.0055, yFreq: 2.55, yAmp: 0.0125 },
    bowGlowCenter: { x: 0.420, y: 0.655 },
    fireDir: { x: -0.837, y: 0.547 },
    // —— 交互开关 ——
    pointerTilt: true,
    tapShieldHit: true,
    // —— 画质 / 性能 ——
    maxDpr: 2,
    mobileMaxDpr: 1.5,
    // —— 动效参数（与样机默认值一致）——
    settings: {
      parallax: 0.55,
      tilt: 0.62,
      shield: 0.95,
      laser: 1.0,
      light: 0.85,
      speed: 0.85
    },
    // —— 攻击节拍（秒）——
    cycle: { charge: 0.26, fire: 0.52, recover: 0.40 },
    // —— 回调 ——
    onPhase: null,
    onStats: null,
    onFallback: null,
    onReady: null
  };

  var VS_SRC = [
    "attribute vec2 aPos;",
    "varying vec2 vUv;",
    "void main() {",
    "  vUv = aPos * 0.5 + 0.5;",
    "  vUv.y = 1.0 - vUv.y;",
    "  gl_Position = vec4(aPos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FS_SRC = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#else",
    "precision mediump float;",
    "#endif",
    "varying vec2 vUv;",
    "uniform sampler2D uColorTex;",
    "uniform sampler2D uMapsTex;",
    "uniform vec2 uView;",
    "uniform vec2 uBob;",
    "uniform vec2 uBowGlow;",
    "uniform float uTime;",
    "uniform float uParallax;",
    "uniform float uTilt;",
    "uniform float uLight;",
    "uniform float uSpeed;",
    "uniform float uFlash;",
    "uniform float uAspect;",
    "",
    "void main() {",
    "  float texAspect = 16.0 / 9.0;",
    "  vec2 centered = vUv - 0.5;",
    "  float roll = uView.x * 0.045 * uTilt;",
    "  float pitch = uView.y * 0.038 * uTilt;",
    "  float cr = cos(roll);",
    "  float sr = sin(roll);",
    "",
    "  // 在等比例正方形空间内做旋转与轻微透视，杜绝拉伸与剪切",
    "  vec2 p = centered - uBob;",
    "  p.x *= uAspect;",
    "  float persp = 1.0 + p.x * (uView.x * 0.032 * uTilt) + p.y * (uView.y * 0.038 * uTilt);",
    "  p /= persp;",
    "  vec2 rotP = vec2(p.x * cr - p.y * sr, (p.x * sr + p.y * cr) / (1.0 - abs(pitch) * 0.22));",
    "  rotP.x /= texAspect;",
    "  vec2 baseUv = rotP * 1.02 + 0.5;",
    "",
    "  if (baseUv.x < 0.0 || baseUv.x > 1.0 || baseUv.y < 0.0 || baseUv.y > 1.0) {",
    "    discard;",
    "  }",
    "",
    "  // 2.5D 深度视差（4 次采样里有 3 次在这里）",
    "  vec2 parallaxVec = vec2(uView.x / texAspect, uView.y) * (0.016 * uParallax);",
    "  vec2 uv = baseUv;",
    "  for (int i = 0; i < 3; i++) {",
    "    float d = texture2D(uMapsTex, clamp(uv, 0.0, 1.0)).r;",
    "    uv = baseUv - parallaxVec * (d - 0.35);",
    "  }",
    "",
    "  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {",
    "    discard;",
    "  }",
    "",
    "  vec4 baseColor = texture2D(uColorTex, uv);",
    "  vec4 maps = texture2D(uMapsTex, uv);",
    "  float metallicMask = maps.g;",
    "  float thrusterMask = maps.b;",
    "  float alpha = maps.a;",
    "",
    "  if (alpha < 0.015) {",
    "    discard;",
    "  }",
    "",
    "  // 实时法线计算（通道图 R 深度 + 彩图亮度求梯度）",
    "  vec2 texel = vec2(1.0 / 960.0, 1.0 / 540.0) * 1.8;",
    "  float dL = texture2D(uMapsTex, uv - vec2(texel.x, 0.0)).r;",
    "  float dR = texture2D(uMapsTex, uv + vec2(texel.x, 0.0)).r;",
    "  float dU = texture2D(uMapsTex, uv - vec2(0.0, texel.y)).r;",
    "  float dD = texture2D(uMapsTex, uv + vec2(0.0, texel.y)).r;",
    "",
    "  float lL = dot(texture2D(uColorTex, uv - vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));",
    "  float lR = dot(texture2D(uColorTex, uv + vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));",
    "  float lU = dot(texture2D(uColorTex, uv - vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));",
    "  float lD = dot(texture2D(uColorTex, uv + vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));",
    "",
    "  float gx = (dR - dL) * 4.2 + (lR - lL) * 1.25;",
    "  float gy = (dD - dU) * 4.2 + (lD - lU) * 1.25;",
    "  vec3 N = normalize(vec3(-gx, -gy, 0.42));",
    "",
    "  // 动态金属光照 + 扫光",
    "  vec3 lightDir = normalize(vec3(",
    "    cos(uTime * 1.35) * 0.85 + uView.x * 0.75,",
    "    sin(uTime * 1.35) * 0.45 - 0.35 + uView.y * 0.55,",
    "    0.78",
    "  ));",
    "  float ndotl = max(dot(N, lightDir), 0.0);",
    "  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));",
    "  float spec = pow(max(dot(N, halfVec), 0.0), 22.0) * metallicMask * uLight;",
    "",
    "  float sweepPos = fract(uTime * 0.38) * 1.8 - 0.4;",
    "  float diag = uv.x * 0.82 - uv.y * 0.42 + 0.28;",
    "  float sweepBand = exp(-pow((diag - sweepPos) / 0.085, 2.0)) * metallicMask * (0.35 + 0.65 * ndotl) * uLight;",
    "",
    "  vec3 col = baseColor.rgb;",
    "  float diffuseMod = mix(1.0, 0.84 + 0.32 * ndotl, clamp(uLight * 0.85, 0.0, 1.0));",
    "  col *= mix(1.0, diffuseMod, metallicMask);",
    "  col += vec3(0.28, 0.42, 0.56) * spec * 0.85;",
    "  col += vec3(0.16, 0.30, 0.44) * sweepBand * 0.65;",
    "",
    "  // 开火时舰艏装甲被炮火打亮（按单舰配置的 uBowGlow）",
    "  float bowDist = length((uv - uBowGlow) * vec2(1.15, 1.3));",
    "  float bowGlow = exp(-bowDist * 4.5) * metallicMask * uFlash;",
    "  col += vec3(0.32, 0.78, 1.0) * bowGlow * 1.05;",
    "",
    "  // 尾部推进器与能量环高频脉冲",
    "  float flicker = 0.24 * sin(uTime * 22.0) + 0.14 * cos(uTime * 35.0 + 1.2) + 0.22;",
    "  float thrustFx = thrusterMask * max(0.0, flicker) * (0.45 + 1.05 * uSpeed);",
    "  col += vec3(0.20, 0.68, 1.0) * thrustFx;",
    "",
    "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);",
    "}"
  ].join("\n");

  function copySettings(src) {
    return {
      parallax: src.parallax,
      tilt: src.tilt,
      shield: src.shield,
      laser: src.laser,
      light: src.light,
      speed: src.speed
    };
  }

  function mergeOptions(options) {
    var o = options || {};
    var out = {};
    for (var k in DEFAULTS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) out[k] = DEFAULTS[k];
    }
    for (var k2 in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k2)) continue;
      if (k2 === "settings" || k2 === "hardpoints" || k2 === "cycle" || k2 === "shieldRadius" || k2 === "bob") {
        out[k2] = {};
        var base = DEFAULTS[k2];
        for (var b in base) out[k2][b] = base[b];
        for (var s in o[k2]) {
          if (Object.prototype.hasOwnProperty.call(o[k2], s)) out[k2][s] = o[k2][s];
        }
      } else {
        out[k2] = o[k2];
      }
    }
    return out;
  }

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh) || "shader compile failed";
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  }

  function mount(container, options) {
    if (!container || !container.appendChild) throw new Error("ShipFx.mount 需要一个容器元素");
    if (!options || !options.color || !options.maps) throw new Error("ShipFx.mount 需要 color 与 maps 贴图地址");

    var opt = mergeOptions(options);
    var cfg = {
      hardpoints: opt.hardpoints,
      shieldCenter: opt.shieldCenter,
      shieldRadius: opt.shieldRadius,
      bob: opt.bob,
      bowGlowCenter: opt.bowGlowCenter,
      fireDir: opt.fireDir
    };
    var fireAngleScreen = Math.atan2(cfg.fireDir.y, cfg.fireDir.x);
    var vxDir = -cfg.fireDir.x;
    var vyDir = -cfg.fireDir.y;

    // ---- DOM：两层透明 canvas + 一张静态降级图 ----
    var host = document.createElement("div");
    host.className = "shipfx-root";
    host.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:1;";
    host.dataset.state = "loading";

    var glCanvas = document.createElement("canvas");
    glCanvas.className = "shipfx-gl";
    glCanvas.setAttribute("aria-hidden", "true");
    glCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;";

    var fxCanvas = document.createElement("canvas");
    fxCanvas.className = "shipfx-fx";
    fxCanvas.setAttribute("aria-hidden", "true");
    fxCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:2;pointer-events:none;";

    var fbImg = document.createElement("img");
    fbImg.className = "shipfx-fallback";
    fbImg.alt = "";
    fbImg.draggable = false;
    fbImg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:1;opacity:0;pointer-events:none;transition:opacity .25s ease;";
    var fallbackSrc = opt.fallback || opt.color;
    fbImg.src = fallbackSrc;

    host.appendChild(fbImg);
    host.appendChild(glCanvas);
    host.appendChild(fxCanvas);
    container.appendChild(host);

    var fxCtx = fxCanvas.getContext("2d");

    // ---- 状态 ----
    var S = {
      time: 0.4,
      firing: false,
      fireStartT: 0,
      shieldHitTime: -10,
      pointerX: 0,
      pointerY: 0,
      pointerActive: false,
      smoothX: 0,
      smoothY: 0,
      settings: copySettings(opt.settings),
      kin: { bobX: 0, bobY: 0, roll: 0, pitch: 0, combat: null },
      phase: "cruise",
      reportedPhase: "",
      dpr: 1,
      userActive: true
    };

    var cycleT1 = opt.cycle.charge;
    var cycleT2 = opt.cycle.charge + opt.cycle.fire;
    var cycleTotal = opt.cycle.charge + opt.cycle.fire + opt.cycle.recover;

    var sparks = [];
    function resetSparks() {
      sparks = [];
      for (var i = 0; i < 30; i++) {
        sparks.push({
          p: Math.random(),
          sx: cfg.hardpoints.nozzle.x + (Math.random() - 0.5) * 0.032,
          sy: cfg.hardpoints.nozzle.y + (Math.random() - 0.5) * 0.032,
          spread: (Math.random() - 0.5) * 0.025,
          dist: 0.09 + Math.random() * 0.16,
          speed: 0.9 + Math.random() * 1.1,
          bright: 0.5 + Math.random() * 0.5
        });
      }
    }
    resetSparks();

    // ---- WebGL 资源 ----
    var gl = null;
    var program = null;
    var glReady = false;
    // WebGL 不可用时，2D 特效层（护盾/尾焰/激光）仍保留：静态舰体 + 动态护盾
    var layerOnly = false;
    var destroyed = false;
    var uniforms = {};
    var colorImg = null;
    var mapsImg = null;
    var fallbackReason = "";

    // ---- 循环 / 可见性 ----
    var rafId = 0;
    var lastTs = 0;
    var inView = true;
    var visible = !document.hidden;
    var stats = { frames: 0, t: 0 };
    var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

    function motionReduced() {
      return !!(mq && mq.matches);
    }

    function activeNow() {
      return S.firing || (S.time - S.shieldHitTime) < 1.25;
    }

    function shouldRun() {
      if (destroyed || !(glReady || layerOnly) || !visible || !inView || S.userActive === false) return false;
      if (motionReduced() && !activeNow()) return false;
      return true;
    }

    function emitPhase(phase, combat) {
      if (S.reportedPhase === phase) return;
      S.reportedPhase = phase;
      if (typeof opt.onPhase === "function") {
        try { opt.onPhase(phase, combat || null); } catch (e) { /* 回调异常不影响渲染 */ }
      }
    }

    function computeCombat() {
      var active = -1;
      if (S.firing) active = S.time - S.fireStartT;
      if (active < 0 || active >= cycleTotal) {
        return { phase: "cruise", charge: 0, fireLeft: 0, fireRight: 0, fireCore: 0, recoil: 0, flash: 0 };
      }
      if (active < cycleT1) {
        var u = active / cycleT1;
        return {
          phase: "charge",
          charge: Math.sin(u * Math.PI * 0.5),
          fireLeft: 0,
          fireRight: 0,
          fireCore: 0,
          recoil: -u * 0.28,
          flash: u * 0.24
        };
      }
      if (active < cycleT2) {
        var u2 = (active - cycleT1) / (cycleT2 - cycleT1);
        var env = Math.min(1, u2 * 10.0) * (1.0 - Math.pow(Math.max(0, u2 - 0.74) / 0.26, 2));
        var pulseL = 0.78 + 0.22 * Math.sin(S.time * 68.0);
        var pulseR = 0.78 + 0.22 * Math.cos(S.time * 68.0 + 0.9);
        var coreEnv = Math.min(1, Math.max(0, (u2 - 0.06) * 9.0)) * (1.0 - Math.pow(Math.max(0, u2 - 0.70) / 0.30, 2));
        var kick = Math.exp(-u2 * 6.0) * Math.sin(Math.min(1, u2 * 12) * Math.PI * 0.5) * 1.25;
        return {
          phase: "firing",
          charge: 0.75 * (1 - u2 * 0.35),
          fireLeft: Math.max(0, env * pulseL),
          fireRight: Math.max(0, env * pulseR),
          fireCore: Math.max(0, coreEnv * (0.9 + 0.1 * Math.sin(S.time * 92.0))),
          recoil: kick,
          flash: Math.max(0, env * 0.92)
        };
      }
      var u3 = Math.min(1, (active - cycleT2) / opt.cycle.recover);
      var fade = 1 - u3;
      return {
        phase: "recover",
        charge: 0.18 * fade * fade,
        fireLeft: 0,
        fireRight: 0,
        fireCore: 0,
        recoil: 0.16 * fade * fade,
        flash: 0.12 * fade * fade
      };
    }

    // 与顶点/片元变换完全一致的 2D 投影辅助（护盾 & 激光锁在舰体上）
    function transformShipUV(ux, uy, w, h, bobX, bobY, roll, pitch, viewX, viewY) {
      var aspect = Math.max(0.5, w / Math.max(1, h));
      var rx = ((ux - 0.5) * TEX_ASPECT) / 1.02;
      var ry = (uy - 0.5) / 1.02;
      var pScaleY = 1.0 - Math.abs(pitch) * 0.22;
      var sy = ry * pScaleY;
      var cr = Math.cos(roll);
      var sr = Math.sin(roll);
      var px = rx * cr + sy * sr;
      var py = -rx * sr + sy * cr;
      var tilt = S.settings.tilt;
      var k1 = viewX * 0.032 * tilt;
      var k2 = viewY * 0.038 * tilt;
      var denom = Math.max(0.65, 1.0 - px * k1 - py * k2);
      var fx = (px / denom) / aspect + bobX + 0.5;
      var fy = (py / denom) + bobY + 0.5;
      return { x: fx * w, y: fy * h };
    }

    function drawThrusterPlume(ctx, nozzle, scaleRef, combat) {
      if (S.settings.speed <= 0.01) return;
      var flicker = 0.85 + 0.15 * Math.sin(S.time * 24.0) + 0.10 * Math.cos(S.time * 39.0);
      var boost = S.settings.speed * (1.0 + combat.recoil * 0.25) * flicker;
      var len = 72 * scaleRef * (0.45 + 0.72 * boost);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(nozzle.x, nozzle.y);
      ctx.rotate(Math.atan2(vyDir, vxDir));

      var grad = ctx.createRadialGradient(0, 0, 2 * scaleRef, len * 0.35, 0, len);
      grad.addColorStop(0.0, "rgba(224, 248, 255, " + Math.min(0.9, 0.58 * boost).toFixed(4) + ")");
      grad.addColorStop(0.28, "rgba(56, 205, 255, " + Math.min(0.75, 0.42 * boost).toFixed(4) + ")");
      grad.addColorStop(0.68, "rgba(14, 165, 233, " + Math.min(0.35, 0.16 * boost).toFixed(4) + ")");
      grad.addColorStop(1.0, "rgba(14, 165, 233, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(len * 0.32, 0, len * 0.72, 22 * scaleRef * (0.7 + 0.3 * boost), 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawHexShield(ctx, center, rx, ry, angleRad, strength, combat, hitAge, w) {
      if (strength <= 0.01) return;

      var combatBoost = combat.charge * 0.26 + Math.max(combat.fireLeft, combat.fireRight) * 0.30;
      var hitBoost = hitAge >= 0 && hitAge < 1.2 ? Math.exp(-hitAge * 3.0) : 0;
      var breathe = 0.76 + 0.24 * Math.sin(S.time * 2.8);
      var baseAlpha = Math.min(1, (0.44 + 0.20 * breathe + combatBoost * 0.34 + hitBoost * 0.50) * strength);

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(angleRad);

      // 0. 外层柔光光晕
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.scale(1, ry / rx);
      var outerGlow = ctx.createRadialGradient(0, 0, rx * 0.78, 0, 0, rx * 1.14);
      outerGlow.addColorStop(0.0, "rgba(56, 189, 248, 0)");
      outerGlow.addColorStop(0.62, "rgba(56, 189, 248, " + (0.22 * baseAlpha).toFixed(4) + ")");
      outerGlow.addColorStop(1.0, "rgba(14, 165, 233, 0)");
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(0, 0, rx * 1.14, 0, TAU);
      ctx.fill();
      ctx.restore();

      // 裁切至全船椭球区域
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
      ctx.clip();

      // 1. 菲涅尔内部体光
      ctx.save();
      ctx.scale(1, ry / rx);
      var bodyGrad = ctx.createRadialGradient(-rx * 0.08, -rx * 0.06, rx * 0.16, 0, 0, rx * 1.01);
      bodyGrad.addColorStop(0.0, "rgba(14, 165, 233, 0.02)");
      bodyGrad.addColorStop(0.54, "rgba(14, 165, 233, " + (0.11 * baseAlpha).toFixed(4) + ")");
      bodyGrad.addColorStop(0.84, "rgba(56, 189, 248, " + (0.32 * baseAlpha).toFixed(4) + ")");
      bodyGrad.addColorStop(1.0, "rgba(186, 244, 255, " + (0.58 * baseAlpha).toFixed(4) + ")");
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(-rx * 1.1, -rx * 1.1, rx * 2.2, rx * 2.2);
      ctx.restore();

      // 2. 全船 3D 弧面六边形蜂窝网格（19 × 13 循环，圆外跳过）
      var hexR = Math.max(12, rx * 0.125);
      var stepX = hexR * 1.5;
      var stepY = hexR * Math.sqrt(3);
      ctx.lineWidth = Math.max(1.3, w * 0.00145);

      var scanX = ((S.time * 0.56) % 2.2 - 1.1) * rx * 1.15;

      for (var col = -9; col <= 9; col++) {
        for (var row = -6; row <= 6; row++) {
          var hx = col * stepX;
          var hy = row * stepY + (Math.abs(col) % 2 ? stepY * 0.5 : 0);
          var nx = hx / rx;
          var ny = hy / ry;
          var r2 = nx * nx + ny * ny;
          if (r2 > 0.99) continue;

          var rimFactor = 0.24 + 0.76 * Math.pow(r2, 0.65);
          var dirBias = 0.78 + 0.22 * Math.max(-1, Math.min(1, nx));
          var scanGlow = Math.exp(-Math.pow((hx - scanX) / (rx * 0.18), 2));
          var hitGlow = hitBoost * Math.exp(-Math.pow(Math.sqrt(r2) - (hitAge * 1.15), 2) * 14.0);

          var cellAlpha = (0.50 * rimFactor + 0.55 * scanGlow + 0.80 * hitGlow) * dirBias * baseAlpha;
          if (cellAlpha < 0.035) continue;

          if (scanGlow > 0.42 || hitGlow > 0.2) {
            ctx.strokeStyle = "rgba(186, 230, 253, " + Math.min(0.92, cellAlpha).toFixed(4) + ")";
          } else {
            ctx.strokeStyle = "rgba(56, 189, 248, " + Math.min(0.76, cellAlpha).toFixed(4) + ")";
          }

          ctx.beginPath();
          for (var k = 0; k < 6; k++) {
            var ang = (k * Math.PI) / 3;
            var vx1 = hx + Math.cos(ang) * hexR * 0.92;
            var vy1 = hy + Math.sin(ang) * hexR * 0.92;
            var vr2 = (vx1 / rx) * (vx1 / rx) + (vy1 / ry) * (vy1 / ry);
            var curve = 1.0 - vr2 * 0.10;
            if (k === 0) ctx.moveTo(vx1 * curve, vy1 * curve);
            else ctx.lineTo(vx1 * curve, vy1 * curve);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }

      // 3. 动态能量扫光弧带
      var waveGrad = ctx.createLinearGradient(scanX - rx * 0.20, 0, scanX + rx * 0.20, 0);
      waveGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      waveGrad.addColorStop(0.5, "rgba(186, 244, 255, " + (0.26 * baseAlpha).toFixed(4) + ")");
      waveGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = waveGrad;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);

      // 4. 受击能量涟漪
      if (hitBoost > 0.02) {
        var waveR = rx * (0.12 + hitAge * 1.02);
        ctx.strokeStyle = "rgba(186, 244, 255, " + (hitBoost * 0.95).toFixed(4) + ")";
        ctx.lineWidth = Math.max(2, w * 0.0036 * hitBoost);
        ctx.beginPath();
        ctx.arc(rx * 0.08, 0, waveR, 0, TAU);
        ctx.stroke();
      }

      ctx.restore();

      // 5. 360° 全周菲涅尔主轮廓光环
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(56, 189, 248, " + (0.58 * baseAlpha).toFixed(4) + ")";
      ctx.lineWidth = Math.max(3.0, w * 0.0052);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = "rgba(224, 242, 254, " + (0.88 * baseAlpha).toFixed(4) + ")";
      ctx.lineWidth = Math.max(1.3, w * 0.0018);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
      ctx.stroke();

      // 舰艏迎风面强化弧光
      ctx.strokeStyle = "rgba(224, 242, 254, " + (0.55 * baseAlpha).toFixed(4) + ")";
      ctx.lineWidth = Math.max(2.0, w * 0.0028);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.995, ry * 0.995, 0, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();

      // 穹顶顶部高光掠影
      ctx.strokeStyle = "rgba(186, 244, 255, " + (0.28 * baseAlpha).toFixed(4) + ")";
      ctx.lineWidth = Math.max(1.4, w * 0.0020);
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.08, rx * 0.86, ry * 0.78, 0, -Math.PI * 0.82, -Math.PI * 0.32);
      ctx.stroke();

      ctx.restore();
    }

    function drawLaserBeam(ctx, origin, power, isCore, charge, scaleRef) {
      if ((power <= 0.01 && charge <= 0.01) || S.settings.laser <= 0.01) return;

      var p = power * S.settings.laser;
      var ch = charge * S.settings.laser;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 蓄能光环
      if (ch > 0.02) {
        var ringR = (isCore ? 16 : 10) * scaleRef * (1.28 - ch * 0.55);
        var cg = ctx.createRadialGradient(origin.x, origin.y, 1, origin.x, origin.y, ringR * 1.55);
        cg.addColorStop(0, "rgba(255, 255, 255, " + (0.9 * ch).toFixed(4) + ")");
        cg.addColorStop(0.35, "rgba(56, 205, 255, " + (0.65 * ch).toFixed(4) + ")");
        cg.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, ringR * 1.55, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = "rgba(186, 230, 253, " + (0.85 * ch).toFixed(4) + ")";
        ctx.lineWidth = (isCore ? 2.0 : 1.3) * scaleRef;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, ringR, 0, TAU);
        ctx.stroke();
      }

      if (p > 0.02) {
        var beamLen = scaleRef * (isCore ? 560 : 480);
        var endX = origin.x + cfg.fireDir.x * beamLen;
        var endY = origin.y + cfg.fireDir.y * beamLen;
        var coreW = (isCore ? 5.6 : 3.2) * scaleRef * (0.68 + 0.52 * p);

        ctx.lineCap = "round";
        // 外层青蓝扩散辉光
        ctx.strokeStyle = "rgba(14, 165, 233, " + (0.42 * p).toFixed(4) + ")";
        ctx.lineWidth = coreW * 4.0;
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 中层高亮青色光束
        ctx.strokeStyle = "rgba(56, 224, 255, " + (0.78 * p).toFixed(4) + ")";
        ctx.lineWidth = coreW * 1.9;
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 内层白热核心线
        ctx.strokeStyle = "rgba(255, 255, 255, " + (0.98 * p).toFixed(4) + ")";
        ctx.lineWidth = coreW * 0.72;
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 炮口爆发耀斑
        var flareR = coreW * 3.6;
        var fg = ctx.createRadialGradient(origin.x, origin.y, 1, origin.x, origin.y, flareR);
        fg.addColorStop(0, "rgba(255, 255, 255, " + (0.98 * p).toFixed(4) + ")");
        fg.addColorStop(0.28, "rgba(125, 235, 255, " + (0.78 * p).toFixed(4) + ")");
        fg.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, flareR, 0, TAU);
        ctx.fill();

        // 沿光束飞溅的高速脉冲粒子
        if (isCore) {
          for (var i = 0; i < 6; i++) {
            var prog = (S.time * 5.6 + i * 0.165) % 1;
            var spread = Math.sin(S.time * 38 + i * 11) * coreW * 2.5;
            var px = origin.x + cfg.fireDir.x * beamLen * prog - cfg.fireDir.y * spread;
            var py = origin.y + cfg.fireDir.y * beamLen * prog + cfg.fireDir.x * spread;
            var fade = (1 - prog) * p;
            ctx.strokeStyle = "rgba(186, 244, 255, " + (fade * 0.92).toFixed(4) + ")";
            ctx.lineWidth = 1.5 * scaleRef;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px - cfg.fireDir.x * 14 * scaleRef, py - cfg.fireDir.y * 14 * scaleRef);
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    }

    function drawFxLayer(dt, kin) {
      var w = fxCanvas.width;
      var h = fxCanvas.height;
      var scaleRef = w / 960;
      fxCtx.clearRect(0, 0, w, h);
      var combat = kin.combat;

      // 1. 推进器辉光 + 离子火星
      var nozzlePos = transformShipUV(cfg.hardpoints.nozzle.x, cfg.hardpoints.nozzle.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
      drawThrusterPlume(fxCtx, nozzlePos, scaleRef, combat);

      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      fxCtx.lineCap = "round";
      for (var i = 0; i < sparks.length; i++) {
        var sp = sparks[i];
        sp.p = (sp.p + dt * sp.speed * (0.6 + S.settings.speed * 1.0)) % 1;
        var fade = (1 - sp.p) * Math.sin(sp.p * Math.PI) * sp.bright * Math.min(1.25, 0.35 + S.settings.speed);
        var pt = transformShipUV(
          sp.sx + vxDir * sp.p * sp.dist - vyDir * sp.spread,
          sp.sy + vyDir * sp.p * sp.dist * 1.7 + vxDir * sp.spread,
          w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY
        );
        var tail = 10 * scaleRef * (0.5 + S.settings.speed * 0.9);
        fxCtx.strokeStyle = "rgba(56, 205, 255, " + (fade * 0.88).toFixed(4) + ")";
        fxCtx.lineWidth = 1.9 * scaleRef;
        fxCtx.beginPath();
        fxCtx.moveTo(pt.x, pt.y);
        fxCtx.lineTo(pt.x - vxDir * tail, pt.y - vyDir * tail);
        fxCtx.stroke();
      }
      fxCtx.restore();

      // 2. 六边形能量护盾
      var shieldCenter = transformShipUV(cfg.shieldCenter.x, cfg.shieldCenter.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
      var hitAge = S.time - S.shieldHitTime;
      drawHexShield(
        fxCtx,
        shieldCenter,
        h * cfg.shieldRadius.rx,
        h * cfg.shieldRadius.ry,
        fireAngleScreen + kin.roll * 0.85,
        S.settings.shield,
        combat,
        hitAge,
        w
      );

      // 3. 双联舰艏脉冲激光 + 中轴磁轨炮
      var pL = transformShipUV(cfg.hardpoints.prongLeft.x, cfg.hardpoints.prongLeft.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
      var pR = transformShipUV(cfg.hardpoints.prongRight.x, cfg.hardpoints.prongRight.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
      var pC = transformShipUV(cfg.hardpoints.bowSlot.x, cfg.hardpoints.bowSlot.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);

      drawLaserBeam(fxCtx, pL, combat.fireLeft, false, combat.charge * 0.72, scaleRef);
      drawLaserBeam(fxCtx, pR, combat.fireRight, false, combat.charge * 0.72, scaleRef);
      drawLaserBeam(fxCtx, pC, combat.fireCore, true, combat.charge, scaleRef);
    }

    function step(dt) {
      S.time += dt;
      if (S.firing && S.time - S.fireStartT >= cycleTotal) S.firing = false;

      // 自动巡航 + 指针倾斜混合
      var targetX = Math.sin(S.time * 1.65) * 0.88;
      var targetY = Math.cos(S.time * 1.15) * 0.68;
      if (S.pointerActive) {
        targetX = targetX * 0.28 + S.pointerX * 0.96;
        targetY = targetY * 0.28 + S.pointerY * 0.96;
      }
      var lerp = 1 - Math.exp(-dt * 7.5);
      S.smoothX += (targetX - S.smoothX) * lerp;
      S.smoothY += (targetY - S.smoothY) * lerp;

      var combat = computeCombat();
      S.phase = combat.phase;

      var recoilX = -cfg.fireDir.x * combat.recoil * 0.015;
      var recoilY = -cfg.fireDir.y * combat.recoil * 0.015;
      var hitAge = S.time - S.shieldHitTime;
      var hitShake = (hitAge >= 0 && hitAge < 0.35)
        ? Math.exp(-hitAge * 10.5) * Math.sin(hitAge * 58.0) * 0.006
        : 0;

      var tilt = S.settings.tilt;
      S.kin.bobX = Math.cos(S.time * cfg.bob.xFreq) * cfg.bob.xAmp + recoilX;
      S.kin.bobY = Math.sin(S.time * cfg.bob.yFreq) * cfg.bob.yAmp + recoilY + hitShake;
      S.kin.roll = S.smoothX * 0.045 * tilt;
      S.kin.pitch = S.smoothY * 0.038 * tilt;
      S.kin.combat = combat;

      emitPhase(combat.phase, combat);
    }

    function renderFrame() {
      if (!glReady || !gl) return;
      var w = glCanvas.width;
      var h = glCanvas.height;
      var combat = S.kin.combat;

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform2f(uniforms.uView, S.smoothX, S.smoothY);
      gl.uniform2f(uniforms.uBob, S.kin.bobX, S.kin.bobY);
      gl.uniform2f(uniforms.uBowGlow, cfg.bowGlowCenter.x, cfg.bowGlowCenter.y);
      gl.uniform1f(uniforms.uTime, S.time);
      gl.uniform1f(uniforms.uParallax, S.settings.parallax);
      gl.uniform1f(uniforms.uTilt, S.settings.tilt);
      gl.uniform1f(uniforms.uLight, S.settings.light);
      gl.uniform1f(uniforms.uSpeed, S.settings.speed);
      gl.uniform1f(uniforms.uFlash, combat.flash * S.settings.laser);
      gl.uniform1f(uniforms.uAspect, Math.max(0.5, w / Math.max(1, h)));

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      drawFxLayer(0, S.kin);
    }

    function drawStill(dt) {
      if (!glReady && !layerOnly) return;
      step(dt || 0);
      if (glReady) renderFrame();
      else drawFxLayer(0, S.kin);
    }

    function reportStats(dt) {
      stats.frames++;
      stats.t += dt;
      if (stats.t >= 0.5) {
        var fps = Math.round(stats.frames / stats.t);
        var info = {
          fps: fps,
          phase: S.phase,
          dpr: S.dpr,
          width: glCanvas.width,
          height: glCanvas.height
        };
        stats.frames = 0;
        stats.t = 0;
        if (typeof opt.onStats === "function") {
          try { opt.onStats(info); } catch (e) { /* ignore */ }
        }
      }
    }

    function animate(now) {
      rafId = 0;
      if (destroyed || !(glReady || layerOnly)) return;
      var dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      step(dt);
      if (glReady) {
        renderFrame();
        reportStats(dt);
      } else {
        // 降级：静态舰体不动，仅 2D 护盾/尾焰层继续呼吸与受击反馈
        drawFxLayer(0, S.kin);
      }
      if (shouldRun()) rafId = requestAnimationFrame(animate);
    }

    function ensureLoop() {
      if (destroyed) return;
      if (shouldRun()) {
        if (!rafId) {
          lastTs = performance.now();
          stats.frames = 0;
          stats.t = 0;
          rafId = requestAnimationFrame(animate);
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    // ---- 尺寸 ----
    function resize() {
      if (destroyed) return;
      var rect = container.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      var dpr = Math.min(window.devicePixelRatio || 1, opt.maxDpr);
      var coarse = false;
      try {
        coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      } catch (e) { /* ignore */ }
      if (coarse || rect.width < 640) dpr = Math.min(dpr, opt.mobileMaxDpr);
      S.dpr = Math.round(dpr * 100) / 100;
      // 小容器保底像素数时保持宽高比：卡片展示带（2.4:1）/ 缩略图（16:9）若分别夹宽高会被拉伸
      var w = Math.max(2, Math.round(rect.width * dpr));
      var h = Math.max(2, Math.round(rect.height * dpr));
      var minArea = 320 * 180;
      if (w * h < minArea) {
        var k = Math.sqrt(minArea / (w * h));
        w = Math.round(w * k);
        h = Math.round(h * k);
      }
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
        fxCanvas.width = w;
        fxCanvas.height = h;
        if (!rafId) drawStill(0);
      }
    }

    var ro = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(function () { resize(); });
      ro.observe(container);
    }

    // ---- 降级 ----
    function enterFallback(reason) {
      fallbackReason = reason || "unavailable";
      glReady = false;
      layerOnly = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      host.dataset.state = "fallback";
      glCanvas.style.display = "none";
      fxCanvas.style.display = "block";
      fbImg.style.opacity = "1";
      resize();
      if (!rafId) {
        if (motionReduced()) drawStill(0);
        else ensureLoop();
      }
      if (typeof opt.onFallback === "function") {
        try { opt.onFallback(fallbackReason); } catch (e) { /* ignore */ }
      }
    }

    // ---- WebGL 初始化 ----
    function initGL(cImg, mImg) {
      try {
        var attrs = { alpha: true, premultipliedAlpha: false, antialias: true, preserveDrawingBuffer: false };
        gl = glCanvas.getContext("webgl", attrs) || glCanvas.getContext("experimental-webgl", attrs);
        if (!gl) {
          enterFallback("no-webgl");
          return;
        }
        program = gl.createProgram();
        var vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
        var fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program) || "program link failed");
        }
        gl.useProgram(program);

        var buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(program, "aPos");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        function createTexture(img) {
          var tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          return tex;
        }

        gl.activeTexture(gl.TEXTURE0);
        createTexture(cImg);
        gl.activeTexture(gl.TEXTURE1);
        createTexture(mImg);
        gl.uniform1i(gl.getUniformLocation(program, "uColorTex"), 0);
        gl.uniform1i(gl.getUniformLocation(program, "uMapsTex"), 1);

        uniforms = {
          uView: gl.getUniformLocation(program, "uView"),
          uBob: gl.getUniformLocation(program, "uBob"),
          uBowGlow: gl.getUniformLocation(program, "uBowGlow"),
          uTime: gl.getUniformLocation(program, "uTime"),
          uParallax: gl.getUniformLocation(program, "uParallax"),
          uTilt: gl.getUniformLocation(program, "uTilt"),
          uLight: gl.getUniformLocation(program, "uLight"),
          uSpeed: gl.getUniformLocation(program, "uSpeed"),
          uFlash: gl.getUniformLocation(program, "uFlash"),
          uAspect: gl.getUniformLocation(program, "uAspect")
        };
        var missing = [];
        for (var key in uniforms) {
          if (!uniforms[key]) missing.push(key);
        }
        if (missing.length) throw new Error("uniform not found: " + missing.join(","));

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        glReady = true;
        layerOnly = false;
        glCanvas.style.display = "block";
        fxCanvas.style.display = "block";
        fbImg.style.opacity = "0";
        host.dataset.state = "ready";
        fallbackReason = "";
      } catch (err) {
        // 贴图跨源 / 上下文创建失败 / 着色器编译失败 → 静态图降级
        glReady = false;
        try { console.warn("[ShipFx] WebGL 初始化失败，已降级为静态图:", err && err.message ? err.message : err); } catch (e) { /* ignore */ }
        enterFallback(err && err.message ? err.message : "init-failed");
        return;
      }

      resize();
      if (!rafId) {
        if (motionReduced()) {
          drawStill(0);
        } else {
          ensureLoop();
        }
      }
      if (typeof opt.onReady === "function") {
        try {
          opt.onReady({ dpr: S.dpr, width: glCanvas.width, height: glCanvas.height });
        } catch (e) { /* ignore */ }
      }
    }

    function loadImage(src) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.decoding = "async";
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error("image load failed: " + src)); };
        img.src = src;
      });
    }

    function boot() {
      Promise.all([loadImage(opt.color), loadImage(opt.maps)])
        .then(function (imgs) {
          if (destroyed) return;
          colorImg = imgs[0];
          mapsImg = imgs[1];
          initGL(colorImg, mapsImg);
        })
        .catch(function (err) {
          if (destroyed) return;
          try { console.warn("[ShipFx] 贴图加载失败:", err && err.message ? err.message : err); } catch (e) { /* ignore */ }
          enterFallback("texture-load-failed");
        });
    }

    // ---- 事件 ----
    function onPointerMove(e) {
      if (!opt.pointerTilt || motionReduced()) return;
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      var rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      var ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      S.pointerX = Math.max(-1, Math.min(1, nx));
      S.pointerY = Math.max(-1, Math.min(1, ny));
      S.pointerActive = true;
    }
    function onPointerLeave() {
      S.pointerActive = false;
    }
    function onClick() {
      if (opt.tapShieldHit) hit();
    }
    function onVisibility() {
      visible = !document.hidden;
      if (visible) lastTs = performance.now();
      ensureLoop();
    }
    function onMotionChange() {
      ensureLoop();
      if (!shouldRun() && (glReady || layerOnly) && !rafId) drawStill(0);
    }
    function onContextLost(e) {
      e.preventDefault();
      glReady = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      enterFallback("context-lost");
    }
    function onContextRestored() {
      if (destroyed || !colorImg || !mapsImg) return;
      host.dataset.state = "loading";
      fbImg.style.opacity = "0";
      initGL(colorImg, mapsImg);
    }

    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);
    host.addEventListener("click", onClick);
    glCanvas.addEventListener("webglcontextlost", onContextLost, false);
    glCanvas.addEventListener("webglcontextrestored", onContextRestored, false);
    document.addEventListener("visibilitychange", onVisibility);
    if (mq) {
      if (mq.addEventListener) mq.addEventListener("change", onMotionChange);
      else if (mq.addListener) mq.addListener(onMotionChange);
    }

    var io = null;
    if (typeof IntersectionObserver === "function") {
      io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) inView = entries[i].isIntersecting;
        if (inView) lastTs = performance.now();
        ensureLoop();
      }, { threshold: 0.01 });
      io.observe(container);
    }

    boot();

    // ---- 对外 API ----
    function fire() {
      if (destroyed || !glReady) return false;
      if (opt.mode !== "attack") return false;
      if (S.firing) return false;
      S.firing = true;
      S.fireStartT = S.time;
      ensureLoop();
      return true;
    }

    function hit() {
      if (destroyed || !(glReady || layerOnly)) return false;
      S.shieldHitTime = S.time;
      ensureLoop();
      return true;
    }

    function setMode(mode) {
      if (mode !== "float" && mode !== "attack") return false;
      opt.mode = mode;
      S.firing = false;
      return true;
    }

    function setSettings(patch) {
      if (!patch) return;
      for (var k in patch) {
        if (Object.prototype.hasOwnProperty.call(S.settings, k) && isFinite(patch[k])) {
          S.settings[k] = Number(patch[k]);
        }
      }
      if (!rafId && glReady && !shouldRun()) drawStill(0);
    }

    function setActive(on) {
      S.userActive = on !== false;
      if (S.userActive) lastTs = performance.now();
      ensureLoop();
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      glReady = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      host.removeEventListener("click", onClick);
      glCanvas.removeEventListener("webglcontextlost", onContextLost, false);
      glCanvas.removeEventListener("webglcontextrestored", onContextRestored, false);
      document.removeEventListener("visibilitychange", onVisibility);
      if (mq) {
        if (mq.removeEventListener) mq.removeEventListener("change", onMotionChange);
        else if (mq.removeListener) mq.removeListener(onMotionChange);
      }
      try {
        if (gl) {
          var lose = gl.getExtension("WEBGL_lose_context");
          if (lose) lose.loseContext();
        }
      } catch (e) { /* ignore */ }
      if (host.parentNode) host.parentNode.removeChild(host);
    }

    function getState() {
      return {
        ready: glReady,
        degraded: layerOnly,
        fallbackReason: fallbackReason,
        dpr: S.dpr,
        width: glCanvas.width,
        height: glCanvas.height,
        phase: S.phase,
        firing: S.firing,
        mode: opt.mode,
        reducedMotion: motionReduced()
      };
    }

    return {
      el: host,
      fire: fire,
      hit: hit,
      setMode: setMode,
      setSettings: setSettings,
      setActive: setActive,
      resize: resize,
      destroy: destroy,
      getState: getState,
      cycleTotal: cycleTotal
    };
  }

  // ---- 舰船 3D 素材登记表（2026-12-17；2026-12-18 加按系共用 + 逐素材几何）----
  // 单一真源：shipId / 舰船系别 → 素材目录（color.jpg / maps.png / fallback.png / poster.webp）。
  // 解析优先级：① SHIP_ASSET_BASES[shipId] 单舰专属 → ② SHIP_LINE_ASSETS[系 id] 整系共用
  //   → ③ 占位素材（当前唯一一套 T1 轻型护卫舰）。
  // 系 id 取自 Data.Ships.shipLineOf(shipId)（archaeology/industrial/shield_laser/armor_missile/
  // structure_cannon/special），不在这里手写舰名 —— 同系新增船自动归入。
  // 每做一艘新船：素材放进 assets/ships/fx/<目录>/，在 ASSET_GEOMETRY 登记该套素材的几何参数，
  // 再把目录写进 SHIP_ASSET_BASES（单舰）或 SHIP_LINE_ASSETS（整系）。
  var SHIP_ASSET_BASES = {
    rookie_corvette: "assets/ships/fx/t1-frigate/"
  };
  // 按系共用素材：护盾激光系 → T2 驱逐舰素材（2026-12-18 起，系内尚未做专属素材的船共用）
  var SHIP_LINE_ASSETS = {
    shield_laser: "assets/ships/fx/t2-destroyer/"
  };
  // 逐素材目录的渲染几何（跟随贴图 UV；缺省字段走 DEFAULTS = T1 值）
  var ASSET_GEOMETRY = {
    "assets/ships/fx/t1-frigate/": {},
    "assets/ships/fx/t2-destroyer/": {
      hardpoints: {
        prongLeft: { x: 0.295, y: 0.758 },
        prongRight: { x: 0.330, y: 0.788 },
        bowSlot: { x: 0.345, y: 0.700 },
        nozzle: { x: 0.655, y: 0.305 }
      },
      shieldCenter: { x: 0.502, y: 0.495 },
      shieldRadius: { rx: 0.478, ry: 0.368 },
      fireDir: { x: -0.703, y: 0.711 },
      bob: { xFreq: 1.75, xAmp: 0.0055, yFreq: 2.15, yAmp: 0.0105 }
    }
  };
  // 还没有匹配素材的船借用占位素材（当前唯一一套：T1 轻型护卫舰）。
  var PLACEHOLDER_SHIP_ID = "rookie_corvette";

  function normBase(v) {
    if (!v) return "";
    return typeof v === "string" ? v : (v.base || "");
  }
  function mergeNested(base, over) {
    var out = {};
    var k;
    for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    if (over) for (k in over) if (Object.prototype.hasOwnProperty.call(over, k)) out[k] = over[k];
    return out;
  }
  function pointCopy(p) { return { x: p.x, y: p.y }; }
  function shipLineOfSafe(shipId) {
    try {
      var Ships = root.Data && root.Data.Ships;
      if (Ships && typeof Ships.shipLineOf === "function") return Ships.shipLineOf(shipId) || "";
    } catch (e) { /* 数据模块未加载时按无系处理 */ }
    return "";
  }
  function assetsFor(shipId) {
    var base = normBase(SHIP_ASSET_BASES[shipId]);
    var source = base ? "ship" : "";
    if (!base) {
      var line = shipLineOfSafe(shipId);
      base = normBase(line && SHIP_LINE_ASSETS[line]);
      if (base) source = "line";
    }
    if (!base) {
      base = normBase(SHIP_ASSET_BASES[PLACEHOLDER_SHIP_ID]) || "assets/ships/fx/t1-frigate/";
      source = "placeholder";
    }
    var g = ASSET_GEOMETRY[base] || {};
    var geom = {
      hardpoints: mergeNested(DEFAULTS.hardpoints, g.hardpoints),
      shieldCenter: pointCopy(g.shieldCenter || DEFAULTS.shieldCenter),
      shieldRadius: mergeNested(DEFAULTS.shieldRadius, g.shieldRadius),
      bowGlowCenter: pointCopy(g.bowGlowCenter || DEFAULTS.bowGlowCenter),
      fireDir: pointCopy(g.fireDir || DEFAULTS.fireDir),
      bob: mergeNested(DEFAULTS.bob, g.bob)
    };
    var color = base + "color.jpg?v=1";
    var maps = base + "maps.png?v=1";
    var fallback = base + "fallback.png?v=1";
    return {
      base: base,
      dedicated: source !== "placeholder",   // 单舰专属或按系共用都算「有专属素材」
      source: source,                         // "ship" | "line" | "placeholder"
      line: shipLineOfSafe(shipId),
      color: color,
      maps: maps,
      fallback: fallback,
      poster: base + "poster.webp?v=1",
      geometry: geom,
      // 直接展开进 ShipFx.mount(stage, Object.assign({}, assets.fxOptions, {...实际挂载选项}))：
      // 贴图 + 该套素材的逐船几何（挂点 / 护盾中心与半径 / 开火方向 / 悬浮起伏）
      fxOptions: {
        color: color,
        maps: maps,
        fallback: fallback,
        hardpoints: geom.hardpoints,
        shieldCenter: geom.shieldCenter,
        shieldRadius: geom.shieldRadius,
        bowGlowCenter: geom.bowGlowCenter,
        fireDir: geom.fireDir,
        bob: geom.bob
      }
    };
  }

  root.UI.ShipFx = {
    mount: mount,
    assetsFor: assetsFor,
    SHIP_ASSET_BASES: SHIP_ASSET_BASES,
    SHIP_LINE_ASSETS: SHIP_LINE_ASSETS,
    ASSET_GEOMETRY: ASSET_GEOMETRY
  };
})();
