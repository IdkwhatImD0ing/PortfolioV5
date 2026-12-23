"""The Heart-Mirror Terrace: everything people built on it.

    box.sh run terrace/terrace.py [--shots 195,205,217] [--close mirror,pavilion,shore,path] [--draft] [--backs]
"""
import json
import math
import os
import sys

if '--backs' in sys.argv:
    os.environ['SHOW_BACKS'] = '1'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

import bridge_stones as B
import ground as G
import kit as K
import mirror as M
import parts as Q
import pavilion as V2
import view as V
from kit import Geo, P, R, S, T, TAU

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def option(name):
    return [x for x in ARGS[ARGS.index(name) + 1].split(',') if x] if name in ARGS else []


def covered(p):
    """True where platform, altar, bridge or steps already stand, so paths and shore stones leave room."""
    q = np.array([p[0], p[1], 70, 1.0])
    along, off = (np.linalg.inv(B.LANDING) @ q)[:2]
    if along < B.APRON + 0.9 and abs(off) < 3.2:
        return True
    a = (np.linalg.inv(M.BASE) @ q)[:2]
    if abs(a[0]) < M.T1[0] + 0.35 and M.T1[1] - 0.3 < a[1] < M.T1[2] + 0.35:
        return True
    if abs(a[0]) < 3.2 and M.T1[1] - 4.6 < a[1] < 0:
        return True
    if M.T1[0] < a[0] < M.T1[0] + 1.6 and abs(a[1] + 2.2) < 1.5:
        return True
    if np.linalg.norm(np.array(p[:2]) - P(-92.1, 0, -161.0)[:2]) < 1.5:
        return True
    return False


def build():
    import bpy
    K.fresh()
    c, cm = K.coll('site'), K.coll('mirror')
    shared = {
        'post': {k: [Q.post(i + 10 * j, k).mesh(f'post.{k}{i}') for i in range(2)] for j, k in enumerate(('bud', 'drum', 'ball', 'stump'))},
        'panel': {k: [Q.panel(i, k).mesh(f'panel.{k}{i}') for i in range(2)] for k in ('whole', 'broken', 'low')},
        'lantern': [Q.lantern(1, 2.3).mesh('lantern')],
        'tiles': Q.tile_set(2),
    }
    bank, bed, paving = K.Bank(c, 'terrace'), Geo(), Geo()
    B.terrace_stones(bank)
    Q.stones(bank)
    V2.bank_stones(bank)
    G.bank_stones(bank)
    lamps = []
    base = V2.platform(bank, bed, paving, c, shared)
    zt = V2.timberwork(base, c)
    V2.board(base, zt, c)
    V2.roof(base, zt, c, shared['tiles'])
    V2.flute(c)
    lamps += V2.paper_lanterns(c, base, zt)
    V2.zigzag(bank, bed)
    V2.stepping(bank)
    fire = M.build(cm, bank, bed, paving, shared)
    lamps.append((fire, dict(power=15, reach=9, size=0.35, flicker=0.16)))
    G.pond_edge(bank, c, covered)
    G.paths(bank, c, covered)
    arrive = math.atan2(*(K.TERRACE_END[:2] - G.MID)[::-1])
    G.rim_wall(bank, [(arrive, 0.13)])
    lamps += [(p, dict(power=5, reach=7)) for p in G.furnish(c, shared, bank)]
    B.arrival(bank, paving, bed, G.ground)
    K.put(paving.mesh('terrace.paving'), 'terrace.paving', c, lit=True)
    K.put(bed.mesh('terrace.bed'), 'terrace.bed', c)
    G.outline_file()
    return c, cm, lamps


def main():
    import bpy
    c, cm, lamps = build()
    a = np.linspace(0, TAU, 96, endpoint=False)
    V.stand_ins(pond=G.pond_radius(a))
    solid = [o for o in c.objects if o.type == 'MESH'] + [o for o in cm.objects if o.type == 'MESH']
    if '--draft' not in ARGS:
        K.bake_masks([o for o in solid if o.name != 'mirror.face'], distance=1.8, samples=96, growth=0.7, drips=0.4)
    import export_raw
    export_raw.write([o for o in c.objects if o.type == 'MESH'], os.path.join(V.OUT, 'terrace-site'))
    export_raw.write([o for o in cm.objects if o.type == 'MESH'], os.path.join(V.OUT, 'terrace-mirror'))
    page = lambda p: [round(float(v), 3) for v in (p[0], p[2], -p[1])]
    json.dump({'lamps': [{'position': page(p), **k} for p, k in lamps], 'mirror': M.facts()}, open(os.path.join(V.OUT, 'terrace-lamps.json'), 'w'))
    sizes = sorted(((len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons), o.data.name) for o in {o.data.name: o for o in solid}.values()), reverse=True)
    print('unique', sum(s for s, _ in sizes), sizes[:14])
    K.save('terrace')
    V.light()
    for f in option('--shots'):
        V.at_frame(int(f))
        V.shoot(f'terrace-f{f}', samples=80)
    m = M.BASE[:3, 3]
    views = {
        'mirror': (m + M.BASE[:3, :3] @ np.array([3, -21, 9.5]), m + np.array([0, 0, 6.8]), 40),
        'rim': (m + M.BASE[:3, :3] @ np.array([4.5, -9, 10.5]), m + M.BASE[:3, :3] @ np.array([1.5, 0, 10.6]), 38),
        'head': (m + M.BASE[:3, :3] @ np.array([-1.2, -7, 13.2]), m + M.BASE[:3, :3] @ np.array([0.9, 0, 12.6]), 40),
        'cradle': (m + M.BASE[:3, :3] @ np.array([-5, -11, 5.2]), m + np.array([0, 0, 3.4]), 42),
        'pavilion': (P(-88, 77.5, -160), P(-102, 73.6, -180), 36),
        'roof': (P(-98, 81.5, -170), P(-101.5, 76, -177.5), 34),
        'board': (P(-96, 75.0, -166), P(-100.8, 73.4, -176), 34),
        'zigzag': (P(-86, 73.5, -160), P(-97, 69.8, -168), 45),
        'shore': (P(-74, 74, -168), P(-88, 69.8, -186), 45),
        'path': (P(-62, 74.5, -153), P(-76, 69.5, -161), 45),
        'shrine': (P(-62.5, 72.2, -192.0), P(-59.6, 70.9, -196.4), 42),
        'stele': (P(-78.4, 72.6, -146.6), P(-80.6, 71.2, -151.4), 42),
        'censer': (P(-97.5, 74.6, -196.5), P(-100.6, 73.4, -204.5), 36),
        'top': (P(-88, 125, -160), P(-95, 70, -184), 42),
    }
    for k in option('--close'):
        V.look(*views[k])
        V.shoot(f'terrace-close-{k}', exposure=1.5)


main()
