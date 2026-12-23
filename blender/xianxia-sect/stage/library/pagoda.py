"""The Scripture Pavilion: eight sides, seven tiers, old dark timber. Local plan of the stop: x right, y away from the
entrance, z up; the pagoda's own frame has its axis at the origin and its front to -y."""
import math

import bpy
import numpy as np

import kit
import ringhall as H
import timber
from ground import steps
from kit import Part, Relief, R, S, T, box, extrude, fbm, frames, join, lathe, many, mid, noise, put, ring, smooth, spline, stone, sweep, tube
from props import bell, rail_panel, rail_post, silk_lantern, weed

C = 'pagoda'
N = 8
TAN = math.tan(math.pi / N)
TIERS, PITCH, Z0 = 7, 5.5, 1.6
LIT = (1, 3, 5)
A = [(7.7 - 0.52 * i) * math.cos(math.pi / N) for i in range(TIERS)]     # wall, middle of a side to the axis
OUT = [A[0] + 4.7] + [A[i] + 3.4 - 0.09 * i for i in range(1, TIERS)]    # eaves
g = np.random.default_rng(46)


def floor_z(i):
    return Z0 + i * PITCH


def old(p, seed=0, much=0.30, sun=1.85):
    """Timber that has stood six hundred winters: finish gone in patches, bleached warm by the sun."""
    w = np.isin(p.mat, [mid('timber_dark'), mid('timber_paint')])
    at = np.unique(p.f[w])
    at = at[at >= 0]
    c = np.ones((len(p.v), 3)) if p.c is None else p.c[:, :3].copy()
    tone = sun * (1 + 0.22 * fbm(p.v * np.array([1.3, 1.3, 0.8]) + seed * 1.7, 3, seed + 9))[:, None] * np.array([1.10, 0.97, 0.82])
    c[at] = c[at] * tone[at]
    p.c = np.clip(c, 0, 2)
    p.bare(fbm(p.v * np.array([0.9, 0.9, 0.7]) + seed * 3.1, 3, seed + 4) > much)
    return p


# ---------------------------------------------------------------- walls

def wall_side(i, seed, swing=0):
    """One side of a tier: columns, sill, lintel, door leaves in the middle bay, windows beside it."""
    r = np.random.default_rng(seed)
    a, s = A[i], 2 * A[i] * TAN
    lit = i in LIT
    cx, rad = 0.215 * s, 0.25 if i == 0 else 0.21
    out = [H.post(rad * 1.12, 2.95, seed).move(-s / 2, -a, 0)]
    out += [H.post(rad, 2.95, seed + k).move(x, -a, 0) for k, x in ((1, -cx), (2, cx))]
    y = -a
    out.append(box((s, 0.24, 0.32), 0.03, seg=(4, 1, 1), grain=0, mat='timber_dark').move(0, y, 2.70))
    out.append(box((s + 0.36, 0.42, 0.13), 0.025, seg=(4, 1, 1), grain=0, mat='timber_dark').move(0, y, 2.925))
    out.append(box((s, 0.20, 0.17), 0.02, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, y, 0.085))
    # Behind the bracket sets: boards, once red.
    b = box((s, 0.05, 1.75), 0.006, seg=(6, 1, 2), grain=0, mat='plaster_red').move(0, y + 0.03, 3.86)
    out.append(b.dye((0.62, 0.55, 0.5)))
    # Carved brackets at the heads of the columns.
    for x, q in ((-cx, 1), (cx, -1), (-cx, -1), (cx, 1), (-s / 2, 1), (s / 2, -1)):
        tri = extrude([(0, 0), (0.52, 0), (0.50, -0.07), (0.34, -0.11), (0.22, -0.20), (0.12, -0.24), (0.0, -0.40)], 0.09, 0.012, 'timber_paint').rot('X', 90)
        if q < 0:
            tri.scale(-1, 1, 1)
        out.append(tri.move(x + q * rad * 0.8, y, 2.54))
    h = 2.54 - 0.17
    back = None if lit else 'old_paper'
    aged = np.array([1.15, 0.92, 0.62])
    w = (2 * cx - 2 * rad) / 2
    for k, sx in enumerate((-1, 1)):
        if i == 0 and swing == 9:
            # The great door: boards, bosses, a pair of ring handles.
            d = join([box((w * 1.0 - 0.02, 0.10, h), 0.012, seg=(1, 1, 3), mat='timber_red')] +
                     [lathe([(0.055, 0), (0.05, 0.03), (0.02, 0.055), (0, 0.06)], 8, 'bronze').rot('X', 90).move(x_, -0.05, z_) for x_ in np.linspace(-w / 2 + 0.16, w / 2 - 0.16, 5) for z_ in np.linspace(-h / 2 + 0.22, h / 2 - 0.22, 7)] +
                     [lathe([(0.16, 0), (0.15, 0.04), (0.07, 0.09), (0, 0.10)], 12, 'bronze').rot('X', 90).move(-sx * (w / 2 - 0.24), -0.05, -0.05)])
            out.append(old(d, 7, 0.36).move(sx * w / 2, y, 0.17 + h / 2))
            continue
        lf = H.leaf_window(w - 0.02, h, seed * 5 + k, dado=0.62 if not lit else 0.42, back=back, pattern=0 if lit else 1, cell=0.17 if lit else 0.23, tone=aged * r.uniform(0.6, 1.0))
        turn = 0.0
        if swing and (swing == 3 or k == swing - 1):
            turn = sx * r.uniform(58, 100)
        lf.move(-sx * w / 2 * -1, 0, 0)
        lf.move(-sx * w, 0, 0).rot('Z', turn).move(sx * w, 0, 0)
        out.append(lf.move(0, y, 0.17))
    ws = s / 2 - cx - rad * 2.0
    for sx in (-1, 1):
        x = sx * (s / 2 + cx) / 2
        lf = H.leaf_window(ws, h, seed * 7 + sx, dado=0.72, back=back, pattern=1 if not lit else 0, cell=0.17 if lit else 0.23, tone=aged * r.uniform(0.6, 1.0))
        out.append(lf.move(x, y + 0.02, 0.17))
    return old(join(out), seed)


def bookcase(w, h, seed):
    """Shelves of scrolls and bound books, some fallen over, some gaps. Faces -y, foot at z = 0."""
    r = np.random.default_rng(seed)
    n = max(2, int(round(w / 0.85)))
    out = [box((0.07, 0.42, h), 0.01, mat='timber_dark').move(x, 0, h / 2) for x in np.linspace(-w / 2 + 0.04, w / 2 - 0.04, n + 1)]
    zs = np.linspace(0.10, h - 0.05, 6)
    out += [box((w, 0.42, 0.05), 0.008, grain=0, mat='timber_dark').move(0, 0, z) for z in zs]
    out.append(box((w, 0.03, h), 0.004, mat='timber_dark').move(0, 0.20, h / 2))
    rolls, books, blue = [], [], []
    for z in zs[:-1]:
        for k in range(n):
            x0 = -w / 2 + 0.08 + k * w / n
            x1 = x0 + w / n - 0.14
            gap = zs[1] - zs[0] - 0.05
            u = r.random()
            if u < 0.08:
                continue
            if u < 0.58:  # rolls, ends to us, piled up
                q = r.uniform(0.066, 0.088)
                for lay in range(max(1, int(gap / (q * 1.75)) - int(r.integers(0, 2)))):
                    for x in np.arange(x0 + q + (lay % 2) * q, x1 - q, q * 2.03):
                        if r.random() > 0.06:
                            rolls.append((x, r.uniform(-0.05, 0.05), z + 0.03 + q + lay * q * 1.75, q))
            else:
                x = x0
                while x < x1 - 0.12:
                    b, t_ = r.uniform(0.18, 0.26), r.uniform(0.10, 0.30)
                    (blue if r.random() < 0.45 else books).append((x + b / 2, z + 0.03 + t_ / 2, b, t_))
                    x += b + r.uniform(0.01, 0.06)
    c = lathe([(0.0, 0.0), (0.92, 0.0), (1.0, 1.0)], 7, 'old_paper')
    M = np.array([T(x, -0.19 + y, z) @ R('X', -90) @ S(q, q, 0.36) for x, y, z, q in rolls])
    out.append(H.scatter(c, M, H.tones(r, len(M), 0.22, 0.10) * 1.35))
    for lst, mat, k in ((books, 'old_paper', 1.25), (blue, 'cloth_blue', 2.0)):
        if lst:
            M = np.array([T(x, -0.06, z) @ S(b, 0.27, t_) for x, z, b, t_ in lst])
            out.append(H.scatter(box((1, 1, 1), 0.02, mat=mat), M, H.tones(r, len(M), 0.25, 0.10) * k))
    return join(out)


def balcony_side(i, seed):
    """Floor edge, fascia and the rail of a gallery, one side, foot at the gallery's floor."""
    r = np.random.default_rng(seed)
    ab = A[i] + 1.12
    ar = ab - 0.12
    s = 2 * ar * TAN
    out = [sweep([(x, -ab, -0.12) for x in np.linspace(-ab * TAN, ab * TAN, 4)], [(-0.05, -0.15), (0.05, -0.15), (0.05, 0.15), (-0.05, 0.15)], 1.0, up=(0, 0, 1), caps=False, mat='timber_dark')]
    out.append(H.post(0.085, 1.22, seed, k=8, cracks=False).move(-s / 2, -ar, 0))
    out.append(lathe([(0.05, 1.18), (0.10, 1.25), (0.10, 1.33), (0.04, 1.42), (0, 1.43)], 8, 'timber_dark').move(-s / 2, -ar, 0))
    m = 3
    xs = np.linspace(-s / 2, s / 2, m + 1)
    for x in xs[1:-1]:
        out.append(box((0.10, 0.10, 1.0), 0.012, mat='timber_dark').move(x + r.normal(0, 0.01), -ar, 0.5))
    sag = r.uniform(0.0, 0.035)
    for z, w, h in ((1.02, 0.11, 0.10), (0.72, 0.065, 0.06), (0.14, 0.08, 0.08)):
        P = [(x, -ar + r.normal(0, 0.006), z - sag * math.sin((x / s + 0.5) * math.pi)) for x in np.linspace(-s / 2, s / 2, 7)]
        out.append(sweep(P, [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], 1.0, up=(0, 0, 1), caps=False, mat='timber_dark'))
    a_, b_ = [], []
    for x0, x1 in zip(xs[:-1], xs[1:]):
        if r.random() < 0.10:
            continue  # this field has fallen out
        w = x1 - x0 - 0.12
        c = (x0 + x1) / 2
        for q in (-0.5, -0.25, 0.0, 0.25, 0.5):
            a_.append((c + q * w * 0.96, -ar, 0.17))
            b_.append((c + q * w * 0.96, -ar, 0.70))
        for z in (0.34, 0.52):
            a_.append((c - w / 2, -ar, z))
            b_.append((c + w / 2, -ar, z))
    out.append(H.bars(a_, b_, 0.034, 0.034))
    return old(join(out), seed, 0.06, 2.0)


def plaque_v(text, size, seed=3):
    """A tall name board with its gilded letters one under the other, a carved gilt frame. Middle at the origin, faces -y."""
    n = len(text)
    w, h = size * 1.95, size * (n * 1.14 + 0.95)
    fr = size * 0.27
    r = Relief(w, h, 0.012)
    X, Y = r.grid()
    edge = np.minimum(w / 2 - np.abs(X), h / 2 - np.abs(Y))
    q = np.clip(1 - ((edge - fr * 0.5) / (fr * 0.52)) ** 2, 0, 1)
    r.H = 0.10 * np.sqrt(q)
    gg = np.random.default_rng(seed)
    along = np.where(w / 2 - np.abs(X) < h / 2 - np.abs(Y), Y, X)
    r.H += 0.028 * np.sin(along * 2 * math.pi / (size * 0.36)) * np.clip(q * 1.4, 0, 1)
    f = r.part(1500, 'gold_leaf', mask=edge < fr)
    f.bare(fbm(f.v * 1.8 + seed, 3, seed) > 0.42)
    back = [box((w, h, 0.10), 0.02, seg=(2, 4, 1), grain=1, mat='timber_dark').move(0, 0, -0.04), box((w - 2 * fr + 0.05, h - 2 * fr + 0.05, 0.05), 0.004, seg=(2, 5, 1), grain=1, mat='lacquer_black').move(0, 0, 0.012)]
    out = [f] + back
    for k, ch in enumerate(text):
        v, t = kit.glyph_tris(ch, size, font=H.font(), extrude_=0.03, bevel=0.014, res=2, bold=0.012)
        v[:, 1] += (n / 2 - 0.5 - k) * size * 1.14
        v[:, 2] += 0.045
        out.append(Part(v, t, None, 'gold_leaf').dye((1.5, 1.42, 1.25)))
    # Wings of carved cloud at the foot and head.
    for sy in (-1, 1):
        c = Relief(w * 0.9, size * 0.5, 0.012)
        for x in (-0.28, 0.0, 0.28):
            c.cloud(x * w, 0, size * 0.22, gg, 0.06, 1 if x < 0 else -1)
        m = kit.blur((c.H > 0.004).astype(float), 1.0) > 0.4
        out.append(c.part(420, 'gold_leaf', mask=m).move(0, sy * (h / 2 + size * 0.14), 0.02))
    return join(out).rot('X', 90), h


def spire():
    """塔刹: a lotus, the inverted bowl, seven rings, the moon with the sun in it, a pearl. Foot at z = 0, about 7 m."""
    pet = lambda a, i: 1 + (0.13 * np.abs(np.cos(a * 4)) if i in (1, 2, 3) else 0)
    out = [lathe([(1.25, -0.5), (1.25, 0.0), (1.10, 0.10), (1.0, 0.20)], 8, 'tile_glaze', ph=math.pi / 8),
           lathe([(0.75, 0.16), (1.05, 0.30), (1.10, 0.48), (0.86, 0.62), (0.55, 0.68)], 32, 'iron', pet),
           lathe([(0.55, 0.62), (0.80, 0.76), (0.86, 1.02), (0.70, 1.32), (0.36, 1.52), (0.20, 1.60)], 24, 'iron'),
           lathe([(0.115, 1.5), (0.10, 3.6), (0.075, 5.2), (0.05, 6.4)], 10, 'iron')]
    for k in range(7):
        z, r = 1.92 + k * 0.33, 0.66 - 0.055 * k
        out.append(lathe([(r - 0.10, z), (r, z - 0.045), (r + 0.03, z), (r, z + 0.055), (r - 0.10, z + 0.02)], 24, 'iron'))
        out += [box((r * 2 - 0.1, 0.05, 0.04), 0.008, grain=0, mat='iron').rot('Z', q).move(0, 0, z) for q in (20 + 9 * k, 110 + 9 * k)]
    a = np.linspace(-2.45, -0.69, 26) - 0.0
    moon = np.stack([np.cos(a) * 0.62, np.zeros(26), np.sin(a) * 0.62 + 5.0], 1)
    out.append(tube(moon, np.interp(np.linspace(0, 1, 26), [0, 0.5, 1], [0.012, 0.10, 0.012]), 8, mat='gilt'))
    out.append(lathe([(0.0, 4.86), (0.15, 4.92), (0.20, 5.05), (0.15, 5.18), (0.0, 5.24)], 16, 'gilt'))
    for k in range(10):
        q = k * 2 * math.pi / 10
        d = np.array([math.cos(q), 0, math.sin(q)])
        out.append(tube([d * 0.19 + np.array([0, 0, 5.05]), d * 0.36 + np.array([0, 0, 5.05])], [0.035, 0.006], 5, mat='gilt'))
    out.append(lathe([(0.05, 5.5), (0.13, 5.62), (0.15, 5.74), (0.09, 5.88), (0.05, 6.0), (0.09, 6.12), (0.10, 6.22), (0.05, 6.38), (0.0, 6.62)], 14, 'gilt'))
    p = join(out)
    p.grow(0.3 * fbm(p.v * 1.5, 3, 2))
    return p


def platform(O, col=C):
    """Two steps of dressed stone under the pagoda, a rail round the upper one, stairs before and on the west side."""
    out = []
    for a, z0, z1, sd in ((14.85, -1.2, 0.80, 3), (12.7, 0.70, 1.60, 5)):
        prof = [(0.12, z0), (0.12, z1 - 0.62), (0.06, z1 - 0.58), (0.0, z1 - 0.50), (-0.06, z1 - 0.44), (-0.06, z1 - 0.30), (0.0, z1 - 0.26), (0.10, z1 - 0.20), (0.12, z1 - 0.13)]
        side = []
        s = 2 * (a + 0.12) * TAN
        u = np.linspace(-1, 1, 13)
        for (d0, za), (d1, zb) in zip(prof[:-1], prof[1:]):
            P = np.stack([np.stack([u * (a + d) * TAN, np.full(13, -(a + d)), np.full(13, z)], 1) for d, z in ((d0, za), (d1, zb))])
            q = Part(P.reshape(-1, 3), kit.quads(np.arange(26).reshape(2, 13)), None, 'ashlar' if zb - za > 0.3 else 'carved')
            if kit.face_normals(q.v, q.f)[:, 1].sum() > 0:
                q.flip()
            side.append(q)
        w = join(side)
        w.v += 0.012 * fbm(w.v * 2.0, 3, sd)[:, None]
        w.grow(0.25 + 0.6 * fbm(w.v * 0.8, 3, sd + 1) + 0.3 * smooth(z0 + 1.6, z0 + 0.6, w.v[:, 2]))
        # The edge stones, each its own.
        n = int(round(s / 1.45))
        edge = []
        for k in range(n):
            L = s / n
            edge.append(H.block((L - 0.012, 0.74, 0.17), sd * 40 + k).move(-s / 2 + (k + 0.5) * L, -(a + 0.13 - 0.37), z1 - 0.075 + g.normal(0, 0.008)).dye(np.clip(g.normal(0.95, 0.12), 0.6, 1.3)))
        w = join([w] + edge)
        w.grow(0.25 * fbm(w.v * 0.9, 3, sd + 7))
        H.around(w, f'plat{sd}', col, O, N)
    # Paving on both steps: rings of stones.
    stones = [ring_stones(12.6, 14.5, 58, 0.79, 11), ring_stones(6.6, 8.4, 30, 1.60, 12), ring_stones(8.4, 10.2, 38, 1.60, 13), ring_stones(10.2, 12.0, 46, 1.60, 14)]
    put(join(stones), 'plat.floor', col, O, lit=True, angle=32)
    return


def ring_stones(r0, r1, n, z, seed, sink=0.035, mat='paving'):
    """A course of flagstones between two radii, laid with uneven joints."""
    r = np.random.default_rng(seed)
    e = np.cumsum(r.uniform(0.7, 1.3, n))
    e = np.r_[0, e] / e[-1] * 2 * math.pi + r.uniform(0, 1)
    out = []
    for a0, a1 in zip(e[:-1], e[1:]):
        m = max(1, int((a1 - a0) * r1 / 0.9))
        q = np.linspace(a0 + 0.006 / r0, a1 - 0.006 / r0, m + 1)
        rr = np.array([r0 + 0.006, r0 + 0.03, r1 - 0.03, r1 - 0.006])
        zz = np.array([-0.01, 0, 0, -0.01]) + z + r.normal(0, 0.006)
        tilt = r.normal(0, 0.004, 2)
        V = np.stack([np.stack([k * np.cos(q), k * np.sin(q), h + k * np.cos(q) * tilt[0] * 0.3 + k * np.sin(q) * tilt[1] * 0.3], 1) for k, h in zip(rr, zz)])
        V = np.concatenate([V[:1] - np.array([0, 0, 0.1]), V, V[-1:] - np.array([0, 0, 0.1])])
        p = Part(V.reshape(-1, 3), kit.quads(np.arange(V.shape[0] * V.shape[1]).reshape(V.shape[:2])), None, mat)
        if kit.face_normals(p.v, p.f)[:, 2].sum() < 0:
            p.flip()
        k = m + 1
        p.m[:, 0] = np.repeat([0.3, 0.7, 1, 1, 0.7, 0.3], k)
        p.m[:, 2] = np.clip(np.repeat([0.9, 0.5, 0.05, 0.05, 0.5, 0.9], k) + 0.25 * fbm(p.v * 0.4, 3, 9), 0, 1)
        p.dye(np.clip(r.normal(0.92, 0.14), 0.55, 1.3) * (1 + np.array([0.04, 0, -0.05]) * r.normal(0, 1)))
        p.lay(r.beta(1.3, 1.5), sink * (fbm(p.v * np.array([0.16, 0.16, 0]) + seed, 2, 4) - 0.15))
        out.append(p)
    return join(out)


# ---------------------------------------------------------------- the whole

def build(O):
    lamps = []
    platform(O)
    dg, top = timber.dougong(3, 0.42, 4, both=False, pitch=0.252)
    sc = 0.96 / top
    dg.scale(sc)
    dg.mat = np.where(dg.mat == mid('timber_red'), mid('timber_dark'), dg.mat)
    old(dg, 3, -0.08, 2.0)
    dg_reach = 1.26 * sc
    small, stop = timber.dougong(2, 0.42, 9, both=False, pitch=0.252)
    sm = 0.55 / stop
    small.scale(sm).paint('timber_dark')
    old(small, 5, 0.10)
    dg_me, sm_me = kit.to_mesh(dg, 'dougong'), kit.to_mesh(small, 'dougong.small')
    bl = bell()
    beasts = [kit.thin(kit.sculpted(n, _dummy(), 700, 90), 700, n) for n in ('beast_dragon', 'beast_horse', 'beast_lion')]
    tufts = [kit.to_mesh(weed(k + 40, 0.42 + 0.12 * k, 'grass'), f'weed{k}') for k in range(3)]
    lean = np.eye(4)
    for i in range(TIERS):
        z, a = floor_z(i), A[i]
        # Every tier has gone its own way a little.
        lean = lean @ T(g.normal(0, 0.012), g.normal(0, 0.012), 0) @ R('X', g.normal(0, 0.07)) @ R('Y', g.normal(0, 0.07)) @ R('Z', g.normal(0, 0.25))
        B = O @ lean @ T(0, 0, z)
        s = 2 * a * TAN
        # Walls: three makes of side, dealt round so that no two neighbours match.
        kinds = [wall_side(i, 100 * i + 7, 0), wall_side(i, 100 * i + 19, 1 if i in LIT else 0)]
        names = [f'wall{i}a', f'wall{i}b']
        deal = [0, 1, 0, 1, 1, 0, 1, 0]
        if i in LIT:
            kinds.append(wall_side(i, 100 * i + 31, 3))
            names.append(f'wall{i}c')
            deal = [2, 0, 1, 0, 1, 0, 2, 1]
        if i == 0:
            kinds.append(wall_side(0, 41, 9))
            names.append('wall0door')
            deal[0] = 2
        mesh = [kit.to_mesh(p, n) for p, n in zip(kinds, names)]
        for k in range(N):
            put(mesh[deal[k]], names[deal[k]], C, B @ R('Z', 45 * k))
        # The veranda of the ground floor.
        reach_a = a
        if i == 0:
            av = a + 2.35
            sv = 2 * av * TAN
            v = [H.post(0.27, 2.70, 61, k=14).move(-sv / 2, -av, 0), H.post(0.24, 2.70, 62).move(-sv * 0.17, -av, 0), H.post(0.24, 2.70, 63).move(sv * 0.17, -av, 0),
                 box((sv, 0.26, 0.34), 0.03, seg=(4, 1, 1), grain=0, mat='timber_dark').move(0, -av, 2.42), box((sv + 0.4, 0.44, 0.13), 0.025, seg=(4, 1, 1), grain=0, mat='timber_dark').move(0, -av, 2.655)]
            for x in (-sv / 2, -sv * 0.17, sv * 0.17):
                v.append(lathe([(0.42, 0.0), (0.42, 0.05), (0.36, 0.14), (0.30, 0.17)], 16, 'carved').move(x, -av, 0))
            H.around(old(join(v), 8), 'veranda', C, B, N)
            reach_a = av
        sr = 2 * reach_a * TAN
        # Brackets over every column, turned at the corners.
        foot_z = 2.99 if i else 2.72
        zb = z + foot_z
        k_ = (0.96 if i else 0.66) / 0.96
        for k in range(N):
            m = O @ lean @ T(0, 0, zb) @ R('Z', 45 * k)
            for x in ((-0.215 * sr, 0.215 * sr) if i else (-0.17 * sr, 0.17 * sr, 0.0)):
                put(dg_me, 'dougong', C, m @ T(x, -reach_a, 0) @ R('Z', g.normal(0, 0.8)) @ R('X', g.normal(0, 0.5)) @ S(1, 1, k_))
            put(dg_me, 'dougong', C, m @ T(-sr / 2, -reach_a, 0) @ R('Z', -22.5) @ S(1.02, 1.08, k_))
        ra = reach_a + dg_reach
        zt = foot_z + 0.96 * k_
        P = [(x, -ra, zt + 0.10) for x in np.linspace(-(ra + 0.1) * TAN - 0.10, (ra + 0.1) * TAN + 0.10, 6)]
        pur = [tube(P, 0.115, 8, mat='timber_dark')]
        for q in (1, 2):
            rq = reach_a + dg_reach * q / 3
            pur.append(box((2 * rq * TAN, 0.10, 0.12), 0.012, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, -rq, zt - (2 - q) * 0.20 - 0.02))
        H.around(old(join(pur), 9), f'purlin{i}', C, B, N)
        # The eaves.
        last = i == TIERS - 1
        a_in = 0.95 if last else a + 0.02
        D = OUT[i] - a_in
        slope, curve = (0.20, 0.022) if i == 0 else (0.28, 0.058) if not last else (0.27, 0.066)
        rise = slope * D + curve * D * D
        eave = (4.92 - rise) if not last else 3.38
        rf = H.RingRoof(N, a_in, OUT[i], eave, lift=1.05 - 0.05 * i, push=0.34, slope=slope, curve=curve, sag=0.075, seed=i + 1, pitch=0.50 - 0.013 * i, length=0.50, overhang=2.3, sun=(1.42, 1.22, 0.98), lips=False)
        ruin = (0.03, 0.05, 0.03, 0.09, 0.05, 0.12, 0.10)[i]
        makes = 2 if i in (0, 1, 3) else 1
        roof = [kit.to_mesh(rf.side(10 * i + k, ruin, crown=not last), f'eave{i}{"ab"[k]}') for k in range(makes)]
        for k in range(N):
            me = roof[(k * 3 // 2) % makes]
            put(me, me.name, C, B @ R('Z', 45 * k))
        bst = [(beasts[k], 1.0 - 0.04 * i) for k in range(3)] if i < 4 else [(beasts[0], 0.85), (beasts[2], 0.85)]
        hip = rf.hip_ridge(i, 0.40 - 0.012 * i, 0.55, bst, bl)
        H.around(hip, f'hip{i}', C, B, N, jitter=0.12)
        for k in range(16 if i < 4 else 9):
            x = g.uniform(-0.8, 0.8) * rf.a_out * TAN
            d = float(rf.lim(np.array(x))) * (g.uniform(0.1, 0.95) if g.random() < 0.5 else 0.93)
            q = rf.at(x, d)
            put(tufts[int(g.integers(3))], 'weed', C, B @ R('Z', 45 * int(g.integers(N))) @ T(*q) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.6, 1.3)))
        # Gallery: floor, rail, the little brackets it stands on.
        if i:
            ab = a + 1.12
            fl = [H.disc(N, ab, 0.0, 'timber_dark', a_in=a - 0.3), H.disc(N, ab, -0.20, 'timber_dark', down=True, a_in=a - 0.3)]
            put(join(fl), f'gallery{i}', C, B)
            sides = [kit.to_mesh(balcony_side(i, 50 * i + k), f'rail{i}{"ab"[k]}') for k in range(2)]
            for k in range(N):
                put(sides[(k // 2) % 2], sides[(k // 2) % 2].name, C, B @ R('Z', 45 * k))
                ap = a + 0.42
                m = B @ T(0, 0, -0.78) @ R('Z', 45 * k)
                for x in (-0.28, 0.0, 0.28):
                    put(sm_me, 'dougong.small', C, m @ T(x * 2 * ap * TAN, -ap, 0) @ R('Z', g.normal(0, 0.8)))
                put(sm_me, 'dougong.small', C, m @ T(-ap * TAN, -ap, 0) @ R('Z', -22.5) @ S(1, 1.08, 1))
            H.around(box((2 * (a + 0.42) * TAN, 0.08, 0.72), 0.01, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, -(a + 0.38), -0.50), f'skirt{i}', C, B, N)
        # Inside the lit ones: shelves round a core, beams, lanterns.
        if i in LIT:
            ac = a - 1.9
            cases = [kit.to_mesh(bookcase(2 * ac * TAN - 0.12, 2.35, 300 + 10 * i + k), f'books{i}{"ab"[k]}') for k in range(2)]
            for k in range(N):
                put(cases[k % 2], cases[k % 2].name, C, B @ R('Z', 45 * k) @ T(0, -ac + 0.10, 0.05))
            inner = [H.disc(N, a, 0.03, 'timber_dark'), H.disc(N, a, 2.90, 'timber_dark', down=True), H.loft([H.ngon(N, ac + 0.02, 0.0), H.ngon(N, ac + 0.02, 2.9)], 'timber_dark')]
            for k in range(N):
                q = math.radians(45 * k - 90)
                for o_ in (0.0, 0.42, -0.42):
                    d = np.array([math.cos(q + o_), math.sin(q + o_), 0])
                    inner.append(H.bars([d * (ac - 0.1) + np.array([0, 0, 2.76])], [d * a / max(math.cos(o_), 0.9) * 0.99 + np.array([0, 0, 2.76])], 0.13, 0.20, up=(0, 0, 1)))
            put(join(inner), f'inner{i}', C, B)
            for k in range(N):
                q = math.radians(45 * k - 90 + 22.5 * (k % 2) + g.normal(0, 4))
                ra_ = a - 0.95
                me = LANT()[k % 3]
                put(me, me.name, C, B @ T(math.cos(q) * ra_, math.sin(q) * ra_, 2.70) @ R('Z', g.uniform(0, 360)))
            for k in range(6):
                q = math.radians(60 * k - 90 + 12)
                m = B @ T(math.cos(q) * (a - 0.9), math.sin(q) * (a - 0.9), 1.75)
                lamps.append(dict(position=H.page_point(m), power=1.7, reach=6.5, size=0.35))
        if i == 2:
            pl, h = plaque_v('藏经阁', 1.02)
            put(pl, 'plaque', C, B @ T(0, -(a + 2.05), 3.55) @ R('X', 7) @ T(0, 0, -h / 2), angle=50)
            put(join([tube([(x, 0.15, 0.9), (x, 0, 0)], 0.022, 5, mat='iron') for x in (-0.7, 0.7)]), 'plaque.irons', C, B @ T(0, -(a + 2.05), 3.50))
        if last:
            put(spire(), 'spire', C, B @ T(0, 0, rf.top - 0.10) @ R('Y', 0.7))
            ch = []
            for k in range(N):
                q = math.radians(45 * k - 90 + 22.5)
                h_ = rf.hip(6)[1]
                e = np.array([math.cos(q) * np.hypot(h_[0], h_[1]), math.sin(q) * np.hypot(h_[0], h_[1]), h_[2] + 0.35])
                s_ = np.array([0, 0, rf.top + 4.35])
                t = np.linspace(0, 1, 14)
                ch.append(tube(s_ + (e - s_) * t[:, None] - np.array([0, 0, 1.0]) * (1.1 * 4 * t * (1 - t) * 0.5)[:, None], 0.028, 4, mat='iron'))
            put(join(ch), 'spire.chains', C, B)
    # Lanterns under the first eave, on the side one comes from.
    big = [kit.to_mesh(silk_lantern(1.35, 0.60, 5 + k, 0.7, gl, fo), f'lantern.big{k}') for k, (gl, fo) in enumerate(((1.0, 0.15), (0.8, 0.45)))]
    for k, q in enumerate((-67.5, -112.5, -22.5, -157.5)):
        d = np.array([math.cos(math.radians(q)), math.sin(math.radians(q))]) * (OUT[0] - 1.1) / math.cos(math.pi / 8)
        m = O @ T(d[0], d[1], Z0 + 3.35)
        put(big[k % 2], big[k % 2].name, C, m @ R('X', g.normal(0, 2)) @ R('Z', g.uniform(0, 360)))
        lamps.append(dict(position=H.page_point(m @ T(0, 0, -1.5)), power=1.1 if k < 2 else 0.7, reach=11, size=0.45))
    return lamps


def _dummy():
    return box((0.5, 0.2, 0.42), 0.02, mat='tile_glaze').move(0, 0, 0.21)


_l = None


def LANT():
    """Small oil lanterns of paper, hung from the beams."""
    global _l
    if _l is None:
        _l = []
        for k, (h, r) in enumerate(((0.62, 0.25), (0.50, 0.21), (0.75, 0.23))):
            z = np.linspace(0, 1, 6)
            b = lathe([(r * (0.72 + 0.28 * math.sin(math.pi * t)), -0.35 - h + t * h) for t in z], 12, 'paper_lit')
            b.m[:, 2] = 0.25 * np.abs((b.v[:, 2] + 0.35 + h * 0.6) / h)
            p = join([b, lathe([(0, -0.35), (r * 0.5, -0.35), (r * 0.8, -0.37)][::-1], 12, 'timber_dark'), lathe([(0, -0.37 - h), (r * 0.8, -0.35 - h)], 12, 'timber_dark'), tube([(0, 0, 0), (0, 0, -0.36)], 0.012, 4, mat='rope')])
            _l.append(kit.to_mesh(p, f'lamp{k}'))
    return _l
