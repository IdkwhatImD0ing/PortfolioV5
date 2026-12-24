"""Building blocks for the Cloud Bridge and the Heart-Mirror Terrace: worn stone, timber, tiles, ropes and chains as
plain arrays, turned into Blender meshes at the end. Everything is seeded, so a run gives the same scene again.

Blender coordinates (z up). P() turns a page position (y up, flight towards -z) into them.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, STAGE]
NAMES = json.load(open(os.path.join(STAGE, 'materials.json')))
TAU = math.tau
# Where things stand, from the page's layout.ts by way of heights.mjs, in page coordinates.
SITE = json.load(open(os.path.join(STAGE, 'in', 'terrace', 'site.json')))
SPRAYS = json.load(open(os.path.join(STAGE, 'in', 'terrace', 'sprays.json')))
# Material names used in place of others while a part is being built, so shared pieces can come in another finish.
SWAP = {}


def P(x, y, z):
    return np.array([x, -z, y], float)


COURT_END, NEEDLE, TERRACE_END = (P(*p) for p in SITE['BRIDGE'])


def rng(*key):
    return np.random.default_rng([abs(hash(k)) % (1 << 31) if not isinstance(k, str) else sum(ord(c) * (i + 7) ** 3 for i, c in enumerate(k)) % (1 << 31) for k in key])


# ---------------------------------------------------------------- noise
def _hash(x, y, z, s):
    h = (x.astype(np.uint32) * np.uint32(374761393)) ^ (y.astype(np.uint32) * np.uint32(668265263)) ^ (z.astype(np.uint32) * np.uint32(2246822519)) ^ np.uint32((s * 3266489917) & 0xffffffff)
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = (h ^ (h >> np.uint32(15))) * np.uint32(2246822519)
    return (h ^ (h >> np.uint32(16))).astype(np.float64) / 4294967295.0


def noise(p, seed=0):
    """Value noise, -1..1, for points (n, 3)."""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out * 2 - 1


def fbm(p, seed=0, octaves=4, gain=0.5):
    p = np.asarray(p, float)
    a, t, s = 1.0, 0.0, 0.0
    for o in range(octaves):
        t = t + a * noise(p * 2.03 ** o + o * 17.3, seed + o)
        s += a
        a *= gain
    return t / s


def vnoise(p, seed=0, octaves=1):
    return np.stack([fbm(p, seed + k * 101, octaves) for k in range(3)], 1)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- geometry store
class Geo:
    """Vertices, quads and triangles with a material each; uv per corner in metres; tint per vertex, and growth (blue)
    and wetness or sway (alpha) that the mask bake keeps."""

    def __init__(self):
        self.v, self.t, self.q, self.r, self.mq, self.mr, self.uq, self.ur, self.g = [], [], [], [], [], [], [], [], []
        self.n = 0

    def add(self, v, quads=None, tris=None, mat='carved', uvq=None, uvt=None, tint=1.0, grow=0.0, soak=0.0):
        v = np.asarray(v, float).reshape(-1, 3)
        m = NAMES.index(SWAP.get(mat, mat))
        self.v.append(v)
        self.g.append(np.stack([np.broadcast_to(np.asarray(k, float), (len(v),)) for k in (grow, soak)], 1))
        t = np.asarray(tint, float)
        self.t.append(np.broadcast_to(t if t.ndim else np.full(3, float(t)), v.shape).copy())
        if quads is not None and len(quads):
            quads = np.asarray(quads, np.int64).reshape(-1, 4)
            self.q.append(quads + self.n)
            self.mq.append(np.full(len(quads), m, np.int32))
            self.uq.append(np.zeros((len(quads), 4, 2)) if uvq is None else np.asarray(uvq, float).reshape(-1, 4, 2))
        if tris is not None and len(tris):
            tris = np.asarray(tris, np.int64).reshape(-1, 3)
            self.r.append(tris + self.n)
            self.mr.append(np.full(len(tris), m, np.int32))
            self.ur.append(np.zeros((len(tris), 3, 2)) if uvt is None else np.asarray(uvt, float).reshape(-1, 3, 2))
        self.n += len(v)
        return self

    def merge(self, g, fn=None):
        """Takes another store in, its vertices sent through fn (a 4x4 matrix or a function of points)."""
        for v, t, k in zip(g.v, g.t, g.g):
            self.v.append(move(v, fn))
            self.t.append(t.copy())
            self.g.append(k)
        flip = isinstance(fn, (np.ndarray, Matrix)) and np.linalg.det(np.array(fn)[:3, :3]) < 0
        for a, b in ((self.q, g.q), (self.r, g.r)):
            a += [(x[:, ::-1] if flip else x) + self.n for x in b]
        self.mq += g.mq
        self.mr += g.mr
        self.uq += [x[:, ::-1] if flip else x for x in g.uq]
        self.ur += [x[:, ::-1] if flip else x for x in g.ur]
        self.n += g.n
        return self

    def tris(self):
        return sum(len(x) for x in self.q) * 2 + sum(len(x) for x in self.r)

    def mesh(self, name):
        v = np.concatenate(self.v)
        tint = np.concatenate(self.t)
        kept = np.concatenate(self.g)
        q = np.concatenate(self.q) if self.q else np.zeros((0, 4), np.int64)
        r = np.concatenate(self.r) if self.r else np.zeros((0, 3), np.int64)
        used = np.zeros(len(v), bool)
        used[q.ravel()] = True
        used[r.ravel()] = True
        to = np.cumsum(used) - 1
        v, tint, kept, q, r = v[used], tint[used], kept[used], to[q], to[r]
        nq, nr = len(q), len(r)
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(v))
        me.vertices.foreach_set('co', v.astype(np.float32).ravel())
        loops = np.concatenate([q.ravel(), r.ravel()])
        me.loops.add(len(loops))
        me.loops.foreach_set('vertex_index', loops.astype(np.int32))
        me.polygons.add(nq + nr)
        me.polygons.foreach_set('loop_start', np.concatenate([np.arange(nq) * 4, nq * 4 + np.arange(nr) * 3]).astype(np.int32))
        mats = np.concatenate((self.mq or [np.zeros(0, np.int32)]) + (self.mr or [np.zeros(0, np.int32)]))
        used_m = np.unique(mats)
        for m in used_m:
            me.materials.append(material(NAMES[m]))
        me.polygons.foreach_set('material_index', np.searchsorted(used_m, mats).astype(np.int32))
        uv = np.concatenate([np.concatenate(self.uq).reshape(-1, 2) if self.uq else np.zeros((0, 2)), np.concatenate(self.ur).reshape(-1, 2) if self.ur else np.zeros((0, 2))])
        me.uv_layers.new(name='uv').uv.foreach_set('vector', uv.astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', np.ones(nq + nr, bool))
        me.update(calc_edges=True)
        # Big faces win: a flat face stays flat and only its narrow bevel turns.
        nv = np.zeros_like(v)
        if nq:
            nn = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]])
            for k in range(4):
                np.add.at(nv, q[:, k], nn)
        if nr:
            nn = np.cross(v[r[:, 1]] - v[r[:, 0]], v[r[:, 2]] - v[r[:, 0]])
            for k in range(3):
                np.add.at(nv, r[:, k], nn)
        ln = np.linalg.norm(nv, axis=1, keepdims=True)
        nv = np.where(ln > 1e-12, nv / np.maximum(ln, 1e-12), [0, 0, 1])
        me.normals_split_custom_set_from_vertices(nv.astype(np.float32).tolist())
        a = me.color_attributes.new('masks', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([np.tile([1.0, 0.0], (len(v), 1)), kept], 1).astype(np.float32).ravel())
        a = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([np.clip(tint * 0.5, 0, 1), np.ones((len(v), 1))], 1).astype(np.float32).ravel())
        return me


def move(v, fn):
    if fn is None:
        return v.copy()
    if callable(fn) and not isinstance(fn, (np.ndarray, Matrix)):
        return fn(v)
    m = np.array(fn, float)
    return v @ m[:3, :3].T + m[:3, 3]


def T(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = (x, y, z)
    return m


def R(axis, deg):
    return np.array(Matrix.Rotation(math.radians(deg), 4, axis))


def S(x, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.0])


def frame(o, x, y, z):
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o
    return m


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def along(a, b, up=(0, 0, 1)):
    """Frame at a whose x runs to b and whose z is as close to up as it can be."""
    x = unit(np.asarray(b, float) - a)
    y = unit(np.cross(up, x)) if abs(np.dot(unit(up), x)) < 0.999 else unit(np.cross((0, 1, 0), x))
    return frame(a, x, y, np.cross(x, y))


# ---------------------------------------------------------------- shapes
def rbox(size, b=0.015, inset=0.05, seg=(1, 1, 1), drop=(), grain=None):
    """A box with a real bevel and a loop just inside each edge, so wear stays at the edge. drop holds (axis, sign)
    of faces nobody sees. grain is the axis timber runs along (then uvs are made)."""
    L = np.asarray(size, float) / 2
    b = min(b, L.min() * 0.6)
    lines = []
    for a in range(3):
        e = L[a] - b
        i = min(inset, e * 0.5) if inset and seg[a] > 0 else 0
        s = np.linspace(-e + i, e - i, max(1, seg[a]) + 1)
        lines.append(np.concatenate([[-e], s, [e]]) if i else np.linspace(-e, e, max(1, seg[a]) + 1))
    v, quads, tris, uvq, uvt, at, n = [], [], [], [], [], {}, 0

    def uv_of(p, a):
        if grain is None:
            return np.zeros((len(p), 2))
        if a == grain:
            return p[:, [(a + 1) % 3, (a + 2) % 3]]
        o = 3 - a - grain
        return np.stack([p[:, o] + a * 0.37, p[:, grain]], 1)

    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            U, W = np.meshgrid(lines[u], lines[w], indexing='ij')
            p = np.zeros((U.size, 3))
            p[:, a], p[:, u], p[:, w] = s * L[a], U.ravel(), W.ravel()
            idx = np.arange(U.size).reshape(U.shape) + n
            at[a, s] = idx
            v.append(p)
            n += U.size
    v = np.concatenate(v)
    for a in range(3):
        for s in (-1, 1):
            if (a, s) in drop:
                continue
            i = at[a, s]
            q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            if s < 0:
                q = q[:, ::-1]
            quads.append(q)
            uvq.append(uv_of(v[q.ravel()], a).reshape(-1, 4, 2))
    for a in range(3):
        for c in range(a + 1, 3):
            t = 3 - a - c
            for sa in (-1, 1):
                for sc in (-1, 1):
                    if (a, sa) in drop and (c, sc) in drop:
                        continue
                    ia, ic = at[a, sa], at[c, sc]
                    # On face a its grid axes are (a+1, a+2); take the edge at c = sc, running along t.
                    ea = (ia[-1 if sc > 0 else 0, :] if (a + 1) % 3 == c else ia[:, -1 if sc > 0 else 0])
                    ec = (ic[-1 if sa > 0 else 0, :] if (c + 1) % 3 == a else ic[:, -1 if sa > 0 else 0])
                    q = np.stack([ea[:-1], ea[1:], ec[1:], ec[:-1]], -1)
                    nn = np.cross(v[q[0, 2]] - v[q[0, 0]], v[q[0, 3]] - v[q[0, 1]])
                    if nn[a] * sa + nn[c] * sc < 0:
                        q = q[:, ::-1]
                    quads.append(q)
                    uvq.append(uv_of(v[q.ravel()], a if a != grain else c).reshape(-1, 4, 2))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                if sum(k in drop for k in ((0, sx), (1, sy), (2, sz))) >= 2:
                    continue
                e = lambda s: -1 if s > 0 else 0
                t = [at[0, sx][e(sy), e(sz)], at[1, sy][e(sz), e(sx)], at[2, sz][e(sx), e(sy)]]
                nn = np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]])
                if nn[0] * sx + nn[1] * sy + nn[2] * sz < 0:
                    t = t[::-1]
                tris.append(t)
                uvt.append(uv_of(v[t], 0 if grain != 0 else 1))
    return v, np.concatenate(quads), np.array(tris) if tris else None, np.concatenate(uvq), np.concatenate(uvt).reshape(-1, 3, 2) if tris else None


def wear(v, size, r, amount=0.012, chips=0.6, deep=0.05, scale=3.0):
    """Rounds a block unevenly, tilts its faces a hair and knocks pieces off its corners and edges."""
    L = np.asarray(size, float) / 2
    off = r.uniform(-50, 50, 3)
    v = v + vnoise(v * scale + off, int(r.integers(1 << 20))) * amount
    for _ in range(r.poisson(chips)):
        c = r.choice([-1, 1], 3) * L
        k = r.integers(4)
        if k < 3:
            c[k] = r.uniform(-1, 1) * L[k]
        rad = deep * r.uniform(1.2, 3.2)
        d = np.linalg.norm((v - c) * (1 + 0.4 * r.uniform(-1, 1, 3)), axis=1)
        w = np.clip(1 - d / rad, 0, 1)
        v = v - np.sign(c) * (w * deep * r.uniform(0.5, 1.1))[:, None] * (np.abs(c) > L * 0.98)
    return v


def stone(size, r, b=None, inset=0.05, seg=(1, 1, 1), drop=(), amount=None, chips=0.6, deep=0.05):
    m = min(size)
    b = b if b is not None else min(0.03, m * 0.09) * r.uniform(0.7, 1.3)
    v, q, t, uq, ut = rbox(size, b, inset, seg, drop)
    v = wear(v, size, r, amount if amount is not None else min(0.014, m * 0.05), chips, deep)
    return v, q, t


def carve(size, seed, cell=0.17, edge=0.022, chip=0.075, rough=0.011, drop=(), bend=None):
    """A stone with some hundred triangles: edges rounded unevenly, pieces gone from them, faces not quite flat.
    Meant to be shared by many instances. drop names faces (axis, sign) nobody sees; their rim stays so joints
    look deep. bend(v) may reshape it before the fine roughness. Returns vertices and quads."""
    L = np.asarray(size, float) / 2
    lines = []
    for a in range(3):
        e = min(edge, L[a] * 0.3)
        inner = 2 * L[a] - 5.6 * e
        k = max(1, int(round(inner / cell)))
        lines.append(np.concatenate([[-L[a], -L[a] + e], np.linspace(-L[a] + 2.8 * e, L[a] - 2.8 * e, k + 1), [L[a] - e, L[a]]]))
    vs, qs, n = [], [], 0
    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            U, W = np.meshgrid(lines[u], lines[w], indexing='ij')
            p = np.zeros((U.size, 3))
            p[:, a], p[:, u], p[:, w] = s * L[a], U.ravel(), W.ravel()
            i = np.arange(U.size).reshape(U.shape) + n
            q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            if (a, s) in drop:
                m = p[q - n].mean(1)
                near = np.zeros(len(q), bool)
                for b in (u, w):
                    for sb in (-1, 1):
                        if (b, sb) not in drop:
                            near |= L[b] - m[:, b] * sb < 2.4 * edge
                q = q[near]
            vs.append(p)
            qs.append(q if s > 0 else q[:, ::-1])
            n += U.size
    v, q = np.concatenate(vs), np.concatenate(qs)
    _, first, inv = np.unique(np.round(v, 6), axis=0, return_index=True, return_inverse=True)
    v, q = v[first], inv.reshape(-1)[q]
    o = np.random.default_rng(seed).uniform(-60, 60, 3)
    big = np.maximum(0, fbm(v * 2.6 + o, seed + 31, 2) - 0.12) / 0.6
    r = edge * (1.0 + 0.55 * noise(v * 6 + o, seed + 5)) + chip * big ** 1.3
    r = np.minimum(r, L.min() * 0.85)[:, None]
    c = np.clip(v, -(L - r), L - r)
    d = v - c
    l = np.linalg.norm(d, axis=1, keepdims=True)
    v = np.where(l > 1e-9, c + d / np.maximum(l, 1e-9) * np.minimum(r, l), v)
    # A broken edge is not a smooth curve.
    v = v - d / np.maximum(l, 1e-9) * (r > edge * 1.9) * 0.22 * r * (0.5 + 0.5 * noise(v * 23 + o, seed + 8))[:, None]
    if bend is not None:
        v = bend(v)
    v = v + vnoise(v * 2.3 + o, seed + 40, 2) * rough + vnoise(v * 11 + o, seed + 50) * rough * 0.3
    return v, q


class Bank:
    """Shared stones: a few meshes per kind, each placed many times at about its own size."""

    def __init__(self, c, prefix):
        self.c, self.prefix, self.kinds = c, prefix, {}

    def make(self, kind, size, count, mat, build=None, **kw):
        me = []
        for k in range(count):
            sd = sum(ord(x) for x in kind) * 31 + k * 7
            if build:
                g = build(sd, k)
            else:
                v, q = carve(size, sd, **kw)
                g = Geo().add(v, q, None, mat)
            me.append(g.mesh(f'{self.prefix}.{kind}{k}'))
        self.kinds[kind] = (np.asarray(size, float), me)

    def put(self, kind, m, size, r, tint, half_turn=False, pick=None):
        """m has its origin at the stone's middle. half_turn lets it be turned round z for variety."""
        own, me = self.kinds[kind]
        s = np.asarray(size, float) / own
        k = int(r.integers(len(me))) if pick is None else pick % len(me)
        turn = R('Z', 180) if half_turn and r.random() < 0.5 else np.eye(4)
        return put(me[k], f'{self.prefix}.{kind}', self.c, np.asarray(m) @ S(*s) @ turn, tint)


def tone(r, spread=0.13, warm=0.05):
    k = 1 + r.normal(0, spread)
    w = r.normal(0, warm)
    return np.clip([k * (1 + w), k, k * (1 - w)], 0.45, 1.6)


def timber(a, b, w, h, r=None, up=(0, 0, 1), bevel=0.012, seg=3, sag=0.0, amount=0.006, over=0.0, drop=()):
    """A squared beam from a to b, w wide and h high, grain along it."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = np.linalg.norm(b - a) + over * 2
    v, q, t, uq, ut = rbox((d, w, h), bevel, 0.035 if min(w, h) > 0.1 else 0, (seg, 1, 1), drop, grain=0)
    if r is not None:
        s = r.uniform(-9, 9, 3)
        v = v + vnoise(v * [0.9, 4, 4] + s, 5) * amount
        o = r.uniform(0, 9, 2)
        uq, ut = uq + o, ut + o
    v[:, 2] -= sag * (1 - (2 * v[:, 0] / d) ** 2)
    m = along((a + b) / 2, (a + b) / 2 + (b - a), up)
    return move(v, m), q, t, uq, ut


def bar(a, b, w, h, up=(0, 0, 1), r=None):
    """A thin stick with its edges taken off, for lattices and rails: cheap, and still round at the corners."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = np.linalg.norm(b - a)
    c = min(w, h) * 0.24
    o = np.array([[w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c], [-w / 2 + c, -h / 2]])
    v = np.concatenate([np.concatenate([np.full((8, 1), x), o], 1) for x in (0, d)])
    i = np.arange(8)
    j = np.roll(i, -1)
    e = np.linspace(0, 2 * (w + h), 9)
    s = 0 if r is None else r.uniform(0, 9)
    uv = np.stack([np.stack([e[:-1] + s, i * 0 + s], 1), np.stack([e[1:] + s, i * 0 + s], 1), np.stack([e[1:] + s, i * 0 + d + s], 1), np.stack([e[:-1] + s, i * 0 + d + s], 1)], 1)
    return move(v, along(a, b, up)), np.stack([i, j, j + 8, i + 8], 1), None, uv, None


def tube(pts, rad, sides=8, caps=True, squash=None, twist=0.0):
    """A round body along a line of points. rad is a number or one per point. uv: v along it in metres."""
    p = np.asarray(pts, float)
    n = len(p)
    rad = np.broadcast_to(np.asarray(rad, float), (n,))
    tan = np.gradient(p, axis=0)
    tan /= np.maximum(np.linalg.norm(tan, axis=1, keepdims=True), 1e-9)
    x = unit(np.cross(tan[0], [0.13, 0.2, 1]) if abs(tan[0][2]) < 0.95 else np.cross(tan[0], [1, 0.1, 0]))
    fx, fy = [], []
    for i in range(n):
        x = unit(x - tan[i] * np.dot(x, tan[i]))
        fx.append(x)
        fy.append(np.cross(tan[i], x))
    fx, fy = np.array(fx), np.array(fy)
    a = np.arange(sides) / sides * TAU
    sq = squash or (1, 1)
    ang = a[None, :] + (np.arange(n) / max(1, n - 1) * twist)[:, None]
    v = p[:, None] + (fx[:, None] * (np.cos(ang) * sq[0])[..., None] + fy[:, None] * (np.sin(ang) * sq[1])[..., None]) * rad[:, None, None]
    i = np.arange(n * sides).reshape(n, sides)
    j = np.roll(i, -1, 1)
    q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    ru = float(rad.max())
    U = np.arange(sides + 1) / sides * TAU * ru
    uv = np.zeros((n - 1, sides, 4, 2))
    uv[..., 0, 0] = uv[..., 3, 0] = U[:-1]
    uv[..., 1, 0] = uv[..., 2, 0] = U[1:]
    uv[..., 0, 1] = uv[..., 1, 1] = s[:-1, None]
    uv[..., 2, 1] = uv[..., 3, 1] = s[1:, None]
    v = v.reshape(-1, 3)
    t, ut = None, None
    if caps:
        v = np.concatenate([v, p[:1], p[-1:]])
        t = np.concatenate([np.stack([np.roll(i[0], -1), i[0], np.full(sides, n * sides)], 1), np.stack([i[-1], np.roll(i[-1], -1), np.full(sides, n * sides + 1)], 1)])
        ut = np.zeros((len(t), 3, 2))
        ut[:, :, 0] = np.array([0, 0.05, 0.02])
    return v, q, t, uv.reshape(-1, 4, 2), ut


def spray(g, layer, name, m, size=1.0, tint=1.0, cuts='4', curl=0.0, sway=(0.0, 0.0)):
    """One of the plants person's pictures (a strand of ivy, a tuft, a frond), cut close: x of m runs along it from its
    foot, y across. sway is how far its foot and its tip move in the wind."""
    s = SPRAYS[layer][name]
    rows = np.array(s['cuts'][cuts])
    along = np.repeat(rows[:, 0], 2)
    across = rows[:, 1:].ravel()
    px, py = (across, along) if s['axis'] == 'y' else (along, across)
    a, b = s['matrix']
    uv = np.stack([(a[0] * px + a[1] * py + a[2]) / 2048, 1 - (b[0] * px + b[1] * py + b[2]) / 2048], 1)
    k = (along - rows[0, 0]) / (rows[-1, 0] - rows[0, 0])
    v = np.stack([along, across, curl * k * k * (rows[-1, 0] - rows[0, 0])], 1) * size
    i = np.arange(len(rows) - 1) * 2
    q = np.stack([i, i + 2, i + 3, i + 1], 1)
    g.add(move(v, m), q, None, layer, uv[q.ravel()].reshape(-1, 4, 2), tint=tint, soak=sway[0] + (sway[1] - sway[0]) * k)
    return g


def lathe(prof, sides=16, start=0.0, turn=TAU, wob=0.0, r=None, fn=None):
    """Turns a list of (radius, height) round z. fn(angle, i) may scale the radius (lobes, flutes)."""
    pr = np.asarray(prof, float)
    full = abs(turn - TAU) < 1e-6
    na = sides if full else sides + 1
    a = start + np.arange(na) / sides * turn
    k = np.ones((len(pr), na)) if fn is None else np.array([[fn(x, i) for x in a] for i in range(len(pr))])
    if wob and r is not None:
        k = k * (1 + wob * np.sin(a[None] * 2 + r.uniform(0, 6)))
    v = np.stack([pr[:, :1] * k * np.cos(a), pr[:, :1] * k * np.sin(a), np.broadcast_to(pr[:, 1:2], k.shape)], -1).reshape(-1, 3)
    i = np.arange(len(pr) * na).reshape(len(pr), na)
    j = np.roll(i, -1, 1) if full else None
    q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4) if full else np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
    m = len(q) // (len(pr) - 1)
    rm = pr[:, 0].max()
    uv = np.zeros((len(pr) - 1, m, 4, 2))
    uu = np.arange(m + 1) / sides * turn * rm
    uv[..., 0, 0] = uv[..., 3, 0] = uu[:-1]
    uv[..., 1, 0] = uv[..., 2, 0] = uu[1:]
    uv[..., 0, 1] = uv[..., 1, 1] = s[:-1, None]
    uv[..., 2, 1] = uv[..., 3, 1] = s[1:, None]
    # Points on the axis collapse a side of the quad: drop the empty quads' twins by welding.
    return v, q, None, uv.reshape(-1, 4, 2), None


def slab(poly, z0, z1, b=0.02, inset=0.06, r=None, amount=0.006, bedded=False):
    """A flat stone with any convex outline (counter-clockwise, xy), top edge rounded. bedded: its sides are hidden by
    its neighbours, so only the rounded edge is made, down to z0."""
    p = np.asarray(poly, float)
    n = len(p)
    c = p.mean(0)
    nx = np.roll(p, -1, 0)
    pv = np.roll(p, 1, 0)

    def shrink(d):
        # Move each corner in along its bisector, never past the middle.
        e0 = (p - pv) / np.maximum(np.linalg.norm(p - pv, axis=1, keepdims=True), 1e-9)
        e1 = (nx - p) / np.maximum(np.linalg.norm(nx - p, axis=1, keepdims=True), 1e-9)
        n0 = np.stack([-e0[:, 1], e0[:, 0]], 1)
        n1 = np.stack([-e1[:, 1], e1[:, 0]], 1)
        bi = n0 + n1
        bi /= np.maximum((bi * n0).sum(1, keepdims=True), 0.35)
        room = np.linalg.norm(c - p, axis=1, keepdims=True)
        ln = np.linalg.norm(bi, axis=1, keepdims=True)
        return p + bi * np.minimum(d, room * 0.45) / np.maximum(ln, 1)

    rings = ([(p, z0)] if bedded else [(p, z0), (p, z1 - b)]) + [(shrink(b), z1)] + ([(shrink(b + inset), z1)] if inset else [])
    m = len(rings) - 1
    v = np.concatenate([np.concatenate([a, np.full((n, 1), z)], 1) for a, z in rings] + [np.array([[*shrink(b + inset).mean(0), z1]])])
    if r is not None:
        v[n:] += vnoise(v[n:] * 2.5 + r.uniform(-40, 40, 3), 3) * amount
        v[n:, 2] += (v[n:, :2] - c) @ r.normal(0, 0.008, 2)
    q = []
    for k in range(m):
        i = np.arange(n) + k * n
        q.append(np.stack([i, np.roll(i, -1), np.roll(i, -1) + n, i + n], 1))
    i = np.arange(n) + m * n
    t = np.stack([i, np.roll(i, -1), np.full(n, (m + 1) * n)], 1)
    return v, np.concatenate(q), t


def grid(fn, nu, nv, u=(0, 1), v=(0, 1), uv=None):
    """fn(u, v) -> points, sampled on a grid; faces turn towards du x dv."""
    U, V = np.meshgrid(np.linspace(*u, nu + 1), np.linspace(*v, nv + 1), indexing='ij')
    p = fn(U.ravel(), V.ravel())
    i = np.arange(U.size).reshape(U.shape)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    w = None if uv is None else np.stack(uv(U.ravel(), V.ravel()), 1)[q.ravel()].reshape(-1, 4, 2)
    return p, q, None, w, None


def glyph(char, size, depth, bevel, font, fine=3):
    """One brush character as a solid, its middle at the origin, standing up in xz, raised towards -y."""
    f = bpy.data.fonts.get(os.path.basename(font)) or bpy.data.fonts.load(font)
    c = bpy.data.curves.new('glyph', 'FONT')
    c.body, c.font, c.size, c.resolution_u = char, f, 1.0, fine
    c.extrude, c.bevel_depth, c.bevel_resolution = depth / size / 2, bevel / size, 0
    ob = bpy.data.objects.new('glyph', c)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    v = np.array([x.co for x in me.vertices])
    t = np.array([x.vertices for x in me.loop_triangles])
    bpy.data.objects.remove(ob)
    v[:, :2] -= (v[:, :2].min(0) + v[:, :2].max(0)) / 2
    v *= size / max(np.ptp(v[:, 0]), np.ptp(v[:, 1]))
    nz = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    nz = nz[:, 2] / np.maximum(np.linalg.norm(nz, axis=1), 1e-12)
    vs, ts, n = [], [], 0
    for pick in (nz > 0.8, np.abs(nz) <= 0.8):     # the back lies against the board
        p = v[t[pick]].reshape(-1, 3)
        _, first, inv = np.unique(np.round(p, 5), axis=0, return_index=True, return_inverse=True)
        vs.append(p[first])
        ts.append(inv.reshape(-1, 3) + n)
        n += len(first)
    v, t = np.concatenate(vs), np.concatenate(ts)
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    # xy of the page becomes xz; its front (+z) turns to -y.
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), t


# ---------------------------------------------------------------- objects
def coll(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def put(me, name, c, m=None, tint=None, lit=False, noshadow=False):
    ob = bpy.data.objects.new(name, me)
    if m is not None:
        ob.matrix_world = Matrix(np.asarray(m, float).tolist())
    if tint is not None:
        ob.color = (*np.broadcast_to(np.asarray(tint, float), (3,)), 1)
    if lit:
        ob['lit'] = True
    if noshadow:
        ob['flags'] = 'noshadow'
    c.objects.link(ob)
    return ob


def empty(name, m, c):
    ob = bpy.data.objects.new(name, None)
    ob.matrix_world = Matrix(np.asarray(m, float).tolist())
    c.objects.link(ob)
    return ob


# ---------------------------------------------------------------- preview materials, close to what the page shader does
LOOK = {
    'cliff': (0.20, 0.185, 0.165), 'boulder': (0.17, 0.165, 0.145), 'ashlar': (0.24, 0.225, 0.20), 'paving': (0.21, 0.20, 0.18),
    'step': (0.27, 0.255, 0.225), 'carved': (0.30, 0.285, 0.255), 'timber_red': (0.20, 0.035, 0.022), 'timber_dark': (0.055, 0.036, 0.024),
    'timber_paint': (0.035, 0.085, 0.078), 'tile_glaze': (0.018, 0.055, 0.05), 'tile_grey': (0.075, 0.072, 0.066), 'gilt': (0.62, 0.40, 0.15),
    'bronze': (0.17, 0.125, 0.065), 'iron': (0.09, 0.055, 0.038), 'plaster_red': (0.24, 0.06, 0.04), 'plaster_white': (0.5, 0.47, 0.42),
    'cloth_red': (0.36, 0.03, 0.02), 'cloth_dark': (0.05, 0.1, 0.1), 'rope': (0.22, 0.16, 0.1), 'paper_lit': (1.0, 0.42, 0.14), 'ember': (1.0, 0.36, 0.08),
    'soil': (0.07, 0.05, 0.034), 'turf': (0.06, 0.085, 0.03), 'gravel': (0.16, 0.15, 0.135), 'bark_pine': (0.1, 0.065, 0.045), 'bark_old': (0.075, 0.055, 0.04),
    'mirror_bronze': (0.86, 0.66, 0.42), 'jade_glow': (0.35, 1.0, 0.8), 'lacquer_black': (0.014, 0.012, 0.011),
}
METAL = {'gilt': 0.34, 'bronze': 0.45, 'iron': 0.7, 'mirror_bronze': 0.05}
GLOW = {'paper_lit': 6, 'ember': 25, 'jade_glow': 2}
GREEN = {'cliff', 'boulder', 'ashlar', 'paving', 'step', 'carved', 'tile_glaze', 'tile_grey', 'bark_old'}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    bs = n['Principled BSDF']
    col = LOOK.get(name, (0.12, 0.16, 0.05))
    if name in GLOW:
        bs.inputs['Emission Color'].default_value = (*col, 1)
        bs.inputs['Emission Strength'].default_value = GLOW[name]
    if name == 'mirror_bronze':
        bs.inputs['Base Color'].default_value = (*col, 1)
        bs.inputs['Metallic'].default_value = 1
        bs.inputs['Roughness'].default_value = 0.05
        return m

    def node(kind, **kw):
        x = n.new(kind)
        for k, v in kw.items():
            if k.startswith('_'):
                x.inputs[k[1:]].default_value = v
            else:
                setattr(x, k, v)
        return x

    geo = node('ShaderNodeNewGeometry')
    big = node('ShaderNodeTexNoise', _Scale=0.8, _Detail=6.0)
    fine = node('ShaderNodeTexNoise', _Scale=14.0, _Detail=8.0, _Roughness=0.65)
    for t in (big, fine):
        l.new(geo.outputs['Position'], t.inputs['Vector'])
    masks = node('ShaderNodeAttribute', attribute_name='masks')
    tint = node('ShaderNodeAttribute', attribute_name='tint')
    info = node('ShaderNodeObjectInfo')
    sep = node('ShaderNodeSeparateColor')
    l.new(masks.outputs['Color'], sep.inputs['Color'])

    def math_(op, a, b=0.0, clamp=False):
        x = node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, s in enumerate((a, b)):
            if hasattr(s, 'is_output'):
                l.new(s, x.inputs[i])
            else:
                x.inputs[i].default_value = s
        return x.outputs[0]

    def mix(fac, a, b, blend='MIX'):
        x = node('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        for s, k in ((fac, 0), (a, 6), (b, 7)):
            if hasattr(s, 'is_output'):
                l.new(s, x.inputs[k])
            else:
                x.inputs[k].default_value = s if k == 0 else (*s, 1)
        return x.outputs[2]

    v = math_('ADD', math_('MULTIPLY', big.outputs[0], 0.8), math_('MULTIPLY', fine.outputs[0], 0.9))
    v = math_('ADD', v, 0.12)
    gray = node('ShaderNodeCombineColor')
    for k in range(3):
        l.new(v, gray.inputs[k])
    c = mix(1.0, col, gray.outputs[0], 'MULTIPLY')
    c = mix(1.0, c, info.outputs['Color'], 'MULTIPLY')
    c = mix(1.0, c, mix(1.0, tint.outputs['Color'], (2, 2, 2), 'MULTIPLY'), 'MULTIPLY')
    grime = math_('MULTIPLY', math_('SUBTRACT', sep.outputs[0], 0.05), 1.43, True)
    c = mix(grime, mix(1.0, c, (0.42, 0.38, 0.34), 'MULTIPLY'), c)
    if name in GREEN:
        nz = node('ShaderNodeSeparateXYZ')
        l.new(geo.outputs['Normal'], nz.inputs[0])
        g = math_('ADD', math_('MULTIPLY', nz.outputs[2], 0.26), math_('MULTIPLY', sep.outputs[2], 0.6))
        g = math_('ADD', g, math_('MULTIPLY', math_('SUBTRACT', big.outputs[0], 0.5), 1.6))
        g = math_('MULTIPLY', math_('SUBTRACT', g, 0.30), 5.0, True)
        c = mix(g, c, mix(fine.outputs[0], (0.02, 0.03, 0.008), (0.075, 0.09, 0.025)))
    soak = masks.outputs['Alpha']
    c = mix(math_('MULTIPLY', soak, 0.55), c, (0.02, 0.018, 0.016))
    l.new(c, bs.inputs['Base Color'])
    rough = math_('SUBTRACT', math_('ADD', 0.55, math_('MULTIPLY', fine.outputs[0], 0.4)), math_('MULTIPLY', soak, 0.35), True)
    if name in METAL:
        bs.inputs['Metallic'].default_value = 0.85
        bs.inputs['Roughness'].default_value = METAL[name]
    else:
        l.new(rough, bs.inputs['Roughness'])
    bump = node('ShaderNodeBump', _Strength=0.35, _Distance=0.02)
    l.new(fine.outputs[0], bump.inputs['Height'])
    l.new(bump.outputs[0], bs.inputs['Normal'])
    if os.environ.get('SHOW_BACKS'):  # faces turned the wrong way glow
        em, mx = node('ShaderNodeEmission', _Color=(1, 0, 1, 1), _Strength=3.0), node('ShaderNodeMixShader')
        l.new(geo.outputs['Backfacing'], mx.inputs[0])
        l.new(bs.outputs[0], mx.inputs[1])
        l.new(em.outputs[0], mx.inputs[2])
        l.new(mx.outputs[0], n['Material Output'].inputs[0])
    return m


# ---------------------------------------------------------------- occlusion, growth and wetness per vertex
def bake_masks(objects, distance=2.5, samples=48, growth=0.6, drips=0.0, seed=3):
    """Occlusion from Cycles into the red channel of 'masks', then growth (blue) where it is damp and sheltered and
    wetness (alpha) where water runs down. One object per mesh is enough; its mesh keeps the result."""
    gpu()
    sc = bpy.context.scene
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    sc.cycles.samples = samples
    # Of all the places a mesh is used, up to three from the middle of the list stand for the rest; each point takes
    # the middle value, so one that happens to be buried does not blacken them all.
    users = {}
    for ob in objects:
        if ob.type == 'MESH':
            users.setdefault(ob.data.name, []).append(ob)
    todo = [u[int(len(u) * f)] for u in users.values() for f in ((0.3, 0.5, 0.7) if len(u) > 3 else (0.5,))]
    # One joined copy of them all is baked in one go, standing in their place among everything else.
    bpy.context.view_layer.update()
    vs, loops, starts, spans, nv, nl = [], [], [], [], 0, 0
    for ob in todo:
        me = ob.data
        v = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', v)
        m = np.array(ob.matrix_world)
        v = v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
        lv = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', lv)
        ls = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get('loop_start', ls)
        if np.linalg.det(m[:3, :3]) < 0:  # a mirrored copy must still face outward, or it bakes black
            lt = np.empty(len(me.polygons), np.int32)
            me.polygons.foreach_get('loop_total', lt)
            first, count = np.repeat(ls, lt), np.repeat(lt, lt)
            lv = lv[2 * first + count - 1 - np.arange(len(lv))]
        vs.append(v)
        loops.append(lv + nv)
        starts.append(ls + nl)
        spans.append((nv, nv + len(v)))
        nv += len(v)
        nl += len(lv)
        ob.hide_render = True
    jm = bpy.data.meshes.new('bake')
    v = np.concatenate(vs)
    jm.vertices.add(nv)
    jm.vertices.foreach_set('co', v.astype(np.float32).ravel())
    jm.loops.add(nl)
    jm.loops.foreach_set('vertex_index', np.concatenate(loops))
    st = np.concatenate(starts)
    jm.polygons.add(len(st))
    jm.polygons.foreach_set('loop_start', st)
    jm.update(calc_edges=True)
    jm.polygons.foreach_set('use_smooth', np.ones(len(st), bool))
    at = jm.color_attributes.new('masks', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.ones(nv * 4, np.float32))
    jm.color_attributes.active_color = at
    jm.materials.append(bpy.data.materials.get('bake') or bpy.data.materials.new('bake'))
    joined = bpy.data.objects.new('bake', jm)
    bpy.context.scene.collection.objects.link(joined)
    for ob in bpy.context.view_layer.objects:
        ob.select_set(False)
    joined.select_set(True)
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS', use_clear=False)
    k = np.empty(nv * 4, np.float32)
    jm.color_attributes['masks'].data.foreach_get('color', k)
    ao_all = np.clip(k.reshape(-1, 4)[:, 0], 0, 1)
    bpy.data.objects.remove(joined)
    looks = {}
    for ob, (i0, i1) in zip(todo, spans):
        ob.hide_render = False
        looks.setdefault(ob.data.name, []).append((ob, v[i0:i1], ao_all[i0:i1]))
    for seen in looks.values():
        ob, w, _ = seen[len(seen) // 2]
        ao = np.median(np.stack([a for _, _, a in seen]), 0)
        g = growth * smooth(0.95, 0.35, ao) * smooth(-0.35, 0.5, fbm(w * 0.55, seed, 3))
        moss = ob.data.get('moss', 0.0)
        if moss:
            g = np.clip(g + moss * smooth(-0.35, 0.35, fbm(w * 2.3, seed + 4, 2)), 0, 1)
        s = drips * smooth(0.05, 0.55, fbm(w * [1.6, 1.6, 0.12], seed + 9, 3)) if drips else np.zeros(len(w))
        old = np.empty(len(w) * 4, np.float32)
        ob.data.color_attributes['masks'].data.foreach_get('color', old)
        old = old.reshape(-1, 4)
        out = np.stack([ao, np.zeros(len(w)), np.maximum(g, old[:, 2]), np.maximum(s, old[:, 3])], 1).astype(np.float32)
        ob.data.color_attributes['masks'].data.foreach_set('color', out.ravel())
    print(f'baked {len(looks)} meshes, {nv} points, mean {ao_all.mean():.2f}')


def gpu():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.refresh_devices() if hasattr(p, 'refresh_devices') else p.get_devices()
    on = [d for d in p.devices if d.type == 'OPTIX']
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    if not on:
        raise SystemExit('no OptiX card: stopping rather than using the processor')
    sc.cycles.device = 'GPU'


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.world = bpy.data.worlds.new('w')


def save(name):
    d = os.path.join(STAGE, 'out', 'terrace')
    os.makedirs(d, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(d, name + '.blend'), compress=False)
