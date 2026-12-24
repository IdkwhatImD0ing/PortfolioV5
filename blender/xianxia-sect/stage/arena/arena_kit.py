"""What the arena and the summit share: their places, floors of irregular slabs whose joints follow a drawing, war
banners in a strong wind, heavy chains, stairs cut in stone with chain rails, turned and curved masonry."""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'terrace'), HERE]
import kit as K
import parts as Q
from kit import Geo, R, S, T, TAU, along, frame, noise, rng, smooth, unit

UP = np.array([0, 0, 1.0])
NOTO = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
BRUSH = os.path.join(K.STAGE, 'in', 'terrace', 'sect-brush.woff2')
# The page's wind (day.ts): it comes from where the late-morning sun stands and blows towards the visitor.
WIND = unit([0.8, -0.3, 0])


def P(x, y, z):
    return np.array([x, -z, y], float)


def base(at, yaw):
    """A stop's own plan (x right, y away from the entrance, z up) in Blender's world."""
    return T(at[0], -at[2], at[1]) @ R('Z', yaw)


def move(v, m):
    return K.move(np.asarray(v, float).reshape(-1, 3), m)


def page(p):
    return [round(float(v), 3) for v in (p[0], p[2], -p[1])]


# ---------------------------------------------------------------- floors
def outline_seeds(line, step, off, r, closed=False):
    """Pairs of points on both sides of a line: the joint between their stones is the line itself."""
    p = np.asarray(line, float)
    if closed:
        p = np.vstack([p, p[:1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    n = max(3, int(round(d[-1] / step)))
    s = (np.arange(n) + (0.0 if closed else 0.5)) * d[-1] / n
    s = s + r.uniform(-0.16, 0.16, n) * step
    q = np.stack([np.interp(s % d[-1], d, p[:, k]) for k in (0, 1)], 1)
    e = np.stack([np.interp((s + 0.05) % d[-1], d, p[:, k]) - np.interp((s - 0.05) % d[-1], d, p[:, k]) for k in (0, 1)], 1)
    e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
    nn = np.stack([-e[:, 1], e[:, 0]], 1)
    return np.concatenate([q + nn * off, q - nn * off])


def fill_seeds(fixed, inside, box, near, far, r):
    """Loose points between the fixed ones, nearer together or further apart from place to place."""
    out = list(map(tuple, fixed))
    pts = Q.strewn(r, box, near, far)
    f = np.asarray(fixed).reshape(-1, 2)
    for p in pts:
        if inside(p) and (not len(f) or np.min(np.hypot(*(f - p).T)) > near * 0.86):
            out.append(tuple(p))
    return np.array(out)


def lay(g, r, pts, reach, look, top, gap=0.02, settle=0.012, tilt=0.006, bevel=(0.014, 0.034), inset=0.12, thick=0.09, least=0.12):
    """Flagstones round pts. look(middle) gives (material, tint) or None for no stone; top(middle) its height."""
    n = 0
    for p, c in zip(pts, Q.cells(pts, reach)):
        if len(c) < 3:
            continue
        what = look(p)
        if what is None:
            continue
        c = Q.tidy(c, least)
        if len(c) < 3:
            continue
        m = c.mean(0)
        l = np.linalg.norm(c - m, axis=1, keepdims=True)
        c = m + (c - m) * np.maximum(0.5, 1 - gap * r.uniform(0.6, 1.9) / np.maximum(l, 0.05))
        z = top(m) + r.normal(0, settle)
        v, q, t = K.slab(c, z - thick, z, b=r.uniform(*bevel), inset=inset, r=r, amount=0.006, bedded=True)
        v[len(c):, 2] += (v[len(c):, :2] - m) @ r.normal(0, tilt, 2)
        g.add(v, q, t, what[0], tint=what[1], grow=Q.rims(v, len(c), 2, 0.55))
        n += 1
    return n


def scar(g, r, a, b, width, z, mat='basalt'):
    """The long cut a blade left: dark in the middle, broken pale stone along its lips. Lies on the floor."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    ln = np.linalg.norm(d)
    d = d / ln
    nn = np.array([-d[1], d[0]])
    n = max(6, int(ln / 0.35))
    s = np.linspace(0, 1, n)
    w = width * np.sin(np.clip(s * 1.04, 0, 1) * math.pi) ** 0.45 * (1 + 0.35 * noise(np.stack([s * ln * 1.3, s * 0 + a[0], s * 0], 1), 5))
    bow = 0.02 * ln * np.sin(s * math.pi) * r.normal(0, 1)
    c = a + d * (s * ln)[:, None] + nn * bow[:, None]
    lip = 0.5 + 0.5 * noise(np.stack([s * ln * 2.7, s * 0 + a[1], s * 0 + 3], 1), 6)
    rows = [c - nn * (w * (1.1 + 0.5 * lip))[:, None], c - nn * (w * 0.55)[:, None], c, c + nn * (w * 0.55)[:, None], c + nn * (w * (1.1 + 0.5 * lip[::-1]))[:, None]]
    zz = [z - 0.004, z + 0.014, z + 0.003, z + 0.014, z - 0.004]
    v = np.concatenate([np.concatenate([p, np.full((n, 1), h)], 1) for p, h in zip(rows, zz)])
    i = np.arange(5 * n).reshape(5, n)
    q = lambda k: np.stack([i[k, :-1], i[k, 1:], i[k + 1, 1:], i[k + 1, :-1]], 1)[:, ::-1]
    g.add(v, np.concatenate([q(0), q(3)]), None, 'step', tint=1.35)
    g.add(v, np.concatenate([q(1), q(2)]), None, mat, tint=0.55)


# ---------------------------------------------------------------- cloth
def emblem_lines(k=36):
    """The sun lying in the moon, as flat faces round (0, 0) with radius 1."""
    a0 = math.radians(28)
    ang = np.linspace(math.pi - a0, 2 * math.pi + a0, k)
    out = np.stack([np.cos(ang), np.sin(ang)], 1)
    c = np.array([0, 0.42])
    ra = np.linalg.norm(out[0] - c)
    b0, b1 = math.atan2(*(out[0] - c)[::-1]), math.atan2(*(out[-1] - c)[::-1])
    b0 = b0 if b0 > 0 else b0 + TAU
    an = np.linspace(b0, TAU + b1, k)
    inn = c + np.stack([np.cos(an), np.sin(an)], 1) * ra
    # A round sun and its flames, kept apart from it: a star would make another sign of it.
    m = 36
    a = np.arange(m) * TAU / m
    V = [np.concatenate([out, (out + inn) / 2, inn])]
    i = np.arange(3 * k).reshape(3, k)
    q = np.concatenate([np.stack([i[j, :-1], i[j, 1:], i[j + 1, 1:], i[j + 1, :-1]], 1) for j in (0, 1)])
    V.append(np.concatenate([c + np.stack([np.cos(a), np.sin(a)], 1) * 0.36, c[None]]))
    s = 3 * k + np.arange(m)
    t = [np.stack([s, np.roll(s, -1), np.full(m, 3 * k + m)], 1)]
    n = 3 * k + m + 1
    rays = 14
    for j in range(rays):
        b_ = j / rays * TAU
        f = 0.60 if j % 2 else 0.54
        w = 0.15
        bend = 0.05 if j % 2 else 0.0
        pts = [(0.42, b_ - w), (0.42, b_ + w), (f, b_ + bend), (0.50, b_ + w * 0.75 + bend)]
        V.append(c + np.array([[math.cos(x) * r_, math.sin(x) * r_] for r_, x in pts]))
        t.append(np.array([[n, n + 1, n + 3], [n, n + 3, n + 2]]))
        n += 4
    return np.concatenate(V), q, np.concatenate(t)


def finer(v, t, most):
    """Halves the longest side of every triangle until none is longer than most: flat letters that must follow a cloth."""
    v, t = [tuple(p) for p in v], [tuple(x) for x in t]
    mid = {}
    out = []
    while t:
        a = t.pop()
        L = [math.dist(v[a[k]], v[a[(k + 1) % 3]]) for k in range(3)]
        k = int(np.argmax(L))
        if L[k] <= most:
            out.append(a)
            continue
        i, j, o = a[k], a[(k + 1) % 3], a[(k + 2) % 3]
        key = (min(i, j), max(i, j))
        if key not in mid:
            mid[key] = len(v)
            v.append(((v[i][0] + v[j][0]) / 2, (v[i][1] + v[j][1]) / 2))
        m = mid[key]
        t += [(i, m, o), (m, j, o)]
    return np.array(v), np.array(out)


def ring_lines(r0, r1, n=40):
    a = np.arange(n) / n * TAU
    c = np.stack([np.cos(a), np.sin(a)], 1)
    i = np.arange(n)
    j = (i + 1) % n
    return np.concatenate([c * r1, c * r0]), np.stack([i, j, j + n, i + n], 1)


def emblem_ming():
    """明, sun and moon in one character, in a ring. Turned round: the wind blows the cloth towards the visitor, who sees
    it from the side where x runs to the left."""
    v, t = K.glyph('明', 1.24, 0.0, 0.0, NOTO, 1)
    p, t = finer(v[:, [0, 2]] * [-1.05, 1.05], t[:, ::-1], 0.42)
    c, q = ring_lines(0.90, 1.0)
    return np.concatenate([c, p]), q, t + len(c)


def emblem_fire():
    """The holy fire: three tongues over a bowl."""
    V, Q_, n = [], [], 0
    s = np.linspace(0, 1, 12)
    for x0, y0, h, w, b, k in ((0.0, -0.36, 1.42, 0.27, 0.16, 1), (-0.30, -0.34, 0.92, 0.19, -0.20, -1), (0.31, -0.34, 1.02, 0.19, 0.22, 1)):
        cx = x0 + b * s * 1.0 + 0.13 * k * np.sin(s * 4.6) * s
        cy = y0 + h * s
        ww = w * np.sin(np.pi * np.clip(s * 0.86 + 0.14, 0, 1)) ** 0.8 * (1 - 0.25 * s)
        V.append(np.concatenate([np.stack([cx - ww, cy], 1), np.stack([cx, cy + 0.04], 1), np.stack([cx + ww, cy], 1)]))
        i = np.arange(36).reshape(3, 12) + n
        Q_.append(np.concatenate([np.stack([i[j, :-1], i[j + 1, :-1], i[j + 1, 1:], i[j, 1:]], 1) for j in (0, 1)]))
        n += 36
    a = np.linspace(math.pi * 1.04, math.pi * 1.96, 16)
    bowl = np.concatenate([np.stack([np.cos(a) * 0.82, np.sin(a) * 0.62 - 0.34], 1), np.stack([np.cos(a) * 0.66, np.sin(a) * 0.36 - 0.36], 1)])
    i = np.arange(15) + n
    V.append(bowl)
    Q_.append(np.stack([i, i + 1, i + 17, i + 16], 1))
    return np.concatenate(V), np.concatenate(Q_), np.zeros((0, 3), int)


EMBLEMS = {'moon': emblem_lines, 'ming': emblem_ming, 'fire': emblem_fire}


def banner(seed, w, h, lean=(18, 52), wave=0.32, tails=2, nx=20, ny=44, emblem=1.0, drop=26.0, edge=True, sign='moon'):
    """Cloth on a crossarm in a strong wind that blows along +y; x runs along the arm, the arm is at z 0. Returns the
    cloth and what is sewn on it. Both keep their origin far below (drop), so that the page's wind has a long lever."""
    r = rng('banner', seed)
    # Its fall: more and more lifted further down, with waves that run down it and grow.
    fine = np.linspace(0, 1, 240)
    ph, k = r.uniform(0, TAU), r.uniform(1.25, 1.8)
    f_ang = np.radians(lean[0] + (lean[1] - lean[0]) * fine ** 0.8) + (0.20 + 0.85 * fine ** 1.1) * wave * 1.5 * np.sin(k * TAU * fine + ph) + 0.12 * np.sin(3.3 * TAU * fine + ph * 2) * fine
    f_y = np.concatenate([[0], np.cumsum(np.sin(f_ang[1:]) * h / 239)])
    f_z = -np.concatenate([[0], np.cumsum(np.cos(f_ang[1:]) * h / 239)])
    fo, po = r.uniform(2.6, 3.6), r.uniform(0, 6, 3)
    skew = r.normal(0, 1)

    def shape(u, v, loose=0.0):
        """Where the place (u across, v down) of the flat cloth is; loose: how far a torn strip goes its own way."""
        ang, y, z = (np.interp(v, fine, q) for q in (f_ang, f_y, f_z))
        belly = 0.34 * (1 - (2 * u) ** 2) * smooth(0, 0.35, v) * (1 - 0.35 * v)
        folds = 0.055 * np.sin(u * TAU * fo + 3 * v + po[0]) * (0.35 + 0.9 * v)
        cross = 0.16 * v * np.sin(TAU * (1.1 * v + 0.55 * u) + po[1])
        off = belly + folds + cross + loose * 0.5
        x = u * w * (1 - 0.05 * smooth(0, 0.3, v) - 0.05 * v) + 0.10 * w * v ** 1.6 * skew + 0.05 * w * np.sin(4 * v + ph) * v + loose * 0.10
        return np.stack([x, y + off * np.cos(ang), z + off * np.sin(ang)], -1)
    # The hem: cut into tails, frayed, and torn upwards here and there. Between two tears a strip hangs on its own.
    c = np.arange(nx + 1) / nx - 0.5
    line = np.ones(nx + 1)
    if tails == 2:
        line = 0.78 + 0.22 * np.clip(np.abs(c) * 2 / 0.8, 0, 1)
    elif tails == 3:
        line = 0.85 + 0.15 * np.abs(np.cos(c * 3 * math.pi)) ** 0.7
    elif tails == 1:
        line = 1.0 - 0.22 * np.clip(np.abs(c) * 2, 0, 1)
    tears = np.sort(r.choice(np.arange(2, nx - 1), int(r.integers(4, 8)), replace=False))
    starts = {int(i): 1 - (0.10 + r.exponential(0.12) if r.random() < 0.8 else r.uniform(0.3, 0.5)) for i in tears}
    cols, strip = [], []
    for i in range(nx + 1):
        if i in starts:
            cols += [(i, 0), (i, 1)]
        else:
            cols.append((i, 0))
    # Which strip each column's lower part belongs to.
    n_strip = len(starts) + 1
    own = r.normal(0, 1, n_strip)
    short = np.clip(r.exponential(0.05, n_strip), 0, 0.24)
    s_id = 0
    U, V, L_, SW = [], [], [], []
    t = np.linspace(0, 1, ny + 1)
    index = {}
    for i, part in cols:
        if part == 1:
            s_id += 1
        top = starts.get(i, None)
        end = line[i] - short[s_id] - abs(r.normal(0, 0.022))
        end = min(1.0, max(0.4, end))
        if top is None:
            v = t * end
        else:
            # Both sides of a tear share their rows down to where it begins, or the cloth would show slits above it.
            m = int(np.clip(round(ny * top), 2, ny - 3))
            v = np.concatenate([np.linspace(0, top, m + 1), np.linspace(top, max(end, top + 0.03), ny - m + 1)[1:]])
        lo = 1 - (0.62 + 0.0 * v)
        # A strip only goes its own way below where its tears begin.
        near = [starts[j] for j in starts if abs(j - i) <= 6]
        begin = min(near) if near else 1.0
        mine = own[s_id]
        if top is not None:
            both = (own[s_id - part] + own[s_id - part + 1]) / 2
            mine = both + (mine - both) * smooth(top, top + 0.15, v)
        loose = mine * smooth(begin, 1.05, v) * 0.55
        index[i, part] = len(U)
        U.append(np.full(ny + 1, c[i]) + (0.0 if top is None else (0.010 if part else -0.010) * smooth(top, 1, v)))
        V.append(v)
        L_.append(loose)
    U, V, L_ = np.array(U), np.array(V), np.array(L_)
    co = shape(U.ravel(), V.ravel(), L_.ravel()).reshape(len(U), ny + 1, 3)
    ids = np.arange(U.size).reshape(U.shape)
    quads = []
    for i in range(nx):
        a = index[i, 1] if (i, 1) in index else index[i, 0]
        b = index[i + 1, 0]
        qa, qb = ids[a].copy(), ids[b].copy()
        # Above the start of a tear both sides are one and the same edge.
        if (i, 1) in index:
            same = V[a] < starts[i]
            m0 = index[i, 0]
            co[a][same] = shape(np.full(same.sum(), c[i]), V[a][same])
            co[m0][V[m0] < starts[i]] = shape(np.full((V[m0] < starts[i]).sum(), c[i]), V[m0][V[m0] < starts[i]])
        quads.append(np.stack([qa[:-1], qa[1:], qb[1:], qb[:-1]], 1))
    q = np.concatenate(quads)
    uu, vv = U.ravel(), V.ravel()
    uv = np.stack([uu * w, (1 - vv) * h], -1)
    flat = np.stack([uu * w, -vv * h], -1)
    fb = lambda kx, kz, sd: K.fbm(np.stack([flat[:, 0] * kx, flat[:, 1] * kz, vv * 0 + sd + seed], 1), seed + sd, 3)
    # Sun above, water and dirt below, tide marks, dark hems, patches of another cloth.
    pale = np.clip(0.60 * smooth(0.6, 0, vv) + 0.75 * fb(0.9, 0.5, 1) + 0.25, 0, 1)
    dirt = np.clip(0.50 * smooth(0.6, 1.0, vv) + 0.85 * fb(1.3, 0.6, 2), 0, 1)
    tide = np.exp(-((fb(0.6, 0.35, 3) - 0.10) / 0.035) ** 2) * 0.30
    streak = np.clip(noise(np.stack([flat[:, 0] * 6, flat[:, 1] * 0.45, vv * 0 + seed], 1), 9), 0, 1) * 0.40
    lum = (0.84 + 0.66 * pale) * (1 - 0.50 * dirt) * (1 - streak) * (1 - tide)
    hem = np.clip((0.5 - np.abs(uu)) * w / 0.13, 0, 1)
    lum = lum * (0.60 + 0.40 * smooth(0.5, 1.0, hem)) if edge else lum
    for _ in range(int(r.integers(1, 4))):
        pu, pv, su, sv = r.uniform(-0.35, 0.35), r.uniform(0.45, 0.9), r.uniform(0.06, 0.12), r.uniform(0.025, 0.05)
        lum = np.where((np.abs(uu - pu) < su) & (np.abs(vv - pv) < sv), lum * r.choice([0.55, 1.6]), lum)
    tint = np.stack([lum, lum * (1 + 0.10 * pale - 0.02 * dirt), lum * (1 + 0.16 * pale - 0.12 * dirt)], 1)
    sway = np.clip(0.05 + 0.95 * vv ** 1.25, 0, 1)
    thin = np.clip(0.72 + 0.8 * fb(1.1, 0.7, 7) - 0.35 * dirt, 0.1, 1)
    cloth = Geo().add(co.reshape(-1, 3) + [0, 0, drop], q, None, 'cloth_white', uv[q.ravel()].reshape(-1, 4, 2), tint=tint, grow=thin, soak=sway)
    sewn = Geo()
    if emblem:
        E_, eq, et = EMBLEMS[sign]()
        rad = min(w * 0.33, 1.0) * emblem
        cy = -h * 0.22
        p = E_ * rad + [0, cy]
        pu, pv = p[:, 0] / w, -p[:, 1] / h
        pos = shape(pu, pv)
        n = np.cross(shape(pu, pv + 0.004) - pos, shape(pu + 0.004, pv) - pos)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        lum2 = 0.85 + 0.45 * noise(np.stack([p[:, 0] * 4, p[:, 1] * 4, p[:, 0] * 0], 1), seed) - 0.25 * np.clip(noise(np.stack([p[:, 0] * 11, p[:, 1] * 2, p[:, 0] * 0], 1), seed + 1), 0, 1)
        for o in (0.022, -0.022):
            fl = o < 0
            sewn.add(pos + n * o + [0, 0, drop], eq[:, ::-1] if fl else eq, et[:, ::-1] if fl else et, 'cloth_white', p[eq.ravel()].reshape(-1, 4, 2), p[et.ravel()].reshape(-1, 3, 2), tint=lum2[:, None] * np.ones(3), soak=np.clip(0.05 + 0.95 * pv ** 1.25, 0, 1))
    return cloth, sewn


def streamer_long(seed, length, width, n=40, lift=(8, 30), wave=0.5, mat='cloth_red', drop=20.0, tint=1.0):
    """A long strip tied at the origin, out in the wind along +y."""
    r = rng('long', seed)
    s = np.linspace(0, 1, n + 1)
    a = np.radians(lift[0] + (lift[1] - lift[0]) * s) + wave * s ** 0.6 * np.sin(TAU * s * r.uniform(1.4, 2.2) + r.uniform(0, 6))
    st = length / n
    y = np.concatenate([[0], np.cumsum(np.cos(a[1:]) * st)])
    z = -np.concatenate([[0], np.cumsum(np.sin(a[1:]) * st)])
    x = 0.06 * length * s * np.sin(TAU * s * r.uniform(0.8, 1.4) + r.uniform(0, 6))
    tw = 1.1 * s ** 0.5 * np.sin(TAU * s * r.uniform(0.9, 1.7) + r.uniform(0, 6)) + math.pi / 2
    side = np.stack([np.cos(tw), -np.sin(tw) * np.sin(a) * 0.4, np.sin(tw)], 1)
    w = width * (0.55 + 0.45 * smooth(0, 0.1, s)) * (1 - 0.35 * smooth(0.8, 1, s))
    c = np.stack([x, y, z], 1)
    cols = 4
    k = np.linspace(-0.5, 0.5, cols)
    v = (c[:, None] + side[:, None] * (k[None, :, None] * w[:, None, None])).copy()
    v[-3:, 1:3] -= (np.array([0.0, 0.5, 1.0])[:, None, None] * st * 1.4) * np.array([0, 1, 0])
    i = np.arange((n + 1) * cols).reshape(n + 1, cols)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([np.tile(k * width, n + 1), np.repeat(s * length, cols)], 1)
    lum = 0.9 + 0.4 * noise(np.stack([np.repeat(s * length, cols) * 0.8, np.tile(k, n + 1) * 2, np.repeat(s, cols) * 0], 1), seed)
    return Geo().add(v.reshape(-1, 3) + [0, 0, drop], q, None, mat, uv[q.ravel()].reshape(-1, 4, 2), tint=lum[:, None] * np.ones(3) * tint, grow=0.4, soak=np.clip(np.repeat(s, cols) ** 1.1, 0, 1))


# ---------------------------------------------------------------- iron
def big_link(l=2.3, w=1.42, wire=0.24, around=20, sides=8, seed=1, mat='iron'):
    v, q = Q.link_geo(l, w, wire, around, sides)
    v = v + K.vnoise(v * 2.2 + seed * 7, seed) * wire * 0.11
    rust = 1.0 + 0.45 * noise(v * 1.4 + seed, seed + 3)
    return Geo().add(v, q, None, mat, tint=np.stack([rust, rust * 0.97, rust * 0.94], 1), grow=np.clip(0.4 + 0.6 * noise(v * 1.1, seed + 5), 0, 1))


def hang(a, b, sag, pitch, n=400):
    """Points along a chain from a to b that hangs sag deep, every pitch metres."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)
    p = a + (b - a) * t[:, None]
    p[:, 2] -= sag * (1 - (2 * t - 1) ** 2)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    m = max(2, int(round(d[-1] / pitch)))
    s = np.linspace(0, d[-1], m + 1)
    return np.stack([np.interp(s, d, p[:, k]) for k in range(3)], 1)


def lay_chain(meshes, name, c, pts, r, size=1.0, m0=None, tint=1.0, twist=9):
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        m = along((a + b) / 2, (a + b) / 2 + (b - a)) @ R('X', 90 * (i % 2) + 45 + r.normal(0, twist)) @ S(size)
        K.put(meshes[int(r.integers(len(meshes)))], name, c, m if m0 is None else m0 @ m, K.tone(r, 0.12, 0.05) * tint)


# ---------------------------------------------------------------- stairs along a ridge
def smooth_line(pts, step=0.5):
    """An even walk along a Catmull-Rom curve through pts."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, 40, endpoint=False)[:, None]
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.vstack(out + [p[-2][None]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out[:, :2], axis=0), axis=1))])
    n = max(2, int(round(d[-1] / step)))
    s = np.linspace(0, d[-1], n + 1)
    return np.stack([np.interp(s, d, out[:, k]) for k in range(3)], 1)


def stairs(bank, r, line, width=2.2, rise=0.165, tread='tread', post=None, c=None, chain=None, every=2.4, sides=(-1, 1), lost=0.03, deep=0.5):
    """Steps cut to follow a line: each stone reaches under the next. Posts with a chain between them on the sides."""
    p = smooth_line(line, 0.05)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))])
    at = lambda s: np.array([np.interp(s, d, p[:, k]) for k in range(3)])
    s, z = 0.0, p[0][2]
    stones = []
    while s < d[-1] - 0.1:
        # As far on as the ground takes to rise one step, never less than a foot and never more than two paces.
        e = s + 0.29
        while e < min(s + 1.5, d[-1]) and at(e)[2] < z + rise:
            e += 0.04
        stones.append((s, e, z))
        z = min(at(e)[2], z + rise) if at(e)[2] > z else max(at(e)[2], z - rise)
        s = e
    for s, e, z in stones:
        if r.random() < lost:
            continue
        a, b = at(s), at(e + 0.02)
        x = unit((b - a) * [1, 1, 0])
        m = frame([*((a + b) / 2)[:2], z], x, np.cross(UP, x), UP)
        w = width * r.uniform(0.93, 1.07)
        l = e - s + 0.16
        bank.put(tread, m @ T(0.05, r.normal(0, 0.05), -deep / 2) @ R('X', r.normal(0, 0.9)) @ R('Y', r.normal(0, 0.7)) @ R('Z', r.normal(0, 1.5)), (l, w, deep), r, K.tone(r, 0.13, 0.04), half_turn=True)
    tops = {k: [] for k in sides}
    if post is not None:
        n = int(d[-1] / every)
        for i in range(n + 1):
            q = at(min(i * every, d[-1]))
            x = unit((at(min(i * every + 0.3, d[-1])) - at(max(i * every - 0.3, 0))) * [1, 1, 0])
            y = np.cross(UP, x)
            for k in sides:
                o = q + y * k * (width / 2 + 0.02) + UP * -0.1
                h = r.uniform(0.92, 1.06)
                m = frame(o, x, y, UP) @ R('X', r.normal(0, 3.5)) @ R('Y', r.normal(0, 3.5)) @ S(1, 1, h)
                if r.random() > 0.03:
                    K.put(post[int(r.integers(len(post)))], 'arena.stake', c, m, K.tone(r, 0.1, 0.04))
                tops[k].append((m @ np.array([0, 0, 0.93, 1]))[:3])
        if chain is not None:
            for k in sides:
                for a, b in zip(tops[k][:-1], tops[k][1:]):
                    if r.random() < 0.05:
                        continue
                    f = along(a, b)
                    f[:3, 3] = (a + b) / 2
                    K.put(chain[int(r.integers(len(chain)))], 'arena.railchain', c, f @ S(np.linalg.norm(b - a) / 2.4, 1, 1), K.tone(r, 0.12, 0.05))
    return tops


def curved(v, rad):
    """Bends a stone laid along x at y 0 onto a circle of radius rad round (0, rad)... its middle stays where it is."""
    a = v[:, 0] / rad
    k = rad - v[:, 1]
    return np.stack([k * np.sin(a), rad - k * np.cos(a), v[:, 2]], 1)


def copies(objs, ms, c, r=None, tint=None):
    """The same finished objects again somewhere else: ms are the moves from where they stand now."""
    import bpy
    out = []
    for m in ms:
        for o in objs:
            n = K.put(o.data, o.name.split('.0')[0], c, np.asarray(m) @ np.array(o.matrix_world), np.array(o.color[:3]) * (1 if r is None else r.uniform(0.93, 1.07)))
            for k in ('lit', 'flags'):
                if k in o:
                    n[k] = o[k]
            out.append(n)
    return out


def bounds(objs):
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in objs:
        n = len(o.data.vertices)
        v = np.empty(n * 3, np.float32)
        o.data.vertices.foreach_get('co', v)
        w = K.move(v.reshape(-1, 3), np.array(o.matrix_world))
        lo, hi = np.minimum(lo, w.min(0)), np.maximum(hi, w.max(0))
    return lo, hi


def path_clearance(objs, frames, camera):
    """How near the flight comes to anything built here."""
    cam = json.load(open(camera))['frames']
    pos = np.array([P(*cam[f - 1]['p']) for f in frames])
    best = []
    for o in objs:
        n = len(o.data.vertices)
        v = np.empty(n * 3, np.float32)
        o.data.vertices.foreach_get('co', v)
        w = K.move(v.reshape(-1, 3), np.array(o.matrix_world))
        d = np.sqrt(((w[None] - pos[:, None]) ** 2).sum(-1)) if n * len(pos) < 4e7 else None
        if d is None:
            d = np.stack([np.linalg.norm(w - p, axis=1).min() for p in pos])[:, None]
        k = d.min(1)
        best.append((float(k.min()), int(frames[int(k.argmin())]), o.name))
    return sorted(best)[:6]


# ---------------------------------------------------------------- round things
def ring_slabs(g, r, r0, r1, z, deep=1.3, long=(1.2, 2.3), mat='paving', tint=1.0, turn=(0, TAU), skip=None, thick=0.10, settle=0.012, gap=0.011, warm=0.03, spread=0.12, grown=0.5, lost=0.0, tilt=0.004, broken=0.0):
    """Fan-shaped slabs in rings between two radii, no two alike; skip(middle) leaves one out."""
    q = r0
    whole = turn[1] - turn[0] > TAU - 1e-6
    while q < r1 - 0.05:
        e = min(q + deep * r.uniform(0.82, 1.2), r1)
        if r1 - e < deep * 0.5:
            e = r1
        t = turn[0] + (r.uniform(0, 1) if whole else 0)
        end = turn[0] + (t - turn[0]) + TAU if whole else turn[1]
        while t < end - 1e-6:
            w = r.uniform(*long) / e
            if end - t - w < long[0] * 0.6 / e:
                w = end - t
            a, b = t, t + w
            t += w
            m = np.array([math.cos((a + b) / 2), math.sin((a + b) / 2)]) * (q + e) / 2
            if (skip and skip(m)) or r.random() < lost:
                continue
            ga, gb = gap * r.uniform(0.5, 1.8) / q, gap * r.uniform(0.5, 1.8) / q
            n = max(2, int(w * e / 1.1) + 1)
            aa = np.linspace(a + ga, b - gb, n)
            gi, go = gap * r.uniform(0.5, 1.6), gap * r.uniform(0.5, 1.6)
            c = np.concatenate([np.stack([np.cos(aa), np.sin(aa)], 1) * (e - go), np.stack([np.cos(aa[::-1]), np.sin(aa[::-1])], 1) * (q + gi)])
            what = mat(m) if callable(mat) else (mat, 1.0)
            own = K.tone(r, spread, warm) * what[1] * tint
            pieces = [c]
            if r.random() < broken:         # a slab that gave way: its pieces have settled each on its own
                for _ in range(int(r.integers(1, 3))):
                    th = r.uniform(0, math.pi)
                    nn = np.array([math.cos(th), math.sin(th)])
                    cut = nn @ m + r.normal(0, 0.25)
                    pieces = [x for p_ in pieces for x in (Q.clip_poly(p_, nn, cut - 0.008), Q.clip_poly(p_, -nn, -cut - 0.008)) if len(x) >= 3]
                pieces = [Q.tidy(x, 0.10) for x in pieces]
            for c in pieces:
                if len(c) < 3 or np.ptp(c, axis=0).min() < 0.16:
                    continue
                h = (z(m) if callable(z) else z) + r.normal(0, settle * (1 if len(pieces) == 1 else 1.8))
                mm = c.mean(0)
                v, f, tr = K.slab(c, h - thick, h, b=r.uniform(0.012, 0.03), inset=0.11, r=r, amount=0.005, bedded=True)
                v[len(c):, 2] += (v[len(c):, :2] - mm) @ r.normal(0, tilt * (1 if len(pieces) == 1 else 2.5), 2)
                g.add(v, f, tr, what[0], tint=own * r.uniform(0.94, 1.06), grow=Q.rims(v, len(c), 2, grown))
        q = e


def disc(g, rad, z, mat='soil', tint=0.55, n=120, hole=0.0):
    a = np.linspace(0, TAU, n, endpoint=False)
    o = np.stack([np.cos(a) * rad, np.sin(a) * rad, a * 0 + z], 1)
    i = np.arange(n)
    if hole:
        v = np.concatenate([o, o * [hole / rad, hole / rad, 1]])
        g.add(v, np.stack([i, (i + 1) % n, (i + 1) % n + n, i + n], 1), None, mat, tint=tint)
    else:
        g.add(np.concatenate([o, [[0, 0, z]]]), None, np.stack([i, (i + 1) % n, i * 0 + n], 1), mat, tint=tint)


def ring_wall(bank, bed, r, rad, z0, z1, kind='face', block=1.3, course=0.45, turn=(0, TAU), skip=None, cap=True):
    """A drum of laid blocks, its face on radius rad, from z0 up to z1."""
    z = z0
    while z < z1 - 0.05:
        h = min(course * r.uniform(0.85, 1.15), z1 - z)
        if z1 - z - h < 0.2:
            h = z1 - z
        n = max(8, int((turn[1] - turn[0]) * rad / (block * r.uniform(0.9, 1.1))))
        o = r.uniform(0, 1)
        for i in range(n):
            t = turn[0] + (i + 0.5 + o) / n * (turn[1] - turn[0])
            if skip and skip(t):
                continue
            m = T(math.cos(t) * (rad - 0.2), math.sin(t) * (rad - 0.2), z + h / 2) @ R('Z', math.degrees(t) - 90 + r.normal(0, 0.6)) @ T(0, r.normal(0, 0.01), 0)
            bank.put('cap' if (cap and z + h > z1 - 0.02) else kind, bank.base @ m, ((turn[1] - turn[0]) * rad / n - 0.012, 0.42, h - 0.012), r, K.tone(r, 0.12, 0.03) * bank.shade)
        z += h
    a = np.linspace(*turn, 97)
    v = np.concatenate([np.stack([np.cos(a) * (rad - 0.12), np.sin(a) * (rad - 0.12), a * 0 + zz], 1) for zz in (z0, z1 - 0.03)])
    i = np.arange(96)
    bed.add(v, np.stack([i, i + 1, i + 98, i + 97], 1), None, 'soil', tint=0.5)


def balustrade(posts, panels, c, name, base_m, r, rad, z, n, skip=None, tint=1.0, bad=0.16):
    """Posts and slabs on a circle; some lean, some slabs are broken or gone. skip(angle) leaves a way through."""
    for i in range(n):
        t = i / n * TAU
        w = TAU / n
        if skip and skip(t):
            continue
        kind = ('bud', 'bud', 'drum')[int(r.integers(3))] if r.random() > 0.06 else 'stump'
        m = base_m @ T(math.cos(t) * rad, math.sin(t) * rad, z) @ R('Z', math.degrees(t) + 90) @ R('X', r.normal(0, 1.6)) @ R('Y', r.normal(0, 1.4)) @ S(1, 1, r.uniform(0.94, 1.04))
        K.put(posts[kind][int(r.integers(2))], f'{name}.post', c, m, K.tone(r, 0.10, 0.03) * tint)
        if skip and (skip(t + w) or skip(t + w / 2)):
            continue
        q = r.random()
        if q < 0.03:
            continue
        kind = 'whole' if q > bad else 'low' if q > bad * 0.55 else 'broken'
        t2 = t + w / 2
        m = base_m @ T(math.cos(t2) * rad * math.cos(w / 2), math.sin(t2) * rad * math.cos(w / 2), z) @ R('Z', math.degrees(t2) + 90) @ R('X', r.normal(0, 1.0)) @ S(rad * w / 1.72 * r.choice([-1, 1]), 1, 1)
        K.put(panels[kind][int(r.integers(2))], f'{name}.panel', c, m, K.tone(r, 0.10, 0.03) * tint)


def crescent(p, q, inner, outer, thick, seed, mat='marble', n=46, tint=1.0):
    """Blocks of a standing crescent: circle outer round p, circle inner round q (x, z), the horns end where they meet.
    Stands in xz, thick along y. Returns a Geo and the angles of its horns."""
    r = rng('crescent', seed)
    g = Geo()
    p, q = np.asarray(p, float), np.asarray(q, float)

    def span(a):
        d = np.array([math.cos(a), math.sin(a)])
        # Along a ray from p: where the inner circle ends.
        w = p - q
        b = d @ w
        k = b * b - (w @ w - inner * inner)
        return (-b + math.sqrt(k)) if k > 0 else 0.0
    ang = np.linspace(0, TAU, 1441)
    wide = np.array([outer - span(a) for a in ang])
    ok = wide > 0.34
    s = int(np.argmax(wide[:-1]))
    i0 = i1 = s
    while ok[(i0 - 1) % 1440] and s - i0 < 1439:
        i0 -= 1
    while ok[(i1 + 1) % 1440] and i1 - s < 1439:
        i1 += 1
    a0, a1 = i0 / 1440 * TAU, i1 / 1440 * TAU
    cuts = np.linspace(a0, a1, n + 1)
    for k in range(n):
        a, b = cuts[k] + 0.0009, cuts[k + 1] - 0.0009
        aa = np.concatenate([[a], np.linspace(a + 0.004, b - 0.004, 4), [b]])
        m = len(aa)
        rows = []
        dz = r.normal(0, 0.012)
        for f in (0.0, 0.012, 0.10, 0.22, 0.25, 0.75, 0.78, 0.90, 0.988, 1.0):
            rr = np.array([span(x) * (1 - f) + (outer + dz) * f for x in aa])
            rows.append(np.stack([p[0] + np.cos(aa) * rr, p[1] + np.sin(aa) * rr], 1))
        rows = np.array(rows)                       # 10 x m x 2
        nr = len(rows)
        half = thick / 2 * (1 + r.normal(0, 0.005))
        prof = np.array([0.95, 0.97, 1.0, 1.0, 0.91, 0.91, 1.0, 1.0, 0.97, 0.95]) * half
        front = np.stack([rows[..., 0], -np.repeat(prof[:, None], m, 1), rows[..., 1]], -1)
        back = front * [1, -1, 1]
        v = np.concatenate([front.reshape(-1, 3), back.reshape(-1, 3)])
        i = np.arange(nr * m).reshape(nr, m)
        f_ = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        qd = [f_, f_[:, ::-1] + nr * m]
        for row, fl in ((i[0], False), (i[-1], True)):
            e = np.stack([row[:-1], row[:-1] + nr * m, row[1:] + nr * m, row[1:]], 1)
            qd.append(e[:, ::-1] if fl else e)
        for col, fl in ((i[:, 0], True), (i[:, -1], False)):
            e = np.stack([col[:-1], col[:-1] + nr * m, col[1:] + nr * m, col[1:]], 1)
            qd.append(e[:, ::-1] if fl else e)
        qd = np.concatenate(qd)
        cen = v.mean(0)
        nn = np.cross(v[qd[:, 2]] - v[qd[:, 0]], v[qd[:, 3]] - v[qd[:, 1]])
        bad = (nn * (v[qd].mean(1) - cen)).sum(1) < 0
        qd[bad] = qd[bad][:, ::-1]
        v = v + K.vnoise(v * 1.7 + seed, seed, 2) * 0.035 + r.normal(0, 0.004, 3)
        g.add(v, qd, None, mat, tint=K.tone(r, 0.09, 0.03) * tint, grow=np.clip(0.25 + 0.6 * K.fbm(v * 0.8, seed + 3, 3), 0, 1))
    return g, (a0, a1)


def round_roof(c, name, base_m, r0, r1, z, rise, n, seed=1, curve=0.45, step=0.42, mat='tile_grey', tint=1.0, kinds=4, flare=0.10):
    """A round tiled roof from eave radius r0 up to r1: every column of tiles is one strip, laid side by side; where the
    columns get too narrow, two become one."""
    r = rng(name, seed)
    run = r0 - r1

    def prof(rad):
        t = (r0 - np.asarray(rad, float)) / run
        return z + rise * ((1 - curve) * t + curve * t * t) + flare * np.clip(1 - t * 5, 0, 1) ** 2

    def strips(a, b, count, first):
        out = []
        w = TAU / count
        for k in range(kinds):
            q = rng(name, k + 10 * int(first) + int(b * 10))
            g = Geo()
            s = a
            j = 0
            while s > b + 0.03:
                e = max(s - step * math.cos(math.atan2(rise, run)), b)
                lift = 0.035 + q.normal(0, 0.006)
                # pan
                rows = []
                for rad, dz in ((s + 0.03, 0.02), (e, 0.0)):
                    hw = rad * w / 2
                    x = np.array([-1, -0.5, 0.5, 1]) * hw
                    zz = np.array([0.045, 0.004, 0.004, 0.045]) + dz + float(prof(rad))
                    rows.append(np.stack([x * 0 + rad, x, zz], 1))
                v = np.concatenate(rows) + q.normal(0, 0.003, (8, 3))
                i = np.arange(8).reshape(2, 4)
                f = np.stack([i[0, :-1], i[0, 1:], i[1, 1:], i[1, :-1]], 1)
                shade = 1 + q.normal(0, 0.20)
                if q.random() > 0.015:
                    g.add(v, f, None, mat, tint=shade, grow=0.3 + 0.5 * q.random())
                # cover, on the joint
                if q.random() > 0.02:
                    a_ = np.linspace(0.05, math.pi - 0.05, 6)
                    rows = []
                    side = q.normal(0, 0.008)
                    for rad, kk, dz in ((s + 0.045, 0.78, 0.0), (s + 0.045, 1.04, 0.0), (s + 0.02, 1.05, 0.0), (e, 0.94, 0.0)):
                        rr = min(0.30 * rad * w, 0.105) * kk
                        rows.append(np.stack([a_ * 0 + rad, np.cos(a_) * rr + rad * w / 2 + side, np.sin(a_) * rr + float(prof(rad)) + lift + dz], 1))
                    v = np.concatenate(rows)
                    i = np.arange(24).reshape(4, 6)
                    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
                    g.add(v, f, None, mat, tint=1 + q.normal(0, 0.22), grow=0.2 + 0.6 * q.random())
                if first and j == 0:
                    rr = 0.11
                    v, f, _, _, _ = K.lathe([(rr, 0.03), (rr, -0.012), (rr * 0.88, -0.02), (rr * 0.7, -0.008), (rr * 0.3, -0.016), (0.002, -0.022)], 10)
                    v = np.stack([-v[:, 2] + s + 0.05, v[:, 0] + s * w / 2, v[:, 1] + float(prof(s)) + 0.03], 1)
                    g.add(v, f, None, mat, tint=1.1)
                    p = np.array([[-0.5, 0.02], [-0.3, -0.3], [0, -0.52], [0.3, -0.3], [0.5, 0.02]]) * s * w * 0.72
                    v = np.concatenate([np.stack([p[:, 0] * 0 + s + 0.05, p[:, 0], p[:, 1] + float(prof(s)) + 0.02], 1), np.stack([p[:, 0] * 0 + s + 0.03, p[:, 0], p[:, 1] + float(prof(s)) + 0.02], 1)])
                    g.add(v, None, [[0, 1, 2], [0, 2, 3], [0, 3, 4], [7, 6, 5], [8, 7, 5], [9, 8, 5]], mat, tint=1.0)
                s = e
                j += 1
            # Turn every face up and out.
            for lst in (g.q, g.r):
                vv = np.concatenate(g.v)
                for x in lst:
                    a3 = np.cross(vv[x[:, 1]] - vv[x[:, 0]], vv[x[:, 2]] - vv[x[:, 0]])
                    if a3.sum(0) @ np.array([0.7, 0, 1.0]) < 0:
                        x[:] = x[:, ::-1]
            out.append(g.mesh(f'{name}.strip{int(first)}{int(b * 10)}{k}'.replace('strip', 'lane')))
        return out
    rad, count, first, total = r0, n, True, 0
    while rad > r1 + 0.05:
        end = max(r1, rad * 0.52)
        if end - r1 < 0.6:
            end = r1
        me = strips(rad, end, count, first)
        for i in range(count):
            K.put(me[int(r.integers(kinds))], f'{name}.lane', c, base_m @ R('Z', 360 / count * i), K.tone(r, 0.10, 0.03) * tint)
            total += 1
        rad, count, first = end, max(6, count // 2), False
    # Boards under it.
    g = Geo()
    a = np.linspace(0, TAU, 73)
    rr = np.linspace(r0 - 0.06, r1, 7)
    v = np.concatenate([np.stack([np.cos(a) * x, np.sin(a) * x, a * 0 + float(prof(x)) - 0.05], 1) for x in rr])
    i = np.arange(7 * 73).reshape(7, 73)
    f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    uv = np.stack([np.repeat(rr, 73), np.tile(a * r0, 7)], 1)
    g.add(v, f, None, 'timber_dark', uv[f.ravel()].reshape(-1, 4, 2))
    nn = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]])
    if nn[:, 2].sum() > 0:
        g.q[0] = g.q[0][:, ::-1]
    K.put(g.mesh(f'{name}.under'), f'{name}.under', c, base_m)
    return prof


def round_rafters(c, name, base_m, prof, r0, r1, n, r, tint=1.0):
    """Square flying rafters over round ones, all round the eave."""
    g = Geo()
    a, b = r0 - 0.03, r0 - (r0 - r1) * 0.62
    v, q, t, uq, ut = K.timber((a, 0, float(prof(a)) - 0.12), (b, 0, float(prof(b)) - 0.12), 0.09, 0.10, rng(3), bevel=0.01, seg=1)
    g.add(v, q, t, 'timber_red', uq, ut)
    a, b = r0 - (r0 - r1) * 0.30, r1
    s = np.linspace(a, b, 4)
    v, q, t, uq, ut = K.tube(np.stack([s, s * 0, prof(s) - 0.24], 1), 0.06, 7)
    g.add(v, q, t, 'timber_red', uq, ut)
    me = g.mesh(f'{name}.rafter')
    for i in range(n):
        K.put(me, f'{name}.rafter', c, base_m @ R('Z', 360 / n * i + r.normal(0, 0.15)), K.tone(r, 0.12, 0.05) * tint)
