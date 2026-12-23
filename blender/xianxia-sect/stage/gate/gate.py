"""The Mountain Gate: six columns, five bays, a colossal old timber paifang. box.sh run gate/gate.py"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np

import kit
from kit import OUT, R, S, T, box, extrude, fbm, join, lathe, many, noise, page, put, slot, smooth, stone, sweep, tube
from timber import Roof, beam, column, dougong, dragon_panel, fist, flower_panel, lattice, small_pieces, spandrel, strap, tile_runs
from carving import beast, chiwen, drum, finial, medallion, plaque
from props import bell, silk_lantern, strips, weed

C = 'gate'
O = page(0, 40, 12)  # the gate's own origin: middle of the column line on the court
HALF = R('Z', 180)
g = np.random.default_rng(7)

# x of the column, its radius, the top of the plate that carries the brackets
COLS = [(6.8, 0.74, 19.10), (11.4, 0.63, 14.25), (15.0, 0.56, 10.85)]
PLATE = 0.15
STEP, PITCH = 0.42, 0.252


def lean(seed, k=1.0):
    r = np.random.default_rng(seed)
    a = r.normal(0, 1, 2)
    return R('X', 0.28 * k * a[0]) @ R('Y', 0.28 * k * a[1])


def pair(part, name, m, seeds=(0, 1), k=0.0, **kw):
    """The same piece on the right and, turned half round, on the left."""
    me = put(part, name, C, O @ m @ (lean(seeds[0], k) if k else np.eye(4)), **kw)
    put(me.data, name, C, O @ HALF @ m @ (lean(seeds[1], k) if k else np.eye(4)), **kw)
    return me


# ------------------------------------------------------------ columns and their feet
for i, (x, r, top) in enumerate(COLS):
    h = top - 0.02
    pair(column(r, h, 11 + i * 5, cracks=4 + (i == 0), bare_to=4.6 - i * 0.6), f'column{i}', T(x, 0, 0), (i, i + 9), 0.8)
    for j, z in enumerate({0: (3.6, 7.9, 8.5, 13.2), 1: (3.2, 7.1), 2: (2.9, 6.3)}[i]):
        rr = r * (1 - 0.13 * (z / h) ** 1.7)
        pair(strap(rr + 0.004, 0.17 if j % 2 else 0.14, seed=i * 7 + j), f'strap{i}{j}', T(x, 0, z) @ R('Z', 40 * j) @ R('X', 1.2 * (-1) ** j))
    w, hh = 2 * r + 0.42, (2.05, 1.80, 1.65)[i]
    foot = join([stone((w + 0.30, w + 0.30, 0.34), 31 + i, 0.5, 0.015, 0.10, mat='carved').move(0, 0, 0.17),
                 stone((w, w, hh - 0.34 - 0.30), 41 + i, 0.42, 0.014, 0.08, mat='carved', taper=0.03).move(0, 0, 0.34 + (hh - 0.64) / 2),
                 stone((w + 0.16, w + 0.16, 0.30), 51 + i, 0.45, 0.02, 0.10, mat='carved').move(0, 0, hh - 0.15),
                 lathe([(r + 0.22, hh - 0.02), (r + 0.17, hh + 0.10), (r + 0.05, hh + 0.17), (r - 0.05, hh + 0.18)], 32, 'carved', lambda a, k: 1 + (0.05 * np.cos(a * 10) if k == 0 else 0))])
    ir = w / 2 + 0.012
    for z in (0.78, hh - 0.46):
        c = 0.05
        loop = np.array([(ir, -ir + c), (ir, ir - c), (ir - c, ir), (-ir + c, ir), (-ir, ir - c), (-ir, -ir + c), (-ir + c, -ir), (ir - c, -ir), (ir, -ir + c), (ir, ir - c)])
        foot = join([foot, sweep(np.c_[loop[:9], np.full(9, z)], [(-0.012, -0.055), (0.022, -0.055), (0.022, 0.055), (-0.012, 0.055)], 1.0, up=(0, 0, 1), mat='iron')])
    foot.grow(0.2 + 0.6 * fbm(foot.v * 1.1 + i * 3, 3, 60 + i) + 0.35 * smooth(0.7, 0, foot.v[:, 2]))
    pair(foot, f'foot{i}', T(x, 0, 0))
    # Drum stones before and behind.
    s = (1.0, 0.88, 0.80)[i]
    if i == 0:
        d_ = put(kit.sculpted('drumstone', drum(5), 4800, 0), 'drum', C, O @ T(x, -w / 2 - 0.05, 0))
        dm = d_.data
        bpy.data.objects.remove(d_)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m = O @ T(sx * x, sy * (w / 2 + 0.05), 0) @ R('Z', (0 if sy < 0 else 180) + g.normal(0, 0.8)) @ R('X', g.normal(0, 0.5)) @ S(s)
            put(dm, 'drum', C, m)
            slot('slot_drumstone', C, m, (0.70, 2.05, 2.75))
    # Raking struts, front and back, shod in iron, their feet in stone sockets.
    out, up = (4.5, 3.9, 3.4)[i], (9.6, 7.0, 5.6)[i]
    a, b = np.array([0, -out, 0.22]), np.array([0, -r * 0.55, up])
    P = np.array([a + (b - a) * t + np.array([0, 0.10 * math.sin(t * math.pi), 0]) for t in np.linspace(0, 1, 9)])
    rr = 0.225 - 0.02 * i
    st = tube(P, np.linspace(rr, rr * 0.84, 9), 12, mat='timber_red')
    st.v += 0.012 * fbm(st.v * 1.4 + i, 3, 70 + i)[:, None]
    st.bare(fbm(st.v * 0.9 + i * 2, 3, 80 + i) + 0.35 * smooth(2.4, 0.4, st.v[:, 2]) > 0.12)
    d = (b - a) / np.linalg.norm(b - a)
    shoe = [tube([a + d * q, a + d * (q + 0.10)], rr + 0.018, 12, mat='iron') for q in (0.35, 0.95, np.linalg.norm(b - a) - 0.75)]
    sock = stone((0.95, 1.05, 0.52), 90 + i, 0.4, 0.02, 0.12, mat='boulder').move(0, -out - 0.05, 0.14)
    peg = tube([(-r * 0.4 - 0.2, -r * 0.9, up - 0.35), (r * 0.4 + 0.2, -r * 0.9, up - 0.35)], 0.05, 6, mat='iron')
    q = join([st, sock, peg] + shoe)
    me = put(q, f'strut{i}', C, O @ T(x, 0, 0) @ R('Z', 1.5))
    for sx, sy in ((1, 1), (-1, -1), (-1, 1)):
        put(me.data, f'strut{i}', C, O @ T(sx * x, 0, 0) @ R('Z', (180 if sy > 0 else 0) + g.normal(0, 1.6)))

# ------------------------------------------------------------ beams, bay by bay
# (inner x, outer x, top of plate, upper beam, gap below it, lower beam)
r0, r1, r2 = 0.62, 0.57, 0.51


def lay_bay(name, xa, xb, top, hu, gap, hl, t, seeds, middle=False):
    L = xb - xa
    xm = (xa + xb) / 2
    zp = top
    zu = top - PLATE - hu / 2
    zl = top - PLATE - hu - gap - hl / 2
    m = put if middle else pair
    f = (lambda p, n, mm: put(p, n, C, O @ mm)) if middle else (lambda p, n, mm: pair(p, n, mm))
    plate = box((L + 1.1, t * 1.25, PLATE), 0.03, seg=(max(3, int(L)), 1, 1), grain=0, mat='timber_red')
    f(plate, name + '.plate', T(xm, 0, zp - PLATE / 2) @ R('Y', 0.12))
    f(beam(L, hu, t, seeds, over=0.1), name + '.upper', T(xm, 0, zu) @ R('Y', -0.10))
    f(beam(L, hl, t * 0.92, seeds + 1, bow=0.035, over=0.1), name + '.lower', T(xm, 0, zl) @ R('Y', 0.14))
    n = 3 if middle else 1
    w = (L - 1.5) / n
    for k in range(n):
        x = xm + (k - (n - 1) / 2) * w
        for z, hh, tt, sd in ((zu, hu * 0.80, t, 3), (zl, hl * 0.80, t * 0.92, 4)):
            if middle and sd == 4:
                if k:
                    continue
                x, pp = xm, dragon_panel(L - 1.45, hh, 31)
            else:
                pp = flower_panel(w - 0.14, hh, seeds * 3 + sd, 1500 if middle else 2200)
            if middle and k:
                pp = bpy.data.meshes[name + '.carving']
            a = f(pp, name + '.carving', T(x, -tt / 2 + 0.012, z))
            me = a.data
            put(me, name + '.carving', C, O @ T(x, tt / 2 - 0.012, z) @ HALF)
            if not middle:
                put(me, name + '.carving', C, O @ HALF @ T(x, tt / 2 - 0.012, z) @ HALF)
    return xm, zu, zl


xm, zu, zl = lay_bay('mid', -6.8, 6.8, 19.10, 0.56, 2.36, 0.88, 0.62, 5, True)
Z_MID = (zu, zl)
lay = {}
lay[1] = lay_bay('second', 6.8, 11.4, 14.25, 0.84, 1.25, 0.78, 0.54, 9)
lay[2] = lay_bay('outer', 11.4, 15.0, 10.85, 0.74, 1.10, 0.70, 0.50, 14)
# Carved beam ends out through the columns.
for x, z, h, t, n in ((6.8, 0, 0, 0, 0),):
    pass
ends = [(11.4, lay[1][1], 0.84, 0.40, 0.55), (15.0, lay[2][1], 0.74, 0.38, 0.49), (15.0, lay[2][2], 0.70, 0.36, 0.50), (11.4, lay[1][2], 0.78, 0.38, 0.57), (6.8, Z_MID[0], 0.56, 0.42, 0.63), (6.8, Z_MID[1], 0.88, 0.44, 0.65)]
for i, (x, z, h, t, r) in enumerate(ends):
    pair(fist(h * 0.92, t, i), f'fist{i}', T(x + r - 0.06, 0, z - h * 0.46))

# Openwork between the beams of the side bays, held by short posts.
for i, (x0, x1, gap, motif, n) in {1: (6.8, 11.4, 1.25, 'moon', 1), 2: (11.4, 15.0, 1.10, 'sun', 1)}.items():
    xm, zu, zl = lay[i]
    hu, hl = ((0.84, 0.78), (0.74, 0.70))[i - 1]
    zm = (zu - hu / 2 + zl + hl / 2) / 2
    w = x1 - x0 - 2 * 0.72 - 0.35
    pair(lattice(w, gap - 0.06, 21 + i, 4200, 0.12, motif), f'openwork{i}', T(xm, 0, zm))
    slot('slot_panel', C, O @ T(xm, 0, zm), (w, 0.12, gap - 0.06))
    slot('slot_panel', C, O @ HALF @ T(xm, 0, zm), (w, 0.12, gap - 0.06))
    for s in (-1, 1):
        pair(box((0.17, 0.30, gap + 0.04), 0.025, mat='timber_red', seg=(1, 1, 2), inset=0.03), f'post{i}', T(xm + s * (w / 2 + 0.09), 0, zm))

# Brackets under the lower beams, at the columns.
sp = {0: spandrel(1.62, 1.60, 3), 1: spandrel(1.35, 1.25, 4, 0.14), 2: spandrel(1.05, 1.05, 5, 0.13)}
for i, (x, r, z, s) in enumerate(((6.8, 0.68, Z_MID[1] - 0.44, -1), (6.8, 0.68, lay[1][2] - 0.39, 1), (11.4, 0.59, lay[1][2] - 0.39, -1), (11.4, 0.59, lay[2][2] - 0.35, 1), (15.0, 0.52, lay[2][2] - 0.35, -1))):
    k = {0: 0, 1: 1, 2: 1, 3: 2, 4: 2}[i]
    nm = f'spandrel{k}'
    p = bpy.data.meshes.get(nm) or sp[k]
    m = T(x + s * (r - 0.03), 0, z + 0.01) @ (np.eye(4) if s > 0 else HALF)
    o = put(p, nm, C, O @ m)
    put(o.data, nm, C, O @ HALF @ m)

# ------------------------------------------------------------ the middle: boards, medallions, name board
z0, z1 = Z_MID[1] + 0.44, Z_MID[0] - 0.28
n = 26
boards = []
for k in range(n):
    x = (k - (n - 1) / 2) * 12.3 / n
    boards.append(box((12.3 / n + 0.03, 0.07, z1 - z0 + 0.04), 0.006, seg=(1, 1, 3), mat='timber_red').move(x + g.normal(0, 0.002), 0.028 * (k % 2) + g.normal(0, 0.004), (z0 + z1) / 2))
b = join(boards)
b.bare(fbm(b.v * np.array([1.6, 1, 0.5]), 3, 9) > 0.2)
put(b, 'boards', C, O @ T(0, 0.02, 0))
for x in (-3.55, 3.55):
    put(box((0.24, 0.40, z1 - z0 + 0.02), 0.03, mat='timber_red', seg=(1, 1, 3), inset=0.04), 'mid.post', C, O @ T(x, 0, (z0 + z1) / 2))
for x in (-5.86, 5.86):
    put(bpy.data.meshes['mid.post'], 'mid.post', C, O @ T(x, 0, (z0 + z1) / 2))
put(plaque(), 'plaque', C, page(0, 57.5, 12.6) @ R('X', 8), angle=50)
put(medallion('sun', seed=2), 'medallion.sun', C, page(-4.66, 57.52, 12.3) @ R('X', 3))
put(medallion('moon', seed=3), 'medallion.moon', C, page(4.66, 57.52, 12.3) @ R('X', 3))

# ------------------------------------------------------------ dougong
dg4, top4 = dougong(4, STEP, 1, pitch=PITCH)
dg4c, _ = dougong(4, STEP, 3, pitch=PITCH, corner=1)
dg3, top3 = dougong(3, STEP, 4, pitch=PITCH)
dg3c, _ = dougong(3, STEP, 5, pitch=PITCH, corner=1)
sets = [(dg4, 'dougong4', [(x, 19.10) for x in (-5.1, -3.4, -1.7, 0.0, 1.7, 3.4, 5.1)]),
        (dg3, 'dougong3', [(8.02, 14.25), (9.70, 14.25), (13.10, 10.85)])]
for p, n, at in sets:
    me = kit.to_mesh(p, n)
    for x, z in at:
        put(me, n, C, O @ T(x, 0, z) @ R('Z', g.normal(0, 0.6)) @ R('X', g.normal(0, 0.35)) @ R('Y', g.normal(0, 0.4)))
        if n == 'dougong3':
            put(me, n, C, O @ HALF @ T(x, 0, z) @ R('Z', g.normal(0, 0.6)) @ R('X', g.normal(0, 0.35)))
pair(dg4c, 'dougong4c', T(6.8, 0, 19.10))
o = pair(dg3c, 'dougong3c', T(11.4, 0, 14.25))
pair(o.data, 'dougong3c', T(15.0, 0, 10.85))

# ------------------------------------------------------------ roofs
ROOFS = [
    ('mid', Roof(10.2, 3.72, 20.30, lift=1.45, push=0.42, gable=2.7, reach=5.2, seed=1, sag=0.10, slope=0.25, curve=0.108, overhang=2.04), 0, 19.10 + top4, 4, 0.74),
    ('second', Roof(14.25, 2.95, 15.36, lift=1.15, push=0.34, gable=2.15, inner=6.75, reach=4.0, seed=2, sag=0.07, slope=0.25, curve=0.116, overhang=1.69), 1, 14.25 + top3, 3, 0.62),
    ('outer', Roof(17.7, 2.80, 11.98, lift=1.10, push=0.34, gable=2.05, inner=11.36, reach=3.7, seed=3, sag=0.07, slope=0.25, curve=0.118, overhang=1.54), 2, 10.85 + top3, 3, 0.60),
]
chi = beasts = bl = None
PIECES = {n: kit.bare_mesh(p, n, 60) for n, p in {**tile_runs(), **small_pieces()}.items()}
TUFTS = [kit.to_mesh(weed(k + 40, 0.36 + 0.10 * k, 'grass'), f'weed{k}') for k in range(3)]
for name, rf, col, zt, tiers, big in ROOFS:
    one = lambda p, n, m=np.eye(4), **k: put(p, n, C, O @ m, **k) if name == 'mid' else pair(p, n, m, **k)
    roll = R('Y', {'mid': 0.35, 'second': -0.5, 'outer': 0.6}[name])
    xm = rf.mid
    settle = T(xm, 0, rf.eave) @ roll @ T(-xm, 0, -rf.eave)
    under, a_ = rf.under()
    rdg, b_ = rf.ridges(big, 0.40, 0.55 if name == 'mid' else 0.45)
    for part, n in ((under, 'under'), (rdg, 'ridges'), (rf.gables(), 'gables')):
        one(part, f'{name}.{n}', settle)
    for n, m in rf.tiles() + a_ + b_:
        q = PIECES[n]
        put(q, n, C, O @ settle @ m)
        if name != 'mid':
            put(q, n, C, O @ HALF @ settle @ m)
    # Grass has seeded itself in the gutters and along the ridges.
    r = np.random.default_rng(len(name))
    for k in range(46 if name == 'mid' else 22):
        x = r.uniform(rf.xl + 0.4, rf.xh - 0.5)
        lim = min(float(rf.edge(np.array(x))), rf.yh) if rf.edge(np.array(x)) < rf.gable else rf.yh
        d = lim * (1 - abs(r.normal(0, 0.12))) - 0.25 if r.random() < 0.55 else r.uniform(0.2, max(0.3, lim))
        for h_ in ((np.eye(4),) if name == 'mid' else (np.eye(4), HALF)):
            q = rf.top(x + r.normal(0, 0.1), np.clip(d, 0.12, lim), int(r.integers(2)))
            put(TUFTS[int(r.integers(3))], 'weed', C, O @ h_ @ settle @ T(*(q + np.array([0, 0, 0.02]))) @ R('Z', r.uniform(0, 360)) @ S(r.uniform(0.5, 1.1)))
    # Purlins and the timbers that lie on the arms.
    reach = STEP * tiers
    x0, x1 = (-(COLS[col][0] + reach), COLS[col][0] + reach) if name == 'mid' else (rf.inner + 0.3, COLS[col][0] + reach)
    lines = []
    # The round purlins stop where the hip comes down over them.
    tip = min(x1 + 0.15, rf.xh - rf.overhang - 0.10)
    for s in (-1, 1):
        P = np.array([(x, s * reach, zt + 0.12) for x in np.linspace(-tip if name == 'mid' else x0, tip, 14)])
        P[:, 2] += 0.02 * noise(np.c_[P[:, 0] * 0.5, P[:, 1], P[:, 0] * 0], 5)
        lines.append(tube(P, 0.135, 10, mat='timber_red'))
        for j in range(1, tiers):
            zz = zt - (tiers - j - 1) * PITCH + 0.02
            lines.append(box((x1 - x0 - (tiers - j) * STEP * 2 * (0.5 if name != 'mid' else 1), 0.13, 0.17), 0.02, seg=(6, 1, 1), grain=0, mat='timber_paint').move((x0 + x1) / 2 - (0 if name == 'mid' else (tiers - j) * STEP * 0.5), s * j * STEP, min(zz, zt) + 0.06))
    for e in ((-1, 1) if name == 'mid' else (1,)):
        P = np.array([(e * min(COLS[col][0] + reach, rf.xh - rf.overhang), y, zt + 0.05) for y in np.linspace(-reach + 0.05, reach - 0.05, 6)])
        lines.append(tube(P, 0.13, 10, mat='timber_red'))
    # Timbers stacked over the column line, and the boards between the bracket sets.
    ln = x1 - x0 - reach * (2 if name == 'mid' else 1)
    xc = (x0 + x1) / 2 - (0 if name == 'mid' else reach / 2)
    lines.append(box((ln + 0.4, 0.17, 0.62), 0.02, seg=(8, 1, 1), grain=0, mat='timber_red').move(xc, 0, zt + 0.28))
    lines.append(box((ln, 0.05, zt - COLS[col][2]), 0.01, seg=(8, 1, 1), grain=0, mat='plaster_red').move(xc, 0, (zt + COLS[col][2]) / 2))
    one(join(lines), f'{name}.purlins')
    # Hip rafters: the big timber under each corner, a carved head at its end, a bell.
    for e in ((-1, 1) if name == 'mid' else (1,)):
        for s in (-1, 1):
            h = rf.hip(e, s, 12)
            q = h[:9].copy()
            q[:, 2] -= 0.30
            t_ = q[0] - q[1]
            q = np.concatenate([[q[0] + t_ / np.linalg.norm(t_) * 0.12], q])
            hipb = sweep(q, [(-0.095, -0.15), (0.095, -0.15), (0.095, 0.13), (-0.095, 0.13)], 1.0, up=(0, 0, 1), mat='timber_red')
            one(hipb, f'{name}.hip', settle)
            if bl is None:
                bl = kit.to_mesh(bell(), 'bell')
            m = settle @ T(*(q[0] + np.array([0, 0, -0.14]))) @ R('X', g.normal(0, 5)) @ R('Z', g.uniform(0, 90)) @ S(1.15 if name == 'mid' else 0.95)
            put(bl, 'bell', C, O @ m)
            if name != 'mid':
                put(bl, 'bell', C, O @ HALF @ m)
            # Beasts along the hip.
            if beasts is None:
                beasts = [kit.to_mesh(kit.sculpted(n, beast(k, 1.0), 1100, 90), f'beast{k}') for k, n in enumerate(('beast_dragon', 'beast_horse', 'beast_lion'))]
            hp = rf.hip(e, s, 40)
            for k in range(4 if name == 'mid' else 3):
                if name != 'mid' and s > 0 and k == 1:
                    continue  # lost
                i = 3 + k * (6 if name == 'mid' else 7)
                f = hp[i - 2] - hp[i + 2]
                up = 0.39 * 0.95
                yaw = math.degrees(math.atan2(f[1], f[0]))
                m = settle @ T(*(hp[i] + np.array([0, 0, up]))) @ R('Z', yaw) @ R('Y', g.normal(0, 3) - 8) @ S(0.62 if name == 'mid' else 0.52)
                put(beasts[(k + (s > 0)) % 3], f'beast{(k + (s > 0)) % 3}', C, O @ m)
                slot('slot_beast', C, O @ m, (0.62, 0.3, 0.66))
                if name != 'mid':
                    put(beasts[(k + 1) % 3], f'beast{(k + 1) % 3}', C, O @ HALF @ m)
                    slot('slot_beast', C, O @ HALF @ m, (0.62, 0.3, 0.66))
    # Ridge-end dragons.
    if chi is None:
        chi = kit.sculpted('chiwen', chiwen(1.75, 1), 5000, trim=0.20)  # its flat back board reads as a plank against the sky
        chi = kit.to_mesh(chi, 'chiwen')
    a, b = rf.ends()
    zr = rf.at(np.array([0.5 * (a + b)]), np.array([-1e-6]), np.array([rf.yh]))[0, 2]
    k = {'mid': 1.32, 'second': 1.04, 'outer': 0.98}[name]
    for e in ((-1, 1) if name == 'mid' else (1,)):
        x = b if e > 0 else a
        m = settle @ T(x + 0.10 * e, 0, zr + 0.02) @ (HALF if e > 0 else np.eye(4)) @ R('Y', g.normal(0, 1.5)) @ S(k)
        put(chi, 'chiwen', C, O @ m)
        slot('slot_chiwen', C, O @ m, (1.6, 0.45, 1.75))
        if name != 'mid':
            put(chi, 'chiwen', C, O @ HALF @ m)
            slot('slot_chiwen', C, O @ HALF @ m, (1.6, 0.45, 1.75))
put(finial(), 'finial', C, page(0, 64.07, 12) @ R('Y', 1.6))

# ------------------------------------------------------------ silk lanterns
LAMPS = []
# No two burn alike: how bright, how foul the silk is, and how red the flame.
LOOKS = {'big': (1.45, 0.66, 1.1, ((1.0, 0.1), (0.72, 0.45), (0.88, 0.2), (0.0, 0.7))),
         'small': (1.0, 0.46, 0.55, ((0.95, 0.15), (0.6, 0.55), (0.80, 0.3), (0.0, 0.8)))}
SILK = {(n, k): (kit.to_mesh(silk_lantern(h, r, 1 + k + (n == 'small') * 7, rope, glow, foul), f'lantern.{n}{k}'), glow)
        for n, (h, r, rope, looks) in LOOKS.items() for k, (glow, foul) in enumerate(looks)}


def hang(n, k, x, y, z, drop, power, reach, blown=0.0):
    """blown: degrees the wind holds it out of the plumb line, towards +x and into the court."""
    me, glow = SILK[n, k]
    m = T(x, y, z) @ R('Y', -blown) @ R('X', blown * 0.35 + g.normal(0, 1.2)) @ R('Z', g.uniform(0, 360))
    put(me, me.name, C, O @ m)
    if glow:
        q = (m @ np.array([0, 0, -drop, 1]))[:3]
        LAMPS.append({'position': [round(q[0], 3), round(40 + q[2], 3), round(12 - q[1], 3)], 'power': round(power * (0.25 + 0.95 * glow ** 1.5), 3), 'warm': round(0.72 + 0.32 * glow, 3), 'reach': reach, 'size': 0.45})


for s, big, small, blown in ((-1, (0, 1), (2, 0, 1), (7, 3, 5, 9, 4)), (1, (2, 3), (1, 3, 0), (3, 8, 2, 6, 10))):
    hang('big', big[0], s * 9.1, 0.0, lay[1][2] - 0.36, 2.0, 1.0, 13, blown[0])
    hang('big', big[1], s * 13.2, 0.0, lay[2][2] - 0.33, 2.0, 0.85, 12, blown[1])
    hang('small', small[0], s * 2.35, -2.75, 20.42, 1.2, 0.8, 9, blown[2])
    hang('small', small[1], s * 6.55, -2.75, 20.48, 1.2, 0.6, 9, blown[3])
    hang('small', small[2], s * 10.6, -2.25, 15.35, 1.2, 0.45, 8, blown[4])
# Rags of red silk still knotted round the columns.
for i, (x, y, z, s, n) in enumerate(((-6.8, -0.35, 9.9, 1.5, 5), (6.8, -0.35, 9.6, 1.3, 4), (11.4, -0.3, 8.0, 1.0, 4), (-15.0, -0.2, 6.6, 1.1, 4))):
    r = {6.8: 0.70, 11.4: 0.60, 15.0: 0.53}[abs(x)]
    sash = lathe([(r + 0.010, -0.12), (r + 0.045, -0.07), (r + 0.035, 0.02), (r + 0.050, 0.08), (r + 0.010, 0.13)], 28, 'cloth_red', lambda a, i: 1 + 0.02 * np.sin(a * 5 + i))
    put(sash, 'cloth.sash', C, O @ T(x, 0, z) @ R('X', 3), tint=(0.7, 0.8, 0.8))
    put(strips(n, 50 + i, 2.3 * s, (0, 0, 0)), 'cloth.rag', C, O @ T(x, y - r * 0.6, z) @ R('Z', 160), tint=(0.7, 0.8, 0.8))


def settle_wings():
    """Six hundred years on, the bays on either side have gone down a little, each its own way."""
    bpy.context.view_layer.update()
    inv = np.linalg.inv(O)
    turn = {1: T(6.8) @ R('Y', 0.85) @ R('Z', -0.5) @ T(-6.8), -1: T(-6.8) @ R('Y', -0.45) @ R('Z', -0.7) @ T(6.8)}
    for ob in kit.collection(C).objects:
        m = np.array(ob.matrix_world)
        c = np.array(ob.bound_box).mean(0) if ob.type == 'MESH' else np.zeros(3)
        x, _, z = (inv @ m @ np.r_[c, 1])[:3]
        if abs(x) > 7.3 and z < 19.2 and not ob.name.startswith(('fist4', 'fist5')):
            ob.matrix_world = kit.Matrix((O @ turn[1 if x > 0 else -1] @ inv @ m).tolist())


settle_wings()
import json
os.makedirs(OUT, exist_ok=True)
json.dump(LAMPS, open(os.path.join(OUT, 'lamps.gate.json'), 'w'))
bpy.context.view_layer.update()
kit.report(C)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'gate.blend'))
