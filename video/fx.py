"""Screen-space effects: rain/snow field, captions, vignette, grain, fades."""
import math

import numpy as np
import skia

import timeline as TL
from common import (H, SAMPLING, W, clamp, col, fill, fft_noise, hash01, lerp, linear, radial, rgba_image, smooth,
                    stroke, typeface, witha)

# ------------------------------------------------------------ rain -> snow particle field
_N = 640
_i = np.arange(_N)
_z = hash01(_i, 1) ** 1.5
_x0 = hash01(_i, 2) * 1300
_y0 = hash01(_i, 3) * 2240
_sr = 1500 + 1400 * _z
_ss = 42 + 150 * _z + 30 * hash01(_i, 4)
_amp = 10 + 45 * _z
_fq = 0.35 + 0.8 * hash01(_i, 5)
_ph = hash01(_i, 6) * 6.283
_LEVELS = 12
_lvl = np.minimum((_z * _LEVELS).astype(int), _LEVELS - 1)


_disc = None


def disc():
    global _disc
    if _disc is None:
        from common import soft_disc
        _disc = soft_disc(64, 0.15)
    return _disc


def draw_sprites(c, xs, ys, rs, alpha, color=(1.0, 1.0, 1.0)):
    """Soft round sprites (bokeh / blurred flakes) without mask-blur cost."""
    img = disc()
    src = skia.Rect(0, 0, 64, 64)
    p = skia.Paint(Alphaf=float(clamp(alpha)),
                   ColorFilter=skia.ColorFilters.Blend(skia.Color4f(*color, 1.0).toColor(), skia.BlendMode.kModulate))
    for x, y, r in zip(xs, ys, rs):
        c.drawImageRect(img, src, skia.Rect(x - r, y - r, x + r, y + r), SAMPLING, p)


def draw_precip(c, t, amount=None, flake_scale=1.0, light=1.0):
    pr = TL.precip(t) if amount is None else amount
    if pr < 0.01:
        return
    m = TL.morph(t)
    ir, isn = TL.rain_dist(t), TL.snow_dist(t)
    y = (_y0 + _sr * ir + _ss * isn) % 2240 - 160
    sway = _amp * np.sin(_fq * t + _ph) * m
    x = (_x0 - 0.16 * _sr * ir + 14 * isn + sway) % 1300 - 110
    lrain = 0.03 * _sr * (1 - m) ** 1.5
    lsnow = 0.012 * _ss * m
    L = lrain + lsnow + 0.01
    dxn = -0.16 * (1 - m) + 0.06 * np.cos(_fq * t + _ph) * m
    for lv in range(_LEVELS):
        zc = (lv + 0.5) / _LEVELS
        sel = np.nonzero(_lvl == lv)[0]
        if len(sel) == 0:
            continue
        r_snow = (0.9 + 5.2 * zc ** 2.2) * flake_scale
        a_rain = 0.10 + 0.22 * zc
        colr = (lerp(0.74, 0.97, m), lerp(0.80, 0.98, m), lerp(0.86, 1.0, m))
        if zc > 0.85 and m > 0.3:
            # near flakes: out-of-focus bokeh discs
            k = smooth(0.3, 0.7, m)
            draw_sprites(c, x[sel], y[sel], np.full(len(sel), r_snow * 2.6), pr * 0.40 * k * light)
            a = pr * a_rain * (1 - k) * light
            w = lerp(0.8 + 1.4 * zc, 2 * r_snow, m)
        else:
            a_snow = 0.5 + 0.4 * zc
            a = pr * lerp(a_rain, a_snow, m) * light
            w = lerp(0.8 + 1.4 * zc, 2 * r_snow, m)
        if a < 0.004:
            continue
        p = skia.Path()
        for i in sel:
            p.moveTo(float(x[i]), float(y[i]))
            p.lineTo(float(x[i] + dxn[i] * L[i]), float(y[i] + L[i]))
        c.drawPath(p, stroke(skia.Color4f(colr[0], colr[1], colr[2], a), w))


# ------------------------------------------------------------ captions
_tf = None
_tf_ru = None
TEXT = col("#f4efe7")


def _fonts():
    global _tf, _tf_ru
    if _tf is None:
        _tf = typeface("LXGWWenKai-Regular.ttf")
        _tf_ru = typeface("NotoSerifSC-Light.otf")
    return _tf, _tf_ru


STYLES = {
    "line": dict(size=58, spacing=5, lh=90, cy=470, stagger=0.05, rise=14),
    "title": dict(size=76, spacing=12, lh=118, cy=540, stagger=0.11, rise=18),
    "final": dict(size=84, spacing=14, lh=120, cy=880, stagger=0.16, rise=10),
}


def _draw_line(c, text, cx, base, font, spacing, t0, stagger, t_end, fout, rise, t, shadow_k=1.0):
    widths = [font.measureText(ch) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    # punctuation at the end hangs: centre on the non-punctuation part
    hang = 0.0
    if text and text[-1] in "，。、：":
        hang = widths[-1] + spacing
    x = cx - (total - hang) / 2
    out = 1 - smooth(t_end - fout, t_end, t)
    for k, ch in enumerate(text):
        a = smooth(t0 + k * stagger, t0 + k * stagger + 0.6, t) * out
        if a > 0.003:
            dy = rise * (1 - a) ** 2
            blob = skia.TextBlob.MakeFromString(ch, font)
            c.drawTextBlob(blob, x, base + dy + 3, fill(col("#06080b", 0.6 * a * shadow_k), blur=7))
            p = fill(witha(TEXT, a))
            if a < 0.98:
                p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 2.5 * (1 - a) + 0.01))
            c.drawTextBlob(blob, x, base + dy, p)
        x += widths[k] + spacing
    return t0 + len(text) * stagger


def draw_captions(c, t):
    tf, tf_ru = _fonts()
    for a, b, lines, style in TL.CAPTIONS:
        if not (a - 0.05 <= t <= b + 0.05):
            continue
        s = STYLES[style]
        font = skia.Font(tf, s["size"])
        n = len(lines)
        cy = s["cy"]
        # soft darkening behind the words (elliptical gradient, no hard edge)
        vis = smooth(a, a + 0.8, t) * (1 - smooth(b - 0.8, b, t))
        hh = (n - 1) * s["lh"] + s["size"] * 1.6
        lm = skia.Matrix()
        lm.setScale(470, hh * 0.5 + 90)
        lm.postTranslate(540, cy - 6)
        sh = skia.GradientShader.MakeRadial(skia.Point(0, 0), 1.0,
                                            [col("#05070a", 0.34 * vis).toColor(), col("#05070a", 0.16 * vis).toColor(),
                                             col("#05070a", 0.0).toColor()], [0, 0.5, 1.0],
                                            skia.TileMode.kClamp, 0, lm)
        c.drawRect(skia.Rect(0, cy - hh / 2 - 200, W, cy + hh / 2 + 200), skia.Paint(Shader=sh))
        t0 = a
        for li, text in enumerate(lines):
            base = cy - (n - 1) * s["lh"] / 2 + li * s["lh"] + s["size"] * 0.36
            t0 = _draw_line(c, text, 540, base, font, s["spacing"], t0, s["stagger"], b,
                            0.9 if style != "final" else 1.6, s["rise"], t) + 0.15
        if style == "title":
            f2 = skia.Font(tf_ru, 30)
            _draw_line(c, "САНКТ-ПЕТЕРБУРГ  ·  НОЯБРЬ", 540, cy + s["lh"] + 46, f2, 3, a + 1.6, 0.025, b, 0.9, 6, t, 0.8)


# ------------------------------------------------------------ finishing
_grain = []


def _grains():
    if not _grain:
        for k in range(4):
            n = np.random.default_rng(100 + k).standard_normal((960, 540))
            g = np.clip(0.5 + n * 0.22, 0, 1)
            rgb = np.repeat(g[..., None], 3, axis=2)
            _grain.append(rgba_image(rgb, np.ones_like(g)))
    return _grain


def finish(c, t, frame):
    # vignette
    c.drawRect(skia.Rect(0, 0, W, H),
               fill(col("#000000"), shader=radial(540, 880, 1250, [col("#000000", 0.0), col("#000000", 0.0), col("#000000", 0.62)],
                                                  [0, 0.45, 1])))
    # cool/warm split tone: lift shadows slightly blue
    c.drawRect(skia.Rect(0, 0, W, H), fill(col("#0b1626", 0.10), blend=skia.BlendMode.kScreen))
    # (film grain is added by ffmpeg's noise filter at encode time)
    # fade in / out
    fade = 1 - smooth(0.0, 1.4, t) + smooth(TL.TOTAL - 2.4, TL.TOTAL - 0.2, t)
    if fade > 0.001:
        c.drawRect(skia.Rect(0, 0, W, H), fill(col("#000000", clamp(fade))))
