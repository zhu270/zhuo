// Post: dual-filter bloom, crepuscular rays, anamorphic streaks, ACES tone map, grade, vignette, aberration, grain.
'use strict';
const POST = {};
POST.init = () => {
  POST.hdrA = target(IW, IH, true);
  POST.hdrB = target(IW, IH, true);
  POST.down = [];
  let w = IW, h = IH;
  for (let i = 0; i < 6; i++) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); POST.down.push(target(w, h)); }
  POST.up = POST.down.slice(0, 5).map(d => target(d.w, d.h));
  POST.ray = [target(IW / 4, IH / 4), target(IW / 4, IH / 4)];
  POST.streak = [target(IW / 4, IH / 8), target(IW / 4, IH / 8)];
  POST.dof = target(Math.ceil(IW / 2), Math.ceil(IH / 2));
  POST.dofSrc = target(Math.ceil(IW / 2), Math.ceil(IH / 2), false, gl.RGBA16F, 5);
  // gather from a half-res mip chain so a few taps cover a wide disc without speckle
  POST.pDofPre = fullProg(`
uniform sampler2D uSrc; in vec2 vUV; out vec4 o;
void main(){ o = texture(uSrc, vUV); }`);
  POST.pDof = fullProg(`
uniform sampler2D uMip; uniform vec2 uTexelH; in vec2 vUV; out vec4 o;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec4 c0 = textureLod(uMip, vUV, 0.0);
  float R = c0.a;
  if (R < 0.75) { o = c0; return; }
  float Rh = R * 0.5, lod = clamp(log2(Rh * 0.32), 0.0, 4.0);
  vec4 cc = textureLod(uMip, vUV, lod);
  vec3 acc = cc.rgb; float ws = 1.0;
  float rot = h12(gl_FragCoord.xy) * 6.2832;
  for (int i = 0; i < 24; i++) {
    float fi = (float(i) + 0.5) / 24.0, r = sqrt(fi) * Rh, a = float(i) * 2.39996 + rot;
    vec4 s = textureLod(uMip, vUV + vec2(cos(a), sin(a)) * r * uTexelH, lod);
    float w = smoothstep(2.0 * r - 1.5, 2.0 * r + 0.5, s.a) * (1.0 + 0.6 * dot(s.rgb, vec3(0.3, 0.6, 0.1)));
    acc += s.rgb * w; ws += w;
  }
  o = vec4(acc / ws, R);
}`);
  POST.pDofBack = fullProg(`
uniform sampler2D uSrc; in vec2 vUV; out vec4 o;
void main(){ vec4 c = texture(uSrc, vUV); o = vec4(c.rgb, smoothstep(0.75, 2.5, c.a)); }`);
  POST.pDown = fullProg(`
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uClampMax; in vec2 vUV; out vec4 o;
vec3 S(vec2 d){ return min(texture(uSrc, vUV + d * uTexel).rgb, vec3(uClampMax)); }
void main(){
  vec3 c = S(vec2(-0.5,-0.5)) + S(vec2(1.5,-0.5)) + S(vec2(-0.5,1.5)) + S(vec2(1.5,1.5));
  o = vec4(c / 4.0, 1.0);
}`);
  POST.pUp = fullProg(`
uniform sampler2D uSrc, uBase; uniform vec2 uTexel; in vec2 vUV; out vec4 o;
void main(){
  vec2 t = uTexel;
  vec3 c = texture(uSrc, vUV + vec2(-t.x,t.y) * 0.75).rgb + texture(uSrc, vUV + vec2(t.x,t.y) * 0.75).rgb
         + texture(uSrc, vUV + vec2(-t.x,-t.y) * 0.75).rgb + texture(uSrc, vUV + vec2(t.x,-t.y) * 0.75).rgb;
  o = vec4(texture(uBase, vUV).rgb + c / 4.0, 1.0);
}`);
  // radial blur towards a light position (GPU Gems 3 style), on a thresholded quarter-res image
  POST.pRay = fullProg(`
uniform sampler2D uSrc; uniform vec2 uSun; uniform float uThresh, uDecay, uLen; uniform int uPass; in vec2 vUV; out vec4 o;
void main(){
  vec2 d = (uSun - vUV) * uLen / 32.0;
  vec2 p = vUV; vec3 acc = vec3(0); float w = 1.0, ws = 0.0;
  for (int i = 0; i < 32; i++) {
    vec3 c = texture(uSrc, p).rgb;
    if (uPass == 0) c = max(c - uThresh, 0.0) * smoothstep(uSun.y - 0.07, uSun.y - 0.02, p.y); // only the sky casts rays
    acc += c * w; ws += w; w *= uDecay; p += d;
  }
  o = vec4(acc / ws, 1.0);
}`);
  POST.pStreak = fullProg(`
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uThresh, uStep; uniform int uPass; in vec2 vUV; out vec4 o;
void main(){
  vec3 acc = vec3(0); float ws = 0.0;
  for (int i = -8; i <= 8; i++) {
    float w = exp(-float(i*i) / 24.0);
    vec3 c = texture(uSrc, vUV + vec2(float(i) * uStep * uTexel.x, 0.0)).rgb;
    if (uPass == 0) c = max(c - uThresh, 0.0);
    acc += c * w; ws += w;
  }
  o = vec4(acc / ws, 1.0);
}`);
  POST.pComp = fullProg(`
uniform sampler2D uA, uB, uBloom, uRay, uStreak; uniform float uMix, uExpo, uBloomK, uRayK, uStreakK, uSat, uVig, uCA, uGrain, uFade, uFrame, uContrast;
uniform vec3 uFadeCol, uRayCol, uStreakCol, uTintS, uTintH, uGain; uniform vec2 uRes; uniform float uWhiteFlash;
in vec2 vUV; out vec4 o;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 sampleHDR(vec2 uv){
  vec3 a = texture(uA, uv).rgb;
  if (uMix > 0.0) a = mix(a, texture(uB, uv).rgb, uMix);
  return a;
}
void main(){
  vec3 c = sampleHDR(vUV);
  c += texture(uBloom, vUV).rgb * uBloomK;
  if (uRayK > 0.0) c += texture(uRay, vUV).rgb * uRayK * uRayCol;
  if (uStreakK > 0.0) c += texture(uStreak, vUV).rgb * uStreakK * uStreakCol;
  c *= uExpo * uGain;
  // split tone in linear space: cool shadows, warm highlights
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(uTintS, uTintH, smoothstep(0.02, 0.6, l));
  c = aces(c);
  float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(g), c, uSat), 0.0);
  c = pow(c, vec3(1.0 / 2.2));
  c = mix(c, smoothstep(0.0, 1.0, c), uContrast);
  vec2 q = vUV - 0.5; q.x *= uRes.x / uRes.y;
  c *= 1.0 - uVig * smoothstep(0.25, 0.95, length(q) * 1.25);
  c = mix(c, uFadeCol, uFade);
  c += uWhiteFlash;
  float n = h12(vUV * uRes + uFrame * 17.31) + h12(vUV * uRes * 1.37 + uFrame * 3.7) - 1.0;
  c += n * uGrain;
  o = vec4(c, 1.0);
}`);
};
POST.envDof = (tgt) => { // blur the environment already in tgt by its per-pixel circle of confusion
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  bindTarget(POST.dofSrc); use(POST.pDofPre, { uSrc: tgt.tex }); drawFull();
  gl.bindTexture(gl.TEXTURE_2D, POST.dofSrc.tex); gl.generateMipmap(gl.TEXTURE_2D);
  bindTarget(POST.dof); use(POST.pDof, { uMip: POST.dofSrc.tex, uTexelH: [1 / POST.dofSrc.w, 1 / POST.dofSrc.h] }); drawFull();
  bindTarget(tgt); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  use(POST.pDofBack, { uSrc: POST.dof.tex }); drawFull();
  gl.disable(gl.BLEND);
};
POST.defaults = {
  expo: 1, bloomK: 0.07, sat: 1, vig: 0.35, ca: 0.012, grain: 0.022, fade: 0, fadeCol: [0, 0, 0], contrast: 0.12,
  tintS: [0.92, 1.0, 1.08], tintH: [1.06, 1.0, 0.92], gain: [1, 1, 1], rayK: 0, rayCol: [1, 0.8, 0.5], sun: [0.5, 0.8],
  rayThresh: 1.2, rayLen: 0.9, streakK: 0, streakCol: [0.55, 0.7, 1.0], streakThresh: 3, flash: 0, mix: 0,
};
POST.run = (pp, frame) => {
  const P = Object.assign({}, POST.defaults, pp);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  const src = P.mix >= 1 ? POST.hdrB : POST.hdrA;
  const mixv = P.mix > 0 && P.mix < 1 ? P.mix : 0;
  // bloom: down chain (first level also mixes the two sources when cross-fading)
  let prev = src;
  for (let i = 0; i < POST.down.length; i++) {
    const d = POST.down[i]; bindTarget(d);
    use(POST.pDown, { uSrc: prev.tex, uTexel: [1 / prev.w, 1 / prev.h], uClampMax: 400 });
    drawFull(); prev = d;
  }
  if (mixv > 0) { // second source contributes half-way: average both into level 0 cheaply by blending
    bindTarget(POST.down[0]);
    gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, mixv); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    use(POST.pDown, { uSrc: POST.hdrB.tex, uTexel: [1 / IW, 1 / IH], uClampMax: 400 }); drawFull();
    gl.disable(gl.BLEND);
    for (let i = 1; i < POST.down.length; i++) { bindTarget(POST.down[i]); use(POST.pDown, { uSrc: POST.down[i - 1].tex, uTexel: [1 / POST.down[i - 1].w, 1 / POST.down[i - 1].h], uClampMax: 400 }); drawFull(); }
  }
  let up = POST.down[5];
  for (let i = 4; i >= 0; i--) {
    bindTarget(POST.up[i]);
    use(POST.pUp, { uSrc: up.tex, uBase: POST.down[i].tex, uTexel: [1 / up.w, 1 / up.h] });
    drawFull(); up = POST.up[i];
  }
  if (P.rayK > 0) {
    bindTarget(POST.ray[0]); use(POST.pRay, { uSrc: POST.down[0].tex, uSun: P.sun, uThresh: P.rayThresh, uDecay: 0.965, uLen: P.rayLen, uPass: 0 }); drawFull();
    bindTarget(POST.ray[1]); use(POST.pRay, { uSrc: POST.ray[0].tex, uSun: P.sun, uThresh: 0, uDecay: 0.98, uLen: P.rayLen * 0.25, uPass: 1 }); drawFull();
  }
  if (P.streakK > 0) {
    bindTarget(POST.streak[0]); use(POST.pStreak, { uSrc: POST.down[1].tex, uTexel: [1 / POST.streak[0].w, 1], uThresh: P.streakThresh, uStep: 2.5, uPass: 0 }); drawFull();
    bindTarget(POST.streak[1]); use(POST.pStreak, { uSrc: POST.streak[0].tex, uTexel: [1 / POST.streak[0].w, 1], uThresh: 0, uStep: 7, uPass: 1 }); drawFull();
  }
  bindTarget(null);
  use(POST.pComp, {
    uA: src.tex, uB: POST.hdrB.tex, uBloom: POST.up[0].tex, uRay: POST.ray[1].tex, uStreak: POST.streak[1].tex, uMix: mixv,
    uExpo: P.expo, uBloomK: P.bloomK, uRayK: P.rayK, uStreakK: P.streakK, uSat: P.sat, uVig: P.vig, uCA: P.ca, uGrain: P.grain,
    uFade: P.fade, uFadeCol: P.fadeCol, uFrame: frame, uRayCol: P.rayCol, uStreakCol: P.streakCol, uTintS: P.tintS, uTintH: P.tintH,
    uGain: P.gain, uRes: [RW, RH], uContrast: P.contrast, uWhiteFlash: P.flash,
  });
  drawFull();
};
