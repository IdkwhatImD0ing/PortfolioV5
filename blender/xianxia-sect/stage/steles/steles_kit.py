"""What the stele forest and the formation share on top of terrace/kit.py: sculpture put together from closed bodies,
cut letters, the frame of a stop's own plan, pieces cropped from finished sculpts, and the export.

Everything is built in the stop's own plan (x right, y away from the entrance, z up from its ground) and carried into
the world at the very end by place().
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(STAGE, 'terrace'), STAGE]
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt

import kit as K
from kit import Geo, R, S, T, TAU, fbm, frame, noise, rng, smooth, unit
from steles_raw import raw_mesh

FONT = os.path.join(STAGE, 'in', 'steles', 'simkai.ttf')
# STOPS of client/src/stage/scene/layout.ts, in Blender axes.
STOPS = {'steles': ((5, 905, 185), 40.6), 'formation': ((65, 1195, 220), -51.7)}
LOOK = {
    'marble': (0.5, 0.49, 0.45), 'jade': (0.12, 0.3, 0.2), 'bamboo': (0.3, 0.25, 0.15), 'verdigris': (0.1, 0.2, 0.17), 'basalt': (0.05, 0.05, 0.05),
    'molten': (1.0, 0.3, 0.05), 'old_paper': (0.5, 0.4, 0.25), 'cloth_white': (0.6, 0.6, 0.55), 'cloth_blue': (0.04, 0.08, 0.2), 'cloth_gold': (0.5, 0.31, 0.1),
    'carved_red': (0.3, 0.04, 0.03), 'gold_leaf': (0.7, 0.5, 0.2), 'glyph_gold': (1.0, 0.66, 0.24), 'glyph_jade': (0.25, 1.0, 0.72), 'glyph_cyan': (0.25, 0.85, 1.0),
    'glyph_blue': (0.22, 0.42, 1.0), 'glyph_violet': (0.62, 0.32, 1.0), 'glyph_crimson': (1.0, 0.16, 0.12), 'glyph_amber': (1.0, 0.5, 0.12),
}
K.LOOK.update(LOOK)


def base_of(stop):
    at, yaw = STOPS[stop]
    return T(*at) @ R('Z', yaw)


# ---------------------------------------------------------------- closed bodies melted into one sculpture
def mesh_of(v, t):
    me = bpy.data.meshes.new('work')
    me.from_pydata(np.asarray(v, float).tolist(), [], np.asarray(t).tolist())
    me.update()
    return me


def arrays(ob):
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3).astype(float), t.reshape(-1, 3).astype(np.int64)


def run_mods(v, t, *mods):
    ob = bpy.data.objects.new('work', mesh_of(v, t))
    bpy.context.scene.collection.objects.link(ob)
    for kind, kw in mods:
        m = ob.modifiers.new(kind, kind)
        for k, x in kw.items():
            setattr(m, k, x)
    out = arrays(ob)
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return out


def thin(v, t, count):
    """The same shape with about count triangles."""
    if len(t) <= count:
        return v, t
    return run_mods(v, t, ('DECIMATE', dict(ratio=count / len(t))))


def fuse(parts, voxel, soften=2, count=None, shape=None):
    """Melts closed bodies [(v, faces)] into one skin. shape(v) may push the fine skin about before it is thinned."""
    vs, ts, n = [], [], 0
    for v, f in parts:
        f = np.asarray(f)
        if f.shape[1] == 4:
            f = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        vs.append(np.asarray(v, float))
        ts.append(f + n)
        n += len(v)
    mods = [('REMESH', dict(mode='VOXEL', voxel_size=voxel, adaptivity=0.0))]
    if soften:
        mods.append(('SMOOTH', dict(factor=0.5, iterations=soften)))
    v, t = run_mods(np.concatenate(vs), np.concatenate(ts), *mods)
    if shape is not None:
        v = shape(v)
    return thin(v, t, count) if count else (v, t)


def ball(c, r, turn=None, n=20):
    """An egg: centre, three radii."""
    r = np.broadcast_to(np.asarray(r, float), (3,))
    a = np.linspace(0, math.pi, n // 2 + 1)
    prof = np.stack([np.sin(a), -np.cos(a)], 1)
    prof[0, 0] = prof[-1, 0] = 1e-3
    v, q, _, _, _ = K.lathe(prof, n)
    m = np.eye(4) if turn is None else turn
    v = K.move(v * r, m) + np.asarray(c, float)
    return v, q


def limb(pts, rad, sides=14, squash=None):
    """A closed tube through points, smoothed."""
    p = np.asarray(pts, float)
    k = np.linspace(0, 1, len(p))
    u = np.linspace(0, 1, max(8, len(p) * 5))
    from numpy.polynomial import polynomial  # noqa: F401  (keeps the import cheap when unused)
    q = np.stack([catmull(k, p[:, i], u) for i in range(3)], 1)
    r = np.interp(u, k, np.broadcast_to(np.asarray(rad, float), (len(p),)))
    v, f, t, _, _ = K.tube(q, r, sides, True, squash=squash)
    f = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]], t])
    return v, f


def catmull(k, y, u):
    i = np.clip(np.searchsorted(k, u, side='right') - 1, 0, len(k) - 2)
    h = k[i + 1] - k[i]
    s = (u - k[i]) / h
    m = np.gradient(y, k)
    return (2 * s ** 3 - 3 * s ** 2 + 1) * y[i] + (s ** 3 - 2 * s ** 2 + s) * h * m[i] + (-2 * s ** 3 + 3 * s ** 2) * y[i + 1] + (s ** 3 - s ** 2) * h * m[i + 1]


def crop(name, keep, count=None):
    """Part of a finished sculpt: keep(v) says which points stay."""
    v, t, _ = raw_mesh(name)
    k = keep(v)
    t = t[k[t].all(1)]
    used = np.unique(t)
    to = np.zeros(len(v), np.int64)
    to[used] = np.arange(len(used))
    v, t = v[used], to[t]
    return thin(v, t, count) if count else (v, t)


def lids(v, t):
    """Closes the open rims of a cropped piece towards their middles, so it can be melted."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    key = np.sort(e, 1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    rim = e[cnt[inv.reshape(-1)] == 1]
    if not len(rim):
        return v, t
    nxt = {}
    for a, b in rim:
        nxt.setdefault(int(b), []).append(int(a))
    vs, ts = [v], [t]
    n = len(v)
    left = set(nxt)
    while left:
        s = left.pop()
        loop = [s]
        c = nxt[s][0]
        while c in left:
            left.discard(c)
            loop.append(c)
            c = nxt[c][0]
        if len(loop) < 3:
            continue
        i = np.array(loop)
        vs.append(v[i].mean(0)[None])
        ts.append(np.stack([i, np.roll(i, -1), i * 0 + n], 1))
        n += 1
    return np.concatenate(vs), np.concatenate(ts)


# ---------------------------------------------------------------- cut letters
_glyphs = {}


def _loops(v, rim):
    nxt = {}
    for a, b in rim:
        nxt.setdefault(int(a), []).append(int(b))
    out = []
    while nxt:
        s = next(iter(nxt))
        loop, c = [], s
        while c in nxt:
            loop.append(c)
            n = nxt[c].pop()
            if not nxt[c]:
                del nxt[c]
            c = n
        if len(loop) > 2:
            out.append(v[loop])
    return out


def _fewer(p, tol):
    """Drops the points of a closed outline that lie within tol of a straight line between their neighbours."""
    def walk(q):
        if len(q) < 3:
            return q[:-1]
        d = q[-1] - q[0]
        ln = np.linalg.norm(d)
        e = np.abs(d[0] * (q[1:-1, 1] - q[0, 1]) - d[1] * (q[1:-1, 0] - q[0, 0])) / ln if ln > 1e-9 else np.linalg.norm(q[1:-1] - q[0], axis=1)
        i = int(e.argmax()) + 1
        return q[:1] if e[i - 1] < tol else np.vstack([walk(q[:i + 1]), walk(q[i:])])
    k = int(np.linalg.norm(p - p[0], axis=1).argmax())
    q = np.vstack([p, p[:1]])
    return np.vstack([walk(q[:k + 1]), walk(q[k:])])


def outline(ch, fat=0.012, tol=0.011):
    """One character: flat points (its box centred on 0, 1 high), triangles that fill it, and its rim as directed edges.
    tol is how far its outline may stray, as a share of its height."""
    key = (ch, fat, tol)
    if key in _glyphs:
        return _glyphs[key]
    f = bpy.data.fonts.get(os.path.basename(FONT)) or bpy.data.fonts.load(FONT)
    c = bpy.data.curves.new('glyph', 'FONT')
    c.body, c.font, c.size, c.resolution_u, c.offset = ch, f, 1.0, 3, fat
    ob = bpy.data.objects.new('glyph', c)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    v = np.array([x.co[:2] for x in me.vertices])
    t = np.array([x.vertices for x in me.loop_triangles])
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    _, first, inv = np.unique(np.round(v, 4), axis=0, return_index=True, return_inverse=True)
    v, t = v[first], inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    turn = lambda v, t: np.where((np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) < 0)[:, None], t[:, ::-1], t)

    def rims(t):
        e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
        _, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True)
        return e[cnt[inv.reshape(-1)] == 1]
    v = (v - (v.min(0) + v.max(0)) / 2) / 0.92
    t = turn(v, t)
    loops = [_fewer(p, tol) for p in _loops(v, rims(t))]
    loops = [p for p in loops if len(p) > 2]
    pts, edges, n = [], [], 0
    for p in loops:
        i = np.arange(len(p)) + n
        pts.append(p)
        edges.append(np.stack([i, np.roll(i, -1)], 1))
        n += len(p)
    pts, edges = np.concatenate(pts), np.concatenate(edges)
    ov, _, of, _, _, _ = delaunay_2d_cdt([Vector(p) for p in pts], [tuple(int(i) for i in e) for e in edges], [], 1, 1e-6)
    ov, of = np.array([x[:] for x in ov]), np.array([x[:3] for x in of])
    of = of[in_rims(ov[of].mean(1), pts[edges[:, 0]], pts[edges[:, 1]])]
    of = turn(ov, of)
    _glyphs[key] = (ov, of, rims(of))
    return _glyphs[key]


def in_rims(p, a, b):
    y0, y1 = a[None, :, 1], b[None, :, 1]
    cr = (y0 > p[:, 1:2]) != (y1 > p[:, 1:2])
    xs = a[None, :, 0] + (p[:, 1:2] - y0) / np.where(np.abs(y1 - y0) < 1e-12, 1e-12, y1 - y0) * (b[None, :, 0] - a[None, :, 0])
    return (np.sum(cr & (xs > p[:, 0:1]), 1) % 2) == 1


def columns(text_cols, x0, z0, size, pitch, gap):
    """Places columns of characters, the first at the right, each from the top down: [(char, x, z, size)]."""
    return [(ch, x0 - i * gap, z0 - k * pitch, size) for i, col in enumerate(text_cols) for k, ch in enumerate(col)]


def cut_face(g, w, h, marks, depth, mat, glow, step=0.3, tint=1.0, fat=0.012, warp=None, both=1.0, hole=None):
    """A standing face w wide (x) and h high (z from 0), looking to -y at y 0, with the characters of marks
    [(char, x, z, size)] cut depth deep into it, the glow material at the bottom of the cuts. warp(v) bends it all."""
    P, E, n = [], [], 0
    gv, gt, ge = [], [], []
    m = 0
    for ch, x, z, s in marks:
        v, t, rim = outline(ch, fat)
        gv.append(v * s + [x, z])
        gt.append(t + m)
        ge.append(rim + m)
        m += len(v)
    nx, nz = max(1, round(w / step)), max(1, round(h / step))
    bx = np.linspace(-w / 2, w / 2, nx + 1)
    bz = np.linspace(0, h, nz + 1)
    ring = np.array([[x, 0] for x in bx[:-1]] + [[w / 2, z] for z in bz[:-1]] + [[x, h] for x in bx[:0:-1]] + [[-w / 2, z] for z in bz[:0:-1]])
    gx, gz = np.meshgrid(bx[1:-1], bz[1:-1], indexing='ij')
    inner = np.stack([gx.ravel(), gz.ravel()], 1)
    G = np.concatenate(gv) if gv else np.zeros((0, 2))
    GE = np.concatenate(ge) if ge else np.zeros((0, 2), int)
    GT = np.concatenate(gt) if gt else np.zeros((0, 3), int)
    pts = np.concatenate([G, ring, inner])
    r = np.arange(len(ring)) + len(G)
    edges = np.concatenate([GE, np.stack([r, np.roll(r, -1)], 1)])
    ov, oe, of, _, _, _ = delaunay_2d_cdt([Vector(p) for p in pts], [tuple(int(i) for i in e) for e in edges], [], 1, 1e-5)
    ov = np.array([v[:] for v in ov])
    of = np.array([f[:3] for f in of])
    c = ov[of].mean(1)
    inside = np.zeros(len(of), bool)
    # A face lies in a letter when its middle does: count crossings with the letters' own rims, letter by letter.
    for v, e in zip(gv, ge):
        lo, hi = v.min(0), v.max(0)
        near = np.nonzero(((c > lo) & (c < hi)).all(1))[0]
        if not len(near):
            continue
        base = e.min()
        a, b = v[e[:, 0] - base], v[e[:, 1] - base]
        inside[near] |= in_rims(c[near], a, b)
    of = of[~inside]
    area = np.cross(ov[of[:, 1]] - ov[of[:, 0]], ov[of[:, 2]] - ov[of[:, 0]])
    of[area < 0] = of[area < 0][:, ::-1]
    if hole is not None:
        of = of[~hole(ov[of].mean(1))]
    bend = warp or (lambda v: v)
    up = lambda p, y: np.stack([p[:, 0], np.full(len(p), y), p[:, 1]], 1)
    g.add(bend(up(ov, 0.0)), None, of, mat, tint=tint)
    if len(G):
        g.add(bend(up(G, depth)), None, GT, glow, tint=both)
        k = len(GE)
        wall = np.concatenate([up(G, 0.0), up(G, depth)])
        q = np.stack([GE[:, 1], GE[:, 0], GE[:, 0] + len(G), GE[:, 1] + len(G)], 1)
        t2 = np.concatenate([np.full((len(G), 3), 0.03), np.full((len(G), 3), 0.55)]) * both
        g.add(bend(wall), q, None, glow, tint=t2)
    return g


def lay_letters(g, marks, mat, tint=1.0, fat=0.012, tol=0.02, m=None, y=-0.002):
    """Characters as thin inlay on a face that looks to -y: for text nobody reads from nearer than ten metres."""
    for ch, x, z, s in marks:
        v, t, _ = outline(ch, fat, tol)
        v = v * s + [x, z]
        p = np.stack([v[:, 0], np.full(len(v), y), v[:, 1]], 1)
        g.add(K.move(p, m) if m is not None else p, None, t, mat, tint=tint)
    return g


# ---------------------------------------------------------------- finishing
def place(stop, colls):
    b = Matrix(base_of(stop).tolist())
    for c in colls:
        for ob in c.objects:
            ob.matrix_world = b @ ob.matrix_world
            if 'lit' in ob:
                del ob['lit']


def export(stop, packs, lamps=None):
    """packs: {pack name: collection}. Lamps are [(plan position, dict)]."""
    import export_raw
    out = os.path.join(STAGE, 'out', stop)
    os.makedirs(out, exist_ok=True)
    for name, c in packs.items():
        export_raw.write([o for o in c.objects if o.type == 'MESH'], os.path.join(out, name))
    if lamps is not None:
        b = base_of(stop)
        page = lambda p: [round(float(x), 3) for x in (p[0], p[2], -p[1])]
        json.dump([{'position': page(b[:3, :3] @ np.asarray(p, float) + b[:3, 3]), **k} for p, k in lamps], open(os.path.join(out, 'lamps.json'), 'w'))
    sizes = {}
    for c in packs.values():
        for o in c.objects:
            sizes[o.data.name] = sizes.get(o.data.name, 0) + 1
    big = sorted(((sum(len(p.vertices) - 2 for p in bpy.data.meshes[n].polygons), n, k) for n, k in sizes.items()), reverse=True)
    print('unique', sum(b[0] for b in big), 'placed', sum(k for _, _, k in big), big[:22])


def tick(g, m, size, mat, tint=1.0):
    """A small raised mark: five plain faces of a box size wide, long and high, its foot at the origin of m."""
    a, b, h = size[0] / 2, size[1] / 2, size[2]
    v = np.array([[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [-a * 0.8, -b * 0.92, h], [a * 0.8, -b * 0.92, h], [a * 0.8, b * 0.92, h], [-a * 0.8, b * 0.92, h]])
    g.add(K.move(v, m), [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], None, mat, tint=tint)


def open_air(names, least=0.85):
    """Thin things that lie on others were baked too dark where a sheet of them was measured inside a stone."""
    for me in bpy.data.meshes:
        at = me.color_attributes.get('masks')
        if at is None or not me.name.startswith(names):
            continue
        k = np.empty(len(at.data) * 4, np.float32)
        at.data.foreach_get('color', k)
        k[0::4] = np.maximum(k[0::4], least)
        at.data.foreach_set('color', k)


def geo_of(v, t, mat, tint=1.0, grow=0.0, soak=0.0):
    t = np.asarray(t)
    return Geo().add(v, t if t.shape[1] == 4 else None, t if t.shape[1] == 3 else None, mat, tint=tint, grow=grow, soak=soak)
