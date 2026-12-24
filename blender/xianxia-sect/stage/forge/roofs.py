"""Roofs for the forge's buildings: the gate's Roof laid with everything that belongs on it, and the skirt roof that
runs round the foot of an upper storey."""
import inspect

from common import *
import timber
from timber import Roof, dougong, fist, ridge_of, small_pieces, tile_runs
from carving import beast, chiwen
from props import bell, weed


class Skirt(Roof):
    """Four slopes that climb `gable` metres in from the eave and stop against a wall."""

    def rows(self, side):
        return [(x, min(up, self.gable)) for x, up in super().rows(side)]

    def ridges(self, big=0.6, small=0.42, tip=0.55):
        out, put_ = [], []

        def ridge(*a):
            p, m = ridge_of(*a)
            put_.extend(m)
            out.append(p)
        g = self.gable
        for s in (-1, 1):  # the ridge that seals it to the wall
            x = np.linspace(-(self.xh - g), self.xh - g, 26)
            ridge(self.at(x, np.full(26, s * (self.yh - g)), np.full(26, g)), big, self.seed)
            y = np.linspace(-(self.yh - g), self.yh - g, 14)
            ridge(self.at(np.full(14, s * (self.xh - g)), y, np.full(14, g)), big, self.seed + 1)
        for sx in (-1, 1):
            for sy in (-1, 1):
                h = self.hip(sx, sy)
                d = h[0] - h[1]
                d /= np.linalg.norm(d)
                e = [h[0] + d * tip * k * 0.5 + np.array([0, 0, tip * 0.75 * (k * 0.5) ** 1.8]) for k in (2, 1.4, 0.7)]
                ridge(np.concatenate([np.array(e), h]), small, self.seed + 3, np.r_[0.45, 0.62, 0.80, np.full(len(h), 1.0)])
        return join(out), put_


# The boards under a skirt stop where its tiles do.
_space = dict(vars(timber))
exec('class Cut:\n' + inspect.getsource(Roof.under).replace('>= self.gable, 99,', '>= self.gable, self.gable + 0.1,'), _space)
Skirt.under = _space['Cut'].under

PIECES = {}


def pieces():
    if not PIECES:
        PIECES.update({n: kit.bare_mesh(p, n, 60) for n, p in {**tile_runs(), **small_pieces()}.items()})
        PIECES['weeds'] = [kit.to_mesh(weed(k + 40, 0.36 + 0.10 * k, 'grass'), f'weed{k}') for k in range(3)]
        PIECES['bell'] = kit.to_mesh(bell(), 'bell')
        PIECES['beasts'] = [kit.to_mesh(kit.sculpted(n, beast(k, 1.0), 700, 90), f'beast{k}') for k, n in enumerate(('beast_dragon', 'beast_horse', 'beast_lion'))]
        PIECES['chiwen'] = kit.to_mesh(kit.sculpted('chiwen', chiwen(1.75, 1), 3400, trim=0.20), 'chiwen')
    return PIECES


def lay(C, name, rf, M, big=0.8, small=0.42, tip=0.55, beasts=4, ends=1.3, weeds=40, soot=None, back=True, seed=5, tint=(1, 1, 1), hang=True, inside=None):
    """Puts a roof in its place. M takes the roof's own axes into the plan (it may scale). back: lay the tiles nobody sees
    from the front too. soot(v in plan axes): how black. inside(p) in the plan: leave out what is buried in the rock."""
    P = pieces()
    g = rng(seed)
    under, a_ = rf.under()
    rdg, b_ = rf.ridges(big, small, tip)
    parts = [(under, 'under'), (rdg, 'ridges')]
    if not isinstance(rf, Skirt):
        parts.append((rf.gables(), 'gables'))
    for p, n in parts:
        p = p.copy()
        p.xf(M)
        if soot:
            sooty(p, soot)
        C.put(p, f'{name}.{n}', lit=n == 'under')
    todo = rf.tiles() + a_ + b_
    # Smoke and rain have not touched every row alike.
    spots = (M @ np.array([m for _, m in todo]))[:, :3, 3]
    age = np.clip(0.90 + 0.85 * fbm(spots * 0.16 + seed, 3, seed) + 0.20 * noise(spots * 1.1, seed), 0.40, 1.30)
    for (n, m), k in zip(todo, age):
        m = M @ m
        if not back and m[1, 3] > M[1, 3] + 0.6 * M[1, 1]:  # behind the ridge
            continue
        if inside and inside(m[:3, 3]):
            continue
        t = tuple(float(c * k) for c in tint)
        if soot and n.startswith('rafter'):
            k = 1 - 0.8 * float(np.clip(soot(m[None, :3, 3]), 0, 1)[0])
            t = (k, k, k)
        C.put(P[n], n, m, tint=t)
    for k in range(weeds):
        x = g.uniform(-rf.xh + 0.6, rf.xh - 0.6)
        lim = min(float(rf.edge(np.array(x))), rf.yh) if rf.edge(np.array(x)) < rf.gable else (rf.gable if isinstance(rf, Skirt) else rf.yh)
        d = lim * (1 - abs(g.normal(0, 0.12))) - 0.25 if g.random() < 0.6 else g.uniform(0.2, max(0.3, lim))
        q = rf.top(x, np.clip(d, 0.12, max(lim, 0.15)), 0)
        C.put(P['weeds'][int(g.integers(3))], 'weed', M @ T(*(q + np.array([0, 0, 0.02]))) @ R('Z', g.uniform(0, 360)) @ S(g.uniform(0.45, 0.95)), tint=(0.42, 0.50, 0.40))
    sc = np.linalg.norm(M[:3, 0])
    for e in (-1, 1):
        for s in (-1, 1) if back else (-1,):
            h = rf.hip(e, s, 12)
            q = h[:9].copy()
            q[:, 2] -= 0.30
            t_ = q[0] - q[1]
            q = np.concatenate([[q[0] + t_ / np.linalg.norm(t_) * 0.12], q])
            hb = sweep(q, [(-0.095, -0.15), (0.095, -0.15), (0.095, 0.13), (-0.095, 0.13)], 1.0, up=(0, 0, 1), mat='timber_red').xf(M)
            if soot:
                sooty(hb, soot)
            C.put(hb, f'{name}.hip')
            if hang:
                C.put(P['bell'], 'bell', M @ T(*(q[0] + np.array([0, 0, -0.14]))) @ R('X', g.normal(0, 5)) @ R('Z', g.uniform(0, 90)) @ S(1.05))
            hp = rf.hip(e, s, 40)
            for k in range(beasts):
                i = 4 + k * 7
                if i > 36 or g.random() < 0.12:
                    continue
                f = hp[i - 2] - hp[i + 2]
                yaw = math.degrees(math.atan2(f[1], f[0]))
                C.put(P['beasts'][(k + (s > 0)) % 3], 'beast', M @ T(*(hp[i] + np.array([0, 0, 0.36 * small / 0.40]))) @ R('Z', yaw) @ R('Y', g.normal(0, 3) - 8) @ S(0.56 * small / 0.40))
    if not isinstance(rf, Skirt) and ends:
        a, b = rf.ends()
        zr = rf.at(np.array([0.0]), np.array([-1e-6]), np.array([rf.yh]))[0, 2]
        for e in (-1, 1):
            x = b if e > 0 else a
            C.put(P['chiwen'], 'chiwen', M @ T(x + 0.10 * e, 0, zr + 0.02) @ (R('Z', 180) if e > 0 else np.eye(4)) @ R('Y', g.normal(0, 1.5)) @ S(ends))

