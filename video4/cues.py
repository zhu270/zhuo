"""Story beats of the picture, in seconds, for the score and the sound design. Keep in step with shots.js."""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
TIM = json.load(open(os.path.join(HERE, "build", "timing.json")))
TOTAL = TIM["total"]
TAU = 2 * math.pi


def C(s, c=1):
    return TIM["sentences"][s - 1]["clauses"][c - 1]["start"]


def E(s):
    return TIM["sentences"][s - 1]["end"]


def clamp(x, a=0.0, b=1.0):
    return min(b, max(a, x))


def sine(x):
    return -(math.cos(math.pi * x) - 1) / 2


def P(t, a, b, ease=sine):
    return ease(clamp((t - a) / (b - a)))


def rnd(i, k):  # deterministic hash in [0, 1)
    x = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return x - math.floor(x)


WARP = 5.32            # the title bursts, the camera rushes forward
TITLE_FORM = (0.6, 2.2)
LAPSE = (12.9, 16.45)  # the days and nights race by
FREEZE = 19.84         # the rain stops in mid-air
CRYSTAL = (20.2, 21.9)  # drops turn to crystals, nearest the lamp first
RELEASE = 21.96        # ... and begin to fall as snow
HOP_LAND = 26.81
BURST = 29.3           # light from her raised hands
FLAKE_LANDS = [35.0 + k * 0.125 for k in range(0, 70, 5)] + [39.6]
WORDS_FORM = 41.0
WORDS_SINK = [42.2 + 0.7 * (k + 0.5) / 8 + 0.72 for k in range(8)]
FROST = (44.7, 46.4)
MELT = (47.0, 48.5)
BREATH = [45.9, 49.7]
RED_NOSE = 49.4
SPOTS = [52.45 + k * 0.115 + 0.08 * k + (0.5 if k > 18 else 0) for k in range(26)]
MOTES = 57.25
LAMPS = [72.45 + 0.32 * k for k in range(11)]
GROW = (78.0, 81.6)
HEARD = 81.72
LIGHT = (85.0, 92.4)
ARMS = 92.2
TITLE = 95.95
DISSOLVE = 100.0


def weather(t):
    """(rain, snow) in 0..1"""
    rain = P(t, 9.55, 11.2) if t < 16.2 else 1.0
    if t >= FREEZE:
        rain = math.exp(-(t - FREEZE) / 0.25)
    snow = P(t, 22.3, 24.5) * (1 - P(t, 77.9, 78.6)) + P(t, 84.4, 85.4) * (1 - P(t, 95.6, 96.4))
    if 44.3 < t < 52.4:  # close on her face: the snow is a whisper
        snow *= 0.5
    return rain, snow


def bab_x(t):  # keep in step with S9.bx in shots.js
    if t < 61.9:
        return -0.25 + 0.77 * (61.9 - t)
    if t < 62.8:
        u = (t - 61.9) / 0.9
        return -0.6 + 0.35 * (1 - u) ** 2
    s = max(0.0, t - 69.3)
    return -0.6 - (0.77 * s * s / 1.6 if s < 0.8 else 0.308 + 0.77 * (s - 0.8))


def _spin_v(t):
    return P(t, 27.0, 28.3) * (1 - P(t, 31.9, 33.4))


_SPIN_AREA = sum(_spin_v(26.5 + (i + 0.5) / 200) for i in range(int(7.5 * 200))) / 200
_SPIN_TOTAL = TAU * 4 + 0.47


def spin_speed(t):
    """angular speed (rad/s) of her spins, weighted by how close the camera is"""
    s = _SPIN_TOTAL * _spin_v(t) / _SPIN_AREA
    s += 2.5 * 0.5 * P(t, 60.3, 61.0) * (1 - P(t, 67.8, 68.4))  # spinning in the background
    s += 2.4 * 0.6 * P(t, 70.6, 71.2) * (1 - P(t, 74.0, 76.0))  # seen from above
    return s
