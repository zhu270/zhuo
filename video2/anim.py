"""Motion helpers: keyframe curves, walk cycles, blinks, and spring physics for hair / scarf / coat.
Everything is a pure function of time (springs are precomputed per shot on a fixed 240 Hz grid),
so any worker process can render any frame and get identical results."""
import math

import numpy as np

from common import clamp, hash01, lerp

TAU = 2 * math.pi


def sm(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def ramp(t, a, b):
    """0 before a, 1 after b, smooth in between."""
    if b <= a:
        return 1.0 if t >= a else 0.0
    return sm((t - a) / (b - a))


def pulse(t, a, b, fin=0.3, fout=0.3):
    return ramp(t, a - fin, a) * (1 - ramp(t, b, b + fout))


def keys(t, ks):
    """Piecewise smooth interpolation through [(t, value), ...]; values may be tuples."""
    if t <= ks[0][0]:
        return ks[0][1]
    for (t0, v0), (t1, v1) in zip(ks, ks[1:]):
        if t <= t1:
            k = sm((t - t0) / (t1 - t0)) if t1 > t0 else 1.0
            if isinstance(v0, tuple):
                return tuple(lerp(a, b, k) for a, b in zip(v0, v1))
            return lerp(v0, v1, k)
    return ks[-1][1]


def mixt(a, b, k):
    return tuple(lerp(x, y, k) for x, y in zip(a, b))


# ------------------------------------------------------------------ blinks
def blink(t, seed=0, rate=1.0):
    """Eye openness multiplier (1 = open). Blinks every ~2.5–4.5 s, ~0.16 s long, sometimes double."""
    period = 3.4 / rate
    k = math.floor(t / period)
    out = 1.0
    for j in (k - 1, k):
        bt = j * period + hash01(j, seed, 77) * (period - 0.5)
        for d in ((0.0, 0.42) if hash01(j, seed, 78) < 0.2 else (0.0,)):
            x = (t - bt - d) / 0.17
            if 0 <= x <= 1:
                out = min(out, abs(2 * x - 1) ** 0.7)
    return out


# ------------------------------------------------------------------ cycles
def walk(ph, amt=1.0, stride=1.0):
    """Walk cycle at phase ph (radians). Returns a dict of girl pose params."""
    s = math.sin(ph)
    s2 = math.sin(ph + math.pi)
    lift_l = max(0.0, math.sin(ph - 0.6))
    lift_r = max(0.0, math.sin(ph + math.pi - 0.6))
    legL = (0.42 * s * amt * stride, 0.9 * lift_l * amt, 0.03)
    legR = (0.42 * s2 * amt * stride, 0.9 * lift_r * amt, 0.03)
    # arms counter-swing
    armL = (0.2, -0.5 * s * amt, 0.15, -0.5 * s * amt + 0.35)
    armR = (0.2, -0.5 * s2 * amt, 0.15, -0.5 * s2 * amt + 0.35)
    bob = 18 * abs(math.cos(ph)) * amt
    return dict(legL=legL, legR=legR, armL=armL, armR=armR, bob=bob, heelL=0.6 * lift_l * amt,
                heelR=0.6 * lift_r * amt, roll=0.03 * s * amt)


def idle(t, seed=0, amt=1.0):
    """Breathing and weight shift so the character never freezes."""
    b = math.sin(t * 2.2 + seed)
    w = math.sin(t * 0.9 + seed * 2)
    return dict(breathe=b * amt, bob=3 * (b + 1) * amt, roll=0.025 * w * amt, lean=0.012 * w * amt)


def merge(*ds):
    """Merge pose dicts; numeric 'bob', 'roll', 'lean', 'pitch', 'head_yaw' add up, others override."""
    out = {}
    add = ("bob", "roll", "lean", "pitch", "head_yaw", "breathe")
    for d in ds:
        for k, v in d.items():
            if k in add and k in out:
                out[k] = out[k] + v
            else:
                out[k] = v
    return out


# ------------------------------------------------------------------ springs
class Springs:
    """Secondary motion for one character over [t0, t1].

    base(t) -> (pose_dict, x, y) gives the animated base pose and root position (world units).
    Hair, locks, scarf and coat follow the root velocity and the body's spin through damped springs."""
    HZ = 240

    def __init__(self, base, t0, t1, seed=0):
        self.t0, self.t1 = t0, t1
        n = int((t1 - t0) * self.HZ) + 3
        ts = t0 + np.arange(n) / self.HZ
        yaw = np.zeros(n)
        xs = np.zeros(n)
        bob = np.zeros(n)
        for i, t in enumerate(ts):
            p, x, y = base(t)
            yaw[i] = p.get("yaw", 0.0)
            xs[i] = x
            bob[i] = p.get("bob", 0.0) - y
        dt = 1.0 / self.HZ
        w = np.gradient(yaw, dt)
        v = np.gradient(xs, dt)
        acc_v = np.gradient(np.gradient(bob, dt), dt)
        acc_x = np.gradient(v, dt)
        spin = np.clip(np.abs(w) / 7.0, 0, 1.2)
        # spring channels: name -> (target array, natural freq Hz, damping ratio)
        tgt = {
            "hair_sway": np.clip(-v / 900.0 - acc_x / 9000.0, -0.9, 0.9) + 0.02 * np.clip(acc_v / 600, -3, 3),
            "lock_sway": np.clip(-v / 700.0 - acc_x / 6000.0 + w / 12.0, -1.2, 1.2),
            "hair_flare": spin,
            "scarf_a": np.clip(-v / 500.0 - acc_x / 4000.0, -1.3, 1.3),
            "scarf_b": np.clip(-v / 600.0 - acc_x / 3500.0, -1.3, 1.3),
            "scarf_fly": np.clip(np.abs(w) / 6.0, 0, 1.0),
            "coat_flare": np.clip(np.abs(w) / 8.0, 0, 1.0),
            "coat_sway": np.clip(-v / 1200.0 - acc_x / 9000.0, -0.6, 0.6),
        }
        prm = {"hair_sway": (1.4, 0.25), "lock_sway": (2.0, 0.2), "hair_flare": (1.6, 0.45),
               "scarf_a": (1.1, 0.18), "scarf_b": (1.3, 0.16), "scarf_fly": (1.5, 0.4),
               "coat_flare": (2.2, 0.35), "coat_sway": (1.8, 0.3)}
        self.ch = {}
        for name, target in tgt.items():
            f, z = prm[name]
            om = TAU * f
            x, vx = target[0], 0.0
            out = np.empty(n)
            for i in range(n):
                a = om * om * (target[i] - x) - 2 * z * om * vx
                vx += a * dt
                x += vx * dt
                out[i] = x
            self.ch[name] = out
        # small idle flutter so the scarf/hair are never dead still
        self.spin_dir = np.where(w >= 0, 1.0, -1.0)
        self.seed = seed

    def at(self, t):
        f = (t - self.t0) * self.HZ
        i = int(clamp(math.floor(f), 0, len(self.spin_dir) - 2))
        k = clamp(f - i, 0, 1)
        out = {name: float(a[i] * (1 - k) + a[i + 1] * k) for name, a in self.ch.items()}
        out["spin_dir"] = float(self.spin_dir[i])
        wind = math.sin(t * 1.7 + self.seed) * 0.08 + math.sin(t * 3.1 + 2 * self.seed) * 0.04
        out["hair_sway"] += wind
        out["scarf_a"] += wind * 1.5
        out["scarf_b"] += wind * 1.8
        out["lock_sway"] += wind * 1.2
        return out


_cache = {}


def springs_for(key, base, t0, t1, seed=0):
    if key not in _cache:
        _cache[key] = Springs(base, t0, t1, seed)
    return _cache[key]
