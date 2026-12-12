"""Render the cartoon to video (no audio).

python render.py frames out.mp4          full render, 4 workers
python render.py stills t1 t2 ... dir/    test stills at given times
"""
import os
import subprocess
import sys
import time
from multiprocessing import Process

import numpy as np
import skia

import fx
import shots
from anim import ramp

W, H = 1080, 1920
FPS = int(os.environ.get("FPS", "60"))
TOTAL = shots.TOTAL


def draw_frame(c, t):
    c.clear(skia.Color4f(0, 0, 0, 1))
    shots.shot_at(t)(c, t)
    fx.draw_subtitles(c, t)
    fx.draw_tag(c, t)
    fx.draw_title(c, t, shots.C(13, 1) - 0.05, TOTAL + 5)
    # fade in from black at the start, out at the very end
    a = max(1 - ramp(t, 0.0, 0.5), ramp(t, TOTAL - 0.7, TOTAL))
    if a > 0:
        c.drawRect(skia.Rect(0, 0, W, H), skia.Paint(Color4f=skia.Color4f(0.06, 0.04, 0.09, a)))


def make_surface():
    return skia.Surface.MakeRaster(skia.ImageInfo.Make(W, H, skia.kRGBA_8888_ColorType, skia.kPremul_AlphaType))


def worker(k, f0, f1, out):
    surf = make_surface()
    c = surf.getCanvas()
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", out]
    pr = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    for f in range(f0, f1):
        t = f / FPS
        draw_frame(c, t)
        arr = surf.toarray()
        pr.stdin.write(arr.tobytes())
        if (f - f0) % 60 == 0:
            el = time.time() - t0
            print(f"[w{k}] frame {f} ({f - f0 + 1}/{f1 - f0}) {el / (f - f0 + 1):.2f}s/f", flush=True)
    pr.stdin.close()
    pr.wait()


def render(out, workers=4):
    nf = int(round(TOTAL * FPS))
    parts_dir = out + ".parts"
    os.makedirs(parts_dir, exist_ok=True)
    # interleave chunks so slow shots spread across workers
    chunk = FPS * 4
    chunks = [(i, min(i + chunk, nf)) for i in range(0, nf, chunk)]
    groups = [chunks[k::workers] for k in range(workers)]
    procs = []

    def run_group(k, grp):
        for j, (a, b) in enumerate(grp):
            p = os.path.join(parts_dir, f"c{a:06d}.mp4")
            if os.path.exists(p) and os.path.getsize(p) > 1000:
                continue
            worker(k, a, b, p + ".tmp.mp4")
            os.rename(p + ".tmp.mp4", p)

    for k in range(workers):
        pr = Process(target=run_group, args=(k, groups[k]))
        pr.start()
        procs.append(pr)
    for pr in procs:
        pr.join()
    lst = os.path.join(parts_dir, "list.txt")
    with open(lst, "w") as f:
        for a, b in chunks:
            f.write(f"file 'c{a:06d}.mp4'\n")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out],
                   check=True)


def stills(times, outdir):
    os.makedirs(outdir, exist_ok=True)
    surf = make_surface()
    c = surf.getCanvas()
    for t in times:
        t0 = time.time()
        draw_frame(c, t)
        surf.makeImageSnapshot().save(os.path.join(outdir, f"t{t:07.2f}.png"))
        print(f"t={t:.2f} {time.time() - t0:.2f}s", flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "frames":
        render(sys.argv[2], int(os.environ.get("WORKERS", "4")))
    else:
        stills([float(x) for x in sys.argv[2:-1]], sys.argv[-1])
