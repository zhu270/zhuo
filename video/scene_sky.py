"""Looking up into the snow. The world answers, a little warmth, and the last line."""
import math

import numpy as np
import skia

from common import H, W, clamp, col, fill, glow, hash01, image_shader, lerp, linear, mat, radial, smooth
from fx import draw_sprites
import world

T0 = 102.8
CX, CY = 540.0, 840.0

_N = 560
_i = np.arange(_N)
_px = (hash01(_i, 1) - 0.5) * 2.4
_py = (hash01(_i, 2) - 0.5) * 3.6
_z0 = hash01(_i, 3) * 11.0
_ZN, _ZF = 0.55, 11.5


def draw_sky(c, t):
    lt = t - T0
    warm = smooth(118.5, 124.0, t)
    fin = smooth(126.8, 129.0, t)
    c.drawRect(skia.Rect(0, 0, W, H), fill(col("#000000"), shader=radial(CX, CY, 1500,
                                                                       [col("#55606f"), col("#323c4a"), col("#161c26")], [0, 0.45, 1])))
    tex = world._textures()
    c.save()
    c.translate(CX, CY)
    c.rotate(lt * 1.5)
    c.drawRect(skia.Rect(-1400, -1400, 1400, 1400), fill(col("#000000", 0.16), shader=image_shader(tex["cloud"], mat(-600, -400, 3.2, 3.2))))
    c.restore()
    # the answer: a warm glow opening in the clouds
    glow(c, CX, CY - 40, 1100, col("#ffbf7a"), 0.22 * warm + 0.06 * fin, blend=skia.BlendMode.kScreen)
    glow(c, CX, CY - 40, 420, col("#ffe2b8"), 0.20 * warm + 0.08 * fin, blend=skia.BlendMode.kScreen)

    # flakes coming down toward the camera
    speed = 1.55 - 0.45 * fin
    rng = _ZF - _ZN
    prog = lt * 1.55 - max(0.0, t - 126.8) * 0.45 * 0.5
    z = _ZN + (_z0 - prog * 1.0) % rng
    rot = math.radians(lt * 2.2)
    cr, sr = math.cos(rot), math.sin(rot)
    rx = _px * cr - _py * sr
    ry = _px * sr + _py * cr
    f = 560.0
    sx = CX + f * rx / z
    sy = CY + f * ry / z
    r = 6.0 / z
    a = np.clip((_ZF - z) / 6.0, 0, 1) ** 1.5 * np.clip((z - _ZN) / 0.35, 0, 1)
    onscreen = (sx > -60) & (sx < W + 60) & (sy > -60) & (sy < H + 60)
    tint = lerp(0.0, 1.0, warm * 0.5)
    colr = (1.0, lerp(1.0, 0.93, tint), lerp(1.0, 0.85, tint))
    for lvl in range(6):
        lo, hi = [(6, 99), (4, 6), (3, 4), (2.2, 3), (1.6, 2.2), (1.15, 1.6)][lvl]
        sel = np.nonzero(onscreen & (z >= lo) & (z < hi))[0]
        if len(sel) == 0:
            continue
        p = skia.Path()
        for j in sel:
            p.addCircle(float(sx[j]), float(sy[j]), float(max(0.8, r[j])))
        c.drawPath(p, fill(skia.Color4f(colr[0], colr[1], colr[2], [0.35, 0.6, 0.8, 0.85, 0.9, 0.9][lvl] * float(np.mean(a[sel])))))
    near = np.nonzero(onscreen & (z < 1.15))[0]
    if len(near):
        draw_sprites(c, sx[near], sy[near], r[near] * 2.4, 0.45, colr)
