"""The ink the readers stand on: a wash that soaks in from the left (wide) or from below (tall), with an uneven, feathered edge.

  python scripts/sect/ink_wash.py        writes src/app/sect/assets/ink-wide.webp and ink-tall.webp

Worked out from noise, so there is no picture to credit. The alpha is the ink; the colour is one near-black.
"""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / "src/app/sect/assets"
INK = (8, 8, 13)


def noise(w, h, nx, ny, rng):
    a = Image.fromarray((rng.random((ny, nx)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(a, np.float32) / 255 - 0.5


def fbm(w, h, n, aspect, rng, octaves=5):
    out = np.zeros((h, w), np.float32)
    for o in range(octaves):
        k = n * 2**o
        out += noise(w, h, max(2, round(k * aspect)), max(2, k), rng) * 0.55**o
    return out


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wash(w, h, solid, gone, rng, tall=False):
    """Ink whole up to `solid` of the way, none past `gone`. Tall: the way runs from the bottom up."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    way = 1 - (y + 0.5) / h if tall else (x + 0.5) / w
    along = (x + 0.5) / w if tall else (y + 0.5) / h
    aspect = w / h
    big, fine = fbm(w, h, 2, aspect, rng), fbm(w, h, 9, aspect, rng)
    # Wisps are drawn out the way the ink runs.
    run = noise(w, h, 40 if tall else 3, 3 if tall else 40, rng) + 0.5 * noise(w, h, 90 if tall else 6, 6 if tall else 90, rng)
    t = way + big * 0.10 + fine * 0.035 + run * (0.006 if tall else 0.03) * step(solid - 0.1, gone, way)
    ink = 1 - step(solid, gone, t)
    # Thicker where it pooled, never thin under the text.
    ink = ink ** 0.82 * (0.945 + 0.05 * np.clip(big * 1.6 + 0.5, 0, 1))
    # The corners of the far side keep a breath of it, so the picture closes.
    if not tall:
        ink = np.maximum(ink, 0.26 * step(0.80, 1.0, along) * step(0.35, 0.9, way) * 0.9)
    a = (np.clip(ink, 0, 1) * 255).astype(np.uint8)
    im = Image.new("RGBA", (w, h), INK + (0,))
    im.putalpha(Image.fromarray(a))
    return im


rng = np.random.default_rng(11)
for name, im in (("ink-wide", wash(800, 450, 0.52, 0.84, rng)), ("ink-tall", wash(300, 600, 0.60, 0.92, rng, True))):
    f = OUT / f"{name}.webp"
    # Anything less than the whole alpha breaks the soft edge into steps.
    im.save(f, quality=40, alpha_quality=100, method=6)
    print(f.name, im.size, f.stat().st_size, "bytes")
