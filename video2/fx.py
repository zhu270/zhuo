"""Screen-space effects: rain that turns into snow, breath puffs, sparkles, snowflake crystals,
subtitles synced to the narration, the location tag and the final title."""
import json
import math
import os

import numpy as np
import skia

from anim import ramp
from common import HERE, clamp, col, hash01, lerp, mixc, typeface, witha
from rig import OL, _paint

W, H = 1080, 1920

# ------------------------------------------------------------------ text
_tf = {}


def tf(name="LXGWWenKai-Medium.ttf"):
    if name not in _tf:
        _tf[name] = typeface(name)
    return _tf[name]


def text_center(c, s, x, y, size, color, name="LXGWWenKai-Medium.ttf"):
    font = skia.Font(tf(name), size)
    w = font.measureText(s)
    c.drawString(s, x - w / 2, y, font, _paint(color))


def outlined_text(c, s, x, y, size, alpha=1.0, fillc=None, olc=None, olw=None, name="LXGWWenKai-Medium.ttf",
                  spacing=2.0, shadow=True):
    font = skia.Font(tf(name), size)
    font.setEdging(skia.Font.Edging.kAntiAlias)
    widths = [font.measureText(ch) for ch in s]
    total = sum(widths) + spacing * (len(s) - 1)
    fillc = fillc or col("#fffaf0")
    olc = olc or col("#3a2c3a")
    olw = olw if olw is not None else size * 0.16
    x0 = x - total / 2
    blob_parts = []
    xx = x0
    for ch, wd in zip(s, widths):
        blob_parts.append((ch, xx))
        xx += wd + spacing
    if shadow:
        sp = skia.Paint(AntiAlias=True, Color4f=col("#1a1420", 0.35 * alpha),
                        MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, size * 0.12))
        for ch, xx in blob_parts:
            c.drawString(ch, xx, y + size * 0.08, font, sp)
    st = skia.Paint(AntiAlias=True, Color4f=witha(olc, alpha), Style=skia.Paint.kStroke_Style, StrokeWidth=olw,
                    StrokeJoin=skia.Paint.kRound_Join)
    fp = _paint(witha(fillc, alpha))
    for ch, xx in blob_parts:
        c.drawString(ch, xx, y, font, st)
    for ch, xx in blob_parts:
        c.drawString(ch, xx, y, font, fp)
    return total


# ------------------------------------------------------------------ subtitles
SPLIT = {
    "我看到涅瓦河的水面泛着铅灰色的光": ["我看到涅瓦河的水面", "泛着铅灰色的光"],
    "而年轻的眼睛之所以看世界充满善意": ["而年轻的眼睛之所以", "看世界充满善意"],
    "是因为世界在你还愿意相信的时候": ["是因为世界", "在你还愿意相信的时候"],
}
_timing = None


def timing():
    global _timing
    if _timing is None:
        with open(os.path.join(HERE, "build", "timing.json"), encoding="utf-8") as f:
            _timing = json.load(f)
    return _timing


SUB_Y = 1395
SUB_X = 520  # a little left of centre, clear of Douyin's right-hand buttons


def draw_subtitles(c, t):
    tm = timing()
    sents = tm["sentences"]
    for si, s in enumerate(sents):
        if si == len(sents) - 1:
            continue  # the last line becomes the big title
        cl = s["clauses"]
        for ci_, k in enumerate(cl):
            a = k["start"] - 0.1
            # keep each clause until the next starts (or a little after the sentence ends)
            b = cl[ci_ + 1]["start"] - 0.1 if ci_ + 1 < len(cl) else s["end"] + 0.35
            if not (a - 0.05 <= t <= b + 0.05):
                continue
            al = ramp(t, a, a + 0.12) * (1 - ramp(t, b - 0.12, b))
            if al <= 0.003:
                continue
            txt = k["text"].rstrip("，。、：")
            lines = SPLIT.get(txt, [txt])
            pop = 1 + 0.06 * (1 - ramp(t, a, a + 0.2))
            for li, ln in enumerate(lines):
                y = SUB_Y + (li - (len(lines) - 1)) * 74
                c.save()
                c.translate(SUB_X, y)
                c.scale(pop, pop)
                outlined_text(c, ln, 0, 0, 56, al)
                c.restore()


def draw_tag(c, t):
    """Location tag at the start: 圣彼得堡 · 初雪"""
    a = ramp(t, 0.3, 0.9) * (1 - ramp(t, 4.6, 5.4))
    if a <= 0:
        return
    y = 300 - 10 * (1 - ramp(t, 0.3, 1.0))
    c.save()
    pill = skia.RRect.MakeRectXY(skia.Rect(540 - 190, y - 58, 540 + 190, y + 22), 40, 40)
    c.drawRRect(pill, _paint(col("#fffaf0", 0.85 * a)))
    c.drawRRect(pill, _paint(col("#3a2c3a", a), "stroke", 5))
    text_center(c, "圣彼得堡 · 初雪", 540, y, 46, col("#3a2c3a", a))
    c.restore()


def draw_title(c, t, t0, t1):
    """Big final title, letters popping in one by one."""
    s = "哪怕只是一场雪"
    if t < t0:
        return
    out = 1 - ramp(t, t1 - 0.8, t1)
    size = 104
    font = skia.Font(tf(), size)
    widths = [font.measureText(ch) for ch in s]
    sp = 10
    total = sum(widths) + sp * (len(s) - 1)
    x = 540 - total / 2
    y = 440
    for i, ch in enumerate(s):
        k = ramp(t, t0 + i * 0.16, t0 + i * 0.16 + 0.35)
        if k > 0:
            sc = 0.4 + 0.6 * k + 0.18 * math.sin(math.pi * k)
            c.save()
            c.translate(x + widths[i] / 2, y + 6 * math.sin(t * 2 + i))
            c.scale(sc, sc)
            outlined_text(c, ch, 0, 0, size, k * out, olw=16, spacing=0)
            c.restore()
        x += widths[i] + sp


# ------------------------------------------------------------------ precipitation
# global weather curve: m = 0 rain, 1 snow; amount
def weather(t):
    rain = ramp(t, 8.6, 10.6) * (1 - ramp(t, 12.6, 12.9)) * 0.55 + ramp(t, 15.8, 16.2) * (1 - ramp(t, 22.0, 23.0))
    snow = ramp(t, 19.6, 22.6)
    m = ramp(t, 19.6, 22.6)
    return rain, snow, m


_SN = 600
_tab = None


def _speed_table():
    """Cumulative fall distance S(t) with a speed that slows down as rain turns to snow."""
    global _tab
    if _tab is None:
        dt = 1 / 600
        ts = np.arange(0, 110, dt)
        sp = np.array([lerp(1700, 150, weather(t)[2]) for t in ts])
        _tab = (ts, np.concatenate([[0], np.cumsum(sp[:-1] * dt)]))
    return _tab


def fall(t):
    ts, S = _speed_table()
    return float(np.interp(t, ts, S))


def draw_precip(c, t, amount=1.0, cam_dx=0.0, cam_dy=0.0, swirl=0.0, cx=540, cy=900, warm=0.0, n=170,
                size=1.0, mode=None, wind=0.0):
    """Particles that are rain streaks (m=0) or round flakes (m=1). cam_dx/dy give parallax."""
    rain, snow, m = weather(t)
    if mode == "snow":
        m, snow, rain = 1.0, 1.0, 0.0
    vis = max(rain, snow) * amount
    if vis <= 0.01:
        return
    S = fall(t) if mode is None else t * 150
    flake_col = mixc(col("#ffffff"), col("#fff1d2"), warm)
    rain_col = col("#e4eef8")
    span_y = H + 200
    for i in range(n):
        depth = 0.35 + 0.65 * hash01(i, 1)  # 1 = near
        sz = depth * size
        x0 = hash01(i, 2) * (W + 300) - 150
        y0 = hash01(i, 3) * span_y
        spd = 0.6 + 0.6 * hash01(i, 4)
        y = (y0 + S * spd * (0.5 + 0.5 * depth) * (1.0 if m < 1 else 1.0) - cam_dy * depth) % span_y - 100
        sway = math.sin(t * (0.8 + hash01(i, 5)) + i) * 26 * m * depth
        x = (x0 + sway + wind * t * 60 * depth - cam_dx * depth) % (W + 300) - 150
        if swirl > 0:
            dx, dy = x - cx, y - cy
            r = math.hypot(dx, dy) + 1
            ang = swirl * (1.6 + 0.8 * depth) * t * (400 / (r + 200))
            ca, sa = math.cos(ang * 0.15), math.sin(ang * 0.15)
            x, y = cx + dx * ca - dy * sa, cy + dx * sa + dy * ca
        a = vis * (0.45 + 0.55 * depth)
        if m < 0.999:
            ln = lerp(70, 0, m) * sz
            th = lerp(3.2, 0, m) * sz + 1
            if ln > 1:
                c.drawLine(x, y, x - ln * (0.12 + wind * 0.3), y - ln, _paint(witha(rain_col, a * (1 - m) * 0.8), "stroke", th))
        if m > 0.001:
            r = (4 + 7 * hash01(i, 6)) * sz * m
            if r > 0.5:
                c.drawCircle(x, y, r, _paint(witha(flake_col, a * m)))
                if r > 7.5:
                    c.drawCircle(x, y, r, _paint(col("#b9c6dd", a * m * 0.6), "stroke", 1.5))


def crystal(c, x, y, r, rot=0.0, alpha=1.0, color=None, w=None):
    """Six-armed snowflake crystal with side branches."""
    color = color or col("#ffffff")
    w = w or max(2.0, r * 0.09)
    c.save()
    c.translate(x, y)
    c.rotate(math.degrees(rot))
    po = _paint(col("#7b8db5", 0.75 * alpha), "stroke", w + 4)
    pf = _paint(witha(color, alpha), "stroke", w)
    path = skia.Path()
    for k in range(6):
        a = k * math.pi / 3
        ux, uy = math.cos(a), math.sin(a)
        path.moveTo(0, 0)
        path.lineTo(ux * r, uy * r)
        for f, L in ((0.45, 0.32), (0.72, 0.22)):
            px, py = ux * r * f, uy * r * f
            for s in (-1, 1):
                b = a + s * math.pi / 3
                path.moveTo(px, py)
                path.lineTo(px + math.cos(b) * r * L, py + math.sin(b) * r * L)
    c.drawPath(path, po)
    c.drawPath(path, pf)
    c.drawCircle(0, 0, w * 1.2, _paint(witha(color, alpha)))
    c.restore()


def sparkle(c, x, y, r, alpha=1.0, color=None):
    color = color or col("#fff6d0")
    p = skia.Path()
    p.moveTo(x, y - r)
    p.quadTo(x, y, x + r, y)
    p.quadTo(x, y, x, y + r)
    p.quadTo(x, y, x - r, y)
    p.quadTo(x, y, x, y - r)
    p.close()
    c.drawPath(p, _paint(witha(color, alpha)))


def breath(c, t, x, y, period=2.6, phase=0.0, scale=1.0, alpha=0.75, dirx=1.0, start=-1e9):
    """Little puffs of breath vapour drifting from (x, y)."""
    for k in range(2):
        ph = ((t + phase) / period - k * 0.5) % 1.0
        cyc = math.floor((t + phase) / period - k * 0.5)
        if (cyc * period - phase) < start:
            continue
        if ph > 0.75:
            continue
        q = ph / 0.75
        a = alpha * math.sin(math.pi * q) ** 0.8
        for j in range(3):
            px = x + dirx * (30 + 120 * q + 18 * j) * scale
            py = y - (10 + 40 * q + 12 * j) * scale + 8 * math.sin(q * 6 + j)
            r = (18 + 34 * q + 10 * j) * scale
            c.drawCircle(px, py, r, _paint(col("#ffffff", a * (0.55 - 0.12 * j))))


def vignette(c, k=0.35, color="#1a1430"):
    sh = skia.GradientShader.MakeRadial(skia.Point(540, 900), 1250,
                                        [col(color, 0).toColor(), col(color, 0).toColor(), col(color, k).toColor()],
                                        [0, 0.55, 1])
    c.drawRect(skia.Rect(0, 0, W, H), skia.Paint(Shader=sh, Dither=True))


def warm_glow(c, k, x=700, y=200):
    if k <= 0:
        return
    sh = skia.GradientShader.MakeRadial(skia.Point(x, y), 1400,
                                        [col("#ffd79a", 0.55 * k).toColor(), col("#ffc27a", 0.18 * k).toColor(),
                                         col("#ffc27a", 0).toColor()], [0, 0.4, 1])
    c.drawRect(skia.Rect(0, 0, W, H), skia.Paint(Shader=sh, Dither=True, BlendMode=skia.BlendMode.kScreen))


def light_rays(c, t, k, x=760, y=-80):
    if k <= 0:
        return
    for i in range(7):
        a = math.radians(100 + i * 11 + 3 * math.sin(t * 0.4 + i))
        L = 2400
        wd = math.radians(3.5 + 1.5 * hash01(i, 9))
        p = skia.Path()
        p.moveTo(x, y)
        p.lineTo(x + L * math.cos(a - wd), y + L * math.sin(a - wd))
        p.lineTo(x + L * math.cos(a + wd), y + L * math.sin(a + wd))
        p.close()
        al = k * (0.10 + 0.06 * math.sin(t * 0.9 + i * 1.7))
        sh = skia.GradientShader.MakeRadial(skia.Point(x, y), L,
                                            [col("#fff1c8", al).toColor(), col("#fff1c8", 0).toColor()])
        c.drawPath(p, skia.Paint(Shader=sh, AntiAlias=True, BlendMode=skia.BlendMode.kScreen))
