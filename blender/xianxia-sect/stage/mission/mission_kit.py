"""What every script of the mission hall starts with: paths, the stop's own axes, rails, lamps, saving."""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(STAGE, 'gate'), os.path.join(STAGE, 'shelf')]
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np

import kit
from kit import R, S, T, put

OUT = os.path.join(STAGE, 'out', 'mission')
os.makedirs(OUT, exist_ok=True)
YAW = 39.4
# The stop's plan (x right, y away from the entrance, z up) in Blender's world: layout.ts, STOPS mission.
O = T(-150, 625, 140) @ R('Z', YAW)
HALF = R('Z', 180)
LAMPS = []


def lamp(x, y, z, power, reach, size=0.25, warm=1.0, flicker=0.05):
    q = O @ np.array([x, y, z, 1.0])
    LAMPS.append({'position': [round(float(q[0]), 3), round(float(q[2]), 3), round(float(-q[1]), 3)], 'power': power, 'warm': warm, 'reach': reach, 'size': size, 'flicker': flicker})


def shared(name, make, angle=48):
    return bpy.data.meshes.get(name) or kit.to_mesh(make(), name, angle)


def rails(col, a, b, z, gaps=(), seed=0, ruin=0.08):
    """A stone balustrade from a to b (plan x, y) on ground z; gaps: (from, to) along it left open."""
    from props import rail_panel, rail_post
    from kit import stone
    r = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    n = max(1, int(round(L / 2.28)))
    d = (b - a) / L
    yaw = math.degrees(math.atan2(d[1], d[0]))
    st = L / n
    open_ = lambda s: any(p < s < q for p, q in gaps)
    posts = [shared(f'rail.post{k}', lambda: rail_post(k, 1.62, k % 2)) for k in range(3)]
    panels = [shared(f'rail.panel{k}', lambda: rail_panel(*q)) for k, q in enumerate(((1.98, 1.08, 3, 0), (1.98, 1.08, 7, 0), (1.98, 1.08, 4, 1), (1.98, 1.08, 5, 2)))]
    kerbs = [shared(f'rail.kerb{k}', lambda: stone((2.26, 0.62, 0.42), 60 + k, 0.6, 0.012, 0.08, mat='step')) for k in range(3)]
    for i in range(n + 1):
        s = i * st
        q = a + d * s
        if not open_(s - 0.05) or not open_(s + 0.05):
            if r.random() > ruin * 0.3:
                put(posts[int(r.integers(3))], 'rail.post', col, O @ T(q[0], q[1], z + 0.13) @ R('Z', yaw + r.normal(0, 1.0)) @ R('X', r.normal(0, 0.9)) @ R('Y', r.normal(0, 0.8)))
        if i < n:
            m = q + d * st / 2
            put(kerbs[int(r.integers(3))], 'rail.kerb', col, O @ T(m[0], m[1], z - 0.06 + r.normal(0, 0.01)) @ R('Z', yaw + (180 if r.random() < 0.5 else 0)) @ S(st / 2.28, 1, 1))
            if open_(s + st / 2):
                continue
            u = r.random()
            if u < ruin * 0.4:
                continue
            k = 3 if u < ruin * 0.7 else 2 if u < ruin * 1.5 else int(r.integers(2))
            put(panels[k], 'rail.panel', col, O @ T(m[0], m[1], z + 0.13) @ R('Z', yaw + (180 if r.random() < 0.5 else 0) + r.normal(0, 0.4)) @ R('X', r.normal(0, 0.6)) @ S(st / 2.28, 1, 1))


def save(part):
    json.dump(LAMPS, open(os.path.join(OUT, f'lamps.{part}.json'), 'w'))
    bpy.context.view_layer.update()
    kit.report(part)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, part + '.blend'))


def defs_of(path, names):
    """Functions of a script that builds its things as soon as it is imported (gate/monuments.py), without running it."""
    import ast
    src = open(os.path.join(STAGE, path), encoding='utf-8').read()
    tree = ast.parse(src)
    space = {k: getattr(kit, k) for k in dir(kit) if not k.startswith('__')}
    import carving
    import props
    space.update({k: getattr(m, k) for m in (props, carving, kit) for k in dir(m) if not k.startswith('__')})
    space.update(math=math, np=np, bpy=bpy, SLACK=0.76)
    tree.body = [n for n in tree.body if isinstance(n, ast.FunctionDef)]
    exec(compile(tree, path, 'exec'), space)
    return [space[n] for n in names]


def slabs(x0, x1, y0, y1, z, keep=None, seed=0, long_=(1.0, 2.0), deep=(0.9, 1.3), mat='paving', coarse=None, sink=None, tone=0.98, joint=0.008):
    """Slabs in rows between x0..x1 and y0..y1. keep(x, y): False = no stone there. coarse(x, y): True where a plain stone
    will do. sink(x, y): how far the ground has gone down. A list of Parts."""
    from ground import flag
    from kit import fbm
    r = np.random.default_rng(seed)
    out = []
    y = y0
    while y < y1 - 0.01:
        d = r.uniform(*deep)
        y2 = y1 if y + d > y1 - deep[0] * 0.6 else y + d
        x = x0 - r.uniform(0, long_[0])
        while x < x1 - 0.01:
            w = r.uniform(*long_)
            a, b = max(x, x0), min(x + w, x1)
            x += w
            cx, cy = (a + b) / 2, (y + y2) / 2
            if b - a < 0.15 or (keep and not keep(cx, cy)):
                continue
            j = joint
            zz = z + (float(sink(cx, cy)) if sink else 0)
            gx = gy = 0.0
            if sink:
                gx, gy = (float(sink(cx + 0.5, cy)) - float(sink(cx - 0.5, cy))) * 0.8, (float(sink(cx, cy + 0.5)) - float(sink(cx, cy - 0.5))) * 0.8
            ch = [k for k in range(4) if r.random() < 0.07]
            plain = bool(coarse and coarse(cx, cy))
            p = flag([(a + j, y + j), (b - j, y + j), (b - j, y2 - j), (a + j, y2 - j)], zz + r.normal(0, 0.007) - (r.uniform(0.01, 0.03) if r.random() < 0.06 else 0), gx + r.normal(0, 0.004), gy + r.normal(0, 0.004), r, None, plain=plain, skirt=0 if plain else 0.06, mat=mat, chips=ch)
            t = np.clip(r.normal(tone, 0.17), 0.6, 1.9) * (1 + np.array([0.045, 0, -0.06]) * r.normal(0.6, 1))
            if r.random() < 0.03:
                t = t * 1.3
            p.dye(t)
            p.grow(np.clip(0.45 * fbm(p.v * 0.22, 3, 9) + 0.15 * (p.m[:, 0] < 0.9), 0, 1))
            out.append(p)
        y = y2
    return out
