"""Moon-Gazing Summit. Silk pendants under the outer eave, bronze cloud
scrolls on the tile seams and a lotus cup round the silver finial.

The workshop axes are radial, tangent and height above the marble terrace.
Both roof profiles are sections through the *packed* pavilion, including
the tile rolls. The original small lamps stay inboard at the column heads.
"""
from math import atan2, cos, pi, sin, tau

import bpy

from craft_gate import Carving


AXES = tuple(atan2(185, 165) - 5*pi/8 + i*pi/4 for i in range(8))
PENDANT = 9.03
PAINTS = {
    # Linear albedo, then emission. Only the silk and the tiny inset stones
    # have their own light. Gilt highlights follow the actual bake lights.
    "bronze": ((.31, .113, .033), 0),
    "brass": ((.73, .361, .092), 0),
    "leaf": ((.98, .678, .295), 0),
    "patina": ((.036, .135, .129), 0),
    "lacquer": ((.245, .024, .009), 0),
    "vermilion": ((.84, .054, .014), 0),
    "jade": ((.068, .63, .452), .125),
    "carmine": ((.99, .082, .011), .66),
    "apricot": ((1., .277, .047), 1.03),
    "honey": ((1., .565, .18), 1.52),
}


def light_positions():
    """World-space centres for the warm fill, just inside the ring of lamps."""
    r = PENDANT - .74
    return [(r*cos(a), 1500 + r*sin(a), 328.69) for a in AXES]


class Fitting(Carving):
    def sweep(self, mat, rings):
        """A solid with a paint per course. Shared vertices soften transitions
        in the baked silk. Separate metal pieces keep crisp contact shadows."""
        n, start = len(rings[0]), len(self.verts)
        u, v = cos(self.angle), sin(self.angle)
        for ring in rings:
            self.verts.extend((x*u-y*v, 1500+x*v+y*u, 320+z) for x, y, z in ring)
        end = len(self.verts) - n
        paints = [mat]*(len(rings)-1) if isinstance(mat, str) else mat
        assert len(paints) == len(rings)-1
        self.faces.extend([tuple(range(start, start+n)), tuple(reversed(range(end, end+n)))])
        self.paints.extend([paints[0], paints[-1]])
        for i, paint in enumerate(paints):
            offset = start + i*n
            for j in range(n):
                a, b = offset+j, offset+(j+1) % n
                self.faces.append((a, a+n, b+n, b))
                self.paints.append(paint)


def lantern(c):
    """Eight bowed silk panels. The domed cap carries a loose bail under a
    turned ceiling hook. The bell below carries a jade drop and knotted silk."""
    x = PENDANT
    c.turn(("brass", "bronze", "leaf", "lacquer", "brass", "bronze"), x, 0,
           [(9.787,.031), (9.84,.061), (9.876,.032), (9.931,.032),
            (9.98,.108), (10.025,.153), (10.24,.086)], 6)
    for side in (-1, 1):
        c.wire("brass", [(x,side*y,z,r) for y,z,r in
               ((0,9.82,.029),(.095,9.762,.025),(.115,9.658,.018),
                (.074,9.557,.019),(0,9.53,.024))], 5)
    # Scalloped octagonal canopy, with the corners swept up over each rib.
    angles = [(i+.5)*tau/8 for i in range(8)]
    cap = ((9.212,.31,0), (9.239,.493,.028), (9.294,.516,.061),
           (9.327,.374,.014), (9.45,.163,0), (9.511,.112,0), (9.56,.045,0))
    c.sweep(("bronze","leaf","brass","patina","brass","leaf"),
            [[(x+r*cos(a),r*sin(a),z+rise*(i % 2)) for i,a in enumerate(angles)]
             for z,r,rise in cap])
    shade = ((8.102,.231),(8.23,.372),(8.436,.468),(8.726,.492),
             (8.986,.462),(9.157,.387),(9.251,.263))
    c.sweep(("carmine","apricot","honey","honey","apricot","carmine"),
            [[(x+r*cos(a),r*sin(a),z) for a in angles] for z,r in shade])
    for a in angles:
        c.wire("bronze", [(x+r*cos(a),r*sin(a),z,.024) for z,r in shade], 4)

    # Gilt skirt and pendant. Separate trailing cords catch the light against
    # the dark beams. The long brush bends slightly clear of the shorter ones.
    c.turn(("bronze","brass","patina","leaf","bronze"), x, 0,
           [(7.956,.047),(8.039,.238),(8.081,.339),(8.122,.353),
            (8.167,.361),(8.211,.291)])
    c.turn(("brass","jade","jade","leaf"), x, 0,
           [(7.696,.036),(7.764,.096),(7.878,.135),(7.977,.066),(8.013,.072)], 6)
    c.turn(("vermilion","lacquer","leaf","vermilion","lacquer"), x, 0,
           [(7.427,.075),(7.512,.105),(7.544,.116),(7.584,.114),
            (7.687,.129),(7.776,.035)], 6)
    for side in (-1,1):
        c.wire("brass", [(x,side*y,z,r) for y,z,r in
               ((.29,8.153,.019),(.348,7.793,.013),(.33,7.592,.041),(.34,7.536,.02))], 4)
        c.wire("vermilion", [(x,side*.34,7.555,.026),(x+.018,side*.372,7.323,.069)], 5)
    for i in range(5):
        a = tau*i/5
        c.wire("vermilion" if i % 2 else "lacquer",
               [(x+d*cos(a), bend+d*sin(a), z, r) for z,d,bend,r in
                ((7.523,.043,0,.05),(7.253,.055,.015,.054),
                 (6.842+.081*sin(2*a),.107,.127,.066))], 4)


# Crest of the highest tile of each course (radius, height). Shoulder to drip.
UPPER = ((.59,18.91),(1.26,17.957),(1.93,17.108),(2.58,16.41),
         (3.18,15.822),(3.73,15.348),(4.64,14.684),(5.38,14.218),
         (5.99,13.899),(6.55,13.642))
LOWER = ((4.74,12.734),(4.87,12.438),(5.32,12.103),(5.82,11.776),
         (6.30,11.51),(6.76,11.269),(7.20,11.066),(7.60,10.916),
         (8.29,10.679),(8.89,10.512),(9.46,10.372))


def scroll(c, profile, size):
    """A patinated saddle bedded into the tiles. A thin, raised gilt roll
    curls over the openwork cloud at the end and comes back to a jade pearl."""
    r, z = profile[-1]

    def tail(p):
        return [(r+x*size,0,z+h*size,w*size) for x,h,w in p]

    bed = [(x,0,y-.016,.128*size) for x,y in profile]
    c.wire("patina", bed + tail([(.294,.132,.154),(.533,.395,.117),
                                  (.668,.744,.083),(.69,1.182,.012)]), 7)
    c.wire("brass", [(x,0,y+.092*size,.056*size) for x,y in profile]
           + tail([(.241,.218,.076),(.431,.418,.063),(.594,.768,.049),(.69,1.18,.008)]), 5)
    # The inner edge turns down into the hollow. The far lip flicks upwards.
    c.wire("bronze", tail([(-.84,.266,.057),(-.53,.252,.116),(-.247,.51,.156),
                            (.114,.6,.139),(.328,.803,.075),(.327,1.104,.013)]), 6)
    c.wire("leaf", tail([(-.75,.336,.024),(-.46,.398,.051),(-.23,.627,.058),
                         (.143,.71,.041),(.295,.946,.023)]), 5)
    c.turn("jade", r+.036*size, 0,
           [(z+h*size,w*size) for h,w in ((.225,.025),(.363,.113),(.497,.047))], 6)


def cup(c):
    """Lobed gilt cup following the shoulder of the original silver gourd."""
    for a in AXES:
        c.angle = a
        c.sweep(("bronze","brass","leaf"),
                [[(r+u*depth, v*width, z) for u,v in ((1,0),(0,1),(-1,0),(0,-1))]
                 for r,z,depth,width in ((.58,18.85,.105,.178),(.842,19.268,.126,.302),
                                         (.978,19.492,.093,.219),(1.079,19.973,.024,.019))])
    c.turn(("bronze","leaf","brass","bronze"), 0, 0,
           [(18.79,.573),(18.924,.704),(19.023,.771),(19.106,.816),(19.19,.734)], 24)
    c.turn(("brass","leaf","bronze"), 0, 0,
           [(19.727,.5),(19.795,.44),(19.844,.442),(19.891,.371)], 20)


def build():
    materials = {}
    for name, (rgb, glow) in PAINTS.items():
        mat = bpy.data.materials.new("Summit." + name)
        mat.diffuse_color = (*rgb,1)
        if glow:
            mat["glow"] = glow
        materials[name] = mat
    lamps, ridges = Fitting(), Fitting()
    for a in AXES:
        lamps.angle = ridges.angle = a
        lantern(lamps)
        scroll(ridges, UPPER, .838)
        scroll(ridges, LOWER, 1.)
    cup(ridges)
    return [lamps.mesh("Summit.SilkLanterns", materials),
            ridges.mesh("Summit.CloudRidges", materials)]
