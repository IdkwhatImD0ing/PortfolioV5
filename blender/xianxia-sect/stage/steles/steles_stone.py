"""The sculpture of the stele forest: the turtle that carries a stele, the dragons on its head, the slab with its
cut letters."""
import math

import numpy as np

import kit as K
import steles_kit as X
from kit import Geo, R, S, T, TAU, fbm, noise, rng, smooth, unit


def turtle(seed, count=10000):
    """A bixi, 3.5 m long, looking to -y, its feet at z 0, a flat seat for the stele at z 1.32."""
    r = rng('turtle', seed)
    parts = []
    # Body and shell.
    parts.append(X.ball((0, 0.1, 0.50), (0.98, 1.42, 0.42)))
    parts.append(X.ball((0, 0.12, 0.66), (1.10, 1.52, 0.62), n=40))
    a = np.linspace(0, TAU, 40, endpoint=False)
    rim = np.stack([np.cos(a) * 1.10, 0.12 + np.sin(a) * 1.52, 0.62 + 0.05 * np.cos(a * 2) + 0 * a], 1)
    v, q, _, _, _ = K.tube(np.vstack([rim, rim[:1]]), 0.10, 10, False, squash=(1.0, 0.7))
    parts.append((v, q))
    # Saddle under the slab, with a lotus edge.
    v, q, _, _, _ = K.lathe([(0.0, 0.9), (1.0, 0.9), (1.02, 1.18), (0.98, 1.32), (0.0, 1.32)], 48, fn=lambda a, i: (abs(math.cos(a)) ** 6 + abs(math.sin(a)) ** 6) ** (-1 / 6) * (1 + 0.03 * abs(math.cos(a * 9)) * (i in (2,))))
    v[:, 1] *= 0.46
    v[:, 1] += 0.12
    v[:, 0] *= 0.96
    parts.append((v, q))
    # Neck, raised, and the head of the qilin the sect's own carvers made.
    turn = r.normal(0, 0.05)
    parts.append(X.limb([[0, -0.9, 0.62], [0, -1.32, 0.80], [turn, -1.62, 1.08], [turn * 2, -1.78, 1.36]], [0.46, 0.42, 0.36, 0.33], 18, (1.05, 0.95)))
    hv, ht = X.crop('qilin', lambda v: (v[:, 2] > 1.02) & (v[:, 1] < 0.18), 30000)
    hv, ht = X.lids(hv, ht)
    hv = (hv - [0, 0, 1.05]) * 1.72
    hv = K.move(hv, T(turn * 2, -1.66, 1.20) @ R('Z', turn * 60) @ R('X', 9 + r.normal(0, 3)))
    parts.append((hv, ht))
    # Legs that strain against the ground, five toes each.
    for sx in (-1, 1):
        for sy, reach in ((-1, 0.38), (1, 0.30)):
            y0 = sy * 0.92 + 0.12
            foot = np.array([sx * 1.22, y0 + sy * reach, 0.12])
            parts.append(X.limb([[sx * 0.62, y0 - sy * 0.12, 0.55], [sx * 1.06, y0, 0.60], [sx * 1.24, y0 + sy * 0.12, 0.36], foot], [0.34, 0.31, 0.24, 0.20], 14))
            parts.append(X.ball(foot + [0, sy * 0.05, 0.0], (0.25, 0.26, 0.15)))
            out = math.atan2(sy, sx * 0.55)
            for k in range(5):
                b = out + (k - 2) * 0.42
                d = np.array([math.cos(b), math.sin(b), 0])
                parts.append(X.limb([foot + d * 0.12 + [0, 0, 0.03], foot + d * 0.29 + [0, 0, 0.02], foot + d * 0.40 + [0, 0, -0.07]], [0.085, 0.078, 0.02], 8))
            # A curl of mane at the joint.
            s = np.linspace(0, 1, 14)
            c = np.array([sx * 1.31, y0 + 0.02, 0.62])
            rr = 0.17 * (1 - 0.8 * s)
            curl = np.stack([c[0] + 0 * s + sx * 0.03 * s, c[1] + np.cos(s * 9) * rr, c[2] + np.sin(s * 9) * rr], 1)
            v, q, t, _, _ = K.tube(curl, 0.045 * (1 - 0.4 * s), 7)
            parts.append((v, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]], t])))
    parts.append(X.limb([[0.05, 1.5, 0.52], [0.10, 1.80, 0.42], [0.42, 1.92, 0.40], [0.66, 1.70, 0.46], [0.60, 1.50, 0.50]], [0.17, 0.13, 0.10, 0.075, 0.03], 10))
    o = r.uniform(-20, 20, 3)

    def detail(v):
        # Scutes: a hexagon net pressed into the shell, with a second line inside each.
        p = v[:, :2] - [0, 0.12]
        e = np.sqrt((p[:, 0] / 1.10) ** 2 + (p[:, 1] / 1.52) ** 2)
        on = smooth(0.70, 0.80, v[:, 2]) * smooth(1.02, 0.94, e) * (np.abs(p[:, 1]) < 1.6)
        # wrap the net over the dome
        k = 1 + 0.25 * e ** 2
        x, y = p[:, 0] * k / 0.44, p[:, 1] * k / 0.44
        q = np.stack([x * 2 / math.sqrt(3), y - x / math.sqrt(3)], 1)
        best = np.full(len(v), 9.0)
        second = np.full(len(v), 9.0)
        f = np.floor(q)
        for i in range(-1, 3):
            for j in range(-1, 3):
                c = f + [i, j]
                cx, cy = c[:, 0] * math.sqrt(3) / 2, c[:, 1] + c[:, 0] / 2
                d = np.hypot(x - cx, y - cy)
                second = np.minimum(np.maximum(best, d), second)
                best = np.minimum(best, d)
        edge = second - best
        groove = smooth(0.16, 0.02, edge) * 0.030 + smooth(0.07, 0.0, np.abs(edge - 0.42)) * 0.012
        n = unit_rows(np.stack([p[:, 0] / 1.21, p[:, 1] / 2.31, (v[:, 2] - 0.66) / 0.38], 1))
        v = v - n * (groove * on)[:, None]
        # Rings on the neck and belly, years of rain, hands that rubbed the head smooth.
        nk = smooth(-1.15, -1.3, v[:, 1]) * smooth(1.45, 1.2, v[:, 2])
        v = v - unit_rows(v - [0, -1.4, 0.9]) * (nk * 0.016 * np.sin(v[:, 2] * 26 - v[:, 1] * 24))[:, None]
        v = v + K.vnoise(v * 2.1 + o, seed + 5, 3) * 0.018 + K.vnoise(v * 9 + o, seed + 9, 2) * 0.006
        v[:, 2] = np.maximum(v[:, 2], 0.0)
        return v
    return X.fuse(parts, 0.022, 1, count, detail)


def unit_rows(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)


def crown(seed, w=2.3, h=1.5, d=0.74, count=9000):
    """The head of a stele: an arched block out of which dragons stand, w wide, its foot at z 0, looking to -y."""
    r = rng('crown', seed)
    parts = []
    # Core with a rounded top.
    n = 40
    a = np.linspace(0, math.pi, n)
    top = np.stack([np.cos(a) * (w / 2 - 0.08), h * 0.40 + np.sin(a) ** 0.8 * (h * 0.55)], 1)
    prof = np.vstack([[[w / 2 - 0.08, 0.0]], top, [[-w / 2 + 0.08, 0.0]]])
    m = len(prof)
    v = np.concatenate([np.stack([prof[:, 0], np.full(m, y), prof[:, 1]], 1) for y in (-d / 2 + 0.10, d / 2 - 0.10)] + [[[0, -d / 2 + 0.10, h * 0.3], [0, d / 2 - 0.10, h * 0.3]]])
    i = np.arange(m)
    j = np.roll(i, -1)
    f = np.concatenate([np.stack([j, i, i + m], 1), np.stack([j, i + m, j + m], 1), np.stack([i, j, i * 0 + 2 * m], 1), np.stack([j + m, i + m, i * 0 + 2 * m + 1], 1)])
    parts.append((v, f))
    # The dragon of the great panels, its face and first coil, on both sides.
    for side, name in ((1, 'panel_a' if seed % 2 == 0 else 'panel_b'), (-1, 'panel_b' if seed % 2 == 0 else 'panel_a')):
        z0 = 2.28
        pv, pt = X.crop(name, lambda v: (v[:, 2] > z0) & (v[:, 2] < 4.30) & (np.abs(v[:, 0]) < 1.31) & (v[:, 1] < 0.12), 60000)
        pv, pt = X.lids(pv, pt)
        q = pv.copy()
        q[:, 0] = pv[:, 0] / 1.31 * (w / 2 - 0.02)
        q[:, 2] = (pv[:, 2] - z0) / (4.30 - z0) * h * 1.0
        q[:, 1] = -d / 2 + 0.13 + (pv[:, 1] - 0.02) * 0.95
        # Follow the arch: what stands outside it is drawn in.
        lim = np.interp(np.abs(q[:, 0]), np.abs(top[:n // 2 + 1, 0])[::-1], top[:n // 2 + 1, 1][::-1])
        q[:, 2] *= np.minimum(1, (lim + 0.03) / h)
        if side < 0:
            q = K.move(q, R('Z', 180))
        parts.append((q, pt))
    # Bodies that arch over the top and hang their heads at the two sides.
    for k, (y, lift, rad) in enumerate(((-0.17, 0.06, 0.135), (0.17, 0.05, 0.135), (0.0, 0.15, 0.14))):
        for s in (-1, 1):
            u = np.linspace(-0.12, 1, 9)
            ang = math.pi / 2 - s * u * math.pi / 2 * 1.0
            wob = 0.05 * np.sin(u * 7 + k * 2 + (s > 0) * 1.5)
            p = np.stack([np.cos(ang) * (w / 2 - 0.05 + 0.02 * k), y + wob, h * 0.40 + np.maximum(np.sin(ang), 0) ** 0.8 * (h * 0.55 + lift)], 1)
            p = np.vstack([p, [[s * (w / 2 + 0.00), y * 0.9, h * 0.20], [s * (w / 2 - 0.02), y * 0.8, h * 0.05]]])
            parts.append(X.limb(p, np.append(np.full(9, rad), [rad * 1.1, rad * 0.8]), 12))
    # The pearl they guard.
    parts.append(X.ball((0, 0, h * 1.02), (0.17, 0.30, 0.17)))
    # Heads at the sides, looking down.
    hv, ht = X.crop('beast_dragon', lambda v: (v[:, 2] > 0.315) & (v[:, 1] < 0.02), 16000)
    hv, ht = X.lids(hv, ht)
    hv = (hv - [0, -0.1, 0.36]) * 4.1
    for s in (-1, 1):
        for y in (-0.16, 0.18):
            parts.append((K.move(hv, T(s * (w / 2 - 0.03), y, h * 0.24) @ R('Z', s * 90) @ R('X', 62 + r.normal(0, 5))), ht))
    o = r.uniform(-20, 20, 3)

    def detail(v):
        # Scales on the bodies that arch over.
        ang = np.arctan2(v[:, 2] - h * 0.40, v[:, 0])
        up = smooth(h * 0.42, h * 0.5, v[:, 2]) * smooth(0.30, 0.22, np.abs(v[:, 1])) * smooth(0.90, 1.0, np.hypot(v[:, 0] / (w / 2), (v[:, 2] - h * 0.4) / (h * 0.58)))
        cell = np.abs(np.sin(ang * 26 + np.floor(v[:, 1] * 14 + 0.5) * math.pi / 2)) * np.abs(np.cos(v[:, 1] * 14 * math.pi))
        nn = unit_rows(np.stack([v[:, 0], v[:, 1] * 0.3, v[:, 2] - h * 0.40], 1))
        v = v + nn * (up * (cell - 0.5) * 0.022)[:, None]
        v = v + K.vnoise(v * 2.4 + o, seed + 5, 3) * 0.014 + K.vnoise(v * 10 + o, seed + 9, 2) * 0.005
        v[:, 2] = np.maximum(v[:, 2], 0.0)
        return v
    return X.fuse(parts, 0.018, 1, count, detail)


# titles and moves, rows from the entrance on, (west inner, west outer), (east inner, east outer): facts, part 4
ROWS = (
    (('獅子吼', ('王盤山島揚刀立威', '長嘯一聲群豪皆倒')), ('清心普善咒', ('黃鐘大呂太簇夾鐘', '姑洗仲呂蕤賓林鐘', '夷則南呂無射應鐘', '宮商角徵羽')),
     ('打狗棒法', ('絆劈纏戳挑引封轉', '天下無狗')), ('降龍十八掌', ('亢龍有悔飛龍在天見龍在田', '鴻漸於陸潛龍勿用利涉大川', '突如其來震驚百里或躍在淵', '雙龍取水魚躍於淵時乘六龍'))),
    (('吸星大法', ('當令丹田常如空箱恆似深谷', '空箱可貯物深谷可容水', '若有內息散之於任脈諸穴')), ('七傷拳', ('五行之氣調陰陽', '損心傷肺摧肝腸', '藏離精失意恍惚', '三焦齊逆兮魂魄飛揚')),
     ('空明拳', ('空朦洞鬆風通容夢', '沖窮中弄童庸弓蟲')), ('桃花島', ('落英神劍掌旋風掃葉腿', '蘭花拂穴手彈指神通', '玉簫劍法碧海潮生曲'))),
    (('天羅地網勢', ('雙掌回環', '八十一雀', '不得飛去')), ('黯然銷魂掌', ('心驚肉跳杞人憂天無中生有', '拖泥帶水徘徊空谷力不從心', '行屍走肉庸人自擾倒行逆施', '廢寢忘食孤形隻影飲恨吞聲')),
     ('九陰真經', ('移魂大法手揮五弦', '大伏魔拳摧堅神爪', '摧心掌白蟒鞭法', '九陰白骨爪')), ('九陽神功', ('他自狠來他自惡', '我自一口真氣足'))),
    (('玉女心經', ('浪跡天涯花前月下', '清飲小酌撫琴按簫', '掃雪烹茶松下對弈', '池邊調鶴')), ('古墓派', ('少思少念少欲少事少語少笑', '少愁少樂少喜少怒少好少惡', '行此十二少乃養生之都契也')),
     ('太極拳', ('攬雀尾單鞭提手上勢', '白鶴亮翅摟膝勾步', '手揮琵琶進步搬攔錘', '如封似閉十字手抱虎歸山')), ('太極劍', ('三環套月大魁星', '燕子抄水左攔掃', '右攔掃指南針', '持劍歸原'))),
    (('乾坤大挪移', ('第一層第二層', '第三層第四層', '第五層第六層', '第七層')), ('龍爪手', ('捕風式捉影式', '撫琴式鼓瑟式', '批亢式搗虛式', '拿雲式搶珠式')),
     ('沖靈劍法', ('青梅如豆柳葉似眉', '霧中初見雨後乍逢', '同生共死')), ('華山劍法', ('白虹貫日有鳳來儀', '金雁橫空截劍式', '金玉滿堂鐘鼓齊鳴', '行雲流水任意所至'))),
)
GLOW = ('glyph_cyan', 'glyph_blue', 'glyph_violet', 'glyph_crimson', 'glyph_amber')
BLACK = np.array([0.190, 0.194, 0.200])


def border(g, w, h, th, seed, tint, mat='carved'):
    """A raised band round the face with a running wave cut in it."""
    b = 0.13
    y = -th / 2
    r = rng('border', seed)
    prof = np.array([[0, 0.02], [0.012, -0.030], [0.030, -0.042], [0.050, -0.034], [0.080, -0.034], [0.100, -0.042], [0.118, -0.030], [b, 0.004]])
    for (x0, z0), (x1, z1) in (((-w / 2, 0.02), (-w / 2, h)), ((-w / 2, h), (w / 2, h)), ((w / 2, h), (w / 2, 0.02)), ((w / 2, 0.02), (-w / 2, 0.02))):
        d = np.array([x1 - x0, z1 - z0])
        ln = np.linalg.norm(d)
        d = d / ln
        nn = np.array([d[1], -d[0]])   # inward
        k = max(2, int(ln / 0.15))
        s = np.linspace(0, ln, k + 1)
        P = []
        for i, (o, yy) in enumerate(prof):
            ss = np.clip(s, o, ln - o)
            wave = 0.012 * np.cos(np.arange(k + 1) * math.pi) * (i in (3, 4))
            P.append(np.stack([x0 + d[0] * ss + nn[0] * o, np.full(k + 1, y + yy) + wave, z0 + d[1] * ss + nn[1] * o], 1))
        v = np.concatenate(P)
        i = np.arange(len(v)).reshape(len(prof), k + 1)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        nq = np.cross(v[q[0, 2]] - v[q[0, 0]], v[q[0, 3]] - v[q[0, 1]])
        mid = len(prof) // 2 * 1
        qq = q.reshape(len(prof) - 1, k, 4)[3]
        nq = np.cross(v[qq[0, 2]] - v[qq[0, 0]], v[qq[0, 3]] - v[qq[0, 1]])
        if nq[1] > 0:
            q = q[:, ::-1]
        g.add(v + K.vnoise(v * 5 + seed, 7) * 0.004, q, None, mat, tint=tint)


def slab(seed, w, h, th, title, moves, glow, size=None, broken=0.0, depth=0.055, tint=BLACK, small=0.165, cutsmall=False, mat='carved', shine=0.34, rough=0.032):
    """The standing stone, foot at z 0, face to -y: worn edges, a carved border, the title cut deep and lit from
    within, the moves in fine columns at both sides of it."""
    r = rng('slab', seed)
    g = Geo()
    tn = np.asarray(tint) * (1 + r.normal(0, 0.05))
    v, q, t = K.stone((w, th, h), r, b=0.035, inset=0.10, seg=(5, 1, 12), drop=((1, -1), (2, -1)), amount=0.010, chips=7, deep=0.10)
    v = v + [0, 0, h / 2]
    wet = 0.85 * smooth(1.5, 0.0, v[:, 2] + 0.5 * noise(v * [1.7, 1.7, 0.5], seed))
    moss = smooth(0.9, 0.1, v[:, 2] + 0.5 * noise(v * 2.1, seed + 3)) * 0.8
    g.add(v, q, t, mat, tint=tn, grow=moss, soak=wet)
    border(g, w - 0.02, h - 0.01, th, seed, tn * 1.25)
    n = len(title)
    s = size or min(0.86, (h - 0.95) / (n * 1.10))
    pitch = s * 1.10
    z0 = h - 0.42 - s / 2
    marks = [(ch, 0.0, z0 - i * pitch, s) for i, ch in enumerate(title)]
    gap = small * 1.22
    half = w / 2 - 0.20
    room = int((half - s * 0.52) / gap)
    fine = []
    cols = list(moves)
    # Right of the title first, then left, as one reads.
    slots = [s * 0.52 + gap * (0.55 + i) for i in range(room)][::-1] + [-(s * 0.52 + gap * (0.55 + i)) for i in range(room)]
    top = h - 0.46
    k = 0
    while k < len(slots):
        c = cols[k % len(cols)] if cols else ''
        most = int((top - 0.35) / (small * 1.16))
        text = c + '' if len(c) >= most * 0.6 else c + ('　' + cols[(k + 1) % len(cols)] if len(cols) > 1 else '')
        for i, ch in enumerate(text[:most]):
            if ch != '　':
                fine.append((ch, slots[k], top - i * small * 1.16, small))
        k += 1
    warp = lambda p: p + np.stack([p[:, 0] * 0, 0.010 * fbm(np.stack([p[:, 0] * 1.4, p[:, 0] * 0 + seed, p[:, 2] * 1.4], 1), seed, 2), p[:, 0] * 0], 1)
    face = Geo()
    X.cut_face(face, w - 0.24, h - 0.24, [(c, x, z - 0.12, a) for c, x, z, a in (marks + fine if cutsmall else marks)], depth, mat, glow, 0.4, tint=tn, warp=warp, both=shine)
    # masks of the face: wet and mossy at the foot
    for i, p in enumerate(face.v):
        zz = p[:, 2] + 0.12
        face.g[i] = np.stack([smooth(0.8, 0.0, zz + 0.45 * noise(p * 2.1, seed + 3)) * 0.8, 0.85 * smooth(1.5, 0.0, zz + 0.5 * noise(p * [1.7, 1.7, 0.5], seed))], 1)
    g.merge(face, T(0, -th / 2 - 0.004, 0.12))
    if fine and not cutsmall:
        inl = Geo()
        X.lay_letters(inl, [(c, x, z - 0.12, a) for c, x, z, a in fine], *(('glyph_gold', 0.30) if glow == 'glyph_gold' else (mat, 1.0)), tol=rough, y=-0.0045)
        inl.v = [warp(p) for p in inl.v]
        g.merge(inl, T(0, -th / 2 - 0.004, 0.12))
    return g
