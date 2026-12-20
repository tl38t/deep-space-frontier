(function(UI){
"use strict";
const ships={
  "dolphin": {
    "id": "c3",
    "tier": "T3",
    "name": "驮星级",
    "shortName": "驮星级",
    "fileName": "tuoxing_t3_3d.html",
    "auraCenter": [
      0.5,
      0.54
    ],
    "auraRx": 0.42,
    "auraRy": 0.21,
    "mastPeaks": [
      {
        "x": 0.553,
        "y": 0.052,
        "primary": true
      },
      {
        "x": 0.594,
        "y": 0.165,
        "primary": false
      }
    ],
    "radars": [
      {
        "x": 0.535,
        "y": 0.125,
        "size": 19,
        "range": 265,
        "speed": 1.35,
        "phase": 0.3
      },
      {
        "x": 0.487,
        "y": 0.282,
        "size": 15,
        "range": 205,
        "speed": -1.75,
        "phase": 2.2
      }
    ],
    "barRadars": [
      {
        "x": 0.553,
        "y": 0.088,
        "len": 26,
        "speed": 2.6
      }
    ],
    "holo": {
      "x": 0.628,
      "y": 0.24,
      "r": 34
    },
    "droneBays": [
      {
        "x": 0.592,
        "y": 0.625,
        "dx": 0.72,
        "dy": 0.69
      },
      {
        "x": 0.648,
        "y": 0.535,
        "dx": 0.78,
        "dy": 0.62
      }
    ],
    "bayRunways": [
      {
        "x1": 0.575,
        "y1": 0.665,
        "x2": 0.725,
        "y2": 0.585
      }
    ],
    "droneCount": 5,
    "searchlights": [
      {
        "x": 0.448,
        "y": 0.425,
        "len": 185,
        "spread": 0.17,
        "angle": 2.63
      },
      {
        "x": 0.132,
        "y": 0.745,
        "len": 175,
        "spread": 0.19,
        "angle": 2.62
      }
    ],
    "beacons": [
      {
        "x": 0.553,
        "y": 0.052,
        "color": "cyan",
        "phase": 0
      },
      {
        "x": 0.594,
        "y": 0.165,
        "color": "amber",
        "phase": 1.1
      },
      {
        "x": 0.252,
        "y": 0.61,
        "color": "cyan",
        "phase": 2.2
      },
      {
        "x": 0.128,
        "y": 0.745,
        "color": "amber",
        "phase": 0.7
      },
      {
        "x": 0.745,
        "y": 0.612,
        "color": "amber",
        "phase": 2.8
      }
    ],
    "engines": [
      {
        "x": 0.818,
        "y": 0.198,
        "s": 1
      },
      {
        "x": 0.918,
        "y": 0.268,
        "s": 1.12
      },
      {
        "x": 0.912,
        "y": 0.432,
        "s": 0.96
      }
    ],
    "base": "assets/ships/fx/dolphin/",
    "z": 0.82,
    "command": true
  },
  "yunjin": {
    "id": "c4",
    "tier": "T4",
    "name": "云津级",
    "shortName": "云津级",
    "fileName": "yunjin_t4_3d.html",
    "auraCenter": [
      0.5,
      0.54
    ],
    "auraRx": 0.45,
    "auraRy": 0.22,
    "mastPeaks": [
      {
        "x": 0.708,
        "y": 0.042,
        "primary": true
      },
      {
        "x": 0.556,
        "y": 0.118,
        "primary": true
      }
    ],
    "radars": [
      {
        "x": 0.536,
        "y": 0.212,
        "size": 17,
        "range": 265,
        "speed": 1.25,
        "phase": 0.5
      },
      {
        "x": 0.588,
        "y": 0.258,
        "size": 21,
        "range": 295,
        "speed": -1.45,
        "phase": 3
      }
    ],
    "barRadars": [
      {
        "x": 0.708,
        "y": 0.128,
        "len": 30,
        "speed": 2.2
      },
      {
        "x": 0.556,
        "y": 0.165,
        "len": 22,
        "speed": -3.1
      }
    ],
    "holo": {
      "x": 0.508,
      "y": 0.305,
      "r": 42
    },
    "droneBays": [
      {
        "x": 0.642,
        "y": 0.652,
        "dx": 0.72,
        "dy": 0.69
      },
      {
        "x": 0.732,
        "y": 0.615,
        "dx": 0.75,
        "dy": 0.66
      },
      {
        "x": 0.402,
        "y": 0.398,
        "dx": -0.78,
        "dy": -0.62
      },
      {
        "x": 0.448,
        "y": 0.358,
        "dx": -0.78,
        "dy": -0.62
      }
    ],
    "bayRunways": [
      {
        "x1": 0.635,
        "y1": 0.725,
        "x2": 0.785,
        "y2": 0.645
      },
      {
        "x1": 0.355,
        "y1": 0.405,
        "x2": 0.475,
        "y2": 0.335
      }
    ],
    "droneCount": 8,
    "searchlights": [
      {
        "x": 0.478,
        "y": 0.468,
        "len": 205,
        "spread": 0.17,
        "angle": 2.62
      },
      {
        "x": 0.515,
        "y": 0.452,
        "len": 185,
        "spread": 0.15,
        "angle": 2.55
      }
    ],
    "beacons": [
      {
        "x": 0.708,
        "y": 0.042,
        "color": "amber",
        "phase": 0
      },
      {
        "x": 0.556,
        "y": 0.118,
        "color": "cyan",
        "phase": 0.9
      },
      {
        "x": 0.608,
        "y": 0.165,
        "color": "cyan",
        "phase": 1.8
      },
      {
        "x": 0.276,
        "y": 0.445,
        "color": "amber",
        "phase": 2.4
      },
      {
        "x": 0.798,
        "y": 0.662,
        "color": "amber",
        "phase": 3.1
      },
      {
        "x": 0.112,
        "y": 0.752,
        "color": "cyan",
        "phase": 1.3
      },
      {
        "x": 0.158,
        "y": 0.875,
        "color": "amber",
        "phase": 2.7
      }
    ],
    "engines": [
      {
        "x": 0.785,
        "y": 0.195,
        "s": 0.96
      },
      {
        "x": 0.905,
        "y": 0.305,
        "s": 1.16
      },
      {
        "x": 0.905,
        "y": 0.378,
        "s": 1.08
      }
    ],
    "base": "assets/ships/fx/yunjin/",
    "z": 0.9,
    "command": true
  },
  "orca": {
    "base": "assets/ships/fx/orca/",
    "z": 0.96,
    "command": true,
    "name": "山海级"
  }
};
function command(cfg,gl,bgCtx,fxCtx,color,maps,droneImg){
  const W=1024,H=576,currentShip=cfg,SHIPS=[{id:cfg.id,colorUri:color,mapsUri:maps}];
  let mode="cruise",aura=null;
  let bgMode = "tactical";
  let auraScale = 0.7;
  let droneScale = 1.0;
  let depthScale = 1.0;
  let thrustScale = 1.0;

  let mouseX = 0, mouseY = 0, targetMouseX = 0, targetMouseY = 0;
  let overclockPulse = 0.0;
  let overclockWaves = [];
  let radioPulses = [];
  let launchFlashes = [];
  let buffPillars = [];
  let radarBlips = [];
  let drones = [];
  let stars = [];
  let audioEnabled = false;
  let audioCtx = null;
  let humOsc = null, humGain = null;
  let lastRadarPingTime = 0;

  // Load real 3D PBR drone sprite
  const droneImgReady=true;

  for (let i = 0; i < 140; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.5 + 0.35,
      a: Math.random() * 0.65 + 0.2,
      tw: Math.random() * 6.28,
      sp: Math.random() * 1.8 + 0.6,
      depth: Math.random() * 0.7 + 0.3,
    });
  }
  for (let i = 0; i < 14; i++) {
    buffPillars.push({
      angle: (i / 14) * Math.PI * 2,
      phase: Math.random(),
      speed: 0.28 + Math.random() * 0.22,
      rMul: 0.72 + Math.random() * 0.32,
    });
  }

  // --- WebGL setup with live hull floating transform (bobX, bobY, roll) ---
  const VS = `
    attribute vec2 aPos;
    uniform vec3 uHull; // (dxClip, dyClip, rollRad)
    uniform float uAspect;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      vUv.y = 1.0 - vUv.y;
      vec2 p = aPos;
      p.x *= uAspect;
      float c = cos(uHull.z);
      float s = sin(uHull.z);
      p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
      p.x /= uAspect;
      p += uHull.xy;
      gl_Position = vec4(p, 0.0, 1.0);
    }
  `;
  const FS = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uColor;
    uniform sampler2D uMaps;
    uniform vec2 uMouse;
    uniform float uTime;
    uniform float uDepth;
    uniform float uPulse;
    uniform vec3 uAccent;

    void main() {
      // Subtle breathing parallax + mouse parallax
      vec2 autoSway = vec2(sin(uTime * 0.75) * 0.16, cos(uTime * 1.1) * 0.14);
      vec2 viewDir = (uMouse + autoSway) * 0.017 * uDepth;
      float h0 = texture2D(uMaps, vUv).r;
      vec2 uv1 = vUv - viewDir * (h0 - 0.35);
      float h1 = texture2D(uMaps, uv1).r;
      vec2 uv = vUv - viewDir * ((h0 + h1) * 0.5 - 0.35);

      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
      vec4 col = texture2D(uColor, uv);
      if (col.a < 0.02) discard;

      vec2 texel = vec2(1.0 / 1024.0, 1.0 / 576.0);
      float hL = texture2D(uMaps, uv - vec2(texel.x, 0.0)).r;
      float hR = texture2D(uMaps, uv + vec2(texel.x, 0.0)).r;
      float hU = texture2D(uMaps, uv - vec2(0.0, texel.y)).r;
      float hD = texture2D(uMaps, uv + vec2(0.0, texel.y)).r;
      vec3 normal = normalize(vec3((hL - hR) * 2.4, (hU - hD) * 2.4, 0.72));

      vec3 lightDir = normalize(vec3(-0.55 + (uMouse.x + autoSway.x) * 0.55, -0.58 + (uMouse.y + autoSway.y) * 0.45, 0.82));
      float diff = max(dot(normal, lightDir), 0.0);
      vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
      vec4 maps = texture2D(uMaps, uv);
      float spec = pow(max(dot(normal, halfVec), 0.0), 26.0) * maps.g * 0.65;

      vec3 rgb = col.rgb * (0.82 + diff * 0.32) + vec3(spec) * mix(vec3(0.85, 0.94, 1.0), uAccent, 0.25);

      // Pulsing command relay emissive tint
      float emPulse = 0.72 + 0.28 * sin(uTime * 3.4 + uv.x * 8.0 - uv.y * 4.5);
      rgb += uAccent * maps.b * 0.62 * emPulse;

      // Overclock broadcast scan wave sweeping outward across hull
      if (uPulse > 0.01) {
        float waveR = (1.0 - uPulse) * 0.88;
        float dCenter = length((uv - vec2(0.55, 0.35)) * vec2(1.0, 0.62));
        float band = exp(-pow((dCenter - waveR) * 14.0, 2.0)) * uPulse;
        rgb += mix(vec3(1.0), uAccent, 0.5) * band * 1.15;
      }

      gl_FragColor = vec4(rgb * col.a, col.a);
    }
  `;

  function compileShader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uLoc = {
    uColor: gl.getUniformLocation(prog, "uColor"),
    uMaps: gl.getUniformLocation(prog, "uMaps"),
    uHull: gl.getUniformLocation(prog, "uHull"),
    uAspect: gl.getUniformLocation(prog, "uAspect"),
    uMouse: gl.getUniformLocation(prog, "uMouse"),
    uTime: gl.getUniformLocation(prog, "uTime"),
    uDepth: gl.getUniformLocation(prog, "uDepth"),
    uPulse: gl.getUniformLocation(prog, "uPulse"),
    uAccent: gl.getUniformLocation(prog, "uAccent"),
  };
  gl.uniform1i(uLoc.uColor, 0);
  gl.uniform1i(uLoc.uMaps, 1);
  gl.uniform1f(uLoc.uAspect, W / H);

  const texCache = {};
  function loadTex(uri) {
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,uri);
    return tex;
  }

  for (const s of SHIPS) {
    texCache[s.id] = {
      color: loadTex(s.colorUri),
      maps: loadTex(s.mapsUri),
    };
  }

  function initDrones() {
    drones = [];
    const n = currentShip.droneCount;
    for (let i = 0; i < n; i++) {
      const bay = currentShip.droneBays[i % currentShip.droneBays.length];
      drones.push({
        angle: (Math.PI * 2 * i) / n + Math.random() * 0.25,
        speed: (0.46 + (i % 3) * 0.14) * (i % 2 === 0 ? 1 : -1),
        orbitRx: 210 + (i % 3) * 78 + Math.random() * 24,
        orbitRy: 102 + (i % 3) * 38 + Math.random() * 14,
        zBob: Math.random() * 6.28,
        bay,
        launchT: 1.0,
        x: bay.x * W,
        y: bay.y * H,
        vx: -1,
        vy: 0,
        trail: [],
      });
    }
  }

  function getAccentRGB() {
    if (mode === "mining_boost") return [245, 166, 35];
    if (mode === "gas_boost") return [24, 242, 178];
    return [125, 211, 252];
  }

  // Apply ship's exact zero-gravity floating bob & roll to Canvas 2D
  function applyHullTransform(ctx, bobX, bobY, roll) {
    ctx.translate(W * 0.5 + bobX, H * 0.5 + bobY);
    ctx.rotate(roll);
    ctx.translate(-W * 0.5, -H * 0.5);
  }

  function hullPointToScreen(ux, uy, bobX, bobY, roll) {
    const px = ux * W - W * 0.5;
    const py = uy * H - H * 0.5;
    const c = Math.cos(roll), s = Math.sin(roll);
    return {
      x: W * 0.5 + bobX + px * c - py * s,
      y: H * 0.5 + bobY + px * s + py * c,
    };
  }

  function drawHexRing(ctx, radius, sides) {
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // True 3D-wrapped volumetric Fleet Buff Aura (pass: "back" behind hull, "front" wrapping lower hull)
  function drawFleetBuffAura(ctx, t, bobX, bobY, pass) {
    if (!aura || auraScale <= 0.02) return;
    const [ar, ag, ab] = getAccentRGB();
    const cx = currentShip.auraCenter[0] * W + bobX * 0.45 - mouseX * 8 * depthScale;
    const cy = currentShip.auraCenter[1] * H + bobY * 0.45 - mouseY * 5 * depthScale;
    const baseR = currentShip.auraRx * W * 1.02;
    const aspect = (currentShip.auraRy / currentShip.auraRx) * 1.04;
    const tilt = -0.46;

    // Helper: clip to far half (top) or near half (bottom) in aura-plane coordinates
    const startAng = pass === "back" ? Math.PI : 0;
    const endAng = pass === "back" ? Math.PI * 2 : Math.PI;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.scale(1, aspect);
    ctx.globalCompositeOperation = "lighter";

    if (pass === "back") {
      // Soft volumetric energy field disc (ambient glow bed under the ship)
      const bed = ctx.createRadialGradient(0, 0, baseR * 0.18, 0, 0, baseR * 1.28);
      bed.addColorStop(0, `rgba(${ar},${ag},${ab},${(0.05 * auraScale).toFixed(3)})`);
      bed.addColorStop(0.58, `rgba(${ar},${ag},${ab},${(0.16 * auraScale).toFixed(3)})`);
      bed.addColorStop(0.84, `rgba(${ar},${ag},${ab},${(0.22 * auraScale).toFixed(3)})`);
      bed.addColorStop(0.96, `rgba(255,255,255,${(0.12 * auraScale).toFixed(3)})`);
      bed.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bed;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.28, 0, Math.PI * 2);
      ctx.fill();

      // Subtle sci-fi hex-cell lattice inside the field rim
      ctx.save();
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.11 * auraScale).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      for (let ring = 0.56; ring <= 0.96; ring += 0.20) {
        ctx.save();
        ctx.rotate(t * (ring > 0.7 ? 0.08 : -0.10));
        drawHexRing(ctx, baseR * ring, 12);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 1. Volumetric glowing energy rim band (split cleanly into back & front halves!)
    const rimAlpha = (pass === "front" ? 0.65 : 0.45) * auraScale;
    ctx.shadowColor = `rgba(${ar},${ag},${ab},0.9)`;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = `rgba(${ar},${ag},${ab},${rimAlpha.toFixed(3)})`;
    ctx.lineWidth = pass === "front" ? 5.5 : 4.0;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.96, startAng, endAng);
    ctx.stroke();

    // Crisp bright white-tinted energy core filament inside the rim
    ctx.shadowBlur = 6;
    ctx.strokeStyle = `rgba(255, 250, 240, ${(rimAlpha * 0.75).toFixed(3)})`;
    ctx.lineWidth = pass === "front" ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.96, startAng, endAng);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 2. Sweeping luminous plasma flux arcs orbiting around the ship (comet-tail arcs!)
    for (let k = 0; k < 3; k++) {
      const head = (t * (0.55 + k * 0.14) * (k % 2 === 0 ? 1 : -1) + k * 2.1) % (Math.PI * 2);
      const normHead = (head + Math.PI * 2) % (Math.PI * 2);
      const arcR = baseR * (0.86 + k * 0.08);
      const segs = 14;
      const arcSpan = 0.95;
      for (let j = 0; j < segs; j++) {
        const a0 = normHead - (j / segs) * arcSpan;
        const a1 = normHead - ((j + 1) / segs) * arcSpan;
        const midA = ((a0 + a1) * 0.5 + Math.PI * 4) % (Math.PI * 2);
        const inPass = pass === "front" ? (midA >= 0 && midA <= Math.PI) : (midA > Math.PI);
        if (!inPass) continue;
        const fade = Math.pow(1 - j / segs, 1.8);
        ctx.strokeStyle = j < 2
          ? `rgba(255, 252, 245, ${(fade * 0.92 * auraScale).toFixed(3)})`
          : `rgba(${ar},${ag},${ab},${(fade * 0.72 * auraScale).toFixed(3)})`;
        ctx.lineWidth = (1.5 + fade * 4.5);
        ctx.beginPath();
        ctx.arc(0, 0, arcR, a1, a0);
        ctx.stroke();
      }
    }

    // 3. Smooth expanding volumetric wave crests (soft wide glow + crisp leading edge)
    for (let w = 0; w < 2; w++) {
      const p = (t * 0.36 + w * 0.5) % 1;
      const r = baseR * (0.35 + p * 0.92);
      const waveA = Math.sin(p * Math.PI) * (pass === "front" ? 0.55 : 0.38) * auraScale;
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${waveA.toFixed(3)})`;
      ctx.lineWidth = 8.0 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, r, startAng, endAng);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(waveA * 0.65).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 2, startAng, endAng);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Soft luminous rising energy motes drifting upward off the aura ring
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const bp of buffPillars) {
      const p = (bp.phase + t * bp.speed) % 1;
      const a = (bp.angle + t * 0.16) % (Math.PI * 2);
      const inPass = pass === "front" ? (Math.sin(a) >= 0) : (Math.sin(a) < 0);
      if (!inPass) continue;

      // Transform from aura-plane local coords to screen coords
      const lx = Math.cos(a) * baseR * bp.rMul * 0.96;
      const ly = Math.sin(a) * baseR * aspect * bp.rMul * 0.96;
      const cT = Math.cos(tilt), sT = Math.sin(tilt);
      const px = cx + lx * cT - ly * sT;
      const py = cy + lx * sT + ly * cT - p * 54;
      const alpha = Math.sin(p * Math.PI) * 0.72 * auraScale;

      // Soft glowing orb + faint vertical energy wisp
      const g = ctx.createRadialGradient(px, py, 0.5, px, py, 8);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      g.addColorStop(0.45, `rgba(${ar},${ag},${ab},${(alpha * 0.75).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(alpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py + 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBg(t, bobX, bobY) {
    bgCtx.clearRect(0, 0, W, H);
    if (bgMode === "tactical") {
      const grad = bgCtx.createRadialGradient(W * 0.52, H * 0.48, 30, W * 0.5, H * 0.5, W * 0.72);
      if (mode === "mining_boost") {
        grad.addColorStop(0, "#12243b");
        grad.addColorStop(0.55, "#071322");
        grad.addColorStop(1, "#03070e");
      } else {
        grad.addColorStop(0, "#0c2540");
        grad.addColorStop(0.55, "#061222");
        grad.addColorStop(1, "#03070e");
      }
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(0, 0, W, H);

      const haze = bgCtx.createRadialGradient(
        W * 0.34 - mouseX * 18, H * 0.62 - mouseY * 12, 10,
        W * 0.34, H * 0.62, 360
      );
      haze.addColorStop(0, mode === "mining_boost" ? "rgba(245,166,35,0.11)" : "rgba(24,242,178,0.14)");
      haze.addColorStop(1, "rgba(0,0,0,0)");
      bgCtx.fillStyle = haze;
      bgCtx.fillRect(0, 0, W, H);

      // Isometric tactical orbital grid lines
      bgCtx.save();
      bgCtx.translate(W * 0.5 - mouseX * 14, H * 0.54 - mouseY * 10);
      bgCtx.rotate(-0.48);
      bgCtx.scale(1, 0.52);
      bgCtx.strokeStyle = mode === "mining_boost" ? "rgba(245,166,35,0.07)" : "rgba(24,242,178,0.085)";
      bgCtx.lineWidth = 1;
      for (let x = -760; x <= 760; x += 76) {
        bgCtx.beginPath(); bgCtx.moveTo(x, -760); bgCtx.lineTo(x, 760); bgCtx.stroke();
      }
      for (let y = -760; y <= 760; y += 76) {
        bgCtx.beginPath(); bgCtx.moveTo(-760, y); bgCtx.lineTo(760, y); bgCtx.stroke();
      }
      bgCtx.restore();

      for (const st of stars) {
        const sx = (st.x - mouseX * 18 * st.depth + W) % W;
        const sy = (st.y - mouseY * 12 * st.depth + H) % H;
        const alpha = st.a * (0.62 + 0.38 * Math.sin(t * st.sp + st.tw));
        bgCtx.fillStyle = `rgba(215, 238, 255, ${alpha.toFixed(3)})`;
        bgCtx.beginPath();
        bgCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
    }

    // Fleet Buff Aura far-half behind ship
    drawFleetBuffAura(bgCtx, t, bobX, bobY, "back");
  }

  // --- TRUE 3D-PROJECTED ROTATING METALLIC PARABOLIC RADAR DISH + VOLUMETRIC SWEEP ---
  function drawRotatingRadarDish(ctx, r, t) {
    const [ar, ag, ab] = getAccentRGB();
    const spinMult = Math.max(0.25, droneScale);
    const yaw = t * r.speed * spinMult + r.phase;
    const px = r.x * W - mouseX * 13 * depthScale;
    const py = r.y * H - mouseY * 9 * depthScale;
    const S = r.size;

    const facing = Math.cos(yaw);   // +1 facing viewer, -1 facing away
    const side = Math.sin(yaw);     // -1 pointing left, +1 pointing right
    const rx = Math.max(2.6, Math.abs(facing) * S * 0.92);
    const ry = S * 1.05;

    // 1. Volumetric sweeping radar beam + detected blips
    if (droneScale > 0.05) {
      ctx.save();
      ctx.translate(px, py);
      ctx.globalCompositeOperation = "lighter";
      const range = r.range * (0.7 + 0.3 * droneScale);
      const spread = 0.28;
      // Map yaw to isometric screen sweep angle
      const beamAng = yaw;
      const x1 = Math.cos(beamAng - spread) * range;
      const y1 = Math.sin(beamAng - spread) * range * 0.50;
      const x2 = Math.cos(beamAng + spread) * range;
      const y2 = Math.sin(beamAng + spread) * range * 0.50;
      const xm = Math.cos(beamAng) * range;
      const ym = Math.sin(beamAng) * range * 0.50;

      const grad = ctx.createLinearGradient(0, 0, xm, ym);
      grad.addColorStop(0, `rgba(${ar},${ag},${ab},0.55)`);
      grad.addColorStop(0.45, `rgba(${ar},${ag},${ab},0.18)`);
      grad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();

      // Bright leading scan laser edge
      ctx.strokeStyle = `rgba(240, 249, 255, 0.72)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Concentric pulsing arc inside sweep cone
      const arcP = (t * 1.1 + r.phase) % 1;
      const arcR = range * (0.2 + arcP * 0.75);
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${((1 - arcP) * 0.65).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, arcR, arcR * 0.50, 0, beamAng - spread, beamAng + spread);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Physical 3D-shaded rotating parabolic dish body
    ctx.save();
    ctx.translate(px, py);

    // Gimbal mount base
    ctx.fillStyle = "#2b3744";
    ctx.fillRect(-3, 2, 6, S * 0.7);

    // Back shell offset for 3D bowl depth
    const depthShift = -side * (1 - Math.abs(facing)) * S * 0.42;

    if (facing >= 0) {
      // Dish facing viewer: draw dark metallic outer bowl rim first
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.ellipse(depthShift, 0, rx + 2.2, ry + 1.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Concave silver-white metallic reflector interior
      const dishGrad = ctx.createRadialGradient(-rx * 0.25, -ry * 0.25, 1, 0, 0, ry * 1.1);
      dishGrad.addColorStop(0, "#f8fafc");
      dishGrad.addColorStop(0.55, "#cbd5e1");
      dishGrad.addColorStop(1, "#64748b");
      ctx.fillStyle = dishGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Structural panel crosshairs inside dish
      ctx.strokeStyle = "rgba(51, 65, 85, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 3D-projected feed-horn tripod pointing toward yaw direction
      const tipX = side * S * 0.72;
      const tipY = -S * 0.14;
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.3;
      for (let k = 0; k < 3; k++) {
        const ka = (k / 3) * Math.PI * 2 + 0.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ka) * rx * 0.75, Math.sin(ka) * ry * 0.75);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }
      // Glowing feed-horn emitter tip
      ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Dish turned away: draw dark-titanium ribbed back housing
      const backGrad = ctx.createLinearGradient(-rx, -ry, rx, ry);
      backGrad.addColorStop(0, "#64748b");
      backGrad.addColorStop(0.5, "#334155");
      backGrad.addColorStop(1, "#1e293b");
      ctx.fillStyle = backGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 1.5, ry + 1.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bright edge rim of dish visible on the far side
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(-depthShift * 0.6, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Central motor hub on back of dish
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(rx * 0.6, 5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Spinning horizontal marine-style phased-array radar bar on mast
  function drawSpinningBarRadar(ctx, br, t) {
    const [ar, ag, ab] = getAccentRGB();
    const spinMult = Math.max(0.25, droneScale);
    const ang = t * br.speed * spinMult;
    const px = br.x * W - mouseX * 14 * depthScale;
    const py = br.y * H - mouseY * 10 * depthScale;
    const half = br.len * 0.5;
    const dx = Math.cos(ang) * half;
    const dy = Math.sin(ang) * half * 0.36;

    ctx.save();
    ctx.translate(px, py);
    // Pedestal
    ctx.fillStyle = "#334155";
    ctx.fillRect(-2, 0, 4, 7);
    // Spinning white-grey radar bar
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    ctx.stroke();
    // Amber-cyan tip strobes
    ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
    ctx.beginPath();
    ctx.arc(dx, dy, 2.0, 0, Math.PI * 2);
    ctx.arc(-dx, -dy, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHologram(ctx, t) {
    if (!aura || auraScale <= 0.05) return;
    const [ar, ag, ab] = getAccentRGB();
    const hx = currentShip.holo.x * W - mouseX * 14 * depthScale;
    const hy = currentShip.holo.y * H - mouseY * 10 * depthScale;
    const R = currentShip.holo.r * (0.85 + 0.2 * auraScale);

    ctx.save();
    ctx.translate(hx, hy);
    ctx.globalCompositeOperation = "lighter";

    // Bright projector light cone rising from central radome
    const cone = ctx.createLinearGradient(0, 34, 0, -R * 1.1);
    cone.addColorStop(0, `rgba(${ar},${ag},${ab},0.48)`);
    cone.addColorStop(0.55, `rgba(${ar},${ag},${ab},0.16)`);
    cone.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(-9, 32);
    ctx.lineTo(9, 32);
    ctx.lineTo(R * 1.35, -R * 0.65);
    ctx.lineTo(-R * 1.35, -R * 0.65);
    ctx.closePath();
    ctx.fill();

    // Triple rotating wireframe tactical orbital rings
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(t * (i === 0 ? 1.05 : i === 1 ? -1.45 : 0.65) + i * 1.05);
      ctx.scale(1, 0.44);
      ctx.strokeStyle = i === 1 ? "rgba(224, 242, 254, 0.85)" : `rgba(${ar},${ag},${ab},0.88)`;
      ctx.lineWidth = i === 0 ? 1.8 : 1.2;
      if (i === 2) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, R * (1.05 - i * 0.24), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Orbiting miniature tactical node dots
    for (let k = 0; k < 4; k++) {
      const a = t * 1.6 + k * 1.57;
      const nx = Math.cos(a) * R * 0.85;
      const ny = Math.sin(a) * R * 0.38;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating central holographic crystal core
    const bob = Math.sin(t * 3.4) * 3.5;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -13 + bob);
    ctx.lineTo(10, bob);
    ctx.lineTo(0, 13 + bob);
    ctx.lineTo(-10, bob);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawBayRunwayLights(ctx, t) {
    const [ar, ag, ab] = getAccentRGB();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const rw of currentShip.bayRunways) {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const lx = (rw.x1 + (rw.x2 - rw.x1) * u) * W - mouseX * 12 * depthScale;
        const ly = (rw.y1 + (rw.y2 - rw.y1) * u) * H - mouseY * 8 * depthScale;
        const wave = Math.pow(Math.max(0, Math.sin(t * 5.2 - i * 0.85)), 4);
        ctx.fillStyle = `rgba(${ar},${ag},${ab},${(0.22 + 0.78 * wave).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 2.4 + wave * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawThrusterPlume(ctx, x, y, s, t) {
    if (thrustScale <= 0.01) return;
    const boost = mode === "cruise" ? 1.42 : 1.02;
    const len = (62 + Math.sin(t * 28 + x) * 10) * s * thrustScale * boost;
    const w = 13.5 * s * (0.9 + 0.12 * Math.cos(t * 22 + y));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.52);
    ctx.globalCompositeOperation = "lighter";

    const outer = ctx.createLinearGradient(0, 0, len, 0);
    outer.addColorStop(0, "rgba(186, 230, 253, 0.92)");
    outer.addColorStop(0.38, "rgba(24, 242, 178, 0.56)");
    outer.addColorStop(1, "rgba(14, 165, 233, 0)");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.72);
    ctx.quadraticCurveTo(len * 0.55, -w * 0.35, len, 0);
    ctx.quadraticCurveTo(len * 0.55, w * 0.35, 0, w * 0.72);
    ctx.closePath();
    ctx.fill();

    const core = ctx.createLinearGradient(0, 0, len * 0.58, 0);
    core.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    core.addColorStop(0.6, "rgba(125, 211, 252, 0.6)");
    core.addColorStop(1, "rgba(24, 242, 178, 0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.34);
    ctx.lineTo(len * 0.58, 0);
    ctx.lineTo(0, w * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function updateDrones(t, dt, bobX, bobY, roll) {
    const cx = currentShip.auraCenter[0] * W + bobX * 0.5 - mouseX * 8 * depthScale;
    const cy = currentShip.auraCenter[1] * H + bobY * 0.5 - mouseY * 5 * depthScale;
    const speedMult = Math.max(0.3, droneScale);
    for (const d of drones) {
      d.angle += d.speed * dt * speedMult * (mode === "cruise" ? 0.65 : 1.0);
      const targetX = cx + Math.cos(d.angle) * d.orbitRx;
      const targetY = cy + Math.sin(d.angle) * d.orbitRy + Math.sin(t * 2.8 + d.zBob) * 10;

      const prevX = d.x, prevY = d.y;
      if (d.launchT < 1.0) {
        d.launchT = Math.min(1.0, d.launchT + dt * 0.68);
        const ease = 1 - Math.pow(1 - d.launchT, 3);
        const startPt = hullPointToScreen(d.bay.x, d.bay.y, bobX, bobY, roll);
        const midX = startPt.x + d.bay.dx * 95;
        const midY = startPt.y + d.bay.dy * 72;
        const u = 1 - ease;
        d.x = u * u * startPt.x + 2 * u * ease * midX + ease * ease * targetX;
        d.y = u * u * startPt.y + 2 * u * ease * midY + ease * ease * targetY;
      } else {
        d.x += (targetX - d.x) * Math.min(1, dt * 6);
        d.y += (targetY - d.y) * Math.min(1, dt * 6);
      }
      d.vx = d.x - prevX;
      d.vy = d.y - prevY;
      d.trail.push({ x: d.x, y: d.y });
      if (d.trail.length > 16) d.trail.shift();
    }
  }

  // Draw real 3D PBR industrial utility drone sprites (layer: "back" behind ship, "front" in front of ship)
  function drawDronesLayer(ctx, t, bobX, bobY, roll, layer) {
    if (droneScale <= 0.02) return;
    const [ar, ag, ab] = getAccentRGB();
    const visibleCount = Math.max(1, Math.round(drones.length * Math.min(1, droneScale)));
    const mastPt = hullPointToScreen(currentShip.mastPeaks[0].x, currentShip.mastPeaks[0].y, bobX, bobY, roll);

    for (let i = 0; i < visibleCount; i++) {
      const d = drones[i];
      const isFront = Math.sin(d.angle) >= 0 || d.launchT < 0.85;
      if ((layer === "front") !== isFront) continue;

      // Depth-based size scaling so near drones look noticeably closer & detailed
      const depthFactor = 0.82 + (Math.sin(d.angle) * 0.5 + 0.5) * 0.36;
      const spriteSize = 44 * depthFactor;

      // Engine vapor trail
      if (d.trail.length > 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.42)`;
        ctx.lineWidth = 2.0 * depthFactor;
        ctx.beginPath();
        d.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Pulsing Data-Link Laser Beam connecting drone to command mast
      if (mode !== "cruise") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.38)`;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([7, 7]);
        ctx.lineDashOffset = -t * 58 - i * 13;
        ctx.beginPath();
        ctx.moveTo(mastPt.x, mastPt.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Glowing telemetry packet moving along data-link
        const p = (t * 1.15 + i * 0.23) % 1;
        const px = mastPt.x + (d.x - mastPt.x) * p;
        const py = mastPt.y + (d.y - mastPt.y) * p;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw actual 3D PBR drone sprite with directional flip & banking tilt
      ctx.save();
      ctx.translate(d.x, d.y);
      const flipX = d.vx > 0.15 ? -1 : 1; // Sprite faces bottom-left by default
      const bank = Math.max(-0.22, Math.min(0.22, d.vy * 0.045));
      ctx.rotate(bank);
      ctx.scale(flipX, 1);

      // Subtle glow halo behind drone
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, spriteSize * 0.55);
      glow.addColorStop(0, `rgba(${ar},${ag},${ab},0.30)`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, spriteSize * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (droneImgReady) {
        ctx.drawImage(droneImg, -spriteSize * 0.5, -spriteSize * 0.5, spriteSize, spriteSize);
      } else {
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(-10, -6, 20, 12);
      }

      // Optical sensor micro-beam ahead of drone in support/boost mode
      if (mode !== "cruise") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const sGrad = ctx.createLinearGradient(-spriteSize * 0.2, spriteSize * 0.1, -spriteSize * 0.95, spriteSize * 0.52);
        sGrad.addColorStop(0, `rgba(${ar},${ag},${ab},0.55)`);
        sGrad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.moveTo(-spriteSize * 0.18, spriteSize * 0.08);
        ctx.lineTo(-spriteSize * 0.95, spriteSize * 0.36);
        ctx.lineTo(-spriteSize * 0.78, spriteSize * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawSearchlights(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const sl of currentShip.searchlights) {
      const sx = sl.x * W - mouseX * 13 * depthScale;
      const sy = sl.y * H - mouseY * 9 * depthScale;
      const x1 = sx + Math.cos(sl.angle - sl.spread) * sl.len;
      const y1 = sy + Math.sin(sl.angle - sl.spread) * sl.len;
      const x2 = sx + Math.cos(sl.angle + sl.spread) * sl.len;
      const y2 = sy + Math.sin(sl.angle + sl.spread) * sl.len;
      const grad = ctx.createLinearGradient(sx, sy, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
      grad.addColorStop(0, "rgba(224, 242, 254, 0.28)");
      grad.addColorStop(0.55, "rgba(24, 242, 178, 0.10)");
      grad.addColorStop(1, "rgba(24, 242, 178, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBeaconsAndPulses(ctx, t, dt) {
    const [ar, ag, ab] = getAccentRGB();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Continuous mast radio broadcast rings
    if (mode !== "cruise" && auraScale > 0.05 && Math.random() < dt * 3.2) {
      const pk = currentShip.mastPeaks[Math.floor(Math.random() * currentShip.mastPeaks.length)];
      radioPulses.push({ x: pk.x * W, y: pk.y * H, r: 5, life: 1.0 });
    }
    for (let i = radioPulses.length - 1; i >= 0; i--) {
      const rp = radioPulses[i];
      rp.r += dt * 95;
      rp.life -= dt * 0.85;
      if (rp.life <= 0) { radioPulses.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(rp.life * 0.72 * auraScale).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(rp.x - mouseX * 14 * depthScale, rp.y - mouseY * 10 * depthScale, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Twin-mast relay telemetry arc on T4
    if (currentShip.mastPeaks.length >= 2 && mode !== "cruise") {
      const p1 = currentShip.mastPeaks[0];
      const p2 = currentShip.mastPeaks[1];
      const x1 = p1.x * W - mouseX * 14 * depthScale, y1 = p1.y * H - mouseY * 10 * depthScale;
      const x2 = p2.x * W - mouseX * 14 * depthScale, y2 = p2.y * H - mouseY * 10 * depthScale;
      const pulse = 0.45 + 0.55 * Math.sin(t * 7.5);
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.45 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 14 * Math.sin(t * 5), x2, y2);
      ctx.stroke();
    }

    // Overclock broadcast shockwaves
    for (let i = overclockWaves.length - 1; i >= 0; i--) {
      const ow = overclockWaves[i];
      ow.r += dt * (ow.isGround ? 460 : 400);
      ow.life -= dt * 0.92;
      if (ow.life <= 0) { overclockWaves.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(ow.x - mouseX * 12 * depthScale, ow.y - mouseY * 8 * depthScale);
      if (ow.isGround) {
        ctx.rotate(-0.46);
        ctx.scale(1, 0.52);
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(ow.life * 0.95).toFixed(3)})`;
        ctx.lineWidth = 5.0 * ow.life;
        drawHexRing(ctx, ow.r, 6);
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(224, 242, 254, ${(ow.life * 0.88).toFixed(3)})`;
        ctx.lineWidth = 3.0 * ow.life;
        ctx.beginPath();
        ctx.arc(0, 0, ow.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Catapult launch flashes
    for (let i = launchFlashes.length - 1; i >= 0; i--) {
      const lf = launchFlashes[i];
      lf.life -= dt * 2.0;
      if (lf.life <= 0) { launchFlashes.splice(i, 1); continue; }
      const g = ctx.createRadialGradient(lf.x, lf.y, 1, lf.x, lf.y, 44 * (1.2 - lf.life * 0.5));
      g.addColorStop(0, `rgba(255, 255, 255, ${(lf.life * 0.95).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${ar},${ag},${ab},${(lf.life * 0.55).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lf.x, lf.y, 46, 0, Math.PI * 2);
      ctx.fill();
    }

    // Navigation & comms beacons
    for (const b of currentShip.beacons) {
      const bx = b.x * W - mouseX * 14 * depthScale;
      const by = b.y * H - mouseY * 10 * depthScale;
      const blink = 0.38 + 0.62 * Math.pow(Math.max(0, Math.sin(t * 3.6 + b.phase)), 4);
      const col = b.color === "amber" ? "245,166,35" : "24,242,178";
      const g = ctx.createRadialGradient(bx, by, 0.5, bx, by, 16 * blink);
      g.addColorStop(0, `rgba(255,255,255,${(0.95 * blink).toFixed(3)})`);
      g.addColorStop(0.4, `rgba(${col},${(0.72 * blink).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;

    mouseX += (targetMouseX - mouseX) * Math.min(1, dt * 7);
    mouseY += (targetMouseY - mouseY) * Math.min(1, dt * 7);
    overclockPulse = Math.max(0, overclockPulse - dt * 0.85);

    // Organic zero-gravity ship floating sway & roll
    const swayAmt = 0.35 + 0.65 * depthScale;
    const jitter = overclockPulse * Math.sin(t * 55) * 2.5;
    const bobX = (Math.sin(t * 0.85) * 4.5 + Math.cos(t * 1.4) * 1.8) * swayAmt + jitter;
    const bobY = (Math.sin(t * 1.25) * 7.8 + Math.sin(t * 2.1) * 2.2) * swayAmt;
    const roll = Math.sin(t * 0.72) * 0.0125 * swayAmt;

    if (audioEnabled && mode !== "cruise" && t - lastRadarPingTime > 3.6) {
      lastRadarPingTime = t;

    }

    updateDrones(t, dt, bobX, bobY, roll);

    // 1. Background canvas (stars + tactical grid + buff aura + far-side drones)
    drawBg(t, bobX, bobY);
    drawDronesLayer(bgCtx, t, bobX, bobY, roll, "back");

    // 2. WebGL 2.5D floating ship pass
    if (gl) {
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const tc = texCache[currentShip.id];
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tc.color);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tc.maps);

      const [ar, ag, ab] = getAccentRGB();
      gl.uniform3f(uLoc.uHull, (bobX / W) * 2.0, -(bobY / H) * 2.0, -roll);
      gl.uniform2f(uLoc.uMouse, mouseX, mouseY);
      gl.uniform1f(uLoc.uTime, t);
      gl.uniform1f(uLoc.uDepth, depthScale);
      gl.uniform1f(uLoc.uPulse, overclockPulse);
      gl.uniform3f(uLoc.uAccent, ar / 255, ag / 255, ab / 255);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // 3. Foreground FX canvas (ship-locked effects inside hull transform + near-side drones)
    fxCtx.clearRect(0, 0, W, H);
    fxCtx.save();
    applyHullTransform(fxCtx, bobX, bobY, roll);

    for (const eng of currentShip.engines) {
      drawThrusterPlume(
        fxCtx,
        eng.x * W - mouseX * 11 * depthScale,
        eng.y * H - mouseY * 7 * depthScale,
        eng.s,
        t
      );
    }
    drawBayRunwayLights(fxCtx, t);
    drawSearchlights(fxCtx);
    for (const r of currentShip.radars) {
      drawRotatingRadarDish(fxCtx, r, t);
    }
    for (const br of currentShip.barRadars) {
      drawSpinningBarRadar(fxCtx, br, t);
    }
    drawHologram(fxCtx, t);
    drawBeaconsAndPulses(fxCtx, t, dt);
    fxCtx.restore();

    // Fleet Buff Aura near-half wrapping in front of lower hull
    drawFleetBuffAura(fxCtx, t, bobX, bobY, "front");

    // Near-side 3D PBR drones flying in front of ship
    drawDronesLayer(fxCtx, t, bobX, bobY, roll, "front");

  }
  initDrones();
  const render=(t,op,boost,x,y)=>{targetMouseX=x;targetMouseY=y;aura=boost;mode=boost?boost+"_boost":"cruise";frame(t)};
  function triggerDroneLaunch() {
    const bays = currentShip.droneBays;
    drones.forEach((d, idx) => {
      d.bay = bays[idx % bays.length];
      d.launchT = 0.0;
      d.trail = [];
    });
    bays.forEach(b => {
      launchFlashes.push({ x: b.x * W, y: b.y * H, life: 1.0 });
    });
  }

  function triggerOverclock() {
    overclockPulse = 1.0;
    const peak = currentShip.mastPeaks[0];
    overclockWaves.push({ x: peak.x * W, y: peak.y * H, r: 12, life: 1.0 });
    overclockWaves.push({
      x: currentShip.auraCenter[0] * W,
      y: currentShip.auraCenter[1] * H,
      r: 35,
      life: 1.0,
      isGround: true,
    });
  }
  render.pulse=()=>{triggerDroneLaunch();triggerOverclock();};
  return render;
}
function flagship(cfg,gl,bgCtx,fxCtx,color,maps,droneImg){
  const W=1024,H=576;
  let mode="cruise",aura=null;

  // Exact UV anchors from t5_uv_grid.png
  const TURBINE = { x: 0.606, y: 0.376, rx: 0.048, ry: 0.044 };
  const RING_MOD = { x: 0.470, y: 0.562, rx: 94, ry: 126, tilt: -0.44 };
  const MINING_NOZZLES = [
    { x: 0.098, y: 0.785 },
    { x: 0.198, y: 0.895 },
  ];
  const CRUSHER_BAY = { x: 0.268, y: 0.688 };
  const TARGET_PT = { x: 0.038, y: 0.918 };
  const GAS_TANKS = [
    { x: 0.583, y: 0.492 },
    { x: 0.608, y: 0.474 },
    { x: 0.634, y: 0.456 },
    { x: 0.659, y: 0.438 },
    { x: 0.683, y: 0.420 },
    { x: 0.708, y: 0.402 },
  ];
  const MAST_PEAK = { x: 0.728, y: 0.052 };
  const RADAR_DISH = { x: 0.715, y: 0.148, size: 12, range: 210, speed: 1.45 };
  const BAR_RADAR = { x: 0.728, y: 0.092, len: 24, speed: -2.5 };
  const DRONE_BAY = { x: 0.688, y: 0.575, dx: 0.72, dy: 0.68 };
  const ENGINES = [
    { x: 0.842, y: 0.168, s: 1.05 },
    { x: 0.896, y: 0.218, s: 1.15 },
    { x: 0.935, y: 0.268, s: 1.32 },
    { x: 0.935, y: 0.352, s: 1.18 },
  ];
  const BEACONS = [
    { x: 0.728, y: 0.052, color: "gold", phase: 0.0 },
    { x: 0.452, y: 0.348, color: "gold", phase: 1.2 },
    { x: 0.548, y: 0.665, color: "gold", phase: 2.4 },
    { x: 0.088, y: 0.742, color: "cyan", phase: 0.6 },
    { x: 0.192, y: 0.858, color: "cyan", phase: 1.8 },
    { x: 0.845, y: 0.472, color: "teal", phase: 2.9 },
  ];

   // all_ops | mining | gas | cruise
  let bgMode = "nebula";
  let opsScale = 1.0;
  let auraScale = 0.7;
  let depthScale = 1.0;
  let thrustScale = 1.0;

  let mouseX = 0, mouseY = 0, targetMouseX = 0, targetMouseY = 0;
  let overdrivePulse = 0.0;
  let overdriveWaves = [];
  let launchFlashes = [];
  let oreMotes = [];
  let gasSwirls = [];
  let iceCrystals = [];
  let buffMotes = [];
  let drones = [];
  let stars = [];
  let nebulaPuffs = [];
  let turbineSpin = 0.0;
  let gasFill = 0.66;

  let audioEnabled = false;
  let audioCtx = null;
  let humOsc = null, humGain = null;

  const droneImgReady=true;

  // Init background stars & parallax cosmic nebula puffs
  for (let i = 0; i < 150; i++) {
    stars.push({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 1.6 + 0.35, a: Math.random() * 0.65 + 0.2,
      tw: Math.random() * 6.28, sp: Math.random() * 1.8 + 0.5,
      depth: Math.random() * 0.7 + 0.3,
    });
  }
  for (let i = 0; i < 11; i++) {
    nebulaPuffs.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 150 + Math.random() * 190,
      vx: -6 - Math.random() * 10, vy: 3 + Math.random() * 6,
      hue: i % 3 === 0 ? "teal" : (i % 3 === 1 ? "gold" : "indigo"),
      a: 0.06 + Math.random() * 0.06,
    });
  }
  for (let i = 0; i < 28; i++) {
    oreMotes.push({ t: Math.random(), nozzle: i % 2, off: (Math.random() - 0.5) * 18, sz: 1.5 + Math.random() * 2.2 });
  }
  for (let i = 0; i < 24; i++) {
    gasSwirls.push({ a: Math.random() * 6.28, r: 0.2 + Math.random() * 0.8, sp: 1.2 + Math.random() * 1.4, sz: 2 + Math.random() * 3 });
  }
  for (let i = 0; i < 14; i++) {
    iceCrystals.push({ a: Math.random() * 6.28, r: 0.25 + Math.random() * 0.75, sp: 0.9 + Math.random() * 1.1, sz: 3 + Math.random() * 3.5 });
  }
  for (let i = 0; i < 16; i++) {
    buffMotes.push({ angle: (i / 16) * Math.PI * 2, phase: Math.random(), speed: 0.26 + Math.random() * 0.2, rMul: 0.85 + Math.random() * 0.22 });
  }
  for (let i = 0; i < 6; i++) {
    drones.push({
      angle: (i / 6) * Math.PI * 2,
      speed: (0.42 + (i % 3) * 0.12) * (i % 2 === 0 ? 1 : -1),
      orbitRx: 255 + (i % 3) * 65,
      orbitRy: 122 + (i % 3) * 32,
      zBob: Math.random() * 6.28,
      launchT: 1.0,
      x: DRONE_BAY.x * W, y: DRONE_BAY.y * H,
      vx: -1, vy: 0,
      trail: [],
    });
  }

  // --- WebGL setup: Floating Hull + 2-Step Parallax + Physical Turbine Spin + Overdrive Sweep ---
  const VS = `
    attribute vec2 aPos;
    uniform vec3 uHull;
    uniform float uAspect;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      vUv.y = 1.0 - vUv.y;
      vec2 p = aPos;
      p.x *= uAspect;
      float c = cos(uHull.z);
      float s = sin(uHull.z);
      p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
      p.x /= uAspect;
      p += uHull.xy;
      gl_Position = vec4(p, 0.0, 1.0);
    }
  `;
  const FS = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uColor;
    uniform sampler2D uMaps;
    uniform vec2 uMouse;
    uniform float uTime;
    uniform float uDepth;
    uniform float uSpin;
    uniform float uPulse;
    uniform float uOps;
    uniform vec4 uTurb;

    vec2 applyTurbineSpin(vec2 uv) {
      vec2 rel = (uv - uTurb.xy) / uTurb.zw;
      float r = length(rel);
      if (r < 0.88 && r > 0.14) {
        float mask = smoothstep(0.88, 0.74, r) * smoothstep(0.14, 0.24, r);
        float ang = uSpin * mask;
        float c = cos(ang);
        float s = sin(ang);
        vec2 rot = vec2(rel.x * c - rel.y * s, rel.x * s + rel.y * c);
        return uTurb.xy + rot * uTurb.zw;
      }
      return uv;
    }

    void main() {
      vec2 autoSway = vec2(sin(uTime * 0.65) * 0.15, cos(uTime * 0.95) * 0.12);
      vec2 viewDir = (uMouse + autoSway) * 0.017 * uDepth;
      float h0 = texture2D(uMaps, vUv).r;
      vec2 uv1 = vUv - viewDir * (h0 - 0.35);
      float h1 = texture2D(uMaps, uv1).r;
      vec2 uv = vUv - viewDir * ((h0 + h1) * 0.5 - 0.35);

      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
      vec2 spunUv = applyTurbineSpin(uv);
      vec4 col = texture2D(uColor, spunUv);
      if (col.a < 0.02) discard;

      vec2 texel = vec2(1.0 / 1024.0, 1.0 / 576.0);
      float hL = texture2D(uMaps, uv - vec2(texel.x, 0.0)).r;
      float hR = texture2D(uMaps, uv + vec2(texel.x, 0.0)).r;
      float hU = texture2D(uMaps, uv - vec2(0.0, texel.y)).r;
      float hD = texture2D(uMaps, uv + vec2(0.0, texel.y)).r;
      vec3 normal = normalize(vec3((hL - hR) * 2.4, (hU - hD) * 2.4, 0.72));

      vec3 lightDir = normalize(vec3(-0.55 + (uMouse.x + autoSway.x) * 0.55, -0.58 + (uMouse.y + autoSway.y) * 0.45, 0.82));
      float diff = max(dot(normal, lightDir), 0.0);
      vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
      vec4 maps = texture2D(uMaps, uv);
      float spec = pow(max(dot(normal, halfVec), 0.0), 26.0) * maps.g * 0.66;

      vec3 rgb = col.rgb * (0.84 + diff * 0.30) + vec3(spec) * vec3(0.96, 0.94, 0.90);

      // Tri-energy emissive pulse (cyan bow mining + emerald midship turbine)
      float emPulse = 0.75 + 0.25 * sin(uTime * 3.6 + uv.x * 7.0);
      vec3 emCol = uv.x < 0.42 ? vec3(0.22, 0.88, 1.0) : vec3(0.09, 0.95, 0.70);
      rgb += emCol * maps.b * 0.52 * emPulse * (0.4 + 0.6 * uOps);

      // Overdrive golden-cyan full-hull sweep wave
      if (uPulse > 0.01) {
        float waveR = (1.0 - uPulse) * 0.95;
        float dCenter = length((uv - vec2(0.47, 0.56)) * vec2(1.0, 0.62));
        float band = exp(-pow((dCenter - waveR) * 14.0, 2.0)) * uPulse;
        rgb += vec3(1.0, 0.82, 0.35) * band * 1.15;
      }

      gl_FragColor = vec4(rgb * col.a, col.a);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uLoc = {
    uColor: gl.getUniformLocation(prog, "uColor"),
    uMaps: gl.getUniformLocation(prog, "uMaps"),
    uHull: gl.getUniformLocation(prog, "uHull"),
    uAspect: gl.getUniformLocation(prog, "uAspect"),
    uMouse: gl.getUniformLocation(prog, "uMouse"),
    uTime: gl.getUniformLocation(prog, "uTime"),
    uDepth: gl.getUniformLocation(prog, "uDepth"),
    uSpin: gl.getUniformLocation(prog, "uSpin"),
    uPulse: gl.getUniformLocation(prog, "uPulse"),
    uOps: gl.getUniformLocation(prog, "uOps"),
    uTurb: gl.getUniformLocation(prog, "uTurb"),
  };
  gl.uniform1i(uLoc.uColor, 0);
  gl.uniform1i(uLoc.uMaps, 1);
  gl.uniform1f(uLoc.uAspect, W / H);
  gl.uniform4f(uLoc.uTurb, TURBINE.x, TURBINE.y, TURBINE.rx, TURBINE.ry);

  function loadTex(uri) {
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,uri);
    return tex;
  }
  const colorTex = loadTex(color);
  const mapsTex = loadTex(maps);

  // --- Audio synthesizer ---
  function applyHullTransform(ctx, bobX, bobY, roll) {
    ctx.translate(W * 0.5 + bobX, H * 0.5 + bobY);
    ctx.rotate(roll);
    ctx.translate(-W * 0.5, -H * 0.5);
  }
  function hullToScreen(ux, uy, bobX, bobY, roll) {
    const px = ux * W - W * 0.5, py = uy * H - H * 0.5;
    const c = Math.cos(roll), s = Math.sin(roll);
    return { x: W * 0.5 + bobX + px * c - py * s, y: H * 0.5 + bobY + px * s + py * c };
  }

  // --- 3D-Wrapped Volumetric Flagship Command Aura (Imperial Gold) ---
  function drawFlagshipAura(ctx, t, bobX, bobY, pass) {
    if (!aura || auraScale <= 0.02) return;
    const [ar,ag,ab]=aura==="gas"?[24,242,178]:[245,166,35];
    const cx = 0.50 * W + bobX * 0.45 - mouseX * 8 * depthScale;
    const cy = 0.53 * H + bobY * 0.45 - mouseY * 5 * depthScale;
    const baseR = 472;
    const aspect = 0.49;
    const tilt = -0.45;
    const startAng = pass === "back" ? Math.PI : 0;
    const endAng = pass === "back" ? Math.PI * 2 : Math.PI;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.scale(1, aspect);
    ctx.globalCompositeOperation = "lighter";

    if (pass === "back") {
      const bed = ctx.createRadialGradient(0, 0, baseR * 0.22, 0, 0, baseR * 1.24);
      bed.addColorStop(0, `rgba(${ar},${ag},${ab},${(0.04 * auraScale).toFixed(3)})`);
      bed.addColorStop(0.62, `rgba(${ar},${ag},${ab},${(0.14 * auraScale).toFixed(3)})`);
      bed.addColorStop(0.86, `rgba(${ar},${ag},${ab},${(0.20 * auraScale).toFixed(3)})`);
      bed.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bed;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.24, 0, Math.PI * 2);
      ctx.fill();
    }

    const rimA = (pass === "front" ? 0.66 : 0.44) * auraScale;
    ctx.shadowColor = `rgba(${ar},${ag},${ab},0.9)`;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = `rgba(${ar},${ag},${ab},${rimA.toFixed(3)})`;
    ctx.lineWidth = pass === "front" ? 5.5 : 4.0;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.96, startAng, endAng);
    ctx.stroke();

    ctx.shadowBlur = 6;
    ctx.strokeStyle = `rgba(255, 250, 235, ${(rimA * 0.72).toFixed(3)})`;
    ctx.lineWidth = pass === "front" ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.96, startAng, endAng);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Orbiting plasma comet-tail arcs
    for (let k = 0; k < 3; k++) {
      const head = (t * (0.48 + k * 0.13) * (k % 2 === 0 ? 1 : -1) + k * 2.1) % (Math.PI * 2);
      const normHead = (head + Math.PI * 2) % (Math.PI * 2);
      const arcR = baseR * (0.87 + k * 0.07);
      const segs = 14;
      for (let j = 0; j < segs; j++) {
        const a0 = normHead - (j / segs) * 0.92;
        const a1 = normHead - ((j + 1) / segs) * 0.92;
        const midA = ((a0 + a1) * 0.5 + Math.PI * 4) % (Math.PI * 2);
        const inPass = pass === "front" ? (midA >= 0 && midA <= Math.PI) : (midA > Math.PI);
        if (!inPass) continue;
        const fade = Math.pow(1 - j / segs, 1.8);
        ctx.strokeStyle = j < 2
          ? `rgba(255, 252, 240, ${(fade * 0.92 * auraScale).toFixed(3)})`
          : `rgba(${ar},${ag},${ab},${(fade * 0.72 * auraScale).toFixed(3)})`;
        ctx.lineWidth = 1.5 + fade * 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, a1, a0);
        ctx.stroke();
      }
    }

    // Expanding volumetric wave crests
    for (let w = 0; w < 2; w++) {
      const p = (t * 0.34 + w * 0.5) % 1;
      const r = baseR * (0.38 + p * 0.88);
      const waveA = Math.sin(p * Math.PI) * (pass === "front" ? 0.52 : 0.35) * auraScale;
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${waveA.toFixed(3)})`;
      ctx.lineWidth = 7.5 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, r, startAng, endAng);
      ctx.stroke();
    }
    ctx.restore();

    // Soft rising golden energy motes
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const bm of buffMotes) {
      const p = (bm.phase + t * bm.speed) % 1;
      const a = (bm.angle + t * 0.14) % (Math.PI * 2);
      const inPass = pass === "front" ? (Math.sin(a) >= 0) : (Math.sin(a) < 0);
      if (!inPass) continue;
      const lx = Math.cos(a) * baseR * bm.rMul * 0.96;
      const ly = Math.sin(a) * baseR * aspect * bm.rMul * 0.96;
      const cT = Math.cos(tilt), sT = Math.sin(tilt);
      const px = cx + lx * cT - ly * sT;
      const py = cy + lx * sT + ly * cT - p * 56;
      const alpha = Math.sin(p * Math.PI) * 0.72 * auraScale;
      const g = ctx.createRadialGradient(px, py, 0.5, px, py, 8);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      g.addColorStop(0.45, `rgba(${ar},${ag},${ab},${(alpha * 0.75).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBg(t, dt, bobX, bobY) {
    bgCtx.clearRect(0, 0, W, H);
    if (bgMode === "nebula") {
      const grad = bgCtx.createRadialGradient(W * 0.52, H * 0.48, 30, W * 0.5, H * 0.5, W * 0.75);
      grad.addColorStop(0, "#10202e");
      grad.addColorStop(0.55, "#07101c");
      grad.addColorStop(1, "#02050a");
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(0, 0, W, H);

      // Drifting volumetric space nebula puffs (emerald-teal + warm gold + indigo)
      bgCtx.save();
      bgCtx.globalCompositeOperation = "lighter";
      for (const np of nebulaPuffs) {
        np.x = (np.x + np.vx * dt + W + 240) % (W + 480) - 240;
        np.y = (np.y + np.vy * dt + H + 240) % (H + 480) - 240;
        const g = bgCtx.createRadialGradient(np.x - mouseX * 14, np.y - mouseY * 10, 10, np.x - mouseX * 14, np.y - mouseY * 10, np.r);
        const col = np.hue === "teal" ? "24,242,178" : (np.hue === "gold" ? "245,166,35" : "24,242,178");
        g.addColorStop(0, `rgba(${col},${(np.a * (mode === "gas" ? 1.5 : 1.0)).toFixed(3)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        bgCtx.fillStyle = g;
        bgCtx.beginPath();
        bgCtx.arc(np.x - mouseX * 14, np.y - mouseY * 10, np.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
      bgCtx.restore();

      for (const st of stars) {
        const sx = (st.x - mouseX * 18 * st.depth + W) % W;
        const sy = (st.y - mouseY * 12 * st.depth + H) % H;
        const a = st.a * (0.6 + 0.4 * Math.sin(t * st.sp + st.tw));
        bgCtx.fillStyle = `rgba(224, 240, 255, ${a.toFixed(3)})`;
        bgCtx.beginPath();
        bgCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
    }

    // Far-half of Flagship Command Aura
    drawFlagshipAura(bgCtx, t, bobX, bobY, "back");
  }

  // --- Dual-Prong Double-Helix Cyan Mining Lasers + Reverse Ore Stream ---
  function drawMiningSystem(ctx, t, dt) {
    const active = (mode === "all_ops" || mode === "mining") && opsScale > 0.04;
    if (!active) return;
    const mult = (mode === "mining" ? 1.25 : 1.0) * opsScale * (1.0 + overdrivePulse * 0.55);
    const tx = TARGET_PT.x * W, ty = TARGET_PT.y * H;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (let idx = 0; idx < MINING_NOZZLES.length; idx++) {
      const nz = MINING_NOZZLES[idx];
      const sx = nz.x * W - mouseX * 12 * depthScale;
      const sy = nz.y * H - mouseY * 8 * depthScale;
      const dx = tx - sx, dy = ty - sy;
      const dist = Math.hypot(dx, dy);
      const nx = -dy / dist, ny = dx / dist;

      // Outer cyan plasma beam
      ctx.strokeStyle = `rgba(56, 224, 255, ${(0.42 * mult).toFixed(3)})`;
      ctx.lineWidth = 10 * mult;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();

      // White-hot inner core
      ctx.strokeStyle = `rgba(235, 252, 255, ${(0.92 * mult).toFixed(3)})`;
      ctx.lineWidth = 3.2 * mult;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();

      // Double-helix energy filaments wrapping the beam
      for (let h = 0; h < 2; h++) {
        ctx.strokeStyle = h === 0 ? "rgba(56, 224, 255, 0.85)" : "rgba(245, 166, 35, 0.78)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const u = s / 18;
          const amp = Math.sin(u * Math.PI) * 9 * mult;
          const wave = Math.sin(u * 14 - t * 12 + h * Math.PI + idx) * amp;
          const px = sx + dx * u + nx * wave;
          const py = sy + dy * u + ny * wave;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Nozzle emitter flare
      const fl = ctx.createRadialGradient(sx, sy, 1, sx, sy, 22 * mult);
      fl.addColorStop(0, "rgba(255,255,255,0.95)");
      fl.addColorStop(0.45, "rgba(56,224,255,0.65)");
      fl.addColorStop(1, "rgba(56,224,255,0)");
      ctx.fillStyle = fl;
      ctx.beginPath(); ctx.arc(sx, sy, 22 * mult, 0, Math.PI * 2); ctx.fill();
    }

    // Glowing impact hotspot at bottom-left target
    const imp = ctx.createRadialGradient(tx, ty, 2, tx, ty, 44 * mult);
    imp.addColorStop(0, "rgba(255,255,255,0.95)");
    imp.addColorStop(0.35, "rgba(56,224,255,0.68)");
    imp.addColorStop(0.7, "rgba(245,166,35,0.35)");
    imp.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = imp;
    ctx.beginPath(); ctx.arc(tx, ty, 46 * mult, 0, Math.PI * 2); ctx.fill();

    // Reverse tractor ore motes flowing from target back into the central crusher bay
    const bx = CRUSHER_BAY.x * W - mouseX * 12 * depthScale;
    const by = CRUSHER_BAY.y * H - mouseY * 8 * depthScale;
    for (const m of oreMotes) {
      m.t = (m.t + dt * 0.55 * mult) % 1;
      const px = tx + (bx - tx) * m.t + Math.sin(m.t * 9 + m.off) * 7;
      const py = ty + (by - ty) * m.t + Math.cos(m.t * 8 + m.off) * 5;
      ctx.fillStyle = m.nozzle === 0 ? "rgba(253, 224, 71, 0.9)" : "rgba(125, 249, 255, 0.9)";
      ctx.beginPath();
      ctx.arc(px, py, m.sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- Colossal Industrial Centrifuge Ring-Module Luminous Flow ---
  function drawIndustrialRingFX(ctx, t) {
    const active = mode !== "cruise" && opsScale > 0.04;
    const rx = RING_MOD.x * W - mouseX * 13 * depthScale;
    const ry = RING_MOD.y * H - mouseY * 9 * depthScale;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(RING_MOD.tilt);
    ctx.globalCompositeOperation = "lighter";

    const speed = active ? (1.8 + overdrivePulse * 2.5) * opsScale : 0.45;
    for (let i = 0; i < 6; i++) {
      const a = t * speed + (i / 6) * Math.PI * 2;
      // Only illuminate the visible front-top arc of the massive ring
      const px = Math.cos(a) * RING_MOD.rx;
      const py = Math.sin(a) * RING_MOD.ry;
      const isGold = i % 2 === 0;
      const g = ctx.createRadialGradient(px, py, 1, px, py, 16);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(0.45, isGold ? "rgba(245,166,35,0.7)" : "rgba(56,224,255,0.65)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- Midship Emerald-Teal Gas Vortex + Cryo Ice Crystals + Tank Fill Lights ---
  function drawGasSystem(ctx, t, dt) {
    const active = (mode === "all_ops" || mode === "gas") && opsScale > 0.04;
    const cx = TURBINE.x * W - mouseX * 13 * depthScale;
    const cy = TURBINE.y * H - mouseY * 9 * depthScale;
    const mult = (mode === "gas" ? 1.3 : 1.0) * opsScale * (1.0 + overdrivePulse * 0.5);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    if (active) {
      // Swirling emerald-teal gas funnel filaments being pulled into the spinning turbine
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = `rgba(24, 242, 178, ${(0.42 * mult).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const u = s / 18;
          const r = 16 + u * 95 * mult;
          const a = t * 2.8 + i * 1.57 + u * 3.4;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r * 0.52 - u * 44;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Inward-spiraling gas motes
      for (const gs of gasSwirls) {
        gs.r -= dt * 0.42 * mult;
        gs.a += dt * gs.sp * mult;
        if (gs.r < 0.08) gs.r = 1.0;
        const rad = gs.r * 98 * mult;
        const px = cx + Math.cos(gs.a) * rad;
        const py = cy + Math.sin(gs.a) * rad * 0.52 - gs.r * 38;
        ctx.fillStyle = `rgba(153, 246, 228, ${(Math.sin(gs.r * Math.PI) * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, gs.sz * gs.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Diamond cryogenic ice crystals glinting around intake ring
      for (const ic of iceCrystals) {
        ic.a -= dt * ic.sp;
        ic.r -= dt * 0.3;
        if (ic.r < 0.12) ic.r = 1.0;
        const rad = ic.r * 86;
        const px = cx + Math.cos(ic.a) * rad;
        const py = cy + Math.sin(ic.a) * rad * 0.54 - ic.r * 22;
        const sz = ic.sz;
        ctx.fillStyle = `rgba(224, 255, 250, ${(Math.sin(ic.r * Math.PI) * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(px, py - sz);
        ctx.lineTo(px + sz * 0.65, py);
        ctx.lineTo(px, py + sz);
        ctx.lineTo(px - sz * 0.65, py);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Cryogenic gas tank emerald fill level glow
    const filledCount = Math.round(gasFill * GAS_TANKS.length);
    GAS_TANKS.forEach((tk, idx) => {
      const tx = tk.x * W - mouseX * 13 * depthScale;
      const ty = tk.y * H - mouseY * 9 * depthScale;
      const lit = idx < filledCount;
      const pulse = lit ? (0.65 + 0.35 * Math.sin(t * 3.0 + idx)) : 0.12;
      const g = ctx.createRadialGradient(tx, ty, 1, tx, ty, lit ? 16 : 8);
      g.addColorStop(0, lit ? `rgba(167, 243, 208, ${pulse.toFixed(3)})` : "rgba(100,116,139,0.2)");
      g.addColorStop(0.5, lit ? `rgba(24, 242, 178, ${(pulse * 0.55).toFixed(3)})` : "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(tx, ty, 16, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  // --- Mast Rotating 3D Radar Dish + Spinning Bar ---
  function drawMastRadar(ctx, t) {
    const px = RADAR_DISH.x * W - mouseX * 14 * depthScale;
    const py = RADAR_DISH.y * H - mouseY * 10 * depthScale;
    const yaw = t * RADAR_DISH.speed;
    const facing = Math.cos(yaw);
    const rx = Math.max(2.2, Math.abs(facing) * RADAR_DISH.size);
    const ry = RADAR_DISH.size * 1.05;

    // Volumetric gold radar sweep cone
    ctx.save();
    ctx.translate(px, py);
    ctx.globalCompositeOperation = "lighter";
    const x1 = Math.cos(yaw - 0.22) * RADAR_DISH.range;
    const y1 = Math.sin(yaw - 0.22) * RADAR_DISH.range * 0.48;
    const x2 = Math.cos(yaw + 0.22) * RADAR_DISH.range;
    const y2 = Math.sin(yaw + 0.22) * RADAR_DISH.range * 0.48;
    const g = ctx.createLinearGradient(0, 0, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
    g.addColorStop(0, "rgba(245, 166, 35, 0.48)");
    g.addColorStop(0.55, "rgba(245, 166, 35, 0.14)");
    g.addColorStop(1, "rgba(245, 166, 35, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Physical 3D dish
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = facing >= 0 ? "#e2e8f0" : "#334155";
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Spinning top bar radar
    const bx = BAR_RADAR.x * W - mouseX * 14 * depthScale;
    const by = BAR_RADAR.y * H - mouseY * 10 * depthScale;
    const ang = t * BAR_RADAR.speed;
    const dx = Math.cos(ang) * BAR_RADAR.len * 0.5;
    const dy = Math.sin(ang) * BAR_RADAR.len * 0.18;
    ctx.save();
    ctx.translate(bx, by);
    ctx.strokeStyle = "#f1f5f9";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-dx, -dy); ctx.lineTo(dx, dy); ctx.stroke();
    ctx.fillStyle = "#f5a623";
    ctx.beginPath(); ctx.arc(dx, dy, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawThrusterPlume(ctx, x, y, s, t) {
    if (thrustScale <= 0.01) return;
    const boost = (mode === "cruise" ? 1.45 : 1.0) * (1.0 + overdrivePulse * 0.4);
    const len = (68 + Math.sin(t * 26 + x) * 11) * s * thrustScale * boost;
    const w = 15 * s * (0.9 + 0.12 * Math.cos(t * 22 + y));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.50);
    ctx.globalCompositeOperation = "lighter";
    const outer = ctx.createLinearGradient(0, 0, len, 0);
    outer.addColorStop(0, "rgba(215, 240, 255, 0.92)");
    outer.addColorStop(0.38, "rgba(24, 242, 178, 0.58)");
    outer.addColorStop(1, "rgba(14, 165, 233, 0)");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.72);
    ctx.quadraticCurveTo(len * 0.55, -w * 0.35, len, 0);
    ctx.quadraticCurveTo(len * 0.55, w * 0.35, 0, w * 0.72);
    ctx.closePath();
    ctx.fill();

    const core = ctx.createLinearGradient(0, 0, len * 0.58, 0);
    core.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    core.addColorStop(0.6, "rgba(125, 211, 252, 0.6)");
    core.addColorStop(1, "rgba(24, 242, 178, 0)");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.34); ctx.lineTo(len * 0.58, 0); ctx.lineTo(0, w * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function updateDrones(t, dt, bobX, bobY, roll) {
    const cx = 0.50 * W + bobX * 0.5 - mouseX * 8 * depthScale;
    const cy = 0.53 * H + bobY * 0.5 - mouseY * 5 * depthScale;
    for (const d of drones) {
      d.angle += d.speed * dt * (mode === "cruise" ? 0.65 : 1.0);
      const tx = cx + Math.cos(d.angle) * d.orbitRx;
      const ty = cy + Math.sin(d.angle) * d.orbitRy + Math.sin(t * 2.6 + d.zBob) * 10;
      const prevX = d.x, prevY = d.y;
      if (d.launchT < 1.0) {
        d.launchT = Math.min(1.0, d.launchT + dt * 0.68);
        const ease = 1 - Math.pow(1 - d.launchT, 3);
        const sp = hullToScreen(DRONE_BAY.x, DRONE_BAY.y, bobX, bobY, roll);
        const mx = sp.x + DRONE_BAY.dx * 95, my = sp.y + DRONE_BAY.dy * 70;
        const u = 1 - ease;
        d.x = u * u * sp.x + 2 * u * ease * mx + ease * ease * tx;
        d.y = u * u * sp.y + 2 * u * ease * my + ease * ease * ty;
      } else {
        d.x += (tx - d.x) * Math.min(1, dt * 6);
        d.y += (ty - d.y) * Math.min(1, dt * 6);
      }
      d.vx = d.x - prevX; d.vy = d.y - prevY;
      d.trail.push({ x: d.x, y: d.y });
      if (d.trail.length > 14) d.trail.shift();
    }
  }

  function drawDronesLayer(ctx, t, bobX, bobY, roll, layer) {
    const mastPt = hullToScreen(MAST_PEAK.x, MAST_PEAK.y, bobX, bobY, roll);
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      const isFront = Math.sin(d.angle) >= 0 || d.launchT < 0.85;
      if ((layer === "front") !== isFront) continue;
      const depthF = 0.80 + (Math.sin(d.angle) * 0.5 + 0.5) * 0.34;
      const sz = 40 * depthF;

      if (d.trail.length > 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(245, 166, 35, 0.38)";
        ctx.lineWidth = 1.8 * depthF;
        ctx.beginPath();
        d.trail.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
        ctx.restore();
      }

      if (mode !== "cruise") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(245, 166, 35, 0.32)";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -t * 54 - i * 11;
        ctx.beginPath(); ctx.moveTo(mastPt.x, mastPt.y); ctx.lineTo(d.x, d.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(Math.max(-0.22, Math.min(0.22, d.vy * 0.045)));
      ctx.scale(d.vx > 0.15 ? -1 : 1, 1);
      if (droneImgReady) ctx.drawImage(droneImg, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }

  function drawBeaconsAndWaves(ctx, t, dt) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = overdriveWaves.length - 1; i >= 0; i--) {
      const ow = overdriveWaves[i];
      ow.r += dt * (ow.isGround ? 490 : 380);
      ow.life -= dt * 0.9;
      if (ow.life <= 0) { overdriveWaves.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(ow.x, ow.y);
      if (ow.isGround) {
        ctx.rotate(-0.45); ctx.scale(1, 0.49);
        ctx.strokeStyle = `rgba(245, 166, 35, ${(ow.life * 0.95).toFixed(3)})`;
        ctx.lineWidth = 6 * ow.life;
        ctx.beginPath(); ctx.arc(0, 0, ow.r, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(56, 224, 255, ${(ow.life * 0.85).toFixed(3)})`;
        ctx.lineWidth = 3 * ow.life;
        ctx.beginPath(); ctx.arc(0, 0, ow.r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = launchFlashes.length - 1; i >= 0; i--) {
      const lf = launchFlashes[i];
      lf.life -= dt * 2.1;
      if (lf.life <= 0) { launchFlashes.splice(i, 1); continue; }
      const g = ctx.createRadialGradient(lf.x, lf.y, 1, lf.x, lf.y, 44);
      g.addColorStop(0, `rgba(255,255,255,${(lf.life * 0.95).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(245,166,35,${(lf.life * 0.55).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lf.x, lf.y, 44, 0, Math.PI * 2); ctx.fill();
    }

    for (const b of BEACONS) {
      const bx = b.x * W - mouseX * 14 * depthScale;
      const by = b.y * H - mouseY * 10 * depthScale;
      const blink = 0.38 + 0.62 * Math.pow(Math.max(0, Math.sin(t * 3.4 + b.phase)), 4);
      const col = b.color === "gold" ? "245,166,35" : (b.color === "cyan" ? "56,224,255" : "24,242,178");
      const g = ctx.createRadialGradient(bx, by, 0.5, bx, by, 15 * blink);
      g.addColorStop(0, `rgba(255,255,255,${(0.95 * blink).toFixed(3)})`);
      g.addColorStop(0.42, `rgba(${col},${(0.72 * blink).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, 16, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const t = now / 1000;

    mouseX += (targetMouseX - mouseX) * Math.min(1, dt * 7);
    mouseY += (targetMouseY - mouseY) * Math.min(1, dt * 7);
    overdrivePulse = Math.max(0, overdrivePulse - dt * 0.8);

    const gasActive = (mode === "all_ops" || mode === "gas") && opsScale > 0.04;
    turbineSpin += dt * (gasActive ? (3.8 * opsScale + overdrivePulse * 5.0) : 0.6);
    if (gasActive) {
      gasFill = (gasFill + dt * 0.045 * opsScale) % 1.0;
    }

    // Heavy majestic zero-gravity flagship floating sway
    const sway = 0.35 + 0.65 * depthScale;
    const jitter = overdrivePulse * Math.sin(t * 52) * 2.4;
    const bobX = (Math.sin(t * 0.70) * 4.2 + Math.cos(t * 1.15) * 1.6) * sway + jitter;
    const bobY = (Math.sin(t * 1.05) * 7.2 + Math.sin(t * 1.80) * 2.0) * sway;
    const roll = Math.sin(t * 0.62) * 0.011 * sway;

    updateDrones(t, dt, bobX, bobY, roll);

    // 1. Background canvas (nebula + stars + far-half golden aura + far-side drones)
    drawBg(t, dt, bobX, bobY);
    drawDronesLayer(bgCtx, t, bobX, bobY, roll, "back");

    // 2. WebGL 2.5D Titan hull pass with physical spinning midship gas turbine
    if (gl) {
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, colorTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mapsTex);
      gl.uniform3f(uLoc.uHull, (bobX / W) * 2.0, -(bobY / H) * 2.0, -roll);
      gl.uniform2f(uLoc.uMouse, mouseX, mouseY);
      gl.uniform1f(uLoc.uTime, t);
      gl.uniform1f(uLoc.uDepth, depthScale);
      gl.uniform1f(uLoc.uSpin, turbineSpin);
      gl.uniform1f(uLoc.uPulse, overdrivePulse);
      gl.uniform1f(uLoc.uOps, mode === "cruise" ? 0.25 : opsScale);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // 3. Foreground FX canvas (ship-locked systems + near-half golden aura + near-side drones)
    fxCtx.clearRect(0, 0, W, H);
    fxCtx.save();
    applyHullTransform(fxCtx, bobX, bobY, roll);

    for (const eng of ENGINES) {
      drawThrusterPlume(fxCtx, eng.x * W - mouseX * 11 * depthScale, eng.y * H - mouseY * 7 * depthScale, eng.s, t);
    }
    drawMiningSystem(fxCtx, t, dt);
    drawIndustrialRingFX(fxCtx, t);
    drawGasSystem(fxCtx, t, dt);
    drawMastRadar(fxCtx, t);
    drawBeaconsAndWaves(fxCtx, t, dt);
    fxCtx.restore();

    drawFlagshipAura(fxCtx, t, bobX, bobY, "front");
    drawDronesLayer(fxCtx, t, bobX, bobY, roll, "front");

  }
  const render=(t,op,boost,x,y)=>{targetMouseX=x;targetMouseY=y;aura=boost;mode=op;frame(t)};
  function triggerLaunch() {
    drones.forEach(d => { d.launchT = 0.0; d.trail = []; });
    launchFlashes.push({ x: DRONE_BAY.x * W, y: DRONE_BAY.y * H, life: 1.0 });
  }

  function triggerOverdrive() {
    overdrivePulse = 1.0;
    overdriveWaves.push({ x: 0.50 * W, y: 0.53 * H, r: 45, life: 1.0, isGround: true });
    overdriveWaves.push({ x: RING_MOD.x * W, y: RING_MOD.y * H, r: 28, life: 1.0, isGround: false });
  }

  render.pulse=()=>{triggerLaunch();triggerOverdrive();};
  return render;
}
function mount(container,opt){
  const id=opt.industrialId,cfg=UI.IndustrialFx.fleet[id],arch=cfg.archaeology,flag=id==="orca";
  const stage=document.createElement("div");
  stage.className="shipfx-root";
  stage.style.cssText="position:absolute;inset:0;overflow:hidden;cursor:pointer";
  container.append(stage);
  function layer(tag){
    const el=document.createElement(tag);
    el.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none";
    el.style.transform="scale("+cfg.z+")";
    if(tag==="canvas"){el.width=1024;el.height=576}
    stage.append(el);return el;
  }
  const bg=layer("canvas"), hull=layer("canvas"),fx=layer("canvas"),poster=layer("img");
  poster.src=cfg.base+"poster.webp";poster.alt=cfg.name;
  const gl=hull.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:true});
  let draw,dead=false,active=true,raf=0,next=0,preview=0,live=false,last="",op="cruise",boost=null,x=0,y=0;
  function fallback(){
    if(dead)return;
    cancelAnimationFrame(raf);draw=null;poster.hidden=false;
    for(const c of [bg,hull,fx])c.hidden=true;
    opt.onFallback?.("静态舰体");
  }
  function sync(){
    if(arch){
      const progress=opt.exploreProgress?.()??null;
      if(live!==(progress!=null))preview=0;
      live=progress!=null;
      boost=progress;
      op=live?(progress>=.8?"stasis":"scan"):["cruise","scan","stasis"][preview];
      const label={cruise:"巡航",scan:"遗迹扫描",stasis:"静滞收容"}[op];
      const title=live?label+" · "+Math.floor(progress*100)+"%":(preview?"预览 · ":"")+label;
      if(last!==title){
        last=title;
        opt.onCommandMode?.(title,live?"点击舰体播放破译脉冲":"点击切换扫描、收容和巡航");
      }
      return;
    }
    const a=opt.commandState?.();
    if(live!==!!a)preview=0;
    live=!!a;
    boost=a?a.boost:[null,"mining","gas"][preview];
    op=flag?(a?a.op:boost||"cruise"):"cruise";
    const label=k=>k==="gas"?"采气":"采矿";
    const bonus=a?a.bonus:window.NSK.Data.Ships.shipById(id).bonuses.fleetMiningSpeed;
    const tag=[flag&&op!=="cruise"?label(op)+"作业":"",boost?label(boost)+"指挥 +"+Number((bonus*100).toFixed(2))+"%":""].filter(Boolean).join(" · ")||"巡航";
    const hint=live?(a.suppressed?"同星系已有更强光环":"点击发送指挥脉冲"):"点击切换采矿、采气和巡航";
    const title=preview?"预览 · 基础 "+tag:tag;
    if(last!==title+hint){last=title+hint;opt.onCommandMode?.(title,hint)}
  }
  function frame(t){
    if(dead||!active||!draw)return;
    try{
      if(t>=next){sync();next=t+500}
      draw(t,op,boost,x,y);
      raf=requestAnimationFrame(frame);
    }catch(err){console.warn(err);fallback()}
  }
  stage.onclick=()=>{
    if(!draw||opt.mode==="attack")return;
    if(live)draw.pulse();else{preview=(preview+1)%3;sync();if(preview)draw.pulse()}
  };
  stage.onpointermove=e=>{
    if(!opt.pointerTilt)return;
    const r=stage.getBoundingClientRect();x=2*(e.clientX-r.left)/r.width-1;y=2*(e.clientY-r.top)/r.height-1;
  };
  stage.onpointerleave=()=>{x=y=0};
  hull.addEventListener("webglcontextlost",fallback);
  if(!gl)queueMicrotask(fallback);
  else Promise.all(["color","maps","drone"].map(k=>new Promise((resolve,reject)=>{
    const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=arch&&k==="drone"?"assets/ships/fx/arch-probe.webp":cfg.base+k+".webp";
  }))).then(images=>{
    if(dead)return;
    draw=(arch?UI.ArchaeologyFx.create:flag?flagship:command)(cfg,gl,bg.getContext("2d"),fx.getContext("2d"),...images);
    if(gl.getError()!==gl.NO_ERROR)return fallback();
    poster.hidden=true;opt.onReady?.();sync();
    if(active)raf=requestAnimationFrame(frame);
  }).catch(fallback);
  return {resize(){},fire(){},hit(){},getState(){return {mode:op,boost,ready:!!draw}},
    setActive(on){active=on;cancelAnimationFrame(raf);if(active&&draw)raf=requestAnimationFrame(frame)},
    destroy(){dead=true;cancelAnimationFrame(raf);stage.remove();gl?.getExtension("WEBGL_lose_context")?.loseContext()}
  };
}
Object.assign(UI.IndustrialFx.fleet,ships);UI.CommandFx={mount};
})(window.NSK.UI);
