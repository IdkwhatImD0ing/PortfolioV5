"""Smaller things that repeat: lanterns, bells, balustrades, weeds, the incense burner."""
import math

import numpy as np

from kit import Part, R, Relief, S, T, box, cut, extrude, fbm, join, lathe, many, noise, quads, smooth, spline, stone, sweep, tube


def rng(seed):
    return np.random.default_rng(seed)


def silk_lantern(h=1.35, r=0.62, seed=0, rope=0.9, glow=1.0, foul=0.2):
    """A big ribbed silk lantern. Hangs from its origin. glow: 0 (out) to 1, foul: how much soot and rain have marked the
    silk. The page reads the growth mask of paper as "how much light is missing here"."""
    out = []
    k = 48
    z = np.linspace(0, 1, 11)
    pr = [(r * (0.50 + 0.50 * math.sin(math.pi * (0.10 + 0.80 * t)) ** 0.75), -rope - 0.16 - t * h) for t in z]
    # The silk is tied to sixteen ribs and bellies out between them.
    lob = lambda a, i: 1 - 0.045 * (np.round(a / (2 * math.pi / k)) % 3 == 0)
    b = lathe(pr[::-1], k, 'paper_lit', lob)
    b.v[:, 0] += 0.03 * noise(np.c_[b.v[:, 2] * 2, b.v[:, :2] * 0], seed)
    b.v[:, :2] *= 1 + 0.02 * noise(b.v * 3.0 + seed, seed + 2)[:, None]
    a_ = np.round(np.arctan2(b.v[:, 1], b.v[:, 0]) / (2 * math.pi / k)).astype(int) % k
    t = np.clip((b.v[:, 2] + rope + 0.16 + h) / h, 0, 1)  # 0 at the bottom rim
    rib = (a_ % 3 == 0).astype(float)
    # The candle stands low: hot a third of the way up, tired towards the crown where the soot sits.
    low = np.where(t < 0.34, (np.maximum(0.34 - t, 0) / 0.34) ** 1.6 * 0.42, (np.maximum(t - 0.34, 0) / 0.66) ** 1.35 * 0.50)
    patch_ = np.clip(fbm(np.stack([np.cos(a_ * 2 * math.pi / k) * 1.6, np.sin(a_ * 2 * math.pi / k) * 1.6, t * 2.4 + seed], 1), 3, seed) + 0.15, 0, 1)
    dim = 1 - (1 - 0.30 * rib) * (1 - low) * (1 - foul * (0.25 + 1.1 * patch_) * 0.8) * (0.45 + 0.55 * glow)
    b.m[:, 2] = np.clip(dim if glow else 1.0, 0, 1)
    # The silk itself: old gold where the light goes through, brown where it is foul, grey red on a dead one.
    warm = np.array([1.08, 0.92, 0.74]) * (1 - low[:, None]) + np.array([0.95, 0.55, 0.30]) * low[:, None]
    b.c = np.clip(warm * (1 - foul * 0.75 * patch_[:, None]), 0, 2) if glow else np.array([0.30, 0.68, 1.75]) * (0.45 + 0.65 * (1 - patch_[:, None]))
    out.append(b)
    for a in np.arange(16) * math.pi / 8:
        P = np.array([(math.cos(a) * p[0] * 0.965, math.sin(a) * p[0] * 0.965, p[1]) for p in pr[::2]])
        out.append(sweep(P, [(-0.011, -0.004), (0.011, -0.004), (0.0, 0.010)], 1.0, up=(math.cos(a), math.sin(a), 0), caps=False, mat='timber_dark'))
    top, bot = -rope - 0.16, -rope - 0.16 - h
    out.append(lathe([(r * 0.55, top - 0.06), (r * 0.60, top - 0.02), (r * 0.60, top + 0.05), (r * 0.44, top + 0.08), (r * 0.34, top + 0.15), (0.05, top + 0.17), (0.0, top + 0.17)], 16, 'timber_dark'))
    out.append(lathe([(0.0, bot - 0.10), (r * 0.40, bot - 0.10), (r * 0.60, bot - 0.05), (r * 0.60, bot + 0.02), (r * 0.55, bot + 0.05)], 16, 'timber_dark'))
    out.append(tube([(0, 0, 0), (0.01, 0, -rope * 0.5), (0, 0, -rope)], 0.02, 5, mat='rope'))
    # Tassels, some thin with age.
    out.append(lathe([(0.0, bot - 0.36), (0.075, bot - 0.32), (0.085, bot - 0.22), (0.05, bot - 0.12), (0.02, bot - 0.10)], 8, 'cloth_red'))
    out.append(lathe([(0.10, bot - 0.98), (0.085, bot - 0.62), (0.055, bot - 0.40), (0.02, bot - 0.35)], 9, 'cloth_red', lambda a, i: 1 + 0.25 * np.sin(a * 4)))
    return join(out)


def candles(seed=0, n=13, spread=0.42):
    """Offering candles burnt down to different heights, run together at the foot. Foot at z = 0."""
    g = rng(seed)
    out = [lathe([(spread * 1.05, 0.0), (spread * 0.95, 0.03), (spread * 0.5, 0.05), (0.0, 0.05)], 12, 'plaster_white', lambda a, i: 1 + 0.12 * np.sin(a * 3 + seed) + 0.08 * np.sin(a * 7))]
    for k in range(n):
        a, q = g.uniform(0, 6.28), spread * math.sqrt(g.random()) * 0.85
        r, h = g.uniform(0.028, 0.055), g.uniform(0.10, 0.46) * (1.15 - 0.6 * q / spread)
        x, y = q * math.cos(a), q * math.sin(a)
        out.append(lathe([(r * 1.25, 0.03), (r, 0.07), (r, h * 0.62)], 7, 'plaster_white').move(x, y, 0))
        out.append(lathe([(r, h * 0.62), (r * 1.04, h - 0.01), (r * 0.7, h + 0.004), (0.0, h - 0.012)], 7, 'paper_lit').move(x, y, 0))
        if g.random() < 0.85:
            out.append(lathe([(0.0, h), (0.013, h + 0.018), (0.010, h + 0.045), (0.0, h + 0.085)], 5, 'ember').move(x, y, 0))
    return join(out)


def bell(seed=0):
    """A wind bell for a roof corner. Hangs from its origin, about 0.7 m."""
    b = lathe([(0.115, -0.46), (0.135, -0.47), (0.130, -0.42), (0.105, -0.34), (0.10, -0.24), (0.085, -0.18), (0.03, -0.155), (0.0, -0.15)], 12, 'bronze', lambda a, i: 1 + (0.06 * np.cos(a * 4) if i < 2 else 0))
    return join([b, tube([(0, 0, 0), (0, 0, -0.16)], 0.012, 4, mat='iron'), tube([(0, 0, -0.2), (0, 0, -0.6)], 0.008, 4, mat='iron'),
                 extrude([(0, 0.08), (0.075, 0), (0, -0.12), (-0.075, 0)], 0.012, 0.003, 'bronze').rot('X', 90).move(0, 0, -0.66)])


def lantern_core(glow=1.0, h=3.0, seed=0):
    """The paper box in a stone lantern: hot at the wick, dark at the corners. Same foot as stone_lantern."""
    zb, bh = 1.88, 0.52
    z = zb + 0.02 + (bh - 0.04) * np.array([0, 0.14, 0.3, 0.5, 0.75, 1.0])
    p = lathe([(0.27, q) for q in z], 18, 'paper_lit', lambda a, i: math.cos(math.pi / 6) / np.cos((a % (math.pi / 3)) - math.pi / 6))
    t = (p.v[:, 2] - zb) / bh
    a = np.arctan2(p.v[:, 1], p.v[:, 0])
    corner = np.abs(np.cos(a * 3)) ** 8
    dim = np.where(t < 0.3, (0.3 - t) * 0.9, np.maximum(t - 0.3, 0) ** 1.2 * 0.75) + 0.25 * corner
    dim = 1 - (1 - np.clip(dim, 0, 1)) * (0.45 + 0.55 * glow) * (1 - 0.25 * np.clip(noise(p.v * 5 + seed, seed), 0, 1))
    p.m[:, 2] = np.clip(dim if glow else 1.0, 0, 1)
    p.dye((1.05, 0.85, 0.62) if glow else (0.24, 0.52, 1.35))
    return p.scale(h / 2.98)


def stone_lantern(seed=0, h=3.0):
    """A stone lantern on a lotus foot, about 3 m. Foot at z = 0; the light sits near z = 2.05 and is a piece of its own
    (lantern_core), so that every one can burn differently."""
    out = []
    hexa = lambda r, z, hh, s, tp=0.0: _prism(6, r, z, hh, s, tp)
    out.append(hexa(0.66, 0.0, 0.24, 1))
    out.append(hexa(0.52, 0.24, 0.16, 2, 0.10))
    pet = lambda a, i: 1 + (0.09 * np.abs(np.cos(a * 4)) if i in (1, 2) else 0)
    out.append(lathe([(0.40, 0.40), (0.46, 0.46), (0.40, 0.56), (0.25, 0.62)], 24, 'carved', pet))
    out.append(lathe([(0.215, 0.60), (0.20, 0.80), (0.19, 1.05), (0.235, 1.09), (0.235, 1.15), (0.19, 1.19), (0.20, 1.45), (0.22, 1.56)], 16, 'carved'))
    out.append(lathe([(0.24, 1.55), (0.42, 1.66), (0.50, 1.78), (0.44, 1.80)], 24, 'carved', pet))
    out.append(hexa(0.50, 1.78, 0.10, 3))
    # The light box: six posts, sills, glowing paper behind.
    zb, bh, rb = 1.88, 0.52, 0.37
    for k in range(6):
        a = math.radians(60 * k)
        out.append(stone((0.11, 0.11, bh), seed + k, 0.5, 0.006, 0.02, mat='carved').rot('Z', 60 * k).move(rb * math.cos(a), rb * math.sin(a), zb + bh / 2))
        a += math.radians(30)
        q = rb * math.cos(math.radians(30))
        for z_, hh in ((zb + 0.05, 0.10), (zb + bh - 0.05, 0.10)):
            out.append(box((0.05, rb * 0.92, hh), 0.01, mat='carved').rot('Z', 60 * k + 30).move(q * math.cos(a), q * math.sin(a), z_))
    # Smoke of many years over the openings, rain stains down the shaft.
    # Roof with lifted corners.
    n = 6
    rows = []
    for t in np.linspace(0, 1, 7):
        a = np.arange(48) * 2 * math.pi / 48
        c = np.abs(((a / (math.pi / 3)) % 1) - 0.0)
        c = np.minimum(c, 1 - c) * 2  # 0 at a corner
        poly = math.cos(math.pi / 6) / np.cos(((a % (math.pi / 3)) - math.pi / 6))
        rad = (0.80 - 0.62 * t) * poly * (1 + 0.10 * (1 - c) ** 3 * (1 - t))
        zz = zb + bh + 0.10 + 0.34 * t ** 0.62 * 1.0 + 0.17 * (1 - c) ** 3 * (1 - t) ** 1.5
        rows.append(np.stack([rad * np.cos(a), rad * np.sin(a), zz], 1))
    low = rows[0] - np.array([0, 0, 0.09])
    inn = low * np.array([0.55, 0.55, 1]) + np.array([0, 0, 0.0])
    inn[:, 2] = zb + bh
    V = np.concatenate([inn, low] + rows)
    ids = np.arange(len(V)).reshape(-1, 48)[:, np.arange(49) % 48]
    p = Part(V, quads(ids.T), None, 'carved')
    p.v += 0.008 * fbm(p.v * 4 + seed, 3, seed)[:, None]
    out.append(p)
    # Ribs run down the hips and roll up at the corners.
    for k in range(6):
        i = k * 8
        P = np.array([r_[i] for r_ in rows[::-1]]) + np.array([0, 0, 0.012])
        d = P[-1] - P[-2]
        P = np.concatenate([P, [P[-1] + d * 0.18 + np.array([0, 0, 0.05])]])
        out.append(sweep(P, [(-0.036, -0.02), (0.036, -0.02), (0.030, 0.032), (-0.030, 0.032)], np.linspace(0.8, 1.25, len(P)), up=(0, 0, 1), mat='carved'))
    zt = zb + bh + 0.42
    out.append(lathe([(0.20, zt), (0.21, zt + 0.05), (0.12, zt + 0.09), (0.10, zt + 0.12), (0.17, zt + 0.20), (0.165, zt + 0.28), (0.08, zt + 0.38), (0.0, zt + 0.46)], 16, 'carved'))
    p = join(out)
    q = p.v
    p.grow(0.30 + 0.55 * fbm(q * 1.7 + seed, 3, seed + 3) + 0.25 * smooth(0.5, 0, q[:, 2]))
    soot = np.exp(-((q[:, 2] - (zb + bh + 0.05)) / 0.16) ** 2) * 0.55
    run = np.clip(noise(np.stack([np.arctan2(q[:, 1], q[:, 0]) * 3.0, q[:, 2] * 0.5, q[:, 2] * 0 + seed], 1), 4), 0, 1) * 0.35
    p.dye(0.78 * (1 - soot - run * (1 - soot))[:, None] * np.array([1.0, 0.98, 0.94]))
    return p.scale(h / 2.98)


def _prism(n, r, z, h, seed, taper=0.0, mat='carved'):
    c = min(0.03, h * 0.25)
    pr = [(r - c, z), (r, z + c), (r - taper, z + h - c), (r - taper - c, z + h), (0, z + h)]
    a = np.arange(n * 4) * 2 * math.pi / (n * 4)
    poly = math.cos(math.pi / n) / np.cos(((a % (2 * math.pi / n)) - math.pi / n))
    V = np.concatenate([np.stack([rr * poly * np.cos(a), rr * poly * np.sin(a), np.full(len(a), zz)], 1) for rr, zz in pr])
    ids = np.arange(len(V)).reshape(len(pr), -1)
    ids = ids[:, np.arange(len(a) + 1) % len(a)]
    p = Part(V, quads(ids.T), None, mat)
    p.v += 0.010 * fbm(p.v * 3 + seed * 2.3, 3, seed)[:, None]
    return p


def rail_post(seed=0, h=1.55, kind=0):
    """A balustrade post with a carved head. Foot at z = 0."""
    s = 0.30
    p = [stone((s, s, h * 0.72), seed, 0.4, 0.010, 0.05, mat='carved').move(0, 0, h * 0.36)]
    z = h * 0.72
    p.append(lathe([(0.17, z - 0.01), (0.19, z + 0.02), (0.17, z + 0.05), (0.12, z + 0.07)], 12, 'carved'))
    if kind == 0:
        p.append(lathe([(0.12, z + 0.06), (0.165, z + 0.12), (0.175, z + 0.24), (0.155, z + 0.34), (0.09, z + 0.41), (0.0, z + 0.44)], 16, 'carved', lambda a, i: 1 + (0.10 * np.cos(a * 6) if 0 < i < 4 else 0)))
    else:
        p.append(lathe([(0.12, z + 0.06), (0.18, z + 0.10), (0.18, z + 0.16), (0.13, z + 0.19), (0.17, z + 0.27), (0.14, z + 0.37), (0.0, z + 0.44)], 12, 'carved'))
    # Sunk panels on the shaft.
    for a in (0, 90, 180, 270):
        p.append(box((s * 0.55, 0.03, h * 0.44), 0.01, mat='carved').move(0, -s / 2 - 0.002, h * 0.38).rot('Z', a))
    q = join(p)
    q.grow(0.25 + 0.6 * fbm(q.v * 2.1 + seed * 1.7, 3, seed + 2))
    return q


def rail_panel(L=1.9, h=1.02, seed=0, state=0):
    """The slab between two posts: a rounded hand rail, cloud-cup balusters, a sunk field. Along x, foot at z = 0.
    state 1: the rail is broken off at one end, 2: only the stump is left."""
    g = rng(seed)
    t = 0.17
    r = Relief(L, h * 0.52, 0.012)
    w2, h2 = L, h * 0.52
    r.border(0.07, 0.022, 0.012)
    for x in (-L * 0.27, 0, L * 0.27):
        r.cloud(x, -0.02, 0.15, g, 0.028, 1 if x < 0 else -1)
    f = r.part(620, 'carved')
    f.rot('X', 90).move(0, -t / 2 + 0.01, h2 / 2)
    core = box((L, t - 0.02, h2), 0.012, seg=(3, 1, 1), grain=0, mat='carved').move(0, 0, h2 / 2)
    rail = sweep([(-L / 2, 0, h - 0.10), (0, 0, h - 0.105), (L / 2, 0, h - 0.10)], [(-0.10, -0.045), (-0.075, -0.075), (0.075, -0.075), (0.10, -0.045), (0.10, 0.045), (0.06, 0.09), (-0.06, 0.09), (-0.10, 0.045)], 1.0, up=(0, 0, 1), mat='carved')
    cup = lathe([(0.05, 0), (0.085, 0.05), (0.09, 0.10), (0.055, 0.16), (0.06, 0.21), (0.15, 0.27), (0.16, 0.33)], 10, 'carved')
    cup.v[:, 1] *= 0.55
    k = (h - 0.17 - h2) / 0.33
    cups = many(cup, np.array([T(x, 0, h2) @ S(1, 1, k) for x in (-L * 0.5 + 0.08, -L * 0.17, L * 0.17, L * 0.5 - 0.08)]))
    p = join([core, f, f.copy().rot('Z', 180), rail, cups])
    if state == 1:
        p = cut(p, [((L * 0.12, 0, h * 0.72), (0.75, 0.12, 0.62)), ((L * 0.40, 0, h * 0.42), (0.35, -0.2, 0.9))])
    elif state == 2:
        p = cut(p, [((-L * 0.05, 0, h * 0.30), (0.25, 0.15, 0.95)), ((-L * 0.36, 0, h * 0.5), (0.5, -0.1, 0.8))])
    p.v += 0.006 * fbm(p.v * 3 + seed, 3, seed)[:, None]
    p.grow(0.28 + 0.6 * fbm(p.v * 1.9 + seed * 1.7, 3, seed + 2))
    return p


def weed(seed=0, h=0.45, mat='grass', n=3):
    """A tuft: crossed cards with the plants' leaf picture, bent over. masks a = how much it moves."""
    g = rng(seed)
    out = []
    for i in range(n):
        w = h * g.uniform(0.8, 1.2)
        a = math.pi * i / n + g.uniform(-0.3, 0.3)
        b = g.uniform(-0.25, 0.25) * h
        z = np.array([0, 0.5, 1.0]) * h
        off = np.array([0, 0.25, 1.0]) * b
        v, uv = [], []
        for k in range(3):
            for s in (-1, 1):
                v.append((math.cos(a) * w * 0.5 * s - math.sin(a) * off[k], math.sin(a) * w * 0.5 * s + math.cos(a) * off[k], z[k]))
                uv.append(((s + 1) / 2, k / 2))
        f = np.array([[0, 1, 3, 2], [2, 3, 5, 4]])
        p = Part(v, f, np.array(uv)[f], mat)
        p.m[:, 3] = np.repeat([0, 0.25, 0.7], 2)
        p.n = np.tile([0, 0, 1.0], (6, 1)) * 0.8 + np.array([0, -0.6, 0])
        p.n = p.n / np.linalg.norm(p.n, axis=1, keepdims=True)
        out.append(p)
    return join(out)


def burner(seed=0):
    """The court's bronze incense burner: a round-bellied ding on three beast legs with a little roofed lid. About 3.7 m, foot at z = 0."""
    out = []
    k = 48
    out.append(_prism(8, 1.65, 0, 0.30, seed, 0.0, 'carved'))
    out.append(_prism(8, 1.35, 0.30, 0.22, seed + 1, 0.05, 'carved'))
    z = 0.52
    prof = [(0.0, 0.62), (0.45, 0.63), (0.80, 0.74), (0.98, 0.98), (1.02, 1.20), (0.96, 1.38), (0.90, 1.46), (0.90, 1.56), (1.08, 1.60), (1.10, 1.68), (0.98, 1.70), (0.94, 1.60), (0.86, 1.30), (0.0, 1.25)]
    body = lathe([(r, z + h) for r, h in prof], k, 'bronze')
    out.append(body)
    # A band of thunder squares and studs round the belly.
    M = [R('Z', a) @ T(0, -1.0, z + 1.08) for a in np.arange(0, 360, 15)]
    m = join([box((0.17, 0.05, 0.17), 0.012, mat='bronze'), box((0.09, 0.09, 0.09), 0.02, mat='bronze')])
    out.append(many(m, np.array(M)))
    for a in (30, 150, 270):
        leg = tube(spline([(0, -0.72, z + 0.95), (0, -1.02, z + 0.70), (0, -0.92, z + 0.36), (0, -1.05, z + 0.0)], 14), np.interp(np.linspace(0, 1, 14), [0, 0.3, 0.7, 1], [0.24, 0.23, 0.12, 0.17]), 10, mat='bronze')
        face = join([lathe([(0.0, 0.14), (0.10, 0.12), (0.17, 0.0)], 10, 'bronze').rot('X', 90).move(x, -1.16, z + zz) for x, zz in ((-0.11, 0.84), (0.11, 0.84), (0.0, 0.66))])
        out.append(join([leg, face]).rot('Z', a))
    for s in (-1, 1):
        P = spline([(s * 0.92, 0, z + 1.55), (s * 1.22, 0, z + 1.75), (s * 1.18, 0, z + 2.15), (s * 0.98, 0, z + 2.18)], 16)
        out.append(sweep(P, [(-0.16, -0.05), (0.16, -0.05), (0.16, 0.05), (-0.16, 0.05)], 1.0, up=(s, 0, 0.1), mat='bronze'))
    # The lid: six posts, a small roof, a flame.
    for a in range(0, 360, 60):
        out.append(tube([(0.62 * math.cos(math.radians(a)), 0.62 * math.sin(math.radians(a)), z + 1.62), (0.60 * math.cos(math.radians(a)), 0.60 * math.sin(math.radians(a)), z + 2.30)], 0.05, 6, mat='bronze'))
    corner = lambda a, i: 1 + (0.14 * np.abs(np.cos(a * 3)) ** 6 if i in (0, 1) else 0)
    rf = lathe([(0.98, z + 2.26), (1.02, z + 2.34), (0.62, z + 2.50), (0.40, z + 2.72), (0.30, z + 2.74), (0.34, z + 2.80), (0.16, z + 2.86), (0.13, z + 2.95), (0.20, z + 3.05), (0.12, z + 3.18), (0.0, z + 3.32)], 36, 'bronze', corner)
    th = np.arctan2(rf.v[:, 1], rf.v[:, 0])
    rf.v[:, 2] += 0.16 * np.abs(np.cos(th * 3)) ** 6 * smooth(0.62, 1.0, np.hypot(rf.v[:, 0], rf.v[:, 1]))
    out.append(rf)
    out.append(lathe([(0.70, z + 1.56), (0.72, z + 1.60), (0.0, z + 1.66)], 24, 'ember'))
    p = join(out)
    return p


def strips(n, seed, L, at, mat='cloth_red'):
    """What the weather has left of the silk: a few ribbons tied at one height."""
    r = np.random.default_rng(seed)
    out = []
    for k in range(n):
        w, h = r.uniform(0.12, 0.26), L * r.uniform(0.5, 1.0)
        t = np.linspace(0, 1, 14)
        a = r.uniform(0, 6.28)
        d = np.array([0.35, 0.94]) + r.normal(0, 0.25, 2)
        ph = r.uniform(0, 6)
        x = d[0] * (0.10 + 0.5 * h * t ** 1.4) + 0.05 * np.sin(t * 9 + ph) + math.cos(a) * 0.24
        y = d[1] * (0.10 + 0.5 * h * t ** 1.4) + 0.05 * np.cos(t * 7 + ph) + math.sin(a) * 0.24
        z = -h * t * 0.86
        V = []
        for s in (-1, 1):
            tw = 0.7 * np.sin(t * 5 + ph)
            ww = w * (1 - 0.55 * t ** 3) * 0.5
            V.append(np.stack([x + s * ww * np.cos(tw), y + s * ww * np.sin(tw), z + s * 0.04 * np.sin(t * 11 + ph)], 1))
        V = np.stack(V)
        p = Part(V.reshape(-1, 3), quads(np.arange(28).reshape(2, 14)), None, mat)
        p.uv = np.stack([np.repeat([[0.0], [w]], 14, 1), np.stack([t * h] * 2)], -1).reshape(-1, 2)[p.f]
        p.m[:, 3] = np.tile(0.9 * t ** 1.3, 2)
        # Weather has taken the red out in places and left dirt; only the ends have worn thin.
        old = 0.5 + 0.5 * noise(np.stack([V[..., 2].reshape(-1) * 2.1, np.repeat([0.0, 0.7], 14) + k, V[..., 2].reshape(-1) * 0], 1), seed + k)
        p.m[:, 2] = 0.05 + 0.4 * np.tile(t, 2) * old
        p.c = (0.42 + 0.45 * old)[:, None] * np.array([1.0, 1.35, 1.30])
        p.v += np.array(at)
        out.append(p)
    return join(out)
