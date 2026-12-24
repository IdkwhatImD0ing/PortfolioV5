"""The cave's mouth: a wall of rough blocks that closes it, the round moon gate in its carved stone ring, the name board
under a pent roof, the lived-in room behind, and the four letters cut into the cliff."""
import math

import numpy as np

from common import *  # noqa: F401,F403
import common
from common import ground, CA, G, K, O, PR, Q, R, S, T, TI, FONT, Stones, bar, boulder, log, rng, solid, tone

C = 'cave'
# Everything here but the letters is made in the gate's own frame: x along the wall, y into the rock, z up from the
# garden, the wall's face at y = 0. The rock has a round hole of 3.3 m behind it, 1.7 m further in (rock/stops.mjs).
F = T(-8.2 + 0.123 * 1.7, 28.3 - 0.992 * 1.7, 0) @ R('Z', 7.05)
GX, GZ = 0.0, 9.05           # middle of the round opening
YF = 0.0                     # the wall's face
RI, RO = 3.2, 4.22           # the ring, inside and outside
DECK = 6.0


def put(part, name, m=None, col=C, **kw):
    return common.put(part, name, F @ (np.eye(4) if m is None else m), col, **kw)


def lamp(x, y, z, *a, **kw):
    q = F @ np.array([x, y, z, 1.0])
    common.lamp(q[0], q[1], q[2], *a, **kw)


def wall():
    """Big blocks laid up in a cave mouth: their outline follows the rock, never a straight edge."""
    r = rng('wall')
    st = Stones('abode.block', (1.3, 0.8, 0.75), 10, 'step', 11, step=0.26, r0=0.03, r1=0.24, freq=1.5, rough=0.05, bottom=True)
    z = 4.2
    while z < 17.2:
        h = r.uniform(0.46, 0.98)
        zc = z + h / 2 - GZ
        # half width of the mouth at this height, left and right
        k = np.clip((z - 4.2) / 13.4, 0, 1)
        left = 6.7 - 1.5 * k ** 3 + 0.8 * math.sin(z * 0.9 + 1) + r.uniform(-0.6, 0.6)
        right = 6.4 - 1.2 * k ** 3 + 0.8 * math.sin(z * 0.8 + 3) + r.uniform(-0.6, 0.6)
        q = min(abs(zc - h / 2), abs(zc + h / 2)) if zc * zc > h * h / 4 else 0.0
        hole = math.sqrt(max(0.0, 3.78 ** 2 - q * q)) if q < 3.78 else 0.0
        spans = [(-left, -hole), (hole, right)] if hole > 0.2 else [(-left, right)]
        for a, b in spans:
            x = a
            while x < b - 0.05:
                w = h * r.uniform(0.9, 2.3)
                if b - x - w < 0.45:
                    w = b - x
                if w > 2.2:
                    w = w / 2
                y = YF + 0.40 + r.normal(0, 0.05) + 0.05 * k
                damp = 0.62 + 0.20 * k
                m = T(GX + x + w / 2, y, z + h / 2) @ R('Z', r.normal(0, 1.8)) @ R('X', r.normal(0, 1.6)) @ R('Y', r.normal(0, 1.3))
                st.put(F @ m, (w + 0.02, 0.8, h + 0.02), r, C, tone(r, 0.17, 0.06, damp))
                x += w
        z += h
    # The dark behind the joints.
    a = np.linspace(0, 2 * math.pi, 49)
    inn = np.stack([np.cos(a) * 3.7, 0 * a, np.sin(a) * 3.7], 1)
    o = np.stack([np.clip(np.cos(a) * 11, -4.4, 4.2), 0 * a, np.clip(np.sin(a) * 11, -4.6, 7.8)], 1)
    v = np.concatenate([inn, o]) + [GX, YF + 0.42, GZ]
    f = G.quads(np.arange(98).reshape(2, 49).T)
    p = G.Part(v, f, None, 'soil')
    if G.face_normals(p.v, p.f)[:, 1].sum() > 0:
        p.flip()
    p.dye(0.45)
    put(p, 'abode.joint', col=C)


def ring():
    """Eighteen wedge stones with running clouds, a roll on the inner edge, the lining of the short passage."""
    n = 18
    da = 2 * math.pi / n
    rm = (RI + RO) / 2
    w, h = rm * da, RO - RI
    kinds = []
    for k in range(3):
        g = np.random.default_rng(40 + k)
        rel = G.Relief(w, h, 0.012)
        rel.cloud(-0.03, 0.02, 0.36, g, 0.085, 1 if k % 2 else -1)
        rel.curl(-w * 0.36, -h * 0.20, 0.13, 0.5, 1.3, 0.045, 0.07, 1)
        rel.curl(w * 0.36, h * 0.16, 0.13, 3.5, 1.3, 0.045, 0.07, -1)
        X, Y = rel.grid()
        rel.H = np.maximum(rel.H, 0.075 * (G.smooth(h / 2 - 0.13, h / 2 - 0.09, np.abs(Y))))
        rel.H = rel.H * G.smooth(w / 2, w / 2 - 0.035, np.abs(X)) + 0.012 * G.fbm(np.stack([X * 3, Y * 3, X * 0 + k], -1), 3, k)
        p = rel.part(1500, 'carved')
        body = G.box((w - 0.012, h, 0.62), 0.02, seg=(3, 1, 1), mat='carved').move(0, 0, -0.32)
        p = G.join([p, body])
        # Bend the flat stone round the opening. Its x runs along the ring, its y outwards, its z towards the visitor.
        a = p.v[:, 0] / rm
        rad = rm + p.v[:, 1]
        z = p.v[:, 2]
        if p.n is not None:
            nx, ny, nz = p.n.T
            p.n = np.stack([nx * np.cos(a) + ny * np.sin(a), -nz, -nx * np.sin(a) + ny * np.cos(a)], 1)
        p.v = np.stack([rad * np.sin(a), -z, rad * np.cos(a)], 1)
        p.flip()
        if G.face_normals(p.v, p.f)[:, 1].sum() > 0:
            p.flip()
        p.grow(0.12 + 0.5 * G.fbm(p.v * 1.7 + k * 5, 3, k))
        p.bare(G.fbm(p.v * 1.3 + k * 3.1, 3, 20 + k) > 0.42)
        kinds.append(G.to_mesh(p, f'abode.wedge{k}'))
    r = rng('ring')
    for i in range(n):
        a = math.degrees(da) * i
        low = 0.5 - 0.5 * math.cos(math.radians(a))
        put(kinds[(i * 2 + i // 3) % 3], 'abode.wedge', T(GX, YF - 0.16 + r.normal(0, 0.012), GZ) @ R('Y', a + r.normal(0, 0.25)) @ T(0, 0, r.normal(0, 0.008)), C, tint=tuple(tone(r, 0.09, 0.035, 1.02 - 0.18 * low)))
    a = np.linspace(0, 2 * math.pi, 73)[:-1]
    # Roll and lining turned about the y axis: (radius, y).
    prof = [(RI + 0.30, YF - 0.22), (RI + 0.22, YF - 0.33), (RI + 0.10, YF - 0.37), (RI - 0.02, YF - 0.33), (RI - 0.06, YF - 0.22), (RI - 0.02, YF - 0.12), (RI + 0.02, YF - 0.06), (RI + 0.02, YF + 0.6), (RI + 0.02, YF + 1.25), (RI + 0.30, YF + 1.3)]
    v = np.array([[x * np.cos(a), np.full(72, y), x * np.sin(a)] for x, y in prof]).transpose(0, 2, 1)
    ids = np.arange(len(prof) * 72).reshape(len(prof), 72)[:, np.arange(73) % 72]
    p = G.Part(v.reshape(-1, 3), G.quads(ids.T), None, 'carved')
    c = p.v[p.f[:, 0]] * [1, 0, 1]
    if np.sum(G.face_normals(p.v, p.f)[72 * 0 + 5:] * -c[5:]) < 0:
        p.flip()
    p.v += 0.008 * G.fbm(p.v * 2.2, 3, 4)[:, None]
    p.bare((G.fbm(p.v * 1.4, 3, 9) > 0.35) | ((p.v[:, 2] < -2.7) & (G.fbm(p.v * 2.4, 3, 2) > -0.2)))
    put(p, 'abode.lining', T(GX, 0, GZ), C)
    # The worn sill one steps over.
    put(G.stone((4.6, 1.7, 0.42), 3, 0.4, 0.02, 0.07, mat='step'), 'abode.sill', T(GX, YF + 0.35, DECK + 0.06), C, tint=(1.05, 1.02, 0.95))
    put(G.stone((3.4, 0.8, 0.2), 5, 0.4, 0.02, 0.07, mat='step'), 'abode.sillstep', T(GX - 0.1, YF - 0.95, DECK + 0.08) @ R('Z', 1.4), C)


def shed(x0, x1, y0, y1, z0, z1, name, seed=0, lift=0.45):
    """A pent roof from the wall (y1, z1) down to its eave (y0, z0), its two ends lifted a little."""
    runs = {k: G.bare_mesh(p, 'tile.' + k) for k, p in TI.tile_runs(0.12).items()}
    r = rng('shed', seed)
    D, H = y1 - y0, z1 - z0
    mid, half = (x0 + x1) / 2, (x1 - x0) / 2

    def top(x, d):
        t = np.asarray(d, float) / D
        k = np.clip((np.abs(np.asarray(x, float) - mid) - half + 2.6) / 2.6, 0, 1) ** 2.1
        z = z0 + H * (0.72 * t + 0.28 * t * t) + lift * k * (1 - 0.4 * t) - 0.05 * np.sin((np.asarray(x) - x0) / (x1 - x0) * math.pi) + 0.02 * np.sin(np.asarray(x) * 1.7)
        return np.stack(np.broadcast_arrays(np.asarray(x, float), y0 + np.asarray(d, float) - 0.18 * k * (1 - t), z), -1)
    L = 0.345 * 0.93
    slope = math.hypot(D, H)
    n = int(round(slope / L))
    for x in np.arange(x0 + 0.2, x1 - 0.1, 0.36):
        k = 0
        while k < n:
            m = min(3, n - k)
            a, b = top(x, k * D / n), top(x, (k + m) * D / n)
            up = b - a
            ln = np.linalg.norm(up)
            up = up / ln
            ax = top(x + 0.05, k * D / n) - top(x - 0.05, k * D / n)
            nrm = np.cross(ax, up)
            nrm /= np.linalg.norm(nrm)
            j = r.normal(0, 1, 4)
            up = up + ax / np.linalg.norm(ax) * j[0] * 0.012
            up /= np.linalg.norm(up)
            M = np.eye(4)
            M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = np.cross(up, nrm), up * ln / (m * L), nrm, a + nrm * 0.006 * j[1]
            nm = ('eave' if k == 0 else 'run') + (str(m) if m < 3 else '3' + 'aabbccd'[int(r.integers(7))])
            put(runs[nm], name + '.tiles', M, C)
            k += m
    out = []
    xs = np.linspace(x0, x1, 22)
    # Boards below, rafters, the eave board, a ridge against the wall, a verge at each end.
    V = np.concatenate([top(xs, d) - [0, 0, 0.09] for d in np.linspace(0.04, D, 5)])
    p = G.Part(V, G.quads(np.arange(110).reshape(5, 22)), None, 'timber_dark')
    if G.face_normals(p.v, p.f)[:, 2].sum() > 0:
        p.flip()
    p.uv = p.v[p.f][..., :2]
    out.append(p)
    for x in np.arange(x0 + 0.15, x1 - 0.05, 0.34):
        a, b = top(x, 0.05) - [0, 0, 0.19], top(x, D * 0.98) - [0, 0, 0.19]
        out.append(G.tube([a, (a + b) / 2, b], 0.062, 7, mat='timber_dark'))
    e = top(xs, 0.03) - [0, 0, 0.10]
    out.append(G.sweep(e, [(-0.03, -0.09), (0.03, -0.09), (0.03, 0.05), (-0.03, 0.05)], 1.0, up=(0, 0, 1), mat='timber_red'))
    for x in (x0 + 0.02, x1 - 0.02):
        P = top(np.full(6, x), np.linspace(-0.1, D, 6)) + [0, 0, 0.10]
        ridge, caps = TI.ridge_of(P, 0.34, seed + abs(int(x)))
        out.append(ridge)
    cap = G.bare_mesh(TI.small_pieces()['cap'], 'tile.cap')
    P = np.stack([xs, np.full(22, y1 - 0.12), top(xs, D)[:, 2] + 0.06], 1)
    ridge, caps = TI.ridge_of(P, 0.5, seed + 9)
    out.append(ridge)
    for _, M in caps:
        put(cap, name + '.cap', M, C)
    put(G.join(out), name + '.under', col=C)
    return top


def front():
    """The pent roof on its brackets, the name board, two big lanterns."""
    x0, x1 = GX - 5.4, GX + 5.3
    top = shed(x0, x1, YF - 2.6, YF + 0.9, 15.2, 17.1, 'abode.shed', 3)
    beam = [bar((x0 - 0.3, YF - 1.7, 15.15), (x1 + 0.3, YF - 1.7, 15.15), 0.26, 0.34, 'timber_red', 5, bow=0.05)]
    for i, x in enumerate((GX - 4.6, GX - 1.55, GX + 1.55, GX + 4.5)):
        # A beam out of the wall, a strut under it, a carved nose.
        beam.append(bar((x, YF + 0.5, 14.86), (x, YF - 2.05, 14.92), 0.24, 0.30, 'timber_red', 7 + i))
        beam.append(TI.fist(0.30, 0.22, i, 'timber_paint').rot('Z', -90).move(x, YF - 2.0, 14.77))
        if i in (0, 3):
            beam.append(bar((x, YF - 0.02, 13.2), (x, YF - 1.75, 14.75), 0.18, 0.22, 'timber_dark', 11 + i, up=(1, 0, 0)))
            beam.append(bar((x, YF - 0.10, 12.9), (x, YF - 0.10, 14.75), 0.22, 0.16, 'timber_dark', 17 + i, up=(1, 0, 0)))
    put(G.join(beam), 'abode.shedbeams', col=C)
    # 洞府, tipped forward so it reads from the path.
    pl = CA.plaque(3.0, 1.42, '洞府', 4) if False else board()
    put(pl, 'abode.board', T(GX, YF - 0.72, 14.02) @ R('X', 9), C)
    for i, (x, z, s) in enumerate(((GX - 4.75, 14.75, 0.92), (GX + 4.65, 14.8, 0.92))):
        me = PR.silk_lantern(1.35, 0.62, 21 + i, 0.55, 1.0, 0.16)
        put(me, f'abode.silk{i}', T(x, YF - 1.95, z) @ R('Z', 40 * i) @ S(s), C)
        lamp(x, YF - 1.95, z - 1.35, 0.72, 11, 0.45)


def board():
    w, h = 3.1, 1.5
    r = G.Relief(w, h, 0.011)
    X, Y = r.grid()
    fr = 0.24
    edge = np.minimum(w / 2 - np.abs(X), h / 2 - np.abs(Y))
    for s in (-1, 1):
        for i in range(7):
            x = (i - 3) * (w - fr) / 7
            r.curl(x, s * (h / 2 - fr / 2), 0.085, 0 if i % 2 else math.pi, 1.3, 0.028, 0.05, 1 if i % 2 else -1)
        for i in range(3):
            r.curl(s * (w / 2 - fr / 2), (i - 1) * (h - fr) / 3, 0.085, math.pi / 2, 1.3, 0.028, 0.05, 1 if i % 2 else -1)
    H = np.where(edge < fr, 0.06 + r.H, 0)
    for d, wd, he in ((0.022, 0.022, 0.04), (fr - 0.02, 0.02, 0.03)):
        q = np.clip(1 - ((edge - d) / wd) ** 2, 0, 1)
        H = np.where(q > 0, np.maximum(H, 0.06 + he * np.sqrt(q)), H)
    r.H = H
    f = r.part(2600, 'gilt', mask=edge < fr - 0.004)
    back = G.join([G.box((w, h, 0.12), 0.02, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, 0, -0.05), G.box((w - 2 * fr + 0.03, h - 2 * fr + 0.03, 0.05), 0.004, seg=(5, 2, 1), grain=0, mat='lacquer_black').move(0, 0, -0.006)])
    v, t = G.glyph_tris('洞府', 0.98, FONT, spacing=1.22, extrude_=0.03, bevel=0.012, res=3, bold=0.022)
    v[:, 2] += 0.03
    ch = G.Part(v, t, None, 'gold_leaf')
    ch.dye(1.25)
    out = G.join([f, back, ch])
    out.bare((G.fbm(out.v * [1.3, 1.3, 1] + 2, 4, 5) > 0.42) & (np.abs(out.v[:, 1]) > h / 2 - fr))
    return out.rot('X', 90)


# ---------------------------------------------------------------- the room
FL, RAD, DEEP = 6.5, 3.05, 10.4      # its floor, its half width, how far it goes in


def shell():
    """A round chamber hewn into the rock, tool marks and soot on its vault; a plank floor."""
    n, m = 44, 22
    a = np.arange(n + 1) * 2 * math.pi / n
    y = np.linspace(YF + 1.15, DEEP, m + 1)
    A, Y = np.meshgrid(a, y, indexing='ij')
    q = np.stack([np.cos(A) * 1.1, Y * 0.5, np.sin(A) * 1.1], -1)
    tool = 0.03 * np.abs(np.sin(Y * 5.2 + 2.2 * np.sin(A * 2) + A)) * (0.5 + 0.5 * G.noise(q * 2, 3))
    rad = RAD + 0.10 * G.fbm(q, 3, 5) + 0.05 * G.fbm(q * 3.1, 3, 6) - tool + 0.15 * G.smooth(2.0, 5.0, Y)
    v = np.stack([rad * np.cos(A), Y, GZ + rad * np.sin(A)], -1)
    side = G.Part(v.reshape(-1, 3), G.quads(np.arange(v[..., 0].size).reshape(A.shape)), None, 'cliff')
    if np.sum(G.face_normals(side.v, side.f) * (np.array([0, 5, GZ]) - side.v[side.f].mean(1)) * [1, 0, 1]) < 0:
        side.flip()
    k = np.linspace(1, 0, 8)
    e = v[:, -1]
    B = np.stack([np.stack([e[:, 0] * t, e[:, 1] + 0.5 * (1 - t * t) + 0.10 * G.fbm(e * t * 0.9, 3, 8), GZ + (e[:, 2] - GZ) * t], 1) for t in k])
    back = G.Part(B.reshape(-1, 3), G.quads(np.arange(B[..., 0].size).reshape(B.shape[:2])), None, 'cliff')
    if G.face_normals(back.v, back.f)[:, 1].sum() > 0:
        back.flip()
    p = G.join([side, back])
    soot = G.smooth(GZ + 0.8, GZ + 2.9, p.v[:, 2])
    p.dye((1.15 - 0.75 * soot)[:, None] * np.array([1.05, 1.0, 0.92]))
    put(p, 'abode.room')
    fl = []
    r = rng('roomfloor')
    w = 0.0
    x = -1.95
    while x < 1.95:
        w = r.uniform(0.26, 0.38)
        q = G.box((w - 0.012, DEEP - 1.0, 0.07), 0.008, seg=(1, 5, 1), grain=1, mat='timber_dark').move(x + w / 2, (DEEP + 1.6) / 2, FL - 0.035 + r.normal(0, 0.004))
        q.dye(tone(r, 0.16, 0.06, 1.35))
        fl.append(q)
        x += w
    put(G.join(fl), 'abode.roomfloor')


def jar(r, h, w, mat='lacquer_black'):
    k = r.uniform(0.85, 1.1)
    p = G.lathe([(w * 0.30, 0), (w * 0.42, h * 0.12), (w * 0.5 * k, h * 0.45), (w * 0.46, h * 0.68), (w * 0.24, h * 0.84), (w * 0.22, h * 0.92), (w * 0.28, h * 0.98), (w * 0.18, h)], 12, mat)
    return p


def scroll(r, L, d=0.055, mat='old_paper'):
    p = [G.tube([(-L / 2, 0, 0), (0, 0, 0.004), (L / 2, 0, 0)], d, 8, mat=mat)]
    for s in (-1, 1):
        p.append(G.tube([(s * L / 2, 0, 0), (s * (L / 2 + 0.05), 0, 0)], d * 0.45, 6, mat='timber_dark'))
    return G.join(p)


def shelf(w, h, d, seed, rows=5):
    """An open cabinet, unevenly divided, full of jars, books, scrolls and boxes. Back at y = 0, front to -y, foot at z 0."""
    r = rng('shelf', seed)
    out = []
    t = 0.07
    for x in (-w / 2, w / 2):
        out.append(bar((x, -d / 2, 0), (x, -d / 2, h), d, t, 'timber_red', seed + 1, up=(0, 1, 0)))
    zs = np.r_[0.12, np.cumsum(r.uniform(0.8, 1.25, rows))]
    zs = zs / zs[-1] * (h - 0.05)
    zs[0] = 0.12
    out.append(G.box((w, 0.03, h), 0.004, seg=(4, 1, 4), mat='timber_dark').move(0, -0.02, h / 2).dye(0.6))
    for i, z in enumerate(zs):
        out.append(G.box((w + 0.06, d, t), 0.012, seg=(4, 1, 1), grain=0, mat='timber_red').move(0, -d / 2, z))
        if i == len(zs) - 1:
            break
        room = zs[i + 1] - z - 0.12
        xs = np.sort(r.uniform(-w / 2 + 0.6, w / 2 - 0.6, 2 if w > 2 else 1))
        for x in xs:
            out.append(G.box((0.05, d * 0.95, room + 0.05), 0.008, mat='timber_red').move(x, -d / 2, z + 0.06 + room / 2))
        x = -w / 2 + 0.12
        while x < w / 2 - 0.15:
            kind = r.random()
            if np.min(np.abs(xs - x)) < 0.12:
                x += 0.14
                continue
            y = -d * r.uniform(0.55, 0.8)
            if kind < 0.34:  # books lying flat with cloth covers
                bw = r.uniform(0.26, 0.36)
                zz = z + t / 2
                for _ in range(int(r.integers(1, 5))):
                    if zz > z + room * 0.8:
                        break
                    bh = r.uniform(0.04, 0.08)
                    q = G.box((bw, 0.30, bh), 0.006, mat='old_paper').rot('Z', r.normal(0, 5)).move(x + bw / 2, y, zz + bh / 2)
                    q.dye(np.array([[0.35, 0.55, 1.0], [1.1, 1.0, 0.9], [0.6, 0.4, 0.35]][int(r.integers(3))]))
                    out.append(q)
                    zz += bh + 0.004
                x += bw + 0.06
            elif kind < 0.62:  # a jar, a cloth over its mouth
                jw = r.uniform(0.22, 0.42)
                jh = min(room * 0.85, jw * r.uniform(0.9, 1.7))
                q = jar(r, jh, jw, ['lacquer_black', 'carved', 'tile_glaze', 'plaster_white'][int(r.integers(4))]).move(x + jw / 2, y, z + t / 2)
                out.append(q)
                if r.random() < 0.5:
                    out.append(G.lathe([(jw * 0.33, jh * 0.86), (jw * 0.29, jh * 1.0), (0, jh * 1.04)], 10, 'cloth_red').move(x + jw / 2, y, z + t / 2))
                x += jw + 0.06
            elif kind < 0.86:  # scrolls in a heap, ends to the room
                m = int(r.integers(2, 6))
                for k in range(m):
                    q = scroll(r, 0.42, 0.05).rot('Z', 90 + r.normal(0, 4)).move(x + 0.06 + (k % 3) * 0.105 + (k // 3) * 0.05, y, z + t / 2 + 0.055 + (k // 3) * 0.09)
                    q.dye(tone(r, 0.15, 0.05, 1.1))
                    out.append(q)
                x += 0.38
            else:
                x += r.uniform(0.15, 0.4)
    return G.join(out)


def lattice_leaf(w, h, seed, paper=True):
    """A tall folding leaf: frame, ice-crack lattice above, a plain panel below, paper behind with light in it."""
    r = rng('leaf', seed)
    out = []
    f = 0.085
    for x in (-w / 2 + f / 2, w / 2 - f / 2):
        out.append(bar((x, 0, 0), (x, 0, h), 0.07, f, 'timber_red', seed, up=(1, 0, 0)))
    zb = h * 0.30
    for z in (f / 2, zb, zb + 0.18, h - f / 2):
        out.append(bar((-w / 2 + f, 0, z), (w / 2 - f, 0, z), 0.06, f, 'timber_red', seed + 1))
    out.append(G.box((w - 2 * f, 0.025, zb - f), 0.005, seg=(2, 1, 2), grain=0, mat='timber_red').move(0, 0, zb / 2 + f / 4))
    x0, x1, z0, z1 = -w / 2 + f, w / 2 - f, zb + 0.22, h - f
    nx, nz = 5, 9
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        out.append(G.box((0.028, 0.035, z1 - z0), 0.004, mat='timber_red').move(x, 0, (z0 + z1) / 2))
    for i in range(1, nz):
        z = z0 + (z1 - z0) * i / nz
        out.append(G.box((x1 - x0, 0.03, 0.028), 0.004, mat='timber_red').move(0, 0, z))
    if paper:
        p = G.box((x1 - x0, 0.006, z1 - z0), 0.001, seg=(5, 1, 7), mat='paper_lit').move(0, 0.03, (z0 + z1) / 2)
        q = np.hypot((p.v[:, 0]) / w, (p.v[:, 2] - z0 - (z1 - z0) * 0.35) / h)
        p.m[:, 2] = np.clip(0.36 + 0.75 * q + 0.12 * G.fbm(p.v * 3 + seed, 3, seed), 0, 1)
        p.dye((1.05, 0.88, 0.62))
        out.append(p)
    return G.join(out)


def screen(seed=1):
    """A four-leaf standing screen with ink mountains on old silk, lit from behind by the bed's lamp."""
    out = []
    w, h = 0.95, 2.35
    x, y = 0.0, 0.0
    for k in range(4):
        turn = 24 * (-1) ** k
        fr = [bar((s * (w / 2 - 0.03), 0, 0), (s * (w / 2 - 0.03), 0, h), 0.05, 0.06, 'timber_dark', k, up=(1, 0, 0)) for s in (-1, 1)] + \
             [bar((-w / 2, 0, z), (w / 2, 0, z), 0.05, 0.07, 'timber_dark', k + 5) for z in (0.12, 0.5, h - 0.04)]
        p = G.box((w - 0.1, 0.008, h - 0.6), 0.001, seg=(9, 1, 16), mat='paper_lit').move(0, 0, (h + 0.46) / 2)
        X = p.v[:, 0] + k * w
        # Two ranges of hills in ink: the growth mask of paper is how much light is missing.
        z = p.v[:, 2]
        far = 1.35 + 0.35 * np.sin(X * 1.9 + 1) + 0.18 * np.sin(X * 4.7)
        near = 0.95 + 0.30 * np.sin(X * 1.5 + 3) + 0.15 * np.sin(X * 5.3 + 1)
        ink = np.where(z < near, 0.93, np.where(z < far, 0.74, 0.50 + 0.10 * np.sin(X)))
        p.m[:, 2] = np.clip(ink + 0.05 * G.fbm(p.v * 4 + k, 3, k), 0, 1)
        p.dye((0.95, 0.80, 0.58))
        leaf = G.join(fr + [p]).move(w / 2, 0, 0).rot('Z', turn).move(x, y, 0)
        out.append(leaf)
        x += w * math.cos(math.radians(turn))
        y += w * math.sin(math.radians(turn))
    return G.join(out)


def bed():
    """A low sleeping place: a plank couch, a folded blue quilt, a porcelain pillow, a curtain tied back."""
    out = [G.box((1.35, 2.9, 0.10), 0.02, seg=(2, 4, 1), grain=1, mat='timber_red').move(0, 0, 0.44), G.box((1.25, 2.8, 0.10), 0.04, seg=(3, 6, 1), mat='cloth_white').move(0, 0, 0.54)]
    for sx in (-1, 1):
        out.append(G.box((0.08, 2.9, 0.36), 0.015, seg=(1, 3, 1), grain=1, mat='timber_red').move(sx * 0.62, 0, 0.22))
    q = G.box((1.15, 0.72, 0.34), 0.10, seg=(6, 5, 3), mat='cloth_blue').move(0.02, 0.95, 0.76)
    q.v += 0.03 * G.fbm(q.v * 3, 3, 4)[:, None]
    out.append(q.dye((1.4, 1.3, 1.2)))
    out.append(G.box((0.62, 0.26, 0.16), 0.05, seg=(4, 2, 2), mat='plaster_white').move(0, -1.15, 0.67))
    return G.join(out)


def room():
    shell()
    r = rng('room')
    # Shelves along the left wall, where the first look from the path falls; a second one deeper in.
    put(shelf(3.4, 3.5, 0.5, 1), 'abode.shelf', T(-2.62, 4.5, FL + 0.12) @ R('Z', 90))
    put(shelf(2.0, 2.9, 0.45, 2, 4), 'abode.shelf2', T(-2.05, 8.1, FL) @ R('Z', 58))
    # The lattice doors, folded back, no two alike.
    for i, (x, y, turn) in enumerate(((-2.62, 1.55, 78), (-2.2, 1.9, 108), (2.55, 1.6, -74), (2.05, 2.2, -112))):
        put(lattice_leaf(1.0, 3.75, 5 + i), f'abode.leaf{i}', T(x, y, FL) @ R('Z', turn))
    put(bar((-2.75, 1.5, FL + 3.85), (2.75, 1.5, FL + 3.85), 0.16, 0.2, 'timber_red', 3), 'abode.lintel')
    put(screen(), 'abode.screen', T(-1.25, 8.3, FL) @ R('Z', -4))
    put(bed(), 'abode.bed', T(1.55, 5.9, FL) @ R('Z', 1))
    # The low desk: a lamp, an open book, brush and ink; a cushion before it.
    d = [G.box((1.9, 0.75, 0.08), 0.02, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, 0, 0.56)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            d.append(bar((sx * 0.8, sy * 0.28, 0), (sx * 0.83, sy * 0.28, 0.54), 0.08, 0.08, 'timber_dark', sx + 2 * sy, up=(0, 1, 0)))
    b = G.box((0.6, 0.38, 0.035), 0.008, seg=(6, 1, 1), mat='old_paper').move(-0.15, -0.05, 0.63)
    b.v[:, 2] += 0.03 * np.abs(np.sin((b.v[:, 0] + 0.15) * 5.2))
    d.append(b.dye((1.3, 1.25, 1.15)))
    d.append(scroll(r, 0.45).rot('Z', 24).move(0.5, 0.18, 0.66))
    d.append(G.box((0.24, 0.16, 0.05), 0.01, mat='carved').move(0.36, -0.16, 0.63).dye(0.4))
    for k in range(4):
        d.append(G.tube([(0.66 + k * 0.02, 0.1, 0.64), (0.66 + (k - 1.5) * 0.06, 0.1 + 0.02 * k, 0.95)], 0.011, 5, mat='bamboo'))
    d.append(jar(r, 0.2, 0.2, 'plaster_white').move(0.69, 0.1, 0.60))
    d.append(G.lathe([(0.14, 0.60), (0.10, 0.63), (0.025, 0.66), (0.03, 0.89), (0.13, 0.94), (0.14, 0.97), (0.0, 0.94)], 12, 'bronze').move(-0.7, 0.12, 0))
    d.append(G.lathe([(0.0, 0.95), (0.02, 0.97), (0.016, 1.03), (0.0, 1.11)], 6, 'ember').move(-0.7, 0.12, 0))
    put(G.join(d), 'abode.desk', T(-0.35, 4.6, FL) @ R('Z', 14))
    cu = G.lathe([(0.38, 0.0), (0.43, 0.06), (0.41, 0.13), (0.28, 0.16), (0.0, 0.15)], 20, 'cloth_red')
    put(cu, 'abode.cushion', T(-0.1, 3.75, FL))
    put(PR.silk_lantern(0.95, 0.5, 31, 1.0, 1.0, 0.1), 'abode.roomlantern', T(0.25, 3.3, GZ + 2.75) @ S(0.95))
    s = [G.lathe([(0.32, 0.0), (0.36, 0.08), (0.32, 0.14), (0.36, 0.42), (0.39, 0.56), (0.32, 0.60), (0.28, 0.5), (0.0, 0.46)], 16, 'tile_grey'), G.lathe([(0.27, 0.50), (0.0, 0.53)], 12, 'ember')]
    s.append(G.lathe([(0.16, 0.60), (0.23, 0.68), (0.22, 0.80), (0.12, 0.88), (0.05, 0.90), (0.03, 0.95), (0.0, 0.96)], 14, 'iron'))
    put(G.join(s), 'abode.stove', T(1.3, 3.3, FL))
    pic = [G.box((1.1, 0.02, 2.2), 0.004, seg=(5, 1, 9), mat='old_paper'), scroll(r, 1.2, 0.05, 'timber_dark').move(0, 0, -1.12), scroll(r, 1.2, 0.03, 'timber_dark').move(0, 0, 1.11)]
    z = pic[0].v[:, 2]
    ink = 1.25 - 0.85 * ((z < -0.2 + 0.4 * np.sin(pic[0].v[:, 0] * 4)) & (z > -0.9)).astype(float)
    pic[0].dye(ink[:, None] * np.array([1.0, 0.97, 0.9]))
    put(G.join(pic), 'abode.picture', T(0.95, DEEP - 0.1, FL + 2.9))
    # The light: one warm heart, one low behind the screen, one just outside that lets the ring's carving show.
    lamp(0.15, 3.3, GZ + 1.1, 1.55, 8.5, 0.45)
    lamp(-0.5, 8.9, FL + 1.3, 1.0, 7, 0.35)
    lamp(-0.2, YF - 1.9, FL + 2.2, 0.42, 8, 0.6)


def creepers():
    """Old ivy that has come down from the cliff over the wall's top and both its sides."""
    r = rng('ivy')
    for i, (x, z, l) in enumerate(((-5.7, 15.9, 4.6), (-6.3, 13.2, 3.4), (5.6, 16.2, 5.4), (6.2, 14.4, 3.8), (4.9, 11.2, 2.2), (-5.9, 9.4, 2.4))):
        put(Q.creeper(20 + i, l), f'abode.ivy{i}', T(x, YF - 0.06, z) @ R('Z', 180))


# ---------------------------------------------------------------- 洞天福地
LX, LY, LZ = -27.0, 21.9, 29.8      # the flat place in the rock; it looks to the middle of the hollow
PROUD = 0.70                        # the dressed face stands before it, deep enough for the cut


def letters():
    """Four characters, each nearly four metres, cut half a metre into the dressed face of the cliff and painted red."""
    w, h, px = 7.0, 20.0, 0.032
    size = 3.75
    rel = G.Relief(w, h, px)
    X, Y = rel.grid()
    n = G.fbm(np.stack([X * 0.35, Y * 0.35, X * 0], -1), 4, 3)
    m2 = G.fbm(np.stack([X * 1.3, Y * 0.9, X * 0 + 4], -1), 4, 8)
    # Old joints of the rock run through the dressed face; its rim breaks away into the cliff.
    crack = np.zeros_like(X)
    for k, (a, b) in enumerate(((-3.1, 0.10), (2.3, -0.07), (8.2, 0.05))):
        d = np.abs(Y - a - b * X * 6 + 0.35 * G.fbm(np.stack([X * 0.9, X * 0, X * 0 + k], -1), 3, k + 30))
        crack -= 0.09 * np.exp(-(d / 0.05) ** 2) + 0.05 * G.smooth(0.0, 0.35, d) * 0
    edge = np.minimum(w / 2 - np.abs(X), h / 2 - np.abs(Y))
    rim = edge - 0.75 - 0.75 * G.fbm(np.stack([X * 0.7, Y * 0.45, X * 0 + 9], -1), 4, 12)
    fall = np.clip(-rim, 0, 2)
    face = 0.10 * n + 0.035 * m2 + crack + 0.16 * G.smooth(0.45, 0.0, np.abs(rim)) * (0.5 + m2)
    H = face - 1.5 * fall ** 1.2
    cutd = np.zeros_like(H)
    for i, ch in enumerate('洞天福地'):
        m, gx, gy = G.glyph_mask(ch, size, px, FONT, spacing=1.05)
        d = G.distance_in(m, px, 0.16)
        cy = (1.5 - i) * 4.42 + 0.1
        j0 = int(round((cy + h / 2) / px)) - m.shape[0] // 2
        i0 = (rel.nx - m.shape[1]) // 2
        cutd[j0:j0 + m.shape[0], i0:i0 + m.shape[1]] = np.maximum(cutd[j0:j0 + m.shape[0], i0:i0 + m.shape[1]], np.where(m, 0.50 * np.clip(0.30 + d / 0.13, 0, 1), 0))
    # Strokes grown a little: the cut is wide enough to hold shade.
    cutd = G.blur(np.maximum.reduce([cutd] + [np.roll(cutd, s, ax) for s in (-1, 1, -2, 2) for ax in (0, 1)]), 0.8)
    rel.H = H - cutd * (1 + 0.15 * m2)
    p = rel.part(27000, 'cliff')
    # Paint: down in the cut, thin where the water runs.
    j = np.clip(((p.v[:, 1] + h / 2) / px).round().astype(int), 0, rel.ny - 1)
    i = np.clip(((p.v[:, 0] + w / 2) / px).round().astype(int), 0, rel.nx - 1)
    red = cutd[j, i] > 0.07
    on = red[p.f[:, :3]].sum(1) >= 2
    p.mat[on] = G.mid('carved_red')
    lost = G.fbm(np.stack([p.v[:, 0] * 1.1, p.v[:, 1] * 0.5, p.v[:, 0] * 0], 1) + 3, 4, 15)
    p.bare((lost > 0.30) & red)
    p.dye(np.where(red[:, None], np.array([2.0, 1.5, 1.4]), np.clip(1.12 + 0.35 * n[j, i], 0.6, 1.5)[:, None] * np.array([1.0, 0.99, 0.96])))
    p.m[:, 3] = np.clip(0.3 + 0.8 * G.fbm(np.stack([p.v[:, 0] * 1.4, p.v[:, 1] * 0.12, p.v[:, 0] * 0], 1), 3, 22), 0, 1)
    p.m[:, 0] = np.where(red, np.maximum(p.m[:, 0], 0.7), p.m[:, 0])
    p.grow(np.where(red, 0, 0.35 * np.clip(n[j, i] + 0.3, 0, 1)))
    # Where the paint has run down the face.
    r = rng('drips')
    out = [p]
    f0 = rel.H
    for i in range(4):
        cy = (1.5 - i) * 4.42 + 0.1
        for _ in range(11):
            x = r.uniform(-1.6, 1.6)
            c = int(round((x + w / 2) / px))
            col = cutd[:, c]
            j0 = int(round((cy - size * 0.5 + h / 2) / px))
            hit = np.flatnonzero(col[j0:j0 + int(size / px)] > 0.2)
            if not len(hit):
                continue
            jj = j0 + hit[0] - 1
            L = r.uniform(0.35, 1.5) * (1.0 if i < 3 else 1.3)
            k = 9
            t = np.linspace(0, 1, k)
            yy = rel.Y[jj] - t * L
            ww = r.uniform(0.025, 0.075) * (1 - 0.75 * t) * (1 + 0.3 * np.sin(t * 9 + x))
            jd = np.clip(((yy + h / 2) / px).astype(int), 0, rel.ny - 1)
            if (cutd[jd[1:], c] > 0.05).any():
                continue
            zz = f0[jd, c] + 0.022
            v = np.concatenate([np.stack([x + s * ww, yy, zz], 1) for s in (-1, 1)])
            q = G.Part(v, G.quads(np.arange(2 * k).reshape(2, k)), None, 'carved_red')
            if G.face_normals(q.v, q.f)[:, 2].sum() < 0:
                q.flip()
            q.n = np.tile([0, 0, 1.0], (len(v), 1))
            q.dye(1.0 + 0.3 * r.normal())
            out.append(q)
    p = G.join(out).rot('X', 90)
    common.put(p, 'abode.letters', T(LX, LY, LZ) @ R('Z', 24.3) @ T(0, -PROUD, 0), C)


def cresset():
    """An iron basket of embers on a bracket under the letters, and the ladder pegs that lead up to it."""
    B = T(LX, LY, 0) @ R('Z', 24.3)
    z = 18.4
    out = [bar((0.0, 0.9, z - 0.9), (0.0, -1.55, z - 0.25), 0.09, 0.11, 'iron', 1), bar((0.0, 0.9, z - 2.1), (0.0, -1.2, z - 0.40), 0.07, 0.08, 'iron', 2)]
    for k in range(9):
        a = k * 2 * math.pi / 9
        c, s_ = math.cos(a), math.sin(a)
        out.append(G.tube([(0.16 * c, -1.6 + 0.16 * s_, z - 0.22), (0.36 * c, -1.6 + 0.36 * s_, z + 0.05), (0.42 * c, -1.6 + 0.42 * s_, z + 0.42)], 0.018, 5, mat='iron'))
    for r_, h in ((0.37, 0.08), (0.42, 0.40)):
        out.append(G.lathe([(r_ - 0.02, h - 0.025), (r_ + 0.02, h - 0.025), (r_ + 0.02, h + 0.025), (r_ - 0.02, h + 0.025)], 18, 'iron').move(0, -1.6, z))
    out.append(boulder(501, 0.62, 0.7, 7, mat='ember').move(0, -1.6, z + 0.18))
    out.append(boulder(502, 0.40, 0.8, 6, mat='ember').move(0.1, -1.55, z + 0.38))
    for k in range(14):
        out.append(G.tube([(-1.9 + 0.13 * k + (0.15 if k % 2 else -0.15), 0.9, 1.6 + 1.2 * k), (-1.9 + 0.13 * k + (0.15 if k % 2 else -0.15), -0.45, 1.65 + 1.2 * k)], 0.045, 6, mat='timber_dark'))
    common.put(G.join(out), 'abode.cresset', B, C)
    q = B @ np.array([0, -1.9, z + 0.9, 1.0])
    common.lamp(q[0], q[1], q[2], 0.60, 15, 0.4, 0.16, color=(165, 60, 16))


def scaffold():
    """Bamboo lashed against the cliff: every few years somebody climbs up and paints the letters again. A red pot and a
    brush still stand on the top planks."""
    r = rng('scaffold')
    B = T(LX, LY, 0) @ R('Z', 24.3)
    xs = [-5.4, -3.0, -0.6]
    front_, back = -2.55, -1.15
    zs = [0.35, 3.7, 7.1, 10.5, 13.9, 17.2]
    base = {(x, y): float(ground(*(B @ np.array([x, y, 0, 1.0]))[:2])) for x in xs for y in (front_, back)}
    lean = lambda z: 0.030 * z          # it rests against the rock
    out, tie = [], []
    j = lambda k: r.normal(0, k)
    for x in xs:
        for y in (front_, back):
            top = zs[-1] + r.uniform(0.9, 2.2)
            cut = r.uniform(7, 10)
            for a, b in ((base[x, y] - 0.2, cut + 0.9), (cut, top)):
                out.append(log((x + j(0.05), y + lean(a), a), (x + j(0.07), y + lean(b) + j(0.04), b), 0.058, 0.046, 6, 'bamboo', int(r.integers(900)), 0.006, 4))
    for i, z in enumerate(zs[1:]):
        for y in (front_, back):
            out.append(log((xs[0] - 0.55 + j(0.1), y - 0.06 + lean(z), z + j(0.06)), (xs[-1] + 0.6 + j(0.1), y - 0.06 + lean(z), z + j(0.06)), 0.050, 0.042, 6, 'bamboo', i * 7 + int(y * -3), 0.008, 4))
        for x in xs:
            out.append(log((x + 0.07, front_ - 0.35 + lean(z), z + 0.10), (x + 0.07, back + 0.75 + lean(z), z + 0.10 + j(0.03)), 0.045, 0.040, 6, 'bamboo', i + 40, 0.004, 3))
            tie.append(G.lathe([(0.075, -0.05), (0.085, 0.0), (0.075, 0.05)], 7, 'rope').move(x, front_ + lean(z), z))
    # Long braces across the bays, and the rail of the top walk.
    for a, b, z0, z1 in ((0, 1, 0.5, 7.0), (2, 1, 3.8, 10.4), (0, 1, 7.2, 13.8), (2, 1, 10.6, 17.1)):
        out.append(log((xs[a], front_ - 0.12 + lean(z0), z0), (xs[b], front_ - 0.12 + lean(z1), z1), 0.046, 0.038, 6, 'bamboo', a * 9 + int(z0), 0.006, 4))
    z = zs[-1]
    out.append(log((xs[0] - 0.4, front_ - 0.08 + lean(z), z + 1.0), (xs[-1] + 0.5, front_ - 0.08 + lean(z), z + 1.05), 0.042, 0.036, 6, 'bamboo', 77, 0.01, 4))
    # Planks: the whole top, half of a lower tier.
    for z, x0, x1 in ((zs[-1], xs[0] - 0.4, xs[-1] + 0.5), (zs[3], xs[0] - 0.3, xs[1] + 0.3)):
        for k in range(4):
            y = front_ + 0.22 + 0.34 * k + lean(z)
            out.append(bar((x0 + j(0.15), y, z + 0.17), (x1 + j(0.2), y + j(0.03), z + 0.17), 0.27, 0.045, 'timber_dark', k + int(z), bow=0.02).dye(tone(r, 0.15, 0.05, 1.3)))
    # Ladders from tier to tier, to and fro.
    for i in range(5):
        a, b = zs[i] if i else base[xs[1], front_], zs[i + 1]
        s_ = -1 if i % 2 else 1
        x = xs[1] + (1.2 if i % 2 else -1.2)
        P0, P1 = np.array([x - s_ * 0.65, front_ + 0.55 + lean(a), a + 0.1]), np.array([x + s_ * 0.65, front_ + 0.55 + lean(b), b + 0.75])
        for d in (-0.2, 0.2):
            out.append(log(P0 + [0, d, 0], P1 + [0, d, 0], 0.030, 0.026, 5, 'bamboo', i + 200, 0.002, 2))
        for t in np.linspace(0.06, 0.94, 9):
            q = P0 + (P1 - P0) * t
            out.append(G.tube([q + [0, -0.21, 0], q + [0, 0.21, 0]], 0.018, 5, caps=False, mat='bamboo'))
    z = zs[-1] + 0.2
    pot = G.lathe([(0.12, 0), (0.17, 0.04), (0.18, 0.24), (0.15, 0.25), (0.14, 0.17), (0.0, 0.17)], 12, 'timber_dark').move(xs[1] + 0.5, front_ + 0.5 + lean(z), z)
    paint = G.lathe([(0.145, 0.20), (0.0, 0.205)], 12, 'carved_red').move(xs[1] + 0.5, front_ + 0.5 + lean(z), z)
    out += [pot, paint, G.tube([(xs[1] + 0.5, front_ + 0.45 + lean(z), z + 0.12), (xs[1] + 0.72, front_ + 0.30 + lean(z), z + 0.95)], 0.02, 5, mat='bamboo')]
    p = G.join(out + tie)
    common.put(p, 'abode.scaffold', B, C)


def build():
    cresset()
    scaffold()
    wall()
    ring()
    front()
    room()
    creepers()
    letters()
