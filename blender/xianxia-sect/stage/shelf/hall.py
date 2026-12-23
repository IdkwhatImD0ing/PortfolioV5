"""A timber hall with one or two eaves: columns, bracket sets, tiled hip-and-gable roof, doors, walls. By the mission stop.

    sys.path[:0] = [STAGE + '/gate', STAGE + '/shelf']
    from hall import Hall
    h = Hall('lib', col='hall', O=place, bays=(3.4, 5.4, 5.8, 5.4, 3.4), depth=(3.4, 5.5, 3.4), column=5.6, eaves=2)
    h.build()            # puts everything into the collection `col`
    h.info               # heights (floor = 0) and places others need: eave_z, ridge_z, plaque (matrix), lantern hooks

Local axes: x along the front, the front looks to -y, floor at z = 0 in the middle of the plan. Metres.

bays, depth   widths of the bays, left to right and front to back. With eaves=2 the outer ring (first and last of both,
              all four alike) stands under the lower roof and the rest rises through it and carries the upper one.
column        height of the outer columns; radius follows from it unless given.
tiers, k      bracket sets: how many steps out, and their size (1 = the Mountain Gate's). tiers=0: no brackets, for sheds.
ov            how far the eave reaches past the last bracket.
walls         {'front': .., 'back': .., 'left': .., 'right': ..} each 'doors', 'window', 'wall' or 'open'.
porch         the front wall stands one row further in, so that a deep shade lies before it.
rise, curve   the roof's slope at the eave and how much it steepens; upper=(rise, curve) for the upper roof.
lift, reach   how high the corners sweep up, and over how long a stretch.
big           height of the main ridge. orn: size of the ridge dragons (0 = none), beasts: how many on each hip.
ruin          0 = kept in order, 1 = as the Mountain Gate; more tiles lost, more grass.

Tiles are laid in patches of eight or four rows where the roof is even, one by one at the corners: a hall of 35 x 18 m takes about
2,000 placed parts. Meshes are shared between all halls of one file (names tile.*, dg.*, comb.*), so the second is cheap.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'gate')]
import bpy
import kit
from carving import beast, chiwen
from kit import Part, R, S, T, box, extrude, fbm, frames, join, lathe, many, noise, put, quads, smooth, sweep, tube, face_normals
from props import bell, weed
from timber import Roof, beam, column, dougong, fist, flower_panel, ridge_of, small_pieces, spandrel, strap, tile_runs

HALF = R('Z', 180)
RUN = 0.345 * 0.93


def shared(name, make, angle=48, bare=False):
    """A mesh every hall of the file uses."""
    me = bpy.data.meshes.get(name)
    if me is None:
        me = kit.bare_mesh(make(), name, angle) if bare else kit.to_mesh(make(), name, angle)
    return me


def weather(p, seed=0):
    """The tone of a patch of tiles at p: dust and lichen lie in drifts, some stretches were laid anew."""
    q = np.asarray(p, float)
    a = fbm(q[None] * np.array([0.16, 0.16, 0.3]) + seed * 2.3, 3, 71)[0]
    b = noise(q[None] * 0.9 + seed, 72)[0]
    k = 1.35 + 1.1 * a + 0.22 * b
    w = 0.10 + 0.55 * max(0.0, a)
    return tuple(float(np.clip(k * v, 0.55, 2.0)) for v in (1 + w * 0.6, 1 + w * 0.32, 1 - w * 0.2))


# ---------------------------------------------------------------- roofs

class BigRoof(Roof):
    """Roof with large tiles, laid in patches. stop: a skirt roof that ends this far in from its eave, against a taller body."""

    def __init__(self, *a, stop=None, tile=1.18, rafter=1.25, spacing=0.36, **kw):
        kw.setdefault('pitch', 0.36 * tile)
        super().__init__(*a, **kw)
        self.tile, self.stop, self.rafter, self.spacing = tile, stop, rafter, spacing
        if stop:
            self.gable = stop

    def rows(self, side):
        out = super().rows(side)
        return [(x, min(e, self.stop)) for x, e in out] if self.stop else out

    def even(self, side, x):
        """True where a wide patch may lie: no corner sweep across it."""
        if side < 2:
            return self.edge(np.array(x)) > max(self.reach * 0.94, self.gable + 0.2)
        return self.yh - abs(x) > self.reach * 0.94

    def patches(self, seed=0, ruin=0.5):
        """[(piece, matrix)] for the whole tiled surface."""
        g = np.random.default_rng(self.seed + seed + 11)
        L = RUN * self.tile
        dd = np.linspace(0, self.yh, 240)
        ss = np.r_[0, np.cumsum(np.hypot(np.diff(dd), np.diff(self.h(dd))))]
        out = []
        for side in self.sides():
            rows = self.rows(side)
            groups, i = [], 0
            while i < len(rows):
                for w in (8, 4, 1):
                    j = i + w - 1
                    if w == 1 or j < len(rows) and self.even(side, rows[i][0]) and self.even(side, rows[j][0]) and abs(rows[i][1] - rows[j][1]) < 0.02:
                        break
                groups.append((np.mean([r[0] for r in rows[i:i + w]]), rows[i][1], w))
                i += w
            for x, up, wide in groups:
                S_ = np.interp(up, dd, ss)
                n = max(1, int(round(S_ / L)))
                k = 0
                while k < n:
                    m = min(3, n - k)
                    d0, d1 = np.interp(k * S_ / n, ss, dd), np.interp((k + m) * S_ / n, ss, dd)
                    a, b = self.top(np.array([x]), np.array([d0]), side)[0], self.top(np.array([x]), np.array([d1]), side)[0]
                    u = b - a
                    ln = np.linalg.norm(u)
                    u = u / ln
                    w = 0.06 if wide == 1 else 0.15 * wide
                    ax = (self.top(np.array([x + w]), np.array([(d0 + d1) / 2]), side) - self.top(np.array([x - w]), np.array([(d0 + d1) / 2]), side))[0]
                    ax = ax if side in (0, 2) else -ax
                    nrm = np.cross(ax, u)
                    nrm /= np.linalg.norm(nrm)
                    rot = fbm(np.array([[x * 0.30 + side * 11, d0 * 0.30, self.seed]]), 3, self.seed + 21)[0]
                    r = g.normal(0, 1, 3)
                    yaw = r[1] * (0.010 if wide == 1 else 0.004)
                    u2 = u + ax / np.linalg.norm(ax) * yaw
                    u2 /= np.linalg.norm(u2)
                    x_ = np.cross(u2, nrm)
                    o = a + nrm * 0.006 * r[2] - u * abs(r[0]) * (0.03 if rot > 0.3 and wide == 1 else 0.008)
                    M = np.eye(4)
                    M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x_ * self.pitch / 0.36, u2 * ln / (m * RUN), nrm * self.tile, o
                    q = rot + 0.12 * r[1] + 0.14 * (ruin - 0.5)
                    kind = 'eave' if k == 0 else 'run'
                    if m < 3:
                        nm = f'{kind}{m}'
                    elif wide == 1:
                        nm = kind + '3' + ('d' if q > 0.44 else 'c' if q > 0.22 else 'ab'[int(g.integers(2))])
                    else:
                        nm = kind + 'W' + ('d' if q > 0.42 else 'c' if q > 0.20 else 'ab'[int(g.integers(2))])
                    if wide > 1 and m < 3:
                        for j in ((-1, 1) if wide == 8 else (0,)):
                            Q = M.copy()
                            Q[:3, 3] = o + M[:3, 0] * j * 0.72
                            out.append((f'{kind}W{m}', Q))
                    elif wide == 8 and nm[-1] in 'ab':
                        out.append((kind + 'V' + nm[-1], M))
                    elif wide == 8:
                        for j in (-1, 1):
                            Q = M.copy()
                            Q[:3, 3] = o + M[:3, 0] * j * 0.72
                            out.append((nm if j * r[2] > 0 else kind + 'Wa', Q))
                    else:
                        out.append((nm, M))
                    k += m
        return out

    def below(self):
        """Boards, eave boards and rafters, as Roof.under(), the rafters in combs of six where they lie side by side."""
        out, put_ = [], []
        L0, L1, ov = self.xl, self.xh, self.overhang
        rk = self.rafter
        sp = self.spacing
        lim_ = self.stop or 99
        for side in self.sides():
            half = self.yh if side >= 2 else None
            lo, hi = (L0, L1) if side < 2 else (-self.yh, self.yh)
            n = max(6, int((hi - lo) / 0.8))
            xs = np.linspace(lo + 0.02, hi - 0.02, n + 1)
            if side < 2:
                e = self.edge(xs)
                lim = np.minimum(np.minimum(self.yh - 0.05, lim_), np.where(e >= self.gable, 99, np.maximum(e, 0.02)))
            else:
                lim = np.maximum(np.minimum(self.yh - np.abs(xs), self.gable), 0.02)
            t = np.linspace(0, 1, 7)
            X = np.repeat(xs[:, None], 7, 1)
            D = 0.05 + (np.maximum(lim, 0.06)[:, None] - 0.05) * t[None]
            p = self.top(X, D, side)
            p[..., 2] -= 0.075 * self.tile
            ids = np.arange(p[..., 0].size).reshape(X.shape)
            b = Part(p.reshape(-1, 3), quads(ids), None, 'timber_dark')
            if face_normals(b.v, b.f)[:, 2].sum() > 0:
                b.flip()
            uv = np.stack([X, D], -1).reshape(-1, 2)
            b.uv = np.stack([uv[np.maximum(b.f[:, i], 0)] for i in range(4)], 1)
            b.m[:, 0] = 0.75
            out.append(b)
            a, z = (L0 + 0.12, L1 - 0.2) if side < 2 else (-self.yh + 0.2, self.yh - 0.2)
            xs = np.arange(a, z, sp)
            xs = xs + (z - xs[-1]) / 2
            g = np.random.default_rng(self.seed + side + 40)
            fan_at = ov * 1.9
            for row in (0, 1):
                d0, d1 = ((0.42, ov + 0.35) if row == 0 else (0.07, ov * 0.72))
                edge = self.edge(xs) if side < 2 else self.yh - np.abs(xs)
                fan = np.clip(1 - edge / fan_at, 0, 1)
                drop_ = (0.20 if row == 0 else 0.125) * rk * 0.96
                sgn = np.where(xs > self.mid, 1, -1) if side < 2 else np.sign(xs)

                def ends(x, f, s):
                    A = self.top(x, d0, side)
                    xi = x - s * f * (d1 - d0) * 0.9
                    if side < 2:
                        B = self.at(xi, np.full(len(xi), (1 if side else -1) * (self.yh - d1)), np.minimum(d1, np.maximum(self.edge(xi), 0.05)))
                    else:
                        B = self.at(np.full(len(xi), (1 if side == 2 else -1) * (self.xh - d1)), xi, np.minimum(d1, self.yh - np.abs(xi)))
                    A[:, 2] -= drop_
                    B[:, 2] -= drop_
                    return A, B
                k = 0
                name = 'round' if row == 0 else 'square'
                while k < len(xs):
                    if k + 5 < len(xs) and fan[k:k + 6].max() == 0 and self.even(side, xs[k]) and self.even(side, xs[k + 5]):
                        x = np.array([xs[k:k + 6].mean()])
                        A, B = ends(x, np.zeros(1), np.ones(1))
                        nm, k = 'comb.' + name, k + 6
                    elif k + 2 < len(xs) and fan[k:k + 3].max() == 0 and np.ptp(self.edge(xs[k:k + 3]) if side < 2 else xs[k:k + 3]) > 0:
                        x = np.array([xs[k:k + 3].mean()])
                        A, B = ends(x, np.zeros(1), np.ones(1))
                        e_ = self.top(np.array([xs[k], xs[k + 2]]), d0, side)
                        nm, k = 'trio.' + name, k + 3
                    else:
                        A, B = ends(xs[k:k + 1], fan[k:k + 1], sgn[k:k + 1])
                        A = A + g.normal(0, 0.008, A.shape)
                        nm, k = 'rafter.' + name, k + 1
                        if g.random() < 0.015:
                            continue
                    d = B - A
                    up_ = np.array([[0, 0, 1.0]])
                    if nm.startswith('trio'):  # leans with the rising eave
                        v = np.cross(d, e_[1:] - e_[:1])
                        up_ = v * np.sign(v[:, 2:])
                    M = frames(A, d, up_)[0]
                    M[:3, 0] *= np.linalg.norm(d)
                    if nm.startswith(('comb', 'trio')):
                        M[:3, 1] *= sp / 0.36
                    else:
                        M[:3, 1] *= rk
                    M[:3, 2] *= rk
                    put_.append((nm, M))
            x2 = np.linspace(xs[0] - 0.12, xs[-1] + 0.12, max(8, int((z - a) / 0.8)))
            for d_, dz, w_, h_ in ((0.05, -0.065, 0.05, 0.10), (0.40, -0.12, 0.06, 0.07)):
                P = self.top(x2, d_, side)
                P[:, 2] += dz * rk
                out.append(sweep(P, [(-w_ / 2, -h_ / 2), (w_ / 2, -h_ / 2), (w_ / 2, h_ / 2), (-w_ / 2, h_ / 2)], 1.0, up=(0, 0, 1), mat='timber_red'))
        return join(out), put_

    def crests(self, big, small, tip):
        """The ridges. A skirt has its four hips and a low ridge where it meets the body."""
        if not self.stop:
            return self.ridges(big, small, tip)
        out, put_ = [], []
        for sx in (-1, 1):
            for sy in (-1, 1):
                h = self.hip(sx, sy)
                d = h[0] - h[1]
                d /= np.linalg.norm(d)
                e = [h[0] + d * tip * k * 0.5 + np.array([0, 0, tip * 0.75 * (k * 0.5) ** 1.8]) for k in (2, 1.4, 0.7)]
                p, m = ridge_of(np.concatenate([np.array(e), h]), small, self.seed + 3, np.r_[0.45, 0.62, 0.80, np.full(len(h), 1.0)])
                out.append(p)
                put_ += m
        q = self.stop - 0.10
        X, Y = self.xh - q, self.yh - q
        for a, b in (((-X, -Y), (X, -Y)), ((X, Y), (-X, Y)), ((X, -Y), (X, Y)), ((-X, Y), (-X, -Y))):
            n = max(4, int(math.dist(a, b) / 1.2))
            t = np.linspace(0, 1, n)[:, None]
            P = np.c_[np.array(a) * (1 - t) + np.array(b) * t, np.full(n, self.eave + self.h(q) + 0.02)]
            p, m = ridge_of(P, small * 1.05, self.seed + 7)
            out.append(p)
            put_ += m
        return join(out), put_


def gather(places):
    """Cap tiles that follow one another in a line go down four at a time."""
    out, i = [], 0
    while i < len(places):
        n, m = places[i]
        run = [m]
        if n == 'cap':
            u = m[:3, 0]
            while len(run) < 4 and i + len(run) < len(places) and places[i + len(run)][0] == 'cap':
                q = places[i + len(run)][1]
                if np.linalg.norm(m[:3, 3] + u * len(run) / 1.06 - q[:3, 3]) > 0.045 or abs(np.linalg.norm(q[:3, 2]) - np.linalg.norm(m[:3, 2])) > 0.02:
                    break
                run.append(q)
        if len(run) == 4:
            out.append(('cap4', m))
            i += 4
        else:
            out.append(places[i])
            i += 1
    return out


def _pieces():
    """Every tile and rafter piece by name."""
    if bpy.data.meshes.get('tile.run1'):
        return {m.name[5:]: m for m in bpy.data.meshes if m.name.startswith('tile.')}
    P = {**tile_runs(), **small_pieces()}
    for kind in ('run', 'eave'):
        for nm, mix in (('a', 'abba'), ('b', 'baab'), ('c', 'cacb'), ('d', 'cdca')):
            P[f'{kind}W{nm}'] = join([P[f'{kind}3{q}'].copy().move((i - 1.5) * 0.36, 0, 0) for i, q in enumerate(mix)])
        for m in (1, 2):
            P[f'{kind}W{m}'] = join([P[f'{kind}{m}'].copy().move((i - 1.5) * 0.36, 0, 0) for i in range(4)])
        for nm in 'ab':
            P[f'{kind}V{nm}'] = join([P[f'{kind}W{q}'].copy().move(o, 0, 0) for q, o in zip(nm + ('b' if nm == 'a' else 'c'), (-0.72, 0.72))])
    P['cap4'] = join([P['cap'].copy().move(i / 1.06, 0, 0) for i in range(4)])
    for nm in ('round', 'square'):
        one = P[f'rafter.{nm}'].copy().scale(1, 1.25, 1)
        P[f'comb.{nm}'] = join([one.copy().move(0, (i - 2.5) * 0.36, 0) for i in range(6)])
        P[f'trio.{nm}'] = join([one.copy().move(0, (i - 1) * 0.36, 0) for i in range(3)])
    return {n: kit.bare_mesh(p, 'tile.' + n, 60) for n, p in P.items()}


# ---------------------------------------------------------------- what fills a bay

def door_bay(w, h, seed=0, leaves=4, glow=0.75):
    """Folding lattice doors between two columns, foot at z = 0, faces -y. glow: how much of the lamplight behind the paper
    is missing (1 = dark inside)."""
    g = np.random.default_rng(seed)
    out = [box((w, 0.24, 0.30), 0.02, seg=(3, 1, 1), grain=0, mat='timber_red').move(0, 0, 0.15),
           box((w, 0.20, 0.22), 0.02, seg=(3, 1, 1), grain=0, mat='timber_red').move(0, 0, h - 0.11)]
    top = 0.0
    if h > 3.6:  # a fixed light over the doors
        top = min(1.1, h - 3.1)
        out.append(box((w, 0.18, 0.18), 0.02, seg=(3, 1, 1), grain=0, mat='timber_red').move(0, 0, h - 0.22 - top))
    for s in (-1, 1):
        out.append(box((0.20, 0.22, h), 0.02, seg=(1, 1, 3), mat='timber_red').move(s * (w / 2 - 0.10), 0, h / 2))
    iw = w - 0.40
    lw = iw / leaves
    z0, z1 = 0.30, h - 0.22 - (top + 0.18 if top else 0)
    zp = z0 + (z1 - z0) * 0.36

    def grille(x0, x1, za, zb, step, y):
        n, m = max(2, int((x1 - x0) / step)), max(2, int((zb - za) / (step * 1.35)))
        bars = [box((0.028, 0.03, zb - za), 0.0, mat='timber_dark').move(x0 + (x1 - x0) * (i + 1) / (n + 1), y, (za + zb) / 2) for i in range(n)]
        bars += [box((x1 - x0, 0.03, 0.028), 0.0, grain=0, mat='timber_dark').move((x0 + x1) / 2, y - 0.004, za + (zb - za) * (j + 1) / (m + 1)) for j in range(m)]
        for b in bars:
            b.f, b.uv, b.mat = b.f[:6], b.uv[:6], b.mat[:6]
        return bars
    for i in range(leaves):
        x = -iw / 2 + (i + 0.5) * lw
        yaw = 0.0
        q = []
        for s in (-1, 1):
            q.append(box((0.095, 0.075, z1 - z0 - 0.03), 0.012, seg=(1, 1, 2), mat='timber_red').move(s * (lw / 2 - 0.055), 0, (z0 + z1) / 2))
        for z, hh in ((z0 + 0.09, 0.13), (zp, 0.12), (zp - 0.24, 0.08), (z1 - 0.07, 0.10)):
            q.append(box((lw - 0.1, 0.07, hh), 0.012, grain=0, mat='timber_red').move(0, 0, z))
        q.append(box((lw - 0.18, 0.035, zp - z0 - 0.2), 0.008, seg=(1, 1, 2), mat='timber_red').move(0, 0.01, (z0 + zp) / 2))
        r = kit.Relief(max(0.4, lw - 0.34), max(0.4, zp - z0 - 0.62), 0.02)
        r.cloud(0, 0, min(r.w, r.h) * 0.42, g, 0.03)
        q.append(r.part(220, 'timber_red').rot('X', 90).move(0, -0.012, (z0 + zp) / 2 - 0.08))
        q += grille(-lw / 2 + 0.10, lw / 2 - 0.10, zp + 0.06, z1 - 0.12, 0.155, -0.012)
        q = join(q)
        if g.random() < 0.3:
            yaw = g.normal(0, 1.2)
        out.append(q.rot('Z', yaw).move(x, 0, 0))
    if top:
        for i in range(leaves):
            x = -iw / 2 + (i + 0.5) * lw
            out += grille(x - lw / 2 + 0.04, x + lw / 2 - 0.04, z1 + 0.18, h - 0.22, 0.17, 0.0)
            out.append(box((0.08, 0.12, top), 0.01, mat='timber_red').move(x + lw / 2, 0, h - 0.22 - top / 2))
    paper = Part([(-iw / 2, 0.035, zp), (iw / 2, 0.035, zp), (iw / 2, 0.035, h - 0.2), (-iw / 2, 0.035, h - 0.2)], [[0, 1, 2, 3]], None, 'paper_lit')
    paper.m[:, 2] = glow
    paper.dye((0.8, 0.66, 0.5))
    p = join(out)
    p.bare(fbm(p.v * np.array([1.1, 1, 0.6]) + seed * 3, 3, seed) + 0.5 * smooth(1.0, 0.1, p.v[:, 2]) > 0.34)
    return join([p, paper])


def wall_bay(w, h, seed=0, dado=1.1, window=False):
    """A plastered wall on a stone foot between two columns, faces -y."""
    out = []
    nx, nz = max(3, int(w / 0.9)), max(3, int(h / 0.9))
    X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(0, h, nz + 1), indexing='ij')
    Y = -0.02 * fbm(np.stack([X * 0.6 + seed, Z * 0.6, X * 0], -1), 3, seed)
    p = Part(np.stack([X, Y, Z], -1).reshape(-1, 3), quads(np.arange(X.size).reshape(X.shape)), None, 'plaster_red')
    p.uv = p.v[p.f][..., [0, 2]]
    p.grow(0.25 * smooth(2.2, dado, p.v[:, 2]) + 0.2 * fbm(p.v * 0.7, 3, seed + 1))
    p.bare(fbm(p.v * 0.55 + seed, 4, seed + 2) + 0.35 * smooth(2.4, dado, p.v[:, 2]) > 0.42)
    out.append(p)
    c = kit.stone((w, 0.42, dado), seed, 0.7, 0.02, 0.06, mat='ashlar').move(0, 0.02, dado / 2)
    out.append(c.grow(0.3 + 0.3 * fbm(c.v, 3, seed)))
    return join(out)


def foot(r, seed=0):
    """A drum of stone under a column, top at z = 0."""
    p = join([lathe([(r * 1.34, -0.30), (r * 1.52, -0.22), (r * 1.56, -0.12), (r * 1.40, -0.03), (r * 1.18, 0.0), (r * 0.8, 0.02)], 28, 'carved'),
              kit.stone((r * 3.5, r * 3.5, 0.22), seed, 0.5, 0.015, 0.06, mat='carved').move(0, 0, -0.32)])
    return p.grow(0.2 + 0.4 * fbm(p.v * 1.4 + seed, 3, seed))


# ---------------------------------------------------------------- the hall

class Hall:
    def __init__(s, name, col, O=np.eye(4), bays=(3.4, 5.8, 5.8, 6.2, 5.8, 5.8, 3.4), depth=(3.4, 5.6, 5.6, 3.4), column=5.8, radius=None, eaves=2,
                 tiers=3, k=1.2, ov=1.9, walls=None, porch=True, rise=0.27, curve=0.022, upper=(0.27, 0.036), band=1.0, gable=None, lift=1.35, reach=5.6,
                 big=1.12, small=0.52, orn=1.7, beasts=5, tile=1.18, seed=1, ruin=0.5, glow=0.72, sag=0.10, bells=True, panels=True, grass=70,
                 rafter=1.25, spacing=0.36):
        s.__dict__.update(locals())
        del s.__dict__['s']
        s.w = dict(front='doors', back='wall', left='wall', right='wall')
        s.w.update(walls or {})
        s.xs = np.r_[0, np.cumsum(bays)] - sum(bays) / 2
        s.ys = np.r_[0, np.cumsum(depth)] - sum(depth) / 2
        s.r = radius or column * 0.056
        s.g = np.random.default_rng(seed * 7 + 3)
        s.pieces = _pieces()
        s.info = {'hooks': []}

    # small helpers
    def put(s, me, name, m, **kw):
        return put(me, f'{s.name}.{name}' if not isinstance(me, bpy.types.Mesh) else name, s.col, s.O @ m, **kw)

    def lay(s, items, m0=np.eye(4)):
        for n, m in items:
            put(s.pieces[n], 'tile', s.col, s.O @ m0 @ m, tint=weather(m[:3, 3], s.seed) if n[:3] in ('run', 'eav') else None)

    def columns(s, xs, ys, h, r, z=0.0, feet=True):
        for i, (x, y) in enumerate([(x, y) for x in xs for y in ys if x in (xs[0], xs[-1]) or y in (ys[0], ys[-1])]):
            q = i % 3
            me = shared(f'{s.name}.col{q}.{h:.2f}', lambda: column(r, h, s.seed * 3 + q * 5 + 1, cracks=3 + q % 2, bare_to=min(3.0, h * 0.5)))
            s.put(me, 'column', T(x, y, z) @ R('Z', 90 * (i % 4) + 20) @ R('X', s.g.normal(0, 0.12)))
            if feet:
                s.put(shared(f'{s.name}.foot{q % 2}', lambda: foot(r, s.seed + q)), 'foot', T(x, y, z + 0.02) @ R('Z', 90 * (i % 4)))
            if h > 3.6:
                s.put(shared(f'{s.name}.strap', lambda: strap(r * 0.98, 0.13, s.seed)), 'strap', T(x, y, z + h * 0.42) @ R('Z', 77 * i))

    def ring(s, xs, ys, z, tiers, k, panels=True):
        """Beams, plate and bracket sets round a rectangle of columns whose heads are at z. Returns the top of the sets and
        how far out they reach."""
        hb, tb = 0.62 * k ** 0.6, 0.36
        X, Y = xs[-1], ys[-1]
        sides = [(xs, -Y, 0), (ys, X, 90), (xs, Y, 180), (ys, -X, 270)]
        zp = z + 0.20
        lines = []
        for si, (a, off, deg) in enumerate(sides):
            m = R('Z', deg)
            a = np.sort(a if deg in (0, 90) else -np.asarray(a))
            d = Y if deg in (0, 180) else X
            for i in range(len(a) - 1):
                L = a[i + 1] - a[i]
                me = shared(f'{s.name}.beam{L:.2f}.{hb:.2f}', lambda: beam(L, hb, tb, s.seed + int(L * 10), over=0.05, bow=0.01))
                s.put(me, 'beam', m @ T((a[i] + a[i + 1]) / 2, -d, z - hb / 2))
                if panels and L > 2.0:
                    pw = round(L - 1.1, 1)
                    me = shared(f'{s.name}.panel{pw:.1f}', lambda: flower_panel(pw, hb * 0.80, s.seed * 5 + int(pw * 10), 1100, 0.04))
                    s.put(me, 'panel', m @ T((a[i] + a[i + 1]) / 2, -d - tb / 2 + 0.012, z - hb / 2))
                if L > 2.6 and panels:
                    me = shared(f'{s.name}.spandrel', lambda: spandrel(min(1.2, L * 0.24), 0.62 * k, s.seed + 4, 0.12))
                    for e in (-1, 1):
                        s.put(me, 'spandrel', m @ T((a[i] if e > 0 else a[i + 1]) + e * s.r * 0.9, -d, z - hb) @ (np.eye(4) if e > 0 else HALF))
            lines.append(box((a[-1] - a[0] + 0.9, tb * 1.5, 0.20), 0.03, seg=(max(4, int(d)), 1, 1), grain=0, mat='timber_red').move(0, -d, zp - 0.10).rot('Z', deg))
            for e in (-1, 1):
                me = shared(f'{s.name}.fist{hb:.2f}', lambda: fist(hb * 0.9, 0.26, 2))
                s.put(me, 'fist', m @ T(e * (a[-1] + s.r * 0.7), -d, z - hb * 0.95) @ (np.eye(4) if e > 0 else HALF))
        if not tiers:
            s.put(join(lines), 'plate', np.eye(4))
            return zp, 0.0
        key = f'dg.{tiers}.{k:.2f}'
        _, top = _set(tiers)
        me = shared(key, lambda: _set(tiers)[0].copy().scale(k))
        mc = shared(key + 'c', lambda: _set(tiers, 1)[0].copy().scale(k))
        zt = zp + top * k
        out = 0.42 * tiers * k
        for a, off, deg in sides:
            m = R('Z', deg)
            a = np.sort(a if deg in (0, 90) else -np.asarray(a))
            d = Y if deg in (0, 180) else X
            at = []
            for i in range(len(a) - 1):
                n = max(1, int(round((a[i + 1] - a[i]) / (1.62 * k))))
                at += [a[i] + (a[i + 1] - a[i]) * j / n for j in range(1 if i == 0 else 0, n)]
            for x in at:
                s.put(me, 'dougong', m @ T(x, -d, zp) @ R('Z', s.g.normal(0, 0.5)) @ R('X', s.g.normal(0, 0.3)))
            s.put(mc, 'dougong', m @ T(a[-1], -d, zp))
            # Boards between the sets, the timbers over them and the round purlins.
            L = a[-1] - a[0]
            lines.append(box((L, 0.05, zt - zp), 0.004, seg=(max(4, int(L)), 1, 1), grain=0, mat='plaster_red').move(0, -d + 0.02, (zt + zp) / 2).rot('Z', deg))
            lines.append(box((L + 0.2, 0.18 * k, 0.60), 0.02, seg=(max(4, int(L / 2)), 1, 1), grain=0, mat='timber_red').move(0, -d + 0.02, zt + 0.28).rot('Z', deg))
            for j in range(1, tiers):
                lines.append(box((L + 2 * 0.42 * k * j, 0.13, 0.17), 0.02, seg=(max(4, int(L / 2)), 1, 1), grain=0, mat='timber_paint').move(0, -d - 0.42 * k * j, zt - (tiers - j - 1) * 0.252 * k + 0.06).rot('Z', deg))
            x = np.linspace(-L / 2 - out - 0.1, L / 2 + out + 0.1, max(6, int(L / 1.5)))
            lines.append(tube(np.c_[x, np.full(len(x), -d - out), zt + 0.12 + 0.015 * noise(np.c_[x * 0.5, x * 0 + deg, x * 0], 5)], 0.145, 9, mat='timber_red').rot('Z', deg))
        s.put(join(lines), f'purlins{z:.0f}', np.eye(4))
        return zt, out

    def roof(s, X, Y, zt, out, rise, curve, stop=None, gable=2.8, big=1.1, name='roof', tail=0):
        ov = s.ov
        yh, xh = Y + out + ov, X + out + ov
        eave = zt + 0.52 - (rise * ov + curve * ov * ov)
        lift = s.lift * (0.85 if stop else 1.0)
        rf = BigRoof(xh, yh, eave, stop=stop, tile=s.tile, rafter=s.rafter, spacing=s.spacing, lift=lift, push=0.42, gable=gable, reach=min(s.reach, xh * 0.8, yh * 0.92), seed=s.seed + tail,
                     sag=s.sag, slope=rise, curve=curve, overhang=ov)
        under, a = rf.below()
        crest, b = rf.crests(big, s.small, 0.62)
        s.put(under, name + '.under', np.eye(4))
        s.put(crest, name + '.ridges', np.eye(4))
        if not stop:
            s.put(rf.gables(), name + '.gables', np.eye(4))
        s.lay(rf.patches(ruin=s.ruin) + a + gather(b))
        # Hip rafters with bells, beasts on the hips.
        zoo = [shared(f'beast{q}', lambda: kit.sculpted(n, beast(q, 1.0), 1100, 90)) for q, n in enumerate(('beast_dragon', 'beast_horse', 'beast_lion'))] if s.beasts else []
        for e in (-1, 1):
            for f in (-1, 1):
                h = rf.hip(e, f, 12)
                n = max(3, int(np.searchsorted(-(-np.linspace(0, rf.gable, 12)), ov + out)))
                q = h[:n].copy()
                q[:, 2] -= 0.34
                t_ = q[0] - q[1]
                q = np.concatenate([[q[0] + t_ / np.linalg.norm(t_) * 0.14], q])
                s.put(sweep(q, [(-0.12, -0.19), (0.12, -0.19), (0.12, 0.15), (-0.12, 0.15)], 1.0, up=(0, 0, 1), mat='timber_red'), name + '.hip', np.eye(4))
                if s.bells:
                    s.put(shared('hall.bell', bell), 'bell', T(*(q[0] + np.array([0, 0, -0.17]))) @ R('X', s.g.normal(0, 4)) @ R('Z', s.g.uniform(0, 90)) @ S(1.3))
                hp = rf.hip(e, f, 60)
                for j in range(s.beasts):
                    i = int(3 + j * 60 * 0.62 / max(1, s.gable_(rf)))
                    if i > 55 or (s.ruin > 0.3 and s.g.random() < 0.10):
                        continue
                    d = hp[max(0, i - 2)] - hp[i + 2]
                    s.put(zoo[(j + (f > 0)) % 3], 'beast', T(*(hp[i] + np.array([0, 0, s.small * 0.86]))) @ R('Z', math.degrees(math.atan2(d[1], d[0]))) @ R('Y', s.g.normal(-8, 3)) @ S(0.74 * s.small / 0.5))
        if not stop and s.orn:
            me = shared('chiwen', lambda: kit.sculpted('chiwen', chiwen(1.75, 1), 5200, trim=0.20))
            a_, b_ = rf.ends()
            zr = rf.at(np.array([0.0]), np.array([-1e-6]), np.array([rf.yh]))[0, 2]
            for e in (-1, 1):
                s.put(me, 'chiwen', T((b_ if e > 0 else a_) + 0.1 * e, 0, zr + 0.05) @ (HALF if e > 0 else np.eye(4)) @ R('Y', s.g.normal(0, 1)) @ S(s.orn))
        if s.grass:
            tufts = [shared(f'tuft{q}', lambda: weed(q + 40, 0.36 + 0.10 * q, 'grass')) for q in range(3)]
            for j in range(int(s.grass * (0.5 if stop else 1) * (0.4 + s.ruin))):
                x = s.g.uniform(rf.xl + 0.5, rf.xh - 0.5)
                lim = min(float(rf.edge(np.array(x))), rf.stop or rf.yh)
                lim = rf.yh if not stop and lim > rf.gable else lim
                d = np.clip(lim * (1 - abs(s.g.normal(0, 0.10))) - 0.25 if s.g.random() < 0.5 else s.g.uniform(0.2, max(0.3, lim)), 0.12, max(0.13, lim))
                q = rf.top(np.array([x]), np.array([d]), int(s.g.integers(2)))[0]
                s.put(tufts[int(s.g.integers(3))], 'tuft', T(q[0], q[1], q[2] + 0.02) @ R('Z', s.g.uniform(0, 360)) @ S(s.g.uniform(0.5, 1.2)))
        return rf

    @staticmethod
    def gable_(rf):
        return max(1.0, rf.gable * 1.7)

    def fill(s, xs, ys, h):
        """Walls and doors between the outer columns; the front may stand one row in."""
        X, Y = xs[-1], ys[-1]
        hb = 0.62 * s.k ** 0.6
        hh = h - hb + 0.02
        rows = {'front': (xs, 0, ys[1] if s.porch and s.w['front'] != 'open' else ys[0]), 'right': (ys, 90, -X), 'back': (-xs[::-1], 180, -Y), 'left': (-ys[::-1], 270, -X)}
        for side, (a, deg, off) in rows.items():
            kind = s.w[side]
            if kind == 'open':
                continue
            m = R('Z', deg)
            lo, hi = 0, len(a) - 1
            for i in range(lo, hi):
                L = a[i + 1] - a[i]
                x = (a[i] + a[i + 1]) / 2
                w = round(L - 2 * s.r + 0.06, 2)
                deep = side == 'front' and s.porch
                kd = kind
                if side == 'front' and kind == 'doors' and i in (0, hi - 1):
                    kd = 'wall'
                H_ = hh if not deep else hh + 0.55
                if side in ('left', 'right') and s.porch and s.w['front'] != 'open' and ((side == 'right' and i == 0) or (side == 'left' and i == hi - 1)):
                    continue  # the porch is open at its ends
                if kd == 'doors':
                    q = i % 2
                    me = shared(f'{s.name}.doors{w}.{q}', lambda: door_bay(w, H_, s.seed + q, glow=s.glow + 0.10 * q))
                else:
                    me = shared(f'{s.name}.wall{w}.{H_:.1f}', lambda: wall_bay(w, H_, s.seed + int(w)))
                s.put(me, kd, m @ T(x, off, 0))
            if side == 'front' and s.porch:  # columns and a beam in the wall behind the porch
                for i in range(1, len(a) - 1):
                    me = shared(f'{s.name}.col1.{s.column:.2f}', lambda: column(s.r, s.column, s.seed * 3 + 6, cracks=4, bare_to=3.0))
                    s.put(me, 'column', T(a[i], off, 0) @ R('Z', 47 * i))
                    s.put(shared(f'{s.name}.foot0', lambda: foot(s.r, s.seed)), 'foot', T(a[i], off, 0.02))
                s.put(box((2 * X, 0.3, 1.6), 0.02, seg=(12, 1, 1), grain=0, mat='timber_red').move(0, off + 0.05, hh + 0.55 + 0.75), 'porch.beam', np.eye(4))

    def build(s):
        xs, ys, h = s.xs, s.ys, s.column
        s.columns(xs, ys, h, s.r)
        zt, out = s.ring(xs, ys, h, s.tiers, s.k, s.panels)
        s.fill(xs, ys, h)
        if s.eaves == 1:
            Y = ys[-1] + out + s.ov
            rf = s.roof(xs[-1], ys[-1], zt, out, *s.upper, gable=s.gable or min(Y * 0.45, 4.4), big=s.big, name='roof')
            s.info.update(eave_z=rf.eave, plaque=T(0, ys[0] - 0.9, h - 0.2) @ R('X', 8))
        else:
            stop = s.bays[0] + out + s.ov - 0.05
            lo = s.roof(xs[-1], ys[-1], zt, out, s.rise, s.curve, stop=stop, name='lower')
            z1 = lo.eave + lo.h(stop) + 0.30
            xu, yu = xs[1:-1], ys[1:-1]
            H = z1 + s.band
            # The body between the two roofs.
            ru = s.r * 0.95
            lines = []
            for deg, L, d in ((0, xu[-1], yu[-1]), (90, yu[-1], xu[-1]), (180, xu[-1], yu[-1]), (270, yu[-1], xu[-1])):
                w = box((2 * L, 0.12, H - z1 + 1.2), 0.004, seg=(max(4, int(L)), 1, 1), grain=0, mat='plaster_red').move(0, -d + 0.05, (H + z1) / 2 - 0.6)
                lines.append(w.rot('Z', deg))
                lines.append(box((2 * L, 0.30, 0.16), 0.02, seg=(max(4, int(L)), 1, 1), grain=0, mat='timber_red').move(0, -d, z1 + 0.18).rot('Z', deg))
            s.put(join(lines), 'band', np.eye(4))
            hc = H - z1 + 0.9
            for x in xu:
                for y in yu:
                    if x in (xu[0], xu[-1]) or y in (yu[0], yu[-1]):
                        me = shared(f'{s.name}.col.up{hc:.2f}', lambda: lathe([(ru, 0), (ru, hc * 0.5), (ru, hc)], 20, 'timber_red'))
                        s.put(me, 'upcolumn', T(x, y, z1 - 0.9))
            zt2, out2 = s.ring(xu, yu, H, s.tiers, s.k, s.panels)
            Y = yu[-1] + out2 + s.ov
            rf = s.roof(xu[-1], yu[-1], zt2, out2, *s.upper, gable=s.gable or min(Y * 0.46, 4.4), big=s.big, name='upper', tail=5)
            s.info.update(eave_z=lo.eave, band=(z1, H), upper_eave=rf.eave, plaque=T(0, yu[0] - 0.55 - out2 * 0.35, H - 0.05) @ R('X', 12))
            s.lower = lo
        s.rf = rf
        s.info.update(ridge_z=float(rf.eave + rf.h(rf.yh) + s.big * 0.8), eave=(rf.xh, rf.yh))
        yb = ys[0]
        s.info['hooks'] = [T((xs[i] + xs[i + 1]) / 2, yb - 0.35, h - 0.62 * s.k ** 0.6) for i in range(len(xs) - 1)]
        return s


def _set(tiers, corner=0):
    k = (tiers, corner)
    if k not in _SETS:
        _SETS[k] = dougong(tiers, 0.42, 1 + corner * 2, both=False, pitch=0.252, corner=corner)
    return _SETS[k]


_SETS = {}


def platform(X, Y, h, seed=0, mat='carved', steps_at=None):
    """A stone base with mouldings (xu mi zuo) round a half plan of X by Y, top at z = 0. A Part."""
    pr = [(0.00, 0.0), (0.0, -0.10), (0.03, -0.13), (0.03, -0.26), (-0.10, -0.32), (-0.16, -0.36), (-0.16, -h + 0.42), (-0.10, -h + 0.38), (0.02, -h + 0.32), (0.05, -h + 0.20), (0.12, -h + 0.18), (0.12, -h - 0.2)]
    out = []
    g = np.random.default_rng(seed)
    for deg, a, d in ((0, X, Y), (90, Y, X), (180, X, Y), (270, Y, X)):
        n = max(4, int(2 * a / 0.9))
        t = np.linspace(-1, 1, n + 1)
        V = np.stack([np.stack([t * (a + o), np.full(n + 1, -(d + o)), np.full(n + 1, z)], 1) for o, z in pr])
        V[..., 1] += 0.014 * fbm(np.stack([V[..., 0] * 0.8, V[..., 2] * 2, V[..., 0] * 0 + deg + seed], -1), 3, seed)
        ids = np.arange(V.shape[0] * V.shape[1]).reshape(V.shape[:2])
        p = Part(V.reshape(-1, 3), quads(ids)[:, ::-1], None, mat)
        if (face_normals(p.v, p.f)[:, 1]).sum() > 0:
            p.flip()
        p.uv = p.v[p.f][..., [0, 2]]
        p.m[:, 0] = np.repeat([1, 1, 0.8, 0.9, 0.5, 0.4, 0.4, 0.5, 0.8, 0.9, 1, 0.6], n + 1)
        p.grow(np.clip(0.25 + 0.5 * fbm(p.v * 0.7, 3, seed + 1) + 0.3 * smooth(-h + 0.7, -h, p.v[:, 2]), 0, 1))
        out.append(p.rot('Z', deg))
        # Short posts divide the waist.
        w = [box((0.22, 0.20, h - 0.72), 0.02, mat=mat).move(x, -d + 0.05, -h / 2 + 0.03) for x in np.linspace(-a + 0.3, a - 0.3, max(3, int(2 * a / 2.6)))] if h > 0.9 else []
        if w:
            out.append(join(w).rot('Z', deg))
    return join(out)
