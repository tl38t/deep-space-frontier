(function(UI){
"use strict";
const fleet=[
  {
    "id": "t1",
    "tier": "T1",
    "name": "幽镰级",
    "role": "轻型突击无人机",
    "slug": "drone_t1_frigate",
    "flagship": 0,
    "attackStyle": "sniper_rail",
    "bobAmp": 1.12,
    "bobFreq": 1.32,
    "cycle": 1.45,
    "burstRounds": 1,
    "burstGap": 0.15,
    "recoilScale": 0.016,
    "core": {
      "x": 0.525,
      "y": 0.505,
      "r": 0.045,
      "singularity": false
    },
    "tethers": [],
    "mainGuns": [
      {
        "x": 0.148,
        "y": 0.855,
        "caliber": 1.2,
        "dx": -0.871,
        "dy": 0.491
      }
    ],
    "auxGuns": [],
    "beacons": [
      {
        "x": 0.61,
        "y": 0.35
      },
      {
        "x": 0.3,
        "y": 0.24
      }
    ],
    "nozzles": [
      {
        "x": 0.815,
        "y": 0.145,
        "r": 0.85
      },
      {
        "x": 0.892,
        "y": 0.215,
        "r": 0.95
      }
    ],
    "hull": {
      "cx": 0.5,
      "cy": 0.48,
      "rx": 0.32,
      "ry": 0.22
    },
    "base": "assets/ships/fx/sansha-t1/"
  },
  {
    "id": "t2",
    "tier": "T2",
    "name": "蛛网级",
    "role": "速射驱逐无人机",
    "slug": "drone_t2_destroyer",
    "flagship": 0,
    "attackStyle": "rotary_burst",
    "bobAmp": 0.96,
    "bobFreq": 1.15,
    "cycle": 1.35,
    "burstRounds": 3,
    "burstGap": 0.11,
    "recoilScale": 0.011,
    "core": {
      "x": 0.57,
      "y": 0.33,
      "r": 0.055,
      "singularity": false
    },
    "tethers": [],
    "mainGuns": [
      {
        "x": 0.168,
        "y": 0.578,
        "caliber": 0.78,
        "dx": -0.851,
        "dy": 0.525
      },
      {
        "x": 0.242,
        "y": 0.708,
        "caliber": 0.88,
        "dx": -0.851,
        "dy": 0.525
      },
      {
        "x": 0.292,
        "y": 0.775,
        "caliber": 0.88,
        "dx": -0.851,
        "dy": 0.525
      },
      {
        "x": 0.415,
        "y": 0.848,
        "caliber": 0.78,
        "dx": -0.851,
        "dy": 0.525
      }
    ],
    "auxGuns": [],
    "beacons": [
      {
        "x": 0.57,
        "y": 0.33
      },
      {
        "x": 0.34,
        "y": 0.32
      },
      {
        "x": 0.62,
        "y": 0.62
      }
    ],
    "nozzles": [
      {
        "x": 0.775,
        "y": 0.145,
        "r": 0.75
      },
      {
        "x": 0.825,
        "y": 0.265,
        "r": 0.95
      }
    ],
    "hull": {
      "cx": 0.52,
      "cy": 0.48,
      "rx": 0.32,
      "ry": 0.25
    },
    "base": "assets/ships/fx/sansha-t2/"
  },
  {
    "id": "t3",
    "tier": "T3",
    "name": "尖碑级",
    "role": "主力巡洋无人机",
    "slug": "drone_t3_cruiser",
    "flagship": 0,
    "attackStyle": "twin_pods",
    "bobAmp": 0.82,
    "bobFreq": 0.95,
    "cycle": 1.85,
    "burstRounds": 2,
    "burstGap": 0.22,
    "recoilScale": 0.012,
    "core": {
      "x": 0.54,
      "y": 0.38,
      "r": 0.068,
      "singularity": false
    },
    "tethers": [
      {
        "a": {
          "x": 0.4,
          "y": 0.3
        },
        "b": {
          "x": 0.47,
          "y": 0.37
        }
      },
      {
        "a": {
          "x": 0.63,
          "y": 0.5
        },
        "b": {
          "x": 0.71,
          "y": 0.57
        }
      }
    ],
    "mainGuns": [
      {
        "x": 0.118,
        "y": 0.488,
        "caliber": 1.05
      },
      {
        "x": 0.505,
        "y": 0.838,
        "caliber": 1.05
      },
      {
        "x": 0.118,
        "y": 0.558,
        "caliber": 1.05
      },
      {
        "x": 0.505,
        "y": 0.915,
        "caliber": 1.05
      }
    ],
    "auxGuns": [],
    "beacons": [
      {
        "x": 0.68,
        "y": 0.16
      },
      {
        "x": 0.4,
        "y": 0.31
      },
      {
        "x": 0.74,
        "y": 0.56
      }
    ],
    "nozzles": [
      {
        "x": 0.765,
        "y": 0.135,
        "r": 0.92
      },
      {
        "x": 0.815,
        "y": 0.215,
        "r": 1.08
      },
      {
        "x": 0.845,
        "y": 0.295,
        "r": 0.88
      }
    ],
    "hull": {
      "cx": 0.5,
      "cy": 0.5,
      "rx": 0.34,
      "ry": 0.28
    },
    "base": "assets/ships/fx/sansha-t3/"
  },
  {
    "id": "t4",
    "tier": "T4",
    "name": "断界级",
    "role": "重装火炮战巡无人机",
    "slug": "drone_t4_battlecruiser",
    "flagship": 0,
    "attackStyle": "quad_ripple",
    "bobAmp": 0.65,
    "bobFreq": 0.78,
    "cycle": 2.15,
    "burstRounds": 1,
    "burstGap": 0.14,
    "recoilScale": 0.013,
    "core": {
      "x": 0.5,
      "y": 0.38,
      "r": 0.056,
      "singularity": false
    },
    "tethers": [],
    "mainGuns": [
      {
        "x": 0.172,
        "y": 0.71,
        "caliber": 1.25
      },
      {
        "x": 0.22,
        "y": 0.748,
        "caliber": 1.25
      },
      {
        "x": 0.175,
        "y": 0.785,
        "caliber": 1.25
      },
      {
        "x": 0.225,
        "y": 0.83,
        "caliber": 1.25
      }
    ],
    "auxGuns": [],
    "beacons": [
      {
        "x": 0.36,
        "y": 0.25
      },
      {
        "x": 0.66,
        "y": 0.52
      },
      {
        "x": 0.74,
        "y": 0.14
      }
    ],
    "nozzles": [
      {
        "x": 0.765,
        "y": 0.155,
        "r": 1.08
      },
      {
        "x": 0.815,
        "y": 0.225,
        "r": 1.22
      }
    ],
    "hull": {
      "cx": 0.52,
      "cy": 0.5,
      "rx": 0.34,
      "ry": 0.26
    },
    "base": "assets/ships/fx/sansha-t4/"
  },
  {
    "id": "t5",
    "tier": "T5",
    "name": "冥冢级",
    "role": "战列旗舰无人机",
    "slug": "drone_t5_dreadnought_flagship",
    "flagship": 1,
    "attackStyle": "planetary_twin",
    "bobAmp": 0.38,
    "bobFreq": 0.45,
    "cycle": 2.75,
    "burstRounds": 1,
    "burstGap": 0.16,
    "recoilScale": 0.008,
    "core": {
      "x": 0.455,
      "y": 0.535,
      "r": 0.082,
      "singularity": false
    },
    "tethers": [],
    "mainGuns": [
      {
        "x": 0.082,
        "y": 0.865,
        "caliber": 1.75
      },
      {
        "x": 0.132,
        "y": 0.93,
        "caliber": 1.75
      }
    ],
    "auxGuns": [
      {
        "x": 0.08,
        "y": 0.365,
        "caliber": 0.68,
        "dx": -0.985,
        "dy": -0.17
      },
      {
        "x": 0.205,
        "y": 0.168,
        "caliber": 0.68,
        "dx": -0.84,
        "dy": -0.542
      },
      {
        "x": 0.415,
        "y": 0.068,
        "caliber": 0.68,
        "dx": -0.358,
        "dy": -0.934
      },
      {
        "x": 0.916,
        "y": 0.532,
        "caliber": 0.68,
        "dx": 0.974,
        "dy": 0.225
      },
      {
        "x": 0.822,
        "y": 0.748,
        "caliber": 0.68,
        "dx": 0.828,
        "dy": 0.56
      },
      {
        "x": 0.635,
        "y": 0.885,
        "caliber": 0.68,
        "dx": 0.46,
        "dy": 0.888
      }
    ],
    "beacons": [
      {
        "x": 0.45,
        "y": 0.53
      },
      {
        "x": 0.16,
        "y": 0.56
      },
      {
        "x": 0.75,
        "y": 0.75
      },
      {
        "x": 0.76,
        "y": 0.12
      }
    ],
    "nozzles": [
      {
        "x": 0.795,
        "y": 0.115,
        "r": 1.3
      },
      {
        "x": 0.915,
        "y": 0.225,
        "r": 1.42
      }
    ],
    "hull": {
      "cx": 0.49,
      "cy": 0.5,
      "rx": 0.38,
      "ry": 0.34
    },
    "base": "assets/ships/fx/sansha-t5/"
  },
  {
    "id": "t6",
    "tier": "T6",
    "name": "永寂级",
    "role": "终极泰坦无人机",
    "slug": "drone_t6_titan_flagship",
    "flagship": 2,
    "attackStyle": "apex_monolith",
    "bobAmp": 0.25,
    "bobFreq": 0.34,
    "cycle": 3.2,
    "burstRounds": 1,
    "burstGap": 0.18,
    "recoilScale": 0.005,
    "core": {
      "x": 0.578,
      "y": 0.425,
      "r": 0.115,
      "singularity": true
    },
    "tethers": [
      {
        "a": {
          "x": 0.28,
          "y": 0.37
        },
        "b": {
          "x": 0.35,
          "y": 0.42
        }
      },
      {
        "a": {
          "x": 0.43,
          "y": 0.24
        },
        "b": {
          "x": 0.48,
          "y": 0.29
        }
      },
      {
        "a": {
          "x": 0.66,
          "y": 0.76
        },
        "b": {
          "x": 0.72,
          "y": 0.82
        }
      },
      {
        "a": {
          "x": 0.8,
          "y": 0.62
        },
        "b": {
          "x": 0.86,
          "y": 0.68
        }
      }
    ],
    "mainGuns": [
      {
        "x": 0.118,
        "y": 0.455,
        "caliber": 1.5
      },
      {
        "x": 0.598,
        "y": 0.935,
        "caliber": 1.5
      },
      {
        "x": 0.325,
        "y": 0.295,
        "caliber": 1.35
      },
      {
        "x": 0.812,
        "y": 0.765,
        "caliber": 1.35
      },
      {
        "x": 0.068,
        "y": 0.865,
        "caliber": 1.85
      },
      {
        "x": 0.125,
        "y": 0.945,
        "caliber": 1.85
      }
    ],
    "auxGuns": [
      {
        "x": 0.22,
        "y": 0.68,
        "caliber": 0.6
      },
      {
        "x": 0.28,
        "y": 0.61,
        "caliber": 0.6
      },
      {
        "x": 0.38,
        "y": 0.75,
        "caliber": 0.6
      },
      {
        "x": 0.44,
        "y": 0.68,
        "caliber": 0.6
      }
    ],
    "beacons": [
      {
        "x": 0.578,
        "y": 0.425
      },
      {
        "x": 0.57,
        "y": 0.12
      },
      {
        "x": 0.26,
        "y": 0.22
      },
      {
        "x": 0.74,
        "y": 0.64
      },
      {
        "x": 0.9,
        "y": 0.48
      }
    ],
    "nozzles": [
      {
        "x": 0.895,
        "y": 0.175,
        "r": 1.32
      },
      {
        "x": 0.932,
        "y": 0.245,
        "r": 1.48
      },
      {
        "x": 0.922,
        "y": 0.335,
        "r": 1.25
      }
    ],
    "hull": {
      "cx": 0.52,
      "cy": 0.5,
      "rx": 0.38,
      "ry": 0.34
    },
    "base": "assets/ships/fx/sansha-t6/"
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
    const FIRE_ANG = Math.atan2(FIRE_DY, FIRE_DX);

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
      gaussGlow: 1.00,
      cannonPower: 1.00,
      light: 0.90,
      speed: 0.90,
      pointerX: 0,
      pointerY: 0,
      smoothX: 0,
      smoothY: 0,
      hovering: false,
      recoil: 0,
      actionTime: 0,
      lastSalvoCycle: -1,
      phaseStart: 0,
    };
    const bgCtx = bgCanvas.getContext("2d");
    const fxCtx = battle ? battle.ctx : fxCanvas.getContext("2d");
    let stageW = 1024, stageH = 576, dpr = 1;

    // Kinetic Artillery & Living-Metal VFX pools
    let slugs = [];
    let muzzleBlasts = [];
    let healScars = [];
    let sparks = [];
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
          hue: Math.random() < 0.35 ? 148 : 0,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    function initEscorts(ship) {
      escorts = [];
      const count = ship.flagship === 2 ? 8 : (ship.flagship === 1 ? 5 : 0);
      for (let i = 0; i < count; i++) {
        escorts.push({
          ang: (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.4,
          rx: 0.35 + (i % 3) * 0.055,
          ry: 0.23 + (i % 2) * 0.07,
          spd: (0.12 + (i % 3) * 0.045) * (i % 2 === 0 ? 1 : -1),
          size: ship.flagship === 2 ? 2.4 : 2.9,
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
      uniform float uGaussGlow;
      uniform float uTime;
      uniform int uMode;
      uniform float uOverdrive;
      uniform float uRegenScan;
      uniform float uPhaseProg;

      void main() {
        vec2 uv = vUv - uOffset;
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

        vec2 texel = vec2(1.0 / 1024.0, 1.0 / 576.0) * 1.6;
        float hL = texture2D(uMaps, pUv - vec2(texel.x, 0.0)).r;
        float hR = texture2D(uMaps, pUv + vec2(texel.x, 0.0)).r;
        float hU = texture2D(uMaps, pUv - vec2(0.0, texel.y)).r;
        float hD = texture2D(uMaps, pUv + vec2(0.0, texel.y)).r;
        vec3 N = normalize(vec3((hL - hR) * 3.6, (hU - hD) * 3.6, 1.0));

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

        // Cold alien obsidian specular + subtle emerald rim lighting
        vec3 L = normalize(vec3(-0.55 + uTilt.x * 1.4, -0.45 + uTilt.y * 1.2, 0.85));
        vec3 V = normalize(vec3(uTilt.x * 0.6, uTilt.y * 0.6, 1.0));
        vec3 H = normalize(L + V);

        float diff = max(dot(N, L), 0.0);
        float specPow = mix(20.0, 72.0, maps.b);
        float spec = pow(max(dot(N, H), 0.0), specPow) * (0.24 + maps.b * 1.35) * uLight;
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

        float sweep = exp(-pow((pUv.x * 0.85 + pUv.y * 0.45) - fract(uTime * 0.13) * 1.6 + 0.2, 2.0) * 26.0);
        vec3 coolMetal = vec3(0.75, 0.96, 0.86);
        vec3 gaussGreen = vec3(0.12, 1.0, 0.52);

        vec3 base = col.rgb * (0.86 + diff * 0.30);
        base += coolMetal * spec * 0.52;
        base += coolMetal * sweep * maps.b * 0.32 * uLight;
        base += gaussGreen * fresnel * 0.24 * uLight;

        // Gauss emerald conduit pulse
        float pulse = 0.84 + 0.26 * sin(uTime * 4.5 + pUv.x * 7.5 - pUv.y * 4.0);
        base += gaussGreen * maps.g * pulse * 0.68 * uGaussGlow;

        // Living-Metal Structural Overdrive (结构超频)
        if (uOverdrive > 0.01) {
          float hexGrid = abs(sin(pUv.x * 46.0 + uTime * 2.5) * sin(pUv.y * 32.0 - uTime * 2.0));
          float edge = smoothstep(0.08, 0.42, length(N.xy));
          base += gaussGreen * (edge * 0.45 + hexGrid * 0.22 + fresnel * 0.72) * uOverdrive;
        }

        // Living-Metal Molecular Self-Regeneration Scan Wave (活体自愈)
        if (uRegenScan > 0.0) {
          float diag = (1.0 - pUv.x) * 0.78 + pUv.y * 0.32;
          float band = exp(-pow((diag - uRegenScan) * 20.0, 2.0));
          float lattice = step(0.84, fract(pUv.x * 42.0)) + step(0.84, fract(pUv.y * 28.0));
          base += vec3(0.20, 1.0, 0.62) * band * (0.85 + lattice * 0.55);
        }

        // Necron Phase-Grid Materialization (相位跃迁)
        if (uPhaseProg < 0.999) {
          float scan = 1.0 - pUv.y * 0.78 - pUv.x * 0.22;
          float reveal = smoothstep(scan - 0.08, scan + 0.02, uPhaseProg * 1.15);
          float seam = exp(-pow((scan - uPhaseProg * 1.10) * 24.0, 2.0));
          float vGrid = step(0.82, fract(pUv.x * 64.0)) + step(0.82, fract(pUv.y * 36.0));
          base = mix(vec3(0.15, 1.0, 0.55) * (0.6 + vGrid * 0.6), base, smoothstep(0.15, 0.85, reveal));
          base += vec3(0.35, 1.0, 0.68) * seam * 1.8;
          alpha *= reveal;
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

      ["uColor","uMaps","uTilt","uOffset","uParallax","uLight","uGaussGlow","uTime","uMode","uOverdrive","uRegenScan","uPhaseProg"].forEach(k => {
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

    // ================= Kinetic Gauss Artillery Spawners =================
    function queueSlug(gun, fireAt, powerScale) {
      const cal = gun.caliber * powerScale;
      const jitter = (Math.random() - 0.5) * 0.018;
      const baseAng = (gun.dx !== undefined && gun.dy !== undefined) ? Math.atan2(gun.dy, gun.dx) : FIRE_ANG;
      const ang = baseAng + jitter;
      slugs.push({
        start: fireAt,
        dur: 0.34 + (cal > 1.3 ? 0.10 : 0.0),
        sx: gun.x,
        sy: gun.y,
        dx: Math.cos(ang),
        dy: Math.sin(ang),
        ang,
        caliber: cal,
        speed: (cal > 1.3 ? 1950 : 2300),
        fired: false,
      });
    }

    function spawnArtillerySalvo(ship, nowSec) {
      const pwr = state.cannonPower;
      // Auxiliary broadside turrets fire first on T5/T6
      if (ship.auxGuns && ship.auxGuns.length > 0) {
        ship.auxGuns.forEach((g, idx) => {
          queueSlug(g, nowSec + idx * 0.075, pwr);
          queueSlug(g, nowSec + idx * 0.075 + 0.38, pwr);
        });
      }

      // Main railguns
      const mainBaseDelay = (ship.auxGuns && ship.auxGuns.length > 0) ? 0.30 : 0.02;
      for (let r = 0; r < ship.burstRounds; r++) {
        ship.mainGuns.forEach((g, idx) => {
          let d = mainBaseDelay + r * (ship.burstGap * ship.mainGuns.length * 0.55);
          if (ship.attackStyle === "twin_pods") {
            d += Math.floor(idx / 2) * ship.burstGap + (idx % 2) * 0.03;
          } else if (ship.attackStyle === "apex_monolith") {
            // Pair floating pylons then fire bow apex twins
            d += Math.floor(idx / 2) * 0.22 + (idx % 2) * 0.04;
          } else {
            d += idx * ship.burstGap;
          }
          queueSlug(g, nowSec + d, pwr);
        });
      }
    }

    function triggerHullImpact(nx, ny) {

      healScars.push({
        x: nx,
        y: ny,
        age: 0,
        maxAge: 3.0,
        r: 16 + Math.random() * 14,
      });
      for (let i = 0; i < 22; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 240;
        sparks.push({
          x: nx * stageW,
          y: ny * stageH,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          life: 0.30 + Math.random() * 0.45,
          age: 0,
          size: 1.2 + Math.random() * 1.8,
          isGreen: Math.random() < 0.72,
        });
      }
      state.recoil = Math.min(1.0, state.recoil + 0.35);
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
          ? `rgba(225, 255, 240, ${st.a * tw})`
          : `hsla(${st.hue}, 85%, 70%, ${st.a * tw})`;
        bgCtx.beginPath();
        bgCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
        bgCtx.fill();
      }
    }

    function drawLightningArc(ctx, x1, y1, x2, y2, t, seed, width) {
      const steps = 6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let i = 1; i < steps; i++) {
        const u = i / steps;
        const jitter = Math.sin(t * 24 + seed * 7 + i * 3.1) * 6;
        const px = x1 + (x2 - x1) * u - (y2 - y1) * 0.06 * Math.sin(t * 18 + i + seed) + jitter * 0.4;
        const py = y1 + (y2 - y1) * u + (x2 - x1) * 0.06 * Math.cos(t * 19 + i + seed) + jitter * 0.4;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = "rgba(80, 255, 165, 0.82)";
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.strokeStyle = "rgba(225, 255, 240, 0.9)";
      ctx.lineWidth = width * 0.45;
      ctx.stroke();
    }

    function drawFx(ship, t, dt, offX, offY, phaseProg) {
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (battle) battle.prepare(stageW, stageH); else fxCtx.clearRect(0, 0, stageW, stageH);
      if (state.mode !== 0) return;

      const ox = offX * stageW;
      const oy = offY * stageH;

      // 1. Emerald Ion Thruster Cones
      const thrustMult = (state.thrustMode === "sprint" ? 1.55 : (state.thrustMode === "idle" ? 0.45 : 1.0)) * state.speed;
      if (phaseProg > 0.35 && thrustMult > 0.05) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        for (const nz of ship.nozzles) {
          const nx = nz.x * stageW + ox;
          const ny = nz.y * stageH + oy;
          const flick = 0.88 + 0.20 * Math.sin(t * 28 + nz.x * 40);
          const len = (32 + ship.flagship * 14) * nz.r * thrustMult * flick;
          const rad = (7 + ship.flagship * 3) * nz.r * Math.sqrt(thrustMult);
          const ex = nx - FIRE_DX * len;
          const ey = ny - FIRE_DY * len;
          const px = -FIRE_DY * rad * 0.55;
          const py = FIRE_DX * rad * 0.55;

          const g = fxCtx.createLinearGradient(nx, ny, ex, ey);
          g.addColorStop(0, "rgba(220, 255, 238, 0.92)");
          g.addColorStop(0.32, "rgba(34, 235, 130, 0.68)");
          g.addColorStop(0.75, "rgba(10, 150, 82, 0.25)");
          g.addColorStop(1, "rgba(5, 80, 45, 0)");
          fxCtx.fillStyle = g;
          fxCtx.beginPath();
          fxCtx.moveTo(nx + px, ny + py);
          fxCtx.lineTo(ex, ey);
          fxCtx.lineTo(nx - px, ny - py);
          fxCtx.closePath();
          fxCtx.fill();
        }
        fxCtx.restore();
      }

      // 2. Floating Pylon Gauss Energy Tethers (T3 & T6) + Core Singularity Pulse
      if (phaseProg > 0.5 && state.gaussGlow > 0.05) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        for (let i = 0; i < ship.tethers.length; i++) {
          const th = ship.tethers[i];
          drawLightningArc(
            fxCtx,
            th.a.x * stageW + ox, th.a.y * stageH + oy,
            th.b.x * stageW + ox, th.b.y * stageH + oy,
            t, i + 1, 1.8 * state.gaussGlow
          );
        }

        const c = ship.core;
        const cx = c.x * stageW + ox;
        const cy = c.y * stageH + oy;
        const rad = c.r * stageH * (0.90 + 0.16 * Math.sin(t * 4.2));
        const cg = fxCtx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad * 1.45);
        cg.addColorStop(0, `rgba(220, 255, 238, ${0.40 * state.gaussGlow})`);
        cg.addColorStop(0.4, `rgba(22, 235, 128, ${0.28 * state.gaussGlow})`);
        cg.addColorStop(1, "rgba(5, 100, 55, 0)");
        fxCtx.fillStyle = cg;
        fxCtx.beginPath();
        fxCtx.arc(cx, cy, rad * 1.45, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();
      }

      // 3. Flagship Megalophobia Cues (Emerald Sensor Beacons + Orbiting Scarab Escorts)
      if (phaseProg > 0.6) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        for (let i = 0; i < ship.beacons.length; i++) {
          const b = ship.beacons[i];
          const blink = Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + i * 1.9), 4);
          if (blink > 0.12) {
            const bx = b.x * stageW + ox;
            const by = b.y * stageH + oy;
            const bg = fxCtx.createRadialGradient(bx, by, 0, bx, by, 9);
            bg.addColorStop(0, `rgba(180, 255, 215, ${0.85 * blink})`);
            bg.addColorStop(1, "rgba(16, 185, 129, 0)");
            fxCtx.fillStyle = bg;
            fxCtx.beginPath();
            fxCtx.arc(bx, by, 9, 0, Math.PI * 2);
            fxCtx.fill();
          }
        }
        for (const esc of escorts) {
          esc.ang += esc.spd * dt;
          const ex = (0.50 + Math.cos(esc.ang) * esc.rx) * stageW;
          const ey = (0.49 + Math.sin(esc.ang) * esc.ry) * stageH;
          fxCtx.fillStyle = "rgba(120, 255, 185, 0.88)";
          fxCtx.beginPath();
          fxCtx.arc(ex, ey, esc.size * 0.52, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.strokeStyle = "rgba(16, 200, 115, 0.45)";
          fxCtx.lineWidth = 1.1;
          fxCtx.beginPath();
          fxCtx.moveTo(ex, ey);
          fxCtx.lineTo(ex + Math.sin(esc.ang) * 9 * Math.sign(esc.spd), ey - Math.cos(esc.ang) * 6 * Math.sign(esc.spd));
          fxCtx.stroke();
        }
        fxCtx.restore();
      }

      // 4. Muzzle Brake Perpendicular Blast Waves & Supersonic Shock Rings
      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      const aliveBlasts = [];
      for (const bl of muzzleBlasts) {
        bl.age += dt;
        if (bl.age > bl.life) continue;
        const p = bl.age / bl.life;
        const k = 1 - p;
        const bx = bl.x + ox;
        const by = bl.y + oy;

        fxCtx.save();
        fxCtx.translate(bx, by);
        fxCtx.rotate(bl.ang);

        // Crisp forward muzzle flash lance
        const fLen = (26 + 34 * bl.cal) * (0.5 + p * 0.7);
        const fWid = (4.5 + 5.5 * bl.cal) * k;
        const fg = fxCtx.createLinearGradient(0, 0, fLen, 0);
        fg.addColorStop(0, `rgba(245, 255, 248, ${k})`);
        fg.addColorStop(0.35, `rgba(45, 255, 145, ${k * 0.85})`);
        fg.addColorStop(1, "rgba(10, 180, 90, 0)");
        fxCtx.fillStyle = fg;
        fxCtx.beginPath();
        fxCtx.moveTo(0, -fWid);
        fxCtx.lineTo(fLen, 0);
        fxCtx.lineTo(0, fWid);
        fxCtx.closePath();
        fxCtx.fill();

        // Iconic railgun muzzle-brake perpendicular V-vent blast!
        const vLen = (14 + 22 * bl.cal) * (0.4 + p * 0.9);
        const vWid = (2.8 + 2.8 * bl.cal) * k;
        for (const side of [-1, 1]) {
          const vg = fxCtx.createLinearGradient(0, 0, -vLen * 0.35, side * vLen);
          vg.addColorStop(0, `rgba(220, 255, 235, ${k * 0.9})`);
          vg.addColorStop(0.5, `rgba(34, 245, 135, ${k * 0.6})`);
          vg.addColorStop(1, "rgba(10, 140, 75, 0)");
          fxCtx.fillStyle = vg;
          fxCtx.beginPath();
          fxCtx.moveTo(2, 0);
          fxCtx.lineTo(-vLen * 0.35, side * vLen);
          fxCtx.lineTo(-vWid * 1.4, 0);
          fxCtx.closePath();
          fxCtx.fill();
        }

        // Expanding supersonic muzzle shock-ring ellipse
        fxCtx.strokeStyle = `rgba(140, 255, 195, ${k * 0.75})`;
        fxCtx.lineWidth = (1.8 * bl.cal) * k + 0.4;
        fxCtx.beginPath();
        fxCtx.ellipse(fLen * 0.25, 0, (4 + 8 * bl.cal) * p, (10 + 22 * bl.cal) * (0.25 + p * 0.9), 0, 0, Math.PI * 2);
        fxCtx.stroke();

        fxCtx.restore();
        aliveBlasts.push(bl);
      }
      muzzleBlasts = aliveBlasts;

      // 5. Hyper-Velocity Tungsten-Core Gauss Slugs
      const aliveSlugs = [];
      for (const sl of slugs) {
        const age = t - sl.start;
        if (age < 0) {
          aliveSlugs.push(sl);
          continue;
        }
        if (!sl.fired) {
          sl.fired = true;

          const mx = sl.sx * stageW;
          const my = sl.sy * stageH;
          muzzleBlasts.push({
            x: mx, y: my, ang: sl.ang, cal: sl.caliber,
            age: 0, life: sl.caliber > 1.3 ? 0.26 : 0.16,
          });
          state.recoil = Math.min(1.0, state.recoil + 0.32 * sl.caliber);
          // Ionized propellant sparks kicked from muzzle
          const spCnt = sl.caliber > 1.3 ? 9 : 4;
          for (let i = 0; i < spCnt; i++) {
            const spAng = sl.ang + (Math.random() - 0.5) * 1.1;
            const spSpd = 120 + Math.random() * 260;
            sparks.push({
              x: mx + ox, y: my + oy,
              vx: Math.cos(spAng) * spSpd,
              vy: Math.sin(spAng) * spSpd,
              life: 0.18 + Math.random() * 0.22,
              age: 0, size: 1.3, isGreen: true,
            });
          }
        }

        const u = age / sl.dur;
        if (battle) {
          const dx = battle.goal.x - sl.sx * stageW - ox, dy = battle.goal.y - sl.sy * stageH - oy;
          const len = Math.max(1, Math.hypot(dx, dy));
          sl.dx = dx / len; sl.dy = dy / len; sl.speed = len / sl.dur * 1024 / stageW;
          if (u >= 1) battle.contact();
        }
        if (u > 1.0) continue;

        const dist = age * sl.speed * (stageW / 1024);
        const hx = sl.sx * stageW + ox + sl.dx * dist;
        const hy = sl.sy * stageH + oy + sl.dy * dist;
        const slugLen = (48 + 42 * sl.caliber) * (stageW / 1024);
        const tx = hx - sl.dx * Math.min(dist, slugLen);
        const ty = hy - sl.dy * Math.min(dist, slugLen);

        // Faint ionized air-ionization wake line back toward muzzle
        const wakeLen = Math.min(dist, slugLen * 2.6);
        const wx = hx - sl.dx * wakeLen;
        const wy = hy - sl.dy * wakeLen;
        const wg = fxCtx.createLinearGradient(hx, hy, wx, wy);
        wg.addColorStop(0, "rgba(180, 255, 215, 0.55)");
        wg.addColorStop(0.4, "rgba(25, 235, 130, 0.28)");
        wg.addColorStop(1, "rgba(10, 140, 75, 0)");
        fxCtx.strokeStyle = wg;
        fxCtx.lineWidth = 2.2 * sl.caliber;
        fxCtx.beginPath();
        fxCtx.moveTo(hx, hy);
        fxCtx.lineTo(wx, wy);
        fxCtx.stroke();

        // Blinding white-hot hyper-velocity tungsten-core slug
        const sg = fxCtx.createLinearGradient(hx, hy, tx, ty);
        sg.addColorStop(0, "rgba(255, 255, 255, 1.0)");
        sg.addColorStop(0.28, "rgba(195, 255, 225, 0.96)");
        sg.addColorStop(0.7, "rgba(34, 245, 135, 0.72)");
        sg.addColorStop(1, "rgba(16, 185, 110, 0)");
        fxCtx.strokeStyle = sg;
        fxCtx.lineWidth = (2.4 + 2.0 * sl.caliber);
        fxCtx.lineCap = "round";
        fxCtx.beginPath();
        fxCtx.moveTo(hx, hy);
        fxCtx.lineTo(tx, ty);
        fxCtx.stroke();

        // Razor-thin core filament
        fxCtx.strokeStyle = "rgba(255, 255, 255, 0.98)";
        fxCtx.lineWidth = 1.1 + 0.6 * sl.caliber;
        fxCtx.beginPath();
        fxCtx.moveTo(hx, hy);
        fxCtx.lineTo(hx - sl.dx * Math.min(dist, slugLen * 0.45), hy - sl.dy * Math.min(dist, slugLen * 0.45));
        fxCtx.stroke();

        aliveSlugs.push(sl);
      }
      slugs = aliveSlugs;

      // 6. Click-Localized Living-Metal Molecular Self-Healing Scars (NO Shield!)
      const aliveScars = [];
      for (const sc of healScars) {
        sc.age += dt;
        if (sc.age > sc.maxAge) continue;
        const k = 1 - sc.age / sc.maxAge;
        const sx = sc.x * stageW + ox;
        const sy = sc.y * stageH + oy;

        // Expanding emerald molecular weave polygon
        fxCtx.strokeStyle = `rgba(52, 255, 155, ${k * 0.85})`;
        fxCtx.lineWidth = 1.4;
        fxCtx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI * 2 + sc.age * 0.6;
          const rr = sc.r * (0.45 + 0.55 * k);
          const px = sx + Math.cos(a) * rr;
          const py = sy + Math.sin(a) * rr;
          if (i === 0) fxCtx.moveTo(px, py);
          else fxCtx.lineTo(px, py);
        }
        fxCtx.stroke();

        // Inner knitting lattice lines
        const hg = fxCtx.createRadialGradient(sx, sy, 1, sx, sy, sc.r);
        hg.addColorStop(0, `rgba(210, 255, 230, ${k * 0.78})`);
        hg.addColorStop(0.45, `rgba(22, 235, 130, ${k * 0.48})`);
        hg.addColorStop(1, "rgba(0, 80, 40, 0)");
        fxCtx.fillStyle = hg;
        fxCtx.beginPath();
        fxCtx.arc(sx, sy, sc.r, 0, Math.PI * 2);
        fxCtx.fill();

        aliveScars.push(sc);
      }
      healScars = aliveScars;

      // 7. Sparks (Obsidian Shards + Emerald Ionized Flashes)
      const aliveSparks = [];
      for (const sp of sparks) {
        sp.age += dt;
        if (sp.age > sp.life) continue;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.95;
        sp.vy *= 0.95;
        const k = 1 - sp.age / sp.life;
        fxCtx.strokeStyle = sp.isGreen
          ? `rgba(110, 255, 180, ${k})`
          : `rgba(220, 240, 230, ${k})`;
        fxCtx.lineWidth = sp.size;
        fxCtx.beginPath();
        fxCtx.moveTo(sp.x, sp.y);
        fxCtx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
        fxCtx.stroke();
        aliveSparks.push(sp);
      }
      sparks = aliveSparks;

      // 8. Necron Phase-In Quantum Scan Bar
      if (state.action === "phase" && phaseProg < 0.96) {
        const scanY = stageH * (1.0 - phaseProg * 1.05);
        const sg = fxCtx.createLinearGradient(0, scanY - 18, 0, scanY + 18);
        sg.addColorStop(0, "rgba(16, 185, 129, 0)");
        sg.addColorStop(0.5, "rgba(120, 255, 185, 0.75)");
        sg.addColorStop(1, "rgba(16, 185, 129, 0)");
        fxCtx.fillStyle = sg;
        fxCtx.fillRect(0, scanY - 18, stageW, 36);
      }

      fxCtx.restore();
    }
    let lastTime = performance.now() * 0.001;
    function frame() {
      const now = performance.now() * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, now - lastTime));
      lastTime = now;

      const ship = SHIPS[state.shipIdx];
      state.actionTime += dt;
      if(state.actionTime>1.8)state.action="cruise";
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
      state.recoil *= Math.pow(0.03, dt);
      const bobY = Math.sin(now * 1.6 * ship.bobFreq) * 0.0085 * ship.bobAmp;
      const offX = -FIRE_DX * state.recoil * ship.recoilScale * state.cannonPower;
      const offY = bobY - FIRE_DY * state.recoil * ship.recoilScale * state.cannonPower;

      let phaseProg = 1.0;
      if (state.action === "phase") {
        const pt = (now - state.phaseStart) % 3.4;
        phaseProg = Math.min(1.0, pt / 1.45);
      }

      const overdriveVal = damage * (0.72 + 0.28 * Math.sin(now * 4.8));
      const regenScan = state.action === "regen" ? ((now * 0.55) % 1.35) - 0.15 : -1.0;

      if (!battle) drawBg(now);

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
        gl.uniform1f(glLoc.uGaussGlow, state.gaussGlow);
        gl.uniform1f(glLoc.uTime, now);
        gl.uniform1i(glLoc.uMode, state.mode);
        gl.uniform1f(glLoc.uOverdrive, overdriveVal);
        gl.uniform1f(glLoc.uRegenScan, regenScan);
        gl.uniform1f(glLoc.uPhaseProg, phaseProg);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      drawFx(ship, now, dt, offX, offY, phaseProg);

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
        slugs=[];muzzleBlasts=[];healScars=[];sparks=[];
        state.recoil=0;state.action="cruise";state.actionTime=0;
      },
      structure(ratio){damage=1-Math.max(0,Math.min(1,ratio))},
      repair(){state.action="regen";state.actionTime=0},
      fire(){if(ready)spawnArtillerySalvo(ship,performance.now()/1000)},
      hit(){
        if(!ready)return;
        state.action="cruise";state.actionTime=0;
        const a=ship.hull;
        triggerHullImpact(a.cx+(Math.random()-.5)*a.rx,a.cy+(Math.random()-.5)*a.ry);
      },
      destroy(){dead=true;cancelAnimationFrame(raf);observer?.disconnect();stage.replaceChildren();gl?.getExtension("WEBGL_lose_context")?.loseContext()}
    }
}
UI.SanshaFx={mount, nameOf: tier => fleet[tier - 1]?.name || ""};
})(window.NSK.UI);
