"""What every part of the forge shares: its place in the world, the gate's kit, soot, chains, wrapped relief.

Local plan (metres): x to the right, y away from the entrance, z up from the paving. O takes it into the world.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(STAGE, 'gate'), STAGE]
import bpy
import numpy as np

import kit
from kit import (NAMES, Part, R, Relief, S, T, blur, box, cut, distance_in, drop, extrude, face_normals, fbm, frames, glyph_mask, glyph_tris,
                 join, lathe, many, mid, noise, offset, page, quads, ring, smooth, spline, stone, sweep, thin, tube)

OUT = os.path.join(STAGE, 'out', 'forge')
os.makedirs(os.path.join(OUT, 'raw'), exist_ok=True)
GOLD = 'gold_leaf'
FONT = '/C:/Windows/Fonts/simkai.ttf'

# The paving lies a hand over the levelled rock.
FLOOR = 0.10
YAW = -54.5
O = page(115.0, 95.0 + FLOOR, -335.0) @ R('Z', YAW)
OI = np.linalg.inv(O)
# The middle of the dais and of the ring.
RC = np.array([0.0, -9.0])
RING_R = 13.0
# Where the molten metal leaves the ding (degrees in the plan): the first runs towards the visitor at the stop.
SPOUTS = (-50.0, 70.0, 190.0)


def rng(seed):
    return np.random.default_rng(seed)


def to_local(x, y, z):
    """A place in the page's axes, in the plan."""
    return (OI @ np.array([x, -z, y, 1.0]))[:3]


def to_page(p):
    q = O @ np.array([p[0], p[1], p[2], 1.0])
    return [round(float(q[0]), 3), round(float(q[2]), 3), round(float(-q[1]), 3)]


EYE = to_local(95.0, 109.3, -287.8)


def facing(p, eye=None):
    """Turn about z that points a piece's front (-y) at the visitor who stands at the stop."""
    d = (EYE if eye is None else np.asarray(eye, float))[:2] - np.asarray(p, float)[:2]
    return math.degrees(math.atan2(d[1], d[0])) + 90


class Coll:
    """Puts parts into one collection, in the plan's axes."""

    def __init__(self, name):
        self.name = name
        self.lamps = []
        self.fires = []

    def put(self, part, name, m=np.eye(4), lit=False, angle=48, tint=None, mover=None, flags=None):
        ob = kit.put(part, name, self.name, O @ m, lit=lit, angle=angle, tint=tint, flags=flags)
        if mover:
            ob['mover'] = mover
        return ob

    def lamp(self, p, power, reach, warm=1.0, size=0.4, flicker=0.05):
        """power about 1 for a paper lantern; warm below 1 is redder."""
        self.lamps.append({'position': to_page(p), 'power': power, 'warm': warm, 'reach': reach, 'size': size, 'flicker': flicker})

    def fire(self, p, width, height, kind='fire'):
        self.fires.append({'kind': kind, 'position': to_page(p), 'width': width, 'height': height})

    def save(self):
        json.dump({'lamps': self.lamps, 'fires': self.fires}, open(os.path.join(OUT, f'lamps.{self.name}.json'), 'w'))
        bpy.context.view_layer.update()
        kit.report(self.name)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, self.name + '.blend'))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- surfaces

def tone(p, base=1.0, seed=0, spread=0.25, freq=0.8):
    """Uneven colour over a piece."""
    n = fbm(p.v * freq + seed * 3.1, 3, seed)
    p.c = np.clip(base * (1 + spread * n), 0.05, 2)[:, None] * np.ones((1, 3))
    return p


def old_bronze(p, seed=0, green=0.5, soot=0.0, dark=0.62, freq=0.9):
    """Bronze that has stood in the rain and in smoke: brown black, green where water runs and sits, soot from below.
    soot: number, or a function of the vertices (1 = black)."""
    v = p.v
    n = fbm(v * freq + seed * 2.7, 4, seed)
    run = noise(np.c_[v[:, 0] * 2.6 + seed, v[:, 1] * 2.6, v[:, 2] * 0.22], seed + 3)
    g = np.clip(smooth(0.05, 0.42, n + 0.35 * run) * green * 1.4 + (1 - p.m[:, 0]) * green * 0.5, 0, 1)
    k = np.array([0.95, 0.80, 0.66]) * dark
    j = np.array([0.62, 1.25, 1.06]) * min(1.35, dark * 1.75)
    c = k * (1 - g[:, None]) + j * g[:, None]
    c = c * (1 + 0.30 * fbm(v * 2.4 + seed, 3, seed + 5))[:, None]
    s = soot(v) if callable(soot) else soot
    s = np.clip(np.asarray(s) * np.ones(len(v)), 0, 1)
    c = c * (1 - 0.86 * s)[:, None]
    p.c = np.clip(c, 0.03, 2)
    return p


def sooty(p, amount):
    """Darkens a piece that has already been put in its place. amount(v): 0..1."""
    s = np.clip(amount(p.v), 0, 1)
    c = np.ones((len(p.v), 3)) if p.c is None else p.c[:, :3]
    c = c * (1 - 0.88 * s)[:, None] * (1 - s[:, None] * np.array([0.0, 0.03, 0.07]))
    p.c = c if p.c is None or p.c.shape[1] == 3 else np.c_[c, p.c[:, 3]]
    return p


# ---------------------------------------------------------------- shapes

def wrap(p, r_of, z_of, ang0=0.0, rref=1.0):
    """Bends a flat relief (x along, y up, z out) round the z axis. r_of(y), z_of(y): the profile, by length along it.
    x / rref is the angle; x = 0 looks along ang0 (degrees, 0 = +x)."""
    x, y, h = p.v[:, 0], p.v[:, 1], p.v[:, 2]
    e = 0.01
    dr, dz = (r_of(y + e) - r_of(y - e)) / (2 * e), (z_of(y + e) - z_of(y - e)) / (2 * e)
    ln = np.maximum(np.hypot(dr, dz), 1e-6)
    dr, dz = dr / ln, dz / ln
    a = math.radians(ang0) + x / rref
    ca, sa = np.cos(a), np.sin(a)
    # t round, u up the profile, o out of it.
    t = np.stack([-sa, ca, 0 * a], 1)
    u = np.stack([dr * ca, dr * sa, dz], 1)
    o = np.stack([dz * ca, dz * sa, -dr], 1)
    r = r_of(y)
    q = Part(np.stack([r * ca, r * sa, z_of(y)], 1) + o * h[:, None], p.f.copy(), p.uv.copy(), p.mat.copy(), p.m.copy(), None, None if p.c is None else p.c.copy())
    if p.n is not None:
        k = np.clip(r / rref, 0.2, 5)
        q.n = p.n[:, :1] * t / k[:, None] + p.n[:, 1:2] * u + p.n[:, 2:3] * o
        q.n /= np.linalg.norm(q.n, axis=1, keepdims=True)
    return q


def profile(pts):
    """r(s), z(s) by length along a line of (r, z) points, and that length."""
    P = np.asarray(pts, float)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    return (lambda s: np.interp(s, L, P[:, 0])), (lambda s: np.interp(s, L, P[:, 1])), L[-1]


def bar(size, mat='timber_dark', grain=2):
    """A stick with sharp edges and no ends: twelve corners' worth of nothing, for lattices by the hundred."""
    h = np.asarray(size, float) / 2
    a, b = [k for k in range(3) if k != grain]
    V = np.zeros((8, 3))
    for i, (x, y) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        for j, z in enumerate((-1, 1)):
            V[i + 4 * j, a], V[i + 4 * j, b], V[i + 4 * j, grain] = x * h[a], y * h[b], z * h[grain]
    p = Part(V, [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)], None, mat)
    if np.sum(face_normals(p.v, p.f) * p.v[p.f].mean(1)) < 0:
        p.flip()
    w = p.v[p.f]
    p.uv = np.stack([w[..., a] + w[..., b], w[..., grain]], -1)
    return p


def meander(cell=0.26, h=0.035, w=0.030):
    """One square thunder spiral (leiwen) as raised cords, cell wide, in the x-y plane."""
    k = cell / 2 - 0.012
    pts = [(-k, -k), (k, -k), (k, k), (-k, k), (-k, -k * 0.36), (k * 0.40, -k * 0.36), (k * 0.40, k * 0.40), (-k * 0.30, k * 0.40), (-k * 0.30, k * 0.05)]
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = np.array(a), np.array(b)
        d = (b - a) / np.linalg.norm(b - a)
        n = np.array([-d[1], d[0]])
        a, b = a - d * w / 2, b + d * w / 2
        V = [(*(a - n * w / 2), 0), (*(a - n * w * 0.28), h), (*(a + n * w * 0.28), h), (*(a + n * w / 2), 0), (*(b - n * w / 2), 0), (*(b - n * w * 0.28), h), (*(b + n * w * 0.28), h), (*(b + n * w / 2), 0)]
        out.append(Part(V, [[0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3]], None, 'bronze'))
    return join(out)


def taotie(r, cx, cy, s, H, jaw=True):
    """The Shang beast face, seen from the front, into a relief: horns, brows, eyes, the ridge of the nose, curled jaws,
    a body and claws to both sides. s: half its width in metres over 1.75."""
    def both(pts, rad, hei, sh=0.45, **k):
        for q in (-1, 1):
            r.stroke(spline([(cx + x * q * s, cy + y * s) for x, y in pts], 30), np.asarray(rad) * s, hei, sh, **k)
    # Horns that roll in on themselves.
    both([(0.18, 0.62), (0.42, 0.92), (0.80, 0.98), (1.02, 0.76), (0.92, 0.55), (0.72, 0.60), (0.74, 0.74)], [0.10, 0.17, 0.17, 0.14, 0.10, 0.07, 0.04], [H * 0.8, H, H, H * 0.9, H * 0.8])
    # Brows.
    both([(0.14, 0.40), (0.45, 0.56), (0.82, 0.42), (0.98, 0.26)], [0.06, 0.10, 0.09, 0.03], H * 1.0)
    # Eyes: a slanted almond with a ball in it.
    both([(0.24, 0.10), (0.50, 0.22), (0.84, 0.16)], [0.05, 0.17, 0.04], H * 0.62)
    both([(0.50, 0.17), (0.505, 0.17)], 0.125, H * 1.75, 0.5)
    # Ridge, nostrils.
    r.stroke([(cx, cy + 0.86 * s), (cx, cy + 0.1 * s), (cx, cy - 0.32 * s)], np.array([0.05, 0.10, 0.20]) * s, [H * 1.0, H * 1.35, H * 1.7], 0.7)
    both([(0.10, -0.34), (0.26, -0.36), (0.30, -0.22), (0.20, -0.20)], [0.11, 0.10, 0.06, 0.03], H * 1.35)
    if jaw:
        both([(0.30, -0.46), (0.62, -0.42), (0.86, -0.58), (0.80, -0.80), (0.60, -0.80), (0.60, -0.66)], [0.09, 0.14, 0.13, 0.10, 0.07, 0.03], [H * 1.1, H * 1.1, H, H * 0.9, H * 0.7])
        for x in (0.30, 0.46):
            both([(x, -0.52), (x + 0.02, -0.78)], [0.06, 0.012], H * 1.3, 0.6)
    # Ears and cheeks.
    both([(1.04, 0.10), (1.20, 0.24), (1.30, 0.06), (1.18, -0.06)], [0.05, 0.10, 0.09, 0.03], H * 0.85)
    both([(0.62, -0.08), (0.92, -0.10), (1.12, -0.28), (1.0, -0.42), (0.90, -0.30)], [0.10, 0.11, 0.09, 0.06, 0.03], H * 0.75)
    # Body and claw.
    both([(1.24, -0.18), (1.42, 0.20), (1.40, 0.62), (1.60, 0.90), (1.74, 0.72), (1.64, 0.62)], [0.09, 0.13, 0.12, 0.10, 0.06, 0.03], H * 0.75)
    both([(1.26, -0.34), (1.50, -0.36), (1.62, -0.56), (1.48, -0.74)], [0.08, 0.11, 0.09, 0.03], H * 0.75)
    for k in range(3):
        both([(1.30 + k * 0.13, -0.62), (1.26 + k * 0.13, -0.82)], [0.05, 0.012], H * 0.75)
    return r


def leiwen_ground(r, h, cell=0.26, w=0.32):
    """Thunder squares over all the ground a relief still has free. Works on the picture itself."""
    X, Y = r.grid()
    u, v = np.floor(X / cell), np.floor(Y / cell)
    fx, fy = (X / cell - u) * 2 - 1, (Y / cell - v) * 2 - 1
    m = np.where((u + v) % 2 == 0, 1, -1)
    fx = fx * m
    q = np.maximum(np.abs(fx), np.abs(fy))
    turn = (np.arctan2(fy, fx) / (2 * math.pi)) % 1
    d = (q * 3.2 - turn) % 1.0
    line = smooth(0.5 - w, 0.5 - w + 0.16, d) * smooth(0.5 + w, 0.5 + w - 0.16, d)
    r.H = np.maximum(r.H, np.where(r.H < h, h * line * (q < 0.96), r.H))
    return r


# ---------------------------------------------------------------- chains

def link_mesh(L=0.34, w=0.20, r=0.034, k=10, c=5):
    """One iron link standing in x-z, its middle at the origin."""
    a = np.arange(k) * 2 * math.pi / k + math.pi / k
    h = (L - w) / 2
    P = np.stack([np.cos(a) * (w / 2 - r), 0 * a, np.sin(a) * (w / 2 - r) + np.sign(np.sin(a)) * h], 1)
    cc = ring(r, c)
    V = []
    for i in range(k):
        t = P[(i + 1) % k] - P[i - 1]
        t /= np.linalg.norm(t)
        n = np.cross(t, [0, 1.0, 0])
        V.append(P[i] + cc[:, :1] * n + cc[:, 1:] * np.array([0, 1.0, 0]))
    V = np.array(V)
    ids = np.arange(k * c).reshape(k, c)
    ids = np.concatenate([ids, ids[:1]])[:, np.arange(c + 1) % c]
    p = Part(V.reshape(-1, 3), quads(ids), None, 'iron')
    m = np.repeat(V.mean(1), c, 0)
    if np.sum(face_normals(p.v, p.f) * (p.v[p.f[:, 0]] + p.v[p.f[:, 2]] - m[p.f[:, 0]] - m[p.f[:, 2]])) < 0:
        p.flip()
    return p


def chain_part(P, link=None, pitch=0.25, seed=0, jig=6.0):
    """Links along a line of points, as one Part."""
    link = link_mesh() if link is None else link
    P = np.asarray(P, float)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(1, int(L[-1] / pitch))
    s = (np.arange(n) + 0.5) * L[-1] / n
    at = lambda q: np.stack([np.interp(q, L, P[:, k]) for k in range(3)], 1)
    o, d = at(s), at(np.minimum(s + 0.06, L[-1])) - at(np.maximum(s - 0.06, 0))
    d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    ref = np.where(np.abs(d[:, 2:3]) > 0.94, [[1.0, 0.02, 0]], [[0, 0, 1.0]])
    x = np.cross(ref, d)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    y = np.cross(d, x)
    g = rng(seed)
    a = np.radians(90 * (np.arange(n) % 2) + g.normal(0, jig, n))[:, None]
    X, Y = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
    M = np.zeros((n, 4, 4))
    M[:, :3, 0], M[:, :3, 1], M[:, :3, 2], M[:, :3, 3], M[:, 3, 3] = X, Y, d, o, 1
    return many(link, M)


def hang_line(a, b, sag, n=30):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)[:, None]
    return a + (b - a) * t - np.array([0, 0, 1.0]) * sag * 4 * t * (1 - t)


def heap(seed=0, r=0.45, turns=3.2, link=None):
    """A chain let down in a heap of coils on a flat place at z = 0."""
    g = rng(seed)
    t = np.linspace(0, 1, 90)
    a = t * turns * 2 * math.pi + g.uniform(0, 6)
    rr = r * (1 - 0.45 * t) * (1 + 0.18 * np.sin(a * 0.37 + g.uniform(0, 6)))
    P = np.stack([np.cos(a) * rr, np.sin(a) * rr * 0.85, 0.05 + 0.30 * t ** 1.4 * r / 0.45], 1)
    return chain_part(P, link, seed=seed, jig=22)


def tassel(L=1.0, r=0.10, seed=0, mat='cloth_red', cords=9, cap='gilt'):
    """A cord tassel that hangs from its origin: a bound head and loose strands (sways by the wind mask)."""
    g = rng(seed)
    out = [lathe([(r * 0.30, -0.02), (r * 0.85, -0.05), (r, -0.16), (r * 0.75, -0.24), (r * 0.9, -0.27)][::-1], 12, cap)]
    skirt = lathe([(r * 1.35, -L), (r * 1.25, -L * 0.7), (r * 1.05, -L * 0.42), (r * 0.80, -0.26)], 18, mat, lambda a, i: 1 + 0.13 * np.cos(a * 9 + i * 0.4) * (i < 3))
    skirt.v[:, 2] += np.where(skirt.v[:, 2] < -L * 0.95, 0.06 * L * noise(skirt.v * 9 + seed, seed), 0)
    skirt.m[:, 3] = np.clip(-skirt.v[:, 2] / L, 0, 1) ** 1.6 * 0.5
    skirt.dye(np.array([0.8, 0.8, 0.8]))
    out.append(skirt)
    return join(out)


# ---------------------------------------------------------------- cloth (from gate/monuments.py, without its scene)

def _monuments(names):
    src = open(os.path.join(STAGE, 'gate', 'monuments.py'), encoding='utf-8').read()
    import ast
    tree = ast.parse(src)
    body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
    space = dict(globals())
    from carving import dragon, two_sided
    space.update(dragon=dragon, two_sided=two_sided, SLACK=0.76, GOLD='cloth_gold')
    exec(compile(ast.Module(body, []), 'monuments', 'exec'), space)
    return space


_cloth = None


def cloth(*a, **k):
    global _cloth
    _cloth = _cloth or _monuments(('cloth', 'weather', 'emblem', 'mask_guard', 'banner_pole'))
    return _cloth['cloth'](*a, **k)


def emblem(*a, **k):
    cloth_space()
    return _cloth['emblem'](*a, **k)


def banner_pole(*a, **k):
    cloth_space()
    return _cloth['banner_pole'](*a, **k)


def mask_guard(*a, **k):
    cloth_space()
    return _cloth['mask_guard'](*a, **k)


def cloth_space():
    global _cloth
    _cloth = _cloth or _monuments(('cloth', 'weather', 'emblem', 'mask_guard', 'banner_pole'))
    return _cloth


def glyph_solid(text, size, depth=0.03, mat=GOLD, bold=0.02, spacing=1.1, plain=False):
    """Raised characters in the x-y plane, facing +z."""
    v, t = glyph_tris(text, size, FONT, spacing, depth, 0.0 if plain else depth * 0.4, 2 if plain else 3, bold)
    return Part(v, t, None, mat)
