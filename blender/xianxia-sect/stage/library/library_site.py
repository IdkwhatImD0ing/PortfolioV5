"""Round the pagoda: plaza, the gate one comes through, the ink pool that mirrors the tower, the lotus pool's edge, two
study pavilions, and what the people who read here have left lying about. Plan of the stop: x right, y away, z up."""
import math

import bpy
import numpy as np

import kit
import ringhall as H
import timber
from ground import flag, split, steps, wall
from kit import Part, Relief, R, S, T, box, extrude, fbm, frames, join, lathe, many, mid, noise, put, quads, ring, smooth, spline, stone, sweep, tube
from pagoda import plaque_v, ring_stones, old
from props import candles, lantern_core, rail_panel, rail_post, silk_lantern, stone_lantern, weed

C = 'site'
g = np.random.default_rng(772)
PAGODA = (0.0, 8.0)
INK = (-9.6, 1.5, -38.6, -14.2)      # the ink pool: x0, x1, y0, y1
INK_Z, RIM_Z = 0.92, 1.16
LOTUS, LOTUS_R, LOTUS_Z = (-21.0, -15.0), 7.7, -0.35
WAY = [(3.4, -41.2), (3.9, -33.0), (4.0, -24.0), (3.0, -15.0), (1.2, -9.0)]


def dry(x, y):
    return np.full(np.shape(x), -9.0)


def slab(P, z, tone=None, mat='paving', worn=0.0, sink=0.03, plain=False):
    """A laid flagstone from four corners."""
    big = [P] if g.random() > 0.07 else list(split(P, g))
    c = np.mean(P, 0)
    out = []
    s = lambda: g.choice([-1, 1]) * g.gamma(2.2, 0.0022)
    tone = np.clip(g.normal(0.92, 0.15), 0.55, 1.35) * (1 + np.array([0.045, 0.0, -0.06]) * g.normal(0, 1)) if tone is None else tone
    low = float(fbm(np.array([[c[0] * 0.17, c[1] * 0.17, 3.0]]), 2, 4)[0])
    n = g.beta(1.3, 1.5)
    water = lambda x, y: np.full(np.shape(x), z + sink * (low - 0.25))
    for q in big:
        q = np.array(q)
        if min(np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0])) < 0.08:
            continue
        p = flag(q, z + g.normal(0, 0.006), s(), s(), g, water, dish=worn, chips=[k for k in range(4) if g.random() < 0.07], mat=mat, number=n, skirt=0.16, plain=plain)
        p.c[:, :3] = tone * (0.72 + 0.28 * p.m[:, :1])
        p.m[:, 2] = np.clip(0.9 * (1 - p.m[:, 0]) + 0.35 * fbm(p.v * 0.35, 3, 9), 0, 1)
        out.append(p)
    return out


def field(x0, x1, y0, y1, z, row=(0.8, 1.2), long=(1.0, 2.1), keep=None, mat='paving', plain=None):
    out, y = [], y0
    while y < y1 - 0.05:
        d = g.uniform(*row)
        y2 = y1 if y + d > y1 - row[0] * 0.7 else y + d
        x = x0
        while x < x1 - 0.05:
            w = g.uniform(*long)
            x2 = x1 if x + w > x1 - long[0] * 0.7 else x + w
            j = lambda: g.uniform(0.004, 0.013)
            if keep is None or keep((x + x2) / 2, (y + y2) / 2):
                out += slab([(x + j(), y + j()), (x2 - j(), y + j()), (x2 - j(), y2 - j()), (x + j(), y2 - j())], z, mat=mat, plain=bool(plain and plain((x + x2) / 2, (y + y2) / 2)))
            x = x2
        y = y2
    return out


def way(points, width, z, n_across=2, row=(0.8, 1.25)):
    """A paved way along a curve."""
    P = spline(points, 200)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    out, s = [], 0.0
    at = lambda q: np.array([np.interp(q, L, P[:, 0]), np.interp(q, L, P[:, 1])])
    nor = lambda q: (lambda d: np.array([d[1], -d[0]]) / np.hypot(*d))(at(min(q + 0.2, L[-1])) - at(max(q - 0.2, 0)))
    while s < L[-1] - 0.3:
        s2 = min(L[-1], s + g.uniform(*row))
        cuts = np.r_[0, np.sort(g.uniform(0.3, 0.7, n_across - 1)), 1] - 0.5 if n_across == 2 else np.linspace(-0.5, 0.5, n_across + 1) + np.r_[0, g.normal(0, 0.05, n_across - 1), 0]
        a, b, na, nb = at(s + 0.008), at(s2 - 0.008), nor(s), nor(s2)
        for u, v in zip(cuts[:-1], cuts[1:]):
            w = width * g.uniform(0.97, 1.05)
            q = [a + na * (u * w + 0.007), a + na * (v * w - 0.007), b + nb * (v * w - 0.007), b + nb * (u * w + 0.007)]
            out += slab(q, z, worn=0.008)
        s = s2
    return out


_rail = {}


def rail(O, a, b, z, seed=0, ruin=0.08):
    """A balustrade between two points."""
    r = np.random.default_rng(seed)
    if not _rail:
        _rail['post'] = [kit.to_mesh(rail_post(k, 1.45, k % 2), f'post{k}') for k in range(2)]
        _rail['panel'] = [kit.to_mesh(rail_panel(1.92, 1.0, 3 + k, s), f'panel{k}') for k, s in enumerate((0, 0, 1))]
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    n = max(1, int(round(L / 2.2)))
    yaw = math.degrees(math.atan2(*(b - a)[::-1]))
    for i in range(n + 1):
        q = a + (b - a) * i / n
        put(_rail['post'][int(r.integers(2))], 'rail.post', C, O @ T(q[0], q[1], z) @ R('Z', yaw + r.normal(0, 1)) @ R('X', r.normal(0, 1.1)))
        if i < n and r.random() > ruin * 0.5:
            m = q + (b - a) / n / 2
            k = 2 if r.random() < ruin else int(r.integers(2))
            put(_rail['panel'][k], 'rail.panel', C, O @ T(m[0], m[1], z) @ R('Z', yaw + 180 * int(r.integers(2))) @ R('X', r.normal(0, 0.6)) @ S(L / n / 2.2, 1, 1))


# ---------------------------------------------------------------- water

def ink_pool(O):
    """洗墨池: where brushes have been washed for six hundred years. Its water is black, so it holds the tower's image."""
    x0, x1, y0, y1 = INK
    X, Y = np.meshgrid(np.linspace(x0 - 0.3, x1 + 0.3, 12), np.linspace(y0 - 0.3, y1 + 0.3, 24), indexing='ij')
    w = Part(np.stack([X, Y, np.full(X.shape, INK_Z)], -1).reshape(-1, 3), quads(np.arange(X.size).reshape(X.shape)), None, 'water')
    put(w, 'pond.ink', C, O, flags='noshadow')
    # The lotus pool has its water from the pack water (client/scripts/stage/water.mjs). This sheet lies a hair under
    # that one, so the pool is never dry when that pack is not there.
    a = np.linspace(0, 2 * math.pi, 49)[:-1]
    rr = (LOTUS_R + 0.25) * (1.0 + 0.05 * np.sin(3 * a + 1) + 0.03 * np.sin(5 * a))
    w = H.loft([np.stack([LOTUS[0] + rr * q * np.cos(a), LOTUS[1] + rr * q * np.sin(a), np.full(48, LOTUS_Z - 0.008)], 1) for q in (1.0, 0.6, 0.02)], 'water')
    if kit.face_normals(w.v, w.f)[:, 2].sum() < 0:
        w.flip()
    put(w, 'pond.lotus', C, O, flags='noshadow')
    out = []
    corner = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    for k in range(4):
        a, b = np.array(corner[k]), np.array(corner[(k + 1) % 4])
        L = np.linalg.norm(b - a)
        d = (b - a) / L
        yaw = math.degrees(math.atan2(d[1], d[0]))
        s = -0.35
        while s < L + 0.30:
            l = g.uniform(1.0, 1.9)
            if s + l > L - 0.4:
                l = L + 0.35 - s
            q = a + d * (s + l / 2)
            t = H.block((l - 0.014, 0.62, 0.34), int(g.integers(9999)), bevel=0.04, rough=0.02).rot('X', g.normal(0, 0.8)).rot('Y', g.normal(0, 0.35))
            t.rot('Z', yaw).move(q[0] + d[1] * 0.20, q[1] - d[0] * 0.20, RIM_Z - 0.17 + g.normal(0, 0.012))
            t.dye(np.clip(g.normal(0.88, 0.14), 0.5, 1.25) * (1 + np.array([0.03, 0, -0.04]) * g.normal(0, 1)))
            out.append(t)
            s += l
        # The wall under the coping: outside to the lawn, inside down into the water.
        for side, h, z0 in ((1, 1.8, -0.80), (-1, 1.2, -0.18)):
            w = box((L + (0.7 if side > 0 else 0), 0.16, h), 0.02, seg=(max(3, int(L / 1.2)), 1, 2), grain=0, mat='ashlar')
            w.v += 0.015 * fbm(w.v * 1.6, 3, k)[:, None]
            w.rot('Z', yaw).move(*(a + d * L / 2 + np.array([d[1], -d[0]]) * (0.36 if side > 0 else 0.02)), z0 + h / 2)
            w.dye(0.62 if side < 0 else 0.8)
            out.append(w)
    p = join(out)
    p.grow(0.30 + 0.55 * fbm(p.v * 0.7, 3, 5) + 0.35 * smooth(INK_Z + 0.16, INK_Z, p.v[:, 2]))
    p.m[:, 3] = np.maximum(p.m[:, 3], smooth(INK_Z + 0.14, INK_Z + 0.02, p.v[:, 2]))
    put(p, 'ink.rim', C, O, lit=True)
    # A block to kneel at, the washing stones, a bronze water dropper left there.
    q = [stone((1.5, 0.95, 0.42), 77, 0.4, 0.02, 0.10, mat='carved').move(x1 + 1.1, -29.5, 0.28), stone((0.8, 0.5, 0.20), 78, 0.3, 0.02, 0.06, mat='basalt').move(x1 + 0.95, -29.4, 0.55),
         lathe([(0.0, 0.0), (0.11, 0.01), (0.16, 0.09), (0.13, 0.18), (0.07, 0.22), (0.08, 0.26), (0.0, 0.25)], 14, 'bronze').move(x1 + 1.45, -29.7, 0.45)]
    put(join(q), 'ink.block', C, O)


_leaf = None


def lotus(O, places, z, seed):
    """Lotus leaves on their stems and flat on the water, a few flowers. places: [(x, y, how many, how wide)]."""
    global _leaf
    r = np.random.default_rng(seed)
    if _leaf is None:
        _leaf = []
        for k, (dish, wave) in enumerate(((0.05, 0.02), (0.30, 0.05), (0.42, 0.10), (-0.22, 0.09))):
            a = np.linspace(0, 2 * math.pi, 19)[:-1]
            rows = [np.stack([np.cos(a) * q, np.sin(a) * q, dish * q ** 1.7 * 0.5 + wave * q * np.sin(a * 5 + k * 2) * q], 1) for q in (0.03, 0.35, 0.70, 1.0)]
            p = Part(np.concatenate(rows), quads(np.arange(72).reshape(4, 18)[:, np.arange(19) % 18].T), None, 'cloth_dark')
            if kit.face_normals(p.v, p.f)[:, 2].sum() < 0:
                p.flip()
            rr = np.hypot(p.v[:, 0], p.v[:, 1])
            veins = 0.5 + 0.5 * np.cos(np.arctan2(p.v[:, 1], p.v[:, 0]) * 9)
            p.c = (np.array([1.35, 1.75, 0.62]) * (0.72 + 0.28 * veins + 0.25 * (rr < 0.2))[:, None])
            p.uv = p.v[p.f][..., :2].copy()
            p.m[:, 2], p.m[:, 3] = 0.7, 0.10 + 0.16 * rr
            _leaf.append(kit.to_mesh(p, f'cloth.lotus{k}'))
        pet = []
        for ring_, (n, tilt, s) in enumerate(((8, 62, 1.0), (7, 38, 0.86), (5, 16, 0.66))):
            for k in range(n):
                u, v = np.linspace(0, 1, 5), np.linspace(-1, 1, 3)
                U, V = np.meshgrid(u, v, indexing='ij')
                w = 0.055 * np.sin(np.clip(U * 0.92 + 0.08, 0, 1) * math.pi) ** 0.7
                q = Part(np.stack([V * w * 2, 0.05 * V * V - 0.05 * U ** 2, U * 0.24], -1).reshape(-1, 3), quads(np.arange(15).reshape(5, 3)), None, 'cloth_white')
                q.c = np.repeat([[1.7, 1.45, 1.5], [1.7, 1.35, 1.42], [1.65, 1.1, 1.25], [1.5, 0.80, 1.0], [1.35, 0.5, 0.75]], 3, 0)
                q.m[:, 2] = 0.8
                pet.append(q.scale(s).rot('X', tilt).rot('Z', k * 360 / n + ring_ * 20))
        pet.append(lathe([(0.02, 0.0), (0.05, 0.06), (0.055, 0.075), (0.0, 0.078)], 8, 'cloth_gold'))
        _leaf.append(kit.to_mesh(join(pet), 'cloth.lotusflower'))
        st = tube([(0, 0, -0.6), (0.01, 0.01, 0.3), (0, 0, 1.0)], [0.016, 0.014, 0.011], 5, mat='cloth_dark').dye((1.1, 1.6, 0.6))
        _leaf.append(kit.to_mesh(st, 'cloth.stem'))
    for x, y, n, w in places:
        for k in range(n):
            a, q = r.uniform(0, 6.28), w * math.sqrt(r.random())
            px, py = x + q * math.cos(a), y + q * math.sin(a) * 0.8
            up = 0.0 if r.random() < 0.45 else r.uniform(0.18, 0.75)
            s = r.uniform(0.22, 0.46)
            j = 0 if up == 0 else int(r.integers(1, 4))
            put(_leaf[j], _leaf[j].name, C, O @ T(px, py, z + 0.012 + up) @ R('X', r.normal(0, 3 if up == 0 else 12) * (up > 0)) @ R('Y', r.normal(0, 12) * (up > 0)) @ R('Z', r.uniform(0, 360)) @ S(s), tint=tuple(np.clip(0.80 + r.normal(0, 0.10) + np.array([r.uniform(0, 0.2), 0, 0]), 0, 1)))
            if up > 0:
                put(_leaf[5], _leaf[5].name, C, O @ T(px, py, z) @ S(1, 1, up))
        for k in range(max(1, n // 9)):
            a, q = r.uniform(0, 6.28), w * math.sqrt(r.random()) * 0.8
            px, py, up = x + q * math.cos(a), y + q * math.sin(a) * 0.8, r.uniform(0.45, 0.85)
            put(_leaf[4], _leaf[4].name, C, O @ T(px, py, z + up) @ R('X', r.normal(0, 9)) @ R('Z', r.uniform(0, 360)) @ S(r.uniform(0.8, 1.25)))
            put(_leaf[5], _leaf[5].name, C, O @ T(px, py, z) @ S(1, 1, up))


def lotus_edge(O):
    """The lotus pool's shore: flat rocks and laid blocks that lean in, one low shelf to sit on."""
    kinds = [kit.to_mesh(stone(s, 500 + k, 0.35, 0.05, 0.30, 1.4, 0.05, mat='boulder', bottom=False), f'shore{k}') for k, s in enumerate(((1.7, 1.1, 0.75), (1.2, 0.9, 0.6), (0.8, 0.65, 0.45), (2.1, 1.2, 0.5)))]
    a = 0.0
    while a < 2 * math.pi - 0.05:
        k = int(g.choice(4, p=(0.30, 0.34, 0.24, 0.12)))
        w = (1.7, 1.2, 0.8, 2.1)[k]
        r = LOTUS_R * (1.0 + 0.05 * math.sin(3 * a + 1) + 0.03 * math.sin(5 * a)) + g.normal(0.30, 0.16)
        x, y = LOTUS[0] + r * math.cos(a), LOTUS[1] + r * math.sin(a)
        put(kinds[k], kinds[k].name, C, O @ T(x, y, -0.22 + g.uniform(-0.06, 0.12)) @ R('Z', math.degrees(a) + 90 + g.normal(0, 14)) @ R('X', g.normal(4, 6)) @ R('Y', g.normal(0, 5)) @ S(g.uniform(0.85, 1.2)), tint=tuple(np.clip(np.full(3, g.normal(0.85, 0.1)), 0.5, 1)))
        a += w * 0.86 / r
        if g.random() < 0.35:
            r2 = r + g.uniform(0.7, 1.3) * g.choice([-1, 1])
            put(kinds[2], kinds[2].name, C, O @ T(LOTUS[0] + r2 * math.cos(a), LOTUS[1] + r2 * math.sin(a), -0.30 if r2 < r else -0.10) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.5, 1.0)))


# ---------------------------------------------------------------- the gate

def small_gate(O, text='藏经阁', top=3.45):
    """One bay, two old posts, a heavy little roof, the name of the place on a board."""
    half = 2.55
    lamps = []
    for s in (-1, 1):
        put(old(timber.column(0.29, top, 61 + s, cracks=3, bare_to=2.4, mat='timber_red'), 60 + s, 0.4), f'gate.column{s}', C, O @ T(s * half, 0, 0) @ R('X', g.normal(0, 0.5)))
        foot = join([stone((1.15, 1.15, 0.34), 71 + s, 0.4, 0.02, 0.10, mat='carved').move(0, 0, 0.12), lathe([(0.50, 0.26), (0.47, 0.42), (0.36, 0.52), (0.28, 0.54)], 20, 'carved')])
        for q in (-1, 1):
            foot = join([foot, stone((0.34, 1.0, 1.15), 74 + q, 0.35, 0.02, 0.10, mat='carved', taper=0.18).move(0, q * 0.86, 0.62)])
        put(foot, 'gate.foot', C, O @ T(s * half, 0, 0))
    parts = [timber.beam(2 * half, 0.42, 0.30, 4, 'timber_dark', over=0.55).move(0, 0, top - 0.25), timber.beam(2 * half, 0.30, 0.24, 5, 'timber_dark', over=0.1).move(0, 0, top - 1.36), box((2 * half + 1.3, 0.44, 0.13), 0.025, seg=(4, 1, 1), grain=0, mat='timber_dark').move(0, 0, top + 0.03)]
    for x in (-1.75, 1.75):
        parts.append(box((0.16, 0.20, 0.80), 0.02, mat='timber_dark').move(x, 0, top - 0.84))
    put(old(join(parts), 12), 'gate.beams', C, O)
    dg, tp = timber.dougong(2, 0.42, 21, pitch=0.252)
    dg.scale(0.55).paint('timber_dark', keep=('timber_paint',))
    me = kit.to_mesh(old(dg, 4, 0.05), 'gate.dougong')
    for x in (-half, -0.85, 0.85, half):
        put(me, 'gate.dougong', C, O @ T(x, 0, top + 0.08))
    zt = top + 0.08 + tp * 0.55
    rf = timber.Roof(half + 1.35, 1.60, zt - 0.16, lift=0.55, push=0.2, gable=1.0, reach=2.2, seed=9, sag=0.05, slope=0.26, curve=0.12, overhang=0.9)
    run, small = timber.tile_runs(), timber.small_pieces()
    under, a_ = rf.under()
    rdg, b_ = rf.ridges(0.50, 0.28, 0.36)
    by = {}
    for n, m in rf.tiles() + a_ + b_:
        by.setdefault(n, []).append(m)
    tiles = [H.scatter(kit.thin({**run, **small}[n], max(24, int({**run, **small}[n].tris * 0.32)), n), np.array(m), H.tones(g, len(m), 0.08, 0.02)) for n, m in by.items()]
    roof = join([under, rdg, rf.gables()] + tiles)
    roof.mat = np.where(roof.mat == mid('timber_red'), mid('timber_dark'), roof.mat)
    put(roof, 'gate.roof', C, O @ R('Y', 0.5))
    pur = [tube([(x, s * 0.50, zt + 0.02) for x in np.linspace(-half - 0.9, half + 0.9, 6)], 0.085, 8, mat='timber_dark') for s in (-1, 1)] + [tube([(x, 0, zt + 0.42) for x in np.linspace(-half - 0.6, half + 0.6, 4)], 0.11, 8, mat='timber_dark')]
    put(join(pur), 'gate.purlins', C, O)
    # The board.
    w, h = 2.35, 0.78
    v, t = kit.glyph_tris(text, 0.52, font=H.font(), spacing=1.2, extrude_=0.02, bevel=0.010, res=2, bold=0.008)
    v[:, 2] += 0.055
    b = join([box((w, h, 0.09), 0.02, seg=(3, 1, 1), grain=0, mat='lacquer_black'), Part(v, t, None, 'gold_leaf').dye((1.4, 1.3, 1.1))] +
             [box((w + 0.10, 0.10, 0.14), 0.02, grain=0, mat='gold_leaf').move(0, s * (h / 2), 0) for s in (-1, 1)] + [box((0.10, h + 0.10, 0.14), 0.02, grain=1, mat='gold_leaf').move(s * (w / 2), 0, 0) for s in (-1, 1)])
    put(b.rot('X', 90), 'gate.board', C, O @ T(0, -0.30, top - 0.80) @ R('X', 6))
    ln = kit.to_mesh(silk_lantern(0.62, 0.28, 31, 0.35, 0.9, 0.2), 'gate.lantern')
    for s in (-1, 1):
        m = O @ T(s * 1.75, -0.62, top + 0.02) @ R('Z', g.uniform(0, 360))
        put(ln, 'gate.lantern', C, m)
        lamps.append(dict(position=H.page_point(m @ T(0, 0, -0.95)), power=0.55, reach=8, size=0.3))
    return lamps


# ---------------------------------------------------------------- pavilions

def desk(O, seed):
    """A low table left in the middle of a line: a book held open by a stone, brushes, ink, a cold cup, a stool pushed back."""
    r = np.random.default_rng(seed)
    out = [box((1.55, 0.72, 0.06), 0.014, seg=(2, 1, 1), grain=0, mat='timber_dark').move(0, 0, 0.76)]
    out += [box((0.07, 0.07, 0.73), 0.012, mat='timber_dark').move(sx * 0.68, sy * 0.28, 0.365) for sx in (-1, 1) for sy in (-1, 1)]
    out += [box((1.36, 0.045, 0.07), 0.01, grain=0, mat='timber_dark').move(0, sy * 0.28, 0.66) for sy in (-1, 1)]
    out += [book(0.42, 0.30, 5).rot('Z', 8).move(-0.05, -0.05, 0.80), box((0.09, 0.05, 0.04), 0.01, mat='basalt').move(0.06, 0.02, 0.85)]
    out += [box((0.24, 0.17, 0.045), 0.012, mat='basalt').move(0.48, 0.05, 0.81), box((0.13, 0.03, 0.03), 0.006, grain=0, mat='lacquer_black').rot('Z', 30).move(0.50, 0.08, 0.85)]
    out.append(lathe([(0.0, 0.0), (0.055, 0.0), (0.06, 0.16), (0.052, 0.16), (0.05, 0.02)], 12, 'bamboo').move(0.60, 0.22, 0.79))
    for k in range(4):
        a = r.uniform(0, 6.28)
        out.append(tube([(0.60, 0.22, 0.81), (0.60 + 0.05 * math.cos(a), 0.22 + 0.05 * math.sin(a), 1.08)], 0.006, 5, mat='bamboo'))
    out.append(lathe([(0.0, 0.0), (0.03, 0.0), (0.05, 0.05), (0.045, 0.052), (0.0, 0.03)], 12, 'plaster_white').move(-0.55, 0.12, 0.79))
    out += [box((0.24, 0.30, 0.055), 0.008, mat='cloth_blue').rot('Z', 10 * k).move(-0.55, -0.16, 0.82 + 0.056 * k) for k in range(3)]
    st = join([lathe([(0.0, 0.0), (0.19, 0.0), (0.24, 0.12), (0.25, 0.24), (0.22, 0.38), (0.19, 0.44), (0.0, 0.45)], 16, 'timber_dark')]).move(0.12, -0.92, 0)
    return join(out + [st])


def book(w, h, n=6):
    """An open thread-bound book, lying. Pages bow up from the back."""
    out = []
    for s in (-1, 1):
        u = np.linspace(0, 1, 7)
        z = 0.018 + 0.10 * w * np.sin(u * math.pi * 0.92) * (1 - 0.35 * u)
        P = np.stack([s * u * w, np.zeros(7), z], 1)
        for y0, y1 in ((-h / 2, h / 2),):
            V = np.concatenate([P + [0, y0, 0], P + [0, y1, 0], P * [1, 0, 0] + [0, y1, 0.004], P * [1, 0, 0] + [0, y0, 0.004]])
            ids = np.arange(28).reshape(4, 7)[np.arange(5) % 4]
            q = Part(V, quads(ids), None, 'old_paper')
            mid_ = V.mean(0)
            if np.sum(kit.face_normals(q.v, q.f) * (q.v[q.f].mean(1) - mid_)) < 0:
                q.flip()
            q.uv = q.v[q.f][..., :2].copy()
            q.dye((1.75, 1.7, 1.6))
            out.append(q)
        # Columns of writing.
        r = np.random.default_rng(int(w * 1000) + s)
        A = []
        for k in range(1, 2 * n - 1):
            x = s * k / (2 * n - 1) * w
            zz = float(np.interp(abs(x) / w, u, z)) + 0.004
            for q in range(int(r.integers(8, 13)) if r.random() > 0.1 else 3):
                y = h * (0.39 - q * 0.065)
                c = w / (2 * n) * 0.62
                for a, b, l, e in ((0, 0.2, 0.9, 0.18), (0, -0.25, 1.0, 0.18), (0.05, 0, 0.2, 1.0)):
                    if r.random() < 0.85:
                        A.append(T(x + a * c, y + b * c, zz) @ S(l * c, e * c, 1))
        ink = Part([(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)], [[0, 1, 2, 3]], None, 'lacquer_black')
        out.append(many(ink, np.array(A)))
    out.append(box((2 * w + 0.03, h + 0.03, 0.010), 0.003, grain=0, mat='cloth_blue').move(0, 0, 0.003))
    return join(out)


def study(O, name, seed, a_col=1.95):
    """A six-sided open pavilion with a bench rail, lit by one lantern."""
    r = np.random.default_rng(seed)
    n = 6
    t = math.tan(math.pi / n)
    B = O @ R('Z', r.uniform(-12, 12))
    base = []
    for a, z0, z1 in ((a_col + 1.05, -0.6, 0.22), (a_col + 0.62, 0.1, 0.46)):
        s = 2 * a * t
        w = box((s, 0.30, z1 - z0 - 0.12), 0.02, seg=(3, 1, 1), grain=0, mat='ashlar').move(0, -a + 0.17, (z0 + z1 - 0.12) / 2)
        m = max(2, int(round(s / 1.2)))
        e = [H.block((s / m - 0.012, 0.62, 0.15), seed * 9 + k).move(-s / 2 + (k + 0.5) * s / m, -a + 0.30, z1 - 0.07) for k in range(m)]
        base += [join([w] + e).rot('Z', 60 * k) for k in range(n)]
    base.append(H.disc(n, a_col + 0.3, 0.44, 'paving'))
    b = join(base)
    b.grow(0.25 + 0.5 * fbm(b.v * 0.9, 3, seed))
    # A ring of flags round its foot, on a bed that closes the hollow it stands in.
    apron = join([ring_stones(3.0, 4.2, 18, 0.07, seed + 40), ring_stones(4.2, 5.3, 24, 0.04, seed + 41), H.disc(16, 6.0, -0.10, 'soil').dye(0.8)])
    put(apron, f'{name}.apron', C, B)
    put(b, f'{name}.base', C, B)
    ch = 2.65
    s = 2 * a_col * t
    side = [H.post(0.14, ch, seed + 1, 'timber_red').move(-s / 2, -a_col, 0.46), lathe([(0.24, 0.44), (0.24, 0.50), (0.17, 0.58)], 14, 'carved').move(-s / 2, -a_col, 0),
            box((s, 0.13, 0.20), 0.02, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, -a_col, ch + 0.32), box((s + 0.2, 0.24, 0.09), 0.015, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, -a_col, ch + 0.48)]
    lat = H.bars([(-s / 2 + 0.12, -a_col, z) for z in (ch - 0.12, ch + 0.06)] + [(x, -a_col, ch - 0.12) for x in np.linspace(-s / 2 + 0.25, s / 2 - 0.25, 9)], [(s / 2 - 0.12, -a_col, z) for z in (ch - 0.12, ch + 0.06)] + [(x, -a_col, ch + 0.20) for x in np.linspace(-s / 2 + 0.25, s / 2 - 0.25, 9)], 0.035, 0.035)
    H.around(old(join(side + [lat]), seed), f'{name}.side', C, B, n)
    bench = [box((s - 0.2, 0.36, 0.06), 0.012, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, -a_col + 0.10, 0.90)]
    A = [(x, -a_col + 0.05, 0.48) for x in np.linspace(-s / 2 + 0.2, s / 2 - 0.2, 8)]
    bench.append(H.bars(A, [(x, y, 0.88) for x, y, _ in A], 0.04, 0.04))
    A = [(x, -a_col - 0.06, 0.93) for x in np.linspace(-s / 2 + 0.2, s / 2 - 0.2, 11)]
    bench.append(H.bars(A, [(x, y - 0.20, 1.30) for x, y, _ in A], 0.03, 0.03))
    bench.append(H.bars([(-s / 2 + 0.05, -a_col - 0.27, 1.32)], [(s / 2 - 0.05, -a_col - 0.27, 1.32)], 0.05, 0.06, up=(0, 0, 1)))
    H.around(old(join(bench), seed + 2), f'{name}.bench', C, B, n, first=lambda k: k not in (0,))
    dg, tp = timber.dougong(2, 0.42, seed + 3, both=False, pitch=0.252)
    dg.scale(0.45).paint('timber_dark', keep=('timber_paint',))
    me = kit.to_mesh(dg, f'{name}.dougong')
    for k in range(n):
        for x, q in ((-s / 2, -30), (0, 0)):
            put(me, me.name, C, B @ R('Z', 60 * k) @ T(x, -a_col, ch + 0.50) @ R('Z', q))
    rf = H.RingRoof(n, 0.22, a_col + 1.55, ch + 0.72, lift=0.75, push=0.24, slope=0.30, curve=0.145, sag=0.05, seed=seed, pitch=0.34, length=0.36, overhang=1.05)
    H.around(rf.side(seed, 0.08, crown=False), f'{name}.roof', C, B, n)
    H.around(rf.hip_ridge(seed, 0.28, 0.42), f'{name}.hip', C, B, n)
    fin = lathe([(0.42, -0.25), (0.40, 0.0), (0.24, 0.10), (0.20, 0.18), (0.30, 0.30), (0.32, 0.44), (0.20, 0.60), (0.10, 0.70), (0.13, 0.80), (0.06, 0.95), (0.0, 1.05)], 16, 'tile_glaze')
    put(fin, f'{name}.finial', C, B @ T(0, 0, rf.top - 0.05))
    put(desk(None, seed), f'{name}.desk', C, B @ T(0.2, 0.15, 0.45) @ R('Z', r.uniform(-25, 25)))
    ln = kit.to_mesh(silk_lantern(0.62, 0.27, seed, 0.30, 0.95, 0.15), f'{name}.lantern')
    m = B @ T(-0.5, 0.5, ch + 0.30)
    put(ln, ln.name, C, m)
    return [dict(position=H.page_point(m @ T(0, 0, -0.75)), power=0.8, reach=8, size=0.3)]


# ---------------------------------------------------------------- what is left lying

def sunning(O):
    """晒书: on a dry afternoon the books are carried out and laid open in the sun, on trestles and mats."""
    r = np.random.default_rng(66)
    bk = [kit.to_mesh(book(0.34, 0.46, 5), f'book{k}') for k in range(1)]
    tb = join([box((2.6, 0.95, 0.07), 0.015, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, 0, 0.80)] + [box((0.08, 0.08, 0.80), 0.012, mat='timber_dark').rot('X', 9 * sy).move(sx * 1.05, sy * 0.33, 0.40) for sx in (-1, 1) for sy in (-1, 1)] + [box((0.06, 0.7, 0.06), 0.01, grain=1, mat='timber_dark').move(sx * 1.05, 0, 0.3) for sx in (-1, 1)])
    tb = kit.to_mesh(old(tb, 5, 0.1), 'trestle')
    mat_ = Part(*_mat(3.0, 1.6))
    mat_ = kit.to_mesh(mat_.dye((1.1, 1.0, 0.8)), 'mat')
    slips = kit.to_mesh(slip_book(26, 0.42, 0.045, 0.010, roll=0.0).rot('X', -90), 'slips.flat')
    px, py = PAGODA
    for a, d, kind in ((-128, 17.6, 0), (-117, 17.9, 1), (-141, 17.4, 1), (-62, 17.7, 0), (-52, 17.5, 1), (-155, 17.8, 0)):
        q = math.radians(a)
        m = O @ T(px + d * math.cos(q), py + d * math.sin(q), 0.13) @ R('Z', a + 90 + r.normal(0, 7))
        if kind == 0:
            put(tb, 'trestle', C, m)
            for x in (-0.95, -0.15, 0.72):
                if r.random() < 0.9:
                    put(bk[0], 'book0', C, m @ T(x + r.normal(0, 0.04), r.normal(0, 0.1), 0.835) @ R('Z', r.normal(0, 12)) @ S(r.uniform(0.85, 1.1)))
        else:
            put(mat_, 'mat', C, m @ T(0, 0, 0.02))
            for x in (-1.0, 0.0, 1.0):
                if r.random() < 0.65:
                    put(bk[0], 'book0', C, m @ T(x, r.normal(0, 0.25), 0.045) @ R('Z', r.normal(0, 25)))
                else:
                    put(slips, 'slips.flat', C, m @ T(x, r.normal(0, 0.1), 0.05) @ R('Z', r.normal(90, 12)))
    # A basket on two wheels, half unloaded.
    c = [box((1.5, 0.85, 0.06), 0.01, seg=(2, 1, 1), grain=0, mat='timber_dark').move(0, 0, 0.62)]
    c += [H.bars([(-0.72 + k * 0.144, s * 0.40, 0.65) for k in range(11)], [(-0.72 + k * 0.144, s * 0.46, 1.10) for k in range(11)], 0.035, 0.025) for s in (-1, 1)]
    c += [box((1.55, 0.05, 0.06), 0.01, grain=0, mat='timber_dark').move(0, s * 0.46, 1.12) for s in (-1, 1)]
    for s in (-1, 1):
        w = [lathe([(0.52, -0.04), (0.60, -0.04), (0.60, 0.04), (0.52, 0.04), (0.52, -0.04)], 22, 'timber_dark'), lathe([(0.0, -0.09), (0.09, -0.08), (0.09, 0.08), (0.0, 0.09)], 10, 'timber_dark')]
        w += [box((0.05, 1.08, 0.04), 0.006, grain=1, mat='timber_dark').rot('Z', q) for q in (0, 36, 72, 108, 144)]
        c.append(join(w).rot('X', 90).move(-0.1, s * 0.56, 0.60))
        c.append(tube([(0.7, s * 0.34, 0.66), (1.7, s * 0.30, 0.52), (2.25, s * 0.28, 0.30)], 0.035, 7, mat='timber_dark'))
    c += [box((0.32, 0.46, 0.09), 0.01, mat=('cloth_blue', 'old_paper')[k % 2]).rot('Z', r.normal(0, 8)).move(-0.45 + 0.36 * (k % 3), r.normal(0, 0.08), 0.70 + 0.095 * (k // 3)).dye(1.5) for k in range(8)]
    put(old(join(c), 8, 0.2), 'cart', C, O @ T(8.9, -9.4, 0.12) @ R('Z', 205) @ R('Y', 3))


def _mat(w, h):
    X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, 7), np.linspace(-h / 2, h / 2, 4), indexing='ij')
    Z = 0.02 * np.clip(noise(np.stack([X * 1.5, Y * 1.5, X * 0], -1), 3), 0, 1) + 0.006
    v = np.stack([X, Y, Z], -1).reshape(-1, 3)
    f = quads(np.arange(28).reshape(7, 4))
    return v, f, v[f][..., [1, 0]].copy(), 'bamboo'


def slip_book(n, h, w, t, roll=0.35, seed=0, wave=0.3, marks='lacquer_black', gap=0.10, cols=9):
    """A book of bamboo slips on cords, upright, partly rolled up. Runs along x, faces -y, middle at the origin.
    roll: share of it that is still rolled."""
    r = np.random.default_rng(seed)
    step = w * (1 + gap)
    k = int(n * roll)
    P, a = [], []
    # Wind up the rolled part from its open end, then let the rest run out in a slow wave.
    x, y, th = 0.0, 0.0, 0.0
    for i in range(n - k):
        P.append((x, y))
        a.append(th)
        th = wave * math.sin(i * step / h * 1.9 + seed)
        x, y = x - step * math.cos(th), y - step * math.sin(th)
    P, a = [np.array(q) for q in P[::-1]], a[::-1]
    pos, th = np.array(P[-1]), a[-1]
    rad = 0.16 * h + 0.012 * k * t * 40 * 0.2
    for i in range(k):
        rr = max(rad * (1 - 0.62 * i / max(k, 1)), 0.05 * h)
        th += step / rr
        pos = pos + step * np.array([math.cos(th), math.sin(th)])
        P.append(pos.copy())
        a.append(th)
    P, a = np.array(P), np.array(a)
    P = P - (P.min(0) + P.max(0)) / 2
    M = np.zeros((n, 4, 4))
    M[:, 0, 0], M[:, 1, 0], M[:, 0, 1], M[:, 1, 1], M[:, 2, 2], M[:, 3, 3] = np.cos(a), np.sin(a), -np.sin(a), np.cos(a), 1, 1
    M[:, 0, 3], M[:, 1, 3], M[:, 2, 3] = P[:, 0], P[:, 1], r.normal(0, 0.012 * h, n)
    out = [H.scatter(box((w, t, h), min(w, t) * 0.2, mat='bamboo'), M, H.tones(r, n, 0.16, 0.05) * 1.25)]
    N = np.stack([np.sin(a), -np.cos(a)], 1)
    for z in (-0.32 * h, 0.32 * h, 0.0):
        for sd in (-1, 1):
            q = np.c_[P + N * sd * (t * 0.5 + 0.004 * h), np.full(n, z) + 0.004 * h * ((np.arange(n) % 2) * 2 - 1) * sd]
            out.append(tube(q, 0.010 * h, 4, caps=False, mat='cloth_red'))
    if marks:
        A, tone = [], []
        for i in range(n - max(0, k - 2)):
            m = int(r.integers(cols - 3, cols + 1))
            for j in range(m):
                z = 0.43 * h - (j + 0.5) * 0.86 * h / cols
                if abs(abs(z) - 0.32 * h) < 0.02 * h or abs(z) < 0.02 * h:
                    continue
                s = 0.86 * h / cols * 0.62
                for u, v, l, b in ((0, 0.25, 0.8, 0.16), (0, -0.2, 0.9, 0.16), (0.05, 0, 0.18, 0.95), (-0.25, -0.05, 0.14, 0.6)):
                    if r.random() < 0.82:
                        A.append(M[i] @ T(u * s * 0.8, -(t * 0.5 + 0.002), z + v * s) @ S(l * s * 0.8, 1, b * s))
        c = Part([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0, 0.5), (-0.5, 0, 0.5)], [[0, 1, 2, 3]], None, marks)
        if len(A):
            out.append(many(c, np.array(A)))
    return join(out)


def build(O):
    lamps = []
    x, y = PAGODA
    P = O @ T(x, y, 0)
    floor = [ring_stones(15.0, 16.5, 64, 0.12, 21), ring_stones(16.5, 18.0, 66, 0.11, 22), ring_stones(18.0, 19.3, 74, 0.10, 23), ring_stones(19.3, 19.75, 60, 0.15, 24, mat='step')]
    # One way in and one way out through the ring of stones.
    put(join(floor), 'plaza', C, P, lit=True, angle=32)
    for a in (0, -70):
        fl = [steps(-2.7, 2.7, -16.75, -15.0, 0.12, 0.80, 4, 131 + a, hollow=0.02), steps(-2.4, 2.4, -14.35, -12.82, 0.80, 1.60, 5, 133 + a, hollow=0.02)]
        for s in (-1, 1):
            for q0, q1, z0, z1, w in ((-16.95, -15.0, 0.06, 0.86, 2.95), (-14.5, -12.8, 0.74, 1.66, 2.65)):
                L = math.hypot(q1 - q0, z1 - z0)
                fl.append(stone((0.42, L + 0.1, 0.30), 90 + s, 0.5, 0.014, 0.07, mat='step').rot('X', math.degrees(math.atan2(z1 - z0, q1 - q0))).move(s * w, (q0 + q1) / 2, (z0 + z1) / 2 - 0.04))
        put(join(fl), f'stairs{a}', C, P @ R('Z', a), lit=True)
    # The rail round the upper step, open where the stairs come up.
    e = 12.45
    t = math.tan(math.pi / 8)
    for k in range(8):
        B = P @ R('Z', 45 * k)
        s = e * t
        if k in (0,):
            rail(B, (-s, -e), (-2.9, -e), 1.60, k)
            rail(B, (2.9, -e), (s, -e), 1.60, k + 20)
        elif k == 6:
            pass
        else:
            rail(B, (-s, -e), (s, -e), 1.60, k, 0.12)
    floor = field(-6, 6, -49, -40.8, 0.10) + way(WAY, 3.0, 0.11)
    out_ = [(-16.2, 4.8), (-20.4, 2.7), (-29.0, -2.3), (-37.6, -7.0), (-44.7, -10.8)]
    floor += way(out_, 2.7, 0.11)
    floor += way([(12.0, -8.0), (15.5, -9.6), (19.3, -10.0)], 1.7, 0.09, row=(0.6, 1.0)) + way([(-18.6, 9.6), (-21.6, 10.4)], 1.7, 0.09, row=(0.6, 1.0))
    put(join(floor), 'ways', C, O, lit=True, angle=32)
    # Under every joint a dark bed.
    bed = [box((12.2, 8.4, 0.2), 0.01, seg=(6, 4, 1), mat='soil').move(0, -44.9, -0.12)]
    put(join(bed).dye(0.6), 'ways.bed', C, O)
    for s, sd in ((-1, 1), (1, 2)):
        rail(O, (s * 5.8, -48.8), (s * 5.8, -41.2), 0.08, 40 + sd)
    lamps += small_gate(O @ T(3.3, -41.6, 0.08) @ R('Z', -3))
    ink_pool(O)
    lotus_edge(O)
    lotus(O, [(-24.6, -18.6, 26, 2.6), (-18.6, -19.2, 14, 1.8), (-25.6, -12.4, 18, 2.2), (-17.0, -11.4, 9, 1.4)], LOTUS_Z, 8)
    lotus(O, [(-7.9, -36.0, 13, 1.5), (-8.4, -17.2, 10, 1.1), (0.4, -36.6, 5, 0.8)], INK_Z, 9)
    lamps += study(O @ T(22.5, -10, 0), 'east', 5)
    lamps += study(O @ T(-24.5, 10.5, 0), 'west', 17)
    lan = kit.to_mesh(stone_lantern(3, 2.5), 'stonelantern')
    cores = [kit.to_mesh(lantern_core(q, 2.5, k), f'core{k}') for k, q in enumerate((1.0, 0.6))]
    for k, (px, py) in enumerate(((6.4, -31.0), (6.6, -18.6), (-11.6, -33.4), (-11.9, -19.0), (-15.2, -3.4), (15.6, -6.6), (-31.5, -5.8))):
        m = O @ T(px, py, 0.02) @ R('Z', g.uniform(0, 60)) @ R('X', g.normal(0, 1.3))
        put(lan, 'stonelantern', C, m)
        c = k % 2
        put(cores[c], cores[c].name, C, m)
        lamps.append(dict(position=H.page_point(m @ T(0, 0, 1.75)), power=0.5 if c == 0 else 0.3, reach=7, size=0.25))
    sunning(O)
    return lamps
