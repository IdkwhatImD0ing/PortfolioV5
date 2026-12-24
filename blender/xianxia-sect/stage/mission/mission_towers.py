"""Bell tower 鐘樓 on the right, drum tower on the left, the galleries beside the hall. box.sh run mission/mission_towers.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mission_kit import *

from carving import plaque
from ground import steps, wall
from hall import Hall, platform
from kit import Part, box, extrude, fbm, join, lathe, many, noise, quads, smooth, stone, sweep, tube

C = 'towers'
g = np.random.default_rng(17)
H0 = 5.2           # top of the stone base
SP = (29.5, -1.5)


def base(seed):
    """A battered block of big stones with a barrel-vaulted passage through it, front to back. Foot at z = 0, top at H0."""
    P = []
    a, arch, spring = 5.15, 1.45, 1.75
    for deg in (0, 90, 180, 270):
        w = wall(2 * a, H0 - 0.35, seed + deg, course=(0.5, 0.68), length=(0.9, 1.9), batter=0.07, bulge=0.05, cell=0.7)
        if deg in (0, 180):  # the opening
            c = w.v[np.maximum(w.f, 0)].mean(1)
            x, z = c[:, 0] - a, c[:, 2]
            inside = (np.abs(x) < arch + 0.10) & (z < spring) | (np.hypot(x, z - spring) < arch + 0.12)
            w.f, w.uv, w.mat = w.f[~inside], w.uv[~inside], w.mat[~inside]
        P.append(w.move(-a, -a - 0.07 * (H0 - 0.35), 0).rot('Z', deg))
    # Voussoirs round the arch, front and back, and the vault itself.
    n = 13
    for deg in (0, 180):
        for k in range(n):
            t0, t1 = math.pi * k / n, math.pi * (k + 1) / n
            t = (t0 + t1) / 2
            b = stone((0.55, 0.60, 2 * (arch + 0.28) * math.sin(math.pi / 2 / n) * 0.98), seed + k, 0.5, 0.012, 0.05, mat='step')
            b.move(arch + 0.27, 0, 0).rot('Y', -math.degrees(t)).move(0, -a + 0.02 - 0.07 * spring, spring)
            P.append(b.rot('Z', deg))
        for s in (-1, 1):
            for k in range(3):
                P.append(stone((0.55, 0.62, spring / 3 - 0.01), seed + 20 + k, 0.5, 0.012, 0.05, mat='step').move(s * (arch + 0.27), -a + 0.05, (k + 0.5) * spring / 3).rot('Z', deg))
    t = np.linspace(0, math.pi, 13)
    pr = np.concatenate([[(arch, 0)], np.c_[np.cos(t) * arch, spring + np.sin(t) * arch], [(-arch, 0)]])
    V = np.stack([np.c_[pr[:, 0], np.full(len(pr), y), pr[:, 1]] for y in np.linspace(-a, a, 6)])
    v = Part(V.reshape(-1, 3), quads(np.arange(V.shape[0] * V.shape[1]).reshape(V.shape[:2])), None, 'ashlar')
    c = v.v[v.f].mean(1)
    nrm = kit.face_normals(v.v, v.f)
    if np.sum(nrm[:, 0] * c[:, 0]) > 0:
        v.flip()
    v.uv = v.v[v.f][..., 1:]
    v.m[:, 0] = 0.5
    P.append(v)
    p = join(P)
    p.grow(0.15 + 0.4 * fbm(p.v * 0.7, 3, seed) + 0.3 * smooth(1.0, 0, p.v[:, 2]))
    return p


def copings(name, z):
    me = [shared(f'tower.cope{k}', lambda: stone((1.72, 0.85, 0.36), 71 + k, 0.6, 0.015, 0.08, mat='step')) for k in range(2)]
    return me


def lintel():
    return None


bs = base(3)
floor_ = join(slabs(-4.75, 4.75, -4.75, 4.75, 0.0, lambda x, y: True, 3, (0.8, 1.6), (0.8, 1.2)))
for i, s in enumerate((1, -1)):
    M = O @ T(s * SP[0], SP[1], 0) @ R('Z', g.normal(0, 0.4))
    put(bs if i == 0 else bpy.data.meshes['tower.base'], 'tower.base', C, M @ (np.eye(4) if i == 0 else HALF), angle=36)
    F = M @ T(0, 0, H0)
    put(floor_ if i == 0 else bpy.data.meshes['tower.floor'], 'tower.floor', C, F)
    for deg in (0, 90, 180, 270):
        for k in range(6):
            put(copings('', 0)[k % 2], 'tower.cope', C, F @ R('Z', deg) @ T(-4.35 + k * 1.74, -4.78, -0.17) @ R('Z', 180 * (k % 2) + g.normal(0, 0.4)))
    # A timber rail round the open room.
    h = Hall('bell' if i == 0 else 'drum', C, F, bays=(7.4,), depth=(7.4,), column=4.3, radius=0.38, eaves=1, k=0.95, tiers=3, ov=1.55,
             walls=dict(front='open', back='open', left='open', right='open'), porch=False, upper=(0.27, 0.062), gable=2.7, lift=1.25, reach=4.4,
             big=0.86, small=0.42, orn=1.3, beasts=4, tile=1.08, seed=11 + i * 6, ruin=0.6, grass=26, sag=0.08)
    h.build()
    print('tower', {k: v for k, v in h.info.items() if k.endswith('_z')})
    X = h.xs[-1]
    if i == 0:
        P = []
        for deg in (0, 90, 180, 270):
            for a, b in ((-X, 0), (0, X)):
                m, w = (a + b) / 2, b - a - 0.30
                q = [box((w, 0.10, 0.10), 0.012, grain=0, mat='timber_red').move(m, -X, 0.98), box((w, 0.08, 0.08), 0.01, grain=0, mat='timber_red').move(m, -X, 0.62), box((w, 0.08, 0.10), 0.01, grain=0, mat='timber_red').move(m, -X, 0.16)]
                n = max(2, int(w / 0.28))
                q += [box((0.045, 0.045, 0.44), 0.006, mat='timber_red').move(m - w / 2 + (j + 0.5) * w / n, -X, 0.39) for j in range(n)]
                q += [box((0.12, 0.12, 1.14), 0.015, seg=(1, 1, 2), mat='timber_red').move(m + e * w / 2, -X, 0.57) for e in (-1, 1)]
                P.append(join(q).rot('Z', deg))
        rail = join(P)
        rail.bare(fbm(rail.v * 1.2, 3, 5) > 0.1)
    put(rail if i == 0 else bpy.data.meshes['tower.rail'], 'tower.rail', C, F)
    ceil = join([box((2 * X + 0.3, 2 * X + 0.3, 0.08), 0.01, seg=(6, 6, 1), grain=0, mat='timber_dark').move(0, 0, 5.75)] +
                [box((2 * X, 0.34, 0.42), 0.03, seg=(5, 1, 1), grain=0, mat='timber_red').move(0, y, 4.55) for y in (-2.2, 2.2)] + [box((0.34, 2 * X, 0.42), 0.03, seg=(1, 5, 1), grain=1, mat='timber_red').move(x, 0, 4.90) for x in (-2.2, 0, 2.2)])
    put(ceil if i == 0 else bpy.data.meshes['tower.ceiling'], 'tower.ceiling', C, F)
    # The name over the arch.
    me = kit.to_mesh(plaque(2.7, 1.0, '钟楼' if i == 0 else '鼓楼', 21 + i), f'tower.plaque{i}', 50)
    put(me, me.name, C, M @ T(0, -5.02, 4.02) @ R('X', 4))
    # Steps climb the outer side of the base, along the wall away from the hall's axis.
    st = steps(-0.85, 0.85, 0, 7.4, 0.0, H0, 32, 60 + i, stones=(1.5, 1.6), hollow=0.02, fine=False)
    put(st, 'tower.steps', C, M @ T(s * 6.45, -4.6, 0), angle=28)
    # Solid under the steps.
    V = np.array([(-0.9, 0, 0), (0.9, 0, 0), (0.9, 7.4, 0), (-0.9, 7.4, 0), (0.9, 7.4, H0 - 0.1), (-0.9, 7.4, H0 - 0.1)])
    side = Part(V, [[1, 2, 4, -1], [0, 5, 3, -1], [2, 3, 5, 4]], None, 'ashlar')
    put(side, 'tower.stepwall', C, M @ T(s * 6.45, -4.6, 0))
    put(join([stone((2.0, 1.5, 0.3), 5, 0.6, mat='step').move(0, 0.7, H0 - 0.15), stone((1.9, 1.4, H0 - 0.3), 6, 0.9, 0.02, 0.05, mat='ashlar').move(0, 0.7, (H0 - 0.3) / 2)]) if i == 0 else bpy.data.meshes['tower.landing'], 'tower.landing', C, M @ T(s * 6.45, 2.8, 0))


# ------------------------------------------------------------ the bell
def big_bell(h=3.2, r=1.16):
    """An old temple bell, crown at z = 0, mouth at -h: lobed rim, bands, thirty-six studs, a dragon loop."""
    k = 48
    pr = [(0.0, -0.02), (0.35, -0.03), (0.60, -0.10), (0.72, -0.24), (0.77, -0.45), (0.80, -0.80), (0.83, -1.20), (0.87, -1.60), (0.93, -2.00), (1.01, -2.35), (1.09, -2.62), (1.12, -2.75), (1.05, -2.76), (0.98, -2.60), (0.88, -2.0), (0.78, -0.8), (0.5, -0.25), (0.0, -0.2)]
    pr = [(a * r / 1.0, z * h / 2.75) for a, z in pr]
    lobe = lambda a, i: 1.0 + 0
    b = lathe(pr[::-1], k, 'verdigris')
    th = np.arctan2(b.v[:, 1], b.v[:, 0])
    low = b.v[:, 2] < -h * 0.93
    b.v[low, 2] += 0.10 * np.abs(np.cos(th[low] * 4)) ** 1.5
    P = [b]
    for z, w in ((-0.36, 0.035), (-0.52, 0.02), (-1.36, 0.03), (-1.48, 0.02), (-2.12, 0.035), (-2.26, 0.02)):
        rr = np.interp(-z, [-q[1] for q in pr[1:12]], [q[0] for q in pr[1:12]])
        P.append(lathe([(rr - 0.01, z - w), (rr + 0.028, z - w * 0.6), (rr + 0.028, z + w * 0.6), (rr - 0.01, z + w)], k, 'bronze'))
    stud = lathe([(0.055, 0), (0.045, 0.05), (0.02, 0.085), (0, 0.095)], 7, 'bronze').rot('Y', 90)
    M = []
    for q in range(4):
        for i in range(3):
            for j in range(3):
                a = q * math.pi / 2 + (i - 1) * 0.25
                z = -0.68 - j * 0.25
                rr = np.interp(-z, [-q_[1] for q_ in pr[1:12]], [q_[0] for q_ in pr[1:12]]) - 0.01
                M.append(R('Z', math.degrees(a)) @ T(rr, 0, z))
    P.append(many(stud, np.array(M)))
    for q in range(4):  # upright bands and the striking bosses
        a = q * 90 + 45
        pts = [(np.interp(-z, [-q_[1] for q_ in pr[1:12]], [q_[0] for q_ in pr[1:12]]) + 0.012, 0, z) for z in np.linspace(-0.5, -2.1, 8)]
        P.append(sweep(np.array(pts), [(-0.05, -0.02), (0.05, -0.02), (0.05, 0.02), (-0.05, 0.02)], 1.0, up=(1, 0, 0), mat='bronze').rot('Z', a))
        rr = np.interp(1.8, [-q_[1] for q_ in pr[1:12]], [q_[0] for q_ in pr[1:12]])
        P.append(lathe([(0.17, 0), (0.17, 0.03), (0.11, 0.05), (0.09, 0.03), (0, 0.045)], 16, 'bronze').rot('Y', 90).move(rr - 0.01, 0, -1.8).rot('Z', q * 90 + 90))
    # The loop: two dragons back to back.
    loop = kit.spline([(-0.42, 0, -0.05), (-0.40, 0, 0.18), (-0.18, 0, 0.42), (0, 0, 0.47), (0.18, 0, 0.42), (0.40, 0, 0.18), (0.42, 0, -0.05)], 20)
    P.append(tube(loop, np.interp(np.linspace(0, 1, 20), [0, 0.2, 0.5, 0.8, 1], [0.13, 0.09, 0.075, 0.09, 0.13]), 9, mat='verdigris'))
    for s in (-1, 1):
        for a in (0.6, 1.0, 1.4, 1.8, 2.2):
            P.append(tube([(s * math.cos(a) * 0.40, 0, 0.05 + 0.42 * math.sin(a)), (s * math.cos(a) * 0.52, 0, 0.05 + 0.56 * math.sin(a))], [0.035, 0.008], 5, mat='verdigris'))
    p = join(P)
    p.grow(np.clip(0.2 + 0.7 * fbm(p.v * np.array([2, 2, 0.7]), 3, 4), 0, 1))
    return p


TOPZ = H0 + 4.35   # axis the bell and its beam swing on
B = O @ T(SP[0], SP[1], TOPZ) @ R('Z', 0)
beam_ = join([tube([(-0.0, -1.35, 0.05), (0, 0, 0.0), (0, 1.35, 0.05)], 0.17, 12, mat='timber_dark')] + [lathe([(0.185, -0.05), (0.20, -0.04), (0.20, 0.04), (0.185, 0.05)], 14, 'iron').rot('X', 90).move(0, y, 0.02) for y in (-0.9, -0.42, 0.42, 0.9)] +
             [tube(np.c_[0.21 * np.cos(np.linspace(0, 6.28, 13)), np.full(13, y), 0.21 * np.sin(np.linspace(0, 6.28, 13)) - 0.10], 0.035, 6, caps=False, mat='iron') for y in (-0.10, 0.10)])
bell_ = big_bell().move(0, 0, -0.60)
for part, nm in ((beam_, 'bell.beam'), (bell_, 'bell.bell')):
    ob = put(part, nm, C, B)
    ob['mover'] = 'mission-bell'
# The striking log hangs from ropes beside it, and moves on its own.
log = join([tube([(-1.15, 0, 0), (1.15, 0, 0)], [0.13, 0.12], 12, mat='timber_dark'), lathe([(0.14, -0.05), (0.15, 0), (0.14, 0.05)], 12, 'iron').rot('Y', 90).move(-0.95, 0, 0)] +
           [tube([(x, 0, 0.12), (x * 0.9, 0, 1.75)], 0.02, 5, mat='rope') for x in (-0.6, 0.6)])
put(log, 'bell.log', C, O @ T(SP[0] + 2.35, SP[1], TOPZ - 1.9))
lamp(SP[0] - 0.8, SP[1] - 2.9, H0 + 1.5, 0.9, 6.5, 0.5, 1.0, 0.03)


# ------------------------------------------------------------ the great drum
def great_drum(r=1.35, w=1.7):
    pr = [(r * 0.86, -w / 2), (r * 0.97, -w * 0.30), (r * 1.02, 0), (r * 0.97, w * 0.30), (r * 0.86, w / 2)]
    b = lathe(pr, 40, 'timber_red')
    b.bare(fbm(b.v * 1.4, 3, 5) > 0.25)
    P = [b]
    for s in (-1, 1):
        sk = lathe([(r * 0.87, -0.04), (r * 0.85, 0.03), (r * 0.5, 0.045), (0, 0.05)], 40, 'old_paper')
        rho = np.hypot(sk.v[:, 0], sk.v[:, 1])
        sk.dye((1.05 - 0.45 * smooth(0.45, 0.0, rho / r) - 0.4 * smooth(0.75, 0.87, rho / r))[:, None] * np.array([1.1, 1.0, 0.85]))
        P.append(sk.scale(1, 1, s).move(0, 0, s * w / 2))
        st = lathe([(0.035, 0), (0.028, 0.02), (0, 0.03)], 6, 'bronze').rot('Y', 90)
        P.append(many(st, np.array([R('Z', a) @ T(r * 0.885, 0, s * w * 0.455) for a in np.arange(0, 360, 10)])))
    return join(P).rot('X', 90)


F = O @ T(-SP[0], SP[1], H0)
put(great_drum(), 'drum.drum', C, F @ T(0, 0, 2.25))
stand = [box((0.2, 1.5, 0.22), 0.02, grain=1, mat='timber_red').move(s * 0.95, 0, 0.13) for s in (-1, 1)] + [box((0.18, 0.18, 1.3), 0.02, mat='timber_red').rot('Y', s * 14).move(s * 1.0, y, 0.75) for s in (-1, 1) for y in (-0.5, 0.5)] + [box((2.2, 0.16, 0.18), 0.02, grain=0, mat='timber_red').move(0, y, 0.55) for y in (-0.5, 0.5)]
put(join(stand), 'drum.stand', C, F)

# ------------------------------------------------------------ the galleries
n = 8
for i, s in enumerate((-1, 1)):
    G = O @ T(s * 31.6, 23.4, 0.45) @ R('Z', -90 * s)
    if i == 0:
        gal = Hall('gal', C, G, bays=(3.5,) * n, depth=(3.7,), column=3.35, radius=0.17, eaves=1, tiers=1, k=0.8, ov=1.15, walls=dict(front='open', back='wall', left='open', right='open'),
                   porch=False, upper=(0.30, 0.10), gable=1.5, lift=0.55, reach=2.6, big=0.55, small=0.34, orn=0.72, beasts=2, tile=1.05, spacing=0.34, rafter=0.95, seed=21, ruin=0.7, bells=False, panels=False, grass=30)
        gal.build()
        q = platform(14.6, 2.7, 0.45, 9)
        put(q, 'gal.base', C, G, lit=True)
        put(join(slabs(-14.4, 14.4, -2.5, 2.5, 0.0, None, 5, (1.0, 1.9), (0.8, 1.2), coarse=lambda x, y: True)), 'gal.floor', C, G)
    else:
        gal2 = Hall('gal', C, G, bays=(3.5,) * n, depth=(3.7,), column=3.35, radius=0.17, eaves=1, tiers=1, k=0.8, ov=1.15, walls=dict(front='open', back='wall', left='open', right='open'),
                    porch=False, upper=(0.30, 0.10), gable=1.5, lift=0.55, reach=2.6, big=0.55, small=0.34, orn=0.72, beasts=2, tile=1.05, spacing=0.34, rafter=0.95, seed=21, ruin=0.7, bells=False, panels=False, grass=30)
        gal2.build()
        put(bpy.data.meshes['gal.base'], 'gal.base', C, G, lit=True)
        put(bpy.data.meshes['gal.floor'], 'gal.floor', C, G)
save(C)
