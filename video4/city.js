// The far bank of the Neva, painted once into two textures:
//   CITY0  rgb = facade albedo (premultiplied), a = coverage
//   CITY1  r = window id (0 = no window), g = gilding mask, b = floodlight mask
// x in [-800, 800] m maps to the texture width, height 0..200 m above the quay maps to its height.
'use strict';
const CITY = { W: 8192, H: 1024, X0: -800, X1: 800, HM: 200 };
CITY.ppm = CITY.W / (CITY.X1 - CITY.X0);
function buildCity() {
  const { W, H } = CITY, ppm = CITY.ppm;
  const [c0, g0] = canvas2d(W, H), [c1, g1] = canvas2d(W, H);
  g1.fillStyle = '#000'; g1.fillRect(0, 0, W, H);
  const X = x => (x - CITY.X0) * ppm, Y = h => H - h * ppm;
  let seed = 11;
  const rnd = () => hash(seed++, 77);
  const col = c => `rgb(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0})`;
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const rect = (g, x0, h0, x1, h1, fill) => { g.fillStyle = fill; const a = Math.round(X(x0)), b = Math.round(X(x1)), t = Math.round(Y(h1)), u = Math.round(Y(h0)); g.fillRect(a, t, b - a, u - t); };
  const winRect = (x0, h0, x1, h1, id) => { const v = Math.max(1, Math.round(id * 255)); rect(g1, x0, h0, x1, h1, `rgb(${v},0,0)`); };
  const PAL = [[0.78, 0.62, 0.38], [0.55, 0.70, 0.62], [0.58, 0.66, 0.76], [0.80, 0.56, 0.50], [0.84, 0.79, 0.68], [0.62, 0.40, 0.33], [0.66, 0.66, 0.66], [0.86, 0.74, 0.55]];

  // background layer: taller, hazier blocks far behind the river front
  for (let x = CITY.X0; x < CITY.X1;) {
    const w = 18 + 40 * rnd(), h = 26 + 22 * rnd() + (rnd() < 0.08 ? 25 : 0);
    const c = mixc([0.42, 0.46, 0.55].map(v => v * 255), PAL[rnd() * 8 | 0].map(v => v * 255), 0.35).map(v => v / 255);
    rect(g0, x, 0, x + w, h, col(c));
    for (let fl = 4; fl + 2 < h; fl += 3.6) for (let wx = x + 1.5; wx + 1.2 < x + w; wx += 3.4) if (rnd() < 0.5) winRect(wx, fl, wx + 1.0, fl + 1.5, 0.05 + 0.95 * rnd());
    x += w;
  }
  // a front building with storeys, windows, cornice and roof
  function building(x, w, h, c, opt = {}) {
    rect(g0, x, 0, x + w, h, col(c));
    // rusticated ground floor
    rect(g0, x, 0, x + w, 4.2, col(shade(c, 0.82)));
    for (let k = 0.7; k < 4.2; k += 0.7) rect(g0, x, k, x + w, k + 0.12, col(shade(c, 0.66)));
    const fh = opt.fh || 3.6, ww = opt.ww || 1.35, sp = opt.sp || 3.3;
    const nCol = Math.max(1, Math.floor((w - 1.5) / sp)), x0 = x + (w - (nCol - 1) * sp) / 2;
    // pilasters
    if (opt.pil) for (let k = 0; k <= nCol; k += 2) rect(g0, x0 - sp / 2 + k * sp - 0.35, 4.2, x0 - sp / 2 + k * sp + 0.35, h - 1.4, col(shade(c, 1.12)));
    for (let fl = 0, y = 1.1; y + 2 < h - 1.6; fl++, y += fh) {
      rect(g0, x, y + fh - 0.5, x + w, y + fh - 0.38, col(shade(c, 0.9)));
      for (let k = 0; k < nCol; k++) {
        const wx = x0 + k * sp - ww / 2, wh = fl === 0 ? 2.4 : fl === 1 ? 2.5 : 2.0;
        rect(g0, wx - 0.18, y + 0.5, wx + ww + 0.18, y + 0.5 + wh + 0.25, col(shade(c, 1.15))); // frame
        rect(g0, wx, y + 0.55, wx + ww, y + 0.5 + wh, col([0.07, 0.08, 0.1]));
        if (rnd() < (opt.lit || 0.78)) winRect(wx, y + 0.55, wx + ww, y + 0.5 + wh, 0.05 + 0.95 * rnd());
      }
    }
    // cornice and roof
    rect(g0, x - 0.3, h - 1.4, x + w + 0.3, h - 0.9, col(shade(c, 1.2)));
    rect(g0, x - 0.3, h - 1.6, x + w + 0.3, h - 1.4, col(shade(c, 0.6)));
    rect(g0, x, h - 0.9, x + w, h, col(shade(c, 0.95)));
    g0.fillStyle = col([0.2, 0.22, 0.24]);
    g0.beginPath(); g0.moveTo(X(x), Y(h)); g0.lineTo(X(x + 1.5), Y(h + 2.2)); g0.lineTo(X(x + w - 1.5), Y(h + 2.2)); g0.lineTo(X(x + w), Y(h)); g0.fill();
    for (let k = 0; k < w / 12; k++) if (rnd() < 0.6) { const cx = x + 3 + rnd() * (w - 6); rect(g0, cx, h, cx + 0.8, h + 3.2 + rnd(), col([0.22, 0.2, 0.2])); }
    if (opt.ped) { // central pediment
      const cx = x + w / 2, pw = Math.min(w * 0.35, 16);
      g0.fillStyle = col(shade(c, 1.1)); g0.beginPath(); g0.moveTo(X(cx - pw / 2), Y(h - 0.9)); g0.lineTo(X(cx), Y(h + 3.5)); g0.lineTo(X(cx + pw / 2), Y(h - 0.9)); g0.fill();
    }
  }
  function goldPath(g, pts, fill) { g.beginPath(); pts.forEach(([x, h], i) => i ? g.lineTo(X(x), Y(h)) : g.moveTo(X(x), Y(h))); g.closePath(); g.fillStyle = fill; g.fill(); }
  function gilded(pts) { goldPath(g0, pts, col([0.85, 0.66, 0.3])); goldPath(g1, pts, 'rgb(0,255,0)'); }
  function onion(cx, base, r, hgt) {
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      const u = k / 24, a = u * Math.PI;
      const rr = r * (Math.sin(a) * (1.15 - 0.5 * u) + 0.05);
      pts.push([cx + rr, base + hgt * u]);
    }
    pts.push([cx, base + hgt * 1.25]);
    for (let k = 24; k >= 0; k--) { const u = k / 24, a = u * Math.PI, rr = r * (Math.sin(a) * (1.15 - 0.5 * u) + 0.05); pts.push([cx - rr, base + hgt * u]); }
    gilded(pts);
    rect(g0, cx - 0.12, base + hgt * 1.2, cx + 0.12, base + hgt * 1.2 + 3, col([0.85, 0.66, 0.3])); rect(g1, cx - 0.12, base + hgt * 1.2, cx + 0.12, base + hgt * 1.2 + 3, 'rgb(0,255,0)');
  }
  const flood = (x0, h0, x1, h1, a) => { const gr = g1.createLinearGradient(0, Y(h0), 0, Y(h1)); gr.addColorStop(0, `rgba(0,0,255,${a})`); gr.addColorStop(1, 'rgba(0,0,255,0)'); g1.globalCompositeOperation = 'lighter'; g1.fillStyle = gr; g1.fillRect(X(x0), Y(h1), X(x1) - X(x0), Y(h0) - Y(h1)); g1.globalCompositeOperation = 'source-over'; };

  // river front, skipping the landmark plots
  const plots = [[-300, -10], [160, 320], [-560, -470]];
  for (let x = CITY.X0; x < CITY.X1;) {
    const p = plots.find(([a, b]) => x >= a && x < b);
    if (p) { x = p[1]; continue; }
    const nxt = plots.filter(([a]) => a > x).reduce((m, [a]) => Math.min(m, a), CITY.X1);
    let w = Math.min(28 + 50 * rnd(), nxt - x);
    if (nxt - x - w < 14) w = nxt - x;
    const h = 17 + 8 * rnd();
    building(x, w, h, PAL[rnd() * 8 | 0], { pil: rnd() < 0.4, ped: w > 45 && rnd() < 0.6 });
    x += w;
  }
  // fortress wall + cathedral with the gilded needle spire
  rect(g0, -300, 0, -10, 9, col([0.42, 0.3, 0.28]));
  for (let x = -296; x < -14; x += 6.5) rect(g0, x, 2.5, x + 1.2, 4.0, col([0.1, 0.08, 0.08]));
  rect(g0, -300, 8.4, -10, 9, col([0.55, 0.42, 0.38]));
  building(-205, 82, 28, [0.86, 0.74, 0.62], { pil: true, fh: 6, ww: 1.8, sp: 5, lit: 0.25 });
  const tx = -128;
  rect(g0, tx - 9, 0, tx + 9, 46, col([0.86, 0.75, 0.62])); rect(g0, tx - 6.5, 46, tx + 6.5, 58, col([0.86, 0.75, 0.62]));
  rect(g0, tx - 4.5, 58, tx + 4.5, 66, col([0.84, 0.73, 0.6]));
  for (const [y0, w0] of [[30, 3], [48, 2.2], [59.5, 1.6]]) for (const s of [-1, 1]) rect(g0, tx + s * w0 - 0.8, y0, tx + s * w0 + 0.8, y0 + 6, col([0.12, 0.1, 0.1]));
  gilded([[tx - 4.5, 66], [tx - 3.2, 72], [tx - 1.2, 76], [tx - 0.5, 110], [tx, 121], [tx + 0.5, 110], [tx + 1.2, 76], [tx + 3.2, 72], [tx + 4.5, 66]]);
  gilded([[tx - 1.6, 121.5], [tx, 124], [tx + 1.6, 121.5], [tx + 0.3, 120], [tx - 0.3, 120]]); // the angel, a glint
  rect(g0, tx - 0.1, 121, tx + 0.1, 127, col([0.85, 0.66, 0.3])); rect(g1, tx - 0.1, 121, tx + 0.1, 127, 'rgb(0,255,0)');
  onion(-170, 28, 4.2, 9);
  flood(-205, 0, -40, 70, 0.75); flood(tx - 9, 0, tx + 9, 125, 0.9);
  // the great gilded dome on a colonnaded drum
  const dx = 240;
  building(170, 140, 30, [0.66, 0.65, 0.63], { pil: true, fh: 7, ww: 2, sp: 6, lit: 0.3, ped: true });
  rect(g0, dx - 24, 30, dx + 24, 44, col([0.62, 0.61, 0.6]));
  rect(g0, dx - 19, 44, dx + 19, 66, col([0.6, 0.6, 0.58]));
  for (let k = -9; k <= 9; k++) rect(g0, dx + k * 2 - 0.45, 46, dx + k * 2 + 0.45, 64, col([0.76, 0.75, 0.72]));
  rect(g0, dx - 20, 64, dx + 20, 67, col([0.7, 0.69, 0.66]));
  const dome = []; for (let k = 0; k <= 32; k++) { const a = Math.PI * k / 32; dome.push([dx - 19 * Math.cos(a), 67 + 21 * Math.sin(a) ** 0.85]); }
  gilded(dome);
  rect(g0, dx - 3.4, 86, dx + 3.4, 95, col([0.62, 0.61, 0.6]));
  const lan = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; lan.push([dx - 3.6 * Math.cos(a), 95 + 4 * Math.sin(a)]); }
  gilded(lan); rect(g0, dx - 0.15, 99, dx + 0.15, 104, col([0.85, 0.66, 0.3])); rect(g1, dx - 0.15, 99, dx + 0.15, 104, 'rgb(0,255,0)');
  flood(170, 0, 310, 100, 0.85);
  // a church with five onion domes
  building(-560, 90, 22, [0.82, 0.7, 0.58], { lit: 0.4 });
  rect(g0, -527, 22, -503, 36, col([0.84, 0.76, 0.66]));
  onion(-515, 36, 5.5, 11); onion(-532, 28, 3, 6); onion(-498, 28, 3, 6);
  flood(-560, 0, -470, 55, 0.6);
  // distant tall chimney and a radio mast for scale
  rect(g0, 520, 0, 523, 58, col([0.45, 0.44, 0.46])); rect(g0, -700, 0, -699.3, 70, col([0.4, 0.4, 0.42]));

  CITY.tex0 = canvasTexture(c0, true, gl.REPEAT);
  CITY.tex1 = canvasTexture(c1, true, gl.REPEAT);
  for (const t of [CITY.tex0, CITY.tex1]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  CITY.c0 = c0; CITY.c1 = c1;
}
