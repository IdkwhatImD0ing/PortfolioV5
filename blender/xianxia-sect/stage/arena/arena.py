"""The Sword-Discussion Arena 论剑台: the levelled head of the rock with its worn yin and yang, the Heavy Iron Sword and
its chains, forty war banners, the judges' tier, the gate, the chain bridge from the forge and the stairs on the ridge.

    box.sh run arena/arena.py [--only banners,sword,...]

Everything stands in the arena's own plan (x right, y away from the entrance, z up from its ground) until BASE.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

import arena_kit as A
import kit as K
import parts as Q
from arena_sign import sign
from arena_kit import NOTO, P, UP, WIND, base, move, page
from kit import Geo, R, S, T, TAU, along, frame, noise, rng, smooth, unit

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ONLY = ARGS[ARGS.index('--only') + 1].split(',') if '--only' in ARGS else None
BASE = base((-35, 120, -485), 45)
INV = np.linalg.inv(BASE)
OUT = os.path.join(K.STAGE, 'out', 'arena')
FLOOR = 0.12
# Local direction of the wind and of the middle of a hold picture.
WL = INV[:3, :3] @ WIND
SWORD = np.array([0.0, 40.0, 0.0])


def on(name):
    return ONLY is None or name in ONLY


# ---------------------------------------------------------------- the floor
TAI = 9.0       # radius of the yin and yang


def fish(p):
    """1 where the light fish lies, 0 for the dark one, with their eyes."""
    x, y = p
    e0, e1 = math.hypot(x, y - TAI / 2), math.hypot(x, y + TAI / 2)
    if e0 < TAI * 0.15:
        return 0
    if e1 < TAI * 0.15:
        return 1
    if e0 < TAI / 2:
        return 1
    if e1 < TAI / 2:
        return 0
    return 1 if x > 0 else 0


def floor(c):
    r = rng('floor', 3)
    g = Geo()
    a = np.linspace(0, TAU, 160, endpoint=False)
    ring = lambda rad, n=160: np.stack([np.cos(a) * rad, np.sin(a) * rad], 1)
    h = TAI / 2
    b = np.linspace(-math.pi / 2, math.pi / 2, 40)
    s_line = np.concatenate([np.stack([-np.cos(b[::-1]) * h * -1 * -1, h + np.sin(b[::-1]) * h], 1), np.stack([np.cos(b[::-1]) * h, -h + np.sin(b[::-1]) * h], 1)])
    # The light fish's head is the upper circle, so the line goes round it on the left and round the dark head on the right.
    small = lambda cy: np.stack([np.cos(a[::4]) * TAI * 0.15, cy + np.sin(a[::4]) * TAI * 0.15], 1)
    seeds = [A.outline_seeds(s_line, 0.75, 0.33, r),
             A.outline_seeds(small(h), 0.62, 0.30, r, True), A.outline_seeds(small(-h), 0.62, 0.30, r, True),
             A.outline_seeds(ring(TAI), 0.95, 0.42, r, True)]
    fixed = np.concatenate(seeds)
    pts = A.fill_seeds(fixed, lambda p: math.hypot(*p) < TAI + 0.5, (-9.6, -9.6, 9.6, 9.6), 1.0, 2.2, r)

    def look(p):
        k = K.tone(r, 0.08, 0.03)
        if math.hypot(*p) > TAI:
            return None
        return ('marble', k * 1.12) if fish(p) else ('basalt', k * 0.30)

    def outer(m):
        # Where feet seldom go the floor is still the rock itself.
        d = math.hypot(*m)
        wild = noise(np.array([[m[0] * 0.10, m[1] * 0.10, 4.0]]), 8)[0] + smooth(22, 31, d) * 0.45
        if wild > 0.46 and r.random() < 0.8:
            return 'cliff', 1.05
        return 'paving', 0.80 + 0.12 * wild
    # Feet have worn a hollow from the gate to the middle, fights the ring round it.
    top = lambda m: FLOOR - 0.05 * math.exp(-(m[0] / 1.6) ** 2) * (m[1] < 0) - 0.03 * math.exp(-((math.hypot(*m) - 16) / 5) ** 2)
    n = A.lay(g, r, pts, 3.4, look, top, gap=0.010, settle=0.007, tilt=0.003, bevel=(0.008, 0.018), thick=0.10)
    A.ring_slabs(g, r, TAI + 0.02, 12.8, top, deep=1.25, long=(1.3, 2.4), mat='step', tint=0.62, spread=0.08)
    A.ring_slabs(g, r, 12.8, 14.0, top, deep=1.2, long=(1.6, 2.6), mat='basalt', tint=0.34, spread=0.08)
    A.ring_slabs(g, r, 14.0, 30.4, top, deep=1.7, long=(1.5, 3.0), mat=outer, lost=0.006, spread=0.17, broken=0.24)
    # The band the banners stand in: rough blocks on the rock, many gone.
    A.ring_slabs(g, r, 31.7, 34.5, -0.06, deep=1.4, long=(1.2, 2.6), mat=lambda m: ('step', 0.85), thick=0.42, settle=0.05, lost=0.16, tilt=0.02, gap=0.03, skip=lambda m: m[1] < -30 and abs(m[0]) < 3.4 or abs(math.atan2(m[1], m[0])) < math.radians(48) and math.hypot(*m) > 33.4)
    v = np.concatenate([np.concatenate([ring(30.6), np.full((160, 1), FLOOR - 0.075)], 1), [[0, 0, FLOOR - 0.075]]])
    i = np.arange(160)
    g.add(v, None, np.stack([i, (i + 1) % 160, i * 0 + 160], 1), 'soil', tint=0.55)
    print('flagstones', n, g.tris())
    K.put(g.mesh('arena.floor'), 'arena.floor', c, BASE, lit=True)
    # Sword scars.
    g = Geo()
    for _ in range(70):
        d, t = 27 * math.sqrt(r.random()), r.uniform(0, TAU)
        m = np.array([math.cos(t) * d, math.sin(t) * d])
        th = r.normal(0.9, 0.7)
        ln = r.uniform(1.2, 5.5)
        e = np.array([math.cos(th), math.sin(th)]) * ln / 2
        A.scar(g, r, m - e, m + e, r.uniform(0.018, 0.05), FLOOR + 0.012)
    # The great ones, that people still talk about.
    for a_, b_, w in (((-22, -6), (9, 13), 0.20), ((-12, 22), (17, 3), 0.15), ((3, -24), (24, -2), 0.17), ((-27, 8), (-9, -17), 0.13), ((5, 28), (12, -4), 0.12)):
        A.scar(g, r, a_, b_, w, FLOOR + 0.02)
    # Cracks that run out from where the sword went in: a few broad ones one could fall into, thin ones between them.
    rubble = [K.carve((1.5, 1.05, 0.36), 300 + k, cell=0.34, edge=0.05, chip=0.30, rough=0.03) for k in range(4)]
    rubble = [Geo().add(v, q, None, 'paving', tint=0.86).mesh(f'arena.heave{k}') for k, (v, q) in enumerate(rubble)]
    for t0, w0, length in ((-1.90, 1.9, 27), (-1.38, 1.3, 19), (-2.46, 1.3, 20), (-0.86, 0.9, 13), (-2.86, 0.8, 12)):
        p, t, w, s = np.array([1.5 * math.cos(t0), 36.6]), t0, w0, 0.0
        mid, wid = [p], [w]
        while s < length:
            step = r.uniform(0.7, 1.9)
            t = t0 + (t - t0) * 0.45 + r.normal(0, 0.42)
            p = p + np.array([math.cos(t), math.sin(t)]) * step
            s += step
            mid.append(p)
            wid.append(w0 * (1 - s / (length + 2.5)) ** 0.8 * r.uniform(0.6, 1.25))
        mid, wid = np.array(mid), np.array(wid)
        e = np.gradient(mid, axis=0)
        e /= np.linalg.norm(e, axis=1, keepdims=True)
        side = np.stack([-e[:, 1], e[:, 0]], 1)
        hz = np.where(np.hypot(*mid.T) < 30.6, FLOOR + 0.022, 0.03)
        n = len(mid)
        rows = [np.column_stack([mid + side * (wid * o * 0.5)[:, None], hz + dz]) for o, dz in ((-1, 0.018), (-0.72, 0.0), (0.72, 0.0), (1, 0.018))]
        i = np.arange(4 * n).reshape(4, n)
        lum = np.repeat([0.9, 0.10, 0.10, 0.9], n)
        g.add(np.concatenate(rows), np.concatenate([np.stack([i[k, :-1], i[k, 1:], i[k + 1, 1:], i[k + 1, :-1]], 1) for k in range(3)]), None, 'basalt', tint=lum[:, None] * np.ones(3))
        # The slabs on both sides stand up, the nearer to the blade the steeper.
        for k in range(1, n - 1):
            for sd in (-1, 1):
                if r.random() < 0.35 + 0.5 * k / n:
                    continue
                near = (1 - k / n) ** 1.3
                q = mid[k] + side[k] * sd * (wid[k] * 0.5 + r.uniform(0.35, 0.75))
                size = r.uniform(0.75, 1.3) * (0.8 + 0.7 * near)
                m = T(q[0], q[1], hz[k] + 0.05 + 0.26 * near) @ R('Z', math.degrees(math.atan2(side[k, 1] * sd, side[k, 0] * sd)) + 90 + r.normal(0, 14)) @ R('X', r.uniform(6, 30) * near + 3) @ S(size, size, size * r.uniform(0.9, 1.4))
                K.put(rubble[int(r.integers(4))], 'arena.heave', c, BASE @ m, K.tone(r, 0.12, 0.04))
    for _ in range(9):
        t = -math.pi / 2 + r.normal(0, 0.62)
        p = np.array([0, 36.0]) + r.normal(0, 1.5, 2)
        w = r.uniform(0.10, 0.24)
        for _ in range(int(r.integers(4, 9))):
            q = p + np.array([math.cos(t), math.sin(t)]) * r.uniform(1.6, 3.4)
            A.scar(g, r, p, q, w, (FLOOR + 0.02) if np.hypot(*q) < 30 else 0.05)
            p, w = q, w * 0.82
            t += r.normal(0, 0.42)
    K.put(g.mesh('arena.scars'), 'arena.scars', c, BASE, lit=False, noshadow=True)


def ring_things(c, bank):
    """Bronze trigrams and the four seats of the Five Greats, let into the dark ring; the kerb at the rim."""
    r = rng('ring', 5)
    g = Geo()
    tri = ['111', '110', '101', '100', '011', '010', '001', '000']
    for k, t in enumerate(tri):
        m = R('Z', 22.5 + 45 * k)
        for j, bit in enumerate(t):
            parts = [(-0.95, 0.95)] if bit == '1' else [(-0.95, -0.17), (0.17, 0.95)]
            for a, b in parts:
                v, q, tr, _, _ = K.rbox((b - a, 0.34, 0.12), 0.02, 0.05, (4, 1, 1))
                v = K.wear(v, (b - a, 0.34, 0.12), r, 0.006, 0.6, 0.03)
                g.add(move(v + [(a + b) / 2, 10.1 + j * 0.62, FLOOR + 0.01], m), q, tr, 'bronze', tint=K.tone(r, 0.12, 0.05) * 1.1)
    # Seats: round plates let into the ring, three metres and three quarters across. 华山论剑.
    who = {90: '北丐', 0: '東邪', 180: '西毒', -90: '南帝'}
    for turn, text in who.items():
        m = T(*(np.array([math.cos(math.radians(turn)), math.sin(math.radians(turn))]) * 10.75), FLOOR)
        # Let into the paving: black stone in a thin worn hoop, its top a finger over the slabs round it.
        v, q, _, _, _ = K.lathe([(1.88, -0.05), (1.88, 0.014), (1.87, 0.022), (1.74, 0.022), (1.735, 0.012)], 48)
        g.add(move(K.wear(v, (3.7, 3.7, 0.2), r, 0.005, 2, 0.04, 1.5), m), q, None, 'bronze', tint=1.0)
        v, q, _, _, _ = K.lathe([(1.736, -0.05), (1.736, 0.014), (0.9, 0.016), (0.0, 0.016)], 48)
        g.add(move(v, m), q, None, 'basalt', tint=0.34)
        for j, ch in enumerate(text):
            v, t = K.glyph(ch, 1.40, 0.02, 0.0, NOTO, 2)
            # Read from the hold, over fifty metres and almost along the floor: side by side, and long in the line of sight.
            v = np.stack([v[:, 0] * 1.02, v[:, 2] * 1.50, -v[:, 1]], 1)
            worn = 1.25 + 0.55 * K.fbm(v * [1.6, 1.6, 0] + [turn, j, 0], 15, 3)
            g.add(move(v + [(j - 0.5) * 1.50, 0, 0.018], m), None, t, 'gold_leaf', tint=np.clip(worn, 0.5, 2.0)[:, None] * [1.0, 0.94, 0.84])
    K.put(g.mesh('arena.bronze'), 'arena.bronze', c, BASE, lit=True)
    # The kerb: great worn blocks, some gone over the edge, some pushed out.
    n = 92
    for k in range(n):
        t = (k + r.normal(0, 0.08)) / n * TAU
        if r.random() < 0.05 or abs((t - math.pi * 1.5 + math.pi) % TAU - math.pi) < 0.085:
            continue
        rad = 30.95 + r.normal(0, 0.05) + (r.random() < 0.07) * r.uniform(0.2, 0.7)
        m = BASE @ T(math.cos(t) * rad, math.sin(t) * rad, -0.10 + r.normal(0, 0.03)) @ R('Z', math.degrees(t) + 90 + r.normal(0, 1.5)) @ R('X', r.normal(0, 1.4)) @ R('Y', r.normal(0, 1.0))
        bank.put('kerb', m, (TAU * 30.95 / n - 0.03, 1.15, 0.95), r, K.tone(r, 0.13, 0.04), half_turn=True)


# ---------------------------------------------------------------- banners
RED, OCHRE, INDIGO, BONE, TEAL = (0.72, 0.10, 0.06), (0.92, 0.50, 0.17), (0.10, 0.145, 0.27), (0.98, 0.90, 0.75), (0.13, 0.24, 0.21)
FADE = {'red': RED, 'ochre': OCHRE, 'indigo': INDIGO, 'bone': BONE, 'teal': TEAL}
# Five colours, two thirds of them reds, in loose groups round the rim: the armies that once stood there together.
ORDER = ('red red red ochre red bone indigo red red ochre red red bone red indigo red red ochre red red '
         'bone red ochre red red indigo red ochre red bone red red ochre indigo red red').split()


# Where each banner stands on the ring, in degrees of the arena's plan. Loose troops with open ground between them, and
# a wide gap from 52 to 103, where the flight looks at the foot of the sword and at the standing stone.
STAND = [-79, -70, -62, -53, -45, -36, -28, -22, -15, -5, 1, 8, 16, 21, 27, 36, 42, 46.5, 51,
         103.5, 114, 121, 126, 140, 145, 151, 160, 166, 172, 181, 187, 195, 200, 209, 215, 223]


def pole_geo(seed, h):
    """An iron pole in a stone shoe: collars, a crossarm with rings, a spear head. The arm is at h, x along it."""
    r = rng('pole', seed)
    g = Geo()
    bend = r.normal(0, 0.05, 2)
    s = np.linspace(0, 1, 9)
    p = np.stack([bend[0] * s ** 2, bend[1] * s ** 2 + 0.10 * s ** 2, s * (h + 0.9)], 1)
    v, q, t, uq, ut = K.tube(p, 0.085 - 0.03 * s, 9)
    g.add(v, q, t, 'iron', tint=1.0)
    for z in (0.25, 1.6, h - 0.35, h + 0.45):
        v, q, _, _, _ = K.lathe([(0.075, -0.05), (0.12, -0.03), (0.12, 0.03), (0.075, 0.05)], 10)
        g.add(v + [np.interp(z, p[:, 2], p[:, 0]), np.interp(z, p[:, 2], p[:, 1]), z], q, None, 'bronze', tint=0.8)
    top = p[-1]
    # Spear head and a horse-hair tuft.
    v, q, _, _, _ = K.lathe([(0.05, 0), (0.075, 0.06), (0.05, 0.12), (0.045, 0.2), (0.13, 0.36), (0.10, 0.62), (0.05, 0.86), (0.002, 1.02)], 8)
    g.add(v * [1, 0.32, 1] + top, q, None, 'iron', tint=1.25)
    # Stone shoe, wedges.
    v, q, t = K.stone((0.72, 0.72, 0.62), r, b=0.05, seg=(2, 2, 2), amount=0.03, chips=3, deep=0.09)
    g.add(v + [0, 0, 0.12], q, t, 'step', tint=0.9)
    for k in range(3):
        v, q, t = K.stone((0.12, 0.09, 0.4), r, b=0.01, amount=0.01, chips=1)
        a = k * 2.1 + 0.4
        g.add(move(v, T(math.cos(a) * 0.13, math.sin(a) * 0.13, 0.42) @ R('Z', math.degrees(a)) @ R('Y', 9)), q, t, 'timber_dark')
    return g


def arm_geo(seed, w):
    """The crossarm and the ropes that lace the cloth to it; z 0 is the arm."""
    r = rng('arm', seed)
    g = Geo()
    L = w / 2 + 0.28
    v, q, t, uq, ut = K.tube([[-L, 0, 0.02], [-L * 0.4, 0, 0.0], [L * 0.4, 0, 0.0], [L, 0, 0.03]], 0.045, 7)
    g.add(v, q, t, 'timber_dark', uq, ut)
    for s in (-1, 1):
        v, q, _, _, _ = K.lathe([(0.03, 0), (0.07, 0.03), (0.06, 0.09), (0.03, 0.13), (0.05, 0.17), (0.0, 0.24)], 8)
        g.add(move(v, T(s * L, 0, 0.03) @ R('Y', 90 * s)), q, None, 'bronze', tint=0.8)
        v, q, t, uq, ut = K.tube([[s * L * 0.86, 0, 0.03], [s * L * 0.4, -0.05, 0.40], [0, -0.09, 0.72]], 0.014, 5, False)
        g.add(v, q, t, 'rope', uq, ut)
    for k in range(9):
        x = (k / 8 - 0.5) * (w - 0.1)
        a = np.linspace(0, TAU, 7)
        v, q, t, uq, ut = K.tube(np.stack([x + a * 0.006, np.cos(a) * 0.062, np.sin(a) * 0.062 - 0.02], 1), 0.013, 4, False)
        g.add(v, q, t, 'rope', uq, ut)
    v, q, t, uq, ut = K.tube([[-0.09, -0.02, -0.06], [0.0, -0.1, 0.0], [0.09, -0.02, 0.06]], 0.03, 5, False)
    g.add(v, q, t, 'rope', uq, ut)
    return g


def broken_pole(seed):
    """A pole that gave way: it stands to a man's height and a half, the rest hangs from the kink, its cloth in rags."""
    r = rng('broken', seed)
    g = Geo()
    s = np.linspace(0, 1, 8)
    p = np.concatenate([np.stack([s * 0.25, s * 0.10, s * 4.3], 1), [[0.52, 0.2, 4.62], [0.95, 0.3, 4.52], [1.6, 0.42, 3.4], [2.5, 0.62, 1.7], [3.3, 0.8, 0.25]]])
    v, q, t, uq, ut = K.tube(p, np.concatenate([0.095 - 0.012 * s, [0.07, 0.075, 0.075, 0.07, 0.065]]), 9)
    g.add(v, q, t, 'iron', tint=1.0)
    v, q, t = K.stone((0.72, 0.72, 0.62), r, b=0.05, seg=(2, 2, 2), amount=0.03, chips=3, deep=0.09)
    g.add(v + [0, 0, 0.12], q, t, 'step', tint=0.9)
    # The cloth lies where it fell, half over the pole.
    u, w = np.meshgrid(np.linspace(-1.3, 1.3, 15), np.linspace(0, 6.4, 34), indexing='ij')
    u, w = u.ravel(), w.ravel()
    q3 = np.stack([u * 0.9, w * 0.5, u * 0 + seed], 1)
    z = 0.10 + 0.55 * np.clip(K.fbm(q3 * [1.6, 1.1, 1], seed + 3, 4) + 0.12, 0, 1) + 0.95 * np.exp(-((w - 1.4) / 0.7) ** 2 - (u / 1.6) ** 2)
    x = 2.0 + u * (1 - 0.25 * smooth(2, 6, w)) + 0.5 * noise(q3 * 0.8, seed + 4)
    y = -1.2 + w * 0.78 + 0.35 * noise(q3 * 1.3, seed + 5)
    i = np.arange(15 * 34).reshape(15, 34)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    uv = np.stack([u, w], 1)
    lum = 0.55 + 0.5 * K.fbm(q3 * 1.4, seed + 6, 3)
    g.add(np.stack([x, y, z], 1), q, None, 'cloth_red', uv[q.ravel()].reshape(-1, 4, 2), tint=np.clip(lum, 0.2, 1.3)[:, None] * [1.1, 1.3, 1.2])
    g.add(np.stack([x, y, z - 0.02], 1), q[:, ::-1], None, 'cloth_red', uv[q.ravel()].reshape(-1, 4, 2), tint=0.5)
    return g


def banners(c, meta):
    r = rng('banners', 11)
    drop = 26.0
    H = 10.6
    # Three widths, three signs. The first seven are the cloths of the near ones on the right.
    kinds = [dict(w=2.6, h=8.4, tails=2, lean=(12, 38), wave=0.30, ny=36), dict(w=2.8, h=9.0, tails=0, lean=(14, 44), wave=0.36, ny=36), dict(w=2.4, h=8.2, tails=3, lean=(10, 34), wave=0.27, ny=34),
             dict(w=2.7, h=9.6, tails=2, lean=(17, 48), wave=0.40, ny=38), dict(w=2.6, h=8.8, tails=3, lean=(14, 43), wave=0.42, ny=36),
             dict(w=3.5, h=7.2, tails=2, lean=(34, 74), wave=0.40, sign='ming', nx=20, ny=28), dict(w=2.7, h=8.6, tails=1, lean=(30, 70), wave=0.46, sign='fire', nx=18, ny=30),
             dict(w=1.7, h=9.4, tails=2, lean=(28, 78), wave=0.50, nx=12, ny=36), dict(w=2.7, h=8.8, tails=3, lean=(38, 66), wave=0.52, nx=18, ny=32), dict(w=1.8, h=8.2, tails=0, lean=(36, 82), wave=0.44, sign='fire', nx=12, ny=32)]
    cloths = [[g.mesh(f'arena.{n}{k}') for g, n in zip(A.banner(k + 1, drop=drop, **d), ('cloth', 'sewn'))] for k, d in enumerate(kinds)]
    wide = [d['w'] for d in kinds]
    poles = [pole_geo(k, H).mesh(f'arena.pole{k}') for k in range(4)]
    arms = {w: arm_geo(k, w).mesh(f'arena.arm{k}') for k, w in enumerate((1.8, 2.6, 3.5))}
    # Across the wind, so that sun and air come through every one of them the same way.
    face = math.degrees(math.atan2(WL[1], WL[0])) - 90
    far = [5, 6, 8, 7, 5, 9, 6, 8]      # the cloths of the others, in turn
    four = [(-139, 33.4, 'teal'), (-17, 33.9, 'teal')]
    for i in range(38):
        near = i < 6
        if i < 36:
            t, colour = math.radians(STAND[i]), ORDER[i]
            rad = 32.15 if near else 32.0 + 1.9 * r.random() * (1 if i % 2 else 0.35)
        else:
            t, rad, colour = math.radians(four[i - 36][0]), four[i - 36][1], four[i - 36][2]
        at = np.array([math.cos(t) * rad, math.sin(t) * rad, -0.22])
        # It is one wind, but it comes round the peak: on the left it blows more across the picture.
        round_ = 0.0 if near else 6 + 24 * smooth(20, 150, STAND[i] if i < 36 else -17)
        k = 0.92 + 0.14 * r.random() if near else r.choice([0.80, 0.90, 0.97, 1.04, 1.12]) * r.uniform(0.97, 1.03)
        lean = r.normal(0, 1.5, 2) if near else r.normal(0, 2.4, 2)
        push = 1.2 if near else r.choice([1.5, 3.0, 6.5], p=[0.5, 0.33, 0.17])
        foot = BASE @ T(*at) @ R('X', lean[0] - push * WL[1]) @ R('Y', lean[1] + push * WL[0]) @ R('Z', face + round_ + r.normal(0, 6))
        K.put(poles[int(r.integers(4))], 'arena.pole', c, foot @ S(1, 1, k), K.tone(r, 0.1, 0.04))
        j = int(r.integers(5)) if near else far[int(i * 1.618) % 8]
        arm = foot @ T(0, 0.12, H * k - 0.05) @ R('Y', r.normal(0, 2.6))
        w_ = min(arms, key=lambda a: abs(a - wide[j]))
        K.put(arms[w_], 'arena.arm', c, arm)
        cloth, sewn = cloths[j]
        # The page moves cloth from its origin up, so it stays upright and only turns and sizes.
        o = arm[:3, 3]
        turn = math.degrees(math.atan2(WIND[1], WIND[0])) - 90 + round_ + r.normal(0, 9 if near else 7)
        size = r.uniform(0.92, 1.06)
        m = T(*o) @ R('Z', turn) @ S(size) @ T(0, 0, -drop)
        base_t = np.array(FADE[colour]) * (r.uniform(0.75, 1.2) if near else r.uniform(1.0, 1.5))
        # Years in the sun: some have gone almost to straw.
        f = np.clip(r.normal(0.20, 0.13), 0, 0.5)
        tint = base_t * (1 - f) + np.array([0.86, 0.66, 0.46]) * f * (0.5 if colour in ('indigo', 'teal') else 1)
        obs = [K.put(cloth, 'arena.cloth', c, m, tint)]
        if i < 36:
            dark = colour in ('bone', 'ochre')
            obs.append(K.put(sewn, 'arena.sewn', c, m, np.array([0.34, 0.055, 0.04]) if dark else np.array([1.05, 0.72, 0.30]) if colour != 'red' else np.array([1.1, 0.80, 0.36])))
        lo, hi = A.bounds(obs)
        lo, hi = np.minimum(lo, foot[:3, 3]), np.maximum(hi, (foot @ [0, 0, H * k + 1.8, 1])[:3])
        if i < 36:
            a, b = page(lo), page(hi)
            meta[f'hackathon:{i}'] = {'center': [round((a[k] + b[k]) / 2, 2) for k in range(3)], 'size': [round(abs(a[k] - b[k]), 2) for k in range(3)]}
    # Two that the wind has broken.
    for k, (t, turn) in enumerate(((133, 150), (-9.5, 30))):
        a = math.radians(t)
        K.put(broken_pole(k + 5).mesh(f'arena.broken{k}'), 'arena.broken', c, BASE @ T(math.cos(a) * 32.4, math.sin(a) * 32.4, -0.18) @ R('Z', turn))


# ---------------------------------------------------------------- the sword
def sword(c, meta):
    """玄铁重剑: no edge, no point one can see, only weight. Its frame: x across the blade, y through it, z up it."""
    r = rng('sword', 8)
    # Turned so far that its left flank meets the sun behind it: a line of light down the whole blade, seen from the hold.
    M = BASE @ T(*SWORD) @ R('Z', 15) @ R('Y', -5.5) @ R('X', 2.2)
    # -- blade: a blunt six-sided bar, hammered, bitten and dented.
    sec = np.array([(1, 0.30), (1, 0.62), (0.86, 0.86), (0.60, 0.97), (0.48, 0.99), (0.44, 0.80), (0.30, 0.74), (0.12, 0.72), (0, 0.72)])
    half = np.concatenate([sec, sec[-2::-1] * [-1, 1]])
    fine = []
    for a, b in zip(half[:-1], half[1:]):
        n = max(1, int(round(abs(b[0] - a[0]) * 3.0 / 0.28)))
        fine += [a + (b - a) * k / n for k in range(n)]
    fine = np.array(fine + [half[-1]])
    pts = np.concatenate([fine, [[-1, 0.0]], fine[::-1] * [1, -1], [[1, 0.0]]])
    # Its edges are straight, as thirty metres of forged iron are; a few blows left nicks, narrow and sharp. Each gets rows
    # of its own: [height, side, half its height, depth].
    nicks = [(19.35, -1, 0.17, 0.17), (15.9, -1, 0.10, 0.10), (12.45, -1, 0.26, 0.24), (7.2, -1, 0.13, 0.13), (17.6, 1, 0.20, 0.19), (11.1, 1, 0.12, 0.12), (8.7, 1, 0.24, 0.21), (4.4, 1, 0.15, 0.15)]
    z = np.unique(np.round(np.concatenate([np.arange(-7.0, 25.2, 0.24)] + [cz + np.array([-1.15, -1, -0.45, 0, 0.62, 1, 1.15]) * h_ for cz, _, h_, _ in nicks]), 4))
    k, n = len(pts), len(z)
    w = np.interp(z, [-7, 24], [2.72, 3.18])
    th = np.interp(z, [-7, 24], [0.92, 1.02])
    V = np.stack([pts[None, :, 0] * w[:, None], pts[None, :, 1] * th[:, None], np.repeat(z[:, None], k, 1)], -1)
    side = np.sign(pts[:, 1])[None, :, None] * np.ones((n, k, 1))
    s3 = np.concatenate([V[..., :1], side * 4, V[..., 2:]], -1).reshape(-1, 3)
    # Flat facets of the hammer, broad and shallow.
    ham = np.zeros(len(s3))
    seeds = np.stack([r.uniform(-3.4, 3.4, 420), r.choice([-4, 4], 420), r.uniform(-7, 24, 420)], 1)
    for i in range(0, len(s3), 4000):
        d = np.linalg.norm((s3[i:i + 4000, None] - seeds[None]) * [1, 1, 0.8], axis=2)
        j = np.argpartition(d, 1, axis=1)[:, :2]
        dd = np.take_along_axis(d, j, 1)
        near = j[np.arange(len(j)), dd.argmin(1)]
        ham[i:i + 4000] = (near * 0.618 % 1 - 0.5) * 0.030 - 0.026 * smooth(0.10, 0.0, np.abs(dd[:, 0] - dd[:, 1]))
    dent = 0.05 * K.fbm(s3 * [0.5, 1, 0.28], 21, 3) + ham
    for _ in range(26):     # where other weapons broke on it
        cx, cz, sd = r.uniform(-3, 3), r.uniform(0, 23.5), r.choice([-4, 4])
        rad = r.uniform(0.25, 0.8)
        dd = np.linalg.norm((s3 - [cx, sd, cz]) * [1, 1, r.uniform(0.5, 1.2)], axis=1)
        dent -= r.uniform(0.05, 0.16) * np.clip(1 - dd / rad, 0, 1) ** 1.5
    V = V.reshape(-1, 3)
    out = np.stack([np.where(np.abs(np.tile(pts[:, 0], n)) > 0.9, np.sign(np.tile(pts[:, 0], n)), 0), np.where(np.abs(np.tile(pts[:, 0], n)) > 0.99, 0, np.sign(np.tile(pts[:, 1], n)))], 1)
    V[:, 0] += out[:, 0] * (dent - ham) * 0.10
    V[:, 1] += out[:, 1] * dent
    edge = np.abs(np.tile(pts[:, 0], n)) > 0.98
    bright = np.zeros(len(V))
    for cz, sx, rad, deep_ in nicks:
        # A blow comes from above: the upper side of a nick is steep, the lower one runs out.
        u_ = (V[:, 2] - cz) / rad
        near_ = smooth(0.72, 0.97, np.abs(np.tile(pts[:, 0], n))) * (np.sign(V[:, 0]) == sx)
        hit = np.where(u_ > 0, np.clip(1 - u_ / 0.62, 0, 1), np.clip(1 + u_, 0, 1)) * near_
        V[:, 0] -= sx * hit * deep_
        bright = np.maximum(bright, np.clip(1.2 - np.abs(u_), 0, 1) * near_)
    i = np.arange(n * k).reshape(n, k)
    j = np.roll(i, -1, 1)
    q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)[:, ::-1]
    nn = np.cross(V[q[:, 2]] - V[q[:, 0]], V[q[:, 3]] - V[q[:, 1]])
    if (nn * (V[q].mean(1) * [1, 1, 0])).sum() < 0:
        q = q[:, ::-1]
    f = lambda a, b, o, sd: K.fbm(np.stack([V[:, 0] * a, np.sign(V[:, 1]) * 3, V[:, 2] * b], 1), sd, o)
    rim = np.clip((np.abs(V[:, 0]) / np.interp(V[:, 2], z, w) - 0.86) / 0.12, 0, 1)
    run = smooth(0.10, 0.55, noise(np.stack([V[:, 0] * 2.6, np.sign(V[:, 1]) * 2, V[:, 2] * 0.07], 1), 7)) * smooth(2, 21, V[:, 2] + 6 * noise(np.stack([V[:, 0] * 1.7, V[:, 1] * 0, V[:, 0] * 0], 1), 4))
    crust = smooth(2.6, 0.0, V[:, 2] + 1.3 * f(1.2, 0.5, 3, 5))
    patch = smooth(0.26, 0.55, f(0.55, 0.22, 4, 9))
    rust = np.clip(0.95 * run + 0.9 * crust + 0.55 * patch, 0, 1) * (1 - 0.4 * rim)
    def iron(p, seed, rust, edge, cut):
        """Black forged iron: cloudy scale, bright on the worn edges, brown and orange where water runs."""
        n1 = K.fbm(p * [0.8, 1, 0.35], seed, 4)
        n2 = K.fbm(p * [3.1, 3, 1.6], seed + 1, 3)
        k = np.clip(0.62 + 0.42 * n1 + 0.34 * n2 + 1.6 * edge + 1.5 * cut, 0.12, 2.0)[:, None] * np.array([0.42, 0.78, 1.12])
        old = np.clip(0.95 + 0.5 * n2 + 0.3 * n1, 0.3, 1.7)[:, None] * np.array([1.25, 1.0, 0.85])
        w = np.clip(rust, 0, 1)[:, None]
        return np.clip(k * (1 - w) + old * w, 0.03, 2)
    def forged(p, seed, edge, cut, old=0.0):
        """Black scale from the fire over steel: every hammer face its own grey, bare metal on edges and in fresh nicks.
        The rust itself is the growth mask, which the page paints on this material."""
        n1 = K.fbm(p * [0.8, 1, 0.4], seed, 4)
        n2 = K.fbm(p * [3.3, 3, 2.2], seed + 1, 3)
        k = np.clip(0.085 + 0.05 * n1 + 0.06 * n2 + 0.62 * np.clip(edge, 0, 1) ** 1.5 + 0.15 * np.clip(cut, -0.12, 0.05), 0.03, 1.0)[:, None]
        # Where it rusts the steel under the rust is brown too, so that the page's flakes of it do not stand out as spots.
        old = np.broadcast_to(old, len(p))[:, None]
        return k * np.array([0.94, 1.0, 1.06]) * (1 - old) + old * (0.75 + 0.5 * n2[:, None]) * np.array([0.40, 0.155, 0.075])
    # Water comes off the guard and the collar and draws long brown tongues.
    tongue = 0
    for m_, cx in enumerate(np.concatenate([r.uniform(-3.0, 3.0, 26), np.linspace(-2.8, 2.8, 15) + r.normal(0, 0.12, 15)])):
        top_, ln_, wd = r.choice([23.6, 20.2, 21.8]), r.uniform(3, 15), r.uniform(0.035, 0.15)
        if m_ >= 26:       # and under the guard, where it never dries, a whole curtain of short ones
            top_, ln_, wd = 23.95, r.uniform(1.2, 5.5), r.uniform(0.06, 0.20)
        x_ = cx + 0.12 * noise(np.stack([V[:, 2] * 0.5, V[:, 2] * 0 + cx, V[:, 2] * 0], 1), 3)
        side_ = np.sign(V[:, 1]) == r.choice([-1, -1, 1])
        d_ = np.clip((top_ - V[:, 2]) / ln_, 0, 1)
        tongue = np.maximum(tongue, side_ * np.exp(-((V[:, 0] - x_) / (wd * (0.6 + d_))) ** 2) * (V[:, 2] < top_) * (1 - d_) ** 0.7 * r.uniform(0.5, 1.0))
    rust = np.clip(0.85 * tongue + 0.8 * crust + 0.22 * patch + 0.06 * run, 0, 1) * (1 - 0.55 * rim)
    g = Geo()
    scars = np.maximum(np.clip(-dent * 3.0 - 0.10, 0, 0.6), 0.75 * bright)
    old_ = smooth(0.38, 0.62, 0.95 * tongue + 0.95 * crust + 0.45 * patch + 0.10 * run - 0.5 * rim - scars)
    g.add(V, q, None, 'steel', tint=forged(V, 60, rim * (0.5 + 0.8 * noise(V * 2.1, 6)) + scars, dent, old_), grow=0.85 * old_)
    # -- the guard: a beam of the same iron, wider than a house: beaten to flat faces with broad worn edges, its ends
    # drawn out like the heads of clouds, two hoops shrunk on, and in its middle the name of the metal, 玄鐵.
    nx, nk = 158, 44
    x = np.linspace(-6.5, 6.5, nx)
    e = np.abs(x) / 6.5
    # An oblong with its corners cut off: eight faces, points closer together at the edges.
    corner = 0.15
    loop = []
    for (y0, z0), (y1, z1), m_ in (((1 - corner, 1), (-1 + corner, 1), 13), ((-1 + corner, 1), (-1, 1 - corner), 3), ((-1, 1 - corner), (-1, -1 + corner), 13), ((-1, -1 + corner), (-1 + corner, -1), 3)):
        loop += [(y0 + (y1 - y0) * k_ / m_, z0 + (z1 - z0) * k_ / m_) for k_ in range(m_)]
    loop = np.array(loop + [(-y_, -z_) for y_, z_ in loop])
    nk = len(loop)
    flare = 1 + 0.26 * smooth(0.55, 0.96, e) - 0.05 * smooth(0.965, 1.0, e)
    hoop = np.exp(-((e - 0.40) / 0.045) ** 8) * 0.09
    hy, hz = 1.30 * flare + hoop, 1.16 * flare + hoop
    droop = 0.35 * e ** 2
    G_ = np.stack([np.repeat(x[:, None], nk, 1), loop[None, :, 0] * hy[:, None], 25.0 + loop[None, :, 1] * hz[:, None] - droop[:, None]], -1).reshape(-1, 3)
    n0 = np.tile(np.column_stack([loop[:, 0] * 0, loop]), (nx, 1))
    n0 /= np.maximum(np.linalg.norm(n0, axis=1, keepdims=True), 1e-6)
    # The hammer's faces: each cell flat and leaning its own way, a ridge where two meet.
    seeds = np.stack([r.uniform(-6.5, 6.5, 620), r.uniform(-1.8, 1.8, 620), 25 + r.uniform(-1.7, 1.7, 620)], 1)
    slope = r.normal(0, 0.062, (620, 3))
    dd = np.linalg.norm(G_[:, None] - seeds[None], axis=2)
    two = np.argpartition(dd, 1, axis=1)[:, :2]
    d2 = np.take_along_axis(dd, two, 1)
    own = two[np.arange(len(two)), d2.argmin(1)]
    hd = ((G_ - seeds[own]) * slope[own]).sum(1) + 0.014 * smooth(0.10, 0.0, np.abs(d2[:, 0] - d2[:, 1])) + 0.02 * K.fbm(G_ * 0.55, 31, 3)
    cut = np.zeros(len(G_))
    arris = np.minimum(np.abs(np.abs(loop[:, 0]) - 1), np.abs(np.abs(loop[:, 1]) - 1)) + np.maximum(0, 2 - corner - np.abs(loop[:, 0]) - np.abs(loop[:, 1]))
    arris = np.tile(np.clip(1 - np.maximum(0, 2 - corner - np.abs(loop[:, 0]) - np.abs(loop[:, 1])) / 0.16, 0, 1), nx)
    for _ in range(40):     # bites of other blades, most of them on the edges
        q_ = G_[int(r.choice(np.flatnonzero(arris > 0.8)))] if r.random() < 0.75 else np.array([r.uniform(-6, 6), r.choice([-1.4, 1.4]), 25 + r.uniform(-1, 1)])
        ax = unit(np.array([r.normal(0, 0.35) + 1, r.normal(0, 0.3), r.normal(0, 0.5)]))
        w_ = np.clip(1 - np.abs((G_ - q_) @ ax) / r.uniform(0.09, 0.17), 0, 1) * np.clip(1 - np.linalg.norm(G_ - q_, axis=1) / r.uniform(0.4, 0.9), 0, 1) ** 0.5
        hd -= r.uniform(0.06, 0.18) * w_
        cut = np.maximum(cut, w_)
    G_ += n0 * hd[:, None]
    i = np.arange(nx * nk).reshape(nx, nk)
    j = np.roll(i, -1, 1)
    q = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4)
    # The ends are beaten blunt, in two steps inwards.
    V_, tr = [G_], []
    base_ = nx * nk
    for s_, row in ((-1, 0), (1, nx - 1)):
        rim_ = G_[row * nk:(row + 1) * nk]
        mid_ = rim_.mean(0)
        a1, a2 = mid_ + (rim_ - mid_) * 0.72 + [0.16 * s_, 0, 0], mid_ + (rim_ - mid_) * 0.34 + [0.20 * s_, 0, 0]
        k0 = np.arange(nk) + row * nk
        k1 = np.arange(nk) + base_
        k2 = k1 + nk
        cc = base_ + 2 * nk
        V_ += [a1, a2, mid_[None] + [0.18 * s_, 0, 0]]
        for u_, w_ in ((k0, k1), (k1, k2)):
            qq = np.stack([u_, np.roll(u_, -1), np.roll(w_, -1), w_], 1)
            q = np.concatenate([q, qq if s_ > 0 else qq[:, ::-1]])
        tt = np.stack([k2, np.roll(k2, -1), k2 * 0 + cc], 1)
        tr.append(tt if s_ > 0 else tt[:, ::-1])
        base_ += 2 * nk + 1
    ends, tr = np.concatenate(V_), np.concatenate(tr)
    side_ = q[:(nx - 1) * nk]
    nn = np.cross(ends[side_[:, 2]] - ends[side_[:, 0]], ends[side_[:, 3]] - ends[side_[:, 1]])
    if (nn * (ends[side_].mean(1) - [0, 0, 25]) * [0, 1, 1]).sum() < 0:
        q[:(nx - 1) * nk] = side_[:, ::-1]
    for part in (slice((nx - 1) * nk, (nx + 1) * nk), slice((nx + 1) * nk, None)):
        w_ = q[part]
        nn = np.cross(ends[w_[:, 2]] - ends[w_[:, 0]], ends[w_[:, 3]] - ends[w_[:, 1]])
        if (nn[:, 0] * np.sign(ends[w_].mean(1)[:, 0])).sum() < 0:
            q[part] = w_[:, ::-1]
    nn = np.cross(ends[tr[:, 1]] - ends[tr[:, 0]], ends[tr[:, 2]] - ends[tr[:, 0]])
    bad = nn[:, 0] * np.sign(ends[tr[:, 0], 0]) < 0
    tr[bad] = tr[bad][:, ::-1]
    more = lambda a, v: np.append(a, np.full(len(ends) - len(a), v))
    # Rust, either there or not: under the overhang, out of the hoops' joints and down from every bite; the top is washed bare.
    low = smooth(25.2, 23.8, ends[:, 2])
    lanes = smooth(0.05, 0.5, noise(np.stack([ends[:, 0] * 2.7, ends[:, 1] * 0.6, ends[:, 2] * 0.25], 1), 44))
    blot = smooth(0.0, 0.42, K.fbm(ends * [0.45, 0.6, 0.5], 41, 4))
    seam = more(np.repeat(np.exp(-((e - 0.455) / 0.03) ** 2) + np.exp(-((e - 0.345) / 0.03) ** 2), nk), 0)
    rg = np.clip(0.80 * blot * (0.4 + 0.6 * lanes) + 0.55 * low * lanes + 0.6 * seam * lanes - 0.6 * more(arris, 0.2) - 0.8 * more(cut, 0), 0, 1)
    rg = smooth(0.42, 0.60, rg)
    shade = own * 0.618 % 1 - 0.5
    g.add(ends, q, tr, 'steel', tint=forged(ends, 61, more(arris * (0.45 + 0.55 * noise(G_ * 1.9, 43)) + 0.75 * cut, 0.05) + 0.10 * more(shade, 0), more(np.clip(hd, -0.2, 0.1), 0), rg), grow=0.85 * rg)
    g.t[-1] *= (1 + 1.3 * more(shade, 0))[:, None]
    for sd in (-1, 1):
        # A square boss with the two characters, raised and polished by a thousand hands.
        v, qq = K.carve((3.5, 0.34, 1.75), 97, cell=0.30, edge=0.07, chip=0.14, rough=0.02)
        g.add(v + [0, sd * 1.44, 24.98], qq, None, 'steel', tint=forged(v, 63, 0.25 * smooth(0.6, 0.85, np.abs(v[:, 2])), v[:, 0] * 0), grow=smooth(0.30, 0.45, K.fbm(v * [1.1, 1, 0.7], 64, 3)))
        for k_, ch in enumerate('玄鐵'):
            v, t_ = K.glyph(ch, 1.22, 0.12, 0.0, NOTO, 2)
            v = v + [(k_ - 0.5) * 1.62, -1.66, 24.98]
            if sd > 0:
                v = v * [-1, -1, 1]
            g.add(v, None, t_, 'gold_leaf', tint=0.95 + 0.4 * noise(v * 2, 65)[:, None] * np.ones(3))
    dress_guard(g, r, forged)
    # The hoops' rivets.
    for sx in (-1, 1):
        for sd in (-1, 1):
            for dz in (-0.55, 0.0, 0.55):
                v, q_, _, _, _ = K.lathe([(0.17, -0.02), (0.165, 0.06), (0.10, 0.13), (0.0, 0.15)], 9)
                g.add(move(v, T(sx * 2.6, sd * 1.42, 24.95 + dz) @ R('X', 90 if sd < 0 else -90)), q_, None, 'iron', tint=1.25)
    # -- the grip, bound crosswise with straps as wide as a man's chest, some of them loose; the block at its end.
    zt, zb = 35.4, 26.1
    v, q, _, uv, _ = K.lathe([(1.05, zb - 0.1), (1.0, zb + 2), (0.94, zb + 5), (0.98, zt)], 20)
    g.add(v * [1.12, 0.92, 1], q, None, 'timber_dark', uv, tint=0.7)
    turns = 11
    t = np.linspace(0, 1, turns * 18 + 1)
    for sgn in (-1, 1):
        an = sgn * t * turns * TAU + (0 if sgn > 0 else 1.1)
        rad = 1.05 + 0.04 * np.sin(an * 2) ** 2 + 0.02 * noise(np.stack([t * 40, t * 0, t * 0 + sgn], 1), 3)
        cen = np.stack([np.cos(an) * rad * 1.12, np.sin(an) * rad * 0.92, zb + 0.2 + t * (zt - zb - 0.4)], 1)
        nr = np.stack([np.cos(an), np.sin(an), an * 0], 1)
        wide = 0.40 * (1 + 0.22 * noise(np.stack([t * 25, t * 0, t * 0 + 9 * sgn], 1), 5))[:, None]
        v = np.stack([cen - UP * wide + nr * 0.055, cen - UP * wide * 0.6 + nr * 0.05, cen + UP * wide * 0.7 + nr * 0.015, cen + UP * wide - nr * 0.04], 1).reshape(-1, 3)
        i = np.arange(len(v)).reshape(-1, 4)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        nn = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]])
        if (nn * v[q].mean(1) * [1, 1, 0]).sum() < 0:
            q = q[:, ::-1]
        uv = np.stack([np.tile([0, 0.1, 0.5, 0.6], len(t)), np.repeat(np.cumsum(np.r_[0, np.linalg.norm(np.diff(cen, axis=0), axis=1)]), 4)], 1)
        g.add(v, q, None, 'cloth_dark' if sgn > 0 else 'rope', uv[q.ravel()].reshape(-1, 4, 2), tint=(0.8 if sgn > 0 else 0.62) * (1 + 0.3 * noise(v * 1.3, 8))[:, None] * [2.3, 0.62, 0.46] if sgn > 0 else 0.62)
    for zz, hh in ((zb + 0.05, 0.34), (zt - 0.1, 0.30)):
        v, q, _, _, _ = K.lathe([(1.0, -hh), (1.26, -hh * 0.9), (1.30, 0), (1.26, hh * 0.9), (1.0, hh)], 24)
        g.add(K.wear(v * [1.1, 0.92, 1], (2.6, 2.4, 0.6), r, 0.02, 3, 0.08, 2) + [0, 0, zz], q, None, 'bronze', tint=0.55)
    pommel(g, r, forged, zt)
    ob = K.put(g.mesh('arena.sword'), 'arena.sword', c, M, lit=True)
    ob.data['keep'] = 1
    lo, hi = A.bounds([ob])
    a_, b_ = page(np.append(lo[:2], 78)), page(hi)
    meta['arena'] = {'center': [round((a_[k] + b_[k]) / 2, 2) for k in range(3)], 'size': [round(abs(a_[k] - b_[k]), 2) for k in range(3)]}
    # -- the iron collar the chains hold on to, and the red strips people climbed up to tie there.
    g = Geo()
    for zz in (20.6, 22.0):
        for sx, sy, L_, rot in ((0, -1, 6.9, 0), (0, 1, 6.9, 0), (-1, 0, 2.7, 90), (1, 0, 2.7, 90)):
            v, q, t = K.stone((L_, 0.26, 0.55), r, b=0.05, inset=0.1, seg=(8, 1, 1), amount=0.02, chips=1, deep=0.06)
            g.add(move(v, T(sx * 3.36, sy * 1.22, zz) @ R('Z', rot)), q, t, 'iron', tint=0.8)
        for sx in (-2.6, -1.3, 0, 1.3, 2.6):
            v, q, _, _, _ = K.lathe([(0.20, 0), (0.19, 0.08), (0.10, 0.15), (0.0, 0.17)], 10)
            g.add(move(v, T(sx, -1.34, zz) @ R('X', 90)), q, None, 'iron', tint=0.9)
    K.put(g.mesh('arena.collar'), 'arena.collar', c, M)
    climbed(c, r, M)
    turn = math.degrees(math.atan2(WIND[1], WIND[0])) - 90
    for k, (zz, x_, ln, wd, col) in enumerate(((26.6, 0.9, 15.0, 0.62, 'cloth_red'), (35.0, -0.6, 11.0, 0.5, 'cloth_red'), (27.4, -0.8, 9.5, 0.44, 'cloth_red'), (34.6, 0.7, 7.5, 0.4, 'cloth_red'), (21.8, 3.3, 8.5, 0.42, 'cloth_red'))):
        o = (M @ [x_, -1.0, zz, 1])[:3]
        g = A.streamer_long(k + 3, ln, wd, lift=(26 + 5 * k, 14 + 6 * k), wave=0.42, mat=col, drop=22.0, tint=r.uniform(0.9, 1.35))
        K.put(g.mesh(f'arena.strip{k}'), 'arena.strip', c, T(*o) @ R('Z', turn + r.normal(0, 10)) @ T(0, 0, -22.0))
    return M


def scroll_line(kind, w, h):
    """Lines of a cloud scroll in a field w wide and h high round the origin, each [points, half its thickness]."""
    def curl(cx, cy, r0, turns, a0, hand, n=30):
        t = np.linspace(0, 1, n)
        a = math.radians(a0) + hand * turns * TAU * t
        rr = r0 * (1 - 0.85 * t ** 0.8)
        return np.stack([cx + np.cos(a) * rr, cy + np.sin(a) * rr], 1)
    t = np.linspace(-0.5, 0.5, 22)
    lines = [(curl(-0.20 * w, 0.06 * h, 0.30 * h, 1.6, 200, -1), 0.062), (curl(0.14 * w, -0.03 * h, 0.23 * h, 1.45, -20, 1), 0.052), (curl(0.385 * w, 0.14 * h, 0.13 * h, 1.25, 190, -1), 0.042)]
    lines += [(np.stack([t * w, -0.34 * h + 0.06 * h * np.sin(t * TAU * 1.5)], 1), 0.045), (np.stack([np.linspace(-0.48, -0.30, 8) * w, np.linspace(0.36, 0.26, 8) * h], 1), 0.04), (np.stack([np.linspace(-0.02, 0.30, 12) * w, 0.33 * h + 0.05 * h * np.sin(np.linspace(0, math.pi, 12))], 1), 0.042)]
    return lines


def dress_guard(g, r, forged):
    """What smiths laid on the guard: a rope of iron round each field, a cloud scroll of bronze let in inside it, worn down where
    hands and weather got at it, and a rivet every half metre. All of it the size of a man or less."""
    flare = lambda x: 1 + 0.26 * smooth(0.55, 0.96, np.abs(x) / 6.5) - 0.05 * smooth(0.965, 1.0, np.abs(x) / 6.5)
    middle = lambda x: 25.0 - 0.35 * (np.abs(x) / 6.5) ** 2

    def laid(line, w, sd, worn=True, mat='steel'):
        """line: x along the guard and height over its middle at flare 1."""
        p = np.stack([line[:, 0], sd * (1.30 * flare(line[:, 0]) + 0.012), middle(line[:, 0]) + line[:, 1] * flare(line[:, 0])], 1)
        ends_ = np.clip(np.sin(np.linspace(0.10, 0.94, len(p)) * math.pi) * 1.5, 0.35, 1)
        k = smooth(-0.55, 0.05, noise(p * 0.9 + 3, 71)) if worn else 1
        p[:, 1] -= sd * w * ends_ * (1 - k) * 0.85
        v, q, t, _, _ = K.tube(p, w * ends_, 6)
        top = np.clip((np.abs(v[:, 1]) - 1.30 * flare(v[:, 0])) / w, 0, 1)
        if mat == 'bronze':      # let in and rubbed bright: it has to be read in the shade, like the two characters
            g.add(v, q, t, mat, tint=(1.0 + 0.7 * top * (0.4 + 0.6 * noise(v * 1.7, 67)))[:, None] * np.array([1.25, 1.0, 0.72]), grow=0.25 * smooth(0.2, 0.5, K.fbm(v * [1.3, 1, 0.8], 68, 3)))
            return
        g.add(v, q, t, 'steel', tint=forged(v, 66, 0.55 * top * (0.5 + 0.5 * noise(v * 1.7, 67)), v[:, 0] * 0), grow=0.55 * smooth(0.15, 0.45, K.fbm(v * [1.3, 1, 0.8], 68, 3)) * (1 - top))
    for sd in (-1, 1):
        for s in (-1, 1):
            for line, w in scroll_line('cloud', 2.35, 1.72):
                line = line.copy()
                line[:, 0] = s * (line[:, 0] + 4.32)
                laid(line, w * 1.2, sd, mat='bronze')
            for y in (-0.86, 0.86):
                laid(np.stack([s * np.linspace(3.02, 6.05, 26), np.full(26, y)], 1), 0.036, sd, False)
            for x in (3.05, 5.98):
                laid(np.stack([np.full(12, s * x), np.linspace(-0.84, 0.84, 12)], 1), 0.036, sd, False)
            for x in np.arange(3.3, 6.1, 0.52):
                for y in (-0.72, 0.72):
                    if r.random() < 0.10:
                        continue       # sheared off
                    v, q, _, _, _ = K.lathe([(0.085, -0.02), (0.08, 0.035), (0.045, 0.068), (0.0, 0.075)], 8)
                    g.add(move(v, T(s * x, sd * 1.30 * float(flare(np.array(x))), float(middle(np.array(x)) + y * flare(np.array(x)))) @ R('X', 90 if sd < 0 else -90)), q, None, 'steel', tint=0.16 + 0.10 * r.random())
        for x in np.arange(-1.55, 1.6, 0.62):
            for dz in (-0.98, 0.98):
                v, q, _, _, _ = K.lathe([(0.075, -0.02), (0.07, 0.03), (0.04, 0.06), (0.0, 0.065)], 8)
                g.add(move(v, T(x, sd * 1.30, 25 + dz) @ R('X', 90 if sd < 0 else -90)), q, None, 'steel', tint=0.2)


def pommel(g, r, forged, zt):
    """The block at the end of the grip, built as a smith builds one: a foot plate, the block with sunk faces and a cloud on
    each, a band riveted round it, a cap plate beaten over the end."""
    def plate(size, z0, seed, taper=0.0, chip=0.14, edge=0.045, cell=0.20):
        v, q = K.carve(size, seed, cell=cell, edge=edge, chip=chip, rough=0.014, bend=lambda v: v * np.stack([1 - taper * (v[:, 2] / size[2] + 0.5), 1 - taper * (v[:, 2] / size[2] + 0.5), v[:, 2] * 0 + 1], 1))
        far_ = np.sort(np.abs(v) / (np.array(size) / 2), axis=1)
        # Hammer marks: each hand's breadth its own grey.
        cell_ = np.floor(v / 0.42 + 0.35 * noise(v * 1.3, seed)[:, None]) @ [12.9, 78.2, 37.7]
        shade = np.modf(np.abs(np.sin(cell_) * 437.5))[0]
        w = v + [0, 0, z0]
        g.add(w, q, None, 'steel', tint=forged(w, seed, 0.75 * smooth(0.86, 0.985, far_[:, 1]) * (0.45 + 0.55 * noise(w * 1.7, 52)) + 0.10 * shade, v[:, 0] * 0) * (0.7 + 0.6 * shade)[:, None], grow=0.8 * smooth(0.12, 0.34, K.fbm(w * [0.9, 0.9, 0.5], seed + 1, 3)) * (1 - smooth(0.9, 1.0, far_[:, 1])))
    plate((3.0, 2.15, 0.36), zt + 0.34, 171, chip=0.10)
    plate((2.86, 2.02, 1.78), zt + 1.36, 172, taper=0.10, chip=0.17, edge=0.06)
    plate((2.98, 2.14, 0.30), zt + 0.86, 173, chip=0.06, edge=0.035)
    plate((3.02, 2.18, 0.42), zt + 2.42, 174, taper=0.16, chip=0.18)
    plate((1.7, 1.15, 0.26), zt + 2.72, 175, taper=0.2, chip=0.08)
    for sd in (-1, 1):
        for line, w in scroll_line('cloud', 2.0, 1.05):
            p = np.stack([line[:, 0], np.full(len(line), sd * 0.955), zt + 1.62 + line[:, 1]], 1)
            v, q, t, _, _ = K.tube(p, w * 0.8 * np.clip(np.sin(np.linspace(0.1, 0.94, len(p)) * math.pi) * 1.5, 0.35, 1), 6)
            g.add(v, q, t, 'bronze', tint=np.array([1.25, 1.0, 0.72]) * 1.2)
        for x in (-1.25, -0.75, -0.25, 0.25, 0.75, 1.25):
            v, q, _, _, _ = K.lathe([(0.085, -0.02), (0.08, 0.035), (0.045, 0.07), (0.0, 0.08)], 8)
            g.add(move(v, T(x, sd * 1.07, zt + 0.86) @ R('X', 90 if sd < 0 else -90)), q, None, 'steel', tint=0.2 + 0.1 * r.random())


def climbed(c, r, M):
    """What tells how large it is: a bamboo ladder somebody lashed to the blade, a kite's nest on the guard, and the paper
    and cloth slips that people climbed up to tie on."""
    g = Geo()
    x0, zs = -1.72, (0.9, 10.6, 20.1)
    y = lambda z: -1.30 - 0.05 * np.sin(np.asarray(z) * 0.6)
    for part, (a, b) in enumerate(((zs[0], zs[1] + 0.5), (zs[1] - 0.5, zs[2]))):
        dx, dy = 0.05 * part, -0.10 * part
        for s in (-1, 1):
            t = np.linspace(a, b, 16)
            p = np.stack([x0 + dx + s * (0.27 - 0.03 * (t - a) / (b - a)) + 0.02 * noise(np.stack([t, t * 0 + s, t * 0], 1), 5), y(t) + dy, t], 1)
            v, q, tr, uv, ut = K.tube(p, 0.042, 6)
            g.add(v, q, tr, 'bamboo', uv, ut, tint=0.95)
        for z in np.arange(a + 0.3, b - 0.1, 0.40):
            if r.random() < 0.05:
                continue            # a rung that broke
            tilt = r.normal(0, 0.03)
            p = np.array([[x0 + dx - 0.35, y(z) + dy - 0.035, z - tilt], [x0 + dx + 0.35, y(z) + dy - 0.035, z + tilt]])
            v, q, tr, uv, ut = K.tube(np.linspace(p[0], p[1], 3), 0.026, 5)
            g.add(v, q, tr, 'bamboo', uv, ut, tint=0.85)
    for z in (4.2, 10.4, 15.6, 19.8):      # ropes that hold it, right round the blade
        for s in (-1, 1):
            v, q, _, _, _ = K.lathe([(0.075, -0.09), (0.085, 0), (0.075, 0.09)], 8)
            g.add(v + [x0 + s * 0.26, float(y(z)) - 0.02, z], q, None, 'rope', tint=0.8)
        v, q, t, uv, ut = K.tube(np.array([[-3.12, -0.75, z + 0.1], [-2.2, -1.12, z + 0.03], [x0, -1.38, z], [0.0, -1.14, z + 0.02], [2.4, -1.12, z + 0.06], [3.14, -0.7, z + 0.12]]), 0.030, 5)
        g.add(v, q, t, 'rope', uv, ut, tint=0.75)
    # The nest: a hundred sticks in the corner between guard and grip.
    at = np.array([-1.95, -0.25, 26.22])
    for k in range(110):
        a = r.uniform(0, TAU)
        rad = r.uniform(0.38, 0.92)
        h = 0.10 + 0.42 * r.random() * (rad > 0.5)
        o = at + [math.cos(a) * rad, math.sin(a) * rad * 0.82, h]
        d = unit(np.array([-math.sin(a), math.cos(a), r.normal(0.02, 0.22)]) + 0.45 * np.array([math.cos(a), math.sin(a), 0]) * r.normal(0, 1))
        l = r.uniform(0.35, 0.85)
        v, q, _, uv, _ = K.tube(np.array([o - d * l, o + [0, 0, 0.03], o + d * l]), np.array([0.018, 0.022, 0.008]), 4, caps=False)
        g.add(v, q, None, 'bark_old', uv, tint=(0.8 + 0.7 * r.random()) * np.array([1.0, 0.9, 0.78]))
    K.put(g.mesh('arena.ladder'), 'arena.ladder', c, M)
    # Slips: strips of red cloth and yellow paper on the collar, the rungs and the guard's lower edge.
    g = Geo()
    for k in range(104):
        kind = r.choice(3, p=(0.50, 0.12, 0.38))
        if kind == 0:
            o = np.array([r.uniform(-3.2, 3.2), -1.40, r.choice([20.33, 21.72])])
        elif kind == 1:
            x_ = r.uniform(2.9, 6.1) * r.choice([-1, 1])
            o = np.array([x_, -1.12 - 0.25 * smooth(0.55, 0.96, abs(x_) / 6.5), 23.85 - 0.33 * (abs(x_) / 6.5) ** 2 - 0.26 * smooth(0.55, 0.96, abs(x_) / 6.5)])
        else:
            o = np.array([x0 + r.uniform(-0.3, 0.35), -1.46, r.uniform(2.5, 19.8)])
        ln, wd = r.uniform(0.45, 1.15), r.uniform(0.10, 0.18)
        side = unit(np.array([1, r.normal(0, 0.5), 0]))
        lean = np.array([0.35 + 0.2 * r.random(), -0.05, 0]) * r.uniform(0.2, 0.9)
        t = np.linspace(0, 1, 5)
        cen = o + np.outer(t, [0, 0, -ln]) + np.outer(t ** 1.6, lean) + np.outer(0.05 * np.sin(t * 5 + k), side[[1, 0, 2]])
        v = np.concatenate([cen - side * wd / 2, cen + side * wd / 2])
        i = np.arange(4)
        q = np.stack([i, i + 5, i + 6, i + 1], 1)
        g.add(v, q, None, 'cloth_red' if r.random() < 0.66 else 'old_paper', tint=r.uniform(1.2, 1.9), soak=np.tile(0.4 * t ** 1.5, 2))
    K.put(g.mesh('arena.stripslips'), 'arena.stripslips', c, M)


def wound(c, bank, M):
    """The rock where the blade went in: slabs thrown up all round it, rubble, old swords people planted there."""
    r = rng('wound', 4)
    # The crown: plates of the rock's own skin, metres thick, that the blow turned up round the blade like broken ice.
    # In front they lie low, so that one sees iron go into stone.
    plates = []
    for k in range(5):
        v, q = K.carve((6.6, 1.9, 8.4), 210 + k, cell=0.70, edge=0.09, chip=1.05, rough=0.13)
        # Broken off along a slant, thinner towards the top, no two sides parallel.
        top = v[:, 2] / 8.4 + 0.5
        v = v * np.stack([1 - (0.10 + 0.09 * k) * top, 1 - 0.45 * top, top * 0 + 1], 1)
        v[:, 2] -= smooth(0.55, 1.0, top) * (v[:, 0] * (0.42 if k % 2 else -0.50) + 1.1 + 1.3 * K.fbm(v * [0.8, 0.8, 0], 230 + k, 3))
        plates.append(Geo().add(v, q, None, 'cliff', tint=1.35 + 0.22 * K.fbm(v * 0.7, 240 + k, 3)[:, None] * np.ones(3)).mesh(f'arena.plate{k}'))
    for t, d, lean, up_, s in ((-170, 1.6, 38, 9.6, 1.45), (-146, 2.4, 52, 7.4, 1.25), (-120, 2.6, 56, 4.6, 0.95), (-90, 3.0, 66, 3.0, 0.85), (-60, 2.6, 54, 4.4, 0.92), (-33, 2.2, 50, 7.2, 1.22), (-10, 1.7, 36, 9.8, 1.5),
                               (14, 2.6, 46, 7.6, 1.2), (40, 1.6, 34, 6.4, 1.1), (72, 1.4, 40, 5.6, 1.0), (104, 1.4, 36, 5.8, 1.05), (138, 1.6, 40, 6.6, 1.1), (166, 3.0, 48, 7.0, 1.2),
                               (-172, 7.4, 60, 4.2, 0.95), (-134, 6.2, 72, 2.2, 0.80), (-46, 5.8, 70, 2.4, 0.8), (-6, 7.2, 57, 4.6, 0.95), (24, 6.0, 60, 3.2, 0.8)):
        a = math.radians(t)
        x, y = math.cos(a) * (3.1 + d), math.sin(a) * (1.5 + d)
        m = T(*SWORD) @ T(x, y, 0) @ R('Z', math.degrees(math.atan2(y * 1.5 - 3.6, x)) - 90 + r.normal(0, 7)) @ R('X', -lean + r.normal(0, 4)) @ R('Y', r.normal(0, 7)) @ T(0, 0, up_ - 4.2 * s) @ S(s * 0.92 * r.uniform(0.85, 1.15), s, s)
        K.put(plates[int(r.integers(5))], 'arena.plate', c, BASE @ m, K.tone(r, 0.07, 0.02))
    big = [Q.boulder(40 + k, 1.0, 0.62, res=14, rough=0.24) for k in range(5)]
    for g in big:
        g.mr = [np.full_like(m, K.NAMES.index('cliff')) for m in g.mr]
        g.mq = [np.full_like(m, K.NAMES.index('cliff')) for m in g.mq]
    big = [g.mesh(f'arena.shard{k}') for k, g in enumerate(big)]
    for k in range(26):
        t = k / 26 * TAU * 2.0 + r.normal(0, 0.10)
        ring = 0 if k < 6 else 1
        d = (5.6 if not ring else 7.0) + r.uniform(-0.4, 1.8)
        s = (r.uniform(2.6, 4.6) if not ring else r.uniform(1.2, 2.8))
        x, y = math.cos(t) * d * 1.15, math.sin(t) * d * 0.72
        # Each slab leans away from the wound, its broken end up.
        m = T(*SWORD) @ T(x, y, 0.1 if ring else 0.35) @ R('Z', math.degrees(math.atan2(y, x))) @ R('Y', -r.uniform(18, 58) if not ring else r.uniform(-25, 15)) @ R('Z', r.uniform(-25, 25)) @ S(s * 1.25, s * r.uniform(0.7, 1.1), s * r.uniform(0.55, 0.9))
        K.put(big[int(r.integers(5))], 'arena.shard', c, BASE @ m, K.tone(r, 0.10, 0.03))
    small = [Q.boulder(60 + k, 1.0, 0.7, res=6, rough=0.22).mesh(f'arena.rubble{k}') for k in range(4)]
    for _ in range(150):
        t, d = r.uniform(0, TAU), 5.5 + abs(r.normal(0, 4.0))
        x, y = math.cos(t) * d * 1.1, math.sin(t) * d * 0.8
        if y > 6 or math.hypot(x, y + 40) < 31.6 and r.random() < 0.7:
            continue
        s = 0.18 + 0.7 * r.random() ** 3
        K.put(small[int(r.integers(4))], 'arena.rubble', c, BASE @ T(*SWORD) @ T(x, y, 0.05) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 20)) @ S(s), K.tone(r, 0.14, 0.04))
    # Swords left by those who lost here.
    blades = []
    for k in range(4):
        g = Geo()
        L_ = 1.15
        v = np.array([[-0.03, 0, -0.35], [0, 0.008, -0.35], [0.03, 0, -0.35], [0, -0.008, -0.35], [-0.034, 0, L_ - 0.35], [0, 0.009, L_ - 0.35], [0.034, 0, L_ - 0.35], [0, -0.009, L_ - 0.35]])
        i = np.arange(4)
        g.add(v, np.stack([i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4], 1)[:, ::-1], None, 'iron', tint=1.1)
        v, q, t, _, _ = K.rbox((0.22, 0.05, 0.035), 0.01, 0)
        g.add(v + [0, 0, L_ - 0.34], q, t, 'bronze')
        v, q, t, uq, ut = K.tube([[0, 0, L_ - 0.34], [0, 0, L_ - 0.1]], 0.019, 6)
        g.add(v, q, t, 'rope' if k % 2 else 'timber_dark', uq, ut)
        v, q, _, _, _ = K.lathe([(0.0, -0.03), (0.035, -0.01), (0.03, 0.03), (0, 0.045)], 7)
        g.add(v + [0, 0, L_ - 0.08], q, None, 'bronze')
        blades.append(g.mesh(f'arena.old{k}'))
    for _ in range(46):
        t, d = r.uniform(math.pi, TAU), r.uniform(5.5, 10.5)
        m = T(*SWORD) @ T(math.cos(t) * d * 1.3, math.sin(t) * d * 0.75, 0.05) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 13)) @ R('Y', r.normal(0, 13)) @ S(r.uniform(0.95, 1.5))
        K.put(blades[int(r.integers(4))], 'arena.old', c, BASE @ m, K.tone(r, 0.15, 0.06))


def chains(c, M):
    r = rng('chains', 6)
    links = [A.big_link(seed=k).mesh(f'arena.link{k}') for k in range(3)]
    ring = Geo()
    a = np.linspace(0, TAU, 25)
    v, q, t, _, _ = K.tube(np.stack([np.cos(a) * 1.25, a * 0, np.sin(a) * 1.25], 1), 0.27, 10, False)
    ring.add(v, q, t, 'iron')
    v, q = K.carve((3.0, 2.6, 2.3), 91, cell=0.4, edge=0.10, chip=0.35, rough=0.05)
    block = Geo().add(v, q, None, 'step', tint=0.82).mesh('arena.anchor')
    ring = ring.mesh('arena.ring')
    up = lambda x, y, z: (INV @ M @ [x, y, z, 1])[:3]
    ends = [((-3.6, 0, 21.4), (-24.5, 25.0, 0.7), 4.2), ((3.6, 0, 21.4), (23.6, 28.6, 0.5), 3.4), ((-3.2, -1.3, 20.6), (-10.5, 34.6 - 5.2, 0.7), 1.9), ((3.2, 1.3, 20.6), (18, 47.0, 0.4), 2.5), ((-3.2, 1.3, 20.6), (-17, 48.5, 0.2), 2.6)]
    for top, foot, sag in ends:
        a_, b_ = up(*top), np.array(foot)
        d = unit((a_ - b_) * [1, 1, 0])
        face = math.degrees(math.atan2(d[1], d[0]))
        K.put(block, 'arena.anchor', c, BASE @ T(*(b_ - d * 1.0)) @ R('Z', face + 90 + r.normal(0, 6)) @ R('X', r.normal(0, 3)), K.tone(r, 0.08, 0.03))
        K.put(ring, 'arena.ring', c, BASE @ T(*(b_ + d * 0.7 + UP * 0.9)) @ R('Z', face + 90) @ R('X', -28))
        A.lay_chain(links, 'arena.link', c, A.hang(a_, b_ + d * 1.4 + UP * 1.7, sag, 1.80), r, m0=BASE)
    # One tore long ago: it hangs down the blade and lies across the floor to where it fell.
    a_ = up(2.0, -1.55, 20.4)
    p = [a_ - UP * 1.8 * k + [0.03 * k, -0.06 * k, 0] for k in range(11)]
    A.lay_chain(links, 'arena.link', c, np.array(p), r, m0=BASE)
    line = A.smooth_line([(6.5, 33.5, 0.45), (9.5, 29.5, 0.42), (8.5, 25.5, 0.42), (12.5, 22.5, 0.42), (17.5, 23.5, 0.42), (21, 21, 0.42)], 1.72)
    A.lay_chain(links, 'arena.link', c, line, r, m0=BASE, twist=16)


def inscription(c):
    """重劍無鋒 大巧不工: cut into a standing rock beside the sword, filled with old cinnabar."""
    r = rng('stele', 12)
    g = Geo()
    res = 26
    L = np.array([3.1, 1.5, 6.3])
    ln = np.linspace(-1, 1, res + 1)
    vs, qs, k = [], [], 0
    for a in range(3):
        for s in (-1, 1):
            U_, W_ = np.meshgrid(ln, ln, indexing='ij')
            p = np.zeros((U_.size, 3))
            p[:, a], p[:, (a + 1) % 3], p[:, (a + 2) % 3] = s, U_.ravel(), W_.ravel()
            i = np.arange(U_.size).reshape(U_.shape) + k
            q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            vs.append(p)
            qs.append(q if s > 0 else q[:, ::-1])
            k += U_.size
    v, q = np.concatenate(vs), np.concatenate(qs)
    _, first, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    v, q = v[first], inv.reshape(-1)[q]
    d = v / np.linalg.norm(v, axis=1, keepdims=True)
    b = d * (1 / np.max(np.abs(d), axis=1, keepdims=True)) ** 0.80
    b = b * (1 + 0.13 * K.fbm(d * 1.7, 77, 4)[:, None])
    p = b * L
    p[:, 0] *= 1 - 0.20 * smooth(0, 1, b[:, 2])
    for _ in range(9):
        nn = unit(r.normal(0, 1, 3) * [1, 0.7, 0.5])
        h = r.uniform(0.86, 0.98) * np.max(p @ nn)
        p = p - np.outer(np.maximum(p @ nn - h, 0) * 0.92, nn)
    p = p + d * (0.10 * K.fbm(d * 7, 78, 3))[:, None]
    # The face was cut flat before the words were.
    y0 = -1.22
    inside = (np.abs(p[:, 0]) < 2.45) & (np.abs(p[:, 2] - 0.2) < 5.3) & (p[:, 1] < y0 + 0.5)
    p[inside, 1] = y0 + 0.03 * K.fbm(p[inside] * [1, 0, 1], 79, 3)
    g.add(p, q, None, 'boulder', tint=1.45, grow=np.clip(0.05 + 0.5 * K.fbm(p * 0.5, 80, 3), 0, 1))
    n = 40
    t = np.arange(n) / n * TAU
    e = 1 + 0.05 * noise(np.stack([np.cos(t) * 2, np.sin(t) * 2, t * 0], 1), 82)
    ox = np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.42 * 2.42 * e
    oz = np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.42 * 5.0 * e + 0.2
    rings = [np.stack([ox * k, t * 0 + y0 - d, (oz - 0.2) * k + 0.2], 1) for k, d in ((1.0, -0.10), (0.97, 0.02), (0.5, 0.028))]
    fv = np.concatenate(rings + [[[0, y0 - 0.028, 0.2]]])
    fv[:, 1] += 0.018 * K.fbm(fv * [1.3, 0, 1.3], 83, 3)
    i = np.arange(n)
    j = (i + 1) % n
    g.add(fv, np.concatenate([np.stack([i + n * k, j + n * k, j + n * k + n, i + n * k + n], 1) for k in (0, 1)]), np.stack([i + 2 * n, j + 2 * n, i * 0 + 3 * n], 1), 'marble', tint=(0.84 + 0.34 * K.fbm(fv * [0.8, 0, 0.35], 84, 3))[:, None] * [1, 0.98, 0.94], grow=np.clip(0.7 * K.fbm(fv * [0.6, 0, 0.6], 85, 3), 0, 1))
    for col, words in ((1.12, '重劍無鋒'), (-1.12, '大巧不工')):
        for j, ch in enumerate(words):
            v, t = K.glyph(ch, 2.02, 0.05, 0.0, NOTO, 2)
            n = Geo()
            g.add(v + [col + r.normal(0, 0.02), y0 - 0.062, 3.85 - j * 2.42], None, t, 'carved_red', tint=np.array([2.0, 1.5, 1.4]))
    # On the open rim before the chain, turned to the hold: nothing stands between the words and the visitor.
    m = BASE @ T(15.0, 29.0, 6.9) @ R('Z', -11) @ R('X', -4) @ R('Y', 3) @ S(1.34)
    K.put(g.mesh('arena.words'), 'arena.words', c, m, lit=True)


# ---------------------------------------------------------------- roofs, shared by the gate and the pavilions
def square_pavilion(c, tiles, seed=3):
    """A small open hall on four posts with a pointed roof, floor at z 0, front towards -y. Returns its parts."""
    r = rng('judges', seed)
    c0 = K.coll('tmp.pavilion')
    g = Geo()
    hw, hc, zt = 5.3, 3.3, 3.9

    def beam(a, b, w, h, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, w, h, r, **kw)
        g.add(v, q, t, mat, uq, ut, tint=K.tone(r, 0.1, 0.04))
    cor = np.array([[-hc, -hc], [hc, -hc], [hc, hc], [-hc, hc]])
    for x, y in cor:
        v, q, _, _, _ = K.lathe([(0.44, -0.1), (0.45, 0.06), (0.36, 0.10), (0.42, 0.2), (0.33, 0.28), (0.0, 0.29)], 18)
        g.add(K.wear(v, (0.8, 0.8, 0.4), r, 0.008, 1, 0.05, 5) + [x, y, 0], q, None, 'carved')
        s = np.linspace(0, 1, 6)[:, None]
        v, q, t, uq, ut = K.tube(np.array([x, y, 0.26]) * (1 - s) + np.array([x * 0.985, y * 0.985, zt]) * s, 0.23 - 0.03 * s[:, 0] ** 2, 14)
        g.add(v, q, t, 'timber_red', uq, ut, tint=0.95)
    for k in range(4):
        a, b = np.append(cor[k], 0), np.append(cor[(k + 1) % 4], 0)
        u = unit(b - a)
        o = np.array([u[1], -u[0], 0])
        beam(a + UP * (zt - 0.2), b + UP * (zt - 0.2), 0.17, 0.36, 'timber_paint', over=0.3, sag=0.02)
        beam(a + UP * (zt + 0.08), b + UP * (zt + 0.08), 0.32, 0.14, 'timber_dark', over=0.34)
        beam(a + UP * (zt - 0.95), b + UP * (zt - 0.95), 0.10, 0.15, 'timber_red')
        for i in range(1, 13):
            p = a + (b - a) * i / 13
            v, q, t, uq, ut = K.bar(p + UP * (zt - 0.88), p + UP * (zt - 0.38), 0.04, 0.04, r=r)
            g.add(v, q, t, 'timber_dark', uq, ut)
        if k:      # railed on three sides
            beam(a + UP * 0.95, b + UP * 0.95, 0.10, 0.11, 'timber_red')
            beam(a + UP * 0.25, b + UP * 0.25, 0.08, 0.10, 'timber_red')
            for i in range(1, 22):
                p = a + (b - a) * i / 22
                v, q, t, uq, ut = K.bar(p + UP * 0.28, p + UP * 0.92, 0.045, 0.045, r=r)
                g.add(v, q, t, 'timber_red', uq, ut)
    # A long table and stools for the three judges.
    beam([-1.7, 0.6, 0.86], [1.7, 0.6, 0.86], 0.72, 0.10, 'timber_dark')
    for x in (-1.4, 1.4):
        beam([x, 0.6, 0.0], [x, 0.6, 0.82], 0.5, 0.12, 'timber_dark', up=(1, 0, 0))
    for x in (-1.1, 0, 1.1):
        v, q, _, _, _ = K.lathe([(0.20, 0), (0.26, 0.1), (0.27, 0.35), (0.22, 0.46), (0.0, 0.47)], 14)
        g.add(v + [x, 1.5, 0], q, None, 'carved')
    K.put(g.mesh(f'arena.hall{seed}'), 'arena.hall', c0)
    rf = Q.Roof(cor / hc * hw, zt + 0.5, 3.5, [hw] * 4, seed=seed, lift=0.75, push=0.30, curve=0.55, reach=2.6)
    Q.lay_roof(rf, c0, 'arena.hallroof', tiles, pitch=0.44, step=0.54, gone=0.025, slip=0.05, tint=(1.0, 1.0, 1.0), beasts=2)
    Q.under_roof(rf, c0, 'arena.hallroof', 1.7, spacing=0.36)
    g = Geo()
    v, q, _, _, _ = K.lathe([(0.55, -0.35), (0.52, 0.0), (0.38, 0.06), (0.52, 0.2), (0.30, 0.34), (0.42, 0.52), (0.40, 0.66), (0.18, 0.78), (0.28, 0.92), (0.16, 1.1), (0.05, 1.22), (0.0, 1.5)], 18)
    g.add(v + [0, 0, zt + 0.5 + 3.45], q, None, 'gilt', tint=0.9)
    K.put(g.mesh('arena.hallknob'), 'arena.hallknob', c0)
    br = Q.bracket(9, 2).mesh('arena.bracket')
    for k in range(4):
        a, b = cor[k], cor[(k + 1) % 4]
        o = math.degrees(math.atan2(*(a + b)[1::-1])) - 90
        for i, t in enumerate((0, 0.25, 0.5, 0.75)):
            p = a + (b - a) * t
            K.put(br, 'arena.bracket', c0, T(p[0], p[1], zt + 0.15) @ R('Z', o - (45 if i == 0 else 0)) @ S(1.1), K.tone(r, 0.12, 0.05))
    objs = [o for o in c0.objects]
    for o in objs:
        if 'lit' in o:
            del o['lit']
    return c0, objs


def judges(c, bank, tiles, meta):
    """Three tiers of worn stone seats round the right side, and on the last the three pavilions."""
    r = rng('tier', 7)
    a0, a1 = math.radians(-48), math.radians(48)
    rises = [(35.2, 0.95), (37.6, 1.9), (40.0, 2.85)]
    beds = Geo()
    for rad, z in rises:
        n = int((a1 - a0) * rad / 1.42)
        for i in range(n):
            t = a0 + (i + 0.5) / n * (a1 - a0)
            if min(abs(t - math.radians(k)) for k in (-15.5, 15.5)) < 1.15 / rad:
                continue
            for zz, h in ((z - 0.24, 0.46), (z - 0.70, 0.47)):
                m = T(math.cos(t) * (rad + 0.35), math.sin(t) * (rad + 0.35), zz + r.normal(0, 0.012)) @ R('Z', math.degrees(t) - 90 + r.normal(0, 0.7)) @ R('X', r.normal(0, 0.8))
                bank.put('seat', BASE @ m, (1.42 * (rad + 0.35) / rad - 0.02, 0.85, h), r, K.tone(r, 0.13, 0.04))
    # The ground of each tier: slabs in rings.
    g = Geo()
    for (rad, z), depth in zip(rises, (1.7, 1.7, 6.6)):
        A.ring_slabs(g, r, rad + 0.72, rad + 0.7 + depth, z, deep=1.0, long=(1.1, 2.0), mat='paving', turn=(a0, a1), broken=0.12)
        t = np.linspace(a0, a1, 40)
        v = np.concatenate([np.stack([np.cos(t) * q, np.sin(t) * q, t * 0 + z - 0.05], 1) for q in (rad + 0.3, rad + 0.7 + depth)])
        i = np.arange(39)
        g.add(v, np.stack([i, i + 40, i + 41, i + 1], 1), None, 'soil', tint=0.6)
    K.put(g.mesh('arena.tier'), 'arena.tier', c, BASE, lit=True)
    # Aisles.
    for deg in (-15.5, 15.5):
        for k in range(15):
            q = 34.4 + k * 0.40
            t = math.radians(deg)
            m = T(math.cos(t) * q, math.sin(t) * q, 0.19 * (k + 1) - 0.25) @ R('Z', deg)
            bank.put('tread', BASE @ m, (0.55, 2.2, 0.5), r, K.tone(r, 0.12, 0.04), half_turn=True)
    # Walls at both ends and behind, that go down into the rock.
    for deg, s in ((-48, -1), (48, 1)):
        t = math.radians(deg)
        for (q0, z), q1 in zip(rises, (37.7, 40.1, 47.2)):
            mid = (q0 + q1) / 2 + 0.2
            m = T(math.cos(t) * mid, math.sin(t) * mid, -1.4) @ R('Z', deg + (180 if s < 0 else 0))
            Q.wall(bank, beds, r, BASE @ m, q1 - q0, z + 1.4, course=0.5, long=(0.8, 1.5), batter=0.02)
    n = 26
    for i in range(n):
        t0, t1 = a0 + i / n * (a1 - a0), a0 + (i + 1) / n * (a1 - a0)
        t = (t0 + t1) / 2
        m = T(math.cos(t) * 47.3, math.sin(t) * 47.3, -7.0) @ R('Z', math.degrees(t) - 90)
        Q.wall(bank, beds, r, BASE @ m, 47.4 * (t1 - t0) + 0.05, 9.85, course=0.62, long=(1.0, 2.0), batter=0.03)
    K.put(beds.mesh('arena.bed'), 'arena.bed', c)
    # The pavilions.
    c0, objs = square_pavilion(c, tiles)
    objs.append(K.put(sign('论剑台', 3.2, 1.15, 0.86).mesh('arena.hallsign'), 'arena.hallsign', c0, T(0, -4.05, 4.05) @ R('X', 10)))
    for i, deg in enumerate((-31, 0, 31)):
        t = math.radians(deg)
        m = BASE @ T(math.cos(t) * 43.6, math.sin(t) * 43.6, 2.86) @ R('Z', deg - 90 + r.normal(0, 1.2)) @ S(0.86 if i != 1 else 0.98)
        made = A.copies(objs, [m], c, r)
        if i == 1:
            lo, hi = A.bounds(made)
            a_, b_ = page(lo), page(hi)
            meta['arena-judges'] = {'center': [round((a_[k] + b_[k]) / 2, 2) for k in range(3)], 'size': [round(abs(a_[k] - b_[k]), 2) for k in range(3)]}
    import bpy
    for o in list(c0.objects):
        bpy.data.objects.remove(o)
    # Rail of stakes and chain round the back of the last tier, and round the open rim of the rock.


def gate(c, bank, tiles):
    """Three bays of old timber at the head of the bridge."""
    r = rng('gate', 9)
    g = Geo()
    m0 = BASE @ T(0, -38.9, 0.05)

    def beam(a, b, w, h, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, w, h, r, **kw)
        g.add(v, q, t, mat, uq, ut, tint=K.tone(r, 0.1, 0.04))
    xs, hs = (-5.0, -2.05, 2.05, 5.0), (3.5, 4.6, 4.6, 3.5)
    for x, h in zip(xs, hs):
        v, q, t = K.stone((0.95, 1.25, 0.95), r, b=0.05, seg=(2, 2, 2), amount=0.02, chips=3, deep=0.08)
        g.add(v + [x, 0, 0.3], q, t, 'carved', tint=0.9)
        s = np.linspace(0, 1, 6)[:, None]
        v, q, t, uq, ut = K.tube(np.array([x, 0, 0.7]) * (1 - s) + np.array([x + r.normal(0, 0.03), 0, h]) * s, 0.27 - 0.03 * s[:, 0], 14)
        g.add(v, q, t, 'timber_red', uq, ut, tint=0.92)
        for sy in (-1, 1):
            beam([x, sy * 1.5, 0.0], [x, sy * 0.2, 2.6], 0.17, 0.2, 'timber_dark', up=(1, 0, 0))
    for (x0, x1, h) in ((-5.0, -2.05, 3.2), (-2.05, 2.05, 4.3), (2.05, 5.0, 3.2)):
        beam([x0, 0, h], [x1, 0, h], 0.22, 0.42, 'timber_paint', over=0.35)
        beam([x0, 0, h - 0.95], [x1, 0, h - 0.95], 0.16, 0.26, 'timber_red', over=0.25)
        for i in range(1, 7):
            x = x0 + (x1 - x0) * i / 7
            v, q, t, uq, ut = K.bar([x, 0, h - 0.84], [x, 0, h - 0.2], 0.06, 0.06, r=r)
            g.add(v, q, t, 'timber_dark', uq, ut)
    K.put(g.mesh('arena.gate'), 'arena.gate', c, m0, lit=True)
    c0 = K.coll('tmp.gate')
    for i, (x, w, z) in enumerate(((0, 5.9, 4.65), (-3.7, 4.1, 3.55), (3.7, 4.1, 3.55))):
        cor = np.array([[x - w / 2, -1.45], [x + w / 2, -1.45], [x + w / 2, 1.45], [x - w / 2, 1.45]])
        rf = Q.Roof(cor, z + 0.42, 1.05, [1.45, 1.45, 1.45, 1.45], seed=20 + i, lift=0.42, push=0.2, curve=0.4, gable=0.72, reach=1.4)
        Q.lay_roof(rf, c0, f'arena.gateroof{i}', tiles, pitch=0.40, step=0.48, gone=0.03, slip=0.06, beasts=2)
        Q.under_roof(rf, c0, f'arena.gateroof{i}', 0.8, spacing=0.34)
        top = z + 0.42 + 1.05
        gr = Geo()
        Q.sweep(gr, [[x - w / 2 + 0.75, 0, top - 0.02], [x - w * 0.2, 0, top - 0.06], [x + w * 0.2, 0, top - 0.06], [x + w / 2 - 0.75, 0, top - 0.02]], Q.RIDGE, 'tile_glaze')
        K.put(gr.mesh(f'arena.gateridge{i}'), f'arena.gateridge{i}', c0)
        end = Q.ridge_end(4, 0.62).mesh(f'arena.gatefish{i}')
        for s in (-1, 1):
            K.put(end, 'arena.gatefish', c0, T(x + s * (w / 2 - 0.72), 0, top + 0.02) @ R('Z', 0 if s < 0 else 180))
    A.copies([o for o in c0.objects], [m0], c, r)
    import bpy
    for o in list(c0.objects):
        bpy.data.objects.remove(o)
    # Read by those who come over the bridge.
    K.put(sign('论剑台', 3.1, 1.12, 0.84, 2).mesh('arena.gatesign'), 'arena.gatesign', c, m0 @ T(0, -0.42, 3.82) @ R('X', 9))
    # The landing: worn slabs from the last plank to the kerb, on a wall that goes down the rock.
    for i in range(3):
        for j in range(15):
            s = (1.95, 1.18, 0.5)
            m = BASE @ T((i - 1) * 2.0 + r.normal(0, 0.03), -48.8 + j * 1.2, -0.22 - 0.05 * max(0, 5 - j) + r.normal(0, 0.015)) @ R('Z', 90 + r.normal(0, 0.8)) @ R('X', r.normal(0, 0.5))
            bank.put('tread', m, (s[1], s[0], s[2]), r, K.tone(r, 0.12, 0.04), half_turn=True)


# ---------------------------------------------------------------- the bridge from the forge
def bridge(c):
    r = rng('bridge', 13)
    # It ends at the rim of the landing the rock keeps level (local y -50.5), not inside it.
    a, b = P(78, 95, -372), (BASE @ [0, -50.5, -0.5, 1])[:3]
    L = np.linalg.norm((b - a)[:2])
    x = unit((b - a) * [1, 1, 0])
    y = np.cross(UP, x)
    sag = 6.4
    zz = lambda t: a[2] + (b[2] - a[2]) * t - 4 * sag * t * (1 - t)
    # It twists a little where the wind has worked on it.
    roll = lambda t: 0.055 * np.sin(t * 9.0) * np.sin(math.pi * t) + 0.03 * np.sin(t * 23 + 1)
    side = lambda t: 0.35 * np.sin(math.pi * t) * np.sin(t * 5 + 0.7)

    def at(t, off=0.0, up=0.0):
        rr = roll(t)
        return a + x * (L * t) + y * (off + side(t)) + UP * (zz(t) - a[2] + off * rr + up)
    # Planks: five kinds, laid across, warped, some gone, some hanging by one end.
    planks = []
    for k in range(6):
        v, q, t, uq, ut = K.timber((0, -1.32, 0), (0, 1.32, 0), 0.27, 0.075, rng('plank', k), seg=3, bevel=0.012, sag=0.02 * (k % 3 - 1), amount=0.012)
        planks.append(Geo().add(v, q, t, 'timber_dark', uq, ut, tint=1.9 if k == 5 else 1.35).mesh(f'arena.plank{k}'))
    n = int(L * 1.02 / 0.31)
    holes = (0.234, 0.41, 0.613, 0.845)
    for i in range(n):
        t = (i + 0.5) / n
        gone = min(abs(t - h) for h in holes) < 0.0032 or r.random() < 0.035
        if gone:
            continue
        p = at(t)
        d = unit(at(min(t + 0.004, 1)) - at(max(t - 0.004, 0)))
        yy = unit(at(t, 1) - at(t, -1))
        m = frame(p, d, yy, np.cross(d, yy)) @ T(r.normal(0, 0.012), r.normal(0, 0.07), 0.05) @ R('Z', r.normal(0, 2.0)) @ R('Y', r.normal(0, 2.5))
        if r.random() < 0.012:
            m = m @ T(0, 1.1, 0) @ R('X', -r.uniform(18, 50)) @ T(0, -1.1, 0)
        K.put(planks[int(r.integers(6))], 'arena.plank', c, m @ S(1, r.uniform(0.92, 1.06), 1), K.tone(r, 0.17, 0.05) * r.choice([1, 1, 1, 0.75, 1.35]))
    # Chains: four under the planks, two on each side for the hands. Links of 40 cm, one mesh for eight of them.
    run = []
    for k in range(2):
        g = Geo()
        for j in range(8):
            v, q = Q.link_geo(0.36, 0.20, 0.030, 9, 5)
            g.add(move(v, T((j - 3.5) * 0.30, 0, 0) @ R('X', 90 * (j % 2) + 45 + r.normal(0, 8))), q, None, 'iron', tint=1 + r.normal(0, 0.12))
        run.append(g.mesh(f'arena.run{k}'))
    lines = [(-0.95, -0.06), (-0.32, -0.08), (0.32, -0.08), (0.95, -0.06), (-1.42, 0.62), (1.42, 0.62), (-1.5, 1.18), (1.5, 1.18)]
    m_ = int(round(L * 1.02 / 2.4))
    for o, h in lines:
        dip = lambda t: 0.10 * abs(math.sin(t * math.pi * m_ / 2)) if h > 0.5 else 0
        for i in range(m_):
            p0, p1 = at(i / m_, o, h - dip(i / m_)), at((i + 1) / m_, o, h - dip((i + 1) / m_))
            f = along(p0, p1)
            f[:3, 3] = (p0 + p1) / 2
            K.put(run[i % 2], 'arena.run', c, f @ S(np.linalg.norm(p1 - p0) / 2.4, 1, 1), K.tone(r, 0.1, 0.04))
    # Ropes that carry the deck from the hand chains; knots; strips of red.
    rope = []
    for k in range(3):
        g = Geo()
        v, q, t, uq, ut = K.tube([[0, 0, 0], [0.02, 0.05, 0.4], [-0.01, 0.10, 0.8], [0, 0.10, 1.26]], 0.022, 5, False)
        g.add(v, q, t, 'rope', uq, ut)
        for zz_ in (0.02, 0.68, 1.22):
            v, q, _, _, _ = K.lathe([(0.0, -0.07), (0.055, -0.03), (0.055, 0.03), (0.0, 0.07)], 6)
            g.add(v + [0, np.interp(zz_, [0, 1.26], [0, 0.10]), zz_], q, None, 'rope')
        rope.append(g.mesh(f'arena.tie{k}'))
    ties = int(L / 1.25)
    for i in range(1, ties):
        for s in (-1, 1):
            if r.random() < 0.10:
                continue
            p = at(i / ties, s * 1.36, 0)
            m = frame(p, x * s, y * s, UP) @ R('Y', r.normal(0, 4))
            K.put(rope[int(r.integers(3))], 'arena.tie', c, m, K.tone(r, 0.14, 0.05))
    strips = [Q.streamer(70 + k).mesh(f'arena.streamer{k}') for k in range(4)]
    blow = math.degrees(math.atan2(WIND[1], WIND[0])) - 90
    for _ in range(26):
        t, s = r.random(), r.choice([-1, 1])
        K.put(strips[int(r.integers(4))], 'arena.streamer', c, T(*at(t, s * 1.5, 1.16)) @ R('Z', blow + r.normal(0, 16)) @ S(r.uniform(0.7, 1.3)), K.tone(r, 0.2, 0.05))
    # The posts at both ends the chains go over, and the stones that hold them down.
    g = Geo()
    for end, sg in ((a, -1), (b, 1)):
        for s in (-1, 1):
            for px, ph in (((0.35, 2.6), (2.0, 1.9)) if sg < 0 else ((2.5, 2.2), (4.3, 1.6))):
                low = 1.6 if sg < 0 else 0.6
                v, q, t = K.stone((0.62, 0.62, ph + low), r, b=0.05, seg=(1, 1, 5), amount=0.03, chips=5, deep=0.10)
                o = end + x * sg * px + y * s * 1.95 + UP * ((ph - low) / 2)
                g.add(move(v, frame(o, x, y, UP) @ R('X', r.normal(0, 2)) @ R('Y', r.normal(0, 2))), q, t, 'step', tint=K.tone(r, 0.08, 0.03))
            for h in (0.62, 1.18):
                f0, f1 = end + y * s * 1.5 + UP * h, end + x * sg * 4.4 + y * s * 2.2 + UP * 0.05
                pts = A.hang(f0, f1, 0.05, 0.30)
                for i in range(len(pts) - 1):
                    v, q = Q.link_geo(0.36, 0.20, 0.030, 9, 5)
                    g.add(move(v, along(pts[i], pts[i + 1]) @ T(0.15, 0, 0) @ R('X', 90 * (i % 2) + 45)), q, None, 'iron')
            v, q = K.carve((1.5, 1.2, 0.95), 95 + s, cell=0.3, edge=0.07, chip=0.2, rough=0.03)
            g.add(move(v, frame(end + x * sg * 4.7 + y * s * 2.2 + UP * 0.2, x, y, UP) @ R('Z', r.normal(0, 8))), q, None, 'step')
        # Slabs one steps on to from the planks.
        for k in range(5 if sg < 0 else 1):
            v, q, t = K.stone((1.0, 3.3, 0.5), r, b=0.03, seg=(1, 3, 1), amount=0.012, chips=2)
            g.add(move(v, frame(end + x * sg * (0.45 + k * 1.02) + UP * (-0.20 + r.normal(0, 0.01)), x, y, UP)), q, t, 'step', tint=K.tone(r, 0.1, 0.03))
        # Lashed beams that keep the chains apart.
        v, q, t, uq, ut = K.timber(end - x * sg * 0.35 - y * 1.7 + UP * -0.2, end - x * sg * 0.35 + y * 1.7 + UP * -0.2, 0.3, 0.3, r)
        g.add(v, q, t, 'timber_dark', uq, ut)
    K.put(g.mesh('arena.heads'), 'arena.heads', c)


def ridge_landing(bank, r):
    way = unit(np.array([-11.3, 36.8]))
    side = np.array([-way[1], way[0]])
    for j in range(6):
        for i in (-1, 0, 1):
            p = way * (33.6 + j * 1.02) + side * i * 1.35
            bank.put('tread', BASE @ T(p[0], p[1], -0.27 + r.normal(0, 0.012)) @ R('Z', math.degrees(math.atan2(way[1], way[0])) + r.normal(0, 0.8)), (1.0, 1.33, 0.5), r, K.tone(r, 0.12, 0.04), half_turn=True)


def ridge(c, bank):
    """Up the knife ridge to the Mission Hall: cut steps, stakes with a chain, a rest half way."""
    r = rng('ridge', 14)
    ridge_landing(bank, r)
    a, b = P(-69, 119.0, -503), P(-118, 140.0, -586)
    # The knife of rock runs straight; the way on it hardly leaves its middle.
    d_ = unit((b - a) * [1, 1, 0])
    y_ = np.cross(UP, d_)
    # The mission's rock stands out over the last thirteen metres of the ridge: the stair is up there before it, on a
    # causeway of laid stone. It ends at the threshold of the mission's paving (mission_plaza.py), plan y -59.
    rise = [(0, 119.72), (0.06, 119.8), (0.10, 121.1), (0.25, 124.4), (0.38, 126.9), (0.50, 129.6), (0.60, 131.7), (0.72, 135.4), (0.85, 139.2), (0.89, 139.56), (0.9075, 139.56)]
    sway_ = [0, 0.1, 0.3, -0.4, -0.2, 0.4, 0.3, -0.3, 0.0, 0.0, 0]
    pts = [np.append((a + (b - a) * t + y_ * o)[:2], h) for (t, h), o in zip(rise, sway_)]
    ln = np.linalg.norm((b - a)[:2])
    for t in np.arange(0.585, 0.90, 1.25 / ln):
        h = np.interp(t, [q[0] for q in rise], [q[1] for q in rise]) - 0.62
        foot = a[2] + (b[2] - a[2]) * t - 1.0
        z = foot
        while z < h - 0.05:
            hh = min(0.62, h - z)
            for s_ in (-1, 1):
                p = a + (b - a) * t + y_ * (0.61 * s_)
                m = frame([p[0], p[1], z + hh / 2], d_, y_, UP) @ R('Z', r.normal(0, 1.0)) @ T(r.normal(0, 0.02), r.normal(0, 0.02), 0)
                bank.put('seat', m, (1.27, 1.24, hh - 0.012), r, K.tone(r, 0.12, 0.04), half_turn=True)
            z += hh
    stake = []
    for k in range(3):
        g = Geo()
        v, q, t = K.stone((0.20, 0.20, 1.35), r, b=0.022, seg=(1, 1, 4), amount=0.014, chips=3, deep=0.05)
        g.add(v + [0, 0, 0.35], q, t, 'step', tint=0.92)
        v, q, _, _, _ = K.lathe([(0.12, 0.90), (0.15, 0.93), (0.15, 1.0), (0.10, 1.05), (0.0, 1.07)], 8)
        g.add(v, q, None, 'step')
        stake.append(g.mesh(f'arena.stake{k}'))
    ch = [Q.chain(80 + k, 2.4, 0.22, 0.15).mesh(f'arena.railchain{k}') for k in range(3)]
    A.stairs(bank, r, pts, width=2.3, post=stake, c=c, chain=ch, every=2.4, deep=0.7)


def main():
    import bpy
    K.fresh()
    os.makedirs(OUT, exist_ok=True)
    groups = {n: K.coll(n) for n in ('ground', 'sword', 'banners', 'judges', 'bridge')}
    bank = K.Bank(groups['ground'], 'arena')
    Q.stones(bank)
    bank.make('kerb', (2.1, 1.15, 0.72), 6, 'step', cell=0.30, edge=0.05, chip=0.20, rough=0.022, drop=[(2, -1)])
    bank.make('seat', (1.42, 0.85, 0.46), 6, 'step', cell=0.24, edge=0.035, chip=0.13, rough=0.016, drop=[(1, 1)])
    bank.make('tread', (0.6, 2.2, 0.5), 6, 'step', cell=0.24, edge=0.035, chip=0.12, rough=0.014, drop=[(2, -1)])
    tiles = Q.tile_set(5)
    # Larger tiles: these roofs are seen from forty metres and more.
    tiles['cover'] = [Q.cover_tile(50 + k, 'tile_grey' if k == 4 else 'tile_glaze', 0.60, 0.125).mesh(f'tile5b.{k}') for k in range(5)]
    tiles['disc'] = Q.eave_disc(0.125).mesh('disc5b')
    meta = {}
    if on('floor'):
        floor(groups['ground'])
        ring_things(groups['ground'], bank)
    M = None
    if on('sword'):
        M = sword(groups['sword'], meta)
        wound(groups['sword'], bank, M)
        chains(groups['sword'], M)
        inscription(groups['sword'])
    if on('banners'):
        banners(groups['banners'], meta)
    if on('judges'):
        bank.c = groups['judges']
        judges(groups['judges'], bank, tiles, meta)
    if on('gate'):
        bank.c = groups['judges']
        gate(groups['judges'], bank, tiles)
    if on('bridge'):
        bank.c = groups['bridge']
        bridge(groups['bridge'])
        ridge(groups['bridge'], bank)
    bpy.context.view_layer.update()
    solid = [o for g in groups.values() for o in g.objects if o.type == 'MESH']
    soft = ('arena.cloth', 'arena.sewn', 'arena.strip', 'arena.sword', 'arena.scars', 'arena.streamer')
    if '--draft' not in ARGS:
        K.bake_masks([o for o in solid if not o.name.startswith(soft)], distance=2.2, samples=64, growth=0.55, drips=0.35)
    for o in solid:
        n = o.name
        if not (o.data.get('keep') or n.startswith(('arena.scars', 'arena.floor', 'arena.words', 'arena.plate', 'arena.heave', 'arena.bronze'))):
            continue
        at = o.data.color_attributes['masks']
        k = np.empty(len(at.data) * 4, np.float32)
        at.data.foreach_get('color', k)
        k = k.reshape(-1, 4)
        if o.data.get('keep'):
            k[:, 0] = 0.7
        elif n.startswith('arena.scars'):
            k[:, 0] = 0.7
        elif n.startswith('arena.words'):
            # Its flat face is kept clean: moss only on the head and the flanks.
            co = np.empty(len(o.data.vertices) * 3, np.float32)
            o.data.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            face = (co[:, 1] < -1.1) & (np.abs(co[:, 0]) < 2.5) & (np.abs(co[:, 2] - 0.2) < 5.1)
            k[:, 0] = np.maximum(k[:, 0], np.where(face, 0.95, 0.8))
            k[face, 2:] *= [0.10, 0.25]
        elif n.startswith(('arena.plate', 'arena.heave')):
            # Broken not long ago, as rock counts: pale fresh faces, hardly any moss.
            k[:, 2] *= 0.25
            if n.startswith('arena.plate'):
                k[:, 1] = 0.9
        elif n.startswith('arena.bronze'):
            k[:, 0] = np.maximum(k[:, 0], 0.75)
            k[:, 2] *= 0.3
        else:
            # Black stone keeps black: the mirror light does not know how much of the sky the rock round it closes off.
            mats = [m.name for m in o.data.materials]
            mi = np.empty(len(o.data.polygons), np.int32)
            o.data.polygons.foreach_get('material_index', mi)
            dark = mats.index('basalt')
            hit = [v for p in o.data.polygons if p.material_index == dark for v in p.vertices]
            k[np.unique(hit), 0] *= 0.30
        at.data.foreach_set('color', k.ravel())
    print('nearest to the flight:', A.path_clearance([o for o in solid if o.name.startswith(('arena.cloth', 'arena.pole', 'arena.sword', 'arena.strip', 'arena.gate', 'arena.link', 'arena.stake', 'arena.hall', 'arena.run', 'arena.words'))], list(range(400, 640, 3)), os.path.join(K.STAGE, 'in', 'terrace', 'camera.json')))
    import export_raw
    for n, g in groups.items():
        objs = [o for o in g.objects if o.type == 'MESH']
        if objs:
            export_raw.write(objs, os.path.join(OUT, f'arena-{n}'))
    old = {}
    f = os.path.join(OUT, 'meta-patch.json')
    if os.path.exists(f):
        old = json.load(open(f))['hotspots']
    json.dump({'hotspots': {**old, **meta}}, open(f, 'w'), indent=1)
    sizes = sorted(((sum(len(p.vertices) - 2 for p in o.data.polygons), o.data.name) for o in {o.data.name: o for o in solid}.values()), reverse=True)
    print('unique', sum(s for s, _ in sizes), sizes[:16])


main()
