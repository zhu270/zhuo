// The film as shots. Each shot is a pure function of time returning a scene: camera, world settings, particles,
// billboards, post settings and an overlay. World: the Neva at y = 0 (z < 0), the granite quay at y = 3 (z > 0),
// the parapet along z in [0, 0.55], the far bank at z = -330. Units are metres.
'use strict';
const SHOTS = [];
const SHUT = 1 / 120;                         // 180-degree shutter at 60 fps
const R8 = (() => { const a = new Float32Array(160000 * 8); let s = 12345; for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = s / 4294967296; } return a; })();
const rr = (i, k) => R8[(i % 160000) * 8 + (k & 7)];
const LZ = 1.15, LY = 3 + LAMP_H;
const LAMPCOL = [1.0, 0.62, 0.3];
const wrapM = (x, s) => x - s * Math.floor(x / s);
const C10 = (pos, tgt, fov = 45, focus = 10, ap = 0, roll = 0) => [...pos, ...tgt, fov, focus, ap, roll];
function camKeys(t, keys, maxCoc = 60) {
  const v = K(t, keys);
  return { pos: v.slice(0, 3), target: v.slice(3, 6), fov: v[6], focus: v[7], aperture: v[8], roll: v[9], maxCoc };
}
const shot = (t0, t1, o) => { const s = Object.assign({ t0, t1 }, o); SHOTS.push(s); return s; };
const azim = v => Math.atan2(v[0], v[2]);
// relative yaw of a figure at pos facing world azimuth psi, seen from cam position
const relYaw = (psi, pos, campos) => psi - azim(v3.sub(campos, pos));

// ---------------------------------------------------------------- particle fields
// falling snow in a box that follows `center`; flakes keep world positions and wrap at the box faces
function snowField(P, t, o) {
  const n = o.n, [sx, sy, sz] = o.size, c = o.center, org = [c[0] - sx / 2, c[1] - sy / 2, c[2] - sz / 2];
  const fall = o.fall || 0.9, wob = o.wob === undefined ? 0.25 : o.wob, wind = o.wind || [0.25, 0.05], ts = o.tscale === undefined ? 1 : o.tscale;
  const tau = o.tau === undefined ? t : o.tau, seed = o.seed || 0, col = o.col || [1, 1, 1], op = o.op === undefined ? 1 : o.op;
  const r0 = o.r0 || 0.0035, r1 = o.r1 || 0.0075, lit = o.lit === undefined ? 1 : o.lit;
  const pos = [0, 0, 0], tail = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const j = i + seed * 9973;
    const f = 0.6 + 0.9 * rr(j, 3), ph = rr(j, 4) * TAU, fs = fall * (0.7 + 0.6 * rr(j, 5));
    const wx = wind[0] * tau + wob * Math.sin(f * tau + ph), wz = wind[1] * tau + wob * Math.cos(0.8 * f * tau + ph);
    let px = org[0] + wrapM(rr(j, 0) * sx + wx - org[0], sx);
    let py = org[1] + wrapM(rr(j, 1) * sy - fs * tau - org[1], sy);
    let pz = org[2] + wrapM(rr(j, 2) * sz + wz - org[2], sz);
    const vx = (wind[0] + wob * f * Math.cos(f * tau + ph)) * ts, vy = -fs * ts, vz = (wind[1] - wob * 0.8 * f * Math.sin(0.8 * f * tau + ph)) * ts;
    let fade = Math.min(1, (px - org[0]) / (0.08 * sx), (org[0] + sx - px) / (0.08 * sx), (py - org[1]) / (0.08 * sy), (org[1] + sy - py) / (0.08 * sy), (pz - org[2]) / (0.08 * sz), (org[2] + sz - pz) / (0.08 * sz));
    if (o.floor !== undefined && py < o.floor) continue;
    pos[0] = px; pos[1] = py; pos[2] = pz;
    let tx = px - vx * SHUT, ty = py - vy * SHUT, tz = pz - vz * SHUT;
    if (o.vortex) { // swirl around a vertical axis
      const V = o.vortex, dx = px - V.c[0], dz = pz - V.c[2], r2 = dx * dx + dz * dz, k = Math.exp(-r2 / V.r2) * (py < V.ytop ? 1 : 0.3);
      const a1 = V.a * k, a0 = V.aPrev * k, c1 = Math.cos(a1), s1 = Math.sin(a1), c0 = Math.cos(a0), s0 = Math.sin(a0);
      pos[0] = V.c[0] + dx * c1 - dz * s1; pos[2] = V.c[2] + dx * s1 + dz * c1;
      const tdx = tx - V.c[0], tdz = tz - V.c[2];
      tx = V.c[0] + tdx * c0 - tdz * s0; tz = V.c[2] + tdx * s0 + tdz * c0;
      pos[1] += V.lift * k; ty += V.liftPrev * k;
    }
    tail[0] = tx; tail[1] = ty; tail[2] = tz;
    if (o.mod) { const m = o.mod(pos, i); if (m === false) continue; }
    const sz2 = r0 + (r1 - r0) * rr(j, 6) * rr(j, 6), spr = 2 + ((rr(j, 7) * 4) | 0);
    P.add(pos, tail, sz2, ph + tau * (0.4 + rr(j, 6)), col, op * clamp(fade), rr(j, 2) < 0.25 ? SPR.hexsoft : spr, 0.6, lit, 0);
  }
}
function rainField(P, t, o) {
  const n = o.n, [sx, sy, sz] = o.size, c = o.center, org = [c[0] - sx / 2, c[1] - sy / 2, c[2] - sz / 2];
  const tau = o.tau === undefined ? t : o.tau, ts = o.tscale === undefined ? 1 : o.tscale, streak = o.streak || 1 / 35;
  const col = o.col || [0.7, 0.75, 0.85], op = o.op === undefined ? 1 : o.op, lit = o.lit === undefined ? 1 : o.lit;
  const pos = [0, 0, 0], tail = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const j = i + 50000;
    const fs = 7.5 + 2 * rr(j, 3), vx = -0.7 - 0.3 * rr(j, 4), vz = 0.25;
    pos[0] = org[0] + wrapM(rr(j, 0) * sx + vx * tau - org[0], sx);
    pos[1] = org[1] + wrapM(rr(j, 1) * sy - fs * tau - org[1], sy);
    pos[2] = org[2] + wrapM(rr(j, 2) * sz + vz * tau - org[2], sz);
    const fade = Math.min(1, (pos[1] - org[1]) / (0.06 * sy), (org[1] + sy - pos[1]) / (0.06 * sy));
    if (o.floor !== undefined && pos[1] < o.floor) continue;
    const L = streak * ts;
    tail[0] = pos[0] - vx * L; tail[1] = pos[1] + fs * L; tail[2] = pos[2] - vz * L;
    if (o.mod && o.mod(pos, tail, i) === false) continue;
    P.add(pos, tail, 0.0009 + 0.0006 * rr(j, 5), 0, col, op * clamp(fade), SPR.dot, 0.15, lit, 0);
  }
}
// a lamp's lantern glow: a soft halo and a hot core (bloom does the rest)
function lampGlow(P, p, k = 1, col = LAMPCOL) {
  P.add(p, null, 0.55, 0, col.map(v => v * 2.2 * k), 1, SPR.mote, 0, 0, 0);
  P.add(p, null, 0.16, 0, col.map(v => v * 22 * k), 1, SPR.dot, 0, 0, 0);
}
const lampRow = (x0, k0, k1, sp, i = 10) => { const out = []; for (let k = k0; k <= k1; k++) out.push({ p: [x0 + k * sp, LY, LZ], i }); return out; };
function lampBills(lamps, o = {}) {
  return lamps.map(l => LAMPPOST.bill([l.p[0], 3, l.p[2]], Object.assign({ amb: 1, rimCol: [0.25, 0.16, 0.08], rimDir: [0, -1], rimW: 4, glowK: 0, emitK: 4 }, o)));
}

// ---------------------------------------------------------------- particle typography
// a text made of light: particles fly in from scattered positions, hold and shimmer, morph, burst
class ParticleText {
  constructor(lines, o) {
    this.o = o;
    this.pts = lines.map(l => glyphPoints(l, o.px || 150, o.step || 3.2, o.weight || 600));
    this.N = Math.max(...this.pts.map(p => p.length));
  }
  // world position of a glyph pixel on the text plane
  wp(q) { const o = this.o, s = o.size / (o.px || 150); return v3.add(v3.add(o.center, v3.mul(o.right || [1, 0, 0], q[0] * s)), v3.mul(o.up || [0, 1, 0], -q[1] * s)); }
}

// ---------------------------------------------------------------- 1. title: the first line written in light [0, 6.6]
const S1 = shot(0, 6.6, {});
S1.init = () => {
  S1.pt = new ParticleText(['年轻的眼睛看世界', '总是充满善意'], { center: [0, 0.34, -10], size: 0.34, px: 150, step: 2.6 });
  SUB_SKIP.add('年轻的眼睛看世界'); SUB_SKIP.add('总是充满善意');
};
S1.cam = t => {
  const z = -0.9 * P(t, 0, 5.4, E.sine) - 15.5 * E.in(clamp((t - 5.35) / 1.25));
  return { pos: [0, 0.12, z], target: [0, 0.3, z - 10], fov: 40, focus: Math.max(0.5, 10 + z), aperture: 9, maxCoc: 46, roll: 0.03 * Math.sin(t * 0.4) };
};
S1.frame = t => ({
  cam: S1.cam(t), camPrev: S1.cam(t - SHUT), env: null, partAmb: [0.05, 0.055, 0.07],
  fill: (P, cam) => {
    // far bokeh: unfocused city lights drifting
    for (let i = 0; i < 90; i++) {
      const warm = rr(i, 3) < 0.6, x = (rr(i, 0) - 0.5) * 60 + Math.sin(t * 0.1 + i) * 0.5, y = (rr(i, 1) - 0.45) * 50 + t * 0.15, z = -40 - rr(i, 2) * 40;
      P.add([x, y, z], null, 0.05, 0, warm ? [1.0, 0.6, 0.3] : [0.4, 0.6, 1.0], 0.6 + 0.6 * rr(i, 4), SPR.dot, 0, 0, 0);
    }
    snowField(P, t, { n: 1700, center: [0, 0, -9], size: [16, 14, 22], fall: 0.45, wob: 0.2, col: [0.75, 0.8, 0.95], op: 0.55, lit: 0, r0: 0.004, r1: 0.01 });
    const pt = S1.pt, [A, B] = pt.pts, N = pt.N;
    const ctr = [0, 0.34, -10];
    for (let i = 0; i < N; i++) {
      const qa = A[Math.floor(i * A.length / N)], qb = B[Math.floor(i * B.length / N)];
      const xa = (qa[0] / 650) * 0.5 + 0.5, xb = (qb[0] / 520) * 0.5 + 0.5;
      const pa = pt.wp(qa), pb = pt.wp(qb);
      // scattered start, drifting like snow
      const s = [(rr(i, 0) - 0.5) * 9, (rr(i, 1) - 0.45) * 8 - 0.3 * t, -6 - rr(i, 2) * 9];
      const at = (tt) => {
        const ta = 0.6 + 0.8 * xa + 0.3 * rr(i, 3), ka = E.out(clamp((tt - ta) / 1.05));
        const tb = 3.55 + 0.45 * xb + 0.12 * rr(i, 4), kb = E.inOut(clamp((tt - tb) / 0.85));
        const sw = Math.sin(Math.PI * ka) * (1 - ka);
        let p = v3.lerp(s, pa, ka);
        p = v3.add(p, [sw * (rr(i, 5) - 0.5) * 2.4, sw * (rr(i, 6) - 0.2) * 1.6, 0]);
        if (kb > 0) { p = v3.lerp(p, pb, kb); p[1] += Math.sin(Math.PI * kb) * (0.25 + 0.35 * rr(i, 7)); p[2] += Math.sin(Math.PI * kb) * (rr(i, 2) - 0.5) * 1.2; }
        const tc = 5.32 + 0.25 * rr(i, 5), kc = clamp((tt - tc) / 1.3);
        if (kc > 0) {
          const d = v3.norm(v3.add(v3.sub(p, ctr), [(rr(i, 6) - 0.5) * 0.8, (rr(i, 7) - 0.5) * 0.8, 1.2 + rr(i, 3)]));
          p = v3.add(p, v3.mul(d, (2 + 5 * rr(i, 4)) * E.in2(kc) * 2.5));
        }
        return [p, ka, kb, kc];
      };
      const [p, ka, kb, kc] = at(t), [pp] = at(t - SHUT);
      const formed = ka * (1 - 0.35 * Math.sin(Math.PI * kb));
      const tw = 0.25 * Math.max(0, Math.sin(t * (3 + 4 * rr(i, 3)) + i)) * formed;
      const col = [lerp(0.6, 2.6, formed), lerp(0.7, 2.3, formed), lerp(1.0, 1.85, formed)];
      P.add(p, pp, lerp(0.006, 0.0068, formed), 0, col, lerp(0.5, 1, formed) * (1 - 0.5 * kc), SPR.dot, 0.3, 0, tw);
      if (rr(i, 7) < 0.012 && formed > 0.9) P.add(p, null, 0.06, 0.3, [2.5, 2.2, 1.8], 0.6 * Math.max(0, Math.sin(t * 2.2 + i)) * (1 - kc), SPR.star, 0, 0, 0);
    }
  },
  post: { expo: 1.0, bloomK: 0.11, vig: 0.5, sat: 0.9 },
});

// ---------------------------------------------------------------- 2. the Neva at blue hour, then rain  [6.0, 13.2]
const BLUE = { zen: [0.018, 0.04, 0.115], hor: [0.1, 0.12, 0.2], amb: [0.03, 0.04, 0.07], cityAmb: [0.05, 0.06, 0.09], fogCol: [0.07, 0.085, 0.13] };
const S2 = shot(6.0, 13.2, {});
S2.cam = t => camKeys(t, [[6.0, C10([-118, 1.7, -40], [-126, 31, -330], 50, 300, 0)], [13.2, C10([-121, 6.4, -96], [-128, 47, -330], 47, 300, 0), E.inOut2]]);
S2.rain = t => P(t, 9.55, 11.2, E.inOut2);
S2.frame = t => ({
  cam: S2.cam(t), camPrev: S2.cam(t - SHUT),
  env: Object.assign({}, BLUE, { time: t, rain: S2.rain(t) * 0.8, cloudCov: 1, halo: 0, winFrac: 0.45 }),
  partAmb: [0.12, 0.13, 0.16],
  fill: (P, cam) => {
    const r = S2.rain(t);
    if (r > 0) rainField(P, t, { n: Math.round(3200 * r), center: v3.add(cam.pos, v3.mul(cam.f, 9)), size: [18, 16, 18], col: [0.35, 0.38, 0.45], op: 0.9, lit: 0, floor: 0 });
  },
  post: { expo: 1.0, bloomK: 0.07, vig: 0.4 },
  overlay: (c, T, k) => hudCity(c, T, k),
});
function hudCity(c, T, k) {
  const a = k * P(T, 6.7, 7.6, E.out) * (1 - P(T, 12.4, 13.0, E.inOut));
  if (a <= 0) return;
  hudText(c, 'SAINT  PETERSBURG', 84, 300, 30, a * 0.95, { sp: 5, weight: 400 });
  hudText(c, '59°57′ N   30°19′ E', 84, 346, 24, a * 0.7, { sp: 2 });
  c.globalAlpha = a * 0.6; c.fillStyle = '#eef2f7'; c.fillRect(84, 380, 220 * P(T, 6.9, 8.0, E.out), 1.5); c.globalAlpha = 1;
  // temperature: +3 -> +2 -> +1 with a rolling digit
  const roll = P(T, 10.1, 10.6, E.inOut) + P(T, 11.6, 12.1, E.inOut);
  const d0 = 3 - Math.floor(roll), fr = roll - Math.floor(roll);
  c.save(); c.beginPath(); c.rect(760, 250, 280, 110); c.clip();
  hudText(c, `+${d0}°`, 996, 305 - fr * 70, 84, a * (1 - fr), { align: 'right', weight: 300 });
  if (fr > 0) hudText(c, `+${d0 - 1}°`, 996, 375 - fr * 70, 84, a * fr, { align: 'right', weight: 300 });
  c.restore();
  hudText(c, '十一月 · 傍晚', 996, 382, 26, a * 0.75, { align: 'right', sp: 3 });
}

// ---------------------------------------------------------------- 3. time-lapse: days and nights of waiting  [12.9, 16.4]
const S3 = shot(12.9, 16.45, {});
S3.day = t => 8.79 + 2.6 * E.sine(clamp((t - 12.95) / 3.35));   // ~1.5 day/night changes a second at most: no strobing
S3.cam = t => camKeys(t, [[12.9, C10([-108, 8.5, -108], [-128, 47, -330], 52, 300, 0)], [16.45, C10([-110, 8.0, -118], [-128, 46, -330], 50, 300, 0), E.lin]]);
function skyAt(d) {
  const ph = d - Math.floor(d);
  const el = 0.17 * Math.sin(TAU * (ph - 0.25)) - 0.06;
  const day = clamp((el + 0.1) / 0.16), dusk = Math.exp(-Math.pow((el + 0.02) / 0.05, 2));
  const m = (a, b) => a.map((v, i) => lerp(v, b[i], day));
  const sunAz = -0.9 + 1.8 * ph;
  return {
    zen: m([0.003, 0.005, 0.016], [0.08, 0.1, 0.15]), hor: m([0.012, 0.015, 0.03], [0.2, 0.205, 0.22]).map((v, i) => v + [0.3, 0.12, 0.05][i] * dusk),
    sunDir: [Math.sin(sunAz), el, -Math.cos(sunAz)], sunCol: [1.2 * day + 0.6 * dusk, 0.9 * day + 0.25 * dusk, 0.6 * day + 0.08 * dusk], sunSize: 0.0006,
    cloudCov: 0.43, cloudSoft: 0.32, cloudDk: m([0.008, 0.009, 0.016], [0.25, 0.26, 0.28]), cloudLt: m([0.02, 0.022, 0.035], [0.6, 0.6, 0.62]).map((v, i) => v + [0.4, 0.15, 0.05][i] * dusk),
    stars: 1 - clamp(day * 1.6 + dusk), cityAmb: m([0.008, 0.01, 0.02], [0.13, 0.135, 0.15]), amb: m([0.006, 0.008, 0.015], [0.13, 0.135, 0.15]),
    winFrac: lerp(0.62, 0.06, day), farLamps: 1 - clamp(day * 1.4), flood: (1 - day) * 0.3, fogCol: m([0.01, 0.012, 0.02], [0.3, 0.31, 0.33]), day,
  };
}
S3.frame = t => {
  const d = S3.day(t), dd = (S3.day(t + 0.01) - S3.day(t - 0.01)) / 0.02, sk = skyAt(d);
  return {
    cam: S3.cam(t), camPrev: S3.cam(t - SHUT),
    env: Object.assign({}, sk, { time: t * 3, cloudOff: [d * 2.3, d * 0.4], starRot: d * TAU, starBlur: dd * SHUT * TAU * 6, winPhase: Math.floor(d + 0.3), halo: 0, wave: 1.3 }),
    post: { expo: 1.0 * (1 + 0.05 * noise1(t * 40, 3)), bloomK: 0.07, vig: 0.42 },
    overlay: (c, T, k) => hudLapse(c, T, k, d),
  };
};
function hudLapse(c, T, k, d) {
  const a = k * P(T, 12.95, 13.4) * (1 - P(T, 15.9, 16.35, E.inOut));
  if (a <= 0) return;
  hudText(c, 'SAINT  PETERSBURG', 84, 300, 30, a * 0.95, { sp: 5, weight: 400 });
  hudText(c, '59°57′ N   30°19′ E', 84, 346, 24, a * 0.7, { sp: 2 });
  c.globalAlpha = a * 0.6; c.fillStyle = '#eef2f7'; c.fillRect(84, 380, 220, 1.5); c.globalAlpha = 1;
  const day = Math.floor(d + 0.0), temp = Math.round(lerp(1, -2, clamp((d - 9) / 2.3)));
  hudText(c, `${temp > 0 ? '+' : temp < 0 ? '−' : ''}${Math.abs(temp)}°`, 996, 305, 84, a, { align: 'right', weight: 300 });
  hudText(c, `11 · ${String(day).padStart(2, '0')}`, 996, 382, 26, a * 0.85, { align: 'right', sp: 3 });
  // a thin progress arc for day and night
  const ph = d - Math.floor(d);
  c.save(); c.globalAlpha = a * 0.55; c.strokeStyle = '#eef2f7'; c.lineWidth = 1.5;
  c.beginPath(); c.arc(540, 330, 34, -Math.PI / 2, -Math.PI / 2 + TAU * ph); c.stroke();
  c.globalAlpha = a * 0.9; c.fillStyle = '#eef2f7';
  c.beginPath(); c.arc(540 + 34 * Math.sin(TAU * ph), 330 - 34 * Math.cos(TAU * ph), 4, 0, TAU); c.fill(); c.restore();
}

// ---------------------------------------------------------------- pose toolkit (from the cartoon version)
const ARM = {
  rest: { a: 16, d: 138, b: 6, bend: 1 }, hug: { a: -64, d: 80, b: 46, bend: 0.8 }, cheeks: { a: -4, d: -40, b: 40, bend: 0.5 },
  out: { a: 150, d: 24, b: 0, bend: 0.2 }, up: { a: 92, d: -170, b: 14, bend: 0.25 }, rail: { a: -10, d: 86, b: 44, bend: 0.6 },
  open: { a: 118, d: -70, b: 24, bend: 0.3 },
};
const W8 = (t, a, b, fi = 0.35, fo = 0.35, ez = E.inOut) => P(t, a, a + fi, ez) * (1 - P(t, b, b + fo, ez));
function put(p, ov, w) {
  if (w <= 0) return p;
  for (const k in ov) {
    const v = ov[k], c = p[k];
    if (typeof v === 'number') p[k] = lerp(c, v, w);
    else if (Array.isArray(v)) p[k] = c.map((x, i) => lerp(x, v[i], w));
    else if (v && typeof v === 'object') { const o = {}; for (const j in c) o[j] = lerp(c[j], v[j] === undefined ? c[j] : v[j], w); p[k] = o; }
  }
  return p;
}
function blink(t, seed = 0) {
  const per = 3.1, k = Math.floor(t / per); let c = 0;
  for (const kk of [k - 1, k]) { const tb = kk * per + 0.3 + hash(kk, seed, 77) * 2.2, d = Math.abs(t - tb); c = Math.max(c, d < 0.05 ? 1 : d < 0.13 ? 1 - (d - 0.05) / 0.08 : 0); }
  return 1 - c;
}
function idle(p, t, amp = 1, seed = 0) {
  p.bob += 2.4 * Math.sin(TAU * t / 3.4 + seed) * amp;
  p.headTilt += 0.035 * Math.sin(TAU * t / 5.3 + 1 + seed) * amp;
  p.sway += 0.2 * Math.sin(TAU * t / 4.1 + seed);
  return p;
}
// cumulative integral of a rate (time warps), and its normalised form (spins that must end facing a chosen way)
class Cum {
  constructor(v, t0, t1, hz = 400) {
    this.t0 = t0; this.hz = hz; const n = Math.ceil((t1 - t0) * hz) + 2;
    this.c = new Float64Array(n);
    for (let i = 1; i < n; i++) this.c[i] = this.c[i - 1] + v(t0 + (i - 0.5) / hz) / hz;
    this.total = this.c[n - 1];
  }
  at(t) { const f = clamp((t - this.t0) * this.hz, 0, this.c.length - 1.001), i = Math.floor(f); return lerp(this.c[i], this.c[i + 1], f - i); }
  norm(t) { return this.at(t) / this.total; }
}
const withVel = (core, xf) => t => { const p = core(t); p.vx = (xf(t + 0.004) - xf(t - 0.004)) / 0.008 / (p.s || 1); return p; };

// ---------------------------------------------------------------- 4+5. the lamp: rain, time stops, rain becomes snow; she spins  [16.2, 34.6]
const S4 = shot(16.2, 34.6, {});
S4.g = [0, 3, 1.45];
S4.lamp = [-1.9, LY, LZ];
S4.lamps = lampRow(-1.9, -4, 4, 16, 12);
S4.rateR = t => t < 19.84 ? 1 : 1 - E.out(clamp((t - 19.84) / 0.75));
S4.tauR = t => t < 19.84 ? t : 19.84 + 0.75 * (1 - Math.pow(1 - clamp((t - 19.84) / 0.75), 4)) / 4;
S4.rateE = t => t < 19.84 ? 1 : t < 21.96 ? 1 - E.out(clamp((t - 19.84) / 0.75)) : E.inOut(clamp((t - 21.96) / 1.4));
S4.cumE = new Cum(S4.rateE, 16, 35);
S4.spin = new Cum(t => P(t, 27.0, 28.3, E.sine) * (1 - P(t, 31.9, 33.4, E.sine)), 26.5, 34);
S4.yaw0 = -0.35;
S4.yaw = t => { const total = TAU * 4 + (0.12 - S4.yaw0); return S4.yaw0 + total * S4.spin.norm(t) + K(t, [[33.8, 0], [34.6, Math.PI - 0.27, E.inOut]]); };
S4.omega = t => (S4.yaw(t + 0.01) - S4.yaw(t - 0.01)) / 0.02;
S4.hop = t => { const k = (t - 26.35) / 0.46; return k > 0 && k < 1 ? 70 * Math.sin(Math.PI * k) : 0; };
S4.pose = withVel(t => {
  const yaw = S4.yaw(t), om = Math.abs(S4.omega(t));
  const p = girlPose({ x: 0, y: -S4.hop(t), t, yaw, smile: 0.1, wind: 0.3, armL: ARM.hug, armR: ARM.hug });
  idle(p, t, 1, 4);
  put(p, { headPitch: 0.6, look: [0, -1] }, W8(t, 18.0, 24.9, 0.6, 0.3));
  put(p, { armL: ARM.rest, armR: ARM.rest }, W8(t, 23.2, 25.0, 0.6, 0.4));
  put(p, { armL: ARM.cheeks, armR: ARM.cheeks }, W8(t, 25.05, 26.1, 0.3, 0.3, E.outBack));
  put(p, { headPitch: 0.35 }, W8(t, 25.05, 26.2, 0.2, 0.35));
  p.squash += -0.09 * W8(t, 26.12, 26.3, 0.12, 0.08) + 0.07 * W8(t, 26.38, 26.7, 0.06, 0.1) - 0.1 * W8(t, 26.8, 26.86, 0.05, 0.16);
  put(p, { armL: ARM.out, armR: ARM.out }, W8(t, 26.3, 26.75, 0.15, 0.2));
  put(p, { armL: ARM.out, armR: ARM.out, headPitch: 0.2 }, W8(t, 26.9, 32.8, 0.5, 1.0));
  put(p, { armL: ARM.up, armR: ARM.up, headPitch: 0.45 }, W8(t, 29.2, 31.6, 0.6, 0.7));
  p.flare = clamp(om / 7) * 0.95;
  p.headYaw += -0.25 * clamp(om / 7) * Math.sign(S4.omega(t));
  const dz = W8(t, 32.9, 34.6, 0.3, 0.6);
  p.lean += 0.07 * Math.sin((t - 32.9) * 7) * dz; p.headTilt += 0.12 * Math.sin((t - 32.9) * 7 + 1) * dz;
  put(p, { armL: ARM.rail, armR: ARM.rail }, W8(t, 34.1, 40, 0.6, 0.1));
  return p;
}, () => 0);
S4.refAz = azim(v3.sub([2.3, 3.75, 4.0], S4.g));
S4.orbit = t => { // the camera circles her during the spin
  const a = K(t, [[26.8, 0.82], [33.6, -0.95, E.inOut]]), rho = K(t, [[26.8, 2.75], [30, 2.45], [33.6, 2.8]]), y = K(t, [[26.8, 3.62], [29.5, 3.45], [33.6, 3.7]]);
  return [S4.g[0] + rho * Math.sin(a), y, S4.g[2] + rho * Math.cos(a)];
};
S4.cam = t => {
  let c;
  if (t < 26.8) c = camKeys(t, [
    [16.2, C10([6.4, 4.5, 3.3], [-3, 4.9, 0.6], 46, 6.5, 3)], [18.0, C10([4.9, 4.45, 3.05], [-2.5, 5.3, 0.8], 46, 5.5, 3)],
    [19.75, C10([1.7, 4.6, 2.9], [-1.7, 8.4, 1.15], 50, 3.4, 6), E.inOut], [20.9, C10([0.5, 5.5, 3.5], [-1.8, 7.3, 1.0], 44, 3.0, 8), E.inOut2],
    [21.95, C10([-0.5, 5.8, 4.0], [-2.0, 7.0, 0.95], 42, 3.4, 8), E.lin], [24.0, C10([2.3, 3.75, 4.0], [0, 4.35, 1.45], 44, 3.5, 13), E.inOut],
    [25.1, C10([2.2, 3.72, 3.9], [0, 4.4, 1.45], 43, 3.4, 13)], [26.8, C10(S4.orbit(26.8), [0, 4.55, 1.45], 52, v3.len(v3.sub(S4.orbit(26.8), [0, 4.4, 1.45])), 12), E.inOut2]]);  // ends where the orbit begins
  else if (t < 33.6) { const p = S4.orbit(t); c = { pos: p, target: [S4.g[0], 4.55, S4.g[2]], fov: 52, focus: v3.len(v3.sub(p, [0, 4.4, 1.45])), aperture: 12, roll: -0.04 * Math.sin((t - 26.8) * 0.9), maxCoc: 60 }; }
  else c = camKeys(t, [[33.6, C10(S4.orbit(33.6), [0, 4.55, 1.45], 52, 2.9, 12)], [34.6, C10([-0.6, 5.6, 2.9], [0.2, 1.5, -4.0], 50, 5, 6), E.inOut]]);
  if (t < 26.8) c.focus = Math.max(1, c.focus);
  return c;
};
S4.sim = null;
S4.frame = t => {
  const cam = S4.cam(t), camPrev = S4.cam(t - SHUT);
  if (!S4.sim) S4.sim = new GirlSim(S4.pose, S4.t0, S4.t1);
  const p = S4.pose(t);
  p.yaw = S4.yaw(t) + S4.refAz - azim(v3.sub(cam.pos, S4.g));
  let arms;
  GIRL.paint(() => withPalette(G, SIL, () => { p.x = 0; p.y = 0; p.s = 1; p.sparkle = 0; arms = drawGirl(p, S4.sim.at(t)); }));
  const snowOn = P(t, 22.3, 24.5, E.inOut2);
  const tauE = 16 + S4.cumE.at(t);
  const rimDir = screenDir(makeCamera(cam), S4.g, S4.lamp);
  const bills = [GIRL.bill(S4.g, { amb: 1.0, rimCol: [2.2, 1.35, 0.7], rimDir, rimW: 7, glowCol: [0.35, 0.25, 0.18], glowK: 0.7 }), ...lampBills(S4.lamps.filter(l => Math.abs(l.p[0] - cam.pos[0]) < 60))];
  return {
    cam, camPrev, partAmb: [0.05, 0.055, 0.07],
    env: { time: tauE, zen: [0.01, 0.014, 0.028], hor: [0.032, 0.037, 0.052], amb: [0.012, 0.015, 0.024], cityAmb: [0.03, 0.035, 0.05],
      fogCol: [0.03, 0.036, 0.055], fogDen: 0.0016, lamps: S4.lamps, halo: 0.0025, rain: 0.9 * (1 - P(t, 20.5, 23, E.inOut)), wet: 0.95 - 0.25 * P(t, 24, 30), winFrac: 0.5 },
    bills,
    fill: (P, cam) => {
      for (const l of S4.lamps) lampGlow(P, l.p, 1);
      S4.drops(P, t, cam);
      if (snowOn > 0) {
        const tot = TAU * 4 + 0.47, sa = tot * S4.spin.norm(t), sp = tot * S4.spin.norm(t - SHUT);
        snowField(P, t, { n: Math.round(6500 * snowOn), center: [0, 6, 1.8], size: [16, 9, 16], fall: 0.75, wob: 0.22, col: [0.75, 0.8, 0.9], op: snowOn, floor: 3.0, seed: 3,
          vortex: { c: S4.g, r2: 1.4, a: sa * 0.32, aPrev: sp * 0.32, ytop: 5.2, lift: 0.25 * Math.sin(Math.PI * S4.spin.norm(t)), liftPrev: 0.25 * Math.sin(Math.PI * S4.spin.norm(t - SHUT)) } });
      }
      // a gift: light bursts from her raised hands
      if (t > 29.2 && t < 32.5 && arms) for (const A of arms) {
        const h = GIRL.world(cam, S4.g, A.hand[0], A.hand[1]);
        for (let i = 0; i < 70; i++) {
          const t0 = 29.3 + 0.6 * rr(i, 0), age = t - t0; if (age < 0 || age > 2.2) continue;
          const d = v3.norm([(rr(i, 1) - 0.5) * 1.4, 0.6 + rr(i, 2), (rr(i, 3) - 0.5) * 1.4]), sp = 0.6 + 1.2 * rr(i, 4);
          const q = v3.add(h, v3.mul(d, sp * (1 - Math.exp(-age * 2.2)) / 2.2)), qp = v3.add(h, v3.mul(d, sp * (1 - Math.exp(-(age - SHUT) * 2.2)) / 2.2));
          const k = Math.exp(-age * 1.5);
          P.add(q, qp, 0.012, 0, [2.6, 2.0, 1.3], k, SPR.dot, 0.2, 0, 0.6 * Math.sin(age * 20 + i));
          if (i % 9 === 0) P.add(q, null, 0.05, age, [2.4, 2.0, 1.5], k * 0.7, SPR.star, 0, 0, 0);
        }
      }
    },
    post: { expo: 1.05, bloomK: 0.085, vig: 0.42, streakK: 0.0, flash: 0.04 * Math.exp(-Math.pow((t - 20.3) / 0.25, 2)) },
  };
};
// rain drops that slow, hang, crystallise and then drift down as snow
S4.drops = (P, t, cam) => {
  const tau = S4.tauR(t), rate = S4.rateR(t);
  const n = 4200, sx = 12, sy = 11, sz = 12, org = [-1.4 - 6, 6.2 - 5.5, 1.6 - 6];
  const pos = [0, 0, 0], tail = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const j = i + 70000;
    const fs = 7.5 + 2 * rr(j, 3), vx = -0.7 - 0.3 * rr(j, 4);
    let x = org[0] + wrapM(rr(j, 0) * sx + vx * tau - org[0], sx);
    let y = org[1] + wrapM(rr(j, 1) * sy - fs * tau - org[1], sy);
    let z = org[2] + wrapM(rr(j, 2) * sz + 0.25 * tau - org[2], sz);
    const dl = v3.len(v3.sub([x, y, z], S4.lamp));
    const tc = 20.2 + 1.45 * clamp(dl / 7) + 0.25 * rr(j, 5);   // crystallises: near the lamp first
    const tr = 21.96 + 0.25 + 1.2 * rr(j, 6);                     // released: begins to fall
    // hanging drift while time is stopped
    const hang = clamp((t - 20.0) / 0.6) * (1 - clamp((t - tr) / 0.5));
    x += 0.015 * Math.sin(t * 1.3 + i) * hang; y += 0.015 * Math.sin(t * 1.1 + i * 1.7) * hang;
    let tx = x - vx * SHUT * rate * 3.4, ty = y + fs * SHUT * rate * 3.4, tz = z - 0.25 * SHUT * rate * 3.4;
    if (t > tr) { // snow physics from here
      const a = t - tr, ap = Math.max(0, a - SHUT), fall = u => 0.75 * (u - 0.6 * (1 - Math.exp(-u / 0.6))), wob = u => 0.18 * Math.sin(1.3 * u + i);
      tx = x + wob(ap); ty = y - fall(ap); tz = z;
      x += wob(a); y -= fall(a);
    }
    if (y < 3.02 || (y - org[1]) < 0.4 && t < 20.5) continue;
    const fade = Math.min(1, (y - 3.0) / 0.3, (org[1] + sy - y) / 0.6);
    pos[0] = x; pos[1] = y; pos[2] = z; tail[0] = tx; tail[1] = ty; tail[2] = tz;
    const cr = clamp((t - tc) / 0.35), flash = Math.exp(-Math.pow((t - tc - 0.08) / 0.12, 2));
    if (cr < 1) {
      const dropR = lerp(0.0011, 0.0034, clamp((0.6 - rate) / 0.5)) * (0.7 + 0.6 * rr(j, 6));
      const asDrop = rate < 0.35, boost = 1 + 26 * rate;
      P.add(pos, tail, dropR, 0, [0.55 * boost, 0.6 * boost, 0.7 * boost], fade * (1 - cr) * (asDrop ? 1.6 : 1), asDrop ? SPR.drop : SPR.dot, 0.15, 1, 0);
    }
    if (cr > 0) P.add(pos, tail, lerp(0.002, 0.0055, E.outBack(cr)) * (0.8 + 0.5 * rr(j, 7)), rr(j, 4) * TAU + t * 0.3, [0.8, 0.86, 0.95], fade * cr, 2 + ((rr(j, 7) * 4) | 0), 0.5, 1, 0);
    if (flash > 0.02) P.add(pos, null, 0.03 + 0.03 * rr(j, 3), rr(j, 5) * 3, [1.6, 1.7, 2.0], flash * fade * 0.8, SPR.star, 0, 1, 0);
  }
};
// unit direction (texture space, y down) from a billboard's centre towards a light, for rim lighting
function screenDir(cam, pos, light) {
  const a = cam.project(v3.add(pos, [0, 1.0, 0])), b = cam.project(light);
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]) || 1;
  return [d[0] / l, d[1] / l];
}


// ---------------------------------------------------------------- 6. that moment: lead-grey water, flakes vanish into it  [34.2, 44.6]
const S6 = shot(34.2, 44.6, {});
S6.init = () => {
  S6.pt = new ParticleText(['没说完的话'], { center: [1.15, 0.62, -6.4], size: 0.34, px: 150, step: 2.3, weight: 600 });
  S6.xw = Math.max(...S6.pt.pts[0].map(q => Math.abs(q[0])));
  // hero flakes that land in view, each leaving a ring
  S6.hero = [];
  for (let k = 0; k < 70; k++) {
    const T = 35.0 + k * 0.125 + 0.08 * rr(k, 1);
    S6.hero.push({ T, x: 2.4 + (rr(k, 2) - 0.5) * 5.5, z: -4.5 - rr(k, 3) * 7, v: 0.75 + 0.3 * rr(k, 4), ph: rr(k, 5) * TAU });
  }
  S6.hero.push({ T: 39.6, x: 1.25, z: -5.2, v: 0.6, ph: 1, big: true });
};
S6.cam = t => camKeys(t, [
  [34.2, C10([1.8, 5.2, -0.9], [0.8, 0.6, -13], 46, 7, 7)], [38.4, C10([2.2, 4.6, -1.0], [1.1, 0.4, -12], 45, 6.5, 7), E.inOut2],
  [39.4, C10([2.0, 3.9, -1.6], [1.25, 0, -5.4], 42, 4.4, 9), E.inOut], [40.9, C10([2.0, 3.7, -1.6], [1.25, 0, -5.3], 41, 4.2, 9)],
  [41.9, C10([1.5, 2.25, -1.0], [1.15, 0.45, -6.4], 44, 5.7, 8), E.inOut], [44.6, C10([1.45, 2.05, -1.6], [1.15, -0.1, -6.4], 44, 5.1, 8), E.inOut2],
]);
S6.textSink = (i, n, x01) => 42.2 + 0.7 * x01 + 0.06 * rr(i, 6);
S6.sink = u => u <= 0 ? 0 : 0.55 * u * u + 0.3 * u;
S6.frame = t => {
  const rips = [];
  for (const h of S6.hero) { const age = t - h.T; if (age > 0 && age < 3) rips.push([h.x, h.z, h.T, h.big ? 1.6 : 0.8]); }
  // where the sinking words break the surface
  for (let k = 0; k < 8; k++) { // where each part of the sinking words breaks the surface
    const x01 = (k + 0.5) / 8, T = 42.2 + 0.7 * x01 + 0.1 + 0.62;
    if (t > T && t < T + 3) rips.push([S6.pt.o.center[0] + (x01 * 2 - 1) * S6.xw * S6.pt.o.size / 150, -6.4 + 0.15 * (rr(k, 3) - 0.5), T, 1.1]);
  }
  rips.sort((a, b) => b[2] - a[2]);
  return {
    cam: S6.cam(t), camPrev: S6.cam(t - SHUT), partAmb: [0.05, 0.055, 0.065],
    env: { time: t, zen: [0.02, 0.024, 0.034], hor: [0.055, 0.06, 0.07], amb: [0.02, 0.022, 0.028], cityAmb: [0.03, 0.033, 0.042], fogCol: [0.045, 0.05, 0.06],
      fogDen: 0.0022, lamps: S4.lamps, halo: 0, wave: 0.45, waterDark: 1.2, rips: rips.slice(0, 24), ripT: t, winFrac: 0.5, flood: 0.08 },
    fill: (P, cam) => {
      snowField(P, t, { n: 4500, center: v3.add(cam.pos, v3.mul(cam.f, 6)), size: [12, 8, 12], fall: 0.8, wob: 0.2, col: [0.7, 0.74, 0.82], op: 1, lit: 0.5, floor: 0.02, seed: 6 });
      for (const h of S6.hero) {
        const dt = h.T - t; if (dt < -0.3 || dt > 6) continue;
        const y = Math.max(0, dt * h.v), wob = 0.12 * Math.sin(t * 1.4 + h.ph);
        const p = [h.x + wob * (dt > 0 ? 1 : 0), y, h.z], pp = [h.x + 0.12 * Math.sin((t - SHUT) * 1.4 + h.ph), y + h.v * SHUT, h.z];
        if (dt > 0) P.add(p, pp, h.big ? 0.02 : 0.012, h.ph + t * 0.5, [0.9, 0.93, 1.0], 1.2, h.big ? SPR.cryA : 2 + (h.ph * 3 | 0) % 4, 0.5, 0.6, 0);
        else P.add([h.x, 0.01, h.z], null, 0.05, 0, [1.4, 1.45, 1.6], 0.9 * Math.exp(dt * 12), SPR.mote, 0, 0, 0); // it melts away
      }
      // the unfinished words: written in light above the water, then they sink
      if (t > 40.9) {
        const A = S6.pt.pts[0], n = A.length, ctr = S6.pt.o.center;
        for (let i = 0; i < n; i++) {
          const q = A[i], x01 = q[0] / S6.xw * 0.5 + 0.5, tgt = S6.pt.wp(q);
          const ta = 41.0 + 0.55 * x01 + 0.25 * rr(i, 3), ka = E.out(clamp((t - ta) / 0.9));
          if (ka <= 0) continue;
          const s0 = [tgt[0] + (rr(i, 0) - 0.5) * 2.5, tgt[1] + 1.2 + rr(i, 1) * 1.5, tgt[2] + (rr(i, 2) - 0.5) * 2];
          const ts = S6.textSink(i, n, x01), h0 = tgt[1];
          // falls toward the water, then drifts slowly down through it, spreading a little
          const u0 = (-0.3 + Math.sqrt(0.09 + 2.2 * h0)) / 1.1;
          const sink = u => u <= 0 ? 0 : u < u0 ? S6.sink(u) : h0 + 0.32 * (u - u0) + 0.04 * Math.sin(3 * (u - u0) + i);
          const dx = u => u < u0 ? 0 : (rr(i, 4) - 0.5) * 0.12 * (u - u0);
          const pos = v3.lerp(s0, tgt, ka); pos[1] -= sink(t - ts); pos[0] += dx(t - ts);
          const prv = v3.lerp(s0, tgt, E.out(clamp((t - SHUT - ta) / 0.9))); prv[1] -= sink(t - SHUT - ts); prv[0] += dx(t - SHUT - ts);
          const under = pos[1] < 0;
          const col = under ? [0.35, 0.75, 0.9] : [2.2, 2.0, 1.75];
          const op = (under ? Math.exp(pos[1] * 1.6) * 0.6 : 1) * lerp(0.4, 1, ka);
          if (under) (S6.underList || (S6.underList = [])).push([pos, prv, op]);
          else P.add(pos, prv, 0.0062, 0, col, op, SPR.dot, 0.3, 0, 0.3 * Math.sin(t * 5 + i) * ka);
        }
      }
    },
    over: (cam, env) => { // what has sunk glows faintly through the water (no depth test, tinted)
      const L = S6.underList; S6.underList = null;
      if (!L || !L.length) return;
      PARTS.clear();
      for (const [pos, prv, op] of L) PARTS.add(pos, prv, 0.006, 0, [0.25, 0.6, 0.75], op, SPR.dot, 0.3, 0, 0);
      PARTS.draw(cam, env, 0, 1e9, 1, false);
    },
    post: { expo: 1.1, bloomK: 0.07, vig: 0.45, sat: 0.75, tintS: [0.95, 1.0, 1.06], tintH: [1.0, 1.0, 1.0] },
  };
};

// ---------------------------------------------------------------- 7. the face in profile: frost on the lashes  [44.3, 52.4]
const S7 = shot(44.3, 52.4, {});
S7.init = () => { S7.fig = new Figure(1000, 1000, 500, 1000, 2900); };
S7.pos = [-0.03, -0.22, -0.52];
S7.eye = [0.012, -0.03, -0.52];
S7.cam = t => camKeys(t, [
  [44.3, C10([0, 0, 0], [0.01, 0, -1], 38, 0.52, 26)],
  [46.3, C10([0.01, -0.005, -0.06], [0.012, -0.012, -1], 38, 0.46, 26), E.inOut],
  [47.9, C10([0.0, -0.02, -0.29], [0.02, -0.03, -1], 38, 0.235, 30), E.inOut2],
  [49.2, C10([0.0, -0.025, -0.31], [0.03, -0.035, -1], 38, 0.215, 30), E.inOut],
  [50.4, C10([0.01, -0.06, -0.27], [0.03, -0.07, -1], 38, 0.25, 28), E.inOut],
  [52.4, C10([0.0, -0.04, -0.12], [0.02, -0.05, -1], 38, 0.4, 26), E.inOut],
], 70);
S7.frame = t => {
  const fig = S7.fig;
  const red = P(t, 49.35, 50.6, E.inOut);
  paintProfile(fig, { t, look: W8(t, 44, 52.4, 0.5, 0.5) * 0.5, blink: blink(t + 0.7, 5), red });
  const tipsW = fig.tips.map(([x, y]) => v3.add(S7.pos, [x / fig.ppm, -y / fig.ppm, 0.002]));
  const noseW = v3.add(S7.pos, [fig.nose[0] / fig.ppm, -fig.nose[1] / fig.ppm, 0.003]);
  const mouthW = v3.add(S7.pos, [fig.mouth[0] / fig.ppm, -fig.mouth[1] / fig.ppm, 0]);
  return {
    cam: S7.cam(t), camPrev: S7.cam(t - SHUT), env: null, partAmb: [0.08, 0.08, 0.1],
    bills: [fig.bill(S7.pos, { mode: 'sph', amb: 1.0, rimCol: [3.2 + 0.8 * red, 1.9 - 0.3 * red, 1.0 - 0.2 * red], rimDir: [0.72, -0.69], rimW: 6, glowCol: [0.5, 0.3, 0.2], glowK: 0.35 })],
    fill: (Q, cam) => {
      // the city behind, far out of focus
      for (let i = 0; i < 70; i++) {
        const warm = rr(i, 3) < 0.65, x = (rr(i, 0) - 0.35) * 40, y = (rr(i, 1) - 0.55) * 26, z = -14 - rr(i, 2) * 30;
        Q.add([x + 0.3 * Math.sin(t * 0.2 + i), y, z], null, 0.06 + 0.12 * rr(i, 5), 0, warm ? [1.0, 0.55, 0.25] : [0.35, 0.5, 0.9], 0.5 + 0.6 * rr(i, 4), SPR.dot, 0, 0, 0);
      }
      snowField(Q, t, { n: 900, center: [0.05, 0, -0.9], size: [1.6, 1.6, 1.4], fall: 0.12, wob: 0.05, wind: [0.04, 0], col: [0.9, 0.92, 1.0], op: 0.9, lit: 0, r0: 0.0012, r1: 0.0028, seed: 7 });
      snowField(Q, t, { n: 500, center: [0, 0, -6], size: [8, 8, 8], fall: 0.4, wob: 0.15, col: [0.6, 0.62, 0.7], op: 0.7, lit: 0, seed: 8 });
      // frost on the lashes, then droplets
      tipsW.forEach((q, k) => {
        const g = P(t, 44.7 + 0.15 * k, 46.4 + 0.1 * k, E.out), m = P(t, 47.0 + 0.12 * k, 48.0 + 0.1 * k, E.inOut);
        if (g * (1 - m) > 0.01) Q.add(q, null, 0.0011 * g, k * 0.7 + t * 0.2, [1.4, 1.5, 1.7], (1 - m), 2 + (k % 4), 0, 0, 0);
        if (m > 0.01) {
          const q2 = v3.add(q, [0, -0.0004 * m, 0]);
          Q.add(q2, null, 0.0009 * (0.6 + 0.5 * m), 0, [1.6, 1.4, 1.2], m, SPR.drop, 0, 0, 0);
          const gl = Math.max(0, Math.sin(t * 2.3 + k * 1.7)) ** 8;
          if (gl > 0.02) Q.add(q2, null, 0.004, 0.4, [2.4, 2.0, 1.6], gl * m, SPR.star, 0, 0, 0);
        }
      });
      // warm cold nose
      if (red > 0) Q.add(noseW, null, 0.008, 0, [1.0, 0.12, 0.08], 0.22 * red, SPR.mote, 0, 0, 0);
      // breath
      for (const tb of [45.9, 49.7]) for (let i = 0; i < 22; i++) {
        const age = t - tb - 0.35 * rr(i, 0); if (age < 0 || age > 2.8) continue;
        const d = [0.75 + 0.4 * rr(i, 1), 0.1 + 0.4 * rr(i, 2), 0.15 * (rr(i, 3) - 0.5)];
        const q = v3.add(mouthW, v3.add(v3.mul(d, 0.09 * (1 - Math.exp(-age * 1.8))), [0.004 * age, 0.012 * age * age, 0]));
        Q.add(q, null, 0.007 + 0.02 * age, 0, [0.42, 0.36, 0.33], 0.32 * Math.sin(Math.PI * clamp(age / 2.8)) ** 1.5, SPR.mote, 0, 0, 0);
      }
    },
    post: { expo: 1.0, bloomK: 0.09, vig: 0.5, sat: 0.95 },
  };
};

// ---------------------------------------------------------------- 8. they melt into ink-dark spots, but they were here  [52.2, 60.5]
const S8 = shot(52.2, 60.5, {});
S8.init = () => {
  S8.flakes = [];
  for (let k = 0; k < 26; k++) {
    const T = 52.45 + k * 0.115 + 0.08 * rr(k, 1) + (k > 18 ? 0.5 : 0);
    S8.flakes.push({ T: T + 0.08 * k, x: (rr(k, 2) - 0.5) * 1.4, z: 6 + (rr(k, 3) - 0.5) * 2.2, size: 0.03 + 0.07 * rr(k, 4) ** 2, ph: rr(k, 5) * TAU });
  }
  S8.flakes.push({ T: 54.4, x: 0.02, z: 6.05, size: 0.13, ph: 0.5, hero: true });
};
S8.cam = t => {
  const h = K(t, [[52.2, 2.3], [57.2, 1.75, E.inOut2], [60.5, 2.6, E.inOut]]);
  return { pos: [0.05, 3 + h, 6.05], target: [0, 3, 6.05], up: [Math.sin(0.4 + 0.05 * (t - 52)), 0, -Math.cos(0.4 + 0.05 * (t - 52))], fov: 50, focus: h, aperture: 14, maxCoc: 70, roll: 0 };
};
S8.frame = t => {
  const spots = S8.flakes.filter(f => f.T < t + 0.01).map(f => [f.x, f.z, f.T, f.size]);
  return {
    cam: S8.cam(t), camPrev: S8.cam(t - SHUT), partAmb: [0.04, 0.045, 0.06],
    env: { time: t, zen: [0.01, 0.014, 0.028], hor: [0.03, 0.035, 0.05], amb: [0.035, 0.04, 0.055], lamps: [{ p: [1.4, LY, 6.6], i: 5 }, { p: [-14.6, LY, LZ], i: 8 }],
      halo: 0, wet: 0.25, spots: spots.slice(-40), spotT: t, fogDen: 0.001, fogCol: [0.03, 0.036, 0.055] },
    fill: (P, cam) => {
      snowField(P, t, { n: 1400, center: [0, 4.4, 6], size: [3, 2.8, 3], fall: 0.8, wob: 0.18, col: [0.8, 0.84, 0.92], op: 1, lit: 0.6, floor: 3.02, seed: 9 });
      for (const f of S8.flakes) {
        const dt = f.T - t; if (dt < 0 || dt > 3) continue;
        const y = 3 + dt * 0.75, p = [f.x + 0.05 * Math.sin(t * 2 + f.ph) * Math.min(1, dt), y, f.z];
        P.add(p, [p[0], y + 0.75 * SHUT, p[2]], f.hero ? 0.011 : 0.006, f.ph + t * 0.4, [1.1, 1.15, 1.25], 1, f.hero ? SPR.cryC : 2 + (k => k % 4)(f.ph * 7 | 0), 0.5, 0.7, 0);
      }
      // they were really here: warm motes rise from every spot
      S8.flakes.forEach((f, i) => {
        for (let j = 0; j < 5; j++) {
          const m = i * 5 + j, tr = 57.25 + 0.05 * i + 0.4 * j + 0.3 * rr(m, 6), a = t - tr; if (a < 0 || f.T > tr) continue;
          const ox = f.x + (rr(m, 1) - 0.5) * f.size, oz = f.z + (rr(m, 2) - 0.5) * f.size;
          const up = u => 0.2 * u * u + 0.1 * u, sw = u => 0.07 * Math.sin(u * 2.2 + f.ph + j) * Math.min(1, u);
          const p = [ox + sw(a), 3.01 + up(a), oz + sw(a + 1)], pp = [ox + sw(a - SHUT), 3.01 + up(Math.max(0, a - SHUT)), oz + sw(a + 1 - SHUT)];
          const k = clamp(a / 0.5) * (0.8 + 0.2 * Math.sin(t * 6 + m));
          P.add(p, pp, 0.006 + 0.004 * rr(m, 3), 0, [3.0, 1.9, 0.8], k, SPR.mote, 0.4, 0, 0);
          P.add(p, pp, 0.0018, 0, [7, 4.5, 2], k, SPR.dot, 0.4, 0, 0);
        }
      });
    },
    post: { expo: 1.0, bloomK: 0.08, vig: 0.55, sat: 0.85 },
  };
};


// ---------------------------------------------------------------- 9. the passer-by: a glance, a rack focus, a smile  [60.3, 71.0]
const S9 = shot(60.3, 71.0, {});
S9.g = [-3.3, 3, 1.6];
S9.lamp = [-4.7, LY, LZ];
S9.lamps = lampRow(-4.7, -3, 3, 16, 12);
S9.bz = 5.6;
S9.init = () => { S9.BAB = new Figure(700, 700, 350, 660, 300); SUB_SKIP.add('但嘴角是上扬的'); };
// walks in at 0.77 m/s, eases to a stop at 62.8; later sets off again the same way
S9.bx = t => {
  if (t < 61.9) return -0.25 + 0.77 * (61.9 - t);
  if (t < 62.8) { const u = (t - 61.9) / 0.9; return -0.6 + 0.35 * (1 - u) * (1 - u); }
  const s2 = Math.max(0, t - 69.3);
  return -0.6 - (s2 < 0.8 ? 0.77 * s2 * s2 / 1.6 : 0.308 + 0.77 * (s2 - 0.8));
};
S9.bab = t => {
  const x = S9.bx(t);
  const p = babushkaPose({ t, yaw: K(t, [[62.2, -1.05], [62.9, -0.45, E.inOut], [69.2, -0.45], [69.6, -1.1, E.inOut]]) });
  p.phase = TAU * (3 - x) * 300 / 165;
  p.walk = clamp(W8(t, 55, 62.45, 0.15, 0.4) + W8(t, 69.25, 75, 0.4, 0.1));
  p.clutch = W8(t, 62.4, 69.0, 0.5, 0.6);
  p.headYaw = -0.55 * W8(t, 62.6, 64.5, 0.45, 0.5) - 0.25 * W8(t, 64.6, 67.4, 0.3, 0.4) + 0.32 * Math.sin(TAU * 1.25 * (t - 64.75)) * W8(t, 64.75, 67.1, 0.3, 0.4);
  p.headTilt = 0.06 * W8(t, 64.8, 67.4, 0.3, 0.3) - 0.08 * W8(t, 67.9, 69.2, 0.4, 0.4);
  p.brows = W8(t, 63.0, 67.5, 0.4, 0.5);
  p.smile = W8(t, 67.75, 75, 0.8, 0.2);
  p.eyes = blink(t, 11);
  return p;
};
S9.pose = withVel(t => {
  const p = girlPose({ x: 0, y: 0, t, yaw: 0.4 + 2.5 * (t - 60.3), armL: ARM.out, armR: ARM.out, smile: 0.1, wind: 0.3 });
  idle(p, t, 1, 8); p.headPitch = 0.25; p.flare = 0.65;
  return p;
}, () => 0);
S9.cam = t => camKeys(t, [
  [60.3, C10([-1.2, 4.3, 11.5], [-1.75, 4.1, 1], 50, 6.4, 30)], [62.7, C10([-1.25, 4.3, 11.3], [-1.78, 4.1, 1], 50, 5.85, 30), E.inOut],
  [64.45, C10([-1.3, 4.3, 11.2], [-1.8, 4.1, 1], 50, 5.8, 30)], [65.1, C10([-1.35, 4.3, 11.1], [-1.95, 4.15, 1], 49, 9.7, 30), E.inOut],
  [67.4, C10([-1.4, 4.32, 10.9], [-1.95, 4.15, 1], 48, 9.5, 30)], [68.4, C10([-1.0, 4.5, 8.0], [-0.45, 4.42, 5.6], 40, 2.45, 22), E.inOut],
  [71.0, C10([-1.1, 4.55, 7.8], [-0.75, 4.45, 5.6], 40, 2.3, 22), E.inOut],
], 70);
S9.frame = t => {
  const cam = S9.cam(t), cm = makeCamera(cam);
  if (!S9.sim) S9.sim = new GirlSim(S9.pose, S9.t0, S9.t1);
  const gp = S9.pose(t);
  GIRL.paint(() => withPalette(G, SIL, () => { gp.x = 0; gp.y = 0; gp.s = 1; gp.sparkle = 0; drawGirl(gp, S9.sim.at(t)); }));
  paintBabushka(S9.BAB, S9.bab(t));
  const bpos = [S9.bx(t), 3, S9.bz];
  const bills = [
    GIRL.bill(S9.g, { amb: 1.0, rimCol: [2.2, 1.35, 0.7], rimDir: screenDir(cm, S9.g, S9.lamp), rimW: 7, glowCol: [0.35, 0.25, 0.18], glowK: 0.7 }),
    S9.BAB.bill(bpos, { amb: 1.0, rimCol: [1.7, 1.05, 0.55], rimDir: screenDir(cm, bpos, S9.lamp), rimW: 5, glowCol: [0.25, 0.18, 0.12], glowK: 0.5 }),
    ...lampBills(S9.lamps.filter(l => Math.abs(l.p[0] - cam.pos[0]) < 60)),
  ];
  return {
    cam, camPrev: S9.cam(t - SHUT), partAmb: [0.05, 0.055, 0.07], bills,
    env: { time: t, zen: [0.01, 0.014, 0.028], hor: [0.032, 0.037, 0.052], amb: [0.012, 0.015, 0.024], cityAmb: [0.03, 0.035, 0.05],
      fogCol: [0.03, 0.036, 0.055], fogDen: 0.0016, lamps: S9.lamps, halo: 0.0025, wet: 0.7, winFrac: 0.5 },
    fill: (Q, cam) => {
      for (const l of S9.lamps) lampGlow(Q, l.p, 1);
      snowField(Q, t, { n: 6500, center: [-1.5, 5.2, 4.5], size: [12, 8, 12], fall: 0.75, wob: 0.22, col: [0.75, 0.8, 0.9], op: 1, floor: 3.0, seed: 10,
        vortex: { c: S9.g, r2: 1.2, a: 0.8 * (t - 60.3), aPrev: 0.8 * (t - SHUT - 60.3), ytop: 5.0, lift: 0.1, liftPrev: 0.1 } });
    },
    post: { expo: 1.05, bloomK: 0.08, vig: 0.42 },
    overlay: (c, T, k) => smileSub(c, T, k),
  };
};
// "但嘴角是上扬的" written along a smile
function smileSub(c, T, k) {
  const text = '但嘴角是上扬的', t0 = 67.57, t1 = 70.55;
  if (T < t0 || T > t1 + 0.35) return;
  const out = 1 - P(T, t1, t1 + 0.3, E.inOut);
  resetCtx(c); c.font = SUB_FONT; c.textBaseline = 'middle';
  const chars = spaced(c, text, RW / 2, SUB_Y, 6), n = chars.length;
  const bend = P(T, t0 + 0.3, t0 + 1.6, E.inOut);
  chars.forEach(([ch, x, w], i) => {
    const ta = t0 + i * 0.05, a = P(T, ta, ta + 0.38, E.out) * out * k;
    if (a <= 0.003) return;
    const u = (x + w / 2 - RW / 2) / (RW * 0.2), y = SUB_Y + 40 * bend * (1 - u * u) - 20 * bend, ang = -bend * 0.32 * u;
    const bl = (1 - P(T, ta, ta + 0.42, E.out)) * 7 + (1 - out) * 4;
    c.save(); c.translate(x + w / 2, y - 8 * (1 - P(T, ta, ta + 0.5, E.out))); c.rotate(ang);
    c.filter = bl > 0.3 ? `blur(${bl.toFixed(1)}px)` : 'none'; c.globalAlpha = a;
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 14; c.shadowOffsetY = 2;
    c.fillStyle = '#f7efe2'; c.fillText(ch, -w / 2, 0); c.restore();
  });
  c.filter = 'none'; c.globalAlpha = 1;
}

// ---------------------------------------------------------------- 10. nobody here would blame her: the city lights up around her  [70.6, 78.3]
const S10 = shot(70.6, 78.3, {});
S10.g = [0, 3, 1.45];
S10.base = lampRow(-1.9, -10, 5, 16, 4);
S10.lampK = (l, t) => { const k = Math.abs(l.p[0] + 1.9) / 16; return P(t, 72.45 + 0.32 * k, 72.45 + 0.32 * k + 0.45, E.out); };
S10.pose = withVel(t => {
  const p = girlPose({ x: 0, y: 0, t, yaw: 2.4 * (t - 70.6), armL: ARM.out, armR: ARM.out, smile: 0.1, wind: 0.3 });
  idle(p, t, 1, 9); p.headPitch = 0.3; p.flare = 0.7;
  return p;
}, () => 0);
S10.cam = t => camKeys(t, [
  [70.6, C10([1.6, 4.6, -1.8], [-0.3, 4.2, 1.6], 46, 3.9, 10)],
  [73.0, C10([5.5, 8.5, -4.2], [-1.5, 3.9, 1.4], 46, 9.5, 12), E.inOut2],
  [78.3, C10([20, 22, -12], [-12, 3, 2], 44, 30, 16), E.inOut],
], 50);
S10.frame = t => {
  const cam = S10.cam(t), cm = makeCamera(cam);
  if (!S10.sim) S10.sim = new GirlSim(S10.pose, S10.t0, S10.t1);
  const gp = S10.pose(t);
  GIRL.paint(() => withPalette(G, SIL, () => { gp.x = 0; gp.y = 0; gp.s = 1; gp.sparkle = 0; drawGirl(gp, S10.sim.at(t)); }));
  const lamps = S10.base.map(l => ({ p: l.p, i: 4 + 10 * S10.lampK(l, t) }));
  const near = lamps.reduce((a, b) => Math.abs(a.p[0]) < Math.abs(b.p[0]) ? a : b);
  const rise = P(t, 72.6, 77.5, E.inOut);
  return {
    cam, camPrev: S10.cam(t - SHUT), partAmb: [0.05, 0.055, 0.07],
    bills: [GIRL.bill(S10.g, { amb: 1.0, rimCol: [2.4, 1.5, 0.8], rimDir: screenDir(cm, S10.g, [-1.9, LY, LZ]), rimW: 7, glowCol: [0.4, 0.28, 0.2], glowK: 0.8 }),
      ...lampBills(lamps.filter(l => Math.abs(l.p[0] - cam.pos[0]) < 70))],
    env: { time: t, zen: [0.012, 0.017, 0.034], hor: [0.04, 0.045, 0.062], amb: [0.014, 0.017, 0.026], cityAmb: [0.035, 0.04, 0.055],
      fogCol: [0.035, 0.04, 0.06], fogDen: 0.0013, lamps, halo: 0.002 + 0.0015 * rise, wet: 0.7, winFrac: 0.28 + 0.4 * rise, winGain: 2.2 + 1.2 * rise, farLamps: 0.6 + 0.6 * rise },
    fill: (Q, cam) => {
      for (const l of lamps) lampGlow(Q, l.p, 0.3 + 0.7 * (l.i - 4) / 10 + 0.0);
      // each lamp announces itself with a spark as it brightens
      for (const l of S10.base) { const k = S10.lampK(l, t), f = Math.exp(-Math.pow((k - 0.25) / 0.2, 2)) * (k > 0 && k < 1 ? 1 : 0); if (f > 0.02) Q.add(l.p, null, 0.9, 0.3, [2.4, 1.8, 1.1], f, SPR.star, 0, 0, 0); }
      const c = v3.add(cam.pos, v3.mul(cam.f, 6));
      snowField(Q, t, { n: 2200, center: c, size: [10, 10, 10], fall: 0.75, wob: 0.22, col: [0.75, 0.8, 0.9], op: 1, seed: 11 });
      snowField(Q, t, { n: 1400, center: [0, 7, 1], size: [26, 10, 22], fall: 0.75, wob: 0.22, col: [0.75, 0.8, 0.9], op: 0.8, floor: 3.0, seed: 12, r0: 0.006, r1: 0.012,
        vortex: { c: S10.g, r2: 1.5, a: 0.9 * (t - 70.6), aPrev: 0.9 * (t - SHUT - 70.6), ytop: 5.2, lift: 0.1, liftPrev: 0.1 } });
    },
    post: { expo: 1.05, bloomK: 0.085 + 0.02 * rise, vig: 0.42 },
  };
};

// ---------------------------------------------------------------- 11. some beautiful things are worth the wait: one crystal grows  [77.9, 84.6]
const S11 = shot(77.9, 84.6, {});
S11.pos = [0, 0.04, -0.62];
S11.cam = t => {
  const a = 0.18 * Math.sin((t - 77.9) * 0.35), push = P(t, 77.9, 84.6, E.sine);
  return { pos: [0.62 * Math.sin(a) * 0.4, 0.02 * push, -0.62 + 0.62 * Math.cos(a) - 0.08 * push], target: S11.pos, fov: 40, focus: 0.62 - 0.08 * push, aperture: 22, maxCoc: 70, roll: 0.05 * Math.sin((t - 77.9) * 0.3) };
};
S11.grow = t => P(t, 78.0, 81.6, E.out2 || E.out);
S11.frame = t => {
  const cam = S11.cam(t), gr = S11.grow(t), hit = 81.72;
  crystalPaint(gr, 5);
  const ring = t - hit;
  return {
    cam, camPrev: S11.cam(t - SHUT), env: null, partAmb: [0.06, 0.06, 0.08],
    under: (cm) => CRYS.draw(cm, S11.pos, 0.25, { rot: 0.12 * (t - 77.9) + 0.3, tilt: 0.15 * Math.sin((t - 77.9) * 0.5), gain: 1.3 + 2.2 * (1 - Math.exp(-Math.max(0, ring) * 14)) * Math.exp(-Math.max(0, ring) * 1.5),
      sweep: K(t, [[80.6, -1.2], [82.6, 1.4, E.inOut]]), sweepDir: [0.8, 0.6], hue: 0.15 * Math.sin(t * 0.4) }),
    fill: (Q, cam) => {
      // a black night with the city far behind, out of focus
      for (let i = 0; i < 80; i++) {
        const warm = rr(i, 3) < 0.6, x = (rr(i, 0) - 0.5) * 30, y = (rr(i, 1) - 0.5) * 40, z = -12 - rr(i, 2) * 25;
        Q.add([x + 0.3 * Math.sin(t * 0.2 + i), y, z], null, 0.05 + 0.1 * rr(i, 5), 0, warm ? [1.0, 0.55, 0.25] : [0.35, 0.5, 0.9], 0.4 + 0.4 * rr(i, 4), SPR.dot, 0, 0, 0);
      }
      snowField(Q, t, { n: 700, center: [0, 0, -0.9], size: [1.4, 1.6, 1.2], fall: 0.1, wob: 0.04, wind: [0.02, 0], col: [0.8, 0.84, 0.95], op: 0.7, lit: 0, r0: 0.001, r1: 0.0024, seed: 13 });
      // growth sparks along the arms
      for (let i = 0; i < 60; i++) {
        const ts = 78.1 + 3.4 * rr(i, 0), age = t - ts; if (age < 0 || age > 1.2) continue;
        const ang = Math.floor(rr(i, 1) * 6) * TAU / 6 + 0.12 * (t - 77.9) + 0.3, rad = 0.115 * S11.grow(ts) * (0.6 + 0.4 * rr(i, 2));
        const q = v3.add(S11.pos, [Math.cos(ang + Math.PI / 2) * rad, Math.sin(ang + Math.PI / 2) * rad, 0.002]);
        Q.add(q, null, 0.004, rr(i, 3) * 3, [2.2, 2.4, 2.8], Math.exp(-age * 3), SPR.star, 0, 0, 0);
      }
      // a prayer heard: a ring of light and a burst of sparkles
      if (ring > 0 && ring < 2.6) {
        const R = 0.05 + 0.5 * (1 - Math.exp(-ring * 1.8));
        const R0 = 0.04 + 0.32 * (1 - Math.exp(-ring * 2.0)), R1 = 0.04 + 0.32 * (1 - Math.exp(-(ring - SHUT) * 2.0)), rot = 0.12 * (t - 77.9) + 0.3;
        for (let i = 0; i < 300; i++) {
          const a = i / 300 * TAU, wob = 1 + 0.015 * Math.sin(a * 6 + rot);
          const q = v3.add(S11.pos, [Math.cos(a) * R0 * wob, Math.sin(a) * R0 * wob, 0]), qp = v3.add(S11.pos, [Math.cos(a) * R1 * wob, Math.sin(a) * R1 * wob, 0]);
          Q.add(q, qp, 0.0012, 0, [1.6, 1.8, 2.4], Math.exp(-ring * 2.2), SPR.dot, 0.5, 0, 0);
        }
        for (let i = 0; i < 160; i++) {
          const a = rr(i, 0) * TAU, sp = 0.15 + 0.35 * rr(i, 1), r = sp * (1 - Math.exp(-ring * 2.2)) / 2.2 * 2, rp = sp * (1 - Math.exp(-(ring - SHUT) * 2.2)) / 2.2 * 2;
          const dz = (rr(i, 2) - 0.5) * 0.3;
          const q = v3.add(S11.pos, [Math.cos(a) * r, Math.sin(a) * r - 0.02 * ring * ring, dz * r]), qp = v3.add(S11.pos, [Math.cos(a) * rp, Math.sin(a) * rp - 0.02 * (ring - SHUT) ** 2, dz * rp]);
          Q.add(q, qp, 0.0016, 0, [2.2, 2.3, 2.8], Math.exp(-ring * 1.3), SPR.dot, 0.3, 0, 0.6 * Math.sin(ring * 20 + i));
        }
      }
    },
    post: { expo: 1.0, bloomK: 0.1, vig: 0.5, flash: 0.05 * Math.exp(-Math.pow((t - hit - 0.05) / 0.12, 2)) },
  };
};

// ---------------------------------------------------------------- 12. the world answers: the clouds part, light comes through  [84.4, 96.2]
const S12 = shot(84.4, 96.2, {});
S12.g = [-120, 3, 1.45];
S12.lamps = lampRow(-121.9, -1, 1, 16, 8);
S12.sun = v3.norm([-0.1, 0.075, -1]);
S12.pose = withVel(t => {
  const p = girlPose({ x: 0, y: 0, t, yaw: Math.PI - 0.15 + 0.1 * Math.sin(t * 0.5), armL: ARM.rest, armR: ARM.rest, smile: 0.1, wind: 0.35 });
  idle(p, t, 1, 12);
  put(p, { headPitch: 0.25 }, W8(t, 86, 99, 1.5, 0.5));
  put(p, { armL: ARM.open, armR: ARM.open, headPitch: 0.45 }, W8(t, 92.0, 99, 1.1, 0.5));
  return p;
}, () => 0);
S12.cam = t => camKeys(t, [
  [84.4, C10([-119.1, 3.95, 5.9], [-125.2, 5.6, -40], 48, 4.6, 10)],
  [90.0, C10([-119.25, 4.0, 5.5], [-125.3, 6.2, -40], 48, 4.2, 10), E.inOut],
  [96.2, C10([-119.4, 4.15, 5.0], [-125.4, 7.2, -40], 48, 3.7, 10), E.inOut],
], 60);
S12.frame = t => {
  const cam = S12.cam(t), cm = makeCamera(cam);
  if (!S12.sim) S12.sim = new GirlSim(S12.pose, S12.t0, S12.t1);
  const gp = S12.pose(t);
  GIRL.paint(() => withPalette(G, SIL, () => { gp.x = 0; gp.y = 0; gp.s = 1; gp.sparkle = 0; drawGirl(gp, S12.sim.at(t)); }));
  const op = P(t, 85.0, 92.4, E.inOut), gold = P(t, 88.4, 93.2, E.inOut);
  const m = (a, b) => a.map((v, i) => lerp(v, b[i], op));
  const sunP = cm.project(v3.add(cam.pos, v3.mul(S12.sun, 4000)));
  const sunUV = [sunP[0] / RW, 1 - sunP[1] / RH];
  const sunCol = [2.2 * op, 1.3 * op, 0.62 * op];
  return {
    cam, camPrev: S12.cam(t - SHUT), partAmb: m([0.05, 0.055, 0.07], [0.3, 0.2, 0.12]),
    bills: [GIRL.bill(S12.g, { amb: 1.0, rimCol: [3.6 * gold + 0.6, 2.2 * gold + 0.4, 1.0 * gold + 0.25], rimDir: screenDir(cm, S12.g, v3.add(S12.g, v3.mul(S12.sun, 50))), rimW: 8, glowCol: [0.6, 0.38, 0.2], glowK: 0.9 }),
      ...lampBills(S12.lamps)],
    env: { time: t, zen: m([0.012, 0.016, 0.03], [0.035, 0.045, 0.08]), hor: m([0.035, 0.04, 0.055], [0.2, 0.12, 0.065]), amb: m([0.014, 0.016, 0.024], [0.06, 0.045, 0.04]),
      cityAmb: m([0.03, 0.035, 0.05], [0.1, 0.07, 0.05]), fogCol: m([0.035, 0.04, 0.058], [0.13, 0.085, 0.05]), fogDen: 0.0016,
      sunDir: S12.sun, sunCol, sunSize: 0.0005, cloudCov: lerp(0.46, 0.4, op), cloudSoft: 0.22, cloudH: 1500, cloudDk: m([0.02, 0.024, 0.036], [0.05, 0.04, 0.045]), cloudLt: m([0.05, 0.055, 0.075], [0.75, 0.45, 0.24]),
      cloudOff: [0.02 * t, 0.004 * t], hole: [0.35 * op, 0.32], lamps: S12.lamps, lampCol: [1, 0.62, 0.3], halo: 0.0015 * (1 - op), wet: 0.75, winFrac: 0.45 * (1 - 0.6 * op), flood: 0.1 + 0.2 * op, gold: 0.3 + 1.2 * op, wave: 0.6 },
    fill: (Q, cam) => {
      for (const l of S12.lamps) lampGlow(Q, l.p, 1 - 0.7 * op);
      const sc = [lerp(0.75, 1.5, gold), lerp(0.8, 1.05, gold), lerp(0.9, 0.6, gold)];
      snowField(Q, t, { n: 6000, center: v3.add(cam.pos, v3.mul(cam.f, 6)), size: [12, 9, 12], fall: 0.6, wob: 0.22, col: sc, op: 1, lit: 0.6, floor: 3.0, seed: 14 });
    },
    post: { expo: 1.05, bloomK: 0.08 + 0.03 * op, vig: 0.4, rayK: 0.7 * op, sun: sunUV, rayThresh: 2.2, rayLen: 0.9, rayCol: [1, 0.78, 0.5],
      tintH: [1.06 + 0.06 * gold, 1.0, 0.92 - 0.08 * gold], sat: 1 + 0.08 * gold },
  };
};

// ---------------------------------------------------------------- 13. "even if it was only a snowfall"  [95.6, 102.66]
const S13 = shot(95.6, TIMING.total + 0.5, {});
S13.init = () => {
  S13.pt = new ParticleText(['哪怕只是一场雪'], { center: [0, 0.32, -6], size: 0.3, px: 150, step: 2.3, weight: 600 });
  S13.xw = Math.max(...S13.pt.pts[0].map(q => Math.abs(q[0])));
  SUB_SKIP.add('哪怕只是一场雪');
};
S13.cam = t => ({ pos: [0, 0.32, -0.25 * P(t, 95.6, 102.6, E.sine)], target: [0, 0.32, -6], fov: 42, focus: 5.95 - 0.25 * P(t, 95.6, 102.6, E.sine), aperture: 10, maxCoc: 50, roll: 0 });
S13.frame = t => ({
  cam: S13.cam(t), camPrev: S13.cam(t - SHUT), env: null, partAmb: [0.06, 0.06, 0.08],
  fill: (Q, cam) => {
    for (let i = 0; i < 60; i++) {
      const warm = rr(i + 300, 3) < 0.65, x = (rr(i + 300, 0) - 0.5) * 40, y = (rr(i + 300, 1) - 0.5) * 40 + 0.1 * t, z = -25 - rr(i + 300, 2) * 30;
      Q.add([x, y, z], null, 0.08 + 0.1 * rr(i + 300, 5), 0, warm ? [1.0, 0.6, 0.3] : [0.4, 0.55, 0.9], 0.35 + 0.35 * rr(i + 300, 4), SPR.dot, 0, 0, 0);
    }
    snowField(Q, t, { n: 1800, center: [0, 0, -6], size: [10, 12, 10], fall: 0.4, wob: 0.2, col: [0.75, 0.8, 0.95], op: 0.6, lit: 0, r0: 0.004, r1: 0.01, seed: 15 });
    const A = S13.pt.pts[0];
    for (let i = 0; i < A.length; i++) {
      const q = A[i], x01 = q[0] / S13.xw * 0.5 + 0.5, tgt = S13.pt.wp(q);
      // gathered out of the falling snow, held, then let go upward like breath
      const at = tt => {
        const s0 = [tgt[0] * 0.3 + (rr(i, 0) - 0.5) * 7, tgt[1] + 1.5 + (rr(i, 1) - 0.3) * 6 - 0.45 * (tt - 95.6), tgt[2] - 0.5 - rr(i, 2) * 5];
        const ta = 95.95 + 0.9 * x01 + 0.35 * rr(i, 3), ka = E.out(clamp((tt - ta) / 1.25));
        let p = v3.lerp(s0, tgt, ka);
        const sw = Math.sin(Math.PI * ka) * (1 - ka); p[0] += sw * (rr(i, 5) - 0.5) * 1.5;
        const td = 100.0 + 1.0 * x01 + 0.4 * rr(i, 4), u = Math.max(0, tt - td);
        p = v3.add(p, [0.15 * Math.sin(u * 2 + i) * u + 0.2 * u, 0.35 * u * u + 0.1 * u, 0.4 * u * (rr(i, 6) - 0.3)]);
        return [p, ka, u];
      };
      const [p, ka, u] = at(t), [pp] = at(t - SHUT);
      const op = lerp(0.35, 1, ka) * Math.exp(-u * 1.1) * (t > 95.95 ? 1 : 0);
      if (op < 0.01) continue;
      const shimmer = 0.25 * Math.sin(t * 4 + i * 1.3) * ka;
      Q.add(p, pp, 0.0058, 0, [2.3, 2.15, 1.95], op, SPR.dot, 0.3, 0, shimmer);
      if (i % 37 === 0 && ka > 0.95) Q.add(p, null, 0.04, t * 0.2 + i, [1.6, 1.6, 1.8], op * Math.max(0, Math.sin(t * 1.7 + i)) ** 6, SPR.star, 0, 0, 0);
    }
  },
  post: { expo: 1.0, bloomK: 0.09, vig: 0.5 },
  overlay: (c, T, k) => {
    const a = k * P(T, 98.4, 99.4) * (1 - P(T, 100.4, 101.4, E.inOut));
    if (a > 0) hudText(c, '圣彼得堡  ·  初雪', RW / 2, 1150, 34, a * 0.85, { align: 'center', sp: 6, weight: 300 });
  },
});

// ---------------------------------------------------------------- set-up
let GIRL, LAMPPOST;
window.initShots = async () => {
  GIRL = new Figure(1000, 1000, 500, 950, GIRL_PPM);
  LAMPPOST = makeLampPost();
  CRYS.init();
  for (const s of SHOTS) if (s.init) s.init();
};
