/* ============================================================================
 * ShipFxCannon —— 结构火炮系舰船 2.5D 动效渲染模块（2026-12-18）
 * 从 t1_3d(2)~t6_3d(3) 样机拆出：与前两系（激光/导弹）不同的渲染器。
 *   - 贴图 1024×576，maps 通道 R=深度 / G=金属 / B=自发光 / A=透明
 *   - 特效：轨道炮蓄能→实体穿甲弹+抛壳+高压蒸汽泄压+液压后坐/副炮点射/
 *           船体受击+翠绿纳米焊接自修复；T5/T6 多工程无人机与僚机编队
 *   - 没有护盾/ERA：hit() 触发船体命中 + 无人机焊接修复
 *   - 背景星默认关闭（宿主提供背景，透明底两层 canvas）
 *
 * 接口与 NSK.UI.ShipFx / ShipFxMissile 完全一致，便于三处挂载点按 style 切换：
 *   mount / fire / hit / setMode / setActive / resize / destroy / getState
 * ========================================================================== */
(function () {
  "use strict";

  var root = window.NSK = window.NSK || {};
  root.UI = root.UI || {};

  var TAU = Math.PI * 2;
  var FIRE_DX = -0.869;
  var FIRE_DY = 0.495;
  var FIRE_ANGLE = Math.atan2(FIRE_DY, FIRE_DX);
  var PERP_X = -FIRE_DY;
  var PERP_Y = FIRE_DX;

  var DEFAULTS = {
    mode: "float",
    color: "",
    maps: "",
    fallback: "",
    cannonCfg: null,
    pointerTilt: true,
    tapShieldHit: true,
    maxDpr: 2,
    mobileMaxDpr: 1.5,
    background: false,
    onPhase: null,
    onStats: null,
    onFallback: null,
    onReady: null
  };

  function mergeOptions(options) {
    var o = options || {}, out = {};
    for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) out[k] = DEFAULTS[k];
    for (var k2 in o) if (Object.prototype.hasOwnProperty.call(o, k2)) out[k2] = o[k2];
    return out;
  }

  var VS_SRC = [
    "attribute vec2 aPos;", "varying vec2 vUv;",
    "void main() { vUv = aPos * 0.5 + 0.5; vUv.y = 1.0 - vUv.y; gl_Position = vec4(aPos, 0.0, 1.0); }"
  ].join("\n");

  var FS_SRC = [
    "precision highp float;",
    "varying vec2 vUv;",
    "uniform sampler2D uColorTex;", "uniform sampler2D uMapsTex;",
    "uniform vec2 uParallax;", "uniform vec2 uBob;",
    "uniform float uRoll;", "uniform float uDepth;", "uniform float uTime;",
    "uniform float uFlash;", "uniform float uCharge;", "uniform float uRepairGlow;",
    "uniform vec2 uTexel;",
    "vec2 rotateUV(vec2 uv, float a) { vec2 p = uv - 0.5; float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5; }",
    "void main() {",
    "  vec2 uv = rotateUV(vUv - uBob, -uRoll);",
    "  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;",
    "  vec2 pOff = uParallax * (0.017 * uDepth);",
    "  float h0 = texture2D(uMapsTex, uv).r;",
    "  vec2 uvP = uv + pOff * (h0 - 0.35);",
    "  float h1 = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0)).r;",
    "  uvP = uv + pOff * (0.5 * (h0 + h1) - 0.35);",
    "  vec4 col = texture2D(uColorTex, clamp(uvP, 0.0, 1.0));",
    "  vec4 maps = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0));",
    "  if (maps.a < 0.02) discard;",
    "  float dL = texture2D(uMapsTex, clamp(uvP - vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;",
    "  float dR = texture2D(uMapsTex, clamp(uvP + vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;",
    "  float dU = texture2D(uMapsTex, clamp(uvP - vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;",
    "  float dD = texture2D(uMapsTex, clamp(uvP + vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;",
    "  vec3 N = normalize(vec3((dL - dR) * 4.0, (dU - dD) * 4.0, 0.54));",
    "  vec3 L1 = normalize(vec3(-0.55 + uParallax.x * 0.45, -0.58 + uParallax.y * 0.45, 0.78));",
    "  vec3 L2 = normalize(vec3(-0.84, 0.48, 0.35));",
    "  vec3 V = vec3(0.0, 0.0, 1.0);",
    "  float diff1 = max(dot(N, L1), 0.0);",
    "  float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 22.0) * maps.g;",
    "  float diffGun = max(dot(N, L2), 0.0) * (uFlash + uCharge * 0.28);",
    "  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);",
    "  vec3 base = col.rgb * (0.82 + 0.34 * diff1);",
    "  base += vec3(0.95, 1.0, 0.94) * spec1 * 0.42;",
    "  base += vec3(1.0, 0.80, 0.34) * diffGun * (0.46 + 0.35 * maps.g);",
    "  base += vec3(0.20, 0.92, 0.62) * rim * (0.10 + 0.28 * uRepairGlow);",
    "  float isGreen = step(col.r + 0.04, col.g);",
    "  vec3 glowTint = mix(vec3(1.0, 0.78, 0.26) * (0.35 + 0.75 * uCharge), vec3(0.18, 0.98, 0.62) * (0.72 + 0.40 * sin(uTime * 4.5)), isGreen);",
    "  base += glowTint * maps.b;",
    "  gl_FragColor = vec4(base, maps.a);",
    "}"
  ].join("\n");

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh) || "shader compile failed";
      gl.deleteShader(sh); throw new Error(log);
    }
    return sh;
  }
  function motionReduced() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  }

  function mount(container, options, battle) {
    if (!container || !container.appendChild) throw new Error("ShipFxCannon.mount 需要一个容器元素");
    if (!options || !options.color || !options.maps) throw new Error("ShipFxCannon.mount 需要 color 与 maps 贴图地址");
    var opt = mergeOptions(options);
    var paint = options.paint || 0, skins = window.NSK.UI.TowerPaint;
    var paintHit = -10;
    var CFG = opt.cannonCfg && Object.assign({ blastSize: 84, shellSpd: 1500, shellLen: 52, shellWid: 9, casingLen: 15, casingWid: 5 }, opt.cannonCfg);
    if (!CFG) throw new Error("ShipFxCannon.mount 需要 cannonCfg");

    // ---- DOM ----
    var host = document.createElement("div");
    host.className = "shipfx-root";
    host.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:1;";
    host.dataset.state = "loading";
    var glCanvas = document.createElement("canvas");
    glCanvas.className = "shipfx-gl";
    glCanvas.setAttribute("aria-hidden", "true");
    glCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;";
    var fxCanvas = document.createElement("canvas");
    const paintHue={6:6,9:-35,12:-16}[paint];
    fxCanvas.className = "shipfx-fx";
    fxCanvas.setAttribute("aria-hidden", "true");
    fxCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:2;pointer-events:none;";
    var fbImg = document.createElement("img");
    fbImg.className = "shipfx-fallback";
    fbImg.alt = ""; fbImg.draggable = false;
    fbImg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:1;opacity:0;pointer-events:none;transition:opacity .25s ease;";
    fbImg.src = opt.fallback || opt.color;
    host.appendChild(fbImg); host.appendChild(glCanvas); host.appendChild(fxCanvas);
    container.appendChild(host);
    var fxCtx = battle ? battle.ctx : fxCanvas.getContext("2d");

    var S = {
      time: 0.4, recoil: 0, hitShake: 0, chargeProg: 0,
      mouseX: 0, mouseY: 0, smoothX: 0, smoothY: 0, pointerActive: false,
      dpr: 1, userActive: true, phase: "cruise", reportedPhase: ""
    };
    // 粒子池
    var shells = [], muzzleBlasts = [], gunSmokes = [], steamPuffs = [];
    var casings = [], incomingShots = [], hitSparks = [], repairJobs = [], weldSparks = [], thrustSparks = [];
    var mainGunTimer = 0.6, incomingTimer = 1.5, pendingStagger = [];
    var secTurrets = (CFG.secTurrets || []).map(function (t) { return { x: t.x, y: t.y, cd: t.cd || 0.35 }; });
    var repairDrones = (CFG.droneHome || []).map(function (d, i) {
      return { id: i, u: d.u, v: d.v, homeU: d.u, homeV: d.v, ru: d.ru, rv: d.rv,
               sp: d.sp, ph: d.ph, weldPhase: i * 1.9 };
    });
    var escortTimers = (CFG.escorts || []).map(function (_, i) { return 0.55 + i * 0.42; });
    var escortImgs = {};
    if (CFG.escortSrc) for (var ek in CFG.escortSrc) {
      var eim = new Image(); eim.src = CFG.escortSrc[ek]; escortImgs[ek] = eim;
    }

    var gl = null, program = null, glReady = false, layerOnly = false, destroyed = false;
    var uniforms = {}, fallbackReason = "", rafId = 0, lastTs = 0;

    function transformShipUV(u, v, w, h, bobX, bobY, roll, pitch) {
      var cx = w * 0.5, cy = h * 0.5;
      var px = (u - 0.5) * w, py = (v - 0.5) * h;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      return { x: cx + (px * cr - py * sr) + bobX - S.smoothX * 14,
               y: cy + (px * sr + py * cr) * (1 + pitch * 0.04) + bobY - S.smoothY * 10 };
    }

    function initWebGL(ci, mi) {
      gl = glCanvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: true });
      if (!gl) throw new Error("WebGL unavailable");
      program = gl.createProgram();
      if (!program) throw new Error("createProgram failed");
      gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VS_SRC));
      gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, paint ? skins.fragment(FS_SRC,paint,false) : FS_SRC));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "link failed");
      gl.useProgram(program);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var aPos = gl.getAttribLocation(program, "aPos");
      gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      function makeTex(unit, img) {
        var t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      }
      makeTex(0, ci); makeTex(1, mi);
      gl.uniform1i(gl.getUniformLocation(program, "uColorTex"), 0);
      gl.uniform1i(gl.getUniformLocation(program, "uMapsTex"), 1);
      ["uParallax", "uBob", "uRoll", "uDepth", "uTime", "uFlash", "uCharge", "uRepairGlow", "uTexel"].forEach(function (k) {
        uniforms[k] = gl.getUniformLocation(program, k);
      });
      gl.uniform2f(uniforms.uTexel, 1 / ci.width, 1 / ci.height);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      glReady = true;
    }

    function enterFallback(reason) {
      fallbackReason = reason || "unavailable";
      layerOnly = true; glReady = false;
      glCanvas.style.display = "none";
      fbImg.style.opacity = "1";
      host.dataset.state = "fallback";
      if (opt.onFallback) opt.onFallback(fallbackReason);
    }

    // ---- 粒子生成 ----
    function emitSteamBurst(w, h, bobX, bobY, roll, pitch, scaleRef, mult) {
      mult = mult == null ? 1 : mult;
      var s = (CFG.steamStrength || 0) * mult;
      if (s < 0.1) return;
      for (var vi = 0; vi < (CFG.steamVents || []).length; vi++) {
        var v = CFG.steamVents[vi];
        var pt = transformShipUV(v.x, v.y, w, h, bobX, bobY, roll, pitch);
        var bvx = PERP_X * v.dir, bvy = PERP_Y * v.dir;
        var count = s > 0.7 ? 5 : 3;
        for (var k = 0; k < count; k++) {
          var ang = Math.atan2(bvy, bvx) + (Math.random() - 0.5) * 0.45;
          var sp = (55 + Math.random() * 80) * s * scaleRef;
          steamPuffs.push({ x: pt.x + Math.cos(ang) * 3 * scaleRef, y: pt.y + Math.sin(ang) * 3 * scaleRef,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: (5.5 + Math.random() * 5.5) * s * scaleRef,
            life: 0, maxLife: 0.48 + Math.random() * 0.34 });
        }
      }
    }
    function emitRecoilSparks(w, h, bobX, bobY, roll, pitch, scaleRef) {
      var thrustAng = FIRE_ANGLE + Math.PI;
      for (var ti = 0; ti < (CFG.thrusters || []).length; ti++) {
        var th = CFG.thrusters[ti];
        var pt = transformShipUV(th.x, th.y, w, h, bobX, bobY, roll, pitch);
        for (var k = 0; k < 3; k++) {
          var a = thrustAng + (Math.random() - 0.5) * 0.38, sp = (150 + Math.random() * 180) * scaleRef;
          thrustSparks.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.22 + Math.random() * 0.14 });
        }
      }
    }
    function fireSingleBarrel(muzzleUV, w, h, bobX, bobY, roll, pitch, scaleRef) {
      if (!muzzleUV) return;
      var m = transformShipUV(muzzleUV.x, muzzleUV.y, w, h, bobX, bobY, roll, pitch);
      var ejPort = CFG.ejectPort || { x: muzzleUV.x, y: muzzleUV.y };
      var ej = transformShipUV(ejPort.x, ejPort.y, w, h, bobX, bobY, roll, pitch);
      S.recoil = Math.min(1, S.recoil + (CFG.mode === "twin_stagger" ? 0.75 : 1));
      emitRecoilSparks(w, h, bobX, bobY, roll, pitch, scaleRef);
      muzzleBlasts.push({ x: m.x, y: m.y, ang: FIRE_ANGLE,
        size: CFG.blastSize * (0.76 + 0.34) * scaleRef,
        heavy: true, planetCracker: CFG.mode === "planet_cracker", life: 0, maxLife: 0.28 });
      var sc = CFG.smokeCount || 4;
      for (var k = 0; k < sc; k++) {
        var sideAng = FIRE_ANGLE + (k % 2 === 0 ? 1 : -1) * (0.72 + Math.random() * 0.55);
        var a = k < 2 ? (FIRE_ANGLE + (Math.random() - 0.5) * 0.24) : sideAng;
        var sp = (42 + Math.random() * 88) * scaleRef;
        gunSmokes.push({ x: m.x + Math.cos(a) * 6 * scaleRef, y: m.y + Math.sin(a) * 6 * scaleRef,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (9.5 + Math.random() * 8) * scaleRef,
          life: 0, maxLife: 0.82 + Math.random() * 0.42, warm: k < 3 });
      }
      var spd = CFG.shellSpd * scaleRef;
      shells.push({ x: m.x, y: m.y, vx: FIRE_DX * spd, vy: FIRE_DY * spd, ang: FIRE_ANGLE,
        heavy: true, len: CFG.shellLen * scaleRef, wid: CFG.shellWid * scaleRef, life: 0, maxLife: 0.65 });
      var ejAng = FIRE_ANGLE - Math.PI * 0.62 + (Math.random() - 0.5) * 0.26;
      var ejSpd = (105 + Math.random() * 45) * scaleRef;
      casings.push({ x: ej.x, y: ej.y, vx: Math.cos(ejAng) * ejSpd, vy: Math.sin(ejAng) * ejSpd - 30 * scaleRef,
        rot: Math.random() * TAU, vrot: (8 + Math.random() * 8) * (Math.random() < 0.5 ? 1 : -1),
        len: CFG.casingLen * scaleRef, wid: CFG.casingWid * scaleRef, life: 0, maxLife: 1.35 });
      emitSteamBurst(w, h, bobX, bobY, roll, pitch, scaleRef, 0.9);
    }
    function fireMainSalvo(w, h, bobX, bobY, roll, pitch, scaleRef) {
      var muzzles = CFG.muzzles || [];
      if (!muzzles.length) return;
      if (CFG.mode === "twin_stagger" && muzzles.length > 1) {
        fireSingleBarrel(muzzles[0], w, h, bobX, bobY, roll, pitch, scaleRef);
        pendingStagger.push({ delay: 0.18, muzzle: muzzles[1] });
      } else if (CFG.mode === "tri_stagger" && muzzles.length > 1) {
        for (var i = 0; i < muzzles.length; i++) pendingStagger.push({ delay: i * 0.2, muzzle: muzzles[i] });
      } else {
        fireSingleBarrel(muzzles[0], w, h, bobX, bobY, roll, pitch, scaleRef);
      }
    }
    function fireSecondaryShell(ox, oy, scaleRef, spread, light) {
      var ang = FIRE_ANGLE + (Math.random() - 0.5) * (spread == null ? 0.09 : spread);
      var spd = (light ? 980 : 1220) * scaleRef;
      shells.push({ x: ox, y: oy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, ang: ang,
        heavy: false, len: (light ? 20 : 24) * scaleRef, wid: (light ? 3.0 : 3.6) * scaleRef, life: 0, maxLife: 0.52 });
      muzzleBlasts.push({ x: ox, y: oy, ang: ang, size: (light ? 22 : 28) * scaleRef, heavy: false, life: 0, maxLife: 0.15 });
    }
    function spawnIncomingHullHit(w, h, bobX, bobY, roll, pitch, scaleRef) {
      var zones = CFG.hullZones || [];
      if (!zones.length) return;
      var z = zones[Math.floor(Math.random() * zones.length)];
      var target = transformShipUV(z.x, z.y, w, h, bobX, bobY, roll, pitch);
      var inAng = Math.atan2(z.ny, z.nx) + (Math.random() - 0.5) * 0.35;
      var dist = (240 + Math.random() * 130) * scaleRef;
      incomingShots.push({ sx: target.x + Math.cos(inAng) * dist, sy: target.y + Math.sin(inAng) * dist,
        zone: z, t: 0, dur: 0.24 + Math.random() * 0.08 });
    }
    function triggerHullImpactAndRepair(x, y, zone, scaleRef) {
      S.hitShake = 0.65;
      var baseAng = Math.atan2(zone.ny, zone.nx);
      for (var i = 0; i < 22; i++) {
        var a = baseAng + (Math.random() - 0.5) * 1.8, sp = (100 + Math.random() * 230) * scaleRef;
        hitSparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0,
          maxLife: 0.26 + Math.random() * 0.28, size: (1.6 + Math.random() * 2) * scaleRef });
      }
      repairJobs.push({ u: zone.x, v: zone.y, r: (24 + Math.random() * 9) * scaleRef, life: 0, maxLife: 2.3, weldAcc: 0 });
    }

    // ---- 绘制 ----
    function drawThrusters(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, dt, recoilEase) {
      var thrusters = CFG.thrusters || [];
      if (!thrusters.length) return;
      var thrustAng = FIRE_ANGLE + Math.PI;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (var i = 0; i < thrusters.length; i++) {
        var th = thrusters[i];
        var pt = transformShipUV(th.x, th.y, w, h, bobX, bobY, roll, pitch);
        var fl = 0.86 + 0.14 * Math.sin(S.time * 36 + i * 2.1);
        var len = 46 * th.size * (1 + recoilEase * 0.72) * fl * scaleRef;
        var rad = 9.5 * th.size * (1 + recoilEase * 0.25) * scaleRef;
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(thrustAng);
        var g1 = ctx.createLinearGradient(0, 0, len, 0);
        g1.addColorStop(0, "rgba(255,253,235,0.96)"); g1.addColorStop(0.32, "rgba(250,204,21,0.82)");
        g1.addColorStop(0.72, "rgba(217,119,6,0.34)"); g1.addColorStop(1, "rgba(180,83,9,0)");
        ctx.fillStyle = g1; ctx.beginPath(); ctx.moveTo(0, -rad * 0.7);
        ctx.quadraticCurveTo(len * 0.55, -rad * 0.4, len, 0);
        ctx.quadraticCurveTo(len * 0.55, rad * 0.4, 0, rad * 0.7); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      for (var j = thrustSparks.length - 1; j >= 0; j--) {
        var ts = thrustSparks[j]; ts.life += dt;
        if (ts.life >= ts.maxLife) { thrustSparks.splice(j, 1); continue; }
        var ox = ts.x, oy = ts.y; ts.x += ts.vx * dt; ts.y += ts.vy * dt;
        var k = 1 - ts.life / ts.maxLife;
        ctx.strokeStyle = "rgba(254,240,138," + (0.88 * k).toFixed(4) + ")"; ctx.lineWidth = 1.8 * k * scaleRef;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ts.x, ts.y); ctx.stroke();
      }
      ctx.restore();
    }
    function drawSteam(ctx, dt, scaleRef) {
      ctx.save();
      for (var i = steamPuffs.length - 1; i >= 0; i--) {
        var sp = steamPuffs[i]; sp.life += dt;
        if (sp.life >= sp.maxLife) { steamPuffs.splice(i, 1); continue; }
        sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= 0.91; sp.vy *= 0.91;
        var p = sp.life / sp.maxLife, rad = sp.r * (0.65 + p * 2.2), alpha = Math.pow(1 - p, 1.35) * 0.62;
        var sg = ctx.createRadialGradient(sp.x, sp.y, rad * 0.1, sp.x, sp.y, rad);
        sg.addColorStop(0, "rgba(248,252,255," + alpha.toFixed(4) + ")");
        sg.addColorStop(0.5, "rgba(218,232,238," + (alpha * 0.55).toFixed(4) + ")");
        sg.addColorStop(1, "rgba(180,200,210,0)");
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sp.x, sp.y, rad, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function drawGunSmoke(ctx, dt, scaleRef) {
      ctx.save();
      for (var i = gunSmokes.length - 1; i >= 0; i--) {
        var s = gunSmokes[i]; s.life += dt;
        if (s.life >= s.maxLife) { gunSmokes.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.93; s.vy *= 0.93;
        var p = s.life / s.maxLife, rad = s.r * (0.75 + p * 2.1), alpha = Math.pow(1 - p, 1.45) * 0.58;
        var sg = ctx.createRadialGradient(s.x, s.y, rad * 0.15, s.x, s.y, rad);
        if (s.warm && p < 0.3) {
          sg.addColorStop(0, "rgba(255,240,195," + alpha.toFixed(4) + ")");
          sg.addColorStop(0.55, "rgba(210,190,165," + (alpha * 0.6).toFixed(4) + ")");
          sg.addColorStop(1, "rgba(160,165,175,0)");
        } else {
          sg.addColorStop(0, "rgba(226,232,238," + alpha.toFixed(4) + ")");
          sg.addColorStop(0.55, "rgba(170,178,186," + (alpha * 0.55).toFixed(4) + ")");
          sg.addColorStop(1, "rgba(120,128,136,0)");
        }
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(s.x, s.y, rad, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function drawCasings(ctx, dt, scaleRef) {
      ctx.save();
      for (var i = casings.length - 1; i >= 0; i--) {
        var c = casings[i]; c.life += dt;
        if (c.life >= c.maxLife) { casings.splice(i, 1); continue; }
        c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vrot * dt;
        var k = Math.min(1, (1 - c.life / c.maxLife) * 2);
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
        ctx.fillStyle = "rgba(251,191,36," + k.toFixed(4) + ")";
        ctx.strokeStyle = "rgba(255,251,235," + k.toFixed(4) + ")";
        ctx.lineWidth = 1.1 * scaleRef;
        ctx.fillRect(-c.len * 0.5, -c.wid * 0.5, c.len, c.wid);
        ctx.strokeRect(-c.len * 0.5, -c.wid * 0.5, c.len, c.wid);
        ctx.restore();
      }
      ctx.restore();
    }
    function drawCoils(ctx, w, h, bobX, bobY, roll, pitch, scaleRef) {
      if (S.chargeProg <= 0.08) return;
      var coils = CFG.coils || [], n = coils.length;
      if (!n) return;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (var ci = 0; ci < n; ci++) {
        var threshold = (ci / n) * 0.65;
        var segK = Math.max(0, Math.min(1, (S.chargeProg - threshold) / 0.38));
        if (segK <= 0.02) continue;
        var c = coils[ci];
        var cp = transformShipUV(c.x, c.y, w, h, bobX, bobY, roll, pitch);
        var rad = c.r * (0.75 + 0.4 * segK) * scaleRef;
        var cg = ctx.createRadialGradient(cp.x, cp.y, 1, cp.x, cp.y, rad);
        cg.addColorStop(0, "rgba(255,252,228," + (0.82 * segK).toFixed(4) + ")");
        cg.addColorStop(0.45, "rgba(251,191,36," + (0.48 * segK).toFixed(4) + ")");
        cg.addColorStop(1, "rgba(234,88,12,0)");
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cp.x, cp.y, rad, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function drawIncoming(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, dt) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (var i = incomingShots.length - 1; i >= 0; i--) {
        var sh = incomingShots[i]; sh.t += dt;
        var p = Math.min(1, sh.t / sh.dur);
        var target = transformShipUV(sh.zone.x, sh.zone.y, w, h, bobX, bobY, roll, pitch);
        var cx = sh.sx + (target.x - sh.sx) * p, cy = sh.sy + (target.y - sh.sy) * p;
        var pp = Math.max(0, p - 0.22), px = sh.sx + (target.x - sh.sx) * pp, py = sh.sy + (target.y - sh.sy) * pp;
        var ig = ctx.createLinearGradient(px, py, cx, cy);
        ig.addColorStop(0, "rgba(244,63,94,0)"); ig.addColorStop(0.6, "rgba(244,63,94,0.85)"); ig.addColorStop(1, "rgba(255,228,230,1)");
        ctx.strokeStyle = ig; ctx.lineWidth = 3.8 * scaleRef;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(cx, cy); ctx.stroke();
        if (p >= 1) { triggerHullImpactAndRepair(target.x, target.y, sh.zone, scaleRef); incomingShots.splice(i, 1); }
      }
      for (var j = hitSparks.length - 1; j >= 0; j--) {
        var sp = hitSparks[j]; sp.life += dt;
        if (sp.life >= sp.maxLife) { hitSparks.splice(j, 1); continue; }
        var ox = sp.x, oy = sp.y; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= 0.93; sp.vy *= 0.93;
        var k = 1 - sp.life / sp.maxLife;
        ctx.strokeStyle = "rgba(255,215,130," + (0.96 * k).toFixed(4) + ")"; ctx.lineWidth = sp.size * k;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(sp.x, sp.y); ctx.stroke();
      }
      ctx.restore();
    }
    function drawRepairs(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, dt) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (var i = repairJobs.length - 1; i >= 0; i--) {
        var job = repairJobs[i]; job.life += dt;
        if (job.life >= job.maxLife) { repairJobs.splice(i, 1); continue; }
        var p = job.life / job.maxLife;
        var pt = transformShipUV(job.u, job.v, w, h, bobX, bobY, roll, pitch);
        var damageAlpha = Math.max(0, 1 - p * 1.35);
        if (damageAlpha > 0.02) {
          var dg = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, job.r * 0.85);
          dg.addColorStop(0, "rgba(255,160,80," + (0.9 * damageAlpha).toFixed(4) + ")");
          dg.addColorStop(0.45, "rgba(220,38,38," + (0.72 * damageAlpha).toFixed(4) + ")");
          dg.addColorStop(1, "rgba(153,27,27,0)");
          ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(pt.x, pt.y, job.r * 0.85, 0, TAU); ctx.fill();
        }
        if (p > 0.1) {
          var rp = (p - 0.1) / 0.9, fade = Math.sin(rp * Math.PI), rad = job.r * (0.85 + 0.3 * fade);
          ctx.strokeStyle = "rgba(52,211,153," + (0.88 * fade).toFixed(4) + ")"; ctx.lineWidth = 1.9 * scaleRef;
          ctx.beginPath();
          for (var hIdx = 0; hIdx < 6; hIdx++) {
            var a = (hIdx / 6) * TAU + S.time * 0.7;
            var hx = pt.x + Math.cos(a) * rad, hy = pt.y + Math.sin(a) * rad;
            hIdx ? ctx.lineTo(hx, hy) : ctx.moveTo(hx, hy);
          }
          ctx.closePath(); ctx.stroke();
          var ng = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad);
          ng.addColorStop(0, "rgba(167,243,208," + (0.42 * fade).toFixed(4) + ")");
          ng.addColorStop(0.6, "rgba(16,185,129," + (0.26 * fade).toFixed(4) + ")");
          ng.addColorStop(1, "rgba(5,150,105,0)");
          ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(pt.x, pt.y, rad, 0, TAU); ctx.fill();
          var scanOffset = Math.sin(S.time * 14 + i) * rad * 0.65;
          var weldY = pt.y + Math.cos(S.time * 19 + i) * rad * 0.45;
          ctx.strokeStyle = "rgba(167,243,208," + (0.95 * fade).toFixed(4) + ")"; ctx.lineWidth = 1.5 * scaleRef;
          ctx.beginPath(); ctx.moveTo(pt.x - rad * 0.75, weldY); ctx.lineTo(pt.x + rad * 0.75, weldY); ctx.stroke();
          var weldX = pt.x + scanOffset;
          var wg = ctx.createRadialGradient(weldX, weldY, 0.5, weldX, weldY, 9 * scaleRef);
          wg.addColorStop(0, "rgba(255,255,255," + (0.98 * fade).toFixed(4) + ")");
          wg.addColorStop(0.45, "rgba(52,211,153," + (0.85 * fade).toFixed(4) + ")");
          wg.addColorStop(1, "rgba(16,185,129,0)");
          ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(weldX, weldY, 9 * scaleRef, 0, TAU); ctx.fill();
          job.weldAcc += dt;
          if (job.weldAcc > 0.05) {
            job.weldAcc = 0;
            var wa = Math.random() * TAU, wsp = (40 + Math.random() * 80) * scaleRef;
            weldSparks.push({ x: weldX, y: weldY, vx: Math.cos(wa) * wsp, vy: Math.sin(wa) * wsp, life: 0, maxLife: 0.24 + Math.random() * 0.16 });
          }
        }
      }
      for (var j = weldSparks.length - 1; j >= 0; j--) {
        var ws = weldSparks[j]; ws.life += dt;
        if (ws.life >= ws.maxLife) { weldSparks.splice(j, 1); continue; }
        ws.x += ws.vx * dt; ws.y += ws.vy * dt;
        var ks = 1 - ws.life / ws.maxLife;
        ctx.fillStyle = "rgba(167,243,208," + (0.95 * ks).toFixed(4) + ")";
        ctx.beginPath(); ctx.arc(ws.x, ws.y, 1.7 * ks * scaleRef, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function drawDrones(ctx, w, h, bobX, bobY, roll, pitch, scaleRef, dt) {
      if (!repairDrones.length) return;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (var di = 0; di < repairDrones.length; di++) {
        var dr = repairDrones[di];
        var destU = dr.homeU + Math.cos(S.time * dr.sp + dr.ph) * dr.ru;
        var destV = dr.homeV + Math.sin(S.time * dr.sp * 1.3 + dr.ph) * dr.rv;
        var activeJob = null;
        if (repairJobs.length) {
          activeJob = repairJobs[di % repairJobs.length];
          var hoverAng = S.time * 1.4 + di * 2.1;
          destU = activeJob.u + Math.cos(hoverAng) * 0.032;
          destV = activeJob.v + Math.sin(hoverAng) * 0.026 - 0.018;
        }
        var lerpRate = activeJob ? 6.5 : 2.2;
        dr.u += (destU - dr.u) * Math.min(1, dt * lerpRate);
        dr.v += (destV - dr.v) * Math.min(1, dt * lerpRate);
        var dpt = transformShipUV(dr.u, dr.v, w, h, bobX, bobY, roll, pitch);
        if (activeJob) {
          var jpt = transformShipUV(activeJob.u, activeJob.v, w, h, bobX, bobY, roll, pitch);
          if (Math.hypot(jpt.x - dpt.x, jpt.y - dpt.y) < 90 * scaleRef) {
            var flicker = 0.55 + 0.45 * Math.sin(S.time * 48 + dr.weldPhase);
            ctx.strokeStyle = "rgba(186,255,240," + (0.95 * flicker).toFixed(4) + ")"; ctx.lineWidth = 2 * scaleRef;
            ctx.beginPath(); ctx.moveTo(dpt.x, dpt.y); ctx.lineTo(jpt.x, jpt.y); ctx.stroke();
            ctx.strokeStyle = "rgba(52,211,153," + (0.48 * flicker).toFixed(4) + ")"; ctx.lineWidth = 5.5 * scaleRef;
            ctx.beginPath(); ctx.moveTo(dpt.x, dpt.y); ctx.lineTo(jpt.x, jpt.y); ctx.stroke();
          }
        } else {
          var coneLen = 20 * scaleRef;
          var cg = ctx.createLinearGradient(dpt.x, dpt.y, dpt.x, dpt.y + coneLen);
          cg.addColorStop(0, "rgba(52,211,153,0.36)"); cg.addColorStop(1, "rgba(16,185,129,0)");
          ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(dpt.x, dpt.y);
          ctx.lineTo(dpt.x - 10 * scaleRef, dpt.y + coneLen);
          ctx.lineTo(dpt.x + 10 * scaleRef, dpt.y + coneLen); ctx.closePath(); ctx.fill();
        }
        var drSize = 4.2 * scaleRef;
        ctx.fillStyle = "rgba(195,220,205,0.92)";
        ctx.fillRect(dpt.x - drSize, dpt.y - drSize * 0.65, drSize * 2, drSize * 1.3);
        var dg = ctx.createRadialGradient(dpt.x, dpt.y, 0.5, dpt.x, dpt.y, 7.5 * scaleRef);
        dg.addColorStop(0, "rgba(255,255,255,0.95)"); dg.addColorStop(0.45, "rgba(52,211,153,0.85)"); dg.addColorStop(1, "rgba(16,185,129,0)");
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(dpt.x, dpt.y, 7.5 * scaleRef, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function drawEscorts(ctx, w, h, scaleRef, dt, combatOn) {
      var escorts = CFG.escorts || [];
      if (!escorts.length) return;
      var thrustAng = FIRE_ANGLE + Math.PI;
      for (var i = 0; i < escorts.length; i++) {
        var esc = escorts[i];
        var img = escortImgs[esc.type];
        if (!img || !img.complete || !img.naturalWidth) continue;
        var isT3 = esc.type === "t3";
        var ex = esc.u * w + Math.sin(S.time * (isT3 ? 0.95 : 1.25) + esc.phase) * (isT3 ? 6 : 9) * scaleRef - S.smoothX * (isT3 ? 18 : 12);
        var ey = esc.v * h + Math.cos(S.time * (isT3 ? 1.15 : 1.45) + esc.phase) * (isT3 ? 4.5 : 6.5) * scaleRef - S.smoothY * (isT3 ? 12 : 8);
        var shipW = esc.size * scaleRef, shipH = shipW * (img.naturalHeight / img.naturalWidth);
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        ctx.translate(ex + shipW * 0.42, ey - shipH * 0.16); ctx.rotate(thrustAng);
        var flen = (isT3 ? 32 : 22) * scaleRef, frad = (isT3 ? 7 : 5) * scaleRef;
        var tg = ctx.createLinearGradient(0, 0, flen, 0);
        tg.addColorStop(0, "rgba(255,250,224,0.9)"); tg.addColorStop(0.45, "rgba(250,204,21,0.7)"); tg.addColorStop(1, "rgba(217,119,6,0)");
        ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(0, -frad * 0.6); ctx.lineTo(flen, 0); ctx.lineTo(0, frad * 0.6); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.sin(S.time * 1.1 + esc.phase) * 0.02);
        ctx.drawImage(img, -shipW * 0.5, -shipH * 0.5, shipW, shipH); ctx.restore();
        if (combatOn) {
          escortTimers[i] -= dt;
          if (escortTimers[i] <= 0) {
            escortTimers[i] = (isT3 ? 0.85 : 1.15) + Math.random() * 0.4;
            fireSecondaryShell(ex - shipW * 0.36, ey + shipH * 0.24, scaleRef, 0.06, !isT3);
          }
        }
      }
    }
    function drawBlasts(ctx, dt, scaleRef) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (var i = muzzleBlasts.length - 1; i >= 0; i--) {
        var mb = muzzleBlasts[i]; mb.life += dt;
        if (mb.life >= mb.maxLife) { muzzleBlasts.splice(i, 1); continue; }
        var p = mb.life / mb.maxLife, k = 1 - p;
        ctx.save(); ctx.translate(mb.x, mb.y); ctx.rotate(mb.ang);
        if (mb.heavy) {
          for (var s = -1; s <= 1; s += 2) {
            ctx.save(); ctx.rotate(s * 1.12);
            var wLen = mb.size * (mb.planetCracker ? 0.68 + p * 0.78 : 0.65 + p * 0.72);
            var wRad = mb.size * (mb.planetCracker ? 0.30 : 0.24) * k;
            var wg = ctx.createLinearGradient(0, 0, wLen, 0);
            wg.addColorStop(0, "rgba(255,255,245," + (0.96 * k).toFixed(4) + ")");
            wg.addColorStop(0.35, "rgba(253,224,71," + (0.84 * k).toFixed(4) + ")");
            wg.addColorStop(0.75, "rgba(249,115,22," + (0.4 * k).toFixed(4) + ")");
            wg.addColorStop(1, "rgba(234,88,12,0)");
            ctx.fillStyle = wg; ctx.beginPath(); ctx.moveTo(0, -wRad * 0.6); ctx.lineTo(wLen, 0); ctx.lineTo(0, wRad * 0.6); ctx.closePath(); ctx.fill();
            ctx.restore();
          }
          ctx.strokeStyle = "rgba(255,247,214," + (0.8 * k).toFixed(4) + ")"; ctx.lineWidth = 3 * k * scaleRef;
          ctx.beginPath(); ctx.ellipse(mb.size * 0.24 * p, 0, mb.size * 0.20 * (0.4 + p * 1.3), mb.size * 0.72 * (0.4 + p * 1.3), 0, 0, TAU); ctx.stroke();
        }
        var fLen = mb.size * (mb.heavy ? 1.25 : 0.92) * (0.6 + 0.5 * k);
        var fRad = mb.size * (mb.heavy ? 0.30 : 0.24) * k;
        var fg = ctx.createLinearGradient(0, 0, fLen, 0);
        fg.addColorStop(0, "rgba(255,255,255," + (0.98 * k).toFixed(4) + ")");
        fg.addColorStop(0.45, "rgba(254,240,138," + (0.84 * k).toFixed(4) + ")");
        fg.addColorStop(1, "rgba(245,158,11,0)");
        ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(0, -fRad); ctx.lineTo(fLen, 0); ctx.lineTo(0, fRad); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      // 穿甲弹
      for (var j = shells.length - 1; j >= 0; j--) {
        var sh = shells[j]; sh.life += dt;
        if (battle ? sh.life > 3 || battle.arrive(sh, dt, false) : sh.life >= sh.maxLife || sh.x < -120 || sh.y > 800 + 120) { shells.splice(j, 1); continue; }
        sh.x += sh.vx * dt; sh.y += sh.vy * dt;
        ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.ang);
        var tail = sh.heavy ? sh.len * 3.4 : sh.len * 2.3;
        var tg = ctx.createLinearGradient(-tail, 0, sh.len * 0.5, 0);
        tg.addColorStop(0, "rgba(245,158,11,0)");
        tg.addColorStop(0.55, sh.heavy ? "rgba(253,224,71,0.72)" : "rgba(253,224,71,0.55)");
        tg.addColorStop(1, "rgba(255,255,255,0.98)");
        ctx.strokeStyle = tg; ctx.lineWidth = sh.wid;
        ctx.beginPath(); ctx.moveTo(-tail, 0); ctx.lineTo(sh.len * 0.4, 0); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.beginPath();
        ctx.moveTo(sh.len * 0.55, 0); ctx.lineTo(0, -sh.wid * 0.55);
        ctx.lineTo(-sh.len * 0.5, 0); ctx.lineTo(0, sh.wid * 0.55); ctx.closePath(); ctx.fill();
        if (sh.heavy) {
          ctx.strokeStyle = "rgba(255,251,235,0.56)"; ctx.lineWidth = 1.7 * scaleRef;
          ctx.beginPath(); ctx.moveTo(-sh.len * 0.65, -sh.wid * 2); ctx.lineTo(sh.len * 0.65, 0);
          ctx.lineTo(-sh.len * 0.65, sh.wid * 2); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function drawFxLayer(dt, w, h, scaleRef, combatOn, recoilEase) {
      if (battle) battle.prepare(w, h); else fxCtx.clearRect(0, 0, w, h);
      var bobX = (Math.sin(S.time * 1.15) * 3 - FIRE_DX * recoilEase * CFG.recoilKick) * scaleRef + (Math.random() - 0.5) * 7 * S.hitShake * scaleRef;
      var bobY = (Math.cos(S.time * 1.45) * 3.5 - FIRE_DY * recoilEase * CFG.recoilKick) * scaleRef + (Math.random() - 0.5) * 7 * S.hitShake * scaleRef;
      var roll = Math.sin(S.time * 0.9) * 0.011 + S.smoothX * 0.018;
      var pitch = S.smoothY * 0.35;

      // 错峰队列
      for (var i = pendingStagger.length - 1; i >= 0; i--) {
        pendingStagger[i].delay -= dt;
        if (pendingStagger[i].delay <= 0) {
          var item = pendingStagger.splice(i, 1)[0];
          fireSingleBarrel(item.muzzle, w, h, bobX, bobY, roll, pitch, scaleRef);
        }
      }
      // 主炮节拍 + 蓄能 + 副炮
      if (combatOn) {
        mainGunTimer -= dt;
        if (mainGunTimer < (CFG.chargeDur || 0.3)) {
          S.chargeProg = Math.max(0, Math.min(1, 1 - mainGunTimer / CFG.chargeDur));
        } else S.chargeProg *= 0.88;
        if (mainGunTimer <= 0) {
          mainGunTimer = CFG.fireInterval || 1;
          S.chargeProg = 0;
          fireMainSalvo(w, h, bobX, bobY, roll, pitch, scaleRef);
        }
        for (var ti = 0; ti < secTurrets.length; ti++) {
          var t = secTurrets[ti]; t.cd -= dt;
          if (t.cd <= 0) {
            t.cd = 0.72 + Math.random() * 0.55;
            var pt = transformShipUV(t.x, t.y, w, h, bobX, bobY, roll, pitch);
            fireSecondaryShell(pt.x, pt.y, scaleRef);
          }
        }
        incomingTimer -= dt;
        if (incomingTimer <= 0) { incomingTimer = 2.25 + Math.random() * 0.95; spawnIncomingHullHit(w, h, bobX, bobY, roll, pitch, scaleRef); }
      } else S.chargeProg *= 0.9;

      drawThrusters(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, dt, recoilEase);
      drawEscorts(fxCtx, w, h, scaleRef, dt, combatOn);
      drawSteam(fxCtx, dt, scaleRef);
      drawGunSmoke(fxCtx, dt, scaleRef);
      drawCasings(fxCtx, dt, scaleRef);
      drawCoils(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef);
      drawIncoming(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, dt);
      drawRepairs(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, dt);
      drawDrones(fxCtx, w, h, bobX, bobY, roll, pitch, scaleRef, dt);
      drawBlasts(fxCtx, dt, scaleRef);
    }

    function renderFrame(dt) {
      S.time += dt;
      S.recoil = Math.max(0, S.recoil - dt * (CFG.recoilDecay || 3));
      S.hitShake = Math.max(0, S.hitShake - dt * 3.5);
      if (S.firing && S.time - S.fireStartT >= (CFG.fireInterval || 1)) S.firing = false;
      var desiredX = S.pointerActive ? S.pointerX : 0, desiredY = S.pointerActive ? S.pointerY : 0;
      var lerp = Math.min(1, dt * 7);
      S.smoothX += (desiredX - S.smoothX) * lerp;
      S.smoothY += (desiredY - S.smoothY) * lerp;
      var w = glCanvas.width, h = glCanvas.height, scaleRef = w / 1024;
      var combatOn = S.firing;
      var recoilEase = S.recoil * S.recoil;
      S.phase = combatOn ? "firing" : (S.hitShake > 0.1 ? "repair" : "cruise");
      if (S.phase !== S.reportedPhase) { S.reportedPhase = S.phase; if (opt.onPhase) opt.onPhase(S.phase); }

      var bobX = (Math.sin(S.time * 1.15) * 3 - FIRE_DX * recoilEase * CFG.recoilKick) * scaleRef;
      var bobY = (Math.cos(S.time * 1.45) * 3.5 - FIRE_DY * recoilEase * CFG.recoilKick) * scaleRef;
      var roll = Math.sin(S.time * 0.9) * 0.011 + S.smoothX * 0.018;
      if (glReady && gl) {
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform2f(uniforms.uParallax, S.smoothX, S.smoothY);
        gl.uniform2f(uniforms.uBob, bobX / w, bobY / h);
        gl.uniform1f(uniforms.uRoll, roll); gl.uniform1f(uniforms.uDepth, 1);
        gl.uniform1f(uniforms.uTime, S.time);
        gl.uniform1f(uniforms.uFlash, recoilEase);
        gl.uniform1f(uniforms.uCharge, S.chargeProg);
        gl.uniform1f(uniforms.uRepairGlow, repairJobs.length ? 1 : 0.25);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if(paintHue){fxCtx.save();fxCtx.filter="hue-rotate("+paintHue+"deg)"}
      drawFxLayer(dt, w, h, scaleRef, combatOn, recoilEase);
      if(paintHue)fxCtx.restore();
      if(paint)skins.effects(fxCtx,paint,S.time,{x:w/2+bobX,y:h/2+bobY},h,roll,S.time-paintHit,[],{charge:0},!battle);
      if (opt.onStats) opt.onStats({ shells: shells.length, repairs: repairJobs.length, drones: repairDrones.length });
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
      lastTs = 0; rafId = requestAnimationFrame(loop);
    }
    function resize() {
      var rect = container.getBoundingClientRect();
      var dprCap = (window.matchMedia && window.matchMedia("(hover: none)").matches) ? opt.mobileMaxDpr : opt.maxDpr;
      var dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      var pw = Math.max(2, Math.round(rect.width * dpr)), ph = Math.max(2, Math.round(rect.height * dpr));
      if (glCanvas.width !== pw || glCanvas.height !== ph) {
        glCanvas.width = pw; glCanvas.height = ph;
        fxCanvas.width = pw; fxCanvas.height = ph;
        if (gl) gl.viewport(0, 0, pw, ph);
      }
      S.dpr = dpr;
    }
    function fire() {
      if (destroyed || !S.userActive) return false;
      S.firing = true; S.fireStartT = S.time;
      var w = fxCanvas.width, h = fxCanvas.height, sr = w / 1024;
      fireMainSalvo(w, h, 0, 0, 0, 0, sr);
      ensureLoop(); return true;
    }
    function hit() {
      paintHit=S.time;
      if (destroyed || !S.userActive) return false;
      var w = fxCanvas.width, h = fxCanvas.height, sr = w / 1024;
      spawnIncomingHullHit(w, h, 0, 0, 0, 0, sr);
      for (var i = incomingShots.length - 1; i >= 0 && i >= incomingShots.length - 1; i--) {
        var sh = incomingShots[i];
        var target = transformShipUV(sh.zone.x, sh.zone.y, w, h, 0, 0, 0, 0);
        triggerHullImpactAndRepair(target.x, target.y, sh.zone, sr);
        incomingShots.splice(i, 1);
      }
      ensureLoop(); return true;
    }
    function setActive(active) {
      S.userActive = !!active;
      if (S.userActive) ensureLoop();
      else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }
    function setMode(mode) {
      if (mode !== "float" && mode !== "attack") return false;
      opt.mode = mode; S.firing = false; return true;
    }
    function getState() {
      return {
        ready: glReady, degraded: layerOnly, fallbackReason: fallbackReason,
        dpr: S.dpr, width: glCanvas.width, height: glCanvas.height,
        phase: S.phase, firing: S.firing, mode: opt.mode,
        shells: shells.length, repairs: repairJobs.length, drones: repairDrones.length,
        reducedMotion: motionReduced()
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

    if (opt.pointerTilt) {
      host.addEventListener("pointermove", function (ev) {
        var rect = host.getBoundingClientRect();
        S.pointerX = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
        S.pointerY = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
        S.pointerActive = true; ensureLoop();
      });
      host.addEventListener("pointerleave", function () { S.pointerActive = false; S.pointerX = 0; S.pointerY = 0; });
    }
    if (opt.tapShieldHit) host.addEventListener("click", function () { hit(); });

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
    }).catch(function () {
      if (destroyed) return;
      enterFallback("texture-load-failed");
      ensureLoop();
    });

    return {
      el: host, fire: fire, hit: hit, setMode: setMode, setActive: setActive,
      resize: resize, destroy: destroy, getState: getState,
      cycleTotal: CFG.fireInterval || 1
    };
  }

  root.UI.ShipFxCannon = { mount: mount };
})();
