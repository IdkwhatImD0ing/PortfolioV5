"""The forge hall 炼器殿, half in the rock, its three furnaces, and the two chimneys behind it.
box.sh run forge/hall.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

fresh()
from carving import finial, medallion, plaque
from ground import steps, wall
from props import rail_panel, rail_post, silk_lantern
from gear import anvil, basket, bellows, hook_line, jar, ore, rack, small_ding, trough
from roofs import Skirt, lay
from timber import Roof, beam, column, dougong, fist, flower_panel, lattice, spandrel, strap

C = Coll('hall')
g = np.random.default_rng(303)
HY = 24.0
H0 = T(0, HY, 0)
PZ = 1.5  # the platform's floor
BAY = 6.5
XS = [(-2.5 + k) * BAY for k in range(6)]
YF = -9.75
COL = 5.4
TOP = PZ + COL  # head of the lower columns


def soot(v):
    """Sixty winters of smoke: thick under the eaves over the fires, and up the middle of the front."""
    x, y, z = v[:, 0], v[:, 1] - HY, v[:, 2]
    n = 0.5 + 0.6 * fbm(v * 0.35, 3, 5)
    mouth = sum(np.exp(-((x - q) / 2.9) ** 2) for q in (-6.5, 0, 6.5))
    return np.clip((0.30 + 0.62 * mouth) * smooth(PZ + 1.0, TOP + 1.2, z) * (0.55 + 0.7 * n) * smooth(14.5, 11.5, z) + 0.12 * n, 0, 0.93)


def add(p, name, m=np.eye(4), black=True, **k):
    q = p.copy().xf(H0 @ m)
    if black:
        sooty(q, soot)
    return C.put(q, name, **k)


# ------------------------------------------------------------ the platform
PX, PY0, PY1 = 18.9, -12.6, 11.5
SW = 4.6
for x0, L, sd in ((-PX, PX - SW, 1), (SW, PX - SW, 2)):
    add(wall(L, PZ - 0.26, sd, course=(0.6, 0.64), length=(1.2, 2.2), batter=0.03, bulge=0.05, mat='ashlar', cell=0.75).dye(0.75), 'platform.front', T(x0, PY0, 0), False, lit=True)
for s in (-1, 1):
    add(wall(PY1 - PY0 - 4, PZ - 0.26, 3 + s, course=(0.6, 0.64), length=(1.4, 2.6), batter=0.03, bulge=0.05, mat='ashlar', cell=1.1).dye(0.75), 'platform.side', T(s * PX, PY0 if s > 0 else PY1 - 4, 0) @ R('Z', 90 * s), False)
kb = [kit.to_mesh(stone((2.1, 0.9, 0.28), 40 + k, 0.55, 0.012, 0.09, mat='step').grow(0.15).dye(0.8), f'hall.kerb{k}') for k in range(3)]
for (ax, ay), (bx, by) in (((-PX, PY0), (-SW - 0.3, PY0)), ((SW + 0.3, PY0), (PX, PY0)), ((-PX, PY0), (-PX, 6)), ((PX, PY0), (PX, 6))):
    L = math.hypot(bx - ax, by - ay)
    n = int(round(L / 2.1))
    yaw = math.degrees(math.atan2(by - ay, bx - ax))
    for k in range(n):
        t = (k + 0.5) / n
        C.put(kb[int(g.integers(3))], 'hall.kerb', H0 @ T(ax + (bx - ax) * t, ay + (by - ay) * t, PZ - 0.12 + g.normal(0, 0.008)) @ R('Z', yaw + g.normal(0, 0.5)) @ R('X', g.normal(0, 0.6)) @ S(L / n / 2.12, 1, 1))
st = steps(-SW + 0.4, SW - 0.4, -3.2, 0.1, 0.0, PZ, 10, 91, hollow=0.035)
add(st, 'hall.steps', T(0, PY0, 0), False, lit=True)
for s in (-1, 1):
    add(stone((0.55, 3.75, 0.5), 95 + s, 0.55, 0.014, 0.09, mat='step').grow(0.2).dye(0.75), 'hall.cheek', T(s * (SW - 0.05), PY0 - 1.55, 0.72) @ R('X', 24.4), False)
# Its floor: big slabs, greasy with sixty years of oil.
fl = []
y = PY0 + 0.4
while y < 6.5:
    d = g.uniform(1.2, 1.7)
    x = -PX + 0.4
    while x < PX - 0.4:
        w = min(g.uniform(1.6, 2.8), PX - 0.4 - x)
        z = PZ + g.normal(0, 0.005)
        e = 0.012
        V = [(x + e, y + e, z), (x + w - e, y + e, z), (x + w - e, y + d - e, z), (x + e, y + d - e, z)]
        p = Part(V, [[0, 1, 2, 3]], None, 'paving').dye(np.clip(g.normal(0.66, 0.1), 0.4, 0.95))
        p.lay(g.random(), np.full(4, -0.02))
        fl.append(p)
        x += w
    y += d
fp = join(fl)
sooty(fp, lambda v: 0.5 * np.clip(fbm(v * 0.4, 3, 2) + 0.4 * smooth(-6, -1, v[:, 1]), 0, 1))
C.put(fp, 'hall.floor', H0, lit=True)
add(Part([(-PX, PY0, PZ - 0.06), (PX, PY0, PZ - 0.06), (PX, 11, PZ - 0.06), (-PX, 11, PZ - 0.06)], [[0, 1, 2, 3]], None, 'soil').dye(0.4), 'hall.bed', black=False)

# ------------------------------------------------------------ columns
cs = []
for k in range(3):
    c = column(0.43, COL + 0.1, 500 + k * 7, cracks=3, bare_to=2.4)
    foot = lathe([(0.78, 0.0), (0.80, 0.10), (0.74, 0.20), (0.62, 0.30), (0.52, 0.36), (0.44, 0.37)], 24, 'carved', lambda a, i: 1 + (0.03 * np.cos(a * 8) if 1 <= i <= 3 else 0)).dye(0.7)
    bnd = [strap(0.43 * (1 - 0.13 * (z / COL) ** 1.7) + 0.004, 0.13, seed=k * 3 + j).move(0, 0, z) for j, z in enumerate((1.3, 4.2))]
    q = join([c, foot] + bnd)
    top = np.clip(smooth(2.2, 5.4, q.v[:, 2]) * (0.55 + 0.6 * (0.5 + 0.5 * fbm(q.v * 0.9 + k, 3, k))), 0, 0.92)
    q.c = (np.ones((len(q.v), 3)) if q.c is None else q.c[:, :3]) * (1 - 0.85 * top)[:, None]
    cs.append(kit.to_mesh(q, f'hall.column{k}'))
spots = [(x, YF) for x in XS] + [(s * XS[-1], y) for s in (-1, 1) for y in (-3.25, 3.25)]
for i, (x, y) in enumerate(spots):
    C.put(cs[i % 3], 'hall.column', H0 @ T(x, y, PZ) @ R('Z', g.uniform(0, 360)) @ R('X', g.normal(0, 0.25)))
# The row behind, taller, that carries the upper storey.
for x in XS:
    add(column(0.40, COL + 3.0, 540 + int(x), cracks=2, bare_to=2.0), 'hall.inner', T(x, -3.25, PZ))

# ------------------------------------------------------------ beams, carving and brackets of the lower eave
fpn = [kit.to_mesh(flower_panel(BAY - 1.5, 0.50, 60 + k, 1100), f'hall.carving{k}') for k in range(2)]
BLOCK = kit.to_mesh(box((0.14, 0.22, 0.26), 0.02, mat='timber_red'), 'hall.block')
sp_ = kit.to_mesh(spandrel(1.25, 1.05, 7, 0.13), 'hall.spandrel')


def bay(a, b, i, front=True):
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    m = (a + b) / 2
    yaw = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    M = T(m[0], m[1], 0) @ R('Z', yaw)
    add(beam(L, 0.62, 0.42, 70 + i, over=0.1), 'hall.beam', M @ T(0, 0, TOP - 0.31))
    add(beam(L, 0.34, 0.30, 90 + i, mat='timber_red', over=0.1), 'hall.beam.low', M @ T(0, 0, TOP - 1.02))
    add(box((L + 0.6, 0.56, 0.16), 0.03, seg=(5, 1, 1), grain=0, mat='timber_red'), 'hall.plate', M @ T(0, 0, TOP + 0.08))
    for k in range(4):
        C.put(BLOCK, 'hall.block', H0 @ M @ T((k - 1.5) * L / 4.4, 0, TOP - 0.74), tint=(0.4, 0.38, 0.36))
    if front:
        C.put(fpn[i % 2], 'hall.carving', H0 @ M @ T(0, -0.20, TOP - 0.31), tint=(0.5, 0.47, 0.44))
        for s in (-1, 1):
            C.put(sp_, 'hall.spandrel', H0 @ M @ T(s * (-L / 2 + 0.38), 0, TOP - 1.18) @ (np.eye(4) if s > 0 else R('Z', 180)), tint=(0.42, 0.40, 0.38))


for i in range(5):
    bay((XS[i], YF), (XS[i + 1], YF), i)
for s in (-1, 1):
    pts = [(s * XS[-1], y) for y in (YF, -3.25, 3.25, 9.75)]
    for j in range(3):
        a, b = pts[j], pts[j + 1]
        bay(a if s > 0 else b, b if s > 0 else a, 5 + j + 3 * (s > 0))

DS = 1.30
dgm, dtop = dougong(2, 0.42, 21, pitch=0.262)
dgc, _ = dougong(2, 0.42, 22, pitch=0.262, corner=1)
soot_top = lambda p: sooty(p, lambda v: 0.72 * (0.7 + 0.5 * fbm(v * 2, 2, 4)))
dgm, dgc = kit.to_mesh(soot_top(dgm), 'hall.dougong'), kit.to_mesh(soot_top(dgc), 'hall.dougong.corner')
REACH = 0.42 * 2 * DS


def brackets(hx, hy0, hy1, z, n, m):
    """Sets along the front from -hx to hx and down both sides."""
    for x in np.linspace(-hx, hx, n)[1:-1]:
        C.put(dgm, 'hall.dougong', H0 @ T(x, hy0, z) @ R('Z', g.normal(0, 0.6)) @ R('X', g.normal(0, 0.5)) @ S(DS))
    for s in (-1, 1):
        C.put(dgc, 'hall.dougong.corner', H0 @ T(s * hx, hy0, z) @ (np.eye(4) if s > 0 else R('Z', 180)) @ S(DS))
        for y in np.linspace(hy0, hy1, m)[1:]:
            C.put(dgm, 'hall.dougong', H0 @ T(s * hx, y, z) @ R('Z', 90 + g.normal(0, 0.6)) @ S(DS))


Z1 = TOP + 0.16
brackets(XS[-1], YF, 3.25, Z1, 16, 5)
ZP = Z1 + dtop * DS


def purlins(hx, hy, z, name):
    L = []
    for r_, zz in ((REACH, z + 0.12), (0.0, z + 0.20)):
        P = np.array([(x, hy - r_, zz) for x in np.linspace(-hx - r_, hx + r_, 16)])
        P[:, 2] += 0.03 * noise(np.c_[P[:, 0] * 0.4, P[:, 1], P[:, 0] * 0], 5)
        L.append(tube(P, 0.16, 9, mat='timber_red'))
        for s in (-1, 1):
            L.append(tube(np.array([(s * (hx + r_), y, zz) for y in np.linspace(hy - r_, hy + 14, 8)]), 0.16, 9, mat='timber_red'))
    L.append(box((hx * 2, 0.06, z - 0.05 - (z - dtop * DS)), 0.01, seg=(12, 1, 1), grain=0, mat='plaster_red').move(0, hy, z - dtop * DS / 2))
    for s in (-1, 1):
        L.append(box((0.06, 13.0, dtop * DS), 0.01, seg=(1, 6, 1), grain=1, mat='plaster_red').move(s * hx, hy + 6.5, z - dtop * DS / 2))
    add(join(L), name)


purlins(XS[-1], YF, ZP, 'hall.purlins')
K = 1.35
OV = 2.6
UX, UY = 14.3, 7.7  # half the plan of the upper storey
low = Skirt((XS[-1] + OV) / K, (-YF + OV) / K, 0, lift=1.15, push=0.36, gable=(XS[-1] + OV - UX) / K, reach=4.4, seed=31, sag=0.09, slope=0.25, curve=0.10, overhang=(OV - REACH) / K)
Z_LOW = ZP + 0.12 + 0.16 + 0.27 - K * float(low.h((OV - REACH) / K))
lay(C, 'hall.low', low, H0 @ T(0, 0, Z_LOW) @ R('Y', 0.15) @ S(K), big=0.62, small=0.42, beasts=5, weeds=70, soot=soot, back=False, seed=6, tint=(0.62, 0.62, 0.64))
Z_WALL = Z_LOW + K * float(low.h(low.gable))

# ------------------------------------------------------------ the upper storey: a band of lattice with the fires behind it
U0, U1 = Z_WALL - 0.3, Z_WALL + 1.95
ux = np.linspace(-UX, UX, 6)
for x in ux:
    add(column(0.30, U1 - U0, 600 + int(x), cracks=2, bare_to=0.3), 'hall.upper.column', T(x, -UY, U0))
for s in (-1, 1):
    add(column(0.30, U1 - U0, 610 + s, cracks=2, bare_to=0.3), 'hall.upper.column', T(s * UX, 0, U0))
add(beam(2 * UX, 0.46, 0.36, 77, over=0.35), 'hall.upper.beam', T(0, -UY, U1 - 0.20))
for s in (-1, 1):
    add(beam(2 * UY, 0.46, 0.36, 78, over=0.35), 'hall.upper.beam', T(s * UX, 0, U1 - 0.20) @ R('Z', 90))


def window(w, h, seed):
    """Lattice in a frame with oiled paper behind it, torn here and there; the forge burns on the other side."""
    r = rng(seed)
    out = [box((w, 0.12, 0.13), 0.015, grain=0, mat='timber_red').move(0, 0, s * (h / 2 - 0.065)) for s in (-1, 1)]
    out += [box((0.13, 0.12, h), 0.015, mat='timber_red').move(s * (w / 2 - 0.065), 0, 0) for s in (-1, 1)]
    nx, nz = int(w / 0.24), int(h / 0.24)
    for i in range(1, nx):
        if r.random() > 0.05:
            out.append(bar((0.044, 0.05, h - 0.2)).move(-w / 2 + i * w / nx, 0, 0))
    for j in range(1, nz):
        out.append(bar((w - 0.2, 0.045, 0.044), grain=0).move(0, 0.004, -h / 2 + j * h / nz))
    pn = Part(np.stack([a.reshape(-1) for a in np.meshgrid(np.linspace(-w / 2, w / 2, 9), [0.05], np.linspace(-h / 2, h / 2, 5), indexing='ij')], 1), quads(np.arange(45).reshape(9, 5)), None, 'paper_lit')
    if face_normals(pn.v, pn.f)[:, 1].sum() > 0:
        pn.flip()
    q = fbm(pn.v * 0.9 + seed * 3, 3, seed)
    pn.m[:, 2] = np.clip(0.45 + 0.8 * q + 0.35 * smooth(-0.2, 0.6, pn.v[:, 2] / h), 0.05, 0.97)
    pn.dye((1.1, 0.8, 0.55))
    return out, pn


w = ux[1] - ux[0] - 0.62
WIN = []
for j in range(3):
    fr_, pn = window(w / 2 - 0.05, U1 - U0 - 1.02, 30 + j)
    WIN.append((bpy.data.meshes.get('hall.window') or kit.to_mesh(join(fr_).dye(0.55), 'hall.window'), kit.to_mesh(pn, f'hall.window.paper{j}')))
for i in range(5):
    for j in range(2):
        M = T((ux[i] + ux[i + 1]) / 2 + (j - 0.5) * w / 2, -UY + 0.05, (U0 + 0.45 + U1 - 0.45) / 2)
        if i == 2:
            continue  # the name board hangs here
        C.put(WIN[0][0], 'hall.window', H0 @ M)
        C.put(WIN[(i * 2 + j) % 3][1], 'hall.window.paper', H0 @ M)
for s in (-1, 1):
    fr_, pn = window(2 * UY - 0.7, U1 - U0 - 1.02, 50 + s)
    M = T(s * UX, 0, (U0 + 0.45 + U1 - 0.45) / 2) @ R('Z', 90 * s)
    add(join(fr_), 'hall.window', M)
    C.put(pn, 'hall.window.paper', H0 @ M)
add(box((2 * UX, 0.10, U1 - U0), 0.01, seg=(12, 1, 2), grain=0, mat='plaster_red'), 'hall.upper.back', T(0, -UY + 0.22, (U0 + U1) / 2))
bd = plaque(4.9, 1.75, '炼器殿')
C.put(bd, 'hall.plaque', H0 @ T(0, -UY - 0.62, (U0 + U1) / 2 + 0.16) @ R('X', 9), angle=50)

Z2 = U1 + 0.10
brackets(UX, -UY, UY * 0.4, Z2, 14, 4)
ZP2 = Z2 + dtop * DS
purlins(UX, -UY, ZP2, 'hall.upper.purlins')
up = Roof((UX + OV) / K, (UY + OV) / K, 0, lift=1.35, push=0.42, gable=3.3 / K, reach=5.0, seed=32, sag=0.13, slope=0.25, curve=0.058, overhang=(OV - REACH) / K)
Z_UP = ZP2 + 0.12 + 0.16 + 0.27 - K * float(up.h((OV - REACH) / K))
lay(C, 'hall.up', up, H0 @ T(0, 0, Z_UP) @ R('Y', -0.2) @ S(K), big=0.80, small=0.44, beasts=5, ends=1.15, weeds=90, soot=lambda v: soot(v) * 0.5, back=False, seed=8, tint=(0.66, 0.66, 0.68))
ridge = Z_UP + K * float(up.h(up.yh))
C.put(finial(), 'hall.finial', H0 @ T(0, 0, ridge + 0.72 * K + 1.55) @ R('Y', -2.0) @ S(1.25))
print('eaves', round(Z_LOW, 2), round(Z_WALL, 2), round(Z_UP, 2), 'ridge', round(ridge, 2))

# ------------------------------------------------------------ what is inside: the back wall and three furnaces
bw = box((2 * XS[-1], 0.3, COL + 3), 0.02, seg=(26, 1, 7), mat='plaster_red')
bw.dye(np.clip(0.42 + 0.35 * fbm(bw.v * 0.6, 4, 6), 0.12, 0.8)[:, None] * np.array([1.0, 0.9, 0.85]))
add(bw, 'hall.back', T(0, 5.0, PZ + (COL + 3) / 2))
add(Part([(-XS[-1], YF, TOP + 1.5), (XS[-1], YF, TOP + 1.5), (XS[-1], 5, TOP + 2.2), (-XS[-1], 5, TOP + 2.2)], [[3, 2, 1, 0]], None, 'timber_dark').dye(0.35), 'hall.ceiling', black=False)


def furnace(seed):
    """A beehive of firebrick, clay and iron hoops, as high as two men, its mouth white hot."""
    r = rng(seed)
    pr = [(2.05, 0), (2.10, 0.3), (2.0, 1.2), (1.85, 2.2), (1.45, 3.2), (0.95, 3.9), (0.80, 4.4), (0.86, 4.5), (0.86, 6.8)]
    b = lathe(pr, 40, 'ashlar')
    a = np.arctan2(b.v[:, 1], b.v[:, 0])
    b.v[:, :2] *= (1 + 0.035 * fbm(b.v * 1.2 + seed, 3, seed))[:, None]
    b.dye(np.array([1.0, 0.62, 0.45]) * 0.75)
    out = [b]
    for z, rr in ((0.75, 2.10), (1.75, 1.97), (2.7, 1.72)):
        out.append(lathe([(rr - 0.02, z - 0.07), (rr + 0.04, z - 0.06), (rr + 0.04, z + 0.06), (rr - 0.02, z + 0.07)], 40, 'iron'))
    # Mouth: an arch of wedge stones that stands proud, and the fire in it.
    A = np.linspace(0, math.pi, 10)
    arch = np.concatenate([[(0.78, 0.55)], np.stack([np.cos(A) * 0.78, 1.45 + np.sin(A) * 0.78], 1), [(-0.78, 0.55)]])
    for p_, q_ in zip(arch[:-1], arch[1:]):
        m_ = (p_ + q_) / 2
        d = q_ - p_
        L = np.linalg.norm(d)
        n_ = np.array([d[1], -d[0]]) / L
        s = stone((L * 1.18, 0.75, 0.36), int(r.integers(900)), 0.4, 0.01, 0.05, mat='step').rot('Y', -math.degrees(math.atan2(d[1], d[0])))
        out.append(s.move(m_[0] + n_[0] * 0.17, -1.95, m_[1] + n_[1] * 0.17).dye(0.42))
    out.append(stone((2.5, 1.1, 0.4), seed + 3, 0.4, 0.012, 0.07, mat='step').move(0, -2.15, 0.36).dye(0.4))
    hot = Part(np.r_[[(0, -1.93, 1.2)], np.c_[arch[:, 0], np.full(len(arch), -1.96), arch[:, 1]]], [[0, i, i + 1, -1] for i in range(1, len(arch))], None, 'ember')
    if face_normals(hot.v, hot.f)[:, 1].sum() > 0:
        hot.flip()
    hot.c = np.r_[[1.5], np.full(len(arch), 0.75)][:, None] * np.array([1.0, 1.25, 1.35])
    coal = join([box((0.3, 0.26, 0.22), 0.06, mat='ember').rot('Z', 37 * k).rot('X', 11 * k).move(r.uniform(-0.6, 0.6), -2.15 + r.uniform(-0.15, 0.15), 0.64).dye(r.uniform(0.08, 0.7)) for k in range(9)])
    # An iron door thrown open on its hinge.
    door = extrude(np.concatenate([[(0, 0.0)], [(1.5, 0.0)], np.stack([0.75 + np.cos(A) * 0.75, 0.9 + np.sin(A) * 0.75], 1)]), 0.07, 0.02, 'iron', grain=1).rot('X', 90)
    door.move(0, 0, 0.55).rot('Z', -112).move(-0.95, -2.2, 0)
    p = join(out + [door])
    k = np.exp(-(p.v[:, 0] / 1.1) ** 2) * smooth(1.6, 4.0, p.v[:, 2]) * (p.v[:, 1] < 0.2)
    sooty(p, lambda v: np.clip(0.25 + 0.7 * k, 0, 0.93))
    return p, join([hot, coal])


FUR = [kit.to_mesh(p, n_) for p, n_ in zip(furnace(20), ('furnace', 'furnace.fire'))]
for i, x in enumerate((-6.5, 0.0, 6.5)):
    f, h_ = FUR
    M = H0 @ T(x, 1.9, PZ) @ R('Z', (-8, 3, 9)[i])
    C.put(f, 'furnace', M)
    C.put(h_, 'furnace.fire', M, flags='noshadow')
    q = M @ np.array([0, -3.4, 1.7, 1])
    C.lamp(q[:3], 2.6, 14, 0.85, 0.7, 0.12)
    C.fire(q[:3], 1.6, 1.2, 'furnace')

# ------------------------------------------------------------ the chimneys: moon to the left, sun to the right
HT, B0, B1 = 24.3, 2.65, 2.15


def chimney(M, seed):
    """All of one but the sign on it: a leaning stack of rough courses, a chamber for the fire, a roof."""
    start = set(kit.collection('hall').objects)
    r = rng(seed)
    for a in (0, 90):
        w = wall(B0 * 2, HT, seed + a, course=(0.55, 0.95), length=(0.9, 1.8), batter=(B0 - B1) / HT, bulge=0.05, mat='ashlar', cell=2.4)
        w.v[:, 0] = (w.v[:, 0] - B0) * (1 - (B0 - B1) / B0 * w.v[:, 2] / HT)
        drop(w, w.v[w.f[:, 0], 2] > (12.0 if a == 0 else 10.0))  # only what stands over the rock is ever seen
        w.c = (np.ones((len(w.v), 3)) if w.c is None else w.c[:, :3]) * 0.8
        sooty(w, lambda v: np.clip(0.72 * smooth(15, 24.5, v[:, 2]) * (0.6 + 0.7 * fbm(v * np.array([0.9, 0.9, 0.12]), 3, seed)) + 0.1, 0, 0.9))
        C.put(w, 'chimney.wall', M @ R('Z', a) @ T(0, -B0, 0))
    QU = kit.to_mesh(stone((1.0, 0.72, 0.70), 801, 0.45, 0.014, 0.08, mat='step').dye(0.55), 'quoin')
    for i, z in enumerate(np.arange(12.6, HT, 0.78)):
        hw = B0 + (B1 - B0) * z / HT
        for sx in (-1, 1):
            C.put(QU, 'quoin', M @ T(sx * (hw - 0.22), -(hw - 0.22), z) @ R('Z', 90 if i % 2 else 0) @ R('X', r.normal(0, 0.8)))
    for j, (e, z) in enumerate(((0.10, HT + 0.05), (0.32, HT + 0.33), (0.58, HT + 0.62))):  # three oversailing courses
        C.put(_square(B1 + e, 0.30, 810 + j).dye(0.42), 'chimney.cornice', M @ T(0, 0, z))
    z0 = HT + 0.80
    PI = kit.to_mesh(stone((0.78, 0.78, 2.5), 820, 0.5, 0.014, 0.08, mat='step').dye(0.38), 'pier')
    for sx in (-1, 1):
        for sy in (-1, 1):
            C.put(PI, 'pier', M @ T(sx * 1.75, sy * 1.75, z0 + 1.25) @ R('Z', 90 * sx))
    coal = lathe([(1.75, z0 - 0.02), (1.60, z0 + 0.28), (0.9, z0 + 0.42), (0, z0 + 0.50)], 18, 'ember')
    coal.v[:, 2] += 0.12 * noise(coal.v * 2.5, seed)
    coal.dye(1.0)
    coal.c = coal.c * np.clip(0.5 + 1.0 * noise(coal.v * 3.0, seed + 1), 0.08, 1.4)[:, None]
    C.put(coal, 'chimney.coal', M, flags='noshadow')
    C.put(_square(2.35, 0.34, 830).dye(0.36), 'chimney.ring', M @ T(0, 0, z0 + 2.6))
    rf = Roof(3.45, 3.45, 0, lift=0.95, push=0.30, gable=3.40, reach=2.9, seed=seed, sag=0.05, slope=0.30, curve=0.16, overhang=1.1)
    pyramid(rf, M @ T(0, 0, z0 + 2.62), seed)
    return [o for o in kit.collection('hall').objects if o not in start]


def _square(s, h, seed):
    """A course of stones round a square, s half its width."""
    r = rng(seed)
    out = []
    for a in range(4):
        x = -s
        while x < s - 0.2:
            w = min(r.uniform(0.9, 1.6), s - x)
            if s - x - w < 0.4:
                w = s - x
            b = box((w - 0.02, 0.8, h), 0.035, seg=(2, 1, 1), grain=0, mat='step')
            b.v += 0.022 * fbm(b.v * 2.2 + seed + x * 3 + a * 11, 3, seed)[:, None]
            out.append(b.move(x + w / 2, -s + 0.4, h / 2 + r.normal(0, 0.008)).rot('Z', 90 * a))
            x += w
    return join(out).grow(0.2)


def pyramid(rf, M, seed):
    """A small four-sided roof that meets in a point."""
    lay(C, 'chimney.roof', _Point(rf), M, big=0.36, small=0.36, tip=0.5, beasts=2, ends=0, weeds=8, soot=lambda v: 0.55 + 0 * v[:, 0], back=True, seed=seed, tint=(0.55, 0.55, 0.57))
    top = lathe([(0.42, -0.1), (0.40, 0.25), (0.22, 0.34), (0.20, 0.44), (0.36, 0.62), (0.40, 0.82), (0.26, 1.05), (0.10, 1.14), (0.08, 1.24), (0.17, 1.38), (0.13, 1.55), (0.0, 1.78)], 18, 'tile_grey').grow(0.3).dye(0.6)
    C.put(top, 'chimney.top', M @ T(0, 0, float(rf.h(3.4)) + 0.05))


class _Point(Skirt):
    def __init__(self, rf):
        self.__dict__.update(rf.__dict__)

    def ridges(self, big, small, tip):
        from timber import ridge_of
        out, put_ = [], []
        for sx in (-1, 1):
            for sy in (-1, 1):
                h = self.hip(sx, sy)
                d = h[0] - h[1]
                d /= np.linalg.norm(d)
                e = [h[0] + d * tip * k * 0.5 + np.array([0, 0, tip * 0.75 * (k * 0.5) ** 1.8]) for k in (2, 1.4, 0.7)]
                p, m = ridge_of(np.concatenate([np.array(e), h]), small, 3, np.r_[0.45, 0.62, 0.80, np.full(len(h), 1.0)])
                out.append(p)
                put_ += m
        return join(out), put_


LEFT, RIGHT = T(-10.0, 39.0, 0) @ R('Z', 2.0), T(10.0, 39.0, 0) @ R('Z', -1.5)
one = chimney(LEFT, 71)
turn = np.array(O) @ RIGHT @ np.linalg.inv(np.array(O) @ LEFT)
for o in one:
    q = bpy.data.objects.new(o.name, o.data)
    q.matrix_world = kit.Matrix((turn @ np.array(o.matrix_world)).tolist())
    q.color = o.color
    kit.collection('hall').objects.link(q)
for M, kind in ((LEFT, 'moon'), (RIGHT, 'sun')):
    me = kit.to_mesh(medallion(kind, 2.1, 71), f'medallion.{kind}')
    face = B0 + (B1 - B0) * 22.7 / HT
    for a in (0, 90):
        C.put(me, f'medallion.{kind}', M @ R('Z', a) @ T(0, -face - 0.10, 22.75), angle=50)
    C.fire((M @ np.array([0, 0, HT + 1.2, 1]))[:3], 1.7, 2.2, 'chimney')

# ------------------------------------------------------------ the work that is going on in there
dark = (0.62, 0.60, 0.58)
AN, BL, RK, JR = (kit.to_mesh(p, n_) for p, n_ in ((anvil(), 'anvil'), (bellows(), 'bellows'), (rack(8, 4), 'rack'), (jar(), 'jar')))
TR, TW = (kit.to_mesh(p, n_) for p, n_ in zip(trough(), ('trough', 'trough.water')))
BK, OR_ = kit.to_mesh(basket(91), 'basket'), kit.to_mesh(ore(92, 1.1, 0.8, 18, 'lacquer_black', (0.9, 0.9, 0.9)), 'charcoal')
HK, HD = kit.to_mesh(hook_line(2.6, 3), 'hook'), kit.to_mesh(hook_line(1.9, 4, small_ding()), 'hook.ding')
for me, x, y, a, s in ((AN, -9.2, -2.6, 25, 1.1), (AN, -2.6, -4.6, -15, 1.1), (AN, 4.4, -3.4, 40, 1.15), (AN, 10.8, -4.6, -30, 1.1),
                       (BL, -3.9, 0.9, 170, 1.05), (BL, 2.9, 1.2, 10, 1.05), (BL, 9.7, 0.6, 5, 1.1),
                       (RK, -12.4, 3.9, 0, 1.1), (RK, 13.0, 4.0, 0, 1.1), (RK, -16.0, -7.6, 78, 1.0),
                       (TR, 1.6, -6.2, 8, 1.0), (TR, 14.2, -1.4, 80, 1.0), (JR, -14.6, -10.6, 0, 1.1), (JR, -13.4, -11.0, 40, 1.0), (JR, 15.0, -9.0, 10, 1.15), (JR, 14.6, -10.3, 80, 0.95), (JR, 15.9, -10.1, 200, 1.0),
                       (OR_, -10.4, 1.6, 0, 1.3), (OR_, 12.2, 1.4, 50, 1.3), (BK, -8.0, -5.6, 0, 1.1), (BK, 6.9, -5.2, 30, 1.1), (BK, 7.8, -4.4, 70, 1.0), (BK, 11.9, -7.8, 10, 1.1), (BK, -5.2, -8.4, 80, 1.0)):
    C.put(me, me.name, H0 @ T(x, y, PZ) @ R('Z', a + g.normal(0, 3)) @ S(s), tint=dark)
    if me is TR:
        C.put(TW, 'trough.water', H0 @ T(x, y, PZ) @ R('Z', a), flags='noshadow')
for me, x, y in ((HK, -7.4, -6.2), (HK, 1.2, -5.4), (HD, 7.6, -6.6), (HK, 12.4, -5.9), (HK, -12.2, -6.8)):
    C.put(me, me.name, H0 @ T(x, y, TOP - 0.1) @ R('Z', g.uniform(0, 360)) @ R('X', g.normal(0, 1.5)))
# Lanterns under the eave; one has gone out. Two bays stay bare: seen from the stop the relics hang before them.
LN = [kit.to_mesh(silk_lantern(1.15, 0.50, 40 + k, 0.55, (1.0, 0.7, 0.0)[k], (0.25, 0.5, 0.7)[k]), f'hall.lantern{k}') for k in range(3)]
for i, k in ((0, 1), (2, 2)):
    M = H0 @ T((XS[i] + XS[i + 1]) / 2, YF - 1.35, Z_LOW + 0.05) @ R('X', g.normal(0, 2)) @ R('Z', g.uniform(0, 360))
    C.put(LN[k], 'hall.lantern', M)
    if k < 2:
        C.lamp((M @ np.array([0, 0, -1.3, 1]))[:3], (0.75, 0.5)[k], 9, (1.0, 0.92)[k], 0.4)
# Stone rails along the front, two of them gone.
RP = [kit.to_mesh(rail_post(k + 30, 1.35, k % 2).dye(0.6), f'hall.post{k}') for k in range(2)]
RB = [kit.to_mesh(rail_panel(1.98, 0.95, s_, e).dye(0.6), f'hall.panel{e}') for s_, e in ((3, 0), (4, 1))]
for s in (-1, 1):
    n = 6
    x0, x1 = s * (SW + 0.4), s * (PX - 0.5)
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        C.put(RP[i % 2], 'hall.post', H0 @ T(x, PY0 + 0.45, PZ) @ R('X', g.normal(0, 1)) @ R('Y', g.normal(0, 1)))
        if i < n and (s, i) not in ((1, 2), (-1, 4)):
            C.put(RB[1 if (s, i) in ((1, 3), (-1, 1)) else 0], 'hall.panel', H0 @ T(x + (x1 - x0) / n / 2, PY0 + 0.45, PZ) @ R('Z', 0 if s > 0 else 180) @ S((abs(x1 - x0) / n - 0.24) / 1.98, 1, 1))
C.save()
