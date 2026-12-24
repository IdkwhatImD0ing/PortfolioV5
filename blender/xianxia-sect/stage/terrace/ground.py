"""What people laid on the terrace: the pond's edge, wandering flagstone paths, the dry wall along the drop, steles,
lanterns and two small shrines. The rock and turf come from the rock pack; ground() reads its height."""
import json
import math
import os

import numpy as np

import bridge_stones as B
import kit as K
import parts as Q
from kit import Geo, P, R, S, T, TAU, along, fbm, frame, noise, rng, smooth, unit

UP = np.array([0, 0, 1.0])
MID = P(*K.SITE['TERRACE']['center'])[:2]
POND = P(*K.SITE['POND']['center'])[:2]
WATER = K.SITE['POND']['center'][1]
FIRM = 68.95       # lower ground than this is a cleft, not a place to walk
FONT = os.path.join(K.STAGE, 'in', 'terrace', 'sect-lyrics-brush.woff2')     # Ma Shan Zheng
_grid = None
_edge = None


def pond_radius(a):
    """Distance from the pond's middle to the water's edge at a compass angle (0 = +x, counter-clockwise from above):
    where the rock person's ground comes out of the water, or a bent oval while that is not known."""
    global _edge
    a = np.asarray(a, float)
    if _edge is None:
        t = np.linspace(0, TAU, 240, endpoint=False)
        p = np.stack([np.cos(t), np.sin(t), t * 0], 1)
        e = 1 / np.sqrt((np.cos(t) / 22.5) ** 2 + (np.sin(t) / 21.0) ** 2) * (1 + 0.055 * noise(p * 1.7 + 3.3, 21) + 0.028 * noise(p * 4.5, 22) - 0.02)
        if known():
            r = np.arange(12, 28, 0.2)
            h = np.stack([height(POND + p[:, :2] * x) for x in r], 1)
            wet = np.where(h < WATER - 0.02, r, 0).max(1)
            wet = np.where((wet > 14) & (wet < 27), wet, e)
            for _ in range(3):  # a loose stone in the bank is not the bank
                wet = np.median(np.stack([np.roll(wet, k) for k in range(-4, 5)]), 0)
            e = np.mean(np.stack([np.roll(wet, k) for k in range(-2, 3)]), 0) + 0.25 * noise(p * 6, 23)
        _edge = e
    return np.interp(np.mod(a, TAU), np.linspace(0, TAU, 241), np.append(_edge, _edge[0]))


def shore(xy):
    """How far a point is from the water's edge, metres; below zero is water."""
    d = np.asarray(xy, float)[..., :2] - POND
    return np.linalg.norm(d, axis=-1) - pond_radius(np.arctan2(d[..., 1], d[..., 0]))


def known():
    global _grid
    f = os.path.join(K.STAGE, 'in', 'terrace', 'ground')
    if _grid is None:
        _grid = {}
        if os.path.exists(f + '.json'):
            _grid = json.load(open(f + '.json'))
            _grid['h'] = np.fromfile(f + '.f32', np.float32).reshape(_grid['nx'], _grid['nz'])
    return bool(_grid)


def height(xy):
    """Height of the rock person's ground from the picture heights.mjs makes, or the plain 70."""
    xy = np.atleast_2d(np.asarray(xy, float))[:, :2]
    if not known():
        return np.full(len(xy), 70.0)
    h, s = _grid['h'], _grid['step']
    i = np.clip((xy * [1, -1] - [_grid['x0'], _grid['z0']]) / s, 0, [h.shape[0] - 1.001, h.shape[1] - 1.001])
    a = np.floor(i).astype(int)
    f = i - a
    return (h[a[:, 0], a[:, 1]] * (1 - f[:, 0]) * (1 - f[:, 1]) + h[a[:, 0] + 1, a[:, 1]] * f[:, 0] * (1 - f[:, 1])
            + h[a[:, 0], a[:, 1] + 1] * (1 - f[:, 0]) * f[:, 1] + h[a[:, 0] + 1, a[:, 1] + 1] * f[:, 0] * f[:, 1])


def ground(xy):
    z = height(xy)
    return np.where((z > 68.5) & (z < 72.5), z, 70.0)


def firm(x, y, reach=0.7):
    """The nearest spot where something can stand: level turf, no cleft and no loose rock under it."""
    a = np.arange(8) / 8 * TAU
    for far in np.arange(0, 9, 0.3):
        for t in np.arange(0, TAU, 0.5 if far else 9):
            p = np.array([x + far * math.cos(t), y + far * math.sin(t)])
            h = height(np.vstack([p, p + reach * np.stack([np.cos(a), np.sin(a)], 1), p + reach * 0.5 * np.stack([np.cos(a), np.sin(a)], 1)]))
            if h.min() > 69.5 and h.max() < 70.9 and np.ptp(h) < 0.16 and shore(p) > 0.9:
                if far > 1:
                    print(f'moved {far:.1f} m to firm ground: {x:.1f} {-y:.1f} -> {p[0]:.1f} {-p[1]:.1f}')
                return p
    return np.array([x, y])


def seat(x, y, z=0.0, turn=0.0, lean=0.0, r=None):
    m = T(x, y, float(ground([[x, y]])[0]) + z) @ R('Z', turn)
    return m if r is None else m @ R('X', r.normal(0, lean)) @ R('Y', r.normal(0, lean))


# ---------------------------------------------------------------- shared stones
def dry_wall(seed, k):
    """A bit of piled wall, 2.3 m long, 0.75 high, no two courses alike."""
    r = rng('drywall', seed)
    g = Geo()
    z, course = -0.15, 0
    while z < 0.62:
        h = r.uniform(0.15, 0.24)
        x = -1.2 + r.uniform(-0.1, 0.1)
        while x < 1.15:
            l = r.uniform(0.28, 0.62)
            if course > 2 and r.random() < 0.25 + 0.2 * abs(x):
                x += l
                continue
            for y in (-1, 1):
                d = r.uniform(0.26, 0.36)
                size = (l - 0.01, d, h * r.uniform(0.9, 1.08))
                v, q, t, _, _ = K.rbox(size, r.uniform(0.03, 0.05), 0)
                v = K.wear(v, size, r, 0.03, 1.5, 0.06, 3.5)
                g.add(K.move(v, T(x + l / 2, y * (0.17 - 0.03 * course) + r.normal(0, 0.03), z + h / 2) @ R('Z', r.normal(0, 7)) @ R('X', r.normal(0, 5)) @ R('Y', r.normal(0, 4))), q, t, 'boulder', tint=K.tone(r, 0.16, 0.05))
            x += l
        z += h * 0.96
        course += 1
    return g


def bank_stones(bank):
    bank.make('rock', (1.0, 0.85, 0.62), 7, 'boulder', lambda seed, k: unitary(Q.boulder(seed, 1.0, 0.62, res=7), (1.0, 0.85, 0.62)))
    bank.make('crag', (1.0, 0.8, 1.5), 2, 'boulder', lambda seed, k: unitary(Q.boulder(seed + 3, 1.0, 1.5, res=9, rough=0.4), (1.0, 0.8, 1.5)))
    bank.make('drywall', (2.3, 0.7, 0.75), 3, 'boulder', dry_wall)


def unitary(g, size):
    v = g.v[0]
    g.v[0] = (v - (v.min(0) + v.max(0)) / 2) / np.ptp(v, axis=0) * size
    return g


# ---------------------------------------------------------------- pond edge
def pond_edge(bank, c, off):
    """Rocks of every size round the water, runs of old kerb between them, gaps where the bank just slopes in."""
    r = rng('pond', 3)
    a, prev = 0.0, None
    kind, left = 'rock', 5.0
    while a < TAU:
        rad = float(pond_radius(np.array(a)))
        p = POND + rad * np.array([math.cos(a), math.sin(a)])
        e = 0.01
        q = POND + float(pond_radius(np.array(a + e))) * np.array([math.cos(a + e), math.sin(a + e)])
        d = unit(q - p)
        out = np.array([d[1], -d[0]])
        turn = math.degrees(math.atan2(d[1], d[0]))
        if off(p):
            a += 0.5 / rad
            continue
        if left <= 0:
            kind = {'rock': 'kerb' if r.random() < 0.5 else 'gap', 'kerb': 'rock', 'gap': 'rock'}[kind]
            left = {'rock': r.uniform(5, 13), 'kerb': r.uniform(4, 9), 'gap': r.uniform(1.2, 2.6)}[kind]
        if kind == 'rock':
            s = min(2.3, 0.55 + r.exponential(0.42))
            o = p + out * r.normal(0.12, 0.28)
            bank.put('rock', T(o[0], o[1], WATER + 0.02 + 0.10 * s + r.normal(0, 0.06)) @ R('Z', turn + r.normal(0, 28)) @ R('X', r.normal(0, 7)) @ R('Y', r.normal(0, 7)), (s, s * r.uniform(0.6, 0.9), s * r.uniform(0.45, 0.8)), r, K.tone(r, 0.14, 0.05), half_turn=True)
            if r.random() < 0.65:  # a smaller one in front, in the water
                w = r.uniform(0.25, 0.7)
                o = p - out * r.uniform(0.35, 1.3) + d * r.normal(0, 0.3)
                bank.put('rock', T(o[0], o[1], WATER - 0.10 + 0.12 * w) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 10)), (w, w * 0.8, w * 0.55), r, K.tone(r, 0.14, 0.05) * 0.85)
            if r.random() < 0.5:  # one behind, half in the turf
                w = r.uniform(0.4, 1.2)
                o = p + out * r.uniform(0.7, 1.9) + d * r.normal(0, 0.4)
                bank.put('rock', seat(o[0], o[1], 0.02 + 0.05 * w, r.uniform(0, 360)) @ R('X', r.normal(0, 8)), (w, w * 0.8, w * 0.6), r, K.tone(r, 0.14, 0.05))
            step = s * r.uniform(0.62, 0.95)
        elif kind == 'kerb':
            l = r.uniform(1.0, 1.9)
            o = p + d * l / 2 + out * (0.16 + r.normal(0, 0.05))
            bank.put('kerb', T(o[0], o[1], 69.86 + r.normal(0, 0.035)) @ R('Z', turn + r.normal(0, 2.5)) @ R('X', r.normal(3, 4)) @ R('Y', r.normal(0, 1.2)), (l - 0.03, 0.44, 0.36), r, K.tone(r, 0.13, 0.04), half_turn=True)
            o = o + 0 * out
            bank.put('kerb', T(o[0] - out[0] * 0.03, o[1] - out[1] * 0.03, 69.52) @ R('Z', turn + r.normal(0, 2)), (l + 0.1, 0.42, 0.4), r, K.tone(r, 0.12, 0.04) * 0.75, half_turn=True)
            step = l
        else:
            w = r.uniform(0.18, 0.4)
            o = p + out * r.normal(0, 0.5)
            bank.put('rock', T(o[0], o[1], WATER + 0.04) @ R('Z', r.uniform(0, 360)), (w, w * 0.8, w * 0.6), r, K.tone(r, 0.14, 0.05))
            step = r.uniform(0.25, 0.5)
        a += step / rad
        left -= step
    # Two old rocks that stand by themselves, set there long ago.
    for x, z, s, t in ((-117.6, -172.0, 2.3, 40), (-73.6, -190.5, 1.8, 200)):
        q = firm(x, -z)
        bank.put('crag', seat(q[0], q[1], s * 0.62, t), (s, s * 0.7, s * 1.55), r, K.tone(r, 0.08, 0.04))
    # The bank under the stones, so nothing shows light where turf and water meet.
    g = Geo()

    def skirt(u, v):
        a = u * TAU
        rad = pond_radius(a) + np.interp(v, [0, 0.35, 0.6, 1.0], [0.75, 0.05, -1.1, -4.5])
        z = np.interp(v, [0, 0.35, 0.6, 1.0], [69.80, 69.50, 68.9, 68.5])
        x, y = POND[0] + np.cos(a) * rad, POND[1] + np.sin(a) * rad
        z = z + 0.07 * fbm(np.stack([x, y, z], 1) * 0.9, 31, 3)
        return np.stack([x, y, z], 1)
    v, q, _, _, _ = K.grid(skirt, 150, 6)
    g.add(v, q, None, 'gravel', tint=0.7)
    K.put(g.mesh('pond.bank'), 'pond.bank', c, lit=True)


# ---------------------------------------------------------------- paths
def line_distance(p, line):
    d, s, run = 1e9, 0.0, 0.0
    for a, b in zip(line[:-1], line[1:]):
        l = np.linalg.norm(b - a)
        t = np.clip((p - a) @ (b - a) / l ** 2, 0, 1)
        e = np.linalg.norm(p - a - (b - a) * t)
        if e < d:
            d, s = e, run + t * l
        run += l
    return d, s, run


def curve(pts, n=8):
    """A smooth line through points."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return np.array(out + [p[-2]])


# From the landing over the clefts to the zigzag bridge, and from the altar east to the lookout over the gorge.
HEAD = B.LANDING @ np.array([B.APRON + 0.9, 0, 0, 1])
MAIN = [(HEAD[0], -HEAD[1]), (-66.2, -157.2), (-68.4, -159.6), (-71.4, -160.8), (-76.4, -161.4), (-81.6, -160.6), (-87.0, -159.4), (-92.0, -159.6)]
EAST = [(-89.4, -209.4), (-84.4, -207.0), (-79.4, -202.8), (-76.4, -197.0), (-75.6, -191.6)]


def crossings(bank, lines, off):
    """Old slabs laid over the clefts the paths have to cross."""
    r = rng('cleft', 2)
    for line in lines:
        p, _, _ = spaced(line, 0.1)
        h = height(p)
        low = (h < FIRM) & np.array([not off(q) for q in p])
        i = 0
        while i < len(p):
            if not low[i]:
                i += 1
                continue
            j = i
            while j + 1 < len(p) and low[j + 1:j + 9].any():
                j += 1
            a, b = p[max(0, i - 7)], p[min(len(p) - 1, j + 7)]
            d = unit(b - a)
            ln = np.linalg.norm(b - a)
            w = np.array([-d[1], d[0]])
            if 1.0 < ln < 6.5:
                edge = [float(np.median(height(np.array([q + w * k for k in (-0.9, -0.3, 0.3, 0.9)])))) for q in (a, b)]
                za, zb = (min(70.2, max(69.7, z)) + 0.13 for z in edge)
                for side in (-1, 0, 1):
                    o = (a + b) / 2 + w * side * 0.86 + d * r.normal(0, 0.12)
                    x = np.array([*(b - a), zb - za]) / ln
                    m = frame([*o, (za + zb) / 2 - 0.13 + r.normal(0, 0.015)], unit(x), [*w, 0], np.cross(unit(x), [*w, 0]))
                    bank.put('plank', m @ R('X', r.normal(0, 1.5)) @ R('Z', r.normal(0, 1.5)), (ln * r.uniform(0.95, 1.12), 0.83, 0.27), r, K.tone(r, 0.12, 0.04), half_turn=True)
                print(f'slabs over a cleft, {ln:.1f} m at {a[0]:.1f} {-a[1]:.1f}')
            i = j + 1


def spaced(p, step):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    s = np.arange(0, d[-1], step)
    return np.stack([np.interp(s, d, p[:, k]) for k in range(p.shape[1])], 1), s, d[-1]


def paths(bank, c, off):
    r = rng('paths', 8)
    g = Geo()
    lines = [curve([(x, -z) for x, z in l]) for l in (MAIN, EAST)]

    crossings(bank, lines, off)
    ring = np.stack([np.cos(np.arange(8) / 8 * TAU), np.sin(np.arange(8) / 8 * TAU)], 1) * 0.45

    def near(p):
        a = line_distance(p, lines[0])
        b = line_distance(p, lines[1])
        return (*a, 0) if a[0] < b[0] else (*b, 1)
    box = np.vstack(lines)
    pts = Q.strewn(r, (box[:, 0].min() - 3, box[:, 1].min() - 3, box[:, 0].max() + 3, box[:, 1].max() + 3), 0.52, 1.25)
    pts = np.array([p for p in pts if near(p)[0] < 2.6])

    def keep(p):
        d, s, total, which = near(p)
        q = np.array([[p[0], p[1], 0.0]])
        w = 1.20 + 0.35 * float(noise(q * 0.22, 41)[0]) + (0.35 if which == 0 else 0)
        # Long stretches where the turf has taken most of it back.
        lost = float(smooth(0.05, 0.55, noise(np.array([[s * 0.085, which * 9.0, 0]]), 43))[0]) * (0.75 if which else 0.35)
        lost *= float(smooth(0, 4, min(s, total - s)))
        h = height(np.vstack([p, p + ring]))
        if off(p) or shore(p) < 0.55 or h.min() < FIRM or h.max() > 71 or np.ptp(h) > 0.35:
            return 0
        return float(smooth(w + 0.45, w - 0.35, d)) * (1 - lost * (0.55 + 0.45 * d / w))
    # The stones lie in the ground, not on it: their tops are about level with it, each sunk and tipped its own way.
    laid = Q.flags(g, r, pts, keep, 1.4, ground, gap=0.05, thick=0.26, top=0.024, settle=0.024, tilt=0.034, mat='boulder', grown=1.0, tint=1.35)
    K.put(g.mesh('terrace.paths'), 'terrace.paths', c, lit=True)
    creep(c, laid, off)
    print('flags', len(laid), g.tris())


def creep(c, laid, off, cell=0.13):
    """The earth that has crept over the edges of the stones: a skin that swells up round every stone and over its rim,
    in some places more than in others, and runs out into the ground beyond."""
    lo, hi = np.min([k.min(0) for k in laid], 0) - 1, np.max([k.max(0) for k in laid], 0) + 1
    nx, ny = ((hi - lo) / cell).astype(int) + 1
    X, Y = np.meshgrid(lo[0] + np.arange(nx) * cell, lo[1] + np.arange(ny) * cell, indexing='ij')
    p = np.stack([X.ravel(), Y.ravel()], 1)
    q3 = np.column_stack([p, p[:, 0] * 0])
    p = p + 0.25 * cell * K.vnoise(q3 * 3.1, 91)[:, :2]
    d = np.full(len(p), 9.0)       # to the nearest edge of a stone, below zero on the stone
    for k in laid:
        m = k.mean(0)
        near = np.nonzero(np.abs(p - m).max(1) < np.linalg.norm(k - m, axis=1).max() + 0.7)[0]
        e = np.roll(k, -1, 0) - k
        n = np.stack([e[:, 1], -e[:, 0]], 1) / np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
        w = p[near][:, None] - k[None]
        t = np.clip((w * e).sum(2) / np.maximum((e * e).sum(1), 1e-9), 0, 1)
        far = np.linalg.norm(w - t[..., None] * e, axis=2).min(1)
        inside = ((w * n).sum(2) < 0).all(1)
        d[near] = np.minimum(d[near], np.where(inside, -far, far))
    h = height(p)
    much = 0.5 + 0.9 * noise(q3 * 0.75, 95)
    up = -0.055 + (0.045 + 0.05 * np.clip(much, 0, 1.2)) * smooth(-0.20, 0.02, d) - 0.13 * smooth(0.10, 0.55, d) + 0.022 * fbm(q3 * 2.1, 93, 3)
    use = (d < 0.55) & (h > FIRM) & (h < 71) & (shore(p) > 0.5)
    use[use] = [not off(x) for x in p[use]]
    i = np.arange(nx * ny).reshape(nx, ny)
    f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    f = f[use[f].all(1) & (np.ptp(h[f], 1) < 0.25) & (d[f].max(1) > -0.24)]
    grow = np.clip(0.55 + 0.75 * noise(q3 * 0.9, 94) + 0.3 * smooth(0.1, 0.4, d), 0, 1)
    g = Geo().add(np.column_stack([p, h + up]), f, None, 'soil', grow=grow, tint=0.9)
    K.put(g.mesh('terrace.creep'), 'terrace.creep', c, lit=True)
    print('earth over the path', g.tris())


# ---------------------------------------------------------------- wall, steles, lanterns, shrines
def rim():
    """Where the level ground ends all round: [(angle, distance, True if it ends in a drop)]."""
    t = np.linspace(0, TAU, 360, endpoint=False)
    d = np.stack([np.cos(t), np.sin(t)], 1)
    r = np.arange(27, 62, 0.25)
    h = np.stack([height(MID + d * x) for x in r], 1)
    out, drop = np.full(360, 43.0), np.ones(360, bool)
    if known():
        for i in range(360):
            bad = np.nonzero((h[i] < 69.0) | (h[i] > 71.6))[0]
            if len(bad):
                out[i], drop[i] = r[bad[0]], h[i][bad[0]] < 69.0
    out = np.median(np.stack([np.roll(out, k) for k in range(-3, 4)]), 0)
    return t, np.mean(np.stack([np.roll(out, k) for k in range(-3, 4)]), 0), drop


def rim_wall(bank, gaps):
    """The low dry wall along the drop; it has fallen in places, and stops where the rock itself rises."""
    r = rng('rim', 5)
    t, far, drop = rim()
    a = 0.0
    while a < TAU:
        i = int(a / TAU * 360) % 360
        rad = float(np.interp(a, np.append(t, TAU), np.append(far, far[0]))) - 1.0
        w = 2.25 / rad
        b = a + w
        p = MID + rad * np.array([math.cos(a), math.sin(a)])
        q = MID + (float(np.interp(b % TAU, np.append(t, TAU), np.append(far, far[0]))) - 1.0) * np.array([math.cos(b), math.sin(b)])
        ln = np.linalg.norm(q - p)
        a = b * 1.0 if ln < 3.2 else a + w * 2.6 / ln
        mid = (p + q) / 2
        if not drop[i] or any(abs((a - g0 + math.pi) % TAU - math.pi) < g1 for g0, g1 in gaps):
            continue
        fallen = float(noise(np.array([[a * 3.1, 0, 0]]), 51)[0]) > 0.42 or r.random() < 0.06 or ln > 3.4
        hs = height(np.array([p, mid, q]))
        if fallen or np.ptp(hs) > 0.5:
            for _ in range(int(r.integers(2, 6))):
                s = r.uniform(0.25, 0.55)
                o = mid + r.normal(0, 0.7, 2)
                bank.put('rock', seat(o[0], o[1], s * 0.12, r.uniform(0, 360)), (s, s * 0.8, s * 0.55), r, K.tone(r, 0.15, 0.05))
            continue
        d = q - p
        m = T(mid[0], mid[1], float(hs.min()) + r.normal(-0.02, 0.04)) @ R('Z', math.degrees(math.atan2(d[1], d[0])) + r.normal(0, 3)) @ R('Y', r.normal(0, 1.0))
        bank.put('drywall', m, (ln * r.uniform(1.0, 1.08), 0.7 * r.uniform(0.9, 1.15), 0.75 * r.uniform(0.8, 1.15)), r, K.tone(r, 0.1, 0.04), half_turn=True)


def stele(seed, kind='whole', text=None):
    """An inscribed slab in a socket stone."""
    r = rng('stele', seed)
    g = Geo()
    h = {'whole': 2.7, 'small': 1.9, 'broken': 1.25}[kind]
    w = {'whole': 1.0, 'small': 0.72, 'broken': 0.9}[kind]

    def bend(v):
        z = v[:, 2] / (h / 2)
        if kind == 'broken':
            top = 0.62 + 0.30 * (v[:, 0] / w) + 0.10 * noise(v * 5, seed)
            return np.stack([v[:, 0], v[:, 1], np.minimum(v[:, 2], h / 2 * top)], 1)
        k = np.clip((z - 0.72) / 0.28, 0, 1)
        return np.stack([v[:, 0] * (1 - 0.32 * k ** 2.4) * (1 - 0.03 * z), v[:, 1] * (1 - 0.05 * z), v[:, 2]], 1)
    v, q = K.carve((w, 0.26, h), seed, cell=0.15, edge=0.026, chip=0.10, rough=0.010, bend=bend, drop=[(2, -1)])
    g.add(v + [0, 0, h / 2 + 0.28], q, None, 'carved', tint=K.tone(r, 0.08, 0.03))
    if kind == 'whole':  # a raised border and a head panel
        for x in (-1, 1):
            v, q, t = K.stone((0.05, 0.035, h * 0.66), r, b=0.01, inset=0.015, seg=(1, 1, 4), amount=0.005, chips=0.6, deep=0.03)
            g.add(v + [x * w * 0.40, -0.135, 0.28 + h * 0.42], q, t, 'carved')
        v, q, t = K.stone((w * 0.55, 0.04, 0.34), r, b=0.02, inset=0.04, amount=0.006, chips=1, deep=0.04)
        g.add(v + [0, -0.13, 0.28 + h * 0.88], q, t, 'carved')
    if text:
        s = h * 0.62 / len(text)
        for k, ch in enumerate(text):
            v, t = K.glyph(ch, min(0.40, s * 0.92), 0.02, 0.0, FONT, 1)
            g.add(v + [0, -0.133, 0.28 + h * 0.74 - (k + 0.5) * s], None, t, 'plaster_red', tint=0.8)
    v, q = K.carve((w + 0.5, 0.86, 0.55), seed + 1, cell=0.2, edge=0.05, chip=0.12, rough=0.02, drop=[(2, -1)])
    g.add(v + [0, 0, 0.05], q, None, 'carved', tint=0.9)
    return g


def shrine(seed):
    """A small stone house for a local god: base, box with a dark niche, a heavy roof, a light inside."""
    r = rng('shrine', seed)
    g = Geo()

    def block(size, at, **kw):
        v, q = K.carve(size, seed * 7 + int(at[2] * 100) + int(at[0] * 50), **{**dict(cell=0.34, edge=0.025, chip=0.08, rough=0.01), **kw})
        g.add(v + np.array(at), q, None, 'carved', tint=K.tone(r, 0.08, 0.03))
    block((1.7, 1.25, 0.5), (0, 0, 0.1))
    block((1.35, 0.95, 0.16), (0, 0, 0.42))
    for x in (-1, 1):
        block((0.20, 0.74, 0.86), (x * 0.45, 0, 0.92))
    block((0.72, 0.14, 0.86), (0, 0.30, 0.92))
    block((1.16, 0.80, 0.14), (0, 0, 1.41))
    # The roof: two slopes with a lifted edge and a ridge.
    x = np.linspace(-1, 1, 11)
    lift = 0.10 * np.abs(x) ** 3
    prof = [(-0.64, 1.44, 1), (-0.66, 1.52, 1), (-0.36, 1.68, 0.5), (0, 1.90, 0), (0.36, 1.68, 0.5), (0.66, 1.52, 1), (0.64, 1.44, 1)]
    v = np.concatenate([np.stack([x * 0.86, x * 0 + y, z + lift * k], 1) for y, z, k in prof])
    v = v + K.vnoise(v * 4, 8) * 0.012
    i = np.arange(len(v)).reshape(len(prof), 11)
    j = np.roll(i, -1, 0)
    q = np.stack([i[:, :-1], i[:, 1:], j[:, 1:], j[:, :-1]], -1).reshape(-1, 4)
    ends = [[i[k, 0], i[k + 1, 0], i[3, 0]] for k in (0, 1)] + [[i[3, 0], i[k, 0], i[k + 1, 0]] for k in (4, 5)] + [[i[0, 0], i[3, 0], i[6, 0]]]
    ends2 = [[a + 10 for a in t][::-1] for t in ends]
    g.add(v, q, [t[::-1] for t in ends + ends2], 'tile_grey')
    block((1.72, 0.16, 0.16), (0, 0, 1.93))
    v, q, t, _, _ = K.rbox((0.12, 0.12, 0.26), 0.02, 0)
    g.add(v + [0.0, 0.02, 0.66], q, t, 'paper_lit')
    v, q, t, uq, ut = K.timber((-0.6, -0.42, 1.3), (0.6, -0.42, 1.3), 0.02, 0.26, r, seg=4)
    g.add(v, q, t, 'cloth_red', uq, ut)
    return g


def furnish(c, shared, bank):
    r = rng('furnish', 6)
    lamps = []
    for kind, text, x, z, turn, lean in (('whole', '照见本心', -70.4, -163.0, 30, 1.5), ('small', None, -73.8, -196.4, 78, 5), ('broken', None, -74.6, -199.4, 96, 6), ('small', None, -115.8, -203.4, 5, 4), ('small', None, -82.0, -210.8, 20, 3)):
        q = firm(x, -z)
        if text:
            me = stele(3, kind, text).mesh('stele.text')
        else:
            me = K.bpy.data.meshes.get(f'stele.{kind}') or stele({'whole': 5, 'small': 6, 'broken': 7}[kind], kind).mesh(f'stele.{kind}')
        K.put(me, 'terrace.stele', c, seat(q[0], q[1], -0.06, turn, lean, r), K.tone(r, 0.08, 0.03), lit=bool(text))
    for i, (x, z, h, on) in enumerate(((-89.6, -161.4, 1.0, True), (-95.2, -159.4, 0.96, True), (-80.2, -163.4, 1.02, True), (-77.2, -169.4, 1.0, True), (-77.8, -198.8, 0.98, True), (-88.6, -200.4, 1.05, True), (-113.8, -196.4, 0.95, True))):
        q = firm(x, -z)
        m = seat(q[0], q[1], -0.03, r.uniform(0, 90), 2.2, r) @ S(h)
        K.put(shared['lantern'][0], 'terrace.lantern', c, m, K.tone(r, 0.08, 0.03))
        lamps.append((m @ np.array([0, 0, 1.58, 1]))[:3])
    me = shrine(4).mesh('shrine')
    for x, z, turn in ((-124.6, -204.5, 38), (-77.4, -210.6, -48)):
        q = firm(x, -z)
        m = seat(q[0], q[1], -0.05, turn, 1.5, r)
        K.put(me, 'terrace.shrine', c, m, K.tone(r, 0.06, 0.03))
        lamps.append((m @ np.array([0, -0.2, 0.9, 1]))[:3])
    return lamps


def outline_file():
    a = np.linspace(0, TAU, 180, endpoint=False)
    rad = pond_radius(a)
    pts = [[round(float(POND[0] + math.cos(t) * k), 2), round(float(-(POND[1] + math.sin(t) * k)), 2)] for t, k in zip(a, rad)]
    json.dump({'about': 'edge of the pond as [x, z] in page metres, water at y 69.6', 'edge': pts}, open(os.path.join(K.STAGE, 'out', 'terrace', 'pond-outline.json'), 'w'))
