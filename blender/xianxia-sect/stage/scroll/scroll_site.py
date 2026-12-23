"""Round the jade scroll: the terrace, the ring of signs under the slips, the six-sided pavilion of two storeys, the stone
desk, the Sword Tomb, the walk in and the walk out. Plan of the stop: x right, y away, z up."""
import math

import bpy
import numpy as np

import kit
import library_site as LS
import ringhall as H
import timber
from carving import cut_text, trigrams
from ground import steps, wall
from kit import Part, R, S, T, box, extrude, fbm, join, lathe, many, mid, noise, put, quads, ring, smooth, spline, stone, sweep, tube
from pagoda import LANT, old, plaque_v
from props import bell, candles, lantern_core, rail_panel, rail_post, silk_lantern, stone_lantern, weed

C = 'site'
LS.C = C
g = np.random.default_rng(29)
EDGE = (-27.0, 27.0, -19.0, 24.0)
SCROLL = (-11.1, -4.0)
RISE = 0.32                    # the terrace stands this much over the lawn, clear of its humps
N = 6
TAN = math.tan(math.pi / N)


def emblem():
    """The middle of the ring: a round of dark stone, the sun lying in the moon, in bronze."""
    d = lathe([(1.88, 0.0), (1.88, 0.066), (1.0, 0.07), (0.0, 0.07)], 36, 'basalt').dye(1.5)
    a = np.linspace(math.radians(140), math.radians(400), 30)
    o = np.stack([np.cos(a) * 1.45, np.sin(a) * 1.45], 1)
    b = np.linspace(math.radians(400), math.radians(140), 30)
    i = np.stack([np.cos(b) * 1.14, np.sin(b) * 1.14 + 0.36], 1)
    moon = extrude(np.concatenate([o, i[2:-2]]), 0.03, 0.006, 'bronze').move(0, 0, 0.075)
    q = np.arange(24) * math.pi / 12
    r = np.where(np.arange(24) % 2, 0.34, 0.74)
    sun = extrude(np.stack([np.cos(q) * r, np.sin(q) * r + 0.36], 1), 0.03, 0.006, 'bronze').move(0, 0, 0.075)
    return join([d, moon, sun])


def terrace(O):
    x0, x1, y0, y1 = EDGE
    RING = 11.4
    keep = lambda x, y: math.hypot(x - SCROLL[0], y - SCROLL[1] - 1.0) > RING - 0.4 and math.hypot(x - 12, y - 29.5) > 6.5
    out = LS.field(x0 + 0.6, x1 - 0.6, y0 + 0.6, y1 - 0.6, 0.05, row=(1.05, 1.6), long=(1.5, 2.9), keep=keep, mat='marble', plain=lambda x, y: x > 0 and (y > 2 or x > 18) or y > 9)
    # Round the scroll the stones lie in rings.
    from pagoda import ring_stones
    P = O @ T(SCROLL[0], SCROLL[1] + 1.0, 0)
    rings = [emblem(), ring_stones(1.9, 3.7, 14, 0.07, 32), ring_stones(3.7, 5.4, 22, 0.07, 33), ring_stones(5.4, 6.2, 34, 0.09, 34, mat='step'), ring_stones(6.2, 8.8, 26, 0.07, 35), ring_stones(8.8, 9.5, 48, 0.09, 36, mat='step'), ring_stones(9.5, 11.0, 34, 0.065, 37, mat='marble'), ring_stones(11.0, 13.0, 38, 0.035, 38, mat='marble')]
    rs = join(rings)
    m = np.linalg.inv(np.eye(4))
    rs.move(SCROLL[0], SCROLL[1] + 1.0, 0)
    floor = join(out + [rs])
    put(floor, 'floor', C, O, lit=True, angle=32)
    bed = box((x1 - x0 - 0.4, y1 - y0 - 0.4, 0.3), 0.01, seg=(12, 10, 1), mat='soil').move((x0 + x1) / 2, (y0 + y1) / 2, -0.22).dye(0.55)
    put(bed, 'floor.bed', C, O)
    # A verse cut round the ring and filled with jade: what the slips say, for whoever stands under them.
    text = '焚我殘軀熊熊聖火生亦何歡死亦何苦為善除惡惟光明故喜樂悲愁皆歸塵土'
    made = {}
    for k, ch in enumerate(text):
        if ch not in made:
            v, t = kit.glyph_tris(ch, 1.05, font=H.font(), res=2, bold=0.018)
            q = Part(v, t, None, 'glyph_jade')
            q = kit.drop(q, kit.face_normals(q.v, q.f)[:, 2] > 1e-9)
            made[ch] = kit.to_mesh(q, f'glyph.floor{ord(ch):x}')
        a = -90 - 360 * k / len(text)
        q = math.radians(a)
        put(made[ch], made[ch].name, C, P @ T(7.5 * math.cos(q), 7.5 * math.sin(q), 0.088) @ R('Z', a + 90), flags='noshadow', tint=(0.26, 0.26, 0.26))
    hoop = [lathe([(r + w, 0.05), (r + w, 0.094), (r, 0.094), (r, 0.05)], 72, 'bronze') for r, w in ((6.22, 0.09), (8.66, 0.09))]
    put(join(hoop), 'floor.hoops', C, P)
    # Its outer wall, and the rail with gaps where one comes and goes.
    sides = [((x0, y0), (x1, y0), [(9.2, 14.8)]), ((x1, y0), (x1, y1), [(-6.0, -1.0), (13.4, 15.6)]), ((x1, y1), (x0, y1), [(5.0, 19.0)]), ((x0, y1), (x0, y0), [])]
    kerb = []
    for k, (a, b, gaps) in enumerate(sides):
        a, b = np.array(a, float), np.array(b, float)
        L_ = np.linalg.norm(b - a)
        d = (b - a) / L_
        yaw = math.degrees(math.atan2(d[1], d[0]))
        w = wall(L_, 1.55, 40 + k, course=(0.5, 0.7), length=(1.1, 2.2), batter=0.03, mat='ashlar', cell=0.9)
        put(w, f'terrace.wall{k}', C, O @ T(a[0], a[1], -1.5) @ R('Z', yaw))
        s = 0.0
        while s < L_ - 0.1:
            l = min(g.uniform(1.5, 2.4), L_ - s)
            if L_ - s - l < 0.8:
                l = L_ - s
            q = a + d * (s + l / 2)
            t = H.block((l - 0.012, 0.68, 0.26), int(g.integers(9999))).rot('Z', yaw).move(q[0] - d[1] * 0.28, q[1] + d[0] * 0.28, -0.045 + g.normal(0, 0.008))
            kerb.append(t.dye(np.clip(g.normal(1.0, 0.12), 0.6, 1.3)))
            s += l
        i = 0 if abs(d[0]) > 0.5 else 1
        cuts = sorted([v for q in gaps for v in q] + [a[i], b[i]], reverse=a[i] > b[i])
        inn = np.array([-d[1], d[0]]) * 0.30
        for u, v in zip(cuts[::2], cuts[1::2]):
            p, q = a.copy(), b.copy()
            p[i], q[i] = u, v
            LS.rail(O, p + inn, q + inn, 0.07, 60 + k + int(abs(u)), 0.14)
    put(join(kerb), 'terrace.kerb', C, O, lit=True)


def walks(O):
    """In from the stair of the steles, up three steps; out on the right, through a gate, to the formation's stair."""
    floor = LS.field(9.4, 14.6, -46.4, -20.1, -0.33, row=(0.9, 1.35), long=(1.3, 2.4)) + LS.field(27.9, 46.4, -5.8, -1.2, -0.33, row=(0.9, 1.35), long=(1.3, 2.4))
    put(join(floor), 'walks', C, O, lit=True, angle=32)
    put(join([box((5.4, 26.6, 0.3), 0.01, seg=(2, 8, 1), mat='soil').move(12, -33.2, -0.58), box((18.7, 4.8, 0.3), 0.01, seg=(6, 2, 1), mat='soil').move(37.1, -3.5, -0.58)]).dye(0.55), 'walks.bed', C, O)
    st = [steps(9.5, 14.5, -20.95, -19.0, -0.34, 0.07 + RISE, 5, 51, hollow=0.03), steps(-2.4, 2.4, 0, 1.85, -0.34, 0.07 + RISE, 5, 52, hollow=0.03).rot('Z', 90).move(28.85, -3.5, 0)]
    for x in (9.2, 14.8):
        st.append(stone((0.42, 2.25, 0.30), 53, 0.5, 0.014, 0.07, mat='step').rot('X', 20.5).move(x, -19.98, 0.02))
    put(join(st), 'walk.steps', C, O, lit=True)
    for x in (9.15, 14.85):
        LS.rail(O, (x, -46.2), (x, -36.0), -0.33, int(x), 0.1)
    for y in (-6.1, -0.9):
        LS.rail(O, (33.0, y), (46.2, y), -0.33, int(20 + y), 0.1)
    return LS.small_gate(O @ T(37.0, -3.5, -0.33) @ R('Z', 90), '玉简阁')


# ---------------------------------------------------------------- the pavilion

def lattice_side(a, s, z0, h, seed, lit, dado=0.6, r=0.17, mat='timber_red', open_=0):
    """One side between two posts: three leaves, warm paper behind them."""
    k = np.random.default_rng(seed)
    out = [H.post(r, h + 0.02, seed, mat).move(-s / 2, -a, z0), box((s, 0.20, 0.26), 0.02, seg=(3, 1, 1), grain=0, mat='timber_paint').move(0, -a, z0 + h - 0.16), box((s + 0.3, 0.34, 0.11), 0.02, seg=(3, 1, 1), grain=0, mat='timber_red').move(0, -a, z0 + h + 0.03), box((s, 0.16, 0.14), 0.02, seg=(3, 1, 1), grain=0, mat='timber_red').move(0, -a, z0 + 0.07)]
    n = max(3, int(round((s - 2 * r) / 0.95)))
    w = (s - 2 * r) / n
    for i in range(n):
        lf = H.leaf_window(w - 0.02, h - 0.42, seed * 3 + i, dado, 0.17, back=None if i == open_ else 'paper_lit', pattern=i % 2)
        lf.mat = np.where(lf.mat == mid('timber_dark'), mid('timber_red'), lf.mat)
        pap = np.unique(lf.f[lf.mat == mid('paper_lit')])
        pap = pap[pap >= 0]
        lf.m[pap, 2] = 0.50 + 0.18 * k.random()
        x = -s / 2 + r + (i + 0.5) * w
        if i == open_:
            lf.move(w / 2, 0, 0).rot('Z', -k.uniform(55, 80)).move(-w / 2, 0, 0)
        out.append(lf.move(x, -a, z0 + 0.14))
    return old(join(out), seed, 0.34, 1.0)


def pavilion(O):
    """玉简阁: a walk round it below, a gallery above, a steep six-sided roof with a gourd of glazed clay."""
    B = O @ T(12, 29.5, 0) @ R('Z', 1.5)
    lamps = []
    base = []
    for a, z0, z1 in ((7.3, -0.8, 0.46), (6.6, 0.3, 0.92)):
        s = 2 * a * TAN
        w = box((s, 0.30, z1 - z0 - 0.14), 0.02, seg=(6, 1, 1), grain=0, mat='ashlar').move(0, -a + 0.17, (z0 + z1 - 0.14) / 2)
        n = int(round(s / 1.5))
        base += [join([w] + [H.block((s / n - 0.012, 0.75, 0.18), 600 + k).move(-s / 2 + (k + 0.5) * s / n, -a + 0.36, z1 - 0.09) for k in range(n)])]
    b = join(base)
    b.grow(0.2 + 0.5 * fbm(b.v * 0.9, 3, 4))
    H.around(b, 'pav.base', C, B, N)
    put(join([H.disc(N, 6.0, 0.90, 'paving'), H.disc(N, 6.7, 0.44, 'paving', a_in=6.2)]), 'pav.floor', C, B)
    fl = [steps(-1.9, 1.9, -7.6, -7.25, 0.33, 0.46, 1, 61), steps(-1.7, 1.7, -7.25, -6.58, 0.46, 0.92, 3, 62)]
    for s_ in (-1, 1):
        fl.append(stone((0.40, 1.95, 0.30), 63, 0.5, 0.014, 0.07, mat='step').rot('X', 27).move(s_ * 2.1, -7.45, 0.48))
    put(join(fl), 'pav.steps', C, B)
    from pagoda import ring_stones
    put(join([ring_stones(7.6, 9.2, 30, 0.02, 71, mat='marble'), ring_stones(9.2, 10.6, 34, -0.01, 72, mat='marble'), H.disc(16, 11.2, -0.14, 'soil').dye(0.7)]), 'pav.apron', C, B)
    # Below: red posts, painted beams, brackets; the room stands back behind them.
    a1 = 4.9
    s1 = 2 * a1 * TAN
    z = 0.92
    h = 3.75
    side = []
    for x in (-s1 / 2, -0.20 * s1, 0.20 * s1):
        side += [H.post(0.24, h, 70 + int(x * 3), 'timber_red', 14).move(x, -a1, z), lathe([(0.42, 0.0), (0.42, 0.06), (0.36, 0.17), (0.27, 0.20)], 16, 'carved').move(x, -a1, z)]
    side += [box((s1, 0.24, 0.36), 0.03, seg=(4, 1, 1), grain=0, mat='timber_paint').move(0, -a1, z + h - 0.20), box((s1, 0.18, 0.26), 0.03, seg=(4, 1, 1), grain=0, mat='timber_paint').move(0, -a1, z + h - 0.78), box((s1 + 0.4, 0.42, 0.13), 0.025, seg=(4, 1, 1), grain=0, mat='timber_red').move(0, -a1, z + h + 0.05)]
    pan = timber.flower_panel(s1 * 0.36, 0.30, 21, 700)
    side += [pan.copy().move(x, -a1 - 0.12, z + h - 0.20) for x in (-0.33 * s1, 0.0, 0.33 * s1)]
    sp = extrude([(0, 0), (0.62, 0), (0.60, -0.08), (0.42, -0.13), (0.28, -0.24), (0.14, -0.29), (0.0, -0.48)], 0.09, 0.012, 'timber_paint').rot('X', 90)
    for x, q in ((-s1 / 2, 1), (-0.2 * s1, -1), (-0.2 * s1, 1), (0.2 * s1, -1), (0.2 * s1, 1), (s1 / 2, -1)):
        side.append(sp.copy().scale(q, 1, 1).move(x + q * 0.2, -a1, z + h - 0.92))
    side.append(box((s1, 0.05, 1.3), 0.006, seg=(4, 1, 1), grain=0, mat='plaster_red').move(0, -a1 + 0.05, z + h + 0.72))
    H.around(old(join(side), 6, 0.34, 1.0), 'pav.lower', C, B, N)
    bench = []
    for x0_, x1_ in ((-s1 / 2 + 0.25, -0.2 * s1 - 0.25), (0.2 * s1 + 0.25, s1 / 2 - 0.25)):
        P = [(x0_ + (x1_ - x0_) * k / 5, -a1, z + 0.1) for k in range(6)]
        bench += [H.bars([(x0_, -a1, z + v) for v in (0.12, 0.62, 0.95)], [(x1_, -a1, z + v) for v in (0.12, 0.62, 0.95)], 0.06, 0.07, 'timber_red'), H.bars(P, [(p[0], p[1], z + 0.62) for p in P], 0.04, 0.04, 'timber_red')]
    H.around(join(bench), 'pav.bench', C, B, N, first=lambda k: k != 0)
    ai = 3.35
    si = 2 * ai * TAN
    for v, name in ((0, 'pav.room0'), (1, 'pav.room1')):
        me = kit.to_mesh(lattice_side(ai, si, z, 3.6, 81 + v, True, open_=1 if v == 0 else 9), name)
        for k in range(v, N, 2):
            put(me, name, C, B @ R('Z', 60 * k))
    dg, tp = timber.dougong(3, 0.42, 8, both=False, pitch=0.252)
    sc = 0.78 / tp
    dg.scale(sc)
    me = kit.to_mesh(old(dg, 5, 0.18, 1.1), 'pav.dougong')
    zb = z + h + 0.10
    for k in range(N):
        m = B @ T(0, 0, zb) @ R('Z', 60 * k)
        for x in (-0.20 * s1, 0.0, 0.20 * s1):
            put(me, 'pav.dougong', C, m @ T(x, -a1, 0) @ R('Z', g.normal(0, 0.8)))
        put(me, 'pav.dougong', C, m @ T(-s1 / 2, -a1, 0) @ R('Z', -30) @ S(1.02, 1.14, 1))
    ra = a1 + 1.26 * sc
    zp = zb + 0.78 + 0.08
    H.around(tube([(x, -ra, zp) for x in np.linspace(-ra * TAN - 0.1, ra * TAN + 0.1, 5)], 0.11, 8, mat='timber_red'), 'pav.purlin', C, B, N)
    bl = bell()
    from pagoda import _dummy
    bst = [(kit.thin(kit.sculpted(n, _dummy(), 700, 90), 700, n), 1.0) for n in ('beast_dragon', 'beast_lion')]
    r1 = H.RingRoof(N, 3.62, 7.7, 5.55, lift=1.0, push=0.34, slope=0.24, curve=0.055, sag=0.06, seed=3, pitch=0.42, overhang=2.0, mat='tile_glaze')
    for k in range(2):
        rm = kit.to_mesh(r1.side(k, 0.05), f'pav.eave0{k}')
        for j in range(k, N, 2):
            put(rm, rm.name, C, B @ R('Z', 60 * j))
    H.around(r1.hip_ridge(3, 0.38, 0.55, bst, bl), 'pav.hip0', C, B, N)
    # Above.
    a2, z2, h2 = 3.45, r1.top + 0.62, 2.75
    s2 = 2 * a2 * TAN
    ab = a2 + 1.0
    small, st_ = timber.dougong(2, 0.42, 9, both=False, pitch=0.252)
    small.scale(0.48 / st_)
    sm = kit.to_mesh(small, 'pav.bracket')
    for k in range(N):
        m = B @ T(0, 0, z2 - 0.64) @ R('Z', 60 * k)
        for x, q in ((-0.5, -30), (-0.17, 0), (0.17, 0)):
            put(sm, 'pav.bracket', C, m @ T(x * 2 * (a2 + 0.3) * TAN, -(a2 + 0.3), 0) @ R('Z', q))
    put(join([H.disc(N, ab, z2, 'timber_red', a_in=a2 - 0.2), H.disc(N, ab, z2 - 0.18, 'timber_red', down=True, a_in=a2 - 0.2), H.loft([H.ngon(N, a2 + 0.25, z2 - 0.65), H.ngon(N, a2 + 0.25, z2 - 0.1)], 'plaster_red')]), 'pav.gallery', C, B)
    sr = 2 * (ab - 0.1) * TAN
    rl = [H.post(0.07, 1.15, 90, 'timber_red', 8, cracks=False).move(-sr / 2, -(ab - 0.1), z2), sweep([(x, -ab, z2 - 0.08) for x in np.linspace(-ab * TAN, ab * TAN, 3)], [(-0.04, -0.13), (0.04, -0.13), (0.04, 0.13), (-0.04, 0.13)], 1.0, up=(0, 0, 1), caps=False, mat='timber_paint')]
    y = -(ab - 0.1)
    rl.append(H.bars([(-sr / 2, y, z2 + v) for v in (0.14, 0.66, 0.98)], [(sr / 2, y, z2 + v) for v in (0.14, 0.66, 0.98)], 0.06, 0.07, 'timber_red'))
    q = np.linspace(-sr / 2 + 0.2, sr / 2 - 0.2, 12)
    rl.append(H.bars([(x, y, z2 + 0.16) for x in q], [(x, y, z2 + 0.64) for x in q], 0.03, 0.03, 'timber_red'))
    H.around(join(rl), 'pav.rail', C, B, N)
    for v, name in ((0, 'pav.upper0'), (1, 'pav.upper1')):
        me = kit.to_mesh(lattice_side(a2, s2, z2, h2, 91 + v, True, open_=2 if v == 0 else 9), name)
        for k in range(v, N, 2):
            put(me, name, C, B @ R('Z', 60 * k))
    dk = 0.72
    me = bpy.data.meshes['pav.dougong']
    zb = z2 + h2 + 0.08
    for k in range(N):
        m = B @ T(0, 0, zb) @ R('Z', 60 * k)
        for x, q in ((-0.5, -30), (-0.17, 0), (0.17, 0)):
            put(me, 'pav.dougong', C, m @ T(x * s2, -a2, 0) @ R('Z', q) @ S(dk))
    H.around(box((s2, 0.05, 1.1), 0.006, seg=(3, 1, 1), grain=0, mat='plaster_red').move(0, -a2 + 0.05, zb + 0.5), 'pav.board', C, B, N)
    ra = a2 + 1.26 * sc * dk
    zp = zb + 0.78 * dk + 0.08
    H.around(tube([(x, -ra, zp) for x in np.linspace(-ra * TAN - 0.1, ra * TAN + 0.1, 5)], 0.10, 8, mat='timber_red'), 'pav.purlin2', C, B, N)
    r2 = H.RingRoof(N, 0.28, 6.1, zp - 0.62, lift=1.05, push=0.34, slope=0.28, curve=0.118, sag=0.06, seed=5, pitch=0.40, overhang=1.9, mat='tile_glaze')
    for k in range(2):
        rm = kit.to_mesh(r2.side(k + 4, 0.07, crown=False), f'pav.eave1{k}')
        for j in range(k, N, 2):
            put(rm, rm.name, C, B @ R('Z', 60 * j))
    H.around(r2.hip_ridge(5, 0.36, 0.55, bst, bl), 'pav.hip1', C, B, N)
    fin = lathe([(0.62, -0.5), (0.58, 0.0), (0.36, 0.12), (0.30, 0.24), (0.52, 0.42), (0.62, 0.70), (0.52, 1.00), (0.26, 1.18), (0.20, 1.26), (0.34, 1.42), (0.36, 1.62), (0.20, 1.82), (0.10, 1.95), (0.07, 2.2), (0.0, 2.35)], 20, 'tile_glaze')
    put(fin, 'pav.finial', C, B @ T(0, 0, r2.top - 0.10) @ R('X', 1.5))
    put(plaque_v('玉简阁', 0.63, 6)[0], 'pav.plaque', C, B @ T(0, -(a2 + 1.62), zp - 2.32) @ R('X', 9), angle=50)     # under the eave, which hid its first character
    # Light inside, two lanterns under the lower eave.
    lights = LANT()
    for k in range(6):
        q = math.radians(60 * k + 20)
        put(lights[k % 3], lights[k % 3].name, C, B @ T(2.3 * math.cos(q), 2.3 * math.sin(q), z + 3.5))
        put(lights[(k + 1) % 3], lights[(k + 1) % 3].name, C, B @ T(2.2 * math.cos(q), 2.2 * math.sin(q), z2 + h2 - 0.1))
    for q, zz, p in ((0, z + 2.4, 1.0), (120, z + 2.4, 0.9), (240, z + 2.4, 0.9), (60, z2 + 1.7, 0.8), (240, z2 + 1.7, 0.8)):
        m = B @ T(2.0 * math.cos(math.radians(q)), 2.0 * math.sin(math.radians(q)), zz)
        lamps.append(dict(position=H.page_point(m), power=p, reach=8, size=0.35))
    ln = [kit.to_mesh(silk_lantern(1.05, 0.46, 12 + k, 0.55, gl, 0.25), f'pav.lantern{k}') for k, gl in enumerate((1.0, 0.75))]
    for k, q in enumerate((-60, -120, 0, 180)):
        d = np.array([math.cos(math.radians(q)), math.sin(math.radians(q))]) * 7.2
        m = B @ T(d[0], d[1], 5.55)
        put(ln[k % 2], ln[k % 2].name, C, m @ R('X', g.normal(0, 2)) @ R('Z', g.uniform(0, 360)))
        lamps.append(dict(position=H.page_point(m @ T(0, 0, -1.2)), power=0.8, reach=9, size=0.35))
    return lamps


# ---------------------------------------------------------------- the desk and the tomb

def stone_desk(O):
    """A table cut from one slab, a brush still wet, ink, a scroll weighted open, two drum stools."""
    out = [stone((3.0, 1.35, 0.17), 700, 0.5, 0.014, 0.07, mat='step').move(0, 0, 0.92).dye(1.15)]
    for s in (-1, 1):
        out.append(stone((0.42, 1.05, 0.84), 701 + s, 0.4, 0.014, 0.08, mat='carved', taper=0.08).move(s * 0.98, 0, 0.42))
    sheet = LS._mat(1.7, 0.62)
    p = Part(sheet[0], sheet[1], sheet[2], 'old_paper').dye((1.75, 1.68, 1.5)).move(-0.25, 0.05, 1.015)
    c = Part([(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)], [[0, 1, 2, 3]], None, 'lacquer_black')
    r = np.random.default_rng(9)
    A = [T(-0.95 + 0.115 * i + r.normal(0, 0.004), 0.28 - 0.082 * j, 1.052) @ S(0.055 * r.uniform(0.7, 1.1), 0.05 * r.uniform(0.7, 1.1), 1) for i in range(10) for j in range(6) if not (i < 4 and j > 7 - i)]
    out += [p, many(c, np.array(A))]
    out += [tube([(x, -0.32, 1.06), (x, 0.42, 1.06)], 0.05, 8, mat='old_paper').dye(1.3) for x in (-1.12, 0.62)]
    out += [box((0.36, 0.25, 0.07), 0.018, mat='basalt').move(1.02, 0.18, 1.04), box((0.19, 0.045, 0.045), 0.008, grain=0, mat='lacquer_black').rot('Z', 35).move(1.05, 0.21, 1.10)]
    rk = [tube([(x, 0.42, 1.0), (x, 0.42, 1.36)], 0.018, 6, mat='bamboo') for x in (0.75, 1.25)] + [tube([(0.70, 0.42, 1.36), (1.30, 0.42, 1.36)], 0.018, 6, mat='bamboo')]
    rk += [tube([(0.82 + 0.12 * k, 0.42, 1.34), (0.82 + 0.12 * k, 0.42, 1.08)], [0.010, 0.016], 6, mat=('bamboo', 'timber_red')[k % 2]) for k in range(4)]
    out += rk + [tube([(0.70, -0.30, 1.03), (1.02, -0.18, 1.04)], [0.012, 0.018], 6, mat='bamboo')]
    drum = lathe([(0.0, 0.0), (0.24, 0.0), (0.30, 0.08), (0.34, 0.26), (0.30, 0.44), (0.25, 0.50), (0.0, 0.51)], 18, 'carved')
    out += [drum.copy().move(-0.3, -1.25, 0), drum.copy().move(1.7, -0.9, 0)]
    j = join(out)
    j.grow(0.15 + 0.3 * fbm(j.v * 1.4, 3, 8) * (j.v[:, 2] < 0.98))
    put(j, 'desk', C, O @ T(4.0, 14.0, 0.06) @ R('Z', -14))
    put(kit.to_mesh(candles(4, 9, 0.22), 'desk.candles'), 'desk.candles', C, O @ T(2.4, 13.6, 0.06))
    return [dict(position=H.page_point(O @ T(2.4, 13.4, 0.9)), power=0.3, reach=5, size=0.25)]


def workshop(O):
    """Where the slips are made: one lies half cut on trestles, its dust still under it; a ladder at the post for whoever
    lays the gold."""
    r = np.random.default_rng(31)
    from scroll_jade import slip
    out = []
    for x in (-1.7, 1.7):
        out += [box((0.16, 1.5, 0.14), 0.015, grain=1, mat='timber_dark').move(x, 0, 0.78)]
        out += [box((0.09, 0.09, 0.88), 0.012, mat='timber_dark').rot('X', 14 * s).move(x + q, s * 0.52, 0.40) for s in (-1, 1) for q in (-0.05, 0.05)]
    out.append(box((3.4, 0.10, 0.10), 0.012, grain=0, mat='timber_dark').move(0, 0, 0.38))
    p, t, _ = slip(977)
    p.v[:, 2] = np.maximum(p.v[:, 2], -5.6)
    p.rot('Y', 90).move(2.8, 0, 0)                                          # laid down along x
    p.rot('X', 90).move(0, 0, 0.85 + t / 2 + 0.01)
    out += [stone((1.3, 0.55, 0.30), 41 + k, 0.4, 0.03, 0.10, mat='jade').rot('Z', a).move(x, y, 0.14).dye((1.05, 0.74, 0.88)) for k, (x, y, a) in enumerate(((-3.6, 0.5, 20), (-3.2, -0.6, -35)))]
    out += [box((0.34, 0.05, 0.05), 0.01, grain=0, mat='timber_dark').rot('Z', a).move(x, y, 1.10) for x, y, a in ((0.5, 0.12, 40), (0.9, -0.1, 75), (-0.6, 0.05, 10))]
    out += [lathe([(0.0, 0.0), (0.16, 0.0), (0.22, 0.10), (0.24, 0.26), (0.21, 0.27), (0.0, 0.12)], 14, 'timber_dark').move(1.5, -1.0, 0), lathe([(0.0, 0.0), (0.24, 0.0), (0.30, 0.08), (0.34, 0.26), (0.30, 0.44), (0.25, 0.50), (0.0, 0.51)], 18, 'carved').move(0.4, 1.15, 0)]
    dust = lathe([(1.5, 0.0), (0.9, 0.035), (0.3, 0.06), (0.0, 0.065)], 20, 'marble', lambda a, i: 1 + 0.25 * np.sin(a * 3 + 1) + 0.12 * np.sin(a * 7))
    dust.scale(1.3, 0.55, 1).dye((1.1, 1.3, 1.15))
    m = O @ T(-19.0, 13.5, 0.06) @ R('Z', 14)
    put(old(join(out + [dust]), 12, 0.2, 1.2), 'workshop', C, m)
    p.mat[:] = mid('jade')
    p.c = np.clip(p.c * np.array([1.0, 0.72, 0.88]), 0, 2)
    p.m[:, 2] = 0.5
    put(p, 'workshop.slip', C, m)
    # The ladder: two poles, rungs tied on.
    L_ = 12.4
    rails = [tube([(s * (0.36 - 0.007 * z), 0.02 * math.sin(z * 0.4), z) for z in np.linspace(0, L_, 9)], np.linspace(0.055, 0.040, 9), 7, mat='bamboo') for s in (-1, 1)]
    rungs = [tube([(-0.44 + 0.006 * z, 0, z), (0.44 - 0.006 * z, 0, z + r.normal(0, 0.012))], 0.026, 6, mat='bamboo') for z in np.arange(0.45, L_ - 0.2, 0.42)]
    a = math.degrees(math.atan2(3.0, 11.9))
    put(join(rails + rungs).dye(1.1), 'ladder', C, O @ T(SCROLL[0] - 12.25 - 0.70 - 2.75, SCROLL[1] - 0.75, 0.06) @ R('Z', 90) @ R('X', a))
    broom = join([tube([(0, 0, 0.5), (0.02, 0, 1.9)], 0.018, 6, mat='bamboo'), lathe([(0.0, 0.0), (0.24, 0.0), (0.17, 0.25), (0.05, 0.56), (0.0, 0.58)], 12, 'rope', lambda a, i: 1 + 0.2 * np.sin(a * 5))]).scale(1, 0.4, 1)
    put(broom, 'broom', C, O @ T(-26.1, 9.0, 0.06) @ R('Y', -13))


def old_sword(L, w, seed, kind=0):
    """A sword that has stood in the rain for a hundred years. Point down, guard at z = 0, blade to -L."""
    r = np.random.default_rng(seed)
    z = np.linspace(0, -L, 18)
    k = w / 2 * (1 - 0.25 * (np.arange(18) / 17) ** 2) * np.r_[np.ones(15), 0.85, 0.55, 0.05]
    t = 0.028 * L ** 0.5
    nick = 1 - 0.12 * np.clip(r.normal(0, 1, (18, 2)) - 0.9, 0, 1)
    V = np.stack([np.stack([-k * nick[:, 0], z * 0, z], 1), np.stack([z * 0, z * 0 - t, z], 1), np.stack([k * nick[:, 1], z * 0, z], 1), np.stack([z * 0, z * 0 + t, z], 1)], 1)
    ids = np.arange(72).reshape(18, 4)[:, np.arange(5) % 4]
    b = Part(V.reshape(-1, 3), quads(ids), None, 'steel')
    if np.sum(kit.face_normals(b.v, b.f)[:, :2] * b.v[b.f].mean(1)[:, :2]) < 0:
        b.flip()
    b.m[:, 2] = np.clip(0.55 + 0.7 * fbm(b.v * np.array([6, 1, 2.2]) + seed, 3, seed) + 0.4 * smooth(-L * 0.4, -L * 0.8, b.v[:, 2]), 0, 1)
    b.dye(0.75)
    out = [b]
    if kind == 0:
        out.append(extrude([(-w * 1.5, 0.0), (-w * 1.2, -0.10), (0, -0.05), (w * 1.2, -0.10), (w * 1.5, 0.0), (w * 0.8, 0.09), (-w * 0.8, 0.09)], 0.11, 0.015, 'verdigris').rot('X', 90))
    else:
        out.append(lathe([(0.0, -0.03), (w * 1.3, -0.03), (w * 1.3, 0.04), (0.0, 0.05)], 16, 'verdigris'))
    h = 0.24 * L ** 0.6
    out += [lathe([(0.030 * L ** 0.5, 0.05), (0.036 * L ** 0.5, h * 0.5), (0.028 * L ** 0.5, h)], 9, 'rope' if r.random() < 0.6 else 'timber_dark'), lathe([(0.0, h - 0.02), (0.055 * L ** 0.5, h), (0.06 * L ** 0.5, h + 0.06), (0.0, h + 0.10)], 10, 'verdigris')]
    return join(out)


def tomb(O):
    """劍塚: a split boulder with two characters cut in its smoothed face, old swords driven into it and round it, a slab with
    places for four, one of them empty."""
    B = O @ T(31.2, 18.0, 0.0) @ R('Z', 24)
    n = 44
    u, v = np.linspace(0, 2 * math.pi, n + 1)[:-1], np.linspace(-0.32, 1, 22)
    U, V = np.meshgrid(u, v)
    r0 = np.sqrt(np.clip(1 - np.clip(V, 0, 1) ** 2.6, 0, 1))
    P = np.stack([np.cos(U) * r0 * 2.7, np.sin(U) * r0 * 2.0, V * 5.4], -1).reshape(-1, 3)
    d = P / np.maximum(np.linalg.norm(P * [1, 1, 0.4], axis=1, keepdims=True), 1e-6)
    P = P + d * (0.55 * fbm(P * 0.45 + 3, 4, 71) + 0.12 * fbm(P * 1.7, 3, 72))[:, None]
    for k in range(9):                                                     # flat breaks
        a, e = g.uniform(0, 6.28), g.uniform(-0.1, 0.7)
        nn = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)])
        if abs(nn[0]) < 0.45 and nn[1] < 0:
            continue
        q = (P - np.array([0, 0, 2.2])) @ nn
        lim = g.uniform(1.75, 2.35)
        P = P - nn * (np.maximum(q - lim, 0) * 0.92)[:, None]
    P[:, 1] = np.where((P[:, 1] < -1.62) & (P[:, 2] > 0.6), -1.62 - (P[:, 1] + 1.62) * -0.08, P[:, 1])
    crack = np.abs(P[:, 0] + 0.35 * (P[:, 2] - 2) * 0.4 - 1.25)
    P[:, 1] += 0.55 * smooth(0.22, 0.0, crack) * (P[:, 1] < 0) * smooth(1.0, 3.5, P[:, 2])
    # A face smoothed for the two characters, a little sunk, its rim standing.
    fx, fz = np.abs(P[:, 0] + 0.35), P[:, 2]
    front = P[:, 1] < 0
    P[:, 1] = np.where(front & (fx < 1.35) & (fz > 0.95) & (fz < 4.75), -1.74 + 0.03 * noise(P * 2, 4), P[:, 1])
    P[:, 1] = np.where(front & (fx < 0.70) & (fz > 1.35) & (fz < 4.25), -1.40, P[:, 1])
    b = Part(P, quads(np.arange(n * 22).reshape(22, n)[:, np.arange(n + 1) % n].T), None, 'boulder')
    if kit.face_normals(b.v, b.f)[:, 2].sum() < 0:
        b.flip()
    b.grow(0.15 + 0.6 * np.clip(b.v[:, 2] / 5.4, 0, 1) * (0.5 + fbm(b.v * 0.8, 3, 5)))
    put(b, 'tomb.rock', C, B, lit=True, angle=30)
    for k, ch in enumerate('劍塚'):
        f = cut_text(1.55, 1.55, ch, 1.18, 8 + k, 1500, 0.09, 1.0, 'carved')
        put(f, f'tomb.sign{k}', C, B @ T(-0.35, -1.67, 3.55 - k * 1.52))
    for k, (x, y, z, L, w, rx, ry, kind) in enumerate(((1.0, -0.5, 5.25, 2.6, 0.20, -9, 7, 0), (-1.2, 0.2, 5.0, 2.2, 0.16, 6, -16, 1), (0.1, 0.5, 5.75, 3.1, 0.26, 3, 3, 0), (2.3, -1.2, 2.6, 2.4, 0.18, -24, 22, 1), (-2.6, -0.9, 2.2, 2.0, 0.16, -18, -25, 0),
                                                       (-3.9, -2.3, 1.55, 2.2, 0.17, -6, -8, 1), (3.6, -2.6, 1.7, 2.5, 0.20, 5, 12, 0), (4.4, -0.8, 1.3, 1.9, 0.15, -12, 6, 1), (-4.6, 0.4, 1.7, 2.4, 0.19, 9, -5, 0), (2.4, -3.9, 1.25, 1.9, 0.14, -4, -15, 0))):
        put(old_sword(L, w, 800 + k, kind), f'tomb.sword{k}', C, B @ T(x, y, z) @ R('Y', ry) @ R('X', rx) @ R('Z', g.uniform(-30, 30)))
    sl = stone((4.2, 1.05, 0.42), 720, 0.5, 0.03, 0.14, mat='basalt').move(0, 0, 0.18)
    sl.dye((1.9, 2.0, 2.2))
    lie = [old_sword(1.5, 0.09, 811).rot('X', 90).rot('Z', 90).move(-0.9, 0.30, 0.43), old_sword(1.9, 0.24, 813, 1).rot('X', 90).rot('Z', 90).move(-0.2, -0.05, 0.45)]
    wood = old_sword(1.5, 0.10, 814).paint('timber_dark').rot('X', 90).rot('Z', 90).move(-0.6, -0.36, 0.43)
    put(join([sl] + lie + [wood]), 'tomb.slab', C, B @ T(-0.4, -4.4, 0) @ R('Z', 4))
    put(candles(7, 9, 0.26), 'tomb.candles', C, B @ T(1.9, -2.9, 0.02))
    # Flags lead to it from the terrace.
    put(join(LS.way([(26.5, 14.5), (28.6, 14.2), (30.8, 13.4)], 1.4, 0.06, 1, row=(0.7, 1.1))), 'tomb.way', C, O)
    # A low lantern before the stone: its light grazes the two characters and the blades.
    m = B @ T(-1.9, -3.7, 0.0) @ R('Z', 12) @ R('X', 2)
    put(stone_lantern(9, 1.9), 'tomb.lantern', C, m)
    put(lantern_core(1.0, 1.9, 4), 'tomb.core', C, m)
    return [dict(position=H.page_point(B @ T(1.9, -3.1, 0.9)), power=0.6, reach=8, size=0.3), dict(position=H.page_point(B @ T(-1.7, -3.9, 1.35)), power=1.1, reach=11, size=0.3)]


def build(O):
    lamps = []
    up = O @ T(0, 0, RISE)
    terrace(up)
    lamps += walks(O)
    lamps += pavilion(O)
    lamps += stone_desk(up)
    lamps += tomb(O)
    workshop(up)
    put(join([H.block((0.9, 2.0, 0.22), 91, 'step').move(27.75, 14.5, 0.16), H.block((0.7, 1.8, 0.18), 92, 'step').move(28.5, 14.4, 0.02)]), 'terrace.sidestep', C, O)
    lan = kit.to_mesh(stone_lantern(5, 2.6), 'stonelantern')
    cores = [kit.to_mesh(lantern_core(q, 2.6, k), f'core{k}') for k, q in enumerate((1.0, 0.6))]
    n = 0
    for y in (-13, -4, 5, 14):
        for s in (-1, 1):
            if (y, s) == (5, -1):
                continue
            m = up @ T(12 + s * 4.2 + g.normal(0, 0.1), y + g.normal(0, 0.15), 0.05) @ R('Z', g.uniform(0, 60)) @ R('X', g.normal(0, 1.3))
            put(lan, 'stonelantern', C, m)
            c = 0 if n % 3 else 1
            put(cores[c], cores[c].name, C, m)
            lamps.append(dict(position=H.page_point(m @ T(0, 0, 1.8)), power=0.5 if c == 0 else 0.3, reach=7.5, size=0.25))
            n += 1
    tufts = [kit.to_mesh(weed(k + 60, 0.34 + 0.12 * k, 'grass'), f'weed{k}') for k in range(3)]
    for k in range(70):
        x, y = (g.uniform(-26, 26), g.uniform(-18, 23))
        if math.hypot(x + 10, y + 3) < 9 or math.hypot(x - 12, y - 29.5) < 8 or abs(x - 12) < 2.5:
            continue
        put(tufts[k % 3], 'weed', C, up @ T(x, y, 0.03) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.5, 1.2)))
    return lamps
