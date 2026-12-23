"""The scroll of jade slips: forty slips of nine metres on a bowed beam between two posts, the sun behind them."""
import math

import bpy
import numpy as np

import kit
import ringhall as H
import timber
from carving import chiwen, medallion
from kit import Part, R, S, T, box, extrude, fbm, frames, join, lathe, many, mid, noise, put, quads, ring, smooth, spline, stone, sweep, tube

C = 'jade'
N, W, L = 40, 22.0, 9.0
PITCH, SW = W / N, 0.49
BOW, TOP = 1.3, 17.5
SLIPS = 20                      # movers scroll-slip-0 .. 19, two slips on each
VERSES = [
    '武林至尊寶刀屠龍號令天下莫敢不從倚天不出誰與爭鋒',
    '焚我殘軀熊熊聖火生亦何歡死亦何苦為善除惡惟光明故喜樂悲愁皆歸塵土憐我世人憂患實多',
    '他強由他強清風拂山岡他橫由他橫明月照大江',
    '重劍無鋒大巧不工',
    '劍魔獨孤求敗既無敵於天下乃埋劍於斯嗚呼群雄束手長劍空利不亦悲夫',
    '問世間情是何物直教生死相許',
    '天之道損有餘而補不足是故虛勝實不足勝有餘',
    '歸妹趨無妄無妄趨同人同人趨大有',
    '俠之大者為國為民',
]
ROWS = 16
RISE = 0.32                    # as in scroll_site.py: the terrace's floor over the stop's ground
g = np.random.default_rng(1103)


def columns(n):
    """The verses in columns of ROWS characters, in reading order: each starts a new slip, a blank slip before they begin again."""
    out = []
    while True:
        for j, t in enumerate(VERSES):
            cols = [t[k:k + ROWS] for k in range(0, len(t), ROWS)]
            gap = 1 if j == 0 and out else 0
            if len(out) + gap + len(cols) > n:
                return out + [''] * (n - len(out))
            out += [''] * gap + cols


def bow(x):
    """How far a point of the beam stands from the chord, the ends nearer to the visitor."""
    return BOW * (0.5 - (x / (W / 2)) ** 2)


def slip(seed):
    """One slip, its top at z = 0, its face to -y at y = -t/2: thin and clear in one place, cloudy in the next, chipped."""
    r = np.random.default_rng(seed)
    t = r.uniform(0.075, 0.125)
    n = 46
    z = np.linspace(0, -L + r.uniform(0, 0.10), n)
    z = np.r_[0.0, -0.03, z[1:-1], z[-1] + 0.03, z[-1]]
    n = len(z)
    f = lambda k, s: fbm(np.stack([z * k + s, z * 0 + seed * 1.7, z * 0], 1), 3, seed + 3)
    hw = SW / 2 * (1 + 0.030 * f(0.35, 0.0))
    left, right = hw + 0.012 * f(1.3, 9.0), hw + 0.012 * f(1.3, 29.0)
    for _ in range(r.poisson(2.2)):                                        # pieces struck off the edges
        c, w_, d = r.uniform(-L, 0), r.uniform(0.06, 0.30), r.uniform(0.02, 0.09)
        cut = d * np.clip(1 - np.abs(z - c) / w_, 0, 1) ** 0.6
        if r.random() < 0.5:
            left = left - cut
        else:
            right = right - cut
    e = np.r_[0.80, 1.0, np.ones(n - 4), 1.0, 0.82]
    left, right = left * e, right * e
    ty = t * np.r_[0.55, 1.0, np.ones(n - 4), 1.0, 0.5]
    # Seen from above: 5 points on the face, the edge, 5 on the back, the edge.
    u = np.array([-0.94, -0.5, 0.0, 0.5, 0.94, 1.0, 0.94, 0.5, 0.0, -0.5, -0.94, -1.0])
    v = np.array([-0.5, -0.5, -0.5, -0.5, -0.5, 0.0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.0])
    X = np.where(u[None] < 0, u[None] * left[:, None], u[None] * right[:, None])
    Y = v[None] * ty[:, None]
    Z = np.repeat(z[:, None], 12, 1)
    broken = r.random() < 0.12
    if broken:                                                             # its foot has snapped off on a slant
        q, k = r.uniform(0.5, 1.5), r.choice([-1, 1])
        lim = -L + q + k * X * 1.1 + 0.05 * np.sin(X * 25)
        Z = np.maximum(Z, lim)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    ids = np.arange(n * 12).reshape(n, 12)[:, np.arange(13) % 12]
    fa = quads(ids)
    caps = [[0, 1, 2, 3], [0, 3, 4, 5], [0, 5, 6, 11], [6, 7, 10, 11], [7, 8, 9, 10]]
    fa = np.concatenate([fa, np.array(caps), np.array(caps)[:, ::-1] + (n - 1) * 12])
    p = Part(V, fa, None, 'jade_slip')
    mid_ = np.repeat(np.stack([X.mean(1), Y.mean(1), Z.mean(1)], 1), 12, 0)
    if np.sum(kit.face_normals(p.v, p.f)[:len(p.f) - 10] * (p.v[p.f].mean(1) - mid_[p.f[:, 0]])[:len(p.f) - 10]) < 0:
        p.flip()
    o = r.uniform(0, 5, 2)
    w = p.v[p.f]
    p.uv = np.stack([w[..., 0] + w[..., 1] * 0.7 + o[0], w[..., 2] + o[1]], -1)
    # Cloud and clear run along the grain. The growth mask says how much light comes through.
    q = p.v * np.array([2.6, 1.0, 0.42]) + np.array([o[0] * 7, 0, o[1] * 3])
    cloud = fbm(q, 4, seed + 7)
    vein = np.abs(fbm(q * np.array([1.6, 1, 0.8]) + 11, 3, seed + 8))
    clear = np.clip(0.54 + 0.80 * cloud + 0.40 * r.normal(0, 0.6), 0.05, 1)
    rim = np.abs(p.v[:, 0]) / (SW / 2)
    clear = np.clip(clear + 0.25 * smooth(0.85, 1.0, rim), 0, 1)
    kind = r.random()
    base = np.array([1.12, 1.05, 1.10]) if kind < 0.45 else np.array([1.72, 1.42, 1.62]) if kind < 0.78 else np.array([0.66, 0.70, 0.72])
    col = base * np.clip(r.normal(1, 0.10), 0.75, 1.25) * (1 + 0.30 * cloud)[:, None]
    col = col * (1 - 0.35 * smooth(0.05, 0.0, vein))[:, None]
    if r.random() < 0.34:                                                  # the russet skin of the pebble it was sawn from
        s = r.choice([-1, 1])
        skin = smooth(0.35, 1.0, p.v[:, 0] / (SW / 2) * s + 0.9 * fbm(p.v * np.array([1, 1, 0.6]) + seed, 3, seed + 12))
        col = col * (1 - skin[:, None]) + np.array([1.55, 0.88, 0.42]) * skin[:, None]
        clear = clear * (1 - 0.6 * skin)
    p.c = np.clip(col, 0.1, 2)
    p.m[:, 2] = np.clip(0.72 * (1 - clear), 0, 1)                          # how much of the light inside is missing
    return p, t, broken


def hanger(t=0.13):
    """What holds a slip: a bronze clasp, two cords to the beam, three turns of red silk round the jade."""
    w, d = SW / 2 + 0.018, t / 2 + 0.016
    out = [box((SW * 0.72, t + 0.07, 0.20), 0.02, mat='bronze').move(0, 0, -0.03)]
    out += [lathe([(0.05, -0.05), (0.05, 0.05)], 8, 'bronze').rot('X', 90).move(x, -d - 0.02, -0.03) for x in (-0.11, 0.11)]
    out += [tube([(x, 0, 0.03), (x * 0.8, 0.01, 0.35), (x * 0.5, 0, 0.72)], 0.022, 6, mat='rope') for x in (-0.13, 0.13)]
    for z in (-1.15, -4.55, -7.75):
        for k in range(3):
            P = np.array([(-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-w, -d, 0)]) + np.array([0, 0, z + 0.045 * k])
            q = np.concatenate([np.linspace(a, b, 3)[:-1] for a, b in zip(P[:-1], P[1:])] + [P[-1:]])
            out.append(tube(q, 0.022, 4, caps=False, mat='cloth_red'))
        # A slack turn over to the next slip.
        s = np.linspace(0, 1, 6)
        out.append(tube(np.stack([w + (PITCH - 2 * w + 0.02) * s, -d + 0.02 * np.sin(s * 3), z + 0.045 - 0.05 * np.sin(s * math.pi)], 1), 0.018, 4, caps=False, mat='cloth_red'))
    out.append(box((0.10, 0.05, 0.12), 0.02, mat='cloth_red').move(0, -d - 0.03, -7.70))
    out.append(lathe([(0.05, -8.55), (0.045, -8.1), (0.03, -7.85), (0.0, -7.80)], 7, 'cloth_red', lambda a, i: 1 + 0.2 * np.sin(a * 3)).move(0, -d - 0.05, 0))
    return join(out).dye((1.7, 1.3, 1.2))


def chain_link():
    a = np.linspace(0, 2 * math.pi, 11)
    P = np.stack([np.cos(a) * 0.075, a * 0, np.sin(a) * 0.075 + np.sign(np.sin(a)) * 0.075], 1)
    return tube(P, 0.028, 5, caps=False, mat='iron')


def chain(O, a, b, sag, me, seed):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, 300)
    P = a + (b - a) * t[:, None] - np.array([0, 0, 1.0]) * (sag * 4 * t * (1 - t))[:, None]
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = int(l[-1] / 0.24)
    s = (np.arange(n) + 0.5) * l[-1] / n
    r = np.random.default_rng(seed)
    at = lambda q: np.stack([np.interp(q, l, P[:, k]) for k in range(3)], 1)
    z = at(s + 0.05) - at(s - 0.05)
    x = np.cross(np.tile([0, 1, 0.01], (n, 1)), z)
    M = frames(at(s), x, z)
    for i in range(n):
        put(me, 'chain', C, O @ M[i] @ R('Z', 90 * (i % 2) + 15 + r.normal(0, 8)))


def frame_work(O):
    """The posts and the beam they carry. O: the middle of the chord, on the ground."""
    X = W / 2 + 1.25
    y = bow(X * 0.97)
    H_ = 20.6
    lk = kit.to_mesh(chain_link(), 'chain')
    for s in (-1, 1):
        B = O @ T(s * X, y, 0)
        put(timber.column(0.62, H_, 210 + s, cracks=5, bare_to=3.4), f'post{s}', C, B @ R('Y', -0.35 * s) @ R('X', 0.3))
        for j, z in enumerate((3.0, 8.2, 13.6, 16.9)):
            put(timber.strap(0.62 * (1 - 0.13 * (z / H_) ** 1.7) + 0.030, 0.20, seed=j + 3 * s + 5), f'strap{s}{j}', C, B @ T(0, 0, z) @ R('Z', 50 * j))
        foot = join([stone((2.3, 2.3, 0.42), 220 + s, 0.55, 0.02, 0.12, mat='carved').move(0, 0, 0.18), stone((1.8, 1.8, 0.8), 222 + s, 0.5, 0.02, 0.10, mat='carved', taper=0.06).move(0, 0, 0.76),
                     lathe([(0.98, 1.12), (1.02, 1.22), (0.90, 1.38), (0.70, 1.48), (0.60, 1.52)], 32, 'carved', lambda a, k: 1 + (0.06 * np.abs(np.cos(a * 6)) if k in (1, 2) else 0))])
        foot.grow(0.25 + 0.5 * fbm(foot.v * 1.1 + s * 3, 3, 60) + 0.3 * smooth(0.7, 0, foot.v[:, 2]))
        put(foot, f'postfoot{s}', C, B @ T(0, 0, RISE))
        for q in (-1, 1):                                                  # raking struts
            a, b = np.array([0.35 * s, q * 4.3, 0.2]), np.array([0, q * 0.45, 10.4])
            P = np.array([a + (b - a) * t for t in np.linspace(0, 1, 9)])
            st = tube(P, np.linspace(0.24, 0.20, 9), 12, mat='timber_red')
            st.bare(fbm(st.v * 0.9 + q, 3, 80) + 0.35 * smooth(2.4, 0.4, st.v[:, 2]) > 0.12)
            d = (b - a) / np.linalg.norm(b - a)
            shoe = [tube([a + d * k, a + d * (k + 0.12)], 0.262, 12, mat='iron') for k in (0.4, 1.0, 9.6)]
            put(join([st, stone((1.0, 1.1, 0.55), 230 + q, 0.4, 0.02, 0.12, mat='boulder').move(0.35 * s, q * 4.35, 0.12 + RISE)] + shoe), f'strut{s}{q}', C, B)
        # The heads: the sun on the left, the moon on the right, in a bronze ring with flames.
        kind = 'sun' if s < 0 else 'moon'
        m = medallion(kind, dia=2.1, seed=4 + s, tris=3600)
        m.mat = np.where(m.mat == mid('gilt'), mid('gold_leaf'), m.mat)
        m.dye(1.5)
        parts = [m, m.copy().rot('Z', 180), lathe([(1.02, -0.13), (1.20, -0.15), (1.26, 0), (1.20, 0.15), (1.02, 0.13)], 48, 'bronze').rot('X', 90)]
        for k in range(16):
            a = k * 2 * math.pi / 16 + 0.1
            q = spline([(1.20, 0), (1.38, 0.07), (1.56, -0.03), (1.78, 0.09)], 13)
            parts.append(sweep(np.c_[q[:, 0], q[:, 1] * 0, q[:, 1]], [(-0.05, -0.02), (0.05, -0.02), (0.05, 0.02), (-0.05, 0.02)], np.linspace(1.9, 0.12, 13), up=(0, 1, 0), mat='gold_leaf').rot('Y', math.degrees(a)))
        parts.append(lathe([(0.55, -1.62), (0.66, -1.50), (0.62, -1.34), (0.40, -1.24), (0.22, -1.14), (0.18, -1.0)], 24, 'bronze'))
        put(join(parts), f'head.{kind}', C, B @ T(0, 0, H_ + 1.52) @ R('Y', 1.2 * s))
    # The beam: three timbers scarfed into one bow, bound with bronze, painted cloud on its face.
    x = np.linspace(-X - 1.6, X + 1.6, 41)
    P = np.stack([x, bow(x * 0.97), 18.72 - 0.10 * (1 - (x / X) ** 2)], 1)
    sec = [(-0.24, -0.46), (0.24, -0.46), (0.31, -0.37), (0.31, 0.37), (0.24, 0.46), (-0.24, 0.46), (-0.31, 0.37), (-0.31, -0.37)]
    b = sweep(P, sec, 1.0, up=(0, 0, 1), mat='timber_red')
    b.bare(fbm(b.v * np.array([0.35, 1, 1.4]), 4, 5) > 0.26)
    put(b, 'beam', C, O)
    at = lambda q: np.array([q, bow(q * 0.97), 18.72 - 0.10 * (1 - (q / X) ** 2)])
    band = join([sweep([(-0.17, 0, 0), (0.17, 0, 0)], [(p[0] * 1.09, p[1] * 1.07) for p in sec], 1.0, up=(0, 0, 1), mat='bronze'),
                 *[lathe([(0.05, 0), (0.04, 0.03), (0.0, 0.045)], 8, 'bronze').rot('X', 90).move(u, -0.335, v) for u in (-0.11, 0.11) for v in (-0.28, 0, 0.28)]])
    band = kit.to_mesh(band, 'beam.band')
    pan = kit.to_mesh(timber.flower_panel(3.0, 0.62, 12, 1600), 'beam.panel')
    for k, q in enumerate(np.linspace(-X + 1.2, X - 1.2, 8)):
        yaw = math.degrees(math.atan2(bow((q + 0.1) * 0.97) - bow((q - 0.1) * 0.97), 0.2))
        put(band, 'beam.band', C, O @ T(*at(q)) @ R('Z', yaw))
        if k < 7:
            q2 = q + (2 * X - 2.4) / 14
            yaw = math.degrees(math.atan2(bow((q2 + 0.1) * 0.97) - bow((q2 - 0.1) * 0.97), 0.2))
            put(pan, 'beam.panel', C, O @ T(*(at(q2) + np.array([0, -0.30, 0]))) @ R('Z', yaw) @ S(0.93, 1, 1))
    # Its ends: the ridge beasts that bite a roof's ridge bite the beam here.
    chi = kit.sculpted('beast_dragon', box((0.5, 0.2, 0.42), 0.02, mat='gold_leaf').move(0, 0, 0.21), 3600, 90).scale(3.7)
    chi.paint('gold_leaf').dye((1.0, 0.86, 0.64))
    chi = kit.to_mesh(chi, 'beam.beast')
    for s in (-1, 1):
        q = at(s * (X + 1.0))
        put(chi, 'beam.beast', C, O @ T(q[0], q[1], q[2] + 0.44) @ (np.eye(4) if s > 0 else R('Z', 180)))
        chain(O, np.array([s * (X - 0.45), y, 20.1]), at(s * 6.4) + np.array([0, 0, 0.45]), 0.35, lk, s + 3)
        # Long silk tassels at both ends.
        k = at(s * (X + 1.45))
        tas = join([tube([(0, 0, 0), (0.02, 0, -0.9)], 0.03, 5, mat='rope'), lathe([(0.0, -1.2), (0.13, -1.12), (0.15, -1.0), (0.08, -0.86), (0, -0.84)], 10, 'gold_leaf'),
                    lathe([(0.17, -3.3), (0.15, -2.4), (0.11, -1.4), (0.05, -1.15), (0, -1.12)], 12, 'cloth_red', lambda a, i: 1 + 0.18 * np.sin(a * 5))])
        put(tas, 'cloth.tassel', C, O @ T(k[0], k[1], k[2] - 0.42))


def build(O):
    """O: the stop's plan. The scroll's middle stands at (-11.1, -4), so its right post leaves the pavilion in view."""
    B = O @ T(-11.1, -4, 0)
    frame_work(B)
    texts = columns(N)
    hang = kit.to_mesh(hanger(), 'hinge')
    glyphs = {}
    for i in range(N):
        x = -W / 2 + (i + 0.5) * PITCH
        p, t, broken = slip(400 + i)
        yaw = 19 + 9 * math.sin(i * 0.9) + g.normal(0, 5)
        m = B @ T(x, bow(x), TOP - g.uniform(0, 0.07)) @ R('Z', yaw) @ R('Y', g.normal(0, 0.35)) @ R('X', g.normal(0, 0.5))
        mover = f'scroll-slip-{i // 2}'
        ob = put(p, f'slip{i}', C, m, flags='noshadow')
        ob['mover'] = mover
        ob = put(hang, 'hinge', C, m)
        ob['mover'] = mover
        z0 = -0.62
        for k, ch in enumerate(texts[N - 1 - i]):
            if ch not in glyphs:
                v, tr = kit.glyph_tris(ch, 0.40, font=H.font(), res=2, bold=0.006)
                q = Part(v, tr, None, 'glyph_gold')
                fn = kit.face_normals(q.v, q.f)
                q = kit.drop(q, fn[:, 2] > 1e-9)
                # The cut it lies in: a wider dark shape a hair behind the gold.
                v, tr = kit.glyph_tris(ch, 0.41, font=H.font(), res=1, bold=0.024)
                e = Part(v, tr, None, 'lacquer_black')
                e = kit.drop(e, kit.face_normals(e.v, e.f)[:, 2] > 1e-9).move(0.004, -0.006, -0.003)
                e.dye((0.5, 1.1, 0.7))
                glyphs[ch] = kit.to_mesh(join([q, e]).rot('X', 90), f'glyph.{ord(ch):x}')
            z = z0 - k * 0.505
            if broken and z < -L + 1.9:
                continue
            ob = put(glyphs[ch], glyphs[ch].name, C, m @ T(0, -t / 2 - 0.005, z), flags='noshadow', tint=(0.62, 0.56, 0.48))
            ob['mover'] = mover
    print('characters', len(glyphs), 'columns', [len(t) for t in texts])
    lamps = []
    for x in (-9.0, -4.5, 0.0, 4.5, 9.0):
        lamps.append(dict(position=H.page_point(B @ T(x, -0.8, 3.4)), power=0.30, color=[0.16, 0.62, 0.34], reach=9, size=1.0))
    return lamps
