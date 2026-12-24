"""The two stairs that join the abode to its neighbours: up from the formation, on to the summit. Steps of single slabs
on masonry with tall arches, an iron chain on stone posts, a lantern every few steps."""
import math

import numpy as np

from common import *  # noqa: F401,F403
from common import ground, G, K, O, PR, Q, R, S, T, Stones, boulder, lamp, put, rng, solid, tone

C = 'ways'
WIDE = 3.3
STOPS = {'formation': ((65, 220, -1195), -51.7), 'summit': ((0, 320, -1500), 48.3)}


def of_stop(name, x, y, z=0.0):
    """A point of a neighbour's plan, in the abode's."""
    at, yaw = STOPS[name]
    w = T(at[0], -at[2], at[1]) @ R('Z', yaw) @ np.array([x, y, z, 1.0])
    return (np.linalg.inv(O) @ w)[:3]


IN = [of_stop('formation', 0, 62, -0.4), np.array([6.0, -99.5, -20.6]), np.array([-0.5, -75.5, -10.4]), np.array([-8.0, -51.0, -0.05])]
OUT_ = [np.array([-52.0, 0.0, -0.05]), np.array([-78.0, 5.0, 12.0]), np.array([-104.0, -2.0, 24.4]), np.array([-131.0, 6.0, 36.6]), np.array([-158.0, 0.0, 48.4]), np.array([-184.0, 6.5, 59.8]), of_stop('summit', 0, -38.5, -0.05)]
LAND = 3.4


def fit(P):
    """Moves the landings sideways so that no rock lies on the steps and the crest is never far below them."""
    P = [np.asarray(p, float) for p in P]
    side = np.arange(-10, 10.1, 1.25)
    u = P[-1][:2] - P[0][:2]
    u /= np.linalg.norm(u)
    nn = np.array([-u[1], u[0]])
    base = [P[0]] + [np.array([*(P[0][:2] + u * np.dot(p[:2] - P[0][:2], u)), p[2]]) for p in P[1:-1]] + [P[-1]]
    where = lambda i, k: base[i] + (np.array([*(nn * side[k]), 0]) if 0 < i < len(P) - 1 else 0)

    def cost(a, b):
        t = np.linspace(0.02, 0.98, 40)[:, None]
        c = a + (b - a) * t
        d = (b - a)[:2] / np.linalg.norm((b - a)[:2])
        q = np.concatenate([c + np.array([-d[1], d[0], 0]) * w for w in (-2.3, 0, 2.3)])
        h = ground(q[:, 0], q[:, 1], 'top')
        over = np.maximum(0, h - (q[:, 2] - 0.7))
        return 6 * over.sum() + 0.05 * np.clip(q[:, 2] - h, 0, 30).sum() + 40 * abs(np.dot(d, nn)) ** 2, over.max()
    n = len(P)
    best = [{0: (0.0, None)}]
    for i in range(1, n):
        ks = range(len(side)) if i < n - 1 else [0]
        now = {}
        for k in ks:
            opts = [(c0 + cost(where(i - 1, j), where(i, k))[0], j) for j, (c0, _) in best[-1].items()]
            now[k] = min(opts)
        best.append(now)
    k, out = 0, []
    for i in range(n - 1, -1, -1):
        out.append(where(i, k))
        k = best[i][k][1] if i else None
    out = out[::-1]
    print('way over rock: worst intrusion per flight', [round(float(cost(a, b)[1]), 2) for a, b in zip(out[:-1], out[1:])], 'sideways', [round(float(np.dot(p[:2] - P[0][:2], nn)), 1) for p in out])
    return out


_fitted = {}


def brow(P):
    """Where the last flight comes out: the level ground at its head reaches out some way before the rock falls off."""
    end, d = P[-1], P[-2] - P[-1]
    d = np.array([*(d[:2] / np.linalg.norm(d[:2])), 0])
    n = np.array([-d[1], d[0], 0])
    reach = 0.0
    for t in np.arange(0, 18, 0.4):
        q = np.array([end + d * t + n * w for w in (-1.9, 0, 1.9)])
        if ground(q[:, 0], q[:, 1], 'top').max() > end[2] - 1.0:
            reach = t
    print('level for', round(float(reach), 1), 'm at the head')
    return end + d * (reach + 0.8)


def line(name):
    if name not in _fitted:
        P = [np.asarray(p, float) for p in (IN if name == 'in' else OUT_)]
        head = brow(P)
        _fitted[name] = fit(P[:-1] + [head]) + [P[-1]]
    return _fitted[name]


def landing(i):
    """Middle of a landing of the way to the summit, and how it is turned."""
    fl, lands = flights(line('out'))
    c, a, b = lands[i - 1]
    d = (b - a)[:2]
    return c, math.degrees(math.atan2(d[1], d[0])) - 90


def flights(P):
    """[(foot, head)] of every flight and the landings between them, along a line of points."""
    out, lands = [], []
    for i, (a, b) in enumerate(zip(P[:-1], P[1:])):
        d = (b - a)[:2]
        L = np.linalg.norm(d)
        d = d / L
        a2, b2 = a.copy(), b.copy()
        if i > 0:
            a2[:2] += d * LAND / 2
        if i < len(P) - 2:
            b2[:2] -= d * LAND / 2
        out.append((a2, b2))
    for i in range(1, len(P) - 1):
        lands.append((P[i], out[i - 1][1], out[i][0]))
    return out, lands


def way(P, name, foot, steps, kerb, face, lit_from, lanterns=8.0):
    r = rng(name)
    fl, lands = flights(P)
    posts = {-1: [], 1: []}
    for a, b in fl:
        d = b - a
        L = np.linalg.norm(d[:2])
        ang = math.degrees(math.atan2(d[1], d[0])) - 90
        if d[2] < 0.4:     # level ground at the head of a stair: slabs, as wide as the steps
            F = T(*a) @ R('Z', ang)
            m = max(1, int(round(L / 0.95)))
            for i in range(m):
                steps.put(F @ T(r.normal(0, 0.05), (i + 0.5) * L / m, -0.10 + r.normal(0, 0.01)) @ R('Z', r.normal(0, 0.8)) @ R('X', r.normal(0, 0.5)), (WIDE + 0.2, L / m + 0.02, 0.26), r, C, tone(r, 0.12, 0.04, 0.98))
            continue
        n = max(1, int(round(d[2] / 0.168)))
        go, rise = L / n, d[2] / n
        F = T(*a) @ R('Z', ang)
        for i in range(n):
            steps.put(F @ T(r.normal(0, 0.03), (i + 0.5) * go, (i + 1) * rise - 0.12 + r.normal(0, 0.007)) @ R('Z', r.normal(0, 0.7)) @ R('X', r.normal(0, 0.6)) @ R('Y', r.normal(0, 0.45)), (WIDE * r.uniform(0.98, 1.03), go + 0.09, 0.24), r, C, tone(r, 0.12, 0.04, 1.02))
        slope = math.degrees(math.atan2(d[2], L))
        run = math.hypot(L, d[2])
        m = int(round(run / 1.25))
        for s in (-1, 1):
            for i in range(m):
                t = (i + 0.5) / m
                q = F @ T(s * (WIDE / 2 + 0.16), t * L, t * d[2] + 0.10 + r.normal(0, 0.012)) @ R('X', slope + r.normal(0, 0.5)) @ R('Z', 90 + r.normal(0, 0.8))
                kerb.put(q, (run / m - 0.014, 0.44, 0.46), r, C, tone(r, 0.12, 0.05, 0.96))
            k = max(1, int(round(L / 3.4)))
            for i in range(k + 1):
                t = i / k
                p = (F @ np.array([s * (WIDE / 2 + 0.16), t * L, t * d[2] + 0.26, 1.0]))[:3]
                if not posts[s] or np.linalg.norm(posts[s][-1] - p) > 1.4:
                    posts[s].append(p)
    for c, a, b in lands:
        d = (b - a)[:2]
        ang = math.degrees(math.atan2(d[1], d[0])) - 90
        for i in range(4):
            steps.put(T(*c) @ R('Z', ang) @ T(0, (i - 1.5) * LAND / 3.8, -0.12 + r.normal(0, 0.006)), (WIDE + 0.5, LAND / 3.8 + 0.02, 0.24), r, C, tone(r, 0.1, 0.04, 1.0))
    pm = [G.to_mesh(p, f'abode.waypost{k}') for k, p in enumerate(_posts())] if not G.bpy.data.meshes.get('abode.waypost0') else [G.bpy.data.meshes[f'abode.waypost{k}'] for k in range(3)]
    ch = G.bpy.data.meshes.get('abode.chain') or Q.chain(5, 3.4, 0.34, 0.16).mesh('abode.chain')
    for s in (-1, 1):
        for i, p in enumerate(posts[s]):
            put(pm[int(r.integers(3))], 'abode.waypost', T(*p) @ R('Z', r.uniform(-3, 3) + 90 * int(r.integers(4))) @ R('X', r.normal(0, 1.1)), C, tint=tuple(tone(r, 0.1, 0.04)))
            if i:
                a, b = posts[s][i - 1] + [0, 0, 0.74], p + [0, 0, 0.74]
                M = K.along((a + b) / 2, b)
                put(ch, 'abode.chain', M @ S(np.linalg.norm(b - a) / 3.4, 1, 1), C, flags=None)
    # Lanterns, first on one side, then on the other.
    line = np.concatenate([[a, b] for a, b in fl])
    D = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    me = G.bpy.data.meshes.get('abode.lantern3') or G.to_mesh(G.thin(PR.stone_lantern(12, 3.0), 1700), 'abode.lantern3')
    core = G.bpy.data.meshes.get('abode.core3') or G.to_mesh(PR.lantern_core(1.0, 3.0, 13), 'abode.core3')
    s, t, k = 1, lit_from, 0
    while t < D[-1] - 1:
        c = np.array([np.interp(t, D, line[:, i]) for i in range(3)])
        e = np.array([np.interp(t + 0.4, D, line[:, i]) for i in range(3)]) - c
        nn = np.array([e[1], -e[0], 0.0]) / max(np.linalg.norm(e[:2]), 1e-9)
        q = c + nn * s * (WIDE / 2 + 0.62)
        h = 1.95
        put(me, 'abode.lantern3', T(q[0], q[1], c[2] - 0.05) @ R('Z', math.degrees(math.atan2(e[1], e[0]))) @ S(h / 3.0), C, tint=tuple(tone(r, 0.1, 0.04)))
        put(core, 'abode.core3', T(q[0], q[1], c[2] - 0.05) @ R('Z', math.degrees(math.atan2(e[1], e[0]))) @ S(h / 3.0), C)
        corbel = G.bpy.data.meshes.get('abode.corbel') or G.to_mesh(G.stone((0.95, 0.95, 0.9), 88, 0.4, 0.03, 0.12, mat='step', taper=-0.35), 'abode.corbel')
        put(corbel, 'abode.corbel', T(q[0], q[1], c[2] - 0.50) @ R('Z', math.degrees(math.atan2(e[1], e[0]))), C)
        lamp(q[0], q[1], c[2] + 0.69 * h, 0.40, 8.5, 0.22)
        t += lanterns * r.uniform(0.92, 1.08)
        s = -s
        k += 1
    carry(P, name, foot)


def _posts():
    out = []
    for k in range(3):
        p = G.join([G.stone((0.26, 0.26, 0.95), 140 + k, 0.4, 0.012, 0.05, mat='carved').move(0, 0, 0.36), G.lathe([(0.10, 0.80), (0.15, 0.85), (0.15, 0.94), (0.10, 0.98), (0.13, 1.06), (0.10, 1.15), (0.0, 1.20)], 12, 'carved')])
        p.grow(0.25 + 0.6 * G.fbm(p.v * 2.1 + k * 3, 3, k))
        out.append(p)
    return out


def carry(P, name, foot):
    """The masonry under a stair: a wall as wide as the way, opened by tall arches, its piers going down into the cloud."""
    fl, _ = flights([np.asarray(p, float) for p in P])
    P = np.concatenate([[a, b] for a, b in fl])      # with its landings, level
    D = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]
    at = lambda t: np.array([np.interp(t, D, P[:, i]) for i in range(3)])
    total = D[-1]
    n = max(1, int(round(total / 13.2)))
    bay = total / n
    half = WIDE / 2 + 0.30
    clear = []
    for b in range(n):
        t0 = b * bay
        pier = 3.3
        rad = (bay - pier) / 2
        xs = np.unique(np.concatenate([np.linspace(0, pier / 2, 3), pier / 2 + rad - rad * np.cos(np.linspace(0, math.pi, 17)), np.linspace(bay - pier / 2, bay, 3)]))
        top = np.array([at(t0 + x)[2] for x in xs]) - 0.03
        # The arch springs lower on the downhill side and rises with the stair.
        # Down into the rock where there is some, else into the cloud.
        zlow = []
        for x in xs:
            c = at(t0 + x)
            h = min(ground(c[0] + a, c[1] + b_, 'top') for a in (-1.8, 0, 1.8) for b_ in (-1.8, 0, 1.8))
            zlow.append(max(foot(t0 + x), min(h, c[2] - 1.2) - 1.5) if h > -400 else foot(t0 + x))
        zlow = np.minimum(np.array(zlow), top - 1.0)
        inside = (xs > pier / 2 - 1e-6) & (xs < bay - pier / 2 + 1e-6)
        u = np.clip((xs - pier / 2 - rad) / rad, -1, 1)
        crown = top.min() - 1.35
        crown = min(crown, 1e9)
        arch = crown - rad * 1.18 * (1 - np.sqrt(np.maximum(0, 1 - u * u)))
        solid_ = zlow[len(xs) // 2] > crown - rad * 0.8
        arch = np.minimum(np.maximum(arch, zlow), top - 0.9)
        rows = 13
        v, ids, k = [], {}, 0
        parts = []
        for s in (-1, 1):
            G_ = []
            for i, x in enumerate(xs):
                c = at(t0 + x)
                e = at(min(total, t0 + x + 0.2)) - at(max(0, t0 + x - 0.2))
                e = e[:2] / np.linalg.norm(e[:2])
                nn = np.array([e[1], -e[0]]) * s
                lo = zlow[i] if not (inside[i] and pier / 2 + 0.02 < x < bay - pier / 2 - 0.02) else arch[i]
                q = np.linspace(0, 1, rows) ** 1.5
                z = top[i] + (lo - top[i]) * q
                w = half + 0.034 * (top[i] - z) + 0.20 * (np.abs(z - top[i] + 0.35) < 0.2) * 0
                G_.append(np.stack([c[0] + nn[0] * w, c[1] + nn[1] * w, z], 1))
            A = np.array(G_)
            p = G.Part(A.reshape(-1, 3), G.quads(np.arange(A.shape[0] * rows).reshape(A.shape[0], rows)), None, 'ashlar')
            mid = p.v[p.f].mean(1)
            c = at(t0 + bay / 2)
            if np.sum(G.face_normals(p.v, p.f)[:, :2] * (mid - c)[:, :2]) < 0:
                p.flip()
            parts.append((A, p))
        out = [p for _, p in parts]
        for s_, (A_, _) in zip((-1, 1), parts):
            o = A_[len(xs) // 2, 0] - at(t0 + xs[len(xs) // 2])
            o = np.array([o[0], o[1], 0]) / np.linalg.norm(o[:2])
            P_ = A_[:, 0] - [0, 0, 0.52] + o * 0.10
            out.append(G.sweep(P_, [(-0.14, -0.12), (0.14, -0.12), (0.14, 0.05), (0.06, 0.12), (-0.14, 0.12)], 1.0, up=(0, 0, 1), mat='step'))
        clear.append(round(float((top - zlow)[len(xs) // 2]), 1))
        if solid_:
            _finish(G.join(out), name, b)
            continue
        # Soffit of the arch and the inner faces of its piers.
        A, B = parts[0][0], parts[1][0]
        ins = [i for i in range(len(xs)) if pier / 2 + 0.02 < xs[i] < bay - pier / 2 - 0.02]
        i0, i1 = ins[0] - 1, ins[-1] + 1
        line = [(A[i0, -1], B[i0, -1])]
        for z in np.linspace(0, 1, 6)[1:]:
            j = lambda M, i, t_, i2: M[i, -1] + (np.array([M[i, 0][0], M[i, 0][1], 0]) * 0) + np.array([0, 0, (M[i2, -1][2] - M[i, -1][2]) * t_])
            wa = lambda M, i, zz: _on(M[i], zz)
            zz = A[i0, -1][2] + (A[ins[0], -1][2] - A[i0, -1][2]) * z
            line.append((wa(A, i0, zz), wa(B, i0, zz)))
        line += [(A[i, -1], B[i, -1]) for i in ins]
        for z in np.linspace(1, 0, 6)[:-1]:
            zz = A[i1, -1][2] + (A[ins[-1], -1][2] - A[i1, -1][2]) * z
            line.append((_on(A[i1], zz), _on(B[i1], zz)))
        line.append((A[i1, -1], B[i1, -1]))
        L = np.array([[a, a * 0.5 + b_ * 0.5, b_] for a, b_ in line])
        p = G.Part(L.reshape(-1, 3), G.quads(np.arange(len(L) * 3).reshape(len(L), 3)), None, 'ashlar')
        c = np.array([*at(t0 + bay / 2)[:2], crown - rad - 4])
        m = p.v[p.f].mean(1)
        if np.sum(G.face_normals(p.v, p.f) * (c - m)) < 0:
            p.flip()
        out.append(p)
        # The ring of the arch stands a hand's width proud.
        for M in (A, B):
            c = M[ins, -1]
            o = np.array([*at(t0 + bay / 2)[:2], 0])
            for a, b_ in zip(c[:-1], c[1:]):
                d = b_ - a
                ln = np.linalg.norm(d)
                out_ = (a + b_) / 2 - o
                q = K.along((a + b_) / 2 + [0, 0, 0.0], b_, (0, 0, 1))
                w = G.box((ln * 1.02, 0.5, 0.62), 0.03, mat='step').move(0, 0, 0.30)
                out.append(w.xf(q))
        _finish(G.join(out), name, b)
    print('masonry', name, 'height at the middle of each bay', clear)


def _finish(p, name, b):
    p.v += 0.07 * G.fbm(p.v * 0.45, 3, 7)[:, None] * [1, 1, 0.3]
    g = G.fbm(p.v * [0.35, 0.35, 0.12], 4, 9)
    p.grow(np.clip(0.28 + 0.75 * g, 0, 1))
    p.dye(np.clip(0.86 + 0.35 * G.fbm(p.v * [0.5, 0.5, 0.06], 3, 5), 0.5, 1.3)[:, None] * np.array([1.0, 0.99, 0.95]))
    put(p, f'abode.carry.{name}{b}', col=C)


def _on(column, z):
    """The point of a wall's column of points at height z."""
    zs = column[::-1, 2]
    return np.array([np.interp(z, zs, column[::-1, i]) for i in range(3)])


def build():
    steps = Stones('abode.waystep', (3.3, 0.45, 0.24), 6, 'step', 191, step=0.42, r0=0.012, r1=0.055, rough=0.014)
    for me in steps.me:
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        co[:, 2] -= np.where(co[:, 2] > 0.05, 0.022 * np.exp(-(co[:, 0] / 0.8) ** 2), 0)
        me.vertices.foreach_set('co', co.reshape(-1))
    kerb = Stones('abode.kerb', (1.25, 0.44, 0.46), 5, 'step', 211, step=0.42, r0=0.02, r1=0.07, rough=0.016)
    way(line('in'), 'in', lambda t: -80.0, steps, kerb, None, 3.0, 9.5)
    way(line('out'), 'out', lambda t: np.interp(t, [0, 60, 110, 160], [-66.0, -56.0, -44.0, -30.0]), steps, kerb, None, 4.0, 9.5)
