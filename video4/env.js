// The world as one analytic ray-traced shader: sky (gradient, sun, clouds, rotating stars), the Neva (waves, rain rings,
// impact ripples, Fresnel reflections of the city and the lamps), the granite quay (slabs, wet sheen, melt spots),
// the parapet, the far bank (painted city texture) and fog lit by the lamps. Writes depth so particles can be occluded.
'use strict';
const ENV_FS = `
uniform vec2 uRes; uniform vec3 uCamPos, uCamF, uCamR, uCamU; uniform float uTanH, uNear, uFar;
uniform float uTime;
uniform vec3 uZen, uHor, uSunDir, uSunCol; uniform float uSunSize;
uniform float uCloudCov, uCloudSoft, uCloudH; uniform vec3 uCloudDk, uCloudLt; uniform vec2 uCloudOff; uniform vec2 uHole;
uniform float uStars, uStarRot, uStarBlur;
uniform sampler2D uCity0, uCity1;
uniform float uWinFrac, uWinPhase, uWinGain, uFlood, uGold, uFarLamps; uniform vec3 uCityAmb;
uniform vec3 uAmb;
uniform vec4 uLamps[16]; uniform vec3 uLampCol; uniform float uHalo, uLampR; uniform int uNL, uNR, uNS;
uniform float uWave, uRain, uWaterDark;
uniform vec4 uRip[24]; uniform float uRipT;
uniform vec4 uSpots[40]; uniform float uSpotT; uniform float uWet, uSnow;
uniform float uFogDen; uniform vec3 uFogCol; uniform float uAperture, uFocus, uMaxCoc;
in vec2 vUV; out vec4 o;

const float FARZ = 330.0, NEARZ = 26.0, QY = 3.0, PY = 4.05, PZ = 0.55;
const vec3 POLE = vec3(0.0, 0.8660254, -0.5);

float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 h33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
float fbm3(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }

// ---------------------------------------------------------------- sky
vec3 starField(vec3 d){
  // rotate about the celestial pole, blurred over the shutter for trails
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 6; k++) {
    float a = -(uStarRot - uStarBlur * float(k) / 5.0);
    float c = cos(a), s = sin(a);
    vec3 r = d * c + cross(POLE, d) * s + POLE * dot(POLE, d) * (1.0 - c);
    // cube-ish projection into cells
    vec3 ad = abs(r); vec2 uv; float face;
    if (ad.x > ad.y && ad.x > ad.z) { uv = r.yz / ad.x; face = sign(r.x); }
    else if (ad.y > ad.z) { uv = r.xz / ad.y; face = 2.0 + sign(r.y); }
    else { uv = r.xy / ad.z; face = 4.0 + sign(r.z); }
    vec2 g = uv * 160.0; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    vec3 hh = h33(vec3(id, face * 7.0));
    float br = pow(hh.z, 70.0) * 14.0;
    vec2 pp = f - (hh.xy - 0.5) * 0.7;
    acc += br * exp(-dot(pp, pp) * 160.0) * mix(vec3(0.8, 0.85, 1.0), vec3(1.0, 0.85, 0.7), hh.x);
  }
  return acc / 6.0;
}
vec3 sky(vec3 d){
  float e = clamp(d.y, -0.2, 1.0);
  vec3 c = mix(uHor, uZen, pow(clamp(e, 0.0, 1.0), 0.55));
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (0.25 * pow(sd, 6.0) + 0.6 * pow(sd, 60.0) + 20.0 * smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, sd));
  if (uStars > 0.0 && d.y > 0.0) c += starField(d) * uStars * smoothstep(0.0, 0.25, d.y);
  if (d.y > 0.0 && uCloudCov < 1.0) {
    float t = (uCloudH - uCamPos.y) / max(d.y, 0.02);
    vec2 p = (uCamPos.xz + d.xz * t) * 0.00045 + uCloudOff;
    float n = fbm(p);
    float hole = uHole.x * smoothstep(uHole.y, 0.0, acos(clamp(dot(d, uSunDir), -1.0, 1.0)));
    float cov = uCloudCov + hole;
    float den = smoothstep(cov, cov + uCloudSoft, n);
    float n2 = fbm(p + uSunDir.xz * 0.06);
    float lit = clamp(0.5 + (n - n2) * 4.0, 0.0, 1.0);
    vec3 cc = mix(uCloudDk, uCloudLt, lit) + uSunCol * 0.6 * pow(sd, 4.0) * (1.0 - den) * lit;
    float fade = smoothstep(0.0, 0.18, d.y);
    c = mix(c, cc, den * fade);
  }
  return c;
}

vec3 skyF(vec3 d){ return mix(sky(d), uFogCol, (1.0 - exp(-600.0 * uFogDen)) * smoothstep(0.35, 0.0, d.y)); }
// ---------------------------------------------------------------- lamps
vec3 lampDiffuse(vec3 p, vec3 n){
  vec3 acc = vec3(0.0);
  for (int i = 0; i < uNL; i++) {
    vec3 l = uLamps[i].xyz - p; float dd = dot(l, l);
    acc += uLamps[i].w * max(dot(n, l * inversesqrt(dd)), 0.0) / (1.0 + dd / (uLampR * uLampR));
  }
  return acc * uLampCol;
}
vec3 lampSpec(vec3 p, vec3 r, float rough, float stretch){
  vec3 acc = vec3(0.0);
  for (int i = 0; i < uNL; i++) {
    vec3 l = uLamps[i].xyz - p; float d = length(l); l /= d;
    vec3 x = r - l;
    // anisotropic lobe: tolerant vertically (rippled water stretches reflections into columns)
    float e = (x.x * x.x + x.z * x.z) / (rough * rough) + x.y * x.y / (rough * rough * stretch * stretch);
    acc += uLamps[i].w * exp(-e) / (1.0 + d * d * 0.004);
  }
  return acc * uLampCol;
}
vec3 lampHalo(vec3 ro, vec3 rd, float tmax){
  vec3 acc = vec3(0.0);
  for (int i = 0; i < uNL; i++) {
    vec3 l = uLamps[i].xyz - ro;
    float tc = dot(l, rd); float h2 = max(dot(l, l) - tc * tc, 1e-4), h = sqrt(h2);
    float a = atan((tmax - tc) / h) - atan(-tc / h);
    acc += uLamps[i].w * a / h * exp(-h * 0.45);
  }
  return acc * uLampCol * uHalo;
}

// ---------------------------------------------------------------- far bank
vec4 city(vec2 xy, float lodBias, bool near){ // xy = (x, height above the quay); returns premultiplied colour + coverage
  vec2 uv = vec2((xy.x + 800.0) / 1600.0, 1.0 - xy.y / 200.0);
  if (uv.y < 0.0) return vec4(0.0);
  vec4 a = texture(uCity0, uv, lodBias);
  // up close, window ids must not be interpolated (blended ids light up window edges as frames)
  vec4 b = near ? texelFetch(uCity1, ivec2(fract(uv.x) * float(textureSize(uCity1, 0).x), clamp(uv.y, 0.0, 0.999) * float(textureSize(uCity1, 0).y)), 0) : texture(uCity1, uv, lodBias);
  vec3 c = a.rgb * uCityAmb;
  // windows: id decides whether lit, its warmth and brightness
  float id = b.r;
  if (id > 0.003) {
    float on = step(fract(id * 7.31 + uWinPhase * 0.618), uWinFrac);
    vec3 wc = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.82, 0.55), fract(id * 13.7));
    if (fract(id * 31.1) > 0.9) wc = vec3(0.6, 0.75, 1.0);
    c += wc * on * uWinGain * (near ? 0.5 : 1.0) * (0.5 + fract(id * 5.3)) * a.a;
  }
  c += vec3(1.0, 0.78, 0.45) * b.g * uGold * (0.6 + 0.4 * a.a);
  c += vec3(1.0, 0.75, 0.48) * b.b * uFlood * a.rgb * 2.0 * (near ? 0.0 : 1.0);
  if (near) c *= 0.5;   // the near side is a dark backdrop, not a floodlit landmark
  return vec4(c, a.a);
}
vec3 farBank(vec3 p, vec3 rd, float lodBias){
  // quay wall below the city, a row of lamps along it
  vec3 c;
  if (p.y < QY) { c = vec3(0.04, 0.035, 0.035) * uCityAmb * 3.0 * (0.8 + 0.4 * vnoise(p.xy * vec2(0.5, 2.0))); c = mix(c, uFogCol, 1.0 - exp(-length(p - uCamPos) * uFogDen)); }
  else {
    vec4 cc = city(vec2(p.x, p.y - QY), lodBias, false);
    c = cc.rgb + cc.rgb / max(uCityAmb, vec3(1e-3)) * vec3(1.0, 0.6, 0.3) * uFarLamps * 0.05 * exp(-(p.y - QY) / 7.0);
    float fg = 1.0 - exp(-length(p - uCamPos) * uFogDen);
    c = mix(c, uFogCol * cc.a, fg) + skyF(rd) * (1.0 - cc.a);
  }
  if (uFarLamps > 0.0) {
    float lx = (fract(p.x / 22.0 + 0.5) - 0.5) * 22.0;
    float dy = p.y - (QY + 4.6);
    c += vec3(1.0, 0.68, 0.36) * uFarLamps * (exp(-(lx * lx + dy * dy) * 3.0) * 12.0 + exp(-(lx * lx + dy * dy) * 0.12) * 0.5);
  }
  return c;
}

// ---------------------------------------------------------------- water
vec2 rainRings(vec2 p, float t){
  vec2 g = vec2(0.0);
  for (int L = 0; L < 2; L++) {
    float sc = L == 0 ? 2.2 : 3.7;
    vec2 q = p * sc + float(L) * 17.0, id = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = id + vec2(i, j); vec2 hh = h22(c + float(L) * 3.1);
      float ph = fract(t * (0.9 + 0.5 * hh.x) + hh.y);
      vec2 dv = q - (c + hh); float d = length(dv);
      float r = ph * 1.1, w = d - r;
      float env = exp(-w * w * 40.0) * (1.0 - ph) * (1.0 - ph);
      g += dv / max(d, 1e-3) * cos(w * 30.0) * env;
    }
  }
  return g * uRain * 0.6;
}
vec2 impacts(vec2 p){
  vec2 g = vec2(0.0);
  for (int i = 0; i < uNR; i++) {
    vec4 R = uRip[i]; float age = uRipT - R.z;
    if (R.w <= 0.0 || age <= 0.0 || age > 3.0) continue;
    vec2 dv = p - R.xy; float d = length(dv);
    float r = 0.06 + age * 0.32, w = d - r;
    float env = exp(-w * w * 260.0) * exp(-age * 1.4) * R.w;
    float env2 = exp(-pow(d - r * 0.55, 2.0) * 300.0) * exp(-age * 2.0) * R.w * 0.6;
    g += dv / max(d, 1e-3) * (cos(w * 70.0) * env + cos((d - r * 0.55) * 80.0) * env2);
  }
  return g;
}
vec3 waterNormal(vec3 p, float t, float foot, out float rough){
  // foot = pixel footprint on the water (m); waves shorter than ~2 footprints are filtered out and become roughness
  vec2 x = p.xz;
  vec2 g = vec2(0.0); rough = 0.0;
  vec4 W[3]; W[0] = vec4(0.12, 0.4, 1.1, 0.05); W[1] = vec4(-0.35, 0.47, 1.4, 0.04); W[2] = vec4(0.83, 0.37, 1.9, 0.025);
  for (int i = 0; i < 3; i++) {
    float lam = 6.2832 / length(W[i].xy), k = smoothstep(0.7, 0.2, foot / lam);
    g += normalize(W[i].xy) * cos(dot(x, W[i].xy) - t * W[i].z) * W[i].w * 2.5 * k;
    rough += W[i].w * (1.0 - k);
  }
  float kc = smoothstep(0.35, 0.08, foot);
  if (kc > 0.0) {
    vec2 q = x * vec2(1.3, 2.6) + vec2(t * 0.35, t * 0.2);
    float e = 0.05;
    float n0 = fbm3(q), nx = fbm3(q + vec2(e, 0.0)), nz = fbm3(q + vec2(0.0, e));
    g += vec2(nx - n0, nz - n0) / e * 0.06 * kc;
  }
  rough += 0.09 * (1.0 - kc);
  g *= uWave; rough *= uWave;
  if (uRain > 0.0) g += rainRings(x, t) * kc;
  g += impacts(x) * 0.9;
  return normalize(vec3(-g.x, 1.0, -g.y));
}
// ---------------------------------------------------------------- granite
vec3 slabInfo(vec2 x){ // returns (joint mask, slab id, edge distance)
  vec2 s = vec2(1.6, 1.0);
  float row = floor(x.y / s.y);
  vec2 q = vec2(x.x / s.x + 0.5 * mod(row, 2.0), x.y / s.y);
  vec2 f = fract(q), id = floor(q);
  vec2 e = min(f, 1.0 - f) * s;
  float ed = min(e.x, e.y);
  return vec3(smoothstep(0.004, 0.03, ed), h21(id), ed);
}
float spotMask(vec2 x, out float core){
  float m = 0.0; core = 0.0;
  for (int i = 0; i < uNS; i++) {
    vec4 S = uSpots[i]; float age = uSpotT - S.z;
    if (S.w <= 0.0 || age <= 0.0) continue;
    vec2 dv = x - S.xy; float d = length(dv);
    float r = S.w * (1.0 - exp(-age * 2.2)) * (0.75 + 0.25 * smoothstep(0.0, 3.0, age));
    vec2 dir = dv / max(d, 1e-4);   // seamless angular noise: sample noise on a circle
    float edge = r * (1.0 + 0.34 * (vnoise(dir * 1.4 + S.xy * 9.0 + age * 0.05) - 0.5) + 0.1 * (vnoise(dir * 3.5 + S.yx * 7.0) - 0.5));
    float k = 1.0 - smoothstep(edge * 0.7, edge, d);
    m = max(m, k);
    core = max(core, (1.0 - smoothstep(0.0, edge * 0.7, d)) * exp(-age * 0.5));
  }
  return m;
}

// ---------------------------------------------------------------- secondary rays (reflections)
vec3 secondary(vec3 ro, vec3 rd, float lodBias){
  // far bank / near buildings / sky only (cheap)
  if (rd.z < -1e-4) {
    float t = (-FARZ - ro.z) / rd.z; vec3 p = ro + rd * t;
    if (p.y > -2.0 && p.y < QY + 200.0) {
      return farBank(vec3(p.x, max(p.y, 0.0), p.z), rd, lodBias);
    }
  } else if (rd.z > 1e-4) {
    float t = (NEARZ - ro.z) / rd.z; vec3 p = ro + rd * t;
    if (p.y > QY && p.y < QY + 40.0) {
      vec4 cc = city(vec2(-p.x * 0.7 + 300.0, p.y - QY), lodBias, true);
      return mix(cc.rgb, uFogCol * cc.a, 1.0 - exp(-t * uFogDen)) + skyF(rd) * (1.0 - cc.a);
    }
    if (p.y <= QY) return uAmb * 0.08;
  }
  return skyF(rd);
}

void main(){
  vec2 ndc = vUV * 2.0 - 1.0;
  vec3 rd = normalize(uCamF + ndc.x * uTanH * (uRes.x / uRes.y) * uCamR + ndc.y * uTanH * uCamU);
  vec3 ro = uCamPos;
  // ---- intersect
  float tBest = 1e9; int mat = 0; vec3 nrm = vec3(0.0, 1.0, 0.0);
  if (rd.y < 0.0 && ro.y > 0.0) { float t = -ro.y / rd.y; vec3 p = ro + rd * t; if (p.z < 0.0 && p.z > -FARZ && t < tBest) { tBest = t; mat = 1; } }
  if (rd.y < 0.0 && ro.y > QY) { float t = (QY - ro.y) / rd.y; vec3 p = ro + rd * t; if (p.z > PZ && p.z < NEARZ && t < tBest) { tBest = t; mat = 2; nrm = vec3(0, 1, 0); } }
  if (rd.z > 0.0 && ro.z < 0.0) { float t = -ro.z / rd.z; vec3 p = ro + rd * t; if (p.y > 0.0 && p.y < QY && t < tBest) { tBest = t; mat = 4; nrm = vec3(0, 0, -1); } }
  { // parapet box, unbounded in x
    vec3 inv = 1.0 / rd;
    vec2 ty = (vec2(QY, PY) - ro.y) * inv.y, tz = (vec2(0.0, PZ) - ro.z) * inv.z;
    float tn = max(min(ty.x, ty.y), min(tz.x, tz.y)), tf = min(max(ty.x, ty.y), max(tz.x, tz.y));
    if (tn < tf && tf > 0.0 && tn > 0.0 && tn < tBest) {
      tBest = tn; mat = 3;
      nrm = min(ty.x, ty.y) > min(tz.x, tz.y) ? vec3(0, -sign(rd.y), 0) : vec3(0, 0, -sign(rd.z));
    }
  }
  if (rd.z < 0.0 && ro.z > -FARZ) { float t = (-FARZ - ro.z) / rd.z; vec3 p = ro + rd * t; if (p.y > 0.0 && p.y < QY + 200.0 && t < tBest) { tBest = t; mat = 5; nrm = vec3(0, 0, 1); } }
  if (rd.z > 0.0 && ro.z < NEARZ) { float t = (NEARZ - ro.z) / rd.z; vec3 p = ro + rd * t; if (p.y > QY && p.y < QY + 40.0 && t < tBest) { tBest = t; mat = 6; nrm = vec3(0, 0, -1); } }

  vec3 col; float depthT = tBest;
  vec3 p = ro + rd * tBest;
  float pixAng = 2.0 * uTanH / uRes.y; // radians per pixel
  if (mat == 0) { col = vec3(0.0); depthT = 1e9; }
  else if (mat == 1) {
    float foot = tBest * pixAng / max(-rd.y, 0.015);
    float rough;
    vec3 n = waterNormal(p, uTime, foot, rough);
    float cosI = max(dot(-rd, n), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosI, 5.0);
    vec3 r = reflect(rd, n); r.y = abs(r.y);
    float lod = log2(max(tBest * pixAng * CITY_PPM, 1.0)) + 0.8 + rough * 30.0;
    vec3 refl = secondary(p, r, lod);
    vec3 body = vec3(0.020, 0.028, 0.032) * uWaterDark + uAmb * 0.03;
    col = mix(body, refl, F * (1.0 - rough * 2.0));
    col += lampSpec(p, r, 0.05 + 0.04 * uWave + rough * 0.6, 7.0) * (0.3 + 0.7 * F);
  }
  else if (mat == 2 || mat == 3 || mat == 4) {
    vec3 base; float wet = uWet, rough = 0.25;
    if (mat == 2) {
      vec3 si = slabInfo(p.xz);
      float v = 0.75 + 0.35 * si.y + 0.25 * (fbm3(p.xz * 6.0) - 0.5) + 0.12 * (vnoise(p.xz * 40.0) - 0.5);
      base = vec3(0.26, 0.25, 0.25) * v * mix(0.35, 1.0, si.x);
      float core; float sp = spotMask(p.xz, core);
      wet = clamp(wet + sp, 0.0, 1.0);
      base *= mix(1.0, 0.18, sp);
      base += vec3(0.02, 0.03, 0.05) * core;
      rough = mix(0.25, 0.05, sp);
      float sn = uSnow * smoothstep(0.45, 0.75, fbm3(p.xz * 3.0)) * (1.0 - sp);
      base = mix(base, vec3(0.85, 0.88, 0.95), sn);
      wet *= 1.0 - sn;
    } else if (mat == 3) {
      float v = 0.8 + 0.25 * (fbm3(p.xy * vec2(3.0, 6.0) + p.z) - 0.5) + 0.15 * (vnoise(p.xz * 30.0 + p.y * 20.0) - 0.5);
      float block = smoothstep(0.0, 0.025, abs(fract(p.x / 2.4) - 0.5) * 2.4 - 0.01);
      base = vec3(0.2, 0.17, 0.165) * v * mix(0.45, 1.0, block);
      if (nrm.y > 0.5) { float sn = uSnow * smoothstep(0.35, 0.6, fbm3(p.xz * 4.0)); base = mix(base, vec3(0.9, 0.92, 1.0), sn); wet *= 1.0 - sn; }
    } else {
      float v = 0.7 + 0.3 * fbm3(p.xy * vec2(1.0, 3.0));
      float course = smoothstep(0.0, 0.03, abs(fract(p.y / 0.75) - 0.5) * 0.75 - 0.01);
      base = vec3(0.2, 0.15, 0.14) * v * mix(0.5, 1.0, course);
      base *= mix(0.6, 1.0, smoothstep(0.0, 1.2, p.y)); // tide line
    }
    col = base * (uAmb + lampDiffuse(p + nrm * 0.02, nrm));
    if (nrm.y < 0.5) wet = 0.0;
    if (wet > 0.0) {
      vec3 n2 = normalize(nrm + vec3(vnoise(p.xz * 9.0) - 0.5, 0.0, vnoise(p.xz * 9.0 + 7.0) - 0.5) * rough * 0.4);
      vec3 r = reflect(rd, n2);
      float F = 0.04 + 0.96 * pow(1.0 - max(dot(-rd, n2), 0.0), 5.0);
      float lod = log2(max(tBest * pixAng * CITY_PPM, 1.0)) + 2.0 + rough * 8.0;
      col = mix(col, secondary(p, r, lod), F * wet * 0.8);
      col += lampSpec(p, r, 0.06 + rough * 0.4, 2.5) * wet * (0.02 + 0.18 * F);
    }
  }
  else if (mat == 5) {
    float lod = log2(max(tBest * pixAng * CITY_PPM, 1.0));
    col = farBank(p, rd, lod);
  }
  else {
    float lod = log2(max(tBest * pixAng * CITY_PPM, 1.0)) + 1.0;
    vec4 cc = city(vec2(-p.x * 0.7 + 300.0, p.y - QY), lod, true);
    col = mix(cc.rgb, uFogCol * cc.a, 1.0 - exp(-tBest * uFogDen)) + skyF(rd) * (1.0 - cc.a);
    if (cc.a < 0.5) depthT = 1e9;
  }
  // fog and the lamps' glow in it
  float tf = min(tBest, 2000.0);
  float fog = 1.0 - exp(-tf * uFogDen);
  if (mat == 0) col = skyF(rd);
  else if (mat < 5) col = mix(col, uFogCol, fog);
  if (uHalo > 0.0 && uNL > 0) col += lampHalo(ro, rd, min(tBest, 60.0));
  float vz = depthT * dot(rd, uCamF);
  o = vec4(col, min(uAperture * abs(1.0 - uFocus / max(vz, 0.05)), uMaxCoc));
  gl_FragDepth = depthT > 1e8 ? 1.0 : clamp(0.5 * ((uFar + uNear) / (uFar - uNear) - 2.0 * uFar * uNear / ((uFar - uNear) * vz)) + 0.5, 0.0, 1.0);
}`;
const ENV = {};
ENV.init = () => {
  buildCity();
  ENV.prog = fullProg(`#define CITY_PPM ${CITY.ppm.toFixed(3)}\n` + ENV_FS);
};
ENV.defaults = () => ({
  time: 0, zen: [0.018, 0.04, 0.115], hor: [0.1, 0.12, 0.2], sunDir: [0, 0.1, -1], sunCol: [0, 0, 0], sunSize: 0.0004,
  cloudCov: 1.0, cloudSoft: 0.25, cloudH: 1800, cloudDk: [0.05, 0.06, 0.09], cloudLt: [0.12, 0.13, 0.18], cloudOff: [0, 0], hole: [0, 0.5],
  stars: 0, starRot: 0, starBlur: 0,
  winFrac: 0.45, winPhase: 0, winGain: 2.2, flood: 0.1, gold: 0.3, farLamps: 1.0, cityAmb: [0.05, 0.06, 0.09],
  amb: [0.05, 0.06, 0.09], lamps: [], lampCol: [1.0, 0.62, 0.3], halo: 0.0015, lampR: 1.3,
  wave: 0.7, rain: 0, waterDark: 1, rips: [], ripT: 0, spots: [], spotT: 0, wet: 0.3, snow: 0,
  fogDen: 0.0012, fogCol: [0.08, 0.09, 0.12],
});
// lamps: [{p:[x,y,z], i}] -> flat uniform array (16 slots)
ENV.flatLamps = lamps => { const a = new Float32Array(64); lamps.slice(0, 16).forEach((l, k) => { a.set(l.p, 4 * k); a[4 * k + 3] = l.i; }); return a; };
ENV.flat4 = (arr, n) => { const a = new Float32Array(4 * n); arr.slice(0, n).forEach((v, k) => a.set(v, 4 * k)); return a; };
ENV.draw = (cam, e) => {
  use(ENV.prog, {
    uRes: [IW, IH], uNL: Math.min(16, e.lamps.length), uNR: Math.min(24, e.rips.length), uNS: Math.min(40, e.spots.length), uCamPos: cam.pos, uCamF: cam.f, uCamR: cam.r, uCamU: cam.u, uTanH: cam.tanH, uNear: NEAR, uFar: FAR,
    uTime: e.time, uZen: e.zen, uHor: e.hor, uSunDir: v3.norm(e.sunDir), uSunCol: e.sunCol, uSunSize: e.sunSize,
    uCloudCov: e.cloudCov, uCloudSoft: e.cloudSoft, uCloudH: e.cloudH, uCloudDk: e.cloudDk, uCloudLt: e.cloudLt, uCloudOff: e.cloudOff, uHole: e.hole,
    uStars: e.stars, uStarRot: e.starRot, uStarBlur: e.starBlur,
    uCity0: CITY.tex0, uCity1: CITY.tex1, uWinFrac: e.winFrac, uWinPhase: e.winPhase, uWinGain: e.winGain, uFlood: e.flood, uGold: e.gold,
    uFarLamps: e.farLamps, uCityAmb: e.cityAmb, uAmb: e.amb, uLamps: e.lampsFlat, uLampCol: e.lampCol, uHalo: e.halo, uLampR: e.lampR,
    uWave: e.wave, uRain: e.rain, uWaterDark: e.waterDark, uRip: ENV.flat4(e.rips, 24), uRipT: e.ripT, uSpots: ENV.flat4(e.spots, 40), uSpotT: e.spotT,
    uWet: e.wet, uSnow: e.snow, uFogDen: e.fogDen, uFogCol: e.fogCol, uAperture: cam.aperture, uFocus: cam.focus, uMaxCoc: cam.maxCoc,
  });
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
  drawFull();
  gl.depthFunc(gl.LEQUAL); gl.disable(gl.DEPTH_TEST);
};
