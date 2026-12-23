"""The great stair: two flights beside a carved way, landings, side walls with balustrades. box.sh run gate/stair.py"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np

import kit
from kit import OUT, Part, R, S, T, fbm, join, page, put, quads, smooth, stone
from carving import spirit_slab
from ground import flag, steps
from props import lantern_core, rail_panel, rail_post, stone_lantern, weed

C = 'stair'
g = np.random.default_rng(41)
# Landings as (upper z, lower z, height) in page axes, from the court down. Between them the steps run.
# A landing starts at its point of STAIR.profile and runs outwards, so the stair is never below the profile the rock follows.
LAND = [(45.0, 45.6, 40.0), (60.0, 62.6, 31.4), (80.0, 82.6, 19.7), (100.0, 102.6, 8.6), (120.0, 122.6, -3.2), (141.0, 143.0, -21.0)]
WAY, KERB, FL, SIDE = 1.72, 2.12, 7.45, 9.0
LEAN = 0.65  # rise over run of the flights, near enough


def wet_side(x):
    """Damp comes down the outer edge of the right flight and leaves it dark."""
    return smooth(5.7, 7.0, x)


for i in range(len(LAND) - 1):
    (_, zt, yt), (zb, zb2, yb) = LAND[i], LAND[i + 1]
    near = i < 3
    rise, run = yt - yb, zb - zt
    n = int(round(rise / (0.215 if near else 0.43)))
    for s in (-1, 1):
        a, b = sorted((s * KERB, s * FL))
        p = steps(a, b, -zb, -zt, yb, yt, n, 100 + i * 2 + (s > 0), hollow=0.026, wet=wet_side if s > 0 else None, stones=(0.75, 2.1) if near else (2.6, 2.7), broken=0.055, fine=i < 2)
        put(p, 'stair.flight' if i < 2 else 'stair.low', C, lit=True, angle=28)
    slope = rise / run
    ang = math.degrees(math.atan(slope))
    L = math.hypot(rise, run)
    # What lies under the steps, so no light comes through a joint.
    v = np.array([(-SIDE, -zb, yb - 0.35), (SIDE, -zb, yb - 0.35), (SIDE, -zt, yt - 0.35), (-SIDE, -zt, yt - 0.35)])
    put(Part(v, [[0, 1, 2, 3]], None, 'soil'), 'stair.bed', C)
    M = lambda x, d, up=0.0: T(x, -zb + d * math.cos(math.radians(ang)), yb + d * math.sin(math.radians(ang)) + up) @ R('X', ang)
    # The carved way.
    k = max(1, int(round(L / 5.25)))
    ln = L / k
    kinds = ['wave', 'rise', 'cloud', 'fall']
    for j in range(k):
        kind = kinds[(j + i) % 4] if not (i == 0 and j == k - 1) else 'rise'
        me = bpy.data.meshes.get('way.' + kind)
        if me is None:
            me = kit.to_mesh(spirit_slab(WAY * 2 - 0.03, 5.2, kind, {'wave': 3, 'rise': 1, 'cloud': 2, 'fall': 9}[kind], {'rise': 9500, 'fall': 9500, 'cloud': 5500, 'wave': 6500}[kind]), 'way.' + kind)
        put(me, 'way.' + kind, C, M(0, (j + 0.5) * ln, 0.17 + g.normal(0, 0.012)) @ R('Z', g.normal(0, 0.25)) @ R('Y', g.normal(0, 0.4)) @ S(1, (ln - 0.02) / 5.2, 1))
    # Kerbs beside it and the sloping caps of the side walls.
    for w_, x0, name, h_, up in ((0.40, (WAY + KERB) / 2, 'kerb', 0.42, 0.10), (1.50, (FL + SIDE) / 2 - 0.02, 'cap', 0.62, 0.16)):
        kk = max(1, int(round(L / 2.45)))
        l2 = L / kk
        for s in (-1, 1):
            for j in range(kk):
                q = (j + (s > 0) * 2) % 3
                me = bpy.data.meshes.get(f'stair.{name}{q}') or kit.to_mesh(stone((w_, 2.42, h_), 130 + q + (name == 'cap') * 5, 0.55, 0.014, 0.10, freq=1.6, mat='step' if name == 'kerb' else 'carved').grow(lambda v: 0.25 + 0.5 * fbm(v * 0.9 + q, 3, 7)), f'stair.{name}{q}')
                put(me, f'stair.{name}', C, M(s * x0, (j + 0.5) * l2, up - h_ / 2 + 0.16 + g.normal(0, 0.012)) @ (R('Z', 180) if g.random() < 0.5 else np.eye(4)) @ R('Z', g.normal(0, 0.3)) @ R('Y', g.normal(0, 0.5)) @ S(1, (l2 - 0.012) / 2.42, 1))
    # Balustrades: upright posts, panels sheared along the slope.
    np_ = max(2, int(round(run / 1.95)))
    st = run / np_
    r = np.random.default_rng(200 + i)
    for s in (-1, 1):
        x = s * 8.42
        for j in range(np_ + 1):
            y = -zb + j * st
            z = yb + j * st * slope + 0.44
            if r.random() > 0.03:
                q = int(r.integers(3))
                me = bpy.data.meshes.get(f'post{q}') or kit.to_mesh(rail_post(q, 1.62, q % 2), f'post{q}')
                put(me, 'rail.post', C, T(x, y, z - 0.12) @ R('Y', r.normal(0, 1.1)) @ R('X', r.normal(0, 0.9)))
            if j < np_:
                u = r.random()
                if u < 0.04:
                    continue
                q = 3 if u < 0.07 else 2 if u < 0.17 else int(r.integers(2))
                args = [(1.98, 1.08, 3, 0), (1.98, 1.08, 7, 0), (1.98, 1.08, 4, 1), (1.98, 1.08, 5, 2)][q]
                nm = f'panel{q}'
                me = bpy.data.meshes.get(nm)
                if me is None:
                    p = rail_panel(*args)
                    p.v[:, 2] += p.v[:, 0] * LEAN  # an object cannot be sheared, so the mesh is
                    p.n = None
                    me = kit.to_mesh(p, nm)
                tip = math.degrees(math.atan(slope) - math.atan(LEAN))
                put(me, 'rail.panel', C, T(x, y + st / 2, z + slope * st / 2 + 0.02) @ R('X', tip) @ R('Z', 90) @ S(st / 2.28, 1, 1))
    # Foot stones that stop the side walls at the landings.
    for s in (-1, 1):
        for z_, y_ in ((zb + 0.15, yb), (zt - 0.05, yt)):
            pass

# ------------------------------------------------------------ landings
LAMPS = []
lan = kit.to_mesh(stone_lantern(5, 3.3), 'stairlantern')
CORES = {q: kit.to_mesh(lantern_core(q, 3.3, 11 + k), f'staircore{k}') for k, q in enumerate((1.0, 0.7, 0.45))}


def lantern(m, at, glow, power, reach):
    put(lan, 'stairlantern', C, m)
    put(CORES[glow], CORES[glow].name, C, m)
    LAMPS.append({'position': at, 'power': round(power * (0.15 + 1.05 * glow ** 1.6), 3), 'warm': round(0.70 + 0.32 * glow, 3), 'reach': reach, 'size': 0.25})


for i, (za, zb, y) in enumerate(LAND[1:5]):
    d = zb - za
    out = []
    x = -FL
    while x < FL - 0.01:
        w = g.uniform(1.7, 2.7)
        x2 = FL if x + w > FL - 1.2 else x + w
        zc = za + d * g.uniform(0.42, 0.58)
        for a, b in ((za, zc), (zc, zb)):
            e = g.uniform(0.004, 0.010)
            P = [(x + e, -b + e), (x2 - e, -b + e), (x2 - e, -a - e), (x + e, -a - e)]
            q = flag(P, y + g.normal(0, 0.005), g.normal(0, 0.004), g.normal(0, 0.005), g, None, skirt=0.35 if b == zb else 0.1, chips=[k for k in range(4) if g.random() < 0.08], mat='step')
            q.dye(np.clip(g.normal(0.95, 0.14), 0.6, 1.4) * (1 + np.array([0.03, 0, -0.045]) * g.normal(0, 1)))
            q.m[:, 2] = np.clip(0.8 * (1 - q.m[:, 0]) + 0.25, 0, 1)
            out.append(q)
        x = x2
    put(join(out), 'stair.landing', C, lit=True)
    for s in (-1, 1):
        ped = join([stone((1.75, d + 0.35, 0.9), 140 + i, 0.5, 0.016, 0.10, mat='carved').move(0, 0, 0.15), stone((1.95, d + 0.55, 0.24), 150 + i, 0.5, 0.016, 0.10, mat='carved').move(0, 0, 0.68)])
        ped.grow(0.3 + 0.4 * fbm(ped.v * 0.8, 3, 60 + i))
        me = put(ped if s < 0 else bpy.data.meshes[f'landing.block{i}'], f'landing.block{i}', C, T(s * 8.35, -(za + zb) / 2, y))
        q = 1.05
        lantern(T(s * 8.35, -(za + zb) / 2, y + 0.78) @ R('Z', g.uniform(0, 60)) @ R('X', g.normal(0, 1.1)) @ R('Y', g.normal(0, 1.1)) @ S(q),
                [round(s * 8.35, 2), round(y + 0.78 + 2.32 * q, 2), round((za + zb) / 2, 2)], (1.0, 0.45, 0.7, 1.0)[(i + (s > 0)) % 4], 0.75 if i == 0 else 0.4, 11)
# The head of the stair: two high blocks that end the walls, with lanterns.
for s in (-1, 1):
    ped = join([stone((1.9, 1.9, 1.25), 161, 0.5, 0.018, 0.11, mat='carved').move(0, 0, 0.25), stone((2.15, 2.15, 0.26), 162, 0.5, 0.018, 0.11, mat='carved').move(0, 0, 0.98)])
    ped.grow(0.35)
    put(ped if s < 0 else bpy.data.meshes['head.block'], 'head.block', C, page(s * 8.55, 40.0, 45.5) @ R('Z', 90 * (s > 0)))
    lantern(page(s * 8.55, 41.08, 45.5) @ R('X', g.normal(0, 0.9)) @ S(1.12), [s * 8.55, round(41.08 + 2.32 * 1.12, 2), 45.5], 0.7 if s < 0 else 1.0, 0.9, 12)
# The top edge of the court between the flights and the slabs.
out = []
for a, b in ((-SIDE + 0.1, -4.6), (-4.6, -1.7), (-1.7, 1.7), (1.7, 4.7), (4.7, SIDE - 0.1)):
    out.append(stone((b - a - 0.012, 1.15, 0.40), int(170 + a), 0.9, 0.012, 0.07, mat='step', bottom=False).move((a + b) / 2, -45.05, 39.795 + g.normal(0, 0.006)))
put(join(out), 'stair.sill', C, lit=True)

# ------------------------------------------------------------ outer faces of the side walls, only as high as the rock leaves them bare
for i in range(3):
    (_, zt, yt), (zb, _, yb) = LAND[i], LAND[i + 1]
    for s in (-1, 1):
        n = 14
        t = np.linspace(0, 1, n)
        y = -zb + (zb - zt + 2.6) * t
        z = yb + (yt - yb) * np.clip(t * (zb - zt + 2.6) / (zb - zt), 0, 1) + 0.02
        x0 = s * (SIDE - 0.03)
        rows = [np.stack([np.full(n, x0 + s * 0.13 * h), y, z - h], 1) for h in (0, 0.9, 2.2, 4.4, 7.5)]
        V = np.stack(rows)
        V[..., 0] += s * 0.06 * fbm(V * 0.5, 3, 5)
        ids = np.arange(V.shape[0] * n).reshape(V.shape[0], n)
        p = Part(V.reshape(-1, 3), quads(ids), None, 'ashlar')
        if (kit.face_normals(p.v, p.f)[:, 0].sum() > 0) != (s > 0):
            p.flip()
        p.uv = p.v[p.f][..., [1, 2]].copy()
        p.m[:, 2] = np.clip(0.4 + 0.5 * fbm(p.v * 0.3, 3, 6), 0, 1)
        put(p, 'stair.outer', C, lit=True)

# ------------------------------------------------------------ weeds where nobody treads
tufts = [kit.to_mesh(weed(k + 20, 0.24 + 0.05 * k, 'grass'), f'stairweed{k}') for k in range(3)]
for i in range(3):
    (_, zt, yt), (zb, _, yb) = LAND[i], LAND[i + 1]
    n = int(round((yt - yb) / 0.215))
    for _ in range(62 if i < 2 else 40):
        s = g.choice([-1, 1])
        x = s * (g.choice([KERB + 0.10 + abs(g.normal(0, 0.12)), FL - 0.08 - abs(g.normal(0, 0.35)), g.uniform(KERB, FL)], p=[0.42, 0.55, 0.03]))
        k = g.integers(1, n)
        zf = zb - k * (zb - zt) / n
        put(tufts[int(g.integers(3))], 'stairweed', C, page(x, yb + k * (yt - yb) / n - 0.02, zf + 0.03) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.55, 1.2)))
json.dump(LAMPS, open(os.path.join(OUT, 'lamps.stair.json'), 'w'))
kit.report(C)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'stair.blend'))
