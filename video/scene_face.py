"""Close-up profile: lashes gather droplets, the nose turns red, breath in the cold."""
import math

import numpy as np
import skia

from common import H, W, clamp, col, fill, glow, hash01, lerp, linear, radial, smooth, stroke, witha
from fx import draw_sprites
from figures import GIRL, SCARF

T0 = 58.2

PROFILE = [
    (-0.10, -1.95), (-0.45, -1.62), (-0.66, -1.10), (-0.74, -0.45), (-0.70, -0.14), (-0.86, 0.22), (-1.03, 0.50),
    (-1.00, 0.63), (-0.86, 0.69), (-0.80, 0.72), (-0.85, 0.86), (-0.79, 0.97), (-0.84, 1.07), (-0.72, 1.22),
    (-0.77, 1.44), (-0.62, 1.66), (-0.32, 1.76), (-0.20, 2.05), (-0.14, 2.6), (-0.10, 3.4), (-0.2, 4.6),
    (2.6, 4.6), (2.25, 2.6), (1.95, 1.2), (1.75, -0.2), (1.45, -1.15), (0.85, -1.80),
]

_BOKEH = 26
_bi = np.arange(_BOKEH)
_bx = hash01(_bi, 1) * W
_by = 200 + hash01(_bi, 2) * 1500
_br = 30 + 90 * hash01(_bi, 3)
_bw = hash01(_bi, 4)

_SN = 160
_si = np.arange(_SN)
_sz = hash01(_si, 21) ** 1.4
_sx = hash01(_si, 22) * 1200 - 60
_sy = hash01(_si, 23) * 2200
_sv = 50 + 160 * _sz


def _catmull(points, closed=True):
    p = skia.Path()
    n = len(points)
    pts = points
    p.moveTo(*pts[0])
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        p.cubicTo(*c1, *c2, *p2)
    if closed:
        p.close()
    return p


def draw_face(c, t):
    lt = t - T0
    # background: dusk, city light bokeh
    c.drawRect(skia.Rect(0, 0, W, H), fill(col("#000000"), shader=linear(0, 0, 0, H, [col("#1a222d"), col("#2c3644"), col("#1b2028")],
                                                                        [0, 0.55, 1])))
    glow(c, 300, 1500, 900, col("#ffb067"), 0.10)
    for j in range(_BOKEH):
        x = _bx[j] + 20 * math.sin(0.2 * t + j)
        y = _by[j]
        warm = _bw[j] < 0.6
        draw_sprites(c, [x], [y], [_br[j]], 0.10 + 0.08 * hash01(j, 9), (1.0, 0.72, 0.45) if warm else (0.75, 0.85, 1.0))
    # far snow behind the face
    ys = (_sy + _sv * t) % 2200 - 140
    xs = _sx + 18 * np.sin(0.8 * t + _si)
    farsel = np.nonzero(_sz < 0.6)[0]
    p = skia.Path()
    for j in farsel:
        p.addCircle(float(xs[j]), float(ys[j]), float(1.0 + 3.0 * _sz[j]))
    c.drawPath(p, fill(col("#eef2f7", 0.6)))

    # profile, tilted up toward the sky
    S = 205.0
    zoom = 1.0 + 0.05 * lt / 12
    c.save()
    c.translate(735, 1005)
    c.scale(zoom, zoom)
    c.rotate(-21 + 1.2 * math.sin(lt * 0.5))
    c.scale(S, S)
    path = _catmull(PROFILE)
    c.drawPath(path, fill(GIRL))
    # rim light from the sky, kept inside the silhouette
    c.save()
    c.clipPath(path, skia.ClipOp.kIntersect, True)
    c.drawPath(path, stroke(col("#93a6ba", 0.55), 0.05, blur=0.025))
    c.drawPath(path, stroke(col("#c6d4e2", 0.30), 0.010))
    # the cold nose
    red = smooth(63.2, 67.0, t)
    c.drawCircle(-0.98, 0.55, 0.30, fill(col("#000000"), shader=radial(-1.0, 0.52, 0.30, [col("#d24a3e", 0.85 * red), col("#b8382f", 0.45 * red),
                                                                                       col("#b8382f", 0.0)], [0, 0.45, 1])))
    c.restore()
    # red scarf
    sc = skia.Path()
    sc.moveTo(-0.42, 2.25)
    sc.cubicTo(0.3, 2.05, 1.2, 2.0, 2.3, 2.15)
    sc.lineTo(2.45, 3.25)
    sc.cubicTo(1.2, 3.05, 0.2, 3.15, -0.48, 3.3)
    sc.close()
    c.drawPath(sc, fill(SCARF))
    c.drawPath(sc, fill(col("#000000"), shader=linear(0, 2.0, 0, 3.3, [col("#000000", 0.0), col("#000000", 0.35)])))
    for k in range(5):
        yy = 2.35 + k * 0.18
        c.drawLine(-0.4, yy, 2.3, yy - 0.12, stroke(col("#7d231d", 0.5), 0.02))
    # eyelashes: curl out past the profile line
    lash = stroke(witha(GIRL, 1.0), 0.018)
    tips = []
    for k in range(8):
        f = k / 7
        bx, by = -0.60 - 0.09 * f, 0.05 - 0.03 * f
        ln = 0.17 + 0.07 * math.sin(f * math.pi)
        ang = math.radians(196 + 22 * f)
        tx, ty = bx + ln * math.cos(ang), by + ln * math.sin(ang) - 0.05
        lp = skia.Path()
        lp.moveTo(bx, by)
        lp.quadTo(bx + ln * 0.7 * math.cos(ang), by + ln * 0.7 * math.sin(ang) + 0.02, tx, ty)
        c.drawPath(lp, lash)
        tips.append((tx, ty))
    # droplets slowly condensing on the lashes
    for k, (tx, ty) in enumerate(tips):
        if k % 2 == 1 and k != 5:
            continue
        grow = smooth(60.2 + k * 0.45, 64.0 + k * 0.45, t)
        if grow <= 0.01:
            continue
        r = (0.026 + 0.014 * hash01(k, 5)) * grow
        cx_, cy_ = tx + 0.004, ty + r * 0.7
        glow(c, cx_, cy_, r * 3.2, col("#cfe3ff"), 0.25 * grow)
        c.drawCircle(cx_, cy_, r, fill(col("#000000"), shader=radial(cx_ + r * 0.3, cy_ + r * 0.3, r * 1.2,
                                                                  [col("#dfeaf5", 0.95), col("#7f93a8", 0.9), col("#3d4c5c", 0.9)],
                                                                  [0, 0.6, 1])))
        c.drawCircle(cx_ - r * 0.35, cy_ - r * 0.35, r * 0.30, fill(col("#ffffff", 0.98)))
        tw = max(0.0, math.sin(t * 2.1 + k * 1.7)) ** 10 * grow
        if tw > 0.02:
            for a in (0, 90):
                rr = 0.13 * tw
                ca, sa = math.cos(math.radians(a + 20)), math.sin(math.radians(a + 20))
                c.drawLine(cx_ - rr * ca, cy_ - rr * sa, cx_ + rr * ca, cy_ + rr * sa, stroke(col("#ffffff", 0.85 * tw), 0.006))
            glow(c, cx_, cy_, 0.09, col("#dfefff"), 0.6 * tw)
    # snow settling on the hair, along the crown and back of the head
    crown = [(-0.45, -1.62), (-0.10, -1.95), (0.85, -1.80), (1.45, -1.15), (1.75, -0.2), (1.95, 1.2)]
    for k in range(22):
        appear = 58.6 + hash01(k, 31) * 10.5
        if t < appear:
            continue
        a = smooth(appear, appear + 0.6, t)
        u = hash01(k, 32) * (len(crown) - 1)
        i0 = int(u)
        fr = u - i0
        px = lerp(crown[i0][0], crown[i0 + 1][0], fr)
        py = lerp(crown[i0][1], crown[i0 + 1][1], fr)
        # pull slightly inside the outline
        px += (0.55 - px) * 0.04
        py += (0.2 - py) * 0.04
        c.drawCircle(px, py, 0.014 + 0.012 * hash01(k, 35), fill(col("#f3f7fb", 0.9 * a)))
    # breath
    cyc = 3.4
    ph = (lt + 0.8) % cyc
    if ph < 2.6:
        for k in range(4):
            q = ph / 2.6
            sp = q * (1 + 0.25 * k)
            x = -0.92 - 0.55 * sp - 0.1 * k
            y = 0.95 - 0.35 * sp - 0.05 * k
            r = 0.10 + 0.35 * sp
            a = 0.16 * math.sin(math.pi * min(1.0, q * 1.15)) * (1 - 0.18 * k)
            c.drawCircle(x, y, r, fill(col("#dbe4ee", max(0.0, a)), blur=r * 0.5))
    c.restore()

    # near snow + bokeh flakes in front
    nearsel = np.nonzero(_sz >= 0.6)[0]
    big = nearsel[_sz[nearsel] > 0.85]
    mid = nearsel[_sz[nearsel] <= 0.85]
    p = skia.Path()
    for j in mid:
        p.addCircle(float(xs[j]), float(ys[j]), float(2.5 + 3.5 * _sz[j]))
    c.drawPath(p, fill(col("#f4f7fa", 0.8)))
    draw_sprites(c, xs[big], ys[big], 14 + 22 * _sz[big], 0.35)
