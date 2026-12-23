"""The forge's court: paving, archway 炼器峰, two workshops, the bridgehead's gate, banners, lanterns, and the smiths'
gear. box.sh run forge/court.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

fresh()
from carving import plaque
from ground import flag, split, steps, wall
from props import lantern_core, rail_panel, rail_post, silk_lantern, stone_lantern, weed
from roofs import lay
from gear import anvil, basket, bellows, ore, rack, trough, wheels
from timber import Roof, beam, column, dougong, fist, flower_panel, spandrel, strap

C = Coll('court')
g = np.random.default_rng(404)
SP = (-45.0, 75.0, 195.0)


# ------------------------------------------------------------ paving
def sink(x, y):
    p = np.stack([x * 0.13, y * 0.13, np.zeros_like(x)], -1)
    hot = np.exp(-(np.hypot(x - RC[0], y - RC[1]) / 13.0) ** 4)
    return -0.060 * smooth(0.10, 0.55, fbm(p, 2, 14)) * (1 - hot) + 0.012 * noise(np.stack([x * 0.31, y * 0.31, np.zeros_like(x)], -1), 6)


def water(x, y):
    return np.maximum(-0.036, sink(x, y) - 0.0085)


def edge(x, y):
    """Metres inside the paved part (minus: outside), with a ragged border."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    dx, dy = np.abs(x + 1.0) - 27.0, np.abs(y + 14.5) - 27.0
    r = 9.0
    qx, qy = np.maximum(dx + r, 0), np.maximum(dy + r, 0)
    d = np.hypot(qx, qy) + np.minimum(np.maximum(dx + r, dy + r), 0) - r
    return -d + 2.6 * fbm(np.stack([x * 0.12, y * 0.12, x * 0], -1), 3, 9)


KEEP_OUT = [((-19.2, 19.2), (11.0, 60)), ((-4.4, 4.4), (7.9, 12)), ((-41.5, -24.8), (-1.8, 12)), ((24.8, 41.5), (-1.8, 12))]
stones = []


def lay_stone(x0, x1, y0, y1, worn=0.0, base=0.0, keep=1.0):
    j = lambda: g.uniform(0.004, 0.016)
    P = [(x0 + j(), y0 + j()), (x1 - j(), y0 + j()), (x1 - j(), y1 - j()), (x0 + j(), y1 - j())]
    c = np.mean(P, 0)
    rr = math.hypot(c[0] - RC[0], c[1] - RC[1])
    far = max(math.hypot(x - RC[0], y - RC[1]) for x in (x0, x1) for y in (y0, y1))
    if far < 14.9 or any(a[0] < c[0] < a[1] and b[0] < c[1] < b[1] for a, b in KEEP_OUT):
        return
    e_ = float(edge(c[0], c[1]))
    if g.random() > keep * float(smooth(-1.6, 1.4, e_)):
        return
    big = [P] if g.random() > 0.06 else list(split(P, g))
    e = 0.4
    at = lambda dx, dy: float(sink(np.array(c[0] + dx), np.array(c[1] + dy)))
    sl = lambda: g.choice([-1, 1]) * g.gamma(2.2, 0.0026) * (1.8 if e_ < 2 else 1)
    gx, gy = (at(e, 0) - at(-e, 0)) / (2 * e) * 0.7 + sl(), (at(0, e) - at(0, -e)) / (2 * e) * 0.7 + sl()
    dz = g.normal(0, 0.006) + (-g.uniform(0.012, 0.03) if g.random() < 0.12 else 0)
    tone_ = np.clip(g.normal(0.66, 0.13), 0.36, 1.1) * (1 + np.array([0.045, 0.0, -0.06]) * g.normal(0, 1))
    plain = c[1] > 3 or c[0] < -21 or c[0] > 25 or c[1] < -40
    num = g.beta(1.3, 1.5)
    for q in big:
        q = np.array(q)
        if min(np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0])) < 0.10:
            continue
        ch = [k for k in range(4) if g.random() < 0.07]
        m = q.mean(0) - c
        p = flag(q, base + at(0, 0) + dz + m[0] * gx + m[1] * gy, gx, gy, g, water, dish=worn, chips=ch, plain=plain, number=num, skirt=0.10 if e_ < 2.5 else 0)
        x, y = p.v[:, 0], p.v[:, 1]
        rv = np.hypot(x - RC[0], y - RC[1])
        burnt = np.clip(0.55 * smooth(22, 13, rv) + 0.45 * fbm(np.stack([x * 0.22, y * 0.22, x * 0], -1), 3, 21), 0, 0.72)
        p.c[:, :3] = np.tile(np.clip(tone_, 0.35, 1.4), (len(x), 1)) * (0.72 + 0.28 * p.m[:, :1]) * (1 - burnt[:, None] * np.array([0.80, 0.84, 0.90]))
        p.m[:, 2] = np.clip(0.8 * (1 - p.m[:, 0]) + 0.35 * fbm(np.stack([x * 0.35, y * 0.35, x * 0], -1), 3, 9) + 0.5 * float(smooth(4, 0, e_)) - 0.4 * smooth(20, 14, rv), 0, 1)
        stones.append(p)


y = -43.0
while y < -21.0:  # the way in
    d = g.uniform(1.4, 2.2)
    c = g.normal(0, 0.25)
    lay_stone(-2.4, c, y, y + d, 0.008)
    lay_stone(c, 2.4, y, y + d, 0.008)
    y += d
for s in (-1, 1):
    y = -43.0
    while y < -21.0:
        d = g.uniform(1.6, 2.8)
        a, b = sorted((s * 2.4, s * 2.95))
        lay_stone(a, b, y, y + d, base=0.018)
        y += d
y = -43.0
while y < 15:
    d = g.uniform(0.95, 1.5)
    inner = y < -21.0
    for s in (-1, 1):
        x = 2.95 if inner else 0.0
        if not inner:
            x = g.uniform(-0.4, 0.4) if s > 0 else -x0_
        if s > 0:
            x0_ = x
        while x < 34:
            w = g.uniform(1.2, 2.5) * (1.35 if x > 20 else 1)
            a, b = (s * x, s * (x + w)) if inner or s > 0 else (-(x + w), -x)
            a, b = min(a, b), max(a, b)
            lay_stone(a, b, y, y + d, worn=0.003 if x < 8 else 0)
            x += w
    y += d
floor = join(stones)
print('floor', floor.tris, len(stones))
C.put(floor, 'court.floor', lit=True, angle=32)

# Round the dais the stones follow the ring, cracked and glazed by the heat.
rg = []
for r0, r1, n in ((7.55, 9.0, 26), (9.02, 10.55, 30), (10.57, 12.40, 36), (13.55, 14.55, 52), (14.57, 15.25, 44)):
    ph = g.uniform(0, 1)
    for k in range(n):
        a0, a1 = (k + ph + 0.012) * 2 * math.pi / n, (k + ph + 0.988) * 2 * math.pi / n
        A = np.linspace(a0, a1, 4)
        rr = np.array([r0 + 0.006, r0 + 0.03, r1 - 0.03, r1 - 0.006])
        zz = np.array([-0.012, 0, 0, -0.012]) + 0.035 + g.normal(0, 0.007)
        V = np.stack([np.stack([q * np.cos(A), q * np.sin(A), np.full(4, h)], 1) for q, h in zip(rr, zz)])
        V = np.concatenate([V, V[-1:] - np.array([0, 0, 0.14])])
        p = Part(V.reshape(-1, 3), quads(np.arange(20).reshape(5, 4)), None, 'paving')
        p.m[:, 0] = np.repeat([0.6, 1, 1, 0.8, 0.3], 4)
        k_ = np.clip(g.normal(0.50, 0.10), 0.25, 0.85)
        p.dye(np.array([1.05, 0.95, 0.86]) * k_)
        p.lay(g.random(), np.full(20, -0.022 + g.normal(0, 0.006)))
        rg.append(p)
p = join(rg)
if face_normals(p.v, p.f)[:, 2].sum() < 0:
    p.flip()
C.put(p, 'court.round', T(RC[0], RC[1], 0), lit=True, angle=35)
n0, n1 = 34, 32
X, Y = np.meshgrid(np.linspace(-29, 27, n0), np.linspace(-43, 13, n1), indexing='ij')
Z = sink(X, Y) - 0.06
Z = np.where(edge(X, Y) < 0.5, -0.35, Z)
bed = Part(np.stack([X, Y, Z], -1).reshape(-1, 3), quads(np.arange(n0 * n1).reshape(n0, n1)), None, 'gravel')
bed.m[:, 2], bed.m[:, 3] = 0.3, 0.5
drop(bed, edge(bed.v[bed.f][..., 0].mean(1), bed.v[bed.f][..., 1].mean(1)) > -0.4)
bed.dye((0.42, 0.40, 0.38))
C.put(bed, 'court.bed')

# ------------------------------------------------------------ balustrade along the drop
posts = [kit.to_mesh(rail_post(k, 1.35, k % 2).dye(0.8), f'post{k}') for k in range(3)]
panels = [kit.to_mesh(rail_panel(1.98, 0.98, s, st).dye(0.8), f'panel{i}') for i, (s, st) in enumerate(((3, 0), (7, 0), (4, 1), (5, 2)))]


def rail_line(P, seed, ruin=0.12, gaps=()):
    P = np.asarray(P, float)
    r = rng(seed)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = int(round(L[-1] / 2.2))
    q = np.stack([np.interp(np.linspace(0, L[-1], n + 1), L, P[:, k]) for k in range(P.shape[1])], 1)
    for i in range(n + 1):
        z = q[i, 2] if P.shape[1] > 2 else 0.0
        if any(a < i < b for a, b in gaps):
            continue
        if r.random() > ruin * 0.4:
            d = q[min(i + 1, n)] - q[max(i - 1, 0)]
            C.put(posts[int(r.integers(3))], 'post', T(q[i, 0], q[i, 1], z) @ R('Z', math.degrees(math.atan2(d[1], d[0])) + r.normal(0, 1.5)) @ R('X', r.normal(0, 1.5)) @ R('Y', r.normal(0, 1.2)))
        if i < n and not any(a <= i < b for a, b in gaps):
            u = r.random()
            if u < ruin * 0.6:
                continue
            k = 3 if u < ruin else 2 if u < ruin * 1.8 else int(r.integers(2))
            m, d = (q[i] + q[i + 1]) / 2, q[i + 1] - q[i]
            l = np.linalg.norm(d[:2])
            C.put(panels[k], 'panel', T(m[0], m[1], z) @ R('Z', math.degrees(math.atan2(d[1], d[0])) + (180 if r.random() < 0.5 else 0)) @ R('X', r.normal(0, 1)) @ S((l - 0.24) / 1.98, 1, 1))


arc = lambda a0, a1, r_, n=40: np.stack([r_ * np.cos(np.radians(np.linspace(a0, a1, n))), -5 + r_ * 0.93 * np.sin(np.radians(np.linspace(a0, a1, n)))], 1)
rail_line(arc(-158, -101, 41.5), 1)
rail_line(arc(-79, -22, 41.5), 2, 0.16)

# ------------------------------------------------------------ timber gates: the archway, and the bridgehead's
DG, dtop = dougong(2, 0.36, 41, pitch=0.24)
DGC, _ = dougong(2, 0.36, 42, pitch=0.24, corner=1)
DG, DGC = kit.to_mesh(DG.dye(0.62), 'gate.dougong'), kit.to_mesh(DGC.dye(0.62), 'gate.dougong.corner')


def pailou(M, bays, name, text=None, seed=0):
    """bays: [(x0, x1, height of the plate)], the tallest first. A roof on each, columns with struts and iron."""
    r = rng(seed)
    cols = {}
    for x0, x1, z in bays:
        for x in (x0, x1):
            cols[x] = max(cols.get(x, 0), z)
    for i, (x, h) in enumerate(sorted(cols.items())):
        rr = 0.36 if h > 6 else 0.31
        c = column(rr, h, 900 + seed + i * 3, cracks=3, bare_to=2.6)
        ft = join([stone((1.15, 1.15, 0.9), 910 + i, 0.4, 0.013, 0.08, mat='carved').move(0, 0, 0.42), stone((1.32, 1.32, 0.24), 920 + i, 0.4, 0.013, 0.08, mat='carved').move(0, 0, 0.10), strap(rr + 0.004, 0.12, seed=i).move(0, 0, 2.4), strap(rr * 0.95 + 0.004, 0.12, seed=i + 5).move(0, 0, h - 1.3)])
        C.put(join([c, ft.grow(0.3).dye(0.8)]), f'{name}.column', M @ T(x, 0, 0) @ R('X', r.normal(0, 0.5)))
        for s in (-1, 1):
            a, b = np.array([0, s * 2.3, 0.15]), np.array([0, s * rr * 0.6, h * 0.52])
            st = tube(np.linspace(a, b, 6), np.linspace(0.14, 0.115, 6), 9, mat='timber_dark')
            st.bare(fbm(st.v * 1.2 + i, 3, i) > 0.2)
            C.put(join([st, stone((0.6, 0.65, 0.36), 930 + i, 0.4, 0.015, 0.09, mat='boulder').move(0, s * 2.35, 0.08)]), f'{name}.strut', M @ T(x, 0, 0) @ R('Z', r.normal(0, 2)))
    for k, (x0, x1, z) in enumerate(bays):
        L, xm = x1 - x0, (x0 + x1) / 2
        C.put(box((L + 0.9, 0.52, 0.14), 0.03, seg=(4, 1, 1), grain=0, mat='timber_red'), f'{name}.plate', M @ T(xm, 0, z + 0.05))
        C.put(beam(L, 0.52, 0.38, 940 + k + seed, over=0.3), f'{name}.beam', M @ T(xm, 0, z - 0.28))
        low = z - (1.85 if k == 0 and text else 1.25)
        C.put(beam(L, 0.44, 0.34, 950 + k + seed, over=0.3, mat='timber_red'), f'{name}.beam', M @ T(xm, 0, low))
        fp = kit.to_mesh(flower_panel(L - 1.1, 0.40, 60 + k + seed, 700), f'{name}.carving{k}')
        for s in (-1, 1):
            C.put(fp, f'{name}.carving', M @ T(xm, s * 0.18, z - 0.28) @ R('Z', 0 if s < 0 else 180), tint=(0.8, 0.76, 0.72))
        sp_ = kit.to_mesh(spandrel(0.85, 0.75, 5 + k, 0.12), f'{name}.spandrel{k}')
        for s in (-1, 1):
            C.put(sp_, f'{name}.spandrel', M @ T(xm - s * (L / 2 - 0.30), 0, low - 0.21) @ (np.eye(4) if s > 0 else R('Z', 180)), tint=(0.8, 0.76, 0.72))
        if k == 0 and text:
            for s in (1,):
                C.put(plaque(3.7, 1.35, text), f'{name}.plaque', M @ T(xm, -0.42, z - 1.12) @ R('X', 7), angle=50)
            C.put(box((L - 0.7, 0.10, 1.2), 0.01, seg=(6, 1, 1), grain=0, mat='timber_dark'), f'{name}.board', M @ T(xm, 0.05, z - 1.05))
        n = max(2, int(round(L / 1.15)))
        zd = z + 0.12
        for i in range(n + 1):
            end = i in (0, n)
            C.put(DGC if end else DG, 'gate.dougong', M @ T(x0 + L * i / n, 0, zd) @ (R('Z', 180) if i == 0 else np.eye(4)) @ R('Z', r.normal(0, 0.8)))
        reach, zt = 0.72, zd + dtop
        ov = 0.95
        rf = Roof(L / 2 + reach + ov, reach + ov, 0, lift=0.75, push=0.26, gable=1.30, reach=2.6, seed=seed + k, sag=0.06, slope=0.25, curve=0.15, overhang=ov)
        ze = zt + 0.10 + 0.11 + 0.24 - float(rf.h(ov))
        for s in (-1, 1):
            C.put(tube([(x0 - reach + 0.05, s * reach, zt + 0.08), (xm, s * reach, zt + 0.06), (x1 + reach - 0.05, s * reach, zt + 0.08)], 0.10, 8, mat='timber_red'), f'{name}.purlin', M)
        lay(C, f'{name}.roof{k}', rf, M @ T(xm, 0, ze) @ R('Y', r.normal(0, 0.6)), big=0.46, small=0.32, tip=0.45, beasts=3, ends=0.66, weeds=10, seed=seed + k, tint=(0.85, 0.85, 0.86))


pailou(T(0, -45.2, 0) @ R('Z', 0.6), [(-2.7, 2.7, 6.3), (-6.2, -2.7, 4.7), (2.7, 6.2, 4.7)], 'arch', '炼器峰', 3)
BG = T(-49.2, -8.6, 0) @ R('Z', 86)
pailou(BG, [(-2.6, 2.6, 5.0)], 'bridgegate', None, 11)


# ------------------------------------------------------------ a workshop: three bays by two under a gable roof
def workshop(M):
    start = set(kit.collection('court').objects)
    r = rng(17)
    bx, by, hc, pz = 4.6, 4.4, 4.4, 0.55
    X_, Y_ = [(-1.5 + i) * bx for i in range(4)], [-by, 0, by]
    PX, PY = X_[-1] + 1.3, by + 1.5
    for a, L, dd in ((0, PX * 2, PY), (90, PY * 2, PX), (-90, PY * 2, PX)):
        C.put(wall(L, pz - 0.18, 60 + abs(a), course=(0.4, 0.42), length=(1.2, 2.2), batter=0.03, bulge=0.04, mat='ashlar', cell=0.9).dye(0.7), 'shop.base', M @ R('Z', a) @ T(-L / 2, -dd, 0))
        n = int(L / 2)
        for i in range(n):
            C.put(bpy.data.meshes.get('shop.kerb') or kit.to_mesh(stone((2.0, 0.6, 0.20), 77, 0.6, 0.012, 0.08, mat='step').grow(0.2).dye(0.75), 'shop.kerb'), 'shop.kerb', M @ R('Z', a) @ T(-L / 2 + (i + 0.5) * L / n, -dd + 0.27, pz - 0.10) @ R('X', r.normal(0, 0.8)) @ S(L / n / 2.02, 1, 1))
    C.put(Part([(-PX, -PY, pz - 0.03), (PX, -PY, pz - 0.03), (PX, PY, pz - 0.03), (-PX, PY, pz - 0.03)], [[0, 1, 2, 3]], None, 'paving').dye(0.5), 'shop.floor', M)
    C.put(steps(-1.6, 1.6, -1.0, 0.05, 0, pz, 4, 71), 'shop.steps', M @ T(0, -PY, 0))
    co = kit.to_mesh(join([column(0.24, hc, 960, cracks=2, bare_to=1.6), lathe([(0.42, 0), (0.42, 0.10), (0.32, 0.2), (0.25, 0.22)], 16, 'carved')]), 'shop.column')
    for x in X_:
        for y_ in Y_:
            if y_ == 0 and abs(x) < 5:
                continue
            C.put(co, 'shop.column', M @ T(x, y_, pz) @ R('Z', r.uniform(0, 360)))
    zt = pz + hc
    for y_ in (-by, by):
        C.put(beam(3 * bx, 0.40, 0.30, 961, over=0.5), 'shop.beam', M @ T(0, y_, zt - 0.2))
        C.put(beam(3 * bx, 0.24, 0.20, 962, over=0.2, mat='timber_red'), 'shop.beam', M @ T(0, y_, zt - 0.95))
    for x in X_:
        C.put(beam(2 * by, 0.36, 0.28, 963, over=0.6), 'shop.beam', M @ T(x, 0, zt - 0.15) @ R('Z', 90))
    # Plank walls, lattice windows with light behind; the middle bay stands open.
    def planks(w, h, sd):
        q = rng(sd)
        n = int(w / 0.3)
        p = join([box((w / n - 0.012, 0.05, h), 0.006, mat='timber_dark').move(-w / 2 + (i + 0.5) * w / n, q.normal(0, 0.006), q.normal(0, 0.01)).dye(np.clip(q.normal(0.9, 0.2), 0.5, 1.4)) for i in range(n)])
        return p.bare(fbm(p.v * np.array([1.5, 1, 0.5]) + sd, 3, sd) > 0.15)

    def win(w, h, sd):
        q = rng(sd)
        o = [box((w, 0.10, 0.11), 0.012, grain=0, mat='timber_red').move(0, 0, s * (h / 2 - 0.05)) for s in (-1, 1)] + [box((0.11, 0.10, h), 0.012, mat='timber_red').move(s * (w / 2 - 0.05), 0, 0) for s in (-1, 1)]
        nx, nz = int(w / 0.22), int(h / 0.22)
        o += [bar((0.038, 0.04, h - 0.1)).move(-w / 2 + i * w / nx, 0, 0) for i in range(1, nx)] + [bar((w - 0.1, 0.036, 0.038), grain=0).move(0, 0.004, -h / 2 + j * h / nz) for j in range(1, nz)]
        pn = Part(np.stack([a.reshape(-1) for a in np.meshgrid(np.linspace(-w / 2, w / 2, 6), [0.045], np.linspace(-h / 2, h / 2, 4), indexing='ij')], 1), quads(np.arange(24).reshape(6, 4)), None, 'paper_lit')
        if face_normals(pn.v, pn.f)[:, 1].sum() > 0:
            pn.flip()
        pn.m[:, 2] = np.clip(0.5 + 0.8 * fbm(pn.v * 0.9 + sd, 3, sd), 0.1, 0.97)
        pn.dye((1.1, 0.8, 0.55))
        return join(o + [pn])
    w = bx - 0.5
    lo, hi = kit.to_mesh(planks(w, 1.15, 3), 'shop.planks'), kit.to_mesh(win(w / 2, 2.05, 4), 'shop.window')
    full = kit.to_mesh(planks(by - 0.45, hc - 1.1, 6), 'shop.planks.full')
    for x in (-bx, bx):
        C.put(lo, 'shop.planks', M @ T(x, -by, pz + 0.62))
        for s in (-1, 1):
            C.put(hi, 'shop.window', M @ T(x + s * w / 4, -by, pz + 2.25))
    for s in (-1, 1):
        for y_ in (-by / 2, by / 2):
            C.put(full, 'shop.planks', M @ T(s * X_[-1], y_, pz + (hc - 1.1) / 2 + 0.05) @ R('Z', 90))
    C.put(box((3 * bx, 0.08, hc - 0.9), 0.01, seg=(6, 1, 2), mat='timber_dark').dye(0.5), 'shop.back', M @ T(0, by, pz + (hc - 0.9) / 2))
    # Inside: a small hearth, a bench, shelves of tools.
    hearth = join([stone((2.2, 1.5, 1.0), 970, 0.4, 0.015, 0.07, mat='ashlar').move(0, 0, 0.5).dye((0.6, 0.45, 0.38)), extrude([(-0.9, 0), (0.9, 0), (0.55, 1.4), (0.45, 2.9), (-0.45, 2.9), (-0.55, 1.4)], 1.1, 0.04, 'ashlar').rot('X', 90).move(0, 0.25, 1.9).dye((0.4, 0.32, 0.28)), lathe([(0.55, 1.02), (0.5, 1.12), (0, 1.2)], 12, 'ember').scale(1.2, 0.8, 1).move(0, -0.2, 0)])
    C.put(hearth, 'shop.hearth', M @ T(-0.3, 2.6, pz))
    C.lamp((M @ np.array([-0.2, 0.6, pz + 1.9, 1]))[:3], 1.3, 11, 0.85, 0.5, 0.12)
    # Roof.
    ov = 1.35
    rf = Roof(X_[-1] + 0.35 + ov, by + ov, 0, lift=0.95, push=0.30, gable=1.9, reach=3.4, seed=51, sag=0.11, slope=0.25, curve=0.085, overhang=ov)
    lay(C, 'shop.roof', rf, M @ T(0, 0, zt + 0.42 - float(rf.h(ov))) @ R('Y', 0.7), big=0.62, small=0.38, beasts=3, ends=0.8, weeds=34, seed=61, soot=lambda v: np.clip(0.35 + 0.4 * fbm(v * 0.4, 3, 3), 0, 1), tint=(0.72, 0.72, 0.74))
    ln = kit.to_mesh(silk_lantern(0.8, 0.36, 3, 0.45, 0.9, 0.3), 'shop.lantern')
    for x in (-bx / 2, bx / 2):
        C.put(ln, 'shop.lantern', M @ T(x, -by - 0.75, zt - 0.1) @ R('X', r.normal(0, 2)))
        C.lamp((M @ np.array([x, -by - 0.8, zt - 0.95, 1]))[:3], 0.5, 8, 0.95, 0.35)
    return [o for o in kit.collection('court').objects if o not in start]


WEST = T(-33, 4, 0) @ R('Z', 28)
EAST = T(33, 4, 0) @ R('Z', -24)
made = workshop(WEST)
turn = np.array(O) @ EAST @ np.linalg.inv(np.array(O) @ WEST)
for o in made:
    q = bpy.data.objects.new(o.name, o.data)
    q.matrix_world = kit.Matrix((turn @ np.array(o.matrix_world)).tolist())
    q.color = o.color
    kit.collection('court').objects.link(q)
for l in list(C.lamps[-3:]):
    x, y_, z = l['position']
    p = turn @ np.array([x, -z, y_, 1])
    C.lamps.append({**l, 'position': [round(float(p[0]), 3), round(float(p[2]), 3), round(float(-p[1]), 3)]})

# ------------------------------------------------------------ lanterns and banners
SL = kit.to_mesh(stone_lantern(3, 2.6), 'stonelantern')
CORE = [kit.to_mesh(lantern_core(b, 2.6, i), f'stonelantern.core{i}') for i, b in enumerate((1.0, 0.7))]
for i, (x, y_) in enumerate(((-6.8, -33.5), (6.9, -34.2), (-7.4, -23.2), (-24.0, -20.0), (22.5, -16.5), (20.6, 7.6), (-20.8, 9.0), (-43.5, -13.5), (-43.8, -4.0))):
    M = T(x, y_, -0.04) @ R('Z', g.uniform(0, 60)) @ R('X', g.normal(0, 1.6))
    C.put(SL, 'stonelantern', M)
    C.put(CORE[i % 2], 'stonelantern.core', M)
    C.lamp((M @ np.array([0, 0, 1.95, 1]))[:3], (0.62, 0.36)[i % 2], 8, 0.95, 0.25)
flags = []
for k, (mat, w, h) in enumerate((('cloth_red', 1.7, 6.6), ('cloth_dark', 1.7, 6.6))):
    p, rest, sheet = cloth(w, h, 20, 24, 15 + k, blow=(0.12, 0.09)[k], tear=0.36, mat=mat, swallow=(0, 0.10)[k])
    c = rest[p.f].mean(1)
    band = (np.abs(c[:, 1] + 0.22) < 0.06) | (np.abs(c[:, 0]) > w / 2 - 0.12) & (np.abs(c[:, 0]) < w / 2 - 0.03) & (c[:, 1] > -h * 0.86)
    p.mat = np.where(band, mid('cloth_gold'), p.mat).astype(np.int16)
    p.c = np.minimum(p.c, 1.35)
    flags.append(kit.to_mesh(join([p, emblem(sheet, w, h, -h * 0.24, w * 0.34, 'cloth_gold')]), f'cloth.flag{k}', 60))
pm = {}
for i, (x, y_, h, k, ln) in enumerate(((-9.8, -41.2, 9, 0, 4), (9.8, -41.6, 9, 1, -3), (-16.5, -34.0, 9, 1, -5), (-21.5, 1.5, 9, 0, 5), (22.0, 9.4, 9, 1, -4))):
    if h not in pm:
        a, at = banner_pole(h, i)
        pm[h] = (kit.to_mesh(a, f'pole{h}'), at)
    me, at = pm[h]
    M = T(x, y_, 0) @ R('Z', facing((x, y_)) + g.normal(0, 14)) @ R('Y', ln * 0.4)
    C.put(me, 'pole', M)
    w = 1.7 * 0.76
    am = bpy.data.meshes.get('arm') or kit.to_mesh(join([tube([(-0.25, 0, 0), (w + 0.35, 0, 0.03)], [0.045, 0.035], 7, mat='timber_dark')] + [tube([(q, 0, 0.03), (q, 0, -0.10)], 0.03, 5, mat='rope') for q in np.linspace(0.16, w + 0.14, 5)]), 'arm')
    q = M @ T(*at)
    C.put(am, 'arm', q)
    U = np.eye(4)
    U[:3, 3] = (q @ np.array([w / 2 + 0.15, 0, -0.08, 1]))[:3]
    C.put(flags[k], 'cloth.flag', U @ R('Z', facing((x, y_)) + g.normal(0, 9)), tint=(0.8, 0.8, 0.8))


# ------------------------------------------------------------ the smiths' gear
AN = kit.to_mesh(anvil(), 'anvil')
TR, TW = (kit.to_mesh(p, n) for p, n in zip(trough(), ('trough', 'trough.water')))
BL, RK = kit.to_mesh(bellows(), 'bellows'), [kit.to_mesh(rack(8, k), f'rack{k}') for k in range(2)]
ORE = [kit.to_mesh(ore(80 + k, 1.6 + 0.3 * k, 1.0 + 0.2 * k, 30, 'boulder', ((0.62, 0.40, 0.32), (0.45, 0.47, 0.50))[k]), f'ore{k}') for k in range(2)]
BK = kit.to_mesh(basket(90), 'basket')
f = lambda x, y_: facing((x, y_))
C.put(wheels(), 'wheels', T(13.6, 2.6, 0) @ R('Z', f(13.6, 2.6) - 8), angle=45, lit=False)
C.lamp((13.2, -0.4, 1.0), 0.55, 8, 0.85, 0.4, 0.05)
for me, x, y_, a, s in ((AN, 18.4, -1.4, 20, 1.15), (AN, 21.4, -7.8, 75, 1.05), (AN, -18.6, -1.6, -30, 1.1), (AN, -4.9, -30.8, 10, 1.0),
                        (BL, 22.4, -2.2, 60, 1.1), (RK[0], 19.6, 5.9, 0, 1.05), (RK[1], -17.6, 7.2, 12, 1.05), (RK[0], -26.5, -9.0, 60, 1.0),
                        (ORE[0], 25.5, 1.8, 0, 1.0), (ORE[1], -22.6, 5.6, 40, 1.1), (ORE[0], -24.6, -26.5, 90, 0.8), (ORE[1], 21.0, -27.5, 0, 0.7),
                        (BK, 20.4, -3.6, 0, 1.0), (BK, 20.0, -4.9, 50, 0.9), (BK, 21.0, -4.5, 99, 1.1), (BK, -20.2, -3.4, 0, 1.0), (BK, -21.0, -2.6, 70, 1.05), (BK, 5.2, 7.4, 10, 1.0), (BK, 6.0, 7.0, 80, 0.9)):
    C.put(me, me.name, T(x, y_, 0.0) @ R('Z', a + g.normal(0, 4)) @ S(s))
for x, y_, a in ((16.6, -4.6, 25), (-16.2, -4.2, -40)):
    C.put(TR, 'trough', T(x, y_, 0) @ R('Z', a))
    C.put(TW, 'trough.water', T(x, y_, 0) @ R('Z', a), flags='noshadow')
# A sword for a giant, half made: hilt, guard and a ridged blade, laid on its edge in three forks so that its flat looks
# at the visitor. The point has just come out of the fire: white, orange, red, then black.
LG, Y0 = 9.2, 2.05


def great_blade():
    y = np.r_[np.linspace(Y0, 5.0, 7), np.linspace(5.25, LG - 0.02, 20)]
    wide = np.interp(y, [Y0, 4.0, 7.9, 8.5, 8.9, LG], [0.52, 0.49, 0.45, 0.37, 0.22, 0.015])
    thick = np.interp(y, [Y0, 8.2, LG], [0.125, 0.095, 0.02])
    sec = np.array([(1, 0), (0.80, 0.42), (0.30, 1.0), (0.15, 0.95), (0, 0.55), (-0.15, 0.95), (-0.30, 1.0), (-0.80, 0.42), (-1, 0), (-0.80, -0.42), (-0.30, -1.0), (-0.15, -0.95), (0, -0.55), (0.15, -0.95), (0.30, -1.0), (0.80, -0.42)])
    k = len(sec)
    V = np.stack([sec[None, :, 0] * wide[:, None], np.repeat(y[:, None], k, 1), sec[None, :, 1] * thick[:, None]], -1)
    V[..., 0] += (np.abs(sec[:, 0]) > 0.9) * 0.018 * noise(np.stack([V[..., 0] * 2, V[..., 1] * 2.2, V[..., 0] * 0], -1).reshape(-1, 3), 5).reshape(V.shape[:2])
    ids = np.arange(len(y) * k).reshape(len(y), k)[:, np.arange(k + 1) % k]
    p = Part(V.reshape(-1, 3), quads(ids), None, 'steel')
    mid_ = p.v[p.f].mean(1)
    if (face_normals(p.v, p.f)[:, 2] * mid_[:, 2]).sum() < 0:
        p.flip()
    yy, fy = p.v[:, 1], mid_[:, 1]
    p.mat = np.where(fy > 7.0, mid('ember'), np.where(fy > 5.2, mid('jade_slip'), mid('steel'))).astype(np.int16)
    # Every zone needs its own rings of points: what is iron on one side of the line glows on the other.
    out = []
    for m in (mid('steel'), mid('jade_slip'), mid('ember')):
        f = p.f[p.mat == m]
        use = np.unique(f)
        to = np.zeros(len(p.v), int)
        to[use] = np.arange(len(use))
        q = Part(p.v[use], to[f], None, NAMES[m])
        h = q.v[:, 1]
        if m == mid('steel'):
            q.dye(1)
            q.c = np.clip((0.50 + 0.22 * fbm(q.v * [2.2, 1.1, 2], 3, 6)) * (1 - 0.6 * smooth(4.0, 5.2, h)) + 0.5 * (np.abs(q.v[:, 0]) > 0.42), 0.06, 1.3)[:, None] * [1.0, 0.98, 0.96]
            q.grow(np.clip(0.55 * fbm(q.v * [1.5, 0.8, 1], 3, 8), 0, 1))
        elif m == mid('jade_slip'):  # the one surface that only glimmers: dyed the red of iron that is going dark
            t = smooth(5.2, 7.0, h)
            q.dye(np.stack([0.10 + 1.85 * t ** 1.5, 0.07 + 0.05 * t, 0.07 + 0 * t], 1))
        else:
            t = smooth(7.0, 9.1, h)
            q.dye(np.stack([0.07 + 0.32 * t ** 2, 0.07 + 0.36 * t ** 2, 0.07 + 0.30 * t ** 3], 1))
        out.append(q)
    # Guard: a heavy bronze bar with its ends rolled up; pommel; a grip bound crosswise.
    gd = box((1.75, 0.34, 0.40), 0.06, seg=(6, 1, 1), grain=0, mat='bronze')
    e = np.abs(gd.v[:, 0]) / 0.875
    gd.v[:, 1:] *= (0.78 + 0.42 * smooth(0.45, 1.0, e))[:, None]
    gd.v[:, 1] += 0.20 * e ** 2
    out.append(gd.move(0, Y0 - 0.10, 0).dye((1.15, 0.95, 0.75)))
    out.append(box((0.62, 0.52, 0.46), 0.05, mat='bronze').move(0, Y0 - 0.06, 0).dye((1.0, 0.82, 0.62)))
    out.append(lathe([(0.17, 0.0), (0.155, 0.7), (0.17, 1.42)], 14, 'timber_dark').rot('X', -90).move(0, 0.36, 0).dye(0.7))
    for sg in (-1, 1):
        t = np.linspace(0, 1, 90)
        a = sg * t * 9 * 2 * math.pi
        out.append(tube(np.stack([np.cos(a) * 0.18, 0.44 + t * 1.24, np.sin(a) * 0.18], 1), 0.042, 5, mat='rope').dye((0.75, 0.30, 0.24)))
    out.append(lathe([(0.0, -0.05), (0.20, 0.0), (0.29, 0.14), (0.29, 0.26), (0.20, 0.40), (0.16, 0.44)], 18, 'bronze').rot('X', -90).dye((1.1, 0.9, 0.7)))
    return join(out)


big = great_blade()
tres = join([box((1.5, 0.24, 0.26), 0.03, grain=0, mat='timber_dark').move(0, 0, 0.92)] + [box((0.16, 0.16, 1.05), 0.02, mat='timber_dark').rot('X', s * 14).rot('Y', q * 8).move(q * 0.55, s * 0.22, 0.45) for s in (-1, 1) for q in (-1, 1)]
            + [box((0.13, 0.16, 1.0), 0.02, mat='timber_dark').rot('Y', -16).move(-0.42, 0, 1.42), box((0.13, 0.16, 0.34), 0.02, mat='timber_dark').rot('Y', 14).move(0.42, 0, 1.16)])
M = T(-18.6, -19.35, 0) @ R('Z', -66.4)
C.put(big, 'greatblade', M @ T(0, 0, 1.52) @ R('Y', 60) @ T(0, -LG / 2, 0), angle=30)
TM = kit.to_mesh(tres, 'trestle')
for y_ in (-3.55, -0.7, 2.0):
    C.put(TM, 'trestle', M @ T(0, y_, 0) @ R('Z', g.normal(0, 2)))
C.lamp((M @ np.array([0.9, 3.9, 1.9, 1]))[:3], 0.35, 6, 0.6, 0.6, 0.02)
# Weeds where nobody treads.
WD = [kit.to_mesh(weed(k + 70, 0.42 + 0.1 * k, 'grass'), f'courtweed{k}') for k in range(3)]
n = 0
while n < 100:
    x, y_ = g.uniform(-34, 32), g.uniform(-44, 11)
    e_ = float(edge(x, y_))
    if not -3.5 < e_ < 1.6 or math.hypot(x - RC[0], y_ - RC[1]) < 17 or abs(x) < 3 or any(a[0] - 0.5 < x < a[1] + 0.5 and b[0] - 0.5 < y_ < b[1] for a, b in KEEP_OUT):
        continue
    C.put(WD[int(g.integers(3))], 'courtweed', T(x, y_, -0.08) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.6, 1.5)))
    n += 1
C.save()
