(function(UI){
"use strict";
const fleet={
  "miner_frigate": {
    "id": "t1",
    "tier": "T1",
    "name": "拓岩级工业护卫舰",
    "shortName": "T1 拓岩级",
    "badge": "小型专用采矿船 · 太空叉车构型",
    "subtitle": "单束冰蓝聚焦采矿光束 + 前置防撞叉电弧 + 气泡舱探照灯 + 尾部敞口矿斗 + 辅助无人机 + 合成音效",
    "astRadius": 22,
    "beamEmitters": [
      {
        "x": 0.314,
        "y": 0.708
      }
    ],
    "coreEmitter": {
      "x": 0.314,
      "y": 0.708
    },
    "miningTarget": {
      "x": 0.095,
      "y": 0.855
    },
    "intakeEnd": {
      "x": 0.32,
      "y": 0.705
    },
    "trenchArcs": [
      {
        "ax": 0.215,
        "ay": 0.725,
        "bx": 0.34,
        "by": 0.84,
        "weight": 0.78
      }
    ],
    "crushers": [
      {
        "x": 0.314,
        "y": 0.708
      }
    ],
    "drum1": [
      0.314,
      0.708,
      0.042
    ],
    "drum2": [
      -1,
      -1,
      0.001
    ],
    "steamVents": [
      {
        "x": 0.495,
        "y": 0.245,
        "dir": -1
      },
      {
        "x": 0.618,
        "y": 0.56,
        "dir": 1
      }
    ],
    "beacons": [
      {
        "x": 0.464,
        "y": 0.145,
        "phase": 0
      },
      {
        "x": 0.474,
        "y": 0.115,
        "phase": 1.5
      },
      {
        "x": 0.342,
        "y": 0.26,
        "phase": 3
      },
      {
        "x": 0.768,
        "y": 0.422,
        "phase": 4.5
      }
    ],
    "thrusters": [
      {
        "x": 0.798,
        "y": 0.382,
        "size": 0.92
      },
      {
        "x": 0.804,
        "y": 0.455,
        "size": 0.88
      }
    ],
    "searchlights": [
      {
        "x": 0.365,
        "y": 0.315,
        "baseAng": 2.38,
        "sweep": 0.22,
        "speed": 0.85,
        "phase": 0,
        "len": 155,
        "spread": 0.2,
        "warm": true
      }
    ],
    "orePods": [
      {
        "x": 0.625,
        "y": 0.245
      },
      {
        "x": 0.665,
        "y": 0.215
      },
      {
        "x": 0.705,
        "y": 0.24
      },
      {
        "x": 0.675,
        "y": 0.268
      }
    ],
    "shieldZones": [
      {
        "x": 0.205,
        "y": 0.72,
        "nx": -0.8,
        "ny": 0.6
      },
      {
        "x": 0.33,
        "y": 0.85,
        "nx": -0.7,
        "ny": -0.7
      }
    ],
    "droneCount": 1,
    "base": "assets/ships/fx/miner_frigate/",
    "gas": false
  },
  "miner_destroyer": {
    "id": "t2",
    "tier": "T2",
    "name": "凿岩级工业驱逐舰",
    "shortName": "T2 凿岩级",
    "badge": "强化采集平台 · 盾构机双钳构型",
    "subtitle": "双束裂解光束 + 外露巨型齿状滚筒着色器转动 + 双钳电弧 + 侧挂模块矿箱灯带 + 双无人机 + 合成音效",
    "astRadius": 25,
    "beamEmitters": [
      {
        "x": 0.282,
        "y": 0.532
      },
      {
        "x": 0.405,
        "y": 0.648
      }
    ],
    "coreEmitter": {
      "x": 0.33,
      "y": 0.632
    },
    "miningTarget": {
      "x": 0.085,
      "y": 0.815
    },
    "intakeEnd": {
      "x": 0.345,
      "y": 0.62
    },
    "trenchArcs": [
      {
        "ax": 0.185,
        "ay": 0.645,
        "bx": 0.345,
        "by": 0.795,
        "weight": 1
      },
      {
        "ax": 0.282,
        "ay": 0.532,
        "bx": 0.405,
        "by": 0.648,
        "weight": 0.95
      }
    ],
    "crushers": [
      {
        "x": 0.32,
        "y": 0.64
      },
      {
        "x": 0.36,
        "y": 0.605
      }
    ],
    "drum1": [
      0.328,
      0.635,
      0.082
    ],
    "drum2": [
      -1,
      -1,
      0.001
    ],
    "steamVents": [
      {
        "x": 0.445,
        "y": 0.295,
        "dir": -1
      },
      {
        "x": 0.665,
        "y": 0.535,
        "dir": 1
      }
    ],
    "beacons": [
      {
        "x": 0.55,
        "y": 0.19,
        "phase": 0
      },
      {
        "x": 0.592,
        "y": 0.11,
        "phase": 1.2
      },
      {
        "x": 0.553,
        "y": 0.252,
        "phase": 2.4
      },
      {
        "x": 0.598,
        "y": 0.292,
        "phase": 3.6
      }
    ],
    "thrusters": [
      {
        "x": 0.722,
        "y": 0.118,
        "size": 1.05
      },
      {
        "x": 0.768,
        "y": 0.195,
        "size": 0.95
      },
      {
        "x": 0.852,
        "y": 0.25,
        "size": 1.15
      },
      {
        "x": 0.855,
        "y": 0.315,
        "size": 1.02
      }
    ],
    "searchlights": [
      {
        "x": 0.525,
        "y": 0.315,
        "baseAng": 2.52,
        "sweep": 0.24,
        "speed": 0.72,
        "phase": 0,
        "len": 185,
        "spread": 0.22,
        "warm": false
      },
      {
        "x": 0.575,
        "y": 0.355,
        "baseAng": 2.45,
        "sweep": 0.22,
        "speed": 0.6,
        "phase": 2,
        "len": 175,
        "spread": 0.2,
        "warm": true
      }
    ],
    "orePods": [
      {
        "x": 0.382,
        "y": 0.295
      },
      {
        "x": 0.435,
        "y": 0.252
      },
      {
        "x": 0.485,
        "y": 0.212
      },
      {
        "x": 0.658,
        "y": 0.595
      },
      {
        "x": 0.718,
        "y": 0.545
      },
      {
        "x": 0.768,
        "y": 0.502
      }
    ],
    "shieldZones": [
      {
        "x": 0.165,
        "y": 0.625,
        "nx": -0.82,
        "ny": 0.58
      },
      {
        "x": 0.345,
        "y": 0.805,
        "nx": -0.75,
        "ny": -0.66
      }
    ],
    "droneCount": 2,
    "base": "assets/ships/fx/miner_destroyer/",
    "gas": false
  },
  "miner_cruiser": {
    "id": "t3",
    "tier": "T3",
    "name": "岩脊级工业巡洋舰",
    "shortName": "T3 岩脊级",
    "badge": "大型作业驳船 · 推土铲三联采矿臂",
    "subtitle": "三联液压臂汇聚采矿光束 + 右舷三联圆柱破碎仓 + 舰桥龙门探照灯 + 3 架无人机群 + 偏导护盾 + 合成音效",
    "astRadius": 26,
    "beamEmitters": [
      {
        "x": 0.082,
        "y": 0.818
      },
      {
        "x": 0.148,
        "y": 0.875
      },
      {
        "x": 0.212,
        "y": 0.935
      }
    ],
    "coreEmitter": {
      "x": 0.148,
      "y": 0.875
    },
    "miningTarget": {
      "x": 0.045,
      "y": 0.922
    },
    "intakeEnd": {
      "x": 0.635,
      "y": 0.655
    },
    "trenchArcs": [
      {
        "ax": 0.082,
        "ay": 0.818,
        "bx": 0.148,
        "by": 0.875,
        "weight": 0.9
      },
      {
        "ax": 0.148,
        "ay": 0.875,
        "bx": 0.212,
        "by": 0.935,
        "weight": 0.9
      }
    ],
    "crushers": [
      {
        "x": 0.635,
        "y": 0.655
      },
      {
        "x": 0.715,
        "y": 0.585
      },
      {
        "x": 0.795,
        "y": 0.515
      }
    ],
    "drum1": [
      0.635,
      0.655,
      0.055
    ],
    "drum2": [
      0.715,
      0.585,
      0.055
    ],
    "steamVents": [
      {
        "x": 0.468,
        "y": 0.245,
        "dir": -1
      },
      {
        "x": 0.635,
        "y": 0.755,
        "dir": 1
      },
      {
        "x": 0.72,
        "y": 0.685,
        "dir": 1
      },
      {
        "x": 0.795,
        "y": 0.615,
        "dir": 1
      }
    ],
    "beacons": [
      {
        "x": 0.39,
        "y": 0.045,
        "phase": 0
      },
      {
        "x": 0.37,
        "y": 0.085,
        "phase": 1
      },
      {
        "x": 0.308,
        "y": 0.195,
        "phase": 2
      },
      {
        "x": 0.415,
        "y": 0.175,
        "phase": 3
      },
      {
        "x": 0.562,
        "y": 0.125,
        "phase": 4
      }
    ],
    "thrusters": [
      {
        "x": 0.768,
        "y": 0.125,
        "size": 1.15
      },
      {
        "x": 0.81,
        "y": 0.195,
        "size": 1.05
      },
      {
        "x": 0.855,
        "y": 0.235,
        "size": 1.05
      },
      {
        "x": 0.912,
        "y": 0.268,
        "size": 1.2
      },
      {
        "x": 0.918,
        "y": 0.375,
        "size": 1.05
      }
    ],
    "searchlights": [
      {
        "x": 0.345,
        "y": 0.295,
        "baseAng": 2.25,
        "sweep": 0.28,
        "speed": 0.62,
        "phase": 0,
        "len": 180,
        "spread": 0.24,
        "warm": true
      },
      {
        "x": 0.535,
        "y": 0.315,
        "baseAng": 1.95,
        "sweep": 0.24,
        "speed": 0.55,
        "phase": 2.4,
        "len": 165,
        "spread": 0.22,
        "warm": false
      }
    ],
    "orePods": [
      {
        "x": 0.635,
        "y": 0.655
      },
      {
        "x": 0.635,
        "y": 0.715
      },
      {
        "x": 0.635,
        "y": 0.775
      },
      {
        "x": 0.715,
        "y": 0.585
      },
      {
        "x": 0.715,
        "y": 0.645
      },
      {
        "x": 0.715,
        "y": 0.705
      },
      {
        "x": 0.795,
        "y": 0.515
      },
      {
        "x": 0.795,
        "y": 0.575
      },
      {
        "x": 0.795,
        "y": 0.635
      }
    ],
    "shieldZones": [
      {
        "x": 0.155,
        "y": 0.645,
        "nx": -0.82,
        "ny": 0.57
      },
      {
        "x": 0.265,
        "y": 0.725,
        "nx": -0.78,
        "ny": 0.62
      },
      {
        "x": 0.365,
        "y": 0.795,
        "nx": -0.72,
        "ny": 0.69
      }
    ],
    "droneCount": 3,
    "base": "assets/ships/fx/miner_cruiser/",
    "gas": false
  },
  "miner_battleship": {
    "id": "t4",
    "tier": "T4",
    "name": "巨像级工业战列舰",
    "shortName": "T4 巨像级",
    "badge": "U 型吞矿干船坞 · 等离子裂解母船",
    "subtitle": "双螺旋裂解光束 + 龙门探照灯 + 采矿无人机群 + 两翼矿仓装填灯 + 滚筒着色器转动 + 偏导护盾 + 合成音效",
    "astRadius": 30,
    "beamEmitters": [
      {
        "x": 0.258,
        "y": 0.68
      },
      {
        "x": 0.312,
        "y": 0.742
      }
    ],
    "coreEmitter": {
      "x": 0.408,
      "y": 0.548
    },
    "miningTarget": {
      "x": 0.072,
      "y": 0.858
    },
    "intakeEnd": {
      "x": 0.615,
      "y": 0.42
    },
    "trenchArcs": [
      {
        "ax": 0.258,
        "ay": 0.68,
        "bx": 0.324,
        "by": 0.742,
        "weight": 1.15
      },
      {
        "ax": 0.358,
        "ay": 0.625,
        "bx": 0.402,
        "by": 0.668,
        "weight": 0.85
      },
      {
        "ax": 0.408,
        "ay": 0.52,
        "bx": 0.478,
        "by": 0.588,
        "weight": 1.25
      },
      {
        "ax": 0.514,
        "ay": 0.486,
        "bx": 0.556,
        "by": 0.522,
        "weight": 0.85
      },
      {
        "ax": 0.583,
        "ay": 0.388,
        "bx": 0.648,
        "by": 0.452,
        "weight": 1.1
      }
    ],
    "crushers": [
      {
        "x": 0.335,
        "y": 0.618
      },
      {
        "x": 0.495,
        "y": 0.475
      },
      {
        "x": 0.595,
        "y": 0.395
      }
    ],
    "drum1": [
      0.328,
      0.618,
      0.056
    ],
    "drum2": [
      0.492,
      0.478,
      0.058
    ],
    "steamVents": [
      {
        "x": 0.265,
        "y": 0.435,
        "dir": -1
      },
      {
        "x": 0.425,
        "y": 0.295,
        "dir": -1
      },
      {
        "x": 0.545,
        "y": 0.665,
        "dir": 1
      },
      {
        "x": 0.745,
        "y": 0.515,
        "dir": 1
      }
    ],
    "beacons": [
      {
        "x": 0.084,
        "y": 0.635,
        "phase": 0
      },
      {
        "x": 0.127,
        "y": 0.665,
        "phase": 0.5
      },
      {
        "x": 0.271,
        "y": 0.788,
        "phase": 1
      },
      {
        "x": 0.303,
        "y": 0.838,
        "phase": 1.5
      },
      {
        "x": 0.396,
        "y": 0.22,
        "phase": 2
      },
      {
        "x": 0.496,
        "y": 0.138,
        "phase": 2.5
      },
      {
        "x": 0.568,
        "y": 0.378,
        "phase": 3
      },
      {
        "x": 0.666,
        "y": 0.295,
        "phase": 3.5
      },
      {
        "x": 0.67,
        "y": 0.068,
        "phase": 4
      },
      {
        "x": 0.74,
        "y": 0.065,
        "phase": 4.5
      }
    ],
    "thrusters": [
      {
        "x": 0.748,
        "y": 0.095,
        "size": 0.8
      },
      {
        "x": 0.818,
        "y": 0.132,
        "size": 1.02
      },
      {
        "x": 0.882,
        "y": 0.198,
        "size": 1.15
      },
      {
        "x": 0.896,
        "y": 0.252,
        "size": 1.08
      },
      {
        "x": 0.93,
        "y": 0.32,
        "size": 1.18
      },
      {
        "x": 0.932,
        "y": 0.392,
        "size": 1.04
      }
    ],
    "searchlights": [
      {
        "x": 0.455,
        "y": 0.315,
        "baseAng": 2.08,
        "sweep": 0.26,
        "speed": 0.68,
        "phase": 0,
        "len": 145,
        "spread": 0.23,
        "warm": false
      },
      {
        "x": 0.545,
        "y": 0.235,
        "baseAng": 1.98,
        "sweep": 0.24,
        "speed": 0.52,
        "phase": 2.1,
        "len": 155,
        "spread": 0.24,
        "warm": true
      },
      {
        "x": 0.625,
        "y": 0.295,
        "baseAng": 2.18,
        "sweep": 0.22,
        "speed": 0.6,
        "phase": 4,
        "len": 130,
        "spread": 0.21,
        "warm": false
      }
    ],
    "orePods": [
      {
        "x": 0.616,
        "y": 0.635
      },
      {
        "x": 0.649,
        "y": 0.608
      },
      {
        "x": 0.682,
        "y": 0.581
      },
      {
        "x": 0.728,
        "y": 0.547
      },
      {
        "x": 0.76,
        "y": 0.521
      },
      {
        "x": 0.793,
        "y": 0.494
      },
      {
        "x": 0.822,
        "y": 0.468
      },
      {
        "x": 0.854,
        "y": 0.442
      },
      {
        "x": 0.328,
        "y": 0.352
      },
      {
        "x": 0.362,
        "y": 0.324
      },
      {
        "x": 0.432,
        "y": 0.265
      },
      {
        "x": 0.532,
        "y": 0.18
      }
    ],
    "shieldZones": [
      {
        "x": 0.145,
        "y": 0.688,
        "nx": -0.78,
        "ny": 0.62
      },
      {
        "x": 0.215,
        "y": 0.635,
        "nx": -0.6,
        "ny": 0.8
      },
      {
        "x": 0.315,
        "y": 0.805,
        "nx": -0.82,
        "ny": -0.57
      },
      {
        "x": 0.382,
        "y": 0.748,
        "nx": -0.68,
        "ny": -0.73
      }
    ],
    "droneCount": 4,
    "base": "assets/ships/fx/miner_battleship/",
    "gas": false
  },
  "gas_frigate": {
    "id": "g1",
    "tier": "T1",
    "name": "捕云级工业护卫舰",
    "badge": "小型专用采气船 · 单环捕气艇",
    "subtitle": "物理旋转进气涡轮 + 深空星云气海 + 螺旋虹吸 + 舰桥穿云探照灯 + 储罐低温结霜 + 静电冰晶 + 合成音效",
    "intakes": [
      {
        "x": 0.305,
        "y": 0.705,
        "rx": 0.068,
        "ry": 0.118,
        "tilt": -0.35,
        "horizontal": false
      }
    ],
    "cloudOrigin": {
      "x": 0.085,
      "y": 0.845
    },
    "turb1": [
      0.305,
      0.705,
      0.062,
      0.112
    ],
    "turb1Tilt": -0.35,
    "turb2": [
      -1,
      -1,
      0.001,
      0.001
    ],
    "turb2Tilt": 0,
    "pipePaths": [
      [
        {
          "x": 0.35,
          "y": 0.55
        },
        {
          "x": 0.43,
          "y": 0.48
        },
        {
          "x": 0.48,
          "y": 0.34
        }
      ],
      [
        {
          "x": 0.4,
          "y": 0.62
        },
        {
          "x": 0.52,
          "y": 0.6
        },
        {
          "x": 0.62,
          "y": 0.5
        }
      ]
    ],
    "gasTanks": [
      {
        "x": 0.425,
        "y": 0.335
      },
      {
        "x": 0.485,
        "y": 0.285
      },
      {
        "x": 0.595,
        "y": 0.525
      },
      {
        "x": 0.655,
        "y": 0.475
      }
    ],
    "cryoVents": [
      {
        "x": 0.455,
        "y": 0.255,
        "dir": -1
      },
      {
        "x": 0.685,
        "y": 0.435,
        "dir": 1
      }
    ],
    "searchlights": [
      {
        "x": 0.295,
        "y": 0.335,
        "baseAng": 2.48,
        "sweep": 0.24,
        "speed": 0.75,
        "phase": 0,
        "len": 195,
        "spread": 0.22,
        "warm": false
      }
    ],
    "beacons": [
      {
        "x": 0.375,
        "y": 0.15,
        "phase": 0
      },
      {
        "x": 0.285,
        "y": 0.27,
        "phase": 1.6
      },
      {
        "x": 0.565,
        "y": 0.175,
        "phase": 3.2
      },
      {
        "x": 0.785,
        "y": 0.405,
        "phase": 4.8
      }
    ],
    "thrusters": [
      {
        "x": 0.728,
        "y": 0.195,
        "size": 0.95
      },
      {
        "x": 0.772,
        "y": 0.248,
        "size": 0.95
      }
    ],
    "droneCount": 1,
    "base": "assets/ships/fx/gas_frigate/",
    "gas": true
  },
  "gas_destroyer": {
    "id": "g2",
    "tier": "T2",
    "name": "采集者级工业驱逐舰",
    "badge": "强化采集平台 · 双涡轮集气平台",
    "subtitle": "双联涡轮同步旋转 + 深空星云气海 + 双道虹吸 + 舰桥探照灯 + 四球罐低温结霜 + 静电冰晶 + 合成音效",
    "intakes": [
      {
        "x": 0.205,
        "y": 0.685,
        "rx": 0.055,
        "ry": 0.095,
        "tilt": -0.35,
        "horizontal": false
      },
      {
        "x": 0.328,
        "y": 0.798,
        "rx": 0.055,
        "ry": 0.095,
        "tilt": -0.35,
        "horizontal": false
      }
    ],
    "cloudOrigin": {
      "x": 0.072,
      "y": 0.855
    },
    "turb1": [
      0.205,
      0.685,
      0.048,
      0.088
    ],
    "turb1Tilt": -0.35,
    "turb2": [
      0.328,
      0.798,
      0.048,
      0.088
    ],
    "turb2Tilt": -0.35,
    "pipePaths": [
      [
        {
          "x": 0.27,
          "y": 0.56
        },
        {
          "x": 0.38,
          "y": 0.51
        },
        {
          "x": 0.48,
          "y": 0.43
        }
      ],
      [
        {
          "x": 0.38,
          "y": 0.66
        },
        {
          "x": 0.45,
          "y": 0.54
        },
        {
          "x": 0.56,
          "y": 0.55
        }
      ]
    ],
    "gasTanks": [
      {
        "x": 0.345,
        "y": 0.415
      },
      {
        "x": 0.44,
        "y": 0.335
      },
      {
        "x": 0.555,
        "y": 0.635
      },
      {
        "x": 0.648,
        "y": 0.55
      }
    ],
    "cryoVents": [
      {
        "x": 0.485,
        "y": 0.235,
        "dir": -1
      },
      {
        "x": 0.765,
        "y": 0.525,
        "dir": 1
      }
    ],
    "searchlights": [
      {
        "x": 0.565,
        "y": 0.295,
        "baseAng": 2.58,
        "sweep": 0.22,
        "speed": 0.62,
        "phase": 0,
        "len": 230,
        "spread": 0.2,
        "warm": false
      },
      {
        "x": 0.615,
        "y": 0.325,
        "baseAng": 2.46,
        "sweep": 0.2,
        "speed": 0.54,
        "phase": 2,
        "len": 210,
        "spread": 0.19,
        "warm": true
      }
    ],
    "beacons": [
      {
        "x": 0.602,
        "y": 0.115,
        "phase": 0
      },
      {
        "x": 0.568,
        "y": 0.175,
        "phase": 1.5
      },
      {
        "x": 0.665,
        "y": 0.185,
        "phase": 3
      },
      {
        "x": 0.432,
        "y": 0.205,
        "phase": 4.5
      }
    ],
    "thrusters": [
      {
        "x": 0.735,
        "y": 0.125,
        "size": 1.05
      },
      {
        "x": 0.828,
        "y": 0.228,
        "size": 1.15
      },
      {
        "x": 0.832,
        "y": 0.335,
        "size": 1.08
      }
    ],
    "droneCount": 2,
    "base": "assets/ships/fx/gas_destroyer/",
    "gas": true
  },
  "gas_cruiser": {
    "id": "g3",
    "tier": "T3",
    "name": "云舶级工业巡洋舰",
    "badge": "大型作业船 · 星际 LNG 液化气轮",
    "subtitle": "三层同心漏斗旋转 + 深空星云气海 + 三联球罐结霜 + 舰桥穿云探照灯 + 蒸馏冷雾 + 静电冰晶 + 合成音效",
    "intakes": [
      {
        "x": 0.225,
        "y": 0.755,
        "rx": 0.088,
        "ry": 0.155,
        "tilt": -0.32,
        "horizontal": false
      }
    ],
    "cloudOrigin": {
      "x": 0.055,
      "y": 0.875
    },
    "turb1": [
      0.225,
      0.755,
      0.075,
      0.135
    ],
    "turb1Tilt": -0.32,
    "turb2": [
      -1,
      -1,
      0.001,
      0.001
    ],
    "turb2Tilt": 0,
    "pipePaths": [
      [
        {
          "x": 0.3,
          "y": 0.64
        },
        {
          "x": 0.44,
          "y": 0.53
        },
        {
          "x": 0.58,
          "y": 0.42
        }
      ],
      [
        {
          "x": 0.46,
          "y": 0.7
        },
        {
          "x": 0.6,
          "y": 0.59
        },
        {
          "x": 0.72,
          "y": 0.49
        }
      ]
    ],
    "gasTanks": [
      {
        "x": 0.395,
        "y": 0.525
      },
      {
        "x": 0.502,
        "y": 0.442
      },
      {
        "x": 0.61,
        "y": 0.355
      },
      {
        "x": 0.395,
        "y": 0.585
      },
      {
        "x": 0.502,
        "y": 0.502
      },
      {
        "x": 0.61,
        "y": 0.415
      }
    ],
    "cryoVents": [
      {
        "x": 0.648,
        "y": 0.085,
        "dir": -1
      },
      {
        "x": 0.688,
        "y": 0.125,
        "dir": -1
      },
      {
        "x": 0.535,
        "y": 0.295,
        "dir": -1
      }
    ],
    "searchlights": [
      {
        "x": 0.72,
        "y": 0.255,
        "baseAng": 2.55,
        "sweep": 0.22,
        "speed": 0.58,
        "phase": 0,
        "len": 250,
        "spread": 0.2,
        "warm": false
      },
      {
        "x": 0.655,
        "y": 0.145,
        "baseAng": 2.42,
        "sweep": 0.2,
        "speed": 0.48,
        "phase": 2.2,
        "len": 220,
        "spread": 0.18,
        "warm": true
      }
    ],
    "beacons": [
      {
        "x": 0.748,
        "y": 0.115,
        "phase": 0
      },
      {
        "x": 0.648,
        "y": 0.065,
        "phase": 1.4
      },
      {
        "x": 0.722,
        "y": 0.215,
        "phase": 2.8
      },
      {
        "x": 0.778,
        "y": 0.305,
        "phase": 4.2
      }
    ],
    "thrusters": [
      {
        "x": 0.798,
        "y": 0.178,
        "size": 1.05
      },
      {
        "x": 0.848,
        "y": 0.248,
        "size": 1.18
      },
      {
        "x": 0.845,
        "y": 0.365,
        "size": 1.12
      }
    ],
    "droneCount": 3,
    "base": "assets/ships/fx/gas_cruiser/",
    "gas": true
  },
  "gas_battleship": {
    "id": "g4",
    "tier": "T4",
    "name": "云海级工业战列舰",
    "badge": "重型采集母船 · 轨道吞云精炼母船",
    "subtitle": "巨型水平吞云涡轮物理旋转 + 深空星云气海 + 八球罐低温结霜 + 穿云探照灯 + 静电冰晶 + 合成音效",
    "intakes": [
      {
        "x": 0.272,
        "y": 0.685,
        "rx": 0.112,
        "ry": 0.09,
        "tilt": 0,
        "horizontal": true
      }
    ],
    "cloudOrigin": {
      "x": 0.085,
      "y": 0.785
    },
    "turb1": [
      0.272,
      0.685,
      0.104,
      0.088
    ],
    "turb1Tilt": 0,
    "turb2": [
      -1,
      -1,
      0.001,
      0.001
    ],
    "turb2Tilt": 0,
    "pipePaths": [
      [
        {
          "x": 0.4,
          "y": 0.53
        },
        {
          "x": 0.54,
          "y": 0.42
        },
        {
          "x": 0.67,
          "y": 0.31
        }
      ],
      [
        {
          "x": 0.43,
          "y": 0.56
        },
        {
          "x": 0.57,
          "y": 0.45
        },
        {
          "x": 0.7,
          "y": 0.34
        }
      ]
    ],
    "gasTanks": [
      {
        "x": 0.345,
        "y": 0.475
      },
      {
        "x": 0.418,
        "y": 0.415
      },
      {
        "x": 0.49,
        "y": 0.355
      },
      {
        "x": 0.562,
        "y": 0.295
      },
      {
        "x": 0.478,
        "y": 0.615
      },
      {
        "x": 0.552,
        "y": 0.555
      },
      {
        "x": 0.625,
        "y": 0.495
      },
      {
        "x": 0.698,
        "y": 0.435
      }
    ],
    "cryoVents": [
      {
        "x": 0.608,
        "y": 0.135,
        "dir": -1
      },
      {
        "x": 0.638,
        "y": 0.115,
        "dir": -1
      },
      {
        "x": 0.76,
        "y": 0.285,
        "dir": 1
      },
      {
        "x": 0.788,
        "y": 0.265,
        "dir": 1
      }
    ],
    "searchlights": [
      {
        "x": 0.262,
        "y": 0.465,
        "baseAng": 2.02,
        "sweep": 0.3,
        "speed": 0.62,
        "phase": 0,
        "len": 175,
        "spread": 0.24,
        "warm": false
      },
      {
        "x": 0.725,
        "y": 0.165,
        "baseAng": 2.52,
        "sweep": 0.22,
        "speed": 0.48,
        "phase": 2.4,
        "len": 255,
        "spread": 0.21,
        "warm": true
      }
    ],
    "beacons": [
      {
        "x": 0.262,
        "y": 0.435,
        "phase": 0
      },
      {
        "x": 0.745,
        "y": 0.065,
        "phase": 1.1
      },
      {
        "x": 0.608,
        "y": 0.125,
        "phase": 2.2
      },
      {
        "x": 0.788,
        "y": 0.255,
        "phase": 3.3
      },
      {
        "x": 0.418,
        "y": 0.635,
        "phase": 4.4
      }
    ],
    "thrusters": [
      {
        "x": 0.822,
        "y": 0.098,
        "size": 1.05
      },
      {
        "x": 0.865,
        "y": 0.145,
        "size": 0.95
      },
      {
        "x": 0.942,
        "y": 0.215,
        "size": 1.2
      },
      {
        "x": 0.946,
        "y": 0.288,
        "size": 1.15
      },
      {
        "x": 0.945,
        "y": 0.348,
        "size": 1.1
      }
    ],
    "droneCount": 4,
    "base": "assets/ships/fx/gas_battleship/",
    "gas": true
  }
};
function miner(CFG,opt,stageEl,glCanvas,fxCanvas,bgCanvas,gl){
    const fxCtx=fxCanvas.getContext("2d"), bgCtx=bgCanvas && bgCanvas.getContext("2d");
    const BOW_DX = -0.869;
    const BOW_DY =  0.495;
    const BOW_ANGLE = Math.atan2(BOW_DY, BOW_DX);
    const PERP_X = -BOW_DY;
    const PERP_Y =  BOW_DX;

    const state = {
      action: "cruise", bg: "space",
      beamPower: 1.0, orePower: 1.0, depthPower: 1.0, thrustPower: 1.0,
      mouseX: 0, mouseY: 0, smoothX: 0, smoothY: 0,
      time: 0, surge: 0, rumble: 0, miningBlend: 0,
      oreHudTimer: 0, crushedCount: 0, cargoFill: 2, cargoPulse: 0,

    };

    const stars = Array.from({ length: 130 }, () => ({
      x: Math.random(), y: Math.random(),
      r: 0.6 + Math.random() * 1.45, a: 0.18 + Math.random() * 0.68,
      sp: 0.018 + Math.random() * 0.055,
      tint: Math.random() < 0.22 ? "amber" : (Math.random() < 0.28 ? "cyan" : "white")
    }));

    const oreChunks = [];
    const cutSparks = [];
    const rockDusts = [];
    const steamPuffs = [];
    const thrustSparks = [];
    const pulseRings = [];
    const tractorMotes = [];
    const impactWaves = [];
    const debrisFlyers = [];
    const shieldRipples = [];
    let drones = [];

    function resetDrones() {
      drones = Array.from({ length: CFG.droneCount }, (_, i) => ({
        id: i,
        angle: (i / Math.max(1, CFG.droneCount)) * Math.PI * 2,
        speed: 0.72 + i * 0.11,
        orbitRx: 0.052 + (i % 2) * 0.020,
        orbitRy: 0.040 + ((i + 1) % 2) * 0.016,
        u: CFG.miningTarget.x + 0.08, v: CFG.miningTarget.y - 0.06,
        role: i % 2 === 0 ? "cutter" : "hauler",
        haulProg: i * 0.25,
        trail: []
      }));
    }
    resetDrones();

    const targetAsteroid = {
      rot: 0.35,
      verts: Array.from({ length: 11 }, (_, i) => ({
        a: (i / 11) * Math.PI * 2,
        d: 0.76 + 0.30 * Math.abs(Math.sin(i * 2.17 + 0.4))
      })),
      cracks: [
        [{ x: 0.45, y: -0.25 }, { x: 0.05, y: -0.05 }, { x: -0.42, y: 0.12 }],
        [{ x: 0.38, y: -0.18 }, { x: 0.12, y: 0.22 }, { x: -0.18, y: 0.48 }],
        [{ x: 0.32, y: -0.32 }, { x: -0.08, y: -0.35 }, { x: -0.38, y: -0.22 }]
      ]
    };

    let oreTimer = 0.8;
    let steamTimer = 2.4;
    let grinderAcc = 0;
    let autoPulseTimer = 1.4;
    let moteAcc = 0;
    let debrisTimer = 1.6;

    function transformShipUV(u, v, w, h, bobX, bobY, roll, pitch, parX, parY) {
      const cx = w * 0.5, cy = h * 0.5;
      const px = (u - 0.5) * w, py = (v - 0.5) * h;
      const cosR = Math.cos(roll), sinR = Math.sin(roll);
      return {
        x: cx + (px * cosR - py * sinR) + bobX - parX * 14 * state.depthPower,
        y: cy + (px * sinR + py * cosR) * (1.0 + pitch * 0.04) + bobY - parY * 10 * state.depthPower
      };
    }

    // ============ WebGL 伪 3D 视差与动态光照 ============
    let glProg = null, glReady = false;
    let glTexColor = null, glTexMaps = null;
    const uniforms = {};

    function initWebGLProgram() {
      if (!gl || glProg) return;
      const vsSrc = `
        attribute vec2 aPos; varying vec2 vUv;
        void main() { vUv = aPos * 0.5 + 0.5; vUv.y = 1.0 - vUv.y; gl_Position = vec4(aPos, 0.0, 1.0); }
      `;
      const fsSrc = `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D uColorTex;
        uniform sampler2D uMapsTex;
        uniform vec2 uParallax;
        uniform vec2 uBob;
        uniform float uRoll;
        uniform float uDepth;
        uniform float uTime;
        uniform float uMining;
        uniform float uSurge;
        uniform vec2 uTexel;
        uniform vec3 uDrum1;
        uniform vec3 uDrum2;

        vec2 rotateUV(vec2 uv, float a) {
          vec2 p = uv - 0.5; float c = cos(a), s = sin(a);
          return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;
        }

        void main() {
          vec2 uv = rotateUV(vUv - uBob, -uRoll);
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
          vec2 pOff = uParallax * (0.017 * uDepth);
          float h0 = texture2D(uMapsTex, uv).r;
          vec2 uvP = uv + pOff * (h0 - 0.38);
          float h1 = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0)).r;
          uvP = uv + pOff * (0.5 * (h0 + h1) - 0.38);

          float dDrum1 = length((uvP - uDrum1.xy) * vec2(1.0, 1.45));
          float dDrum2 = length((uvP - uDrum2.xy) * vec2(1.0, 1.45));
          float m1 = uDrum1.z > 0.005 ? (1.0 - smoothstep(uDrum1.z * 0.32, uDrum1.z, dDrum1)) : 0.0;
          float m2 = uDrum2.z > 0.005 ? (1.0 - smoothstep(uDrum2.z * 0.32, uDrum2.z, dDrum2)) : 0.0;
          float drumMask = clamp(m1 + m2, 0.0, 1.0);
          float drumDrive = clamp(uMining + uSurge * 1.4, 0.0, 1.8);
          vec2 drumAnim = vec2(
            sin(uTime * 34.0 + uvP.y * 120.0) * 0.0014,
            cos(uTime * 34.0 + uvP.x * 120.0) * 0.0018
          ) * drumMask * drumDrive;

          vec2 uvFinal = clamp(uvP + drumAnim, 0.0, 1.0);
          vec4 col  = texture2D(uColorTex, uvFinal);
          vec4 maps = texture2D(uMapsTex,  uvFinal);
          if (maps.a < 0.02) discard;

          float dL = texture2D(uMapsTex, clamp(uvP - vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;
          float dR = texture2D(uMapsTex, clamp(uvP + vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;
          float dU = texture2D(uMapsTex, clamp(uvP - vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;
          float dD = texture2D(uMapsTex, clamp(uvP + vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;
          vec3 N = normalize(vec3((dL - dR) * 4.2, (dU - dD) * 4.2, 0.54));

          vec3 L1 = normalize(vec3(-0.52 + uParallax.x * 0.45, -0.58 + uParallax.y * 0.45, 0.78));
          vec3 L2 = normalize(vec3(-0.82, 0.50, 0.36));
          vec3 V  = vec3(0.0, 0.0, 1.0);

          float diff1 = max(dot(N, L1), 0.0);
          float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 22.0) * maps.g;
          float diffPlasma = max(dot(N, L2), 0.0) * (uMining * 0.24 + uSurge * 0.75);
          float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);

          vec3 base = col.rgb * (0.84 + 0.32 * diff1);
          base += vec3(1.0, 0.96, 0.88) * spec1 * 0.42;
          base += vec3(0.22, 0.88, 1.0) * diffPlasma * (0.38 + 0.36 * maps.g);
          base += vec3(0.96, 0.66, 0.16) * rim * 0.12;

          float isCyan = step(col.r + 0.08, col.b);
          float plasmaPulse = 0.45 + 0.55 * uMining + uSurge * 0.95 + 0.18 * sin(uTime * 16.0 + uvP.x * 24.0);
          float beaconPulse = 0.65 + 0.45 * sin(uTime * 5.2 + uvP.y * 12.0);
          vec3 glowTint = mix(
            vec3(1.0, 0.46, 0.12) * beaconPulse,
            vec3(0.24, 0.90, 1.0) * plasmaPulse,
            isCyan
          );
          base += glowTint * maps.b * 0.85;

          float toothRoll = pow(0.5 + 0.5 * sin(uTime * 22.0 + (uvP.x + uvP.y) * 165.0), 3.0);
          base += vec3(1.0, 0.58, 0.18) * drumMask * toothRoll * (0.28 * uMining + 0.62 * uSurge);
          float rearHeat = smoothstep(0.55, 0.86, uvP.x) * (1.0 - smoothstep(0.08, 0.48, uvP.y));
          base += vec3(1.0, 0.28, 0.06) * rearHeat * uSurge * (0.22 + 0.25 * maps.g);

          gl_FragColor = vec4(base, maps.a);
        }
      `;
      function compile(type, src) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s;
      }
      glProg = gl.createProgram();
      gl.attachShader(glProg, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(glProg, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(glProg);
      if(!gl.getProgramParameter(glProg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(glProg));
      gl.useProgram(glProg);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(glProg, "aPos");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      glTexColor = gl.createTexture();
      glTexMaps  = gl.createTexture();
      gl.uniform1i(gl.getUniformLocation(glProg, "uColorTex"), 0);
      gl.uniform1i(gl.getUniformLocation(glProg, "uMapsTex"), 1);
      ["uParallax","uBob","uRoll","uDepth","uTime","uMining","uSurge","uTexel","uDrum1","uDrum2"].forEach(k => {
        uniforms[k] = gl.getUniformLocation(glProg, k);
      });
      gl.disable(gl.BLEND);
    }

    function bindShipTextures(colorImg, mapsImg) {
      if (!gl) return;
      initWebGLProgram();
      function upload(unit, tex, img) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      }
      upload(0, glTexColor, colorImg);
      upload(1, glTexMaps,  mapsImg);
      gl.useProgram(glProg);
      gl.uniform2f(uniforms.uTexel, 1 / colorImg.width, 1 / colorImg.height);
      gl.uniform3f(uniforms.uDrum1, CFG.drum1[0], CFG.drum1[1], CFG.drum1[2]);
      gl.uniform3f(uniforms.uDrum2, CFG.drum2[0], CFG.drum2[1], CFG.drum2[2]);
      glReady = true;
    }

    function emitSteamBurst(w, h, bobX, bobY, roll, pitch, scaleRef, mult = 1.0) {
      for (const v of CFG.steamVents) {
        const pt = transformShipUV(v.x, v.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const baseVx = PERP_X * v.dir, baseVy = PERP_Y * v.dir;
        const count = mult > 0.8 ? 5 : 3;
        for (let k = 0; k < count; k++) {
          const ang = Math.atan2(baseVy, baseVx) + (Math.random() - 0.5) * 0.45;
          const sp = (48 + Math.random() * 72) * mult * scaleRef;
          steamPuffs.push({
            x: pt.x + Math.cos(ang) * 3 * scaleRef,
            y: pt.y + Math.sin(ang) * 3 * scaleRef,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            r: (5.5 + Math.random() * 6.0) * mult * scaleRef,
            life: 0, maxLife: 0.55 + Math.random() * 0.35
          });
        }
      }
    }

    function emitCrushSparks(x, y, count, scaleRef, cyanBias = 0.45) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (55 + Math.random() * 175) * scaleRef;
        cutSparks.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, maxLife: 0.24 + Math.random() * 0.28,
          size: (1.4 + Math.random() * 1.9) * scaleRef,
          cyan: Math.random() < cyanBias
        });
      }
    }

    function emitRockDust(x, y, count, scaleRef) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (18 + Math.random() * 44) * scaleRef;
        rockDusts.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          r: (7 + Math.random() * 9) * scaleRef,
          life: 0, maxLife: 0.65 + Math.random() * 0.45
        });
      }
    }

    function spawnOreChunk(isRich = false) {
      const verts = [];
      const sides = 6 + Math.floor(Math.random() * 3);
      for (let i = 0; i < sides; i++) {
        verts.push({ a: (i / sides) * Math.PI * 2, d: 0.68 + Math.random() * 0.42 });
      }
      oreChunks.push({
        prog: 0,
        speed: (isRich ? 0.28 : 0.34) + Math.random() * 0.08,
        lateral: (Math.random() - 0.5) * 0.022,
        radius: isRich ? (12 + Math.random() * 4.5) : (6.5 + Math.random() * 4.0),
        rot: Math.random() * Math.PI * 2,
        vrot: (1.2 + Math.random() * 2.2) * (Math.random() < 0.5 ? 1 : -1),
        verts, rich: isRich, cutStage: 0
      });
    }

    function triggerOverloadPulse() {
      if(state.action!=="mining")return;
      const w = fxCanvas.width, h = fxCanvas.height, scaleRef = w / 1024;
      state.surge = 1.0;
      state.rumble = 0.85;

      emitSteamBurst(w, h, 0, 0, 0, 0, scaleRef, 1.15);
      for (const arc of CFG.trenchArcs) {
        const mx = (arc.ax + arc.bx) * 0.5, my = (arc.ay + arc.by) * 0.5;
        const pt = transformShipUV(mx, my, w, h, 0, 0, 0, 0, state.smoothX, state.smoothY);
        emitCrushSparks(pt.x, pt.y, 10, scaleRef, 0.65);
        emitRockDust(pt.x, pt.y, 3, scaleRef);
      }
      pulseRings.push({ prog: 0.00, speed: 2.5, heavy: true, hitDone: false });
      pulseRings.push({ prog: -0.14, speed: 2.5, heavy: true, hitDone: false });
      pulseRings.push({ prog: -0.28, speed: 2.5, heavy: false, hitDone: false });
      if (state.thrustPower > 0.05) {
        const thrustAng = BOW_ANGLE + Math.PI;
        for (const th of CFG.thrusters) {
          const pt = transformShipUV(th.x, th.y, w, h, 0, 0, 0, 0, state.smoothX, state.smoothY);
          for (let k = 0; k < 3; k++) {
            const a = thrustAng + (Math.random() - 0.5) * 0.35;
            const sp = (140 + Math.random() * 170) * scaleRef;
            thrustSparks.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.24 + Math.random() * 0.14 });
          }
        }
      }
    }

    function drawJaggedArc(ctx, x1, y1, x2, y2, segs, jitter, scaleRef, intensity) {
      const pts = [{ x: x1, y: y1 }];
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const env = Math.sin(t * Math.PI);
        const off = (Math.random() - 0.5) * 2 * jitter * env * scaleRef;
        pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
      }
      pts.push({ x: x2, y: y2 });

      ctx.strokeStyle = `rgba(34, 211, 238, ${0.38 * intensity})`;
      ctx.lineWidth = (7.2 + intensity * 2.8) * scaleRef;
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();

      ctx.strokeStyle = `rgba(125, 249, 255, ${0.78 * intensity})`;
      ctx.lineWidth = (2.6 + intensity * 1.4) * scaleRef;
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();

      ctx.strokeStyle = `rgba(240, 253, 255, ${0.95 * intensity})`;
      ctx.lineWidth = 1.2 * scaleRef;
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
    }

    let lastTs = 0;
    function resize() {
      const rect = stageEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, (window.innerWidth<700 ? opt.mobileMaxDpr : opt.maxDpr) || 1.5);
      const pw = Math.max(2, Math.round(rect.width * dpr));
      const ph = Math.max(2, Math.round(rect.height * dpr));
      if (glCanvas.width !== pw || glCanvas.height !== ph) {
        glCanvas.width = pw; glCanvas.height = ph;
        fxCanvas.width = pw; fxCanvas.height = ph;
        if (gl) gl.viewport(0, 0, pw, ph);
      }
    }

    function render(ts) {

      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      state.time += dt;
      state.surge      = Math.max(0, state.surge      - dt * 1.85);
      state.rumble     = Math.max(0, state.rumble     - dt * 2.8);
      state.cargoPulse = Math.max(0, state.cargoPulse - dt * 1.25);

      const targetMining = state.action === "mining" ? 1.0 : 0.0;
      state.miningBlend += (targetMining - state.miningBlend) * Math.min(1, dt * 4.5);

      const w = fxCanvas.width, h = fxCanvas.height, scaleRef = w / 1024;
      state.smoothX += (state.mouseX - state.smoothX) * Math.min(1, dt * 7);
      state.smoothY += (state.mouseY - state.smoothY) * Math.min(1, dt * 7);

      const surgeEase = state.surge * state.surge;
      const vibX = (Math.random() - 0.5) * (4.5 * state.rumble + 0.9 * state.miningBlend * state.beamPower) * scaleRef;
      const vibY = (Math.random() - 0.5) * (4.5 * state.rumble + 0.9 * state.miningBlend * state.beamPower) * scaleRef;
      const bobX = (Math.sin(state.time * 0.95) * 2.4 - BOW_DX * surgeEase * 5.0) * scaleRef + vibX;
      const bobY = (Math.cos(state.time * 1.20) * 2.8 - BOW_DY * surgeEase * 5.0) * scaleRef + vibY;
      const roll = Math.sin(state.time * 0.72) * 0.008 + state.smoothX * 0.016 * state.depthPower;
      const pitch = state.smoothY * 0.35 * state.depthPower;

      if (state.action === "mining" && state.orePower > 0.04) {
        oreTimer -= dt * state.orePower;
        if (oreTimer <= 0) {
          oreTimer = 1.65 + Math.random() * 1.1;
          spawnOreChunk(Math.random() < 0.35);
        }
      }
      if (state.action === "mining" && state.beamPower > 0.08) {
        grinderAcc += dt * state.beamPower;
        if (grinderAcc > 0.14) {
          grinderAcc = 0;
          const cr = CFG.crushers[Math.floor(Math.random() * CFG.crushers.length)];
          const pt = transformShipUV(cr.x, cr.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          emitCrushSparks(pt.x, pt.y, 2, scaleRef, 0.35);
        }
        steamTimer -= dt;
        if (steamTimer <= 0) {
          steamTimer = 2.8 + Math.random() * 1.6;
          emitSteamBurst(w, h, bobX, bobY, roll, pitch, scaleRef, 0.65);
        }
        autoPulseTimer -= dt * (0.7 + 0.4 * state.beamPower);
        if (autoPulseTimer <= 0) {
          autoPulseTimer = 1.85 + Math.random() * 0.7;
          pulseRings.push({ prog: 0, speed: 1.85, heavy: false, hitDone: false });
        }
        debrisTimer -= dt * (0.65 + 0.45 * state.orePower);
        if (debrisTimer <= 0) {
          debrisTimer = 1.9 + Math.random() * 1.4;
          const z = CFG.shieldZones[Math.floor(Math.random() * CFG.shieldZones.length)];
          debrisFlyers.push({ su: CFG.miningTarget.x, sv: CFG.miningTarget.y, zone: z, t: 0, dur: 0.34 + Math.random() * 0.14 });
        }
        moteAcc += dt * 38 * state.beamPower;
        while (moteAcc >= 1) {
          moteAcc -= 1;
          tractorMotes.push({
            prog: 0, speed: 0.55 + Math.random() * 0.65,
            phase: Math.random() * Math.PI * 2, amp: 4 + Math.random() * 14,
            size: 1.2 + Math.random() * 2.0, gold: Math.random() < 0.48
          });
        }
      }

      if (glReady) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(glProg);
        gl.uniform2f(uniforms.uParallax, state.smoothX, state.smoothY);
        gl.uniform2f(uniforms.uBob, bobX / w, bobY / h);
        gl.uniform1f(uniforms.uRoll, roll);
        gl.uniform1f(uniforms.uDepth, state.depthPower);
        gl.uniform1f(uniforms.uTime, state.time);
        gl.uniform1f(uniforms.uMining, state.miningBlend * state.beamPower);
        gl.uniform1f(uniforms.uSurge, surgeEase);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      fxCtx.clearRect(0, 0, w, h);

      if (state.bg === "space") {
        fxCtx.save();
        const speedMult = state.action === "cruise" ? 2.1 : 0.55;
        for (const s of stars) {
          s.x += -BOW_DX * s.sp * dt * speedMult;
          s.y += -BOW_DY * s.sp * dt * speedMult;
          if (s.x > 1.02) s.x -= 1.04;
          if (s.y < -0.02) s.y += 1.04;
          const tw = 0.65 + 0.35 * Math.sin(state.time * 2.4 + s.x * 42);
          if (s.tint === "amber")     fxCtx.fillStyle = `rgba(253, 224, 155, ${s.a * tw})`;
          else if (s.tint === "cyan") fxCtx.fillStyle = `rgba(165, 243, 252, ${s.a * tw})`;
          else                        fxCtx.fillStyle = `rgba(226, 232, 240, ${s.a * tw})`;
          fxCtx.beginPath(); fxCtx.arc(s.x * w, s.y * h, s.r * scaleRef, 0, Math.PI * 2); fxCtx.fill();
        }
        fxCtx.restore();
      }

      // 尾部重型离子推进器尾焰
      const thrustAng = BOW_ANGLE + Math.PI;
      if (state.thrustPower > 0.02) {
        const cruiseBoost = (state.action === "cruise" ? 1.48 : 0.72) + surgeEase * 0.65;
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        CFG.thrusters.forEach((th, i) => {
          const pt = transformShipUV(th.x, th.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const fl = 0.87 + 0.13 * Math.sin(state.time * 34 + i * 1.9);
          const len = 44 * th.size * cruiseBoost * state.thrustPower * fl * scaleRef;
          const rad = 8.8 * th.size * (0.9 + cruiseBoost * 0.16) * state.thrustPower * scaleRef;
          fxCtx.save(); fxCtx.translate(pt.x, pt.y); fxCtx.rotate(thrustAng);
          const g1 = fxCtx.createLinearGradient(0, 0, len, 0);
          g1.addColorStop(0,    "rgba(255, 250, 230, 0.95)");
          g1.addColorStop(0.28, "rgba(251, 191, 36, 0.82)");
          g1.addColorStop(0.68, "rgba(234, 88, 12, 0.36)");
          g1.addColorStop(1,    "rgba(154, 52, 18, 0)");
          fxCtx.fillStyle = g1;
          fxCtx.beginPath();
          fxCtx.moveTo(0, -rad * 0.72);
          fxCtx.quadraticCurveTo(len * 0.55, -rad * 0.38, len, 0);
          fxCtx.quadraticCurveTo(len * 0.55,  rad * 0.38, 0, rad * 0.72);
          fxCtx.closePath(); fxCtx.fill();
          fxCtx.restore();
        });
        for (let i = thrustSparks.length - 1; i >= 0; i--) {
          const tsObj = thrustSparks[i]; tsObj.life += dt;
          if (tsObj.life >= tsObj.maxLife) { thrustSparks.splice(i, 1); continue; }
          const ox = tsObj.x, oy = tsObj.y; tsObj.x += tsObj.vx * dt; tsObj.y += tsObj.vy * dt;
          const k = 1 - tsObj.life / tsObj.maxLife;
          fxCtx.strokeStyle = `rgba(253, 224, 71, ${0.88 * k})`; fxCtx.lineWidth = 1.8 * k * scaleRef;
          fxCtx.beginPath(); fxCtx.moveTo(ox, oy); fxCtx.lineTo(tsObj.x, tsObj.y); fxCtx.stroke();
        }
        fxCtx.restore();
      }

      // 高压散热白蒸汽
      fxCtx.save();
      for (let i = steamPuffs.length - 1; i >= 0; i--) {
        const sp = steamPuffs[i]; sp.life += dt;
        if (sp.life >= sp.maxLife) { steamPuffs.splice(i, 1); continue; }
        sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= 0.92; sp.vy *= 0.92;
        const p = sp.life / sp.maxLife, rad = sp.r * (0.65 + p * 2.2), alpha = Math.pow(1 - p, 1.35) * 0.54;
        const sg = fxCtx.createRadialGradient(sp.x, sp.y, rad * 0.1, sp.x, sp.y, rad);
        sg.addColorStop(0,   `rgba(244, 250, 255, ${alpha})`);
        sg.addColorStop(0.5, `rgba(205, 222, 232, ${alpha * 0.52})`);
        sg.addColorStop(1,   "rgba(160, 180, 195, 0)");
        fxCtx.fillStyle = sg; fxCtx.beginPath(); fxCtx.arc(sp.x, sp.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }
      fxCtx.restore();

      // 矿石破碎尘埃云
      fxCtx.save();
      for (let i = rockDusts.length - 1; i >= 0; i--) {
        const rd = rockDusts[i]; rd.life += dt;
        if (rd.life >= rd.maxLife) { rockDusts.splice(i, 1); continue; }
        rd.x += rd.vx * dt; rd.y += rd.vy * dt; rd.vx *= 0.93; rd.vy *= 0.93;
        const p = rd.life / rd.maxLife, rad = rd.r * (0.7 + p * 1.9), alpha = Math.pow(1 - p, 1.4) * 0.45;
        const dg = fxCtx.createRadialGradient(rd.x, rd.y, rad * 0.1, rd.x, rd.y, rad);
        dg.addColorStop(0,   `rgba(168, 162, 152, ${alpha})`);
        dg.addColorStop(0.6, `rgba(110, 108, 104, ${alpha * 0.55})`);
        dg.addColorStop(1,   "rgba(70, 72, 76, 0)");
        fxCtx.fillStyle = dg; fxCtx.beginPath(); fxCtx.arc(rd.x, rd.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }
      fxCtx.restore();

      // 吸入的小行星矿块
      const intakeStart = CFG.miningTarget;
      const intakeEnd   = CFG.intakeEnd;
      fxCtx.save();
      for (let i = oreChunks.length - 1; i >= 0; i--) {
        const o = oreChunks[i];
        o.prog += o.speed * dt * (1.0 + surgeEase * 0.7);
        o.rot  += o.vrot * dt;
        if (o.prog >= 1.0) {
          const endPt = transformShipUV(intakeEnd.x, intakeEnd.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          emitCrushSparks(endPt.x, endPt.y, o.rich ? 14 : 7, scaleRef, 0.55);
          emitRockDust(endPt.x, endPt.y, o.rich ? 4 : 2, scaleRef);
          state.crushedCount += 1;
          state.cargoFill += o.rich ? 2 : 1;

          if (state.cargoFill >= CFG.orePods.length) {
            state.cargoFill = 0;
            state.cargoPulse = 1.0;
            state.oreHudTimer = 2.4;
            emitSteamBurst(w, h, bobX, bobY, roll, pitch, scaleRef, 1.05);

          }
          oreChunks.splice(i, 1);
          continue;
        }
        const u = intakeStart.x + (intakeEnd.x - intakeStart.x) * o.prog + PERP_X * o.lateral * (1 - o.prog * 0.8);
        const v = intakeStart.y + (intakeEnd.y - intakeStart.y) * o.prog + PERP_Y * o.lateral * (1 - o.prog * 0.8);
        const pt = transformShipUV(u, v, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);

        if (o.prog > 0.36 && o.cutStage === 0) {
          o.cutStage = 1;
          emitCrushSparks(pt.x, pt.y, o.rich ? 10 : 5, scaleRef, 0.7);
          emitRockDust(pt.x, pt.y, 2, scaleRef);
          if (o.rich) state.rumble = Math.max(state.rumble, 0.4);
        } else if (o.prog > 0.66 && o.cutStage === 1) {
          o.cutStage = 2;
          emitCrushSparks(pt.x, pt.y, o.rich ? 12 : 5, scaleRef, 0.5);
          emitRockDust(pt.x, pt.y, 3, scaleRef);
        }

        const shrink = 1.0 - Math.max(0, o.prog - 0.35) * 0.92;
        const rad = Math.max(2.5, o.radius * shrink) * scaleRef;
        const alpha = Math.min(1, o.prog * 5.0) * Math.min(1, (1 - o.prog) * 4.5);

        fxCtx.save();
        fxCtx.translate(pt.x, pt.y);
        fxCtx.rotate(o.rot);
        fxCtx.globalAlpha = alpha;
        fxCtx.fillStyle = o.rich ? "#524d47" : "#42454a";
        fxCtx.strokeStyle = o.prog > 0.34 ? "rgba(56, 224, 255, 0.85)" : "rgba(245, 158, 11, 0.55)";
        fxCtx.lineWidth = (o.rich ? 1.8 : 1.2) * scaleRef;
        fxCtx.beginPath();
        o.verts.forEach((vt, idx) => {
          const vx = Math.cos(vt.a) * rad * vt.d, vy = Math.sin(vt.a) * rad * vt.d;
          idx === 0 ? fxCtx.moveTo(vx, vy) : fxCtx.lineTo(vx, vy);
        });
        fxCtx.closePath(); fxCtx.fill(); fxCtx.stroke();
        if (o.rich) {
          fxCtx.fillStyle = "rgba(251, 191, 36, 0.85)";
          fxCtx.beginPath(); fxCtx.arc(-rad * 0.2, -rad * 0.15, rad * 0.24, 0, Math.PI * 2); fxCtx.fill();
        }
        fxCtx.restore();
      }
      fxCtx.restore();

      // Additive 高能光效层
      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      fxCtx.lineCap = "round";

      const activeBeam = state.miningBlend * state.beamPower;
      const arcIntensity = Math.max(0.18 * state.beamPower, activeBeam * 0.95) + surgeEase * 0.85;

      // 1) 实时等离子切割电弧
      if (state.beamPower > 0.02 || surgeEase > 0.05) {
        for (const arc of CFG.trenchArcs) {
          const pA = transformShipUV(arc.ax, arc.ay, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const pB = transformShipUV(arc.bx, arc.by, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const fl = 0.78 + 0.22 * Math.sin(state.time * 28 + arc.ax * 40);
          drawJaggedArc(fxCtx, pA.x, pA.y, pB.x, pB.y, 7, 5.5 * arc.weight, scaleRef, arcIntensity * fl);
        }
      }

      // 2) 重型裂解采矿激光系统 (支持单束 / 双束 / 三联臂自适应)
      if (activeBeam > 0.03 || surgeEase > 0.04) {
        const power = Math.min(2.0, activeBeam + surgeEase * 1.25);
        const vis = Math.min(1.0, state.miningBlend * 1.25 + surgeEase);
        const tgtUVx = CFG.miningTarget.x + Math.sin(state.time * 1.4) * 0.005 - (1 - vis) * 0.07;
        const tgtUVy = CFG.miningTarget.y + Math.cos(state.time * 1.1) * 0.005 + (1 - vis) * 0.04;
        const tgt = transformShipUV(tgtUVx, tgtUVy, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);

        const emitters = CFG.beamEmitters.map(em => transformShipUV(em.x, em.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY));
        const eCore = transformShipUV(CFG.coreEmitter.x, CFG.coreEmitter.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const midX = emitters.reduce((s, p) => s + p.x, 0) / emitters.length;
        const midY = emitters.reduce((s, p) => s + p.y, 0) / emitters.length;
        const beamDX = tgt.x - midX, beamDY = tgt.y - midY;
        const beamLen = Math.hypot(beamDX, beamDY) || 1;
        const beamUX = beamDX / beamLen, beamUY = beamDY / beamLen;
        const beamNX = -beamUY, beamNY = beamUX;
        const beamAng = Math.atan2(beamDY, beamDX);

        // 2a) 浮游富矿小行星本体与熔蚀裂纹
        fxCtx.save();
        fxCtx.globalCompositeOperation = "source-over";
        targetAsteroid.rot += dt * (0.14 + surgeEase * 0.35);
        const astR = CFG.astRadius * scaleRef * 2.05;
        const margin=astR*1.17;
        fxCtx.translate(Math.max(margin,tgt.x+beamUX*astR*.42),Math.min(h-margin,tgt.y+beamUY*astR*.42));
        fxCtx.globalAlpha = vis;
        fxCtx.save();
        fxCtx.rotate(targetAsteroid.rot);
        const astGrad = fxCtx.createRadialGradient(astR * 0.35, -astR * 0.25, 2, 0, 0, astR * 1.15);
        astGrad.addColorStop(0, "#7c6a58");
        astGrad.addColorStop(0.55, "#423e3a");
        astGrad.addColorStop(1, "#1c1d20");
        fxCtx.fillStyle = astGrad;
        fxCtx.strokeStyle = "#2b2c30";
        fxCtx.lineWidth = 1.6 * scaleRef;
        fxCtx.beginPath();
        targetAsteroid.verts.forEach((vt, idx) => {
          const vx = Math.cos(vt.a) * astR * vt.d, vy = Math.sin(vt.a) * astR * vt.d;
          idx === 0 ? fxCtx.moveTo(vx, vy) : fxCtx.lineTo(vx, vy);
        });
        fxCtx.closePath(); fxCtx.fill(); fxCtx.stroke();
        fxCtx.strokeStyle = `rgba(255, 145, 36, ${0.55 + 0.45 * Math.min(1, power)})`;
        fxCtx.lineWidth = (1.6 + surgeEase * 1.4) * scaleRef;
        for (const cr of targetAsteroid.cracks) {
          fxCtx.beginPath();
          cr.forEach((p, idx) => idx === 0 ? fxCtx.moveTo(p.x * astR, p.y * astR) : fxCtx.lineTo(p.x * astR, p.y * astR));
          fxCtx.stroke();
        }
        fxCtx.restore();
        fxCtx.restore();

        // 2b) 宽域牵引光锥
        const eFirst = emitters[0], eLast = emitters[emitters.length - 1];
        const coneG = fxCtx.createLinearGradient(midX, midY, tgt.x, tgt.y);
        coneG.addColorStop(0,    `rgba(56, 224, 255, ${0.22 * Math.min(1.4, power)})`);
        coneG.addColorStop(0.55, `rgba(14, 165, 233, ${0.13 * Math.min(1.4, power)})`);
        coneG.addColorStop(1,    `rgba(245, 158, 11, ${0.11 * Math.min(1.4, power)})`);
        fxCtx.fillStyle = coneG;
        fxCtx.beginPath();
        if (emitters.length === 1) {
          fxCtx.moveTo(eFirst.x - beamNX * 8 * scaleRef, eFirst.y - beamNY * 8 * scaleRef);
          fxCtx.lineTo(eFirst.x + beamNX * 8 * scaleRef, eFirst.y + beamNY * 8 * scaleRef);
        } else {
          fxCtx.moveTo(eFirst.x, eFirst.y);
          fxCtx.lineTo(eLast.x, eLast.y);
        }
        fxCtx.lineTo(tgt.x - beamNX * 22 * scaleRef, tgt.y - beamNY * 22 * scaleRef);
        fxCtx.lineTo(tgt.x + beamNX * 22 * scaleRef, tgt.y + beamNY * 22 * scaleRef);
        fxCtx.closePath(); fxCtx.fill();

        // 2c) 过载超级主裂解重光束
        if (surgeEase > 0.04) {
          const heavyW = (16 * surgeEase) * scaleRef;
          const cg = fxCtx.createLinearGradient(eCore.x, eCore.y, tgt.x, tgt.y);
          cg.addColorStop(0,   `rgba(224, 252, 255, ${0.85 * surgeEase})`);
          cg.addColorStop(0.5, `rgba(56, 224, 255, ${0.65 * surgeEase})`);
          cg.addColorStop(1,   `rgba(251, 191, 36, ${0.55 * surgeEase})`);
          fxCtx.strokeStyle = `rgba(34, 211, 238, ${0.32 * surgeEase})`;
          fxCtx.lineWidth = heavyW * 2.1;
          fxCtx.beginPath(); fxCtx.moveTo(eCore.x, eCore.y); fxCtx.lineTo(tgt.x, tgt.y); fxCtx.stroke();
          fxCtx.strokeStyle = cg;
          fxCtx.lineWidth = heavyW;
          fxCtx.beginPath(); fxCtx.moveTo(eCore.x, eCore.y); fxCtx.lineTo(tgt.x, tgt.y); fxCtx.stroke();
          fxCtx.strokeStyle = `rgba(255, 255, 255, ${0.95 * surgeEase})`;
          fxCtx.lineWidth = heavyW * 0.35;
          fxCtx.beginPath(); fxCtx.moveTo(eCore.x, eCore.y); fxCtx.lineTo(tgt.x, tgt.y); fxCtx.stroke();
        }

        // 2d) 每门发射口波动等离子光束 + 旋转磁约束环
        emitters.forEach((em, idx) => {
          const pulse = 0.88 + 0.12 * Math.sin(state.time * 26 + idx * 1.9);
          const segs = 14;
          const bdx = tgt.x - em.x, bdy = tgt.y - em.y;
          const blen = Math.hypot(bdx, bdy) || 1;
          const bnx = -bdy / blen, bny = bdx / blen;

          fxCtx.strokeStyle = `rgba(6, 182, 212, ${0.26 * Math.min(1.5, power) * pulse})`;
          fxCtx.lineWidth = (13 + surgeEase * 11) * scaleRef;
          fxCtx.beginPath(); fxCtx.moveTo(em.x, em.y); fxCtx.lineTo(tgt.x, tgt.y); fxCtx.stroke();

          fxCtx.strokeStyle = `rgba(56, 224, 255, ${0.78 * Math.min(1.4, power) * pulse})`;
          fxCtx.lineWidth = (4.8 + surgeEase * 3.6) * scaleRef;
          fxCtx.beginPath();
          for (let s = 0; s <= segs; s++) {
            const t = s / segs;
            const env = Math.sin(t * Math.PI);
            const wave = Math.sin(t * 16 - state.time * 28 + idx * 2.5) * (2.0 + surgeEase * 2.8) * env * scaleRef;
            const px = em.x + bdx * t + bnx * wave;
            const py = em.y + bdy * t + bny * wave;
            s === 0 ? fxCtx.moveTo(px, py) : fxCtx.lineTo(px, py);
          }
          fxCtx.stroke();

          fxCtx.strokeStyle = `rgba(245, 254, 255, ${0.95 * Math.min(1, power)})`;
          fxCtx.lineWidth = (1.6 + surgeEase * 1.3) * scaleRef;
          fxCtx.beginPath(); fxCtx.moveTo(em.x, em.y); fxCtx.lineTo(tgt.x, tgt.y); fxCtx.stroke();

          const ringX = em.x + (bdx / blen) * Math.min(14 * scaleRef, blen * 0.25);
          const ringY = em.y + (bdy / blen) * Math.min(14 * scaleRef, blen * 0.25);
          fxCtx.save();
          fxCtx.translate(ringX, ringY);
          fxCtx.rotate(Math.atan2(bdy, bdx));
          const ringPulse = 1 + 0.14 * Math.sin(state.time * 14 + idx * 3.1);
          fxCtx.strokeStyle = `rgba(165, 243, 252, ${0.85 * Math.min(1, power)})`;
          fxCtx.lineWidth = 1.7 * scaleRef;
          fxCtx.beginPath();
          fxCtx.ellipse(0, 0, 4.2 * scaleRef, 10.5 * ringPulse * scaleRef, 0, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();

          const eg = fxCtx.createRadialGradient(em.x, em.y, 1, em.x, em.y, (18 + surgeEase * 12) * scaleRef);
          eg.addColorStop(0,   `rgba(255, 255, 255, ${0.98 * Math.min(1, power)})`);
          eg.addColorStop(0.4, `rgba(56, 224, 255, ${0.70 * Math.min(1, power)})`);
          eg.addColorStop(1,   "rgba(6, 182, 212, 0)");
          fxCtx.fillStyle = eg; fxCtx.beginPath(); fxCtx.arc(em.x, em.y, (18 + surgeEase * 12) * scaleRef, 0, Math.PI * 2); fxCtx.fill();
        });

        // 2e) 双螺旋反向缠绕等离子丝
        const helixSteps = 32;
        for (let strand = 0; strand < 2; strand++) {
          const phaseOff = strand * Math.PI;
          fxCtx.strokeStyle = strand === 0
            ? `rgba(125, 249, 255, ${0.72 * Math.min(1.2, power)})`
            : `rgba(251, 191, 36, ${0.52 * Math.min(1.2, power)})`;
          fxCtx.lineWidth = (strand === 0 ? 2.0 : 1.4) * (1 + surgeEase * 0.6) * scaleRef;
          fxCtx.beginPath();
          for (let s = 0; s <= helixSteps; s++) {
            const t = s / helixSteps;
            const env = Math.sin(t * Math.PI);
            const radius = (8 + 12 * (1 - t * 0.45) + surgeEase * 7) * env * scaleRef;
            const ang = t * Math.PI * 6.0 - state.time * (strand === 0 ? 15 : -11) + phaseOff;
            const off = Math.sin(ang) * radius;
            const px = midX + beamDX * t + beamNX * off;
            const py = midY + beamDY * t + beamNY * off;
            s === 0 ? fxCtx.moveTo(px, py) : fxCtx.lineTo(px, py);
          }
          fxCtx.stroke();
        }

        // 2f) 多光束间跃动电弧
        if (emitters.length > 1 && Math.random() < 0.45 + surgeEase * 0.45) {
          const t1 = 0.15 + Math.random() * 0.55;
          const t2 = Math.min(0.95, t1 + 0.14 + Math.random() * 0.16);
          const ax = eFirst.x + (tgt.x - eFirst.x) * t1, ay = eFirst.y + (tgt.y - eFirst.y) * t1;
          const bx = eLast.x + (tgt.x - eLast.x) * t2,   by = eLast.y + (tgt.y - eLast.y) * t2;
          drawJaggedArc(fxCtx, ax, ay, bx, by, 6, 7.0, scaleRef, 0.72 * Math.min(1.3, power));
        }

        // 2g) 逆向高速牵引富矿微粒流
        for (let i = tractorMotes.length - 1; i >= 0; i--) {
          const m = tractorMotes[i];
          m.prog += m.speed * dt * (1.0 + surgeEase * 0.9);
          if (m.prog >= 1.0) { tractorMotes.splice(i, 1); continue; }
          const t = 1.0 - m.prog;
          const env = Math.sin(m.prog * Math.PI);
          const spiral = Math.sin(m.prog * 11 + m.phase) * m.amp * env * scaleRef;
          const mx = midX + beamDX * t + beamNX * spiral;
          const my = midY + beamDY * t + beamNY * spiral;
          const tx = mx + beamUX * 9 * scaleRef, ty = my + beamUY * 9 * scaleRef;
          fxCtx.strokeStyle = m.gold ? `rgba(253, 211, 77, ${0.88 * env})` : `rgba(165, 243, 252, ${0.85 * env})`;
          fxCtx.lineWidth = m.size * scaleRef;
          fxCtx.beginPath(); fxCtx.moveTo(tx, ty); fxCtx.lineTo(mx, my); fxCtx.stroke();
        }

        // 2h) 磁约束聚焦脉冲环
        for (let i = pulseRings.length - 1; i >= 0; i--) {
          const pr = pulseRings[i]; pr.prog += pr.speed * dt;
          if (pr.prog >= 1.0 && !pr.hitDone) {
            pr.hitDone = true;
            emitCrushSparks(tgt.x, tgt.y, pr.heavy ? 16 : 8, scaleRef, 0.32);
            emitRockDust(tgt.x, tgt.y, pr.heavy ? 4 : 2, scaleRef);
            impactWaves.push({ x: tgt.x, y: tgt.y, life: 0, maxLife: pr.heavy ? 0.42 : 0.30, maxR: (pr.heavy ? 54 : 34) * scaleRef });
          }
          if (pr.prog > 1.05) { pulseRings.splice(i, 1); continue; }
          if (pr.prog < 0) continue;
          const rx = midX + beamDX * pr.prog, ry = midY + beamDY * pr.prog;
          const k = Math.sin(pr.prog * Math.PI);
          fxCtx.save();
          fxCtx.translate(rx, ry); fxCtx.rotate(beamAng);
          fxCtx.strokeStyle = pr.heavy ? `rgba(224, 252, 255, ${0.95 * k})` : `rgba(103, 232, 249, ${0.85 * k})`;
          fxCtx.lineWidth = (pr.heavy ? 3.0 : 2.0) * scaleRef;
          fxCtx.beginPath();
          fxCtx.ellipse(0, 0, (pr.heavy ? 7.5 : 5.0) * scaleRef, (pr.heavy ? 22 : 15) * (0.7 + 0.5 * (1 - pr.prog)) * scaleRef, 0, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
        }

        // 2i) 靶点熔蚀冲击波环
        for (let i = impactWaves.length - 1; i >= 0; i--) {
          const iw = impactWaves[i]; iw.life += dt;
          if (iw.life >= iw.maxLife) { impactWaves.splice(i, 1); continue; }
          const p = iw.life / iw.maxLife, k = 1 - p;
          fxCtx.strokeStyle = `rgba(253, 224, 71, ${0.75 * k})`; fxCtx.lineWidth = 2.4 * k * scaleRef;
          fxCtx.beginPath(); fxCtx.arc(iw.x, iw.y, iw.maxR * p, 0, Math.PI * 2); fxCtx.stroke();
          fxCtx.strokeStyle = `rgba(56, 224, 255, ${0.65 * k})`; fxCtx.lineWidth = 1.6 * k * scaleRef;
          fxCtx.beginPath(); fxCtx.arc(iw.x, iw.y, iw.maxR * p * 0.72, 0, Math.PI * 2); fxCtx.stroke();
        }

        // 2j) 靶点白热熔蚀坑 + 星芒
        const craterR = (24 + surgeEase * 16 + Math.sin(state.time * 22) * 2.5) * scaleRef;
        const fg = fxCtx.createRadialGradient(tgt.x, tgt.y, 1, tgt.x, tgt.y, craterR);
        fg.addColorStop(0,    `rgba(255, 255, 255, ${0.98 * Math.min(1, power)})`);
        fg.addColorStop(0.24, `rgba(254, 240, 138, ${0.82 * Math.min(1, power)})`);
        fg.addColorStop(0.55, `rgba(249, 115, 22, ${0.46 * Math.min(1, power)})`);
        fg.addColorStop(0.82, `rgba(56, 224, 255, ${0.24 * Math.min(1, power)})`);
        fg.addColorStop(1,    "rgba(14, 165, 233, 0)");
        fxCtx.fillStyle = fg; fxCtx.beginPath(); fxCtx.arc(tgt.x, tgt.y, craterR, 0, Math.PI * 2); fxCtx.fill();

        const flareLen = (30 + surgeEase * 24) * scaleRef;
        const flG = fxCtx.createLinearGradient(tgt.x - flareLen, tgt.y, tgt.x + flareLen, tgt.y);
        flG.addColorStop(0, "rgba(56, 224, 255, 0)");
        flG.addColorStop(0.5, `rgba(255, 252, 230, ${0.78 * Math.min(1, power)})`);
        flG.addColorStop(1, "rgba(56, 224, 255, 0)");
        fxCtx.strokeStyle = flG; fxCtx.lineWidth = (2.0 + surgeEase * 1.5) * scaleRef;
        fxCtx.beginPath(); fxCtx.moveTo(tgt.x - flareLen, tgt.y); fxCtx.lineTo(tgt.x + flareLen, tgt.y); fxCtx.stroke();
      }

      // 3) 切割火花
      for (let i = cutSparks.length - 1; i >= 0; i--) {
        const sp = cutSparks[i]; sp.life += dt;
        if (sp.life >= sp.maxLife) { cutSparks.splice(i, 1); continue; }
        const ox = sp.x, oy = sp.y; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= 0.93; sp.vy *= 0.93;
        const k = 1 - sp.life / sp.maxLife;
        fxCtx.strokeStyle = sp.cyan ? `rgba(125, 249, 255, ${0.95 * k})` : `rgba(255, 205, 110, ${0.95 * k})`;
        fxCtx.lineWidth = sp.size * k;
        fxCtx.beginPath(); fxCtx.moveTo(ox, oy); fxCtx.lineTo(sp.x, sp.y); fxCtx.stroke();
      }

      // 4) 探照灯扫射光柱
      for (const sl of CFG.searchlights) {
        const pt = transformShipUV(sl.x, sl.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const ang = sl.baseAng + Math.sin(state.time * sl.speed + sl.phase) * sl.sweep;
        const len = sl.len * scaleRef;
        const ex = pt.x + Math.cos(ang) * len, ey = pt.y + Math.sin(ang) * len;
        const lg = fxCtx.createLinearGradient(pt.x, pt.y, ex, ey);
        const alphaBase = state.action === "mining" ? 0.22 : 0.10;
        if (sl.warm) {
          lg.addColorStop(0,   `rgba(255, 236, 179, ${alphaBase})`);
          lg.addColorStop(0.6, `rgba(251, 191, 36, ${alphaBase * 0.42})`);
          lg.addColorStop(1,   "rgba(245, 158, 11, 0)");
        } else {
          lg.addColorStop(0,   `rgba(224, 248, 255, ${alphaBase})`);
          lg.addColorStop(0.6, `rgba(125, 211, 252, ${alphaBase * 0.40})`);
          lg.addColorStop(1,   "rgba(56, 189, 248, 0)");
        }
        fxCtx.fillStyle = lg;
        fxCtx.beginPath();
        fxCtx.moveTo(pt.x, pt.y);
        fxCtx.lineTo(pt.x + Math.cos(ang - sl.spread) * len, pt.y + Math.sin(ang - sl.spread) * len);
        fxCtx.lineTo(pt.x + Math.cos(ang + sl.spread) * len, pt.y + Math.sin(ang + sl.spread) * len);
        fxCtx.closePath(); fxCtx.fill();
      }

      // 5) 矿仓装填进度状态灯带 + 满仓压缩脉冲
      // Deck guidance lamps follow the working bays.
      if(CFG.id==='t3'||CFG.id==='t4'){
        fxCtx.save();
        fxCtx.globalCompositeOperation='lighter';
        CFG.orePods.forEach((pod,i)=>{
          const p=transformShipUV(pod.x,pod.y,w,h,bobX,bobY,roll,pitch,state.smoothX,state.smoothY);
          fxCtx.globalAlpha=.48+.32*Math.sin(state.time*2-i*.75);
          fxCtx.shadowColor='#ffad45';fxCtx.shadowBlur=6*scaleRef;
          fxCtx.fillStyle='#ffcb73';
          fxCtx.fillRect(p.x-2*scaleRef,p.y-4*scaleRef,4*scaleRef,1.8*scaleRef);
        });
        fxCtx.restore();
      }
      CFG.orePods.forEach((pod, idx) => {
        const pt = transformShipUV(pod.x, pod.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const filled = state.action === "cruise" || idx < state.cargoFill;
        const waveGlow = state.cargoPulse > 0.02
          ? Math.max(0, 1.0 - Math.abs((1 - state.cargoPulse) * CFG.orePods.length - idx) * 0.45)
          : 0;
        if (!filled && waveGlow < 0.05) return;
        const pulse = 0.72 + 0.28 * Math.sin(state.time * 4.0 + idx * 0.6);
        const rad = (7.5 + waveGlow * 9) * scaleRef;
        const pg = fxCtx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, rad);
        if (waveGlow > 0.1) {
          pg.addColorStop(0,   `rgba(255, 255, 240, ${0.95 * waveGlow})`);
          pg.addColorStop(0.45,`rgba(56, 224, 255, ${0.72 * waveGlow})`);
          pg.addColorStop(1,   "rgba(14, 165, 233, 0)");
        } else {
          pg.addColorStop(0,   `rgba(255, 243, 196, ${0.88 * pulse})`);
          pg.addColorStop(0.45,`rgba(245, 158, 11, ${0.58 * pulse})`);
          pg.addColorStop(1,   "rgba(217, 119, 6, 0)");
        }
        fxCtx.fillStyle = pg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); fxCtx.fill();
      });

      // 6) 飞溅碎渣与蜂窝偏导护盾涟漪
      for (let i = debrisFlyers.length - 1; i >= 0; i--) {
        const df = debrisFlyers[i]; df.t += dt;
        const p = Math.min(1, df.t / df.dur);
        const sPt = transformShipUV(df.su, df.sv, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const tPt = transformShipUV(df.zone.x, df.zone.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const cx = sPt.x + (tPt.x - sPt.x) * p, cy = sPt.y + (tPt.y - sPt.y) * p;
        const p0 = Math.max(0, p - 0.25);
        const px = sPt.x + (tPt.x - sPt.x) * p0, py = sPt.y + (tPt.y - sPt.y) * p0;
        fxCtx.strokeStyle = "rgba(253, 186, 116, 0.85)"; fxCtx.lineWidth = 2.0 * scaleRef;
        fxCtx.beginPath(); fxCtx.moveTo(px, py); fxCtx.lineTo(cx, cy); fxCtx.stroke();
        if (p >= 1) {
          shieldRipples.push({ u: df.zone.x, v: df.zone.y, life: 0, maxLife: 0.65, maxR: 25 * scaleRef });
          emitCrushSparks(tPt.x, tPt.y, 7, scaleRef, 0.6);

          debrisFlyers.splice(i, 1);
        }
      }
      for (let i = shieldRipples.length - 1; i >= 0; i--) {
        const sr = shieldRipples[i]; sr.life += dt;
        if (sr.life >= sr.maxLife) { shieldRipples.splice(i, 1); continue; }
        const p = sr.life / sr.maxLife, k = Math.pow(1 - p, 1.3);
        const pt = transformShipUV(sr.u, sr.v, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const rHex = sr.maxR * (0.4 + 0.85 * p);
        fxCtx.strokeStyle = `rgba(56, 224, 255, ${0.85 * k})`; fxCtx.lineWidth = 1.9 * scaleRef;
        fxCtx.beginPath();
        for (let hIdx = 0; hIdx < 6; hIdx++) {
          const a = (hIdx / 6) * Math.PI * 2 + 0.5;
          const hx = pt.x + Math.cos(a) * rHex, hy = pt.y + Math.sin(a) * rHex * 0.72;
          hIdx === 0 ? fxCtx.moveTo(hx, hy) : fxCtx.lineTo(hx, hy);
        }
        fxCtx.closePath(); fxCtx.stroke();
        const sg = fxCtx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rHex);
        sg.addColorStop(0,   `rgba(186, 250, 255, ${0.42 * k})`);
        sg.addColorStop(0.6, `rgba(251, 191, 36, ${0.22 * k})`);
        sg.addColorStop(1,   "rgba(56, 224, 255, 0)");
        fxCtx.fillStyle = sg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rHex, 0, Math.PI * 2); fxCtx.fill();
      }

      // 7) 微型工程无人机编队
      const droneTgt = transformShipUV(CFG.miningTarget.x, CFG.miningTarget.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
      for (const dr of drones) {
        dr.angle += dr.speed * dt * (state.action === "mining" ? 1.0 : 0.65);
        let targetU, targetV;
        if (state.action === "mining") {
          if (dr.role === "cutter") {
            targetU = CFG.miningTarget.x + 0.048 + Math.cos(dr.angle) * dr.orbitRx;
            targetV = CFG.miningTarget.y - 0.038 + Math.sin(dr.angle) * dr.orbitRy;
          } else {
            dr.haulProg = (dr.haulProg + dt * 0.24) % 1.0;
            const trip = dr.haulProg < 0.5 ? dr.haulProg * 2 : (1.0 - dr.haulProg) * 2;
            const arcOff = Math.sin(dr.haulProg * Math.PI * 2) * 0.030;
            targetU = CFG.miningTarget.x + (CFG.intakeEnd.x - CFG.miningTarget.x) * trip * 0.85 + PERP_X * arcOff;
            targetV = CFG.miningTarget.y + (CFG.intakeEnd.y - CFG.miningTarget.y) * trip * 0.85 + PERP_Y * arcOff;
          }
        } else {
          const side = dr.id % 2 === 0 ? -1 : 1;
          const rank = Math.floor(dr.id / 2);
          targetU = 0.34 + rank * 0.14 + Math.cos(dr.angle) * 0.012;
          targetV = 0.56 + side * 0.18 + Math.sin(dr.angle) * 0.010;
        }
        dr.u += (targetU - dr.u) * Math.min(1, dt * 4.0);
        dr.v += (targetV - dr.v) * Math.min(1, dt * 4.0);
        const dPt = transformShipUV(dr.u, dr.v, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        dr.trail.push({ x: dPt.x, y: dPt.y });
        if (dr.trail.length > 12) dr.trail.shift();

        if (dr.trail.length > 2) {
          for (let ti = 1; ti < dr.trail.length; ti++) {
            const k = ti / dr.trail.length;
            fxCtx.strokeStyle = `rgba(251, 191, 36, ${0.55 * k})`; fxCtx.lineWidth = 1.8 * k * scaleRef;
            fxCtx.beginPath(); fxCtx.moveTo(dr.trail[ti - 1].x, dr.trail[ti - 1].y); fxCtx.lineTo(dr.trail[ti].x, dr.trail[ti].y); fxCtx.stroke();
          }
        }
        if (state.action === "mining" && dr.role === "cutter" && Math.sin(state.time * 2.2 + dr.id * 2.5) > -0.15) {
          fxCtx.strokeStyle = "rgba(125, 249, 255, 0.72)"; fxCtx.lineWidth = 1.4 * scaleRef;
          fxCtx.beginPath(); fxCtx.moveTo(dPt.x, dPt.y); fxCtx.lineTo(droneTgt.x, droneTgt.y); fxCtx.stroke();
        }
        fxCtx.fillStyle = "#fde68a";
        fxCtx.beginPath(); fxCtx.arc(dPt.x, dPt.y, 2.8 * scaleRef, 0, Math.PI * 2); fxCtx.fill();
        const dg = fxCtx.createRadialGradient(dPt.x, dPt.y, 0.5, dPt.x, dPt.y, 8 * scaleRef);
        dg.addColorStop(0, "rgba(255, 245, 200, 0.9)");
        dg.addColorStop(0.5, "rgba(245, 158, 11, 0.45)");
        dg.addColorStop(1, "rgba(245, 158, 11, 0)");
        fxCtx.fillStyle = dg; fxCtx.beginPath(); fxCtx.arc(dPt.x, dPt.y, 8 * scaleRef, 0, Math.PI * 2); fxCtx.fill();
      }

      // 8) 警示橙色频闪航标灯
      const beaconFreq = state.action === "mining" ? 5.2 : 2.8;
      for (const bc of CFG.beacons) {
        const pt = transformShipUV(bc.x, bc.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(state.time * beaconFreq + bc.phase), 2.4);
        const rad = (7 + 6 * pulse) * scaleRef;
        const bg = fxCtx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, rad);
        bg.addColorStop(0,   `rgba(255, 245, 220, ${0.9 * pulse})`);
        bg.addColorStop(0.4, `rgba(255, 115, 24, ${0.65 * pulse})`);
        bg.addColorStop(1,   "rgba(234, 88, 12, 0)");
        fxCtx.fillStyle = bg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }

      fxCtx.restore();
    }

    return {state,render,resize,bindShipTextures,pulse:triggerOverloadPulse, clear(){oreChunks.length=0;state.surge=0;}};
}
function harvester(CFG,opt,stageEl,glCanvas,fxCanvas,bgCanvas,gl){
    const fxCtx=fxCanvas.getContext("2d"), bgCtx=bgCanvas && bgCanvas.getContext("2d");
    const BOW_DX = -0.869;
    const BOW_DY =  0.495;
    const BOW_ANGLE = Math.atan2(BOW_DY, BOW_DX);
    const PERP_X = -BOW_DY;
    const PERP_Y =  BOW_DX;

    const state = {
      action: "cruise", bg: "space",
      vortexPower: 1.0, cloudPower: 1.0, depthPower: 1.0, thrustPower: 1.0,
      mouseX: 0, mouseY: 0, smoothX: 0, smoothY: 0,
      time: 0, spinAngle: 0, surge: 0, harvestBlend: 0,
      tankHudTimer: 0, harvestedCount: 0, tankFill: 2, cryoPulse: 0, frostLevel: 0.35,

    };


    const stars = Array.from({ length: 130 }, () => ({
      x: Math.random(), y: Math.random(),
      r: 0.6 + Math.random() * 1.45, a: 0.18 + Math.random() * 0.68,
      sp: 0.018 + Math.random() * 0.055,
      tint: Math.random() < 0.28 ? "teal" : (Math.random() < 0.22 ? "violet" : "white")
    }));

    const bgNebulaBlobs = Array.from({ length: 18 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.14 + Math.random() * 0.20,
      sp: 0.008 + Math.random() * 0.016,
      depth: 0.35 + (i % 3) * 0.35,
      phase: Math.random() * Math.PI * 2,
      palette: i % 3 // 0=emerald-teal, 1=deep-aqua, 2=bio-violet
    }));

    // 前景飘过的薄雾星云纱 (营造舰船穿梭于星云之中的纵深)
    const fgCloudVeils = Array.from({ length: 6 }, (_, i) => ({
      x: Math.random(),
      y: 0.15 + Math.random() * 0.75,
      r: 0.11 + Math.random() * 0.11,
      sp: 0.024 + Math.random() * 0.022,
      phase: i * 1.15
    }));

    const gasWisps = [];
    const nebulaClouds = [];
    const suctionRings = [];
    const pipePulses = [];
    const cryoMists = [];
    const iceCrystals = [];
    let drones = [];

    function resetDrones() {
      drones = Array.from({ length: CFG.droneCount }, (_, i) => ({
        id: i,
        angle: (i / Math.max(1, CFG.droneCount)) * Math.PI * 2,
        speed: 0.68 + i * 0.10,
        orbitRx: 0.062 + (i % 2) * 0.022,
        orbitRy: 0.048 + ((i + 1) % 2) * 0.018,
        u: CFG.cloudOrigin.x + 0.05, v: CFG.cloudOrigin.y - 0.04,
        trail: []
      }));
    }
    resetDrones();

    let cloudTimer = 0.6;
    let ringTimer = 0.7;
    let pipeTimer = 0.35;
    let mistTimer = 1.9;
    let wispAcc = 0;
    let crystalAcc = 0;

    function transformShipUV(u, v, w, h, bobX, bobY, roll, pitch, parX, parY) {
      const cx = w * 0.5, cy = h * 0.5;
      const px = (u - 0.5) * w, py = (v - 0.5) * h;
      const cosR = Math.cos(roll), sinR = Math.sin(roll);
      return {
        x: cx + (px * cosR - py * sinR) + bobX - parX * 14 * state.depthPower,
        y: cy + (px * sinR + py * cosR) * (1.0 + pitch * 0.04) + bobY - parY * 10 * state.depthPower
      };
    }

    function drawJaggedArc(ctx, x1, y1, x2, y2, segs, jitter, scaleRef, intensity) {
      const pts = [{ x: x1, y: y1 }];
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const env = Math.sin(t * Math.PI);
        const off = (Math.random() - 0.5) * 2 * jitter * env * scaleRef;
        pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
      }
      pts.push({ x: x2, y: y2 });
      ctx.strokeStyle = `rgba(24, 242, 178, ${0.42 * intensity})`;
      ctx.lineWidth = 4.6 * scaleRef;
      ctx.beginPath(); pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)); ctx.stroke();
      ctx.strokeStyle = `rgba(236, 253, 245, ${0.95 * intensity})`;
      ctx.lineWidth = 1.3 * scaleRef;
      ctx.beginPath(); pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)); ctx.stroke();
    }

    // ============ WebGL 伪 3D 视差 + 物理椭圆涡轮叶片旋转 + 储罐低温结霜 ============
    let glProg = null, glReady = false;
    let glTexColor = null, glTexMaps = null;
    const uniforms = {};

    function initWebGLProgram() {
      if (!gl || glProg) return;
      const vsSrc = `
        attribute vec2 aPos; varying vec2 vUv;
        void main() { vUv = aPos * 0.5 + 0.5; vUv.y = 1.0 - vUv.y; gl_Position = vec4(aPos, 0.0, 1.0); }
      `;
      const fsSrc = `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D uColorTex;
        uniform sampler2D uMapsTex;
        uniform vec2 uParallax;
        uniform vec2 uBob;
        uniform float uRoll;
        uniform float uDepth;
        uniform float uTime;
        uniform float uSpin;
        uniform float uHarvest;
        uniform float uSurge;
        uniform float uFrost;
        uniform vec2 uTexel;
        uniform vec4 uTurb1;
        uniform float uTurb1Tilt;
        uniform vec4 uTurb2;
        uniform float uTurb2Tilt;

        vec2 rot2(vec2 p, float a) {
          float c = cos(a), s = sin(a);
          return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        }
        vec2 rotateUV(vec2 uv, float a) {
          return rot2(uv - 0.5, a) + 0.5;
        }

        // 在椭圆透视校正后的圆盘坐标系内执行真实涡轮物理旋转
        void applyTurbineSpin(inout vec2 uv, vec4 turb, float tilt, float spinAng, inout float tMask) {
          if (turb.z < 0.005) return;
          vec2 d = rot2(uv - turb.xy, -tilt);
          vec2 normP = vec2(d.x / turb.z, d.y / turb.w);
          float r = length(normP);
          if (r < 1.0) {
            // 外缘 0.78~1.0 平滑过渡到静止机匣，内部 0~0.78 刚性高速旋转叶片
            float bladeMask = 1.0 - smoothstep(0.76, 0.98, r);
            float rotAngle = spinAng * bladeMask;
            vec2 sp = rot2(normP, rotAngle);
            vec2 backD = vec2(sp.x * turb.z, sp.y * turb.w);
            uv = turb.xy + rot2(backD, tilt);
            tMask = max(tMask, bladeMask);
          }
        }

        void main() {
          vec2 uv = rotateUV(vUv - uBob, -uRoll);
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
          vec2 pOff = uParallax * (0.017 * uDepth);
          float h0 = texture2D(uMapsTex, uv).r;
          vec2 uvP = uv + pOff * (h0 - 0.38);
          float h1 = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0)).r;
          uvP = uv + pOff * (0.5 * (h0 + h1) - 0.38);

          // 局部涡轮旋转 UV 采样
          vec2 uvSpin = uvP;
          float tMask = 0.0;
          applyTurbineSpin(uvSpin, uTurb1, uTurb1Tilt, uSpin, tMask);
          applyTurbineSpin(uvSpin, uTurb2, uTurb2Tilt, -uSpin * 1.05, tMask);
          uvSpin = clamp(uvSpin, 0.0, 1.0);

          vec4 col  = texture2D(uColorTex, uvSpin);
          vec4 maps = texture2D(uMapsTex,  uvSpin);
          float alphaCheck = texture2D(uMapsTex, clamp(uvP, 0.0, 1.0)).a;
          if (alphaCheck < 0.02) discard;

          float dL = texture2D(uMapsTex, clamp(uvP - vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;
          float dR = texture2D(uMapsTex, clamp(uvP + vec2(uTexel.x * 2.0, 0.0), 0.0, 1.0)).r;
          float dU = texture2D(uMapsTex, clamp(uvP - vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;
          float dD = texture2D(uMapsTex, clamp(uvP + vec2(0.0, uTexel.y * 2.0), 0.0, 1.0)).r;
          vec3 N = normalize(vec3((dL - dR) * 4.0, (dU - dD) * 4.0, 0.56));

          vec3 L1 = normalize(vec3(-0.50 + uParallax.x * 0.45, -0.58 + uParallax.y * 0.45, 0.78));
          vec3 L2 = normalize(vec3(-0.82, 0.48, 0.36));
          vec3 V  = vec3(0.0, 0.0, 1.0);

          float diff1 = max(dot(N, L1), 0.0);
          float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 26.0) * maps.g;
          float diffGas = max(dot(N, L2), 0.0) * (uHarvest * 0.25 + uSurge * 0.72);
          float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);

          vec3 base = col.rgb * (0.85 + 0.30 * diff1);
          base += vec3(0.92, 0.99, 1.0) * spec1 * 0.46;
          base += vec3(0.10, 0.95, 0.70) * diffGas * (0.38 + 0.35 * maps.g);
          base += vec3(0.18, 0.88, 0.82) * rim * 0.13;

          // 储气罐低温冷霜结晶高光 (作用于极地白球罐高亮度低饱和表面)
          float minC = min(col.r, min(col.g, col.b));
          float maxC = max(col.r, max(col.g, col.b));
          float isWhiteTank = smoothstep(0.56, 0.78, minC) * (1.0 - smoothstep(0.08, 0.22, maxC - minC));
          float frostGrain = 0.5 + 0.5 * sin(uvP.x * 240.0 + uvP.y * 190.0) * cos(uvP.y * 220.0 - uTime * 1.4);
          base += vec3(0.45, 0.88, 1.0) * isWhiteTank * uFrost * (0.14 + 0.20 * frostGrain + 0.28 * rim);

          // 自发光分离：离子碧绿集气环 vs 暖橙压力灯
          float isTeal = step(col.r + 0.06, col.g);
          float ringPulse = 0.50 + 0.50 * uHarvest + uSurge * 0.95 + 0.18 * sin(uTime * 11.0 + uvP.x * 18.0);
          float orangePulse = 0.65 + 0.35 * sin(uTime * 4.5 + uvP.y * 10.0);
          vec3 glowTint = mix(
            vec3(1.0, 0.42, 0.18) * orangePulse,
            vec3(0.10, 0.96, 0.72) * ringPulse,
            isTeal
          );
          base += glowTint * maps.b * 0.85;

          // 涡轮高速旋转动感辉光
          base += vec3(0.16, 0.98, 0.78) * tMask * (0.14 * uHarvest + 0.42 * uSurge);

          gl_FragColor = vec4(base, alphaCheck);
        }
      `;
      function compile(type, src) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s;
      }
      glProg = gl.createProgram();
      gl.attachShader(glProg, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(glProg, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(glProg);
      if(!gl.getProgramParameter(glProg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(glProg));
      gl.useProgram(glProg);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(glProg, "aPos");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      glTexColor = gl.createTexture();
      glTexMaps  = gl.createTexture();
      gl.uniform1i(gl.getUniformLocation(glProg, "uColorTex"), 0);
      gl.uniform1i(gl.getUniformLocation(glProg, "uMapsTex"), 1);
      ["uParallax","uBob","uRoll","uDepth","uTime","uSpin","uHarvest","uSurge","uFrost","uTexel","uTurb1","uTurb1Tilt","uTurb2","uTurb2Tilt"].forEach(k => {
        uniforms[k] = gl.getUniformLocation(glProg, k);
      });
      gl.disable(gl.BLEND);
    }

    function bindShipTextures(colorImg, mapsImg) {
      if (!gl) return;
      initWebGLProgram();
      function upload(unit, tex, img) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      }
      upload(0, glTexColor, colorImg);
      upload(1, glTexMaps,  mapsImg);
      gl.useProgram(glProg);
      gl.uniform2f(uniforms.uTexel, 1 / colorImg.width, 1 / colorImg.height);
      gl.uniform4f(uniforms.uTurb1, CFG.turb1[0], CFG.turb1[1], CFG.turb1[2], CFG.turb1[3]);
      gl.uniform1f(uniforms.uTurb1Tilt, CFG.turb1Tilt);
      gl.uniform4f(uniforms.uTurb2, CFG.turb2[0], CFG.turb2[1], CFG.turb2[2], CFG.turb2[3]);
      gl.uniform1f(uniforms.uTurb2Tilt, CFG.turb2Tilt);
      glReady = true;
    }

    function emitCryoMist(w, h, bobX, bobY, roll, pitch, scaleRef, mult = 1.0) {
      for (const v of CFG.cryoVents) {
        const pt = transformShipUV(v.x, v.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const baseVx = PERP_X * v.dir * 0.65, baseVy = PERP_Y * v.dir * 0.65 - 0.55;
        const count = mult > 0.85 ? 5 : 3;
        for (let k = 0; k < count; k++) {
          const ang = Math.atan2(baseVy, baseVx) + (Math.random() - 0.5) * 0.55;
          const sp = (38 + Math.random() * 62) * mult * scaleRef;
          cryoMists.push({
            x: pt.x + Math.cos(ang) * 3 * scaleRef,
            y: pt.y + Math.sin(ang) * 3 * scaleRef,
            vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
            r: (6.5 + Math.random() * 7.5) * mult * scaleRef,
            life: 0, maxLife: 0.72 + Math.random() * 0.45
          });
        }
      }
    }

    function spawnNebulaPocket(isRare = false) {
      const intakeIdx = Math.floor(Math.random() * CFG.intakes.length);
      nebulaClouds.push({
        prog: 0,
        speed: (isRare ? 0.30 : 0.36) + Math.random() * 0.10,
        intakeIdx,
        swirlPhase: Math.random() * Math.PI * 2,
        swirlAmp: (0.025 + Math.random() * 0.032) * (Math.random() < 0.5 ? 1 : -1),
        r: isRare ? (28 + Math.random() * 12) : (16 + Math.random() * 10),
        rare: isRare
      });
    }

    function triggerSiphonSurge() {
      if(state.action!=="harvest")return;
      const w = fxCanvas.width, h = fxCanvas.height, scaleRef = w / 1024;
      state.surge = 1.0;

      emitCryoMist(w, h, 0, 0, 0, 0, scaleRef, 1.25);
      for (let i = 0; i < CFG.intakes.length; i++) {
        suctionRings.push({ prog: 0.0,  speed: 1.9, intakeIdx: i, heavy: true });
        suctionRings.push({ prog: -0.2, speed: 1.9, intakeIdx: i, heavy: true });
      }
      spawnNebulaPocket(true);
      spawnNebulaPocket(false);
      for (let pi = 0; pi < CFG.pipePaths.length; pi++) {
        pipePulses.push({ pathIdx: pi, prog: 0, speed: 1.35, rare: true });
      }
    }

    let lastTs = 0;
    function resize() {
      const rect = stageEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, (window.innerWidth<700 ? opt.mobileMaxDpr : opt.maxDpr) || 1.5);
      const pw = Math.max(2, Math.round(rect.width * dpr));
      const ph = Math.max(2, Math.round(rect.height * dpr));
      if (glCanvas.width !== pw || glCanvas.height !== ph) {
        bgCanvas.width = pw; bgCanvas.height = ph;
        glCanvas.width = pw; glCanvas.height = ph;
        fxCanvas.width = pw; fxCanvas.height = ph;
        if (gl) gl.viewport(0, 0, pw, ph);
      }
    }

    function render(ts) {

      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      state.time += dt;
      state.surge     = Math.max(0, state.surge     - dt * 1.65);
      state.cryoPulse = Math.max(0, state.cryoPulse - dt * 1.15);

      const targetHarv = state.action === "harvest" ? 1.0 : 0.0;
      state.harvestBlend += (targetHarv - state.harvestBlend) * Math.min(1, dt * 4.2);

      // 物理涡轮连续积角：采气态匀速旋转、过载飙升、巡航慢速怠速
      const spinSpeed = (0.45 + state.harvestBlend * 3.6 * state.vortexPower + state.surge * state.surge * 8.5);
      state.spinAngle += dt * spinSpeed;

      // 储罐低温结霜程度平滑跟随液位
      const targetFrost = state.action==="cruise" ? .95 : (state.tankFill / Math.max(1, CFG.gasTanks.length)) * 0.95 + state.cryoPulse * 0.65;
      state.frostLevel += (targetFrost - state.frostLevel) * Math.min(1, dt * 3.0);

      const w = fxCanvas.width, h = fxCanvas.height, scaleRef = w / 1024;
      state.smoothX += (state.mouseX - state.smoothX) * Math.min(1, dt * 7);
      state.smoothY += (state.mouseY - state.smoothY) * Math.min(1, dt * 7);

      const surgeEase = state.surge * state.surge;
      const bobX = (Math.sin(state.time * 0.88) * 2.6 + BOW_DX * surgeEase * 3.5) * scaleRef;
      const bobY = (Math.cos(state.time * 1.12) * 3.0 + BOW_DY * surgeEase * 3.5) * scaleRef;
      const roll = Math.sin(state.time * 0.68) * 0.009 + state.smoothX * 0.016 * state.depthPower;
      const pitch = state.smoothY * 0.35 * state.depthPower;

      // 自动采气循环
      if (state.action === "harvest" && state.cloudPower > 0.04) {
        cloudTimer -= dt * state.cloudPower;
        if (cloudTimer <= 0) {
          cloudTimer = 1.25 + Math.random() * 0.85;
          spawnNebulaPocket(Math.random() < 0.32);
        }
      }
      if (state.action === "harvest" && state.vortexPower > 0.06) {
        ringTimer -= dt * (0.75 + 0.45 * state.vortexPower);
        if (ringTimer <= 0) {
          ringTimer = 0.72 + Math.random() * 0.35;
          for (let i = 0; i < CFG.intakes.length; i++) {
            suctionRings.push({ prog: 0, speed: 1.25, intakeIdx: i, heavy: false });
          }
        }
        pipeTimer -= dt * (0.7 + 0.5 * state.vortexPower);
        if (pipeTimer <= 0) {
          pipeTimer = 0.42 + Math.random() * 0.25;
          const pi = Math.floor(Math.random() * CFG.pipePaths.length);
          pipePulses.push({ pathIdx: pi, prog: 0, speed: 0.85 + Math.random() * 0.25, rare: false });
        }
        mistTimer -= dt;
        if (mistTimer <= 0) {
          mistTimer = 2.4 + Math.random() * 1.4;
          emitCryoMist(w, h, bobX, bobY, roll, pitch, scaleRef, 0.72);
        }
        wispAcc += dt * 44 * state.vortexPower;
        while (wispAcc >= 1) {
          wispAcc -= 1;
          gasWisps.push({
            prog: 0,
            speed: 0.48 + Math.random() * 0.55,
            intakeIdx: Math.floor(Math.random() * CFG.intakes.length),
            phase: Math.random() * Math.PI * 2,
            amp: 12 + Math.random() * 28,
            size: 1.4 + Math.random() * 2.2,
            hue: Math.random() < 0.65 ? "teal" : (Math.random() < 0.5 ? "aqua" : "violet")
          });
        }
        // 低温凝结冰晶微粒
        crystalAcc += dt * 16 * state.vortexPower;
        while (crystalAcc >= 1) {
          crystalAcc -= 1;
          const ink = CFG.intakes[Math.floor(Math.random() * CFG.intakes.length)];
          const iPt = transformShipUV(ink.x, ink.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const a = Math.random() * Math.PI * 2;
          const dist = (15 + Math.random() * 48) * scaleRef;
          iceCrystals.push({
            x: iPt.x + Math.cos(a) * dist,
            y: iPt.y + Math.sin(a) * dist,
            vx: (Math.random() - 0.5) * 28 * scaleRef,
            vy: (-12 - Math.random() * 22) * scaleRef,
            size: (2.0 + Math.random() * 2.4) * scaleRef,
            rot: Math.random() * Math.PI,
            life: 0, maxLife: 0.65 + Math.random() * 0.55
          });
        }
      }

      // 0. 背景层 (bg-canvas): 深空星空 + 多层视差体积气云海
      bgCtx.clearRect(0, 0, w, h);
      if (state.bg === "space") {
        const speedMult = state.action === "cruise" ? 2.1 : 0.45;
        const cDens = state.cloudPower;
        if (cDens > 0.02) {
          bgCtx.save();
          bgCtx.globalCompositeOperation = "lighter";
          for (const nb of bgNebulaBlobs) {
            nb.x += -BOW_DX * nb.sp * dt * speedMult * nb.depth;
            nb.y += -BOW_DY * nb.sp * dt * speedMult * nb.depth;
            if (nb.x > 1.25) nb.x -= 1.5;
            if (nb.y < -0.25) nb.y += 1.5;
            const px = nb.x * w - state.smoothX * 26 * nb.depth * state.depthPower;
            const py = nb.y * h - state.smoothY * 18 * nb.depth * state.depthPower;
            const rad = nb.r * w * (0.92 + 0.08 * Math.sin(state.time * 0.6 + nb.phase));
            const alpha = (0.11 + 0.06 * state.harvestBlend + surgeEase * 0.06) * cDens;
            const ng = bgCtx.createRadialGradient(px, py, rad * 0.08, px, py, rad);
            if (nb.palette === 0) {
              ng.addColorStop(0,   `rgba(24, 242, 178, ${alpha})`);
              ng.addColorStop(0.5, `rgba(13, 148, 136, ${alpha * 0.45})`);
              ng.addColorStop(1,   "rgba(13, 148, 136, 0)");
            } else if (nb.palette === 1) {
              ng.addColorStop(0,   `rgba(14, 165, 233, ${alpha * 0.9})`);
              ng.addColorStop(0.5, `rgba(3, 105, 161, ${alpha * 0.4})`);
              ng.addColorStop(1,   "rgba(3, 105, 161, 0)");
            } else {
              ng.addColorStop(0,   `rgba(139, 92, 246, ${alpha * 0.65})`);
              ng.addColorStop(0.5, `rgba(88, 28, 135, ${alpha * 0.30})`);
              ng.addColorStop(1,   "rgba(88, 28, 135, 0)");
            }
            bgCtx.fillStyle = ng;
            bgCtx.beginPath(); bgCtx.arc(px, py, rad, 0, Math.PI * 2); bgCtx.fill();
          }
          bgCtx.restore();
        }
        bgCtx.save();
        for (const s of stars) {
          s.x += -BOW_DX * s.sp * dt * speedMult;
          s.y += -BOW_DY * s.sp * dt * speedMult;
          if (s.x > 1.02) s.x -= 1.04;
          if (s.y < -0.02) s.y += 1.04;
          const tw = 0.65 + 0.35 * Math.sin(state.time * 2.2 + s.x * 42);
          if (s.tint === "teal")        bgCtx.fillStyle = `rgba(120, 250, 215, ${s.a * tw})`;
          else if (s.tint === "violet") bgCtx.fillStyle = `rgba(196, 181, 253, ${s.a * tw})`;
          else                          bgCtx.fillStyle = `rgba(226, 238, 245, ${s.a * tw})`;
          bgCtx.beginPath(); bgCtx.arc(s.x * w, s.y * h, s.r * scaleRef, 0, Math.PI * 2); bgCtx.fill();
        }
        bgCtx.restore();
      }

      // 1. WebGL 渲染舰体 (含涡轮物理旋转 + 储罐结霜)
      if (glReady) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(glProg);
        gl.uniform2f(uniforms.uParallax, state.smoothX, state.smoothY);
        gl.uniform2f(uniforms.uBob, bobX / w, bobY / h);
        gl.uniform1f(uniforms.uRoll, roll);
        gl.uniform1f(uniforms.uDepth, state.depthPower);
        gl.uniform1f(uniforms.uTime, state.time);
        gl.uniform1f(uniforms.uSpin, state.spinAngle);
        gl.uniform1f(uniforms.uHarvest, state.harvestBlend * state.vortexPower);
        gl.uniform1f(uniforms.uSurge, surgeEase);
        gl.uniform1f(uniforms.uFrost, state.frostLevel);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 2. 前景动效层 (fx-canvas)
      fxCtx.clearRect(0, 0, w, h);

      // 尾部低温蓝白离子尾焰
      const thrustAng = BOW_ANGLE + Math.PI;
      if (state.thrustPower > 0.02) {
        const cruiseBoost = (state.action === "cruise" ? 1.50 : 0.72) + surgeEase * 0.55;
        fxCtx.save();
        fxCtx.globalCompositeOperation = "lighter";
        CFG.thrusters.forEach((th, i) => {
          const pt = transformShipUV(th.x, th.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const fl = 0.87 + 0.13 * Math.sin(state.time * 32 + i * 1.8);
          const len = 44 * th.size * cruiseBoost * state.thrustPower * fl * scaleRef;
          const rad = 8.8 * th.size * (0.9 + cruiseBoost * 0.15) * state.thrustPower * scaleRef;
          fxCtx.save(); fxCtx.translate(pt.x, pt.y); fxCtx.rotate(thrustAng);
          const g1 = fxCtx.createLinearGradient(0, 0, len, 0);
          g1.addColorStop(0,    "rgba(240, 253, 255, 0.96)");
          g1.addColorStop(0.30, "rgba(56, 189, 248, 0.82)");
          g1.addColorStop(0.68, "rgba(24, 242, 178, 0.34)");
          g1.addColorStop(1,    "rgba(14, 116, 144, 0)");
          fxCtx.fillStyle = g1;
          fxCtx.beginPath();
          fxCtx.moveTo(0, -rad * 0.72);
          fxCtx.quadraticCurveTo(len * 0.55, -rad * 0.38, len, 0);
          fxCtx.quadraticCurveTo(len * 0.55,  rad * 0.38, 0, rad * 0.72);
          fxCtx.closePath(); fxCtx.fill();
          fxCtx.restore();
        });
        fxCtx.restore();
      }

      // 低温液氮白雾泄压
      fxCtx.save();
      for (let i = cryoMists.length - 1; i >= 0; i--) {
        const cm = cryoMists[i]; cm.life += dt;
        if (cm.life >= cm.maxLife) { cryoMists.splice(i, 1); continue; }
        cm.x += cm.vx * dt; cm.y += cm.vy * dt; cm.vx *= 0.94; cm.vy *= 0.94;
        const p = cm.life / cm.maxLife, rad = cm.r * (0.65 + p * 2.4), alpha = Math.pow(1 - p, 1.35) * 0.56;
        const sg = fxCtx.createRadialGradient(cm.x, cm.y, rad * 0.1, cm.x, cm.y, rad);
        sg.addColorStop(0,   `rgba(236, 254, 255, ${alpha})`);
        sg.addColorStop(0.5, `rgba(186, 230, 253, ${alpha * 0.55})`);
        sg.addColorStop(1,   "rgba(125, 211, 252, 0)");
        fxCtx.fillStyle = sg; fxCtx.beginPath(); fxCtx.arc(cm.x, cm.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }
      fxCtx.restore();

      // Additive 气体涡流 & 磁约束 & 探照灯 & 冰晶层
      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      fxCtx.lineCap = "round";

      const activeHarv = state.harvestBlend * state.vortexPower;
      const cloudPt = transformShipUV(
        CFG.cloudOrigin.x + Math.sin(state.time * 0.9) * 0.012,
        CFG.cloudOrigin.y + Math.cos(state.time * 0.7) * 0.010,
        w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY
      );

      // 0) 前景薄雾气云纱 (仅星云模式，极淡飘过舰首营造穿云感)
      if (state.bg === "space" && state.cloudPower > 0.05) {
        const spd = state.action === "cruise" ? 2.1 : 0.55;
        for (const fv of fgCloudVeils) {
          fv.x += -BOW_DX * fv.sp * dt * spd;
          fv.y += -BOW_DY * fv.sp * dt * spd;
          if (fv.x > 1.2) fv.x -= 1.4;
          if (fv.y < -0.2) fv.y += 1.4;
          const fx = fv.x * w - state.smoothX * 32 * state.depthPower;
          const fy = fv.y * h - state.smoothY * 22 * state.depthPower;
          const fr = fv.r * w;
          const fa = 0.045 * state.cloudPower;
          const vg = fxCtx.createRadialGradient(fx, fy, 4, fx, fy, fr);
          vg.addColorStop(0, `rgba(45, 212, 191, ${fa})`);
          vg.addColorStop(1, "rgba(45, 212, 191, 0)");
          fxCtx.fillStyle = vg; fxCtx.beginPath(); fxCtx.arc(fx, fy, fr, 0, Math.PI * 2); fxCtx.fill();
        }
      }

      // 1) 舰桥穿云探照灯 (丁达尔体积光锥)
      for (const sl of CFG.searchlights) {
        const pt = transformShipUV(sl.x, sl.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const ang = sl.baseAng + Math.sin(state.time * sl.speed + sl.phase) * sl.sweep;
        const len = sl.len * scaleRef;
        const ex = pt.x + Math.cos(ang) * len, ey = pt.y + Math.sin(ang) * len;
        const lg = fxCtx.createLinearGradient(pt.x, pt.y, ex, ey);
        const aBase = (state.action === "harvest" ? 0.22 : 0.11) * (0.65 + 0.35 * state.cloudPower);
        if (sl.warm) {
          lg.addColorStop(0,   `rgba(255, 232, 200, ${aBase})`);
          lg.addColorStop(0.6, `rgba(251, 146, 60, ${aBase * 0.42})`);
          lg.addColorStop(1,   "rgba(242, 92, 42, 0)");
        } else {
          lg.addColorStop(0,   `rgba(224, 255, 248, ${aBase})`);
          lg.addColorStop(0.6, `rgba(45, 212, 191, ${aBase * 0.40})`);
          lg.addColorStop(1,   "rgba(24, 242, 178, 0)");
        }
        fxCtx.fillStyle = lg;
        fxCtx.beginPath();
        fxCtx.moveTo(pt.x, pt.y);
        fxCtx.lineTo(pt.x + Math.cos(ang - sl.spread) * len, pt.y + Math.sin(ang - sl.spread) * len);
        fxCtx.lineTo(pt.x + Math.cos(ang + sl.spread) * len, pt.y + Math.sin(ang + sl.spread) * len);
        fxCtx.closePath(); fxCtx.fill();
      }

      // 2) 前方星云气团源 + 螺旋虹吸丝带 + 进气口静电跳弧
      if (activeHarv > 0.03 || surgeEase > 0.04) {
        const power = Math.min(1.9, activeHarv + surgeEase * 1.2);
        const vis = Math.min(1.0, state.harvestBlend * 1.2 + surgeEase);

        for (let k = 0; k < 3; k++) {
          const ox = Math.cos(state.time * 0.7 + k * 2.1) * 18 * scaleRef;
          const oy = Math.sin(state.time * 0.9 + k * 2.1) * 14 * scaleRef;
          const cr = (54 + k * 14 + surgeEase * 20) * scaleRef;
          const ng = fxCtx.createRadialGradient(cloudPt.x + ox, cloudPt.y + oy, 2, cloudPt.x + ox, cloudPt.y + oy, cr);
          if (k === 0) {
            ng.addColorStop(0,   `rgba(24, 242, 178, ${0.34 * vis})`);
            ng.addColorStop(0.55,`rgba(14, 165, 233, ${0.16 * vis})`);
            ng.addColorStop(1,   "rgba(14, 165, 233, 0)");
          } else if (k === 1) {
            ng.addColorStop(0,   `rgba(56, 189, 248, ${0.26 * vis})`);
            ng.addColorStop(0.55,`rgba(139, 92, 246, ${0.12 * vis})`);
            ng.addColorStop(1,   "rgba(139, 92, 246, 0)");
          } else {
            ng.addColorStop(0,   `rgba(167, 243, 208, ${0.24 * vis})`);
            ng.addColorStop(0.55,`rgba(24, 242, 178, ${0.10 * vis})`);
            ng.addColorStop(1,   "rgba(16, 185, 129, 0)");
          }
          fxCtx.fillStyle = ng; fxCtx.beginPath(); fxCtx.arc(cloudPt.x + ox, cloudPt.y + oy, cr, 0, Math.PI * 2); fxCtx.fill();
        }

        CFG.intakes.forEach((ink, idx) => {
          const iPt = transformShipUV(ink.x, ink.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
          const dx = iPt.x - cloudPt.x, dy = iPt.y - cloudPt.y;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist, ny = dx / dist;

          const cg = fxCtx.createLinearGradient(cloudPt.x, cloudPt.y, iPt.x, iPt.y);
          cg.addColorStop(0,   "rgba(24, 242, 178, 0)");
          cg.addColorStop(0.5, `rgba(24, 242, 178, ${0.14 * Math.min(1.4, power)})`);
          cg.addColorStop(1,   `rgba(167, 243, 208, ${0.28 * Math.min(1.4, power)})`);
          fxCtx.fillStyle = cg;
          fxCtx.beginPath();
          fxCtx.moveTo(cloudPt.x - nx * 32 * scaleRef, cloudPt.y - ny * 32 * scaleRef);
          fxCtx.lineTo(cloudPt.x + nx * 32 * scaleRef, cloudPt.y + ny * 32 * scaleRef);
          fxCtx.lineTo(iPt.x + nx * 12 * scaleRef, iPt.y + ny * 12 * scaleRef);
          fxCtx.lineTo(iPt.x - nx * 12 * scaleRef, iPt.y - ny * 12 * scaleRef);
          fxCtx.closePath(); fxCtx.fill();

          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const pOff = sIdx * (Math.PI * 2 / 3) + idx * 1.1;
            fxCtx.strokeStyle = sIdx === 0
              ? `rgba(24, 242, 178, ${0.72 * Math.min(1.3, power)})`
              : (sIdx === 1 ? `rgba(103, 232, 249, ${0.56 * Math.min(1.3, power)})` : `rgba(196, 181, 253, ${0.38 * Math.min(1.3, power)})`);
            fxCtx.lineWidth = (sIdx === 0 ? 2.6 : 1.7) * (1 + surgeEase * 0.6) * scaleRef;
            fxCtx.beginPath();
            const steps = 28;
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const taper = Math.pow(1 - t, 0.85) * Math.sin(t * Math.PI * 0.92 + 0.12);
              const rad = (24 + surgeEase * 12) * taper * scaleRef;
              const ang = t * Math.PI * 4.5 - state.time * (6.8 + surgeEase * 6.0) + pOff;
              const px = cloudPt.x + dx * t + nx * Math.sin(ang) * rad;
              const py = cloudPt.y + dy * t + ny * Math.sin(ang) * rad;
              s === 0 ? fxCtx.moveTo(px, py) : fxCtx.lineTo(px, py);
            }
            fxCtx.stroke();
          }

          // 进气环内部涡流核心扫光 + 偶发电离静电弧
          const rX = ink.rx * w * 0.45, rY = ink.ry * h * 0.45;
          fxCtx.save();
          fxCtx.translate(iPt.x, iPt.y);
          fxCtx.rotate(ink.tilt);
          const vGrad = fxCtx.createRadialGradient(0, 0, 2, 0, 0, Math.max(rX, rY) * 1.2);
          vGrad.addColorStop(0,   `rgba(236, 253, 245, ${0.36 * Math.min(1.3, power)})`);
          vGrad.addColorStop(0.5, `rgba(24, 242, 178, ${0.24 * Math.min(1.3, power)})`);
          vGrad.addColorStop(1,   "rgba(16, 185, 129, 0)");
          fxCtx.fillStyle = vGrad;
          fxCtx.beginPath(); fxCtx.ellipse(0, 0, rX * 1.12, rY * 1.12, 0, 0, Math.PI * 2); fxCtx.fill();

          const spinA = state.spinAngle * 1.2 + idx * 1.5;
          fxCtx.strokeStyle = `rgba(167, 243, 208, ${0.80 * Math.min(1.2, power)})`;
          fxCtx.lineWidth = (2.0 + surgeEase * 1.4) * scaleRef;
          for (let b = 0; b < 3; b++) {
            const a0 = spinA + b * (Math.PI * 2 / 3);
            fxCtx.beginPath(); fxCtx.ellipse(0, 0, rX * 0.80, rY * 0.80, 0, a0, a0 + 0.72); fxCtx.stroke();
          }

          // 进气环边缘电离静电跳弧
          if (Math.random() < 0.24 + surgeEase * 0.55) {
            const a1 = Math.random() * Math.PI * 2;
            const a2 = a1 + 0.55 + Math.random() * 0.65;
            drawJaggedArc(
              fxCtx,
              Math.cos(a1) * rX * 0.88, Math.sin(a1) * rY * 0.88,
              Math.cos(a2) * rX * 0.88, Math.sin(a2) * rY * 0.88,
              5, 4.5, scaleRef, 0.78 * Math.min(1.3, power)
            );
          }
          fxCtx.restore();
        });
      }

      // 3) 低温凝结冰晶微粒 (菱形闪光结晶)
      for (let i = iceCrystals.length - 1; i >= 0; i--) {
        const ic = iceCrystals[i]; ic.life += dt;
        if (ic.life >= ic.maxLife) { iceCrystals.splice(i, 1); continue; }
        ic.x += ic.vx * dt; ic.y += ic.vy * dt; ic.rot += dt * 3.5;
        const k = Math.sin((ic.life / ic.maxLife) * Math.PI);
        fxCtx.save();
        fxCtx.translate(ic.x, ic.y); fxCtx.rotate(ic.rot);
        fxCtx.fillStyle = `rgba(224, 254, 255, ${0.88 * k})`;
        fxCtx.beginPath();
        fxCtx.moveTo(0, -ic.size); fxCtx.lineTo(ic.size * 0.55, 0);
        fxCtx.lineTo(0, ic.size);  fxCtx.lineTo(-ic.size * 0.55, 0);
        fxCtx.closePath(); fxCtx.fill();
        fxCtx.restore();
      }

      // 4) 收缩吸入磁约束波纹环
      for (let i = suctionRings.length - 1; i >= 0; i--) {
        const sr = suctionRings[i]; sr.prog += sr.speed * dt;
        if (sr.prog > 1.02) { suctionRings.splice(i, 1); continue; }
        if (sr.prog < 0) continue;
        const ink = CFG.intakes[sr.intakeIdx % CFG.intakes.length];
        const iPt = transformShipUV(ink.x, ink.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const rx = cloudPt.x + (iPt.x - cloudPt.x) * sr.prog;
        const ry = cloudPt.y + (iPt.y - cloudPt.y) * sr.prog;
        const k = Math.sin(sr.prog * Math.PI);
        const radScale = 1.25 - sr.prog * 0.75;
        fxCtx.save();
        fxCtx.translate(rx, ry);
        fxCtx.rotate(ink.horizontal ? 0 : Math.atan2(iPt.y - cloudPt.y, iPt.x - cloudPt.x));
        fxCtx.strokeStyle = sr.heavy ? `rgba(167, 243, 208, ${0.92 * k})` : `rgba(24, 242, 178, ${0.72 * k})`;
        fxCtx.lineWidth = (sr.heavy ? 2.8 : 1.8) * scaleRef;
        fxCtx.beginPath();
        fxCtx.ellipse(0, 0, (sr.heavy ? 9 : 6) * radScale * scaleRef, (sr.heavy ? 28 : 20) * radScale * scaleRef, 0, 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.restore();
      }

      // 5) 被吸入的高密星云气团球
      for (let i = nebulaClouds.length - 1; i >= 0; i--) {
        const nc = nebulaClouds[i];
        nc.prog += nc.speed * dt * (1.0 + surgeEase * 0.8);
        const ink = CFG.intakes[nc.intakeIdx % CFG.intakes.length];
        if (nc.prog >= 1.0) {
          state.harvestedCount += 1;
          state.tankFill += nc.rare ? 2 : 1;
          if (state.tankFill >= CFG.gasTanks.length) {
            state.tankFill = 0;
            state.cryoPulse = 1.0;
            state.tankHudTimer = 2.4;
            emitCryoMist(w, h, bobX, bobY, roll, pitch, scaleRef, 1.15);

          }
          nebulaClouds.splice(i, 1);
          continue;
        }
        const u = CFG.cloudOrigin.x + (ink.x - CFG.cloudOrigin.x) * nc.prog + PERP_X * Math.sin(nc.prog * Math.PI * 2 + nc.swirlPhase) * nc.swirlAmp * (1 - nc.prog);
        const v = CFG.cloudOrigin.y + (ink.y - CFG.cloudOrigin.y) * nc.prog + PERP_Y * Math.sin(nc.prog * Math.PI * 2 + nc.swirlPhase) * nc.swirlAmp * (1 - nc.prog);
        const pt = transformShipUV(u, v, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const rad = nc.r * (1.0 - nc.prog * 0.65) * scaleRef;
        const alpha = Math.sin(nc.prog * Math.PI) * (nc.rare ? 0.62 : 0.42);
        const cg = fxCtx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad);
        if (nc.rare) {
          cg.addColorStop(0,   `rgba(254, 240, 138, ${alpha})`);
          cg.addColorStop(0.45,`rgba(24, 242, 178, ${alpha * 0.85})`);
          cg.addColorStop(1,   "rgba(14, 165, 233, 0)");
        } else {
          cg.addColorStop(0,   `rgba(167, 243, 208, ${alpha})`);
          cg.addColorStop(0.5, `rgba(24, 242, 178, ${alpha * 0.65})`);
          cg.addColorStop(1,   "rgba(14, 165, 233, 0)");
        }
        fxCtx.fillStyle = cg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }

      // 6) 高速电离气体微粒流
      for (let i = gasWisps.length - 1; i >= 0; i--) {
        const gw = gasWisps[i];
        gw.prog += gw.speed * dt * (1.0 + surgeEase * 0.9);
        if (gw.prog >= 1.0) { gasWisps.splice(i, 1); continue; }
        const ink = CFG.intakes[gw.intakeIdx % CFG.intakes.length];
        const iPt = transformShipUV(ink.x, ink.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const dx = iPt.x - cloudPt.x, dy = iPt.y - cloudPt.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const env = Math.sin(gw.prog * Math.PI);
        const spiral = Math.sin(gw.prog * 10 + gw.phase) * gw.amp * (1 - gw.prog * 0.7) * env * scaleRef;
        const px = cloudPt.x + dx * gw.prog + nx * spiral;
        const py = cloudPt.y + dy * gw.prog + ny * spiral;
        const tx = px - (dx / len) * 11 * scaleRef, ty = py - (dy / len) * 11 * scaleRef;
        fxCtx.strokeStyle = gw.hue === "teal"
          ? `rgba(24, 242, 178, ${0.86 * env})`
          : (gw.hue === "aqua" ? `rgba(125, 211, 252, ${0.80 * env})` : `rgba(196, 181, 253, ${0.68 * env})`);
        fxCtx.lineWidth = gw.size * scaleRef;
        fxCtx.beginPath(); fxCtx.moveTo(tx, ty); fxCtx.lineTo(px, py); fxCtx.stroke();
      }

      // 7) 外露过滤管路液化流光脉动
      for (let i = pipePulses.length - 1; i >= 0; i--) {
        const pp = pipePulses[i]; pp.prog += pp.speed * dt;
        if (pp.prog >= 1.0) { pipePulses.splice(i, 1); continue; }
        const path = CFG.pipePaths[pp.pathIdx % CFG.pipePaths.length];
        const segs = path.length - 1;
        const scaled = pp.prog * segs;
        const idx = Math.min(segs - 1, Math.floor(scaled));
        const lt = scaled - idx;
        const u = path[idx].x + (path[idx + 1].x - path[idx].x) * lt;
        const v = path[idx].y + (path[idx + 1].y - path[idx].y) * lt;
        const pt = transformShipUV(u, v, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const rad = (pp.rare ? 11 : 7.5) * scaleRef;
        const pg = fxCtx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad);
        pg.addColorStop(0,   "rgba(236, 253, 245, 0.95)");
        pg.addColorStop(0.45, pp.rare ? "rgba(253, 224, 71, 0.78)" : "rgba(24, 242, 178, 0.75)");
        pg.addColorStop(1,   "rgba(16, 185, 129, 0)");
        fxCtx.fillStyle = pg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }

      // 8) 储气罐压力液位灯 + 满压冷凝脉冲
      CFG.gasTanks.forEach((tk, idx) => {
        const pt = transformShipUV(tk.x, tk.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const filled = state.action==="cruise" || idx < state.tankFill;
        const wave = state.cryoPulse > 0.02
          ? Math.max(0, 1.0 - Math.abs((1 - state.cryoPulse) * CFG.gasTanks.length - idx) * 0.5)
          : 0;
        if (!filled && wave < 0.05) return;
        const pulse = 0.72 + 0.28 * Math.sin(state.time * 3.8 + idx * 0.8);
        const rad = (10 + wave * 12) * scaleRef;
        const tg = fxCtx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad);
        if (wave > 0.1) {
          tg.addColorStop(0,   `rgba(240, 253, 255, ${0.95 * wave})`);
          tg.addColorStop(0.45,`rgba(56, 189, 248, ${0.72 * wave})`);
          tg.addColorStop(1,   "rgba(14, 165, 233, 0)");
        } else {
          tg.addColorStop(0,   `rgba(236, 253, 245, ${0.85 * pulse})`);
          tg.addColorStop(0.45,`rgba(24, 242, 178, ${0.56 * pulse})`);
          tg.addColorStop(1,   "rgba(16, 185, 129, 0)");
        }
        fxCtx.fillStyle = tg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); fxCtx.fill();
      });

      // 9) 气云引流无人机编队
      for (const dr of drones) {
        dr.angle += dr.speed * dt * (state.action === "harvest" ? 1.0 : 0.65);
        let tU, tV;
        if (state.action === "harvest") {
          tU = CFG.cloudOrigin.x + 0.055 + Math.cos(dr.angle) * dr.orbitRx;
          tV = CFG.cloudOrigin.y - 0.042 + Math.sin(dr.angle) * dr.orbitRy;
        } else {
          const side = dr.id % 2 === 0 ? -1 : 1;
          const rank = Math.floor(dr.id / 2);
          tU = 0.36 + rank * 0.14 + Math.cos(dr.angle) * 0.012;
          tV = 0.54 + side * 0.18 + Math.sin(dr.angle) * 0.010;
        }
        dr.u += (tU - dr.u) * Math.min(1, dt * 3.8);
        dr.v += (tV - dr.v) * Math.min(1, dt * 3.8);
        const dPt = transformShipUV(dr.u, dr.v, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        dr.trail.push({ x: dPt.x, y: dPt.y });
        if (dr.trail.length > 12) dr.trail.shift();

        if (dr.trail.length > 2) {
          for (let ti = 1; ti < dr.trail.length; ti++) {
            const k = ti / dr.trail.length;
            fxCtx.strokeStyle = `rgba(24, 242, 178, ${0.55 * k})`; fxCtx.lineWidth = 1.8 * k * scaleRef;
            fxCtx.beginPath(); fxCtx.moveTo(dr.trail[ti - 1].x, dr.trail[ti - 1].y); fxCtx.lineTo(dr.trail[ti].x, dr.trail[ti].y); fxCtx.stroke();
          }
        }
        if (state.action === "harvest" && Math.sin(state.time * 2.0 + dr.id * 2.3) > -0.2) {
          fxCtx.strokeStyle = "rgba(167, 243, 208, 0.55)"; fxCtx.lineWidth = 1.2 * scaleRef;
          fxCtx.beginPath(); fxCtx.moveTo(dPt.x, dPt.y); fxCtx.lineTo(cloudPt.x, cloudPt.y); fxCtx.stroke();
        }
        fxCtx.fillStyle = "#ecfdf5";
        fxCtx.beginPath(); fxCtx.arc(dPt.x, dPt.y, 2.6 * scaleRef, 0, Math.PI * 2); fxCtx.fill();
        const dg = fxCtx.createRadialGradient(dPt.x, dPt.y, 0.5, dPt.x, dPt.y, 8 * scaleRef);
        dg.addColorStop(0, "rgba(236, 253, 245, 0.9)");
        dg.addColorStop(0.5, "rgba(24, 242, 178, 0.45)");
        dg.addColorStop(1, "rgba(16, 185, 129, 0)");
        fxCtx.fillStyle = dg; fxCtx.beginPath(); fxCtx.arc(dPt.x, dPt.y, 8 * scaleRef, 0, Math.PI * 2); fxCtx.fill();
      }

      // 10) 救援橙色航行警示灯
      const beaconFreq = state.action === "harvest" ? 4.8 : 2.6;
      for (const bc of CFG.beacons) {
        const pt = transformShipUV(bc.x, bc.y, w, h, bobX, bobY, roll, pitch, state.smoothX, state.smoothY);
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(state.time * beaconFreq + bc.phase), 2.4);
        const rad = (7 + 5.5 * pulse) * scaleRef;
        const bg = fxCtx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, rad);
        bg.addColorStop(0,   `rgba(255, 245, 235, ${0.9 * pulse})`);
        bg.addColorStop(0.4, `rgba(242, 92, 42, ${0.68 * pulse})`);
        bg.addColorStop(1,   "rgba(234, 88, 12, 0)");
        fxCtx.fillStyle = bg; fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); fxCtx.fill();
      }

      fxCtx.restore();
    }

    return {state,render,resize,bindShipTextures,pulse:triggerSiphonSurge, clear(){gasWisps.length=nebulaClouds.length=suctionRings.length=pipePulses.length=0;state.surge=0;}};
}
function mount(container,opt){
  if(fleet[opt.industrialId].command || fleet[opt.industrialId].archaeology)return UI.CommandFx.mount(container,opt);
  const cfg=fleet[opt.industrialId], work=cfg.gas?'harvest':'mining';
  const stage=document.createElement('div');
  stage.className='shipfx-root';
  stage.style.cssText='position:absolute;inset:0;margin:auto;overflow:hidden;cursor:pointer';
  container.append(stage);
  function layer(tag){
    const el=document.createElement(tag);
    el.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none';
    stage.append(el);
    return el;
  }
  const bg=cfg.gas?layer('canvas'):null, hull=layer('canvas'), fx=layer('canvas'), poster=layer('img');
  poster.src=cfg.base+'poster.webp?v=2';poster.alt=cfg.name;
  const zoom=[.81,.89,.93,.99][Number(cfg.id[1])-1];
  for(const el of [hull,fx,poster])el.style.transform='scale('+zoom+')';
  if(zoom>.9)hull.style.filter='contrast(1.09) brightness(1.06)';
  const gl=hull.getContext('webgl',{alpha:true,premultipliedAlpha:false});
  let lastMode=null,engine,dead=false,active=true,raf=0,ready=false,previous=false,manual=false,checkAt=0;
  function resize(){
    if(dead)return;
    const w=Math.min(container.clientWidth,container.clientHeight*16/9);
    stage.style.width=w+'px';stage.style.height=(w*9/16)+'px';
    engine?.resize();
  }
  function update(){
    const working=!!opt.working?.();
    if(working!==previous){manual=false;previous=working}
    const mode=working||manual?work:'cruise';
    if(engine.state.action!==mode){engine.clear();engine.state.action=mode}
    const key=mode+working;
    if(key!==lastMode)opt.onIndustrialMode?.(mode,working);
    lastMode=key;
  }
  function frame(t){
    if(dead||!active||!ready)return;
    if(t>=checkAt){update();checkAt=t+500}
    try { engine.render(t); } catch(error) { console.warn(error); fallback(); return; }
    raf=requestAnimationFrame(frame);
  }
  function click(){
    if(!ready||opt.mode==='attack')return;
    if(previous)engine.pulse();
    else {manual=!manual;update()}
  }
  stage.onclick=click;
  stage.onpointermove=e=>{
    if(!ready||!opt.pointerTilt)return;
    const r=stage.getBoundingClientRect();
    engine.state.mouseX=(e.clientX-r.left)/r.width*2-1;
    engine.state.mouseY=(e.clientY-r.top)/r.height*2-1;
  };
  stage.onpointerleave=()=>{if(engine)engine.state.mouseX=engine.state.mouseY=0};
  const observer=window.ResizeObserver ? new ResizeObserver(resize) : null;
  observer?.observe(container);resize();
  function fallback(){
    if(dead)return;
    ready=false;cancelAnimationFrame(raf);poster.hidden=false;
    for(const c of [bg,hull,fx])if(c)c.hidden=true;
    opt.onFallback?.('静态舰体');
  }

  hull.addEventListener('webglcontextlost',fallback);
  function image(file){const img=new Image();img.src=cfg.base+file+'.webp';return img.decode ? img.decode().then(()=>img) : new Promise((resolve,reject)=>{img.onload=()=>resolve(img);img.onerror=reject})}
  if(!gl)queueMicrotask(fallback);
  else Promise.all([image('color'),image('maps')]).then(images=>{
    if(dead)return;
    engine=(cfg.gas?harvester:miner)(cfg,opt,stage,hull,fx,bg,gl);
    engine.bindShipTextures(...images);
    if(gl.getError()!==gl.NO_ERROR)return fallback();
    resize();poster.hidden=true;ready=true;opt.onReady?.();update();
    if(active)raf=requestAnimationFrame(frame);
  }).catch(fallback);
  return {resize,fire(){},hit(){},getState(){return {mode:engine?.state.action,ready}},
    setActive(on){active=on;cancelAnimationFrame(raf);if(active&&ready)raf=requestAnimationFrame(frame)},
    destroy(){dead=true;cancelAnimationFrame(raf);observer?.disconnect();stage.remove();gl?.getExtension('WEBGL_lose_context')?.loseContext()}
  };
}
UI.IndustrialFx={mount, fleet};
})(window.NSK.UI);
