"""The twelve shots of the cartoon, each a function of global time, synced to build/timing.json."""
import math

import numpy as np
import skia

import bg
from anim import TAU, blink, idle, keys, merge, mixt, pulse, ramp, sm, springs_for, walk
from common import clamp, col, hash01, lerp, mixc, witha
from fx import (breath, crystal, draw_precip, light_rays, sparkle, timing, vignette, warm_glow, weather)
from rig import (COAT, COAT_DK, MITTEN, OL, SCARF_HI, _paint, babushka_pose, draw_babushka, draw_girl, girl_eye,
                 girl_hand, girl_mouth, girl_pose, shape)

W, H = 1080, 1920
TM = timing()
TOTAL = TM["total"]


def S(i):
    return TM["sentences"][i - 1]["start"]


def E(i):
    return TM["sentences"][i - 1]["end"]


def C(i, j):
    return TM["sentences"][i - 1]["clauses"][j - 1]["start"]


GY = 1560  # the girl's feet on the pavement (world units)
LAMPS = (-940, 60, 1020, 1980)

# arm poses (abd_u, flex_u, abd_f, flex_f)
A_REST = (0.18, 0.05, 0.12, 0.25)
A_PRAY = (0.25, 0.75, -2.45, 0.8)
A_CHEEK = (0.35, 0.6, -2.7, 0.4)
A_OUT = (1.5, 0.05, 1.6, 0.1)
A_UP = (2.45, 0.15, 2.6, 0.15)
A_HUG = (0.3, 0.95, -2.35, 1.25)
A_LEAN = (0.5, 1.25, -0.5, 1.7)
A_CATCH = (0.95, 0.5, 1.45, 0.75)
A_LOOK = (0.35, 1.1, -0.35, 2.2)


# ------------------------------------------------------------------ helpers
class Integral:
    """F(t) = integral of f from t0 (table at 600 Hz)."""

    def __init__(self, f, t0, t1):
        self.ts = np.arange(t0, t1 + 0.02, 1 / 600)
        v = np.array([f(t) for t in self.ts])
        self.F = np.concatenate([[0], np.cumsum(v[:-1]) / 600])

    def __call__(self, t):
        return float(np.interp(t, self.ts, self.F))


_ints = {}


def integral(key, f, t0, t1):
    if key not in _ints:
        _ints[key] = Integral(f, t0, t1)
    return _ints[key]


def cam(c, cx, cy, z):
    c.translate(W / 2, H / 2)
    c.scale(z, z)
    c.translate(-cx, -cy)


def view(cx, cy, z):
    hw, hh = W / 2 / z, H / 2 / z
    return cx - hw - 30, cx + hw + 30


def to_screen(cx, cy, z, x, y):
    return W / 2 + (x - cx) * z, H / 2 + (y - cy) * z


def put_girl(c, key, base, t0, t1, t, seed=0):
    """Draw the girl with spring physics + blinks. Returns (pose, x, y, scale)."""
    sp = springs_for(key, base, t0, t1, seed)
    p, x, y = base(t)
    s = p.pop("scale", 1.0)
    q = girl_pose(**p)
    for k, v in sp.at(t).items():
        if k == "spin_dir":
            q[k] = p.get(k, v)
        else:
            q[k] = p.get(k, 0.0) + v
    q["t"] = t
    q["eye_open"] = p.get("eye_open", 1.0) * blink(t, seed)
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    draw_girl(c, q)
    c.restore()
    return q, x, y, s


def local_to_world(pt, x, y, s):
    return x + pt[0] * s, y + pt[1] * s


def embank(c, t, cx, cy, z, mood="overcast", mood2=None, mk=0.0, lights=0.0, rain=0.0, snow=0.0, wet=0.6,
           lamp_lights=None, bank_lights=None):
    x0, x1 = view(cx, cy, z)
    mc = bg.mood_colors(mood, mood2, mk)
    bg.draw_embankment_world(c, x0, x1, t, mc, lights=lights, rain=rain, snow=snow, wet=wet, lamp_xs=LAMPS,
                             cam_x=cx, bank_lights=bank_lights)
    for i, lx in enumerate(LAMPS):
        if x0 - 200 < lx < x1 + 200:
            ll = lights if lamp_lights is None else lamp_lights(i)
            bg.draw_lamp(c, lx, 1100, ll, scale=1.75)
    return mc


def puff(c, t, q, x, y, s, period=2.4, phase=0.0, k=1.0, start=-1e9):
    mx, my = local_to_world(girl_mouth(q), x, y, s)
    d = 1.0 if math.sin(q["yaw"] + q["head_yaw"]) >= -0.05 else -1.0
    breath(c, t, mx + d * 10 * s, my, period=period, phase=phase, scale=s * 0.9, alpha=0.7 * k, dirx=d, start=start)


# ================================================================== A: walking in (0 – 6.3)
A0, A1 = 0.0, S(2) - 0.3


def _vA(t):
    return 520 * (1 - ramp(t, 2.6, 3.55))


def base_A(t):
    X = integral("A_x", _vA, A0 - 1, A1 + 1)
    x = -950 + X(t) - X(A0)
    v = _vA(t)
    ph = integral("A_ph", lambda u: _vA(u) / 500 * TAU, A0 - 1, A1 + 1)(t)
    amt = clamp(v / 320)
    turn = ramp(t, 3.15, 4.0)
    hop = math.sin(clamp((t - 3.55) / 0.35) * math.pi) * 22
    p = merge(idle(t, 1, 1 - amt), walk(ph, amt), dict(bob=hop))
    wave = ramp(t, 4.15, 4.55) * (1 - ramp(t, 5.75, 6.15))
    wv = (2.15, 0.3, 2.75 + 0.38 * math.sin(14 * (t - 4.2)), 0.25)
    p["armR"] = mixt(p["armR"], wv, wave)
    p["armL"] = mixt(p["armL"], (0.25, 0.25, -0.6, 0.9), wave * 0.6)
    big = ramp(t, 4.0, 4.4)
    p.update(
        yaw=lerp(1.15, 0.1, turn), head_yaw=lerp(-0.4, 0.0, turn),
        mouth_smile=lerp(0.55, 0.95, big), mouth_open=0.45 * big * (1 - ramp(t, 5.6, 6.0)),
        eye_happy=pulse(t, 4.35, 5.25, 0.08, 0.15), blush=0.55 + 0.25 * big,
        look=(lerp(-0.35, 0.0, turn), 0.0),
    )
    p["roll"] += 0.13 * ramp(t, 4.3, 4.8) * math.sin(1 + 0.6 * (t - 4.3))
    return p, x, GY


def shot_A(c, t):
    cx = keys(t, [(A0, -260.0), (3.7, 540.0)])
    cy, z = 1150.0, 0.86
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "overcast", wet=0.3)
    put_girl(c, "A", base_A, A0, A1, t, seed=1)
    c.restore()
    vignette(c, 0.25)


# ================================================================== B: cold, then light rain (6.3 – 12.9)
B0, B1 = A1, S(3) - 0.3
B_RAIN = C(2, 2)


def base_B(t):
    cold = 1 - ramp(t, B_RAIN - 0.2, B_RAIN + 0.4)
    ph = (t - B0) * TAU * 1.7
    shiver = cold * 3.5 * math.sin(t * 95)
    p = merge(idle(t, 2), dict(bob=cold * 12 * abs(math.sin(ph))))
    p["legL"] = (0.05, cold * 0.4 * max(0.0, math.sin(ph)), 0.06)
    p["legR"] = (0.05, cold * 0.4 * max(0.0, -math.sin(ph)), 0.06)
    rub = 0.2 * math.sin(t * 17)
    armL = (0.3, 0.85, -2.25 + rub, 0.95)
    armR = (0.3, 0.85, -2.25 - rub, 0.95)
    catch = ramp(t, B_RAIN + 0.1, B_RAIN + 0.7) * (1 - ramp(t, B1 - 0.9, B1 - 0.2))
    p["armL"] = mixt(armL, A_REST, 1 - cold)
    p["armR"] = mixt(mixt(armR, A_REST, 1 - cold), A_CATCH, catch)
    drop_t = B_RAIN + 1.25
    flinch = pulse(t, drop_t, drop_t + 0.12, 0.03, 0.2)
    pout = ramp(t, drop_t + 0.15, drop_t + 0.6)
    look_up = ramp(t, B_RAIN, B_RAIN + 0.6) * (1 - ramp(t, drop_t - 0.1, drop_t + 0.3))
    sigh = pulse(t, drop_t + 1.3, drop_t + 1.9, 0.3, 0.6)
    p.update(
        yaw=-0.3, head_yaw=0.05 * math.sin(t * 1.3),
        eye_open=lerp(0.6, 1.08, 1 - cold) * (1 - 0.6 * flinch) * (1 - 0.25 * pout),
        mouth_open=cold * (0.12 + 0.07 * math.sin(t * 31)), mouth_smile=lerp(-0.05, 0.25, 1 - cold) - 1.0 * pout,
        brow_sad=0.5 * cold + 0.9 * pout, blush=0.75, nose_red=0.15,
        look=(0.15 + 0.2 * catch, -0.75 * look_up + 0.45 * pout * catch),
    )
    p["pitch"] = 0.28 * look_up - 0.12 * pout - 0.06 * sigh
    p["bob"] += -8 * flinch - 6 * sigh
    p["roll"] += 0.06 * pout
    return p, 540 + shiver, GY


def shot_B(c, t):
    z = keys(t, [(B0, 1.5), (B1, 1.62)])
    cx, cy = 540.0 + 15 * math.sin(t * 0.4), keys(t, [(B0, 1000.0), (B1, 990.0)])
    rain, _, _ = weather(t)
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "overcast", "rain", ramp(t, B_RAIN - 1, B_RAIN + 1.5), rain=rain, wet=0.4 + 0.4 * rain)
    q, x, y, s = put_girl(c, "B", base_B, B0, B1, t, seed=2)
    cold = 1 - ramp(t, B_RAIN - 0.2, B_RAIN + 0.4)
    puff(c, t, q, x, y, s, period=1.5, k=0.6 + 0.4 * cold)
    # the raindrop landing on her mitten
    drop_t = B_RAIN + 1.25
    hx, hy = local_to_world(girl_hand(q, 1), x, y, s)
    if drop_t - 0.5 < t < drop_t:
        k = (t - (drop_t - 0.5)) / 0.5
        dy = lerp(-700, -30, k * k)
        c.drawLine(hx, hy + dy - 40, hx, hy + dy, _paint(col("#dceaf7", 0.9), "stroke", 7))
    if drop_t <= t < drop_t + 0.45:
        k = (t - drop_t) / 0.45
        for j in range(6):
            a = -math.pi / 2 + (j - 2.5) * 0.45
            r = 15 + 60 * k
            c.drawCircle(hx + math.cos(a) * r, hy - 30 + math.sin(a) * r + 90 * k * k, 6 * (1 - k) + 1,
                         _paint(col("#dceaf7", 0.9 * (1 - k))))
    c.restore()
    draw_precip(c, t, amount=0.9, cam_dx=cx * z)
    vignette(c, 0.3)


# ================================================================== C: praying day and night (12.9 – 16.0)
C0, C1 = B1, S(4) - 0.3


def base_C(t):
    p = merge(idle(t, 3, 0.6))
    p.update(armL=A_PRAY, armR=A_PRAY, eye_open=0.0, brow_sad=0.7, blush=0.6,
             mouth_o=0.22 + 0.16 * abs(math.sin(t * 9.0)), mouth_smile=0.1,
             pitch=-0.1 + 0.07 * math.sin(t * 7.0), scale=1.25)
    p["roll"] += 0.06 * math.sin(t * 1.9)
    p["lean"] += 0.015 * math.sin(t * 3.5)
    return p, 540, 2020


def shot_C(c, t):
    k = (t - C0) / (C1 - C0)
    z = lerp(1.0, 1.1, sm(k))
    c.save()
    c.translate(540, 1000)
    c.scale(z, z)
    c.translate(-540, -1000)
    day = (t - C0) / 1.25 + 0.15
    night = bg.draw_room(c, t * 3, day, 8 + (t - C0) * 2.4)
    put_girl(c, "C", base_C, C0, C1, t, seed=3)
    if night > 0.01:
        c.drawRect(skia.Rect(-100, -100, W + 100, H + 100),
                   skia.Paint(Color4f=mixc(col("#ffffff"), col("#5b64a8"), 0.55 * night), BlendMode=skia.BlendMode.kMultiply))
    bg.draw_room_front(c, t, night)
    c.restore()
    vignette(c, 0.3)


# ================================================================== D: rain turns to snow (16.0 – 25.0)
D0, D1 = C1, S(5) - 0.15
D_UP0, D_UP1 = C(4, 2) + 0.5, C(4, 3) + 0.4  # camera tilts up to the sky
D_DN0, D_DN1 = C(4, 4) + 0.3, C(4, 4) + 1.6  # and back down to her face


def base_D(t):
    lift = ramp(t, C(4, 2) - 0.2, C(4, 2) + 1.0)
    wow = ramp(t, D_DN1 - 0.2, D_DN1 + 0.5)
    kick = pulse(t, D0 + 0.9, D0 + 1.3, 0.2, 0.25)
    p = merge(idle(t, 4))
    p["armL"] = mixt(A_HUG, (0.4, 0.7, -2.2, 0.9), wow)
    p["armR"] = mixt(A_HUG, (0.4, 0.7, -2.2, 0.9), wow)
    p["legR"] = (0.35 * kick * math.sin((t - D0) * 14), 0.3 * kick, 0.06)
    p.update(
        yaw=-0.2, head_yaw=0.1 * (1 - lift),
        eye_open=lerp(0.65, 1.0, lift) + 0.3 * wow, sparkle=wow, brow=wow, brow_sad=0.6 * (1 - lift),
        mouth_smile=lerp(-0.35, 0.2, lift), mouth_o=0.7 * wow * (1 - ramp(t, D1 - 0.4, D1)),
        look=(0.1 * (1 - lift), lerp(0.55, -0.85, lift)), blush=0.6 + 0.2 * wow,
    )
    p["pitch"] = lerp(-0.18, 0.3, lift) + 0.05 * wow
    p["bob"] += 6 * wow * abs(math.sin(t * 9))
    p["breathe"] += 1.5 * math.sin(t * 2.2) * (1 - lift)
    return p, 540, GY


def shot_D(c, t):
    up = ramp(t, D_UP0, D_UP1) * (1 - ramp(t, D_DN0, D_DN1))
    z = lerp(1.3, 1.05, up) + 0.2 * ramp(t, D_DN0, D_DN1) + 0.05 * ramp(t, D_DN1, D1)
    cy = lerp(1060.0, -320.0, up) - 80 * ramp(t, D_DN0, D_DN1)
    cx = 540.0
    rain, snow, m = weather(t)
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "rain", "snow", m, rain=rain, snow=0.0, wet=0.8)
    q, x, y, s = put_girl(c, "D", base_D, D0, D1, t, seed=4)
    c.restore()
    draw_precip(c, t, amount=1.0, cam_dy=cy * z * 0.6, n=200)
    vignette(c, 0.3)


# ================================================================== E: the gasp and the spin (25.0 – 34.2)
E0, E1 = D1, S(6)
E_JUMP = C(5, 2) - 0.6
E_SPIN = C(5, 2)
E_UP = C(5, 3)
E_SLOW = E(5) - 0.3
_E_NORM = []


def _wE(t):
    """Spin speed, scaled so the spin ends facing the camera again."""
    if not _E_NORM:
        tot = Integral(_wE_raw, E0 - 1, E1 + 1)(E1 + 1)
        _E_NORM.append(round(tot / TAU) * TAU / tot)
    return _wE_raw(t) * _E_NORM[0]


def _wE_raw(t):
    return 7.2 * ramp(t, E_SPIN - 0.1, E_SPIN + 0.6) * (1 - 0.3 * ramp(t, E_UP, E_UP + 0.6)) * (1 - ramp(t, E_SLOW - 0.4, E_SLOW + 1.4))


def base_E(t):
    yaw = integral("E_yaw", _wE, E0 - 1, E1 + 1)(t)
    w = _wE(t)
    spin = clamp(w / 5)
    excite = ramp(t, E0 + 0.5, E0 + 0.7) * (1 - ramp(t, E_JUMP - 0.15, E_JUMP))
    pre = pulse(t, E_JUMP - 0.12, E_JUMP, 0.08, 0.06)
    air = clamp((t - E_JUMP) / 0.5)
    jump = 4 * air * (1 - air) * 150 if 0 < air < 1 else 0.0
    p = merge(idle(t, 5))
    arms = mixt(A_CHEEK, A_UP, ramp(t, E_JUMP - 0.05, E_JUMP + 0.12))
    arms = mixt(arms, A_OUT, ramp(t, E_SPIN, E_SPIN + 0.4))
    arms = mixt(arms, A_UP, ramp(t, E_UP - 0.1, E_UP + 0.6) * (1 - ramp(t, E_SLOW, E_SLOW + 0.8)))
    arms = mixt(arms, (0.3, 0.6, -2.4, 0.9), ramp(t, E_SLOW + 0.6, E_SLOW + 1.4))
    flap = 0.1 * math.sin(t * 6) * spin
    p["armL"] = (arms[0] + flap, arms[1], arms[2] + flap, arms[3])
    p["armR"] = (arms[0] - flap, arms[1], arms[2] - flap, arms[3])
    st = yaw * 1.0
    p["legL"] = (0.15 * math.sin(st) * spin, 0.5 * max(0.0, math.sin(st)) * spin + 0.8 * (0 < air < 1), 0.08)
    p["legR"] = (-0.15 * math.sin(st) * spin, 0.5 * max(0.0, -math.sin(st)) * spin + 0.8 * (0 < air < 1), 0.08)
    gasp = 1 - ramp(t, E_JUMP - 0.1, E_JUMP + 0.1)
    happy = ramp(t, E_JUMP - 0.1, E_JUMP + 0.1)
    dizzy = ramp(t, E_SLOW + 0.4, E_SLOW + 1.2)
    p.update(
        yaw=yaw + 0.15, eye_open=1.25 * gasp + (1 - gasp), eye_happy=happy, sparkle=gasp,
        mouth_o=gasp, mouth_open=0.7 * happy, mouth_smile=0.4 + 0.6 * happy, brow=gasp, blush=0.6 + 0.3 * happy,
        look=(0, -0.6 * gasp),
    )
    p["pitch"] = 0.25 * gasp + 0.22 * spin + 0.1 * happy * (1 - spin)
    p["bob"] += 18 * abs(math.sin((t - E0) * TAU * 2.2)) * excite + jump + 12 * abs(math.sin(st)) * spin
    p["squash"] = 0.07 * pre - 0.03 * (0 < air < 1)
    p["roll"] += 0.13 * math.sin(t * 5.5) * dizzy + 0.05 * spin * math.sin(yaw)
    p["head_yaw"] = 0.25 * math.sin(t * 2.2) * dizzy
    return p, 540, GY


def shot_E(c, t):
    z = keys(t, [(E0, 1.5), (E_JUMP - 0.3, 1.45), (E_SPIN + 1.0, 0.95), (E_SLOW, 0.9), (E1, 1.05)])
    cy = keys(t, [(E0, 990.0), (E_JUMP - 0.3, 1000.0), (E_SPIN + 1.0, 1130.0), (E1, 1080.0)])
    cx = 540 + 40 * math.sin((t - E0) * 0.7) * ramp(t, E_SPIN, E_SPIN + 1)
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "snow", snow=0.3, wet=0.6)
    put_girl(c, "E", base_E, E0, E1, t, seed=5)
    c.restore()
    sw = integral("E_swirl", lambda u: _wE(u) / 7.2, E0 - 1, E1 + 1)(t)
    gx, gy = to_screen(cx, cy, z, 540, GY - 500)
    draw_precip(c, t, mode="snow", swirl=sw * 1.2, cx=gx, cy=gy, n=180, size=1.1)
    vignette(c, 0.22)


# ================================================================== F: the Neva swallows the snow (34.2 – 44.3)
F0, F1 = E1, S(7) - 0.2
F_X = C(6, 3) - 0.6  # crossfade to the water close-up


def base_F(t):
    p = merge(idle(t, 6, 0.7))
    tap = 0.12 * max(0.0, math.sin(t * 5.0))
    p.update(yaw=math.pi + 0.12 * math.sin(t * 0.5), armL=A_LEAN, armR=A_LEAN, legR=(-0.2, 0.55 + tap, 0.02),
             heelR=1.0, legL=(0.02, 0.0, 0.05))
    p["roll"] += 0.09 * math.sin(t * 0.8)
    p["pitch"] = -0.15
    return p, 540, 1480


def shot_F_embank(c, t):
    k = (t - F0) / (F_X + 0.6 - F0)
    z = lerp(1.25, 1.75, sm(k))
    cy = lerp(1050.0, 800.0, sm(k))
    cx = 540.0
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "snow", snow=0.4, wet=0.6)
    q, x, y, s = put_girl(c, "F", base_F, F0, F1, t, seed=6)
    c.restore()
    draw_precip(c, t, mode="snow", n=150)
    vignette(c, 0.25)


def shot_F_water(c, t):
    mc = bg.mood_colors("snow")
    drift = (t - F_X) * 18
    c.save()
    c.translate(0, -drift)
    bg.draw_water_close(c, t, mc)
    c.restore()
    # flakes that fall onto the water and vanish with a ring and a sinking glow
    for i in range(46):
        T = F_X - 1.5 + i * 0.16 + 0.12 * hash01(i, 1)
        lx = 80 + hash01(i, 2) * 920
        ly = 250 + hash01(i, 3) * 1250 - drift
        r = 9 + 9 * hash01(i, 4)
        if T - 2.4 < t < T:
            k = (t - (T - 2.4)) / 2.4
            fx_ = lx + 30 * math.sin(t * 1.3 + i)
            fy = ly - (1 - k) * 900
            if r > 15:
                crystal(c, fx_, fy, r * 1.4, rot=t * 0.8 + i, alpha=0.95)
            else:
                c.drawCircle(fx_, fy, r, _paint(col("#ffffff", 0.95)))
                c.drawCircle(fx_, fy, r, _paint(col("#9aa9c6", 0.7), "stroke", 2))
        if T <= t < T + 1.8:
            k = (t - T) / 1.8
            rx = 12 + 110 * k
            c.drawOval(skia.Rect(lx - rx, ly - rx * 0.33, lx + rx, ly + rx * 0.33),
                       _paint(col("#f2f6fb", 0.75 * (1 - k)), "stroke", 4 * (1 - k) + 1))
            gy = ly + 120 * k
            c.drawCircle(lx, gy, r * (1 - 0.6 * k), _paint(col("#ffffff", 0.55 * (1 - k))))
    # the hero flake, like an unfinished sentence sinking into the heart
    T = C(6, 4) + 0.5
    if T - 3.0 < t:
        k = clamp((t - (T - 3.0)) / 3.0)
        fx_ = 540 + 50 * math.sin(t * 1.1)
        fy = lerp(-120, 860, k) - drift * 0.3
        sink = clamp((t - T) / 2.6)
        if sink <= 0:
            crystal(c, fx_, fy, 46, rot=t * 0.5, alpha=1.0)
        else:
            gy = 860 - drift * 0.3 + 380 * sm(sink)
            a = 1 - sink
            sh = skia.GradientShader.MakeRadial(skia.Point(540, gy), 90 * (1 - 0.5 * sink),
                                                [col("#ffffff", 0.8 * a).toColor(), col("#dce8ff", 0).toColor()])
            c.drawCircle(540, gy, 90, skia.Paint(Shader=sh))
            crystal(c, 540, gy, 46 * (1 - 0.6 * sink), rot=t * 0.5, alpha=a * 0.85)
            for j in range(3):
                kk = clamp((t - T - j * 0.45) / 1.8)
                if 0 < kk < 1:
                    rx = 30 + 220 * kk
                    yy = 860 - drift * 0.3
                    c.drawOval(skia.Rect(540 - rx, yy - rx * 0.3, 540 + rx, yy + rx * 0.3),
                               _paint(col("#ffffff", 0.7 * (1 - kk)), "stroke", 5 * (1 - kk) + 1))
    vignette(c, 0.4, "#141a2c")


def shot_F(c, t):
    if t < F_X:
        shot_F_embank(c, t)
    elif t >= F_X + 0.6:
        shot_F_water(c, t)
    else:
        shot_F_embank(c, t)
        c.saveLayerAlpha(None, int(255 * sm((t - F_X) / 0.6)))
        shot_F_water(c, t)
        c.restore()


# ================================================================== G: face close-up, lashes and red nose (44.3 – 52.2)
G0, G1 = F1, S(8) - 0.2
G_DROP = C(7, 3)
G_NOSE = C(7, 4)


def base_G(t):
    p = merge(idle(t, 7, 0.6))
    drops = ramp(t, G_DROP, G_DROP + 2.2)
    nose = ramp(t, G_NOSE - 0.1, G_NOSE + 1.4)
    look_lash = pulse(t, G_DROP + 0.2, G_DROP + 1.6, 0.4, 0.5)
    slow_blink = pulse(t, G_DROP + 1.9, G_DROP + 2.1, 0.25, 0.3)
    scrunch = pulse(t, G_NOSE + 0.8, G_NOSE + 1.5, 0.2, 0.4)
    giggle = pulse(t, G_NOSE + 1.0, E(7) + 0.4, 0.2, 0.4)
    p.update(
        yaw=0.12 * math.sin(t * 0.5) - 0.05, head_yaw=0.08 * math.sin(t * 0.37 + 1),
        drops=drops, nose_red=0.1 + 0.9 * nose, blush=0.55 + 0.4 * nose,
        eye_open=(1.0 - 0.75 * slow_blink) * (1 - 0.45 * scrunch), eye_happy=0.0,
        look=(0.25 * math.sin(t * 0.6) * (1 - look_lash), -0.55 * look_lash + 0.1 * scrunch),
        mouth_smile=0.3 + 0.55 * giggle, mouth_open=0.3 * giggle * abs(math.sin(t * 8)),
        brow=0.4 * look_lash, armL=A_REST, armR=A_REST,
    )
    p["pitch"] = 0.08 * math.sin(t * 0.7) + 0.1 * look_lash
    p["roll"] += 0.05 * math.sin(t * 0.9) - 0.06 * giggle
    p["bob"] += 6 * scrunch + 5 * giggle * abs(math.sin(t * 8))
    return p, 520, 0


def shot_G(c, t):
    mc = bg.mood_colors("snow")
    bg.grad_rect(c, skia.Rect(0, 0, W, H), mixc(mc[0], mc[1], 0.4), mixc(mc[2], mc[3], 0.3))
    # out-of-focus city: soft bands and bokeh
    c.drawRect(skia.Rect(0, 1150, W, H), _paint(mixc(bg.GRANITE, mc[3], 0.35)))
    for i in range(16):
        bx = (hash01(i, 1) * 1400 - 160 + (t - G0) * 12 * (0.5 + hash01(i, 2))) % 1400 - 160
        by = 300 + hash01(i, 3) * 900
        br = 50 + 90 * hash01(i, 4)
        warm = hash01(i, 5) < 0.5
        c.drawCircle(bx, by, br, _paint(col("#ffe0a8" if warm else "#e8eef8", 0.16 + 0.1 * hash01(i, 6))))
    z = lerp(2.95, 3.25, sm((t - G0) / (G1 - G0)))
    c.save()
    c.translate(520, 860 + 762 * z)
    c.scale(z, z)
    c.translate(-520, 0)
    q, x, y, s = put_girl(c, "G", base_G, G0, G1, t, seed=7)
    puff(c, t, q, x, y, s, period=2.2, phase=0.6)
    # flakes settling on her lashes, then melting into droplets
    drops = q["drops"]
    for side in (-1, 1):
        ex, ey = local_to_world(girl_eye(q, side), x, y, s)
        for j in range(2):
            T = G_DROP - 1.3 + j * 0.7 + side * 0.2
            if t > T - 1.0:
                k = clamp((t - (T - 1.0)) / 1.0)
                fy = lerp(ey - 160, ey - 22, sm(k))
                fx_ = ex + side * (8 + 10 * j) + 12 * (1 - k) * math.sin(t * 3)
                a = 1 - drops
                if a > 0.02:
                    crystal(c, fx_, fy, 9 - 2 * j, rot=t + j, alpha=a, w=1.6)
    c.restore()
    # big soft foreground flakes
    for i in range(26):
        sp = 60 + 60 * hash01(i, 1)
        yy = (hash01(i, 2) * 2200 + (t - G0) * sp) % 2200 - 140
        xx = hash01(i, 3) * W + 40 * math.sin(t * 0.8 + i)
        r = 10 + 22 * hash01(i, 4)
        c.drawCircle(xx, yy, r, _paint(col("#ffffff", 0.35 + 0.35 * hash01(i, 5))))
    vignette(c, 0.3)


# ================================================================== H: flakes melt into dark spots (52.2 – 60.3)
H0, H1 = G1, S(9) - 0.2
H_REAL = C(8, 3)


def base_H(t):
    p = merge(idle(t, 8))
    tap = pulse(t, H0 + 0.8, H0 + 3.4, 0.2, 0.3)
    hop = clamp((t - (H0 + 4.2)) / 0.45)
    jump = 4 * hop * (1 - hop) * 60 if 0 < hop < 1 else 0.0
    p["heelR"] = tap * (0.5 + 0.5 * math.sin(t * 9))
    p["legR"] = (0.08 * tap, 0.15 * tap * max(0.0, math.sin(t * 9)), 0.07)
    p["legL"] = (-0.04, 0.0, 0.05)
    p["bob"] += jump
    p.update(yaw=keys(t, [(H0, 0.35), (H0 + 4.0, 0.35), (H0 + 5.0, -0.3), (H1, -0.25)]), armL=A_REST, armR=A_REST)
    return p, 540, GY


def _flake_H(i):
    T = H0 - 0.6 + i * 0.13
    lx = 280 + hash01(i, 11) * 520
    ly = 1500 + hash01(i, 12) * 330
    if abs(lx - 540) < 75 and ly < 1600:
        lx += 150 if lx > 540 else -150
    return T, lx, ly


def shot_H(c, t):
    k = (t - H0) / (H1 - H0)
    z = lerp(2.15, 1.9, sm(k))
    cy = lerp(1490.0, 1420.0, sm(clamp((t - H_REAL) / 2.5)))
    cx = 540.0 + 10 * math.sin(t * 0.3)
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "snow", snow=0.0, wet=0.7)
    real = ramp(t, H_REAL, H_REAL + 0.6)
    # melt spots under the flakes (drawn on the ground, before the girl)
    for i in range(60):
        T, lx, ly = _flake_H(i)
        if T <= t < T + 6:
            age = t - T
            grow = sm(age / 0.7)
            fade = 1 - sm((age - 2.5) / 3.5)
            rx = (10 + 16 * hash01(i, 13)) * (0.4 + 0.6 * grow)
            c.drawOval(skia.Rect(lx - rx, ly - rx * 0.42, lx + rx, ly + rx * 0.42),
                       _paint(col("#2a2730", 0.75 * fade)))
            c.drawOval(skia.Rect(lx - rx * 0.5, ly - rx * 0.32, lx - rx * 0.1, ly - rx * 0.12),
                       _paint(col("#ffffff", 0.25 * fade)))
    q, x, y, s = put_girl(c, "H", base_H, H0, H1, t, seed=8)
    # falling flakes in front
    for i in range(60):
        T, lx, ly = _flake_H(i)
        if T - 1.6 < t < T:
            kk = (t - (T - 1.6)) / 1.6
            fx_ = lx + 14 * math.sin(t * 2 + i) * (1 - kk)
            fy = ly - 520 * (1 - kk)
            r = 6 + 4 * hash01(i, 14)
            c.drawCircle(fx_, fy, r, _paint(col("#ffffff", 0.95)))
            c.drawCircle(fx_, fy, r, _paint(col("#9aa9c6", 0.6), "stroke", 1.5))
        if T <= t < T + 6 and real > 0 and hash01(i, 15) < 0.35:
            tw = 0.5 + 0.5 * math.sin(t * 5 + i * 2)
            sparkle(c, lx + 8, ly - 6, 14 * tw * real, alpha=0.9 * real * (1 - sm((t - T - 4) / 2)))
    c.restore()
    draw_precip(c, t, mode="snow", n=70, size=1.3)
    vignette(c, 0.3)


# ================================================================== I: the babushka (60.3 – 70.6)
I0, I1 = H1, S(10) - 0.35
I_CLUTCH = C(9, 2)
I_THINK = C(9, 3)
I_SMILE = C(9, 4)


def _vI(t):
    stop = ramp(t, I_CLUTCH + 1.0, I_CLUTCH + 2.0)
    go = ramp(t, I1 - 1.5, I1 - 0.8)
    return -280 * (1 - stop) - 300 * go


def base_I_girl(t):
    w = 4.6
    yaw = (t - I0) * w + 0.5
    p = merge(idle(t, 9))
    st = yaw
    p["legL"] = (0.15 * math.sin(st), 0.45 * max(0.0, math.sin(st)), 0.08)
    p["legR"] = (-0.15 * math.sin(st), 0.45 * max(0.0, -math.sin(st)), 0.08)
    p["bob"] += 10 * abs(math.sin(st))
    up = 0.5 + 0.5 * math.sin(t * 0.9)
    p.update(yaw=yaw, armL=mixt(A_OUT, A_UP, up), armR=mixt(A_OUT, A_UP, up), eye_happy=1.0, mouth_open=0.6,
             mouth_smile=1.0, pitch=0.2, blush=0.8, scale=0.6)
    return p, 790, 1270


def babushka_I(t):
    X = integral("I_x", _vI, I0 - 1, I1 + 1)
    x = 1480 + X(t)
    v = _vI(t)
    ph = integral("I_ph", lambda u: abs(_vI(u)) / 330 * TAU, I0 - 1, I1 + 1)(t)
    look = ramp(t, I_CLUTCH + 0.8, I_CLUTCH + 1.6) * (1 - ramp(t, I1 - 1.6, I1 - 0.9))
    shake = pulse(t, I_THINK + 0.2, I_THINK + 2.3, 0.3, 0.4)
    smile = ramp(t, I_SMILE, I_SMILE + 0.7)
    chuckle = pulse(t, I_SMILE + 0.4, I_SMILE + 1.5, 0.2, 0.3)
    p = babushka_pose(
        yaw=-1.0, head_yaw=1.55 * look + 0.32 * shake * math.sin((t - I_THINK) * 9), walk=ph,
        walking=clamp(abs(v) / 200), clutch=ramp(t, I_CLUTCH, I_CLUTCH + 0.6),
        brow=ramp(t, I_THINK - 0.2, I_THINK + 0.3) * (1 - 0.6 * smile), smile=-0.3 * (1 - smile) * look + smile,
        eye_happy=smile * 0.9, eye_open=1.0 + 0.15 * look * (1 - smile), blush=0.6 + 0.3 * smile,
        head_shake=shake * math.sin((t - I_THINK) * 9) + chuckle * math.sin(t * 20) * 0.4, t=t,
        look=(0.5 * look, 0.0),
    )
    bob = 6 * chuckle * abs(math.sin(t * 14))
    return p, x, 1830 - bob


def shot_I(c, t):
    bx = babushka_I(t)[1]
    smile_push = ramp(t, I_SMILE - 0.3, I_SMILE + 1.5) * (1 - ramp(t, I1 - 1.2, I1))
    z = lerp(0.95, 1.35, smile_push)
    cx = lerp(keys(t, [(I0, 760.0), (I_CLUTCH + 1.8, 600.0), (I1, 480.0)]), bx + 40, smile_push)
    cy = lerp(1150.0, 1050.0, smile_push)
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "snow", snow=0.2, wet=0.6)
    put_girl(c, "I", base_I_girl, I0, I1, t, seed=9)
    p, x, y = babushka_I(t)
    c.save()
    c.translate(x, y)
    c.scale(1.15, 1.15)
    draw_babushka(c, p)
    c.restore()
    breath(c, t, x - 105, y - 1.15 * 700, period=2.8, scale=0.9, alpha=0.5, dirx=-1)
    c.restore()
    draw_precip(c, t, mode="snow", n=150, cam_dx=cx * z)
    vignette(c, 0.25)


# ================================================================== J: nobody would really blame her (70.6 – 77.8)
J0, J1 = I1, S(11) - 0.35


def base_J(t):
    w = 5.0 * ramp(t, J0 - 0.5, J0 + 0.3)
    yaw = integral("J_yaw", lambda u: 5.0, J0 - 1, J1 + 1)(t) + 0.3
    p = merge(idle(t, 10))
    st = yaw
    p["legL"] = (0.15 * math.sin(st), 0.45 * max(0.0, math.sin(st)), 0.08)
    p["legR"] = (-0.15 * math.sin(st), 0.45 * max(0.0, -math.sin(st)), 0.08)
    p["bob"] += 12 * abs(math.sin(st))
    up = ramp(t, C(10, 3), C(10, 3) + 0.8)
    a = mixt(A_OUT, A_UP, up)
    fl = 0.12 * math.sin(t * 5)
    p.update(yaw=yaw, armL=(a[0] + fl, a[1], a[2] + fl, a[3]), armR=(a[0] - fl, a[1], a[2] - fl, a[3]),
             eye_happy=1.0, mouth_open=0.55, mouth_smile=1.0, pitch=0.22, blush=0.8)
    return p, 540, GY


def shot_J(c, t):
    k = sm((t - J0) / (J1 - J0))
    z = lerp(0.82, 0.6, k)
    cy = lerp(1120.0, 960.0, k)
    cx = 540.0
    dusk = ramp(t, J0, J0 + 3.0) * 0.75

    def lamp_on(i):
        order = {1: 0, 2: 1, 0: 2, 3: 3}[i]
        return ramp(t, C(10, 1) + 0.35 * order, C(10, 1) + 0.35 * order + 0.25)

    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "snow", "dusk", dusk, lights=0.0, snow=0.3, wet=0.7, lamp_lights=lamp_on,
           bank_lights=ramp(t, C(10, 1), C(10, 2)))
    q, x, y, s = put_girl(c, "J", base_J, J0, J1, t, seed=10)
    c.restore()
    sw = integral("J_swirl", lambda u: 0.6, J0 - 1, J1 + 1)(t)
    gx, gy = to_screen(cx, cy, z, 540, GY - 500)
    draw_precip(c, t, mode="snow", n=200, swirl=sw, cx=gx, cy=gy)
    vignette(c, 0.3, "#151030")


# ================================================================== K1: a snowflake lands on her mitten (77.8 – 84.4)
K0, K1 = J1, S(12) - 0.35
K_LAND = C(11, 2) + 0.6
K_HEARD = C(11, 3)


def draw_mitten(c, x, y, s, t):
    """A big red knitted mitten, palm up, seen from above (thumb to the left)."""
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    c.rotate(-8 + 2 * math.sin(t * 0.9))
    # sleeve
    sl = skia.Path()
    sl.moveTo(-190, 330)
    sl.lineTo(190, 330)
    sl.lineTo(240, 900)
    sl.lineTo(-240, 900)
    sl.close()
    shape(c, sl, COAT, ol=9)
    c.drawLine(-200, 420, 210, 420, _paint(COAT_DK, "stroke", 30, skia.Paint.kButt_Cap))
    # hand
    hand = skia.Path()
    hand.moveTo(-170, 300)
    hand.cubicTo(-200, 120, -190, -150, -150, -250)
    hand.cubicTo(-110, -360, 110, -360, 150, -250)
    hand.cubicTo(190, -150, 200, 120, 170, 300)
    hand.close()
    thumb = skia.Path()
    thumb.moveTo(-160, 120)
    thumb.cubicTo(-300, 60, -330, -110, -260, -150)
    thumb.cubicTo(-200, -185, -150, -90, -140, -10)
    thumb.close()
    shape(c, thumb, MITTEN, ol=9)
    shape(c, hand, MITTEN, ol=9)
    # knit texture: rows of little Vs
    c.save()
    c.clipPath(hand, skia.ClipOp.kIntersect, True)
    pv = _paint(col("#c23a30"), "stroke", 6)
    for row in range(-8, 7):
        yy = row * 44
        for colm in range(-5, 6):
            xx = colm * 40 + (20 if row % 2 else 0)
            pth = skia.Path()
            pth.moveTo(xx - 12, yy - 10)
            pth.lineTo(xx, yy + 10)
            pth.lineTo(xx + 12, yy - 10)
            c.drawPath(pth, pv)
    c.drawCircle(-40, -120, 120, _paint(col("#f27a6a", 0.25)))
    c.restore()
    # cuff with a white pattern band
    cuff = skia.Path()
    cuff.addRoundRect(skia.Rect(-185, 230, 185, 350), 30, 30)
    shape(c, cuff, col("#c23a30"), ol=9)
    for k in range(-4, 5):
        xx = k * 40
        dm = skia.Path()
        dm.moveTo(xx, 262)
        dm.lineTo(xx + 16, 290)
        dm.lineTo(xx, 318)
        dm.lineTo(xx - 16, 290)
        dm.close()
        c.drawPath(dm, _paint(col("#fff6ec")))
    c.restore()


def shot_K1(c, t):
    k = (t - K0) / (K1 - K0)
    mc = bg.mood_colors("dusk", "warm", 0.3 + 0.4 * k)
    bg.grad_rect(c, skia.Rect(0, 0, W, H), mixc(mc[0], col("#3d3a66"), 0.3), mixc(mc[1], col("#7a6a8a"), 0.4))
    for i in range(18):
        bx = (hash01(i, 1) * 1300 - 110 + (t - K0) * 9 * (0.5 + hash01(i, 2))) % 1300 - 110
        by = 150 + hash01(i, 3) * 1300
        br = 50 + 100 * hash01(i, 4)
        c.drawCircle(bx, by, br, _paint(col("#ffd28a" if i % 3 else "#f4dcff", 0.13 + 0.12 * hash01(i, 5))))
    # soft distant snow
    for i in range(60):
        yy = (hash01(i, 2) * 2100 + (t - K0) * (40 + 40 * hash01(i, 1))) % 2100 - 100
        xx = hash01(i, 3) * W + 20 * math.sin(t + i)
        c.drawCircle(xx, yy, 3 + 5 * hash01(i, 4), _paint(col("#ffffff", 0.45)))
    s = lerp(1.05, 1.18, sm(k))
    breathe = 10 * math.sin(t * 1.6)
    mx, my = 540, 1180 + breathe
    draw_mitten(c, mx, my, s, t)
    # the crystal: drifts down, lands, glints when the prayer is heard
    fall_k = clamp((t - K0) / (K_LAND - K0))
    land_x, land_y = mx + 10 * s, my - 120 * s
    fx_ = lerp(760, land_x, sm(fall_k)) + 70 * math.sin(fall_k * 5.5) * (1 - fall_k)
    fy = lerp(-150, land_y, fall_k ** 0.85)
    rot = (t - K0) * 0.9 * (1 - 0.8 * ramp(t, K_LAND - 0.3, K_LAND + 0.3))
    settle = ramp(t, K_LAND, K_LAND + 0.4)
    heard = ramp(t, K_HEARD, K_HEARD + 0.5)
    if heard > 0:
        sh = skia.GradientShader.MakeRadial(skia.Point(fx_, fy), 330,
                                            [col("#fff2c4", 0.55 * heard).toColor(), col("#fff2c4", 0).toColor()])
        c.drawCircle(fx_, fy, 330, skia.Paint(Shader=sh))
        for j in range(6):
            a = j * math.pi / 3 + t * 0.4
            r = 170 + 30 * math.sin(t * 3 + j)
            tw = 0.5 + 0.5 * math.sin(t * 4 + j * 1.3)
            sparkle(c, fx_ + math.cos(a) * r, fy + math.sin(a) * r * 0.8, 26 * tw * heard, alpha=heard)
    crystal(c, fx_, fy, 70 * (1 - 0.06 * settle), rot=rot, alpha=1.0, w=6)
    vignette(c, 0.35, "#1a1230")


# ================================================================== K2: the world answers (84.4 – 95.5)
K2_0, K2_1 = K1, S(13) - 0.65
K2_UP = C(12, 2)
K2_HUG = C(12, 3)


def base_K2(t):
    p = merge(idle(t, 11))
    up = ramp(t, K2_UP - 0.3, K2_UP + 1.2)
    hug = ramp(t, K2_HUG - 0.2, K2_HUG + 0.8)
    a = mixt(A_LOOK, A_REST, up)
    p["armR"] = mixt(a, A_HUG, hug)
    p["armL"] = mixt(A_REST, A_HUG, hug)
    p.update(
        yaw=-0.2 + 0.15 * up, head_yaw=-0.1 * (1 - up),
        look=(0.35 * (1 - up), 0.5 * (1 - up) - 0.75 * up * (1 - hug)),
        mouth_smile=0.55 + 0.4 * hug, mouth_open=0.25 * up * (1 - hug) + 0.15 * hug,
        eye_open=1.0 + 0.15 * up * (1 - hug), eye_happy=hug, blush=0.6 + 0.3 * up,
    )
    p["pitch"] = -0.12 * (1 - up) + 0.3 * up - 0.15 * hug
    p["roll"] += 0.09 * math.sin((t - K2_HUG) * 2.2) * hug
    p["lean"] += 0.03 * math.sin((t - K2_HUG) * 2.2) * hug
    return p, 540, GY


def shot_K2(c, t):
    k = sm((t - K2_0) / (K2_1 - K2_0))
    z = lerp(1.45, 1.75, k)
    cx, cy = 540.0, lerp(1000.0, 920.0, k)
    warm = ramp(t, K2_UP - 0.5, K2_UP + 2.5)
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "dusk", "warm", 0.3 + 0.7 * warm, lights=0.8 * (1 - warm) + 0.3, snow=0.3, wet=0.6)
    q, x, y, s = put_girl(c, "K2", base_K2, K2_0, K2_1, t, seed=12)
    hold = 1 - ramp(t, K2_UP - 0.2, K2_UP + 0.6)
    if hold > 0.01:
        hx, hy = local_to_world(girl_hand(q, 1), x, y, s)
        crystal(c, hx, hy - 30, 20, rot=0.3, alpha=hold, w=3)
    puff(c, t, q, x, y, s, period=2.6, k=0.6)
    c.restore()
    light_rays(c, t, warm, x=820, y=-60)
    warm_glow(c, warm * 0.8, x=820, y=0)
    draw_precip(c, t, mode="snow", n=170, warm=warm)
    vignette(c, 0.25, "#2a1830")


# ================================================================== L: even if it is just a snowfall (95.5 – end)
L0, L1 = K2_1, TOTAL


def base_L(t):
    p = merge(idle(t, 12))
    open_ = ramp(t, L0 + 0.3, C(13, 1) + 0.5)
    a = mixt(A_REST, (2.25, 0.3, 2.35, 0.25), open_)
    fl = 0.05 * math.sin(t * 1.4)
    p.update(yaw=0.05 + 0.25 * sm((t - L0) / (L1 - L0)), armL=(a[0] + fl, a[1], a[2], a[3]),
             armR=(a[0] - fl, a[1], a[2], a[3]), eye_happy=open_, mouth_open=0.45 * open_, mouth_smile=0.9,
             blush=0.75)
    p["pitch"] = 0.28 * open_
    p["roll"] += 0.06 * math.sin(t * 0.9)
    return p, 540, GY


def shot_L(c, t):
    k = sm((t - L0) / (L1 - L0))
    z = lerp(0.95, 0.74, k)
    cy = lerp(1120.0, 980.0, k)
    cx = 540.0
    c.save()
    cam(c, cx, cy, z)
    embank(c, t, cx, cy, z, "warm", lights=0.35, snow=0.3, wet=0.5)
    put_girl(c, "L", base_L, L0, L1, t, seed=13)
    c.restore()
    light_rays(c, t, 1.0, x=820, y=-60)
    warm_glow(c, 0.85, x=820, y=0)
    draw_precip(c, t, mode="snow", n=190, warm=0.8)
    vignette(c, 0.25, "#2a1830")


SHOTS = [
    (A0, A1, shot_A), (B0, B1, shot_B), (C0, C1, shot_C), (D0, D1, shot_D), (E0, E1, shot_E), (F0, F1, shot_F),
    (G0, G1, shot_G), (H0, H1, shot_H), (I0, I1, shot_I), (J0, J1, shot_J), (K0, K1, shot_K1), (K2_0, K2_1, shot_K2),
    (L0, L1 + 1, shot_L),
]


def shot_at(t):
    for a, b, fn in SHOTS:
        if t < b:
            return fn
    return SHOTS[-1][2]
