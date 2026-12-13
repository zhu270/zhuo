// Frame assembly: crossfades between overlapping shots, motion blur from sub-frames, then the overlays.
'use strict';
const MAIN = document.getElementById('c'), MCTX = MAIN.getContext('2d');
function mkCanvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
const ACC = mkCanvas(), ACX = ACC.getContext('2d'), TMP = mkCanvas(), TCX = TMP.getContext('2d');
const TOTAL = TIMING.total;
function resetCtx(c) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.filter = 'none';
}
function drawAt(t, target) {
  const act = SHOTS.filter(([, a, b]) => t >= a && t < b);
  ctx = target; resetCtx(ctx);
  if (!act.length) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); return; }
  act[0][0].draw(t);
  for (let i = 1; i < act.length; i++) {
    const [s, a] = act[i], prevEnd = act[i - 1][2];
    const w = E.inOut(clamp((t - a) / (prevEnd - a)));
    ctx = TCX; resetCtx(ctx); s.draw(t);
    ctx = target; resetCtx(ctx); ctx.globalAlpha = w; ctx.drawImage(TMP, 0, 0); ctx.globalAlpha = 1;
  }
}
const SUBFRAMES = 4, SHUTTER = 0.5 / 60; // 180 degree shutter at 60 fps
function renderFrame(T) {
  for (let s = 0; s < SUBFRAMES; s++) {
    const ts = T + ((s + 0.5) / SUBFRAMES - 0.5) * SHUTTER;
    if (s === 0) drawAt(ts, MCTX);
    else {
      drawAt(ts, ACX);
      resetCtx(MCTX); MCTX.globalAlpha = 1 / (s + 1); MCTX.drawImage(ACC, 0, 0); MCTX.globalAlpha = 1;
    }
  }
  ctx = MCTX; resetCtx(ctx);
  drawVignette(1);
  drawTag(T);
  drawSubs(T);
  drawTitle(T, 96.17, 101.0);
  fadeScreen('#0c0a14', 1 - P(T, 0, 0.6, E.out));
  fadeScreen('#0c0a14', P(T, 101.5, TOTAL, E.inOut));
  return true;
}
window.renderFrame = renderFrame;
window.ready = document.fonts.load('58px Wenkai').then(() => { window.done = true; return true; });

// cover: one motion-blurred frame of the spin plus the title (no subtitles)
window.renderCover = t => {
  const oc = C.cam;
  C.cam = tt => Object.assign(oc(tt), { x: 0, y: -290, z: 1.3 }); // centred on her for the cover
  for (let s = 0; s < SUBFRAMES; s++) {
    const ts = t + ((s + 0.5) / SUBFRAMES - 0.5) * SHUTTER * 2;
    if (s === 0) drawAt(ts, MCTX);
    else { drawAt(ts, ACX); resetCtx(MCTX); MCTX.globalAlpha = 1 / (s + 1); MCTX.drawImage(ACC, 0, 0); MCTX.globalAlpha = 1; }
  }
  ctx = MCTX; resetCtx(ctx);
  drawVignette(1);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `128px ${FONT}`;
  ctx.shadowColor = 'rgba(40,30,60,0.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  spacedText('哪怕只是一场雪', W / 2, 400, 8);
  ctx.font = `46px ${FONT}`; ctx.shadowBlur = 16;
  spacedText('圣彼得堡 · 初雪', W / 2, 540, 14);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(W / 2 - 60, 482, 120, 3);
  C.cam = oc;
  return true;
};
