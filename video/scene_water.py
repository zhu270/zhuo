"""Close on the Neva: lead-grey water, snowflakes vanish into it and sink like unspoken words."""
import math

import numpy as np
import skia

from common import H, W, clamp, col, fill, glow, hash01, image_shader, lerp, linear, mat, scalec, smooth, stroke, witha
from fx import draw_sprites
import world

HZ = 760.0
T0 = 43.8

_N = 300
_i = np.arange(_N)
_dz = hash01(_i, 11)  # landing depth 0=far 1=near
_F = (HZ + 120 + (H - HZ) * _dz ** 1.25) / (55 + 250 * _dz)  # fall duration
_gap = 1.8 + 2.5 * hash01(_i, 12)
_P = _F + _gap
_off = hash01(_i, 13) * _P
_size = 0.8 + 5.0 * _dz ** 1.6


def _water_bands(c, t):
    tex = world._textures()
    bands = 14
    for i in range(bands):
        f0, f1 = i / bands, (i + 1) / bands
        y0 = HZ + (H - HZ) * f0 ** 1.7
        y1 = HZ + (H - HZ) * f1 ** 1.7
        s = lerp(0.25, 4.6, ((f0 + f1) / 2) ** 1.4)
        r = skia.Rect(0, y0, W, y1 + 1)
        m1 = mat(-t * (8 + 10 * s) * 0.6, y0 - t * 14 * s, s * 2.0, s * 0.5)
        m2 = mat(t * (6 + 8 * s) * 0.5 + 150, y0 + 30 - t * 10 * s, s * 1.7, s * 0.45)
        c.drawRect(r, fill(col("#000000", 0.6), shader=image_shader(tex["wdark"], m2)))
        c.drawRect(r, fill(col("#000000", lerp(0.55, 0.95, f0)), shader=image_shader(tex["glint"], m1), blend=skia.BlendMode.kScreen))


def draw_water(c, t):
    lt = t - T0
    c.save()
    # slow drift: camera sinking toward the water
    z = 1.0 + 0.04 * lt / 15
    c.translate(540, 1100)
    c.scale(z, z)
    c.translate(-540, -1100 - lt * 2.0)

    # sky / haze above the far shore
    c.drawRect(skia.Rect(-200, -400, W + 200, HZ + 2),
               fill(col("#000000"), shader=linear(0, 0, 0, HZ, [col("#2a323d"), col("#4b5563"), col("#7a848f")], [0, 0.55, 1])))
    tex = world._textures()
    c.drawRect(skia.Rect(-200, -400, W + 200, HZ),
               fill(col("#000000", 0.55), shader=image_shader(tex["cloud"], mat(-t * 9, -100, 2.0, 1.4))))
    # far shore, hazy and small
    c.save()
    c.translate(540, HZ)
    c.scale(0.55, 0.55)
    c.translate(-540, -world.HORIZON)
    c.drawPath(tex["shore"]["bld"], fill(col("#4a535e", 0.75)))
    c.drawPath(tex["shore"]["spire"], fill(col("#6d6450", 0.7)))
    c.restore()
    c.drawRect(skia.Rect(-200, HZ - 50, W + 200, HZ + 4),
               fill(col("#000000"), shader=linear(0, HZ - 50, 0, HZ, [col("#7a848f", 0.0), col("#7a848f", 0.7)])))
    # water body
    c.drawRect(skia.Rect(-200, HZ, W + 200, H + 400),
               fill(col("#000000"), shader=linear(0, HZ, 0, H, [col("#6a737d"), col("#3a424b"), col("#171c22")], [0, 0.3, 1])))
    _water_bands(c, t)
    # broad lead-grey sheen
    c.drawRect(skia.Rect(-200, HZ, W + 200, HZ + 520),
               fill(col("#000000"), shader=linear(0, HZ, 0, HZ + 520, [col("#9aa3ad", 0.0), col("#9aa3ad", 0.16), col("#9aa3ad", 0.0)],
                                                  [0, 0.35, 1]), blend=skia.BlendMode.kScreen))

    # flakes: fall, touch the water, vanish; a ring spreads and a faint light sinks
    sink_k = 1.0 + 1.2 * smooth(54.6, 56.0, t)
    k = np.floor((t + _off) / _P).astype(np.int64) + 1000
    u = (t + _off) - (k - 1000) * _P
    xs = 60 + hash01(_i, k, 1) * (W - 120)
    yl = HZ + 6 + (H - HZ - 30) * _dz ** 1.25
    falling = u < _F
    ys = -60 + (yl + 60) * np.clip(u / _F, 0, 1)
    sway = 14 * np.sin(1.3 * t + _i) * (0.4 + _dz)
    fx = xs + sway
    # rings + sinking glow
    ring = stroke(col("#d7dee6", 1.0), 1.4)
    for j in np.nonzero(~falling)[0]:
        age = u[j] - _F[j]
        if age > 2.6:
            continue
        sc = 0.35 + 2.0 * _dz[j] ** 1.25
        rr = (2 + 30 * (1 - math.exp(-age * 1.6))) * sc
        a = 0.55 * math.exp(-age * 1.5)
        ring.setAlphaf(a)
        c.drawOval(skia.Rect(fx[j] - rr, yl[j] - rr * 0.24, fx[j] + rr, yl[j] + rr * 0.24), ring)
        if age < 0.25:  # the instant of touching
            c.drawCircle(float(fx[j]), float(yl[j]), _size[j] * (1 - age / 0.25), fill(col("#f4f7fa", 0.9)))
        # light sinking below the surface
        ga = 0.35 * math.exp(-age * 1.1 / sink_k) * smooth(0.05, 0.35, age)
        gy = yl[j] + age * (8 + 26 * _dz[j]) * sink_k
        glow(c, float(fx[j]), float(gy), (6 + 18 * _dz[j]), col("#cfe0f0"), ga * 0.8)
    # falling flakes
    fsel = np.nonzero(falling)[0]
    near = fsel[_dz[fsel] > 0.82]
    far = fsel[_dz[fsel] <= 0.82]
    for lvl in range(4):
        sel = far[(_dz[far] * 4 / 0.82).astype(int).clip(0, 3) == lvl]
        if len(sel) == 0:
            continue
        p = skia.Path()
        for j in sel:
            p.addCircle(float(fx[j]), float(ys[j]), float(_size[j]))
        c.drawPath(p, fill(col("#f2f5f9", 0.55 + 0.1 * lvl)))
    draw_sprites(c, fx[near], ys[near], _size[near] * 2.2, 0.55)
    c.restore()
