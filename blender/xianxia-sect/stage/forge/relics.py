"""The eleven relics over the ring: one thing for each project that won (client/src/lib/sect/artifacts.ts).
Each is built round its own middle with its front to -y, turned to the visitor, and is a mover of its own: it rides the qi
wheel (client/src/stage/scene/movers.ts), which starts from the places here. Until December 2026 each hung on a chain
(chain=True). After a change of shape: client/scripts/stage/wheel-check.mjs.
box.sh run forge/relics.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

fresh()
import bmesh
from carving import dragon, two_sided

C = Coll('relics')
META = json.load(open(os.path.join(HERE, 'relics.json')))
LINK = link_mesh(0.30, 0.18, 0.030, 8, 4)
made = {}
JADE = np.array([1.60, 0.90, 1.55])  # pale mutton-fat green


def relic(rid, pieces, yaw=0.0, foot=(0, 0, -2.0), pitch=0.0, mover=None, chain=False, shift=(0, 0, 0)):
    """pieces: [(part, name, crease angle)] in the relic's own axes. foot: where its chain is made fast."""
    at = np.array(META[rid]['at']) + shift
    M = T(*at) @ R('Z', facing(at) + yaw) @ R('X', pitch)
    mv = mover or 'forge-' + rid
    for part, name, angle in pieces:
        if name == 'bowl.hoard':  # gold in a heap: its own shade would leave it black
            part = kit.bare_mesh(part.mask(r=lambda v: 0.62 + 0.38 * smooth(0.5, 1.15, v[:, 2])), name, angle)
        C.put(part, f'{name}', M, angle=angle, mover=mv)
    if chain:
        q_ = math.radians(META[rid]['ring'])
        d = np.array([math.cos(q_), math.sin(q_)])
        a = np.r_[RC + d * (RING_R + 0.62), 1.22]
        b = (M @ np.r_[np.array(foot, float), 1])[:3]
        t = np.linspace(0, 1, 40)
        side = np.array([-d[1], d[0], 0])
        P = a + (b - a) * (t ** 0.92)[:, None] + side * (0.16 * np.sin(t * math.pi * 1.5))[:, None] + np.r_[d, 0] * (0.35 * np.sin(t * math.pi) * (1 - t))[:, None]
        chain_up(P, mv)
    made.setdefault(rid, []).append(mv)


def frame_to(o, z):
    z = np.asarray(z, float) / np.linalg.norm(z)
    x = np.cross([0, 1.0, 0], z)
    x /= np.linalg.norm(x)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, np.cross(z, x), z, o
    return m


def chain_up(P, mover):
    """A chain along a line, laid of short straight lengths of four links, so that all eleven share one."""
    me = bpy.data.meshes.get('chain4') or kit.to_mesh(chain_part([(0, 0, 0), (0, 0, 0.9)], LINK, 0.225, seed=4), 'chain4')
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(1, int(round(L[-1] / 0.9)))
    s = np.linspace(0, L[-1], n + 1)
    q = np.stack([np.interp(s, L, P[:, k]) for k in range(3)], 1)
    for i in range(n):
        d = q[i + 1] - q[i]
        C.put(me, 'relic.chain', frame_to(q[i], d) @ R('Z', 40 * i) @ S(1, 1, np.linalg.norm(d) / 0.9), mover=mover)


def refine(p, longest):
    """Splits long edges, so a flat shape can be laid on a curved one."""
    me = kit.to_mesh_plain(p)
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(4):
        e = [x for x in bm.edges if x.calc_length() > longest]
        if not e:
            break
        bmesh.ops.subdivide_edges(bm, edges=e, cuts=1)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    q = kit.from_mesh(me)
    bpy.data.meshes.remove(me)
    return q


def both_faces(p, t):
    """A sheet with a back: the same faces turned round, t behind."""
    q = p.copy()
    q.flip()
    return join([p, q.move(0, t, 0)])


def coin(r=0.24, t=0.035, k=14, plain=False):
    """A cash coin: raised rim, square hole."""
    a = np.arange(k) * 2 * math.pi / k + math.pi / 4
    out_ = np.stack([np.cos(a), np.sin(a)], 1) * r
    s = r * 0.24
    q = np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a)))
    inn = np.stack([np.cos(a), np.sin(a)], 1) / q[:, None] * s
    ringz = [(inn, 0.0), (inn, t * 0.8), (inn + (out_ - inn) * 0.14, t * 0.8), (inn + (out_ - inn) * 0.20, t * 0.55), (out_ * 0.84, t * 0.55), (out_ * 0.90, t), (out_, t * 0.9), (out_, 0.0)]
    if plain:
        ringz = [(inn, t * 0.5), (out_ * 0.82, t * 0.5), (out_ * 0.90, t), (out_, t * 0.3)] if k > 8 else [(inn, t * 0.5), (out_ * 0.95, t), (out_, 0.0)]
    V = np.concatenate([np.c_[p_, np.full(k, z)] for p_, z in ringz])
    ids = np.arange(len(V)).reshape(len(ringz), k)
    ids = (ids if plain else np.concatenate([ids, ids[:1]]))[:, np.arange(k + 1) % k]
    p = Part(V, quads(ids), None, 'gilt')
    fn = face_normals(p.v, p.f)
    top = fn[:, 2][p.v[p.f][..., 2].min(1) > t * 0.4]
    if top.sum() < 0:
        p.flip()
    return p


def ingot(L=0.9):
    """A boat-shaped ingot (yuanbao)."""
    u, w = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 2 * math.pi, 11)[:-1], indexing='ij')
    half = np.clip(1 - np.abs(u) ** 2.6, 0, 1) ** 0.5 * 0.42 + 0.03
    lift = 0.34 * np.abs(u) ** 2.4
    x = u * (1 + 0.0 * w)
    y = np.cos(w) * half
    s = np.sin(w)
    z = np.where(s > 0, 0.10 * np.abs(s) ** 0.6, 0.34 * s) * (0.55 + 0.45 * half / 0.45) + lift
    V = np.stack([x, y, z], -1)
    ids = np.arange(9 * 10).reshape(9, 10)[:, np.arange(11) % 10]
    p = Part(V.reshape(-1, 3), quads(ids), None, 'gilt')
    c = V.mean((0, 1))
    if np.sum(face_normals(p.v, p.f) * (p.v[p.f[:, 0]] - np.array([0, 0, 0.0]))) < 0:
        p.flip()
    dome = lathe([(0.30, 0.02), (0.29, 0.14), (0.22, 0.26), (0.10, 0.33), (0, 0.345)], 10, 'gilt')
    return join([p, dome]).scale(L / 2)


# ================================================================ 1 令旗, the command flag
def command_flag():
    L, Hh, x0 = 2.55, 2.35, -0.95
    top = 1.42

    def lay(q, off=0.0):
        """Flat (along the flag, down from its top edge) -> the flying cloth."""
        u, v = q[:, 0] / L, q[:, 1]
        amp = 0.07 + 0.30 * u
        ph = u * 7.2 + v * 0.5
        y = amp * np.sin(ph) * (0.35 + 0.65 * u) + 0.10 * u * np.sin(u * 13 + 1.0 - v)
        dy = 0.0
        x = q[:, 0] * (0.95 - 0.02 * np.abs(np.sin(ph)))
        z = -v - 0.16 * u ** 2 * L * 0.5 + 0.03 * np.sin(u * 9 + v * 2)
        nx = -(amp * np.cos(ph) * 7.2 / L)
        n = np.stack([nx, np.ones(len(q)), 0 * nx], 1)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        return np.stack([x0 + 0.05 + x, y, top + z], 1) - n * off

    g = rng(4)
    nx, ny = 40, 26
    U, V = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1), indexing='ij')
    up, low = 0.0 + 0.50 * U * Hh, Hh - 0.50 * U * Hh
    flat = np.stack([U * L * 0.97, up + (low - up) * V], -1).reshape(-1, 2)
    ids = np.arange(len(flat)).reshape(nx + 1, ny + 1)
    f = quads(ids)
    c = flat[f].mean(1)
    uu = c[:, 0] / (L * 0.97)
    e = np.minimum(c[:, 1] - 0.5 * uu * Hh, Hh - 0.5 * uu * Hh - c[:, 1])
    mat = np.where((e < 0.20) & (e > 0.13), mid('cloth_gold'), np.where(e < 0.13, mid('cloth_dark'), mid('cloth_red')))
    field = Part(lay(flat), f, flat[f], mat)
    # Flame teeth all along both edges.
    teeth, k = [], 0
    n = 11
    for s in (0, 1):
        for i in range(n):
            u0, u1 = i / n, (i + 1) / n
            a = np.array([u0 * L * 0.97, (0.5 * u0 * Hh) if s == 0 else Hh - 0.5 * u0 * Hh])
            b = np.array([u1 * L * 0.97, (0.5 * u1 * Hh) if s == 0 else Hh - 0.5 * u1 * Hh])
            d = b - a
            nn = np.array([d[1], -d[0]]) / np.linalg.norm(d) * (1 if s == 0 else -1)
            h_ = 0.24 * (1 - 0.35 * u0) * g.uniform(0.85, 1.1)
            pts = [a, a + d * 0.5, b, a + d * 1.02 + nn * h_ * 0.45, a + d * 1.18 + nn * h_, a + d * 0.55 + nn * h_ * 0.62, a + d * 0.12 + nn * h_ * 0.34]
            q = np.array(pts)
            t = Part(lay(q), [[0, 1, 5, 6], [1, 2, 3, 5], [3, 4, 5, -1]], q[np.maximum([[0, 1, 5, 6], [1, 2, 3, 5], [3, 4, 5, -1]], 0)], 'cloth_gold')
            teeth.append(t)
    cloth_ = join([field] + teeth)
    u_ = np.clip((cloth_.v[:, 0] - x0) / L, 0, 1)
    if face_normals(cloth_.v, cloth_.f)[:, 1].sum() > 0:
        cloth_.flip()
    dirt = fbm(cloth_.v * 1.6, 4, 3)
    cloth_.c = np.clip((0.72 + 0.75 * dirt) * (1 - 0.40 * smooth(0.5, 1.0, u_)) * (0.80 + 0.35 * np.sin(u_ * 7.2 * 1.0 + cloth_.v[:, 2])), 0.12, 1.5)[:, None] * np.array([0.95, 0.9, 0.9])
    cloth_.m[:, 2] = np.clip(0.35 + 0.8 * dirt, 0, 1)
    # The character, sewn on both faces.
    gl = refine(glyph_solid('令', 1.18, 0.0, 'cloth_gold', 0.035), 0.13)
    lo = gl.v.copy()
    chars = []
    for s in (1, -1):
        q = np.stack([lo[:, 0] * s + 0.92, 1.17 - lo[:, 1]], 1)
        cset = gl.copy()
        cset.v = lay(q, 0.022 * s)
        n = face_normals(cset.v, cset.f)
        bad = n[:, 1] * s > 0
        fl = cset.f.copy()
        fl[bad, :3] = cset.f[bad][:, 2::-1]
        cset.f = fl
        cset.dye(np.array([1.5, 1.35, 1.1]))
        cset.m[:, 2] = 0.1
        chars.append(cset)
    cl = join([cloth_] + chars)
    cl.m[:, 3] = np.clip(u_max(cl.v[:, 0], x0, L), 0, 1) ** 1.4 * 0.55
    # The pole.
    P = np.stack([np.full(12, x0), 0.012 * np.sin(np.linspace(0, 4, 12)), np.linspace(-2.05, 1.62, 12)], 1)
    pole = tube(P, np.interp(np.linspace(0, 1, 12), [0, 1], [0.068, 0.056]), 12, mat='timber_red')
    pole.bare(fbm(pole.v * np.array([3, 3, 1.2]), 3, 4) > 0.25)
    iron = []
    for z in (-1.95, -1.1, -0.98, 1.50, -0.2):
        iron.append(lathe([(0.066, z - 0.05), (0.088, z - 0.035), (0.088, z + 0.035), (0.066, z + 0.05)], 14, 'bronze').move(x0))
    iron.append(lathe([(0.0, -2.42), (0.03, -2.30), (0.062, -2.05), (0.082, -2.0), (0.082, -1.9)], 12, 'iron').move(x0))
    sp = lathe([(0.06, 1.58), (0.13, 1.62), (0.14, 1.70), (0.07, 1.76), (0.06, 1.86), (0.17, 2.02), (0.145, 2.22), (0.05, 2.52), (0.0, 2.62)], 14, 'steel')
    k = smooth(1.85, 1.95, sp.v[:, 2])
    sp.v[:, 1] *= 1 - 0.72 * k
    iron.append(sp.move(x0))
    b = join(iron)
    old_bronze(b, 2, 0.35, 0.1, 0.8)
    ts = tassel(0.9, 0.12, 3).move(x0 - 0.02, -0.05, 1.70)
    st = []
    for s in (0, 1):
        t = np.linspace(0, 1, 22)
        Q = np.stack([x0 - 0.05 + (1.3 + 0.2 * s) * t * 0.95, 0.10 * np.sin(t * 7 + s * 2), 1.60 - 0.12 * s + 0.16 * np.sin(t * 5 + s) - 0.12 * t], 1)
        V = np.concatenate([Q + [0, 0, 0.05], Q - [0, 0, 0.05]])
        q = Part(V, quads(np.arange(44).reshape(2, 22)), None, 'cloth_red')
        q.m[:, 3] = np.tile(t ** 1.3, 2) * 0.6
        q.m[:, 2] = 0.5
        st.append(q)
    return [(cl, 'cloth.flag', 70), (join([pole, b]), 'flag.pole', 40), (join([ts] + st), 'cloth.streamers', 60)]


def u_max(x, x0, L):
    return (x - x0) / L


# ================================================================ 2 聚宝盆, the treasure bowl
def treasure_bowl():
    g = rng(12)
    k = 56
    pr = [(0.95, -1.28), (1.12, -1.26), (1.10, -1.05), (0.98, -0.95), (1.45, -0.86), (2.05, -0.60), (2.42, -0.22), (2.52, 0.16), (2.46, 0.42), (2.62, 0.52), (2.86, 0.56), (2.92, 0.64), (2.88, 0.74), (2.62, 0.74), (2.38, 0.60), (2.30, 0.20), (1.6, -0.3), (0, -0.45)]
    b = lathe([(0, -1.0)] + pr, k, 'bronze', lambda a, i: 1 + (0.012 * np.cos(a * 24) if i in (6, 7, 8) else 0))
    # A band of coins and thunder squares round the shoulder.
    m = meander(0.30, 0.035, 0.034)
    M = []
    for i in range(44):
        a = i * 360 / 44
        if min(abs((a - 270 + 180) % 360 - 180), 99) < 50:
            continue
        M.append(R('Z', a) @ T(2.49, 0, 0.20) @ R('Y', 90) @ R('Z', 90))
    band = many(m, np.array(M))
    cords = [lathe([(2.50, z - 0.03), (2.56, z), (2.50, z + 0.03)], k, 'bronze') for z in (0.40, 0.02)]
    old = join([b, band] + cords)
    # The four characters, cast proud of the belly and gilded where hands have rubbed them.
    chars = []
    for i, ch in enumerate('招财进宝'):
        t = glyph_solid(ch, 0.52, 0.05, GOLD, 0.016, plain=True)
        q = t.v.copy()
        a = math.radians(270 + (i - 1.5) * 19) + q[:, 0] / 2.42
        zz = 0.08 + q[:, 1]
        rr = np.interp(zz, [-0.95, -0.86, -0.60, -0.22, 0.16, 0.42], [0.98, 1.45, 2.05, 2.42, 2.52, 2.46]) + q[:, 2]
        t.v = np.stack([rr * np.cos(a), rr * np.sin(a), zz], 1)
        chars.append(t.dye(1.5))
    # Beast rings at the sides.
    hand = []
    for a in (0, 180):
        mk = Relief(0.9, 0.8, 0.012)
        taotie(mk, 0, 0, 0.30, 0.10)
        p = mk.part(650, 'bronze', mask=blur((mk.H > 0.006).astype(float), 1) > 0.4).rot('X', 90).rot('Z', 90)
        c = np.linspace(0, 2 * math.pi, 20)
        rg = tube(np.stack([0.14 + 0.05 * np.cos(c), np.sin(c) * 0.26, -0.34 + np.cos(c) * 0.26], 1), 0.045, 7, caps=False, mat='bronze')
        hand.append(join([p, rg]).move(2.40, 0, 0.02).rot('Z', a))
    old = join([old] + hand)
    old_bronze(old, 4, 0.75, lambda v: 0.35 * smooth(-0.4, -1.2, v[:, 2]), 1.15)
    old.bare((old.v[:, 2] > 0.62) & (fbm(old.v * 1.4, 3, 5) > -0.1))
    # The hoard.
    u, w = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 2 * math.pi, 37), indexing='ij')
    rr = u * 2.36
    zz = 0.60 + 0.62 * (1 - u ** 1.7) + 0.05 * fbm(np.stack([rr * np.cos(w) * 1.7, rr * np.sin(w) * 1.7, w * 0], -1), 3, 3)
    V = np.stack([rr * np.cos(w), rr * np.sin(w), zz], -1)
    hill = Part(V.reshape(-1, 3), quads(np.arange(V[..., 0].size).reshape(V.shape[:2])), None, GOLD)
    if face_normals(hill.v, hill.f)[:, 2].sum() < 0:
        hill.flip()
    hill.dye(0.62)
    hill.m[:, 0] = 0.8
    cn = coin(0.33, 0.07, 12, plain=True)
    M, col = [], []
    for i in range(112):
        q = math.sqrt((i + g.random()) / 112) * 2.36  # spread evenly, the last ones against the wall
        a = g.uniform(0, 6.283)
        z = 0.60 + 0.62 * (1 - (q / 2.36) ** 1.7) + g.uniform(0.0, 0.10)
        sl = math.degrees(math.atan(0.72 * 1.7 * (q / 2.36) ** 0.7 / 2.36))
        M.append(T(q * math.cos(a), q * math.sin(a), z) @ R('Z', math.degrees(a)) @ R('Y', sl + g.normal(0, 10)) @ R('X', g.normal(0, 10)) @ R('Z', g.uniform(0, 90)) @ S(g.uniform(0.85, 1.2)))
    coins = many(cn, np.array(M)).paint(GOLD)
    t = np.clip(g.normal(1.6, 0.25, 112), 0.9, 2.0)
    hue = g.random(112)
    col = np.stack([t, t * np.where(hue < 0.2, 0.72, 1.0), t * np.where(hue < 0.2, 0.5, 1.0)], 1)
    coins.c = np.repeat(col, len(cn.v), 0)
    ing = ingot(1.15)
    M = []
    for q, a, y in ((0.35, 250, 20), (1.35, 285, -30), (1.25, 215, 65), (1.3, 335, 10), (0.9, 110, -50), (1.5, 160, 30), (1.45, 40, 80), (0.15, 60, 100)):
        z = 0.68 + 0.62 * (1 - (q / 2.36) ** 1.7) + 0.16
        M.append(T(q * math.cos(math.radians(a)), q * math.sin(math.radians(a)), z) @ R('Z', y) @ R('X', g.normal(0, 14)) @ R('Y', g.normal(0, 12)))
    ings = many(ing, np.array(M))
    ings.paint(GOLD).dye(1.95)
    pearl = lathe([(0, -0.27), (0.12, -0.24), (0.22, -0.15), (0.27, 0), (0.22, 0.15), (0.12, 0.24), (0, 0.27)], 18, 'jade').dye(JADE).move(0.05, -0.15, 1.55)
    # Strings of cash that hang over the lip.
    cn = coin(0.27, 0.05, 8, plain=True)
    strings = []
    for a, n in ((214, 11), (221, 8), (322, 12), (330, 7), (186, 9)):
        base = np.array([2.95 * math.cos(math.radians(a)), 2.95 * math.sin(math.radians(a)), 0.70])
        Ms = [T(*(base + np.array([math.cos(math.radians(a)) * 0.02, 0, -0.13 * j - 0.1]))) @ R('Z', a + g.normal(0, 18)) @ R('Y', 90 + g.normal(0, 14)) @ S(0.8) for j in range(n)]
        s = many(cn, np.array(Ms)).paint(GOLD)
        s.dye(np.array([1.4, 1.25, 1.05]) * g.uniform(0.7, 1.1))
        strings.append(s)
        strings.append(tube([base + [-0.3 * math.cos(math.radians(a)), -0.3 * math.sin(math.radians(a)), 0.06], base + [0, 0, 0.05], base + [0, 0, -0.13 * n - 0.15]], 0.02, 5, mat='cloth_red'))
    return [(old, 'bowl', 45), (join(chars), 'bowl.chars', 40), (join([hill, coins, ings, pearl]), 'bowl.hoard', 40), (join(strings), 'bowl.strings', 40)]


# ================================================================ 3 警钟, the alarm bell
def alarm_bell():
    k = 72
    lob = lambda a, i: 1 + (0.030 * np.cos(a * 8) if i in (1, 2, 3, 16, 17) else 0)
    pr = [(0.98, -1.94), (1.11, -1.98), (1.17, -1.90), (1.13, -1.72), (1.02, -1.45), (0.95, -1.05), (0.91, -0.4), (0.88, 0.2), (0.84, 0.62), (0.74, 0.92), (0.52, 1.10), (0.25, 1.17), (0.0, 1.18)]
    inner = [(0.0, 0.98), (0.55, 0.95), (0.76, 0.5), (0.86, -0.8), (0.94, -1.5), (0.98, -1.94)]
    b = lathe(inner + pr[1:], k, 'bronze', None)
    a = np.arctan2(b.v[:, 1], b.v[:, 0])
    low = smooth(-1.25, -1.9, b.v[:, 2])
    b.v[:, 2] -= 0.085 * low * np.cos(a * 8)
    b.v[:, :2] *= (1 + 0.03 * low * np.cos(a * 8))[:, None]
    out = [b]
    rz = lambda z: np.interp(z, [-1.90, -1.72, -1.45, -1.05, -0.4, 0.2, 0.62, 0.92], [1.17, 1.13, 1.02, 0.95, 0.91, 0.88, 0.84, 0.74])
    for z, h, w in ((-1.38, 0.05, 0.05), (-1.28, 0.03, 0.025), (-0.42, 0.045, 0.045), (-0.32, 0.03, 0.025), (0.60, 0.05, 0.045), (0.70, 0.03, 0.025)):
        r_ = float(rz(z))
        out.append(lathe([(r_ - 0.01, z - w), (r_ + h, z - w * 0.4), (r_ + h, z + w * 0.4), (r_ - 0.01, z + w)], 64, 'bronze'))
    # Upright cords, and between them nine bosses to a field.
    boss = lathe([(0.075, 0), (0.075, 0.03), (0.050, 0.05), (0.045, 0.10), (0, 0.135)], 7, 'bronze')
    M = []
    for f in range(4):
        a0 = 45 + f * 90
        for s in (-1, 1):
            Z = np.linspace(-1.33, 0.62, 7)
            for off in (3.5, 7.0):
                an = math.radians(a0 + 45 + s * off * 1.0)
                rr = rz(Z) + 0.012
                out.append(tube(np.stack([rr * math.cos(an), rr * math.sin(an), Z], 1), 0.024, 3, mat='bronze'))
        for i in range(3):
            for j in range(3):
                an, z = a0 + (i - 1) * 21, -0.12 + j * 0.27
                M.append(R('Z', an) @ T(float(rz(z)) - 0.01, 0, z) @ R('Y', 88))
    out.append(many(boss, np.array(M)))
    # Striking lotus, front and back.
    for an in (270, 90, 0, 180):
        q = [lathe([(0.10, 0), (0.10, 0.04), (0.07, 0.07), (0, 0.08)], 14, 'bronze')]
        pet = extrude([(-0.05, 0.11), (-0.085, 0.19), (0, 0.29), (0.085, 0.19), (0.05, 0.11)], 0.06, 0.02, 'bronze')
        q.append(many(pet, np.array([R('Z', 45 * i) for i in range(8)])))
        out.append(join(q).move(0, 0, 0).rot('Y', 90).move(float(rz(-0.86)) + 0.01, 0, -0.86).rot('Z', an))
    # Pulao, the dragon that screams: two heads, one arched back.
    P = spline([(-0.52, 0, 1.13), (-0.60, 0, 1.45), (-0.46, 0, 1.92), (0, 0, 2.18), (0.46, 0, 1.92), (0.60, 0, 1.45), (0.52, 0, 1.13)], 40)
    t = np.linspace(-1, 1, 40)
    out.append(tube(P, 0.15 - 0.03 * t ** 2, 12, mat='bronze'))
    fin = [P[i] for i in range(4, 36, 3)]
    for i in range(3, 37, 3):
        d = P[i] - np.array([0, 0, 1.35])
        d /= np.linalg.norm(d)
        out.append(lathe([(0.07, 0), (0.05, 0.10), (0, 0.24)], 6, 'bronze').scale(1, 0.5, 1).xf(frame_to(P[i] + d * 0.10, d)))
    h = Relief(0.86, 0.80, 0.012)
    taotie(h, 0, 0, 0.30, 0.12)
    for s in (-1, 1):
        for y in (-1, 1):
            f = h.part(450, 'bronze', mask=blur((h.H > 0.006).astype(float), 1) > 0.4).rot('X', 90).scale(0.75)
            f.move(0, -0.16, 0)
            if y > 0:
                f.rot('Z', 180)
            out.append(f.move(s * 0.55, 0, 1.38))
        for c in (-1, 1):
            out.append(tube(spline([(s * 0.52, c * 0.14, 1.22), (s * 0.74, c * 0.24, 1.18), (s * 0.80, c * 0.22, 1.06)], 8), [0.08, 0.07, 0.06, 0.06, 0.05, 0.05, 0.04, 0.03], 7, mat='bronze'))
    p = join(out)
    # A hoop of iron through its back.
    old_bronze(p, 21, 0.80, 0.0, 1.25)
    c = np.linspace(0, 2 * math.pi, 22)
    hoop = tube(np.stack([0 * c, np.cos(c) * 0.24, 2.14 + np.sin(c) * 0.24], 1), 0.05, 8, caps=False, mat='iron')
    clap = join([tube([(0, 0, 0.9), (0.06, 0, -1.6)], 0.035, 6, mat='iron'), lathe([(0, -2.25), (0.13, -2.18), (0.20, -2.0), (0.14, -1.82), (0.05, -1.66)], 14, 'iron').move(0.06, 0, 0)])
    # A seam of gilding: the prayer cast in its lower field.
    strip_ = []
    for f in (0, 3):
        for i, ch in enumerate('日月神教'):
            t = glyph_solid(ch, 0.17, 0.014, GOLD, 0.006, plain=True)
            q = t.v.copy()
            z = -0.56 - i * 0.205
            an = math.radians(270 + 45 + f * 90) + q[:, 0] / 0.93
            rr = rz(z + q[:, 1]) + 0.012 + q[:, 2]
            t.v = np.stack([rr * np.cos(an), rr * np.sin(an), z + q[:, 1]], 1)
            strip_.append(t)
    ts = tassel(0.75, 0.10, 5).move(0.06, 0, -2.14)
    return [(p, 'bell', 45), (join([hoop, clap]), 'bell.iron', 45), (join(strip_), 'bell.text', 40), (ts, 'cloth.bell', 60)]


def written(ch, size, mat, bold=0.0, longest=0.22):
    """One character as brush ink: flat, standing in x-z, facing -y, cut finely enough to lie on a bent sheet."""
    v, t = glyph_tris(ch, size, bold=bold)
    _, first, inv = np.unique(np.round(v[:, :2], 4), axis=0, return_index=True, return_inverse=True)
    v, t = v[first], inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    # Ink is matt: black lacquer would mirror the fire and vanish on the lit cane.
    p = refine(Part(np.c_[v[:, 0], np.zeros(len(v)), v[:, 1]], t, None, 'cloth_white' if mat == 'ink' else mat), longest)
    f = p.f[:, :3]
    s = np.cross(p.v[f[:, 1]] - p.v[f[:, 0]], p.v[f[:, 2]] - p.v[f[:, 0]])[:, 1] > 0
    p.f[s, :3] = p.f[s][:, [2, 1, 0]]
    return p.dye((0.07, 0.065, 0.065)) if mat == 'ink' else p


def script(rows, size, g, mat='lacquer_black', depth=0.004):
    """Handwriting from a distance: strokes that sit like characters in a column. Runs down from the origin, faces -y."""
    out = []
    for i in range(rows):
        z = -(i + 0.5) * size * 1.12
        for _ in range(int(g.integers(3, 6))):
            hz = g.random() < 0.55
            w, h = (size * g.uniform(0.5, 0.9), size * 0.17) if hz else (size * 0.17, size * g.uniform(0.4, 0.9))
            x, y = g.uniform(-0.14, 0.14) * size, g.uniform(-0.36, 0.36) * size if hz else g.uniform(-0.12, 0.12) * size
            if not hz:
                x = g.uniform(-0.36, 0.36) * size
            a = g.normal(0, 0.10) + (0.5 * g.choice([-1, 0, 0, 1]) if not hz else 0.06)
            c_, s_ = math.cos(a), math.sin(a)
            q = np.array([(-w / 2, -h / 2), (w / 2, -h / 2 * 0.7), (w / 2, h / 2), (-w / 2, h / 2 * 0.8)])
            q = np.stack([q[:, 0] * c_ - q[:, 1] * s_ + x, q[:, 0] * s_ + q[:, 1] * c_ + y + z], 1)
            out.append(Part(np.c_[q[:, 0], np.full(4, -depth), q[:, 1]], [[0, 1, 2, 3]], None, mat))
    return join(out)


# ================================================================ 4 竹简, the bamboo slips
def bamboo_slips():
    g = rng(31)
    w, Hh = 0.205, 3.5
    # The line it stands along, seen from above: two rolls and a page held open between them.
    pts = []

    def roll(c, r0, r1, a0, turns, n):
        a = np.linspace(0, turns * 2 * math.pi, n)
        rr = r0 + (r1 - r0) * np.linspace(0, 1, n)
        return np.stack([c[0] + rr * np.cos(a0 + a), c[1] + rr * np.sin(a0 + a)], 1)
    left = roll((-1.98, 0.30), 0.12, 0.42, 0.0, 1.75, 90)
    right = roll((2.02, 0.32), 0.12, 0.36, math.pi, -1.75, 90)
    mid_ = spline([left[-1], (-1.0, 0.02), (0.0, 0.16), (1.0, 0.04), right[-1]], 60)
    line = np.concatenate([left, mid_[1:-1], right[::-1]])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    n = int(L[-1] / (w + 0.012))
    slips, text, glow, cords = [], [], [], []
    base = [box((w, 0.052, Hh), 0.012, seg=(1, 1, 5), mat='bamboo', inset=0.0) for _ in range(1)][0]
    bow = 0.07
    lift = lambda x: 0.10 * np.sin(x * 0.9)
    ends = {z: [] for z in (-1.35, -0.05, 1.25)}
    for i in range(n):
        s = (i + 0.5) * L[-1] / n
        c = np.array([np.interp(s, L, line[:, 0]), np.interp(s, L, line[:, 1])])
        d = np.array([np.interp(s + 0.03, L, line[:, 0]) - np.interp(s - 0.03, L, line[:, 0]), np.interp(s + 0.03, L, line[:, 1]) - np.interp(s - 0.03, L, line[:, 1])])
        yaw = math.degrees(math.atan2(d[1], d[0]))
        dz = g.normal(0, 0.028)
        M = T(c[0], c[1], dz + lift(c[0]) * 0.4) @ R('Z', yaw) @ R('Y', g.normal(0, 0.5))
        p = base.copy()
        p.v[:, 0] += 0.010 * np.sin(p.v[:, 2] * 1.3 + i)
        # Nodes of the cane, all at about one height, and age.
        p.v[:, 1] -= 0.010 * np.exp(-((p.v[:, 2] - 0.55 - g.normal(0, 0.05)) / 0.05) ** 2)
        k = np.clip(g.normal(1.0, 0.13), 0.65, 1.35)
        z01 = np.abs(p.v[:, 2]) / (Hh / 2)
        p.dye(np.array([1.45, 1.36, 1.15]) * k)
        p.c = p.c * (1 - 0.45 * smooth(0.8, 1.0, z01))[:, None]
        if g.random() < 0.10:
            p = cut(p, [((0, 0, Hh / 2 - g.uniform(0.15, 0.5)), (g.uniform(-0.5, 0.5), 0, 1))])
            p.dye(np.array([1.45, 1.36, 1.15]) * k)
        slips.append(p.xf(M))
        for z in ends:
            ends[z].append((M @ np.array([0, 0, z, 1]))[:3])
    for z, q in ends.items():
        q = np.array(q)
        for s in (-1, 1):
            nr = np.gradient(q, axis=0)
            nr = np.stack([nr[:, 1], -nr[:, 0], 0 * nr[:, 0]], 1)
            nr /= np.linalg.norm(nr, axis=1, keepdims=True)
            wv = np.where(np.arange(len(q)) % 2, 1, 0.85)[:, None]
            cords.append(tube(q + nr * 0.040 * s * wv + np.array([0, 0, 0.018 * s]), 0.025, 3, mat='rope'))
    e = ends[-0.05][-1]
    cords.append(tube(spline([e, e + [0.15, -0.05, -0.5], e + [0.05, -0.1, -1.3], e + [0.2, 0, -2.1]], 14), 0.02, 5, mat='rope'))
    c = join(cords).dye((0.85, 0.35, 0.28))
    # 因材施教, teach each by his gift: four words over the open page, from the right, large enough for the visitor at the stop.
    front = lambda x: np.interp(x, mid_[1:-1, 0], mid_[1:-1, 1])
    for ch, x, z in (('因', 0.70, 0.74), ('材', 0.70, -0.62), ('施', -0.70, 0.74), ('教', -0.70, -0.62)):
        q = written(ch, 1.18, 'glyph_gold' if ch == '教' else 'ink', 0.026)
        v = q.v + [x, 0, z]
        q.v = np.stack([v[:, 0], front(v[:, 0]) - 0.058, v[:, 2] + 0.10 * np.sin(v[:, 0] * 0.9) * 0.4], 1)
        (glow if ch == '教' else text).append(q)
    return [(join(slips), 'slips', 40), (join(text), 'slips.text', 40), (join(glow), 'slips.glow', 40), (c, 'slips.cord', 60)]


# ================================================================ 5 引路灯, the lotus lamp
def petal(L, W, rise, curl, mat, thick=0.045, nu=7, nv=9, edge='gilt'):
    """A lotus petal from its root at the origin along +x, cupped, its tip turned up."""
    u, v = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv), indexing='ij')
    half = W / 2 * np.sin(np.clip(v * 0.93 + 0.07, 0, 1) ** 0.8 * math.pi) ** 0.62 * (1 - 0.10 * v)
    half = np.where(v > 0.98, 0.02, half)
    x = L * v
    y = u * half
    z = rise * v ** 1.6 + curl * v ** 5 + 0.34 * W * (u ** 2) * np.sin(v * math.pi) ** 0.8 * 0.9
    ridge = 0.018 * np.cos(u * 9) * np.sin(v * math.pi)
    top = np.stack([x, y, z + ridge], -1)
    ids = np.arange(u.size).reshape(u.shape)
    a = Part(top.reshape(-1, 3), quads(ids), None, mat)
    if face_normals(a.v, a.f)[:, 2].sum() < 0:
        a.flip()
    b = a.copy()
    b.v = b.v - np.array([0, 0, thick])
    b.flip()
    rim = np.concatenate([top[0], top[1:-1, -1], top[-1][::-1]]) - np.array([0, 0, thick / 2])
    e = tube(rim, thick * 0.66, 3, mat=edge)
    return join([a, b, e])


def lotus_lamp():
    out, lit = [], []
    g = rng(55)
    for n, L, W, rise, curl, z, ph, mat in ((9, 2.75, 1.70, 0.10, 0.62, -0.42, 0, 'verdigris'), (8, 2.15, 1.45, 0.75, 0.40, -0.34, 20, 'verdigris'), (7, 1.50, 1.12, 1.05, 0.10, -0.24, 5, 'paper_lit'), (5, 0.95, 0.82, 1.12, -0.12, -0.15, 30, 'paper_lit')):
        for i in range(n):
            p = petal(L * g.uniform(0.94, 1.05), W, rise * g.uniform(0.85, 1.15), curl * g.uniform(0.7, 1.2), mat)
            if mat == 'paper_lit':
                t = np.clip(p.v[:, 0] / L, 0, 1)
                p.m[:, 2] = np.clip(0.10 + 0.75 * t ** 1.3 + 0.15 * noise(p.v * 4 + i, 3), 0, 0.95)
                p.dye((1.15, 0.86, 0.62))
            else:
                p.dye(np.clip(g.normal(1.0, 0.1), 0.7, 1.3))
                p.bare(fbm(p.v * 1.7 + i * 3, 3, 3) > 0.35)
            q = p.rot('Z', ph + i * 360 / n + g.normal(0, 2)).move(0, 0, z)
            (lit if mat == 'paper_lit' else out).append(q)
    # The seed head with its oil, and the little flame it feeds.
    pod = lathe([(0.10, -0.62), (0.36, -0.40), (0.52, 0.05), (0.60, 0.32), (0.56, 0.38), (0.0, 0.40)], 24, 'gilt')
    seeds = many(lathe([(0.055, 0), (0.05, 0.04), (0, 0.055)], 7, 'bronze'), np.array([T(0.36 * math.cos(a), 0.36 * math.sin(a), 0.38) for a in np.arange(9) * 0.698]))
    fl = lathe([(0.0, 0.36), (0.13, 0.46), (0.19, 0.66), (0.14, 0.92), (0.05, 1.20), (0, 1.42)], 12, 'ember').dye((1.0, 1.5, 1.8))
    fl.v[:, 0] += 0.05 * np.sin(fl.v[:, 2] * 5)
    # Leaf below, stem of twisted bronze, a foot of small bells.
    leaf_ = lathe([(0.0, -0.66), (0.9, -0.62), (1.7, -0.52), (2.15, -0.62), (2.2, -0.60), (1.7, -0.47), (0.9, -0.56), (0, -0.60)], 60, 'verdigris', lambda a, i: 1 + 0.07 * np.cos(a * 5 + 1) + 0.03 * np.cos(a * 11))
    a = np.arctan2(leaf_.v[:, 1], leaf_.v[:, 0])
    rr = np.hypot(leaf_.v[:, 0], leaf_.v[:, 1])
    leaf_.v[:, 2] += 0.14 * np.cos(a * 5 + 1) * smooth(0.8, 2.2, rr)
    leaf_.dye((0.75, 0.9, 0.85))
    stem = lathe([(0.02, -1.40), (0.09, -1.34), (0.13, -1.22), (0.07, -1.12), (0.08, -0.95), (0.17, -0.86), (0.10, -0.74), (0.20, -0.62)], 14, 'gilt')
    bells = []
    for i in range(9):
        a = i * 2 * math.pi / 9
        x, y = 2.55 * math.cos(a), 2.55 * math.sin(a)
        bells.append(join([tube([(x, y, 0.02), (x, y, -0.42)], 0.012, 4, mat='iron'), lathe([(0.10, -0.66), (0.085, -0.58), (0.06, -0.46), (0.02, -0.41)], 10, 'gilt').move(x, y, 0)]))
    return [(join(out), 'lotus', 50), (join(lit), 'lotus.lit', 60), (join([pod, seeds, stem, leaf_] + bells), 'lotus.pod', 45), (fl, 'lotus.flame', 60)]


# ================================================================ 6 神笔, the magic brush
def magic_brush():
    g = rng(66)
    # The brush stands along z, tip down, before it is laid over.
    k = 40
    hair = lathe([(0.0, -2.62), (0.02, -2.50), (0.075, -2.30), (0.16, -2.02), (0.245, -1.70), (0.285, -1.42), (0.27, -1.18), (0.225, -1.0), (0.20, -0.94)], k, 'cloth_white', lambda a, i: 1 + 0.035 * np.cos(a * 13 + i * 0.35) * (1 < i < 8))
    hair.v[:, 0] += 0.20 * smooth(-1.7, -2.62, hair.v[:, 2]) ** 1.5
    ink = smooth(-1.42, -1.75, hair.v[:, 2] + 0.10 * noise(np.c_[np.arctan2(hair.v[:, 1], hair.v[:, 0]) * 3, hair.v[:, 2] * 0, hair.v[:, 2] * 0], 4))
    hair.c = (1 - ink)[:, None] * np.array([1.25, 1.12, 0.92]) + ink[:, None] * np.array([0.05, 0.05, 0.06])
    ferr = lathe([(0.20, -1.02), (0.255, -1.0), (0.27, -0.92), (0.24, -0.86), (0.225, -0.60), (0.25, -0.54), (0.25, -0.46), (0.21, -0.40)], 28, 'gilt')
    stick = lathe([(0.185, -0.42), (0.175, 0.2), (0.17, 1.0), (0.165, 1.72)], 24, 'timber_red')
    stick.v[:, :2] *= (1 + 0.02 * noise(stick.v * 2, 3))[:, None]
    dr = []
    for ph in (0, 2.1, 4.2):  # a gold vine wound round it
        t = np.linspace(0, 1, 60)
        a = ph + t * 4.4 * math.pi
        dr.append(tube(np.stack([np.cos(a) * 0.186, np.sin(a) * 0.186, -0.30 + 1.95 * t], 1), 0.016, 5, mat='gilt'))
    cap = lathe([(0.17, 1.66), (0.215, 1.70), (0.215, 1.80), (0.17, 1.84), (0.18, 1.92), (0.11, 2.02), (0.05, 2.05), (0, 2.06)], 20, 'jade').dye(JADE)
    lp = tube(np.stack([np.cos(np.linspace(0, 6.283, 16)) * 0.10, 0 * np.linspace(0, 1, 16), 2.14 + np.sin(np.linspace(0, 6.283, 16)) * 0.10], 1), 0.018, 5, caps=False, mat='rope').dye((0.9, 0.2, 0.15))
    brush = join([ferr, stick, cap, lp] + dr)
    B = T(0.52, -0.62, 0.62) @ R('Y', 47) @ R('X', 16)
    # The sheet it writes on: a hand scroll that has rolled itself open in the air.
    W, Hs = 4.3, 1.62

    def lay(x, z, off=0.0):
        t = x / (W / 2)
        y = 0.38 * t ** 2 + 0.06 * np.sin(x * 2.1 + 0.6)
        zz = z + 0.13 * np.sin(x * 1.25 + 0.4)
        yy = y - 0.35 * (z / Hs) - off
        return np.stack([x, yy, zz], -1)
    U, V = np.meshgrid(np.linspace(-W / 2, W / 2, 41), np.linspace(-Hs / 2, Hs / 2, 9), indexing='ij')
    P = lay(U, V)
    sheet = Part(P.reshape(-1, 3), quads(np.arange(U.size).reshape(U.shape)), None, 'old_paper')
    if face_normals(sheet.v, sheet.f)[:, 1].sum() > 0:
        sheet.flip()
    st = fbm(np.stack([U * 0.9, V * 0.9, U * 0], -1).reshape(-1, 3), 4, 9)
    e = np.minimum(Hs / 2 - np.abs(V), 0.4).reshape(-1)
    sheet.c = np.clip((1.55 + 0.5 * st) * (0.6 + 0.4 * smooth(0, 0.25, e)), 0.3, 2)[:, None] * np.array([1.0, 0.95, 0.86])
    sheet = both_faces(sheet, 0.02)
    bands = []
    for s in (-1, 1):  # silk borders
        z0, z1 = sorted((s * Hs / 2, s * (Hs / 2 - 0.12)))
        u = np.linspace(-W / 2, W / 2, 41)
        q = np.stack([lay(u, np.full(41, z0), 0.008), lay(u, np.full(41, z1), 0.008)])
        b = Part(q.reshape(-1, 3), quads(np.arange(82).reshape(2, 41)), None, 'cloth_blue')
        if face_normals(b.v, b.f)[:, 1].sum() > 0:
            b.flip()
        bands.append(b)
    rollers = []
    for s in (-1, 1):
        c = lay(np.array([s * W / 2]), np.array([0.0]))[0] + np.array([s * 0.12, 0.02, 0])
        ax = lay(np.array([s * W / 2]), np.array([1.0]))[0] - lay(np.array([s * W / 2]), np.array([0.0]))[0]
        m = frame_to(c, ax)
        rollers.append(join([lathe([(0.17, -Hs / 2), (0.175, 0), (0.17, Hs / 2)], 18, 'old_paper').dye(1.2),
                             lathe([(0.0, -Hs / 2 - 0.24), (0.07, -Hs / 2 - 0.23), (0.12, -Hs / 2 - 0.16), (0.07, -Hs / 2 - 0.08), (0.08, -Hs / 2)], 14, 'jade'),
                             lathe([(0.08, Hs / 2), (0.07, Hs / 2 + 0.08), (0.12, Hs / 2 + 0.16), (0.07, Hs / 2 + 0.23), (0, Hs / 2 + 0.24)], 14, 'jade')]).xf(m))
    # What it has written so far, right to left, in columns.
    txt, new = [], []
    # 言為心聲, speech is the voice of the heart: four words from the right, the last one still wet with light.
    for i, ch in enumerate('言為心聲'):
        q = written(ch, 0.92, 'ink' if i < 3 else 'glyph_amber', 0.018)
        q.v = lay(q.v[:, 0] + 1.50 - i * 0.96, q.v[:, 2] + 0.02, 0.030)
        (txt if i < 3 else new).append(q)
    sl = glyph_solid('宝', 0.27, 0.0, 'cloth_red', 0.012)
    fr_ = [((0, 0.19), (0.42, 0.035)), ((0, -0.19), (0.42, 0.035)), ((0.19, 0), (0.035, 0.40)), ((-0.19, 0), (0.035, 0.40))]
    seal = [sl] + [Part([(x - w / 2, y - h / 2, 0), (x + w / 2, y - h / 2, 0), (x + w / 2, y + h / 2, 0), (x - w / 2, y + h / 2, 0)], [[0, 1, 2, 3]], None, 'cloth_red') for (x, y), (w, h) in fr_]
    seal = join(seal)
    seal.v = lay(seal.v[:, 0] * 0.8 - 1.96, seal.v[:, 1] * 0.8 - 0.46, 0.030)
    seal.dye((1.8, 0.9, 0.8))
    paper = join([sheet] + rollers)
    low = T(0, 0.35, -0.72)
    ts = tassel(0.8, 0.09, 8).xf(T(*(B @ np.array([0, 0, 2.25, 1]))[:3]))
    for p in (paper,):
        p.xf(low)
    tx = join(txt + [seal] + bands).xf(low)
    nw = join(new).xf(low)
    return [(brush.xf(B), 'brush', 45), (hair.xf(B), 'cloth.brush.hair', 60), (paper, 'brush.scroll', 50), (tx, 'brush.text', 50), (nw, 'brush.new', 50), (ts, 'cloth.brush.tassel', 60)]


def refine_none(p):
    return p


# ================================================================ 7 蟠桃, the peaches of immortality
def peach(R_, seed, n=30, k=22):
    """A peach: a round body with a deep seam on one side and a point at the top."""
    th = np.linspace(0.02, math.pi - 0.01, k)[:, None]
    ph = np.arange(n)[None] * 2 * math.pi / n
    r = np.ones((k, n))
    lat = np.cos(th)
    seam = np.exp(-(np.angle(np.exp(1j * ph)) / 0.20) ** 2)
    r = r * (1 - 0.13 * seam * np.sin(th) ** 0.7) * (1 + 0.05 * np.exp(-(np.angle(np.exp(1j * ph)) / 0.62) ** 2))
    r = r * (1 + 0.30 * np.exp(-(th / 0.30) ** 1.4))
    r = r * (1 - 0.16 * np.exp(-((math.pi - th) / 0.34) ** 2))
    x = r * np.sin(th) * np.cos(ph)
    y = r * np.sin(th) * np.sin(ph)
    z = r * lat * 0.95
    x = x + 0.10 * np.exp(-(th / 0.35) ** 2)
    V = np.stack([x, y, z], -1).reshape(-1, 3) * R_
    ids = np.arange(k * n).reshape(k, n)[:, np.arange(n + 1) % n]
    p = Part(V, quads(ids), None, 'jade')
    if np.sum(face_normals(p.v, p.f) * p.v[p.f[:, 0]]) < 0:
        p.flip()
    hi = np.clip(0.5 + 0.55 * V[:, 2] / R_ + 0.35 * fbm(V / R_ * 1.3 + seed, 3, seed), 0, 1)
    p.c = BLUSH(hi)
    p.c = p.c * (1 - 0.35 * np.repeat(seam, k, 0).reshape(-1)[:, None])
    return p


def BLUSH(t):
    a, b = np.array(PEACH_LOW), np.array(PEACH_HIGH)
    return a * (1 - t[:, None]) + b * t[:, None]


PEACH_LOW, PEACH_HIGH = (2.0, 0.84, 0.85), (2.0, 0.30, 0.55)


def leaf(L, W, bend, seed, mat='verdigris'):
    u, v = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(0, 1, 10), indexing='ij')
    half = W / 2 * np.sin(v ** 0.85 * math.pi) ** 0.8 * (1 + 0.05 * np.cos(v * 40)) + 0.004
    z = bend * v ** 2 * L - 0.25 * W * np.abs(u) * -1 * np.sin(v * math.pi)
    P = np.stack([v * L, u * half, z], -1)
    p = Part(P.reshape(-1, 3), quads(np.arange(50).reshape(5, 10)), None, mat)
    if face_normals(p.v, p.f)[:, 2].sum() < 0:
        p.flip()
    b = p.copy().flip()
    b.v[:, 2] -= 0.02
    vein = tube(np.stack([np.linspace(0, L, 8), 0 * np.linspace(0, 1, 8), bend * np.linspace(0, 1, 8) ** 2 * L + 0.012], 1), np.linspace(0.028, 0.008, 8), 5, mat=mat)
    return join([p, b, vein])


def peaches():
    g = rng(77)
    tray = lathe([(0.0, -1.62), (1.15, -1.62), (1.22, -1.54), (1.05, -1.40), (0.62, -1.22), (0.44, -0.98), (0.50, -0.90), (0.62, -0.86), (1.6, -0.80), (2.35, -0.66), (2.62, -0.42), (2.74, -0.40), (2.78, -0.33), (2.70, -0.28), (2.52, -0.34), (2.2, -0.52), (1.4, -0.62), (0, -0.66)], 72, 'bronze',
                 lambda a, i: 1 + (0.035 * np.abs(np.cos(a * 6)) if 9 <= i <= 15 else 0))
    pierce = many(lathe([(0.10, 0), (0.10, 0.03), (0.06, 0.05), (0, 0.055)], 10, 'bronze'), np.array([R('Z', a) @ T(2.02, 0, -0.76) @ R('Y', 160) for a in range(0, 360, 20)]))
    b = join([tray, pierce])
    old_bronze(b, 8, 0.55, 0.0, 1.2)
    fr = []
    spots = [((-1.02, -0.72, 0.42), 1.12, (12, -14, -70)), ((1.05, -0.62, 0.40), 1.08, (10, 16, -120)), ((0.05, 1.02, 0.42), 1.10, (-14, 5, 80)), ((0.02, -0.10, 1.72), 1.02, (6, 8, -95))]
    for i, (p, R_, (rx, ry, rz)) in enumerate(spots):
        q = peach(R_, i + 3).rot('Z', rz).rot('X', rx).rot('Y', ry)
        fr.append(q.move(*p))
    lv = []
    for (x, y, z, yaw, pit, L, W, bend) in ((-1.0, -0.7, -0.45, 200, -18, 1.9, 0.72, 0.18), (1.05, -0.8, -0.45, -35, -14, 1.8, 0.70, 0.15), (0.0, -1.0, -0.42, -95, -6, 1.7, 0.68, 0.05), (-0.5, 0.2, 1.05, 160, 8, 1.7, 0.62, -0.10), (0.45, 0.1, 1.05, 12, 14, 1.65, 0.60, -0.12), (0.1, 0.5, 2.1, 60, 30, 1.2, 0.46, -0.2), (0.6, -1.0, -0.40, -65, -10, 1.6, 0.6, 0.1), (-0.55, -1.0, -0.42, -130, -8, 1.7, 0.62, 0.1)):
        lv.append(leaf(L, W, bend, 1).rot('Y', -pit).rot('Z', yaw).move(x, y, z))
    lv = join(lv).paint('jade').dye((0.55, 0.85, 0.45))
    tw = tube(spline([(0.02, 0.15, 2.55), (0.12, 0.25, 2.75), (0.40, 0.35, 2.92)], 8), [0.05, 0.05, 0.045, 0.04, 0.04, 0.045, 0.05, 0.06], 7, mat='bark_old')
    return [(b, 'peach.tray', 45), (join(fr), 'peach.fruit', 80), (lv, 'peach.leaves', 50)]


# ================================================================ 8 念珠, the prayer beads
def prayer_beads():
    g = rng(88)
    n = 21
    a = np.linspace(-math.pi / 2 + 0.16, 1.5 * math.pi - 0.16, n)
    out, jade_, cord = [], [], []
    P = np.stack([np.cos(a) * 1.30 * (1 + 0.10 * np.sin(a)), 0.10 * np.sin(a * 2 + 0.6), 0.62 + np.sin(a) * 1.55], 1)
    for i, p in enumerate(P):
        t = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]
        j = i in (5, 15)
        r = 0.215 * g.uniform(0.96, 1.04) if not j else 0.225
        b = lathe([(0.045, -0.92 * r), (0.62 * r, -0.80 * r), (0.93 * r, -0.42 * r), (r, 0), (0.93 * r, 0.42 * r), (0.62 * r, 0.80 * r), (0.045, 0.92 * r)], 18, 'jade' if j else 'timber_dark', None)
        if not j:
            # Turned grooves, and a hundred years of fingers.
            groove = lathe([(r * 0.985, -0.035), (r * 1.045, -0.02), (r * 1.045, 0.02), (r * 0.985, 0.035)], 18, 'timber_dark')
            b = join([b, groove])
            b.dye(np.array([1.25, 0.72, 0.45]) * g.uniform(0.75, 1.15))
        else:
            b.dye(JADE)
        (jade_ if j else out).append(b.xf(frame_to(p, t)))
    gur = np.array([0.0, 0.0, -1.10])
    loop = np.concatenate([[gur + [0, 0, 0.25]], P, [gur + [0, 0, 0.25]]])
    cord.append(tube(loop, 0.028, 6, mat='rope').dye((0.9, 0.22, 0.16)))
    gd = lathe([(0.05, -0.36), (0.16, -0.33), (0.20, -0.24), (0.13, -0.17), (0.24, -0.02), (0.27, 0.10), (0.22, 0.24), (0.11, 0.32), (0.06, 0.36)], 22, 'gilt', lambda b, i: 1 + 0.06 * np.abs(np.cos(b * 5)) * (4 <= i <= 6)).move(*gur)
    ts = tassel(1.05, 0.15, 6).move(0, 0, -1.44)
    ts2 = [tassel(0.55, 0.07, 9).move(s * 0.20, 0.02, -1.30) for s in (-1, 1)]
    return [(join(out), 'beads', 60), (join(jade_ + [gd] + cord), 'beads.guru', 50), (join([ts] + ts2), 'cloth.beads', 60)]


# ================================================================ 9 和氏璧, the jade disc
def jade_disc():
    R0, r0, tk = 1.62, 0.40, 0.20
    px = 0.0135
    d = Relief(2 * R0 + 0.04, 2 * R0 + 0.04, px)
    X, Y = d.grid()
    rho = np.hypot(X, Y)
    H = np.full(X.shape, 0.0)
    # Rows of grain, each a small curled sprout.
    s = 0.205
    for j in range(-9, 10):
        for i in range(-9, 10):
            x, y = (i + 0.5 * (j % 2)) * s, j * s * 0.866
            q = math.hypot(x, y)
            if r0 + 0.17 < q < R0 - 0.20:
                d.stroke([(x, y), (x + 0.02, y + 0.012)], 0.066, 0.052)
                d.stroke(spline([(x + 0.03, y + 0.03), (x + 0.075, y + 0.045), (x + 0.085, y + 0.0)], 6), [0.026, 0.022, 0.008], 0.030)
    for q, w, h in ((R0 - 0.075, 0.075, 0.055), (r0 + 0.065, 0.065, 0.055)):
        an = np.linspace(0, 2 * math.pi, 160)
        d.stroke(np.stack([np.cos(an) * q, np.sin(an) * q], 1), w, h)
    H = d.H + 0.004 * fbm(np.stack([X * 2, Y * 2, X * 0], -1), 3, 4)
    d.H = H
    # One corner was lost and made good in gold.
    ang = np.arctan2(Y, X)
    lost = (X * math.cos(-0.72) + Y * math.sin(-0.72)) > 1.18 + 0.05 * np.sin(Y * 9) + 0.03 * np.sin(X * 17)
    keep = (rho < R0 - 0.004) & (rho > r0 + 0.004)
    faces = []
    for m, mat, tris in ((keep & ~lost, 'jade', 3600), (keep & blur(lost.astype(float), 1.2).__gt__(0.35), 'gilt', 700)):
        f = d.part(tris, mat, mask=m)
        f.move(0, 0, tk / 2 - (0.0 if mat == 'jade' else 0.006))
        if mat == 'jade':
            v = fbm(np.c_[f.v[:, :2] * 0.8, f.v[:, 0] * 0 + 2], 4, 6)
            rust = smooth(0.30, 0.55, fbm(np.c_[f.v[:, :2] * 1.3, f.v[:, 0] * 0 + 8], 4, 12))
            f.c = np.clip((1.25 + 0.5 * v)[:, None] * (JADE * 0.85 * (1 - rust[:, None]) + np.array([1.7, 0.50, 0.55]) * rust[:, None]), 0.1, 2)
        faces.append(f)
    front = join(faces)
    back = lathe([(r0, tk / 2 + 0.03), (r0 + 0.12, tk / 2 + 0.05), (R0 - 0.12, tk / 2 + 0.05), (R0, tk / 2 + 0.03)], 48, 'jade').dye(JADE).rot('X', 180)
    rim = lathe([(R0 - 0.012, -tk / 2 - 0.02), (R0, -tk / 2 + 0.03), (R0, tk / 2 - 0.03), (R0 - 0.012, tk / 2 + 0.02)], 72, 'jade').dye(JADE)
    hole = lathe([(r0 + 0.012, tk / 2 + 0.02), (r0, tk / 2 - 0.02), (r0, -tk / 2 + 0.02), (r0 + 0.012, -tk / 2 - 0.02)], 40, 'jade').dye(JADE)
    disc_ = join([front, back, rim, hole]).rot('X', 90)
    # A hairline runs on from the break, filled with gold.
    crack = spline([(1.05, -0.95), (0.72, -0.80), (0.60, -0.46), (0.36, -0.30)], 14)
    kr = [tube(np.c_[crack[:, 0], np.full(14, s_ * (tk / 2 + 0.045)), crack[:, 1]], np.linspace(0.030, 0.010, 14), 5, mat='gilt') for s_ in (-1, 1)]
    # Two dragons on top hold a pearl between them.
    c = Relief(2.7, 1.05, 0.0125)
    for s_ in (-1, 1):
        body = [(s_ * x, y) for x, y in ((1.22, -0.44), (1.08, -0.10), (0.72, -0.30), (0.52, 0.02), (0.72, 0.28), (0.40, 0.34), (0.22, 0.12))]
        dragon(c, body, 0.105, 0.10, 5 + (s_ > 0), face=s_, scales=(0.06, 0.010), claws=3)
    c.stroke([(0, -0.16), (0.001, -0.16)], 0.115, 0.12)
    c.stroke(spline([(-0.5, -0.46), (0, -0.36), (0.5, -0.46)], 20), 0.075, 0.08)
    crest = two_sided(c, 0.20, 3600, 'jade', None, 0.008)
    crest.c = np.clip(1.25 + 0.4 * fbm(crest.v * 1.2, 3, 3), 0.4, 1.9)[:, None] * JADE * 0.85
    crest.move(0, 0, R0 + 0.30)
    crest.v[:, 2] -= 0.17 * (crest.v[:, 0] / 1.2) ** 2
    cord = tube(spline([(0.0, -0.02, r0 - 0.03), (0.02, -0.16, 0.02), (0.0, -0.18, -R0 * 0.55), (0.0, -0.16, -R0 - 0.02), (0, 0, -R0 - 0.14)], 22), 0.030, 6, mat='cloth_red')
    knot = lathe([(0.03, -R0 - 0.38), (0.12, -R0 - 0.30), (0.12, -R0 - 0.20), (0.03, -R0 - 0.12)], 14, 'jade').dye(JADE)
    ts = tassel(0.72, 0.10, 4).move(0, 0, -R0 - 0.36)
    p = [(disc_, 'disc', 40), (join(kr + [knot]), 'disc.gold', 50), (crest, 'disc.crest', 45), (join([cord, ts]), 'cloth.disc', 60)]
    for q, _, _ in p:
        q.move(0, 0, 0.0)
    return p


# ================================================================ 10 纸鹤, the paper cranes
def paper_crane(flap=20.0, seed=0):
    """A folded crane, about 2.2 m from wing to wing, flying towards -y."""
    a = math.radians(flap)
    w, up = 1.12 * math.cos(a), 1.12 * math.sin(a)
    q = {
        'bf': (0, -0.42, 0.02), 'bb': (0, 0.42, 0.02), 'bt': (0, 0, 0.20), 'bl': (-0.13, 0, -0.03), 'br': (0.13, 0, -0.03), 'bd': (0, 0, -0.26),
        'n0l': (-0.055, -0.36, 0.05), 'n0r': (0.055, -0.36, 0.05), 'n1': (0, -1.05, 0.62), 'n1b': (0, -0.93, 0.66), 'h': (0, -1.36, 0.47),
        't0l': (-0.05, 0.36, 0.05), 't0r': (0.05, 0.36, 0.05), 't1': (0, 1.20, 0.62),
        'wlf': (-0.10, -0.33, 0.10), 'wlb': (-0.10, 0.33, 0.10), 'wrf': (0.10, -0.33, 0.10), 'wrb': (0.10, 0.33, 0.10),
        'wl': (-0.10 - w, 0.20, 0.10 + up), 'wr': (0.10 + w, 0.20, 0.10 + up),
        'wlm': (-0.10 - w * 0.55, -0.10, 0.12 + up * 0.50), 'wrm': (0.10 + w * 0.55, -0.10, 0.12 + up * 0.50),
        'wlk': (-0.10 - w * 0.50, 0.30, 0.07 + up * 0.46), 'wrk': (0.10 + w * 0.50, 0.30, 0.07 + up * 0.46),
    }
    names = list(q)
    V = np.array([q[n] for n in names]) * 1.02
    F = ['bf bl bd', 'bl bb bd', 'bf bd br', 'br bd bb', 'bf bt bl', 'bl bt bb', 'bf br bt', 'br bb bt',
         'n0l n1 n1b', 'n0r n1b n1', 'n0l bt n1b', 'n0r n1b bt', 'n1 h n1b', 'n1b h n1',
         't0l t1 bt', 't0r bt t1', 't0l bb t1', 't0r t1 bb',
         'wlf wlm wlk', 'wlf wlk wlb', 'wlm wl wlk', 'wrf wrk wrm', 'wrf wrb wrk', 'wrm wrk wr']
    f = [[names.index(x) for x in t.split()] for t in F]
    p = Part(V, f, None, 'old_paper')
    p.uv[:, :3] = p.v[p.f[:, :3]][..., :2]
    b = p.copy().flip()
    n = face_normals(p.v, p.f)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    # Every fold keeps a hard edge: each face owns its corners.
    out = []
    for z, s in ((p, 1), (b, -1)):
        tri = z.v[z.f[:, :3]].reshape(-1, 3)
        nn = np.repeat(face_normals(z.v, z.f), 3, 0)
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        t = Part(tri + nn * 0.008, np.arange(len(tri)).reshape(-1, 3), None, 'old_paper')
        t.uv[:, :3] = tri[t.f[:, :3]][..., :2]
        out.append(t)
    c = join(out)
    g = rng(seed)
    stain = fbm(c.v * 1.5 + seed * 5, 3, seed)
    c.c = np.clip((1.75 + 0.4 * stain), 0.6, 2)[:, None] * np.array([1.0, 0.97, 0.90])
    c.m[:, 2] = 0.75
    # Gilt and vermilion on the edges of the wings, as festival paper has; a red crown.
    trims = []
    for s in (-1, 1):
        a_, b_ = np.array(q['wlf' if s < 0 else 'wrf']) * 1.02, np.array(q['wl' if s < 0 else 'wr']) * 1.02
        m_ = np.array(q['wlm' if s < 0 else 'wrm']) * 1.02
        trims.append(tube([a_, m_, b_], [0.016, 0.016, 0.008], 5, mat='gilt'))
    trims.append(tube([np.array(q['n1']) * 1.02 + [0, 0.05, 0.01], np.array(q['h']) * 1.02], [0.05, 0.012], 5, mat='cloth_red').dye(1.6))
    # Its bundle: food for someone, tied in a cloth.
    s0 = np.array([0, -0.05, -0.26])
    bag = lathe([(0.0, -0.98), (0.16, -0.95), (0.235, -0.82), (0.20, -0.68), (0.07, -0.58), (0.11, -0.50), (0.05, -0.49)], 14, 'cloth_red', lambda t, i: 1 + 0.06 * np.cos(t * 6 + i)).move(0, -0.05, 0)
    bag.dye(np.array([(1.0, 0.8, 0.75), (0.62, 0.5, 0.5), (0.85, 1.1, 0.9)][seed % 3]))
    ear = [tube(spline([(0, -0.05, -0.56), (s * 0.12, -0.05, -0.46), (s * 0.19, -0.05, -0.52)], 6), [0.03, 0.035, 0.03, 0.025, 0.02, 0.01], 5, mat='cloth_red') for s in (-1, 1)]
    st = tube([s0, (0, -0.05, -0.56)], 0.012, 4, mat='rope')
    return [(c, 'crane', 5), (join(trims + [bag, st] + ear), 'crane.load', 50)]


def flock():
    """Where each crane is in the ring's plan axes round the hotspot's middle: (x, y, z, heading, bank, climb, size, group)."""
    return [(-1.75, -1.35, 0.35, -28, -16, 6, 1.30, 0), (1.55, -1.75, -0.35, 24, 14, 2, 1.22, 1), (0.10, 0.10, 1.20, -8, -6, 10, 1.25, 2),
            (2.35, 0.55, 0.75, 38, 18, 6, 0.95, 1), (-2.35, 0.95, -0.55, -50, -20, 0, 0.98, 0), (0.55, 1.95, -0.15, 12, 10, 4, 1.0, 2), (-0.20, -1.05, -1.25, 4, 8, -4, 0.92, 2)]


# ================================================================ 11 风火轮, the wind fire wheel
def fire_wheel():
    g = rng(111)
    out = []
    Rr = 1.52
    pr = [(Rr - 0.20, -0.17), (Rr - 0.10, -0.24), (Rr + 0.10, -0.24), (Rr + 0.20, -0.14), (Rr + 0.20, 0.14), (Rr + 0.10, 0.24), (Rr - 0.10, 0.24), (Rr - 0.20, 0.17), (Rr - 0.20, -0.17)]
    out.append(lathe(pr, 72, 'bronze'))
    for r_, z in ((Rr - 0.02, 0.245), (Rr - 0.02, -0.245)):
        out.append(many(lathe([(0.055, 0), (0.05, 0.035), (0.025, 0.055), (0, 0.06)], 8, 'gilt'), np.array([R('Z', a) @ T(r_, 0, abs(z)) if z > 0 else R('X', 180) @ R('Z', a) @ T(r_, 0, abs(z)) for a in np.arange(0, 360, 20)])))
    hub = lathe([(0, -0.34), (0.20, -0.33), (0.30, -0.25), (0.40, -0.20), (0.44, 0), (0.40, 0.20), (0.30, 0.25), (0.20, 0.33), (0, 0.34)], 30, 'gilt', lambda a, i: 1 + 0.05 * np.cos(a * 8) * (2 < i < 6))
    # Wind: six curling spokes that sweep one way.
    sp = []
    for k in range(6):
        t = np.linspace(0, 1, 18)
        a = t * 1.15
        rr = 0.36 + (Rr - 0.46) * t
        P = np.stack([rr * np.cos(a), rr * np.sin(a), 0 * t], 1)
        sp.append(sweep(P, [(-0.07, -0.05), (0.07, -0.05), (0.095, 0), (0.07, 0.05), (-0.07, 0.05), (-0.095, 0)], np.interp(t, [0, 0.5, 1], [1.5, 1.0, 1.35]), up=(0, 0, 1), mat='bronze').rot('Z', k * 60))
        c = np.linspace(0, 1, 20)
        aa = 2.0 + c * 7.2
        q = 0.24 * (1 - c) ** 0.8 + 0.03
        o = np.array([0.98 * math.cos(1.02), 0.98 * math.sin(1.02)])
        sp.append(tube(np.stack([o[0] + q * np.cos(aa), o[1] + q * np.sin(aa), 0 * c], 1), np.linspace(0.060, 0.045, 20), 7, mat='bronze').rot('Z', k * 60))
    out += [hub] + sp
    # Fire: tongues of gilded bronze, all licking the way it turns, red hot where they leave the rim.
    fl, hot = [], []
    n = 13
    for k in range(n):
        s = g.uniform(0.82, 1.18) * (1.12 if k % 2 else 0.86)
        b0 = [(-0.34, -0.06), (0.30, -0.08), (0.36, 0.16), (0.24, 0.40), (0.02, 0.60), (-0.34, 0.80), (-0.72, 0.84), (-0.46, 0.68), (-0.36, 0.52), (-0.50, 0.50), (-0.66, 0.56), (-0.52, 0.36), (-0.42, 0.16)]
        o_ = np.array(b0)
        o_ = spline(np.concatenate([o_, o_[:1]]), 34)[:-1]
        f = extrude(o_ * s, 0.19, 0.055, 'gilt')
        q = f.v.copy()
        z01 = np.clip(q[:, 1] / (0.8 * s), 0, 1)
        f.v[:, 2] *= 1 - 0.55 * z01
        a = -(q[:, 0]) / (Rr + 0.25)
        rr = Rr + 0.14 + q[:, 1]
        f.v[:, 0], f.v[:, 1] = rr * np.cos(math.pi / 2 + a), rr * np.sin(math.pi / 2 + a)
        f.v[:, 2] += 0.05 * g.normal() * z01
        c = np.clip(1.35 - 0.9 * z01, 0.4, 1.4)
        f.c = np.stack([c * 1.1, c * (0.92 - 0.25 * z01), c * (0.8 - 0.2 * z01)], 1)
        fl.append(f.rot('Z', k * 360 / n + g.normal(0, 3)))
        # A glowing vein in the middle of each tongue.
        t = np.linspace(0, 1, 9)
        vx, vy = (0.02 - 0.42 * t ** 1.6) * s, (0.02 + 0.62 * t) * s
        a = -vx / (Rr + 0.25)
        rr = Rr + 0.16 + vy
        for z in (-1, 1):
            h_ = tube(np.stack([rr * np.cos(math.pi / 2 + a), rr * np.sin(math.pi / 2 + a), z * (0.095 * (1 - 0.5 * t))], 1), np.interp(t, [0, 0.4, 1], [0.055, 0.045, 0.008]), 5, mat='ember')
            h_.c = np.clip(1.5 - 1.2 * t, 0.1, 2).repeat(5)[:, None][:len(h_.v)] * np.array([1.0, 1.0, 1.0]) if len(h_.v) == 45 else None
            hot.append(h_.rot('Z', k * 360 / n))
    ringh = [lathe([(Rr + 0.17, z - 0.025), (Rr + 0.225, z), (Rr + 0.17, z + 0.025)], 72, 'ember') for z in (-0.10, 0.10)]
    old = join(out)
    old_bronze(old, 14, 0.35, lambda v: 0.35 * (np.hypot(v[:, 0], v[:, 1]) > Rr - 0.1), 0.85)
    pcs = [(old, 'wheel', 45), (join(fl), 'wheel.fire', 40), (join(hot + ringh), 'wheel.hot', 60)]
    for p, _, _ in pcs:
        p.rot('X', 90)
    return pcs


# ================================================================ all in their places
relic('dispatchai', command_flag(), yaw=6, foot=(-0.95, 0, -2.38))
relic('talktuahbank', treasure_bowl(), yaw=0, pitch=16, foot=(0, 0, -1.25))
relic('sentinelai', alarm_bell(), yaw=20, foot=(0.06, 0, -2.1))
relic('adapted', bamboo_slips(), yaw=-6, pitch=6, foot=(1.95, 0.32, -1.72))
relic('soundsearch', lotus_lamp(), yaw=0, pitch=14, foot=(0, 0, -1.38))
relic('vocalyze', magic_brush(), yaw=4, foot=(-2.25, 0.75, -1.6))
relic('tft', peaches(), yaw=0, pitch=10, foot=(0, 0, -1.6), shift=(0, 0, -0.5))
relic('slugmeditate', prayer_beads(), yaw=22, foot=(0, 0, -1.4))
relic('splatnft', jade_disc(), yaw=-20, foot=(0, 0, -1.72))
relic('slugloop', fire_wheel(), yaw=26, foot=(0, 0, -1.76))
kinds = [paper_crane(f, i) for i, f in enumerate((34, 12, -8))]
at = np.array(META['swarmaid']['at'])
f0 = facing(at)
for i, (x, y, z, hd, bank, climb, sz, grp) in enumerate(flock()):
    M = T(*at) @ R('Z', f0) @ T(x, y, z) @ R('Z', hd + 38) @ R('X', -climb) @ R('Y', bank) @ S(sz)
    for part, name, angle in kinds[i % 3]:
        me = bpy.data.meshes.get(f'{name}{i % 3}') or kit.to_mesh(part, f'{name}{i % 3}', angle)
        C.put(me, name, M, mover=f'forge-swarmaid-{"abc"[grp]}')
        made.setdefault('swarmaid', []).append(f'forge-swarmaid-{"abc"[grp]}')
# Paper needs no chain: the cranes alone are free, high before the dark roof.

# The two that burn by themselves.
q = np.array(META['soundsearch']['at'])
C.lamp((q[0], q[1], q[2] + 0.9), 2.2, 8, 1.0, 0.5, 0.06)
C.fire((q[0], q[1], q[2] + 0.55), 0.5, 1.0, 'lamp')
q = np.array(META['slugloop']['at'])
C.lamp((q[0], q[1], q[2]), 1.2, 6, 0.8, 1.6, 0.08)
C.fire((q[0], q[1], q[2]), 4.4, 4.4, 'wheel')

# Boxes for the page: what each one really fills now.
bpy.context.view_layer.update()
boxes, movers = {}, {}
for o in kit.collection('relics').objects:
    if o.name.startswith('relic.chain'):
        continue
    mv = o['mover']
    rid = next(r for r in META if mv.startswith('forge-' + r))
    m = np.array(o.matrix_world)
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
    v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    lo, hi = boxes.get(rid, (np.full(3, 1e9), np.full(3, -1e9)))
    boxes[rid] = (np.minimum(lo, v.min(0)), np.maximum(hi, v.max(0)))
json.dump({r: {'center': [round(float(x), 2) for x in (a + b) / 2], 'size': [round(float(x), 2) for x in b - a]} for r, (a, b) in boxes.items()}, open(os.path.join(OUT, 'boxes.json'), 'w'), indent=1)
C.save()
