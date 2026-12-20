(function(UI){
"use strict";
const ships={
  "heron": {
    "id": "a1",
    "tier": "T1",
    "name": "觅迹级",
    "lidarRing": {
      "x": 0.276,
      "y": 0.765
    },
    "claws": [
      {
        "x": 0.195,
        "y": 0.802
      },
      {
        "x": 0.272,
        "y": 0.882
      }
    ],
    "relicTarget": {
      "x": 0.098,
      "y": 0.855
    },
    "vaults": [
      {
        "x": 0.478,
        "y": 0.455,
        "cf": [
          0.432,
          0.425
        ],
        "cr": [
          0.525,
          0.485
        ],
        "r": 16
      }
    ],
    "hexMirror": {
      "x": 0.568,
      "y": 0.205
    },
    "smallDishes": [],
    "bridgeHolo": {
      "x": 0.365,
      "y": 0.49
    },
    "mastTip": {
      "x": 0.365,
      "y": 0.545
    },
    "probeCount": 3,
    "engines": [
      {
        "x": 0.692,
        "y": 0.212,
        "s": 0.84
      },
      {
        "x": 0.79,
        "y": 0.298,
        "s": 0.9
      }
    ],
    "beacons": [
      {
        "x": 0.568,
        "y": 0.112,
        "color": "gold",
        "phase": 0
      },
      {
        "x": 0.276,
        "y": 0.765,
        "color": "violet",
        "phase": 1.2
      },
      {
        "x": 0.785,
        "y": 0.378,
        "color": "red",
        "phase": 2.4
      }
    ],
    "base": "assets/ships/fx/heron/",
    "z": 0.81,
    "archaeology": true
  },
  "tracer": {
    "id": "a2",
    "tier": "T2",
    "name": "追迹级",
    "lidarRing": {
      "x": 0.24,
      "y": 0.762
    },
    "claws": [
      {
        "x": 0.165,
        "y": 0.692
      },
      {
        "x": 0.285,
        "y": 0.855
      }
    ],
    "relicTarget": {
      "x": 0.078,
      "y": 0.845
    },
    "vaults": [
      {
        "x": 0.602,
        "y": 0.368,
        "cf": [
          0.602,
          0.282
        ],
        "cr": [
          0.602,
          0.432
        ],
        "r": 17
      }
    ],
    "hexMirror": {
      "x": 0.7,
      "y": 0.178
    },
    "smallDishes": [],
    "bridgeHolo": {
      "x": 0.512,
      "y": 0.275
    },
    "mastTip": {
      "x": 0.512,
      "y": 0.315
    },
    "probeCount": 4,
    "engines": [
      {
        "x": 0.818,
        "y": 0.205,
        "s": 0.88
      },
      {
        "x": 0.852,
        "y": 0.268,
        "s": 0.94
      },
      {
        "x": 0.852,
        "y": 0.342,
        "s": 0.88
      }
    ],
    "beacons": [
      {
        "x": 0.512,
        "y": 0.305,
        "color": "red",
        "phase": 0
      },
      {
        "x": 0.7,
        "y": 0.105,
        "color": "gold",
        "phase": 1.1
      },
      {
        "x": 0.12,
        "y": 0.81,
        "color": "violet",
        "phase": 2
      },
      {
        "x": 0.168,
        "y": 0.878,
        "color": "violet",
        "phase": 3.1
      }
    ],
    "base": "assets/ships/fx/tracer/",
    "z": 0.87,
    "archaeology": true
  },
  "starmap": {
    "id": "a3",
    "tier": "T3",
    "name": "星图级",
    "lidarRing": {
      "x": 0.256,
      "y": 0.742
    },
    "claws": [
      {
        "x": 0.165,
        "y": 0.818
      },
      {
        "x": 0.192,
        "y": 0.862
      }
    ],
    "relicTarget": {
      "x": 0.068,
      "y": 0.858
    },
    "vaults": [
      {
        "x": 0.514,
        "y": 0.468,
        "cf": [
          0.448,
          0.512
        ],
        "cr": [
          0.578,
          0.422
        ],
        "r": 21
      }
    ],
    "hexMirror": {
      "x": 0.652,
      "y": 0.178
    },
    "smallDishes": [
      {
        "x": 0.572,
        "y": 0.222
      },
      {
        "x": 0.712,
        "y": 0.362
      }
    ],
    "bridgeHolo": {
      "x": 0.352,
      "y": 0.312
    },
    "mastTip": {
      "x": 0.352,
      "y": 0.342
    },
    "probeCount": 5,
    "engines": [
      {
        "x": 0.812,
        "y": 0.125,
        "s": 0.9
      },
      {
        "x": 0.858,
        "y": 0.175,
        "s": 0.96
      },
      {
        "x": 0.892,
        "y": 0.218,
        "s": 1.06
      },
      {
        "x": 0.892,
        "y": 0.312,
        "s": 0.96
      }
    ],
    "beacons": [
      {
        "x": 0.352,
        "y": 0.342,
        "color": "red",
        "phase": 0
      },
      {
        "x": 0.702,
        "y": 0.075,
        "color": "gold",
        "phase": 1.3
      },
      {
        "x": 0.105,
        "y": 0.752,
        "color": "violet",
        "phase": 0.6
      },
      {
        "x": 0.212,
        "y": 0.912,
        "color": "violet",
        "phase": 2
      }
    ],
    "base": "assets/ships/fx/starmap/",
    "z": 0.92,
    "archaeology": true
  },
  "farscope": {
    "id": "a4",
    "tier": "T4",
    "name": "远镜级",
    "lidarRing": {
      "x": 0.256,
      "y": 0.742
    },
    "claws": [
      {
        "x": 0.165,
        "y": 0.818
      },
      {
        "x": 0.192,
        "y": 0.862
      }
    ],
    "relicTarget": {
      "x": 0.068,
      "y": 0.858
    },
    "vaults": [
      {
        "x": 0.448,
        "y": 0.442,
        "cf": [
          0.392,
          0.482
        ],
        "cr": [
          0.51,
          0.388
        ],
        "r": 21
      },
      {
        "x": 0.532,
        "y": 0.525,
        "cf": [
          0.472,
          0.568
        ],
        "cr": [
          0.596,
          0.478
        ],
        "r": 21
      }
    ],
    "hexMirror": {
      "x": 0.652,
      "y": 0.178
    },
    "smallDishes": [
      {
        "x": 0.572,
        "y": 0.222
      },
      {
        "x": 0.712,
        "y": 0.362
      }
    ],
    "bridgeHolo": {
      "x": 0.352,
      "y": 0.312
    },
    "mastTip": {
      "x": 0.502,
      "y": 0.088
    },
    "probeCount": 7,
    "engines": [
      {
        "x": 0.812,
        "y": 0.125,
        "s": 0.95
      },
      {
        "x": 0.858,
        "y": 0.175,
        "s": 1.02
      },
      {
        "x": 0.892,
        "y": 0.218,
        "s": 1.14
      },
      {
        "x": 0.892,
        "y": 0.312,
        "s": 1.02
      }
    ],
    "beacons": [
      {
        "x": 0.502,
        "y": 0.088,
        "color": "red",
        "phase": 0
      },
      {
        "x": 0.352,
        "y": 0.342,
        "color": "red",
        "phase": 1
      },
      {
        "x": 0.702,
        "y": 0.075,
        "color": "gold",
        "phase": 1.7
      },
      {
        "x": 0.105,
        "y": 0.752,
        "color": "violet",
        "phase": 0.6
      },
      {
        "x": 0.212,
        "y": 0.912,
        "color": "violet",
        "phase": 2.2
      }
    ],
    "base": "assets/ships/fx/farscope/",
    "z": 0.96,
    "archaeology": true
  }
};
function archaeology(currentShip,gl,bgCtx,fxCtx,color,maps,probeImg){
  const SHIPS=[{id:currentShip.id,colorUri:color,mapsUri:maps}],probeImgReady=true;
  let mode="cruise",lastProgress=null;
  const W = 1024, H = 576;
  let bgMode = "ruins";
  let scanScale = 1.0;
  let probeScale = 1.0;
  let depthScale = 1.0;
  let thrustScale = 1.0;

  let mouseX = 0, mouseY = 0, targetMouseX = 0, targetMouseY = 0;
  let decryptPulse = 0.0;
  let decryptProgress = 0.48;
  let decryptWaves = [];
  let quantumMotes = [];
  let probes = [];
  let stars = [];
  let dustClouds = [];

  for (let i = 0; i < 145; i++) {
    stars.push({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 1.5 + 0.35, a: Math.random() * 0.65 + 0.2,
      tw: Math.random() * 6.28, sp: Math.random() * 1.6 + 0.5,
      depth: Math.random() * 0.7 + 0.3,
    });
  }
  for (let i = 0; i < 9; i++) {
    dustClouds.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 140 + Math.random() * 190,
      vx: -4 - Math.random() * 7, vy: 2 + Math.random() * 4,
      gold: i % 3 === 0,
      a: 0.055 + Math.random() * 0.055,
    });
  }
  for (let i = 0; i < 28; i++) {
    quantumMotes.push({ t: Math.random(), gold: i % 3 === 0, vaultIdx: i % currentShip.vaults.length, off: (Math.random() - 0.5) * 16, sz: 1.5 + Math.random() * 2.0 });
  }

  function initProbes() {
    probes = [];
    const n = currentShip.probeCount;
    const relicProbes = Math.min(2, Math.max(1, Math.floor(n / 2)));
    const v0 = currentShip.vaults[0];
    for (let i = 0; i < n; i++) {
      const aroundRelic = i < relicProbes;
      probes.push({
        aroundRelic,
        angle: (i / (aroundRelic ? relicProbes : Math.max(1, n - relicProbes))) * Math.PI * 2 + 0.4,
        speed: (aroundRelic ? 0.95 : 0.44) * (i % 2 === 0 ? 1 : -1),
        rx: aroundRelic ? 66 + i * 16 : 210 + (i - relicProbes) * 48,
        ry: aroundRelic ? 36 + i * 10 : 104 + (i - relicProbes) * 24,
        zBob: Math.random() * 6.28,
        launchT: 1.0,
        x: v0.x * W, y: v0.y * H,
        vx: -1, vy: 0,
        trail: [],
      });
    }
  }

  // --- WebGL setup ---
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
    uniform float uPulse;
    uniform float uScan;
    uniform vec2 uMirror;
    uniform vec2 uVaultCenter;

    void main() {
      vec2 autoSway = vec2(sin(uTime * 0.72) * 0.15, cos(uTime * 1.05) * 0.13);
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

      vec3 rgb = col.rgb * (0.84 + diff * 0.30) + vec3(spec) * vec3(0.98, 0.94, 1.0);

      float emPulse = 0.72 + 0.28 * sin(uTime * 3.8 + uv.x * 8.0);
      rgb += vec3(0.68, 0.36, 1.0) * maps.b * 0.62 * emPulse * (0.45 + 0.55 * uScan);

      vec2 md = (uv - uMirror) / vec2(0.048, 0.095);
      float mDist = length(md);
      if (mDist < 1.0) {
        float sweep = exp(-pow((md.x * cos(uTime * 1.3) + md.y * sin(uTime * 1.3)) * 3.5, 2.0));
        rgb += vec3(1.0, 0.88, 0.36) * sweep * (1.0 - mDist) * 0.55;
      }

      if (uPulse > 0.01) {
        float waveR = (1.0 - uPulse) * 0.95;
        float dC = length((uv - uVaultCenter) * vec2(1.0, 0.62));
        float band = exp(-pow((dC - waveR) * 14.0, 2.0)) * uPulse;
        rgb += mix(vec3(0.75, 0.42, 1.0), vec3(1.0, 0.84, 0.25), 0.45) * band * 1.2;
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
    uPulse: gl.getUniformLocation(prog, "uPulse"),
    uScan: gl.getUniformLocation(prog, "uScan"),
    uMirror: gl.getUniformLocation(prog, "uMirror"),
    uVaultCenter: gl.getUniformLocation(prog, "uVaultCenter"),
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
    texCache[s.id] = { color: loadTex(s.colorUri), maps: loadTex(s.mapsUri) };
  }
  function triggerProbeDeploy() {
    probes.forEach(p => { p.launchT = 0.0; p.trail = []; });
  }
  function triggerDecryptPulse() {
    decryptPulse = 1.0;
    for (const v of currentShip.vaults) {
      decryptWaves.push({ x: v.x * W, y: v.y * H, r: 22, life: 1.0, isVault: true });
    }
    decryptWaves.push({ x: currentShip.relicTarget.x * W, y: currentShip.relicTarget.y * H, r: 16, life: 1.0, isVault: false });
  }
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

  function drawBg(t, dt) {
    bgCtx.clearRect(0, 0, W, H);
    if (bgMode !== "ruins") return;
    const grad = bgCtx.createRadialGradient(W * 0.48, H * 0.48, 30, W * 0.5, H * 0.5, W * 0.76);
    grad.addColorStop(0, "#19102b");
    grad.addColorStop(0.55, "#0b0816");
    grad.addColorStop(1, "#040308");
    bgCtx.fillStyle = grad;
    bgCtx.fillRect(0, 0, W, H);

    bgCtx.save();
    bgCtx.translate(W * 0.28 - mouseX * 10, H * 0.42 - mouseY * 7);
    bgCtx.rotate(-0.35); bgCtx.scale(1, 0.55);
    bgCtx.strokeStyle = "rgba(168, 85, 247, 0.11)";
    bgCtx.lineWidth = 18;
    bgCtx.setLineDash([120, 48, 85, 65, 140, 90]);
    bgCtx.beginPath(); bgCtx.arc(0, 0, 290, 0, Math.PI * 2); bgCtx.stroke();
    bgCtx.strokeStyle = "rgba(250, 204, 21, 0.08)";
    bgCtx.lineWidth = 2; bgCtx.setLineDash([40, 24]);
    bgCtx.beginPath(); bgCtx.arc(0, 0, 272, 0, Math.PI * 2); bgCtx.stroke();
    bgCtx.setLineDash([]);
    bgCtx.restore();

    bgCtx.save();
    bgCtx.globalCompositeOperation = "lighter";
    for (const dc of dustClouds) {
      dc.x = (dc.x + dc.vx * dt + W + 240) % (W + 480) - 240;
      dc.y = (dc.y + dc.vy * dt + H + 240) % (H + 480) - 240;
      const g = bgCtx.createRadialGradient(dc.x - mouseX * 14, dc.y - mouseY * 9, 8, dc.x - mouseX * 14, dc.y - mouseY * 9, dc.r);
      g.addColorStop(0, dc.gold ? `rgba(250,204,21,${dc.a.toFixed(3)})` : `rgba(168,85,247,${dc.a.toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      bgCtx.fillStyle = g;
      bgCtx.beginPath(); bgCtx.arc(dc.x - mouseX * 14, dc.y - mouseY * 9, dc.r, 0, Math.PI * 2); bgCtx.fill();
    }
    bgCtx.restore();

    for (const st of stars) {
      const sx = (st.x - mouseX * 18 * st.depth + W) % W;
      const sy = (st.y - mouseY * 12 * st.depth + H) % H;
      const a = st.a * (0.62 + 0.38 * Math.sin(t * st.sp + st.tw));
      bgCtx.fillStyle = `rgba(236, 226, 255, ${a.toFixed(3)})`;
      bgCtx.beginPath(); bgCtx.arc(sx, sy, st.r, 0, Math.PI * 2); bgCtx.fill();
    }
  }

  function drawRelicAndLidar(ctx, t, dt, bobX, bobY, roll) {
    if (mode === "cruise") return;
    const rx = currentShip.relicTarget.x * W - mouseX * 14 * depthScale;
    const ry = currentShip.relicTarget.y * H + Math.sin(t * 1.6) * 6 - mouseY * 10 * depthScale;
    const ringPt = hullToScreen(currentShip.lidarRing.x, currentShip.lidarRing.y, bobX, bobY, roll);

    ctx.save();
    ctx.translate(rx, ry);
    const spin = t * 0.65;
    const scanPhase = (t * 0.75) % 1;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
    aura.addColorStop(0, "rgba(168, 85, 247, 0.35)");
    aura.addColorStop(0.55, "rgba(250, 204, 21, 0.14)");
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const w1 = Math.cos(spin) * 26, w2 = Math.sin(spin) * 26;
    ctx.fillStyle = "#1d1a26"; ctx.strokeStyle = "#4c4363"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -34); ctx.lineTo(w1, -6); ctx.lineTo(w2, 12);
    ctx.lineTo(0, 34); ctx.lineTo(-w1, 6); ctx.lineTo(-w2, -12);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    const sliceY = -34 + scanPhase * 68;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const runeGlow = 0.45 + 0.55 * Math.sin(t * 4.0) + decryptPulse * 0.6;
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.75 * runeGlow).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -24); ctx.lineTo(w1 * 0.65, 0); ctx.lineTo(0, 24); ctx.lineTo(-w1 * 0.65, 0); ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = `rgba(192, 132, 252, ${(0.85 * runeGlow).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(-w2 * 0.5, -10); ctx.lineTo(w2 * 0.5, 10); ctx.stroke();

    if (mode === "scan" && scanScale > 0.05) {
      ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, sliceY, 32 * (1 - Math.abs(sliceY) / 42), 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    if (mode === "scan" && scanScale > 0.04) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const grad = ctx.createLinearGradient(ringPt.x, ringPt.y, rx, ry);
      grad.addColorStop(0, `rgba(168, 85, 247, ${(0.52 * scanScale).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(192, 132, 252, ${(0.22 * scanScale).toFixed(3)})`);
      grad.addColorStop(1, `rgba(250, 204, 21, ${(0.28 * scanScale).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ringPt.x, ringPt.y); ctx.lineTo(rx - 22, ry - 32); ctx.lineTo(rx + 24, ry + 30);
      ctx.closePath(); ctx.fill();

      for (let k = 0; k < 5; k++) {
        const u = ((t * 0.65 + k * 0.2) % 1);
        const lx1 = ringPt.x + (rx - 20 - ringPt.x) * u, ly1 = ringPt.y + (ry - 30 - ringPt.y) * u;
        const lx2 = ringPt.x + (rx + 22 - ringPt.x) * u, ly2 = ringPt.y + (ry + 28 - ringPt.y) * u;
        ctx.strokeStyle = `rgba(216, 180, 254, ${(Math.sin(u * Math.PI) * 0.72 * scanScale).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(lx1, ly1); ctx.lineTo(lx2, ly2); ctx.stroke();
      }

      currentShip.claws.forEach((cl, idx) => {
        const cp = hullToScreen(cl.x, cl.y, bobX, bobY, roll);
        ctx.strokeStyle = idx === 0 ? "rgba(250, 204, 21, 0.85)" : "rgba(192, 132, 252, 0.88)";
        ctx.lineWidth = 2.0 * scanScale;
        ctx.beginPath(); ctx.moveTo(cp.x, cp.y);
        ctx.lineTo(rx + (idx === 0 ? -6 : 6), ry + (idx === 0 ? -8 : 8));
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(cp.x, cp.y, 2.8, 0, Math.PI * 2); ctx.fill();
      });

      for (const qm of quantumMotes) {
        qm.t = (qm.t + dt * 0.42 * scanScale) % 1;
        const vObj = currentShip.vaults[qm.vaultIdx % currentShip.vaults.length];
        const vaultPt = hullToScreen(vObj.x, vObj.y, bobX, bobY, roll);
        let px, py;
        if (qm.t < 0.48) {
          const u = qm.t / 0.48;
          px = rx + (ringPt.x - rx) * u + Math.sin(u * 10 + qm.off) * 7;
          py = ry + (ringPt.y - ry) * u + Math.cos(u * 8 + qm.off) * 5;
        } else {
          const u = (qm.t - 0.48) / 0.52;
          px = ringPt.x + (vaultPt.x - ringPt.x) * u;
          py = ringPt.y + (vaultPt.y - ringPt.y) * u - Math.sin(u * Math.PI) * 14;
        }
        ctx.fillStyle = qm.gold ? "rgba(254, 240, 138, 0.92)" : "rgba(216, 180, 254, 0.92)";
        ctx.beginPath(); ctx.arc(px, py, qm.sz, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawStasisVaultsFX(ctx, t) {
    const intensity = (mode === "stasis" ? 1.35 : (mode === "cruise" ? 0.5 : 1.0)) * Math.max(0.3, scanScale);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    currentShip.vaults.forEach((v, vIdx) => {
      const vx = v.x * W - mouseX * 13 * depthScale;
      const vy = v.y * H - mouseY * 9 * depthScale;
      const cfX = v.cf[0] * W - mouseX * 13 * depthScale;
      const cfY = v.cf[1] * H - mouseY * 9 * depthScale;
      const crX = v.cr[0] * W - mouseX * 13 * depthScale;
      const crY = v.cr[1] * H - mouseY * 9 * depthScale;

      const glowR = 40 + decryptProgress * 20 + decryptPulse * 22;
      const g = ctx.createRadialGradient(vx, vy, 3, vx, vy, glowR);
      g.addColorStop(0, `rgba(255, 248, 255, ${(0.55 * intensity).toFixed(3)})`);
      g.addColorStop(0.38, `rgba(168, 85, 247, ${(0.42 * intensity).toFixed(3)})`);
      g.addColorStop(0.72, `rgba(250, 204, 21, ${(0.16 * intensity).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(vx, vy, glowR, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(vx, vy + Math.sin(t * 2.4 + vIdx * 1.8) * 3.5);
      const rotY = t * 1.25 * intensity * (vIdx % 2 === 0 ? 1 : -1);
      const rotX = t * 0.72;
      const R = v.r;
      const pts = [[0,-R,0],[0,R,0],[R,0,0],[-R,0,0],[0,0,R],[0,0,-R]].map(([x,y,z]) => {
        const x1 = x * Math.cos(rotY) - z * Math.sin(rotY);
        const z1 = x * Math.sin(rotY) + z * Math.cos(rotY);
        const y2 = y * Math.cos(rotX) - z1 * Math.sin(rotX);
        return [x1, y2];
      });
      const edges = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2]];
      ctx.strokeStyle = `rgba(254, 240, 138, ${(0.85 * intensity).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      for (const [a, b] of edges) {
        ctx.beginPath(); ctx.moveTo(pts[a][0], pts[a][1]); ctx.lineTo(pts[b][0], pts[b][1]); ctx.stroke();
      }
      ctx.rotate(-0.55); ctx.scale(1, 0.42);
      ctx.strokeStyle = `rgba(216, 180, 254, ${(0.85 * intensity).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, R * 1.4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      for (let k = 0; k < 2; k++) {
        if (Math.sin(t * 11 + k * 3.7 + vIdx * 2.1) > 0.25 || decryptPulse > 0.1) {
          ctx.strokeStyle = k === 0 ? "rgba(216, 180, 254, 0.82)" : "rgba(250, 204, 21, 0.65)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let s = 0; s <= 8; s++) {
            const u = s / 8;
            const bx = cfX + (crX - cfX) * u + (Math.random() - 0.5) * 13;
            const by = cfY + (crY - cfY) * u + (Math.random() - 0.5) * 13 + (k === 0 ? -16 : 14) * Math.sin(u * Math.PI);
            if (s === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
          }
          ctx.stroke();
        }
      }
    });
    ctx.restore();
  }

  function drawInterferometerAndHolo(ctx, t) {
    if (probeScale <= 0.04) return;
    const mx = currentShip.hexMirror.x * W - mouseX * 14 * depthScale;
    const my = currentShip.hexMirror.y * H - mouseY * 10 * depthScale;
    const hx = currentShip.bridgeHolo.x * W - mouseX * 14 * depthScale;
    const hy = currentShip.bridgeHolo.y * H - mouseY * 10 * depthScale;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const ang = -2.42 + Math.sin(t * 0.85) * 0.14;
    const len = 240 * probeScale;
    const ex = mx + Math.cos(ang) * len, ey = my + Math.sin(ang) * len;
    const lg = ctx.createLinearGradient(mx, my, ex, ey);
    lg.addColorStop(0, "rgba(254, 240, 138, 0.75)");
    lg.addColorStop(0.45, "rgba(250, 204, 21, 0.25)");
    lg.addColorStop(1, "rgba(250, 204, 21, 0)");
    ctx.strokeStyle = lg; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();

    for (const sd of currentShip.smallDishes) {
      const sx = sd.x * W - mouseX * 14 * depthScale, sy = sd.y * H - mouseY * 10 * depthScale;
      ctx.strokeStyle = "rgba(250, 204, 21, 0.32)"; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.stroke();
    }

    if (mode !== "cruise") {
      ctx.save();
      ctx.translate(hx, hy);
      const R = 26 * (0.8 + 0.2 * probeScale);
      for (let i = 0; i < 2; i++) {
        ctx.save();
        ctx.rotate(t * (i === 0 ? 0.9 : -1.35) + i);
        ctx.scale(1, 0.48);
        ctx.strokeStyle = i === 0 ? "rgba(192, 132, 252, 0.85)" : "rgba(250, 204, 21, 0.82)";
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(0, 0, R * (i === 0 ? 1.0 : 0.66), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.rotate(t * 0.7);
      ctx.strokeStyle = "rgba(254, 240, 138, 0.9)"; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let k = 0; k <= 3; k++) {
        const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * 11, py = Math.sin(a) * 11;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  function updateProbes(t, dt, bobX, bobY, roll) {
    const rx = currentShip.relicTarget.x * W - mouseX * 14 * depthScale;
    const ry = currentShip.relicTarget.y * H + Math.sin(t * 1.6) * 6 - mouseY * 10 * depthScale;
    const v0 = currentShip.vaults[0];
    const vx = v0.x * W + bobX * 0.5 - mouseX * 8 * depthScale;
    const vy = v0.y * H + bobY * 0.5 - mouseY * 5 * depthScale;
    const sp = Math.max(0.25, probeScale);

    for (const p of probes) {
      p.angle += p.speed * dt * sp;
      const cx = (p.aroundRelic && mode !== "cruise") ? rx : vx;
      const cy = (p.aroundRelic && mode !== "cruise") ? ry : vy;
      const tx = cx + Math.cos(p.angle) * p.rx;
      const ty = cy + Math.sin(p.angle) * p.ry + Math.sin(t * 2.5 + p.zBob) * 8;
      const prevX = p.x, prevY = p.y;
      if (p.launchT < 1.0) {
        p.launchT = Math.min(1.0, p.launchT + dt * 0.72);
        const ease = 1 - Math.pow(1 - p.launchT, 3);
        const start = hullToScreen(v0.x, v0.y, bobX, bobY, roll);
        p.x = start.x + (tx - start.x) * ease;
        p.y = start.y + (ty - start.y) * ease;
      } else {
        p.x += (tx - p.x) * Math.min(1, dt * 6);
        p.y += (ty - p.y) * Math.min(1, dt * 6);
      }
      p.vx = p.x - prevX; p.vy = p.y - prevY;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 14) p.trail.shift();
    }
  }

  function drawProbesLayer(ctx, t, bobX, bobY, roll, layer) {
    if (probeScale <= 0.02) return;
    const visible = Math.max(1, Math.round(probes.length * Math.min(1, probeScale)));
    const rx = currentShip.relicTarget.x * W - mouseX * 14 * depthScale;
    const ry = currentShip.relicTarget.y * H + Math.sin(t * 1.6) * 6 - mouseY * 10 * depthScale;
    const mastPt = hullToScreen(currentShip.mastTip.x, currentShip.mastTip.y, bobX, bobY, roll);

    for (let i = 0; i < visible; i++) {
      const p = probes[i];
      const isFront = Math.sin(p.angle) >= 0 || p.aroundRelic;
      if ((layer === "front") !== isFront) continue;
      const df = 0.80 + (Math.sin(p.angle) * 0.5 + 0.5) * 0.34;
      const sz = (p.aroundRelic ? 34 : 40) * df;

      if (p.trail.length > 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(168, 85, 247, 0.38)";
        ctx.lineWidth = 1.6 * df;
        ctx.beginPath();
        p.trail.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
        ctx.restore();
      }

      if (mode !== "cruise") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        if (p.aroundRelic) {
          ctx.strokeStyle = i === 0 ? "rgba(192, 132, 252, 0.72)" : "rgba(250, 204, 21, 0.68)";
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(rx, ry); ctx.stroke();
        } else {
          ctx.strokeStyle = "rgba(192, 132, 252, 0.34)";
          ctx.lineWidth = 1.1; ctx.setLineDash([5, 7]);
          ctx.lineDashOffset = -t * 50 - i * 11;
          ctx.beginPath(); ctx.moveTo(mastPt.x, mastPt.y); ctx.lineTo(p.x, p.y); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.max(-0.22, Math.min(0.22, p.vy * 0.045)));
      ctx.scale(p.vx > 0.15 ? -1 : 1, 1);
      if (probeImgReady) ctx.drawImage(probeImg, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }

  function drawThrusterPlume(ctx, x, y, s, t) {
    if (thrustScale <= 0.01) return;
    const boost = mode === "cruise" ? 1.45 : 0.92;
    const len = (56 + Math.sin(t * 25 + x) * 9) * s * thrustScale * boost;
    const w = 12.5 * s * (0.9 + 0.12 * Math.cos(t * 20 + y));
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.50); ctx.globalCompositeOperation = "lighter";
    const outer = ctx.createLinearGradient(0, 0, len, 0);
    outer.addColorStop(0, "rgba(233, 213, 255, 0.90)");
    outer.addColorStop(0.38, "rgba(139, 92, 246, 0.54)");
    outer.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.72);
    ctx.quadraticCurveTo(len * 0.55, -w * 0.35, len, 0);
    ctx.quadraticCurveTo(len * 0.55, w * 0.35, 0, w * 0.72);
    ctx.closePath(); ctx.fill();

    const core = ctx.createLinearGradient(0, 0, len * 0.55, 0);
    core.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    core.addColorStop(0.6, "rgba(192, 132, 252, 0.58)");
    core.addColorStop(1, "rgba(168, 85, 247, 0)");
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.moveTo(0, -w * 0.32); ctx.lineTo(len * 0.55, 0); ctx.lineTo(0, w * 0.32);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawBeaconsAndWaves(ctx, t, dt) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = decryptWaves.length - 1; i >= 0; i--) {
      const dw = decryptWaves[i];
      dw.r += dt * (dw.isVault ? 420 : 280);
      dw.life -= dt * 0.82;
      if (dw.life <= 0) { decryptWaves.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(dw.x, dw.y); ctx.rotate(-0.45); ctx.scale(1, 0.52);
      ctx.strokeStyle = `rgba(192, 132, 252, ${(dw.life * 0.9).toFixed(3)})`;
      ctx.lineWidth = 4.5 * dw.life;
      ctx.beginPath(); ctx.arc(0, 0, dw.r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(250, 204, 21, ${(dw.life * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.8; ctx.setLineDash([14, 18]);
      ctx.beginPath(); ctx.arc(0, 0, dw.r * 0.88, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const b of currentShip.beacons) {
      const bx = b.x * W - mouseX * 14 * depthScale;
      const by = b.y * H - mouseY * 10 * depthScale;
      const blink = 0.38 + 0.62 * Math.pow(Math.max(0, Math.sin(t * 3.2 + b.phase)), 4);
      const col = b.color === "red" ? "217,91,67" : (b.color === "gold" ? "250,204,21" : "168,85,247");
      const g = ctx.createRadialGradient(bx, by, 0.5, bx, by, 14 * blink);
      g.addColorStop(0, `rgba(255,255,255,${(0.95 * blink).toFixed(3)})`);
      g.addColorStop(0.42, `rgba(${col},${(0.72 * blink).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, 15, 0, Math.PI * 2); ctx.fill();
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
    decryptPulse = Math.max(0, decryptPulse - dt * 0.78);


    const sway = 0.35 + 0.65 * depthScale;
    const bobX = (Math.sin(t * 0.78) * 4.2 + Math.cos(t * 1.25) * 1.6) * sway;
    const bobY = (Math.sin(t * 1.15) * 7.2 + Math.sin(t * 1.90) * 2.0) * sway;
    const roll = Math.sin(t * 0.68) * 0.0115 * sway;

    updateProbes(t, dt, bobX, bobY, roll);

    drawBg(t, dt);
    drawProbesLayer(bgCtx, t, bobX, bobY, roll, "back");

    if (gl) {
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const tc = texCache[currentShip.id];
      const v0 = currentShip.vaults[0];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tc.color);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tc.maps);
      gl.uniform3f(uLoc.uHull, (bobX / W) * 2.0, -(bobY / H) * 2.0, -roll);
      gl.uniform2f(uLoc.uMouse, mouseX, mouseY);
      gl.uniform1f(uLoc.uTime, t);
      gl.uniform1f(uLoc.uDepth, depthScale);
      gl.uniform1f(uLoc.uPulse, decryptPulse);
      gl.uniform1f(uLoc.uScan, mode === "cruise" ? 0.25 : scanScale);
      gl.uniform2f(uLoc.uMirror, currentShip.hexMirror.x, currentShip.hexMirror.y);
      gl.uniform2f(uLoc.uVaultCenter, v0.x, v0.y);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    fxCtx.clearRect(0, 0, W, H);
    fxCtx.save();
    applyHullTransform(fxCtx, bobX, bobY, roll);
    for (const eng of currentShip.engines) {
      drawThrusterPlume(fxCtx, eng.x * W - mouseX * 11 * depthScale, eng.y * H - mouseY * 7 * depthScale, eng.s, t);
    }
    drawStasisVaultsFX(fxCtx, t);
    drawInterferometerAndHolo(fxCtx, t);
    drawBeaconsAndWaves(fxCtx, t, dt);
    fxCtx.restore();

    drawRelicAndLidar(fxCtx, t, dt, bobX, bobY, roll);
    drawProbesLayer(fxCtx, t, bobX, bobY, roll, "front");

  }
  initProbes();

  function render(t,action,progress,x,y){
    targetMouseX=x;targetMouseY=y;
    if(action!==mode){
      mode=action;
      if(mode==="cruise"){decryptPulse=0;decryptWaves.length=0}
      else triggerProbeDeploy();
    }
    if(progress!=null && lastProgress!=null && progress<lastProgress)triggerDecryptPulse();
    lastProgress=progress;
    decryptProgress=mode==="cruise"?0:(progress??((t/18000)%1));
    frame(t);
  }
  render.pulse=()=>{triggerProbeDeploy();triggerDecryptPulse()};
  return render;
}
Object.assign(UI.IndustrialFx.fleet,ships);
UI.ArchaeologyFx={create:archaeology};
})(window.NSK.UI);
