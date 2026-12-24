"""What every part of the cave abode shares: its place in the world, the kits of the first stretch, lamps, shared stones.

The abode's own plan: x right, y towards the cliff, z up, the ground at z = 0 (page height 250). at() takes it into the
world. Two kits are at hand: G is gate/kit.py (Part), K is terrace/kit.py (Geo), with the pieces built on each.
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
OUT = os.path.join(STAGE, 'out', 'abode')


def _kit(folder, names):
    """The modules of one folder; both folders call their kit "kit"."""
    sys.path[:0] = [os.path.join(STAGE, folder)]
    got = [__import__(n) for n in names]
    sys.path.pop(0)
    for n in names:
        sys.modules.pop(n, None)
    return got


G, TI, CA, PR = _kit('gate', ['kit', 'timber', 'carving', 'props'])
K, Q = _kit('terrace', ['kit', 'parts'])
sys.modules['kit'] = G   # the gate's pieces ask for it while they work
from_part = G.Part
T, R, S = G.T, G.R, G.S
AT, YAW = (185.0, 250.0, -1335.0), -40.6
O = T(AT[0], -AT[2], AT[1]) @ R('Z', YAW)
FONT = os.path.join(STAGE, 'in', 'abode', 'simkai.ttf')

LAMPS = []

# The rock person's ground (heights.mjs): "low" is the garden, "top" the highest of everything.
_G = json.load(open(os.path.join(STAGE, 'in', 'abode', 'ground.json')))
_H = {k: np.fromfile(os.path.join(STAGE, 'in', 'abode', k + '.f32'), np.float32).reshape(_G['nx'], _G['nz']) for k in ('low', 'top')}


def ground(x, y, layer='low'):
    """Height of the rock or soil under a point of the plan, in metres over the garden. Nothing there: very low."""
    p = O @ np.stack([np.asarray(x, float).ravel(), np.asarray(y, float).ravel(), np.zeros(np.size(x)), np.ones(np.size(x))])
    i, j = (p[0] - _G['x0']) / _G['step'], (-p[1] - _G['z0']) / _G['step']
    a, b = np.clip(np.floor(i).astype(int), 0, _G['nx'] - 2), np.clip(np.floor(j).astype(int), 0, _G['nz'] - 2)
    u, v = i - a, j - b
    h = _H[layer]
    q = h[a, b] * (1 - u) * (1 - v) + h[a + 1, b] * u * (1 - v) + h[a, b + 1] * (1 - u) * v + h[a + 1, b + 1] * u * v - AT[1]
    return q.reshape(np.shape(x)) if np.ndim(x) else float(q[0])


def rng(*k):
    return np.random.default_rng([sum(ord(c) * (i + 3) ** 2 for i, c in enumerate(x)) if isinstance(x, str) else int(abs(x) * 1000) for x in k])


def lamp(x, y, z, power=1.0, reach=9.0, size=0.25, flicker=0.05, m=None, color=(150, 68, 24)):
    """A light in the abode's plan, or in the frame m (a world matrix). power 1 = a big silk lantern of the gate."""
    p = (O if m is None else m) @ np.array([x, y, z, 1.0])
    LAMPS.append({'position': [round(float(v), 3) for v in (p[0], p[2], -p[1])], 'color': [round(c * power, 1) for c in color], 'reach': reach, 'size': size, 'flicker': flicker})


def put(part, name, m=None, col='cave', **kw):
    """A Part, a Geo or a finished mesh, placed in the abode's plan."""
    if isinstance(part, K.Geo):
        part = part.mesh(name)
    return G.put(part, name, col, O @ (np.eye(4) if m is None else m), **kw)


def solid(geo, name='x'):
    """A Geo of the terrace's kit as a Part of the gate's."""
    me = geo.mesh('tmp.' + name)
    p = G.from_mesh(me)
    t = me.color_attributes.get('tint')
    if t is not None:
        f = np.empty(len(t.data) * 4)
        t.data.foreach_get('color', f)
        p.c = f.reshape(-1, 4)[:, :3] * 2
    import bpy
    bpy.data.meshes.remove(me)
    return p


class Stones:
    """A few blocks of one kind, each placed many times at about its own size."""

    def __init__(self, name, size, n, mat, seed=0, **kw):
        self.size = np.asarray(size, float)
        self.name = name
        self.me = []
        for k in range(n):
            p = G.stone(size, seed + k * 7 + 1, mat=mat, **kw)
            p.grow(0.15 + 0.7 * G.fbm(p.v * 1.1 + seed + k * 9.1, 3, seed + k))
            self.me.append(G.to_mesh(p, f'{name}{k}'))

    def put(self, m, size, r, col, tint=None, wet=None):
        s = np.asarray(size, float) / self.size
        k = int(r.integers(len(self.me)))
        t = tone(r) if tint is None else tint
        return put(self.me[k], self.name, np.asarray(m) @ S(*s), col, tint=tuple(float(v) for v in t))


def tone(r, spread=0.13, warm=0.05, base=1.0):
    k = 1 + r.normal(0, spread)
    w = r.normal(0, warm)
    return np.clip(np.array([k * (1 + w), k, k * (1 - w)]) * base, 0.35, 1.7)


def boulder(seed, size, flat=0.62, res=9, rough=0.22, mat='boulder', wet=0.0):
    p = solid(Q.boulder(seed, size, flat, res, rough), 'b')
    p.paint(mat)
    p.grow(0.2 + 0.7 * G.fbm(p.v * 0.9 + seed, 3, seed))
    p.m[:, 3] = wet
    return p


def log(a, b, r0, r1=None, sides=9, mat='timber_dark', seed=0, bend=0.02, n=5):
    """A trunk or a pole, not quite straight."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)
    g = np.random.default_rng(abs(int(seed * 10)))
    L = np.linalg.norm(b - a)
    d = g.normal(0, 1, 3) * bend * L
    P = a + (b - a) * t[:, None] + np.sin(t * math.pi)[:, None] * d
    p = G.tube(P, np.linspace(r0, r1 or r0 * 0.88, n), sides, mat=mat)
    p.bare(G.fbm(p.v * 1.1 + seed, 3, seed) > 0.25)
    return p


def bar(a, b, w, h, mat='timber_dark', seed=0, up=(0, 0, 1), bevel=0.012, over=0.0, bow=0.0):
    """A squared beam from a to b, w across and h high."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a) + 2 * over
    p = G.box((L, w, h), bevel, seg=(max(1, int(L / 1.3)), 1, 1), grain=0, mat=mat)
    p.v[:, 2] -= bow * (1 - (2 * p.v[:, 0] / L) ** 2)
    p.uv = p.uv + np.random.default_rng(abs(int(seed * 10))).random(2) * 3
    p.bare(G.fbm(p.v * 1.2 + seed * 3.7, 3, seed) > 0.27)
    m = K.along((a + b) / 2, (a + b) / 2 + (b - a), up)
    return p.xf(m)


def ring_masonry(r):
    return None


def drape(p, w, h, n=8, amp=0.03, seed=0):
    return p
