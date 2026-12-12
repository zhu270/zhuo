"""The embankment of the Neva: sky, far shore, river, parapet, lamps, pavement, figures."""
import math

import numpy as np
import skia

import timeline as TL
from common import (H, W, clamp, col, fft_noise, fill, glow, hash01, image_shader, lerp, linear, mat, mixc, radial,
                    rgba_image, scalec, smooth, stroke, witha, window)
from figures import draw_babushka, draw_girl, girl_breath

HORIZON = 820.0
WATER_NEAR = 1262.0
PARAPET_TOP = 1250.0
PARAPET_BOT = 1345.0
LAMPS = [-260.0, 610.0, 1480.0]
LAMP_TOP = 968.0
GIRL_X, GIRL_YB, GIRL_U = 400.0, 1500.0, 330.0
BAB_YB, BAB_U = 1585.0, 370.0
XMIN, XMAX = -1400.0, 2500.0

SKY_TOP = col("#1d2530")
SKY_MID = col("#3b4654")
SKY_HOR = col("#6f7985")
LAMP = col("#ffb468")

_cache = {}


def _textures():
    if _cache:
        return _cache
    # clouds: big soft structures, tileable
    n = fft_noise(512, 1024, beta=3.2, seed=11, sx=1.0, sy=0.45)
    a = np.clip((n - 0.45) * 2.2, 0, 1) ** 1.3
    _cache["cloud"] = rgba_image((0.78, 0.81, 0.85), a * 0.55)
    n2 = fft_noise(512, 1024, beta=2.8, seed=12, sx=1.0, sy=0.5)
    _cache["cloud_dark"] = rgba_image((0.10, 0.12, 0.15), np.clip((n2 - 0.5) * 2.5, 0, 1) * 0.6)
    # water glints: strongly anisotropic noise -> thin horizontal highlights
    wn = fft_noise(512, 512, beta=2.2, seed=21, sx=0.12, sy=1.0)
    g = np.clip((wn - 0.6) * 4.5, 0, 1) ** 1.6
    _cache["glint"] = rgba_image((0.80, 0.84, 0.88), g)
    wd = np.clip((0.42 - wn) * 3.0, 0, 1)
    _cache["wdark"] = rgba_image((0.05, 0.06, 0.08), wd * 0.8)
    # pavement speckle
    sp = fft_noise(512, 512, beta=0.6, seed=31)
    sp2 = fft_noise(512, 512, beta=2.6, seed=32)
    _cache["speck"] = rgba_image((0.6, 0.62, 0.66), np.clip((sp - 0.55) * 3, 0, 1) * 0.10 + sp2 * 0.05)
    # far shore geometry
    _cache["shore"] = _build_shore()
    return _cache


def _build_shore():
    rng = np.random.default_rng(5)
    bld = skia.Path()
    windows = []
    x = XMIN
    while x < XMAX:
        w = rng.uniform(40, 150)
        h = rng.uniform(26, 58)
        if -20 < x < 520:  # fortress wall area: low
            h = rng.uniform(14, 22)
        bld.addRect(skia.Rect(x, HORIZON - h, x + w + 1, HORIZON + 2))
        if rng.random() < 0.25 and not (-20 < x < 520):
            # pitched roof / small turret
            r = skia.Path()
            r.moveTo(x + w * 0.3, HORIZON - h)
            r.lineTo(x + w * 0.5, HORIZON - h - rng.uniform(8, 20))
            r.lineTo(x + w * 0.7, HORIZON - h)
            r.close()
            bld.addPath(r)
        if not (-20 < x < 520):
            for _ in range(int(w / 22)):
                wx = x + rng.uniform(4, w - 6)
                wy = HORIZON - rng.uniform(6, h - 6)
                windows.append((wx, wy, rng.random()))
        x += w * rng.uniform(0.85, 1.0)
    # Peter & Paul cathedral: nave + tiered bell tower + needle spire
    bld.addRect(skia.Rect(100, HORIZON - 68, 222, HORIZON))
    bld.addRect(skia.Rect(132, HORIZON - 112, 176, HORIZON))
    bld.addRect(skia.Rect(139, HORIZON - 150, 169, HORIZON))
    bld.addRect(skia.Rect(145, HORIZON - 182, 163, HORIZON))
    dome = skia.Path()
    dome.addOval(skia.Rect(143, HORIZON - 200, 165, HORIZON - 172))
    bld.addPath(dome)
    spire = skia.Path()
    spire.moveTo(149.5, HORIZON - 190)
    spire.lineTo(154, HORIZON - 418)
    spire.lineTo(158.5, HORIZON - 190)
    spire.close()
    spire.addRect(skia.Rect(151, HORIZON - 428, 157, HORIZON - 425))
    spire.addRect(skia.Rect(153.3, HORIZON - 436, 154.7, HORIZON - 410))
    # St Isaac's: block, colonnade drum, dome, lantern, belfries
    bld.addRect(skia.Rect(870, HORIZON - 72, 1050, HORIZON))
    bld.addRect(skia.Rect(908, HORIZON - 120, 1012, HORIZON))
    dm = skia.Path()
    dm.addArc(skia.Rect(902, HORIZON - 196, 1018, HORIZON - 70), 180, 180)
    dm.close()
    bld.addPath(dm)
    bld.addRect(skia.Rect(952, HORIZON - 160, 968, HORIZON - 120))
    bld.addRect(skia.Rect(956.5, HORIZON - 172, 963.5, HORIZON - 150))
    bld.addRect(skia.Rect(959.3, HORIZON - 184, 960.7, HORIZON - 168))
    for bx in (876, 1032):
        b = skia.Path()
        b.addOval(skia.Rect(bx - 9, HORIZON - 96, bx + 9, HORIZON - 70))
        bld.addPath(b)
    # Admiralty with its needle
    bld.addRect(skia.Rect(1180, HORIZON - 46, 1500, HORIZON))
    bld.addRect(skia.Rect(1312, HORIZON - 100, 1368, HORIZON))
    bld.addRect(skia.Rect(1322, HORIZON - 132, 1358, HORIZON))
    spire.moveTo(1336, HORIZON - 132)
    spire.lineTo(1340, HORIZON - 300)
    spire.lineTo(1344, HORIZON - 132)
    spire.close()
    lights = [(lx, rng.random()) for lx in np.arange(XMIN, XMAX, 46.0) + rng.uniform(-8, 8, int((XMAX - XMIN) / 46) + 1)[:len(np.arange(XMIN, XMAX, 46.0))]]
    return dict(bld=bld, spire=spire, windows=windows, lights=lights)


def _sky(c, t, d):
    top = scalec(SKY_TOP, lerp(0.55, 1.0, d))
    mid = scalec(SKY_MID, lerp(0.45, 1.0, d))
    hor = scalec(SKY_HOR, lerp(0.5, 1.0, d))
    c.drawRect(skia.Rect(XMIN, -1600, XMAX, HORIZON + 4),
               fill(col("#000000"), shader=linear(0, -400, 0, HORIZON, [top, mid, hor], [0, 0.6, 1])))
    tex = _textures()
    off = TL.cloud_dist(t)
    c.drawRect(skia.Rect(XMIN, -1600, XMAX, HORIZON),
               fill(col("#000000", lerp(0.5, 0.85, d)), shader=image_shader(tex["cloud"], mat(-off, -150, 2.4, 1.5))))
    c.drawRect(skia.Rect(XMIN, -1600, XMAX, HORIZON),
               fill(col("#000000", 0.9), shader=image_shader(tex["cloud_dark"], mat(-off * 1.6 + 300, -60, 2.0, 1.4))))
    # haze toward the horizon
    c.drawRect(skia.Rect(XMIN, HORIZON - 260, XMAX, HORIZON + 2),
               fill(col("#000000"), shader=linear(0, HORIZON - 260, 0, HORIZON, [witha(hor, 0), witha(hor, 0.55)])))


def _far_shore(c, t, d, lamp_k):
    sh = _textures()["shore"]
    sil = mixc(col("#323b46"), col("#161b22"), 1 - d)
    c.drawPath(sh["bld"], fill(sil))
    c.drawPath(sh["spire"], fill(mixc(col("#7c6f4f"), col("#3a3426"), 1 - d)))
    glow(c, 154, HORIZON - 300, 60, col("#c9a96a"), 0.05 * d)
    # haze over the far shore
    hor = scalec(SKY_HOR, lerp(0.5, 1.0, d))
    c.drawRect(skia.Rect(XMIN, HORIZON - 120, XMAX, HORIZON + 2),
               fill(col("#000000"), shader=linear(0, HORIZON - 120, 0, HORIZON, [witha(hor, 0.0), witha(hor, 0.45)])))
    # windows
    night = 1 - d
    wp = fill(col("#ffc98a", 0.85))
    for wx, wy, r in sh["windows"]:
        on = r < 0.18 + 0.5 * night
        if TL.timelapse(t) > 0.05:
            on = hash01(int(r * 1e6), int(t * 3)) < 0.18 + 0.6 * night
        if on:
            c.drawRect(skia.Rect(wx, wy, wx + 3, wy + 4), wp)
    # far embankment lights + reflections
    lp = fill(col("#ffd39a", 0.9))
    for lx, r in sh["lights"]:
        c.drawCircle(lx, HORIZON - 3, 1.8, lp)
        glow(c, lx, HORIZON - 3, 16, LAMP, 0.22 * lamp_k)


def _river(c, t, d, rain, snowm, lamp_k):
    tex = _textures()
    hor = scalec(SKY_HOR, lerp(0.5, 1.0, d))
    near = scalec(col("#20262d"), lerp(0.6, 1.0, d))
    c.drawRect(skia.Rect(XMIN, HORIZON, XMAX, WATER_NEAR + 10),
               fill(col("#000000"), shader=linear(0, HORIZON, 0, WATER_NEAR,
                                                  [scalec(hor, 0.86), scalec(mixc(hor, near, 0.5), 0.9), near], [0, 0.35, 1])))
    # mirrored far shore
    c.save()
    c.translate(0, 2 * HORIZON)
    c.scale(1, -1)
    sil = mixc(col("#2b333d"), col("#12161c"), 1 - d)
    c.drawPath(_textures()["shore"]["bld"], fill(witha(sil, 0.55), blur=2.5))
    c.restore()
    # perspective bands of glints and darker troughs
    bands = 9
    for i in range(bands):
        y0 = HORIZON + (WATER_NEAR - HORIZON) * (i / bands) ** 1.6
        y1 = HORIZON + (WATER_NEAR - HORIZON) * ((i + 1) / bands) ** 1.6
        s = lerp(0.35, 2.2, (i + 0.5) / bands)
        drift = t * (6 + 14 * s)
        m1 = mat(-drift * 0.6, y0 - t * 9 * s, s * 2.2, s * 0.55)
        m2 = mat(drift * 0.45 + 200, y0 + 40 - t * 6 * s, s * 1.8, s * 0.5)
        a = lerp(0.55, 0.85, i / bands) * lerp(0.5, 1.0, d)
        r = skia.Rect(XMIN, y0, XMAX, y1 + 1)
        c.drawRect(r, fill(col("#000000", 0.55), shader=image_shader(tex["wdark"], m2)))
        c.drawRect(r, fill(col("#000000", a), shader=image_shader(tex["glint"], m1), blend=skia.BlendMode.kScreen))
    # reflections of far lights: wobbling dashes
    sh = _textures()["shore"]
    for k, (lx, r) in enumerate(sh["lights"]):
        for j in range(9):
            yy = HORIZON + 4 + j * 9 + j * j * 0.9
            wob = 3.5 * math.sin(t * 2.1 + j * 1.3 + k)
            ln = 2.0 + j * 0.8
            a = 0.5 * lamp_k * (1 - j / 9) * (0.6 + 0.4 * math.sin(t * 3 + j + k * 2))
            c.drawLine(lx + wob - ln, yy, lx + wob + ln, yy, stroke(col("#ffc27f", a), 1.6))
    # rain ripples on the water
    if rain > 0.01:
        n = 70
        idx = np.arange(n)
        period = 0.9
        ph = hash01(idx, 7) * period
        cyc = np.floor((t + ph) / period).astype(np.int64) + 1000
        age = ((t + ph) % period) / period
        px = XMIN + 500 + hash01(idx, cyc) * 2400
        dep = hash01(idx, cyc, 3)
        py = HORIZON + 10 + (WATER_NEAR - HORIZON - 15) * dep ** 1.4
        for k in range(n):
            sc = 0.4 + 1.6 * dep[k] ** 1.4
            rr = (3 + 22 * age[k]) * sc
            a = rain * 0.35 * (1 - age[k]) ** 1.5
            c.drawOval(skia.Rect(px[k] - rr, py[k] - rr * 0.22, px[k] + rr, py[k] + rr * 0.22), stroke(col("#c9d2dc", a), 1.2))


def _parapet_and_pavement(c, t, d, lamp_k, wet):
    tex = _textures()
    k = lerp(0.6, 1.0, d)
    # parapet
    c.drawRect(skia.Rect(XMIN, PARAPET_TOP, XMAX, PARAPET_BOT),
               fill(col("#000000"), shader=linear(0, PARAPET_TOP, 0, PARAPET_BOT,
                                                  [scalec(col("#3b4048"), k), scalec(col("#24282e"), k)])))
    c.drawRect(skia.Rect(XMIN, PARAPET_TOP, XMAX, PARAPET_BOT), fill(col("#000000", 0.6), shader=image_shader(tex["speck"], mat(0, 0, 0.8, 0.8))))
    c.drawRect(skia.Rect(XMIN, PARAPET_TOP - 4, XMAX, PARAPET_TOP + 9), fill(scalec(col("#5c636d"), k)))
    c.drawRect(skia.Rect(XMIN, PARAPET_TOP - 4, XMAX, PARAPET_TOP - 1), fill(scalec(col("#8a929c"), k, 0.6)))
    for sx in np.arange(XMIN + 80, XMAX, 280.0):
        c.drawLine(sx, PARAPET_TOP + 9, sx, PARAPET_BOT, stroke(col("#15181c", 0.7), 2))
    # pavement
    c.drawRect(skia.Rect(XMIN, PARAPET_BOT, XMAX, 2600),
               fill(col("#000000"), shader=linear(0, PARAPET_BOT, 0, 1950,
                                                  [scalec(col("#2c3137"), k), scalec(col("#1a1d21"), k)])))
    c.drawRect(skia.Rect(XMIN, PARAPET_BOT, XMAX, 2600), fill(col("#000000", 0.8), shader=image_shader(tex["speck"], mat(0, 0, 1.3, 0.5))))
    # wet sheen: sky reflection near the wall
    c.drawRect(skia.Rect(XMIN, PARAPET_BOT, XMAX, PARAPET_BOT + 140),
               fill(col("#000000"), shader=linear(0, PARAPET_BOT, 0, PARAPET_BOT + 140,
                                                  [col("#6f7985", 0.20 * wet * k), col("#6f7985", 0.0)])))
    # slab joints in perspective
    vp = (540.0, HORIZON)
    jp = stroke(col("#0e1012", 0.45), 1.4)
    for yy in (1395, 1462, 1555, 1680, 1850, 2080):
        c.drawLine(XMIN, yy, XMAX, yy, jp)
    for xx in np.arange(-1400, 2600, 210.0):
        y0 = PARAPET_BOT
        x0 = vp[0] + (xx - vp[0]) * (y0 - vp[1]) / (2000 - vp[1])
        c.drawLine(x0, y0, xx, 2000, jp)


def _lamp(c, x, lamp_k, rain):
    post = col("#121417")
    p = fill(post)
    base = PARAPET_TOP
    c.drawRect(skia.Rect(x - 13, base - 46, x + 13, base), p)
    c.drawRect(skia.Rect(x - 9, base - 58, x + 9, base - 46), p)
    c.drawRect(skia.Rect(x - 5, LAMP_TOP + 40, x + 5, base - 58), p)
    c.drawRect(skia.Rect(x - 9, base - 150, x + 9, base - 140), p)
    c.drawRect(skia.Rect(x - 8, LAMP_TOP + 40, x + 8, LAMP_TOP + 48), p)
    # lantern
    lan = skia.Path()
    lan.moveTo(x - 14, LAMP_TOP + 4)
    lan.lineTo(x + 14, LAMP_TOP + 4)
    lan.lineTo(x + 10, LAMP_TOP + 40)
    lan.lineTo(x - 10, LAMP_TOP + 40)
    lan.close()
    c.drawPath(lan, fill(mixc(col("#3a3026"), col("#ffd9a0"), lamp_k)))
    cap = skia.Path()
    cap.moveTo(x - 20, LAMP_TOP + 5)
    cap.lineTo(x, LAMP_TOP - 14)
    cap.lineTo(x + 20, LAMP_TOP + 5)
    cap.close()
    c.drawPath(cap, p)
    c.drawCircle(x, LAMP_TOP - 17, 4, p)
    c.drawLine(x - 12, LAMP_TOP + 4, x - 9, LAMP_TOP + 40, stroke(post, 2))
    c.drawLine(x + 12, LAMP_TOP + 4, x + 9, LAMP_TOP + 40, stroke(post, 2))


def _lamp_glow(c, x, lamp_k, rain):
    cy = LAMP_TOP + 22
    glow(c, x, cy, 60, col("#ffe2b8"), 0.55 * lamp_k)
    glow(c, x, cy, 230 + 90 * rain, LAMP, (0.16 + 0.08 * rain) * lamp_k)
    glow(c, x, cy, 520, LAMP, 0.05 * lamp_k)


def _pavement_reflections(c, t, lamp_k, wet):
    for x in LAMPS:
        sh = radial(x, PARAPET_BOT + 60, 380, [col("#ffb468", 0.20 * lamp_k * wet), col("#ffb468", 0.0)])
        c.drawOval(skia.Rect(x - 70, PARAPET_BOT, x + 70, PARAPET_BOT + 520),
                   fill(col("#000000"), shader=linear(0, PARAPET_BOT, 0, PARAPET_BOT + 520,
                                                      [col("#ffb468", 0.28 * lamp_k * wet), col("#ffb468", 0.0)]),
                        blend=skia.BlendMode.kPlus, blur=22))
        c.drawRect(skia.Rect(x - 380, PARAPET_BOT, x + 380, PARAPET_BOT + 380), fill(col("#000000"), shader=sh, blend=skia.BlendMode.kPlus))


# ------------------------------------------------------------ swirling flakes near the girl
_SW_N = 120
_sw_idx = np.arange(_SW_N)
_sw_r = 0.22 + 0.6 * hash01(_sw_idx, 1)
_sw_v = 0.05 + 1.15 * hash01(_sw_idx, 2)
_sw_k = 0.6 + 0.7 * hash01(_sw_idx, 3)
_sw_p = hash01(_sw_idx, 4) * 2 * math.pi
_sw_s = 1.5 + 3.5 * hash01(_sw_idx, 5)


def _swirl(c, t, amount, front):
    if amount < 0.01:
        return
    th = TL.spin_angle(t)
    ang = th * _sw_k + _sw_p
    depth = np.cos(ang)
    xs = GIRL_X + _sw_r * np.sin(ang) * GIRL_U
    ys = GIRL_YB - ((_sw_v + 0.06 * t * _sw_k) % 1.25) * GIRL_U + 0.03 * GIRL_U * np.sin(ang * 2)
    sel = depth >= 0 if front else depth < 0
    p = fill(col("#f3f6fa", 0.85 * amount), blur=0.6)
    for i in np.nonzero(sel)[0]:
        c.drawCircle(float(xs[i]), float(ys[i]), float(_sw_s[i] * (0.8 + 0.3 * depth[i])), p)


# ------------------------------------------------------------ main entry
def draw_world(c, t):
    d = TL.daylight(t)
    rain = TL.precip(t) * (1 - TL.morph(t))
    snowm = TL.morph(t)
    lamp_k = 0.55 + 0.45 * (1 - d)
    wet = 1.0
    fx, fy, z = TL.camera(t)
    c.save()
    c.translate(540, 1250)
    c.scale(z, z)
    c.translate(-fx, -fy)

    _sky(c, t, d)
    _far_shore(c, t, d, lamp_k)
    _river(c, t, d, rain, snowm, lamp_k)
    _parapet_and_pavement(c, t, d, lamp_k, wet)
    _pavement_reflections(c, t, lamp_k, wet)

    st = TL.girl_state(t)
    swirl_amt = st["flare"] * (1.0 if t < 60 else 0.8)
    # girl reflection in the wet pavement
    c.saveLayer(skia.Rect(GIRL_X - 400, GIRL_YB - 20, GIRL_X + 400, GIRL_YB + 420),
                skia.Paint(Alphaf=0.16, ImageFilter=skia.ImageFilters.Blur(5, 5)))
    c.translate(0, GIRL_YB)
    c.scale(1, -0.75)
    c.translate(0, -GIRL_YB)
    draw_girl(c, GIRL_X, GIRL_YB, GIRL_U, st)
    c.restore()

    for lx in LAMPS:
        _lamp(c, lx, lamp_k, rain)

    _swirl(c, t, swirl_amt, front=False)
    draw_girl(c, GIRL_X, GIRL_YB, GIRL_U, st)
    breath = window(t, 32.9, 34.6, 0.25, 1.0) + 0.5 * max(0.0, math.sin((t - 34) * 2.1)) ** 8 * smooth(36, 37, t)
    girl_breath(c, GIRL_X, GIRL_YB, GIRL_U, st, breath)
    _swirl(c, t, swirl_amt, front=True)

    # babushka
    if 80.5 < t < 97:
        bx = TL.babushka_x(t)
        phase = (bx + 330) / 62.0
        turn = window(t, 86.0, 92.6, 0.8, 0.9) + 0.12 * math.sin((t - 88) * 6) * window(t, 88.0, 90.5, 0.4, 0.4)
        warm = window(t, 91.0, 95.0, 0.9, 1.0)
        draw_babushka(c, bx, BAB_YB, BAB_U, phase, clamp(turn), warm)

    for lx in LAMPS:
        _lamp_glow(c, lx, lamp_k, rain)
    c.restore()
