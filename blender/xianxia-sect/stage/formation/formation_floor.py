"""The plaza of the great formation: a machine laid flat. Rings of granite with bronze set in, the eight trigrams, the
channel of light from station to station, the chant of the holy fire in gold."""
import math

import numpy as np

import kit as K
import parts as Q
import steles_kit as X
from kit import Geo, R, S, T, TAU, fbm, frame, noise, rng, smooth, tone, unit

STATION = [math.radians(22.5 + 45 * k) for k in range(8)]
RUN_R = 29.0
CHANT = '焚我殘軀熊熊聖火生亦何歡死亦何苦為善除惡惟光明故喜樂悲愁皆歸塵土憐我世人憂患實多'
# Trigram of each station, from the first on, as on its plaque: lines from the inside out, 1 = whole.
TRIGRAMS = {'兑': (1, 1, 0), '乾': (1, 1, 1), '巽': (0, 1, 1), '坎': (0, 1, 0), '艮': (0, 0, 1), '坤': (0, 0, 0), '震': (1, 0, 0), '离': (1, 0, 1)}
DARK = np.array([0.30, 0.31, 0.33])
MID = np.array([0.72, 0.72, 0.72])
PALE = np.array([1.35, 1.30, 1.22])
DAIS = (13.2, 11.9, 10.6)


def settle(x, y):
    """The plaza has sunk a little here and there, most between the rings of the wells."""
    return -0.045 * smooth(0.1, 0.7, fbm(np.stack([x * 0.07, y * 0.07, x * 0], -1).reshape(-1, 3), 4, 3)).reshape(np.shape(x))


def sector(r0, r1, a0, a1, n):
    o = np.linspace(a0, a1, n + 1)
    return np.concatenate([np.stack([np.cos(o) * r1, np.sin(o) * r1], 1), np.stack([np.cos(o[::-1]) * r0, np.sin(o[::-1]) * r0], 1)])


def ring_stones(g, r, r0, r1, n, tint, mat='paving', z=0.0, gap=0.012, lost=0.0, spread=0.10, grown=0.25, turn=0.0, off=None, fine=1.8):
    """One ring of stones. tint may be a function of the stone's middle angle."""
    a = turn + np.arange(n) * TAU / n
    a = a + r.normal(0, 0.10, n) * TAU / n * (off is None)
    for k in range(n):
        a0, a1 = a[k], a[(k + 1) % n] + (TAU if k == n - 1 else 0)
        m = (a0 + a1) / 2
        if r.random() < lost:
            continue
        e = gap * r.uniform(0.6, 1.7)
        p = sector(r0 + e, r1 - e, a0 + e / r1, a1 - e / r1, max(1, int(math.ceil((a1 - a0) * r1 / fine))))
        c = p.mean(0)
        top = z + float(settle(np.array([c[0]]), np.array([c[1]]))[0]) + r.normal(0, 0.006)
        v, q, t = K.slab(p, top - 0.06, top, b=r.uniform(0.012, 0.026), inset=0, r=r, amount=0.004, bedded=True)
        tn = tint(m) if callable(tint) else tint
        g.add(v, q, t, mat, tint=tone(r, spread, 0.03) * tn, grow=grown * np.clip(0.5 + noise(v * [0.5, 0.5, 0], 8), 0, 1))


def band(g, r0, r1, z0, z1, mat, seg=128, a0=0.0, a1=TAU, tint=1.0, bevel=0.02, inside=True):
    """A metal strip set into the floor, r0 to r1, its face at z1."""
    full = abs(a1 - a0 - TAU) < 1e-6
    prof = [(r1, z0), (r1, z1 - bevel), (r1 - bevel, z1), (r0 + bevel, z1), (r0, z1 - bevel), (r0, z0)]
    a = np.linspace(a0, a1, seg + 1)
    if full:
        a = a[:-1]
    n = len(a)
    v = np.concatenate([np.stack([np.cos(a) * rr, np.sin(a) * rr, a * 0 + z], 1) for rr, z in prof])
    v[:, 2] += settle(v[:, 0], v[:, 1])
    i = np.arange(len(prof) * n).reshape(len(prof), n)
    j = np.roll(i, -1, 1) if full else None
    q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4) if full else np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    g.add(v, q, None, mat, tint=tint)


def bar(g, a, rad, length, width, z, mat='bronze', tint=1.0, split=False, h=0.05, skew=0.0):
    """A straight bar lying across the radius at angle a."""
    for s in ((-1, 1) if split else (0,)):
        if width < 0.6:
            l = length * (0.40 if split else 1.0)
            q = K.move(np.array([[rad, s * length * 0.3, 0.0]]), R('Z', math.degrees(a) + skew))[0]
            X.tick(g, T(q[0], q[1], z - 0.03 + float(settle(q[:1], q[1:2])[0])) @ R('Z', math.degrees(a) + skew), (width, l, h + 0.03), mat, tint)
            continue
        l = length * (0.44 if split else 1.0)
        v, q, t, _, _ = K.rbox((width, l, h * 2), 0.03, 0.06 if width > 0.6 else 0, (1, 4 if l > 2 else 1, 1), drop=((2, -1),))
        v = v + [rad, s * length * 0.28, 0]
        v = K.move(v, R('Z', math.degrees(a) + skew))
        v[:, 2] += z + settle(v[:, 0], v[:, 1])
        g.add(v + K.vnoise(v * 2, 5) * 0.004, q, t, mat, tint=tint)


def floor(c):
    r = rng('formation-floor', 1)
    g = Geo()
    # From the dais out. Every ring's stones break joint with the next.
    ring_stones(g, r, 13.0, 14.55, 48, DARK)
    ring_stones(g, r, 14.75, 17.6, 40, 0.92, 'marble')
    ring_stones(g, r, 17.6, 20.4, 48, 0.88, 'marble', turn=0.06)
    # The star: sixteen long points, dark on pale, between the trigrams and the channel.
    star(g, r, 21.4, 27.3)
    ring_stones(g, r, 27.55, 28.36, 72, DARK)
    ring_stones(g, r, 29.64, 30.45, 76, DARK)
    ring_stones(g, r, 31.0, 31.95, 56, 0.9, 'marble')
    ring_stones(g, r, 32.2, 35.1, 72, DARK * 0.8, spread=0.05, grown=0.12)
    ring_stones(g, r, 35.1, 38.0, 80, DARK * 0.8, spread=0.05, grown=0.12)
    ring_stones(g, r, 38.45, 40.4, 92, 0.86, 'marble')
    for k, (a, b, n) in enumerate(((40.4, 42.7, 100), (42.7, 45.0, 108), (45.0, 47.3, 112), (47.3, 49.2, 120))):
        ring_stones(g, r, a, b, n, lambda m, k=k: MID * (1.75 if int((m / TAU * 16 + 0.5)) % 2 == 0 else 0.95), turn=0.03 * k, grown=0.45, spread=0.13)
    K.put(g.mesh('formation.floor'), 'formation.floor', c)
    # Bronze between the rings, worn bright where people walk.
    m = Geo()
    for r0, r1, up in ((14.56, 14.74, 0.02), (20.42, 20.62, 0.02), (21.18, 21.38, 0.02), (27.32, 27.54, 0.02), (30.47, 30.98, 0.03), (31.97, 32.18, 0.02), (38.02, 38.43, 0.03), (49.2, 49.42, 0.03)):
        band(m, r0, r1, -0.06, up, 'bronze', 144)
    # Graduations: 360 fine ones would be a grey line from above; 120, every tenth long.
    for k in range(120):
        a = k * TAU / 120
        l = 0.9 if k % 10 == 0 else 0.55 if k % 5 == 0 else 0.32
        bar(m, a, 14.45 - l / 2, 0.10 if k % 5 else 0.16, l, 0.0, h=0.03)
    for k in range(64):
        a = (k + 0.5) * TAU / 64
        bar(m, a, 20.9, 0.5, 0.34, 0.0, h=0.035, split=(k * 37 % 64) % 3 == 0)
    for k in range(72):
        bar(m, (k + 0.5) * TAU / 72, 30.73, 0.18, 0.34, 0.012, h=0.035, tint=1.2)
    # The sixty-four hexagrams, let into the outer field: six lines each, whole or broken.
    for k in range(64):
        a = (k + 0.5) * TAU / 64
        for j in range(6):
            whole = (k >> j) & 1
            for s in ((0,) if whole else (-1, 1)):
                l = 2.3 if whole else 1.0
                o = np.array([[-0.12, -l / 2], [0.12, -l / 2], [0.12, l / 2], [-0.12, l / 2]]) + [42.75 + 0.40 * j, s * 0.65]
                v = np.concatenate([np.concatenate([o, np.full((4, 1), 0.022)], 1), np.concatenate([o + np.sign(o - o.mean(0)) * 0.012, np.full((4, 1), -0.04)], 1)])
                v = K.move(v, R('Z', math.degrees(a)))
                v[:, 2] += settle(v[:, 0], v[:, 1])
                m.add(v, [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]], None, 'gold_leaf', tint=1.35)
    # Trigrams: three bars of cast bronze each, five metres long.
    for a, ch in zip(STATION, TRIGRAMS):
        for k, whole in enumerate(TRIGRAMS[ch]):
            bar(m, a, 15.75 + 1.72 * k, 5.6 + 0.55 * k, 1.02, 0.0, split=not whole, h=0.07, tint=0.8)
    # Between them the signs of the sun and the moon and the points of the compass, small.
    for k in range(8):
        a = k * TAU / 8
        d = Geo()
        v, q, _, _, _ = K.lathe([(0.78, -0.05), (0.78, 0.035), (0.72, 0.05), (0.56, 0.05), (0.50, 0.03), (0.50, 0.0)] if k % 2 == 0 else [(0.55, -0.05), (0.55, 0.035), (0.50, 0.05), (0.0, 0.055)], 24)
        d.add(v, q, None, 'gold_leaf' if k % 2 == 0 else 'bronze', tint=1.3)
        m.merge(d, T(math.cos(a) * 17.5, math.sin(a) * 17.5, 0))
    K.put(m.mesh('formation.band'), 'formation.band', c)
    chant(c)
    channel(c)
    bed = Geo()
    a = np.linspace(0, TAU, 97)[:-1]
    v = np.concatenate([np.stack([np.cos(a) * rr, np.sin(a) * rr, a * 0 - 0.075], 1) for rr in (12.0, 22, 32, 42, 49.4)])
    v[:, 2] += settle(v[:, 0], v[:, 1])
    i = np.arange(len(v)).reshape(5, 96)
    j = np.roll(i, -1, 1)
    bed.add(v, np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4), None, 'soil', tint=0.6, grow=0.5)
    return bed


def star(g, r, r0, r1):
    """Sixteen points: for each, a dark blade of two halves (one a shade lighter, so it seems to have a ridge) and the
    pale ground left and right of it."""
    n = 16
    for k in range(n):
        a = (k + 0.0) * TAU / n
        big = k % 2 == 1
        half = TAU / n / 2
        tip = r1 - 0.12 if big else r0 + (r1 - r0) * 0.72
        w = half * 0.86
        P = lambda rr, aa: np.array([math.cos(aa) * rr, math.sin(aa) * rr])
        cuts = 4
        for s, shade in ((-1, 0.30), (1, 0.42)):
            for i in range(cuts):
                f0, f1 = i / cuts, (i + 1) / cuts
                q0, q1 = r0 + 0.02 + (tip - r0) * f0, r0 + 0.02 + (tip - r0) * f1 - 0.015
                p = [P(q0, a + s * 0.006 / q0), P(q0, a + s * w * (1 - f0)), P(q1, a + s * max(w * (1 - f1), 0.004)), P(q1, a + s * 0.005 / q1)]
                p = np.array(p if s > 0 else p[::-1])
                if abs(np.cross(p[1] - p[0], p[2] - p[0])) + abs(np.cross(p[2] - p[0], p[3] - p[0])) < 0.02:
                    continue
                put_slab(g, r, p, shade * np.array([0.96, 1.0, 1.06]), 0.07)
        # Pale ground between this blade and the next, in rows.
        b = a + TAU / n
        tb = r1 - 0.12 if not big else r0 + (r1 - r0) * 0.72
        for i in range(4):
            q0, q1 = r0 + 0.02 + (r1 - r0) * i / 4, r0 + 0.02 + (r1 - r0) * (i + 1) / 4 - 0.02
            ed = lambda q, t: w * max(0.0, 1 - (q - r0) / (t - r0))
            l0, l1 = a + ed(q0, tip) + 0.02 / q0, a + ed(q1, tip) + 0.02 / q1
            h0, h1 = b - ed(q0, tb) - 0.02 / q0, b - ed(q1, tb) - 0.02 / q1
            p = np.array([P(q0, l0), P(q1, l1), P(q1, (l1 + h1) / 2), P(q1, h1), P(q0, h0)])
            p = p[::-1]
            if np.cross(p[1] - p[0], p[2] - p[0]) < 0:
                p = p[::-1]
            put_slab(g, r, p, 0.9, 0.09, 'marble')


def put_slab(g, r, p, tint, spread, mat='paving'):
    area = 0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    if area < 0:
        p = p[::-1]
    if abs(area) < 0.03:
        return
    c = p.mean(0)
    top = float(settle(np.array([c[0]]), np.array([c[1]]))[0]) + r.normal(0, 0.005)
    v, q, t = K.slab(p, top - 0.06, top, b=0.016, inset=0, r=r, amount=0.004, bedded=True)
    g.add(v, q, t, mat, tint=tone(r, spread, 0.03) * tint, grow=0.2)


def chant(c):
    """Forty-six characters four and a half metres high, their feet outward, read counter-clockwise. The first line
    stands before whoever comes in."""
    g = Geo()
    r = rng('chant', 1)
    n = len(CHANT)
    step = TAU / n
    for k, ch in enumerate(CHANT):
        a = -math.pi / 2 + (k - 3.5) * step
        v, t, rim = X.outline(ch, 0.022, 0.010)
        v = v * 4.5
        # Bent to the ring: across becomes angle, up becomes inward.
        rr = 35.1 - v[:, 1]
        aa = a + v[:, 0] / 35.1
        z = settle(np.cos(aa) * rr, np.sin(aa) * rr)
        top = np.stack([np.cos(aa) * rr, np.sin(aa) * rr, z + 0.022], 1)
        low = top - [0, 0, 0.05]
        if np.cross(top[t[0, 1], :2] - top[t[0, 0], :2], top[t[0, 2], :2] - top[t[0, 0], :2]) < 0:
            t = t[:, ::-1]
        # Some of the gold has been walked off.
        worn = 0.55 + 0.75 * smooth(-0.5, 0.4, fbm(top * [0.6, 0.6, 0], 12, 3))
        g.add(top, None, t, 'gold_leaf', tint=worn[:, None] * np.array([2.0, 1.75, 1.25]))
        m = len(v)
        q = np.stack([rim[:, 0], rim[:, 1], rim[:, 1] + m, rim[:, 0] + m], 1)
        g.add(np.concatenate([top, low]), q, None, 'bronze')
    K.put(g.mesh('formation.chant'), 'formation.chant', c)


def channel(c):
    """The run of light: a trough lined with bronze from the first station to the eighth, then in to the middle. The
    glowing bed's uv carries u across (0 to 1) and v the metres from the first station."""
    g = Geo()
    m = Geo()
    w = 1.16
    a0, a1 = STATION[0], STATION[7]
    n = 180
    a = np.linspace(a0, a1, n + 1)
    along = (a - a0) * RUN_R

    def bed(rows, dist, tint=1.0):
        """rows: (n+1, 2, 3) left and right edge."""
        v = rows.reshape(-1, 3)
        i = np.arange(len(v)).reshape(-1, 2)
        q = np.stack([i[:-1, 0], i[:-1, 1], i[1:, 1], i[1:, 0]], 1)
        nz = np.cross(v[q[0, 2]] - v[q[0, 0]], v[q[0, 3]] - v[q[0, 1]])[2]
        uv = np.stack([np.tile([0.0, 1.0], len(dist)), np.repeat(dist, 2)], 1)
        if nz < 0:
            q = q[:, ::-1]
        g.add(v, q, None, 'glyph_jade', uv[q.ravel()].reshape(-1, 4, 2), tint=tint)
    z = settle(np.cos(a) * RUN_R, np.sin(a) * RUN_R)
    pt = lambda rr, zz: np.stack([np.cos(a) * rr, np.sin(a) * rr, z + zz], 1)
    bed(np.stack([pt(RUN_R - w / 2, -0.07), pt(RUN_R + w / 2, -0.07)], 1), along)
    for r0, r1 in ((RUN_R - w / 2 - 0.06, RUN_R - w / 2 + 0.05), (RUN_R + w / 2 - 0.05, RUN_R + w / 2 + 0.06)):
        band(m, r0, r1, -0.09, 0.045, 'bronze', 160, tint=1.15)
    # The last stretch of the ring, from the eighth back to the first, carries nothing: bare stone in the trough.
    s = Geo()
    b = np.linspace(a1, a0 + TAU, 24)
    zz = settle(np.cos(b) * RUN_R, np.sin(b) * RUN_R)
    rows = np.stack([np.stack([np.cos(b) * rr, np.sin(b) * rr, zz - 0.07], 1) for rr in (RUN_R - w / 2, RUN_R + w / 2)], 1).reshape(-1, 3)
    i = np.arange(48).reshape(-1, 2)
    s.add(rows, np.stack([i[:-1, 0], i[:-1, 1], i[1:, 1], i[1:, 0]], 1), None, 'paving', tint=DARK)
    # Cross bars of bronze every few metres hold the lips apart: they give the light a beat from above.
    for k in range(int(along[-1] / 3.8) + 1):
        aa = a0 + (k + 0.5) * 3.8 / RUN_R
        if aa < a1:
            bar(m, aa, RUN_R, 0.16, w + 0.1, -0.03, h=0.05)
    # In to the middle.
    d = np.array([math.cos(a1), math.sin(a1)])
    e = np.array([-d[1], d[0]])
    rad = np.linspace(RUN_R - w / 2, DAIS[0] + 0.05, 24)
    P = lambda rr, off, zz: np.array([*(d * rr + e * off), zz])
    zz = settle(d[0] * rad, d[1] * rad)
    dist = along[-1] + (RUN_R - rad)
    ww = 0.9
    bed(np.stack([np.stack([P(rr, -ww / 2, h + 0.03) for rr, h in zip(rad, zz)]), np.stack([P(rr, ww / 2, h + 0.03) for rr, h in zip(rad, zz)])], 1), dist)
    # Up the dais by a chute, and a ring round its middle.
    st = [(DAIS[0] + 0.05, 0.03), (DAIS[0] - 0.05, 0.56), (DAIS[1], 0.56), (DAIS[1] - 0.05, 1.06), (DAIS[2], 1.06), (DAIS[2] - 0.05, 1.56), (4.2, 1.56)]
    dd, last, D = dist[-1], None, []
    for rr, h in st:
        if last is not None:
            dd += math.hypot(rr - last[0], h - last[1])
        D.append(dd)
        last = (rr, h)
    bed(np.stack([np.stack([P(rr, -ww / 2, h) for rr, h in st]), np.stack([P(rr, ww / 2, h) for rr, h in st])], 1), np.array(D))
    aa = np.linspace(0, TAU, 49)
    side = np.where(aa <= math.pi, aa, TAU - aa)
    bed(np.stack([np.stack([np.cos(a1 + aa) * rr, np.sin(a1 + aa) * rr, aa * 0 + 1.565], 1) for rr in (3.3, 4.2)], 1), D[-1] + side * 3.75)
    for off in (-ww / 2 - 0.06, ww / 2 + 0.06):
        q0, q1 = P(RUN_R - w / 2, off, 0), P(DAIS[0], off, 0)
        v, q, t, _, _ = K.timber(q0 + [0, 0, 0.0], q1 + [0, 0, 0.0], 0.13, 0.14, bevel=0.02, seg=12)
        v[:, 2] += settle(v[:, 0], v[:, 1])
        m.add(v, q, t, 'bronze')
    # Thin spokes of bronze from the other seven, so the wheel is whole.
    for k in range(7):
        dk = np.array([math.cos(STATION[k]), math.sin(STATION[k])])
        q0, q1 = np.array([*(dk * 27.4), 0.0]), np.array([*(dk * 21.3), 0.0])
        for off in (-0.28, 0.28):
            o = np.array([-dk[1], dk[0], 0]) * off
            v, q, t, _, _ = K.timber(q0 + o, q1 + o, 0.10, 0.05, bevel=0.015, seg=5)
            v[:, 2] += settle(v[:, 0], v[:, 1]) + 0.008
            m.add(v, q, t, 'bronze')
    K.put(g.mesh('formation.channel'), 'formation.channel', c)
    m.merge(s)
    K.put(m.mesh('formation.channelrim'), 'formation.channelrim', c)
    print('run of light', round(D[-1] + math.pi * 3.75, 1), 'm')
