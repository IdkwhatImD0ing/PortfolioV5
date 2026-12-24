"""The notice wall 任务榜: seven jade tablets in a wall of dark planks, orders pinned all over it. box.sh run mission/mission_wall.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mission_kit import *

from carving import drum, plaque
from ground import steps
from hall import BigRoof, _pieces, _set, gather, weather
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from kit import Part, box, extrude, face_normals, fbm, join, lathe, noise, smooth, stone, sweep, tube
from props import bell, candles, silk_lantern, weed
from slips import LIFT, bamboo, lifted, ribbon, sheet, tablet
from timber import beam, column, dragon_panel, fist, flower_panel, spandrel, strap

C = 'wall'
g = np.random.default_rng(31)
W = O @ T(0, -30, 0)
XP = 12.35         # the big posts
BASE = 1.12
TOP = 8.25         # plate
ROLES = [("Pinterest", "2026 \u2013 Now"), ("Scale AI", "2025 \u2013 2026"), ("RingCentral", "2023 \u2013 2025"), ("Dispatch AI", "2024"), ("SlugLoop", "2023 \u2013 2024"), ("X-Camp", "2022 \u2013 2023"), ("Hackathons", "36 wins")]
AT = [(-8.7, 5.95), (-2.9, 5.95), (2.9, 5.95), (8.7, 5.95), (-5.8, 3.04), (0.0, 3.04), (5.8, 3.04)]
BW, BH = 5.2, 2.2
FACE = -0.30       # front of the planks (y)
FONT = os.path.join(STAGE, 'in', 'mission', 'georgiab.ttf')

# ------------------------------------------------------------ the stone base, with a broad step before it
b = []
x = -14.0
while x < 13.99:
    w = min(g.uniform(1.6, 2.6), 14.0 - x)
    if 14.0 - x - w < 0.9:
        w = 14.0 - x
    for z0, hh, y0, dd in ((-0.25, 0.75, -1.75, 3.3), (0.5, 0.62, -1.45, 2.9)):
        p = stone((w - 0.012, dd, hh), int(x * 7 + z0 * 10) % 97, 0.6, 0.012, 0.07, mat='step', bottom=False).move(x + w / 2 + g.normal(0, 0.004), y0 + dd / 2 + g.normal(0, 0.012), z0 + hh / 2 + g.normal(0, 0.006))
        p.dye(np.clip(g.normal(0.92, 0.1), 0.6, 1.2) * np.array([1.02, 1, 0.96]))
        b.append(p)
    x += w
p = join(b)
p.grow(0.25 + 0.5 * fbm(p.v * 0.8, 3, 3) + 0.4 * smooth(0.5, 0, p.v[:, 2]))
put(p, 'wall.base', C, W, lit=True, angle=34)
put(steps(-9.5, 9.5, -3.15, -1.70, 0.0, 0.5, 3, 51, stones=(1.4, 2.4), hollow=0.03), 'wall.steps', C, W, lit=True, angle=28)

# ------------------------------------------------------------ posts, planks, beams
me = kit.to_mesh(column(0.46, TOP - BASE - 0.1, 71, cracks=4, bare_to=2.6), 'wall.post')
for s in (-1, 1):
    put(me, 'wall.post', C, W @ T(s * XP, 0, BASE) @ R('Z', 100 * s) @ R('X', 0.3 * s))
    ft = join([stone((1.5, 1.6, 0.42), 92, 0.5, 0.015, 0.09, mat='carved').move(0, 0, 0.16), lathe([(0.66, 0.34), (0.64, 0.46), (0.48, 0.55)], 24, 'carved')])
    put(ft.grow(0.5) if s < 0 else bpy.data.meshes['wall.foot'], 'wall.foot', C, W @ T(s * XP, 0, BASE - 0.02))
    for z in (2.6, 5.2):
        put(shared(f'wall.strap{z}', lambda: strap(0.46 * (1 - 0.13 * (z / 7.03) ** 1.7) + 0.004, 0.15, 5)), 'wall.strap', C, W @ T(s * XP, 0, BASE + z) @ R('Z', 130 * s + 40 * z))
    # Struts behind, and a carved drum stone before each post.
    put(tube([(s * XP, 3.4, 0.1), (s * XP, 1.8, 2.9), (s * XP, 0.3, 5.6)], [0.21, 0.2, 0.17], 12, mat='timber_red'), 'wall.strut', C, W)
    dm = bpy.data.meshes.get('drumstone') or kit.to_mesh(kit.sculpted('drumstone', drum(5), 4200, 0), 'drumstone')
    put(dm, 'drumstone', C, W @ T(s * XP, -0.80, BASE - 0.62) @ R('Z', g.normal(0, 1)) @ S(0.95))
# The back boards: old dark planks, no two alike.
P, x = [], -XP + 0.3
while x < XP - 0.31:
    w = min(g.uniform(0.26, 0.46), XP - 0.3 - x)
    q = box((w - 0.01, 0.12, TOP - BASE - 0.5), 0.012, seg=(1, 1, 5), mat='timber_dark', inset=0.02).move(x + w / 2, FACE + 0.06 + g.normal(0, 0.010), (TOP + BASE) / 2 - 0.05)
    q.v[:, 1] += 0.010 * noise(np.c_[q.v[:, 0] * 2, q.v[:, 2] * 0.5, q.v[:, 2] * 0 + x], 4)
    q.dye(np.clip(g.normal(0.95, 0.20), 0.5, 1.4) * np.array([1.03, 1.0, 0.95]))
    P.append(q)
    x += w
p = join(P)
p.bare(fbm(p.v * np.array([1.2, 1, 0.5]), 3, 9) + 0.3 * smooth(2.6, 1.2, p.v[:, 2]) > 0.36)
put(p, 'wall.planks', C, W, lit=True)
back = box((2 * XP - 0.6, 0.08, TOP - BASE - 0.4), 0.01, seg=(10, 1, 3), mat='timber_dark').move(0, 0.08, (TOP + BASE) / 2)
put(back, 'wall.back', C, W)
LEN = 2 * XP
put(beam(LEN, 0.74, 0.62, 5, over=0.1, bow=0.03), 'wall.beam', C, W @ T(0, 0, TOP - 0.40))
put(beam(LEN, 0.34, 0.52, 8, mat='timber_red', over=0.05), 'wall.rail', C, W @ T(0, -0.06, 4.50))
put(beam(LEN, 0.40, 0.60, 9, mat='timber_red', over=0.05), 'wall.sill', C, W @ T(0, -0.04, BASE + 0.22))
put(box((LEN + 1.5, 0.80, 0.16), 0.03, seg=(16, 1, 1), grain=0, mat='timber_red'), 'wall.plate', C, W @ T(0, 0, TOP + 0.05))
for k, xx in enumerate((-8.3, 8.3)):
    put(flower_panel(6.6, 0.58, 11 + k, 2600, 0.045), f'wall.carving{k}', C, W @ T(xx, -0.31 + 0.012, TOP - 0.40))
fm = kit.to_mesh(fist(0.68, 0.42, 2), 'wall.fist')
for s in (-1, 1):
    put(fm, 'wall.fist', C, W @ T(s * (XP + 0.40), 0, TOP - 0.74) @ (np.eye(4) if s > 0 else HALF))
    put(shared('wall.spandrel', lambda: spandrel(1.0, 0.9, 5, 0.13)), 'wall.spandrel', C, W @ T(s * (XP - 0.44), -0.36, TOP - 0.76) @ (HALF if s > 0 else np.eye(4)))

# ------------------------------------------------------------ brackets and roof
zp = TOP + 0.13
dg = kit.to_mesh(_set(3)[0], 'dg.wall')
from timber import dougong
dgc = kit.to_mesh(dougong(3, 0.42, 5, pitch=0.252, corner=1)[0], 'dg.wallc')
ZT = zp + _set(3)[1]
n = 15
for i in range(1, n):
    x = -XP + 2 * XP * i / n
    put(dg, 'dougong', C, W @ T(x, 0, zp) @ R('Z', g.normal(0, 0.7)) @ R('X', g.normal(0, 0.4)))
    put(dg, 'dougong', C, W @ T(x, 0, zp) @ HALF)
put(dgc, 'dougong', C, W @ T(XP, 0, zp))
put(dgc, 'dougong', C, W @ T(-XP, 0, zp) @ HALF)
OUT_, OV = 1.26, 1.62
rise, curve = 0.26, 0.105
eave = ZT + 0.52 - (rise * OV + curve * OV * OV)
rf = BigRoof(XP + OUT_ + OV, OUT_ + OV, eave, tile=1.0, rafter=1.0, spacing=0.31, lift=1.15, push=0.36, gable=1.9, reach=4.2, seed=6, sag=0.13, slope=rise, curve=curve, overhang=OV)
under, a = rf.below()
crest, b = rf.crests(0.74, 0.38, 0.5)
tip = T(0, 0, eave) @ R('Y', 0.25) @ T(0, 0, -eave)
for q, nm in ((under, 'under'), (crest, 'ridges'), (rf.gables(), 'gables')):
    put(q, 'wall.' + nm, C, W @ tip)
PIECES = _pieces()
for nm, m in rf.patches(ruin=0.95) + a + gather(b):
    put(PIECES[nm], 'tile', C, W @ tip @ m, tint=weather(m[:3, 3], 6) if nm[:3] in ('run', 'eav') else None)
L = 2 * XP
lines = [box((L, 0.05, ZT - zp), 0.004, seg=(14, 1, 1), grain=0, mat='plaster_red').move(0, 0, (ZT + zp) / 2), box((L + 0.3, 0.17, 0.6), 0.02, seg=(14, 1, 1), grain=0, mat='timber_red').move(0, 0, ZT + 0.28)]
for s in (-1, 1):
    x = np.linspace(-XP - OUT_ - 0.1, XP + OUT_ + 0.1, 16)
    lines.append(tube(np.c_[x, np.full(16, s * OUT_), ZT + 0.12 + 0.02 * noise(np.c_[x * 0.5, x * 0 + s, x * 0], 5)], 0.13, 9, mat='timber_red'))
    lines.append(tube(np.array([(s * (XP + OUT_), y, ZT + 0.06) for y in np.linspace(-OUT_, OUT_, 5)]), 0.13, 9, mat='timber_red'))
    for j in (1, 2):
        lines.append(box((L + 0.84 * j, 0.13, 0.17), 0.02, seg=(12, 1, 1), grain=0, mat='timber_paint').move(0, s * j * 0.42, ZT - (2 - j) * 0.252 + 0.06))
put(join(lines), 'wall.purlins', C, W)
zoo = [shared(f'beast{q}', lambda: kit.sculpted(nm, None, 1100, 90) if False else kit.sculpted(nm, __import__('carving').beast(q, 1.0), 1100, 90)) for q, nm in enumerate(('beast_dragon', 'beast_horse', 'beast_lion'))]
for e in (-1, 1):
    for f in (-1, 1):
        h = rf.hip(e, f, 12)
        q = h[:10].copy()
        q[:, 2] -= 0.28
        t_ = q[0] - q[1]
        q = np.concatenate([[q[0] + t_ / np.linalg.norm(t_) * 0.12], q])
        put(sweep(q, [(-0.09, -0.14), (0.09, -0.14), (0.09, 0.12), (-0.09, 0.12)], 1.0, up=(0, 0, 1), mat='timber_red'), 'wall.hip', C, W @ tip)
        put(shared('hall.bell', bell), 'bell', C, W @ tip @ T(*(q[0] + np.array([0, 0, -0.14]))) @ R('X', g.normal(0, 4)))
        hp = rf.hip(e, f, 40)
        for j in range(4):
            i = 3 + j * 8
            d = hp[i - 2] - hp[i + 2]
            put(zoo[(j + (f > 0)) % 3], 'beast', C, W @ tip @ T(*(hp[i] + np.array([0, 0, 0.35]))) @ R('Z', math.degrees(math.atan2(d[1], d[0]))) @ R('Y', -8) @ S(0.55))
from carving import chiwen
ch = shared('chiwen', lambda: kit.sculpted('chiwen', chiwen(1.75, 1), 5000, trim=0.20))
a_, b_ = rf.ends()
zr = rf.at(np.array([0.0]), np.array([-1e-6]), np.array([rf.yh]))[0, 2]
for e in (-1, 1):
    put(ch, 'chiwen', C, W @ tip @ T((b_ if e > 0 else a_) + 0.1 * e, 0, zr + 0.02) @ (HALF if e > 0 else np.eye(4)) @ S(1.16))
tufts = [shared(f'tuft{k}', lambda: weed(k + 40, 0.36 + 0.10 * k, 'grass')) for k in range(3)]
for k in range(46):
    x = g.uniform(rf.xl + 0.4, rf.xh - 0.5)
    e = float(rf.edge(np.array(x)))
    lim = rf.yh if e > rf.gable else e
    d = np.clip(lim * (1 - abs(g.normal(0, 0.12))) - 0.2 if g.random() < 0.55 else g.uniform(0.2, max(0.3, lim)), 0.12, max(0.13, lim))
    q = rf.top(np.array([x]), np.array([d]), int(g.integers(2)))[0]
    put(tufts[int(g.integers(3))], 'tuft', C, W @ tip @ T(q[0], q[1], q[2] + 0.02) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.5, 1.15)))
put(kit.to_mesh(plaque(4.2, 1.42, '任务榜', 5), 'wall.plaque', 50), 'wall.plaque', C, W @ T(0, -1.02, 8.02) @ R('X', 9))

# ------------------------------------------------------------ the tablets


# How each slab was cut: (width, height, how square its corners are, corners knocked off, their size; hue, lightness).
CUTS = [(1.00, 1.00, 7.0, ((1, 1, 0.34),), (0.60, 0.33, 0.74), 1.00),
        (0.97, 1.03, 12.0, ((-1, -1, 0.26), (1, -1, 0.16)), (0.54, 0.35, 0.60), 0.84),
        (1.01, 0.98, 6.0, (), (0.70, 0.35, 0.68), 1.10),
        (0.98, 1.01, 10.0, ((1, -1, 0.40),), (0.52, 0.34, 0.86), 0.92),
        (1.00, 1.02, 9.0, ((-1, 1, 0.38),), (0.50, 0.33, 0.66), 0.80),
        (0.96, 0.99, 6.5, ((1, 1, 0.20),), (0.66, 0.36, 0.84), 1.04),
        (1.02, 1.00, 13.0, ((-1, 1, 0.22), (1, -1, 0.30)), (0.60, 0.34, 0.60), 0.90)]


def slab_outline(w, h, square, off, seed, n=132):
    """The rim of a slab sawn from a boulder: nearly an oblong, no edge quite straight, no two corners alike."""
    r = np.random.default_rng(seed)
    a = np.linspace(0, 2 * math.pi, 720, endpoint=False) + 0.004
    c = np.cos(a), np.sin(a)
    k = (np.abs(c[0] / (w / 2)) ** square + np.abs(c[1] / (h / 2)) ** square) ** (-1 / square)
    p = np.stack([c[0] * k, c[1] * k], 1)
    for sx, sy, size in off:      # sawn off straight, as one does with a corner that has a flaw
        d = np.array([sx * r.uniform(0.75, 1.0), sy])
        d /= np.linalg.norm(d)
        lim = (np.array([sx * w / 2, sy * h / 2]) @ d) - size
        p = p - np.outer(np.maximum(p @ d - lim, 0), d)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[p, p[:1]], axis=0), axis=1))]
    t = np.linspace(0, L[-1], n, endpoint=False)
    q = np.r_[p, p[:1]]
    p = np.stack([np.interp(t, L, q[:, 0]), np.interp(t, L, q[:, 1])], 1)
    o = 0.040 * fbm(np.c_[p * 0.8, np.full(n, seed * 3.1)], 3, seed) + 0.010 * noise(np.c_[p * 6, np.full(n, seed)], 3)
    for _ in range(3):  # a flake gone
        c_ = p[int(r.integers(n))]
        o -= r.uniform(0.02, 0.05) * np.exp(-(np.linalg.norm(p - c_, axis=1) / r.uniform(0.07, 0.16)) ** 2)
    return p + p / np.linalg.norm(p, axis=1, keepdims=True) * o[:, None]


def cut_letters(text, cap, fat, most):
    """The outlines of a line of type, flat, its middle at 0: points and directed rims (stone lies on their right)."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    cu.body, cu.size, cu.resolution_u, cu.offset, cu.space_character = text, cap / 0.692, 3, fat, 1.07
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    v = np.array([x.co[:2] for x in me.vertices])
    t = np.array([x.vertices for x in me.loop_triangles])
    bpy.data.objects.remove(ob)
    _, first, inv = np.unique(np.round(v, 4), axis=0, return_index=True, return_inverse=True)
    v, t = v[first], inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    side = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    t[side < 0] = t[side < 0][:, ::-1]
    t = t[np.unique(np.sort(t, 1), axis=0, return_index=True)[1]]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    _, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True)
    rim = e[cnt[inv.reshape(-1)] == 1]
    w = np.ptp(v[:, 0])
    v = v - [(v[:, 0].min() + v[:, 0].max()) / 2, 0]
    if w > most:
        v = v * [most / w, most / w * 0.45 + 0.55]
    return v, t, rim


def in_rims(p, a, b):
    y0, y1 = a[None, :, 1], b[None, :, 1]
    cr = (y0 > p[:, 1:2]) != (y1 > p[:, 1:2])
    xs = a[None, :, 0] + (p[:, 1:2] - y0) / np.where(np.abs(y1 - y0) < 1e-12, 1e-12, y1 - y0) * (b[None, :, 0] - a[None, :, 0])
    return (np.sum(cr & (xs > p[:, 0:1]), 1) % 2) == 1


def jade_board(name, years, seed):
    """A slab of nephrite a hand and a half thick: its brown rind left on the sides, a broad bevel ground round it, the
    field sunk between, and the words cut into that field, with light in the bottom of the cuts."""
    r = np.random.default_rng(seed + 100)
    kw, kh, square, off, hue, lum = CUTS[seed % 7]
    w, h = BW * kw, BH * kh
    rim = slab_outline(w, h, square, off, seed + 3)
    n = len(rim)
    hue = np.array(hue) * [0.86, 1.30, 0.82]

    def inset(d):
        return rim * [1 - 2 * d / w, 1 - 2 * d / h]

    def stone_tint(p, rind):
        """Cloudy grey-green with milky veins and dark flecks; russet where the skin of the boulder is left."""
        q = np.c_[p[:, 0] * 0.55 + p[:, 2] * 0.35, p[:, 2] * 1.5 - p[:, 0] * 0.12, np.full(len(p), seed * 1.7)]
        bend = q + 0.55 * np.c_[noise(q * 1.7, seed + 2), noise(q * 1.7 + 9, seed + 3), q[:, 0] * 0]
        cloud = fbm(bend, 4, seed)
        milk = np.clip(1 - np.abs(fbm(bend * 1.25 + 4, 4, seed + 11)) / 0.085, 0, 1) ** 1.4 * smooth(-0.25, 0.35, fbm(q * 0.7 + 7, 2, seed + 5))
        fleck = smooth(0.36, 0.56, fbm(q * 3.4, 3, seed + 21))
        k = lum * (0.86 + 0.75 * cloud)[:, None] * hue
        k = k * (1 - 0.55 * fleck[:, None])
        k = k + milk[:, None] * np.array([0.66, 0.46, 0.76]) * 0.75
        # The skin eats into the stone unevenly, along its flaws.
        eat = np.clip(rind + 0.9 * smooth(0.12, 0.5, fbm(q * 1.3 + 3, 3, seed + 31)) * np.clip(rind * 3, 0, 1), 0, 1)[:, None]
        skin = np.array([0.98, 0.205, 0.20]) * (0.62 + 0.55 * fbm(q * 4, 3, seed + 41))[:, None]
        return np.clip(k * (1 - eat) + skin * eat, 0.03, 1.95)
    # -- sides, bevel and the raised edge round the field: (inset, y, rind, open air)
    rows = [(0.0, 0.24, 1.0, 0.5), (0.0, -0.02, 1.0, 0.9), (0.012, -0.055, 0.95, 1), (0.034, -0.078, 0.62, 1), (0.175, -0.205, 0.12, 1), (0.195, -0.214, 0.03, 1), (0.255, -0.212, 0.0, 1), (0.268, -0.204, 0.0, 0.8), (0.282, -0.168, 0.0, 0.42)]
    V, rind, air = [], [], []
    for d, y, q, o in rows:
        e = inset(d)
        v = np.c_[e[:, 0], np.full(n, y), e[:, 1]]
        if 0.0 < d < 0.2 or y < 0 and d == 0:
            v[:, 1] += 0.012 * fbm(v * [1.6, 1, 1.6] + seed, 3, seed + 1)
        V.append(v)
        rind.append(np.full(n, q))
        air.append(np.full(n, o))
    V, rind, air = np.concatenate(V), np.concatenate(rind), np.concatenate(air)
    ids = np.arange(n * len(rows)).reshape(len(rows), n)[:, np.arange(n + 1) % n]
    f = np.stack([ids[:-1, :-1], ids[1:, :-1], ids[1:, 1:], ids[:-1, 1:]], -1).reshape(-1, 4)
    body = Part(V, f, None, 'jade')
    if face_normals(body.v, body.f)[4 * n:5 * n, 1].sum() > 0:
        body.flip()
    body.c = stone_tint(V, rind)
    # The edge the light runs along has been polished by sleeves.
    body.c[5 * n:7 * n] *= 1.35
    body.c[8 * n:] *= 0.5
    body.m[:, 0] = air
    # -- the field, with the words cut out of it
    Y, field = -0.168, inset(0.282)
    v1, t1, e1 = cut_letters(name, 0.62, 0.010, 3.95)
    v2, t2, e2 = cut_letters(years, 0.285, 0.006, 3.0)
    v1, v2 = v1 + [0, -0.10], v2 + [0, -0.74]
    g2, ge = np.concatenate([v1, v2]), np.concatenate([e1, e2 + len(v1)])
    X, Z = np.meshgrid(np.arange(-w / 2, w / 2, 0.115), np.arange(-h / 2, h / 2, 0.105), indexing='ij')
    X = X + 0.0575 * (np.arange(X.shape[1]) % 2)
    grid = np.stack([X.ravel(), Z.ravel()], 1)
    fi = np.arange(n)
    grid = grid[in_rims(grid, inset(0.35)[fi], inset(0.35)[(fi + 1) % n])]
    # The dark line of a cut: points a finger off the letters keep the shade close to them.
    away = np.linalg.norm(grid[:, None] - g2[None], axis=2).min(1)
    grid = grid[away > 0.045]
    pts = np.concatenate([g2, field, grid])
    edges = np.concatenate([ge, np.stack([fi, (fi + 1) % n], 1) + len(g2)])
    ov, _, of, _, _, _ = delaunay_2d_cdt([Vector(q) for q in pts], [tuple(int(k) for k in e) for e in edges], [], 1, 1e-5)
    ov, of = np.array([q[:] for q in ov]), np.array([q[:3] for q in of])
    mid_ = ov[of].mean(1)
    of = of[~in_rims(mid_, g2[ge[:, 0]], g2[ge[:, 1]])]
    turn = np.cross(ov[of[:, 1]] - ov[of[:, 0]], ov[of[:, 2]] - ov[of[:, 0]]) < 0
    of[turn] = of[turn][:, ::-1]
    F = Part(np.c_[ov[:, 0], np.full(len(ov), Y), ov[:, 1]], of, None, 'jade')
    near = np.concatenate([np.linalg.norm(ov[k:k + 500, None] - g2[None], axis=2).min(1) for k in range(0, len(ov), 500)])
    edge_ = np.concatenate([np.linalg.norm(ov[k:k + 500, None] - field[None], axis=2).min(1) for k in range(0, len(ov), 500)])
    shade = (0.42 + 0.58 * smooth(0.0, 0.075, near)) * (0.55 + 0.45 * smooth(0.0, 0.22, edge_))
    # Light soaks a hand's breadth into the stone round the cuts.
    soak = 0.24 * np.exp(-((near - 0.09) / 0.10) ** 2) * (near > 0.03)
    F.c = stone_tint(F.v, near * 0) * shade[:, None] + soak[:, None] * np.array([1.5, 0.52, 0.45])
    F.m[:, 0] = 0.55 + 0.45 * smooth(0.0, 0.3, edge_)
    out = [body, F]
    for v, t, e, deep, glow in ((v1, t1, e1, 0.050, (0.52, 0.66, 0.84)), (v2, t2, e2, 0.028, (0.44, 0.48, 0.52))):
        m = len(v)
        t = t.copy()
        out.append(Part(np.c_[v[:, 0], np.full(m, Y + deep), v[:, 1]], t, None, 'glyph_gold').dye(np.array(glow)))
        wall = np.concatenate([np.c_[v[:, 0], np.full(m, Y), v[:, 1]], np.c_[v[:, 0], np.full(m, Y + deep), v[:, 1]]])
        W_ = Part(wall, np.stack([e[:, 1], e[:, 0], e[:, 0] + m, e[:, 1] + m], 1), None, 'jade')
        W_.c = np.concatenate([np.full((m, 3), 1.0) * [0.16, 0.07, 0.10], np.full((m, 3), 1.0) * [0.95, 0.42, 0.40]])
        W_.m[:, 0] = np.r_[np.full(m, 0.6), np.full(m, 0.25)]
        out.append(W_)
    # Two old cracks, one of them mended with gold.
    for k in range(2):
        x0 = r.uniform(-0.42, 0.42) * w
        z0 = h / 2 - 0.29 if k else -h / 2 + 0.29
        q = [np.array([x0, z0])]
        while len(q) < 7:
            q.append(q[-1] + [r.normal(0.05 * (1 if x0 < 0 else -1), 0.05), (-1 if k else 1) * r.uniform(0.04, 0.10)])
        q = np.array(q)
        if np.linalg.norm(q[:, None] - g2[None], axis=2).min() < 0.10:
            q = q[:4]
        wd = np.linspace(0.013, 0.003, len(q))[:, None]
        nrm = np.gradient(q, axis=0)
        nrm = np.stack([-nrm[:, 1], nrm[:, 0]], 1) / np.linalg.norm(nrm, axis=1, keepdims=True)
        a_, b_ = q - nrm * wd, q + nrm * wd
        m = len(q)
        i_ = np.arange(m - 1)
        c_ = Part(np.concatenate([np.c_[a_[:, 0], np.full(m, Y - 0.004), a_[:, 1]], np.c_[b_[:, 0], np.full(m, Y - 0.004), b_[:, 1]]]), np.stack([i_, i_ + 1, i_ + 1 + m, i_ + m], 1), None, 'gold_leaf' if (seed + k) % 5 == 0 else 'jade')
        if face_normals(c_.v, c_.f)[:, 1].sum() > 0:
            c_.flip()
        out.append(c_.dye((1.3, 1.2, 1.0) if (seed + k) % 5 == 0 else (0.20, 0.08, 0.10)))
    return join(out)


def clamp():
    """A bronze claw that holds a slab to the wall, seen from the front: it reaches over the bevel to the raised edge."""
    return join([box((0.24, 0.05, 0.20), 0.015, mat='verdigris').move(0, -0.235, -0.12), box((0.22, 0.30, 0.09), 0.02, mat='verdigris').move(0, -0.12, 0.12), box((0.30, 0.10, 0.16), 0.02, mat='verdigris').move(0, -0.13, 0.03), box((0.20, 0.40, 0.12), 0.02, mat='verdigris').move(0, 0.05, 0.13), lathe([(0.05, 0), (0.045, 0.03), (0, 0.045)], 8, 'bronze').rot('X', 90).move(0, -0.18, 0.03)])


for i, ((name, years), (x, z)) in enumerate(zip(ROLES, AT)):
    # They lean out over the visitor, as boards do that hang under a roof: no lamp on the square mirrors in the words.
    m = W @ T(x, FACE - 0.27, z) @ R('X', 6.0 if z > 4 else 9.0) @ R('Y', g.normal(0, 0.5))
    ob = put(jade_board(name, years, i), f'role{i}', C, m, angle=40)
    ob.data['open'] = True  # its shading is painted, a bake only smears it over the long faces
    for sx in (-1, 1):
        for sz in (-1, 1):
            put(shared('wall.clamp', clamp), 'wall.clamp', C, m @ T(sx * (1.75 + g.normal(0, 0.06)), 0, sz * (BH / 2 - 0.02)) @ (np.eye(4) if sz > 0 else R('Y', 180)))

# ------------------------------------------------------------ a lower wing on either side, turned to the visitor
WW, WT, TURN = 4.5, 5.5, 33


def wing_boards():
    P, x = [], 0.25
    while x < WW - 0.01:
        w = min(g.uniform(0.26, 0.42), WW - x)
        q = box((w - 0.01, 0.10, WT - 0.95), 0.012, seg=(1, 1, 4), mat='timber_dark', inset=0.02).move(x + w / 2, -0.12 + g.normal(0, 0.010), (WT + 0.75) / 2)
        q.dye(np.clip(g.normal(0.95, 0.2), 0.5, 1.4) * np.array([1.03, 1.0, 0.95]))
        P.append(q)
        x += w
    P.append(beam(WW + 0.3, 0.46, 0.44, 15, over=0.1).move(WW / 2, 0, WT - 0.24))
    P.append(beam(WW + 0.3, 0.30, 0.44, 16, mat='timber_red').move(WW / 2, 0, 0.92))
    P.append(box((WW + 0.6, 0.62, 0.12), 0.02, seg=(4, 1, 1), grain=0, mat='timber_red').move(WW / 2, 0, WT + 0.05))
    P.append(join([stone((1.55, 1.7, 0.80), 200 + k, 0.6, 0.012, 0.07, mat='step', bottom=False).move((k + 0.5) * 1.58 - 0.02, 0, 0.36) for k in range(3)]))
    p = join(P)
    p.bare(fbm(p.v * np.array([1.2, 1, 0.5]), 3, 19) > 0.34)
    return p


wr = BigRoof(WW / 2 + 0.95, 1.42, WT + 0.24, tile=1.0, rafter=0.85, spacing=0.29, lift=0.62, push=0.22, gable=1.0, reach=2.2, seed=14, sag=0.08, slope=0.32, curve=0.17, overhang=1.05)
wu, wa = wr.below()
wc, wb = wr.crests(0.46, 0.30, 0.36)
WLAY = wr.patches(ruin=1.0) + wa + gather(wb)
WPOST = column(0.27, WT - 0.7, 81, cracks=3, bare_to=2.4)
WING = {}
for s in (-1, 1):
    Q = W @ T(s * (XP + 0.42), -0.15, 0) @ R('Z', -s * TURN)
    WING[s] = Q
    F = Q if s > 0 else Q @ T(-WW, 0, 0)
    put(wing_boards(), f'wing.boards{s}', C, F, lit=True)
    put(WPOST if s < 0 else bpy.data.meshes['wing.post'], 'wing.post', C, Q @ T(s * WW, 0, 0.72))
    Z = Q @ T(s * WW / 2, 0, 0) @ R('Y', 0.5 * s)
    for q, nm in ((wu, 'under'), (wc, 'ridges'), (wr.gables(), 'gables')):
        put(q if s < 0 else bpy.data.meshes['wing.' + nm], 'wing.' + nm, C, Z)
    for nm, m in WLAY:
        put(PIECES[nm], 'tile', C, Z @ m, tint=weather(m[:3, 3], 8 + s) if nm[:3] in ('run', 'eav') else None)
    for e in (-1, 1):
        a_, b_ = wr.ends()
        zr = wr.at(np.array([0.0]), np.array([-1e-6]), np.array([wr.yh]))[0, 2]
        if e == s:
            put(ch, 'chiwen', C, Z @ T((b_ if e > 0 else a_), 0, zr) @ (HALF if e > 0 else np.eye(4)) @ S(0.72))

# ------------------------------------------------------------ the orders
kinds = {}


def variant(name, make):
    me = kit.to_mesh(lifted(make()), 'slip.' + name)
    kinds[name] = me
    return me


rr = np.random.default_rng(77)
PAPER = []
for k in range(9):  # sheets, singly and in untidy pairs
    w, h = [(0.24, 0.44), (0.30, 0.36), (0.20, 0.52), (0.36, 0.50), (0.17, 0.36), (0.28, 0.62), (0.42, 0.34), (0.22, 0.30), (0.33, 0.70)][k]
    PAPER.append((variant(f'paper{k}', lambda: sheet(w, h, rr, curl=0.10 * h / 0.5 + 0.02, hold='torn' if k % 3 == 2 else 'top')), w, h))
for k in range(4):  # a nail with three or four orders on it
    n = 3 + k % 2

    def bunch():
        P = []
        for j in range(n):
            w, h = rr.uniform(0.15, 0.26), rr.uniform(0.32, 0.56)
            P.append(sheet(w, h, rr, curl=0.10, ink=j == n - 1).rot('Y', rr.normal(0, 11)).move(rr.normal(0, 0.05), -0.012 * j, rr.normal(0, 0.02)))
        return join(P)
    PAPER.append((variant(f'bunch{k}', bunch), 0.36, 0.52))
BAM = [(variant(f'bamboo{k}', lambda: bamboo(n, h, rr)), n * 0.034, h) for k, (n, h) in enumerate(((9, 0.42), (13, 0.50), (6, 0.36), (17, 0.44)))]
WOOD = [(variant(f'tablet{k}', lambda: tablet(w, h, rr)), w, h + 0.3) for k, (w, h) in enumerate(((0.13, 0.36), (0.16, 0.42), (0.11, 0.30)))]
taken = [(x - BW / 2 - 0.02, x + BW / 2 + 0.02, z - BH / 2 - 0.03, z + BH / 2 + 0.05) for x, z in AT]
hung = 0
INK = [(1, 1, 1)] * 9 + [(0.80, 0.70, 0.55)] * 5 + [(0.62, 0.50, 0.38)] * 3 + [(1.05, 0.30, 0.22)] * 2 + [(1.1, 0.80, 0.35)] * 2


def pin(q, x, z, y=FACE, tilt=None, m0=None):
    global hung
    me, w, h = q
    s = g.uniform(0.82, 1.2)
    t = g.normal(0, 6) if tilt is None else tilt
    c = np.clip(g.normal(1, 0.12), 0.7, 1.3) * np.array(INK[int(g.integers(len(INK)))] if q in PAPER else (1, 1, 1))
    put(me, 'slip', C, (W if m0 is None else m0) @ T(x, y - 0.010 - g.uniform(0, 0.055), z) @ R('Y', t) @ S(s) @ T(0, 0, -LIFT), tint=tuple(float(v) for v in c))
    hung += 1


def cover(x0, x1, z0, z1, dx, dz, full, y=FACE, m0=None, busy=()):
    """Orders side by side and over one another, row above row, with bare places where somebody took them down."""
    z, row = z1, 0
    while z > z0 + 0.25:
        x = x0 + (row % 2) * dx / 2 + g.uniform(0, dx * 0.4)
        while x < x1:
            u, v = x + g.normal(0, dx * 0.18), z + g.normal(0, dz * 0.16)
            k = g.random()
            q = (PAPER if k < 0.74 else BAM if k < 0.90 else WOOD)
            q = q[int(g.integers(len(q)))]
            w, h = q[1] * 1.0, q[2] * 1.0
            hole = fbm(np.array([[u * 0.55 + z0, v * 0.55, x0]]), 2, 6)[0] > full
            hit = any(u + w * 0.42 > a and u - w * 0.42 < b and v > c_ and v - h * 0.9 < d for a, b, c_, d in busy)
            if not hole and not hit and v - h > z0 - 0.1 and x0 + w / 2 < u < x1 - w / 2:
                pin(q, u, v, y, m0=m0)
            x += dx
        z -= dz
        row += 1


cover(-XP + 0.62, XP - 0.62, BASE + 0.50, 4.36, 0.30, 0.34, 0.42, busy=taken)
cover(-XP + 0.62, XP - 0.62, 4.72, TOP - 0.80, 0.30, 0.34, 0.45, busy=taken)
for s in (-1, 1):
    cover(*sorted((s * 0.42, s * (WW - 0.32))), 1.12, WT - 0.52, 0.29, 0.33, 0.36, -0.18, WING[s])
    for k in range(9):
        pin(WOOD[int(g.integers(3))], s * (0.5 + k * 0.45), WT - 0.40, -0.26, g.normal(0, 2), WING[s])
# A row of them hangs from the great beam, over the heads of the slabs, and wooden ones from the sill.
for x in np.arange(-XP + 0.7, XP - 0.6, 0.31):
    if abs(x) > 2.2 and g.random() < 0.72:
        pin((PAPER[:9] + WOOD + BAM[:2])[int(g.integers(14))], x + g.normal(0, 0.05), TOP - 0.80, FACE - 0.13, g.normal(0, 3))
    if g.random() < 0.55:
        pin(WOOD[int(g.integers(3))], x + g.normal(0, 0.05), BASE + 0.10, FACE - 0.10, g.normal(0, 2))
print('orders on the wall', hung)

# ------------------------------------------------------------ lines strung with orders, out into the sun
LINE = [(variant(f'line{k}', lambda: join([sheet(rr.uniform(0.15, 0.24), rr.uniform(0.34, 0.62), rr, curl=0.10, ink=k % 2 == 0).move((j - 1) * 0.29, 0, 0) for j in range(3)])), 0.87) for k in range(6)]
RIB = [(variant(f'ribbon{k}', lambda: ribbon(rr.uniform(0.7, 1.5), rr, 0.08)), 0.2) for k in range(3)]


def line(a, b, sag, seed):
    """A cord from a to b (stop's plan) with orders on clips all along."""
    global hung
    r = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, 18)[:, None]
    P = a * (1 - t) + b * t - np.array([0, 0, 1.0]) * sag * 4 * t * (1 - t)
    put(tube(P, 0.016, 4, mat='rope'), 'line.cord', C, O)
    L = np.linalg.norm(b - a)
    yaw = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    s = 0.5
    while s < L - 0.6:
        q = LINE[int(r.integers(6))] if r.random() < 0.84 else RIB[int(r.integers(3))]
        u = (s + q[1] / 2) / L
        p = a * (1 - u) + b * u - np.array([0, 0, 1.0]) * sag * 4 * u * (1 - u)
        dz = (b[2] - a[2]) - sag * 4 * (1 - 2 * u)
        c = np.clip(r.normal(1.15, 0.2), 0.8, 1.6)
        ink = ((1.0, 1.0, 1.0), (1.0, 1.0, 1.05), (0.95, 0.85, 0.7), (1.1, 0.33, 0.25), (0.75, 0.62, 0.48))[int(r.choice(5, p=(0.38, 0.27, 0.15, 0.10, 0.10)))]
        put(q[0], 'slip', C, O @ T(*p) @ R('Z', yaw + (180 if r.random() < 0.5 else 0)) @ R('Y', -math.degrees(math.atan2(dz, L)) * 0) @ R('X', r.normal(0, 6)) @ T(0, 0, -LIFT), tint=tuple(float(c * v) for v in ink), flags='noshadow' if r.random() < 0.5 else None)
        hung += 1
        s += q[1] + (0.05 if r.random() < 0.9 else r.uniform(0.3, 0.9))


line((-XP - 1.6, -31.6, 8.9), (-17.0, -40.6, 8.6), 1.15, 1)
line((-XP - 1.4, -30.0, 9.3), (-25.0, -6.6, 6.0), 1.5, 2)
line((XP + 1.6, -31.6, 8.9), (17.0, -40.6, 8.6), 1.05, 3)
line((XP + 1.4, -30.0, 9.3), (25.0, -6.6, 6.0), 1.4, 4)
line((17.0, -40.6, 9.0), (22.8, -27.4, 9.0), 1.5, 5)
line((-17.0, -40.6, 9.0), (-22.5, -27.0, 9.0), 1.6, 6)
line((XP + 0.9, -28.2, 9.4), (22.8, -27.4, 8.6), 1.3, 7)
print('orders in all', hung)

# ------------------------------------------------------------ lanterns under the eave
for i, (x, glow, big) in enumerate(((-XP + 0.1, 0.95, 1), (XP - 0.1, 0.7, 1), (-4.3, 0.8, 0.72), (4.3, 0.5, 0.72))):
    z = 9.0 if abs(x) > 5 else 9.05
    drop = 0.35
    me = kit.to_mesh(silk_lantern(1.05, 0.48, 70 + i, drop, glow, 0.35), f'wall.lantern{i}')
    put(me, me.name, C, W @ T(x, -1.62, z) @ R('X', g.normal(0, 2)) @ R('Z', g.uniform(0, 360)) @ S(big))
    lamp(x, -31.75, z - drop - 0.7, 0.55 * glow, 7.5, 0.4, 0.75 + 0.3 * glow)

# ------------------------------------------------------------ what people have left lying before it


def crate(w, d, h, seed):
    r = np.random.default_rng(seed)
    P = [box((w, d, h), 0.012, seg=(4, 3, 3), grain=0, mat='timber_dark', inset=0.10)]
    for z in (-h / 2 + 0.05, h / 2 - 0.05):
        P.append(box((w + 0.05, d + 0.05, 0.08), 0.01, grain=0, mat='timber_dark').move(0, 0, z))
    for s in (-1, 1):
        for t in (-1, 1):
            P.append(box((0.08, 0.08, h + 0.02), 0.01, mat='timber_dark').move(s * w / 2, t * d / 2, 0))
    p = join(P).move(0, 0, h / 2 + 0.01)
    p.dye(r.uniform(1.5, 1.95) * np.array([1.05, 0.95, 0.80]))
    p.bare(fbm(p.v * 2 + seed, 3, seed) > 0.15)
    return p


def scroll(L, r_, seed):
    a = tube([(-L / 2, 0, 0), (0, 0, 0), (L / 2, 0, 0)], r_, 9, mat='old_paper')
    k = [tube([(s * (L / 2 - 0.01), 0, 0), (s * (L / 2 + 0.06), 0, 0)], r_ * 0.5, 7, mat='timber_dark') for s in (-1, 1)]
    return join([a] + k + [lathe([(r_ * 1.03, -0.02), (r_ * 1.10, 0), (r_ * 1.03, 0.02)], 9, 'cloth_red').rot('Y', 90)])


def basket(r_, h, seed):
    b = lathe([(r_ * 0.72, 0), (r_ * 0.86, h * 0.3), (r_ * 0.97, h * 0.7), (r_, h), (r_ * 0.93, h), (r_ * 0.85, h * 0.6), (0.0, h * 0.45)], 22, 'bamboo', lambda a, i: 1 + 0.02 * np.sin(a * 11 + i * 2))
    return b


def desk():
    w, d, h = 2.0, 0.85, 0.82
    P = [box((w, d, 0.07), 0.014, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, 0, h)]
    for s in (-1, 1):
        P.append(tube(kit.spline([(s * (w / 2 - 0.14), -d / 2 + 0.1, h), (s * (w / 2 - 0.05), -d / 2 + 0.07, h * 0.5), (s * (w / 2 - 0.12), -d / 2 + 0.1, 0)], 7), 0.04, 6, mat='timber_dark'))
        P.append(tube(kit.spline([(s * (w / 2 - 0.14), d / 2 - 0.1, h), (s * (w / 2 - 0.05), d / 2 - 0.07, h * 0.5), (s * (w / 2 - 0.12), d / 2 - 0.1, 0)], 7), 0.04, 6, mat='timber_dark'))
        P.append(box((0.06, d - 0.2, 0.07), 0.01, mat='timber_dark').move(s * (w / 2 - 0.12), 0, h - 0.14))
    z = h + 0.04
    P.append(box((0.55, 0.36, 0.035), 0.004, mat='old_paper').move(-0.35, -0.08, z + 0.02))
    P.append(box((0.42, 0.30, 0.02), 0.004, mat='old_paper').move(0.12, -0.12, z + 0.01).rot('Z', 3))
    for k in range(5):
        P.append(scroll(0.42, 0.035, k).rot('Z', 80 + k * 5).move(0.55 + 0.075 * k, 0.12, z + 0.035))
    P.append(lathe([(0.055, 0), (0.07, 0.10), (0.06, 0.16), (0.045, 0.14), (0, 0.03)], 10, 'jade').move(-0.78, 0.18, z))
    for k in range(4):
        a = k * 1.5
        P.append(tube([(-0.78, 0.18, z + 0.05), (-0.78 + 0.05 * math.cos(a), 0.18 + 0.05 * math.sin(a), z + 0.34)], 0.008, 4, mat='bamboo'))
    P.append(box((0.20, 0.13, 0.03), 0.01, mat='basalt').move(-0.78, -0.18, z + 0.015))
    return join(P)


def ladder(L, w, n):
    P = [tube([(s * w / 2, 0, 0), (s * w / 2 * 0.86, 0, L)], [0.045, 0.036], 7, mat='bamboo') for s in (-1, 1)]
    for i in range(n):
        z = (i + 0.7) * L / n
        P.append(tube([(-w / 2 - 0.05, 0, z), (w / 2 + 0.05, 0, z + 0.01)], 0.024, 6, mat='bamboo'))
        P += [lathe([(0.052, -0.035), (0.058, 0), (0.052, 0.035)], 7, 'rope').move(s * w / 2 * (1 - 0.14 * z / L), 0, z) for s in (-1, 1)]
    return join(P)


put(ladder(4.3, 0.56, 11), 'wall.ladder', C, W @ T(-10.5, -1.42, BASE) @ R('Z', 5) @ R('X', -14.5))
put(desk(), 'wall.desk', C, W @ T(10.9, -3.6, 0.02) @ R('Z', -14))
put(lathe([(0.22, 0), (0.24, 0.05), (0.19, 0.25), (0.24, 0.44), (0.22, 0.48), (0, 0.48)], 14, 'timber_red'), 'wall.stool', C, W @ T(10.7, -2.6, 0.02))
cr = [kit.to_mesh(crate(w, d, h, k), f'wall.crate{k}') for k, (w, d, h) in enumerate(((1.1, 0.75, 0.62), (0.8, 0.6, 0.5), (0.65, 0.65, 0.72)))]
for k, x, y, z, a in ((0, -11.6, -4.6, 0, 12), (1, -11.5, -4.65, 0.63, 24), (2, -12.9, -4.9, 0, -8), (0, 13.6, -4.4, 0, -20), (1, 14.8, -4.9, 0, 30), (2, 13.7, -4.4, 0.63, 6)):
    put(cr[k], 'wall.crate', C, W @ T(x, y, z + 0.01) @ R('Z', a))
bk = kit.to_mesh(join([basket(0.36, 0.62, 1)] + [scroll(0.75, 0.04, k).rot('Y', 90 + g.normal(0, 9)).rot('X', g.normal(0, 9)).move(g.uniform(-0.2, 0.2), g.uniform(-0.2, 0.2), 0.62) for k in range(9)]), 'wall.basket')
for x, y, z in ((-8.9, -1.05, BASE), (8.8, -1.1, BASE), (9.6, -1.0, BASE), (12.3, -4.4, 0.02), (-12.2, -4.0, 0.02), (3.2, -1.05, BASE)):
    put(bk, 'wall.basket', C, W @ T(x, y, z) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.85, 1.1)))
can = [kit.to_mesh(candles(k, 13 - 3 * k), f'candles{k}') for k in range(2)]
for k, (x, y, z) in enumerate(((-6.4, -1.15, BASE), (-5.6, -1.2, BASE), (0.4, -1.2, BASE), (6.3, -1.2, BASE), (-12.3, -2.9, 0.02), (12.4, -2.7, 0.02))):
    put(can[k % 2], 'candles', C, W @ T(x, y, z) @ R('Z', g.uniform(0, 360)) @ S(0.9))
    if k % 2 == 0:
        # Close to the wall and low: its mirror image then falls under the slabs, not on their words.
        lamp(x, -31.2, z + 0.13, 0.17, 4.5, 0.25, 0.9)
# Orders that came loose lie on the step and the paving.
for k in range(34):
    x, y = g.uniform(-13, 13), -1.6 - abs(g.normal(0, 2.6))
    z = BASE if y > -1.75 else 0.5 if y > -1.7 else 0.03 + (0.5 * (1 - min(1, (-1.70 - y) / 1.45)) if abs(x) < 9.5 else 0)
    if y > -3.2 and y < -1.7:
        continue
    q = PAPER[int(g.integers(8))]
    m = W @ T(x, y, z + 0.015) @ R('Z', g.uniform(0, 360)) @ R('X', -88) @ S(0.9)
    put(q[0], 'slip', C, m @ T(0, 0, -LIFT), tint=(0.85, 0.83, 0.8))
save(C)
