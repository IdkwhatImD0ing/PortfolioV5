"""The Cloud Bridge: two very old, slender stone arches from the back of the court to the needle of rock and on to the
terrace, the block footings they spring from, and the rest pavilion on the needle.

    box.sh run terrace/bridge.py [--shots 125,150] [--close] [--draft]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

import bridge_stones as B
import ground as G
import kit as K
import parts as Q
import view as V
from kit import COURT_END, NEEDLE, TERRACE_END, R, S, T, Geo, along, frame, noise, rng, unit

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
UP = np.array([0, 0, 1.0])
RIBS = 5
WIDE = 3.4
RING_TOP = -0.42     # below the line of the deck
CROWN, FOOT = 1.3, 2.2     # thickness of the ring
HALF = B.HALF
WIND = 205           # compass turn the loose cloth blows towards, degrees from +x


class Span:
    """One arch. a runs along it in metres, y to the left of someone walking up it, r out of the curve."""

    def __init__(self, p, q, start, end, sag, seed):
        self.p, self.q, self.seed = np.array(p), np.array(q), seed
        d = self.q - self.p
        self.flat = np.linalg.norm(d[:2])
        self.h = np.array([d[0], d[1], 0]) / self.flat
        self.w = np.cross(UP, self.h)
        x0, z0, x1, z1 = start, self.p[2], self.flat - end, self.q[2]
        c = math.hypot(x1 - x0, z1 - z0)
        self.R = (c * c / 4 + sag * sag) / (2 * sag)
        beta = math.asin(c / 2 / self.R)
        self.phi0 = math.atan2(z1 - z0, x1 - x0) + beta
        self.len = 2 * beta * self.R
        self.cx, self.cz = x0 + math.sin(self.phi0) * self.R, z0 - math.cos(self.phi0) * self.R

    def slope(self, a):
        return self.phi0 - np.asarray(a, float) / self.R

    def at(self, v):
        """(a, y, r) -> world. The whole arch has settled: it wanders sideways and its curve is no longer true."""
        v = np.asarray(v, float).reshape(-1, 3)
        a, y, r = v.T
        f = self.slope(a)
        k = np.clip(a / self.len, 0, 1)
        ease = np.sin(k * math.pi) ** 0.8
        n1 = noise(np.stack([a * 0.06, a * 0, a * 0], 1) + self.seed * 3.7, 11)
        n2 = noise(np.stack([a * 0.085, a * 0, a * 0], 1) + self.seed * 5.1, 12)
        y = y + 0.38 * n1 * ease
        r = r + 0.20 * n2 * ease - 0.16 * np.exp(-((k - 0.62) / 0.08) ** 2) + 0.02 * ease * np.sin(k * 21) * np.sign(y)
        s = self.cx - np.sin(f) * (self.R + r)
        z = self.cz + np.cos(f) * (self.R + r)
        return self.p * [1, 1, 0] + self.h * s[:, None] + self.w * y[:, None] + UP * z[:, None]

    def frame_at(self, a, y, r, tilt=None):
        """x along the walk, y left, z up (tilt None: leaning with the arch; 0: level)."""
        o = self.at([[a, y, r]])[0]
        f = float(self.slope(a)) if tilt is None else tilt
        x = self.h * math.cos(f) + UP * math.sin(f)
        return frame(o, x, self.w, np.cross(x, self.w))

    def depth(self, a):
        """Thickness of the ring: stronger towards its feet."""
        return CROWN + (FOOT - CROWN) * np.abs(2 * np.clip(np.asarray(a, float) / self.len, 0, 1) - 1) ** 2.3

    def seat(self, a, y, r, l):
        """Where a stone of length l lies on the arch: x along it, y left, z out of the curve."""
        p, q, n = self.at([[a - l / 2, y, r], [a + l / 2, y, r], [a, y, r + 1]])
        m = along(p, q, n - (p + q) / 2)
        m[:3, 3] = (p + q) / 2
        return m


def bridge_stones(bank):
    """The shared stones of both arches."""
    w = WIDE / RIBS
    bank.make('ring_face', (0.80, w, 1.6), 10, 'step', cell=0.21, edge=0.042, chip=0.15, rough=0.024, drop=[(2, 1), (1, -1), (0, 1), (0, -1)])
    bank.make('ring_in', (0.80, w, 1.6), 5, 'step', cell=0.30, edge=0.042, chip=0.14, rough=0.022, drop=[(2, 1), (1, -1), (1, 1), (0, 1), (0, -1)])
    bank.make('ring_open', (0.80, w, 1.6), 3, 'step', cell=0.23, edge=0.05, chip=0.22, rough=0.032, drop=[(2, 1)])
    bank.make('key', (0.95, 0.9, 1.7), 1, 'carved', cell=0.16, edge=0.05, chip=0.13, rough=0.02, drop=[(1, -1)])
    bank.make('foot', (1.8, 1.05, 0.9), 8, 'step', cell=0.24, edge=0.05, chip=0.2, rough=0.035, drop=[(1, -1)])
    bank.make('hood', (1.45, 0.5, 0.2), 6, 'step', cell=0.2, edge=0.022, chip=0.10, rough=0.012, drop=[(1, -1), (0, 1), (0, -1)])
    bank.make('hook', (0.36, 0.62, 0.34), 3, 'carved', cell=0.09, edge=0.05, chip=0.1, rough=0.03, drop=[(1, -1)])
    B.kerb(bank)

    B.treads(bank)
    bank.make('gap', (0.32, 1, 1), 3, 'step', B.tread(0.32, 0.2, (3, 4), 0))
    bank.make('gap_slab', (0.95, 1, 1), 2, 'step', B.tread(0.95, 0.2, (3, 5), 1))


def ring(sp, lost, bank, bed):
    """The arch ring: five thin arches side by side, wedge stones you can count. lost: {rib: [(from, to), ...]}."""
    w = WIDE / RIBS
    gone = lambda rib, a: any(x0 < a < x1 for x0, x1 in lost.get(rib, ()))
    half = R('Z', 180)
    for rib in range(RIBS):
        r = rng('ring', sp.seed, rib)
        y = (rib - (RIBS - 1) / 2) * w
        a = -r.uniform(0.2, 0.8)
        drop = r.normal(0, 0.012)
        while a < sp.len:
            l = r.uniform(0.62, 0.98)
            if sp.len - a - l < 0.4:
                l = sp.len - a + 0.2
            m = a + l / 2
            if not gone(rib, m):
                d = sp.depth(m) + r.normal(0, 0.02)
                bare = [s for s in (-1, 1) if rib + s in (-1, RIBS) or gone(rib + s, m)]
                loose = gone(rib, m - l * 0.9) or gone(rib, m + l * 0.9)
                slip = -abs(r.normal(0, 0.09)) if r.random() < 0.09 else 0
                f = sp.seat(m, y + r.normal(0, 0.034 if bare else 0.01), RING_TOP - d / 2 + drop + r.normal(0, 0.018) + slip, l)
                f = f @ R('Z', r.normal(0, 0.8)) @ R('X', r.normal(0, 0.8))
                new = r.random() < 0.06
                kind = 'ring_open' if loose or len(bare) > 1 else ('ring_face' if bare else 'ring_in')
                if bare and bare[0] < 0:
                    f = f @ half
                bank.put(kind, f, (l - 0.024, w - 0.012, d), r, K.tone(r, 0.15, 0.045) * (1.35 if new else 1), half_turn=not bare)
            a += l
        # What shows through the joints.
        n = int(sp.len / 1.5)
        x = np.linspace(0, sp.len, n + 1)
        keep = np.array([not gone(rib, k) for k in (x[:-1] + x[1:]) / 2])
        keep &= np.array([not (gone(rib, x[i]) or gone(rib, x[i + 1])) for i in range(n)])
        e = np.array([[-1, 0.06], [-1, 1], [1, 1], [1, 0.06]]) * [w / 2 - 0.13, 1]
        rows = np.stack([np.stack([x, x * 0 + y + ey, RING_TOP - np.array([sp.depth(k) - 0.14 for k in x]) * ez + drop], 1) for ey, ez in e], 1)
        i = np.arange((n + 1) * 4).reshape(n + 1, 4)
        q = np.concatenate([np.stack([i[1:, k], i[:-1, k], i[:-1, k + 1], i[1:, k + 1]], 1)[keep] for k in ((0, 1) if rib == 0 else (1, 2) if rib == RIBS - 1 else (1,))])
        bed.add(sp.at(rows.reshape(-1, 3)), q, None, 'soil', tint=0.8)


def fill(sp, bed):
    """Dark earth under the steps and behind the cover stones, so no daylight comes through their joints."""
    n = int(sp.len / 1.2)
    x = np.linspace(0.1, sp.len - 0.1, n + 1)
    e = [(-1.52, -0.80), (-1.52, -0.27), (1.52, -0.27), (1.52, -0.80)]
    v = sp.at(np.concatenate([np.stack([x, x * 0 + y, x * 0 + z], 1) for y, z in e]))
    i = np.arange(n)
    for k in range(3):
        o = k * (n + 1)
        bed.add(v, np.stack([i, i + 1, i + n + 2, i + n + 1], 1) + o, None, 'soil', tint=0.6)


def hood(sp, lost, bank):
    """Thin cover stones over the ring, their ends standing out past its face, and the hook stones that hold the
    outer arches: heavy noses standing out of the face."""
    r = rng('hood', sp.seed)
    half = R('Z', 180)
    for s in (-1, 1):
        a = -0.3
        while a < sp.len:
            l = r.uniform(1.0, 1.9)
            if not any(x0 < a + l / 2 < x1 for x0, x1 in lost.get('hood', {}).get(s, ())):
                f = sp.seat(a + l / 2, s * (WIDE / 2 + r.normal(0.17, 0.035) - 0.25), RING_TOP + 0.10, l) @ R('X', r.normal(0, 1.2))
                bank.put('hood', f @ half if s < 0 else f, (l - 0.018, 0.5, 0.2 * r.uniform(0.9, 1.1)), r, K.tone(r, 0.13, 0.04))
            a += l
        for k in range(int(sp.len / 6.5)):
            a = 3.2 + k * 6.5 + r.uniform(-0.8, 0.8)
            if any(x0 - 0.5 < a < x1 + 0.5 for x0, x1 in lost.get(RIBS - 1 if s > 0 else 0, ())):
                continue
            f = sp.seat(a, s * (WIDE / 2 - 0.02), RING_TOP - 0.17, 0.36)
            bank.put('hook', f @ half if s < 0 else f, (0.36, 0.7, 0.36), r, K.tone(r, 0.1, 0.03))
        # The keystone stands proud of the ring.
        a = sp.len * 0.5
        f = sp.seat(a, s * (WIDE / 2 - 0.27), RING_TOP - sp.depth(a) * 0.5 - 0.06, 0.95)
        bank.put('key', f @ half if s < 0 else f, (0.95, 0.9, float(sp.depth(a)) + 0.26), r, K.tone(r, 0.08, 0.03) * 1.08)


def kerbs(sp, lost, bank):
    """The stones the balustrade stands on."""
    r = rng('kerb', sp.seed)
    for s in (-1, 1):
        a = 0.0
        while a < sp.len:
            l = min(r.uniform(1.2, 2.1), sp.len - a)
            if sp.len - a - l < 0.5:
                l = sp.len - a
            if not any(x0 < a + l / 2 < x1 for x0, x1 in lost.get('kerb', {}).get(s, ())):
                f = sp.seat(a + l / 2, s * (HALF + 0.17 + r.normal(0, 0.016)), RING_TOP + 0.35 + r.normal(0, 0.009), l) @ R('X', r.normal(0, 1.4))
                bank.put('kerb', f, (l - 0.02, 0.34, 0.37), r, K.tone(r, 0.12, 0.04), half_turn=True)
            a += l


def steps(sp, lost, bank):
    """Worn treads where the arch is steep, long leaning slabs where it is not."""
    r = rng('steps', sp.seed)
    a = 0.1
    while a < sp.len - 0.1:
        f = float(sp.slope(a))
        steep = abs(f) > math.radians(11)
        da = min(0.62, r.uniform(0.155, 0.18) / abs(math.sin(f))) if steep else r.uniform(0.8, 1.15)
        da = min(da, sp.len - a)
        m = a + da / 2
        f = float(sp.slope(m))
        gap = any(x0 < m < x1 for x0, x1 in lost.get('steps', ()))
        turn = R('Z', 180) if f < 0 else np.eye(4)
        o = sp.frame_at(m, r.normal(0, 0.006), r.normal(0, 0.006), abs(f) * 0.1 * np.sign(f) if steep else f)
        o = o @ R('X', r.normal(0, 0.5)) @ turn
        if steep:
            bank.put('gap' if gap else 'tread', o, (da * math.cos(f) + 0.05, 1, max(0.17, da * abs(math.sin(f)) + 0.05) / 0.2), r, K.tone(r, 0.10, 0.035))
        else:
            bank.put('gap_slab' if gap else 'slab', o, (da - 0.015, 1, 1), r, K.tone(r, 0.10, 0.035))
        if gap:  # what lies under the treads
            bank.put('slab', sp.frame_at(m, 0, RING_TOP + 0.20), (da + 0.02, 1, 0.9), r, K.tone(r, 0.08, 0.03) * 0.7)
        a += da


def cramp():
    """An iron bow-tie let into two stones."""
    p = np.array([[-0.17, -0.062], [0, -0.024], [0.17, -0.062], [0.165, 0.06], [0, 0.026], [-0.168, 0.064]])
    v, q, t = K.slab(p, -0.03, 0.012, b=0.006, inset=0.01)
    return Geo().add(v, q, t, 'iron')


def bays(sp, seed):
    """What is left of the parapet, per bay and side: slabs, chains between posts, or nothing. Both sides fail in the same
    places more often than not, so the sky shows straight through."""
    n = int(round((sp.len - 1.0) / 1.76))
    u = (np.arange(n) + 0.5) / n
    out = {}
    for s in (-1, 1):
        q = 0.72 * noise(np.stack([u * sp.len * 0.16, u * 0, u * 0], 1) + seed * 7.3, 71) + 0.42 * noise(np.stack([u * sp.len * 0.42, u * 0, u * 0 + s], 1) + seed * 3.1, 72)
        q = q - 1.2 * (np.minimum(u, 1 - u) < 0.07)
        gone, chain = np.quantile(q, 0.84), np.quantile(q, 0.60 if s > 0 else 0.66)
        out[s] = np.where(q > gone, 'gone', np.where(q > chain, 'chain', 'slab'))
    return n, out


def balustrade(sp, c, shared, seed):
    """Posts with slabs between them; where slabs have gone over, pilgrims hung chains and tied red cloth to them."""
    r = rng('rail', seed)
    n, state = bays(sp, seed)
    a = 0.5 + np.arange(n + 1) * (sp.len - 1.0) / n
    for s in (-1, 1):
        st = state[s]
        feet = []
        for i in range(n + 1):
            y, z = s * (HALF + 0.17), RING_TOP + 0.53
            o = sp.at([[a[i], y, z]])[0]
            left, right = st[max(0, i - 1)], st[min(n - 1, i)]
            alone = left == right == 'gone'
            missing = 0 < i < n and (alone and r.random() < 0.62)
            kind = 'stump' if r.random() < (0.55 if alone else 0.04) else ('bud', 'drum', 'bud', 'ball')[int(r.integers(4))]
            if i in (0, n):
                kind = 'drum'
            lean = r.normal(0, 2.0, 2) + ('gone' in (left, right)) * r.normal(0, 5, 2)
            m = frame(o, sp.h, sp.w, UP) @ R('X', lean[0]) @ R('Y', lean[1]) @ R('Z', r.normal(0, 3) + 90 * int(r.integers(4))) @ S(1.12, 1.12, r.uniform(0.96, 1.12))
            if not missing:
                K.put(shared['post'][kind][int(r.integers(len(shared['post'][kind])))], 'bridge.post', c, m, K.tone(r, 0.15, 0.04))
            feet.append((o, kind, missing))
        for i in range(n):
            (p, k0, m0), (q, k1, m1) = feet[i], feet[i + 1]
            if st[i] == 'gone':
                continue
            mid = (p + q) / 2
            d = q - p
            sheared = np.eye(4)
            # x keeps its plan length and climbs with the bay; uprights stay upright.
            sheared[:3, 0], sheared[:3, 1], sheared[:3, 2], sheared[:3, 3] = d / 1.72, sp.w, UP, mid
            if st[i] == 'chain' or m0 or m1 or 'stump' in (k0, k1):
                if m0 or m1:
                    continue
                for h, load in ((0.66, 1.0), (0.30, 0.3)):
                    if 'stump' in (k0, k1):
                        h -= 0.28
                        if h < 0.1:
                            continue
                    k = int(r.integers(len(shared['chain'])))
                    me, sag = shared['chain'][k]
                    m = sheared @ T(0, r.normal(0, 0.01), h)
                    K.put(me, 'bridge.chain', c, m, K.tone(r, 0.15, 0.05))
                    for _ in range(int(r.poisson(3.2 * load))):
                        x = r.uniform(-0.78, 0.78)
                        at = m @ np.array([x, 0, Q.chain_z(x, 1.72, sag), 1])
                        K.put(shared['strip'][int(r.integers(len(shared['strip'])))], 'bridge.strip', c, T(*at[:3]) @ R('Z', WIND - 90 + r.normal(0, 16)) @ S(r.uniform(0.6, 1.0)), np.array([1, 1, 1]) * r.uniform(0.6, 1.3))
                    if load == 1 and r.random() < 0.55:
                        x = r.uniform(-0.6, 0.6)
                        at = m @ np.array([x, 0, Q.chain_z(x, 1.72, sag), 1])
                        K.put(shared['streamer'][int(r.integers(len(shared['streamer'])))], 'bridge.streamer', c, T(*at[:3]) @ R('Z', WIND - 90 + r.normal(0, 9)) @ S(r.uniform(0.75, 1.15)), np.ones(3) * r.uniform(0.8, 1.3))
                    for _ in range(int(r.poisson(3 * load))):
                        x = r.uniform(-0.8, 0.8)
                        at = m @ np.array([x, 0, Q.chain_z(x, 1.72, sag), 1])
                        K.put(shared['lock'][int(r.integers(len(shared['lock'])))], 'bridge.lock', c, T(*at[:3]) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 14)) @ S(r.uniform(1.0, 1.6)), K.tone(r, 0.25, 0.1))
            else:
                kind = ('whole', 'whole', 'whole', 'broken', 'low')[int(r.integers(5))]
                if 'gone' in (st[max(0, i - 1)], st[min(n - 1, i + 1)]):
                    kind = ('broken', 'low')[int(r.integers(2))]
                m = sheared @ (S(-1, 1, 1) if r.random() < 0.5 else np.eye(4)) @ R('X', r.normal(0, 1.6)) @ T(0, r.normal(0, 0.014), 0.0)
                K.put(shared['panel'][kind][int(r.integers(2))], 'bridge.panel', c, m, K.tone(r, 0.14, 0.04))
    return n, state


def hangers(sp, c, shared, seed):
    """Creepers and roots that hang out of the joints of the ring, in a few thick places and not evenly, and tufts on
    the ledges."""
    r = rng('hang', seed)
    spots = np.sort(np.concatenate([r.uniform(0.06, 0.94, 7), r.choice([0.3, 0.55, 0.8], 1) + r.normal(0, 0.02, 3)]))
    for u in spots:
        for _ in range(int(r.integers(2, 6))):
            a = float(np.clip(u * sp.len + r.normal(0, 1.1), 1.0, sp.len - 1.0))
            s = r.choice([-1, 1, 1])
            d = float(sp.depth(a))
            if r.random() < 0.3:      # over the face, from under the cover stones
                y, z = s * (WIDE / 2 + 0.05), RING_TOP - r.uniform(0.05, 0.4)
            else:                     # from the underside
                y, z = r.uniform(0.2, 1.5) * s, RING_TOP - d + 0.10
            o = sp.at([[a, y, z]])[0]
            f = frame(o, sp.h, sp.w, UP) @ R('Z', (0 if s > 0 else 180) + r.normal(0, 25)) @ S(r.uniform(0.7, 1.3))
            if r.random() < 0.62:
                K.put(shared['creeper'][int(r.integers(len(shared['creeper'])))], 'bridge.creeper', c, f, np.ones(3) * r.uniform(0.7, 1.15))
            else:
                K.put(shared['root'][int(r.integers(len(shared['root'])))], 'bridge.root', c, f @ S(1.5), np.ones(3) * r.uniform(0.7, 1.3))
    for k in range(int(sp.len * 1.3)):
        a = r.uniform(0.5, sp.len - 0.5)
        s = r.choice([-1, 1])
        if r.random() < 0.55:
            y, z, out = s * (WIDE / 2 + 0.10), RING_TOP + r.uniform(-0.1, 0.2), 48
        else:
            y, z, out = s * r.uniform(1.0, HALF), -0.02, 8
        o = sp.at([[a, y, z]])[0]
        m = frame(o, sp.h, sp.w, UP) @ R('X', -s * out * r.uniform(0.6, 1.1)) @ R('Z', r.uniform(0, 360)) @ S(r.uniform(0.5, 1.1))
        kind = 'grass' if r.random() < 0.7 else 'fern'
        K.put(shared[kind][int(r.integers(len(shared[kind])))], f'bridge.{kind}', c, m, np.ones(3) * r.uniform(0.6, 1.1))


def rim_out(o, out, deck, far=9.0, drop=1.3):
    """How far the rock still carries, walking out from o: metres."""
    x = np.arange(-6.0, far, 0.25)
    side = np.cross(UP, out)
    h = np.median(np.stack([G.height(o[:2] + np.outer(x, out[:2]) + side[:2] * k) for k in (-1.2, 0, 1.2)]), 0)
    bad = np.nonzero(h < deck - drop)[0]
    return float(x[bad[0]] - 0.25) if len(bad) else far


def footing(bank, bed, sp, end, seed, c, shared):
    """Where an arch leaves the rock: a seat of big dressed blocks. Under the arch's foot it stands out a hand's breadth;
    below that every course steps back until it meets the cliff, or out where there is rock to stand on."""
    r = rng('footing', seed)
    a = 0.0 if end == 0 else sp.len
    out = sp.h if end == 0 else -sp.h
    f = float(sp.slope(a)) * (1 if end == 0 else -1)
    o = sp.at([[a, 0, 0]])[0]
    side = np.cross(UP, out)
    d = float(sp.depth(a))
    toe = np.array([math.sin(f) * d, RING_TOP - math.cos(f) * d])
    skew = lambda z: float(np.interp(z, [toe[1], RING_TOP], [toe[0], 0.0]))
    F = lambda x, y, z, turn: frame(o, out, side, UP) @ T(x, y, z) @ R('Z', turn)

    def course(front, half, z1, h, back, deep=1.05, loose=0.02):
        """One row of blocks round three sides, its top at z1. A block's outer face is its +y."""
        y = -half
        while y < half - 0.05:
            l = r.uniform(1.2, 2.2)
            if half - y - l < 0.8:
                l = half - y
            bank.put('foot', F(front - deep / 2 + r.normal(0, loose), y + l / 2, z1 - h / 2 + r.normal(0, 0.008), -90) @ R('Z', r.normal(0, 0.9)), (l - 0.026, deep, h - 0.018), r, K.tone(r, 0.14, 0.045))
            y += l
        for s in (-1, 1):
            x = front - deep + 0.03
            while x > back:
                l = r.uniform(1.3, 2.3)
                bank.put('foot', F(x - l / 2, s * (half - deep / 2 + r.normal(0, loose)), z1 - h / 2 + r.normal(0, 0.008), 0 if s > 0 else 180) @ R('Z', r.normal(0, 0.9)), (l - 0.026, deep, h - 0.018), r, K.tone(r, 0.14, 0.045))
                x -= l
        q = np.array([[back, -half + 0.12, z1 - 0.05], [front - 0.12, -half + 0.12, z1 - 0.05], [front - 0.12, half - 0.12, z1 - 0.05], [back, half - 0.12, z1 - 0.05]])
        bed.add(K.move(q, F(0, 0, 0, 0)), [[0, 1, 2, 3]], None, 'soil', tint=0.6)
    # Beside and behind the foot of the ring, flush with it.
    z = RING_TOP + 0.36
    while z > toe[1] + 0.25:
        h = min(r.uniform(0.56, 0.7), z - toe[1])
        if z - h - toe[1] < 0.25:
            h = z - toe[1]
        course(skew(z - h) - 0.12, WIDE / 2 - 0.02, z, h, -4.6)
        z -= h
    # The seat itself and what carries it.
    front, half, z = toe[0] + 0.40, WIDE / 2 + 0.38, toe[1] + 0.05
    # Ivy on the ledge of the seat: it hides how the last blocks end against the rock.
    for x, y, look in [(front, r.uniform(-half, half), out) for _ in range(3)] + [(front - r.uniform(0.2, 2.2), s * half, side * s) for s in (-1, 1, 1) for _ in range(2)]:
        m = frame((F(x, y, z - r.uniform(0, 0.9), 0) @ [0, 0, 0, 1])[:3], np.cross(look, UP), look, UP)
        K.put(shared['creeper'][int(r.integers(len(shared['creeper'])))], 'bridge.creeper', c, m @ S(r.uniform(0.8, 1.35)), np.ones(3) * r.uniform(0.7, 1.15))
    stands = lambda x, low: float(np.median(G.height([(o + out * x + side * k)[:2] for k in (-1.5, 0, 1.5)]))) - o[2] > low
    n = 0
    while n < 9:
        h = r.uniform(0.84, 1.02)
        course(front, half, z, h, min(-4.6, front - 5.5), loose=0.035)
        z -= h
        n += 1
        if stands(front + 0.35, z):
            break
        if stands(front + 0.3, z - 1.0):     # rock close under it: the next course is broader and sits down on it
            front, half = front + 0.30, half + 0.26
        else:
            front, half = front - r.uniform(0.45, 0.65), half - 0.10
    print(f'footing {seed}: slope {math.degrees(f):.0f}, toe {toe[0]:.1f} {toe[1]:.1f}, {n} courses down to {z:.1f}')


def pavilion(c, shared, bank, along_):
    """The rest pavilion on the needle: four thin posts and a steep roof with high corners, open on all sides, a bell
    over the walk and one lantern. Weathered bare, so that lantern and cloth are the only colour out here."""
    r = rng('rest', 1)
    o = NEEDLE
    turn = math.degrees(math.atan2(along_[1], along_[0])) - 90     # its y runs along the walk
    base = T(*o) @ R('Z', turn)
    g = Geo()
    # The floor: broken flags inside an uneven kerb.
    pts = Q.strewn(r, (-5.4, -5.4, 5.4, 5.4), 0.6, 1.3)
    rad = lambda a: 4.75 + 0.4 * noise(np.stack([np.cos(a) * 1.6, np.sin(a) * 1.6, a * 0], -1).reshape(-1, 3), 5)

    def keep(p):
        d = np.hypot(*p)
        k = float(rad(np.array([math.atan2(p[1], p[0])]))[0])
        return 0.97 if d < k - 0.4 else (0.55 if d < k + 0.2 else 0)
    loc = Geo()
    Q.flags(loc, r, pts, keep, 1.5, lambda p: p[:, 0] * 0 - 0.02, thick=0.4, gap=0.022, top=0.0, settle=0.022, tilt=0.016)
    k = 32
    for i in range(k):
        a = i / k * K.TAU + r.normal(0, 0.03)
        d = float(rad(np.array([a]))[0]) + 0.35
        if r.random() < 0.15 or abs(math.sin(a)) > 0.93:
            continue
        f = base @ T(math.cos(a) * d, math.sin(a) * d, -0.16 + r.normal(0, 0.045)) @ R('Z', math.degrees(a) + 90 + r.normal(0, 6)) @ R('X', r.normal(0, 4))
        bank.put('kerb', f, (r.uniform(0.8, 1.05), r.uniform(0.36, 0.5), 0.45), r, K.tone(r, 0.12, 0.04), half_turn=True)
    X, Y, H = 1.85, 1.6, 3.55
    for x in (-1, 1):
        for y in (-1, 1):
            v, q, _, _, _ = K.lathe([(0.30, -0.25), (0.31, 0.05), (0.25, 0.1), (0.28, 0.16), (0.25, 0.24), (0.17, 0.29), (0.0, 0.295)], 14)
            loc.add(K.wear(v, (0.6, 0.6, 0.5), r, 0.008, 1, 0.05, 6) + [x * X, y * Y, 0], q, None, 'carved', tint=K.tone(r, 0.08, 0.03))
    g.merge(loc, base)
    K.put(g.mesh('rest.floor'), 'rest.floor', c, lit=True)
    # Timber.
    w = Geo()
    lean = {(-1, -1): (0.05, 0.02), (1, -1): (0.08, -0.03), (-1, 1): (0.03, 0.04), (1, 1): (0.09, 0.0)}

    def beam(a, b, wd, h, mat='timber_dark', **kw):
        v, q, t, uq, ut = K.timber(a, b, wd, h, r, **kw) if min(wd, h) > 0.06 else K.bar(a, b, wd, h, r=r)
        w.add(v, q, t, mat, uq, ut, tint=K.tone(r, 0.1, 0.04))
    tops = {}
    for (x, y), (lx, ly) in lean.items():
        p = np.array([[x * X, y * Y, 0.27], [x * X + lx * 0.4, y * Y + ly * 0.5, 0.27 + H * 0.5], [x * X + lx, y * Y + ly, 0.27 + H]])
        v, q, t, uq, ut = K.tube(np.vstack([p[0], p[0] * 0.5 + p[1] * 0.5, p[1], p[1] * 0.5 + p[2] * 0.5, p[2]]), [0.118, 0.12, 0.116, 0.11, 0.10], 10)
        w.add(v, q, t, 'timber_dark', uq, ut)
        tops[x, y] = p[2]
    U = lambda x, y, z: tops[x, y] + [0, 0, z]
    for z, h, wd, over in ((-0.20, 0.20, 0.10, 0.34), (0.01, 0.11, 0.19, 0.40)):
        for y in (-1, 1):
            beam(U(-1, y, z), U(1, y, z), wd, h, over=over, sag=0.03)
        for x in (-1, 1):
            beam(U(x, -1, z + 0.003), U(x, 1, z + 0.003), wd, h, over=over, sag=0.02)
    for x in (-1, 1):
        for y in (-1, 1):
            beam(U(x, y, -0.75), U(x, y, -0.28) + [-x * 0.45, 0, 0], 0.06, 0.09, seg=1)
            beam(U(x, y, -0.75), U(x, y, -0.28) + [0, -y * 0.45, 0], 0.06, 0.09, seg=1)
    # Cross beams, king posts and the ridge pole.
    zt = 0.27 + H
    for x in (-1, 1):
        beam([x * X * 0.5, -Y - 0.1, zt + 0.42], [x * X * 0.5, Y + 0.1, zt + 0.42], 0.18, 0.2, sag=0.03)
        beam([x * X * 0.5, 0, zt + 0.5], [x * X * 0.5, 0, zt + 1.95], 0.15, 0.15)
    beam([-X * 0.9, 0, zt + 0.44], [X * 0.9, 0, zt + 0.40], 0.2, 0.2, sag=0.05)
    beam([-X * 0.95, 0, zt + 2.0], [X * 0.95, 0, zt + 1.96], 0.15, 0.17, sag=0.10)
    K.put(Geo().merge(w, base).mesh('rest.timber'), 'rest.timber', c, lit=True)
    br = Q.bracket(3, 1).mesh('bracket.rest')
    for x, y, rot in [(x * X, y * Y, 180 if y < 0 else 0) for y in (-1, 1) for x in (-1, 0, 1)] + [(-X, 0, 90), (X, 0, -90)]:
        K.put(br, 'rest.bracket', c, base @ T(x, y, zt + 0.07) @ R('Z', rot + r.normal(0, 1.5)) @ S(0.85), K.tone(r, 0.12, 0.05))
    # Roof: its ridge runs across the walk, so the flight sees the long curved side with both lifted corners.
    EX, EY = X + 1.35, Y + 1.35
    cor = np.array([[-EX, -EY], [EX, -EY], [EX, EY], [-EX, EY]])
    rc = cor @ base[:2, :2].T + base[:2, 3]
    rf = Q.Roof(rc, o[2] + zt + 0.22, 2.65, [EY, 1.25, EY, 1.25], seed=4, lift=0.86, push=0.34, curve=0.55, gable=1.25, sag=0.24, reach=2.2)
    Q.lay_roof(rf, c, 'rest', shared['tiles'], pitch=0.25, step=0.29, gone=0.045, slip=0.07, tint=(1.0, 1.02, 0.98), bald=((*(rc[1] * 0.6 + rc[2] * 0.4 + (rc.mean(0) - rc[1]) * 0.25), 0.45),), beasts=2)
    Q.under_roof(rf, c, 'rest', 1.15)
    ridge_and_gables(rf, c, 'rest', base, EX, EY, 1.25, shared)
    # The bell, over the walk, and the lantern under the eave on the flight's side.
    K.put(Q.bell(2, 1.2).mesh('rest.bell'), 'rest.bell', c, base @ T(0, 0, zt + 0.16) @ R('X', 2.5) @ R('Z', 20))
    m = base @ T(-X - 0.62, -0.55, zt - 0.62) @ R('Y', 3) @ S(1.25)
    K.put(shared['paper'], 'rest.lantern', c, m)
    # What someone tied to the posts.
    for (x, y), z, size in (((-1, -1), 2.6, 1.25), ((-1, 1), 2.2, 1.0), ((1, -1), 2.9, 0.9)):
        p = (base @ np.array([x * (X + 0.12), y * Y, z, 1]))[:3]
        K.put(shared['streamer'][int(r.integers(len(shared['streamer'])))], 'rest.streamer', c, T(*p) @ R('Z', WIND - 90 + r.normal(0, 8)) @ S(size))
    return m[:3, 3]


def ridge_and_gables(rf, c, name, base, EX, EY, gable, shared, h=0.85):
    """The main ridge with its two ends, the verge ridges and the boarded gables of a hip-and-gable roof."""
    r = rng(name, 'ridge')
    g = Geo()
    s = rf.side[0]
    u = np.linspace(gable * 0.86, s['len'] - gable * 0.86, 15)
    top = (rf.at(0, u, u * 0 + rf.full) + rf.at(2, s['len'] - u, u * 0 + rf.full)) / 2
    top[:, 2] += 0.02
    big = [(x * 1.25, y * 1.45) for x, y in Q.RIDGE]
    Q.sweep(g, top, big, 'tile_glaze', jit=1 + r.normal(0, 0.02, (len(top), 2)), tint=0.9)
    for i, (e, inward) in enumerate(((top[0], top[1] - top[0]), (top[-1], top[-2] - top[-1]))):
        x = unit(inward * [1, 1, 0])
        me = shared['ridge_end'][i % len(shared['ridge_end'])]
        K.put(me, f'{name}.ridge_end', c, frame(e + [0, 0, 0.12], x, np.cross(UP, x), UP) @ R('Y', r.normal(0, 3)) @ S(h / 0.9), K.tone(r, 0.1, 0.04))
    for side in (0, 2):
        for end in (0, 1):
            uu = gable + 0.02 if end == 0 else s['len'] - gable - 0.02
            v = np.linspace(rf.full - 0.05, gable * 0.9, 9)
            p = rf.at(side, v * 0 + uu, v)
            p[:, 2] += 0.03
            Q.sweep(g, p, Q.RIDGE, 'tile_glaze', jit=1 + r.normal(0, 0.03, (9, 2)), tint=r.uniform(0.75, 1))
    K.put(g.mesh(f'{name}.ridge'), f'{name}.ridge', c, lit=True)
    b = Geo()
    for end in (0, 1):
        uu = gable + 0.10 if end == 0 else s['len'] - gable - 0.10
        v = np.linspace(gable * 0.9, rf.full, 9)
        a = rf.at(0, v * 0 + uu, v)
        d = rf.at(2, v * 0 + s['len'] - uu, v)
        out = unit((rf.c[0] - rf.c[1]) if end == 0 else (rf.c[1] - rf.c[0]))
        out = np.array([*out, 0])
        # Upright boards closing the gable, set back, and the two curved barge boards in front of them.
        low = min(a[0, 2], d[0, 2]) - 0.05
        n = 14
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n - 0.006
            f = lambda t: (np.interp(t * 2, np.linspace(0, 1, 9), a[:, 2]) if t < 0.5 else np.interp(2 - t * 2, np.linspace(0, 1, 9), d[:, 2])) - 0.10
            p0, p1 = a[0] * (1 - t0) + d[0] * t0, a[0] * (1 - t1) + d[0] * t1
            quad = np.array([[*p0[:2], low], [*p1[:2], low], [*p1[:2], max(low + 0.02, f(t1))], [*p0[:2], max(low + 0.02, f(t0))]]) - out * (0.12 + r.uniform(0, 0.012))
            uv = [[(t0 * 3, 0), (t1 * 3, 0), (t1 * 3, f(t1) - low), (t0 * 3, f(t0) - low)]]
            nn = np.cross(quad[1] - quad[0], quad[2] - quad[0])
            qd, uv = ([[0, 1, 2, 3]], uv) if nn @ out > 0 else ([[3, 2, 1, 0]], [uv[0][::-1]])
            b.add(quad, qd, None, 'timber_red', uv, tint=K.tone(r, 0.12, 0.05) * 0.8)
        for q in (a, d):
            path = q + out * 0.05 - [0, 0, 0.16]
            Q.sweep(b, path, [(-0.03, -0.13), (0.03, -0.13), (0.03, 0.13), (-0.03, 0.13)], 'timber_dark', uvs=True)
        # The hanging fish under the peak.
        pk = (a[-1] + d[-1]) / 2 + out * 0.09
        v, q, t = K.slab(np.array([[-0.05, -0.62], [0.05, -0.62], [0.17, -0.42], [0.13, -0.2], [0.2, -0.05], [-0.2, -0.05], [-0.13, -0.2], [-0.17, -0.42]]), -0.02, 0.03, b=0.01, inset=0.02)
        sd = np.cross(UP, out)
        b.add(K.move(v, frame(pk - [0, 0, 0.12], sd, UP, out)), q, t, 'timber_dark')
    K.put(b.mesh(f'{name}.gable'), f'{name}.gable', c, lit=True)


def shared_meshes():
    s = {
        'post': {k: [Q.post(i + 10 * j, k).mesh(f'post.{k}{i}') for i in range(2)] for j, k in enumerate(('bud', 'drum', 'ball', 'stump'))},
        'panel': {k: [Q.panel(i, k).mesh(f'panel.{k}{i}') for i in range(2)] for k in ('whole', 'broken', 'low')},
        'chain': [(Q.chain(i, sag=g).mesh(f'chain{i}'), g) for i, g in enumerate((0.16, 0.26, 0.36))],
        'strip': [Q.strip(i).mesh(f'strip{i}') for i in range(6)],
        'streamer': [Q.streamer(i).mesh(f'streamer{i}') for i in range(6)],
        'lock': [Q.lock(i).mesh(f'lock{i}') for i in range(5)],
        'root': [Q.root(i, 1.5).mesh(f'root{i}') for i in range(5)],
        'creeper': [Q.creeper(i, l).mesh(f'creeper{i}') for i, l in enumerate((1.3, 1.9, 2.6, 3.4, 2.2))],
        'grass': [Q.tuft(i, 'grass').mesh(f'weed{i}') for i in range(4)],
        'fern': [Q.tuft(i + 5, 'fern').mesh(f'fern{i}') for i in range(3)],
        'lantern': [Q.lantern(1, 2.3).mesh('lantern')],
        'paper': Q.paper_lantern().mesh('rest.paper'),
    }
    return s


def build():
    K.fresh()
    c = K.coll('bridge')
    sh = shared_meshes()
    A, N, E = COURT_END, NEEDLE, TERRACE_END
    h0, h1 = unit((N - A) * [1, 1, 0]), unit((E - N) * [1, 1, 0])
    # The arches begin where the rock ends, far enough out that their footings show.
    s_a = float(np.clip(rim_out(A, h0, A[2]) - 0.5, -1.0, 3.2)) if G.known() else 1.0
    s_e = float(np.clip(rim_out(E, -h1, E[2]) - 0.5, -2.5, 2.2)) if G.known() else 1.0
    r0 = float(np.clip(rim_out(N, -h0, N[2]) - 0.7, 5.2, 6.4)) if G.known() else 6.0
    r1 = float(np.clip(rim_out(N, h1, N[2]) - 0.8, 5.2, 6.4)) if G.known() else 6.0
    print(f'arches start {s_a:.1f} m out from the court, {r0:.1f} and {r1:.1f} from the needle, {s_e:.1f} from the terrace')
    spans = [Span(A, N, s_a, r0, 7.0, 1), Span(N, E, r1, s_e, 9.6, 2)]
    for sp in spans:
        print(f'arch {sp.len:.1f} m long, slopes {math.degrees(float(sp.slope(0))):.0f} to {math.degrees(float(sp.slope(sp.len))):.0f}, crown {sp.at([[sp.len / 2, 0, 0]])[0][2]:.1f}')
    L = [s.len for s in spans]
    lost = [
        {0: [(L[0] * 0.41, L[0] * 0.455)], 'hood': {1: [(L[0] * 0.43, L[0] * 0.45)]}, 'steps': [(L[0] * 0.60, L[0] * 0.615)]},
        {4: [(L[1] * 0.355, L[1] * 0.385)], 0: [(L[1] * 0.62, L[1] * 0.66)], 'hood': {1: [(L[1] * 0.35, L[1] * 0.40), (L[1] * 0.70, L[1] * 0.72)]}, 'steps': [(L[1] * 0.3, L[1] * 0.32), (L[1] * 0.62, L[1] * 0.64)]},
    ]
    bank, bed = K.Bank(c, 'bridge'), Geo()
    bridge_stones(bank)
    for i, sp in enumerate(spans):
        # Kerb stones go with the slabs that stood on them, about one in three.
        n, state = bays(sp, i + 1)
        w = (sp.len - 1.0) / n
        lost[i]['kerb'] = {s: [(0.5 + k * w + 0.1, 0.5 + (k + 1) * w - 0.1) for k in range(n) if state[s][k] == 'gone' and rng('kerbgap', i, s, k).random() < 0.38] for s in (-1, 1)}
        ring(sp, lost[i], bank, bed)
        fill(sp, bed)
        hood(sp, lost[i], bank)
        kerbs(sp, lost[i], bank)
        steps(sp, lost[i], bank)
        balustrade(sp, c, sh, i + 1)
        hangers(sp, c, sh, i + 1)
        r = rng('cramps', i)
        cm = K.bpy.data.meshes.get('cramp') or cramp().mesh('cramp')
        for s in (-1, 1):
            a = 0.8
            while a < sp.len - 0.8:
                if not any(x0 - 0.3 < a < x1 + 0.3 for x0, x1 in lost[i].get(4 if s > 0 else 0, ())):
                    f = sp.frame_at(a, s * (WIDE / 2 + 0.02), RING_TOP - sp.depth(a) * r.uniform(0.25, 0.6))
                    m = frame(f[:3, 3], f[:3, 0] * s, -f[:3, 2] * -1, f[:3, 1] * s)
                    K.put(cm, 'bridge.cramp', c, m @ R('Z', r.normal(0, 6)) @ S(r.uniform(0.8, 1.1)), K.tone(r, 0.2, 0.08))
                a += r.uniform(1.2, 3.2)
    for k, (sp, end) in enumerate(((spans[0], 0), (spans[0], 1), (spans[1], 0), (spans[1], 1))):
        footing(bank, bed, sp, end, k + 1, c, sh)
    K.put(bed.mesh('bridge.bed'), 'bridge.bed', c)
    landings(bank, spans)
    approach(bank, c, sh, spans[0], 0, s_a)
    approach(bank, c, sh, spans[1], 1, s_e)
    K.SWAP.update(timber_red='timber_dark', timber_paint='timber_dark', tile_glaze='tile_grey')
    sh['tiles'] = Q.tile_set(1)
    sh['ridge_end'] = [Q.ridge_end(i).mesh(f'ridge_end{i}') for i in range(2)]
    lamps = [(pavilion(c, sh, bank, unit(h0 + h1)), dict(power=11, reach=9, size=0.3))]
    K.SWAP.clear()
    # Stone lanterns where the bridge comes in on the terrace; the court's end has the gate's own lights.
    r = rng('lamps', 3)
    sp = spans[1]
    for s in (-1, 1):
        o = sp.at([[sp.len, s * 2.5, 0]])[0] + sp.h * (s_e + 1.4)
        m = T(o[0], o[1], float(G.ground(o[None])[0]) - 0.04) @ R('Z', math.degrees(math.atan2(sp.h[1], sp.h[0])) + r.normal(0, 4)) @ R('X', r.normal(0, 2.0)) @ R('Y', r.normal(0, 1.5))
        K.put(sh['lantern'][0], 'bridge.lantern', c, m, K.tone(r, 0.08, 0.03))
        lamps.append(((m @ np.array([0, 0, 1.6, 1]))[:3], dict(power=5, reach=7)))
    return c, spans, lamps


def approach(bank, c, shared, sp, end, length):
    """The parapet from the first post of an arch back to where the court's or the terrace's own begins."""
    r = rng('approach', end)
    o = sp.at([[0.0 if end == 0 else sp.len, 0, 0]])[0]
    o[2] = COURT_END[2] if end == 0 else TERRACE_END[2]
    back = -sp.h if end == 0 else sp.h
    n = max(1, int(round(length / 1.7)))
    d = length / n
    for s in (-1, 1):
        y = sp.w * s * (HALF + 0.17)
        for i in range(n):
            a, b = o + y + back * (d * i - 0.2), o + y + back * (d * (i + 1) - 0.1)
            bank.put('kerb', frame((a + b) / 2 + UP * (RING_TOP + 0.35), back, np.cross(UP, back), UP) @ R('X', r.normal(0, 1.2)), (np.linalg.norm(b - a) - 0.02, 0.34, 0.37), r, K.tone(r, 0.12, 0.04), half_turn=True)
            m = frame(b + UP * (RING_TOP + 0.53), sp.h, sp.w, UP) @ R('X', r.normal(0, 1.5)) @ R('Y', r.normal(0, 1.5))
            K.put(shared['post'][('drum', 'bud')[i % 2]][int(r.integers(2))], 'bridge.post', c, m @ S(1.12), K.tone(r, 0.13, 0.04))
            p = np.eye(4)
            p[:3, 0], p[:3, 1], p[:3, 2], p[:3, 3] = (b - a) / 1.72, np.cross(UP, back), UP, (a + b) / 2 + UP * (RING_TOP + 0.53)
            K.put(shared['panel'][('whole', 'low', 'broken')[int(r.integers(3))]][int(r.integers(2))], 'bridge.panel', c, p @ R('X', r.normal(0, 1.4)), K.tone(r, 0.13, 0.04))


def landings(bank, spans):
    """Worn slabs where the arches meet the ground, so no edge of a step ends in the air."""
    r = rng('land', 1)
    s0, s1 = spans
    A, N, E = COURT_END, NEEDLE, TERRACE_END
    for sp, a, z, back, deep in ((s0, 0.0, A[2], -1, None), (s0, s0.len, N[2], 1, 1.9), (s1, 0.0, N[2], -1, 1.9), (s1, s1.len, E[2], 1, None)):
        o = sp.at([[a, 0, 0]])[0]
        if deep is None:    # up to where the court's or the terrace's own paving begins
            deep = 1.2 + float(np.linalg.norm((o - (A if a == 0 else E))[:2]))
        x = 0.03
        while x < deep:
            d = r.uniform(0.75, 1.0)
            f = frame([o[0], o[1], z], sp.h * back, np.cross(UP, sp.h * back), UP)
            bank.put('slab', f @ T(x + d / 2, r.normal(0, 0.05), r.normal(0, 0.012)) @ R('X', r.normal(0, 0.6)) @ R('Y', r.normal(0, 0.6)), (d - 0.02, r.uniform(1.1, 1.22), 1.4), r, K.tone(r, 0.10, 0.035))
            x += d


def main():
    import bpy
    import json
    c, spans, lamps = build()
    solid = [o for o in c.objects if o.type == 'MESH']
    leaf = {'grass', 'fern', 'creeper'}
    bpy.context.view_layer.update()
    V.stand_ins()
    if '--draft' not in ARGS:
        K.bake_masks([o for o in solid if not any(k in o.name for k in leaf)], distance=1.6, growth=0.75, drips=0.55)
    import export_raw
    hide = bpy.data.collections['stand-ins']
    pav = [o for o in solid if o.name.startswith('rest.')]
    names = {o.name for o in pav}
    export_raw.write([o for o in solid if o.name not in names], os.path.join(V.OUT, 'bridge-arches'))
    export_raw.write(pav, os.path.join(V.OUT, 'bridge-rest'))
    json.dump({'lamps': [{'position': [round(float(v), 3) for v in (p[0], p[2], -p[1])], **k} for p, k in lamps]}, open(os.path.join(V.OUT, 'bridge-lamps.json'), 'w'))
    K.save('bridge')
    V.light()
    shots = ARGS[ARGS.index('--shots') + 1] if '--shots' in ARGS else ''
    for f in [x for x in shots.split(',') if x]:
        V.at_frame(int(f))
        V.shoot(f'bridge-f{f}', samples=80)
    if '--close' in ARGS:
        s0, s1 = spans
        m = s1.at([[s1.len * 0.5, 0, 0]])[0]
        look = {
            'hero': (m + s1.w * 62 - s1.h * 14 + UP * -9, m + UP * -4, 52),
            'side': (m + s1.w * 15 - s1.h * 6 + UP * -3, m, 45),
            'court': (s0.at([[0, 0, 0]])[0] + s0.w * 15 + s0.h * 9 + UP * -4, s0.at([[2, 0, -2]])[0], 45),
            'prow': (s1.at([[s1.len, 0, 0]])[0] + s1.w * 17 - s1.h * 10 + UP * -2, s1.at([[s1.len - 2, 0, -2]])[0], 45),
            'deck': (s1.at([[4, 0, 1.7]])[0], s1.at([[18, 0, 0.8]])[0], 55),
            'rest': (NEEDLE + s0.w * 14 - s0.h * 11 + UP * 3.5, NEEDLE + UP * 2.2, 42),
        }
        for k, v in look.items():
            V.look(*v)
            V.shoot(f'bridge-close-{k}')


main()
