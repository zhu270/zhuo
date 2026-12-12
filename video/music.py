"""Procedural score: felt-piano waltz (D major / B minor), celesta sparkles, pad, rain and wind.
python music.py out.wav"""
import math
import sys

import numpy as np

import timeline as TL

SR = 44100
N = int(SR * (TL.TOTAL + 0.5))
NOTE = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8,
        "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def midi(name):
    n, o = name[:-1], int(name[-1])
    return 12 * (o + 1) + NOTE[n]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


CHORDS = {
    "D": ("D3", ["F#4", "A4", "D5"]), "Bm": ("B2", ["D4", "F#4", "B4"]), "G": ("G2", ["B3", "D4", "G4"]),
    "A": ("A2", ["C#4", "E4", "A4"]), "Em": ("E3", ["G3", "B3", "E4"]), "F#m": ("F#2", ["A3", "C#4", "F#4"]),
    "Asus": ("A2", ["D4", "E4", "A4"]),
}
BAR = 2.5
BEAT = BAR / 3

events = []  # (t, midi, dur, vel, inst)
pads = []  # (t0, t1, chord, vel)


def note(t, n, dur=2.0, vel=0.4, inst="piano"):
    events.append((t, midi(n) if isinstance(n, str) else n, dur, vel, inst))


def section(t0, chords, pattern, vel=0.45, mel=None, pad=0.05, bars_per_chord=1):
    for i, ch in enumerate(chords):
        tb = t0 + i * BAR * bars_per_chord
        bass, tones = CHORDS[ch]
        L = BAR * bars_per_chord
        pads.append((tb, tb + L, ch, pad))
        if pattern == "waltz":
            note(tb, bass, 2.6, vel * 1.05)
            note(tb, midi(bass) - 12, 2.6, vel * 0.30)
            for b in (1, 2):
                for k, tn in enumerate(tones[:2] if b == 2 else tones):
                    note(tb + b * BEAT + 0.012 * k, tn, 0.9, vel * 0.55)
        elif pattern == "broken":
            note(tb, bass, 3.0, vel)
            for k, tn in enumerate(tones):
                note(tb + BEAT * (1 + 0.5 * k), tn, 1.8, vel * 0.55)
        elif pattern == "rolled":
            note(tb, bass, L + 1.0, vel)
            note(tb, midi(bass) - 12, L + 1.0, vel * 0.4)
            for k, tn in enumerate(tones):
                note(tb + 0.09 * (k + 1), tn, L, vel * 0.5)
            note(tb + L * 0.5, midi(tones[-1]) + 12, 2.5, vel * 0.32)
        elif pattern == "light":
            note(tb, bass, 1.4, vel)
            for b in (1, 2):
                for k, tn in enumerate(tones):
                    note(tb + b * BEAT + 0.01 * k, tn, 0.35, vel * 0.42)
    if mel:
        for bar, beat, n, beats, v in mel:
            note(t0 + bar * BAR * bars_per_chord + beat * BEAT, n, beats * BEAT + 0.6, v)


# ---------------------------------------------------------------- the score
# intro: a few cold notes
pads.append((0.0, 7.5, "Bm", 0.04))
for t, n in ((1.0, "F#5"), (2.6, "D5"), (4.2, "B4"), (5.3, "C#5"), (6.4, "D5")):
    note(t, n, 3.0, 0.30)
note(0.2, "B1", 7.0, 0.30)

# rain: B minor, broken chords
section(7.5, ["Bm", "G", "D", "A", "Bm", "G"], "broken", vel=0.42, pad=0.05,
        mel=[(1, 0, "B4", 3, 0.32), (2, 0, "A4", 2, 0.30), (2, 2, "F#4", 1, 0.28), (3, 0, "E4", 3, 0.30),
             (4, 0, "F#4", 2, 0.30), (4, 2, "D5", 1, 0.30), (5, 0, "B4", 3, 0.30)])
# the rain turns to snow
section(22.5, ["Em", "G", "Asus", "D"], "rolled", vel=0.40, pad=0.06)
for k in range(16):  # celesta glissando as the drops become flakes
    tones = ["D5", "F#5", "A5", "D6", "F#6", "A6", "D7", "A6", "F#6", "D6", "A5", "F#5", "A5", "D6", "F#6", "A6"]
    note(25.6 + k * 0.16 + 0.02 * math.sin(k), tones[k], 2.0, 0.16, "celesta")
note(29.7, "D6", 4.0, 0.22, "bell")
note(29.7, "A5", 4.0, 0.14, "bell")
# waltz: she spins
section(32.5, ["D", "Bm", "G", "A", "D"], "waltz", vel=0.42, pad=0.03,
        mel=[(0, 0, "F#5", 2, 0.42), (0, 2, "A5", 1, 0.40), (1, 0, "F#5", 2, 0.42), (1, 2, "D5", 1, 0.38),
             (2, 0, "B4", 1, 0.38), (2, 1, "D5", 1, 0.38), (2, 2, "G5", 1, 0.42), (3, 0, "E5", 2, 0.42),
             (3, 2, "C#5", 1, 0.38), (4, 0, "D5", 3, 0.40)])
# water, face, stone: slow rolled chords
section(45.0, ["Bm", "G", "D", "A", "Bm", "G", "Em"], "rolled", vel=0.36, pad=0.06, bars_per_chord=2,
        mel=[(0, 1.5, "F#5", 2, 0.22), (1, 1.5, "D5", 2, 0.20), (2, 1.5, "A5", 2, 0.22), (3, 1.5, "E5", 2, 0.20),
             (4, 1.5, "D5", 2, 0.22), (5, 1.5, "B4", 2, 0.20), (6, 1.5, "G4", 2, 0.20)])
section(80.0, ["Asus"], "rolled", vel=0.32, pad=0.05)
note(81.4, "C#5", 1.5, 0.25)
# the babushka: a lighter step
section(82.5, ["G", "A", "F#m", "Bm", "G", "A", "D", "D"], "light", vel=0.36, pad=0.035,
        mel=[(0, 0, "D5", 1, 0.36), (0, 1, "B4", 0.5, 0.30), (0, 1.5, "D5", 0.5, 0.32), (0, 2, "G5", 1, 0.36),
             (1, 0, "E5", 1, 0.36), (1, 1, "C#5", 1, 0.32), (1, 2, "E5", 1, 0.34), (2, 0, "C#5", 2, 0.34),
             (2, 2, "A4", 1, 0.30), (3, 0, "B4", 1, 0.32), (3, 1, "D5", 1, 0.33), (3, 2, "F#5", 1, 0.36),
             (4, 0, "G5", 2, 0.38), (4, 2, "F#5", 0.5, 0.32), (4, 2.5, "E5", 0.5, 0.30), (5, 0, "E5", 2, 0.36),
             (5, 2, "C#5", 1, 0.32), (6, 0, "D5", 1, 0.34), (6, 1, "F#5", 1, 0.35), (6, 2, "A5", 1, 0.38),
             (7, 0, "F#5", 3, 0.34)])
# finale: the full waltz
section(102.3, ["D", "A", "Bm", "G", "D", "A", "G", "A", "Bm", "G"], "waltz", vel=0.46, pad=0.06,
        mel=[(0, 0, "A4", 1, 0.40), (0, 1, "D5", 1, 0.42), (0, 2, "F#5", 1, 0.44), (1, 0, "E5", 2, 0.45),
             (1, 2, "C#5", 1, 0.40), (2, 0, "D5", 1, 0.42), (2, 1, "F#5", 1, 0.44), (2, 2, "B5", 1, 0.48),
             (3, 0, "A5", 2, 0.48), (3, 2, "G5", 1, 0.42), (4, 0, "F#5", 2, 0.46), (4, 2, "A5", 1, 0.46),
             (5, 0, "E5", 3, 0.46), (6, 0, "D5", 1, 0.42), (6, 1, "E5", 1, 0.43), (6, 2, "G5", 1, 0.46),
             (7, 0, "F#5", 2, 0.46), (7, 2, "E5", 1, 0.42), (8, 0, "D5", 2, 0.44), (8, 2, "C#5", 1, 0.40),
             (9, 0, "B4", 2, 0.40), (9, 2, "A4", 1, 0.36)])
# "哪怕只是一场雪。" -- home
TF = 127.3
for k, n in enumerate(["D2", "A2", "D3", "F#3", "A3", "D4", "F#4", "A4", "D5"]):
    note(TF + 0.055 * k, n, 8.0, 0.40 if k < 3 else 0.32)
note(TF + 0.6, "F#5", 6.0, 0.36)
for k, n in enumerate(["A6", "F#6", "D6", "A5"]):
    note(TF + 1.2 + k * 1.15, n, 4.0, 0.14, "celesta")
note(TF + 5.6, "D6", 5.0, 0.16, "bell")
pads.append((TF, TL.TOTAL, "D", 0.07))


# ---------------------------------------------------------------- instruments
def piano(f, dur, vel):
    tail = 2.2
    n = int((dur + tail) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    B = 0.00018
    bright = 0.6 + 0.6 * vel
    for p in range(1, 11):
        fp = f * p * math.sqrt(1 + B * p * p)
        if fp > 16000:
            break
        amp = (1.0 / p ** 1.35) * (bright ** (p - 1) if p > 1 else 1.0)
        dec = (0.55 + 0.42 * p) * (f / 260.0) ** 0.45
        env = np.exp(-t * dec)
        out += amp * env * (np.sin(2 * np.pi * fp * t) + 0.6 * np.sin(2 * np.pi * (fp + 0.35) * t + p))
    att = np.minimum(1, t / 0.004)
    rel = np.where(t > dur, np.exp(-(t - dur) * 3.0), 1.0)
    hammer = np.random.default_rng(int(f)).standard_normal(n) * np.exp(-t * 400) * 0.03
    return (out * att * rel + hammer) * vel * 0.20


def celesta(f, dur, vel):
    n = int((dur + 1.5) * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * f * t) * np.exp(-t * 1.6)
    out += 0.35 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 3.5)
    out += 0.12 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 7)
    return out * np.minimum(1, t / 0.002) * vel * 0.35


def bell(f, dur, vel):
    n = int((dur + 2.0) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for r, a, d in ((1.0, 1.0, 0.6), (2.0, 0.5, 1.0), (2.76, 0.35, 1.4), (5.4, 0.18, 2.5), (8.93, 0.08, 4)):
        out += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d)
    return out * np.minimum(1, t / 0.003) * vel * 0.25


def pad_voice(f, length, vel):
    n = int(length * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for det in (-0.25, 0.0, 0.25):
        ff = f * 2 ** (det / 12 / 4)
        for p in range(1, 7):
            out += (1 / p) * math.exp(-p * 0.55) * np.sin(2 * np.pi * ff * p * t + p * det)
    env = np.minimum(1, t / 1.6) * np.minimum(1, (length - t) / 1.8).clip(0, 1)
    return out * env * vel


def add(buf, start, sig, pan=0.0):
    i0 = int(start * SR)
    if i0 >= N:
        return
    sig = sig[: N - i0]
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


def reverb_ir(seconds=3.2, rt60=2.6, seed=7):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    ir = np.zeros((2, n))
    for ch in range(2):
        noise = rng.standard_normal(n)
        noise = fft_filter(noise, 120, 5500)
        ir[ch] = noise * np.exp(-6.9 * t / rt60)
        ir[ch, : int(0.018 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
    return ir


def conv(x, h):
    L = len(x) + len(h) - 1
    nfft = 1 << (L - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(h, nfft), nfft)
    return y[: len(x)]


def main(out):
    dry = np.zeros((2, N))
    pad_buf = np.zeros((2, N))
    for t, m, dur, vel, inst in events:
        f = hz(m)
        pan = max(-0.6, min(0.6, (m - 64) / 40.0))
        if inst == "piano":
            add(dry, t, piano(f, dur, vel), pan)
        elif inst == "celesta":
            add(dry, t, celesta(f, dur, vel), pan * 1.4)
        else:
            add(dry, t, bell(f, dur, vel), 0.0)
    for t0, t1, ch, vel in pads:
        bass, tones = CHORDS[ch]
        L = t1 - t0 + 1.6
        for k, tn in enumerate([midi(bass) + 12] + [midi(x) - 12 for x in tones]):
            add(pad_buf, t0, pad_voice(hz(tn), L, vel * 0.35), (-0.5 + k * 0.33))
    # section dynamics
    tt = np.arange(N) / SR
    dyn = np.interp(tt, [0, 7, 22, 32, 44, 46, 80, 82, 100, 104, 120, 127, 136],
                    [0.70, 0.78, 0.82, 0.95, 0.95, 0.80, 0.80, 0.88, 0.88, 0.95, 1.05, 1.0, 0.9])
    music = (dry + pad_buf) * dyn
    ir = reverb_ir()
    wet = np.stack([conv(music[0], ir[0]), conv(music[1], ir[1])])
    mix = music * 0.78 + wet * 0.55

    # ambience: rain until it turns to snow, then a soft hush of wind
    rng = np.random.default_rng(3)
    rain_env = np.array([TL.precip(x) * (1 - TL.morph(x)) for x in tt[::441]])
    rain_env = np.interp(tt, tt[::441], rain_env)
    for ch in range(2):
        r = fft_filter(rng.standard_normal(N), 400, 9000, tilt=-0.4)
        r /= np.abs(r).max()
        drops = np.zeros(N)
        idx = rng.integers(0, N - 2000, int(TL.TOTAL * 25))
        for i in idx:
            fq = rng.uniform(1800, 4800)
            ln = 600
            k = np.arange(ln) / SR
            drops[i:i + ln] += np.sin(2 * np.pi * fq * k) * np.exp(-k * 160) * rng.uniform(0.2, 1.0)
        mix[ch] += (r * 0.10 + drops * 0.035) * rain_env
        wind = fft_filter(rng.standard_normal(N), 60, 500)
        wind /= np.abs(wind).max()
        lfo = 0.6 + 0.4 * np.sin(2 * np.pi * tt / 9.0 + ch)
        snow_env = np.array([TL.morph(x) for x in tt[::441]])
        snow_env = np.interp(tt, tt[::441], snow_env) * (1 - np.clip((tt - 130) / 6, 0, 1))
        mix[ch] += wind * 0.035 * lfo * snow_env

    # phone speakers: no rumble below ~70 Hz
    mix = np.stack([fft_filter(mix[0], 70, 18000), fft_filter(mix[1], 70, 18000)])
    # fades + soft limiting
    fade = np.clip(tt / 1.0, 0, 1) * np.clip((TL.TOTAL - tt) / 3.0, 0, 1)
    mix *= fade
    mix /= np.abs(mix).max()
    mix = np.tanh(mix * 1.4) / np.tanh(1.4) * 0.89
    pcm = (mix.T * 32767).astype(np.int16)
    import wave
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print("wrote", out, f"{len(events)} notes")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "music.wav")
