// Billboards: 2D-canvas figures (the girl, the passer-by, lamp posts, a face in profile) placed in the 3D world as
// camera-facing quads, with rim light from the lamps, an all-round edge glow, and lens blur by circle of confusion.
'use strict';
const BILL_VS = GLSL_HEAD + `
layout(location=0) in vec2 aCorner;
uniform mat4 uVP; uniform vec3 uPos, uRight, uUp; uniform vec2 uSize, uAnchor;
out vec2 vUV;
void main(){
  vUV = aCorner;
  vec3 w = uPos + uRight * (aCorner.x - uAnchor.x) * uSize.x + uUp * (uAnchor.y - aCorner.y) * uSize.y;
  gl_Position = uVP * vec4(w, 1.0);
}`;
const BILL_FS = GLSL_HEAD + `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uBlur, uLod, uAmbK, uAlpha, uRimW, uGlowK, uEmitK;
uniform vec3 uRimCol, uGlowCol, uTint, uEmit; uniform vec2 uRimDir;
in vec2 vUV; out vec4 o;
vec4 tap(vec2 uv, float lod){ return textureLod(uTex, uv, lod); }
void main(){
  vec4 c;
  if (uBlur > 0.5) { // 8-tap disc + centre at a matching mip level
    float lod = max(log2(uBlur * 0.6), 0.0);
    c = tap(vUV, lod) * 0.2;
    for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982 + 0.3; c += tap(vUV + vec2(cos(a), sin(a)) * uBlur * uTexel, lod) * 0.1; }
  } else c = tap(vUV, uLod);
  if (c.a < 0.002) discard;
  float lod2 = max(uLod, uBlur > 0.5 ? log2(uBlur * 0.6) : 0.0);
  float a2 = tap(vUV + uRimDir * uRimW * uTexel, lod2).a;
  float rim = clamp(c.a - a2, 0.0, 1.0);
  float ab = tap(vUV, lod2 + 3.5).a;
  float edge = clamp(c.a - ab, 0.0, 1.0);
  vec3 srgb = c.rgb / max(c.a, 1e-4), lin = pow(srgb, vec3(2.2)) * c.a;
  float em = smoothstep(0.55, 0.8, dot(srgb, vec3(0.3, 0.5, 0.2)));
  vec3 col = lin * uAmbK * uTint * (1.0 - em) + lin * em * uEmitK + (uRimCol * rim + uGlowCol * edge * uGlowK) * c.a + uEmit * c.a;
  o = vec4(col, c.a) * uAlpha;
}`;
const BILL = {};
BILL.init = () => {
  BILL.prog = program(BILL_VS, BILL_FS, 'bill');
  BILL.vao = gl.createVertexArray();
  gl.bindVertexArray(BILL.vao);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
};
// b: { tex, tw, th (texture px), pos, w, h (world), anchor, mode: 'cyl'|'sph', rimCol, rimDir (unit, texture space), rimW (px),
//      glowCol, glowK, amb, tint, emit, alpha, blurPx (extra blur) }
BILL.dist = (cam, b) => v3.dot(v3.sub(b.pos, cam.pos), cam.f);
BILL.draw = (cam, b) => {
  const z = Math.max(0.1, BILL.dist(cam, b));
  let R, U;
  if (b.mode === 'sph') { R = cam.r; U = cam.u; }
  else { R = Math.hypot(cam.f[0], cam.f[2]) < 1e-3 ? cam.r : v3.norm([-cam.f[2], 0, cam.f[0]]); U = [0, 1, 0]; }
  const screenH = b.h * cam.focal / z, texPerPx = b.th / screenH;
  const coc = Math.min(cam.aperture * Math.abs(1 - cam.focus / z), cam.maxCoc) + (b.blurPx || 0);
  const blurTex = coc * texPerPx;
  use(BILL.prog, {
    uVP: cam.vp, uPos: b.pos, uRight: R, uUp: U, uSize: [b.w, b.h], uAnchor: b.anchor || [0.5, 1],
    uTex: b.tex, uTexel: [1 / b.tw, 1 / b.th], uBlur: blurTex > 1.5 ? blurTex : 0, uLod: Math.max(0, Math.log2(texPerPx) - 0.5),
    uAmbK: b.amb === undefined ? 1 : b.amb, uAlpha: b.alpha === undefined ? 1 : b.alpha, uRimW: b.rimW || 6, uGlowK: b.glowK || 0,
    uEmitK: b.emitK || 0, uRimCol: b.rimCol || [0, 0, 0], uGlowCol: b.glowCol || [0, 0, 0], uTint: b.tint || [1, 1, 1], uEmit: b.emit || [0, 0, 0], uRimDir: b.rimDir || [0, 1],
  });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
  gl.bindVertexArray(BILL.vao);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
};
