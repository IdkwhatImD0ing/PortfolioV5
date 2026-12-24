"""Timber and tile: columns, straps, dougong, beams, roofs. Local axes: x along the building, front is -y, z up."""
import math

import numpy as np

from kit import (Part, Relief, R, S, T, box, blur, cut, drop, extrude, face_normals, fbm, frames, join, lathe, many, mid,
                 noise, offset, ring, smooth, spline, sweep, tube)


def rng(seed):
    return np.random.default_rng(seed)


# ---------------------------------------------------------------- columns

def column(r, h, seed, cracks=4, bare_to=3.0, z0=0.0, mat='timber_red'):
    """An old trunk: entasis, a slow swell and twist, drying cracks that wander along the grain, paint lost low down."""
    g = rng(seed)
    base = np.arange(38) * 2 * math.pi / 38
    cr = np.sort(g.uniform(0, 2 * math.pi, cracks))
    keep = np.min(np.abs((base[:, None] - cr[None] + math.pi) % (2 * math.pi) - math.pi), axis=1) > 0.13
    ang = [(a, -1, 0) for a in base[keep]]
    for i, c in enumerate(cr):
        ang += [(c - 0.055, i, -1), (c - 0.0001, i, 0), (c + 0.055, i, 1)]
    ang.sort(key=lambda t: t[0] % (2 * math.pi))
    a0 = np.array([t[0] for t in ang])
    ci = np.array([t[1] for t in ang])
    cs = np.array([t[2] for t in ang])
    nz = max(8, int(h / 0.34))
    z = np.linspace(0, h, nz + 1)
    k = len(a0)
    A = np.repeat(a0[None], nz + 1, 0)
    Z = np.repeat(z[:, None], k, 1)
    wander = np.zeros((nz + 1, cracks))
    open_ = np.zeros((nz + 1, cracks))
    for i in range(cracks):
        wander[:, i] = 0.10 * noise(np.stack([z * 0.32, z * 0 + i * 9.1, z * 0 + seed], 1), 3)
        lo, hi = g.uniform(-0.1, 0.35) * h, g.uniform(0.55, 1.05) * h
        open_[:, i] = smooth(lo, lo + 1.2, z) * smooth(hi, hi - 1.8, z) * (0.55 + 0.45 * noise(np.stack([z * 0.8, z * 0 + i * 3.3, z * 0 + 2.0], 1), 5))
    # The neighbourhood follows each crack so no face turns over.
    d = (A[:, :, None] - cr[None, None] + math.pi) % (2 * math.pi) - math.pi
    A = A + np.sum(wander[:, None, :] * np.exp(-(d / 0.5) ** 2), 2)
    rad = r * (1 - 0.13 * (Z / h) ** 1.7)
    P = np.stack([np.cos(A) * 0.8, np.sin(A) * 0.8, Z * 0.16], -1)
    rad = rad + 0.028 * r / 0.7 * fbm(P + seed, 3, seed) + 0.006 * noise(np.stack([A * 9, Z * 0.35, Z * 0], -1), seed + 4)
    on = ci >= 0
    w = open_[:, np.maximum(ci, 0)] * on
    half = 0.022 * w / r
    A = np.where(on & (cs != 0), a_center(A, cs, ci) + cs * np.maximum(half, 0.004), A)
    rad = rad - np.where(cs == 0, 0.085 * w * on, 0)
    # Rot and wear thin the foot a little.
    rad = rad - 0.02 * smooth(1.6, 0, Z) * (0.5 + 0.5 * fbm(P * 3 + 5, 3, seed + 8))
    v = np.stack([rad * np.cos(A), rad * np.sin(A), Z + z0], -1).reshape(-1, 3)
    ids = np.arange(v.shape[0]).reshape(nz + 1, k)
    ids = ids[:, np.arange(k + 1) % k]
    from kit import quads
    f = quads(ids.T)
    gu = np.r_[a0, a0[0] + 2 * math.pi] * r
    U, V = np.meshgrid(gu, z, indexing='ij')
    G = np.stack([U, V], -1)
    uv = np.stack([G[:-1, :-1], G[1:, :-1], G[1:, 1:], G[:-1, 1:]], 2).reshape(-1, 4, 2)
    p = Part(v, f, uv, mat)
    n = fbm(np.stack([np.cos(A) * 1.6, np.sin(A) * 1.6, Z * 0.35], -1) + seed * 3.1, 4, seed + 1)
    lost = (n + 0.55 * smooth(bare_to + 1.8, bare_to - 1.6, Z) + 0.18 * w > 0.30).reshape(-1)
    p.bare(lost)
    p.m[:, 0] = np.where(cs == 0, 1 - 0.75 * np.clip(w * 1.6, 0, 1), 1).reshape(-1)
    top = Part(v[-k:], np.stack([np.zeros(k - 2, int), np.arange(1, k - 1), np.arange(2, k)], 1), None, 'timber_dark')
    return join([p, top])


def a_center(A, cs, ci):
    """The angle of the crack bottom next to each crack lip."""
    left = np.roll(A, -1, 1)
    right = np.roll(A, 1, 1)
    return np.where(cs == -1, left, np.where(cs == 1, right, A))


def strap(r, h=0.15, seed=0, t=0.024, k=36):
    """An iron band driven round a split column, its ends lapped and riveted, a wedge behind it."""
    c = 0.006
    pr = [(r - 0.02, -h / 2), (r + t - c, -h / 2), (r + t, -h / 2 + c), (r + t, h / 2 - c), (r + t - c, h / 2), (r - 0.02, h / 2)]
    p = [lathe(pr, k, 'iron')]
    g = rng(seed)
    a = g.uniform(0, 6.28)
    lap = box((0.26, 0.03, h * 1.12), 0.007, mat='iron').move(0, -(r + t + 0.008), 0)
    lap2 = [lathe([(0.03, 0), (0.03, 0.012), (0.018, 0.026), (0.0, 0.03)], 8, 'iron').rot('X', 90).move(x, -(r + t + 0.022), 0) for x in (-0.085, 0.085)]
    wedge = box((0.075, 0.05, 0.34), 0.008, mat='timber_dark').rot('Z', 4).move(0.24, -(r + 0.018), 0.05)
    p.append(join([lap, wedge] + lap2).rot('Z', math.degrees(a)))
    return join(p)


# ---------------------------------------------------------------- dougong

def _arm(L, a, t, mat='timber_paint', bev=0.012):
    """A bow-shaped arm (gong), centred on x, its top flat at z = a, the ends rounded up from below in facets."""
    r = min(0.20, L * 0.5)
    pts = [(-L, a), (-L, a * 0.52), (-L + r * 0.18, a * 0.28), (-L + r * 0.50, a * 0.09), (-L + r, 0), (L - r, 0), (L - r * 0.50, a * 0.09), (L - r * 0.18, a * 0.28), (L, a * 0.52), (L, a)]
    p = extrude(pts, t, bev, mat)
    return p.rot('X', 90)


def _beak(y0, y1, a, t, droop=0.30, tip=0.40, mat='timber_paint'):
    """A lever arm (ang) along -y: straight inside, outside it slopes down to a sharp beak with a hollow back."""
    e = y1 + tip
    pts = [(-y0, 0), (y1 - 0.02, 0), (y1 + tip * 0.35, -droop * 0.42), (e, -droop), (e + 0.015, -droop + 0.035),
           (y1 + tip * 0.62, -droop * 0.30 + a * 0.28), (y1 + tip * 0.30, a * 0.55), (y1 + 0.03, a), (-y0, a)]
    return extrude(pts, t, 0.010, mat).rot('X', 90).rot('Z', -90)


def _cup(w, h, mat='timber_red'):
    """The small block (dou) that sits on an arm: square above, drawn in below."""
    def sq(s, c=0.10):
        k = s * c
        return np.array([(s, -s + k), (s, s - k), (s - k, s), (-s + k, s), (-s, s - k), (-s, -s + k), (-s + k, -s), (s - k, -s)])
    zs = [(0.70, 0.0), (0.74, h * 0.18), (0.96, h * 0.46), (1.0, h * 0.50), (1.0, h * 0.94), (0.95, h)]
    v = np.concatenate([np.c_[sq(w / 2 * s), np.full(8, z)] for s, z in zs])
    ids = np.arange(len(v)).reshape(len(zs), 8)[:, np.arange(9) % 8]
    from kit import quads
    p = Part(v, quads(ids.T), None, mat)
    p.uv = np.stack([v[p.f][..., 0] + v[p.f][..., 1], v[p.f][..., 2]], -1)
    n = (len(zs) - 1) * 8
    top = Part(v, [[n, n + 1, n + 2, n + 3], [n, n + 3, n + 4, n + 7], [n + 4, n + 5, n + 6, n + 7]], None, mat)
    return Part(v, np.concatenate([p.f, top.f]), np.concatenate([p.uv, top.uv]), np.concatenate([p.mat, top.mat]))


def dougong(tiers=4, step=0.42, seed=0, both=True, corner=0, arm_h=0.185, pitch=0.265, t=0.15, broken=0.0):
    """One bracket set. Foot at z = 0, front and back alike. Returns the Part and the height of its top.
    corner: +1 or -1 adds the arms that carry the hip on that end."""
    g = rng(seed)
    P = []

    def add(p, x=0, y=0, z=0, turn=0.0):
        if broken and g.random() < broken:
            return
        j = g.normal(0, 1, 3)
        p.rot('Z', turn + j[0] * 0.6).rot('X', j[1] * 0.35).move(x + j[2] * 0.004, y, z)
        P.append(p)
    base = _cup(0.60, 0.33)
    P.append(base)
    z = 0.33 - 0.10
    cup_h = pitch - arm_h + 0.055
    reach = lambda k: step * (k + 1)
    sides = (-1, 1) if both else (-1,)

    def cross(y, z, L, deg=0, x=0.0):
        add(_arm(L, arm_h, t), x, y, z, deg)
        a = math.radians(deg)
        for s in (-1, 0, 1):
            u = s * (L - 0.10)
            add(_cup(0.235, cup_h), x + u * math.cos(a), y + u * math.sin(a), z + arm_h - 0.045)
    for k in range(tiers):
        zk = z + k * pitch
        # Along the wall, over the column line and over every step already reached.
        cross(0, zk, 0.52 if k == 0 else 0.80 if k % 2 else 0.62)
        for j in range(k):
            for s in sides:
                y = s * step * (j + 1)
                age = k - j
                if age == 1:
                    cross(y, zk, 0.44)
                elif age == 2:
                    cross(y, zk, 0.72)
        # Out from the wall.
        y1 = reach(k)
        if k < tiers // 2:
            add(_arm(y1 + 0.06, arm_h, t).rot('Z', 90), 0, 0, zk)
        else:
            for s in sides:
                add(_beak(0.0, y1, arm_h, t * 0.95).rot('Z', 0 if s < 0 else 180), 0, 0, zk)
        for s in sides:
            add(_cup(0.235, cup_h), 0, s * y1, zk + arm_h - 0.045)
        if corner:
            c = corner
            d = y1 * math.sqrt(2)
            if k < tiers // 2:
                a = _arm(d + 0.05, arm_h, t)
                a.f, a.uv, a.mat = a.f, a.uv, a.mat
                for s in sides:
                    add(_half(a.copy()), 0, 0, zk + 0.003, math.degrees(math.atan2(s, c)))
            else:
                for s in sides:
                    add(_beak(0.0, d, arm_h, t * 0.95, 0.34, 0.5), 0, 0, zk + 0.003, math.degrees(math.atan2(s, c)) + 90)
            for s in sides:
                add(_cup(0.25, cup_h), c * y1, s * y1, zk + arm_h - 0.045, 45)
            # The set seen from the end of the building.
            if k < tiers // 2:
                add(_half(_arm(y1 + 0.06, arm_h, t)), 0, 0, zk, 0 if c > 0 else 180)
            else:
                add(_beak(0.0, y1, arm_h, t * 0.95), 0, 0, zk, 90 if c > 0 else -90)
            for j in range(k):
                if k - j <= 2:
                    cross(0, zk, 0.44 if k - j == 1 else 0.72, 90, c * step * (j + 1))
    # The nose timber and the arms that take the eave purlin.
    zt = z + tiers * pitch
    for s in sides:
        cross(s * step * tiers, zt, 0.56)
        add(_beak(0.0, step * tiers + 0.02, arm_h, t * 0.9, 0.02, 0.24), 0, 0, zt) if s < 0 else add(_beak(0.0, step * tiers + 0.02, arm_h, t * 0.9, 0.02, 0.24).rot('Z', 180), 0, 0, zt)
    if corner:
        cross(0, zt, 0.56, 90, corner * step * tiers)
    return join(P), zt + arm_h + cup_h - 0.045


def _half(p):
    """The +x half of an arm that starts in the middle."""
    v = p.v
    v[v[:, 0] < 0, 0] *= 0.02
    return p


# ---------------------------------------------------------------- beams

def beam(L, h, t, seed=0, mat='timber_paint', bow=0.02, over=0.0):
    """A squared log: big round arrises, a little bow and twist, end faces with checks."""
    seg = max(2, int(L / 0.7))
    p = box((L + over * 2, t, h), min(h, t) * 0.13, seg=(seg, 1, 2), grain=0, inset=0.05, mat=mat)
    v = p.v
    o = seed * 5.3
    x = v[:, 0]
    v[:, 2] += -bow * (1 - (2 * x / L) ** 2) + 0.010 * noise(np.stack([x * 0.6, x * 0 + o, x * 0], 1), seed)
    v[:, 1] += 0.012 * noise(np.stack([x * 0.5, x * 0 + o + 4, x * 0], 1), seed)
    q = fbm(np.stack([x * 0.9, v[:, 2] * 1.4, v[:, 1] + o], 1), 4, seed + 2)
    p.bare(q > 0.27)
    return p


def fist(h, t, seed=0, mat='timber_paint'):
    """The carved end of a beam that comes out through the column (ba wang quan)."""
    pts = [(0, 0), (0.50 * h, 0), (0.62 * h, 0.05 * h), (0.70 * h, 0.16 * h), (0.68 * h, 0.27 * h), (0.78 * h, 0.33 * h), (0.86 * h, 0.45 * h), (0.83 * h, 0.57 * h),
           (0.93 * h, 0.63 * h), (1.0 * h, 0.76 * h), (0.99 * h, 0.90 * h), (0.93 * h, h), (0, h)]
    return extrude(pts, t, 0.02, mat).rot('X', 90)


def leaf_scrolls(rel, g, w, h, s, height=0.03, margin=0.12):
    """Fills a panel with a running vine of curls, mirrored about the middle."""
    n = max(1, int((w / 2 - margin) / (s * 1.25)))
    for side in (-1, 1):
        px, py = 0.0, 0.0
        for i in range(n):
            x = side * (margin * 0.2 + (i + 0.62) * (w / 2 - margin) / n)
            up = 1 if i % 2 else -1
            y = up * h * 0.10
            r = min(s * 0.52, h * 0.30) * g.uniform(0.88, 1.08)
            tail = spline([(px, py), ((px + x) / 2, -up * h * 0.26), (x + side * r * 0.9, y - up * r * 0.25), (x + side * r, y)], 18)
            rel.curl(x, y, r, 0 if side > 0 else math.pi, 1.35, r * 0.24, height, up * side, tail)
            for q in range(3):
                a = g.uniform(0, 6.28)
                lx, ly = x + math.cos(a) * r * 1.25, y + math.sin(a) * r * 1.2
                if abs(ly) < h / 2 - margin * 0.4 and abs(lx) < w / 2 - margin * 0.4:
                    rel.curl(lx, ly, r * 0.36, a, 1.0, r * 0.13, height * 0.75, -up)
            px, py = x + side * r * 0.2, y + up * r * 0.9
    return rel


def panel(w, h, seed, tris=1800, mat='timber_paint', gilt='gilt', boss=True, depth=0.035):
    """A carved field for the face of a beam: border, vine, a boss in the middle. Faces -y."""
    g = rng(seed)
    r = Relief(w, h, 0.009)
    leaf_scrolls(r, g, w, h, min(h * 0.95, 0.9), depth)
    if boss:
        b = h * 0.30
        for k in range(8):
            a = k * math.pi / 4
            r.stroke([(math.cos(a) * b * 0.3, math.sin(a) * b * 0.3), (math.cos(a) * b, math.sin(a) * b)], [b * 0.16, b * 0.34, b * 0.05], depth * 1.1)
        r.stroke([(-0.001, 0), (0.001, 0)], b * 0.36, depth * 1.7)
    r.border(0.035, depth * 0.9, 0.02)
    worn = blur(np.random.default_rng(seed + 5).normal(0, 1, r.H.shape), 9)
    worn = worn / worn.std()
    r.H = r.H * (1 - 0.35 * smooth(0.9, 1.8, worn))
    p = r.part(tris, mat, (depth * 0.52, gilt) if gilt else None)
    p.bare(fbm(np.c_[p.v[:, :2] * 1.7, np.full(len(p.v), seed * 2.2)], 3, seed) > 0.22)
    return p.rot('X', 90)


def lattice(w, h, seed, tris=2600, t=0.09, motif='vine'):
    """An openwork panel (hua ban), carved on both faces. Origin at the centre, faces -y and +y."""
    g = rng(seed)
    r = Relief(w, h, 0.009)
    d = t / 2
    if motif == 'cloud':
        for i in range(int(w * h * 3.2)):
            r.cloud(g.uniform(-w / 2, w / 2), g.uniform(-h / 2, h / 2), g.uniform(0.16, 0.26), g, d, g.choice([-1, 1]))
    leaf_scrolls(r, g, w, h, min(h * 0.8, 0.8), d, 0.06)
    ice = Relief(w, h, 0.009)
    for i in range(int(7 + w * 5)):
        x, y, a = g.uniform(-w / 2, w / 2), g.uniform(-h / 2, h / 2), g.uniform(0, math.pi)
        d_ = np.array([math.cos(a), math.sin(a)]) * g.uniform(0.25, 0.7) * h
        ice.stroke([(x - d_[0], y - d_[1]), (x + d_[0], y + d_[1])], 0.021, d * 0.62)
    r.H = np.maximum(r.H, ice.H)
    b = min(w, h) * 0.24
    a = np.linspace(0, 2 * math.pi, 40)
    r.stroke(np.stack([np.cos(a) * b, np.sin(a) * b], 1), 0.03, d * 1.05)
    if motif == 'sun':
        for k in range(12):
            a = k * math.pi / 6
            r.stroke([(math.cos(a) * b * 0.45, math.sin(a) * b * 0.45), (math.cos(a) * b, math.sin(a) * b)], [0.03, 0.012], d)
        r.stroke([(-0.001, 0), (0.001, 0)], b * 0.42, d * 1.15)
    else:
        r.stroke(np.stack([np.cos(a[4:34] - 0.4) * b * 0.55 - b * 0.1, np.sin(a[4:34] - 0.4) * b * 0.55], 1), [0.006, 0.05, 0.05, 0.006], d)
    r.border(0.05, d, 0.012)
    m = blur((r.H > d * 0.15).astype(float), 1.0) > 0.45
    # A corner has rotted out.
    X, Y = r.grid()
    q = fbm(np.stack([X * 1.8, Y * 1.8, X * 0 + seed], -1), 3, seed)
    m &= ~((q > 0.52) & (np.abs(X) < w / 2 - 0.05) & (np.abs(Y) < h / 2 - 0.05))
    p = r.part(tris // 2, 'timber_paint', (d * 0.9, 'gilt'), mask=m)
    p.bare(q_at(p, seed) > 0.12)
    p.rot('X', 90)
    b_ = p.copy().rot('Z', 180)
    return join([p, b_])


def q_at(p, seed):
    return fbm(np.c_[p.v[:, :2] * 1.5, np.full(len(p.v), seed * 1.3)], 3, seed + 3)


def spandrel(w, h, seed, t=0.16):
    """The carved bracket under a beam where it meets the column (que ti). Corner at the origin, runs along +x and down."""
    pts = [(0, 0), (w, 0), (w * 0.99, -h * 0.10), (w * 0.86, -h * 0.17), (w * 0.80, -h * 0.13), (w * 0.72, -h * 0.24), (w * 0.60, -h * 0.34), (w * 0.52, -h * 0.30), (w * 0.44, -h * 0.44),
           (w * 0.33, -h * 0.58), (w * 0.27, -h * 0.55), (w * 0.20, -h * 0.74), (w * 0.10, -h * 0.94), (0.0, -h)]
    body = extrude(pts, t, 0.014, 'timber_paint').rot('X', 90)
    out = [body]
    r = Relief(w, h, 0.01)
    g = rng(seed)
    d = 0.04
    for i, (x, y, q) in enumerate([(0.17, 0.27, 0.15), (0.42, 0.18, 0.12), (0.64, 0.13, 0.085), (0.13, 0.62, 0.10)]):
        r.curl(-w / 2 + x * w, h / 2 - y * h, q * w * 1.0, g.uniform(0, 6), 1.4, q * w * 0.24, d, 1 if i % 2 else -1)
    r.stroke([(-w / 2 + 0.03, h / 2 - 0.035), (w / 2 - 0.05, h / 2 - 0.035)], 0.03, d)
    m = blur((r.H > 0.004).astype(float), 1.0) > 0.4
    p = r.part(900, 'gilt', mask=m)
    p.bare(q_at(p, seed) > 0.05)
    p.rot('X', 90).move(w / 2, -t / 2 + 0.004, -h / 2)
    out += [p, p.copy().scale(1, -1, 1)]
    return join(out)


# ---------------------------------------------------------------- roofs

class Roof:
    """A hip-and-gable roof over x = -xh .. xh (eave to eave). inner: where a side roof stops flat against the taller bay."""

    def __init__(self, xh, yh, eave, lift=1.2, push=0.35, gable=2.6, inner=None, reach=4.6, seed=0, sag=0.08, slope=0.25, curve=0.119, overhang=1.7, pitch=0.36, cover=0.105):
        self.xh, self.yh, self.eave, self.lift, self.push, self.gable = xh, yh, eave, lift, push, gable
        self.inner, self.reach, self.seed, self.sag, self.slope, self.curve = inner, reach, seed, sag, slope, curve
        self.overhang, self.pitch, self.cover = overhang, pitch, cover
        self.xl = -xh if inner is None else inner
        self.mid = 0.5 * (self.xl + xh)

    def h(self, d):
        return self.slope * d + self.curve * d * d

    def edge(self, x):
        """Distance in from the nearest hipped end, along x."""
        r = self.xh - x
        if self.inner is None:
            r = np.minimum(r, self.xh + x)
        return r

    def bend(self, x, y):
        """Corner lift and outward throw, and the sag of old timber."""
        e = np.clip(self.edge(x), 0, None)
        tx = np.clip(1 - e / self.reach, 0, 1)
        ty = np.clip(np.abs(y) / self.yh, 0, 1)
        k = tx ** 2.1 * ty ** 1.6
        o = self.seed * 3.7
        settle = self.sag * (0.7 * np.sin(np.clip((x - self.xl) / (self.xh - self.xl), 0, 1) * math.pi) + 0.45 * noise(np.stack([x * 0.35 + o, y * 0.3, x * 0], -1), self.seed))
        return k, settle

    def top(self, x, d, side=0):
        """A point of the tiled surface. side 0: front slope at x, d in from its eave; 1: back; 2: the +x end at y = x; 3: the -x end."""
        x, d = np.broadcast_arrays(np.asarray(x, float), np.asarray(d, float))
        if side == 0:
            X, Y = x, -(self.yh - d)
        elif side == 1:
            X, Y = x, self.yh - d
        elif side == 2:
            X, Y = self.xh - d, x
        else:
            X, Y = -(self.xh - d), x
        return self.at(X, Y, d)

    def at(self, X, Y, d):
        k, settle = self.bend(X, Y)
        z = self.eave + self.h(d) + self.lift * k - settle
        sx = np.sign(X - self.mid) if self.inner is None else 1.0
        return np.stack([X + sx * self.push * k, Y + np.sign(Y) * self.push * k, z], -1)

    def rows(self, side):
        """[(x, how far up the row runs)]"""
        out = []
        if side < 2:
            lo = self.xl + (0.05 if self.inner is not None else self.pitch * 0.6)
            n = int(round((self.xh - self.pitch * 0.6 - lo) / self.pitch))
            for x in np.linspace(lo, self.xh - self.pitch * 0.6, n + 1):
                e = float(self.edge(np.array(x)))
                out.append((x, self.yh - 0.10 if e >= self.gable else e))
        else:
            n = int(round((2 * self.yh - self.pitch * 1.2) / self.pitch))
            for y in np.linspace(-self.yh + self.pitch * 0.6, self.yh - self.pitch * 0.6, n + 1):
                out.append((y, min(self.yh - abs(y), self.gable)))
        return out

    def sides(self):
        return (0, 1, 2, 3) if self.inner is None else (0, 1, 2)

    def runs(self, side):
        """Where the tile rows go: (x, d of the lower end, d of the upper end, tiles, at the eave) for runs of up to three tiles."""
        L = 0.345 * 0.93
        dd = np.linspace(0, self.yh, 200)
        ss = np.r_[0, np.cumsum(np.hypot(np.diff(dd), np.diff(self.h(dd))))]
        out = []
        for x, up in self.rows(side):
            S_ = np.interp(up, dd, ss)
            n = max(1, int(round(S_ / L)))
            k = 0
            while k < n:
                m = min(3, n - k)
                out.append((x, np.interp(k * S_ / n, ss, dd), np.interp((k + m) * S_ / n, ss, dd), m, k == 0))
                k += m
        return out

    def tiles(self):
        """[(name of the run, matrix)]: every tile is laid by placing one of a few runs, so a roof costs next to nothing to load."""
        g = rng(self.seed + 11)
        out = []
        for side in self.sides():
            R_ = self.runs(side)
            x, d0, d1, m, eave = [np.array(c) for c in zip(*R_)]
            a, b = self.top(x, d0, side), self.top(x, d1, side)
            up = b - a
            ln = np.linalg.norm(up, axis=1, keepdims=True)
            up /= ln
            ax = self.top(x + 0.06, (d0 + d1) / 2, side) - self.top(x - 0.06, (d0 + d1) / 2, side)
            ax = ax if side in (0, 2) else -ax
            nrm = np.cross(ax, up)
            nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
            rot = fbm(np.stack([x * 0.55 + side * 11, d0 * 0.55, x * 0 + self.seed], -1), 3, self.seed + 21)
            r = g.normal(0, 1, (len(x), 4))
            yaw = np.where(rot > 0.25, r[:, 1] * 0.035, r[:, 1] * 0.010)
            up2 = up + ax / np.linalg.norm(ax, axis=1, keepdims=True) * yaw[:, None]
            up2 /= np.linalg.norm(up2, axis=1, keepdims=True)
            x_ = np.cross(up2, nrm)
            o = a + nrm * (0.007 * r[:, 2])[:, None] - up * (np.abs(r[:, 0]) * np.where(rot > 0.30, 0.035, 0.008))[:, None]
            for i in range(len(x)):
                M = np.eye(4)
                M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x_[i] * self.pitch / 0.36, up2[i] * ln[i] / (m[i] * 0.345 * 0.93), nrm[i], o[i]
                if m[i] < 3:
                    n = f"{'eave' if eave[i] else 'run'}{m[i]}"
                else:
                    ruin = rot[i] + 0.12 * r[i, 3]
                    q = 3 if ruin > 0.44 else 2 if ruin > 0.22 else int(g.integers(2))
                    n = f"{'eave' if eave[i] else 'run'}3{'abcd'[q]}"
                out.append((n, M))
        return out

    def under(self, purlin_mat='timber_red'):
        """What one sees from below: boards and the eave board as a Part, then where the rafters go, fanned towards the corners."""
        out, put_ = [], []
        L0, L1 = self.xl, self.xh
        ov = self.overhang
        for side in self.sides():
            if side < 2:
                n = int((L1 - L0) / 0.42)
                xs = np.linspace(L0 + 0.02, L1 - 0.02, n + 1)
                lim = np.minimum(self.yh - 0.05, np.where(self.edge(xs) >= self.gable, 99, np.maximum(self.edge(xs), 0.02)))
            else:
                n = int(2 * self.yh / 0.42)
                xs = np.linspace(-self.yh + 0.02, self.yh - 0.02, n + 1)
                lim = np.maximum(np.minimum(self.yh - np.abs(xs), self.gable), 0.02)
            t = np.linspace(0, 1, 7)
            X = np.repeat(xs[:, None], 7, 1)
            D = 0.05 + (np.maximum(lim, 0.06)[:, None] - 0.05) * t[None]
            p = self.top(X, D, side)
            p[..., 2] -= 0.075
            from kit import quads
            ids = np.arange(p[..., 0].size).reshape(X.shape)
            f = quads(ids)
            b = Part(p.reshape(-1, 3), f, None, 'timber_dark')
            if face_normals(b.v, b.f)[:, 2].sum() > 0:
                b.flip()
            b.uv = np.stack([np.stack([X, D], -1).reshape(-1, 2)[np.maximum(b.f[:, i], 0)] for i in range(4)], 1)
            b.m[:, 0] = 0.75
            out.append(b)
            # Rafters.
            sp = 0.29
            lo, hi = (L0 + 0.12, L1 - 0.2) if side < 2 else (-self.yh + 0.2, self.yh - 0.2)
            xs = np.arange(lo, hi, sp)
            xs = xs + (hi - xs[-1]) / 2
            g = rng(self.seed + side + 40)
            for row in (0, 1):
                d0, d1 = ((0.42, ov + 0.35) if row == 0 else (0.07, ov * 0.72))
                A = self.top(xs, d0, side)
                if side < 2:
                    e = self.edge(xs)
                    fan = np.clip(1 - e / (ov * 1.9), 0, 1)
                    s = np.where((xs > self.mid) | (self.inner is not None), 1, -1)
                    xi = xs - s * fan * (d1 - d0) * 0.9
                    # Past the hip the roof belongs to the other slope and is lower.
                    B = self.at(xi, np.full(len(xi), (1 if side else -1) * (self.yh - d1)), np.minimum(d1, np.maximum(self.edge(xi), 0.05)) if self.gable else d1)
                else:
                    e = self.yh - np.abs(xs)
                    fan = np.clip(1 - e / (ov * 1.9), 0, 1)
                    xi = xs - np.sign(xs) * fan * (d1 - d0) * 0.9
                    B = self.at(np.full(len(xi), (1 if side == 2 else -1) * (self.xh - d1)), xi, np.minimum(d1, self.yh - np.abs(xi)))
                drop_ = 0.20 if row == 0 else 0.125
                A[:, 2] -= drop_
                B[:, 2] -= drop_ + (0.0 if row == 0 else 0.0)
                j = g.normal(0, 0.008, (len(xs), 3))
                o = A + j
                d = B - o
                ln = np.linalg.norm(d, axis=1)
                M = frames(o, d, np.tile([0, 0, 1.0], (len(xs), 1)))
                M[:, :3, 0] *= ln[:, None]
                keep = g.random(len(xs)) > 0.02
                put_ += [('rafter.round' if row == 0 else 'rafter.square', m) for m in M[keep]]
            # Eave board and the strip under the drip tiles.
            x2 = np.linspace(xs[0] - 0.12, xs[-1] + 0.12, max(8, int((hi - lo) / 0.45)))
            for d_, dz, w_, h_, m_ in ((0.05, -0.065, 0.045, 0.085, 'timber_red'), (0.40, -0.12, 0.05, 0.06, 'timber_red')):
                P = self.top(x2, d_, side)
                P[:, 2] += dz
                out.append(sweep(P, [(-w_ / 2, -h_ / 2), (w_ / 2, -h_ / 2), (w_ / 2, h_ / 2), (-w_ / 2, h_ / 2)], 1.0, up=(0, 0, 1), mat=m_))
        return join(out), put_

    def hip(self, sx, sy, n=14):
        """Points along the hip from its corner to the foot of the gable, on the tiles."""
        d = np.linspace(0, self.gable, n)
        X = sx * (self.xh - d) if self.inner is None or sx > 0 else None
        return self.at(X, sy * (self.yh - d), d)

    def rake(self, sx, sy, n=10, inset=0.0):
        """Points along the gable edge from the hip up to the main ridge."""
        d = np.linspace(self.gable, self.yh, n)
        x = sx * (self.xh - self.gable - inset) if (self.inner is None or sx > 0) else self.inner + 0.12
        if self.inner is not None and sx < 0:
            d = np.linspace(0.0, self.yh, n + 6)
        return self.at(np.full(len(d), x), sy * (self.yh - d), d)

    def ends(self):
        """(where the main ridge starts, where it stops)"""
        return (self.xl + (self.gable if self.inner is None else 0.1), self.xh - self.gable)

    def ridges(self, big=0.80, small=0.42, tip=0.55):
        """The main ridge, the rakes and the hips, laid up of thin tile courses: a Part, and where cap tiles and carved blocks go."""
        out, put_ = [], []

        def ridge(*a_):
            p, m = ridge_of(*a_)
            put_.extend(m)
            return p
        a, b = self.ends()
        a, b = a - 0.18 * (self.inner is None), b + 0.18
        n = max(8, int((b - a) / 0.6))
        x = np.linspace(a, b, n)
        P = self.at(x, np.zeros(n) - 1e-6, np.full(n, self.yh))
        P[:, 1] = 0.02 * noise(np.stack([x * 0.4, x * 0 + self.seed, x * 0], 1), 2)
        t = (x - a) / (b - a) * 2 - 1
        P[:, 2] += -0.06 + 0.20 * np.abs(t) ** 3 * (1 if self.inner is None else (t > 0))
        out.append(ridge(P, big, self.seed))
        for sx in (-1, 1):
            for sy in (-1, 1):
                r = self.rake(sx, sy)
                r[:, 2] += 0.02
                if self.inner is None or sx > 0:
                    h = self.hip(sx, sy)
                    # The tip leaves the tiles and curls up.
                    dirc = h[0] - h[1]
                    dirc /= np.linalg.norm(dirc)
                    e = [h[0] + dirc * tip * k * 0.5 + np.array([0, 0, tip * 0.75 * (k * 0.5) ** 1.8]) for k in (2, 1.4, 0.7)]
                    pts = np.concatenate([np.array(e), h])
                    s = np.r_[0.45, 0.62, 0.80, np.full(len(h), 1.0)]
                    out.append(ridge(pts, small, self.seed + 3, s))
                out.append(ridge(r, small * 1.12, self.seed + 5))
        return join(out), put_

    def gables(self):
        """Bargeboards, the boarded triangle behind them and the hanging fish."""
        out = []
        g = self.gable
        sides = [(1, self.xh - g)] + ([(-1, -(self.xh - g))] if self.inner is None else [(-1, self.inner)])
        for s, x0 in sides:
            hipped = self.inner is None or s > 0
            d = np.linspace(g if hipped else 0.02, self.yh, 14)
            P = self.at(np.full(14, x0 + (0.14 * s if hipped else -0.02)), -(self.yh - d), d)
            Q = P.copy()
            Q[:, 1] *= -1
            for K in (P, Q):
                k = K.copy()
                k[:, 2] -= 0.20
                out.append(sweep(k, [(-0.035, -0.19), (0.035, -0.19), (0.035, 0.17), (-0.035, 0.17)], 1.0, up=(0, 0, 1), mat='timber_red'))
            z0 = P[0, 2] - 0.1
            x1 = x0 - s * 0.10
            tri = [(p[1], p[2] - 0.15) for p in P] + [(p[1], p[2] - 0.15) for p in Q[::-1][1:]]
            tri = np.array(tri)
            b = extrude(np.c_[tri[:, 0], tri[:, 1]], 0.06, 0.01, 'timber_dark', grain=1).rot('X', 90).rot('Z', 90 if s > 0 else -90)
            if s < 0:
                pass
            b.move(x1, 0, 0)
            out.append(b)
            top = P[-1]
            fish = extrude([(-0.07, 0), (0.07, 0), (0.10, -0.18), (0.26, -0.30), (0.24, -0.46), (0.12, -0.44), (0.09, -0.62), (0, -0.86), (-0.09, -0.62), (-0.12, -0.44), (-0.24, -0.46), (-0.26, -0.30), (-0.10, -0.18)],
                           0.07, 0.012, 'gilt').rot('X', 90).rot('Z', 90)
            out.append(fish.move(x0 + s * 0.20, 0, top[2] - 0.32))
        return join(out)


def tile_runs(curve=0.19):
    """The runs the roofs are laid of, by name: rows of one, two or three tiles with the pans to their right."""
    from kit import quads
    L, c, w = 0.345, 0.105, 0.36 / 2 * 1.02
    a = np.linspace(0, math.pi, 6)
    ring_ = lambda k, y, up: np.stack([np.cos(a) * c * k, np.full(6, y), np.sin(a) * c * k * 1.04 + up], 1)
    v = np.concatenate([ring_(1, 0, 0.030), ring_(0.90, L * 1.10, 0.012), ring_(0.78, 0.004, 0.030)])
    cover = Part(v, np.concatenate([quads(np.arange(12).reshape(2, 6).T), quads(np.r_[np.arange(12, 18), np.arange(6)].reshape(2, 6).T)]), None, 'tile_glaze')
    b = np.linspace(-1, 1, 4)
    pl = np.stack([b * w, np.zeros(4), 0.018 + 0.030 * b * b], 1)
    ph = np.stack([b * w, np.full(4, L * 1.1), 0.030 * b * b], 1)
    pd = pl - np.array([0, -0.004, 0.035])
    v = np.concatenate([pl, ph, pd])
    pan = Part(v, np.concatenate([quads(np.arange(8).reshape(2, 4).T), quads(np.r_[np.arange(8, 12), np.arange(4)].reshape(2, 4).T)]), None, 'tile_glaze')
    for p in (cover, pan):
        if face_normals(p.v, p.f)[:, 2].sum() < 0:
            p.flip()
    cover.m[:, 0], pan.m[:, 0] = 1.0, 0.62
    disc = lathe([(0.0, 0.035), (c * 0.45, 0.034), (c * 0.55, 0.020), (c * 0.86, 0.018), (c * 0.92, 0.032), (c * 1.1, 0.030), (c * 1.12, 0.0)], 12, 'tile_grey').rot('X', 90).move(0, 0, c * 0.35 + 0.03)
    leafp = [(-w * 0.92, 0.03), (-w * 0.80, -0.045), (-w * 0.42, -0.075), (-w * 0.12, -0.15), (0, -0.175), (w * 0.12, -0.15), (w * 0.42, -0.075), (w * 0.80, -0.045), (w * 0.92, 0.03), (w * 0.4, 0.0), (-w * 0.4, 0.0)]
    leaf = extrude(leafp, 0.022, 0.006, 'tile_grey').rot('X', 78)
    out = {}

    def run(n, eave, seed, ruin=0.0, damp=0.3):
        g = rng(seed)
        P = []
        mid_ = n * L * 0.93 / 2
        for k in range(n):
            y = k * L * 0.93
            s = y + L / 2 - mid_
            for tile, x in ((cover, 0.0), (pan, 0.18)):
                lost = g.random() < ruin * (1.0 if tile is cover else 0.12)
                if lost:
                    continue
                q = g.normal(0, 1, 4)
                t = tile.copy()
                t.m[:, 2] = np.clip(damp * (1.0 if tile is cover else 1.5) + 0.12 * q[0], 0, 1)
                if g.random() < 0.10:
                    t.m[:, 1] = 1.0
                t.dye(1 + 0.10 * q[1] + np.array([0.05, 0.0, -0.04]) * q[2])
                loose = 1 + 4 * ruin
                t.rot('Z', 0.5 * q[3] * loose).rot('X', math.degrees(curve * s) + 0.25 * q[2] * loose)
                P.append(t.move(x + 0.003 * q[0] * loose, y - (abs(q[1]) * 0.05 * ruin if tile is cover else 0), 0.5 * curve * s * s))
            if k == 0 and eave:
                P.append(disc.copy().move(0, 0, 0.5 * curve * s * s))
                if ruin == 0 or g.random() > ruin:
                    P.append(leaf.copy().move(0.18, 0, 0.5 * curve * s * s))
        p = join(P)
        p.uv[:] = 0
        return p
    for e, nm in ((False, 'run'), (True, 'eave')):
        for n in (1, 2):
            out[f'{nm}{n}'] = run(n, e, n + 10 * e)
        for i, (ruin, damp) in enumerate(((0, 0.20), (0, 0.38), (0.08, 0.70), (0.62, 0.85))):
            out[f"{nm}3{'abcd'[i]}"] = run(3, e, 30 + i + 10 * e, ruin, damp)
    return out


def ridge_tile(seed=0):
    """A carved block for the face of a high ridge: a peony in its scrolls, 0.9 m long."""
    r = Relief(0.9, 0.30, 0.008)
    g = rng(seed)
    for k in range(7):
        a = k * 2 * math.pi / 7
        r.stroke([(0.03 * math.cos(a), 0.03 * math.sin(a)), (0.095 * math.cos(a), 0.085 * math.sin(a))], [0.03, 0.045], 0.05)
    r.stroke([(0, 0), (0.001, 0)], 0.035, 0.07)
    for s in (-1, 1):
        r.curl(s * 0.21, 0.02, 0.085, 0 if s > 0 else math.pi, 1.2, 0.026, 0.045, s, spline([(s * 0.08, -0.07), (s * 0.20, -0.10), (s * 0.30, -0.04), (s * 0.295, 0.02)], 10))
        r.curl(s * 0.37, -0.03, 0.07, math.pi / 2, 1.1, 0.024, 0.045, -s)
        r.stroke(spline([(s * 0.12, 0.09), (s * 0.24, 0.12), (s * 0.40, 0.09)], 10), [0.03, 0.022, 0.006], 0.04)
    r.H = np.minimum(r.H, 0.06)
    return r.part(420, 'tile_grey').rot('X', 90)


def ridge_of(P, h, seed=0, scale=1.0):
    """A ridge laid up of tile courses with a round cap; the courses are uneven and a few cap tiles are gone."""
    k = h / 0.80
    half = [(0.27, -0.12), (0.27, 0.03), (0.20, 0.05), (0.20, 0.11), (0.245, 0.125), (0.245, 0.185), (0.165, 0.20), (0.165, 0.47), (0.225, 0.49), (0.225, 0.55), (0.175, 0.565), (0.175, 0.62), (0.205, 0.635), (0.10, 0.70)] if h > 0.6 else \
           [(0.27, -0.10), (0.27, 0.06), (0.20, 0.09), (0.20, 0.30), (0.25, 0.33), (0.25, 0.43), (0.16, 0.46), (0.10, 0.60)]
    if h <= 0.6:
        k = h / 0.68
    prof = [(x * k, z * k) for x, z in half] + [(-x * k, z * k) for x, z in half[::-1]]
    s = np.broadcast_to(np.asarray(scale, float), (len(P),))
    g = rng(seed)
    PP = P.copy()
    PP[:, 2] += g.normal(0, 0.006, len(P))
    body = sweep(PP, prof, s, up=(0, 0, 1), mat='tile_grey')
    top = body.v[:, 2]
    body.grow(0.35 + 0.5 * fbm(body.v * 0.8, 3, seed))
    # Cap tiles.
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(2, int(L[-1] / 0.36))
    q = (np.arange(n) + 0.02) * L[-1] / n
    at = lambda t: np.stack([np.interp(t, L, PP[:, i]) for i in range(3)], 1)
    o, e = at(q), at(q + L[-1] / n)
    up = half[-1][1] * k * np.interp(q, L, s)
    M = frames(o + np.array([0, 0, 1.0]) * up[:, None], e - o, np.tile([0, 0, 1.0], (n, 1)))
    M[:, :3, 0] *= np.linalg.norm(e - o, axis=1)[:, None] * 1.06
    sc = np.interp(q, L, s) * k
    M[:, :3, 1] *= sc[:, None]
    M[:, :3, 2] *= sc[:, None]
    keep = g.random(n) > 0.05
    places = [('cap', m) for m in M[keep]]
    if h > 0.6:  # peonies along both faces
        n = max(1, int(round(L[-1] / 0.98)))
        t = (np.arange(n) + 0.5) * L[-1] / n
        o, e = at(t), at(t + 0.1) - at(t - 0.1)
        for sd in (-1, 1):
            x_ = e / np.linalg.norm(e, axis=1, keepdims=True) * -sd
            M = frames(o + np.array([0, sd * 0.150 * k, 0.335 * k]), x_, np.tile([0, 0, 1.0], (n, 1)))
            M[:, :3, 0] *= L[-1] / n / 0.94
            M[:, :3, 1] *= 1.0
            M[:, :3, 2] *= k * 0.92
            # The carving looks along -y of its own frame.
            places += [('ridge.tile', m) for m in M]
    return body, places


def small_pieces():
    """Rafters and ridge caps: one of each, placed by the hundred."""
    from kit import quads
    out = {}
    c = ring(0.068, 9)
    v = np.concatenate([np.c_[np.zeros(9), c * 0.88], np.c_[np.full(9, 0.012), c], np.c_[np.ones(9), c]])
    ids = np.arange(27).reshape(3, 9)[:, np.arange(10) % 9]
    q = Part(v, quads(ids.T), None, 'timber_dark')
    cap = Part(v, [[0, 8, 7, 6], [0, 6, 5, 4], [0, 4, 3, 2], [0, 2, 1, -1]], None, 'timber_paint')
    out['rafter.round'] = (q, cap)
    a = 0.052
    c = np.array([(-a, -a), (a, -a), (a, a), (-a, a)])
    v = np.concatenate([np.c_[np.zeros(4), c * 0.86], np.c_[np.full(4, 0.010), c], np.c_[np.ones(4), c]])
    ids = np.arange(12).reshape(3, 4)[:, np.arange(5) % 4]
    out['rafter.square'] = (Part(v, quads(ids.T), None, 'timber_red'), Part(v, [[0, 3, 2, 1]], None, 'timber_paint'))
    for k, (q, cap) in out.items():
        v = q.v
        if np.sum(face_normals(v, q.f)[:, 1:] * v[q.f].mean(1)[:, 1:]) < 0:
            q.flip()
        if face_normals(v, cap.f)[:, 0].sum() > 0:
            cap.flip()
        w = v[np.maximum(q.f, 0)]
        q.uv = np.stack([w[..., 1] + w[..., 2], w[..., 0] * 1.6], -1)
        p = join([q, cap])
        p.m[:, 0] = np.where(p.v[:, 0] > 0.5, 0.45, 0.95)
        out[k] = p
    a = np.linspace(-0.25, math.pi + 0.25, 7)
    lo = np.stack([np.zeros(7), np.cos(a) * 0.125, np.sin(a) * 0.125], 1)
    hi = np.stack([np.ones(7), np.cos(a) * 0.112, np.sin(a) * 0.112], 1)
    li = np.stack([np.zeros(7) + 0.01, np.cos(a) * 0.09, np.sin(a) * 0.09], 1)
    cap = Part(np.concatenate([lo, hi, li]), np.concatenate([quads(np.arange(14).reshape(2, 7)), quads(np.r_[np.arange(14, 21), np.arange(7)].reshape(2, 7))]), None, 'tile_glaze')
    if face_normals(cap.v, cap.f[:6])[:, 2].sum() < 0:
        cap.flip()
    cap.m[:, 2] = 0.45
    out['cap'] = cap
    out['ridge.tile'] = ridge_tile(4)
    return out


def fill(r, g, n, lo, hi, height, margin, keep=0.12):
    """Clouds wherever a carving still has empty ground."""
    busy = blur((r.H > 0.004).astype(float), max(1.0, 0.03 / r.px))
    placed, tries = [], 0
    while len(placed) < n and tries < n * 30:
        tries += 1
        s = g.uniform(lo, hi)
        x, y = g.uniform(-r.w / 2 + margin, r.w / 2 - margin), g.uniform(-r.h / 2 + margin, r.h / 2 - margin)
        i, j = int((x + r.w / 2) / r.px), int((y + r.h / 2) / r.px)
        if busy[j, i] > keep or any((x - a) ** 2 + (y - b) ** 2 < (0.80 * (s + c)) ** 2 for a, b, c in placed):
            continue
        placed.append((x, y, s))
        q = Relief(r.w, r.h, r.px)
        q.cloud(x, y, s, g, height, g.choice([-1, 1]))
        r.H = np.where(r.H > height * 0.9, r.H, np.maximum(r.H, q.H))
    return r


def dragon_panel(w, h, seed, tris=6500, depth=0.075):
    """Two dragons chase a pearl along the main beam, in clouds. Faces -y."""
    from carving import dragon
    g = rng(seed)
    r = Relief(w, h, 0.010)
    a = h * 0.25
    for s in (-1, 1):
        x = np.linspace(w / 2 - 0.35, 0.62, 9) * s
        y = a * np.array([0.2, 0.9, -0.7, 0.9, -0.9, 0.8, -0.8, 0.5, 0.25])
        dragon(r, np.stack([x, y], 1), h * 0.155, depth, seed + (s > 0), face=s, scales=(0.07, 0.010), claws=4)
    r.stroke([(0, 0.02), (0.001, 0.02)], h * 0.17, depth * 1.15)
    for k in range(6):
        b = k * math.pi / 3 + 0.4
        q = np.array([math.cos(b), math.sin(b)]) * h
        r.stroke(spline([q * 0.16, q * 0.27 + np.array([0.02, 0.02]), q * 0.40], 10), [0.04, 0.03, 0.006], depth * 0.7)
    fill(r, g, 46, h * 0.13, h * 0.22, depth * 0.55, h * 0.13)
    r.border(0.045, depth * 0.8, 0.02)
    return _finish(r, seed, tris, depth, 0.40)


def flower_panel(w, h, seed, tris=2200, depth=0.055):
    """A peony among scrolls and clouds that leave no ground bare. Faces -y."""
    g = rng(seed)
    r = Relief(w, h, 0.009)
    b = h * 0.40
    for ring_, (n, q, wd) in enumerate(((8, 0.72, 0.30), (6, 0.42, 0.26))):
        for k in range(n):
            a = k * 2 * math.pi / n + ring_ * 0.4
            c = np.array([math.cos(a), math.sin(a) * 0.95]) * b
            r.stroke([c * (q - 0.30), c * q], [b * wd * 0.6, b * wd], depth * (0.75 + 0.25 * ring_), 0.6)
    r.stroke([(0, 0), (0.001, 0)], b * 0.22, depth * 1.25)
    n = max(1, int(round((w / 2 - b) / (h * 0.80))))
    for s in (-1, 1):
        px = np.array([s * b * 0.8, 0.0])
        for i in range(n):
            x = s * (b + (i + 0.5) * (w / 2 - b - 0.08) / n)
            u = 1 if (i + (s > 0)) % 2 else -1
            q = h * 0.24 * g.uniform(0.9, 1.1)
            r.curl(x, u * h * 0.05, q, 0 if s > 0 else math.pi, 1.35, q * 0.26, depth * 0.9, u * s, spline([px, (px + np.array([x, -u * h * 0.60])) / 2, (x + s * q * 0.9, u * h * 0.05 - u * q * 0.3), (x + s * q, u * h * 0.05)], 16))
            for k in range(4):
                a = g.uniform(0, 6.28)
                c = np.array([x + math.cos(a) * q * 1.3, u * h * 0.05 + math.sin(a) * q * 1.25])
                if abs(c[1]) < h / 2 - 0.09 and abs(c[0]) < w / 2 - 0.1:
                    d = np.array([math.cos(a + 0.7), math.sin(a + 0.7)]) * q * 0.55
                    r.stroke(spline([c - d * 0.5, c + np.array([-d[1], d[0]]) * 0.25, c + d * 0.7], 10), [0.012, q * 0.17, 0.006], depth * 0.75, 0.7)
            px = np.array([x + s * q * 0.6, u * h * 0.05 + u * q * 0.6])
    fill(r, g, int(w * h * 14), h * 0.10, h * 0.17, depth * 0.55, h * 0.12, 0.2)
    r.border(0.035, depth * 0.85, 0.018)
    return _finish(r, seed, tris, depth)


def _finish(r, seed, tris, depth, gold=0.62):
    """Age: whole stretches rubbed down, gilding only where the carving stands highest, paint gone in patches."""
    X, Y = r.grid()
    q = fbm(np.stack([X * 0.9, Y * 1.2, X * 0 + seed * 1.9], -1), 3, seed)
    r.H = r.H * (1 - 0.45 * smooth(0.15, 0.55, q))
    p = r.part(tris, 'timber_paint', (depth * gold, 'gilt'))
    p.bare(fbm(np.c_[p.v[:, 0] * 1.1, p.v[:, 1] * 2.4, np.full(len(p.v), seed * 2.2)], 3, seed) > 0.12)
    return p.rot('X', 90)
