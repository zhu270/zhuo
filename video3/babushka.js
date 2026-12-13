// The passer-by: a round babushka in a plum coat and a tall fur hat, with a waddling walk.
'use strict';
const BA = {
  coat: '#7a4a78', coatSh: '#5c3460', coatHi: '#9a6496', fur: '#8a7462', furHi: '#a99280', furSh: '#6e5a4a',
  skin: '#f6d2bf', skinSh: '#e5b29e', boot: '#3a2a30', glove: '#4a3440', bag: '#5a3a2a', shawl: '#c8a252', cheek: '#f28c8c',
};
function babushkaDefault() {
  return { x: 0, y: 0, s: 1, yaw: 0, phase: 0, walk: 0, headYaw: 0, headTilt: 0, smile: 0, clutch: 0, eyes: 1, brows: 0, t: 0 };
}
function babushkaPose(o) { const p = babushkaDefault(); for (const k in o) p[k] = o[k]; return p; }

function drawBabushka(p) {
  ctx.save();
  ctx.translate(p.x, p.y); ctx.scale(p.s, p.s);
  const yaw = p.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const X = (a, b) => a * cy + b * sy, Z = (a, b) => -a * sy + b * cy;
  const ph = p.phase, wk = p.walk;
  const bob = wk * 7 * Math.abs(Math.cos(ph)), roll = wk * 0.05 * Math.sin(ph); // waddle: rocks side to side
  ellipse(0, 2, 82, 14, 'rgba(30,25,45,0.22)');
  // legs (short, mostly hidden by the coat)
  const legs = [-1, 1].map(sd => {
    const sw = wk * Math.sin(ph + (sd > 0 ? Math.PI : 0));
    return { sd, fb: 34 * sw, lift: Math.max(0, -Math.cos(ph + (sd > 0 ? Math.PI : 0))) * 16 * wk, z: Z(sd * 26, 34 * sw) };
  }).sort((a, b) => a.z - b.z);
  for (const L of legs) {
    const hx = X(L.sd * 26, 0), fx = X(L.sd * 28, L.fb);
    tube([[hx, -110], [lerp(hx, fx, 0.5), -60 - L.lift * 0.5], [fx, -16 - L.lift]], 30, 28, BA.boot);
    ellipse(fx + 12 * sy, -10 - L.lift, 22 + 8 * Math.abs(sy), 12, BA.boot);
  }
  ctx.translate(0, -110); ctx.rotate(roll); ctx.translate(0, 110 - bob);
  // arms
  const armPts = sd => {
    const sh = [X(sd * 62, 0), -300];
    let hand;
    if (sd < 0 && p.clutch > 0) { // hand pulls the collar closed at the chest
      const rest = [X(sd * 80, 10 - 26 * wk * Math.sin(ph)), -150];
      hand = mix2(rest, [X(-6, 58), -282], E.inOut(p.clutch));
    } else hand = [X(sd * 82, 10 + 26 * wk * Math.sin(ph + (sd > 0 ? 0 : Math.PI))), -150];
    const ctl = [lerp(sh[0], hand[0], 0.5) + sd * 26 * Math.abs(cy) + (sd < 0 ? -40 * p.clutch * cy : 0), lerp(sh[1], hand[1], 0.5) + 6];
    return { sd, pts: qpts(sh, ctl, hand, 8), hand, z: sd < 0 && p.clutch > 0.3 ? 99 : Z(sd * 70, 10) };
  };
  const arms = [armPts(-1), armPts(1)];
  const drawArm = A => {
    tube(A.pts, 44, 36, BA.coat);
    circle(A.hand[0], A.hand[1] + 6, 17, BA.glove);
    if (A.sd > 0) { // handbag on the right arm
      const hx = A.hand[0], hy = A.hand[1];
      ctx.strokeStyle = BA.bag; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(hx - 12, hy); ctx.quadraticCurveTo(hx, hy + 26, hx + 12, hy); ctx.stroke();
      ctx.fillStyle = BA.bag; ctx.beginPath(); ctx.roundRect(hx - 30, hy + 18, 60, 48, 10); ctx.fill();
      ctx.fillStyle = rgba('#e0b060'); ctx.fillRect(hx - 5, hy + 26, 10, 6);
    }
  };
  arms.filter(A => A.z < 0).forEach(drawArm);
  // coat: a soft bell
  const sway = wk * 8 * Math.sin(ph * 2);
  ctx.beginPath();
  ctx.moveTo(-40, -330);
  ctx.bezierCurveTo(-78, -330, -92, -290, -96, -240);
  ctx.bezierCurveTo(-102, -170, -112, -120, -118 + sway, -64);
  for (let i = 1; i <= 16; i++) { const s = -1 + 2 * i / 16; ctx.lineTo(s * 118 + sway, -64 + 10 * Math.sqrt(1 - s * s) + 3 * Math.sin(i * 1.9 + p.t * 3)); }
  ctx.bezierCurveTo(112, -120, 102, -170, 96, -240);
  ctx.bezierCurveTo(92, -290, 78, -330, 40, -330);
  ctx.closePath();
  ctx.fillStyle = BA.coat; ctx.fill();
  ctx.save(); ctx.clip();
  const sg = ctx.createLinearGradient(-120, 0, 120, 0);
  sg.addColorStop(0, rgba(BA.coatHi, 0.5)); sg.addColorStop(0.45, rgba(BA.coat, 0)); sg.addColorStop(1, rgba(BA.coatSh, 0.8));
  ctx.fillStyle = sg; ctx.fillRect(-130, -340, 260, 290);
  // fur trim at the hem and placket
  ctx.fillStyle = BA.fur; ctx.fillRect(-130, -84, 260, 30);
  if (cy > -0.2) {
    const fx = X(0, 90) * 0.8;
    ctx.fillStyle = BA.fur; ctx.fillRect(fx - 9, -320, 18, 260);
    for (const yy of [-280, -230, -180, -130]) circle(fx + 16, yy, 5, BA.furSh);
  }
  ctx.restore();
  // fur collar
  ctx.beginPath(); ctx.ellipse(0, -326, 62, 24, 0, 0, TAU); ctx.fillStyle = BA.fur; ctx.fill();
  for (let k = -5; k <= 5; k++) circle(k * 11, -312 + 3 * Math.cos(k), 9, BA.fur);
  ctx.fillStyle = rgba(BA.furHi, 0.7); ctx.beginPath(); ctx.ellipse(-14, -334, 30, 8, 0, 0, TAU); ctx.fill();
  // head
  ctx.save();
  ctx.translate(0, -352); ctx.rotate(p.headTilt); ctx.translate(0, -36);
  drawBabushkaHead(p);
  ctx.restore();
  arms.filter(A => A.z >= 0).forEach(drawArm);
  ctx.restore();
}

function drawBabushkaHead(p) {
  const R = 54, yaw = p.yaw + p.headYaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const fx = (a, r = R) => r * Math.sin(a + yaw), vis = a => Math.cos(a + yaw);
  // grey hair bun peeking at the back
  if (cy < 0.6) circle(-sy * 46, 4, 22, '#b9b2b6');
  ellipse(0, 4, R * 1.0, R * 1.04, BA.skin);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 4, R, R * 1.04, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = rgrad(R * 0.3 * sy - sy * 26, 20, R * 1.15, [[0.62, BA.skinSh, 0], [1, BA.skinSh, 0.6]]);
  ctx.fillRect(-R, -R, 2 * R, 2.2 * R);
  ctx.restore();
  if (cy > -0.15) {
    ctx.globalAlpha = clamp((cy + 0.15) / 0.3);
    // cheeks: round and rosy, they rise when she smiles
    for (const sd of [-1, 1]) {
      const a = sd * 0.62, v = vis(a);
      if (v < 0.1) continue;
      const bx = fx(a, R * 0.95), by = 22 - 5 * p.smile;
      ctx.fillStyle = rgrad(bx, by, 18, [[0, BA.cheek, 0.55 + 0.3 * p.smile], [1, BA.cheek, 0]]);
      ctx.beginPath(); ctx.ellipse(bx, by, 18 * (0.4 + 0.6 * v), 13, 0, 0, TAU); ctx.fill();
    }
    // eyes: small dark beads that crinkle into arcs as she smiles
    for (const sd of [-1, 1]) {
      const a = sd * 0.36, v = vis(a);
      if (v < 0.15) continue;
      const ex = fx(a, R * 0.96), ey = 4 - 2 * p.smile;
      const crinkle = clamp(p.smile * 1.4 - 0.3);
      ctx.strokeStyle = '#3a2a30'; ctx.lineCap = 'round';
      if (crinkle > 0.5 || p.eyes < 0.15) {
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(ex - 7, ey + 2); ctx.quadraticCurveTo(ex, ey - 5 * (crinkle > 0.5 ? 1 : -0.4), ex + 7, ey + 2); ctx.stroke();
      } else {
        ellipse(ex, ey, 4.2 * (0.5 + 0.5 * v), 5 * p.eyes, '#3a2a30');
        circle(ex - 1.2, ey - 1.8, 1.4, '#ffffff');
      }
      // crow's feet
      if (crinkle > 0.2) {
        ctx.lineWidth = 1.6; ctx.globalAlpha *= 0.7;
        for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(ex + sd * 11, ey + k * 3); ctx.lineTo(ex + sd * 16, ey + k * 5); ctx.stroke(); }
        ctx.globalAlpha = clamp((cy + 0.15) / 0.3);
      }
      // brows: raised and slanted when she is puzzled
      const by = ey - 14 - 6 * p.brows;
      ctx.lineWidth = 3.4; ctx.strokeStyle = '#8f8890';
      ctx.beginPath(); ctx.moveTo(ex - 8, by + (sd < 0 ? 2 : -2) * p.brows); ctx.quadraticCurveTo(ex, by - 4, ex + 8, by + (sd < 0 ? -2 : 2) * p.brows); ctx.stroke();
    }
    // nose
    const nv = vis(0);
    if (nv > 0.1) {
      const nx = fx(0, R * 1.02);
      ellipse(nx, 18, 8, 7, BA.skinSh);
      circle(nx - 2, 15, 2.5, 'rgba(255,255,255,0.5)');
    }
    // mouth: a flat line whose corners lift into a smile
    if (nv > 0.2) {
      const mx = fx(0, R * 0.98), my = 36, w = 11 * (0.45 + 0.55 * nv), s = p.smile;
      ctx.strokeStyle = '#9a4a52'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx - w, my - 4 * s + 1); ctx.quadraticCurveTo(mx, my + 6 * s - 1, mx + w, my - 4 * s + 1); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // tall fur hat
  ctx.fillStyle = BA.fur;
  ctx.beginPath(); ctx.roundRect(-R * 1.08, -R * 1.62, R * 2.16, R * 1.15, [R * 0.5, R * 0.5, R * 0.2, R * 0.2]); ctx.fill();
  ctx.fillStyle = BA.furSh;
  ctx.beginPath(); ctx.roundRect(-R * 1.12, -R * 0.62, R * 2.24, R * 0.3, R * 0.15); ctx.fill();
  ctx.strokeStyle = rgba(BA.furHi, 0.8); ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const x = -R * 0.9 + k * R * 0.225 + (sy * 12) % (R * 0.225);
    ctx.beginPath(); ctx.moveTo(x, -R * 1.5); ctx.quadraticCurveTo(x + 5, -R * 1.1, x - 2, -R * 0.72); ctx.stroke();
  }
}
