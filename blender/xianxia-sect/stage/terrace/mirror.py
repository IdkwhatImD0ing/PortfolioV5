"""The Heart-Mirror: a stepped altar at the water's edge, a carved plinth, bronze clouds and two dragons that hold a
round bronze mirror, its rim cast with the twelve animals and the eight trigrams, and the tall censer before it.

Altar space: origin on the ground under the mirror, front towards -y, z up from page height 70."""
import math
import os

import bpy
import numpy as np

import kit as K
import parts as Q
from kit import Geo, P, R, S, T, TAU, along, fbm, frame, noise, rng, smooth, unit

UP = np.array([0, 0, 1.0])
AT = P(-101.2, 70, -208.5)
TURN = 22.0
BASE = T(*AT) @ R('Z', TURN)
LOW, HIGH = 0.78, 1.50             # the two tiers
T1 = (9.2, -7.6, 5.0)              # half width, front, back
T2 = (6.4, -5.3, 3.4)
PLINTH = 2.72                      # top of the carved plinth
FACE = 3.08                        # radius of the polished face
RIM = 4.24
CENTRE = 8.75                      # height of the mirror's middle over 70
LEAN = 5.0                         # degrees it leans back


# ---------------------------------------------------------------- altar
def altar(bank, bed, g, c, shared):
    r = rng('altar', 1)
    for (hw, y0, y1), top, low in ((T1, LOW, -1.3), (T2, HIGH, LOW - 0.05)):
        mid = (y0 + y1) / 2
        sides = [((0, y0), (1, 0), (0, -1), 2 * hw), ((0, y1), (-1, 0), (0, 1), 2 * hw), ((-hw, mid), (0, -1), (-1, 0), y1 - y0), ((hw, mid), (0, 1), (1, 0), y1 - y0)]
        for (x, y), u, n, ln in sides:
            u, n = np.array([*u, 0.0]), np.array([*n, 0.0])
            m = BASE @ frame([x, y, low], -u, n, UP)
            Q.wall(bank, bed, r, m, ln, top - low - 0.24, course=0.38, long=(0.7, 1.5), batter=0.04)
            a = -ln / 2 - 0.12
            while a < ln / 2:
                l = min(r.uniform(1.3, 2.2), ln / 2 + 0.12 - a)
                if ln / 2 + 0.12 - a - l < 0.7:
                    l = ln / 2 + 0.12 - a
                f = BASE @ frame([x, y, top - 0.15], u, -n, UP) @ T(a + l / 2, 0.12 + r.normal(0, 0.018), r.normal(0, 0.012)) @ R('X', r.normal(0, 1.0)) @ R('Y', r.normal(0, 0.5)) @ R('Z', r.normal(0, 0.5))
                bank.put('kerb', f, (l - 0.02, 0.50, 0.32), r, K.tone(r, 0.12, 0.04), half_turn=True)
                a += l
        bed.add(K.move(np.array([[-hw + 0.1, y0 + 0.1, top - 0.05], [hw - 0.1, y0 + 0.1, top - 0.05], [hw - 0.1, y1 - 0.1, top - 0.05], [-hw + 0.1, y1 - 0.1, top - 0.05]]), BASE), [[0, 1, 2, 3]], None, 'soil', tint=0.7)
    # Paving of both tiers.
    loc = Geo()
    for (hw, y0, y1), top, hole in ((T1, LOW, T2), (T2, HIGH, (4.1, -1.4, 1.6))):
        hx, h0, h1 = hole
        floor = lambda p, z=top: z - 0.035 * math.exp(-(p[0] / 1.4) ** 2) * (p[1] < 0)
        Q.courses(loc, r, [((1, 0), hw - 0.37), ((-1, 0), hw - 0.37), ((0, 1), y1 - 0.37), ((0, -1), -y0 - 0.37)], lambda p: abs(p[0]) < hx - 0.5 and h0 + 0.5 < p[1] < h1 - 0.5, floor, row=(0.55, 0.85), long=(0.9, 1.9))
    g.merge(loc, BASE)

    def stair(x, y, z0, z1, wide, turn=0.0, rise=0.18, run=0.40):
        """Treads down from z0 at (x, y) towards the way it is turned."""
        n = int(round((z0 - z1) / rise))
        f = BASE @ T(x, y, 0) @ R('Z', turn - 90)
        for k in range(n):
            m = f @ T(run * (k + 0.5) - 0.02, r.normal(0, 0.03), z0 - rise * (k + 1) + r.normal(0, 0.012)) @ R('Z', 180) @ R('X', r.normal(0, 0.8)) @ R('Y', r.normal(0, 0.6))
            bank.put('slab' if k % 3 == 0 else 'tread', m, (run + 0.12, wide / 2.84, 1.35), r, K.tone(r, 0.10, 0.035) * (0.8 if z0 - rise * (k + 1) < -0.3 else 1))
        for s in (-1, 1):  # stringers
            a, b = np.array([0.0, s * (wide / 2 + 0.2), z0 + 0.02]), np.array([run * n + 0.1, s * (wide / 2 + 0.2), z0 - rise * n + 0.05])
            m = f @ frame((a + b) / 2, unit(b - a), [0, 1, 0], np.cross(unit(b - a), [0, 1, 0]))
            bank.put('kerb', m @ R('X', r.normal(0, 1)), (np.linalg.norm(b - a) + 0.3, 0.38, 0.42), r, K.tone(r, 0.1, 0.04), half_turn=False)
    stair(0, T2[1] - 0.1, HIGH, LOW, 4.2)
    stair(0, T1[1] - 0.1, LOW, -1.4, 5.6, rise=0.182, run=0.42)
    stair(T1[0] + 0.1, -2.2, LOW, 0.05, 2.8, 90)
    # Posts and slabs that still stand on the lower tier; most of the front is open.
    for (x0, y0), (x1, y1) in (((-T1[0], T1[1]), (-3.6, T1[1])), ((3.6, T1[1]), (T1[0], T1[1])), ((-T1[0], T1[2]), (-T1[0], T1[1])), ((T1[0], -4.4), (T1[0], T1[1])), ((T1[0], T1[2]), (T1[0], -0.2))):
        a, b = np.array([x0, y0]), np.array([x1, y1])
        ln = np.linalg.norm(b - a)
        d = (b - a) / ln
        n = max(1, int(round(ln / 1.8)))
        ins = np.array([0, 0.24]) if abs(d[0]) > 0.5 else np.array([-np.sign(x0) * 0.24, 0])
        for i in range(n + 1):
            p = a + d * ln * i / n + ins
            if r.random() < 0.10:
                continue
            kind = 'stump' if r.random() < 0.10 else ('bud', 'ball', 'drum')[int(r.integers(3))]
            K.put(shared['post'][kind][int(r.integers(2))], 'terrace.post', c, BASE @ frame([*p, LOW], [*d, 0], [-d[1], d[0], 0], UP) @ R('X', r.normal(0, 1.8)) @ R('Y', r.normal(0, 1.8)), K.tone(r, 0.12, 0.04))
            if i < n and r.random() < 0.74:
                q = a + d * ln * (i + 0.5) / n + ins
                kind = ('whole', 'whole', 'broken', 'low')[int(r.integers(4))]
                K.put(shared['panel'][kind][int(r.integers(2))], 'terrace.panel', c, BASE @ frame([*q, LOW], [*d, 0], [-d[1], d[0], 0], UP) @ R('X', r.normal(0, 1.3)) @ S(ln / n / 1.72, 1, 1), K.tone(r, 0.12, 0.04))


# ---------------------------------------------------------------- plinth
def rect_band(hx, hy, prof, step=0.42):
    """A moulding round a rectangle: prof is [(out, z), ...] from the bottom up."""
    pts, nrm = [], []
    cs = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
    for k in range(4):
        a, b = np.array(cs[k], float), np.array(cs[(k + 1) % 4], float)
        n = max(2, int(np.linalg.norm(b - a) / step))
        d = unit(b - a)
        o = np.array([d[1], -d[0]])
        pre = np.array([unit(np.subtract(cs[k], cs[k - 1]))[1], -unit(np.subtract(cs[k], cs[k - 1]))[0]])
        for i in range(n):
            pts.append(a + (b - a) * i / n)
            nrm.append(o + pre if i == 0 else o)
    pts, nrm = np.array(pts), np.array(nrm)
    m = len(pts)
    v = np.concatenate([np.concatenate([pts + nrm * o, np.full((m, 1), z)], 1) for o, z in prof])
    i = np.arange(len(v)).reshape(len(prof), m)
    j = np.roll(i, -1, 1)
    return v, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)


def plinth(c):
    r = rng('plinth', 2)
    g = Geo()
    hx, hy = 3.95, 1.45
    z0 = HIGH
    h = PLINTH - HIGH
    prof = [(0.30, -0.05), (0.31, 0.16 * h), (0.28, 0.19 * h), (0.16, 0.20 * h), (0.15, 0.24 * h), (0.02, 0.36 * h), (0.0, 0.38 * h), (0.0, 0.60 * h), (0.02, 0.62 * h), (0.15, 0.74 * h), (0.16, 0.78 * h), (0.29, 0.80 * h), (0.32, 0.83 * h), (0.31, 0.965 * h), (0.28, h), (-0.6, h)]
    v, q = rect_band(hx, hy, prof)
    v = v + K.vnoise(v * 2.1, 4, 2) * 0.012
    chip = np.maximum(0, fbm(v * 1.9, 77, 2) - 0.25)
    v[:, :2] -= np.sign(v[:, :2]) * (chip * 0.10)[:, None] * (np.abs(v[:, :2]) > [hx, hy])
    g.add(v + [0, 0, z0], q, None, 'carved')
    v, q, _, _, _ = K.grid(lambda u, w: np.stack([(u * 2 - 1) * hx, (w * 2 - 1) * hy, u * 0 + PLINTH + 0.01 * noise(np.stack([u * 9, w * 4, u * 0], 1), 3)], 1), 16, 6)
    g.add(v, q, None, 'carved')
    # Short pillars in the waist and a worn cloud between each two.
    for s in (-1, 1):
        for x in np.linspace(-hx + 0.12, hx - 0.12, 8):
            v, q, t = K.stone((0.16, 0.14, 0.26 * h), r, b=0.025, inset=0.02, amount=0.006, chips=0.6, deep=0.03)
            g.add(v + [x, s * (hy + 0.0), z0 + 0.49 * h], q, t, 'carved')
        for y in np.linspace(-hy + 0.12, hy - 0.12, 3):
            v, q, t = K.stone((0.14, 0.16, 0.26 * h), r, b=0.025, inset=0.02, amount=0.006, chips=0.6, deep=0.03)
            g.add(v + [s * hx, y, z0 + 0.49 * h], q, t, 'carved')
    K.put(g.mesh('mirror.plinth'), 'mirror.plinth', c, BASE, lit=True)
    # Lotus petals, one row up, one row down.
    petal = Geo()

    def fn(u, w):
        x = (u * 2 - 1)
        wd = 0.165 * np.sqrt(np.clip(1 - np.abs(w * 1.02 - 0.12) ** 3.0, 0, 1)) * (1 - 0.75 * np.clip(w - 0.55, 0, 1) ** 1.4 / 0.33)
        return np.stack([x * wd, -(0.055 * (1 - x ** 2) + 0.05 * np.sin(np.clip(w, 0, 1) * math.pi) + 0.045 * w ** 3) * (0.35 + 0.65 * (1 - np.abs(x) ** 3)), w * 0.205 * h / 1.0], 1)
    v, q, _, _, _ = K.grid(fn, 6, 6)
    petal.add(v, q, None, 'carved')
    me = petal.mesh('petal')
    for up in (1, -1):
        for (ax, hl, off) in (((1, 0), hx, hy), ((-1, 0), hx, hy), ((0, 1), hy, hx), ((0, -1), hy, hx)):
            n = int(round(2 * (hl + 0.08) / 0.30))
            d = np.array([*ax, 0.0])
            out = np.array([d[1], -d[0], 0.0])
            for i in range(n):
                if r.random() < 0.05:
                    continue
                o = d * ((i + 0.5) / n * 2 - 1) * (hl + 0.08) + out * (off + 0.11) + UP * (z0 + (0.765 * h if up > 0 else 0.225 * h))
                # The upper row opens upwards and out, the lower one is its reflection.
                m = frame(o, d, -out, UP * up) @ R('X', 27)
                K.put(me, 'mirror.petal', c, BASE @ m @ T(0, 0, -0.205 * h * 0.9) @ S(r.uniform(0.95, 1.08)), K.tone(r, 0.1, 0.04))


# ---------------------------------------------------------------- bronze clouds
def cloud(seed, turns=1.35, tail=1.0):
    """A cloud scroll in the xz plane: a head that curls in on itself and a tail that runs out to -x, thick as cast."""
    r = rng('cloud', seed)
    g = Geo()
    for s in (1, -1):
        a = np.linspace(0, turns * TAU, 34)
        rad = 0.40 * (1 - 0.80 * a / a[-1])
        cx = 0.36 * s
        x = cx + np.cos(a + math.pi / 2) * rad * -s * 1.05
        z = 0.36 + np.sin(a + math.pi / 2) * rad
        # Lead-in from the middle valley of the head.
        lead = np.array([[0.0, 0, 0.68], [0.10 * s, 0, 0.745], [0.22 * s, 0, 0.775]])
        p = np.vstack([lead, np.stack([x, a * 0 - 0.03 * a / a[-1], z], 1)[1:]])
        wd = np.interp(np.arange(len(p)), [0, 6, len(p) - 8, len(p) - 1], [0.06, 0.085, 0.06, 0.10])
        v, q, t, uq, ut = K.tube(p, wd, 8, squash=(1.0, 1.35))
        g.add(v, q, t, 'bronze')
    # The body behind the scrolls, swelling like a cushion.
    th = np.linspace(0, TAU, 28, endpoint=False)
    out = np.stack([0.78 * np.cos(th) * (1 + 0.10 * np.cos(2 * th)), 0.36 + 0.42 * np.sin(th) + 0.06 * np.abs(np.cos(th)) ** 3], 1)
    rings = [np.array([0, 0.36]) + (out - [0, 0.36]) * k for k in (1.0, 0.96, 0.75, 0.35)]
    ys = (0.10, 0.04, 0.012, 0.0)
    v = np.concatenate([np.stack([p[:, 0], p[:, 0] * 0 + y, p[:, 1]], 1) for p, y in zip(rings, ys)] + [np.stack([out[:, 0] * 0.96, out[:, 0] * 0 + 0.15, out[:, 1]], 1), [[0, -0.002, 0.36], [0, 0.16, 0.36]]])
    n = 28
    i = np.arange(n)
    j = np.roll(i, -1)
    q = [np.stack([i + n * k, j + n * k, j + n * (k + 1), i + n * (k + 1)], 1) for k in range(3)] + [np.stack([j, i, i + 4 * n, j + 4 * n], 1)]
    t = [np.stack([i + 3 * n, j + 3 * n, i * 0 + 5 * n], 1), np.stack([j + 4 * n, i + 4 * n, i * 0 + 5 * n + 1], 1)]
    g.add(v, np.concatenate(q), np.concatenate(t), 'bronze', tint=0.8)
    if tail:
        for k in range(3):
            z = 0.02 + 0.13 * k
            p = np.array([[-0.45, 0, z + 0.06], [-0.72, 0.0, z], [-0.95 * tail - 0.10 * k, 0, z + 0.04], [-1.16 * tail - 0.15 * k, 0, z + 0.17], [-1.20 * tail - 0.12 * k, 0, z + 0.32]])
            u = np.linspace(0, 4, 13)
            p = np.stack([np.interp(u, range(5), p[:, d]) for d in range(3)], 1)
            v, q, t, uq, ut = K.tube(p, np.linspace(0.085, 0.02, 13), 7)
            g.add(v, q, t, 'bronze')
    return g


def cradle(c):
    r = rng('cradle', 3)
    big = [cloud(k, 1.3 + 0.1 * k, 1.0 if k < 2 else 0.0).mesh(f'cloud{k}') for k in range(3)]
    # The mass that carries the weight, hidden under the scrolls.
    g = Geo()
    prof = [(2.9, 0.0), (2.95, 0.12), (2.55, 0.35), (2.05, 0.9), (1.9, 1.5), (2.2, 2.1), (2.6, 2.55), (2.2, 2.6), (0.0, 2.2)]
    v, q, _, _, _ = K.lathe(prof, 40, fn=lambda a, i: 1 + 0.05 * math.cos(a * 9) * (i > 1))
    v = v * [1.05, 0.40, 1] + [0, 0.12, PLINTH - 0.03]
    g.add(v, q, None, 'bronze', tint=0.8)
    # A rolled rope where the bronze meets the stone.
    a = np.linspace(0, TAU, 60, endpoint=False)
    p = np.stack([np.cos(a) * 3.12, np.sin(a) * 1.20 + 0.12, a * 0 + PLINTH + 0.08], 1)
    v, q, t, uq, ut = K.tube(np.vstack([p, p[:1]]), 0.10 + 0.018 * np.cos(np.arange(61) * 2.0), 8, False)
    g.add(v, q, t, 'bronze')
    K.put(g.mesh('mirror.cradle'), 'mirror.cradle', c, BASE, lit=True)
    # Clouds in three depths. (x, y, z, size, mesh, mirrored, turn)
    rows = [(-2.35, -0.95, 0.02, 1.25, 0, 1, 4), (2.35, -0.95, 0.02, 1.25, 0, -1, -4), (0.0, -1.12, 0.04, 1.45, 2, 1, 0), (-1.25, -0.98, 0.72, 1.15, 2, 1, 8), (1.25, -0.98, 0.72, 1.15, 2, 1, -8),
            (-2.75, -0.62, 0.92, 1.2, 1, 1, 16), (2.75, -0.62, 0.92, 1.2, 1, -1, -16), (-1.95, -0.72, 1.55, 1.05, 2, 1, 24), (1.95, -0.72, 1.55, 1.05, 2, 1, -24), (0.0, -0.95, 1.10, 1.0, 2, 1, 0),
            (-3.35, 0.25, 0.10, 1.35, 1, 1, 6), (3.35, 0.25, 0.10, 1.35, 1, -1, -6), (-3.2, 0.35, 1.35, 1.1, 0, 1, 26), (3.2, 0.35, 1.35, 1.1, 0, -1, -26),
            (-1.9, 1.15, 0.05, 1.5, 2, 1, 0), (1.9, 1.15, 0.05, 1.5, 2, 1, 0), (0.0, 1.1, 0.9, 1.5, 2, 1, 0)]
    for x, y, z, s, k, mir, turn in rows:
        m = T(x, y, PLINTH + z) @ R('Y', turn + r.normal(0, 2)) @ (R('Z', 180) if y > 0.8 else np.eye(4)) @ R('X', r.normal(-4, 2)) @ S(s * mir, s * 1.5, s)
        K.put(big[k], 'mirror.cloud', c, BASE @ m, K.tone(r, 0.10, 0.04))


# ---------------------------------------------------------------- the mirror
DISC = BASE @ T(0, 0, CENTRE) @ R('X', -LEAN) @ R('X', 90)     # disc space: z out of the face, y up


def disc(c):
    r = rng('disc', 4)
    f = Geo()
    n, rings = 88, 7
    rad = np.linspace(0, 1, rings + 1)[1:] ** 0.8 * (FACE + 0.02)
    a = np.arange(n) / n * TAU
    v = [np.array([[0, 0, 0.070]])] + [np.stack([np.cos(a) * x, np.sin(a) * x, np.full(n, 0.070 * (1 - (x / FACE) ** 2))], 1) for x in rad]
    v = np.concatenate(v)
    i = np.arange(rings * n).reshape(rings, n) + 1
    j = np.roll(i, -1, 1)
    f.add(v, np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4), np.stack([i[0] * 0, i[0], j[0]], 1), 'mirror_bronze')
    K.put(f.mesh('mirror.face'), 'mirror.face', c, DISC, lit=False)
    g = Geo()
    prof = [(FACE - 0.03, -0.06), (FACE - 0.03, 0.05), (FACE + 0.0, 0.10), (FACE + 0.07, 0.115), (FACE + 0.12, 0.07), (FACE + 0.44, 0.075), (FACE + 0.46, 0.13), (FACE + 0.50, 0.15), (FACE + 0.54, 0.13), (FACE + 0.56, 0.08), (RIM - 0.20, 0.09), (RIM - 0.17, 0.17), (RIM - 0.10, 0.23), (RIM - 0.02, 0.20), (RIM, 0.10), (RIM, -0.16), (RIM - 0.07, -0.30), (RIM - 0.4, -0.38), (0.9, -0.42), (0.6, -0.62), (0.0, -0.66)]
    v, q, _, _, _ = K.lathe(prof[::-1], 88)
    v[:, 2] += 0.006 * noise(v * 1.7, 5)
    g.add(v, q, None, 'bronze')
    # Eight trigrams, the later-heaven order, fire at the top; three lines each, the first nearest the mirror.
    tri = ['101', '000', '110', '111', '010', '001', '100', '011']
    rb = FACE + 0.155
    for k, bits in enumerate(tri):
        am = math.pi / 2 - k * TAU / 8
        for l, bit in enumerate(bits):
            rr = rb + 0.03 + l * 0.108
            parts = ((-0.33, 0.33),) if bit == '1' else ((-0.33, -0.055), (0.055, 0.33))
            for x0, x1 in parts:
                w = x1 - x0
                v, q, t, _, _ = K.rbox((w, 0.072, 0.07), 0.014, 0, (4 if w > 0.3 else 2, 1, 1))
                v[:, 0] += (x0 + x1) / 2
                ang = am - v[:, 0] / rr
                p = np.stack([np.cos(ang) * (rr + v[:, 1]), np.sin(ang) * (rr + v[:, 1]), v[:, 2] + 0.095], 1)
                g.add(p, q, t, 'gilt', tint=0.85)
        # Bosses and a small cloud between two signs.
        for s in np.linspace(-1, 1, 5):
            ang = am - TAU / 16 + s * 0.105
            v, q, _, _, _ = K.lathe([(0.044, 0.06), (0.034, 0.108), (0.0, 0.122)], 7)
            g.add(v + [math.cos(ang) * (rb + 0.14 + 0.035 * math.cos(s * 6)), math.sin(ang) * (rb + 0.14 + 0.035 * math.cos(s * 6)), 0], q, None, 'bronze', tint=1.25)
    # Twelve animals, the rat at the foot, running clockwise.
    z = np.load(os.path.join(K.STAGE, 'in', 'terrace', 'zodiac.npz'))['z']
    r0, wide = FACE + 0.575, RIM - 0.22 - FACE - 0.575
    for k in range(12):
        am = -math.pi / 2 - k * TAU / 12
        solid, hgt = z[k]
        m = solid.shape[0]
        size = wide * 1.02
        ii = np.full((m + 1, m + 1), -1)
        cells = np.argwhere(solid > 0.42)
        vs, qs = [], []
        pad = np.pad(solid > 0.42, 1)

        def corner(y, x):
            if ii[y, x] < 0:
                around = pad[y:y + 2, x:x + 2]
                h = np.pad(hgt, 1)[y:y + 2, x:x + 2]
                full = around.all()
                ii[y, x] = len(vs)
                vs.append(((x / m - 0.5) * size * 1.12, (0.5 - y / m) * size, 0.03 + h.mean() * 0.075 if full else 0.0))
            return ii[y, x]
        for y, x in cells:
            qs.append([corner(y + 1, x), corner(y + 1, x + 1), corner(y, x + 1), corner(y, x)])
        v = np.array(vs)
        rr = r0 + size / 2 + v[:, 1]
        ang = am - v[:, 0] / (r0 + size / 2)
        g.add(np.stack([np.cos(ang) * rr, np.sin(ang) * rr, 0.085 + v[:, 2] * 1.25], 1), qs, None, 'gilt', tint=0.7)
        ang = am - TAU / 24
        v, q, t, _, _ = K.rbox((0.045, wide * 0.92, 0.07), 0.014, 0)
        co, si = math.cos(ang - math.pi / 2), math.sin(ang - math.pi / 2)
        v = np.stack([v[:, 0] * co - v[:, 1] * si, v[:, 0] * si + v[:, 1] * co, v[:, 2] + 0.10], 1)
        g.add(v + [math.cos(ang) * (r0 + wide / 2), math.sin(ang) * (r0 + wide / 2), 0], q, t, 'bronze', tint=1.2)
    K.put(g.mesh('mirror.rim'), 'mirror.rim', c, DISC, lit=True)


# ---------------------------------------------------------------- dragons
def dragon_path():
    """The right-hand dragon in disc space (x right, y up, z out): up out of the clouds, along the rim, over it."""
    a = np.radians(np.linspace(-74, 58, 14))
    k = np.linspace(0, 1, 14)
    rr = RIM + 0.42 + 0.26 * np.sin(k * 11.0) * (0.4 + 0.6 * np.sin(k * math.pi)) + 0.10 * k
    z = 0.05 + 0.34 * np.cos(k * 11.0 + 0.4) * np.sin(k * math.pi) ** 0.5
    p = np.stack([np.cos(a) * rr, np.sin(a) * rr, z], 1)
    # Tail comes round behind the cradle; the neck lifts off the rim and bends towards the pearl.
    tail = np.array([[-0.35, -5.05, -1.0], [0.35, -5.35, -0.75]])
    neck = np.array([[2.35, RIM + 0.28, 0.42], [2.12, RIM + 0.72, 0.70], [1.86, RIM + 0.74, 0.98]])
    q = np.vstack([tail, p, neck])
    q = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]])
    out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, 10, endpoint=False):
            out.append(0.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return np.array(out + [q[-2]])


def spaced(p, step):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    s = np.linspace(0, d[-1], int(d[-1] / step) + 1)
    return np.stack([np.interp(s, d, p[:, k]) for k in range(3)], 1), s, d[-1]


def dragon(c):
    r = rng('dragon', 5)
    p, s, total = spaced(dragon_path(), 0.11)
    n, sides = len(p), 14
    k = s / total
    rad = np.interp(k, [0, 0.10, 0.30, 0.55, 0.80, 0.93, 1.0], [0.06, 0.18, 0.33, 0.38, 0.33, 0.25, 0.27])
    tan = Q.unit_rows(np.gradient(p, axis=0))
    # Back away from the mirror's middle, belly towards the rim.
    out = p * [1, 1, 0]
    out = Q.unit_rows(out + np.array([0, 0, 0.55]) * np.linalg.norm(out, axis=1, keepdims=True))
    back = Q.unit_rows(out - tan * (out * tan).sum(1, keepdims=True))
    side = np.cross(tan, back)
    a = np.arange(sides) / sides * TAU
    A, I = np.meshgrid(a, np.arange(n))
    row = s[:, None] / 0.15
    col = A / TAU * 14 + 0.5 * (np.floor(row) % 2)
    fr, fc = row % 1, col % 1 - 0.5
    scale = np.clip(1 - np.sqrt((fc * 1.7) ** 2 + (fr * 0.95) ** 2), 0, 1)       # each scale lifts at its free end
    belly = smooth(0.55, 0.85, -np.cos(A))
    plate = 0.5 + 0.5 * np.cos(s[:, None] / 0.17 * TAU)
    h = (1 - belly) * scale * 0.045 + belly * plate * 0.028
    rr = rad[:, None] * (1 + 0.10 * np.cos(A)) + h * np.minimum(1, rad[:, None] / 0.2)
    v = p[:, None] + (back[:, None] * np.cos(A)[..., None] + side[:, None] * np.sin(A)[..., None] * 0.92) * rr[..., None]
    i = np.arange(n * sides).reshape(n, sides)
    j = np.roll(i, -1, 1)
    q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
    if np.dot(np.cross(v[0, 1] - v[0, 0], v[1, 0] - v[0, 0]), v[0, 0] - p[0]) < 0:
        q = q[:, ::-1]
    g = Geo().add(v.reshape(-1, 3), q, None, 'bronze')
    # Fins along the back.
    for m in range(4, n - 3, 2):
        hh = np.interp(k[m], [0, 0.15, 0.5, 0.9, 1], [0.08, 0.20, 0.26, 0.24, 0.12]) * r.uniform(0.8, 1.15)
        o = p[m] + back[m] * rad[m] * 1.02
        t = tan[m]
        w = side[m] * 0.022
        b0, b1, tip = o - t * 0.10, o + t * 0.10, o + back[m] * hh - t * 0.14
        v = np.array([b0 - w, b0 + w, b1 + w, b1 - w, tip])
        tr = np.array([[0, 3, 4], [1, 0, 4], [2, 1, 4], [3, 2, 4]])
        nn = np.cross(v[3] - v[0], v[4] - v[0])
        g.add(v, None, tr if nn @ -side[m] > 0 else tr[:, ::-1], 'bronze', tint=1.1)
    # Legs with four claws that hold the rim.
    for at, sgn, reach in ((0.40, 1, 0.62), (0.47, -1, 0.55), (0.76, 1, 0.60), (0.83, -1, 0.5)):
        m = int(at * (n - 1))
        o = p[m] + side[m] * sgn * rad[m] * 0.6 - back[m] * rad[m] * 0.2
        inward = -unit(p[m] * [1, 1, 0])
        knee = o + inward * 0.10 + side[m] * sgn * 0.36 + tan[m] * -0.22
        foot = p[m] + inward * reach + np.array([0, 0, 0.42 * sgn]) + tan[m] * 0.10
        foot[2] = 0.26 if sgn > 0 else -0.36
        v, q, t, uq, ut = K.tube([o, (o + knee) / 2 + back[m] * 0.05, knee, (knee + foot) / 2, foot], [0.18, 0.165, 0.11, 0.09, 0.10], 7)
        g.add(v, q, t, 'bronze')
        for f in (-0.5, 0, 0.5, None):
            d = unit(inward + tan[m] * f * 1.5) if f is not None else unit(-inward + tan[m] * 0.6)
            dn = np.array([0, 0, -1.0 if sgn > 0 else 1.0])
            v, q, t, uq, ut = K.tube([foot, foot + d * 0.13 - dn * 0.05, foot + d * 0.25 - dn * 0.01, foot + d * 0.32 + dn * 0.09], [0.06, 0.058, 0.042, 0.006], 5)
            g.add(v, q, t, 'bronze', tint=1.1)
        for z in range(3):  # flames at the elbow
            d = unit(back[m] * 0.8 + side[m] * sgn * 0.6 + tan[m] * (-0.6 - 0.3 * z))
            v, q, t, uq, ut = K.tube([knee, knee + d * 0.18, knee + d * 0.36 - tan[m] * 0.08, knee + d * 0.52 - tan[m] * 0.22], [0.05, 0.055, 0.035, 0.004], 5, squash=(1, 0.5))
            g.add(v, q, t, 'bronze')
    hd = head()
    hm = frame(p[-1] - tan[-1] * 0.05, *head_axes(tan[-1], back[-1]))
    g.merge(hd, hm @ S(1.75))
    me = g.mesh('mirror.dragon')
    K.put(me, 'mirror.dragon_right', c, DISC, lit=True)
    K.put(me, 'mirror.dragon_left', c, DISC @ S(-1, 1, 1), lit=True)
    for name, sx in (('dragon_right', 1), ('dragon_left', -1)):
        K.empty(name, DISC @ T(sx * (RIM + 0.35), 0, 0), c)
    print('dragon', g.tris())


def head_axes(tan, back):
    """The head looks along the neck's end, turned down a little towards the pearl and the viewer."""
    x = unit(tan * 0.45 + np.array([-0.62, 0.05, 0.62]))
    z = unit(np.array([0, 1, 0.15]) - x * np.dot([0, 1, 0.15], x))
    return x, np.cross(z, x), z


def head():
    """A dragon's head looking along +x, crown +z: solid lumps melted together, then horns, mane and whiskers."""
    bits = Geo()

    def ball(at, size, turn=0.0):
        a = np.linspace(-math.pi / 2, math.pi / 2, 9)
        v, q, _, _, _ = K.lathe([(max(1e-3, math.cos(t)), math.sin(t)) for t in a], 14)
        bits.add(K.move(v * size, T(*at) @ R('Y', turn)), q, None, 'bronze')
    ball((0.02, 0, 0.02), (0.27, 0.23, 0.24))
    ball((0.20, 0, 0.06), (0.24, 0.19, 0.17), 8)
    ball((0.42, 0, 0.05), (0.26, 0.145, 0.10), 6)         # muzzle
    ball((0.62, 0, 0.09), (0.10, 0.135, 0.085))            # nose
    for s in (-1, 1):
        ball((0.66, s * 0.075, 0.13), (0.055, 0.05, 0.05))
        ball((0.23, s * 0.155, 0.19), (0.13, 0.055, 0.06), 14)      # brow
        ball((0.10, s * 0.20, -0.04), (0.15, 0.07, 0.12))           # cheek
        ball((0.42, s * 0.115, 0.0), (0.20, 0.03, 0.035), 5)        # lip
    ball((0.30, 0, -0.20), (0.27, 0.115, 0.055), 20)       # lower jaw, open
    ball((0.50, 0, -0.27), (0.09, 0.085, 0.05), 20)
    ball((0.05, 0, -0.14), (0.17, 0.15, 0.12))
    ob = bpy.data.objects.new('head_raw', bits.mesh('head_raw'))
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('melt', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.022
    s = ob.modifiers.new('soft', 'SMOOTH')
    s.factor, s.iterations = 0.5, 3
    d = ob.modifiers.new('less', 'DECIMATE')
    d.ratio = 0.16
    bpy.context.view_layer.update()
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    me.calc_loop_triangles()
    v = np.array([x.co for x in me.vertices])
    t = np.array([x.vertices for x in me.loop_triangles])
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    v = v + K.vnoise(v * 9, 3) * 0.006
    g = Geo().add(v, None, t, 'bronze')

    def horn(pts, rad, sides=6, tint=1.0, sq=None):
        v, q, t, uq, ut = K.tube(pts, rad, sides, squash=sq)
        g.add(v, q, t, 'bronze', tint=tint)
    for s in (-1, 1):
        horn([(0.02, s * 0.11, 0.19), (-0.12, s * 0.16, 0.36), (-0.32, s * 0.20, 0.50), (-0.52, s * 0.19, 0.70), (-0.60, s * 0.15, 0.90)], [0.055, 0.052, 0.042, 0.028, 0.006], tint=1.2)
        horn([(-0.26, s * 0.19, 0.46), (-0.30, s * 0.27, 0.62), (-0.26, s * 0.31, 0.76)], [0.034, 0.024, 0.005], 5, 1.2)
        horn([(-0.06, s * 0.21, 0.10), (-0.18, s * 0.33, 0.15), (-0.33, s * 0.37, 0.13)], [0.05, 0.06, 0.006], 7, sq=(1, 0.45))
        for k in range(6):  # mane
            z = 0.16 - 0.075 * k
            horn([(-0.08, s * (0.16 + 0.01 * k), z), (-0.28, s * (0.25 + 0.02 * k), z + 0.03), (-0.50, s * (0.27 + 0.03 * k), z - 0.03), (-0.68 - 0.04 * (k % 3), s * (0.22 + 0.05 * k), z + 0.06)], [0.045, 0.05, 0.032, 0.004], 5, sq=(1, 0.55))
        horn([(0.60, s * 0.11, 0.06), (0.74, s * 0.24, 0.02), (0.78, s * 0.42, 0.10), (0.66, s * 0.58, 0.20), (0.56, s * 0.66, 0.16)], [0.022, 0.019, 0.015, 0.010, 0.003], 6, 1.2)
        v, q, _, _, _ = K.lathe([(0.0, -0.034), (0.03, -0.016), (0.034, 0.0), (0.03, 0.016), (0.0, 0.034)], 9)
        g.add(v + [0.30, s * 0.150, 0.125], q, None, 'gilt', tint=1.4)
        for k in range(4):  # teeth
            x = 0.34 + 0.085 * k
            horn([(x, s * 0.098, -0.02), (x + 0.012, s * 0.095, -0.10 if k == 3 else -0.075)], [0.018, 0.003], 5, 1.5)
            horn([(x - 0.02, s * 0.082, -0.20 - 0.028 * k), (x, s * 0.08, -0.13 - 0.026 * k)], [0.016, 0.003], 5, 1.5)
    horn([(0.10, 0, -0.10), (0.34, 0, -0.13), (0.52, 0, -0.17), (0.66, 0, -0.12)], [0.05, 0.05, 0.035, 0.004], 7, 1.1, (1, 0.35))
    for k in range(3):  # beard
        horn([(0.44 - 0.1 * k, 0, -0.30 + 0.03 * k), (0.40 - 0.12 * k, 0.03 * (k - 1), -0.44), (0.28 - 0.12 * k, 0.05 * (k - 1), -0.56)], [0.035, 0.03, 0.004], 6)
    return g


def crest(c):
    """The burning pearl over the mirror, between the two heads."""
    g = Geo()
    a = np.linspace(-math.pi / 2, math.pi / 2, 9)
    v, q, _, _, _ = K.lathe([(max(1e-3, 0.27 * math.cos(t)), 0.27 * math.sin(t)) for t in a], 18)
    y0 = RIM + 0.52
    g.add(v + [0, y0, 0.1], q, None, 'gilt', tint=1.1)
    r = rng('crest', 1)
    for k in range(9):
        t = (k - 4) / 4
        ang = math.pi / 2 - t * 1.35
        d = np.array([math.cos(ang), math.sin(ang), 0])
        o = np.array([0, y0 - 0.05, 0.04]) + d * 0.24
        l = 0.62 * (1 - 0.45 * abs(t)) * r.uniform(0.9, 1.1)
        w = np.array([-d[1], d[0], 0])
        p = [o, o + d * l * 0.35 + w * 0.05, o + d * l * 0.7 - w * 0.05, o + d * l + np.array([0, 0.10, 0]) + w * 0.03]
        v, q, tt, uq, ut = K.tube(p, [0.09, 0.10, 0.055, 0.005], 7, squash=(1, 0.5))
        g.add(v, q, tt, 'gilt')
    # The stem it stands on.
    v, q, _, _, _ = K.lathe([(0.0, -0.12), (0.34, -0.10), (0.30, 0.0), (0.16, 0.08), (0.20, 0.16), (0.27, 0.22), (0.10, 0.26)], 14)
    g.add(K.move(v, T(0, RIM + 0.03, 0.02) @ R('X', -90)), q, None, 'bronze')
    K.put(g.mesh('mirror.crest'), 'mirror.crest', c, DISC, lit=True)


# ---------------------------------------------------------------- censer
def censer(c):
    """A tall old censer: a stone foot, a round cauldron on three legs, and a little bronze house of two roofs."""
    r = rng('censer', 7)
    at = P(-100.6, 71.5, -204.5)
    g, st = Geo(), Geo()

    def turned(prof, sides=28, fn=None, mat='bronze', tint=1.0):
        v, q, _, _, _ = K.lathe(prof, sides, fn=fn)
        g.add(v + K.vnoise(v * 2.2, 6) * 0.008, q, None, mat, tint=tint)
    v, q, _, _, _ = K.lathe([(0.86, -0.05), (0.88, 0.10), (0.80, 0.14), (0.70, 0.20), (0.74, 0.30), (0.70, 0.36), (0.0, 0.365)], 8, start=math.pi / 8)
    st.add(K.wear(v, (1.6, 1.6, 0.4), r, 0.012, 2, 0.08, 4), q, None, 'carved')
    K.put(st.mesh('censer.foot'), 'censer.foot', c, T(*at) @ R('Z', TURN), lit=True)
    # Legs with a beast's knee.
    for k in range(3):
        a = -math.pi / 2 + k * TAU / 3
        d = np.array([math.cos(a), math.sin(a), 0])
        p = [d * 0.46 + UP * 1.02, d * 0.66 + UP * 0.90, d * 0.62 + UP * 0.68, d * 0.55 + UP * 0.50, d * 0.60 + UP * 0.40, d * 0.66 + UP * 0.36]
        v, q, t, _, _ = K.tube(p, [0.13, 0.17, 0.115, 0.085, 0.10, 0.12], 10)
        g.add(v, q, t, 'bronze')
        for s in (-1, 0, 1):
            b = d * 0.74 + np.array([-d[1], d[0], 0]) * 0.10 * s + UP * 0.92
            v, q, t, _, _ = K.tube([b, b + d * 0.05 + UP * 0.05, b + d * 0.02 + UP * 0.13], [0.045, 0.04, 0.01], 6)
            g.add(v, q, t, 'bronze', tint=1.2)
    turned([(0.02, 0.72), (0.38, 0.76), (0.62, 0.90), (0.72, 1.08), (0.74, 1.12), (0.745, 1.16), (0.72, 1.19), (0.70, 1.32), (0.78, 1.40), (0.80, 1.45), (0.76, 1.48), (0.62, 1.47), (0.58, 1.38), (0.0, 1.36)])
    turned([(0.733, 1.20), (0.75, 1.215), (0.75, 1.30), (0.733, 1.315)], 48, lambda a, i: 1 + 0.02 * math.cos(a * 24))
    for s in (-1, 1):  # upright ears
        p = [[s * 0.70, 0, 1.44], [s * 0.86, 0, 1.55], [s * 0.94, 0, 1.78], [s * 0.88, 0, 1.96], [s * 0.76, 0, 1.96]]
        for y in (-0.10, 0.10):
            v, q, t, _, _ = K.tube(np.array(p) + [0, y, 0], [0.05, 0.05, 0.045, 0.045, 0.04], 8)
            g.add(v, q, t, 'bronze')
        v, q, t, _, _ = K.tube([[s * 0.88, -0.14, 1.96], [s * 0.88, 0.14, 1.96]], 0.055, 8)
        g.add(v, q, t, 'bronze')

    def house(z, rad, high, over, lift, rise):
        """Six posts, a lattice, and a six-sided roof with raised corners."""
        for k in range(6):
            a = k * TAU / 6
            d = np.array([math.cos(a), math.sin(a), 0])
            v, q, t, _, _ = K.tube([d * rad + UP * z, d * rad * 0.97 + UP * (z + high)], 0.042, 8)
            g.add(v, q, t, 'bronze')
            e = np.array([math.cos(a + TAU / 6), math.sin(a + TAU / 6), 0])
            for h in (0.03, 0.26, 0.93):
                v, q, t, _, _ = K.tube([d * rad + UP * (z + high * h), e * rad + UP * (z + high * h)], 0.026, 5, False)
                g.add(v, q, t, 'bronze')
            for f in (0.3, 0.5, 0.7):
                m = d * (1 - f) + e * f
                v, q, t, _, _ = K.tube([m * rad + UP * z, m * rad + UP * (z + high * 0.26)], 0.018, 5, False)
                g.add(v, q, t, 'bronze')
        zr = z + high
        n = 8
        a = np.arange(6 * n) / (6 * n) * TAU
        w = (a % (TAU / 6)) - TAU / 12
        flat = math.cos(math.pi / 6) / np.cos(w)
        corner = np.clip((flat - math.cos(math.pi / 6)) / (1 - math.cos(math.pi / 6)), 0, 1)
        rings = []
        for k, dz, l in ((rad * 0.9, -0.03, 0), (over * 0.97, -0.05, 1), (over, -0.005, 1), (over * 0.80, rise * 0.22, 0.45), (over * 0.55, rise * 0.48, 0.12), (over * 0.30, rise * 0.82, 0), (over * 0.22, rise, 0)):
            rib = 1 + 0.012 * np.cos(a * 48) * (k < over)
            rings.append(np.stack([np.cos(a) * flat * k * rib, np.sin(a) * flat * k * rib, zr + dz + lift * l * corner ** 2.2], 1))
        v = np.concatenate(rings)
        i = np.arange(len(v)).reshape(-1, 6 * n)
        j = np.roll(i, -1, 1)
        g.add(v, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4), None, 'bronze', tint=0.9)
        for k in range(6):  # ridges with a curl, and a wind bell
            b = k * TAU / 6
            d = np.array([math.cos(b), math.sin(b), 0])
            p = [d * over * 0.24 + UP * (zr + rise + 0.01), d * over * 0.56 + UP * (zr + rise * 0.5 + 0.02 + lift * 0.12), d * over * 0.82 + UP * (zr + rise * 0.22 + 0.02 + lift * 0.45), d * over * 1.02 + UP * (zr + 0.02 + lift), d * over * 1.12 + UP * (zr + 0.10 + lift)]
            v, q, t, _, _ = K.tube(p, [0.035, 0.035, 0.035, 0.032, 0.008], 6)
            g.add(v, q, t, 'bronze')
            if r.random() < 0.85:
                q0 = d * over * 1.0 + UP * (zr + lift - 0.03)
                v, q, _, _, _ = K.lathe([(0.05, -0.17), (0.042, -0.13), (0.036, -0.07), (0.012, -0.04), (0.008, 0.02)], 8)
                g.add(v + q0, q, None, 'bronze', tint=1.2)
        return zr + rise
    z = house(1.46, 0.56, 0.62, 1.02, 0.20, 0.36)
    turned([(0.30, z - 0.06), (0.30, z + 0.03), (0.42, z + 0.06), (0.42, z + 0.10), (0.30, z + 0.12)], 24)
    z = house(z + 0.10, 0.34, 0.36, 0.70, 0.16, 0.30)
    turned([(0.16, z - 0.05), (0.15, z + 0.02), (0.20, z + 0.06), (0.17, z + 0.10), (0.09, z + 0.13), (0.15, z + 0.21), (0.155, z + 0.27), (0.08, z + 0.36), (0.055, z + 0.39), (0.075, z + 0.44), (0.0, z + 0.56)], 18)
    v, q, t, _, _ = K.rbox((0.62, 0.62, 0.06), 0.02, 0)
    g.add(v + [0, 0, 1.42], q, t, 'ember')
    print('censer top', at[2] + z + 0.56)
    m = T(*at) @ R('Z', TURN + 30) @ R('X', 0.9) @ R('Y', -0.7)
    K.put(g.mesh('censer'), 'censer', c, m, lit=True)
    K.empty('censer_smoke', m @ T(0, 0, 2.3), c)
    return (m @ np.array([0, 0, 1.75, 1]))[:3]


def build(c, bank, bed, g, shared):
    altar(bank, bed, g, c, shared)
    plinth(c)
    cradle(c)
    disc(c)
    dragon(c)
    crest(c)
    return censer(c)


def facts():
    """Where the face is, for whoever draws its reflection."""
    o, n = DISC[:3, 3] + DISC[:3, 2] * 0.0, DISC[:3, 2]
    page = lambda v: [round(float(x), 4) for x in (v[0], v[2], -v[1])]
    return {'centre': page(o), 'normal': page(n), 'radius': FACE, 'dome': 0.070}
