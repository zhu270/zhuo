// Particles: instanced capsules with analytic motion blur (a streak from the previous to the current position),
// depth of field (circle of confusion grows the sprite into a bokeh disc, energy conserved) and lamp lighting.
'use strict';
const SPR = { dot: 0, drop: 1, cryA: 2, cryB: 3, cryC: 4, cryD: 5, star: 6, bokeh: 7, ring: 8, hexsoft: 9, mote: 10 };
const NSPR = 11, SPR_PX = 256;

// ---------------------------------------------------------------- sprite atlas (texture array, one sprite per layer)
function drawCrystalSprite(g, kind, seed) {
  const c = SPR_PX / 2, R = SPR_PX * 0.46;
  g.save(); g.translate(c, c);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const rnd = (k) => hash(seed, k);
  for (let a = 0; a < 6; a++) {
    g.save(); g.rotate(a * Math.PI / 3);
    if (kind === 0) { // stellar dendrite
      g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R); g.stroke();
      for (let k = 1; k <= 4; k++) {
        const s = R * (0.22 + 0.18 * k), l = R * (0.34 - 0.06 * k) * (0.8 + 0.4 * rnd(k));
        g.lineWidth = 6 - k * 0.8;
        for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, -s); g.lineTo(sd * l * 0.866, -s - l * 0.5); g.stroke(); }
      }
    } else if (kind === 1) { // sectored plate
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-R * 0.2, -R * 0.62); g.lineTo(0, -R); g.lineTo(R * 0.2, -R * 0.62); g.closePath();
      g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1; g.lineWidth = 5; g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(0, -R * 0.3); g.lineTo(0, -R * 0.95); g.stroke();
    } else if (kind === 2) { // fern
      g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R); g.stroke();
      for (let k = 1; k <= 9; k++) {
        const s = R * (0.1 + 0.09 * k), l = R * 0.22 * Math.sin(Math.PI * k / 10) * (0.8 + 0.4 * rnd(k));
        g.lineWidth = 3.2;
        for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(0, -s); g.lineTo(sd * l * 0.866, -s - l * 0.5); g.stroke(); }
      }
    } else { // simple star with plates at the tips
      g.lineWidth = 11; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R * 0.82); g.stroke();
      g.beginPath();
      for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3; g.lineTo(Math.sin(an) * R * 0.17, -R * 0.82 - Math.cos(an) * R * 0.17); }
      g.closePath(); g.fill();
    }
    g.restore();
  }
  // hexagonal core
  g.beginPath();
  for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3 + Math.PI / 6; g.lineTo(Math.cos(an) * R * 0.16, Math.sin(an) * R * 0.16); }
  g.closePath(); g.fill();
  g.restore();
}
function buildAtlas() {
  const [cv, g] = canvas2d(SPR_PX, SPR_PX);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  const levels = Math.log2(SPR_PX) + 1;
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, SPR_PX, SPR_PX, NSPR);
  const c = SPR_PX / 2;
  for (let i = 0; i < NSPR; i++) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none';
    g.fillStyle = '#000'; g.fillRect(0, 0, SPR_PX, SPR_PX);
    const rad = (stops, r = c) => { const gr = g.createRadialGradient(c, c, 0, c, c, r); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, SPR_PX, SPR_PX); };
    if (i === SPR.dot) {
      const im = g.createImageData(SPR_PX, SPR_PX);
      for (let y = 0; y < SPR_PX; y++) for (let x = 0; x < SPR_PX; x++) {
        const r = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c, v = Math.exp(-r * r * 7) * (1 - r * r) * 255;
        const o = (y * SPR_PX + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.max(0, v); im.data[o + 3] = 255;
      }
      g.putImageData(im, 0, 0);
    } else if (i === SPR.drop) { // a lit water droplet: bright rim, caustic spot, specular glint
      rad([[0, 'rgba(255,255,255,0.18)'], [0.62, 'rgba(255,255,255,0.10)'], [0.8, 'rgba(255,255,255,0.75)'], [0.88, 'rgba(255,255,255,0.35)'], [0.96, 'rgba(0,0,0,0)']]);
      g.filter = 'blur(3px)';
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(c - 34, c - 40, 11, 7, -0.7, 0, TAU); g.fill();
      g.globalAlpha = 0.45; g.beginPath(); g.arc(c, c, c * 0.62, 0.35 * Math.PI, 0.65 * Math.PI); g.lineWidth = 14; g.strokeStyle = '#fff'; g.stroke();
    } else if (i >= SPR.cryA && i <= SPR.cryD) {
      g.filter = 'blur(1.2px)';
      drawCrystalSprite(g, i - SPR.cryA, i * 7);
      g.filter = 'blur(10px)'; g.globalAlpha = 0.35; g.globalCompositeOperation = 'lighter';
      drawCrystalSprite(g, i - SPR.cryA, i * 7);
      g.globalCompositeOperation = 'source-over';
    } else if (i === SPR.star) { // 4-ray sparkle with a soft core
      rad([[0, 'rgba(255,255,255,1)'], [0.08, 'rgba(255,255,255,0.6)'], [0.25, 'rgba(255,255,255,0.08)'], [1, 'rgba(0,0,0,0)']]);
      g.globalCompositeOperation = 'lighter';
      for (const [an, len, w] of [[0, 1, 5], [Math.PI / 2, 1, 5], [Math.PI / 4, 0.45, 3], [-Math.PI / 4, 0.45, 3]]) {
        g.save(); g.translate(c, c); g.rotate(an);
        const gr = g.createLinearGradient(-c * len, 0, c * len, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.filter = 'blur(1.5px)';
        g.beginPath(); g.moveTo(-c * len, 0); g.lineTo(0, -w); g.lineTo(c * len, 0); g.lineTo(0, w); g.closePath(); g.fill();
        g.restore();
      }
      g.globalCompositeOperation = 'source-over';
    } else if (i === SPR.bokeh) { // lens bokeh: flat disc, brighter rim, faint onion rings
      const im = g.createImageData(SPR_PX, SPR_PX);
      for (let y = 0; y < SPR_PX; y++) for (let x = 0; x < SPR_PX; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, an = Math.atan2(dy, dx);
        const poly = Math.cos(Math.PI / 7) / Math.cos(((an % (TAU / 7)) + TAU / 7) % (TAU / 7) - Math.PI / 7); // heptagon
        const rr = Math.hypot(dx, dy) / (c * 0.97) / lerp(1, poly, 0.35);
        let v = clamp((1 - rr) * 30) * (0.74 + 0.28 * Math.pow(clamp(rr), 5) + 0.012 * Math.sin(rr * 40));
        const o = (y * SPR_PX + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v * 255; im.data[o + 3] = 255;
      }
      g.putImageData(im, 0, 0);
    } else if (i === SPR.ring) {
      g.filter = 'blur(2px)'; g.strokeStyle = '#fff'; g.lineWidth = 7;
      g.beginPath(); g.arc(c, c, c * 0.86, 0, TAU); g.stroke();
      g.globalAlpha = 0.4; g.lineWidth = 4; g.beginPath(); g.arc(c, c, c * 0.68, 0, TAU); g.stroke();
    } else if (i === SPR.hexsoft) { // an unresolved flake: soft hexagonal blob
      g.filter = 'blur(12px)'; g.fillStyle = '#fff'; g.beginPath();
      for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3; g.lineTo(c + Math.cos(an) * c * 0.62, c + Math.sin(an) * c * 0.62); }
      g.closePath(); g.fill();
      g.filter = 'blur(3px)'; g.globalAlpha = 0.6; drawCrystalSprite(g, 3, 5);
    } else if (i === SPR.mote) { // warm mote: core + soft halo
      rad([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,0.9)'], [0.3, 'rgba(255,255,255,0.25)'], [0.7, 'rgba(255,255,255,0.04)'], [1, 'rgba(0,0,0,0)']]);
    }
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, SPR_PX, SPR_PX, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  texParams(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR);
  return tex;
}

// ---------------------------------------------------------------- renderer
const PART_VS = GLSL_HEAD + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aA;   // head position, world radius
layout(location=2) in vec4 aB;   // tail position (earlier in time), rotation
layout(location=3) in vec4 aC;   // colour (linear HDR), opacity
layout(location=4) in vec4 aS;   // sprite, tail brightness, lit (0..1), twinkle
uniform mat4 uVP, uCamMB; uniform vec2 uRes; uniform vec3 uCam, uCamF;
uniform float uFocal, uFocus, uAperture, uMaxCoc, uGain;
uniform vec4 uLamps[16]; uniform vec3 uLampCol, uAmb; uniform float uFogDen; uniform vec3 uFogCol;
out vec2 vST; out float vL, vR, vRp, vRot, vSpr, vFade, vM, vLod, vSK; out vec3 vCol;
void main(){
  vec4 ca = uVP * vec4(aA.xyz, 1.0), cb = uVP * (uCamMB * vec4(aB.xyz, 1.0));
  if (ca.w < 0.06) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (cb.w < 0.06) cb = ca;
  vec2 pa = ca.xy / ca.w * 0.5 * uRes, pb = cb.xy / cb.w * 0.5 * uRes;
  float z = ca.w;
  float rp = aA.w * uFocal / z;
  float coc = min(uAperture * abs(1.0 - uFocus / z), uMaxCoc);
  float rpe = max(rp, 0.55);
  float R = sqrt(rpe * rpe + coc * coc) + 0.35;
  vec2 d = pa - pb; float L = length(d);
  vec2 dir = L > 1e-3 ? d / L : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
  // quad from the tail (pb) to the head (pa), padded by R
  vec2 p = (aCorner.x < 0.0 ? pb - dir * R : pa + dir * R) + nrm * aCorner.y * R;
  vST = vec2((aCorner.x < 0.0 ? -R : L + R), aCorner.y * R);
  vL = L; vR = R; vRp = rpe; vRot = aB.w; vSpr = aS.x; vFade = aS.y;
  vM = coc * coc / (rpe * rpe + coc * coc);
  vLod = clamp(log2(256.0 / (2.0 * R)), 0.0, 7.0);
  float energy = (rpe * rpe) / (R * R);
  vSK = R / (R + 0.6366 * L);
  // lighting: lamps + ambient, mixed by 'lit'
  vec3 light = uAmb;
  for (int i = 0; i < 16; i++) {
    vec3 dl = uLamps[i].xyz - aA.xyz; float dd = dot(dl, dl);
    light += uLampCol * uLamps[i].w / (1.0 + dd * 0.7);
  }
  vec3 col = aC.rgb * mix(vec3(1.0), light, aS.z);
  float fog = exp(-z * uFogDen);
  col = col * fog;
  vCol = col * aC.a * energy * uGain * (1.0 + aS.w);
  gl_Position = vec4(p / (0.5 * uRes), ca.z / ca.w, 1.0);
}`;
const PART_FS = GLSL_HEAD + `
uniform sampler2DArray uAtlas;
in vec2 vST; in float vL, vR, vRp, vRot, vSpr, vFade, vM, vLod, vSK; in vec3 vCol;
out vec4 o;
float spr(vec2 q){
  float cs = cos(vRot), sn = sin(vRot);
  vec2 qr = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  float s = textureLod(uAtlas, vec3(qr * 0.5 + 0.5, vSpr), vLod + log2(1.0 + 3.0 * vM)).r;
  float b = textureLod(uAtlas, vec3(q * 0.5 + 0.5, 7.0), max(vLod - 0.5, 0.0)).r;
  return mix(s, b * 0.55, smoothstep(0.2, 0.8, vM));
}
void main(){
  if (vSpr < 0.5 || vL < 1.0) { // round sprite: the capsule is the exact smear
    float sc = clamp(vST.x, 0.0, vL);
    vec2 q = vec2(vST.x - sc, vST.y) / vR;
    if (dot(q, q) >= 1.0) discard;
    float along = vL > 0.5 ? mix(vFade, 1.0, sc / vL) : 1.0;
    o = vec4(vCol * spr(q) * along * vSK, 0.0);
  } else { // structured sprite: average copies along the path
    float acc = 0.0;
    for (int k = 0; k < 6; k++) {
      float f = (float(k) + 0.5) / 6.0;
      vec2 q = vec2(vST.x - vL * f, vST.y) / vR;
      if (dot(q, q) < 1.0) acc += spr(q) * mix(vFade, 1.0, f);
    }
    if (acc <= 0.0) discard;
    o = vec4(vCol * acc / 6.0, 0.0);
  }
}`;
class Particles {
  constructor(max = 60000) {
    this.max = max; this.n = 0;
    this.data = new Float32Array(max * 16);
    this.prog = program(PART_VS, PART_FS, 'parts');
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(1 + k); gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(1 + k, 1);
    }
    gl.bindVertexArray(null);
    this.atlas = buildAtlas();
  }
  clear() { this.n = 0; }
  // head a, tail b (null = no streak), world radius, rotation, rgb (HDR), opacity, sprite, tail brightness, lit, twinkle
  add(a, b, r, rot, col, op, spr = 0, fade = 0.3, lit = 0, tw = 0) {
    if (this.n >= this.max) return;
    const d = this.data, o = this.n++ * 16;
    b = b || a;
    d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = r;
    d[o + 4] = b[0]; d[o + 5] = b[1]; d[o + 6] = b[2]; d[o + 7] = rot;
    d[o + 8] = col[0]; d[o + 9] = col[1]; d[o + 10] = col[2]; d[o + 11] = op;
    d[o + 12] = spr; d[o + 13] = fade; d[o + 14] = lit; d[o + 15] = tw;
  }
  // draw particles whose view distance lies in [zmin, zmax)
  draw(cam, env, zmin = 0, zmax = 1e9, gain = 1, depthTest = true) {
    if (!this.n) return;
    let src = this.data, cnt = this.n;
    if (zmin > 0 || zmax < 1e9) {
      if (!this.tmp) this.tmp = new Float32Array(this.max * 16);
      cnt = 0;
      for (let i = 0; i < this.n; i++) {
        const o = i * 16, z = (src[o] - cam.pos[0]) * cam.f[0] + (src[o + 1] - cam.pos[1]) * cam.f[1] + (src[o + 2] - cam.pos[2]) * cam.f[2];
        if (z >= zmin && z < zmax) { this.tmp.set(src.subarray(o, o + 16), cnt * 16); cnt++; }
      }
      src = this.tmp;
      if (!cnt) return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, src, 0, cnt * 16);
    use(this.prog, {
      uVP: cam.vp, uCamMB: cam.mb || IDENT4, uRes: [IW, IH], uCam: cam.pos, uCamF: cam.f, uFocal: cam.focal, uFocus: cam.focus, uAperture: cam.aperture,
      uMaxCoc: cam.maxCoc, uGain: gain, uLamps: env.lampsFlat, uLampCol: env.lampCol, uAmb: env.partAmb, uFogDen: env.partFog || 0, uAtlas: this.atlas,
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (depthTest) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cnt);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  }
}
