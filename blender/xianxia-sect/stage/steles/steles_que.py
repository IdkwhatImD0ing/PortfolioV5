"""One que, the gate tower of a Han tomb, made to be seen from seven metres: laid blocks, a frieze of stone brackets under
a thin table, stone rafters, and a hipped roof whose every row of tiles is there (after the que of Gao Yi in Ya'an: four
slopes, a short thick ridge, no gable)."""
import math

import numpy as np

import kit as K
import parts as Q
from kit import Geo, R, T, rng, smooth, tone, unit

RIDGE = [(x * 0.78, y * 0.80) for x, y in Q.RIDGE]


def prism(g, poly, y0, y1, mat, tint, m=None):
    """A plate cut to an outline in the xz plane (counter-clockwise seen from -y), from y0 back to y1."""
    p = np.asarray(poly, float)
    n = len(p)
    v = np.concatenate([np.stack([p[:, 0], np.full(n, y), p[:, 1]], 1) for y in (y0, y1)])
    i, j = np.arange(n), np.roll(np.arange(n), -1)
    q = np.stack([i, i + n, j + n, j], 1)
    mid = np.concatenate([v, [[*p.mean(0)[:1], y0, p.mean(0)[1]], [*p.mean(0)[:1], y1, p.mean(0)[1]]]])
    t = np.concatenate([np.stack([i, j, np.full(n, 2 * n)], 1), np.stack([j + n, i + n, np.full(n, 2 * n + 1)], 1)])
    g.add(mid if m is None else K.move(mid, m), q, t, mat, tint=tint)


def bracket(g, r, m, w=0.86, h=0.46, out=0.20):
    """One stone bracket: a short post, a bowed arm, three cups. Its back lies on the wall (y = 0), it looks at -y."""
    tn = tone(r, 0.06, 0.02)
    prism(g, [(-0.10, 0), (0.10, 0), (0.085, h * 0.42), (-0.085, h * 0.42)], -out * 0.8, 0.05, 'carved', tn, m)
    a = w / 2
    arm = [(-a * 0.55, h * 0.36), (a * 0.55, h * 0.36), (a * 0.80, h * 0.44), (a * 0.95, h * 0.56), (a, h * 0.72), (-a, h * 0.72), (-a * 0.95, h * 0.56), (-a * 0.80, h * 0.44)]
    prism(g, arm, -out, 0.05, 'carved', tn * 1.03, m)
    for x in (-a * 0.78, 0, a * 0.78):
        prism(g, [(x - 0.065, h * 0.72), (x + 0.065, h * 0.72), (x + 0.10, h * 0.86), (x + 0.10, h), (x - 0.10, h), (x - 0.10, h * 0.86)], -out - 0.03, 0.05, 'carved', tn * 0.97, m)


def roof(g, r, hx, hy, z, rise):
    """Four slopes over a table of 2 hx by 2 hy: pans, rows of cover tiles that lap, eave discs and drips, hips, a ridge."""
    pitch = 0.205

    def at(half, u, s, k):
        """Point of slope k (0 front, 1 right, 2 back, 3 left), u along the eave, s metres in from it."""
        t = np.clip(s / hy, 0, 1)
        lift = 0.24 * np.clip((np.abs(u) - 0.42 * half) / (0.58 * half), 0, 1) ** 2 * (1 - t) ** 2
        zz = z + rise * (0.60 * t + 0.40 * t * t) + lift
        d = {0: hy, 1: hx, 2: hy, 3: hx}[k]
        a = np.stack([u, s - d, zz], -1)
        c, sn = ((1, 0), (0, 1), (-1, 0), (0, -1))[k]
        return np.stack([a[..., 0] * c - a[..., 1] * sn, a[..., 0] * sn + a[..., 1] * c, a[..., 2]], -1)
    nt = max(5, int(round(math.hypot(hy, rise) / 0.27)))
    sag = r.uniform(-1, 1, 4) * 0.012
    for k in range(4):
        half = hx if k % 2 == 0 else hy
        # The pans, in courses that step down to the eave.
        for j in range(nt):
            s0, s1 = hy * j / nt, hy * (j + 1) / nt
            nu = max(4, int(half * 2 / 0.35))
            f = np.linspace(-1, 1, nu + 1)
            a = at(half, f * (half - s0), np.full(nu + 1, s0), k) + [0, 0, 0.030]
            b = at(half, f * (half - s1), np.full(nu + 1, s1), k)
            low = at(half, f * (half - s0), np.full(nu + 1, s0), k) - [0, 0, 0.02]
            v = np.concatenate([low, a, b])
            i = np.arange(nu)
            q = np.concatenate([np.stack([i, i + 1, i + nu + 2, i + nu + 1], 1), np.stack([i, i + 1, i + nu + 2, i + nu + 1], 1) + nu + 1])
            g.add(v, q, None, 'tile_grey', tint=tone(r, 0.07, 0.03) * 0.80, grow=0.35)
        m = int(half * 2 / pitch)
        ang = np.linspace(-0.1, math.pi + 0.1, 6)
        for i in range(m):
            u = (i + 0.5 - m / 2) * (2 * half / m)
            end = min(hy, half - abs(u))
            if end < 0.12:
                continue
            n = max(1, int(round(end / hy * nt)))
            tn = tone(r, 0.10, 0.04) * 0.92
            for j in range(n):
                s0, s1 = end * j / n - (0.05 if j == 0 else 0.0), end * (j + 1) / n
                p0, p1 = at(half, np.array(u), np.array(max(s0, 0)), k), at(half, np.array(u), np.array(s1), k)
                if j == 0:
                    p0 = p0 + (p0 - p1) * 0.05 / max(np.linalg.norm(p1 - p0), 1e-6)
                d = unit(p1 - p0)
                side = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0)][k], float)
                up = np.cross(side, d)
                dx = r.normal(0, 0.004)
                rows = []
                for p, rad, h in ((p0, 0.079, 0.022), (p1, 0.064, 0.010)):
                    rows.append(p + side * (np.cos(ang)[:, None] * rad + dx) + up * (np.sin(ang)[:, None] * rad * 1.05 + h))
                w = np.concatenate(rows)
                i_ = np.arange(5)
                q = np.stack([i_, i_ + 6, i_ + 7, i_ + 1], 1)
                nn = np.cross(w[q[2, 2]] - w[q[2, 0]], w[q[2, 3]] - w[q[2, 1]])
                q = q if nn @ up > 0 else q[:, ::-1]
                g.add(w, q, None, 'tile_grey', tint=tn * r.uniform(0.9, 1.1), grow=0.5 * r.random() ** 2)
                # The lip of every tile; at the eave the round end with its boss.
                c = p0 + up * 0.018 - d * 0.001
                fan = np.concatenate([w[:6], [c - up * (0.075 if j == 0 else 0.0)], [c + up * 0.03 - d * (0.018 if j == 0 else 0)]])
                t = [[a, a + 1, 7] for a in range(5)] + [[5, 6, 7], [6, 0, 7]]
                nn = np.cross(fan[t[2][1]] - fan[t[2][0]], fan[7] - fan[t[2][0]])
                t = np.array(t) if nn @ -d > 0 else np.array(t)[:, ::-1]
                g.add(fan, None, t, 'tile_grey', tint=tn * (1.15 if j == 0 else 0.8))
            # A pointed drip between this row and the next.
            if i < m - 1:
                a, b = at(half, np.array(u + half / m * 0.45), np.array(0.0), k), at(half, np.array(u + half / m * 1.55), np.array(0.0), k)
                o = np.array([(0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0)][k], float) * 0.045
                c = (a + b) / 2
                v = np.array([a + o, b + o, b + o - [0, 0, 0.05], c + o - [0, 0, 0.12], a + o - [0, 0, 0.05]])
                tr = np.array([[0, 4, 3], [0, 3, 1], [1, 3, 2]])
                nn = np.cross(v[4] - v[0], v[3] - v[0])
                g.add(v, None, tr if nn @ o > 0 else tr[:, ::-1], 'tile_grey', tint=tn)
        # Stone rafters under the edge, and the boards they carry.
        nr = max(5, int(2 * half / 0.25))
        for i in range(nr):
            u = (i + 0.5 - nr / 2) * (2 * half / nr)
            e = at(half, np.array(u), np.array(0.10), k) - [0, 0, 0.10]
            inn = at(half, np.array(u * 0.93), np.array(min(0.62, half - abs(u) * 0.9)), k)
            inn[2] = e[2] + 0.02
            if np.linalg.norm(inn - e) < 0.12:
                continue
            v, q, t, _, _ = K.tube(np.array([e, inn]), np.array([0.040, 0.046]), 6)
            g.add(v, q, t, 'carved', tint=tone(r, 0.08, 0.02) * 0.8)
        f = np.linspace(-1, 1, 11)
        a = at(half, f * (half - 0.03), np.full(11, 0.03), k) - [0, 0, 0.03]
        b = at(half, f * (half - 0.70), np.full(11, 0.70), k)
        b[:, 2] = a[:, 2]
        i = np.arange(10)
        g.add(np.concatenate([a, b]), np.stack([i + 1, i, i + 11, i + 12], 1), None, 'carved', tint=0.55)
    # Hips with an upturned foot, and the ridge.
    for sx in (-1, 1):
        for sy in (-1, 1):
            s = np.linspace(0.02, hy, 9)
            c = at(hx, sx * (hx - s), s, 0 if sy < 0 else 0)
            c = np.stack([sx * (hx - s), sy * (hy - s), c[:, 2] + 0.05], 1)
            foot = c[0] + np.array([sx * 0.10, sy * 0.10, 0.10])
            jit = np.ones((10, 2))
            jit[0] = (0.55, 0.9)
            Q.sweep(g, np.vstack([foot, c]), [(x * 0.80, y * 0.72) for x, y in RIDGE], 'tile_grey', tint=0.9, jit=jit)
    e = hx - hy
    p = np.array([[x, 0, z + rise + 0.05 + 0.10 * (abs(x) / (e + 0.18)) ** 2.5] for x in np.linspace(-e - 0.16, e + 0.16, 9)])
    Q.sweep(g, p, [(x * 1.15, y * 1.35) for x, y in RIDGE], 'tile_grey', tint=0.95)
    for s in (-1, 1):
        k = Q.ridge_end(int(r.integers(1, 90)), 0.52)
        Kk = Geo().merge(k)
        for a in Kk.t:
            a *= 0.9
        Kk.mq = [np.full_like(x, K.NAMES.index('tile_grey')) for x in Kk.mq]
        Kk.mr = [np.full_like(x, K.NAMES.index('tile_grey')) for x in Kk.mr]
        g.merge(Kk, T(s * (e + 0.20), 0, z + rise + 0.10) @ R('Z', 180 if s > 0 else 0))


def que(w, d, h, seed):
    g = Geo()
    r = rng('que', seed)

    def lump(sz, z0, taper=1.0, mat='carved', chips=3, tn=1.0, b=0.03):
        v, q, t = K.stone((sz[0], sz[1], sz[2]), r, b=b, inset=0.07, seg=(4, 3, max(1, int(sz[2] / 0.5))), chips=chips, deep=0.10, amount=0.012)
        k = 1 - (1 - taper) * (v[:, 2:3] / sz[2] + 0.5)
        v[:, :2] *= k
        low = smooth(1.3, 0.0, v[:, 2] + z0 + sz[2] / 2)
        g.add(v + [0, 0, z0 + sz[2] / 2], q, t, mat, tint=tone(r, 0.07, 0.03) * tn, grow=0.5 * low, soak=0.7 * low)
    lump((w + 0.7, d + 0.7, 0.45), 0)
    lump((w + 0.36, d + 0.36, 0.35), 0.45)
    z = 0.80
    body = h * 0.60 - 0.18
    n = max(2, int(body / 0.62))
    for i in range(n):          # courses of two or three stones, the joints broken
        f0 = 1 - 0.08 * i / n
        ww, dd, hh = w * f0, d * f0, body / n
        cut = [-ww / 2, *(np.array([-0.18, 0.22] if i % 2 else [0.04]) * ww + r.uniform(-0.05, 0.05)), ww / 2]
        for a, b in zip(cut, cut[1:]):
            v, q, t = K.stone((b - a - 0.010, dd + r.normal(0, 0.010), hh - 0.010), r, b=0.022, inset=0.06, seg=(2, 2, 1), chips=2.2, deep=0.09, amount=0.010)
            low = smooth(1.3, 0.0, v[:, 2] + z + hh / 2)
            g.add(v + [(a + b) / 2, 0, z + hh / 2], q, t, 'carved', tint=tone(r, 0.09, 0.035), grow=0.5 * low, soak=0.7 * low)
        z += hh
    ww, dd = w * 0.92, d * 0.92
    lump((ww + 0.14, dd + 0.14, 0.11), z, chips=2, b=0.018)
    lump((ww + 0.24, dd + 0.24, 0.07), z + 0.11, chips=2, b=0.014)
    z += 0.18
    lump((ww - 0.10, dd - 0.10, 0.50), z, chips=0, tn=0.8)
    for s in (-1, 1):
        for x in np.linspace(-ww / 2 + 0.42, ww / 2 - 0.42, max(1, int(round(ww / 1.0)))):
            bracket(g, r, T(x, s * (dd / 2 - 0.05), z) @ R('Z', 0 if s < 0 else 180), w=min(0.92, ww / max(1, int(round(ww / 1.0))) * 0.92))
        for y in np.linspace(-dd / 2 + 0.42, dd / 2 - 0.42, max(1, int(round(dd / 1.0)))) if dd > 1.5 else [0.0]:
            bracket(g, r, T(s * (ww / 2 - 0.05), y, z) @ R('Z', 90 if s > 0 else -90), w=0.80)
    z += 0.48
    lump((ww + 0.42, dd + 0.42, 0.09), z, chips=2, b=0.014)
    lump((ww + 0.58, dd + 0.58, 0.07), z + 0.09, chips=3, b=0.014)
    z += 0.16
    roof(g, r, w / 2 + 0.62, d / 2 + 0.62, z + 0.10, 0.92 if w > 2 else 0.74)
    lump((w + 0.2, d + 0.2, 0.30), z + 0.02, chips=0, tn=0.6)
    return g, z
