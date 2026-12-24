"""The marble stair from the mission hall's side gate to the library: arches on tall piers along the ridge, six flights
between level stretches, two small gates to rest under. box.sh run mission/mission_stair.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mission_kit import *

from ground import steps
from hall import Hall
from kit import Part, box, fbm, join, lathe, noise, quads, smooth, stone, sweep, tube
from props import lantern_core, rail_panel, rail_post, stone_lantern, weed

C = 'stair'
g = np.random.default_rng(83)
# From stopPoint(mission, 54, -12) to stopPoint(library, 0, -49), page axes.
A, B = np.array([-100.65, 139.8, -650.0]), np.array([81.34, 164.75, -742.75])
L = math.hypot(B[0] - A[0], B[2] - A[2])
YAW2 = math.degrees(math.atan2(-(B[2] - A[2]), B[0] - A[0]))
LINE = T(A[0], -A[2], A[1]) @ R('Z', YAW2)      # x along the way, z = 0 at its start
KIND = 'LFLLFLPFLFLLFPLFLLLL'                   # level, flight, level with a gate over it
N = len(KIND)
BAY = L / N
RISE = (B[1] - A[1]) / KIND.count('F')
W2 = 2.75                                       # half its width
OPEN, SPRING = BAY / 2 - 1.05, -5.6
print('way', round(L, 1), 'bay', round(BAY, 2), 'rise', round(RISE, 2))


def body(rise, seed):
    """One arch with what lies over it, x from 0 to BAY; the walk is at 0 on the left and `rise` on the right."""
    P = []
    n = 16
    t = np.linspace(-1, 1, n + 1)
    x = np.r_[0.0, BAY / 2 + OPEN * np.sin(t * math.pi / 2), BAY]
    arch = np.r_[SPRING, SPRING + OPEN * np.cos(t * math.pi / 2), SPRING]
    deck = x / BAY * rise - 0.28
    for s in (-1, 1):
        v = np.linspace(0, 1, 5)
        X = np.repeat(x[:, None], 5, 1)
        Z = arch[:, None] * (1 - v[None]) + deck[:, None] * v[None]
        Y = np.full_like(X, s * W2) + s * 0.035 * fbm(np.stack([X * 0.7, Z * 0.7, X * 0 + seed + s], -1), 3, seed)
        p = Part(np.stack([X, Y, Z], -1).reshape(-1, 3), quads(np.arange(X.size).reshape(X.shape)), None, 'ashlar')
        if (kit.face_normals(p.v, p.f)[:, 1].sum() > 0) != (s > 0):
            p.flip()
        P.append(p)
        # Its ring of cut stones, a hand proud of the wall.
        for k in range(17):
            a = math.pi * (k + 0.5) / 17
            b = stone((0.62, 0.34, 2 * (OPEN + 0.3) * math.sin(math.pi / 34) * 0.97), seed * 3 + k % 5, 0.7, 0.012, 0.05, mat='step')
            P.append(b.move(OPEN + 0.30, 0, 0).rot('Y', -math.degrees(a)).move(BAY / 2, s * (W2 + 0.02), SPRING))
    q = np.stack([np.stack([x[1:-1], np.full(n + 1, y), arch[1:-1]], 1) for y in (-W2, 0, W2)])
    v = Part(q.reshape(-1, 3), quads(np.arange(3 * (n + 1)).reshape(3, n + 1)), None, 'ashlar')
    if kit.face_normals(v.v, v.f)[:, 2].sum() > 0:
        v.flip()
    v.m[:, 0] = 0.6
    P.append(v)
    p = join(P)
    p.uv = p.v[np.maximum(p.f, 0)][..., [0, 2]].copy()
    p.grow(np.clip(0.2 + 0.6 * fbm(p.v * np.array([0.5, 0.5, 0.25]) + seed, 3, seed) + 0.3 * smooth(-1.2, -0.3, p.v[:, 2] - p.v[:, 0] / BAY * rise), 0, 1))
    p.dye(0.95 + 0.10 * fbm(p.v * 0.4, 3, seed + 4)[:, None] * np.ones(3))
    return p


def pier(seed, h=36.0):
    """A pier under a joint of two arches, top at SPRING: pointed on both sides, wider towards its foot."""
    z = np.r_[0, -0.25, -0.26, -1.0, -np.linspace(3, h, 12)]
    out = np.r_[0.16, 0.16, 0.0, 0.0, 0.028 * np.linspace(3, h, 12)]
    c = np.array([(-1.05, -W2), (0, -W2 - 0.75), (1.05, -W2), (1.05, 0), (1.05, W2), (0, W2 + 0.75), (-1.05, W2), (-1.05, 0)])
    V = np.stack([np.c_[c * (1 + o / 2.2), np.full(8, SPRING + zz)] for zz, o in zip(z, out)])
    V[..., :2] += 0.05 * fbm(V * 0.45 + seed, 3, seed)[..., None]
    ids = np.arange(V.shape[0] * 8).reshape(-1, 8)[:, np.arange(9) % 8]
    p = Part(V.reshape(-1, 3), quads(ids), None, 'ashlar')
    c_ = p.v[p.f].mean(1)
    if np.sum(kit.face_normals(p.v, p.f)[:, :2] * c_[:, :2]) < 0:
        p.flip()
    top = Part(V[0], [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]], None, 'step')
    p = join([p, top])
    p.uv = p.v[np.maximum(p.f, 0)][..., [0, 2]].copy()
    p.grow(np.clip(0.3 + 0.7 * fbm(p.v * np.array([0.6, 0.6, 0.12]) + seed, 3, seed) + 0.3 * smooth(-14, -34, p.v[:, 2]), 0, 1))
    return p


def recolour(p, a='carved', b='marble'):
    p.mat = np.where(p.mat == kit.mid(a), kit.mid(b), p.mat).astype(np.int16)
    return p


def level_floor(seed):
    r = slabs(0.0, BAY, -W2 + 0.42, W2 - 0.42, 0.0, None, seed, (1.2, 2.3), (0.8, 1.1), mat='marble', tone=0.92)
    kerb = [stone((BAY / 5 - 0.012, 0.52, 0.46), seed + k, 0.7, 0.012, 0.06, mat='marble', bottom=False).move((k + 0.5) * BAY / 5, s * (W2 - 0.12), -0.12) for k in range(5) for s in (-1, 1)]
    return join(r + kerb)


def flight_floor(seed):
    n = int(round(RISE / 0.165))
    p = steps(-W2 + 0.4, W2 - 0.4, 0, BAY, 0, RISE, n, seed, stones=(1.5, 2.6), hollow=0.03, mat='marble', broken=0.04, fine=False).rot('Z', -90).move(0, 0, 0)
    a = math.atan2(RISE, BAY)
    ln = math.hypot(RISE, BAY)
    kerb = [stone((ln / 4 - 0.012, 0.55, 0.60), seed + k, 0.8, 0.012, 0.06, mat='marble', bottom=False).rot('Y', -math.degrees(a)).move((k + 0.5) * BAY / 4, s * (W2 - 0.12), (k + 0.5) * RISE / 4 - 0.02) for k in range(4) for s in (-1, 1)]
    return join([p] + kerb)


SL = RISE / BAY


def lean(p):
    p.v[:, 2] += p.v[:, 0] * SL
    p.n = None
    return p


bodies = {'L': [kit.to_mesh(body(0, 3 + k), f'way.level{k}') for k in range(2)], 'F': [kit.to_mesh(body(RISE, 7 + k), f'way.flight{k}') for k in range(2)]}
floors = {'L': [kit.to_mesh(level_floor(20 + k), f'way.floor{k}', 34) for k in range(3)], 'F': [kit.to_mesh(flight_floor(30 + k), f'way.steps{k}', 30) for k in range(2)]}
piers = [kit.to_mesh(pier(40 + k), f'way.pier{k}') for k in range(3)]
posts = [kit.to_mesh(recolour(rail_post(k, 1.62, k % 2)), f'way.post{k}') for k in range(3)]
STATES = ((1.98, 1.08, 3, 0), (1.98, 1.08, 7, 0), (1.98, 1.08, 4, 1))
flat = [kit.to_mesh(recolour(rail_panel(*q)), f'way.panel{k}') for k, q in enumerate(STATES)]
slant = [kit.to_mesh(recolour(lean(rail_panel(*q))), f'way.slant{k}') for k, q in enumerate(STATES)]
soil = Part([(-W2 + 0.3, 0, 0)], np.zeros((0, 4)))
lan = kit.to_mesh(stone_lantern(9, 2.5), 'way.lantern')
CORE = {q: kit.to_mesh(lantern_core(q, 2.5, 5 + k), f'way.core{k}') for k, q in enumerate((0.8, 0.0))}
tufts = [kit.to_mesh(weed(k, 0.42 + 0.1 * k, 'grass'), f'weed{k}') for k in range(2)]
z = 0.0
for i, k in enumerate(KIND):
    f = k == 'F'
    kk = 'F' if f else 'L'
    M = LINE @ T(i * BAY, 0, z)
    q = i % 2
    # Now and then a bay lies the other way round, so no two neighbours show the same stains.
    put(bodies[kk][q], 'way.body', C, M if f or i % 3 else M @ T(BAY, 0, 0) @ HALF)
    put(floors[kk][i % len(floors[kk])], 'way.floor', C, M if f or i % 2 else M @ T(BAY, 0, 0) @ HALF)
    put(piers[i % 3], 'way.pier', C, M @ (HALF if i % 2 else np.eye(4)))
    n = 5
    st = BAY / n
    rise = RISE if f else 0.0
    for s in (-1, 1):
        for j in range(n):
            x = (j + 0.5) * st
            if not (k == 'P' and 1 <= j <= 3):
                u = g.random()
                if u > 0.03:
                    m = 2 if u < 0.10 else int(g.integers(2))
                    put((slant if f else flat)[m], 'way.rail', C, M @ T(x, s * (W2 - 0.14), x / BAY * rise + 0.11 + (0.08 if f else 0)) @ (np.eye(4) if f or g.random() < 0.5 else HALF) @ S(st / 2.28, 1, 1))
            if not (k == 'P' and 1 < j <= 3) and g.random() > 0.02:
                put(posts[int(g.integers(3))], 'way.post', C, M @ T(j * st, s * (W2 - 0.14), j * st / BAY * rise + 0.10) @ R('Z', g.normal(0, 1)) @ R('X', g.normal(0, 0.8)))
    for _ in range(3):
        x = g.uniform(0, BAY)
        put(tufts[int(g.integers(2))], 'weed', C, M @ T(x, g.choice([-1, 1]) * (W2 - 0.45), x / BAY * rise - 0.02) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.5, 1.0)))
    if k == 'P':  # a gate to rest under
        G = M @ T(BAY / 2, 0, 0.02) @ R('Z', 90)
        h = Hall('way', C, G, bays=(2 * W2 - 0.55,), depth=(4.6,), column=4.0, radius=0.25, eaves=1, tiers=2, k=0.85, ov=1.35, walls=dict(front='open', back='open', left='open', right='open'), porch=False,
                 upper=(0.28, 0.085), gable=2.0, lift=0.95, reach=3.4, big=0.66, small=0.38, orn=1.0, beasts=3, tile=1.08, seed=51 + i, ruin=0.75, grass=20)
        h.build()
    elif i and KIND[i - 1] == 'F':  # a pair of lanterns where a flight ends
        for s in (-1, 1):
            m = M @ T(0.9, s * (W2 - 0.78), 0) @ R('Z', g.uniform(0, 60))
            lit = s * (1 if i % 4 else -1) > 0
            put(lan, 'way.lantern', C, m)
            put(CORE[0.8 if lit else 0.0], 'way.core', C, m)
    z += rise
# Something under the joints of the floor, so no sky shows through.
P, z = [], 0.0
for i, k in enumerate(KIND):
    r = RISE if k == 'F' else 0
    x0, x1 = i * BAY, (i + 1) * BAY
    d = 0.24 if k == 'F' else 0.07
    P.append(Part([(x0, -W2 + 0.1, z - d), (x1, -W2 + 0.1, z + r - d), (x1, W2 - 0.1, z + r - d), (x0, W2 - 0.1, z - d)], [[0, 1, 2, 3]], None, 'soil'))
    z += r
put(join(P), 'way.bed', C, LINE)
put(piers[1], 'way.pier', C, LINE @ T(L, 0, z))
print('end', z, 'wanted', B[1] - A[1])
save(C)
