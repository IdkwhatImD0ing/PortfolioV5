"""The ground and the buildings of the stele forest, in the stop's own plan."""
import math

import numpy as np

import kit as K
import parts as Q
import steles_kit as X
import steles_stone as Z
from kit import Geo, R, S, T, TAU, along, fbm, frame, noise, rng, smooth, tone, unit

UP = np.array([0, 0, 1.0])
ROW_Y = (-27.0, -19.0, -11.0, -3.0, 5.0)
FIELD_X = (8.0, 24.6)
FIELD_Y = (-33.0, 9.5)
TER = (13.0, 12.0, 31.0, 1.5)     # end terrace: half width, front, back, height
PAV = (0.0, 21.5)
BOX = lambda x0, y0, x1, y1: [((1, 0), x1), ((-1, 0), -x0), ((0, 1), y1), ((0, -1), -y0)]


def region(g, r, x0, y0, x1, y1, z, turn=0, mat='marble', **kw):
    """Slabs in rows over a rectangle; turn 90 runs them across it."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
    loc = Geo()
    if turn:
        hx, hy = hy, hx
    hole = kw.pop('hole', lambda p: False)
    m = T(cx, cy, 0) @ R('Z', turn)
    back = lambda p: (m @ np.array([p[0], p[1], 0, 1.0]))[:2]
    zz = z if callable(z) else (lambda p: z)
    # courses() walks a square as wide as its farthest side; cut it down to this rectangle.
    Q.courses(loc, r, BOX(-hx, -hy, hx, hy), lambda p: abs(p[0]) > hx or abs(p[1]) > hy or hole(back(p)), lambda p: zz(back(p)), mat=mat, **kw)
    if mat == 'marble':        # old white stone is never white: warm grey, darker where rain dries last
        for i, v in enumerate(loc.v):
            k = 0.80 + 0.16 * noise(v * [0.45, 0.45, 0] + 7.0, 11)
            loc.t[i] = loc.t[i] * k[:, None] * np.array([1.03, 0.98, 0.89])
    g.merge(loc, m)


def sunk(p):
    """How far the aisle has settled: hollows where rain stands, a trodden middle."""
    x, y = p[0], p[1]
    n = float(fbm(np.array([[x * 0.16, y * 0.16, 3.0]]), 5, 3)[0])
    return -0.05 * max(0, n) - 0.03 * math.exp(-(x / 1.6) ** 2)


GOLD = np.array([2.0, 1.32, 0.22])      # over the brown of the earth
HEAP = np.array([2.0, 1.42, 0.20])      # over the grey of the gravel, whose pebbles pass for leaves
TREE = (9.2, 30.2)


def gold(p):
    """How thick the ginkgo's leaves lie at (x, y): 0 to 1."""
    p = np.asarray(p, float)
    d = np.hypot(p[:, 0] - TREE[0], p[:, 1] - TREE[1])
    near = smooth(46, 9, d) * 0.62
    lee = np.zeros(len(p))
    for y in ROW_Y:
        for x in (12.0, 19.0):
            for s in (-1, 1):
                lee = np.maximum(lee, np.exp(-(((p[:, 0] - s * x) / 2.7) ** 2 + ((p[:, 1] - y) / 3.0) ** 2) * 1.4))
    for x in (FIELD_X[0] + 0.7, FIELD_X[1] - 0.7):
        lee = np.maximum(lee, 0.7 * np.exp(-((np.abs(p[:, 0]) - x) / 0.8) ** 2))
    n = fbm(np.stack([p[:, 0] * 0.55, p[:, 1] * 0.55, p[:, 0] * 0], 1), 14, 3)
    return smooth(0.22, 0.62, near + 0.42 * lee + 0.55 * n)


def drifts(c):
    """Leaves on the stone: heaps with a ragged rim where the wind drops them, and loose ones between."""
    r = rng('drifts', 2)
    g = Geo()
    spots = []

    def heap(x, y, z, a, b, turn, h):
        n = 20
        ang = np.arange(n) / n * TAU
        rim = 1 + 0.30 * noise(np.stack([np.cos(ang) * 1.3 + x, np.sin(ang) * 1.3 + y, ang * 0], 1), 6) + 0.045 * r.normal(0, 1, n)
        rows = [np.stack([np.cos(ang) * a * rim * f, np.sin(ang) * b * rim * f, np.full(n, h * (1 - f ** 2) + 0.006)], 1) for f in (1.0, 0.6)]
        v = np.concatenate(rows + [[[0, 0, h + 0.006]]])
        v[:, 2] += np.concatenate([np.zeros(n), 0.35 * h * r.normal(0, 1, n + 1)])
        v = K.move(v, T(x, y, z) @ R('Z', turn))
        i = np.arange(2 * n).reshape(2, n)
        j = np.roll(i, -1, 1)
        g.add(v, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4), np.stack([i[1], j[1], i[1] * 0 + 2 * n], 1), 'gravel', tint=HEAP * r.uniform(0.72, 0.95) * np.concatenate([np.full(n, 0.72), np.full(n + 1, 1.0)])[:, None])
        # Leaves strewn over its rim, so it has no edge.
        spots.append((x, y, z, turn))
    h1 = TER[3]
    for _ in range(26):       # along the aisle's kerbs, thicker towards the tree
        y = 11 - 60 * r.random() ** 1.6
        s = r.choice([-1, 1])
        heap(s * r.uniform(6.5, 7.35), y, 0.03, r.uniform(0.25, 0.55), r.uniform(0.7, 2.2), r.normal(0, 5), r.uniform(0.04, 0.10))
    for _ in range(20):       # on the terrace, against the rail, the plinth and the roots
        k = r.integers(3)
        x, y = ((r.uniform(4, 12), r.uniform(28.6, 30.3)) if k == 0 else (r.uniform(7.2, 12.2), r.uniform(13, 28)) if k == 1 else (r.uniform(-12, 6), r.choice([12.9, 28.9]) + r.normal(0, 0.3)))
        heap(x, y, h1, r.uniform(0.5, 1.7), r.uniform(0.35, 1.0), r.uniform(0, 180), r.uniform(0.05, 0.14))
    for y0 in ROW_Y:          # round the turtles, on the side away from the wind, and against the kerbs of the fields
        for x0 in (12.0, 19.0):
            for s in (-1, 1):
                for _ in range(3 if y0 > -14 else 2):
                    t_ = r.uniform(0, TAU)
                    heap(s * x0 + math.cos(t_) * 2.6, y0 + math.sin(t_) * 2.9, 0.50, r.uniform(0.5, 1.5), r.uniform(0.4, 0.9), r.uniform(0, 180), r.uniform(0.06, 0.15))
    for _ in range(46):
        s = r.choice([-1, 1])
        y = 9 - 40 * r.random() ** 1.4
        heap(s * (FIELD_X[0] + r.uniform(0.7, 2.0)), y, 0.50, r.uniform(0.35, 0.9), r.uniform(0.8, 2.4), r.normal(0, 8), r.uniform(0.05, 0.13))
    for _ in range(8):        # at the foot of the steps
        heap(r.uniform(-3.5, 3.5), r.uniform(8.2, 8.7), 0.03, r.uniform(0.5, 1.2), r.uniform(0.2, 0.4), r.normal(0, 8), 0.05)
    K.put(g.mesh('steles.drift'), 'steles.drift', c)
    # Loose leaves: little fans lying as they fell, a few hundred to a sheet, the sheets laid again and again.
    me = []
    for k in range(3):
        g = Geo()
        n = 150
        p = r.normal(0, 1, (n, 2)) * [1.5, 1.9]
        a = r.uniform(0, TAU, n)
        sz = r.uniform(0.045, 0.075, n)
        fan = np.array([[0, -0.9], [0.95, 0.25], [0.5, 0.85], [-0.5, 0.85], [-0.95, 0.25]])
        ca, sa = np.cos(a), np.sin(a)
        v = np.stack([p[:, None, 0] + (fan[None, :, 0] * ca[:, None] - fan[None, :, 1] * sa[:, None]) * sz[:, None], p[:, None, 1] + (fan[None, :, 0] * sa[:, None] + fan[None, :, 1] * ca[:, None]) * sz[:, None], 0.030 + r.uniform(0, 0.02, (n, 5))], -1)
        i = np.arange(n * 5).reshape(n, 5)
        t = np.concatenate([i[:, [0, 1, 2]], i[:, [0, 2, 3]], i[:, [0, 3, 4]]])
        g.add(v.reshape(-1, 3), None, t, 'old_paper', tint=np.repeat(r.uniform(0.75, 1.15, (n, 1)) * np.array([1.85, 1.42, 0.30]), 5, 0))
        me.append(g.mesh(f'steles.leaflitter{k}'))
    for x, y, z, turn in spots:
        K.put(me[int(r.integers(3))], 'steles.leaflitter', c, T(x, y, z + 0.015) @ R('Z', turn) @ S(0.62, 0.62, 1.0), noshadow=True)
    for _ in range(200):
        y = 30 - 78 * r.random() ** 1.35
        x = (r.normal(0, 4.2) if r.random() < 0.4 else r.choice([-1, 1]) * r.uniform(9.5, 22)) if y < TER[1] - 4 else r.uniform(-11, 11)
        if 6.4 < abs(x) < 9.5 and y < TER[1]:
            continue
        z = TER[3] - 0.01 if TER[1] + 1.5 < y < TER[2] - 1.5 else 0.045 if abs(x) < 7 else 0.55
        if TER[1] - 4.5 < y < TER[1] + 1.5:
            continue
        K.put(me[int(r.integers(3))], 'steles.leaflitter', c, T(x, y, z) @ R('Z', r.uniform(0, 360)), noshadow=True)


def ground(c, bank, bed):
    r = rng('steles-ground', 1)
    g = Geo()
    y0, y1 = -57.0, TER[1]
    # The pale aisle: three long lanes, two lines of kerb, then cross-laid slabs.
    lay = dict(lost=0.0, grown=0.5, settle=0.012)
    region(g, r, -1.9, y0, 1.9, y1, lambda p: 0.07 + sunk(p), 90, row=(1.2, 1.32), long=(2.0, 3.4), **lay)
    for s in (-1, 1):
        a, b = sorted((s * 1.93, s * 2.33))
        region(g, r, a, y0, b, y1, lambda p: 0.085 + sunk(p) * 0.6, 90, row=(0.39, 0.41), long=(1.4, 2.4), **lay)
        a, b = sorted((s * 2.36, s * 7.2))
        region(g, r, a, y0, b, y1, lambda p: 0.06 + sunk(p), 0, row=(0.75, 1.15), long=(1.2, 2.3), **lay)
        a, b = sorted((s * 7.22, s * 7.62))
        region(g, r, a, y0, b, y1, lambda p: 0.09 + sunk(p) * 0.5, 90, row=(0.39, 0.41), long=(1.4, 2.4), **lay)
    # Before and beside: the forecourt's old flags, the walks along the corridors.
    old = dict(mat='paving', lost=0.02, grown=0.9, settle=0.02)
    for s in (-1, 1):
        a, b = sorted((s * 7.65, s * 16.5))
        region(g, r, a, -57, b, -45.2, lambda p: 0.03 + sunk(p), 0, row=(1.0, 1.5), long=(1.5, 2.8), **old)
        a, b = sorted((s * 24.9, s * 28.8))
        region(g, r, a, -34, b, 34, lambda p: 0.03 + sunk(p), 0, row=(1.1, 1.7), long=(1.6, 2.9), **old)
        a, b = sorted((s * 13.4, s * 24.9))
        region(g, r, a, 9.8, b, 13.0, lambda p: 0.03 + sunk(p), 0, row=(1.1, 1.7), long=(1.6, 2.9), **old)
        region(g, r, a, 31.0, b, 34.4, lambda p: 0.03 + sunk(p), 0, row=(1.1, 1.7), long=(1.6, 2.9), **old)
    # Through the west gate and on to the stair to the jade slips.
    region(g, r, -17.6, 34.4, -12.4, 47.6, 0.02, 0, row=(0.9, 1.2), long=(1.2, 2.2), lost=0.0, grown=0.7, settle=0.012)
    bed.add([[-17.6, 34.4, -0.04], [-12.4, 34.4, -0.04], [-12.4, 47.6, -0.04], [-17.6, 47.6, -0.04]], [[0, 1, 2, 3]], None, 'soil', tint=0.6)
    K.put(g.mesh('steles.paving'), 'steles.paving', c)
    # Earth below and between everything.
    e = Geo()

    def earth(x, y):
        X_, Y_ = x * 62 - 31, y * 96 - 58
        z = -0.03 + 0.05 * noise(np.stack([X_ * 0.7, Y_ * 0.7, X_ * 0], 1), 3) + 0.10 * fbm(np.stack([X_ * 0.16, Y_ * 0.16, X_ * 0], 1), 9, 3)
        lane = (np.abs(X_) < 7.8) | ((np.abs(X_) > 24.6) & (Y_ > -34.5)) | ((Y_ > 9.6) & (Y_ < 34.6)) | (Y_ < -45)
        z = np.where(lane, -0.03, z)
        inside = (np.abs(X_) > FIELD_X[0] + 0.25) & (np.abs(X_) < FIELD_X[1] - 0.25) & (Y_ > FIELD_Y[0] + 0.25) & (Y_ < FIELD_Y[1] - 0.25)
        # A swell of roots and old leaves under the trees, heaped against the kerbs.
        z = np.where(inside, 0.46 + 0.10 * fbm(np.stack([X_ * 0.5, Y_ * 0.5, X_ * 0], 1), 12, 3), z)
        return np.stack([X_, Y_, z], 1)
    v, q, _, _, _ = K.grid(earth, 62, 96)
    keep = np.ptp(v[q][:, :, 2], 1) < 0.34
    # Under the leaves of autumn the earth is gold: thick by the old tree and wherever something stops the wind.
    au = gold(v[:, :2])
    gr = np.clip(0.35 + 0.8 * fbm(v * [0.3, 0.3, 0], 21, 3), 0, 1) * (1 - au)
    e.add(v, q[keep], None, 'soil', grow=gr, tint=(1 - au[:, None]) * 1.25 + au[:, None] * GOLD)
    K.put(e.mesh('steles.earth'), 'steles.earth', c)
    # Kerbs of the two fields: old blocks, pushed about by roots; three steps up in two places.
    for s in (-1, 1):
        x0, x1 = FIELD_X
        cx = s * (x0 + x1) / 2
        w, h = x1 - x0, FIELD_Y[1] - FIELD_Y[0]
        cy = (FIELD_Y[0] + FIELD_Y[1]) / 2
        for (px, py), n, ln in (((cx - w / 2, cy), (-1, 0, 0), h), ((cx + w / 2, cy), (1, 0, 0), h), ((cx, FIELD_Y[0]), (0, -1, 0), w), ((cx, FIELD_Y[1]), (0, 1, 0), w)):
            n = np.array(n, float)
            u = np.cross(UP, n)
            x = -ln / 2
            while x < ln / 2 - 0.05:
                l = min(r.uniform(0.9, 1.9), ln / 2 - x)
                if ln / 2 - x - l < 0.5:
                    l = ln / 2 - x
                m = frame(np.array([px, py, 0.0]), u, -n, UP) @ T(x + l / 2, 0.21 + r.normal(0, 0.03), 0.27 + r.normal(0, 0.018)) @ R('X', r.normal(0, 1.6)) @ R('Y', r.normal(0, 0.7)) @ R('Z', r.normal(0, 0.9))
                bank.put('kerb', m, (l - 0.02, 0.42, 0.62), r, tone(r, 0.13, 0.04) * 1.05, half_turn=True)
                x += l
        for y in (-15.0, 1.0):
            for k in range(3):
                m = T(s * (x0 - 0.18 - 0.36 * k), y + r.normal(0, 0.03), 0.42 - 0.17 * k - 0.08) @ R('Z', 90) @ R('X', r.normal(0, 0.7))
                for j in (-1, 1):
                    bank.put('tread', m @ T(j * 0.76, r.normal(0, 0.012), r.normal(0, 0.008)), (1.5, 0.40, 0.18), r, tone(r, 0.1, 0.03) * 1.1)


def extra_stones(bank):
    Q.stones(bank)
    bank.make('tread', (1.5, 0.40, 0.18), 6, 'step', cell=0.22, edge=0.022, chip=0.07, rough=0.010, drop=[(2, -1)])
    bank.make('kerb', (1.3, 0.42, 0.62), 5, 'step', cell=0.26, edge=0.03, chip=0.12, rough=0.018, drop=[(2, -1)])
    bank.make('plinth', (4.6, 3.0, 0.32), 3, 'carved', cell=0.5, edge=0.05, chip=0.16, rough=0.014, drop=[(2, -1)])
    bank.make('rubble', (0.7, 0.5, 0.4), 4, 'boulder', lambda sd, k: Q.boulder(sd, 0.72, 0.62, res=6))


# ---------------------------------------------------------------- the twenty
def forest(c, bank):
    r = rng('forest', 4)
    lamps = []
    tv = [X.geo_of(*Z.turtle(k), 'carved', tint=1).mesh(f'steles.turtle{k}') for k in (1, 2)]
    cv = [X.geo_of(*Z.crown(k), 'carved', tint=1).mesh(f'steles.crown{k}') for k in (0, 1)]
    for me in tv + cv:
        me['moss'] = 0.35
    spots = []
    for i, y in enumerate(ROW_Y):
        for j, (side, x) in enumerate(((-1, 12.0), (-1, 19.0), (1, 12.0), (1, 19.0))):
            h = 4.35 + 0.42 * i + (0.0 if abs(x) < 15 else 0.35) + r.normal(0, 0.10)
            w = 1.95 + 0.07 * i
            title, moves = Z.ROWS[i][j]
            face = {-1: 25.0, 1: -45.0}[side] + r.normal(0, 3.2) + side * 0.0
            at = np.array([side * x + r.normal(0, 0.25), y + r.normal(0, 0.45) + (1.2 if x > 15 else 0), 0.52 + r.normal(0, 0.03)])
            tilt = (r.normal(0, 0.9), r.normal(0, 0.9))
            sunk_ = 0.0
            if (i, j) == (1, 0):           # one leans: a root got under it
                tilt, sunk_ = (2.0, -7.5), -0.12
            if (i, j) == (3, 1):
                tilt = (-3.5, 4.0)
            m = T(*at) @ R('Z', face) @ R('X', tilt[0]) @ R('Y', tilt[1]) @ T(0, 0, sunk_)
            k = 1.0 + 0.035 * i
            tn = Z.BLACK * r.uniform(1.25, 1.85)
            bank.put('plinth', m @ T(0, 0.05, 0.05), (3.5 * k, 4.7 * k, 0.34), r, tone(r, 0.08, 0.02) * 0.42)
            K.put(tv[(i + j) % 2], 'steles.turtle', c, m @ T(0, 0, 0.20) @ S(k), tn * 1.9)
            seat = 0.20 + 1.32 * k
            g = Z.slab(100 + i * 4 + j, w, h, 0.56, title, moves, Z.GLOW[i], tint=tn * 1.08, shine=0.36 if side < 0 else 0.62, rough=0.032 if x < 15 else 0.06)
            if (i, j) == (2, 2):           # one cracked across and pinned with iron
                pinned(g, w, h)
            K.put(g.mesh(f'steles.slab{i}{j}'), f'steles.slab{i}{j}', c, m @ T(0, 0.12 * k, seat))
            K.put(cv[(i * 3 + j) % 2], 'steles.crown', c, m @ T(0, 0.12 * k, seat + h - 0.02) @ R('Z', 180 if (i + j) % 3 == 0 else 0) @ S(w / 2.0 * 0.98, 1.0, 1.0), tn * 1.9)
            p = (m @ np.array([0, -0.9, seat + h * 0.55, 1]))[:3]
            col = {0: (0.25, 0.85, 1.0), 1: (0.22, 0.42, 1.0), 2: (0.62, 0.32, 1.0), 3: (1.0, 0.16, 0.12), 4: (1.0, 0.5, 0.12)}[i]
            lamps.append((p, dict(color=[round(5.5 * a, 2) for a in col], reach=4.5, size=0.6)))
            spots.append((*at.round(2).tolist(), round(face, 1), title))
            # Pebbles and bits that fell off, against the plinth.
            for _ in range(int(r.integers(1, 4))):
                a = r.uniform(0, TAU)
                bank.put('rubble', T(at[0] + 2.9 * math.cos(a), at[1] + 2.9 * math.sin(a), 0.55) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 20)), np.array([0.7, 0.5, 0.4]) * r.uniform(0.25, 0.8), r, tone(r, 0.15, 0.03) * 0.6)
    return lamps, spots


def pinned(g, w, h):
    """A break right across the slab, held by iron cramps."""
    y = -0.56 / 2 - 0.012
    r = rng('pinned', 3)
    x = np.linspace(-w / 2 - 0.02, w / 2 + 0.02, 15)
    z = h * 0.40 + 0.30 * x + 0.05 * noise(np.stack([x * 5, x * 0, x * 0], 1), 3)
    o = 0.016 + 0.012 * np.abs(noise(np.stack([x * 9, x * 0 + 4, x * 0], 1), 5))
    v = np.concatenate([np.stack([x, x * 0 + y, z + o], 1), np.stack([x, x * 0 + y, z - o], 1)])
    i = np.arange(14)
    g.add(v, np.stack([i + 15, i + 16, i + 1, i], 1), None, 'soil', tint=0.12)
    for k, t in enumerate((-0.74, -0.42, 0.36, 0.72)):
        xx = t * w / 2
        zz = h * 0.40 + 0.30 * xx
        m = T(xx, y - 0.02, zz) @ R('Y', -17 + r.normal(0, 6))
        a, q, t3, _, _ = K.rbox((0.085, 0.045, 0.62), 0.012, 0)
        g.add(K.move(a, m), q, t3, 'iron')
        for s in (-1, 1):
            a, q, t3, _, _ = K.rbox((0.17, 0.05, 0.12), 0.015, 0)
            g.add(K.move(a + [0, 0, s * 0.30], m), q, t3, 'iron')
            a, q, _, _, _ = K.lathe([(0.035, 0), (0.03, 0.02), (0.002, 0.028)], 8)
            g.add(K.move(a, m @ T(0, -0.025, s * 0.30) @ R('X', 90)), q, None, 'iron')


# ---------------------------------------------------------------- terrace at the end of the aisle
def terrace(c, bank, bed, shared):
    r = rng('steles-terrace', 2)
    hw, y0, y1, h = TER
    sides = (((0, y0), (0, -1, 0), hw * 2), ((0, y1), (0, 1, 0), hw * 2), ((-hw, (y0 + y1) / 2), (-1, 0, 0), y1 - y0), ((hw, (y0 + y1) / 2), (1, 0, 0), y1 - y0))
    for (px, py), n, ln in sides:
        n = np.array(n, float)
        u = np.cross(UP, n)
        m = frame(np.array([px, py, 0.0]), -u, n, UP)
        Q.wall(bank, bed, r, m, ln, h - 0.2, course=0.42, long=(0.8, 1.5), batter=0.04)
        x = -ln / 2 - 0.05
        while x < ln / 2:
            l = min(r.uniform(1.3, 2.2), ln / 2 + 0.05 - x)
            if ln / 2 + 0.05 - x - l < 0.6:
                l = ln / 2 + 0.05 - x
            mm = frame(np.array([px, py, h - 0.11]), u, -n, UP) @ T(x + l / 2, 0.20 + r.normal(0, 0.01), r.normal(0, 0.008)) @ R('X', r.normal(0, 0.6))
            bank.put('cap', mm, (l - 0.015, 0.56, 0.24), r, tone(r, 0.1, 0.03) * 1.35)
            x += l
        # Balustrade, open where steps come up, a panel gone here and there.
        step = 1.72
        k = int(round((ln - 0.4) / step))
        xs = np.linspace(-ln / 2 + 0.2, ln / 2 - 0.2, k + 1)
        for i, a in enumerate(xs):
            if n[1] < 0 and abs(a) < 3.3:
                continue
            mm = frame(np.array([px, py, h]), u, -n, UP) @ T(a, 0.24, 0) @ R('X', r.normal(0, 1.3)) @ R('Y', r.normal(0, 1.3))
            K.put(shared['post']['bud'][int(r.integers(2))], 'steles.post', c, mm, tone(r, 0.1, 0.03) * 1.45)
            if i < k and not (n[1] < 0 and abs((a + xs[i + 1]) / 2) < 3.6) and r.random() > 0.05:
                kind = 'whole' if r.random() < 0.8 else ('broken' if r.random() < 0.5 else 'low')
                mm = frame(np.array([px, py, h]), u, -n, UP) @ T((a + xs[i + 1]) / 2, 0.24, 0) @ S((xs[i + 1] - a) / 1.72, 1, 1)
                K.put(shared['panel'][kind][int(r.integers(2))], 'steles.panel', c, mm, tone(r, 0.1, 0.03) * 1.45)
    g = Geo()
    region(g, r, -hw + 0.5, y0 + 0.5, hw - 0.5, y1 - 0.5, h, 0, mat='marble', row=(0.8, 1.2), long=(1.1, 2.2), grown=0.5, settle=0.008)
    K.put(g.mesh('steles.terrace'), 'steles.terrace', c)
    bed.add([[-hw + 0.3, y0 + 0.3, h - 0.05], [hw - 0.3, y0 + 0.3, h - 0.05], [hw - 0.3, y1 - 0.3, h - 0.05], [-hw + 0.3, y1 - 0.3, h - 0.05]], [[0, 1, 2, 3]], None, 'soil', tint=0.7)
    # Steps: nine, 6 m wide, hollowed in the middle.
    n = 9
    for k in range(n):
        z = h - 0.02 - (k + 1) * h / (n + 0.0) + h / n
        y = y0 - 0.12 - k * 0.36
        x = -3.05
        while x < 3.05:
            l = min(r.uniform(1.2, 1.9), 3.05 - x)
            if 3.05 - x - l < 0.6:
                l = 3.05 - x
            bank.put('tread', T(x + l / 2, y + r.normal(0, 0.01), z - 0.09 - 0.012 * math.exp(-((x + l / 2) / 1.2) ** 2)) @ R('X', r.normal(0, 0.6)), (l - 0.012, 0.42, 0.18), r, tone(r, 0.09, 0.03) * 1.35)
            x += l
    for s in (-1, 1):
        g = Geo()
        v = np.array([[0, y0 + 0.1, 0], [0, y0 - 3.6, 0], [0, y0 - 3.6, 0.22], [0, y0 - 3.25, 0.34], [0, y0 + 0.1, h + 0.05]], float)
        w = 0.44
        a = np.concatenate([v + [-w / 2, 0, 0], v + [w / 2, 0, 0]])
        i = np.arange(5)
        qs = np.stack([i, np.roll(i, -1), np.roll(i, -1) + 5, i + 5], 1)
        ts = np.concatenate([[[0, 4, 3], [0, 3, 2], [0, 2, 1]], np.array([[0, 3, 4], [0, 2, 3], [0, 1, 2]]) + 5])
        a = X.run_mods(a, np.concatenate([qs[:, [0, 1, 2]], qs[:, [0, 2, 3]], ts]), ('BEVEL', dict(width=0.035, segments=1, limit_method='ANGLE')))
        g.add(a[0], None, a[1], 'marble', tint=0.95)
        K.put(g.mesh('steles.cheek'), 'steles.cheek', c, T(s * 3.3, 0, 0))


# ---------------------------------------------------------------- the pavilion of the master stele
def pavilion(c, bank, shared):
    r = rng('steles-pavilion', 6)
    h = TER[3]
    base = T(PAV[0], PAV[1], h)
    COL = 7.2
    grid = [(x, y) for x in (-5.6, -2.75, 2.75, 5.6) for y in (-5.6, -2.75, 2.75, 5.6) if max(abs(x), abs(y)) > 5]
    inner = [(x, y) for x in (-2.95, 2.95) for y in (-2.95, 2.95)]
    g = Geo()

    def beam(a, b, wd, ht, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, wd, ht, r, **kw)
        g.add(v, q, t, mat, uq, ut, tint=tone(r, 0.09, 0.03))
    # Plinth of the pavilion, one step.
    for (px, py), n in (((0, -6.5), (0, -1, 0)), ((0, 6.5), (0, 1, 0)), ((-6.5, 0), (-1, 0, 0)), ((6.5, 0), (1, 0, 0))):
        n = np.array(n, float)
        u = np.cross(UP, n)
        x = -6.55
        while x < 6.5:
            l = min(r.uniform(1.4, 2.3), 6.55 - x)
            if 6.55 - x - l < 0.7:
                l = 6.55 - x
            bank.put('cap', base @ frame(np.array([px, py, 0.12]), u, -n, UP) @ T(x + l / 2, 0.20, r.normal(0, 0.005)), (l - 0.012, 0.5, 0.26), r, tone(r, 0.08, 0.03) * 1.3)
            x += l
    f = Geo()
    region(f, r, -6.2, -6.2, 6.2, 6.2, 0.24, 0, mat='paving', row=(0.75, 0.8), long=(0.75, 0.8), settle=0.004, grown=0.1)
    K.put(f.mesh('steles.pavfloor'), 'steles.pavfloor', c, base)

    def pillar(x, y, z0, z1, rad):
        v, q, _, _, _ = K.lathe([(rad * 1.9, -0.05), (rad * 1.95, 0.08), (rad * 1.6, 0.13), (rad * 1.75, 0.22), (rad * 1.6, 0.30), (rad * 1.2, 0.34), (0.0, 0.342)], 20)
        g.add(K.wear(v, (0.9, 0.9, 0.4), r, 0.007, 1, 0.05, 6) + [x, y, z0], q, None, 'carved', tint=tone(r, 0.08, 0.03) * 1.1)
        s = np.linspace(0, 1, 9)[:, None]
        p0, p1 = np.array([x, y, z0 + 0.3]), np.array([x * 0.985, y * 0.985, z1])
        v, q, t, uq, ut = K.tube(p0 * (1 - s) + p1 * s + np.sin(s * math.pi) * r.normal(0, 0.01, 3), rad * (1 - 0.14 * s[:, 0] ** 2) * (1 + 0.012 * np.sin(s[:, 0] * 30)), 18)
        g.add(v, q, t, 'timber_red', uq, ut, tint=tone(r, 0.07, 0.03))
        return p1
    zt = 0.24 + COL
    tops = {(x, y): pillar(x, y, 0.24, zt, 0.31) for x, y in grid}
    for x, y in inner:
        pillar(x, y, 0.24, zt + 3.9, 0.36)
    ring = [(-5.6, -5.6), (-2.75, -5.6), (2.75, -5.6), (5.6, -5.6), (5.6, -2.75), (5.6, 2.75), (5.6, 5.6), (2.75, 5.6), (-2.75, 5.6), (-5.6, 5.6), (-5.6, 2.75), (-5.6, -2.75)]
    z = lambda d: np.array([0, 0, d])
    for a, b in zip(ring, ring[1:] + ring[:1]):
        A, B = tops[a], tops[b]
        o = unit([*(A + B)[:2], 0])
        u = unit(B - A)
        beam(A + z(-0.24), B + z(-0.24), 0.22, 0.44, 'timber_paint', over=0.1, sag=0.03)
        beam(A + z(0.08), B + z(0.08), 0.42, 0.18, 'timber_dark', over=0.3, sag=0.03)
        beam(A + z(-0.92), B + z(-0.92), 0.12, 0.17, 'timber_red', sag=0.02)
        ln = np.linalg.norm(B - A)
        n = max(3, int(ln / 0.42))
        for i in range(1, n):
            if r.random() < 0.06:
                continue
            p = A + (B - A) * i / n
            v, q, t, uq, ut = K.bar(p + z(-0.46), p + z(-0.84), 0.05, 0.05, o, r)
            g.add(v, q, t, 'timber_dark', uq, ut)
        for p, s in ((A, 1), (B, -1)):
            beam(p + z(-1.9) + u * s * 0.25, p + z(-1.02) + u * s * min(1.05, ln * 0.4), 0.10, 0.16, 'timber_paint', seg=1)
    # Upper storey: beams between the four tall posts, a lattice band, the seat of the upper brackets.
    I = [np.array([x * 0.985, y * 0.985, 0]) for x, y in ((-2.95, -2.95), (2.95, -2.95), (2.95, 2.95), (-2.95, 2.95))]
    zu = zt + 3.9
    for a, b in zip(I, I[1:] + I[:1]):
        for hh, wd, ht, mat in ((zt + 0.5, 0.26, 0.42, 'timber_dark'), (zt + 2.45, 0.2, 0.3, 'timber_red'), (zu - 0.2, 0.26, 0.44, 'timber_paint'), (zu + 0.1, 0.46, 0.18, 'timber_dark')):
            beam(a + z(hh), b + z(hh), wd, ht, mat, over=0.35, sag=0.015)
        n = 14
        o = unit([*(a + b)[:2], 0])
        for i in range(1, n):
            p = a + (b - a) * i / n
            v, q, t, uq, ut = K.bar(p + z(zt + 2.6), p + z(zu - 0.42), 0.055, 0.055, o, r)
            g.add(v, q, t, 'timber_dark', uq, ut)
        for hh in (zt + 2.9, zt + 3.2):
            v, q, t, uq, ut = K.bar(a + z(hh), b + z(hh), 0.05, 0.05, UP, r)
            g.add(v, q, t, 'timber_dark', uq, ut)
    for x, y in ((-2.95, -2.95), (2.95, -2.95), (2.95, 2.95), (-2.95, 2.95)):
        beam([x, y, zu + 1.0], [x * 0.1, y * 0.1, zu + 4.4], 0.2, 0.24, 'timber_dark')
    beam([0, 0, zu + 2.0], [0, 0, zu + 5.2], 0.3, 0.3, 'timber_dark')
    K.put(g.mesh('steles.timber'), 'steles.timber', c, base)
    br = Q.bracket(8, 2).mesh('steles.bracket')
    for a, b in zip(ring, ring[1:] + ring[:1]):
        A, B = tops[a], tops[b]
        o = math.degrees(math.atan2(*(A + B)[1::-1])) - 90
        corner = max(abs(a[0]), abs(a[1])) == min(abs(a[0]), abs(a[1]))
        n = 2 if np.linalg.norm(B - A) < 4 else 4
        for i in range(n):
            p = A + (B - A) * i / n
            tw = o - 45 if (corner and i == 0) else o
            K.put(br, 'steles.bracket', c, base @ T(p[0], p[1], zt + 0.17) @ R('Z', tw + r.normal(0, 1.0)) @ S(1.45, 1.45, 1.3), tone(r, 0.1, 0.04))
    for a, b in zip(I, I[1:] + I[:1]):
        o = math.degrees(math.atan2(*(a + b)[1::-1])) - 90
        for i in range(4):
            p = a + (b - a) * i / 4
            K.put(br, 'steles.bracket', c, base @ T(p[0], p[1], zu + 0.19) @ R('Z', (o - 45 if i == 0 else o)) @ S(1.6, 1.6, 1.4), tone(r, 0.1, 0.04))
    # The two roofs.
    sq = lambda s: np.array([[-s, -s], [s, -s], [s, s], [-s, s]], float) + [PAV[0], PAV[1]]
    low = Q.Roof(sq(8.0), h + zt + 0.62, 2.3, [4.6] * 4, seed=3, lift=0.95, push=0.34, curve=0.42, reach=3.2)
    n1 = Q.lay_roof(low, c, 'steles.low', shared['tiles'], pitch=0.36, step=0.46, gone=0.012, slip=0.02, tint=(1.5, 1.5, 1.4), beasts=4)
    Q.under_roof(low, c, 'steles.low', 2.1, spacing=0.36)
    up = Q.Roof(sq(6.1), h + zu + 0.78, 4.3, [6.1] * 4, seed=5, lift=1.0, push=0.36, curve=0.55, reach=3.0)
    n2 = Q.lay_roof(up, c, 'steles.up', shared['tiles'], pitch=0.36, step=0.46, gone=0.012, slip=0.02, tint=(1.5, 1.5, 1.4), beasts=4)
    Q.under_roof(up, c, 'steles.up', 2.2, spacing=0.36)
    # Ridge where the lower roof meets the tall posts.
    g = Geo()
    s = 3.42
    path = [[PAV[0] + x * s, PAV[1] + y * s, h + zt + 2.94] for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]
    for a, b in zip(path, path[1:]):
        Q.sweep(g, np.array([np.array(a) + (np.array(b) - a) * t for t in np.linspace(0, 1, 5)]), Q.RIDGE, 'tile_glaze')
    v, q, _, _, _ = K.lathe([(0.95, -0.6), (0.92, -0.1), (0.7, 0.02), (0.88, 0.16), (0.82, 0.30), (0.5, 0.40), (0.42, 0.48), (0.62, 0.66), (0.66, 0.82), (0.56, 1.0), (0.3, 1.10), (0.27, 1.16), (0.46, 1.32), (0.47, 1.46), (0.32, 1.64), (0.13, 1.76), (0.11, 1.84), (0.16, 1.93), (0.1, 2.06), (0.003, 2.3)], 24, fn=lambda a, i: 1 + 0.10 * abs(math.cos(a * 6)) * (i in (3, 4)))
    g.add(v + [PAV[0], PAV[1], h + zu + 0.78 + 4.3 - 0.15], q, None, 'gilt', tint=0.9)
    K.put(g.mesh('steles.finial'), 'steles.finial', c)
    print('pavilion tiles', n1, n2, 'top', h + zu + 0.78 + 4.3 + 2.1)
    # The board: 碑林.
    b = Geo()
    w, hh = 3.5, 1.65

    def box(size, at, mat, bv=0.02, grain=None):
        v, q, t, uq, ut = K.rbox(size, bv, 0.03, (4 if size[0] > 1 else 1, 1, 2 if size[2] > 0.5 else 1), grain=grain)
        b.add(v + np.array(at), q, t, mat, uq, ut)
    box((w - 0.2, 0.08, hh - 0.2), (0, 0, 0), 'lacquer_black')
    for s in (-1, 1):
        box((w + 0.16, 0.2, 0.18), (0, -0.02, s * (hh / 2 - 0.05)), 'gold_leaf', 0.03, 0)
        box((0.18, 0.2, hh), (s * (w / 2 - 0.02), -0.025, 0), 'gold_leaf', 0.03, 2)
    for k, ch in enumerate('林碑'):          # read from right to left
        v, t, rim = X.outline(ch, 0.022)
        v = v * 1.12
        p = np.stack([v[:, 0], np.full(len(v), -0.10), v[:, 1]], 1)
        bk = p + [0, 0.06, 0]
        b.add(p + [(k - 0.5) * 1.5, 0, 0], None, t, 'gold_leaf', tint=1.9)
        n = len(v)
        b.add(np.concatenate([p, bk]) + [(k - 0.5) * 1.5, 0, 0], np.stack([rim[:, 0], rim[:, 1], rim[:, 1] + n, rim[:, 0] + n], 1)[:, ::-1], None, 'gold_leaf', tint=1.3)
    K.put(b.mesh('steles.board'), 'steles.board', c, base @ T(0, -4.15, zu - 0.95) @ R('X', 9))
    # The master stele on its great turtle.
    pl = Geo()
    v, q, t = K.stone((4.2, 5.4, 0.36), r, b=0.05, inset=0.2, seg=(4, 5, 1), drop=((2, -1),), chips=4, deep=0.08)
    pl.add(v + [0, 0, 0.18], q, t, 'marble')
    K.put(pl.mesh('steles.masterplinth'), 'steles.masterplinth', c, base @ T(0, 0.2, 0.24))
    k = 1.2
    m = base @ T(0, 0.3, 0.60)
    K.put(X.geo_of(*Z.turtle(5, 13000), 'carved').mesh('steles.masterturtle'), 'steles.masterturtle', c, m @ S(k), Z.BLACK * 2.0)
    g = Z.slab(77, 2.45, 4.35, 0.68, '獨孤九劍', ('只要有招便有破綻', '總訣式破劍式破刀式', '破槍式破鞭式破索式', '破掌式破箭式破氣式'), 'glyph_gold', size=0.76, small=0.17, tint=Z.BLACK * 0.9, shine=0.62)
    K.put(g.mesh('steles.master'), 'steles.master', c, m @ T(0, 0.12 * k, 1.32 * k))
    K.put(X.geo_of(*Z.crown(2, 2.85, 1.75, 0.9, 11000), 'carved').mesh('steles.mastercrown'), 'steles.mastercrown', c, m @ T(0, 0.12 * k, 1.32 * k + 4.33), Z.BLACK * 2.0)
    lamps = [((PAV[0], PAV[1] - 2.6, h + 2.6), dict(color=[95, 52, 17], reach=10, size=0.5, flicker=0.05))]
    lan = Q.paper_lantern().mesh('steles.lantern')
    for x in (-4.1, 4.1):
        for y in (-5.6,):
            p = np.array([PAV[0] + x, PAV[1] + y, h + zt - 1.75])
            K.put(lan, 'steles.lantern', c, T(*p) @ S(1.25))
            lamps.append((p + [0, -0.3, 0], dict(color=[70, 31, 10], reach=9, size=0.3, flicker=0.06)))
    # A bronze bowl of incense before it, offerings, a kneeling mat worn through.
    b = Geo()
    v, q, _, _, _ = K.lathe([(0.0, 0.32), (0.30, 0.34), (0.46, 0.55), (0.50, 0.80), (0.56, 0.86), (0.56, 0.92), (0.47, 0.92), (0.42, 0.80), (0.0, 0.78)], 24)
    b.add(v, q, None, 'verdigris')
    for a in range(3):
        x = a * TAU / 3 + 0.5
        v, q, t, _, _ = K.tube([[math.cos(x) * 0.36, math.sin(x) * 0.36, 0.42], [math.cos(x) * 0.42, math.sin(x) * 0.42, 0.2], [math.cos(x) * 0.36, math.sin(x) * 0.36, 0.0]], [0.10, 0.07, 0.09], 8)
        b.add(v, q, t, 'verdigris')
    v, q, _, _, _ = K.lathe([(0.41, 0.845), (0.0, 0.86)], 16)
    b.add(v, q, None, 'ember', tint=0.35)
    for i in range(9):
        a, d = r.uniform(0, TAU), r.uniform(0, 0.28)
        p = np.array([math.cos(a) * d, math.sin(a) * d, 0.84])
        q_ = p + [r.normal(0, 0.05), r.normal(0, 0.05), r.uniform(0.25, 0.5)]
        v, q, t, _, _ = K.tube([p, q_], 0.007, 4)
        b.add(v, q, t, 'cloth_red')
        v, q, t, _, _ = K.tube([q_, q_ + [0, 0, 0.02]], 0.010, 4)
        b.add(v, q, t, 'ember')
    K.put(b.mesh('steles.incense'), 'steles.incense', c, base @ T(0, -4.3, 0.24))
    lamps.append(((PAV[0], PAV[1] - 4.3, h + 1.5), dict(color=[42, 16, 4], reach=6, size=0.3, flicker=0.12)))
    return lamps


# ---------------------------------------------------------------- corridors, back wall, gates
def bay(kind, seed):
    """Three metres of covered walk: x along it, open side to -y, wall at +y (3.2 deep)."""
    r = rng('bay', seed)
    g = Geo()
    L, D, H = 3.0, 3.2, 2.9

    def beam(a, b, w, h, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, w, h, r, seg=2, **kw)
        g.add(v, q, t, mat, uq, ut, tint=tone(r, 0.1, 0.04))
    v, q, t = K.stone((L, D + 0.3, 0.36), r, b=0.03, inset=0.1, seg=(2, 2, 1), drop=((2, -1), (0, 1), (0, -1)), amount=0.012, chips=2, deep=0.06)
    g.add(v + [0, 0, 0.10], q, t, 'step')
    s = np.linspace(0, 1, 5)[:, None]
    v, q, t, uq, ut = K.tube(np.array([-L / 2, -D / 2 + 0.2, 0.28]) * (1 - s) + np.array([-L / 2, -D / 2 + 0.2, H]) * s, 0.135, 12)
    g.add(v, q, t, 'timber_red', uq, ut)
    v, q, _, _, _ = K.lathe([(0.24, 0.2), (0.24, 0.32), (0.18, 0.38), (0.0, 0.385)], 12)
    g.add(v + [-L / 2, -D / 2 + 0.2, 0], q, None, 'carved')
    beam([-L / 2, -D / 2 + 0.2, H - 0.05], [L / 2, -D / 2 + 0.2, H - 0.05], 0.14, 0.26, 'timber_paint')
    beam([-L / 2, -D / 2 + 0.2, H - 0.52], [L / 2, -D / 2 + 0.2, H - 0.52], 0.07, 0.09, 'timber_red')
    for i in range(1, 10):
        x = -L / 2 + L * i / 10
        v, q, t, uq, ut = K.bar([x, -D / 2 + 0.2, H - 0.48], [x, -D / 2 + 0.2, H - 0.18], 0.035, 0.035, (0, 1, 0), r)
        g.add(v, q, t, 'timber_dark', uq, ut)
    beam([-L / 2, -D / 2 + 0.2, H - 0.05], [-L / 2, D / 2, H - 0.05], 0.14, 0.24, 'timber_dark')
    beam([-L / 2, 0, H], [-L / 2, 0, H + 1.05], 0.12, 0.12, 'timber_dark')
    # Low rail to sit on.
    beam([-L / 2, -D / 2 + 0.2, 0.74], [L / 2, -D / 2 + 0.2, 0.74], 0.34, 0.07, 'timber_red')
    for i in range(1, 8):
        x = -L / 2 + L * i / 8
        v, q, t, uq, ut = K.bar([x, -D / 2 + 0.2, 0.3], [x, -D / 2 + 0.2, 0.7], 0.05, 0.05, (0, 1, 0), r)
        g.add(v, q, t, 'timber_red', uq, ut)
    # The wall with old stones let into it.
    if kind != 'open':
        v, q, t = K.stone((L + 0.02, 0.34, H - 0.2), r, b=0.01, inset=0, seg=(4, 1, 4), amount=0.012, chips=0)
        g.add(v + [0, D / 2 + 0.1, (H - 0.2) / 2 + 0.28], q, t, 'plaster_red', grow=smooth(1.0, 0.3, v[:, 2] + H / 2) * 0.6, soak=smooth(1.3, 0.3, v[:, 2] + H / 2) * 0.7)
        for i in range(2):
            v, q, t = K.stone((0.85, 0.08, 1.25), r, b=0.015, inset=0.04, amount=0.004, chips=2, deep=0.04)
            g.add(v + [-0.72 + 1.44 * i, D / 2 - 0.09, 1.65 + r.normal(0, 0.02)], q, t, 'carved', tint=Z.BLACK * 1.4)
    # Roof: two slopes of round tiles in rows, a ridge.
    eave, ridge = H + 0.02, H + 1.32
    half = D / 2 + 0.62
    for s in (-1, 1):
        n = 10
        for i in range(n):
            x = -L / 2 + L * (i + 0.5) / n
            a = np.linspace(0, math.pi, 5)
            rows = []
            for t_ in (0.0, 0.33, 0.66, 1.0):
                y = s * half * (1 - t_)
                z = eave + (ridge - eave) * (0.62 * t_ + 0.38 * t_ * t_)
                rows.append(np.stack([x + np.cos(a) * 0.088 * (1 + r.normal(0, 0.05)), a * 0 + y, z + 0.03 + np.sin(a) * 0.085 + r.normal(0, 0.006)], 1))
            v = np.concatenate(rows)
            i4 = np.arange(20).reshape(4, 5)
            q = np.stack([i4[:-1, :-1], i4[:-1, 1:], i4[1:, 1:], i4[1:, :-1]], -1).reshape(-1, 4)
            q = q if s > 0 else q[:, ::-1]
            g.add(v, q[:, ::-1] if s > 0 else q[:, ::-1], None, 'tile_grey', tint=tone(r, 0.16, 0.05))
        t_ = np.linspace(0, 1, 4)
        z = eave + (ridge - eave) * (0.62 * t_ + 0.38 * t_ * t_)
        P = np.concatenate([np.stack([t_ * 0 + x, s * half * (1 - t_), z], 1) for x in (-L / 2, L / 2)])
        q = np.array([[k, k + 1, k + 5, k + 4] for k in range(3)])
        top = q if s > 0 else q[:, ::-1]
        g.add(P, top, None, 'tile_grey', tint=0.7)
        g.add(P - [0, 0, 0.05], top[:, ::-1], None, 'timber_dark')
    nn = np.array([[-L / 2, 0, ridge + 0.02], [0, 0, ridge + 0.02], [L / 2, 0, ridge + 0.02]])
    Q.sweep(g, nn, [(x * 0.8, y * 0.8) for x, y in Q.RIDGE], 'tile_grey')
    return g


def corridors(c):
    r = rng('corridors', 1)
    me = [bay('wall', k).mesh(f'steles.bay{k}') for k in (1, 2)]
    n = 0
    for s in (-1, 1):
        for i in range(12):
            y = -2.0 + 3.0 * i
            m = T(s * 28.8, y, r.normal(0, 0.03)) @ R('Z', -90 * s) @ R('Y', r.normal(0, 0.35))
            K.put(me[n % 2], 'steles.bay', c, m, tone(r, 0.08, 0.03))
            n += 1
    for i in range(18):
        x = -25.5 + 3.0 * i
        if abs(abs(x) - 15) < 2.4:
            continue
        K.put(me[n % 2], 'steles.bay', c, T(x, 35.4, r.normal(0, 0.03)), tone(r, 0.08, 0.03))
        n += 1
    # The two gates in the back wall.
    g = Geo()
    for s in (-1, 1):
        v, q, t = K.stone((0.95, 1.5, 4.4), r, b=0.03, inset=0.08, seg=(1, 1, 5), drop=((2, -1),), amount=0.015, chips=3, deep=0.07)
        g.add(v + [s * 2.35, 0, 2.2], q, t, 'plaster_red', grow=smooth(0.9, 0.2, v[:, 2] + 2.2) * 0.5, soak=smooth(1.6, 0.2, v[:, 2] + 2.2) * 0.8)
        v, q, t = K.stone((1.08, 1.62, 0.7), r, b=0.03, inset=0.08, seg=(1, 1, 1), chips=2)
        g.add(v + [s * 2.35, 0, 0.3], q, t, 'step')
    for zz, w_, h_, mat in ((4.45, 0.9, 0.42, 'timber_dark'), (3.95, 0.24, 0.3, 'timber_paint')):
        v, q, t, uq, ut = K.timber([-2.9, 0, zz], [2.9, 0, zz], w_, h_, r)
        g.add(v, q, t, mat, uq, ut)
    for s, a in ((-1, 62), (1, -74)):       # the leaves stand open
        v, q, t, uq, ut = K.rbox((1.85, 0.10, 3.6), 0.015, 0.05, (2, 1, 3), grain=2)
        m = T(s * 1.86, 0.3, 1.98) @ R('Z', a) @ T(-s * 0.92, 0, 0)
        g.add(K.move(v, m), q, t, 'timber_red', uq, ut, tint=0.85)
        for x in np.linspace(-0.7, 0.7, 5):
            for zz in np.linspace(-1.4, 1.4, 7):
                v, q, _, _, _ = K.lathe([(0.05, 0), (0.04, 0.03), (0.002, 0.045)], 7)
                g.add(K.move(v, m @ T(x, -0.05, zz) @ R('X', 90)), q, None, 'bronze')
    me = g.mesh('steles.backgate')
    roof = bay('open', 7)
    keep = Geo()
    # only its roof: everything above 2.92
    for v, t, k in zip(roof.v, roof.t, roof.g):
        keep.v.append(v), keep.t.append(t), keep.g.append(k)
    keep.n = roof.n
    allv = np.concatenate(roof.v)
    for src, ms, us, dq, dm, du in ((roof.q, roof.mq, roof.uq, keep.q, keep.mq, keep.uq), (roof.r, roof.mr, roof.ur, keep.r, keep.mr, keep.ur)):
        for f, m_, u_ in zip(src, ms, us):
            k = allv[f][:, :, 2].min(1) > 2.90
            if k.any():
                dq.append(f[k]), dm.append(m_[k]), du.append(u_[k])
    rm = keep.mesh('steles.gateroof')
    for s in (-1, 1):
        K.put(me, 'steles.backgate', c, T(s * 15, 35.6, 0))
        for i in (-1, 0, 1):
            K.put(rm, 'steles.gateroof', c, T(s * 15 + i * 2.25, 35.6, 4.72 - 2.9 * 1.0) @ S(0.75, 1.0, 1.0))
    return


# ---------------------------------------------------------------- the entry: a pair of stone towers
def towers(c, bank, bed):
    """Two pairs of que, the gate towers that stood before the tombs of the Han: heavy blocks, stone brackets, a stone
    roof. Nothing spans the way between them, where the flight goes through."""
    r = rng('towers', 9)
    pa = [X.thin(*X.crop(n, lambda v: (v[:, 1] < 0.02)), 6000) for n in ('panel_a',)]
    pm = [X.geo_of(v - [0, 0.02, 0], t, 'carved').mesh(f'steles.quepanel{k}') for k, (v, t) in enumerate(pa)]
    for me in pm:
        me['moss'] = 0.4

    import steles_que
    big, zb = steles_que.que(2.7, 1.9, 7.2, 1)
    big = big.mesh('steles.que')
    for s in (-1, 1):
        m = T(s * 11.0, -50.0, -0.05) @ R('Z', r.normal(0, 0.8)) @ R('Y', s * 0.9)
        K.put(big, 'steles.que', c, m, tone(r, 0.05, 0.02) * 1.05)
        # The lower one at its side is the same tower, smaller.
        K.put(big, 'steles.que', c, T(s * 13.55, -49.9, -0.05) @ R('Y', s * -0.6) @ R('Z', 180) @ S(0.69), tone(r, 0.05, 0.02) * 1.0)
        for f, turn in ((-1, 0), (1, 180)):
            K.put(pm[0], 'steles.quepanel', c, m @ T(0, f * 0.93, 1.05) @ R('Z', turn) @ S(0.74, 0.45, 0.94), tone(r, 0.05, 0.02) * 1.05)
        # A low wall runs from each pair to the corridors' line.
        w = frame(np.array([s * 20.2, -50.0, -0.05]), np.array([-1.0, 0, 0]), np.array([0, -1.0, 0]), UP)
        Q.wall(bank, bed, r, w, 11.2, 2.0, course=0.42, long=(0.8, 1.6), batter=0.05, top_drop=0.25)
        w = frame(np.array([s * 20.2, -49.3, -0.05]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), UP)
        Q.wall(bank, bed, r, w, 11.2, 2.0, course=0.42, long=(0.8, 1.6), batter=0.05, top_drop=0.25)
        bed.add([[s * 14.6, -49.9, 1.8], [s * 25.8, -49.9, 1.8], [s * 25.8, -49.4, 1.8], [s * 14.6, -49.4, 1.8]], [[0, 1, 2, 3]] if s > 0 else [[3, 2, 1, 0]], None, 'soil', grow=0.8)


# ---------------------------------------------------------------- small things
def small_things(c, bank, shared):
    r = rng('steles-small', 3)
    lamps = []
    lan = Q.lantern(4, 2.3).mesh('steles.stonelantern')
    for x, y in ((-8.7, -23.0), (8.7, -23.0), (-8.7, -7.0), (8.7, -7.0)):
        K.put(lan, 'steles.stonelantern', c, T(x + (0 if y > -20 or x > 0 else 0.0), y + (3.4 if (x < 0 and y < -20) else 0), 0.46) @ R('Z', r.uniform(-8, 8)) @ R('X', r.normal(0, 1.5)), tone(r, 0.08, 0.03) * 0.95)
        lamps.append(((x, y + (3.4 if (x < 0 and y < -20) else 0), 2.1), dict(color=[30, 13, 4.5], reach=6, size=0.25, flicker=0.06)))
    # The six Holy Flame Tokens, on their stand at the head of the second row.
    g = Geo()
    m = T(-10.0, -23.4, 0.46) @ R('Z', 24)
    v, q, t = K.stone((2.7, 1.1, 0.28), r, b=0.03, inset=0.08, seg=(4, 2, 1), drop=((2, -1),), chips=3, deep=0.06)
    g.add(v + [0, 0, 0.14], q, t, 'carved', tint=0.75)
    v, q, t = K.stone((2.2, 0.66, 0.52), r, b=0.03, inset=0.08, seg=(4, 1, 1), drop=((2, -1),), chips=2, deep=0.05)
    v[:, :2] *= np.where(np.abs(v[:, 2:3]) < 0.15, 0.9, 1)
    g.add(v + [0, 0, 0.54], q, t, 'carved', tint=0.55)
    v, q, t = K.stone((2.6, 0.92, 0.16), r, b=0.03, inset=0.08, seg=(4, 1, 1), chips=2, deep=0.05)
    g.add(v + [0, 0, 0.88], q, t, 'carved', tint=0.7)
    for i in range(6):
        x = -0.95 + 0.38 * i
        hh = 0.98
        n = 13
        s = np.linspace(0, 1, n)
        w = 0.125 * (1 + 0.10 * np.sin(s * math.pi)) * np.where(s > 0.86, 1 - (s - 0.86) * 4.5, 1)
        P = [np.stack([sx * w, 0 * s + yy, s * hh], 1) for sx, yy in ((-1, -0.018), (-0.5, -0.035), (0.5, -0.035), (1, -0.018), (1, 0.018), (0, 0.03), (-1, 0.018))]
        v = np.stack(P, 1).reshape(-1, 3)
        i7 = np.arange(n * 7).reshape(n, 7)
        j7 = np.roll(i7, -1, 1)
        q = np.stack([i7[:-1], j7[:-1], j7[1:], i7[1:]], -1).reshape(-1, 4)
        mm = m @ T(x, r.normal(0, 0.02), 0.94) @ R('X', r.normal(4, 2)) @ R('Z', r.normal(0, 6))
        g.add(K.move(np.vstack([v, [[0, 0, hh * 1.0]]]), mm), q, None, 'bronze', tint=[0.55, 0.55, 0.6])
        g.add(K.move(np.vstack([v[-7:], [[0, 0, hh + 0.02]]]), mm), None, [[k, (k + 1) % 7, 7] for k in range(7)], 'bronze', tint=[0.55, 0.55, 0.6])
        X.lay_letters(g, [(ch, 0, 0.74 - 0.2 * k, 0.165) for k, ch in enumerate('聖火令')], 'glyph_amber', tint=0.9, fat=0.02, m=mm, y=-0.0385)
        v, q, t, _, _ = K.rbox((0.30, 0.16, 0.12), 0.015, 0)
        g.add(K.move(v, m @ T(x, 0, 0.99)), q, t, 'bronze')
    K.put(_carry(g, m).mesh('steles.tokens'), 'steles.tokens', c)
    lamps.append(((m @ np.array([0, -0.9, 1.5, 1]))[:3], dict(color=[6, 2.6, 0.9], reach=5, size=0.5, flicker=0.05)))
    # A rubbing left half done on the second stele at the left: paper wetted on, ink dabbed over its upper half, the
    # ladder still leaning there, ink stone and tampers on a cloth.
    b = Geo()
    for s in (-1, 1):
        v, q, t, uq, ut = K.tube([[s * 0.27, 0, 0], [s * 0.25, 0, 2.3], [s * 0.22, 0, 4.6]], 0.036, 7)
        b.add(v, q, t, 'bamboo', uq, ut)
    for k in range(13):
        v, q, t, uq, ut = K.tube([[-0.31, 0, 0.35 + k * 0.33], [0.31, 0, 0.35 + k * 0.33 + r.normal(0, 0.01)]], 0.022, 6)
        b.add(v, q, t, 'bamboo', uq, ut)
    K.put(b.mesh('steles.ladder'), 'steles.ladder', c, T(-13.9, -12.6, 0.5) @ R('Z', 30) @ R('X', -13))
    # Bowls of incense sticks, cups and a few oranges before the turtles; red ribbons round some of their necks.
    b = Geo()
    v, q, _, _, _ = K.lathe([(0.0, 0.03), (0.15, 0.02), (0.22, 0.10), (0.24, 0.22), (0.22, 0.22), (0.2, 0.17), (0.0, 0.16)], 14)
    b.add(v, q, None, 'verdigris')
    for i in range(7):
        a, d = r.uniform(0, TAU), r.uniform(0, 0.12)
        p = np.array([math.cos(a) * d, math.sin(a) * d, 0.17])
        v, q, t, _, _ = K.tube([p, p + [r.normal(0, 0.03), r.normal(0, 0.03), r.uniform(0.15, 0.32)]], 0.005, 4)
        b.add(v, q, t, 'cloth_red')
    for i in range(5):
        v, q = X.ball((0.42 + 0.13 * (i % 3) - 0.06 * (i // 3), 0.05 + 0.11 * (i // 3), 0.06 + 0.10 * (i // 3)), 0.062, n=9)
        b.add(v, q, None, 'cloth_gold', tint=[1.9, 1.1, 0.3])
    for i in range(3):
        v, q, _, _, _ = K.lathe([(0.0, 0.01), (0.04, 0.0), (0.055, 0.08), (0.045, 0.08), (0.0, 0.02)], 9)
        b.add(v + [-0.36 - 0.14 * i, r.normal(0, 0.03), 0], q, None, 'plaster_white')
    b = b.mesh('steles.offering')
    for i, y in enumerate(ROW_Y):
        for side in (-1, 1):
            if r.random() < 0.8:
                f = math.radians({-1: 25.0, 1: -45.0}[side])
                K.put(b, 'steles.offering', c, T(side * 12 + math.sin(f) * 2.9 , y - math.cos(f) * 2.9, 0.54) @ R('Z', math.degrees(f)))
    return lamps


def _carry(g, m):
    """Moves the parts that were built round the origin (the stand) to their place; the rest already is."""
    for i, v in enumerate(g.v):
        if np.linalg.norm(v[:, :2].mean(0)) < 2.0:
            g.v[i] = K.move(v, m)
    return g


# ---------------------------------------------------------------- the ginkgo
def ginkgo(c):
    """A trunk a thousand years old: several stems grown into one, roots over the terrace's edge. The crown is made by
    whoever makes the plants; limbs() says where each branch ends."""
    r = rng('ginkgo', 11)
    g = Geo()
    at = np.array([9.2, 30.2, 1.2])
    ends = []

    def stem(pts, rad, sides=22, flute=0.10, seed=0, tint=1.0):
        p = np.asarray(pts, float)
        k = np.linspace(0, 1, len(p))
        n = max(4 if sides < 7 else 7, int(np.linalg.norm(np.diff(p, axis=0), axis=1).sum() / (0.55 if sides > 12 else 0.9)))
        u = np.linspace(0, 1, n)
        q = np.stack([X.catmull(k, p[:, i], u) for i in range(3)], 1)
        rr = np.interp(u, k, rad)
        v, f, t, uq, ut = K.tube(q, rr, sides, True)
        body = v[:-2]
        cen = np.repeat(q, sides, 0)
        d = body - cen
        ang = np.tile(np.arange(sides) / sides * TAU, n)
        h = np.repeat(u, sides)
        k2 = 1 + flute * (np.cos(ang * 5 + seed + h * 3) * 0.6 + np.cos(ang * 9 + seed * 2.1 - h * 4) * 0.4) * (1 - 0.5 * h) + 0.10 * fbm(np.stack([np.cos(ang) * 1.6, np.sin(ang) * 1.6, h * n * 0.18], 1) + seed, 31, 3)
        v[:-2] = cen + d * k2[:, None]
        shade = 0.95 + 0.55 * fbm(v * [2.6, 2.6, 0.7] + seed, 37, 3)
        g.add(v, f, t, 'bark_old', uq * 0.95, ut, tint=np.clip(shade, 0.4, 1.7)[:, None] * tint * np.array([1.3, 1.16, 0.98]), grow=0.25)
        return q, rr
    # The great bole and two stems that sprang from its foot.
    main, mr = stem([[0, 0, -0.3], [0.05, 0.1, 1.6], [-0.25, 0.1, 5.0], [-0.95, 0.0, 8.6], [-0.7, 0.45, 12.0], [-1.7, 0.2, 15.4], [-1.5, 0.7, 18.6], [-2.4, 0.9, 21.5]] + at, [2.05, 1.45, 1.15, 0.84, 0.58, 0.36, 0.20, 0.05], 30, 0.13, 1)
    s2, r2 = stem([[1.0, 0.5, -0.2], [1.35, 0.7, 2.5], [2.2, 0.9, 6.0], [3.7, 1.5, 9.6], [4.1, 1.0, 13.4], [5.5, 1.6, 16.6], [5.6, 1.2, 19.4]] + at, [1.0, 0.72, 0.54, 0.38, 0.25, 0.14, 0.04], 18, 0.10, 4)
    s3, r3 = stem([[-1.0, 0.3, -0.2], [-1.5, 0.3, 2.2], [-2.8, 0.2, 6.0], [-4.9, -0.2, 9.2], [-5.6, -0.6, 12.6], [-7.3, 0.0, 15.2], [-7.6, 0.2, 17.6]] + at, [0.9, 0.62, 0.46, 0.33, 0.21, 0.12, 0.04], 16, 0.10, 7)
    # Limbs: long, level, drooping at the tips as an old ginkgo's do.
    for line, rad, n in ((main, mr, 20), (s2, r2, 12), (s3, r3, 12)):
        for k in range(n):
            f = 0.26 + 0.70 * (k + r.uniform(0, 0.6)) / n
            i = int(f * (len(line) - 1))
            a = k * 2.4 + r.uniform(-0.4, 0.4)
            ln = r.uniform(6.0, 10.5) * (1.15 - 0.75 * f)
            o = np.array([math.cos(a), math.sin(a), 0])
            p = line[i]
            up = r.uniform(0.25, 0.75)
            side = np.array([-o[1], o[0], 0]) * r.normal(0, 0.18)
            pts = [p, p + o * ln * 0.3 + UP * ln * up * 0.32, p + o * ln * 0.65 + side * ln * 0.5 + UP * ln * up * 0.55, p + o * ln + side * ln + UP * ln * (up * 0.55)]
            r0 = min(rad[i] * 0.66, 0.10 + 0.050 * ln)
            q, _ = stem(pts, [r0, r0 * 0.70, r0 * 0.42, 0.03], 7, 0.05, k)
            ends.append([*q[-1].round(2).tolist(), round(ln, 1)])
            for j in range(5):
                t_ = r.uniform(0.3, 0.95)
                p2 = q[int(t_ * (len(q) - 1))]
                l2 = ln * r.uniform(0.22, 0.42)
                a2 = a + r.choice([-1, 1]) * r.uniform(0.5, 1.2)
                o2 = np.array([math.cos(a2), math.sin(a2), 0])
                q2, _ = stem([p2, p2 + o2 * l2 * 0.5 + UP * l2 * 0.22, p2 + o2 * l2 + UP * l2 * r.uniform(0.0, 0.4)], [r0 * 0.34, r0 * 0.22, 0.016], 4, 0.0, k + j)
                ends.append([*q2[-1].round(2).tolist(), round(l2, 1)])
    # Roots: over the paving, against the plinth, down the terrace's side.
    for k in range(17):
        a = k / 17 * TAU + r.uniform(-0.15, 0.15)
        ln = r.uniform(2.6, 6.4)
        n = 9
        s = np.linspace(0, 1, n)
        w = np.cumsum(r.normal(0, 0.16, n)) * s
        d = a + w
        pts = np.zeros((n, 3))
        pts[0] = [math.cos(a) * 1.05, math.sin(a) * 1.05, 0.85]
        for i in range(1, n):
            pts[i] = pts[i - 1] + np.array([math.cos(d[i]), math.sin(d[i]), 0]) * ln / (n - 1)
            x, y = pts[i, 0] + at[0], pts[i, 1] + at[1]
            on = abs(x) < TER[0] + 0.05 and y < TER[2] + 0.05
            g0 = (TER[3] if on else 0.05) - at[2]
            pts[i, 2] = g0 + 0.30 * (1 - s[i]) ** 1.6 + 0.05 * r.normal() - 0.03
        r0 = r.uniform(0.24, 0.46)
        stem(pts + at, np.maximum(r0 * (1 - s) ** 0.8, 0.025), 9, 0.08, k)
    K.put(g.mesh('steles.ginkgo'), 'steles.ginkgo', c)
    return at, ends
