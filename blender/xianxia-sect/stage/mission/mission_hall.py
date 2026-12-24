"""The great hall 任务殿 on its terrace, seven bays by four under two eaves. box.sh run mission/mission_hall.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mission_kit import *

from carving import plaque
from ground import steps, wall, flag
from hall import Hall, platform
from kit import box, fbm, join, lathe, smooth, stone, sweep, tube, Part, quads
from props import silk_lantern

C = 'hall'
TERR = 3.0          # the terrace's height
X0, Y0, Y1 = 24.5, 8.6, 43.0
MID = 27.6          # middle of the hall
FL = 1.4            # its own platform
g = np.random.default_rng(5)

M = O @ T(0, MID, TERR + FL)
h = Hall('hall', C, M, bays=(3.4, 5.6, 5.8, 6.2, 5.8, 5.6, 3.4), depth=(3.4, 5.5, 5.5, 3.4), column=5.8, eaves=2, k=1.2, seed=4, ruin=0.8,
         band=0.95, big=1.15, small=0.54, orn=1.75, beasts=6, glow=0.70, grass=120)
h.build()
print('hall', {k: v for k, v in h.info.items() if not isinstance(v, (list, np.ndarray))})
# The name board under the upper eave.
b = kit.to_mesh(plaque(5.6, 2.0, '任务殿', 3), 'hall.plaque', 50)
put(b, 'hall.plaque', C, M @ h.info['plaque'] @ T(0, 0, 0.15))
# The sun held by the moon, on a lotus, in the middle of the great ridge.
from carving import finial
put(finial(), 'hall.finial', C, M @ T(0, 0, h.info['ridge_z'] + 1.30 * 1.55 - 0.14) @ R('Y', 1.2) @ S(1.55))
px, py = h.xs[-1] + 2.1, h.ys[-1] + 2.1
base = platform(px, py, FL, 3)
put(base, 'hall.base', C, M, lit=True)


def floor(x0, x1, y0, y1, z, hole=None, seed=0, long_=(1.0, 2.0), deep=(0.9, 1.3), mat='paving', coarse=False):
    """Slabs in rows; hole(x, y): no stone there."""
    r = np.random.default_rng(seed)
    out = []
    y = y0
    while y < y1 - 0.01:
        d = r.uniform(*deep)
        y2 = y1 if y + d > y1 - deep[0] * 0.6 else y + d
        x = x0 - r.uniform(0, long_[0])
        while x < x1 - 0.01:
            w = r.uniform(*long_)
            a, b_ = max(x, x0), min(x + w, x1)
            x += w
            if b_ - a < 0.15 or (hole and hole((a + b_) / 2, (y + y2) / 2)):
                continue
            j = 0.008
            p = flag([(a + j, y + j), (b_ - j, y + j), (b_ - j, y2 - j), (a + j, y2 - j)], z + r.normal(0, 0.005), r.normal(0, 0.003), r.normal(0, 0.003), r, None, plain=coarse or (y > 12), skirt=0 if coarse or y > 12 else 0.05, mat=mat)
            p.dye(np.clip(r.normal(0.98, 0.12), 0.65, 1.3) * (1 + np.array([0.04, 0, -0.05]) * r.normal(0, 1)))
            p.grow(np.clip(0.3 * fbm(p.v * 0.3, 3, 9), 0, 1))
            out.append(p)
        y = y2
    return join(out)


# Floor of the hall's platform, only the strip outside the walls can be seen.
q = floor(-px + 0.35, px - 0.35, -py + 0.35, py - 0.35, 0.0, lambda x, y: abs(x) < h.xs[-1] - 0.4 and -h.ys[-1] + 3.0 < y < h.ys[-1] - 0.4, 3)
put(q, 'hall.floor', C, M, lit=True, angle=32)
edge = [stone((2.0, 0.5, 0.24), 20 + k, 0.6, 0.012, 0.06, mat='step') for k in range(2)]
em = [kit.to_mesh(e, f'hall.kerb{k}') for k, e in enumerate(edge)]
for deg, a, d in ((0, px, py), (90, py, px), (180, px, py), (270, py, px)):
    n = int(round(2 * a / 2.0))
    for i in range(n):
        put(em[i % 2], 'hall.kerb', C, M @ R('Z', deg) @ T(-a + (i + 0.5) * 2 * a / n, -d + 0.22, -0.10) @ S(2 * a / n / 2.02, 1, 1))
# Steps up to it: a wide flight between sloping stones.
FRONT = MID - py
put(steps(-6.0, 6.0, FRONT - 3.1, FRONT + 0.05, TERR, TERR + FL, 9, 7, hollow=0.03), 'hall.steps', C, O, lit=True, angle=28)
for s in (-1, 1):
    for k in range(2):
        put(em[k], 'hall.kerb', C, O @ T(s * 6.3, FRONT - 3.1 + (k + 0.5) * 1.6, TERR + 0.10 + (k + 0.5) * 0.7) @ R('X', 24.3) @ R('Z', 90) @ S(0.86, 1.1, 1.2))

# ------------------------------------------------------------ the terrace
for deg, L, off, name in ((0, 2 * X0, Y0, 'front'), (90, Y1 - Y0, X0, 'side'), (270, Y1 - Y0, X0, 'side')):
    H = TERR + 0.5
    if deg == 0:
        for s in (-1, 1):
            L_ = X0 - 7.4
            w = wall(L_, H, 5 + s, course=(0.5, 0.7), length=(1.0, 2.2), batter=0.05, bulge=0.05)
            put(w, 'terr.front', C, O @ T(-X0 if s < 0 else 7.4, Y0 - H * 0.05, TERR - H - 0.2))
    else:
        w = wall(L, H, 11, course=(0.6, 0.8), length=(1.6, 2.8), batter=0.05, bulge=0.05, cell=1.2)
        put(w, 'terr.side', C, O @ (T(X0 + H * 0.05, Y0, TERR - H - 0.2) @ R('Z', 90) if deg == 90 else T(-X0 - H * 0.05, Y1, TERR - H - 0.2) @ R('Z', 270)))
top = floor(-X0 + 0.4, X0 - 0.4, Y0 + 0.4, Y1, TERR, lambda x, y: abs(x) < px - 0.5 and MID - py + 0.6 < y < MID + py - 0.5, 13, (1.2, 2.4), (1.0, 1.5))
put(top, 'terr.floor', C, O, lit=True, angle=32)
bed = Part([(-X0, Y0, TERR - 0.06), (X0, Y0, TERR - 0.06), (X0, Y1, TERR - 0.06), (-X0, Y1, TERR - 0.06)], [[0, 1, 2, 3]], None, 'soil')
put(bed, 'terr.bed', C, O)
rails(C, (-X0 + 0.35, Y0 + 0.35), (-7.5, Y0 + 0.35), TERR, seed=1, ruin=0.06)
rails(C, (7.5, Y0 + 0.35), (X0 - 0.35, Y0 + 0.35), TERR, seed=2, ruin=0.10)
for s in (-1, 1):
    rails(C, (s * (X0 - 0.35), Y0 + 0.35), (s * (X0 - 0.35), Y1 - 0.4), TERR, gaps=((8.2, 11.0),), seed=5 + s, ruin=0.12)
rails(C, (-X0 + 0.35, Y1 - 0.4), (X0 - 0.35, Y1 - 0.4), TERR, seed=9, ruin=0.12)
# The great flight, with a carved way up its middle.
n, run = 19, 6.7
from carving import spirit_slab
for s in (-1, 1):
    a, b_ = sorted((s * 1.75, s * 6.9))
    put(steps(a, b_, Y0 - run, Y0 + 0.05, 0.0, TERR, n, 40 + s, hollow=0.035), 'terr.steps', C, O, lit=True, angle=28)
ang = math.degrees(math.atan(TERR / run))
L = math.hypot(TERR, run)
way = kit.to_mesh(spirit_slab(3.1, L - 0.1, 'rise', 5, 8000), 'terr.way')
put(way, 'terr.way', C, O @ T(0, Y0 - run / 2, TERR / 2 + 0.16) @ R('X', ang), lit=True)
bed = Part([(-7.4, Y0 - run, -0.3), (7.4, Y0 - run, -0.3), (7.4, Y0 + 0.1, TERR - 0.3), (-7.4, Y0 + 0.1, TERR - 0.3)], [[0, 1, 2, 3]], None, 'soil')
put(bed, 'terr.stairbed', C, O)
cap = [kit.to_mesh(stone((0.55, 2.42, 0.75), 130 + k, 0.55, 0.014, 0.08, freq=1.6, mat='carved').grow(lambda v: 0.25 + 0.5 * fbm(v * 0.9 + k, 3, 7)), f'terr.cap{k}') for k in range(2)]
from props import rail_panel, rail_post
slope = TERR / run


def leaning():
    p = rail_panel(1.98, 1.08, 3, 0)
    p.v[:, 2] += p.v[:, 0] * slope
    p.n = None
    return p


lp = shared('terr.panel', leaning)
for s in (-1, 1):
    for k in range(3):
        put(cap[k % 2], 'terr.cap', C, O @ T(s * 7.18, Y0 - run + (k + 0.5) * run / 3, (k + 0.5) * TERR / 3 - 0.10) @ R('X', ang) @ S(1, L / 3 / 2.42, 1))
        put(lp, 'rail.panel', C, O @ T(s * 7.18, Y0 - run + (k + 0.5) * run / 3, (k + 0.5) * TERR / 3 + 0.32) @ R('Z', 90) @ S(run / 3 / 2.26, 1, 1))
    for k in range(3):
        put(shared(f'rail.post{k}', lambda: rail_post(k, 1.62, k % 2)), 'rail.post', C, O @ T(s * 7.18, Y0 - run + k * run / 3 + 0.1, k * TERR / 3 + 0.18))
# Lanterns under the lower eave, on both sides of the doors.
for i, (k, glow) in enumerate(((2, 0.62), (4, 0.38))):
    m = h.info['hooks'][k]
    me = kit.to_mesh(silk_lantern(1.25, 0.56, 60 + i, 0.45, glow, 0.45), f'hall.lantern{i}')
    put(me, me.name, C, M @ m @ R('X', g.normal(0, 1.5)) @ R('Z', g.uniform(0, 360)))
    lamp(m[0, 3], MID + m[1, 3], TERR + FL + m[2, 3] - 1.3, 1.5 * glow, 5.4, 0.5, 0.75 + 0.3 * glow)
save(C)
