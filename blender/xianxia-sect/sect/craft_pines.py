"""Gate approach. Mountain pines, trailing vines and fern banks for the vertex bake."""

from math import cos, sin, tau
from random import Random

import bpy
from mathutils import Vector


UP = Vector((0, 0, 1))

# Local planes on the packed gate surface. Each height is a barycentric terrain
# sample, with the slope measured one metre either side in the web X/Z grid.
# East, south, elevation, dh/east, dh/south, tree height, horizontal sweep.
# A zero height marks a pocket of undergrowth on the terrace rim.
BANKS = (
    (-38, 30, 38.89, 1.06, -.81, 15.4, .28),
    (-31, 38, 37.90, .94, -1.37, 8.7, .48),
    (35, 37, 38.52, -.74, -.99, 13.6, .33),
    (22, 46, 36.98, -.99, -2.28, 6.5, .54),
    (-18, 55, 23.27, 1.84, -.68, 12.7, .42),
    (17, 66, 17.90, -1.89, -.66, 13.4, .31),
    (-17, 78, 10.32, 1.70, -.66, 10.2, .54),
    (17, 86, 4.59, -1.89, -.65, 8.3, .45),
    (-34, 35, 38.48, .75, -.84, 0, 0),
    (-26, 41, 39.15, .49, -.94, 0, 0),
    (-23, 44, 36.61, 1.04, -2.17, 0, 0),
    (-17, 46, 38.16, .78, -1.79, 0, 0),
    (16, 48, 37.99, -.51, -1.77, 0, 0),
    (29, 42, 37.06, -1.48, -2.12, 0, 0),
    (34, 39, 36.41, -1.40, -2.07, 0, 0),
    (38, 35, 38.45, -1.51, -1.69, 0, 0),
)

# X = +/-14, sampled southwards from 50 m at 3 m spacing.
VERGES = (
    (-1, (33.48, 31.49, 29.51, 27.53, 25.54, 23.57, 21.60, 19.64,
          17.70, 15.73, 13.76, 11.78, 9.80, 7.83, 5.85, 3.87, 1.87)),
    (1, (34.75, 31.55, 29.57, 27.59, 25.61, 23.62, 21.64, 19.66,
         17.67, 15.68, 13.70, 11.71, 9.74, 7.76, 5.79, 3.81, 1.84)),
)

PALETTE = {
    'heartwood': (.051, .026, .019),
    'bark': (.102, .056, .036),
    'lichen': (.129, .094, .054),
    'old': (.017, .051, .034),
    'pine': (.032, .109, .062),
    'jade': (.053, .183, .087),
    'bud': (.133, .263, .096),
    'fern': (.085, .178, .045),
    'moss': (.177, .268, .070),
    'dry': (.35, .195, .068),
    'sage': (.175, .265, .136),
    'straw': (.448, .316, .142),
}


def radial(a):
    return Vector((cos(a), sin(a), 0))


class Grove:
    def __init__(self, seed):
        self.random = Random(seed)
        self.needles = Random(seed + 879)
        self.wood = Random(seed + 411)
        self.points = []
        self.faces = []
        self.colors = []

    def face(self, color, *indices):
        self.faces.append(indices)
        self.colors.append(color)

    def branch(self, path, radii, sides=4, shade='bark'):
        """Transport a fluted cross section along the bent centreline."""
        u = self.wood.uniform
        start = len(self.points)
        right = (path[1] - path[0]).orthogonal().normalized()
        ribs = [u(.84, 1.15) for _ in range(sides)]
        for i, (p, radius) in enumerate(zip(path, radii)):
            tangent = (path[min(i+1, len(path)-1)] - path[max(i-1, 0)]).normalized()
            across = tangent.cross(right).normalized()
            right = across.cross(tangent)
            for j in range(sides):
                a = tau * j / sides + .10 * i
                offset = (right * cos(a) + across * sin(a)) * radius
                self.points.append(p + offset * ribs[j] * u(.93, 1.07))
            if i:
                base = start + (i - 1) * sides
                for j in range(sides):
                    k = base + (j + 1) % sides
                    color = shade
                    if sides > 4 and u(0, 1) < .16:
                        color = 'heartwood' if ribs[j] < 1 else 'lichen'
                    self.face(color, base+j, k, k+sides, base+j+sides)
        self.face(shade, *reversed(range(start, start+sides)))
        self.face(shade, *range(len(self.points)-sides, len(self.points)))

    def bough(self, path, radii, sides, steps=2):
        """Round out old elbows, with thicker wood on the load-bearing side."""
        points, widths = [], []
        for i, (a,b) in enumerate(zip(path, path[1:])):
            tangent_a = .42*(b - path[max(0,i-1)])
            tangent_b = .42*(path[min(len(path)-1,i+2)] - a)
            for k in range(steps):
                t = k/steps
                center = a.lerp(b, t*t*(3-2*t)) + t*(1-t)*((1-t)*tangent_a - t*tangent_b)
                points.append(center)
                widths.append((1-t)*radii[i] + t*radii[i+1])
        self.branch([*points, path[-1]], [*widths, radii[-1]], sides)

    def plume(self, p, axis, radius, tint='jade', detailed=True):
        """A dense needle tuft, drooping at the rim and budding at the tips.
        Share the inner vertices of the broken fringes with the dark core.
        The fringe is thin and the web material shows both sides.
        """
        rng = self.needles
        u = rng.uniform
        lateral = UP.cross(axis)
        phase = u(0,tau)
        size = radius * u(.69, 1.08)
        depth = radius * u(.51, .90)
        n = 6 if detailed else 5
        start = len(self.points)
        self.points.extend((p - UP*depth*.51, p + UP*depth*.93 + axis*size*.11))
        for j in range(n):
            a = phase + tau*(j + u(-.18,.18))/n
            reach = axis*(radius*cos(a)) + lateral*(size*sin(a))
            dip = depth * u(-.33, .03)
            lower = p + reach*u(.81,1.16) + UP*dip
            crown = p + reach*u(.45,.89) + UP*(depth*u(.41,.89) + dip*.45)
            self.points.extend((lower,crown))
        for j in range(n):
            a = start + 2 + 2*j
            b = start + 2 + 2*((j+1)%n)
            under = rng.choice(('pine', 'old', 'old'))
            sun = rng.choice((tint, tint, 'jade', 'pine'))
            self.face(under, start, b, a)
            self.face('pine', a,b,b+1)
            self.face(sun, a,b+1,a+1)
            self.face(tint, start+1,a+1,b+1)

            # Unequal tassels curling away from the crown. Their tips
            # change height and rake around the contour of each tuft.
            p0,p1 = self.points[a], self.points[b]
            direction = ((p0+p1)*.5 - p).normalized()
            lower = p0.lerp(p1, u(.21,.78))
            base = self.points[a+1].lerp(self.points[b+1], u(.14,.86))
            tip = lower + direction*radius*u(.12,.46) + UP*depth*u(-.4,.36)
            k = len(self.points)
            self.points.append(tip)
            self.face(rng.choice(('pine',sun)), a,k,b)
            if detailed:
                outer = base + direction*radius*u(.21,.72) + UP*depth*u(-.18,.52)
                self.points.extend((outer, base.lerp(tip, .62) + UP*depth*u(.11,.33)))
                self.face(sun, a+1,k+2,k+1)
                self.face(tint, k+2,b+1,k+1)
                self.face('pine', a,k,k+2)
                self.face(sun, k,k+1,k+2)
                # Candle shoots break up large patches seen against the sky.
                if j % 2:
                    side = UP.cross(direction)
                    bud = base + UP*depth*u(.26,.69) + direction*radius*u(.14,.47)
                    self.points.extend((bud+side*radius*.09, bud-side*radius*.07))
                    self.face(sun, k+1,k+4,k+3)
                    self.face(tint, k+3,k+4,a+1)

    def whorl(self, p, axis, size, wind, crown=False):
        """Radial secondary shoots form a flattened cloud of overlapping tufts."""
        rng = self.needles
        u = rng.uniform
        side = UP.cross(axis)
        axis = (axis + wind*.42).normalized()
        tip = p + axis*.15*size + UP*u(.15,.49)*size
        self.plume(tip, axis, size*u(.67,.89), 'jade' if not crown else 'bud')
        count = 5 if crown else 4
        for i in range(count):
            a = (i+u(-.29,.29))*tau/count
            reach = (axis*cos(a) + side*sin(a) + wind*.28)
            heel = p + size*(reach*.52 + UP*u(-.16,.04))
            end = p + size*(reach*u(.76,1.14) + UP*u(.09,.65))
            self.branch([p,heel,end], [size*r for r in (.042,.023,.011)], 3)
            tint = rng.choice(('jade','jade','bud' if crown or end.z > tip.z else 'pine'))
            self.plume(end, reach.normalized(), size*u(.47,.83), tint)

    def pine(self, foot, slope, height, sweep):
        rng = self.random
        u = rng.uniform
        sign = 1 if foot.x > 0 else -1
        wind = Vector((sign, u(-.55,-.13), 0)).normalized()
        cross = UP.cross(wind)
        # Windward leader has shorter shoulders. Older exposed trees creep
        # out along the ledge before turning up toward the light.
        if sweep > .46:
            bends = (.33,.63,.75,.69,.75,.91,1.02,.91,.91,1.09)
        elif foot.x > 0:
            bends = (.21,.48,.57,.50,.61,.86,1.02,.95,.74,.66)
        else:
            bends = (.38,.57,.55,.34,.38,.61,.70,.66,.78,1.09)
        levels = (-.08,.04,.12,.23,.35,.45,.56,.65,.73,.81,.90,.97)
        spine = [foot + height * (UP*z + wind*x*sweep + cross*u(-.043,.043))
                 for x,z in zip((-.08,0,*bends),levels)]
        self.bough(spine, [height*r for r in
                   (.060,.054,.046,.041,.036,.031,.025,.020,.017,.014,.009,.004)], 12, 3)
        for i in range(7):
            axis = radial(i*tau/7 + u(-.23,.23))
            path = [spine[1]]
            for step in range(1,6):
                delta = (axis*step + UP.cross(axis)*u(-.51,.51))*height*.038
                rise = min(39.6-foot.z, slope.dot(delta))
                path.append(foot + delta + UP*(rise + (.44,.24,.15,.12,-.44)[step-1]))
            self.bough(path, [height*r for r in (.037,.025,.019,.014,.009,.003)], 6)
            fork = path[2].lerp(path[4],.7) + UP.cross(axis)*u(.5,1.0)
            self.bough([path[2],fork,fork-UP*1.8], [.14,.085,.016], 4)

        phase = u(0,tau)
        for i,base in enumerate(spine[3:]):
            angle = phase + i*2.40 + u(-.46,.46)
            axis = radial(angle)
            perp = UP.cross(axis)
            spread = (axis + wind*.34) * height * (.4-i*.018) * u(.87,1.23)
            girth = height*(.018-i*.00136)
            bend = perp * height * u(-.077,.077)
            # A low branch droops under the weight of snow, then forks
            # horizontally. The newest shoots at its tips turn upwards.
            knee = base + spread*.33 + bend*.46 + UP*height*u(-.024,.067)
            elbow = base + spread*.62 + bend + UP*height*u(-.045,.041)
            joint = base + spread*.85 + UP*height*u(-.009,.052)
            tip = base + spread + UP*height*u(.042,.116)
            self.bough([base,knee,elbow,joint,tip],
                       [girth*f for f in (1,.83,.52,.33,.16)], 6)
            size = height * u(.109,.151)
            self.whorl(tip, axis, size, wind, i>5)
            hand = rng.choice((-1,1))
            for j,stem in enumerate((knee,elbow,elbow,joint)):
                direction = radial(angle+hand*u(.52,1.66))
                hand *= -1
                delta = height*u(.08,.17)*direction
                fork = stem + delta*.63 + UP*height*u(-.015,.034)
                bud = stem + delta + UP*height*u(.032,.10) + wind*size*.31
                self.bough([stem,fork,bud], [girth*f for f in (.57,.34,.105)], 4)
                self.whorl(bud, direction, size*u(.61,.92), wind, i>6)
        self.whorl(spine[-1], wind, height*.13, wind, True)

    def fern(self, root, direction, length):
        """Curved rachis and paired pinnae, progressively shorter near the tip."""
        u = self.needles.uniform
        side = UP.cross(direction)
        rise = u(.53,1.06)
        curl = u(.29,.73)
        start = len(self.points)
        tint = self.needles.choice(('fern','jade','moss'))
        for j in range(8):
            t = j/7
            point = root + length*(direction*(.46*t+.51*t*t) + UP*(rise*sin(1.48*t)-curl*t*t))
            self.points.append(point)
        for i in range(7):
            k = start+i
            reach = length*(.22*sin((i+.5)*.45)**.66)
            for sign in (-1,1):
                tip = self.points[k].lerp(self.points[k+1], .75)
                self.points.append(tip + reach*(side*sign+direction*u(.26,.83)+UP*u(-.41,.09)))
                j = len(self.points)-1
                if sign > 0:
                    self.face(tint if i > 1 else 'pine', k,k+1,j)
                else:
                    self.face(tint, k,j,k+1)

    def grass(self, root, direction, height):
        rng = self.needles
        u = rng.uniform
        tint = rng.choice(('fern','fern','moss','sage','dry'))
        for j in range(19):
            axis = radial(u(0,tau))
            foot = root + axis*height*u(.0,.23)
            side = UP.cross(axis) * height*u(.022,.052)
            rise = height*u(.39,1.08)
            lean = height*(axis*u(.19,.73) + direction*.33)
            knee = foot + UP*rise*.64 + lean*.29
            tip = foot + UP*rise*u(.68,1.24) + lean
            k = len(self.points)
            self.points.extend((foot-side,foot+side,knee+side*.72,knee-side*.72,tip))
            self.face('fern' if tint!='dry' else 'dry',k,k+3,k+2,k+1)
            self.face('straw' if tint=='dry' else tint,k+3,k+4,k+2)

    def trail(self, foot, down, along, scale, slope):
        """Alternating sprays of hanging leaves follow a crooked stem."""
        rng = self.needles
        u = rng.uniform
        path = [foot - UP*.26]
        count = rng.randint(6,12)
        for j in range(count):
            drift = down*u(.16,.31) + along*u(-.18,.18)
            p = path[-1] + scale*(drift + UP*(slope.dot(drift) + (.65 if j==0 else .035)))
            path.append(p)
            reach = scale*(.71-.38*j/count)
            for s in (-1,1):
                axis = (along*s + down*u(.19,1.1)).normalized()
                side = UP.cross(axis) * reach*u(.18,.39)
                mid = p + reach*(axis*u(.24,.66)-UP*u(.14,.52))
                tip = mid + reach*(axis*.26-UP*u(.25,.71))
                k = len(self.points)
                self.points.extend((p,mid-side,mid+down*reach*.21,mid+side,tip))
                tint = rng.choice(('pine','fern','moss'))
                self.face(tint, k,k+1,k+2)
                self.face(tint, k,k+2,k+3)
                self.face('jade', k+1,k+4,k+2)
                self.face(tint, k+2,k+4,k+3)
        self.branch(path, [.051*scale*(.91**j) for j in range(len(path))], 3, 'old')

    def bank(self, foot, slope, scale, curtain):
        u = self.random.uniform
        down = -slope.normalized()
        along = UP.cross(down)
        for i in range(3):
            base = foot + along*scale*(i-1+u(-.52,.52))
            delta = down*u(-.49,1.18)
            base += delta + UP*(slope.dot(delta)-.14)
            size = scale*u(.64,1.28)
            for j in range(3):
                axis = (down + along*(j-1)).normalized()
                p = base + size*(UP*u(.29,.61) + axis*u(.16,.51))
                self.plume(p, axis, size*u(.49,.89), 'fern', False)
            for j in range(6):
                axis = (down + along*u(-2.46,2.46)).normalized()
                self.fern(base,axis,size*u(.88,1.61))
            self.grass(base, down, size*u(.91,1.53))
        if curtain:
            for _ in range(3):
                self.trail(foot+along*u(-1.81,1.81), down, along, scale, slope)

    def mesh(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        for mat in materials.values():
            mesh.materials.append(mat)
        slots = {k: i for i, k in enumerate(materials)}
        mesh.polygons.foreach_set('material_index', [slots[c] for c in self.colors])
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def build():
    materials = {}
    for color, rgb in PALETTE.items():
        material = bpy.data.materials.new('pine.' + color)
        material.diffuse_color = (*rgb, 1)
        materials[color] = material
    trees, banks = Grove(8817), Grove(5517)
    for east, south, z, dx, ds, h, tilt in BANKS:
        foot, slope = Vector((east, -south, z)), Vector((dx, -ds, 0))
        if h:
            trees.pine(foot, slope, h, tilt)
        banks.bank(foot, slope, banks.random.uniform(.9, 1.6), True)
    for sign, rows in VERGES:
        for i, z in enumerate(rows):
            if banks.random.random() < .13:
                continue
            slope = Vector((-sign*1.4, .66, 0))
            foot = Vector((14*sign, -50-i*3, z))
            delta = Vector((sign*banks.random.uniform(-.33,1.18), banks.random.uniform(-.83,.83), 0))
            foot += delta + UP*slope.dot(delta)
            banks.bank(foot, slope, banks.random.uniform(.85,1.44), i % 3 == 0)
    return [trees.mesh('gate.pines', materials), banks.mesh('gate.undergrowth', materials)]
