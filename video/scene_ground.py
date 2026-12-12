"""Looking down at the granite: flakes land, linger, melt into dark wet stains that stay."""
import math

import numpy as np
import skia

from common import H, W, clamp, col, ease, fft_noise, fill, glow, hash01, lerp, linear, radial, rgba_image, smooth, stroke
from fx import draw_sprites

T0 = 69.2
_cache = {}


def _granite():
    if "g" not in _cache:
        n1 = fft_noise(960, 540, beta=0.3, seed=41)
        n2 = fft_noise(960, 540, beta=2.4, seed=42)
        n3 = fft_noise(960, 540, beta=0.0, seed=43)
        base = 0.17 + 0.05 * n2 + 0.06 * (n1 - 0.5) + 0.10 * (n3 > 0.82) - 0.05 * (n3 < 0.12)
        rgb = np.stack([base * 0.95, base * 0.98, base * 1.05], axis=-1)
        _cache["g"] = rgba_image(np.clip(rgb, 0, 1), np.ones_like(base))
    return _cache["g"]


_N = 95
_i = np.arange(_N)
_tl = T0 + 0.3 + 11.0 * (np.arange(_N) / _N) ** 0.85 + 0.25 * hash01(_i, 1)
_x = 70 + hash01(_i, 2) * (W - 140)
_y = 260 + hash01(_i, 3) * (H - 420)
_s = 11 + 15 * hash01(_i, 4)
_rot = hash01(_i, 5) * 60
_hold = 0.5 + 1.1 * hash01(_i, 6)
_melt = 1.4 + 0.6 * hash01(_i, 7)


def _crystal(c, x, y, r, rot, a, k):
    p = skia.Path()
    for arm in range(6):
        ang = math.radians(rot + arm * 60)
        ca, sa = math.cos(ang), math.sin(ang)
        p.moveTo(x, y)
        p.lineTo(x + ca * r, y + sa * r)
        for f, bl in ((0.38, 0.34), (0.62, 0.26), (0.84, 0.14)):
            bx, by = x + ca * r * f, y + sa * r * f
            for sgn in (-1, 1):
                b2 = ang + sgn * math.radians(55 + 10 * hash01(k, arm))
                p.moveTo(bx, by)
                p.lineTo(bx + math.cos(b2) * r * bl, by + math.sin(b2) * r * bl)
    c.drawPath(p, stroke(col("#ffffff", 0.35 * a), max(1.0, r * 0.16), blur=2.0))
    c.drawPath(p, stroke(col("#f6f9fc", 0.95 * a), max(0.9, r * 0.085)))
    c.drawCircle(x, y, r * 0.14, fill(col("#ffffff", 0.9 * a)))


def draw_ground(c, t):
    lt = t - T0
    c.save()
    c.translate(540, 960)
    c.rotate(6 + lt * 0.35)
    zz = 1.08 + 0.03 * lt / 12
    c.scale(zz, zz)
    c.translate(-540, -960 - lt * 4)
    g = _granite()
    c.drawImageRect(g, skia.Rect(-300, -300, W + 300, H + 300), skia.SamplingOptions(skia.FilterMode.kLinear), skia.Paint())
    # slab joints
    jp = stroke(col("#0b0d0f", 0.75), 3.0)
    for xx in np.arange(-300, W + 300, 380.0):
        c.drawLine(xx, -300, xx, H + 300, jp)
    for yy in np.arange(-300, H + 300, 380.0):
        c.drawLine(-300, yy, W + 300, yy, jp)
    c.restore()
    # lamp light pooling from the top right, cool from below
    glow(c, 980, 120, 1300, col("#ffb36b"), 0.16, blend=skia.BlendMode.kScreen)
    c.drawRect(skia.Rect(0, 0, W, H), fill(col("#000000"), shader=linear(0, 0, 0, H, [col("#000000", 0.0), col("#0a1220", 0.35)])))

    # stains first
    for k in range(_N):
        ts = _tl[k] + _hold[k] + 0.2
        if t < ts:
            continue
        q = ease((t - ts) / (_melt[k] + 0.8))
        R = _s[k] * (1.1 + 0.9 * q)
        for b in range(3):
            ox = (hash01(k, b, 1) - 0.5) * _s[k] * 0.8
            oy = (hash01(k, b, 2) - 0.5) * _s[k] * 0.8
            rr = R * (0.65 + 0.4 * hash01(k, b, 3))
            draw_sprites(c, [_x[k] + ox * q], [_y[k] + oy * q], [rr * 1.25], 0.30 * q, (0.0, 0.0, 0.0))
        # thin wet glint on the stain edge
        if q > 0.3:
            c.drawArc(skia.Rect(_x[k] - R * 0.8, _y[k] - R * 0.8, _x[k] + R * 0.8, _y[k] + R * 0.8), 200, 70, False,
                      stroke(col("#c8a678", 0.10 * q), 1.4))
    # flakes
    for k in range(_N):
        tl = _tl[k]
        if t < tl - 0.9 or t > tl + _hold[k] + _melt[k] + 0.2:
            continue
        if t < tl:  # still falling toward the ground: big, soft, sliding in
            q = (t - (tl - 0.9)) / 0.9
            sc = lerp(3.2, 1.0, ease(q))
            dx = (_x[k] - 540) * (sc - 1) * 0.12
            dy = (_y[k] - 960) * (sc - 1) * 0.12
            draw_sprites(c, [_x[k] + dx], [_y[k] + dy], [_s[k] * sc * 0.9], 0.55 * smooth(0, 0.4, q))
            # shadow converging
            c.drawCircle(float(_x[k] + 6), float(_y[k] + 8), float(_s[k] * 0.6), fill(col("#000000", 0.25 * q), blur=_s[k] * 0.4))
        else:
            age = t - tl
            m = clamp((age - _hold[k]) / _melt[k])
            a = 1 - ease(m)
            r = _s[k] * (1 - 0.65 * ease(m))
            if age < 0.2:
                a *= smooth(0, 0.2, age) * 0.5 + 0.5
            _crystal(c, float(_x[k]), float(_y[k]), float(r), float(_rot[k] + age * 4), a, k)
            if m > 0.1:  # becoming a drop of water
                dm = math.sin(math.pi * clamp(m * 1.1))
                rd = _s[k] * 0.32
                c.drawCircle(float(_x[k]), float(_y[k]), rd, fill(col("#9aa8b6", 0.35 * dm)))
                c.drawCircle(float(_x[k] - rd * 0.35), float(_y[k] - rd * 0.35), rd * 0.3, fill(col("#ffffff", 0.7 * dm)))
