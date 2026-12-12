"""Douyin covers (9:16 and 3:4) from a frame of the spin, with a big title.
python cover.py out_dir"""
import os
import sys

import skia

import fx
import shots
from common import col

T = float(os.environ.get("COVER_T", "28.25"))


def base(c):
    c.clear(skia.Color4f(0, 0, 0, 1))
    shots.shot_at(T)(c, T)


def titles(c, y):
    c.save()
    c.translate(540, y)
    c.rotate(-3)
    fx.outlined_text(c, "圣彼得堡的初雪", 0, 0, 118, 1.0, olw=20, spacing=6)
    c.restore()
    fx.outlined_text(c, "年轻的眼睛看世界，总是充满善意", 540, y + 110, 46, 1.0, fillc=col("#fff3d6"), olw=10)


def main(out):
    os.makedirs(out, exist_ok=True)
    surf = skia.Surface.MakeRaster(skia.ImageInfo.Make(1080, 1920, skia.kRGBA_8888_ColorType, skia.kPremul_AlphaType))
    c = surf.getCanvas()
    base(c)
    titles(c, 330)
    surf.makeImageSnapshot().save(os.path.join(out, "cover_9x16.png"))
    s2 = skia.Surface.MakeRaster(skia.ImageInfo.Make(1080, 1440, skia.kRGBA_8888_ColorType, skia.kPremul_AlphaType))
    c2 = s2.getCanvas()
    c2.translate(0, -300)
    base(c2)
    c2.translate(0, 300)
    titles(c2, 150)
    s2.makeImageSnapshot().save(os.path.join(out, "cover_3x4.png"))


if __name__ == "__main__":
    main(sys.argv[1])
