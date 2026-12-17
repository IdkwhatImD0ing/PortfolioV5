"""Carved fittings for the five-bay mountain paifang.

Coordinates in the workshop are width, projection (toward the approach),
height above the gate paving. All parts are closed solids, including the
gilded inlays. No dependencies on an opened .blend or selection state.
"""

from math import cos, sin, tau

import bmesh
import bpy
from mathutils import Vector


PALETTE = {
    "vermilion": (.39, .046, .016),
    "oxblood": (.16, .019, .012),
    "jade": (.034, .19, .149),
    "malachite": (.079, .36, .271),
    "tile": (.016, .064, .067),
    "bronze": (.23, .088, .025),
    "gilt": (.81, .405, .086),
    "gold": (.96, .639, .213),
    "silk": (.97, .188, .035),
    "paper": (1., .47, .113),
}


class Carving:
    def __init__(self):
        self.verts, self.faces, self.paints = [], [], []

    def sweep(self, mat, rings):
        """Join matching polygonal sections and cap both ends."""
        start = len(self.verts)
        n = len(rings[0])
        for ring in rings:
            self.verts.extend((x, -12 - d, 40 + z) for x, d, z in ring)
        end = len(self.verts) - n
        self.faces.extend([tuple(range(start, start+n)), tuple(reversed(range(end, end+n)))])
        for i in range(start, end, n):
            for k in range(n):
                a, b = i+k, i+(k+1) % n
                self.faces.append((a, a+n, b+n, b))
        self.paints.extend([mat] * (2 + end - start))

    def panel(self, mat, points, d, thickness):
        self.sweep(mat, [[(x, y, z) for x, z in points] for y in (d-thickness/2, d+thickness/2)])

    def stock(self, mat, x, d, z, w, depth, h):
        self.panel(mat, [(x+a*w/2, z+b*h/2) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))], d, depth)

    def turn(self, mat, x, d, profile, n=8):
        self.sweep(mat, [[(x+r*cos(tau*i/n), d+r*sin(tau*i/n), z) for i in range(n)]
                         for z,r in profile])

    def wire(self, mat, path, n=5):
        """Tapered moulding through a list of (x, projection, height, radius)."""
        points = [Vector(p[:3]) for p in path]
        up = Vector((0,1,0))
        rings = []
        for i,p in enumerate(points):
            v = (points[min(i+1,len(path)-1)] - points[max(0,i-1)]).normalized()
            a = up.cross(v).normalized()
            up = v.cross(a)
            rings.append([p + path[i][3]*(a*cos(tau*j/n) + up*sin(tau*j/n)) for j in range(n)])
        self.sweep(mat, rings)

    def mesh(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        slots = list(dict.fromkeys(self.paints))
        for key in slots:
            mesh.materials.append(materials[key])
        mesh.polygons.foreach_set('material_index', [slots.index(k) for k in self.paints])
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def bracket(c, x, z, reach):
    """Interlocking cradle, transverse bow, two bearing blocks and cantilever."""
    def block(cx, d, h, r):
        c.panel("oxblood", [(cx+a*r,z+h+b*r) for a,b in
                ((-1,.68),(-1,.23),(-.65,0),(.65,0),(1,.23),(1,.68))], d, r*1.65)
        c.stock("gilt", cx, d, z+h+.55*r, 2.05*r, 1.69*r, .04)

    block(x, .7, -.22, .34)
    # Longitudinal members tie into the beam and step out to the underside of the tiles.
    c.sweep("jade", [[(x+a, d, z+h) for d,h in
            ((.39,-.13),(.92,-.13),(1.06,-.02),(reach-.36,.14),
             (reach-.26,.34),(.39,.37))] for a in (-.14,.14)])
    shape = ((-.76,.34),(-.76,.21),(-.59,.12),(-.51,-.005),(-.31,-.09),
             (.31,-.09),(.51,-.005),(.59,.12),(.76,.21),(.76,.34),
             (.45,.34),(.28,.17),(-.28,.17),(-.45,.34))
    for y, off, w, paint in ((1.05,0,.88,"vermilion"),(reach-.39,.18,1,"jade")):
        c.panel(paint, [(x+a*w,z+b+off) for a,b in shape], y, .29)
        line = ((-.74,.27),(-.53,.22),(-.36,.05),(0,.025),(.36,.05),(.53,.22),(.74,.27))
        c.wire("gold", [(x+a*w,y+.148,z+b+off,.029) for a,b in line], 4)
    for s in (-1,1):
        block(x+s*.58, reach-.38, .51, .141)
        c.stock("malachite",x+s*.55,reach-.35,z+.655,.19,.48,.126)
    c.stock("vermilion",x,reach-.61,z+.38,.31,1.43,.218)
    c.stock("gilt",x,reach+.09,z+.38,.332,.107,.24)
    c.stock("tile",x,reach+.15,z+.38,.218,.052,.169)
    c.turn("gold",x,reach+.186,[(z+.301,.016),(z+.383,.081),(z+.463,.016)],6)


def ridge(c, sign, x, z, size):
    """Chiwen finial with swept fins, curled tail and punched gold relief."""
    def stroke(mat, line, d, n=6):
        c.wire(mat, [(sign*(x+a*size),d*size,z+b*size,r*size) for a,b,r in line], n)

    contour = [(-1.24,.02),(-.77,.38),(-.47,.64),(-.21,.72),(.11,.62),
               (.48,.66),(.87,.98),(1.08,1.42),(1.10,1.03),(.96,.54),
               (.63,.16),(.19,-.14),(-.5,-.25)]
    c.panel("tile", [(sign*(x+a*size),z+b*size) for a,b in contour], 0, .51*size)
    stroke("jade", [(-1.42,.03,.018),(-.68,.16,.23),(-.26,.36,.38),(.23,.24,.34),
                    (.64,.38,.255),(.9,.72,.193),(1.07,1.12,.089),(1.08,1.45,.009)], .13, 8)
    stroke("gilt", [(-1.38,.06,.015),(-.7,.28,.083),(-.32,.52,.105),(.04,.47,.09),
                    (.32,.38,.063),(.65,.52,.066),(.93,.91,.055),(1.08,1.45,.009)], .395)
    stroke("gold", [(-1.01,-.055,.009),(-.31,.06,.047),(.14,-.05,.046),(.53,.12,.035),
                    (.83,.43,.011)], .351)
    stroke("bronze", [(-.46,.39,.121),(-.2,.86,.18),(.08,1.02,.15),(.49,1.13,.078),
                      (.78,1.65,.012)], .015)
    stroke("gilt", [(-.42,.44,.04),(-.17,.91,.06),(.28,1.1,.065),(.56,1.22,.042),
                    (.78,1.65,.008)], .15)
    stroke("gold", [(-.66,.45,.024),(-.95,.57,.061),(-1.34,.46,.012)], .25)
    stroke("gold", [(-.32,.17,.014),(-.32,.33,.137),(-.32,.47,.024)], .5, 8)
    # Scalloped tail feathers visible above the ridge line.
    for i in range(3):
        a = .06+i*.185
        stroke("malachite", [(a,.24,.081),(a+.18,.58,.112),(a+.2,.81+.13*i,.011)], .28)


def eave(c, sign, x, d, z, size):
    """Swept corner crest above the hip, with a bronze wind bell below it."""
    def stroke(mat, line, offset=0):
        c.wire(mat, [(sign*(x+a*size),d+a*size+offset,z+b*size,r*size) for a,b,r in line], 6)
    stroke("jade", [(-.8,-.89,.09),(-.36,-.47,.163),(0,0,.167),
                    (.19,.41,.116),(.27,.74,.066),(.29,1.04,.01)])
    stroke("gilt", [(-1,-.87,.025),(-.58,-.64,.066),(-.17,-.19,.071),
                    (.11,.23,.055),(.28,.86,.016)], .156)
    stroke("gold", [(-.24,-.26,.024),(-.12,.09,.078),(-.22,.34,.049),(-.12,.65,.011)])
    px, py = sign*(x-.53*size), d-.53*size
    c.turn("bronze", px, py, [(z+t*size,r*size) for t,r in
           ((-.5,.036),(-1.4,.029),(-1.49,.144),(-1.78,.17),(-1.92,.275))])
    c.turn("gilt", px, py, [(z+t*size,r*size) for t,r in
           ((-1.84,.228),(-1.93,.29),(-1.997,.252),(-1.998,.053),(-2.21,.035))])
    c.panel("jade", [(px+a*size,z+b*size) for a,b in
            ((0,-2.1),(.146,-2.42),(0,-2.78),(-.146,-2.42))],py,.067)


def lantern(c, x, top, size):
    d = .79
    def spindle(mat, profile, n=10):
        c.turn(mat, x, d, [(top-h*size,r*size) for h,r in profile], n)

    c.stock("bronze", x, .53, top+.05, .148, .86, .16)
    spindle("bronze", [(0,.036),(.46,.028),(.58,.121),(.68,.207),(.78,.395)])
    spindle("gilt", [(.39,.02),(.47,.078),(.538,.028)])
    spindle("gold", [(.73,.32),(.793,.424),(.84,.389),(.87,.233)])
    shade = [(.827,.277),(.93,.43),(1.13,.524),(1.45,.524),(1.65,.43),(1.751,.277)]
    spindle("silk", shade[:3])
    spindle("paper", shade[2:4])
    spindle("silk", shade[3:])
    for i in range(10):
        a = i*tau/10
        c.wire("bronze", [(x+r*size*cos(a),d+r*size*sin(a),top-h*size,.021*size)
                          for h,r in shade],4)
    spindle("gilt", [(1.091,.525),(1.139,.541)])
    spindle("gilt", [(1.441,.541),(1.489,.525)])
    spindle("bronze", [(1.701,.36),(1.84,.31),(1.932,.097)])
    spindle("gold", [(1.717,.369),(1.789,.369)])
    spindle("jade", [(1.9,.063),(2.014,.136),(2.136,.041)],8)
    spindle("vermilion", [(2.09,.05),(2.218,.126),(2.27,.096),(2.86,.164)],8)
    spindle("gilt", [(2.205,.132),(2.3,.117)],8)
    for s in (-1,1):
        c.wire("oxblood", [(x+size*s*a,d,top-size*b,size*r) for a,b,r in
               ((.27,1.78,.022),(.29,2.18,.029),(.31,2.49,.069))],6)


def flowing(path):
    """Round the turns in fine filigree while preserving the tips and bead widths."""
    result = []
    for i, (p, q) in enumerate(zip(path, path[1:])):
        prev, nxt = path[max(0,i-1)], path[min(i+2,len(path)-1)]
        result.append(p)
        result.append(tuple((9*(b+c)-a-d)/16 for a,b,c,d in zip(prev,p,q,nxt)))
    result.append(path[-1])
    return result


def spandrel(c, s):
    """Recessed cloud scrolls around a carved ruyi head, under the main opening."""
    base = [(3.83,15.39),(6.18,15.39),(6.18,14.025),(6.02,14.055),
            (5.79,14.29),(5.65,14.49),(5.39,14.52),(5.24,14.62),
            (5.21,14.729),(5.03,14.796),(4.69,14.822),(4.5,14.911),
            (4.397,15.046),(4.061,15.123),(3.855,15.262)]
    c.panel("tile",[(s*x,z) for x,z in base], .327,.174)

    def line(mat, depth, path):
        c.wire(mat, [(s*x,depth,z,r) for x,z,r in flowing(path)],6)

    line("gilt",.413,[(3.83,15.341,.019),(4.076,15.175,.043),(4.38,15.127,.049),
                       (4.576,14.962,.042),(4.756,14.893,.037),(5.187,14.81,.044),
                       (5.4,14.602,.05),(5.69,14.551,.04),(5.878,14.30,.052),
                       (6.131,14.172,.017)])
    line("jade",.446,[(4.09,15.29,.019),(4.737,15.185,.087),(4.971,15.21,.141),
                      (5.391,15.012,.124),(5.716,15.156,.148),(6.078,15.117,.164)])
    line("malachite",.45,[(6.065,14.287,.016),(5.908,14.572,.123),(5.558,14.736,.162),
                          (5.376,14.78,.095),(5.092,14.964,.018)])
    line("gold",.557,[(6.095,14.477,.023),(5.786,14.841,.071),(5.465,14.922,.051),
                      (5.212,15.153,.056),(4.935,15.213,.053),(4.799,15.08,.04),
                      (4.914,15.017,.029),(5.039,15.068,.014)])
    line("gilt",.581,[(6.079,15.158,.021),(5.795,15.2,.043),(5.564,15.123,.051),
                      (5.596,15.029,.03),(5.72,15.048,.012)])
    c.turn("gilt",s*5.878,.599,[(14.766,.038),(14.944,.145),(15.131,.019)])
    c.turn("oxblood",s*5.878,.713,[(14.871,.029),(14.944,.077),(15.036,.009)])


def inlay(c, cx, z, d, size):
    """Gilt lotus and mirrored cloud tendrils on the lacquered lintel."""
    for side in (-1,1):
        def stroke(mat, path, depth):
            c.wire(mat, [(cx+side*a*size,d+depth*size,z+b*size,r*size) for a,b,r in flowing(path)],5)
        stroke("gilt",[(.11,-.11,.03),(.43,-.172,.058),(.77,-.13,.049),(1.1,.115,.044),
                       (1.33,.151,.041),(1.479,.063,.035),(1.447,-.048,.032),
                       (1.35,-.058,.014)],.022)
        stroke("gold",[(.694,-.093,.029),(.98,-.055,.046),(1.37,-.16,.036),
                       (1.734,-.102,.011)],.018)
        stroke("malachite",[(.168,-.041,.026),(.33,.116,.096),(.712,.181,.011)],.02)
        stroke("gold",[(.117,-.093,.04),(.464,.028,.044),(.814,.056,.011)],.076)
    c.turn("gold",cx,d+.05,[(z+h*size,r*size) for h,r in
           ((-.248,.021),(-.049,.182),(.061,.144),(.261,.022))],8)


def build():
    materials = {}
    for name,rgb in PALETTE.items():
        mat = bpy.data.materials.new("Gate." + name)
        mat.diffuse_color = (*rgb,1)
        if name in ("silk","paper"):
            mat["glow"] = 1.5 if name == "paper" else .96
        materials[name] = mat

    frame, crests, lighting = Carving(), Carving(), Carving()
    for i in range(-4,5):
        bracket(frame,i*1.66,19.645,2.03)
    for z,d in ((19.245,.573),(15.776,.531)):
        for x in (-3.99,0,3.99):
            inlay(frame,x,z,d,1.057)
    for sign in (-1,1):
        spandrel(frame,sign)
        # Lower roof centres are shifted outward to clear the adjacent column.
        for x,z in ((9.85,15.18),(14.04,12.55)):
            for offset in (-1.56,0,1.56):
                bracket(frame,sign*(x+offset),z,1.6)
        for x,z,scale in ((6.869,22.567,1.),(11.335,17.844,.738),(15.065,15.213,.686)):
            ridge(crests,sign,x,z,scale)
        # Inner chiwen look back along the same ridge. The inner eave corners
        # remain bare to keep the circular sun and moon plaques clear in flight.
        for x,z,scale in ((8.338,17.844,.738),(12.79,15.213,.686)):
            ridge(crests,-sign,-x,z,scale)
        for x,d,z,s in ((9.895,3.08,21.816,1.),(13.691,2.44,17.11,.82),(17.34,2.36,14.47,.79)):
            eave(crests,sign,x,d,z,s)
        for x,z,s in ((8.955,11.52,1.),(13.05,8.88,.83)):
            lantern(lighting,sign*x,z,s)
            inlay(frame,sign*x,z+.42,.532,.58)
            inlay(frame,sign*x,z+3.04,.573,.59)
    return [frame.mesh("Gate.Dougong",materials), crests.mesh("Gate.Chiwen",materials),
            lighting.mesh("Gate.Lanterns",materials)]
