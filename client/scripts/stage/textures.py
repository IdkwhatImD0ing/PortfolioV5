"""Makes the tiling surface layers of the stage (see src/stage/scene/materials.ts).

    python scripts/stage/textures.py [name ...] [--assets <dir>] [--sheets-only]

Each layer is composed upright (as seen on a wall) from CC0 scans and periodic noise, then written as
<name>.color.avif (albedo, alpha = roughness) and <name>.normal.avif (x, y = slope, b = height), at 2048
and 1024. The rows are flipped on the way out: the surface shader reads +v as up on a wall, so the
normal's y points along +v of the stored picture, which is OpenGL "up" once it is on the wall.
"""
import os
import subprocess
import sys

# Heavy work: on the PC this hands itself to the rented box and brings the results back (scripts/stage/box.mjs).
if os.name == "nt" and os.environ.get("STAGE_LOCAL") != "1":
    sys.exit(subprocess.call(["node", "scripts/stage/box.mjs", "python3", "scripts/stage/textures.py", *sys.argv[1:]]))

import io
import json
import os
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.fft import irfft2, rfft2
from scipy.spatial import cKDTree

Image.MAX_IMAGE_PIXELS = None
N = 2048
OUT = "public/sect/stage"
WORK = "out/texwork"
ASSETS = "E:/Github/PortfolioV5/blender/xianxia-sect/assets"


def below_normal():
    if os.name == "nt":
        import ctypes

        k = ctypes.windll.kernel32
        k.GetCurrentProcess.restype = ctypes.c_void_p
        k.SetPriorityClass(ctypes.c_void_p(k.GetCurrentProcess()), 0x4000)


# ---------------------------------------------------------------- periodic tools

FY = np.fft.fftfreq(N, 1 / N).astype(np.float32)[:, None]
FX = np.fft.rfftfreq(N, 1 / N).astype(np.float32)[None, :]
VV, UU = (np.mgrid[0:N, 0:N] / N).astype(np.float32)


def rng(*key):
    return np.random.default_rng(zlib.crc32(repr(key).encode()))


def noise(key, lo, hi=None, beta=1.6, ax=1.0, ay=1.0):
    """Tiling noise, zero mean, unit spread. lo/hi in cycles per tile; ax or ay above 1 shortens that axis."""
    f = np.sqrt((FX * ax) ** 2 + (FY * ay) ** 2)
    amp = np.where(f > 0, (f + 1e-6) ** -beta, 0) * (1 - np.exp(-((f / lo) ** 4)))
    if hi:
        amp *= np.exp(-((f / hi) ** 4))
    white = rng(key).standard_normal((N, N)).astype(np.float32)
    a = irfft2(rfft2(white, workers=4) * amp, s=(N, N), workers=4).astype(np.float32)
    return a / (a.std() + 1e-9)


def blur(a, sigma):
    """Gaussian in pixels, wrapping."""
    g = np.exp(-2 * (np.pi * sigma / N) ** 2 * (FX**2 + FY**2))
    return irfft2(rfft2(a, workers=4) * g, s=(N, N), workers=4).astype(np.float32)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def sample(a, u, v):
    """Reads a tiling picture at (u, v) in tiles."""
    h, w = a.shape[:2]
    c = np.array([np.mod(v, 1) * h, np.mod(u, 1) * w])
    if a.ndim == 2:
        return ndimage.map_coordinates(a, c, order=1, mode="grid-wrap")
    return np.stack([ndimage.map_coordinates(a[..., i], c, order=1, mode="grid-wrap") for i in range(a.shape[2])], -1)


def warp(a, key, amount, lo=3, hi=40):
    return sample(a, UU + noise((key, "wu"), lo, hi) * amount, VV + noise((key, "wv"), lo, hi) * amount)


def cells(key, nx, ny, warp_amount=0.0, jitter=0.9):
    """Tiling Voronoi of nx by ny seeds: distance to the nearest, to the border, and the cell's id."""
    r = rng(key, "cells")
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    px = ((gx + 0.5 + (r.random(gx.shape) - 0.5) * jitter + 0.5 * (gy % 2)) / nx) % 1
    py = ((gy + 0.5 + (r.random(gy.shape) - 0.5) * jitter) / ny) % 1
    # Distances are measured in cell units, so long cells come from unequal nx and ny.
    pts = np.stack([px.ravel() * nx, py.ravel() * ny], 1)
    tree = cKDTree(pts % [nx, ny], boxsize=[nx, ny])
    u, v = UU, VV
    if warp_amount:
        u = UU + noise((key, "cu"), 4, 90) * warp_amount / nx
        v = VV + noise((key, "cv"), 4, 90) * warp_amount / ny
    q = np.stack([(u.ravel() % 1) * nx, (v.ravel() % 1) * ny], 1) % [nx, ny]
    d, i = tree.query(q, k=2, workers=4)
    f1 = d[:, 0].reshape(N, N).astype(np.float32)
    edge = (d[:, 1] - d[:, 0]).reshape(N, N).astype(np.float32)
    return f1, edge, i[:, 0].reshape(N, N)


def pick(ids, key, lo=0.0, hi=1.0):
    """One random number per cell."""
    return (lo + rng(key, "pick").random(int(ids.max()) + 1) * (hi - lo)).astype(np.float32)[ids]


# ---------------------------------------------------------------- colour

def rgb(r, g, b):
    return np.array([r, g, b], np.float32) / 255


def mix(a, b, t):
    if np.ndim(t) == 2 and max(np.ndim(a), np.ndim(b)) == 3:
        t = t[..., None]
    return a * (1 - t) + b * t


def paint(colour):
    return np.broadcast_to(colour, (N, N, 3)).astype(np.float32).copy()


def lum(c):
    return c[..., 0] * 0.299 + c[..., 1] * 0.587 + c[..., 2] * 0.114


def tone(c, k):
    return c * np.clip(k, 0, 3)[..., None]


def aim(c, target):
    """Moves the average to a chosen sRGB colour and keeps the variation."""
    return c * (rgb(*target) / (c.reshape(-1, 3).mean(0) + 1e-6))


# ---------------------------------------------------------------- scans

SCANS = {
    "cliff": ("polyhaven/marble_cliff_06/marble_cliff_06_{}_4k.jpg", "diff", "disp", "nor_gl", "rough"),
    "lichen": ("ambientcg/Rock063/Rock063_4K-JPG_{}.jpg", "Color", "Displacement", "NormalGL", "Roughness"),
    "moss": ("ambientcg/Moss001/Moss001_4K-JPG_{}.jpg", "Color", "Displacement", "NormalGL", "Roughness"),
    "grass": ("polyhaven/leafy_grass/leafy_grass_{}_4k.jpg", "diff", "disp", "nor_gl", "rough"),
    "sparse": ("polyhaven/sparse_grass/sparse_grass_{}_4k.jpg", "diff", "disp", "nor_gl", "rough"),
    "ground": ("polyhaven/grass_ground/grass_ground_{}_4k.jpg", "diff", "disp", "nor_gl", "rough"),
}
_scans = {}


def scan(name):
    """colour, height (0..1), slopes (upright: dh/dcol, dh/drow), roughness; baked shading taken out."""
    if name not in _scans:
        pattern, *maps = SCANS[name]

        def load(m, mode):
            im = Image.open(os.path.join(ASSETS, pattern.format(m))).convert(mode)
            im = im.resize((N, N), Image.LANCZOS)
            return np.asarray(im, np.float32) / 255

        col = load(maps[0], "RGB")
        h = load(maps[1], "L")
        nor = load(maps[2], "RGB") * 2 - 1
        rough = load(maps[3], "L")
        L = lum(col)
        col = col * ((L.mean() / (blur(L, 90) + 1e-3)) ** 0.75)[..., None]
        h = (h - h.mean()) / (h.std() * 4 + 1e-6)
        nz = np.maximum(nor[..., 2], 0.2)
        _scans[name] = (np.clip(col, 0, 1), h, -nor[..., 0] / nz, nor[..., 1] / nz, rough)
    return _scans[name]


SCANS2K = "out/scans"


def photo(name, turn=False):
    """A CC0 scan out of out/scans: colour with its baked shading taken out, height (about -0.5..0.5), slopes, roughness.
    turn: lay it on its side (grain that ran across runs upright)."""
    key = (name, turn)
    if key not in _scans:
        def load(m, mode):
            im = Image.open(f"{SCANS2K}/{name}.{m}.jpg").convert(mode).resize((N, N), Image.LANCZOS)
            return np.asarray(im, np.float32) / 255

        col, h, nor, rough = load("color", "RGB"), load("height", "L"), load("normal", "RGB") * 2 - 1, load("rough", "L")
        L = lum(col)
        col = np.clip(col * ((L.mean() / (blur(L, 120) + 1e-3)) ** 0.6)[..., None], 0, 1)
        h = (h - h.mean()) / (h.std() * 4 + 1e-6)
        nz = np.maximum(nor[..., 2], 0.2)
        sx, sy = -nor[..., 0] / nz, nor[..., 1] / nz
        if turn:
            col, h, sx, sy, rough = col.transpose(1, 0, 2), h.T, sy.T, sx.T, rough.T
        _scans[key] = (col, h, sx, sy, rough)
    return _scans[key]


def twice(key, maps, ox=0.37, oy=0.61):
    """Two readings of a scan laid over each other in patches, so none of its landmarks comes back in every tile."""
    m = smooth(-0.35, 0.35, noise((key, "twice"), 2, 7))
    col, h, sx, sy, r = maps
    a, b = UU + ox, VV + oy
    o = lambda x: mix(x, sample(x, 1 - a, b), m)
    L = lum(col)
    col = tone(col, np.minimum(1, L.mean() * 1.22 / (L + 1e-3)))  # its white veins would read as scratches
    return o(col), o(h), mix(sx, -sample(sx, 1 - a, b), m), o(sy), o(r)


def detail(a, sigma=30):
    """Fine luminance variation of a scan, around 1."""
    L = lum(a)
    return L / (blur(L, sigma) + 1e-3)


class Layer:
    """colour (sRGB 0..1), height in metres, roughness, and extra slopes from scanned normals."""

    def __init__(self, tile, color, height, rough, sx=None, sy=None):
        self.tile, self.color, self.height = tile, color, height
        self.rough = np.broadcast_to(np.asarray(rough, np.float32), (N, N)).astype(np.float32)
        self.sx = sx
        self.sy = sy

    def arrays(self):
        """Stored orientation: rows flipped, slopes recomputed to match."""
        h = self.height[::-1].astype(np.float32)
        px = self.tile / N
        sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px)
        sy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
        if self.sx is not None:
            sx = sx + self.sx[::-1]
            sy = sy - self.sy[::-1]
        c = np.clip(self.color[::-1], 0, 1)
        r = np.clip(self.rough[::-1], 0.04, 1)
        lo, hi = np.percentile(h, [0.5, 99.5])
        return c, r, sx, sy, np.clip((h - lo) / (hi - lo + 1e-9), 0, 1)


def speckle(key, c, strength=1.0):
    """Granite's crystals: dark mica, pale feldspar, a few millimetres each."""
    a = noise((key, "mica"), 260, 700, beta=0.2)
    b = noise((key, "feld"), 140, 420, beta=0.4)
    c = mix(c, c * 0.55, smooth(1.5, 2.4, a) * 0.8 * strength)
    c = mix(c, c * 1.28, smooth(1.0, 2.2, b) * 0.6 * strength)
    return c


# ---------------------------------------------------------------- stone

def quarry(key, layers, grey, hue=0.3):
    """Scans of rock laid over each other in patches and brought to one granite grey, at their true size and without
    a direction of their own. layers: (scan, repeats in the tile, turned, share of the surface)."""
    col = h = sx = sy = None
    for i, (name, reps, turned, share) in enumerate(layers):
        c0, h0, x0, y0, _ = photo(name, turned)
        L = lum(c0)
        k = np.minimum(L / L.mean(), 1.4) ** 0.8
        own = c0 / (L[..., None] + 1e-3)
        own = own / own.reshape(-1, 3).mean(0)
        c0 = rgb(*grey) * k[..., None] * mix(np.ones_like(own), own, hue)
        # Two readings of each, so none of its landmarks comes back in every tile.
        m = smooth(-0.3, 0.3, noise((key, i, "two"), 2, 7))
        u, v, u2, v2 = UU * reps, VV * reps, 1 - UU * reps + 0.37, VV * reps + 0.61
        two = lambda a: mix(sample(a, u, v), sample(a, u2, v2), m)
        now = two(c0), two(h0), mix(sample(x0, u, v), -sample(x0, u2, v2), m), two(y0)
        if i == 0:
            col, h, sx, sy = now
            continue
        n = noise((key, i, "patch"), 2, 24, beta=1.9)
        at = np.quantile(n, 1 - share)
        w = smooth(at - 0.25, at + 0.25, n + now[1] * 0.4)
        col, h, sx, sy = mix(col, now[0], w), mix(h, now[1], w), mix(sx, now[2], w), mix(sy, now[3], w)
    return col, h, sx, sy


def granite_wall():
    T = 5.4
    c, h, sx, sy = quarry("wall", [("rock_face_03", 2, False, 1), ("Rock030", 2, False, 0.38), ("Rock060", 2, True, 0.16)], (142, 137, 128))
    # Cracks that wander across it in every direction, open here and shut there.
    _, fine, ids = cells("wall-crack", 4, 4, warp_amount=0.5)
    gap = noise("wall-gap", 3, 14)
    crack = (1 - smooth(0.0, 0.022, fine)) * smooth(0.1, 1.2, gap)
    lip = (1 - smooth(0.0, 0.14, fine)) * smooth(0.1, 1.2, gap)
    plates = blur(pick(ids, "wall-plate", -1, 1), 5)
    height = h * 0.05 + noise("wall-swell", 2, 12, beta=2.0) * 0.045 + plates * 0.012 - crack * 0.05 - lip * 0.01
    c = tone(c, 1 + plates * 0.05 + noise("wall-big", 2, 10) * 0.07)
    # Iron in some of it, grey crust on more of it.
    c = mix(c, c * rgb(255, 224, 182), smooth(0.7, 2.0, noise("wall-iron", 2, 30)) * 0.55)
    crust = smooth(0.2, 1.2, noise("wall-crust", 3, 300, beta=1.2)) * smooth(-0.4, 1.0, noise("wall-crustm", 2, 8))
    c = mix(c, lum(c)[..., None] * rgb(232, 238, 226), crust * 0.4)
    c = speckle("wall", c, 0.7)
    c = mix(c, c * 0.42, crack * 0.9)
    return Layer(T, c, height, 0.90 - crust * 0.02 + crack * 0.05, sx * 0.85, sy * 0.85)


def granite_fresh():
    T = 2.0
    c, h, sx, sy = quarry("fresh", [("Rock030", 1, True, 1), ("rock_face_03", 1, False, 0.35)], (164, 158, 147), hue=0.2)
    c = speckle("fresh", c, 1.0)
    height = h * 0.018 + noise("fresh-r", 6, 600, beta=1.9) * 0.003
    return Layer(T, c, height, 0.84 + noise("fresh-q", 100, 500) * 0.04, sx * 0.7, sy * 0.7)


def lichen_spots(key, c, height, density, colour, nx=16, size=0.42):
    f1, _, ids = cells(key, nx, nx, warp_amount=0.45)
    keep = (pick(ids, (key, "k")) < density).astype(np.float32)
    radius = pick(ids, (key, "s"), 0.35, 1.0) * size
    d = f1 + noise((key, "e"), 40, 400, beta=1.1) * 0.035
    body = (1 - smooth(radius - 0.03, radius + 0.02, d)) * keep
    rim = body * smooth(radius - 0.14, radius - 0.02, d)
    grain = noise((key, "g"), 120, 600, beta=0.6)
    lc = tone(paint(colour), 1 + grain * 0.11 + rim * 0.14 - (1 - rim) * 0.04)
    return mix(c, lc, body * 0.9), height + body * 0.0022 * (1 + grain * 0.4), body


def granite_lichen():
    T = 4.0
    c, h, sx, sy = quarry("lich", [("Rock050", 2, True, 1), ("rock_wall_02", 2, False, 0.35), ("lichen_rock", 2, True, 0.3)], (126, 123, 113), hue=0.35)
    c = speckle("lich", c, 0.7)
    height = h * 0.045 + noise("lich-r", 3, 14, beta=2.0) * 0.03
    black = smooth(0.6, 1.8, noise("lich-black", 7, 300, beta=1.2))
    c = mix(c, c * rgb(112, 110, 104), black * 0.7)
    c, height, a = lichen_spots("lich-pale", c, height, 0.26, rgb(158, 161, 143), 15, 0.44)
    c, height, b = lichen_spots("lich-small", c, height, 0.26, rgb(172, 170, 156), 38, 0.34)
    c, height, o = lichen_spots("lich-ochre", c, height, 0.06, rgb(150, 122, 70), 30, 0.32)
    rough = 0.88 + (a + b) * 0.05
    return Layer(T, c, height, rough, sx * 0.8, sy * 0.8)


def courses(key, T, heights, lengths, joint, chip):
    """Cut blocks laid in courses. Returns the joint mask, distance inside a block (m), block id and local u, v (m)."""
    r = rng(key, "lay")
    heights = np.array(heights, np.float32)
    heights *= T / heights.sum()
    tops = np.concatenate([[0], np.cumsum(heights)])
    x = (UU * T + noise((key, "eu"), 6, 60) * 0.006 + noise((key, "eu2"), 60, 400) * chip * 0.35) % T
    y = (VV * T + noise((key, "ev"), 3, 30) * 0.008 + noise((key, "ev2"), 60, 400) * chip * 0.35) % T
    row = np.clip(np.searchsorted(tops, y, side="right") - 1, 0, len(heights) - 1)
    ids = np.zeros((N, N), np.int32)
    lu = np.zeros((N, N), np.float32)
    du = np.zeros((N, N), np.float32)
    wide = np.zeros((N, N), np.float32)
    block = 0
    for j in range(len(heights)):
        n = len(lengths[j % len(lengths)])
        lens = np.array(lengths[j % len(lengths)], np.float32) * r.uniform(0.9, 1.1, n)
        lens *= T / lens.sum()
        cuts = np.concatenate([[0], np.cumsum(lens)])
        shift = r.uniform(0, T) if j == 0 else (j * T * 0.37 + r.uniform(-0.15, 0.15)) % T
        m = row == j
        xx = (x[m] + shift) % T
        k = np.clip(np.searchsorted(cuts, xx, side="right") - 1, 0, n - 1)
        ids[m] = block + k
        lu[m] = xx - cuts[k]
        wide[m] = lens[k]
        du[m] = np.minimum(xx - cuts[k], cuts[k + 1] - xx)
        block += n
    lv = y - tops[row]
    tall = heights[row]
    dv = np.minimum(lv, tall - lv)
    # Rounded corners, then bites out of the edges.
    R = 0.035
    a, b = np.maximum(R - du, 0), np.maximum(R - dv, 0)
    d = np.where((a > 0) & (b > 0), R - np.sqrt(a * a + b * b), np.minimum(du, dv))
    bites = np.maximum(noise((key, "bite"), 14, 90) - 1.0, 0) * chip * 1.6
    inside = d - joint / 2 - bites * smooth(0.09, 0.02, d)
    mask = 1 - smooth(-0.002, 0.003, inside)
    return mask, inside, ids, lu, lv, wide, tall


def block_faces(key, ids, lu, lv, wide, tall, T):
    """Every block takes its own crop of the granite, its own tone, tilt and height."""
    r = rng(key, "faces")
    n = int(ids.max()) + 1
    ou, ov = r.random(n).astype(np.float32), r.random(n).astype(np.float32)
    flip = r.integers(0, 2, n) * 2 - 1
    col, h, sx, sy, _ = scan("cliff")
    u = ou[ids] + flip[ids] * (lu / 3.2)
    v = ov[ids] + lv / 3.2
    L = sample(lum(col), u, v)
    face_h = sample(h, u, v)
    nx = sample(sx, u, v) * flip[ids].astype(np.float32)
    ny = sample(sy, u, v)
    toneL = r.uniform(0.74, 1.12, n).astype(np.float32)[ids]
    warm = r.uniform(0, 1, n).astype(np.float32)[ids]
    c = paint(rgb(132, 127, 118)) * (((L / L.mean()) ** 0.32) * toneL)[..., None]
    c = mix(c, c * rgb(255, 236, 208), warm * 0.55)
    tiltx = r.uniform(-1, 1, n).astype(np.float32)[ids]
    tilty = r.uniform(-1, 1, n).astype(np.float32)[ids]
    lift = r.uniform(-1, 1, n).astype(np.float32)[ids]
    plane = (lu / wide - 0.5) * tiltx + (lv / tall - 0.5) * tilty
    return c, face_h, nx, ny, plane, lift


def paving():
    """The worn face of a flagstone and nothing else: joints, chips and tilts belong to the stones themselves."""
    T = 2.8
    col, h, sx, sy, _ = twice("pave", photo("Rock030"))
    L = lum(col)
    c = mix(paint(rgb(122, 117, 109)), aim(col, (120, 114, 105)), 0.35)
    c = tone(c, (L / L.mean()) ** 0.55)
    c = speckle("pave", c, 1.0)
    # Feet have ground down the high places and left them pale; the hollows hold what the rain washes about.
    swell = noise("pave-sw", 5, 26, beta=1.6)
    low = smooth(0.1, 1.6, -swell + noise("pave-g", 20, 300, beta=1.2) * 0.5)
    c = mix(c, c * rgb(150, 138, 122), low * 0.75)
    c = mix(c, c * 1.12, smooth(0.4, 1.8, swell) * 0.7)
    pits, _, ids = cells("pave-pit", 110, 110, warp_amount=0.5)
    pit = (1 - smooth(0.10, 0.32, pits)) * (pick(ids, "pave-pk") < 0.16)
    c = tone(c, 1 - pit * 0.35)
    _, ce, _ = cells("pave-crack", 3, 2, warp_amount=0.6)
    crack = (1 - smooth(0.0, 0.010, ce)) * smooth(0.7, 1.4, noise("pave-cm", 3, 9))
    c = mix(c, c * 0.42, crack)
    height = swell * 0.0011 + h * 0.004 - pit * 0.0016 - crack * 0.004 + noise("pave-r", 60, 700, beta=1.7) * 0.0005
    return Layer(T, c, height, 0.62 + low * 0.16 + noise("pave-q", 30, 300) * 0.04, sx * 0.10, sy * 0.10)


def ashlar():
    """Squared granite in courses, from a scan of an old floor of just such stones."""
    T = 2.5
    col, h, sx, sy, r = photo("rock_tile_floor")
    L = lum(col)
    c = mix(aim(col, (122, 116, 106)), paint(rgb(120, 114, 104)) * (L / L.mean())[..., None], 0.3)
    joint = smooth(-0.12, -0.42, blur(h, 3))
    grime = smooth(0.1, 1.7, noise("ash-g", 3, 160, beta=1.3, ay=3))
    c = mix(c, c * rgb(138, 128, 112), grime * 0.8)
    run = smooth(0.7, 1.9, noise("ash-run", 5, 160, beta=1.2, ay=8))
    c = mix(c, c * rgb(96, 90, 80), run * 0.7)
    c = mix(c, c * 0.55, joint)
    moss = smooth(0.3, 1.6, noise("ash-m", 5, 120)) * joint
    c = mix(c, rgb(62, 68, 40), moss * 0.6)
    return Layer(T, c, h * 0.030, np.clip(r * 0.35 + 0.52, 0.5, 0.95), sx * 0.45, sy * 0.45)


def step_stone():
    """Cut granite without joints: coarse crystals, the last of the mason's chisel strokes, soot in the pits."""
    T = 2.4
    col, h, sx, sy, _ = twice("step", photo("Rock030"), 0.13, 0.29)
    L = lum(col)
    c = mix(paint(rgb(124, 119, 110)), aim(col, (122, 116, 107)), 0.35)
    c = tone(c, (L / L.mean()) ** 0.45)
    c = speckle("step", c, 1.3)
    lean = noise("step-lean", 2, 5) * 0.12 + 0.5
    stroke = np.sin((UU * T * np.cos(lean) + VV * T * np.sin(lean)) * 2 * np.pi / 0.034 + noise("step-tw", 20, 120) * 2.2)
    tool = smooth(0.35, 1.0, stroke) * smooth(-0.2, 1.0, noise("step-tm", 12, 120))
    pits, _, ids = cells("step-pit", 90, 90, warp_amount=0.4)
    pit = (1 - smooth(0.12, 0.3, pits)) * (pick(ids, "step-pk") < 0.18)
    grime = smooth(0.0, 1.7, noise("step-g", 4, 240, beta=1.3))
    c = mix(c, c * rgb(158, 146, 128), grime * 0.8)
    c = tone(c, 1 - 0.32 * pit - 0.10 * tool)
    height = h * 0.007 + noise("step-r", 8, 600, beta=1.9) * 0.0016 - pit * 0.0025 - tool * 0.0012
    return Layer(T, c, height, 0.70 + grime * 0.14, sx * 0.22, sy * 0.22)


def gravel():
    T = 2.2
    soil = tone(paint(rgb(74, 62, 46)), 1 + noise("gr-s", 40, 500, beta=1.0) * 0.14)
    height = noise("gr-h", 6, 300, beta=1.8) * 0.004
    c = soil
    rough = np.full((N, N), 0.93, np.float32)
    grain = noise("gr-g", 150, 600, beta=0.4)
    for key, n, r, keep, lift in (("gr-a", 90, 0.62, 0.8, 0.008), ("gr-b", 46, 0.55, 0.55, 0.018), ("gr-c", 20, 0.42, 0.3, 0.035)):
        f1, edge, ids = cells(key, n, n, warp_amount=0.3)
        on = pick(ids, (key, "k")) < keep
        radius = pick(ids, (key, "r"), 0.6, 1.0) * r
        dome = np.clip(1 - (f1 / radius) ** 2, 0, 1) * smooth(0.02, 0.16, edge) * on
        body = smooth(0.0, 0.12, dome)
        warm = pick(ids, (key, "w"))
        stone = mix(paint(rgb(128, 125, 118)), rgb(122, 104, 84), warm)
        stone = tone(stone, pick(ids, (key, "t"), 0.66, 1.25) + grain * 0.07)
        c = mix(c, c * 0.6, smooth(0.0, 0.06, dome) * 0.6 * (1 - body))
        c = mix(c, stone, body)
        height = np.maximum(height, body * (np.sqrt(dome) * lift))
        rough = mix(rough, 0.78, body)
    return Layer(T, c, height, rough)


# ---------------------------------------------------------------- ground

def strokes(key, count, length, width, colours, T):
    """Fallen needles and twigs, drawn so they wrap. Returns colour and coverage."""
    r = rng(key)
    col = Image.new("RGB", (N, N), (0, 0, 0))
    cov = Image.new("L", (N, N), 0)
    dc, da = ImageDraw.Draw(col), ImageDraw.Draw(cov)
    px = N / T
    for _ in range(count):
        x, y = r.random(2) * N
        a = r.random() * np.pi * 2
        ln = length * r.uniform(0.6, 1.3) * px
        dx, dy = np.cos(a) * ln, np.sin(a) * ln
        tint = np.array(colours[r.integers(len(colours))]) * r.uniform(0.75, 1.2)
        fill = tuple(int(v) for v in np.clip(tint, 0, 255))
        w = max(1, int(round(width * r.uniform(0.7, 1.4) * px)))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -ln < x + ox < N + ln and -ln < y + oy < N + ln:
                    line = [x + ox, y + oy, x + ox + dx, y + oy + dy]
                    dc.line(line, fill=fill, width=w)
                    da.line(line, fill=255, width=w)
    return np.asarray(col, np.float32) / 255, np.asarray(cov, np.float32) / 255


def blend_scans(key, a, b, scale=(1, 1)):
    ca, ha, xa, ya, ra = scan(a)
    cb, hb, xb, yb, rb = scan(b)
    m = smooth(-1.2, 1.2, noise((key, "m"), 4, 60, beta=1.2) + (hb - ha) * 0.4)
    mean = (ca.mean((0, 1)) + cb.mean((0, 1))) / 2
    ca = np.clip(ca * mean / ca.mean((0, 1)), 0, 1)
    cb = np.clip(cb * mean / cb.mean((0, 1)), 0, 1)
    return mix(ca, cb, m), ha * (1 - m) + hb * m, xa * (1 - m) + xb * m, ya * (1 - m) + yb * m, ra * (1 - m) + rb * m


def turf():
    """What grows over rock and soil: short grass and moss with bare, brown patches."""
    T = 2.2
    a = twice("turf", photo("forrest_ground_01"))
    b = photo("Ground037")
    m = smooth(-0.6, 0.6, noise("turf-m", 3, 40, beta=1.3) + (b[1] - a[1]) * 0.5)
    c, h, sx, sy, r = (mix(x, y, m) for x, y in zip(a, b))
    c = aim(c, (74, 72, 42))
    dry = smooth(0.1, 1.4, noise("turf-dry", 4, 40))
    c = mix(c, lum(c)[..., None] * rgb(255, 240, 190), 0.25)
    c = mix(c, c * rgb(255, 214, 160) * 1.15, dry * 0.5)
    clump = noise("turf-t", 12, 110, beta=1.4)
    c = tone(c, 1 + clump * 0.1)
    return Layer(T, c, h * 0.03 + clump * 0.010, 0.88 + r * 0.08, sx * 0.9, sy * 0.9)


def moss():
    """Cushions of moss: the scan's own domes, dark between them, browned here and there."""
    T = 0.9
    c, h, sx, sy, _ = photo("Moss002")
    lump = noise("moss-n", 3, 14)
    c = mix(c, c * rgb(255, 196, 130) * 1.2, smooth(0.3, 1.6, noise("moss-brown", 3, 60)) * 0.45)
    c = tone(c, (0.62 + 0.38 * smooth(-0.5, 0.35, h)) * (1 + lump * 0.12) * np.clip(detail(c, 12), 0.6, 1.5) ** 0.5)
    c = aim(c, (50, 56, 28))
    return Layer(T, c, h * 0.022 + lump * 0.012, 0.95, sx * 0.5, sy * 0.5)


def forest_floor():
    """Dark mountain soil with small stones, under needles, twigs and a little moss."""
    T = 2.4
    a = twice("floor", photo("forest_ground_04"))
    b = photo("forrest_ground_01")
    m = smooth(0.1, 0.9, noise("floor-m", 3, 40, beta=1.3)) * 0.6
    c, h, sx, sy, r = (mix(x, y, m) for x, y in zip(a, b))
    c = aim(c, (62, 48, 34))
    c = tone(c, 1 - smooth(0.1, 1.3, noise("floor-hum", 4, 90)) * 0.35)
    nc, na = strokes("needles", 4200, 0.085, 0.0020, [(118, 84, 48), (98, 68, 38), (134, 106, 66), (76, 56, 38)], T)
    # Needles lie in drifts, not everywhere alike.
    na = na * smooth(-0.5, 0.7, noise("floor-drift", 3, 24))
    c = tone(c, 1 - np.clip(blur(na, 4) * 1.3, 0, 0.35) * (1 - na))
    c = mix(c, nc, na * 0.9)
    tc, ta = strokes("twigs", 90, 0.2, 0.007, [(66, 52, 40), (84, 74, 62)], T)
    c = mix(c, tc, ta)
    return Layer(T, c, h * 0.03 + blur(na, 1) * 0.004 + blur(ta, 2.5) * 0.010, 0.86 + r * 0.08, sx * 0.9, sy * 0.9)


# ---------------------------------------------------------------- bark and wood (grain runs up)

def bark_pine():
    """Old pine: the scan's flaking plates, with the furrows between them cut deeper and darker."""
    T = 1.0
    c, h, sx, sy, r = photo("pine_bark")
    deep = smooth(0.02, -0.30, h - blur(h, 40))
    c = aim(mix(c, lum(c)[..., None] * rgb(255, 232, 214), 0.45), (82, 67, 56))  # the scan is a young tree's: too red
    c = mix(c, tone(paint(rgb(30, 22, 18)), np.clip(detail(c, 8), 0.6, 1.5)), deep * 0.8)
    grey = smooth(0.3, 1.7, noise("pine-grey", 5, 120)) * (1 - deep)
    c = mix(c, rgb(122, 116, 104) * np.clip(detail(c, 16), 0.6, 1.5)[..., None], grey * 0.55)
    height = h * 0.05 - deep * 0.010
    c, height, _ = lichen_spots("pine-lich", c, height, 0.08, rgb(130, 134, 112), 17, 0.3)
    return Layer(T, c, height, 0.84 + r * 0.1, sx * 0.8, sy * 0.8)


def bark_old():
    """The cherry and other old broadleaves: long narrow ridges, weathered silver, some moss in the seams."""
    T = 1.0
    c, h, sx, sy, r = photo("Bark012")
    knots = photo("knotted_pine_bark")
    big = smooth(0.15, 0.6, np.abs(knots[1]))
    h = mix(h, knots[1] * 0.8, big * 0.7)
    deep = smooth(0.0, -0.35, h)
    c = aim(mix(c, knots[0], big * 0.8), (84, 76, 66))
    c = mix(c, rgb(120, 118, 110) * np.clip(detail(c, 16), 0.6, 1.5)[..., None], smooth(0.0, 1.5, noise("old-grey", 4, 90)) * 0.6)
    c = tone(c, 1 - 0.68 * deep)
    seam = smooth(0.4, 1.5, noise("old-moss", 4, 60)) * deep
    c = mix(c, rgb(58, 62, 34), seam * 0.6)
    return Layer(T, c, h * 0.04, 0.88 + r * 0.06, sx * 0.8, sy * 0.8)


def wood(key, T, base, late, checks, weather):
    """Sawn timber, grain upright: growth rings, fibres, drying checks, a few knots."""
    wander = noise((key, "w"), 2, 10, beta=2.0, ay=3) * 0.008 + noise((key, "w2"), 8, 40, ay=4) * 0.0007
    u = UU + wander
    kf, _, kids = cells((key, "knot"), 3, 2)
    knot_on = pick(kids, (key, "kon")) < 0.5
    knot = (1 - smooth(0.05, 0.11, kf)) * knot_on
    uu_off = np.sin(UU * 3 * 2 * np.pi)
    u = u + np.exp(-(kf / 0.2) ** 2) * knot_on * 0.012 * np.sign(uu_off)
    bands = sample(noise((key, "bands"), 14, 110, beta=0.8, ay=60), u, VV)
    rings = smooth(0.2, 1.4, bands)
    fibre = sample(noise((key, "fibre"), 90, 650, beta=0.5, ay=40), u, VV)
    c = mix(paint(rgb(*base)), rgb(*late), rings * 0.75)
    c = tone(c, 1 + fibre * 0.09 + noise((key, "t"), 2, 14, ay=2.5) * 0.07)
    slit = sample(noise((key, "slit"), 9, 90, beta=1.0, ay=40), u, VV)
    check = smooth(2.5 - checks, 3.1 - checks, slit) * smooth(-0.2, 0.9, noise((key, "cm"), 3, 20, ay=3))
    c = mix(c, c * 0.3, check)
    c = mix(c, rgb(46, 32, 22), knot * 0.85)
    c = mix(c, c * rgb(150, 142, 130), smooth(0.3, 1.8, noise((key, "st"), 3, 120, ay=3)) * weather)
    height = -rings * 0.0006 * (1 + weather) + fibre * 0.00035 * (1 + weather) - check * 0.004 + knot * 0.001 + wander * 0.004
    rough = 0.66 + weather * 0.2 + check * 0.1 - rings * 0.06
    return Layer(T, c, height, rough)


def wood_grey():
    """Timber the paint left long ago, from a scan: silver, split along the grain."""
    col, h, sx, sy, r = photo("rough_wood")
    c = aim(col, (112, 104, 94))
    c = mix(c, c * rgb(170, 160, 146), smooth(0.2, 1.7, noise("wg-st", 3, 120, ay=3)) * 0.8)
    return Layer(1.2, c, h * 0.010, np.clip(r * 0.3 + 0.62, 0.6, 0.95), sx * 0.45, sy * 0.45)


def wood_dark():
    """The same old timber under centuries of oil and incense."""
    col, h, sx, sy, r = photo("rough_wood")
    f = lambda a: sample(a, 1 - UU, VV + 0.41)
    L = lum(f(col))
    c = paint(rgb(74, 53, 38)) * ((L / L.mean()) ** 0.7)[..., None]
    c = mix(c, aim(f(col), (72, 56, 43)), 0.4)
    c = mix(c, c * rgb(150, 140, 128), smooth(0.4, 1.9, noise("wd-st", 3, 160, ay=3)) * 0.6)
    return Layer(1.0, c, f(h) * 0.007, 0.56 + smooth(0.3, 1.8, noise("wd-q", 4, 90, ay=4)) * 0.2, -f(sx) * 0.32, f(sy) * 0.32)


def flakes(key, T, amount, up=2.0):
    """Where old paint has let go: ragged patches, drawn out along the grain."""
    n = noise((key, "a"), 3, 220, beta=1.75, ay=up) + noise((key, "b"), 30, 400, beta=0.9) * 0.16
    cut = np.quantile(n[::4, ::4], 1 - amount)
    return n - cut


def coat(key, T, paint_rgb, under_rgb, bare, amount, chalk):
    wd = wood((key, "wood"), T, (118, 104, 88), (80, 66, 52), 0.9, 0.9)
    n = flakes(key, T, amount)
    lost = smooth(-0.015, 0.015, n)
    under = smooth(-0.42, -0.38, n) * (1 - lost)
    top = tone(paint(rgb(*paint_rgb)), 1 + noise((key, "fade"), 2, 30) * 0.1 + noise((key, "g"), 100, 500) * 0.035)
    top = mix(top, rgb(*chalk), smooth(0.2, 2.0, noise((key, "chalk"), 3, 160, beta=1.2, ay=1.6)) * 0.55)
    grime = smooth(0.5, 2.0, noise((key, "grime"), 4, 200, beta=1.3, ay=5))
    top = mix(top, top * rgb(112, 100, 88), grime * 0.7)
    _, edge, _ = cells((key, "craze"), 34, 14, warp_amount=0.5)
    craze = (1 - smooth(0.0, 0.05, edge)) * smooth(-0.3, 1.2, noise((key, "cm"), 4, 40))
    top = mix(top, top * 0.55, craze * 0.8)
    under_c = tone(paint(rgb(*under_rgb)), 1 + noise((key, "u"), 60, 500) * 0.12)
    c = mix(top, under_c, under)
    c = mix(c, wd.color * rgb(*bare), lost)
    lip = smooth(-0.08, -0.015, n) * (1 - lost)
    height = wd.height * (0.25 + 0.75 * lost) + (1 - lost) * 0.0011 - under * 0.0005 + lip * 0.0006 - craze * 0.0004 * (1 - lost)
    rough = mix(0.46 + grime * 0.2 + under * 0.25, wd.rough, lost)
    return Layer(T, c, height, rough)


def lacquer_red():
    """Red lacquer letting go of the wood: the pattern of the loss is a scan of paint that did just that."""
    T = 1.0
    col, h, sx, sy, r = photo("wood_peeling_paint_weathered", turn=True)
    wood_c, wood_h, wx, wy, _ = photo("rough_wood")
    # There the bare wood is orange and the paint is dark.
    bare = smooth(0.03, 0.12, blur(col[..., 0] - col[..., 2], 0.8))
    let_go = smooth(-0.35, 0.75, noise("red-where", 2, 8, ay=1.6))
    lost = bare * let_go
    edge = blur(lost, 5) * (1 - lost)
    L = detail(col, 24)
    top = tone(paint(rgb(104, 34, 27)), np.clip(L ** 0.5, 0.6, 1.25) + noise("red-fade", 2, 30) * 0.09)
    top = mix(top, rgb(132, 80, 66), smooth(0.3, 2.1, noise("red-chalk", 3, 160, beta=1.2, ay=1.6)) * 0.5)
    grime = smooth(0.5, 2.0, noise("red-grime", 4, 200, beta=1.3, ay=5))
    top = mix(top, top * rgb(112, 100, 88), grime * 0.75)
    top = mix(top, top * 0.5, smooth(0.15, 0.5, edge) * 0.6)
    under = mix(aim(wood_c, (112, 98, 82)), aim(col, (112, 84, 62)), 0.35)
    c = mix(top, under, lost)
    height = (1 - lost) * 0.0010 + wood_h * 0.004 * lost + edge * 0.0008
    rough = mix(0.44 + grime * 0.22, 0.84, lost)
    return Layer(T, c, height, rough, sx * 0.25 * let_go + wx * 0.25 * lost, sy * 0.25 * let_go + wy * 0.25 * lost)


def paint_teal():
    return coat("teal", 1.1, (62, 84, 78), (148, 142, 124), (220, 218, 214), 0.17, (106, 122, 112))


def lacquer_black():
    T = 1.25
    c = tone(paint(rgb(28, 22, 20)), 1 + noise("blk-t", 3, 60) * 0.12)
    wear = smooth(0.7, 2.2, noise("blk-w", 3, 260, beta=1.3, ay=2))
    c = mix(c, rgb(72, 34, 22), wear * 0.7)
    _, edge, _ = cells("blk-craze", 30, 18, warp_amount=0.5)
    craze = (1 - smooth(0.0, 0.04, edge)) * smooth(0.0, 1.2, noise("blk-cm", 4, 30))
    c = mix(c, rgb(66, 52, 42), craze * 0.6)
    n = flakes("blk-f", T, 0.035)
    lost = smooth(-0.01, 0.01, n)
    c = mix(c, tone(paint(rgb(82, 66, 50)), 1 + noise("blk-g", 40, 500, ay=8) * 0.16), lost)
    height = noise("blk-h", 4, 60, beta=1.8) * 0.0012 - craze * 0.0003 - lost * 0.001
    return Layer(T, c, height, mix(0.24 + wear * 0.2 + craze * 0.2, 0.75, lost))


# ---------------------------------------------------------------- roof

def tile_glaze():
    T = 0.85
    c = mix(paint(rgb(42, 56, 49)), rgb(54, 62, 48), smooth(-1, 1.4, noise("gl-h", 2, 20)))
    c = tone(c, 1 + noise("gl-t", 3, 30) * 0.16 + noise("gl-f", 60, 400) * 0.04)
    # Glaze pools darker where it ran thick.
    c = tone(c, 1 - smooth(0.2, 1.8, noise("gl-run", 4, 60, ay=4)) * 0.25)
    _, edge, _ = cells("gl-crackle", 26, 26, warp_amount=0.45)
    crackle = 1 - smooth(0.0, 0.055, edge)
    c = mix(c, c * 0.5 + rgb(14, 12, 6), crackle * 0.75)
    n = flakes("gl-lost", T, 0.03, up=1.3)
    lost = smooth(-0.01, 0.012, n)
    halo = smooth(-0.3, 0.0, n) * (1 - lost)
    c = mix(c, rgb(112, 104, 74), halo * 0.45)
    grit = noise("gl-grit", 80, 600, beta=0.6)
    clay = tone(paint(rgb(112, 96, 78)), 1 + grit * 0.13 + noise("gl-c", 6, 60) * 0.14)
    c = mix(c, clay, lost)
    dust = smooth(0.8, 2.2, noise("gl-dust", 5, 200, beta=1.2))
    c = mix(c, rgb(104, 100, 84), dust * 0.4)
    height = (1 - lost) * 0.0014 + noise("gl-w", 3, 40, beta=2.0) * 0.0012 - crackle * 0.00025 + lost * grit * 0.0004
    rough = mix(0.16 + crackle * 0.3 + halo * 0.2 + dust * 0.45, 0.85, lost)
    return Layer(T, c, height, rough)


def tile_clay():
    T = 0.95
    c = mix(paint(rgb(84, 86, 86)), rgb(96, 88, 78), smooth(0.2, 1.8, noise("cl-h", 2, 30)))
    grit = noise("cl-grit", 90, 600, beta=0.5)
    pits, _, ids = cells("cl-pit", 70, 70, warp_amount=0.4)
    pit = (1 - smooth(0.1, 0.3, pits)) * (pick(ids, "cl-pk") < 0.25)
    c = tone(c, 1 + grit * 0.1 + noise("cl-t", 4, 60) * 0.12 - pit * 0.35)
    soot = smooth(0.3, 1.9, noise("cl-soot", 3, 120, beta=1.3, ay=3))
    c = tone(c, 1 - soot * 0.35)
    height = noise("cl-r", 8, 500, beta=1.8) * 0.0012 - pit * 0.0012
    c, height, a = lichen_spots("cl-lich", c, height, 0.16, rgb(146, 150, 132), 12, 0.3)
    return Layer(T, c, height, 0.84 - soot * 0.06)


# ---------------------------------------------------------------- metal

def hammered(key, n):
    f1, _, _ = cells((key, "ham"), n, n, warp_amount=0.2)
    return np.clip(f1, 0, 0.9) ** 2


def gilt():
    T = 0.7
    c = mix(paint(rgb(188, 142, 74)), rgb(148, 108, 52), smooth(-0.8, 1.4, noise("gi-t", 3, 50)))
    c = tone(c, 1 + noise("gi-f", 80, 500) * 0.05)
    # Leaf was laid in squares; the laps still show.
    sq = np.maximum(np.abs(((UU * 9 + noise("gi-lw", 4, 40) * 0.05) % 1) - 0.5), np.abs(((VV * 9 + noise("gi-lw2", 4, 40) * 0.05) % 1) - 0.5))
    lap = smooth(0.47, 0.5, sq)
    c = tone(c, 1 - lap * 0.16)
    n = flakes("gi-w", T, 0.11, up=1.3)
    rubbed = smooth(-0.35, 0.02, n)
    lost = smooth(-0.01, 0.01, n)
    c = mix(c, rgb(128, 66, 34), rubbed * 0.7)
    lacquer = tone(paint(rgb(52, 32, 22)), 1 + noise("gi-l", 30, 400) * 0.2)
    c = mix(c, lacquer, lost)
    tarnish = smooth(0.4, 1.9, noise("gi-tar", 5, 200, beta=1.2, ay=2))
    c = mix(c, c * rgb(130, 112, 84), tarnish * 0.7)
    height = (1 - lost) * 0.0004 + hammered("gi", 14) * 0.0016 + lap * 0.00015
    return Layer(T, c, height, mix(0.27 + tarnish * 0.25 + rubbed * 0.12, 0.6, lost))


def bronze():
    T = 1.1
    c = mix(paint(rgb(62, 47, 32)), rgb(42, 34, 26), smooth(-0.8, 1.2, noise("br-t", 3, 60)))
    c = tone(c, 1 + noise("br-f", 90, 600, beta=0.6) * 0.09)
    relief = noise("br-r", 6, 260, beta=1.7)
    low = smooth(0.1, 1.4, -relief * 0.6 + noise("br-v", 4, 240, beta=1.3))
    run = smooth(0.6, 2.0, noise("br-run", 5, 180, beta=1.1, ay=7))
    green = np.clip(low * 0.85 + run * 0.6, 0, 1) * smooth(-1.2, 0.8, noise("br-grain", 60, 500, beta=0.7))
    verd = mix(paint(rgb(70, 104, 88)), rgb(108, 138, 116), smooth(0, 1.6, noise("br-v2", 20, 300)))
    c = mix(c, verd, green * 0.9)
    height = relief * 0.0008 + green * 0.0004 + hammered("br", 26) * 0.0005
    return Layer(T, c, height, 0.40 + green * 0.42)


def bronze_bright():
    T = 1.0
    c = mix(paint(rgb(136, 102, 62)), rgb(100, 74, 46), smooth(-0.8, 1.2, noise("bb-t", 3, 60)))
    scratch = noise("bb-s", 80, 650, beta=0.6, ax=8)
    c = tone(c, 1 + scratch * 0.05 + noise("bb-f", 90, 600) * 0.05)
    c = mix(c, rgb(66, 50, 34), smooth(0.5, 1.8, noise("bb-d", 5, 200, beta=1.2)) * 0.7)
    height = noise("bb-r", 6, 260, beta=1.8) * 0.0005 + scratch * 0.00005
    return Layer(T, c, height, 0.30 + smooth(0.0, 1.5, noise("bb-q", 4, 80)) * 0.18)


def iron():
    T = 1.0
    c = tone(paint(rgb(58, 54, 51)), 1 + noise("ir-f", 70, 600, beta=0.6) * 0.1)
    rust_m = smooth(0.0, 1.3, noise("ir-r", 4, 260, beta=1.25))
    run = smooth(0.7, 2.0, noise("ir-run", 5, 150, beta=1.1, ay=8))
    rust = mix(paint(rgb(98, 56, 32)), rgb(62, 38, 28), smooth(-0.8, 1.2, noise("ir-r2", 30, 400)))
    m = np.clip(rust_m * 0.85 + run * 0.6, 0, 1)
    c = mix(c, rust, m)
    scale_h = noise("ir-h", 20, 500, beta=1.4)
    height = hammered("ir", 12) * 0.004 + scale_h * m * 0.0006
    return Layer(T, c, height, 0.50 + m * 0.38)


# ---------------------------------------------------------------- plaster, cloth, rope

def plaster(key, face, under, stain_tint, lost_amount):
    T = 2.85
    c = tone(paint(rgb(*face)), 1 + noise((key, "t"), 3, 30) * 0.09 + noise((key, "f"), 120, 600) * 0.035)
    # Trowel sweeps.
    trowel = noise((key, "tr"), 5, 60, beta=1.9)
    run = smooth(0.1, 1.9, noise((key, "run"), 3, 150, beta=1.35, ay=8))
    c = mix(c, c * rgb(*stain_tint), run * 0.75)
    bloom = smooth(0.8, 2.2, noise((key, "bl"), 4, 180, beta=1.3))
    c = mix(c, c * 1.16 + 0.02, bloom * 0.6)
    _, edge, _ = cells((key, "crack"), 6, 5, warp_amount=0.65)
    crack = (1 - smooth(0.0, 0.012, edge)) * smooth(-0.2, 0.9, noise((key, "cm"), 3, 14))
    n = flakes((key, "lost"), T, lost_amount, up=0.9)
    lost = smooth(-0.008, 0.01, n)
    grit = noise((key, "grit"), 80, 600, beta=0.6)
    u = tone(paint(rgb(*under)), 1 + grit * 0.14 + noise((key, "u"), 8, 80) * 0.1)
    c = mix(c, u, lost)
    c = mix(c, c * 0.42, crack)
    height = trowel * 0.0022 + (1 - lost) * 0.006 - crack * 0.0025 + grit * (0.00025 + lost * 0.0008)
    return Layer(T, c, height, 0.86 + lost * 0.08 - run * 0.08)


def plaster_red():
    return plaster("pr", (128, 60, 44), (128, 112, 90), (118, 104, 92), 0.07)


def plaster_white():
    return plaster("pw", (172, 166, 152), (130, 118, 98), (156, 146, 124), 0.05)


def cloth():
    T = 0.17
    k = 64
    wu = UU + noise("cl-wu", 4, 40) * 0.0022
    wv = VV + noise("cl-wv", 4, 40) * 0.0022
    warp_t = np.abs(np.sin(wu * k * np.pi))
    weft_t = np.abs(np.sin(wv * k * np.pi))
    over = ((np.floor(wu * k) + np.floor(wv * k)) % 2).astype(np.float32)
    over = blur(over, 3)
    weave = warp_t * (0.55 + 0.45 * over) * (1 - over * 0.0) + weft_t * (1 - 0.45 * over)
    slub = noise("cl-slub", 30, 300, ay=10) * 0.04 + noise("cl-slub2", 30, 300, ax=10) * 0.04
    c = tone(paint(rgb(214, 210, 202)), 0.82 + 0.13 * weave + slub + noise("cl-t", 3, 30) * 0.05)
    height = weave * 0.00035 + slub * 0.0004
    return Layer(T, c, height, 0.90)


def rope():
    T = 0.25
    # Three strands laid round: diagonal ridges, each made of fine yarns.
    phase = (UU * 6 + VV * 6 + noise("rp-w", 3, 30) * 0.03) % 1
    strand = np.sqrt(np.abs(np.sin(phase * np.pi)))
    yarn = 0.5 + 0.5 * np.sin((UU * 34 - VV * 10 + noise("rp-y", 10, 90) * 0.06) * 2 * np.pi)
    fuzz = noise("rp-f", 100, 600, beta=0.5)
    c = mix(paint(rgb(138, 112, 76)), rgb(106, 90, 68), smooth(-0.6, 1.2, noise("rp-t", 3, 30)))
    c = tone(c, 0.42 + 0.58 * strand + (yarn - 0.5) * 0.18 + fuzz * 0.1)
    height = strand * 0.006 + yarn * 0.0008 + fuzz * 0.0002
    return Layer(T, c, height, 0.92)


# ---------------------------------------------------------------- the later stops

def veins(key, lo, hi, width, bend=0.05):
    """Thin wandering lines: where a soft noise crosses zero."""
    n = warp(noise((key, "v"), lo, hi, beta=1.8), (key, "vw"), bend, 3, 90)
    return 1 - smooth(0.0, width, np.abs(n))


def marble():
    """Old white marble: grey veins, rain streaks, the polish long gone."""
    T = 2.5
    cloud = noise("mb-cloud", 2, 40, beta=1.7)
    c = mix(paint(rgb(198, 193, 182)), rgb(170, 169, 164), smooth(-0.4, 1.6, cloud))
    c = mix(c, rgb(206, 196, 172), smooth(0.5, 2.0, noise("mb-warm", 2, 20)) * 0.6)
    # The veins run aslant, as bedded stone does: two broad ones and finer ones that leave them.
    def lines(key, nu, nv, wander, width):
        phase = UU * nu + VV * nv + noise((key, "a"), 2, 9, beta=2.6) * wander + noise((key, "b"), 12, 90, beta=1.8) * wander * 0.035
        d = np.abs(phase % 1 - 0.5) / np.hypot(nu, nv) * T
        w = width * np.clip(1 + noise((key, "w"), 4, 30) * 0.7, 0.15, 3)
        return np.exp(-((d / w) ** 2))

    main = lines("mb-main", 1, 2, 0.14, 0.032) * smooth(-0.9, 0.7, noise("mb-m", 2, 9))
    halo = blur(main, 22)
    fine = lines("mb-fine", 3, 4, 0.22, 0.006) * smooth(-0.1, 1.2, noise("mb-fm", 3, 14))
    grain = noise("mb-grain", 200, 700, beta=0.3)
    c = mix(c, rgb(138, 140, 142), np.clip(halo * 1.3, 0, 0.6))
    c = mix(c, rgb(100, 103, 108), np.clip(main * (0.7 + 0.25 * noise("mb-vt", 20, 200)), 0, 0.85))
    c = mix(c, rgb(128, 126, 120), fine * 0.6)
    c = tone(c, 1 + grain * 0.035)
    run = smooth(0.9, 2.6, noise("mb-run", 4, 90, beta=1.5, ay=12))
    c = mix(c, c * rgb(178, 168, 146), run * 0.45)
    grime = smooth(0.4, 2.0, noise("mb-grime", 3, 200, beta=1.3))
    c = mix(c, c * rgb(170, 160, 138), grime * 0.55)
    pits, _, ids = cells("mb-pit", 180, 180, warp_amount=0.5)
    pit = (1 - smooth(0.1, 0.34, pits)) * (pick(ids, "mb-pk") < 0.07 + 0.08 * run)
    c = tone(c, 1 - pit * 0.22)
    height = noise("mb-sw", 4, 30, beta=1.8) * 0.0012 + noise("mb-r", 40, 700, beta=1.5) * 0.00045 - pit * 0.0018 - fine * 0.0006
    rough = 0.46 + grime * 0.2 + run * 0.12 + pit * 0.2 + grain * 0.02
    return Layer(T, c, height, rough)


def jade():
    """Cut nephrite: cloud inside the stone, fine pale veins, small healed fractures, polished."""
    T = 1.4
    deep = warp(noise("jd-deep", 2, 30, beta=1.7), "jd-dw", 0.035, 2, 30)
    c = mix(paint(rgb(104, 152, 108)), rgb(56, 108, 78), smooth(-0.4, 2.0, deep))
    c = mix(c, rgb(160, 192, 134), smooth(0.0, 2.4, -deep))
    milk = smooth(0.4, 2.2, warp(noise("jd-milk", 3, 70, beta=1.6), "jd-mw", 0.02))
    c = mix(c, rgb(198, 212, 168), milk * 0.5)
    fibre = warp(noise("jd-fib", 40, 400, beta=1.0, ay=3), "jd-fw", 0.05, 3, 40)
    c = tone(c, 1 + fibre * 0.07)
    spot = smooth(2.0, 3.0, noise("jd-spot", 60, 300, beta=0.8))
    c = mix(c, rgb(16, 30, 22), spot * 0.8)
    pale = veins("jd-pale", 3, 20, 0.04, 0.025) * smooth(-0.2, 1.3, noise("jd-pm", 3, 12))
    c = mix(c, rgb(214, 224, 188), pale * 0.6)
    _, edge, _ = cells("jd-crack", 6, 6, warp_amount=0.55)
    crack = (1 - smooth(0.0, 0.02, edge)) * smooth(0.6, 1.6, noise("jd-cm", 4, 16))
    c = mix(c, rgb(150, 122, 62), crack * 0.7)
    rust = smooth(1.1, 2.4, noise("jd-rust", 3, 90, beta=1.4))
    c = mix(c, rgb(128, 96, 44), rust * 0.5)
    height = noise("jd-h", 4, 40, beta=2.0) * 0.0005 - crack * 0.0005 - spot * 0.0001
    return Layer(T, c, height, 0.13 + crack * 0.3 + smooth(0.3, 1.8, noise("jd-q", 5, 120)) * 0.12)


def basalt():
    """Black lava rock: ropes of chilled crust, rubble between them, gas bubbles everywhere."""
    T = 3.6
    c0, h0, x0, y0, _ = twice("basalt", photo("Rock050"))
    L = lum(c0)
    c = paint(rgb(57, 56, 56)) * ((L / L.mean()) ** 0.8)[..., None]
    bow = noise("bs-bow", 2, 5, beta=2.6) * 0.7 + noise("bs-bow2", 8, 40, beta=2.0) * 0.12
    phase = (VV * 17 + bow + np.sin(UU * 4 * np.pi + noise("bs-s", 2, 6) * 1.5) * 1.3) % 1
    rope = np.abs(np.sin(phase * np.pi)) ** 0.45
    where = smooth(0.0, 0.7, noise("bs-where", 2, 8))
    wrinkle = noise("bs-wr", 40, 300, beta=1.3, ax=4) * where
    bubbles = np.zeros((N, N), np.float32)
    rim = np.zeros((N, N), np.float32)
    for key, n, keep, r in (("bs-b1", 130, 0.45, 0.42), ("bs-b2", 46, 0.18, 0.4), ("bs-b3", 17, 0.09, 0.33)):
        f1, _, ids = cells(key, n, n, warp_amount=0.35)
        on = (pick(ids, (key, "k")) < keep * (1.3 - where * 0.8))
        radius = pick(ids, (key, "r"), 0.4, 1.0) * r
        hole = (1 - smooth(radius * 0.55, radius, f1)) * on
        bubbles = np.maximum(bubbles, hole * (0.35 + 40 / n * 0.4))
        rim = np.maximum(rim, smooth(radius * 0.8, radius, f1) * (1 - smooth(radius, radius * 1.4, f1)) * on)
    c = tone(c, 1 + rim * 0.25 - bubbles * 0.75)
    c = tone(c, mix(np.ones((N, N), np.float32), 0.55 + 0.6 * rope, where))
    rust = smooth(0.7, 2.1, noise("bs-rust", 3, 200, beta=1.3))
    c = mix(c, c * rgb(255, 196, 150) * 1.15, rust * 0.4)
    ash = smooth(0.6, 2.0, noise("bs-ash", 4, 300, beta=1.2)) * (1 - rope * where)
    c = mix(c, rgb(104, 100, 94), ash * 0.4)
    height = where * (rope * 0.045 + wrinkle * 0.004) + (1 - where) * h0 * 0.06 - bubbles * 0.018 + h0 * 0.008 + noise("bs-sw", 2, 10) * 0.02
    # The chilled skin of a rope is glassy.
    rough = 0.82 - where * rope * 0.34 + bubbles * 0.1 + ash * 0.08
    return Layer(T, c, height, rough, x0 * (1 - where * 0.7) * 0.7, y0 * (1 - where * 0.7) * 0.7)


def ice():
    """Glacier ice: blue depth, white bubbled bands, dirt in layers, a skin cupped by the thaw."""
    T = 6.0
    bend = noise("ic-bend", 2, 10, beta=2.0) * 0.045 + noise("ic-bend2", 8, 60, beta=1.8) * 0.004
    layered = lambda a: sample(a, UU, VV + bend)
    band = layered(noise("ic-band", 2, 80, beta=1.2, ax=14))
    deep = warp(noise("ic-deep", 2, 20, beta=1.8), "ic-dw", 0.03)
    c = mix(paint(rgb(104, 164, 190)), rgb(32, 94, 140), smooth(-0.5, 1.8, deep))
    white = smooth(-0.1, 1.5, band + noise("ic-wn", 6, 60) * 0.5)
    c = mix(c, rgb(198, 216, 222), white * 0.65)
    bub, _, ids = cells("ic-bub", 190, 190, warp_amount=0.5)
    bubble = (1 - smooth(0.12, 0.34, bub)) * (pick(ids, "ic-bk") < 0.1 + 0.35 * white)
    c = mix(c, rgb(232, 244, 248), bubble * 0.75)
    dirt_band = layered(noise("ic-dirt", 3, 90, beta=1.0, ax=18))
    dirt = smooth(1.2, 2.4, dirt_band + noise("ic-dn", 30, 400, beta=0.9) * 0.5)
    grit = smooth(1.6, 3.0, noise("ic-grit", 120, 600, beta=0.4)) * smooth(-0.3, 1.0, noise("ic-gm", 3, 14))
    c = mix(c, rgb(84, 80, 70), np.clip(dirt * 0.8 + grit * 0.6, 0, 1))
    blue_crack = veins("ic-crev", 3, 14, 0.04, 0.05) * smooth(0.2, 1.4, noise("ic-cm", 2, 9))
    c = mix(c, rgb(18, 72, 118), blue_crack * 0.75)
    f1, _, _ = cells("ic-cup", 22, 26, warp_amount=0.35)
    cup = np.clip(f1, 0, 0.9) ** 2
    c = tone(c, 0.86 + cup * 0.4)
    height = cup * 0.055 + noise("ic-sw", 3, 24, beta=1.9) * 0.035 - blue_crack * 0.012 - grit * 0.008 + noise("ic-r", 60, 600, beta=1.6) * 0.0008
    rough = 0.10 + white * 0.22 + smooth(0.0, 1.5, noise("ic-q", 8, 160)) * 0.14 + dirt * 0.5 + grit * 0.4
    return Layer(T, c, height, rough)


def verdigris():
    """Bronze left out for centuries: brown where hands and weather keep it bare, green in the hollows."""
    T = 1.25
    relief = noise("vg-r", 5, 220, beta=1.8)
    pits, _, ids = cells("vg-pit", 80, 80, warp_amount=0.5)
    pit = (1 - smooth(0.12, 0.42, pits)) * (pick(ids, "vg-pk") < 0.3)
    brown = mix(paint(rgb(70, 54, 38)), rgb(40, 33, 26), smooth(-0.8, 1.2, noise("vg-t", 3, 90)))
    brown = tone(brown, 1 + noise("vg-f", 90, 600, beta=0.6) * 0.1)
    run = smooth(0.4, 1.9, noise("vg-run", 6, 200, beta=1.1, ay=10))
    low = -relief * 0.55 + noise("vg-v", 3, 120, beta=1.5) + run * 1.5 + pit * 0.9 + noise("vg-e", 40, 500, beta=0.8) * 0.35
    green = smooth(0.4, 1.6, low)
    crust = smooth(1.5, 2.6, low)
    verd = mix(paint(rgb(60, 92, 78)), rgb(94, 126, 106), smooth(-0.3, 1.5, noise("vg-g", 14, 300)))
    verd = mix(verd, rgb(46, 82, 72), smooth(0.4, 1.8, noise("vg-g2", 8, 90)))
    c = mix(brown, verd, green)
    c = mix(c, rgb(150, 176, 152), crust * smooth(-0.2, 1.2, noise("vg-p", 30, 400)) * 0.75)
    rust = smooth(0.9, 2.2, noise("vg-ru", 4, 160, beta=1.3))
    c = mix(c, rgb(92, 56, 36), rust * (1 - crust) * 0.4)
    c = tone(c, 1 - pit * 0.25)
    height = relief * 0.0009 + green * 0.00035 + crust * 0.0006 - pit * 0.0009 + hammered("vg", 20) * 0.0006
    return Layer(T, c, height, 0.34 + green * 0.38 + crust * 0.14)


def bamboo():
    """Aged bamboo, grain upright: dense fibres, dark pores, a node, the brown freckles of age."""
    T = 0.7
    u = UU + noise("bm-w", 2, 8, ay=3) * 0.003
    fibre = sample(noise("bm-fib", 40, 500, beta=0.5, ay=60), u, VV)
    broad = sample(noise("bm-br", 5, 40, beta=1.2, ay=20), u, VV)
    c = mix(paint(rgb(168, 134, 78)), rgb(126, 92, 50), smooth(-0.6, 1.5, broad))
    c = mix(c, rgb(186, 160, 104), smooth(0.4, 2.0, noise("bm-pale", 3, 30, ay=3)) * 0.7)
    c = tone(c, 1 + fibre * 0.10)
    pore = smooth(1.5, 2.6, sample(noise("bm-pore", 110, 600, beta=0.2, ay=7), u, VV))
    c = mix(c, c * 0.5, pore * 0.8)
    age = smooth(0.6, 2.0, noise("bm-age", 3, 120, beta=1.4, ay=2))
    c = mix(c, c * rgb(146, 108, 76), age * 0.75)
    f1, _, ids = cells("bm-fr", 26, 20, warp_amount=0.6)
    freckle = (1 - smooth(0.08, 0.3, f1)) * (pick(ids, "bm-fk") < 0.16) * smooth(-0.4, 0.8, noise("bm-fm", 3, 12))
    c = mix(c, rgb(66, 40, 22), freckle * 0.75)
    split = sample(noise("bm-split", 8, 80, beta=1.0, ay=50), u, VV)
    check = smooth(2.3, 2.9, split) * smooth(0.0, 1.0, noise("bm-cm", 3, 14, ay=3))
    c = mix(c, c * 0.32, check)
    d = (VV - 0.31 + noise("bm-nw", 3, 20) * 0.0025) * T
    d = d - np.round(d / T) * T
    ridge = np.exp(-(d / 0.006) ** 2)
    scar = np.exp(-((d - 0.013) / 0.004) ** 2)
    bloom = np.exp(-((d + 0.02) / 0.012) ** 2)
    c = mix(c, c * 0.65, scar * 0.6)
    c = mix(c, rgb(178, 160, 120), bloom * 0.2)
    c = tone(c, 1 + ridge * 0.12)
    height = ridge * 0.0020 - scar * 0.0007 + fibre * 0.00018 - pore * 0.00015 - check * 0.0025
    rough = 0.38 + age * 0.18 + check * 0.3 + bloom * 0.2 + fibre * 0.03
    return Layer(T, c, height, rough)


def old_paper():
    """Handmade paper gone brown: long fibres, cloud from the mould, tide marks and foxing."""
    T = 0.6
    c = paint(rgb(192, 170, 128))
    cloud = noise("op-cloud", 6, 90, beta=1.4)
    c = tone(c, 1 + cloud * 0.055 + noise("op-grain", 200, 700, beta=0.3) * 0.045)
    c = mix(c, rgb(160, 128, 82), smooth(0.0, 1.9, noise("op-brown", 2, 14, beta=1.8)) * 0.65)
    dark, da = strokes("op-dark", 2600, 0.011, 0.00035, [(96, 72, 46), (120, 96, 62), (74, 58, 40)], T)
    pale, pa = strokes("op-pale", 3400, 0.014, 0.0004, [(222, 208, 170), (232, 220, 186)], T)
    c = mix(c, pale, pa * 0.6)
    c = mix(c, dark, da * 0.55)
    # Water that stood and dried leaves a brown line at its edge.
    tide = warp(noise("op-tide", 2, 6, beta=2.4), "op-tw", 0.03, 6, 80)
    inside = smooth(1.15, 1.25, tide)
    line = np.exp(-((tide - 1.2) / 0.05) ** 2)
    c = mix(c, c * rgb(232, 214, 180), inside * 0.45)
    c = mix(c, c * rgb(196, 160, 112), line * 0.55)
    f1, _, ids = cells("op-fox", 24, 24, warp_amount=0.8)
    size = pick(ids, "op-fs", 0.08, 0.3)
    fox = (1 - smooth(size * 0.3, size, f1)) * (pick(ids, "op-fk") < 0.22) * smooth(-0.3, 1.0, noise("op-fm", 3, 9))
    c = mix(c, rgb(128, 80, 40), fox * 0.7)
    crease = veins("op-crease", 2, 9, 0.025, 0.02) * smooth(0.5, 1.5, noise("op-cm", 2, 7))
    c = mix(c, c * 1.14, crease * 0.5)
    height = cloud * 0.00012 + (pa + da) * 0.00007 + crease * 0.0004 + noise("op-h", 40, 600, beta=1.4) * 0.00012 + noise("op-cockle", 3, 14, beta=2.0) * 0.0012
    return Layer(T, c, height, 0.88 - fox * 0.05)


def broken(key, nx, ny, lean, deep, tilt, gape, wander=0.10, shear=0):
    """Stone that has parted along straight joints: blocks nx by ny to the tile, each with a plane of its own. Returns the
    height (metres: `deep` = how far blocks stand apart, `tilt` = slope of their faces), how near a joint is (tiles / n) and
    how open it is there. `shear` whole turns lay the joints aslant and still tile."""
    r = rng(key, "cells")
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    px = (gx + 0.5 + (r.random(gx.shape) - 0.5) * 0.95 + 0.5 * (gy % 2)) % nx
    py = (gy + 0.5 + (r.random(gy.shape) - 0.5) * 0.95) % ny
    pts = np.stack([px.ravel(), py.ravel()], 1)
    tree = cKDTree(pts, boxsize=[nx, ny])
    bend = lambda k: noise((key, k), 2, 24, beta=2.4) * wander + noise((key, k, "fray"), 20, 300, beta=1.5) * 0.022
    u = (UU + shear * VV + bend("cu") / nx) % 1
    v = (VV + bend("cv") / ny) % 1
    q = np.stack([u.ravel() * nx, v.ravel() * ny], 1) % [nx, ny]
    # Counted along the axes the borders come out straight and square-cornered, as rock breaks, not round like mud.
    d, i = tree.query(q, k=2, p=1, workers=8)
    ids = i[:, 0].reshape(N, N)
    edge = (d[:, 1] - d[:, 0]).reshape(N, N).astype(np.float32) * 0.5
    off = q - pts[i[:, 0]]
    off[:, 0] -= nx * np.round(off[:, 0] / nx)
    off[:, 1] -= ny * np.round(off[:, 1] / ny)
    ox, oy = (off[:, k].reshape(N, N).astype(np.float32) / n for k, n in ((0, nx), (1, ny)))
    h = pick(ids, (key, "h"), -1, 1) * deep + (ox * pick(ids, (key, "x"), -1, 1) + oy * (pick(ids, (key, "y"), -1, 1) + lean)) * tilt
    open_ = smooth(-0.5, 0.9, noise((key, "open"), 2, 16)) * gape
    return h, edge, open_, ids


def crag_wall():
    """A cliff seen from ten to forty metres: joints a metre apart, blocks between them broken into smaller ones, every face
    with its own lean, thin beds, sharp cracks. What the sky does not reach is dark in the picture itself, so the
    relief still reads where no sun falls."""
    T = 6.4
    c, h0, sx, sy = quarry("crag", [("rock_face_03", 2, False, 1), ("Rock030", 3, False, 0.42), ("Rock060", 2, True, 0.14)], (142, 137, 128))
    big, e0, o0, i0 = broken("crag-a", 4, 5, 0.3, 0.085, 0.40, 1.0, 0.10)
    mid, e1, o1, i1 = broken("crag-b", 11, 13, 0.3, 0.030, 0.42, 1.0, 0.12, shear=1)
    small, e2, o2, i2 = broken("crag-c", 31, 37, 0.2, 0.011, 0.40, 1.0, 0.16)
    chips, e3, o3, i3 = broken("crag-d", 84, 97, 0.0, 0.0036, 0.36, 1.0, 0.2, shear=-1)
    # Some blocks are whole, some are shattered all through.
    shatter = smooth(-0.2, 0.9, pick(i0, "crag-s", -1.4, 1.4) + noise("crag-sh", 3, 14) * 0.5)
    whole = 1 - shatter
    m1 = 0.30 + 0.70 * shatter
    m2 = smooth(0.0, 1.0, noise("crag-m2", 3, 20) * 0.6 + shatter * 1.1 - 0.1)
    m3 = smooth(0.2, 1.3, noise("crag-m3", 4, 40) * 0.8 + shatter * 0.8)
    # Thin beds, eaten back by hands' breadths.
    phase = (VV * 23 + noise("crag-bed", 2, 9, beta=2.2) * 0.8 + pick(i0, "crag-bs", -2, 2)) % 1
    bed = (smooth(0.0, 0.10, phase) - smooth(0.55, 1.0, phase)) * smooth(0.1, 1.1, noise("crag-bw", 2, 7, ay=1.5))
    # Joints: narrow and deep, their lips broken off.
    gap = lambda e, n, metres, o: (1 - smooth(0.0, metres * n / T, e)) * o
    joint = np.maximum(gap(e0, 4.5, 0.050, 0.25 + 0.75 * o0), gap(e1, 12, 0.026, o1 * m1))
    hair = np.maximum(gap(e2, 34, 0.013, o2 * m2), gap(e3, 90, 0.006, o3 * m3))
    lip = gap(e0, 4.5, 0.20, 0.3 + 0.7 * o0) * 0.030 + gap(e1, 12, 0.085, o1 * m1) * 0.012
    height = big + mid * m1 + small * m2 + chips * m3 + bed * 0.016 + h0 * 0.055 + noise("crag-swell", 2, 10, beta=2.0) * 0.03 - lip - joint * 0.075 - hair * 0.018
    # The steps between blocks are breaks, not cuts: soften them by a finger's breadth.
    height = mix(height, blur(height, 2.2), 0.6)
    # Shade that belongs to the stone: hollows at a hand's and at an arm's breadth are dark, edges that stand out are pale.
    near = (height - blur(height, 7)) / 0.010
    wide = (height - blur(height, 36)) / 0.034
    cave = np.clip(-0.55 * near, 0, 1.5) + np.clip(-0.50 * wide, 0, 1.4)
    crest = np.clip(0.5 * near, 0, 1) * 0.5 + np.clip(0.45 * wide, 0, 1) * 0.5
    c = tone(c, np.exp(-0.62 * cave) * (1 + 0.42 * crest))
    c = tone(c, 1 + pick(i0, "crag-t0", -0.12, 0.12) + pick(i1, "crag-t1", -0.15, 0.15) * m1 + pick(i2, "crag-t2", -0.12, 0.12) * m2)
    # Iron runs out of the joints; grey crust sits on whole faces.
    c = mix(c, c * rgb(255, 226, 190), smooth(0.4, 1.8, noise("crag-iron", 2, 24) + shatter * 0.5) * 0.45)
    crust = smooth(0.2, 1.2, noise("crag-crust", 3, 300, beta=1.2)) * whole
    c = mix(c, lum(c)[..., None] * rgb(236, 238, 226), crust * 0.5)
    c = speckle("crag", c, 0.6)
    c = mix(c, c * 0.36, np.clip(joint + hair * 0.8, 0, 1) * 0.9)
    c = aim(c, (141, 135, 126))
    return Layer(T, c, height, 0.90 - crust * 0.03 + joint * 0.05, sx * 0.7, sy * 0.7)


class Painted:
    """A layer that was painted as a whole somewhere else and does not tile."""

    def __init__(self, name):
        self.z = np.load(f"node_modules/.island/paint-{name}.npz")

    def arrays(self):
        c, r, sx, sy = (self.z[k] for k in ("c", "r", "sx", "sy"))
        return c, r, sx, sy, np.full_like(r, 0.5)


def island_left():
    """The burning half of the Ice-Fire Island, seen from the front (scripts/stage/island/land.py)."""
    return Painted("left")


def island_right():
    """Its glacier and the cliff under it."""
    return Painted("right")


LAYERS = [
    granite_wall, granite_fresh, granite_lichen, ashlar, paving, step_stone, turf, moss, forest_floor, gravel,
    bark_pine, bark_old, wood_grey, wood_dark, lacquer_red, paint_teal, tile_glaze, tile_clay, gilt, bronze,
    bronze_bright, iron, plaster_red, plaster_white, cloth, rope, lacquer_black,
    marble, jade, basalt, ice, verdigris, bamboo, old_paper,
    island_left, island_right,
    crag_wall,
]


# ---------------------------------------------------------------- output

def normal_image(sx, sy, h):
    inv = 1 / np.sqrt(sx * sx + sy * sy + 1)
    n = np.stack([-sx * inv * 0.5 + 0.5, -sy * inv * 0.5 + 0.5, h], -1)
    return Image.fromarray((np.clip(n, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")


def colour_image(c, r):
    a = np.dstack([c, r])
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")


def half(a):
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def encode(im, path, target):
    """The best quality that lands near the target size."""
    lo, hi, best = 20, 88, None
    while lo <= hi:
        q = (lo + hi) // 2
        buf = io.BytesIO()
        im.save(buf, "AVIF", quality=q, subsampling="4:4:4", speed=7, max_threads=6)
        data = buf.getvalue()
        if len(data) <= target * 1.08:
            best, lo = (q, data), q + 4
        else:
            if best is None:
                fallback = data
            hi = q - 4
    data = best[1] if best else fallback
    with open(path, "wb") as f:
        f.write(data)
    return len(data)


def write(name, layer):
    c, r, sx, sy, h = layer.arrays()
    os.makedirs(f"{OUT}/tex", exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    colour_image(c, r).save(f"{WORK}/{name}.color.png", compress_level=1)
    normal_image(sx, sy, h).save(f"{WORK}/{name}.normal.png", compress_level=1)
    sizes = {
        "bytes": encode(colour_image(c, r), f"{OUT}/tex/{name}.color.avif", 250_000)
        + encode(normal_image(sx, sy, h), f"{OUT}/tex/{name}.normal.avif", 300_000),
        "bytes1k": encode(colour_image(half(c), half(r)), f"{OUT}/tex/{name}.color.1k.avif", 75_000)
        + encode(normal_image(half(sx), half(sy), half(h)), f"{OUT}/tex/{name}.normal.1k.avif", 85_000),
    }
    return sizes


def index(done):
    """Adds or replaces our entries in textures.json and leaves everyone else's alone."""
    path = f"{OUT}/textures.json"
    data = {"sizes": {"tile": N, "scan": 64, "leaf": 64}, "textures": []}
    if os.path.exists(path):
        with open(path) as f:
            data = json.load(f)
    data["sizes"]["tile"] = N
    names = [f.__name__ for f in LAYERS]
    old = {t["name"]: t for t in data["textures"] if t["set"] == "tile"}
    mine = []
    for layer, name in enumerate(names):
        s = done.get(name) or ({k: old[name][k] for k in ("bytes", "bytes1k")} if name in old else None)
        if s:
            mine.append({
                "name": name, "set": "tile", "layer": layer,
                "color": f"tex/{name}.color.avif", "normal": f"tex/{name}.normal.avif", "bytes": s["bytes"],
                "color1k": f"tex/{name}.color.1k.avif", "normal1k": f"tex/{name}.normal.1k.avif", "bytes1k": s["bytes1k"],
            })
    data["textures"] = mine + [t for t in data["textures"] if not (t["set"] == "tile" and t["name"] in names)]
    with open(path, "w", newline="\n") as f:
        json.dump(data, f, indent=1)


def lit(name, size):
    """The layer under a low sun from the upper left, seen upright."""
    im = Image.open(f"{WORK}/{name}.color.png").resize((size, size), Image.BOX)
    nm = Image.open(f"{WORK}/{name}.normal.png").resize((size, size), Image.BOX)
    c = np.asarray(im, np.float32)[::-1] / 255
    n = np.asarray(nm, np.float32)[::-1] / 255 * 2 - 1
    nx, ny = n[..., 0], n[..., 1]
    nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0.05, 1))
    sun = np.array([-0.75, 0.45, 0.48], np.float32)
    sun /= np.linalg.norm(sun)
    albedo = c[..., :3] ** 2.2
    rough = c[..., 3]
    ndl = np.clip(nx * sun[0] + ny * sun[1] + nz * sun[2], 0, 1)
    halfv = sun + np.array([0, 0, 1])
    halfv /= np.linalg.norm(halfv)
    ndh = np.clip(nx * halfv[0] + ny * halfv[1] + nz * halfv[2], 0, 1)
    power = 2 / np.maximum(rough**4, 0.002)
    spec = ndh**power * (power + 2) / 8 * 0.04 * ndl
    metal = name in ("gilt", "bronze", "bronze_bright", "iron", "verdigris")
    out = albedo * (ndl * 1.9 + 0.3)[..., None] + (spec[..., None] * (albedo * 20 if metal else 1.0))
    return Image.fromarray((np.clip(out / (1 + out * 0.25), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))


def sheets():
    names = [f.__name__ for f in LAYERS if os.path.exists(f"{WORK}/{f.__name__}.color.png")]
    for kind, per, size in (("lit", 5, 400), ("tiled", 5, 400)):
        rows = (len(names) + per - 1) // per
        sheet = Image.new("RGB", (per * size, rows * size), (20, 20, 20))
        for i, name in enumerate(names):
            if kind == "lit":
                tile = lit(name, size)
            else:
                small = lit(name, size // 4)
                tile = Image.new("RGB", (size, size))
                for a in range(4):
                    for b in range(4):
                        tile.paste(small, (a * size // 4, b * size // 4))
            d = ImageDraw.Draw(tile)
            d.rectangle([0, 0, len(name) * 7 + 8, 14], fill=(0, 0, 0))
            d.text((4, 2), name, fill=(255, 255, 255))
            sheet.paste(tile, ((i % per) * size, (i // per) * size))
        sheet.save(f"{WORK}/sheet-{kind}.jpg", quality=88)
    big = Image.new("RGB", (900, 900))
    if "granite_wall" in names:
        small = lit("granite_wall", 150)
        for a in range(6):
            for b in range(6):
                big.paste(small, (a * 150, b * 150))
        big.save(f"{WORK}/sheet-granite-wall-6x6.jpg", quality=90)


def main():
    global ASSETS
    args = sys.argv[1:]
    if "--assets" in args:
        i = args.index("--assets")
        ASSETS = args[i + 1]
        del args[i : i + 2]
    below_normal()
    only = [a for a in args if not a.startswith("--")]
    if "--sheets-only" not in args:
        done = {}
        for fn in LAYERS:
            if only and fn.__name__ not in only:
                continue
            done[fn.__name__] = write(fn.__name__, fn())
            print(fn.__name__, done[fn.__name__], flush=True)
            index(done)
    sheets()


if __name__ == "__main__":
    main()
