"""Douyin cover images: 9:16 full cover and 3:4 crop for the profile grid.
python cover.py outdir"""
import os
import sys

import skia

from common import H, W, col, fill, radial, typeface
from fx import finish
from render import INFO, draw_scene

T = 41.85


def spaced(c, text, cx, base, font, spacing, paint, shadow=True):
    widths = [font.measureText(ch) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    x = cx - total / 2
    for ch, w in zip(text, widths):
        blob = skia.TextBlob.MakeFromString(ch, font)
        if shadow:
            c.drawTextBlob(blob, x, base + 4, fill(col("#05070a", 0.65), blur=10))
        c.drawTextBlob(blob, x, base, paint)
        x += w + spacing


def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    s = skia.Surface.MakeRaster(INFO)
    c = s.getCanvas()
    c.clear(skia.ColorBLACK)
    draw_scene(c, "world", T)
    finish(c, 10.0, 0)
    lm = skia.Matrix()
    lm.setScale(560, 260)
    lm.postTranslate(540, 470)
    sh = skia.GradientShader.MakeRadial(skia.Point(0, 0), 1.0, [col("#05070a", 0.45).toColor(), col("#05070a", 0.0).toColor()],
                                        [0, 1], skia.TileMode.kClamp, 0, lm)
    c.drawRect(skia.Rect(0, 0, W, 1000), skia.Paint(Shader=sh))
    big = skia.Font(typeface("LXGWWenKai-Regular.ttf"), 112)
    small = skia.Font(typeface("LXGWWenKai-Regular.ttf"), 46)
    ru = skia.Font(typeface("NotoSerifSC-Light.otf"), 30)
    white = fill(col("#f6f1e8"))
    spaced(c, "哪怕只是一场雪", 540, 470, big, 14, white)
    spaced(c, "年轻的眼睛看世界总是充满善意", 540, 580, small, 6, fill(col("#e9e2d6", 0.92)))
    spaced(c, "САНКТ-ПЕТЕРБУРГ · ПЕРВЫЙ СНЕГ", 540, 650, ru, 4, fill(col("#d9d2c6", 0.75)), shadow=False)
    img = s.makeImageSnapshot()
    img.save(os.path.join(outdir, "cover_9x16.png"))
    # 3:4 crop for the profile grid (1080x1440), keep title and figure
    crop = img.makeSubset(skia.IRect.MakeXYWH(0, 250, 1080, 1440))
    crop.save(os.path.join(outdir, "cover_3x4.png"))
    print("covers written")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "output")
