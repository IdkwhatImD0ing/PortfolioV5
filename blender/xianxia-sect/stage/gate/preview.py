"""Pictures of what the gate scripts made, lit like the page around frame 100. Run on the box.

    box.sh run gate/preview.py --blend gate --shots 93,70:0:4 --near "0,57,40>0,57,12" --samples 64 --out look
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OUT = os.path.join(os.path.dirname(HERE), 'out', 'gate')

LOOK = {  # colour, roughness, metal, worn colour, colour on top
    'ashlar': ((.20, .19, .17), .8, 0, (.34, .32, .29), (.05, .07, .02)), 'paving': ((.19, .18, .165), .7, 0, (.32, .30, .27), (.05, .07, .02)),
    'step': ((.23, .22, .20), .75, 0, (.38, .36, .32), (.05, .07, .02)), 'carved': ((.27, .26, .235), .75, 0, (.40, .38, .34), (.10, .11, .06)),
    'boulder': ((.20, .19, .17), .85, 0, (.33, .31, .28), (.05, .08, .02)), 'cliff': ((.2, .19, .17), .85, 0, (.33, .31, .28), (.05, .08, .02)),
    'timber_red': ((.17, .022, .014), .5, 0, (.20, .165, .13), None), 'timber_dark': ((.055, .036, .024), .7, 0, (.20, .17, .14), None),
    'timber_paint': ((.030, .095, .095), .65, 0, (.21, .175, .14), None), 'tile_glaze': ((.018, .055, .045), .28, 0, (.17, .11, .08), (.05, .07, .02)),
    'tile_grey': ((.10, .10, .10), .75, 0, (.2, .19, .18), (.05, .07, .02)), 'gilt': ((.83, .50, .17), .38, 1, (.05, .03, .02), None),
    'bronze': ((.19, .135, .08), .5, .85, (.6, .4, .2), None), 'iron': ((.085, .075, .07), .6, .8, (.3, .28, .26), None),
    'cloth_red': ((.18, .02, .015), .9, 0, None, None), 'cloth_dark': ((.02, .055, .06), .9, 0, None, None), 'cloth_gold': ((.30, .19, .06), .8, 0, None, None),
    'rope': ((.22, .17, .10), .9, 0, None, None), 'lacquer_black': ((.012, .011, .012), .3, 0, (.09, .06, .04), None),
    'steel': ((.16, .165, .18), .36, .95, None, (.13, .045, .018)), 'soil': ((.07, .055, .035), .95, 0, None, (.05, .08, .02)), 'grass': ((.06, .10, .025), .8, 0, None, None), 'moss': ((.05, .08, .02), .95, 0, None, None),
}


def looks():
    for m in bpy.data.materials:
        name = m.name.split('.')[0]
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        N, L = nt.nodes.new, nt.links.new
        out = N('ShaderNodeOutputMaterial')
        if name in ('paper_lit', 'ember', 'jade_glow'):
            e = N('ShaderNodeEmission')
            e.inputs[0].default_value = (1, .42, .13, 1)
            e.inputs[1].default_value = 9
            L(e.outputs[0], out.inputs[0])
            continue
        col, rough, metal, worn, top = LOOK.get(name, ((.3, .3, .3), .8, 0, None, None))
        b = N('ShaderNodeBsdfPrincipled')
        geo = N('ShaderNodeNewGeometry')
        at = N('ShaderNodeAttribute')
        at.attribute_name = 'masks'
        sep = N('ShaderNodeSeparateColor')
        L(at.outputs['Color'], sep.inputs[0])

        def noise(scale, detail=6):
            n = N('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value = scale
            n.inputs['Detail'].default_value = detail
            L(geo.outputs['Position'], n.inputs['Vector'])
            return n.outputs[0]

        def math_(op, a, b_=None, c=None):
            n = N('ShaderNodeMath')
            n.operation = op
            for i, x in enumerate((a, b_, c)):
                if x is None:
                    continue
                if isinstance(x, (int, float)):
                    n.inputs[i].default_value = x
                else:
                    L(x, n.inputs[i])
            return n.outputs[0]

        def step(x, lo, hi):
            n = N('ShaderNodeMapRange')
            n.interpolation_type = 'SMOOTHSTEP'
            L(x, n.inputs[0])
            n.inputs[1].default_value, n.inputs[2].default_value = lo, hi
            return n.outputs[0]

        def mix(f, a, b_):
            n = N('ShaderNodeMix')
            n.data_type = 'RGBA'
            L(f, n.inputs[0])
            for i, x in ((6, a), (7, b_)):
                if isinstance(x, tuple):
                    n.inputs[i].default_value = (*x, 1)
                else:
                    L(x, n.inputs[i])
            return n.outputs[2]
        slow, fine = noise(.9), noise(9)
        c = mix(slow, tuple(x * .55 for x in col), tuple(min(1, x * 1.5) for x in col))
        inst = N('ShaderNodeObjectInfo')
        t = N('ShaderNodeMix')
        t.data_type, t.blend_type = 'RGBA', 'MULTIPLY'
        t.inputs[0].default_value = 1
        L(c, t.inputs[6])
        L(inst.outputs['Color'], t.inputs[7])
        c = t.outputs[2]
        rough_ = rough
        if worn:
            bev = N('ShaderNodeBevel')
            bev.samples = 4
            bev.inputs[0].default_value = .035
            dot = N('ShaderNodeVectorMath')
            dot.operation = 'DOT_PRODUCT'
            L(bev.outputs[0], dot.inputs[0])
            L(geo.outputs['Normal'], dot.inputs[1])
            pt = step(geo.outputs['Pointiness'], .5, .56)
            edge = math_('MULTIPLY', step(dot.outputs['Value'], .995, .93), pt)
            w = math_('MAXIMUM', math_('MULTIPLY', edge, step(fine, .35, .6)), math_('MULTIPLY', sep.outputs[1], step(fine, .3, .55)))
            c = mix(w, c, worn)
        ao = N('ShaderNodeAmbientOcclusion')
        ao.inputs['Distance'].default_value = .5
        ao.samples = 6
        dirt = step(ao.outputs['AO'], .15, .8)
        c = mix(dirt, tuple(x * .3 for x in col), c)
        if top:
            sx = N('ShaderNodeSeparateXYZ')
            L(geo.outputs['Normal'], sx.inputs[0])
            up = step(sx.outputs[2], .35, .85)
            k = math_('ADD', math_('ADD', math_('MULTIPLY', sep.outputs[2], .8), math_('MULTIPLY', up, .3)), math_('MULTIPLY', slow, .7))
            c = mix(step(k, .72, .95), c, top)
        L(c, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough_
        b.inputs['Metallic'].default_value = metal
        bump = N('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .35
        bump.inputs['Distance'].default_value = .02
        L(noise(22, 8), bump.inputs['Height'])
        L(bump.outputs[0], b.inputs['Normal'])
        L(b.outputs[0], out.inputs[0])


def light(turn=-45.5, height=6.5, sun=4.2, sky=.55):
    s = bpy.context.scene
    w = bpy.data.worlds.new('dawn')
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sx = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sx.inputs[0])
    m = nt.nodes.new('ShaderNodeMapRange')
    m.inputs[1].default_value, m.inputs[2].default_value = -.15, .8
    nt.links.new(sx.outputs[2], m.inputs[0])
    nt.links.new(m.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0, (.10, .13, .19, 1)
    e[1].position, e[1].color = 1, (.17, .27, .48, 1)
    a = ramp.color_ramp.elements.new(.18)
    a.color = (.85, .60, .42, 1)
    b = ramp.color_ramp.elements.new(.42)
    b.color = (.42, .47, .58, 1)
    nt.links.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = sky
    a, h = math.radians(turn), math.radians(height)
    d = Vector((math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h)))
    li = bpy.data.lights.new('sun', 'SUN')
    li.energy, li.color, li.angle = sun, (1, .66, .38), .012
    ob = bpy.data.objects.new('sun', li)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    s.collection.objects.link(ob)


def lamps(path, gain=60):
    if not os.path.exists(path):
        return
    for l in json.load(open(path)):
        x, y, z = l['position']
        li = bpy.data.lights.new('lamp', 'POINT')
        c = l['color']
        k = max(c)
        li.color = [v / k for v in c]
        li.energy = k * gain
        li.shadow_soft_size = l.get('size', .2)
        ob = bpy.data.objects.new('lamp', li)
        ob.location = (x, -z, y)
        ob.visible_camera = False
        bpy.context.scene.collection.objects.link(ob)


def camera_at(shot, cams):
    f, yaw, pitch, up = ([float(v) for v in shot.split(':')] + [0, 0, 0])[:4]
    c = cams['frames'][int(f) - 1]
    p = c['p']
    q = c['q']
    m = Quaternion((q[3], q[0], q[1], q[2])).to_matrix() @ Matrix.Rotation(math.radians(yaw), 3, 'Y') @ Matrix.Rotation(math.radians(pitch), 3, 'X')
    turn = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    return Matrix.LocRotScale(Vector((p[0], -p[2], p[1] + up)), (turn @ m).to_quaternion(), None), c['fovY']


def render(shots, out, samples=64, size=(1280, 720)):
    """shots: [(name, matrix, vertical fov in degrees)]"""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    print('GPU', [d.name for d in p.devices if d.use])
    s.cycles.device = 'GPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPTIX'
    s.cycles.max_bounces = 5
    s.render.use_persistent_data = True
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'JPEG'
    s.render.image_settings.quality = 90
    cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.clip_end = 3000
    s.collection.objects.link(cam)
    s.camera = cam
    for name, m, fov in shots:
        cam.matrix_world = m
        cam.data.angle_y = math.radians(fov)
        s.render.filepath = os.path.join(out, name + '.jpg')
        bpy.ops.render.render(write_still=True)


def aim(text):
    """"x,y,z>x,y,z[@fov]" in page axes."""
    text, _, fov = text.partition('@')
    a, b = [Vector([float(v) for v in t.split(',')]) for t in text.split('>')]
    a, b = Vector((a.x, -a.z, a.y)), Vector((b.x, -b.z, b.y))
    return Matrix.LocRotScale(a, (b - a).to_track_quat('-Z', 'Y'), None), float(fov or 35)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    opt = lambda n, d: args[args.index('--' + n) + 1] if '--' + n in args else d
    base = os.path.join(OUT, 'pics')
    os.makedirs(base, exist_ok=True)
    first = True
    for b in opt('blend', 'gate').split(','):
        f = os.path.join(OUT, b + '.blend')
        if first:
            bpy.ops.wm.open_mainfile(filepath=f)
            first = False
        else:
            with bpy.data.libraries.load(f) as (src, dst):
                dst.objects = src.objects
            for o in dst.objects:
                if o:
                    bpy.context.scene.collection.objects.link(o)
    for o in bpy.data.objects:  # leaf cards need the page's pictures
        if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.split('.')[0] in ('grass', 'fern'):
            o.hide_render = True
    looks()
    light(float(opt('turn', '-45.5')), float(opt('height', '6.5')), float(opt('sun', '4.2')), float(opt('sky', '.55')))
    lamps(os.path.join(OUT, 'lamps-gate.json'), float(opt('lampgain', '60')))
    bpy.context.scene.view_settings.exposure = float(opt('exposure', '0.6'))
    cams = json.load(open(os.path.join(HERE, 'camera.json')))
    shots = [(f"{opt('out', 'look')}-f{s.replace(':', '_')}", *camera_at(s, cams)) for s in opt('shots', '').split(',') if s]
    shots += [(f"{opt('out', 'look')}-n{i}", *aim(s)) for i, s in enumerate(opt('near', '').split(';')) if s]
    render(shots, base, int(opt('samples', '64')))
