// Frame assembly: pick the active shot(s), render each into an HDR target (env -> particles/billboards by depth),
// cross-fade in post, then draw the 2D overlay (subtitles, HUD) on the canvas above.
'use strict';
const OV = document.getElementById('ov'), OCX = OV.getContext('2d');
const TOTAL = TIMING.total;
let PARTS;
function resetCtx(c) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.filter = 'none'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}
function renderScene(sc, t, tgt) {
  bindTarget(tgt);
  gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const cam = makeCamera(sc.cam);
  if (sc.camPrev) { const cp = makeCamera(sc.camPrev); cam.mb = mat4mul(invRigid(cam.view), cp.view); }
  const env = Object.assign(ENV.defaults(), sc.env || {});
  env.lampsFlat = ENV.flatLamps(env.lamps);
  env.partAmb = sc.partAmb || [0.08, 0.09, 0.12];
  env.partFog = sc.partFog || 0;
  if (sc.env) { ENV.draw(cam, env); if (cam.aperture > 0 && sc.envDof !== false) POST.envDof(tgt); }
  if (sc.under) sc.under(cam, env);
  PARTS.clear();
  if (sc.fill) sc.fill(PARTS, cam, env);
  const bills = (sc.bills || []).map(b => ({ b, z: BILL.dist(cam, b) })).sort((a, b) => b.z - a.z);
  let zmax = 1e9;
  for (const { b, z } of bills) { PARTS.draw(cam, env, z, zmax, sc.gain || 1); BILL.draw(cam, b); zmax = z; }
  PARTS.draw(cam, env, 0, zmax, sc.gain || 1);
  if (sc.over) sc.over(cam, env);
  return cam;
}
let FRAME = 0;
function renderFrame(T) {
  FRAME = Math.round(T * 60);
  const act = SHOTS.filter(s => T >= s.t0 && T < s.t1);
  if (!act.length) act.push(SHOTS[SHOTS.length - 1]);
  const a = act[0], b = act[1];
  const sa = a.frame(T);
  renderScene(sa, T, POST.hdrA);
  let pp = Object.assign({}, sa.post || {}), w = 0, sb = null;
  if (b) {
    w = (b.ease || E.inOut)(clamp((T - b.t0) / (a.t1 - b.t0)));
    sb = b.frame(T);
    renderScene(sb, T, POST.hdrB);
    const pb = Object.assign({}, POST.defaults, sb.post || {}), pa = Object.assign({}, POST.defaults, pp);
    pp = {};
    for (const k in pa) pp[k] = Array.isArray(pa[k]) ? pa[k].map((v, i) => lerp(v, pb[k][i], w)) : (typeof pa[k] === 'number' ? lerp(pa[k], pb[k], w) : pa[k]);
    pp.mix = w;
  }
  pp.fade = Math.max(pp.fade || 0, 1 - P(T, 0, 0.8, E.out), P(T, TOTAL - 1.3, TOTAL - 0.05, E.inOut));
  POST.run(pp, FRAME);
  // overlay
  resetCtx(OCX); OCX.clearRect(0, 0, RW, RH);
  ctx = OCX;
  for (const [s, sc, k] of [[a, sa, 1 - w], [b, sb, w]]) { const ov = (sc && sc.overlay) || (s && s.overlay); if (ov && k > 0) { resetCtx(OCX); OCX.globalAlpha = 1; ov(OCX, T, k); } }
  resetCtx(OCX);
  drawSubs(OCX, T);
  return true;
}
window.renderFrame = renderFrame;
window.done = false;
(async () => {
  await Promise.all(['300 60px Serif', '400 60px Serif', '600 60px Serif'].map(f => document.fonts.load(f, '雪')));
  POST.init(); ENV.init(); BILL.init();
  PARTS = new Particles(70000);
  if (window.initShots) await initShots();
  window.done = true;
})().catch(e => { console.error('init failed', e.message, e.stack); throw e; });
// cover: one frame of the film without subtitles, with the title set over the sky
window.renderCover = t => {
  renderFrame(t);
  const c = OCX;
  resetCtx(c); c.clearRect(0, 0, RW, RH);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const g = c.createLinearGradient(0, 300, 0, 720); // a soft shade behind the title so it reads on the bright sky
  g.addColorStop(0, 'rgba(40,22,10,0)'); g.addColorStop(0.45, 'rgba(40,22,10,0.38)'); g.addColorStop(1, 'rgba(40,22,10,0)');
  c.fillStyle = g; c.fillRect(0, 300, RW, 420);
  c.shadowColor = 'rgba(70,35,10,0.75)'; c.shadowBlur = 30;
  c.fillStyle = '#fffaf0'; c.font = '600 112px Serif';
  spaced(c, '圣彼得堡的初雪', RW / 2, 470, 10).forEach(([ch, x, w]) => c.fillText(ch, x + w / 2, 470));
  c.shadowBlur = 16; c.shadowColor = 'rgba(0,0,0,0.5)';
  c.font = '300 40px Serif'; c.fillStyle = 'rgba(255,248,236,0.92)';
  spaced(c, '年轻的眼睛看世界，总是充满善意', RW / 2, 592, 4).forEach(([ch, x, w]) => c.fillText(ch, x + w / 2, 592));
  c.globalAlpha = 0.7; c.fillStyle = '#fff3e0'; c.fillRect(RW / 2 - 60, 541, 120, 1.5); c.globalAlpha = 1;
  return true;
};
