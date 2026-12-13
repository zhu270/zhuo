// Math, easing, noise and small drawing helpers. Everything is deterministic: frames are pure functions of time.
'use strict';
const W = 1080, H = 1920, TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const mix2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// ---------------------------------------------------------------- easing (all map [0,1] -> [0,1])
const E = {
  lin: x => x,
  sine: x => -(Math.cos(Math.PI * x) - 1) / 2,
  inOut: x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  inOut2: x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2,
  out: x => 1 - Math.pow(1 - x, 3),
  out2: x => 1 - (1 - x) * (1 - x),
  in: x => x * x * x,
  in2: x => x * x,
  expoInOut: x => x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2,
  outBack: x => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  // a real damped spring settling from 0 to 1 (zeta < 1 overshoots a little)
  spring: (x, zeta = 0.55, w = 11) => {
    if (x <= 0) return 0;
    const t = x, wd = w * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + zeta * w / wd * Math.sin(wd * t));
  },
};
// progress of t through [a, b] with an ease
const P = (t, a, b, ease = E.inOut) => b <= a ? (t >= a ? 1 : 0) : ease(clamp((t - a) / (b - a)));
// up then down: fades in over [a-fi, a], holds, fades out over [b, b+fo]
const bump = (t, a, b, fi = 0.3, fo = 0.3, ease = E.inOut) => P(t, a - fi, a, ease) * (1 - P(t, b, b + fo, ease));
// spring-in from time a (seconds-based spring; overshoot and settle)
const SP = (t, a, zeta = 0.5, w = 12) => t <= a ? 0 : E.spring(t - a, zeta, w);

// keyframes: [[t, value, ease?], ...] — ease applies on the way INTO that key
function K(t, ks) {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [t1, v1, ez] = ks[i];
    if (t <= t1) {
      const [t0, v0] = ks[i - 1];
      const k = (ez || E.inOut)(clamp((t - t0) / (t1 - t0)));
      if (Array.isArray(v0)) return v0.map((a, j) => lerp(a, v1[j], k));
      return lerp(v0, v1, k);
    }
  }
  return ks[ks.length - 1][1];
}

// ---------------------------------------------------------------- deterministic hash and noise
function hash(...xs) {
  let h = 0x811c9dc5;
  for (const x of xs) {
    let v = Math.floor(x * 1000003) | 0;
    h = Math.imul(h ^ v, 0x01000193);
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  }
  return ((h >>> 0) % 1000003) / 1000003;
}
function noise1(x, seed = 0) { // smooth value noise in [-1, 1]
  const i = Math.floor(x), f = x - i;
  const a = hash(i, seed) * 2 - 1, b = hash(i + 1, seed) * 2 - 1;
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}
const fbm = (x, seed = 0) => noise1(x, seed) * 0.6 + noise1(x * 2.1, seed + 7) * 0.3 + noise1(x * 4.3, seed + 13) * 0.1;

// ---------------------------------------------------------------- colour
function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgba(c, a = 1) { if (typeof c === 'string') c = hex(c); return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function mixc(a, b, t) { if (typeof a === 'string') a = hex(a); if (typeof b === 'string') b = hex(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

// ---------------------------------------------------------------- canvas helpers
function vgrad(x, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c, a] of stops) g.addColorStop(o, rgba(c, a === undefined ? 1 : a));
  return g;
}
function rgrad(x, y, r, stops, r0 = 0) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r);
  for (const [o, c, a] of stops) g.addColorStop(o, rgba(c, a === undefined ? 1 : a));
  return g;
}
function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function ellipse(x, y, rx, ry, fill, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
// smooth closed/open curve through points (Catmull-Rom -> bezier)
function curve(pts, closed = false) {
  const n = pts.length;
  ctx.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[(i + 1) % n],
      p3 = pts[closed ? (i + 2) % n : Math.min(i + 2, n - 1)];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}
// a tapered tube along a polyline (for rubber-hose limbs, hair locks, scarf tails)
function tube(pts, w0, w1, fill, capEnd = true) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
    R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  ctx.beginPath();
  curve(L);
  if (capEnd) {
    const e = pts[n - 1], r = w1 / 2;
    const a0 = Math.atan2(L[n - 1][1] - e[1], L[n - 1][0] - e[0]);
    ctx.arc(e[0], e[1], r, a0, a0 - Math.PI, true);
  } else ctx.lineTo(R[n - 1][0], R[n - 1][1]);
  curveTo(R.slice().reverse());
  const s = pts[0], r0 = w0 / 2;
  const b0 = Math.atan2(R[0][1] - s[1], R[0][0] - s[0]);
  ctx.arc(s[0], s[1], r0, b0, b0 - Math.PI, true);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}
function curveTo(pts) { // continue the current path through pts with Catmull-Rom
  const n = pts.length;
  ctx.lineTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
}
// quadratic bezier sampled into points (for rubber-hose limbs: start, bend control, end)
function qpts(a, c, b, n = 8) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return out;
}

// soft disc sprite (for bokeh, snow, glows) — drawn once, scaled with drawImage
const SPRITES = {};
function sprite(name, size, stops) {
  if (SPRITES[name]) return SPRITES[name];
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col, a] of stops) gr.addColorStop(o, rgba(col, a));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return (SPRITES[name] = c);
}
function blob(spr, x, y, r, alpha = 1) {
  if (alpha <= 0.002 || r <= 0.1) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(spr, x - r, y - r, 2 * r, 2 * r);
  ctx.globalAlpha = 1;
}
