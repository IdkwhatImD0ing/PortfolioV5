"""The stone way from the library up to the stele forest: five arches on piers that go down into the rock, laid by the
same hands as the jade slips' two bridges (scroll/scroll_ways.py, whose arch and pier it uses: a ring of wedge stones, a
closed vault, walls without a hole). A pack of its own, steles-way.

    box.sh run steles/steles_way.py
    then: MSYS_NO_PATHCONV=1 node scripts/stage/box.mjs node /root/stage/steles/steles_pack.mjs steles steles-way

in/steles/way-ground.json is the rock under it in the stele stop's plan (made from the rock packs; its use is only how deep
the piers go).
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [os.path.join(STAGE, 'scroll'), os.path.join(STAGE, 'library'), os.path.join(STAGE, 'shelf'), os.path.join(STAGE, 'gate'), STAGE]
import bpy
import numpy as np
import ringhall as H

H.fresh()
import kit
import export_raw
import scroll_ways as W
from kit import R, S, T, box, fbm, put
from props import rail_panel, rail_post

C = 'way'
WIDE = W.WIDE
A, B = np.array([0, -138.9, -20.02]), np.array([0, -56.6, -0.34])
SPANS = 5
O = H.place((5.0, 185.0, -905.0), 40.6)
G = json.load(open(os.path.join(STAGE, 'in', 'steles', 'way-ground.json')))


def rock(x0, x1, y0, y1):
    """Lowest rock in a rectangle of the plan."""
    ix = [int(np.clip(round((v - G['x0']) / G['step']), 0, G['nx'] - 1)) for v in (x0, x1)]
    iy = [int(np.clip(round((v - G['y0']) / G['step']), 0, G['ny'] - 1)) for v in (y0, y1)]
    h = np.array(G['h']).reshape(G['nx'], G['ny'])[ix[0]:ix[1] + 1, iy[0]:iy[1] + 1]
    return float(np.percentile(h, 12))


def build():
    d = B - A
    run = math.hypot(d[0], d[1])
    F = O @ T(*A) @ R('Z', math.degrees(math.atan2(d[1], d[0])))
    L, rise = run / SPANS, d[2] / SPANS
    r = np.random.default_rng(77)
    me = kit.to_mesh(W.span(L, rise, 61), 'steles.wayspan')
    posts = [kit.to_mesh(rail_post(40 + k, 1.45, k), f'steles.waypost{k}') for k in range(2)]
    sl = rise / L
    m = int(round(L / 2.15))
    panels = [rail_panel(L / m - 0.28, 1.0, 9 + k, k // 2) for k in range(3)]
    for q in panels:
        q.v[:, 2] += q.v[:, 0] * sl
    panels = [kit.to_mesh(q, f'steles.waypanel{k}') for k, q in enumerate(panels)]
    for i in range(SPANS):
        put(me, me.name, C, F @ T(i * L, 0, i * rise))
        for s in (-1, 1):
            y = s * (WIDE / 2 - 0.12)
            for k in range(m + (i == SPANS - 1)):
                x = i * L + (k + 0.5) * L / m
                z = x * sl + 0.12
                put(posts[int(r.integers(2))], posts[0].name, C, F @ T(x - L / m / 2, y, z - sl * L / m / 2) @ R('Z', r.normal(0, 1.2)) @ R('X', r.normal(0, 1.0)))
                if k < m and r.random() > 0.03:
                    j = 2 if r.random() < 0.07 else int(r.integers(2))
                    put(panels[j], panels[j].name, C, F @ T(x, y, z) @ R('X', r.normal(0, 0.6)))
    pm = {}
    for i in range(1, SPANS):
        z = i * rise
        y = A[1] + i * L
        low = rock(-4.5, 4.5, y - 3, y + 3)
        h = round((A[2] + z - low + 4) / 3) * 3
        print('pier', i, 'at', round(y, 1), 'rock', round(low, 1), 'height', h)
        if h not in pm:
            pm[h] = kit.to_mesh(W.pier(h, 31 + h), f'steles.waypier{h}')
        put(pm[h], pm[h].name, C, F @ T(i * L, 0, z - 0.9))
    # Abutments that die into the rock on both sides.
    for x, z, k, deep in ((0.5, 0, 1, 15.0), (run - 0.5, d[2], 2, 17.0)):
        q = box((3.4, WIDE + 0.5, deep), 0.04, seg=(2, 3, 8), mat='ashlar')
        q.v += 0.05 * fbm(q.v * 0.8 + k, 3, k)[:, None]
        q.grow(0.3 + 0.5 * fbm(q.v * 0.4, 3, k))
        put(q, f'steles.wayend{k}', C, F @ T(x, 0, z - 0.25 - deep / 2))
        # A threshold slab where the stair meets the ground.
        t = kit.stone((0.62, WIDE - 0.3, 0.34), 900 + k, 0.7, 0.014, 0.07, mat='step')
        put(t, f'steles.waysill{k}', C, F @ T(-0.18 if k == 1 else run + 0.18, 0, z - 0.12))


build()
kit.report(C)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
H.air(objs)
H.tidy(objs)
bpy.context.view_layer.update()
os.makedirs(os.path.join(STAGE, 'out', 'steles'), exist_ok=True)
export_raw.write([o for o in kit.collection(C).objects if o.type == 'MESH'], os.path.join(STAGE, 'out', 'steles', 'steles-way'))
