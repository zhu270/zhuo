// The girl: a soft, outline-free cartoon figure with rubber-hose limbs.
// Hair locks and scarf tails are 3D verlet ropes simulated ahead of time, so they swing, trail and fly out when she spins.
'use strict';
const G = {
  skin: '#ffe4d6', skinSh: '#f4c4b2', hair: '#2a2136', hairHi: '#54456e', coat: '#d6a06a', coatSh: '#b47f4c',
  coatDk: '#8d5c36', scarf: '#e2473b', scarfSh: '#b9342b', scarfHi: '#f2735f', tights: '#3a3047', boot: '#6e4532',
  bootHi: '#93624a', mitten: '#e2473b', eye: '#2a2030', iris: '#7a4a3a', mouth: '#a8404e', tongue: '#f07f86',
  blush: '#ff8e98', nose: '#ff6f78',
};
const HEAD_H = 470, HEAD_R = 64;

function girlDefault() {
  return {
    x: 0, y: 0, s: 1, yaw: 0, lean: 0, bob: 0, squash: 0, headTilt: 0, headYaw: 0, headPitch: 0,
    armL: { a: 16, d: 138, b: 6, bend: 1 }, armR: { a: 16, d: 138, b: 6, bend: 1 },
    legL: { a: 2, d: 165, b: 0, lift: 0 }, legR: { a: 2, d: 165, b: 0, lift: 0 },
    eyes: 1, happy: 0, look: [0, 0], smile: 0.4, mouthO: 0, mouthOpen: 0, brow: 0, browSad: 0, blush: 0.5,
    nose: 0, drops: 0, sparkle: 0, flare: 0, sway: 0, vx: 0, wind: 0.3, t: 0,
  };
}
function girlPose(o) { const p = girlDefault(); for (const k in o) p[k] = o[k]; return p; }

// ---------------------------------------------------------------- physics
const HAIR_ANG = [0.5, 0.62, 0.74, 0.87, 1.0, 1.13, 1.26, 1.38, 1.5].map(v => v * Math.PI);
const LOCK_ANG = [0.47 * Math.PI, -0.47 * Math.PI];
function bodyToLocal(a, b, h, yaw) { // body space (a right, b forward, h up) -> local frame (X screen-right, Y down, Z toward camera)
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [a * c + b * s, -h, -a * s + b * c];
}
function ropeAnchors(p) {
  const out = [];
  const lift = p.bob, yaw = p.yaw + p.headYaw * 0.4;
  for (const th of HAIR_ANG) out.push(bodyToLocal(Math.sin(th) * 64, Math.cos(th) * 60, HEAD_H - 8 + lift, yaw));
  for (const th of LOCK_ANG) out.push(bodyToLocal(Math.sin(th) * 66, Math.cos(th) * 66, HEAD_H - 16 + lift, yaw));
  out.push(bodyToLocal(16, 38, 398 + lift, p.yaw));
  out.push(bodyToLocal(26, 33, 396 + lift, p.yaw));
  return out;
}
const ROPES = [...HAIR_ANG.map((th, k) => ({ n: 6, seg: 26 + 7 * Math.sin(k / 8 * Math.PI) })), ...LOCK_ANG.map(() => ({ n: 4, seg: 26 })),
  { n: 7, seg: 19 }, { n: 6, seg: 19 }];

class GirlSim {
  // stateFn(t) -> pose; simulate [t0 - pre, t1] at 240 Hz, store every 2nd step
  constructor(stateFn, t0, t1, pre = 1.6) {
    this.t0 = t0 - pre; this.t1 = t1 + 0.1; this.hz = 120;
    const sub = 2, dt = 1 / (this.hz * sub);
    const nrec = Math.ceil((this.t1 - this.t0) * this.hz) + 2;
    const nodes = ROPES.reduce((s, r) => s + r.n, 0);
    this.nodes = nodes;
    this.rec = new Float32Array(nrec * nodes * 3);
    let p = stateFn(this.t0);
    let anc = ropeAnchors(p);
    // init hanging straight down
    const pos = [], prev = [];
    ROPES.forEach((r, k) => {
      for (let i = 0; i < r.n; i++) {
        const q = [anc[k][0], anc[k][1] + i * r.seg, anc[k][2] - (k < 9 ? 6 * i : 0)];
        pos.push(q.slice()); prev.push(q.slice());
      }
    });
    let vprev = p.vx || 0;
    let ri = 0;
    for (let step = 0; ri < nrec; step++) {
      const t = this.t0 + step * dt;
      p = stateFn(t);
      anc = ropeAnchors(p);
      const v = p.vx || 0, acc = (v - vprev) / dt; vprev = v;
      const wnd = p.wind === undefined ? 0.3 : p.wind;
      const wx = (60 + 140 * fbm(t * 0.35, 3)) * wnd, wz = -40 * wnd * fbm(t * 0.5, 9);
      let off = 0;
      ROPES.forEach((r, k) => {
        const isScarf = k >= 11, isLock = k >= 9 && k < 11;
        const g = isScarf ? 2600 : 2000, drag = isLock ? 0.06 : 0.035;
        for (let i = 0; i < r.n; i++) {
          const q = pos[off + i], o = prev[off + i];
          if (i === 0) { o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; q[0] = anc[k][0]; q[1] = anc[k][1]; q[2] = anc[k][2]; continue; }
          let ax = -acc * 0.9 + wx * (i / r.n) * (isScarf ? 1.4 : 1), ay = g, az = wz * (i / r.n);
          if (!isScarf) { // a little volume: hair springs outward from the head
            // mostly sideways: a strong push straight back would foreshorten the strands in back view
            const an = anc[k], dl = Math.hypot(an[0], an[2]) || 1, f = 520 * (1 - i / (r.n + 1));
            const cyw = Math.cos(p.yaw), syw = Math.sin(p.yaw);
            const ba = an[0] * cyw - an[2] * syw, bb = (an[0] * syw + an[2] * cyw) * 0.3; // to body space, damp the back/front part
            ax += (ba * cyw + bb * syw) / dl * f; az += (-ba * syw + bb * cyw) / dl * f;
          }
          const nx = q[0] + (q[0] - o[0]) * (1 - drag) + ax * dt * dt;
          const ny = q[1] + (q[1] - o[1]) * (1 - drag) + ay * dt * dt;
          const nz = q[2] + (q[2] - o[2]) * (1 - drag) + az * dt * dt;
          o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; q[0] = nx; q[1] = ny; q[2] = nz;
        }
        for (let it = 0; it < 4; it++) {
          for (let i = 1; i < r.n; i++) {
            const a = pos[off + i - 1], b = pos[off + i];
            const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
            const d = Math.hypot(dx, dy, dz) || 1, k2 = (d - r.seg) / d;
            if (i === 1) { b[0] -= dx * k2; b[1] -= dy * k2; b[2] -= dz * k2; }
            else { a[0] += dx * k2 * 0.5; a[1] += dy * k2 * 0.5; a[2] += dz * k2 * 0.5; b[0] -= dx * k2 * 0.5; b[1] -= dy * k2 * 0.5; b[2] -= dz * k2 * 0.5; }
          }
          // keep hair and scarf outside the body (vertical capsule + head sphere)
          for (let i = 1; i < r.n; i++) {
            const q = pos[off + i];
            const h = -q[1] - p.bob;
            let rad = h > 420 ? 0 : h > 330 ? 60 : h > 300 ? 52 : h > 150 ? lerp(84, 50, (h - 150) / 150) : 0;
            if (isScarf) rad = h > 300 ? 44 : h > 150 ? lerp(80, 46, (h - 150) / 150) : 0;
            if (rad > 0) {
              const d = Math.hypot(q[0], q[2]);
              if (d < rad) { const k3 = rad / (d || 1); q[0] *= k3; q[2] = d ? q[2] * k3 : rad; }
            }
            const hy = -(HEAD_H + p.bob), dy = q[1] - hy, dh = Math.hypot(q[0], dy, q[2]);
            if (!isScarf && dh < HEAD_R + 4) { const k4 = (HEAD_R + 4) / (dh || 1); q[0] *= k4; q[2] *= k4; q[1] = hy + dy * k4; }
          }
        }
        off += r.n;
      });
      if (step % sub === 0) {
        const base = ri * nodes * 3;
        for (let i = 0; i < nodes; i++) { this.rec[base + 3 * i] = pos[i][0]; this.rec[base + 3 * i + 1] = pos[i][1]; this.rec[base + 3 * i + 2] = pos[i][2]; }
        ri++;
      }
    }
  }
  at(t) {
    const f = clamp((t - this.t0) * this.hz, 0, this.rec.length / (this.nodes * 3) - 1.001);
    const i = Math.floor(f), k = f - i, n = this.nodes * 3, out = [];
    let off = 0;
    for (const r of ROPES) {
      const rope = [];
      for (let j = 0; j < r.n; j++) {
        const a = (i * this.nodes + off + j) * 3, b = a + n;
        rope.push([lerp(this.rec[a], this.rec[b], k), lerp(this.rec[a + 1], this.rec[b + 1], k), lerp(this.rec[a + 2], this.rec[b + 2], k)]);
      }
      out.push(rope);
      off += r.n;
    }
    return out;
  }
}

// ---------------------------------------------------------------- drawing
function drawGirl(p, ropes) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.s, p.s);
  const yaw = p.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const front = cy > -0.05;
  const w = 0.8 + 0.2 * Math.abs(cy);
  const X = (a, b) => a * cy + b * sy, Z = (a, b) => -a * sy + b * cy;
  const bob = p.bob;
  // contact shadow
  ellipse(0, 2, 70, 13, 'rgba(30,25,45,0.22)');

  // limbs in screen space
  const leg = (side, L) => {
    const hip = [X(side * 22, 0), -165 - bob * 0.3];
    const foot = [X(side * 22 + side * L.a, L.b), -165 + L.d - (L.lift || 0)];
    const fwd = sy >= 0 ? 1 : -1;
    const bend = clamp((165 - (foot[1] - hip[1])) / 60, 0, 1) * 30 + 6;
    const ctl = [(hip[0] + foot[0]) / 2 + fwd * bend * Math.abs(sy) + (1 - Math.abs(sy)) * side * 4, (hip[1] + foot[1]) / 2];
    return { hip, foot, ctl, z: Z(side * 22, L.b) };
  };
  const arm = (side, A) => {
    const sh = [X(side * 44 * w / 0.9, 0), -382 - bob];
    const ha = side * (44 + A.a), hb = A.b, hh = 382 - A.d;
    const hand = [X(ha, hb), -hh - bob];
    const mid = [(sh[0] + hand[0]) / 2, (sh[1] + hand[1]) / 2];
    let nx = -(hand[1] - sh[1]), ny = hand[0] - sh[0];
    const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    if (ny < 0) { nx = -nx; ny = -ny; } // elbow bulges downward
    const reach = Math.hypot(hand[0] - sh[0], hand[1] - sh[1]);
    const bulge = clamp((150 - reach) / 150, 0, 1) * 55 * (A.bend === undefined ? 1 : A.bend) + 6;
    const ctl = [mid[0] + nx * bulge + side * 6 * Math.abs(cy), mid[1] + ny * bulge];
    return { sh, hand, ctl, z: Z(ha, hb), side };
  };
  const legs = [leg(-1, p.legL), leg(1, p.legR)].sort((a, b) => a.z - b.z);
  const arms = [arm(-1, p.armL), arm(1, p.armR)];
  const drawLeg = L => {
    const pts = qpts(L.hip, L.ctl, L.foot, 8);
    tube(pts, 34, 26, G.tights);
    const bp = pts.slice(5);
    tube(bp, 30, 30, G.boot);
    const toe = 15 * sy, fw = 18 + 12 * Math.abs(sy);
    ellipse(L.foot[0] + toe, L.foot[1] - 4, fw, 13, G.boot);
    ctx.globalAlpha = 0.5; ellipse(bp[0][0] - 4, bp[0][1] + 6, 6, 9, G.bootHi); ctx.globalAlpha = 1;
  };
  const drawArm = A => {
    const pts = qpts(A.sh, A.ctl, A.hand, 9);
    tube(pts, 32, 26, G.coat);
    // cuff
    const n = pts.length, e = pts[n - 1], q = pts[n - 3];
    const dx = e[0] - q[0], dy = e[1] - q[1], d = Math.hypot(dx, dy) || 1;
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = G.coatDk; ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(e[0] - dx / d * 10, e[1] - dy / d * 10); ctx.lineTo(e[0] - dx / d * 2, e[1] - dy / d * 2); ctx.stroke(); ctx.restore();
    const mx = e[0] + dx / d * 14, my = e[1] + dy / d * 14;
    circle(mx, my, 19, G.mitten);
    circle(mx - A.side * 13 * cy + dy / d * 4, my - 6 + dx / d * 0, 8.5, G.mitten);
    circle(mx - 6, my - 7, 6, 'rgba(255,170,150,0.45)');
    A.mitten = [mx, my];
  };
  const drawRope = (pts, w0, w1, col) => tube(pts.map(q => [q[0], q[1]]), w0, w1, col);
  const ropeZ = r => r.reduce((s, q) => s + q[2], 0) / r.length;

  const hairBack = [], hairFront = [];
  if (ropes) {
    for (let k = 0; k < 11; k++) {
      const z = k < 8 ? (ropeZ(ropes[k]) + ropeZ(ropes[k + 1])) / 2 : ropeZ(ropes[k]);
      (z < (k >= 9 ? 6 : 0) ? hairBack : hairFront).push(k);
    }
  }
  const drawHairRope = k => {
    const r = ropes[k];
    if (k < 9) {
      drawRope(r, 30, 22, G.hair);
      if (k < 8) { // fill the sheet between this strand and the next one
        const r2 = ropes[k + 1];
        ctx.beginPath(); curve(r.map(q => [q[0], q[1]])); curveTo(r2.map(q => [q[0], q[1]]).reverse()); ctx.closePath();
        ctx.fillStyle = G.hair; ctx.fill();
      }
    } else drawRope(r, 20, 11, G.hair);
  };
  const scarfBehind = ropes ? [11, 12].filter(k => ropeZ(ropes[k]) < 0) : [];
  const scarfFront = ropes ? [11, 12].filter(k => ropeZ(ropes[k]) >= 0) : [];
  const drawScarf = k => {
    const r = ropes[k];
    drawRope(r, 30, 26, k === 11 ? G.scarf : G.scarfSh);
    // fringe
    const e = r[r.length - 1], q = r[r.length - 2];
    const dx = e[0] - q[0], dy = e[1] - q[1], d = Math.hypot(dx, dy) || 1;
    ctx.strokeStyle = G.scarfSh; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let f = -2; f <= 2; f++) {
      const ox = -dy / d * f * 5, oy = dx / d * f * 5;
      ctx.beginPath(); ctx.moveTo(e[0] + ox, e[1] + oy); ctx.lineTo(e[0] + ox + dx / d * 18, e[1] + oy + dy / d * 18); ctx.stroke();
    }
  };

  // body transform: lean around the hips, squash
  ctx.save();
  // ---- back layer
  hairBack.forEach(drawHairRope);
  scarfBehind.forEach(drawScarf);
  arms.filter(A => A.z < -12).forEach(drawArm);
  legs.forEach(drawLeg);

  ctx.translate(0, -165);
  ctx.rotate(p.lean);
  ctx.scale(1 - p.squash * 0.5, 1 + p.squash);
  ctx.translate(0, 165);
  // ---- coat
  const fl = p.flare, sway = p.sway * 26;
  const hs = 54 * w, hw = 47 * w, hem = (90 + 46 * fl) * w, hemY = -150 + 14 * fl - bob * 0.2;
  ctx.beginPath();
  ctx.moveTo(-26 * w, -406 - bob);
  ctx.quadraticCurveTo(-hs * 0.9, -402 - bob, -hs, -380 - bob);
  ctx.bezierCurveTo(-hs * 1.02, -350 - bob, -hw, -330 - bob, -hw, -305 - bob);
  ctx.bezierCurveTo(-hw * 1.02, -260, -hem * 0.92 + sway * 0.5, hemY - 60, -hem + sway, hemY);
  const N = 18;
  for (let i = 1; i <= N; i++) {
    const s = -1 + 2 * i / N, ph = Math.acos(clamp(s, -1, 1));
    const rip = 10 * fl * Math.sin(6 * ph + yaw * 1.0) + 2.5 * Math.sin(5 * ph + p.t * 2.2);
    ctx.lineTo(s * hem + sway, hemY + 8 * Math.sqrt(1 - s * s) + rip);
  }
  ctx.bezierCurveTo(hem * 0.92 + sway * 0.5, hemY - 60, hw * 1.02, -260, hw, -305 - bob);
  ctx.bezierCurveTo(hw, -330 - bob, hs * 1.02, -350 - bob, hs, -380 - bob);
  ctx.quadraticCurveTo(hs * 0.9, -402 - bob, 26 * w, -406 - bob);
  ctx.closePath();
  ctx.fillStyle = G.coat; ctx.fill();
  ctx.save(); ctx.clip();
  // soft shading: light from the upper left
  const sg = ctx.createLinearGradient(-hem, 0, hem, 0);
  sg.addColorStop(0, rgba(G.coatSh, 0)); sg.addColorStop(0.55, rgba(G.coatSh, 0)); sg.addColorStop(1, rgba(G.coatSh, 0.75));
  ctx.fillStyle = sg; ctx.fillRect(-200, -420, 400, 300);
  ctx.fillStyle = rgba('#ffffff', 0.10); ctx.fillRect(-200, -420, 400, 30);
  ctx.fillStyle = G.coatDk; ctx.fillRect(-200, -306 - bob, 400, 14);
  if (front) {
    const fx = X(0, 52) * 0.9;
    ctx.strokeStyle = rgba(G.coatSh, 0.9); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, -400 - bob); ctx.quadraticCurveTo(fx * 1.05, -250, fx * 1.25 + sway, hemY + 6); ctx.stroke();
    ctx.fillStyle = '#e9c27a'; ctx.fillRect(fx - 9, -305 - bob, 18, 12);
    for (const yy of [-370, -335, -270, -225]) circle(fx + 11 * cy + 2, yy - (yy < -300 ? bob : 0), 4.5, G.coatDk);
    for (const sd of [-1, 1]) {
      const px = X(sd * 40, 36);
      if (Z(sd * 40, 36) > 0) { ctx.strokeStyle = rgba(G.coatSh, 0.8); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px - 13, -246); ctx.lineTo(px + 13, -241); ctx.stroke(); }
    }
  } else {
    const bx = X(0, -50) * 0.9;
    ctx.strokeStyle = rgba(G.coatSh, 0.8); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(bx, -400 - bob); ctx.lineTo(bx + sway * 0.6, hemY + 5); ctx.stroke();
  }
  ctx.restore();

  // ---- scarf wrap
  const sw = 40 * (0.85 + 0.15 * Math.abs(cy));
  ctx.beginPath(); ctx.roundRect(-sw, -420 - bob, 2 * sw, 32, 16); ctx.fillStyle = G.scarf; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = rgba(G.scarfSh, 0.8); ctx.lineWidth = 3;
  for (let k = -6; k <= 6; k++) { const xx = k * 10 + (sy * 20) % 10; ctx.beginPath(); ctx.moveTo(xx, -424 - bob); ctx.lineTo(xx + 4, -384 - bob); ctx.stroke(); }
  ctx.restore();
  // knot
  const kz = Z(16, 38);
  const knotX = X(16, 38);

  // ---- head
  ctx.save();
  ctx.translate(0, -404 - bob);
  ctx.rotate(p.headTilt);
  ctx.translate(0, -(HEAD_H - 404));
  drawHead(p, 1);
  ctx.restore();
  if (kz > -10) ellipse(knotX, -398 - bob, 15, 13, G.scarf);
  ctx.restore();

  // ---- front layer, painter-sorted (an arm wins a tie with hair at the same depth)
  const fl2 = [];
  hairFront.forEach(k => fl2.push([k < 8 ? (ropeZ(ropes[k]) + ropeZ(ropes[k + 1])) / 2 : ropeZ(ropes[k]), () => drawHairRope(k)]));
  scarfFront.forEach(k => fl2.push([ropeZ(ropes[k]) + 4, () => drawScarf(k)]));
  arms.filter(A => A.z >= -12).forEach(A => fl2.push([A.z + 10, () => drawArm(A)]));
  fl2.sort((a, b) => a[0] - b[0]).forEach(e => e[1]());
  ctx.restore();
  ctx.restore();
  return arms;
}

// head centred at (0,0) in head space, radius HEAD_R; detail = 1 normal, >1 for close-ups
function drawHead(p, detail = 1) {
  const R = HEAD_R, yaw = p.yaw + p.headYaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const lift = -p.headPitch * 16;
  const fx = (a, r = R) => r * Math.sin(a + yaw), vis = a => Math.cos(a + yaw);
  // back hair cap behind the face
  circle(0, -2, R * 1.08, G.hair);
  if (cy > -0.3) {
    // face: skin region, clipped to the skull. Past profile it slides to the silhouette and thins out,
    // so the outline of the head hides it instead of it fading through the hair.
    const sgn = sy >= 0 ? 1 : -1;
    const fwFull = R * (0.62 + 0.38 * Math.abs(cy)) * 1.02, fcxFull = R * 0.36 * sy;
    let fw = fwFull, fcx = fcxFull;
    if (cy < 0.06) { fw = fwFull * clamp((cy + 0.3) / 0.36); fcx = fcxFull + sgn * fwFull - sgn * fw; }
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
    ctx.beginPath(); ctx.ellipse(fcx, 8 + lift * 0.3, Math.max(fw, 0.5), R * 0.98, 0, 0, TAU);
    ctx.fillStyle = G.skin; ctx.fill();
    ctx.clip();
    // cheek shading on the far side (inside the face only)
    ctx.fillStyle = rgrad(fcxFull - sy * 30, 30, R * 1.1, [[0.6, G.skinSh, 0], [1, G.skinSh, 0.55]]);
    ctx.fillRect(-R, -R, 2 * R, 2 * R);
    ctx.restore();
    ctx.globalAlpha = clamp((cy + 0.1) / 0.3);
    drawFace(p, fx, vis, lift, detail);
    ctx.globalAlpha = 1;
  }
  // crown + fringe (hair over the top of the head)
  const fr = [];
  for (let i = 0; i <= 28; i++) {
    const a = -1.5 + 3.0 * i / 28, u = a + yaw;
    if (Math.cos(u) < 0.03) continue;
    const x = R * 1.04 * Math.sin(u);
    const edge = clamp((Math.abs(a) - 0.95) / 0.55);
    const y = -R * 0.2 + lift * 0.6 + 3.5 * Math.cos(a * 9) * (1 - edge) + edge * edge * R * 0.42;
    fr.push([x, y]);
  }
  ctx.beginPath();
  if (fr.length > 2 && cy > -0.3) {
    const L = fr[0], Rt = fr[fr.length - 1], rr = R * 1.09;
    const thL = Math.atan2(L[1], L[0]), thR = Math.atan2(Rt[1], Rt[0]);
    ctx.moveTo(L[0], L[1]);
    ctx.lineTo(rr * Math.cos(thL), rr * Math.sin(thL));
    let t2 = thR; while (t2 < thL) t2 += TAU;
    ctx.arc(0, -2, rr, thL, t2, false);
    ctx.lineTo(Rt[0], Rt[1]);
    curveTo(fr.slice().reverse());
    ctx.closePath();
  } else {
    ctx.arc(0, -2, R * 1.09, 0, TAU);
  }
  ctx.fillStyle = G.hair; ctx.fill();
  // shine
  ctx.save();
  ctx.beginPath(); ctx.arc(0, -2, R * 1.08, 0, TAU); ctx.clip();
  ctx.strokeStyle = rgba(G.hairHi, 0.85); ctx.lineWidth = 7 * Math.min(detail, 1.4); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-R * 0.2 * sy, -6, R * 0.86, -Math.PI * 0.78, -Math.PI * 0.42); ctx.stroke();
  ctx.restore();
}

function drawFace(p, fx, vis, lift, detail) {
  const R = HEAD_R;
  // blush
  for (const sd of [-1, 1]) {
    const a = sd * 0.66, v = vis(a);
    if (v > 0.1 && p.blush > 0.01) {
      const bx = fx(a, R * 0.93), by = 26 + lift;
      ctx.fillStyle = rgrad(bx, by, 17, [[0, G.blush, 0.65 * p.blush], [1, G.blush, 0]]);
      ctx.beginPath(); ctx.ellipse(bx, by, 17 * (0.4 + 0.6 * v), 11, 0, 0, TAU); ctx.fill();
    }
  }
  // eyes
  for (const sd of [-1, 1]) {
    const a = sd * 0.38, v = vis(a);
    if (v < 0.12) continue;
    const ex = fx(a, R * 0.95) + p.look[0] * 3, ey = 6 + lift + p.look[1] * 2;
    const ew = 8.5 * (0.4 + 0.6 * v), open = clamp(p.eyes, 0, 1.25);
    if (p.happy > 0.5) {
      ctx.strokeStyle = G.eye; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ex - ew * 1.2, ey + 3); ctx.quadraticCurveTo(ex, ey - 9, ex + ew * 1.2, ey + 3); ctx.stroke();
      continue;
    }
    if (open < 0.12) {
      ctx.strokeStyle = G.eye; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ex - ew * 1.25, ey + 1); ctx.quadraticCurveTo(ex, ey + 6, ex + ew * 1.25, ey + 1); ctx.stroke();
      for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(ex + k * ew * 0.7, ey + 4); ctx.lineTo(ex + k * ew * 0.85, ey + 8); ctx.lineWidth = 1.8; ctx.stroke(); }
      if (p.drops > 0.01) drawDrops(ex, ey + 6, ew, p.drops, detail);
      continue;
    }
    const eh = 12 * open;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(ex, ey, ew, eh, 0, 0, TAU); ctx.clip();
    ellipse(ex, ey, ew, eh, G.eye);
    ctx.fillStyle = rgrad(ex + p.look[0] * 2, ey + eh * 0.5, ew * 1.4, [[0, G.iris, 0.95], [1, G.iris, 0]]);
    ctx.fillRect(ex - ew, ey - eh, 2 * ew, 2 * eh);
    circle(ex - ew * 0.32 + p.look[0] * 1.5, ey - eh * 0.38, 2.9 + 0.8 * p.sparkle, '#ffffff');
    circle(ex + ew * 0.35, ey + eh * 0.35, 1.4 + 0.5 * p.sparkle, 'rgba(255,255,255,0.85)');
    ctx.restore();
    // upper lash line + flick
    ctx.strokeStyle = G.eye; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(ex, ey, ew * 1.12, eh * 1.05, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    const ox = ex + sd * ew * 1.1, oy = ey - eh * 0.55;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + sd * 5, oy - 4); ctx.stroke();
    if (detail > 1.5) {
      ctx.lineWidth = 1.6;
      for (const k of [-0.6, -0.2, 0.2]) { const ax = ex + k * ew * sd + sd * ew * 0.2; ctx.beginPath(); ctx.moveTo(ax, ey - eh * 0.98); ctx.lineTo(ax + sd * 2.5, ey - eh * 1.35); ctx.stroke(); }
    }
    if (p.sparkle > 0.05) sparkleStar(ex + ew * 0.8, ey - eh * 0.9, 5 * p.sparkle, p.sparkle);
    if (p.drops > 0.01) drawDrops(ex, ey - eh * 1.0, ew, p.drops, detail);
  }
  // brows
  for (const sd of [-1, 1]) {
    const a = sd * 0.4, v = vis(a);
    if (v < 0.12) continue;
    const bx = fx(a, R * 0.97), by = -14 + lift - p.brow * 5, bw = 8 * (0.4 + 0.6 * v);
    ctx.strokeStyle = rgba(G.hair, 0.8); ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    const tilt = p.browSad * 4 * sd;
    ctx.beginPath(); ctx.moveTo(bx - bw, by + tilt * -1 * (sd > 0 ? -1 : 1) * 0 + (sd > 0 ? tilt : -tilt) * 0); ctx.lineTo(bx + bw, by);
    ctx.beginPath(); ctx.moveTo(bx - bw, by + (sd < 0 ? 0 : -p.browSad * 4)); ctx.quadraticCurveTo(bx, by - 3, bx + bw, by + (sd < 0 ? -p.browSad * 4 : 0)); ctx.stroke();
  }
  // nose
  const nv = vis(0);
  if (nv > 0.1) {
    const nx = fx(0, R * 1.0), ny = 22 + lift;
    if (p.nose > 0.01) { ctx.fillStyle = rgrad(nx, ny, 11, [[0, G.nose, 0.85 * p.nose], [1, G.nose, 0]]); ctx.beginPath(); ctx.arc(nx, ny, 11, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = rgba(G.skinSh, 1); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(nx, ny - 1, 3, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }
  // mouth
  if (nv > 0.15) {
    const mx = fx(0, R * 0.98), my = 38 + lift * 0.8, w = 9 * (0.45 + 0.55 * nv);
    if (p.mouthO > 0.05) {
      const o = p.mouthO;
      ellipse(mx, my + 2, 4 + 4 * o, 3 + 7 * o, G.mouth);
      ellipse(mx, my + 2 + 4 * o, 2.5 + 2.5 * o, 1.5 + 2.5 * o, G.tongue);
    } else if (p.mouthOpen > 0.05) {
      const o = p.mouthOpen;
      ctx.beginPath();
      ctx.moveTo(mx - w * 1.15, my - 1);
      ctx.quadraticCurveTo(mx, my + 2 - 2 * p.smile, mx + w * 1.15, my - 1);
      ctx.quadraticCurveTo(mx, my + 15 * o + 3, mx - w * 1.15, my - 1);
      ctx.fillStyle = G.mouth; ctx.fill();
      ctx.save(); ctx.clip(); ellipse(mx, my + 10 * o + 2, w * 0.7, 5 * o + 1, G.tongue); ctx.restore();
    } else {
      const s = p.smile;
      ctx.strokeStyle = G.mouth; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx - w, my - 2 * s); ctx.quadraticCurveTo(mx, my + 7 * s, mx + w, my - 2 * s); ctx.stroke();
    }
  }
}

function drawDrops(ex, ey, ew, k, detail) {
  for (let i = 0; i < 4; i++) {
    const x = ex - ew * 1.05 + i * ew * 0.7, y = ey - 2 + (i % 2) * 2;
    const r = (1.6 + (i % 2) * 0.8) * k;
    circle(x, y, r + 0.6, 'rgba(120,150,190,0.6)');
    circle(x, y, r, 'rgba(235,245,255,0.95)');
    circle(x - r * 0.35, y - r * 0.35, r * 0.35, '#ffffff');
  }
}

function sparkleStar(x, y, r, a = 1, col = '#fff6d6') {
  if (r <= 0.2) return;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = rgba(col, a); ctx.fill();
}

// anchor helpers (world coordinates) for effects that follow her
function girlMouth(p) {
  const yaw = p.yaw + p.headYaw;
  const hx = Math.sin(p.headTilt) * (HEAD_H - 404), hy = -404 - p.bob - Math.cos(p.headTilt) * (HEAD_H - 404);
  return [p.x + p.s * (hx + HEAD_R * Math.sin(yaw) + 0), p.y + p.s * (hy + 38)];
}
function girlHead(p) {
  const hx = Math.sin(p.headTilt) * (HEAD_H - 404), hy = -404 - p.bob - Math.cos(p.headTilt) * (HEAD_H - 404);
  return [p.x + p.s * hx, p.y + p.s * hy];
}
