"""Build a .blend of the scene the site draws now, from client/scripts/capture-scene.mjs.

    blender -b --factory-startup --python-exit-code 1 --python sect/import_current.py -- \
        [--only gate,mirror] [--shots 93,217] [--shots-dir DIR] [--save out/current/sect_current.blend]

Reads out/current/scene.json and scene.bin (the capture) and client/public/sect/full (textures, camera, sky).
Every stop is a collection named after it; "backdrop" is the far scenery and "shared" the bridges and the rest.
Colours are the site's baked ones, shown unlit, so no lamp changes them. What the browser only makes on the
graphics card is left out or simplified: grass, mist, clouds, fire, sparks, the live light and the final grade.
The far tree crowns are rebuilt from the site's own placement (lib/sect/veg.ts) with plainer shapes.
See docs/scene/cloud-blender.md.
"""
import argparse
import gzip
import json
import math
import re
import struct
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Quaternion

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[2] / "client" / "public" / "sect" / "full"
DATA = HERE.parent / "out" / "current"
KINDS = {"Float32Array": "<f4", "Int16Array": "<i2", "Uint16Array": "<u2", "Int8Array": "i1", "Uint8Array": "u1",
         "Uint8ClampedArray": "u1", "Uint32Array": "<u4", "Int32Array": "<i4"}
# Sparks, smoke, sprites and fire: moved by shaders, nothing to model.
SKIP = re.compile(r"^(sect\.(glow|life\.|petals|incense|forgefire|grass|cloudsea|sky|moon|veg\..*\.trunks)|trees\.cards)")
# Parts whose colour is worked out in the browser. Linear RGB, close to the site by eye.
PLAIN = (("sect.waterfall", (.55, .66, .68)), ("sect.koi", (.03, .08, .08)), ("water", (.05, .11, .11)),
         ("sect.balustrade", (.34, .32, .28)), ("sect.ridges", (.10, .13, .15)), ("sect.arena.paving", (.20, .19, .17)),
         ("sect.forge", (.12, .09, .06)), ("sect.arena.jian", (.30, .31, .31)), ("sect.mission", (.13, .06, .03)),
         ("sect.scroll", (.16, .10, .05)), ("gate.lacquer", (.28, .035, .025)), ("sect.far", (.16, .13, .10)))
# Parts that carry a number per vertex and look its colour up in the shader: the table's file, the attribute, its slot.
CODED = {"sect.forge.mobile": ("forge-relics", "_alloy", 3), "sect.forge.kilns": ("forge-workshop", "_kiln", 0),
         "sect.mission.registry": ("mission-hall", "_wood", 0), "sect.far.entries": ("far-entries", "_course", 0),
         "sect.arena.jian": ("arena-jian", "_alloy", 3), "sect.scroll.mount": ("scroll-mount", "_jade", 0),
         "sect.arena.paving": ("arena-inlay", "_stone", 3)}
BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
C3 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], "f")


def log(*a):
    print("CURRENT", *a, flush=True)


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def coded_colours(name, cache={}):
    """id -> linear RGB, read from the shader's own `if (id==3) return vec3(...)` lines."""
    if name not in cache:
        text = (HERE.parents[2] / "client/src/lib/sect" / (name + ".ts")).read_text(encoding="utf8")
        table = np.tile(np.array((.14, .10, .07), "f"), (256, 1))
        for ids, rgb in re.findall(r"if ?\(((?:(?:id|a)==\d+(?: ?\|\| ?)?)+)\) ?(?:return |pigment ?= ?|albedo ?= ?)(?:mix\()?vec3\(([^)]*)\)", text):
            for i in re.findall(r"\d+", ids):
                table[int(i)] = [float(x) for x in rgb.split(",")]
        if name == "forge-workshop":
            # The kilns' own bricks come first, in the component: `else if(id<3.5) tint=vec3(...)`.
            text = (HERE.parents[2] / "client/src/app/sect/experience/forge-kilns.ts").read_text(encoding="utf8")
            for i, rgb in re.findall(r"if ?\(id<(\d+)\.5\) ?tint=vec3\(([^)]*)\)", text):
                table[int(i)] = [float(x) for x in rgb.split(",")]
            table[[23, 24]] = (.311, .266, .197)
        if name == "arena-inlay":
            # Worked out per pixel there, the yin and yang included: one tone per kind of stone and metal here.
            table[:9] = ((.25, .22, .18), (.21, .19, .16), (.02, .10, .09), (.6, .34, .1), (.04, .04, .035), (.11, .10, .10),
                         (.18, .17, .15), (.23, .21, .18), (.6, .34, .1))
        cache[name] = table
    return cache[name]


def island(c):
    """Ice-Fire Island keeps mineral data in its colours (glacier.ts): above half alpha it is ice."""
    ice = np.array((.10, .22, .34)) + (np.array((.72, .82, .88)) - np.array((.10, .22, .34))) * c[:, 2:3]
    rock = np.array((.035, .028, .026)) * (.5 + c[:, 0:1]) + np.array((.9, .17, .03)) * c[:, 2:3] ** 4
    return np.where(c[:, 3:4] >= .5, ice * (.45 + .55 * c[:, 0:1]), rock)


class Capture:
    def __init__(self):
        self.info = json.loads((DATA / "scene.json").read_text(encoding="utf8"))
        self.raw = np.memmap(DATA / "scene.bin", mode="r")
        self.geometry = {g["id"]: g for g in self.info["geometries"]}
        self.material = {m["id"]: m for m in self.info["materials"]}
        self.texture = {t["id"]: t for t in self.info["textures"]}

    def array(self, a):
        if not a or "at" not in a:
            return None
        t = np.dtype(KINDS[a["type"]])
        v = np.frombuffer(self.raw[a["at"]:a["at"] + a["length"] * t.itemsize].tobytes(), t)
        if a["normalized"]:
            v = np.maximum(v.astype("f") / np.iinfo(t).max, -1)
        return v.reshape(-1, a["size"])

    def triangles(self, g, count):
        ix = self.array(g["index"])
        ix = np.arange(count) if ix is None else ix.ravel()
        start, n = g["range"]
        ix = ix[start:start + n if n >= 0 else None]
        return ix[:len(ix) // 3 * 3].reshape(-1, 3).astype("i")


def atlases():
    """The baked pictures embedded in the packs, by name (the page closes them after upload)."""
    folder = DATA / "textures"
    folder.mkdir(exist_ok=True)
    found = {}
    for f in SITE.glob("*.glb.gz"):
        b = gzip.decompress(f.read_bytes())
        n = struct.unpack("<I", b[12:16])[0]
        j = json.loads(b[20:20 + n])
        for im in j.get("images", []):
            view = j["bufferViews"][im["bufferView"]]
            at = 28 + n + view.get("byteOffset", 0)
            path = folder / (im["name"] + ".webp")
            path.write_bytes(b[at:at + view["byteLength"]])
            found[im["name"]] = path
    return found


class Materials:
    def __init__(self, cap):
        self.cap, self.files, self.images, self.made = cap, atlases(), {}, {}

    def image(self, path, data=False):
        key = (str(path), data)
        if key not in self.images:
            im = bpy.data.images.load(str(path))
            if data:
                im.colorspace_settings.name = "Non-Color"
            self.images[key] = im
        return self.images[key]

    def path(self, tid):
        if tid is None:
            return None
        t = self.cap.texture[tid]
        if t["name"] in self.files:
            return self.files[t["name"]]
        return DATA / t["file"] if t.get("file") else None

    def get(self, mid, has_uv, has_colour):
        m = self.cap.material[mid] if mid is not None else {"name": "none"}
        name = m.get("name") or "plain"
        key = (mid, has_uv, has_colour)
        if key in self.made:
            return self.made[key]
        mat = bpy.data.materials.new(name)
        self.made[key] = mat
        mat.use_nodes = True
        t = mat.node_tree
        t.nodes.clear()
        out = t.nodes.new("ShaderNodeOutputMaterial")
        glow = t.nodes.new("ShaderNodeEmission")
        plain = next((c for k, c in PLAIN if name.startswith(k)), None)
        path = self.path(m.get("map")) if has_uv else None
        base = m.get("color") or (1, 1, 1)
        if not has_colour and not path:
            base = plain or (base if min(base) < .98 else (.2, .19, .17))
        rgb = t.nodes.new("ShaderNodeRGB")
        rgb.outputs[0].default_value = (*base[:3], 1)
        colour = rgb.outputs[0]

        def times(a, b):
            mix = t.nodes.new("ShaderNodeVectorMath")
            mix.operation = "MULTIPLY"
            t.links.new(a, mix.inputs[0])
            t.links.new(b, mix.inputs[1])
            return mix.outputs[0]
        # Instances carry their own tint as the object's colour.
        colour = times(colour, t.nodes.new("ShaderNodeObjectInfo").outputs["Color"])
        if has_colour:
            a = t.nodes.new("ShaderNodeVertexColor")
            a.layer_name = "Colour"
            colour = times(colour, a.outputs["Color"])
        cut = None
        if path:
            tex = t.nodes.new("ShaderNodeTexImage")
            tex.image = self.image(path)
            uv = t.nodes.new("ShaderNodeUVMap")
            uv.uv_map = "uv"
            t.links.new(uv.outputs[0], tex.inputs[0])
            colour = times(colour, tex.outputs["Color"])
            if m.get("alphaTest") or m.get("transparent"):
                cut = tex.outputs["Alpha"]
        kind = (m.get("userData") or {}).get("cardAlpha")
        if kind and has_uv:
            tex = t.nodes.new("ShaderNodeTexImage")
            tex.image = self.image(self.files["leaf_alpha" if kind == "needle" else "twig_card"], True)
            uv = t.nodes.new("ShaderNodeUVMap")
            uv.uv_map = "uv1"
            t.links.new(uv.outputs[0], tex.inputs[0])
            cut = tex.outputs["Color"]
        t.links.new(colour, glow.inputs["Color"])
        shader = glow.outputs[0]
        if cut:
            step = t.nodes.new("ShaderNodeMath")
            step.operation = "GREATER_THAN"
            step.inputs[1].default_value = m.get("alphaTest") or .4
            t.links.new(cut, step.inputs[0])
            mix = t.nodes.new("ShaderNodeMixShader")
            t.links.new(step.outputs[0], mix.inputs[0])
            t.links.new(t.nodes.new("ShaderNodeBsdfTransparent").outputs[0], mix.inputs[1])
            t.links.new(shader, mix.inputs[2])
            shader = mix.outputs[0]
        t.links.new(shader, out.inputs[0])
        mat.diffuse_color = (*[float(c) for c in base[:3]], 1)
        return mat


def make_mesh(name, points, faces, colour=None, uvs=()):
    """points and faces in Blender's axes; colour per vertex, linear; uvs = (name, per-vertex, flip)."""
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(points))
    me.vertices.foreach_set("co", np.ascontiguousarray(points, "f").ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(len(faces), dtype="i") * 3)
    if colour is not None:
        ca = me.color_attributes.new("Colour", "FLOAT_COLOR", "POINT")
        rgba = np.ones((len(points), 4), "f")
        rgba[:, :3] = colour[:, :3]
        ca.data.foreach_set("color", rgba.ravel())
    for label, uv, flip in uvs:
        layer = me.uv_layers.new(name=label)
        uv = np.array(uv[:, :2], "f")
        if flip:
            uv[:, 1] = 1 - uv[:, 1]
        layer.data.foreach_set("uv", uv[faces.ravel()].ravel())
    me.update()
    return me


def world(m):
    return BLENDER @ Matrix(np.array(m).reshape(4, 4).T.tolist()) @ BLENDER.inverted()


def crowns(cap, item, tree_cells, palette):
    """One mesh for a batch of far crowns: four boughs each, or one shell, as veg.ts lays them out."""
    a = cap.geometry[item["geometry"]]["attributes"]
    ball = cap.array(a["position"])
    part = cap.array(a["aCrownPart"]).ravel()
    faces = cap.triangles(cap.geometry[item["geometry"]], len(ball))
    keep = (part[faces] < 4.5).all(axis=1)
    centre, shape, params = (cap.array(a[k]) for k in ("iCenter", "iShape", "iParams"))
    depth = cap.array(a["iDepth"]).ravel()
    n = cap.geometry[item["geometry"]]["instanceCount"]
    n = len(centre) if n is None else min(n, len(centre))
    centre, shape, params, depth = centre[:n], shape[:n], params[:n], depth[:n]
    if tree_cells:
        cell = np.floor(centre / 3).astype("i")
        near = np.array([any((x + i, y + j, z + k) in tree_cells for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1))
                         for x, y, z in cell.tolist()], bool)
        centre, shape, params, depth = centre[~near], shape[~near], params[~near], depth[~near]
    if not len(centre) or not keep.any():
        return None
    unit = ball / np.maximum(np.linalg.norm(ball, axis=1, keepdims=True), 1e-6)
    used, faces = np.unique(faces[keep].ravel(), return_inverse=True)
    faces = faces.reshape(-1, 3)
    unit, part = unit[used], part[used]

    def h(k):
        return np.modf(np.abs(np.sin(params[:, 1] * 127.1 + k * 311.7) * 43758.5453))[0]
    h1, h2, h3, habit = h(1), h(2), h(3), h(4)
    points = np.empty((len(centre), len(unit), 3), "f")
    light = np.ones((len(centre), len(unit)), "f")
    for p in np.unique(part):
        at = part == p
        u = unit[at]
        wave = .11 * np.sin(u[None] @ np.array([5.1, 6.7, 4.3]) + params[:, 1:2] * 61 + p * 2)
        lump = u[None] * (1 + wave + .07 * np.sin(u[None] @ np.array([-9., 7., 11.]) + params[:, 1:2] * 37))[..., None]
        if p < .5:
            narrow = 1 - shape[:, 3:4] * np.clip((u[None, :, 1] + .2) / 1.2, 0, 1)
            v = lump * shape[:, None, :3]
            v[..., 0] *= narrow
            v[..., 2] *= narrow
        else:
            spread, level = h(10 + p), h(20 + p)
            if p < 1.5:
                off = np.stack([.16 * (h3 - .5), -.18 + .82 * habit, .14 * (h1 - .5)], 1)
                scale = np.stack([.52 + .14 * spread, .70 + .24 * h2, np.full_like(h1, .56)], 1)
                b = np.full_like(h1, 1.14)
            else:
                angle = (p - 2) * 2.094395 + (spread - .5) * 1.08
                reach = .39 + .24 * level
                off = np.stack([reach * np.cos(angle), -.69 + .73 * level + .43 * habit, reach * np.sin(angle)], 1)
                scale = np.stack([.40 + .15 * spread, .34 + .23 * h2, .36 + .21 * (1 - spread)], 1)
                b = .63 + .52 * level
                if p > 3.5:
                    low = np.minimum(1, .38 + .54 * depth + .28 * spread)
                    off[:, [0, 2]] *= (1 - low * .64)[:, None]
                    off[:, 1] += (-.89 - off[:, 1]) * low
                    scale[:, 1] += (1.14 + .22 * level - scale[:, 1]) * low
                    b = b * (1 - .53 * low)
            grow = .68 + .39 * np.clip(h3 / .72, 0, 1)
            off[:, [0, 2]] *= grow[:, None]
            scale[:, [0, 2]] *= grow[:, None]
            v = shape[:, None, :3] * (off[:, None] + lump * scale[:, None])
            light[:, at] = b[:, None]
        c, s = np.cos(params[:, 0:1]), np.sin(params[:, 0:1])
        points[:, at] = np.stack([v[..., 0] * c + v[..., 2] * s, v[..., 1], -v[..., 0] * s + v[..., 2] * c], -1) + centre[:, None]
    tone = np.clip(params[:, 3] + .5, 0, len(palette) - 1).astype("i")
    lit = np.clip(unit[None, :, 1] * .5 + .5, 0, 1) ** 1.4
    dark, mid, high = (palette[tone, k][:, None] for k in (0, 1, 2))
    rgb = np.where(lit[..., None] < .5, dark + (mid - dark) * 2 * lit[..., None], mid + (high - mid) * (2 * lit[..., None] - 1))
    rgb = rgb * light[..., None] * (.85 + .3 * h2)[:, None, None]
    faces = (faces[None] + np.arange(len(centre))[:, None, None] * len(unit)).reshape(-1, 3).astype("i")
    return points.reshape(-1, 3) @ C3.T, faces, rgb.reshape(-1, 3)


def palette():
    """The four greens per kind of tree, read from the site's own table."""
    source = (HERE.parents[2] / "client/src/lib/sect/veg.ts").read_text(encoding="utf8")
    block = source[source.index("  palettes: {\n    //"):]
    rows = re.findall(r'\w+: \[("#[0-9a-f]{6}"(?:, "#[0-9a-f]{6}"){3})\]', block)[:6]
    if len(rows) != 6:
        raise ValueError("The palette table in veg.ts has moved")
    return np.array([[srgb(c) for c in re.findall(r"#[0-9a-f]{6}", r)] for r in rows], "f")


def tree_cells(cap, items):
    """3 m cells (three.js axes) that hold a modelled tree: the site hides the simple crown there."""
    cells = set()
    for e in items:
        if "trees.mesh." not in (cap.material[e["material"][0]]["name"] or ""):
            continue
        p = cap.array(cap.geometry[e["geometry"]]["attributes"]["position"])[:, :3]
        m = np.array(e["matrix"]).reshape(4, 4).T
        p = p @ m[:3, :3].T + m[:3, 3]
        cells.update(map(tuple, np.unique(np.floor(p / 3).astype("i"), axis=0).tolist()))
    return cells


def camera_and_sky(cap, scene, collection):
    film = json.loads((SITE / "camera.json").read_text(encoding="utf8"))
    meta = json.loads((SITE / "meta.json").read_text(encoding="utf8"))
    scene.frame_start, scene.frame_end = film["frameStart"], film["frameEnd"]
    scene.render.fps = film["fps"]
    data = bpy.data.cameras.new("flight.cam")
    data.sensor_fit = "VERTICAL"
    data.clip_start, data.clip_end = film["near"], film["far"]
    cam = bpy.data.objects.new("flight.cam", data)
    cam.rotation_mode = "QUATERNION"
    collection.objects.link(cam)
    turn = Quaternion((1, 0, 0), math.pi / 2)
    channels = [("location", i) for i in range(3)] + [("rotation_quaternion", i) for i in range(4)]
    path_now = cap.info.get("camera") or film["frames"]
    values = np.empty((len(path_now), 8))
    last = None
    for i, f in enumerate(path_now):
        x, y, z = f["p"]
        qx, qy, qz, qw = f["q"]
        q = turn @ Quaternion((qw, qx, qy, qz))
        if last is not None and last.dot(q) < 0:
            q.negate()
        last = q
        values[i] = (f["f"], x, -z, y, *q)
    fov = np.array([math.radians(f["fovY"]) for f in path_now])
    data.sensor_height = 24
    keys = [(cam, path, index, values[:, 1 + n]) for n, (path, index) in enumerate(channels)]
    keys.append((data, "lens", 0, 12 / np.tan(fov / 2)))
    for owner, path, index, v in keys:
        if not owner.animation_data or not owner.animation_data.action:
            owner.animation_data_create().action = bpy.data.actions.new(owner.name)
        c = owner.animation_data.action.fcurve_ensure_for_datablock(owner, path, index=index)
        c.keyframe_points.clear()
        c.keyframe_points.add(len(v))
        c.keyframe_points.foreach_set("co", np.column_stack((values[:, 0], v)).ravel())
        c.keyframe_points.foreach_set("interpolation", np.ones(len(v), "i"))
        c.update()
    scene.camera = cam
    for a in meta["areas"]:
        scene.timeline_markers.new(a["id"], frame=a["holdFrame"])

    w = bpy.data.worlds.new("sect.sky")
    scene.world = w
    w.use_nodes = True
    t = w.node_tree
    tex = t.nodes.new("ShaderNodeTexEnvironment")
    tex.image = bpy.data.images.load(str(SITE / "sky.webp"))
    # three.js: u = 0.5 is +X. Blender's centre is +X as well once Y up is turned to Z up.
    t.links.new(tex.outputs[0], t.nodes["Background"].inputs[0])

    m = meta["moon"]
    r = m["radius"]
    x, y, z = m["position"]
    disc = [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, 96, endpoint=False)]
    pts = np.array([(0, 0, 0)] + [(a * r, b * r, 0) for a, b in disc], "f")
    faces = np.array([(0, i + 1, (i + 1) % 96 + 1) for i in range(96)], "i")
    uv = np.array([(.5, .5)] + [(.5 + a / 2, .5 + b / 2) for a, b in disc], "f")
    me = make_mesh("moon", pts, faces, uvs=[("uv", uv, False)])
    mat = bpy.data.materials.new("moon")
    mat.use_nodes = True
    n = mat.node_tree
    n.nodes.clear()
    im = n.nodes.new("ShaderNodeTexImage")
    im.image = bpy.data.images.load(str(SITE.parent / "fx" / "moon.webp"))
    e = n.nodes.new("ShaderNodeEmission")
    n.links.new(im.outputs[0], e.inputs[0])
    n.links.new(e.outputs[0], n.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    me.materials.append(mat)
    moon = bpy.data.objects.new("moon", me)
    moon.location = (x, -z, y)
    moon.rotation_euler = (-moon.location).to_track_quat("Z", "Y").to_euler()
    collection.objects.link(moon)
    return meta


def build(options):
    start = time.perf_counter()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    cap = Capture()
    mats = Materials(cap)
    greens = palette()
    log("pictures ready", len(mats.files))
    groups = {}

    def group(name):
        if name not in groups:
            groups[name] = bpy.data.collections.new(name)
            scene.collection.children.link(groups[name])
        return groups[name]
    meta = camera_and_sky(cap, scene, group("camera and sky"))
    stops = [a["id"] for a in meta["areas"]]
    wanted = set(options.only.split(",")) if options.only else None
    names = {"global": "backdrop", "scene": "shared"}
    items = {}
    skipped = {}
    for e in cap.info["meshes"]:
        m = cap.material.get(e["material"][0], {}) if e["material"] else {}
        label = m.get("name") or e["name"]
        if e["hidden"] or m.get("visible") is False or m.get("colorWrite") is False or SKIP.match(label) or SKIP.match(e["name"]):
            skipped[label] = skipped.get(label, 0) + 1
            continue
        # Stand-ins for stops that are far off: the real stops are all here.
        if re.match(r"^(proxy|trees\.?cards\.?proxy|treescardsproxy)", e["name"]):
            skipped["stand-ins"] = skipped.get("stand-ins", 0) + 1
            continue
        g = names.get(e["chunk"], e["chunk"])
        if wanted and g in stops and g not in wanted:
            continue
        items.setdefault(g, []).append(e)
    log("left out", sum(skipped.values()), "browser-only parts:", ", ".join(sorted(skipped))[:900])

    meshes = {}
    faces_total = 0
    for g in sorted(items, key=lambda k: stops.index(k) if k in stops else 99):
        cells = tree_cells(cap, items[g])
        made = 0
        for e in items[g]:
            mid = e["material"][0] if e["material"] else None
            label = (cap.material[mid]["name"] if mid is not None else "") or ""
            name = e.get("label") or e["name"] or label or "part"
            geo = cap.geometry[e["geometry"]]
            if "iCenter" in geo["attributes"]:
                r = crowns(cap, e, cells, greens)
                if r is None:
                    continue
                me = make_mesh(name, *r[:2], colour=r[2])
                me.materials.append(mats.get(mid, False, True))
            elif e["type"] != "instanced" and any(a and a.get("instanced") for a in geo["attributes"].values()):
                skipped[label] = skipped.get(label, 0) + 1
                continue
            else:
                key = (e["geometry"], tuple(e["material"]))
                if key not in meshes:
                    a = geo["attributes"]
                    p = cap.array(a["position"])
                    if p is None or not len(p):
                        continue
                    faces = cap.triangles(geo, len(p))
                    if not len(faces):
                        continue
                    used, faces = np.unique(faces.ravel(), return_inverse=True)
                    faces = faces.reshape(-1, 3).astype("i")
                    colour = cap.array(a.get("color"))
                    uvs = []
                    for k in ("uv", "uv1"):
                        u = cap.array(a.get(k))
                        if u is not None and len(u) == len(p):
                            uvs.append((k, u[used], True))
                    coloured = (colour is not None and len(colour) == len(p) and cap.material[mid].get("vertexColors")
                                and not label.startswith("sect.waterfall"))
                    if label == "sect.island.icefire":
                        colour = island(colour)
                    if label in CODED:
                        source, slot, axis = CODED[label]
                        code = cap.array(a[slot])[:, axis]
                        colour, coloured = 1.25 * coded_colours(source)[np.rint(code * 255).astype("i").clip(0, 255)], True
                    me = make_mesh(name, p[used, :3] @ C3.T, faces, colour[used] if coloured else None, uvs)
                    me.materials.append(mats.get(mid, bool(uvs) and uvs[0][0] == "uv", bool(coloured)))
                    meshes[key] = me
                me = meshes[key]
            matrix = world(e["matrix"])
            if e["type"] == "instanced":
                place = cap.array(e["instances"])[:e["count"]]
                tint = cap.array(e["instanceColor"])
                for i, m in enumerate(place):
                    ob = bpy.data.objects.new(f"{name}.{i:03d}", me)
                    ob.matrix_world = matrix @ world(m)
                    if tint is not None and i < len(tint):
                        ob.color = (*[float(c) for c in tint[i][:3]], 1)
                    group(g).objects.link(ob)
                    made += 1
                    faces_total += len(me.polygons)
            else:
                ob = bpy.data.objects.new(name, me)
                ob.matrix_world = matrix
                group(g).objects.link(ob)
                made += 1
                faces_total += len(me.polygons)
        log(g, made, "objects", round(time.perf_counter() - start, 1), "s")
    sea = meta["cloudSea"]
    s = sea["extent"]
    me = make_mesh("cloud sea", np.array([(-s, -s, sea["billowTopY"]), (s, -s, sea["billowTopY"]), (s, s, sea["billowTopY"]), (-s, s, sea["billowTopY"])], "f"),
                   np.array([(0, 1, 2), (0, 2, 3)], "i"), np.tile(srgb("#84889e"), (4, 1)))
    me.materials.append(mats.get(None, False, True))
    group("camera and sky").objects.link(bpy.data.objects.new("cloud sea", me))

    scene["Source"] = f"{cap.info['base']} captured {cap.info['captured']}. See docs/scene/cloud-blender.md."
    r = scene.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y = 1600, 900
    r.use_persistent_data = True
    r.image_settings.file_format = "PNG"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 0
    scene.cycles.transparent_max_bounces = 24
    scene.view_settings.view_transform = "Standard"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for driver in ("OPTIX", "CUDA"):
        devices = prefs.get_devices_for_type(driver)
        if devices:
            prefs.compute_device_type = driver
            for d in devices:
                d.use = d.type == driver
            scene.cycles.device = "GPU"
            log("device", driver, [d.name for d in devices])
            break
    scene.frame_set(93)
    log("built", len(bpy.data.objects), "objects,", faces_total, "triangles", round(time.perf_counter() - start, 1), "s")
    if options.save:
        path = Path(options.save).resolve()
        if options.pack:
            bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
        log("saved", path.name, path.stat().st_size // 1000000, "MB", round(time.perf_counter() - start, 1), "s")
    for f in [int(x) for x in options.shots.split(",") if x]:
        scene.frame_set(f)
        r.filepath = str(Path(options.shots_dir).resolve() / f"current-f{f}.png")
        bpy.ops.render.render(write_still=True)
        log("shot", f, round(time.perf_counter() - start, 1), "s")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--only", default="")
    p.add_argument("--save", default="")
    p.add_argument("--pack", action="store_true", help="keep the pictures inside the .blend")
    p.add_argument("--shots", default="")
    p.add_argument("--shots-dir", default=str(DATA))
    build(p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []))
