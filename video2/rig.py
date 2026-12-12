"""Cartoon character rigs (flat style with outlines), drawn in local units:
origin = ground point between the feet, y grows downward, the girl is ~1000 units tall.
Bodies turn in 2.5D: every part has a position (a = sideways, b = forward, h = height) and is
projected through the body yaw, so the same rig can face us, turn three-quarters, or spin."""
import math

import skia

from common import clamp, col, ease, lerp

OL = col("#3a2c3a")  # outline
OLW = 6.0


def P(**kw):
    return kw


# ------------------------------------------------------------------ drawing helpers
def _paint(c4, style="fill", w=0.0, cap=skia.Paint.kRound_Cap):
    if style == "fill":
        return skia.Paint(AntiAlias=True, Color4f=c4)
    return skia.Paint(AntiAlias=True, Color4f=c4, Style=skia.Paint.kStroke_Style, StrokeWidth=w, StrokeCap=cap,
                      StrokeJoin=skia.Paint.kRound_Join)


def shape(c, path, color, ol=OLW, alpha=1.0):
    if alpha < 1.0:
        color = skia.Color4f(color.fR, color.fG, color.fB, color.fA * alpha)
    c.drawPath(path, _paint(color))
    if ol > 0:
        c.drawPath(path, _paint(skia.Color4f(OL.fR, OL.fG, OL.fB, alpha), "stroke", ol))


def limb(c, pts, width, color, ol=OLW):
    p = skia.Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    c.drawPath(p, _paint(OL, "stroke", width + 2 * ol))
    c.drawPath(p, _paint(color, "stroke", width))


def smooth_path(pts, closed=True):
    """Catmull-Rom through points."""
    p = skia.Path()
    n = len(pts)
    p.moveTo(*pts[0])
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        if not closed:
            p0 = pts[max(i - 1, 0)]
            p3 = pts[min(i + 2, n - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        p.cubicTo(*c1, *c2, *p2)
    if closed:
        p.close()
    return p


def arm_dir(side, abd, flex):
    """Unit direction in body space (a, b, h) for a limb segment."""
    return (side * math.sin(abd) * math.cos(flex), math.sin(flex), -math.cos(abd) * math.cos(flex))


# ------------------------------------------------------------------ the girl
SKIN = col("#ffe4d4")
SKIN_SH = col("#f5c6b3")
HAIR = col("#2b2333")
HAIR_HI = col("#5a4a6a")
COAT = col("#d39a62")
COAT_SH = col("#b9804c")
COAT_DK = col("#8f5d34")
SCARF = col("#de4a3e")
SCARF_SH = col("#b8352c")
SCARF_HI = col("#f27a6a")
TIGHTS = col("#3b3346")
BOOT = col("#6e4634")
BOOT_HI = col("#8d5d46")
MITTEN = col("#de4a3e")
EYE = col("#2b2233")
IRIS = col("#7a4c3c")
MOUTH = col("#9c3d4a")
TONGUE = col("#ee7b7f")
BLUSH = col("#ff8f9a")

GIRL_DEFAULT = dict(
    yaw=0.0, head_yaw=0.0, pitch=0.0, roll=0.0, lean=0.0, bob=0.0, squash=0.0, breathe=0.0,
    armL=(0.18, 0.05, 0.12, 0.25), armR=(0.18, 0.05, 0.12, 0.25),
    legL=(0.0, 0.0, 0.04), legR=(0.0, 0.0, 0.04), heelL=0.0, heelR=0.0,
    eye_open=1.0, eye_happy=0.0, look=(0.0, 0.0), brow=0.0, brow_sad=0.0,
    mouth_open=0.0, mouth_smile=0.35, mouth_o=0.0, blush=0.45, nose_red=0.0, drops=0.0, sparkle=0.0,
    hair_sway=0.0, hair_flare=0.0, lock_sway=0.0, scarf_a=0.0, scarf_b=0.0, scarf_fly=0.0,
    coat_flare=0.0, coat_sway=0.0, spin_dir=1.0, t=0.0, clasp=0.0,
)


def girl_pose(**kw):
    p = dict(GIRL_DEFAULT)
    p.update(kw)
    return p


def _proj(a, b, cy, sy):
    return a * cy + b * sy


def draw_girl(c, p):
    yaw = p["yaw"]
    cy, sy = math.cos(yaw), math.sin(yaw)
    front = cy >= 0
    t = p["t"]
    br = 1.0 + 0.012 * p["breathe"]
    c.save()
    c.translate(0, -p["bob"])
    sq = p["squash"]
    c.scale(1.0 - 0.5 * sq, 1.0 + sq)
    # lean the whole body around the feet
    c.rotate(math.degrees(p["lean"]))

    def X(a, b):
        return a * cy + b * sy

    def Z(a, b):
        return -a * sy + b * cy

    # ---------- limbs geometry
    def leg_pts(side, prm, heel):
        flex, bend, abd = prm
        hip = (side * 42.0, 0.0, 330.0)
        d1 = (side * math.sin(abd), math.sin(flex), -math.cos(flex))
        knee = (hip[0] + 160 * d1[0], hip[1] + 160 * d1[1], hip[2] + 160 * d1[2])
        d2 = (side * math.sin(abd) * 0.6, math.sin(flex - bend), -math.cos(flex - bend))
        ank = (knee[0] + 150 * d2[0], knee[1] + 150 * d2[1], knee[2] + 150 * d2[2])
        return hip, knee, ank

    def arm_pts(side, prm):
        abd_u, flex_u, abd_f, flex_f = prm
        sh = (side * 98.0, 0.0, 572.0 * br)
        d1 = arm_dir(side, abd_u, flex_u)
        el = (sh[0] + 148 * d1[0], sh[1] + 148 * d1[1], sh[2] + 148 * d1[2])
        d2 = arm_dir(side, abd_f, flex_f)
        wr = (el[0] + 132 * d2[0], el[1] + 132 * d2[1], el[2] + 132 * d2[2])
        return sh, el, wr, d2

    def draw_leg(side, prm, heel):
        hip, knee, ank = leg_pts(side, prm, heel)
        pts = [(X(q[0], q[1]), -q[2]) for q in (hip, knee, ank)]
        limb(c, pts, 44, TIGHTS)
        # boot
        ax, ay = pts[2]
        kx, ky = pts[1]
        dx, dy = ax - kx, ay - ky
        ln = math.hypot(dx, dy) or 1
        ux, uy = dx / ln, dy / ln
        top = (ax - ux * 95, ay - uy * 95)
        bp = skia.Path()
        nx, ny = -uy, ux
        bp.moveTo(top[0] + nx * 28, top[1] + ny * 28)
        bp.lineTo(ax + nx * 27, ay + ny * 27)
        bp.lineTo(ax - nx * 27, ay - ny * 27)
        bp.lineTo(top[0] - nx * 28, top[1] - ny * 28)
        bp.close()
        shape(c, bp, BOOT)
        toe = 62 * sy * (1 if side else 1)
        fl = 30 + 26 * abs(sy)
        fx = ax + toe * 0.55
        foot = skia.Path()
        foot.addRoundRect(skia.Rect(fx - fl, ay - 20 - heel * 12, fx + fl, ay + 24 - heel * 12), 22, 22)
        shape(c, foot, BOOT)
        c.drawLine(top[0] + nx * 24, top[1] + ny * 24, top[0] - nx * 24, top[1] - ny * 24, _paint(BOOT_HI, "stroke", 8))

    def draw_arm(side, prm):
        sh, el, wr, d2 = arm_pts(side, prm)
        pts = [(X(q[0], q[1]), -q[2]) for q in (sh, el, wr)]
        limb(c, pts, 54, COAT)
        # cuff + mitten
        wx, wy = pts[2]
        ex, ey = pts[1]
        dx, dy = wx - ex, wy - ey
        ln = math.hypot(dx, dy) or 1
        ux, uy = dx / ln, dy / ln
        c.drawLine(wx - ux * 22, wy - uy * 22, wx - ux * 6, wy - uy * 6, _paint(COAT_DK, "stroke", 54, skia.Paint.kButt_Cap))
        mx, my = wx + ux * 22, wy + uy * 22
        m = skia.Path()
        m.addCircle(mx, my, 31)
        shape(c, m, MITTEN)
        th = skia.Path()
        tx, ty = mx - uy * 26 * side + ux * -4, my + ux * 26 * side + uy * -4
        th.addCircle(tx, ty, 13)
        shape(c, th, MITTEN)
        c.drawCircle(mx - 8, my - 10, 8, _paint(SCARF_HI))
        return Z(wr[0], wr[1]) + Z(el[0], el[1])

    # depth of arms
    armL_z = sum(Z(q[0], q[1]) for q in arm_pts(-1, p["armL"])[1:3])
    armR_z = sum(Z(q[0], q[1]) for q in arm_pts(1, p["armR"])[1:3])

    # ---------- back hair behind everything when facing us
    if front:
        _back_hair(c, p, X, behind=True)
    # scarf tails behind when facing away
    if not front:
        _scarf_tails(c, p, X)
    # arms that are behind the torso
    for side, prm, z in ((-1, p["armL"], armL_z), (1, p["armR"], armR_z)):
        if z < -20:
            draw_arm(side, prm)
    # legs (both under the coat)
    legs = [(-1, p["legL"], p["heelL"]), (1, p["legR"], p["heelR"])]
    legs.sort(key=lambda L: Z(L[0] * 42, 0))
    for side, prm, heel in legs:
        draw_leg(side, prm, heel)

    # ---------- coat
    def hw(a, b):
        return math.sqrt((a * cy) ** 2 + (b * sy) ** 2)

    fl = p["coat_flare"]
    hs, hwst = hw(102 * br, 70), hw(86, 62)
    rh = 150 + 120 * fl
    hh = hw(rh, rh * lerp(0.78, 1.0, fl))
    hem = 255 + 40 * fl
    sway = p["coat_sway"] * 40
    coat = skia.Path()
    coat.moveTo(-34, -610)
    coat.quadTo(-hs * 0.85, -606, -hs, -566)
    coat.cubicTo(-hs * 1.04, -500, -hwst, -470, -hwst, -435)
    coat.cubicTo(-hwst * 1.05, -380, -hh * 0.95 + sway * 0.5, -hem - 70, -hh + sway, -hem)
    n = 16
    for i in range(1, n + 1):
        s = -1 + 2 * i / n
        phi = math.acos(clamp(s, -1, 1))
        rip = 16 * fl * math.sin(6 * (phi + yaw * p["spin_dir"])) + 4 * math.sin(5 * phi + 3 * t)
        sag = 14 * math.sqrt(max(0.0, 1 - s * s))
        coat.lineTo(s * hh + sway, -hem + sag + rip)
    coat.cubicTo(hh * 0.95 + sway * 0.5, -hem - 70, hwst * 1.05, -380, hwst, -435)
    coat.cubicTo(hwst, -470, hs * 1.04, -500, hs, -566)
    coat.quadTo(hs * 0.85, -606, 34, -610)
    coat.close()
    shape(c, coat, COAT)
    # side shading (light from upper left)
    c.save()
    c.clipPath(coat, skia.ClipOp.kIntersect, True)
    sh = skia.Path()
    sh.addRect(skia.Rect(hs * 0.45 + 30 * sy, -620, 400, 0))
    c.drawPath(sh, _paint(skia.Color4f(COAT_SH.fR, COAT_SH.fG, COAT_SH.fB, 0.55)))
    # belt
    c.drawRect(skia.Rect(-300, -448, 300, -418), _paint(COAT_DK))
    if front:
        fx = X(0, 62)
        hx = X(0, rh * 0.9)
        c.drawLine(fx, -600, lerp(fx, hx, 0.9), -hem + 8, _paint(COAT_SH, "stroke", 5))
        c.drawRoundRect(skia.Rect(fx - 16, -446, fx + 16, -420), 5, 5, _paint(col("#e8c47a")))
        for yy in (-530, -480, -380, -320):
            k = (yy + 600) / (600 - hem)
            bx = lerp(fx, hx, clamp(k))
            c.drawCircle(bx + 18 * cy, yy, 8.5, _paint(COAT_DK))
        for side in (-1, 1):
            px = X(side * 70, 70)
            c.drawLine(px - 22, -360, px + 22, -350, _paint(COAT_SH, "stroke", 5))
    else:
        bx = X(0, -60)
        c.drawLine(bx, -600, bx, -hem + 10, _paint(COAT_SH, "stroke", 4))
    c.restore()
    c.drawPath(coat, _paint(OL, "stroke", OLW))

    # ---------- back hair on top of the coat when facing away
    if not front:
        _back_hair(c, p, X, behind=False)

    # ---------- scarf wrap
    sw = hw(74, 60)
    wrap = skia.Path()
    wrap.addRoundRect(skia.Rect(-sw, -640, sw, -568), 34, 34)
    shape(c, wrap, SCARF)
    c.save()
    c.clipPath(wrap, skia.ClipOp.kIntersect, True)
    for k in range(-6, 7):
        xx = k * 22 + (30 * sy) % 22
        c.drawLine(xx, -650, xx + 6, -560, _paint(SCARF_SH, "stroke", 4))
    c.restore()

    # ---------- head
    c.save()
    c.translate(0, -612)
    c.rotate(math.degrees(p["roll"]))
    c.translate(0, -150)
    _head(c, p)
    c.restore()

    if front:
        _scarf_tails(c, p, X)
    # arms in front
    for side, prm, z in ((-1, p["armL"], armL_z), (1, p["armR"], armR_z)):
        if z >= -20:
            draw_arm(side, prm)
    c.restore()


def _scarf_tails(c, p, X):
    t = p["t"]
    yaw = p["yaw"]
    fly = p["scarf_fly"]
    kx = X(0, 52)
    for k, (L, base) in enumerate(((190, -8), (155, 14))):
        pts = []
        ang = p["scarf_a"] if k == 0 else p["scarf_b"]
        for j in range(7):
            s = j / 6
            # hanging down, swung by physics, flying out when spinning
            dx = math.sin(ang) * L * s + fly * L * 1.1 * s * p["spin_dir"] * -math.cos(yaw) + 10 * math.sin(7 * t - 4 * s + k) * s * (0.3 + fly)
            dy = L * s * (1 - 0.65 * fly) * math.cos(ang * 0.8)
            pts.append((kx + base + dx, -585 + dy - 30 * fly * s))
        path = skia.Path()
        path.moveTo(*pts[0])
        for q in pts[1:]:
            path.lineTo(*q)
        c.drawPath(path, _paint(OL, "stroke", 40 + 2 * OLW, skia.Paint.kButt_Cap))
        c.drawPath(path, _paint(SCARF if k == 0 else SCARF_SH, "stroke", 40, skia.Paint.kButt_Cap))
        ex, ey = pts[-1]
        px, py = pts[-2]
        ux, uy = ex - px, ey - py
        ln = math.hypot(ux, uy) or 1
        ux, uy = ux / ln, uy / ln
        for f in range(-2, 3):
            ox, oy = -uy * f * 8, ux * f * 8
            c.drawLine(ex + ox, ey + oy, ex + ox + ux * 20, ey + oy + uy * 20, _paint(SCARF_SH, "stroke", 5))
    knot = skia.Path()
    knot.addOval(skia.Rect(kx - 30, -612, kx + 30, -562))
    if math.cos(yaw) > -0.2:
        shape(c, knot, SCARF)


def _back_hair(c, p, X, behind):
    """Long hair hanging behind the head (in body coordinates)."""
    yaw = p["yaw"] + p["head_yaw"] * 0.5
    sw = p["hair_sway"]
    fl = p["hair_flare"]
    sd = p["spin_dir"]
    t = p["t"]
    hy = -762  # head centre height
    shift = -40 * math.sin(yaw)
    bottom = -470 + 70 * fl
    wid = 112 + 130 * fl
    pts = [(shift - 126, hy - 70), (shift - 136, hy + 50)]
    tips = 6
    for i in range(tips + 1):
        s = i / tips
        x = shift + lerp(-wid, wid, s)
        wave = 16 * math.sin(s * math.pi * 3 + t * 2.0)
        x += sw * 70 * (0.4 + 0.6 * abs(s - 0.5) * 2) + fl * sd * 60 * math.cos(yaw)
        y = bottom + (18 if i % 2 else 0) + wave * fl - 25 * fl * math.sin(s * math.pi)
        pts.append((x, y))
    pts += [(shift + 136, hy + 50), (shift + 126, hy - 70), (shift, hy - 150)]
    path = smooth_path(pts)
    shape(c, path, HAIR)
    if not behind:
        # a few strand lines when seen from the back
        for k in range(-2, 3):
            c.drawLine(shift + k * 40, hy - 60, shift + k * 52 + sw * 40, bottom - 20, _paint(HAIR_HI, "stroke", 4))


def _head(c, p):
    """Head centred at (0,0), radius ~130."""
    yaw = p["yaw"] + p["head_yaw"]
    cy, sy = math.cos(yaw), math.sin(yaw)
    pitch = p["pitch"]
    t = p["t"]
    face_front = cy > 0.0
    R = 128.0
    lift = -pitch * 32  # features move up when looking up

    def fx(alpha, r=R):
        return r * math.sin(alpha + yaw)

    def vis(alpha):
        return math.cos(alpha + yaw)

    # side locks: hug the face outline, the far one tucks behind when turned
    locks = []
    for side in (-1, 1):
        x = side * 116 + 24 * sy
        behind = side * sy < -0.35
        locks.append((behind, side, x))
    for behind, side, x in locks:
        if behind:
            _lock(c, p, x, side)

    # face / skull
    face = skia.Path()
    chin_x = 30 * sy
    face.moveTo(-R, -8)
    face.cubicTo(-R, -R * 1.02, R, -R * 1.02, R, -8)
    face.cubicTo(R, 60, 70 + chin_x * 0.5, 118 + lift * 0.3, chin_x, 132 + lift * 0.4)
    face.cubicTo(-70 + chin_x * 0.5, 118 + lift * 0.3, -R, 60, -R, -8)
    face.close()
    if face_front:
        shape(c, face, SKIN)
        # ears peeking out on the sides
        for side in (-1, 1):
            a = side * 1.5
            if 0.0 < vis(a) < 0.6:
                ex = fx(a, 124)
                e = skia.Path()
                e.addOval(skia.Rect(ex - 18, 0, ex + 18, 46))
                shape(c, e, SKIN)
        _face(c, p, fx, vis, lift)
    else:
        shape(c, face, HAIR)

    # bangs + hair cap
    cap = skia.Path()
    sh = 96 * sy
    if face_front:
        cap.moveTo(-R - 8, 10)
        cap.cubicTo(-R - 14, -R * 1.18, R + 14, -R * 1.18, R + 8, 10)
        # fringe edge, locks shifted with the turn
        edge = []
        nlock = 5
        for i in range(nlock + 1):
            s = i / nlock
            x = lerp(R + 4, -R - 4, s)
            x2 = clamp(x + sh * (1 - abs(x) / (R + 10)), -R - 4, R + 4)
            y = -34 + lift * 0.6 + (14 if i % 2 else -6) + 18 * (abs(x) / R) ** 3
            edge.append((x2, y))
        for x, y in edge:
            cap.lineTo(x, y)
        cap.close()
        shape(c, cap, HAIR)
        # anime highlight ring
        hl = skia.Path()
        hl.addArc(skia.Rect(-82 + sh * 0.5, -102, 82 + sh * 0.5, -46), 205, 130)
        c.drawPath(hl, _paint(HAIR_HI, "stroke", 9))
    else:
        cap.addOval(skia.Rect(-R - 10, -R - 14, R + 10, R - 4))
        shape(c, cap, HAIR)
        hl = skia.Path()
        hl.addArc(skia.Rect(-80, -104, 80, -40), 210, 120)
        c.drawPath(hl, _paint(HAIR_HI, "stroke", 8))

    for behind, side, x in locks:
        if not behind and face_front:
            _lock(c, p, x, side)


def _lock(c, p, x, side):
    sw = p["lock_sway"] * 30 + p["hair_flare"] * 50 * side
    path = skia.Path()
    path.moveTo(x - 15, -50)
    path.cubicTo(x - 18, 30, x - 12 + sw * 0.5, 95, x + sw, 150)
    path.cubicTo(x + 12 + sw * 0.5, 95, x + 16, 30, x + 14, -50)
    path.close()
    shape(c, path, HAIR)


def _brow(c, p, ex, w, side, lift):
    by = -36 + lift - 10 * p["brow"]
    tilt = 9 * p["brow_sad"]
    brw = skia.Path()
    # sad brows: inner ends up
    inner = -side
    y_in = by - tilt
    y_out = by + tilt * 0.4
    xl, xr = ex - w * 1.0, ex + w * 1.0
    yl = y_in if inner < 0 else y_out
    yr = y_out if inner < 0 else y_in
    brw.moveTo(xl, yl)
    brw.quadTo(ex, by - 8, xr, yr)
    c.drawPath(brw, _paint(HAIR, "stroke", 5.5))


def _face(c, p, fx, vis, lift):
    t = p["t"]
    eo = p["eye_open"]
    happy = p["eye_happy"]
    lx, ly = p["look"]
    # blush
    for side in (-1, 1):
        a = side * 0.62
        v = vis(a)
        if v > 0.1 and p["blush"] > 0.01:
            bx = fx(a, 122)
            c.drawOval(skia.Rect(bx - 24 * v, 44 + lift, bx + 24 * v, 66 + lift),
                       _paint(skia.Color4f(BLUSH.fR, BLUSH.fG, BLUSH.fB, 0.5 * p["blush"])))
    # eyes
    for side in (-1, 1):
        a = side * 0.40
        v = vis(a)
        if v < 0.08:
            continue
        ex = fx(a, 118)
        ey = 14 + lift
        w = 18 * (0.35 + 0.65 * v)
        if happy > 0.5:
            arc = skia.Path()
            arc.moveTo(ex - w * 1.2, ey + 8)
            arc.quadTo(ex, ey - 22, ex + w * 1.2, ey + 8)
            c.drawPath(arc, _paint(EYE, "stroke", 7))
            continue
        h = 26 * clamp(eo, 0, 1.3)
        if h < 4:
            arc = skia.Path()
            arc.moveTo(ex - w * 1.2, ey)
            arc.quadTo(ex, ey + 12, ex + w * 1.2, ey)
            c.drawPath(arc, _paint(EYE, "stroke", 6))
            for f in (-0.6, 0.0, 0.6):
                c.drawLine(ex + f * w, ey + 5 - abs(f) * 2, ex + f * w * 1.25, ey + 13, _paint(EYE, "stroke", 3))
            _brow(c, p, ex, w, side, lift)
            continue
        else:
            r = skia.Rect(ex - w, ey - h, ex + w, ey + h)
            c.drawOval(r, _paint(EYE))
            c.save()
            c.clipRect(r)
            c.drawOval(skia.Rect(ex - w * 0.85 + lx * 6, ey - h * 0.1 + ly * 6, ex + w * 0.85 + lx * 6, ey + h * 1.05 + ly * 6), _paint(IRIS))
            c.restore()
            c.drawOval(r, _paint(EYE, "stroke", 3))
            hx, hy = ex - w * 0.3 + lx * 5, ey - h * 0.38 + ly * 5
            c.drawCircle(hx, hy, 7.5 * min(1, h / 22), _paint(col("#ffffff")))
            c.drawCircle(ex + w * 0.35 + lx * 4, ey + h * 0.35 + ly * 4, 3.5 * min(1, h / 22), _paint(col("#ffffff")))
            if p["sparkle"] > 0.01:
                s = 7 * p["sparkle"] * (0.7 + 0.3 * math.sin(t * 9 + side))
                sx, sy_ = ex + w * 0.3, ey - h * 0.1
                c.drawLine(sx - s, sy_, sx + s, sy_, _paint(col("#ffffff"), "stroke", 2.5))
                c.drawLine(sx, sy_ - s, sx, sy_ + s, _paint(col("#ffffff"), "stroke", 2.5))
        # upper lash line + outer flick
        lash = skia.Path()
        top = ey - max(h, 3) - 1
        lash.moveTo(ex - w * 1.15, ey - max(h, 3) * 0.55)
        lash.quadTo(ex, top - 8, ex + w * 1.15, ey - max(h, 3) * 0.55)
        c.drawPath(lash, _paint(EYE, "stroke", 6))
        ox = ex + side * w * 1.1
        c.drawLine(ox, ey - max(h, 3) * 0.55, ox + side * 10, ey - max(h, 3) * 0.55 - 10, _paint(EYE, "stroke", 4))
        # droplets of melted snow on the lashes
        if p["drops"] > 0.01:
            for k, f in enumerate((-0.7, 0.05, 0.75)):
                dx = ex + f * w * 1.1 + side * 3
                dy = top - 6 + abs(f) * 6
                rr = (4.5 + 1.5 * k % 2) * p["drops"]
                c.drawCircle(dx, dy, rr + 1.5, _paint(col("#6f8fb5", 0.9)))
                c.drawCircle(dx, dy, rr, _paint(col("#d8ecff")))
                c.drawCircle(dx - rr * 0.35, dy - rr * 0.35, rr * 0.35, _paint(col("#ffffff")))
        _brow(c, p, ex, w, side, lift)
    # nose
    if vis(0) > 0.2:
        nx = fx(0, 128)
        ny = 46 + lift * 0.8
        if p["nose_red"] > 0.01:
            rr = 26
            sh_ = skia.GradientShader.MakeRadial(skia.Point(nx, ny), rr, [skia.Color4f(0.95, 0.35, 0.38, 0.85 * p["nose_red"]).toColor(),
                                                                         skia.Color4f(0.95, 0.35, 0.38, 0.0).toColor()])
            c.drawCircle(nx, ny, rr, skia.Paint(AntiAlias=True, Shader=sh_))
        np_ = skia.Path()
        np_.moveTo(nx - 6, ny + 4)
        np_.quadTo(nx, ny + 9, nx + 6, ny + 4)
        c.drawPath(np_, _paint(col("#d99582"), "stroke", 4))
    # mouth
    if vis(0) > 0.15:
        mx = fx(0, 124)
        my = 80 + lift * 0.7
        w = 20 * (0.45 + 0.55 * vis(0))
        if p["mouth_o"] > 0.05:
            o = p["mouth_o"]
            m = skia.Path()
            m.addOval(skia.Rect(mx - 10 * o - 3, my - 12 * o, mx + 10 * o + 3, my + 14 * o))
            shape(c, m, MOUTH, ol=4)
        elif p["mouth_open"] > 0.05:
            o = p["mouth_open"]
            m = skia.Path()
            m.moveTo(mx - w * 1.1, my - 4)
            m.quadTo(mx, my + 2 - 4 * p["mouth_smile"], mx + w * 1.1, my - 4)
            m.quadTo(mx, my + 30 * o, mx - w * 1.1, my - 4)
            m.close()
            shape(c, m, MOUTH, ol=4)
            c.save()
            c.clipPath(m, skia.ClipOp.kIntersect, True)
            c.drawOval(skia.Rect(mx - w * 0.7, my + 10 * o, mx + w * 0.7, my + 34 * o), _paint(TONGUE))
            c.restore()
        else:
            s = p["mouth_smile"]
            m = skia.Path()
            m.moveTo(mx - w, my - 3 * s)
            m.quadTo(mx, my + 14 * s, mx + w, my - 3 * s)
            c.drawPath(m, _paint(MOUTH, "stroke", 5))


# ------------------------------------------------------------------ the babushka
B_COAT = col("#6b4f6e")
B_COAT_SH = col("#53395a")
B_FUR = col("#8a6a52")
B_FUR_HI = col("#a88466")
B_SKIN = col("#ffd9c7")
B_BOOT = col("#3b2f33")
B_BAG = col("#2f3a4a")
B_SCARF = col("#3f6f8f")


def babushka_pose(**kw):
    p = dict(yaw=0.0, head_yaw=0.0, walk=0.0, walking=1.0, clutch=0.0, smile=0.0, brow=0.0, eye_open=1.0,
             eye_happy=0.0, blush=0.6, head_shake=0.0, t=0.0, look=(0.0, 0.0))
    p.update(kw)
    return p


def draw_babushka(c, p):
    """Plump older woman, fur hat, long coat, handbag. ~900 units tall."""
    yaw = p["yaw"]
    cy, sy = math.cos(yaw), math.sin(yaw)
    ph = p["walk"]
    wk = p["walking"]
    bob = abs(math.sin(ph)) * 12 * wk
    c.save()
    c.translate(0, -bob)

    def X(a, b):
        return a * cy + b * sy

    def Z(a, b):
        return -a * sy + b * cy

    # legs
    for side, sg in ((-1, 1), (1, -1)):
        sw = 0.38 * math.sin(ph) * sg * wk
        hip = (side * 46, 0.0, 300.0)
        foot = (side * 46, math.sin(sw) * 260, 10 + max(0.0, math.sin(ph * sg + 1.2)) * 18 * wk)
        hx, hy = X(hip[0], hip[1]), -hip[2]
        fx_, fy = X(foot[0], foot[1]), -foot[2]
        limb(c, [(hx, hy), (fx_, fy)], 50, col("#4b3a40"))
        b = skia.Path()
        b.addRoundRect(skia.Rect(fx_ - 34 + 30 * sy, fy - 30, fx_ + 34 + 30 * sy, fy + 14), 16, 16)
        shape(c, b, B_BOOT)
    # bag arm (behind or in front by yaw)
    bag_side = 1
    bz = Z(bag_side * 120, 0)

    def bag():
        swing = 0.12 * math.sin(ph) * wk
        sx, sy_ = X(bag_side * 118, 0), -560
        hx, hy = sx + math.sin(swing) * 220, sy_ + math.cos(swing) * 220
        limb(c, [(sx, sy_), (hx, hy)], 62, B_COAT)
        bp = skia.Path()
        bp.addRoundRect(skia.Rect(hx - 60, hy + 10, hx + 60, hy + 110), 16, 16)
        shape(c, bp, B_BAG)
        hd = skia.Path()
        hd.addArc(skia.Rect(hx - 40, hy - 20, hx + 40, hy + 40), 180, 180)
        c.drawPath(hd, _paint(OL, "stroke", 6))
        c.drawCircle(hx, hy + 20, 24, _paint(B_SKIN))
        c.drawCircle(hx, hy + 20, 24, _paint(OL, "stroke", 5))

    if bz < 0:
        bag()
    # coat: round and long
    coat = skia.Path()
    w_sh, w_mid, w_hem = math.sqrt((118 * cy) ** 2 + (95 * sy) ** 2), math.sqrt((150 * cy) ** 2 + (130 * sy) ** 2), \
        math.sqrt((155 * cy) ** 2 + (140 * sy) ** 2)
    coat.moveTo(-60, -640)
    coat.cubicTo(-w_sh * 1.1, -630, -w_mid * 1.02, -560, -w_mid, -430)
    coat.cubicTo(-w_mid * 1.02, -330, -w_hem, -250, -w_hem, -205)
    coat.quadTo(0, -185, w_hem, -205)
    coat.cubicTo(w_hem, -250, w_mid * 1.02, -330, w_mid, -430)
    coat.cubicTo(w_mid * 1.02, -560, w_sh * 1.1, -630, 60, -640)
    coat.close()
    shape(c, coat, B_COAT)
    c.save()
    c.clipPath(coat, skia.ClipOp.kIntersect, True)
    c.drawRect(skia.Rect(w_mid * 0.35, -700, 400, 0), _paint(skia.Color4f(B_COAT_SH.fR, B_COAT_SH.fG, B_COAT_SH.fB, 0.6)))
    if cy > 0:
        bx = X(0, 120)
        c.drawLine(bx, -620, bx, -200, _paint(B_COAT_SH, "stroke", 5))
        for yy in (-560, -470, -380, -290):
            c.drawCircle(bx + 16, yy, 9, _paint(col("#2a1f2b")))
    # fur trim at the hem
    c.drawRect(skia.Rect(-400, -232, 400, -150), _paint(B_FUR))
    c.restore()
    c.drawPath(coat, _paint(OL, "stroke", OLW))
    # fur collar
    col_p = skia.Path()
    col_p.addRoundRect(skia.Rect(-w_sh * 0.95, -690, w_sh * 0.95, -600), 45, 45)
    shape(c, col_p, B_FUR)
    for k in range(-4, 5):
        c.drawLine(k * 22, -680, k * 22 + 6, -612, _paint(B_FUR_HI, "stroke", 5))
    # head
    c.save()
    shake = p["head_shake"]
    c.translate(0, -770)
    c.rotate(math.degrees(0.08 * shake))
    _babushka_head(c, p)
    c.restore()
    # arm hugging the coat closed (front)
    cl = p["clutch"]
    sx = X(-118, 0)
    ex = X(-60, 110)
    hx_ = X(lerp(-40, 30, cl), 125)
    limb(c, [(sx, -570), (ex, lerp(-420, -470, cl)), (hx_, lerp(-470, -560, cl))], 62, B_COAT)
    h = skia.Path()
    h.addCircle(hx_, lerp(-470, -560, cl), 26)
    shape(c, h, B_SKIN)
    if bz >= 0:
        bag()
    c.restore()


def _babushka_head(c, p):
    yaw = p["yaw"] + p["head_yaw"]
    cy, sy = math.cos(yaw), math.sin(yaw)
    R = 105.0

    def fx(a, r=R):
        return r * math.sin(a + yaw)

    def vis(a):
        return math.cos(a + yaw)

    face = skia.Path()
    face.addOval(skia.Rect(-R, -R * 0.95, R, R * 1.05))
    shape(c, face, B_SKIN)
    # grey hair peeking
    for side in (-1, 1):
        a = side * 1.15
        if vis(a) > -0.2:
            hx = fx(a, 100)
            hp = skia.Path()
            hp.addOval(skia.Rect(hx - 16, -55, hx + 16, -5))
            shape(c, hp, col("#c9c3cc"), ol=4)
    if cy > 0:
        # eyes
        for side in (-1, 1):
            a = side * 0.42
            v = vis(a)
            if v < 0.1:
                continue
            ex, ey = fx(a, 100), 6
            if p["eye_happy"] > 0.5:
                arc = skia.Path()
                arc.moveTo(ex - 13, ey + 6)
                arc.quadTo(ex, ey - 12, ex + 13, ey + 6)
                c.drawPath(arc, _paint(EYE, "stroke", 6))
            else:
                h = 10 * p["eye_open"]
                c.drawOval(skia.Rect(ex - 8 * v, ey - h, ex + 8 * v, ey + h), _paint(EYE))
                c.drawCircle(ex - 2 + p["look"][0] * 3, ey - 3, 2.5, _paint(col("#ffffff")))
            by = -28 - 10 * p["brow"]
            c.drawLine(ex - 16, by + 3 * side * p["brow"], ex + 16, by - 3 * side * p["brow"], _paint(col("#8f8790"), "stroke", 6))
            # wrinkle smile lines + rosy cheeks
            bx = fx(side * 0.75, 96)
            c.drawOval(skia.Rect(bx - 20, 30, bx + 20, 52), _paint(skia.Color4f(1.0, 0.55, 0.55, 0.45 * p["blush"])))
        nx = fx(0, 108)
        nose = skia.Path()
        nose.addOval(skia.Rect(nx - 14, 14, nx + 14, 42))
        shape(c, nose, col("#ffc6b0"), ol=4)
        mx, my = fx(0, 104), 66
        s = p["smile"]
        m = skia.Path()
        m.moveTo(mx - 22, my - 6 * s + 4 * (1 - s))
        m.quadTo(mx, my + 16 * s - 6 * (1 - s), mx + 22, my - 6 * s + 4 * (1 - s))
        c.drawPath(m, _paint(MOUTH, "stroke", 5))
    # fur hat
    hat = skia.Path()
    hat.addRoundRect(skia.Rect(-R * 1.18, -R * 1.75, R * 1.18, -R * 0.45), 60, 60)
    shape(c, hat, B_FUR)
    for k in range(-5, 6):
        x0 = k * 20
        c.drawLine(x0, -R * 1.65, x0 + 8, -R * 0.55, _paint(B_FUR_HI, "stroke", 5))


# ------------------------------------------------------------------ anchor points (for effects that follow the girl)
def _body_to_local(p, x, y):
    """Apply draw_girl's outer transforms (bob, squash, lean) to a body-space point."""
    ln = p["lean"]
    cl, sl = math.cos(ln), math.sin(ln)
    x, y = x * cl - y * sl, x * sl + y * cl
    sq = p["squash"]
    x, y = x * (1.0 - 0.5 * sq), y * (1.0 + sq)
    return x, y - p["bob"]


def girl_hand(p, side):
    """Centre of a mitten in the girl's local units."""
    yaw = p["yaw"]
    cy, sy = math.cos(yaw), math.sin(yaw)
    br = 1.0 + 0.012 * p["breathe"]
    abd_u, flex_u, abd_f, flex_f = p["armL"] if side < 0 else p["armR"]
    sh = (side * 98.0, 0.0, 572.0 * br)
    d1 = arm_dir(side, abd_u, flex_u)
    el = [sh[i] + 148 * d1[i] for i in range(3)]
    d2 = arm_dir(side, abd_f, flex_f)
    wr = [el[i] + 132 * d2[i] for i in range(3)]
    ex, ey = el[0] * cy + el[1] * sy, -el[2]
    wx, wy = wr[0] * cy + wr[1] * sy, -wr[2]
    dx, dy = wx - ex, wy - ey
    ln = math.hypot(dx, dy) or 1
    return _body_to_local(p, wx + dx / ln * 22, wy + dy / ln * 22)


def girl_head(p, ax=0.0, ay=0.0):
    """A point given relative to the head centre (in head units, before roll) -> local units."""
    r = p["roll"]
    cr, sr = math.cos(r), math.sin(r)
    x, y = ax, ay - 150
    x, y = x * cr - y * sr, x * sr + y * cr
    return _body_to_local(p, x, y - 612)


def girl_mouth(p):
    yaw = p["yaw"] + p["head_yaw"]
    return girl_head(p, 124 * math.sin(yaw), 80 - p["pitch"] * 32 * 0.7)


def girl_eye(p, side):
    yaw = p["yaw"] + p["head_yaw"]
    return girl_head(p, 118 * math.sin(side * 0.40 + yaw), 14 - p["pitch"] * 32)
