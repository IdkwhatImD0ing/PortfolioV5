"""Turnaround sheets of raw shapes, in plain clay under a low sun: front, three quarter, side, back.

    blender -b --python turn.py -- <out folder> <pixels> <mesh> [...]      (.ply or .obj, y up as the models give it)
    blender -b --python turn.py -- <out folder> <pixels> slot:<file.blend> (every slot_ mesh in a finished file)
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
out, px, files = args[0], int(args[1]), args[2:]
os.makedirs(out, exist_ok=True)
VIEWS = [('front', 0), ('quarter', 40), ('side', 90), ('back', 180)]

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
where = os.environ.get('TURN', 'CPU')  # the processor by default, so a model can hold the card meanwhile
prefs.compute_device_type = 'OPTIX' if where == 'GPU' else 'NONE'
if where == 'GPU':
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
sc.cycles.device = where
sc.render.threads_mode = 'FIXED'
sc.render.threads = 8
sc.cycles.samples = 24
sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = px
sc.view_settings.view_transform = 'AgX'
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.quality = 92
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.32, 0.38, 0.46, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 4.5
sun.data.angle = math.radians(2)
sun.data.color = (1, 0.93, 0.84)
sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
sc.collection.objects.link(cam)
sc.camera = cam
clay = bpy.data.materials.new('clay')
clay.use_nodes = True
clay.use_fake_user = True
b = clay.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.42, 0.4, 0.37, 1)
b.inputs['Roughness'].default_value = 0.75


def shoot(ob, name):
    ob.data.materials.clear()
    ob.data.materials.append(clay)
    n = len(ob.data.vertices)
    co = np.empty(n * 3, np.float32)
    ob.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3) @ np.array(ob.matrix_world.to_3x3()).T + np.array(ob.matrix_world.translation)
    lo, hi = co.min(0), co.max(0)
    mid, size = (lo + hi) / 2, hi - lo
    reach = float(max(size[2], math.hypot(size[0], size[1])))
    cam.data.ortho_scale = reach * 1.06
    cam.data.clip_end = reach * 10
    for view, turn in VIEWS:
        a = math.radians(turn)
        way = Vector((math.sin(a), -math.cos(a), 0.12)).normalized()
        cam.location = Vector(mid) + way * reach * 3
        cam.rotation_euler = (-way).to_track_quat('-Z', 'Y').to_euler()
        # the sun keeps its place beside the camera, so every side shows its relief
        s = a - math.radians(55)
        sun.rotation_euler = (-Vector((math.sin(s), -math.cos(s), 0.55))).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{out}/{name}_{view}.jpg'
        bpy.ops.render.render(write_still=True)
    print('TURN', name, len(ob.data.polygons), [round(float(v), 3) for v in size], flush=True)


for f in files:
    if f.startswith('slot:'):
        with bpy.data.libraries.load(f[5:]) as (src, dst):
            dst.objects = [n for n in src.objects if n.startswith('slot_')]
        for ob in dst.objects:
            sc.collection.objects.link(ob)
            ob.hide_render = True
        bpy.context.view_layer.update()
        for ob in dst.objects:
            ob.hide_render = False
            shoot(ob, ob.name)
            ob.hide_render = True
        continue
    if f.endswith('.ply'):
        bpy.ops.wm.ply_import(filepath=f, forward_axis='NEGATIVE_Z', up_axis='Y')
    else:
        bpy.ops.wm.obj_import(filepath=f, forward_axis='NEGATIVE_Z', up_axis='Y')
    ob = bpy.context.selected_objects[0]
    ob.data.shade_flat()
    shoot(ob, f.split('/')[-2] + '-' + os.path.basename(f).rsplit('.', 1)[0])
    bpy.data.objects.remove(ob)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
