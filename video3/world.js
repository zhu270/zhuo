// Environments: the Neva embankment (layered parallax), the room by the window, the water close-up,
// the mitten macro and soft bokeh backdrops. Flat illustration, soft gradients, no outlines.
'use strict';

// ---------------------------------------------------------------- moods
const MOODS = {
  overcast: { skyT: '#8f9db3', skyB: '#d7dce4', rivT: '#8098ae', rivB: '#526a82', haze: '#d3d9e2', amb: '#ffffff' },
  rain: { skyT: '#68788d', skyB: '#aeb9c5', rivT: '#6a8197', rivB: '#405870', haze: '#aab5c2', amb: '#dfe6ef' },
  snow: { skyT: '#8a99bd', skyB: '#e2e4f0', rivT: '#7a8fae', rivB: '#4a5f80', haze: '#dfe2ee', amb: '#ffffff' },
  dusk: { skyT: '#39437a', skyB: '#d9a6b2', rivT: '#56648e', rivB: '#2c3658', haze: '#b79ab0', amb: '#d8c8e8' },
  gold: { skyT: '#7584b8', skyB: '#fad6a6', rivT: '#9a9cb8', rivB: '#55608a', haze: '#f6dcc0', amb: '#fff1dc' },
};
function moodMix(list) { // [[name, weight], ...]
  const out = {};
  let tot = 0;
  for (const [, w] of list) tot += w;
  for (const key of Object.keys(MOODS.snow)) {
    let c = [0, 0, 0];
    for (const [n, w] of list) { const h = hex(MOODS[n][key]); c = c.map((v, i) => v + h[i] * w / tot); }
    out[key] = c;
  }
  return out;
}

// ---------------------------------------------------------------- camera + layers
// reference camera: x=0, y=-300, zoom 1. A layer with parallax f moves f times as much as the camera.
const CAM0 = { x: 0, y: -300 };
const GROUND = 70; // characters stand here (world y)
// vertical camera moves read as tilts, so layers separate much less vertically than horizontally
const fyOf = f => 1 - (1 - f) * 0.3;
let BASE = 1; // global scale, < 1 when a layer is drawn into a small offscreen canvas (cheap depth-of-field blur)
function layer(cam, f, zf = f) {
  const zl = 1 + (cam.z - 1) * zf;
  ctx.setTransform(BASE, 0, 0, BASE, 0, 0);
  ctx.translate(W / 2, H / 2);
  ctx.scale(zl, zl);
  const cx = CAM0.x + (cam.x - CAM0.x) * f, cyy = CAM0.y + (cam.y - CAM0.y) * fyOf(f);
  ctx.translate(-cx, -cyy);
  const hw = W / 2 / zl, hh = H / 2 / zl;
  return { x0: cx - hw, x1: cx + hw, y0: cyy - hh, y1: cyy + hh, z: zl };
}
function toScreen(cam, x, y, f = 1) {
  const zl = 1 + (cam.z - 1) * f;
  return [W / 2 + (x - (CAM0.x + (cam.x - CAM0.x) * f)) * zl, H / 2 + (y - (CAM0.y + (cam.y - CAM0.y) * fyOf(f))) * zl];
}

// ---------------------------------------------------------------- sky
// soft cloud: a cluster of feathered blobs, flatter at the bottom
const CLOUD_PUFFS = [[-1.1, 0.15, 0.55], [-0.55, -0.15, 0.75], [0.15, -0.3, 0.85], [0.85, -0.05, 0.65], [1.4, 0.15, 0.45], [0.0, 0.2, 0.7], [-0.4, 0.25, 0.6], [0.6, 0.25, 0.55]];
function cloudShape(x, y, s, col, a) {
  const c = (typeof col === 'string' ? hex(col) : col).map(v => Math.round(v / 6) * 6); // quantised so the sprite cache stays small
  const spr = sprite('cloud' + c.join(','), 96, [[0, c, 1], [0.55, c, 0.75], [1, c, 0]]);
  for (const [dx, dy, r] of CLOUD_PUFFS) blob(spr, x + dx * s, y + dy * s * 0.8, r * s * 1.25, a * 0.75);
}
function drawSky(cam, t, M, env) {
  const v = layer(cam, 0.08, 0.05);
  ctx.fillStyle = vgrad(0, -1900, -540, [[0, M.skyT], [1, M.skyB]]);
  ctx.fillRect(v.x0 - 10, v.y0 - 10, v.x1 - v.x0 + 20, v.y1 - v.y0 + 20);
  // sun glow (gold) behind the clouds
  const sun = env.sun || 0;
  if (sun > 0) {
    const sx = 260, sy = -1200;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = rgrad(sx, sy, 1300, [[0, '#fff3d0', 0.9 * sun], [0.25, '#ffd9a0', 0.45 * sun], [1, '#ffc880', 0]]);
    ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
    ctx.globalCompositeOperation = 'source-over';
  }
  // two decks of soft clouds drifting
  for (let layerN = 0; layerN < 3; layerN++) {
    const span = 4200, n = 9;
    for (let i = 0; i < n; i++) {
      const base = hash(i, layerN, 11) * span;
      const x = -2100 + ((base + t * (10 + 7 * layerN)) % span);
      const y = -1900 + layerN * 300 + hash(i, layerN, 12) * 260;
      const s = (110 + 70 * hash(i, layerN, 13)) * (1 + layerN * 0.25);
      const open = sun > 0 ? clamp(Math.hypot(x - 260, y + 1200) / 900) : 1; // clouds part around the sun
      const col = mixc(M.skyB, '#ffffff', layerN === 0 ? 0.45 : 0.2);
      const a = (0.32 + 0.12 * layerN) * lerp(1, open, sun) * (env.clouds === undefined ? 1 : env.clouds);
      cloudShape(x, y, s, mixc(col, M.skyT, 0.15 * layerN), a);
      if (sun > 0.05) cloudShape(x - s * 0.08, y - s * 0.12, s * 0.9, '#fff0d4', 0.35 * sun * a);
    }
  }
}

// ---------------------------------------------------------------- far bank (Petersburg)
const FACADES = ['#f1d38f', '#a9d6c4', '#ecb9b6', '#f0c59c', '#aac5de', '#efe5d0', '#d8c3e6', '#f3e2a4'];
let _bank = null;
function bankLayout() {
  if (_bank) return _bank;
  _bank = [];
  let x = -3600;
  let i = 0;
  while (x < 3600) {
    const w = 120 + 120 * hash(i, 1), h = 70 + 55 * hash(i, 2);
    if (!(x + w > -330 && x < -60) && !(x + w > 520 && x < 900)) _bank.push({ x, w, h, c: FACADES[Math.floor(hash(i, 3) * FACADES.length)], i });
    x += w - 1; i++;
  }
  return _bank;
}
function drawFarBank(cam, t, M, env) {
  const v = layer(cam, 0.3, 0.25);
  const base = -560;
  const lights = env.bankLights || 0;
  const hazeA = 0.35;
  for (const b of bankLayout()) {
    if (b.x + b.w < v.x0 - 50 || b.x > v.x1 + 50) continue;
    const top = base - b.h;
    ctx.fillStyle = rgba(b.c); ctx.fillRect(b.x, top, b.w, b.h + 2);
    ctx.fillStyle = rgba('#000000', 0.06); ctx.fillRect(b.x + b.w * 0.82, top, b.w * 0.18, b.h);
    ctx.fillStyle = rgba('#ffffff', 0.55); ctx.fillRect(b.x, top, b.w, 5);
    ctx.fillStyle = rgba('#7c8c92'); ctx.beginPath(); ctx.moveTo(b.x - 2, top); ctx.lineTo(b.x + 8, top - 13); ctx.lineTo(b.x + b.w - 8, top - 13); ctx.lineTo(b.x + b.w + 2, top); ctx.fill();
    const cols = Math.max(2, Math.floor(b.w / 28)), rows = 3;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const wx = b.x + 12 + c * (b.w - 24) / Math.max(1, cols - 1) - 5, wy = top + 18 + r * (b.h - 26) / rows;
      const lit = hash(b.i, c, r) < 0.12 + 0.65 * lights;
      ctx.fillStyle = lit && lights > 0.02 ? rgba(mixc('#6f7f99', '#ffd98a', lights)) : rgba('#6f7f99', 0.9);
      ctx.fillRect(wx, wy, 10, 14);
    }
  }
  // Peter and Paul cathedral with its golden needle
  const px = -200;
  ctx.fillStyle = rgba('#f1c9a3'); ctx.fillRect(px - 110, base - 105, 220, 105);
  ctx.fillRect(px - 38, base - 175, 76, 75); ctx.fillRect(px - 28, base - 232, 56, 60); ctx.fillRect(px - 19, base - 275, 38, 45);
  ctx.fillStyle = rgba('#ffffff', 0.5); ctx.fillRect(px - 110, base - 105, 220, 4);
  ctx.fillStyle = rgba('#000000', 0.07); ctx.fillRect(px + 10, base - 275, 28, 275);
  const gold = mixc('#f2c14e', '#ffe08a', env.sun || 0);
  ctx.fillStyle = rgba(gold);
  ctx.beginPath(); ctx.moveTo(px - 11, base - 272); ctx.lineTo(px, base - 560); ctx.lineTo(px + 11, base - 272); ctx.fill();
  ctx.fillRect(px - 1.5, base - 590, 3, 32);
  ctx.fillRect(px - 9, base - 582, 18, 3);
  ctx.fillStyle = rgba('#fff3c0', 0.8); ctx.beginPath(); ctx.moveTo(px - 4, base - 300); ctx.lineTo(px, base - 520); ctx.lineTo(px - 1, base - 300); ctx.fill();
  // St Isaac's: colonnade drum and golden dome
  const ix = 710;
  ctx.fillStyle = rgba('#cbc5bf'); ctx.fillRect(ix - 160, base - 120, 320, 120);
  ctx.fillStyle = rgba('#dad3cb'); ctx.fillRect(ix - 82, base - 196, 164, 80);
  ctx.fillStyle = rgba('#a49c95');
  for (let k = -3; k <= 3; k++) ctx.fillRect(ix + k * 22 - 2, base - 190, 4, 68);
  ctx.fillStyle = rgba(gold);
  ctx.beginPath(); ctx.ellipse(ix, base - 196, 84, 92, 0, Math.PI, TAU); ctx.fill();
  ctx.fillRect(ix - 10, base - 318, 20, 34);
  ctx.beginPath(); ctx.ellipse(ix, base - 318, 13, 13, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = rgba('#fff2c4', 0.75); ctx.beginPath(); ctx.ellipse(ix - 36, base - 236, 10, 34, 0.35, 0, TAU); ctx.fill();
  for (const bx of [ix - 136, ix + 136]) { ctx.fillStyle = rgba(gold); ctx.beginPath(); ctx.ellipse(bx, base - 120, 22, 26, 0, Math.PI, TAU); ctx.fill(); }
  // haze over the far bank
  ctx.fillStyle = vgrad(0, base - 600, base + 4, [[0, M.haze, 0], [1, M.haze, hazeA]]);
  ctx.fillRect(v.x0, base - 600, v.x1 - v.x0, 604);
  // quay (the wall runs far down so no gap opens under the river when the camera cranes)
  ctx.fillStyle = rgba(mixc('#8e7f86', M.haze, 0.3)); ctx.fillRect(v.x0, base - 2, v.x1 - v.x0, 400);
  for (let lx = Math.floor(v.x0 / 80) * 80; lx < v.x1; lx += 80) {
    ctx.fillStyle = rgba('#4a4a58', 0.8); ctx.fillRect(lx - 1.5, base - 26, 3, 24);
    circle(lx, base - 28, 4, lights > 0.1 ? rgba('#ffe3a6') : rgba('#d8d8d0'));
    if (lights > 0.05) blob(sprite('warm', 64, [[0, '#ffd27a', 0.8], [1, '#ffd27a', 0]]), lx, base - 28, 20 + 10 * lights, 0.7 * lights);
  }
}

// ---------------------------------------------------------------- river
function drawRiver(cam, t, M, env) {
  const v = layer(cam, 0.5, 0.45);
  const top = -548, bot = -215;
  ctx.fillStyle = vgrad(0, top, bot + 30, [[0, M.rivT], [1, M.rivB]]);
  ctx.fillRect(v.x0, top, v.x1 - v.x0, Math.max(bot - top + 30, v.y1 - top + 10));
  // reflections of the far bank: soft vertical colour bands
  ctx.globalAlpha = 0.18;
  for (const b of bankLayout()) {
    const bx = b.x * 0.6 + 0;
    if (bx + b.w < v.x0 || bx > v.x1) continue;
    ctx.fillStyle = vgrad(0, top, top + 90, [[0, b.c, 1], [1, b.c, 0]]);
    ctx.fillRect(bx, top, b.w * 0.6, 90);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = vgrad(0, top, top + 240, [[0, mixc('#f2c14e', '#ffe08a', env.sun || 0), 0.5], [1, '#f2c14e', 0]]);
  ctx.fillRect(-200 * 0.6 - 4, top, 8, 240);
  // shimmering light dashes
  const rows = 15;
  for (let j = 0; j < rows; j++) {
    const f = j / rows, y = top + 12 + (bot - top - 16) * Math.pow(f, 1.25);
    const ln = 26 + 90 * f, gap = 70 + 130 * f, spd = 10 + 26 * f;
    const off = ((t * spd * (j % 2 ? 1 : -0.6) + hash(j, 5) * gap) % gap + gap) % gap;
    ctx.strokeStyle = rgba(mixc(M.skyB, '#ffffff', 0.4), 0.28 + 0.22 * f); ctx.lineWidth = 2 + 3 * f; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = Math.floor((v.x0 - off) / gap) * gap + off - gap; x < v.x1 + gap; x += gap) {
      const w = ln * (0.55 + 0.45 * Math.sin(x * 0.013 + j * 1.7 + t * 0.9));
      ctx.moveTo(x, y); ctx.lineTo(x + w, y);
    }
    ctx.stroke();
  }
  // lamp reflections at dusk
  const L = env.bankLights || 0;
  if (L > 0.05) {
    for (let lx = Math.floor(v.x0 / 80) * 80; lx < v.x1; lx += 80) {
      for (let j = 0; j < 6; j++) {
        const yy = top + 10 + j * 15, ww = 8 + 4 * Math.sin(t * 3 + lx + j);
        ctx.strokeStyle = rgba('#ffd98a', 0.55 * L * (1 - j / 6)); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(lx * 0.6 / 0.6 - ww, yy); ctx.lineTo(lx + ww, yy); ctx.stroke();
      }
    }
  }
  // rain rings
  const rain = env.rain || 0;
  if (rain > 0.02) {
    ctx.lineWidth = 2;
    for (let k = 0; k < 120; k++) {
      const per = 0.7, ph = hash(k, 7) * per, cyc = Math.floor((t + ph) / per), age = ((t + ph) % per) / per;
      const px = -2500 + hash(k, cyc) * 5000;
      if (px < v.x0 - 40 || px > v.x1 + 40) continue;
      const dep = hash(k, cyc, 3), py = top + 10 + (bot - top - 20) * dep, r = (3 + 20 * age) * (0.5 + dep);
      ctx.strokeStyle = rgba('#ffffff', rain * 0.5 * (1 - age));
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.28, 0, 0, TAU); ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- parapet + lamps
const LAMPS = [-1600, -960, -320, 320, 960, 1600];
function drawParapet(cam, t, M, env) {
  const v = layer(cam, 0.85, 0.85);
  const top = -230, bot = -10;
  const gran = mixc('#b8a19f', M.amb, 0.12), granTop = mixc('#d8c4c0', M.amb, 0.15), dark = mixc('#8f7875', M.amb, 0.05);
  ctx.fillStyle = vgrad(0, top, bot, [[0, gran], [1, mixc(gran, '#5a4a52', 0.25)]]);
  ctx.fillRect(v.x0, top, v.x1 - v.x0, bot - top);
  ctx.fillStyle = rgba(granTop); ctx.fillRect(v.x0, top - 22, v.x1 - v.x0, 28);
  ctx.fillStyle = rgba('#ffffff', 0.22); ctx.fillRect(v.x0, top - 22, v.x1 - v.x0, 5);
  ctx.fillStyle = rgba('#3b3040', 0.18); ctx.fillRect(v.x0, top + 6, v.x1 - v.x0, 8);
  ctx.strokeStyle = rgba(dark, 0.7); ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = Math.floor(v.x0 / 260) * 260; x < v.x1 + 260; x += 260) {
    ctx.moveTo(x, top + 6); ctx.lineTo(x, bot);
    ctx.moveTo(x + 130, top + 6 + (bot - top) / 2); ctx.lineTo(x + 130, bot);
  }
  ctx.moveTo(v.x0, top + 6 + (bot - top) / 2); ctx.lineTo(v.x1, top + 6 + (bot - top) / 2);
  ctx.stroke();
  // speckles
  for (let k = 0; k < 160; k++) {
    const x = -3000 + hash(k, 21) * 6000;
    if (x < v.x0 || x > v.x1) continue;
    circle(x, top + 10 + hash(k, 22) * (bot - top - 14), 1.5 + 2 * hash(k, 23), rgba(hash(k, 24) < 0.5 ? '#ffffff' : '#5e4e56', 0.25));
  }
  // snow settling on the coping
  const sc = env.snowCover || 0;
  if (sc > 0.01) {
    ctx.fillStyle = rgba('#ffffff', 0.9 * sc);
    ctx.beginPath(); ctx.moveTo(v.x0, top - 22);
    for (let x = Math.floor(v.x0 / 40) * 40; x < v.x1 + 40; x += 40) ctx.lineTo(x, top - 22 - (3 + 5 * hash(x, 31)) * sc);
    ctx.lineTo(v.x1, top - 18); ctx.lineTo(v.x0, top - 18); ctx.fill();
  }
}
function drawLamp(x, base, lit, scale = 1) {
  ctx.save(); ctx.translate(x, base); ctx.scale(scale, scale);
  const iron = '#44415a';
  ctx.fillStyle = iron;
  ctx.beginPath();
  ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-18, -40, -9, -62); ctx.lineTo(-6, -360); ctx.lineTo(6, -360); ctx.lineTo(9, -62); ctx.quadraticCurveTo(18, -40, 24, 0); ctx.fill();
  ctx.fillRect(-12, -210, 24, 10); ctx.fillRect(-10, -100, 20, 8);
  ctx.strokeStyle = iron; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -352); ctx.quadraticCurveTo(-46, -392, -70, -356); ctx.moveTo(0, -352); ctx.quadraticCurveTo(46, -392, 70, -356); ctx.stroke();
  circle(0, -404, 9, iron);
  ctx.fillRect(-2, -404, 4, 52);
  for (const sx of [-70, 70]) {
    if (lit > 0.02) {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = rgrad(sx, -332, 230, [[0, '#ffd890', 0.75 * lit], [0.22, '#ffc870', 0.35 * lit], [1, '#ffb860', 0]]);
      ctx.fillRect(sx - 230, -562, 460, 460);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = rgba(mixc('#e2ddd0', '#fff1c0', lit));
    ctx.beginPath(); ctx.moveTo(sx - 17, -356); ctx.lineTo(sx + 17, -356); ctx.lineTo(sx + 12, -310); ctx.lineTo(sx - 12, -310); ctx.fill();
    if (lit > 0.02) { ctx.fillStyle = rgba('#fffbe8', lit); ctx.beginPath(); ctx.moveTo(sx - 9, -350); ctx.lineTo(sx + 9, -350); ctx.lineTo(sx + 6, -316); ctx.lineTo(sx - 6, -316); ctx.fill(); }
    ctx.fillStyle = iron;
    ctx.beginPath(); ctx.moveTo(sx - 23, -356); ctx.lineTo(sx, -378); ctx.lineTo(sx + 23, -356); ctx.fill();
    ctx.fillRect(sx - 14, -312, 28, 5);
  }
  ctx.restore();
}
function drawLamps(cam, t, env) {
  const v = layer(cam, 0.85, 0.85);
  LAMPS.forEach((lx, i) => {
    if (lx < v.x0 - 300 || lx > v.x1 + 300) return;
    drawLamp(lx, -12, env.lampLit ? env.lampLit(i) : (env.lamps || 0), 1.12);
  });
}

// ---------------------------------------------------------------- pavement (perspective by per-row parallax)
function paveRows() { const r = []; let y = -10, st = 24; while (y < 1500) { r.push(y); y += st; st *= 1.3; } return r; }
const PAVE_ROWS = paveRows();
// nearer rows move more with the camera; exactly 1 (the characters' plane) at GROUND
function paveF(y) { return 0.85 + Math.min(y + 10, 900) * (0.15 / (GROUND + 10)); }
// perspective: rows nearer the camera are also drawn wider (x spreads from the camera's line of sight)
function paveScreen(cam, x, y) {
  const f = paveF(y), cx = CAM0.x + (cam.x - CAM0.x) * f;
  return toScreen(cam, cx + (x - cx) * Math.pow(f, 1.2), y, f);
}
function drawPavement(cam, t, M, env) {
  ctx.setTransform(BASE, 0, 0, BASE, 0, 0);
  const [, ys] = toScreen(cam, 0, -10, 0.85);
  const base = mixc('#8f898e', M.amb, 0.08), dark = mixc('#6c666c', M.amb, 0.05);
  ctx.fillStyle = vgrad(0, ys, H, [[0, base], [1, dark]]);
  ctx.fillRect(0, ys - 1, W, H - ys + 2);
  // wet sheen near the parapet
  const wet = env.wet || 0;
  if (wet > 0) { ctx.fillStyle = vgrad(0, ys, ys + 260, [[0, M.skyB, 0.35 * wet], [1, M.skyB, 0]]); ctx.fillRect(0, ys, W, 260); }
  // slab joints: rows
  ctx.strokeStyle = rgba('#4f4a52', 0.45); ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const y of PAVE_ROWS) { const [, sy] = paveScreen(cam, 0, y); if (sy > ys && sy < H + 5) { ctx.moveTo(0, sy); ctx.lineTo(W, sy); } }
  ctx.stroke();
  // joints across rows (staggered), following per-row parallax so they converge in depth
  ctx.beginPath();
  for (let i = 0; i < PAVE_ROWS.length - 1; i++) {
    const y0 = PAVE_ROWS[i], y1 = PAVE_ROWS[i + 1];
    const [, s0] = paveScreen(cam, 0, y0), [, s1] = paveScreen(cam, 0, y1);
    if (s0 > H) break;
    const step = 230, off = i % 2 ? step / 2 : 0;
    for (let x = -4000 + off; x < 4000; x += step) {
      const [a] = paveScreen(cam, x, y0), [b] = paveScreen(cam, x, y1);
      if ((a < -50 && b < -50) || (a > W + 50 && b > W + 50)) continue;
      ctx.moveTo(a, s0); ctx.lineTo(b, s1);
    }
  }
  ctx.stroke();
  // warm lamp reflections on wet stone
  if (wet > 0.05) {
    LAMPS.forEach((lx, i) => {
      const lit = env.lampLit ? env.lampLit(i) : (env.lamps || 0);
      if (lit < 0.03) return;
      for (const sx of [-70, 70]) {
        const [x0, y0] = toScreen(cam, lx + sx * 1.12, -10, 0.85), [, y1] = paveScreen(cam, 0, 520), x1 = x0;
        // a soft, rippling smear of light rather than a hard bar
        const len = (y1 - y0) * 0.75, ww = 26 * (1 + (cam.z - 1) * 0.85);
        for (let j = 0; j < 9; j++) {
          const yy = y0 + len * (j + 0.5) / 9, k = 1 - j / 9;
          blob(sprite('refl', 64, [[0, '#ffcf80', 0.8], [1, '#ffcf80', 0]]), x0 + 7 * Math.sin(t * 2.3 + j * 1.7 + lx), yy, ww * (0.8 + 0.5 * j / 9), 0.28 * lit * wet * k);
        }
      }
    });
  }
  // puddles with rain ripples
  const rain = env.rain || 0;
  if (rain > 0.02) {
    for (let k = 0; k < 90; k++) {
      const per = 0.55, ph = hash(k, 17) * per, cyc = Math.floor((t + ph) / per), age = ((t + ph) % per) / per;
      const wx = -2000 + hash(k, cyc, 1) * 4000, wy = -20 + Math.pow(hash(k, cyc, 2), 1.6) * 900;
      const [sx, sy] = paveScreen(cam, wx, wy);
      if (sx < -40 || sx > W + 40 || sy > H + 20) continue;
      const sc = cam.z * paveF(wy), r = (2 + 16 * age) * sc;
      ctx.strokeStyle = rgba('#e8eef5', 0.45 * rain * (1 - age)); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.3, 0, 0, TAU); ctx.stroke();
    }
  }
}

function drawEmbankment(cam, t, env) {
  const M = env.M;
  drawSky(cam, t, M, env);
  drawFarBank(cam, t, M, env);
  drawRiver(cam, t, M, env);
  drawParapet(cam, t, M, env);
  drawPavement(cam, t, M, env);
  drawLamps(cam, t, env);
  layer(cam, 1, 1); // leave the subject-plane transform active
}

// ---------------------------------------------------------------- the room by the window (screen space)
function drawRoom(t, dayPhase, calPage, rain) {
  const night = 0.5 - 0.5 * Math.cos(TAU * dayPhase);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = vgrad(0, 0, H, [[0, mixc('#efd9bd', '#3b3556', night * 0.8)], [1, mixc('#e1c7a5', '#2c2742', night * 0.8)]]);
  ctx.fillRect(0, 0, W, H);
  // wallpaper stripes
  ctx.fillStyle = rgba('#ffffff', 0.08);
  for (let x = 0; x < W; x += 90) ctx.fillRect(x, 0, 30, H);
  // window
  const wx0 = 150, wy0 = 330, wx1 = 930, wy1 = 1210;
  ctx.save();
  ctx.beginPath(); ctx.rect(wx0, wy0, wx1 - wx0, wy1 - wy0); ctx.clip();
  ctx.fillStyle = vgrad(0, wy0, wy1, [[0, mixc('#9fb4c9', '#141a3c', night)], [1, mixc('#d8dee4', '#3a3f6c', night)]]);
  ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
  // sun and moon on an arc
  const ang = TAU * dayPhase;
  const sx = 540 + 340 * Math.sin(ang), sy = 1000 - 520 * Math.cos(ang);
  blob(sprite('sun', 128, [[0, '#fff6cf', 1], [0.35, '#fff1b8', 0.9], [1, '#ffe9a0', 0]]), sx, sy, 110, clamp(1 - night * 1.6));
  const mx = 540 - 340 * Math.sin(ang), my = 1000 + 520 * Math.cos(ang);
  circle(mx, my, 34, rgba('#f4f1dc', clamp((night - 0.35) * 2)));
  for (let k = 0; k < 40; k++) circle(wx0 + hash(k, 1) * 780, wy0 + hash(k, 2) * 500, 1.5 + hash(k, 3) * 1.5, rgba('#fff6d8', clamp((night - 0.5) * 2) * (0.5 + 0.5 * Math.sin(t * 3 + k))));
  for (let i = 0; i < 5; i++) cloudShape(wx0 + ((i * 260 + t * 140) % 1100) - 140, wy0 + 160 + 90 * (i % 3), 70, '#ffffff', 0.32 - 0.2 * night);
  // roofs and chimneys across the street
  ctx.fillStyle = rgba(mixc('#7e8aa4', '#22284a', night));
  ctx.beginPath(); ctx.moveTo(wx0, wy1);
  for (let k = 0; k < 9; k++) { const x = wx0 + k * 100, h = 150 + 70 * hash(k, 3); ctx.lineTo(x, wy1 - h); ctx.lineTo(x + 100, wy1 - h); }
  ctx.lineTo(wx1, wy1); ctx.fill();
  for (let k = 0; k < 22; k++) {
    const x = wx0 + 16 + k * 36, y = wy1 - 70 - 60 * hash(k, 8);
    if (hash(k, Math.floor(t * 1.7)) < 0.25 + 0.65 * night) { ctx.fillStyle = rgba('#ffd98a', 0.3 + 0.7 * night); ctx.fillRect(x, y, 12, 16); }
  }
  // rain on the glass: streaks outside + drops sliding on the pane
  ctx.strokeStyle = rgba('#e6eef5', 0.4 * rain); ctx.lineWidth = 2;
  ctx.beginPath();
  for (let k = 0; k < 90; k++) {
    const sp = 1100 + 500 * hash(k, 2), y = ((hash(k, 1) * 1000 + t * sp) % 1000) + wy0 - 60, x = wx0 + hash(k, 3) * 780;
    ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 36);
  }
  ctx.stroke();
  for (let k = 0; k < 45; k++) {
    const x = wx0 + hash(k, 21) * 780, sp = 15 + 60 * hash(k, 23);
    const y = wy0 + ((hash(k, 22) * 900 + t * sp) % 900), r = 5 + 5 * hash(k, 24);
    ctx.fillStyle = rgba('#eef5fb', 0.55 * rain);
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#eef5fb', 0.25 * rain); ctx.fillRect(x - 1.5, y - 40 * hash(k, 25), 3, 40 * hash(k, 25));
  }
  ctx.restore();
  // frame + sill + curtains
  const frameC = mixc('#fbf6ee', '#5d5878', night * 0.8);
  ctx.fillStyle = rgba(frameC);
  ctx.fillRect(wx0 - 34, wy0 - 34, wx1 - wx0 + 68, 34); ctx.fillRect(wx0 - 34, wy1, wx1 - wx0 + 68, 30);
  ctx.fillRect(wx0 - 34, wy0, 34, wy1 - wy0); ctx.fillRect(wx1, wy0, 34, wy1 - wy0);
  ctx.fillRect(532, wy0, 16, wy1 - wy0); ctx.fillRect(wx0, 760, wx1 - wx0, 16);
  ctx.fillStyle = rgba(mixc('#ffffff', '#6e6890', night * 0.8)); ctx.fillRect(wx0 - 80, wy1 + 20, wx1 - wx0 + 160, 44);
  for (const sd of [-1, 1]) {
    const x = 540 + sd * 470;
    ctx.fillStyle = rgba(mixc('#e98c7f', '#6c4b6e', night * 0.75));
    ctx.beginPath(); ctx.moveTo(x - 110 * sd, 250);
    ctx.bezierCurveTo(x - 50 * sd, 700, x - 120 * sd, 1100, x - 40 * sd, 1400);
    ctx.lineTo(x + 160 * sd, 1400); ctx.lineTo(x + 160 * sd, 250); ctx.fill();
  }
  ctx.fillStyle = rgba('#8a5a44'); ctx.fillRect(40, 232, 1000, 24);
  // calendar
  ctx.save(); ctx.translate(890, 1330);
  ctx.fillStyle = rgba(mixc('#ffffff', '#8c88a8', night * 0.6)); ctx.beginPath(); ctx.roundRect(-80, -100, 160, 200, 10); ctx.fill();
  ctx.fillStyle = rgba('#de4a3e'); ctx.beginPath(); ctx.roundRect(-80, -100, 160, 46, [10, 10, 0, 0]); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '30px Wenkai'; ctx.textAlign = 'center'; ctx.fillText('11月', 0, -66);
  const day = Math.floor(calPage), flip = calPage - day;
  ctx.fillStyle = '#3a2c3a'; ctx.font = '92px Wenkai'; ctx.fillText(String(day), 0, 62);
  if (flip > 0.55) {
    const k = E.inOut((flip - 0.55) / 0.45);
    ctx.fillStyle = rgba('#f4f4f4');
    ctx.beginPath(); ctx.moveTo(-80, -54); ctx.lineTo(80, -54); ctx.lineTo(80 - 30 * k, 100 - 160 * k); ctx.lineTo(-80 + 50 * k, 100 - 150 * k); ctx.fill();
    ctx.fillStyle = '#3a2c3a'; ctx.globalAlpha = 1 - k; ctx.fillText(String(day), 0, 62 - 80 * k); ctx.globalAlpha = 1;
  }
  ctx.restore();
  return night;
}

// ---------------------------------------------------------------- water close-up (screen space)
function drawWaterClose(t, M, drift) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = vgrad(0, 0, H, [[0, mixc(M.rivT, '#9aa7b4', 0.35)], [1, mixc(M.rivB, '#1e2a3c', 0.45)]]);
  ctx.fillRect(0, 0, W, H);
  for (let j = 0; j < 26; j++) {
    const f = j / 22, y = f * H - (drift % 90), amp = 8 + 20 * f;
    ctx.strokeStyle = rgba('#dfe6ee', (0.08 + 0.12 * (0.5 + 0.5 * Math.sin(t * 0.7 + j)))); ctx.lineWidth = 5 + 10 * f;
    ctx.beginPath();
    for (let x = -20; x <= W + 40; x += 30) {
      const yy = y + amp * Math.sin(x * 0.011 + t * (0.8 + 0.3 * f) + j * 1.7);
      x === -20 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // lead-grey glints
  for (let j = 0; j < 40; j++) {
    const x = hash(j, 4) * W, y = ((hash(j, 5) * (H + 200) - drift * 1.2 + t * 18) % (H + 200) + H + 200) % (H + 200) - 100;
    const ln = 30 + 80 * hash(j, 6), a = 0.25 * (0.5 + 0.5 * Math.sin(t * 2 + j * 3));
    ctx.strokeStyle = rgba('#f3f6fa', a); ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ln, y); ctx.stroke();
  }
}

// ---------------------------------------------------------------- bokeh backdrop (for close-ups)
function drawBokeh(t, M, warm = 0.5, n = 18, seed = 1, yRange = [200, 1500]) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = vgrad(0, 0, H, [[0, mixc(M.skyT, M.skyB, 0.35)], [0.62, M.skyB], [0.63, mixc(M.rivT, M.skyB, 0.4)], [1, M.rivB]]);
  ctx.fillRect(0, 0, W, H);
  const sw = sprite('bokehW', 128, [[0, '#ffe2aa', 0.9], [0.75, '#ffe2aa', 0.55], [1, '#ffe2aa', 0]]);
  const sc = sprite('bokehC', 128, [[0, '#eef2ff', 0.8], [0.75, '#eef2ff', 0.45], [1, '#eef2ff', 0]]);
  for (let i = 0; i < n; i++) {
    const x = ((hash(i, seed, 1) * 1400 + t * 8 * (0.5 + hash(i, seed, 2))) % 1400) - 160;
    const y = yRange[0] + hash(i, seed, 3) * (yRange[1] - yRange[0]);
    const r = 45 + 100 * hash(i, seed, 4);
    blob(hash(i, seed, 5) < warm ? sw : sc, x, y, r, 0.22 + 0.18 * hash(i, seed, 6));
  }
}
