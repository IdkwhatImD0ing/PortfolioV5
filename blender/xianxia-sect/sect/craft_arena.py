"""Ornament fitted over the original arena sword, in metres from the guard.

The iron is the structural core. The two bronze quillons, blade shoes, cord
and pommel caps are separate solids. Local +D faces the arriving camera.
"""

from math import cos, radians, sin, tau

import bpy
from mathutils import Matrix, Vector

if __package__:
    from .craft_gate import Carving
else:
    from craft_gate import Carving


# Area yaw from the forge approach, then the guard pivot and tilt from
# areas/arena.py. Verified against the 10.4 m guard in arena.ref.
PLACEMENT = (Matrix.Translation((-35, 485, 120))
             @ Matrix.Rotation(radians(45), 4, 'Z')
             @ Matrix.Translation((0, 40, 24))
             @ Matrix.Rotation(radians(-6), 4, 'X')
             @ Matrix.Rotation(radians(3), 4, 'Y'))

PALETTE = {
    'iron': (.031, .035, .046),
    'blued': (.023, .058, .063),
    'bronze': (.167, .075, .033),
    'aged': (.326, .159, .047),
    'brass': (.68, .36, .098),
    'gilt': (.96, .661, .265),
    'jade': (.022, .172, .128),
    'celadon': (.078, .432, .319),
    'light': (.29, .92, .68),
    'cord': (.136, .023, .014),
    'leather': (.072, .033, .024),
}


class Fittings(Carving):
    def sweep(self, mat, rings):
        """Use the same carving tools as the gate, with a sword-local datum."""
        first = len(self.verts)
        n = len(rings[0])
        for ring in rings:
            self.verts.extend(PLACEMENT @ Vector((x, -d, z)) for x, d, z in ring)
        last = len(self.verts) - n
        self.faces.extend((tuple(range(first, first+n)), tuple(reversed(range(last, last+n)))))
        for j in range(first, last, n):
            for k in range(n):
                a, b = j+k, j+(k+1) % n
                self.faces.append((a, a+n, b+n, b))
        self.paints.extend([mat] * (last-first+2))

    def cabochon(self, mat, x, z, side, profile, n=16):
        """Stone or setting turned about the normal to the front face."""
        self.sweep(mat, [[(x+r*cos(tau*j/n), side*d, z+r*sin(tau*j/n))
                          for j in range(n)] for d, r in profile])


def guard_depth(x):
    # HS_GUARD_D on the iron block. The wing continues its taper.
    return 1.30 - .50 * abs(x) / 5.2


def wing(c, hand):
    """Swept cloud scroll with a split fin and a downward-facing hook."""
    shape = [(1.04, 3.07), (2.35, 3.44), (4.11, 3.45), (5.31, 3.72),
             (6.37, 4.29), (7.08, 5.25), (6.98, 4.13), (6.72, 3.27),
             (6.21, 2.46), (5.11, 1.51), (4.31, .34), (2.62, .08), (1.66, .82)]
    heel = [(2.44, .04), (3.89, -.32), (5.02, -.27), (5.91, .26),
            (6.39, 1.12), (6.46, 1.87), (5.75, 1.31), (4.95, 1.26), (2.57, 1.88)]
    for edge in (shape, heel):
        c.sweep('bronze', [[(hand*x, face*guard_depth(x), z) for x,z in edge] for face in (-1, 1)])

    for face in (-1, 1):
        def line(color, stroke, offset, sides=6):
            c.wire(color, [(hand*x, face*(guard_depth(x)+offset), z, r)
                           for x,z,r in stroke], sides)

        def relief(color, outline, depth, base=-.12):
            c.sweep(color, [[(hand*x, face*(guard_depth(x)+d), z) for x,z in outline]
                            for d in (base, depth)])

        relief('blued', [(.82, .41), (1.61, 2.98), (4.09, 3.14), (5.32, 3.34),
                         (6.66, 4.29), (6.21, 3.09), (4.89, 1.05), (3.92, .32),
                         (2.31, -.02)], .075)
        # The stepped brass lip catches the sun on both flanks.
        line('brass', [(.8, 2.88, .19), (2.35, 3.38, .18), (4.15, 3.37, .16),
                       (5.34, 3.62, .15), (6.34, 4.16, .12), (7.08, 5.25, .027)], .046)
        line('gilt', [(1.37, 2.84, .062), (2.47, 3.10, .075), (4.07, 3.13, .065),
                      (5.46, 3.36, .06), (6.43, 4.07, .016)], .136)
        line('aged', [(7.08, 5.25, .019), (6.97, 4.17, .092), (6.66, 3.32, .13),
                      (6.13, 2.5, .18), (5.1, 1.46, .23), (4.13, .44, .07)], .033)
        line('brass', [(1.13, -.45, .074), (3.1, -.085, .126), (4.64, -.12, .153),
                       (5.39, .04, .17), (5.98, .55, .14), (6.46, 1.87, .022)], .075)
        # The eye of each curling cloud holds a green rivet. Scales emerge
        # beneath its tail and overlap on a diagonal toward the hilt.
        line('brass', [(1.05, -.06, .04), (2.42, .49, .205), (3.09, 1.31, .163),
                       (3.38, 2.08, .139), (3.84, 2.52, .128), (4.49, 2.53, .134),
                       (4.91, 2.17, .133), (4.96, 1.66, .118), (4.62, 1.27, .09),
                       (4.23, 1.36, .041)], .193, 8)
        line('jade', [(2.61, .16, .04), (3.48, .41, .21), (4.56, .63, .214),
                      (5.24, 1.42, .147), (5.54, 2.42, .13), (6.21, 3.48, .033)], .124)
        line('gilt', [(3.57, .57, .0324), (4.41, .84, .08), (5.06, 1.41, .071),
                      (5.46, 2.52, .069), (5.87, 2.94, .014)], .238)
        line('brass', [(4.2, 2.56, .064), (4.9, 2.64, .096), (5.62, 2.99, .034)], .22)
        for i in range(3):
            x = 1.33 + i*.36
            z = .25 + i*.52
            relief('jade', [(x, z), (x+.04, z+1.09), (x+.72, z+1.4),
                            (x+.58, z+.63)], .183+i*.024, .05)
            line('aged', [(x, z, .025), (x+.58, z+.63, .069), (x+.72, z+1.4, .045)],
                 .217+i*.024)
        c.cabochon('aged', hand*4.27, 1.88, face, [(.99, .38), (1.26, .39), (1.31, .31)], 10)
        c.cabochon('celadon', hand*4.27, 1.88, face, [(1.25, .27), (1.42, .19), (1.46, .07)], 8)


def throat(c, face):
    """Two chased shoes framing the original molten seams. The inner channel
    stays open over the full length of the blade below z=-2.35."""
    def depth(x, z):
        return .948 - max(0, x-1.04)*.34 + .0024*z

    for hand in (-1, 1):
        def line(mat, stroke, offset):
            c.wire(mat, [(hand*x, face*(depth(x,z)+offset), z, r) for x,z,r in stroke])

        def plate(mat, outline, d):
            c.sweep(mat, [[(hand*x, face*(depth(x,z)+offset), z) for x,z in outline]
                          for offset in (-.16, d)])

        plate('bronze', [(.41, -.34), (.44, -1.98), (1.04, -3.12), (1.8, -3.73),
                         (2.12, -4.97), (2.67, -2.34), (3.01, -.12), (1.05, .21)], .161)
        plate('blued', [(.66, -.81), (.75, -1.91), (1.05, -2.54), (1.96, -3.47),
                        (2.12, -4.31), (2.68, -.89), (1.05, -.29)], .225)
        line('brass', [(.41, -1.03, .093), (.44, -1.99, .109), (1.04, -3.12, .105),
                       (1.8, -3.73, .086), (2.12, -4.97, .023)], .188)
        line('aged', [(3.02, -.09, .145), (2.66, -2.33, .117), (2.12, -4.97, .022)], .189)
        line('jade', [(2.28, -.24, .18), (1.51, -1.42, .147), (1.5, -2.08, .234),
                      (2.07, -3.49, .047)], .235)
        line('brass', [(2.66, -.33, .077), (1.85, -1.39, .06), (1.83, -2.05, .085),
                       (2.12, -2.85, .026)], .27)
        # Hairline channels taper into the unadorned iron.
        line('aged', [(.6, -2.14, .083), (.66, -3.55, .083), (1.24, -4.37, .069),
                      (1.34, -7.23, .051), (1.3, -11.93, .025)], .01)
        line('bronze', [(2.14, -4.3, .076), (1.76, -5.5, .07), (1.71, -11.2, .064),
                        (1.58, -14.2, .038), (1.29, -15.94, .014)], .004)
        line('aged', [(.67, -3.32, .028), (.66, -4.24, .151), (.67, -5.07, .014)], .04)


def setting(c, face):
    """Stamped sun rays surround a cut-jade boss and its twisted gold bezel."""
    c.panel('bronze', [(0, -2.35), (-1.69, -.38), (-2.08, 1.36), (-1.38, 3.2),
                       (0, 3.75), (1.38, 3.2), (2.08, 1.36), (1.69, -.38)], face*1.17, .78)
    c.cabochon('aged', 0, 1.31, face, [(1.44, 1.81), (1.65, 1.93), (1.76, 1.7)], 16)
    c.cabochon('iron', 0, 1.31, face, [(1.71, 1.69), (1.82, 1.66)], 16)
    for hand in (-1, 1):
        c.wire('brass', [(hand*x, face*1.61, z, r) for x,z,r in
                ((.025, -2.31, .042), (1.58, -.4, .128), (2, 1.39, .105),
                 (1.32, 3.14, .08), (0, 3.71, .049))], 6)
    for i in range(16):
        a = tau*i/16
        points = [(r*sin(a+t), 1.31+r*cos(a+t)) for r,t in
                  ((.69, -.16), (1.01, -.156), (1.64 if i%2 == 0 else 1.29, 0),
                   (1.01, .156), (.69, .16))]
        c.panel('gilt' if i%2 == 0 else 'aged', points, face*1.838, .153)
    c.cabochon('brass', 0, 1.31, face, [(1.80, .98), (1.966, 1.012), (2.071, .91)])
    c.cabochon('jade', 0, 1.31, face, [(2.033, .822), (2.14, .771), (2.31, .452)], 12)
    c.cabochon('celadon', 0, 1.31, face, [(2.30, .49), (2.38, .36)], 12)
    c.cabochon('light', 0, 1.31, face, [(2.353, .314), (2.413, .23)], 8)
    c.cabochon('jade', 0, -.93, face, [(1.5, .364), (1.79, .24)], 8)


def binding(c):
    """Cross-laced leather strips. The outer fold lifts above the underpass
    on alternating crossings. The original black cord shows in the lozenges."""
    for z, sign in ((3.2, 1), (11, -1)):
        for mat, profile in (
            ('aged', ((-.08, 1.45), (.12, 1.53), (.23, 1.43), (.81, 1.31), (.98, 1.19))),
            ('brass', ((.06, 1.51), (.13, 1.56), (.21, 1.48))),
            ('jade', ((.29, 1.43), (.53, 1.409), (.64, 1.36))),
            ('gilt', ((.65, 1.36), (.73, 1.39), (.79, 1.34))),
        ):
            c.turn(mat, 0, 0, [(z+sign*h, r) for h,r in profile], 20)
    for hand in (-1, 1):
        for j in range(4):
            rings = []
            for k in range(49):
                theta = tau*(j/4 + hand*k/48)
                z = 3.92 + k*6.36/48
                r = 1.149 + hand*.055*cos(tau*k/12)
                section = [(-.161, -.07), (-.163, .029), (-.121, .079),
                           (.121, .079), (.163, .029), (.161, -.07)]
                rings.append([((r+dr)*cos(theta), (r+dr)*sin(theta), z+dz) for dz,dr in section])
            c.sweep('cord' if hand > 0 else 'leather', rings)
    for face in (-1, 1):
        c.cabochon('aged', 0, 12.25, face, [(.23, 1.094), (.36, 1.182), (.49, 1.047)], 20)
        c.cabochon('brass', 0, 12.25, face, [(.46, 1.051), (.526, .98)], 20)
        c.cabochon('blued', 0, 12.25, face, [(.49, .89), (.55, .872)], 20)
        for i in range(8):
            a = tau*i/8
            c.panel('aged', [(r*cos(a+t), 12.25+r*sin(a+t)) for r,t in
                    ((.27, -.32), (.82, -.13), (.72, .23), (.44, .33))], face*.564, .065)
        c.cabochon('jade', 0, 12.25, face, [(.521, .47), (.646, .325)], 10)
        c.cabochon('celadon', 0, 12.25, face, [(.637, .34), (.693, .213)], 10)


def build():
    materials = {}
    for name,rgb in PALETTE.items():
        mat = bpy.data.materials.new('Arena.' + name)
        mat.diffuse_color = (*rgb, 1)
        if name == 'light':
            mat['glow'] = .73
        materials[name] = mat
    guard, blade, grip = Fittings(), Fittings(), Fittings()
    for side in (-1, 1):
        wing(guard, side)
        setting(guard, side)
        throat(blade, side)
    binding(grip)
    return [guard.mesh('arena.guard', materials), blade.mesh('arena.collar', materials),
            grip.mesh('arena.binding', materials)]
