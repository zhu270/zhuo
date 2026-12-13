// Effects: rain that turns into snow (depth layers, parallax, swirl), breath, ice crystals, sparkles,
// kinetic subtitles, the location tag, the closing title, light rays, rain on the lens and the vignette.
'use strict';

// ---------------------------------------------------------------- precipitation
const NP = 1500, DX = W * 2.2, DY = H * 2.2;
const PX = new Float32Array(NP), PY = new Float32Array(NP), PD = new Float32Array(NP), PL = new Float32Array(NP),
  PS = new Float32Array(NP), PK = new Float32Array(NP), PA = new Float32Array(NP);
for (let i = 0; i < NP; i++) {
  PX[i] = hash(i, 1) * DX; PY[i] = hash(i, 2) * DY;
  PD[i] = 0.35 + 1.6 * Math.pow(hash(i, 3), 1.8); // depth / parallax factor: many far, few near
  PL[i] = hash(i, 4) * 1.2; // when this drop turns into a flake (delay)
  PS[i] = hash(i, 5) * TAU; // sway phase
  PK[i] = hash(i, 6); // kind
  PA[i] = hash(i, 9); // density threshold
}
// Speed integral for a rain->snow morph: y = y0 + Vs*t + (Vr - Vs) * I(t - delay), I = integral of (1 - morph)
class Fall {
  constructor(morph, t0, t1) {
    this.t0 = t0 - 2; this.hz = 100;
    const n = Math.ceil((t1 + 2 - this.t0) * this.hz) + 2;
    this.I = new Float32Array(n);
    let acc = 0;
    for (let i = 1; i < n; i++) { const tt = this.t0 + (i - 0.5) / this.hz; acc += (1 - morph(tt)) / this.hz; this.I[i] = acc; }
    this.morph = morph;
  }
  at(t) {
    const f = clamp((t - this.t0) * this.hz, 0, this.I.length - 1.001), i = Math.floor(f);
    return lerp(this.I[i], this.I[i + 1], f - i);
  }
}
const SNOW_SPR = () => sprite('snow', 64, [[0, '#ffffff', 1], [0.45, '#ffffff', 0.85], [1, '#ffffff', 0]]);
const BOKEH_SPR = () => sprite('snowb', 96, [[0, '#ffffff', 0.55], [0.7, '#ffffff', 0.45], [0.85, '#ffffff', 0.2], [1, '#ffffff', 0]]);
let CRYSTAL_SPR = null;
function crystalSprite() {
  if (CRYSTAL_SPR) return CRYSTAL_SPR;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const saved = ctx; ctx = c.getContext('2d');
  drawCrystal(64, 64, 52, 0, 1, 0);
  ctx = saved;
  return (CRYSTAL_SPR = c);
}
// opts: amount (0..1 density), fall (Fall), wind (px/s), swirl {cx, cy, ang, R}, maxD, minD, sizeK, alpha
function drawPrecip(cam, t, o) {
  if (!o || (o.amount || 0) <= 0.001) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const amount = o.amount, wind = o.wind || 30, maxD = o.maxD || 9, minD = o.minD || 0, sizeK = o.sizeK || 1;
  const I = o.fall ? o.fall.at.bind(o.fall) : null, morph = o.fall ? o.fall.morph : null;
  const snowS = SNOW_SPR(), bok = BOKEH_SPR();
  const rainPaths = [new Path2D(), new Path2D(), new Path2D()];
  const sw = o.swirl;
  for (let i = 0; i < NP; i++) {
    if (PA[i] > amount) continue;
    const fadeIn = clamp((amount - PA[i]) / 0.08); // flakes fade in as the density rises instead of popping
    const d = PD[i];
    if (d > maxD || d < minD) continue;
    const zl = 1 + (cam.z - 1) * d;
    const m = morph ? clamp(morph(t - PL[i])) : 1; // 0 rain, 1 snow
    const Vs = 70 + 70 * d, Vr = 1500 + 500 * d;
    const fall = Vs * t + (I ? (Vr - Vs) * I(t - PL[i]) : 0);
    const sway = m * (14 + 16 * d) * Math.sin(t * (0.7 + 0.5 * PK[i]) + PS[i]);
    let lx = PX[i] + sway + wind * d * t * (0.4 + 0.6 * m) - (cam.x * d), ly = PY[i] + fall - (cam.y * d);
    lx = ((lx % DX) + DX) % DX - DX / 2; ly = ((ly % DY) + DY) % DY - DY / 2;
    let sx = W / 2 + lx * zl, sy = H / 2 + ly * zl;
    if (sw && sw.ang) { // a flattened vortex around the spinning girl
      const dx = sx - sw.cx, dy = (sy - sw.cy) * 2.4, r = Math.hypot(dx, dy);
      const a = sw.ang * Math.exp(-r * r / (sw.R * sw.R)) * (0.6 + 0.4 * d);
      const ca = Math.cos(a), sa = Math.sin(a);
      sx = sw.cx + dx * ca - dy * sa; sy = sw.cy + (dx * sa + dy * ca) / 2.4;
    }
    if (sx < -120 || sx > W + 120 || sy < -150 || sy > H + 120) continue;
    if (m < 0.999) { // rain streak
      const len = (26 + 34 * d) * zl * (1 - m), bin = d < 0.8 ? 0 : d < 1.3 ? 1 : 2;
      const slant = wind * 0.03 * d;
      rainPaths[bin].moveTo(sx, sy); rainPaths[bin].lineTo(sx - slant * len / 40, sy - len);
    }
    if (m > 0.001) {
      const r = (2.2 + 4.2 * d) * zl * sizeK * (0.6 + 0.4 * PK[i]) * (0.4 + 0.6 * m);
      const a = (o.alpha || 1) * m * fadeIn * (d > 1.45 ? 0.55 : 0.92);
      if (d > 1.45) blob(bok, sx, sy, r * 2.1, a * 0.8);
      else if (PK[i] > 0.86 && r > 5) { // a few real little crystals, slowly turning
        ctx.globalAlpha = a; ctx.translate(sx, sy); ctx.rotate(PS[i] + t * (PK[i] - 0.9) * 3);
        ctx.drawImage(crystalSprite(), -r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      } else blob(snowS, sx, sy, r, a);
    }
  }
  ctx.lineCap = 'round';
  [[1.5, 0.28], [2.2, 0.34], [3.2, 0.3]].forEach(([w, a], k) => {
    ctx.strokeStyle = rgba('#e9eef6', a * (o.alpha || 1)); ctx.lineWidth = w * (1 + (cam.z - 1) * 0.5); ctx.stroke(rainPaths[k]);
  });
}

// ---------------------------------------------------------------- small effects
function drawBreath(x, y, age, dir = 1, s = 1) { // a puff of breath, age in seconds since it left the mouth
  if (age < 0 || age > 1.6) return;
  const spr = sprite('breath', 64, [[0, '#ffffff', 0.9], [0.6, '#ffffff', 0.35], [1, '#ffffff', 0]]);
  for (let k = 0; k < 4; k++) {
    const a = age - k * 0.06;
    if (a < 0) continue;
    const e = E.out(clamp(a / 1.4));
    const px = x + dir * (14 + 70 * e + 10 * k) * s, py = y - (8 + 46 * e + 6 * k) * s + 5 * Math.sin(a * 5 + k);
    blob(spr, px, py, (10 + 40 * e + 4 * k) * s, 0.55 * (1 - clamp((a - 0.2) / 1.2)) * (1 - k * 0.15));
  }
}
function drawCrystal(x, y, r, rot = 0, a = 1, glow = 0.6) {
  if (a <= 0.003) return;
  if (glow > 0) blob(sprite('cglow', 96, [[0, '#dff2ff', 0.9], [0.4, '#cde8ff', 0.35], [1, '#cde8ff', 0]]), x, y, r * 1.9, a * glow);
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= a;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [col, wk] of [['#9cc7ea', 1.9], ['#ffffff', 1]]) {
    ctx.strokeStyle = col; ctx.lineWidth = r * 0.075 * wk;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const c = Math.cos(k * TAU / 6), s = Math.sin(k * TAU / 6);
      const P = (u, v) => [x0 + u * c - v * s, y0 + u * s + v * c];
      const x0 = 0, y0 = 0;
      let q = P(0, 0); ctx.moveTo(q[0], q[1]); q = P(r, 0); ctx.lineTo(q[0], q[1]);
      for (const [u, l] of [[0.42, 0.3], [0.68, 0.22]]) {
        for (const sd of [-1, 1]) {
          const a0 = P(r * u, 0), a1 = P(r * (u + l * 0.7), sd * r * l);
          ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]);
        }
      }
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let k = 0; k < 6; k++) { const an = k * TAU / 6 + Math.PI / 6; ctx.lineTo(Math.cos(an) * r * 0.16, Math.sin(an) * r * 0.16); }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}
function sparkles(x, y, t, t0, n = 7, R = 80, seed = 1, col = '#fff6d6') {
  const age = t - t0;
  if (age < 0 || age > 2.2) return;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + hash(i, seed) * 0.8, d = R * (0.35 + 0.65 * hash(i, seed, 2));
    const k = E.out(clamp((age - i * 0.04) / 0.9));
    const life = bump(age - i * 0.04, 0.15, 0.9, 0.15, 1.0);
    sparkleStar(x + Math.cos(a0) * d * k, y + Math.sin(a0) * d * k - 20 * age, (7 + 7 * hash(i, seed, 3)) * life, life, col);
  }
}
function ring(x, y, age, R, a = 0.6, flat = 0.32, col = '#ffffff') { // a ripple
  if (age < 0 || age > 1.6) return;
  const k = E.out(clamp(age / 1.6));
  ctx.strokeStyle = rgba(col, a * (1 - k)); ctx.lineWidth = 3 * (1 - k) + 1;
  ctx.beginPath(); ctx.ellipse(x, y, R * k + 2, (R * k + 2) * flat, 0, 0, TAU); ctx.stroke();
}
function drawRays(amt, t, ox = 900, oy = -200) { // golden light shafts
  if (amt <= 0.002) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'screen';
  for (let k = 0; k < 7; k++) {
    const ang = Math.PI * 0.62 + (k - 3) * 0.085 + 0.02 * Math.sin(t * 0.4 + k);
    const len = 2600, w = 50 + 60 * hash(k, 41);
    const ex = ox + Math.cos(ang) * len, ey = oy + Math.sin(ang) * len, nx = -Math.sin(ang) * w, ny = Math.cos(ang) * w;
    const g = ctx.createLinearGradient(ox, oy, ex, ey);
    const a = amt * (0.18 + 0.1 * Math.sin(t * 0.7 + k * 2));
    g.addColorStop(0, rgba('#fff0c8', a)); g.addColorStop(0.6, rgba('#ffd890', a * 0.45)); g.addColorStop(1, rgba('#ffd890', 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex + nx, ey + ny); ctx.lineTo(ex - nx, ey - ny); ctx.closePath(); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawLensRain(t, amt) { // droplets on the lens, sliding down
  if (amt <= 0.002) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 46; i++) {
    const born = hash(i, 51) * 0.8, k = clamp((amt - born * 0.5) * 3);
    if (k <= 0) continue;
    const r = (14 + 30 * hash(i, 52)) * E.outBack(k);
    const x = hash(i, 53) * W, y = hash(i, 54) * H + amt * amt * 260 * hash(i, 55);
    ctx.fillStyle = rgrad(x - r * 0.2, y - r * 0.3, r, [[0, '#ffffff', 0.10], [0.7, '#c8d4e2', 0.18], [1, '#5a6a80', 0.45]]);
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.86, r, 0, 0, TAU); ctx.fill();
    circle(x - r * 0.3, y - r * 0.4, r * 0.18, 'rgba(255,255,255,0.75)');
    ctx.fillStyle = rgba('#dfe8f2', 0.16); ctx.fillRect(x - r * 0.25, y - r * 3 * amt, r * 0.5, r * 3 * amt);
  }
}
let VIG = null;
function drawVignette(a = 1, col = '#1c1830') {
  if (!VIG) {
    VIG = document.createElement('canvas'); VIG.width = 270; VIG.height = 480;
    const g = VIG.getContext('2d'), gr = g.createRadialGradient(135, 220, 80, 135, 240, 330);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = gr; g.fillRect(0, 0, 270, 480);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = a * 0.55; ctx.drawImage(VIG, 0, 0, W, H); ctx.globalAlpha = 1;
}
function fadeScreen(col, a) {
  if (a <= 0.001) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = rgba(col, a); ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- text
const FONT = 'Wenkai';
const SUB_Y = 1452, SUB_MAXW = 800;
function clauseList() {
  const out = [];
  TIMING.sentences.forEach((s, si) => s.clauses.forEach((c, ci) => out.push({ text: c.text, start: c.start, end: c.end, si, ci })));
  return out;
}
const CLAUSES = clauseList();
function drawSubs(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < CLAUSES.length; i++) {
    const c = CLAUSES[i], nx = CLAUSES[i + 1];
    if (c.si === 12) continue; // the last line is the big title
    // a clause has fully faded out before the next one starts popping in
    const t0 = c.start - 0.12, t1 = nx && nx.start - c.end < 0.6 ? nx.start - 0.12 - 0.26 : c.end + 0.5;
    if (t < t0 || t > t1 + 0.27) continue;
    const chars = [...c.text], n = chars.length;
    const fs = Math.min(58, SUB_MAXW / n);
    ctx.font = `${fs}px ${FONT}`;
    const widths = chars.map(ch => ctx.measureText(ch).width), tw = widths.reduce((a, b) => a + b, 0);
    const out = P(t, t1, t1 + 0.24, E.in2);
    const per = Math.min(0.05, (c.end - c.start) * 0.45 / n);
    let x = W / 2 - 20 - tw / 2;
    for (let j = 0; j < n; j++) {
      const ta = t0 + j * per, k = SP(t, ta, 0.55, 16), a = clamp((t - ta) / 0.12) * (1 - out);
      const cx = x + widths[j] / 2;
      x += widths[j];
      if (a <= 0.003) continue;
      ctx.save();
      ctx.translate(cx, SUB_Y + 16 * (1 - Math.min(1, k)) - 14 * out);
      const sc = 0.72 + 0.28 * k;
      ctx.scale(sc, sc);
      ctx.globalAlpha = a;
      ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(36,28,48,0.55)'; ctx.lineWidth = fs * 0.16;
      ctx.shadowColor = 'rgba(20,16,36,0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 2;
      ctx.strokeText(chars[j], 0, 0);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#fffaf2'; ctx.fillText(chars[j], 0, 0);
      ctx.restore();
    }
  }
}
function spacedText(str, x, y, sp) { // centred text with letter spacing
  const chars = [...str], ws = chars.map(c => ctx.measureText(c).width);
  let tw = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1), cx = x - tw / 2;
  chars.forEach((c, i) => { ctx.fillText(c, cx + ws[i] / 2, y); cx += ws[i] + sp; });
  return tw;
}
function drawTag(t, a0 = 0.9, a1 = 5.6) {
  const a = P(t, a0, a0 + 0.8, E.out) * (1 - P(t, a1, a1 + 0.7, E.in2));
  if (a <= 0.003) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = a;
  ctx.shadowColor = 'rgba(20,16,36,0.45)'; ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffffff'; ctx.font = `44px ${FONT}`;
  const sp = lerp(26, 12, E.out(clamp((t - a0) / 2.2)));
  const tw = spacedText('圣彼得堡 · 初雪', W / 2 - 20, 318, sp);
  ctx.font = `24px ${FONT}`; ctx.globalAlpha = a * 0.85;
  spacedText('SAINT PETERSBURG · NOVEMBER', W / 2 - 20, 372, 4);
  ctx.shadowColor = 'transparent';
  const lw = 90 * E.inOut(clamp((t - a0 - 0.2) / 1.2));
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(W / 2 - 20 - tw / 2 - 30 - lw, 316, lw, 2); ctx.fillRect(W / 2 - 20 + tw / 2 + 30, 316, lw, 2);
  ctx.globalAlpha = 1;
}
function drawTitle(t, t0, fadeOut = 1e9) {
  if (t < t0 - 0.1) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const str = '哪怕只是一场雪', chars = [...str];
  ctx.font = `118px ${FONT}`;
  const ws = chars.map(c => ctx.measureText(c).width), sp = 6, tw = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  const fo = 1 - P(t, fadeOut, fadeOut + 0.9, E.inOut);
  let x = W / 2 - 20 - tw / 2;
  chars.forEach((c, i) => {
    const ta = t0 + i * 0.14, k = clamp((t - ta) / 0.7), a = E.out(k) * fo;
    const cx = x + ws[i] / 2; x += ws[i] + sp;
    if (a <= 0.003) return;
    ctx.save();
    ctx.translate(cx, 560 - 26 * (1 - E.out(k)));
    ctx.globalAlpha = a;
    ctx.shadowColor = 'rgba(70,40,40,0.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#ffffff'; ctx.fillText(c, 0, 0);
    ctx.shadowColor = 'rgba(255,236,200,0.9)'; ctx.shadowBlur = 40 * (1 - k) + 8; ctx.shadowOffsetY = 0; ctx.fillText(c, 0, 0);
    ctx.restore();
  });
  const k2 = P(t, t0 + 1.3, t0 + 2.4, E.out) * fo;
  if (k2 > 0.003) {
    ctx.globalAlpha = k2; ctx.font = `34px ${FONT}`; ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(60,35,35,0.7)'; ctx.shadowBlur = 14;
    spacedText('世界总会给你一点回应', W / 2 - 20, 680, 10);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(W / 2 - 20 - 50 * k2, 630, 100 * k2, 2);
    ctx.globalAlpha = 1;
  }
}
