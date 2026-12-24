"""What the qi wheel left on the ground when the relics were taken off their chains: a ring of 24 cut runes round the
channel, eight stones that straddle it, and the crumbs of rock the wheel has lifted off the paving.

The ring is a geomancer's compass, the 24 mountains, laid to the true north of the sect. The stones carry the first line of
Jia Yi's rhapsody on the owl: heaven and earth are the furnace, creation is the smith. Both are read from outside, the way
the wheel turns. The light in the cuts follows the relics (client/src/stage/wgsl/surface.ts, runLight).

    box.sh run forge/qi.py       then from client/: node scripts/stage/forge-qi.mjs"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

fresh()
import export_raw
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

C = Coll('qi')
g = np.random.default_rng(88)
MOUNTAINS = '子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬'
VERSE = '天地為爐造化為工'
BAND = (14.86, 16.16)


def rims(ch, size, fat):
    """A character, flat, its middle at 0: points, triangles and directed rims."""
    v, t = kit.glyph_tris(ch, size, res=2, bold=fat)
    v = v[:, :2]
    _, first, inv = np.unique(np.round(v, 4), axis=0, return_index=True, return_inverse=True)
    v, t = v[first], inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    side = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    t = t[np.abs(side) > 1e-9]
    side = side[np.abs(side) > 1e-9]
    t[side < 0] = t[side < 0][:, ::-1]
    t = t[np.unique(np.sort(t, 1), axis=0, return_index=True)[1]]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    _, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True)
    return v, t, e[cnt[inv.reshape(-1)] == 1]


def in_rims(p, a, b):
    y0, y1 = a[None, :, 1], b[None, :, 1]
    cr = (y0 > p[:, 1:2]) != (y1 > p[:, 1:2])
    xs = a[None, :, 0] + (p[:, 1:2] - y0) / np.where(np.abs(y1 - y0) < 1e-12, 1e-12, y1 - y0) * (b[None, :, 0] - a[None, :, 0])
    return (np.sum(cr & (xs > p[:, 0:1]), 1) % 2) == 1


def engraved(outline, marks, deep, mat, thick, bevel=0.03, seed=0, tint=1.0):
    """A plate in x-y, its face at z = 0, with marks cut into it: [(points, triangles, rims, light, dye)]. outline: anticlockwise."""
    o = np.asarray(outline, float)
    n = len(o)
    inn = offset(o, bevel)
    pts, edges, at = [inn], [np.stack([np.arange(n), (np.arange(n) + 1) % n], 1)], n
    for v, t, e, _, _ in marks:
        pts.append(v)
        edges.append(e + at)
        at += len(v)
    lo, hi = inn.min(0), inn.max(0)
    X, Y = np.meshgrid(np.arange(lo[0] + 0.2, hi[0], 0.42), np.arange(lo[1] + 0.2, hi[1], 0.42), indexing='ij')
    grid = np.stack([X.ravel(), Y.ravel()], 1)
    grid = grid[in_rims(grid, offset(o, bevel + 0.05), np.roll(offset(o, bevel + 0.05), -1, 0))]
    cut_ = np.concatenate([m[0] for m in marks])
    n_all = 0
    grid = grid[np.linalg.norm(grid[:, None] - cut_[None], axis=2).min(1) > 0.05]
    allp, alle = np.concatenate(pts + [grid]), np.concatenate(edges)
    ov, _, of, _, _, _ = delaunay_2d_cdt([Vector(q) for q in allp], [tuple(int(k) for k in e) for e in alle], [], 1, 1e-5)
    ov, of = np.array([q[:] for q in ov]), np.array([q[:3] for q in of])
    for v, t, e, _, _ in marks:
        mid_ = ov[of].mean(1)
        inside_ = in_rims(mid_, v[e[:, 0]], v[e[:, 1]])
        n_all += inside_.sum()
        of = of[~inside_]
    turn = np.cross(ov[of[:, 1]] - ov[of[:, 0]], ov[of[:, 2]] - ov[of[:, 0]]) < 0
    of[turn] = of[turn][:, ::-1]
    F = Part(np.c_[ov, 0.0035 * fbm(np.c_[ov * 2.1, np.full(len(ov), seed)], 3, seed)], of, None, mat)
    near = np.concatenate([np.linalg.norm(ov[k:k + 400, None] - cut_[None], axis=2).min(1) for k in range(0, len(ov), 400)])
    F.dye(tint * (0.93 + 0.22 * fbm(np.c_[ov * 0.9, np.full(len(ov), seed * 1.7)], 3, seed))[:, None] * (0.62 + 0.38 * smooth(0.0, 0.05, near))[:, None] * np.ones(3))
    out = [F]
    # Its rim, ground round by feet, and its sides.
    ring_ = [np.c_[inn, np.zeros(n)], np.c_[offset(o, bevel * 0.3), np.full(n, -bevel * 0.35)], np.c_[o, np.full(n, -bevel)], np.c_[o, np.full(n, -thick)]]
    ids = np.arange(4 * n).reshape(4, n)[:, np.arange(n + 1) % n]
    S_ = Part(np.concatenate(ring_), quads(ids.T), None, mat)
    if np.sum(face_normals(S_.v, S_.f)[:, 2]) < 0:
        S_.flip()
    S_.dye(np.asarray(tint) * np.ones(3))
    S_.m[3 * n:, 0] = 0.35
    out.append(S_)
    for v, t, e, light, dye in marks:
        m = len(v)
        B = Part(np.c_[v, np.full(m, -deep)], t, None, light).dye(np.asarray(dye) * np.ones(3))
        B.m[:, 0] = 0.6
        W_ = Part(np.concatenate([np.c_[v, np.zeros(m)], np.c_[v, np.full(m, -deep)]]), np.stack([e[:, 0], e[:, 1], e[:, 1] + m, e[:, 0] + m], 1), None, mat)
        W_.dye(np.asarray(tint) * np.ones(3) * 0.55)
        W_.m[:, 0] = np.r_[np.full(m, 0.55), np.full(m, 0.3)]
        # They look into the cut.
        c = W_.v[W_.f[:, :4]].mean(1)[:, :2]
        nn = face_normals(W_.v, W_.f)[:, :2]
        nn = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        wrong = ~in_rims(c + nn * 0.0015, v[e[:, 0]], v[e[:, 1]])
        if wrong.mean() > 0.5:
            W_.flip()
        out += [B, W_]
    if n_all < 2 * len(marks):
        print('a mark is not cut', seed, n_all)
    return join(out)


def bar_mark(x0, x1, y0, y1, light, dye):
    v = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)
    return v, np.array([[0, 1, 2], [0, 2, 3]]), np.array([[0, 1], [1, 2], [2, 3], [3, 0]]), light, dye


PALE = (1.75, 1.0, 1.12)
WARM = (1.0, 1.02, 1.15)


def bent(p, r0):
    """Lays a plate made flat (x along the ring, y towards its middle) round the ring at radius r0."""
    a = p.v[:, 0] / r0
    r = r0 - p.v[:, 1]
    p.v = np.stack([r * np.sin(a), r0 - r * np.cos(a), p.v[:, 2]], 1)
    p.n = None
    return p


def oblong(w, h, per=0.55):
    nx, ny = max(1, int(round(w / per))), max(1, int(round(h / per)))
    x, y = np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, ny + 1)
    return np.concatenate([np.c_[x[:-1], np.full(nx, -h / 2)], np.c_[np.full(ny, w / 2), y[:-1]], np.c_[x[::-1][:-1], np.full(nx, h / 2)], np.c_[np.full(ny, -w / 2), y[::-1][:-1]]])


# ------------------------------------------------------------ the ring of the 24 mountains
R0 = sum(BAND) / 2
high = BAND[1] - BAND[0]
arc = 2 * math.pi * R0 / 24
wide = 1.62
side = (arc - wide) / 2 - 0.012
LINE = 0.050
YL = high / 2 - 0.135


def on_ring(a_page, z, lean=0.0):
    a = -YAW - a_page
    q = math.radians(a)
    return T(RC[0] + R0 * math.cos(q), RC[1] + R0 * math.sin(q), z) @ R('Z', a + 90) @ R('X', lean)


DARK = np.array([0.66, 0.65, 0.66])
for k, ch in enumerate(MOUNTAINS):
    v, t, e = rims(ch, 0.74, 0.016)
    marks = [(v, t, e, 'glyph_jade', PALE)]
    for y in (-YL, YL):
        marks.append(bar_mark(-wide / 2 + 0.045, wide / 2 - 0.045, y - LINE / 2, y + LINE / 2, 'glyph_jade', np.array(PALE) * 0.62))
    p = engraved(oblong(wide - 0.012, high), marks, 0.034, 'carved', 0.22, 0.022, k, DARK * g.uniform(0.9, 1.12))
    p.grow(0.18 + 0.4 * fbm(p.v * 1.1 + k, 3, k))
    C.put(bent(p, R0), 'rune', on_ring(-90 + 15 * k, 0.072 + g.normal(0, 0.003), g.normal(0, 0.12)))
for j in range(3):
    marks = [bar_mark(-side / 2 + 0.04, side / 2 - 0.04, y - LINE / 2, y + LINE / 2, 'glyph_jade', np.array(PALE) * 0.62) for y in (-YL, YL)]
    # Five degrees to a stone, the middle one longer.
    for i in range(-2, 3):
        x = i * side / 5.0
        h = 0.36 if i == 0 else 0.20
        marks.append(bar_mark(x - 0.017, x + 0.017, YL - 0.09 - h, YL - 0.09, 'glyph_jade', np.array(PALE) * 0.5))
    p = engraved(oblong(side - 0.012, high), marks, 0.030, 'carved', 0.22, 0.022, 40 + j, DARK * (0.92 + 0.08 * j))
    p.grow(0.2 + 0.4 * fbm(p.v * 1.1 + j, 3, j))
    me = kit.to_mesh(bent(p, R0), f'degrees{j}')
    for k in range(j, 48, 3):
        half = (wide + side) / 2 / R0 * 57.29578
        C.put(me, 'degrees', on_ring(-90 + 15 * (k // 2) + (half if k % 2 else -half), 0.070 + g.normal(0, 0.004), g.normal(0, 0.15)))

# ------------------------------------------------------------ the eight stones over the channel
for k, ch in enumerate(VERSE):
    # From the right of the stair round with the wheel: the page's angle grows, the plan's falls.
    a = -90 + 22.5 - 45 * k
    q = math.radians(a)
    M = T(RC[0] + RING_R * math.cos(q), RC[1] + RING_R * math.sin(q), 0) @ R('Z', a + 90 + g.normal(0, 1.2))
    # In its own plan the visitor stands at -y. A bridge of three stones over the melt.
    parts = [kit.thin(stone((1.18, 2.30, 0.34), 700 + k, 0.5, 0.014, 0.09, mat='carved'), 240).move(0, 0, 0.62)]
    parts += [kit.thin(stone((1.02, 0.50, 0.52), 710 + 10 * i + k, 0.4, 0.012, 0.07, mat='carved', bottom=False), 90).move(0, y, 0.22) for i, y in enumerate((-0.86, 0.86))]
    # On it a stone that has never been squared all round: only its two faces are ground flat.
    up = g.uniform(1.52, 1.74)
    body = kit.thin(stone((1.10, 0.44, up), 730 + k, 0.13, 0.05, 0.20, 2.0, 0.045, mat='boulder', taper=0.13), 640)
    body.move(0, 0, 0.79 + up / 2 - 0.03)
    body.v[:, 1] = np.clip(body.v[:, 1], -0.235, 0.235)
    body.dye(np.array([1.38, 1.34, 1.24]) * g.uniform(0.9, 1.1)).grow(0.30 + 0.5 * fbm(body.v * 1.4 + k, 3, k))
    parts.append(body)
    v, t, e = rims(ch, 0.66, 0.015)
    face = engraved(oblong(0.80, 0.98), [(v, t, e, 'glyph_gold', WARM)], 0.045, 'carved', 0.16, 0.026, 60 + k, 1.12)
    for turn in (0, 180):
        parts.append(face.copy().rot('X', 90).move(0, -0.325, 0).rot('Z', turn).move(0, 0, 0.79 + up * 0.52))
    p = join(parts)
    p.m[:, 0] *= 0.62 + 0.38 * smooth(0.0, 0.5, p.v[:, 2])
    C.put(p, 'qistone', M, angle=40)

# ------------------------------------------------------------ what the wheel has lifted
shard = []
for k in range(7):
    s = stone((1.0, g.uniform(0.7, 0.95), g.uniform(0.55, 0.85)), 800 + k, 0.34, 0.03, 0.26, 2.4, 0.09, mat=('boulder', 'step', 'boulder', 'carved', 'step', 'boulder', 'carved')[k])
    s = cut(s, [((g.uniform(-0.2, 0.2), 0, 0.12), (g.normal(0, 0.7), g.normal(0, 0.7), 1)), ((0.24 * (-1) ** k, 0, 0), ((-1) ** k, g.normal(0, 0.8), g.normal(0, 0.5)))])
    s = kit.thin(s, 120)
    s.m = np.tile([1.0, 0, 0, 0], (len(s.v), 1))
    s.dye(np.array([1.24, 1.10, 0.92]) * g.uniform(0.85, 1.2))
    shard.append(kit.bare_mesh(s, f'shard{k}', 34))
hot = kit.thin(stone((1.0, 0.7, 0.55), 830, 0.4, 0.05, 0.25, 2.2, 0.08, mat='ember'), 100)
hot = kit.bare_mesh(hot.dye((0.8, 0.55, 0.4)), 'slag', 40)
M0 = T(RC[0], RC[1], 0)
n = 0
for ring_no, (mv, count) in enumerate((('forge-grit-a', 30), ('forge-grit-b', 26), ('forge-grit-c', 22), ('forge-grit-d', 16))):
    for i in range(count):
        h = g.random() ** (1.7 - 0.25 * ring_no)
        # Close round the ding and over the dais, inside the relics' own path. The higher, the fewer and the smaller.
        z = 2.0 + 7.6 * h
        r = g.uniform(6.6, 11.4) - 1.2 * h
        size = (0.09 + 0.36 * g.random() ** 3.0) * (1.0 - 0.55 * h)
        a = g.uniform(0, 360)
        glow = g.random() < 0.07
        tilt = R('X', g.uniform(0, 360)) @ R('Y', g.uniform(0, 360)) @ R('Z', g.uniform(0, 360))
        me = hot if glow else shard[int(g.integers(7))]
        C.put(me, 'shard', M0 @ R('Z', a) @ T(r, 0, z) @ tilt @ S(size * (0.7 if glow else 1)), mover=mv, tint=tuple(np.clip(np.full(3, g.normal(1, 0.15)), 0.6, 1.4)))
        n += 1

C.save()
for ob in bpy.data.collections['qi'].objects:
    ob.name = ob.name
export_raw.write([o for o in bpy.data.collections['qi'].objects if o.type == 'MESH'], os.path.join(OUT, 'raw', 'forge-qi'))
print('stones lifted', n)
