"""Recover full-detail axially placed kiln castings *before* atlas decimation.

Run with Blender -b -t 1 --factory-startup --python-exit-code 1 --python
blender/xianxia-sect/sect/export_kilns.py -- path/to/kilns.json
Then run client/scripts/forge-kilns.mjs on the resulting temporary file.
The roof and existing fire anchors stay in the regular stream.
"""

import json
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent / "lib"))
import forge_detail as f


def export():
    parts = []

    def part(label, g, materials, xyz):
        bm = g.to_bmesh()
        try:
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.verts.index_update()
            parts.append(dict(
                label=label,
                positions=[[round(float(p) + offset, 6) for p, offset in zip(v.co, xyz)] for v in bm.verts],
                faces=[[materials[face.material_index], *(v.index for v in face.verts)] for face in bm.faces],
            ))
        finally:
            bm.free()

    for i, x, emblem in f.CHIMNEYS:
        g = f.chimney_geos(emblem, f.flue_u(x), seed=17 + i)
        at = (x, f.CHIMNEY_Y, 0)
        part(emblem + "_shaft", g["masonry"], ("ashlar", "granite"), at)
        part(emblem + "_straps", g["bronze"], ("bronze", "gold" if emblem == "sun" else "silver"), at)
        part(emblem + "_grille", g["lantern"], ("ashlar", "granite", "ember", "red"), at)
        part(emblem + "_flue", g["fire"], ("iron", "molten", "coal"), at)

    for oven in f.FURNACES:
        i = oven["i"]
        g = f.furnace_geos(oven, seed=29 + i)
        at = (oven["x"], f.FURNACE_FRONT_Y, f.FLOOR_Z)
        part(f"kiln{i}_oven", g["body"], ("brick", "granite", "ember"), at)
        part(f"kiln{i}_bed", g["bed"], ("molten", "coal"), at)
        part(f"kiln{i}_irons", g["iron"], ("iron", "bronze"), at)
        part(f"kiln{i}_hood", g["top"], ("bronze", "iron"), at)
        part(f"kiln{i}_dust", g["ash"], ("ash",), at)

    for j, (x, y) in enumerate(f.BELLOWS):
        sign = 1 if x > 0 else -1
        side = f.FURNACES[2 if x > 0 else 1]
        fittings = [(side["x"] - sign * side["W"] / 2, y + .6), (sign * f.FURNACES[0]["W"] / 2, y + .6)]
        part(f"bellows{j}", f.bellows(seed=j), ("wood", "iron"), (x, y, f.FLOOR_Z))
        part(f"pipe{j}", f.bellows_pipes(x, y, fittings), ("wood", "iron"), (0, 0, 0))

    for j, (x, y) in enumerate(f.RACKS):
        part(f"rack{j}", f.tool_rack(1 if x > 0 else -1, seed=j), ("wood", "iron"), (x, y, f.FLOOR_Z))
    part("pile", f.coal_heap(seed=5), ("coal",), (*f.COAL_HEAP[:2], f.FLOOR_Z))
    return parts


if __name__ == "__main__":
    dest = Path(sys.argv[sys.argv.index("--") + 1])
    dest.parent.mkdir(parents=True, exist_ok=True)
    parts = export()
    dest.write_text(json.dumps(parts, separators=(",", ":")), encoding="utf8")
    print(dest, len(parts), "parts", sum(len(p["faces"]) for p in parts), "triangles")
