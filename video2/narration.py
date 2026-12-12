"""Synthesize the narration (offline Kokoro TTS via sherpa-onnx) and work out clause timings.
python narration.py  ->  build/narration.wav, build/timing.json"""
import json
import os
import sys

import numpy as np
import soundfile as sf

from script import SENTENCES, show_text, tts_text

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.environ.get("TTS_DIR", os.path.join(HERE, "models"))
KOKORO = os.path.join(MODELS, "kokoro-multi-lang-v1_1")
VOICE = int(os.environ.get("VOICE", "3"))
SPEED = float(os.environ.get("SPEED", "0.9"))
SR = 24000

LEAD_IN = 1.6
# pause after each sentence (seconds): room for the animation to breathe
GAPS = [0.9, 0.8, 1.2, 1.0, 2.6, 1.0, 1.0, 1.0, 1.2, 1.4, 0.8, 1.8, 0.0]
TAIL = 4.5


def make_tts():
    import sherpa_onnx
    lex = ",".join([f"{KOKORO}/lexicon-us-en.txt", f"{KOKORO}/lexicon-zh.txt", os.path.join(HERE, "lexicon-fix.txt")])
    cfg = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
                model=f"{KOKORO}/model.onnx", voices=f"{KOKORO}/voices.bin", tokens=f"{KOKORO}/tokens.txt",
                data_dir=f"{KOKORO}/espeak-ng-data", dict_dir=f"{KOKORO}/dict", lexicon=lex),
            num_threads=4),
        rule_fsts=f"{KOKORO}/phone-zh.fst,{KOKORO}/date-zh.fst,{KOKORO}/number-zh.fst",
        max_num_sentences=1)
    return sherpa_onnx.OfflineTts(cfg)


def trim(x, thr=0.008):
    idx = np.nonzero(np.abs(x) > thr)[0]
    if len(idx) == 0:
        return x
    a = max(0, idx[0] - int(0.03 * SR))
    b = min(len(x), idx[-1] + int(0.08 * SR))
    return x[a:b]


def pauses(x, min_len=0.10):
    """Silent stretches inside the utterance: list of (start, end, length) in seconds."""
    hop = int(0.01 * SR)
    rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    quiet = rms < max(0.006, 0.06 * np.percentile(rms, 90))
    out, i = [], 0
    while i < len(quiet):
        if quiet[i]:
            j = i
            while j < len(quiet) and quiet[j]:
                j += 1
            if (j - i) * 0.01 >= min_len and i > 5 and j < len(quiet) - 5:
                out.append((i * 0.01, j * 0.01, (j - i) * 0.01))
            i = j
        else:
            i += 1
    return out


def clause_times(x, clauses):
    dur = len(x) / SR
    n = len(clauses)
    if n == 1:
        return [(0.0, dur)]
    ps = sorted(pauses(x), key=lambda p: -p[2])
    cuts = None
    if len(ps) >= n - 1:
        cand = sorted(ps[: n - 1], key=lambda p: p[0])
        # sanity: cut positions should roughly follow the character proportions
        chars = np.cumsum([len(show_text(c)) for c in clauses])[:-1] / sum(len(show_text(c)) for c in clauses)
        mids = np.array([(p[0] + p[1]) / 2 / dur for p in cand])
        if np.all(np.abs(mids - chars) < 0.18):
            cuts = cand
    if cuts is None:  # fall back to character proportions
        chars = np.cumsum([len(show_text(c)) for c in clauses])[:-1] / sum(len(show_text(c)) for c in clauses)
        cuts = [(f * dur, f * dur, 0) for f in chars]
    bounds = [0.0] + [(a + b) / 2 for a, b, _ in cuts] + [dur]
    return [(bounds[i], bounds[i + 1]) for i in range(n)]


def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    tts = make_tts()
    t = LEAD_IN
    parts, timing = [], []
    for k, clauses in enumerate(SENTENCES):
        a = tts.generate(tts_text(clauses), sid=VOICE, speed=SPEED)
        x = trim(np.array(a.samples, dtype=np.float32))
        ct = clause_times(x, clauses)
        dur = len(x) / SR
        timing.append(dict(start=t, end=t + dur, clauses=[dict(text=show_text(c), start=t + a0, end=t + a1)
                                                         for c, (a0, a1) in zip(clauses, ct)]))
        parts.append((t, x))
        print(f"S{k + 1:02d} {t:6.2f}-{t + dur:6.2f}  " + " | ".join(f"{show_text(c)}@{t + a0:.2f}" for c, (a0, _) in zip(clauses, ct)))
        t += dur + GAPS[k]
    total = t + TAIL
    buf = np.zeros(int(total * SR) + SR, np.float32)
    for t0, x in parts:
        i = int(t0 * SR)
        buf[i:i + len(x)] += x
    sf.write(os.path.join(outdir, "narration.wav"), buf, SR)
    json.dump(dict(total=total, sentences=timing), open(os.path.join(outdir, "timing.json"), "w"), ensure_ascii=False, indent=1)
    print(f"total {total:.2f}s")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "build"))
