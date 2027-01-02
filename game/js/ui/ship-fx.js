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
    // 2026-12-18：T3/T4 甲板炮塔近防炮（CIWS）；空数组 = T1/T2 不绘制
    ciws: [],
    // 2026-12-18：T5/T6 旗舰专属特效；null = T1-T4 不绘制
    sovereign: null,
    beamLen: { core: 560, normal: 480 },
    coreW: { core: 5.6, normal: 3.2 },
    beamWide: false,
    goldGlow: 0.24,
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

  function mount(container, options, battle) {
    if (options?.carrierId) return root.UI.CarrierFx.mount(container, options, battle);
    if (options && options.industrialId) return root.UI.IndustrialFx.mount(container, options);
    if (!container || !container.appendChild) throw new Error("ShipFx.mount 需要一个容器元素");
    if (!options || !options.color || !options.maps) throw new Error("ShipFx.mount 需要 color 与 maps 贴图地址");

    var opt = mergeOptions(options);
    var paint = options.paint || 0, skins = window.NSK.UI.TowerPaint;

    var cfg = {
      hardpoints: opt.hardpoints,
      shieldCenter: opt.shieldCenter,
      shieldRadius: opt.shieldRadius,
      bob: opt.bob,
      ciws: opt.ciws || [],
      sovereign: opt.sovereign,
      beamLen: opt.beamLen,
      coreW: opt.coreW,
      beamWide: !!opt.beamWide,
      goldGlow: opt.goldGlow,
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
    const paintHue={2:184,3:209,4:10,7:-15,10:72}[paint];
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

    var fxCtx = battle ? battle.ctx : fxCanvas.getContext("2d");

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

    // ---- T3/T4 甲板炮塔近防炮（CIWS）：每实例独立弹池，随齐射窗口开火 ----
    var ciwsBullets = [];
    var ciwsFlashes = [];
    var ciwsSmoke = [];
    var ciwsTimers = cfg.ciws.map(function (t) { return (t.phase || 0) * 0.12; });
    var lastCiwsTime = 0;

    // ---- T5/T6 旗舰特效状态 ----
    var capMissiles = [];
    var capMissileTimer = 0;
    var lastCapTime = 0;
    var escorts = cfg.sovereign ? (cfg.sovereign.escorts || []) : [];
    var escortImgs = {};
    for (var ei = 0; ei < escorts.length; ei++) {
      var et = escorts[ei].type;
      if (escortImgs[et]) continue;
      var im = new Image();
      im.src = cfg.sovereign.escortSrc[et];
      escortImgs[et] = im;
    }

    function spawnCiwsShot(t, origin, power, isSalvo, scaleRef) {
      var sweepAngle = Math.sin(S.time * (t.heavy ? 1.8 : 4.2) + (t.phase || 0) * 10.0) * t.sweep;
      var spread = (Math.random() - 0.5) * (t.heavy ? 0.045 : 0.11);
      var ang = fireAngleScreen + (t.angleBias || 0) + sweepAngle + spread;
      var dirX = Math.cos(ang), dirY = Math.sin(ang);
      var sideOffset = (Math.random() < 0.5 ? -1 : 1) * (t.heavy ? 3.8 : 2.1) * scaleRef;
      var mx = origin.x - dirY * sideOffset;
      var my = origin.y + dirX * sideOffset;
      var speed = (t.heavy ? 1050 : 1220) * (0.92 + Math.random() * 0.18) * scaleRef;
      var len = (t.heavy ? 44 : 28) * (0.85 + 0.35 * power) * scaleRef;
      ciwsBullets.push({
        x: mx, y: my, vx: dirX * speed, vy: dirY * speed, len: len, life: 0,
        maxLife: (t.heavy ? 0.56 : 0.42) + Math.random() * 0.12,
        heavy: !!t.heavy, power: Math.min(1.4, power * (isSalvo ? 1.15 : 1.0))
      });
      ciwsFlashes.push({
        x: mx, y: my, ang: ang, life: 0,
        maxLife: t.heavy ? 0.085 : 0.06,
        size: (t.heavy ? 16 : 10) * (0.8 + 0.35 * power) * scaleRef,
        heavy: !!t.heavy
      });
      if (Math.random() < (t.heavy ? 0.65 : 0.35)) {
        ciwsSmoke.push({
          x: mx + dirX * 4 * scaleRef, y: my + dirY * 4 * scaleRef,
          vx: dirX * 42 * scaleRef + (Math.random() - 0.5) * 26 * scaleRef,
          vy: dirY * 42 * scaleRef + (Math.random() - 0.5) * 26 * scaleRef - 10 * scaleRef,
          r: (t.heavy ? 4.5 : 2.8) * scaleRef, life: 0, maxLife: 0.34 + Math.random() * 0.2
        });
      }
    }

    function updateAndDrawCiws(ctx, w, h, kin, scaleRef) {
      if (!cfg.ciws.length) return;
      var dt = Math.min(0.05, Math.max(0.001, S.time - lastCiwsTime));
      lastCiwsTime = S.time;
      var power = S.settings.laser;
      var salvoAge = S.time - S.fireStartT;
      // 样机按 attack 模式持续开火；接入游戏后改为「一轮 fire() 齐射窗口内」开火，与激光一致
      var isSalvo = S.firing && salvoAge >= 0 && salvoAge < (cycleT2 - cycleT1);
      var firingNow = S.firing && power > 0.03;
      if (firingNow) {
        var rateMul = (isSalvo ? 1.55 : 1.0) * (0.55 + power * 0.65);
        for (var i = 0; i < cfg.ciws.length; i++) {
          var t = cfg.ciws[i];
          ciwsTimers[i] -= dt * rateMul;
          if (ciwsTimers[i] <= 0) {
            ciwsTimers[i] = 1.0 / (t.rate || 8);
            var origin = transformShipUV(t.x, t.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
            spawnCiwsShot(t, origin, power, isSalvo, scaleRef);
          }
        }
      }
      // 1. 炮口硝烟
      ctx.save();
      for (var s = ciwsSmoke.length - 1; s >= 0; s--) {
        var sm = ciwsSmoke[s];
        sm.life += dt;
        if (sm.life >= sm.maxLife) { ciwsSmoke.splice(s, 1); continue; }
        sm.x += sm.vx * dt; sm.y += sm.vy * dt;
        var k = 1 - sm.life / sm.maxLife;
        ctx.fillStyle = "rgba(214,224,238," + (0.18 * k * k).toFixed(4) + ")";
        ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r * (1 + (1 - k) * 2.2), 0, TAU); ctx.fill();
      }
      ctx.restore();
      // 2. 曳光弹道（暖金拖尾 + 白热弹芯）
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (var j = ciwsBullets.length - 1; j >= 0; j--) {
        var b = ciwsBullets[j];
        b.life += dt;
        if (b.life >= b.maxLife) { ciwsBullets.splice(j, 1); continue; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        var spd = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
        var dx = b.vx / spd, dy = b.vy / spd;
        var fade = Math.min(1, (1 - b.life / b.maxLife) * 2);
        var x1 = b.x, y1 = b.y, x0 = b.x - dx * b.len, y0 = b.y - dy * b.len;
        var gOuter = ctx.createLinearGradient(x0, y0, x1, y1);
        gOuter.addColorStop(0, "rgba(249,115,22,0)");
        gOuter.addColorStop(0.55, "rgba(251,191,36," + (0.48 * fade * b.power).toFixed(4) + ")");
        gOuter.addColorStop(1, "rgba(255,247,214," + (0.90 * fade * b.power).toFixed(4) + ")");
        ctx.strokeStyle = gOuter; ctx.lineWidth = (b.heavy ? 6 : 3.8) * scaleRef;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        var gCore = ctx.createLinearGradient(x0 + dx * b.len * 0.35, y0 + dy * b.len * 0.35, x1, y1);
        gCore.addColorStop(0, "rgba(255,237,213,0)");
        gCore.addColorStop(1, "rgba(255,255,255," + (0.98 * fade * b.power).toFixed(4) + ")");
        ctx.strokeStyle = gCore; ctx.lineWidth = (b.heavy ? 2.4 : 1.5) * scaleRef;
        ctx.beginPath(); ctx.moveTo(x0 + dx * b.len * 0.35, y0 + dy * b.len * 0.35); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.restore();
      // 3. 炮口十字星焰
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (var q = ciwsFlashes.length - 1; q >= 0; q--) {
        var f = ciwsFlashes[q];
        f.life += dt;
        if (f.life >= f.maxLife) { ciwsFlashes.splice(q, 1); continue; }
        var fk = 1 - f.life / f.maxLife;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang);
        var rg = ctx.createRadialGradient(0, 0, 0.5, 0, 0, f.size * fk);
        rg.addColorStop(0, "rgba(255,255,255," + (0.98 * fk).toFixed(4) + ")");
        rg.addColorStop(0.35, "rgba(253,224,71," + (0.78 * fk).toFixed(4) + ")");
        rg.addColorStop(1, "rgba(249,115,22,0)");
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, f.size * fk, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,247,214," + (0.85 * fk).toFixed(4) + ")";
        ctx.beginPath();
        ctx.moveTo(f.size * 1.45 * fk, 0);
        ctx.lineTo(0, -f.size * 0.24 * fk);
        ctx.lineTo(-f.size * 0.35 * fk, 0);
        ctx.lineTo(0, f.size * 0.24 * fk);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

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

      // T5/T6 旗舰：旋转金青虚线相位环（T6 多一层反向环）+ 边缘等离子电弧
      if (cfg.sovereign) {
        var fs = cfg.sovereign;
        var ringA = S.time * (fs.flagship ? 0.42 : 0.30);
        var ringAlpha = (fs.flagship ? 0.52 : 0.38) * baseAlpha * (0.85 + 0.35 * combatBoost);
        ctx.setLineDash([Math.max(12, rx * 0.14), Math.max(8, rx * 0.08)]);
        ctx.lineDashOffset = -S.time * 48;
        ctx.strokeStyle = "rgba(251, 191, 36, " + ringAlpha.toFixed(4) + ")";
        ctx.lineWidth = Math.max(1.4, w * 0.0018);
        ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.96, ry * 0.94, 0, 0, TAU); ctx.stroke();
        if (fs.flagship) {
          ctx.setLineDash([Math.max(18, rx * 0.18), Math.max(12, rx * 0.11)]);
          ctx.lineDashOffset = S.time * 62;
          ctx.strokeStyle = "rgba(125, 211, 252, " + (ringAlpha * 1.15).toFixed(4) + ")";
          ctx.lineWidth = Math.max(1.5, w * 0.0020);
          ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.035, ry * 1.035, Math.sin(ringA * 0.35) * 0.06, 0, TAU); ctx.stroke();
        }
        ctx.setLineDash([]);
        var arcCount = (combatBoost > 0.08 || hitBoost > 0.08) ? (fs.flagship ? 4 : 2) : (fs.flagship ? 2 : 0);
        for (var a = 0; a < arcCount; a++) {
          var baseAng = S.time * (1.2 + a * 0.65) + a * 2.1;
          ctx.strokeStyle = "rgba(186, 244, 255, " + ((0.55 + 0.4 * combatBoost) * baseAlpha).toFixed(4) + ")";
          ctx.lineWidth = Math.max(1.2, w * 0.0016);
          ctx.beginPath();
          for (var st = 0; st <= 6; st++) {
            var ang = baseAng + st * 0.085;
            var jit = 1 + Math.sin(S.time * 38 + st * 5.2 + a * 3.1) * 0.032;
            var ax = Math.cos(ang) * rx * jit, ay = Math.sin(ang) * ry * jit;
            if (st === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
          }
          ctx.stroke();
        }
      }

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
        var beamLen = scaleRef * (isCore ? cfg.beamLen.core : cfg.beamLen.normal);
        var endX = battle ? battle.goal.x : origin.x + cfg.fireDir.x * beamLen;
        var endY = battle ? battle.goal.y : origin.y + cfg.fireDir.y * beamLen;
        if (battle) battle.contact();
        var coreW = (isCore ? cfg.coreW.core : cfg.coreW.normal) * scaleRef * ((cfg.beamWide ? 0.72 : 0.68) + 0.52 * p);

        ctx.lineCap = "round";
        // T5/T6 旗舰：最外层金青辉光晕
        if (isCore && cfg.beamWide) {
          ctx.strokeStyle = "rgba(251, 191, 36, " + (cfg.goldGlow * p).toFixed(4) + ")";
          ctx.lineWidth = coreW * 5.2;
          ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(endX, endY); ctx.stroke();
        }
        // 外层青蓝扩散辉光
        ctx.strokeStyle = "rgba(14, 165, 233, " + (cfg.beamWide ? 0.48 : 0.42) * p + ")";
        ctx.lineWidth = coreW * (cfg.beamWide ? 3.8 : 4.0);
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 中层高亮青色光束
        ctx.strokeStyle = "rgba(56, 224, 255, " + (cfg.beamWide ? 0.84 : 0.78) * p + ")";
        ctx.lineWidth = coreW * (cfg.beamWide ? 2.0 : 1.9);
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 内层白热核心线
        ctx.strokeStyle = "rgba(255, 255, 255, " + (cfg.beamWide ? 0.99 : 0.98) * p + ")";
        ctx.lineWidth = coreW * (isCore && cfg.beamWide ? 0.88 : 0.72);
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 炮口爆发耀斑
        var flareR = coreW * (cfg.beamWide ? 4.2 : 3.6);
        var fg = ctx.createRadialGradient(origin.x, origin.y, 1, origin.x, origin.y, flareR);
        fg.addColorStop(0, "rgba(255, 255, 255, " + (cfg.beamWide ? 0.99 : 0.98) * p + ")");
        fg.addColorStop(0.28, "rgba(125, 235, 255, " + (cfg.beamWide ? 0.82 : 0.78) * p + ")");
        if (cfg.beamWide) fg.addColorStop(0.58, isCore ? "rgba(251, 191, 36, " + (0.46 * p) + ")" : "rgba(56, 189, 248, " + (0.40 * p) + ")");
        fg.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, flareR, 0, TAU);
        ctx.fill();

        // 沿光束飞溅的高速脉冲粒子（旗舰：金青交替、更密更长）
        if (isCore) {
          var pn = cfg.beamWide ? 10 : 6;
          for (var i = 0; i < pn; i++) {
            var prog = (S.time * 5.6 + i * (1 / pn)) % 1;
            var spread = Math.sin(S.time * 38 + i * 11) * coreW * (cfg.beamWide ? 2.1 : 2.5);
            var px = origin.x + cfg.fireDir.x * beamLen * prog - cfg.fireDir.y * spread;
            var py = origin.y + cfg.fireDir.y * beamLen * prog + cfg.fireDir.x * spread;
            var fade = (1 - prog) * p;
            ctx.strokeStyle = (cfg.beamWide && i % 3 === 0)
              ? "rgba(253, 224, 71, " + (fade * 0.90).toFixed(4) + ")"
              : "rgba(186, 244, 255, " + (fade * 0.92).toFixed(4) + ")";
            ctx.lineWidth = (isCore && cfg.beamWide ? 1.8 : 1.5) * scaleRef;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px - cfg.fireDir.x * (cfg.beamWide ? 18 : 14) * scaleRef, py - cfg.fireDir.y * (cfg.beamWide ? 18 : 14) * scaleRef);
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    }

    function drawSovereignFX(ctx, w, h, kin, scaleRef) {
      var fs = cfg.sovereign;
      if (!fs) return;
      var dt = Math.min(0.05, Math.max(0.001, S.time - lastCapTime));
      lastCapTime = S.time;
      var combat = kin.combat;
      var isAttack = S.firing;
      var beamPow = Math.max(combat.fireCore, combat.fireLeft * 0.85, combat.fireRight * 0.85) * S.settings.laser;
      var charge = combat.charge * S.settings.laser;
      var bowRing = transformShipUV(fs.bowRing.x, fs.bowRing.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // A. 舰背能量线圈充能跑马灯
      if (fs.spineCoils.length > 0 && (charge > 0.04 || beamPow > 0.05)) {
        var pulsePos = (S.time * (isAttack ? 4.2 : 1.4)) % (fs.spineCoils.length + 1.5);
        for (var i = 0; i < fs.spineCoils.length; i++) {
          var pt = transformShipUV(fs.spineCoils[i][0], fs.spineCoils[i][1], w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
          var dist = Math.abs(pulsePos - i);
          var glow = Math.exp(-dist * dist * 1.6) * (isAttack ? 0.95 : 0.35);
          if (glow < 0.04) continue;
          var r = (isAttack ? 14 : 9) * scaleRef;
          var cg = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, r);
          cg.addColorStop(0, "rgba(255, 255, 255, " + (glow * 0.9).toFixed(4) + ")");
          cg.addColorStop(0.45, "rgba(56, 189, 248, " + (glow * 0.72).toFixed(4) + ")");
          cg.addColorStop(1, "rgba(14, 165, 233, 0)");
          ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, TAU); ctx.fill();
        }
      }

      // B. 舰艏加速环：蓄能收缩 + 开火冲击波
      if (charge > 0.05) {
        var cr = (52 - charge * 26) * scaleRef;
        ctx.strokeStyle = "rgba(186, 244, 255, " + (charge * 0.85).toFixed(4) + ")";
        ctx.lineWidth = Math.max(1.8, 3.2 * scaleRef * charge);
        ctx.beginPath(); ctx.ellipse(bowRing.x, bowRing.y, cr * 0.62, cr, fireAngleScreen + Math.PI * 0.5 + kin.roll, 0, TAU); ctx.stroke();
      }
      if (beamPow > 0.06) {
        var shock = (S.time * 2.8) % 1;
        var sr = (26 + shock * fs.shockSpan) * scaleRef;
        var sa = (1 - shock) * beamPow * 0.85;
        ctx.strokeStyle = "rgba(251, 191, 36, " + (sa * 0.65).toFixed(4) + ")";
        ctx.lineWidth = Math.max(2.0, 3.5 * scaleRef * (1 - shock));
        ctx.beginPath(); ctx.ellipse(bowRing.x, bowRing.y, sr * 0.55, sr, fireAngleScreen + Math.PI * 0.5 + kin.roll, 0, TAU); ctx.stroke();
        ctx.strokeStyle = "rgba(165, 243, 252, " + sa.toFixed(4) + ")";
        ctx.lineWidth = Math.max(1.5, 2.2 * scaleRef * (1 - shock));
        ctx.beginPath(); ctx.ellipse(bowRing.x, bowRing.y, sr * 0.48, sr * 0.88, fireAngleScreen + Math.PI * 0.5 + kin.roll, 0, TAU); ctx.stroke();
      }

      // C. 歼星主束螺旋能量环 + 纵向电弧
      if (beamPow > 0.08) {
        var origin = transformShipUV(cfg.hardpoints.bowSlot.x, cfg.hardpoints.bowSlot.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
        var beamLen = fs.spiralLen * scaleRef;
        for (var k = 0; k < fs.ringCount; k++) {
          var t = ((S.time * 2.4 + k / fs.ringCount) % 1);
          var bx = origin.x + cfg.fireDir.x * beamLen * t;
          var by = origin.y + cfg.fireDir.y * beamLen * t;
          var rr = (16 + t * fs.ringGrow) * scaleRef;
          var al = Math.sin(t * Math.PI) * beamPow * 0.82;
          ctx.strokeStyle = k % 2 === 0 ? "rgba(186, 244, 255, " + al.toFixed(4) + ")" : "rgba(251, 191, 36, " + (al * 0.72).toFixed(4) + ")";
          ctx.lineWidth = Math.max(1.4, 2.6 * scaleRef * (1 - t * 0.4));
          ctx.beginPath(); ctx.ellipse(bx, by, rr * 0.42, rr, fireAngleScreen + Math.PI * 0.5, 0, TAU); ctx.stroke();
        }
        ctx.strokeStyle = "rgba(224, 242, 254, " + (beamPow * 0.78).toFixed(4) + ")";
        ctx.lineWidth = Math.max(1.2, 1.9 * scaleRef);
        ctx.beginPath(); ctx.moveTo(origin.x, origin.y);
        for (var si = 1; si <= 12; si++) {
          var frac = si / 12;
          var perp = Math.sin(S.time * 42 + si * 3.7) * fs.arcAmp * scaleRef * Math.sin(frac * Math.PI);
          ctx.lineTo(origin.x + cfg.fireDir.x * beamLen * frac - cfg.fireDir.y * perp,
                     origin.y + cfg.fireDir.y * beamLen * frac + cfg.fireDir.x * perp);
        }
        ctx.stroke();
      }

      // D. T6 旗舰：弧形鱼雷齐射 + 3 艘伴飞护航机
      if (fs.torpedoes) {
        if (isAttack && S.settings.laser > 0.1) {
          capMissileTimer -= dt;
          if (capMissileTimer <= 0) {
            capMissileTimer = 0.48;
            var side = Math.random() < 0.5 ? -1 : 1;
            var muv = side < 0 ? { x: 0.432, y: 0.4 } : { x: 0.632, y: 0.52 };
            var mp = transformShipUV(muv.x, muv.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
            var ca = fireAngleScreen + side * 0.92;
            capMissiles.push({ x: mp.x, y: mp.y, vx: Math.cos(ca) * 260 * scaleRef, vy: Math.sin(ca) * 260 * scaleRef,
              life: 0, maxLife: 1.05, trail: [{ x: mp.x, y: mp.y }] });
          }
        }
        for (var mi = capMissiles.length - 1; mi >= 0; mi--) {
          var m = capMissiles[mi];
          m.life += dt;
          if (m.life >= m.maxLife) { capMissiles.splice(mi, 1); continue; }
          var steer = 2.6 * dt;
          m.vx += (cfg.fireDir.x * 680 * scaleRef - m.vx) * steer;
          m.vy += (cfg.fireDir.y * 680 * scaleRef - m.vy) * steer;
          m.x += m.vx * dt; m.y += m.vy * dt;
          m.trail.push({ x: m.x, y: m.y }); if (m.trail.length > 16) m.trail.shift();
          var mf = 1 - m.life / m.maxLife;
          ctx.strokeStyle = "rgba(125, 211, 252, " + (0.68 * mf).toFixed(4) + ")";
          ctx.lineWidth = Math.max(1.5, 2.8 * scaleRef);
          ctx.beginPath();
          for (var tj = 0; tj < m.trail.length; tj++) { if (!tj) ctx.moveTo(m.trail[tj].x, m.trail[tj].y); else ctx.lineTo(m.trail[tj].x, m.trail[tj].y); }
          ctx.stroke();
          ctx.fillStyle = "rgba(255, 251, 235, " + (0.95 * mf).toFixed(4) + ")";
          ctx.beginPath(); ctx.arc(m.x, m.y, Math.max(2, 3.2 * scaleRef), 0, TAU); ctx.fill();
        }

        var perpX = -cfg.fireDir.y, perpY = cfg.fireDir.x;
        for (var d = 0; d < escorts.length; d++) {
          var esc = escorts[d];
          var isT3 = esc.type === "t3";
          var ef = Math.max(combat[esc.fireKey] || 0, combat.fireCore * 0.75) * S.settings.laser;
          var ec = combat.charge * S.settings.laser;
          var driftF = Math.sin(S.time * (isT3 ? 0.95 : 1.15) + esc.phase) * (isT3 ? 6.5 : 7.5) * scaleRef - ef * (isT3 ? 4.8 : 5.5) * scaleRef;
          var driftP = Math.cos(S.time * (isT3 ? 0.75 : 0.85) + esc.phase * 1.3) * 4.5 * scaleRef;
          var bp = transformShipUV(esc.u, esc.v, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
          var ex = bp.x + cfg.fireDir.x * driftF + perpX * driftP;
          var ey = bp.y + cfg.fireDir.y * driftF + perpY * driftP;
          var sz = esc.size * scaleRef;
          var eRoll = kin.roll * 0.85 + Math.sin(S.time * (isT3 ? 1.05 : 1.3) + esc.phase) * 0.022;
          var heading = fireAngleScreen + eRoll;
          var fx2 = Math.cos(heading), fy2 = Math.sin(heading);

          ctx.save(); ctx.translate(ex, ey);
          // 尾部离子尾焰
          ctx.save(); ctx.rotate(heading); ctx.globalCompositeOperation = "lighter";
          var tail = sz * (0.42 + 0.12 * Math.sin(S.time * 24 + esc.phase)) * (1 + S.settings.speed * 0.35 + ef * 0.35);
          var tg = ctx.createLinearGradient(-sz * 0.28, 0, -sz * 0.28 - tail, 0);
          tg.addColorStop(0, "rgba(224, 248, 255, 0.90)"); tg.addColorStop(0.35, "rgba(56, 205, 255, 0.65)"); tg.addColorStop(1, "rgba(14, 165, 233, 0)");
          ctx.strokeStyle = tg; ctx.lineWidth = Math.max(2.2, sz * (isT3 ? 0.085 : 0.075)); ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(-sz * 0.28, 0); ctx.lineTo(-sz * 0.28 - tail, 0); ctx.stroke();
          ctx.restore();
          // 透明精抠舰体
          var img = escortImgs[esc.type];
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.save(); ctx.globalCompositeOperation = "source-over"; ctx.rotate(heading - (esc.baseAngle || 0));
            var asp = img.naturalWidth / img.naturalHeight;
            var dw = asp >= 1 ? sz : sz * asp, dh = asp >= 1 ? sz / asp : sz;
            ctx.shadowColor = ef > 0.1 ? "rgba(125, 211, 252, 0.72)" : "rgba(56, 189, 248, 0.40)";
            ctx.shadowBlur = (ef > 0.1 ? 12 : 7) * scaleRef;
            ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          }
          ctx.restore();
          // 协同开火
          if (ec > 0.05 || ef > 0.04) {
            var mx = ex + fx2 * sz * (isT3 ? 0.39 : 0.36), my = ey + fy2 * sz * (isT3 ? 0.39 : 0.36);
            ctx.save(); ctx.globalCompositeOperation = "lighter";
            var gr = ((isT3 ? 13 : 10) + ec * 12 + ef * (isT3 ? 20 : 16)) * scaleRef;
            var mg = ctx.createRadialGradient(mx, my, 0.5, mx, my, gr);
            mg.addColorStop(0, "rgba(255, 255, 255, " + Math.min(1, ec * 0.6 + ef * 0.95).toFixed(4) + ")");
            mg.addColorStop(0.42, "rgba(56, 205, 255, " + Math.min(0.85, ec * 0.45 + ef * 0.75).toFixed(4) + ")");
            mg.addColorStop(1, "rgba(14, 165, 233, 0)");
            ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, gr, 0, TAU); ctx.fill();
            if (ef > 0.04) {
              var bl = ((isT3 ? 400 : 340) + esc.size * 0.9) * scaleRef * (0.85 + 0.15 * ef);
              var eex = mx + cfg.fireDir.x * bl, eey = my + cfg.fireDir.y * bl;
              var cw = Math.max(1.8, ((isT3 ? 3.2 : 2.4) + ef * (isT3 ? 2.8 : 2.2)) * scaleRef);
              var og = ctx.createLinearGradient(mx, my, eex, eey);
              og.addColorStop(0, "rgba(56, 205, 255, " + (0.72 * ef).toFixed(4) + ")"); og.addColorStop(0.55, "rgba(14, 165, 233, " + (0.42 * ef).toFixed(4) + ")"); og.addColorStop(1, "rgba(14, 165, 233, 0)");
              ctx.strokeStyle = og; ctx.lineWidth = cw * 3.4; ctx.lineCap = "round";
              ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(eex, eey); ctx.stroke();
              var mgd = ctx.createLinearGradient(mx, my, eex, eey);
              mgd.addColorStop(0, "rgba(224, 248, 255, " + (0.92 * ef).toFixed(4) + ")"); mgd.addColorStop(0.65, "rgba(125, 211, 252, " + (0.58 * ef).toFixed(4) + ")"); mgd.addColorStop(1, "rgba(56, 189, 248, 0)");
              ctx.strokeStyle = mgd; ctx.lineWidth = cw * 1.65; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(eex, eey); ctx.stroke();
              var cg2 = ctx.createLinearGradient(mx, my, eex, eey);
              cg2.addColorStop(0, "rgba(255, 255, 255, " + (0.98 * ef).toFixed(4) + ")"); cg2.addColorStop(0.7, "rgba(224, 248, 255, " + (0.72 * ef).toFixed(4) + ")"); cg2.addColorStop(1, "rgba(255, 255, 255, 0)");
              ctx.strokeStyle = cg2; ctx.lineWidth = cw * 0.72; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(eex, eey); ctx.stroke();
            }
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    function drawFxLayer(dt, kin) {
      var w = fxCanvas.width;
      var h = fxCanvas.height;
      var scaleRef = w / 960;
      if (battle) battle.prepare(w, h); else fxCtx.clearRect(0, 0, w, h);
      var combat = kin.combat;

      // 1. 推进器辉光 + 离子火星
      var nozzlePos = transformShipUV(cfg.hardpoints.nozzle.x, cfg.hardpoints.nozzle.y, w, h, kin.bobX, kin.bobY, kin.roll, kin.pitch, S.smoothX, S.smoothY);
      if(paintHue){fxCtx.save();fxCtx.filter="hue-rotate("+paintHue+"deg)"}
      drawThrusterPlume(fxCtx, nozzlePos, scaleRef, combat);
      if(paintHue)fxCtx.restore();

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
      if(!paint) drawHexShield(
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

      if(paint){
        skins.effects(fxCtx,paint,S.time,shieldCenter,h,kin.roll,hitAge,[pL,pR,pC],combat,!battle,battle?.goal);
        if(battle&&combat.fireCore>.01)battle.contact();
      }
      if(!paint||motionReduced()){

      drawLaserBeam(fxCtx, pL, combat.fireLeft, false, combat.charge * 0.72, scaleRef);
      drawLaserBeam(fxCtx, pR, combat.fireRight, false, combat.charge * 0.72, scaleRef);
      drawLaserBeam(fxCtx, pC, combat.fireCore, true, combat.charge, scaleRef);
      }

      // 4. T3/T4 甲板炮塔近防炮齐射（T1/T2 的 ciws 为空数组，直接返回）
      updateAndDrawCiws(fxCtx, w, h, kin, scaleRef);
      // 5. T5/T6 旗舰专属特效（线圈/加速环/歼星主束/鱼雷/护航机）
      drawSovereignFX(fxCtx, w, h, kin, scaleRef);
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
        var fs = compileShader(gl, gl.FRAGMENT_SHADER, paint ? skins.fragment(FS_SRC,paint,true) : FS_SRC);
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
        if(paint)skins.load(img,src);else img.src = src;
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
        ciwsTurrets: cfg.ciws.length,
        ciwsBullets: ciwsBullets.length,
        sovereign: !!cfg.sovereign,
        flagship: !!(cfg.sovereign && cfg.sovereign.flagship),
        escorts: escorts.length,
        capMissiles: capMissiles.length,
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

  // ---- 舰船 3D 素材登记表（2026-12-17；2026-12-18 改为「系 + 舰级」双条件）----
  // 单一真源：舰船系别 + 舰级 → 素材目录（color.jpg / maps.png / fallback.png / poster.webp）。
  // 2026-12-18 用户拍板：只给「护盾激光系」(shield_laser) 配动效；其它系 assetsFor 返回 null
  // （调用方留空：卡片退回原舰影 SVG / 详情显示「3D 预览 · 待接入」/ 战斗舞台不挂载）。
  // 解析优先级：① 系必须是 SHIP_LINE_ASSETS 的 key ② SHIP_ASSET_BASES[shipId] 单舰专属
  //   ③ SHIP_LINE_ASSETS[系][舰级] 按级共用 ④ 以上都没有 → null（不再借占位素材）。
  // 舰级取自 Data.Ships.shipClassOf：1=护卫舰(t1) 2=驱逐舰(t2) 3=轻巡(t3) 4=重巡(t4)
  // 5=战巡(t5) 6=超级旗舰(t6)。每做一艘新船：素材放进 assets/ships/fx/<目录>/，
  // 在 ASSET_GEOMETRY 登记该套几何，再把目录写进 SHIP_ASSET_BASES（单舰）或系表（整级）。
  var SHIP_ASSET_BASES = {
    rookie_corvette: "assets/ships/fx/t1-frigate/",
    hybrid_t25: { base:"assets/ships/fx/ma-hybrid-t2-5/", fallback:"color.webp", poster:"color.webp" },
    hybrid_t45: { base:"assets/ships/fx/ma-hybrid-t4-5/", fallback:"color.webp", poster:"color.webp" },
    hybrid_t65: { base:"assets/ships/fx/ma-hybrid-t6-5/", fallback:"color.webp", poster:"color.webp" },
    structure_hybrid_t25: { base:"assets/ships/fx/ca-hybrid-t2-5/", fallback:"color.webp", poster:"color.webp" },
    structure_hybrid_t45: { base:"assets/ships/fx/ca-hybrid-t4-5/", fallback:"color.webp", poster:"color.webp" },
    structure_hybrid_t65: { base:"assets/ships/fx/ca-hybrid-t6-5/", fallback:"color.webp", poster:"color.webp" }
  };
  // 系 + 舰级 → 素材目录。当前只配护盾激光系，其它系保持空（用户要求「暂时留空」）。
  var SHIP_LINE_ASSETS = {
    shield_laser: {
      1: "assets/ships/fx/t1-frigate/",
      2: "assets/ships/fx/t2-destroyer/",
      3: "assets/ships/fx/t3-light-cruiser/",
      4: "assets/ships/fx/t4-heavy-cruiser/",
      5: "assets/ships/fx/t5-battlecruiser/",
      6: "assets/ships/fx/t6-flagship/"
    },
    // 导弹装甲系（2026-12-18）：全新渲染器 NSK.UI.ShipFxMissile，color 为 webp、CFG 另登记
    armor_missile: {
      1: "assets/ships/fx/ma-t1-missileboat/",
      2: "assets/ships/fx/ma-t2-destroyer/",
      3: "assets/ships/fx/ma-t3-cruiser/",
      4: "assets/ships/fx/ma-t4-battleship/",
      5: "assets/ships/fx/ma-t5-battlecruiser/",
      6: "assets/ships/fx/ma-t6-flagship/"
    },
    // 结构火炮系（2026-12-18）：第三套渲染器 NSK.UI.ShipFxCannon，color.webp + CANNON_CFG
    structure_cannon: {
      1: "assets/ships/fx/ca-t1-railboat/",
      2: "assets/ships/fx/ca-t2-frigate/",
      3: "assets/ships/fx/ca-t3-cruiser/",
      4: "assets/ships/fx/ca-t4-battleship/",
      5: "assets/ships/fx/ca-t5-battlecruiser/",
      6: "assets/ships/fx/ca-t6-titan/"
    }
  };
  // 导弹装甲系逐舰级渲染参数（来自 t1_3d(1)~t6_3d(2) 样机的 CFG 行 / 常量块）。
  // 只有 style==="missile" 的船读取；T1-T5 同构，T6 多护航机。
  var MISSILE_CFG = {
    "assets/ships/fx/ma-t1-missileboat/": {"drums":[{"x":0.34,"y":0.505,"ru":0.036,"rv":0.068,"tubes":12,"name":"main","defaultSide":-1}],"vls":[],"ciws":[{"x":0.52,"y":0.69,"burstCount":3,"aimOffset":-0.1},{"x":0.558,"y":0.715,"burstCount":3,"aimOffset":0.08}],"thrusters":[{"x":0.578,"y":0.28,"size":1.05},{"x":0.742,"y":0.435,"size":1.2}],"eraZones":[{"x":0.53,"y":0.61,"nx":-0.82,"ny":0.57},{"x":0.575,"y":0.65,"nx":-0.55,"ny":0.83},{"x":0.415,"y":0.44,"nx":-0.78,"ny":-0.62}],"thermalSeams":[[[0.515,0.595],[0.555,0.56],[0.605,0.525]],[[0.445,0.515],[0.505,0.465],[0.565,0.42]]],"flares":[],"missileInterval":0.28,"heavyInterval":0,"incomingInterval":2.4,"bobAmp":5.0,"missileScale":0.78},
    "assets/ships/fx/ma-t2-destroyer/": {"drums":[{"x":0.492,"y":0.692,"ru":0.025,"rv":0.046,"tubes":12,"name":"port","defaultSide":1}],"vls":[],"ciws":[{"x":0.398,"y":0.46,"burstCount":4,"aimOffset":-0.14}],"thrusters":[{"x":0.592,"y":0.382,"size":0.9},{"x":0.738,"y":0.468,"size":1.25}],"eraZones":[{"x":0.325,"y":0.605,"nx":-0.86,"ny":0.5},{"x":0.355,"y":0.675,"nx":-0.6,"ny":0.8},{"x":0.41,"y":0.545,"nx":-0.82,"ny":-0.55}],"thermalSeams":[[[0.315,0.585],[0.358,0.535],[0.42,0.492]],[[0.455,0.435],[0.51,0.415],[0.555,0.388]]],"flares":[{"x":0.61,"y":0.415,"dx":0.48,"dy":-0.87}],"missileInterval":0.23,"heavyInterval":0,"incomingInterval":2.2,"bobAmp":4.4,"missileScale":0.86},
    "assets/ships/fx/ma-t3-cruiser/": {"drums":[{"x":0.478,"y":0.695,"ru":0.026,"rv":0.048,"tubes":12,"name":"port","defaultSide":1}],"vls":[],"ciws":[{"x":0.325,"y":0.49,"burstCount":4,"aimOffset":-0.18},{"x":0.435,"y":0.505,"burstCount":4,"aimOffset":0.14}],"thrusters":[{"x":0.625,"y":0.312,"size":0.95},{"x":0.785,"y":0.44,"size":1.3},{"x":0.788,"y":0.482,"size":1.25}],"eraZones":[{"x":0.285,"y":0.62,"nx":-0.86,"ny":0.5},{"x":0.318,"y":0.695,"nx":-0.68,"ny":0.73},{"x":0.385,"y":0.64,"nx":-0.5,"ny":0.86},{"x":0.46,"y":0.445,"nx":-0.58,"ny":-0.81}],"thermalSeams":[[[0.275,0.595],[0.322,0.545],[0.395,0.495]],[[0.482,0.392],[0.54,0.372],[0.585,0.34]],[[0.685,0.465],[0.725,0.44],[0.755,0.468]]],"flares":[{"x":0.605,"y":0.34,"dx":0.45,"dy":-0.89},{"x":0.715,"y":0.56,"dx":0.72,"dy":0.69}],"missileInterval":0.2,"heavyInterval":3.6,"incomingInterval":2.0,"bobAmp":4.0,"missileScale":0.92},
    "assets/ships/fx/ma-t4-battleship/": {"drums":[{"x":0.452,"y":0.712,"ru":0.026,"rv":0.048,"tubes":12,"name":"port","defaultSide":1}],"vls":[{"x":0.345,"y":0.555},{"x":0.385,"y":0.525},{"x":0.422,"y":0.495},{"x":0.375,"y":0.585}],"ciws":[{"x":0.34,"y":0.495,"burstCount":5,"aimOffset":-0.2},{"x":0.455,"y":0.54,"burstCount":4,"aimOffset":0.16}],"thrusters":[{"x":0.648,"y":0.295,"size":1.0},{"x":0.796,"y":0.415,"size":1.35},{"x":0.8,"y":0.46,"size":1.35}],"eraZones":[{"x":0.27,"y":0.645,"nx":-0.88,"ny":0.48},{"x":0.305,"y":0.72,"nx":-0.68,"ny":0.73},{"x":0.365,"y":0.67,"nx":-0.5,"ny":0.86},{"x":0.515,"y":0.42,"nx":-0.55,"ny":-0.83},{"x":0.735,"y":0.475,"nx":0.45,"ny":-0.89}],"thermalSeams":[[[0.262,0.625],[0.315,0.568],[0.405,0.495]],[[0.5,0.382],[0.555,0.365],[0.605,0.33]],[[0.7,0.448],[0.74,0.422],[0.772,0.452]]],"flares":[{"x":0.625,"y":0.32,"dx":0.45,"dy":-0.89},{"x":0.72,"y":0.555,"dx":0.72,"dy":0.69}],"missileInterval":0.18,"heavyInterval":2.9,"incomingInterval":1.85,"bobAmp":3.8,"missileScale":0.96},
    "assets/ships/fx/ma-t5-battlecruiser/": {"drums":[{"x":0.52,"y":0.61,"ru":0.024,"rv":0.042,"tubes":12,"name":"upper","defaultSide":-1},{"x":0.502,"y":0.728,"ru":0.024,"rv":0.042,"tubes":12,"name":"lower","defaultSide":1},{"x":0.312,"y":0.515,"ru":0.017,"rv":0.03,"tubes":8,"name":"starboard","defaultSide":-1}],"vls":[],"ciws":[{"x":0.398,"y":0.515,"burstCount":5,"aimOffset":-0.22},{"x":0.435,"y":0.472,"burstCount":5,"aimOffset":0.16}],"thrusters":[{"x":0.635,"y":0.285,"size":1.05},{"x":0.772,"y":0.402,"size":1.4},{"x":0.775,"y":0.448,"size":1.35}],"eraZones":[{"x":0.312,"y":0.64,"nx":-0.86,"ny":0.5},{"x":0.342,"y":0.725,"nx":-0.66,"ny":0.75},{"x":0.405,"y":0.675,"nx":-0.5,"ny":0.86},{"x":0.478,"y":0.42,"nx":-0.55,"ny":-0.83},{"x":0.708,"y":0.44,"nx":0.42,"ny":-0.9}],"thermalSeams":[[[0.295,0.618],[0.348,0.562],[0.425,0.5]],[[0.475,0.385],[0.535,0.365],[0.585,0.328]],[[0.672,0.435],[0.715,0.41],[0.748,0.438]]],"flares":[{"x":0.615,"y":0.31,"dx":0.45,"dy":-0.89},{"x":0.68,"y":0.61,"dx":0.72,"dy":0.69}],"missileInterval":0.16,"heavyInterval":2.4,"incomingInterval":1.7,"bobAmp":3.6,"missileScale":1.0},
    "assets/ships/fx/ma-t6-flagship/": {"drums":[{"x":0.538,"y":0.606,"ru":0.022,"rv":0.038,"tubes":12,"name":"upper","defaultSide":-1},{"x":0.539,"y":0.72,"ru":0.021,"rv":0.037,"tubes":12,"name":"lower","defaultSide":1},{"x":0.352,"y":0.466,"ru":0.015,"rv":0.026,"tubes":8,"name":"starboard","defaultSide":-1}],"vls":[],"ciws":[{"x":0.41,"y":0.468,"burstCount":5,"aimOffset":-0.22},{"x":0.448,"y":0.578,"burstCount":4,"aimOffset":0.2},{"x":0.312,"y":0.512,"burstCount":5,"aimOffset":-0.08}],"thrusters":[{"x":0.618,"y":0.292,"size":0.95},{"x":0.752,"y":0.398,"size":1.35},{"x":0.761,"y":0.436,"size":1.5},{"x":0.752,"y":0.478,"size":1.18}],"eraZones":[{"x":0.332,"y":0.612,"nx":-0.86,"ny":0.5},{"x":0.316,"y":0.69,"nx":-0.78,"ny":0.62},{"x":0.376,"y":0.724,"nx":-0.46,"ny":0.88},{"x":0.422,"y":0.648,"nx":-0.52,"ny":0.85},{"x":0.365,"y":0.532,"nx":-0.88,"ny":0.46},{"x":0.475,"y":0.395,"nx":-0.56,"ny":-0.82}],"thermalSeams":[[[0.305,0.628],[0.34,0.578],[0.398,0.522]],[[0.322,0.735],[0.352,0.675],[0.415,0.635]],[[0.46,0.392],[0.515,0.382],[0.562,0.348]],[[0.648,0.438],[0.682,0.412],[0.715,0.442]]],"flares":[{"x":0.605,"y":0.315,"dx":0.45,"dy":-0.89},{"x":0.668,"y":0.628,"dx":0.72,"dy":0.69}],"missileInterval":0.16,"heavyInterval":2.2,"incomingInterval":1.65,"bobAmp":4.2,"missileScale":1.0,"escortSrc":{"t2":"assets/ships/fx/ma-t6-flagship/esc-t2.webp?v=1","t3":"assets/ships/fx/ma-t6-flagship/esc-t3.webp?v=1"},"escorts":[{"u":0.175,"v":0.255,"size":108,"phase":0.0,"type":"t2","drumOffX":0.04,"drumOffY":0.24},{"u":0.815,"v":0.81,"size":146,"phase":2.0,"type":"t3","drumOffX":0.02,"drumOffY":0.24},{"u":0.32,"v":0.13,"size":92,"phase":4.1,"type":"t2","drumOffX":0.04,"drumOffY":0.24}]}
  };
  // 赤誓教团 × 深空前线混血舰：挂点按独立样机 1024×576 船体图归一化。
  Object.assign(MISSILE_CFG, {
    "assets/ships/fx/ma-hybrid-t2-5/": {
      drums:[{x:0.471,y:0.715,ru:0.035,rv:0.062,tubes:12,name:"double-drum",defaultSide:1}],
      vls:[{x:0.405,y:0.486},{x:0.441,y:0.448},{x:0.480,y:0.410},{x:0.334,y:0.599}],
      ciws:[{x:0.376,y:0.517,burstCount:4,aimOffset:-0.08}],
      thrusters:[{x:0.842,y:0.142,size:1.08},{x:0.908,y:0.222,size:1.2}],
      eraZones:[{x:0.337,y:0.608,nx:-0.75,ny:0.66},{x:0.410,y:0.495,nx:-0.7,ny:0.72},{x:0.547,y:0.443,nx:-0.55,ny:-0.83},{x:0.635,y:0.382,nx:0.45,ny:-0.89},{x:0.471,y:0.694,nx:-0.55,ny:0.83}],
      thermalSeams:[[[0.337,0.608],[0.410,0.520],[0.547,0.443]],[[0.390,0.750],[0.500,0.650],[0.630,0.550]]],
      flares:[{x:0.842,y:0.142,dx:0.48,dy:-0.87}],missileInterval:0.22,heavyInterval:4.4,incomingInterval:2.2,bobAmp:4.4,missileScale:0.9
    },
    "assets/ships/fx/ma-hybrid-t4-5/": {
      drums:[{x:0.454,y:0.721,ru:0.035,rv:0.062,tubes:12,name:"port-array",defaultSide:1},{x:0.259,y:0.512,ru:0.029,rv:0.050,tubes:12,name:"dorsal",defaultSide:-1}],
      vls:[{x:0.324,y:0.573},{x:0.357,y:0.542},{x:0.391,y:0.510},{x:0.301,y:0.528},{x:0.334,y:0.497},{x:0.367,y:0.465}],
      ciws:[{x:0.474,y:0.365,burstCount:5,aimOffset:-0.16},{x:0.503,y:0.425,burstCount:5,aimOffset:0.12}],
      thrusters:[{x:0.848,y:0.149,size:1.12},{x:0.923,y:0.252,size:1.3}],
      eraZones:[{x:0.322,y:0.564,nx:-0.82,ny:0.57},{x:0.444,y:0.460,nx:-0.6,ny:-0.8},{x:0.591,y:0.408,nx:-0.55,ny:-0.83},{x:0.518,y:0.660,nx:-0.45,ny:0.89},{x:0.273,y:0.677,nx:-0.68,ny:0.73}],
      thermalSeams:[[[0.256,0.650],[0.338,0.570],[0.420,0.480]],[[0.490,0.390],[0.550,0.420],[0.650,0.460]],[[0.685,0.500],[0.745,0.470],[0.790,0.500]]],
      flares:[{x:0.848,y:0.149,dx:0.45,dy:-0.89},{x:0.712,y:0.570,dx:0.72,dy:0.69}],missileInterval:0.17,heavyInterval:2.8,incomingInterval:1.8,bobAmp:3.8,missileScale:1.0
    },
    "assets/ships/fx/ma-hybrid-t6-5/": {
      drums:[{x:0.464,y:0.729,ru:0.031,rv:0.054,tubes:12,name:"lower-port",defaultSide:1},{x:0.459,y:0.830,ru:0.030,rv:0.052,tubes:12,name:"lower-aft",defaultSide:1},{x:0.705,y:0.656,ru:0.031,rv:0.054,tubes:12,name:"lower-starboard",defaultSide:-1},{x:0.703,y:0.738,ru:0.030,rv:0.052,tubes:12,name:"upper-starboard",defaultSide:-1},{x:0.415,y:0.292,ru:0.024,rv:0.042,tubes:12,name:"upper-dorsal",defaultSide:-1},{x:0.269,y:0.500,ru:0.024,rv:0.042,tubes:12,name:"spine",defaultSide:1}],
      vls:[{x:0.435,y:0.403},{x:0.506,y:0.455},{x:0.474,y:0.547},{x:0.555,y:0.500},{x:0.633,y:0.552},{x:0.391,y:0.495}],
      ciws:[{x:0.347,y:0.639,burstCount:5,aimOffset:-0.2},{x:0.402,y:0.576,burstCount:5,aimOffset:0.08},{x:0.435,y:0.594,burstCount:5,aimOffset:0.16},{x:0.486,y:0.385,burstCount:5,aimOffset:-0.16},{x:0.840,y:0.417,burstCount:5,aimOffset:0.2}],
      thrusters:[{x:0.752,y:0.125,size:1.12},{x:0.806,y:0.149,size:1.25},{x:0.871,y:0.222,size:1.4},{x:0.926,y:0.321,size:1.5}],
      eraZones:[{x:0.332,y:0.642,nx:-0.84,ny:0.54},{x:0.483,y:0.486,nx:-0.62,ny:-0.78},{x:0.625,y:0.382,nx:-0.5,ny:-0.86},{x:0.547,y:0.677,nx:-0.45,ny:0.89},{x:0.742,y:0.538,nx:0.72,ny:0.69}],
      thermalSeams:[[[0.300,0.635],[0.360,0.565],[0.430,0.500]],[[0.315,0.760],[0.390,0.660],[0.470,0.580]],[[0.450,0.400],[0.505,0.455],[0.550,0.540]],[[0.633,0.420],[0.666,0.465],[0.700,0.500]]],
      flares:[{x:0.752,y:0.125,dx:0.45,dy:-0.89},{x:0.700,y:0.630,dx:0.72,dy:0.69}],missileInterval:0.13,heavyInterval:1.9,incomingInterval:1.5,bobAmp:3.2,missileScale:1.12
    }
  });
  // 结构火炮系逐舰级渲染参数（来自 t1_3d(2)~t6_3d(3) 样机的 CFG 行）。
  // 只有 style==="cannon" 的船读取；T5/T6 多工程无人机与僚机编队。
  var CANNON_CFG = {
    "assets/ships/fx/ca-t1-railboat/": {"tier":"T1","mode":"single","fireInterval":0.95,"chargeDur":0.3,"recoilKick":7.5,"recoilDecay":3.4,"blastSize":46,"shellLen":28,"shellWid":4.8,"shellSpd":1480,"smokeCount":4,"steamStrength":0.45,"casingLen":9,"casingWid":3.4,"muzzles":[{"x":0.342,"y":0.618}],"coils":[{"x":0.468,"y":0.502,"r":14},{"x":0.422,"y":0.545,"r":13}],"steamVents":[{"x":0.395,"y":0.495,"dir":-1},{"x":0.455,"y":0.59,"dir":1}],"ejectPort":{"x":0.495,"y":0.478},"secTurrets":[],"thrusters":[{"x":0.678,"y":0.32,"size":1.02},{"x":0.692,"y":0.405,"size":0.52}],"hullZones":[{"x":0.34,"y":0.52,"nx":-0.82,"ny":-0.57},{"x":0.44,"y":0.655,"nx":-0.55,"ny":0.83},{"x":0.545,"y":0.395,"nx":-0.6,"ny":-0.8},{"x":0.62,"y":0.465,"nx":-0.4,"ny":0.91}]},
    "assets/ships/fx/ca-t2-frigate/": {"tier":"T2","mode":"single","fireInterval":1.25,"chargeDur":0.42,"recoilKick":10.0,"recoilDecay":2.9,"blastSize":58,"shellLen":34,"shellWid":5.8,"shellSpd":1440,"smokeCount":6,"steamStrength":0.6,"casingLen":11,"casingWid":4.0,"muzzles":[{"x":0.352,"y":0.642}],"coils":[{"x":0.482,"y":0.525,"r":17},{"x":0.435,"y":0.568,"r":16}],"steamVents":[{"x":0.415,"y":0.515,"dir":-1},{"x":0.475,"y":0.618,"dir":1}],"ejectPort":{"x":0.505,"y":0.495},"secTurrets":[],"thrusters":[{"x":0.665,"y":0.275,"size":0.88},{"x":0.72,"y":0.345,"size":1.05},{"x":0.715,"y":0.41,"size":0.85}],"hullZones":[{"x":0.365,"y":0.555,"nx":-0.82,"ny":-0.57},{"x":0.455,"y":0.675,"nx":-0.55,"ny":0.83},{"x":0.555,"y":0.375,"nx":-0.6,"ny":-0.8},{"x":0.635,"y":0.47,"nx":-0.4,"ny":0.91}]},
    "assets/ships/fx/ca-t3-cruiser/": {"tier":"T3","mode":"single","fireInterval":1.55,"chargeDur":0.55,"recoilKick":13.0,"recoilDecay":2.4,"blastSize":72,"shellLen":40,"shellWid":7.2,"shellSpd":1390,"smokeCount":8,"steamStrength":0.78,"casingLen":13,"casingWid":4.8,"muzzles":[{"x":0.318,"y":0.658}],"coils":[{"x":0.475,"y":0.518,"r":19},{"x":0.425,"y":0.562,"r":20},{"x":0.375,"y":0.608,"r":18}],"steamVents":[{"x":0.37,"y":0.515,"dir":-1},{"x":0.455,"y":0.445,"dir":-1},{"x":0.455,"y":0.64,"dir":1},{"x":0.535,"y":0.585,"dir":1}],"ejectPort":{"x":0.495,"y":0.495},"secTurrets":[{"x":0.455,"y":0.338,"cd":0.35},{"x":0.642,"y":0.505,"cd":0.75}],"thrusters":[{"x":0.635,"y":0.255,"size":0.92},{"x":0.708,"y":0.325,"size":1.15},{"x":0.718,"y":0.398,"size":1.08}],"hullZones":[{"x":0.315,"y":0.56,"nx":-0.85,"ny":-0.52},{"x":0.41,"y":0.695,"nx":-0.55,"ny":0.83},{"x":0.54,"y":0.385,"nx":-0.6,"ny":-0.8},{"x":0.615,"y":0.485,"nx":-0.4,"ny":0.91}]},
    "assets/ships/fx/ca-t4-battleship/": {"tier":"T4","mode":"twin_stagger","fireInterval":1.8,"chargeDur":0.62,"recoilKick":13.5,"recoilDecay":2.3,"blastSize":70,"shellLen":40,"shellWid":7.2,"shellSpd":1400,"smokeCount":7,"steamStrength":0.85,"casingLen":13,"casingWid":4.8,"muzzles":[{"x":0.295,"y":0.625},{"x":0.342,"y":0.678}],"coils":[{"x":0.455,"y":0.495,"r":19},{"x":0.41,"y":0.535,"r":20},{"x":0.488,"y":0.555,"r":19},{"x":0.435,"y":0.602,"r":20}],"steamVents":[{"x":0.345,"y":0.51,"dir":-1},{"x":0.44,"y":0.425,"dir":-1},{"x":0.45,"y":0.68,"dir":1},{"x":0.545,"y":0.615,"dir":1}],"ejectPort":{"x":0.495,"y":0.485},"secTurrets":[{"x":0.425,"y":0.315,"cd":0.3},{"x":0.648,"y":0.512,"cd":0.7}],"thrusters":[{"x":0.635,"y":0.242,"size":1.0},{"x":0.705,"y":0.308,"size":1.24},{"x":0.732,"y":0.375,"size":1.24},{"x":0.71,"y":0.445,"size":0.95}],"hullZones":[{"x":0.28,"y":0.575,"nx":-0.85,"ny":-0.52},{"x":0.405,"y":0.725,"nx":-0.55,"ny":0.83},{"x":0.52,"y":0.375,"nx":-0.6,"ny":-0.8},{"x":0.605,"y":0.525,"nx":-0.4,"ny":0.91}]},
    "assets/ships/fx/ca-t5-battlecruiser/": {"tier":"T5","mode":"tri_stagger","fireInterval":2.05,"chargeDur":0.72,"recoilKick":14.5,"recoilDecay":2.2,"muzzles":[{"x":0.268,"y":0.662},{"x":0.292,"y":0.676},{"x":0.292,"y":0.718}],"coils":[{"x":0.525,"y":0.46,"r":20},{"x":0.468,"y":0.505,"r":22},{"x":0.415,"y":0.55,"r":24},{"x":0.36,"y":0.595,"r":22}],"steamVents":[{"x":0.34,"y":0.515,"dir":-1},{"x":0.44,"y":0.435,"dir":-1},{"x":0.455,"y":0.635,"dir":1},{"x":0.545,"y":0.575,"dir":1}],"ejectPort":{"x":0.495,"y":0.465},"secTurrets":[{"x":0.482,"y":0.32,"cd":0.25},{"x":0.578,"y":0.285,"cd":0.65},{"x":0.688,"y":0.475,"cd":0.45},{"x":0.728,"y":0.435,"cd":0.85}],"thrusters":[{"x":0.725,"y":0.195,"size":1.05},{"x":0.798,"y":0.255,"size":1.32},{"x":0.818,"y":0.338,"size":1.38},{"x":0.805,"y":0.402,"size":1.12}],"hullZones":[{"x":0.265,"y":0.585,"nx":-0.85,"ny":0.52},{"x":0.385,"y":0.725,"nx":-0.55,"ny":0.83},{"x":0.435,"y":0.465,"nx":-0.68,"ny":-0.73},{"x":0.575,"y":0.545,"nx":-0.4,"ny":0.91},{"x":0.635,"y":0.33,"nx":-0.5,"ny":-0.86}],"droneHome":[{"u":0.46,"v":0.38,"ru":0.08,"rv":0.05,"sp":0.55,"ph":0.0},{"u":0.52,"v":0.6,"ru":0.09,"rv":0.05,"sp":0.48,"ph":3.1}],"escorts":[]},
    "assets/ships/fx/ca-t6-titan/": {"tier":"T6","mode":"planet_cracker","fireInterval":2.35,"chargeDur":0.95,"recoilKick":22.0,"recoilDecay":1.65,"muzzles":[{"x":0.296,"y":0.662}],"coils":[{"x":0.498,"y":0.488,"r":24},{"x":0.44,"y":0.538,"r":28},{"x":0.415,"y":0.562,"r":32},{"x":0.365,"y":0.605,"r":28},{"x":0.315,"y":0.648,"r":26}],"steamVents":[{"x":0.315,"y":0.53,"dir":-1},{"x":0.415,"y":0.455,"dir":-1},{"x":0.495,"y":0.405,"dir":-1},{"x":0.425,"y":0.668,"dir":1},{"x":0.525,"y":0.605,"dir":1},{"x":0.595,"y":0.545,"dir":1}],"ejectPort":{"x":0.505,"y":0.468},"secTurrets":[{"x":0.445,"y":0.345,"cd":0.2},{"x":0.505,"y":0.315,"cd":0.55},{"x":0.565,"y":0.295,"cd":0.9},{"x":0.668,"y":0.515,"cd":0.35},{"x":0.715,"y":0.48,"cd":0.7},{"x":0.755,"y":0.445,"cd":1.05}],"thrusters":[{"x":0.742,"y":0.188,"size":1.15},{"x":0.818,"y":0.258,"size":1.48},{"x":0.838,"y":0.34,"size":1.58},{"x":0.822,"y":0.405,"size":1.25}],"hullZones":[{"x":0.242,"y":0.625,"nx":-0.88,"ny":0.48},{"x":0.352,"y":0.755,"nx":-0.55,"ny":0.83},{"x":0.42,"y":0.44,"nx":-0.68,"ny":-0.73},{"x":0.575,"y":0.585,"nx":-0.4,"ny":0.91},{"x":0.625,"y":0.31,"nx":-0.5,"ny":-0.86}],"droneHome":[{"u":0.52,"v":0.31,"ru":0.08,"rv":0.04,"sp":0.52,"ph":0.0},{"u":0.39,"v":0.52,"ru":0.07,"rv":0.05,"sp":0.62,"ph":2.1},{"u":0.57,"v":0.6,"ru":0.09,"rv":0.05,"sp":0.46,"ph":4.2}],"escorts":[{"u":0.155,"v":0.225,"size":106,"phase":0.0,"type":"t2"},{"u":0.83,"v":0.82,"size":144,"phase":2.1,"type":"t3"},{"u":0.295,"v":0.115,"size":90,"phase":4.2,"type":"t2"}],"escortSrc":{"t2":"assets/ships/fx/ca-t6-titan/esc-t2.webp?v=1","t3":"assets/ships/fx/ca-t6-titan/esc-t3.webp?v=1"}}
  };
  // 静默集群结构火炮混血舰：由独立 HTML 样机贴图置入 16:9 舰战画布，挂点按补边后的 UV 登记。
  Object.assign(CANNON_CFG, {
    "assets/ships/fx/ca-hybrid-t2-5/": {
      tier:"T2.5", mode:"twin_stagger", fireInterval:1.55, chargeDur:0.46, recoilKick:9.5, recoilDecay:2.8,
      blastSize:58, shellLen:34, shellWid:5.8, shellSpd:1440, smokeCount:6, steamStrength:0.58, casingLen:11, casingWid:4,
      muzzles:[{x:0.227,y:0.735},{x:0.246,y:0.735}],
      coils:[{x:0.512,y:0.365,r:17},{x:0.476,y:0.405,r:15}],
      steamVents:[{x:0.218,y:0.69,dir:-1},{x:0.252,y:0.78,dir:1}],
      ejectPort:{x:0.259,y:0.705},
      secTurrets:[{x:0.142,y:0.705,cd:0.35},{x:0.260,y:0.865,cd:0.8}],
      thrusters:[{x:0.677,y:0.125,size:1.02},{x:0.787,y:0.215,size:1.14}],
      hullZones:[{x:0.30,y:0.58,nx:-0.82,ny:-0.57},{x:0.47,y:0.68,nx:-0.55,ny:0.83},{x:0.59,y:0.38,nx:-0.6,ny:-0.8}]
    },
    "assets/ships/fx/ca-hybrid-t4-5/": {
      tier:"T4.5", mode:"tri_stagger", fireInterval:1.98, chargeDur:0.68, recoilKick:15.5, recoilDecay:2.1,
      blastSize:76, shellLen:45, shellWid:7.6, shellSpd:1410, smokeCount:8, steamStrength:0.82, casingLen:14, casingWid:4.8,
      muzzles:[{x:0.184,y:0.745},{x:0.192,y:0.745},{x:0.200,y:0.745}],
      coils:[{x:0.399,y:0.605,r:24},{x:0.435,y:0.57,r:21},{x:0.466,y:0.53,r:19}],
      steamVents:[{x:0.19,y:0.70,dir:-1},{x:0.23,y:0.76,dir:1},{x:0.36,y:0.62,dir:-1},{x:0.45,y:0.52,dir:1}],
      ejectPort:{x:0.225,y:0.70},
      secTurrets:[{x:0.264,y:0.255,cd:0.25},{x:0.335,y:0.175,cd:0.55},{x:0.420,y:0.115,cd:0.85},{x:0.690,y:0.790,cd:0.4},{x:0.758,y:0.695,cd:0.7},{x:0.800,y:0.595,cd:1.0}],
      thrusters:[{x:0.720,y:0.115,size:1.08},{x:0.817,y:0.215,size:1.22},{x:0.834,y:0.315,size:1.1}],
      hullZones:[{x:0.28,y:0.60,nx:-0.85,ny:-0.52},{x:0.40,y:0.72,nx:-0.55,ny:0.83},{x:0.54,y:0.37,nx:-0.6,ny:-0.8},{x:0.72,y:0.48,nx:-0.4,ny:0.91}]
    },
    "assets/ships/fx/ca-hybrid-t6-5/": {
      tier:"T6.5", mode:"planet_cracker", fireInterval:2.65, chargeDur:1.05, recoilKick:25, recoilDecay:1.55,
      blastSize:112, shellLen:64, shellWid:11, shellSpd:1580, smokeCount:12, steamStrength:1.05, casingLen:18, casingWid:6,
      muzzles:[{x:0.168,y:0.795}],
      coils:[{x:0.622,y:0.305,r:37},{x:0.48,y:0.49,r:29},{x:0.42,y:0.57,r:32},{x:0.33,y:0.65,r:29},{x:0.25,y:0.72,r:24}],
      steamVents:[{x:0.19,y:0.76,dir:-1},{x:0.26,y:0.70,dir:-1},{x:0.35,y:0.62,dir:-1},{x:0.44,y:0.54,dir:1},{x:0.52,y:0.46,dir:1}],
      ejectPort:{x:0.22,y:0.77},
      secTurrets:[{x:0.163,y:0.415,cd:0.2},{x:0.350,y:0.230,cd:0.5},{x:0.552,y:0.875,cd:0.8},{x:0.748,y:0.700,cd:1.1}],
      thrusters:[{x:0.776,y:0.105,size:1.15},{x:0.875,y:0.195,size:1.38},{x:0.898,y:0.295,size:1.42}],
      hullZones:[{x:0.25,y:0.66,nx:-0.88,ny:0.48},{x:0.36,y:0.76,nx:-0.55,ny:0.83},{x:0.43,y:0.44,nx:-0.68,ny:-0.73},{x:0.59,y:0.59,nx:-0.4,ny:0.91},{x:0.70,y:0.34,nx:-0.5,ny:-0.86}],
      droneHome:[{u:0.52,v:0.31,ru:0.08,rv:0.04,sp:0.52,ph:0},{u:0.39,v:0.52,ru:0.07,rv:0.05,sp:0.62,ph:2.1},{u:0.57,v:0.6,ru:0.09,rv:0.05,sp:0.46,ph:4.2}],
      escorts:[{u:0.155,v:0.225,size:106,phase:0,type:"t2"},{u:0.83,v:0.82,size:144,phase:2.1,type:"t3"},{u:0.295,v:0.115,size:90,phase:4.2,type:"t2"}]
    }
  });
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
    },
    "assets/ships/fx/t3-light-cruiser/": {
      hardpoints: {
        prongLeft: { x: 0.278, y: 0.770 },
        prongRight: { x: 0.292, y: 0.785 },
        bowSlot: { x: 0.262, y: 0.785 },
        nozzle: { x: 0.680, y: 0.305 }
      },
      shieldCenter: { x: 0.502, y: 0.495 },
      shieldRadius: { rx: 0.495, ry: 0.348 },
      fireDir: { x: -0.788, y: 0.616 },
      bob: { xFreq: 1.75, xAmp: 0.0055, yFreq: 1.85, yAmp: 0.0085 },
      ciws: [
        { x: 0.365, y: 0.628, angleBias: 0.00, sweep: 0.07, heavy: true, rate: 7.8, phase: 0.00 },
        { x: 0.455, y: 0.495, angleBias: -0.01, sweep: 0.07, heavy: true, rate: 6.8, phase: 0.16 },
        { x: 0.375, y: 0.405, angleBias: -0.14, sweep: 0.18, heavy: false, rate: 12.0, phase: 0.08 },
        { x: 0.515, y: 0.545, angleBias: 0.16, sweep: 0.20, heavy: false, rate: 12.5, phase: 0.24 }
      ]
    },
    "assets/ships/fx/t4-heavy-cruiser/": {
      hardpoints: {
        prongLeft: { x: 0.285, y: 0.752 },
        prongRight: { x: 0.328, y: 0.790 },
        bowSlot: { x: 0.308, y: 0.772 },
        nozzle: { x: 0.648, y: 0.295 }
      },
      shieldCenter: { x: 0.502, y: 0.492 },
      shieldRadius: { rx: 0.488, ry: 0.372 },
      fireDir: { x: -0.709, y: 0.705 },
      bob: { xFreq: 1.75, xAmp: 0.0055, yFreq: 1.85, yAmp: 0.0085 },
      ciws: [
        { x: 0.362, y: 0.652, angleBias: 0.00, sweep: 0.09, heavy: true, rate: 7.5, phase: 0.00 },
        { x: 0.422, y: 0.545, angleBias: -0.02, sweep: 0.08, heavy: true, rate: 6.5, phase: 0.14 },
        { x: 0.354, y: 0.525, angleBias: -0.22, sweep: 0.24, heavy: false, rate: 13.0, phase: 0.05 },
        { x: 0.456, y: 0.585, angleBias: 0.20, sweep: 0.22, heavy: false, rate: 13.5, phase: 0.21 },
        { x: 0.486, y: 0.542, angleBias: 0.32, sweep: 0.26, heavy: false, rate: 12.0, phase: 0.33 }
      ]
    },
    "assets/ships/fx/t5-battlecruiser/": {
      hardpoints: {
        prongLeft: { x: 0.253, y: 0.733 },
        prongRight: { x: 0.302, y: 0.790 },
        bowSlot: { x: 0.322, y: 0.692 },
        nozzle: { x: 0.692, y: 0.300 }
      },
      shieldCenter: { x: 0.492, y: 0.516 },
      shieldRadius: { rx: 0.665, ry: 0.393 },
      fireDir: { x: -0.777, y: 0.629 },
      bob: { xFreq: 1.75, xAmp: 0.0055, yFreq: 1.55, yAmp: 0.0068 },
      ciws: [
        { x: 0.371, y: 0.332, angleBias: -0.05, sweep: 0.08, heavy: true, rate: 7.0, phase: 0.00 },
        { x: 0.695, y: 0.610, angleBias: 0.04, sweep: 0.08, heavy: true, rate: 7.0, phase: 0.14 },
        { x: 0.458, y: 0.371, angleBias: -0.14, sweep: 0.16, heavy: false, rate: 12.0, phase: 0.05 },
        { x: 0.569, y: 0.463, angleBias: 0.14, sweep: 0.16, heavy: false, rate: 12.0, phase: 0.19 },
        { x: 0.490, y: 0.606, angleBias: 0.22, sweep: 0.20, heavy: false, rate: 13.0, phase: 0.09 },
        { x: 0.520, y: 0.586, angleBias: 0.28, sweep: 0.22, heavy: false, rate: 13.0, phase: 0.26 }
      ],
      beamLen: { core: 590, normal: 495 },
      coreW: { core: 8.2, normal: 4.0 },
      beamWide: true,
      goldGlow: 0.24,
      sovereign: {
        bowRing: { x: 0.398, y: 0.627 },
        spineCoils: [[0.493, 0.488], [0.466, 0.516], [0.439, 0.545], [0.414, 0.574]],
        flagship: false, torpedoes: false, escorts: [], escortSrc: {},
        shockSpan: 52, spiralLen: 440, ringCount: 3, ringGrow: 18, arcAmp: 11
      }
    },
    "assets/ships/fx/t6-flagship/": {
      hardpoints: {
        prongLeft: { x: 0.239, y: 0.729 },
        prongRight: { x: 0.290, y: 0.793 },
        bowSlot: { x: 0.344, y: 0.656 },
        nozzle: { x: 0.729, y: 0.328 }
      },
      shieldCenter: { x: 0.510, y: 0.554 },
      shieldRadius: { rx: 0.638, ry: 0.381 },
      fireDir: { x: -0.816, y: 0.577 },
      bob: { xFreq: 1.75, xAmp: 0.0055, yFreq: 1.25, yAmp: 0.0052 },
      ciws: [
        { x: 0.538, y: 0.584, angleBias: 0.18, sweep: 0.20, heavy: false, rate: 13.5, phase: 0.00 },
        { x: 0.563, y: 0.568, angleBias: 0.24, sweep: 0.22, heavy: false, rate: 13.5, phase: 0.12 },
        { x: 0.587, y: 0.552, angleBias: 0.30, sweep: 0.24, heavy: false, rate: 13.0, phase: 0.24 },
        { x: 0.432, y: 0.400, angleBias: -0.10, sweep: 0.14, heavy: true, rate: 7.5, phase: 0.08 },
        { x: 0.651, y: 0.512, angleBias: 0.12, sweep: 0.14, heavy: true, rate: 7.5, phase: 0.20 }
      ],
      beamLen: { core: 640, normal: 520 },
      coreW: { core: 10.5, normal: 4.6 },
      beamWide: true,
      goldGlow: 0.34,
      sovereign: {
        bowRing: { x: 0.416, y: 0.624 },
        spineCoils: [[0.464, 0.548], [0.424, 0.588], [0.384, 0.624]],
        flagship: true, torpedoes: true,
        escortSrc: { t2: "assets/ships/fx/t6-flagship/esc-t2.png?v=1", t3: "assets/ships/fx/t6-flagship/esc-t3.png?v=1" },
        escorts: [
          { u: 0.23, v: 0.25, size: 84, phase: 0.0, fireKey: "fireLeft", type: "t2", baseAngle: Math.atan2(0.711, -0.703) },
          { u: 0.77, v: 0.79, size: 112, phase: 2.1, fireKey: "fireRight", type: "t3", baseAngle: Math.atan2(0.616, -0.788) },
          { u: 0.41, v: 0.13, size: 72, phase: 4.2, fireKey: "fireCore", type: "t2", baseAngle: Math.atan2(0.711, -0.703) }
        ],
        shockSpan: 72, spiralLen: 560, ringCount: 5, ringGrow: 28, arcAmp: 18
      }
    }
  };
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
  function shipClassOfSafe(shipId) {
    try {
      var Ships = root.Data && root.Data.Ships;
      if (Ships && typeof Ships.shipClassOf === "function") return Ships.shipClassOf(shipId) || 0;
    } catch (e) { /* 数据模块未加载时按无级处理 */ }
    return 0;
  }
  function shipLineOfSafe(shipId) {
    try {
      var Ships = root.Data && root.Data.Ships;
      if (Ships && typeof Ships.shipLineOf === "function") return Ships.shipLineOf(shipId) || "";
    } catch (e) { /* 数据模块未加载时按无系处理 */ }
    return "";
  }
  function assetsFor(shipId) {
    if (Object.hasOwn(root.UI.CarrierFx?.fleet || {}, shipId)) {
      const base = "assets/ships/fx/" + shipId + "/";
      return { style: "carrier", source: "ship", base, poster: base + "poster.webp",
        fxOptions: { carrierId: shipId, fireDir: { x: -1, y: .42 } } };
    }
    const industry = root.UI.IndustrialFx?.fleet[shipId];
    if (industry?.base) return {
      style: "industrial", base: industry.base, source: "ship",
      label: industry.archaeology ? "考古" : industry.command ? "工业指挥" : industry.gas ? "采气" : "采矿",
      poster: industry.base + "poster.webp?v=2",
      fxOptions: { industrialId: shipId }
    };
    // 系是第一道门：未列入 SHIP_LINE_ASSETS 的系（装甲导弹/结构火炮/工业/考古/特殊）一律留空
    var line = shipLineOfSafe(shipId);
    var assetDef = SHIP_ASSET_BASES[shipId] || null;
    var base = normBase(assetDef);
    if (base && MISSILE_CFG[base]) line = "armor_missile";
    if (base && CANNON_CFG[base]) line = "structure_cannon";
    // 未加载母舰模块时保留同级护盾舰兜底。
    if(line==="drone_carrier")line="shield_laser";
    var lineTable = SHIP_LINE_ASSETS[line];
    if (!lineTable) return null;
    var cls = shipClassOfSafe(shipId);
    var source = base ? "ship" : "";
    if (!base) {
      base = normBase(cls && lineTable[cls]);
      if (base) source = "class";
    }
    if (!base) return null;   // 系内但该舰级暂无素材 → 留空，不再借占位
    var g = ASSET_GEOMETRY[base] || {};
    var geom = {
      hardpoints: mergeNested(DEFAULTS.hardpoints, g.hardpoints),
      shieldCenter: pointCopy(g.shieldCenter || DEFAULTS.shieldCenter),
      shieldRadius: mergeNested(DEFAULTS.shieldRadius, g.shieldRadius),
      bowGlowCenter: pointCopy(g.bowGlowCenter || DEFAULTS.bowGlowCenter),
      fireDir: pointCopy(g.fireDir || DEFAULTS.fireDir),
      bob: mergeNested(DEFAULTS.bob, g.bob),
      ciws: (g.ciws || []).slice(),
      sovereign: g.sovereign || null,
      beamLen: mergeNested(DEFAULTS.beamLen, g.beamLen),
      coreW: mergeNested(DEFAULTS.coreW, g.coreW),
      beamWide: !!g.beamWide,
      goldGlow: isFinite(g.goldGlow) ? g.goldGlow : DEFAULTS.goldGlow
    };
    // 系风格：laser=ShipFx(color.jpg) / missile=ShipFxMissile(color.webp) / cannon=ShipFxCannon(color.webp)
    var style = line === "armor_missile" ? "missile" : (line === "structure_cannon" ? "cannon" : "laser");
    var isWebp = style !== "laser";
    var color = base + (isWebp ? "color.webp?v=1" : "color.jpg?v=1");
    var maps = base + "maps.png?v=1";
    var fallback = assetDef && assetDef.fallback ? base + assetDef.fallback + "?v=1" : base + "fallback.png?v=1";
    var mc = style === "missile" ? (MISSILE_CFG[base] || null) : null;
    var cc = style === "cannon" ? (CANNON_CFG[base] || null) : null;
    return {
      base: base,
      dedicated: true,                        // 走到这里都算有专属素材（单舰或本系本舰级）
      source: source,                         // "ship" | "class"
      line: line,
      shipClass: cls,
      style: style,                           // "laser" | "missile" | "cannon" → 挂载点据此选渲染模块
      missileCfg: mc,
      cannonCfg: cc,
      color: color,
      maps: maps,
      fallback: fallback,
      poster: assetDef && assetDef.poster ? base + assetDef.poster + "?v=1" : base + "poster.webp?v=1",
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
        bob: geom.bob,
        ciws: geom.ciws,
        sovereign: geom.sovereign,
        beamLen: geom.beamLen,
        coreW: geom.coreW,
        beamWide: geom.beamWide,
        goldGlow: geom.goldGlow,
        missileCfg: mc,
        cannonCfg: cc
      }
    };
  }

  root.UI.ShipFx = {
    mount: mount,
    assetsFor: assetsFor,
    SHIP_ASSET_BASES: SHIP_ASSET_BASES,
    SHIP_LINE_ASSETS: SHIP_LINE_ASSETS,
    SHIP_MISSILE_CFG: MISSILE_CFG,
    SHIP_CANNON_CFG: CANNON_CFG,
    ASSET_GEOMETRY: ASSET_GEOMETRY
  };
})();
