// Shared carrier renderer. Coordinates are measured on the 2048 x 1152 artwork.
(function(UI) {
  "use strict";
  const fleet = {
    "hummingbird": {
      "model": -1,
      "core": [1015, 536],
      "jets": [
        [1646, 213, 42],
        [1840, 317, 44],
        [1880, 456, 30]
      ],
      "bays": [
        [789, 473],
        [1326, 775]
      ],
      "ship": "wasp"
    },
    "hive": {
      "model": 0,
      "core": [1016, 532],
      "jets": [
        [1652, 212, 43],
        [1744, 247, 31],
        [1845, 311, 45],
        [1860, 450, 25]
      ],
      "bays": [
        [644, 540],
        [1040, 783],
        [688, 568],
        [1100, 842]
      ],
      "ship": "wasp"
    },
    "weaver": {
      "model": 1,
      "core": [1016, 532],
      "jets": [
        [1652, 212, 42],
        [1845, 311, 45],
        [1864, 437, 18]
      ],
      "bays": [
        [446, 536],
        [1080, 974],
        [693, 412],
        [1352, 847],
        [925, 322],
        [1590, 729]
      ],
      "ship": "hawk"
    },
    "minerva": {
      "model": 2,
      "core": [1020, 486],
      "jets": [
        [1652, 212, 42],
        [1845, 311, 45],
        [1876, 451, 31],
        [1839, 559, 25]
      ],
      "bays": [
        [408, 580],
        [990, 925],
        [446, 619],
        [1040, 970],
        [858, 368],
        [1496, 694],
        [894, 409],
        [1540, 748]
      ],
      "ship": "hornet"
    }
  };
  const clamp = x => Math.min(1, Math.max(0, x)),
    smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x)),
    mix = (a, b, k) => a + (b - a) * k;

  function mount(container, opt, battle) {
    const {
      model,
      core,
      bays,
      jets,
      ship
    } = fleet[opt.carrierId];
    const base = 'assets/ships/fx/' + opt.carrierId + '/';
    const v = document.createElement('canvas'),
      c = v.getContext('2d'),
      hull = new Image(),
      wasp = new Image();
    v.className = 'shipfx-root fx-poster paint-' + (opt.paint || 0);
    v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    container.append(v);
    let ready = false,
      active = true,
      dead = false,
      raf = 0,
      last = 0,
      t = 0,
      start = 0,
      phase = battle ? '伴飞' : '巡航',
      hit = -10,
      hx = 1024,
      hy = 576,
      px = 0,
      py = 0,
      tilt = 0,
      roll = 0,
      after = false;
    const fx = 1;

    function change(s) {
      phase = s;
      start = t;
      if (!battle) opt.onCommandMode?.(s + ' · ' + bays.length + ' 机编队', '自动演示无人机出击与回收，点击舰体触发护盾')
    }

    function fire() {
      if (!ready || dead) return false;
      contacted = -1;
      change('出击');
      return true
    }

    function impact() {
      hit = t;
      hx = core[0];
      hy = core[1]
    }
    if (opt.pointerTilt) {
      v.onpointermove = e => {
        px = e.offsetX / v.clientWidth - .5;
        py = e.offsetY / v.clientHeight - .5
      };
      v.onpointerleave = () => px = py = 0
    }
    if (opt.tapShieldHit) v.onclick = e => {
      const p = new DOMPoint(e.offsetX * v.width / v.clientWidth, e.offsetY * v.height / v.clientHeight).matrixTransform(c.getTransform().inverse());
      hx = p.x;
      hy = p.y;
      hit = t
    };

    function glow(x, y, r, color, a) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'transparent');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = clamp(a * fx);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
      c.restore()
    }

    function jet(x, y, len, w, angle) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.globalAlpha = clamp(.85 * fx);
      let g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, '#dcffff');
      g.addColorStop(.24, '#47dcff');
      g.addColorStop(1, '#137cfa00');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -w);
      c.quadraticCurveTo(len * .45, -w * .75, len, 0);
      c.quadraticCurveTo(len * .45, w * .75, 0, w);
      c.globalAlpha *= .24;
      c.fill();
      c.scale(.94, .68);
      c.globalAlpha *= 2;
      c.fill();
      c.scale(.82, .55);
      c.globalAlpha = clamp(fx * .85);
      c.fill();
      c.restore();
      glow(x, y, w * 2, '#28ceff', .7)
    }

    function draw(ms) {
      if (dead || !active || !ready) return;
      raf = requestAnimationFrame(draw);
      if (ms - last < 30) return;
      t += Math.min(.1, (ms - last) / 1000);
      last = ms;
      let u = t - start;
      if (!battle) {
        if (phase === '巡航' && u > 1.4) change('弹射');
        else if (phase === '弹射' && u > 2.8) {
          after = false;
          change('伴飞')
        } else if (phase === '伴飞' && u > 2.2) change(after ? '返航' : '出击');
        else if (phase === '出击' && u > 4.4) {
          after = true;
          change('伴飞')
        } else if (phase === '返航' && u > 2.8) change('巡航')
      } else if (phase === '出击' && u > 1.05) change('伴飞');
      u = t - start;
      let d = Math.min(devicePixelRatio, innerWidth < 700 ? opt.mobileMaxDpr || 1.5 : opt.maxDpr || 1.5),
        W = Math.round(v.clientWidth * d),
        H = Math.round(v.clientHeight * d);
      if (!W || !H) return;
      if (W !== v.width || H !== v.height) {
        v.width = W;
        v.height = H
      }
      c.resetTransform();
      c.clearRect(0, 0, W, H);
      battle?.prepare(W, H);
      tilt += (px - tilt) * .1;
      roll += (py - roll) * .1;
      let s = Math.min(W / 2370, H / 1390);
      c.translate(W / 2, H / 2);
      c.scale(s, s);
      c.rotate(.008 * Math.sin(t * .83) + tilt * .045);
      c.translate(-1040 + tilt * 28, -567 + 10 * Math.sin(t * 1.4) + roll * 36);
      for (let [x, y, w] of jets) jet(x, y, 215 + 12 * Math.sin(t * 19 + y), w, -.39);
      c.drawImage(hull, 0, 0, 2048, 1152);
      if (model === -1) {
        glow(1269, 97, 11, '#ffa448', Math.max(0, Math.sin(t * 4)));
        for (let j = 0; j < 2; j++) {
          const k = (t * .62) % 1;
          glow(mix(600, 208, k) + j * 128, mix(767, 912, k) + j * 96, 24, '#50ffff', .7)
        }
      }
      const [cx, cy] = core;
      glow(cx, cy, model === 2 ? 148 : 88, '#47f6e9', .39 + .22 * Math.sin(t * 2.9));
      if (model === 2) {
        c.save();
        c.translate(cx, cy);
        c.rotate(-.38);
        c.scale(1, .64);
        c.lineWidth = 3;
        for (let j = 0; j < 3; j++) {
          let r = 96 + j * 23,
            theta = t * (j % 2 ? -.75 : .65) + j * 2;
          c.beginPath();
          c.arc(0, 0, r, theta, theta + 1.75);
          c.strokeStyle = 'rgba(123,255,243,' + clamp(fx * .64) + ')';
          c.stroke();
          glow(r * Math.cos(theta), r * Math.sin(theta), 17, '#9affff', 1)
        }
        c.restore()
      }
      bays.forEach(([bx, by], i) => {
        let q = (t * .74 + 1 - i / bays.length) % 1;
        glow(bx, by, 40, '#4efaff', Math.pow(1 - q, 4) * .85);
        if (model === 1) {
          c.save();
          c.beginPath();
          c.moveTo(cx, cy);
          c.lineTo(bx, by);
          c.lineWidth = 2;
          c.strokeStyle = 'rgba(74,244,231,' + clamp(.22 * fx) + ')';
          c.stroke();
          c.restore();
          glow(mix(cx, bx, q), mix(cy, by, q), 19, '#6bfff1', Math.sin(q * Math.PI))
        }
        if (model === 0) {
          let lane = i % 2,
            step = Math.floor(t * 7) % 9;
          if (i < 2) glow((lane ? 747 : 477) * 1.524 + step * 42, (lane ? 469 : 319) * 1.524 - step * 17, 29, '#46faff', .85)
        }
        if (model === 2 && i % 2 === 0) {
          let path = [
            [
              [575, 333],
              [512, 321],
              [456, 309]
            ],
            [
              [730, 374],
              [743, 413],
              [798, 479]
            ],
            [
              [705, 265],
              [681, 240],
              [658, 216]
            ],
            [
              [760, 324],
              [853, 366],
              [1000, 397]
            ]
          ][i / 2];
          let r = q * 2,
            jj = Math.floor(r),
            f = r - jj;
          glow(mix(path[jj][0], path[jj + 1][0], f) * 1.524, mix(path[jj][1], path[jj + 1][1], f) * 1.524, 33, '#77ffff', Math.sin(q * Math.PI))
        }
        if (phase === '巡航') return;
        let side = i % 2 ? 1 : -1,
          j = i >> 1,
          theta = t * .49 + 2 * Math.PI * i / bays.length,
          a = 1,
          angle = 0;
        let x = 435 + j * 420 + side * 220 + 60 * Math.cos(t * 1.2 + i),
          y = 570 + side * 380 - (x - 1024) * .19 + 48 * Math.sin(t * 1.3 + i);
        if (model === -1) {
          x = (i ? 1210 : 410) + 75 * Math.cos(t * 1.5 + i);
          y = (i ? 993 : 316) + 42 * Math.sin(t * 1.5 + i)
        }
        if (model === 1) {
          x = 1000 + 918 * Math.cos(theta);
          y = 560 + 405 * Math.sin(theta) - .23 * (x - 1000);
          angle = .35 * Math.sin(theta)
        }
        if (model === 2) {
          let z = t * (side > 0 ? .34 : -.4) + Math.PI * j / 2 + (i % 2) * .7;
          x = 1000 + (side > 0 ? 986 : 785) * Math.cos(z);
          y = 567 + (side > 0 ? 470 : 335) * Math.sin(z) - .18 * (x - 1000);
          angle = .3 * Math.sin(z)
        }
        if (phase === '弹射' || phase === '返航') {
          let back = phase === '返航',
            p = clamp((u - (model === 0 ? i * .27 : j * .19)) / 1.78),
            k = back ? 1 - smooth(p) : smooth(p);
          a = clamp(k * 7);
          x = mix(bx, x, k) - 140 * Math.sin(k * Math.PI);
          y = mix(by, y, k) + Math.min(84, (1070 - by) * .6) * Math.sin(k * Math.PI);
          angle = angle * k + (back ? Math.PI * smooth(p * 3) : 0);
          glow(bx, by, 74, '#3ffff1', Math.sin(p * Math.PI) * .9)
        }
        if (phase === '出击' && !battle) {
          let p = clamp((u - (model === 0 ? i * .17 : j * .065)) / 3.8),
            k = Math.sin(Math.PI * p) ** 2;
          let tx = model === 0 ? 78 + j * 118 : model === 1 ? 70 + 260 * Math.sin(i * Math.PI / 5) : 50 + 120 * (j % 2);
          if (model === -1) tx = i ? 190 : 65;
          let ty = model === 0 ? 680 + side * (75 + j * 92) : model === 1 ? 245 + i * 148 : 190 + i * 116;
          if (model === -1) ty = i ? 515 : 845;
          x = mix(x, tx, k);
          y = mix(y, ty, k) + side * 56 * Math.sin(2 * Math.PI * p);
          angle = angle * (1 - k) + Math.PI * 2 * smooth((p - .52) * 2.2);
          if (p > .387 && p < .59 && Math.sin(p * 106) > -.3) {
            c.save();
            c.strokeStyle = ['#ffd579', '#84e7ff', '#ff9672'][Math.max(0, model)];
            c.lineWidth = 3.5;
            c.globalAlpha = clamp(fx);
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(-140, model === 0 ? ty + 90 : 690);
            c.stroke();
            c.restore();
            glow(x, y, 49, '#ff9c27', .86)
          }
        }
        a *= model === -1 ? 1 : model === 0 ? .87 : model === 1 ? .78 : .69;



        if (a <= 0) return;
        if (battle && phase === '出击') {
          // Draw in the shared battlefield layer so a sortie can leave the hull bounds.
          const g = battle.ctx,
            src = c.getTransform().transformPoint(new DOMPoint(x, y)),
            p = clamp(u / 1.05),
            k = Math.sin(p * Math.PI) ** 2;
          const dx = mix(src.x, battle.goal.x, k * .72),
            dy = mix(src.y, battle.goal.y, k * .72) + side * H * .15 * k;
          g.save();
          g.translate(dx, dy);
          g.scale(s, s);
          g.drawImage(wasp, -65, -65, 130, 130);
          g.restore();
          if (u >= .32 && u < .65) {
            g.save();
            g.strokeStyle = '#ffda85';
            g.lineWidth = Math.max(1, 4 * s);
            g.beginPath();
            g.moveTo(dx, dy);
            g.lineTo(battle.goal.x, battle.goal.y);
            g.stroke();
            g.restore()
          }
          if (i === 0 && u >= .32 && start !== contacted) {
            contacted = start;
            battle.contact()
          }
          return
        }
        c.save();
        c.translate(x, y);
        c.rotate(angle);
        c.scale(a, a);
        jet(34, -14, 55, 5, -.42);
        c.drawImage(wasp, -58, -58, 116, 116);
        c.restore()
      });
      if (t - hit < .9) {
        let p = (t - hit) / .9;
        c.save();
        c.beginPath();
        c.ellipse(1030, 570, 1050, 455, -.39, 0, 7);
        c.clip();
        glow(hx, hy, 350, '#51eaff', 1 - p);
        c.strokeStyle = '#7aeeff';
        c.globalAlpha = clamp((1 - p) * fx);
        c.lineWidth = 6;
        c.beginPath();
        c.arc(hx, hy, 900 * p, 0, 7);
        c.stroke();
        c.restore()
      }

    }
    let contacted = -1;

    function resume() {
      cancelAnimationFrame(raf);
      if (active && ready && !dead) raf = requestAnimationFrame(draw)
    }
    hull.src = base + 'color.webp';
    wasp.src = 'assets/icons/combat-drones/' + ship + '.webp';
    Promise.all([hull.decode(), wasp.decode()]).then(() => {
      if (dead) return;
      ready = true;
      opt.onReady?.();
      change(phase);
      resume()
    }).catch(() => {
      if (dead) return;
      v.hidden = true;
      hull.src = base + 'poster.webp';
      hull.className = v.className;
      hull.style.cssText = v.style.cssText + 'object-fit:contain';
      container.append(hull);
      opt.onFallback?.('静态舰体')
    });
    return {
      fire,
      hit: impact,
      resize: resume,
      reset() {
        hit = -10;
        contacted = -1;
        change(battle ? '伴飞' : '巡航')
      },
      setActive(on) {
        active = on;
        resume()
      },
      getState() {
        return {
          ready,
          phase,
          active,
          drones: bays.length,
          shield: t - hit < .9
        }
      },
      destroy() {
        dead = true;
        cancelAnimationFrame(raf);
        v.remove();
        hull.remove()
      }
    }
  }
  UI.CarrierFx = {
    fleet,
    mount
  };
})(window.NSK.UI);
