"""The smiths' gear: anvils, troughs, bellows, racks, the five wheels, ore, baskets, jars, chains on hooks."""
from common import *


def anvil():
    top = extrude([(-0.42, 0), (0.30, 0.0), (0.34, 0.06), (0.66, 0.16), (0.36, 0.20), (0.36, 0.24), (-0.46, 0.24), (-0.46, 0.06)], 0.26, 0.018, 'iron').rot('X', 90).move(0, 0, 1.02)
    neck = lathe([(0.24, 0.80), (0.20, 0.86), (0.13, 0.92), (0.17, 1.03)], 14, 'iron').scale(1.25, 0.8, 1)
    log = lathe([(0.44, 0), (0.42, 0.1), (0.40, 0.5), (0.42, 0.80), (0.36, 0.82), (0, 0.82)], 20, 'timber_dark')
    log.v[:, :2] *= (1 + 0.05 * noise(log.v * np.array([3, 3, 0.6]), 4))[:, None]
    ring_ = [lathe([(0.415, z - 0.03), (0.445, z - 0.02), (0.445, z + 0.02), (0.415, z + 0.03)], 20, 'iron') for z in (0.16, 0.66)]
    ham = join([tube([(0, 0, 0), (0.62, 0.05, 0)], 0.018, 6, mat='timber_dark'), box((0.10, 0.22, 0.10), 0.012, mat='iron').move(0.62, 0.05, 0)]).move(-0.2, -0.05, 1.33)
    return join([log, neck, top, ham] + ring_)


def trough(L=2.6):
    out = [box((L, 0.09, 0.62), 0.012, seg=(3, 1, 1), grain=0, mat='timber_dark').move(0, s * 0.42, 0.55).rot('X', 0) for s in (-1, 1)]
    out += [box((0.09, 0.84, 0.62), 0.012, grain=1, mat='timber_dark').move(s * (L / 2 - 0.05), 0, 0.55) for s in (-1, 1)]
    out += [box((0.07, 1.0, 0.08), 0.008, grain=1, mat='iron').move(x, 0, z) for x in (-L * 0.32, L * 0.32) for z in (0.30,)]
    out += [box((0.14, 0.98, 0.26), 0.012, grain=1, mat='timber_dark').move(x, 0, 0.13) for x in (-L * 0.36, L * 0.36)]
    w = Part([(-L / 2 + 0.1, -0.38, 0.74), (L / 2 - 0.1, -0.38, 0.74), (L / 2 - 0.1, 0.38, 0.74), (-L / 2 + 0.1, 0.38, 0.74)], [[0, 1, 2, 3]], None, 'water')
    return join(out), w


def bellows():
    b = box((2.1, 0.75, 0.95), 0.025, seg=(3, 1, 1), grain=0, mat='timber_dark', inset=0.04).move(0, 0, 0.62)
    o = [b] + [box((0.09, 0.83, 1.03), 0.012, mat='iron').move(x, 0, 0.62) for x in (-0.8, 0.0, 0.8)]
    o += [tube([(1.05, 0, 0.72), (1.75, 0, 0.72)], 0.035, 7, mat='timber_red'), tube([(1.75, -0.28, 0.72), (1.75, 0.28, 0.72)], 0.032, 7, mat='timber_red'), box((1.8, 0.2, 0.14), 0.02, grain=0, mat='timber_dark').move(0, 0.25, 0.07), box((1.8, 0.2, 0.14), 0.02, grain=0, mat='timber_dark').move(0, -0.25, 0.07)]
    return join(o)


def blade(L, w, hot=0.0, seed=0):
    """A sword blank: flat bar, tapered, no edge yet. Along +z from the tang."""
    pts = [(-w * 0.28, 0), (w * 0.28, 0), (w * 0.28, L * 0.12), (w / 2, L * 0.13), (w * 0.48, L * 0.85), (0, L), (-w * 0.48, L * 0.85), (-w / 2, L * 0.13), (-w * 0.28, L * 0.12)]
    p = extrude(pts, 0.05 + 0.01 * L, 0.012 + 0.002 * L, 'steel', grain=1).rot('X', 90)
    p.grow(0.45)
    return p


def rack(n=8, seed=0):
    r = rng(seed)
    o = [box((0.12, 0.12, 1.9), 0.012, mat='timber_dark').move(s * 1.5, 0, 0.95) for s in (-1, 1)] + [box((3.2, 0.10, 0.10), 0.012, grain=0, mat='timber_dark').move(0, y_, z) for y_, z in ((0, 1.72), (0.0, 0.62))]
    o += [box((0.10, 0.9, 0.12), 0.012, grain=1, mat='timber_dark').move(s * 1.5, 0, 0.06) for s in (-1, 1)]
    for i in range(n):
        x = -1.25 + i * 2.5 / (n - 1)
        k = r.random()
        if k < 0.6:
            o.append(blade(r.uniform(1.5, 2.1), 0.13, seed=i).move(0, 0, 0.05).rot('X', -7 + r.normal(0, 2)).rot('Y', r.normal(0, 3)).move(x, -0.18, 0))
        else:
            o.append(join([tube([(0, 0, 0), (0, 0, 2.5)], 0.026, 7, mat='timber_red'), lathe([(0.03, 2.45), (0.05, 2.55), (0.085, 2.72), (0.0, 3.05)], 8, 'steel').scale(1, 0.4, 1)]).rot('X', -6).move(x, -0.16, 0))
    return join(o)


def wheels():
    """金銀銅鐵鉛: the five wheels of the Golden Wheel Monk, on their stand."""
    o = [box((0.18, 0.18, 2.35), 0.02, mat='timber_red', inset=0.03).move(s * 2.45, 0, 1.17) for s in (-1, 1)]
    o += [box((5.5, 0.20, 0.22), 0.03, seg=(4, 1, 1), grain=0, mat='timber_red').move(0, 0, 2.28), box((5.1, 0.14, 0.16), 0.02, seg=(4, 1, 1), grain=0, mat='timber_dark').move(0, 0, 0.52)]
    o += [box((0.2, 1.3, 0.22), 0.03, grain=1, mat='timber_dark').move(s * 2.45, 0, 0.11) for s in (-1, 1)]
    o += [extrude([(0, 0), (0.5, 0), (0.42, 0.12), (0.2, 0.2), (0.12, 0.42), (0, 0.5)], 0.1, 0.012, 'timber_paint').rot('X', 90).scale(-s, 1, -1).move(s * 2.36, 0, 2.17) for s in (-1, 1)]
    stand = join(o)
    ws = []
    for i, (mat, dye, spikes) in enumerate((('gilt', (1.2, 1.1, 1.0), 9), ('steel', (1.5, 1.5, 1.45), 0), ('bronze_', None, 12), ('iron', (0.8, 0.8, 0.8), 7), ('iron', (0.42, 0.45, 0.52), 0))):
        m = 'gilt' if mat == 'bronze_' else mat
        k = 40
        R1 = 0.47
        p = [lathe([(R1 - 0.09, -0.03), (R1 - 0.04, -0.05), (R1 + 0.03, -0.02), (R1 + 0.055, 0), (R1 + 0.03, 0.02), (R1 - 0.04, 0.05), (R1 - 0.09, 0.03), (R1 - 0.09, -0.03)], k, m)]
        for s in range(spikes):
            p.append(extrude([(-0.06, 0), (0.06, 0), (0.05, 0.10), (-0.02, 0.17)], 0.05, 0.014, m).move(0, R1 + 0.02, 0).rot('Z', s * 360 / spikes))
        for s in range(3):
            a = np.linspace(0, 1, 9)
            q = np.stack([(R1 - 0.07) * (1 - a) * np.cos(a * 1.4), (R1 - 0.07) * (1 - a) * np.sin(a * 1.4), 0 * a], 1)
            p.append(tube(q, 0.022, 6, mat=m).rot('Z', s * 120))
        p.append(lathe([(0, -0.05), (0.09, -0.04), (0.11, 0), (0.09, 0.04), (0, 0.05)], 14, m))
        w = join(p)
        w.dye((1.15, 0.62, 0.38) if mat == 'bronze_' else dye)
        w.rot('X', 90 + 3).rot('Z', (5, -8, 3, 9, -4)[i]).move(-1.96 + i * 0.98, -0.02, 1.42)
        ws += [w, tube([(-1.96 + i * 0.98, 0, 1.90), (-1.96 + i * 0.98, 0, 2.2)], 0.018, 5, mat='rope')]
    return join([stand] + ws)


def ore(seed, r_=1.6, h=1.1, n=34, mat='boulder', dye=(0.55, 0.42, 0.36)):
    r = rng(seed)
    o = [lathe([(r_ * 0.95, 0), (r_ * 0.6, h * 0.5), (0, h * 0.85)], 14, 'soil').dye(0.35)]
    lump = lathe([(0.0, -0.5), (0.42, -0.36), (0.52, 0.05), (0.36, 0.40), (0.0, 0.5)], 7, mat)
    for i in range(n):
        q = math.sqrt(r.random()) * r_
        a = r.uniform(0, 6.28)
        s = r.uniform(0.18, 0.50) * (1.1 - 0.3 * q / r_)
        b = lump.copy()
        b.v = b.v * (1 + 0.45 * noise(b.v * 2.3 + i * 7.7, seed))[:, None] * np.array([s, s * r.uniform(0.7, 1), s * r.uniform(0.6, 0.9)]) * 1.15
        o.append(b.rot('X', r.uniform(-40, 40)).rot('Z', r.uniform(0, 360)).move(q * math.cos(a), q * math.sin(a), h * 0.85 * (1 - q / r_) + s * 0.2).dye(np.array(dye) * r.uniform(0.6, 1.3)))
    return join(o)


def basket(seed):
    p = lathe([(0.0, 0.02), (0.34, 0.02), (0.42, 0.25), (0.46, 0.55), (0.49, 0.57), (0.44, 0.53), (0.0, 0.50)], 20, 'bamboo', lambda a, i: 1 + 0.03 * np.cos(a * 10 + i * 3.14))
    return join([p, ore(seed, 0.38, 0.2, 9, 'lacquer_black', (0.8, 0.8, 0.8)).move(0, 0, 0.45)])


def jar(seed=0):
    """A glazed oil jar with a wooden lid."""
    p = lathe([(0.0, 0.0), (0.30, 0.0), (0.44, 0.25), (0.52, 0.62), (0.46, 0.95), (0.30, 1.12), (0.27, 1.20), (0.34, 1.24), (0.33, 1.28), (0.0, 1.28)], 22, 'tile_glaze')
    p.v[:, 2] += 0.02 * noise(p.v * 1.3 + seed, seed)
    lid = lathe([(0.37, 1.27), (0.37, 1.33), (0.08, 1.35), (0.06, 1.43), (0, 1.44)], 18, 'timber_dark')
    return join([p.dye((0.6, 0.55, 0.5)), lid])


def hook_line(L=3.6, seed=0, load=None):
    """An iron chain that hangs from a beam, a hook at its end. From its origin down."""
    c = chain_part([(0, 0, 0), (0.02, 0.01, -L)], link_mesh(0.30, 0.18, 0.030, 7, 4), 0.225, seed)
    a = np.linspace(2.6, -1.4, 12)
    h = tube(np.stack([0.16 * np.cos(a), 0 * a, -L - 0.32 + 0.18 * np.sin(a)], 1), np.linspace(0.035, 0.018, 12), 6, mat='iron')
    return join([c, tube([(0, 0, -L), (-0.13, 0, -L - 0.24)], 0.03, 6, mat='iron'), h] + ([load.move(0, 0, -L - 0.45)] if load is not None else []))


def small_ding():
    """A vessel just out of its mould, slung in chains."""
    b = lathe([(0.0, -1.35), (0.42, -1.33), (0.66, -1.12), (0.74, -0.78), (0.68, -0.48), (0.76, -0.42), (0.76, -0.34), (0.62, -0.34), (0.58, -0.7), (0, -1.0)], 30, 'bronze')
    legs = [tube([(0.45 * math.cos(q), 0.45 * math.sin(q), -1.2), (0.55 * math.cos(q), 0.55 * math.sin(q), -1.75)], [0.13, 0.09], 9, mat='bronze') for q in (0.4, 2.5, 4.6)]
    up = [tube([(0.72 * math.cos(q), 0.72 * math.sin(q), -0.36), (0, 0, 0.12)], 0.022, 4, mat='iron') for q in (0.0, 2.09, 4.19)]
    return join([old_bronze(join([b] + legs), 3, 0.1, 0.25, 0.9)] + up)
