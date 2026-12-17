"""Cliff remeshing in Blender units. Fit an eroded outer shell to the actual
rock triangles of the shipping set. The apron, landings and paths stay intact.
The openings in the shell reveal the older cliff in the deep gullies."""
import math
import random

import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree


def terrain(verts, triangles, types, anchor, radius):
    faces = triangles[types == 1]
    centre = verts[faces].mean(axis=1) - anchor
    r2 = np.sum(centre[:, :2]**2, axis=1)
    faces = faces[(r2 < (radius + 42)**2) & (centre[:, 2] < 1)]
    keep, inverse = np.unique(faces.reshape(-1), return_inverse=True)
    return BVHTree.FromPolygons(verts[keep].tolist(), inverse.reshape(-1, 3).tolist(), all_triangles=True)


def build(area, reference):
    east, elevation, south = area["anchor"]
    key, radius = area["id"], area["footprint"]
    origin = Vector((east, -south, elevation))
    surface = terrain(*reference, np.asarray(origin), radius)
    rand = random.Random(719 + int(elevation)).random
    # Long irregular joints cut the relatively horizontal beds. The lowest
    # course returns under the old terrain so there is no visible bottom rim.
    angles = 416 if key in ("gate", "mirror") else 252
    cuts = [0, .04, .09, .125, .16, .18, .20, .25, .32, .39, .42, .44, .46,
            .51, .55, .58, .62, .69, .72, .74, .78, .83, .89, .95, 1]
    if angles < 300:
        cuts = [x for j, x in enumerate(cuts) if j not in (2, 3, 7, 9, 13, 15, 17, 20)]
    count = len(cuts)
    points, polys, colours = [], [], []
    phase = rand() * 60
    terraces = []
    for i in range(angles):
        a = (i + .28 * (rand() - .5)) * math.tau / angles
        ca, sa = math.cos(a), math.sin(a)
        direction = Vector((ca, sa, 0))
        # Leave free edges either side of the gate approach.
        width = max(0, min(1, (abs(ca) - .40) * 10)) if key == "gate" and sa < 0 else 1.
        terraces.append(width)
        def field(scale, z):
            return noise.noise(Vector((ca * scale + phase, sa * scale, z)), noise_basis="PERLIN_NEW")
        fold = field(4., 19)
        cut = field(13, 5.)
        crest = max(.28, 3.6 + 7.8 * fold + 6.4 * cut + 20 * abs(field(3., 2.))**2)
        # Some shoulders are almost level with the walk. Others are hanging
        # shelves starting several storeys down.
        depth = 38.5 + 6 * field(4., 7.) + 2 * cut
        lean = 4.7 * field(4, 1) + 2.8 * cut
        joint = field(24, 10)
        for j, t in enumerate(cuts):
            k = len(points)
            # Compress the top course to form a projecting lip.
            drop = crest + (depth - crest) * (max(0., t - .037) / .963)
            drop += 1.31 * field(14, 21 + t * 4) + .31 * (rand() - .5)
            if j == 0:
                drop -= .13
            drop = max(.18, drop)
            spoke = origin + direction * (radius + 30)
            spoke.z -= drop
            hit, _, _, _ = surface.ray_cast(spoke, -direction, 30)
            nominal = radius + 9.6 + drop * .31
            r = (hit - origin).dot(direction) if hit else nominal
            r = min(max(r, nominal - 2.8), nominal + 3.5)
            fault = field(31, t * 1.4) * 1.2 + joint
            # A sharp split in a seam, then alternating recessed & intact courses.
            split = min(1, abs(fault + .35 * cut) * 4.4)
            wave = field(13, 5 + t * 1.6)
            lift = 1.05 + 4.5 * fold + 3.2 * cut + 2.2 * wave + 1.88 * joint
            ledge = (lift + 2.5 * split + 1.86 * field(55., t * 9) - 1.5 -
                     .54 * math.sin(t * 5.6 + cut) + .76 * (rand() - .5))
            seam = t in (.18, .44, .72)
            if seam:
                ledge -= .31 + .61 * rand()
            if j == 0:
                ledge = -3.4
            if j == count - 1:
                ledge = -4.5
            if t > .81:
                ledge -= (t - .81) * 19
            reach = r + min(7.6, ledge) * width - 4.2 * (1 - width)
            skew = t * lean
            points.append((east + reach * ca - sa * skew, -south + reach * sa + ca * skew, elevation - drop))
            moss = max(0., min(1., 1.65 * cut + 1.9 * wave + fold + .56 - 1.9 * t))
            if j <= 1:
                moss = min(1., moss + .56)
            mineral = .74 + .27 * field(8, t * 10) + .51 * rand() + .43 * joint
            if seam:
                mineral *= .67
            colours.append(tuple(mineral * (v * (1 - moss) + w * moss)
                                 for v, w in zip((.30, .277, .252), (.084, .13, .035))))
    for i in range(angles):
        following = (i + 1) % angles
        if terraces[i] == terraces[following] == 0:
            continue
        for j in range(count - 1):
            a = i * count + j
            b = following * count + j
            polys.append((a, a + 1, b + 1, b))
    mesh = bpy.data.meshes.new(key + ".jointed.sandstone")
    mesh.from_pydata(points, [], polys)
    mesh.update()
    attr = mesh.color_attributes.new("Mineral", "FLOAT_COLOR", "POINT")
    attr.data.foreach_set("color", np.column_stack((np.asarray(colours), np.ones(len(points)))).astype("f").ravel())
    ob = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(ob)
    mat = bpy.data.materials.new("Moss and shale")
    mat.diffuse_color = (.26, .25, .23, 1.)
    mat["mineral"] = True
    mesh.materials.append(mat)
    ob["courses"] = count
    return [ob]


def ledges(area, rock):
    """Dwarf juniper and hanging ferns rooted in the eroded upper rim.
    Keep the fine silhouette on the outermost twigs, and use lower-density
    needle clusters beneath and behind them at these viewing distances.
    """
    from craft_pines import Grove, PALETTE, UP
    east, height, south = area["anchor"]
    rng = random.Random(int(height) + 144)
    u = rng.uniform
    grove = Grove(int(height) + 801)
    points = rock.data.vertices
    stride = rock["courses"]
    count = len(points) // stride
    centre = Vector((east, -south, height))

    def dwarf(root, outward, tangent):
        h = u(4.3, 8.5)
        lean = outward*u(.27,.54) + tangent*u(-.37,.37)
        bend = tangent*u(-.16,.16)
        spine = [root + h*(lean*x + UP*z + bend*w) for x,z,w in
                 ((-.18,-.11,0),(.52,.2,.1),(.79,.36,.47),(.7,.52,1),
                  (.68,.70,.96),(.93,.83,.23),(1.1,.94,-.25))]
        grove.bough(spine, [h*r for r in (.055,.044,.041,.031,.022,.013,.005)], 5)
        hand = rng.choice((-1,1))
        for n,base in enumerate(spine[2:]):
            axis = (tangent*hand + outward*u(-.26,.88)).normalized()
            hand *= -1
            reach = axis*h*u(.77,1.26)*(.46-.054*n)
            elbow = base + reach*.54 + UP*h*u(-.027,.038)
            end = base + reach + UP*h*u(.043,.1)
            grove.branch([base,elbow,end], [h*r for r in (.022,.013,.006)], 4)
            fork = elbow + h*(outward*.15 + UP*u(.025,.126))
            grove.branch([elbow,fork], [.014*h,.004*h], 3)
            for stem in (end,fork):
                for j in range(4):
                    d = (axis*u(-1,1) + outward*u(-1,1)).normalized()
                    tip = stem + h*(d*u(.048,.14) + UP*u(.021,.099))
                    shade = rng.choice(('pine','jade','jade','bud'))
                    grove.plume(tip, d, h*u(.091,.163), shade, detailed=False)

    # Keep planting distance comparable across meshes with different
    # angular resolution. Retain a denser silhouette on the first approach.
    spacing = 6 if area["id"] == "gate" else round(count / 42)
    last = -20
    for i in range(count):
        if i-last < spacing or rng.random() > .38:
            continue
        p = points[i*stride+1].co.copy()
        offset = p - centre
        offset.z = 0
        if offset.length < area["footprint"] + 11.5 + (height-p.z)*.31:
            continue
        last = i
        outward = offset.normalized()
        tangent = UP.cross(outward)
        root = p - outward*.24 - UP*.21
        # The neighbouring lip vertices follow the displaced cliff, including
        # breaks in the top course where a uniform strip would hang in space.
        for j in (-1,0,1):
            anchor = points[((i+j)%count)*stride+1].co.copy()
            if (anchor-p).length > 2.6:
                continue
            radius = u(.72,1.59)
            for k in (-1,0,1):
                d = (outward + tangent*k).normalized()
                bud = anchor + radius*(d*u(.10,.48) + UP*u(.16,.52))
                grove.plume(bud, d, radius*u(.51,.98), rng.choice(('fern','jade','moss')), False)
            grove.fern(anchor, outward, u(.93,1.7))
        if rng.random() < .63:
            grove.trail(p, outward, tangent, u(.87,1.4), -outward*u(1.61,2.8))
        if rng.random() > .64 and height-p.z > 1.8:
            dwarf(root, outward, tangent)
    materials = {}
    for name in sorted(set(grove.colors)):
        mat = bpy.data.materials.new("Juniper." + name)
        mat.diffuse_color = (*PALETTE[name], 1.)
        materials[name] = mat
    return [grove.mesh(area["id"] + ".juniper", materials)] if grove.faces else []
