(function(UI){
"use strict";
const fleet=[
  {
    "id": "t1",
    "tier": "T1",
    "name": "赎罪者级",
    "role": "轻型护卫舰",
    "slug": "cult_t1_frigate",
    "flagship": 0,
    "attackStyle": "dart_salvo",
    "bobAmp": 1.15,
    "bobFreq": 1.24,
    "cycle": 1.65,
    "salvoCount": 6,
    "hasTorpedo": false,
    "recoilScale": 0.012,
    "core": {
      "x": 0.56,
      "y": 0.32,
      "r": 0.042,
      "halo": false
    },
    "torpedoOrigin": {
      "x": 0.14,
      "y": 0.82
    },
    "vlsCells": [
      {
        "x": 0.53,
        "y": 0.6
      },
      {
        "x": 0.56,
        "y": 0.58
      },
      {
        "x": 0.59,
        "y": 0.56
      },
      {
        "x": 0.42,
        "y": 0.43
      },
      {
        "x": 0.45,
        "y": 0.4
      },
      {
        "x": 0.48,
        "y": 0.38
      }
    ],
    "beacons": [
      {
        "x": 0.18,
        "y": 0.78
      },
      {
        "x": 0.72,
        "y": 0.22
      }
    ],
    "nozzles": [
      {
        "x": 0.848,
        "y": 0.145,
        "r": 0.92
      },
      {
        "x": 0.902,
        "y": 0.205,
        "r": 1.02
      }
    ],
    "armor": {
      "cx": 0.48,
      "cy": 0.48,
      "rx": 0.3,
      "ry": 0.2
    },
    "base": "assets/ships/fx/blood-t1/"
  },
  {
    "id": "t2",
    "tier": "T2",
    "name": "苦修者级",
    "role": "高速驱逐舰",
    "slug": "cult_t2_destroyer",
    "flagship": 0,
    "attackStyle": "fork_wave",
    "bobAmp": 0.98,
    "bobFreq": 1.08,
    "cycle": 1.85,
    "salvoCount": 10,
    "hasTorpedo": false,
    "recoilScale": 0.014,
    "core": {
      "x": 0.565,
      "y": 0.445,
      "r": 0.056,
      "halo": false
    },
    "torpedoOrigin": {
      "x": 0.48,
      "y": 0.5
    },
    "vlsCells": [
      {
        "x": 0.31,
        "y": 0.53
      },
      {
        "x": 0.37,
        "y": 0.48
      },
      {
        "x": 0.43,
        "y": 0.43
      },
      {
        "x": 0.49,
        "y": 0.38
      },
      {
        "x": 0.38,
        "y": 0.69
      },
      {
        "x": 0.45,
        "y": 0.64
      },
      {
        "x": 0.52,
        "y": 0.59
      },
      {
        "x": 0.59,
        "y": 0.54
      }
    ],
    "beacons": [
      {
        "x": 0.74,
        "y": 0.18
      },
      {
        "x": 0.92,
        "y": 0.42
      },
      {
        "x": 0.2,
        "y": 0.68
      }
    ],
    "nozzles": [
      {
        "x": 0.79,
        "y": 0.125,
        "r": 0.78
      },
      {
        "x": 0.885,
        "y": 0.255,
        "r": 0.95
      },
      {
        "x": 0.915,
        "y": 0.295,
        "r": 1
      }
    ],
    "armor": {
      "cx": 0.54,
      "cy": 0.48,
      "rx": 0.32,
      "ry": 0.22
    },
    "base": "assets/ships/fx/blood-t2/"
  },
  {
    "id": "t3",
    "tier": "T3",
    "name": "审判官级",
    "role": "主力巡洋舰",
    "slug": "cult_t3_cruiser",
    "flagship": 0,
    "attackStyle": "crescent_barrage",
    "bobAmp": 0.84,
    "bobFreq": 0.92,
    "cycle": 2.05,
    "salvoCount": 14,
    "hasTorpedo": false,
    "recoilScale": 0.011,
    "core": {
      "x": 0.242,
      "y": 0.715,
      "r": 0.062,
      "halo": true
    },
    "torpedoOrigin": {
      "x": 0.225,
      "y": 0.735
    },
    "vlsCells": [
      {
        "x": 0.35,
        "y": 0.27
      },
      {
        "x": 0.45,
        "y": 0.28
      },
      {
        "x": 0.54,
        "y": 0.26
      },
      {
        "x": 0.59,
        "y": 0.54
      },
      {
        "x": 0.69,
        "y": 0.54
      },
      {
        "x": 0.76,
        "y": 0.6
      }
    ],
    "beacons": [
      {
        "x": 0.58,
        "y": 0.16
      },
      {
        "x": 0.21,
        "y": 0.24
      },
      {
        "x": 0.83,
        "y": 0.78
      }
    ],
    "nozzles": [
      {
        "x": 0.42,
        "y": 0.15,
        "r": 0.58
      },
      {
        "x": 0.48,
        "y": 0.15,
        "r": 0.58
      },
      {
        "x": 0.55,
        "y": 0.14,
        "r": 0.58
      },
      {
        "x": 0.76,
        "y": 0.32,
        "r": 0.92
      },
      {
        "x": 0.79,
        "y": 0.4,
        "r": 1.05
      },
      {
        "x": 0.81,
        "y": 0.49,
        "r": 0.86
      },
      {
        "x": 0.85,
        "y": 0.57,
        "r": 0.7
      }
    ],
    "armor": {
      "cx": 0.5,
      "cy": 0.48,
      "rx": 0.34,
      "ry": 0.26
    },
    "base": "assets/ships/fx/blood-t3/"
  },
  {
    "id": "t4",
    "tier": "T4",
    "name": "圣裁者级",
    "role": "重装战列巡洋舰",
    "slug": "cult_t4_battlecruiser",
    "flagship": 0,
    "attackStyle": "cruciform_salvo",
    "bobAmp": 0.66,
    "bobFreq": 0.76,
    "cycle": 2.25,
    "salvoCount": 20,
    "hasTorpedo": false,
    "recoilScale": 0.01,
    "core": {
      "x": 0.59,
      "y": 0.28,
      "r": 0.052,
      "halo": false
    },
    "torpedoOrigin": {
      "x": 0.22,
      "y": 0.76
    },
    "vlsCells": [
      {
        "x": 0.43,
        "y": 0.26
      },
      {
        "x": 0.48,
        "y": 0.29
      },
      {
        "x": 0.37,
        "y": 0.28
      },
      {
        "x": 0.66,
        "y": 0.43
      },
      {
        "x": 0.71,
        "y": 0.47
      },
      {
        "x": 0.72,
        "y": 0.56
      },
      {
        "x": 0.34,
        "y": 0.55
      },
      {
        "x": 0.42,
        "y": 0.49
      },
      {
        "x": 0.49,
        "y": 0.43
      }
    ],
    "beacons": [
      {
        "x": 0.595,
        "y": 0.08
      },
      {
        "x": 0.37,
        "y": 0.24
      },
      {
        "x": 0.81,
        "y": 0.54
      },
      {
        "x": 0.19,
        "y": 0.72
      }
    ],
    "nozzles": [
      {
        "x": 0.805,
        "y": 0.145,
        "r": 1.1
      },
      {
        "x": 0.875,
        "y": 0.22,
        "r": 1.25
      },
      {
        "x": 0.88,
        "y": 0.315,
        "r": 1.15
      }
    ],
    "armor": {
      "cx": 0.54,
      "cy": 0.47,
      "rx": 0.3,
      "ry": 0.24
    },
    "base": "assets/ships/fx/blood-t4/"
  },
  {
    "id": "t5",
    "tier": "T5",
    "name": "大祭司级",
    "role": "战列旗舰",
    "slug": "cult_t5_dreadnought_flagship",
    "flagship": 1,
    "attackStyle": "ring_siege",
    "bobAmp": 0.4,
    "bobFreq": 0.46,
    "cycle": 2.75,
    "salvoCount": 28,
    "hasTorpedo": true,
    "torpedoScale": 1.15,
    "recoilScale": 0.006,
    "core": {
      "x": 0.495,
      "y": 0.485,
      "r": 0.105,
      "halo": true
    },
    "torpedoOrigin": {
      "x": 0.33,
      "y": 0.65
    },
    "vlsCells": [
      {
        "x": 0.25,
        "y": 0.34
      },
      {
        "x": 0.34,
        "y": 0.24
      },
      {
        "x": 0.45,
        "y": 0.19
      },
      {
        "x": 0.55,
        "y": 0.18
      },
      {
        "x": 0.76,
        "y": 0.45
      },
      {
        "x": 0.75,
        "y": 0.57
      },
      {
        "x": 0.68,
        "y": 0.69
      },
      {
        "x": 0.56,
        "y": 0.76
      },
      {
        "x": 0.46,
        "y": 0.78
      },
      {
        "x": 0.21,
        "y": 0.47
      },
      {
        "x": 0.24,
        "y": 0.58
      },
      {
        "x": 0.36,
        "y": 0.75
      }
    ],
    "beacons": [
      {
        "x": 0.69,
        "y": 0.07
      },
      {
        "x": 0.29,
        "y": 0.21
      },
      {
        "x": 0.84,
        "y": 0.44
      },
      {
        "x": 0.61,
        "y": 0.84
      },
      {
        "x": 0.16,
        "y": 0.52
      }
    ],
    "nozzles": [
      {
        "x": 0.815,
        "y": 0.165,
        "r": 1.32
      },
      {
        "x": 0.875,
        "y": 0.245,
        "r": 1.45
      },
      {
        "x": 0.865,
        "y": 0.315,
        "r": 1.18
      }
    ],
    "armor": {
      "cx": 0.5,
      "cy": 0.5,
      "rx": 0.36,
      "ry": 0.34
    },
    "base": "assets/ships/fx/blood-t5/"
  },
  {
    "id": "t6",
    "tier": "T6",
    "name": "启示录级",
    "role": "终极泰坦旗舰",
    "slug": "cult_t6_titan_flagship",
    "flagship": 2,
    "attackStyle": "apocalypse_swarm",
    "bobAmp": 0.26,
    "bobFreq": 0.34,
    "cycle": 3.25,
    "salvoCount": 40,
    "hasTorpedo": true,
    "torpedoScale": 1.55,
    "recoilScale": 0.004,
    "core": {
      "x": 0.215,
      "y": 0.445,
      "r": 0.095,
      "halo": true
    },
    "torpedoOrigin": {
      "x": 0.195,
      "y": 0.465
    },
    "vlsCells": [
      {
        "x": 0.34,
        "y": 0.55
      },
      {
        "x": 0.39,
        "y": 0.51
      },
      {
        "x": 0.44,
        "y": 0.47
      },
      {
        "x": 0.49,
        "y": 0.43
      },
      {
        "x": 0.43,
        "y": 0.37
      },
      {
        "x": 0.5,
        "y": 0.32
      },
      {
        "x": 0.57,
        "y": 0.28
      },
      {
        "x": 0.47,
        "y": 0.58
      },
      {
        "x": 0.55,
        "y": 0.53
      },
      {
        "x": 0.63,
        "y": 0.48
      },
      {
        "x": 0.71,
        "y": 0.43
      },
      {
        "x": 0.65,
        "y": 0.34
      },
      {
        "x": 0.73,
        "y": 0.3
      }
    ],
    "beacons": [
      {
        "x": 0.69,
        "y": 0.06
      },
      {
        "x": 0.76,
        "y": 0.11
      },
      {
        "x": 0.56,
        "y": 0.14
      },
      {
        "x": 0.21,
        "y": 0.18
      },
      {
        "x": 0.79,
        "y": 0.45
      },
      {
        "x": 0.19,
        "y": 0.76
      }
    ],
    "nozzles": [
      {
        "x": 0.895,
        "y": 0.235,
        "r": 1.28
      },
      {
        "x": 0.935,
        "y": 0.295,
        "r": 1.5
      },
      {
        "x": 0.925,
        "y": 0.365,
        "r": 1.28
      }
    ],
    "armor": {
      "cx": 0.52,
      "cy": 0.48,
      "rx": 0.36,
      "ry": 0.32
    },
    "base": "assets/ships/fx/blood-t6/"
  }
];
function mount(stage, tier, battle){
    const ship=fleet[tier-1],SHIPS=[ship];
    function layer(tag){
      const el=document.createElement(tag);
      el.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none";
      stage.append(el);return el;
    }
    const bgCanvas=layer("canvas"),glCanvas=layer("canvas"),fxCanvas=layer("canvas"),poster=layer("img");
    poster.src=ship.base+"poster.webp";poster.alt=ship.name;
        const FIRE_DX = -0.892;
    const FIRE_DY = 0.452;

    const state = {
      shipIdx: 0,
      mode: 0,
      action: "cruise",
      thrustMode: "cruise",
      backdrop: "space",
      autoCruise: true,
      sfxEnabled: false,
      parallax: 0.58,
      tilt: 0.62,
      coreGlow: 1.00,
      missileDensity: 1.00,
      light: 0.90,
      speed: 0.90,
      pointerX: 0,
      pointerY: 0,
      smoothX: 0,
      smoothY: 0,
      hovering: false,
      recoil: 0,
      actionTime: 0,
      salvoTimer: 0,
      lastSalvoCycle: -1,
      warpStart: 0,
      repairCycle: 0,
    };
    const bgCtx = bgCanvas.getContext("2d");
    const fxCtx = battle ? battle.ctx : fxCanvas.getContext("2d");
    let stageW = 1024, stageH = 576, dpr = 1;

    // 2.5D active VFX entities
    let missiles = [];
    let torpedoes = [];
    let scorchMarks = [];
    let sparks = [];
    let smokePuffs = [];
    let stars = [];
    let escorts = [];

    function initStars() {
      stars = [];
      for (let i = 0; i < 120; i++) {
        stars.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.5 + Math.random() * 1.5,
          a: 0.25 + Math.random() * 0.75,
          hue: Math.random() < 0.25 ? 25 : (Math.random() < 0.5 ? 42 : 0),
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    function initEscorts(ship) {
      escorts = [];
      const count = ship.flagship === 2 ? 7 : (ship.flagship === 1 ? 4 : 0);
      for (let i = 0; i < count; i++) {
        escorts.push({
          ang: (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.4,
          rx: 0.34 + (i % 3) * 0.06,
          ry: 0.22 + (i % 2) * 0.07,
          spd: (0.12 + (i % 3) * 0.045) * (i % 2 === 0 ? 1 : -1),
          size: ship.flagship === 2 ? 2.4 : 3.0,
        });
      }
    }

    const gl = glCanvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false });
    let glProgram = null;
    let glLoc = {};
    const shipTextures = {};

    const VS_SRC = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const FS_SRC = `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uColor;
      uniform sampler2D uMaps;
      uniform vec2 uTilt;
      uniform vec2 uOffset;
      uniform float uParallax;
      uniform float uLight;
      uniform float uCoreGlow;
      uniform float uTime;
      uniform int uMode;
      uniform float uHarden;
      uniform float uRepairScan;
      uniform float uWarpProg;
      uniform float uDamage;

      void main() {
        vec2 uv = vUv - uOffset;

        // Warp stretch & emergence
        if (uWarpProg < 0.999) {
          float w = 1.0 - uWarpProg;
          vec2 dir = normalize(vec2(0.892, -0.452));
          float proj = dot(uv - vec2(0.5), dir);
          uv -= dir * (w * w * 0.36);
          uv += dir * (proj * w * 0.28);
        }

        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.0);
          return;
        }

        vec4 m0 = texture2D(uMaps, uv);
        float h = m0.r;
        vec2 pUv = uv + uTilt * (h - 0.45) * 0.032 * uParallax;
        if (pUv.x < 0.0 || pUv.x > 1.0 || pUv.y < 0.0 || pUv.y > 1.0) {
          gl_FragColor = vec4(0.0);
          return;
        }

        vec4 col = texture2D(uColor, pUv);
        vec4 maps = texture2D(uMaps, pUv);
        float alpha = col.a;
        if (alpha < 0.01) {
          gl_FragColor = vec4(0.0);
          return;
        }

        // Normal from height derivatives
        vec2 texel = vec2(1.0 / 1024.0, 1.0 / 576.0) * 1.6;
        float hL = texture2D(uMaps, pUv - vec2(texel.x, 0.0)).r;
        float hR = texture2D(uMaps, pUv + vec2(texel.x, 0.0)).r;
        float hU = texture2D(uMaps, pUv - vec2(0.0, texel.y)).r;
        float hD = texture2D(uMaps, pUv + vec2(0.0, texel.y)).r;
        vec3 N = normalize(vec3((hL - hR) * 3.4, (hU - hD) * 3.4, 1.0));

        if (uMode == 1) {
          gl_FragColor = vec4(vec3(maps.r), alpha);
          return;
        }
        if (uMode == 2) {
          gl_FragColor = vec4(N * 0.5 + 0.5, alpha);
          return;
        }
        if (uMode == 3) {
          gl_FragColor = vec4(maps.b, maps.g, alpha, 1.0);
          return;
        }

        // Dynamic antique-gold + crimson-rim studio lighting
        vec3 L = normalize(vec3(-0.55 + uTilt.x * 1.4, -0.45 + uTilt.y * 1.2, 0.85));
        vec3 V = normalize(vec3(uTilt.x * 0.6, uTilt.y * 0.6, 1.0));
        vec3 H = normalize(L + V);

        float diff = max(dot(N, L), 0.0);
        float specPow = mix(18.0, 64.0, maps.b);
        float spec = pow(max(dot(N, H), 0.0), specPow) * (0.22 + maps.b * 1.35) * uLight;
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

        // Moving warm golden sheen sweep across antique-gold filigree
        float sweep = exp(-pow((pUv.x * 0.85 + pUv.y * 0.45) - fract(uTime * 0.14) * 1.6 + 0.2, 2.0) * 24.0);
        vec3 goldTint = vec3(1.0, 0.78, 0.36);
        vec3 crimsonRim = vec3(0.95, 0.24, 0.14);

        vec3 base = col.rgb * (0.86 + diff * 0.28);
        base += goldTint * spec * 0.58;
        base += goldTint * sweep * maps.b * 0.42 * uLight;
        base += crimsonRim * fresnel * 0.22 * uLight;

        // Furnace core & molten vents pulse
        float pulse = 0.88 + 0.22 * sin(uTime * 4.2 + pUv.x * 6.0);
        base += vec3(1.0, 0.36, 0.10) * maps.g * pulse * 0.55 * uCoreGlow;

        // Armor Hardening (圣甲硬化): molten gold veins + heated crimson edge sheen
        if (uHarden > 0.01) {
          float grid = abs(sin((pUv.x * 36.0 + pUv.y * 24.0) - uTime * 3.5));
          float seam = smoothstep(0.08, 0.45, length(N.xy)) + maps.b * 0.8;
          vec3 hardenCol = mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.84, 0.35), clamp(maps.b * 1.2 + grid * 0.35, 0.0, 1.0));
          base += hardenCol * (seam * 0.42 + fresnel * 0.65) * uHarden;
        }

        // Battle damage slight char + flicker
        if (uDamage > 0.01) {
          base *= (1.0 - 0.18 * uDamage);
        }

        // Golden Nano-Repair Scan Wave (破甲修甲)
        if (uRepairScan > 0.0) {
          float diag = (1.0 - pUv.x) * 0.78 + pUv.y * 0.32;
          float band = exp(-pow((diag - uRepairScan) * 18.0, 2.0));
          base += vec3(1.0, 0.82, 0.32) * band * 0.95;
        }

        // Warp emergence flash & clip
        if (uWarpProg < 0.999) {
          float edge = smoothstep(0.0, 0.22, uWarpProg);
          float diagW = (1.0 - pUv.x) * 0.72 + pUv.y * 0.35;
          float reveal = smoothstep(diagW - 0.12, diagW + 0.04, uWarpProg * 1.28);
          float seamGlow = exp(-pow((diagW - uWarpProg * 1.22) * 14.0, 2.0));
          base += vec3(1.0, 0.45, 0.18) * seamGlow * 1.4;
          alpha *= reveal * edge;
        }

        gl_FragColor = vec4(base, alpha);
      }
    `;

    function initGL() {
      if (!gl) return;
      function compile(type, src) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      }
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS_SRC));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS_SRC));
      gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      glProgram = prog;

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      ["uColor","uMaps","uTilt","uOffset","uParallax","uLight","uCoreGlow","uTime","uMode","uHarden","uRepairScan","uWarpProg","uDamage"].forEach(k => {
        glLoc[k] = gl.getUniformLocation(prog, k);
      });
      gl.uniform1i(glLoc.uColor, 0);
      gl.uniform1i(glLoc.uMaps, 1);

    }
    function makeTex(img) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return tex;
    }

    // ================= Resize =================
    function resizeAll() {
      const rect = stage.getBoundingClientRect();
      stageW = Math.max(320, Math.round(rect.width));
      stageH = Math.max(180, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      [bgCanvas, glCanvas, fxCanvas].forEach(c => {
        c.width = Math.round(stageW * dpr);
        c.height = Math.round(stageH * dpr);
      });
      if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }

    // ================= VFX Spawners =================
    function spawnMissileSalvo(ship, nowSec) {
      const count = Math.max(2, Math.round(ship.salvoCount * state.missileDensity));
      const cells = ship.vlsCells;
      for (let i = 0; i < count; i++) {
        const cell = cells[i % cells.length];
        const delay = (i / count) * (ship.flagship > 0 ? 0.62 : 0.42) + Math.random() * 0.05;
        const spreadAngle = (Math.random() - 0.5) * (ship.flagship > 0 ? 0.46 : 0.34);
        const targetDist = 0.55 + Math.random() * 0.35;
        const dx = FIRE_DX * Math.cos(spreadAngle) - FIRE_DY * Math.sin(spreadAngle);
        const dy = FIRE_DX * Math.sin(spreadAngle) + FIRE_DY * Math.cos(spreadAngle);

        // High-arc 2.5D vertical launch Bezier control points
        const sx = cell.x + (Math.random() - 0.5) * 0.018;
        const sy = cell.y + (Math.random() - 0.5) * 0.015;
        const popH = 0.09 + Math.random() * 0.11 + (ship.flagship * 0.025);
        const c1x = sx + (Math.random() - 0.5) * 0.06;
        const c1y = sy - popH;
        const ex = sx + dx * targetDist;
        const ey = sy + dy * targetDist;
        const c2x = sx + dx * 0.34 + (Math.random() - 0.5) * 0.08;
        const c2y = sy + dy * 0.22 - popH * 0.55;

        missiles.push({
          start: nowSec + delay,
          dur: 0.72 + Math.random() * 0.32,
          sx, sy, c1x, c1y, c2x, c2y, ex, ey,
          trail: [],
          size: ship.flagship > 0 ? 2.5 : 2.1,
          launched: false,
        });
      }

      // T5 / T6 Flagship slow colossal crimson-fire Siege Torpedo
      if (ship.hasTorpedo) {
        torpedoes.push({
          start: nowSec + 0.32,
          dur: 1.55,
          sx: ship.torpedoOrigin.x,
          sy: ship.torpedoOrigin.y,
          scale: ship.torpedoScale || 1.2,
          launched: false,
        });
      }
      state.recoil = Math.min(1.0, state.recoil + 0.85);
    }

    function triggerArmorImpact(nx, ny) {

      scorchMarks.push({
        x: nx,
        y: ny,
        age: 0,
        maxAge: 3.4,
        r: 14 + Math.random() * 14,
      });
      // Hot metal ricochet sparks
      for (let i = 0; i < 26; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 240;
        sparks.push({
          x: nx * stageW,
          y: ny * stageH,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          life: 0.35 + Math.random() * 0.55,
          age: 0,
          size: 1.2 + Math.random() * 2.2,
          hot: Math.random(),
        });
      }
      state.recoil = Math.min(1.0, state.recoil + 0.45);
    }

    function spawnDamageSparks(ship) {
      const a = ship.armor;
      const rx = a.cx + (Math.random() - 0.5) * a.rx * 1.1;
      const ry = a.cy + (Math.random() - 0.5) * a.ry * 1.0;
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI * 0.8 + Math.random() * Math.PI * 0.6;
        const spd = 40 + Math.random() * 110;
        sparks.push({
          x: rx * stageW,
          y: ry * stageH,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.3 + Math.random() * 0.35,
          age: 0,
          size: 1.4,
          hot: 0.8,
        });
      }
      smokePuffs.push({
        x: rx * stageW,
        y: ry * stageH,
        vx: 18 + Math.random() * 22,
        vy: -14 - Math.random() * 18,
        r: 6 + Math.random() * 10,
        age: 0,
        life: 1.3 + Math.random() * 0.6,
      });
    }

    // ================= Canvas 2D Starfield & FX =================
    function drawBg(t) {
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, stageW, stageH);
      if (state.backdrop !== "space") return;

      const thrustSpd = state.thrustMode === "sprint" ? 1.8 : (state.thrustMode === "idle" ? 0.25 : 0.75);
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        const sx = ((st.x - t * 0.015 * thrustSpd * st.r) % 1 + 1) % 1 * stageW;
        const sy = ((st.y + t * 0.0075 * thrustSpd * st.r) % 1 + 1) % 1 * stageH;
        const tw = 0.6 + 0.4 * Math.sin(t * 2.4 + st.phase);
        bgCtx.fillStyle = st.hue === 0
          ? `rgba(255, 240, 230, ${st.a * tw})`
          : `hsla(${st.hue}, 85%, 72%, ${st.a * tw})`;
        bgCtx.beginPath();
        bgCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
    }

    function cubicBezier(p0, p1, p2, p3, u) {
      const m = 1 - u;
      return m*m*m*p0 + 3*m*m*u*p1 + 3*m*u*u*p2 + u*u*u*p3;
    }

    function drawFx(ship, t, dt, offX, offY, warpProg) {
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (battle) battle.prepare(stageW, stageH); else fxCtx.clearRect(0, 0, stageW, stageH);
      if (state.mode !== 0) return;

      const ox = offX * stageW;
      const oy = offY * stageH;

      // 1. Thruster molten plumes
      const thrustMult = (state.thrustMode === "sprint" ? 1.55 : (state.thrustMode === "idle" ? 0.45 : 1.0)) * state.speed;
      if (warpProg > 0.25 && thrustMult > 0.05) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        for (const nz of ship.nozzles) {
          const nx = nz.x * stageW + ox;
          const ny = nz.y * stageH + oy;
          const flick = 0.86 + 0.22 * Math.sin(t * 26 + nz.x * 40);
          const len = (36 + ship.flagship * 16) * nz.r * thrustMult * flick;
          const rad = (9 + ship.flagship * 4) * nz.r * Math.sqrt(thrustMult);
          const ex = nx - FIRE_DX * len;
          const ey = ny - FIRE_DY * len;

          const g = fxCtx.createLinearGradient(nx, ny, ex, ey);
          g.addColorStop(0, "rgba(255, 242, 195, 0.92)");
          g.addColorStop(0.28, "rgba(255, 118, 28, 0.72)");
          g.addColorStop(0.68, "rgba(195, 28, 18, 0.32)");
          g.addColorStop(1, "rgba(120, 10, 10, 0)");
          fxCtx.strokeStyle = g;
          fxCtx.lineWidth = rad * 1.45;
          fxCtx.lineCap = "round";
          fxCtx.beginPath();
          fxCtx.moveTo(nx, ny);
          fxCtx.lineTo(ex, ey);
          fxCtx.stroke();
        }
        fxCtx.restore();
      }

      // 2. Reliquary Furnace Core & Flagship Halo Pulse
      if (warpProg > 0.45 && state.coreGlow > 0.05) {
        const c = ship.core;
        const cx = c.x * stageW + ox;
        const cy = c.y * stageH + oy;
        const rad = c.r * stageH * (0.92 + 0.14 * Math.sin(t * 3.8));
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        const cg = fxCtx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad * 1.55);
        cg.addColorStop(0, `rgba(255, 235, 175, ${0.42 * state.coreGlow})`);
        cg.addColorStop(0.4, `rgba(255, 92, 24, ${0.30 * state.coreGlow})`);
        cg.addColorStop(1, "rgba(180, 20, 10, 0)");
        fxCtx.fillStyle = cg;
        fxCtx.beginPath();
        fxCtx.arc(cx, cy, rad * 1.55, 0, Math.PI * 2);
        fxCtx.fill();

        // T3 / T5 / T6 captive-star crimson-gold lightning filaments
        if (c.halo) {
          const arcCount = ship.flagship === 2 ? 6 : (ship.flagship === 1 ? 5 : 3);
          for (let i = 0; i < arcCount; i++) {
            const a = t * (0.9 + i * 0.25) + i * (Math.PI * 2 / arcCount);
            const rOut = rad * (1.1 + 0.18 * Math.sin(t * 7 + i * 2.1));
            const mx = cx + Math.cos(a + 0.2) * rOut * 0.55 + Math.sin(t * 19 + i) * 4;
            const my = cy + Math.sin(a + 0.2) * rOut * 0.55 + Math.cos(t * 17 + i) * 4;
            fxCtx.strokeStyle = `rgba(255, 185, 85, ${0.55 * state.coreGlow})`;
            fxCtx.lineWidth = ship.flagship === 2 ? 1.8 : 1.25;
            fxCtx.beginPath();
            fxCtx.moveTo(cx, cy);
            fxCtx.quadraticCurveTo(mx, my, cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
            fxCtx.stroke();
          }
        }
        fxCtx.restore();
      }

      // 3. Flagship Megalophobia Cues (Navigation Beacons + Orbiting Cult Escort Specks)
      if (warpProg > 0.6) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        for (let i = 0; i < ship.beacons.length; i++) {
          const b = ship.beacons[i];
          const blink = Math.pow(0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.7), 4);
          if (blink > 0.12) {
            const bx = b.x * stageW + ox;
            const by = b.y * stageH + oy;
            const bg = fxCtx.createRadialGradient(bx, by, 0, bx, by, 10);
            bg.addColorStop(0, `rgba(255, 220, 140, ${0.85 * blink})`);
            bg.addColorStop(1, "rgba(255, 110, 30, 0)");
            fxCtx.fillStyle = bg;
            fxCtx.beginPath();
            fxCtx.arc(bx, by, 10, 0, Math.PI * 2);
            fxCtx.fill();
          }
        }
        // Orbiting miniature cult escort frigates (T5 / T6 scale reference)
        for (const esc of escorts) {
          esc.ang += esc.spd * dt;
          const ex = (0.50 + Math.cos(esc.ang) * esc.rx) * stageW;
          const ey = (0.49 + Math.sin(esc.ang) * esc.ry) * stageH;
          fxCtx.fillStyle = "rgba(255, 175, 95, 0.85)";
          fxCtx.beginPath();
          fxCtx.arc(ex, ey, esc.size * 0.55, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.strokeStyle = "rgba(255, 95, 35, 0.45)";
          fxCtx.lineWidth = 1.2;
          fxCtx.beginPath();
          fxCtx.moveTo(ex, ey);
          fxCtx.lineTo(ex + Math.sin(esc.ang) * 9 * Math.sign(esc.spd), ey - Math.cos(esc.ang) * 6 * Math.sign(esc.spd));
          fxCtx.stroke();
        }
        fxCtx.restore();
      }

      // 4. Armor Hardening (圣甲硬化) — Floating Molten-Gold Embers & Gothic Heat Halo
      if (state.action === "harden" && warpProg > 0.8) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 18; i++) {
          const p = ((t * 0.35 + i * 0.13) % 1);
          const a = ship.armor;
          const px = (a.cx + Math.sin(i * 4.3 + t) * a.rx * 0.85) * stageW + ox;
          const py = (a.cy + Math.cos(i * 3.1) * a.ry * 0.75) * stageH + oy - p * 42;
          const al = Math.sin(p * Math.PI) * 0.85;
          fxCtx.fillStyle = `rgba(255, 200, 85, ${al})`;
          fxCtx.beginPath();
          fxCtx.arc(px, py, 1.8 + (i % 3) * 0.6, 0, Math.PI * 2);
          fxCtx.fill();
        }
        fxCtx.restore();
      }

      // 5. 2.5D Curved Bezier VLS Missiles
      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      const aliveMissiles = [];
      for (const m of missiles) {
        const age = t - m.start;
        if (age < 0) {
          aliveMissiles.push(m);
          continue;
        }
        if (!m.launched) {
          m.launched = true;

          // VLS launch muzzle flash
          sparks.push({
            x: m.sx * stageW + ox,
            y: m.sy * stageH + oy,
            vx: (Math.random() - 0.5) * 35,
            vy: -45 - Math.random() * 40,
            life: 0.22,
            age: 0,
            size: 2.8,
            hot: 1.0,
          });
        }
        if (battle) { m.ex = (battle.goal.x - ox) / stageW; m.ey = (battle.goal.y - oy) / stageH; }
        const u = age / m.dur;
        if (battle && u >= 1) battle.contact();
        if (u > 1.0) continue;
        // Ease-in acceleration after vertical pop
        const eu = u < 0.25 ? u * 0.75 : 0.1875 + Math.pow((u - 0.25) / 0.75, 1.35) * 0.8125;
        const x = cubicBezier(m.sx, m.c1x, m.c2x, m.ex, eu) * stageW + ox;
        const y = cubicBezier(m.sy, m.c1y, m.c2y, m.ey, eu) * stageH + oy;
        m.trail.push({ x, y });
        if (m.trail.length > 14) m.trail.shift();

        // Draw curved fiery smoke/flame contrail
        if (m.trail.length > 1) {
          for (let j = 1; j < m.trail.length; j++) {
            const frac = j / m.trail.length;
            fxCtx.strokeStyle = `rgba(255, ${Math.round(70 + frac * 145)}, ${Math.round(15 + frac * 65)}, ${frac * 0.78 * (1 - u * 0.35)})`;
            fxCtx.lineWidth = m.size * (0.45 + frac * 1.15);
            fxCtx.beginPath();
            fxCtx.moveTo(m.trail[j - 1].x, m.trail[j - 1].y);
            fxCtx.lineTo(m.trail[j].x, m.trail[j].y);
            fxCtx.stroke();
          }
        }
        // Glowing warhead
        fxCtx.fillStyle = "rgba(255, 248, 210, 0.96)";
        fxCtx.beginPath();
        fxCtx.arc(x, y, m.size * 1.05, 0, Math.PI * 2);
        fxCtx.fill();

        aliveMissiles.push(m);
      }
      missiles = aliveMissiles;

      // 6. T5/T6 Colossal Crimson-Fire Siege Torpedoes
      const aliveTorps = [];
      for (const tp of torpedoes) {
        const age = t - tp.start;
        if (age < 0) {
          aliveTorps.push(tp);
          continue;
        }
        if (!tp.launched) {
          tp.launched = true;

        }
        const u = age / tp.dur;
        if (battle && u >= 1) battle.contact();
        if (u > 1.0) continue;
        const dist = Math.pow(u, 1.45) * 0.78;
        const tx = battle ? tp.sx * stageW + ox + (battle.goal.x - tp.sx * stageW - ox) * dist / .78 : (tp.sx + FIRE_DX * dist) * stageW + ox;
        const ty = battle ? tp.sy * stageH + oy + (battle.goal.y - tp.sy * stageH - oy) * dist / .78 : (tp.sy + FIRE_DY * dist) * stageH + oy;
        const rad = 16 * tp.scale * (0.85 + 0.25 * Math.sin(t * 18));

        // Shockwave launch ring at origin
        if (u < 0.35) {
          const ru = u / 0.35;
          fxCtx.strokeStyle = `rgba(255, 190, 90, ${(1 - ru) * 0.85})`;
          fxCtx.lineWidth = 3 * (1 - ru) + 1;
          fxCtx.beginPath();
          fxCtx.arc(tp.sx * stageW + ox, tp.sy * stageH + oy, 18 + ru * 72 * tp.scale, 0, Math.PI * 2);
          fxCtx.stroke();
        }

        // Fiery comet tail
        const tailX = tx - FIRE_DX * 115 * tp.scale;
        const tailY = ty - FIRE_DY * 115 * tp.scale;
        const tg = fxCtx.createLinearGradient(tx, ty, tailX, tailY);
        tg.addColorStop(0, "rgba(255, 240, 180, 0.95)");
        tg.addColorStop(0.3, "rgba(255, 95, 22, 0.78)");
        tg.addColorStop(1, "rgba(180, 15, 15, 0)");
        fxCtx.strokeStyle = tg;
        fxCtx.lineWidth = rad * 1.15;
        fxCtx.lineCap = "round";
        fxCtx.beginPath();
        fxCtx.moveTo(tx, ty);
        fxCtx.lineTo(tailX, tailY);
        fxCtx.stroke();

        // Blazing star-torpedo core
        const orb = fxCtx.createRadialGradient(tx, ty, 2, tx, ty, rad * 1.7);
        orb.addColorStop(0, "rgba(255, 252, 230, 1)");
        orb.addColorStop(0.38, "rgba(255, 130, 32, 0.9)");
        orb.addColorStop(1, "rgba(220, 20, 20, 0)");
        fxCtx.fillStyle = orb;
        fxCtx.beginPath();
        fxCtx.arc(tx, ty, rad * 1.7, 0, Math.PI * 2);
        fxCtx.fill();

        aliveTorps.push(tp);
      }
      torpedoes = aliveTorps;
      fxCtx.restore();

      // 7. Localized Heavy-Armor Cooling Molten Scorch Marks (NO Blue Shield!)
      const aliveScorch = [];
      for (const sc of scorchMarks) {
        sc.age += dt;
        if (sc.age > sc.maxAge) continue;
        const k = 1 - sc.age / sc.maxAge;
        const sx = sc.x * stageW + ox;
        const sy = sc.y * stageH + oy;

        // Initial impact flash ring
        if (sc.age < 0.22) {
          const ru = sc.age / 0.22;
          fxCtx.save();
          fxCtx.globalCompositeOperation = "lighter";
          fxCtx.strokeStyle = `rgba(255, 215, 120, ${(1 - ru) * 0.9})`;
          fxCtx.lineWidth = 2.5;
          fxCtx.beginPath();
          fxCtx.arc(sx, sy, sc.r * (0.4 + ru * 2.1), 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
        }

        // Cooling red-hot molten crater
        fxCtx.save();
        const sg = fxCtx.createRadialGradient(sx, sy, 1, sx, sy, sc.r);
        sg.addColorStop(0, `rgba(255, ${Math.round(80 + k * 155)}, ${Math.round(20 + k * 85)}, ${Math.min(1, k * 1.3)})`);
        sg.addColorStop(0.45, `rgba(185, 32, 14, ${k * 0.85})`);
        sg.addColorStop(0.78, `rgba(30, 10, 10, ${k * 0.55})`);
        sg.addColorStop(1, "rgba(0,0,0,0)");
        fxCtx.fillStyle = sg;
        fxCtx.beginPath();
        fxCtx.arc(sx, sy, sc.r, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();

        aliveScorch.push(sc);
      }
      scorchMarks = aliveScorch;

      // 8. Dark Smoke Puffs (Repair/Damage State)
      const aliveSmoke = [];
      for (const sm of smokePuffs) {
        sm.age += dt;
        if (sm.age > sm.life) continue;
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        const k = 1 - sm.age / sm.life;
        fxCtx.fillStyle = `rgba(28, 18, 20, ${k * 0.42})`;
        fxCtx.beginPath();
        fxCtx.arc(sm.x, sm.y, sm.r * (1 + sm.age * 0.7), 0, Math.PI * 2);
        fxCtx.fill();
        aliveSmoke.push(sm);
      }
      smokePuffs = aliveSmoke;

      // 9. Hot Metal Ricochet Sparks
      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      const aliveSparks = [];
      for (const sp of sparks) {
        sp.age += dt;
        if (sp.age > sp.life) continue;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.96;
        sp.vy *= 0.96;
        const k = 1 - sp.age / sp.life;
        fxCtx.strokeStyle = sp.hot > 0.5
          ? `rgba(255, 228, 140, ${k})`
          : `rgba(255, 115, 36, ${k})`;
        fxCtx.lineWidth = sp.size;
        fxCtx.beginPath();
        fxCtx.moveTo(sp.x, sp.y);
        fxCtx.lineTo(sp.x - sp.vx * 0.035, sp.y - sp.vy * 0.035);
        fxCtx.stroke();
        aliveSparks.push(sp);
      }
      sparks = aliveSparks;
      fxCtx.restore();

      // 10. Crimson-Gold Rift Warp-In Portal
      if (state.action === "warp" && warpProg < 0.95) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        const rx = stageW * 0.72;
        const ry = stageH * 0.34;
        const open = Math.sin(Math.min(1, warpProg * 1.1) * Math.PI);
        const radX = (75 + ship.flagship * 35) * open;
        const radY = (165 + ship.flagship * 48) * open;

        fxCtx.translate(rx, ry);
        fxCtx.rotate(-0.46);
        const rg = fxCtx.createRadialGradient(0, 0, 4, 0, 0, radY);
        rg.addColorStop(0, `rgba(255, 230, 150, ${0.85 * open})`);
        rg.addColorStop(0.35, `rgba(220, 38, 38, ${0.62 * open})`);
        rg.addColorStop(1, "rgba(120, 10, 20, 0)");
        fxCtx.fillStyle = rg;
        fxCtx.beginPath();
        fxCtx.ellipse(0, 0, radX * 1.2, radY, 0, 0, Math.PI * 2);
        fxCtx.fill();

        fxCtx.strokeStyle = `rgba(255, 200, 90, ${0.85 * open})`;
        fxCtx.lineWidth = 2.5;
        fxCtx.beginPath();
        fxCtx.ellipse(0, 0, radX, radY * 0.88, 0, 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.restore();
      }
    }
    let lastTime = performance.now() * 0.001;
    function frame() {
      const now = performance.now() * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, now - lastTime));
      lastTime = now;

      const ship = SHIPS[state.shipIdx];
      state.actionTime += dt;
      if(state.actionTime>0.42)state.action="cruise";
      // Smooth pointer / auto-cruise tilt
      let tx = state.hovering ? state.pointerX : 0;
      let ty = state.hovering ? state.pointerY : 0;
      if (state.autoCruise && !state.hovering) {
        tx = Math.sin(now * 0.65 * ship.bobFreq) * 0.55;
        ty = Math.cos(now * 0.52 * ship.bobFreq) * 0.35;
      }
      const damp = ship.flagship === 2 ? 2.2 : (ship.flagship === 1 ? 3.2 : 5.5);
      state.smoothX += (tx - state.smoothX) * Math.min(1, dt * damp);
      state.smoothY += (ty - state.smoothY) * Math.min(1, dt * damp);

      const tiltX = state.smoothX * state.tilt;
      const tiltY = state.smoothY * state.tilt;
      // Recoil decay & gentle floating bob
      state.recoil *= Math.pow(0.05, dt);
      const bobY = Math.sin(now * 1.6 * ship.bobFreq) * 0.0085 * ship.bobAmp;
      const offX = -FIRE_DX * state.recoil * ship.recoilScale;
      const offY = bobY - FIRE_DY * state.recoil * ship.recoilScale;

      let warpProg = 1.0;
      if (state.action === "warp") {
        const wt = (now - state.warpStart) % 3.6;
        warpProg = Math.min(1.0, wt / 1.45);
      }

      const hardenVal = state.action === "harden" ? (0.72 + 0.28 * Math.sin(now * 4.5)) : 0.0;
      const repairScan = state.action === "repair" ? ((now * 0.55) % 1.35) - 0.15 : -1.0;
      const damageVal = damage;

      // Render Background
      if (!battle) drawBg(now);

      // Render WebGL Ship
      const texObj = shipTextures[ship.id];
      if (gl && glProgram && texObj && texObj.ready) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(glProgram);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texObj.color);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, texObj.maps);
        gl.uniform2f(glLoc.uTilt, tiltX, tiltY);
        gl.uniform2f(glLoc.uOffset, offX, offY);
        gl.uniform1f(glLoc.uParallax, state.parallax);
        gl.uniform1f(glLoc.uLight, state.light);
        gl.uniform1f(glLoc.uCoreGlow, state.coreGlow);
        gl.uniform1f(glLoc.uTime, now);
        gl.uniform1i(glLoc.uMode, state.mode);
        gl.uniform1f(glLoc.uHarden, hardenVal);
        gl.uniform1f(glLoc.uRepairScan, repairScan);
        gl.uniform1f(glLoc.uWarpProg, warpProg);
        gl.uniform1f(glLoc.uDamage, damageVal);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // Render 2D FX Overlay
      drawFx(ship, now, dt, offX, offY, warpProg);

    }

    let raf=0,dead=false,active=true,ready=false,damage=0;
    function fallback(){
      ready=false;cancelAnimationFrame(raf);poster.hidden=false;
      for(const c of [bgCanvas,glCanvas,fxCanvas])c.hidden=true;
    }
    function run(){
      if(!active||dead||!ready)return;
      try{frame();raf=requestAnimationFrame(run)}catch(err){console.warn(err);fallback()}
    }
    const observer=window.ResizeObserver?new ResizeObserver(resizeAll):null;
    observer?.observe(stage);
    glCanvas.addEventListener("webglcontextlost",fallback);
    if(gl)Promise.all(["color","maps"].map(k=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=ship.base+k+".webp";
    }))).then(([color,maps])=>{
      if(dead)return;
      initStars();initEscorts(ship);initGL();resizeAll();
      shipTextures[ship.id]={color:makeTex(color),maps:makeTex(maps),ready:true};
      if(gl.getError()!==gl.NO_ERROR)return fallback();
      ready=true;
      if(active){poster.hidden=true;raf=requestAnimationFrame(run)}
    }).catch(fallback);
    return {
      setActive(on){
        if(active===on)return;
        active=on;cancelAnimationFrame(raf);
        if(active&&ready&&!dead){poster.hidden=true;raf=requestAnimationFrame(run)}
      },
      reset(){
        missiles=[];torpedoes=[];scorchMarks=[];sparks=[];smokePuffs=[];
        state.recoil=0;state.action="cruise";damage=0;
      },
      armor(ratio){damage=.85*(1-Math.max(0,Math.min(1,ratio)))},
      fire(){if(ready)spawnMissileSalvo(ship,performance.now()/1000)},
      hit(){
        if(!ready)return;
        state.action="harden";state.actionTime=0;
        const a=ship.armor;
        triggerArmorImpact(a.cx+(Math.random()-.5)*a.rx,a.cy+(Math.random()-.5)*a.ry);
        if(damage>.5)spawnDamageSparks(ship);
      },
      destroy(){dead=true;cancelAnimationFrame(raf);observer?.disconnect();stage.replaceChildren();gl?.getExtension("WEBGL_lose_context")?.loseContext()}
    }
}
UI.BloodFx={mount, nameOf: tier => fleet[tier - 1]?.name || ""};
})(window.NSK.UI);
