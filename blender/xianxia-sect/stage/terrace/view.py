"""Previews of the bridge and terrace on the rented card: the light of path frame 100, stand-ins for the rock and
water that other people build, and the page's own camera."""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import kit as K
from kit import P

CAMERA = os.path.join(K.STAGE, 'in', 'terrace', 'camera.json')
OUT = os.path.join(K.STAGE, 'out', 'terrace')
SUN = (-45.0, 6.5)


def light(turn=SUN[0], high=SUN[1], sun=4.5, sky=0.55):
    a, h = math.radians(turn), math.radians(high)
    d = Vector((math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h)))
    s = bpy.data.lights.new('sun', 'SUN')
    s.energy, s.color, s.angle = sun, (1.0, 0.62, 0.34), math.radians(0.9)
    ob = bpy.data.objects.new('sun', s)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    w = bpy.context.scene.world or bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    n, l = nt.nodes, nt.links
    n.clear()
    out, bg = n.new('ShaderNodeOutputWorld'), n.new('ShaderNodeBackground')
    co, dot, up = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeSeparateXYZ')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = d
    l.new(co.outputs['Generated'], dot.inputs[0])
    l.new(co.outputs['Generated'], up.inputs[0])
    r1, r2, m = n.new('ShaderNodeValToRGB'), n.new('ShaderNodeValToRGB'), n.new('ShaderNodeMix')
    m.data_type = 'RGBA'
    for r, stops in ((r1, ((0.0, (0.20, 0.25, 0.36)), (0.08, (0.36, 0.42, 0.55)), (0.5, (0.10, 0.18, 0.36)))),
                     (r2, ((0.0, (0.5, 0.36, 0.3)), (0.06, (1.5, 0.85, 0.5)), (0.45, (0.25, 0.32, 0.5))))):
        e = r.color_ramp.elements
        e[0].position, e[0].color = stops[0][0], (*stops[0][1], 1)
        e[1].position, e[1].color = stops[2][0], (*stops[2][1], 1)
        x = e.new(stops[1][0])
        x.color = (*stops[1][1], 1)
        l.new(up.outputs[2], r.inputs[0])
    f = n.new('ShaderNodeMapRange')
    f.inputs['From Min'].default_value, f.inputs['From Max'].default_value = 0.55, 1.0
    l.new(dot.outputs['Value'], f.inputs[0])
    l.new(f.outputs[0], m.inputs[0])
    l.new(r1.outputs[0], m.inputs[6])
    l.new(r2.outputs[0], m.inputs[7])
    l.new(m.outputs[2], bg.inputs[0])
    bg.inputs[1].default_value = sky
    l.new(bg.outputs[0], out.inputs[0])


def rock(name, at, radius, top, foot, seed, c, seg=(56, 60)):
    """A stand-in shaft of granite."""
    def fn(u, v):
        a = u * K.TAU
        z = foot + (top - foot) * np.minimum(v / 0.88, 1)
        r = radius * (1.0 + 0.25 * (1 - v)) * np.where(v > 0.88, np.maximum(1 - (v - 0.88) / 0.12, 0), 1)
        p = np.stack([np.cos(a), np.sin(a), z / 22], 1)
        k = 1 + 0.28 * K.fbm(p * [1.6, 1.6, 0.6], seed, 4) + 0.08 * K.fbm(p * [5, 5, 3], seed + 5, 3)
        z = z + np.where(v > 0.88, 1.4 * K.fbm(np.stack([np.cos(a) * r, np.sin(a) * r, z * 0], 1) * 0.3, seed + 8, 3), 0)
        return np.stack([at[0] + np.cos(a) * r * k, at[1] + np.sin(a) * r * k, z], 1)
    g = K.Geo()
    v, q, _, _, _ = K.grid(fn, *seg)
    g.add(v, q, mat='cliff')
    return K.put(g.mesh(name), name, c)


def stand_ins(pond=None, bridge=True):
    """Rock, court, terrace ground and water, only for previews: never exported."""
    c = K.coll('stand-ins')
    for i, k in enumerate(K.SITE['PEAKS']):
        rock(f"peak{i}", (k['at'][0], -k['at'][1]), k['radius'], k['top'], -60, i + 3, c)
    n = K.NEEDLE
    rock('needle', n[:2], 6.6, n[2] - 2.0, -40, 31, c)
    disc = K.Geo()
    v, q, _, _, _ = K.lathe([(7.0, -3.0), (6.4, -0.55), (0.0, -0.5)], 40)
    disc.add(v + n, q, None, 'soil')
    K.put(disc.mesh('needle-top'), 'needle-top', c)
    g = K.Geo()
    v, q, t = K.stone((54, 85, 30), np.random.default_rng(4), b=1.0, inset=2, seg=(12, 18, 6), amount=1.0, chips=0)
    g.add(v + [0, -2.5 - 0.6, 25 - 0.05], q, t, mat='cliff')
    K.put(g.mesh('court'), 'court', c)
    # The summit, from the rock person's own ground when its height picture is there.
    import ground as G
    n, m = 220, 246
    X, Y = np.meshgrid(np.linspace(-150, -40, n), np.linspace(122, 245, m), indexing='ij')
    z = G.height(np.stack([X.ravel(), Y.ravel()], 1))
    if not G.known():
        d = np.hypot(X.ravel() + 95, Y.ravel() - 185)
        z = np.where(d < 45, 69.98, 20.0)
        z = np.where(G.shore(np.stack([X.ravel(), Y.ravel()], 1)) < 0, 68.6, z)
    i = np.arange(n * m).reshape(n, m)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    q = q[(z[q].min(1) > 40) & (np.ptp(z[q], 1) < 12)]
    g = K.Geo()
    g.add(np.stack([X.ravel(), Y.ravel(), z], 1), q, None, 'turf')
    K.put(g.mesh('summit'), 'summit', c)
    if pond is not None:
        g = K.Geo()
        a = np.linspace(0, K.TAU, 96, endpoint=False)
        r = pond_radius(a, pond) + 2
        for z, m in ((69.6, 'water'), (68.7, 'gravel')):
            v = np.concatenate([np.stack([-96 + np.cos(a) * r, 181 + np.sin(a) * r, a * 0 + z], 1), [[-96, 181, z]]])
            i = np.arange(96)
            g.add(v, None, np.stack([i, (i + 1) % 96, i * 0 + 96], 1), mat='iron' if m == 'water' else m)
        ob = K.put(g.mesh('water'), 'water', c)
        ob.data.materials[list(ob.data.materials.keys()).index('iron')] = water()
    return c


def smooth01(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def pond_radius(a, pond):
    return np.interp(np.mod(a, K.TAU), np.linspace(0, K.TAU, len(pond) + 1), np.append(pond, pond[0]))


def water():
    m = bpy.data.materials.new('water_preview')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.012, 0.02, 0.018, 1)
    b.inputs['Roughness'].default_value = 0.03
    b.inputs['Alpha'].default_value = 0.93
    return m


def _cam():
    sc = bpy.context.scene
    ob = bpy.data.objects.get('cam')
    if ob is None:
        ob = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        sc.collection.objects.link(ob)
        ob.data.sensor_fit = 'VERTICAL'
        ob.data.clip_start, ob.data.clip_end = 0.1, 3000
    sc.camera = ob
    return ob


def at_frame(f, yaw=0, pitch=0):
    import json
    global _frames
    try:
        _frames
    except NameError:
        _frames = json.load(open(CAMERA))['frames']
    r = _frames[f - 1]
    ob = _cam()
    x, y, z, w = r['q']
    q = Quaternion((w, x, y, z)) @ Quaternion((0, 1, 0), math.radians(yaw)) @ Quaternion((1, 0, 0), math.radians(pitch))
    ob.matrix_world = Matrix.Translation(Vector(P(*r['p']))) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ q.to_matrix().to_4x4()
    ob.data.angle_y = math.radians(r['fovY'])


def look(eye, target, fov=35):
    ob = _cam()
    e, t = Vector(eye), Vector(target)
    ob.matrix_world = Matrix.Translation(e) @ (e - t).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    ob.data.angle_y = math.radians(fov)


def shoot(name, size=(1280, 720), samples=96, exposure=0.6):
    K.gpu()
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPTIX'
    sc.cycles.max_bounces = 5
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 90
    os.makedirs(OUT, exist_ok=True)
    sc.render.filepath = os.path.join(OUT, name + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('SHOT', name)
