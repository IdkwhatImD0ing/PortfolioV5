"""What stands on the plaza: dais and armillary sphere, the eight dragon columns, fires, banners, gates."""
import math

import numpy as np

import formation_floor as F
import kit as K
import parts as Q
import steles_kit as X
import steles_stone as Z
from kit import Geo, R, S, T, TAU, fbm, frame, noise, rng, smooth, tone, unit

UP = np.array([0, 0, 1.0])
MID = np.array([0, 0, 10.6])        # middle of the sphere
SPHERE = 7.2


def dais(c, bank):
    """Three round steps of old white stone, each edge moulded, the top a bronze dial."""
    r = rng('dais', 1)
    g = Geo()
    n = 160
    for k, rad in enumerate(F.DAIS):
        z = 0.5 * k
        lotus = lambda a, i: 1 + 0.004 * abs(math.cos(a * 40)) * (i in (3, 4))
        prof = [(rad - 0.06, z - 0.10), (rad - 0.06, z + 0.08), (rad - 0.13, z + 0.12), (rad - 0.17, z + 0.20), (rad - 0.10, z + 0.32), (rad - 0.02, z + 0.36), (rad, z + 0.40), (rad, z + 0.47), (rad - 0.03, z + 0.5)]
        v, q, _, _, _ = K.lathe(prof, n, fn=lotus)
        v = K.wear(v, (rad * 2, rad * 2, 1), r, 0.012, 26, 0.10, 1.2)
        g.add(v, q, None, 'marble', tint=1.0, grow=0.4 * np.clip(noise(v * 0.6, 3), 0, 1))
        inner = F.DAIS[k + 1] - 0.15 if k < 2 else 7.4
        F.ring_stones(g, r, inner, rad - 0.02, 36 - 4 * k, F.PALE * 0.72, mat='marble', z=z + 0.5, grown=0.15, fine=1.2)
    K.put(g.mesh('formation.dais'), 'formation.dais', c)
    m = Geo()
    F.ring_stones(m, r, 4.3, 7.2, 24, F.DARK, z=1.5, grown=0.05)
    F.ring_stones(m, r, 0.6, 3.2, 12, F.DARK, z=1.5, grown=0.05)
    F.band(m, 7.2, 7.4, 1.4, 1.56, 'bronze', 96, tint=1.2)
    F.band(m, 4.2, 4.32, 1.4, 1.58, 'bronze', 64, tint=1.2)
    F.band(m, 3.18, 3.3, 1.4, 1.58, 'bronze', 64, tint=1.2)
    for k in range(60):
        F.bar(m, k * TAU / 60, 6.95, 0.10 if k % 5 else 0.2, 0.36 if k % 5 else 0.6, 1.5, h=0.03)
    for k in range(28):
        F.bar(m, k * TAU / 28, 5.6, 0.09, 1.9, 1.5, h=0.025)
    v, q, _, _, _ = K.lathe([(0.75, 1.4), (0.75, 1.62), (0.55, 1.75), (0.35, 1.8), (0.0, 1.82)], 28)
    m.add(v, q, None, 'bronze')
    K.put(m.mesh('formation.dial'), 'formation.dial', c)
    # Steps up at the front and the back.
    for s in (-1, 1):
        for k in range(3):
            for j in range(2):
                bank.put('kerb', R('Z', 0 if s < 0 else 180) @ T((j - 0.5) * 1.92, -(F.DAIS[k] + 0.20), 0.5 * k + 0.09), (1.9, 0.56, 0.32), r, tone(r, 0.08, 0.03) * 1.45, half_turn=True)


def hoop(rad, width, thick, marks=0, sides=None, lip=0.05, holes=0):
    """A ring of cast bronze round z: width along z, thick along the radius, raised lips, marks between them."""
    n = sides or max(72, int(rad * 14))
    w, t = width / 2, thick / 2
    prof = [(rad - t, -w), (rad + t, -w), (rad + t + 0.02, -w + 0.012), (rad + t + 0.02, -w + lip), (rad + t - 0.012, -w + lip + 0.015), (rad + t - 0.012, w - lip - 0.015), (rad + t + 0.02, w - lip), (rad + t + 0.02, w - 0.012), (rad + t, w), (rad - t, w), (rad - t - 0.015, w - lip), (rad - t + 0.01, w - lip - 0.02), (rad - t + 0.01, -w + lip + 0.02), (rad - t - 0.015, -w + lip), (rad - t, -w)]
    g = Geo()
    v, q, _, _, _ = K.lathe(prof, n)
    m = len(q) // (len(prof) - 1)
    shiny = np.repeat([k in (1, 2, 7, 8, 9, 13) for k in range(len(prof) - 1)], m)      # the lips are gilded
    g.add(v, q[~shiny], None, 'bronze', tint=1.55)
    g.add(v, q[shiny], None, 'gold_leaf', tint=1.5)
    for k in range(marks):
        a = k * TAU / marks
        h = (width - lip * 2) * (0.92 if k % 10 == 0 else 0.62 if k % 5 == 0 else 0.36)
        for side in (1, -1):
            X.tick(g, R('Z', math.degrees(a)) @ T(rad + side * (t - 0.012), 0, (-w + lip + h / 2) if k % 10 else 0) @ R('Y', 90 * side), (h, 0.05 if k % 10 else 0.10, 0.034), 'gold_leaf', 1.5)
    return g


def sphere(c):
    """The armillary sphere: four dragons carry the horizon ring; inside it turn four cages, each on its own axis."""
    r = rng('sphere', 2)
    # Dragons.
    v, t, _ = X.raw_mesh('mirror_dragon_l')
    v, t = X.thin(v, t, 11000)
    me = X.geo_of(v, t, 'bronze', tint=1.45).mesh('formation.spheredragon')
    for k in range(4):
        a = math.radians(45 + 90 * k)
        p = np.array([math.cos(a), math.sin(a), 0]) * 8.75
        K.put(me, 'formation.spheredragon', c, T(p[0], p[1], 1.46) @ R('Z', math.degrees(a)) @ S(2.06, 2.06, 2.12), tone(r, 0.06, 0.03))
    g = Geo()
    # Fixed: the horizon, a broad flat ring, and the meridian that stands through it.
    H = Geo()
    F.band(H, 7.62, 8.95, -0.16, 0.16, 'bronze', 128, bevel=0.05)
    F.band(H, 7.62, 8.95, -0.17, -0.16, 'bronze', 128, bevel=0.0)
    for k in range(72):
        F.bar(H, k * TAU / 72, 8.62 if k % 6 else 8.5, 0.08 if k % 6 else 0.16, 0.42 if k % 6 else 0.8, 0.15, h=0.03, tint=1.6)
    for i, vv in enumerate(H.v):
        vv[:, 2] -= F.settle(vv[:, 0], vv[:, 1])
    v = np.concatenate([[[math.cos(a) * rr, math.sin(a) * rr, -0.16] for a in np.linspace(0, TAU, 129)[:-1]] for rr in (7.62, 8.95)])
    i = np.arange(128)
    H.add(v, np.stack([i, np.roll(i, -1), np.roll(i, -1) + 128, i + 128], 1), None, 'bronze')
    g.merge(H, T(*(MID - [0, 0, 0.35])))
    g.merge(hoop(7.42, 0.62, 0.22, 72, 128), T(*MID) @ R('X', 90))
    # Stays from the dais to the foot of the meridian.
    for s in (-1, 1):
        v, q, tt, _, _ = K.tube([[s * 1.3, 0, 1.5], [s * 1.0, 0, 2.2], [s * 0.7, 0, 2.7], [s * 0.6, 0, 3.2]], [0.34, 0.22, 0.2, 0.26], 12)
        g.add(v, q, tt, 'bronze')
        v, q, tt, _, _ = K.tube([[0, s * 1.3, 1.5], [0, s * 0.9, 2.2], [0, s * 0.5, 2.8], [0, s * 0.3, 3.2]], [0.3, 0.2, 0.18, 0.22], 12)
        g.add(v, q, tt, 'bronze')
    K.put(g.mesh('formation.armfixed'), 'formation.armfixed', c)
    # The cages. Built round z; AXES tilts each to its own pole (movers.ts turns it round the same axis).
    for k, (rad, w, name) in enumerate(((6.72, 0.52, 'formation-ring-1'), (5.75, 0.56, 'formation-ring-2'), (4.78, 0.46, 'formation-ring-3'), (3.75, 0.40, 'formation-ring-4'))):
        g = Geo()
        # The pivots stand on z: a hoop that holds them is seen to turn, one that lies across them is not.
        g.merge(hoop(rad, w, 0.17, 72 if k < 3 else 48), None if k == 0 else R('X', 90))
        if k == 0:        # equator with two colures through the poles
            g.merge(hoop(rad - 0.01, 0.30, 0.15, 0), R('X', 90))
            g.merge(hoop(rad - 0.02, 0.30, 0.15, 0), R('Y', 90) @ R('X', 0))
        if k == 1:        # the ecliptic, leaning on its own band, and the paths of sun and moon
            g.merge(hoop(rad - 0.18, 0.62, 0.12, 48), R('X', 24))
            g.merge(hoop(rad - 0.02, 0.24, 0.12, 0), R('Y', 90))
        if k == 2:
            g.merge(hoop(rad - 0.02, 0.34, 0.14, 0), R('X', 62))
            for s in (-1, 1):    # studs like stars
                for j in range(14):
                    v, q, _, _, _ = K.lathe([(0.11, 0), (0.08, 0.06), (0.0, 0.10)], 8)
                    a = j * TAU / 14
                    g.add(K.move(v, R('X', 90) @ R('Z', math.degrees(a)) @ T(rad + 0.09 * s, 0, 0) @ R('Y', 90 * s)), q, None, 'gold_leaf', tint=1.6)
        if k == 3:        # the sighting ring with its tube
            g.merge(hoop(rad - 0.02, 0.30, 0.14, 0), R('Z', 40) @ R('X', 48))
            for s in (-1, 1):
                v, q, tt, _, _ = K.tube([[s * (rad - 0.1), 0.0, 0.0], [s * 2.35, 0, 0]], 0.14, 10)
                g.add(v, q, tt, 'bronze', tint=1.2)
        for s in (-1, 1):  # pivots
            v, q, tt, _, _ = K.tube([[0, 0, s * (rad - 0.12)], [0, 0, s * (rad + 0.42)]], [0.19, 0.13], 10)
            g.add(v, q, tt, 'bronze', tint=1.2)
        ob = K.put(g.mesh(f'formation.arm{k + 1}'), f'formation.arm{k + 1}', c, T(*MID) @ TILT[k])
        ob['mover'] = name
    # The small sun, in a thin cage of its own.
    g = Geo()
    v, q = X.ball((0, 0, 0), 1.5, n=40)
    v = v * (1 + 0.03 * fbm(v * 2.4, 3, 3))[:, None]
    g.add(v, q, None, 'molten', tint=np.array([1.99, 1.99, 1.99]))
    for k in range(3):
        g.merge(hoop(2.15, 0.14, 0.08, 0, 56), R('X', 60 * k) @ R('Y', 35))
    ob = K.put(g.mesh('formation.sun'), 'formation.sun', c, T(*MID))
    ob['mover'] = 'formation-ring-4'


# The pole of each cage: leaning like the sky's own (34 degrees), then each its own way.
TILT = [R('Z', 0) @ R('X', 56), R('Z', 70) @ R('X', 38), R('Z', -50) @ R('X', 74), R('Z', 155) @ R('X', 28)]


def columns(c):
    """Eight columns with a dragon wound round each and a jade eye on top."""
    r = rng('columns', 3)
    shafts = []
    for k, name in enumerate(('panel_a', 'panel_b')):
        v, t = X.crop(name, lambda v: (v[:, 1] < 0.03) & (np.abs(v[:, 0]) < 1.36) & (v[:, 2] > 0.14) & (v[:, 2] < 4.36), 17000)
        rad, H = 0.80, 6.7
        a = -math.pi / 2 + v[:, 0] / 1.36 * math.pi * 0.995
        out = rad + np.maximum(-v[:, 1], 0) * 1.45 * smooth(1.36, 1.12, np.abs(v[:, 0]))
        w = np.stack([np.cos(a) * out, np.sin(a) * out, 1.36 + (v[:, 2] - 0.14) / 4.22 * H], 1)
        g = X.geo_of(w, t, 'carved', tint=1.15)
        shafts.append(g)
    lamps, spots = [], []
    metal = []
    for k, shaft in enumerate(shafts):
        g = Geo()
        q8 = lambda rr, z: (rr, z)
        prof = [(2.35, -0.05), (2.35, 0.24), (2.2, 0.28), (2.12, 0.34), (2.12, 0.46), (1.98, 0.56), (1.72, 0.64), (1.66, 0.72), (1.66, 0.94), (1.72, 1.02), (1.98, 1.10), (2.05, 1.18), (2.05, 1.32), (1.96, 1.38), (0.7, 1.40)]
        v, q, _, _, _ = K.lathe(prof, 8, math.pi / 8)
        # sharp corners: keep the eight sides flat by giving each its own points
        P = v.reshape(len(prof), 8, 3)
        for s in range(8):
            a, b = P[:, s], P[:, (s + 1) % 8]
            f = np.linspace(0, 1, 5)
            w = np.concatenate([a * (1 - x) + b * x for x in f])
            i = np.arange(len(w)).reshape(5, len(prof))
            qq = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            g.add(K.wear(w, (4, 4, 1.4), r, 0.01, 1, 0.07, 2), qq, None, 'marble', tint=0.95, grow=0.4 * np.clip(noise(w * 0.9, 5), 0, 1), soak=0.5 * smooth(0.6, 0.0, w[:, 2]))
        g.merge(shaft)
        lotus = lambda a, i: 1 + 0.09 * abs(math.cos(a * 6)) * (i in (3, 4, 5))
        v, q, _, _, _ = K.lathe([(0.82, 7.95), (0.98, 8.02), (0.95, 8.14), (1.12, 8.26), (1.5, 8.52), (1.62, 8.72), (1.5, 8.78), (1.56, 8.84), (1.56, 9.0), (0.0, 9.02)], 48, fn=lotus)
        g.add(K.wear(v, (3, 3, 1), r, 0.01, 2, 0.06, 2), q, None, 'carved', tint=1.1)
        metal.append(g.mesh(f'formation.column{k}'))
        metal[-1]['moss'] = 0.2
    eye = Geo()
    v, q = X.ball((0, 0, 10.05), 0.92, n=28)
    eye.add(v, q, None, 'jade_glow', tint=0.62)
    eye.merge(hoop(1.0, 0.20, 0.13, 0, 40), T(0, 0, 10.05))
    eye.merge(hoop(1.0, 0.16, 0.12, 0, 40), T(0, 0, 10.05) @ R('X', 90))
    for j in range(6):
        a = j * TAU / 6
        o = np.array([math.cos(a), math.sin(a), 0])
        v, q = X.limb([o * 0.62 + UP * 9.0, o * 1.22 + UP * 9.25, o * 1.26 + UP * 9.85, o * 0.98 + UP * 10.45], [0.17, 0.15, 0.11, 0.02], 8)
        eye.add(v, None, q, 'bronze')
    v, q, _, _, _ = K.lathe([(0.30, 10.92), (0.34, 11.0), (0.18, 11.08), (0.22, 11.2), (0.12, 11.42), (0.0, 11.75)], 14)
    eye.add(v, q, None, 'gold_leaf', tint=1.2)
    eye = eye.mesh('formation.eye')
    for k, (a, ch) in enumerate(zip(F.STATION, F.TRIGRAMS)):
        p = np.array([math.cos(a), math.sin(a)]) * F.RUN_R
        m = T(p[0], p[1], 0) @ R('Z', math.degrees(a) + 90)      # its face looks to the middle... and its dragon outward
        K.put(metal[k % 2], 'formation.column', c, m @ R('Z', 180 + r.normal(0, 25)) @ R('X', r.normal(0, 0.3)), tone(r, 0.07, 0.03))
        K.put(eye, 'formation.eye', c, m @ R('Z', r.uniform(0, 60)), tone(r, 0.04, 0.02))
        lamps.append(((p[0], p[1], 10.05), dict(color=[5, 20, 15], reach=8, size=0.9)))
        spots.append(p)
        # The plaque with its trigram's name, one towards the middle and one towards whoever looks in.
        for turn in (0, 180):
            g = plaque(ch, 1.25)
            K.put(g.mesh(f'formation.plaque{k}'), f'formation.plaque{k}', c, m @ R('Z', turn) @ T(0, -2.42, 0.84) @ R('X', -6))
    return lamps


def plaque(text, size, mat='gold_leaf', pad=0.26, board='lacquer_black', depth=0.07, tint=1.9):
    """A black board in a bronze frame with raised gold characters, read from right to left, its middle at 0."""
    g = Geo()
    n = len(text)
    w, h = n * size * 1.08 + pad * 2, size + pad * 2
    v, q, t, _, _ = K.rbox((w, 0.12, h), 0.02, 0.05, (max(1, n), 1, 1))
    g.add(v, q, t, board)
    for s in (-1, 1):
        v, q, t, uq, ut = K.rbox((w + 0.18, 0.2, 0.14), 0.03, 0.04, (max(2, n), 1, 1), grain=0)
        g.add(v + [0, -0.02, s * h / 2], q, t, 'bronze', tint=1.3)
        v, q, t, uq, ut = K.rbox((0.14, 0.2, h), 0.03, 0.04, (1, 1, 2), grain=2)
        g.add(v + [s * w / 2, -0.02, 0], q, t, 'bronze', tint=1.3)
    for k, ch in enumerate(text[::-1]):
        v, t, rim = X.outline(ch, 0.02, 0.008)
        v = v * size
        x = (k - (n - 1) / 2) * size * 1.08
        p = np.stack([v[:, 0] + x, np.full(len(v), -0.06 - depth), v[:, 1]], 1)
        g.add(p, None, t, mat, tint=tint)
        m = len(v)
        g.add(np.concatenate([p, p + [0, depth, 0]]), np.stack([rim[:, 0], rim[:, 1], rim[:, 1] + m, rim[:, 0] + m], 1)[:, ::-1], None, mat, tint=tint * 0.6)
    return g


# ---------------------------------------------------------------- fires
def coals(g, r, rad, z, heap, count, size):
    """A bowl of coals burnt black outside: lumps heaped to the middle, and between them, deep down, the red of the fire."""
    n = 20
    v = np.array([[math.cos(a) * d * rad, math.sin(a) * d * rad, z + heap * (1 - d * d)] for d in (1.0, 0.75, 0.5, 0.25) for a in np.linspace(0, TAU, n + 1)[:-1]] + [[0, 0, z + heap]])
    i = np.arange(4 * n).reshape(4, n)
    j = np.roll(i, -1, 1)
    hot = np.clip(0.10 + 0.22 * noise(v * 4, 9), 0.03, 0.30)[:, None] * np.array([1.0, 0.62, 0.40])
    g.add(v, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4), np.stack([i[3], j[3], i[3] * 0 + 4 * n], 1), 'ember', tint=hot)
    t = (1 + math.sqrt(5)) / 2
    ico = np.array([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]) / math.hypot(1, t)
    f = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    for k in range(count):
        d = math.sqrt((k + 0.5) / count) * (rad - size[0] * 0.7)
        a = k * 2.39996 + r.normal(0, 0.15)
        s = r.uniform(*size)
        p = ico * r.uniform(0.72, 1.2, (12, 1)) * s * 0.62 * np.array([1.0, r.uniform(0.7, 1), r.uniform(0.55, 0.85)])
        m = T(math.cos(a) * d, math.sin(a) * d, z + heap * (1 - (d / rad) ** 2) + s * r.uniform(0.02, 0.22)) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 25))
        ash = r.random() < 0.22                       # some have a skin of grey ash
        g.add(K.move(p, m), None, f, 'basalt', tint=np.array([0.9, 0.86, 0.82]) * (0.75 if ash else r.uniform(0.12, 0.34)))


def fires(c, bank):
    r = rng('fires', 4)
    lamps, flames = [], []
    # Braziers, one before each column.
    g = Geo()
    v, q, _, _, _ = K.lathe([(0.0, 0.95), (0.55, 1.0), (0.88, 1.22), (1.02, 1.52), (1.10, 1.60), (1.10, 1.70), (0.96, 1.70), (0.88, 1.55), (0.0, 1.50)], 32, fn=lambda a, i: 1 + 0.025 * abs(math.cos(a * 8)) * (i in (2, 3)))
    g.add(v, q, None, 'verdigris', tint=0.8)
    for k in range(3):
        a = k * TAU / 3
        o = np.array([math.cos(a), math.sin(a), 0])
        v, f = X.limb([o * 0.72 + UP * 1.3, o * 0.98 + UP * 0.95, o * 0.80 + UP * 0.45, o * 0.95 + UP * 0.04], [0.20, 0.17, 0.11, 0.18], 10)
        g.add(v, None, f, 'verdigris', tint=0.8)
    coals(g, r, 0.94, 1.52, 0.16, 46, (0.11, 0.20))
    me = g.mesh('formation.brazier')
    base = Geo()
    v, q, t = K.stone((2.1, 2.1, 0.34), r, b=0.04, inset=0.1, seg=(2, 2, 1), drop=((2, -1),), chips=3, deep=0.07)
    base.add(v + [0, 0, 0.12], q, t, 'marble', tint=0.8)
    base = base.mesh('formation.brazierfoot')
    for a in F.STATION:
        p = np.array([math.cos(a), math.sin(a)]) * 24.6
        m = T(p[0], p[1], 0) @ R('Z', math.degrees(a) + r.normal(0, 4))
        K.put(base, 'formation.brazierfoot', c, m, tone(r, 0.08, 0.03))
        K.put(me, 'formation.brazier', c, m @ T(0, 0, 0.27) @ R('Z', r.uniform(0, 120)), tone(r, 0.1, 0.03))
        lamps.append(((p[0], p[1], 3.0), dict(color=[150, 62, 17], reach=15, size=0.8, flicker=0.14)))
        flames.append((p[0], p[1], 1.95, 1.7))
    # Two altars of the holy fire: an eight-sided stair, a great bronze bowl on three beasts.
    foot = Geo()
    for k, (rad, h) in enumerate(((4.2, 0.36), (3.45, 0.36), (2.7, 0.40))):
        z = [0, 0.36, 0.72][k]
        a = np.arange(8) * TAU / 8 + TAU / 16
        for s in range(8):
            p0, p1 = np.array([math.cos(a[s]), math.sin(a[s])]) * rad, np.array([math.cos(a[(s + 1) % 8]), math.sin(a[(s + 1) % 8])]) * rad
            for i_ in range(2):
                q0, q1 = p0 + (p1 - p0) * i_ / 2, p0 + (p1 - p0) * (i_ + 1) / 2
                poly = np.array([q0 * 0.62, q0, q1, q1 * 0.62])
                v, q, t = K.slab(poly + (poly.mean(0) - poly) * 0.004, z - 0.02, z + h, b=0.03, inset=0.1, r=r, amount=0.008)
                foot.add(v, q, t, 'marble', tint=tone(r, 0.09, 0.03) * 0.92, grow=0.35 * np.clip(noise(v * 0.8, 6), 0, 1))
    foot = foot.mesh('formation.altarfoot')
    b = Geo()
    v, q, _, _, _ = K.lathe([(0.0, 2.0), (0.9, 2.04), (1.65, 2.35), (2.05, 2.85), (2.12, 3.05), (2.28, 3.12), (2.28, 3.30), (2.05, 3.30), (1.9, 3.05), (0.0, 2.95)], 48, fn=lambda a, i: 1 + 0.02 * abs(math.cos(a * 12)) * (i in (2, 3)))
    b.add(v, q, None, 'bronze')
    v, q, _, _, _ = K.lathe([(0.62, 1.1), (0.72, 1.2), (0.45, 1.4), (0.4, 1.8), (0.75, 2.08)], 24)
    b.add(v, q, None, 'bronze')
    lv, lt = X.crop('beast_lion', lambda v: v[:, 2] > 0.075, 3200)
    lv = (lv - [0, 0, 0.075]) * 3.6
    for k in range(3):
        b.add(K.move(lv, R('Z', 120 * k) @ T(0, -1.45, 1.12)), None, lt, 'bronze')
    coals(b, r, 1.98, 3.00, 0.26, 120, (0.15, 0.34))
    b = b.mesh('formation.altar')
    pl = plaque('聖火壇', 0.5, pad=0.14).mesh('formation.altarplaque')
    for x in (15, -15):
        m = T(x, -39.5, 0) @ R('Z', 8 if x > 0 else -8)
        K.put(foot, 'formation.altarfoot', c, m)
        K.put(b, 'formation.altar', c, m, tone(r, 0.05, 0.03))
        K.put(pl, 'formation.altarplaque', c, m @ T(0, -4.05, 0.62) @ R('X', -14))
        lamps.append(((x, -39.5, 6.0), dict(color=[430, 170, 43], reach=26, size=1.6, flicker=0.12)))
        flames.append((x, -39.5, 3.25, 3.6))
    # The censer on the axis, cast by the same hands as the gate's.
    v, t, _ = X.raw_mesh('censer')
    v, t = X.thin(v, t, 7000)
    K.put(X.geo_of(v, t, 'verdigris').mesh('formation.censer'), 'formation.censer', c, T(0, -17.4, 0.0) @ S(0.72))
    lamps.append(((0, 0, 10.6), dict(color=[2100, 1120, 390], reach=45, size=2.6, flicker=0.03)))
    return lamps, flames


# ---------------------------------------------------------------- the banners of the five elements
FLAGS = ((10, '木', '巨木旗', 'cloth_dark', [0.62, 0.95, 0.50]), (24, '火', '烈火旗', 'cloth_red', [0.78, 0.75, 0.7]), (38, '土', '厚土旗', 'cloth_gold', [0.66, 0.58, 0.45]), (52, '金', '锐金旗', 'cloth_white', [0.72, 0.70, 0.64]), (66, '水', '洪水旗', 'cloth_blue', [0.62, 0.62, 0.62]))


def banners(c):
    r = rng('banners', 5)
    drum = Geo()
    a = np.linspace(-1, 1, 9)
    v, q, _, _, _ = K.lathe([(0.0, -0.62), (0.86, -0.62), (0.90, -0.55)] + [(0.90 + 0.17 * math.cos(x * 1.35), x * 0.52) for x in a] + [(0.90, 0.55), (0.86, 0.62), (0.0, 0.62)], 28)
    drum.add(K.move(v, R('X', 90)), q, None, 'timber_red')
    for s in (-1, 1):
        v, q, _, _, _ = K.lathe([(0.84, 0.625), (0.0, 0.632)], 28)
        drum.add(K.move(v, R('X', 90 * s)), q, None, 'old_paper', tint=1.3)
        for k in range(28):
            v, q, _, _, _ = K.lathe([(0.035, 0.0), (0.02, 0.02), (0.0, 0.03)], 6)
            b = k * TAU / 28
            drum.add(K.move(v, T(math.cos(b) * 0.94, -s * 0.56, math.sin(b) * 0.94) @ R('X', 90 * s)), q, None, 'bronze')
    for x in (-0.62, 0.62):
        for y in (-0.42, 0.42):
            v, q, t, uq, ut = K.timber([x * 1.25, y, -1.75], [x, y * 0.8, -0.55], 0.11, 0.11, r)
            drum.add(v, q, t, 'timber_dark', uq, ut)
        v, q, t, uq, ut = K.timber([x * 1.15, -0.5, -1.25], [x * 1.15, 0.5, -1.25], 0.09, 0.09, r)
        drum.add(v, q, t, 'timber_dark', uq, ut)
    v, q, t, uq, ut = K.timber([-0.85, 0, -0.98], [0.85, 0, -0.98], 0.5, 0.12, r)
    drum.add(v, q, t, 'timber_dark', uq, ut)
    for k, (deg, ch, name, cloth, tn) in enumerate(FLAGS):
        a = math.radians(deg)
        p = np.array([math.cos(a), math.sin(a)]) * 45.0
        g = Geo()
        # Mast, stepped in a stone drum, a spear head and a tuft on top.
        v, q, _, _, _ = K.lathe([(0.95, -0.05), (0.95, 0.4), (0.8, 0.5), (0.62, 0.55), (0.55, 0.95), (0.3, 1.0), (0.0, 1.0)], 20)
        g.add(K.wear(v, (2, 2, 1), r, 0.012, 2, 0.08, 3), q, None, 'marble', tint=0.85)
        v, q, t, uq, ut = K.tube(np.array([[0.02 * math.sin(z), 0, z] for z in np.linspace(0.5, 14.3, 12)]), np.linspace(0.17, 0.09, 12), 10)
        g.add(v, q, t, 'timber_red', uq, ut)
        v, q, _, _, _ = K.lathe([(0.10, 14.2), (0.17, 14.3), (0.10, 14.42), (0.2, 14.75), (0.13, 15.2), (0.0, 15.9)], 10)
        g.add(v, q, None, 'gold_leaf', tint=1.2)
        for z in (3.0, 6.5, 10.0, 13.2):
            v, q, _, _, _ = K.lathe([(0.19, z), (0.2, z + 0.02), (0.2, z + 0.12), (0.18, z + 0.14)], 10)
            g.add(v, q, None, 'bronze')
        v, q, t, uq, ut = K.timber([-0.35, -0.12, 13.6], [3.9, -0.12, 13.6], 0.10, 0.10, r)
        g.add(v, q, t, 'timber_red', uq, ut)
        yaw = r.normal(0, 7)
        m = T(p[0], p[1], 0) @ R('Z', yaw)
        K.put(g.mesh(f'formation.mast{k}') if k == 0 else mast, 'formation.mast', c, m, tone(r, 0.06, 0.02))
        mast = c.objects[-1].data if k == 0 else mast
        # The cloth: three metres by eight, its foot torn into tongues, the character on both sides.
        f = Geo()
        nu, nv = 14, 26
        W, H = 3.3, 8.6
        ph = r.uniform(0, 6)

        def sheet(u, w, H=H):
            d = w * H
            bulge = 0.10 + 0.55 * w ** 1.2
            y = -0.12 + bulge * np.sin(w * 5.0 + u * 2.2 + ph) * 0.7 - 0.9 * w ** 1.6 + (0.05 + 0.20 * w) * np.sin(u * 11 + w * 3 + ph)
            return np.stack([0.35 + u * W * (1 - 0.05 * w) + 0.55 * w ** 2, y, 13.5 - d], 1)
        U, V = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
        tatter = 1 - (0.17 * np.abs(np.sin(U * 8.3 + ph)) ** 0.8 + 0.07 * np.abs(np.sin(U * 23 + ph))) * smooth(0.70, 1.0, V)
        pts = sheet(U.ravel(), (V * tatter).ravel())
        i = np.arange(pts.shape[0]).reshape(nu + 1, nv + 1)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        uv = np.stack([U.ravel() * W, V.ravel() * H], 1)[q.ravel()].reshape(-1, 4, 2)
        sway = np.clip(0.05 + V.ravel() ** 1.3 * 0.85, 0, 1)
        thinm = np.clip(0.5 + 0.8 * noise(np.stack([U.ravel() * 3, V.ravel() * 6, U.ravel() * 0 + k], 1), 4), 0, 1) * 0.5
        f.add(pts, q[:, ::-1], None, cloth, uv[:, ::-1], tint=np.array(tn) * (0.8 + 0.3 * V.ravel()[:, None]), soak=sway, grow=thinm)
        dark = cloth in ('cloth_white', 'cloth_gold')
        for s in (-1, 1):
            cv, ct, _ = X.outline(ch, 0.03, 0.012)
            u = 0.5 + cv[:, 0] * 2.5 / W * (1 if s < 0 else -1)
            w = 0.32 - cv[:, 1] * 2.5 / H
            cp = sheet(u, w) + [0, s * 0.035, 0]
            n0 = np.cross(cp[ct[0, 1]] - cp[ct[0, 0]], cp[ct[0, 2]] - cp[ct[0, 0]])[1]
            f.add(cp, None, ct if n0 * s > 0 else ct[:, ::-1], 'cloth_dark' if dark else 'cloth_gold', tint=0.35 if dark else 1.9, soak=np.clip(0.05 + w ** 1.3 * 0.85, 0, 1))
        K.put(f.mesh(f'formation.cloth{k}'), f'formation.cloth{k}', c, m)
        # Its drum, with the brigade's name.
        d = Geo().merge(drum)
        X.lay_letters(d, [(q_, 0, 0.44 - 0.44 * j, 0.40) for j, q_ in enumerate(name)], 'lacquer_black', fat=0.02, y=-0.640)
        dm = T(p[0] * 0.945 , p[1] * 0.945, 1.75) @ R('Z', deg - 90 + r.normal(0, 8) + 0)
        K.put(d.mesh(f'formation.drum{k}'), f'formation.drum{k}', c, dm, tone(r, 0.07, 0.03))


# ---------------------------------------------------------------- gates
def gate(c, bank, tiles, y, bays, text, turn=0):
    """A roofed gate on tall posts. bays: [(x0, x1, height of its beam)], the widest in the middle."""
    r = rng('fgate', int(y))
    base = T(0, y, 0) @ R('Z', turn)
    g = Geo()
    tag = 'front' if y < 0 else 'rear'

    def beam(a, b, wd, ht, mat='timber_red', **kw):
        v, q, t, uq, ut = K.timber(a, b, wd, ht, r, **kw)
        g.add(v, q, t, mat, uq, ut, tint=tone(r, 0.09, 0.03))
    xs = sorted({x for b in bays for x in b[:2]})
    tall = {x: max(h for a, b, h in bays if x in (a, b)) for x in xs}
    for x in xs:
        v, q, t = K.stone((1.5, 2.6, 1.0), r, b=0.05, inset=0.12, seg=(2, 3, 2), drop=((2, -1),), chips=3, deep=0.08)
        v[:, :2] *= np.where(np.abs(v[:, 2:3]) < 0.25, 0.86, 1.0)
        g.add(v + [x, 0, 0.45], q, t, 'marble', tint=0.95)
        s = np.linspace(0, 1, 9)[:, None]
        v, q, t, uq, ut = K.tube(np.array([x, 0, 0.9]) * (1 - s) + np.array([x, 0, tall[x] + 0.5]) * s, 0.42 * (1 - 0.12 * s[:, 0]), 20)
        g.add(v, q, t, 'timber_red', uq, ut)
        for sy in (-1, 1):       # raking struts, bound with iron
            beam([x, sy * 1.15, 0.9], [x, sy * 0.35, tall[x] * 0.62], 0.24, 0.24, 'timber_red')
        for z in (1.6, 3.4):
            v, q, _, _, _ = K.lathe([(0.45, z), (0.47, z + 0.02), (0.47, z + 0.2), (0.45, z + 0.22)], 20)
            g.add(v + [x, 0, 0], q, None, 'iron')
    br = Q.bracket(20, 2).mesh(f'formation.bracket{tag}')
    for a, b, h in bays:
        A, B = np.array([a, 0, 0.0]), np.array([b, 0, 0.0])
        z = lambda d: np.array([0, 0, d])
        beam(A + z(h - 1.95), B + z(h - 1.95), 0.26, 0.42, 'timber_paint')
        beam(A + z(h - 0.12), B + z(h - 0.12), 0.34, 0.5, 'timber_paint', over=0.3)
        beam(A + z(h + 0.24), B + z(h + 0.24), 0.7, 0.2, 'timber_dark', over=0.5)
        # The frieze between the beams: carved boards.
        n = max(3, int(round((b - a) / 1.45)))
        for i in range(n + 1):
            p = A + (B - A) * i / n
            beam(p + z(h - 1.74), p + z(h - 0.36), 0.14, 0.16, 'timber_red', seg=1)
        # Lattice between the uprights: a frame, crossed bars, a gilt boss where they meet.
        for i in range(n):
            x0, x1 = a + (b - a) * i / n + 0.12, a + (b - a) * (i + 1) / n - 0.12
            zm = h - 1.05
            for k in range(1, 6):
                xx = x0 + (x1 - x0) * k / 6
                v, q, t, uq, ut = K.bar([xx, 0, h - 1.72], [xx, 0, h - 0.38], 0.05, 0.05, (0, 1, 0), r)
                g.add(v, q, t, 'timber_dark', uq, ut)
            for dz in (-0.34, 0.34):
                v, q, t, uq, ut = K.bar([x0, 0, zm + dz], [x1, 0, zm + dz], 0.05, 0.05, UP, r)
                g.add(v, q, t, 'timber_dark', uq, ut)
            for sy in (0, 180):
                v, q, _, _, _ = K.lathe([(0.30, 0.0), (0.30, 0.05), (0.24, 0.08), (0.17, 0.05), (0.10, 0.09), (0.0, 0.11)], 14)
                g.add(K.move(v, T((x0 + x1) / 2, 0, zm) @ R('Z', sy) @ R('X', 90)), q, None, 'gold_leaf', tint=1.2)
        for s in (-1, 1):
            e = A if s > 0 else B
            beam(e + z(h - 3.3) + [s * 0.3, 0, 0], e + z(h - 2.1) + [s * 1.35, 0, 0], 0.12, 0.22, 'timber_paint', seg=1)
        m = max(3, int((b - a) / 1.25))
        for i in range(m + 1):
            for t2 in (0, 180):
                p = A + (B - A) * i / m
                K.put(br, f'formation.bracket', c, base @ T(p[0], p[1], h + 0.34) @ R('Z', t2) @ S(1.35, 1.5, 1.35), tone(r, 0.1, 0.04))
        ev = h + 0.34 + 0.72
        ox, oy = 1.35, 2.15
        cor = np.array([[a - ox, -oy], [b + ox, -oy], [b + ox, oy], [a - ox, oy]])
        cor = cor @ base[:2, :2].T + base[:2, 3]
        rf = Q.Roof(cor, ev, 1.75, [oy, oy, oy, oy], seed=int(abs(a) * 7 + h), lift=0.62, push=0.3, curve=0.5, reach=1.9)
        Q.lay_roof(rf, c, f'formation.{tag}{int(a)}', tiles, pitch=0.36, step=0.46, gone=0.012, slip=0.02, tint=(1.15, 1.2, 1.15), beasts=2)
        Q.under_roof(rf, c, f'formation.{tag}{int(a)}', 1.35, spacing=0.4)
        rg = Geo()
        px = np.linspace(a - ox + oy * 0.92, b + ox - oy * 0.92, 9)
        pts = np.stack([px, px * 0, ev + 1.72 + 0.10 * np.abs((px - (a + b) / 2) / (b - a) * 2) ** 2], 1)
        Q.sweep(rg, pts, [(u * 1.4, w * 1.4) for u, w in Q.RIDGE], 'tile_glaze')
        for s in (-1, 1):
            e = pts[0] if s < 0 else pts[-1]
            K.put(tiles['chiwen'], 'formation.chiwen', c, base @ T(*(e + [s * 0.1, 0, -0.1])) @ R('Z', 0 if s < 0 else 180) @ S(0.75), tone(r, 0.08, 0.03) * 1.2)
        K.put(rg.mesh(f'formation.ridge{tag}{int(a)}'), 'formation.ridge', c, base)
    K.put(g.mesh(f'formation.gate{tag}'), f'formation.gate{tag}', c, base)
    if text:
        a, b, h = max(bays, key=lambda t: t[2])
        size = 1.24
        K.put(plaque(text, size, pad=0.24).mesh('formation.gateplaque'), 'formation.gateplaque', c, base @ T(0, -0.62, h - 0.92) @ R('X', 7))
    lan = Q.paper_lantern().mesh(f'formation.lantern{tag}')
    out = []
    for a, b, h in bays:
        for x in ((a + 1.7, b - 1.7) if b - a > 6 else ((a + b) / 2,)):
            p = (base @ np.array([x, -0.1, h - 3.4, 1]))[:3]
            K.put(lan, 'formation.lantern', c, T(*p) @ S(1.5))
            out.append((p + [0, -0.4, 0], dict(color=[85, 37, 12], reach=10, size=0.4, flicker=0.06)))
    return out


def edge(c, bank, shared, gaps=((-math.pi / 2, 0.23), (math.pi / 2, 0.12))):
    """Kerb and balustrade round the plaza, open at the two gates."""
    r = rng('fedge', 7)
    n = 178
    for k in range(n):
        a = k * TAU / n
        if any(abs((a - g + math.pi) % TAU - math.pi) < w for g, w in gaps):
            continue
        m = R('Z', math.degrees(a) + 90) @ T(0, -50.0, 0)
        bank.put('kerb', m @ T(0.88, -0.0, 0.02) @ R('X', r.normal(0, 0.7)), (1.74, 0.62, 0.5), r, tone(r, 0.1, 0.03) * 1.2)
        K.put(shared['post']['bud' if r.random() < 0.96 else 'stump'][int(r.integers(2))], 'formation.post', c, m @ T(0, 0, 0.25) @ R('X', r.normal(0, 1)) @ S(1.1), tone(r, 0.1, 0.03) * 1.3)
        if r.random() > 0.03:
            kind = 'whole' if r.random() < 0.86 else ('low' if r.random() < 0.5 else 'broken')
            K.put(shared['panel'][kind][int(r.integers(2))], 'formation.panel', c, m @ R('Z', 1.0) @ T(0.88, 0, 0.25) @ S(1.02, 1.1, 1.1), tone(r, 0.1, 0.03) * 1.3)
