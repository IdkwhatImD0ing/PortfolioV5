"""What flies: a few long scrolls run out by the wind and bamboo books half unrolled, climbing in one strand round the
pagoda. They keep to its two sides and its back, so nothing ever crosses its face; each only sways along its arc. Real
columns of characters: the opening of Zhuangzi (the Beiming art's name comes from it) and of the Nine Yin Manual."""
import math

import numpy as np

import kit
import ringhall as H
from kit import Part, R, S, T, box, fbm, join, lathe, put, quads, tube

C = 'books'
MOVERS = ('library-spiral-a', 'library-spiral-b', 'library-spiral-c', 'library-spiral-d')
TEXT = ('北冥有魚其名為鯤鯤之大不知其幾千里也化而為鳥其名為鵬鵬之背不知其幾千里也怒而飛其翼若垂天之雲是鳥也海運則將徙於南冥南冥者天池也',
        '天之道損有餘而補不足是故虛勝實不足勝有餘其意博其理奧其趣深天地之象分陰陽之候列變化之由表死生之兆彰不謀而遺跡自同勿約而幽明斯契')
_glyphs = {}


def glyph(ch):
    """One character as a flat piece one metre high: x right, z up, looks at -y."""
    if ch not in _glyphs:
        v, t = kit.glyph_tris(ch, 1.0, H.font(), res=1, bold=0.016)[:2]
        v = np.asarray(v, float)[:, :2]
        t = np.asarray(t)
        a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
        area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        t = np.where(area[:, None] > 0, t, t[:, ::-1])
        t = t[np.abs(area) > 1e-7]
        _glyphs[ch] = (np.c_[v[:, 0], v[:, 0] * 0, v[:, 1]], t)
    return _glyphs[ch]


def write(places, mat, dye=(1, 1, 1)):
    """places: (character, 4 x 4) pairs. One body of them all."""
    V, F, at = [], [], 0
    for ch, m in places:
        v, t = glyph(ch)
        V.append(v @ m[:3, :3].T + m[:3, 3])
        F.append(t + at)
        at += len(v)
    f = np.concatenate(F)
    return Part(np.concatenate(V), np.c_[f, np.full(len(f), -1)], None, mat).dye(dye)


def scroll(w, L, seed, text):
    """A long sheet on two rollers, run out on the wind: rolls at one end, sinks and lifts, turns a little about its own
    length. Runs along x, looks at -y."""
    r = np.random.default_rng(seed)
    n = 54
    u = np.linspace(0, 1, n)
    ph = seed * 1.7
    yaw = 0.62 * np.sin(u * 5.0 + ph) + 0.25 * np.sin(u * 11 + ph * 2)
    lift = 0.34 * np.sin(u * 4.2 + ph * 0.6 + 1.0) + 0.10 * np.sin(u * 9 + ph)
    d = np.stack([np.cos(yaw) * np.cos(lift), np.sin(yaw) * np.cos(lift), np.sin(lift)], 1)
    c = np.cumsum(d, 0) * L / n
    c -= (c.min(0) + c.max(0)) / 2
    lean = 0.30 * np.sin(u * 4.6 + ph * 1.3) + 0.12
    up = np.stack([np.zeros(n), np.sin(lean), np.cos(lean)], 1)
    up -= d * (up * d).sum(1, keepdims=True)
    up /= np.linalg.norm(up, axis=1, keepdims=True)
    nor = np.cross(d, up)               # towards -y: the written side
    k = 7
    s = np.linspace(-0.5, 0.5, k)
    # The long edges curl towards the reader, more where the sheet is slack.
    bow = 0.10 * w * (np.abs(s) * 2) ** 2.4
    slack = 0.6 + 0.6 * np.sin(u * 7 + ph)
    at = lambda i, q: c[i] + up[i] * q * w + nor[i] * (0.10 * w * (abs(q) * 2) ** 2.4 * slack[i])
    V = c[:, None] + up[:, None] * (s * w)[None, :, None] + nor[:, None] * (bow[None] * slack[:, None])[..., None]
    rag = r.normal(0, 0.012, (n, 2)) * w
    V[:, 0] += up * rag[:, :1]
    V[:, -1] += up * rag[:, 1:]
    f = quads(np.arange(n * k).reshape(n, k))
    out = []
    for side in (1, -1):
        p = Part((V + nor[:, None] * 0.005 * side).reshape(-1, 3), f if side > 0 else f[:, ::-1], None, 'old_paper')
        fn = kit.face_normals(p.v, p.f)
        if np.sum(fn * nor[p.f[:, 0] // k]) * side < 0:
            p.flip()
        p.uv = np.stack([np.repeat(u * L, k)[p.f], np.tile(s * w, n)[p.f]], -1)
        stain = np.clip(0.5 + 0.9 * fbm(np.stack([np.repeat(u * L, k), np.tile(s * w, n), np.full(n * k, seed)], 1) * 1.3, 3, seed), 0, 1)
        edge = np.clip(np.abs(np.tile(s, n)) * 2.4 - 1.35, 0, 1) + 0.7 * np.repeat(np.clip(0.06 - np.minimum(u, 1 - u), 0, 1) / 0.06, k)
        base = np.array([0.74, 0.57, 0.37]) if side > 0 else np.array([0.44, 0.25, 0.14])
        p.dye(base * (1 - 0.32 * stain - 0.40 * np.clip(edge, 0, 1))[:, None])
        p.m[:, 2] = 0.5
        out.append(p)
    # Columns from right to left, five characters down, ruled in red between the columns.
    size = 0.160 * w
    pitch = 0.205 * w
    rows = 5
    def lie(ch, x0, h, z):
        """A character on the sheet itself, bent with it."""
        gv, gt = glyph(ch)
        a_ = np.clip((x0 + gv[:, 0] * z) / L, 0, 1) * (n - 1)
        b_ = np.clip(h + gv[:, 2] * z / w + 0.5, 0, 1) * (k - 1)
        ia, ib = np.minimum(a_.astype(int), n - 2), np.minimum(b_.astype(int), k - 2)
        fa, fb = (a_ - ia)[:, None], (b_ - ib)[:, None]
        q_ = (V[ia, ib] * (1 - fa) + V[ia + 1, ib] * fa) * (1 - fb) + (V[ia, ib + 1] * (1 - fa) + V[ia + 1, ib + 1] * fa) * fb
        return q_ + (nor[ia] * (1 - fa) + nor[ia + 1] * fa) * 0.022, gt
    X_, F_, at_, i, x = [], [], 0, 0, 0.93 * L
    while x > 0.10 * L:
        for b in range(rows if r.random() > 0.12 else int(r.integers(2, 4))):
            if r.random() > 0.03:
                gv, gt = lie(text[i % len(text)], x, 0.345 - b * 0.172, size)
                X_.append(gv)
                F_.append(gt + at_)
                at_ += len(gv)
            i += 1
        x -= pitch
    f_ = np.concatenate(F_)
    out.append(Part(np.concatenate(X_), np.c_[f_, np.full(len(f_), -1)], None, 'lacquer_black').dye((0.35, 0.28, 0.25)))
    # Its title, large, before the text; the seal at its end.
    m = np.eye(4)
    a = 3
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = d[a], -nor[a], up[a], c[a] + nor[a] * 0.012 - up[a] * 0.26 * w
    seal = Part([(-0.5, 0, -0.5), (0.5, 0, -0.5), (0.5, 0, 0.5), (-0.5, 0, 0.5)], [[0, 1, 2, 3]], None, 'cloth_red').dye((1.7, 1.1, 1.0))
    out.append(kit.many(seal, np.array([m @ S(0.13 * w, 1, 0.13 * w)])))
    # A hair of gold along both edges: the only light it gives.
    for q in (-0.455, 0.455):
        P = np.array([at(a, q) + nor[a] * 0.008 for a in range(1, n - 1)])
        wv = up[1:n - 1] * 0.007 * w / 0.9
        g = Part(np.concatenate([P - wv, P + wv]), np.stack([np.arange(n - 3), np.arange(1, n - 2), np.arange(1, n - 2) + n - 2, np.arange(n - 3) + n - 2], 1), None, 'glyph_gold')
        if kit.face_normals(g.v, g.f)[0] @ nor[1] < 0:
            g.flip()
        out.append(g)
    # Rollers: a thick one with the rest of the sheet still on it, a bare one that hangs free.
    for a, q in ((0, 0.034), (n - 1, 0.085)):
        rr = lathe([(0, -w / 2 - 0.13), (0.040, -w / 2 - 0.12), (0.050, -w / 2 - 0.05), (0.028, -w / 2 - 0.03), (0.028, -w / 2), (q, -w / 2 + 0.004), (q, w / 2 - 0.004), (0.028, w / 2), (0.028, w / 2 + 0.03), (0.050, w / 2 + 0.05), (0.040, w / 2 + 0.12), (0, w / 2 + 0.13)], 10, 'timber_dark')
        if q > 0.05:
            rr.dye((1.9, 1.3, 0.8))
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = d[a], np.cross(up[a], d[a]), up[a], c[a] - nor[a] * q * 0.8
        rr.v = rr.v @ m[:3, :3].T + m[:3, 3]
        out.append(rr)
    # Characters that have left the sheet and go ahead of it, smaller and smaller.
    A = []
    for q in range(9):
        t = q / 8
        o = c[-1] + d[-1] * (0.35 + 2.0 * t ** 1.3) + up[-1] * (0.30 * math.sin(q * 1.9) * w + 0.5 * t) + nor[-1] * r.normal(0, 0.12)
        z = (0.26 - 0.14 * t) * w
        m = R('Z', r.uniform(-25, 25)) @ R('Y', r.uniform(-20, 20))
        m = T(*o) @ m @ S(z, z, z)
        A.append((text[(i + q) % len(text)], np.asarray(m)))
    front = write(A, 'glyph_gold')
    out.append(front)
    return join(out)


def slips(n, h, w, t, roll, seed, wave, text):
    """A book of bamboo slips on red cords, upright, partly rolled up. Runs along x, looks at -y."""
    r = np.random.default_rng(seed)
    step = w * 1.10
    k = int(n * roll)
    P, a = [], []
    x, y, th = 0.0, 0.0, 0.0
    for i in range(n - k):
        P.append((x, y))
        a.append(th)
        th = wave * math.sin(i * step / h * 1.9 + seed)
        x, y = x - step * math.cos(th), y - step * math.sin(th)
    P, a = [np.array(q) for q in P[::-1]], a[::-1]
    pos, th = np.array(P[-1]), a[-1]
    for i in range(k):
        rr = max(0.20 * h * (1 - 0.62 * i / max(k, 1)), 0.05 * h)
        th += step / rr
        pos = pos + step * np.array([math.cos(th), math.sin(th)])
        P.append(pos.copy())
        a.append(th)
    P, a = np.array(P), np.array(a)
    P = P - (P.min(0) + P.max(0)) / 2
    M = np.zeros((n, 4, 4))
    M[:, 0, 0], M[:, 1, 0], M[:, 0, 1], M[:, 1, 1], M[:, 2, 2], M[:, 3, 3] = np.cos(a), np.sin(a), -np.sin(a), np.cos(a), 1, 1
    M[:, 0, 3], M[:, 1, 3], M[:, 2, 3] = P[:, 0], P[:, 1], r.normal(0, 0.012 * h, n) + 0.05 * h * np.sin(np.arange(n) * 0.35 + seed)
    out = [H.scatter(box((w, t, h), min(w, t) * 0.2, mat='bamboo'), M, H.tones(r, n, 0.20, 0.06) * np.array([0.66, 0.48, 0.30]))]
    N = np.stack([np.sin(a), -np.cos(a)], 1)
    for z in (-0.32 * h, 0.32 * h):
        for sd in (-1, 1):
            q = np.c_[P + N * sd * (t * 0.5 + 0.004 * h), np.full(n, z) + M[:, 2, 3] + 0.004 * h * ((np.arange(n) % 2) * 2 - 1) * sd]
            out.append(tube(q, 0.010 * h, 4, caps=False, mat='cloth_red'))
    A, c = [], 0
    for i in range(n - max(0, k - 2) - 1, -1, -1):
        for j in range(7 if r.random() > 0.1 else 4):
            z = (0.41 - 0.137 * j) * h
            if abs(abs(z) - 0.32 * h) < 0.02 * h:
                continue
            A.append((text[c % len(text)], M[i] @ T(0, -(t * 0.5 + 0.002), z) @ S(0.092 * h)))
            c += 1
    out.append(write(A, 'lacquer_black', (0.5, 0.42, 0.38)))
    return join(out)


def build(O):
    r = np.random.default_rng(65)
    kinds = {'a': kit.to_mesh(scroll(1.50, 7.4, 4, TEXT[0]), 'flyscroll0'),
             'b': kit.to_mesh(scroll(1.35, 6.2, 7, TEXT[1]), 'flyscroll1'),
             's': kit.to_mesh(slips(24, 1.75, 0.165, 0.032, 0.30, 1, 0.55, TEXT[1]), 'slipbook0'),
             't': kit.to_mesh(slips(26, 1.55, 0.150, 0.030, 0.55, 3, 0.45, TEXT[0]), 'slipbook1')}
    # One strand that climbs once round: up on the left, behind, out again on the right, behind, and high on the left.
    # (turn from the visitor's side of the tower at the hold, plus = right; distance; height; kind; size; group)
    for turn, rad, z, k, size, g in (
            (-80, 20.0, 9.0, 'a', 1.0, 0), (-104, 17.0, 15.2, 's', 1.15, 0),
            (112, 17.4, 21.0, 'b', 1.05, 1), (82, 16.6, 27.2, 't', 1.15, 1),
            (-110, 16.6, 29.0, 't', 1.0, 2), (-82, 17.0, 34.4, 'b', 0.95, 2), (-66, 13.4, 40.6, 's', 0.85, 3), (88, 12.4, 45.0, 'a', 0.62, 3)):
        a = math.radians(-96 + turn)
        look = -96 + 0.30 * turn + r.normal(0, 9)      # they look at the visitor more than away from the tower
        m = O @ T(rad * math.cos(a), rad * math.sin(a), z) @ R('Z', look + 90) @ R('Y', (-1 if turn < 0 else 1) * r.uniform(4, 13)) @ R('X', r.normal(4, 5)) @ S(size)
        ob = put(kinds[k], kinds[k].name, C, m)
        ob['mover'] = MOVERS[g]
    return []
