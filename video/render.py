"""Render the video: python render.py --stills 10,30  |  python render.py --video out.mp4 --workers 4"""
import argparse
import os
import subprocess
import sys
import time
from multiprocessing import Process

import skia

import timeline as TL
from common import FPS, H, W
from fx import draw_captions, draw_precip, finish

INFO = skia.ImageInfo.Make(W, H, skia.kRGBA_8888_ColorType, skia.kPremul_AlphaType)


def draw_scene(c, name, t):
    if name == "world":
        from world import draw_world
        draw_world(c, t)
        draw_precip(c, t)
    elif name == "water":
        from scene_water import draw_water
        draw_water(c, t)
    elif name == "face":
        from scene_face import draw_face
        draw_face(c, t)
    elif name == "ground":
        from scene_ground import draw_ground
        draw_ground(c, t)
    elif name == "sky":
        from scene_sky import draw_sky
        draw_sky(c, t)


class Renderer:
    def __init__(self):
        self.s1 = skia.Surface.MakeRaster(INFO)
        self.s2 = skia.Surface.MakeRaster(INFO)

    def frame(self, t, frame_no):
        c = self.s1.getCanvas()
        c.clear(skia.ColorBLACK)
        mix = TL.scene_mix(t)
        draw_scene(c, mix[0][0], t)
        if len(mix) > 1:
            c2 = self.s2.getCanvas()
            c2.clear(skia.ColorBLACK)
            draw_scene(c2, mix[1][0], t)
            img = self.s2.makeImageSnapshot()
            c.drawImage(img, 0, 0, skia.SamplingOptions(), skia.Paint(Alphaf=mix[1][1]))
        draw_captions(c, t)
        finish(c, t, frame_no)
        return self.s1


def worker(k, f0, f1, out):
    r = Renderer()
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-vf", "noise=alls=3", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-tune", "film", "-pix_fmt", "yuv420p",
           "-profile:v", "high", "-g", "60", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
           out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t_start = time.time()
    for f in range(f0, f1):
        s = r.frame(f / FPS, f)
        p.stdin.write(s.toarray().tobytes())
        if (f - f0) % 150 == 0:
            el = time.time() - t_start
            print(f"[w{k}] frame {f} ({f - f0}/{f1 - f0}) {el:.0f}s", flush=True)
    p.stdin.close()
    p.wait()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills", help="comma separated times")
    ap.add_argument("--outdir", default="stills")
    ap.add_argument("--video")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--start", type=float, default=0.0)
    ap.add_argument("--end", type=float, default=TL.TOTAL)
    a = ap.parse_args()
    if a.stills:
        os.makedirs(a.outdir, exist_ok=True)
        r = Renderer()
        for ts in a.stills.split(","):
            t = float(ts)
            t0 = time.time()
            s = r.frame(t, int(t * FPS))
            s.makeImageSnapshot().save(os.path.join(a.outdir, f"t{t:06.2f}.png"))
            print(f"t={t} {time.time() - t0:.2f}s")
        return
    if a.video:
        f_start, f_end = int(a.start * FPS), int(a.end * FPS)
        n = f_end - f_start
        segs, procs = [], []
        tmp = a.video + ".parts"
        os.makedirs(tmp, exist_ok=True)
        for k in range(a.workers):
            f0 = f_start + n * k // a.workers
            f1 = f_start + n * (k + 1) // a.workers
            seg = os.path.join(tmp, f"seg{k}.mp4")
            segs.append(seg)
            pr = Process(target=worker, args=(k, f0, f1, seg))
            pr.start()
            procs.append(pr)
        for pr in procs:
            pr.join()
            if pr.exitcode != 0:
                sys.exit("worker failed")
        lst = os.path.join(tmp, "list.txt")
        with open(lst, "w") as fh:
            for s in segs:
                fh.write(f"file '{os.path.abspath(s)}'\n")
        subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", a.video])
        print("wrote", a.video)


if __name__ == "__main__":
    main()
