// Typography: subtitles that resolve character by character out of a blur, glyph sampling for particle text, HUD.
'use strict';
const SUB_FONT = '400 50px Serif', SUB_Y = 1462;
const CLAUSES = TIMING.sentences.flatMap(s => s.clauses);
const SUB_SKIP = new Set(); // clauses shown as particle typography instead
function spaced(c, text, x, y, sp, align = 'center') {
  const ws = [...text].map(ch => c.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const out = [];
  [...text].forEach((ch, i) => { out.push([ch, cx, ws[i]]); cx += ws[i] + sp; });
  return out;
}
function drawSubs(c, T) {
  CLAUSES.forEach((cl, i) => {
    if (SUB_SKIP.has(cl.text)) return;
    const next = CLAUSES[i + 1];
    const t0 = cl.start - 0.12, t1 = next && next.start - cl.end < 0.4 ? next.start - 0.32 : cl.end + 0.25;
    if (T < t0 || T > t1 + 0.3) return;
    const out = 1 - P(T, t1, t1 + 0.28, E.inOut);
    resetCtx(c);
    c.font = SUB_FONT; c.textBaseline = 'middle';
    const chars = spaced(c, cl.text, RW / 2, SUB_Y, 4);
    chars.forEach(([ch, x], k) => {
      const ta = t0 + k * 0.045, a = P(T, ta, ta + 0.38, E.out) * out;
      if (a <= 0.003) return;
      const bl = (1 - P(T, ta, ta + 0.42, E.out)) * 7 + (1 - out) * 4;
      c.filter = bl > 0.3 ? `blur(${bl.toFixed(1)}px)` : 'none';
      c.globalAlpha = a;
      c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 14; c.shadowOffsetY = 2;
      c.fillStyle = '#f4f1ea';
      c.fillText(ch, x, SUB_Y - 8 * (1 - P(T, ta, ta + 0.5, E.out)));
    });
    c.filter = 'none'; c.globalAlpha = 1;
  });
}
// sample a text's pixels: points in pixel units relative to the text centre, ordered left to right
function glyphPoints(text, px, step, weight = 600, spacing = 0.08) {
  const n = [...text].length, w = Math.ceil(px * (n + 1) * (1 + spacing)), h = Math.ceil(px * 1.6);
  const [cv, g] = canvas2d(w, h);
  g.font = `${weight} ${px}px Serif`; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  const chars = spaced(g, text, w / 2, h / 2, px * spacing);
  chars.forEach(([ch, x]) => g.fillText(ch, x, h / 2));
  const d = g.getImageData(0, 0, w, h).data, pts = [];
  let k = 0;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const jx = (hash(k, 1) - 0.5) * step * 0.8, jy = (hash(k, 2) - 0.5) * step * 0.8; k++;
    const xi = Math.min(w - 1, Math.max(0, Math.round(x + jx))), yi = Math.min(h - 1, Math.max(0, Math.round(y + jy)));
    const a = d[(yi * w + xi) * 4 + 3];
    if (a > 110) pts.push([xi - w / 2, yi - h / 2, a / 255, hash(k, 3)]);
  }
  pts.sort((p, q) => p[0] - q[0]);
  return pts;
}
// thin HUD label
function hudText(c, text, x, y, size, a, opt = {}) {
  resetCtx(c);
  c.font = `${opt.weight || 300} ${size}px Serif`; c.textBaseline = 'middle';
  c.globalAlpha = a; c.fillStyle = opt.col || '#eef2f7';
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 10;
  spaced(c, text, x, y, opt.sp || 0, opt.align || 'left').forEach(([ch, cx]) => c.fillText(ch, cx, y));
  c.globalAlpha = 1;
}
