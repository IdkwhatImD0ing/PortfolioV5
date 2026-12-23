"""The bronze ding, its dais, the molten channels and the ring. The stones over the channel and the runes round it: qi.py.
box.sh run forge/ding.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

fresh()
from ground import flag, steps, wall

C = Coll('ding')
g = np.random.default_rng(101)
D0 = 1.2  # top of the dais
A0 = T(RC[0], RC[1], 0)
SP = (-45.0, 75.0, 195.0)

# ------------------------------------------------------------ the vessel
LIP = 7.42
MELT = 7.14
OUTER = [(2.05, 3.62), (2.75, 3.98), (3.22, 4.55), (3.42, 5.20), (3.36, 5.85), (3.20, 6.28), (3.14, 6.55), (3.16, 6.86)]
rf, zf, LP = profile(OUTER)
W3 = 2 * math.pi / 3 * 3.3


def soot(v):
    """Black where flame has licked it: from below, and round the lip."""
    n = 0.5 + 0.5 * fbm(v * 0.8 + 4, 3, 8)
    return np.clip(0.85 * smooth(5.2, 3.2, v[:, 2]) * (0.5 + 0.7 * n) + 0.55 * smooth(6.9, 7.4, v[:, 2]) * n, 0, 0.92)


r = Relief(W3, LP, 0.0125)
yy = lambda q: q - LP / 2  # length up the profile, in the relief's own middle-based axis
FACE = 1.93
H = 0.19
taotie(r, 0, yy(FACE), 1.10, H)
for s in (-1, 1):
    # A one-legged dragon stands on either side, its tail up, looking away.
    k = lambda pts: [(s * (2.62 + x), yy(FACE - 0.05) + y) for x, y in pts]
    r.stroke(spline(k([(0.30, -0.95), (0.34, -0.45), (0.05, -0.15), (0.28, 0.30), (0.10, 0.72), (-0.22, 0.86), (-0.30, 0.62), (-0.14, 0.54)]), 40), [0.05, 0.13, 0.15, 0.14, 0.12, 0.09, 0.05, 0.03], H * 0.9)
    r.stroke(k([(0.12, -0.12), (0.121, -0.12)]), 0.10, H * 1.5)
    r.stroke(spline(k([(0.02, -0.2), (-0.26, -0.34), (-0.20, -0.62), (-0.02, -0.58)]), 24), [0.10, 0.08, 0.06, 0.02], H * 0.8)
    for q in range(3):
        r.stroke(k([(0.28 - 0.05 * q, 0.1 + 0.2 * q), (0.44, 0.02 + 0.22 * q)]), [0.07, 0.015], H * 0.7)
leiwen_ground(r, 0.030, 0.30)
X, Y = r.grid()
# Hanging blades below; plain metal under them; a cord above, under the neck.
Y0 = Y + LP / 2
r.H = np.where((Y0 < 0.86) | (Y0 > 2.95), 0, r.H)
for i in range(11):
    x = (i + 0.5) * W3 / 11 - W3 / 2
    if abs(x) > 0.36:  # the spout comes out there
        r.stroke([(x, yy(0.80)), (x, yy(0.36))], [0.24, 0.03], [0.060, 0.045], 0.8)
        r.stroke([(x, yy(0.78)), (x, yy(0.50))], [0.09, 0.02], [0.10, 0.07], 0.5)
for at, w, h in ((0.86, 0.045, 0.075), (2.93, 0.05, 0.08), (3.04, 0.022, 0.05)):
    r.stroke([(-W3 / 2, yy(at)), (W3 / 2, yy(at))], w, h)
# The neck: whorls between thunder squares.
ny = (3.04 + LP) / 2
for i in range(12):
    x = (i + 0.5) * W3 / 12 - W3 / 2
    if i % 2:
        a = np.linspace(0, 2 * math.pi, 30)
        r.stroke(np.stack([x + np.cos(a) * 0.15, yy(ny) + np.sin(a) * 0.15], 1), 0.03, 0.07)
        for q in range(4):
            b = q * math.pi / 2
            r.stroke(spline([(x + 0.03 * math.cos(b), yy(ny) + 0.03 * math.sin(b)), (x + 0.09 * math.cos(b + 0.6), yy(ny) + 0.09 * math.sin(b + 0.6)), (x + 0.13 * math.cos(b + 1.4), yy(ny) + 0.13 * math.sin(b + 1.4))], 10), [0.03, 0.03, 0.008], 0.07)
    else:
        for q in (0.19, 0.12, 0.05):
            r.stroke([(x - q, yy(ny) - q * 0.8), (x + q, yy(ny) - q * 0.8), (x + q, yy(ny) + q * 0.8), (x - q, yy(ny) + q * 0.8), (x - q, yy(ny) - q * 0.8)], 0.022, 0.06)
n = fbm(np.stack([X * 0.9, Y * 0.9, X * 0], -1), 4, 3)
r.H = r.H * (1 - 0.45 * smooth(0.22, 0.55, n)) + 0.012 * fbm(np.stack([X * 3, Y * 3, X * 0 + 3], -1), 3, 5)
p = r.part(7600, 'bronze')
p.v[:, 1] += LP / 2
belly = wrap(p, rf, zf, 0, 3.3)
belly.uv[:] = 0
old_bronze(belly, 3, 0.55, soot, 0.62)
belly = kit.to_mesh(belly, 'ding.belly', 60)
for a in SP:
    C.put(belly, 'ding.belly', A0 @ R('Z', a))

# Lip, neck back, inside and floor of the bowl.
body = lathe([(0.02, 3.42), (1.2, 3.44), (2.06, 3.62)], 48, 'bronze')
lip = lathe([(3.15, 6.84), (3.34, 6.92), (3.58, 7.02), (3.66, 7.10), (3.66, 7.32), (3.60, LIP), (3.24, LIP), (3.12, 7.33), (3.05, 7.05), (2.98, 6.4)], 96, 'bronze', lambda a, i: 1 + 0.004 * np.sin(a * 5 + i))
out = [body, lip]
# Fins down the seams of the mould, above each leg.
fin = [(0, 0)]
for k in range(7):
    z0 = 0.06 + k * 0.37
    fin += [(0.24, z0), (0.24, z0 + 0.15), (0.16, z0 + 0.17), (0.16, z0 + 0.23), (0.24, z0 + 0.25), (0.24, z0 + 0.31), (0.05, z0 + 0.33)]
fin += [(0, 2.66)]
fn = extrude(fin, 0.13, 0.02, 'bronze', grain=1).rot('X', 90)
fv = fn.v.copy()
s_ = 0.42 + fv[:, 2]
fn.v[:, 0] = rf(s_) - 0.03 + fv[:, 0]
fn.v[:, 2] = zf(s_)
for a in SP:
    out.append(fn.copy().rot('Z', a + 60))
    # Characters cast into the lip.
for a, text in ((-52, '日月神教'), (-128, '炼器峰'), (68, '日月神教'), (188, '炼器峰')):
    t = glyph_solid(text, 0.20, 0.018, 'bronze', 0.006, 1.35, plain=True)
    q = t.v.copy()
    b = q[:, 0] / 3.66
    t.v = np.stack([(3.66 + q[:, 2]) * np.cos(b), (3.66 + q[:, 2]) * np.sin(b), 7.21 + q[:, 1]], 1)
    t.dye(1.6)
    out.append(t.rot('Z', a))
# Ears: square loops with a rope laid round them, on the lip, left and right as the visitor sees them.
for a in (45.0, 225.0):
    P = spline([(-0.62, 0, 0), (-0.63, 0, 0.7), (-0.62, 0, 1.45), (-0.46, 0, 1.80), (0, 0, 1.90), (0.46, 0, 1.80), (0.62, 0, 1.45), (0.63, 0, 0.7), (0.62, 0, 0)], 34)
    e = sweep(P, [(-0.21, -0.17), (-0.17, -0.21), (0.17, -0.21), (0.21, -0.17), (0.21, 0.17), (0.17, 0.21), (-0.17, 0.21), (-0.21, 0.17)], 1.0, up=(0, 1, 0), mat='bronze')
    for s in (-1, 1):
        t = np.linspace(0, 1, 44)
        Q = np.stack([np.interp(t, np.linspace(0, 1, 34), P[:, k]) for k in range(3)], 1) + np.array([0, s * 0.215, 0])
        for ph in (0, math.pi):
            w = t * 40 + ph
            QQ = Q.copy()
            c = np.array([0, 0, 0.75])
            d = Q - c
            d[:, 1] = 0
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            QQ += d * (0.055 * np.cos(w))[:, None] + np.array([0, 1.0, 0]) * (0.05 * np.sin(w) * s)[:, None]
            e = join([e, tube(QQ, 0.05, 4, mat='bronze')])
    e.rot('X', -7).move(0, 0, LIP - 0.12).rot('Z', 90)
    out.append(e.move(3.42, 0, 0).rot('Z', a))
# Legs: a beast bites each one off the belly.
mask = Relief(1.9, 1.7, 0.013)
taotie(mask, 0, 0.0, 0.62, 0.17, jaw=True)
mask.H = np.maximum(mask.H, 0)
mX, mY = mask.grid()
mask.H = mask.H * smooth(0.95, 0.80, np.abs(mX))
mp = mask.part(1000, 'bronze')
for i, a in enumerate(SP):
    pr = [(0.50, 0.0), (0.56, 0.05), (0.55, 0.24), (0.46, 0.34), (0.40, 0.55), (0.385, 1.0), (0.42, 1.45), (0.54, 1.72), (0.68, 1.95), (0.74, 2.35), (0.70, 2.75), (0.56, 3.1)]
    leg = lathe(pr, 28, 'bronze', lambda b, k: 1 + (0.045 * np.cos(b * 9) if 3 <= k <= 6 else 0))
    f = wrap(mp.copy(), lambda s: np.interp(s, [-0.85, -0.3, 0.2, 0.85], [0.46, 0.66, 0.74, 0.60]), lambda s: 2.28 + s * 0.98, 0, 0.68)
    leg = join([leg, f])
    leg.v[:, 0] += 2.62 + 0.10 * np.clip((1.4 - leg.v[:, 2]) / 1.4, 0, 1)
    out.append(leg.move(0, 0, D0 - 0.04).rot('Z', a + 60))
b = join(out)
b.grow(0.2)
old_bronze(b, 9, 0.6, soot, 0.55)
hot = np.exp(-((b.v[:, 2] - 7.2) / 0.16) ** 2) * (np.hypot(b.v[:, 0], b.v[:, 1]) < 3.2)
b.c = b.c * (1 + 0.8 * hot)[:, None]
C.put(b, 'ding.vessel', A0, angle=42)

# ------------------------------------------------------------ what is molten
def crust(p, seed, lo=0.10, hi=1.0, freq=1.1, skin=0.35):
    """Slag swims on it: dark skins with bright seams between."""
    v = p.v
    q = fbm(v * freq + seed, 4, seed)
    seam = np.exp(-(q / 0.10) ** 2)
    k = np.clip(lo + (hi - lo) * np.maximum(seam, smooth(-0.05, -0.4, q)), 0.03, 2)
    k = k * skin + k * (1 - skin)
    p.c = 0.7 + 0.5 * np.stack([k, k, k], 1)  # the page draws the skin and its cracks; this only says where it runs cooler
    return p


def disc(r_, k, rings, z):
    v = [np.array([[0, 0, z]])]
    for q in range(1, rings + 1):
        a = np.arange(k) * 2 * math.pi / k + 0.5 * q * 2 * math.pi / k
        v.append(np.stack([np.cos(a) * r_ * q / rings, np.sin(a) * r_ * q / rings, a * 0 + z], 1))
    f = [[0, 1 + i, 1 + (i + 1) % k, -1] for i in range(k)]
    for q in range(1, rings):
        A, B = 1 + (q - 1) * k, 1 + q * k
        for i in range(k):
            j = (i + 1) % k
            f += [[A + i, B + i, A + j, -1], [B + i, B + j, A + j, -1]]
    p = Part(np.concatenate(v), f, None, 'molten')
    if face_normals(p.v, p.f)[:, 2].sum() < 0:
        p.flip()
    p.uv = p.v[np.maximum(p.f, 0)][..., :2].copy()
    return p


m = disc(3.06, 40, 12, MELT)
C.put(crust(m, 5, 0.16, 1.0, 0.9), 'ding.melt', A0, flags='noshadow')


def strip(P, w, seed, lo=0.12):
    """A flat ribbon of melt along a line, w wide, five vertices across; v along the flow."""
    P = np.asarray(P, float)
    t = np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    n_ = np.cross([0, 0, 1.0], t)
    n_ /= np.linalg.norm(n_, axis=1, keepdims=True)
    w = np.broadcast_to(np.asarray(w, float), (len(P),))
    u = np.array([-0.5, -0.25, 0, 0.25, 0.5])
    V = P[:, None] + n_[:, None] * (u[None, :, None] * w[:, None, None])
    ids = np.arange(len(P) * 5).reshape(len(P), 5)
    p = Part(V.reshape(-1, 3), quads(ids), None, 'molten')
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    uu = np.stack([np.broadcast_to(u[None] * w[:, None], (len(P), 5)), np.broadcast_to(L[:, None], (len(P), 5))], -1).reshape(-1, 2)
    p.uv = uu[p.f]
    if face_normals(p.v, p.f)[:, 2].sum() < 0:
        p.flip()
    crust(p, seed, lo, 1.0, 1.6)
    # Cooler at the banks.
    edge = np.tile([0.55, 1, 1.2, 1, 0.55], len(P))
    p.c = np.clip(p.c * edge[:, None], 0.02, 2)
    return p


kerb = [kit.to_mesh(stone((1.10, 0.30, 0.30), 300 + k, 0.55, 0.010, 0.05, mat='step').grow(0.15).dye(0.42 + 0.08 * k), f'kerb{k}') for k in range(3)]


def kerbs(P, off, z=0.0):
    """Kerb stones along both sides of a line (xy points), off from its middle."""
    P = np.asarray(P, float)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]
    for s in (-1, 1):
        x = 0.0
        while x < L[-1] - 0.35:
            w = min(g.uniform(0.85, 1.35), L[-1] - x)
            q = x + w / 2
            p_ = np.array([np.interp(q, L, P[:, k]) for k in range(P.shape[1])])
            d = np.array([np.interp(min(q + 0.1, L[-1]), L, P[:, k]) - np.interp(max(q - 0.1, 0), L, P[:, k]) for k in range(2)])
            d /= np.linalg.norm(d)
            c = p_[:2] + s * off * np.array([-d[1], d[0]])
            zz = z + (p_[2] if P.shape[1] > 2 else 0)
            C.put(kerb[int(g.integers(3))], 'kerb', T(c[0], c[1], zz + g.normal(0, 0.008)) @ R('Z', math.degrees(math.atan2(d[1], d[0])) + g.normal(0, 1.2)) @ R('X', g.normal(0, 1.5)) @ S((w - 0.02) / 1.10, g.uniform(0.9, 1.15), 1))
            x += w


a_ = np.linspace(0, 2 * math.pi, 145)
circle = np.stack([np.cos(a_) * RING_R, np.sin(a_) * RING_R, a_ * 0 + 0.105], 1)
C.put(strip(circle, 0.62, 11), 'ring.melt', A0, flags='noshadow')
kc = circle[::2].copy()
kc[:, :2] += RC
kerbs(kc[:, :2], 0.45, 0.02)

pour = []
for i, a in enumerate(SP):
    d = np.array([math.cos(math.radians(a)), math.sin(math.radians(a))])
    at = lambda q, z: np.array([d[0] * q, d[1] * q, z])
    # The spout: a trough the beast's tongue makes, and a lip under it.
    P = [(2.95, 0, 4.50), (3.55, 0, 4.44), (4.00, 0, 4.32), (4.14, 0, 4.24)]
    tr = sweep(P, [(-0.32, 0.10), (-0.27, -0.12), (-0.12, -0.22), (0.12, -0.22), (0.27, -0.12), (0.32, 0.10), (0.22, 0.10), (0.18, -0.04), (0.08, -0.10), (-0.08, -0.10), (-0.18, -0.04), (-0.22, 0.10)], [1, 1.05, 1.0, 0.92], up=(0, 0, 1), mat='bronze')
    ringlet = [tube([(q, -0.30, 4.50 - (q - 3.4) * 0.12), (q, -0.2, 4.30 - (q - 3.4) * 0.12), (q, 0.2, 4.30 - (q - 3.4) * 0.12), (q, 0.30, 4.50 - (q - 3.4) * 0.12)], 0.045, 5, mat='bronze') for q in (3.55, 3.85)]
    tr = join([tr] + ringlet)
    old_bronze(tr, 20 + i, 0.2, 0.55, 0.5)
    C.put(tr.rot('Z', a), 'spout', A0)
    # The melt in it, then the fall: a rope that thins as it speeds up and twists a little.
    t = np.linspace(0, 1, 16)
    fall = [at(2.95, 4.47), at(3.55, 4.42), at(3.98, 4.33)] + [at(4.12 + 0.68 * q, 4.26 - 2.70 * q ** 1.9 - 0.12 * q) for q in t[1:]]
    fall = np.array(fall)
    side = np.array([-d[1], d[0], 0])
    q = np.linspace(0, 1, len(fall))
    fall += side * (0.035 * np.sin(q * 17 + i) * smooth(0.3, 0.8, q))[:, None]
    rr = np.interp(q, [0, 0.15, 0.3, 0.6, 1], [0.15, 0.16, 0.15, 0.115, 0.10])
    f_ = tube(fall, rr, 9, mat='molten')
    f_.c = np.clip((1.15 - 0.35 * noise(f_.v * np.array([5, 5, 1.2]) + i, 4))[:, None] * np.array([1.0, 1.25, 1.4]), 0, 2)
    pour.append(f_)
    for k in range(3):  # drops and strands beside it
        s0, s1 = sorted(g.uniform(0.35, 1.0, 2))
        idx = np.linspace(s0, min(s1, s0 + 0.28), 6) * (len(fall) - 1)
        Q = np.stack([np.interp(idx, np.arange(len(fall)), fall[:, c]) for c in range(3)], 1) + side * g.uniform(-0.2, 0.2) + np.r_[d, 0] * g.uniform(-0.08, 0.14)
        s_ = tube(Q, [0.006, 0.022, 0.030, 0.026, 0.016, 0.006], 5, mat='molten')
        s_.dye(1.0)
        pour.append(s_)
    # The basin it falls into.
    c = RC + d * 4.95
    bs = lathe([(0.98, D0 - 0.05), (1.02, D0 + 0.26), (0.95, D0 + 0.36), (0.74, D0 + 0.36), (0.66, D0 + 0.24), (0.60, D0 + 0.10)], 26, 'step', lambda b, k: 1 + 0.03 * np.sin(b * 3 + k) + 0.02 * np.sin(b * 7))
    bs.v += 0.02 * fbm(bs.v * 2.2 + i, 3, 40 + i)[:, None]
    bs.dye(0.32).bare(fbm(bs.v * 2 + i, 3, 3) > 0.3)
    C.put(bs, 'basin', T(c[0], c[1], 0), lit=False)
    dm = disc(0.72, 18, 3, D0 + 0.27)
    dm.dye(1.25)
    C.put(dm, 'basin.melt', T(c[0], c[1], 0), flags='noshadow')
    # Over the dais, down its side, across the court.
    ap = 7.86 / max(math.cos(math.radians((a + 22.5) % 45 - 22.5)), 0.9)
    path = [at(q, D0 + 0.235 - 0.02 * (q - 5.6)) for q in np.linspace(5.55, ap - 0.15, 7)] + [at(ap + 0.18, D0 + 0.10), at(ap + 0.55, 0.62), at(ap + 0.95, 0.20)] + [at(q, 0.115) for q in np.linspace(ap + 1.3, 12.75, 8)]
    path = np.array(path)
    wob = side * (0.06 * np.sin(np.linspace(0, 6, len(path)) + i))[:, None]
    w = np.interp(np.arange(len(path)), [0, 6, 8, 9, len(path) - 1], [0.46, 0.44, 0.34, 0.42, 0.5])
    C.put(strip(path + wob, w, 14 + i, 0.3), 'channel.melt', A0, flags='noshadow')
    PP = (path + wob)[:, :3] + np.r_[RC, 0]
    kerbs(PP[:7], 0.36, 0.03)
    q0 = PP[9:].copy()
    kerbs(q0[:, :2], 0.38, 0.02)
    # The chute: a stone gutter let into the side of the dais.
    n0 = d * (ap + 0.42) + RC
    ch = join([stone((0.34, 1.62, 0.34), 60 + i, 0.4, 0.015, 0.07, mat='step').rot('X', -38).move(s * 0.42, -0.02, 0.62) for s in (-1, 1)] + [stone((0.95, 1.7, 0.30), 66 + i, 0.4, 0.015, 0.05, mat='step').rot('X', -38).move(0, 0.02, 0.38)])
    ch.dye(0.4)
    C.put(ch, 'chute', T(n0[0], n0[1], 0) @ R('Z', a - 90) @ R('Z', 180))
    C.lamp((c[0], c[1], D0 + 0.9), 1.4, 9, 0.9, 0.6, 0.10)
    m0 = RC + d * 10.6
    C.lamp((m0[0], m0[1], 0.7), 0.6, 7, 0.85, 0.5, 0.06)
pr = join(pour)
C.put(pr, 'pour', A0, flags='noshadow')

# ------------------------------------------------------------ the dais
RAD = 8.5
AP = RAD * math.cos(math.pi / 8)
SW = 2 * RAD * math.sin(math.pi / 8)
fr = Relief(SW - 0.9, 0.56, 0.0125)
gg = rng(8)
for k in range(9):
    x = (k - 4) * (SW - 1.0) / 9
    fr.cloud(x, -0.04, 0.17, gg, 0.055, 1 if k % 2 else -1)
fr.border(0.05, 0.05, 0.015)
fp = kit.to_mesh(fr.part(1100, 'carved').rot('X', 90).grow(0.35).dye(0.62), 'dais.frieze')
for k in range(8):
    a = k * 45.0
    M = A0 @ R('Z', a + 90) @ T(0, -AP, 0)
    w = wall(SW, 1.0, 200 + k % 3, course=(0.5, 0.52), length=(1.1, 1.9), batter=0.02, bulge=0.04, mat='ashlar', cell=0.7)
    w.dye(0.62)
    if k % 8 == 6:
        continue
    C.put(w, 'dais.wall', M @ T(-SW / 2, 0, 0), lit=True)
    C.put(fp, 'dais.frieze', M @ T(0, -0.045, 0.52) @ R('X', g.normal(0, 0.4)))
corner = [np.array([math.cos(math.radians(22.5 + 45 * k)), math.sin(math.radians(22.5 + 45 * k))]) for k in range(9)]
for (r0, z0, h0, w0) in ((RAD + 0.05, 1.08, 0.24, 0.62), (RAD + 0.14, 0.09, 0.22, 0.60)):
    for k in range(8):
        A, B = corner[k] * r0, corner[k + 1] * r0
        L = np.linalg.norm(B - A)
        if k == 5 and z0 < 1:
            continue
        x, n_ = 0.0, 0
        d = (B - A) / L
        yaw = math.degrees(math.atan2(d[1], d[0]))
        cuts = np.sort(np.r_[0, np.cumsum(g.dirichlet(np.full(4, 9)))[:-1], 1]) * L
        for u, v in zip(cuts[:-1], cuts[1:]):
            q = A + d * (u + v) / 2 - np.array([d[1], -d[0]]) * (w0 / 2 - 0.05)
            sid = 400 + int(g.integers(4))
            nm = f'dais.cap{sid}'
            me = bpy.data.meshes.get(nm) or kit.to_mesh(stone((1.6, w0, h0), sid, 0.5, 0.014, 0.08, mat='step').grow(0.2).dye(0.62), nm)
            C.put(me, 'dais.cap', A0 @ T(q[0], q[1], z0 + g.normal(0, 0.006)) @ R('Z', yaw + g.normal(0, 0.5)) @ R('X', g.normal(0, 0.8)) @ S((v - u - 0.015) / 1.6, 1, 1))


def oct_(a):
    b = (a + math.pi / 8) % (math.pi / 4) - math.pi / 8
    return AP / np.cos(b)


# Its floor: wedges laid round the middle, black with a thousand spills.
top = []
fr_ = [0.0, 0.30, 0.52, 0.735, 0.945]
for i, n_ in enumerate((5, 12, 18, 24)):
    for k in range(n_):
        a0, a1 = (k + 0.06) / n_ * 2 * math.pi, (k + 0.94) / n_ * 2 * math.pi
        A = np.linspace(a0, a1, 4)
        f0, f1 = fr_[i] + 0.004, fr_[i + 1] - 0.004
        rows = np.array([f0, f0 + 0.012, (f0 + f1) / 2, f1 - 0.012, f1])
        z = np.array([-0.018, 0, 0.004, 0, -0.018])
        ox = oct_(A)[None] * rows[:, None]
        V = np.stack([ox * np.cos(A), ox * np.sin(A), np.broadcast_to(z[:, None], ox.shape) + D0 + g.normal(0, 0.006)], -1)
        pt = Part(V.reshape(-1, 3), quads(np.arange(20).reshape(5, 4)), None, 'paving')
        pt.dye(np.clip(g.normal(0.55, 0.10), 0.3, 0.9))
        pt.m[:, 0] = np.repeat([0.6, 1, 1, 1, 0.6], 4)
        top.append(pt)
tp = join(top)
if face_normals(tp.v, tp.f)[:, 2].sum() < 0:
    tp.flip()
tp.lay(0.3, np.full(len(tp.v), -0.03))
sooty(tp, lambda v: 0.85 * np.exp(-(np.hypot(v[:, 0], v[:, 1]) / 5.0) ** 2) + 0.25 * fbm(v * 0.5, 3, 4))
C.put(tp, 'dais.floor', A0, lit=True, angle=30)
bed = lathe([(AP * 0.97, D0 - 0.05), (0.0, D0 - 0.045)], 8, 'soil', ph=math.pi / 8).dye(0.35)
C.put(bed, 'dais.bed', A0)
st = steps(-2.5, 2.5, -2.45, 0.05, 0.0, D0, 8, 55, hollow=0.03)
st.c = st.c * 0.75
C.put(st, 'dais.steps', A0 @ T(0, -AP, 0), lit=True)
for s in (-1, 1):
    ck = stone((0.46, 2.75, 0.42), 71 + s, 0.5, 0.014, 0.08, mat='step').grow(0.2).dye(0.62)
    C.put(ck, 'dais.cheek', A0 @ T(s * 2.76, -AP - 1.16, 0.60) @ R('X', 24.5))

# ------------------------------------------------------------ the light on the relics' faces
import json as _j
META = _j.load(open(os.path.join(HERE, 'relics.json')))
for i, (rid, h) in enumerate(META.items()):
    p = np.array(h['at'])
    # What carries it shines up at the face the visitor sees (client/scripts/stage/forge-qi.mjs lets these lamps ride along).
    c = EYE[:2] - p[:2]
    c /= np.linalg.norm(c)
    C.lamp((p[0] + c[0] * 4.2, p[1] + c[1] * 4.2, max(1.4, p[2] - 3.4)), 1.15, 7.5, 0.98, 0.9, 0.04)
    if rid == 'talktuahbank':  # the fire looks over the lip onto the gold
        C.lamp((p[0] + c[0] * 1.2, p[1] + c[1] * 1.2, p[2] + 3.6), 0.48, 6.5, 0.95, 0.9, 0.06)

# The great fire over the mouth of the ding: its flame, its smoke and its light are in client/src/stage/scene/fx.ts.
C.fire((RC[0], RC[1], MELT), 5.7, 3.4, 'ding')
C.save()
