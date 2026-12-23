"""The Moon-Gazing Terrace 望月台: three round tiers of old marble, the round pavilion with its blinds, qin and lamp, the
crescent arch, the crag with the Divine Condor and the golden bell ribbon, and the long stair up from the abode.

    box.sh run summit/summit.py [--draft]

Everything stands in the summit's own plan (x right, y away from the stair, z up from its ground) until BASE.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'arena'))
import numpy as np

import arena_kit as A
import kit as K
import parts as Q
from arena_kit import BRUSH, NOTO, P, UP, WIND, base, move, page
from kit import Geo, R, S, T, TAU, along, frame, noise, rng, smooth, unit

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
BASE = base((0, 320, -1500), 48.3)
INV = np.linalg.inv(BASE)
OUT = os.path.join(K.STAGE, 'out', 'summit')
LAMPS = []
R1, R2, R3 = 38.9, 24.0, 14.0
Z2, Z3 = 1.0, 2.2
WAY = -math.pi / 2                     # the stair comes from here


def lamp(p, power, reach, size=0.2, flicker=0.05, color=None):
    LAMPS.append({'position': page((BASE @ np.append(p, 1))[:3]), 'power': power, 'reach': reach, 'size': size, 'flicker': flicker, **({'color': color} if color else {})})


def near_way(t, half, rad):
    return abs((t - WAY + math.pi) % TAU - math.pi) < half / rad


# ---------------------------------------------------------------- tiers
def tiers(c, bank, shared):
    r = rng('tiers', 3)
    bank.base, bank.shade = BASE, 1.0
    bed = Geo()
    A.ring_wall(bank, bed, r, R1, -1.9, -0.02, block=1.7, course=0.6)
    A.ring_wall(bank, bed, r, R2, -0.15, Z2 - 0.02, block=1.4, course=0.5, skip=lambda t: near_way(t, 1.9, R2))
    A.ring_wall(bank, bed, r, R3, Z2 - 0.15, Z3 - 0.02, block=1.3, course=0.5, skip=lambda t: near_way(t, 1.7, R3))
    A.disc(bed, R1 - 0.3, -0.05, tint=0.5)
    A.disc(bed, R2 - 0.3, Z2 - 0.05, tint=0.5)
    A.disc(bed, R3 - 0.3, Z3 - 0.05, tint=0.5)
    K.put(bed.mesh('summit.bed'), 'summit.bed', c, BASE)
    g = Geo()
    worn = lambda z: (lambda m: z - 0.03 * math.exp(-(m[0] / 1.1) ** 2) * (m[1] < 0))
    dark = lambda m: 29.6 < math.hypot(*m) < 31.4
    mark = lambda m: ('basalt', 0.9) if dark(m) else ('marble', 0.62 + 0.10 * noise(np.array([[m[0] * 0.12, m[1] * 0.12, 1.0]]), 5)[0])
    A.ring_slabs(g, r, R2 - 0.1, 29.6, worn(0), deep=1.5, long=(1.4, 2.6), mat=mark)
    A.ring_slabs(g, r, 29.6, 31.4, worn(0), deep=1.8, long=(1.6, 2.4), mat=mark, spread=0.08)
    A.ring_slabs(g, r, 31.4, R1 - 0.02, worn(0), deep=1.5, long=(1.4, 2.6), mat=mark)
    A.ring_slabs(g, r, R3 - 0.1, R2 - 0.02, worn(Z2), deep=1.4, long=(1.2, 2.3), mat=mark)
    A.ring_slabs(g, r, 8.4, R3 - 0.02, worn(Z3), deep=1.3, long=(1.0, 2.0), mat=mark)
    K.put(g.mesh('summit.floor'), 'summit.floor', c, BASE, lit=True)
    # Trigrams in old bronze, let into the dark ring: broken and whole lines, twenty-four times round.
    bars = {}
    for bit in (0, 1):
        g = Geo()
        for a, b in ([(-0.72, 0.72)] if bit else [(-0.72, -0.13), (0.13, 0.72)]):
            v, q, t, _, _ = K.rbox((b - a, 0.20, 0.10), 0.015, 0.04, (3, 1, 1))
            g.add(K.wear(v, (b - a, 0.2, 0.1), r, 0.005, 0.5, 0.03) + [(a + b) / 2, 0, 0], q, t, 'bronze')
        bars[bit] = g.mesh(f'summit.bar{bit}')
    order = [0b111, 0b110, 0b101, 0b100, 0b011, 0b010, 0b001, 0b000]
    for k in range(24):
        t = (k + 0.5) / 24 * TAU
        for j in range(3):
            if r.random() < 0.04:
                continue
            rad = 30.05 + 0.45 * j
            K.put(bars[(order[k % 8] >> j) & 1], 'summit.bar', c, BASE @ T(math.cos(t) * rad, math.sin(t) * rad, -0.015) @ R('Z', math.degrees(t) + 90 + r.normal(0, 0.5)), K.tone(r, 0.12, 0.05))
    # Steps between the tiers, on the way in.
    for rad, z0, z1, w in ((R2, 0, Z2, 3.6), (R3, Z2, Z3, 3.2)):
        n = int(round((z1 - z0) / 0.165))
        for i in range(n):
            y = -(rad + 0.10 + (n - 1 - i) * 0.34)
            for s in (-1, 1):
                bank.put('tread', BASE @ T(s * w / 4, y, z0 + (z1 - z0) * (i + 1) / n - 0.25) @ R('Z', 90 + r.normal(0, 0.6)) @ R('X', r.normal(0, 0.5)), (0.42, w / 2 - 0.015, 0.5), r, K.tone(r, 0.1, 0.03), half_turn=True)
        for s in (-1, 1):
            bank.put('tread', BASE @ T(s * (w / 2 + 0.24), -(rad + 0.10 + (n - 1) * 0.17), (z0 + z1) / 2 + 0.1) @ R('Z', 0) @ R('X', 0), (0.42, n * 0.34 + 0.5, z1 - z0 + 0.42), r, K.tone(r, 0.08, 0.03))
    gap = lambda w, rad: (lambda t: near_way(t, w, rad))
    A.balustrade(shared['post'], shared['panel'], c, 'summit', BASE, r, R1 - 0.35, 0.0, 138, gap(2.6, R1), bad=0.20)
    A.balustrade(shared['post'], shared['panel'], c, 'summit', BASE, r, R2 - 0.3, Z2, 84, gap(2.4, R2), bad=0.12)
    A.balustrade(shared['post'], shared['panel'], c, 'summit', BASE, r, R3 - 0.3, Z3, 48, gap(2.1, R3), bad=0.08)
    # Oil lamps set on the rails: a dish, a flame, no more; from far off a string of small lights.
    dish = Geo()
    v, q, _, _, _ = K.lathe([(0.05, 0), (0.09, 0.03), (0.10, 0.06), (0.08, 0.055), (0.0, 0.04)], 10)
    dish.add(v, q, None, 'bronze')
    v, q, _, _, _ = K.lathe([(0.0, 0.05), (0.03, 0.08), (0.024, 0.13), (0.0, 0.20)], 7)
    dish.add(v, q, None, 'ember')
    dish = dish.mesh('summit.dish')
    for rad, z, n, every in ((R1 - 0.35, 0.0, 138, 6), (R2 - 0.3, Z2, 84, 4), (R3 - 0.3, Z3, 48, 3)):
        for i in range(0, n, every):
            t = (i + 0.5) / n * TAU + 0.5 / n * TAU * (every % 2)
            if near_way(t, 2.8, rad) or r.random() < 0.22:
                continue
            K.put(dish, 'summit.dish', c, BASE @ T(math.cos(t) * rad, math.sin(t) * rad, z + 0.75) @ R('Z', r.uniform(0, 360)) @ S(1.25))
    # Stone lanterns: two at each flight, and round the edge a few that still burn among those that do not.
    spots = [(-2.6, -(R3 + 1.7), Z2, 1), (2.6, -(R3 + 1.7), Z2, 1), (-2.9, -(R2 + 2.2), 0, 1), (2.9, -(R2 + 2.2), 0, 1)]
    for deg, on in ((196, 1), (222, 1), (246, 0), (296, 1), (322, 0), (170, 1), (140, 0), (112, 1), (60, 1), (18, 0)):
        t = math.radians(deg)
        spots.append((math.cos(t) * 36.6, math.sin(t) * 36.6, 0, on))
    for deg, on in ((205, 1), (232, 1), (178, 0), (318, 1), (100, 1)):
        t = math.radians(deg)
        spots.append((math.cos(t) * 21.9, math.sin(t) * 21.9, Z2, on))
    for x, y, z, on in spots:
        s = r.uniform(0.95, 1.12)
        K.put(shared['lantern'][1 if on else 0], 'summit.lantern', c, BASE @ T(x, y, z) @ R('Z', r.uniform(0, 90)) @ R('X', r.normal(0, 1.2)) @ S(s), K.tone(r, 0.08, 0.03))
        if on:
            lamp([x, y, z + 1.62 * s], 5.2, 8.5, 0.18)


# ---------------------------------------------------------------- the pavilion
COLS, CR, CH = 12, 7.0, 4.9
FZ = Z3 + 0.72


def pavilion(c, bank, shared):
    r = rng('pavilion', 6)
    bed = Geo()
    bank.shade = 1.05
    A.ring_wall(bank, bed, r, 8.5, Z3 - 0.1, FZ - 0.02, block=1.2, course=0.42, skip=lambda t: near_way(t, 1.5, 8.5))
    A.disc(bed, 8.3, FZ - 0.05, tint=0.5)
    K.put(bed.mesh('summit.plinthbed'), 'summit.plinthbed', c, BASE)
    g = Geo()
    A.ring_slabs(g, r, 1.4, 8.48, FZ, deep=1.15, long=(0.8, 1.6), mat='marble', tint=0.58)
    v, q, _, _, _ = K.lathe([(1.4, FZ - 0.05), (1.38, FZ + 0.005), (0.0, FZ + 0.008)], 32)
    g.add(v, q, None, 'basalt', tint=0.9)
    K.put(g.mesh('summit.pavfloor'), 'summit.pavfloor', c, BASE, lit=True)
    for i in range(4):
        for s in (-1, 1):
            bank.put('tread', BASE @ T(s * 0.75, -(8.6 + (3 - i) * 0.33), Z3 + 0.72 * (i + 1) / 4 - 0.25) @ R('Z', 90 + r.normal(0, 0.5)), (0.40, 1.48, 0.5), r, K.tone(r, 0.1, 0.03), half_turn=True)

    g = Geo()

    def beam(a, b, w, h, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, w, h, r, **kw) if min(w, h) > 0.07 else K.bar(a, b, w, h, kw.get('up', (0, 0, 1)), r)
        g.add(v, q, t, mat, uq, ut, tint=K.tone(r, 0.1, 0.04))
    at = lambda k, rad, z: np.array([math.cos(WAY + (k + 0.5) / COLS * TAU) * rad, math.sin(WAY + (k + 0.5) / COLS * TAU) * rad, z])
    base_ = K.lathe([(0.50, -0.1), (0.52, 0.06), (0.42, 0.11), (0.49, 0.21), (0.44, 0.30), (0.34, 0.34), (0.0, 0.345)], 20, fn=lambda a, i: 1 + 0.035 * math.cos(a * 10) * (i in (3, 4)))
    zt = FZ + CH
    for k in range(COLS):
        p = at(k, CR, FZ)
        g.add(K.wear(base_[0], (1, 1, 0.4), r, 0.007, 1, 0.05, 6) + p, base_[1], None, 'marble', tint=0.8)
        s = np.linspace(0, 1, 7)
        top = at(k, CR - 0.06, zt)
        v, q, t, uq, ut = K.tube((p + UP * 0.32) * (1 - s[:, None]) + top * s[:, None], 0.29 - 0.04 * s ** 2, 16)
        g.add(v, q, t, 'timber_red', uq, ut, tint=K.tone(r, 0.06, 0.03))
    inner = 4.3
    for k in range(0, COLS, 2):          # the inner ring carries the upper roof
        p = at(k + 0.5, inner, FZ)
        g.add(K.wear(base_[0] * [0.9, 0.9, 1], (1, 1, 0.4), r, 0.007, 1, 0.05, 6) + p, base_[1], None, 'marble', tint=0.8)
        v, q, t, uq, ut = K.tube([p + UP * 0.3, p + UP * 4.5, p + UP * 9.0], [0.27, 0.25, 0.24], 14)
        g.add(v, q, t, 'timber_red', uq, ut, tint=K.tone(r, 0.06, 0.03))
        # Tie beams from the outer ring to the inner one.
        for dk in (0, 1):
            beam(at(k + dk, CR, zt - 0.35), at(k + 0.5, inner, zt - 0.1), 0.20, 0.32, 'timber_dark')
    for k in range(COLS):
        a, b = at(k, CR, zt), at(k + 1, CR, zt)
        u, o = unit(b - a), unit((a + b) * [1, 1, 0])
        z = lambda d: UP * d
        beam(a + z(-0.20), b + z(-0.20), 0.18, 0.40, 'timber_paint', over=0.28, sag=0.01)
        beam(a + z(0.08), b + z(0.08), 0.36, 0.14, 'timber_dark', over=0.30)
        beam(a + z(-1.02), b + z(-1.02), 0.11, 0.17, 'timber_red')
        for i in range(1, 10):           # lattice frieze: lines and little squares
            p = a + (b - a) * i / 10
            beam(p + z(-0.94), p + z(-0.40), 0.04, 0.04, 'timber_dark')
            if i % 3 == 0:
                beam(p + z(-0.80) - u * 0.32, p + z(-0.80) + u * 0.32, 0.035, 0.04, 'timber_dark')
        beam(a + z(-0.67) + u * 0.2, b + z(-0.67) - u * 0.2, 0.035, 0.04, 'timber_dark')
        for p, s in ((a, 1), (b, -1)):   # carved corner pieces
            beam(p + z(-1.62) + u * s * 0.24, p + z(-1.10) + u * s * 0.85, 0.07, 0.13, 'timber_dark', seg=1)
        # A low rail with a leaning back where one may sit; open to the stair and to the moon.
        if k not in (11, 5, 8):
            f0, f1 = at(k, CR, FZ), at(k + 1, CR, FZ)
            beam(f0 + z(0.48), f1 + z(0.48), 0.42, 0.07, 'timber_red')
            beam(f0 + o * 0.38 + z(0.98), f1 + o * 0.38 + z(0.98), 0.08, 0.10, 'timber_red', over=0.1)
            for i in range(1, 15):
                p = f0 + (f1 - f0) * i / 15
                beam(p + o * 0.16 + z(0.5), p + o * 0.38 + z(0.96), 0.035, 0.05, 'timber_red')
                if i % 2:
                    beam(p + z(0.02), p + z(0.45), 0.045, 0.045, 'timber_dark')
    # The drum between the two roofs: posts, lattice, a painted ring.
    d0, d1 = zt + 2.65, zt + 4.40
    for zz, w, h, mat in ((d0, 0.26, 0.22, 'timber_dark'), (d1 - 0.18, 0.20, 0.36, 'timber_paint'), (d1 + 0.07, 0.36, 0.14, 'timber_dark')):
        for k in range(24):
            a, b = [np.array([math.cos(t) * 5.6, math.sin(t) * 5.6, zz]) for t in (k / 24 * TAU, (k + 1) / 24 * TAU)]
            beam(a, b, w, h, mat, over=0.02, seg=1)
    for k in range(72):
        t = k / 72 * TAU
        p = np.array([math.cos(t) * 5.6, math.sin(t) * 5.6, 0])
        beam(p + UP * d0, p + UP * (d1 - 0.3), 0.20 if k % 6 == 0 else 0.05, 0.20 if k % 6 == 0 else 0.05, 'timber_red' if k % 6 == 0 else 'timber_dark', up=(math.cos(t), math.sin(t), 0), seg=1)
    K.put(g.mesh('summit.timber'), 'summit.timber', c, BASE, lit=True)
    g = Geo()
    a = np.linspace(0, TAU, 49)
    v = np.concatenate([np.stack([np.cos(a) * 5.42, np.sin(a) * 5.42, a * 0 + zz], 1) for zz in (d0, d1)])
    i = np.arange(48)
    f = np.stack([i, i + 1, i + 50, i + 49], 1)
    uv = np.stack([np.tile(a * 5.4, 2), np.repeat([d0, d1], 49)], 1)
    g.add(v, f, None, 'old_paper', uv[f.ravel()].reshape(-1, 4, 2), tint=0.8)
    g.add(v, f[:, ::-1], None, 'old_paper', uv[f[:, ::-1].ravel()].reshape(-1, 4, 2), tint=0.8)
    K.put(g.mesh('summit.drumpaper'), 'summit.drumpaper', c, BASE)
    # Brackets.
    me = Q.bracket(11, 2).mesh('summit.bracket')
    for ring, n, zz, s in ((CR - 0.02, 36, zt + 0.15, 1.0), (5.6, 28, d1 + 0.14, 0.86)):
        for k in range(n):
            t = WAY + (k + (0.5 if n == 36 else 0)) / n * TAU + (TAU / COLS / 2 if n == 36 else 0) - (0.5 / 36 * TAU if n == 36 else 0)
            K.put(me, 'summit.bracket', c, BASE @ T(math.cos(t) * ring, math.sin(t) * ring, zz) @ R('Z', math.degrees(t) - 90 + r.normal(0, 0.8)) @ S(s), K.tone(r, 0.12, 0.05))
    # Two round roofs, pale old tiles that take the moonlight.
    pale = np.array([1.62, 1.68, 1.72])
    low = A.round_roof(c, 'summit.low', BASE, 10.4, 5.75, zt + 0.42, 2.35, 168, 2, curve=0.42, tint=pale)
    A.round_rafters(c, 'summit.low', BASE, low, 10.4, 6.6, 96, r)
    up_ = A.round_roof(c, 'summit.up', BASE, 8.5, 0.55, d1 + 0.40, 4.45, 138, 3, curve=0.55, tint=pale)
    A.round_rafters(c, 'summit.up', BASE, up_, 8.5, 5.2, 78, r)
    g = Geo()
    v, q, _, _, _ = K.lathe([(6.15, low(5.95) - 0.05), (6.15, low(5.95) + 0.28), (5.98, low(5.95) + 0.36), (5.9, low(5.95) + 0.55), (5.72, low(5.95) + 0.62), (5.5, low(5.95) + 0.62)], 60)
    g.add(K.wear(v, (12, 12, 1), r, 0.015, 0, 0.05, 1.2), q, None, 'tile_grey', tint=1.35)
    # The finial of gilt bronze: lotus, drum, a pearl.
    z0 = float(up_(0.6))
    v, q, _, _, _ = K.lathe([(1.0, -0.42), (0.96, -0.05), (0.72, 0.06), (0.92, 0.20), (0.86, 0.34), (0.50, 0.44), (0.42, 0.56), (0.62, 0.74), (0.66, 0.92), (0.55, 1.10), (0.30, 1.20), (0.26, 1.28), (0.44, 1.44), (0.47, 1.62), (0.36, 1.82), (0.16, 1.90), (0.05, 2.0), (0.0, 2.12)], 28, fn=lambda a, i: 1 + 0.09 * abs(math.cos(a * 7)) * (i in (3, 4)))
    g.add(K.wear(v, (2, 2, 2.4), r, 0.01, 1, 0.05, 3) + [0, 0, z0], q, None, 'gilt', tint=0.95)
    K.put(g.mesh('summit.crown'), 'summit.crown', c, BASE, lit=True)
    print('roof top', z0 + 2.12 + 320)
    # 望月台, on the drum, towards where the flight comes to rest.
    see = math.radians(205)
    import arena_sign
    b = arena_sign.sign('望月台', 4.6, 1.62, 1.26, 4)
    m = BASE @ T(math.cos(see) * 6.55, math.sin(see) * 6.55, d0 + 0.95) @ R('Z', math.degrees(see) + 90) @ R('X', 12)
    K.put(b.mesh('summit.sign'), 'summit.sign', c, m, lit=True)
    # Lanterns: eight under the eave, two at the board, the lamp within.
    lan = Q.paper_lantern().mesh('summit.paper')
    for k in range(COLS):
        if k in (2, 5, 8, 11):
            continue
        p = at(k + 0.5, 8.35, zt - 0.95)
        K.put(lan, 'summit.paper', c, BASE @ T(*p) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 3)) @ S(1.35))
        lamp(p + unit(p * [1, 1, 0]) * 0.1, 8.5, 9.5, 0.3)
    for s in (-1, 1):
        t = see + s * 0.44
        p = np.array([math.cos(t) * 7.0, math.sin(t) * 7.0, d0 + 0.75])
        K.put(lan, 'summit.paper', c, BASE @ T(*p) @ S(0.9))
        lamp(p + np.array([math.cos(see), math.sin(see), 0]) * 0.7, 7, 5.5, 0.2)
    lamp([0.6, 0.6, FZ + 3.6], 17, 12.5, 0.35, 0.08)
    lamp([0, 0, d0 + 0.8], 9, 7, 0.4)


def blinds(c):
    """Bamboo blinds 綠竹巷 between the columns: some down, some half rolled up, one hanging askew."""
    r = rng('blinds', 8)
    w = 2 * CR * math.sin(math.pi / COLS) - 0.66
    zt = FZ + CH - 1.14
    for k, down in ((0, 0.42), (1, 0.96), (3, 0.90), (4, 0.55), (6, 0.35), (7, 0.94), (9, 0.72), (10, 0.98)):
        g = Geo()
        full = 3.35
        h = full * down
        n = int(h / 0.052)
        drop = 12.0
        zz = np.linspace(0, -h, 2 * n + 1)
        ridge = np.where(np.arange(2 * n + 1) % 2 == 0, 0.0, 0.014)
        x = np.linspace(-w / 2, w / 2, 7)
        bow = 0.05 * np.sin(np.linspace(0, math.pi, 7))
        s = -zz / full
        Y = ridge[:, None] + bow[None] * s[:, None] + 0.03 * np.sin(s * 5 + k)[:, None]
        v = np.stack([np.repeat(x[None], 2 * n + 1, 0), Y, np.repeat(zz[:, None], 7, 1)], -1).reshape(-1, 3)
        i = np.arange(len(v)).reshape(2 * n + 1, 7)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        uv = np.stack([np.repeat(zz, 7), np.tile(x, 2 * n + 1)], 1)
        shade = 0.8 + 0.35 * noise(np.stack([np.repeat(np.floor(np.arange(2 * n + 1) / 2), 7) * 3.7, np.tile(x, 2 * n + 1) * 0.5, v[:, 0] * 0 + k], 1), 5)
        g.add(v + [0, 0, drop], q, None, 'bamboo', uv[q.ravel()].reshape(-1, 4, 2), tint=shade[:, None] * [1, 1.02, 0.85], soak=np.repeat(s, 7) * 0.12)
        g.add(v + [0, 0.012, drop], q[:, ::-1], None, 'bamboo', uv[q[:, ::-1].ravel()].reshape(-1, 4, 2), tint=shade[:, None] * [1, 1.02, 0.85], soak=np.repeat(s, 7) * 0.12)
        rad = 0.05 + 0.13 * math.sqrt(1.02 - down)
        v, q, t, uq, ut = K.tube([[-w / 2 - 0.05, 0.02, -h - rad], [0, 0.02, -h - rad - 0.01], [w / 2 + 0.05, 0.02, -h - rad]], rad, 12)
        g.add(v + [0, 0, drop], q, t, 'bamboo', uq, ut, tint=0.85, soak=0.12 * s[-1])
        for xx in (-w * 0.32, w * 0.32):
            v, q, t, uq, ut = K.tube([[xx, -0.03, 0], [xx, -0.05, -h * 0.5], [xx, -0.06, -h - 2 * rad], [xx + 0.05, -0.05, -h - 2 * rad - 0.5]], 0.012, 4)
            g.add(v + [0, 0, drop], q, t, 'cloth_red', uq, ut, soak=0.12)
        t = WAY + (k + 1.0) / COLS * TAU
        m = BASE @ T(math.cos(t) * CR * math.cos(math.pi / COLS), math.sin(t) * CR * math.cos(math.pi / COLS), zt) @ R('Z', math.degrees(t) + 90) @ (R('Y', 2.6) if k == 4 else np.eye(4)) @ T(0, 0, -drop)
        K.put(g.mesh(f'summit.blind{k}'), 'summit.blind', c, m)


def inside(c):
    """Qin on its low table with the lamp and an open book, the stone table with four stools, wine."""
    r = rng('inside', 9)
    g = Geo()

    def put(vqt, m, mat, tint=1.0):
        v, q, t, uq, ut = vqt
        g.add(move(v, m), q, t, mat, uq, ut, tint=tint)
    # The stone table in the middle and its stools.
    a = T(1.9, 1.5, FZ)
    v, q, _, _, _ = K.lathe([(0.42, 0), (0.46, 0.08), (0.30, 0.18), (0.24, 0.40), (0.34, 0.62), (0.92, 0.70), (0.95, 0.75), (0.93, 0.82), (0.0, 0.825)], 28)
    g.add(move(K.wear(v, (1.8, 1.8, 0.8), r, 0.006, 2, 0.05, 4), a), q, None, 'marble', tint=0.8)
    for k in range(4):
        t = k * math.pi / 2 + 0.5
        v, q, _, _, _ = K.lathe([(0.20, 0), (0.25, 0.09), (0.28, 0.24), (0.25, 0.38), (0.20, 0.46), (0.0, 0.465)], 16)
        g.add(move(K.wear(v, (0.5, 0.5, 0.5), r, 0.005, 1, 0.04, 6), a @ T(math.cos(t) * 1.45, math.sin(t) * 1.45, 0)), q, None, 'marble', tint=0.75)
    for x, y in ((0.2, 0.1), (-0.15, 0.32), (-0.1, -0.35)):
        v, q, _, _, _ = K.lathe([(0.028, 0), (0.05, 0.03), (0.055, 0.055), (0.047, 0.05), (0.0, 0.015)], 12)
        g.add(move(v, a @ T(x, y, 0.825)), q, None, 'jade')
    v, q, _, _, _ = K.lathe([(0.07, 0), (0.12, 0.08), (0.11, 0.18), (0.045, 0.26), (0.04, 0.33), (0.055, 0.35), (0.0, 0.35)], 14)
    g.add(move(v, a @ T(0.35, 0.3, 0.825)), q, None, 'jade')
    # The qin, on a low table that faces the moon.
    b = T(-2.0, -1.2, FZ) @ R('Z', 205 + 90)
    put(K.timber((-0.95, 0, 0.62), (0.95, 0, 0.62), 0.52, 0.07, r), b, 'timber_dark')
    for x in (-0.8, 0.8):
        put(K.timber((x, 0, 0.0), (x, 0, 0.6), 0.44, 0.07, r, up=(1, 0, 0)), b, 'timber_dark')
    n = 20
    s = np.linspace(0, 1, n)
    wide = 0.105 - 0.022 * s - 0.02 * np.exp(-((s - 0.30) / 0.05) ** 2) - 0.018 * np.exp(-((s - 0.80) / 0.05) ** 2)
    sec = np.array([(-1, -0.03), (1, -0.03), (1, 0.0), (0.6, 0.022), (0, 0.03), (-0.6, 0.022), (-1, 0.0)])
    v = np.stack([np.repeat(((s - 0.5) * 1.3)[:, None], 7, 1), sec[None, :, 0] * wide[:, None], np.repeat(sec[None, :, 1], n, 0) + 0.735], -1).reshape(-1, 3)
    i = np.arange(n * 7).reshape(n, 7)
    j = np.roll(i, -1, 1)
    q = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4)
    g.add(move(v, b), q[:, ::-1], None, 'lacquer_black', tint=1.2)
    for k in range(7):
        put(K.bar([-0.60, -0.055 + k * 0.018, 0.772], [0.62, -0.045 + k * 0.015, 0.772], 0.004, 0.004), b, 'cloth_white')
    # The lamp: a bronze dish on a stem, and its flame.
    d = b @ T(-0.78, 0.12, 0.655)
    v, q, _, _, _ = K.lathe([(0.10, 0), (0.09, 0.02), (0.02, 0.05), (0.018, 0.30), (0.09, 0.33), (0.10, 0.36), (0.08, 0.355), (0.0, 0.34)], 14)
    g.add(move(v, d), q, None, 'bronze')
    v, q, _, _, _ = K.lathe([(0.0, 0.35), (0.022, 0.37), (0.018, 0.41), (0.0, 0.47)], 8)
    g.add(move(v, d), q, None, 'ember')
    lamp((d @ [0, 0, 0.45, 1])[:3], 2.6, 6, 0.1, 0.16)
    # A mat to sit on.
    v, q, _, _, _ = K.lathe([(0.36, 0), (0.40, 0.06), (0.36, 0.12), (0.0, 0.10)], 18)
    g.add(move(v, b @ T(0.1, -0.85, 0)), q, None, 'cloth_red')
    K.put(g.mesh('summit.inside'), 'summit.inside', c, BASE)


# ---------------------------------------------------------------- the arch
def ring_stone(seed, rad, length, thick, deep, mat, cell=0.12, edge=0.022, chip=0.10, rough=0.007, tint=1.0, more=None):
    """A stone of a ring, cut to the round: its middle at the angle 0, `length` long on the outside at radius `rad`, `deep`
    inwards, `thick` along y. Every line along the ring is a true arc. more(g, seed) lays carving on it."""
    v, q = K.carve((length, thick, deep), seed, cell=cell, edge=edge, chip=chip, rough=rough)
    g = Geo().add(v, q, None, mat, tint=tint, grow=np.clip(0.12 + 0.55 * K.fbm(v * 1.6 + seed, 3, 3), 0, 1))
    if more:
        more(g, seed)
    out = Geo()
    out.merge(g, lambda v: np.stack([np.cos(v[:, 0] / rad) * (rad - deep / 2 + v[:, 2]), v[:, 1], np.sin(v[:, 0] / rad) * (rad - deep / 2 + v[:, 2])], 1))
    out.q, out.uq = [x[:, ::-1] for x in out.q], [x[:, ::-1] for x in out.uq]      # laid round the ring they face the other way
    out.r, out.ur = [x[:, ::-1] for x in out.r], [x[:, ::-1] for x in out.ur]
    return out


def open_faces():
    """The stones that are set again and again round the ring stand in the light on their outer sides, whatever lay
    against them in the few places where their shade was measured."""
    import bpy
    for me in bpy.data.meshes:
        kind = next((k for k in ('kerb', 'sunk', 'band') if me.name.startswith(f'summit.arch{k}')), None)
        if not kind:
            continue
        v = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', v)
        v = v.reshape(-1, 3)
        out = np.hypot(v[:, 0], v[:, 2])
        show = {'kerb': np.maximum(smooth(0.18, 0.25, -v[:, 1]), smooth(-0.06, -0.01, out - out.max())), 'sunk': smooth(-0.12, -0.05, out - out.max()), 'band': smooth(0.71, 0.775, np.abs(v[:, 1]))}[kind]
        at = me.color_attributes['masks']
        k = np.empty(len(at.data) * 4, np.float32)
        at.data.foreach_get('color', k)
        k[0::4] = np.maximum(k[0::4], show * {'kerb': 0.92, 'sunk': 0.74, 'band': 0.82}[kind])
        at.data.foreach_set('color', k)


def running_cloud(face, deep, length, both=True, lay=1.0):
    """Carving for ring_stone: a cloud scroll that runs on from stone to stone, half worn away. face: how far out it lies."""
    def curl(c, r0, turns, a0, hand, n):
        t = np.linspace(0, 1, n)
        a = a0 + hand * turns * TAU * t
        rr = r0 * (1 - 0.86 * t ** 0.8)
        return np.stack([c[0] + np.cos(a) * rr, c[1] + np.sin(a) * rr], 1)

    def add(g, seed):
        r = np.random.default_rng(seed)
        k = deep / 0.65
        for side in ((-1, 1) if both else (-1,)):
            h = side
            big = curl((-0.10 * length * h, -0.02 * k), 0.215 * k, 1.55, math.radians(200 if h > 0 else -20), -h, 34)
            small = curl((0.27 * length * h, 0.07 * k), 0.125 * k, 1.25, math.radians(-120 if h > 0 else -60), h, 22)
            wave = np.stack([np.linspace(-0.5, 0.5, 18) * length, -0.245 * k + 0.05 * k * np.sin(np.linspace(-0.5, 0.5, 18) * TAU)], 1)
            stem = np.stack([np.linspace(-0.5, -0.10 - 0.18, 8) * length * h, np.linspace(-0.20, 0.0, 8) * k], 1)
            for line, w in ((big, 0.034), (small, 0.026), (wave, 0.024), (stem, 0.026)):
                n = len(line)
                p = np.stack([line[:, 0], np.full(n, side * face), line[:, 1]], 1)
                worn = 0.5 + 0.6 * smooth(-0.35, 0.35, noise(p * 2.7 + seed * 1.7, 9)) - 0.55 * (r.random() < 0.25)
                w_ = w * k * lay * np.clip(np.sin(np.linspace(0.16, 0.92, n) * math.pi) * 1.25, 0.3, 1)
                p[:, 1] -= side * w_ * (1 - np.clip(worn, 0, 1)) * 0.8
                v, q, t, _, _ = K.tube(p, w_, 6)
                g.add(v, q, t, 'marble', tint=1.12, grow=0.05)
    return add


def moon_ring(c, p, q, inner, outer, m, tint=0.92):
    """The standing crescent, laid of separate stones: outside three rows of long kerbs, the middle one sunk and carved;
    then a sunk band with running clouds on both faces; then the broad field in wedge stones that break joint; along the
    inside a thin lip. Circle `outer` round p, circle `inner` round q; the horns end where they meet. Returns the parts."""
    r = rng('moon-ring', 5)
    p, q = np.asarray(p, float), np.asarray(q, float)

    def wide(a):
        d = np.stack([np.cos(a), np.sin(a)], -1)
        w = p - q
        b = d @ w
        k = b * b - (w @ w - inner * inner)
        return outer - np.where(k > 0, -b + np.sqrt(np.maximum(k, 0)), 0.0)
    ang = np.linspace(0, TAU, 2881)[:-1]
    ok = wide(ang) > 0.30
    s = int(np.argmax(wide(ang)))
    i0 = i1 = s
    while ok[(i0 - 1) % 2880]:
        i0 -= 1
    while ok[(i1 + 1) % 2880]:
        i1 += 1
    a0, a1 = i0 / 2880 * TAU, i1 / 2880 * TAU
    KERB, BAND, LIP = 0.50, 0.68, 0.30
    n = 46
    step = TAU / n
    # Sunk in the ground: from d metres inside the outer edge outwards all of it lies under the paving.
    under = lambda a, b, d: p[1] + max(math.sin(a), math.sin(b)) * (outer - d) < -0.12 and math.sin((a + b) / 2) < 0
    # Between t0 and t1 there is room for the kerbs, between b0 and b1 for the carved band too.
    grid = np.arange(math.ceil(a0 / step), math.floor(a1 / step) + 1) * step
    t0, t1 = (lambda x: (x[0], x[-1]))(grid[wide(grid) > 1.0])
    b0, b1 = (lambda x: (x[0], x[-1]))(grid[wide(grid) > 1.4])
    parts = []
    here = lambda a: m @ T(p[0], 0, p[1]) @ R('Y', -math.degrees(a))
    old = lambda: K.tone(r, 0.10, 0.035) * tint
    # The parts that keep their depth all round are a few stones, set again and again.
    arc = step * outer - 0.014
    kerb = [ring_stone(60 + k, outer, arc, 0.52, KERB, 'marble', chip=0.15 if k % 3 == 0 else 0.09).mesh(f'summit.archkerb{k}') for k in range(5)]
    sunk = [ring_stone(80 + k, outer - 0.075, arc, 0.86, KERB, 'marble', chip=0.05, more=lambda g, sd: g.merge(rim_curl(sd, KERB, arc))).mesh(f'summit.archsunk{k}') for k in range(3)]
    band = [ring_stone(90 + k, outer - KERB - 0.01, step * (outer - KERB) - 0.014, 1.58, BAND, 'marble', cell=0.16, chip=0.07, tint=0.96, more=running_cloud(0.785, BAND, step * (outer - KERB))).mesh(f'summit.archband{k}') for k in range(5)]
    slip = lambda: T(r.normal(0, 0.005), 0, r.normal(0, 0.005)) @ R('Y', r.normal(0, 0.10)) @ R('Z', r.normal(0, 0.12))
    # From the top of the ring down: what is baked into a shared stone is measured where it stands first.
    rows = [(y, off, kinds, KERB, a + step / 2 + off, t0, t1) for a in grid for y, off, kinds in ((-0.67, 0.0, kerb), (0.0, 0.5 * step, sunk), (0.67, 0.22 * step, kerb))]
    rows += [(0.0, 0.0, band, KERB + BAND, a + 0.9 * step, b0, b1) for a in grid]
    for y, off, kinds, deep, a, lo, hi in sorted(rows, key=lambda x: -math.sin(x[4])):
        if a - step / 2 > lo - 1e-6 and a + step / 2 < hi + 1e-6 and not under(a - step / 2, a + step / 2, deep):
            parts.append(K.put(kinds[int(r.integers(len(kinds)))], 'summit.archband' if kinds is band else 'summit.archkerb', c, here(a) @ T(0, y, 0) @ (R('X', 180) if y > 0.5 else np.eye(4)) @ slip(), old() * (0.97 if kinds is band else 1)))

    # The rest changes its depth along the ring and is cut stone by stone.
    g = Geo()

    def wedge(a, b, fo, fi, thick, seed, cell=0.24, edge=0.026, chip=0.13, rough=0.010, shade=1.0, y=0.0):
        """From angle a to b between two depths, given as functions of the angle."""
        mid = (a + b) / 2
        do, di = fo(np.array([mid]))[0], fi(np.array([mid]))[0]
        if di - do < 0.14 or b - a < 0.012 or under(a, b, di):
            return
        size = ((b - a) * (outer - do) - 0.013, thick, di - do - 0.012)
        v, qd = K.carve(size, seed, cell=cell, edge=edge, chip=chip, rough=0.001)
        aa = mid + v[:, 0] / (outer - do)
        o, i = fo(aa), fi(aa)
        rr = outer - (o + i) / 2 + v[:, 2] * (i - o - 0.012) / size[2]
        w = np.stack([p[0] + np.cos(aa) * rr, v[:, 1] + y + r.normal(0, 0.008), p[1] + np.sin(aa) * rr], 1)
        rim = np.abs(v[:, 2]) > size[2] / 2 - 0.10            # what shows against the sky stays a clean arc
        w = w + K.vnoise(w * 1.9 + seed, seed, 2) * np.where(rim, 0.004, rough)[:, None]
        g.add(w, qd[:, ::-1], None, 'marble', tint=old() * shade, grow=np.clip(0.18 + 0.6 * K.fbm(w * 0.9, seed + 3, 3), 0, 1))
    solid = lambda a: wide(a)
    flat = lambda d: (lambda a: np.full(len(a), d))
    lip = lambda a: solid(a) - LIP

    def cut(a, b, lo=0.75, hi=1.2):
        """Stones of uneven length from angle a to b."""
        k = max(1, int(round((b - a) / step)))
        w = r.uniform(lo, hi, k)
        e = np.concatenate([[a], a + (b - a) * np.cumsum(w) / w.sum()])
        return list(zip(e[:-1], e[1:]))
    # Horns: too thin for rows, so whole stones of the full depth.
    for k, (a, b) in enumerate(cut(a0, t0) + cut(t1, a1)):
        wedge(a, b, flat(0.0), solid, 1.80, 200 + k, cell=0.18)
    # Behind the kerbs, where there is no room for the carved band yet.
    for k, (a, b) in enumerate(cut(t0, b0) + cut(b1, t1)):
        wedge(a, b, flat(KERB), solid, 1.60, 300 + k, cell=0.2)
    # Short stones where a row that breaks joint begins and ends.
    for k, (lo, hi, off, y, thick, o, i) in enumerate(((t0, t1, 0.5, 0.0, 0.86, 0.07, KERB), (t0, t1, 0.22, 0.67, 0.52, 0.0, KERB), (b0, b1, 0.4, 0.0, 1.58, KERB, KERB + BAND))):
        wedge(lo, lo + off * step, flat(o), flat(i), thick, 340 + k, cell=0.14, y=y)
        wedge(hi - (1 - off) * step, hi, flat(o), flat(i), thick, 350 + k, cell=0.14, y=y)
    for k, (a, b) in enumerate(cut(b0, b1, 0.72, 1.12)):
        w = float(np.min(wide(np.linspace(a, b, 5))))
        top = KERB + BAND
        if w - LIP - top < 0.16:
            wedge(a, b, flat(top), solid, 1.60, 400 + k)
            continue
        wedge(a, b, lip, solid, 1.74, 700 + k, cell=0.17, chip=0.08, shade=1.05)
        f = 0.5 + r.uniform(-0.09, 0.09)
        part = lambda a, f=f: top + (lip(a) - top) * f
        half = a + (b - a) * r.uniform(0.35, 0.65)
        if w - LIP - top < 1.5:
            wedge(a, b, flat(top), lip, 1.60, 500 + k)
        else:
            wedge(a, b, flat(top), part, 1.60, 500 + k)
            if r.random() < 0.55:
                wedge(a, half, part, lip, 1.60, 600 + k)
                wedge(half, b, part, lip, 1.60, 650 + k)
            else:
                wedge(a, b, part, lip, 1.60, 600 + k)
    # What one sees in the joints: dark mortar a hand deep.
    t = np.linspace(a0 + 0.01, a1 - 0.01, 150)
    o, i = outer - 0.13, outer - np.maximum(wide(t) - 0.07, 0.16)
    v = np.concatenate([np.stack([p[0] + np.cos(t) * rr, np.full(len(t), y), p[1] + np.sin(t) * rr], 1) for rr, y in ((o, -0.70), (o, 0.70), (i, 0.70), (i, -0.70))])
    ix = np.arange(len(v)).reshape(4, len(t))
    jx = np.roll(ix, -1, 0)
    g.add(v, np.stack([ix[:, :-1], jx[:, :-1], jx[:, 1:], ix[:, 1:]], -1).reshape(-1, 4), None, 'soil', tint=0.45)
    return parts, g


def rim_curl(seed, deep, length):
    """Two small facing curls and a stud on the outer side of a sunk kerb."""
    g = Geo()
    r = np.random.default_rng(seed)
    v, q, _, _, _ = K.lathe([(0.115, -0.02), (0.11, 0.022), (0.075, 0.04), (0.055, 0.03), (0.0, 0.045)], 14)
    g.add(move(v, T(0, 0, deep / 2)), q, None, 'marble', tint=1.1)
    for s in (-1, 1):
        t = np.linspace(0, 1, 26)
        a = math.radians(-90) + s * 1.35 * TAU * t
        rr = 0.21 * (1 - 0.84 * t ** 0.85)
        c = np.array([s * 0.30 * length, 0.02])
        line = np.stack([c[0] + np.cos(a) * rr * s * -1, c[1] + np.sin(a) * rr], 1)
        w = 0.026 * np.clip(np.sin(np.linspace(0.15, 0.9, 26) * math.pi) * 1.3, 0.35, 1)
        z = deep / 2 - w * (0.2 + 0.5 * (noise(np.stack([line[:, 0], line[:, 1], line[:, 0] * 0], 1) * 3 + seed, 4) > 0.1))
        v, q, tr, _, _ = K.tube(np.stack([line[:, 0], line[:, 1], z], 1), w, 6)
        g.add(v, q, tr, 'marble', tint=1.1)
    return g


def arch(c, bank, meta):
    """A crescent of marble one walks through: thick on the left, its horns open to the upper right."""
    lean = math.radians(35)
    n = np.array([math.cos(lean), math.sin(lean)])
    outer, inner = 11.0, 8.55
    # Low enough that its inner edge lies level with the paving where one walks through.
    p = np.array([0.0, 7.28])
    q = p + n * 2.25
    m = BASE @ T(0, -34.2, 0) @ R('Z', 0)
    parts, g = moon_ring(c, p, q, inner, outer, m)
    # 望月台 down the thick limb, cut deep and gilded, where those who climb the stair see it first.
    for ch, deg in zip('望月台', (166, 180, 194)):
        t = math.radians(deg)
        d = np.array([math.cos(t), math.sin(t)])
        # Middle of the limb on this ray.
        w = p - q
        near = -(d @ w) + math.sqrt((d @ w) ** 2 - (w @ w - inner * inner))
        o = p + d * (near + outer) / 2
        v, tr = K.glyph(ch, 1.62, 0.10, 0.0, BRUSH, 2)
        g.add(v + [o[0], -0.88, o[1]], None, tr, 'gold_leaf', tint=1.7)
    ob = K.put(g.mesh('summit.arch'), 'summit.arch', c, m, lit=True)
    r = rng('arch', 4)
    bank.shade = 1.0
    # Blocks that hold its foot, and a threshold worn hollow.
    for s, w in ((-1, 3.3), (1, 2.2)):
        x = s * (6.6 if s < 0 else 7.6)
        for k in range(3):
            v, qd = K.carve((w - k * 0.7, 2.9 - k * 0.42, 0.62), 40 + k + 5 * s, cell=0.32, edge=0.06, chip=0.16, rough=0.02)
            K.put(Geo().add(v, qd, None, 'marble', tint=0.85).mesh(f'summit.foot{k}{s}'), 'summit.foot', c, m @ T(x + s * 0.2, 0, 0.18 + k * 0.52) @ R('Z', r.normal(0, 1.5)), K.tone(r, 0.06, 0.02))
    lo, hi = A.bounds([ob, *parts])
    a_, b_ = page(np.append(lo[:2], 319.9)), page(hi)
    meta['summit-arch'] = {'center': [round((a_[k] + b_[k]) / 2, 2) for k in range(3)], 'size': [round(abs(a_[k] - b_[k]), 2) for k in range(3)]}
    # Fire bowls at its foot, that light it from below.
    for x in (-10.6, 11.2):
        gg = Geo()
        v, qd, _, _, _ = K.lathe([(0.34, 0), (0.30, 0.12), (0.13, 0.28), (0.12, 0.62), (0.30, 0.80), (0.52, 0.98), (0.55, 1.08), (0.47, 1.06), (0.0, 0.92)], 20)
        gg.add(K.wear(v, (1, 1, 1), r, 0.01, 1, 0.05, 4), qd, None, 'bronze', tint=0.8)
        for k in range(7):
            v, qd = K.carve((0.22, 0.16, 0.14), 80 + k, cell=0.1, edge=0.03, chip=0.03, rough=0.01)
            gg.add(move(v, T(r.normal(0, 0.16), r.normal(0, 0.16), 1.06 + r.uniform(0, 0.08)) @ R('Z', r.uniform(0, 360))), qd, None, 'ember' if k % 2 else 'basalt')
        K.put(gg.mesh(f'summit.bowl{int(x)}'), 'summit.bowl', c, BASE @ T(x, -36.3 if x < 0 else -35.6, 0))
        lamp([x, -36.6 if x < 0 else -36.0, 1.7], 13, 13, 0.3, 0.14)


# ---------------------------------------------------------------- the condor
def condor(c, meta):
    """神鵰: taller than a man, ugly, enormous, both wings raised, looking up at the moon. Faces +x here."""
    r = rng('condor', 7)
    g = Geo()
    dark, mid_ = 'timber_dark', 'bark_old'

    def body(pts, rad, sides=14, sq=(1, 1), mat=dark, tint=0.75, rough=0.03):
        p = np.array(pts, float)
        u = np.linspace(0, 1, len(p))
        s = np.linspace(0, 1, max(8, len(p) * 3))
        path = np.stack([np.interp(s, u, p[:, k]) for k in range(3)], 1)
        for _ in range(3):
            path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
        v, q, t, uq, ut = K.tube(path, np.interp(s, u, rad), sides, squash=sq)
        g.add(v + K.vnoise(v * 5, 3) * rough, q, t, mat, uq, ut, tint=tint)

    def feather(root, tip, width, up, mat=dark, tint=0.7, bow=0.06):
        root, tip = np.asarray(root, float), np.asarray(tip, float)
        d = tip - root
        ln = np.linalg.norm(d)
        x = d / ln
        y = unit(np.cross(up, x))
        n = np.cross(x, y)
        s = np.array([0, 0.2, 0.55, 0.85, 1.0])
        w = np.array([0.35, 0.9, 1.0, 0.75, 0.12]) * width / 2
        cen = root + x * (s * ln)[:, None] + n * (bow * ln * np.sin(s * 2.2))[:, None]
        v = np.concatenate([cen - y * w[:, None] - n * 0.012, cen + n * 0.02, cen + y * w[:, None] - n * 0.012])
        i = np.arange(15).reshape(3, 5)
        q = np.concatenate([np.stack([i[k, :-1], i[k, 1:], i[k + 1, 1:], i[k + 1, :-1]], 1) for k in (0, 1)])
        nn = np.cross(v[q[0, 2]] - v[q[0, 0]], v[q[0, 3]] - v[q[0, 1]])
        q = q if nn @ n > 0 else q[:, ::-1]
        uv = np.stack([np.repeat([0, width / 2, width], 5), np.tile(s * ln, 3)], 1)
        for f, o in ((q, 0), (q[:, ::-1], -0.012)):
            g.add(v + n * o, f, None, mat, uv[f.ravel()].reshape(-1, 4, 2), tint=tint * (1 + r.normal(0, 0.14)))
    # Trunk leans forward and up, breast out.
    body([[-0.62, 0, 0.80], [-0.35, 0, 0.98], [0.0, 0, 1.18], [0.26, 0, 1.42], [0.36, 0, 1.66]], [0.16, 0.36, 0.46, 0.40, 0.24], 18, (0.86, 1.05))
    # Neck with a ruff, then the bare head with its red lump and the heavy hooked beak, lifted towards the moon.
    body([[0.30, 0, 1.55], [0.42, 0, 1.80], [0.44, 0, 2.02], [0.52, 0, 2.18]], [0.26, 0.17, 0.12, 0.13], 14)
    body([[0.42, 0, 2.14], [0.55, 0, 2.24], [0.68, 0, 2.27]], [0.12, 0.155, 0.10], 12, (0.8, 1), 'cloth_dark', 0.8, 0.01)
    body([[0.64, 0, 2.27], [0.80, 0, 2.29], [0.93, 0, 2.24], [0.965, 0, 2.12], [0.94, 0, 2.05]], [0.085, 0.075, 0.055, 0.03, 0.006], 10, (0.7, 1), 'gold_leaf', 0.75, 0.004)
    body([[0.62, 0, 2.19], [0.78, 0, 2.19], [0.88, 0, 2.17]], [0.05, 0.035, 0.01], 8, (0.8, 0.7), 'gold_leaf', 0.6, 0.004)
    body([[0.46, 0, 2.33], [0.52, 0, 2.42], [0.62, 0, 2.40]], [0.05, 0.075, 0.03], 9, (0.8, 1), 'cloth_red', 1.2, 0.012)
    for s in (-1, 1):
        v, q, _, _, _ = K.lathe([(0.0, 0), (0.026, 0.008), (0.0, 0.03)], 8)
        g.add(move(v, T(0.60, s * 0.105, 2.285) @ R('X', -90 * s)), q, None, 'gold_leaf', tint=1.6)
        # Thighs, scaled shanks, toes with claws.
        body([[-0.05, s * 0.20, 0.95], [0.02, s * 0.24, 0.66], [-0.04, s * 0.24, 0.46]], [0.22, 0.17, 0.09], 10)
        body([[-0.04, s * 0.24, 0.50], [0.03, s * 0.25, 0.26], [0.02, s * 0.25, 0.08]], [0.062, 0.05, 0.06], 8, mat='gold_leaf', tint=0.5, rough=0.008)
        for a, l in ((0, 0.30), (0.7, 0.26), (-0.7, 0.26), (math.pi, 0.18)):
            d = np.array([math.cos(a), math.sin(a), 0])
            o = np.array([0.02, s * 0.25, 0.06])
            body([o, o + d * l * 0.6 + UP * 0.03, o + d * l - UP * 0.05], [0.045, 0.038, 0.008], 7, mat='gold_leaf', tint=0.5, rough=0.006)
    # Ruff and breast feathers.
    for k in range(34):
        a = r.uniform(-math.pi, math.pi)
        z = r.uniform(1.62, 1.92)
        c_ = np.array([0.36 + (z - 1.6) * 0.25, 0, z])
        d = np.array([math.cos(a) * 0.9, math.sin(a), 0])
        feather(c_ + d * 0.15, c_ + d * 0.32 - UP * 0.22, 0.12, d + UP * 0.5, dark, 0.95)
    for k in range(60):
        a, t = r.normal(0, 0.95), r.random()
        z = 1.60 - 0.62 * t
        c_ = np.array([0.30 - 0.30 * t, 0, z])
        d = np.array([math.cos(a), math.sin(a) * 0.92, 0])
        rad = 0.30 + 0.16 * math.sin(t * math.pi)
        feather(c_ + d * rad, c_ + d * (rad + 0.05) - UP * 0.24, 0.13, d + UP * 0.2, dark if k % 3 else mid_, 0.8)
    # Both wings raised to dry in the night wind: arm, long flight feathers with open fingers, three rows of coverts.
    for s in (-1, 1):
        sh, el, wr, ha = (np.array([x, s * y, z]) for x, y, z in ((0.16, 0.30, 1.56), (-0.12, 0.92, 1.98), (0.10, 1.58, 2.42), (0.06, 2.00, 2.66)))
        arm = np.array([sh, (sh + el) / 2 + [0, 0, 0.05], el, (el + wr) / 2 + [0.02, 0, 0.03], wr, ha])
        body(arm, [0.20, 0.17, 0.125, 0.105, 0.085, 0.03], 12, (1, 1), dark, 0.9, 0.02)
        u = np.linspace(0, 1, len(arm))
        on = lambda f: np.array([np.interp(f, u, arm[:, k]) for k in range(3)])
        front = unit(np.array([0.93, s * 0.10, 0.34]))
        def quill(o, d, ln, w, off, mat, tint, bow=0.10, narrow=False):
            """A long feather: bowed, its edge uneven, the outer third of a finger feather cut narrow."""
            d = unit(np.asarray(d, float))
            y = unit(np.cross(front, d))
            n_ = np.cross(d, y)
            n_ = n_ if n_ @ front > 0 else -n_
            t_ = np.array([0, 0.12, 0.35, 0.55, 0.72, 0.88, 1.0])
            k_ = np.array([0.30, 0.80, 1.0, 1.0, 0.62, 0.52, 0.10] if narrow else [0.35, 0.85, 1.0, 1.0, 0.95, 0.74, 0.16]) * w / 2
            k_ = k_ * (1 + r.normal(0, 0.05, 7))
            cen = o + d * (t_ * ln)[:, None] - n_ * (bow * ln * t_ ** 2 - off)[:, None]
            v_ = np.concatenate([cen - y * k_[:, None] - n_ * 0.02, cen + n_ * 0.012, cen + y * k_[:, None] - n_ * 0.02])
            i_ = np.arange(21).reshape(3, 7)
            q_ = np.concatenate([np.stack([i_[k, :-1], i_[k, 1:], i_[k + 1, 1:], i_[k + 1, :-1]], 1) for k in (0, 1)])
            nn_ = np.cross(v_[q_[2, 2]] - v_[q_[2, 0]], v_[q_[2, 3]] - v_[q_[2, 1]])
            q_ = q_ if nn_ @ n_ > 0 else q_[:, ::-1]
            uv_ = np.stack([np.repeat([0, w / 2, w], 7), np.tile(t_ * ln, 3)], 1)
            c_ = tint * (1 + r.normal(0, 0.12))
            for f_, o_ in ((q_, 0.0), (q_[:, ::-1], -0.010)):
                g.add(v_ + n_ * o_, f_, None, mat, uv_[f_.ravel()].reshape(-1, 4, 2), tint=c_)
        for k in range(17):         # the arm's flight feathers hang back and down
            f = k / 16
            o = on(0.06 + 0.74 * f)
            quill(o, [-0.42 + 0.16 * f, s * (0.10 + 0.34 * f), -0.92], 0.98 + 0.30 * f + r.normal(0, 0.05), 0.25, 0.0, dark, 0.75, 0.10)
        for k in range(10):         # the hand's: ten fingers, from hanging to pointing up and out
            f = k / 9
            a = math.radians(-58 + 104 * f ** 0.92)
            quill(on(0.80 + 0.20 * f), [-0.14 + 0.10 * f, s * math.cos(a), math.sin(a)], 1.42 + 0.34 * math.sin(f * 2.6) + r.normal(0, 0.05), 0.225, 0.004 * k, dark, 0.7, 0.13, True)
        for row, (ln, w, off, n_c, mat, tn) in enumerate(((0.62, 0.19, 0.045, 20, mid_, 0.85), (0.40, 0.15, 0.080, 20, mid_, 1.15), (0.22, 0.12, 0.115, 18, dark, 1.2))):
            for k in range(n_c):
                f = (k + 0.5 * (row % 2)) / n_c
                a = math.radians(-58 + 80 * max(0, (f - 0.8) / 0.2))
                dd = np.array([-0.20, s * (0.10 + 0.34 * f), -0.92]) if f < 0.8 else np.array([-0.05, s * math.cos(a), math.sin(a)])
                quill(on(min(0.03 + 0.95 * f, 1)), dd, ln * (1 - 0.2 * f) + r.normal(0, 0.02), w, off, mat, tn, 0.05)
    for k in range(11):   # tail
        a = (k / 10 - 0.5) * 0.9
        feather([-0.55, a * 0.25, 0.90], [-1.30 + 0.1 * abs(a), a * 0.75, 0.42 + 0.05 * abs(a)], 0.17, UP, dark if k % 3 else mid_, 0.7)
    # Its rock: a bundle of broken columns outside the terrace, on the far side from the flight. Seen from the path it
    # stands left of the pavilion or behind it, never before it.
    foot = np.array([1.0, 47.0, 10.4])
    stone = Geo()

    def pillar(x, y, rad, top, low, seed, lean=(0, 0)):
        """One column of beds, each a little out of line with the next, a joint between them, its head broken slantwise."""
        q_ = rng('perch', seed)
        n = 9
        an = np.sort((np.arange(n) + q_.uniform(-0.32, 0.32, n)) / n * TAU)
        out = rad * q_.uniform(0.84, 1.14, n)
        rows, z = [], top
        tilt = q_.uniform(-0.16, 0.16, 2)
        first = True
        while z > low:
            h = q_.uniform(0.9, 4.2) * (0.6 if first else 1 if top - z < 14 else 2.6)
            t = min(1, (top - z) / 24)
            c_ = np.array([x, y]) + q_.normal(0, 0.11, 2) + np.array(lean) * (z - top)
            k_ = (0.84 if first else 1.0) + 0.42 * t + q_.uniform(-0.07, 0.07)
            o = out * k_ * q_.uniform(0.90, 1.08, n)
            p_ = c_ + np.stack([np.cos(an), np.sin(an)], 1) * o[:, None]
            for dz, sc in ((0.0, 0.95), (0.12, 1.0), (h * 0.5, 1.03 + q_.uniform(-0.05, 0.05)), (h - 0.10, 1.02), (h - 0.03, 0.96)):
                e = c_ + (p_ - c_) * sc
                zz = np.full(n, z - dz) + ((e - c_) @ tilt if first and dz < h - 0.2 else 0)
                rows.append(np.c_[e, zz])
            z -= h
            first = False
        m_ = len(rows)
        # A point between every two corners, so the faces are not planes.
        fine = []
        for w_ in rows:
            nx = np.roll(w_, -1, 0)
            fine.append(np.stack([w_, (w_ + nx) / 2], 1).reshape(-1, 3))
        v = np.concatenate(fine)
        v = v + K.vnoise(v * 0.7 + seed, 94, 2) * 0.24 + K.vnoise(v * 2.7 + seed, 95, 2) * 0.07
        nn = 2 * n
        i = np.arange(nn * m_).reshape(m_, nn)
        j = np.roll(i, -1, 1)
        f3 = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4)
        v = np.concatenate([v, v[:nn].mean(0)[None] + [0, 0, 0.05]])
        tr = np.stack([np.arange(nn), (np.arange(nn) + 1) % nn, np.full(nn, nn * m_)], 1)
        shade = 0.92 + 0.16 * q_.random()
        stone.add(v, f3, tr, 'cliff', tint=shade)
        return v[:nn, 2].mean()
    head = pillar(0, 0, 1.55, 0.0, -64, 1, (0.012, 0.0))
    pillar(-2.0, -1.1, 1.45, -3.1, -64, 2)
    low = pillar(0.7, -2.5, 1.35, -5.6, -64, 3, (0, 0.01))
    pillar(1.9, 0.6, 1.40, -1.9, -64, 4)
    pillar(-1.1, 2.0, 1.60, -4.3, -64, 5)
    pillar(-3.2, 0.9, 1.20, -6.4, -64, 6)
    for x, y, z, k in ((0.75, -0.62, 0.05, 0.34), (-0.7, 0.75, 0.0, 0.42), (-1.9, -1.3, -3.05, 0.5), (1.9, 0.9, -1.85, 0.45)):
        q_ = rng('chip', int(k * 100))
        v, q, t = K.stone((k * 2.0, k * 1.5, k * 1.1), q_, b=0.05, inset=0.1, chips=2, deep=0.12)
        stone.add(K.move(v, T(x, y, z + k * 0.35) @ R('Z', q_.uniform(0, 90)) @ R('X', q_.uniform(-20, 20))), q, t, 'cliff')
    K.put(stone.mesh('summit.perch'), 'summit.perch', c, BASE @ T(*foot), lit=True)
    # A lantern on the lower head, so the rock and the bird above it have a warm side.
    v_ = foot + np.array([0.7, -2.6, -5.62])
    K.put(Q.lantern(9, 1.9, True).mesh('summit.perchlantern'), 'summit.perchlantern', c, BASE @ T(*v_))
    lamp(v_ + [0, -0.5, 1.5], 4.2, 12.0, 0.25)
    # Three quarters towards the visitor at the hold, its head towards the moon.
    turn = -88
    ob = K.put(g.mesh('summit.condor'), 'summit.condor', c, BASE @ T(*(foot + [0, 0, head - 0.06])) @ R('Z', turn) @ S(1.36))
    lo, hi = A.bounds([ob])
    lore = {'divine-condor': [lo, hi]}
    # 金鈴索: the white silk ribbon. It lies over the stone's edge with its golden ball, the long end is out in the wind.
    g = Geo()
    P_ = np.array([[0.2, 0.1, 0.10], [0.45, -0.5, 0.10], [0.7, -1.05, 0.12], [0.86, -1.42, 0.02], [0.92, -1.60, -0.30], [0.93, -1.66, -0.9], [0.90, -1.72, -1.5], [0.95, -1.74, -2.0]])
    u = np.linspace(0, 1, 26)
    P_ = np.stack([np.interp(u, np.linspace(0, 1, len(P_)), P_[:, k]) for k in range(3)], 1)
    P_[:, 0] += 0.06 * np.sin(u * 14)
    w_ = np.array([0.93, 0.36, 0]) * 0.17
    v = np.stack([P_ - w_, P_ + w_], 1).reshape(-1, 3)
    i = np.arange(52).reshape(26, 2)
    q = np.stack([i[:-1, 0], i[:-1, 1], i[1:, 1], i[1:, 0]], 1)
    uv = np.stack([np.tile([0, 0.34], 26), np.repeat(u * 4, 2)], 1)
    g.add(v, q, None, 'cloth_white', uv[q.ravel()].reshape(-1, 4, 2))
    g.add(v - [0, 0, 0.004], q[:, ::-1], None, 'cloth_white', uv[q[:, ::-1].ravel()].reshape(-1, 4, 2))
    ball = K.lathe([(0.0, -0.20), (0.12, -0.155), (0.20, 0.0), (0.12, 0.155), (0.0, 0.20)], 16)
    g.add(ball[0] + P_[-1] - [0, 0.02, 0.18], ball[1], None, 'gold_leaf', tint=1.7)
    at = foot + np.array([0, 0, head - 0.03])
    ob = K.put(g.mesh('summit.sash'), 'summit.sash', c, BASE @ T(*at))
    s_ = A.streamer_long(5, 7.2, 0.40, n=36, lift=(20, 6), wave=0.55, mat='cloth_white', drop=10.0, tint=1.1)
    o = (BASE @ np.append(at + np.array([0.2, 0.1, 0.12]), 1))[:3]
    K.put(s_.mesh('summit.ribbon'), 'summit.ribbon', c, T(*o) @ R('Z', math.degrees(math.atan2(WIND[1], WIND[0])) - 90 + 12) @ T(0, 0, -10.0))
    lo, hi = A.bounds([ob])
    lore['golden-bell-ribbon'] = [lo - 0.35, hi + 0.35]
    for k, (lo, hi) in lore.items():
        a_, b_ = page(lo), page(hi)
        meta.setdefault('_lore', {})[k] = {'center': [round((a_[j] + b_[j]) / 2, 2) for j in range(3)], 'size': [round(abs(a_[j] - b_[j]), 2) for j in range(3)]}


# ---------------------------------------------------------------- the way up
def stair(c, cr, bank, shared):
    """From the abode's west gate, 70 m up a ridge, a lantern at every turn."""
    r = rng('stair', 10)
    a = (INV @ np.append(P(145.5, 249.65, -1368.8), 1))[:3]
    b = np.array([0, -39.0, 0.0])
    f = np.array([0, 0.11, 0.20, 0.31, 0.42, 0.52, 0.63, 0.74, 0.85, 0.94, 1.0])
    off = np.array([0, 1.8, 5.2, 6.8, 2.6, -3.2, -6.0, -3.4, 1.6, 1.2, 0])
    up_ = np.array([0, 0.10, 0.18, 0.31, 0.43, 0.52, 0.64, 0.75, 0.86, 0.95, 1.0])
    pts = np.stack([a[0] + (b[0] - a[0]) * f + off, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * up_], 1)
    pts[-2:, 2] = [-3.6, 0.0]
    bank.shade = 0.95
    old = bank.c
    line = A.smooth_line(pts, 0.05)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line[:, :2], axis=0), axis=1))])
    at = lambda s: np.array([np.interp(s, d, line[:, k]) for k in range(3)])
    # Steps: 17 cm each, wide enough for two; long slabs where the slope is gentle.
    s, z, rise, n = 0.0, line[0][2], 0.17, 0
    bank.c = c
    while s < d[-1] - 0.1:
        e = s + 0.30
        while e < min(s + 1.6, d[-1]) and at(e)[2] < z + rise:
            e += 0.03
        p, q = at(s), at(min(e + 0.02, d[-1]))
        x = unit((q - p) * [1, 1, 0])
        m = BASE @ frame([*((p + q) / 2)[:2], z], x, np.cross(UP, x), UP)
        if r.random() > 0.015:
            bank.put('tread', m @ T(0.05, r.normal(0, 0.05), -0.25) @ R('X', r.normal(0, 0.8)) @ R('Z', r.normal(0, 1.2)), (e - s + 0.16, 3.0 * r.uniform(0.95, 1.05), 0.5), r, K.tone(r, 0.12, 0.04), half_turn=True)
        z = max(z + rise, at(e)[2]) if at(e)[2] > z + rise else z + min(rise, max(0, at(e)[2] - z))
        s = e
        n += 1
    # Low walls of laid stones on both sides instead of a rail, and the lanterns.
    m_ = int(d[-1] / 1.7)
    for i in range(m_):
        p, q = at(i * d[-1] / m_), at((i + 1) * d[-1] / m_)
        x = unit(q - p)
        y = unit(np.cross(UP, x))
        for k in (-1, 1):
            if r.random() < 0.05:
                continue
            o = (p + q) / 2 + y * k * 1.78 + UP * (0.18 + r.normal(0, 0.03))
            bank.put('seat', BASE @ frame(o, x, y, np.cross(x, y)) @ R('X', r.normal(0, 2)) @ R('Z', r.normal(0, 1.5)), (np.linalg.norm(q - p) - 0.03, 0.46, 0.95), r, K.tone(r, 0.12, 0.04), half_turn=True)
    k_, step = 0, 9.2
    t = 3.0
    while t < d[-1] - 2:
        p = at(t)
        x = unit((at(t + 0.2) - at(t - 0.2)) * [1, 1, 0])
        y = np.cross(UP, x) * (1 if k_ % 2 else -1)
        o = p + y * 2.25
        sc = r.uniform(0.92, 1.08)
        K.put(shared['lantern'][1], 'summit.lantern', c, BASE @ frame(o + UP * -0.1, x, np.cross(UP, x), UP) @ R('Z', r.uniform(-20, 20)) @ S(sc), K.tone(r, 0.08, 0.03))
        g_ = o + UP * 1.55 * sc - y * 0.15
        lamp(g_, 7.0, 11.0, 0.2, 0.06)
        t += step * r.uniform(0.85, 1.12)
        k_ += 1
    # The knife of rock under it, down into the cloud.
    rocks = []
    for k in range(5):
        b_ = Q.boulder(130 + k, 1.0, 1.0, res=18, rough=0.30)
        b_.mq = [np.full_like(mm, K.NAMES.index('cliff')) for mm in b_.mq]
        v = b_.v[0]
        v *= 1 / np.ptp(v, axis=0)
        v[:, 2] -= v[:, 2].max()
        v[:, 2] = np.where(v[:, 2] > -0.02, -0.02 + (v[:, 2] + 0.02) * 0.2, v[:, 2])
        k3 = 1 + 0.55 * (-v[:, 2]) ** 0.8
        v[:, :2] *= k3[:, None]
        v += K.vnoise(v * [5, 5, 14], 60 + k, 3) * [0.05, 0.05, 0.008]
        rocks.append(b_.mesh(f'summit.crag{k}'))
    t = 1.0
    while t < d[-1] + 1:
        p = at(min(t, d[-1]))
        x = unit((at(min(t + 1, d[-1])) - at(max(t - 1, 0))))
        deep = r.uniform(32, 58) * smooth(-0.15, 0.25, t / d[-1])
        w = r.uniform(7.5, 11)
        # Its head follows the slope of the stair.
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2] = x, unit(np.cross(UP, x)), UP
        m[:3, 3] = p - UP * 0.42
        K.put(rocks[int(r.integers(5))], 'summit.crag', cr, BASE @ m @ R('Z', 0 if r.random() < 0.5 else 180) @ S(w * 1.25, r.uniform(5.4, 7.2), deep) if r.random() < 2 else m, K.tone(r, 0.08, 0.03))
        # Shoulders that stand lower, to one side.
        side = r.choice([-1, 1])
        y = unit(np.cross(UP, x))
        K.put(rocks[int(r.integers(5))], 'summit.crag', cr, BASE @ T(*(p + y * side * r.uniform(5, 9) - UP * r.uniform(7, 24))) @ R('Z', r.uniform(0, 360)) @ S(r.uniform(5, 10), r.uniform(5, 9), r.uniform(22, 40)), K.tone(r, 0.08, 0.03))
        t += w * 0.62
    bank.c = old
    print('steps', n, 'lanterns', k_)


def main():
    import bpy
    K.fresh()
    os.makedirs(OUT, exist_ok=True)
    groups = {n: K.coll(n) for n in ('tiers', 'pavilion', 'arch', 'crag', 'stair')}
    # The kit's rails and lanterns, in this terrace's marble.
    K.SWAP['carved'] = 'marble'
    shared = {
        'post': {k: [Q.post(i + 10 * j + 3, k).mesh(f'summit.post.{k}{i}') for i in range(2)] for j, k in enumerate(('bud', 'drum', 'stump'))},
        'panel': {k: [Q.panel(i + 4, k).mesh(f'summit.panel.{k}{i}') for i in range(2)] for k in ('whole', 'broken', 'low')},
        'lantern': [Q.lantern(3, 2.3, False).mesh('summit.lantern0'), Q.lantern(4, 2.3, True).mesh('summit.lantern1')],
    }
    K.SWAP.clear()
    bank = K.Bank(groups['tiers'], 'summit')
    bank.base, bank.shade = BASE, 1.0
    hid = [(1, -1), (0, -1), (0, 1), (2, -1), (2, 1)]
    bank.make('face', (1.3, 0.42, 0.45), 6, 'marble', cell=0.24, edge=0.026, chip=0.10, rough=0.016, drop=hid)
    bank.make('cap', (1.3, 0.42, 0.45), 4, 'marble', cell=0.24, edge=0.03, chip=0.13, rough=0.016, drop=[(1, -1), (2, -1)])
    bank.make('tread', (0.55, 2.2, 0.5), 6, 'step', cell=0.24, edge=0.035, chip=0.12, rough=0.014, drop=[(2, -1)])
    bank.make('seat', (1.6, 0.46, 0.95), 5, 'step', cell=0.30, edge=0.05, chip=0.16, rough=0.022, drop=[(2, -1)])
    meta = {}
    tiers(groups['tiers'], bank, shared)
    bank.c = groups['pavilion']
    pavilion(groups['pavilion'], bank, shared)
    blinds(groups['pavilion'])
    inside(groups['pavilion'])
    bank.c = groups['arch']
    arch(groups['arch'], bank, meta)
    condor(groups['crag'], meta)
    if '--stair' in ARGS:       # the abode's builder made this way already (abode/ways.py); this one is kept as a spare
        stair(groups['stair'], groups['stair'], bank, shared)
    bpy.context.view_layer.update()
    pav = [o for o in groups['pavilion'].objects if o.type == 'MESH' and o.name.startswith(('summit.low', 'summit.up', 'summit.timber', 'summit.crown'))]
    lo, hi = A.bounds(pav)
    a_, b_ = page(lo), page(hi)
    meta['summit'] = {'center': [round((a_[k] + b_[k]) / 2, 2) for k in range(3)], 'size': [round(abs(a_[k] - b_[k]), 2) for k in range(3)]}
    solid = [o for g in groups.values() for o in g.objects if o.type == 'MESH']
    soft = ('summit.ribbon', 'summit.blind')
    if '--draft' not in ARGS:
        K.bake_masks([o for o in solid if not o.name.startswith(soft)], distance=2.0, samples=64, growth=0.5, drips=0.3)
        open_faces()
    print('nearest to the flight:', A.path_clearance([o for o in solid if not o.name.startswith(('summit.lane', 'summit.low', 'summit.tread', 'summit.face'))], list(range(1420, 1730, 4)), os.path.join(K.STAGE, 'in', 'terrace', 'camera.json')))
    import export_raw
    for n, g in groups.items():
        objs = [o for o in g.objects if o.type == 'MESH']
        if objs:
            export_raw.write(objs, os.path.join(OUT, f'summit-{n}'))
    json.dump(LAMPS, open(os.path.join(OUT, 'lamps.json'), 'w'))
    lore = meta.pop('_lore', {})
    json.dump({'hotspots': meta, 'lore': lore}, open(os.path.join(OUT, 'meta-patch.json'), 'w'), indent=1)
    sizes = sorted(((sum(len(p.vertices) - 2 for p in o.data.polygons), o.data.name) for o in {o.data.name: o for o in solid}.values()), reverse=True)
    print('unique', sum(s for s, _ in sizes), sizes[:16], 'lamps', len(LAMPS))


main()
