"""Turns the cleaned shapes into slot_ meshes: material by name, deep folds darkened, moss where it would grow.

    blender -b --python sculpt/finish.py -- [piece,...]

Reads /root/ai/clean/<piece>.npz (clean.py). Writes stage/out/sculpt/<piece>.json/.bin for the packer and
stage/out/sculpt/sculpt.blend with every finished piece as a mesh named slot_<piece>.
"""
import json
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import export_raw

PIECES = json.load(open(os.path.join(HERE, 'pieces.json')))
OUT = os.path.join(os.path.dirname(HERE), 'out', 'sculpt')
BLEND = os.path.join(OUT, 'sculpt.blend')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
names = args[0].split(',') if args and args[0] != 'all' else list(PIECES)
os.makedirs(OUT, exist_ok=True)

if os.path.exists(BLEND):
    bpy.ops.wm.open_mainfile(filepath=BLEND)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
where = os.environ.get('BAKE', 'CPU')  # the processor by default, so a model can hold the card meanwhile
prefs.compute_device_type = 'OPTIX' if where == 'GPU' else 'NONE'
if where == 'GPU':
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
sc.cycles.device = where
sc.cycles.samples = 64
if sc.world is None:
    sc.world = bpy.data.worlds.new('w')


def material(name):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        colour = {'carved': (0.36, 0.35, 0.32), 'bronze': (0.16, 0.13, 0.08), 'tile_glaze': (0.02, 0.09, 0.08), 'gilt': (0.7, 0.45, 0.12)}
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*colour.get(name, (0.3, 0.3, 0.3)), 1)
        b.inputs['Roughness'].default_value = 0.35 if name in ('tile_glaze', 'gilt') else 0.7
        b.inputs['Metallic'].default_value = 0.9 if name in ('bronze', 'gilt') else 0
    return m


def folds(ob, reach):
    """How open each point is to the sky within `reach` metres, 0 to 1."""
    me = ob.data
    at = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = at
    sc.world.light_settings.distance = reach
    for o in sc.objects:
        o.hide_render = o is not ob
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='AO')
    got = np.empty(len(at.data) * 4, np.float32)
    at.data.foreach_get('color', got)
    me.color_attributes.remove(at)
    return got.reshape(-1, 4)[:, 0]


for name in names:
    src = f'/root/ai/clean/{name}.npz'
    p = PIECES[name]
    if name.startswith('part_') or not os.path.exists(src):
        continue
    z = np.load(src)
    v, f, n = z['v'], z['f'], z['n']
    old = bpy.data.objects.get('slot_' + name)
    if old:
        bpy.data.meshes.remove(old.data)
    me = bpy.data.meshes.new('slot_' + name)
    me.from_pydata(v.tolist(), [], f.tolist())
    me.materials.append(material(p['material']))
    me.validate()
    me.update()
    ob = bpy.data.objects.new('slot_' + name, me)
    sc.collection.objects.link(ob)
    me.shade_smooth()
    big = float((v.max(0) - v.min(0)).max())
    near, wide = folds(ob, big * 0.02), folds(ob, big * 0.12)
    # A vertex can lie just inside a crease and come out black; let its neighbours lift it a little.
    open_ = np.clip(0.25 + 0.75 * near, 0, 1) * np.clip(0.45 + 0.55 * wide, 0, 1)
    if len(me.vertices) == len(n):
        me.normals_split_custom_set_from_vertices(n.tolist())
    height = v[:, 2] / max(float(v[:, 2].max()), 1e-6)
    moss = p.get('moss', 0)
    growth = np.clip(moss * ((1 - wide) * 1.1 + np.clip(n[:, 2], 0, 1) * 0.35 + np.clip(0.35 - height, 0, 1) * 0.9), 0, 1)
    m = np.zeros((len(v), 4), np.float32)
    m[:, 0] = open_
    m[:, 2] = growth
    at = me.color_attributes.new('masks', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', m.reshape(-1))
    ob['size'] = [round(float(x), 3) for x in v.max(0) - v.min(0)]
    print(f'SLOT {ob.name}: {len(me.polygons)} triangles, {p["material"]}, size {list(ob["size"])}, '
          f'openness {open_.min():.2f}..{np.median(open_):.2f}..{open_.max():.2f}', flush=True)

for o in sc.objects:
    o.hide_render = False
    o.location = (0, 0, 0)
for name in names:
    ob = bpy.data.objects.get('slot_' + name)
    if ob:
        export_raw.write([ob], os.path.join(OUT, name))
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
print('BLEND', BLEND, [o.name for o in sc.objects])
