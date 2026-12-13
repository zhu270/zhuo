"""Mix narration + music + foley: voice clean-up, music ducking under the voice.
python mix.py build/narration.wav build/music.wav build/sfx.wav build/mix.wav"""
import subprocess
import sys

import numpy as np
import soundfile as sf

from music import SR, conv, fft_filter, reverb_ir
from cues import TOTAL


def load48(path):
    x, sr = sf.read(path, always_2d=True)
    if sr != SR:
        out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-ar", str(SR), "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(out, dtype=np.float32).reshape(-1, x.shape[1]).astype(np.float64)
    return x.T


def fit(x, n):
    if x.shape[1] >= n:
        return x[:, :n]
    return np.pad(x, ((0, 0), (0, n - x.shape[1])))


def envelope(x, attack=0.03, release=0.5):
    """Peak-ish envelope with separate attack and release (seconds)."""
    a = np.exp(-1 / (attack * SR))
    r = np.exp(-1 / (release * SR))
    e = np.abs(x)
    # block-wise for speed: 5 ms blocks
    blk = int(0.005 * SR)
    nb = len(e) // blk + 1
    e = np.pad(e, (0, nb * blk - len(e))).reshape(nb, blk).max(axis=1)
    a, r = a ** blk, r ** blk
    out = np.zeros(nb)
    v = 0.0
    for i in range(nb):
        k = a if e[i] > v else r
        v = k * v + (1 - k) * e[i]
        out[i] = v
    return np.repeat(out, blk)[: len(x)]


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def main(nar, mus, sfx, out):
    n = int(TOTAL * SR)
    v = fit(load48(nar), n)[0]
    m = fit(load48(mus), n)
    s = fit(load48(sfx), n)
    # --- voice: high-pass, a little presence, gentle compression, a touch of room
    v = fft_filter(v, 85, 16000)
    V = np.fft.rfft(v)
    f = np.fft.rfftfreq(len(v), 1 / SR)
    V *= 1 + 0.25 * np.exp(-((np.log(np.maximum(f, 1) / 3500)) ** 2) / 0.3)  # +2 dB presence
    V *= 1 - 0.2 * np.exp(-((np.log(np.maximum(f, 1) / 300)) ** 2) / 0.2)  # less boxiness
    v = np.fft.irfft(V, len(v))
    env = envelope(v, 0.01, 0.15)
    thr = np.percentile(env[env > 1e-3], 70)
    gain = np.where(env > thr, (env / thr) ** (1 / 2.5 - 1), 1.0)
    v = v * gain
    ir = reverb_ir(1.2, 0.6, seed=11)
    vw = np.stack([v + 0.04 * conv(v, ir[0]), v + 0.04 * conv(v, ir[1])])
    speech = envelope(v, 0.005, 0.2) > 0.02
    v_db = rms_db(vw[:, speech])
    # --- music bed 9 dB under the voice, ducked another ~5 dB while she speaks
    m_db = rms_db(m[:, m.std(axis=0) > 1e-5])
    m = m * 10 ** ((v_db - 9 - m_db) / 20)
    s = s * 10 ** ((v_db - 9 - m_db) / 20) * 2.0  # sound design sits ~6 dB above the V3 foley
    duck = envelope(v, 0.08, 0.7)
    duck = np.clip(duck / (np.percentile(duck[speech], 50) + 1e-9), 0, 1)
    tt = np.arange(n) / SR
    from cues import C, E
    last = np.clip((tt - (C(13, 1) - 0.6)) / 0.5, 0, 1) * np.clip(((E(13) + 0.3) - tt) / 0.3, 0, 1)
    g = 10 ** ((-5.0 * duck - 5.0 * last) / 20)  # an extra dip under the very last line
    mix = vw + m * g + s * (0.75 + 0.25 * g)
    mix /= np.abs(mix).max() / 0.9
    sf.write(out, mix.T.astype(np.float32), SR, subtype="FLOAT")
    print(f"voice {v_db:.1f} dBFS (pre-norm), music bed -9 dB, ducking -5 dB")


if __name__ == "__main__":
    main(*sys.argv[1:5])
