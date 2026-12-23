# Flat-lit pictures of the plant scans from three sides, to choose from.
import sys, os
import bpy
from mathutils import Vector

names = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out", "plants")
os.makedirs(OUT, exist_ok=True)
for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "in", "plants", name, "scene.gltf"))
    lo, hi = Vector([1e9] * 3), Vector([-1e9] * 3)
    for o in s.objects:
        if o.type != "MESH":
            continue
        a, b = Vector([1e9] * 3), Vector([-1e9] * 3)
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            a = Vector(map(min, a, w)); b = Vector(map(max, b, w))
        print(name, o.name, len(o.data.polygons), [m.name for m in o.data.materials if m], [round(v, 3) for v in a], [round(v, 3) for v in b])
        lo = Vector(map(min, lo, a)); hi = Vector(map(max, hi, b))
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        nt = m.node_tree
        img = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if img and out:
            e = nt.nodes.new("ShaderNodeEmission")
            nt.links.new(img.outputs["Color"], e.inputs["Color"])
            nt.links.new(e.outputs[0], out.inputs["Surface"])
    s.render.engine = "CYCLES"
    s.cycles.samples = 16
    s.cycles.device = "GPU"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices: d.use = True
    s.render.film_transparent = True
    s.view_settings.view_transform = "Standard"
    s.render.resolution_x = s.render.resolution_y = 1000
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(cam); s.camera = cam
    cam.data.type = "ORTHO"
    mid = (lo + hi) / 2; size = max(hi - lo)
    cam.data.ortho_scale = size * 1.02; cam.data.clip_end = size * 10
    for k, d in {"front": (0, -1, 0), "side": (1, 0, 0), "top": (0, 0, 1)}.items():
        v = Vector(d)
        cam.location = mid + v * size * 3
        cam.rotation_euler = (-v).to_track_quat("-Z", "Y" if k != "top" else "Y").to_euler()
        s.render.filepath = os.path.join(OUT, f"look_{name}_{k}.png")
        bpy.ops.render.render(write_still=True)
