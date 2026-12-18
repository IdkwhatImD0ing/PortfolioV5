"""Forge a detailed, relightable edition of the arena sword.

Run Blender headless --factory-startup --python export_jian.py -- /tmp/jian.json
then node client/scripts/arena-jian.mjs /tmp/jian.json.  Units are metres
from the guard, in the same axes as arena.heavy_sword_geo.
"""
import json
import sys
from math import cos, radians, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sect.areas import arena
from sect.lib import util as U
from sect import craft_arena as C
from sect.export_relics import material, emit


class Chasing(C.Fittings):
    """Dress the mitres and pull the wire around an actual mandrel."""

    def sweep(self, mat, rings):
        first = len(self.verts)
        super().sweep(mat, rings)
        # Avoid roundtripping small details through a world transform.
        self.verts[first:] = [(x, -d, z) for ring in rings for x, d, z in ring]

    def wire(self, mat, path, n=5):
        bends = [path[0]]
        for a, b, c in zip(path, path[1:], path[2:]):
            for end in (a, c):
                bends.append(tuple(.81*x+.19*y for x, y in zip(b, end)))
        super().wire(mat, bends + [path[-1]], max(n, 8))

    def cabochon(self, mat, x, z, side, profile, n=16):
        if x == 0 and z == 1.31 and mat in ('celadon', 'jade', 'light'):
            # Cut a single polished lens over the light. Stepped discs leave
            # opaque boundaries at the two colour changes in the old bake.
            if mat == 'jade':
                lens = [(2.02, .826), (2.096, .823), (2.158, .794)]
                lens.extend((2.158 + .355*sin(a*tau/40), .794*cos(a*tau/40))
                            for a in range(1, 10))
                super().cabochon(mat, x, z, side, lens, 44)
            return
        depth, radius = profile[-1]
        if mat in ('celadon', 'jade', 'light'):
            profile = [*profile, (depth + .154*radius, .71*radius),
                       (depth + .21*radius, .29*radius)]
        super().cabochon(mat, x, z, side, profile, max(n, 36 if x == 0 else 18))

    def turn(self, mat, x, d, profile, n=8):
        super().turn(mat, x, d, profile, 40)

    def finished(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.verts, [], self.faces)
        slots = list(dict.fromkeys(self.paints))
        for key in slots:
            me.materials.append(material(key))
        me.polygons.foreach_set('material_index', [slots.index(k) for k in self.paints])
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.normal_update()
        # Reserve a real chamfer on larger panels. Small rings, curled wire
        # and stone settings have their own rolled profiles.
        rims = set()
        for f in bm.faces:
            if 5 <= len(f.verts) <= 14 and f.calc_area() > .106:
                rims.update(e for e in f.edges if e.is_manifold and e.calc_face_angle(0) > 1.1)
        if rims:
            bmesh.ops.bevel(bm, geom=list(rims), offset=.042, segments=2, profile=.53,
                            affect="EDGES", clamp_overlap=True)
        bm.normal_update()
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:
            e.smooth = e.is_manifold and e.calc_face_angle(tau) < radians(53)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
        me.update()
        return bpy.data.objects.new(name, me)


def bezel(c, face):
    """Plaited wire surrounds the main stone. A second string of granules
    runs between the rays. Four claw settings hold the rim."""
    for strand in (-1, 1):
        path = []
        for i in range(121):
            a = tau * i / 120
            r = .882 + strand * .046 * cos(20*a)
            d = 2.114 + strand * .044 * sin(20*a)
            path.append((r*sin(a), face*d, 1.31+r*cos(a), .037))
        # Already densely sampled: turn without rounding the bends again.
        C.Fittings.wire(c, 'gilt' if strand > 0 else 'aged', path, 6)
    for i in range(16):
        a = tau * (i+.5) / 16
        r = 1.431
        C.Fittings.cabochon(c, 'brass', r*sin(a), 1.31+r*cos(a), face,
                            [(1.79, .081), (1.89, .081), (1.933, .048)], 8)
        if i % 4 == 0:
            c.wire('gilt', [(r*sin(a), face*d, 1.31+r*cos(a), t) for r, d, t in
                            ((1.08, 1.92, .035), (.983, 2.097, .085), (.78, 2.24, .074),
                             (.616, 2.27, .019))])
    for hand in (-1, 1):
        # Lines of punched bosses follow the trailing edge of each wing.
        for i in range(13):
            x = 2.55 + i*.211
            z = 2.914 + .061*(x-2.4)**2 + .041*sin(i*.61)
            d = C.guard_depth(x)+.07
            r = .047 + .019*cos(i*1.56)
            C.Fittings.cabochon(c, 'brass', hand*x, z, face,
                                [(d-.01, r), (d+.057, .89*r), (d+.083, .46*r)], 6)
        # Hold a small palmette against the chased shoe of the blade.
        for i in range(3):
            x = .935 + i*.111
            z = -1.12 - i*.374
            c.wire('gilt', [(hand*(x+dx), face*d, z+dz, t) for dx, d, dz, t in
                            ((-.081, 1.176, .27, .014), (.06, 1.226, -.01, .064),
                             (.315, 1.192, -.205, .019))])


def build():
    objects = []
    for key, me in arena.heavy_sword_meshes().items():
        part = emit(bpy.data.objects.new(key, me))
        # Split the three broad facets by the original worn-edge attribute,
        # never by a world height or camera-dependent threshold.
        if key == "sword_blade":
            wear = me.attributes[U.EDGE_ATTR].data
            for tri, face in zip(me.loop_triangles, part["faces"]):
                w = wear[tri.polygon_index].value
                face[0] = "spine" if w < .1 else "flank" if w < .76 else "rim"
        objects.append(part)
    guard, shoe, grip = Chasing(), Chasing(), Chasing()
    for side in (-1, 1):
        C.wing(guard, side)
        C.setting(guard, side)
        bezel(guard, side)
        C.throat(shoe, side)
    C.binding(grip)
    for obj, label in ((guard, "wings"), (shoe, "shoes"), (grip, "binding")):
        objects.append(emit(obj.finished(label)))
    # Convert the Blender guard transform to Three once. Keep axes local
    # to the sword in the pack for the pattern welding and scorch marks.
    basis = Matrix.Rotation(-tau/4, 4, "X") @ C.PLACEMENT
    q = basis.to_quaternion()
    for part in objects:
        print(part["label"], len(part["vertices"]), len(part["faces"]),
              sorted(set(f[0] for f in part["faces"])))
    return dict(objects=objects, origin=list(basis.translation), spin=[q.x, q.y, q.z, q.w])


if __name__ == "__main__":
    target = Path(sys.argv[sys.argv.index("--")+1])
    target.parent.mkdir(parents=True, exist_ok=True)
    U._resolve_material = material
    target.write_text(json.dumps(build(), separators=(",", ":")), encoding="utf8")
