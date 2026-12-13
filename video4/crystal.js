// A stellar dendrite snow crystal that grows: hexagonal core, six arms, side branches that sprout when the tip passes
// and sub-branches on those, with ridges. Painted per frame into a canvas and drawn as glowing, iridescent ice in 3D.
'use strict';
const CRYS = { S: 1024 };
CRYS.init = () => {
  [CRYS.cv, CRYS.g] = canvas2d(CRYS.S, CRYS.S);
  CRYS.tex = canvasTexture(CRYS.cv);
  CRYS.prog = program(BILL_VS, GLSL_HEAD + `
uniform sampler2D uTex; uniform float uGain, uSweep, uHue, uAlpha; uniform vec2 uSweepDir;
in vec2 vUV; out vec4 o;
void main(){
  vec4 c = texture(uTex, vUV);
  vec2 q = vUV - 0.5; float r = length(q);
  vec3 irid = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + r * 3.0 + uHue));
  float edge = c.g, body = c.r, ridge = c.b;
  vec3 col = vec3(0.75, 0.88, 1.0) * body * 0.35 + mix(vec3(1.0), irid, 0.45) * edge * 0.9 + vec3(1.0, 0.97, 0.9) * ridge;
  float s = dot(q, uSweepDir) - uSweep;
  col += vec3(1.0, 0.9, 0.75) * exp(-s * s * 900.0) * (edge + ridge) * 6.0;
  o = vec4(col * uGain * uAlpha, 0.0);
}`, 'crystal');
};
function crystalPaint(gr, seed = 3) {
  const g = CRYS.g, S = CRYS.S, c = S / 2, R = S * 0.46;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const rnd = k => hash(seed, k);
  const rc = 62 * clamp(gr * 5), L = rc + (R - rc) * Math.pow(clamp((gr - 0.06) / 0.94), 0.85);
  const shapes = []; // tapered segments: [x0, y0, x1, y1, w0, w1]
  const seg = (x0, y0, x1, y1, w0, w1) => shapes.push([x0, y0, x1, y1, w0, w1]);
  // one arm along -y; branches at +-60 degrees
  const nB = 7, sp = (R - rc) / (nB + 0.6);
  seg(0, -rc * 0.6, 0, -L, 20, 9);
  for (let k = 0; k < nB; k++) {
    const s = rc + (k + 0.55 + 0.25 * (rnd(k) - 0.5)) * sp;
    if (L <= s) break;
    const maxL = (R - s) * (0.62 - 0.03 * k) * (0.75 + 0.35 * rnd(k + 20));
    const b = Math.min(maxL, (L - s) * 0.62);
    const wb = 11 - k * 0.9;
    for (const sd of [-1, 1]) {
      const dx = sd * Math.sin(Math.PI / 3), dy = -Math.cos(Math.PI / 3);
      seg(0, -s, dx * b, -s + dy * b, wb, wb * 0.5);
      for (const f of [0.32, 0.62]) { // sub-branches, parallel to the main arm, pointing outward
        const ps = f * maxL;
        if (b <= ps) continue;
        const sb = Math.min(maxL * 0.3 * (1 - f * 0.5), (b - ps) * 0.5);
        const bx = dx * ps, by = -s + dy * ps;
        seg(bx, by, bx, by - sb, wb * 0.55, 2.5);
        seg(bx, by, bx + dx * 0.5 * sb + sd * sb * 0.7, by + dy * 0.5 * sb, wb * 0.5, 2.5);
      }
    }
  }
  const tipPlate = clamp((gr - 0.85) / 0.15) * 16;
  const drawAll = (mode) => {
    for (let a = 0; a < 6; a++) {
      g.setTransform(1, 0, 0, 1, c, c); g.rotate(a * Math.PI / 3);
      for (const [x0, y0, x1, y1, w0, w1] of shapes) {
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        g.beginPath();
        g.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); g.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
        g.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); g.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2); g.closePath();
        if (mode === 0) g.fill(); else if (mode === 1) g.stroke();
        else { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      }
      if (tipPlate > 0) {
        g.beginPath();
        for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6; g.lineTo(Math.cos(an) * tipPlate, -L + Math.sin(an) * tipPlate); }
        g.closePath(); mode === 0 ? g.fill() : mode === 1 ? g.stroke() : null;
      }
    }
    // core plate with an inner hexagon and ridges
    g.setTransform(1, 0, 0, 1, c, c);
    const hexp = (r, rot = Math.PI / 6) => { g.beginPath(); for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 + rot; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.closePath(); };
    if (mode === 0) { hexp(rc); g.fill(); }
    else if (mode === 1) { hexp(rc); g.stroke(); hexp(rc * 0.55); g.stroke(); }
    else for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(an) * rc * 0.55, Math.sin(an) * rc * 0.55); g.stroke(); }
  };
  // red = body fill, green = outlines, blue = ridges
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgb(200,0,0)'; drawAll(0);
  g.strokeStyle = 'rgb(0,230,0)'; g.lineWidth = 3; drawAll(1);
  g.strokeStyle = 'rgb(0,0,255)'; g.lineWidth = 2; drawAll(2);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
  updateCanvasTexture(CRYS.tex, CRYS.cv);
  return L / R;
}
// draw the crystal as a quad at pos, size metres, facing the camera (plus a tilt), additive
CRYS.draw = (cam, pos, size, o = {}) => {
  const rot = o.rot || 0, tilt = o.tilt || 0;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  let R = v3.add(v3.mul(cam.r, cr), v3.mul(cam.u, sr)), U = v3.sub(v3.mul(cam.u, cr), v3.mul(cam.r, sr));
  R = v3.add(v3.mul(R, Math.cos(tilt)), v3.mul(cam.f, Math.sin(tilt)));
  use(CRYS.prog, { uVP: cam.vp, uPos: pos, uRight: R, uUp: U, uSize: [size, size], uAnchor: [0.5, 0.5], uTex: CRYS.tex,
    uGain: o.gain || 1, uSweep: o.sweep === undefined ? 9 : o.sweep, uSweepDir: o.sweepDir || [0.7071, 0.7071], uHue: o.hue || 0, uAlpha: o.alpha === undefined ? 1 : o.alpha });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(BILL.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null);
  gl.disable(gl.BLEND);
};
