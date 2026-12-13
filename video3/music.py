"""Soothing procedural score: soft felt piano arpeggios in D major (~72 bpm), warm pad, celesta and bell
accents on the story beats, plus light foley (rain, footsteps, the spin whoosh, little chimes).
python music.py build/music.wav build/sfx.wav"""
import math
import sys
import wave

import numpy as np

import cues as SH
from cues import weather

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

# story accents
for k in range(18):  # rain turns into snow: a slow celesta shimmer
    seq = ["A5", "C#6", "E6", "A6", "E6", "C#6", "A5", "E6", "A6", "C#7", "A6", "E6", "C#6", "A5", "E6", "A6", "C#7", "E7"]
    note(19.7 + k * 0.17, seq[k], 1.6, 0.11 + 0.03 * math.sin(k * 0.7), "celesta")
note(SH.EYES_WIDEN, "A6", 3.0, 0.12, "bell")  # her eyes widen
for k, n in enumerate(["D6", "F#6", "A6", "D7"]):  # the gasp
    note(SH.GASP + 0.05 + k * 0.08, n, 1.5, 0.10, "celesta")
note(SH.CRYSTAL_SINK, "B5", 4.0, 0.11, "bell")  # the crystal sinks into the Neva
note(SH.CRYSTAL_SINK + 0.9, "F#5", 4.0, 0.07, "bell")
note(SH.C(7, 3) + 0.4, "F#6", 2.5, 0.08, "celesta")  # droplets on the lashes
note(SH.C(7, 4) + 0.3, "D6", 2.5, 0.08, "celesta")
for t0, n in zip(SH.SPOT_SPARKLES, ["A6", "B6", "D7", "E7", "F#7", "A7"]):  # they were really here
    note(t0, n, 1.2, 0.05, "celesta")
for t0, n in zip(SH.LAMPS, ["D6", "F#6", "A6", "B6", "D7", "E7"]):  # the lamps come on one by one
    note(t0 + 0.05, n, 2.0, 0.075, "celesta")
note(SH.MITTEN_LAND, "E6", 3.0, 0.14, "bell")  # the flake lands on the mitten
for k, n in enumerate(["A6", "C#7", "E7", "A7"]):  # ... and the prayer is heard
    note(SH.HEARD + 0.05 + k * 0.12, n, 2.0, 0.09, "celesta")
for k, n in enumerate(["D6", "E6", "F#6", "A6", "B6", "D7"]):  # golden light
    note(SH.GOLD + k * 0.15, n, 2.2, 0.07, "celesta")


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
    dyn = np.interp(tt, [0, 6, 16, 27, 34, 44, 60, 70, 78, 84, 92, 97, TOTAL],
                    [0.75, 0.80, 0.80, 0.95, 0.85, 0.78, 0.85, 0.88, 0.82, 0.9, 1.0, 1.0, 0.9])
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
    """Ambience and foley."""
    rng = np.random.default_rng(3)
    tt = np.arange(N) / SR
    out = np.zeros((2, N))
    step = 441
    w = np.array([weather(x) for x in tt[::step]])
    rain = np.interp(tt, tt[::step], w[:, 0])
    snow = np.interp(tt, tt[::step], w[:, 1])
    room = np.clip((tt - SH.ROOM[0]) / 0.4, 0, 1) * np.clip((SH.ROOM[1] - tt) / 0.4, 0, 1)
    for ch in range(2):
        r = fft_filter(rng.standard_normal(N), 500, 8000, tilt=-0.5)
        r /= np.abs(r).max()
        drops = np.zeros(N)
        for i in rng.integers(0, N - 2000, int(TOTAL * 20)):
            fq = rng.uniform(1800, 4200)
            k = np.arange(500) / SR
            drops[i:i + 500] += np.sin(2 * np.pi * fq * k) * np.exp(-k * 170) * rng.uniform(0.2, 1.0)
        rr = r * 0.06 + drops * 0.02
        muffled = fft_filter(rr, 100, 1400) * 1.6  # rain on the window, heard from inside
        out[ch] += rr * rain * (1 - room) + muffled * 0.8 * room
        wind = fft_filter(rng.standard_normal(N), 80, 600)
        wind /= np.abs(wind).max()
        lfo = 0.6 + 0.4 * np.sin(2 * np.pi * tt / 8.0 + ch * 1.3)
        out[ch] += wind * 0.05 * lfo * snow * (1 - room)

    def thud(t0, vel, pan=0.0, bright=1.0):
        n = int(0.12 * SR)
        k = np.arange(n) / SR
        s = fft_filter(rng.standard_normal(n), 120, 1500 * bright) * np.exp(-k * 45)
        s += 0.4 * np.sin(2 * np.pi * 95 * k) * np.exp(-k * 40)
        add(out, t0, s / np.abs(s).max() * vel, pan)

    # footsteps: a heel strike every half walk cycle, a quarter cycle after the legs cross (strides 150 / 165)
    for xf, x0, stride, t0, t1, vel, pan, br in ((SH.girl_x, -640, 150, 0.5, 3.6, 0.10, -0.25, 1.0),
                                                 (SH.bab_x, 700, 165, 60.3, 71.3, 0.08, 0.25, 0.7)):
        last = None
        for x in np.arange(t0, t1, 1 / 400):
            k = int((abs(xf(x) - x0) + stride / 4) / stride * 2)
            if last is not None and k != last:
                thud(x, vel, pan=pan + 0.08 * (k % 2), bright=br)
            last = k
    thud(SH.HOP_LAND, 0.11)  # she lands from her little hop
    # the spins: a soft whoosh that follows her speed and swells each time her coat swings round
    sp = np.array([SH.spin_speed(x) for x in tt[::step]])
    sp = np.interp(tt, tt[::step], sp)
    yaw = np.cumsum(sp) / SR
    mod = 0.5 + 0.5 * np.cos(yaw * 2)
    for ch in range(2):
        nz = fft_filter(rng.standard_normal(N), 300, 2500)
        nz /= np.abs(nz).max()
        out[ch] += nz * 0.05 * (sp / 7.0) * (0.4 + 0.6 * mod)
    # the raindrop on her mitten
    k = np.arange(int(0.3 * SR)) / SR
    plip = np.sin(2 * np.pi * (900 + 1600 * np.exp(-k * 30)) * k) * np.exp(-k * 25) * 0.08
    add(out, SH.DROP_ON_MITTEN, plip, 0.3)
    out = np.stack([fft_filter(out[0], 60, 14000), fft_filter(out[1], 60, 14000)])
    fade = np.clip(tt / 0.8, 0, 1) * np.clip((TOTAL - tt) / 2.0, 0, 1)
    return out * fade


if __name__ == "__main__":
    write_wav(sys.argv[1], make_music())
    write_wav(sys.argv[2], make_sfx())
    print("music: %d notes, bar %.3fs" % (len(events), BAR))
