// The film: nine shots, each a pure function of time. Cameras glide on eased keyframes, the girl's
// body is layered from eased "acts" on top of breathing and blinking, hair and scarf come from the rope sim.
'use strict';

// ---------------------------------------------------------------- pose toolkit
const ARM = {
  rest: { a: 16, d: 138, b: 6, bend: 1 },
  hug: { a: -64, d: 80, b: 46, bend: 0.8 },
  pray: { a: -50, d: 50, b: 45, bend: 0.6 },
  cheeks: { a: -4, d: -40, b: 40, bend: 0.5 },
  out: { a: 150, d: 24, b: 0, bend: 0.2 },
  up: { a: 92, d: -170, b: 14, bend: 0.25 },
  rub: { a: -44, d: 84, b: 54, bend: 0.7 },
  offer: { a: 26, d: 100, b: 100, bend: 0.45 },
  hold: { a: -14, d: 116, b: 96, bend: 0.5 },
  rail: { a: -10, d: 86, b: 44, bend: 0.6 },
  open: { a: 118, d: -70, b: 24, bend: 0.3 },
};
// weight of an act: eases in over [a, a+fi], out over [b, b+fo]
const W8 = (t, a, b, fi = 0.35, fo = 0.35, ez = E.inOut) => P(t, a, a + fi, ez) * (1 - P(t, b, b + fo, ez));
function put(p, ov, w) { // blend overrides into a pose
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
  const per = 3.1, k = Math.floor(t / per);
  let c = 0;
  for (const kk of [k - 1, k]) {
    const tb = kk * per + 0.3 + hash(kk, seed, 77) * 2.2, d = Math.abs(t - tb);
    c = Math.max(c, d < 0.05 ? 1 : d < 0.13 ? 1 - (d - 0.05) / 0.08 : 0);
  }
  return 1 - c;
}
function idle(p, t, amp = 1, seed = 0) {
  p.bob += 2.4 * Math.sin(TAU * t / 3.4 + seed) * amp;
  p.headTilt += 0.035 * Math.sin(TAU * t / 5.3 + 1 + seed) * amp;
  p.look = [p.look[0] + 0.2 * noise1(t * 0.5, 3 + seed) * amp, p.look[1] + 0.1 * noise1(t * 0.4, 8 + seed) * amp];
  p.sway += 0.2 * Math.sin(TAU * t / 4.1 + seed);
  p.eyes *= blink(t, seed);
  return p;
}
function walk(p, phase, amt) {
  if (amt <= 0.001) return p;
  for (const [key, ak, sd] of [['legL', 'armL', -1], ['legR', 'armR', 1]]) {
    const ph = phase + (sd > 0 ? Math.PI : 0), s = Math.sin(ph);
    p[key] = Object.assign({}, p[key], { b: lerp(p[key].b, 36 * s, amt), lift: lerp(p[key].lift || 0, Math.max(0, Math.cos(ph)) * 24, amt) });
    p[ak] = Object.assign({}, p[ak], { b: lerp(p[ak].b, -30 * s, amt), a: p[ak].a + 4 * amt });
  }
  p.bob += amt * 5 * (0.5 - 0.5 * Math.cos(2 * phase));
  p.headTilt += amt * 0.03 * Math.sin(phase);
  return p;
}
// normalised integral of a velocity profile (for spins that must end facing a chosen way)
class Profile {
  constructor(v, t0, t1) {
    this.t0 = t0; this.t1 = t1; this.hz = 200;
    const n = Math.ceil((t1 - t0) * this.hz) + 2;
    this.c = new Float64Array(n);
    for (let i = 1; i < n; i++) this.c[i] = this.c[i - 1] + v(t0 + (i - 0.5) / this.hz) / this.hz;
    this.total = this.c[n - 1];
  }
  at(t) {
    const f = clamp((t - this.t0) * this.hz, 0, this.c.length - 1.001), i = Math.floor(f);
    return lerp(this.c[i], this.c[i + 1], f - i) / this.total;
  }
}
const withVel = (core, xf) => t => { const p = core(t); p.vx = (xf(t + 0.004) - xf(t - 0.004)) / 0.008 / (p.s || 1); return p; };
// world position of a point given in head space (head centre at origin)
function headPoint(p, hx, hy) {
  const c = Math.cos(p.headTilt), s = Math.sin(p.headTilt);
  const lx = c * hx - s * (hy - (HEAD_H - 404)), ly = s * hx + c * (hy - (HEAD_H - 404)) - 404 - p.bob;
  return [p.x + p.s * lx, p.y + p.s * ly];
}
const mouthPos = p => headPoint(p, HEAD_R * 0.98 * Math.sin(p.yaw + p.headYaw), 40 - p.headPitch * 13);
const eyePos = (p, sd) => headPoint(p, HEAD_R * 0.95 * Math.sin(sd * 0.38 + p.yaw + p.headYaw) + p.look[0] * 3, 6 - p.headPitch * 16 + p.look[1] * 2);
const toWorld = (p, q) => [p.x + p.s * q[0], p.y + p.s * q[1]];
function girlFrom(sc, t) {
  if (!sc.sim) sc.sim = new GirlSim(sc.pose, sc.t0, sc.t1);
  const p = sc.pose(t);
  const arms = drawGirl(p, sc.sim.at(t));
  return { p, arms };
}
const cam = (x, y, z) => ({ x, y, z });
function camK(t, ks) { const v = K(t, ks.map(([tt, c, ez]) => [tt, [c.x, c.y, c.z], ez])); return { x: v[0], y: v[1], z: v[2] }; }
// camera that puts world point (wx, wy) of a layer with parallax f at screen (sx, sy) with zoom z
function camAt(wx, wy, sx, sy, z, f = 1) {
  const zl = 1 + (z - 1) * f;
  return { x: (wx - (sx - W / 2) / zl) / f, y: (wy + 300 - (sy - H / 2) / zl) / fyOf(f) - 300, z };
}
function breaths(p, t, times, s = 1) {
  const [mx, my] = mouthPos(p), dir = Math.sin(p.yaw + p.headYaw) >= -0.05 ? 1 : -1;
  for (const tb of times) drawBreath(mx, my, t - tb, dir, s * p.s);
}

// ---------------------------------------------------------------- A: the embankment, cold, then rain  [0, 13.3]
const A = { t0: 0, t1: 13.3 };
A.x = t => K(t, [[0.6, -640], [3.55, -70, E.sine]]);
A.pose = withVel(t => {
  const x = A.x(t);
  const p = girlPose({ x, y: GROUND, t, yaw: K(t, [[0, 1.15], [3.25, 1.15], [4.15, 0.12, E.outBack]]), smile: 0.45, blush: 0.55, wind: 0.35 });
  walk(p, TAU * (x + 640) / 150, W8(t, 0.5, 3.2, 0.3, 0.5));
  idle(p, t, 1, 0);
  put(p, { happy: 1, smile: 1, headTilt: 0.13, mouthOpen: 0.35, blush: 0.8 }, W8(t, 3.85, 5.5, 0.3, 0.45));
  p.bob -= 7 * Math.sin(Math.PI * clamp((t - 3.5) / 0.45)); // settles into the stop
  const cold = W8(t, 6.5, 9.5, 0.45, 0.5);
  put(p, { armL: ARM.hug, armR: ARM.hug, browSad: 0.7, smile: 0, mouthO: 0.25, headTilt: -0.05, bob: p.bob - 5 }, cold);
  const ru = Math.sin(t * 13);
  put(p, { armL: Object.assign({}, ARM.rub, { d: 84 + 11 * ru }), armR: Object.assign({}, ARM.rub, { d: 84 - 11 * ru }) }, W8(t, 7.35, 9.3, 0.4, 0.45));
  p.x += 1.5 * Math.sin(t * 58) * cold;
  put(p, { headPitch: 0.55, look: [0.2, -1], eyes: 1.12, mouthO: 0, smile: 0.2, browSad: 0 }, W8(t, 9.75, 10.8, 0.4, 0.35));
  put(p, { armR: ARM.offer }, W8(t, 10.05, 12.3, 0.5, 0.6));
  put(p, { browSad: 1, smile: -0.45, headPitch: -0.12, look: [0.4, 0.6], bob: p.bob - 8, headTilt: -0.1, mouthO: 0 }, W8(t, 10.95, 14, 0.4, 0.5));
  put(p, { headYaw: 0.18 * Math.sin((t - 11.4) * 9) }, W8(t, 11.4, 12.0, 0.15, 0.3)); // a small disappointed shake
  return p;
}, t => A.x(t));
A.cam = t => camK(t, [[0, cam(-300, -1500, 1)], [3.6, cam(-60, -330, 1), E.inOut], [6.4, cam(-45, -335, 1.02)], [12.9, cam(-70, -290, 1.5), E.inOut2]]);
A.fall = null;
A.draw = t => {
  const c = A.cam(t), r = P(t, 9.0, 11.0);
  const env = { M: moodMix([['overcast', 1 - r], ['rain', r + 0.001]]), rain: P(t, 9.3, 10.8) * 0.8, wet: P(t, 9.6, 12.5), lamps: 0 };
  const rainAmt = P(t, 9.2, 10.6) * 0.7;
  if (!A.fall) A.fall = new Fall(() => 0, A.t0, A.t1);
  drawEmbankment(c, t, env);
  const po = { amount: rainAmt, fall: A.fall, wind: 60 };
  drawPrecip(c, t, Object.assign({}, po, { maxD: 1 }));
  layer(c, 1);
  const { p, arms } = girlFrom(A, t);
  breaths(p, t, [6.9, 8.2, 9.4, 11.75]);
  // one fat raindrop lands on her mitten
  const m = toWorld(p, arms[1].mitten || [0, 0]);
  const k = clamp((t - 10.56) / 0.3);
  if (t > 10.4 && t < 10.86) {
    ctx.strokeStyle = 'rgba(235,242,250,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    const y = lerp(m[1] - 700, m[1] - 18, E.in2(k));
    ctx.beginPath(); ctx.moveTo(m[0] + 2, y - 46); ctx.lineTo(m[0], y); ctx.stroke();
  }
  if (t >= 10.86 && t < 11.5) {
    const a = t - 10.86;
    for (let i = 0; i < 7; i++) {
      const an = -Math.PI * (0.15 + 0.7 * i / 6), v = 160 + 60 * hash(i, 3);
      circle(m[0] + Math.cos(an) * v * a, m[1] - 18 + Math.sin(an) * v * a + 900 * a * a, 3.4 * (1 - a / 0.64), 'rgba(235,242,250,0.9)');
    }
    ring(m[0], m[1] - 16, a * 2, 34, 0.8, 0.4);
  }
  drawPrecip(c, t, Object.assign({}, po, { minD: 1 }));
  drawLensRain(t, P(t, 11.9, 13.2, E.inOut));
};

// ---------------------------------------------------------------- B: the room, days and nights of waiting  [12.6, 16.5]
const B = { t0: 12.6, t1: 16.5 };
B.pose = t => {
  const p = girlPose({ x: 0, y: 0, s: 1, t, yaw: Math.PI, armL: ARM.pray, armR: ARM.pray, wind: 0 });
  idle(p, t, 0.6, 2);
  p.headTilt = 0.03 * Math.sin(t * 2.1);
  p.bob += 3 * Math.sin(t * 4.2) * W8(t, 13.2, 15.2, 0.3, 0.3); // small nods while she prays
  return p;
};
B.draw = t => {
  const zIn = K(t, [[12.6, 1.0], [15.7, 1.06, E.inOut2], [16.5, 3.4, E.in]]);
  const night = drawRoomZ(t, zIn);
  // the girl from behind, big in the foreground
  ctx.setTransform(zIn, 0, 0, zIn, (W / 2) * (1 - zIn), 770 * (1 - zIn));
  if (!B.sim) B.sim = new GirlSim(B.pose, B.t0, B.t1);
  const p = B.pose(t);
  ctx.save(); ctx.translate(560, 2330); ctx.scale(2.3, 2.3);
  drawGirl(p, B.sim.at(t));
  ctx.restore();
  // a warm lamp glow on her at night
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = rgrad(160, 1700, 900, [[0, '#ffcf8a', 0.35 * night], [1, '#ffcf8a', 0]]);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
};
function drawRoomZ(t, z) {
  const dayPhase = 0.06 + 2 * P(t, 13.15, 15.75, E.inOut); // 0 = noon: two whole days go by
  const cal = 12 + 3 * P(t, 13.3, 15.6, E.lin);
  // drawRoom draws in screen space; zoom it around the window centre with a pre-transform
  const saved = ctx.setTransform.bind(ctx);
  ctx.setTransform = (a, b, c, d, e, f) => saved(a * z, b, c, d * z, e * z + (W / 2) * (1 - z), f * z + 770 * (1 - z));
  const night = drawRoom(t, dayPhase % 1, cal, 1);
  ctx.setTransform = saved;
  return night;
}

// ---------------------------------------------------------------- C: rain turns to snow, she spins  [15.9, 35.9]
const C = { t0: 15.9, t1: 35.9 };
C.morph = t => P(t, 19.5, 22.7, E.inOut);
C.spin = new Profile(t => P(t, 27.0, 28.3, E.sine) * (1 - P(t, 31.9, 33.4, E.sine)), 26.5, 34);
C.yaw0 = -0.35;
C.yaw = t => {
  const N = 4, total = TAU * N + (0.12 - C.yaw0);
  const spin = C.yaw0 + total * C.spin.at(t);
  return spin + K(t, [[33.8, 0], [34.6, Math.PI - 0.12 - 0.15, E.inOut]]); // then she turns to the river
};
C.omega = t => (C.yaw(t + 0.01) - C.yaw(t - 0.01)) / 0.02;
C.hop = t => { const k = (t - 26.35) / 0.46; return k > 0 && k < 1 ? 70 * Math.sin(Math.PI * k) : 0; };
C.pose = t => {
  const yaw = C.yaw(t), om = Math.abs(C.omega(t));
  const p = girlPose({ x: 0, y: GROUND - C.hop(t), t, yaw, smile: 0.1, blush: 0.6, wind: 0.3, armL: ARM.hug, armR: ARM.hug, browSad: 0.5 });
  idle(p, t, 1, 4);
  put(p, { headPitch: 0.6, look: [0, -1], browSad: 0, mouthO: 0.2, eyes: 1.1 }, W8(t, 18.0, 24.9, 0.6, 0.3));
  put(p, { sparkle: 1, eyes: 1.25, brow: 0.6, armL: ARM.rest, armR: ARM.rest }, W8(t, 23.2, 25.0, 0.6, 0.4));
  // gasp: hands fly to her cheeks
  put(p, { armL: ARM.cheeks, armR: ARM.cheeks }, W8(t, 25.05, 26.1, 0.3, 0.3, E.outBack));
  put(p, { mouthO: 1, eyes: 1.25, brow: 1, sparkle: 1, headPitch: 0.35, look: [0, -0.6], browSad: 0 }, W8(t, 25.05, 26.2, 0.2, 0.35));
  // hop: crouch, stretch in the air, squash on landing
  p.squash += -0.09 * W8(t, 26.12, 26.3, 0.12, 0.08) + 0.07 * W8(t, 26.38, 26.7, 0.06, 0.1) - 0.1 * W8(t, 26.8, 26.86, 0.05, 0.16);
  put(p, { armL: ARM.out, armR: ARM.out }, W8(t, 26.3, 26.75, 0.15, 0.2));
  // spin
  const sp = W8(t, 26.9, 32.8, 0.5, 1.0);
  put(p, { armL: ARM.out, armR: ARM.out, happy: 1, mouthOpen: 0.5, smile: 1, headPitch: 0.2, browSad: 0, blush: 0.9 }, sp);
  put(p, { armL: ARM.up, armR: ARM.up, headPitch: 0.45 }, W8(t, 29.2, 31.6, 0.6, 0.7));
  p.flare = clamp(om / 7) * 0.95;
  p.headYaw += -0.25 * clamp(om / 7) * Math.sign(C.omega(t)); // the head lags the spin
  // dizzy wobble
  const dz = W8(t, 32.9, 34.6, 0.3, 0.6);
  p.lean += 0.07 * Math.sin((t - 32.9) * 7) * dz;
  p.headTilt += 0.12 * Math.sin((t - 32.9) * 7 + 1) * dz;
  put(p, { happy: 1, mouthOpen: 0.35, smile: 1 }, dz);
  // that moment: turn to the river, hands on the parapet
  put(p, { armL: ARM.rail, armR: ARM.rail, happy: 0, mouthOpen: 0, smile: 0.4 }, W8(t, 34.1, 40, 0.6, 0.1));
  return p;
};
C.pose = withVel(C.pose, () => 0);
C.cam = t => camK(t, [
  [15.9, cam(30, -300, 1.32)], [17.9, cam(0, -305, 1.38)],
  [19.9, cam(-40, -1480, 1.0), E.inOut], [21.9, cam(-60, -1460, 1.0)],
  [24.0, cam(0, -300, 1.4), E.inOut], [26.9, cam(0, -305, 1.42)],
  [33.0, cam(260, -330, 1.12), E.inOut2], [34.0, cam(250, -335, 1.12)],
  [35.9, cam(40, -560, 2.3), E.inOut],
]);
C.draw = t => {
  const c = C.cam(t), m = C.morph(t);
  const env = { M: moodMix([['rain', 1 - m + 0.001], ['snow', m]]), rain: (1 - m) * 0.8, wet: 1, snowCover: P(t, 24, 33) * 0.7 };
  if (!C.fall) C.fall = new Fall(C.morph, C.t0, C.t1);
  drawEmbankment(c, t, env);
  layer(c, 1);
  const pScr = toScreen(c, 0, GROUND - 260);
  const swirl = { cx: pScr[0], cy: pScr[1], ang: 0.55 * (C.yaw(t) - C.yaw0) * (1 - P(t, 33.2, 35.5)), R: 520 * c.z };
  const po = { amount: lerp(0.7, 0.62, m), fall: C.fall, wind: lerp(60, 26, m), swirl };
  drawPrecip(c, t, Object.assign({}, po, { maxD: 1 }));
  layer(c, 1);
  const { p } = girlFrom(C, t);
  breaths(p, t, [16.6, 18.0, 33.9]);
  drawPrecip(c, t, Object.assign({}, po, { minD: 1 }));
};

// ---------------------------------------------------------------- D: the Neva up close  [35.2, 44.8]
const D = { t0: 35.2, t1: 44.8 };
D.flakes = [];
for (let i = 0; i < 46; i++) D.flakes.push({ tl: 35.7 + hash(i, 61) * 8.8, x: 80 + hash(i, 62) * 900, y: 480 + hash(i, 63) * 1250, r: 9 + 9 * hash(i, 64), dx: (hash(i, 65) - 0.5) * 240 });
[[38.95, 400, 930], [39.45, 680, 1150], [39.95, 520, 1330], [40.4, 300, 1180]].forEach(([tl, x, y]) => D.flakes.push({ tl, x, y, r: 22, dx: 60 }));
D.draw = t => {
  const M = moodMix([['snow', 1]]);
  const z = K(t, [[35.2, 1.12], [44.8, 1.0, E.inOut2]]);
  const glow = bump(t, 35.4, 38.6, 0.8, 1.2);
  const saved = ctx.setTransform.bind(ctx);
  ctx.setTransform = (a, b, cc, d, e, f) => saved(a * z, b, cc, d * z, e * z + (W / 2) * (1 - z), f * z + (H / 2) * (1 - z));
  drawWaterClose(t, M, t * 34);
  ctx.setTransform = saved;
  // lead-grey light sliding across the surface
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'screen';
  const gx = lerp(-300, 1400, P(t, 35.0, 39.5, E.inOut));
  const g = ctx.createLinearGradient(gx - 500, 0, gx + 500, H);
  g.addColorStop(0, 'rgba(200,210,222,0)'); g.addColorStop(0.5, rgba('#d9e0ea', 0.35 * glow + 0.05)); g.addColorStop(1, 'rgba(200,210,222,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  // flakes fall onto the water and vanish into rings
  for (const f of D.flakes) {
    const pre = f.tl - t;
    if (pre > 2.3 || t - f.tl > 1.7) continue;
    if (pre > 0) {
      const k = 1 - pre / 2.3, sc = lerp(2.6, 1, E.in2(k));
      const x = f.x + f.dx * (1 - k) + 18 * Math.sin(t * 2 + f.x), y = f.y - 760 * (1 - E.in2(k)) * 0.9;
      blob(SNOW_SPR(), x, y, f.r * sc, clamp(k * 3) * 0.95);
    } else {
      const a = -pre;
      blob(SNOW_SPR(), f.x, f.y, f.r * (1 - clamp(a / 0.25)), 1 - clamp(a / 0.25));
      ring(f.x, f.y, a, f.r * 5, 0.55);
      ring(f.x, f.y, a - 0.25, f.r * 3.4, 0.35);
    }
  }
  // the one crystal that sinks like an unfinished sentence
  const tl = 42.0;
  if (t > 40.3) {
    let x, y, r, a, rot = (t - 40.3) * 0.5;
    if (t < tl) { const k = E.inOut2(clamp((t - 40.3) / (tl - 40.3))); x = 540 + 70 * Math.sin(t * 1.6); y = lerp(-150, 1000, k); r = lerp(150, 92, k); a = 1; }
    else { const k = E.out2(clamp((t - tl) / 2.6)); x = 540 + 70 * Math.sin(tl * 1.6) + 12 * Math.sin(t * 2.3); y = 1000 + 150 * k; r = 92 * (1 - 0.45 * k); a = 1 - k; }
    if (t >= tl) { ring(540 + 70 * Math.sin(tl * 1.6), 1000, t - tl, 260, 0.7); ring(540 + 70 * Math.sin(tl * 1.6), 1000, t - tl - 0.35, 180, 0.5); }
    ctx.globalAlpha = 1;
    if (t >= tl) { // under the surface: dimmer and bluer
      ctx.globalAlpha = 1;
      drawCrystal(x, y, r, rot, a * 0.85, 0.9 * a);
      ctx.fillStyle = rgba('#3a5a80', 0.35 * E.out(clamp((t - tl) / 0.5)) * a);
      ctx.beginPath(); ctx.arc(x, y, r * 1.1, 0, TAU); ctx.fill();
    } else drawCrystal(x, y, r, rot, a, 0.7);
  }
  drawPrecip(cam(0, 0, 1), t, { amount: 0.35, wind: 14, minD: 1.2, sizeK: 1.4 });
};

// ---------------------------------------------------------------- E: her face, then down to her boots  [44.3, 60.8]
const E1 = { t0: 44.3, t1: 60.8 };
E1.pose = withVel(t => {
  const p = girlPose({ x: 0, y: GROUND, t, yaw: 0.14, smile: 0.35, blush: 0.65, wind: 0.25, armL: ARM.rest, armR: ARM.rest });
  idle(p, t, 0.8, 6);
  p.look = [p.look[0] - 0.4, p.look[1]];
  const cold = W8(t, 45.9, 47.2, 0.3, 0.5);
  p.x += 1.2 * Math.sin(t * 58) * cold;
  put(p, { browSad: 0.5, smile: 0.1, mouthO: 0.2 }, cold);
  // a slow blink as the flakes on her lashes melt
  put(p, { eyes: 0 }, W8(t, 48.15, 48.55, 0.25, 0.3));
  p.drops = P(t, 47.6, 49.0, E.inOut);
  p.nose = P(t, 49.5, 50.6, E.inOut);
  put(p, { look: [0, 0.7], eyes: 0.8, mouthO: 0.15, smile: 0 }, W8(t, 49.6, 50.5, 0.3, 0.3));
  put(p, { happy: 1, mouthOpen: 0.4, smile: 1, headTilt: 0.12, blush: 1 }, W8(t, 50.6, 51.9, 0.25, 0.5));
  p.bob += 3 * Math.sin((t - 50.6) * 16) * W8(t, 50.6, 51.6, 0.1, 0.3); // giggle
  // boots: a happy tap
  const tap = W8(t, 57.4, 58.4, 0.05, 0.1);
  p.legR = Object.assign({}, p.legR, { lift: 16 * Math.max(0, Math.sin(TAU * (t - 57.4) / 0.42)) * tap });
  p.sway += 0.5 * Math.sin(t * 3) * W8(t, 56.8, 60, 0.5, 0.5);
  return p;
}, () => 0);
E1.cam = t => camK(t, [[44.3, cam(4, -369, 3.9)], [51.9, cam(6, -373, 4.4), E.inOut2], [53.9, cam(0, 35, 2.9), E.inOut], [60.8, cam(-6, 37, 3.15), E.inOut2]]);
E1.spots = [];
for (let i = 0; i < 40; i++) {
  const wx = (hash(i, 71) - 0.5) * 900, wy = GROUND - 50 + hash(i, 72) * 380;
  if (Math.abs(wx) < 90 && Math.abs(wy - GROUND) < 40) continue;
  E1.spots.push({ tl: 52.7 + Math.pow(hash(i, 73), 1.3) * 7, wx, wy, R: 14 + 22 * hash(i, 74) });
}
E1.lash = [[-1, 47.15], [1, 47.45], [-1, 47.8], [1, 48.05]];
E1.draw = t => {
  const c = E1.cam(t);
  const env = { M: moodMix([['snow', 1]]), wet: 0.6, snowCover: 0.6 };
  drawEmbankmentDOF(c, t, env, 1 / 8);
  // melt spots on the stone
  const pv = (wx, wy, h = 0) => { const f = paveF(wy), [sx, sy] = paveScreen(c, wx, wy - h); return [sx, sy, (1 + (c.z - 1) * f) * Math.pow(f, 1.2)]; };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const s of E1.spots) {
    const a = t - s.tl;
    if (a < 0) continue;
    const [sx, sy, k] = pv(s.wx, s.wy), R = s.R * k * (0.25 + 0.75 * E.out(clamp(a / 1.8)));
    ctx.fillStyle = rgrad(sx, sy, R, [[0, '#2a2532', 0.55], [0.75, '#2a2532', 0.45], [1, '#2a2532', 0]]);
    ctx.beginPath(); ctx.ellipse(sx, sy, R, R * 0.42, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#c7d2e4', 0.18 * clamp(1 - a / 4)); ctx.beginPath(); ctx.ellipse(sx - R * 0.2, sy - R * 0.1, R * 0.5, R * 0.16, 0, 0, TAU); ctx.fill();
  }
  const flake = (s, front) => {
    if ((s.wy > GROUND) !== front) return;
    const pre = s.tl - t;
    if (pre > 1.6 || pre < -0.7) return;
    const [sx, sy, k] = pv(s.wx + 30 * Math.sin(s.tl + t), s.wy, Math.max(0, pre) * 420);
    const r = 7 * k, a = pre > 0 ? clamp((1.6 - pre) * 3) : 1 - clamp(-pre / 0.7);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    blob(SNOW_SPR(), sx, sy, r * (pre > 0 ? 1 : 1 - 0.5 * clamp(-pre / 0.7)), a);
  };
  E1.spots.forEach(s => flake(s, false));
  layer(c, 1);
  const { p } = girlFrom(E1, t);
  breaths(p, t, [46.3, 50.9]);
  // flakes settling on her lashes
  for (const [sd, tl] of E1.lash) {
    const [ex, ey] = eyePos(p, sd), pre = tl - t;
    if (pre > 1.2 || t > 49.2) continue;
    const k = 1 - clamp(pre / 1.2), x = ex + (1 - E.out(k)) * 80 * sd, y = ey - 12 - (1 - E.out(k)) * 150;
    const melt = clamp((t - 47.6) / 1.4);
    blob(SNOW_SPR(), x, y, 4.2 * (1 - 0.6 * melt), (1 - melt) * clamp(k * 3));
    if (pre < 0 && pre > -0.6) sparkleStar(x + 6, y - 5, 6 * (1 + pre / 0.6), 1 + pre / 0.6);
  }
  E1.spots.forEach(s => flake(s, true));
  // they were really here: sparkles where they melted
  [[57.3, 2], [57.55, 7], [57.8, 12], [58.05, 17], [58.3, 22], [58.55, 27]].forEach(([ts, i]) => {
    const s = E1.spots[i % E1.spots.length];
    if (s.tl > ts) return;
    const [sx, sy] = pv(s.wx, s.wy);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    sparkles(sx, sy - 6, t, ts, 6, 70, i);
  });
  drawPrecip(c, t, { amount: 0.5, wind: 20, minD: 0.6, sizeK: 1.2 });
};

// ---------------------------------------------------------------- F: the babushka  [60.3, 71.3]
const F = { t0: 60.3, t1: 71.3 };
F.gx = -270; F.gs = 0.6; F.gy = -2; F.by = 150;
F.pose = t => {
  const p = girlPose({ x: F.gx, y: F.gy, s: F.gs, t, yaw: 0.4 + 2.5 * (t - 60.3), armL: ARM.out, armR: ARM.out, happy: 1, smile: 1, mouthOpen: 0.4, flare: 0.65, blush: 0.8, wind: 0.3 });
  idle(p, t, 1, 8);
  p.headPitch = 0.25;
  return p;
};
// walks in at an unhurried 230 units/s, eases to a stop at 62.8; later sets off again the same way
F.bx = t => {
  if (t < 61.9) return 253.5 + 230 * (61.9 - t);
  if (t < 62.8) { const u = (t - 61.9) / 0.9; return 150 + 103.5 * (1 - u) * (1 - u); }
  const s2 = Math.max(0, t - 69.3);
  return 150 - (s2 < 0.8 ? 230 * s2 * s2 / 1.6 : 92 + 230 * (s2 - 0.8));
};
F.bab = t => {
  const x = F.bx(t);
  const p = babushkaPose({ x, y: F.by, s: 1.1, t, yaw: K(t, [[62.2, -1.05], [62.9, -0.45, E.inOut], [69.2, -0.45], [69.6, -1.1, E.inOut]]) });
  p.phase = TAU * (700 - x) / 165;
  p.walk = clamp(W8(t, 60.2, 62.45, 0.15, 0.4) + W8(t, 69.25, 75, 0.4, 0.1));
  p.clutch = W8(t, 62.4, 69.0, 0.5, 0.6);
  // the glance at the girl, the slow head shake, the smile
  p.headYaw = -0.55 * W8(t, 62.6, 64.5, 0.45, 0.5) - 0.25 * W8(t, 64.6, 67.4, 0.3, 0.4) + 0.32 * Math.sin(TAU * 1.25 * (t - 64.75)) * W8(t, 64.75, 67.1, 0.3, 0.4);
  p.headTilt = 0.06 * W8(t, 64.8, 67.4, 0.3, 0.3) - 0.08 * W8(t, 67.9, 69.2, 0.4, 0.4);
  p.brows = W8(t, 63.0, 67.5, 0.4, 0.5);
  p.smile = W8(t, 67.75, 75, 0.8, 0.2);
  p.eyes = blink(t, 11);
  return p;
};
F.head = camAt(150 - 20, F.by - 1.1 * 400, W / 2, 820, 2.3, paveF(F.by));
F.cam = t => camK(t, [[60.3, cam(80, -330, 1.18)], [67.3, cam(30, -322, 1.24), E.inOut2], [68.9, F.head, E.inOut],
  [70.0, cam(F.head.x - 10, F.head.y, 2.32)], [71.3, cam(F.head.x - 120, F.head.y - 20, 2.15), E.inOut]]);
F.draw = t => {
  const c = F.cam(t);
  const env = { M: moodMix([['snow', 1]]), wet: 0.9, snowCover: 0.85 };
  drawEmbankment(c, t, env);
  drawPrecip(c, t, { amount: 0.6, wind: 26, maxD: 0.85 });
  layer(c, paveF(F.gy));
  if (!F.sim) F.sim = new GirlSim(withVel(F.pose, () => 0), F.t0, F.t1);
  const gp = F.pose(t);
  drawGirl(gp, F.sim.at(t));
  drawPrecip(c, t, { amount: 0.6, wind: 26, minD: 0.85, maxD: 1.15 });
  layer(c, paveF(F.by));
  drawBabushka(F.bab(t));
  drawPrecip(c, t, { amount: 0.6, wind: 26, minD: 1.15 });
};

// ---------------------------------------------------------------- G: dusk, the lamps come on  [70.6, 78.4]
const G2 = { t0: 70.6, t1: 78.4 };
G2.pose = withVel(t => {
  const p = girlPose({ x: 0, y: GROUND, t, yaw: 0.2 + 2.7 * (t - 70.6), armL: ARM.out, armR: ARM.out, happy: 1, smile: 1, mouthOpen: 0.45, flare: 0.7, blush: 0.85, wind: 0.3, headPitch: 0.3 });
  idle(p, t, 1, 9);
  put(p, { armL: ARM.up, armR: ARM.up }, W8(t, 74.4, 76.6, 0.8, 0.9));
  return p;
}, () => 0);
G2.cam = t => camK(t, [[70.6, cam(-40, -300, 1.1)], [78.4, cam(40, -640, 0.9), E.inOut]]);
G2.lampOrder = [2, 3, 1, 4, 0, 5];
G2.draw = t => {
  const c = G2.cam(t);
  const lit = i => { const k = G2.lampOrder.indexOf(i), t0 = 71.0 + k * 0.55; return P(t, t0, t0 + 0.35, E.out) * (0.92 + 0.08 * Math.sin(t * 23 + i * 5) * P(t, t0, t0 + 0.2)) ; };
  const env = { M: moodMix([['dusk', 1]]), wet: 1, snowCover: 0.9, lampLit: lit, bankLights: P(t, 71.0, 75.0) };
  drawEmbankment(c, t, env);
  layer(c, 1);
  const pScr = toScreen(c, 0, GROUND - 260);
  const swirl = { cx: pScr[0], cy: pScr[1], ang: 0.5 * 2.7 * (t - 70.6), R: 520 * c.z };
  drawPrecip(c, t, { amount: 0.62, wind: 24, maxD: 1, swirl });
  layer(c, 1);
  girlFrom(G2, t);
  drawPrecip(c, t, { amount: 0.62, wind: 24, minD: 1, swirl });
  // warm sparks of light drifting up from the lamps
  ctx.setTransform(1, 0, 0, 1, 0, 0);
};

// ---------------------------------------------------------------- H: a crystal lands on her mitten  [77.8, 85.1]
const H2 = { t0: 77.8, t1: 85.1 };
H2.draw = t => {
  const M = moodMix([['dusk', 0.6], ['snow', 0.4]]);
  drawBokeh(t, M, 0.65, 20, 5, [150, 1500]);
  const z = K(t, [[77.8, 1.0], [84.4, 1.12, E.inOut2], [85.1, 0.55, E.in]]);
  ctx.setTransform(z, 0, 0, z, (W / 2) * (1 - z), 1150 * (1 - z));
  const breathe = 6 * Math.sin(t * 1.7);
  const [mx, my] = drawMitten(560, 1250 + breathe, t);
  // the crystal: drifts, lands at 80.3, settles, glints at 81.7
  const tl = 80.3;
  let x, y, r, rot;
  if (t < tl) { const k = E.inOut2(clamp((t - 78.1) / (tl - 78.1))); x = mx + 120 * Math.sin(t * 1.3) * (1 - k); y = lerp(-120, my, k); r = lerp(120, 82, k); rot = t * 0.6; }
  else { const k = SP(t, tl, 0.45, 9); x = mx; y = my + 8 * (1 - Math.min(1, k)); r = 82; rot = tl * 0.6 + 0.08 * (1 - Math.min(1, k)); }
  if (t > 78.1) {
    ctx.fillStyle = rgba('#5a1e24', 0.3 * P(t, tl - 0.6, tl)); ctx.beginPath(); ctx.ellipse(mx + 12, my + 22, 72, 22, 0.3, 0, TAU); ctx.fill();
    drawCrystal(x, y, r, rot, 1, 0.8);
    const g = bump(t, 81.8, 82.5, 0.25, 0.9);
    if (g > 0) {
      sparkleStar(x + 30, y - 32, 46 * g, g, '#ffffff');
      blob(sprite('cglow', 96, [[0, '#dff2ff', 0.9], [0.4, '#cde8ff', 0.35], [1, '#cde8ff', 0]]), x, y, r * 3 * g, 0.7 * g);
    }
    sparkles(x, y, t, 81.75, 9, 170, 3, '#ffffff');
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawPrecip(cam(0, 0, 1), t, { amount: 0.45, wind: 16, minD: 1.0, sizeK: 1.6 });
};
// a red knitted mitten held palm up, fingers pointing up-right; returns the palm centre (where the crystal lands)
function drawMitten(cx, cy, t, rot = 0.3) {
  const red = '#d8403a', dark = '#a92c2b', light = '#f07a68';
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  // coat sleeve
  ctx.fillStyle = G.coat; ctx.beginPath(); ctx.moveTo(-250, 1200); ctx.lineTo(-245, 330); ctx.quadraticCurveTo(0, 290, 245, 330); ctx.lineTo(260, 1200); ctx.fill();
  ctx.fillStyle = rgba(G.coatSh, 0.6); ctx.fillRect(120, 320, 150, 900);
  ctx.fillStyle = G.coatDk; ctx.beginPath(); ctx.ellipse(0, 330, 248, 48, 0, 0, TAU); ctx.fill();
  // ribbed cuff
  ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(-205, 180, 410, 160, 40); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = rgba('#7e1f22', 0.7); ctx.lineWidth = 9;
  for (let k = -8; k <= 8; k++) { ctx.beginPath(); ctx.moveTo(k * 25, 180); ctx.lineTo(k * 25, 340); ctx.stroke(); }
  ctx.fillStyle = rgba(light, 0.25); ctx.fillRect(-205, 180, 410, 30);
  ctx.restore();
  // body + thumb
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-195, 200); ctx.bezierCurveTo(-215, 40, -230, -170, -175, -300);
    ctx.bezierCurveTo(-110, -450, 110, -450, 175, -300);
    ctx.bezierCurveTo(230, -170, 215, 40, 195, 200); ctx.closePath();
    ctx.moveTo(-170, 110); ctx.ellipse(-265, -30, 78, 160, -0.5, 0, TAU);
  };
  shape(); ctx.fillStyle = red; ctx.fill('nonzero');
  ctx.save(); shape(); ctx.clip('nonzero');
  ctx.strokeStyle = rgba(dark, 0.55); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let row = 0; row < 26; row++) {
    const y = -460 + row * 26;
    ctx.beginPath();
    for (let col = 0; col < 22; col++) { const x = -360 + col * 34 + (row % 2) * 17; ctx.moveTo(x - 10, y - 10); ctx.lineTo(x, y + 7); ctx.lineTo(x + 10, y - 10); }
    ctx.stroke();
  }
  ctx.fillStyle = rgrad(-150, -260, 460, [[0, light, 0.5], [1, light, 0]]); ctx.fillRect(-500, -600, 1000, 900);
  ctx.fillStyle = rgrad(10, -60, 210, [[0, '#6e1a1e', 0.4], [1, '#6e1a1e', 0]]); ctx.fillRect(-500, -600, 1000, 900); // the hollow of the palm
  ctx.fillStyle = rgrad(260, 120, 330, [[0, '#5a1418', 0.5], [1, '#5a1418', 0]]); ctx.fillRect(-500, -600, 1000, 900);
  ctx.strokeStyle = rgba('#7e1f22', 0.5); ctx.lineWidth = 7; // the seam where the thumb meets the hand
  ctx.beginPath(); ctx.moveTo(-200, 120); ctx.quadraticCurveTo(-215, -40, -190, -150); ctx.stroke();
  ctx.restore();
  // fuzzy fibres along the outline
  ctx.strokeStyle = rgba(light, 0.6); ctx.lineWidth = 2.2;
  for (let i = 0; i < 70; i++) {
    const a = Math.PI * (1.12 + 0.76 * i / 70), x = Math.cos(a) * 178, y = -300 + Math.sin(a) * 108;
    const l = 8 + 9 * hash(i, 81);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a + 0.5) * l, y + Math.sin(a + 0.5) * l); ctx.stroke();
  }
  // snow dust caught in the wool
  for (let i = 0; i < 22; i++) blob(SNOW_SPR(), -170 + hash(i, 82) * 340, -380 + hash(i, 83) * 520, 3 + 3 * hash(i, 84), 0.75 * P(t, 77.8 + hash(i, 85) * 6, 78.6 + hash(i, 85) * 6));
  ctx.restore();
  const px = 0, py = -90;
  return [cx + px * Math.cos(rot) - py * Math.sin(rot), cy + px * Math.sin(rot) + py * Math.cos(rot)];
}

// ---------------------------------------------------------------- I: golden light, and the end  [84.4, 102.67]
const I2 = { t0: 84.4, t1: 102.8 };
I2.pose = withVel(t => {
  const p = girlPose({ x: 0, y: GROUND, t, yaw: 0.16, smile: 0.7, blush: 0.75, wind: 0.3, armR: ARM.hold, headPitch: -0.45, look: [0.2, 0.9] });
  idle(p, t, 1, 12);
  put(p, { armR: ARM.rest, headPitch: 0.55, look: [0.2, -1], eyes: 1.15, sparkle: 1, smile: 0.8, mouthOpen: 0.2 }, W8(t, 88.6, 92.0, 0.9, 0.6));
  put(p, { armL: ARM.hug, armR: ARM.hug, eyes: 0, happy: 1, smile: 1, headTilt: 0.16, headPitch: 0.1, blush: 1, look: [0, 0] }, W8(t, 92.15, 95.4, 0.55, 0.6));
  p.sway += 0.6 * Math.sin((t - 92) * 2.4) * W8(t, 92.2, 95.4, 0.5, 0.5);
  put(p, { armL: ARM.open, armR: ARM.open, happy: 1, mouthOpen: 0.5, smile: 1, headPitch: 0.35, eyes: 1 }, W8(t, 95.6, 110, 0.6, 1, E.outBack));
  p.bob += 6 * W8(t, 95.6, 110, 0.6, 1);
  return p;
}, () => 0);
I2.cam = t => camK(t, [[84.4, cam(40, -300, 1.75)], [88.6, cam(20, -318, 1.58), E.inOut2], [92.0, cam(0, -330, 1.46), E.inOut2], [95.5, cam(0, -340, 1.32), E.inOut2], [102.8, cam(0, -760, 0.94), E.inOut]]);
I2.draw = t => {
  const c = I2.cam(t), g = P(t, 88.6, 91.8, E.inOut);
  const env = { M: moodMix([['snow', 1 - g + 0.001], ['gold', g]]), wet: 0.9, snowCover: 0.9, sun: P(t, 88.8, 92.5), clouds: 1 - 0.5 * g, lamps: 0.3 * (1 - g) };
  drawEmbankment(c, t, env);
  drawRays(P(t, 89.2, 92.8) * 0.95, t, 820, -260);
  drawPrecip(c, t, { amount: 0.5, wind: 20, maxD: 1 });
  layer(c, 1);
  const { p, arms } = girlFrom(I2, t);
  // the crystal in her mitten, melting away when she lowers her hand
  const m = toWorld(p, arms[1].mitten || [0, 0]);
  const ca = 1 - P(t, 89.3, 90.3);
  if (ca > 0.003) {
    drawCrystal(m[0], m[1] - 28, 22, 0.3 + t * 0.1, ca, 0.9);
    if (t > 89.3) sparkles(m[0], m[1] - 30, t, 89.5, 5, 40, 9, '#ffffff');
  }
  if (t > 92.2) sparkles(...headPoint(p, 0, -20), t, 92.4, 9, 160, 13);
  drawPrecip(c, t, { amount: 0.5, wind: 20, minD: 1 });
};

// ---------------------------------------------------------------- DOF helper and timeline
let DOFC = null, DOF2 = null;
function drawEmbankmentDOF(cam, t, env, k) {
  const w = Math.round(W * k), h = Math.round(H * k);
  if (!DOFC || DOFC.width !== w) { DOFC = document.createElement('canvas'); DOFC.width = w; DOFC.height = h; }
  const saved = ctx; ctx = DOFC.getContext('2d'); BASE = k;
  drawSky(cam, t, env.M, env); drawFarBank(cam, t, env.M, env); drawRiver(cam, t, env.M, env); drawParapet(cam, t, env.M, env); drawLamps(cam, t, env);
  ctx = saved; BASE = 1;
  // blur the small canvas a little more (cheap at this size), then scale it up
  if (!DOF2 || DOF2.width !== w + 8) { DOF2 = document.createElement('canvas'); DOF2.width = w + 8; DOF2.height = h + 8; }
  const g2 = DOF2.getContext('2d');
  g2.setTransform(1, 0, 0, 1, 0, 0); g2.filter = 'blur(2.2px)'; g2.drawImage(DOFC, 0, 0, w, h, -2, -2, w + 12, h + 12); g2.filter = 'none';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(DOF2, 4, 4, w, h, 0, 0, W, H);
  drawPavement(cam, t, env.M, env);
  layer(cam, 1);
}

// [scene, start, end]; overlaps are crossfades
const SHOTS = [[A, 0, 13.25], [B, 12.6, 16.45], [C, 16.0, 35.9], [D, 35.2, 44.75], [E1, 44.3, 60.75], [F, 60.3, 71.25], [G2, 70.6, 78.4], [H2, 77.8, 85.05], [I2, 84.4, 103]];
