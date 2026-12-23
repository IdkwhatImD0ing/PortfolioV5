"""The balcony on stilts before the moon gate, the tea pavilion at its end, the crooked stair that climbs to it."""
import math

import numpy as np

from common import *  # noqa: F401,F403
from common import ground, CA, G, K, O, PR, Q, R, S, T, TI, Stones, bar, boulder, lamp, log, put, rng, solid, tone
from cave import F as GATE

C = 'balcony'
DECK = 6.0
# The deck's outline, front to back: a long part before the gate, a bay that stands further out at the pool.
X0, X1, XP, Y0, YP, Y1 = -16.2, 9.3, 1.0, 17.6, 15.6, 27.0
LOW = 5.0                           # the tea pavilion's bay lies a metre lower, so the gate shows over its roof
PC = np.array([5.35, 20.1])         # middle of the pavilion
KIOSK = []                          # what the pavilion is made of, to set it down again on the long stair


def level(x):
    return LOW if x > XP else DECK


def deck():
    r = rng('deck')
    # Planks run from the cliff to the edge; ends uneven, some newer, one gone.
    kinds = []
    for k in range(6):
        p = G.box((0.30, 4.0, 0.075), 0.012, seg=(1, 5, 1), grain=1, mat='timber_dark')
        p.v[:, 2] += 0.006 * G.noise(p.v * [3, 0.8, 1] + k * 7, k) - 0.010 * (np.abs(p.v[:, 0]) > 0.12)
        p.v[:, 0] += 0.006 * G.noise(p.v * [0, 0.7, 0] + k * 3, k + 5)
        p.uv = p.uv + k * 0.71
        p.bare(G.fbm(p.v * [3, 0.5, 1] + k * 5, 3, k) > 0.18)
        kinds.append(G.to_mesh(p, f'abode.plank{k}'))
    out = []
    for xa, xb, yf in ((X0, XP, Y0), (XP + 0.04, X1, YP)):
        z = level(xb)
        x = xa
        while x < xb - 0.05:
            w = min(r.uniform(0.25, 0.34), xb - x)
            y0 = yf - 0.22 + r.normal(0, 0.05)
            cut = y0 + r.uniform(3.6, 5.4)
            for a, b in ((y0, cut), (cut + 0.012, Y1)):
                if r.random() < 0.012:
                    continue
                put(kinds[int(r.integers(6))], 'abode.plank', T(x + w / 2, (a + b) / 2, z - 0.04 + r.normal(0, 0.005)) @ R('Z', r.normal(0, 0.12)) @ R('Y', r.normal(0, 0.5)) @ S((w - 0.012) / 0.30, (b - a) / 4.0, 1), C, tint=tuple(tone(r, 0.17, 0.06, 1.25)))
            x += w
        # Joists whose carved ends look out under the planks, the big edge beam, cross beams from post to post.
        for i, x in enumerate(np.arange(xa + 0.3, xb, 1.24)):
            out.append(bar((x, yf - 0.42, z - 0.22), (x, Y1, z - 0.22), 0.17, 0.24, 'timber_dark', i))
            out.append(TI.fist(0.24, 0.16, i, 'timber_red').rot('Z', -90).move(x, yf - 0.38, z - 0.34))
        out.append(bar((xa - 0.35, yf + 0.02, z - 0.52), (xb + 0.35, yf + 0.02, z - 0.52), 0.30, 0.40, 'timber_red', 3, bow=0.04))
        out.append(bar((xa - 0.35, yf + 0.04, z - 1.75), (xb + 0.35, yf + 0.04, z - 1.75), 0.18, 0.24, 'timber_dark', 4, bow=0.03))
        for y in (21.4, 24.6):
            out.append(bar((xa - 0.3, y, z - 0.52), (xb + 0.3, y, z - 0.52), 0.28, 0.36, 'timber_dark', int(y)))
    # The step down: a boarded face and five broad treads.
    out.append(G.box((0.08, Y1 - YP - 2.2, DECK - LOW), 0.01, seg=(1, 6, 1), grain=1, mat='timber_dark').move(XP + 0.02, (Y1 + Y0) / 2, (DECK + LOW) / 2 - 0.05))
    for k in range(5):
        out.append(bar((XP + 0.22 + 0.30 * k, 19.3, DECK - 0.167 * (k + 1) - 0.04), (XP + 0.22 + 0.30 * k, 21.7, DECK - 0.167 * (k + 1) - 0.04), 0.34, 0.08, 'timber_dark', k + 20))
    for y in (19.25, 21.75):
        out.append(bar((XP + 0.0, y, DECK - 0.10), (XP + 1.75, y, LOW - 0.02), 0.08, 0.26, 'timber_red', int(y)))
    put(G.join(out), 'abode.joists', col=C)


def stilts():
    """Old trunks on boulders, each as long as its stone allows, tied by braces and iron."""
    r = rng('stilts')
    places = [(-15.6, Y0), (-11.6, Y0), (-5.4, Y0), (0.2, Y0), (1.6, YP), (5.3, YP), (8.9, YP), (-15.4, 21.4), (-11.0, 21.4), (-5.6, 21.4), (1.5, 21.4), (5.2, 21.4), (8.8, 21.4)]
    posts = [G.to_mesh(TI.column(0.27, 6.4, 60 + k, cracks=3, bare_to=2.4, mat='timber_red'), f'abode.stilt{k}') for k in range(3)]
    feet = [G.to_mesh(boulder(80 + k, 1.7, 0.75, 8), f'abode.foot{k}') for k in range(4)]
    straps = G.to_mesh(TI.strap(0.268, 0.12, 5), 'abode.strap')
    brace = []
    for i, (x, y) in enumerate(places):
        z = min(3.0, max(-1.2, ground(x, y))) + r.uniform(0.2, 0.7)
        put(feet[i % 4], 'abode.foot', T(x, y, z - 0.42) @ R('Z', r.uniform(0, 360)) @ S(*r.uniform(0.85, 1.25, 2), r.uniform(0.9, 1.15)), C, tint=tuple(tone(r, 0.12, 0.04, 0.85)))
        put(posts[i % 3], 'abode.stilt', T(x, y, z - 0.05) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 0.5)) @ S(1, 1, (level(x) - 0.70 - z) / 6.4), C, tint=tuple(tone(r, 0.12, 0.05, 0.8)))
        for h in (0.55, 4.0):
            if z + h < level(x) - 1.2 and r.random() < 0.8:
                put(straps, 'abode.strap', T(x, y, z + h) @ R('Z', r.uniform(0, 360)), C)
        # Knee braces to the edge beam.
        if y < 19:
            for s in (-1, 1):
                if (i, s) in ((0, -1), (3, 1), (4, -1), (6, 1)):
                    continue
                brace.append(bar((x + s * 0.2, y, level(x) - 2.1), (x + s * 1.45, y, level(x) - 0.72), 0.13, 0.18, 'timber_red', i * 3 + s))
    # Long crossing poles, lashed: later repairs.
    for a, b, k in (((-15.4, Y0 + 0.3, 1.0), (-11.7, Y0 + 0.3, 4.6), 1), ((-11.5, Y0 + 0.32, 1.1), (-15.3, Y0 + 0.34, 4.5), 2), ((1.8, YP + 0.3, 0.4), (5.2, YP + 0.3, 3.4), 3), ((8.7, YP + 0.3, 0.2), (5.5, YP + 0.3, 3.5), 4), ((-5.2, Y0 + 0.3, 1.0), (0.0, Y0 + 0.3, 4.3), 5)):
        brace.append(log(a, b, 0.095, 0.08, 7, 'timber_dark', k, 0.006))
    put(G.join(brace), 'abode.braces', col=C)


def bay(w, seed, h=1.02, gone=0.08, reed=False):
    """One bay of the railing: top rail, a band of bars and squares, its foot rail; x along it."""
    r = rng('bay', seed)
    out = [G.tube([(-w / 2, 0, h), (0, 0, h - 0.012), (w / 2, 0, h)], 0.052, 8, mat='timber_red'), bar((-w / 2, 0, h - 0.26), (w / 2, 0, h - 0.26), 0.055, 0.06, 'timber_red', seed), bar((-w / 2, 0, 0.13), (w / 2, 0, 0.13), 0.06, 0.08, 'timber_red', seed + 1)]
    n = int(round(w / 0.20))
    for i in range(1, n):
        if r.random() < gone:
            continue
        x = -w / 2 + w * i / n
        top = h - 0.27 if i % 3 else h - 0.03
        q = G.box((0.036, 0.036, top - 0.15), 0.005, mat='timber_red').move(x, 0, (top + 0.15) / 2)
        out.append(q.rot('Y', r.normal(0, 0.3)))
    for i in range(0, n, 3):
        x = -w / 2 + w * min(n, i + 1.5) / n
        out.append(G.box((0.16, 0.03, 0.03), 0.004, mat='timber_red').move(x, 0, 0.45 + 0.12 * (i % 2)))
    return G.join(out)


def rail():
    r = rng('rail')
    kinds = [G.to_mesh(bay(2.0, k), f'abode.bay{k}') for k in range(4)]
    post = G.join([G.box((0.15, 0.15, 1.28), 0.02, seg=(1, 1, 3), mat='timber_red').move(0, 0, 0.60), G.lathe([(0.055, 1.22), (0.05, 1.26), (0.085, 1.30), (0.095, 1.37), (0.07, 1.44), (0.0, 1.50)], 10, 'timber_red')])
    post.bare(G.fbm(post.v * 2.2, 3, 4) > 0.2)
    post = G.to_mesh(post, 'abode.railpost')
    lines = [((X0, 25.2), (X0, Y0)), ((X0, Y0), (-11.0, Y0)), ((-7.7, Y0), (XP - 0.05, Y0)), ((XP - 0.05, Y0), (XP - 0.05, 19.2)), ((XP - 0.05, 21.8), (XP - 0.05, 25.6)), ((XP + 0.1, Y0 - 0.2), (XP + 0.1, YP)), ((XP + 0.1, YP), (X1, YP)), ((X1, YP), (X1, 25.0))]
    seen = set()
    for a, b in lines:
        a, b = np.array(a), np.array(b)
        L = np.linalg.norm(b - a)
        n = max(1, int(round(L / 2.05)))
        d = (b - a) / L
        turn = math.degrees(math.atan2(d[1], d[0]))
        z = level(max(a[0], b[0]))
        for i in range(n + 1):
            p = a + (b - a) * i / n
            key = (round(p[0], 1), round(p[1], 1))
            if key not in seen:
                seen.add(key)
                put(post, 'abode.railpost', T(p[0], p[1], z) @ R('Z', turn + r.normal(0, 1)) @ R('X', r.normal(0, 0.7)), C, tint=tuple(tone(r, 0.1, 0.05)))
            if i < n:
                m = a + (b - a) * (i + 0.5) / n
                put(kinds[int(r.integers(4))], 'abode.bay', T(m[0], m[1], z + 0.02) @ R('Z', turn) @ R('X', r.normal(0, 0.8)) @ S((L / n - 0.12) / 2.0, 1, 1), C, tint=tuple(tone(r, 0.12, 0.06)))


def pavilion():
    """Four columns, a steep tent roof with corners that sweep up, blinds, the tea table, cushions, a stove."""
    r = rng('tea')
    P0 = T(PC[0], PC[1], LOW)
    half, H = 2.2, 3.45

    def set_(me, name, M, **kw):
        ob = put(me, name, P0 @ M, C, **kw)
        KIOSK.append((ob.data, name, M, kw))
    col = G.to_mesh(TI.column(0.185, H, 71, cracks=2, bare_to=1.4), 'abode.teacol')
    foot = G.lathe([(0.34, -0.02), (0.35, 0.08), (0.27, 0.12), (0.31, 0.19), (0.28, 0.26), (0.21, 0.28), (0.0, 0.28)], 20, 'carved')
    foot = G.to_mesh(foot, 'abode.teafoot')
    out = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            set_(col, 'abode.teacol', T(sx * half, sy * half, 0.2) @ R('Z', 40 * sx + 70 * sy))
            set_(foot, 'abode.teafoot', T(sx * half, sy * half, 0))
    bpart, btop = TI.dougong(2, 0.30, 3, True, 0, 0.13, 0.18, 0.105)
    br = G.to_mesh(bpart, 'abode.bracket')
    for k in range(4):
        f = R('Z', 90 * k)
        def add(p):
            out.append(p.xf(f))
        add(bar((-half - 0.5, -half, H + 0.05), (half + 0.5, -half, H + 0.05), 0.20, 0.30, 'timber_paint', k, bow=0.02))
        add(bar((-half - 0.35, -half, H + 0.26), (half + 0.35, -half, H + 0.26), 0.30, 0.12, 'timber_red', k + 4))
        add(bar((-half, -half, H - 0.52), (half, -half, H - 0.52), 0.10, 0.16, 'timber_red', k + 8))
        for x in np.linspace(-half + 0.35, half - 0.35, 9):
            add(G.box((0.04, 0.04, 0.32), 0.006, mat='timber_red').move(x, -half, H - 0.28))
        for s in (-1, 1):
            q = TI.spandrel(0.95, 0.62, k * 2 + s + 3, 0.08)
            if s > 0:
                q.scale(-1, 1, 1)
            add(q.move(s * (half - 0.12), -half, H - 0.60))
        for x in (-half, -half / 3, half / 3):
            set_(br, 'abode.bracket', f @ T(x, -half, H + 0.32) @ (R('Z', 45) if x == -half else np.eye(4)), tint=tuple(tone(r, 0.1, 0.05)))
    ze = H + 0.32 + btop + 0.10
    rf = TI.Roof(3.8, 3.8, ze - 0.42, lift=0.95, push=0.28, gable=3.799, seed=6, sag=0.05, slope=0.36, curve=0.105, overhang=1.4, reach=3.3, pitch=0.34)
    runs = {k: G.bare_mesh(p, 'tile.' + k) for k, p in TI.tile_runs(0.19).items()}
    for nm, M in rf.tiles():
        if np.isfinite(M).all():
            set_(runs[nm], 'abode.tearoof', M)
    under, raf = rf.under()
    small = TI.small_pieces()
    sm = {k: G.bare_mesh(p, 'tile.' + k) for k, p in small.items() if k != 'ridge.tile'}
    set_(under, 'abode.teaunder', np.eye(4))
    for nm, M in raf:
        if np.isfinite(M).all() and np.linalg.norm(M[:3, 0]) > 0.08:
            set_(sm[nm], 'abode.rafter', M)
    hips = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            h = rf.hip(sx, sy)
            d = h[0] - h[1]
            d /= np.linalg.norm(d)
            e = [h[0] + d * 0.5 * q * 0.5 + np.array([0, 0, 0.5 * 0.85 * (q * 0.5) ** 1.8]) for q in (2, 1.4, 0.7)]
            pts = np.concatenate([np.array(e), h])
            rp, caps = TI.ridge_of(pts, 0.40, 3 + sx + 2 * sy, np.r_[0.42, 0.6, 0.8, np.full(len(h), 1.0)])
            hips.append(rp)
            for _, M in caps:
                set_(sm['cap'], 'abode.cap', M)
    top = rf.hip(1, 1)[-1]
    fin = G.lathe([(0.62, -0.25), (0.60, 0.0), (0.46, 0.08), (0.58, 0.18), (0.52, 0.30), (0.30, 0.36), (0.26, 0.44), (0.40, 0.56), (0.42, 0.68), (0.32, 0.82), (0.18, 0.88), (0.30, 1.0), (0.31, 1.12), (0.20, 1.26), (0.07, 1.36), (0.10, 1.44), (0.0, 1.62)], 20, 'verdigris', lambda a, i: 1 + (0.09 * np.abs(np.cos(a * 5)) if i in (3, 4) else 0))
    hips.append(fin.rot('X', 1.6).move(0, 0, top[2]))
    set_(G.join(hips), 'abode.teahips', np.eye(4))
    set_(G.join(out), 'abode.teatimber', np.eye(4))
    # Corner bells and lanterns.
    bell = G.to_mesh(PR.bell(1), 'abode.bell')
    for sx in (-1, 1):
        for sy in (-1, 1):
            h = rf.hip(sx, sy)[0]
            set_(bell, 'abode.bell', T(h[0] * 1.02, h[1] * 1.02, h[2] - 0.02))
    for i, (x, y, s, pw) in enumerate(((-half - 0.8, -half - 0.7, 0.62, 0.40), (half + 0.8, -half - 0.7, 0.62, 0.36), (0.0, 0.1, 0.70, 0.62))):
        me = PR.silk_lantern(1.2, 0.60, 41 + i, 0.75 if i < 2 else 1.35, 1.0, 0.15)
        z = ze - 0.45 if i < 2 else H + 1.35
        put(me, f'abode.tealantern{i}', P0 @ T(x, y, z) @ S(s), C)
        lamp(PC[0] + x, PC[1] + y, LOW + z - (1.5 if i < 2 else 2.0) * s, pw, 10 if i < 2 else 11, 0.4)
    # Bamboo blinds, one half down, one rolled up.
    for k, drop_ in ((0, 0.5), (1, 2.0), (2, 1.4)):
        n = max(3, int(drop_ / 0.045))
        b = []
        for i in range(0, n, 2):
            b.append(G.box((2 * half - 0.6, 0.010, 0.066), 0.002, seg=(6, 1, 1), grain=0, mat='bamboo').move(0, 0.01 * math.sin(i * 0.5), H - 0.62 - i * 0.045))
        b.append(G.tube([(-half + 0.28, -0.03, H - 0.66 - n * 0.045), (0, -0.03, H - 0.69 - n * 0.045), (half - 0.28, -0.03, H - 0.66 - n * 0.045)], 0.05 + 0.05 * (2.2 - drop_) / 2, 9, mat='bamboo'))
        for x in (-1.5, 0, 1.5):
            b.append(G.box((0.03, 0.02, drop_ + 0.1), 0.004, mat='rope').move(x, -0.02, H - 0.62 - drop_ / 2))
        p = G.join(b)
        p.dye(np.array([1.0, 0.95, 0.8]) * 0.9)
        put(p, f'abode.blind{k}', P0 @ R('Z', 90 * (k + 1)) @ T(0, -half + 0.12, 0), C)
    tea(P0)


def tea(P0):
    """Tea for two, still warm."""
    r = rng('teaset')
    t = [G.box((1.75, 0.98, 0.075), 0.018, seg=(4, 2, 1), grain=0, mat='lacquer_black').move(0, 0, 0.44)]
    for sx in (-1, 1):
        t.append(G.extrude([(-0.40, 0), (-0.32, 0), (-0.27, 0.12), (0.27, 0.12), (0.32, 0), (0.40, 0), (0.43, 0.40), (-0.43, 0.40)], 0.06, 0.012, 'lacquer_black').rot('X', 90).rot('Z', 90).move(sx * 0.72, 0, 0))
    tray = G.box((0.72, 0.46, 0.05), 0.012, mat='bamboo').move(-0.12, 0.05, 0.505)
    pot = G.lathe([(0.06, 0), (0.115, 0.03), (0.135, 0.085), (0.12, 0.145), (0.075, 0.165), (0.07, 0.178), (0.02, 0.185), (0.02, 0.21), (0.0, 0.215)], 16, 'tile_grey').move(-0.2, 0.05, 0.53).dye((1.5, 0.75, 0.55))
    sp = G.tube([(-0.32, 0.05, 0.60), (-0.38, 0.05, 0.63), (-0.42, 0.05, 0.69)], np.array([0.03, 0.02, 0.014]), 7, mat='tile_grey').dye((1.5, 0.75, 0.55))
    ha = G.tube([(-0.075, 0.05, 0.66), (-0.0, 0.05, 0.655), (0.0, 0.05, 0.58), (-0.08, 0.05, 0.57)], 0.012, 5, mat='tile_grey').dye((1.5, 0.75, 0.55))
    t += [tray, pot, sp, ha]
    for x, y in ((0.45, -0.28), (-0.5, 0.33), (0.12, 0.0), (0.2, 0.16)):
        t.append(G.lathe([(0.03, 0), (0.05, 0.02), (0.056, 0.055), (0.048, 0.055), (0.036, 0.018), (0.0, 0.016)], 12, 'plaster_white').move(x, y, 0.48 if abs(x) > 0.3 else 0.532).dye((0.95, 1.05, 1.0)))
    d = G.lathe([(0.09, 0), (0.17, 0.035), (0.16, 0.035), (0.0, 0.015)], 14, 'tile_glaze').move(0.62, 0.22, 0.48)
    t.append(d)
    for i in range(7):  # plums
        t.append(G.lathe([(0, -0.028), (0.028, 0), (0, 0.028)], 7, 'cloth_red').move(0.62 + 0.06 * math.cos(i), 0.22 + 0.06 * math.sin(i), 0.53 + 0.03 * (i > 5)))
    put(G.join(t), 'abode.teatable', P0 @ T(-0.05, 0.9, 0) @ R('Z', 7), C)
    cu = G.lathe([(0.36, 0.0), (0.42, 0.05), (0.40, 0.11), (0.26, 0.14), (0.0, 0.12)], 20, 'bamboo')
    a = G.to_mesh(cu, 'abode.mat')
    for x, y, t_ in ((-1.25, 0.75, 10), (1.2, 1.1, 40), (0.15, -0.15, 80)):
        put(a, 'abode.mat', P0 @ T(x, y, 0.01) @ R('Z', t_), C, tint=tuple(tone(r, 0.12, 0.05)))
    s = [G.lathe([(0.20, 0.0), (0.24, 0.06), (0.21, 0.1), (0.25, 0.3), (0.26, 0.40), (0.21, 0.42), (0.18, 0.35), (0.0, 0.33)], 14, 'tile_grey'), G.lathe([(0.17, 0.355), (0.0, 0.37)], 10, 'ember'),
         G.lathe([(0.10, 0.42), (0.15, 0.48), (0.145, 0.56), (0.08, 0.62), (0.03, 0.635), (0.02, 0.67), (0.0, 0.675)], 12, 'iron'), G.tube([(0.13, 0, 0.55), (0.12, 0, 0.75), (0, 0, 0.82), (-0.12, 0, 0.75), (-0.13, 0, 0.55)], 0.009, 5, mat='iron')]
    put(G.join(s), 'abode.kettle', P0 @ T(1.65, 1.75, 0), C)
    lamp(PC[0] + 1.65, PC[1] + 1.75, LOW + 0.5, 0.16, 3.0, 0.1, 0.2, color=(170, 52, 12))


def left_lying():
    """What people who live here leave about: jars, a broom, drying herbs, a bonsai, firewood under the deck."""
    r = rng('things')
    vat = G.lathe([(0.34, 0), (0.48, 0.18), (0.56, 0.5), (0.52, 0.78), (0.46, 0.86), (0.52, 0.92), (0.46, 0.92), (0.40, 0.84), (0.42, 0.6), (0.0, 0.58)], 22, 'tile_glaze')
    vat.grow(0.3)
    va = G.to_mesh(vat, 'abode.vat')
    for x, y, z, s in ((-15.0, 24.0, DECK, 1.0), (-13.9, 24.6, DECK, 0.75), (-3.6, 25.4, DECK, 0.8), (-13.0, 19.6, ground(-13.0, 19.6), 1.2), (-11.7, 20.3, ground(-11.7, 20.3), 0.95)):
        put(va, 'abode.vat', T(x, y, z) @ R('Z', r.uniform(0, 360)) @ S(s), C, tint=tuple(tone(r, 0.15, 0.08, 0.9)))
    # Trays of herbs on a rack by the rail.
    h = []
    for i in range(3):
        z = 0.5 + 0.48 * i
        h.append(G.lathe([(0.46, z), (0.52, z + 0.07), (0.48, z + 0.07), (0.45, z + 0.025), (0.0, z + 0.03)], 18, 'bamboo'))
        h.append(G.lathe([(0.44, z + 0.05), (0.2, z + 0.08), (0.0, z + 0.07)], 14, 'soil').dye(np.array([[1.6, 1.1, 0.5], [0.9, 1.3, 0.6], [1.7, 0.6, 0.4]][i])))
    for a in range(4):
        x, y = 0.5 * math.cos(a * math.pi / 2 + 0.785), 0.5 * math.sin(a * math.pi / 2 + 0.785)
        h.append(log((x, y, 0), (x * 0.9, y * 0.9, 1.75), 0.025, 0.02, 6, 'bamboo', a))
    put(G.join(h), 'abode.herbs', T(-14.6, 18.9, DECK) @ R('Z', 20), C)
    b = [log((0, 0, 0.35), (0.35, 0.1, 1.65), 0.018, 0.016, 6, 'bamboo', 3)]
    for k in range(22):
        a = k * 2.4
        b.append(G.tube([(0, 0, 0.38), (-0.07 + 0.05 * math.cos(a), 0.05 * math.sin(a), 0.2), (-0.12 + 0.13 * math.cos(a), 0.13 * math.sin(a), 0.0)], 0.006, 4, caps=False, mat='rope'))
    put(G.join(b), 'abode.broom', T(-4.5, 24.9, DECK), C)
    # Firewood, stacked between two stilts.
    w = []
    for i in range(46):
        x, z = (i % 12) * 0.21 + r.normal(0, 0.03) + (0.1 if (i // 12) % 2 else 0), (i // 12) * 0.18 + 0.1
        w.append(G.tube([(x, -0.45 + r.normal(0, 0.05), z), (x, 0.45 + r.normal(0, 0.05), z)], r.uniform(0.07, 0.10), 6, mat='bark_old'))
    put(G.join(w), 'abode.firewood', T(-9.6, 21.0, ground(-8.4, 21.0) + 0.02), C)
    # A hat and a straw cape on pegs by the gate.
    hat = G.lathe([(0.42, 0), (0.40, 0.02), (0.20, 0.13), (0.05, 0.24), (0.0, 0.25)], 20, 'bamboo').rot('X', 84)
    put(hat, 'abode.hat', GATE @ T(-5.0, -0.12, 8.3), C)
    gourd = G.lathe([(0.0, 0), (0.12, 0.04), (0.15, 0.13), (0.10, 0.23), (0.055, 0.27), (0.09, 0.34), (0.08, 0.41), (0.02, 0.46), (0.015, 0.52)], 14, 'bamboo').dye((1.4, 0.9, 0.5))
    put(gourd, 'abode.gourd', GATE @ T(-5.5, -0.2, 7.8), C)
    # A small old tree in a stone tray: a pine shaped by hand, on the rail side of the gate.
    pot = G.stone((1.1, 0.6, 0.26), 9, 0.4, 0.02, 0.05, mat='carved')
    put(pot, 'abode.tray', GATE @ T(4.7, -1.2, DECK + 0.62), C)
    put(G.stone((0.7, 0.5, 0.5), 12, 0.4, 0.02, 0.05, mat='carved'), 'abode.traystand', GATE @ T(4.7, -1.2, DECK + 0.25), C)
    tr = G.spline([(0, 0, 0.1), (0.12, 0.02, 0.35), (-0.05, 0.03, 0.62), (0.22, 0, 0.9), (0.55, 0, 1.02)], 16)
    put(G.tube(tr, np.linspace(0.07, 0.018, 16), 7, mat='bark_pine'), 'abode.bonsai', GATE @ T(4.6, -1.2, DECK + 0.65), C)


FOOT, LANDING, HEAD = np.array([-17.2, 3.4, 0.0]), np.array([-14.2, 9.9, 2.85]), np.array([-9.35, 17.35, DECK])


def stair():
    """Two flights of rough slabs that turn on a boulder, on a base of laid stone; a rope on posts for a rail."""
    r = rng('stair')
    st = Stones('abode.step', (2.6, 0.55, 0.24), 6, 'step', 91, step=0.3, r0=0.012, r1=0.06, rough=0.016)
    for me in st.me:   # hollowed by feet
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        co[:, 2] -= np.where(co[:, 2] > 0.05, 0.026 * np.exp(-(co[:, 0] / 0.62) ** 2), 0)
        me.vertices.foreach_set('co', co.reshape(-1))
    face = Stones('abode.base', (1.5, 0.95, 0.95), 9, 'boulder', 131, step=0.24, r0=0.03, r1=0.26, freq=1.5, rough=0.06)
    rails = []
    for a, b, n, w in ((FOOT, LANDING, 17, 2.7), (LANDING, HEAD, 19, 2.35)):
        d = b - a
        L = math.hypot(d[0], d[1])
        ang = math.degrees(math.atan2(d[1], d[0])) - 90
        go = L / n
        rise = (b[2] - a[2]) / n
        F = T(*a) @ R('Z', ang)
        for i in range(n):
            put(st.me[int(r.integers(6))], 'abode.step', F @ T(r.normal(0, 0.05), (i + 0.5) * go, (i + 1) * rise - 0.115 + r.normal(0, 0.008)) @ R('Z', r.normal(0, 1.4) + (180 if r.random() < 0.5 else 0)) @ R('X', r.normal(0, 0.7)) @ R('Y', r.normal(0, 0.6)) @ S(w / 2.6 * r.uniform(0.95, 1.06), (go + 0.10) / 0.55, 1), C, tint=tuple(tone(r, 0.12, 0.04, 1.0)))
        # The base: courses of rough blocks on both sides, up to the steps.
        for s in (-1, 1):
            z = -0.35
            while z < b[2]:
                h = r.uniform(0.55, 1.25)
                y = max(0.0, (z + 0.12 - a[2]) / rise * go + 0.2)
                while y < L + 0.15:
                    ln = h * r.uniform(0.9, 2.1)
                    topz = a[2] + (y / go) * rise - 0.02
                    if topz > z + 0.12:
                        hh = min(h, topz - z - 0.02)
                        face.put(F @ T(s * (w / 2 - 0.22 + 0.10 * (b[2] - z) / 6), y + ln / 2, z + hh / 2 - a[2]) @ R('Z', 90 + r.normal(0, 3.5)) @ R('X', r.normal(0, 3)) @ R('Y', r.normal(0, 2)), (ln + 0.10, 0.85, hh + 0.06), r, C, tone(r, 0.17, 0.07, 1.12))
                    y += ln
                z += h
        # Kerb stones and rail posts on the open side.
        for s in (-1, 1):
            for i in range(0, n + 1, 4):
                y, z = i * go, a[2] + i * rise
                q = F @ np.array([s * (w / 2 - 0.02), y, z - a[2], 1.0])
                rails.append((s, q[:3], len(rails)))
    posts, ropes = [], []
    by = {-1: [], 1: []}
    for s, q, i in rails:
        if by[s] and np.linalg.norm(by[s][-1] - q) < 0.6:
            continue
        by[s].append(q)
        posts.append(log(q - [0, 0, 0.2], q + np.array([r.normal(0, 0.03), r.normal(0, 0.03), 1.05]), 0.062, 0.052, 7, 'timber_dark', i))
    for s in (-1, 1):
        for a, b in zip(by[s][:-1], by[s][1:]):
            for h, sag in ((0.96, 0.12), (0.55, 0.09)):
                t = np.linspace(0, 1, 8)
                P = (a + (b - a) * t[:, None]) + np.stack([0 * t, 0 * t, h - sag * 4 * t * (1 - t)], 1)
                ropes.append(G.tube(P, 0.024, 5, caps=False, mat='rope'))
    put(G.join(posts), 'abode.stairposts', col=C)
    put(G.join(ropes), 'abode.stairrope', col=C)
    # The landing: one big flat boulder, and the filling between the walls.
    put(boulder(301, 4.4, 0.60, 14, 0.14), 'abode.landing', T(LANDING[0] + 0.1, LANDING[1] + 0.25, LANDING[2] - 1.16) @ R('Z', 30), C)
    put(G.stone((3.0, 2.7, 0.26), 77, 0.35, 0.02, 0.09, mat='step'), 'abode.landingslab', T(LANDING[0] + 0.05, LANDING[1] + 0.1, LANDING[2] - 0.08) @ R('Z', -34), C)
    for i, (x, y, s) in enumerate(((-18.9, 2.6, 1.6), (-15.5, 2.8, 1.1), (-16.6, 8.0, 1.9), (-11.6, 10.6, 1.5), (-12.9, 14.6, 1.7), (-8.0, 15.2, 1.3), (-15.9, 11.7, 1.4))):
        put(boulder(320 + i, s, 0.7, 9), f'abode.stairrock{i}', T(x, y, max(-0.3, ground(x, y)) + 0.12) @ R('Z', 50 * i), C, tint=tuple(tone(r, 0.1, 0.04, 0.9)))


def lanterns():
    """Stone lanterns at the foot and on the landing: every lamp in the picture is a thing one can see."""
    st = G.to_mesh(PR.stone_lantern(5, 3.0), 'abode.stonelantern')
    core = [G.to_mesh(PR.lantern_core(q, 3.0, 5 + k), f'abode.core{k}') for k, q in enumerate((1.0, 0.75))]
    for i, (x, y, z, h, p) in enumerate(((-19.1, 4.0, 0.0, 2.1, 0.40), (-12.2, 8.9, 2.75, 1.7, 0.34), (-11.1, 17.0, DECK, 1.5, 0.24))):
        m = T(x, y, z) @ R('Z', 25 * i) @ S(h / 3.0)
        put(st, 'abode.stonelantern', m, C)
        put(core[i % 2], 'abode.core', m, C)
        lamp(x, y, z + 0.72 * h, p, 8.5, 0.25)
    # Under the deck a lantern on a hook: the underside glows, the stilts stand against it.
    me = PR.silk_lantern(1.0, 0.5, 61, 0.5, 0.9, 0.2)
    put(me, 'abode.underlantern', T(-3.2, 18.9, DECK - 0.75) @ S(0.62), C)
    lamp(-3.2, 18.9, DECK - 1.75, 0.42, 9, 0.35)


def ivy():
    """Creepers over the stair's wall and the deck's edge."""
    for i, (x, y, z, turn, l) in enumerate(((-15.6, 8.1, 2.0, 215, 1.7), (-12.0, 10.9, 3.2, 130, 2.6), (-10.7, 13.6, 4.4, 130, 3.4), (-9.7, 15.8, 5.4, 130, 3.8), (-14.2, 17.3, 5.6, 180, 2.4), (-2.0, 17.3, 5.6, 180, 1.8), (9.5, 17.8, 4.6, 90, 2.6))):
        put(Q.creeper(40 + i, l), f'abode.vine{i}', T(x, y, z) @ R('Z', turn), C)


def kiosk():
    """The same carpenter's pavilion once more, over the first landing of the long stair: a place to get one's breath."""
    import ways
    P, ang = ways.landing(1)
    M0 = T(P[0], P[1], P[2]) @ R('Z', ang)
    for me, name, M, kw in KIOSK:
        put(me, name, M0 @ T(0, 0, 0.02) @ M, C, **kw)
    base = [G.stone((6.0, 6.0, 0.42), 401, 0.5, 0.03, 0.10, mat='step').move(0, 0, -0.24), G.stone((5.4, 5.4, 0.5), 402, 0.6, 0.03, 0.12, mat='step').move(0, 0, -0.66), G.stone((4.7, 4.7, 0.6), 403, 0.6, 0.03, 0.12, mat='step').move(0, 0, -1.15)]
    put(G.join(base), 'abode.kioskbase', M0, C)
    bench = G.to_mesh(G.join([G.box((0.42, 3.4, 0.08), 0.02, seg=(1, 3, 1), grain=1, mat='timber_red').move(0, 0, 0.44)] + [G.box((0.34, 0.10, 0.42), 0.02, mat='timber_dark').move(0, y, 0.21) for y in (-1.4, 0, 1.4)]), 'abode.bench')
    for s in (-1, 1):
        put(bench, 'abode.bench', M0 @ T(s * 2.2, 0, 0.02), C)
    me = PR.silk_lantern(1.2, 0.60, 71, 1.2, 1.0, 0.15)
    put(me, 'abode.kiosklantern', M0 @ T(0, 0, 4.6) @ S(0.8), C)
    lamp(0, 0, 2.9, 0.9, 12, 0.4, m=O @ M0)


def build():
    deck()
    stilts()
    rail()
    pavilion()
    left_lying()
    stair()
    lanterns()
    ivy()
    kiosk()
