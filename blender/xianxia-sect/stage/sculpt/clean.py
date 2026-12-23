"""Cleans a raw shape from the model: loose bits off, straight, centred, real size, thinned, soft normals kept.

    python clean.py <piece|all>        reads pieces.json; writes /root/ai/clean/<piece>.npz for finish.py

Needs numpy, scipy, trimesh, scikit-image and fast-simplification (/root/ai/cl on the box). The thinned mesh keeps the normals of the full one, so 100 000 triangles
still shade like four million.
"""
import json
import os
import sys

import fast_simplification
import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
PIECES = json.load(open(os.path.join(HERE, 'pieces.json')))


def drop_loose(v, f, share):
    """Keep only the parts that hold at least this share of all triangles."""
    n = len(v)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]])
    _, label = connected_components(coo_matrix((np.ones(len(e), bool), (e[:, 0], e[:, 1])), (n, n)), False)
    lf = label[f[:, 0]]
    count = np.bincount(lf)
    keep = count[lf] >= share * len(f)
    f = f[keep]
    used = np.unique(f)
    back = np.full(n, -1)
    back[used] = np.arange(len(used))
    return v[used], back[f], int((count > 0).sum()), int((~keep).sum())


def smooth_normals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.stack([np.bincount(f.reshape(-1), np.repeat(c[:, k], 3), len(v)) for k in range(3)], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)


def turn(v, axis, degrees):
    a = np.radians(degrees)
    c, s = np.cos(a), np.sin(a)
    i, j = [(1, 2), (2, 0), (0, 1)][axis]
    out = v.copy()
    out[:, i], out[:, j] = c * v[:, i] - s * v[:, j], s * v[:, i] + c * v[:, j]
    return out


def side_lean(v):
    """The turn about the upright axis that makes left and right match best."""
    p = v[np.random.default_rng(0).choice(len(v), 6000, replace=False)]
    best = (1e9, 0.0)
    for spread, middle in ((12, 0.0), (2, None), (0.4, None)):
        m = best[1] if middle is None else middle
        for a in np.linspace(m - spread, m + spread, 13):
            q = turn(p, 2, a)
            q[:, 0] -= (np.percentile(q[:, 0], 1) + np.percentile(q[:, 0], 99)) / 2
            d = cKDTree(q).query(q * [-1, 1, 1])[0]
            best = min(best, (float(np.minimum(d, 0.1).mean()), float(a)))
    return best[1]


def place(v, n, turns, scale, move):
    for axis, a in turns:
        v, n = turn(v, axis, a), turn(n, axis, a)
    n = n / np.array(scale)
    return v * scale + move, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def drum(r, w, seed=0):
    """The stone drum itself: a thick disc standing on its rim, hollow faces to -x and +x for a medallion, two rings of nail heads."""
    g = np.random.default_rng(seed)
    side = [(0.0, w - 0.13), (r * 0.80, w - 0.13), (r * 0.84, w - 0.02), (r * 0.86, w), (r * 0.95, w), (r * 0.985, w - 0.02),
            (r, w - 0.05), (r * 1.012, w * 0.45), (r * 1.015, 0)]
    out = side + [(a, -b) for a, b in side[-2::-1]]
    # a point every centimetre or so along the profile, so the wear below has something to move
    pts = [out[0]]
    for a, b in zip(out, out[1:]):
        k = max(1, int(np.hypot(b[0] - a[0], b[1] - a[1]) / 0.02))
        pts += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(1, k + 1)]
    pts = np.array(pts)
    m = 150
    a = np.arange(m) * 2 * np.pi / m
    v = np.stack([np.repeat(pts[:, 1], m), np.outer(pts[:, 0], np.cos(a)).ravel(), np.outer(pts[:, 0], np.sin(a)).ravel()], 1)
    i, j = np.meshgrid(np.arange(len(pts) - 1), np.arange(m), indexing='ij')
    q = np.stack([i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]])
    # weather: slow swells and a few knocks on the rim
    k = g.normal(size=(24, 3)) * 5
    v += (np.sin(v @ k.T + g.uniform(0, 6.3, 24)).mean(1) * 0.006)[:, None] * np.sign(v) * [0.3, 1, 1]
    for _ in range(9):
        b = g.uniform(0, 2 * np.pi)
        c = np.array([g.choice([-1, 1]) * w, r * np.cos(b), r * np.sin(b)])
        d = np.linalg.norm(v - c, axis=1)
        v -= np.clip(1 - d / g.uniform(0.03, 0.08), 0, 1)[:, None] * 0.35 * (v - [0, 0, 0]) / r * 0.06
    vs, fs = [v], [f]
    ball = trimesh.creation.icosphere(subdivisions=1)
    count = 34
    for s in (-1, 1):
        for h in range(count):
            b = (h + 0.5 * (s > 0)) * 2 * np.pi / count
            if g.random() < 0.04:
                continue    # lost
            c = np.array([s * (w - 0.055), np.cos(b) * r * 1.004, np.sin(b) * r * 1.004])
            fs.append(ball.faces + sum(map(len, vs)))
            vs.append(ball.vertices * g.uniform(0.0165, 0.0195) + c)
    v, f = np.concatenate(vs), np.concatenate(fs)
    n = smooth_normals(v, f)
    if (n[:, 1] * v[:, 1] + n[:, 2] * v[:, 2]).mean() < 0:
        f, n = f[:, ::-1], -n
    return v, f, n


def weathered(sdf, lo, hi, voxel, seed, triangles, wear=0.012, chips=()):
    """Turns a distance field into old stone: slow swells, pitting, and bites out of it where `chips` says."""
    from scipy.ndimage import gaussian_filter
    from skimage.measure import marching_cubes
    g = np.random.default_rng(seed)
    ax = [np.arange(a - 3 * voxel, b + 3 * voxel, voxel) for a, b in zip(lo, hi)]
    X = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32)
    d = sdf(X)
    for scale, amount in ((0.16, 1.0), (0.05, 0.6)):
        n = gaussian_filter(g.normal(size=d.shape).astype(np.float32), scale / voxel, mode='wrap')
        d += n / n.std() * wear * amount * 0.5
    for x, y, z, r in chips:
        d = np.maximum(d, r - np.linalg.norm((X - [x, y, z]) * [1, 1, 0.8], axis=-1))
    d = gaussian_filter(d, 0.8)
    v, f, _, _ = marching_cubes(d, 0, spacing=(voxel,) * 3)
    v += [a[0] for a in ax]
    n = smooth_normals(v, f)
    # skimage winds towards the inside of a field that grows outwards
    s = sdf(v[::97] + n[::97] * voxel) - sdf(v[::97])
    if s.mean() < 0:
        f, n = f[:, ::-1], -n
    tv, tf = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=max(0, 1 - triangles / len(f)), agg=2)
    tv, tf = tv.astype(np.float64), tf.astype(np.int64)
    tn = n[cKDTree(v).query(tv)[1]]
    return tv, tf, tn


def slab(w, h, bar, thick, lip, seed=0):
    """The stone a relief is cut from: a plate w wide and h high (back at y = thick, foot at z = 0) with a raised border."""
    g = np.random.default_rng(seed)

    def box(X, c, half, r):
        q = np.abs(X - c) - (np.array(half) - r)
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r

    def field(X):
        d = box(X, [0, thick / 2, h / 2], [w / 2, thick / 2, h / 2], 0.02)
        for s in (-1, 1):
            d = np.minimum(d, box(X, [s * (w - bar) / 2, (thick - lip) / 2, h / 2], [bar / 2, (thick + lip) / 2, h / 2], 0.03))
            d = np.minimum(d, box(X, [0, (thick - lip) / 2, h / 2 + s * (h - bar) / 2], [w / 2, (thick + lip) / 2, bar / 2], 0.03))
        return d
    chips = []
    for _ in range(46):
        side = g.integers(4)
        a = g.uniform(-0.5, 0.5)
        x, z = [(a * w, 0), (a * w, h), (-w / 2, (a + 0.5) * h), (w / 2, (a + 0.5) * h)][side]
        r = 0.02 + 0.075 * g.random() ** 3
        chips.append((x + g.normal(0, 0.01), -lip + g.uniform(-0.01, 0.02), z + g.normal(0, 0.01), r))
    return weathered(field, [-w / 2, -lip, 0], [w / 2, thick, h], 0.0125, seed, 24000, 0.008, chips)


def lathe(profile, m=220, step=0.02):
    """A turned body round z from [radius, height] points, bottom to top."""
    pts = [profile[0]]
    for a, b in zip(profile, profile[1:]):
        k = max(1, int(np.hypot(b[0] - a[0], b[1] - a[1]) / step))
        pts += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(1, k + 1)]
    pts = np.array(pts, float)
    for _ in range(2):    # round the corners a little
        pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
    a = np.arange(m) * 2 * np.pi / m
    v = np.stack([np.outer(pts[:, 0], np.cos(a)).ravel(), np.outer(pts[:, 0], np.sin(a)).ravel(), np.repeat(pts[:, 1], m)], 1)
    i, j = np.meshgrid(np.arange(len(pts) - 1), np.arange(m), indexing='ij')
    q = np.stack([i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return v, f, smooth_normals(v, f)


def hoop(points, r, m=18):
    """A round bar along the points (a handle)."""
    p = np.array(points, float)
    for _ in range(3):    # corner cutting makes the curve
        a, b = p[:-1], p[1:]
        p = np.concatenate([p[:1], np.stack([a * 0.75 + b * 0.25, a * 0.25 + b * 0.75], 1).reshape(-1, 3), p[-1:]])
    d = np.gradient(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.cross(d, [1.0, 0, 0])
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    up = np.cross(d, side)
    a = np.arange(m) * 2 * np.pi / m
    v = (p[:, None] + r * (np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * up[:, None])).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(len(p) - 1), np.arange(m), indexing='ij')
    q = np.stack([i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    n = smooth_normals(v, f)
    if ((v - np.repeat(p, m, 0)) * n).sum(1).mean() < 0:
        f, n = f[:, ::-1], -n
    return v, f, n


def wrapped(v, f, profile, z0, z1, count, k, sink):
    """Lays a flat relief (front to -y) round a turned body as plate k of `count`."""
    lo, hi = v.min(0), v.max(0)
    pr = np.array(profile, float)
    o = np.argsort(pr[:, 1])
    z = z0 + (v[:, 2] - lo[2]) / (hi[2] - lo[2]) * (z1 - z0)
    grow = (z1 - z0) / (hi[2] - lo[2])
    r = np.interp(z, pr[o, 1], pr[o, 0]) + (np.percentile(v[:, 1], 97) - v[:, 1]) * grow - sink
    a = -np.pi / 2 + 2 * np.pi / count * (k + (v[:, 0] - (lo[0] + hi[0]) / 2) / (hi[0] - lo[0]))
    w = np.stack([r * np.cos(a), r * np.sin(a), z], 1)
    n = smooth_normals(w, f)
    out = np.stack([np.cos(a), np.sin(a), a * 0], 1)
    if (n * out).sum(1).mean() < 0:
        f, n = f[:, ::-1], -n
    return w, f, n


def joined(name, p):
    """A piece put together from cleaned parts and the drum above: each part keeps its own detail."""
    vs, fs, ns, at = [], [], [], 0
    for q in p['join']:
        if 'drum' in q:
            v, f, n = drum(*q['drum'])
        elif 'lathe' in q:
            v, f, n = lathe(q['lathe'])
        elif 'slab' in q:
            v, f, n = slab(*q['slab'])
        elif 'hoop' in q:
            v, f, n = hoop(q['hoop'], q['bar'])
        else:
            z = np.load(f"/root/ai/clean/{q['part']}.npz")
            v, f, n = z['v'].astype(np.float64), z['f'].astype(np.int64), z['n'].astype(np.float64)
        if 'behind' in q:    # a relief only needs its front: drop what lies deeper than this
            keep = (v[f][:, :, 1] < q['behind']).any(1)
            f = f[keep]
            used, f = np.unique(f, return_inverse=True)
            v, n, f = v[used], n[used], f.reshape(-1, 3)
        if 'fit' in q:    # stretch to these limits per axis, then set the nearest point at y = front
            lo, hi = v.min(0), v.max(0)
            s = np.ones(3)
            m = np.zeros(3)
            for i, span in enumerate(q['fit']):
                if span:
                    s[i] = (span[1] - span[0]) / (hi[i] - lo[i])
                    m[i] = span[0] - lo[i] * s[i]
            s[1] = (s[0] + s[2]) / 2 * q.get('depth', 1)
            m[1] = q['front'] - lo[1] * s[1]
            v, n = v * s + m, n / s
            n /= np.linalg.norm(n, axis=1, keepdims=True)
        if 'wrap' in q:
            w = q['wrap']
            copies = [wrapped(v, f, w['profile'], *w['z'], w['count'], k, w.get('sink', 0.01)) for k in range(w['count'])]
        else:
            copies = [(v, f, n)]
        for v, f, n in copies:
            for r in range(q.get('ring', 1)):    # ring: that many, evenly round the upright axis
                w, m = place(v, n, q.get('turn', []), q.get('scale', 1), q.get('move', [0, 0, 0]))
                a = 360 / q.get('ring', 1) * r
                vs.append(turn(w, 2, a)), ns.append(turn(m, 2, a)), fs.append(f + at)
                at += len(v)
    v, f, n = np.concatenate(vs), np.concatenate(fs), np.concatenate(ns)
    k = p['height'] / (v[:, 2].max() - v[:, 2].min()) if 'height' in p else 1
    v = (v - [0, 0, v[:, 2].min()]) * k
    np.savez(f'/root/ai/clean/{name}.npz', v=v.astype(np.float32), f=f.astype(np.int32), n=n.astype(np.float32))
    print(f'JOINED {name}: {len(f)} triangles, size {np.round(v.max(0) - v.min(0), 2).tolist()}', flush=True)


def one(name):
    p = PIECES[name]
    if 'join' in p:
        return joined(name, p)
    m = trimesh.load(p['from'], process=False)
    v = np.asarray(m.vertices, np.float64)
    f = np.asarray(m.faces, np.int64)
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)     # y up to z up, front to -y
    v, f, parts, gone = drop_loose(v, f, p.get('loose', 0.01))
    if 'keep' in p:    # shares of the whole box per axis, to cut a stub or a ragged border away
        lo, hi = v.min(0), v.max(0)
        c = (v[f].mean(1) - lo) / (hi - lo)
        k = np.array(p['keep'])
        f = f[((c >= k[:, 0]) & (c <= k[:, 1])).all(1)]
        used, f = np.unique(f, return_inverse=True)
        v, f = v[used], f.reshape(-1, 3)
        v, f, _, _ = drop_loose(v, f, p.get('loose', 0.01))
    v = turn(v, 2, p.get('yaw', 0))
    if p.get('even'):
        a = side_lean(v)
        v = turn(v, 2, a)
        print(f'  turned {a:.1f} degrees to stand square')
    v = turn(v, 0, p.get('pitch', 0))
    v = turn(v, 1, p.get('roll', 0))
    if p.get('mirror'):
        v, f = v * [-1, 1, 1], f[:, ::-1]
    lo, hi = v.min(0), v.max(0)
    if 'height' in p:
        k = p['height'] / (hi[2] - lo[2])
    else:
        k = p['width'] / (hi[0] - lo[0])
    v = (v - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * k
    v *= p.get('stretch', [1, 1, 1])
    n = smooth_normals(v, f)
    if np.einsum('ij,ij->i', n, v - v.mean(0)).mean() < 0:
        f, n = f[:, ::-1], -n
    want = p.get('triangles', 120000)
    tv, tf = v.astype(np.float32), f.astype(np.int32)
    while len(tf) > want * 1.02:
        cut = max(want, len(tf) // 6)
        tv, tf = fast_simplification.simplify(tv, tf, target_reduction=1 - cut / len(tf), agg=2)
        if len(tf) > cut * 1.2:
            break
    flat = p.get('foot')
    if flat:    # press the lowest few centimetres into one plane so it sits on the ground
        low = tv[:, 2] < flat
        tv[low, 2] = 0
    # the normal of the full mesh around each kept point, taken from the near ones that face the same way
    near = cKDTree(v)
    own = smooth_normals(tv.astype(np.float64), tf)
    d, i = near.query(tv, k=12, workers=6)
    same = np.einsum('ijk,ik->ij', n[i], own) > 0.2
    tn = (n[i] * same[..., None]).sum(1)
    size = np.linalg.norm(tn, axis=1, keepdims=True)
    tn = np.where(size > 1e-6, tn / np.maximum(size, 1e-9), own)
    lo, hi = tv.min(0), tv.max(0)
    e = np.sort(np.concatenate([tf[:, [0, 1]], tf[:, [1, 2]], tf[:, [2, 0]]]), 1)
    _, uses = np.unique(e, axis=0, return_counts=True)
    os.makedirs('/root/ai/clean', exist_ok=True)
    np.savez(f'/root/ai/clean/{name}.npz', v=tv, f=tf, n=tn.astype(np.float32))
    print(f'CLEAN {name}: {len(f)} -> {len(tf)} triangles, {parts} parts ({gone} loose triangles dropped), '
          f'{int((uses != 2).sum())} open or crossed edges, size {np.round(hi - lo, 2).tolist()}', flush=True)


if __name__ == '__main__':
    for name in PIECES if sys.argv[1] == 'all' else sys.argv[1].split(','):
        one(name)
