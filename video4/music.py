"""Procedural score and sound design for the WebGL film: felt piano arpeggios in D major (~72 bpm), warm pad,
celesta and bell accents on the picture's beats (crystals forming, flakes landing on the water, lamps lighting in
a cascade, the prayer heard), plus cinematic sound design (warp riser, rain freezing in mid-air, breath, wind,
footsteps, whooshes). python music.py build/music.wav build/sfx.wav"""
import math
import sys
import wave

import numpy as np

import cues as SH
from cues import weather, rnd

SR = 48000
TOTAL = SH.TOTAL
N = int(SR * (TOTAL + 0.3))
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def midi(name):
    if not isinstance(name, str):
        return name
    n, o = name[:-1], int(name[-1])
    return 12 * (o + 1) + NOTE[n]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# bass, chord tones (low to high)
CH = {
    "D": ("D2", ["A2", "D3", "F#3", "A3", "D4", "F#4"]),
    "G": ("G1", ["D2", "G2", "B2", "D3", "G3", "B3"]),
    "Bm": ("B1", ["F#2", "B2", "D3", "F#3", "B3", "D4"]),
    "A": ("A1", ["E2", "A2", "C#3", "E3", "A3", "C#4"]),
    "Em": ("E2", ["B2", "E3", "G3", "B3", "E4", "G4"]),
    "F#m": ("F#1", ["C#2", "F#2", "A2", "C#3", "F#3", "A3"]),
    "Asus": ("A1", ["E2", "A2", "D3", "E3", "A3", "D4"]),
    "Gmaj7": ("G1", ["D2", "G2", "B2", "D3", "F#3", "B3"]),
    "Dadd9": ("D2", ["A2", "D3", "E3", "F#3", "A3", "E4"]),
    "Alow": ("A0", ["E1", "A1", "E2", "A1", "E2", "A2"]),  # stays below the voice
}

# 29 bars land the home chord exactly on "哪怕只是一场雪"
BAR = (SH.C(13, 1) - 0.0) / 29
BEAT = BAR / 4
# (chord, pattern, velocity)
BARS = [
    ("Dadd9", "sparse", 0.30), ("G", "sparse", 0.32),  # 0-1 walking in
    ("Bm", "arp", 0.28), ("G", "arp", 0.28),  # 2-3 cold, light rain
    ("Em", "hold", 0.26),  # 4 prayer
    ("A", "arp", 0.28), ("Gmaj7", "hold", 0.26), ("Asus", "hold", 0.28),  # 5-7 rain turns into snow
    ("D", "arp", 0.34), ("Bm", "arp", 0.35), ("G", "arp", 0.34),  # 8-10 the spin
    ("A", "sparse", 0.27), ("Bm", "sparse", 0.26),  # 11-12 the Neva
    ("G", "sparse", 0.25), ("D", "sparse", 0.26), ("A", "sparse", 0.25),  # 13-15 lashes, red nose
    ("Gmaj7", "arp", 0.26), ("D", "arp", 0.27),  # 16-17 melting flakes
    ("Em", "light", 0.30), ("A", "light", 0.30), ("F#m", "light", 0.30),  # 18-20 the babushka
    ("Bm", "arp", 0.30), ("G", "arp", 0.31),  # 21-22 lamps on
    ("A", "hold", 0.26), ("Asus", "hold", 0.27),  # 23-24 the flake on the mitten
    ("A", "arp", 0.28), ("G", "arp", 0.31), ("A", "arp", 0.32), ("Gmaj7", "arp", 0.33),  # 25-28 the world answers
    ("Dadd9", "final", 0.34), ("Dadd9", "final", 0.0),  # 29 home
]
# melody: (bar, beat, note, beats, vel)
MEL = [
    (8, 0, "F#5", 2, 0.30), (8, 2, "A5", 1, 0.28), (8, 3, "F#5", 1, 0.26), (9, 0, "D5", 3, 0.30),
    (10, 0, "B4", 1, 0.27), (10, 1, "D5", 1, 0.28), (10, 2, "G5", 2, 0.30), (11, 0, "E5", 3, 0.24),
    (12, 2, "F#5", 2, 0.20), (13, 2, "D5", 2, 0.19), (14, 2, "A4", 2, 0.19), (15, 2, "C#5", 2, 0.18),
    (18, 0, "B4", 1, 0.25), (18, 1.5, "E5", 0.5, 0.23), (18, 2, "G5", 1, 0.25),
    (19, 0, "C#5", 1, 0.26), (19, 1.5, "E5", 0.5, 0.24), (19, 2, "A5", 1, 0.26), (20, 0, "A5", 1, 0.26),
    (20, 1.5, "F#5", 0.5, 0.24), (20, 2, "C#5", 1, 0.25), (21, 0, "D5", 1, 0.26), (21, 1, "F#5", 1, 0.25),
    (21, 2, "B4", 2, 0.25),
    (22, 0, "D5", 2, 0.26), (22, 2, "B4", 1, 0.24), (23, 0, "C#5", 3, 0.26),
    (26, 0, "B4", 1, 0.26), (26, 1, "D5", 1, 0.27), (26, 2, "G5", 2, 0.29), (27, 0, "E5", 2, 0.28),
    (27, 2, "A5", 2, 0.30), (28, 0, "F#5", 2, 0.30), (28, 2, "D5", 1, 0.27), (28, 3, "E5", 1, 0.27),
]

events = []  # (t, midi, dur, vel, inst)
pads = []  # (t0, t1, chord, vel)


def note(t, n, dur, vel, inst="piano"):
    if vel > 0:
        events.append((t, midi(n), dur, vel, inst))


HOME = SH.E(13) + 0.35  # the home chord blooms right after "哪怕只是一场雪"
for b, (ch, pat, v) in enumerate(BARS):
    t0 = b * BAR
    bass, tones = CH[ch]
    if pat == "final" and v > 0:
        # hold the breath under the last line: only a soft suspended pad and one high note
        pads.append((t0, HOME + 0.5, "Alow", 0.05))
        note(t0 + 0.05, "A6", 2.5, 0.08, "celesta")
        t0 = HOME
    pads.append((t0, t0 + BAR, ch, 0.05 if pat != "final" else 0.07))
    if pat == "sparse":
        note(t0, bass, BAR * 1.2, v)
        for k, tn in enumerate(tones[2:5]):
            note(t0 + 0.06 * k, tn, BAR, v * 0.45)
        note(t0 + 2 * BEAT, tones[5], BAR * 0.6, v * 0.5)
        note(t0 + 3 * BEAT, tones[4], BAR * 0.4, v * 0.4)
    elif pat == "arp":
        note(t0, bass, BAR * 1.1, v)
        seq = [1, 2, 3, 4, 5, 4, 3, 2]
        for k, i in enumerate(seq):
            note(t0 + k * BEAT / 2, tones[i], BEAT * 1.6, v * (0.55 if k % 2 == 0 else 0.42))
    elif pat == "hold":
        note(t0, bass, BAR * 1.3, v)
        for k, tn in enumerate(tones[1:]):
            note(t0 + 0.11 * (k + 1), tn, BAR * 1.2, v * 0.42)
        note(t0 + BAR * 0.5, midi(tones[-1]) + 12, BAR * 0.6, v * 0.3)
    elif pat == "light":
        for bt in (0, 2):
            note(t0 + bt * BEAT, bass, BEAT * 0.9, v * 0.9)
        for bt in (1, 3):
            for k, tn in enumerate(tones[3:6]):
                note(t0 + bt * BEAT + 0.01 * k, tn, BEAT * 0.35, v * 0.38)
    elif pat == "final" and v > 0:
        for k, tn in enumerate([bass] + tones):
            note(t0 + 0.07 * k, tn, 8.0, v * (0.8 if k < 2 else 0.45))
        note(t0 + 0.6, "F#5", 6.0, v * 0.7)
        for k, n in enumerate(["A6", "F#6", "D6", "A5", "E6"]):
            note(t0 + 1.0 + k * 1.0, n, 3.5, 0.12, "celesta")
        note(t0 + 3.4, "D6", 5.0, 0.13, "bell")
for bar, beat, n, beats, v in MEL:
    note(bar * BAR + beat * BEAT, n, beats * BEAT + 0.5, v)

# story accents (the picture's beats; see cues.py)
PENTA_HI = ["A5", "B5", "D6", "E6", "F#6", "A6", "B6", "D7", "E7", "F#7"]
for k in range(14):  # the first line gathers out of the dark
    note(SH.TITLE_FORM[0] + 0.12 * k + 0.05 * rnd(k, 1), PENTA_HI[(k * 3) % 10], 1.8, 0.06 + 0.03 * rnd(k, 2), "celesta")
for k in range(7):  # ... and turns into the second
    note(3.55 + 0.1 * k, PENTA_HI[9 - k], 1.4, 0.06, "celesta")
note(SH.WARP + 0.05, "D4", 5.0, 0.16, "bell")
for k in range(26):  # the drops crystallise, nearest the lamp first
    t0 = SH.CRYSTAL[0] + (SH.CRYSTAL[1] - SH.CRYSTAL[0]) * (k / 25) ** 1.3 + 0.04 * rnd(k, 3)
    note(t0, PENTA_HI[int(rnd(k, 4) * 10)], 1.8, 0.05 + 0.05 * rnd(k, 5), "celesta")
note(SH.RELEASE + 0.05, "A5", 4.0, 0.10, "bell")
for k, n in enumerate(["D6", "F#6", "A6", "D7"]):  # she gasps
    note(25.1 + k * 0.08, n, 1.5, 0.09, "celesta")
for k, n in enumerate(["D6", "E6", "F#6", "A6", "B6", "D7", "E7", "F#7"]):  # light from her hands
    note(SH.BURST + 0.03 + k * 0.07, n, 2.0, 0.09 - 0.005 * k, "celesta")
note(SH.BURST, "D5", 4.0, 0.08, "bell")
BM = ["F#5", "B5", "D6", "E6", "F#6", "B6"]
for k, t0 in enumerate(SH.FLAKE_LANDS):  # flakes land on the Neva and are gone
    note(t0, BM[int(rnd(k, 6) * 6)], 1.2, 0.045 + 0.02 * rnd(k, 7), "celesta")
for k, n in enumerate(["B5", "D6", "F#6", "B6"]):  # the words are written in light
    note(SH.WORDS_FORM + 0.12 * k, n, 2.5, 0.06, "celesta")
note(SH.WORDS_SINK[0] - 0.05, "B4", 4.5, 0.11, "bell")  # ... and sink
note(SH.WORDS_SINK[5], "F#4", 4.5, 0.08, "bell")
for k in range(9):  # frost on the lashes
    note(SH.FROST[0] + 0.15 * k + 0.05 * rnd(k, 8), PENTA_HI[5 + k % 5], 1.2, 0.04, "celesta")
note(SH.MELT[0] + 0.3, "F#6", 2.5, 0.07, "celesta")
note(SH.MELT[0] + 1.1, "D6", 2.5, 0.07, "celesta")
note(SH.RED_NOSE, "A5", 3.0, 0.06, "bell")
for k, n in enumerate(["A6", "B6", "D7", "E7", "F#7", "A7"]):  # they were really here
    note(SH.MOTES + 0.05 + 0.25 * k, n, 1.4, 0.055, "celesta")
LAMP_N = ["D6", "E6", "F#6", "A6", "B6", "D7", "E7", "F#7", "A7", "B7", "D8"]
for k, t0 in enumerate(SH.LAMPS):  # the lamps come on along the quay
    note(t0 + 0.03, LAMP_N[k], 2.2, 0.085 * (1 - 0.06 * k), "celesta")
for k in range(16):  # one crystal grows
    note(SH.GROW[0] + 0.22 * k, ["D5", "F#5", "A5", "D6", "E6", "F#6", "A6", "B6"][k % 8] if k < 8 else ["D6", "F#6", "A6", "D7", "E7", "F#7", "A7", "B7"][k % 8],
         1.6, 0.04 + 0.003 * k, "celesta")
note(SH.HEARD, "E6", 3.5, 0.15, "bell")  # and the prayer is heard
note(SH.HEARD, "A4", 5.0, 0.10, "bell")
for k, n in enumerate(["A6", "C#7", "E7", "A7"]):
    note(SH.HEARD + 0.05 + k * 0.12, n, 2.0, 0.09, "celesta")
for k, n in enumerate(["D6", "E6", "F#6", "A6", "B6", "D7"]):  # golden light
    note(88.6 + k * 0.15, n, 2.2, 0.07, "celesta")
note(SH.ARMS, "D6", 4.0, 0.09, "bell")
for k in range(10):  # the last line gathers out of the snow
    note(SH.TITLE + 0.15 * k + 0.06 * rnd(k, 9), PENTA_HI[(k * 7) % 10], 1.6, 0.05, "celesta")
for k in range(8):  # ... and lets go
    note(SH.DISSOLVE + 0.18 * k, PENTA_HI[2 + k], 1.8, 0.05 - 0.004 * k, "celesta")


# ---------------------------------------------------------------- instruments
def piano(f, dur, vel):
    """Soft felt piano: muted highs, slow decay."""
    tail = 2.4
    n = int((dur + tail) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    B = 0.00015
    bright = 0.42 + 0.4 * vel
    for p in range(1, 9):
        fp = f * p * math.sqrt(1 + B * p * p)
        if fp > 9000:
            break
        amp = (1.0 / p ** 1.6) * (bright ** (p - 1) if p > 1 else 1.0)
        dec = (0.45 + 0.38 * p) * (f / 260.0) ** 0.45
        out += amp * np.exp(-t * dec) * (np.sin(2 * np.pi * fp * t) + 0.5 * np.sin(2 * np.pi * (fp + 0.3) * t + p))
    att = np.minimum(1, t / 0.012)
    rel = np.where(t > dur, np.exp(-(t - dur) * 2.5), 1.0)
    felt = np.random.default_rng(int(f)).standard_normal(n) * np.exp(-t * 250) * 0.012
    return (out * att * rel + felt) * vel * 0.22


def celesta(f, dur, vel):
    n = int((dur + 1.5) * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * f * t) * np.exp(-t * 1.5)
    out += 0.3 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 3.5)
    out += 0.08 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 7)
    return out * np.minimum(1, t / 0.003) * vel * 0.35


def bell(f, dur, vel):
    n = int((dur + 2.0) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for r, a, d in ((1.0, 1.0, 0.5), (2.0, 0.45, 0.9), (2.76, 0.3, 1.3), (5.4, 0.14, 2.4), (8.93, 0.06, 4)):
        out += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d)
    return out * np.minimum(1, t / 0.004) * vel * 0.25


def pad_voice(f, length, vel):
    n = int(length * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for det in (-0.3, 0.0, 0.3):
        ff = f * 2 ** (det / 12 / 4)
        for p in range(1, 6):
            out += (1 / p) * math.exp(-p * 0.7) * np.sin(2 * np.pi * ff * p * t + p * det)
    env = np.minimum(1, t / 1.8) * np.minimum(1, (length - t) / 2.0).clip(0, 1)
    return out * env * vel


def add(buf, start, sig, pan=0.0):
    i0 = int(start * SR)
    if i0 >= buf.shape[1] or i0 < 0:
        return
    sig = sig[: buf.shape[1] - i0]
    l = math.cos((pan + 1) * math.pi / 4)
    r = math.sin((pan + 1) * math.pi / 4)
    buf[0, i0:i0 + len(sig)] += sig * l
    buf[1, i0:i0 + len(sig)] += sig * r


def fft_filter(x, lo, hi, tilt=0.0):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = (1 / (1 + (lo / np.maximum(f, 1)) ** 4)) * (1 / (1 + (f / hi) ** 4))
    if tilt:
        g *= (np.maximum(f, 20) / 1000.0) ** tilt
    return np.fft.irfft(X * g, len(x))


def reverb_ir(seconds=3.6, rt60=3.0, seed=7):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    ir = np.zeros((2, n))
    for ch in range(2):
        noise = fft_filter(rng.standard_normal(n), 150, 4500)
        ir[ch] = noise * np.exp(-6.9 * t / rt60)
        ir[ch, : int(0.022 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
    return ir


def conv(x, h):
    L = len(x) + len(h) - 1
    nfft = 1 << (L - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(h, nfft), nfft)
    return y[: len(x)]


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1).T * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def make_music():
    dry = np.zeros((2, N))
    pad_buf = np.zeros((2, N))
    for t, m, dur, vel, inst in events:
        f = hz(m)
        pan = max(-0.5, min(0.5, (m - 62) / 40.0))
        if inst == "piano":
            add(dry, t, piano(f, dur, vel), pan)
        elif inst == "celesta":
            add(dry, t, celesta(f, dur, vel), pan * 1.3)
        else:
            add(dry, t, bell(f, dur, vel), 0.0)
    for t0, t1, ch, vel in pads:
        bass, tones = CH[ch]
        L = t1 - t0 + 2.0
        for k, tn in enumerate([midi(bass) + 12] + [midi(x) + 12 for x in tones[1:4]]):
            add(pad_buf, t0, pad_voice(hz(tn), L, vel * 0.3), (-0.45 + k * 0.3))
    tt = np.arange(N) / SR
    dyn = np.interp(tt, [0, 6, 16, 19.8, 21.9, 27, 34, 44, 60, 70, 78, 84, 92, 97, TOTAL],
                    [0.75, 0.80, 0.80, 0.55, 0.85, 0.95, 0.85, 0.78, 0.85, 0.88, 0.82, 0.9, 1.0, 1.0, 0.9])
    music = dry + pad_buf
    ir = reverb_ir()
    wet = np.stack([conv(music[0], ir[0]), conv(music[1], ir[1])])
    mix = (music * 0.72 + wet * 0.6) * dyn
    mix = np.stack([fft_filter(mix[0], 60, 15000), fft_filter(mix[1], 60, 15000)])
    fade = np.clip(tt / 1.5, 0, 1) * np.clip((TOTAL - tt) / 2.5, 0, 1)
    mix *= fade
    mix /= np.abs(mix).max()
    return mix * 0.85


def make_sfx():
    """Ambience, foley and cinematic sound design."""
    rng = np.random.default_rng(3)
    tt = np.arange(N) / SR
    out = np.zeros((2, N))
    step = 441
    w = np.array([weather(x) for x in tt[::step]])
    rain = np.interp(tt, tt[::step], w[:, 0])
    snow = np.interp(tt, tt[::step], w[:, 1])
    for ch in range(2):
        r = fft_filter(rng.standard_normal(N), 500, 8000, tilt=-0.5)
        r /= np.abs(r).max()
        drops = np.zeros(N)
        for i in rng.integers(0, N - 2000, int(TOTAL * 20)):
            fq = rng.uniform(1800, 4200)
            k = np.arange(500) / SR
            drops[i:i + 500] += np.sin(2 * np.pi * fq * k) * np.exp(-k * 170) * rng.uniform(0.2, 1.0)
        out[ch] += (r * 0.06 + drops * 0.02) * rain
        wind = fft_filter(rng.standard_normal(N), 80, 600)
        wind /= np.abs(wind).max()
        lfo = 0.6 + 0.4 * np.sin(2 * np.pi * tt / 8.0 + ch * 1.3)
        out[ch] += wind * 0.05 * lfo * snow
        city = fft_filter(rng.standard_normal(N), 40, 260)  # a distant city hum under the blue hour
        city /= np.abs(city).max()
        out[ch] += city * 0.03 * np.clip((tt - 6.0) / 1.0, 0, 1) * np.clip((16.4 - tt) / 0.6, 0, 1)

    def noise_swell(t0, t1, lo, hi, vel, shape="up", pan=0.0, sweep=None):
        n = int((t1 - t0) * SR)
        k = np.arange(n) / n
        s = fft_filter(rng.standard_normal(n), lo, hi)
        if sweep:  # a crude rising filter: mix a bright copy in over time
            s = s * (1 - k) + fft_filter(rng.standard_normal(n), sweep[0], sweep[1]) * k
        env = {"up": k ** 2.2, "down": (1 - k) ** 2, "bump": np.sin(np.pi * k) ** 1.5}[shape]
        add(out, t0, s / (np.abs(s).max() + 1e-9) * env * vel, pan)

    def boom(t0, vel, f0=55, f1=38, dec=2.2):
        n = int(3.0 * SR)
        k = np.arange(n) / SR
        ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-k * 3)) / SR
        s = np.sin(ph) * np.exp(-k * dec) * np.minimum(1, k / 0.01)
        s += fft_filter(rng.standard_normal(n), 60, 900) * np.exp(-k * 9) * 0.25
        add(out, t0, s * vel)

    def thud(t0, vel, pan=0.0, bright=1.0):
        n = int(0.12 * SR)
        k = np.arange(n) / SR
        s = fft_filter(rng.standard_normal(n), 120, 1500 * bright) * np.exp(-k * 45)
        s += 0.4 * np.sin(2 * np.pi * 95 * k) * np.exp(-k * 40)
        add(out, t0, s / np.abs(s).max() * vel, pan)

    def bloop(t0, vel, f0=600, f1=1500, dur=0.09, pan=0.0):  # a drop into water
        n = int(dur * 3 * SR)
        k = np.arange(n) / SR
        f = f0 + (f1 - f0) * np.clip(k / dur, 0, 1)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-k * 30) * np.minimum(1, k / 0.002)
        add(out, t0, s * vel, pan)

    # the title warp: a riser, the rush forward, a soft low impact
    noise_swell(3.9, SH.WARP + 0.05, 300, 2500, 0.10, "up", sweep=(1500, 9000))
    noise_swell(SH.WARP, SH.WARP + 1.4, 200, 6000, 0.09, "down")
    boom(SH.WARP + 0.04, 0.22)
    # the time-lapse: a quickening clock and a whoosh as the days run out
    for i, t0 in enumerate(np.cumsum([0.3 * 0.93 ** j for j in range(40)]) + SH.LAPSE[0]):
        if t0 < SH.LAPSE[1] - 0.2:
            thud(t0, 0.022, pan=0.15 * (-1) ** i, bright=3.0)
    noise_swell(SH.LAPSE[0] - 0.3, SH.LAPSE[0] + 0.9, 400, 5000, 0.05, "bump")
    noise_swell(SH.LAPSE[1] - 1.4, SH.LAPSE[1] + 0.1, 300, 4000, 0.06, "up")
    # time stops: the rain is drawn in, a held high tone while it hangs, then it lets go as snow
    noise_swell(SH.FREEZE - 1.3, SH.FREEZE + 0.02, 600, 9000, 0.09, "up")
    boom(SH.FREEZE, 0.16, 70, 30, 1.2)
    n = int((SH.RELEASE - SH.FREEZE + 1.2) * SR)
    k = np.arange(n) / SR
    hold = (np.sin(2 * np.pi * 1760 * k) + 0.6 * np.sin(2 * np.pi * 2637 * k + 1)) * np.minimum(1, k / 0.4) * np.clip((SH.RELEASE + 1.2 - SH.FREEZE - k) / 1.2, 0, 1)
    add(out, SH.FREEZE, hold * 0.006, 0.0)
    noise_swell(SH.RELEASE - 0.2, SH.RELEASE + 1.6, 300, 3000, 0.05, "bump")
    thud(SH.HOP_LAND, 0.10)
    # the spins: a soft whoosh that follows her speed and swells each time her coat swings round
    sp = np.array([SH.spin_speed(x) for x in tt[::step]])
    sp = np.interp(tt, tt[::step], sp)
    yaw = np.cumsum(sp) / SR
    mod = 0.5 + 0.5 * np.cos(yaw * 2)
    for ch in range(2):
        nz = fft_filter(rng.standard_normal(N), 300, 2500)
        nz /= np.abs(nz).max()
        out[ch] += nz * 0.05 * (sp / 7.0) * (0.4 + 0.6 * mod)
    noise_swell(SH.BURST - 0.6, SH.BURST + 0.05, 800, 8000, 0.05, "up")
    # flakes on the Neva, the words sinking
    for i, t0 in enumerate(SH.FLAKE_LANDS):
        bloop(t0, 0.025, 700 + 400 * rnd(i, 1), 1600 + 500 * rnd(i, 2), pan=0.4 * (rnd(i, 3) - 0.5))
    for i, t0 in enumerate(SH.WORDS_SINK):
        bloop(t0, 0.04, 300 + 60 * i, 800 + 80 * i, 0.14, pan=-0.3 + 0.08 * i)
    noise_swell(SH.WORDS_SINK[0] - 0.2, SH.WORDS_SINK[-1] + 1.6, 80, 500, 0.05, "bump")
    # breath in the cold, droplets on the lashes
    for t0 in SH.BREATH:
        noise_swell(t0 - 0.1, t0 + 1.4, 500, 3500, 0.05, "bump", pan=0.2)
    for i in range(4):
        bloop(SH.MELT[0] + 0.3 + 0.4 * i, 0.015, 2400, 1600, 0.05, pan=0.3)
    # flakes melting into dark spots on the granite
    for i, t0 in enumerate(SH.SPOTS):
        thud(t0, 0.02 + 0.01 * rnd(i, 4), pan=0.4 * (rnd(i, 5) - 0.5), bright=0.5)
    noise_swell(SH.MOTES - 0.2, SH.MOTES + 2.8, 1500, 9000, 0.025, "bump")
    # footsteps of the passer-by on the wet stone
    last = None
    for x in np.arange(60.3, 71.0, 1 / 400):
        kk = int((abs(SH.bab_x(x) - 3.0) * 300 / 165 + 0.25) * 2)
        if last is not None and kk != last:
            thud(x, 0.07, pan=0.25 + 0.06 * (kk % 2), bright=0.7)
        last = kk
    # the prayer heard: a swell into a low bloom; the clouds part
    noise_swell(SH.HEARD - 0.9, SH.HEARD + 0.02, 500, 7000, 0.06, "up")
    boom(SH.HEARD, 0.12, 60, 40, 1.0)
    noise_swell(SH.LIGHT[0], SH.LIGHT[1] + 1.5, 200, 2500, 0.05, "bump")
    noise_swell(SH.DISSOLVE - 0.3, SH.DISSOLVE + 2.0, 1500, 9000, 0.04, "bump")
    out = np.stack([fft_filter(out[0], 30, 14000), fft_filter(out[1], 30, 14000)])
    fade = np.clip(tt / 0.8, 0, 1) * np.clip((TOTAL - tt) / 2.0, 0, 1)
    return out * fade


if __name__ == "__main__":
    write_wav(sys.argv[1], make_music())
    write_wav(sys.argv[2], make_sfx())
    print("music: %d notes, bar %.3fs" % (len(events), BAR))
