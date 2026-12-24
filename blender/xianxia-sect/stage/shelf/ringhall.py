"""Buildings with n equal sides (pagodas, round pavilions), laid from the gate's own timber and tile kit.

    import ringhall as H
    rf = H.RingRoof(8, a_in=6.6, a_out=10, eave=12.0)     # a = apothem: from the middle to the middle of a side
    side, hip = rf.side(seed), rf.hip_ridge(seed)          # Parts in a side's own frame: its outside is -y, x runs right
    H.around(side, 'roof', 'lib', O, 8)                    # n copies round the axis
    H.air(objects); H.tidy(objects)                        # small-scale open air into the masks, masks and uv in steps

Everything is a gate/kit.py Part, metres, z up. Made for the library pagoda and the jade slip pavilion.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
for p_ in (STAGE, os.path.join(STAGE, 'gate'), HERE):
    if p_ not in sys.path:
        sys.path.insert(0, p_)

import bpy
import numpy as np

import kit
from kit import Part, R, S, T, box, extrude, face_normals, fbm, frames, join, lathe, many, mid, noise, put, quads, ring, smooth, spline, stone, sweep, tube
import timber


def rng(seed):
    return np.random.default_rng(seed)


def place(o, yaw):
    """The matrix of a stop: its middle o in the page's axes, turned by yaw (see STOPS in layout.ts)."""
    return kit.page(*o) @ R('Z', yaw)


def font():
    """The regular script if this machine has it, else the bold Ming face of the box."""
    for f in ('/C:/Windows/Fonts/simkai.ttf', '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc', 'C:/Windows/Fonts/simkai.ttf'):
        if os.path.exists(f) and os.path.getsize(f) > 1000:
            return f
    raise RuntimeError('no Chinese font')


def around(part, name, col, O, n, start=0, step=1, first=None, jitter=0.0, **kw):
    """Copies of one side round the axis. part may be a mesh that is there already. first: skip(k) -> bool."""
    me, out = part, []
    g = rng(len(name) * 7 + n)
    for k in range(start, n, step):
        if first and not first(k):
            continue
        m = O @ R('Z', 360 * k / n + (g.normal(0, jitter) if jitter else 0))
        ob = put(me, name, col, m, **kw)
        me = ob.data
        out.append(ob)
    return out


def scatter(part, M, tone=None, grow=None, bare=None):
    """Copies at many places as one Part, each with its own tone (n, 3), growth and lost finish."""
    p = many(part, M)
    if p is None:
        return None
    k = len(part.v)
    if tone is not None:
        base = np.ones((k, 3)) if part.c is None else part.c[:, :3]
        p.c = (np.asarray(tone)[:, None] * base[None]).reshape(-1, 3)
    if grow is not None:
        p.m[:, 2] = np.clip(np.repeat(grow, k) + np.tile(part.m[:, 2], len(M)), 0, 1)
    if bare is not None:
        p.m[:, 1] = np.repeat(np.asarray(bare, float), k)
    return p


def tones(g, n, spread=0.12, warm=0.04):
    return np.clip(1 + g.normal(0, spread, (n, 1)), 0.5, 1.6) * (1 + np.array([1.0, 0.0, -1.0]) * g.normal(0, warm, (n, 1)))


# ---------------------------------------------------------------- roofs

def _cover(p, L, mat, lips=True):
    """One round cover tile and one pan to its right: x across, y up the slope, z out. lips: their front edges have thickness."""
    c, w = 0.29 * p, p / 2 * 1.03
    a = np.linspace(0, math.pi, 5)
    rr = lambda k, y, up: np.stack([np.cos(a) * c * k, np.full(5, y), np.sin(a) * c * k * 1.05 + up], 1)
    v = np.concatenate([rr(1, 0, 0.035), rr(0.88, L * 1.12, 0.012), rr(0.72, 0.004, 0.035)])
    cov = Part(v, np.concatenate([quads(np.arange(10).reshape(2, 5).T), quads(np.r_[np.arange(10, 15), np.arange(5)].reshape(2, 5).T)]), None, mat)
    b = np.linspace(-1, 1, 3)
    lo, hi = np.stack([b * w, np.zeros(3), 0.020 + 0.034 * b * b], 1), np.stack([b * w, np.full(3, L * 1.12), 0.034 * b * b], 1)
    v = np.concatenate([lo, hi, lo - np.array([0, -0.004, 0.036])])
    pan = Part(v, np.concatenate([quads(np.arange(6).reshape(2, 3).T), quads(np.r_[np.arange(6, 9), np.arange(3)].reshape(2, 3).T)]), None, mat)
    if not lips:
        cov, pan = Part(cov.v[:10], cov.f[:4], None, mat), Part(pan.v[:6], pan.f[:2], None, mat)
    for q in (cov, pan):
        if face_normals(q.v, q.f)[:, 2].sum() < 0:
            q.flip()
        q.uv[:] = 0
    pan.m[:, 0] = 0.6
    pan.move(p / 2)
    disc = lathe([(c * 1.10, 0.0), (c * 1.10, 0.035), (c * 0.86, 0.022), (c * 0.45, 0.034), (0, 0.036)], 9, mat).rot('X', 90).move(0, 0.004, c * 0.34 + 0.03)
    leaf = extrude([(-w * 0.92, 0.035), (-w * 0.80, -0.055), (-w * 0.35, -0.10), (0, -0.21), (w * 0.35, -0.10), (w * 0.80, -0.055), (w * 0.92, 0.035)], 0.024, 0.005, mat).rot('X', 78).move(p / 2)
    for q in (disc, leaf):
        q.uv[:] = 0
    return cov, pan, disc, leaf


class RingRoof:
    """A roof over a regular n-gon, from the eave (apothem a_out) up to a wall or the middle (a_in). One side is drawn in
    its own frame, the outside to -y; corners lift by `lift` and swing out by `push`."""

    def __init__(self, n, a_in, a_out, eave, lift=0.85, push=0.28, slope=0.28, curve=0.06, reach=None, sag=0.05, seed=0,
                 pitch=0.44, length=0.42, overhang=2.2, mat='tile_grey', trim='tile_glaze', sun=(1, 1, 1), lips=True):
        self.n, self.a_in, self.a_out, self.eave, self.lift, self.push = n, a_in, a_out, eave, lift, push
        self.slope, self.curve, self.sag, self.seed, self.pitch, self.length = slope, curve, sag, seed, pitch, length
        self.t, self.half, self.D, self.overhang = math.tan(math.pi / n), math.pi / n, a_out - a_in, overhang
        self.reach = reach or a_out * self.t * 0.95
        self.mat, self.trim, self.sun, self.lips = mat, trim, np.asarray(sun, float), lips

    def h(self, d):
        return self.slope * d + self.curve * d * d

    @property
    def top(self):
        return self.eave + self.h(self.D)

    def at(self, x, d, out=0.0):
        x, d = np.broadcast_arrays(np.asarray(x, float), np.asarray(d, float))
        a = self.a_out - d
        e = np.maximum(a * self.t - np.abs(x), 0)
        k = np.clip(1 - e / self.reach, 0, 1) ** 2.2 * np.clip(1 - np.maximum(d, 0) / self.D, 0, 1.2) ** 1.6
        o = self.seed * 3.7
        settle = self.sag * smooth(0, 1.4, e) * (0.6 + 1.1 * noise(np.stack([x * 0.45 + o, d * 0.4, x * 0 + o], -1), self.seed))
        s = np.sign(x)
        return np.stack([x + s * self.push * k * math.sin(self.half), -a - self.push * k * math.cos(self.half), self.eave + self.h(d) + self.lift * k - settle + out], -1)

    def lim(self, x):
        """How far up the slope a line at x runs before it meets the hip or the top."""
        return np.minimum(self.D, self.a_out - np.abs(x) / self.t)

    def tiles(self, seed=0, ruin=0.04):
        g = rng(seed + 11)
        cov, pan, disc, leaf = _cover(self.pitch, self.length, mid(self.mat), self.lips)
        m = int(2 * (self.a_out * self.t - 0.12) / self.pitch)
        X, D0, D1, first = [], [], [], []
        dd = np.linspace(0, self.D, 60)
        ss = np.r_[0, np.cumsum(np.hypot(np.diff(dd), np.diff(self.h(dd))))]
        for j in range(m + 1):
            x = (j - m / 2) * self.pitch
            up = float(self.lim(np.array(x))) - 0.02
            if up < 0.22:
                continue
            S_ = np.interp(up, dd, ss)
            k = max(1, int(round(S_ / (self.length * 0.94))))
            q = np.interp(np.arange(k + 1) * S_ / k, ss, dd)
            X += [x] * k
            D0 += list(q[:-1])
            D1 += list(q[1:])
            first += [True] + [False] * (k - 1)
        X, D0, D1, first = np.array(X), np.array(D0), np.array(D1), np.array(first)
        A, B = self.at(X, D0), self.at(X, D1)
        up = B - A
        ln = np.linalg.norm(up, axis=1)
        ax = self.at(X + 0.06, (D0 + D1) / 2) - self.at(X - 0.06, (D0 + D1) / 2)
        z = np.cross(ax, up)
        n = len(X)
        rot = fbm(np.stack([X * 0.5 + seed * 5.1, D0 * 0.6, X * 0 + self.seed], -1), 3, self.seed + 21)
        j = g.normal(0, 1, (n, 4))
        bad = np.clip(rot * 2.2, 0, 1)
        ax = ax / np.linalg.norm(ax, axis=1, keepdims=True) + up / ln[:, None] * (j[:, :1] * (0.012 + 0.05 * bad[:, None]))
        o = A + np.array([0, 0, 1.0]) * (0.004 + 0.006 * j[:, 1:2]) + np.array([0, -1.0, 0]) * (np.abs(j[:, 2:3]) * (0.008 + 0.05 * bad[:, None] * (D0 > 0.1)[:, None]))
        M = frames(o, ax, z)
        M[:, :3, 1] *= (ln / (self.length * 0.94))[:, None]
        damp = np.clip(0.16 + 0.75 * rot + 0.10 * j[:, 3] + 0.12 * (D0 / self.D), 0, 1)
        tone = tones(g, n, 0.15, 0.045) * self.sun * np.where(g.random(n) < 0.03, 1.35, 1.0)[:, None]
        lost = g.random(n) < ruin * (0.3 + 3.0 * bad)
        slip = X < X.max() - 0.01
        out = [scatter(cov, M[~lost], tone[~lost], damp[~lost]), scatter(pan, M[slip], tone[slip] * 0.86, np.clip(damp[slip] * 1.5, 0, 1))]
        e = first & ~lost
        d_, l_ = disc.copy().paint(self.trim), leaf.copy().paint(self.trim)
        out += [scatter(d_, M[e], tone[e], damp[e] * 0.5), scatter(l_, M[first & slip], tone[first & slip], damp[first & slip] * 0.5)]
        return join(out)

    def under(self, seed=0, spacing=0.36, r=0.062):
        """What one sees from below: boards, two rows of rafters fanned to the corners, the eave board."""
        out = []
        g = rng(seed + 31)
        hw = self.a_out * self.t
        xs = np.linspace(-1, 1, max(9, int(hw / 0.45) * 2 + 1))
        d = np.linspace(0.06, self.D, 6)
        U, V = np.meshgrid(xs, d, indexing='ij')
        P = self.at(U * (self.a_out - V) * self.t * 0.999, V, -0.085)
        b = Part(P.reshape(-1, 3), quads(np.arange(U.size).reshape(U.shape)), None, 'timber_dark')
        if face_normals(b.v, b.f)[:, 2].sum() > 0:
            b.flip()
        uv = np.stack([U * hw, V], -1).reshape(-1, 2)
        b.uv = uv[b.f]
        b.m[:, 0] = 0.7
        out.append(b)
        x = np.arange(-hw + 0.22, hw - 0.18, spacing)
        x = x - x.mean()
        fan = np.clip(1 - (hw - np.abs(x)) / (self.overhang * 1.5), 0, 1)
        for row, (d0, d1, dz, size, mat) in enumerate(((self.overhang * 0.34, self.overhang + 0.55, -0.235, r, 'timber_dark'), (0.10, self.overhang * 0.62, -0.15, r * 0.85, 'timber_dark'))):
            xi = x - np.sign(x) * fan * (d1 - d0) * self.t * 1.0
            A, B = self.at(x * (1 - d0 / self.a_out * 0.6), d0, dz), self.at(np.clip(xi, -(self.a_out - d1) * self.t, (self.a_out - d1) * self.t), d1, dz)
            ok = (self.lim(x) > d0) & (g.random(len(x)) > 0.015)
            A, B = A[ok], B[ok] + g.normal(0, 0.006, (ok.sum(), 3))
            c = ring(size, 6) if row == 0 else np.array([(-size, -size), (size, -size), (size, size), (-size, size)])
            k = len(c)
            v = np.concatenate([np.c_[np.zeros(k), c * 0.92], np.c_[np.ones(k), c]])
            ids = np.arange(2 * k).reshape(2, k)[:, np.arange(k + 1) % k]
            q = Part(v, quads(ids.T), None, mat)
            if np.sum(face_normals(q.v, q.f)[:, 1:] * q.v[q.f].mean(1)[:, 1:]) < 0:
                q.flip()
            w = q.v[q.f]
            q.uv = np.stack([w[..., 1] + w[..., 2], w[..., 0] * 1.4], -1)
            fan_ = [[0, i + 1, i, -1] for i in range(1, k - 1)]
            cap = Part(v, fan_, None, 'timber_paint' if row else 'timber_dark')
            if face_normals(cap.v, cap.f)[:, 0].sum() > 0:
                cap.flip()
            q = join([q, cap])
            M = frames(A, B - A, np.tile([0, 0, 1.0], (len(A), 1)))
            M[:, :3, 0] *= np.linalg.norm(B - A, axis=1)[:, None]
            out.append(scatter(q, M, tones(g, len(M), 0.12, 0.02)))
        u = np.linspace(-1, 1, 15)
        for d_, dz, w_, h_, m_ in ((0.045, -0.075, 0.045, 0.10, 'timber_red'), (self.overhang * 0.36, -0.15, 0.05, 0.07, 'timber_dark')):
            P = self.at(u * (self.a_out - d_) * self.t, d_, dz)
            out.append(sweep(P, [(-w_ / 2, -h_ / 2), (w_ / 2, -h_ / 2), (w_ / 2, h_ / 2), (-w_ / 2, h_ / 2)], 1.0, up=(0, 0, 1), caps=False, mat=m_))
        return join(out)

    def crown(self, seed=0, big=0.42):
        """The ridge that seals the roof against the wall above."""
        a = self.a_in + 0.05
        x = np.linspace(-a * self.t - 0.05, a * self.t + 0.05, 7)
        P = np.stack([x, np.full(7, -a - 0.10), np.full(7, self.top - 0.05)], 1)
        body, caps = timber.ridge_of(P, big, seed)
        return join([body, many(CAP(), np.array([m for n_, m in caps if n_ == 'cap']))])

    def side(self, seed=0, ruin=0.04, crown=True):
        return join([self.tiles(seed, ruin), self.under(seed)] + ([self.crown(seed)] if crown else []))

    def hip(self, n=14, out=0.0):
        """Points up the hip at the right end of the side."""
        d = np.linspace(0, self.D, n)
        return self.at((self.a_out - d) * self.t, d, out)

    def hip_ridge(self, seed=0, h=0.36, tip=0.5, beasts=(), bell=None):
        """The ridge down a corner with its upturned end, the corner timber below, beasts and a wind bell."""
        out = []
        P = self.hip(14)
        dirc = P[0] - P[1]
        dirc /= np.linalg.norm(dirc)
        e = [P[0] + dirc * tip * k * 0.5 + np.array([0, 0, tip * 0.80 * (k * 0.5) ** 1.8]) for k in (2, 1.4, 0.7)]
        s = np.r_[0.42, 0.60, 0.80, np.ones(len(P))]
        body, caps = timber.ridge_of(np.concatenate([np.array(e), P]), h, seed, s)
        out += [body, many(CAP(), np.array([m for n_, m in caps if n_ == 'cap']))]
        q = self.hip(12)[:9].copy()
        q[:, 2] -= 0.34
        t_ = q[0] - q[1]
        t_ /= np.linalg.norm(t_)
        q = np.concatenate([[q[0] + t_ * 0.18 + np.array([0, 0, 0.03])], q])
        out.append(sweep(q, [(-0.10, -0.15), (0.10, -0.15), (0.10, 0.15), (-0.10, 0.15)], np.r_[0.75, np.ones(len(q) - 1)], up=(0, 0, 1), mat='timber_dark'))
        if bell is not None:
            out.append(bell.copy().move(*(q[0] + np.array([0, 0, -0.10]))))
        hp = self.hip(40)
        for k, (b, sc) in enumerate(beasts):
            i = 4 + k * 5
            f = hp[i - 2] - hp[i + 2]
            out.append(b.copy().scale(sc).rot('Z', math.degrees(math.atan2(f[1], f[0]))).move(*(hp[i] + np.array([0, 0, h * 0.90]))))
        return join(out)


_cap = None


def CAP():
    global _cap
    if _cap is None:
        a = np.linspace(-0.25, math.pi + 0.25, 6)
        rr = lambda x, r: np.stack([np.full(6, x), np.cos(a) * r, np.sin(a) * r], 1)
        _cap = Part(np.concatenate([rr(0, 0.125), rr(1, 0.110), rr(0.01, 0.09)]), np.concatenate([quads(np.arange(12).reshape(2, 6)), quads(np.r_[np.arange(12, 18), np.arange(6)].reshape(2, 6))]), None, 'tile_glaze')
        if face_normals(_cap.v, _cap.f[:5])[:, 2].sum() < 0:
            _cap.flip()
        _cap.m[:, 2] = 0.4
    return _cap


def loft(loops, mat, close=True):
    """Skin between closed loops with equally many points (each (k, 3)), the first at the outside."""
    k = len(loops[0])
    v = np.concatenate(loops)
    ids = np.arange(len(v)).reshape(len(loops), k)[:, np.arange(k + 1) % k]
    return Part(v, quads(ids.T), None, mat)


def ngon(n, a, z, start=None):
    """Corners of a regular n-gon with apothem a at height z, a side to the front (-y)."""
    r = a / math.cos(math.pi / n)
    q = -math.pi / 2 - math.pi / n + np.arange(n) * 2 * math.pi / n
    return np.stack([np.cos(q) * r, np.sin(q) * r, np.full(n, z)], 1)


def disc(n, a, z, mat, down=False, a_in=0.0):
    """A flat n-gon (or a ring of one)."""
    p = loft([ngon(n, a, z), ngon(n, max(a_in, 0.02), z)], mat)
    if (face_normals(p.v, p.f)[:, 2].sum() < 0) != down:
        p.flip()
    p.uv = p.v[p.f][..., :2].copy()
    return p


def block(size, seed, mat='step', bevel=0.028, rough=0.012, seg=2):
    """A laid stone for places nobody comes near: one bevel, its faces a little uneven, corners knocked. About 60 triangles."""
    r = rng(seed)
    p = box(size, bevel * r.uniform(0.7, 1.4), seg=(seg, 1, 1), inset=0, mat=mat)
    p.v += rough * fbm(p.v * 2.1 + seed * 0.37, 3, seed % 97)[:, None]
    return p


# ---------------------------------------------------------------- walls

def post(r, h, seed, mat='timber_dark', k=12, z0=0.0, cracks=True):
    """A round column with a slow swell and long drying cracks painted by shape: cheap enough for a hundred of them."""
    g = rng(seed)
    z = np.linspace(0, h, max(4, int(h / 0.55)) + 1)
    a = np.arange(k) * 2 * math.pi / k
    A, Z = np.meshgrid(a, z)
    rad = r * (1 - 0.10 * (Z / h) ** 1.7) + 0.05 * r * fbm(np.stack([np.cos(A), np.sin(A), Z * 0.4 + seed], -1), 2, seed)
    if cracks:
        c = g.integers(0, k, 2)
        rad[1:-1, c] -= 0.10 * r
    v = np.stack([rad * np.cos(A), rad * np.sin(A), Z + z0], -1).reshape(-1, 3)
    ids = np.arange(len(v)).reshape(A.shape)[:, np.arange(k + 1) % k]
    p = Part(v, quads(ids.T), None, mat)
    ang = np.r_[a, 2 * math.pi] * r
    gu, gv = np.meshgrid(ang, z, indexing='ij')
    G = np.stack([gu, gv], -1)
    p.uv = np.stack([G[:-1, :-1], G[1:, :-1], G[1:, 1:], G[:-1, 1:]], 2).reshape(-1, 4, 2)
    if face_normals(p.v, p.f)[:, 0] @ p.v[p.f].mean(1)[:, 0] < 0:
        p.flip()
    p.bare(fbm(np.c_[p.v[:, :2] * 1.6, p.v[:, 2] * 0.5 + seed], 3, seed + 1) + 0.35 * smooth(1.2, 0.0, p.v[:, 2] - z0) > 0.34)
    return p


def bars(A, B, w, t, mat='timber_dark', up=(0, 1, 0), tone=None):
    """Many thin sticks from A to B (n, 3), w wide and t thick, four sides each."""
    A, B = np.asarray(A, float), np.asarray(B, float)
    c = np.array([(-w / 2, -t / 2), (w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2)])
    v = np.concatenate([np.c_[np.zeros(4), c], np.c_[np.ones(4), c]])
    q = Part(v, quads(np.arange(8).reshape(2, 4)[:, np.arange(5) % 4].T), None, mat)
    if np.sum(face_normals(q.v, q.f)[:, 1:] * q.v[q.f].mean(1)[:, 1:]) < 0:
        q.flip()
    w_ = q.v[q.f]
    q.uv = np.stack([w_[..., 1] + w_[..., 2], w_[..., 0]], -1)
    M = frames(A, B - A, np.tile(np.asarray(up, float), (len(A), 1)))
    M[:, :3, 0] *= np.linalg.norm(B - A, axis=1)[:, None]
    return scatter(q, M, tone)


def leaf_window(w, h, seed, dado=0.0, cell=0.155, frame=0.075, back=None, pattern=0, broken=0.05, tone=None):
    """A door or window leaf in the x-z plane, foot at z = 0, middle at x = 0: stiles, rails, a board below, lattice
    above. back: a material behind the lattice (paper), or nothing, so one looks in."""
    g = rng(seed)
    t = 0.07
    out = [box((frame, t, h), 0.008, mat='timber_dark').move(s * (w - frame) / 2, 0, h / 2) for s in (-1, 1)]
    zs = [frame / 2, h - frame / 2] + ([dado, dado + 0.16] if dado else [])
    out += [box((w - 2 * frame, t, frame), 0.008, grain=0, mat='timber_dark').move(0, 0, z) for z in zs]
    z0 = (dado + 0.16 if dado else 0) + frame / 2
    if dado:
        out.append(box((w - 2 * frame, 0.03, dado - frame), 0.004, mat='timber_dark').move(0, 0.005, dado / 2 + 0.01))
        out.append(box((w - 4.4 * frame, 0.045, dado - 3.2 * frame), 0.014, mat='timber_dark').move(0, -0.004, dado / 2 + 0.01))
    x0, x1, z1 = -(w / 2 - frame), w / 2 - frame, h - frame
    nx, nz = max(2, int(round((x1 - x0) / cell))), max(2, int(round((z1 - z0) / cell)))
    X, Z = np.linspace(x0, x1, nx + 1)[1:-1], np.linspace(z0, z1, nz + 1)[1:-1]
    A = [(x, 0, z0) for x in X] + [(x0, 0.004, z) for z in Z]
    B = [(x, 0, z1) for x in X] + [(x1, 0.004, z) for z in Z]
    if pattern:
        L = z1 - z0
        for c in np.arange(-L, x1 - x0, cell * 2):
            for s in (1, -1):
                a0, a1 = max(c, 0), min(c + L, x1 - x0)
                if a1 - a0 > 0.1:
                    p, q = (x0 + a0, z0 + a0 - c), (x0 + a1, z0 + a1 - c)
                    A.append((p[0] * s, 0.008, p[1]))
                    B.append((q[0] * s, 0.008, q[1]))
    A, B = np.array(A), np.array(B)
    k = g.random(len(A)) > broken
    out.append(bars(A[k], B[k], 0.030, 0.030))
    if back:
        v = np.array([(x0, 0.02, z0), (x1, 0.02, z0), (x1, 0.02, z1), (x0, 0.02, z1)])
        p = Part(v, [[0, 1, 2, 3]], None, back)
        p.uv = np.array([[(x0, z0), (x1, z0), (x1, z1), (x0, z1)]])
        if tone is not None:
            p.dye(tone)
        out.append(p)
    return join(out)


# ---------------------------------------------------------------- finishing

OWN_UV = ('timber_red', 'timber_dark', 'cloth', 'rope', 'paper_lit', 'grass', 'fern', 'bamboo', 'old_paper', 'leaves')


def solid(m):
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    t.links.new(t.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return m


def air(objects, distance=1.1, samples=48, skip=('cloth', 'glyph', 'grass', 'fern', 'leaves', 'water')):
    """Small-scale open air for every shape, baked once where it stands first (the gate's way: a speck of a triangle on
    every vertex takes the light)."""
    s = bpy.context.scene
    bpy.context.view_layer.update()
    for m in bpy.data.materials:
        solid(m)
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.light_settings.distance = distance
    s.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'OPTIX'
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'
    s.cycles.samples = samples
    s.render.bake.target = 'VERTEX_COLORS'
    rep = {}
    for o in objects:
        if o.data.materials and o.data.materials[0].name.startswith(('grass', 'fern', 'leaves', 'water')):
            o.hide_render = True
            continue
        rep.setdefault(o.data.name, o)
    lists, at, P, N = [], 0, [], []
    for o in rep.values():
        me = o.data
        if me.materials[0].name.startswith(skip) or me.get('open'):
            continue
        n = len(me.vertices)
        co, no = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        me.vertices.foreach_get('normal', no)
        m = np.array(o.matrix_world)
        P.append(co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
        q = no.reshape(-1, 3) @ np.linalg.inv(m[:3, :3]) * np.sign(np.linalg.det(m[:3, :3]))
        N.append(q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9))
        lists.append((me, at, n))
        at += n
    P, N = np.concatenate(P), np.concatenate(N)
    side = np.cross(N, np.where(np.abs(N[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]))
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    up = np.cross(N, side)
    C = P + N * 0.007
    V = np.stack([C, C + side * 0.0008, C + up * 0.0008], 1).reshape(-1, 3)
    big = bpy.data.meshes.new('specks')
    big.vertices.add(len(V))
    big.vertices.foreach_set('co', V.astype(np.float32).reshape(-1))
    big.loops.add(len(V))
    big.loops.foreach_set('vertex_index', np.arange(len(V), dtype=np.int32))
    big.polygons.add(len(P))
    big.polygons.foreach_set('loop_start', np.arange(0, len(V), 3, dtype=np.int32))
    big.update(calc_edges=True)
    big.materials.append(solid(bpy.data.materials.new('plain')))
    big.color_attributes.active_color = big.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    ob = bpy.data.objects.new('specks', big)
    s.collection.objects.link(ob)
    for o in bpy.data.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    ao = np.empty(len(V) * 4, np.float32)
    big.color_attributes['ao'].data.foreach_get('color', ao)
    ao = np.clip(ao.reshape(-1, 3, 4)[:, :, 0].mean(1), 0, 1)
    print(f'open air: {len(ao)} points, mean {ao.mean():.2f}, dark {(ao < 0.2).mean():.2f}')
    bpy.data.objects.remove(ob)
    for me, i, n in lists:
        mk = np.empty(n * 4, np.float32)
        k = me.color_attributes['masks']
        k.data.foreach_get('color', mk)
        mk = mk.reshape(-1, 4)
        mk[:, 0] = np.clip(ao[i:i + n] ** 0.7 * (0.4 + 0.6 * mk[:, 0]) * 1.1, 0.03, 1)
        k.data.foreach_set('color', mk.reshape(-1))


def tidy(objects):
    """Drops uvs the page does not read and puts masks in steps the eye cannot tell apart: half the download."""
    for me in {o.data.name: o.data for o in objects}.values():
        own = np.array([m.name.startswith(OWN_UV) for m in me.materials])
        mi, lt = np.empty(len(me.polygons), np.int32), np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get('material_index', mi)
        me.polygons.foreach_get('loop_total', lt)
        uv = np.empty(len(me.loops) * 2, np.float32)
        layer = me.uv_layers.active.uv
        layer.foreach_get('vector', uv)
        uv = uv.reshape(-1, 2) * np.repeat(own[mi], lt)[:, None]
        layer.foreach_set('vector', (np.round(uv * 100) / 100).astype(np.float32).reshape(-1))
        k = me.color_attributes['masks']
        mk = np.empty(len(me.vertices) * 4, np.float32)
        k.data.foreach_get('color', mk)
        mk = mk.reshape(-1, 4)
        full = mk[:, 1] >= 0.999
        mk[:, 0] = np.round(mk[:, 0] * 15) / 15
        mk[:, 2] = np.round(mk[:, 2] * 15) / 15
        tn = me.color_attributes.get('tint')
        laid = np.zeros(len(mk), bool)
        if tn is not None:
            t4 = np.empty(len(mk) * 4, np.float32)
            tn.data.foreach_get('color', t4)
            t4 = t4.reshape(-1, 4)
            laid = t4[:, 3] < 0.495
            t4[:, :3] = np.round(t4[:, :3] * 28) / 28
            tn.data.foreach_set('color', t4.reshape(-1))
        mk[~laid, 3] = np.round(mk[~laid, 3] * 15) / 15
        mk[:, 1] = full
        k.data.foreach_set('color', mk.reshape(-1))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    kit._materials.clear()
    bpy.context.scene.world = bpy.data.worlds.new('w')


def page_point(m):
    """Where a Blender matrix or point stands in the page's axes."""
    p = np.asarray(m, float)
    p = p[:3, 3] if p.shape == (4, 4) else p[:3]
    return [round(float(v), 3) for v in (p[0], p[2], -p[1])]
