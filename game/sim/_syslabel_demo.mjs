// 星系图标签避让 demo 生成器（一次性探针，不入库）
// 用真实星图数据把「现状（固定偏移）」与「新方案（碰撞避让）」并排画出来对照。
// 用法：node sim/_syslabel_demo.mjs  →  sim/_syslabel_demo.html
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const SM = require("../js/data/starmap.js");

const map = SM.generateStarMap(null, {});
const FS = 9;

// ---------- 文字量宽 ----------
function adv(t) {
  let w = 0;
  for (const ch of String(t || "")) {
    w += /[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch) ? FS : (ch === "·" || ch === " " ? FS * 0.5 : FS * 0.56);
  }
  return w;
}

// ---------- 现状：app.js 原公式 ----------
function oldRects(n) {
  const out = [];
  const push = (k, b, cx, by) => {
    const w = adv(b.name) + 2;
    out.push({ k, b, anchor: "middle", px: cx, py: by, w, x0: cx - w / 2, x1: cx + w / 2, y0: by - 7, y1: by + 2 });
  };
  for (const b of n.bodies || []) {
    const a = (b.ang || 0) * Math.PI / 180, x = 200 + (b.orbit || 0) * Math.cos(a), y = 200 + (b.orbit || 0) * Math.sin(a);
    if (b.kind === "belt") push("belt", b, 200, 200 - b.orbit - Math.max(8, (b.size || 0) * 0.6) - 4);
    else if (b.kind === "gas") push("gas", b, x, y + b.size + 18);
    else if (b.kind === "derelict") push("derelict", b, x, y + 29);
    else if (b.kind === "moon") push("moon", b, x, y + (b.size || 6) + 14);
    else push(b.kind, b, x, y + b.size + 13);
  }
  return out;
}

// ---------- 新方案：碰撞避让 ----------
const KIND_ORDER = { planet: 0, moon: 1, gas: 2, station: 3, derelict: 4, belt: 5, star: 9 };
const OFFS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 80, -80, 100, -100, 125, -125, 155, -155, 180];
const GAPS = [4, 12, 20];

function labelBox(anchor, px, py, w) {
  const x0 = anchor === "middle" ? px - w / 2 : anchor === "end" ? px - w : px;
  return { x0, x1: x0 + w, y0: py - FS * 0.78, y1: py + FS * 0.22, py };
}
function anchorOf(c) { return c > 0.34 ? "start" : c < -0.34 ? "end" : "middle"; }
function overlap(a, b) {
  return (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5) && (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5);
}
function overlapArea(a, b) {
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (ox > 0 && oy > 0) ? ox * oy : 0;
}

// 天体几何（与 app.js viewSystem 的绘制半径一致）
function geom(b) {
  const a = (b.ang || 0) * Math.PI / 180;
  const x = b.kind === "star" ? 200 : 200 + (b.orbit || 0) * Math.cos(a);
  const y = b.kind === "star" ? 200 : 200 + (b.orbit || 0) * Math.sin(a);
  const r = b.kind === "gas" ? Math.min(60, b.size * 2.65) / 2
    : b.kind === "derelict" ? 18
    : b.kind === "moon" ? (b.size || 6) + 5
    : b.size;
  return { x, y, r };
}
// 在岗徽章占位（26×13，天体的固定方位）
function badgeRect(b) {
  const g = geom(b);
  let bx, by;
  if (b.kind === "belt") { const halfW = Math.max(8, (b.size || 0) * 0.6); bx = 200; by = 200 - b.orbit - halfW - 17; }
  else if (b.kind === "gas") { bx = g.x; by = g.y + b.size + 35; }
  else if (b.kind === "derelict") { bx = g.x; by = g.y - 21; }
  else if (b.kind === "moon") { bx = g.x; by = g.y - (b.size || 6) - 4; }
  else { bx = g.x; by = g.y - b.size - 3; }
  return { x0: bx - 13, x1: bx + 13, y0: by - 13, y1: by };
}

function solveRects(n, pad) {
  const VB = { x0: -pad, y0: -pad, x1: 400 + pad, y1: 400 + pad };
  const blocked = [];
  const out = [];
  const add = r => { blocked.push(r); };

  // 1) 天体圆盘 + 在岗徽章先占位（标签不能压在别人身上，也不能压住徽章）
  for (const b of n.bodies || []) {
    if (b.kind !== "belt") {
      const g = geom(b);
      add({ x0: g.x - g.r - 2, x1: g.x + g.r + 2, y0: g.y - g.r - 2, y1: g.y + g.r + 2 });
    }
    const bd = badgeRect(b);
    if (bd) add(bd);
  }
  // 2) 主星的名字固定（正下方），先占位
  const star = (n.bodies || []).find(b => b.kind === "star");
  if (star) {
    const w = adv(star.name) + 2, py = 200 + star.size + 13;
    add(labelBox("middle", 200, py, w));
  }

  const list = (n.bodies || []).filter(b => b.kind !== "star")
    .sort((a, b) => (KIND_ORDER[a.kind] ?? 5) - (KIND_ORDER[b.kind] ?? 5) || String(a.id).localeCompare(String(b.id)));

  for (const b of list) {
    const w = adv(b.name) + 2;
    const a0 = (b.ang || 0) * Math.PI / 180;
    let best = null, bestScore = Infinity;
    // 打分：完全合格 = 0；否则按「压住面积 × 3 + 出界像素 × 60」取最小（出界比轻微压字更难看）
    const tryCand = (px, py, anchor) => {
      const box = labelBox(anchor, px, py, w);
      const overflow = Math.max(0, VB.x0 + 2 - box.x0, box.x1 - (VB.x1 - 2), VB.y0 + 2 - box.y0, box.y1 - (VB.y1 - 2));
      let area = 0;
      for (const r of blocked) if (overlap(box, r)) area += overlapArea(box, r);
      const score = area * 3 + overflow * 60;
      if (score < bestScore) { bestScore = score; best = { px, py, anchor }; }
      return score === 0;
    };

    if (b.kind === "belt") {
      const halfW = Math.max(8, (b.size || 0) * 0.6);
      const d = b.orbit + halfW + 8;
      const cand = [-90, -110, -70, -130, -50, -150, -30, 180, 0, 30, 150, 50, 90, 110, 70];
      for (const deg of cand) {
        const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        const px = 200 + c * d, py = 200 + s * d;
        const anchor = anchorOf(c);
        if (tryCand(px, py + (anchor === "middle" && s > 0 ? 3 : 0), anchor)) break;
      }
    } else {
      const g0 = geom(b);
      outer:
      for (const da of OFFS) {
        for (const gap of GAPS) {
          const a = a0 + da * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
          const dist = g0.r + gap + 4.5;
          if (tryCand(g0.x + c * dist, g0.y + s * dist + 3, anchorOf(c))) break outer;
        }
      }
    }
    const pick = best;
    const box = labelBox(pick.anchor, pick.px, pick.py, w);
    add(box);
    out.push({ k: b.kind, b, anchor: pick.anchor, px: pick.px, py: pick.py, w, x0: box.x0, x1: box.x1, y0: box.y0, y1: box.y1 });
  }
  return out;
}

function countOverlaps(rs) {
  let c = 0;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (overlap(rs[i], rs[j])) c++;
  return c;
}

// ---------- 渲染 ----------
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function svgPanel(n, rects, pad) {
  const vb = (-pad) + " " + (-pad) + " " + (400 + pad * 2) + " " + (400 + pad * 2);
  let s = '<svg viewBox="' + vb + '" width="300" height="300">';
  s += '<circle cx="200" cy="200" r="200" fill="rgba(8,13,26,1)"/>';
  for (const b of n.bodies || []) if (b.orbit > 0) s += '<circle cx="200" cy="200" r="' + b.orbit + '" fill="none" stroke="rgba(150,180,230,.14)"/>';
  for (const b of n.bodies || []) {
    const a = (b.ang || 0) * Math.PI / 180, x = 200 + (b.orbit || 0) * Math.cos(a), y = 200 + (b.orbit || 0) * Math.sin(a);
    if (b.kind === "belt") s += '<circle cx="200" cy="200" r="' + b.orbit + '" fill="none" stroke="rgba(212,178,122,.55)" stroke-width="' + (Math.max(8, b.size * 0.6) * 1.55).toFixed(1) + '"/>';
    else if (b.kind === "gas") s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (Math.min(60, b.size * 2.65) / 2).toFixed(1) + '" fill="rgba(60,120,180,.25)" stroke="rgba(80,150,220,.5)"/>';
    else if (b.kind === "derelict") s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="18" fill="rgba(120,120,140,.3)" stroke="rgba(150,160,190,.5)"/>';
    else if (b.kind === "moon") s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + ((b.size || 6) + 5) + '" fill="none" stroke="#9fb4d0" stroke-dasharray="2 3" opacity=".5"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (b.size || 6) + '" fill="#cfd9e8"/>';
    else s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + b.size + '" fill="' + (b.kind === "star" ? "#f2d98a" : b.kind === "station" ? "#8fa8c8" : "#7fb0d8") + '"/>';
    // 在岗徽章位置（与服务端一致：天体上方）；这里只画盒子不写字符，避免字形干扰判断
    if (b.kind !== "star") {
      const by = b.kind === "belt" ? 200 - b.orbit - Math.max(8, b.size * 0.6) - 17
        : b.kind === "derelict" ? y - 21 : b.kind === "moon" ? y - (b.size || 6) - 4 : y - b.size - 3;
      const bx = b.kind === "belt" ? 200 : x;
      s += '<rect x="' + (bx - 13) + '" y="' + (by - 13) + '" width="26" height="13" rx="6.5" fill="rgba(90,209,160,.2)" stroke="rgba(90,209,160,.7)"/>';
    }
  }
  for (const r of rects) {
    s += '<text x="' + r.px.toFixed(1) + '" y="' + r.py.toFixed(1) + '" text-anchor="' + r.anchor + '" font-size="9" fill="#c8d4e6" stroke="#060a16" stroke-width="2.5" paint-order="stroke">' + esc(r.b.name) + '</text>';
  }
  // 标签外框（调试用：红=原公式 绿=新方案）
  for (const r of rects) {
    s += '<rect x="' + r.x0.toFixed(1) + '" y="' + r.y0.toFixed(1) + '" width="' + (r.x1 - r.x0).toFixed(1) + '" height="' + (r.y1 - r.y0).toFixed(1) + '" fill="none" stroke="' + (r.anchor === undefined ? "#f66" : "#5f6") + '" stroke-width="0.5" opacity=".55"/>';
  }
  return s + '</svg>';
}

const picks = ["落日幽谷", "维拉克斯", "普罗米亚", "玛蒂尔", "诺伊萨", "烬之扉"];
let rows = "", totalOld = 0, totalNew = 0;
for (const name of picks) {
  const n = map.nodes.find(x => x.name === name);
  let pad = 0;
  for (const b of n.bodies) {
    if (!b.orbit) continue;
    const halfW = b.kind === "belt" ? Math.max(8, (b.size || 0) * 0.6) : 0;
    const need = b.kind === "belt" ? b.orbit + halfW + 22 : b.orbit + (b.size || 0) + 24;
    if (need - 200 > pad) pad = need - 200;
  }
  pad = Math.ceil(pad);
  const ro = oldRects(n), rn = solveRects(n, pad);
  const co = countOverlaps(ro), cn = countOverlaps(rn);
  totalOld += co; totalNew += cn;
  rows += '<div class="row"><div class="h">' + esc(name) + '　<span class="old">现状 重叠 ' + co + '</span>　<span class="new">新方案 重叠 ' + cn + '</span></div>'
    + svgPanel(n, ro, pad) + svgPanel(n, rn, pad) + '</div>';
}
const html = `<!doctype html><meta charset="utf-8"><title>星系图标签避让 demo</title>
<style>body{margin:0;background:#0b1220;color:#c8d4e6;font:12px/1.5 system-ui,"Microsoft YaHei",sans-serif;padding:10px}
.row{display:inline-block;vertical-align:top;margin:0 12px 12px 0}
.h{margin:2px 0 4px;font-weight:600}
.old{color:#f88}.new{color:#8f8}
svg{background:#08101e;border:1px solid rgba(120,160,220,.2);border-radius:6px;margin-right:4px}
</style>${rows}`;
writeFileSync(new URL("./_syslabel_demo.html", import.meta.url), html);
console.log("written sim/_syslabel_demo.html；合计重叠对数 现状=" + totalOld + " → 新方案=" + totalNew);

// ---------- 全图审计（207 星系）----------
function padOf(n) {
  let pad = 0;
  for (const b of n.bodies) {
    if (!b.orbit) continue;
    const halfW = b.kind === "belt" ? Math.max(8, (b.size || 0) * 0.6) : 0;
    const need = b.kind === "belt" ? b.orbit + halfW + 22 : b.orbit + (b.size || 0) + 24;
    if (need - 200 > pad) pad = need - 200;
  }
  return Math.ceil(pad);
}
let oldBad = 0, oldPairs = 0, newBad = 0, newPairs = 0, newOOB = 0, newOnBody = 0;
for (const n of map.nodes) {
  const pad = padOf(n);
  const ro = oldRects(n), rn = solveRects(n, pad);
  const co = countOverlaps(ro), cn = countOverlaps(rn);
  oldPairs += co; if (co) oldBad++;
  newPairs += cn; if (cn) newBad++;
  for (const r of rn) {
    if (r.x0 < -pad + 2 || r.x1 > 400 + pad - 2 || r.y0 < -pad + 2 || r.y1 > 400 + pad - 2) newOOB++;
    for (const b of n.bodies) {
      if (b.id === r.b.id || b.kind === "belt") continue;
      const g = geom(b);
      if (overlap(r, { x0: g.x - g.r, x1: g.x + g.r, y0: g.y - g.r, y1: g.y + g.r })) newOnBody++;
    }
  }
}
console.log("\n=== 全图 207 星系审计 ===");
console.log("现状：有重叠的星系 " + oldBad + " / " + map.nodes.length + "，重叠对合计 " + oldPairs);
console.log("新方案：有重叠的星系 " + newBad + " / " + map.nodes.length + "，重叠对合计 " + newPairs);
console.log("新方案：标签出界 " + newOOB + " 处；标签压到别的天体圆盘 " + newOnBody + " 处");
