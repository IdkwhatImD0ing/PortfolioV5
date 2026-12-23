"""Bakes small-scale open air into every mesh and writes the packs' raw arrays.

    box.sh run gate/export.py            everything the four builders saved
    box.sh run gate/export.py gate       only that part (the others still cast their shade)
"""
import json
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, STAGE]
import export_raw

OUT = os.path.join(STAGE, 'out', 'gate')
PARTS = ['gate', 'court', 'stair', 'monuments']
want = [a for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if a in PARTS] or PARTS

bpy.ops.wm.read_factory_settings(use_empty=True)
part_of = {}
for p in PARTS:
    with bpy.data.libraries.load(os.path.join(OUT, p + '.blend')) as (src, dst):
        dst.objects = src.objects
    for o in dst.objects:
        if o:
            bpy.context.scene.collection.objects.link(o)
            part_of[o.name] = p
s = bpy.context.scene
bpy.context.view_layer.update()  # places come alive only now
def solid(m):
    """Something for the baking rays to hit: a material without nodes lets them through."""
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    t.links.new(t.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return m


for m in bpy.data.materials:
    solid(m)
s.world = bpy.data.worlds.new('w')
s.world.light_settings.distance = 0.9
s.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'OPTIX'
pr.get_devices()
for d in pr.devices:
    d.use = d.type == 'OPTIX'
s.cycles.device = 'GPU'
s.cycles.samples = 48
s.render.bake.target = 'VERTEX_COLORS'
LEAF = {'grass', 'fern', 'needles', 'leaves', 'ivy', 'shrub', 'blossom'}
for o in bpy.data.objects:
    if o.type == 'MESH':
        name = o.data.materials[0].name.split('.')[0]
        if name in LEAF:
            o.hide_render = True
rep = {}
for o in s.objects:
    if o.type == 'MESH' and part_of[o.name] in want and not o.hide_render:
        rep.setdefault(o.data.name, o)
# Cycles cannot bake a vertex without hitting the faces around it, so every vertex gets a speck of a triangle a few
# millimetres off the surface, facing the way it faces, and the light is baked onto the specks. Every shape is baked
# once, at the place it is first used.
lists, at, P, N = [], 0, [], []
for o in rep.values():
    me = o.data
    if me.materials[0].name.startswith('cloth') or me.get('open'):
        continue
    n = len(me.vertices)
    co, no = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    m = np.array(o.matrix_world)
    P.append(co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
    q = no.reshape(-1, 3) @ np.linalg.inv(m[:3, :3]) * np.sign(np.linalg.det(m[:3, :3]))
    N.append(q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9))
    lists.append((me, at, n))
    at += n
P, N = np.concatenate(P), np.concatenate(N)
side = np.cross(N, np.where(np.abs(N[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]))
side /= np.linalg.norm(side, axis=1, keepdims=True)
up = np.cross(N, side)
C = P + N * 0.007
V = np.stack([C, C + side * 0.0008, C + up * 0.0008], 1).reshape(-1, 3)
big = bpy.data.meshes.new('specks')
big.vertices.add(len(V))
big.vertices.foreach_set('co', V.astype(np.float32).reshape(-1))
big.loops.add(len(V))
big.loops.foreach_set('vertex_index', np.arange(len(V), dtype=np.int32))
big.polygons.add(len(P))
big.polygons.foreach_set('loop_start', np.arange(0, len(V), 3, dtype=np.int32))
big.update(calc_edges=True)
big.materials.append(solid(bpy.data.materials.new('plain')))
big.color_attributes.active_color = big.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
ob = bpy.data.objects.new('specks', big)
s.collection.objects.link(ob)
for o in bpy.data.objects:
    o.select_set(False)
ob.select_set(True)
bpy.context.view_layer.objects.active = ob
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
ao = np.empty(len(V) * 4, np.float32)
big.color_attributes['ao'].data.foreach_get('color', ao)
ao = np.clip(ao.reshape(-1, 3, 4)[:, :, 0].mean(1), 0, 1)
print('open air: mean', ao.mean(), 'dark', (ao < 0.2).mean())
for me, i, n in sorted(lists, key=lambda t: -t[2])[:26]:
    print('  air', me.name, n, round(float(ao[i:i + n].mean()), 2))
bpy.data.objects.remove(ob)
for me, i, n in lists:
    mk = np.empty(n * 4, np.float32)
    k = me.color_attributes['masks']
    k.data.foreach_get('color', mk)
    mk = mk.reshape(-1, 4)
    mk[:, 0] = np.clip(ao[i:i + n] ** 0.7 * (0.4 + 0.6 * mk[:, 0]) * 1.1, 0.03, 1)
    k.data.foreach_set('color', mk.reshape(-1))
# The page projects most of its pictures from the world: a uv there only splits vertices. Masks in steps the eye cannot
# tell apart pack far smaller.
OWN_UV = ('timber_red', 'timber_dark', 'cloth', 'rope', 'paper_lit', 'grass', 'fern')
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
    # How deep a stone lies under its water needs every step there is.
    deep = np.zeros(len(mk), bool)
    rust = mk[:, 2].copy() if me.name.startswith('blade') else None
    tn = me.color_attributes.get('tint')
    if tn is not None:
        t4 = np.empty(len(mk) * 4, np.float32)
        tn.data.foreach_get('color', t4)
        deep = t4.reshape(-1, 4)[:, 3] < 0.495
    keep = mk[:, 3].copy()
    mk[:, 2:] = np.round(mk[:, 2:] * 15) / 15
    mk[deep, 3] = keep[deep]
    if rust is not None:
        mk[:, 2] = rust
    mk[:, 1] = full
    k.data.foreach_set('color', mk.reshape(-1))
slots = []
for o in s.objects:
    if o.type == 'EMPTY' and o.name.startswith('slot_'):
        m = np.array(o.matrix_world)
        slots.append({'slot': o.name.split('.')[0], 'part': part_of[o.name], 'size': list(o['size']), 'blender_matrix': np.round(m, 5).tolist()})
json.dump(slots, open(os.path.join(OUT, 'slots.json'), 'w'))
for p in want:
    export_raw.write([o for o in s.objects if part_of.get(o.name) == p and o.type == 'MESH'], os.path.join(OUT, 'raw', 'gate-' + ('paifang' if p == 'gate' else p)))
