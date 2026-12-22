"""Build the editable near-set collection, bake Cycles direct light and bounce,
and write indexed colours for install-craft.mjs. Needs just the installed packs
and Blender. See docs/scene/craft.md for the two commands on either side."""
import argparse
import json
import math
import struct
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Quaternion, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import craft_cliffs

OUT = HERE.parent / "out" / "craft"
SITE = HERE.parents[2] / "client" / "public" / "sect" / "full"


def log(*args):
    print("CRAFT", *args, flush=True)


def unpack(cid):
    with (OUT / (cid + ".ref")).open("rb") as src:
        v, f = struct.unpack("<II", src.read(8))
        vertices = np.fromfile(src, "<f4", 3 * v).reshape(v, 3)
        faces = np.fromfile(src, "<i4", 3 * f).reshape(f, 3)
        tags = np.fromfile(src, "u1", f)
    return vertices, faces, tags


def import_set(cid, ref):
    vertices, faces, tags = ref
    mesh = bpy.data.meshes.new(cid + ".caster")
    mesh.vertices.add(len(vertices))
    mesh.vertices.foreach_set("co", vertices.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(len(faces), dtype="i") * 3)
    mesh.polygons.foreach_set("material_index", tags.astype("i"))
    mesh.update()
    for name, rgb in (("Structure", (.26, .21, .15)), ("Terrain", (.29, .26, .23)), ("Grass", (.11, .15, .06))):
        mat = bpy.data.materials.new(name)
        mat.diffuse_color = (*rgb, 1)
        mesh.materials.append(mat)
    ob = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(ob)
    ob.hide_select = True
    return ob


def configure(scene, options, cid):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = options.samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.cycles.sample_clamp_indirect = 3
    scene.cycles.seed = 9107
    if not options.cpu:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for driver in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                devices = prefs.get_devices_for_type(driver)
                if not any(d.type == driver for d in devices):
                    continue
                prefs.compute_device_type = driver
                for d in devices:
                    d.use = d.type == driver
                scene.cycles.device = "GPU"
                log("device", driver)
                break
            except (ValueError, TypeError, RuntimeError):
                continue
    world = bpy.data.worlds.new("Celadon skylight")
    scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    background = tree.nodes.get("Background")
    background.inputs["Strength"].default_value = .66
    coords = tree.nodes.new("ShaderNodeTexCoord")
    xyz = tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (.32, .34, .40, 1)
    ramp.color_ramp.elements[1].color = (.55, .72, 1.0, 1)
    tree.links.new(coords.outputs["Normal"], xyz.inputs[0])
    tree.links.new(xyz.outputs["Z"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], background.inputs["Color"])

    def sun(label, az, el, strength, tint, size):
        data = bpy.data.lights.new(label, "SUN")
        data.color, data.energy, data.angle = tint, strength, math.radians(size)
        lamp = bpy.data.objects.new(data.name, data)
        bpy.context.collection.objects.link(lamp)
        a, b = math.radians(az), math.radians(el)
        d = Vector((math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b)))
        lamp.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        lamp.location = d * 150
    if cid == "summit":
        background.inputs["Strength"].default_value = .21
        ramp.color_ramp.elements[0].color = (.21, .31, .48, 1)
        sun("Moon", 45, 22, 4., (.80, .88, 1.), 3.0)
    elif cid == "abode":
        background.inputs["Strength"].default_value = .38
        ramp.color_ramp.elements[0].color = (.41, .39, .48, 1)
        sun("Afterglow", 252, 28, 2.5, (.72, .82, 1.), 40.)
    else:
        sun("Raking light", 252, 7, 5.8, (1., .616, .33), 1.65)
        sun("Soft amber key", 258, 27, 2.25, (1., .79, .60), 8.)


def lanterns(positions, energy):
    for p in positions:
        data = bpy.data.lights.new("Silk lantern", "POINT")
        data.color, data.energy, data.shadow_soft_size = (1., .36, .095), energy, .11
        lamp = bpy.data.objects.new(data.name, data)
        lamp.location = p
        bpy.context.collection.objects.link(lamp)


def diffuse(mat):
    # Honest diffuse albedos (or the mineral field) feed the bounce calculation.
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    surface = tree.nodes.new("ShaderNodeBsdfDiffuse")
    surface.inputs["Color"].default_value = mat.diffuse_color
    if mat.get("mineral"):
        rgb = tree.nodes.new("ShaderNodeVertexColor")
        rgb.layer_name = "Mineral"
        tree.links.new(rgb.outputs["Color"], surface.inputs["Color"])
    if mat.get("glow"):
        glow = tree.nodes.new("ShaderNodeEmission")
        glow.inputs["Color"].default_value = mat.diffuse_color
        glow.inputs["Strength"].default_value = mat["glow"]
        both = tree.nodes.new("ShaderNodeAddShader")
        tree.links.new(surface.outputs[0], both.inputs[0])
        tree.links.new(glow.outputs[0], both.inputs[1])
        surface = both
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(surface.outputs[0], output.inputs[0])


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def bake(objects, edited=False):
    select(objects)
    if not edited:
        for m in {m for o in objects for m in o.data.materials}:
            diffuse(m)
    for o in objects:
        mesh = o.data
        ca = mesh.color_attributes.get("Light")
        if ca is None:
            ca = mesh.color_attributes.new("Light", "FLOAT_COLOR", "CORNER")
        if ca.data_type != "FLOAT_COLOR" or ca.domain != "CORNER":
            raise ValueError("Light needs face corner float colours on " + o.name)
        mesh.color_attributes.active_color = ca
        mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
    bpy.context.view_layer.update()
    baked = bpy.ops.object.bake(type="COMBINED", pass_filter={"DIRECT", "INDIRECT", "DIFFUSE", "EMIT"},
                                target="VERTEX_COLORS", use_clear=True)
    if "FINISHED" not in baked:
        raise RuntimeError(str(baked))


def write(path, objects):
    positions, colours, triangles = [], [], []
    base = 0
    for o in objects:
        me = o.data
        count = len(me.vertices)
        co = np.empty((count, 3), "f")
        me.vertices.foreach_get("co", co.ravel())
        transform = np.asarray(o.matrix_world)
        co = co @ transform[:3, :3].T + transform[:3, 3]
        # Blender Z up to glTF Y up.
        p = np.column_stack((co[:, 0], co[:, 2], -co[:, 1]))
        loops = np.empty(len(me.loops), "i")
        me.loops.foreach_get("vertex_index", loops)
        rgba = np.empty((len(loops), 4), "f")
        me.color_attributes["Light"].data.foreach_get("color", rgba.ravel())
        if not np.isfinite(rgba).all() or not len(loops) or rgba[:, :3].max() < .0001:
            raise ValueError("Invalid Cycles bake on " + o.name)
        # Average only loops sharing a vertex within this part. Separate cast
        # pieces and unconnected strata keep their hard contact shadows.
        n = np.maximum(1, np.bincount(loops, minlength=count))
        radiance = np.stack([np.bincount(loops, weights=c, minlength=count) / n for c in rgba[:, :3].T], axis=1)
        # A hue-preserving shoulder keeps the gilt and lamps from clipping.
        positive = np.maximum(radiance, 0)
        if o.name in ("gate.pines", "gate.undergrowth") or o.name.endswith(".juniper"):
            # Approximate the diffuse transmission through the needle fans.
            positive *= (1.14, 1.72, 1.12)
        c = 1.19 * positive / (1 + .72 * positive.max(axis=1, keepdims=True))
        me.calc_loop_triangles()
        ix = np.empty((len(me.loop_triangles), 3), "i")
        me.loop_triangles.foreach_get("vertices", ix.ravel())
        valid, remap = np.unique(ix.ravel(), return_inverse=True)
        positions.append(p[valid])
        colours.append(c[valid])
        triangles.append(base + remap.ravel())
        base += len(valid)
        log(o.name, count, "vertices,", len(ix), "faces. RGB", c.mean(axis=0).round(3))
    with path.open("wb") as dst:
        dst.write(struct.pack("<II", base, sum(len(t) for t in triangles) // 3))
        np.concatenate(positions).astype("<f4").tofile(dst)
        np.concatenate(colours).clip(0, 1).astype("<f4").tofile(dst)
        np.concatenate(triangles).astype("<u4").tofile(dst)


def setup_view(scene, area):
    film = json.loads((SITE / "camera.json").read_text(encoding="utf8"))
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900
    scene["Reference"] = "Neutral set from the installed pack. See docs/scene/craft.md for lighting and export."
    poses = [area["holdFrame"]]
    if area["id"] == "gate":
        poses += [27]
    for frame in poses:
        pose = next(p for p in film["frames"] if p["f"] == frame)
        data = bpy.data.cameras.new(f'{area["label"]} · {frame}')
        data.sensor_fit = "VERTICAL"
        data.angle_y = math.radians(pose["fovY"])
        data.clip_start, data.clip_end = film["near"], film["far"]
        cam = bpy.data.objects.new(data.name, data)
        bpy.context.collection.objects.link(cam)
        x, y, z = pose["p"]
        cam.location = (x, -z, y)
        x, y, z, w = pose["q"]
        cam.rotation_mode = "QUATERNION"
        cam.rotation_quaternion = Quaternion((1, 0, 0), math.pi / 2) @ Quaternion((w, x, y, z))
        if frame == area["holdFrame"]:
            scene.camera = cam
    bpy.ops.object.select_all(action="DESELECT")
    for screen in bpy.data.screens:
        for panel in screen.areas:
            if panel.type == "VIEW_3D":
                space = panel.spaces.active
                space.camera = scene.camera
                space.clip_end = film["far"]
                space.region_3d.view_perspective = "CAMERA"
                space.shading.color_type = "MATERIAL"
                space.shading.show_cavity = True
                space.overlay.show_extras = False


def build(area, options):
    cid = area["id"]
    start = time.perf_counter()
    log("building", cid)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    configure(scene, options, cid)
    ref = unpack(cid)
    import_set(cid, ref)
    rocks = [] if cid in ("arena", "summit") else craft_cliffs.build(area, ref)
    props = []
    if cid == "gate":
        import craft_pines
        import craft_gate
        props = craft_pines.build() + craft_gate.build()
        lanterns([(s*x, -12.04, 40+z-1.29*scale) for s in (-1, 1)
                  for x, z, scale in ((8.955, 11.52, 1.), (13.05, 8.88, .83))], 26)
    elif cid == "arena":
        import craft_arena
        props = craft_arena.build()
    elif cid == "summit":
        import craft_summit
        props = craft_summit.build()
        lanterns(craft_summit.light_positions(), 54)
    if rocks:
        props.extend(craft_cliffs.ledges(area, rocks[0]))
    log("baking", cid, len(rocks + props), "objects at", options.samples, "samples")
    bake(rocks + props)
    if rocks:
        write(OUT / (cid + ".rock.bin"), rocks)
    if props:
        write(OUT / (cid + ".model.bin"), props)
    if options.save:
        setup_view(scene, area)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT / (cid + ".blend")), compress=True)
    log("done", cid, round(time.perf_counter() - start, 2), "seconds")


def rebake_edits(cid, options):
    """Keep the open file's lights, material nodes, camera and edited meshes."""
    scene = bpy.context.scene
    if not scene.objects.get(cid + ".caster"):
        raise ValueError("Open the corresponding Blender set for " + cid)
    scene.cycles.samples = options.samples
    if options.cpu:
        scene.cycles.device = "CPU"
    props = [o for o in scene.objects if o.type == "MESH" and not o.hide_render
             and "Light" in o.data.color_attributes]
    rocks = [o for o in props if o.name.startswith(cid + ".jointed.sandstone")]
    props = [o for o in props if o not in rocks]
    if not props or (cid not in ("arena", "summit") and not rocks):
        raise ValueError("Expected the original Light colour attributes for " + cid)
    bake(rocks + props, edited=True)
    if rocks:
        write(OUT / (cid + ".rock.bin"), rocks)
    write(OUT / (cid + ".model.bin"), props)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("chunks", nargs="+")
    parser.add_argument("--samples", type=int, default=256)
    parser.add_argument("--save", action="store_true")
    parser.add_argument("--cpu", action="store_true")
    parser.add_argument("--opened", action="store_true", help="Rebake a previously saved set in memory")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if options.opened and (len(options.chunks) != 1 or options.save):
        parser.error("--opened takes one area and leaves the .blend untouched")
    areas = {a["id"]: a for a in json.loads((SITE / "meta.json").read_text(encoding="utf8"))["areas"]}
    for chunk in options.chunks:
        if options.opened:
            rebake_edits(areas[chunk]["id"], options)
        else:
            build(areas[chunk], options)
