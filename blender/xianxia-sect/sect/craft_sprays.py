"""Extract sunlit and hanging needle sprays from the saved gate bake.

Run after baking and saving gate.blend. A single little-endian float32
record is base.xyz, tip-minus-base.xyz, linear RGB and one random seed.
Local camera probes favour exposed contours over hidden inner branches.
"""

import sys
from pathlib import Path
from random import Random
from unittest.mock import patch

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "out" / "craft"
sys.path.insert(0, str(HERE))
import craft_pines


def collect_plumes(mesh):
    """Recover the six rim pairs from the same deterministic tree build.
    Verify the mapping before indexing any Light values in a revised bake.
    """
    original = craft_pines.Grove.plume
    rims = []

    def record(grove, p, axis, radius, tint='jade', detailed=True):
        first = len(grove.points)
        original(grove, p, axis, radius, tint, detailed)
        if detailed:
            rims.append((p, radius, first, len(grove.points)))

    with patch.object(craft_pines.Grove, 'plume', record):
        trees, _banks = craft_pines.build()

    def coordinates(m):
        xyz = np.empty((len(m.vertices), 3), dtype='f')
        m.vertices.foreach_get('co', xyz.ravel())
        return xyz

    if not np.array_equal(coordinates(mesh), coordinates(trees.data)):
        raise ValueError("Gate pine geometry differs from the saved bake. Bake the gate with --save first.")
    return rims


def light(mesh):
    """Loop average and shoulder from bake_craft.write, including the
    transmission correction for pine foliage. Values stay scene-linear.
    """
    indices = np.empty(len(mesh.loops), dtype='i')
    mesh.loops.foreach_get('vertex_index', indices)
    rgba = np.empty((len(indices), 4), dtype='f')
    mesh.color_attributes['Light'].data.foreach_get('color', rgba.ravel())
    count = np.maximum(1, np.bincount(indices))
    rgb = np.column_stack([np.bincount(indices, weights=c) / count for c in rgba[:, :3].T])
    rgb = np.maximum(0, rgb) * (1.14, 1.72, 1.12)
    return 1.19 * rgb / (1 + .72 * rgb.max(axis=1, keepdims=True))


def cards(ob):
    mesh = ob.data
    rims = collect_plumes(mesh)
    rgb = light(mesh)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    surface = BVHTree.FromBMesh(bm)
    bm.free()
    rng = Random(315710)
    u = rng.uniform
    world = ob.matrix_world
    views = [world.inverted() @ Vector(p) for p in
             ((2.6, -166.4, 18.7), (2.61, -103.65, 35.74), (2.66, -75.33, 47.86))]

    for p, radius, start, end in rims:
        options = []
        ambient = rgb[start:end].mean(axis=0)
        for i in range(6):
            a = start + 2 + i*2
            lower, upper = (mesh.vertices[j].co for j in (a, a+1))
            side = (lower-p).to_2d().to_3d().normalized()
            for sign in (-1,1):
                t = u(.05,.34) if sign < 0 else u(.69,.97)
                base = lower.lerp(upper,t)
                direction = side + craft_pines.UP.cross(side)*u(-.28,.28)
                direction.z = sign*u(.35,1.03)
                length = min(1.25, max(.55, (.27 + radius*.57)*u(.85,1.18)))
                delta = direction.normalized() * length
                tip = base + delta
                # Test the outward end, so a plume inside the crown can
                # still contribute when a gap exposes its trailing edge.
                clear = sum(surface.ray_cast(tip, (eye-tip).normalized(), 12)[0] is None
                            for eye in views)
                score = .54*clear + abs(side.x)*.62 - side.y*.29 + u(0,.47)
                local = (1-t)*rgb[a] + t*rgb[a+1]
                options.append((score, i, sign, base, delta, .63*local + .37*ambient))

        # Keep a hanging skirt and an upper fringe. Space the third socket
        # away from the first two, omitting it on deeply buried twigs.
        occupied = []
        for sign in (1,-1,0):
            def rank(option):
                score, i = option[:2]
                return score - .45*sum((i-j)%6 in (1,5) for j in occupied)
            choice = max((item for item in options if item[1] not in occupied
                          and sign in (0,item[2])), key=rank)
            score, i, _, base, delta, color = choice
            if not sign and score < 1.42:
                continue
            occupied.append(i)
            x,y,z = world @ base
            dx,dy,dz = world.to_3x3() @ delta
            yield (x,z,-y, dx,dz,-dy, *color.clip(0,1), rng.random())


def main():
    with bpy.data.libraries.load(str(OUT / 'gate.blend')) as (available, requested):
        if 'gate.pines' not in available.objects:
            raise ValueError("Missing baked gate.pines")
        requested.objects = ['gate.pines']
    rows = np.asarray(list(cards(requested.objects[0])), dtype='<f4')
    if not len(rows) or not np.isfinite(rows).all():
        raise ValueError("Invalid spray geometry or lighting")
    lengths = np.linalg.norm(rows[:,3:6], axis=1)
    rows.tofile(OUT / 'gate.sprays.bin')
    print("SPRAYS", len(rows), "length", lengths.min(), lengths.max(),
          "average RGB", rows[:,6:9].mean(axis=0), "up", sum(rows[:,4] > 0))


if __name__ == '__main__':
    main()
