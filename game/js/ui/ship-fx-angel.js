(function(UI){
"use strict";
const fleet=[
  {
    "id": "t1",
    "tier": "T1",
    "name": "曜针级",
    "role": "轻型护卫舰",
    "slug": "laser_t1_frigate",
    "flagship": 0,
    "attackStyle": "burst3",
    "bobAmp": 1.15,
    "bobFreq": 1.28,
    "cycle": 1.45,
    "chargeEnd": 0.24,
    "fireEnd": 1.08,
    "beamW": 4.4,
    "beamLen": 540,
    "recoilScale": 0.015,
    "prongs": [
      {
        "x": 0.132,
        "y": 0.798
      },
      {
        "x": 0.165,
        "y": 0.855
      }
    ],
    "focal": {
      "x": 0.155,
      "y": 0.818
    },
    "rail": {
      "start": {
        "x": 0.56,
        "y": 0.41
      },
      "end": {
        "x": 0.25,
        "y": 0.73
      }
    },
    "turrets": [],
    "beacons": [
      {
        "x": 0.34,
        "y": 0.55
      },
      {
        "x": 0.68,
        "y": 0.32
      }
    ],
    "gyros": [
      {
        "x": 0.575,
        "y": 0.388,
        "rx": 56,
        "ry": 66
      }
    ],
    "tethers": [
      {
        "a": {
          "x": 0.448,
          "y": 0.292
        },
        "b": {
          "x": 0.495,
          "y": 0.345
        }
      },
      {
        "a": {
          "x": 0.658,
          "y": 0.515
        },
        "b": {
          "x": 0.705,
          "y": 0.558
        }
      }
    ],
    "nozzles": [
      {
        "x": 0.795,
        "y": 0.185,
        "r": 0.95
      }
    ],
    "shield": {
      "cx": 0.485,
      "cy": 0.485,
      "rxW": 0.395,
      "ryH": 0.355,
      "hexScale": 0.132
    },
    "base": "assets/ships/fx/angel-t1/"
  },
  {
    "id": "t2",
    "tier": "T2",
    "name": "光刃级",
    "role": "高速驱逐舰",
    "slug": "laser_t2_destroyer",
    "flagship": 0,
    "attackStyle": "sniper",
    "bobAmp": 1.02,
    "bobFreq": 1.14,
    "cycle": 1.68,
    "chargeEnd": 0.58,
    "fireEnd": 1.06,
    "beamW": 3.8,
    "beamLen": 640,
    "recoilScale": 0.017,
    "prongs": [
      {
        "x": 0.088,
        "y": 0.815
      },
      {
        "x": 0.118,
        "y": 0.862
      }
    ],
    "focal": {
      "x": 0.105,
      "y": 0.835
    },
    "rail": {
      "start": {
        "x": 0.56,
        "y": 0.41
      },
      "end": {
        "x": 0.14,
        "y": 0.8
      }
    },
    "turrets": [],
    "beacons": [
      {
        "x": 0.39,
        "y": 0.52
      },
      {
        "x": 0.71,
        "y": 0.31
      }
    ],
    "gyros": [
      {
        "x": 0.572,
        "y": 0.39,
        "rx": 60,
        "ry": 72
      }
    ],
    "tethers": [
      {
        "a": {
          "x": 0.468,
          "y": 0.28
        },
        "b": {
          "x": 0.502,
          "y": 0.325
        }
      },
      {
        "a": {
          "x": 0.612,
          "y": 0.195
        },
        "b": {
          "x": 0.642,
          "y": 0.232
        }
      },
      {
        "a": {
          "x": 0.658,
          "y": 0.51
        },
        "b": {
          "x": 0.705,
          "y": 0.555
        }
      },
      {
        "a": {
          "x": 0.785,
          "y": 0.375
        },
        "b": {
          "x": 0.818,
          "y": 0.412
        }
      }
    ],
    "nozzles": [
      {
        "x": 0.805,
        "y": 0.178,
        "r": 0.92
      },
      {
        "x": 0.838,
        "y": 0.215,
        "r": 0.92
      }
    ],
    "shield": {
      "cx": 0.482,
      "cy": 0.495,
      "rxW": 0.432,
      "ryH": 0.365,
      "hexScale": 0.12
    },
    "base": "assets/ships/fx/angel-t2/"
  },
  {
    "id": "t3",
    "tier": "T3",
    "name": "日冕棱镜级",
    "role": "主力巡洋舰",
    "slug": "laser_t3_cruiser",
    "flagship": 0,
    "attackStyle": "prism",
    "bobAmp": 0.9,
    "bobFreq": 0.98,
    "cycle": 1.65,
    "chargeEnd": 0.38,
    "fireEnd": 1.22,
    "beamW": 6.2,
    "beamLen": 620,
    "recoilScale": 0.012,
    "prongs": [
      {
        "x": 0.118,
        "y": 0.785
      },
      {
        "x": 0.168,
        "y": 0.858
      }
    ],
    "focal": {
      "x": 0.145,
      "y": 0.808
    },
    "rail": {
      "start": {
        "x": 0.54,
        "y": 0.43
      },
      "end": {
        "x": 0.315,
        "y": 0.655
      }
    },
    "turrets": [],
    "beacons": [
      {
        "x": 0.32,
        "y": 0.42
      },
      {
        "x": 0.72,
        "y": 0.56
      },
      {
        "x": 0.64,
        "y": 0.25
      }
    ],
    "gyros": [
      {
        "x": 0.568,
        "y": 0.415,
        "rx": 74,
        "ry": 88
      }
    ],
    "tethers": [
      {
        "a": {
          "x": 0.315,
          "y": 0.44
        },
        "b": {
          "x": 0.365,
          "y": 0.505
        }
      },
      {
        "a": {
          "x": 0.45,
          "y": 0.285
        },
        "b": {
          "x": 0.49,
          "y": 0.34
        }
      },
      {
        "a": {
          "x": 0.468,
          "y": 0.625
        },
        "b": {
          "x": 0.525,
          "y": 0.7
        }
      },
      {
        "a": {
          "x": 0.662,
          "y": 0.515
        },
        "b": {
          "x": 0.705,
          "y": 0.562
        }
      },
      {
        "a": {
          "x": 0.59,
          "y": 0.195
        },
        "b": {
          "x": 0.622,
          "y": 0.23
        }
      },
      {
        "a": {
          "x": 0.78,
          "y": 0.375
        },
        "b": {
          "x": 0.818,
          "y": 0.415
        }
      }
    ],
    "nozzles": [
      {
        "x": 0.778,
        "y": 0.172,
        "r": 0.82
      },
      {
        "x": 0.818,
        "y": 0.218,
        "r": 1.15
      },
      {
        "x": 0.822,
        "y": 0.278,
        "r": 0.85
      }
    ],
    "shield": {
      "cx": 0.495,
      "cy": 0.495,
      "rxW": 0.422,
      "ryH": 0.388,
      "hexScale": 0.11
    },
    "base": "assets/ships/fx/angel-t3/"
  },
  {
    "id": "t4",
    "tier": "T4",
    "name": "辉环级",
    "role": "重装战列巡洋舰",
    "slug": "laser_t4_battlecruiser",
    "flagship": 0,
    "attackStyle": "helix",
    "bobAmp": 0.74,
    "bobFreq": 0.8,
    "cycle": 1.95,
    "chargeEnd": 0.48,
    "fireEnd": 1.48,
    "beamW": 7.6,
    "beamLen": 650,
    "recoilScale": 0.01,
    "prongs": [
      {
        "x": 0.105,
        "y": 0.79
      },
      {
        "x": 0.162,
        "y": 0.872
      }
    ],
    "focal": {
      "x": 0.138,
      "y": 0.82
    },
    "rail": {
      "start": {
        "x": 0.61,
        "y": 0.36
      },
      "end": {
        "x": 0.28,
        "y": 0.69
      }
    },
    "turrets": [],
    "beacons": [
      {
        "x": 0.69,
        "y": 0.22
      },
      {
        "x": 0.3,
        "y": 0.42
      },
      {
        "x": 0.72,
        "y": 0.58
      }
    ],
    "gyros": [
      {
        "x": 0.432,
        "y": 0.535,
        "rx": 58,
        "ry": 68
      },
      {
        "x": 0.578,
        "y": 0.405,
        "rx": 76,
        "ry": 88
      }
    ],
    "tethers": [
      {
        "a": {
          "x": 0.315,
          "y": 0.44
        },
        "b": {
          "x": 0.355,
          "y": 0.495
        }
      },
      {
        "a": {
          "x": 0.445,
          "y": 0.285
        },
        "b": {
          "x": 0.49,
          "y": 0.338
        }
      },
      {
        "a": {
          "x": 0.53,
          "y": 0.185
        },
        "b": {
          "x": 0.575,
          "y": 0.22
        }
      },
      {
        "a": {
          "x": 0.5,
          "y": 0.64
        },
        "b": {
          "x": 0.538,
          "y": 0.7
        }
      },
      {
        "a": {
          "x": 0.655,
          "y": 0.515
        },
        "b": {
          "x": 0.705,
          "y": 0.565
        }
      },
      {
        "a": {
          "x": 0.778,
          "y": 0.375
        },
        "b": {
          "x": 0.818,
          "y": 0.415
        }
      }
    ],
    "nozzles": [
      {
        "x": 0.798,
        "y": 0.148,
        "r": 0.85
      },
      {
        "x": 0.838,
        "y": 0.188,
        "r": 1.05
      },
      {
        "x": 0.862,
        "y": 0.235,
        "r": 1.05
      },
      {
        "x": 0.852,
        "y": 0.29,
        "r": 0.85
      }
    ],
    "shield": {
      "cx": 0.495,
      "cy": 0.505,
      "rxW": 0.432,
      "ryH": 0.402,
      "hexScale": 0.096
    },
    "base": "assets/ships/fx/angel-t4/"
  },
  {
    "id": "t5",
    "tier": "T5",
    "name": "圣冕级",
    "role": "战列旗舰",
    "slug": "laser_t5_battleship_flagship",
    "flagship": 1,
    "attackStyle": "flagship_broadside",
    "bobAmp": 0.44,
    "bobFreq": 0.5,
    "cycle": 2.45,
    "chargeEnd": 0.68,
    "fireEnd": 1.88,
    "beamW": 10.8,
    "beamLen": 700,
    "recoilScale": 0.007,
    "prongs": [
      {
        "x": 0.105,
        "y": 0.79
      },
      {
        "x": 0.165,
        "y": 0.88
      }
    ],
    "focal": {
      "x": 0.14,
      "y": 0.822
    },
    "rail": {
      "start": {
        "x": 0.56,
        "y": 0.42
      },
      "end": {
        "x": 0.25,
        "y": 0.73
      }
    },
    "turrets": [
      {
        "x": 0.355,
        "y": 0.505
      },
      {
        "x": 0.405,
        "y": 0.46
      },
      {
        "x": 0.465,
        "y": 0.618
      },
      {
        "x": 0.518,
        "y": 0.578
      }
    ],
    "beacons": [
      {
        "x": 0.65,
        "y": 0.23
      },
      {
        "x": 0.29,
        "y": 0.4
      },
      {
        "x": 0.73,
        "y": 0.59
      },
      {
        "x": 0.18,
        "y": 0.57
      },
      {
        "x": 0.49,
        "y": 0.85
      }
    ],
    "gyros": [
      {
        "x": 0.572,
        "y": 0.412,
        "rx": 84,
        "ry": 96
      }
    ],
    "tethers": [
      {
        "a": {
          "x": 0.312,
          "y": 0.438
        },
        "b": {
          "x": 0.355,
          "y": 0.49
        }
      },
      {
        "a": {
          "x": 0.448,
          "y": 0.285
        },
        "b": {
          "x": 0.492,
          "y": 0.34
        }
      },
      {
        "a": {
          "x": 0.495,
          "y": 0.655
        },
        "b": {
          "x": 0.535,
          "y": 0.705
        }
      },
      {
        "a": {
          "x": 0.658,
          "y": 0.515
        },
        "b": {
          "x": 0.705,
          "y": 0.562
        }
      },
      {
        "a": {
          "x": 0.642,
          "y": 0.68
        },
        "b": {
          "x": 0.68,
          "y": 0.665
        }
      },
      {
        "a": {
          "x": 0.78,
          "y": 0.378
        },
        "b": {
          "x": 0.818,
          "y": 0.418
        }
      }
    ],
    "nozzles": [
      {
        "x": 0.788,
        "y": 0.145,
        "r": 0.95
      },
      {
        "x": 0.835,
        "y": 0.185,
        "r": 1.25
      },
      {
        "x": 0.865,
        "y": 0.232,
        "r": 1.25
      },
      {
        "x": 0.868,
        "y": 0.285,
        "r": 1.1
      },
      {
        "x": 0.848,
        "y": 0.332,
        "r": 0.88
      }
    ],
    "shield": {
      "cx": 0.498,
      "cy": 0.502,
      "rxW": 0.436,
      "ryH": 0.408,
      "hexScale": 0.076
    },
    "base": "assets/ships/fx/angel-t5/"
  },
  {
    "id": "t6",
    "tier": "T6",
    "name": "天穹日冕级",
    "role": "终极泰坦旗舰",
    "slug": "laser_t6_titan_flagship",
    "flagship": 2,
    "attackStyle": "doomsday",
    "bobAmp": 0.3,
    "bobFreq": 0.36,
    "cycle": 3.2,
    "chargeEnd": 0.98,
    "fireEnd": 2.42,
    "beamW": 15.2,
    "beamLen": 760,
    "recoilScale": 0.0045,
    "prongs": [
      {
        "x": 0.095,
        "y": 0.78
      },
      {
        "x": 0.118,
        "y": 0.835
      },
      {
        "x": 0.165,
        "y": 0.885
      }
    ],
    "focal": {
      "x": 0.132,
      "y": 0.822
    },
    "rail": {
      "start": {
        "x": 0.568,
        "y": 0.415
      },
      "end": {
        "x": 0.285,
        "y": 0.68
      }
    },
    "turrets": [
      {
        "x": 0.36,
        "y": 0.52
      },
      {
        "x": 0.422,
        "y": 0.468
      },
      {
        "x": 0.455,
        "y": 0.585
      },
      {
        "x": 0.505,
        "y": 0.542
      }
    ],
    "beacons": [
      {
        "x": 0.67,
        "y": 0.21
      },
      {
        "x": 0.47,
        "y": 0.42
      },
      {
        "x": 0.29,
        "y": 0.42
      },
      {
        "x": 0.73,
        "y": 0.59
      },
      {
        "x": 0.46,
        "y": 0.84
      },
      {
        "x": 0.61,
        "y": 0.11
      }
    ],
    "gyros": [
      {
        "x": 0.572,
        "y": 0.412,
        "rx": 94,
        "ry": 106
      }
    ],
    "tethers": [
      {
        "a": {
          "x": 0.312,
          "y": 0.438
        },
        "b": {
          "x": 0.358,
          "y": 0.492
        }
      },
      {
        "a": {
          "x": 0.448,
          "y": 0.285
        },
        "b": {
          "x": 0.495,
          "y": 0.338
        }
      },
      {
        "a": {
          "x": 0.498,
          "y": 0.18
        },
        "b": {
          "x": 0.535,
          "y": 0.195
        }
      },
      {
        "a": {
          "x": 0.465,
          "y": 0.625
        },
        "b": {
          "x": 0.522,
          "y": 0.7
        }
      },
      {
        "a": {
          "x": 0.635,
          "y": 0.705
        },
        "b": {
          "x": 0.678,
          "y": 0.702
        }
      },
      {
        "a": {
          "x": 0.658,
          "y": 0.515
        },
        "b": {
          "x": 0.705,
          "y": 0.562
        }
      },
      {
        "a": {
          "x": 0.778,
          "y": 0.375
        },
        "b": {
          "x": 0.818,
          "y": 0.415
        }
      }
    ],
    "nozzles": [
      {
        "x": 0.798,
        "y": 0.155,
        "r": 1.05
      },
      {
        "x": 0.842,
        "y": 0.195,
        "r": 1.35
      },
      {
        "x": 0.868,
        "y": 0.242,
        "r": 1.35
      },
      {
        "x": 0.865,
        "y": 0.295,
        "r": 1.15
      },
      {
        "x": 0.848,
        "y": 0.34,
        "r": 0.95
      }
    ],
    "shield": {
      "cx": 0.498,
      "cy": 0.502,
      "rxW": 0.44,
      "ryH": 0.412,
      "hexScale": 0.062
    },
    "base": "assets/ships/fx/angel-t6/"
  }
];
function mount(stage, band, battle){
    const ship=fleet[Math.min(6,Math.max(1,band))-1],SHIPS=[ship];
    function layer(tag){
      const el=document.createElement(tag);
      el.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none";
      stage.append(el);return el;
    }
    const bgCanvas=layer("canvas"),glCanvas=layer("canvas"),fxCanvas=layer("canvas"),poster=layer("img");
    const bgCtx=bgCanvas.getContext("2d"),fxCtx=battle ? battle.ctx : fxCanvas.getContext("2d");
    const gl=glCanvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,antialias:true});
    poster.src=ship.base+"poster.webp?v=2";poster.alt=ship.name;
    const state = {
      shipIdx: 0,
      mode: 0,
      action: "idle",      // 由战斗观测的伤害快照触发齐射
      thrustMode: "cruise",  // "idle" | "cruise" | "sprint"
      backdrop: "space",
      autoCruise: true,
      sfxEnabled: false,
      parallax: 0.58,
      tilt: 0.62,
      shield: 0.95,
      laser: 1.00,
      light: 0.85,
      speed: 0.85,
      pointerX: 0,
      pointerY: 0,
      pointerActive: false,
      smoothX: 0,
      smoothY: 0,
      shieldHitTime: -10,
      hitLocalX: 0.35,       // 护盾局部坐标 (-1..1) 定向受击点
      hitLocalY: 0.0,
      manualFireTime: -10,
      wingExpand: 0.0,       // 平滑插值：分体浮空翼战斗展开度 (-0.4..1.0)
      time: 0,
      attackPhase: 0.62,     // 初始略微提前进入高潮阶段
      breakPhase: 0,
      warpPhase: 0
    };
    const FIRE_DX = -0.892;
    const FIRE_DY = 0.452;
    const FIRE_ANGLE_SCREEN = Math.atan2(FIRE_DY, FIRE_DX);
    const VX_DIR = -FIRE_DX;
    const VY_DIR = -FIRE_DY;

    function currentShip() {
      return SHIPS[state.shipIdx] || SHIPS[0];
    }

    const escortSpecs = Array.from({ length: 14 }, (_, i) => ({
      orbitA: 0.24 + (i % 5) * 0.052,
      orbitB: 0.14 + (i % 4) * 0.048,
      speed: (0.14 + (i % 3) * 0.06) * (i % 2 === 0 ? 1 : -1),
      phase: i * 1.17,
      size: 1.1 + (i % 3) * 0.45,
      gold: i % 3 === 0
    }));
    const starsFar = Array.from({ length: 95 }, () => ({
      x: Math.random(), y: Math.random(),
      size: 0.7 + Math.random() * 1.4,
      alpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2
    }));

    const starsNear = Array.from({ length: 42 }, () => ({
      x: Math.random(), y: Math.random(),
      len: 8 + Math.random() * 18,
      speed: 0.18 + Math.random() * 0.24,
      alpha: 0.28 + Math.random() * 0.45
    }));

    let sparks = [];
    function rebuildSparks() {
      const sh = currentShip();
      const nzs = sh.nozzles;
      const count = 22 + nzs.length * 7;
      sparks = Array.from({ length: count }, (_, idx) => {
        const nz = nzs[idx % nzs.length];
        return {
          p: Math.random(),
          sx: nz.x + (Math.random() - 0.5) * 0.022,
          sy: nz.y + (Math.random() - 0.5) * 0.022,
          spread: (Math.random() - 0.5) * 0.022,
          dist: 0.08 + Math.random() * 0.14,
          speed: (0.85 + Math.random() * 1.0) * (sh.flagship > 0 ? 0.72 : 1.0),
          bright: 0.5 + Math.random() * 0.5
        };
      });
    }

    function resizeCanvases() {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(320, Math.round(rect.width * dpr));
      const h = Math.max(180, Math.round(rect.height * dpr));
      [bgCanvas, glCanvas, fxCanvas].forEach((c) => {
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
      });
    }

    // 分级攻击循环状态计算（支持 T1 三连脉冲 / T2 穿甲狙击残影 / T3-T5 持续束 / T6 四阶段末日散热）
    function computeCombatState() {
      const sh = currentShip();
      let activeCycle = -1;
      if (state.action === "attack") {
        activeCycle = state.attackPhase;
      } else {
        const manualAge = state.time - state.manualFireTime;
        if (manualAge >= 0 && manualAge < sh.cycle) {
          activeCycle = manualAge;
        }
      }

      if (activeCycle < 0) {
        return { phaseName: "CRUISE", charge: 0, fireCore: 0, fireSide: 0, afterimage: 0, venting: 0, recoil: 0, flash: 0, burstIdx: 0 };
      }

      if (activeCycle < sh.chargeEnd) {
        const u = activeCycle / sh.chargeEnd;
        return {
          phaseName: "CHARGE",
          charge: Math.sin(u * Math.PI * 0.5),
          fireCore: 0,
          fireSide: 0,
          afterimage: 0,
          venting: 0,
          recoil: -u * 0.24,
          flash: u * 0.42,
          burstIdx: 0
        };
      } else if (activeCycle < sh.fireEnd) {
        const u = (activeCycle - sh.chargeEnd) / (sh.fireEnd - sh.chargeEnd);
        if (sh.attackStyle === "burst3") {
          // T1 高频三连脉冲：3 个清晰独立的脉冲波峰
          const sub = (u * 3.0) % 1.0;
          const bIdx = Math.floor(u * 3.0);
          const env = sub < 0.58 ? Math.sin((sub / 0.58) * Math.PI) : 0;
          const kick = sub < 0.35 ? Math.sin((sub / 0.35) * Math.PI) * 1.0 : 0;
          return {
            phaseName: "FIRING",
            charge: 0.55,
            fireCore: env,
            fireSide: env,
            afterimage: 0,
            venting: 0,
            recoil: kick,
            flash: env * 0.92,
            burstIdx: bIdx
          };
        } else if (sh.attackStyle === "sniper") {
          // T2 穿甲狙击：瞬间极亮贯通 + 0.32s 冷白残影
          const spike = u < 0.28 ? Math.sin((u / 0.28) * Math.PI) : 0;
          const trail = u >= 0.22 ? Math.pow(Math.max(0, 1 - (u - 0.22) / 0.78), 1.6) : 0;
          const kick = Math.exp(-u * 6.0) * 1.45;
          return {
            phaseName: "FIRING",
            charge: Math.max(0, 1 - u * 2.2),
            fireCore: spike,
            fireSide: 0,
            afterimage: trail,
            venting: 0,
            recoil: kick,
            flash: Math.max(spike, trail * 0.4),
            burstIdx: 0
          };
        } else {
          const env = Math.min(1, u * 10.0) * (1.0 - Math.pow(Math.max(0, u - 0.78) / 0.22, 2));
          const pulse = 0.88 + 0.12 * Math.sin(state.time * (sh.flagship > 0 ? 48.0 : 72.0));
          const kick = Math.exp(-u * 4.5) * Math.sin(Math.min(1, u * 10) * Math.PI * 0.5) * 1.15;
          return {
            phaseName: "FIRING",
            charge: 0.88 * (1 - u * 0.22),
            fireCore: Math.max(0, env * pulse),
            fireSide: Math.max(0, env * (0.78 + 0.22 * Math.cos(state.time * 54.0))),
            afterimage: 0,
            venting: 0,
            recoil: kick,
            flash: Math.max(0, env * 0.98),
            burstIdx: 0
          };
        }
      } else {
        const u = Math.min(1, (activeCycle - sh.fireEnd) / Math.max(0.05, sh.cycle - sh.fireEnd));
        const fade = 1 - u;
        return {
          phaseName: sh.attackStyle === "doomsday" ? "VENTING" : "RECOVER",
          charge: 0.18 * fade * fade,
          fireCore: 0,
          fireSide: 0,
          afterimage: 0,
          venting: sh.attackStyle === "doomsday" ? Math.sin(u * Math.PI) : 0,
          recoil: 0.14 * fade * fade,
          flash: 0.18 * fade * fade,
          burstIdx: 0
        };
      }
    }

    // 计算跃迁入场状态（T1-T4 极速拉丝刹车；T5-T6 金色六边形折跃门缓出）
    function computeWarpState(sh) {
      if (state.action !== "warp") {
        return { active: false, progress: 1, clipU: -0.2, offsetX: 0, offsetY: 0, stretch: 0, portalAlpha: 0, brakeFlash: 0 };
      }
      const dur = sh.flagship > 0 ? 3.8 : 2.5;
      const p = (state.warpPhase % dur) / dur;
      if (sh.flagship > 0) {
        // 0..0.18 折跃门撕开；0.18..0.72 旗舰破门而出；0.72..1.0 折跃门闭合稳定巡航
        const portalAlpha = p < 0.18 ? p / 0.18 : (p < 0.76 ? 1.0 : Math.max(0, 1 - (p - 0.76) / 0.24));
        const emerge = Math.min(1, Math.max(0, (p - 0.14) / 0.56));
        const ease = 1 - Math.pow(1 - emerge, 3);
        const clipU = -0.15 + (1 - ease) * 1.15; // WebGL 沿轴向逐渐显露舰体
        const brakeFlash = emerge > 0.75 && emerge < 1.0 ? Math.sin(((emerge - 0.75) / 0.25) * Math.PI) : 0;
        return {
          active: true, progress: p, clipU,
          offsetX: VX_DIR * (1 - ease) * 0.16,
          offsetY: VY_DIR * (1 - ease) * 0.16,
          stretch: (1 - ease) * 0.12,
          portalAlpha, brakeFlash
        };
      } else {
        // T1-T4 流光瞬移刹车
        const emerge = Math.min(1, p / 0.45);
        const ease = 1 - Math.pow(1 - emerge, 4);
        const stretch = Math.pow(1 - ease, 1.5) * 0.55;
        const brakeFlash = p > 0.35 && p < 0.65 ? Math.sin(((p - 0.35) / 0.30) * Math.PI) : 0;
        return {
          active: true, progress: p, clipU: -0.2,
          offsetX: VX_DIR * (1 - ease) * 0.62,
          offsetY: VY_DIR * (1 - ease) * 0.62,
          stretch, portalAlpha: 0, brakeFlash
        };
      }
    }

    function transformShipUV(ux, uy, w, h, bobX, bobY, roll, pitch, viewX, viewY) {
      const aspect = Math.max(0.5, w / Math.max(1, h));
      const texAspect = 16.0 / 9.0;
      const rx = ((ux - 0.5) * texAspect) / 1.10;
      const ry = (uy - 0.5) / 1.10;
      const pScaleY = 1.0 - Math.abs(pitch) * 0.22;
      const sy = ry * pScaleY;
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      const px = rx * cr + sy * sr;
      const py = -rx * sr + sy * cr;
      const k1 = viewX * 0.032 * state.tilt;
      const k2 = viewY * 0.038 * state.tilt;
      const denom = Math.max(0.65, 1.0 - px * k1 - py * k2);
      const fx = (px / denom) / aspect + bobX + 0.5;
      const fy = (py / denom) + bobY + 0.5;
      return { x: fx * w, y: fy * h };
    }

    let glReady = false;
    let uniforms = {};
    let shipTextures = [];

    const VS_SRC = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        vUv.y = 1.0 - vUv.y;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const FS_SRC = `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uColorTex;
      uniform sampler2D uMapsTex;
      uniform vec2 uView;
      uniform vec2 uBob;
      uniform float uTime;
      uniform float uParallax;
      uniform float uTilt;
      uniform float uLight;
      uniform float uSpeed;
      uniform float uFlash;
      uniform float uAspect;
      uniform float uWingExpand;
      uniform float uWarpClip;
      uniform float uWarpStretch;
      uniform float uOvercharge;
      uniform int uMode;

      void main() {
        float texAspect = 16.0 / 9.0;
        vec2 centered = vUv - 0.5;
        float roll = uView.x * 0.045 * uTilt;
        float pitch = uView.y * 0.038 * uTilt;
        float cr = cos(roll);
        float sr = sin(roll);

        vec2 p = centered - uBob;
        p.x *= uAspect;
        float persp = 1.0 + p.x * (uView.x * 0.032 * uTilt) + p.y * (uView.y * 0.038 * uTilt);
        p /= persp;
        vec2 rotP = vec2(p.x * cr - p.y * sr, (p.x * sr + p.y * cr) / (1.0 - abs(pitch) * 0.22));

        // 跃迁流光拉伸（沿舰轴方向压缩 UV 产生高速拖影感）
        vec2 axis = normalize(vec2(-0.892, 0.452));
        float along = dot(rotP, axis);
        rotP -= axis * along * uWarpStretch * 0.45;

        rotP.x /= texAspect;
        vec2 baseUv = rotP * 1.10 + 0.5;

        if (baseUv.x < 0.0 || baseUv.x > 1.0 || baseUv.y < 0.0 || baseUv.y > 1.0) {
          discard;
        }

        // 方案 A 独家：分体浮空侧翼战斗展开 / 冲刺微收拢（仅偏移离中轴较远的外侧浮空翼）
        vec2 dFromCenter = baseUv - vec2(0.5, 0.5);
        vec2 perpAxis = vec2(0.452, 0.892);
        float wingSigned = dot(dFromCenter * vec2(1.777, 1.0), perpAxis);
        float wingMask = smoothstep(0.18, 0.34, abs(wingSigned));
        vec2 wingShift = perpAxis * sign(wingSigned) * wingMask * uWingExpand * vec2(0.014 / 1.777, 0.014);
        baseUv -= wingShift;

        // 旗舰折跃门破门而出裁切（uWarpClip > -0.1 时沿舰艏向舰尾逐步显露）
        float shipProg = dot(baseUv - vec2(0.10, 0.82), normalize(vec2(0.82, -0.66)));
        float portalEdge = 0.0;
        if (uWarpClip > -0.05) {
          if (shipProg > 1.0 - uWarpClip) {
            discard;
          }
          portalEdge = exp(-pow(((1.0 - uWarpClip) - shipProg) * 18.0, 2.0));
        }

        vec2 parallaxVec = vec2(uView.x / texAspect, uView.y) * (0.016 * uParallax);
        vec2 uv = baseUv;
        for (int i = 0; i < 3; i++) {
          float d = texture2D(uMapsTex, clamp(uv, 0.0, 1.0)).r;
          uv = baseUv - parallaxVec * (d - 0.35);
        }

        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          discard;
        }

        vec4 baseColor = texture2D(uColorTex, uv);
        vec4 maps = texture2D(uMapsTex, uv);
        float depth = maps.r;
        float metallicMask = maps.g;
        float emissiveMask = maps.b;
        float alpha = maps.a;

        if (alpha < 0.015) {
          discard;
        }

        vec2 texel = vec2(1.0 / 1024.0, 1.0 / 576.0) * 1.8;
        float dL = texture2D(uMapsTex, uv - vec2(texel.x, 0.0)).r;
        float dR = texture2D(uMapsTex, uv + vec2(texel.x, 0.0)).r;
        float dU = texture2D(uMapsTex, uv - vec2(0.0, texel.y)).r;
        float dD = texture2D(uMapsTex, uv + vec2(0.0, texel.y)).r;

        float lL = dot(texture2D(uColorTex, uv - vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
        float lR = dot(texture2D(uColorTex, uv + vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
        float lU = dot(texture2D(uColorTex, uv - vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));
        float lD = dot(texture2D(uColorTex, uv + vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));

        float gx = (dR - dL) * 4.2 + (lR - lL) * 1.25;
        float gy = (dD - dU) * 4.2 + (lD - lU) * 1.25;
        vec3 N = normalize(vec3(-gx, -gy, 0.42));

        if (uMode == 1) {
          vec3 heat = mix(vec3(0.05, 0.12, 0.30), vec3(0.15, 0.85, 1.0), depth);
          heat = mix(heat, vec3(1.0, 0.96, 0.75), smoothstep(0.65, 1.0, depth));
          gl_FragColor = vec4(heat, alpha);
          return;
        }
        if (uMode == 2) {
          gl_FragColor = vec4(N * 0.5 + 0.5, alpha);
          return;
        }
        if (uMode == 3) {
          vec3 mCol = vec3(0.32, 0.44, 0.62) * metallicMask;
          mCol += vec3(0.18, 0.85, 1.0) * emissiveMask * 1.5;
          gl_FragColor = vec4(mCol, alpha);
          return;
        }

        vec3 lightDir = normalize(vec3(
          cos(uTime * 1.15) * 0.85 + uView.x * 0.75,
          sin(uTime * 1.15) * 0.45 - 0.35 + uView.y * 0.55,
          0.78
        ));
        float ndotl = max(dot(N, lightDir), 0.0);
        vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
        float spec = pow(max(dot(N, halfVec), 0.0), 22.0) * metallicMask * uLight;

        float sweepPos = fract(uTime * 0.30) * 1.8 - 0.4;
        float diag = uv.x * 0.82 - uv.y * 0.42 + 0.28;
        float sweepBand = exp(-pow((diag - sweepPos) / 0.085, 2.0)) * metallicMask * (0.35 + 0.65 * ndotl) * uLight;

        vec3 col = baseColor.rgb;
        float diffuseMod = mix(1.0, 0.85 + 0.30 * ndotl, clamp(uLight * 0.85, 0.0, 1.0));
        col *= mix(1.0, diffuseMod, metallicMask);
        col += vec3(0.30, 0.44, 0.58) * spec * 0.82;
        col += vec3(0.24, 0.34, 0.46) * sweepBand * 0.58;

        // 过载态：金青双色装甲高能流光
        if (uOvercharge > 0.01) {
          float ovWave = 0.5 + 0.5 * sin(uTime * 6.5 - diag * 10.0);
          col += vec3(0.45, 0.38, 0.12) * metallicMask * ovWave * uOvercharge * 0.45;
        }

        // 攻击态舰艏炮火反光
        float bowDist = length((uv - vec2(0.22, 0.76)) * vec2(1.1, 1.35));
        float bowGlow = exp(-bowDist * 4.0) * (0.35 + 0.65 * metallicMask) * uFlash;
        col += vec3(0.34, 0.84, 1.0) * bowGlow * 1.08;

        // 晶格能量核心脉动
        float flicker = 0.22 * sin(uTime * 18.0 + uv.x * 12.0) + 0.14 * cos(uTime * 31.0 - uv.y * 9.0) + 0.24;
        float coreFx = emissiveMask * max(0.0, flicker) * (0.38 + 0.72 * uSpeed + 0.95 * uFlash + 0.65 * uOvercharge);
        col += mix(vec3(0.22, 0.74, 1.0), vec3(0.98, 0.82, 0.28), uOvercharge * 0.55) * coreFx;

        // 折跃门切割边界炽热金青光边
        col += vec3(1.0, 0.86, 0.42) * portalEdge * 1.4;

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
      }
    `;

    function compileShader(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    }

    function createTexture(img) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return tex;
    }

    function bindActiveShipTextures() {
      if (!glReady || !shipTextures[state.shipIdx]) return;
      const pair = shipTextures[state.shipIdx];
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pair.color);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, pair.maps);
    }

    function initWebGL(loadedPairs) {
      const prog = gl.createProgram();
      gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, VS_SRC));
      gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, FS_SRC));
      gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      shipTextures = loadedPairs.map(([cImg, mImg]) => ({
        color: createTexture(cImg),
        maps: createTexture(mImg)
      }));

      gl.uniform1i(gl.getUniformLocation(prog, "uColorTex"), 0);
      gl.uniform1i(gl.getUniformLocation(prog, "uMapsTex"), 1);

      uniforms = {
        uView: gl.getUniformLocation(prog, "uView"),
        uBob: gl.getUniformLocation(prog, "uBob"),
        uTime: gl.getUniformLocation(prog, "uTime"),
        uParallax: gl.getUniformLocation(prog, "uParallax"),
        uTilt: gl.getUniformLocation(prog, "uTilt"),
        uLight: gl.getUniformLocation(prog, "uLight"),
        uSpeed: gl.getUniformLocation(prog, "uSpeed"),
        uFlash: gl.getUniformLocation(prog, "uFlash"),
        uAspect: gl.getUniformLocation(prog, "uAspect"),
        uWingExpand: gl.getUniformLocation(prog, "uWingExpand"),
        uWarpClip: gl.getUniformLocation(prog, "uWarpClip"),
        uWarpStretch: gl.getUniformLocation(prog, "uWarpStretch"),
        uOvercharge: gl.getUniformLocation(prog, "uOvercharge"),
        uMode: gl.getUniformLocation(prog, "uMode")
      };

      gl.disable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      glReady = true;
      bindActiveShipTextures();
    }

    function thrustMult() {
      if (state.thrustMode === "idle") return 0.32;
      if (state.thrustMode === "sprint") return 1.65;
      return 1.0;
    }

    function drawThrusterPlume(ctx, nozzle, sizeMult, scaleRef, combat, warp) {
      const tm = thrustMult();
      if (state.speed * tm <= 0.01) return;
      const sh = currentShip();
      const flicker = 0.86 + 0.14 * Math.sin(state.time * (sh.flagship > 0 ? 16.0 : 24.0) + sizeMult * 4.0);
      const boost = state.speed * tm * (1.0 + combat.recoil * 0.22 + warp.brakeFlash * 0.9) * flicker;
      const len = 54 * sizeMult * scaleRef * (0.42 + 0.72 * boost);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(nozzle.x, nozzle.y);
      ctx.rotate(Math.atan2(VY_DIR, VX_DIR));

      const grad = ctx.createRadialGradient(0, 0, 2 * scaleRef, len * 0.35, 0, len);
      grad.addColorStop(0.0, `rgba(224, 248, 255, ${Math.min(0.92, 0.56 * boost)})`);
      grad.addColorStop(0.28, `rgba(56, 205, 255, ${Math.min(0.78, 0.40 * boost)})`);
      grad.addColorStop(0.68, `rgba(14, 165, 233, ${Math.min(0.35, 0.16 * boost)})`);
      grad.addColorStop(1.0, "rgba(14, 165, 233, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(len * 0.30, 0, len * 0.72, 15 * sizeMult * scaleRef * (0.7 + 0.3 * boost), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 旗舰专属：金色六边形折跃门（Warp-In）
    function drawWarpPortal(ctx, sh, w, h, scaleRef, warp) {
      if (!warp.active) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      if (sh.flagship > 0 && warp.portalAlpha > 0.01) {
        const px = w * 0.72;
        const py = h * 0.30;
        const rx = 52 * scaleRef * (0.6 + 0.5 * warp.portalAlpha);
        const ry = 185 * scaleRef * (0.5 + 0.65 * warp.portalAlpha);
        ctx.translate(px, py);
        ctx.rotate(FIRE_ANGLE_SCREEN + Math.PI * 0.5);

        const g = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, ry * 1.15);
        g.addColorStop(0.0, `rgba(255, 251, 235, ${0.42 * warp.portalAlpha})`);
        g.addColorStop(0.45, `rgba(251, 191, 36, ${0.36 * warp.portalAlpha})`);
        g.addColorStop(0.75, `rgba(56, 224, 255, ${0.28 * warp.portalAlpha})`);
        g.addColorStop(1.0, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 2.2, ry * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();

        // 双重旋转金色折跃环
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.85 * warp.portalAlpha})`;
        ctx.lineWidth = 3.2 * scaleRef;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(186, 244, 255, ${0.72 * warp.portalAlpha})`;
        ctx.lineWidth = 1.6 * scaleRef;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 1.24, ry * 1.08, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (warp.stretch > 0.05 || warp.brakeFlash > 0.02) {
        // T1-T4 极速跃迁流光线
        const intense = Math.max(warp.stretch * 1.6, warp.brakeFlash);
        for (let i = 0; i < 12; i++) {
          const yOff = ((i / 11) - 0.5) * h * 0.55;
          const x0 = w * 0.52 + yOff * 0.45;
          const y0 = h * 0.48 + yOff;
          const len = (180 + (i % 3) * 110) * scaleRef * intense;
          ctx.strokeStyle = `rgba(125, 235, 255, ${0.55 * intense})`;
          ctx.lineWidth = (1.6 + (i % 2)) * scaleRef;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + VX_DIR * len, y0 + VY_DIR * len);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 旗舰尺度参照（微型伴飞护航编队 + 航行警示灯 + T6 浑天仪吸光坍缩）
    function drawScaleAndBeacons(ctx, sh, w, h, bobX, bobY, roll, pitch, scaleRef, combat) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 1. 航行警示灯（全舰级都有，旗舰更多更克制）
      if (sh.beacons) {
        sh.beacons.forEach((b, idx) => {
          const blink = Math.pow(Math.max(0, Math.sin(state.time * (sh.flagship > 0 ? 2.4 : 4.2) + idx * 1.9)), 8);
          if (blink < 0.05) return;
          const pt = transformShipUV(b.x, b.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const rad = (sh.flagship > 0 ? 5.5 : 4.2) * scaleRef;
          const g = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, rad);
          g.addColorStop(0, `rgba(255, 255, 255, ${0.95 * blink})`);
          g.addColorStop(0.45, idx % 2 === 0 ? `rgba(56, 224, 255, ${0.75 * blink})` : `rgba(251, 191, 36, ${0.75 * blink})`);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (sh.flagship === 0) {
        ctx.restore();
        return;
      }

      // 2. 旗舰微型伴飞巡逻艇光点
      const count = sh.flagship === 2 ? escortSpecs.length : 8;
      const center = transformShipUV(0.50, 0.49, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
      for (let i = 0; i < count; i++) {
        const e = escortSpecs[i];
        const ang = state.time * e.speed + e.phase;
        const lx = Math.cos(ang) * e.orbitA * w;
        const ly = Math.sin(ang) * e.orbitB * h;
        const ex = center.x + lx * Math.cos(FIRE_ANGLE_SCREEN) - ly * Math.sin(FIRE_ANGLE_SCREEN);
        const ey = center.y + lx * Math.sin(FIRE_ANGLE_SCREEN) + ly * Math.cos(FIRE_ANGLE_SCREEN);
        const tx = -Math.sin(ang) * e.speed * 14 * scaleRef;
        const ty = Math.cos(ang) * e.speed * 8 * scaleRef;
        const rx = tx * Math.cos(FIRE_ANGLE_SCREEN) - ty * Math.sin(FIRE_ANGLE_SCREEN);
        const ry = tx * Math.sin(FIRE_ANGLE_SCREEN) + ty * Math.cos(FIRE_ANGLE_SCREEN);
        const pulse = 0.55 + 0.45 * Math.sin(state.time * 4.0 + i * 2.1);

        ctx.strokeStyle = e.gold ? `rgba(253, 224, 71, ${0.44 * pulse})` : `rgba(125, 211, 252, ${0.46 * pulse})`;
        ctx.lineWidth = 1.1 * scaleRef;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - rx * 1.8, ey - ry * 1.8);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * pulse})`;
        ctx.beginPath();
        ctx.arc(ex, ey, e.size * scaleRef, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. T6 终极旗舰：浑天仪核心吸光坍缩（CHARGE 阶段向内吸入金色光线）
      if (sh.flagship === 2) {
        const core = transformShipUV(0.572, 0.412, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const coreBoost = 0.45 + 0.18 * Math.sin(state.time * 1.6) + combat.charge * 0.95 + combat.fireCore * 1.05;
        const rad = (58 + 30 * combat.charge + 20 * combat.fireCore) * scaleRef;
        const cg = ctx.createRadialGradient(core.x, core.y, 2, core.x, core.y, rad);
        cg.addColorStop(0.0, `rgba(255, 255, 255, ${Math.min(0.90, 0.44 * coreBoost)})`);
        cg.addColorStop(0.35, `rgba(56, 224, 255, ${Math.min(0.70, 0.36 * coreBoost)})`);
        cg.addColorStop(0.72, `rgba(251, 191, 36, ${Math.min(0.48, 0.26 * coreBoost)})`);
        cg.addColorStop(1.0, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(core.x, core.y, rad, 0, Math.PI * 2);
        ctx.fill();

        if (combat.phaseName === "CHARGE" && combat.charge > 0.08) {
          for (let r = 0; r < 10; r++) {
            const ang = (r / 10) * Math.PI * 2 + state.time * 0.8;
            const prog = (state.time * 2.4 + r * 0.1) % 1;
            const rOuter = (115 - prog * 95) * scaleRef;
            const rInner = Math.max(8 * scaleRef, rOuter - 28 * scaleRef);
            ctx.strokeStyle = `rgba(253, 224, 71, ${Math.sin(prog * Math.PI) * combat.charge * 0.82})`;
            ctx.lineWidth = 1.6 * scaleRef;
            ctx.beginPath();
            ctx.moveTo(core.x + Math.cos(ang) * rOuter, core.y + Math.sin(ang) * rOuter);
            ctx.lineTo(core.x + Math.cos(ang) * rInner, core.y + Math.sin(ang) * rInner);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    function drawCoronaTethersAndGyro(ctx, sh, w, h, bobX, bobY, roll, pitch, scaleRef, combat) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const over = state.action === "overcharge" ? 1.0 : 0.0;
      const brk = state.action === "shieldbreak" ? 1.0 : 0.0;
      const energy = 0.72 + 0.28 * Math.sin(state.time * 8.5) + combat.charge * 0.65 + combat.fireCore * 0.75 + over * 0.85;

      // 1. 分体浮空侧翼反重力电弧（战斗展开/T6 依次点亮输能时电弧变粗加亮）
      sh.tethers.forEach((t, idx) => {
        const p1 = transformShipUV(t.a.x, t.a.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const p2 = transformShipUV(t.b.x, t.b.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const segs = 5;

        const seqBoost = (sh.attackStyle === "doomsday" && combat.phaseName === "CHARGE")
          ? Math.max(0, Math.sin((combat.charge * 6.0 - idx * 0.55) * Math.PI)) * 0.9
          : 0;
        const eNow = energy + seqBoost;

        ctx.strokeStyle = over > 0.5
          ? `rgba(251, 191, 36, ${Math.min(0.75, 0.42 * eNow)})`
          : `rgba(56, 205, 255, ${Math.min(0.72, 0.36 * eNow)})`;
        ctx.lineWidth = ((sh.flagship > 0 ? 4.6 : 3.8) + state.wingExpand * 2.0 + seqBoost * 2.5) * scaleRef;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        for (let s = 1; s < segs; s++) {
          const frac = s / segs;
          const jitter = Math.sin(state.time * (26 + idx * 5) + s * 4.3 + idx) * ((3.4 + state.wingExpand * 1.8) * scaleRef) * Math.sin(frac * Math.PI);
          ctx.lineTo(p1.x + dx * frac + nx * jitter, p1.y + dy * frac + ny * jitter);
        }
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = `rgba(224, 248, 255, ${Math.min(0.98, 0.74 * eNow)})`;
        ctx.lineWidth = (1.35 + seqBoost * 1.1) * scaleRef;
        ctx.stroke();
      });

      // 2. 黄金陀螺环绕轴能流光点（过载/攻击时全速反旋）
      const orbitSpeed = (sh.flagship === 2 ? 0.90 : sh.flagship === 1 ? 1.20 : 1.70) + combat.charge * 2.6 + combat.fireCore * 3.0 + over * 3.8 - brk * 0.5;
      sh.gyros.forEach((g, gIdx) => {
        const gc = transformShipUV(g.x, g.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const dots = sh.flagship === 2 ? 5 : sh.flagship === 1 ? 4 : 3;
        for (let i = 0; i < dots; i++) {
          const dir = gIdx % 2 === 0 ? 1 : -1;
          const ang = state.time * orbitSpeed * dir + i * ((Math.PI * 2) / dots) + gIdx * 0.9;
          const rx = g.rx * scaleRef;
          const ry = g.ry * scaleRef;
          const gx = gc.x + Math.cos(ang) * rx * 0.72 - Math.sin(ang) * ry * 0.35;
          const gy = gc.y + Math.cos(ang) * rx * 0.25 + Math.sin(ang) * ry * 0.78;
          const glintR = (8.0 + 3.2 * Math.sin(state.time * 10 + i) + over * 4.5) * scaleRef;
          const gg = ctx.createRadialGradient(gx, gy, 0.5, gx, gy, glintR);
          gg.addColorStop(0, `rgba(254, 243, 199, ${Math.min(0.96, 0.65 * energy)})`);
          gg.addColorStop(0.4, `rgba(251, 191, 36, ${Math.min(0.75, 0.46 * energy)})`);
          gg.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(gx, gy, glintR, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // 3. 中轴晶格导轨能量脉冲
      if (combat.charge > 0.02 || combat.fireCore > 0.02) {
        const r1 = transformShipUV(sh.rail.start.x, sh.rail.start.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const r2 = transformShipUV(sh.rail.end.x, sh.rail.end.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const railPower = Math.max(combat.charge, combat.fireCore) * state.laser;
        const pulses = sh.flagship > 0 ? 4 : 3;
        for (let k = 0; k < pulses; k++) {
          const t = (state.time * (sh.flagship > 0 ? 2.6 : 3.6) + k / pulses) % 1;
          const px = r1.x + (r2.x - r1.x) * t;
          const py = r1.y + (r2.y - r1.y) * t;
          const pr = (sh.flagship > 0 ? 24 : 17) * scaleRef * (0.6 + 0.5 * railPower);
          const pg = ctx.createRadialGradient(px, py, 1, px, py, pr);
          pg.addColorStop(0, `rgba(255, 255, 255, ${0.92 * railPower})`);
          pg.addColorStop(0.35, `rgba(56, 224, 255, ${0.70 * railPower})`);
          pg.addColorStop(1, "rgba(14, 165, 233, 0)");
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    // 全船 3D 椭球六边形能量护盾（含定向点击受击 + 过载金青双层穹盾 + 破盾碎裂/再生）
    function drawHexShield(ctx, sh, center, rx, ry, angleRad, strength, combat, hitAge, w) {
      if (strength <= 0.01) return;

      const isOver = state.action === "overcharge";
      const isBreak = state.action === "shieldbreak";
      const breakCycle = (state.breakPhase % 3.2) / 3.2; // 0..0.45 碎裂告警, 0.45..1.0 再生修复波
      const isRegen = isBreak && breakCycle > 0.45;
      const regenProg = isRegen ? (breakCycle - 0.45) / 0.55 : 0;

      const combatBoost = combat.charge * 0.24 + combat.fireCore * 0.32;
      const hitBoost = hitAge >= 0 && hitAge < 1.25 ? Math.exp(-hitAge * 2.8) : 0;
      const breathe = 0.76 + 0.24 * Math.sin(state.time * (sh.flagship > 0 ? 1.8 : 2.8));
      let baseAlpha = Math.min(1, (0.44 + 0.20 * breathe + combatBoost * 0.34 + hitBoost * 0.50 + (isOver ? 0.38 : 0)) * strength);
      if (isBreak && !isRegen) {
        baseAlpha *= (0.35 + 0.35 * Math.abs(Math.sin(state.time * 28.0)));
      } else if (isRegen) {
        baseAlpha *= (0.28 + 0.72 * regenProg);
      }

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(angleRad);

      // 0. 外层柔光光晕
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.scale(1, ry / rx);
      const outerGlow = ctx.createRadialGradient(0, 0, rx * 0.78, 0, 0, rx * 1.13);
      outerGlow.addColorStop(0.0, "rgba(56, 189, 248, 0)");
      outerGlow.addColorStop(0.62, isOver
        ? `rgba(251, 191, 36, ${0.28 * baseAlpha})`
        : isBreak && !isRegen
          ? `rgba(244, 63, 94, ${0.24 * baseAlpha})`
          : `rgba(56, 189, 248, ${0.22 * baseAlpha})`);
      outerGlow.addColorStop(1.0, "rgba(14, 165, 233, 0)");
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(0, 0, rx * 1.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();

      // 1. 柔和菲涅尔内部体光
      ctx.save();
      ctx.scale(1, ry / rx);
      const bodyGrad = ctx.createRadialGradient(-rx * 0.08, -rx * 0.06, rx * 0.16, 0, 0, rx * 1.01);
      bodyGrad.addColorStop(0.0, "rgba(14, 165, 233, 0.02)");
      bodyGrad.addColorStop(0.54, isOver ? `rgba(251, 191, 36, ${0.12 * baseAlpha})` : `rgba(14, 165, 233, ${0.11 * baseAlpha})`);
      bodyGrad.addColorStop(0.84, isBreak && !isRegen ? `rgba(244, 63, 94, ${0.28 * baseAlpha})` : `rgba(56, 189, 248, ${0.32 * baseAlpha})`);
      bodyGrad.addColorStop(1.0, isOver ? `rgba(254, 243, 199, ${0.66 * baseAlpha})` : `rgba(186, 244, 255, ${0.58 * baseAlpha})`);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(-rx * 1.1, -rx * 1.1, rx * 2.2, rx * 2.2);
      ctx.restore();

      // 2. 全船 3D 弧面六边形蜂窝网格（支持定向点击坐标局部炸开 & 破盾碎裂再生）
      const hexR = Math.max(8.5, rx * sh.shield.hexScale);
      const stepX = hexR * 1.5;
      const stepY = hexR * Math.sqrt(3);
      const maxCol = Math.min(18, Math.ceil(rx / stepX) + 1);
      const maxRow = Math.min(12, Math.ceil(ry / stepY) + 1);
      ctx.lineWidth = Math.max(1.0, w * (sh.flagship === 2 ? 0.00105 : sh.flagship === 1 ? 0.0012 : 0.00145));

      const scanX = isRegen
        ? (-1.0 + regenProg * 2.15) * rx
        : ((state.time * (isOver ? 0.95 : sh.flagship > 0 ? 0.42 : 0.56)) % 2.2 - 1.1) * rx * 1.15;

      const hitPxX = state.hitLocalX * rx;
      const hitPxY = state.hitLocalY * ry;

      for (let col = -maxCol; col <= maxCol; col++) {
        for (let row = -maxRow; row <= maxRow; row++) {
          const hx = col * stepX;
          const hy = row * stepY + (Math.abs(col) % 2 ? stepY * 0.5 : 0);
          const nx = hx / rx;
          const ny = hy / ry;
          const r2 = nx * nx + ny * ny;
          if (r2 > 0.99) continue;

          // 破盾临界态：部分六边形随机熄灭碎裂；再生阶段从尾向艏逐格点亮
          const cellHash = Math.abs(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1;
          if (isBreak && !isRegen && cellHash > 0.44) continue;
          if (isRegen && hx > scanX + rx * 0.12) continue;

          const rimFactor = 0.22 + 0.78 * Math.pow(r2, 0.65);
          const dirBias = 0.78 + 0.22 * Math.max(-1, Math.min(1, nx));
          const scanGlow = Math.exp(-Math.pow((hx - scanX) / (rx * 0.18), 2));

          // 定向受击波纹：从真实点击坐标 (hitPxX, hitPxY) 向外扩散！
          const dHit = Math.hypot((hx - hitPxX) / rx, (hy - hitPxY) / ry);
          const hitGlow = hitBoost * Math.exp(-Math.pow(dHit - (hitAge * 1.25), 2) * 18.0);

          const cellAlpha = (0.48 * rimFactor + 0.58 * scanGlow + 0.95 * hitGlow) * dirBias * baseAlpha;
          if (cellAlpha < 0.035) continue;

          if (isBreak && !isRegen) {
            ctx.strokeStyle = cellHash < 0.18
              ? `rgba(251, 113, 133, ${Math.min(0.95, cellAlpha * 1.4)})`
              : `rgba(56, 189, 248, ${Math.min(0.70, cellAlpha)})`;
          } else if (isOver) {
            ctx.strokeStyle = scanGlow > 0.35 || hitGlow > 0.2
              ? `rgba(254, 243, 199, ${Math.min(0.98, cellAlpha * 1.15)})`
              : `rgba(251, 191, 36, ${Math.min(0.78, cellAlpha)})`;
          } else {
            ctx.strokeStyle = scanGlow > 0.42 || hitGlow > 0.18
              ? `rgba(186, 230, 253, ${Math.min(0.96, cellAlpha)})`
              : `rgba(56, 189, 248, ${Math.min(0.76, cellAlpha)})`;
          }

          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3;
            const vx = hx + Math.cos(ang) * hexR * 0.92;
            const vy = hy + Math.sin(ang) * hexR * 0.92;
            const vr2 = (vx / rx) ** 2 + (vy / ry) ** 2;
            const curve = 1.0 - vr2 * 0.10;
            if (k === 0) ctx.moveTo(vx * curve, vy * curve);
            else ctx.lineTo(vx * curve, vy * curve);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }

      // 3. 动态能量扫光弧带
      const waveGrad = ctx.createLinearGradient(scanX - rx * 0.20, 0, scanX + rx * 0.20, 0);
      waveGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      waveGrad.addColorStop(0.5, isOver ? `rgba(254, 243, 199, ${0.36 * baseAlpha})` : `rgba(186, 244, 255, ${0.28 * baseAlpha})`);
      waveGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = waveGrad;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);

      // 4. 定向受击能量涟漪 + 冲击闪点
      if (hitBoost > 0.02) {
        const waveR = rx * (0.06 + hitAge * 0.98);
        ctx.strokeStyle = `rgba(224, 248, 255, ${hitBoost * 0.96})`;
        ctx.lineWidth = Math.max(2, w * 0.0038 * hitBoost);
        ctx.beginPath();
        ctx.arc(hitPxX, hitPxY, waveR, 0, Math.PI * 2);
        ctx.stroke();

        const flashR = rx * 0.14 * hitBoost;
        const fg = ctx.createRadialGradient(hitPxX, hitPxY, 1, hitPxX, hitPxY, flashR);
        fg.addColorStop(0, `rgba(255, 255, 255, ${hitBoost * 0.95})`);
        fg.addColorStop(0.45, `rgba(56, 224, 255, ${hitBoost * 0.65})`);
        fg.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(hitPxX, hitPxY, flashR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 破盾态：表面短路乱窜电弧
      if (isBreak && !isRegen) {
        for (let a = 0; a < 4; a++) {
          const ax = Math.sin(state.time * 13 + a * 3.1) * rx * 0.65;
          const ay = Math.cos(state.time * 17 + a * 2.7) * ry * 0.55;
          ctx.strokeStyle = `rgba(251, 113, 133, 0.85)`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax + Math.sin(state.time * 45 + a) * 24, ay + Math.cos(state.time * 38 + a) * 18);
          ctx.lineTo(ax + Math.cos(state.time * 33 + a) * 42, ay - Math.sin(state.time * 41 + a) * 24);
          ctx.stroke();
        }
      }

      ctx.restore();

      // 5. 360° 全周菲涅尔主轮廓光环（破盾时呈虚线残缺，过载时亮起金青双环）
      ctx.globalCompositeOperation = "lighter";
      if (isBreak && !isRegen) ctx.setLineDash([18, 12, 8, 14]);
      ctx.strokeStyle = isBreak && !isRegen
        ? `rgba(251, 113, 133, ${0.65 * baseAlpha})`
        : `rgba(56, 189, 248, ${0.58 * baseAlpha})`;
      ctx.lineWidth = Math.max(3.0, w * 0.0052);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = isOver ? `rgba(254, 243, 199, ${0.95 * baseAlpha})` : `rgba(224, 242, 254, ${0.88 * baseAlpha})`;
      ctx.lineWidth = Math.max(1.3, w * 0.0018);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 旗舰 & 过载态：外层金色日冕双层谐振边
      if (sh.flagship > 0 || isOver) {
        ctx.strokeStyle = `rgba(251, 191, 36, ${(isOver ? 0.62 : sh.flagship === 2 ? 0.34 : 0.22) * baseAlpha})`;
        ctx.lineWidth = Math.max(1.4, w * (isOver ? 0.0028 : 0.0018));
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 1.032, ry * 1.032, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 舰艏迎风面强化弧光
      ctx.strokeStyle = `rgba(224, 242, 254, ${0.55 * baseAlpha})`;
      ctx.lineWidth = Math.max(2.0, w * 0.0028);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.995, ry * 0.995, 0, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();

      ctx.restore();
    }

    // 分级攻击主炮渲染（T1 三连脉冲 / T2 穿甲狙击残影 / T3 棱镜持续 / T4 双螺旋纠缠 / T5 副炮齐射 / T6 末日冲击环+散热）
    function drawPrismLaser(ctx, sh, w, h, bobX, bobY, roll, pitch, combat, scaleRef) {
      const charge = combat.charge * state.laser;
      const coreP = combat.fireCore * state.laser;
      const afterP = combat.afterimage * state.laser;
      const ventP = combat.venting * state.laser;
      if ((charge <= 0.01 && coreP <= 0.01 && afterP <= 0.01 && ventP <= 0.01) || state.laser <= 0.01) return;

      const pFocal = transformShipUV(sh.focal.x, sh.focal.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
      const prongs = sh.prongs.map((pt) => transformShipUV(pt.x, pt.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY));

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";

      // 1. 舰艏分叉导轨向焦点汇聚电弧
      const convIntensity = Math.max(charge, coreP);
      if (convIntensity > 0.02) {
        prongs.forEach((pt, idx) => {
          const activeProng = sh.attackStyle === "burst3" ? (combat.burstIdx % 2 === idx % 2 ? 1.0 : 0.45) : 1.0;
          ctx.strokeStyle = `rgba(56, 224, 255, ${0.74 * convIntensity * activeProng})`;
          ctx.lineWidth = (sh.flagship > 0 ? 4.2 : 3.0) * scaleRef * convIntensity;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pFocal.x, pFocal.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * convIntensity * activeProng})`;
          ctx.lineWidth = 1.3 * scaleRef * convIntensity;
          ctx.stroke();
        });

        const ringR = (sh.flagship === 2 ? 38 : sh.flagship === 1 ? 28 : 19) * scaleRef * (1.35 - charge * 0.50);
        const cg = ctx.createRadialGradient(pFocal.x, pFocal.y, 1, pFocal.x, pFocal.y, ringR * 1.9);
        cg.addColorStop(0, `rgba(255, 255, 255, ${0.96 * convIntensity})`);
        cg.addColorStop(0.32, `rgba(56, 224, 255, ${0.74 * convIntensity})`);
        cg.addColorStop(0.68, `rgba(251, 191, 36, ${0.42 * convIntensity})`);
        cg.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(pFocal.x, pFocal.y, ringR * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(254, 243, 199, ${0.84 * convIntensity})`;
        ctx.lineWidth = (sh.flagship > 0 ? 2.4 : 1.7) * scaleRef;
        ctx.beginPath();
        ctx.arc(pFocal.x, pFocal.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2. T2 狙击冷白残影拉丝
      if (afterP > 0.02) {
        const beamLen = scaleRef * sh.beamLen;
        const endX = battle ? battle.goal.x : pFocal.x + FIRE_DX * beamLen;
        const endY = battle ? battle.goal.y : pFocal.y + FIRE_DY * beamLen;
        if (battle) battle.contact();
        ctx.strokeStyle = `rgba(186, 244, 255, ${0.55 * afterP})`;
        ctx.lineWidth = 2.6 * scaleRef * afterP;
        ctx.beginPath();
        ctx.moveTo(pFocal.x, pFocal.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }

      // 3. 主聚焦激光束
      if (coreP > 0.02) {
        const beamLen = scaleRef * sh.beamLen;
        const endX = battle ? battle.goal.x : pFocal.x + FIRE_DX * beamLen;
        const endY = battle ? battle.goal.y : pFocal.y + FIRE_DY * beamLen;
        if (battle) battle.contact();
        const coreW = sh.beamW * scaleRef * (0.72 + 0.48 * coreP);

        // 最外层淡金日冕辉光
        ctx.strokeStyle = `rgba(251, 191, 36, ${(sh.flagship > 0 ? 0.34 : 0.22) * coreP})`;
        ctx.lineWidth = coreW * (sh.flagship === 2 ? 5.6 : 4.6);
        ctx.beginPath();
        ctx.moveTo(pFocal.x, pFocal.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 外层青蓝扩散辉光
        ctx.strokeStyle = `rgba(14, 165, 233, ${0.50 * coreP})`;
        ctx.lineWidth = coreW * 3.2;
        ctx.beginPath();
        ctx.moveTo(pFocal.x, pFocal.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 中层高亮青色光束
        ctx.strokeStyle = `rgba(56, 224, 255, ${0.86 * coreP})`;
        ctx.lineWidth = coreW * 1.70;
        ctx.beginPath();
        ctx.moveTo(pFocal.x, pFocal.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // 内层白热核心
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.99 * coreP})`;
        ctx.lineWidth = coreW * 0.72;
        ctx.beginPath();
        ctx.moveTo(pFocal.x, pFocal.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // T4 专属：双螺旋纠缠激光带（沿主光束高速旋转缠绕）
        if (sh.attackStyle === "helix") {
          const perpX = -FIRE_DY;
          const perpY = FIRE_DX;
          for (let strand = 0; strand < 2; strand++) {
            ctx.strokeStyle = strand === 0
              ? `rgba(253, 224, 71, ${0.82 * coreP})`
              : `rgba(125, 235, 255, ${0.88 * coreP})`;
            ctx.lineWidth = 2.4 * scaleRef;
            ctx.beginPath();
            const steps = 36;
            for (let s = 0; s <= steps; s++) {
              const frac = s / steps;
              const dist = beamLen * frac;
              const amp = coreW * 2.2 * Math.min(1, frac * 5.0);
              const wave = Math.sin(frac * 24.0 - state.time * 28.0 + strand * Math.PI) * amp;
              const hx = pFocal.x + FIRE_DX * dist + perpX * wave;
              const hy = pFocal.y + FIRE_DY * dist + perpY * wave;
              if (s === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.stroke();
          }
        }

        // T5/T6 旗舰专属：沿光束推出的金色日冕冲击环
        if (sh.flagship > 0) {
          const ringCount = sh.flagship === 2 ? 5 : 3;
          for (let r = 0; r < ringCount; r++) {
            const prog = (state.time * 2.3 + r / ringCount) % 1;
            const rxPos = pFocal.x + FIRE_DX * (beamLen * 0.75 * prog);
            const ryPos = pFocal.y + FIRE_DY * (beamLen * 0.75 * prog);
            const rad = coreW * (1.8 + prog * (sh.flagship === 2 ? 3.0 : 2.1));
            const alpha = (1 - prog) * coreP * 0.88;
            ctx.save();
            ctx.translate(rxPos, ryPos);
            ctx.rotate(FIRE_ANGLE_SCREEN);
            ctx.strokeStyle = `rgba(253, 224, 71, ${alpha})`;
            ctx.lineWidth = (2.3 + (1 - prog) * 1.8) * scaleRef;
            ctx.beginPath();
            ctx.ellipse(0, 0, rad * 0.34, rad, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 炮口爆发耀斑
        const flareR = coreW * (sh.flagship === 2 ? 4.8 : 4.0);
        const fg = ctx.createRadialGradient(pFocal.x, pFocal.y, 1, pFocal.x, pFocal.y, flareR);
        fg.addColorStop(0, `rgba(255, 255, 255, ${0.99 * coreP})`);
        fg.addColorStop(0.26, `rgba(125, 235, 255, ${0.82 * coreP})`);
        fg.addColorStop(0.60, `rgba(251, 191, 36, ${0.42 * coreP})`);
        fg.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(pFocal.x, pFocal.y, flareR, 0, Math.PI * 2);
        ctx.fill();

        // 沿光束飞溅的高速脉冲粒子
        const pCount = sh.flagship === 2 ? 12 : sh.flagship === 1 ? 9 : 6;
        for (let i = 0; i < pCount; i++) {
          const prog = (state.time * 5.8 + i / pCount) % 1;
          const spread = Math.sin(state.time * 40 + i * 11) * coreW * 2.2;
          const px = pFocal.x + FIRE_DX * beamLen * prog - FIRE_DY * spread;
          const py = pFocal.y + FIRE_DY * beamLen * prog + FIRE_DX * spread;
          const fade = (1 - prog) * coreP;
          ctx.strokeStyle = `rgba(224, 248, 255, ${fade * 0.92})`;
          ctx.lineWidth = 1.6 * scaleRef;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - FIRE_DX * 16 * scaleRef, py - FIRE_DY * 16 * scaleRef);
          ctx.stroke();
        }

        // T5/T6 旗舰：舷侧副炮塔交替点防齐射
        if (sh.turrets && sh.turrets.length > 0 && combat.fireSide > 0.05) {
          sh.turrets.forEach((tu, idx) => {
            const pulse = Math.max(0, Math.sin(state.time * 15.0 + idx * 1.7));
            const tp = combat.fireSide * (0.35 + 0.65 * pulse) * state.laser;
            if (tp < 0.08) return;
            const orig = transformShipUV(tu.x, tu.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
            const tLen = scaleRef * 340;
            ctx.strokeStyle = `rgba(56, 224, 255, ${0.68 * tp})`;
            ctx.lineWidth = 3.2 * scaleRef * tp;
            ctx.beginPath();
            ctx.moveTo(orig.x, orig.y);
            ctx.lineTo(orig.x + FIRE_DX * tLen, orig.y + FIRE_DY * tLen);
            ctx.stroke();

            ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * tp})`;
            ctx.lineWidth = 1.1 * scaleRef * tp;
            ctx.stroke();
          });
        }
      }

      // 4. T6 终极旗舰第四阶段：炮口过热淡金散热微粒
      if (ventP > 0.02) {
        for (let v = 0; v < 9; v++) {
          const prog = (state.time * 1.4 + v * 0.111) % 1;
          const vx = pFocal.x + Math.cos(v * 2.1 + state.time) * 32 * scaleRef * prog;
          const vy = pFocal.y - prog * 48 * scaleRef + Math.sin(v * 3.3) * 14 * scaleRef;
          const vr = (7 + prog * 14) * scaleRef;
          const vg = ctx.createRadialGradient(vx, vy, 1, vx, vy, vr);
          vg.addColorStop(0, `rgba(254, 243, 199, ${0.42 * ventP * (1 - prog)})`);
          vg.addColorStop(0.5, `rgba(251, 191, 36, ${0.22 * ventP * (1 - prog)})`);
          vg.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = vg;
          ctx.beginPath();
          ctx.arc(vx, vy, vr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    function drawBackground(dt) {
      const w = bgCanvas.width;
      const h = bgCanvas.height;
      bgCtx.clearRect(0, 0, w, h);

      if (state.backdrop !== "space") return;

      const sh = currentShip();
      const scaleSlow = sh.flagship === 2 ? 0.38 : sh.flagship === 1 ? 0.56 : 1.0;
      const warpMult = state.action === "warp" ? 4.2 : 1.0;
      const spd = (0.32 + state.speed * 1.25 * thrustMult()) * scaleSlow * warpMult;

      for (const s of starsFar) {
        s.x = (s.x + VX_DIR * 0.022 * spd * dt + 1) % 1;
        s.y = (s.y + VY_DIR * 0.022 * spd * dt + 1) % 1;
        const tw = 0.72 + 0.28 * Math.sin(state.time * 2.4 + s.phase);
        bgCtx.fillStyle = `rgba(186, 230, 253, ${s.alpha * tw})`;
        bgCtx.beginPath();
        bgCtx.arc((s.x - state.smoothX * 0.012) * w, (s.y - state.smoothY * 0.012) * h, s.size, 0, Math.PI * 2);
        bgCtx.fill();
      }
      bgCtx.lineCap = "round";
      for (const s of starsNear) {
        s.x = (s.x + VX_DIR * s.speed * spd * dt + 1) % 1;
        s.y = (s.y + VY_DIR * s.speed * spd * dt + 1) % 1;
        const px = (s.x - state.smoothX * 0.028) * w;
        const py = (s.y - state.smoothY * 0.028) * h;
        const len = s.len * (0.45 + 0.85 * spd);
        bgCtx.strokeStyle = `rgba(125, 211, 252, ${s.alpha * 0.75})`;
        bgCtx.lineWidth = 1.25;
        bgCtx.beginPath();
        bgCtx.moveTo(px, py);
        bgCtx.lineTo(px - VX_DIR * len, py - VY_DIR * len);
        bgCtx.stroke();
      }
    }

    function drawFxLayer(dt, bobX, bobY, roll, pitch, combat, warp) {
      const sh = currentShip();
      const w = fxCanvas.width;
      const h = fxCanvas.height;
      const scaleRef = w / 960;
      if (battle) battle.prepare(w, h); else fxCtx.clearRect(0, 0, w, h);

      if (state.mode !== 0) return;

      // 0. 跃迁折跃门 / 极速流光层
      drawWarpPortal(fxCtx, sh, w, h, scaleRef, warp);

      // 1. 尾部推进器辉光 + 离子火星（旗舰破门未露尾喷时不画）
      if (warp.clipU < 0.08) {
        for (const nz of sh.nozzles) {
          const pos = transformShipUV(nz.x, nz.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          drawThrusterPlume(fxCtx, pos, nz.r, scaleRef, combat, warp);
        }

        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        fxCtx.lineCap = "round";
        const tm = thrustMult();
        for (const sp of sparks) {
          sp.p = (sp.p + dt * sp.speed * (0.55 + state.speed * tm)) % 1;
          const fade = (1 - sp.p) * Math.sin(sp.p * Math.PI) * sp.bright * Math.min(1.25, 0.30 + state.speed * tm);
          const pt = transformShipUV(
            sp.sx + VX_DIR * sp.p * sp.dist - VY_DIR * sp.spread,
            sp.sy + VY_DIR * sp.p * sp.dist * 1.7 + VX_DIR * sp.spread,
            w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY
          );
          const tail = 10 * scaleRef * (0.45 + state.speed * tm * 0.85);
          fxCtx.strokeStyle = `rgba(56, 205, 255, ${fade * 0.88})`;
          fxCtx.lineWidth = 1.7 * scaleRef;
          fxCtx.beginPath();
          fxCtx.moveTo(pt.x, pt.y);
          fxCtx.lineTo(pt.x - VX_DIR * tail, pt.y - VY_DIR * tail);
          fxCtx.stroke();
        }
        fxCtx.restore();
      }

      // 2. 航行警示灯 + 旗舰伴飞编队 + T6 吸光坍缩
      drawScaleAndBeacons(fxCtx, sh, w, h, bobX, bobY, roll, pitch, scaleRef, combat);

      // 3. 分体浮空侧翼反重力电弧 + 黄金陀螺环能流 + 中轴晶格充能
      if (warp.clipU < 0.28) {
        drawCoronaTethersAndGyro(fxCtx, sh, w, h, bobX, bobY, roll, pitch, scaleRef, combat);
      }

      // 4. 全船 3D 椭球六边形能量护盾（跃迁刚出场时随进度淡入）
      const shieldAlphaScale = warp.active ? Math.min(1, Math.max(0, (warp.progress - 0.38) / 0.30)) : 1.0;
      const shieldCenter = transformShipUV(sh.shield.cx, sh.shield.cy, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
      const hitAge = state.time - state.shieldHitTime;
      drawHexShield(
        fxCtx,
        sh,
        shieldCenter,
        w * sh.shield.rxW,
        h * sh.shield.ryH,
        FIRE_ANGLE_SCREEN + roll * 0.85,
        state.shield * shieldAlphaScale,
        combat,
        hitAge,
        w
      );

      // 5. 分级攻击主炮 + 副炮齐射 + T6 散热
      drawPrismLaser(fxCtx, sh, w, h, bobX, bobY, roll, pitch, combat, scaleRef);
    }

    let lastTs = performance.now();
    function animate(ts) {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      state.time += dt;

      const sh = currentShip();
      // 分体浮空翼战斗展开平滑插值（攻击/过载时向外微展，冲刺时向内微收）
      const targetWing = (state.time - state.manualFireTime < sh.cycle) ? 1.0
        : (state.thrustMode === "sprint" ? -0.45 : 0.0);
      state.wingExpand += (targetWing - state.wingExpand) * (1 - Math.exp(-dt * 4.5));
      let targetX = 0;
      let targetY = 0;
      const cruiseSpd = sh.flagship === 2 ? 0.52 : sh.flagship === 1 ? 0.72 : 1.0;
      if (state.autoCruise) {
        targetX = Math.sin(state.time * 1.45 * cruiseSpd) * 0.84;
        targetY = Math.cos(state.time * 1.05 * cruiseSpd) * 0.64;
        if (state.pointerActive) {
          targetX = targetX * 0.28 + state.pointerX * 0.96;
          targetY = targetY * 0.28 + state.pointerY * 0.96;
        }
      } else {
        targetX = state.pointerX;
        targetY = state.pointerY;
      }

      const damping = sh.flagship === 2 ? 3.2 : sh.flagship === 1 ? 4.6 : 7.5;
      const lerp = 1 - Math.exp(-dt * damping);
      state.smoothX += (targetX - state.smoothX) * lerp;
      state.smoothY += (targetY - state.smoothY) * lerp;

      const combat = computeCombatState();
      const warp = computeWarpState(sh);

      const recoilX = -FIRE_DX * combat.recoil * sh.recoilScale;
      const recoilY = -FIRE_DY * combat.recoil * sh.recoilScale;
      const hitAge = state.time - state.shieldHitTime;
      const hitShake = (hitAge >= 0 && hitAge < 0.35)
        ? Math.exp(-hitAge * 10.5) * Math.sin(hitAge * 58.0) * (sh.flagship > 0 ? 0.0025 : 0.006)
        : 0;
      const titanRumble = (sh.flagship > 0 && combat.fireCore > 0.2)
        ? Math.sin(state.time * 75.0) * 0.0016 * combat.fireCore * sh.flagship
        : 0;

      const bobX = Math.cos(state.time * 1.55 * sh.bobFreq) * 0.005 * sh.bobAmp + recoilX + warp.offsetX;
      const bobY = Math.sin(state.time * 1.95 * sh.bobFreq) * 0.0095 * sh.bobAmp + recoilY + hitShake + titanRumble + warp.offsetY;
      const roll = state.smoothX * 0.045 * state.tilt;
      const pitch = state.smoothY * 0.038 * state.tilt;

      if (!battle) drawBackground(dt);

      if (glReady) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform2f(uniforms.uView, state.smoothX, state.smoothY);
        gl.uniform2f(uniforms.uBob, bobX, bobY);
        gl.uniform1f(uniforms.uTime, state.time);
        gl.uniform1f(uniforms.uParallax, state.parallax);
        gl.uniform1f(uniforms.uTilt, state.tilt);
        gl.uniform1f(uniforms.uLight, state.light);
        gl.uniform1f(uniforms.uSpeed, state.speed * thrustMult());
        gl.uniform1f(uniforms.uFlash, Math.max(combat.flash * state.laser, warp.brakeFlash * 0.7));
        gl.uniform1f(uniforms.uAspect, Math.max(0.5, glCanvas.width / Math.max(1, glCanvas.height)));
        gl.uniform1f(uniforms.uWingExpand, state.wingExpand);
        gl.uniform1f(uniforms.uWarpClip, warp.clipU);
        gl.uniform1f(uniforms.uWarpStretch, warp.stretch);
        gl.uniform1f(uniforms.uOvercharge, state.action === "overcharge" ? 1.0 : 0.0);
        gl.uniform1i(uniforms.uMode, state.mode);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      drawFxLayer(dt, bobX, bobY, roll, pitch, combat, warp);

    }

    let raf=0,dead=false,active=true;
    function fallback(){
      glReady=false;cancelAnimationFrame(raf);poster.hidden=false;
      for(const c of [bgCanvas,glCanvas,fxCanvas])c.hidden=true;
    }
    function run(t){
      if(!active||dead||!glReady)return;
      try{animate(t);raf=requestAnimationFrame(run)}catch(err){console.warn(err);fallback()}
    }
    const observer=window.ResizeObserver?new ResizeObserver(resizeCanvases):null;
    observer?.observe(stage);
    glCanvas.addEventListener("webglcontextlost",fallback);
    if(gl)Promise.all(["color","maps"].map(k=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=ship.base+k+".webp";
    }))).then(pair=>{
      if(dead)return;
      resizeCanvases();rebuildSparks();initWebGL([pair]);
      if(gl.getError()!==gl.NO_ERROR)return fallback();
      if(active){poster.hidden=true;raf=requestAnimationFrame(run)}
    }).catch(fallback);
    return {
      setActive(on){
        if(active===on)return;
        active=on;
        cancelAnimationFrame(raf);
        if(active&&glReady&&!dead){poster.hidden=true;raf=requestAnimationFrame(run)}
      },
      reset(){state.manualFireTime=state.shieldHitTime=-10},
      shield(ratio){state.shield=Math.min(1,Math.max(0,ratio))},
      fire(){if(state.time-state.manualFireTime>=ship.fireEnd)state.manualFireTime=state.time},
      hit(){state.shieldHitTime=state.time;state.hitLocalX=battle ? .55 : -.65;state.hitLocalY=battle?0:Math.random()*.6-.3},
      destroy(){dead=true;cancelAnimationFrame(raf);observer?.disconnect();stage.replaceChildren();gl?.getExtension("WEBGL_lose_context")?.loseContext()}
    }
}
UI.AngelFx={mount, nameOf: tier => fleet[tier - 1]?.name || ""};
})(window.NSK.UI);
