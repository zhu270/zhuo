// Figures painted into 2D canvases and used as billboards: the girl and the passer-by (the V3 rigs re-coloured as
// silhouettes), an embankment lamp post, and a face in profile for the macro shot.
'use strict';
const SIL = {
  coat: '#1c1826', coatSh: '#161320', coatDk: '#110f19', hair: '#0e0c13', hairHi: '#1c1824', skin: '#1d1720', skinSh: '#19141c',
  scarf: '#6a1a2a', scarfSh: '#521322', scarfHi: '#80243a', tights: '#120f17', boot: '#110d12', bootHi: '#1b161c', mitten: '#1c1826',
  eye: '#141017', iris: '#141017', mouth: '#1d1720', tongue: '#1d1720', blush: '#1d1720', nose: '#1d1720',
};
const SIL_BA = {
  coat: '#1d1824', coatSh: '#17131d', coatHi: '#241e2c', fur: '#231d22', furHi: '#2a2329', furSh: '#1a1519',
  skin: '#2e2530', skinSh: '#272029', boot: '#100d11', glove: '#18131a', bag: '#1a1416', shawl: '#4a3220', cheek: '#2e2530',
};
function styleLum(s) {
  if (typeof s !== 'string') return 0;
  let r, g, b;
  if (s[0] === '#') { const n = parseInt(s.slice(1, 7), 16); r = n >> 16 & 255; g = n >> 8 & 255; b = n & 255; }
  else { const m = s.match(/[\d.]+/g); if (!m) return 0; [r, g, b] = m.map(Number); }
  return (0.3 * r + 0.55 * g + 0.15 * b) / 255;
}
function withPalette(pal, over, fn) {
  const saved = {}; for (const k in over) { saved[k] = pal[k]; pal[k] = over[k]; }
  const ell = ellipse, face = drawFace, spk = sparkleStar, cir = circle;
  circle = (x, y, r, fill) => { if (typeof fill === 'string' && (fill.startsWith('rgba(255') || fill === '#ffffff')) return; cir(x, y, r, fill); };
  ellipse = (x, y, rx, ry, fill, rot) => { if (typeof fill === 'string' && fill.startsWith('rgba(30,25,45')) return; ell(x, y, rx, ry, fill, rot); };
  drawFace = () => {}; sparkleStar = () => {};
  const c = ctx, sf = c.fill, ss = c.stroke; // any light literal colour left in the rig becomes silhouette dark
  c.fill = function (...a) { if (styleLum(this.fillStyle) > 0.3) this.fillStyle = '#1a161d'; return sf.apply(this, a); };
  c.stroke = function (...a) { if (styleLum(this.strokeStyle) > 0.3) this.strokeStyle = '#1a161d'; return ss.apply(this, a); };
  try { fn(); } finally { for (const k in saved) pal[k] = saved[k]; ellipse = ell; drawFace = face; sparkleStar = spk; circle = cir; delete c.fill; delete c.stroke; }
}
class Figure {
  // w, h canvas px; (ox, oy) = canvas px of the ground point; ppm = canvas px per metre
  constructor(w, h, ox, oy, ppm) {
    [this.cv, this.g] = canvas2d(w, h);
    this.w = w; this.h = h; this.ox = ox; this.oy = oy; this.ppm = ppm;
    this.tex = canvasTexture(this.cv);
  }
  paint(fn) {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.w, this.h);
    const saved = ctx; ctx = g;
    g.translate(this.ox, this.oy);
    try { fn(g); } finally { ctx = saved; }
    updateCanvasTexture(this.tex, this.cv);
    return this;
  }
  bill(pos, o = {}) {
    return Object.assign({ tex: this.tex, tw: this.w, th: this.h, pos, w: this.w / this.ppm, h: this.h / this.ppm,
      anchor: [this.ox / this.w, this.oy / this.h], mode: 'cyl' }, o);
  }
  // world position of a canvas point (relative to the ground point) for a cylindrical billboard seen by cam
  world(cam, pos, cx, cy) {
    const R = Math.hypot(cam.f[0], cam.f[2]) < 1e-3 ? cam.r : v3.norm([-cam.f[2], 0, cam.f[0]]);
    return v3.add(v3.add(pos, v3.mul(R, cx / this.ppm)), [0, -cy / this.ppm, 0]);
  }
}
// the girl: V3 rig units are ~333 per metre (1.62 m tall)
const GIRL_PPM = 333;
function paintGirl(fig, p, ropes) { fig.paint(() => withPalette(G, SIL, () => { p.x = 0; p.y = 0; p.s = 1; p.sparkle = 0; drawGirl(p, ropes); })); }
function paintBabushka(fig, p) { fig.paint(() => withPalette(BA, SIL_BA, () => { p.x = 0; p.y = 0; p.s = 1; drawBabushka(p); })); }

// ---------------------------------------------------------------- lamp post (5.2 m, lantern centre at 4.7 m)
const LAMP_H = 4.7;
function makeLampPost() {
  const ppm = 200, f = new Figure(220, 1100, 110, 1080, ppm);
  f.paint(g => {
    const Y = m => -m * ppm, iron = '#17141b', ironHi = '#2a2530';
    g.fillStyle = iron;
    // plinth
    g.fillRect(-34, Y(0.55), 68, 0.55 * ppm); g.fillRect(-40, Y(0.12), 80, 0.12 * ppm); g.fillRect(-38, Y(0.62), 76, 0.08 * ppm);
    // tapering column with fluting
    g.beginPath(); g.moveTo(-17, Y(0.62)); g.lineTo(-11, Y(3.9)); g.lineTo(11, Y(3.9)); g.lineTo(17, Y(0.62)); g.closePath(); g.fill();
    g.strokeStyle = ironHi; g.lineWidth = 1.5;
    for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(k * 22, Y(0.8)); g.lineTo(k * 14, Y(3.7)); g.stroke(); }
    for (const [m, w] of [[1.3, 24], [3.9, 22], [4.05, 30]]) g.fillRect(-w, Y(m) - 6, 2 * w, 12);
    // scrolls under the lantern
    g.lineWidth = 6; g.strokeStyle = iron;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, Y(4.0)); g.quadraticCurveTo(s * 46, Y(4.05), s * 40, Y(4.28)); g.arc(s * 33, Y(4.28), 7, 0, TAU); g.stroke(); }
    // lantern: cone, glass, cap, finial
    g.fillStyle = iron;
    g.beginPath(); g.moveTo(-14, Y(4.18)); g.lineTo(-38, Y(4.36)); g.lineTo(38, Y(4.36)); g.lineTo(14, Y(4.18)); g.fill();
    const gl1 = g.createRadialGradient(0, Y(4.66), 4, 0, Y(4.66), 60); gl1.addColorStop(0, '#fff6e0'); gl1.addColorStop(0.5, '#ffd28a'); gl1.addColorStop(1, '#e8893a');
    g.fillStyle = gl1; g.beginPath(); g.moveTo(-36, Y(4.36)); g.lineTo(-46, Y(5.0)); g.lineTo(46, Y(5.0)); g.lineTo(36, Y(4.36)); g.fill();
    g.strokeStyle = iron; g.lineWidth = 4;
    for (const x of [-41, 0, 41]) { g.beginPath(); g.moveTo(x * 0.85, Y(4.36)); g.lineTo(x, Y(5.0)); g.stroke(); }
    g.fillStyle = iron;
    g.beginPath(); g.moveTo(-52, Y(5.0)); g.lineTo(0, Y(5.22)); g.lineTo(52, Y(5.0)); g.fill();
    g.fillRect(-3, Y(5.4), 6, 0.2 * ppm); g.beginPath(); g.arc(0, Y(5.42), 6, 0, TAU); g.fill();
  });
  return f;
}

// ---------------------------------------------------------------- the face in profile (macro shot)
// canvas 1000 x 1000, ground point = neck base (500, 1000); returns lash tip points (canvas coords) for frost/droplets
function paintProfile(fig, o) {
  const tips = [];
  fig.paint(g => {
    g.translate(-500, -1000);
    g.translate(560, 560); g.rotate(-0.16 - 0.04 * (o.look || 0)); g.translate(-560, -560);
    // hair mass behind, with a few loose strands
    g.fillStyle = '#0d0b12';
    g.beginPath(); g.moveTo(640, 262);
    g.bezierCurveTo(600, 120, 330, 95, 245, 300); g.bezierCurveTo(205, 420, 250, 700, 180, 980); g.lineTo(470, 1000);
    g.bezierCurveTo(500, 860, 520, 760, 540, 700); g.closePath(); g.fill();
    g.strokeStyle = '#0d0b12'; g.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      const a = k / 8, sw = 6 * Math.sin((o.t || 0) * 1.3 + k);
      g.lineWidth = 3 + 3 * hash(k, 9);
      g.beginPath(); g.moveTo(300 + 40 * a, 300 + 400 * a);
      g.bezierCurveTo(220 + sw, 420 + 380 * a, 170 - 30 * a + sw * 2, 600 + 300 * a, 120 - 40 * a + sw * 3, 760 + 260 * a); g.stroke();
    }
    // face
    const fg = g.createLinearGradient(380, 0, 700, 0);
    fg.addColorStop(0, '#120f16'); fg.addColorStop(0.55, '#1f1820'); fg.addColorStop(1, '#3a2629');
    g.fillStyle = fg;
    g.beginPath(); g.moveTo(560, 170);
    g.bezierCurveTo(610, 185, 640, 240, 648, 330);   // forehead
    g.bezierCurveTo(652, 365, 660, 380, 652, 400);   // brow
    g.bezierCurveTo(646, 418, 646, 428, 652, 446);   // bridge
    g.bezierCurveTo(672, 496, 700, 520, 704, 538);   // nose
    g.bezierCurveTo(708, 556, 690, 566, 668, 566);   // tip, underside
    g.bezierCurveTo(660, 572, 660, 588, 664, 600);   // philtrum
    g.bezierCurveTo(676, 610, 678, 620, 666, 628);   // upper lip
    g.bezierCurveTo(660, 632, 660, 638, 666, 644);   // lip line
    g.bezierCurveTo(674, 654, 668, 668, 652, 674);   // lower lip
    g.bezierCurveTo(642, 690, 648, 706, 662, 722);   // under lip to chin
    g.bezierCurveTo(674, 748, 650, 772, 610, 776);   // chin
    g.bezierCurveTo(580, 778, 560, 790, 556, 820);   // under the jaw
    g.lineTo(560, 1000); g.lineTo(380, 1000); g.lineTo(380, 300); g.closePath(); g.fill();
    if (o.red > 0) { // the cold nose turns red
      const rg = g.createRadialGradient(690, 540, 0, 690, 540, 70);
      rg.addColorStop(0, `rgba(190,40,45,${0.75 * o.red})`); rg.addColorStop(1, 'rgba(190,40,45,0)');
      g.save(); g.clip(); g.fillStyle = rg; g.fillRect(560, 440, 200, 200); g.restore();
    }
    // scarf at the neck
    g.fillStyle = '#5a1624';
    g.beginPath(); g.moveTo(330, 860); g.bezierCurveTo(450, 820, 560, 830, 640, 880); g.lineTo(660, 1000); g.lineTo(320, 1000); g.closePath(); g.fill();
    g.strokeStyle = '#41101b'; g.lineWidth = 5;
    for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(350 + k * 50, 870 - k * 4); g.lineTo(360 + k * 52, 1000); g.stroke(); }
    // hair over the forehead
    g.fillStyle = '#0d0b12';
    g.beginPath(); g.moveTo(330, 220); g.bezierCurveTo(420, 110, 590, 120, 640, 262); g.bezierCurveTo(575, 212, 505, 225, 470, 262);
    g.bezierCurveTo(420, 330, 410, 420, 430, 520); g.bezierCurveTo(445, 600, 420, 700, 400, 820); g.lineTo(360, 820); g.closePath(); g.fill();
    // eye (seen from the side) and lashes
    const ex = 606, ey = 438, open = o.blink === undefined ? 1 : o.blink;
    g.fillStyle = '#120e15';
    g.beginPath(); g.moveTo(ex - 22, ey); g.quadraticCurveTo(ex, ey - 12 * open, ex + 20, ey - 2); g.quadraticCurveTo(ex, ey + 6, ex - 22, ey); g.fill();
    g.strokeStyle = '#0c0a10'; g.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      const a = k / 8, bx = ex - 14 + a * 34, by = ey - 6 * open - 2;
      const len = (26 + 22 * Math.sin(Math.PI * (0.2 + 0.8 * a))) * (0.75 + 0.25 * open);
      const ang = -1.2 + 1.0 * a - 0.3 * (1 - open);
      const tx = bx + Math.cos(ang) * len + 6, ty = by + Math.sin(ang) * len;
      g.lineWidth = 3.2 - 1.2 * a;
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(ang - 0.5) * len * 0.6, by + Math.sin(ang - 0.5) * len * 0.6, tx, ty); g.stroke();
      const m = g.getTransform().transformPoint(new DOMPoint(tx, ty));
      tips.push([m.x - fig.ox, m.y - fig.oy]);
    }
    const nose = g.getTransform().transformPoint(new DOMPoint(696, 545)), mouth = g.getTransform().transformPoint(new DOMPoint(672, 636));
    fig.nose = [nose.x - fig.ox, nose.y - fig.oy]; fig.mouth = [mouth.x - fig.ox, mouth.y - fig.oy];
  });
  fig.tips = tips;
  return fig;
}
