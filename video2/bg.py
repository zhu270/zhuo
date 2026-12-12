"""Flat cartoon environments: sky, St Petersburg far bank, the Neva, the granite embankment,
the room with the window, and the close-up sets (water, ground, mitten)."""
import math

import numpy as np
import skia

from common import clamp, col, hash01, lerp, mixc, witha
from rig import OL, _paint, shape, smooth_path

# ------------------------------------------------------------------ palette per mood
MOODS = {
    #            sky top     sky horizon  river top   river bottom  haze
    "overcast": ("#8fa3b8", "#d6dde3", "#7e98ae", "#4f6a82", 0.25),
    "rain": ("#6f8194", "#b7c1ca", "#6d8499", "#435a70", 0.35),
    "snow": ("#8b9cc0", "#dfe2ee", "#7a8fae", "#4a5f80", 0.30),
    "dusk": ("#3f4a7a", "#c9a3b0", "#5a6890", "#2f3a5c", 0.25),
    "warm": ("#7c86b5", "#f6d3a8", "#8a93b5", "#4e5a80", 0.20),
}


def mood_colors(mood, mood2=None, k=0.0):
    a = MOODS[mood]
    if mood2 is None or k <= 0:
        return [col(a[i]) for i in range(4)] + [a[4]]
    b = MOODS[mood2]
    return [mixc(col(a[i]), col(b[i]), k) for i in range(4)] + [lerp(a[4], b[4], k)]


def grad_rect(c, r, c0, c1, vertical=True):
    pts = [skia.Point(r.left(), r.top()), skia.Point(r.left(), r.bottom())] if vertical else \
        [skia.Point(r.left(), r.top()), skia.Point(r.right(), r.top())]
    sh = skia.GradientShader.MakeLinear(pts, [c0.toColor(), c1.toColor()])
    c.drawRect(r, skia.Paint(Shader=sh, Dither=True))


# ------------------------------------------------------------------ sky and clouds
def cloud(c, x, y, s, color):
    p = skia.Path()
    for dx, dy, r in ((-1.0, 0.15, 0.55), (-0.45, -0.25, 0.75), (0.25, -0.35, 0.85), (0.95, 0.05, 0.6), (0.0, 0.25, 0.7)):
        p.addCircle(x + dx * s, y + dy * s, r * s)
    p.addRect(skia.Rect(x - 1.0 * s, y + 0.1 * s, x + 0.95 * s, y + 0.62 * s))
    p.setFillType(skia.PathFillType.kWinding)
    c.drawPath(p, _paint(color))


def draw_sky(c, x0, x1, y0, y1, t, colors, cloud_speed=6.0, cloud_k=1.0, night=0.0):
    top, hor = colors[0], colors[1]
    if night > 0:
        top = mixc(top, col("#1c2140"), night)
        hor = mixc(hor, col("#4a4f7a"), night)
    grad_rect(c, skia.Rect(x0, y0, x1, y1), top, hor)
    if night > 0.3:
        for k in range(60):
            sx = x0 + hash01(k, 1) * (x1 - x0)
            sy = y0 + hash01(k, 2) * (y1 - y0) * 0.7
            tw = 0.5 + 0.5 * math.sin(t * 3 + k)
            c.drawCircle(sx, sy, 1.5 + 1.5 * hash01(k, 3), _paint(col("#fff6d8", (night - 0.3) * tw)))
    # two layers of flat clouds drifting
    for layer, (k_y, k_s, k_a, spd) in enumerate(((0.25, 1.0, 0.35, 1.0), (0.55, 1.4, 0.45, 1.6))):
        ccol = mixc(hor, col("#ffffff"), 0.35) if layer == 0 else mixc(top, hor, 0.55)
        ccol = witha(ccol, k_a * cloud_k)
        n = 7
        span = (x1 - x0) + 900
        for i in range(n):
            base = hash01(i, layer, 11) * span
            x = x0 - 450 + (base + t * cloud_speed * spd * (1 + 0.3 * layer)) % span
            y = y0 + (y1 - y0) * (k_y + 0.25 * hash01(i, layer, 12))
            cloud(c, x, y, 110 * k_s * (0.7 + 0.6 * hash01(i, layer, 13)), ccol)


# ------------------------------------------------------------------ far bank of the Neva
FACADES = ["#f2d48a", "#a8d5c2", "#ecb7b5", "#f0c39a", "#a9c4dd", "#efe4cf", "#d9c2e6", "#f4e1a0"]
_bank_cache = {}


def _bank_layout():
    key = "all"
    if key in _bank_cache:
        return _bank_cache[key]
    rng = np.random.default_rng(9)
    blds = []
    x = -6000.0
    while x < 8000:
        w = rng.uniform(120, 240)
        h = rng.uniform(80, 130)
        blds.append((x, w, h, FACADES[rng.integers(len(FACADES))], rng.random()))
        x += w - 2
    _bank_cache[key] = blds
    return blds


def draw_far_bank(c, x0, x1, horizon, t, haze_col, haze=0.3, lights=0.0, scale=1.0):
    c.save()
    c.translate(0, horizon)
    c.scale(scale, scale)
    blds = _bank_layout()
    lo, hi = x0 / scale - 300, x1 / scale + 300
    for bx, w, h, fc, r in blds:
        if bx + w < lo or bx > hi or (-20 < bx - 160 + w / 2 < 200) or (abs(bx + w / 2 - 980) < 240):
            continue
        body = skia.Path()
        body.addRect(skia.Rect(bx, -h, bx + w, 0))
        shape(c, body, col(fc), ol=4)
        # roof
        roof = skia.Path()
        roof.moveTo(bx - 4, -h)
        roof.lineTo(bx + 10, -h - 18)
        roof.lineTo(bx + w - 10, -h - 18)
        roof.lineTo(bx + w + 4, -h)
        roof.close()
        shape(c, roof, col("#7d8f8f"), ol=4)
        c.drawRect(skia.Rect(bx, -h, bx + w, -h + 7), _paint(col("#ffffff", 0.85)))
        # windows
        cols = max(2, int(w / 34))
        for i in range(cols):
            for j in range(3):
                wx = bx + 14 + i * (w - 28) / max(1, cols - 1) - 7
                wy = -h + 22 + j * (h - 34) / 3
                lit = hash01(int(bx), i, j) < 0.15 + 0.6 * lights
                c.drawRoundRect(skia.Rect(wx, wy, wx + 14, wy + 20), 3, 3,
                                _paint(col("#ffd98a") if lit else col("#6f7f99")))
    # Peter & Paul cathedral with its golden needle (always at world x 160)
    px = 160
    pp = skia.Path()
    pp.addRect(skia.Rect(px - 90, -120, px + 90, 0))
    shape(c, pp, col("#f2c6a0"), ol=4)
    for k, (w, h) in enumerate(((60, 190), (44, 250), (30, 300))):
        tw = skia.Path()
        tw.addRect(skia.Rect(px - w / 2, -h, px + w / 2, -h + 70))
        shape(c, tw, col("#f2c6a0") if k < 2 else col("#e9b98e"), ol=4)
    sp = skia.Path()
    sp.moveTo(px - 12, -300)
    sp.lineTo(px, -560)
    sp.lineTo(px + 12, -300)
    sp.close()
    shape(c, sp, col("#f2c14e"), ol=4)
    c.drawLine(px, -560, px, -590, _paint(col("#f2c14e"), "stroke", 5))
    c.drawCircle(px, -594, 7, _paint(col("#f2c14e")))
    # St Isaac's golden dome (world x 980)
    ix = 980
    ib = skia.Path()
    ib.addRect(skia.Rect(ix - 150, -130, ix + 150, 0))
    shape(c, ib, col("#c9c3bd"), ol=4)
    dr = skia.Path()
    dr.addRect(skia.Rect(ix - 80, -210, ix + 80, -128))
    shape(c, dr, col("#d9d2ca"), ol=4)
    for k in range(-3, 4):
        c.drawLine(ix + k * 22, -205, ix + k * 22, -132, _paint(col("#a59d96"), "stroke", 4))
    dm = skia.Path()
    dm.addArc(skia.Rect(ix - 82, -300, ix + 82, -130), 180, 180)
    dm.close()
    shape(c, dm, col("#f0bd45"), ol=4)
    c.drawLine(ix - 40, -270, ix - 46, -215, _paint(col("#ffe29a"), "stroke", 6))
    ln = skia.Path()
    ln.addRect(skia.Rect(ix - 10, -330, ix + 10, -296))
    shape(c, ln, col("#f0bd45"), ol=3)
    for bx in (ix - 130, ix + 130):
        b = skia.Path()
        b.addArc(skia.Rect(bx - 22, -170, bx + 22, -126), 180, 180)
        b.close()
        shape(c, b, col("#f0bd45"), ol=3)
    c.restore()
    # haze
    hz = skia.Rect(x0, horizon - 620 * scale, x1, horizon + 2)
    grad_rect(c, hz, witha(haze_col, 0.0), witha(haze_col, haze))
    # quay line + far lamps
    c.drawRect(skia.Rect(x0, horizon - 4, x1, horizon + 10), _paint(col("#8e7f86")))
    for k in range(int((x1 - x0) / 90) + 2):
        lx = x0 - (x0 % 90) + k * 90
        c.drawLine(lx, horizon - 4, lx, horizon - 30, _paint(col("#3a3a48"), "stroke", 3))
        r = 4 + 10 * lights
        c.drawCircle(lx, horizon - 32, 4.5, _paint(col("#ffe3a6") if lights > 0.2 else col("#d8d8d0")))
        if lights > 0.05:
            sh = skia.GradientShader.MakeRadial(skia.Point(lx, horizon - 32), r * 3,
                                                [col("#ffcf7a", 0.5 * lights).toColor(), col("#ffcf7a", 0).toColor()])
            c.drawCircle(lx, horizon - 32, r * 3, skia.Paint(Shader=sh))


# ------------------------------------------------------------------ river
def draw_river(c, x0, x1, ytop, ybot, t, colors, rain=0.0, lights=0.0, flakes=0.0):
    grad_rect(c, skia.Rect(x0, ytop, x1, ybot), colors[2], colors[3])
    # flat wave dashes, bigger toward the viewer
    rows = 16
    for j in range(rows):
        f = j / rows
        y = ytop + 10 + (ybot - ytop - 20) * f ** 1.3
        ln = 30 + 110 * f
        gap = 90 + 160 * f
        spd = 12 + 30 * f
        off = (t * spd * (1 if j % 2 else -1) + hash01(j, 5) * gap) % gap
        a = 0.35 + 0.25 * f
        p = _paint(col("#e8f0f7", a), "stroke", 3 + 3 * f)
        x = math.floor((x0 - off) / gap) * gap + off - gap
        while x < x1 + gap:
            w = ln * (0.6 + 0.4 * math.sin(x * 0.01 + j + t * 0.8))
            c.drawLine(x, y, x + w, y, p)
            x += gap
    # reflections of the far lamps
    if lights > 0.05:
        for k in range(int((x1 - x0) / 90) + 2):
            lx = x0 - (x0 % 90) + k * 90
            for j in range(5):
                yy = ytop + 12 + j * 16
                ww = 10 + 4 * math.sin(t * 3 + k + j)
                c.drawLine(lx - ww, yy, lx + ww, yy, _paint(col("#ffd98a", 0.6 * lights * (1 - j / 5)), "stroke", 4))
    if rain > 0.01:
        n = 160
        for k in range(n):
            period = 0.8
            ph = hash01(k, 7) * period
            cyc = int((t + ph) / period) + 1000
            age = ((t + ph) % period) / period
            px = -1500 + hash01(k, cyc) * 4000
            if px < x0 - 60 or px > x1 + 60:
                continue
            dep = hash01(k, cyc, 3)
            py = ytop + 10 + (ybot - ytop - 20) * dep
            r = (4 + 26 * age) * (0.5 + dep)
            c.drawOval(skia.Rect(px - r, py - r * 0.3, px + r, py + r * 0.3), _paint(col("#ffffff", rain * 0.6 * (1 - age)), "stroke", 2.5))


# ------------------------------------------------------------------ embankment
GRANITE = col("#b89f9c")
GRANITE_TOP = col("#d6c1bd")
GRANITE_DK = col("#8c7572")
PAVE = col("#9a9497")
PAVE_DK = col("#7f797d")


def draw_parapet(c, x0, x1, ytop, h=90, mood_k=1.0):
    r = skia.Rect(x0, ytop, x1, ytop + h)
    c.drawRect(r, _paint(GRANITE))
    c.drawRect(skia.Rect(x0, ytop - 16, x1, ytop + 6), _paint(GRANITE_TOP))
    c.drawLine(x0, ytop - 16, x1, ytop - 16, _paint(OL, "stroke", 5))
    c.drawLine(x0, ytop + 6, x1, ytop + 6, _paint(OL, "stroke", 4))
    c.drawLine(x0, ytop + h, x1, ytop + h, _paint(OL, "stroke", 5))
    x = x0 - (x0 % 240)
    while x < x1:
        c.drawLine(x, ytop + 6, x, ytop + h, _paint(GRANITE_DK, "stroke", 4))
        c.drawLine(x + 120, ytop + 6 + h / 2, x + 120, ytop + h, _paint(GRANITE_DK, "stroke", 4))
        x += 240
    c.drawLine(x0, ytop + 6 + h / 2, x1, ytop + 6 + h / 2, _paint(GRANITE_DK, "stroke", 3))


def draw_pavement(c, x0, x1, ytop, ybot, horizon_x=540, wet=0.5, snow=0.0, lights=0.0, lamp_xs=()):
    grad_rect(c, skia.Rect(x0, ytop, x1, ybot), PAVE, PAVE_DK)
    jp = _paint(col("#6c666b"), "stroke", 3)
    y = ytop + 40
    step = 50
    while y < ybot:
        c.drawLine(x0, y, x1, y, jp)
        step *= 1.25
        y += step
    for k in range(-20, 21):
        xb = horizon_x + k * 260
        c.drawLine(horizon_x + k * 60, ytop, xb, ybot, jp)
    # wet sheen + lamp reflections
    if wet > 0:
        grad_rect(c, skia.Rect(x0, ytop, x1, ytop + 220), col("#dfe7ee", 0.25 * wet), col("#dfe7ee", 0.0))
    for lx in lamp_xs:
        if lights > 0.05:
            sh = skia.GradientShader.MakeLinear([skia.Point(0, ytop), skia.Point(0, ytop + 500)],
                                                [col("#ffcf7a", 0.45 * lights * max(wet, 0.4)).toColor(), col("#ffcf7a", 0).toColor()])
            c.drawRoundRect(skia.Rect(lx - 40, ytop, lx + 40, ytop + 500), 40, 40, skia.Paint(Shader=sh, AntiAlias=True))
    if snow > 0.01:
        # thin snow dusting that never quite settles: little white specks
        for k in range(int(700 * snow)):
            sx = -2000 + hash01(k, 41) * 5000
            if sx < x0 or sx > x1:
                continue
            sy = ytop + hash01(k, 42) ** 0.7 * (ybot - ytop)
            c.drawCircle(sx, sy, 2 + 3 * hash01(k, 43), _paint(col("#ffffff", 0.7)))


def draw_lamp(c, x, base_y, lights, scale=1.0):
    c.save()
    c.translate(x, base_y)
    c.scale(scale, scale)
    iron = col("#2f2f3a")
    post = skia.Path()
    post.moveTo(-22, 0)
    post.lineTo(-14, -60)
    post.lineTo(-8, -70)
    post.lineTo(-7, -330)
    post.lineTo(7, -330)
    post.lineTo(8, -70)
    post.lineTo(14, -60)
    post.lineTo(22, 0)
    post.close()
    shape(c, post, iron, ol=4)
    c.drawRect(skia.Rect(-12, -200, 12, -188), _paint(iron))
    # two arms with lanterns
    arms = skia.Path()
    arms.moveTo(0, -330)
    arms.quadTo(-50, -360, -70, -330)
    arms.moveTo(0, -330)
    arms.quadTo(50, -360, 70, -330)
    c.drawPath(arms, _paint(iron, "stroke", 7))
    for sx in (-70, 70):
        if lights > 0.02:
            sh = skia.GradientShader.MakeRadial(skia.Point(sx, -305), 150,
                                                [col("#ffd27a", 0.55 * lights).toColor(), col("#ffd27a", 0.18 * lights).toColor(),
                                                 col("#ffd27a", 0).toColor()], [0, 0.35, 1])
            c.drawCircle(sx, -305, 150, skia.Paint(Shader=sh))
        lan = skia.Path()
        lan.moveTo(sx - 18, -330)
        lan.lineTo(sx + 18, -330)
        lan.lineTo(sx + 13, -285)
        lan.lineTo(sx - 13, -285)
        lan.close()
        shape(c, lan, mixc(col("#e8e2cf"), col("#ffe9a8"), lights), ol=4)
        capp = skia.Path()
        capp.moveTo(sx - 24, -330)
        capp.lineTo(sx, -350)
        capp.lineTo(sx + 24, -330)
        capp.close()
        shape(c, capp, iron, ol=3)
    c.drawCircle(0, -372, 9, _paint(iron))
    c.restore()


def draw_embankment_world(c, x0, x1, t, mood_cols, horizon=620, river_bot=960, parapet_y=975, ground_bot=2600,
                          lights=0.0, rain=0.0, snow=0.0, wet=0.5, night=0.0, cloud_speed=6.0, sky_top=-1400,
                          lamp_xs=(-160, 840, 1840), bank_scale=1.0, cam_x=540.0, bank_lights=None):
    """Far layers move slower than the camera (parallax): sky 0.9, far bank 0.55, river 0.25."""
    def layer(f, fn):
        c.save()
        c.translate((cam_x - 540) * f, 0)
        fn(x0 - (cam_x - 540) * f, x1 - (cam_x - 540) * f)
        c.restore()
    bl = max(lights, night) if bank_lights is None else bank_lights
    layer(0.9, lambda a, b: draw_sky(c, a, b, sky_top, horizon + 2, t, mood_cols, cloud_speed=cloud_speed, night=night))
    layer(0.55, lambda a, b: draw_far_bank(c, a, b, horizon, t, mood_cols[1], haze=mood_cols[4], lights=bl, scale=bank_scale))
    layer(0.25, lambda a, b: draw_river(c, a, b, horizon + 8, river_bot + 20, t, mood_cols, rain=rain, lights=bl))
    draw_pavement(c, x0, x1, parapet_y + 90, ground_bot, wet=wet, snow=snow, lights=lights, lamp_xs=lamp_xs)
    draw_parapet(c, x0, x1, parapet_y)


def draw_lamps(c, lamp_xs, base_y, lights):
    for lx in lamp_xs:
        draw_lamp(c, lx, base_y, lights)


# ------------------------------------------------------------------ the room (prayer time-lapse)
def draw_room(c, t, day_phase, cal_page, rain=1.0):
    """day_phase: 0..1 cycles day->night->day; cal_page: number shown on the calendar (float)."""
    W, H = 1080, 1920
    grad_rect(c, skia.Rect(0, 0, W, H), col("#f4e3c8"), col("#e8cfae"))
    for k in range(0, W, 90):
        c.drawLine(k, 0, k, H, _paint(col("#ecd6b6"), "stroke", 18))
    # window
    wx0, wy0, wx1, wy1 = 120, 260, 960, 1080
    night = 0.5 - 0.5 * math.cos(2 * math.pi * day_phase)
    skyc = (mixc(col("#9fb4c9"), col("#1d2446"), night), mixc(col("#d8dee4"), col("#3d4370"), night))
    c.save()
    c.clipRect(skia.Rect(wx0, wy0, wx1, wy1))
    grad_rect(c, skia.Rect(wx0, wy0, wx1, wy1), skyc[0], skyc[1])
    # sun / moon crossing
    ang = 2 * math.pi * day_phase
    cx, cy_ = 540 + 380 * math.sin(ang), 760 - 300 * math.cos(ang)
    if night < 0.5:
        c.drawCircle(540 - 380 * math.sin(ang), 700 + 300 * math.cos(ang), 46, _paint(col("#fff2b8", 0.8 * (1 - night * 2))))
    else:
        c.drawCircle(540 + 380 * math.sin(ang + math.pi), 700 + 300 * math.cos(ang + math.pi), 40, _paint(col("#f4f1dc", (night - 0.5) * 2)))
    for i in range(5):
        cloud(c, wx0 + ((i * 260 + t * 160) % 1100) - 120, wy0 + 120 + 80 * (i % 3), 70, col("#ffffff", 0.35 - 0.2 * night))
    # rooftops outside
    rr = skia.Path()
    rr.moveTo(wx0, wy1)
    for k in range(9):
        x = wx0 + k * 110
        hh = 120 + 60 * hash01(k, 3)
        rr.lineTo(x, wy1 - hh)
        rr.lineTo(x + 110, wy1 - hh)
    rr.lineTo(wx1, wy1)
    rr.close()
    c.drawPath(rr, _paint(mixc(col("#7d8aa3"), col("#2a3052"), night)))
    for k in range(18):
        x = wx0 + 20 + k * 47
        y = wy1 - 60 - 40 * hash01(k, 8)
        if hash01(k, int(t * 2)) < 0.3 + 0.6 * night:
            c.drawRect(skia.Rect(x, y, x + 14, y + 18), _paint(col("#ffd98a", 0.4 + 0.6 * night)))
    # rain on the glass
    for k in range(70):
        sp = 900 + 500 * hash01(k, 2)
        y = (hash01(k, 1) * 900 + t * sp) % 900 + wy0 - 40
        x = wx0 + hash01(k, 3) * (wx1 - wx0)
        c.drawLine(x, y, x - 6, y + 40, _paint(col("#e6eef5", 0.55 * rain), "stroke", 3))
    for k in range(40):
        x = wx0 + hash01(k, 21) * (wx1 - wx0)
        y = wy0 + ((hash01(k, 22) * 820 + t * 40 * hash01(k, 23)) % 820)
        c.drawCircle(x, y, 5 + 4 * hash01(k, 24), _paint(col("#eef5fb", 0.5 * rain)))
    c.restore()
    frame = skia.Path()
    frame.addRect(skia.Rect(wx0 - 30, wy0 - 30, wx1 + 30, wy1 + 30))
    frame.addRect(skia.Rect(wx0, wy0, wx1, wy1))
    frame.setFillType(skia.PathFillType.kEvenOdd)
    shape(c, frame, col("#fbf7f0"), ol=5)
    c.drawRect(skia.Rect(533, wy0, 547, wy1), _paint(col("#fbf7f0")))
    c.drawRect(skia.Rect(wx0, 640, wx1, 654), _paint(col("#fbf7f0")))
    c.drawRect(skia.Rect(533, wy0, 547, wy1), _paint(OL, "stroke", 3))
    c.drawRect(skia.Rect(wx0, 640, wx1, 654), _paint(OL, "stroke", 3))
    # sill
    sill = skia.Path()
    sill.addRoundRect(skia.Rect(wx0 - 60, wy1 + 20, wx1 + 60, wy1 + 70), 12, 12)
    shape(c, sill, col("#fbf7f0"), ol=5)
    # curtains
    for side in (-1, 1):
        x = 540 + side * 470
        cu = skia.Path()
        cu.moveTo(x - 90 * side, 170)
        cu.cubicTo(x - 40 * side, 600, x - 100 * side, 1000, x - 30 * side, 1250)
        cu.lineTo(x + 140 * side, 1250)
        cu.lineTo(x + 140 * side, 170)
        cu.close()
        shape(c, cu, col("#e98c7f"), ol=5)
    c.drawRect(skia.Rect(40, 150, 1040, 175), _paint(col("#8a5a44")))
    # calendar on the wall (left)
    cal = skia.Path()
    c.save()
    c.translate(70, 0)
    cal.addRoundRect(skia.Rect(-10, 1180, 170, 1400), 10, 10)
    shape(c, cal, col("#ffffff"), ol=5)
    c.drawRect(skia.Rect(-10, 1180, 170, 1230), _paint(col("#de4a3e")))
    day = int(cal_page)
    flip = cal_page - day
    from fx import text_center
    text_center(c, "11月", 80, 1216, 30, col("#ffffff"))
    text_center(c, str(day), 80, 1345, 96, col("#3a2c3a"))
    if flip > 0.6:
        k = (flip - 0.6) / 0.4
        pg = skia.Path()
        pg.moveTo(-10, 1232)
        pg.lineTo(170, 1232)
        pg.lineTo(170 - 40 * k, 1232 + 168 * (1 - k))
        pg.lineTo(-10 + 60 * k, 1232 + 168 * (1 - k) + 30 * k)
        pg.close()
        shape(c, pg, col("#f3f3f3"), ol=3)
    c.restore()
    # warm lamp glow at night
    if night > 0.05:
        sh = skia.GradientShader.MakeRadial(skia.Point(900, 1500), 700,
                                            [col("#ffc56e", 0.35 * night).toColor(), col("#ffc56e", 0).toColor()])
        c.drawRect(skia.Rect(0, 0, W, H), skia.Paint(Shader=sh))
    return night


def draw_room_front(c, t, night):
    """Desk + lamp + mug in front of the girl."""
    desk = skia.Path()
    desk.addRect(skia.Rect(-20, 1560, 1100, 2000))
    shape(c, desk, col("#a8714f"), ol=5)
    c.drawRect(skia.Rect(-20, 1560, 1100, 1590), _paint(col("#c48a63")))
    # lamp
    lp = skia.Path()
    lp.moveTo(820, 1560)
    lp.lineTo(860, 1380)
    c.drawPath(lp, _paint(OL, "stroke", 12))
    shade = skia.Path()
    shade.moveTo(790, 1400)
    shade.lineTo(930, 1400)
    shade.lineTo(890, 1310)
    shade.lineTo(830, 1310)
    shade.close()
    shape(c, shade, col("#f6d77a"), ol=5)
    if night > 0.05:
        sh = skia.GradientShader.MakeRadial(skia.Point(860, 1420), 300,
                                            [col("#ffe2a0", 0.55 * night).toColor(), col("#ffe2a0", 0).toColor()])
        c.drawCircle(860, 1420, 300, skia.Paint(Shader=sh))
    # mug with steam
    mug = skia.Path()
    mug.addRoundRect(skia.Rect(160, 1470, 260, 1570), 14, 14)
    shape(c, mug, col("#7fb5d6"), ol=5)
    c.drawCircle(275, 1515, 24, _paint(OL, "stroke", 7))
    for k in range(3):
        ph = (t * 0.8 + k / 3) % 1
        y = 1450 - ph * 160
        x = 210 + 18 * math.sin(ph * 8 + k)
        c.drawCircle(x, y, 14 + 10 * ph, _paint(col("#ffffff", 0.5 * (1 - ph))))


# ------------------------------------------------------------------ water close-up
def draw_water_close(c, t, colors, light=1.0):
    W, H = 1080, 1920
    H2 = H + 400
    grad_rect(c, skia.Rect(0, 0, W, H2), mixc(colors[2], col("#9aa7b4"), 0.3), mixc(colors[3], col("#2c3a4e"), 0.4))
    # big flat wave bands of "lead grey" light
    for j in range(26):
        f = j / 22
        y = f * H
        amp = 10 + 22 * f
        p = skia.Path()
        p.moveTo(-20, y)
        for x in range(-20, W + 40, 40):
            p.lineTo(x, y + amp * math.sin(x * 0.012 + t * (0.9 + 0.4 * f) + j * 1.7))
        a = 0.10 + 0.18 * (0.5 + 0.5 * math.sin(t * 0.7 + j))
        c.drawPath(p, _paint(col("#dfe6ee", a * light), "stroke", 6 + 10 * f))
    for j in range(30):
        x = hash01(j, 4) * W
        y = (hash01(j, 5) * H + t * 30) % H
        ln = 40 + 90 * hash01(j, 6)
        c.drawLine(x, y, x + ln, y, _paint(col("#f3f6fa", 0.35 * light), "stroke", 5))


# ------------------------------------------------------------------ ground close-up
_GROUND = {}


def draw_ground_close(c, t, drift=0.0):
    W, H = 1080, 1920
    grad_rect(c, skia.Rect(0, 0, W, H), col("#8e878b"), col("#6f696e"))
    off = drift
    for k in range(-1, 6):
        y = k * 420 - (off % 420)
        c.drawLine(0, y, W, y, _paint(col("#5c565b"), "stroke", 6))
        for j in range(4):
            x = j * 380 + (190 if k % 2 else 0) - 100
            c.drawLine(x, y, x, y + 420, _paint(col("#5c565b"), "stroke", 6))
    # speckles in the granite
    for k in range(260):
        x = hash01(k, 1) * W
        y = (hash01(k, 2) * (H + 420) - off) % (H + 420) - 200
        c.drawCircle(x, y, 2 + 3 * hash01(k, 3), _paint(col("#b5adb1", 0.6) if k % 3 else col("#4f4a4f", 0.6)))
