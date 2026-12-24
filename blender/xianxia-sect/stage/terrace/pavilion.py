"""The pavilion in the pond: its stone platform, six posts and heavy roof, the board, the flute, the low zigzag
bridge that leads to it and the stones one can step on to the mirror."""
import math
import os

import numpy as np

import kit as K
import parts as Q
from kit import Geo, P, R, S, T, TAU, along, frame, noise, rng, smooth, unit

UP = np.array([0, 0, 1.0])
FONT = os.path.join(K.STAGE, 'in', 'terrace', 'sect-brush.woff2')     # Ma Shan Zheng, as on the page
AT = P(*K.SITE['POND_PAVILION'])
TURN = 27.0                       # its front, and the board on it, look back to where the flight stops
PLAT_R, PLAT_Z = 7.5, 0.48        # platform: corner radius, height of its paving over y 70
FLOOR_R, FLOOR_Z = 4.75, 0.86
COL_R, COL_H = 3.95, 3.35
WATER = -0.4


def hexagon(rad, start=-120):
    return np.array([[rad * math.cos(math.radians(start + 60 * k)), rad * math.sin(math.radians(start + 60 * k))] for k in range(6)])


def platform(bank, bed, g, c, shared):
    r = rng('platform', 2)
    base = T(*AT) @ R('Z', TURN)
    cor = hexagon(PLAT_R)
    for k in range(6):
        a, b = cor[k], cor[(k + 1) % 6]
        n = unit([*(a + b), 0])
        u = np.array([*unit(b - a), 0])
        # x along the wall, y out of it: u x n points down for this order, so walk it the other way.
        m = base @ frame([*((a + b) / 2), -1.5], -u, n, UP)
        Q.wall(bank, bed, r, m, PLAT_R + 0.02, PLAT_Z + 1.5 - 0.22, course=0.4, long=(0.7, 1.4), batter=0.05)
        # Edge stones, wider than the wall.
        x = -PLAT_R / 2 - 0.1
        while x < PLAT_R / 2 + 0.05:
            l = min(r.uniform(1.2, 2.0), PLAT_R / 2 + 0.1 - x)
            if PLAT_R / 2 + 0.1 - x - l < 0.6:
                l = PLAT_R / 2 + 0.1 - x
            f = base @ frame([*((a + b) / 2), PLAT_Z - 0.14], u, -n, UP) @ T(x + l / 2, 0.14 + r.normal(0, 0.02), r.normal(0, 0.012)) @ R('X', r.normal(0, 1.2)) @ R('Z', r.normal(0, 0.6))
            bank.put('kerb', f, (l - 0.02, 0.46, 0.30), r, K.tone(r, 0.12, 0.04), half_turn=True)
            x += l
        # What is left of the balustrade; the front and the way on to the mirror stay open.
        if k in (0, 2):
            continue
        n_b = 4
        us = np.linspace(-PLAT_R / 2 + 0.25, PLAT_R / 2 - 0.25, n_b + 1)
        for i, x in enumerate(us):
            if i == n_b and k not in (1, 5):
                continue
            if r.random() < 0.1:
                continue
            kind = ('bud', 'drum', 'bud', 'ball')[int(r.integers(4))] if r.random() > 0.12 else 'stump'
            f = base @ frame([*((a + b) / 2), PLAT_Z], u, -n, UP) @ T(x, 0.2, 0) @ R('X', r.normal(0, 1.8)) @ R('Y', r.normal(0, 1.8)) @ S(1, 1, r.uniform(0.92, 1.03))
            K.put(shared['post'][kind][int(r.integers(2))], 'terrace.post', c, f, K.tone(r, 0.12, 0.04))
        for i in range(n_b):
            if r.random() < 0.3:
                continue
            kind = ('whole', 'whole', 'low', 'broken')[int(r.integers(4))]
            w = us[i + 1] - us[i]
            f = base @ frame([*((a + b) / 2), PLAT_Z], u, -n, UP) @ T((us[i] + us[i + 1]) / 2, 0.2, 0) @ R('X', r.normal(0, 1.2)) @ S(w / 1.72 * r.choice([-1, 1]), 1, 1)
            K.put(shared['panel'][kind][int(r.integers(2))], 'terrace.panel', c, f, K.tone(r, 0.12, 0.04))
    # Paving: long slabs laid round the plinth, worn and unevenly settled.
    loc = Geo()
    six = [np.array([math.cos(math.radians(-90 + 60 * k)), math.sin(math.radians(-90 + 60 * k))]) for k in range(6)]
    within = lambda p, rad: max(float(p @ n) for n in six) < rad * math.cos(math.pi / 6)
    for rad, z in ((PLAT_R - 0.1, PLAT_Z - 0.045), (FLOOR_R - 0.1, FLOOR_Z - 0.04)):
        bed.add(K.move(np.concatenate([hexagon(rad), np.full((6, 1), z)], 1), base), [[0, 1, 2, 3], [0, 3, 4, 5]], None, 'soil', tint=0.7)
    # Feet have worn a hollow from the bridge to the steps.
    hollow = lambda p: PLAT_Z - 0.035 * math.exp(-(p[0] / 0.9) ** 2) * (p[1] < 0)
    Q.courses(loc, r, [(n, PLAT_R * math.cos(math.pi / 6) - 0.4) for n in six], lambda p: within(p, FLOOR_R - 0.55), hollow)
    g.merge(loc, base)
    # The plinth under the posts, one step up, with two steps at the front.
    cor = hexagon(FLOOR_R)
    for k in range(6):
        a, b = cor[k], cor[(k + 1) % 6]
        n = unit([*(a + b), 0])
        u = np.array([*unit(b - a), 0])
        x = -FLOOR_R / 2 - 0.08
        while x < FLOOR_R / 2:
            l = min(r.uniform(1.1, 1.9), FLOOR_R / 2 + 0.08 - x)
            if FLOOR_R / 2 + 0.08 - x - l < 0.6:
                l = FLOOR_R / 2 + 0.08 - x
            f = base @ frame([*((a + b) / 2), FLOOR_Z - 0.21], u, -n, UP) @ T(x + l / 2, 0.15 + r.normal(0, 0.012), r.normal(0, 0.008)) @ R('X', r.normal(0, 0.8))
            bank.put('kerb', f, (l - 0.015, 0.42, 0.44), r, K.tone(r, 0.1, 0.04), half_turn=True)
            x += l
    for side in (0, 3):
        a, b = cor[side], cor[(side + 1) % 6]
        n = unit([*(a + b), 0])
        u = np.array([*unit(b - a), 0])
        f = base @ frame([*((a + b) / 2), 0], n, np.cross(UP, n), UP)
        bank.put('slab', f @ T(0.20, 0, PLAT_Z + 0.21) @ R('Z', 180), (0.44, 0.92, 1.15), r, K.tone(r, 0.08, 0.03))
    loc = Geo()
    Q.courses(loc, r, [(n, FLOOR_R * math.cos(math.pi / 6) - 0.36) for n in six], lambda p: False, lambda p: FLOOR_Z, row=(0.42, 0.46), long=(0.43, 0.46), gap=0.006, settle=0.006, lost=0)
    g.merge(loc, base)
    # Steps that go down into the water on the sunny side.
    a, b = hexagon(PLAT_R)[5], hexagon(PLAT_R)[0]
    n = unit([*(a + b), 0])
    f = base @ frame([*((a + b) / 2), 0], n, np.cross(UP, n), UP)
    for k in range(6):
        bank.put('tread' if k % 2 else 'slab', f @ T(0.18 + k * 0.36, r.normal(0, 0.03), PLAT_Z - 0.06 - k * 0.2) @ R('Z', 180) @ R('X', r.normal(0, 0.8)), (0.42, 0.85, 1.25), r, K.tone(r, 0.1, 0.04) * (0.8 if k > 2 else 1))
    return base


def timberwork(base, c):
    r = rng('timber', 6)
    g = Geo()

    def beam(a, b, wd, h, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, wd, h, r, **kw) if min(wd, h) > 0.06 or 'over' in kw else K.bar(a, b, wd, h, kw.get('up', (0, 0, 1)), r)
        g.add(v, q, t, mat, uq, ut, tint=K.tone(r, 0.1, 0.04))
    foot, top = hexagon(COL_R), {}
    zt = FLOOR_Z + 0.22 + COL_H
    for k in range(6):
        x, y = foot[k]
        v, q, _, _, _ = K.lathe([(0.42, -0.1), (0.43, 0.05), (0.35, 0.09), (0.40, 0.16), (0.37, 0.23), (0.29, 0.255), (0.0, 0.257)], 20, fn=lambda a, i: 1 + 0.03 * math.cos(a * 10) * (i in (3, 4)))
        g.add(K.wear(v, (0.8, 0.8, 0.4), r, 0.007, 1, 0.05, 6) + [x, y, FLOOR_Z], q, None, 'carved', tint=K.tone(r, 0.08, 0.03))
        lean = r.normal(0, 0.018, 2) - unit([x, y]) * 0.035
        p0 = np.array([x, y, FLOOR_Z + 0.22])
        p1 = np.array([x + lean[0], y + lean[1], zt])
        s = np.linspace(0, 1, 6)[:, None]
        v, q, t, uq, ut = K.tube(p0 * (1 - s) + p1 * s + np.sin(s * math.pi) * r.normal(0, 0.008, 3), 0.215 - 0.03 * s[:, 0] ** 2, 16)
        g.add(v, q, t, 'timber_red', uq, ut, tint=K.tone(r, 0.08, 0.04))
        top[k] = p1
    for k in range(6):
        a, b = top[k], top[(k + 1) % 6]
        z = lambda d: np.array([0, 0, d])
        o = unit([*(a + b)[:2], 0])
        u = unit(b - a)
        beam(a + z(-0.17), b + z(-0.17), 0.15, 0.30, 'timber_paint', over=0.24, sag=0.02)
        beam(a + z(0.06), b + z(0.06), 0.30, 0.13, 'timber_dark', over=0.3, sag=0.02)
        beam(a + z(-0.72), b + z(-0.72), 0.09, 0.13, 'timber_red', sag=0.015)
        # Lattice between the two beams, a few bars lost.
        n = 11
        for i in range(1, n):
            if r.random() < 0.1:
                continue
            p = a + (b - a) * i / n
            beam(p + z(-0.33), p + z(-0.66), 0.035, 0.035, 'timber_dark', seg=1, up=o, bevel=0.005)
        for h in (-0.44, -0.55):
            if r.random() < 0.85:
                beam(a + z(h) + u * 0.2, b + z(h) - u * 0.2, 0.03, 0.035, 'timber_dark', seg=1, bevel=0.005)
        # Corner brackets under the lower beam.
        for p, s in ((a, 1), (b, -1)):
            beam(p + z(-1.25) + u * s * 0.12, p + z(-0.80) + u * s * 0.62, 0.07, 0.11, 'timber_dark', seg=1)
        # Seats with a leaning back rail on four sides.
        if k not in (0, 3):
            f0, f1 = np.array([*foot[k], 0]), np.array([*foot[(k + 1) % 6], 0])
            beam(f0 + z(FLOOR_Z + 0.46), f1 + z(FLOOR_Z + 0.46), 0.40, 0.07, 'timber_red', sag=0.015)
            beam(f0 + z(FLOOR_Z + 0.16), f1 + z(FLOOR_Z + 0.16), 0.08, 0.12, 'timber_red')
            beam(f0 + o * 0.36 + z(FLOOR_Z + 0.94), f1 + o * 0.36 + z(FLOOR_Z + 0.94), 0.07, 0.09, 'timber_red', over=0.12, sag=0.01)
            m = 13
            for i in range(1, m):
                if r.random() < 0.09:
                    continue
                p = f0 + (f1 - f0) * i / m
                beam(p + o * 0.15 + z(FLOOR_Z + 0.48), p + o * 0.36 + z(FLOOR_Z + 0.92), 0.035, 0.05, 'timber_red', seg=1, bevel=0.006)
                if i % 2:
                    beam(p + z(FLOOR_Z + 0.2), p + z(FLOOR_Z + 0.43), 0.04, 0.04, 'timber_dark', seg=1, bevel=0.006)
    # Under the roof: a ring beam and struts to the king post, enough for a glance from below.
    inner = hexagon(COL_R * 0.52)
    for k in range(6):
        a, b = np.array([*inner[k], zt + 1.15]), np.array([*inner[(k + 1) % 6], zt + 1.15])
        beam(a, b, 0.18, 0.2, 'timber_dark', over=0.15)
        beam(top[k] + [0, 0, 0.3], a + [0, 0, -0.05], 0.16, 0.18, 'timber_dark')
    beam([0, 0, zt + 0.9], [0, 0, zt + 3.0], 0.24, 0.24, 'timber_dark')
    K.put(g.mesh('pavilion.timber'), 'pavilion.timber', c, base, lit=True)
    me = Q.bracket(5, 2).mesh('bracket.pavilion')
    for k in range(6):
        a, b = top[k], top[(k + 1) % 6]
        o = math.degrees(math.atan2(*(a + b)[1::-1])) - 90
        for t, turn in ((0.0, o - 30), (0.34, o), (0.67, o)):
            p = a + (b - a) * t
            K.put(me, 'pavilion.bracket', c, base @ T(p[0], p[1], zt + 0.12) @ R('Z', turn + r.normal(0, 1.2)) @ S(1.05), K.tone(r, 0.12, 0.05))
    return zt


def board(base, zt, c):
    """心镜台: a black lacquer board in a gilt frame, hung out under the front eave and tipped to be read."""
    g = Geo()
    w, h = 3.36, 1.22      # each character near 25 points high in a 1600 x 900 picture from the mirror's stop

    def box(size, at, mat, b=0.014, grain=None):
        v, q, t, uq, ut = K.rbox(size, b, 0.03, (5 if size[0] > 1 else 1, 1, 3 if size[2] > 0.5 else 1), grain=grain)
        g.add(v + K.vnoise(v * 3, 4) * 0.004 + np.array(at), q, t, mat, uq, ut)
    box((w - 0.16, 0.06, h - 0.16), (0, 0, 0), 'lacquer_black')
    for s in (-1, 1):
        box((w + 0.10, 0.13, 0.12), (0, -0.015, s * (h / 2 - 0.04)), 'timber_dark', 0.024, 0)
        box((0.12, 0.13, h), (s * (w / 2 - 0.02), -0.018, 0), 'timber_dark', 0.024, 2)
        box((w - 0.20, 0.034, 0.032), (0, -0.055, s * (h / 2 - 0.125)), 'gold_leaf', 0.008)
        box((0.032, 0.034, h - 0.22), (s * (w / 2 - 0.105), -0.055, 0), 'gold_leaf', 0.008)
    for k, ch in enumerate('心镜台'):
        v, t = K.glyph(ch, 0.90, 0.05, 0, FONT, 2)
        g.add(v + [(k - 1) * 1.0, -0.05, 0], None, t, 'gold_leaf', tint=1.9)
    # Iron straps it hangs by.
    for s in (-1, 1):
        v, q, t, uq, ut = K.tube([[s * 1.25, 0.0, h / 2 - 0.02], [s * 1.25, 0.02, h / 2 + 0.12], [s * 1.25, 0.3, h / 2 + 0.34]], 0.024, 6)
        g.add(v, q, t, 'iron')
    y = -(COL_R * math.cos(math.pi / 6) + 0.92)
    m = base @ T(0, y, zt - 0.60) @ R('X', 11) @ R('Y', -0.8)
    K.put(g.mesh('pavilion.board'), 'pavilion.board', c, m, lit=True)
    return m


def roof(base, zt, c, tiles):
    cor = hexagon(5.85)
    rc = cor @ base[:2, :2].T + base[:2, 3]
    z = base[2, 3] + zt + 0.42
    d = 5.85 * math.cos(math.pi / 6)
    rf = Q.Roof(rc, z, 3.05, [d] * 6, seed=9, lift=0.62, push=0.26, curve=0.52, reach=2.3)
    mid = rc.mean(0)
    bald = ((*(mid + (rc[1] - mid) * 0.42 + (rc[2] - mid) * 0.36), 0.42), (*(mid + (rc[5] - mid) * 0.5 + (rc[4] - mid) * 0.3), 0.34))
    n = Q.lay_roof(rf, c, 'pavilion', tiles, pitch=0.25, step=0.29, gone=0.022, slip=0.045, tint=(1.25, 1.32, 1.28), bald=bald, beasts=3)
    Q.under_roof(rf, c, 'pavilion', 1.45)
    # The finial: a lotus, a drum and a gourd of old gilt bronze, a little off plumb.
    r = rng('finial', 2)
    g = Geo()
    lobes = lambda a, i: 1 + 0.10 * abs(math.cos(a * 6)) * (i in (3, 4))
    v, q, _, _, _ = K.lathe([(0.66, -0.35), (0.64, -0.08), (0.50, 0.0), (0.62, 0.10), (0.58, 0.20), (0.36, 0.26), (0.30, 0.32), (0.44, 0.44), (0.47, 0.55), (0.40, 0.67), (0.22, 0.74), (0.20, 0.78), (0.33, 0.88), (0.34, 0.98), (0.24, 1.10), (0.10, 1.18), (0.085, 1.24), (0.12, 1.30), (0.08, 1.38), (0.003, 1.52)], 24, fn=lobes)
    v = K.wear(v, (1.2, 1.2, 1.6), r, 0.008, 0, 0.04, 5)
    g.add(v, q, None, 'gilt', tint=0.9)
    top = np.array([*mid, z + 3.05 - 0.02])
    K.put(g.mesh('pavilion.finial'), 'pavilion.finial', c, T(*top) @ R('X', 1.8) @ R('Y', -1.4), lit=True)
    print('covers', n, 'finial top', top[2] + 1.52)


def flute(c):
    """A long jade flute lying on its stone bench, tassel over the edge."""
    r = rng('flute', 1)
    g = Geo()
    at = P(-102.57, 71.31, -180.68)
    z0 = AT[2] + FLOOR_Z
    top = at[2] - 0.028
    m = T(at[0], at[1], 0) @ R('Z', TURN)
    v, q = K.carve((1.75, 0.52, 0.11), 61, cell=0.16, edge=0.02, chip=0.04, rough=0.006)
    g.add(K.move(v + [0, 0, top - 0.055], m), q, None, 'carved')
    for s in (-1, 1):
        v, q = K.carve((0.26, 0.42, top - 0.11 - z0 + 0.02), 62 + s, cell=0.14, edge=0.03, chip=0.05, rough=0.008)
        g.add(K.move(v + [s * 0.58, 0, (top - 0.11 + z0) / 2], m), q, None, 'carved')
    f = Geo()
    n = 13
    s = np.linspace(-0.75, 0.75, n)
    rad = 0.026 + 0.004 * (np.arange(n) % 3 == 0)
    v, q, t, uq, ut = K.tube(np.stack([s, 0.03 * s, 0 * s + top + 0.028], 1), rad, 12)
    f.add(v, q, t, 'jade_glow')
    for k in range(7):
        v, q, _, _, _ = K.lathe([(0.012, 0), (0.0, 0.002)], 8)
        f.add(v + [-0.45 + k * 0.13, 0.03 * (-0.45 + k * 0.13), top + 0.056], q, None, 'lacquer_black')
    for x in (-0.62, 0.55):
        v, q, _, _, _ = K.lathe([(0.031, -0.03), (0.033, 0), (0.031, 0.03)], 12)
        f.add(K.move(v, T(x, 0.03 * x, top + 0.028) @ R('Y', 90)), q, None, 'gilt')
    p = [[0.62, 0.02, top + 0.03], [0.66, -0.12, top + 0.012], [0.6, -0.25, top + 0.01], [0.61, -0.285, top - 0.08], [0.6, -0.29, top - 0.2]]
    v, q, t, uq, ut = K.tube(p, 0.008, 5)
    f.add(v, q, t, 'cloth_red', uq, ut)
    v, q, _, _, _ = K.lathe([(0.012, 0), (0.03, -0.03), (0.022, -0.06), (0.034, -0.10), (0.03, -0.28), (0.0, -0.28)][::-1], 9)
    f.add(v + [0.6, -0.29, top - 0.2], q, None, 'cloth_red')
    K.put(g.mesh('flute.bench'), 'flute.bench', c, lit=True)
    K.put(f.mesh('flute'), 'flute', c, m)


def paper_lanterns(c, base, zt):
    """An old paper lantern over the bench and two smaller ones either side of the board, so it can be read."""
    me = Q.paper_lantern().mesh('pavilion.lantern')
    out = []
    for x, y, z, s, turn in ((0.05, 0.1, zt - 0.45, 1.0, 0), (-2.38, -4.80, zt - 0.50, 0.8, 3), (2.52, -4.74, zt - 0.54, 0.8, -4)):
        m = base @ T(x, y, z) @ R('X', turn) @ S(s)
        K.put(me, 'pavilion.lantern', c, m)
        out.append((m[:3, 3] + (np.zeros(3) if s == 1 else base[:3, :3] @ [0, -0.4, 0]), dict(power=12, reach=10, size=0.28) if s == 1 else dict(power=13, reach=5.5)))
    return out


def zigzag(bank, bed):
    """Pairs of long slabs on squat piers, four legs that turn sharply, one slab sunk at a corner."""
    r = rng('zigzag', 4)
    pts = [P(-92.0, 70.26, -159.8), P(-92.9, 70.26, -163.6), P(-97.3, 70.26, -165.6), P(-95.4, 70.26, -169.2), P(-100.1, 70.30, -171.2), P(-99.8, 70.36, -174.2)]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        d = unit(b - a)
        ln = np.linalg.norm(b - a)
        w = np.cross(UP, d)
        n = max(1, int(round(ln / 2.5)))
        s0, s1 = -0.75, ln + 0.75
        if i == 0:
            s0 = 0
        if i == len(pts) - 2:
            s1 = ln
        # The turning stones lie a little lower than the legs that rest on them.
        cuts = np.linspace(s0, s1, n + 1)
        for k in range(n):
            for side in (-1, 1):
                l = cuts[k + 1] - cuts[k] - 0.03
                o = a + d * (cuts[k] + cuts[k + 1]) / 2 + w * side * 0.43 + UP * (-0.13 + 0.004 * i * (-1) ** i + r.normal(0, 0.012))
                if (i, k, side) == (2, 0, 1):
                    o = o + UP * -0.10
                m = frame(o, d, w, UP) @ R('X', r.normal(0, 1.2)) @ R('Y', r.normal(0, 0.9)) @ R('Z', r.normal(0, 0.8))
                bank.put('plank', m, (l, 0.83, 0.26), r, K.tone(r, 0.11, 0.04), half_turn=True)
        for x in cuts:
            if i == 0 and x == cuts[0]:
                continue
            o = a + d * x
            for side in (-1, 1):
                bank.put('pier', frame(o + w * side * 0.52 + UP * -0.85, d, w, UP) @ R('Z', r.normal(0, 4)) @ R('X', r.normal(0, 1.5)), (0.42, 0.40, 1.25), r, K.tone(r, 0.1, 0.04) * 0.85)
            bank.put('kerb', frame(o + UP * -0.36, w, -d, UP) @ R('Z', r.normal(0, 2)), (2.15, 0.42, 0.24), r, K.tone(r, 0.1, 0.04) * 0.9)
            # Stone posts that hold the cross stone in place: they come out of the water and stand over the slabs.
            for side in (-1, 1):
                if i == len(pts) - 2 and x == cuts[-1] or r.random() < 0.14:
                    continue
                m = frame(o + w * side * 1.0 + UP * r.uniform(-0.62, -0.46), d, w, UP) @ R('Z', r.normal(0, 6)) @ R('X', r.normal(0, 2.4)) @ R('Y', r.normal(0, 2.4))
                bank.put('pile', m, (0.24, 0.24, 2.1), r, K.tone(r, 0.12, 0.04) * 0.82, half_turn=True)


def stepping(bank):
    """Flat rocks from the back of the platform to the altar's steps."""
    r = rng('stepping', 5)
    a, b = P(-104.4, 69.74, -187.3), P(-100.0, 69.74, -199.2)
    n = 10
    for k in range(n):
        t = k / (n - 1)
        p = a + (b - a) * t + np.array([1.1 * math.sin(t * 5.0) + r.normal(0, 0.12), r.normal(0, 0.1), r.normal(0, 0.03)])
        s = r.uniform(1.0, 1.45)
        bank.put('flat_rock', T(*p) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 2)) @ T(0, 0, -0.35), (s, s * r.uniform(0.75, 0.95), 0.8), r, K.tone(r, 0.12, 0.04))


def bank_stones(bank):
    bank.make('plank', (2.6, 0.83, 0.26), 6, 'step', cell=0.24, edge=0.028, chip=0.12, rough=0.012, drop=[(2, -1)])
    bank.make('pile', (0.24, 0.24, 2.1), 4, 'step', cell=0.3, edge=0.03, chip=0.08, rough=0.012, drop=[(2, -1)])
    bank.make('pier', (0.42, 0.40, 1.25), 3, 'step', cell=0.2, edge=0.03, chip=0.09, rough=0.014, drop=[(2, -1), (2, 1)])

    def flat(seed, k):
        g = Q.boulder(seed, 1.0, 0.8, res=8)
        v = g.v[0] / np.ptp(g.v[0], axis=0) * [1, 1, 1]
        top = 0.20 + 0.03 * noise(v * 4, seed)
        v[:, 2] = np.where(v[:, 2] > top, top + (v[:, 2] - top) * 0.12, v[:, 2])
        g.v[0] = v * [1, 1, 0.8] + [0, 0, 0.35 - 0.24 * 0.8]
        # Mapped back so that the size given to put() is the size it gets.
        g.v[0] = g.v[0] / [1, 1, 1]
        return g
    bank.make('flat_rock', (1.0, 1.0, 0.8), 4, 'boulder', flat)
