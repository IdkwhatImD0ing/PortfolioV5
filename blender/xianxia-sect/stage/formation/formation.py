"""The great formation, built whole. box.sh run formation/formation.py [--draft]"""
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'steles'), os.path.join(os.path.dirname(HERE), 'terrace'), os.path.dirname(HERE)]
import numpy as np

import formation_floor as F
import formation_parts as P
import kit as K
import parts as Q
import steles_kit as X
import steles_site as W
from kit import R, T

DRAFT = '--draft' in sys.argv
t0 = time.time()
K.fresh()
plaza, house = K.coll('plaza'), K.coll('house')
shared = {
    'post': {k: [Q.post(i + 10 * j, k).mesh(f'post.{k}{i}') for i in range(2)] for j, k in enumerate(('bud', 'stump'))},
    'panel': {k: [Q.panel(i, k).mesh(f'panel.{k}{i}') for i in range(2)] for k in ('whole', 'broken', 'low')},
}
tiles = Q.tile_set(6)
for me in tiles['cover']:
    for v in me.vertices:
        v.co.x *= 1.38
        v.co.y *= 1.48
        v.co.z *= 1.38
for me in [tiles['disc'], tiles['drip'], *tiles['beast']]:
    for v in me.vertices:
        v.co *= 1.36
tiles['chiwen'] = X.geo_of(*X.thin(*X.raw_mesh('chiwen')[:2], 6000), 'tile_glaze').mesh('formation.chiwen')
bank = K.Bank(house, 'formation')
W.extra_stones(bank)
bed = F.floor(plaza)
P.dais(plaza, bank)
print('floor', round(time.time() - t0, 1))
P.sphere(plaza)
lamps = P.columns(plaza)
more, flames = P.fires(plaza, bank)
lamps += more
P.banners(plaza)
print('things', round(time.time() - t0, 1))
lamps += P.gate(house, bank, tiles, -47.2, [(-10.6, -4.4, 6.0), (-4.4, 4.4, 9.8), (4.4, 10.6, 6.0)], '护宗大阵')
lamps += P.gate(house, bank, tiles, 47.0, [(-3.9, 3.9, 7.6)], None)
P.edge(house, bank, shared)
# The aprons before the two gates.
g = K.Geo()
r = K.rng('aprons', 1)
W.region(g, r, -7.5, -64.6, 7.5, -49.6, 0.0, 0, mat='marble', row=(0.9, 1.3), long=(1.3, 2.4), grown=0.5, settle=0.01, lost=0)
W.region(g, r, -4.5, 49.6, 4.5, 62.0, 0.0, 0, mat='marble', row=(0.9, 1.3), long=(1.3, 2.4), grown=0.5, settle=0.01, lost=0)
K.put(g.mesh('formation.apron'), 'formation.apron', house)
for x, y0, y1 in ((7.5, -64.6, -49.6), (4.5, 49.6, 62.0)):
    bed.add([[-x, y0, -0.06], [x, y0, -0.06], [x, y1, -0.06], [-x, y1, -0.06]], [[0, 1, 2, 3]], None, 'soil', tint=0.6)
# The long stair in from the jade slips comes with the scroll's packs, the one out to the abode with the abode's: they
# end at (0, -64.4) and (0, 62), on these aprons.
K.put(bed.mesh('formation.bed'), 'formation.bed', house)
if not DRAFT:
    K.bake_masks([o for c in (plaza, house) for o in c.objects if o.type == 'MESH'], distance=2.6, samples=64, growth=0.5, drips=0.4)
X.place('formation', (plaza, house))
X.export('formation', {'formation-plaza': plaza, 'formation-gates': house}, lamps)
b = X.base_of('formation')
page = lambda p: [round(float(v), 2) for v in (lambda q: (q[0], q[2], -q[1]))(b[:3, :3] @ np.asarray(p, float) + b[:3, 3])]
ax = lambda v: [round(float(x), 4) for x in (lambda q: (q[0], q[2], -q[1]))(b[:3, :3] @ np.asarray(v, float))]
json.dump({'flames': [{'at': page(f[:3]), 'height': f[3]} for f in flames], 'sphere': page(P.MID), 'axes': [ax(t[:3, 2]) for t in P.TILT], 'jade eyes': [page([math.cos(a) * F.RUN_R, math.sin(a) * F.RUN_R, 10.05]) for a in F.STATION]}, open(os.path.join(K.STAGE, 'out', 'formation', 'formation-places.json'), 'w'))
print(open(os.path.join(K.STAGE, 'out', 'formation', 'formation-places.json')).read()[-600:])
print('done', round(time.time() - t0, 1))
