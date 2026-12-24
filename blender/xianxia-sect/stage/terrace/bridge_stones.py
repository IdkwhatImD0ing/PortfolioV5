"""Treads, slabs and kerbs shared by the bridge and the terrace, and the steps up from the bridge head."""
import math

import numpy as np

import kit as K
from kit import NEEDLE, TERRACE_END, Geo, R, T, frame, rng, smooth, unit

UP = np.array([0, 0, 1.0])
HALF = 1.42          # half the clear width between the kerbs


def kerb(bank):
    bank.make('kerb', (1.7, 0.34, 0.37), 7, 'step', cell=0.2, edge=0.03, chip=0.11, rough=0.014, drop=[(2, -1), (0, 1), (0, -1)])


def tread(deep, high, across, lost=None):
    def fn(seed, k):
        r = rng('tread', seed, k)
        g = Geo()
        n = int(r.integers(*across))
        cut = np.sort(np.linspace(-1, 1, n + 1) + np.concatenate([[0], r.uniform(-0.55, 0.55, n - 1) / n, [0]])) * HALF
        for j in range(n):
            if lost is not None and j == lost % n:
                continue
            y, wd = (cut[j] + cut[j + 1]) / 2, cut[j + 1] - cut[j]
            sink = r.normal(0, 0.007)
            tip = np.array(R('X', r.normal(0, 0.7)) @ R('Y', r.normal(0, 0.8)))[:3, :3]

            def bend(v):
                front = smooth(deep * 0.4, -deep * 0.5, v[:, 0]) if deep < 0.6 else 0.55
                z = v[:, 2] - smooth(-high * 0.3, high * 0.5, v[:, 2]) * 0.05 * np.exp(-((v[:, 1] + y) / 0.62) ** 2) * (0.4 + 0.6 * front)
                return np.stack([v[:, 0], v[:, 1], z], 1) @ tip.T
            hid = [(2, -1), (1, -1), (1, 1)] + ([(0, 1)] if deep < 0.6 else [])
            v, q = K.carve((deep, wd - 0.013, high), seed * 5 + j, cell=0.2 if deep < 0.6 else 0.3, edge=0.013, chip=0.10, rough=0.007, drop=hid if lost is None else hid[:1], bend=bend)
            g.add(v + [0, y, -high / 2 + sink], q, None, 'step', tint=K.tone(r, 0.10, 0.035))
        return g
    return fn


def treads(bank):
    """A tread is a whole row, 2 * HALF wide, in two to four stones; its front edge looks towards -x."""
    bank.make('tread', (0.32, 1, 1), 7, 'step', tread(0.32, 0.2, (2, 4)))
    bank.make('slab', (0.95, 1, 1), 4, 'step', tread(0.95, 0.2, (3, 5)))


def terrace_stones(bank):
    kerb(bank)
    treads(bank)


APRON = 9.6          # the paved landing reaches this far from the end of the bridge
IN = unit((TERRACE_END - NEEDLE) * [1, 1, 0])      # the way one walks off it
LANDING = frame(TERRACE_END, IN, np.cross(UP, IN), UP)


def arrival(bank, paving, bed, ground):
    """A paved landing at the bridge head, a little sunk, and two low steps from it up to the turf."""
    import parts as Q
    r = rng('arrival', 1)
    f, z0 = LANDING, TERRACE_END[2]
    loc = Geo()
    Q.courses(loc, r, [((1, 0), APRON), ((-1, 0), -1.2), ((0, 1), 2.55), ((0, -1), 2.55)], lambda p: False, lambda p: -0.03 * math.exp(-(p[1] / 0.8) ** 2), row=(0.6, 0.9), long=(0.9, 1.7), settle=0.028, lost=0.05, grown=0.8)
    paving.merge(loc, f)
    bed.add(K.move(np.array([[1.2, -2.5, -0.05], [APRON, -2.5, -0.05], [APRON, 2.5, -0.05], [1.2, 2.5, -0.05]], float), f), [[0, 1, 2, 3]], None, 'soil', tint=0.7)
    for s in (-1, 1):
        x = 1.0
        while x < APRON - 0.3:
            l = r.uniform(1.2, 1.8)
            if r.random() > 0.12:
                bank.put('kerb', f @ T(x + l / 2, s * 2.72, -0.09 + r.normal(0, 0.02)) @ R('X', r.normal(0, 2)), (l - 0.03, 0.36, 0.40), r, K.tone(r, 0.12, 0.04), half_turn=True)
            x += l
    end = (f @ np.array([APRON + 0.9, 0, 0, 1]))[:3]
    rise = float(ground(end[None])[0]) + 0.05 - z0
    n = max(1, int(round(rise / 0.15)))
    for k in range(n):
        m = f @ T(APRON + 0.2 + 0.40 * k, r.normal(0, 0.05), rise * (k + 1) / n) @ R('Z', r.normal(0, 1.2)) @ R('X', r.normal(0, 0.8))
        bank.put('tread', m, (0.48, 1.3, 1.3), r, K.tone(r, 0.1, 0.04))
