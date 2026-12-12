"""Shared helpers: constants, easing, colours, deterministic hashing, textures."""
import math
import os

import numpy as np
import skia

W, H, FPS = 1080, 1920, 30
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.environ.get("FONT_DIR", os.path.join(HERE, "fonts"))

SAMPLING = skia.SamplingOptions(skia.FilterMode.kLinear)


# ---------------------------------------------------------------- math
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def ease(t):
    t = clamp(t)
    return t * t * t * (t * (t * 6 - 15) + 10)


def window(t, a, b, fin=0.6, fout=0.6):
    """1 inside [a,b] with soft edges."""
    return smooth(a, a + fin, t) * (1 - smooth(b - fout, b, t))


def vsmooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- colour
def col(h, a=1.0):
    h = h.lstrip("#")
    return skia.Color4f(int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)


def mixc(c1, c2, t):
    return skia.Color4f(lerp(c1.fR, c2.fR, t), lerp(c1.fG, c2.fG, t), lerp(c1.fB, c2.fB, t), lerp(c1.fA, c2.fA, t))


def scalec(c, k, a=None):
    return skia.Color4f(c.fR * k, c.fG * k, c.fB * k, c.fA if a is None else a)


def witha(c, a):
    return skia.Color4f(c.fR, c.fG, c.fB, a)


def ci(c):
    return c.toColor()


# ---------------------------------------------------------------- paints
def fill(c, blur=0.0, blend=None, shader=None, aa=True):
    # NB: build paints through constructor kwargs -- Paint.setShader()/setColor4f() with a shader
    # make skia-python fall back to a ~20x slower raster path.
    kw = dict(AntiAlias=aa)
    if shader is None:
        kw["Color4f"] = c
    else:
        kw["Shader"] = shader
        kw["Alphaf"] = c.fA
        kw["Dither"] = True  # avoid banding in the big soft gradients
    if blur > 0:
        kw["MaskFilter"] = skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur)
    if blend is not None:
        kw["BlendMode"] = blend
    return skia.Paint(**kw)


def stroke(c, w, blur=0.0, cap=skia.Paint.kRound_Cap, blend=None):
    kw = dict(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w, StrokeCap=cap,
              StrokeJoin=skia.Paint.kRound_Join, Color4f=c)
    if blur > 0:
        kw["MaskFilter"] = skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur)
    if blend is not None:
        kw["BlendMode"] = blend
    return skia.Paint(**kw)


def linear(x0, y0, x1, y1, colors, pos=None):
    return skia.GradientShader.MakeLinear([skia.Point(x0, y0), skia.Point(x1, y1)], [ci(c) for c in colors], pos)


def radial(x, y, r, colors, pos=None):
    return skia.GradientShader.MakeRadial(skia.Point(x, y), max(r, 0.01), [ci(c) for c in colors], pos)


def glow(canvas, x, y, r, c, a, blend=skia.BlendMode.kPlus):
    """Soft additive light halo."""
    if a <= 0.002 or r <= 0:
        return
    cc = [witha(c, a), witha(c, a * 0.45), witha(c, a * 0.12), witha(c, 0)]
    canvas.drawCircle(x, y, r, fill(col("#000000"), shader=radial(x, y, r, cc, [0, 0.25, 0.6, 1]), blend=blend))


# ---------------------------------------------------------------- hashing
_GOLD = np.uint64(0x9E3779B97F4A7C15)


def hash01(*xs):
    """Deterministic per-element hash in [0,1). Inputs: non-negative ints / int arrays."""
    with np.errstate(over="ignore"):
        h = np.uint64(0x1234ABCD5678EF01)
        for x in xs:
            x = np.asarray(x).astype(np.int64).astype(np.uint64)
            h = h ^ (x + _GOLD + (h << np.uint64(6)) + (h >> np.uint64(2)))
            h = h ^ (h >> np.uint64(30))
            h = h * np.uint64(0xBF58476D1CE4E5B9)
            h = h ^ (h >> np.uint64(27))
            h = h * np.uint64(0x94D049BB133111EB)
            h = h ^ (h >> np.uint64(31))
        return (h >> np.uint64(11)).astype(np.float64) / float(1 << 53)


# ---------------------------------------------------------------- textures
def fft_noise(h, w, beta=2.0, seed=0, sx=1.0, sy=1.0, kmin=0.0):
    """Periodic fractal noise (tileable) normalised to [0,1]."""
    rng = np.random.default_rng(seed)
    kx = np.fft.fftfreq(w)[None, :] / sx
    ky = np.fft.fftfreq(h)[:, None] / sy
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1.0
    amp = k ** (-beta / 2.0)
    amp[0, 0] = 0
    if kmin > 0:
        amp *= 1 - np.exp(-(k / kmin) ** 2)
    spec = (rng.standard_normal((h, w)) + 1j * rng.standard_normal((h, w))) * amp
    f = np.real(np.fft.ifft2(spec))
    f -= f.min()
    f /= f.max()
    return f


def rgba_image(rgb, alpha):
    """rgb: (h,w,3) floats 0..1 or tuple, alpha (h,w) 0..1 -> unpremul skia image."""
    hh, ww = alpha.shape
    arr = np.zeros((hh, ww, 4), np.uint8)
    if isinstance(rgb, tuple):
        for i in range(3):
            arr[..., i] = int(rgb[i] * 255)
    else:
        arr[..., :3] = np.clip(rgb * 255, 0, 255).astype(np.uint8)
    arr[..., 3] = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    return skia.Image.fromarray(arr, colorType=skia.kRGBA_8888_ColorType, alphaType=skia.kUnpremul_AlphaType)


def image_shader(img, matrix):
    return img.makeShader(skia.TileMode.kRepeat, skia.TileMode.kRepeat, SAMPLING, matrix)


def mat(tx=0.0, ty=0.0, sx=1.0, sy=1.0, rot=0.0):
    m = skia.Matrix()
    m.setScale(sx, sy)
    if rot:
        m.postRotate(rot)
    m.postTranslate(tx, ty)
    return m


def soft_disc(size=64, hard=0.55):
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.hypot(xx - size / 2 + 0.5, yy - size / 2 + 0.5) / (size / 2)
    a = 1 - np.clip((r - hard) / (1 - hard), 0, 1)
    a = a * a * (3 - 2 * a)
    return rgba_image((1, 1, 1), a)


def typeface(name):
    return skia.Typeface.MakeFromFile(os.path.join(FONT_DIR, name))
