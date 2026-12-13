// Small WebGL2 toolkit: programs with typed uniform setters, HDR render targets, textures, camera maths.
'use strict';
const glc = document.getElementById('gl');
const gl = glc.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
gl.getExtension('EXT_color_buffer_float');
gl.getExtension('OES_texture_float_linear');
const RW = glc.width, RH = glc.height;
const SCALE = 0.75, IW = Math.round(RW * SCALE), IH = Math.round(RH * SCALE); // the 3D image is rendered at this size and upscaled in post

// ---------------------------------------------------------------- programs
const VS_FULL = `#version 300 es
out vec2 vUV;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUV = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const GLSL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
`;
function compile(type, src, name) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    const lines = src.split('\n').map((l, i) => (i + 1) + ': ' + l);
    const m = /0:(\d+)/.exec(log); const ln = m ? +m[1] : 0;
    throw new Error(`shader ${name}: ${log}\n${lines.slice(Math.max(0, ln - 4), ln + 2).join('\n')}`);
  }
  return s;
}
function program(vs, fs, name = '?') {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs, name + '.vs'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs, name + '.fs'));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link ' + name + ': ' + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  let unit = 0;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i), nm = info.name.replace(/\[0\]$/, '');
    u[nm] = { loc: gl.getUniformLocation(p, info.name), type: info.type, size: info.size, unit: -1 };
    if (info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_2D_ARRAY) u[nm].unit = unit++;
  }
  return { p, u, name };
}
const fullProg = fs => program(VS_FULL, GLSL_HEAD + fs, 'full');
function use(pr, vals = {}) {
  gl.useProgram(pr.p);
  for (const k in vals) {
    const d = pr.u[k]; if (!d) continue;
    let v = vals[k];
    switch (d.type) {
      case gl.FLOAT: d.size > 1 ? gl.uniform1fv(d.loc, v) : gl.uniform1f(d.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(d.loc, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(d.loc, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(d.loc, v); break;
      case gl.INT: case gl.BOOL: gl.uniform1i(d.loc, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(d.loc, false, v); break;
      case gl.FLOAT_MAT3: gl.uniformMatrix3fv(d.loc, false, v); break;
      case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + d.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(d.loc, d.unit); break;
      case gl.SAMPLER_2D_ARRAY: gl.activeTexture(gl.TEXTURE0 + d.unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, v); gl.uniform1i(d.loc, d.unit); break;
    }
  }
}
const emptyVAO = gl.createVertexArray();
function drawFull() { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }

// ---------------------------------------------------------------- targets and textures
function texParams(target, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
}
function target(w, h, depth = false, fmt = gl.RGBA16F, levels = 1) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
  texParams(gl.TEXTURE_2D);
  if (levels > 1) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let db = null;
  if (depth) {
    db = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, db);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db);
  }
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete ' + st);
  return { tex, fb, w, h, db };
}
function bindTarget(t) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
  gl.viewport(0, 0, t ? t.w : RW, t ? t.h : RH);
}
function canvasTexture(cv, mip = true, wrap = gl.CLAMP_TO_EDGE) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  texParams(gl.TEXTURE_2D, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, wrap);
  return tex;
}
function updateCanvasTexture(tex, cv, mip = true) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
}
function canvas2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// ---------------------------------------------------------------- vectors and matrices
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
function mat4mul(a, b) { // column-major a*b
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
const IDENT4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function invRigid(m) { // inverse of a rotation+translation 4x4 (column-major)
  const o = new Float32Array(16);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[j * 4 + i] = m[i * 4 + j];
  for (let i = 0; i < 3; i++) o[12 + i] = -(o[i] * m[12] + o[4 + i] * m[13] + o[8 + i] * m[14]);
  o[15] = 1; return o;
}
const NEAR = 0.05, FAR = 6000;
// camera: { pos, target, up?, fov (vertical, degrees), roll?, focus, aperture }
function makeCamera(c) {
  const f = v3.norm(v3.sub(c.target, c.pos));
  let up = c.up || [0, 1, 0];
  if (Math.abs(v3.dot(f, up)) > 0.999) up = [0, 0, -1];
  let r = v3.norm(v3.cross(f, up)), u = v3.cross(r, f);
  if (c.roll) { const cr = Math.cos(c.roll), sr = Math.sin(c.roll); const r2 = v3.add(v3.mul(r, cr), v3.mul(u, sr)), u2 = v3.sub(v3.mul(u, cr), v3.mul(r, sr)); r = r2; u = u2; }
  const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0,
    -v3.dot(r, c.pos), -v3.dot(u, c.pos), v3.dot(f, c.pos), 1]);
  const tanH = Math.tan(c.fov * Math.PI / 360), asp = RW / RH;
  const n = NEAR, fa = FAR;
  const proj = new Float32Array([1 / (tanH * asp), 0, 0, 0, 0, 1 / tanH, 0, 0, 0, 0, -(fa + n) / (fa - n), -1, 0, 0, -2 * fa * n / (fa - n), 0]);
  const vp = mat4mul(proj, view);
  const focal = 0.5 * IH / tanH; // internal pixels per world unit at distance 1
  const focalOut = 0.5 * RH / tanH;
  const project = p => { // -> [px, py, dist] in pixel coordinates, origin top-left
    const d = v3.sub(p, c.pos), z = v3.dot(d, f);
    return [RW / 2 + v3.dot(d, r) * focalOut / z, RH / 2 - v3.dot(d, u) * focalOut / z, z];
  };
  return { pos: c.pos, f, r, u, view, proj, vp, tanH, focal, project, fov: c.fov,
    focus: c.focus || 10, aperture: c.aperture || 0, maxCoc: c.maxCoc || 90 };
}
