"""Silhouette characters: the girl (spinning) and the passing babushka."""
import math

import skia

from common import clamp, col, ease, fill, lerp, stroke, glow, witha

GIRL = col("#101317")
SCARF = col("#a3322a")
BAB = col("#16120f")


def _strand(path, ax, ay, tx, ty, w0, w1, bend=0.0):
    """Tapered quad from anchor to tip, added to path."""
    dx, dy = tx - ax, ty - ay
    ln = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / ln, dx / ln
    mx, my = (ax + tx) / 2 + nx * bend, (ay + ty) / 2 + ny * bend
    path.moveTo(ax + nx * w0, ay + ny * w0)
    path.quadTo(mx + nx * (w0 + w1) / 2, my + ny * (w0 + w1) / 2, tx + nx * w1, ty + ny * w1)
    path.lineTo(tx - nx * w1, ty - ny * w1)
    path.quadTo(mx - nx * (w0 + w1) / 2, my - ny * (w0 + w1) / 2, ax - nx * w0, ay - ny * w0)
    path.close()


def draw_girl(canvas, x, yb, u, st, body_col=GIRL, scarf_col=SCARF, alpha=1.0):
    th = st["theta"]
    fl = st["flare"]
    arms = ease(st["arms"])
    look = st["look"]
    t = st["t"]
    ct, s_t = math.cos(th), math.sin(th)

    def X(a, b):
        return x + (a * ct - b * s_t) * u

    def XP(r, phi):
        return x + r * math.sin(phi - th) * u

    def Y(v):
        return yb - v * u

    bpaint = fill(witha(body_col, alpha))
    spaint = fill(witha(scarf_col, alpha))

    # ---- scarf tails (behind body if the front faces away)
    front_depth = math.cos(th)
    tails = []
    for k, (L, off) in enumerate(((0.17, 0.0), (0.135, 0.35))):
        pts = []
        for j in range(9):
            s = j / 8
            r = 0.045 + s * (0.02 + 0.17 * fl)
            phi = 0.15 * (k - 0.5) + s * (1.5 * fl + 0.15)
            v = 0.808 - s * L * (1 - 0.72 * fl) + 0.014 * s * math.sin(11 * t - 6 * s + off) * (0.3 + fl)
            pts.append((XP(r, phi), Y(v)))
        p = skia.Path()
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        tails.append(p)
    tail_paint = stroke(witha(scarf_col, alpha), 0.03 * u)
    if front_depth < -0.15:
        for p in tails:
            canvas.drawPath(p, tail_paint)

    # ---- legs + boots
    hem_v = 0.335 + 0.04 * fl
    for side in (-1, 1):
        a = side * 0.03
        lift = 0.035 * fl * max(0.0, math.sin(th * 2 + (0 if side < 0 else math.pi)))
        lx = X(a, 0)
        canvas.drawLine(lx, Y(hem_v + 0.02), lx, Y(0.05 + lift), stroke(witha(body_col, alpha), 0.041 * u, cap=skia.Paint.kButt_Cap))
        toe = X(a, 0.035)
        heel = X(a, -0.012)
        bp = skia.Path()
        bp.moveTo(lx - 0.024 * u, Y(0.15 + lift))
        bp.lineTo(lx + 0.024 * u, Y(0.15 + lift))
        bp.lineTo(max(toe, heel) + 0.014 * u, Y(0.0 + lift))
        bp.lineTo(min(toe, heel) - 0.014 * u, Y(0.0 + lift))
        bp.close()
        canvas.drawPath(bp, bpaint)

    # ---- coat
    def halfw(a, b):
        return math.sqrt((a * ct) ** 2 + (b * s_t) ** 2) * u

    hs = halfw(0.105, 0.062)
    hw = halfw(0.08, 0.062)
    rh = 0.135 + 0.13 * fl
    hh = halfw(rh, rh * lerp(0.8, 1.0, fl))
    cx = X(0, 0.004)
    coat = skia.Path()
    coat.moveTo(cx - 0.03 * u, Y(0.83))
    coat.quadTo(cx - hs * 0.8, Y(0.825), cx - hs, Y(0.785))
    coat.cubicTo(cx - hs * 1.02, Y(0.70), cx - hw, Y(0.64), cx - hw, Y(0.585))
    coat.cubicTo(cx - hw * 1.05, Y(0.50), cx - hh * 0.9, Y(hem_v + 0.08), cx - hh, Y(hem_v))
    n = 18
    for i in range(1, n + 1):
        s = -1 + 2 * i / n
        phi = math.acos(clamp(s, -1, 1))
        rip = 0.016 * fl * math.sin(7 * (phi + th)) + 0.006 * math.sin(5 * phi + 2 * t)
        sag = 0.012 * math.sqrt(max(0.0, 1 - s * s))
        coat.lineTo(cx + s * hh, Y(hem_v - sag + rip))
    coat.cubicTo(cx + hh * 0.9, Y(hem_v + 0.08), cx + hw * 1.05, Y(0.50), cx + hw, Y(0.585))
    coat.cubicTo(cx + hw, Y(0.64), cx + hs * 1.02, Y(0.70), cx + hs, Y(0.785))
    coat.quadTo(cx + hs * 0.8, Y(0.825), cx + 0.03 * u, Y(0.83))
    coat.close()
    canvas.drawPath(coat, bpaint)

    # ---- arms
    rest = [(0.118, -0.01, 0.66), (0.095, 0.03, 0.55)]
    up = [(0.235, 0.05, 0.855), (0.36, 0.09, 0.975)]
    apaint = stroke(witha(body_col, alpha), 0.046 * u)
    for side in (-1, 1):
        sh = (side * 0.098, 0.0, 0.775)
        pts = [sh]
        for (ra, rb, rv), (ua, ub, uv) in zip(rest, up):
            a = side * lerp(ra, ua, arms)
            b = lerp(rb, ub, arms) - 0.06 * fl * arms
            v = lerp(rv, uv, arms) + 0.012 * math.sin(2.3 * t + side) * arms
            pts.append((a, b, v))
        p = skia.Path()
        p.moveTo(X(pts[0][0], pts[0][1]), Y(pts[0][2]))
        p.quadTo(X(pts[1][0], pts[1][1]), Y(pts[1][2]), X(pts[2][0], pts[2][1]), Y(pts[2][2]))
        canvas.drawPath(p, apaint)
        canvas.drawCircle(X(pts[2][0], pts[2][1]), Y(pts[2][2]), 0.024 * u, bpaint)

    # ---- hair (strands flare out when spinning)
    hv = 0.905
    hair = skia.Path()
    for k in range(9):
        phi = math.pi / 2 + math.pi * k / 8
        lag = 0.55 * fl
        ra = 0.05
        rt = 0.06 + 0.13 * fl + 0.015 * math.sin(k * 1.7 + 3 * t) * fl
        vt = 0.70 + 0.06 * fl + 0.015 * math.sin(3 * t + k)
        ax, ay = XP(ra, phi), Y(hv + 0.01)
        tx, ty = XP(rt, phi + lag), Y(vt)
        _strand(hair, ax, ay, tx, ty, 0.03 * u, 0.008 * u, bend=0.01 * u * math.sin(k))
    canvas.drawPath(hair, bpaint)

    # ---- head
    el = 0.6 * look
    hx = X(0, -0.006 * look)
    canvas.drawOval(skia.Rect(hx - 0.058 * u, Y(hv + 0.07), hx + 0.058 * u, Y(hv - 0.066)), bpaint)
    # crown of hair, slightly bigger
    canvas.drawOval(skia.Rect(hx - 0.064 * u, Y(hv + 0.078), hx + 0.064 * u, Y(hv - 0.01)), bpaint)

    def face(r, ang):
        # point on the face profile: forward distance r*cos, projected through the body rotation
        a2 = ang + el
        return x - r * math.cos(a2) * s_t * u, Y(hv + r * math.sin(a2))

    nose = skia.Path()
    p0 = face(0.058, 0.18)
    p1 = face(0.082, -0.10)
    p2 = face(0.06, -0.26)
    nose.moveTo(hx + (p0[0] - x), p0[1])
    nose.lineTo(hx + (p1[0] - x), p1[1])
    nose.lineTo(hx + (p2[0] - x), p2[1])
    nose.close()
    canvas.drawPath(nose, bpaint)
    cxn, cyn = face(0.05, -0.95)
    canvas.drawCircle(hx + (cxn - x), cyn, 0.026 * u, bpaint)
    # neck
    canvas.drawRect(skia.Rect(hx - 0.02 * u, Y(0.86), hx + 0.02 * u, Y(0.80)), bpaint)

    # ---- scarf band + knot + tails in front
    band = halfw(0.05, 0.048)
    canvas.drawRoundRect(skia.Rect(hx - band, Y(0.85), hx + band, Y(0.795)), 0.02 * u, 0.02 * u, spaint)
    if front_depth >= -0.15:
        kx = X(0, 0.045)
        canvas.drawCircle(kx, Y(0.81), 0.022 * u, spaint)
        for p in tails:
            canvas.drawPath(p, tail_paint)


def girl_breath(canvas, x, yb, u, st, strength):
    """Little puff of vapour in front of her mouth."""
    if strength <= 0.01:
        return
    th = st["theta"]
    el = 0.6 * st["look"]
    fx = -math.sin(th)
    mx = x + fx * 0.09 * u
    my = yb - (0.875 + 0.05 * el) * u
    for i in range(3):
        k = i / 2
        r = (0.03 + 0.05 * strength * (1 + k)) * u
        canvas.drawCircle(mx + fx * (0.04 + 0.07 * k) * u * (0.4 + strength), my - (0.02 + 0.05 * k) * u * strength, r,
                          fill(col("#dfe6ee", 0.10 * (1 - k * 0.4) * strength), blur=r * 0.5))


def draw_babushka(canvas, x, yb, u, phase, head_turn, warm, alpha=1.0):
    bob = 0.008 * abs(math.cos(phase))
    yb = yb - bob * u

    def P(dx, v):
        return x + dx * u, yb - v * u

    paint = fill(witha(BAB, alpha))
    # legs
    for k, sgn in ((0, 1), (1, -1)):
        a = 0.24 * math.sin(phase) * sgn
        hx, hy = P(0.0, 0.45)
        fx = hx + math.sin(a) * 0.43 * u
        fy = yb - 0.02 * u - max(0.0, -math.cos(phase + k * math.pi)) * 0.02 * u
        canvas.drawLine(hx, hy, fx, fy, stroke(witha(BAB, alpha), 0.046 * u, cap=skia.Paint.kButt_Cap))
        canvas.drawRoundRect(skia.Rect(fx - 0.03 * u, fy - 0.05 * u, fx + 0.055 * u, fy + 0.01 * u), 0.02 * u, 0.02 * u, paint)
    # coat
    c = skia.Path()
    c.moveTo(*P(-0.03, 0.835))
    c.cubicTo(*P(-0.08, 0.83), *P(-0.115, 0.78), *P(-0.115, 0.70))
    c.cubicTo(*P(-0.12, 0.55), *P(-0.145, 0.40), *P(-0.15, 0.24))
    c.lineTo(*P(0.145, 0.25))
    c.cubicTo(*P(0.14, 0.40), *P(0.135, 0.55), *P(0.12, 0.64))
    c.cubicTo(*P(0.11, 0.72), *P(0.085, 0.80), *P(0.035, 0.835))
    c.close()
    canvas.drawPath(c, paint)
    # fur collar
    canvas.drawOval(skia.Rect(*P(-0.075, 0.875), *P(0.07, 0.79)), paint)
    # arm clutching coat at the chest
    arm = skia.Path()
    arm.moveTo(*P(-0.01, 0.77))
    arm.quadTo(*P(0.02, 0.61), *P(0.095, 0.69))
    canvas.drawPath(arm, stroke(witha(BAB, alpha), 0.062 * u))
    # bag on the back arm
    sw = 0.06 * math.sin(phase)
    bx, by = P(-0.03 + sw * 0.3, 0.50)
    canvas.drawLine(*P(-0.04, 0.76), bx, by, stroke(witha(BAB, alpha), 0.05 * u))
    bag = skia.Path()
    bag.addRoundRect(skia.Rect(bx - 0.05 * u, by + 0.02 * u, bx + 0.06 * u, by + 0.15 * u), 0.015 * u, 0.015 * u)
    canvas.drawPath(bag, paint)
    canvas.drawLine(bx - 0.02 * u, by + 0.03 * u, bx, by - 0.01 * u, stroke(witha(BAB, alpha), 0.01 * u))
    # head
    psi = math.pi * 0.92 * ease(head_turn)
    hx, hy = P(0.012, 0.895)
    fdx = math.cos(psi)
    canvas.drawCircle(hx, hy, 0.058 * u, paint)
    nose = skia.Path()
    nose.moveTo(hx + fdx * 0.05 * u, hy - 0.02 * u)
    nose.lineTo(hx + fdx * 0.078 * u, hy + 0.012 * u)
    nose.lineTo(hx + fdx * 0.05 * u, hy + 0.028 * u)
    nose.close()
    canvas.drawPath(nose, paint)
    canvas.drawCircle(hx + fdx * 0.035 * u, hy + 0.045 * u, 0.024 * u, paint)
    # fur hat
    hat = skia.Path()
    hat.addRoundRect(skia.Rect(hx - 0.075 * u, hy - 0.115 * u, hx + 0.075 * u, hy - 0.018 * u), 0.035 * u, 0.035 * u)
    canvas.drawPath(hat, paint)
    canvas.drawRoundRect(skia.Rect(hx - 0.075 * u, hy - 0.115 * u, hx + 0.075 * u, hy - 0.018 * u), 0.035 * u, 0.035 * u,
                         stroke(witha(BAB, alpha * 0.7), 0.012 * u, blur=0.004 * u))
    # warm light on the face: the smile
    if warm > 0.01:
        glow(canvas, hx + fdx * 0.06 * u, hy + 0.02 * u, 0.16 * u, col("#ffb470"), 0.22 * warm)
        canvas.drawCircle(hx + fdx * 0.04 * u, hy + 0.035 * u, 0.012 * u, fill(col("#ffcf9a", 0.55 * warm), blur=0.006 * u))
