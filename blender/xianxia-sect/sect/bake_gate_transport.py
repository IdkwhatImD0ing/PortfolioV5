"""Bake separate sky, direct silk and multi-bounce diffuse illumination.

Input comes from client/scripts/gate-transport.mjs. Works with a factory
Blender 5.0 scene and does not write or open the scene author's .blend.
Example (from a directory containing scene.json, scene.gz and the three PNGs):
blender -b -t 8 -noaudio --factory-startup --python-exit-code 1 \
  --python bake_gate_transport.py -- --width 1024 --samples 32
"""
import argparse
import gzip
import json
import math
import struct
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


def report(*args):
    print("TRANSPORT", *args, flush=True)


def configure(options):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    cc = scene.cycles
    cc.device = "CPU"
    cc.seed = 12017
    cc.use_adaptive_sampling = False
    cc.samples = options.samples
    cc.max_bounces = 5
    cc.diffuse_bounces = 4
    cc.glossy_bounces = 0
    cc.transmission_bounces = 0
    cc.sample_clamp_indirect = 5
    if options.gpu:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for driver in ("OPTIX", "CUDA"):
            try:
                devices = prefs.get_devices_for_type(driver)
                if not any(d.type == driver for d in devices):
                    continue
                prefs.compute_device_type = driver
                for device in devices:
                    device.use = device.type == driver
                cc.device = "GPU"
                report(driver, [d.name for d in devices if d.use])
                break
            except (RuntimeError, ValueError, TypeError):
                continue
        if cc.device != "GPU":
            raise RuntimeError("No compatible GPU available")
    return scene


def light_scene(scene, lights):
    world = bpy.data.worlds.new("Valley sky")
    scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    background = tree.nodes.get("Background")
    # A cooler zenith than the horizon. Back faces see almost no open sky
    # below the horizon. The actual coloured courtyard supplies that energy.
    coords = tree.nodes.new("ShaderNodeTexCoord")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    tree.links.new(coords.outputs["Normal"], split.inputs[0])
    bias = tree.nodes.new("ShaderNodeMath")
    # In world nodes Normal points back to the shading point. Test with
    # the field's open +Y and -Y lobes, which otherwise exchange colours.
    bias.operation = "SUBTRACT"
    bias.inputs[0].default_value = .08
    tree.links.new(split.outputs["Z"], bias.inputs[1])
    tree.links.new(bias.outputs[0], ramp.inputs[0])
    ramp.color_ramp.elements[0].color = (.052, .055, .061, 1.)
    ramp.color_ramp.elements[1].color = (.31, .49, .80, 1.)
    ramp.color_ramp.elements.new(.08).color = (.49, .49, .52, 1.)
    tree.links.new(ramp.outputs["Color"], background.inputs["Color"])
    sources = []
    for name, values in lights.items():
        data = bpy.data.lights.new(name, "SUN")
        data.color = tuple(values["color"])
        data.energy = values["strength"]
        data.angle = math.radians(values["angleDeg"])
        light = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(light)
        x, y, z = values["dir"]
        d = Vector((x, -z, y)).normalized()
        light.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        light.location = 150*d
        sources.append(light)
    return background.inputs["Strength"], sources


def material(name, image=None, emissive=False, albedo=None, weave=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    if image is not None:
        uv = tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "Paint"
        col = tree.nodes.new("ShaderNodeTexImage")
        col.image = image
        tree.links.new(uv.outputs[0], col.inputs["Vector"])
    elif albedo is None:
        col = tree.nodes.new("ShaderNodeVertexColor")
        col.layer_name = "Tint"
    shader = tree.nodes.new("ShaderNodeEmission" if emissive else "ShaderNodeBsdfDiffuse")
    if albedo is None:
        tree.links.new(col.outputs["Color"], shader.inputs["Color"])
    else:
        shader.inputs["Color"].default_value = (*albedo, 1.)
    if emissive:
        # A ray from the sun crosses the silk twice. Both layers attenuate
        # it through the same woven field the camera sees. The shaded side
        # receives a soft red pool instead of a solid black lamp silhouette.
        light_path = tree.nodes.new("ShaderNodeLightPath")
        veil = tree.nodes.new("ShaderNodeBsdfTransparent")
        if weave:
            # Use the dyed weave for daylight, independently of the flame.
            # Approximate the closing gaps at grazing angles. With Blend
            # set to .5, Facing is 1 - abs(cos(theta)) on either crossing.
            cloth = tree.nodes.new("ShaderNodeVertexColor")
            cloth.layer_name = "Weave"
            angle = tree.nodes.new("ShaderNodeLayerWeight")
            angle.inputs["Blend"].default_value = .5
            square = tree.nodes.new("ShaderNodeMath")
            square.operation = "MULTIPLY"
            tree.links.new(angle.outputs["Facing"], square.inputs[0])
            tree.links.new(angle.outputs["Facing"], square.inputs[1])
            gap = tree.nodes.new("ShaderNodeMath")
            gap.operation = "SUBTRACT"
            gap.inputs[0].default_value = 1.
            tree.links.new(square.outputs[0], gap.inputs[1])
            scale = tree.nodes.new("ShaderNodeVectorMath")
            scale.operation = "SCALE"
            tree.links.new(cloth.outputs["Color"], scale.inputs[0])
            tree.links.new(gap.outputs[0], scale.inputs["Scale"])
            tree.links.new(scale.outputs[0], veil.inputs["Color"])
        else:
            tree.links.new(col.outputs["Color"], veil.inputs["Color"])
        blend = tree.nodes.new("ShaderNodeMixShader")
        tree.links.new(light_path.outputs["Is Shadow Ray"], blend.inputs[0])
        tree.links.new(shader.outputs[0], blend.inputs[1])
        tree.links.new(veil.outputs[0], blend.inputs[2])
        tree.links.new(blend.outputs[0], output.inputs["Surface"])
    else:
        tree.links.new(shader.outputs[0], output.inputs["Surface"])
    return mat, shader


def geometry(name, xyz, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(xyz))
    mesh.vertices.foreach_set("co", xyz.astype("f", copy=False).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.astype("i", copy=False).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype="i"))
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob


ORIENTED = ("bay", "foot", "neck", "brackets", "corner", "screen", "lotus", "landscape", "posts")


def load_set(path, meta, fitted=None):
    if meta["version"] == 2 and fitted is None:
        raise ValueError("Use the fitted gate solve for version 2")
    images = [bpy.data.images.load(str(path / ("reflectance%d.png" % i))) for i in range(3)]
    lacquer = (.250,.015,.009) if fitted is not None else (.332,.015,.011)
    weave = meta.get("silkWeave") == 1
    materials = [material("Receiver", images[0]), material("Court", images[0]),
                 material("Hillside", images[1]), material("Fittings"), material("Silk", emissive=True, weave=weave),
                 material("Vermilion", albedo=lacquer), material("Pigments", images[2])]
    if fitted is not None:
        fitted["members"] = []
    receiver = posts = None
    with gzip.open(path / "scene.gz", "rb") as handle:
        for index in range(meta["sets"]):
            n, t = struct.unpack("<II", handle.read(8))
            v = np.frombuffer(handle.read(20*n), "<f4").reshape(n, 5)
            colour = np.frombuffer(handle.read(4*n), "u1").reshape(n, 4).astype("f") / 255.
            tri = np.frombuffer(handle.read(12*t), "<i4").reshape(t, 3)
            kinds = np.frombuffer(handle.read(t), "u1")
            role = meta["roles"][index] if fitted is not None else ""
            if role in ORIENTED:
                normals = np.frombuffer(handle.read(n*6), "<i2").reshape(n, 3).astype("f") / 32767.
                if not np.allclose(np.linalg.norm(normals, axis=1), 1., atol=1.e-4):
                    raise ValueError("Invalid " + role + " normals")
                if role != "posts":
                    points = v[:, :3] + .0008*normals
                    fitted["members"].append((role, points, normals))
            if role == "bay":
                coords = np.frombuffer(handle.read(n*4), "<u2").reshape(n, 2)
                if "lifted" in meta:
                    mm = np.frombuffer(handle.read(n), "u1")
                    if (mm == 8).sum() != meta["lifted"] or not np.isin(mm, [1, 8]).all():
                        raise ValueError("Invalid rail depths")
                    points[:] = v[:, :3] + normals * (.001*mm[:, None])
                panel = kinds == 6
                if not np.all(coords[tri[panel]] > 0) or np.any(coords[tri[~panel]]):
                    raise ValueError("Paint must match all of the new UV islands")
                # Move the painted boards to a separate target with a second,
                # non-repeating UV set. Never trace two coincident boards.
                board_idx = tri[panel].ravel()
                ids, lookup = np.unique(board_idx, return_inverse=True)
                boards = geometry("Boards", v[ids, :3], lookup.reshape(-1, 3))
                paint = boards.data.uv_layers.new(name="Paint")
                paint.data.foreach_set("uv", v[board_idx, 3:].ravel())
                uv = coords[board_idx].astype("f") / 65535.
                uv[:, 1] = 1 - uv[:, 1]
                lighting = boards.data.uv_layers.new(name="Lighting", do_init=False)
                lighting.data.foreach_set("uv", uv.ravel())
                boards.data.uv_layers.active = lighting
                lighting.active_render = True
                pigment = material("Board pigments", images[2])[0]
                boards.data.materials.append(pigment)
                tex = pigment.node_tree.nodes.new("ShaderNodeTexImage")
                pigment.node_tree.nodes.active = tex
                fitted["boards"] = (boards, tex)
                tri, kinds = tri[~panel], kinds[~panel]
                t = len(tri)
            ob = geometry("Piece.%02d" % index, v[:, :3], tri)
            mesh = ob.data
            used, tags = np.unique(kinds, return_inverse=True)
            for idx in used:
                mesh.materials.append(materials[idx][0])
            mesh.polygons.foreach_set("material_index", tags.astype("i").ravel())
            if used[0] == 5:
                posts = ob
                target = mesh.uv_layers.new(name="Cylinders")
                target.data.foreach_set("uv", v[tri.ravel(), 3:].ravel())
                mesh.polygons.foreach_set("use_smooth", np.ones(t, dtype=bool))
                # Continuous normals even at the six rear UV seams.
                if role != "posts":
                    theta = 2 * math.pi * (6*v[:, 3] - .25)
                    normals = np.stack((np.cos(theta), -np.sin(theta), np.full(n, .0025)), axis=-1)
                mesh.normals_split_custom_set_from_vertices(normals.tolist())
            elif used[0] <= 2:
                uv = v[tri.ravel(), 3:].copy()
                paint = mesh.uv_layers.new(name="Paint")
                paint.data.foreach_set("uv", uv.ravel())
                if used[0] == 0:
                    if receiver is not None:
                        raise ValueError("Multiple primary receivers")
                    receiver = ob
                    # The lower quarter of the file is unrelated scenery. The
                    # material still reads the original full square UV above.
                    uv[:, 1] = 1. - (1. - uv[:, 1]) * (4./3.)
                    if uv.min() < 0 or uv.max() > 1:
                        raise ValueError("The gate no longer fits this UV window")
                    target = mesh.uv_layers.new(name="Lighting", do_init=False)
                    target.data.foreach_set("uv", uv.ravel())
                    mesh.uv_layers.active = target
                    target.active_render = True
            else:
                # Alpha carries the ribs and the falloff at the two caps.
                if 6 in used:
                    paint = mesh.uv_layers.new(name="Paint")
                    paint.data.foreach_set("uv", v[tri.ravel(), 3:].ravel())
                if 4 in used:
                    silk = np.unique(tri[kinds == 4].ravel())
                    if weave:
                        cover = mesh.color_attributes.new("Weave", "FLOAT_COLOR", "POINT")
                        cover.data.foreach_set("color", colour.ravel())
                        mesh.polygons.foreach_set("use_smooth", np.equal(kinds, 4))
                    colour[silk, :3] = colour[silk, 3:] * np.array([1., .348, .081])
                colour[:, 3] = 1.
                tint = mesh.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
                tint.data.foreach_set("color", colour.ravel())
                if role == "stone":
                    fitted["stone"] = (ob, v[:, :3].copy(), tri)
            mesh.update()
        if handle.read(1):
            raise ValueError("Unexpected trailing data")
    if receiver is None:
        raise ValueError("No receiver")
    targets = []
    for idx, ob in [(0, receiver), (5, posts)]:
        if ob is None:
            continue
        tree = materials[idx][0].node_tree
        target = tree.nodes.new("ShaderNodeTexImage")
        tree.nodes.active = target
        targets.append((ob, target))
    return targets, materials[4][1].inputs["Strength"]


def measuring_triangles(name, coords, normals=None):
    obj = geometry(name, coords, np.arange(len(coords), dtype="i").reshape(-1, 3))
    if normals is not None:
        mesh = obj.data
        mesh.polygons.foreach_set("use_smooth", np.ones(len(mesh.polygons), dtype=bool))
        mesh.normals_split_custom_set_from_vertices(np.repeat(normals, 3, axis=0).tolist())
    obj.visible_shadow = obj.visible_diffuse = obj.visible_glossy = obj.visible_transmission = False
    # The primary visibility bit keeps Cycles from skipping the target.
    obj.visible_volume_scatter = False
    mat = bpy.data.materials.new("Probe")
    mat.use_nodes = True
    tree = mat.node_tree
    shader = tree.nodes.new("ShaderNodeBsdfDiffuse")
    shader.inputs["Color"].default_value = (1.,1.,1.,1.)
    tree.links.new(shader.outputs[0], tree.nodes.get("Material Output").inputs[0])
    obj.data.materials.append(mat)
    layer = obj.data.color_attributes.new("Readout", "FLOAT_COLOR", "CORNER")
    obj.data.color_attributes.active_color = layer
    obj.hide_render = True
    return obj, layer


def fitted_probes(members):
    """One measurement at each final browser vertex, including instances.

    A small normal offset set by load_set avoids tracing from inside
    the surface. Preserve the original hardware normal, particularly
    at the sharp seam of two bevels.
    """
    xyz = np.concatenate([points for _, points, _ in members])
    n = np.concatenate([dirs for _, _, dirs in members])
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    ref = np.eye(3, dtype="f")[np.argmin(np.abs(n), axis=1)]
    u = np.cross(n, ref)
    u *= .00024 / np.linalg.norm(u, axis=1, keepdims=True)
    v = np.cross(n, u)
    corners = xyz[:, None] + np.stack((-u-v, 2*u-v, -u+2*v), axis=1)
    report("member sites", len(n))
    return measuring_triangles("Fitted probes", corners.reshape(-1, 3), n)


def probe_lattice():
    """Six cosine lobes at 50 cm intervals for the unmapped carved pieces.

    Tiny triangles supply the six normals to Cycles' corner baker. These
    measurement surfaces are invisible to indirect and shadow rays.
    XYZ order and coordinates here are shared with gate-radiance.ts.
    """
    z, y, x = np.mgrid[0:6, 0:32, 0:64].reshape(3, -1)
    centres = np.stack((x*.5 - 15.75, -11.-z*.5, 44.25+y*.5), axis=-1)
    directions = np.array([(1,0,0), (-1,0,0), (0,0,1), (0,0,-1), (0,-1,0), (0,1,0)])
    all_points = []
    for n in directions:
        u = np.roll(n, 1) * .002
        v = np.cross(n, u)
        all_points.append((centres[:,None,:] + np.array([-u-v, 2*u-v, -u+2*v])).reshape(-1, 3))
    coords = np.concatenate(all_points)
    return measuring_triangles("Incident probes", coords)


def measure(output, name, target, mode, dims):
    probe, layer = target
    probe.hide_render = False
    bake(probe, "VERTEX_COLORS", mode)
    samples = np.empty(len(layer.data)*4, dtype="f")
    layer.data.foreach_get("color", samples)
    store(output / (name+".f16"), samples.reshape(*dims, 3, 4).mean(axis=-2))
    probe.hide_render = True


def stone_corners(fitted):
    """Bake the exposed stone once, as an occluder and a receiver."""
    ob, vertices, tri = fitted["stone"]
    layer = ob.data.color_attributes.new("Readout", "FLOAT_COLOR", "CORNER")
    ob.data.color_attributes.active_color = layer
    ob.data.update()
    xyz = vertices[tri]
    a, b = np.roll(xyz, -1, axis=1) - xyz, np.roll(xyz, 1, axis=1) - xyz
    angles = np.arctan2(np.linalg.norm(np.cross(a, b), axis=2), np.sum(a*b, axis=2)).ravel()
    indices = tri.ravel()
    weight = np.maximum(.0001, np.bincount(indices, weights=angles, minlength=len(vertices)))

    def capture(output, name, mode):
        bake(ob, "VERTEX_COLORS", mode)
        samples = np.empty(len(layer.data)*4, dtype="f")
        layer.data.foreach_get("color", samples)
        values = np.column_stack([
            np.bincount(indices, weights=angles*samples[i::4], minlength=len(vertices))/weight
            for i in range(4)])
        store(output / ("stone-"+name+".f16"), values)
    return capture


def bake(ob, target, mode, margin=0):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.context.view_layer.update()
    # Omitting COLOR yields the incident diffuse term for a unit reflector.
    # The live shader multiplies by albedo before its single AgX transform.
    result = bpy.ops.object.bake(type="DIFFUSE", pass_filter={mode}, target=target,
                                 margin_type="EXTEND", margin=margin, use_clear=True)
    if "FINISHED" not in result:
        raise RuntimeError(str(result))


def store(file, rgb):
    if not np.isfinite(rgb).all() or np.any(rgb < -1e-4):
        raise ValueError("Invalid light in " + str(file))
    nonzero = rgb[..., :3].max(axis=-1) > 0
    if not nonzero.any():
        raise ValueError("Empty light in " + str(file))
    report(file.name, rgb.shape, nonzero.sum(), "mean", rgb[nonzero, :3].mean(axis=0), "max", rgb.max())
    # Store scene-linear values without applying a display transform.
    with file.open("wb") as dest:
        rgb.astype("<f2").tofile(dest)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", default=".", type=Path)
    parser.add_argument("--width", default=1024, type=int)
    parser.add_argument("--samples", default=32, type=int)
    parser.add_argument("--probe-samples", default=48, type=int)
    parser.add_argument("--passes", default="sky,silk,indirect")
    parser.add_argument("--gpu", action="store_true")
    parser.add_argument("--probes-only", action="store_true")
    parser.add_argument("--skip-probes", action="store_true")
    parser.add_argument("--posts-only", action="store_true")
    parser.add_argument("--posts-width", type=int, default=1152)
    parser.add_argument("--panels-width", type=int, default=1536)
    parser.add_argument("--parts", help="main,posts,panels,field,members,stone")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    packet = args.directory.resolve()
    meta = json.loads((packet / "scene.json").read_text(encoding="utf-8"))
    w, h = args.width, args.width*3//4
    if w < 64 or w % 4 or meta["version"] not in (1, 2):
        raise ValueError("Invalid packet or size")
    fitted = {} if meta["version"] == 2 else None
    available = {"main", "posts", "field"}
    if fitted is not None:
        if meta["panels"] != [1536, 768] or args.panels_width < 96 or args.panels_width % 2:
            raise ValueError("Expected a 2:1 panel chart")
        available.update(("panels", "members", "stone"))
    parts = set(args.parts.split(",")) if args.parts else available.copy()
    if not parts <= available:
        raise ValueError("Unknown receivers " + str(parts - available))
    if args.probes_only:
        parts = {"field"}
    if args.skip_probes:
        parts.discard("field")
        parts.discard("members")
    if args.posts_only:
        parts = {"posts"}
    output = packet / ("out-%d" % w)
    output.mkdir(exist_ok=True)
    scene = configure(args)
    sky, lamps = light_scene(scene, meta["lights"])
    targets, silk = load_set(packet, meta, fitted)
    if args.posts_only and len(targets) != 2:
        raise ValueError("Packet does not contain lacquer geometry")
    if args.posts_width % 6 != 0 or args.posts_width < 192:
        raise ValueError("Six equal post strips required")
    lattice = probe_lattice() if "field" in parts else None
    members = fitted_probes(fitted["members"]) if "members" in parts else None
    stone = stone_corners(fitted) if "stone" in parts else None
    charts = [("main", w, h, targets[0])]
    if len(targets) == 2:
        charts.append(("posts", args.posts_width, args.posts_width*2//3, targets[1]))
    if fitted is not None:
        charts.append(("panels", args.panels_width, args.panels_width//2, fitted["boards"]))
    report("ready", meta["revision"], w, h, "samples", args.samples, args.probe_samples)
    for name in args.passes.split(","):
        if name not in ("sky", "silk", "direct", "indirect", "sun", "key"):
            raise ValueError("Unknown pass")
        start = time.perf_counter()
        for lamp in lamps:
            lamp.hide_render = name not in ("indirect", "direct", lamp.name)
        sky.default_value = .54 if name in ("sky", "indirect") else 0.
        silk.default_value = 4.98 if name in ("silk", "indirect") else 0.
        mode = "INDIRECT" if name == "indirect" else "DIRECT"
        for kind, rw, rh, (receiver, target) in charts:
            if kind not in parts:
                continue
            prefix = "" if kind == "main" else kind + "-"
            img = bpy.data.images.new(prefix+name, width=rw, height=rh, alpha=True, float_buffer=True, is_data=True)
            img.generated_color = (0., 0., 0., 0.)
            target.image = img
            scene.cycles.samples = args.samples
            bake(receiver, "IMAGE_TEXTURES", mode, margin=max(1, round(w/2048)) if kind == "main" else 0)
            data = np.empty(rw*rh*4, dtype="f")
            img.pixels.foreach_get(data)
            store(output / (prefix+name+".f16"), data.reshape(rh,rw,4)[::-1])
            target.image = None
            bpy.data.images.remove(img)
        scene.cycles.samples = args.probe_samples
        if lattice is not None:
            measure(output, name+"-field", lattice, mode, (6,6,32,64))
        if members is not None:
            measure(output, "members-"+name, members, mode, (-1,))
        if stone is not None:
            stone(output, name, mode)
        report(name, "%.1f s" % (time.perf_counter() - start))
    report("complete", meta["revision"])


if __name__ == "__main__":
    main()
