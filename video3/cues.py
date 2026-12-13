"""Story beats of the picture, in seconds, for the score and the foley. Keep in step with scenes.js."""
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


DROP_ON_MITTEN = 10.86
ROOM = (12.9, 16.2)
EYES_WIDEN = 23.4
GASP = 25.05
HOP_LAND = 26.81
CRYSTAL_SINK = 42.0
LAMPS = [71.0 + k * 0.55 for k in range(6)]
MITTEN_LAND = 80.3
HEARD = 81.75
SPOT_SPARKLES = [57.3, 57.55, 57.8, 58.05, 58.3, 58.55]
GOLD = 88.9
TITLE = 96.17


def weather(t):
    """(rain, snow) in 0..1"""
    if t < 16.0:
        return P(t, 9.2, 10.6), 0.0
    m = P(t, 19.5, 22.7)
    return 1 - m, m


def girl_x(t):  # her walk in shot A
    return -640 + 570 * sine(clamp((t - 0.6) / 2.95))


def bab_x(t):  # keep in step with F.bx in scenes.js
    if t < 61.9:
        return 253.5 + 230 * (61.9 - t)
    if t < 62.8:
        u = (t - 61.9) / 0.9
        return 150 + 103.5 * (1 - u) ** 2
    s = max(0.0, t - 69.3)
    return 150 - (230 * s * s / 1.6 if s < 0.8 else 92 + 230 * (s - 0.8))


def _spin_v(t):
    return P(t, 27.0, 28.3) * (1 - P(t, 31.9, 33.4))


_SPIN_AREA = sum(_spin_v(26.5 + (i + 0.5) / 200) for i in range(int(7.5 * 200))) / 200
_SPIN_TOTAL = TAU * 4 + 0.12 + 0.35


def spin_speed(t):
    """angular speed (rad/s) of her spins, weighted by how much of the shot is on screen"""
    s = _SPIN_TOTAL * _spin_v(t) / _SPIN_AREA
    s += 2.7 * P(t, 70.6, 71.25) * (1 - P(t, 77.8, 78.4))  # dusk
    return s
