"""Story timeline: captions, scene ranges and global animation curves."""
import math

import numpy as np

from common import clamp, ease, lerp, smooth, vsmooth, window

TOTAL = 136.0

# (start, end, lines, style)
CAPTIONS = [
    (1.2, 6.4, ["年轻的眼睛看世界", "总是充满善意。"], "title"),
    (7.4, 11.4, ["圣彼得堡的11月", "已经很冷了，"], "line"),
    (11.7, 15.5, ["但是还不到", "会下雪的程度，"], "line"),
    (15.8, 19.8, ["于是我日夜祈祷，"], "line"),
    (20.3, 23.3, ["终于在一个下午，"], "line"),
    (23.6, 26.7, ["漫天的雨水啊"], "line"),
    (27.0, 32.0, ["变成了一片片雪花，", "从天空缓缓飘落"], "line"),
    (32.4, 35.4, ["我惊呼着抬头望，"], "line"),
    (35.7, 39.2, ["旁若无人的转起圈来，"], "line"),
    (39.5, 43.8, ["迎接世界给我的礼物。"], "line"),
    (45.0, 48.6, ["那一刻，", "我看到涅瓦河的水面"], "line"),
    (48.8, 51.4, ["泛着铅灰色的光，"], "line"),
    (51.7, 54.6, ["雪花落进去就消失了，"], "line"),
    (54.9, 58.4, ["像没说完的话", "沉进心底。"], "line"),
    (59.3, 62.6, ["我站在那里，", "因为寒冷，"], "line"),
    (62.9, 68.9, ["睫毛上慢慢凝结了水珠、", "鼻尖也冻得通红。"], "line"),
    (70.3, 73.0, ["雪花化得很快，"], "line"),
    (73.3, 77.1, ["落在地面", "就晕开成一片漆黑，"], "line"),
    (77.4, 81.0, ["但它们都真实地来过。"], "line"),
    (82.0, 86.8, ["路过的俄罗斯大妈", "裹紧大衣看了我一眼，"], "line"),
    (87.1, 90.9, ["大概觉得", "这个亚洲女孩疯了，"], "line"),
    (91.2, 94.4, ["但嘴角是上扬的。"], "line"),
    (94.8, 97.2, ["我想在这里，"], "line"),
    (97.5, 102.6, ["没有人会真的责怪", "一个为初雪转圈的人。"], "line"),
    (104.2, 106.8, ["我一直都知道："], "line"),
    (107.1, 112.6, ["有些美好值得等待，", "有些祈祷会被听见。"], "line"),
    (113.0, 117.6, ["而年轻的眼睛之所以", "看世界充满善意，"], "line"),
    (117.9, 122.5, ["是因为世界", "在你还愿意相信的时候，"], "line"),
    (122.8, 126.2, ["总会给你一点回应。"], "line"),
    (127.2, 133.6, ["哪怕只是一场雪。"], "final"),
]

# scene name -> list of (start, end) during which it is rendered
SCENES = {
    "world": [(0.0, 44.8), (80.8, 104.4)],
    "water": [(43.8, 59.2)],
    "face": [(58.2, 70.2)],
    "ground": [(69.2, 81.8)],
    "sky": [(102.8, TOTAL + 0.1)],
}
# crossfades: (from, to, t0, t1)
FADES = [
    ("world", "water", 43.8, 44.8),
    ("water", "face", 58.2, 59.2),
    ("face", "ground", 69.2, 70.2),
    ("ground", "world", 80.8, 81.8),
    ("world", "sky", 102.8, 104.4),
]


def scene_mix(t):
    """Return list of (scene, weight) to draw, in back-to-front order."""
    for a, b, t0, t1 in FADES:
        if t0 <= t < t1:
            k = ease((t - t0) / (t1 - t0))
            return [(a, 1.0), (b, k)]
    for name, ranges in SCENES.items():
        for r0, r1 in ranges:
            if r0 <= t < r1:
                return [(name, 1.0)]
    return [("sky", 1.0)]


# ---------------------------------------------------------------- weather curves
def precip(t):
    return smooth(5.4, 8.8, t)


def morph(t):
    """0 = rain, 1 = snow."""
    return ease((t - 23.4) / 6.4)


def timelapse(t):
    return window(t, 15.9, 19.9, 0.9, 0.9)


def daylight(t):
    tl = timelapse(t)
    ph = (t - 15.9) / 4.0 * 2.0
    return 1.0 - tl * 0.62 * (0.5 - 0.5 * math.cos(2 * math.pi * ph))


def cloud_speed(t):
    return 7.0 + 190.0 * timelapse(t)


def girl_omega(t):
    """Angular speed of the spin (rad/s)."""
    w = 3.4 * smooth(35.9, 37.8, t)
    w += 0.5 * math.sin(t * 0.7) * smooth(37.8, 40, t)
    if t > 80:
        w = 2.7 + 0.5 * math.sin(t * 0.9)
    return w


def babushka_speed(t):
    v = 170.0
    slow = window(t, 85.6, 93.2, 0.8, 0.6)
    return lerp(v, 42.0, slow)


# cumulative integrals, tabulated once (deterministic, shared by all workers)
_DT = 1.0 / 600.0
_TS = np.arange(0.0, TOTAL + 2.0, _DT)
_M = np.array([morph(x) for x in _TS])
_I_RAIN = np.concatenate([[0], np.cumsum((1 - _M[:-1]) * _DT)])
_I_SNOW = np.concatenate([[0], np.cumsum(_M[:-1] * _DT)])
_I_CLOUD = np.concatenate([[0], np.cumsum(np.array([cloud_speed(x) for x in _TS[:-1]]) * _DT)])
_I_SPIN = np.concatenate([[0], np.cumsum(np.array([girl_omega(x) for x in _TS[:-1]]) * _DT)])
_BV = np.array([babushka_speed(x) if x >= 81.0 else 0.0 for x in _TS[:-1]])
_I_BAB = np.concatenate([[0], np.cumsum(_BV * _DT)])


def _interp(tab, t):
    return float(np.interp(t, _TS, tab))


def rain_dist(t):
    return _interp(_I_RAIN, t)


def snow_dist(t):
    return _interp(_I_SNOW, t)


def cloud_dist(t):
    return _interp(_I_CLOUD, t)


def spin_angle(t):
    return math.pi / 2 + _interp(_I_SPIN, t)


def babushka_x(t):
    return -330.0 + _interp(_I_BAB, t)


# ---------------------------------------------------------------- girl pose
def girl_state(t):
    w = girl_omega(t)
    return dict(
        theta=spin_angle(t),
        flare=clamp(w / 3.4),
        arms=0.35 * smooth(32.7, 33.5, t) + 0.65 * smooth(35.4, 36.8, t),
        look=smooth(32.5, 33.7, t) * (1 - 0.25 * smooth(36.0, 38.0, t)),
        t=t,
    )


# ---------------------------------------------------------------- camera (world scene)
_CAM = [
    # t, focus x, focus y, zoom
    (0.0, 540, 1250, 1.00),
    (15.8, 540, 1238, 1.05),
    (20.2, 540, 1236, 1.055),
    (31.8, 515, 1205, 1.12),
    (37.2, 405, 1328, 1.86),
    (44.8, 400, 1332, 1.97),
    (80.8, 520, 1320, 1.30),
    (93.5, 470, 1318, 1.38),
    (99.8, 470, 1280, 1.04),
    (104.4, 480, 1010, 1.00),
]


def camera(t):
    for (t0, x0, y0, z0), (t1, x1, y1, z1) in zip(_CAM, _CAM[1:]):
        if t <= t1:
            if t1 - t0 > 20:  # gap between the two world shots: hold
                return x1, y1, z1
            k = ease((t - t0) / (t1 - t0)) if t1 - t0 < 8 else clamp((t - t0) / (t1 - t0))
            # gentle ease for long segments too
            if t1 - t0 >= 8:
                k = 0.5 - 0.5 * math.cos(math.pi * k)
            return lerp(x0, x1, k), lerp(y0, y1, k), lerp(z0, z1, k)
    return _CAM[-1][1:]
