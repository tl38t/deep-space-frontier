/* ============================================================================
 * ShipFxMissile —— 导弹装甲系舰船 2.5D 动效渲染模块（2026-12-18）
 * 从 t1_3d(1)~t6_3d(2) 样机拆出：与 ShipFx（护盾激光系）不同的渲染器。
 *   - 贴图 1024×576，maps 通道 R=深度 / G=金属 / B=自发光 / A=透明；color.webp 自带 alpha
 *   - 特效：巨型弹鼓导弹齐射 / 超重巨弹 / VLS 垂发 / CIWS 短点射 / ERA 爆反装甲 /
 *           热纹 / 热诱弹 / 化学推进尾焰 / T6 护航机编队
 *   - 没有六边形护盾：hit() 触发 ERA 爆反受击（替代护盾涟漪）
 *   - 背景星默认关闭（游戏宿主自带背景，透明底两层 canvas）
 *
 * 接口与 NSK.UI.ShipFx 完全一致（便于三处挂载点按 style 切换）：
 *   var fx = NSK.UI.ShipFxMissile.mount(container, {
 *     color, maps, fallback, missileCfg: {...},
 *     mode: "float" | "attack", pointerTilt, tapShieldHit, maxDpr, mobileMaxDpr,
 *     onPhase, onStats, onFallback, onReady
 *   });
 *   fx.fire(); fx.hit(); fx.setActive(false); fx.resize(); fx.destroy(); fx.getState();
 * ========================================================================== */
(function () {
  "use strict";

  var root = window.NSK = window.NSK || {};
  root.UI = root.UI || {};

  var TAU = Math.PI * 2;
  var FIRE_DX = -0.870;
  var FIRE_DY = 0.493;
  var FIRE_ANGLE = Math.atan2(FIRE_DY, FIRE_DX);

  var DEFAULTS = {
    mode: "float",
    color: "",
    maps: "",
    fallback: "",
    missileCfg: null,
    pointerTilt: true,
    tapShieldHit: true,
    maxDpr: 2,
    mobileMaxDpr: 1.5,
    background: false,       // 背景星默认关（宿主提供背景）
    onPhase: null,
    onStats: null,
    onFallback: null,
    onReady: null
  };

  function mergeOptions(options) {
    var o = options || {};
    var out = {};
    for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) out[k] = DEFAULTS[k];
    for (var k2 in o) if (Object.prototype.hasOwnProperty.call(o, k2)) out[k2] = o[k2];
    return out;
  }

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
    "precision highp float;",
    "varying vec2 vUv;",
    "uniform sampler2D uColorTex;",
    "uniform sampler2D uMapsTex;",
    "uniform vec2 uParallax;",
    "uniform vec2 uBob;",
    "uniform float uRoll;",
    "uniform float uDepth;",
    "uniform float uTime;",
    "uniform float uCombat;",
    "uniform float uArmorHeat;",
    "uniform vec2 uTexel;",
    "vec2 rotateUV(vec2 uv, float a) {",
    "  vec2 p = uv - 0.5;",
    "  float c = cos(a), s = sin(a);",
    "  return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;",
    "}",
    "void main() {",
    "  vec2 uv = rotateUV(vUv - uBob, -uRoll);",
    "  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;",
    "  vec2 pOff = uParallax * (0.016 * uDepth);",
    "  float h0 = texture2D(uMapsTex, uv).r;",
    "  vec2 uvP = uv + pOff * (h0 - 0.35);",
    "  float h1 = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0)).r;",
    "  uvP = uv + pOff * (0.5 * (h0 + h1) - 0.35);",
    "  vec4 col = texture2D(uColorTex, clamp(uvP, 0.0, 1.0));",
    "  vec4 maps = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0));",
    "  float alpha = maps.a;",
    "  if (alpha < 0.02) discard;",
    "  float depth = maps.r;",
    "  float metallic = maps.g;",
    "  float emissive = maps.b;",
    "  float dL = texture2D(uMapsTex, clamp(uvP - vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;",
    "  float dR = texture2D(uMapsTex, clamp(uvP + vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;",
    "  float dU = texture2D(uMapsTex, clamp(uvP - vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;",
    "  float dD = texture2D(uMapsTex, clamp(uvP + vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;",
    "  vec3 N = normalize(vec3((dL - dR) * 3.8, (dU - dD) * 3.8, 0.55));",
    "  vec3 L1 = normalize(vec3(-0.55 + uParallax.x * 0.45, -0.58 + uParallax.y * 0.45, 0.78));",
    "  vec3 L2 = normalize(vec3(-0.75, 0.48, 0.45));",
    "  vec3 V = vec3(0.0, 0.0, 1.0);",
    "  float diff1 = max(dot(N, L1), 0.0);",
    "  vec3 H1 = normalize(L1 + V);",
    "  float spec1 = pow(max(dot(N, H1), 0.0), 22.0) * metallic;",
    "  float firePulse = (0.55 + 0.45 * sin(uTime * 11.0) * sin(uTime * 6.3)) * uCombat;",
    "  float diffFire = max(dot(N, L2), 0.0) * firePulse;",
    "  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);",
    "  vec3 base = col.rgb * (0.80 + 0.34 * diff1);",
    "  base += vec3(1.0, 0.92, 0.84) * spec1 * 0.42;",
    "  base += vec3(1.0, 0.44, 0.12) * diffFire * (0.28 + 0.25 * metallic);",
    "  base += vec3(0.95, 0.42, 0.14) * rim * (0.12 + 0.26 * uArmorHeat * (0.5 + 0.5 * sin(uTime * 4.5)));",
    "  float glowBeat = 0.78 + 0.22 * sin(uTime * (3.2 + uCombat * 6.0));",
    "  base += vec3(1.0, 0.46, 0.10) * emissive * (0.45 + 0.55 * uCombat) * glowBeat;",
    "  gl_FragColor = vec4(base, alpha);",
    "}"
  ].join("\n");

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

  function motionReduced() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  }

  function mount(container, options, battle) {
    if (!container || !container.appendChild) throw new Error("ShipFxMissile.mount 需要一个容器元素");
    if (!options || !options.color || !options.maps) throw new Error("ShipFxMissile.mount 需要 color 与 maps 贴图地址");
    var opt = mergeOptions(options);
    var paint = options.paint || 0, skins = window.NSK.UI.TowerPaint;
    var paintHit = -10;
    var CFG = opt.missileCfg;
    if (!CFG) throw new Error("ShipFxMissile.mount 需要 missileCfg");

    // ---- DOM：静态兜底图 + WebGL 舰体层 + 2D 特效层（与 ShipFx 一致）----
    var host = document.createElement("div");
    host.className = "shipfx-root";
    host.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:1;";
    host.dataset.state = "loading";

    var glCanvas = document.createElement("canvas");
    glCanvas.className = "shipfx-gl";
    glCanvas.setAttribute("aria-hidden", "true");
    glCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;";

    var fxCanvas = document.createElement("canvas");
    const paintHue={5:-36,8:118,11:19}[paint];
    fxCanvas.className = "shipfx-fx";
    fxCanvas.setAttribute("aria-hidden", "true");
    fxCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:2;pointer-events:none;";

    var fbImg = document.createElement("img");
    fbImg.className = "shipfx-fallback";
    fbImg.alt = "";
    fbImg.draggable = false;
    fbImg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:1;opacity:0;pointer-events:none;transition:opacity .25s ease;";
    fbImg.src = opt.fallback || opt.color;

    host.appendChild(fbImg);
    host.appendChild(glCanvas);
    host.appendChild(fxCanvas);
    container.appendChild(host);
    var fxCtx = battle ? battle.ctx : fxCanvas.getContext("2d");

    // ---- 状态 ----
    var S = {
      time: 0.4,
      firing: false,
      fireStartT: -10,
      recoil: 0,
      hitShake: 0,
      mouseX: 0, mouseY: 0,
      smoothX: 0, smoothY: 0,
      pointerActive: false,
      eraHudTimer: 0,
      dpr: 1,
      userActive: true,
      phase: "cruise",
      reportedPhase: ""
    };
    var SALVO_WINDOW = 0.85;

    // ---- 粒子池（每实例独立）----
    var missiles = [], smokes = [], explosions = [], incomingShots = [];
    var eraBlasts = [], eraScorches = [], eraSparks = [];
    var ciwsBullets = [], ciwsFlashes = [], flares = [], thrustSparks = [];
    var missileTimer = 0.1, heavyTimer = 1.4, vlsTimer = 0.6;
    var incomingTimer = 1.1, flareTimer = 0.9;
    var ciws = (CFG.ciws || []).map(function (t) {
      return { x: t.x, y: t.y, burstCount: t.burstCount || 3, aimOffset: t.aimOffset || 0,
               burstLeft: 0, cooldown: 0.25, shotTimer: 0 };
    });
    var escortTimers = (CFG.escorts || []).map(function (e, i) { return 0.4 + i * 0.3; });
    var escortImgs = {};
    if (CFG.escortSrc) for (var ek in CFG.escortSrc) {
      var eim = new Image(); eim.src = CFG.escortSrc[ek]; escortImgs[ek] = eim;
    }

    // ---- WebGL 资源 ----
    var gl = null, program = null, glReady = false, layerOnly = false, destroyed = false;
    var uniforms = {}, colorImg = null, mapsImg = null;
    var fallbackReason = "";
    var rafId = 0, lastTs = 0;

    function transformShipUV(u, v, w, h, bobX, bobY, roll, pitch) {
      var cx = w * 0.5, cy = h * 0.5;
      var px = (u - 0.5) * w, py = (v - 0.5) * h;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      var rx = px * cr - py * sr, ry = px * sr + py * cr;
      return { x: cx + rx + bobX - S.smoothX * 14, y: cy + ry * (1 + pitch * 0.04) + bobY - S.smoothY * 10 };
    }

    function initWebGL(ci, mi) {
      gl = glCanvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: true });
      if (!gl) throw new Error("WebGL unavailable");
      program = gl.createProgram();
      gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VS_SRC));
      gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, paint ? skins.fragment(FS_SRC,paint,false) : FS_SRC));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "link failed");
      gl.useProgram(program);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var aPos = gl.getAttribLocation(program, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      ["uParallax", "uBob", "uRoll", "uDepth", "uTime", "uCombat", "uArmorHeat", "uTexel"].forEach(function (k) {
        uniforms[k] = gl.getUniformLocation(program, k);
      });
      function makeTex(unit, img) {
        var t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      }
      makeTex(0, ci); makeTex(1, mi);
      gl.uniform1i(gl.getUniformLocation(program, "uColorTex"), 0);
      gl.uniform1i(gl.getUniformLocation(program, "uMapsTex"), 1);
      gl.uniform2f(uniforms.uTexel, 1 / ci.width, 1 / ci.height);
      colorImg = ci; mapsImg = mi;
      glReady = true;
    }

    function enterFallback(reason) {
      fallbackReason = reason || "unavailable";
      layerOnly = true;
      glReady = false;
      glCanvas.style.display = "none";
      fbImg.style.opacity = "1";
      host.dataset.state = "fallback";
      if (opt.onFallback) opt.onFallback(fallbackReason);
    }

    // ---- 粒子生成 ----
    function addSmokePuff(x, y, vx, vy, r, maxLife, warm, opacity) {
      if (smokes.length > 380) smokes.shift();
      smokes.push({ x: x, y: y, vx: vx, vy: vy, r: r, life: 0, maxLife: maxLife, warm: warm, opacity: opacity == null ? 0.58 : opacity });
    }
    function spawnMissile(ox, oy, scaleRef, opts) {
      opts = opts || {};
      var heavy = !!opts.heavy, vls = !!opts.vls, ms = CFG.missileScale || 1;
      var side = opts.side !== undefined ? opts.side : (Math.random() < 0.5 ? -1 : 1);
      var initAng = vls ? (-Math.PI * 0.58 + (Math.random() - 0.5) * 0.35)
                        : (FIRE_ANGLE + (heavy ? 0.58 : 0.86) * (0.65 + Math.random() * 0.45) * side);
      var initSpd = (heavy ? 95 : (vls ? 140 : 115)) * scaleRef;
      missiles.push({
        x: ox, y: oy, vx: Math.cos(initAng) * initSpd, vy: Math.sin(initAng) * initSpd, ang: initAng,
        targetAng: FIRE_ANGLE + (Math.random() - 0.5) * (heavy ? 0.06 : 0.16),
        igniteDelay: heavy ? 0.24 : (vls ? 0.26 : 0.18), ignited: false,
        accel: (heavy ? 360 : 520) * scaleRef, maxSpd: (heavy ? 430 : 580) * scaleRef,
        turnRate: heavy ? 2.6 : (vls ? 3.8 : 4.2 + Math.random() * 1.4),
        life: 0, maxLife: heavy ? 2.1 : 1.55 + Math.random() * 0.35, heavy: heavy, ms: ms, smokeAcc: 0
      });
      var pc = heavy ? 8 : 5;
      for (var k = 0; k < pc; k++) {
        var pa = initAng + (Math.random() - 0.5) * 1.1, ps = (28 + Math.random() * 68) * scaleRef;
        addSmokePuff(ox + (Math.random() - 0.5) * 9 * scaleRef, oy + (Math.random() - 0.5) * 9 * scaleRef,
          Math.cos(pa) * ps, Math.sin(pa) * ps, (heavy ? 15 : 10 * ms) * scaleRef,
          (heavy ? 1.5 : 0.95) + Math.random() * 0.45, k < 2, heavy ? 0.70 : 0.58);
      }
    }
    function spawnExplosion(x, y, scaleRef, heavy) {
      explosions.push({ x: x, y: y, r: (heavy ? 54 : 25) * scaleRef, life: 0, maxLife: heavy ? 0.55 : 0.32, heavy: heavy });
      for (var k = 0; k < (heavy ? 7 : 3); k++) {
        var a = Math.random() * TAU, sp = (25 + Math.random() * 55) * scaleRef;
        addSmokePuff(x, y, Math.cos(a) * sp, Math.sin(a) * sp, (heavy ? 16 : 9) * scaleRef, 1.15, k < 2, 0.55);
      }
    }
    function spawnIncomingHit(w, h, bobX, bobY, roll, pitch, scaleRef) {
      var zones = CFG.eraZones || [];
      if (!zones.length) return;
      var z = zones[Math.floor(Math.random() * zones.length)];
      var target = transformShipUV(z.x, z.y, w, h, bobX, bobY, roll, pitch);
      var inAng = Math.atan2(z.ny, z.nx) + (Math.random() - 0.5) * 0.35;
      var dist = (260 + Math.random() * 140) * scaleRef;
      incomingShots.push({ sx: target.x + Math.cos(inAng) * dist, sy: target.y + Math.sin(inAng) * dist,
        zone: z, t: 0, dur: 0.24 + Math.random() * 0.08 });
    }
    function triggerEraExplosion(x, y, zone, scaleRef) {
      var baseAng = Math.atan2(zone.ny, zone.nx);
      S.hitShake = 0.85; S.eraHudTimer = 1.3;
      eraBlasts.push({ x: x, y: y, ang: baseAng, size: (42 + Math.random() * 16) * scaleRef, life: 0, maxLife: 0.42 });
      eraScorches.push({ u: zone.x, v: zone.y, r: (22 + Math.random() * 10) * scaleRef, life: 0, maxLife: 1.35 });
      for (var k = 0; k < 7; k++) {
        var a = baseAng + (Math.random() - 0.5) * 1.4, sp = (40 + Math.random() * 95) * scaleRef;
        addSmokePuff(x, y, Math.cos(a) * sp, Math.sin(a) * sp, (11 + Math.random() * 8) * scaleRef, 1.15 + Math.random() * 0.4, k < 3, 0.68);
      }
      var cnt = 28 + Math.floor(Math.random() * 12);
      for (var i = 0; i < cnt; i++) {
        var a2 = baseAng + (Math.random() - 0.5) * 1.65, spd = (150 + Math.random() * 340) * scaleRef;
        eraSparks.push({ x: x, y: y, vx: Math.cos(a2) * spd, vy: Math.sin(a2) * spd, life: 0, maxLife: 0.32 + Math.random() * 0.35, size: (2 + Math.random() * 2.4) * scaleRef });
      }
    }
    function spawnCiwsShot(t, origin, scaleRef) {
      var sweep = Math.sin(S.time * 4.5 + t.aimOffset * 10) * 0.16;
      var ang = FIRE_ANGLE + t.aimOffset + sweep + (Math.random() - 0.5) * 0.05;
      var spd = (1180 + Math.random() * 180) * scaleRef, dx = Math.cos(ang), dy = Math.sin(ang);
      ciwsBullets.push({ x: origin.x + dx * 6 * scaleRef, y: origin.y + dy * 6 * scaleRef, vx: dx * spd, vy: dy * spd,
        len: (20 + Math.random() * 8) * scaleRef, life: 0, maxLife: 0.28 + Math.random() * 0.08 });
      ciwsFlashes.push({ x: origin.x, y: origin.y, ang: ang, size: 9 * scaleRef, life: 0, maxLife: 0.06 });
    }
    function spawnFlare(x, y, dx, dy, scaleRef) {
      var ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.35, spd = (105 + Math.random() * 65) * scaleRef;
      flares.push({ x: x, y: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0, maxLife: 1.15 + Math.random() * 0.35, smokeAcc: 0 });
    }

    function drawMissileBody(ctx, m, scaleRef) {
      var len = (m.heavy ? 28 : 17 * m.ms) * scaleRef, wid = (m.heavy ? 6.2 : 3.8 * m.ms) * scaleRef;
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.ang);
      if (m.ignited) {
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        var flen = (m.heavy ? 36 : 20 * m.ms) * (0.85 + 0.3 * Math.random()) * scaleRef;
        var fg = ctx.createLinearGradient(-len * 0.5, 0, -len * 0.5 - flen, 0);
        fg.addColorStop(0, "rgba(255,255,245,0.98)"); fg.addColorStop(0.35, "rgba(251,146,60,0.90)");
        fg.addColorStop(0.75, "rgba(220,38,38,0.45)"); fg.addColorStop(1, "rgba(185,28,28,0)");
        ctx.fillStyle = fg; ctx.beginPath();
        ctx.moveTo(-len * 0.46, -wid * 0.65); ctx.lineTo(-len * 0.46 - flen, 0); ctx.lineTo(-len * 0.46, wid * 0.65);
        ctx.closePath(); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = "#57534e"; ctx.beginPath();
      ctx.moveTo(-len * 0.48, -wid * 1.15); ctx.lineTo(-len * 0.16, -wid * 0.45);
      ctx.lineTo(-len * 0.16, wid * 0.45); ctx.lineTo(-len * 0.48, wid * 1.15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = m.heavy ? "#d6d3d1" : "#cbd5e1"; ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(-len * 0.48, -wid * 0.48, len * 0.72, wid * 0.96, wid * 0.25); ctx.fill(); }
      else ctx.fillRect(-len * 0.48, -wid * 0.48, len * 0.72, wid * 0.96);
      ctx.fillStyle = "#f59e0b"; ctx.fillRect(-len * 0.08, -wid * 0.48, len * 0.12, wid * 0.96);
      ctx.fillStyle = m.heavy ? "#ef4444" : "#dc2626"; ctx.beginPath();
      ctx.moveTo(len * 0.22, -wid * 0.48); ctx.lineTo(len * 0.56, 0); ctx.lineTo(len * 0.22, wid * 0.48); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function drawDrumIgnition(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, firingNow) {
      var drums = CFG.drums || [];
      if (!drums.length) return;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      var speed = firingNow ? 8.5 : 2.2;
      for (var d = 0; d < drums.length; d++) {
        var drum = drums[d];
        var center = transformShipUV(drum.x, drum.y, w, h, bobX, bobY, roll, pitch);
        var rx = drum.ru * w, ry = drum.rv * h;
        var activeIdx = Math.floor((S.time * speed + d * 3.7) % drum.tubes);
        var baseGlow = firingNow ? 0.52 : 0.16;
        var dg = ctx.createRadialGradient(center.x, center.y, 1, center.x, center.y, Math.max(rx, ry) * 1.45);
        dg.addColorStop(0, "rgba(255,224,150," + (baseGlow * 0.85).toFixed(4) + ")");
        dg.addColorStop(0.5, "rgba(249,115,22," + (baseGlow * 0.55).toFixed(4) + ")");
        dg.addColorStop(1, "rgba(220,38,38,0)");
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(center.x, center.y, Math.max(rx, ry) * 1.45, 0, TAU); ctx.fill();
        for (var t = 0; t < drum.tubes; t++) {
          var ang = (t / drum.tubes) * TAU + S.time * (firingNow ? 0.9 : 0.2);
          var tx = center.x + Math.cos(ang) * rx * 0.72, ty = center.y + Math.sin(ang) * ry * 0.72;
          var dist = Math.min(Math.abs(t - activeIdx), drum.tubes - Math.abs(t - activeIdx));
          var alpha = (dist === 0 ? 1.0 : (dist === 1 ? 0.55 : 0.12)) * (firingNow ? 0.95 : 0.35);
          var pr = (firingNow ? 6.5 : 4.0) * scaleRef * (dist === 0 ? 1.25 : 0.85);
          var pg = ctx.createRadialGradient(tx, ty, 0.5, tx, ty, pr);
          pg.addColorStop(0, "rgba(255,255,240," + alpha.toFixed(4) + ")");
          pg.addColorStop(0.45, "rgba(251,146,60," + (alpha * 0.8).toFixed(4) + ")");
          pg.addColorStop(1, "rgba(234,88,12,0)");
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(tx, ty, pr, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawThrusters(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, dt, combatOn) {
      var thrusters = CFG.thrusters || [];
      if (!thrusters.length) return;
      var thrustAng = FIRE_ANGLE + Math.PI, dx = Math.cos(thrustAng), dy = Math.sin(thrustAng);
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (var i = 0; i < thrusters.length; i++) {
        var th = thrusters[i];
        var pt = transformShipUV(th.x, th.y, w, h, bobX, bobY, roll, pitch);
        var fl = 0.86 + 0.14 * Math.sin(S.time * 34 + i * 2.3);
        var len = 54 * th.size * fl * scaleRef, rad = 11.5 * th.size * scaleRef;
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(thrustAng);
        var g1 = ctx.createLinearGradient(0, 0, len, 0);
        g1.addColorStop(0, "rgba(255,244,214,0.95)"); g1.addColorStop(0.28, "rgba(251,146,60,0.82)");
        g1.addColorStop(0.68, "rgba(220,38,38,0.36)"); g1.addColorStop(1, "rgba(185,28,28,0)");
        ctx.fillStyle = g1; ctx.beginPath(); ctx.moveTo(0, -rad * 0.72);
        ctx.quadraticCurveTo(len * 0.55, -rad * 0.42, len, 0);
        ctx.quadraticCurveTo(len * 0.55, rad * 0.42, 0, rad * 0.72); ctx.closePath(); ctx.fill();
        var g2 = ctx.createLinearGradient(0, 0, len * 0.58, 0);
        g2.addColorStop(0, "rgba(255,255,255,0.98)"); g2.addColorStop(0.55, "rgba(254,215,170,0.72)"); g2.addColorStop(1, "rgba(249,115,22,0)");
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(0, -rad * 0.36); ctx.lineTo(len * 0.58, 0); ctx.lineTo(0, rad * 0.36); ctx.closePath(); ctx.fill();
        ctx.restore();
        if (Math.random() < 0.25) {
          var sa = thrustAng + (Math.random() - 0.5) * 0.32, sp = (140 + Math.random() * 140) * scaleRef;
          thrustSparks.push({ x: pt.x + dx * 10 * scaleRef, y: pt.y + dy * 10 * scaleRef, vx: Math.cos(sa) * sp, vy: Math.sin(sa) * sp,
            life: 0, maxLife: 0.22 + Math.random() * 0.22, r: (1.2 + Math.random() * 1.4) * scaleRef });
        }
      }
      for (var j = thrustSparks.length - 1; j >= 0; j--) {
        var p = thrustSparks[j]; p.life += dt;
        if (p.life >= p.maxLife) { thrustSparks.splice(j, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        var k = 1 - p.life / p.maxLife;
        ctx.fillStyle = "rgba(255,210,130," + (0.85 * k).toFixed(4) + ")";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * k, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawSeams(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, combatOn, dt) {
      var seams = CFG.thermalSeams || [];
      if (!seams.length && !eraScorches.length) return;
      var pulse = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(S.time * (combatOn ? 5.2 : 2.0)))) * (combatOn ? 1.0 : 0.4);
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (var s = 0; s < seams.length; s++) {
        var pts = seams[s].map(function (p) { return transformShipUV(p[0], p[1], w, h, bobX, bobY, roll, pitch); });
        ctx.strokeStyle = "rgba(249,115,22," + (0.42 * pulse).toFixed(4) + ")"; ctx.lineWidth = 5.2 * scaleRef;
        ctx.beginPath(); pts.forEach(function (p, i) { i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }); ctx.stroke();
        ctx.strokeStyle = "rgba(255,237,213," + (0.72 * pulse).toFixed(4) + ")"; ctx.lineWidth = 1.6 * scaleRef;
        ctx.beginPath(); pts.forEach(function (p, i) { i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }); ctx.stroke();
      }
      for (var i = eraScorches.length - 1; i >= 0; i--) {
        var sc = eraScorches[i]; sc.life += dt;
        if (sc.life >= sc.maxLife) { eraScorches.splice(i, 1); continue; }
        var k = 1 - sc.life / sc.maxLife;
        var pt = transformShipUV(sc.u, sc.v, w, h, bobX, bobY, roll, pitch);
        var sg = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, sc.r);
        sg.addColorStop(0, "rgba(255,200,120," + (0.85 * k).toFixed(4) + ")");
        sg.addColorStop(0.5, "rgba(234,88,12," + (0.6 * k).toFixed(4) + ")");
        sg.addColorStop(1, "rgba(185,28,28,0)");
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(pt.x, pt.y, sc.r, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawEscorts(ctx, w, h, scaleRef, dt, firingNow) {
      var escorts = CFG.escorts || [];
      if (!escorts.length) return;
      var thrustAng = FIRE_ANGLE + Math.PI;
      for (var i = 0; i < escorts.length; i++) {
        var esc = escorts[i];
        var img = escortImgs[esc.type];
        if (!img || !img.complete || !img.naturalWidth) continue;
        var isT3 = esc.type === "t3";
        var driftX = Math.sin(S.time * (isT3 ? 0.95 : 1.25) + esc.phase) * (isT3 ? 6 : 9) * scaleRef;
        var driftY = Math.cos(S.time * (isT3 ? 1.15 : 1.45) + esc.phase) * (isT3 ? 4.5 : 6.5) * scaleRef;
        var ex = esc.u * w + driftX - S.smoothX * (isT3 ? 18 : 12);
        var ey = esc.v * h + driftY - S.smoothY * (isT3 ? 12 : 8);
        var shipW = esc.size * scaleRef, shipH = shipW * (img.naturalHeight / img.naturalWidth);
        var roll = Math.sin(S.time * 1.1 + esc.phase) * 0.025;
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        var tx = ex + shipW * 0.44, ty = ey - shipH * 0.14;
        var flen = (isT3 ? 34 : 24) * (0.88 + 0.12 * Math.sin(S.time * 30 + i)) * scaleRef;
        var frad = (isT3 ? 7.5 : 5.5) * scaleRef;
        ctx.translate(tx, ty); ctx.rotate(thrustAng);
        var tg = ctx.createLinearGradient(0, 0, flen, 0);
        tg.addColorStop(0, "rgba(255,245,220,0.92)"); tg.addColorStop(0.4, "rgba(249,115,22,0.72)"); tg.addColorStop(1, "rgba(220,38,38,0)");
        ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(0, -frad * 0.65); ctx.lineTo(flen, 0); ctx.lineTo(0, frad * 0.65); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(roll);
        ctx.drawImage(img, -shipW * 0.5, -shipH * 0.5, shipW, shipH); ctx.restore();
        if (firingNow) {
          escortTimers[i] -= dt;
          if (escortTimers[i] <= 0) {
            escortTimers[i] = (isT3 ? 0.65 : 0.95) + Math.random() * 0.35;
            spawnMissile(ex + shipW * (esc.drumOffX || 0.03), ey + shipH * (esc.drumOffY || 0.24),
              scaleRef * (isT3 ? 0.95 : 0.8), { side: i === 1 ? 1 : -1 });
          }
        }
      }
    }

    function drawFxLayer(dt, w, h, scaleRef, combatOn) {
      if (battle) battle.prepare(w, h); else fxCtx.clearRect(0, 0, w, h);
      var bobX = (Math.sin(S.time * 1.2) * (CFG.bobAmp || 5) * 0.85 - FIRE_DX * S.recoil * 4.5) * scaleRef + (Math.random() - 0.5) * 9 * S.hitShake * scaleRef;
      var bobY = (Math.cos(S.time * 1.5) * (CFG.bobAmp || 5) - FIRE_DY * S.recoil * 4.5) * scaleRef + (Math.random() - 0.5) * 9 * S.hitShake * scaleRef;
      var roll = Math.sin(S.time * 0.9) * 0.013 + S.smoothX * 0.018;
      var pitch = S.smoothY * 0.35;

      drawThrusters(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, dt, combatOn);
      drawEscorts(fxCtx, w, h, scaleRef, dt, combatOn);
      drawSeams(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, combatOn, dt);
      drawDrumIgnition(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, combatOn);

      // 发射逻辑（combatOn = fire() 窗口内）
      if (combatOn) {
        missileTimer -= dt;
        if (missileTimer <= 0 && (CFG.drums || []).length) {
          missileTimer = (CFG.missileInterval || 0.28) * (0.75 + Math.random() * 0.5);
          var drum = CFG.drums[Math.floor(Math.random() * CFG.drums.length)];
          var c = transformShipUV(drum.x, drum.y, w, h, bobX, bobY, roll, pitch);
          var ang = Math.random() * TAU;
          spawnMissile(c.x + Math.cos(ang) * drum.ru * w * 0.52, c.y + Math.sin(ang) * drum.rv * h * 0.52, scaleRef, { side: drum.defaultSide });
          S.recoil = Math.min(1, S.recoil + 0.14);
        }
        var vlsArr = CFG.vls || [];
        if (vlsArr.length) {
          vlsTimer -= dt;
          if (vlsTimer <= 0) {
            vlsTimer = 0.52 + Math.random() * 0.35;
            var v = vlsArr[Math.floor(Math.random() * vlsArr.length)];
            var vp = transformShipUV(v.x, v.y, w, h, bobX, bobY, roll, pitch);
            spawnMissile(vp.x, vp.y, scaleRef, { vls: true });
          }
        }
        if (CFG.heavyInterval > 0) {
          heavyTimer -= dt;
          if (heavyTimer <= 0) {
            heavyTimer = CFG.heavyInterval * (0.85 + Math.random() * 0.3);
            var hd = (CFG.drums || [])[0];
            if (hd) {
              var hc = transformShipUV(hd.x, hd.y, w, h, bobX, bobY, roll, pitch);
              spawnMissile(hc.x, hc.y, scaleRef, { heavy: true, side: hd.defaultSide });
              S.recoil = Math.min(1, S.recoil + 0.55);
            }
          }
        }
        // CIWS 短点射
        for (var ci = 0; ci < ciws.length; ci++) {
          var t = ciws[ci];
          if (t.burstLeft > 0) {
            t.shotTimer -= dt;
            if (t.shotTimer <= 0) { t.shotTimer = 0.055; t.burstLeft--; spawnCiwsShot(t, transformShipUV(t.x, t.y, w, h, bobX, bobY, roll, pitch), scaleRef); }
          } else {
            t.cooldown -= dt;
            if (t.cooldown <= 0) { t.burstLeft = t.burstCount; t.cooldown = 0.55 + Math.random() * 0.45; }
          }
        }
        incomingTimer -= dt;
        if (incomingTimer <= 0) { incomingTimer = (CFG.incomingInterval || 2.4) * (0.75 + Math.random() * 0.5); spawnIncomingHit(w, h, bobX, bobY, roll, pitch, scaleRef); }
      }
      // 热诱弹（非战斗也慢速抛洒）
      if ((CFG.flares || []).length) {
        flareTimer -= dt * (combatOn ? 1.2 : 0.35);
        if (flareTimer <= 0) {
          flareTimer = (combatOn ? 0.95 : 2.3) + Math.random() * 0.5;
          var fp = CFG.flares[Math.floor(Math.random() * CFG.flares.length)];
          var fpt = transformShipUV(fp.x, fp.y, w, h, bobX, bobY, roll, pitch);
          spawnFlare(fpt.x, fpt.y, fp.dx, fp.dy, scaleRef);
        }
      }

      // 烟团
      fxCtx.save();
      for (var si = smokes.length - 1; si >= 0; si--) {
        var sm = smokes[si]; sm.life += dt;
        if (sm.life >= sm.maxLife) { smokes.splice(si, 1); continue; }
        sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.vx *= 0.94; sm.vy *= 0.94;
        var sp = sm.life / sm.maxLife, rad = sm.r * (0.75 + sp * 2.35);
        var alpha = Math.pow(1 - sp, 1.45) * sm.opacity;
        var sg = fxCtx.createRadialGradient(sm.x, sm.y, rad * 0.15, sm.x, sm.y, rad);
        if (sm.warm && sp < 0.35) {
          sg.addColorStop(0, "rgba(255,224,178," + alpha.toFixed(4) + ")");
          sg.addColorStop(0.5, "rgba(220,175,145," + (alpha * 0.65).toFixed(4) + ")");
          sg.addColorStop(1, "rgba(180,185,195,0)");
        } else {
          sg.addColorStop(0, "rgba(232,236,242," + alpha.toFixed(4) + ")");
          sg.addColorStop(0.55, "rgba(178,186,198," + (alpha * 0.58).toFixed(4) + ")");
          sg.addColorStop(1, "rgba(130,140,155,0)");
        }
        fxCtx.fillStyle = sg; fxCtx.beginPath(); fxCtx.arc(sm.x, sm.y, rad, 0, TAU); fxCtx.fill();
      }
      fxCtx.restore();

      // 实体导弹
      for (var mi = missiles.length - 1; mi >= 0; mi--) {
        var m = missiles[mi]; m.life += dt;
        if (battle && battle.arrive(m, dt, true)) {
          spawnExplosion(m.x, m.y, scaleRef, m.heavy);
          missiles.splice(mi, 1); continue;
        }
        if (battle ? m.life > 6 : m.life >= m.maxLife || m.x < -80 || m.y > h + 80) {
          if (m.x > 10 && m.x < w - 10 && m.y > 10 && m.y < h - 10) spawnExplosion(m.x, m.y, scaleRef, m.heavy);
          missiles.splice(mi, 1); continue;
        }
        if (!m.ignited && m.life >= m.igniteDelay) {
          m.ignited = true;
          addSmokePuff(m.x, m.y, 0, 0, (m.heavy ? 18 : 11 * m.ms) * scaleRef, 0.9, true, 0.72);
        }
        if (m.ignited) {
          var ma = Math.atan2(m.vy, m.vx), diff = (battle ? Math.atan2(battle.goal.y - m.y, battle.goal.x - m.x) : m.targetAng) - ma;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          ma += diff * Math.min(1, dt * (battle ? 12 : m.turnRate));
          var msp = battle ? battle.missileSpeed(m, dt) : Math.min(m.maxSpd, Math.hypot(m.vx, m.vy) + m.accel * dt);
          m.vx = Math.cos(ma) * msp; m.vy = Math.sin(ma) * msp; m.ang = ma;
          m.smokeAcc += dt;
          if (m.smokeAcc >= (m.heavy ? 0.012 : 0.018)) {
            m.smokeAcc = 0;
            addSmokePuff(m.x - Math.cos(ma) * (m.heavy ? 16 : 10) * scaleRef, m.y - Math.sin(ma) * (m.heavy ? 16 : 10) * scaleRef,
              -Math.cos(ma) * 18 * scaleRef + (Math.random() - 0.5) * 16 * scaleRef,
              -Math.sin(ma) * 18 * scaleRef + (Math.random() - 0.5) * 16 * scaleRef,
              (m.heavy ? 12.5 : 7.8 * m.ms) * scaleRef, m.heavy ? 1.65 : 1.15, Math.random() < 0.35, m.heavy ? 0.68 : 0.54);
          }
        } else {
          m.smokeAcc += dt;
          if (m.smokeAcc >= 0.04) { m.smokeAcc = 0; addSmokePuff(m.x, m.y, 0, 0, (m.heavy ? 8 : 5) * scaleRef, 0.65, false, 0.38); }
        }
        m.x += m.vx * dt; m.y += m.vy * dt;
        drawMissileBody(fxCtx, m, scaleRef);
      }

      // additive 层：来袭弹/爆炸/CIWS/ERA/热诱弹
      fxCtx.save(); fxCtx.globalCompositeOperation = "lighter"; fxCtx.lineCap = "round";
      for (var ii = incomingShots.length - 1; ii >= 0; ii--) {
        var sh = incomingShots[ii]; sh.t += dt;
        var p2 = Math.min(1, sh.t / sh.dur);
        var target = transformShipUV(sh.zone.x, sh.zone.y, w, h, bobX, bobY, roll, pitch);
        var cx = sh.sx + (target.x - sh.sx) * p2, cy = sh.sy + (target.y - sh.sy) * p2;
        var pp = Math.max(0, p2 - 0.22), px = sh.sx + (target.x - sh.sx) * pp, py = sh.sy + (target.y - sh.sy) * pp;
        var ig = fxCtx.createLinearGradient(px, py, cx, cy);
        ig.addColorStop(0, "rgba(244,63,94,0)"); ig.addColorStop(0.6, "rgba(244,63,94,0.85)"); ig.addColorStop(1, "rgba(255,228,230,1)");
        fxCtx.strokeStyle = ig; fxCtx.lineWidth = 4.2 * scaleRef;
        fxCtx.beginPath(); fxCtx.moveTo(px, py); fxCtx.lineTo(cx, cy); fxCtx.stroke();
        if (p2 >= 1) { triggerEraExplosion(target.x, target.y, sh.zone, scaleRef); incomingShots.splice(ii, 1); }
      }
      for (var ei = explosions.length - 1; ei >= 0; ei--) {
        var ex = explosions[ei]; ex.life += dt;
        if (ex.life >= ex.maxLife) { explosions.splice(ei, 1); continue; }
        var ep = ex.life / ex.maxLife, ek = 1 - ep, er = ex.r * (0.35 + ep * 1.15);
        var eg = fxCtx.createRadialGradient(ex.x, ex.y, 1, ex.x, ex.y, er);
        eg.addColorStop(0, "rgba(255,255,245," + (0.98 * ek).toFixed(4) + ")");
        eg.addColorStop(0.4, "rgba(251,146,60," + (0.8 * ek).toFixed(4) + ")");
        eg.addColorStop(1, "rgba(220,38,38,0)");
        fxCtx.fillStyle = eg; fxCtx.beginPath(); fxCtx.arc(ex.x, ex.y, er, 0, TAU); fxCtx.fill();
      }
      for (var bi = ciwsBullets.length - 1; bi >= 0; bi--) {
        var b = ciwsBullets[bi]; b.life += dt;
        if (b.life >= b.maxLife) { ciwsBullets.splice(bi, 1); continue; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        var bs = Math.hypot(b.vx, b.vy) || 1, bdx = b.vx / bs, bdy = b.vy / bs;
        var bf = Math.min(1, (1 - b.life / b.maxLife) * 2.2);
        fxCtx.strokeStyle = "rgba(254,240,138," + (0.88 * bf).toFixed(4) + ")"; fxCtx.lineWidth = 1.6 * scaleRef;
        fxCtx.beginPath(); fxCtx.moveTo(b.x - bdx * b.len, b.y - bdy * b.len); fxCtx.lineTo(b.x, b.y); fxCtx.stroke();
      }
      for (var fi = ciwsFlashes.length - 1; fi >= 0; fi--) {
        var f = ciwsFlashes[fi]; f.life += dt;
        if (f.life >= f.maxLife) { ciwsFlashes.splice(fi, 1); continue; }
        var fk = 1 - f.life / f.maxLife;
        fxCtx.fillStyle = "rgba(255,251,220," + (0.95 * fk).toFixed(4) + ")";
        fxCtx.beginPath(); fxCtx.arc(f.x, f.y, f.size * fk * 0.55, 0, TAU); fxCtx.fill();
      }
      for (var eb = eraBlasts.length - 1; eb >= 0; eb--) {
        var e2 = eraBlasts[eb]; e2.life += dt;
        if (e2.life >= e2.maxLife) { eraBlasts.splice(eb, 1); continue; }
        var ep2 = e2.life / e2.maxLife, ek2 = 1 - ep2;
        fxCtx.save(); fxCtx.translate(e2.x, e2.y); fxCtx.rotate(e2.ang);
        if (ep2 < 0.45) {
          var pk = 1 - ep2 / 0.45;
          fxCtx.fillStyle = "rgba(255,240,200," + (0.9 * pk).toFixed(4) + ")";
          fxCtx.strokeStyle = "rgba(251,146,60," + (0.95 * pk).toFixed(4) + ")"; fxCtx.lineWidth = 2 * scaleRef;
          fxCtx.beginPath(); fxCtx.rect(-6 * scaleRef, -13 * scaleRef, 12 * scaleRef, 26 * scaleRef); fxCtx.fill(); fxCtx.stroke();
        }
        fxCtx.strokeStyle = "rgba(255,236,188," + (0.96 * ek2).toFixed(4) + ")"; fxCtx.lineWidth = 4.2 * ek2 * scaleRef;
        fxCtx.beginPath(); fxCtx.arc(0, 0, e2.size * (0.35 + ep2 * 1.45), -0.92, 0.92); fxCtx.stroke();
        fxCtx.strokeStyle = "rgba(249,115,22," + (0.82 * ek2).toFixed(4) + ")"; fxCtx.lineWidth = 2.4 * ek2 * scaleRef;
        fxCtx.beginPath(); fxCtx.arc(0, 0, e2.size * (0.18 + ep2 * 0.95), -0.78, 0.78); fxCtx.stroke();
        var eg2 = fxCtx.createRadialGradient(0, 0, 1, 0, 0, e2.size * 0.95 * ek2);
        eg2.addColorStop(0, "rgba(255,255,255," + (0.98 * ek2).toFixed(4) + ")");
        eg2.addColorStop(0.45, "rgba(251,146,60," + (0.85 * ek2).toFixed(4) + ")");
        eg2.addColorStop(1, "rgba(220,38,38,0)");
        fxCtx.fillStyle = eg2; fxCtx.beginPath(); fxCtx.arc(0, 0, e2.size * 0.95 * ek2, 0, TAU); fxCtx.fill();
        fxCtx.restore();
      }
      for (var sk = eraSparks.length - 1; sk >= 0; sk--) {
        var sp2 = eraSparks[sk]; sp2.life += dt;
        if (sp2.life >= sp2.maxLife) { eraSparks.splice(sk, 1); continue; }
        var ox = sp2.x, oy = sp2.y; sp2.x += sp2.vx * dt; sp2.y += sp2.vy * dt; sp2.vx *= 0.93; sp2.vy *= 0.93;
        var sk2 = 1 - sp2.life / sp2.maxLife;
        fxCtx.strokeStyle = "rgba(255,224,145," + (0.98 * sk2).toFixed(4) + ")"; fxCtx.lineWidth = sp2.size * sk2;
        fxCtx.beginPath(); fxCtx.moveTo(ox, oy); fxCtx.lineTo(sp2.x, sp2.y); fxCtx.stroke();
      }
      for (var fli = flares.length - 1; fli >= 0; fli--) {
        var fl = flares[fli]; fl.life += dt;
        if (fl.life >= fl.maxLife) { flares.splice(fli, 1); continue; }
        fl.x += fl.vx * dt; fl.y += fl.vy * dt; fl.vx *= 0.97; fl.vy *= 0.97;
        fl.smokeAcc += dt;
        if (fl.smokeAcc > 0.032) { fl.smokeAcc = 0; addSmokePuff(fl.x, fl.y, 0, 0, 6.2 * scaleRef, 0.85, true, 0.52); }
        var fk2 = 1 - fl.life / fl.maxLife, fr = (8.5 + 2.5 * Math.sin(S.time * 40 + fli)) * fk2 * scaleRef;
        var fgr = fxCtx.createRadialGradient(fl.x, fl.y, 0.5, fl.x, fl.y, fr);
        fgr.addColorStop(0, "rgba(255,255,255," + fk2.toFixed(4) + ")");
        fgr.addColorStop(0.45, "rgba(254,240,138," + (0.88 * fk2).toFixed(4) + ")");
        fgr.addColorStop(1, "rgba(249,115,22,0)");
        fxCtx.fillStyle = fgr; fxCtx.beginPath(); fxCtx.arc(fl.x, fl.y, fr, 0, TAU); fxCtx.fill();
      }
      fxCtx.restore();
    }

    function renderFrame(dt) {
      S.time += dt;
      S.recoil = Math.max(0, S.recoil - dt * 2.8);
      S.hitShake = Math.max(0, S.hitShake - dt * 3.8);
      if (S.eraHudTimer > 0) S.eraHudTimer -= dt;
      if (S.firing && S.time - S.fireStartT >= SALVO_WINDOW) S.firing = false;

      var desiredX = 0, desiredY = 0;
      if (S.pointerActive) { desiredX = S.pointerX; desiredY = S.pointerY; }
      var lerp = Math.min(1, dt * 7);
      S.smoothX += (desiredX - S.smoothX) * lerp;
      S.smoothY += (desiredY - S.smoothY) * lerp;

      var w = glCanvas.width, h = glCanvas.height, scaleRef = w / 1024;
      var combatOn = S.firing;
      S.phase = combatOn ? "firing" : (S.hitShake > 0.1 ? "era-hit" : "cruise");
      if (S.phase !== S.reportedPhase) {
        S.reportedPhase = S.phase;
        if (opt.onPhase) opt.onPhase(S.phase);
      }

      var bobX = (Math.sin(S.time * 1.2) * (CFG.bobAmp || 5) * 0.85 - FIRE_DX * S.recoil * 4.5) * scaleRef;
      var bobY = (Math.cos(S.time * 1.5) * (CFG.bobAmp || 5) - FIRE_DY * S.recoil * 4.5) * scaleRef;
      var roll = Math.sin(S.time * 0.9) * 0.013 + S.smoothX * 0.018;
      var pitch = S.smoothY * 0.35;

      if (glReady && gl) {
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform2f(uniforms.uParallax, S.smoothX, S.smoothY);
        gl.uniform2f(uniforms.uBob, bobX / w, bobY / h);
        gl.uniform1f(uniforms.uRoll, roll);
        gl.uniform1f(uniforms.uDepth, 1);
        gl.uniform1f(uniforms.uTime, S.time);
        gl.uniform1f(uniforms.uCombat, combatOn ? 1.0 : 0.15);
        gl.uniform1f(uniforms.uArmorHeat, (combatOn ? 1.0 : 0.35) + S.hitShake * 0.8);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if(paintHue){fxCtx.save();fxCtx.filter="hue-rotate("+paintHue+"deg)"}
      drawFxLayer(dt, w, h, scaleRef, combatOn);
      if(paintHue)fxCtx.restore();
      if(paint)skins.effects(fxCtx,paint,S.time,{x:w/2+bobX,y:h/2+bobY},h,roll,S.time-paintHit,[],{charge:0},!battle);
      if (opt.onStats) opt.onStats({ missiles: missiles.length, smokes: smokes.length, era: eraBlasts.length });
    }

    function loop(ts) {
      if (destroyed || !S.userActive) { rafId = 0; return; }
      rafId = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      renderFrame(dt);
    }
    function ensureLoop() {
      if (rafId || destroyed || !S.userActive) return;
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }

    function resize() {
      var rect = container.getBoundingClientRect();
      var dprCap = (window.matchMedia && window.matchMedia("(hover: none)").matches) ? opt.mobileMaxDpr : opt.maxDpr;
      var dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      var pw = Math.max(2, Math.round(rect.width * dpr));
      var ph = Math.max(2, Math.round(rect.height * dpr));
      if (glCanvas.width !== pw || glCanvas.height !== ph) {
        glCanvas.width = pw; glCanvas.height = ph;
        fxCanvas.width = pw; fxCanvas.height = ph;
        if (gl) gl.viewport(0, 0, pw, ph);
      }
      S.dpr = dpr;
    }

    function fire() {
      if (destroyed || !S.userActive) return false;
      S.firing = true;
      S.fireStartT = S.time;
      ensureLoop();
      return true;
    }
    function hit() {
      paintHit=S.time;
      if (destroyed || !S.userActive) return false;
      var w = fxCanvas.width, h = fxCanvas.height, scaleRef = w / 1024;
      spawnIncomingHit(w, h, 0, 0, 0, 0, scaleRef);
      // 直接命中：把刚入列的来袭弹立刻推进到命中点
      for (var i = incomingShots.length - 1; i >= 0 && i >= incomingShots.length - 1; i--) {
        var sh = incomingShots[i];
        var target = transformShipUV(sh.zone.x, sh.zone.y, w, h, 0, 0, 0, 0);
        triggerEraExplosion(target.x, target.y, sh.zone, scaleRef);
        incomingShots.splice(i, 1);
      }
      ensureLoop();
      return true;
    }
    function setActive(active) {
      S.userActive = !!active;
      if (S.userActive) ensureLoop();
      else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }
    function setMode(mode) {
      if (mode !== "float" && mode !== "attack") return false;
      opt.mode = mode;
      S.firing = false;
      return true;
    }
    function getState() {
      return {
        ready: glReady, degraded: layerOnly, fallbackReason: fallbackReason,
        dpr: S.dpr, width: glCanvas.width, height: glCanvas.height,
        phase: S.phase, firing: S.firing, mode: opt.mode,
        missiles: missiles.length, smokes: smokes.length, ciwsBullets: ciwsBullets.length,
        eraBlasts: eraBlasts.length, reducedMotion: motionReduced()
      };
    }
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (gl) {
        try { gl.deleteProgram(program); } catch (e) { /* ignore */ }
        var ext = gl.getExtension("WEBGL_lose_context");
        if (ext) ext.loseContext();
      }
      if (host.parentNode) host.parentNode.removeChild(host);
    }

    // ---- 指针交互（与 ShipFx 一致）----
    host.addEventListener("pointermove", function (ev) {
      if (!opt.pointerTilt) return;
      var rect = host.getBoundingClientRect();
      S.pointerX = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
      S.pointerY = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
      S.pointerActive = true;
      ensureLoop();
    });
    host.addEventListener("pointerleave", function () { S.pointerActive = false; S.pointerX = 0; S.pointerY = 0; });
    if (opt.tapShieldHit) host.addEventListener("click", function () { hit(); });

    // ---- 启动：加载贴图 ----
    resize();
    function loadImg(src) {
      return new Promise(function (res, rej) {
        var im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { rej(new Error("texture load failed: " + src)); };
        if(paint)skins.load(im,src);else im.src = src;
      });
    }
    Promise.all([loadImg(opt.color), loadImg(opt.maps)]).then(function (imgs) {
      if (destroyed) return;
      try {
        initWebGL(imgs[0], imgs[1]);
        host.dataset.state = "ready";
        if (opt.onReady) opt.onReady();
      } catch (e) {
        fallbackReason = "webgl-init-failed: " + (e && e.message ? e.message : String(e));
        enterFallback(fallbackReason);
      }
      ensureLoop();
    }).catch(function (e) {
      if (destroyed) return;
      enterFallback("texture-load-failed");
      ensureLoop();
    });

    return {
      el: host, fire: fire, hit: hit, setMode: setMode, setActive: setActive,
      resize: resize, destroy: destroy, getState: getState, cycleTotal: SALVO_WINDOW
    };
  }

  root.UI.ShipFxMissile = { mount: mount };
})();
