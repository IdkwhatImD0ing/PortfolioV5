"""Paper, bamboo and wooden slips with orders on them, pinned up or strung on a line. Origin at the pin; faces -y.

The page moves a cloth point by masks.a times its height over the mesh's own origin, so the meshes are lifted by LIFT and
placed that much lower: the wind then takes the loose end a hand's breadth along.
"""
import math

import numpy as np

from kit import Part, box, join, quads, sweep, tube

LIFT = 7.0


def _written(w, h, r, mat='lacquer_black', cols=None, y=-0.006, top=0.12, bottom=0.10):
    """Columns of brush writing: short dark strokes, a red seal at the foot."""
    out = []
    n = cols or max(1, int(w / 0.055))
    cw = w * 0.72 / n
    for i in range(n):
        x = w * 0.36 - (i + 0.5) * cw
        z = -h * top
        end = -h * (1 - bottom) if i < n - 1 else -h * r.uniform(0.35, 0.8)
        while z > end:
            L = r.uniform(0.022, 0.05)
            ww = cw * r.uniform(0.34, 0.62)
            V = [(x - ww / 2, y, z - L), (x + ww / 2, y, z - L), (x + ww / 2, y, z), (x - ww / 2, y, z)]
            out.append((V, mat))
            z -= L + r.uniform(0.008, 0.02)
    if r.random() < 0.7:
        s = min(0.05, w * 0.3)
        x, z = -w * r.uniform(0.1, 0.3), -h * r.uniform(0.80, 0.90)
        out.append(([(x - s / 2, y, z - s), (x + s / 2, y, z - s), (x + s / 2, y, z), (x - s / 2, y, z)], 'cloth_red'))
    return out


def sheet(w, h, r, curl=0.05, hold='top', ink=True, tone=None, rows=5):
    """A sheet of old paper held by its upper edge, its foot free and curling."""
    X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, 3), np.linspace(0, -h, rows + 1), indexing='ij')
    t = -Z / h
    a, b = r.uniform(-1, 1), r.uniform(-1, 1)

    def bend(x, z):
        t = -z / h
        out = -(0.012 + curl * t ** 1.8 * (1 + 0.6 * a * x / w) + 0.35 * curl * np.sin(t * 4 + b * 3) * t + 0.5 * curl * (2 * x / w) ** 2 * t * b)
        return out
    P = [Part(np.stack([X, bend(X, Z), Z], -1).reshape(-1, 3), quads(np.arange(X.size).reshape(X.shape)), None, 'old_paper')]
    p = P[0]
    if hold == 'torn':
        k = p.v[:, 2] < -h * 0.98
        p.v[k, 2] += r.uniform(0, 0.12 * h, k.sum())
    p.uv = p.v[p.f][..., [0, 2]]
    old = r.uniform(0, 1)
    c = np.array([1.35, 1.32, 1.22]) * (1 - 0.45 * old) * (1 + np.array([0.06, 0, -0.12]) * r.normal(0, 0.8)) if tone is None else np.asarray(tone)
    p.c = np.clip(np.tile(c, (len(p.v), 1)) * (1 - 0.16 * (np.abs(p.v[:, :1]) / w * 2) ** 3) * (1 - 0.14 * (-p.v[:, 2:3] / h) ** 4), 0.1, 2)
    p.m[:, 2] = 0.85
    p.m[:, 3] = np.clip(-p.v[:, 2] / h, 0, 1) ** 1.3 * 0.9
    if ink:
        for V, m in _written(w, h, r):
            V = np.array(V)
            q = Part(np.c_[V[:, 0], bend(V[:, 0], V[:, 2]) - 0.004, V[:, 2]], [[0, 1, 2, 3]], None, m)
            q.m[:, 3] = np.clip(-V[:, 2] / h, 0, 1) ** 1.3 * 0.9
            P.append(q)
    return join(P)


def bamboo(n, h, r, w=0.034):
    """A little book of bamboo slips on two cords, hung by its top cord."""
    P = []
    W = n * w
    for i in range(n):
        x = (i - (n - 1) / 2) * w
        hh = h * (1 + r.normal(0, 0.012))
        y = -0.015 - 0.02 * math.sin(i * 0.8 + r.uniform(0, 0.4))
        b = box((w * 0.90, 0.010, hh), 0.0, mat='bamboo').move(x, y, -hh / 2 + r.normal(0, 0.004))
        b.f, b.uv, b.mat = b.f[:6], b.uv[:6], b.mat[:6]
        b.dye(np.clip(r.normal(0.95, 0.13), 0.6, 1.3) * np.array([1.0, 0.97, 0.88]))
        P.append(b)
        z = -h * 0.12
        while z > -h * r.uniform(0.6, 0.9):
            L = r.uniform(0.02, 0.045)
            P.append(Part([(x - w * 0.22, y - 0.008, z - L), (x + w * 0.22, y - 0.008, z - L), (x + w * 0.22, y - 0.008, z), (x - w * 0.22, y - 0.008, z)], [[0, 1, 2, 3]], None, 'lacquer_black'))
            z -= L + r.uniform(0.008, 0.02)
    for z in (-h * 0.09, -h * 0.90):
        q = box((W * 1.02, 0.034, 0.012), 0.0, mat='cloth_red').move(0, -0.018, z)
        q.f, q.uv, q.mat = q.f[:6], q.uv[:6], q.mat[:6]
        P.append(q)
    p = join(P)
    p.m[:, 3] = np.clip(-p.v[:, 2] / h, 0, 1) * 0.35
    return p


def tablet(w, h, r):
    """A wooden order tablet on a red cord with a tassel."""
    pts = [(-w / 2, 0), (-w / 2, h * 0.86), (-w * 0.28, h), (w * 0.28, h), (w / 2, h * 0.86), (w / 2, 0)]
    from kit import extrude
    b = extrude(pts, 0.03, 0.006, 'timber_dark', grain=1).rot('X', 90).move(0, -0.03, -h - 0.10)
    P = [b]
    for V, m in _written(w, h, r, 'gold_leaf', cols=1, y=-0.052):
        P.append(Part(np.array(V) - [0, 0, 0.10], [[0, 1, 2, 3]], None, m))
    P.append(tube([(-0.02, -0.02, -0.11), (0, -0.01, 0), (0.02, -0.02, -0.11)], 0.006, 4, caps=False, mat='cloth_red'))
    t = Part([(-0.018, -0.03, -h - 0.10), (0.018, -0.03, -h - 0.10), (0.03, -0.04, -h - 0.36), (-0.03, -0.04, -h - 0.36)], [[3, 2, 1, 0]], None, 'cloth_red')
    P.append(t)
    p = join(P)
    p.m[:, 3] = np.clip(-p.v[:, 2] / (h + 0.3), 0, 1) * 0.5
    return p


def ribbon(L, r, w=0.07, mat='cloth_red'):
    """A long prayer ribbon, twisting."""
    t = np.linspace(0, 1, 9)
    a = 0.9 * np.sin(t * 5 + r.uniform(0, 6)) * t
    x = 0.05 * np.sin(t * 6 + r.uniform(0, 6)) * t
    y = -0.01 - 0.10 * L * t ** 1.6
    V = np.stack([np.stack([x + s * w / 2 * np.cos(a), y + s * w / 2 * np.sin(a), -L * t], 1) for s in (-1, 1)])
    p = Part(V.reshape(-1, 3), quads(np.arange(18).reshape(2, 9)), None, mat)
    p.uv = np.stack([np.repeat([0.0, w], 9), np.tile(t * L, 2)], 1)[p.f]
    p.m[:, 3] = np.tile(t ** 1.2, 2)
    p.m[:, 2] = 0.8
    p.dye(r.uniform(0.7, 1.15))
    return p


def lifted(p):
    return p.move(0, 0, LIFT)
