"""The plaza before the mission hall: worn slabs, the seven star drums, rails, burner, banners, lanterns, the side gate.
box.sh run mission/mission_plaza.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mission_kit import *

from carving import GOLD, plaque
from ground import steps
from hall import Hall
from kit import Part, box, extrude, fbm, join, lathe, many, noise, quads, smooth, stone, sweep, tube
from props import burner, candles, lantern_core, stone_lantern, weed

C = 'plaza'
g = np.random.default_rng(43)
DIPPER = [("天樞", -10.6, -34.9), ("天璇", -12.55, -37.15), ("天璣", -6.5, -38.8), ("天權", -1.83, -37.14), ("玉衡", 3.81, -37.15), ("開陽", 8.43, -38.8), ("搖光", 13.3, -40.75)]
LINKS = ((0, 1), (1, 2), (2, 3), (3, 0), (3, 4), (4, 5), (5, 6))
# The plaza's outline, anticlockwise.
EDGE = [(-9, -47), (9, -47), (19, -42.5), (26.5, -35), (32, -27), (36.5, -17), (39, -8), (39, 14), (35.5, 24), (30, 38)]
EDGE += [(-x, y) for x, y in EDGE[:1:-1]]


def inside(x, y, m=0.0):
    for (x0, y0), (x1, y1) in zip(EDGE, EDGE[1:] + EDGE[:1]):
        L = math.hypot(x1 - x0, y1 - y0)
        if ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / L < m:
            return False
    return True


def sink(x, y):
    p = np.stack([np.asarray(x) * 0.10, np.asarray(y) * 0.10, np.zeros_like(np.asarray(x, float))], -1)
    return -0.07 * smooth(0.10, 0.6, fbm(p, 2, 4)) - 0.02 * np.exp(-(np.asarray(x) / 2.6) ** 2) + 0.012 * noise(p * 3, 6)


def free(x, y):
    """Where the paving can be seen: not under the terrace, the towers, the wall or the galleries."""
    if not inside(x, y, 0.5):
        return False
    if abs(x) < 24.3 and y > 9.2 or abs(x) < 7.3 and 2.3 < y:
        return False
    if abs(abs(x) - 29.5) < 5.0 and -6.4 < y < 3.5 and abs(abs(x) - 29.5) > 1.6:
        return False
    if abs(x) < 13.6 and -31.3 < y < -28.7 or abs(x) < 9.3 and -32.7 < y < -31:
        return False
    if 29.0 < abs(x) < 34.2 and 9.0 < y < 37.6:
        return False
    return y < 9.0 or abs(x) > 24


far = lambda x, y: y > -29 or abs(x) > 20
way = lambda x, y: abs(x) < 2.6
S_ = []
# The way down the middle, long stones between two kerbs; the field at both sides in rows of uneven depth.
S_ += slabs(-2.1, 2.1, -47, -31.6, 0.02, free, 1, (1.9, 2.3), (1.5, 2.6), sink=sink, tone=1.25, mat='step')
S_ += slabs(-2.1, 2.1, -28.6, 2.4, 0.02, free, 2, (1.9, 2.3), (1.8, 2.8), sink=sink, coarse=far, tone=1.25, mat='step')
for s in (-1, 1):
    a, b = sorted((s * 2.12, s * 2.66))
    S_ += slabs(a, b, -47, 2.4, 0.035, free, 3 + s, (0.6, 0.7), (1.6, 2.8), sink=sink, mat='step')
    a, b = sorted((s * 2.68, s * 24.0))
    S_ += slabs(a, b, -47, -20, 0.0, free, 6 + s, (0.95, 2.1), (0.8, 1.25), sink=sink, coarse=far, tone=1.12, mat='step')
    S_ += slabs(a, b, -20, 9.1, 0.0, free, 16 + s, (1.6, 3.0), (1.2, 1.7), sink=sink, coarse=far, tone=1.12, mat='step')
    a, b = sorted((s * 24.0, s * 41.0))
    S_ += slabs(a, b, -40, 38, 0.0, free, 26 + s, (1.8, 3.2), (1.3, 1.9), sink=sink, coarse=far, tone=1.12, mat='step')
# A border of long stones along the rails covers the ragged ends of the rows.
r_ = np.random.default_rng(71)
from ground import flag
for i, ((x0, y0), (x1, y1)) in enumerate(zip(EDGE, EDGE[1:] + EDGE[:1])):
    L = math.dist((x0, y0), (x1, y1))
    d, n_ = np.array([(x1 - x0) / L, (y1 - y0) / L]), np.array([-(y1 - y0) / L, (x1 - x0) / L])
    k = max(1, int(round(L / 2.1)))
    if y0 > 13 and y1 > 13:
        continue
    for w0, w1, up in ((0.25, 1.30, 0.030), (1.31, 2.25, 0.018)):
        for j in range(k):
            a, b = L * j / k + 0.01, L * (j + 1) / k - 0.01
            q = [np.array([x0, y0]) + d * u + n_ * v for u, v in ((a, w0), (b, w0), (b, w1), (a, w1))]
            c = np.mean(q, 0)
            p = flag(q, up + float(sink(*c)) + r_.normal(0, 0.006), r_.normal(0, 0.004), r_.normal(0, 0.004), r_, None, plain=abs(c[0]) > 30, skirt=0.06, mat='step')
            S_.append(p.dye(np.clip(r_.normal(1.2, 0.17), 0.7, 1.8) * (1 + np.array([0.045, 0, -0.06]) * r_.normal(0.6, 1))).grow(np.clip(0.2 + 0.5 * fbm(p.v * 0.3, 3, 9), 0, 1)))
fl = join(S_)
print('floor', len(S_), fl.tris)
put(fl, 'plaza.floor', C, O, lit=True, angle=32)
n0, n1 = 26, 28
X, Y = np.meshgrid(np.linspace(-40.5, 40.5, n0), np.linspace(-46.8, 41.5, n1), indexing='ij')
f = quads(np.arange(n0 * n1).reshape(n0, n1))
c = np.stack([X, Y], -1).reshape(-1, 2)[f].mean(1)
f = f[[inside(x, y, 0.6) for x, y in c]]
bed = Part(np.stack([X, Y, sink(X, Y) - 0.055], -1).reshape(-1, 3), f, None, 'soil')
bed.m[:, 2] = 0.55
bed.uv = bed.v[bed.f][..., :2].copy()
bed.dye((0.6, 0.56, 0.5))
put(bed, 'plaza.bed', C, O)
# The landing where the ridge path arrives, and three low steps up from it.
q = join(slabs(-5.5, 5.5, -58.2, -47.6, -0.42, None, 33, (1.2, 2.2), (1.0, 1.5)))
put(q, 'plaza.landing', C, O, lit=True, angle=32)
# Where the ridge stair ends and the paving begins: one threshold of three long stones, worn hollow where the way comes up.
for k, (x, L) in enumerate(((-4.35, 2.4), (-1.35, 3.5), (2.55, 4.2))):
    p = stone((L - 0.015, 0.86, 0.95), 140 + k, 0.4, 0.02, 0.10, mat='step', bottom=False).move(x, -58.62, -0.80)
    p.v[:, 2] -= 0.05 * np.exp(-((p.v[:, 0] + 1.35) / 1.1) ** 2) * smooth(-0.6, -0.4, p.v[:, 2])
    p.dye(np.clip(np.random.default_rng(140 + k).normal(1.12, 0.08), 0.8, 1.4) * np.array([1.02, 1, 0.96]))
    put(p.grow(0.25 + 0.5 * fbm(p.v * 0.8, 3, 3)), f'plaza.threshold{k}', C, O, lit=True, angle=34)
put(steps(-6.2, 6.2, -48.4, -47.2, -0.42, 0.0, 3, 34, hollow=0.03), 'plaza.steps', C, O, lit=True, angle=28)

# ------------------------------------------------------------ the seven star drums


def star(name, seed):
    pr = [(0.90, -0.05), (0.90, 0.04), (0.84, 0.07), (0.80, 0.07), (0.83, 0.14), (0.85, 0.22), (0.83, 0.30), (0.80, 0.34), (0.84, 0.35), (0.84, 0.385), (0.80, 0.40)]
    b = lathe(pr, 36, 'basalt')
    b.v[:, :2] *= (1 + 0.010 * fbm(np.c_[b.v[:, :2] * 2, b.v[:, 2] * 3 + seed], 3, seed))[:, None]
    P = [b, lathe([(0.805, 0.395), (0.79, 0.385), (0.74, 0.385), (0.73, 0.40), (0.10, 0.40), (0, 0.40)], 36, 'bronze')]
    st = lathe([(0.032, 0), (0.026, 0.02), (0, 0.03)], 6, 'bronze').rot('Y', 90)
    P.append(many(st, np.array([R('Z', a) @ T(0.835, 0, z) for a in np.arange(0, 360, 15) for z in (0.115, 0.30)])))
    v, t = kit.glyph_tris(name, 0.56, spacing=1.02, extrude_=0.008, bevel=0.0, res=4, bold=0.003)
    P.append(Part(v + [0, 0, 0.410], t, None, 'glyph_gold').dye(0.55))
    a = np.linspace(0, 2 * math.pi, 40, endpoint=False)
    P.append(lathe([(0.705, 0.398), (0.70, 0.406), (0.685, 0.406), (0.68, 0.398)], 40, 'glyph_gold').dye(0.42))
    p = join(P)
    return p.grow(0.25 + 0.4 * fbm(p.v * 1.4 + seed, 3, seed))


for k, (nm, x, y) in enumerate(DIPPER):
    put(star(nm, k), f'star{k}', C, O @ T(x, y, float(sink(x, y)) + 0.01) @ R('Z', g.normal(0, 3)))
L_ = []
for a, b in LINKS:
    A, B = np.array(DIPPER[a][1:]), np.array(DIPPER[b][1:])
    d = B - A
    L = np.linalg.norm(d)
    d /= L
    A, B = A + d * 0.98, B - d * 0.98
    n = max(3, int(L / 0.6))
    t = np.linspace(0, 1, n)[:, None]
    P = A * (1 - t) + B * t
    P = np.c_[P, sink(P[:, 0], P[:, 1]) + 0.045]
    L_.append(sweep(P, [(-0.10, -0.03), (0.10, -0.03), (0.095, 0.006), (-0.095, 0.006)], 1.0, up=(0, 0, 1), mat='bronze'))
    L_.append(sweep(P + [0, 0, 0.006], [(-0.022, -0.01), (0.022, -0.01), (0.018, 0.004), (-0.018, 0.004)], 1.0, up=(0, 0, 1), mat='glyph_gold').dye(0.42))
put(join(L_), 'plaza.links', C, O)

# ------------------------------------------------------------ rails round the edge
for i, (p, q) in enumerate(zip(EDGE, EDGE[1:] + EDGE[:1])):
    if i == 0:
        continue
    L = math.dist(p, q)
    gaps = ()
    if i == 5:  # the side gate stands in this one, at y = -12
        gaps = ((2.0, 8.4),)
    if 24 < abs(p[0]) and min(p[1], q[1]) > 13 or abs(p[1]) == 38 and abs(q[1]) == 38:
        continue  # behind the galleries and the hall nothing can be seen of it
    rails(C, p, q, 0.0, gaps=gaps, seed=40 + i, ruin=0.16)

# ------------------------------------------------------------ the side gate, and the path to the stair
SX = 38.7
G = O @ T(SX, -12, 0) @ R('Z', 90 - 7)
gate = Hall('sidegate', C, G @ T(0, 0, 0.22), bays=(4.6,), depth=(2.6,), column=3.9, radius=0.24, eaves=1, tiers=2, k=0.8, ov=1.25, walls=dict(front='open', back='open', left='wall', right='wall'), porch=False,
            upper=(0.28, 0.115), gable=1.7, lift=0.85, reach=3.0, big=0.62, small=0.36, orn=0.95, beasts=3, tile=1.0, rafter=0.95, spacing=0.32, seed=31, ruin=0.8, grass=18)
gate.build()
put(join(slabs(-3.2, 3.2, -2.1, 2.1, 0.20, None, 41, (0.9, 1.6), (0.9, 1.2), mat='step') + [box((6.4, 4.2, 0.4), 0.03, seg=(4, 3, 1), mat='step').move(0, 0, -0.03)]), 'sidegate.base', C, G)
me = kit.to_mesh(plaque(2.3, 0.8, '藏经阁', 24), 'sidegate.plaque', 50)
put(me, 'sidegate.plaque', C, G @ T(0, -1.75, 3.75) @ R('X', 9))
q = join(slabs(40.6, 54.4, -14.6, -9.4, -0.20, None, 45, (1.2, 2.2), (1.0, 1.4)))
put(q, 'plaza.spur', C, O, lit=True, angle=32)
rails(C, (41.2, -9.1), (53.8, -9.1), -0.2, seed=61, ruin=0.1)
rails(C, (41.2, -14.9), (53.8, -14.9), -0.2, seed=62, ruin=0.1)

# ------------------------------------------------------------ lanterns, burner, candles
lan = kit.to_mesh(stone_lantern(3, 3.0), 'stonelantern')
CORES = {q: kit.to_mesh(lantern_core(q, 3.0, 1 + k), f'lanterncore{k}') for k, q in enumerate((0.8, 0.45, 0.0))}
for k, (x, y, glow) in enumerate(((-4.1, -33.9, 0.8), (6.3, -34.6, 0.45), (-19.6, -34.5, 0.0), (19.8, -33.4, 0.45), (-8.2, -24.0, 0.8), (8.4, -23.6, 0.45), (-8.0, -13.0, 0.0), (8.3, -13.2, 0.8), (-9.2, -0.6, 0.8), (9.4, -0.8, 0.45), (36.2, -7.8, 0.8), (34.6, -16.4, 0.45), (-33, -18, 0.0), (28.6, -28.4, 0.0))):
    m = O @ T(x, y, -0.02) @ R('Z', g.uniform(0, 60)) @ R('X', g.normal(0, 1.3)) @ R('Y', g.normal(0, 1.3)) @ S(0.78 if y < -30 and abs(x) < 8 else g.uniform(0.95, 1.08))
    put(lan, 'stonelantern', C, m)
    put(CORES[glow], CORES[glow].name, C, m)
    if glow and y < -20:
        lamp(x, y, 2.1, 0.22 * glow, 6, 0.25, 0.8 + 0.2 * glow)
BURN = (15.6, -34.8)


def censer():
    """The court's burner with a bed of ash in it, stuck full of incense, a little glow under the ash."""
    p = burner(3)
    p.mat = np.where(p.mat == kit.mid('ember'), kit.mid('gravel'), p.mat).astype(np.int16)
    r = np.random.default_rng(9)
    P = [p, lathe([(0.20, 2.165), (0.16, 2.185), (0.0, 2.19)], 12, 'ember', lambda a, i: 1 + 0.3 * np.sin(a * 3 + i))]
    for k in range(64):
        a, q = r.uniform(0, 6.28), 0.60 * math.sqrt(r.random())
        x, y, h = q * math.cos(a), q * math.sin(a), r.uniform(0.18, 0.62)
        t = r.normal(0, 0.05, 2)
        P.append(tube([(x, y, 2.10), (x + t[0], y + t[1], 2.12 + h)], 0.011, 3, caps=False, mat='cloth_red'))
        if r.random() < 0.7:
            P.append(lathe([(0.0, 0), (0.016, 0.012), (0.0, 0.035)], 4, 'ember').move(x + t[0], y + t[1], 2.12 + h))
    return join(P)


bm = kit.to_mesh(censer(), 'burner')
for x, y, s, a in ((BURN[0], BURN[1], 1.2, 12), (-18.9, -33.0, 1.05, 50), (-19.8, 4.5, 1.3, 5)):
    put(bm, 'burner', C, O @ T(x, y, -0.03) @ R('Z', a) @ S(s))
    lamp(x, y, 2.45 * s, 0.10, 4, 0.4, 0.8, 0.12)
can = [kit.to_mesh(candles(k, 13 - 3 * k), f'candles{k}') for k in range(2)]
for k, (x, y) in enumerate(((BURN[0] - 2.3, BURN[1] - 0.9), (BURN[0] - 1.9, BURN[1] - 1.8), (BURN[0] + 0.4, BURN[1] - 2.4), (-17.3, -34.7), (-16.5, -35.2))):
    put(can[k % 2], 'candles', C, O @ T(x, y, 0.0) @ R('Z', g.uniform(0, 360)))
lamp(BURN[0] - 2.1, BURN[1] - 1.5, 0.8, 0.25, 5, 0.3, 0.9)

# ------------------------------------------------------------ banners
cloth, emblem, banner_pole = defs_of('gate/monuments.py', ['cloth', 'emblem', 'banner_pole'])
flags = []
for k, (mat, w, h) in enumerate((('cloth_red', 1.9, 6.6), ('cloth_dark', 1.7, 5.8))):
    p, rest, sheet = cloth(w, h, 28, 36, 25 + k, blow=0.10 + 0.04 * k, tear=0.30, mat=mat, swallow=0.08 * k)
    c = rest[p.f].mean(1)
    band = (np.abs(c[:, 1] + 0.22) < 0.05) | (np.abs(c[:, 0]) > w / 2 - 0.10) & (np.abs(c[:, 0]) < w / 2 - 0.02) & (c[:, 1] > -h * 0.86)
    p.mat = np.where(band, kit.mid('cloth_gold'), p.mat).astype(np.int16)
    p.c = np.minimum(p.c, 1.35)
    p = join([p, emblem(sheet, w, h, -h * 0.24, w * 0.34, 'cloth_gold')])
    flags.append(kit.to_mesh(p, f'cloth.flag{k}', 60))
a, at = banner_pole(10.4, 3)
pole = kit.to_mesh(a, 'pole')
for i, (x, y, k, ln) in enumerate(((-17.0, -40.6, 0, 3), (17.0, -40.6, 0, -3), (-22.5, -27.0, 1, -4), (22.8, -27.4, 1, 4), (-14.5, 0.8, 0, 2), (14.6, 0.6, 0, -4), (33.0, -21.0, 1, 5), (-33.0, -21.0, 0, -5))):
    s = 1 if x < 0 else -1
    m = O @ T(x, y, -0.1) @ R('Z', 0 if s > 0 else 180) @ R('Y', ln * 0.45) @ R('X', g.normal(0, 1.4))
    put(pole, 'pole', C, m)
    w = (1.9, 1.7)[k] * 0.76
    am = shared(f'arm{k}', lambda: join([tube([(-0.25, 0, 0), (w + 0.35, 0, 0.03)], [0.045, 0.035], 7, mat='timber_dark')] + [tube([(q, 0, 0.03), (q, 0, -0.10)], 0.03, 5, mat='rope') for q in np.linspace(0.16, w + 0.14, 5)]))
    q = m @ T(*at)
    put(am, 'arm', C, q)
    up = O @ np.eye(4)
    up = up.copy()
    up[:3, 3] = (q @ np.array([w / 2 + 0.15, 0, -0.08, 1]))[:3]
    put(flags[k], 'cloth.flag', C, up @ R('Z', (0 if s > 0 else 180) + g.normal(0, 7)), tint=(0.8, 0.85, 0.85) if k == 0 else (0.95, 0.95, 0.95))

# ------------------------------------------------------------ what disciples have left standing about


def rack():
    """A rack of spears and halberds."""
    P = [box((0.12, 0.7, 0.10), 0.015, grain=1, mat='timber_dark').move(s * 1.3, 0, 0.05) for s in (-1, 1)] + [box((0.10, 0.10, 1.5), 0.015, mat='timber_dark').move(s * 1.3, 0, 0.8) for s in (-1, 1)] + \
        [box((2.8, 0.08, 0.10), 0.012, grain=0, mat='timber_dark').move(0, y, z) for y, z in ((-0.06, 1.42), (0.05, 0.40))]
    r = np.random.default_rng(3)
    for k in range(9):
        x = -1.1 + k * 0.27
        L = r.uniform(2.3, 2.9)
        t = r.normal(0, 0.03)
        P.append(tube([(x, 0.12, 0.02), (x + t, -0.14, L)], 0.022, 6, mat='timber_red' if k % 2 else 'timber_dark'))
        P.append(extrude([(0, 0), (0.05, 0.10), (0.035, 0.30), (0, 0.44), (-0.035, 0.30), (-0.05, 0.10)], 0.018, 0.006, 'iron', grain=1).rot('X', 90).move(x + t, -0.14, L - 0.02))
        if k % 3 != 1:
            P.append(lathe([(0.02, 0.02), (0.05, -0.05), (0.065, -0.20), (0.0, -0.12)], 7, 'cloth_red').move(x + t, -0.14, L))
    return join(P)


def cart():
    """A two-wheeled hand cart with bales on it."""
    P = [box((1.0, 2.0, 0.07), 0.01, seg=(1, 3, 1), grain=1, mat='timber_dark').move(0, 0, 0.78)]
    for s in (-1, 1):
        P.append(tube([(s * 0.46, -1.1, 0.72), (s * 0.44, 1.0, 0.70), (s * 0.34, 2.3, 0.30)], 0.045, 7, mat='timber_dark'))
        P.append(lathe([(0.62, -0.035), (0.62, 0.035), (0.52, 0.03), (0.52, -0.03), (0.62, -0.035)], 20, 'timber_dark').rot('Y', 90).move(s * 0.62, -0.15, 0.62))
        P.append(lathe([(0.10, -0.09), (0.10, 0.09), (0, 0.09)], 9, 'iron').rot('Y', 90).move(s * 0.62, -0.15, 0.62))
        P += [box((0.045, 0.05, 1.1), 0.006, mat='timber_dark').rot('X', 36 * k).move(s * 0.62, -0.15, 0.62) for k in range(5)]
    for x, y, z, w in ((-0.2, -0.5, 1.0, 0.36), (0.22, -0.4, 0.98, 0.33), (0.0, 0.25, 1.0, 0.38), (0.02, -0.4, 1.42, 0.32)):
        b = lathe([(0.0, -w * 1.1), (w * 0.8, -w), (w, -w * 0.5), (w * 1.02, w * 0.5), (w * 0.8, w), (0, w * 1.1)], 12, 'cloth_white').rot('X', 90)
        b.v *= 1 + 0.06 * fbm(b.v * 5 + x, 2, 3)[:, None]
        P.append(b.dye((0.7, 0.62, 0.48)).move(x, y, z))
        P.append(lathe([(w * 1.05, -0.02), (w * 1.07, 0), (w * 1.05, 0.02)], 12, 'rope').rot('X', 90).move(x, y + w * 0.4, z))
    return join(P)




def bench():
    P = [box((2.6, 0.34, 0.06), 0.012, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, 0, 0.45)]
    for s in (-1, 1):
        for t in (-1, 1):
            P.append(tube([(s * 1.0, t * 0.12, 0.44), (s * 1.12, t * 0.19, 0)], 0.032, 6, mat='timber_dark'))
        P.append(box((0.05, 0.28, 0.06), 0.008, mat='timber_dark').move(s * 1.06, 0, 0.18))
    p = join(P)
    p.bare(fbm(p.v * 1.5, 3, 2) > 0.0)
    return p.dye((1.7, 1.55, 1.3))


def umbrella(seed):
    """An oiled paper umbrella, open, standing on its rim."""
    n, R_ = 24, 0.95
    a = np.arange(n) * 2 * math.pi / n
    rows = [(0.05, 0.42), (0.40, 0.34), (0.75, 0.16), (R_, 0.0)]
    V = np.concatenate([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(n, z) + (0.018 if r < 0.9 else 0) * (np.arange(n) % 2)], 1) for r, z in rows])
    ids = np.arange(len(V)).reshape(4, n)[:, np.arange(n + 1) % n]
    p = Part(V, quads(ids), None, 'cloth_red')
    p.uv = p.v[p.f][..., :2]
    k = 1.0 + 0.5 * noise(V * 3 + seed, seed)
    ring_ = np.hypot(V[:, 0], V[:, 1])
    p.c = np.where((ring_ > 0.7)[:, None], np.array([1.5, 2.6, 2.2]), np.array([1.5, 1.1, 1.0])) * k[:, None]
    p.m[:, 2] = 0.8
    ribs = [tube([(math.cos(b) * 0.05, math.sin(b) * 0.05, 0.40), (math.cos(b) * R_ * 0.98, math.sin(b) * R_ * 0.98, -0.012)], 0.008, 3, caps=False, mat='bamboo') for b in a[::2]]
    pole = tube([(0, 0, 0.50), (0, 0, -0.85)], 0.017, 6, mat='bamboo')
    return join([p, pole] + ribs)


def jar(seed):
    j = lathe([(0.20, 0), (0.30, 0.10), (0.36, 0.30), (0.34, 0.50), (0.24, 0.62), (0.20, 0.66), (0.23, 0.72), (0.17, 0.72), (0.15, 0.62)], 20, 'tile_glaze')
    c = lathe([(0.0, 0.80), (0.10, 0.79), (0.20, 0.74), (0.24, 0.69)][::-1], 16, 'cloth_red')
    return join([j.dye((0.9, 0.62, 0.42)), c.dye(0.9), lathe([(0.215, 0.665), (0.225, 0.68), (0.215, 0.695)], 14, 'rope')])


bn, um, jr = kit.to_mesh(bench(), 'bench'), [kit.to_mesh(umbrella(k), f'umbrella{k}') for k in range(1)], kit.to_mesh(jar(1), 'jar')
for x, y, a in ((-3.2, -34.9, 3), (1.6, -34.7, -2), (9.2, -36.4, 24), (-15.6, -38.6, -38), (12.5, -24.2, 88), (-12.0, -22.0, 95)):
    put(bn, 'bench', C, O @ T(x, y, 0) @ R('Z', a))
for x, y, z, a, t in ((9.6, -33.0, 0.62, 30, 62), (-8.2, -35.3, 0.60, 150, 58), (19.4, -23.6, 0.62, 260, 60)):
    put(um[0], 'umbrella', C, O @ T(x, y, z) @ R('Z', a) @ R('X', t))
for x, y, s in ((-13.9, -33.7, 1.1), (-14.6, -34.2, 0.9), (-14.4, -33.2, 1.0), (17.9, -32.4, 1.05), (18.6, -32.9, 0.9), (-20.8, -6.3, 1.0), (17.2, 1.2, 1.1), (17.9, 1.6, 0.9)):
    put(jr, 'jar', C, O @ T(x, y, 0) @ R('Z', g.uniform(0, 360)) @ S(s), tint=(1, 1, 1) if s != 0.9 else (0.7, 0.75, 0.8))
rk, ct = kit.to_mesh(rack(), 'rack'), kit.to_mesh(cart(), 'cart')
for x, y, a in ((18.2, -7.4, 4), (21.4, -7.5, -3), (-18.6, -7.4, -4), (-21.6, -7.6, 3)):
    put(rk, 'rack', C, O @ T(x, y, 0) @ R('Z', a))
for x, y, a in ((21.5, -22.6, 118), (-11.4, -13.2, 30), (33.5, -4.0, 10)):
    put(ct, 'cart', C, O @ T(x, y, 0) @ R('Z', a))

# ------------------------------------------------------------ weeds in the joints, thick along the edges
tufts = [kit.to_mesh(weed(k, 0.42 + 0.1 * k, 'grass'), f'weed{k}') for k in range(3)]
n = 0
while n < 260:
    x, y = g.uniform(-40.5, 40.5), g.uniform(-46.5, 41)
    if not free(x, y) or abs(x) < 4:
        continue
    d = 0
    while d < 6 and inside(x, y, d + 0.5):
        d += 0.5
    if d > abs(g.normal(0, 2.0)) + 0.5 and g.random() > 0.06:
        continue
    put(tufts[n % 3], 'weed', C, O @ T(x, y, float(sink(x, y)) - 0.02) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.6, 1.35)))
    n += 1
save(C)
