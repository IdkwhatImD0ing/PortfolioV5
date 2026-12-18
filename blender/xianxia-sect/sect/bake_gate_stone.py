"""Cycles integration on the vertex-coloured gate coping. See gate-stone.mjs."""
import argparse
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_gate_transport import bake, configure, geometry, light_scene, load_set, material, report, store


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--samples", type=int, default=1024)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    args.gpu = False
    packet = args.directory.resolve()
    source = json.loads((packet / "scene.json").read_text())
    scene = configure(args)
    sky, lamps = light_scene(scene, source["lights"])
    _, silk = load_set(packet, source)
    n = 13632
    packed = (packet / "stone.bin").read_bytes()
    points = np.frombuffer(packed, "<f4", n*6).reshape(n, 6)
    tri = np.frombuffer(packed, "<u2", offset=n*24).reshape(-1, 3)
    if tri.size != 74592 or tri.max() != n-1:
        raise RuntimeError("Check the plinth geometry")
    ob = geometry("Moulded stone", points[:, :3], tri)
    stone, _ = material("Calcite")
    mesh = ob.data
    mesh.materials.append(stone)
    tint = mesh.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
    alb = np.column_stack([points[:, 3:], np.ones(n, dtype="f")])
    tint.data.foreach_set("color", alb.ravel())
    layer = mesh.color_attributes.new("Light", "FLOAT_COLOR", "CORNER")
    mesh.color_attributes.active_color = layer
    mesh.update()
    idx = tri.ravel()
    # Weight the adjacent corners by angle. This avoids discontinuities
    # on narrow triangular sectors along the turned stone.
    xyz = points[idx, :3].reshape(-1,3,3)
    a = np.roll(xyz,-1,axis=1)-xyz
    b = np.roll(xyz,1,axis=1)-xyz
    angles = np.arctan2(np.linalg.norm(np.cross(a,b),axis=2), np.sum(a*b,axis=2)).ravel()
    weight = np.maximum(.0001, np.bincount(idx,weights=angles))
    report("stone", source["revision"], len(tri), args.samples)
    sky.default_value = .54
    silk.default_value = 4.98
    for name in ("indirect", "sky"):
        for lamp in lamps:
            lamp.hide_render = name == "sky"
        bake(ob, "VERTEX_COLORS", "INDIRECT" if name == "indirect" else "DIRECT")
        samples = np.empty(len(idx)*4, dtype="f")
        layer.data.foreach_get("color", samples)
        average = np.column_stack([np.bincount(idx, weights=angles*samples[j::4])/weight for j in range(4)])
        store(packet / ("stone-"+name+".f16"), average)
    report("stone ready")


if __name__ == "__main__":
    main()
