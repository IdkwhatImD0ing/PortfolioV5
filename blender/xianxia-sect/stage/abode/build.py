"""Builds the abode and writes its raw arrays: box.sh run abode/build.py [parts] [--rough]

Parts: cave balcony garden ways. All parts asked for are made in one scene, so they shade each other in the bake of
small-scale open air. --rough takes fewer rays."""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np

import common
from common import G, OUT, STAGE

sys.path.insert(0, STAGE)
import export_raw

ALL = ['cave', 'balcony', 'garden', 'ways']
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
parts = [a for a in args if a in ALL] or ALL
rough = '--rough' in args
t0 = time.time()
lamps = {}
for p in parts:
    if not os.path.exists(os.path.join(common.HERE, p + '.py')):
        continue
    common.LAMPS.clear()
    __import__(p).build()
    lamps[p] = list(common.LAMPS)
    G.report(p)
    print(p, 'built', round(time.time() - t0, 1), 's')

s = bpy.context.scene
bpy.context.view_layer.update()


def solid(m):
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    t.links.new(t.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return m


for m in bpy.data.materials:
    solid(m)
s.world = bpy.data.worlds.new('w')
s.world.light_settings.distance = 1.1
s.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'OPTIX'
pr.get_devices()
for d in pr.devices:
    d.use = d.type == 'OPTIX'
s.cycles.device = 'GPU'
s.cycles.samples = 12 if rough else 48
s.render.bake.target = 'VERTEX_COLORS'
# A mesh that stands in many places is asked at up to five of them: one that happens to be buried does not blacken all.
users = {}
for o in s.objects:
    if o.type == 'MESH':
        users.setdefault(o.data.name, []).append(o)
rep = {k: u[0] for k, u in users.items()}
lists, at, P, N = [], 0, [], []
for u in users.values():
    me = u[0].data
    if me.materials[0].name.startswith(('cloth', 'paper')) or me.get('open'):
        continue
    n = len(me.vertices)
    co, no = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    ask = [u[int(len(u) * f)] for f in ((0.1, 0.3, 0.5, 0.7, 0.9) if len(u) > 5 else (0.25, 0.75) if len(u) > 1 else (0.5,))]
    for o in ask:
        m = np.array(o.matrix_world)
        P.append(co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
        q = no.reshape(-1, 3) @ np.linalg.inv(m[:3, :3]) * np.sign(np.linalg.det(m[:3, :3]))
        N.append(q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9))
    lists.append((me, at, n, len(ask)))
    at += n * len(ask)
P, N = np.concatenate(P), np.concatenate(N)
side = np.cross(N, np.where(np.abs(N[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]))
side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
up = np.cross(N, side)
Cc = P + N * 0.007
V = np.stack([Cc, Cc + side * 0.0012, Cc + up * 0.0012], 1).reshape(-1, 3)
mid = V.mean(0)   # far from the origin single precision would swallow the specks
big = bpy.data.meshes.new('specks')
big.vertices.add(len(V))
big.vertices.foreach_set('co', (V - mid).astype(np.float32).reshape(-1))
big.loops.add(len(V))
big.loops.foreach_set('vertex_index', np.arange(len(V), dtype=np.int32))
big.polygons.add(len(P))
big.polygons.foreach_set('loop_start', np.arange(0, len(V), 3, dtype=np.int32))
big.update(calc_edges=True)
big.materials.append(solid(bpy.data.materials.new('plain')))
big.color_attributes.active_color = big.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
ob = bpy.data.objects.new('specks', big)
s.collection.objects.link(ob)
# The whole scene stands near the origin for the bake.
moved = [o for o in s.objects if o is not ob and o.parent is None]
for o in moved:
    o.matrix_world = common.G.Matrix.Translation([-float(x) for x in mid]) @ o.matrix_world
bpy.context.view_layer.update()
for o in bpy.data.objects:
    o.select_set(False)
ob.select_set(True)
bpy.context.view_layer.objects.active = ob
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
ao = np.empty(len(V) * 4, np.float32)
big.color_attributes['ao'].data.foreach_get('color', ao)
ao = np.clip(ao.reshape(-1, 3, 4)[:, :, 0].mean(1), 0, 1)
print('open air: mean', ao.mean(), 'dark', (ao < 0.2).mean(), round(time.time() - t0, 1), 's')
bpy.data.objects.remove(ob)
for o in moved:
    o.matrix_world = common.G.Matrix.Translation([float(x) for x in mid]) @ o.matrix_world
bpy.context.view_layer.update()
OWN_UV = ('timber_red', 'timber_dark', 'cloth', 'rope', 'paper_lit', 'grass', 'fern', 'bamboo', 'old_paper', 'bark')
for me, i, n, k_ in lists:
    air = np.sort(ao[i:i + n * k_].reshape(k_, n), 0)[(k_ * 3) // 5]
    mk = np.empty(n * 4, np.float32)
    k = me.color_attributes['masks']
    k.data.foreach_get('color', mk)
    mk = mk.reshape(-1, 4)
    mk[:, 0] = np.clip(air ** 0.7 * (0.4 + 0.6 * mk[:, 0]) * 1.1, 0.03, 1)
    k.data.foreach_set('color', mk.reshape(-1))
for o in rep.values():
    me = o.data
    own = np.array([m.name.startswith(OWN_UV) for m in me.materials])
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', lt)
    uv = np.empty(len(me.loops) * 2, np.float32)
    layer = me.uv_layers.active.uv
    layer.foreach_get('vector', uv)
    uv = uv.reshape(-1, 2) * np.repeat(own[mi], lt)[:, None]
    layer.foreach_set('vector', (np.round(uv * 100) / 100).astype(np.float32).reshape(-1))
    k = me.color_attributes['masks']
    mk = np.empty(len(me.vertices) * 4, np.float32)
    k.data.foreach_get('color', mk)
    mk = mk.reshape(-1, 4)
    full = mk[:, 1] >= 0.999
    mk[:, 0] = np.round(mk[:, 0] * 31) / 31
    mk[:, 2:] = np.round(mk[:, 2:] * 15) / 15
    mk[:, 1] = full
    k.data.foreach_set('color', mk.reshape(-1))
os.makedirs(os.path.join(OUT, 'raw'), exist_ok=True)
for p in parts:
    col = bpy.data.collections.get(p)
    if col is None:
        continue
    export_raw.write([o for o in col.objects if o.type == 'MESH'], os.path.join(OUT, 'raw', 'abode-' + p))
    json.dump(lamps[p], open(os.path.join(OUT, f'lamps-{p}.json'), 'w'))
print('done', round(time.time() - t0, 1), 's')
