"""Things the bridge and the terrace share: balustrade posts and panels, chains and what pilgrims tie to them, stone
lanterns, flagstones, block walls, boulders, and a tiled roof with everything under and on it."""
import math

import numpy as np

import kit as K
from kit import Geo, R, S, T, TAU, along, frame, noise, rng, smooth, unit


# ---------------------------------------------------------------- balustrade
def post(seed, kind='bud', h=0.98):
    """A squared stone post, foot at z 0, sunk 0.15."""
    r = rng('post', seed)
    g = Geo()
    w = 0.215
    top = h * (0.72 if kind != 'stump' else 0.45)
    v, q, t = K.stone((w, w, top + 0.15), r, b=0.02, inset=0.035, seg=(1, 1, 3), drop=((2, -1),), amount=0.008, chips=1.4, deep=0.05)
    v[:, 2] += (top - 0.15) / 2
    if kind == 'stump':
        v[:, 2] += np.where(v[:, 2] > top - 0.06, 0.09 * noise(v * 9, seed) + 0.25 * v[:, 0], 0)
        return g.add(v, q, t, 'carved')
    g.add(v, q, t, 'carved')
    k = w / 2
    prof = {
        'bud': [(k * 0.72, 0), (k * 0.66, 0.035), (k * 1.0, 0.055), (k * 1.02, 0.085), (k * 0.74, 0.1), (k * 0.92, 0.15), (k * 0.9, 0.2), (k * 0.5, 0.262), (0.004, 0.285)],
        'drum': [(k * 0.8, 0), (k * 0.7, 0.03), (k * 1.05, 0.05), (k * 1.08, 0.12), (k * 1.0, 0.19), (k * 0.7, 0.215), (0.004, 0.22)],
        'ball': [(k * 0.6, 0), (k * 0.55, 0.04), (k * 0.95, 0.085), (k * 1.08, 0.15), (k * 0.95, 0.215), (k * 0.5, 0.262), (0.004, 0.27)],
    }[kind]
    f = (lambda a, i: 1 + 0.07 * math.cos(a * 8) * (3 <= i <= 6)) if kind == 'bud' else None
    v, q, _, _, _ = K.lathe(prof, 12, fn=f)
    v = K.wear(v, (w, w, 0.5), r, 0.013, 0.8, 0.04, 9)
    v[:, 2] += top - 0.004
    return g.add(v, q, None, 'carved')


def panel(seed, kind='whole', length=1.5):
    """A balustrade slab between two posts, x along it: a solid foot with a sunk field, two squat vases, a rail."""
    r = rng('panel', seed)
    g = Geo()
    bits = []
    v, q, t = K.stone((length, 0.12, 0.43), r, b=0.012, inset=0.045, seg=(4, 1, 1), amount=0.006, chips=1.0)
    # The sunk field on both faces.
    f = np.abs(v[:, 1]) > 0.05
    ins = (np.abs(v[:, 0]) < length / 2 - 0.05) & (np.abs(v[:, 2]) < 0.17)
    v[f & ins, 1] *= 0.52
    v[:, 2] += 0.225
    bits.append((v, q, t))
    if kind != 'low':
        for x in (-0.25, 0.25):
            v, q, _, _, _ = K.lathe([(0.075, 0.43), (0.05, 0.46), (0.085, 0.52), (0.07, 0.575), (0.05, 0.6), (0.075, 0.63)], 8)
            v = v * [1.35, 0.62, 1] + [x * length, 0, 0]
            bits.append((K.wear(v, (0.2, 0.2, 0.2), r, 0.006, 0, 0.02, 8), q, None))
        v, q, t = K.stone((length + 0.03, 0.15, 0.13), r, b=0.032, inset=0.02, seg=(3, 1, 1), amount=0.007, chips=0.8)
        v[:, 2] += 0.685
        bits.append((v, q, t))
    if kind == 'broken':
        # The far top corner has gone over the edge.
        cut = 0.30 * length
        out = []
        for v, q, t in bits:
            top = v[:, 2] > 0.43
            x = np.where(top, np.minimum(v[:, 0], cut + 0.10 * noise(v * 11, 2)), v[:, 0])
            dip = smooth(cut - 0.05, length / 2, v[:, 0]) * (~top) * (v[:, 2] > 0.3) * 0.26
            out.append((np.stack([x, v[:, 1], v[:, 2] - dip], 1), q, t))
        bits = out
    for v, q, t in bits:
        g.add(v, q, t, 'carved', tint=1)
    return g


def link_geo(l=0.17, w=0.1, wire=0.0115, around=9, sides=5):
    a = np.arange(around + 1) / around * TAU
    # A stadium: straight sides, round ends.
    x = np.cos(a) * w / 2 + np.sign(np.cos(a)) * 0
    y = np.sin(a) * w / 2 + np.clip(np.sin(a) * 2.2, -1, 1) * (l - w) / 2
    p = np.stack([y, x, a * 0], 1)[:-1]
    n = len(p)
    tan = unit_rows(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    side = np.cross(tan, [0, 0, 1])
    b = np.arange(sides) / sides * TAU
    v = (p[:, None] + (side[:, None] * np.cos(b)[None, :, None] + np.array([0, 0, 1.0]) * np.sin(b)[None, :, None]) * wire).reshape(-1, 3)
    i = np.arange(n * sides).reshape(n, sides)
    j, k = np.roll(i, -1, 1), np.roll(i, -1, 0)
    q = np.stack([i, k, np.roll(k, -1, 1), j], -1).reshape(-1, 4)
    return v, q


def unit_rows(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)


def chain_z(x, length, sag):
    return -sag * (1 - (2 * x / length) ** 2)


def chain(seed, length=1.72, sag=0.16, pitch=0.128):
    """Iron links hanging between x -length/2 and +length/2."""
    r = rng('chain', seed)
    g = Geo()
    n = int(round(length * (1 + 2.6 * (sag / length) ** 2) / pitch))
    xs = np.linspace(-length / 2, length / 2, n + 1)
    pts = np.stack([xs, 0 * xs, chain_z(xs, length, sag)], 1)
    lv, lq = link_geo()
    for i in range(n):
        m = along((pts[i] + pts[i + 1]) / 2, (pts[i] + pts[i + 1]) / 2 + (pts[i + 1] - pts[i])) @ R('X', 90 * (i % 2) + r.normal(0, 14)) @ R('Z', r.normal(0, 5))
        g.add(K.move(lv, m), lq, None, 'iron', tint=1 + r.normal(0, 0.12))
    return g


def strip(seed):
    """A strip of red cloth knotted round a chain at the origin, hanging and lifting towards +y."""
    r = rng('strip', seed)
    g = Geo()
    l, w = r.uniform(0.35, 0.95), r.uniform(0.03, 0.055)
    n = 9
    s = np.linspace(0, 1, n)
    lift = r.uniform(0.35, 1.25)
    ang = -math.pi / 2 + lift * s ** 1.2 + 0.35 * np.sin(s * r.uniform(4, 8) + r.uniform(0, 6)) * s
    step = l / (n - 1)
    y = np.concatenate([[0], np.cumsum(np.cos(ang[1:]) * step)])
    z = np.concatenate([[0], np.cumsum(np.sin(ang[1:]) * step)])
    x = 0.08 * np.sin(s * 3 + r.uniform(0, 6)) * s
    tw = r.normal(0, 1.1) * s + r.uniform(-0.5, 0.5)
    a = np.stack([np.cos(tw), np.sin(tw) * 0.8, 0 * tw], 1) * (w * np.minimum(1, 0.35 + s * 4))[:, None]
    c = np.stack([x, y, z], 1)
    v = np.stack([c - a, c + a * 0.05 + [0, 0.012, 0], c + a], 1)
    if r.random() < 0.6:  # torn end
        v[-1, 0] += [0, 0, 0.05]
        v[-1, 2] += [0, 0.02, 0.09]
    v = v.reshape(-1, 3)
    i = np.arange(n * 3).reshape(n, 3)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([np.tile([0, w, 2 * w], n), np.repeat(s * l, 3)], 1)[q.ravel()].reshape(-1, 4, 2)
    g.add(v, q, None, 'cloth_red', uv)
    g.add(v - [0, 0.003, 0], q[:, ::-1], None, 'cloth_red', uv[:, ::-1])
    v, q, t, uq, ut = K.tube([[0.0, -0.018, 0.03], [0.016, 0, 0.012], [0.0, 0.02, -0.02], [-0.014, 0, 0.004], [0.0, -0.02, 0.028]], 0.013, 5, False)
    return g.add(v, q, t, 'cloth_red', uq, ut)


def lock(seed):
    """An old padlock hanging from a link at the origin."""
    r = rng('lock', seed)
    g = Geo()
    w, h, d = r.uniform(0.055, 0.1), r.uniform(0.05, 0.085), r.uniform(0.022, 0.035)
    m = 'bronze' if r.random() < 0.45 else 'iron'
    if seed % 3 == 0:  # the old kind: a bar with a long hasp
        v, q, t, uq, ut = K.tube([[-w, 0, -0.05], [w, 0, -0.05]], d * 0.8, 8)
        g.add(v, q, t, m)
        v, q, t, uq, ut = K.tube([[-w * 0.8, 0, -0.05], [-w * 0.8, 0, 0], [w * 0.8, 0, 0], [w * 0.8, 0, -0.05]], 0.006, 5, False)
        return g.add(v, q, t, m)
    v, q, t, _, _ = K.rbox((w, d, h), 0.006, 0)
    g.add(v + [0, 0, -h / 2 - 0.03], q, t, m)
    a = np.linspace(0, math.pi, 6)
    p = np.stack([np.cos(a) * w * 0.32, 0 * a, np.sin(a) * w * 0.4 - 0.012], 1)
    p = np.concatenate([[p[0] - [0, 0, 0.03]], p, [p[-1] - [0, 0, 0.03]]])
    v, q, t, _, _ = K.tube(p, 0.0055, 5, False)
    return g.add(v, q, t, m)


# ---------------------------------------------------------------- plants that come out of joints
def root(seed, length=1.4):
    """A tuft of thin roots hanging from the origin, each finding its own way down, a few forking."""
    r = rng('root', seed)
    g = Geo()
    for k in range(int(r.integers(6, 11))):
        l = length * r.uniform(0.25, 1.0) ** 1.3
        n = 8
        s = np.linspace(0, 1, n)
        d = r.normal(0, 0.10, 2) * length
        o = r.uniform(-40, 40, 3)
        w = K.vnoise(np.stack([s * 4 * l, s * 0, s * 0], 1) + o, 4) * 0.13 * (s ** 0.7)[:, None]
        at = r.normal(0, 1, 2) * [0.09, 0.03]
        p = np.stack([d[0] * s ** 0.6 + at[0], d[1] * s ** 0.6 + at[1], -l * s], 1) + w
        t0 = 0.011 * r.uniform(0.6, 1.7)
        v, q, t, uq, ut = K.tube(p, t0 * (1 - 0.85 * s), 4)
        g.add(v, q, t, 'bark_old', uq, ut, tint=r.uniform(0.8, 1.4))
        if r.random() < 0.6:
            f = int(r.integers(2, 5))
            e = r.normal(0, 0.12, 3) * [1, 1, 0] + [0, 0, -0.28 * l]
            v, q, t, uq, ut = K.tube([p[f], p[f] + e * 0.5 + r.normal(0, 0.02, 3), p[f] + e], [t0 * 0.6, t0 * 0.45, 0.002], 4)
            g.add(v, q, t, 'bark_old', uq, ut)
    return g


def tuft(seed, layer='grass', size=0.55):
    """A tuft of grass, or a few fronds, standing on the origin."""
    r = rng('tuft', seed)
    g = Geo()
    names = ('tuft0', 'tuft1', 'tuft2', 'tuft3', 'dry0') if layer == 'grass' else ('frond0', 'frond1', 'frond2', 'frond3')
    n = 3 if layer == 'grass' else 5
    for k in range(n):
        a = k / n * (180 if layer == 'grass' else 360) + r.uniform(-20, 20)
        s = size * r.uniform(0.75, 1.2)
        up = 78 if layer == 'grass' else r.uniform(25, 60)
        m = R('Z', a) @ T(0.03, 0, 0) @ R('Y', -up) @ (np.eye(4) if layer == 'grass' else R('X', r.normal(0, 15)))
        K.spray(g, layer, names[int(r.integers(len(names)))], m, s, r.uniform(0.7, 1.1), '3', curl=-0.25 if layer == 'fern' else -0.12, sway=(0, 0.5))
    return g


def creeper(seed, length):
    """Old ivy over an edge at the origin: a mat of leaves that hugs the stone and strands that hang free in front of
    it. y points out of the face it hangs on."""
    r = rng('creeper', seed)
    g = Geo()
    down = R('X', 90) @ R('Z', -90)      # a spray's length runs down, its face looks along y
    for _ in range(2):
        K.spray(g, 'ivy', f'mat{int(r.integers(2))}', T(r.normal(0, 0.35), r.uniform(0.0, 0.07), r.normal(0.02, 0.08)) @ R('Y', r.uniform(0, 360)) @ down @ R('Y', r.normal(0, 12)), r.uniform(0.7, 1.2), r.uniform(1.1, 1.6), '3', sway=(0, 0.1))
    for k in range(int(r.integers(4, 7))):
        l = length * r.uniform(0.3, 1.0)
        x, y = r.normal(0, 0.32), r.uniform(0.02, 0.10)
        n = max(3, int(l / 0.45))
        s = np.linspace(0, 1, n + 1)
        w = K.vnoise(np.stack([s * 2.2 * l, s * 0 + k, s * 0], 1) + r.uniform(-30, 30, 3), 4) * 0.12 * (s ** 0.7)[:, None]
        p = np.stack([x + 0 * s, y + 0.06 * s, -l * s], 1) + w
        v, q, t, uq, ut = K.tube(p, 0.011 * (1 - 0.7 * s), 3)
        g.add(v, q, t, 'bark_old', uq, ut)
        z = 0.0
        while z < l - 0.25:      # leafy above, bare and thin below
            f = z / l
            i = min(n - 1, int(f * n))
            size = r.uniform(0.9, 1.35) * (1 - 0.35 * f)
            if r.random() < 0.9 - 0.35 * f:
                K.spray(g, 'ivy', f'strand{int(r.integers(4))}', T(*p[i]) @ R('Z', r.normal(0, 38)) @ R('Y', r.normal(0, 9)) @ down, size, r.uniform(1.1, 1.6), '3', curl=r.uniform(-0.15, 0.05), sway=(0.15 + 0.35 * f, 0.3 + 0.6 * f))
            z += size * 0.42
    return g


def streamer(seed):
    """A long red cloth knotted to something at the origin, half lifted by the wind towards +y, frayed at its end."""
    r = rng('streamer', seed)
    g = Geo()
    l, w = r.uniform(1.3, 2.5), r.uniform(0.09, 0.15)
    n = 15
    s = np.linspace(0, 1, n)
    lift = r.uniform(0.55, 1.15)
    ph = r.uniform(0, 6)
    ang = -math.pi / 2 + lift * s ** 0.7 + 0.42 * np.sin(s * r.uniform(6, 9) + ph) * s ** 0.6
    step = l / (n - 1)
    y = np.concatenate([[0], np.cumsum(np.cos(ang[1:]) * step)])
    z = np.concatenate([[0], np.cumsum(np.sin(ang[1:]) * step)])
    x = 0.16 * np.sin(s * 4 + r.uniform(0, 6)) * s
    tw = 0.9 * np.sin(s * r.uniform(2, 4) + r.uniform(0, 6)) * s
    a = np.stack([np.cos(tw), np.sin(tw) * 0.7, np.sin(tw) * 0.5], 1) * (w * np.minimum(1, 0.25 + s * 3))[:, None]
    c = np.stack([x, y, z], 1)
    v = np.stack([c - a, c - a * 0.33 + [0, 0.02, 0.01], c + a * 0.33 - [0, 0.015, 0], c + a], 1)
    v[-1] += np.array([[0, 0, 0.16], [0, 0, -0.02], [0, 0.02, 0.09], [0, 0, 0.0]])
    v = v.reshape(-1, 3)
    i = np.arange(n * 4).reshape(n, 4)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([np.tile(np.linspace(0, 2 * w, 4), n), np.repeat(s * l, 4)], 1)[q.ravel()].reshape(-1, 4, 2)
    g.add(v, q, None, 'cloth_red', uv, soak=np.repeat(s, 4) * 0.9)
    v, q, t, uq, ut = K.tube([[0.0, -0.03, 0.05], [0.03, 0, 0.02], [0.0, 0.03, -0.03], [-0.025, 0, 0.006], [0.0, -0.03, 0.045]], 0.022, 5, False)
    return g.add(v, q, t, 'cloth_red', uq, ut)


def paper_lantern():
    """A paper lantern, its middle at the origin, on an iron hook 0.95 up."""
    g = Geo()
    prof = [(0.10, -0.30), (0.21, -0.25), (0.275, -0.12), (0.285, 0.0), (0.275, 0.12), (0.21, 0.25), (0.10, 0.30)]
    v, q, _, uv, _ = K.lathe(prof, 16, fn=lambda a, i: 1 + 0.03 * math.cos(a * 16))
    g.add(v, q, None, 'paper_lit', uv)
    for z in (-0.32, 0.32):
        v, q, t, _, _ = K.rbox((0.22, 0.22, 0.05), 0.01, 0)
        g.add(v + [0, 0, z], q, t, 'timber_dark')
    v, q, t, _, _ = K.tube([[0, 0, 0.33], [0, 0, 0.95]], 0.009, 5)
    g.add(v, q, t, 'iron')
    v, q, _, _, _ = K.lathe([(0.0, -0.75), (0.035, -0.74), (0.03, -0.46), (0.012, -0.42), (0.012, -0.33)], 8)
    return g.add(v, q, None, 'cloth_red')


# ---------------------------------------------------------------- stone lantern
def lantern(seed, h=2.3, lit=True):
    """A stone lantern, foot at z 0: plinth, octagonal shaft, lotus table, fire box with four windows, heavy cap."""
    r = rng('lantern', seed)
    g = Geo()
    k = h / 2.3
    tn = K.tone(r, 0.06)

    def turned(prof, sides, start=0.0, fn=None, amount=0.008):
        v, q, _, _, _ = K.lathe(prof, sides, start, fn=fn)
        g.add(K.wear(v, (0.8, 0.8, 1), r, amount, 1.2, 0.05, 6), q, None, 'carved', tint=tn)
    v, q, t = K.stone((0.86, 0.86, 0.42), r, b=0.03, seg=(2, 2, 1), chips=2, deep=0.07)
    g.add(v + [0, 0, 0.05], q, t, 'carved', tint=tn)
    lot = lambda a, i: 1 + 0.06 * abs(math.cos(a * 4)) * (i in (2, 3))
    turned([(0.36, 0.25), (0.37, 0.30), (0.33, 0.36), (0.22, 0.42), (0.17, 0.46), (0.155, 0.50), (0.15, 0.78), (0.165, 0.82), (0.165, 0.86), (0.15, 0.90), (0.145, 1.16), (0.17, 1.20)], 16, fn=lambda a, i: 1 + 0.05 * abs(math.cos(a * 4)) * (i < 4))
    turned([(0.17, 1.19), (0.26, 1.25), (0.36, 1.32), (0.375, 1.37), (0.35, 1.40), (0.0, 1.405)], 16, fn=lambda a, i: 1 + 0.06 * abs(math.cos(a * 4)) * (i in (1, 2)))
    # The fire box: four corner posts, a sill and a head, so the light sits inside.
    for sx in (-1, 1):
        for sy in (-1, 1):
            v, q, t = K.stone((0.1, 0.1, 0.38), r, b=0.01, inset=0.02, amount=0.004, chips=0.5, deep=0.03)
            g.add(v + [sx * 0.19, sy * 0.19, 1.59], q, t, 'carved', tint=tn)
    v, q, t = K.stone((0.5, 0.5, 0.05), r, b=0.01, inset=0.03, amount=0.004, chips=0)
    g.add(v + [0, 0, 1.79], q, t, 'carved', tint=tn)
    # A four-sided cap whose corners lift.
    n = 7
    a = np.arange(4 * n) / (4 * n) * TAU + math.pi / 4
    c = np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a)))
    corner = np.clip((1 / c - 1) / 0.414, 0, 1)
    rings = []
    for rad, z, lift in ((0.30, 1.80, 0), (0.47, 1.83, 0.09), (0.485, 1.875, 0.1), (0.40, 1.93, 0.06), (0.25, 2.03, 0.02), (0.13, 2.10, 0), (0.10, 2.12, 0)):
        rings.append(np.stack([np.cos(a) / c * rad, np.sin(a) / c * rad, z + lift * corner ** 2], 1))
    m = 4 * n
    v = np.concatenate(rings)
    i = np.arange(len(v)).reshape(-1, m)
    j = np.roll(i, -1, 1)
    g.add(K.wear(v, (0.9, 0.9, 0.3), r, 0.01, 2, 0.06, 5), np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4), None, 'carved', tint=tn)
    turned([(0.10, 2.11), (0.075, 2.14), (0.10, 2.18), (0.105, 2.22), (0.06, 2.27), (0.003, 2.33)], 10)
    if lit:
        v, q, t, _, _ = K.rbox((0.26, 0.26, 0.3), 0.02, 0)
        g.add(v + [0, 0, 1.58], q, t, 'paper_lit')
    for i in range(len(g.v)):
        g.v[i] = g.v[i] * k
    return g


# ---------------------------------------------------------------- stones
def boulder(seed, size=1.0, flat=0.62, res=10, rough=0.22):
    """A weathered rock about size wide, its middle at the origin."""
    r = rng('boulder', seed)
    n = res
    lines = np.linspace(-1, 1, n + 1)
    vs, qs, k = [], [], 0
    for a in range(3):
        for s in (-1, 1):
            U, W = np.meshgrid(lines, lines, indexing='ij')
            p = np.zeros((U.size, 3))
            p[:, a], p[:, (a + 1) % 3], p[:, (a + 2) % 3] = s, U.ravel(), W.ravel()
            i = np.arange(U.size).reshape(U.shape) + k
            q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            vs.append(p)
            qs.append(q if s > 0 else q[:, ::-1])
            k += U.size
    v, q = np.concatenate(vs), np.concatenate(qs)
    _, first, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True)
    v, q = v[first], inv.reshape(-1)[q]
    d = v / np.linalg.norm(v, axis=1, keepdims=True)
    # Between a box and a ball, then split by a few flat breaks.
    v = d * (1 / np.max(np.abs(d), axis=1, keepdims=True)) ** 0.55
    o = r.uniform(-30, 30, 3)
    v = v * (1 + rough * K.fbm(d * 1.3 + o, seed, 3)[:, None])
    for _ in range(int(r.integers(5, 9))):
        nn = unit(r.normal(0, 1, 3) * [1, 1, 0.8])
        h = r.uniform(0.62, 0.95)
        over = np.maximum(v @ nn - h, 0)
        v = v - np.outer(over * 0.9, nn)
    v = v + d * (0.045 * K.fbm(d * 5 + o, seed + 7, 3))[:, None]
    v = v * [size / 2 * r.uniform(0.95, 1.15), size / 2 * r.uniform(0.7, 0.95), size / 2 * flat]
    return Geo().add(v, q, None, 'boulder')


def clip_poly(p, n, d):
    """Keeps the part of a convex outline where p.n <= d."""
    s = p @ n - d
    out = []
    for i in range(len(p)):
        j = (i + 1) % len(p)
        if s[i] <= 0:
            out.append(p[i])
        if (s[i] < 0) != (s[j] < 0) and abs(s[i] - s[j]) > 1e-12:
            out.append(p[i] + (p[j] - p[i]) * (s[i] / (s[i] - s[j])))
    return np.array(out) if len(out) else np.zeros((0, 2))


def cells(pts, reach):
    """The outline round each point that is nearer to it than to any other."""
    pts = np.asarray(pts, float)
    out = []
    for i, p in enumerate(pts):
        d = np.linalg.norm(pts - p, axis=1)
        near = np.argsort(d)[1:22]
        c = p + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * reach
        for j in near:
            if d[j] > reach * 2.9 or not len(c):
                break
            n = (pts[j] - p) / d[j]
            c = clip_poly(c, n, n @ (pts[j] + p) / 2)
        out.append(c)
    return out


def tidy(p, least=0.1):
    """Drops outline corners closer together than least."""
    keep = [p[0]]
    for x in p[1:]:
        if np.linalg.norm(x - keep[-1]) > least:
            keep.append(x)
    while len(keep) > 3 and np.linalg.norm(keep[0] - keep[-1]) < least:
        keep.pop()
    return np.array(keep)


def scatter(r, box, step, jitter=0.42):
    """Jittered points in a box, brick-wise so no rows show."""
    x0, y0, x1, y1 = box
    xs, ys = np.arange(x0, x1, step), np.arange(y0, y1, step * 0.88)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    X = X + (np.arange(len(ys)) % 2) * step / 2
    p = np.stack([X.ravel(), Y.ravel()], 1)
    return p + r.uniform(-jitter, jitter, p.shape) * step


def strewn(r, box, near, far):
    """Points no two of which are closer than a distance that itself changes from place to place, so big stones lie
    among small ones."""
    x0, y0, x1, y1 = box
    cell = near
    grid, out = {}, []
    for p in r.uniform([x0, y0], [x1, y1], (int((x1 - x0) * (y1 - y0) / near ** 2 * 9), 2)):
        d = near + (far - near) * r.random() ** 1.6
        i, j = int((p[0] - x0) / cell), int((p[1] - y0) / cell)
        k = int(math.ceil(far / cell))
        if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > (max(d, q[2]) * 0.5 + min(d, q[2]) * 0.5) ** 2 for a in range(i - k, i + k + 1) for b in range(j - k, j + k + 1) for q in grid.get((a, b), ())):
            grid.setdefault((i, j), []).append((p[0], p[1], d))
            out.append(p)
    return np.array(out)


def courses(g, r, edges, hole, z, row=(0.5, 0.78), long=(0.8, 1.7), gap=0.012, mat='paving', settle=0.012, lost=0.012, grown=0.0):
    """Long slabs in rows inside a convex outline, given as [(normal, distance)] in xy. hole(p) is true where
    something else covers the floor. grown is how much has taken root along their edges."""
    lim = max(d for _, d in edges) * 1.3
    y = -lim + r.uniform(0, 0.3)
    while y < lim:
        h = r.uniform(*row)
        x = -lim - r.uniform(0, 1)
        while x < lim:
            l = r.uniform(*long)
            c = np.array([[x, y], [x + l, y], [x + l, y + h], [x, y + h]]) + r.normal(0, 0.006, (4, 2))
            for n, d in edges:
                if len(c):
                    c = clip_poly(c, np.asarray(n, float), d)
            x += l
            if len(c) < 3:
                continue
            c = tidy(c, 0.09)
            if len(c) < 3 or hole(c.mean(0)) or r.random() < lost:
                continue
            m = c.mean(0)
            k = np.linalg.norm(c - m, axis=1, keepdims=True)
            if k.min() < 0.12:
                continue
            c = m + (c - m) * (1 - gap * r.uniform(0.6, 1.8) / k)
            top = z(m) + r.normal(0, settle)
            v, q, t = K.slab(c, top - 0.05, top, b=r.uniform(0.012, 0.028), inset=0.13 if grown else 0, r=r, amount=0.006, bedded=True)
            if grown:
                v[len(c):, 2] += (v[len(c):, :2] - m) @ r.normal(0, 0.012, 2)
            g.add(v, q, t, mat, tint=K.tone(r, 0.12, 0.035), grow=rims(v, len(c), 2, grown))
        y += h


def rims(v, n, outer, amount):
    """Growth on a slab: heavy and broken along its edge, gone towards its middle."""
    if not amount:
        return 0.0
    e = np.clip(0.75 + 0.6 * noise(v * [2.1, 2.1, 0] + 5.3, 81), 0, 1) * amount
    k = np.zeros(len(v))
    k[:outer * n] = 1.0
    k[outer * n:-1] = 0.35
    return e * k


def flags(g, r, pts, keep, reach, ground, gap=0.03, thick=0.3, top=0.05, mat='paving', least=0.16, settle=0.02, tilt=0.012, grown=0.0, tint=1.0):
    """Lays irregular flagstones round pts. keep(p) is the chance a stone is still there, ground(xy) the height.
    Returns the outlines of the stones it laid."""
    laid = []
    for p, c in zip(pts, cells(pts, reach)):
        if len(c) < 3 or r.random() > keep(p):
            continue
        c = tidy(c, least)
        if len(c) < 3:
            continue
        m = c.mean(0)
        l = np.linalg.norm(c - m, axis=1, keepdims=True)
        c = m + (c - m) * np.maximum(0.3, 1 - gap * r.uniform(0.7, 2.2) / np.maximum(l, 0.05)) + r.normal(0, 0.014, c.shape)
        z = float(ground(m[None])[0]) + top + r.normal(0, settle)
        v, q, t = K.slab(c, z - thick, z, b=r.uniform(0.014, 0.035), inset=0.13 if grown else 0, r=r, amount=0.007)
        v[len(c):, 2] += (v[len(c):, :2] - m) @ r.normal(0, tilt, 2)
        g.add(v, q, t, mat, tint=K.tone(r, 0.12, 0.035) * tint, grow=rims(v, len(c), 3, grown))
        laid.append(c)
    return laid


def stones(bank):
    """The shared blocks of laid walls: x along the wall, y out of it, z up."""
    hid = [(1, -1), (0, -1), (0, 1), (2, -1), (2, 1)]
    bank.make('face', (1.0, 0.4, 0.44), 9, 'step', cell=0.17, edge=0.026, chip=0.10, rough=0.02, drop=hid)
    bank.make('cap', (1.0, 0.4, 0.44), 3, 'step', cell=0.17, edge=0.03, chip=0.13, rough=0.02, drop=[(1, -1), (2, -1)])


def wall(bank, bed, r, m, width, height, course=0.42, long=(0.6, 1.25), depth=0.4, batter=0.06, gap=0.012, top_drop=0.0):
    """A face of laid blocks. m puts wall space (x along it, y out of it, z up) into the world; width may be a
    function of the height. Blocks stand out or in by a centimetre or two, some are missing. bed is the Geo that
    takes the dark surface behind the joints."""
    z = 0.0
    while z < height - 0.1:
        h = min(course * r.uniform(0.82, 1.2), height - z)
        if height - z - h < 0.2:
            h = height - z
        w = width(z) if callable(width) else width
        last = z + h > height - 0.02
        x = -w / 2
        while x < w / 2 - 0.02:
            l = r.uniform(*long)
            if w / 2 - (x + l) < long[0] * 0.55:
                l = w / 2 - x
            if not (r.random() < 0.012 or (last and r.random() < top_drop)):
                at = T(x + l / 2, r.normal(0, 0.012) - batter * (z + h / 2) - depth / 2, z + h / 2) @ R('Y', r.normal(0, 0.5)) @ R('Z', r.normal(0, 0.8))
                bank.put('cap' if last else 'face', m @ at, (l - gap, depth, h - gap), r, K.tone(r, 0.12, 0.04))
            x += l
        z += h
    w0, w1 = (width(0), width(height)) if callable(width) else (width, width)
    b = np.array([[-w0 / 2, -0.06, -0.05], [w0 / 2, -0.06, -0.05], [w1 / 2, -0.06 - batter * height, height - 0.06], [-w1 / 2, -0.06 - batter * height, height - 0.06]])
    bed.add(K.move(b, m), [[0, 1, 2, 3] if np.linalg.det(m[:3, :3]) < 0 else [3, 2, 1, 0]], None, 'soil', tint=0.6)


# ---------------------------------------------------------------- roof
class Roof:
    """A tiled roof over a convex plan. corners: the eave corners, counter-clockwise. Each side climbs towards the
    middle: depth[i] metres inward to where it ends, height rise at the top. gable > 0 makes the short sides stop
    there and leaves an upright gable (a hip-and-gable roof)."""

    def __init__(self, corners, z, rise, depth, seed=1, lift=0.5, push=0.22, curve=0.42, gable=None, sag=0.0, reach=None):
        self.c = np.asarray(corners, float)
        self.n = len(self.c)
        self.z, self.rise, self.depth = z, rise, list(depth)
        self.lift, self.push, self.curve, self.gable, self.sag = lift, push, curve, gable, sag
        self.full = max(self.depth)
        self.seed = seed
        self.reach = reach or 2.4
        self.side = []
        for i in range(self.n):
            a, b = self.c[i], self.c[(i + 1) % self.n]
            u = unit(b - a)
            pre = unit(self.c[i - 1] - a)
            nxt = unit(self.c[(i + 2) % self.n] - b)
            ha = math.acos(np.clip(np.dot(u, pre), -1, 1)) / 2
            hb = math.acos(np.clip(np.dot(-u, nxt), -1, 1)) / 2
            self.side.append(dict(a=a, u=u, n=np.array([-u[1], u[0]]), len=np.linalg.norm(b - a), ka=math.tan(ha), kb=math.tan(hb)))

    def top_of(self, i, u):
        """How far inward side i reaches at u metres from its first corner."""
        s = self.side[i]
        hip = np.minimum(u * s['ka'], (s['len'] - u) * s['kb'])
        if self.gable is None:
            return np.minimum(hip, self.depth[i])
        if self.depth[i] < self.full - 1e-6:
            return np.minimum(hip, self.gable)
        return np.where(hip < self.gable, hip, self.full)

    def at(self, i, u, v):
        """Points on side i: u along the eave, v inward."""
        s = self.side[i]
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        t = v / self.full
        z = self.z + self.rise * ((1 - self.curve) * t + self.curve * t * np.abs(t))
        d = np.minimum(u, s['len'] - u)
        near = np.clip(1 - d / self.reach, 0, 1.3) ** 2.2
        low = np.clip(1 - v / (self.reach * 1.1), 0, 1.15) ** 1.4
        z = z + self.lift * near * low
        out = self.push * near * low
        xy = s['a'] + s['u'] * u[..., None] + s['n'] * (v - out)[..., None]
        # Corners also reach outward along the eave.
        sg = np.where(u < s['len'] / 2, -1, 1)
        xy = xy + s['u'] * (sg * out * 0.5)[..., None]
        p = np.stack([xy[..., 0], xy[..., 1], z], -1)
        q = p.reshape(-1, 3)
        dip = 0.035 * noise(q * [0.55, 0.55, 0] + self.seed, self.seed) + 0.018 * noise(q * [1.7, 1.7, 0] + self.seed, self.seed + 1)
        q[:, 2] += dip
        if self.sag:
            m = self.c.mean(0)
            q[:, 2] -= self.sag * np.exp(-((q[:, 0] - m[0]) ** 2 + (q[:, 1] - m[1]) ** 2) / (0.35 * self.reach + 1.2) ** 2) * smooth(0.2, 1, v.ravel() / self.full)
        return p

    def frame_at(self, i, u, v, e=0.05):
        """x along the eave, y up the slope, z out of the roof."""
        o = self.at(i, u, v)
        y = unit(self.at(i, u, v + e) - self.at(i, u, v - e))
        x = unit(self.at(i, u + e, v) - self.at(i, u - e, v))
        z = unit(np.cross(x, y))
        return frame(o, np.cross(y, z), y, z)


def cover_tile(seed, mat='tile_glaze', length=0.36, rad=0.082):
    """A half-round cover tile lying along y, its lip at -y."""
    r = rng('tile', seed)
    n = 7
    a = np.linspace(0.02, math.pi - 0.02, n)
    rings = []
    for y, k in ((-0.5, 1.03), (-0.485, 1.05), (0.0, 1.0), (0.5, 0.94)):
        rings.append(np.stack([np.cos(a) * rad * k, a * 0 + y * length, np.sin(a) * rad * k * 0.96], 1))
    inner = np.stack([np.cos(a) * rad * 0.82, a * 0 - 0.5 * length, np.sin(a) * rad * 0.78], 1)
    v = np.concatenate([inner] + rings)
    v = v + K.vnoise(v * 7 + r.uniform(-20, 20, 3), seed) * 0.0045
    if r.random() < 0.35:  # a bite out of the lip
        c = r.uniform(0.6, 2.5)
        w = np.exp(-((np.tile(a, 5) - c) / 0.45) ** 2) * (np.repeat([1, 1, 1, 0, 0], n))
        v[:, 1] += w * r.uniform(0.02, 0.06)
    i = np.arange(len(v)).reshape(-1, n)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    return Geo().add(v, q[:, ::-1] if np.cross(v[q[7, 2]] - v[q[7, 0]], v[q[7, 3]] - v[q[7, 1]]) @ (v[q[7, 0]] - [0, v[q[7, 0], 1], 0]) < 0 else q, None, mat)


def pan_tile(seed, w=0.25, length=0.34, mat='tile_glaze'):
    """The hollow tile between two cover rows, lying along y, lip at -y."""
    r = rng('pan', seed)
    x = np.array([-0.5, -0.24, 0.24, 0.5]) * w
    z = np.array([0.048, 0.006, 0.006, 0.048])
    rows = [np.stack([x, x * 0 + y * length, z + dz], 1) for y, dz in ((-0.5, -0.022), (-0.5, 0.0), (0.5, 0.0))]
    v = np.concatenate(rows) + r.normal(0, 0.002, (12, 3))
    if r.random() < 0.5:
        v[4 + int(r.integers(1, 3)), 1] += 0.04
    i = np.arange(12).reshape(3, 4)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return Geo().add(v, q, None, mat)


def eave_disc(rad=0.088):
    """The round end of the lowest cover tile, facing -y, a boss in a ring."""
    prof = [(rad, 0.03), (rad, -0.012), (rad * 0.9, -0.02), (rad * 0.76, -0.018), (rad * 0.72, -0.007), (rad * 0.42, -0.007), (rad * 0.34, -0.016), (0.002, -0.022)]
    v, q, _, _, _ = K.lathe(prof, 14)
    v = v[:, [0, 2, 1]]
    return Geo().add(v, q, None, 'tile_glaze')


def drip(w=0.2):
    """The lobed drip plate at the end of a pan, facing -y."""
    p = np.array([[-0.5, 0.02], [-0.42, -0.22], [-0.24, -0.34], [-0.13, -0.5], [0, -0.62], [0.13, -0.5], [0.24, -0.34], [0.42, -0.22], [0.5, 0.02], [0.25, -0.06], [0, -0.09], [-0.25, -0.06]]) * w
    n = len(p)
    f = np.stack([p[:, 0], p[:, 0] * 0 - 0.012, p[:, 1]], 1)
    b = f + [0, 0.02, 0]
    m = np.array([[0, -0.018, -0.26 * w]])
    v = np.concatenate([f, b, m])
    i = np.arange(n)
    j = np.roll(i, -1)
    t = np.stack([i, j, i * 0 + 2 * n], 1)
    q = np.stack([i, i + n, j + n, j], 1)
    return Geo().add(v, q, t, 'tile_glaze')


def sweep(g, path, sect, mat, up=(0, 0, 1), tint=1.0, jit=None, uvs=False):
    """Pushes a closed outline (x across, y up) along a path; ends closed."""
    p = np.asarray(path, float)
    s = np.asarray(sect, float)
    n, k = len(p), len(s)
    tan = unit_rows(np.gradient(p, axis=0))
    side = unit_rows(np.cross(tan, up))
    top = np.cross(side, tan)
    sc = np.ones((n, 2)) if jit is None else jit
    v = p[:, None] + side[:, None] * (s[None, :, :1] * sc[:, None, :1]) + top[:, None] * (s[None, :, 1:] * sc[:, None, 1:])
    v = np.concatenate([v.reshape(-1, 3), v[0].mean(0)[None], v[-1].mean(0)[None]])
    i = np.arange(n * k).reshape(n, k)
    j = np.roll(i, -1, 1)
    q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
    t = np.concatenate([np.stack([j[0], i[0], i[0] * 0 + n * k], 1), np.stack([i[-1], j[-1], i[-1] * 0 + n * k + 1], 1)])
    # Outline given counter-clockwise seen from behind: check one face and turn all if needed.
    c = v[i[0]].mean(0)
    f = q[0]
    nn = np.cross(v[f[2]] - v[f[0]], v[f[3]] - v[f[1]])
    if nn @ (v[f].mean(0) - (p[0] + p[1]) / 2 - top[0] * s[:, 1].mean()) < 0:
        q, t = q[:, ::-1], t[:, ::-1]
    uv = None
    if uvs:
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        e = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([s, s[:1]]), axis=0), axis=1))])
        w = np.zeros((n - 1, k, 4, 2))
        w[..., 0, 0] = w[..., 3, 0] = e[:-1]
        w[..., 1, 0] = w[..., 2, 0] = e[1:]
        w[..., 0, 1] = w[..., 1, 1] = d[:-1, None]
        w[..., 2, 1] = w[..., 3, 1] = d[1:, None]
        uv = w.reshape(-1, 4, 2)
        if q[0][0] != i[0][0]:
            uv = uv[:, ::-1]
    g.add(v, q, t, mat, uv, None, tint=tint)


RIDGE = [(-0.15, -0.06), (0.15, -0.06), (0.15, 0.04), (0.10, 0.06), (0.10, 0.12), (0.135, 0.135), (0.135, 0.19), (0.095, 0.21), (0.085, 0.29), (0.05, 0.345), (0, 0.362), (-0.05, 0.345), (-0.085, 0.29), (-0.095, 0.21), (-0.135, 0.19), (-0.135, 0.135), (-0.10, 0.12), (-0.10, 0.06), (-0.15, 0.04)]


def ridge_beast(seed):
    """A small crouching beast, worn to a lump with ears and a tail. Faces -y."""
    r = rng('beast', seed)
    g = Geo()
    prof = [(0.055, 0), (0.06, 0.03), (0.045, 0.08), (0.055, 0.14), (0.045, 0.19), (0.03, 0.22), (0.045, 0.26), (0.05, 0.30), (0.035, 0.345), (0.002, 0.36)]
    v, q, _, _, _ = K.lathe(prof, 9)
    v[:, 1] = v[:, 1] * 1.3 + np.where(v[:, 2] < 0.15, 0.045, -0.02 - (v[:, 2] - 0.2) * 0.25)
    g.add(K.wear(v, (0.1, 0.1, 0.3), r, 0.008, 0, 0.02, 14), q, None, 'tile_glaze')
    v, q, t, _, _ = K.tube([[0, 0.09, 0.03], [0, 0.14, 0.1], [0, 0.13, 0.2], [0, 0.10, 0.25]], [0.022, 0.024, 0.018, 0.005], 6)
    return g.add(v, q, t, 'tile_glaze')


def ridge_end(seed, h=0.9):
    """The fish-dragon at the end of a ridge: jaws shut on the ridge, body rearing up, tail curling back in over it,
    fins down its back. Lies in the xz plane, faces +x inward."""
    r = rng('ridge_end', seed)
    g = Geo()

    def body(pts, rad, sides=10, sq=(0.62, 1.0), tint=1.0):
        # squash is across the plane (y) and in it
        v, q, t, uq, ut = K.tube(np.array(pts, float) * h, np.array(rad) * h, sides, squash=sq)
        g.add(v + K.vnoise(v * 7 + seed, 3) * 0.012 * h, q, t, 'tile_glaze', tint=tint)
    u = np.linspace(0, 1, 15)
    c = np.array([[0.02, 0, -0.05], [-0.06, 0, 0.12], [-0.10, 0, 0.32], [-0.08, 0, 0.52], [0.0, 0, 0.72], [0.14, 0, 0.85], [0.30, 0, 0.86], [0.38, 0, 0.75], [0.33, 0, 0.65], [0.25, 0, 0.67]])
    k = np.linspace(0, 1, len(c))
    path = np.stack([np.interp(u, k, c[:, i]) for i in range(3)], 1)
    body(path, np.interp(u, [0, 0.25, 0.5, 0.75, 1], [0.24, 0.215, 0.155, 0.10, 0.045]), 12)
    # Upper jaw, lower jaw, brow, a horn swept back.
    body([[-0.02, 0, 0.26], [0.16, 0, 0.32], [0.34, 0, 0.28], [0.44, 0, 0.33]], [0.13, 0.12, 0.085, 0.05], 9, (0.9, 0.8))
    body([[0.0, 0, 0.03], [0.18, 0, 0.02], [0.33, 0, 0.06]], [0.12, 0.09, 0.04], 8, (0.9, 0.7))
    for s in (-1, 1):
        body([[0.06, s * 0.10, 0.37], [0.13, s * 0.13, 0.40], [0.20, s * 0.11, 0.38]], [0.035, 0.055, 0.03], 7, (1, 1))
        body([[0.0, s * 0.09, 0.40], [-0.14, s * 0.13, 0.50], [-0.30, s * 0.14, 0.52]], [0.045, 0.035, 0.006], 6, (1, 1))
        for x in (0.20, 0.29, 0.37):
            body([[x, s * 0.06, 0.24], [x + 0.01, s * 0.055, 0.15]], [0.022, 0.004], 5, (1, 1), 1.3)
        # Scrolls on the flank.
        a = np.linspace(0, 1.6 * TAU, 14)
        rr = 0.11 * (1 - 0.78 * a / a[-1])
        body(np.stack([-0.07 + np.cos(a) * rr, a * 0 + s * (0.115 - 0.01 * a / a[-1]), 0.20 + np.sin(a) * rr], 1), np.full(14, 0.017), 5, (1, 1))
    # Fins: blades from the outer side of the back.
    n = np.gradient(path, axis=0)
    for i in range(1, 12):
        t = unit(n[i])
        o = np.array([-t[2], 0, t[0]])
        rad = np.interp(u[i], [0, 0.25, 0.5, 0.75, 1], [0.24, 0.215, 0.155, 0.10, 0.045])
        b = path[i] + o * rad * 0.8
        hh = 0.15 - 0.006 * i
        v = np.array([b - t * 0.055 - [0, 0.022, 0], b - t * 0.055 + [0, 0.022, 0], b + t * 0.055 + [0, 0.022, 0], b + t * 0.055 - [0, 0.022, 0], b + o * hh - t * 0.09]) * h
        tr = np.array([[0, 3, 4], [1, 0, 4], [2, 1, 4], [3, 2, 4]])
        if np.cross(v[3] - v[0], v[4] - v[0]) @ np.array([0, -1, 0]) < 0:
            tr = tr[:, ::-1]
        g.add(v, None, tr, 'tile_glaze')
    v, q, t = K.stone((0.44 * h, 0.30 * h, 0.12 * h), r, b=0.02, inset=0.03, amount=0.006, chips=0.5, deep=0.03)
    return g.add(v + [0.02 * h, 0, -0.05 * h], q, t, 'tile_glaze')


def lay_roof(rf, c, name, tiles, pitch=0.25, step=0.29, gone=0.025, slip=0.03, tint=(1, 1, 1), bald=(), beasts=3, noend=()):
    """Puts tiles, eave ends, ridges and the boards under them on a Roof. tiles holds the shared meshes."""
    r = rng(name, rf.seed)
    n_cov = 0
    for i, s in enumerate(rf.side):
        rows = int(round(s['len'] / pitch))
        du = s['len'] / rows
        for j in range(rows + 1):
            # Cover rows stand on the joints between pans; pans lie between them.
            u = j * du
            if 0 < j < rows:
                top = float(rf.top_of(i, u)) - 0.10
                k = 0
                v = 0.05
                while v < top:
                    p = rf.at(i, u, v)
                    out = any(np.linalg.norm(p[:2] - np.array(b[:2])) < b[2] * (1 + 0.35 * r.uniform(-1, 1)) for b in bald)
                    if not out and r.random() > gone:
                        m = rf.frame_at(i, u, v + 0.02)
                        dz = 0.052
                        if r.random() < slip:
                            m = m @ T(r.normal(0, 0.02), -r.uniform(0.02, 0.09), 0.012) @ R('Z', r.normal(0, 9))
                        m = m @ T(r.normal(0, 0.005), r.normal(0, 0.008), dz) @ R('X', -1.7 + r.normal(0, 0.8)) @ R('Z', r.normal(0, 1.6))
                        K.put(tiles['cover'][int(r.integers(len(tiles['cover'])))], f'{name}.tile', c, m, K.tone(r, 0.24, 0.07) * tint * 1.12)
                        n_cov += 1
                    if k == 0 and r.random() > 0.05:
                        m = rf.frame_at(i, u, v - step * 0.5) @ T(0, -0.02, 0.045) @ R('Z', r.normal(0, 3)) @ R('Y', r.uniform(0, 360))
                        K.put(tiles['disc'], f'{name}.disc', c, m, K.tone(r, 0.15, 0.05) * tint)
                    v += step
                    k += 1
            if j < rows:
                u = (j + 0.5) * du
                # A pan reaches the hip where its nearer edge does.
                top = float(max(rf.top_of(i, u - du * 0.5), rf.top_of(i, u + du * 0.5)))
                v = 0.0
                while v < top - 0.03:
                    l = min(1.0, (top - v + 0.08) / step)
                    m = rf.frame_at(i, u, v + step * l * 0.5) @ T(r.normal(0, 0.004), 0, 0.012 + r.normal(0, 0.003)) @ R('X', -2.2 + r.normal(0, 0.7)) @ R('Z', r.normal(0, 1.2)) @ S(du / 0.25, l * step / 0.29, 1)
                    K.put(tiles['pan'][int(r.integers(len(tiles['pan'])))], f'{name}.pan', c, m, K.tone(r, 0.22, 0.06) * tint)
                    v += step
                if r.random() > 0.06:
                    K.put(tiles['drip'], f'{name}.drip', c, rf.frame_at(i, u, -0.05) @ T(0, 0.0, 0.028) @ R('Z', r.normal(0, 2)) @ S(du / 0.215), K.tone(r, 0.15, 0.05) * tint)
    # Hips: from where two sides part to the corner and a little past it, curling up.
    ridge = Geo()
    for i, s in enumerate(rf.side):
        vtop = rf.gable if rf.gable is not None else rf.full
        v = np.linspace(vtop, 0, 15)
        p = rf.at(i, v / s['ka'], v)
        p[:, 2] += 0.03
        d = unit((p[-1] - p[-3]) * [1, 1, 0])
        end = [p[-1] + d * a + [0, 0, b] for a, b in ((0.16, 0.05), (0.3, 0.14), (0.4, 0.27))]
        if i in noend:
            p = p[:-1]
            end = []
        path = np.vstack([p] + ([end] if end else []))
        cut = len(path)
        jit = 1 + r.normal(0, 0.04, (cut, 2))
        if end:
            jit[-3:] *= np.array([[0.9, 0.9], [0.72, 0.72], [0.45, 0.45]])
        sweep(ridge, path, RIDGE, 'tile_glaze', tint=np.array(tint) * r.uniform(0.75, 1.0), jit=jit)
        for b in range(beasts):
            if r.random() < 0.2:
                continue
            k = len(p) - 2 - b * 1.25
            q = p[int(k)] * (1 - k % 1) + p[min(int(k) + 1, len(p) - 1)] * (k % 1)
            m = frame(q + [0, 0, 0.34], np.cross(d, [0, 0, 1]) * -1, -d, [0, 0, 1])
            K.put(tiles['beast'][b % len(tiles['beast'])], f'{name}.beast', c, m @ R('Z', r.normal(0, 8)) @ S(r.uniform(0.9, 1.15)), K.tone(r, 0.12, 0.04) * tint)
    K.put(ridge.mesh(f'{name}.hips'), f'{name}.hips', c, lit=True)
    return n_cov


def tile_set(seed=1):
    cover = [cover_tile(seed * 10 + k, 'tile_grey' if k == 4 else 'tile_glaze').mesh(f'tile{seed}.{k}') for k in range(6)]
    pan = [pan_tile(seed * 10 + k, mat='tile_grey' if k == 2 else 'tile_glaze').mesh(f'pan{seed}.{k}') for k in range(4)]
    for me, moss in zip(cover + pan, (0, 0.9, 0.2, 0.5, 0.3, 1.0, 0.9, 0.5, 0.6, 1.0)):
        me['moss'] = float(moss)
    return {
        'cover': cover,
        'pan': pan,
        'disc': eave_disc().mesh(f'disc{seed}'),
        'drip': drip().mesh(f'drip{seed}'),
        'beast': [ridge_beast(seed * 10 + k).mesh(f'beast{seed}.{k}') for k in range(2)],
    }


def under_roof(rf, c, name, inner, tint=1.0, spacing=0.27, thick=0.05):
    """Boards, round rafters and square flying rafters below the tiles, seen at the eaves. inner is how far in the
    rafters run (metres from the eave)."""
    r = rng(name, 'under')
    boards = Geo()
    for i, s in enumerate(rf.side):
        n = max(8, int(s['len'] / 0.45))
        u = np.linspace(0, s['len'], n + 1)
        rows = 9
        pts = []
        for k in range(rows + 1):
            v = np.minimum(rf.full * k / rows, rf.top_of(i, u))
            pts.append(rf.at(i, u, v) - [0, 0, 0.055])
        v = np.concatenate(pts)
        ii = np.arange(len(v)).reshape(rows + 1, -1)
        q = np.stack([ii[:-1, :-1], ii[1:, :-1], ii[1:, 1:], ii[:-1, 1:]], -1).reshape(-1, 4)
        uv = np.stack([np.repeat(np.arange(rows + 1) * rf.full / rows, n + 1), np.tile(u, rows + 1)], 1)
        boards.add(v, q, None, 'timber_dark', uv[q.ravel()].reshape(-1, 4, 2))
        boards.add(v + [0, 0, 0.02], q[:, ::-1], None, 'timber_dark', uv[q[:, ::-1].ravel()].reshape(-1, 4, 2), tint=0.7)     # their top, where tiles are gone
        # Eave board.
        a = rf.at(i, u, u * 0 + 0.02)
        w = np.concatenate([a - [0, 0, 0.13], a - [0, 0, 0.005], a - [0, 0, 0.005] + np.append(s['n'], 0) * 0.05, a - [0, 0, 0.13] + np.append(s['n'], 0) * 0.05])
        ii = np.arange(len(w)).reshape(4, -1)
        q = np.concatenate([np.stack([ii[k][:-1], ii[k][1:], ii[(k + 1) % 4][1:], ii[(k + 1) % 4][:-1]], 1) for k in range(4)])
        uv = np.stack([np.repeat([0, 0.12, 0.17, 0.3], n + 1), np.tile(u, 4)], 1)
        boards.add(w, q, None, 'timber_red', uv[q.ravel()].reshape(-1, 4, 2), tint=0.8)
    K.put(boards.mesh(f'{name}.boards'), f'{name}.boards', c, lit=True)
    fly, rnd = Geo(), Geo()
    v, q, t, uq, ut = K.timber((0, 0, 0), (0, 1, 0), 0.075, 0.085, rng(2), bevel=0.008, seg=1)
    fly.add(v, q, t, 'timber_red', uq, ut)
    v, q, t, uq, ut = K.tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], [0.05, 0.053, 0.05], 8)
    rnd.add(v, q, t, 'timber_red', uq, ut)
    fly, rnd = fly.mesh(f'{name}.fly'), rnd.mesh(f'{name}.rafter')
    for i, s in enumerate(rf.side):
        m = int(s['len'] / spacing)
        for j in range(1, m):
            u = s['len'] * j / m
            d = min(u, s['len'] - u)
            # Near a corner the rafters fan out from the hip.
            fan = np.clip(1 - d / (inner * 1.15), 0, 1)
            sg = 1 if u < s['len'] / 2 else -1
            lim = float(rf.top_of(i, u))
            for me, v0, v1, dz in ((fly, 0.03, min(inner * 0.62, lim + 0.2), 0.105), (rnd, inner * 0.32, max(inner * 1.25, 0.4), 0.215)):
                if v1 - v0 < 0.12 or (me is rnd and lim < inner * 0.25):
                    continue
                a = rf.at(i, u, v0) - [0, 0, dz]
                b = rf.at(i, u + sg * fan * (v1 - v0) * 0.9 / s['ka'], v1) - [0, 0, dz]
                ln = np.linalg.norm(b - a)
                fr = along(a, b)
                mm = frame(a + r.normal(0, 0.006, 3), fr[:3, 1] * -1, fr[:3, 0], fr[:3, 2]) @ S(1, ln, 1)
                K.put(me, f'{name}.{"fly" if me is fly else "rafter"}', c, mm, K.tone(r, 0.14, 0.05) * tint)


def bracket(seed=1, arms=2):
    """A bracket cluster, its seat at z 0: a big block, crossed arms, small blocks on their ends. y points outward."""
    r = rng('bracket', seed)
    g = Geo()

    def box(size, at, mat='timber_paint', grain=0, bevel=0.01):
        v, q, t, uq, ut = K.rbox(size, bevel, 0, grain=grain)
        g.add(v + np.array(at) + r.normal(0, 0.002, 3), q, t, mat, uq, ut)

    def cup(x, y, z, w=0.13, h=0.09):
        v, q, t, uq, ut = K.rbox((w, w, h), 0.008, 0, grain=2)
        v[:, :2] *= np.where(v[:, 2:3] < 0, 0.72, 1)
        g.add(v + [x, y, z + h / 2], q, t, 'timber_paint', uq, ut)

    cup(0, 0, 0, 0.27, 0.16)
    z = 0.13
    for k in range(arms):
        l = 0.62 + 0.26 * k
        box((l, 0.085, 0.12), (0, 0, z + 0.06))
        box((0.085, 0.42 + 0.34 * k, 0.12), (0, 0.08 + 0.12 * k, z + 0.06), grain=1)
        for x in (-l / 2 + 0.06, l / 2 - 0.06, 0):
            cup(x, 0, z + 0.12)
        cup(0, 0.27 + 0.27 * k, z + 0.12)
        if k:
            box((0.5, 0.075, 0.1), (0, 0.27, z + 0.05))
            for x in (-0.2, 0.2):
                cup(x, 0.27, z + 0.1)
        z += 0.2
    return g


def bell(seed=1, h=1.15):
    """An old bronze bell hanging from the origin."""
    r = rng('bell', seed)
    g = Geo()
    w = h * 0.36
    prof = [(0.002, -0.10), (w * 0.35, -0.105), (w * 0.62, -0.14), (w * 0.76, -0.22), (w * 0.80, -0.30), (w * 0.84, -0.33), (w * 0.82, -0.36), (w * 0.86, -0.56 * h), (w * 0.90, -0.60 * h), (w * 0.88, -0.63 * h), (w * 0.95, -0.84 * h), (w * 1.02, -0.88 * h), (w * 1.02, -0.92 * h), (w * 1.12, -1.0 * h - 0.05), (w * 1.02, -1.0 * h - 0.06), (w * 0.9, -0.9 * h), (w * 0.72, -0.3)]
    v, q, _, _, _ = K.lathe(prof, 28, fn=lambda a, i: 1 + (0.045 * math.cos(a * 6) if i in (12, 13, 14) else 0))
    g.add(K.wear(v, (w * 2, w * 2, h), r, 0.004, 0, 0.02, 4), q[:, ::-1], None, 'bronze')
    for a in range(4):  # standing ribs
        x = math.pi / 4 + a * math.pi / 2
        v, q, t, _, _ = K.tube([[math.cos(x) * w * k, math.sin(x) * w * k, -z * h] for k, z in ((0.84, 0.32), (0.86, 0.45), (0.88, 0.58), (0.92, 0.72), (0.97, 0.84))], 0.014, 5)
        g.add(v, q, t, 'bronze')
    v, q, t, _, _ = K.tube([[-0.13, 0, -0.12], [-0.12, 0, -0.03], [-0.05, 0, 0.03], [0.05, 0, 0.03], [0.12, 0, -0.03], [0.13, 0, -0.12]], 0.03, 8, False)
    return g.add(v, q, t, 'bronze')
