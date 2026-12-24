"""The court of the Mountain Gate: slabs, trigram ring, balustrades, lanterns, burner, front wall, foot gate.
box.sh run gate/court.py"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np

import kit
from kit import OUT, Part, R, S, T, box, fbm, join, lathe, noise, page, put, quads, slot, smooth, stone, tube
from carving import chiwen, trigrams
from ground import flag, split, wall
from props import burner, candles, lantern_core, rail_panel, rail_post, stone_lantern, weed, silk_lantern
from timber import Roof, beam, column, dougong, fist, flower_panel, small_pieces, spandrel, strap, tile_runs

C = 'court'
g = np.random.default_rng(23)
Y0 = 40.0
BACK, FRONT, SIDE = -40.0, 45.0, 27.0
RING = (0.0, 23.0, 5.35)


def sink(x, y):
    """How far the ground has gone down under the paving: a worn middle, shallow basins, a slow roll. x, y in Blender."""
    p = np.stack([x * 0.13, y * 0.13, np.zeros_like(x)], -1)
    basin = smooth(0.12, 0.60, fbm(p, 2, 4))
    path = np.exp(-(x / 1.7) ** 2) * 0.016
    return -(0.055 * basin + path) + 0.010 * noise(np.stack([x * 0.31, y * 0.31, np.zeros_like(x)], -1), 6)


def water(x, y):
    """How high the rain stands: level in the basins, elsewhere a little under the tops of the stones, in the joints."""
    return Y0 + np.maximum(-0.034, sink(x, y) - 0.0095)


# ------------------------------------------------------------ slabs
stones = []


def lay(x0, x1, z0, z1, crack=0.045, base=0.0, worn=0.0):
    """One stone between page x0..x1 and z0..z1."""
    j = lambda: g.uniform(0.004, 0.013)
    if RING[2] - 0.25 > max(math.hypot(x, z - RING[1]) for x in (x0, x1) for z in (z0, z1)):
        return
    P = [(x0 + j(), -(z1 - j())), (x1 - j(), -(z1 - j())), (x1 - j(), -(z0 + j())), (x0 + j(), -(z0 + j()))]
    big = [P] if g.random() > crack else list(split(P, g))
    c = np.mean(P, 0)
    e = 0.4
    at = lambda dx, dy: float(sink(np.array(c[0] + dx), np.array(c[1] + dy)))
    # The stone is rigid: it takes the slope of its bed, and then its own, from a fifth of a degree to a degree.
    slope = lambda: g.choice([-1, 1]) * g.gamma(2.2, 0.0021)
    gx, gy = (at(e, 0) - at(-e, 0)) / (2 * e) * 0.7 + slope(), (at(0, e) - at(0, -e)) / (2 * e) * 0.7 + slope()
    dz = g.normal(0, 0.0050) + (-g.uniform(0.010, 0.026) if g.random() < 0.11 else 0)
    tone = np.clip(g.normal(0.92, 0.15), 0.55, 1.35) * (1 + np.array([0.045, 0.0, -0.06]) * g.normal(0, 1))
    if g.random() < 0.025:
        tone = tone * 1.35  # laid anew
    far = abs(c[0]) > 17 or z0 < -24
    number = g.beta(1.3, 1.5)
    for k_, q in enumerate(big):
        q = np.array(q)
        if min(np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0])) < 0.08:
            continue
        ch = [k for k in range(4) if g.random() < (0.05 if len(big) == 1 else 0.12)]
        m = q.mean(0) - c
        t = g.normal(0, 0.004, 2) if len(big) > 1 else (0, 0)
        p = flag(q, Y0 + base + at(0, 0) + dz + m[0] * gx + m[1] * gy + (g.normal(0, 0.004) if len(big) > 1 else 0), gx + t[0], gy + t[1], g, water,
                 dish=worn * g.uniform(0.3, 1.3), chips=ch, plain=far, number=number, skirt=0.07 if abs(c[0]) < 5 and z1 > -15 else 0)
        x, y = p.v[:, 0], p.v[:, 1]
        col = np.tile(np.clip(tone, 0.45, 1.6), (len(x), 1))
        p.c[:, :3] = col * (0.72 + 0.28 * p.m[:, :1])
        p.m[:, 2] = np.clip(0.9 * (1 - p.m[:, 0]) + 0.30 * fbm(np.stack([x * 0.35, y * 0.35, x * 0], -1), 3, 9) + 0.35 * smooth(14, 26, np.abs(x)) - 0.25 * np.exp(-(x / 2.6) ** 2), 0, 1)
        stones.append(p)


# The way down the middle: long stones set lengthwise between two kerb lines.
z = BACK
while z < FRONT - 0.6:
    d = g.uniform(1.5, 2.6)
    z2 = FRONT - 0.6 if z + d > FRONT - 1.7 else z + d
    c = g.normal(0, 0.16)
    lay(-1.9, c, z, z2, worn=0.007)
    lay(c, 1.9, z, z2, worn=0.007)
    z = z2
for s in (-1, 1):
    z = BACK
    while z < FRONT - 0.6:
        d = g.uniform(1.9, 3.2)
        z2 = FRONT - 0.6 if z + d > FRONT - 2.2 else z + d
        a, b = sorted((s * 1.9, s * 2.4))
        lay(a, b, z, z2, base=0.010)
        z = z2
# The field on both sides, laid in rows of uneven depth.
for s in (-1, 1):
    z = BACK
    while z < FRONT - 0.6:
        far = z < -17
        d = g.uniform(0.78, 1.18) * (1.5 if far else 1)
        z2 = FRONT - 0.6 if z + d > FRONT - 1.2 else z + d
        x, first = 2.4, True
        while x < SIDE - 0.55:
            w = g.uniform(0.6, 1.9) if first else g.uniform(1.15, 2.35) * (1.7 if x > 14 or far else 1)
            first = False
            x2 = SIDE - 0.55 if x + w > SIDE - 1.4 else x + w
            a, b = sorted((s * x, s * x2))
            lay(a, b, z, z2, worn=0.003 if x < 9 else 0)
            x = x2
        z = z2
floor = join(stones)
print('floor', floor.tris)
put(floor, 'court.floor', C, lit=True, angle=32)
# The dirt in the joints, a finger under the stones.
n0, n1 = 30, 46
X, Yy = np.meshgrid(np.linspace(-SIDE, SIDE, n0), np.linspace(-FRONT, -BACK, n1), indexing='ij')
bed = Part(np.stack([X, Yy, Y0 + sink(X, Yy) - 0.055], -1).reshape(-1, 3), quads(np.arange(n0 * n1).reshape(n0, n1)), None, 'soil')
bed.m[:, 2] = 0.55
bed.m[:, 3] = 0.6
bed.uv = bed.v[bed.f][..., :2].copy()
bed.dye((0.55, 0.52, 0.48))
put(bed, 'court.bed', C)

# ------------------------------------------------------------ the trigram ring, set in a low round of its own
ring_ = []
cx, cz, Rr = RING
for r0, r1, n, up in ((5.0, 5.42, 26, 0.055), (3.96, 4.98, 16, 0.045), (1.52, 3.94, 12, 0.045), (0.0, 1.50, 3, 0.05)):
    for k in range(n):
        a0, a1 = (k + 0.004) * 2 * math.pi / n, (k + 0.996) * 2 * math.pi / n
        m = 4 if n < 20 else 2
        if r0 == 0:
            continue
        A = np.linspace(a0, a1, m + 1)
        rr = np.array([r0 + 0.006, r0 + 0.03, (r0 + r1) / 2, r1 - 0.03, r1 - 0.006])
        zz = np.array([-0.006, 0, 0, 0, -0.012 if r1 < 5.2 else -0.02]) + up + g.normal(0, 0.004)
        V = np.stack([np.stack([cx + q * np.cos(A), -cz + q * np.sin(A), np.full(m + 1, Y0 + h)], 1) for q, h in zip(rr, zz)])
        V = np.concatenate([V, V[-1:] - np.array([0, 0, 0.12])])
        V[..., 2] += sink(V[..., 0], V[..., 1]) * 0.4
        ids = np.arange(V.shape[0] * V.shape[1]).reshape(V.shape[:2])
        ring_.append(Part(V.reshape(-1, 3), quads(ids), None, 'paving'))
        ring_[-1].m[:, 0] = np.repeat([0.7, 1, 1, 1, 0.8, 0.3], m + 1)
        ring_[-1].m[:, 2] = np.repeat([0.6, 0.1, 0.0, 0.1, 0.5, 0.8], m + 1)
        ring_[-1].dye(np.clip(g.normal(0.80, 0.08), 0.6, 1.0))
        ring_[-1].lay(g.random() * 0.7, water(ring_[-1].v[:, 0], ring_[-1].v[:, 1]) + 0.008 + g.normal(0, 0.006) - ring_[-1].v[:, 2])
disc = lathe([(1.495, 0.02), (1.49, 0.048), (1.0, 0.05), (0.5, 0.05), (0.0, 0.05)], 32, 'paving').move(cx, -cz, Y0).dye(0.78)
disc.lay(0.2, np.full(len(disc.v), -0.012))
ring_.append(disc)
p = join(ring_)
from kit import face_normals
if face_normals(p.v, p.f)[:, 2].sum() < 0:
    p.flip()
put(p, 'court.round', C, lit=True, angle=35)
t = trigrams(5.0)
t.move(cx, -cz, Y0 + 0.056)
t.v[:, 2] += sink(t.v[:, 0], t.v[:, 1]) * 0.4
put(t, 'court.trigrams', C)

# ------------------------------------------------------------ edges: kerbs, balustrades, steps at the sides
posts = [kit.to_mesh(rail_post(k, 1.62, k % 2), f'post{k}') for k in range(3)]
panels = [kit.to_mesh(rail_panel(1.98, 1.08, 3, 0), 'panel.whole'), kit.to_mesh(rail_panel(1.98, 1.08, 7, 0), 'panel.whole2'), kit.to_mesh(rail_panel(1.98, 1.08, 4, 1), 'panel.broken'), kit.to_mesh(rail_panel(1.98, 1.08, 5, 2), 'panel.stump')]
kerbs = [kit.to_mesh(stone((2.26, 0.62, 0.42), 60 + k, 0.6, 0.012, 0.08, mat='step'), f'kerb{k}') for k in range(3)]


def rail(a, b, z, gaps=(), seed=0, ruin=0.10):
    """A balustrade from a to b (Blender x, y) on ground z; gaps: (from, to) along it left open."""
    r = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    n = int(round(L / 2.28))
    d = (b - a) / L
    yaw = math.degrees(math.atan2(d[1], d[0]))
    st = L / n
    open_ = lambda s: any(p < s < q for p, q in gaps)
    for i in range(n + 1):
        s = i * st
        q = a + d * s
        if not open_(s - 0.05) or not open_(s + 0.05):
            if r.random() > ruin * 0.35:
                put(posts[int(r.integers(3))], 'rail.post', C, T(q[0], q[1], z + 0.13) @ R('Z', yaw + r.normal(0, 1.2)) @ R('X', r.normal(0, 1.1)) @ R('Y', r.normal(0, 0.9)))
        if i < n:
            m = q + d * st / 2
            put(kerbs[int(r.integers(3))], 'rail.kerb', C, T(m[0], m[1], z - 0.06 + r.normal(0, 0.012)) @ R('Z', yaw + (180 if r.random() < 0.5 else 0) + r.normal(0, 0.4)) @ R('Y', r.normal(0, 0.35)) @ S(st / 2.28, 1, 1))
            if open_(s + st / 2):
                continue
            u = r.random()
            if u < ruin * 0.45:
                continue
            k = 3 if u < ruin * 0.8 else 2 if u < ruin * 1.7 else int(r.integers(2))
            put(panels[k], 'rail.panel', C, T(m[0], m[1], z + 0.13) @ R('Z', yaw + (180 if r.random() < 0.5 else 0) + r.normal(0, 0.4)) @ R('X', r.normal(0, 0.7)) @ S(st / 2.28, 1, 1))


rail((-SIDE + 0.3, -FRONT + 0.3), (-9.0, -FRONT + 0.3), Y0, seed=1, ruin=0.12)
rail((9.0, -FRONT + 0.3), (SIDE - 0.3, -FRONT + 0.3), Y0, seed=12, ruin=0.16)
for s, sd in ((-1, 3), (1, 4)):
    rail((s * (SIDE - 0.3), -FRONT + 0.3), (s * (SIDE - 0.3), -BACK - 0.3), Y0, gaps=((29.0, 35.5),), seed=sd, ruin=0.22)
    rail((s * 4.6, -BACK - 0.3), (s * (SIDE - 0.3), -BACK - 0.3), Y0, seed=sd + 5, ruin=0.2)
    # Steps down to the soil.
    from ground import steps
    q = steps(-3.1, 3.1, 0, 2.4, -1.05, 0.0, 6, 77 + s, hollow=0.03)
    put(q, 'court.sidesteps', C, T(s * (SIDE + 2.35), -FRONT + 32.3 + 0.3, Y0) @ R('Z', 90 * s) @ T(0, 0, 0), lit=True)
    for e in (-1, 1):
        put(kerbs[0], 'rail.kerb', C, T(s * (SIDE + 1.2), -FRONT + 32.6 + e * 3.4, Y0 - 0.50) @ R('Y', s * 23.5) @ S(1.25, 1.0, 1.1))

def plain_wall(L, H, seed):
    """For the sides nobody flies past: one uneven face, the page's block pattern does the rest."""
    n = max(4, int(L / 1.6))
    U, W = np.meshgrid(np.linspace(0, L, n + 1), np.linspace(0, H, 3), indexing='ij')
    V = np.stack([U, 0.05 * W + 0.12 * fbm(np.stack([U * 0.5, W * 0.5, U * 0 + seed], -1), 3, seed), W], -1)
    p = Part(V.reshape(-1, 3), quads(np.arange(3 * (n + 1)).reshape(n + 1, 3)), None, 'ashlar')
    p.m[:, 2] = 0.5
    return p


# Walls that hold the court up. The front one is what one sees from the stair.
for x0, L, sd in ((-SIDE - 0.1, SIDE - 8.9, 5), (9.0, SIDE - 8.9, 6)):
    w = wall(L, 7.4, sd, batter=0.09, bulge=0.07)
    put(w, 'court.front', C, T(x0, -FRONT - 7.4 * 0.09, Y0 - 7.4 - 0.22), lit=True)
    cap = [kit.to_mesh(stone((2.2, 0.85, 0.34), 71 + k, 0.6, 0.015, 0.10, mat='step'), f'cap{k}') for k in range(2)] if 'cap0' not in bpy.data.meshes else [bpy.data.meshes['cap0'], bpy.data.meshes['cap1']]
    n = int(L / 2.2)
    for k in range(n + 1):
        put(cap[k % 2], 'court.cap', C, T(x0 + (k + 0.5) * L / (n + 1), -FRONT - 0.02, Y0 - 0.30 + g.normal(0, 0.012)) @ R('Z', 180 * (k % 3 == 0) + g.normal(0, 0.5)) @ S(L / (n + 1) / 2.2, 1, 1))
    # Spouts that let the rain off the court.
    for k in range(4):
        x = x0 + (k + 0.5) * L / 4
        sp = join([stone((0.34, 1.0, 0.34), 80, 0.4, 0.012, 0.05, mat='carved').move(0, -0.45, 0), lathe([(0.0, 0.0), (0.20, 0.03), (0.23, 0.16), (0.15, 0.30), (0.0, 0.34)], 10, 'carved').rot('X', 90).move(0, -0.80, 0.02),
                   box((0.10, 0.5, 0.10), 0.02, mat='carved').rot('X', 20).move(-0.10, -0.85, 0.24), box((0.10, 0.5, 0.10), 0.02, mat='carved').rot('X', 20).move(0.10, -0.85, 0.24)])
        me = bpy.data.meshes.get('spout') or kit.to_mesh(sp, 'spout')
        put(me, 'spout', C, T(x, -FRONT - 0.15, Y0 - 0.85) @ R('X', 6))
for s in (-1, 1):
    w = plain_wall(FRONT - BACK, 2.8, 8 + s)
    put(w, 'court.sidewall', C, T(s * (SIDE + 0.12), (-BACK if s < 0 else -FRONT), Y0 - 2.95) @ R('Z', 90 * s), lit=True)
w = plain_wall(SIDE - 4.6, 2.8, 12)
for s in (-1, 1):
    put(w, 'court.backwall', C, T(s * SIDE if s > 0 else -4.6, -BACK + 0.12, Y0 - 2.95) @ R('Z', 180), lit=True)

# ------------------------------------------------------------ lanterns, burner
LAMPS = []
lan = kit.to_mesh(stone_lantern(0, 3.1), 'stonelantern')
CORES = {q: kit.to_mesh(lantern_core(q, 3.1, 1 + k), f'lanterncore{k}') for k, q in enumerate((1.0, 0.75, 0.5, 0.0))}


def lantern(x, z, glow, y=Y0, s=1.0, power=0.5):
    m = page(x, y - 0.03, z) @ R('Z', g.uniform(0, 60)) @ R('X', g.normal(0, 1.2)) @ R('Y', g.normal(0, 1.2)) @ S(s)
    put(lan, 'stonelantern', C, m)
    put(CORES[glow], CORES[glow].name, C, m)
    if glow:
        LAMPS.append({'position': [x, round(y + 2.18 * s, 2), z], 'power': round(power * (0.15 + 1.05 * glow ** 1.6), 3), 'warm': round(0.70 + 0.32 * glow, 3), 'reach': 9, 'size': 0.25})


for k, (x, z, glow) in enumerate(((-9.2, 14.8, 1.0), (9.3, 15.3, 0.5), (-8.9, 2.0, 0.5), (8.7, 1.4, 1.0), (-6.6, -12.0, 0.75), (6.9, -12.6, 0.0), (-6.4, -26.0, 1.0), (6.4, -26.6, 0.75))):
    lantern(x, z, glow, s=(1.0, 1.06, 0.95)[k % 3])
# The sculptor's censer needs 15 000 triangles before its openwork holds together; this one has a fire and costs a third.
put(burner(3), 'burner', C, page(0, Y0 - 0.02, -14.0) @ R('Z', 8) @ S(1.12))
LAMPS.append({'position': [0, 42.6, -14.0], 'power': 0.8, 'reach': 9, 'size': 0.5})

can = [kit.to_mesh(candles(k, 13 - 3 * k), f'candles{k}') for k in range(2)]


def offer(x, z, y=Y0, k=0, s=1.0, power=0.35):
    """A cluster of candles and the light it gives."""
    put(can[k % 2], 'candles', C, page(x, y, z) @ R('Z', g.uniform(0, 360)) @ S(s))
    if power:
        LAMPS.append({'position': [round(x, 2), round(y + 0.75, 2), round(z + 0.25, 2)], 'power': power, 'reach': 6.5, 'size': 0.3})


# Before the swords, on the burner's step, at the feet of the gate.
for s in (-1, 1):
    offer(s * 13.75, 24.6, k=0, s=1.15, power=0.34)
    offer(s * 17.3, 25.4, k=1, s=1.15, power=0.28)
    offer(s * 15.2, 25.3, k=1, s=1.0, power=0)
    offer(s * 8.0, 14.2, k=1, s=0.9, power=0.25)
for s in (-1, 1):
    offer(s * 8.55, 32.15, k=0, s=0.95, power=0.32)
    offer(s * 10.6, 32.0, k=1, s=0.9, power=0)
offer(-1.55, -12.6, k=0, power=0.3)
offer(1.2, -12.3, k=1, power=0)

# ------------------------------------------------------------ the foot gate: two leaning columns and one mossy roof
F = page(0, Y0, -38.5) @ R('Y', 0.7)
top = 5.55
col = column(0.40, top, 91, cracks=4, bare_to=3.6, mat='timber_red')
for s in (-1, 1):
    put(col if s < 0 else bpy.data.meshes['foot.column'], 'foot.column', C, F @ T(s * 3.35, 0, 0) @ R('Y', -0.5 * s + 0.3) @ R('Z', 90 * s))
    ft = join([stone((1.25, 1.25, 0.30), 92, 0.5, 0.015, 0.09, mat='carved').move(0, 0, 0.12), stone((1.0, 1.0, 0.75), 93, 0.5, 0.015, 0.08, mat='carved').move(0, 0, 0.62), lathe([(0.52, 0.98), (0.50, 1.08), (0.38, 1.14)], 20, 'carved')])
    ft.grow(0.7)
    put(ft if s < 0 else bpy.data.meshes['foot.foot'], 'foot.foot', C, F @ T(s * 3.35, 0, 0))
    put(strap(0.385, 0.11, 4), 'foot.strap', C, F @ T(s * 3.35, 0, 2.3))
    st = tube([(s * 3.35, -2.5, 0.1), (s * 3.35, -1.2, 1.9), (s * 3.35, -0.2, 3.5)], [0.14, 0.135, 0.12], 10, mat='timber_dark')
    put(st, 'foot.strut', C, F)
    put(st, 'foot.strut', C, F @ R('Z', 180))
put(beam(6.3, 0.52, 0.36, 6, bow=0.04, mat='timber_red'), 'foot.upper', C, F @ T(0, 0, top - 0.42))
put(beam(6.3, 0.42, 0.32, 7, bow=0.05, mat='timber_red'), 'foot.lower', C, F @ T(0, 0, top - 1.50))
put(flower_panel(4.6, 0.42, 71, 2000, 0.04), 'foot.carving', C, F @ T(0, -0.17, top - 0.42))
put(bpy.data.meshes['foot.carving'], 'foot.carving', C, F @ R('Z', 180) @ T(0, -0.17, top - 0.42))
from timber import lattice
put(lattice(4.4, 0.62, 72, 2600, 0.08, 'sun'), 'foot.openwork', C, F @ T(0, 0, top - 0.98))
for x in (-2.28, 2.28):
    put(box((0.12, 0.22, 0.66), 0.02, mat='timber_red'), 'foot.post', C, F @ T(x, 0, top - 0.98))
put(box((7.7, 0.46, 0.12), 0.02, seg=(6, 1, 1), grain=0, mat='timber_red'), 'foot.plate', C, F @ T(0, 0, top - 0.06))
sp = spandrel(0.95, 0.85, 73, 0.11)
for s in (-1, 1):
    put(sp if s < 0 else bpy.data.meshes['foot.spandrel'], 'foot.spandrel', C, F @ R('Z', 0 if s < 0 else 180) @ T(-3.0, 0, top - 1.70))
    put(fist(0.46, 0.28, 3), 'foot.fist', C, F @ R('Z', 0 if s > 0 else 180) @ T(3.65, 0, top - 0.65))
d2, h2 = dougong(2, 0.36, 74, pitch=0.23, arm_h=0.165, t=0.135)
d2c, _ = dougong(2, 0.36, 75, pitch=0.23, arm_h=0.165, t=0.135, corner=1)
dm = kit.to_mesh(d2, 'foot.dougong')
for x in (-1.75, 0.0, 1.75):
    put(dm, 'foot.dougong', C, F @ T(x, 0, top) @ R('Z', g.normal(0, 1)))
put(d2c, 'foot.dougongc', C, F @ T(3.35, 0, top))
put(bpy.data.meshes['foot.dougongc'], 'foot.dougongc', C, F @ R('Z', 180) @ T(3.35, 0, top))
rf = Roof(5.35, 2.15, top + h2 - 0.38, lift=0.85, push=0.26, gable=1.5, reach=3.2, seed=9, sag=0.10, slope=0.27, curve=0.15, overhang=1.42, pitch=0.31, cover=0.09)
PIECES = {n: kit.bare_mesh(p, n, 60) for n, p in {**tile_runs(), **small_pieces()}.items()}
under, a_ = rf.under()
rdg, b_ = rf.ridges(0.62, 0.36, 0.4)
for part, n in ((under, 'under'), (rdg, 'ridges'), (rf.gables(), 'gables')):
    put(part, 'foot.' + n, C, F @ R('Y', -0.5))
for n, m in rf.tiles() + a_ + b_:
    put(PIECES[n], n, C, F @ R('Y', -0.5) @ m)
pl = []
for s in (-1, 1):
    pl.append(tube([(-3.75, s * 0.72, top + h2 + 0.05), (0, s * 0.72, top + h2 + 0.03), (3.75, s * 0.72, top + h2 + 0.05)], 0.10, 8, mat='timber_dark'))
pl.append(box((6.7, 0.14, 0.7), 0.02, seg=(5, 1, 1), grain=0, mat='timber_dark').move(0, 0, top + h2 + 0.1))
pl.append(box((6.7, 0.04, h2), 0.01, seg=(5, 1, 1), grain=0, mat='plaster_red').move(0, 0, top + h2 / 2))
put(join(pl), 'foot.purlins', C, F)
ch = kit.to_mesh(kit.sculpted('chiwen', chiwen(1.05, 4, 2200), 2600, trim=0.20), 'foot.chiwen')
a, b = rf.ends()
zr = rf.at(np.array([0.0]), np.array([-1e-6]), np.array([rf.yh]))[0, 2]
for e in (-1, 1):
    m = F @ T(b * e, 0, zr) @ (R('Z', 180) if e > 0 else np.eye(4)) @ S(1.2)
    put(ch, 'foot.chiwen', C, m)
    slot('slot_chiwen', C, m, (0.95, 0.3, 1.05))
for k, (x, glow, tip) in enumerate(((-1.9, 0.95, 5), (1.9, 0.6, 9))):
    put(silk_lantern(0.72, 0.33, 5 + k, 0.30, glow, 0.3 + 0.2 * k), f'foot.lantern{k}', C, F @ T(x, 0, top - 1.72) @ R('Y', -tip))
    LAMPS.append({'position': [x, Y0 + top - 1.72 - 0.85, -38.4], 'power': round(0.55 * glow, 2), 'warm': 0.72 + 0.3 * glow, 'reach': 9, 'size': 0.3})

# ------------------------------------------------------------ weeds in the joints
tufts = [kit.to_mesh(weed(k, 0.42 + 0.1 * k, 'grass'), f'weed{k}') for k in range(3)]
n = 0
while n < 110:
    x, z = g.uniform(-26.2, 26.2), g.uniform(-39.4, 44)
    # Along the edges, where nobody walks and no water stands.
    if min(26.4 - abs(x), z + 39.6, 44.2 - z) > abs(g.normal(0, 1.1)) or abs(x) < 5 or sink(np.array(x), np.array(-z)) < -0.03:
        continue
    put(tufts[n % 3], 'weed', C, page(x, Y0 - 0.03 + float(sink(np.array(x), np.array(-z))), z) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.6, 1.25)))
    n += 1
json.dump(LAMPS, open(os.path.join(OUT, 'lamps.court.json'), 'w'))
kit.report(C)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'court.blend'))
