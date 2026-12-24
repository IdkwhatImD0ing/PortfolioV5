"""The stele forest, built whole. box.sh run steles/steles.py [--draft]"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'terrace'), os.path.dirname(HERE)]
import time

import kit as K
import parts as Q
import steles_kit as X
import steles_site as W

DRAFT = '--draft' in sys.argv
t0 = time.time()
K.fresh()
stones, house = K.coll('stones'), K.coll('house')
shared = {
    'post': {k: [Q.post(i + 10 * j, k).mesh(f'post.{k}{i}') for i in range(2)] for j, k in enumerate(('bud', 'stump'))},
    'panel': {k: [Q.panel(i, k).mesh(f'panel.{k}{i}') for i in range(2)] for k in ('whole', 'broken', 'low')},
    'tiles': Q.tile_set(5),
}
for me in shared['tiles']['cover']:
    for v in me.vertices:            # larger tiles than the pond pavilion's: this roof is three times as big
        v.co.x *= 1.38
        v.co.y *= 1.48
        v.co.z *= 1.38
for me in [shared['tiles']['disc'], shared['tiles']['drip'], *shared['tiles']['beast']]:
    for v in me.vertices:
        v.co *= 1.36
bank, bed = K.Bank(house, 'steles'), K.Geo()
W.extra_stones(bank)
W.ground(house, bank, bed)
W.drifts(stones)
lamps, spots = W.forest(stones, bank)
print('forest', round(time.time() - t0, 1))
W.terrace(house, bank, bed, shared)
lamps += W.pavilion(house, bank, shared)
W.corridors(house)
W.towers(house, bank, bed)
lamps += W.small_things(house, bank, shared)
at, ends = W.ginkgo(stones)
# The way in from the library is a pack of its own: steles_way.py.
print('towers and tree', round(time.time() - t0, 1))
K.put(bed.mesh('steles.bed'), 'steles.bed', house)
# The great roofs' pan and cover instances go to a pack of their own, so the pavilion's other parts load first.
if not DRAFT:
    K.bake_masks([o for c in (stones, house) for o in c.objects if o.type == 'MESH'], distance=2.6, samples=64, growth=0.6, drips=0.45)
    X.open_air(('steles.leaflitter', 'steles.drift'))
    print('masks', round(time.time() - t0, 1))
X.place('steles', (stones, house))
X.export('steles', {'steles-stones': stones, 'steles-house': house}, lamps)
b = X.base_of('steles')
page = lambda p: [round(float(v), 2) for v in (lambda q: (q[0], q[2], -q[1]))(b[:3, :3] @ K.np.asarray(p, float) + b[:3, 3])]
json.dump({'ginkgo': {'trunk': page(at), 'plan': at.tolist(), 'branch_ends': [[*page(e[:3]), e[3]] for e in ends]}, 'steles': [{'at': page(s[:3]), 'turn': s[3], 'title': s[4]} for s in spots]}, open(os.path.join(K.STAGE, 'out', 'steles', 'steles-places.json'), 'w'), ensure_ascii=False)
print('done', round(time.time() - t0, 1))
