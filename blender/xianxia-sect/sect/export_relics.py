"""Pack the original forge mobiles out of props.py in their own frames.

Blender -b --factory-startup -t 1 --python-exit-code 1 --python
blender/xianxia-sect/sect/export_relics.py -- temporary/source.json LXGWWenKaiTC-Bold.ttf MaShanZheng-Regular.ttf
The two OFL 1.1 faces are from /ofl/lxgwwenkaitc and /ofl/mashanzheng in google/fonts.
Only the lettering applied to the models is needed by the browser.
"""

import math
import random
import json
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sect.lib import props as P
from sect.lib import util as U
from sect.areas.forge import FORGE_RING, ART_SIZE


def material(m):
    # Only slot names and original per-face indices are needed in the
    # interchange. The web program supplies each finish and its optics.
    if m is None or isinstance(m, bpy.types.Material):
        return m
    return bpy.data.materials.get(m) or bpy.data.materials.new(m)


# The existing project brush has no outlines for several characters in
# Analects 1.1. Keep its hand on the pennant, coin bowl and ink seal, and
# cut the book and account form in the Traditional version of WenKai.
original_text = P._text_mesh
T = Matrix.Translation
R = Matrix.Rotation


def lettering(body, size, res):
    brush = body in "令招财进宝"
    font = brush_font if brush else U.FONT_KAITI
    me = original_text(body, size, res, font=font).copy()
    dims = P._mesh_dims(me)
    if min(dims.xy) <= 0:
        raise ValueError("Missing outline for " + body)
    # Blender derives em size from the whole font, including ascenders.
    # Fit the actual painted mark instead, respecting the spacing of a pair.
    fill = 1.01 if brush else 0.93
    k = size * fill / max(dims.x / (len(body) * 1.13), dims.y)
    me.transform(Matrix.Scale(k, 4))
    return me


def ornament(pc, name, bm, *slots, smooth=40):
    return P._mk("props.art." + name, bm, pc, list(slots), smooth=math.radians(smooth) if smooth else False)


def bell(pc):
    # Rows of projecting bosses interrupted by the four broad inscription
    # panels. The cast foot of each boss sinks into the curved mould.
    b = bmesh.new()
    for z, r in ((.076, .157), (.202, .144), (.316, .126)):
        for i in range(4):
            for j in (-1, 0, 1):
                a = (i+.5)*math.pi/2+j*.343
                m = R(a,4,"Z") @ T((r-.003, 0, z)) @ R(math.pi/2-.176,4,"Y")
                P._lathe(b, [(.021, -.004),(.022,.004),(.018,.007),(.015,.023),(.013,.026),(.009,.027)], 10, matrix=m)
    for z, r in ((.026,.165),(.105,.153),(.166,.147),(.239,.141),(.295,.1315),(.348,.117)):
        P._torus(b, r, .0033, 48, 5, matrix=T((0,0,z)), mat=1)
    for i in range(4):
        for s in (-1, 1):
            a = i*math.pi/2 + s*.177
            P._tube(b, [(.162,0,.033),(.149,0,.12),(.14,0,.253),(.12,0,.338),(.081,0,.4),(.026,0,.416)],
                    .0044, 5, 2, matrix=R(a,4,"Z"))
    for side in (-1, 1):
        P._tube(b, [(.019,0,.49),(.071,0,.512),(.089,0,.563),(.072,0,.593),(.024,0,.619)],
                .011, 7, 3, matrix=R(0 if side==1 else math.pi,4,"Z"))
    ornament(pc,"bell.nails",b,"bronze","gilt")


def treasury(pc):
    # Cant each cash piece tangent to the convex pile. A small fan of coins
    # on the low side rests against the bottom of the two outer ingots.
    b = bmesh.new()
    tilt = R(.35,4,"X")
    rng = random.Random(401)
    for radius, number, height in ((.19,10,-.005),(.26,14,-.002),(.333,20,-.004),(.304,12,.007)):
        for k in range(number):
            a = math.tau*(k+rng.uniform(-.18,.18))/number
            r = radius+rng.uniform(-.012,.012)
            x, y = r*math.cos(a), r*math.sin(a)
            dz = math.sqrt(max(.029,1.-(r/.39)**2))
            z = .21+.11*dz+.012*math.sin(17*x)*math.sin(13*y)
            m = tilt @ T((x,y,z+height)) @ R(a,4,"Z") @ R(math.atan(.11*r/(.39**2*dz)),4,"Y")
            m = m @ R(rng.uniform(-.34,.34),4,"X") @ R(rng.uniform(0,math.tau),4,"Z")
            vertices = P._coin(b, rng.uniform(.043,.055),.0103, m, segs=12)
            P._set_mat(vertices, rng.choice((0,0,1,2,2,2)))
    ornament(pc,"bowl.hoard",b,"gold","bronze","gilt")


def pendant(pc, top):
    # The visible edge has loose ends below the knot, with a gilt ferrule.
    b = bmesh.new()
    m = T((0,0,top))
    P._torus(b,.02,.004,20,6,matrix=m @ T((0,0,-.017)),mat=1)
    P._torus(b,.016,.003,20,6,matrix=m @ T((0,0,-.033)),mat=1)
    length = .26 if top>-.44 else .24
    rand = random.Random(23)
    for k in range(22):
        a = k*math.tau/22
        dx = rand.uniform(-.01,.01)
        end = length+rand.uniform(-.012,.018)
        P._tube(b, [(.012,0,-.025),(.023,0,-.088),(.039,dx*.42,-.15),(.046,dx,-.213),
                    (.048+dx,.013,-end,.42)], .0042, 4, 2, matrix=m @ R(a,4,"Z"),mat=0 if k%6 else 2)
    ornament(pc,"fringe",b,"cloth_red","gold","lacquer_red",smooth=64)


def beads(pc):
    b = bmesh.new()
    for k in range(18):
        a = -math.pi/2+math.tau*k/18
        m = R(-a,4,"Y") @ T((.3,0,0))
        P._lathe(b, [(.013,-.012),(.017,-.009),(.018,.006),(.014,.01)],10,matrix=m)
    P._torus(b, .041, .0037, 32, 6, matrix=T((0,0,-.39)))
    P._torus(b, .052, .004, 32, 6, matrix=T((0,0,-.321)))
    ornament(pc,"beads.fittings",b,"gold")
    pendant(pc,-.41)


def disc(pc):
    # Both edges of the inscription field were inside the corded rim.
    # Sample between them so the face of the bi gets its own lighting.
    b = bmesh.new()
    for ob in list(pc.objects):
        if ob.name.endswith("disc.body"):
            bpy.data.objects.remove(ob,do_unlink=True)
    panel = [(.105,0),(.105,.016),(.108,.026),(.124,.029),(.13,.024),(.138,.022)]
    panel.extend((.151+.0225*i,.022) for i in range(7))
    panel.extend([(.296,.023),(.3,.029),(.306,.03),(.311,.026),(.336,.026),(.36,.026),
                  (.376,.026),(.384,.032),(.393,.032),(.402,.027),(.405,.016)])
    profile = [(r,-d) for r,d in panel]+list(reversed(panel[1:]))+[panel[0]]
    P._lathe(b, profile, 80, cap_start=False,cap_end=False,matrix=P.ROT_XZ)
    P._merge(b,1e-6)
    for side in (-1,1):
        for j in range(-7,8):
            for i in range(-7,8):
                x,z = (i+.5*(j%2))*.047,j*.041
                if .142 < math.hypot(x,z) < .283:
                    P._sphere(b,.0165,(x,side*.021,z),8,4,scale=(1,.65,1))
    ornament(pc,"disc.body",b,"jade_glow",smooth=51)
    b = bmesh.new()
    for side in (-1,1):
        # Bring the tying cord out through the perforation on each face.
        for high in (-1,1):
            P._tube(b,[(0,0,.084),(.007,.037,.112),(.008,.039,.299),(.007,.037,.403),(0,0,.446)],
                    .006,6,2,matrix=R(math.pi if high<0 else 0,4,"Y") @ R(math.pi if side<0 else 0,4,"Z"))
    for z in (-.449,.451):
        P._lathe(b,[(.012,-.014),(.027,-.003),(.028,.009),(.014,.016)],12,matrix=T((0,0,z)),mat=1)
    ornament(pc,"disc.bail",b,"cloth_red","gold")
    pendant(pc,-.46)


def meal(pc):
    b = bmesh.new()
    # The grain is six millimetres at bowl scale. Core and hull meet
    # before scaling the entire mobile for the shot.
    rng = random.Random(3139)
    for i in range(245):
        radius = .164*math.sqrt((i+.5)/245)
        a = i*2.3999632+rng.uniform(-.03,.03)
        x,y = radius*math.cos(a),radius*math.sin(a)
        height = .126+.084*math.sqrt(1-(radius/.186)**2)
        height += .0036*math.sin(97*x/1.2)*math.cos(83*y/1.2)
        m = T((x,y,height-.0029)) @ R(a,4,"Z") @ R(radius*3.56,4,"Y") @ R(rng.random()*math.pi,4,"Z")
        P._ico(b,.006,scale=(1.79,.74,.96),matrix=m,mat=i%7==0)
    ornament(pc,"cranes.grain",b,"props_rice","props_jade_white",smooth=73)
    b = bmesh.new()
    # Crimp the paper, adding a contrasting folded edge to each wing.
    for k in range(5):
        a = -math.pi/2+.3+math.tau*k/5
        p = (.29*math.cos(a),.29*math.sin(a),.34+.07*math.sin(2*a+1.0))
        m = T(p) @ R(a+math.pi/2,4,"Z") @ R(-.3,4,"X") @ R(.12*math.sin(3*k),4,"Y")
        m = m @ T((0,0,-.03)) @ Matrix.Scale(.38,4)
        for side in (-1,1):
            for t in (1,-1):
                pts = [(.117,side*.02,.15),(-.10,side*.422,.36),(.041,side*.044,.164+t*.03)]
                verts = P._slab(b,pts,.004)
                P._xf(b,m,verts)
                P._set_mat(verts,(k+1)%3)
    ornament(pc,"cranes.fold",b,"props_paper_red","paper_aged","props_paper_gold",smooth=0)


def fruit(pc):
    b = bmesh.new()
    tilt = R(.3,4,"X")
    for j, (x,y,z,a,pitch) in enumerate((
            (.024,.003,.1,-.52,1.17),(-.032,-.04,.102,-2.73,.93),
            (.002,.06,.218,.61,1.091),(.014,.014,.233,.227,1.93),(-.026,.054,.214,2.45,1.24))):
        m = tilt @ T((x,y,z)) @ R(a+math.pi/2,4,"Z") @ R(pitch,4,"X")
        P._petal(b,.259,.102,.021,-.04,m,6,9)
        P._tube(b,[(0,.021*math.sin(math.pi*t/9)+.04*(t/9)**2,.259*t/9,1-.084*t) for t in range(10)],
                .0042,4,1,matrix=m,mat=1)
    P._tube(b,[(.06,.12,.236),(.02,.081,.219),(.0,.028,.228),(-.041,.004,.206)],
            .009,6,3,matrix=tilt,mat=2)
    ornament(pc,"peach.calyx",b,"props_peach_leaf","jade","wood",smooth=67)


def lotus(pc):
    b = bmesh.new()
    for k in range(18):
        a = math.tau*k/18
        m = R(a,4,"Z")
        P._tube(b,[(.035,0,.129),(.047,.004,.196),(.057,.007,.22+.018*math.sin(a*5))],
                .0021, 4, 2, matrix=m)
        P._sphere(b,.0056,(.057,.007,.22+.018*math.sin(a*5)),6,4,(1,1,1.42),matrix=m,mat=1)
        # Incised fern-like ribs of the pad.
        m = R(a+.036,4,"Z")
        P._tube(b,[(.062,0,.068),(.172,.014,.065),(.243,.011,.062),(.294,.019,.056,.21)],
                .002,4,3,matrix=m,mat=2)
    ornament(pc,"lotus.anthers",b,"gold","rune_gold","jade_glow",smooth=53)


def wheel(pc):
    b = bmesh.new()
    for k in range(12):
        a = math.tau*k/12
        m = R(-a,4,"Y")
        for side in (-1,1):
            P._tube(b,[(.326,.003*side,.0,1),(.383,.023*side,-.02,.888),(.414,.025*side,-.063,.649),
                       (.447,.024*side,-.077,.34),(.47,.022*side,-.101,.05)], .014, 6,3, matrix=m)
            P._tube(b,[(.344,.025*side,.01),(.392,.021*side,-.056),(.422,.014*side,-.096,.63),
                       (.439,.012*side,-.153,.062)], .0055, 4,3, matrix=m,mat=1)
    for k in range(8):
        a = math.tau*(k+.5)/8
        m = R(-a,4,"Y") @ T((.142,0,0)) @ R(math.pi/2,4,"Y")
        for dz in (-.036,.036):
            P._lathe(b,[(.012,-.011),(.02,-.005),(.021,.002),(.014,.007),(.012,.013)],
                     10,matrix=m @ T((0,0,dz)),mat=1)
    for side in (-1,1):
        P._torus(b,.224,.0052,64,5,matrix=T((0,side*.014,0)) @ P.ROT_XZ,mat=1)
        P._torus(b,.304,.0041,64,5,matrix=T((0,side*.014,0)) @ P.ROT_XZ,mat=1)
    ornament(pc,"wheel.edges",b,"props_flame","gilt",smooth=47)


def edict(pc):
    b = bmesh.new()
    for z in (-.359,-.311,-.152,-.127,-.09,.014,.38,.451):
        P._torus(b,.013,.0037,16,6,matrix=T((0,0,z)))
    for i in range(4):
        side = i%2*2-1
        P._tube(b,[(0,0,.433),(-.033,.005*side,.422),(-.025-i*.003,.013*side,.347),
                   (-.06,.008*side,.275-i*.012,.67),(-.089,.016*side,.249-i*.026,.16)],
                .012,5,5,mat=1)
    for edge in (.166,.833):
        pts = []
        for i in range(15):
            u = i/14
            y = .04*u*math.sin(math.tau*(u*1.3-.1))+.015*edge*u
            pts.append((.012+u*.55,y,.4-edge*(.43-.4*u),1.-.74*u))
        P._tube(b,pts,.004,5,1,mat=0)
    ornament(pc,"flag.ropes",b,"gilt","cloth_red",smooth=62)


def account(pc):
    b = bmesh.new()
    m = T((0,0,.2)) @ R(-.45,4,"X") @ P.ROT_XZ
    # The stamp is cut in reserve. A second frame continues on the reverse.
    for side in (1,-1):
        p = m @ T((0,0,side*.0059))
        for inset in (.006,.012):
            x,y = .31-inset,.22-inset
            P._ribbon(b,[(-x,-y),(x,-y),(x,y),(-x,y)],.0023,closed=True,matrix=p,mat=1)
    P._add_mesh(b,lettering("李",.042,2),m @ T((.22,-.154,.0074)),mat=2)
    m = m @ R(math.pi,4,"Y") @ T((0,0,.0058))
    for radius,width in ((.137,.0031),(.113,.0056),(.127,.0028)):
        pts = [(radius*math.cos(math.tau*i/64),radius*math.sin(math.tau*i/64)) for i in range(64)]
        P._ribbon(b,pts,width,closed=True,matrix=m,mat=0)
    P._add_mesh(b,lettering("宝",.156,2),m,mat=0)
    for side in (-1,1):
        for x in (0,.028,.056,.084):
            p = m @ T((side*(.181+x),0,0))
            P._ribbon(b,[(0,-.16),(0,.16)],.00183,closed=False,matrix=p,mat=1)
    ornament(pc,"brush.back",b,"lacquer_red","gilt","paper_aged",smooth=0)


details = {
    "bell": bell, "treasure_bowl": treasury, "bead_string": beads, "jade_disc": disc,
    "paper_cranes": meal, "immortal_peaches": fruit, "lotus_lamp": lotus, "fire_wheel": wheel,
    "command_flag": edict, "spirit_brush": account,
}


def emit(ob):
    m = ob.data
    basis = ob.matrix_basis
    normal = basis.to_3x3().inverted().transposed()
    m.calc_loop_triangles()
    records = {}
    vertices, faces = [], []
    for face in m.loop_triangles:
        kind = m.materials[face.material_index].name
        ids = []
        for corner in face.loops:
            index = m.loops[corner].vertex_index
            n = (normal @ m.corner_normals[corner].vector).normalized()
            key = (index, *(round(x * 2000) for x in n))
            if key not in records:
                records[key] = len(vertices)
                p = basis @ m.vertices[index].co
                vertices.append([*(round(float(x), 6) for x in p), *(round(float(x), 5) for x in n)])
            ids.append(records[key])
        faces.append([kind, *ids])
    return dict(label=ob.name, vertices=vertices, faces=faces)


def build():
    models = {}
    for name, kind in FORGE_RING:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
        P._ARTIFACT_BUILDERS[kind](col)
        if kind in details:
            details[kind](col)
        P._normalize_proto(col, ART_SIZE)
        parts = [emit(o) for o in col.all_objects if o.type == "MESH"]
        print(name, sum(len(p["vertices"]) for p in parts), sum(len(p["faces"]) for p in parts),
              " ".join(p["label"] for p in parts))
        models[name] = parts
    return models


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    target = Path(args[0])
    target.parent.mkdir(parents=True, exist_ok=True)
    U.FONT_KAITI, brush_font = args[1:]
    if not all(os.path.isfile(f) for f in (U.FONT_KAITI, brush_font)):
        raise ValueError("Supply local WenKai TC Bold and Ma Shan Zheng faces")
    U._resolve_material = material
    P._text_mesh = lettering
    models = build()
    print(sorted({face[0] for parts in models.values() for p in parts for face in p["faces"]}))
    target.write_text(json.dumps(models, separators=(",", ":")), encoding="utf8")
