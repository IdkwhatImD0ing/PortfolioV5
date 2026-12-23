"""Shapes for the Mountain Gate, built from numbers only: chamfered timber, worn stone, sweeps, carved relief.

A Part is a bag of polygons with uv in metres (v along the grain), a material per face and the "masks" the
page reads per vertex (r open air, g 1 = finish worn off, b growth, a wet or how much the wind moves it).
Blender axes: x right, y into the picture (the visitor stands at -y), z up.
"""
import json
import math
import os

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
NAMES = json.load(open(os.path.join(STAGE, 'materials.json')))
OUT = os.path.join(STAGE, 'out', 'gate')


def mid(name):
    return NAMES.index(name)


# ---------------------------------------------------------------- noise

def _hash(x, y, z, seed):
    h = (x.astype(np.uint32) * np.uint32(0x8DA6B343)) ^ (y.astype(np.uint32) * np.uint32(0xD8163841)) ^ (z.astype(np.uint32) * np.uint32(0xCB1AB31F))
    h = h ^ np.uint32((seed * 0x9E3779B1) & 0xFFFFFFFF)
    h ^= h >> np.uint32(15)
    h = h * np.uint32(0x2C1B3C6D)
    h ^= h >> np.uint32(12)
    h = h * np.uint32(0x297A2D39)
    h ^= h >> np.uint32(15)
    return h.astype(np.float64) / 4294967295.0


def noise(p, seed=0):
    """Smooth value noise, about -1..1."""
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    i = (i & 0xFFFFFFFF)
    out = 0
    with np.errstate(over='ignore'):
        for dx in (0, 1):
            wx = f[..., 0] if dx else 1 - f[..., 0]
            for dy in (0, 1):
                wy = f[..., 1] if dy else 1 - f[..., 1]
                for dz in (0, 1):
                    wz = f[..., 2] if dz else 1 - f[..., 2]
                    out = out + wx * wy * wz * _hash(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, seed)
    return out * 2 - 1


def fbm(p, octaves=4, seed=0, gain=0.5):
    p = np.asarray(p, np.float64)
    a, s, t = 1.0, 0.0, 0.0
    for k in range(octaves):
        s = s + a * noise(p * 2 ** k + k * 17.31, seed + k)
        t += a
        a *= gain
    return s / t


def smooth(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- parts

class Part:
    __slots__ = ('v', 'f', 'uv', 'mat', 'm', 'n', 'c')

    def __init__(self, v, f, uv=None, mat=0, m=None, n=None, c=None):
        self.v = np.asarray(v, np.float64).reshape(-1, 3)
        f = np.asarray(f, np.int64)
        if f.size == 0:
            f = np.zeros((0, 4), np.int64)
        if f.shape[1] == 3:
            f = np.concatenate([f, -np.ones((len(f), 1), np.int64)], 1)
        self.f = f
        self.uv = np.zeros((len(f), 4, 2)) if uv is None else np.asarray(uv, np.float64)
        if isinstance(mat, str):
            mat = mid(mat)
        self.mat = np.full(len(f), mat, np.int16) if np.isscalar(mat) else np.asarray(mat, np.int16)
        self.m = np.tile(np.array([1.0, 0, 0, 0]), (len(self.v), 1)) if m is None else m
        self.n = n  # a normal per vertex (nan = work it out)
        self.c = c  # brightness and hue per vertex (1 = unchanged); a fourth number says which stone of a floor this is

    def copy(self):
        return Part(self.v.copy(), self.f.copy(), self.uv.copy(), self.mat.copy(), self.m.copy(), None if self.n is None else self.n.copy(), None if self.c is None else self.c.copy())

    @property
    def tris(self):
        return int(len(self.f) + (self.f[:, 3] >= 0).sum())

    def xf(self, mat):
        a = np.array(mat, dtype=np.float64)
        self.v = self.v @ a[:3, :3].T + a[:3, 3]
        inv = np.linalg.inv(a[:3, :3])
        if self.n is not None:
            n = self.n @ inv
            self.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        if np.linalg.det(a[:3, :3]) < 0:
            self.flip()
        return self

    def flip(self):
        q = self.f[:, 3] >= 0
        f, uv = self.f.copy(), self.uv.copy()
        f[q] = self.f[q][:, ::-1]
        uv[q] = self.uv[q][:, ::-1]
        f[~q, :3] = self.f[~q][:, 2::-1]
        uv[~q, :3] = self.uv[~q][:, 2::-1]
        self.f, self.uv = f, uv
        return self

    def move(self, x=0, y=0, z=0):
        self.v = self.v + np.array([x, y, z], np.float64)
        return self

    def rot(self, axis, deg):
        return self.xf(np.array(Matrix.Rotation(math.radians(deg), 4, axis)))

    def scale(self, x, y=None, z=None):
        y = x if y is None else y
        z = x if z is None else z
        return self.xf(np.diag([x, y, z, 1.0]))

    def warp(self, fn):
        self.v = fn(self.v)
        self.n = None
        return self

    def paint(self, name, keep=()):
        k = [mid(x) for x in keep]
        self.mat = np.where(np.isin(self.mat, k), self.mat, mid(name)).astype(np.int16)
        return self

    def mask(self, r=None, g=None, b=None, a=None):
        for i, x in enumerate((r, g, b, a)):
            if x is None:
                continue
            x = x(self.v) if callable(x) else x
            self.m[:, i] = np.clip(x, 0, 1)
        return self

    def grow(self, x):
        x = x(self.v) if callable(x) else x
        self.m[:, 2] = np.clip(np.maximum(self.m[:, 2], x), 0, 1)
        return self

    def dye(self, c):
        """A tone of its own for this piece, 1 = as the material is."""
        self.c = np.broadcast_to(np.asarray(c, np.float64), (len(self.v), 3)).copy()
        return self

    def lay(self, number, depth):
        """A stone of a wet floor: its number (0..1, how it shines) and how deep each vertex lies under the water, in metres."""
        c = np.ones((len(self.v), 3)) if self.c is None else self.c[:, :3]
        self.c = np.c_[c, np.full(len(c), (1 + round(number * 123)) / 255)]
        self.m[:, 3] = np.clip(0.5 + depth / 0.08, 0, 1)
        return self

    def bare(self, x):
        """Finish lost where x > 0.5 (the packer keeps a full 1 and works the rest out from the shape)."""
        x = x(self.v) if callable(x) else x
        self.m[:, 1] = np.maximum(self.m[:, 1], np.where(np.asarray(x) > 0.5, 1.0, 0.0))
        return self


def join(parts):
    parts = [p for p in parts if p is not None and len(p.f)]
    if not parts:
        return Part(np.zeros((0, 3)), np.zeros((0, 4)))
    at, fs = 0, []
    for p in parts:
        fs.append(np.where(p.f >= 0, p.f + at, -1))
        at += len(p.v)
    n = None
    if any(p.n is not None for p in parts):
        n = np.concatenate([p.n if p.n is not None else np.full((len(p.v), 3), np.nan) for p in parts])
    c = None
    if any(p.c is not None for p in parts):
        wide = max(p.c.shape[1] for p in parts if p.c is not None)
        c = np.concatenate([np.ones((len(p.v), wide)) if p.c is None else np.c_[p.c, np.ones((len(p.v), wide - p.c.shape[1]))] for p in parts])
    return Part(np.concatenate([p.v for p in parts]), np.concatenate(fs), np.concatenate([p.uv for p in parts]),
                np.concatenate([p.mat for p in parts]), np.concatenate([p.m for p in parts]), n, c)


def face_normals(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    q = f[:, 3] >= 0
    d = np.where(q[:, None], v[np.where(q, f[:, 3], 0)], a)
    return 0.5 * np.cross(c - a, np.where(q[:, None], d - b, c - b))


def corner_normals(v, f, angle=48):
    """Area-weighted normals, split where two faces meet at more than `angle`: flat sides stay flat, chamfers round."""
    fn = face_normals(v, f)
    area = np.linalg.norm(fn, axis=1)
    unit = fn / np.maximum(area, 1e-14)[:, None]
    q = f >= 0
    cv = f[q]
    cf = np.repeat(np.arange(len(f)), q.sum(1))
    order = np.argsort(cv, kind='stable')
    sv = cv[order]
    start = np.flatnonzero(np.r_[True, sv[1:] != sv[:-1]])
    size = np.diff(np.r_[start, len(sv)])
    out = np.zeros((len(cv), 3))
    limit = math.cos(math.radians(angle))
    for k in np.unique(size):
        s = start[size == k]
        for lo in range(0, len(s), 200000 // max(1, k)):
            idx = order[s[lo:lo + 200000 // max(1, k)][:, None] + np.arange(k)]
            u = unit[cf[idx]]
            w = fn[cf[idx]]
            near = (np.einsum('gik,gjk->gij', u, u) > limit).astype(np.float64)
            # Faces that hang together through others share one normal, so a vertex is not split for nothing.
            for _ in range(3 if k < 40 else 0):
                near = (np.einsum('gij,gjk->gik', near, near) > 0).astype(np.float64)
            out[idx] = np.einsum('gij,gjk->gik', near, w)
    ln = np.linalg.norm(out, axis=1)
    bad = ln < 1e-12
    out[bad] = unit[cf[bad]]
    ln[bad] = 1
    return out / ln[:, None], cv


def to_mesh(part, name, angle=48):
    p = part
    keep = np.ones(len(p.f), bool)
    me = bpy.data.meshes.new(name)
    f = p.f[keep]
    q = f >= 0
    tot = q.sum(1)
    start = np.r_[0, np.cumsum(tot)[:-1]]
    me.vertices.add(len(p.v))
    me.vertices.foreach_set('co', p.v.astype(np.float32).reshape(-1))
    me.loops.add(int(tot.sum()))
    me.loops.foreach_set('vertex_index', f[q].astype(np.int32))
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', start.astype(np.int32))
    used = np.unique(p.mat[keep]) if len(f) else []
    slot = {int(m): i for i, m in enumerate(used)}
    for m in used:
        me.materials.append(material(NAMES[int(m)]))
    me.polygons.foreach_set('material_index', np.array([slot[int(m)] for m in p.mat[keep]], np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.update(calc_edges=True)
    uv = me.uv_layers.new(name='uv')
    uv.uv.foreach_set('vector', p.uv[keep][q].astype(np.float32).reshape(-1))
    at = me.color_attributes.new('masks', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', p.m.astype(np.float32).reshape(-1))
    if p.c is not None:
        at = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.c_[np.clip(p.c[:, :3] * 0.5, 0, 1), p.c[:, 3] if p.c.shape[1] > 3 else np.ones(len(p.c))].astype(np.float32).reshape(-1))
    if len(f):
        n, cv = corner_normals(p.v, f, angle)
        if p.n is not None:
            own = p.n[cv]
            ok = np.isfinite(own[:, 0])
            n[ok] = own[ok]
        me.normals_split_custom_set(n.astype(np.float32).tolist())
    me.validate(clean_customdata=False)
    return me


def from_mesh(me, mat=None):
    """Triangles of a Blender mesh as a Part."""
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    tv = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tv)
    tl = np.empty(n * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tl)
    uv = np.zeros((n, 4, 2))
    if me.uv_layers.active:
        flat = np.empty(len(me.loops) * 2)
        me.uv_layers.active.uv.foreach_get('vector', flat)
        uv[:, :3] = flat.reshape(-1, 2)[tl].reshape(-1, 3, 2)
    mats = mat
    if mat is None:
        mi = np.empty(n, np.int32)
        me.loop_triangles.foreach_get('material_index', mi)
        ids = np.array([mid(m.name.split('.')[0]) for m in me.materials] or [0])
        mats = ids[np.minimum(mi, len(ids) - 1)]
    p = Part(co.reshape(-1, 3), tv.reshape(-1, 3), uv, mats)
    at = me.color_attributes.get('masks')
    if at is not None and at.domain == 'POINT':
        flat = np.empty(len(at.data) * 4)
        at.data.foreach_get('color', flat)
        p.m = flat.reshape(-1, 4)
    return p


# ---------------------------------------------------------------- objects

_materials = {}


def material(name):
    if name in _materials:
        return _materials[name]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    _materials[name] = m
    return m


def collection(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def put(part, name, col, matrix=None, lit=False, angle=48, tint=None, flags=None):
    """Makes an object of a Part, or places a mesh again when given one."""
    me = part if isinstance(part, bpy.types.Mesh) else to_mesh(part, name, angle)
    ob = bpy.data.objects.new(name, me)
    if matrix is not None:
        ob.matrix_world = Matrix(np.asarray(matrix).tolist())
    ob.color = (*(tint or (1, 1, 1)), 1)
    if lit:
        ob['lit'] = True
    if flags:
        ob['flags'] = flags
    collection(col).objects.link(ob)
    return ob


def bare_mesh(part, name, angle=48):
    """A mesh that is placed very often: its shading of open air is set by hand, not baked where it happens to lie first."""
    me = bpy.data.meshes.get(name) or to_mesh(part, name, angle)
    me['open'] = True
    return me


def read_raw(path):
    """A mesh the packer's raw arrays hold (export_raw.py), back in Blender's axes."""
    head = json.load(open(path + '.json'))['meshes'][0]
    raw = open(path + '.bin', 'rb').read()
    get = lambda k, t, n: np.frombuffer(raw, t, n, head[k])
    n = head['vertices']
    turn = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1).astype(np.float64)
    f = get('indices', '<u4', head['corners']).reshape(-1, 3).astype(np.int64)
    ids = get('materials', 'u1', n)
    return Part(turn(get('positions', '<f4', n * 3).reshape(-1, 3)), f, None, ids[f[:, 0]].astype(np.int16), get('masks', 'u1', n * 4).reshape(-1, 4) / 255.0)


def sculpted(piece, standin, tris, turn=0.0, by=2, trim=0.0):
    """The sculptor's piece if it is there (stage/out/sculpt/<piece>.json, foot at z = 0, front to -y; send it to the box
    with "box.sh push out/sculpt"), turned by `turn` degrees, made as big along axis `by` as the stand-in and set where
    that one stands. trim: part of its width to cut off on the -x side. Otherwise the stand-in."""
    path = os.path.join(STAGE, 'out', 'sculpt', piece)
    if not os.path.exists(path + '.json'):
        return standin
    p = thin(read_raw(path), tris, piece)
    p.rot('Z', turn)
    if trim:
        lo, hi = p.v.min(0), p.v.max(0)
        p = cut(p, [((lo[0] + (hi[0] - lo[0]) * trim, 0, 0), (-1, 0, 0.0))])
    lo, hi = p.v.min(0), p.v.max(0)
    a, b = standin.v.min(0), standin.v.max(0)
    p.move(*(-(lo + hi) / 2)).scale((b[by] - a[by]) / (hi[by] - lo[by]))
    p.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] - p.v[:, 2].min())
    print('sculpted', piece, p.tris)
    return p


def slot(name, col, matrix, size):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = 'CUBE'
    ob.matrix_world = Matrix(np.asarray(matrix).tolist())
    ob['size'] = [float(s) for s in size]
    collection(col).objects.link(ob)
    return ob


def T(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = (x, y, z)
    return m


def R(axis, deg):
    return np.array(Matrix.Rotation(math.radians(deg), 4, axis))


def S(x, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.0])


def page(x, y, z):
    """A place given in the page's axes, in Blender's."""
    return T(x, -z, y)


# ---------------------------------------------------------------- shapes

def quads(ids):
    """Faces of a grid of vertex numbers, wound so that u x v points out."""
    a, b, c, d = ids[:-1, :-1], ids[1:, :-1], ids[1:, 1:], ids[:-1, 1:]
    return np.stack([a, b, c, d], -1).reshape(-1, 4)


def _lines(h, b, seg, inset):
    e = h - b
    if inset and e > inset * 2.2:
        mid_ = np.linspace(-e + inset, e - inset, seg + 1)
        return np.r_[-e, mid_, e]
    return np.linspace(-e, e, seg + 1)


def box(size, bevel=0.012, seg=(1, 1, 1), grain=2, inset=0.0, mat='timber_dark', lines=None):
    """A chamfered block, centred. `inset` keeps edge wear at the edge of a big face."""
    h = np.asarray(size, np.float64) / 2
    b = min(bevel, h.min() * 0.6)
    L = [np.asarray(lines[a]) if lines and lines[a] is not None else _lines(h[a], b, seg[a], inset) for a in range(3)]
    V, F, UV, idx, at = [], [], [], {}, 0

    def uv_of(p, a):
        o = [x for x in range(3) if x != a]
        if a == grain:
            return p[..., o] + 0.37
        u = [x for x in o if x != grain][0]
        return np.stack([p[..., u] + 1.7 * a, p[..., grain]], -1)

    pos = []
    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        gu, gw = np.meshgrid(L[u], L[w], indexing='ij')
        for s in (-1, 1):
            p = np.zeros(gu.shape + (3,))
            p[..., u], p[..., w], p[..., a] = gu, gw, s * h[a]
            ids = at + np.arange(gu.size).reshape(gu.shape)
            at += gu.size
            idx[a, s] = ids
            f = quads(ids)
            f = f if s > 0 else f[:, ::-1]
            V.append(p.reshape(-1, 3))
            F.append(f)
            UV.append(uv_of(p, a).reshape(-1, 2))
    V = np.concatenate(V)
    uvv = np.concatenate(UV)
    F = np.concatenate(F)
    U = uvv[F]
    more, moreuv = [], []
    for a in range(3):
        c = (a + 2) % 3
        d = (a + 1) % 3
        # chamfer between side a and side d, running along c
        for sa in (-1, 1):
            for sd in (-1, 1):
                A = idx[a, sa][-1 if sd > 0 else 0, :]
                D = idx[d, sd][:, -1 if sa > 0 else 0]
                q = np.stack([A[:-1], D[:-1], D[1:], A[1:]], 1)
                if sa * sd < 0:
                    q = q[:, ::-1]
                more.append(q)
                uu = uvv[A]
                e = np.stack([uu[:-1], uu[:-1] + [b, 0], uu[1:] + [b, 0], uu[1:]], 1)
                moreuv.append(e if sa * sd > 0 else e[:, ::-1])
    F = np.concatenate([F] + more)
    U = np.concatenate([U] + moreuv)
    tri = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                x = idx[0, sx][-1 if sy > 0 else 0, -1 if sz > 0 else 0]
                y = idx[1, sy][-1 if sz > 0 else 0, -1 if sx > 0 else 0]
                z = idx[2, sz][-1 if sx > 0 else 0, -1 if sy > 0 else 0]
                tri.append([x, y, z] if sx * sy * sz > 0 else [x, z, y])
    p = join([Part(V, F, U, mat)])
    t = Part(V, tri, None, mat)
    t.uv[:, :3] = uvv[t.f[:, :3]]
    out = Part(V, np.concatenate([p.f, t.f]), np.concatenate([p.uv, t.uv]), np.concatenate([p.mat, t.mat]))
    return out


def stone(size, seed=0, step=0.45, r0=0.012, r1=0.09, freq=2.2, rough=0.012, mat='step', bottom=True, taper=0.0):
    """A dressed block that has stood in the rain for centuries: edges rounded by different amounts, bruised corners,
    faces that are not quite flat. Origin at the centre."""
    h = np.asarray(size, np.float64) / 2
    lim = h.min() * 0.7

    def lines(x):
        ends = [e for e in (0.0, 0.012, 0.035, 0.08, 0.16) if e < x * 0.6]
        inner = x - (ends[-1] if ends else 0)
        k = max(1, int(round(2 * inner / step)))
        return np.r_[[-x + e for e in ends[:-1]], np.linspace(-inner, inner, k + 1), [x - e for e in ends[:-1][::-1]]]

    p = box(size, 1e-5, mat=mat, lines=[lines(h[0]), lines(h[1]), lines(h[2])])
    v = p.v
    o = np.array([seed * 7.13, seed * 3.7, seed * 1.9])
    n = fbm(v * freq + o, 3, seed + 5)
    r = np.clip(r0 + r1 * np.clip(n + 0.15, 0, 1) ** 1.6 * 1.5, 0.004, lim)[:, None]
    q = np.clip(v, -(h - r), h - r)
    d = v - q
    ln = np.linalg.norm(d, axis=1, keepdims=True)
    unit = d / np.maximum(ln, 1e-9)
    v = q + unit * r
    v = v + unit * (fbm(v * 1.3 + o, 3, seed + 9)[:, None] * rough * 1.6 + fbm(v * 5.1 + o, 2, seed + 3)[:, None] * rough * 0.5)
    if taper:
        k = 1 - taper * (v[:, 2:3] / (2 * h[2]) + 0.5)
        v[:, :2] *= k
    p.v = v
    if not bottom:
        z = v[p.f[:, 0], 2]
        keep = ~((face_normals(v, p.f)[:, 2] < 0) & (z < -h[2] * 0.96))
        p.f, p.uv, p.mat = p.f[keep], p.uv[keep], p.mat[keep]
    return p


def sweep(path, prof, scale=1.0, up=None, caps=True, closed=True, mat='timber_dark', roll=0.0):
    """Moves a cross-section (right, up) along a path. closed = the section is a loop."""
    P = np.asarray(path, np.float64)
    C = np.asarray(prof, np.float64)
    n, k = len(P), len(C)
    t = np.gradient(P, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
    if up is not None:
        U = np.broadcast_to(np.asarray(up, np.float64), P.shape)
        r = np.cross(t, U)
        r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-12)
    else:
        r = np.zeros_like(P)
        a = np.array([0, 0, 1.0]) if abs(t[0, 2]) < 0.9 else np.array([1.0, 0, 0])
        cur = np.cross(t[0], a)
        for i in range(n):
            cur = cur - t[i] * np.dot(cur, t[i])
            cur /= max(np.linalg.norm(cur), 1e-12)
            r[i] = cur
    u = np.cross(r, t)
    if np.any(roll):
        w = np.broadcast_to(np.radians(roll), (n,))[:, None]
        r, u = r * np.cos(w) + u * np.sin(w), u * np.cos(w) - r * np.sin(w)
    sc = np.broadcast_to(np.asarray(scale, np.float64).reshape(-1, 1) if np.ndim(scale) < 2 else np.asarray(scale), (n, 2))
    v = P[:, None] + r[:, None] * (C[None, :, 0:1] * sc[:, None, 0:1]) + u[:, None] * (C[None, :, 1:2] * sc[:, None, 1:2])
    kk = k + 1 if closed else k
    ids = (np.arange(n * k).reshape(n, k))[:, np.arange(kk) % k]
    f = quads(ids.T)
    cu = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C[np.arange(kk) % k], axis=0), axis=1))] * float(np.mean(sc))
    cv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    gu, gv = np.meshgrid(cu, cv, indexing='ij')
    g = np.stack([gu, gv], -1)
    uv = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], 2).reshape(-1, 4, 2)
    # Section goes anticlockwise seen against the path: outside is out.
    area = 0.5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1]) if closed else 1
    parts = [Part(v.reshape(-1, 3), f, uv, mat)]
    if area > 0:
        parts[0].flip()
        parts[0].flip()
    if caps and closed:
        tri = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in C]]), np.int64)
        s2 = np.cross(C[tri[:, 1]] - C[tri[:, 0]], C[tri[:, 2]] - C[tri[:, 0]])
        tri = np.where((s2 > 0)[:, None], tri, tri[:, ::-1])
        for e, fl in ((0, False), (n - 1, True)):
            c = Part(v[e], tri[:, ::-1] if fl else tri, None, mat)
            c.uv[:, :3] = C[c.f[:, :3]] * float(np.mean(sc))
            parts.append(c)
    out = join(parts)
    # Make sure the outside faces out: compare with the direction from the middle of the path.
    fn = face_normals(out.v, parts[0].f)
    mid_ = (v.mean(1, keepdims=True) + 0 * v).reshape(-1, 3)
    d = out.v[parts[0].f[:, 0]] + out.v[parts[0].f[:, 2]] - mid_[parts[0].f[:, 0]] - mid_[parts[0].f[:, 2]]
    if np.sum(fn * d) < 0:
        out.flip()
    return out


def ring(r, k, ph=0.0):
    a = np.arange(k) * 2 * math.pi / k + ph
    return np.stack([np.cos(a), np.sin(a)], 1) * r


def tube(path, r, k=8, caps=True, mat='timber_dark'):
    r = np.broadcast_to(np.asarray(r, np.float64), (len(path),))
    return sweep(path, ring(1, k), r, caps=caps, mat=mat)


def lathe(prof, k=24, mat='step', lobe=None, ph=0.0):
    """prof: [(r, z)] from bottom to top. lobe(angle, i) may scale the radius."""
    pr = np.asarray(prof, np.float64)
    a = np.arange(k + 1) * 2 * math.pi / k + ph
    n = len(pr)
    rr = np.maximum(pr[:, 0], 1e-4)[:, None] * np.ones((1, k))
    if lobe is not None:
        rr = rr * np.stack([np.broadcast_to(lobe(a[:k], i), (k,)) for i in range(n)])
    v = np.stack([rr * np.cos(a[:k]), rr * np.sin(a[:k]), np.repeat(pr[:, 1:2], k, 1)], -1)
    ids = np.arange(n * k).reshape(n, k)[:, np.arange(k + 1) % k]
    f = quads(ids.T)
    cv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]
    cu = a - ph
    gu, gv = np.meshgrid(cu * max(pr[:, 0].mean(), 0.05), cv, indexing='ij')
    g = np.stack([gu, gv], -1)
    uv = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], 2).reshape(-1, 4, 2)
    keep = np.repeat(np.ones(k, bool), n - 1)
    # Drop the slivers where the shape closes on its axis.
    z = np.linalg.norm(face_normals(v.reshape(-1, 3), f), axis=1) > 1e-9
    return Part(v.reshape(-1, 3), f[keep & z], uv[keep & z], mat)


def offset(poly, b):
    """Moves a closed outline (anticlockwise) inwards by b."""
    p = np.asarray(poly, np.float64)
    a = p - np.roll(p, 1, 0)
    c = np.roll(p, -1, 0) - p
    a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
    c /= np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-9)
    na = np.stack([-a[:, 1], a[:, 0]], 1)
    nc = np.stack([-c[:, 1], c[:, 0]], 1)
    m = na + nc
    m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
    k = np.maximum(np.sum(m * na, axis=1, keepdims=True), 0.35)
    return p + m * b / k


def extrude(outline, depth, bevel=0.01, mat='timber_dark', grain=0, mid_ring=False):
    """An outline in (x, y), thick along z, chamfered on both faces. grain: 0 = along x, 1 = along y."""
    o = np.asarray(outline, np.float64)
    if 0.5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]) < 0:
        o = o[::-1]
    n = len(o)
    inn = offset(o, bevel)
    h = depth / 2
    zs = [-h, -h + bevel, h - bevel, h]
    rings = [inn, o, o, inn]
    v = np.concatenate([np.c_[r, np.full(n, z)] for r, z in zip(rings, zs)])
    ids = np.arange(4 * n).reshape(4, n)[:, np.arange(n + 1) % n]
    f = quads(ids.T)
    per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o[np.arange(n + 1) % n], axis=0), axis=1))]
    gu, gv = np.meshgrid(per, np.array(zs) + h, indexing='ij')
    g = np.stack([gv, gu], -1)
    uv = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], 2).reshape(-1, 4, 2)
    tri = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in inn]]), np.int64)
    s2 = np.cross(inn[tri[:, 1]] - inn[tri[:, 0]], inn[tri[:, 2]] - inn[tri[:, 0]])
    tri = np.where((s2 > 0)[:, None], tri, tri[:, ::-1])
    parts = [Part(v, f, uv, mat)]
    for z0, fl in ((0, True), (3 * n, False)):
        c = Part(v, (tri[:, ::-1] if fl else tri) + z0, None, mat)
        xy = v[c.f[:, :3]][..., :2]
        c.uv[:, :3] = xy[..., ::-1] if grain == 0 else xy
        parts.append(c)
    a = parts[0]
    return Part(v, np.concatenate([x.f for x in parts]), np.concatenate([x.uv for x in parts]), np.concatenate([x.mat for x in parts])) if a else None


def cut(part, planes, mat=None):
    """Knocks pieces off: everything on the side each plane (point, normal) faces goes, the break is closed."""
    me = to_mesh_plain(part)
    bm = bmesh.new()
    bm.from_mesh(me)
    for co, no in planes:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        r = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(co), plane_no=Vector(no).normalized(), clear_outer=True)
        ed = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if ed:
            bmesh.ops.holes_fill(bm, edges=[e for e in ed if e.is_boundary], sides=0)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(me)
    bm.free()
    out = from_mesh(me)
    bpy.data.meshes.remove(me)
    return out


def to_mesh_plain(p):
    """Faces, uv, material and masks without normals (for work in bmesh)."""
    me = bpy.data.meshes.new('tmp')
    q = p.f >= 0
    tot = q.sum(1)
    me.vertices.add(len(p.v))
    me.vertices.foreach_set('co', p.v.astype(np.float32).reshape(-1))
    me.loops.add(int(tot.sum()))
    me.loops.foreach_set('vertex_index', p.f[q].astype(np.int32))
    me.polygons.add(len(p.f))
    me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(tot)[:-1]].astype(np.int32))
    used = np.unique(p.mat)
    for m in used:
        me.materials.append(material(NAMES[int(m)]))
    me.polygons.foreach_set('material_index', np.searchsorted(used, p.mat).astype(np.int32))
    me.update(calc_edges=True)
    uv = me.uv_layers.new(name='uv')
    uv.uv.foreach_set('vector', p.uv[q].astype(np.float32).reshape(-1))
    at = me.color_attributes.new('masks', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', p.m.astype(np.float32).reshape(-1))
    return me


def thin(part, tris, name='thin'):
    """Fewer triangles, same shape (Blender's edge collapse)."""
    if part.tris <= tris:
        return part
    me = to_mesh_plain(part)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    d = ob.modifiers.new('d', 'DECIMATE')
    d.ratio = tris / part.tris
    d.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    e = ob.evaluated_get(dg)
    out = from_mesh(e.to_mesh())
    e.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return out


# ---------------------------------------------------------------- carving

class Relief:
    """A height picture in metres that is carved stroke by stroke and then turned into geometry."""

    def __init__(self, w, h, px=0.008):
        self.w, self.h, self.px = w, h, px
        self.nx, self.ny = int(round(w / px)) + 1, int(round(h / px)) + 1
        self.H = np.zeros((self.ny, self.nx))
        self.X = np.linspace(-w / 2, w / 2, self.nx)
        self.Y = np.linspace(-h / 2, h / 2, self.ny)

    def grid(self):
        return np.meshgrid(self.X, self.Y)

    def _window(self, x, y, r):
        i0 = max(0, int((x - r + self.w / 2) / self.px))
        i1 = min(self.nx, int((x + r + self.w / 2) / self.px) + 2)
        j0 = max(0, int((y - r + self.h / 2) / self.px))
        j1 = min(self.ny, int((y + r + self.h / 2) / self.px) + 2)
        return i0, i1, j0, j1

    def stroke(self, pts, radius, height, sharp=0.5, base=0.0, scales=None, mode='max'):
        """Lays a rounded cord along the points. sharp: 0.5 round, 1 a ridge. scales: (length, depth) of overlapping scales."""
        P = np.asarray(pts, np.float64)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        if L[-1] < 1e-9:
            return self
        rad = np.asarray(radius, np.float64)
        rad = np.interp(L, np.linspace(0, L[-1], rad.size), rad) if rad.ndim else np.full(len(P), float(rad))
        hei = np.asarray(height, np.float64)
        hei = np.interp(L, np.linspace(0, L[-1], hei.size), hei) if hei.ndim else np.full(len(P), float(hei))
        ds = max(self.px * 0.8, 0.18 * max(rad.min(), self.px))
        k = max(2, int(L[-1] / ds))
        s = np.linspace(0, L[-1], k)
        x, y = np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])
        rr, hh = np.interp(s, L, rad), np.interp(s, L, hei)
        tx, ty = np.gradient(x), np.gradient(y)
        tl = np.maximum(np.hypot(tx, ty), 1e-9)
        tx, ty = tx / tl, ty / tl
        best = np.full(self.H.shape, 1.0) if scales else None
        ss = np.zeros(self.H.shape) if scales else None
        tt = np.zeros(self.H.shape) if scales else None
        lay = np.full(self.H.shape, -1e9)
        for i in range(k):
            r = rr[i]
            i0, i1, j0, j1 = self._window(x[i], y[i], r)
            if i1 <= i0 or j1 <= j0:
                continue
            dx = self.X[i0:i1][None] - x[i]
            dy = self.Y[j0:j1][:, None] - y[i]
            q = (dx * dx + dy * dy) / (r * r)
            hgt = base + hh[i] * np.maximum(0, 1 - q) ** sharp
            hgt[q >= 1] = -1e9
            np.maximum(lay[j0:j1, i0:i1], hgt, out=lay[j0:j1, i0:i1])
            if scales:
                b = best[j0:j1, i0:i1]
                w = q < b
                b[w] = q[w]
                ss[j0:j1, i0:i1][w] = (s[i] + (dx * tx[i] + dy * ty[i]))[w]
                tt[j0:j1, i0:i1][w] = ((-dx * ty[i] + dy * tx[i]) / r)[w]
        on = lay > -1e8
        if scales:
            ln, dp = scales
            row = ss / ln
            j = np.floor(row)
            off = (j % 2) * 0.5
            c = tt * 2.5 + off
            cell = np.abs(c - np.round(c)) * 2
            fr = row - j
            edge = fr - 0.55 * cell * cell
            bump = np.where(edge > 0, 1 - edge, 0.55 + edge * 0.4)
            lay = np.where(on, lay + dp * (bump - 0.5), lay)
        if mode == 'max':
            self.H = np.maximum(self.H, np.where(on, lay, -1e9))
        elif mode == 'add':
            self.H = self.H + np.where(on, lay, 0)
        else:
            self.H = np.minimum(self.H, np.where(on, -lay, 1e9))
        return self

    def curl(self, x, y, r, a0=0.0, turns=1.4, width=0.05, height=0.03, hand=1, tail=None):
        """A cloud scroll: a cord winding in on itself, with a tail."""
        t = np.linspace(0, 1, 46)
        a = a0 + hand * t * turns * 2 * math.pi
        rr = r * (1 - t) ** 0.85 + width * 0.4
        pts = np.stack([x + rr * np.cos(a), y + rr * np.sin(a)], 1)
        rad = width * (0.75 + 0.45 * t)
        if tail is not None:
            tl = np.asarray(tail, np.float64)
            pts = np.concatenate([tl, pts])
            rad = np.r_[np.linspace(width * 0.15, width * 0.75, len(tl)), rad]
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        return self.stroke(pts, np.interp(np.linspace(0, L[-1], 40), L, rad), height, 0.6)

    def cloud(self, x, y, s, rng, height=0.04, hand=1):
        """A ruyi cloud: three curls on a drifting tail."""
        w = 0.13 * s
        self.curl(x - 0.42 * s, y, 0.36 * s, math.pi * 0.5, 1.25, w, height, hand)
        self.curl(x + 0.42 * s, y, 0.36 * s, math.pi * 0.5, 1.25, w, height, -hand)
        self.curl(x, y + 0.42 * s, 0.42 * s, -math.pi * 0.5, 1.35, w * 1.1, height * 1.15, hand)
        t = np.linspace(0, 1, 30)
        d = rng.choice([-1, 1])
        for k in range(2):
            pts = np.stack([x + d * (0.2 + 2.0 * t) * s, y - 0.32 * s - k * 0.24 * s + 0.16 * s * np.sin(t * 5 + k)], 1)
            self.stroke(pts, np.array([w, w * 0.8, w * 0.15]), height * 0.8, 0.6)
        return self

    def blur(self, r):
        self.H = blur(self.H, r / self.px)
        return self

    def border(self, width, height, inner=0.02):
        X, Y = self.grid()
        d = np.minimum(self.w / 2 - np.abs(X), self.h / 2 - np.abs(Y))
        k = smooth(width + inner, width, d)
        self.H = self.H * smooth(width + inner, width + inner * 2.4, d) + height * k
        return self

    def part(self, tris, mat='carved', gilt=None, mask=None, back=0.0, floor=None, wear=True):
        """The picture as a mesh in the x-y plane, facing +z. gilt: (height, material) paints what stands proud.
        mask: keep only where true (openwork); then it gets a back at -`back`."""
        H = self.H
        ids = np.arange(H.size).reshape(H.shape)
        X, Y = self.grid()
        v = np.stack([X, Y, H], -1).reshape(-1, 3)
        f = quads(ids.T)
        m = np.full(len(f), mid(mat), np.int16)
        if gilt is not None:
            for lvl, name in (gilt if isinstance(gilt, list) else [gilt]):
                hf = H.reshape(-1)[f].mean(1)
                m[hf > lvl] = mid(name)
        if mask is not None:
            keep = mask.reshape(-1)[f].all(1)
            f, m = f[keep], m[keep]
        used = np.unique(f)
        re = np.full(len(v), -1)
        re[used] = np.arange(len(used))
        p = Part(v[used], re[f], None, m)
        p.uv = p.v[np.maximum(p.f, 0)][..., :2].copy()
        lo = thin(p, tris)
        # Shading normals and hollows come from the full picture, not from the thinned mesh.
        g = blur(H, 0.8)
        gy, gx = np.gradient(g, self.px)
        hollow = np.clip(1 - np.maximum(0, blur(H, 0.045 / self.px) - H) / 0.03, 0.25, 1)
        i = np.clip(((lo.v[:, 0] + self.w / 2) / self.px).round().astype(int), 0, self.nx - 1)
        j = np.clip(((lo.v[:, 1] + self.h / 2) / self.px).round().astype(int), 0, self.ny - 1)
        n = np.stack([-gx[j, i], -gy[j, i], np.ones(len(i))], 1)
        lo.n = n / np.linalg.norm(n, axis=1, keepdims=True)
        lo.m[:, 0] = hollow[j, i]
        return lo


def blur(a, sigma):
    if sigma < 0.3:
        return a
    r = int(math.ceil(sigma * 2.5))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        p = np.pad(a, [(r, r) if x == ax else (0, 0) for x in (0, 1)], mode='edge')
        c = np.zeros_like(a)
        for i, w in enumerate(k):
            c += w * np.take(p, np.arange(i, i + a.shape[ax]), ax)
        a = c
    return a


def spline(pts, n=60):
    """Catmull-Rom through the points."""
    P = np.asarray(pts, np.float64)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    k = len(P) - 3
    t = np.linspace(0, k - 1e-9, n)
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = P[i], P[i + 1], P[i + 2], P[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def glyph_mask(text, size, px, font='/C:/Windows/Fonts/simkai.ttf', spacing=1.05, grow=0.0):
    """Characters as a picture (True inside), one row, `size` metres tall; and its width and height in metres."""
    polys = glyph_tris(text, size, font, spacing)
    v, t = polys
    w = size * spacing * len(text)
    nx, ny = int(w / px) + 1, int(size * 1.1 / px) + 1
    out = np.zeros((ny, nx), bool)
    X = np.linspace(-w / 2, w / 2, nx)
    Y = np.linspace(-size * 0.55, size * 0.55, ny)
    for a, b, c in v[t][:, :, :2]:
        lo, hi = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
        i0, i1 = np.searchsorted(X, lo[0]), np.searchsorted(X, hi[0], 'right')
        j0, j1 = np.searchsorted(Y, lo[1]), np.searchsorted(Y, hi[1], 'right')
        if i0 >= i1 or j0 >= j1:
            continue
        px_, py_ = X[i0:i1][None], Y[j0:j1][:, None]
        e = lambda p, q: (q[0] - p[0]) * (py_ - p[1]) - (q[1] - p[1]) * (px_ - p[0])
        s = np.stack([e(a, b), e(b, c), e(c, a)])
        out[j0:j1, i0:i1] |= (s >= -1e-12).all(0) | (s <= 1e-12).all(0)
    return out, X, Y


def glyph_tris(text, size, font='/C:/Windows/Fonts/simkai.ttf', spacing=1.05, extrude_=0.0, bevel=0.0, res=5, bold=0.0):
    """Outline text as triangles, each character centred in its own square, the row centred on the origin."""
    fnt = bpy.data.fonts.load(font, check_existing=True)
    vs, ts, at = [], [], 0
    for i, ch in enumerate(text):
        cu = bpy.data.curves.new('glyph', 'FONT')
        cu.font = fnt
        cu.body = ch
        cu.size = 1.0
        cu.resolution_u = res
        cu.extrude = extrude_ / size
        cu.bevel_depth = bevel / size
        cu.bevel_resolution = 0
        cu.offset = bold / size
        ob = bpy.data.objects.new('glyph', cu)
        bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = ob.evaluated_get(dg).to_mesh()
        p = from_mesh(me, 0)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        lo, hi = p.v.min(0), p.v.max(0)
        k = size / max(hi[0] - lo[0], hi[1] - lo[1], 0.75)
        v = (p.v - np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0])) * k
        v[:, 0] += (i - (len(text) - 1) / 2) * size * spacing
        vs.append(v)
        ts.append(p.f[:, :3] + at)
        at += len(v)
    return np.concatenate(vs), np.concatenate(ts)


def distance_in(mask, px, reach):
    """Distance to the edge from inside a picture, in metres, up to `reach`."""
    r = int(math.ceil(reach / px))
    d = np.where(mask, reach, 0.0)
    pad = np.pad(mask, r, mode='edge')
    ny, nx = mask.shape
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            L = math.hypot(dx, dy) * px
            if L >= reach or (dx == 0 and dy == 0):
                continue
            out = ~pad[r + dy:r + dy + ny, r + dx:r + dx + nx]
            d = np.where(mask & out, np.minimum(d, L), d)
    return d


def many(part, M, masks=None):
    """Copies of a Part at many places, as one Part. M: (n, 4, 4). masks: (n, 4) replaces the masks per copy (nan keeps)."""
    M = np.asarray(M, np.float64)
    n = len(M)
    if n == 0:
        return None
    k = len(part.v)
    v = np.einsum('tij,vj->tvi', M[:, :3, :3], part.v) + M[:, None, :3, 3]
    f = np.where(part.f[None] >= 0, part.f[None] + (np.arange(n) * k)[:, None, None], -1).reshape(-1, 4)
    m = np.tile(part.m, (n, 1))
    if masks is not None:
        mm = np.repeat(np.asarray(masks, np.float64), k, 0)
        m = np.where(np.isfinite(mm), mm, m)
    uv = np.tile(part.uv, (n, 1, 1))
    jitter = np.random.default_rng(n * 7 + k).random((n, 1, 2)) * 3
    uv = uv + np.repeat(np.repeat(jitter, len(part.f), 0), 4, 1)
    return Part(v.reshape(-1, 3), f, uv, np.tile(part.mat, n), m)


def frames(o, x, z):
    """Placements from origins, x directions and approximate up directions, all (n, 3)."""
    x = x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-12)
    y = np.cross(z, x)
    y /= np.maximum(np.linalg.norm(y, axis=1, keepdims=True), 1e-12)
    z = np.cross(x, y)
    M = np.zeros((len(o), 4, 4))
    M[:, :3, 0], M[:, :3, 1], M[:, :3, 2], M[:, :3, 3], M[:, 3, 3] = x, y, z, o, 1
    return M


def drop(part, keep):
    part.f, part.uv, part.mat = part.f[keep], part.uv[keep], part.mat[keep]
    return part


def report(col):
    """What a collection costs."""
    obs = [o for o in collection(col).objects if o.type == 'MESH']
    me = {}
    for o in obs:
        me.setdefault(o.data.name, [sum(max(1, p.loop_total - 2) for p in o.data.polygons), 0])[1] += 1
    placed = sum(t * n for t, n in me.values())
    print(f'{col}: {len(me)} meshes {sum(t for t, _ in me.values())} unique tris, {len(obs)} objects, {placed} placed')
    for k, (t, n) in sorted(me.items(), key=lambda kv: -kv[1][0])[:14]:
        print(f'   {k}: {t} x{n}')
