# Renders the leaf pictures: every spray is built at true size from needles, photographed leaves or scanned
# flowers, laid out on one sheet per layer and photographed straight on, once each for colour, normal and
# occlusion.
#
#   bash stage/box.sh run plants/atlas.py needles blossom shrub leaves fern grass ivy
#
# Writes out/plants/<layer>_{color,normal,ao}.png and <layer>.json (where each spray lies, its root and scale).
# scripts/stage/plants/textures.py turns those into the files the page loads.
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.join(HERE, "..", "in", "plants")
OUT = os.path.join(HERE, "..", "out", "plants")
SIZE = 2048
os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index("--") + 1:]
LEAVES = json.load(open(os.path.join(IN, "leaves", "leaves.json")))


def lerp(a, b, t):
    return a + (b - a) * t


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) or 1)


def frame(d, up=(0, 0, 1)):
    d = unit(d)
    s = np.cross(d, up)
    if np.linalg.norm(s) < 1e-4:
        s = np.cross(d, (1, 0, 0))
    s = unit(s)
    return d, s, np.cross(s, d)


class Piece:
    """One spray. Its root sits at the origin; x runs along it, y is up in the picture, z towards us."""

    def __init__(self, name, kind, scale=1.0, **extra):
        self.name, self.kind, self.scale, self.extra = name, kind, scale, extra
        self.v, self.f, self.c = [], [], []
        self.n = 0
        self.pics = {}  # picture -> [verts, faces, uvs, tint]
        self.flowers = []  # (matrix, tint, cut)

    def tube(self, pts, r0, r1, c0, c1, sides=4):
        pts = np.asarray(pts, float)
        k = len(pts)
        d = np.gradient(pts, axis=0)
        ring = []
        for i in range(k):
            _, s, u = frame(d[i])
            r = lerp(r0, r1, i / (k - 1))
            for j in range(sides):
                a = 2 * math.pi * j / sides
                ring.append(pts[i] + s * math.cos(a) * r + u * math.sin(a) * r)
                self.c.append(lerp(np.asarray(c0, float), np.asarray(c1, float), i / (k - 1)))
        for i in range(k - 1):
            for j in range(sides):
                a, b = self.n + i * sides + j, self.n + i * sides + (j + 1) % sides
                self.f.append((a, b, b + sides, a + sides))
        self.v.extend(ring)
        self.n += k * sides

    def picture(self, file, root, along, side, length, tint=(1, 1, 1), fold=0.25, curl=0.15, turn=0.0, hold=0.0):
        """A photographed leaf, stem at `root`, folded along its middle and curled along its length."""
        w, h = LEAVES[file]
        width = length * w / h
        d = unit(along)
        s = unit(np.asarray(side, float) - d * np.dot(side, d))
        up = np.cross(s, d)
        c, k = math.cos(turn), math.sin(turn)
        s, up = s * c + up * k, up * c - s * k
        v, f, uv, t = self.pics.setdefault(file, [[], [], [], []])
        base = len(v)
        NX, NY = 5, 7
        for j in range(NY):
            q = j / (NY - 1)
            bend = curl * q * q
            for i in range(NX):
                p = i / (NX - 1) - 0.5
                pos = np.asarray(root) + d * (q - hold) * length * (1 - 0.3 * abs(bend)) + s * p * width + up * (abs(p) * 2 * fold * width * 0.5 - bend * length)
                v.append(pos)
                uv.append((i / (NX - 1), q))
                t.append(tint)
        for j in range(NY - 1):
            for i in range(NX - 1):
                a = base + j * NX + i
                f.append((a, a + 1, a + NX + 1, a + NX))

    def flower(self, at, rot, size=1.0, tint=(1, 1, 1), cut=True):
        self.flowers.append((np.asarray(at, float), rot, size, tint, cut))

    def bounds(self):
        pts = [np.asarray(self.v)] if self.v else []
        for v, *_ in self.pics.values():
            pts.append(np.asarray(v))
        for at, rot, size, _, cut in self.flowers:
            m = np.asarray(rot.to_matrix())
            pts.append((CLUSTER["cut" if cut else "whole"]["pts"] * size) @ m.T + at)
        p = np.concatenate(pts)
        return p[:, 0].min(), p[:, 1].min(), p[:, 0].max(), p[:, 1].max()


# ---------------------------------------------------------------- needles

GREEN = np.array([0.040, 0.066, 0.020])
YOUNG = np.array([0.086, 0.132, 0.030])
BLUE = np.array([0.034, 0.064, 0.030])
DRY = np.array([0.22, 0.115, 0.035])
TWIG = np.array([0.125, 0.070, 0.036])
OLD_TWIG = np.array([0.070, 0.052, 0.040])


def curve(p0, d0, d1, length, n=6, wobble=0.0, rng=None):
    """Points along a line that turns from one direction to another."""
    pts = [np.asarray(p0, float)]
    for i in range(1, n):
        d = unit(lerp(unit(d0), unit(d1), i / (n - 1)))
        if rng is not None and wobble:
            d = unit(d + rng.normal(0, wobble, 3))
        pts.append(pts[-1] + d * length / (n - 1))
    return np.array(pts)


def shoot(p, rng, pts, count, needle, young=0.3, bare=0.12, dry=0.03, spread=(1.12, 0.34), thick=0.00078):
    """Needles in pairs all round a twig: wide open at its foot, closing to a brush at its tip."""
    pts = np.asarray(pts)
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    at = np.concatenate([[0], np.cumsum(seg)])
    at /= at[-1]
    S = 6
    tone = rng.uniform(0.62, 1.35)
    for i in range(count):
        t = bare + (1 - bare) * (i + rng.uniform(0, 1)) / count
        base = np.array([np.interp(t, at, pts[:, k]) for k in range(3)])
        d = unit(np.array([np.interp(min(1, t + 0.05), at, pts[:, k]) for k in range(3)]) - np.array([np.interp(max(0, t - 0.05), at, pts[:, k]) for k in range(3)]))
        _, s, u = frame(d, (0.13, 0.2, 0.97))
        az = i * 2.39996 + rng.normal(0, 0.25)
        out = s * math.cos(az) + u * math.sin(az)
        open_ = lerp(spread[0], spread[1], t ** 1.3) + rng.normal(0, 0.10)
        ln = needle * rng.uniform(0.78, 1.12) * (1 - 0.18 * t ** 4)
        isdry = rng.random() < dry
        col = DRY * rng.uniform(0.6, 1.2) if isdry else lerp(lerp(GREEN, BLUE, rng.random()), YOUNG, np.clip(young * t + rng.normal(0, 0.12), 0, 1)) * tone * rng.uniform(0.72, 1.3)
        for pair in range(2):
            tw = (pair - 0.5) * rng.uniform(0.06, 0.2)
            o2 = unit(out + np.cross(d, out) * tw * 2)
            dd = unit(d * math.cos(open_) + o2 * math.sin(open_) + np.cross(d, out) * tw)
            # A little bend back towards the shoot, and up towards the light.
            q = np.linspace(0, 1, S)[:, None]
            bend = d * 0.13 + np.array([0, 0.06, 0]) + rng.normal(0, 0.03, 3)
            line = base + dd * ln * q + bend * ln * q * q
            # Dark and brown where it leaves the twig, light at the tip.
            c = np.array([lerp(col * (0.55, 0.45, 0.45), col * 1.3, (k / (S - 1)) ** 0.8) for k in range(S)])
            _, a, b = frame(dd, (0.3, 0.1, 0.9))
            rad = thick * rng.uniform(0.85, 1.15) * np.array([0.8, 1, 1, 1, 0.85, 0.3])
            for k in range(S):
                for m in range(3):
                    w = 2 * math.pi * m / 3
                    p.v.append(line[k] + (a * math.cos(w) + b * math.sin(w)) * rad[k])
                    p.c.append(c[k])
            for k in range(S - 1):
                for m in range(3):
                    x, y = p.n + k * 3 + m, p.n + k * 3 + (m + 1) % 3
                    p.f.append((x, y, y + 3, x + 3))
            p.n += S * 3
    # The bud at the tip.
    if rng.random() < 0.7:
        e = pts[-1]
        d = unit(pts[-1] - pts[-2])
        p.tube([e, e + d * 0.006, e + d * 0.014], 0.0022, 0.0006, (0.30, 0.20, 0.12), (0.36, 0.27, 0.17), 5)


def side_spray(seed, length=0.15, shoots=4, needle=0.078, count=30, young=0.35):
    """A twig seen from the side. Its shoots stand apart like small brushes, with air between them."""
    rng = np.random.default_rng(seed)
    p = Piece(f"side{seed}", "side")
    main = curve((0, 0, 0), (1, 0.05, 0), (0.9, 0.45, 0), length, 8, 0.05, rng)
    p.tube(main, 0.0032, 0.0019, OLD_TWIG, TWIG, 6)
    shoot(p, rng, main[4:], int(count * 1.1), needle, young)
    for i in range(shoots):
        t = lerp(0.12, 0.80, i / max(1, shoots - 1)) + rng.normal(0, 0.03)
        k = np.clip(t, 0, 1) * (len(main) - 1)
        b = lerp(main[int(k)], main[min(len(main) - 1, int(k) + 1)], k % 1)
        z = rng.uniform(-0.6, 0.6)
        # They fan out: the last points ahead, the first back over the twig; now and then one hangs.
        a = lerp(1.95, 0.75, i / max(1, shoots - 1)) + rng.normal(0, 0.16)
        if rng.random() < 0.18:
            a = -a * 0.45
        d1 = unit((math.cos(a), math.sin(a), z * 0.6))
        d0 = unit(d1 + (0.8, 0, z * 0.6))
        tw = curve(b, d0, d1, rng.uniform(0.045, 0.085), 6, 0.04, rng)
        p.tube(tw, 0.0021, 0.0016, TWIG, TWIG * 1.3, 5)
        shoot(p, rng, tw, int(count * rng.uniform(0.75, 1.1)), needle * rng.uniform(0.86, 1.08), young)
    return p


def top_spray(seed, shoots=5, needle=0.074, count=32, reach=0.09):
    """The same looked at from above: rosettes at the ends of a small fork."""
    rng = np.random.default_rng(seed)
    p = Piece(f"top{seed}", "top")
    p.tube([(-0.09, 0, -0.03), (-0.04, 0.003, -0.012), (0, 0, 0)], 0.003, 0.0022, OLD_TWIG, TWIG, 6)
    for i in range(shoots):
        a = (i / shoots) * 2 * math.pi + rng.normal(0, 0.25)
        r = reach * rng.uniform(0.55, 1.0) * (0.25 if i == 0 else 1)
        d = np.array([math.cos(a), math.sin(a), 0.0])
        tw = curve((0, 0, 0), d + (0, 0, 0.35), d * 0.45 + (0, 0, 1), r + 0.045, 7, 0.04, rng)
        p.tube(tw, 0.0022, 0.0016, TWIG, TWIG * 1.3, 5)
        shoot(p, rng, tw[2:], int(count * rng.uniform(0.85, 1.1)), needle * rng.uniform(0.85, 1.05), 0.45, 0.05, 0.03, (1.25, 0.45))
    return p


def tuft(seed, side=True, needle=0.08, count=36):
    rng = np.random.default_rng(seed)
    p = Piece(f"{'tuft' if side else 'star'}{seed}", "tuft" if side else "star")
    d = (0.35, 1, 0) if side else (0.12, 0.1, 1)
    tw = curve((0, 0, 0), (0.7, 0.6, 0.1) if side else (0.4, 0.2, 0.8), d, 0.075, 7, 0.04, rng)
    p.tube(tw, 0.0024, 0.0017, TWIG, TWIG * 1.3, 5)
    shoot(p, rng, tw, count, needle, 0.4, 0.15, 0.03)
    return p


def bough_spray(seed, length=0.36, kind="wide"):
    """A whole twig end, for the levels of detail further off."""
    rng = np.random.default_rng(seed)
    p = Piece(f"wide{seed}", kind, 0.62)
    main = curve((0, 0, 0), (1, 0.02, 0), (0.9, 0.35, 0), length, 10, 0.05, rng)
    p.tube(main, 0.005, 0.002, OLD_TWIG, TWIG, 6)
    shoot(p, rng, main[7:], 34, 0.080, 0.35, thick=0.0011)
    for i in range(9):
        t = lerp(0.16, 0.95, i / 8)
        k = t * (len(main) - 1)
        b = lerp(main[int(k)], main[min(len(main) - 1, int(k) + 1)], k % 1)
        z = (1 if i % 2 else -1) * rng.uniform(0.2, 0.9)
        d0 = unit((0.7, rng.uniform(0.15, 0.6), z))
        ln = rng.uniform(0.07, 0.12) * (1.15 - 0.5 * t)
        tw = curve(b, d0, (0.3, 1, z * 0.3), ln, 7, 0.05, rng)
        p.tube(tw, 0.0026, 0.0018, TWIG, TWIG * 1.2, 5)
        shoot(p, rng, tw[1:], 30, 0.076, 0.35, thick=0.0011)
    return p


def bough_top(seed, reach=0.17):
    rng = np.random.default_rng(seed)
    p = Piece(f"mat{seed}", "mat", 0.62)
    p.tube([(-0.2, 0, -0.05), (-0.1, 0.005, -0.02), (0, 0, 0)], 0.005, 0.003, OLD_TWIG, TWIG, 6)
    for i in range(12):
        a = i * 2.39996
        r = reach * math.sqrt((i + 0.4) / 12)
        at = np.array([math.cos(a) * r, math.sin(a) * r, rng.uniform(-0.03, 0.03)])
        p.tube([(0, 0, -0.03), at * 0.5 + (0, 0, -0.03), at], 0.003, 0.002, OLD_TWIG, TWIG, 5)
        tw = curve(at, unit(at + (0, 0, 0.1)), (at[0], at[1], 0.6), 0.07, 6, 0.05, rng)
        shoot(p, rng, tw, 32, 0.076, 0.45, 0.0, 0.03, (1.3, 0.5), thick=0.0011)
    return p


def dead_spray(seed):
    rng = np.random.default_rng(seed)
    p = Piece(f"dead{seed}", "dead")
    grey, tip = np.array([0.16, 0.14, 0.125]), np.array([0.12, 0.10, 0.085])

    def grow(at, d, ln, r, depth):
        pts = curve(at, d, unit(np.asarray(d) + rng.normal(0, 0.35, 3) * (1, 1, 0.5)), ln, 7, 0.12, rng)
        p.tube(pts, r, r * 0.55, grey * rng.uniform(0.8, 1.2), tip, 5)
        if depth:
            for i in range(rng.integers(2, 5)):
                k = rng.integers(1, 7)
                a = rng.choice([-1, 1]) * rng.uniform(0.5, 1.2)
                dd = unit(pts[k] - pts[k - 1])
                e = np.array([dd[0] * math.cos(a) - dd[1] * math.sin(a), dd[0] * math.sin(a) + dd[1] * math.cos(a), rng.normal(0, 0.3)])
                grow(pts[k], e, ln * rng.uniform(0.35, 0.6), r * 0.6, depth - 1)

    grow((0, 0, 0), (1, 0.2, 0), 0.22, 0.0032, 3)
    return p


# ---------------------------------------------------------------- broad leaves

def sprig(name, kind, files, seed, length=0.24, leaf=0.06, count=11, lay="alternate", rise=0.35, tint=(1, 1, 1), vary=0.25, stem=TWIG, droop=0.0, side=0.9, scale=1.0, flowers=0, bloom=None, forks=0, curl=0.18):
    """A twig with photographed leaves: x along it, leaves out to both sides and towards us."""
    rng = np.random.default_rng(seed)
    p = Piece(name, kind, scale)
    lines = [curve((0, 0, 0), (1, 0.05, 0), (0.8, rise, 0), length, 9, 0.05, rng)]
    for i in range(forks):
        k = 2 + int((i + 0.5) / forks * 5)
        a = (1 if i % 2 else -1) * rng.uniform(0.5, 0.9)
        lines.append(curve(lines[0][k], (math.cos(a), math.sin(a), rng.uniform(-0.3, 0.3)), (1, a * 0.4 + rise, 0), length * rng.uniform(0.4, 0.6), 7, 0.06, rng))
    for li, main in enumerate(lines):
        p.tube(main, 0.0024 if li == 0 else 0.0016, 0.0011, stem, np.asarray(stem) * 1.2, 5)
        n = count if li == 0 else max(4, int(count * 0.55))
        for i in range(n):
            t = lerp(0.2, 1.0, i / (n - 1))
            k = t * (len(main) - 1)
            b = lerp(main[min(int(k), len(main) - 1)], main[min(len(main) - 1, int(k) + 1)], k % 1)
            d = unit(main[min(len(main) - 1, int(k) + 1)] - main[max(0, int(k) - 1)])
            _, s, u = frame(d)
            turns = [i * math.pi + rng.normal(0, 0.4)] if lay == "alternate" else [i * 1.57 + rng.normal(0, 0.3), i * 1.57 + math.pi + rng.normal(0, 0.3)] if lay == "opposite" else [i * 2.4 + j * 2.094 + rng.normal(0, 0.3) for j in range(3)]
            for a in turns:
                o = s * math.cos(a) + u * math.sin(a) * 0.8
                spread = side * (1.05 - 0.75 * t ** 3)
                along = unit(d * 0.55 + o * spread + np.array([0, -droop, 0]) + rng.normal(0, 0.12, 3))
                f = files[rng.integers(len(files))]
                c = np.asarray(tint) * rng.uniform(1 - vary, 1 + vary)
                face = unit(np.array([rng.normal(0, 0.35), 0.35, 1.0]))
                p.picture(f, b, along, np.cross(along, face) * -1, leaf * rng.uniform(0.7, 1.15) * (1 - 0.25 * t ** 3), tuple(c), 0.3, rng.uniform(0, 2) * curl)
        if flowers:
            e = main[-1]
            for i in range(flowers):
                rot = Euler((rng.uniform(-0.9, 0.9) + math.pi / 2, rng.uniform(-0.6, 0.6), rng.uniform(0, 6.28)))
                p.flower(e + rng.normal(0, 0.012, 3) + (0, 0, 0.01), rot, 0.62, bloom, True)
    return p


def litter(name, files, seed, size=0.42, count=60, needles=120, scale=0.8, tint=(1, 1, 1), leaf=(0.035, 0.07)):
    rng = np.random.default_rng(seed)
    p = Piece(name, "litter", scale)
    for i in range(needles):
        r = size / 2 * math.sqrt(rng.random())
        a = rng.uniform(0, 6.28)
        at = np.array([r * math.cos(a), r * math.sin(a), 0])
        w = rng.uniform(0, 6.28)
        d = np.array([math.cos(w), math.sin(w), 0.03])
        p.tube([at, at + d * 0.035 + rng.normal(0, 0.002, 3), at + d * 0.07], 0.0007, 0.0005, DRY * rng.uniform(0.4, 1.0), DRY * rng.uniform(0.4, 1.0), 3)
    for i in range(count):
        r = size / 2 * rng.random() ** 0.62
        a = rng.uniform(0, 6.28)
        at = np.array([r * math.cos(a), r * math.sin(a), 0.004 + rng.random() * 0.02])
        w = rng.uniform(0, 6.28)
        d = np.array([math.cos(w), math.sin(w), rng.normal(0, 0.12)])
        c = np.asarray(tint) * rng.uniform(0.55, 1.15)
        p.picture(files[rng.integers(len(files))], at, d, (-d[1], d[0], rng.normal(0, 0.25)), rng.uniform(*leaf), tuple(c), rng.uniform(-0.3, 0.5), rng.uniform(-0.3, 0.3), hold=0.5)
    return p


def rosette(name, files, seed, leaf=0.10, count=11, scale=1.0, tint=(1, 1, 1), kind="rosette"):
    """A low weed from above."""
    rng = np.random.default_rng(seed)
    p = Piece(name, kind, scale)
    for i in range(count):
        a = i * 2.39996 + rng.normal(0, 0.2)
        r = 0.1 + 0.9 * i / count
        d = np.array([math.cos(a), math.sin(a), 0.7 * (1 - r)])
        e = unit(d) * leaf * lerp(0.9, 0.35, 1 - r)
        p.tube([(0, 0, 0), e * 0.6, e], 0.0011, 0.0008, (0.10, 0.13, 0.04), (0.10, 0.13, 0.04), 4)
        c = np.asarray(tint) * rng.uniform(0.65, 1.2)
        p.picture(files[rng.integers(len(files))], e, d, (-d[1], d[0], 0), leaf * rng.uniform(0.55, 0.9), tuple(c), 0.25, 0.2, hold=0.35)
    return p


# ---------------------------------------------------------------- grass

def blades(name, files, seed, height=0.42, count=26, lean=0.55, scale=1.0, tint=(1, 1, 1), kind="tuft", heads=None, width=1.0, spread=0.05, dry=0.12):
    """A tuft from the side: blades rise from one foot, fan out and arch over."""
    rng = np.random.default_rng(seed)
    p = Piece(name, kind, scale)
    for i in range(count):
        f = files[rng.integers(len(files))]
        a = rng.normal(0, lean * 0.5)
        z = rng.normal(0, 0.35)
        ln = height * rng.uniform(0.5, 1.1)
        arch = rng.uniform(0.15, 0.85) * (1 if a > 0 else -1) * 0.8
        x0 = rng.normal(0, spread)
        w, h = LEAVES[f]
        wide = max(0.0038, ln * w / h * width) * rng.uniform(0.8, 1.2)
        wide = min(wide, 0.010)
        S = 9
        d = unit((math.sin(a), math.cos(a), z))
        side0 = unit(np.cross(d, (rng.normal(0, 0.5), 0.1, 1)))
        pos = np.array([x0, 0, rng.normal(0, spread * 0.6)])
        v, fc, uv, t = p.pics.setdefault(f, [[], [], [], []])
        base = len(v)
        c = np.asarray(tint) * rng.uniform(0.6, 1.25)
        if rng.random() < dry:
            c = c * (1.9, 1.35, 0.8)
        for k in range(S):
            q = k / (S - 1)
            for m in range(2):
                v.append(pos + side0 * (m - 0.5) * wide)
                uv.append((m, 0.02 + 0.97 * q))
                t.append(tuple(c * lerp(0.55, 1.1, q)))
            turn = arch * q * 0.42
            d = unit(np.array([d[0] * math.cos(turn) + d[1] * math.sin(turn), d[1] * math.cos(turn) - d[0] * math.sin(turn), d[2]]))
            pos = pos + d * ln / (S - 1)
        for k in range(S - 1):
            a0 = base + k * 2
            fc.append((a0, a0 + 1, a0 + 3, a0 + 2))
    for i in range(0 if not heads else heads[1]):
        f = heads[0][rng.integers(len(heads[0]))]
        a = rng.normal(0, 0.16)
        p.picture(f, (rng.normal(0, spread), 0, 0.01), (math.sin(a), math.cos(a), 0.05), (1, 0, 0), height * rng.uniform(0.95, 1.35), (0.9, 0.85, 0.75), 0.0, rng.normal(0, 0.12))
    return p


# ---------------------------------------------------------------- ivy and roots

def strand(name, seed, length=0.6, leaf=0.055, count=22, scale=0.8, tint=(1, 1, 1), kind="strand", files=None):
    """Ivy hanging down: x runs down the strand."""
    rng = np.random.default_rng(seed)
    p = Piece(name, kind, scale)
    files = files or [f"LeafSet017_{i}.png" for i in range(6)]
    for s in range(3):
        off = 0 if s == 0 else rng.choice([-1, 1]) * rng.uniform(0.02, 0.05)
        ln = length * (1 if s == 0 else rng.uniform(0.4, 0.75))
        main = curve((0, off, 0), (1, off * 4, 0.1), (1, rng.normal(0, 0.15), 0), ln, 14, 0.09, rng)
        p.tube(main, 0.0022, 0.0009, (0.085, 0.06, 0.04), (0.09, 0.10, 0.04), 5)
        n = count if s == 0 else count // 2
        for i in range(n):
            t = lerp(0.03, 1.0, i / (n - 1))
            k = t * (len(main) - 1)
            b = lerp(main[min(int(k), len(main) - 1)], main[min(len(main) - 1, int(k) + 1)], k % 1)
            sgn = 1 if i % 2 else -1
            stem = b + np.array([rng.uniform(0.0, 0.02), sgn * rng.uniform(0.008, 0.028), rng.uniform(0.01, 0.03)])
            p.tube([b, lerp(b, stem, 0.6) + (0, 0, 0.004), stem], 0.0008, 0.0006, (0.12, 0.11, 0.05), (0.12, 0.11, 0.05), 3)
            # Leaves hang with the tip down, which is +x here.
            along = unit((1.0, sgn * rng.uniform(0.0, 0.8), rng.uniform(-0.3, 0.35)))
            sz = leaf * lerp(1.1, 0.45, t ** 1.6) * rng.uniform(0.75, 1.2)
            c = np.asarray(tint) * rng.uniform(0.6, 1.25)
            p.picture(files[rng.integers(len(files))], stem, along, (0, 1, rng.normal(0, 0.3)), sz, tuple(c), rng.uniform(0.05, 0.3), 0.15)
    return p


def mat(name, seed, size=0.4, leaf=0.055, count=70, scale=0.8, tint=(1, 1, 1)):
    """Ivy flat against a wall."""
    rng = np.random.default_rng(seed)
    p = Piece(name, "mat", scale)
    for s in range(7):
        a = rng.uniform(0, 6.28)
        q = curve((0, 0, 0), (math.cos(a), math.sin(a), 0), (math.cos(a + 0.8), math.sin(a + 0.8), 0), size * 0.5, 9, 0.2, rng)
        p.tube(q, 0.002, 0.001, (0.085, 0.06, 0.04), (0.085, 0.07, 0.04), 4)
    for i in range(count):
        r = size / 2 * math.sqrt((i + 0.3) / count) * rng.uniform(0.85, 1.12)
        a = i * 2.39996
        at = np.array([math.cos(a) * r, math.sin(a) * r, 0.01 + 0.03 * rng.random()])
        d = unit((rng.normal(0, 0.5), -1, rng.uniform(-0.1, 0.5)))
        c = np.asarray(tint) * rng.uniform(0.55, 1.25)
        p.picture(f"LeafSet017_{rng.integers(6)}.png", at, d, (1, 0, rng.normal(0, 0.25)), leaf * rng.uniform(0.5, 1.2), tuple(c), 0.15, 0.15, hold=0.5)
    return p


def roots(name, seed, length=0.8, count=9, scale=0.6):
    rng = np.random.default_rng(seed)
    p = Piece(name, "roots", scale)

    def grow(at, d, ln, r, depth):
        pts = curve(at, d, unit((1, rng.normal(0, 0.25), rng.normal(0, 0.1))), ln, 12, 0.10, rng)
        c = np.array([0.10, 0.075, 0.052]) * rng.uniform(0.6, 1.3)
        p.tube(pts, r, r * 0.3, c, c * 0.8, 4)
        if depth:
            for _ in range(rng.integers(3, 7)):
                k = rng.integers(2, 11)
                grow(pts[k], (1, rng.choice([-1, 1]) * rng.uniform(0.3, 1.0), rng.normal(0, 0.3)), ln * rng.uniform(0.15, 0.4), r * 0.45, depth - 1)

    for i in range(count):
        grow((0, rng.normal(0, 0.05), 0), (1, rng.normal(0, 0.35), 0), length * rng.uniform(0.3, 1.0), rng.uniform(0.0012, 0.0036), 2)
    return p


# ---------------------------------------------------------------- blossom

CLUSTER = {}
PINK = (1.0, 0.83, 0.86)


def load_cluster():
    """The scanned cherry cluster, once whole and once without its long stem. One unit there is a centimetre."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(IN, "sakura_branch", "scene.gltf"))
    new = [o for o in bpy.data.objects if o not in before]
    for key, low in (("whole", -99.0), ("cut", -1.6)):
        V, F, UV, M, mats, n = [], [], [], [], [], 0
        for o in new:
            if o.type != "MESH" or o.data.materials[0].name.startswith("Material"):
                continue
            me = o.data
            v = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get("co", v)
            v = v.reshape(-1, 3) @ np.asarray(o.matrix_world.to_3x3()).T + np.asarray(o.matrix_world.translation)
            f = np.empty(len(me.loops), np.int32)
            me.loops.foreach_get("vertex_index", f)
            uv = np.empty(len(me.loops) * 2, np.float32)
            me.uv_layers[0].data.foreach_get("uv", uv)
            f, uv = f.reshape(-1, 3), uv.reshape(-1, 3, 2)
            keep = (v[f][:, :, 2] > low).all(1)
            name = me.materials[0].name
            if name not in mats:
                mats.append(name)
            V.append(v); F.append(f[keep] + n); UV.append(uv[keep]); M.append(np.full(keep.sum(), mats.index(name)))
            n += len(v)
        V, F, UV, M = np.concatenate(V), np.concatenate(F), np.concatenate(UV), np.concatenate(M)
        used = np.unique(F)
        V = V * 0.01
        V[:, 2] -= (0 if key == "whole" else -0.016)
        me = bpy.data.meshes.new(f"cluster_{key}")
        me.from_pydata([], [], [])
        me.vertices.add(len(V)); me.vertices.foreach_set("co", V.astype(np.float32).ravel())
        me.loops.add(len(F) * 3); me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set("loop_start", np.arange(len(F), dtype=np.int32) * 3)
        me.uv_layers.new().data.foreach_set("uv", UV.astype(np.float32).ravel())
        me.polygons.foreach_set("material_index", M.astype(np.int32))
        me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
        me.update()
        images = []
        for m in mats:
            nt = bpy.data.materials[m].node_tree
            images.append(next(x for x in nt.nodes if x.type == "TEX_IMAGE").image)
        CLUSTER[key] = {"mesh": me, "images": images, "pts": V[used][:: max(1, len(used) // 3000)]}
    for o in new:
        bpy.data.objects.remove(o)


def bloom(seed, length=0.20, clusters=6, kind="spray", forks=2, tint=PINK, size=0.95):
    """A flowering twig from the side, black bark and full clusters."""
    rng = np.random.default_rng(seed)
    p = Piece(f"bloom{seed}", kind)
    bark = np.array([0.045, 0.033, 0.030])
    lines = [curve((0, 0, 0), (1, 0.1, 0), (0.9, 0.35, 0), length, 9, 0.14, rng)]
    for i in range(forks):
        k = 2 + i * 2
        a = (1 if i % 2 else -1) * rng.uniform(0.6, 1.0)
        lines.append(curve(lines[0][k], (math.cos(a), math.sin(a), 0), (0.8, a * 0.6, 0.2), length * 0.5, 7, 0.14, rng))
    spots = []
    for li, l in enumerate(lines):
        p.tube(l, 0.0030 if li == 0 else 0.0022, 0.0014, bark, bark * 1.6, 6)
        n = clusters if li == 0 else max(2, clusters // 2)
        for i in range(n):
            t = lerp(0.22, 1, i / (n - 1))
            k = t * (len(l) - 1)
            spots.append((lerp(l[min(int(k), len(l) - 1)], l[min(len(l) - 1, int(k) + 1)], k % 1), t))
    for at, t in spots:
        a = rng.uniform(0, 6.28)
        # The scan's stem runs down its z axis: point its top any way round the twig, but mostly to us.
        d = unit((rng.normal(0.25, 0.5), math.sin(a) * 0.9, 0.35 + abs(math.cos(a)) * 0.9))
        rot = Vector(d).to_track_quat("Z", "Y").to_euler()
        m = rot.to_matrix() @ Euler((0, 0, rng.uniform(0, 6.28))).to_matrix()
        c = np.asarray(tint) * rng.uniform(0.86, 1.06)
        p.flower(at, m.to_euler(), size * rng.uniform(0.62, 0.92), tuple(c), True)
    return p


def single_cluster(name, rot, kind, cut=True, size=0.95):
    p = Piece(name, kind)
    p.flower((0, 0, 0), Euler(rot), size, PINK, cut)
    return p


def bud_twig(seed):
    rng = np.random.default_rng(seed)
    p = Piece(f"buds{seed}", "bare")
    bark = np.array([0.045, 0.033, 0.030])
    main = curve((0, 0, 0), (1, 0.05, 0), (0.9, 0.3, 0), 0.26, 12, 0.14, rng)
    lines = [main] + [curve(main[k], (0.7, s, 0), (0.9, s * 0.4, 0), 0.10, 7, 0.14, rng) for k, s in ((3, 0.8), (5, -0.7), (8, 0.7))]
    for l in lines:
        p.tube(l, 0.0026, 0.0011, bark, bark * 1.6, 6)
        for q in l[1:]:
            if rng.random() < 0.7:
                d = unit(rng.normal(0, 1, 3)) * (1, 1, 0.4)
                p.tube([q, q + d * 0.006, q + d * 0.012], 0.0022, 0.0008, (0.26, 0.09, 0.08), (0.62, 0.30, 0.33), 5)
    return p


def petals(name, seed, size=0.4, count=230, scale=0.7):
    """Fallen petals on the ground."""
    rng = np.random.default_rng(seed)
    p = Piece(name, "litter", scale)
    for i in range(count):
        r = size / 2 * rng.random() ** 0.6
        a = rng.uniform(0, 6.28)
        at = np.array([r * math.cos(a), r * math.sin(a), 0.002 + rng.random() * 0.004])
        w = rng.uniform(0, 6.28)
        d, s = np.array([math.cos(w), math.sin(w), 0]), np.array([-math.sin(w), math.cos(w), 0])
        ln = rng.uniform(0.010, 0.015)
        c = np.array([0.78, 0.60, 0.63]) * rng.uniform(0.75, 1.1)
        shape = [(0, 0), (0.45, 0.34), (0.85, 0.36), (1.0, 0.14), (0.92, 0), (1.0, -0.14), (0.85, -0.36), (0.45, -0.34)]
        base = p.n
        for x, y in shape:
            p.v.append(at + d * x * ln + s * y * ln * 1.1 + np.array([0, 0, abs(y) * 0.004]))
            p.c.append(c * (0.86 if x == 0 else 1))
        p.f.append(tuple(base + k for k in range(8)))
        p.n += 8
    return p


# ---------------------------------------------------------------- the sheets

def L(name, *ids):
    return [f"{name}_{i}.png" for i in ids]


DARK = (0.36, 0.42, 0.34)


def sheet(layer):
    if layer == "needles":
        out = [side_spray(s, 0.14 + 0.012 * (s % 3), 3 + s % 2, 0.074 + 0.003 * (s % 4)) for s in (11, 12, 13, 14, 15, 16)]
        out += [top_spray(s, 4 + s % 3) for s in (21, 22, 23, 24)]
        out += [tuft(s) for s in (31, 32, 33)] + [tuft(s, False) for s in (35, 36)]
        out += [bough_spray(s) for s in (41, 42, 43)] + [bough_top(s) for s in (45, 46)]
        out += [dead_spray(s) for s in (51, 52)]
        return out, 280
    if layer == "blossom":
        load_cluster()
        out = [bloom(s, 0.17 + 0.02 * (s % 3), 8 + s % 2, forks=3) for s in (61, 62, 63, 64)]
        out += [bloom(s, 0.13, 6, "spray", 2) for s in (65, 66)]
        out += [single_cluster("ball0", (-0.5, 0.2, 0), "ball"), single_cluster("ball1", (-1.2, -0.3, 1.5), "ball"), single_cluster("ball2", (-0.75, 0.5, 3.2), "ball")]
        out += [bud_twig(71), bud_twig(72), petals("petals0", 73), petals("petals1", 74, 0.34, 90)]
        return out, 280
    if layer == "shrub":
        load_cluster()
        az = L("LeafSet022", 1, 2, 4, 5) * 2 + L("LeafSet022", 3)
        rose = (0.95, 0.20, 0.34)
        out = [sprig(f"azalea{i}", "spray", az, 80 + i, 0.17, 0.045, 8, "whorl", 0.5, DARK, 0.3, forks=2) for i in range(4)]
        out += [sprig(f"flower{i}", "bloom", az, 85 + i, 0.14, 0.042, 6, "whorl", 0.5, DARK, 0.3, forks=2, flowers=2, bloom=rose) for i in range(3)]
        out += [sprig(f"grey{i}", "spray2", L("shrub_04", 0, 10, 2, 4, 7, 9), 90 + i, 0.18, 0.05, 11, "alternate", 0.4, (0.42, 0.46, 0.36), 0.3, forks=2) for i in range(3)]
        for i in range(6):
            q = Piece(f"box{i}", "box", 1.0)
            q.picture(f"LeafSet002_{i}.png", (0, 0, 0), (1, 0.0, 0), (0, 1, 0), 0.17, DARK, 0.0, 0.0)
            out.append(q)
        for i, n in enumerate((10, 11)):
            q = Piece(f"bare{i}", "bare", 1.0)
            q.picture(f"searsia_lucida_{n}.png", (0, 0, 0), (1, 0.0, 0), (0, 1, 0), 0.24, (0.6, 0.55, 0.5), 0.0, 0.0)
            out.append(q)
        return out, 0
    if layer == "leaves":
        green = L("LeafSet024", 0, 1, 2, 3, 4, 5, 7) + L("LeafSet005", 1, 2)
        out = [sprig(f"broad{i}", "spray", green, 100 + i, 0.26, 0.075, 10, "alternate", 0.3, (0.40, 0.42, 0.34), 0.3, droop=0.25, forks=2, scale=0.9) for i in range(4)]
        out += [sprig(f"bamboo{i}", "bamboo", L("LeafSet013", 0, 1, 2, 3, 5), 110 + i, 0.20, 0.095, 9, "alternate", 0.0, (0.42, 0.50, 0.34), 0.25, droop=0.45, forks=2, scale=0.9) for i in range(2)]
        dead = L("LeafSet011", 0, 1, 2, 3, 4, 5) + L("LeafSet030", 0, 1, 10, 11, 2, 3, 6) + L("LeafSet008", 0, 1, 2)
        out += [litter("litter0", dead, 120, 0.46, 62, 170, 0.8, (0.62, 0.56, 0.5)), litter("litter1", dead, 121, 0.42, 26, 120, 0.8, (0.62, 0.56, 0.5)), litter("litter2", dead, 122, 0.36, 7, 260, 0.8, (0.62, 0.56, 0.5))]
        out += [rosette("weed0", L("LeafSet025", 0, 1, 2, 3, 4), 130, 0.09, 12, 0.9, (0.55, 0.55, 0.5)), rosette("weed1", L("LeafSet025", 5, 6, 7, 8), 131, 0.07, 9, 0.9, (0.6, 0.55, 0.5))]
        out += [rosette("weed2", L("LeafSet022", 1, 2, 4), 132, 0.10, 12, 0.9, (0.45, 0.42, 0.36))]
        return out, 0
    if layer == "fern":
        out = []
        for i, n in enumerate((1, 7, 0, 2, 6)):
            q = Piece(f"frond{i}", "frond", 1.0)
            q.picture(f"fern_02_{n}.png", (0, 0, 0), (1, 0, 0), (0, 1, 0), 0.62, (0.85, 0.80, 0.80), 0.0, 0.0)
            out.append(q)
        # Moss up close, for the edges of cushions.
        for i, n in enumerate((0, 4, 6, 8)):
            q = Piece(f"moss{i}", "moss", 2.2)
            q.picture(f"moss_01_{n}.png", (0, 0, 0), (1, 0, 0), (0, 1, 0), 0.075, (0.75, 0.75, 0.7), 0.0, 0.0)
            out.append(q)
        return out, 0
    if layer == "grass":
        green = L("Foliage001", 0, 1, 3, 4, 5, 6, 7) + L("Foliage006", 0, 1, 2, 3, 5, 6, 7)
        mixed = green + L("grass_medium_02", 0, 2, 3, 4, 5) * 3 + L("grass_medium_02", 1, 6, 7)
        heads = L("Foliage002", 0, 1, 2, 3) + L("Foliage003", 0, 1, 2, 3)
        deep = (0.50, 0.55, 0.42)
        out = [blades(f"tuft{i}", mixed, 140 + i, 0.40 + 0.04 * i, 78, 0.62, 0.8, deep, spread=0.07) for i in range(4)]
        out += [blades(f"head{i}", mixed, 146 + i, 0.40, 46, 0.55, 0.8, deep, "head", (heads, 10), spread=0.07) for i in range(2)]
        out += [blades(f"dry{i}", L("grass_medium_02", 0, 1, 2, 3, 4, 6, 7, 8), 150 + i, 0.46, 66, 0.7, 0.8, (0.75, 0.68, 0.55), "dry", dry=0.5, spread=0.07) for i in range(2)]
        out += [blades(f"lawn{i}", green, 155 + i, 0.13, 170, 0.6, 1.0, deep, "lawn", spread=0.11, dry=0.1) for i in range(3)]
        for i in range(3):
            q = Piece(f"plume{i}", "plume", 0.8)
            q.extra["scan"] = i
            out.append(q)
        return out, 0
    if layer == "ivy":
        t = (0.36, 0.42, 0.34)
        out = [strand(f"strand{i}", 160 + i, 0.62 + 0.05 * i, 0.055, 24, 0.85, t) for i in range(4)]
        out += [strand(f"sprig{i}", 166 + i, 0.24, 0.05, 11, 0.85, t, "sprig") for i in range(3)]
        out += [mat("mat0", 170, 0.42, 0.058, 85, 0.85, t), mat("mat1", 171, 0.34, 0.052, 60, 0.85, t)]
        out += [roots(f"roots{i}", 175 + i, 0.8, 8 + 3 * i, 0.55) for i in range(3)]
        return out, 0
    raise SystemExit(f"no layer {layer}")


def pack(boxes, size, top, gap=7):
    """Shelves, tallest first, at the largest scale that fits. boxes: (w, h) in metres times their scale."""
    order = sorted(range(len(boxes)), key=lambda i: -min(boxes[i]))
    lo, hi, best = 200.0, 60000.0, None
    for _ in range(40):
        s = (lo + hi) / 2
        spots, ok = {}, True
        # Skyline: the lowest place where the box fits.
        sky = [(0, size, 0)]
        for i in order:
            w0, h0 = boxes[i][0] * s + gap * 2, boxes[i][1] * s + gap * 2
            choice = None
            for turn in (False, True):
                w, h = (h0, w0) if turn else (w0, h0)
                for k, (x, _, _) in enumerate(sky):
                    if x + w > size:
                        continue
                    y = 0
                    for a, b, z in sky:
                        if a < x + w and b > x:
                            y = max(y, z)
                    if y + h <= size - top and (choice is None or y + h < choice[0]):
                        choice = (y + h, x, y, w, h, turn)
            if choice is None:
                ok = False
                break
            _, x, y, w, h, turn = choice
            spots[i] = (x + gap, y + gap, turn)
            new = []
            for a, b, z in sky:
                if b <= x or a >= x + w:
                    new.append((a, b, z))
                    continue
                if a < x:
                    new.append((a, x, z))
                if b > x + w:
                    new.append((x + w, b, z))
            new.append((x, x + w, y + h))
            sky = sorted(new)
        if ok:
            best, lo = (s, spots), s
        else:
            hi = s
    return best


# ---------------------------------------------------------------- rendering

def surface(mode, image=None, attribute="tint"):
    """Colour, normal or occlusion as plain light, so a picture of it is the data itself."""
    m = bpy.data.materials.new(f"{mode}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    last = em
    tex = None
    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "CLIP" if image.name.endswith(".png") and "leaves" in image.filepath else "REPEAT"
    if mode == "color":
        at = nt.nodes.new("ShaderNodeAttribute")
        at.attribute_name = attribute
        if attribute == "flower":
            at.attribute_type = "OBJECT"
            at.attribute_name = "color"
        if tex:
            mul = nt.nodes.new("ShaderNodeMix")
            mul.data_type, mul.blend_type = "RGBA", "MULTIPLY"
            mul.inputs[0].default_value = 1
            nt.links.new(tex.outputs["Color"], mul.inputs[6])
            nt.links.new(at.outputs["Color"], mul.inputs[7])
            nt.links.new(mul.outputs[2], em.inputs["Color"])
        else:
            nt.links.new(at.outputs["Color"], em.inputs["Color"])
    elif mode == "normal":
        g = nt.nodes.new("ShaderNodeNewGeometry")
        # Both faces of a leaf show us their front.
        flip = nt.nodes.new("ShaderNodeVectorMath"); flip.operation = "SCALE"
        side = nt.nodes.new("ShaderNodeSeparateXYZ")
        sign = nt.nodes.new("ShaderNodeMath"); sign.operation = "SIGN"
        half = nt.nodes.new("ShaderNodeVectorMath"); half.operation = "MULTIPLY_ADD"
        half.inputs[1].default_value = (0.5, 0.5, 0.5)
        half.inputs[2].default_value = (0.5, 0.5, 0.5)
        nt.links.new(g.outputs["Normal"], side.inputs[0])
        nt.links.new(side.outputs[2], sign.inputs[0])
        nt.links.new(g.outputs["Normal"], flip.inputs[0])
        nt.links.new(sign.outputs[0], flip.inputs["Scale"])
        nt.links.new(flip.outputs[0], half.inputs[0])
        nt.links.new(half.outputs[0], em.inputs["Color"])
    else:
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = 8
        ao.inputs["Distance"].default_value = 0.07
        nt.links.new(ao.outputs["AO"], em.inputs["Color"])
    if tex and image.name.endswith(".png"):
        clear = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(tex.outputs["Alpha"], mix.inputs[0])
        nt.links.new(clear.outputs[0], mix.inputs[1])
        nt.links.new(em.outputs[0], mix.inputs[2])
        last = mix
    nt.links.new(last.outputs[0], out.inputs["Surface"])
    return m


def silver_grass():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(IN, "silver_grass", "scene.gltf"))
    new = [o for o in bpy.data.objects if o not in before]
    groups = {"flower1": [], "flower2": [], "leaf": []}
    for o in new:
        if o.type == "MESH" and o.data.materials[0].name in groups:
            groups[o.data.materials[0].name].append(o)
        elif o.type == "MESH":
            o.hide_render = True
    return groups


def render(layer):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    CLUSTER.clear()
    s = bpy.context.scene
    pieces, reserve = sheet(layer)
    scans = silver_grass() if layer == "grass" else None
    scan_box = {}
    if scans:
        for i, key in enumerate(("flower1", "flower2", "leaf")):
            pts = np.concatenate([np.array([o.matrix_world @ v.co for v in list(o.data.vertices)[::7]]) for o in scans[key]])
            scan_box[i] = (pts.min(0), pts.max(0))
    boxes = []
    for p in pieces:
        if "scan" in p.extra:
            a, b = scan_box[p.extra["scan"]]
            # Its x and z are the picture's x and y; the foot of the stalk is the root.
            p.box = (a[0], a[2], b[0], b[2])
        else:
            p.box = p.bounds()
        boxes.append(((p.box[2] - p.box[0]) * p.scale, (p.box[3] - p.box[1]) * p.scale))
    scale, spots = pack(boxes, SIZE, reserve)
    print(layer, len(pieces), "pieces,", round(scale), "pixels a metre")
    index = {"size": SIZE, "reserve": reserve, "pieces": []}
    records = []
    for i, p in enumerate(pieces):
        x, y, turn = spots[i]
        k = scale * p.scale
        # Picture pixels (origin bottom left) of a point q of the piece.
        if turn:  # a quarter turn to the left
            m = np.array([[0, -k, x + p.box[3] * k], [k, 0, y - p.box[0] * k]])
            w, h = (p.box[3] - p.box[1]) * k, (p.box[2] - p.box[0]) * k
        else:
            m = np.array([[k, 0, x - p.box[0] * k], [0, k, y - p.box[1] * k]])
            w, h = (p.box[2] - p.box[0]) * k, (p.box[3] - p.box[1]) * k
        index["pieces"].append({"name": p.name, "kind": p.kind, "rect": [round(float(q), 2) for q in (x, y, w, h)], "matrix": m.round(4).tolist(), "box": [round(float(v), 5) for v in p.box]})
        # World: one unit is one picture pixel / 1000.
        M = Matrix(((m[0, 0], m[0, 1], 0, m[0, 2]), (m[1, 0], m[1, 1], 0, m[1, 2]), (0, 0, k, 0), (0, 0, 0, 1000)))
        M = Matrix.Scale(1, 4) @ Matrix([[M[r][c] / 1000 for c in range(4)] for r in range(3)] + [[0, 0, 0, 1]])
        records.append((p, M))
    objects = []  # (object, how to make its material)

    def add(name, v, f, M, colors=None, uvs=None, recipe=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(q) for q in v], [], f)
        if colors is not None:
            a = me.color_attributes.new("tint", "FLOAT_COLOR", "POINT")
            a.data.foreach_set("color", np.concatenate([np.asarray(colors, np.float32), np.ones((len(v), 1), np.float32)], 1).ravel())
        if uvs is not None:
            lay = me.uv_layers.new()
            idx = np.empty(len(me.loops), np.int32)
            me.loops.foreach_get("vertex_index", idx)
            lay.data.foreach_set("uv", np.asarray(uvs, np.float32)[idx].ravel())
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
        o = bpy.data.objects.new(name, me)
        s.collection.objects.link(o)
        o.matrix_world = M
        objects.append((o, recipe))

    for p, M in records:
        if p.v:
            add(p.name, p.v, p.f, M, p.c, None, (None, "tint"))
        for file, (v, f, uv, t) in p.pics.items():
            im = bpy.data.images.load(os.path.join(IN, "leaves", file), check_existing=True)
            add(f"{p.name} {file}", v, f, M, t, uv, (im, "tint"))
        for at, rot, size, tint, cut in p.flowers:
            c = CLUSTER["cut" if cut else "whole"]
            o = bpy.data.objects.new("flower", c["mesh"])
            s.collection.objects.link(o)
            o.matrix_world = M @ Matrix.Translation(at) @ rot.to_matrix().to_4x4() @ Matrix.Scale(size, 4)
            o.color = (*tint, 1)
            objects.append((o, (c["images"], "flower")))
        if "scan" in p.extra:
            key = ("flower1", "flower2", "leaf")[p.extra["scan"]]
            swap = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
            for o in scans[key]:
                im = next(x for x in o.data.materials[0].node_tree.nodes if x.type == "TEX_IMAGE").image
                o.matrix_world = M @ swap @ o.matrix_world
                o.color = (0.95, 0.9, 0.82, 1)
                objects.append((o, ([im], "flower")))
    s.render.engine = "CYCLES"
    s.cycles.device = "GPU"
    pr = bpy.context.preferences.addons["cycles"].preferences
    pr.compute_device_type = "OPTIX"
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type != "CPU"
    s.cycles.use_denoising = False
    s.cycles.transparent_max_bounces = 48
    s.cycles.max_bounces = 0
    s.cycles.pixel_filter_type = "GAUSSIAN"
    s.cycles.filter_width = 1.25
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.render.image_settings.color_depth = "16"
    s.view_settings.look = "None"
    s.world = bpy.data.worlds.new("w")
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = SIZE / 1000
    cam.data.clip_end = 100
    cam.location = (SIZE / 2000, SIZE / 2000, 10)
    for mode in ("color", "normal", "ao"):
        made = {}

        def mat_for(image, kind):
            key = (image.name if image else "", kind)
            if key not in made:
                made[key] = surface(mode, image, kind)
            return made[key]

        done = set()
        for o, (image, kind) in objects:
            if o.data.name in done:
                continue
            done.add(o.data.name)
            mats = [mat_for(i, kind) for i in (image if isinstance(image, list) else [image])]
            keep = np.empty(len(o.data.polygons), np.int32)
            o.data.polygons.foreach_get("material_index", keep)
            o.data.materials.clear()
            for m in mats:
                o.data.materials.append(m)
            o.data.polygons.foreach_set("material_index", np.minimum(keep, len(mats) - 1))
        s.view_settings.view_transform = "Standard" if mode == "color" else "Raw"
        s.cycles.samples = 160 if mode == "color" else 64
        s.render.filepath = os.path.join(OUT, f"{layer}_{mode}.png")
        bpy.ops.render.render(write_still=True)
    json.dump(index, open(os.path.join(OUT, f"{layer}.json"), "w"))


for a in args:
    render(a)
