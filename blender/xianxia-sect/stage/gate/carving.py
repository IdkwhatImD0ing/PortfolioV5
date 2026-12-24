"""Carved things: dragons in relief, ridge beasts, drum stones, medallions, the plaque, the finial, the trigram ring."""
import math

import numpy as np

from kit import (NAMES, Part, R, Relief, S, T, blur, box, distance_in, extrude, fbm, glyph_mask, glyph_tris, join, lathe, many, mid,
                 noise, quads, ring, smooth, spline, stone, sweep, tube)


GOLD = 'gold_leaf' if 'gold_leaf' in NAMES else 'gilt'


def rng(seed):
    return np.random.default_rng(seed)


def dragon(r, body, rad=0.2, height=0.13, seed=0, face=1, scales=(0.12, 0.02), claws=4):
    """Lays a dragon along the points of `body` (tail first, neck last) into a relief. face: which way the head looks."""
    g = rng(seed)
    P = spline(body, 260)
    t = np.linspace(0, 1, 260)
    prof = np.interp(t, [0, 0.12, 0.45, 0.8, 0.94, 1], [0.16, 0.42, 1.0, 0.95, 0.72, 0.62])
    d = np.gradient(P, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    nrm = np.stack([-d[:, 1], d[:, 0]], 1)
    # Fins first, the body covers their roots.
    for i in range(10, 246, 5):
        q = P[i] + nrm[i] * rad * prof[i] * 0.8
        tip = q + nrm[i] * rad * (0.55 + 0.2 * math.sin(i)) * prof[i] - d[i] * rad * 0.7
        r.stroke([q, tip], [rad * 0.24 * prof[i], rad * 0.03], [height * 0.55, height * 0.25], 0.7)
    r.stroke(P, rad * prof, height * (0.55 + 0.45 * prof), 0.5, 0.0, scales)
    # Belly plates along the other flank.
    r.stroke(P - nrm * rad * prof[:, None] * 0.72, rad * prof * 0.26, height * 0.62 * prof, 0.5, 0, (0.07, 0.014))
    # Legs.
    for i, side in ((78, 1), (104, -1), (176, 1), (204, -1)):
        o = P[i]
        k1 = o + nrm[i] * side * rad * 2.0 + d[i] * rad * g.uniform(-0.8, 0.8)
        k2 = k1 + d[i] * rad * 1.5 * (1 if i > 150 else -1) + nrm[i] * side * rad * 0.7
        r.stroke(spline([o, (o + k1) / 2 + d[i] * 0.05, k1, k2], 40), [rad * 0.62, rad * 0.42, rad * 0.26], [height * 1.02, height * 0.85, height * 0.7], 0.5, 0, (0.09, 0.012))
        for c in range(claws):
            a = math.atan2(*(k2 - k1)[::-1]) + (c - (claws - 1) / 2) * 0.62
            e = k2 + np.array([math.cos(a), math.sin(a)]) * rad * 1.05
            m = k2 + np.array([math.cos(a), math.sin(a)]) * rad * 0.6 + np.array([-math.sin(a), math.cos(a)]) * rad * 0.18
            r.stroke(spline([k2, m, e], 12), [rad * 0.20, rad * 0.17, rad * 0.03], [height * 0.8, height * 0.75, height * 0.35], 0.5)
        for c in range(3):
            q = k1 - d[i] * rad * (0.5 + 0.35 * c) * (1 if i > 150 else -1) + nrm[i] * side * rad * (0.4 + 0.3 * c)
            r.stroke(spline([k1, (k1 + q) / 2 + nrm[i] * 0.06, q], 10), [rad * 0.16, rad * 0.02], height * 0.6, 0.7)
    # Head.
    h = P[-1]
    a = math.atan2(d[-1][1], d[-1][0])
    f = np.array([math.cos(a), math.sin(a)])
    u = np.array([-math.sin(a), math.cos(a)]) * face
    at = lambda x, y: h + (f * x + u * y) * rad
    for k in range(9):  # mane
        b = math.pi * (0.62 + 0.09 * k) + (0.15 if k % 2 else 0)
        o = at(0.2, 0.2)
        e = o + (f * math.cos(b) + u * math.sin(b)) * rad * (2.3 - 0.12 * abs(k - 4))
        q = (o + e) / 2 + u * rad * 0.28 * math.sin(k)
        r.stroke(spline([o, q, e, e + (f * 0.2 + u * 0.35) * rad], 20), [rad * 0.30, rad * 0.22, rad * 0.03], [height * 0.95, height * 0.55, height * 0.3], 0.7)
    r.stroke([at(-0.3, 0), at(0.55, 0.1)], [rad * 0.72, rad * 0.80], height * 1.35)
    r.stroke(spline([at(0.6, 0.15), at(1.2, 0.20), at(1.75, 0.32)], 20), [rad * 0.56, rad * 0.42, rad * 0.40], [height * 1.4, height * 1.3, height * 1.45])
    r.stroke(spline([at(0.4, -0.45), at(1.0, -0.72), at(1.5, -0.62)], 20), [rad * 0.32, rad * 0.24, rad * 0.16], [height * 1.0, height * 0.95, height * 0.9])
    r.stroke([at(1.72, 0.45), at(1.74, 0.45)], rad * 0.26, height * 1.7)
    r.stroke([at(0.78, 0.44), at(0.80, 0.44)], rad * 0.24, height * 1.85)
    r.stroke(spline([at(0.45, 0.62), at(0.85, 0.78), at(1.15, 0.62)], 12), [rad * 0.10, rad * 0.16, rad * 0.08], height * 1.75)
    for x in (1.05, 1.3, 1.55):
        r.stroke([at(x, -0.12), at(x + 0.04, -0.42)], [rad * 0.09, rad * 0.03], height * 1.15)
    for s in (0.0, 0.35):
        r.stroke(spline([at(0.1, 0.55 + s * 0.4), at(-0.6, 1.0 + s), at(-1.5, 1.15 + s), at(-2.0, 1.55 + s)], 26), [rad * 0.20, rad * 0.15, rad * 0.04], [height * 1.5, height * 1.1, height * 0.6])
    for s in (-1, 1):
        r.stroke(spline([at(1.7, 0.2 * s), at(2.3, 0.7 * s), at(2.1, 1.5 * s), at(2.7, 2.0 * s)], 30), [rad * 0.09, rad * 0.06, rad * 0.02], [height * 1.2, height * 0.7, height * 0.35])
    return r


def spirit_slab(w, h, kind, seed, tris=9000):
    """One slab of the carved way between the two flights. kind: 'rise', 'fall', 'cloud', 'wave'."""
    g = rng(seed)
    r = Relief(w, h, 0.012)
    H = 0.15
    iw, ih = w / 2 - 0.36, h / 2 - 0.36
    if kind in ('rise', 'fall'):
        s = 1 if kind == 'rise' else -1
        q = [(0.1 * iw, -0.98 * ih), (-0.55 * iw, -0.78 * ih), (-0.35 * iw, -0.45 * ih), (0.55 * iw, -0.28 * ih), (0.50 * iw, 0.10 * ih), (-0.50 * iw, 0.20 * ih), (-0.62 * iw, 0.52 * ih), (-0.1 * iw, 0.66 * ih), (0.12 * iw, 0.58 * ih)]
        q = [(x * s, y * s) for x, y in q]
        dragon(r, q, 0.215, H, seed, face=s, claws=5)
        px, py = 0.62 * iw * s, 0.72 * ih * s
        r.stroke([(px, py), (px + 0.001, py)], 0.15, H * 1.25)
        for k in range(5):
            a = 0.9 + k * 1.05
            r.stroke(spline([(px + 0.14 * math.cos(a), py + 0.14 * math.sin(a)), (px + 0.30 * math.cos(a + 0.3), py + 0.30 * math.sin(a + 0.3)), (px + 0.40 * math.cos(a + 0.05), py + 0.46 * math.sin(a + 0.05))], 14), [0.055, 0.04, 0.008], H * 0.6)
    busy = blur((r.H > 0.02).astype(float), 5)
    tries = 0
    placed = []
    want = 26 if kind in ('rise', 'fall') else 40
    while len(placed) < want and tries < 900:
        tries += 1
        x, y = g.uniform(-iw, iw), g.uniform(-ih, ih)
        s = g.uniform(0.20, 0.36)
        i, j = int((x + w / 2) / r.px), int((y + h / 2) / r.px)
        if busy[j, i] > 0.12 or any((x - a) ** 2 + (y - b) ** 2 < (0.95 * (s + c)) ** 2 for a, b, c in placed):
            continue
        placed.append((x, y, s))
        c = Relief(w, h, r.px)
        c.cloud(x, y, s, g, H * 0.55, g.choice([-1, 1]))
        r.H = np.where(r.H > 0.035, r.H, np.maximum(r.H, c.H))
    if kind == 'wave':
        for row in range(5):
            y0 = -ih + 0.12 + row * 0.24
            for k in range(-6, 7):
                x0 = (k + 0.5 * (row % 2)) * 0.42
                if abs(x0) > iw:
                    continue
                for q, rr in enumerate((0.21, 0.14, 0.07)):
                    a = np.linspace(0.05, math.pi - 0.05, 20)
                    r.stroke(np.stack([x0 + np.cos(a) * rr, y0 + np.sin(a) * rr], 1), 0.024, H * (0.5 - 0.02 * row) * (1 - 0.1 * q))
        for k, x0 in enumerate((-0.75 * iw, 0.0, 0.75 * iw)):
            t = 1.0 if k == 1 else 0.7
            r.stroke([(x0, -ih), (x0, -ih + 1.7 * t)], [0.36 * t, 0.05], H * 1.2, 0.8)
    # Three hundred years of rain: the proudest parts are worn flat, some are gone.
    X, Y = r.grid()
    q = fbm(np.stack([X * 0.9, Y * 0.9, X * 0 + seed], -1), 4, seed)
    top = H * (1.15 - 0.55 * smooth(0.0, 0.5, q))
    r.H = np.where(r.H > top, top + (r.H - top) * 0.25, r.H) * (1 - 0.55 * smooth(0.30, 0.55, q))
    r.H = r.H + 0.007 * fbm(np.stack([X * 5, Y * 5, X * 0], -1), 3, seed + 2)
    r.border(0.20, H * 0.95, 0.03)
    for s_ in (0.29,):
        a, b = w / 2 - s_, h / 2 - s_
        r.stroke([(-a, -b), (a, -b), (a, b), (-a, b), (-a, -b)], 0.022, H * 0.45)
    p = r.part(tris, 'carved')
    hollow = 1 - p.m[:, 0]
    p.grow(np.clip(hollow * 0.9 + 0.35 * fbm(p.v * 1.1, 3, seed + 6), 0, 1))
    # A skirt so the slab has an edge.
    e = box((w, h, 0.30), 0.02, seg=(4, 6, 1), mat='carved').move(0, 0, 0.143 - 0.15)
    e.v[:, 2] = np.minimum(e.v[:, 2], H * 0.95 - 0.004)
    top_ = (e.v[e.f[:, 0], 2] > 0.10) & (e.v[e.f[:, 2], 2] > 0.10)
    e.f, e.uv, e.mat = e.f[~top_], e.uv[~top_], e.mat[~top_]
    return join([p, e])


def two_sided(rel, thick, tris, mat, gilt=None, level=0.006):
    """A silhouette carved on both faces, standing in the x-z plane. rel.H above `level` is kept."""
    m = blur((rel.H > level).astype(float), 0.8) > 0.5
    k = rel.H.max()
    rel.H = np.where(m, rel.H, 0) * (thick / 2 / max(k, 1e-6))
    p = rel.part(tris // 2, mat, gilt, mask=m)
    p.rot('X', 90)
    b = p.copy().scale(1, -1, 1)
    return join([p, b])


def chiwen(size=1.6, seed=0, tris=3600, mat='tile_glaze'):
    """The ridge-end dragon (stand-in for the sculptor's): it bites the ridge and throws its tail over. Mouth towards +x, foot at z = 0."""
    r = Relief(1.7, 1.9, 0.011)
    o = np.array([0.0, -0.95])
    A = lambda pts: [np.array(p) + o for p in pts]
    H = 0.2
    # Fins behind the body.
    B = spline(A([(0.10, 0.55), (-0.28, 0.48), (-0.55, 0.82), (-0.48, 1.30), (-0.10, 1.62), (0.25, 1.50), (0.30, 1.24), (0.10, 1.18)]), 200)
    t = np.linspace(0, 1, 200)
    w = np.interp(t, [0, 0.2, 0.5, 0.8, 1], [0.40, 0.36, 0.27, 0.15, 0.05])
    d = np.gradient(B, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.stack([d[:, 1], -d[:, 0]], 1) * -1
    for i in range(12, 176, 13):
        q = B[i] + n[i] * w[i] * 0.7
        r.stroke(spline([q, q + n[i] * 0.16 + d[i] * 0.04, q + n[i] * 0.26 - d[i] * -0.14], 10), [0.085, 0.06, 0.012], [H * 0.6, H * 0.45, H * 0.2], 0.7)
    r.stroke(B, w, H * np.interp(t, [0, 0.5, 1], [1.0, 0.85, 0.5]), 0.5, 0, (0.13, 0.03))
    for k in range(4):
        r.curl(*(np.array([-0.38 + 0.02 * k, 0.16 + 0.10 * k]) + o), 0.15, k, 1.1, 0.045, H * 0.5, 1)
    # Head: skull, snout rolled up, jaw, teeth, eye, horn, ears.
    S_ = lambda pts, rad, hei, sh=0.5, **k: r.stroke(spline(A(pts), 24), rad, hei, sh, **k)
    S_([(-0.05, 0.52), (0.22, 0.62)], [0.34, 0.30], H * 1.2)
    S_([(0.22, 0.66), (0.50, 0.70), (0.70, 0.86), (0.62, 1.00)], [0.21, 0.17, 0.12, 0.07], [H * 1.3, H * 1.2, H * 1.2, H * 1.0])
    S_([(0.10, 0.28), (0.38, 0.14), (0.62, 0.20)], [0.20, 0.14, 0.07], [H, H * 0.95, H * 0.8])
    for x in (0.34, 0.46, 0.58):
        S_([(x, 0.56), (x + 0.02, 0.40)], [0.045, 0.012], H * 1.1)
        S_([(x - 0.05, 0.24), (x - 0.03, 0.36)], [0.04, 0.012], H * 0.95)
    S_([(0.20, 0.78), (0.21, 0.78)], 0.085, H * 1.65)
    S_([(0.06, 0.86), (0.22, 0.93), (0.36, 0.86)], [0.05, 0.065, 0.03], H * 1.5)
    S_([(0.02, 0.92), (-0.14, 1.10), (-0.10, 1.32), (0.04, 1.42)], [0.09, 0.07, 0.05, 0.015], [H * 1.3, H * 1.1, H * 0.9, H * 0.5])
    for k in range(6):
        a = 2.4 + k * 0.33
        S_([(-0.05, 0.5), (-0.05 + 0.34 * math.cos(a), 0.5 + 0.34 * math.sin(a)), (-0.05 + 0.56 * math.cos(a + 0.25), 0.5 + 0.52 * math.sin(a + 0.25))], [0.10, 0.07, 0.012], [H * 1.25, H * 1.0, H * 0.7], 0.7)
    S_([(-0.75, 0.05), (0.55, 0.05)], 0.09, H * 0.9)
    p = two_sided(r, 0.44, tris, mat)
    p.move(0, 0, 0.95).scale(size / 1.75)
    p.grow(0.3 + 0.4 * fbm(p.v * 2, 3, seed))
    return p


def beast(kind=0, size=0.5, tris=420, mat='tile_glaze'):
    """A small ridge beast, seated, looking along +x. Foot at z = 0."""
    r = Relief(1.0, 1.1, 0.014)
    o = np.array([0, -0.5])
    S_ = lambda pts, rad, hei, sh=0.5: r.stroke(spline(np.array(pts) + o, 16), rad, hei, sh)
    S_([(-0.22, 0.14), (-0.10, 0.36), (0.10, 0.56)], [0.20, 0.19, 0.15], 0.17)
    S_([(-0.28, 0.08), (0.05, 0.07)], [0.10, 0.07], 0.18)
    S_([(0.12, 0.50), (0.17, 0.22), (0.24, 0.06)], [0.085, 0.06, 0.06], 0.16)
    S_([(0.12, 0.68), (0.22, 0.72)], [0.15, 0.13], 0.18)
    S_([(0.24, 0.70), (0.38, 0.70)], [0.09, 0.06], 0.15)
    S_([(-0.30, 0.18), (-0.40, 0.42), (-0.26, 0.60), (-0.34, 0.76)], [0.06, 0.07, 0.05, 0.01], 0.10)
    if kind == 0:
        S_([(0.08, 0.80), (-0.05, 0.98)], [0.05, 0.012], 0.1)
        for k in range(4):
            S_([(0.02, 0.72 - k * 0.09), (-0.14, 0.76 - k * 0.12)], [0.06, 0.015], 0.13)
    elif kind == 1:
        S_([(0.10, 0.82), (0.02, 1.0), (0.12, 1.04)], [0.04, 0.03, 0.01], 0.1)
        S_([(-0.05, 0.50), (-0.30, 0.78), (-0.22, 0.98)], [0.10, 0.10, 0.015], 0.08)
    else:
        S_([(0.10, 0.82), (0.12, 0.92)], [0.07, 0.03], 0.13)
    S_([(-0.34, 0.03), (0.34, 0.03)], 0.05, 0.17)
    return two_sided(r, 0.34, tris, mat).move(0, 0, 0.5).scale(size)


def drum(seed=0, R_=0.80, w=0.44):
    """A drum stone (bao gu shi) that clamps a column foot. Stands along y with its drum towards -y, foot at z = 0, back at y = 0."""
    out = []
    g = rng(seed)
    base = stone((w * 1.55, 2.05, 0.30), seed, 0.5, 0.012, 0.07, mat='carved').move(0, -1.02, 0.15)
    waist = stone((w * 1.2, 1.80, 0.30), seed + 1, 0.5, 0.012, 0.03, mat='carved').move(0, -1.0, 0.44)
    cap = stone((w * 1.5, 1.98, 0.17), seed + 2, 0.5, 0.015, 0.06, mat='carved').move(0, -1.02, 0.67)
    out += [base, waist, cap]
    # Lotus petals round the waist.
    pet = extrude([(-0.10, 0.12), (-0.085, -0.03), (0, -0.13), (0.085, -0.03), (0.10, 0.12)], 0.05, 0.02, 'carved').rot('X', 90)
    M = []
    for s in (-1, 1):
        for k in range(8):
            M.append(T(s * w * 0.62, -0.26 - k * 0.21, 0.46) @ R('Z', 90 * s))
    for k in range(3):
        M.append(T((k - 1) * 0.19, -1.91, 0.46))
    out.append(many(pet, np.array(M)))
    # The drum itself.
    zc = 0.76 + 0.20 + R_
    pr = [(0.0, w * 0.44), (R_ * 0.80, w * 0.44), (R_ * 0.83, w * 0.50), (R_ * 0.93, w * 0.50), (R_ * 0.985, w * 0.40), (R_ * 1.01, w * 0.30), (R_ * 0.97, w * 0.24), (R_ * 1.03, w * 0.10)]
    pr = pr + [(a, -b) for a, b in pr[::-1]]
    d = lathe(pr[::-1], 32, 'carved')
    d.v[:, :2] *= (1 + 0.012 * fbm(np.c_[d.v[:, :2] * 2.2, d.v[:, 2] * 2 + seed], 3, seed))[:, None]
    studs = lathe([(0.034, 0), (0.030, 0.018), (0.016, 0.030), (0, 0.033)], 6, 'carved')
    M = [T(math.cos(a) * R_ * 0.88, math.sin(a) * R_ * 0.88, w * 0.495) for a in np.arange(26) * 2 * math.pi / 26]
    st = many(studs, np.array(M[::2]))
    f = Relief(R_ * 1.62, R_ * 1.62, 0.012)
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        f.curl(math.cos(a) * R_ * 0.40, math.sin(a) * R_ * 0.40, R_ * 0.30, a + 2.4, 1.5, 0.055, 0.05, 1, spline([(math.cos(a + 1.5) * R_ * 0.70, math.sin(a + 1.5) * R_ * 0.70), (math.cos(a + 0.8) * R_ * 0.72, math.sin(a + 0.8) * R_ * 0.72), (math.cos(a + 0.35) * R_ * 0.66, math.sin(a + 0.35) * R_ * 0.66)], 12))
    f.stroke([(0, 0), (0.001, 0)], R_ * 0.13, 0.075)
    X, Y = f.grid()
    face = f.part(800, 'carved', mask=np.hypot(X, Y) < R_ * 0.79)
    face.move(0, 0, w * 0.445)
    one = join([st, face])
    d = join([d, one, one.copy().rot('X', 180)])
    d.rot('Y', 90).move(0, -1.12, zc)
    out.append(d)
    # The scroll that carries it, and the tall back that leans on the post.
    sc = [(-0.02, 0.76), (-0.02, 2.45), (-0.10, 2.56), (-0.22, 2.50), (-0.30, 2.30), (-0.33, 1.9), (-0.45, 1.2), (-0.70, 0.98), (-1.10, 0.92), (-1.55, 1.00), (-1.80, 1.18), (-1.95, 1.10), (-1.96, 0.92), (-1.82, 0.76)]
    s = extrude(sc, w * 0.82, 0.03, 'carved', grain=1).rot('X', 90).rot('Z', 90)
    s.rot('Z', 0)
    out.append(s)
    p = join(out)
    p.grow(0.25 + 0.5 * fbm(p.v * 1.3 + seed, 3, seed + 4) + 0.25 * smooth(0.6, 0.0, p.v[:, 2]))
    return p


def medallion(kind, dia=2.0, seed=0, tris=4200):
    """A sun or a moon in a gilt ring, facing -y."""
    r = Relief(dia, dia, 0.008)
    R_ = dia / 2
    X, Y = r.grid()
    rho = np.hypot(X, Y)
    a = np.linspace(0, 2 * math.pi, 120)
    r.stroke(np.stack([np.cos(a), np.sin(a)], 1) * (R_ - 0.085), 0.075, 0.12)
    r.stroke(np.stack([np.cos(a), np.sin(a)], 1) * (R_ - 0.20), 0.018, 0.045)
    for k in range(48):
        b = k * 2 * math.pi / 48
        r.stroke([(math.cos(b) * (R_ - 0.085), math.sin(b) * (R_ - 0.085)), (math.cos(b) * (R_ - 0.084), math.sin(b) * (R_ - 0.084))], 0.032, 0.05, base=0.095)
    if kind == 'sun':
        for k in range(16):
            b = k * 2 * math.pi / 16
            f = np.array([math.cos(b), math.sin(b)])
            u = np.array([-f[1], f[0]])
            if k % 2:
                r.stroke(spline([f * 0.30, f * 0.45 + u * 0.05, f * 0.58 - u * 0.05, f * 0.72], 20), [0.055, 0.045, 0.035, 0.006], 0.075, 0.6)
            else:
                r.stroke([f * 0.30, f * 0.68], [0.085, 0.008], 0.085, 0.9)
        r.stroke([(0, 0), (0.001, 0)], 0.30, 0.13)
        r.curl(0, 0, 0.17, 0.6, 1.2, 0.035, 0.16, 1)
        r.curl(0, 0, 0.17, 0.6 + math.pi, 1.2, 0.035, 0.16, 1)
    else:
        g = rng(seed)
        m = (rho < 0.62) & (np.hypot(X + 0.24, Y - 0.10) > 0.50)
        d = distance_in(m, r.px, 0.12)
        r.H = np.maximum(r.H, np.where(m, 0.03 + 0.10 * np.sqrt(1 - (1 - np.clip(d / 0.12, 0, 1)) ** 2), 0))
        for x, y, s in ((-0.22, -0.02, 0.20), (0.02, 0.34, 0.14), (-0.38, 0.30, 0.12)):
            c = Relief(dia, dia, r.px)
            c.cloud(x, y, s, g, 0.06)
            r.H = np.where(rho < R_ - 0.24, np.maximum(r.H, c.H), r.H)
    p = r.part(tris, 'lacquer_black', (0.022, GOLD), mask=rho < R_ - 0.012)
    rim = lathe([(R_ - 0.02, -0.12), (R_, -0.10), (R_, 0.03), (R_ - 0.014, 0.05)], 64, 'gilt')
    out = join([p, rim])
    out.bare(fbm(out.v * 2.2 + seed, 3, seed) > 0.42)
    return out.rot('X', 90)


def finial(seed=0):
    """Sun held in a lying crescent on a lotus, both faces alike. The middle of the crescent's circle is the origin."""
    out = []
    a0, a1 = math.radians(-198), math.radians(18)
    a = np.linspace(a0, a1, 44)
    t = np.linspace(-1, 1, 44)
    Rm, w = 0.86, 0.17 * (1 - np.abs(t) ** 2.2) ** 0.8 + 0.012
    P = np.stack([np.cos(a) * Rm, np.zeros(44), np.sin(a) * Rm], 1)
    sc = np.stack([w, 0.35 * w + 0.015], 1)
    n = np.stack([np.cos(a), np.zeros(44), np.sin(a)], 1)
    c = np.array([(1, 0), (0.72, 0.8), (0, 1), (-0.72, 0.8), (-1, 0), (-0.72, -0.8), (0, -1), (0.72, -0.8)])
    V = P[:, None] + n[:, None] * (c[None, :, 0:1] * sc[:, None, 0:1]) + np.array([0, 1, 0]) * (c[None, :, 1:2] * sc[:, None, 1:2])
    ids = np.arange(44 * 8).reshape(44, 8)[:, np.arange(9) % 8]
    p = Part(V.reshape(-1, 3), quads(ids), None, 'gilt')
    from kit import face_normals
    fn = face_normals(p.v, p.f)
    mid_ = (V.mean(1, keepdims=True) + 0 * V).reshape(-1, 3)
    if np.sum(fn * (p.v[p.f[:, 0]] + p.v[p.f[:, 2]] - mid_[p.f[:, 0]] - mid_[p.f[:, 2]])) < 0:
        p.flip()
    out.append(p)
    sun = lathe([(0.0, 0.15), (0.13, 0.135), (0.20, 0.085), (0.23, 0.09), (0.30, 0.07), (0.32, 0.0), (0.30, -0.07), (0.23, -0.09), (0.20, -0.085), (0.13, -0.135), (0, -0.15)][::-1], 28, 'gilt').rot('X', 90)
    ray = extrude([(-0.065, 0), (0.065, 0), (0.03, 0.17), (0.0, 0.30), (-0.03, 0.17)], 0.055, 0.018, 'gilt').rot('X', 90)
    rays = many(ray, np.array([R('Y', k * 360 / 12) @ T(0, 0, 0.30) @ S(1, 1, 1.0 if k % 2 else 0.68) for k in range(12)]))
    out.append(join([sun, rays]).move(0, 0, 0.14))
    stem = lathe([(0.05, -1.02), (0.06, -0.80), (0.10, -0.76), (0.05, -0.70), (0.045, -0.40), (0.05, -0.18)], 12, 'gilt')
    lotus = lathe([(0.42, -1.30), (0.40, -1.20), (0.24, -1.13), (0.22, -1.06), (0.36, -0.97), (0.40, -0.90), (0.30, -0.88), (0.0, -0.87)], 32, 'gilt', lambda a, i: 1 + (0.10 * np.abs(np.cos(a * 6)) if i in (1, 4, 5) else 0))
    out += [stem, lotus]
    p = join(out)
    p.bare(fbm(p.v * 2.4, 3, seed + 2) > 0.45)
    return p


def plaque(w=6.6, h=2.0, text='日月神教', seed=0):
    """The name board: black lacquer in a carved gilt frame, four raised characters. Centre at the origin, faces -y."""
    r = Relief(w, h, 0.011)
    fr = 0.27
    X, Y = r.grid()
    edge = np.minimum(w / 2 - np.abs(X), h / 2 - np.abs(Y))
    g = rng(seed)
    # Scrolls run along the frame between two cords.
    for s in (-1, 1):
        n = 13
        for i in range(n):
            x = (i - (n - 1) / 2) * (w - fr) / n
            r.curl(x, s * (h / 2 - fr / 2), 0.095, 0 if i % 2 else math.pi, 1.3, 0.030, 0.055, 1 if i % 2 else -1, spline([(x - 0.24, s * (h / 2 - fr / 2) + (0.05 if i % 2 else -0.05)), (x - 0.12, s * (h / 2 - fr / 2) - (0.06 if i % 2 else -0.06)), (x + (0.095 if i % 2 else -0.095), s * (h / 2 - fr / 2))], 10))
        for i in range(4):
            y = (i - 1.5) * (h - fr) / 4
            r.curl(s * (w / 2 - fr / 2), y, 0.095, math.pi / 2 if i % 2 else -math.pi / 2, 1.3, 0.030, 0.055, 1 if i % 2 else -1)
    band = (edge < fr)
    H = np.where(band, 0.075 + r.H, 0)
    for d, wd, he in ((0.025, 0.025, 0.045), (fr - 0.022, 0.022, 0.035)):
        q = np.clip(1 - ((edge - d) / wd) ** 2, 0, 1)
        H = np.where(q > 0, np.maximum(H, 0.075 + he * np.sqrt(q)), H)
    # A cusped corner at each end of the lacquer field.
    r.H = H + 0.0015 * fbm(np.stack([X * 3, Y * 3, X * 0], -1), 2, 3)
    f = r.part(4600, 'gilt', mask=edge < fr - 0.004)
    back = join([box((w, h, 0.12), 0.02, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, 0, -0.045), box((w - 2 * fr + 0.03, h - 2 * fr + 0.03, 0.06), 0.004, seg=(8, 2, 1), grain=0, mat='lacquer_black').move(0, 0, -0.006)])
    v, t = glyph_tris(text, 1.06, spacing=1.38, extrude_=0.034, bevel=0.016, res=3, bold=0.017)
    v[:, 2] += 0.030
    ch = Part(v, t, None, GOLD)
    out = join([f, back, ch])
    q = fbm(out.v * np.array([1.3, 1.3, 1]) + seed, 4, seed)
    out.bare((q > 0.40) & (np.abs(out.v[:, 1]) > h / 2 - fr) | (q > 0.62))
    # Iron straps that hold it to the beam.
    irons = [box((0.10, 0.34, 0.05), 0.008, mat='iron').move(x, h / 2 + 0.02, 0.05) for x in (-2.3, 0, 2.3)] + [box((0.10, 0.26, 0.05), 0.008, mat='iron').move(x, -h / 2, 0.05) for x in (-2.3, 2.3)]
    return join([out] + irons).rot('X', 90)


def trigrams(R_=5.0):
    """The eight signs and their rings, inlaid in bronze. Flat in x-y, tops at z = 0."""
    out = []

    def hoop(r0, r1, k=64):
        pr = [(r1, -0.03), (r1, -0.004), (r1 - 0.006, 0), (r0 + 0.006, 0), (r0, -0.004), (r0, -0.03)]
        return lathe(pr, k, 'bronze')
    out += [hoop(R_ - 0.16, R_), hoop(R_ - 1.42, R_ - 1.33), hoop(1.42, 1.52, 48)]
    signs = [7, 3, 5, 1, 0, 4, 2, 6]  # broken and whole lines, outside in
    for k, s in enumerate(signs):
        a = k * 45
        for line in range(3):
            y = R_ - 0.38 - line * 0.34
            whole = (s >> line) & 1
            bars = [(0, 1.72 - line * 0.10)] if whole else [(-0.50, 0.72), (0.50, 0.72)]
            for x, L in bars:
                out.append(box((L, 0.20, 0.05), 0.010, mat='bronze').move(x, y, -0.012).rot('Z', a))
        out.append(box((0.055, 2.05, 0.03), 0.006, mat='bronze').move(0, 2.55, -0.015).rot('Z', a + 22.5))
    # Two fish in the middle.
    r = 1.42
    t = np.linspace(0, 1, 60)
    s_ = np.concatenate([np.stack([np.sin(t * math.pi) * r / 2, r - t * r], 1), np.stack([-np.sin(t * math.pi) * r / 2, -t * r], 1)])
    out.append(sweep(np.c_[s_, np.full(len(s_), -0.012)], [(-0.035, -0.015), (0.035, -0.015), (0.035, 0.012), (-0.035, 0.012)], 1.0, up=(0, 0, 1), mat='bronze'))
    for y in (r / 2, -r / 2):
        out.append(lathe([(0.17, -0.03), (0.17, -0.003), (0.16, 0), (0, 0.0)], 20, 'bronze').move(0, y, 0))
    return join(out)


def cut_text(w, h, text, size, seed=0, tris=3600, depth=0.07, spacing=1.25, mat='carved'):
    """A stone face with characters cut deep into it and gilded. Faces -y, centre at the origin."""
    px = 0.0075
    r = Relief(w, h, px)
    m, X, Y = glyph_mask(text, size, px, spacing=spacing)
    d = distance_in(m, px, 0.055)
    j0, i0 = (r.ny - m.shape[0]) // 2, (r.nx - m.shape[1]) // 2
    cutd = np.zeros_like(r.H)
    cutd[j0:j0 + m.shape[0], i0:i0 + m.shape[1]] = np.where(m, depth * (0.35 + 0.65 * np.sqrt(np.clip(d / 0.05, 0, 1))), 0)
    gx, gy = r.grid()
    n = fbm(np.stack([gx * 1.6, gy * 1.6, gx * 0 + seed], -1), 4, seed)
    edge = np.minimum(w / 2 - np.abs(gx), h / 2 - np.abs(gy))
    frame = 0.03 * (smooth(0.16, 0.13, edge) - smooth(0.05, 0.02, edge) * 0.4)
    r.H = 0.010 * n + frame - blur(cutd, 0.7) - 0.05 * smooth(0.40, 0.62, n) * smooth(0.3, 0.05, edge)
    p = r.part(tris, GOLD, [(-depth * 0.30, mat)])
    p.m[:, 0] = np.maximum(p.m[:, 0], 0.55)
    # Generations of ink rubbings and candle smoke have blackened the face round the gold.
    X_, Y_ = p.v[:, 0], p.v[:, 1]
    e = np.minimum(w / 2 - np.abs(X_), h / 2 - np.abs(Y_))
    soot = smooth(0.12, 0.20, e) * (0.75 + 0.25 * fbm(np.c_[X_ * 1.3, Y_ * 1.3, X_ * 0 + seed], 3, seed + 1))
    gold = np.zeros(len(p.v), bool)
    gold[np.unique(p.f[p.mat == mid(GOLD)][:, :3])] = True
    p.c = np.where(gold[:, None], np.array([1.35, 1.25, 1.1]), 1 - 0.72 * soot[:, None])
    p.bare((fbm(p.v * 3.1 + seed, 3, seed + 8) > 0.42) & (p.v[:, 2] < -0.02))
    return p.rot('X', 90)
