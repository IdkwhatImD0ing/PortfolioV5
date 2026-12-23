"""Makes the land and the picture of the Ice-Fire Island 冰火島 (see scripts/stage/rock-island.mjs, which calls this).

    python3 scripts/stage/island/land.py [--only paint] [--look]

A steep volcano is built from beds of lava and ash, then rain cuts it, slopes slide, old flows run over it and a few
young ones still glow. A glacier hangs on its right side: whole snow on the benches, towers of ice where it falls over
a step, a broken front over a black cliff with two streams coming out from under it.

It works on one height map, seen from above: r to the right and t towards the visitor at the library, both in metres
from the crater (rows are t). The picture is then taken straight from the front, looking down by TILT degrees, so that
slopes and cliffs both lie well in it. It becomes two texture layers, island_left and island_right (textures.py), and
the mesh finds its place in them by the same projection.

Writes node_modules/.island/: land.f32 (heights), masks.u8, frame.json and paint-*.npz; and out/island/: place.json (where
lips, crater and steam are) and look-*.jpg.
"""
import ctypes
import json
import math
import os
import subprocess
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.fft import irfft2, rfft2
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = "out/island"
# Big things stay on the machine that made them.
WORK = "node_modules/.island"
N = 2048
S = 0.225
TILT = math.radians(36)
# The two pictures side by side: left edge, width; lower edge, height (metres in the plane of the picture).
LEFT = (-214.0, 236.0)
RIGHT = (14.0, 204.0)
UP = (-38.0, 300.0)
SEED = 7
# Where the flight stands at 745, 772, 825 and 1208: right, towards, up.
EYES = [(5.5, 465.7, 184), (20.1, 394.3, 180), (30.0, 329.3, 189), (-313.6, 209.1, 275)]
T0 = time.time()


def say(*a):
    print(f"{time.time() - T0:5.0f} s", *a, flush=True)


def library():
    so = f"{WORK}/land.so"
    src = f"{HERE}/land.c"
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
        subprocess.check_call(["gcc", "-O3", "-march=native", "-ffast-math", "-fopenmp", "-shared", "-fPIC", src, "-o", so, "-lm"])
    return ctypes.CDLL(os.path.abspath(so))


F = np.float32
fp = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
f = ctypes.c_float

AX = ((np.arange(N) - N / 2 + 0.5) * S).astype(F)
RR, TT = np.meshgrid(AX, AX)  # RR = right, TT = towards the visitor
RHO = np.hypot(RR, TT)
PHI = np.degrees(np.arctan2(RR, TT)).astype(F)  # 0 = towards the visitor, + = to the right


def smooth(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def mix(a, b, k):
    if np.ndim(k) == 2 and max(np.ndim(a), np.ndim(b)) == 3 or (np.ndim(k) == 2 and np.ndim(b) == 1):
        k = k[..., None]
    return a + (b - a) * k


def noise(seed, long, short=None, beta=1.7, n=N, cell=S):
    """Noise without a repeat inside the island: zero mean, unit spread, waves between `long` and `short` metres."""
    fy = np.fft.fftfreq(n, cell).astype(F)[:, None]
    fx = np.fft.rfftfreq(n, cell).astype(F)[None, :]
    k = np.sqrt(fx * fx + fy * fy) + 1e-9
    amp = k**-beta * (1 - np.exp(-((k * long) ** 4)))
    if short:
        amp *= np.exp(-((k * short) ** 4))
    a = irfft2(rfft2(np.random.default_rng(seed + SEED * 1000).standard_normal((n, n)).astype(F), workers=8) * amp, s=(n, n), workers=8).astype(F)
    return a / a.std()


def blur(a, metres, cell=S):
    return ndimage.gaussian_filter(a, metres / cell, mode="nearest")


def profile(rho):
    """A cone as ash and lava pile it up: 48 degrees under the rim, 36 at the foot."""
    x = np.maximum(rho - 19, 0)
    return 306 - 0.71 * x - 30 * (1 - np.exp(-x / 70))


def at(a, r, t, order=1):
    r, t = np.broadcast_arrays(np.atleast_1d(r), np.atleast_1d(t))
    return ndimage.map_coordinates(a, [t / S + N / 2 - 0.5, r / S + N / 2 - 0.5], order=order, mode="nearest")


def beds(y):
    """Beds of lava and ash, of uneven thickness: how hard each is (0 to 1), its number, and how far up in it we are."""
    g = np.random.default_rng(SEED + 5)
    thick = np.concatenate([[6.0], g.choice([1.6, 2.6, 4.0, 6.0, 9.0], 120, p=[0.25, 0.27, 0.23, 0.15, 0.10]) * g.uniform(0.7, 1.4, 120)])
    top = 60 + np.cumsum(thick)
    i = np.clip(np.searchsorted(top, y), 0, len(top) - 1)
    hard = g.random(len(top)) ** 1.3
    return hard[i].astype(F), i, ((top[i] - y) / thick[i]).astype(F)


# ---------------------------------------------------------------------------------------------------- the land

LIP = [(5, 122, 201), (20, 116, 204), (33, 110, 205), (47, 113, 201), (58, 105, 203), (72, 93, 203), (90, 83, 203), (130, 82, 199)]  # way, how far out, height of the rock's edge under the ice
STREAMS = [(30, 3.8), (53, 2.8)]  # where the two rivers leave the ice, half the width of their gates


def lip_at(phi):
    p, d, y = np.array(LIP).T
    return np.interp(phi, p, d).astype(F), np.interp(phi, p, y).astype(F)


def fire(lib):
    big, mid = noise(1, 150, 12), noise(2, 40, 4)
    wander = noise(3, 90, 10)
    rho = RHO * (1 + 0.05 * big * smooth(10, 60, RHO)) + 1.6 * mid * smooth(12, 40, RHO)
    h = profile(rho).astype(F)
    # Broad ribs that run down from the rim, uneven all round, and an older, half buried rim on the left.
    ring = (PHI + 9 * wander * smooth(15, 80, RHO)) / 360
    ribs = sum(a * np.cos(2 * np.pi * (k * ring + p)) for k, a, p in ((5, 0.9, 0.13), (8, 1.0, 0.41), (13, 0.8, 0.77), (21, 0.5, 0.2)))
    h += (ribs * 2.0 * smooth(12, 70, RHO)).astype(F)
    old = np.exp(-(((RHO - 88) / 9) ** 2)) * smooth(-125, -100, PHI) * (1 - smooth(-58, -40, PHI))
    h += 9 * old * (1 + 0.5 * mid)
    # A small cone on its flank.
    side = np.hypot(RR + 101, TT - 78)
    h = np.maximum(h, np.where(side < 40, profile(np.float32(128)) + 17 - 0.62 * np.abs(side - 6) + 0.5 * mid, -99)).astype(F)
    # On the right the mountain has broken away under the glacier: a cliff in half a bowl.
    out, edge = lip_at(PHI + 4 * wander)
    out = out + 3.0 * mid + 7 * wander + 6 * np.sin(np.radians(PHI) * 11 + 1.0)
    bay = smooth(9, 19, PHI + 3 * mid) * (1 - smooth(150, 175, PHI))
    past = RHO - out
    wall = np.where(past < 0, edge - 0.72 * past, edge - mix(F(2.5), F(1.55), smooth(54, 70, PHI + 3 * wander)) * past + 3.2 * np.sin(past * 0.42 + 2 * wander))
    wall = np.maximum(wall, 122 - 0.5 * np.maximum(past - 30, 0))
    h = np.where(past > -30, mix(h, np.minimum(h, wall + 1.2 * mid), bay), h).astype(F)

    tilt = 7 * noise(4, 200, 30) + 0.05 * RR
    hard, _, _ = beds(h + tilt)
    lone = blur(np.random.default_rng(3).random((N, N)).astype(F), 1.4)
    lone = (lone - lone.mean()) / lone.std()
    bare = smooth(30, 19, RHO)

    def level(n, h, steps, kdt, seed):
        q = N // n
        small = lambda a: a.reshape(n, q, n, q).mean((1, 3)).astype(F) if q > 1 else a.astype(F).copy()
        z = small(h)
        area = np.zeros_like(z)
        cell = S * q
        for _ in range(steps[0]):
            hard, _, _ = beds(z + small(tilt))
            hard = np.maximum(hard, small(bare))
            soft = (1.75 - 1.5 * hard) * np.exp(0.55 * small(wander))
            lib.rivers(fp(z), fp(soft.astype(F)), n, f(cell), f(kdt), f(0.46), steps[1], seed, fp(area))
            hold = (1.12 + 1.6 * hard**2 + 0.12 * small(lone)).astype(F)
            hold = np.where(small(bay * (past > -4) * (past < 34)) > 0.5, 2.0 + 2.2 * hard, hold).astype(F)
            moved = np.zeros_like(z)
            lib.slides(fp(z), fp(hold), n, f(cell), steps[2], f(0.8), fp(moved))
            seed += 1
        up = lambda a: ndimage.zoom(a, q, order=1, grid_mode=True, mode="nearest") if q > 1 else a
        base = small(h)
        return (h + ndimage.zoom(z - base, q, order=3, grid_mode=True, mode="nearest") if q > 1 else z).astype(F), up(area).astype(F), up(moved).astype(F)

    h += 0.5 * noise(6, 12, 1.5) * smooth(14, 40, RHO)
    h, area, _ = level(512, h, (7, 8, 10), 0.034, 11)
    say("512 cut")
    h += 0.22 * noise(7, 5, 0.8)
    # Hard beds stand out as broken bands of crag.
    band = smooth(0.45, 0.8, beds(h + tilt)[0]) * smooth(-0.5, 0.7, noise(12, 30, 5) + 0.4 * mid)
    ridged = 1 - np.abs(noise(13, 9, 1.2, 1.5))
    h += (band * (1.5 + 0.9 * ridged) + 0.45 * ridged * smooth(-0.6, 0.8, wander)).astype(F)
    h, area, _ = level(1024, h, (5, 5, 8), 0.026, 31)
    say("1024 cut")

    # The crater: a broken bowl with a gate towards the visitor.
    rim = 19.5 + 1.8 * noise(8, 20, 3)
    bowl = 284 + np.maximum(RHO - 8, 0) * 2.0 + 0.8 * mid
    gate = np.exp(-(((PHI + 14) / 17) ** 2)) * smooth(8, 15, RHO) * smooth(48, 21, RHO)
    h = np.where(RHO < rim + 6, np.minimum(h + 2.6 * np.exp(-(((RHO - rim - 2) / 4) ** 2)) * (1 + 0.45 * lone), bowl), h)
    h = (h - 11 * gate).astype(F)

    # Old flows: tongues with raised sides and a blunt end, one over the other.
    g = np.random.default_rng(SEED + 21)
    flow = np.zeros((N, N), F)
    age = np.zeros((N, N), F)
    path = np.zeros((4000, 2), F)
    for k in range(17):
        phi, start = math.radians(g.uniform(-165, 24)), g.uniform(20, 96)
        way = blur(h, 5.0)
        m = lib.flows(fp(way), N, f(start * math.sin(phi) / S + N / 2), f(start * math.cos(phi) / S + N / 2), f(0.93), f(1.0), int(g.uniform(45, 130) / S), f(100), fp(path))
        if m < 90:
            continue
        p = path[:m:4]
        wide = g.uniform(3.4, 7.5)
        d, i = near(p, wide * 2 + 2)
        along = i / len(p)
        half = wide * (0.62 + 0.55 * smooth(0.0, 0.9, along)) * (1 + 0.22 * mid)
        q = d / half
        tall = g.uniform(1.0, 2.1) * (0.6 + 0.6 * along)
        body = tall * (np.clip(1 - q**4, 0, 1) * 0.62 + 0.5 * np.exp(-(((q - 0.82) / 0.2) ** 2))) * smooth(0, 0.06, along)
        body *= q < 1.5
        h += body.astype(F)
        inside = smooth(1.12, 0.92, q) * smooth(0, 0.06, along)
        age = np.where(inside > 0.4, F(g.random()), age)
        flow = np.maximum(flow * (1 - 0.6 * inside), inside).astype(F)
    say("old flows")

    soft = ((1.5 - 1.1 * beds(h + tilt)[0]) * (1 - 0.6 * flow)).astype(F)
    laid, ran = np.zeros((N, N), F), np.zeros((N, N), F)
    before = h.copy()
    lib.rain(fp(h), fp(soft), N, f(S), 450_000, 220, f(0.25), f(0.12), f(0.05), f(0.30), 2, 77, fp(laid), fp(ran))
    say("rain", float((before - h).max()), float((h - before).max()))
    hard, _, _ = beds(h + tilt)
    hold = np.where((bay > 0.5) & (past > -4) & (past < 34), 2.0 + 2.4 * hard, 1.05 + 1.8 * hard**2 + 0.14 * lone).astype(F)
    hold = np.maximum(hold, 2.4 * bare).astype(F)
    moved = np.zeros((N, N), F)
    lib.slides(fp(h), fp(hold), N, f(S), 14, f(0.8), fp(moved))
    return h, dict(tilt=tilt, flow=flow, age=age, laid=laid, ran=ran, area=area, moved=moved, past=past, bay=bay, mid=mid, big=big, wander=wander, lone=lone)


def near(p, reach):
    """Distance in metres from every cell to a line of points (cells), and which point is the nearest."""
    lo = np.maximum(np.floor(p.min(0) - reach / S).astype(int), 0)
    hi = np.minimum(np.ceil(p.max(0) + reach / S).astype(int), N - 1)
    d = np.full((N, N), 1e3, F)
    i = np.zeros((N, N), np.int32)
    x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
    dd, ii = cKDTree(p).query(np.stack([x.ravel(), y.ravel()], 1), workers=10)
    d[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1] = (dd * S).reshape(x.shape)
    i[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1] = ii.reshape(x.shape)
    return d, i


def lava(lib, h, m):
    """The young flows: each finds its way down, digs itself in between its own banks and skins over as it goes."""
    way = blur(h, 1.6)
    path = np.zeros((6000, 2), F)

    def down(phi, start, long):
        a = math.radians(phi)
        n = lib.flows(fp(way), N, f(start * math.sin(a) / S + N / 2), f(start * math.cos(a) / S + N / 2), f(0.90), f(1.0), int(long / S), f(118), fp(path))
        return path[: max(n, 8) : 2].copy()

    # Of all the ways down, the ones that lie open to the visitor: the first out of the crater's gate, the rest from
    # cracks in the flank, well apart from each other.
    eyes = [np.array(e) for e in EYES]
    chosen = []

    def worth(p, who):
        q = p[::6]
        r, t = (q[:, 0] + 0.5 - N / 2) * S, (q[:, 1] + 0.5 - N / 2) * S
        y = at(way, r, t) + 1.0
        ok = np.ones(len(q), bool)
        for o in chosen:
            ok &= cKDTree(o).query(q)[0] * S > 15
        see = np.zeros(len(q))
        for e in (eyes[k] for k in who):
            k = np.linspace(0.004, 0.35, 90)[:, None]
            line = y + (e[2] - y) * k
            see += (at(way, r + (e[0] - r) * k, t + (e[1] - t) * k) < line).all(0)
        return float((see * ok).sum()) * 6 / len(who)

    plan = []
    front, west = range(-88, 6, 3), range(-140, -60, 4)
    for starts, phis, who, long, wide, last in (
        ((21,), range(-34, 2, 2), (0, 1, 2), 190, 1.25, 0.62),
        ((30, 45, 60), front, (0, 1, 2), 120, 0.72, 0.5),
        ((52, 70), front, (0, 1, 2), 90, 0.50, 0.3),
        ((40, 60, 80), front, (0, 1, 2), 70, 0.62, 0.25),
        ((24, 40), west, (3,), 150, 0.85, 0.45),
        ((40, 60), west, (3,), 100, 0.5, 0.3),
    ):
        best = max(((worth(down(p, s, long), who), p, s) for s in starts for p in phis))
        chosen.append(down(best[1], best[2], long))
        plan.append((best[1], best[2], long, wide, last))
        say("lava from", best)
    heat, bank = np.zeros((N, N), F), np.full((N, N), 1e3, F)
    # (way, from, length, half width, how hot at its end)
    for p, (phi, start, long, wide, last) in zip(chosen, plan):
        d, i = near(p, 16)
        along = i / len(p)
        half = wide * (1.25 - 0.6 * along) * np.clip(1 + 0.35 * m["mid"] + 0.25 * m["lone"], 0.35, 1.9)
        deep = 1.7 * (1 - 0.5 * along)
        h -= (deep * np.exp(-((d / (wide * 2.2)) ** 4))).astype(F)
        h += (0.9 * np.exp(-(((d - wide * 3.2) / (wide * 1.1)) ** 2)) * (1 - 0.4 * along)).astype(F)
        hot = np.clip(1.12 - d / half, 0, 1) * mix(1.0, last, along) * smooth(1.0, 0.75, along)
        heat = np.maximum(heat, hot)
        bank = np.minimum(bank, d / mix(1.0, last, along) + 30 * (along > 0.97))
    return h.astype(F), heat.astype(F), bank.astype(F), chosen


def cells(seed, r, t, size, stretch, turn, jitter=0.95):
    """Broken blocks: the number of each, how far to its border and where its middle is. Shorter along `turn`."""
    c, s = math.cos(turn), math.sin(turn)
    a, b = (r * s + t * c) / size * stretch, (r * c - t * s) / size
    m = int(260 / size * stretch) + 3
    g = np.random.default_rng(seed)
    gx, gy = np.meshgrid(np.arange(-m, m), np.arange(-m, m))
    px = np.stack([gx + g.uniform(-0.5, 0.5, gx.shape) * jitter + 0.5 * (gy % 2), gy + g.uniform(-0.5, 0.5, gx.shape) * jitter], -1).reshape(-1, 2)
    d, i = cKDTree(px).query(np.stack([a.ravel(), b.ravel()], 1), k=2, workers=12)
    q = px[i[:, 0]]
    da, db = q[:, 0] * size / stretch, q[:, 1] * size
    border = ((d[:, 1] - d[:, 0]) * size / stretch).reshape(r.shape)
    return i[:, 0].reshape(r.shape), border.astype(F), (da * s + db * c).reshape(r.shape).astype(F), (da * c - db * s).reshape(r.shape).astype(F)


def ice(lib, h, m):
    """The glacier: benches of snow, falls of broken towers, a front that has just let go of a few of them."""
    mid, big, wander = m["mid"], m["big"], m["wander"]
    left = 13 + 8 * wander + 4 * mid + 50 * smooth(44, 22, RHO)
    side = (PHI - left) * RHO * math.pi / 180  # metres inside its left edge
    rho1 = RHO + 5 * wander + 2.0 * mid
    # Three steps on its way down.
    step = lambda x: x - 2.9 * np.sin(2 * np.pi * x / 31) * smooth(14, 40, x)
    thick = (11 * np.clip(side / 20, 0, 1) ** 0.6 + 2.5 * big) * smooth(20, 52, RHO)
    # It bends down over the edge before it breaks off.
    body = (profile(step(rho1)) + thick - 4 - 19 * smooth(-34, 1, m["past"] + 3 * mid)).astype(F)
    steep = 0.5 - 0.5 * np.cos(2 * np.pi * (rho1 / 31) + 0.4)
    steep = np.clip(steep * 1.35 - 0.15 + 0.35 * big + 0.6 * smooth(-22, -6, m["past"]), 0, 1)
    axis = math.radians(50)
    wr, wt = RR + 0.7 * noise(41, 12, 2.0, 1.2) + 2.6 * wander, TT + 0.7 * noise(42, 12, 2.0, 1.2) + 1.4 * mid
    top = np.full((N, N), -1e3, F)
    g = np.random.default_rng(SEED + 50)
    out, _ = lip_at(PHI + 4 * wander)
    past = m["past"]
    layers = []
    for seed, size, stretch, rise in ((61, 12.0, 1.7, 2.8), (62, 5.2, 1.5, 2.6), (63, 2.3, 1.3, 1.5)):
        i, border, pr, pt = cells(seed, wr, wt, size, stretch, axis)
        count = int(i.max()) + 1
        base = at(body, pr, pt)
        lean_r, lean_t = g.normal(0, 0.24, count)[i], g.normal(0, 0.24, count)[i]
        gr, gt = -np.sin(np.radians(PHI)) * 0.58 + lean_r, -np.cos(np.radians(PHI)) * 0.58 + lean_t
        lift = (g.random(count) ** 1.6 * 1.7 - 0.55)[i] * rise
        block = base + lift + gr * (wr - pr) + gt * (wt - pt)
        gap = g.uniform(0.25, 1.0, count)[i] * size * 0.075
        layers.append((block - (0.8 + 0.30 * size) * np.exp(-((border / gap) ** 2)), border, at(past, pr, pt), g.random(count)[i], at(steep, pr, pt)))
        say("ice", size)
    # Big slabs break into towers, towers into rubble, here more and there less.
    b0, b1, b2 = layers
    pick = smooth(0.16, 0.36, b0[4] + 0.6 * (b0[3] - 0.5))
    fall = mix(b0[0], b1[0], smooth(0.18, 0.42, b0[3] + 0.2 * mid))
    fall = mix(fall, b2[0] + 0.7, smooth(0.42, 0.60, b1[3] + 0.12 * big) * 0.95)
    # Long cracks across the benches.
    _, crack, _, _ = cells(64, wr + 3 * wander, wt, 24, 4.2, axis, 0.8)
    bench = body - 5.5 * np.exp(-((crack / 0.42) ** 2)) * smooth(-0.3, 0.7, big + 0.6 * mid) + 0.35 * mid
    s = mix(bench, fall, pick)
    s = s - 2.6 * np.exp(-((crack / 0.30) ** 2)) * smooth(-0.2, 0.6, wander)
    s = mix(body + 0.5 * mid, s, smooth(0, 7, side))
    # Whole blocks stand or are gone at the front.
    front = np.where(b0[3] > 0.45, b1[2] + 9 * (b1[3] - 0.35), b0[2] + 9 * (b0[3] - 0.2)) + 1.0
    there = (side > 0) & (front < 0) & (past < 5) & (PHI < 168) & (RHO > 15)
    # The gates of the two rivers.
    gates = np.zeros((N, N), F)
    lips = []
    for phi, wide in STREAMS:
        a = math.radians(phi)
        across = RR * math.cos(a) - TT * math.sin(a)
        down = RR * math.sin(a) + TT * math.cos(a)
        across = across + 3.0 * np.sin(down * 0.13 + phi) * smooth(96, 60, down)
        k = np.exp(-((across / (wide * (1.0 + 0.35 * mid))) ** 4)) * smooth(66, 104, down) * (down > 0)
        gates = np.maximum(gates, k)
    s = s - gates * 26
    where = np.where(there, s, -1e3)
    all_ = np.maximum(h, where).astype(F)
    is_ice = (where > h + 0.25) & there
    # One glacier: what the rock cuts off from it would stand there alone like a tooth.
    part, count = ndimage.label(is_ice)
    sizes = ndimage.sum(is_ice, part, range(1, count + 1))
    main = part == 1 + int(np.argmax(sizes))
    all_ = np.where(is_ice & ~main, h, all_).astype(F)
    is_ice = main
    # It breaks along the winters laid down in it: soft ones fall back, hard ones stand out as ledges with snow on them.
    g = np.random.default_rng(SEED + 70)
    thick = g.uniform(0.5, 2.4, 400)
    year = np.searchsorted(60 + np.cumsum(thick), all_ + 0.10 * RR + 1.6 * mid)
    hold = (1.35 + 4.0 * g.random(401)[year] ** 1.2 + 0.4 * m["lone"]).astype(F)
    hold = np.where(ndimage.binary_dilation(is_ice, iterations=6), np.maximum(hold, 1.1), 50).astype(F)
    lib.slides(fp(all_), fp(hold), N, f(S), 12, f(0.8), fp(np.zeros((N, N), F)))
    is_ice &= all_ > h + 0.2
    soft = ndimage.gaussian_filter(all_, 0.45)
    all_ = np.where(ndimage.binary_dilation(is_ice, iterations=2), soft, all_).astype(F)
    for phi, wide in STREAMS:
        a = math.radians(phi)
        # The last place on the way out that still lies high: there the water leaves the rock.
        d = np.arange(80, 135, 0.25)
        y = at(all_, d * math.sin(a), d * math.cos(a))
        k = int(np.argmax(at(past, d * math.sin(a), d * math.cos(a)) > 0.5))
        lips.append([float(d[k] * math.sin(a)), float(d[k] * math.cos(a)), float(y[k])])
    return all_, is_ice, lips, gates


# ---------------------------------------------------------------------------------------------------- the picture

def carve(lib, h, a):
    """What the net is too coarse for and only the picture has: thin beds, rills down every slope, rubble, the banks of the lava."""
    rock = 1 - blur(a["ice"].astype(F), 0.8)
    gy, gx = np.gradient(blur(h, 1.0), S)
    steep = smooth(0.55, 1.2, np.hypot(gx, gy)) * rock
    hard = beds(h + a["tilt"])[0]
    g = np.random.default_rng(SEED + 90)
    thick = g.choice([0.45, 0.8, 1.3, 2.1], 700, p=[0.3, 0.3, 0.25, 0.15]) * g.uniform(0.7, 1.4, 700)
    top = 60 + np.cumsum(thick)
    y = h + a["tilt"] + 0.35 * a["mid"] + 0.12 * a["lone"]
    i = np.clip(np.searchsorted(top, y), 0, len(top) - 1)
    k = np.clip((top[i] - y) / thick[i], 0, 1)
    # Each bed stands out at its upper edge and is hollow under it, some much and some not at all, and never all the way round.
    broken = smooth(-0.7, 0.9, noise(94, 16, 1.5) + 0.3 * a["mid"])
    wild = np.exp(0.8 * noise(96, 26, 2.5)).astype(F)  # rills crowd here and are missing there
    out = h + (steep * broken * (g.random(700) ** 1.5)[i] * thick[i] * 0.95 * (0.5 - k)).astype(F)
    out += (rock * (0.10 * noise(91, 2.4, 0.5, 1.0) + 0.16 * np.maximum(1 - np.abs(noise(92, 5, 0.5, 1.4)) * 2.2, 0))).astype(F)
    # The crust that builds up on both sides of running lava, and the lava deeper between.
    lump = 1 + 0.45 * noise(93, 5, 0.7, 1.3)
    out += (1.15 * lump * np.exp(-(((a["bank"] - 2.3) / 0.95) ** 2)) - 1.0 * np.exp(-((a["bank"] / 1.25) ** 2))).astype(F)
    laid, ran = np.zeros((N, N), F), np.zeros((N, N), F)
    out = out.astype(F)
    lib.rain(fp(out), fp(((1.5 - 1.1 * hard) * wild * rock * (1 - 0.45 * a["flow"])).astype(F)), N, f(S), 1_000_000, 110, f(0.10), f(0.15), f(0.06), f(0.36), 1, 99, fp(laid), fp(ran))
    a["rills"] = np.log1p(ran).astype(F)
    a["fine"] = (h + np.clip(out - h, -1.7, 1.5)).astype(F)

    # Snow lies where wind and slides leave it: down the gullies, on ledges, behind crests. High up and near the ice a
    # lot, further round the fire's side only in the deepest cuts, and none where the rock is warm.
    q = a["fine"]
    gy, gx = np.gradient(blur(q, 0.5), S)
    lies = 1 / np.sqrt(1 + gx * gx + gy * gy)
    drawn = at(noise(95, 14, 0.5, 1.1), PHI * RHO * 0.02 + PHI * 0.35, RHO * 0.07)
    cold = smooth(-120, 12, PHI + 9 * a["wander"]) * smooth(172, 268, h + 11 * a["big"]) * smooth(24, 52, RHO + 40 * smooth(8, 26, PHI))
    s = 0.46 * np.clip((blur(q, 7) - q) / 3, -0.6, 1) + 0.42 * np.clip((blur(q, 1.4) - q) / 0.45, -0.9, 1) + 1.0 * (lies - 0.62) + 0.13 * drawn + 0.07 * a["mid"] + 0.62 * cold
    s = np.where(cold > 0.02, s, -9) - 1.3 * smooth(24, 8, a["bank"] + 4 * a["mid"])
    edge = float(np.percentile(s[(cold > 0.6) & (rock > 0.9)], 78))
    a["snow"] = (smooth(edge - 0.12, edge + 0.30, s) * rock).astype(F)
    say("carved, snow from", round(edge, 2), "on", round(float((a["snow"][(cold > 0.02) & (rock > 0.9)] > 0.5).mean()), 3))


def seen(h, box):
    """For every pixel of a picture taken from the front: which place of the land it shows (r, t in metres)."""
    r = box[0] + (np.arange(N) + 0.5) / N * box[1]
    v = UP[0] + (np.arange(N) + 0.5) / N * UP[1]
    cols = ndimage.map_coordinates(h, np.meshgrid(np.arange(N), r / S + N / 2 - 0.5, indexing="ij"), order=1, mode="nearest")
    t = np.empty((N, N), F)
    back = AX[::-1]
    for k in range(N):
        q = cols[::-1, k] * math.cos(TILT) - back * math.sin(TILT)
        q = np.maximum.accumulate(q) + np.arange(N) * 1e-5
        t[:, k] = np.interp(v, q, back)
    return np.broadcast_to(r.astype(F), (N, N)), t


def lin(*c):
    return np.array(c, F)


def paint(h, a, box, seed):
    """Albedo (linear), a second number that is roughness above a half and heat below it, and the slopes the mesh does not have."""
    r, t = seen(h, box)
    get = lambda x: at(x, r, t)
    y = get(h)
    phi, rho = np.degrees(np.arctan2(r, t)).astype(F), np.hypot(r, t).astype(F)
    px = lambda s, long, short=None, beta=1.7: noise(seed + s, long, short, beta, cell=box[1] / N)
    grain, lumps, patch, wide = px(1, 1.2, 0.15, 1.0), px(2, 5, 0.4, 1.5), px(3, 22, 2), px(4, 80, 8)
    gy, gx = np.gradient(h, S)
    slope = np.hypot(get(gx), get(gy))
    up = 1 / np.sqrt(1 + slope**2)
    q = a["fine"]
    near_ = get(h - blur(h, 1.2))
    cut = get(q - blur(q, 0.9))
    far_ = get(h - blur(h, 6))
    hollow = np.clip(-far_ / 3.0, 0, 1)
    streaks = noise(90, 14, 0.5, 1.1)
    crest = np.clip(far_ / 2.5, 0, 1)

    # ---- fire: beds of lava and ash on what is steep, scree and ash on what is not
    hard, bed, _ = beds(y + get(a["tilt"]) + 0.5 * lumps)
    g = np.random.default_rng(SEED + 9)
    kinds = np.stack([lin(0.030, 0.029, 0.031), lin(0.050, 0.046, 0.046), lin(0.070, 0.038, 0.029), lin(0.062, 0.045, 0.038), lin(0.092, 0.084, 0.080), lin(0.038, 0.034, 0.034)])
    shade = kinds[g.choice(6, 140, p=[0.29, 0.26, 0.06, 0.14, 0.05, 0.20])] * g.uniform(0.8, 1.25, 140)[:, None].astype(F)
    rock = shade[bed]
    ash = mix(lin(0.066, 0.060, 0.058), lin(0.040, 0.037, 0.038), smooth(-0.8, 0.9, wide))
    ash = mix(ash, lin(0.078, 0.050, 0.040), smooth(0.7, 1.9, patch + 0.5 * wide) * 0.5)
    lies = np.clip(smooth(1.70, 1.10, slope + 0.10 * lumps) + 0.4 * smooth(0.05, 0.6, get(a["moved"])), 0, 1)
    c = mix(rock, ash, np.clip(lies * 0.88 + 0.5 * smooth(-0.4, 0.9, patch - 0.3 * wide), 0, 0.95))
    # Rain washes pale ash into the gullies and leaves dark lines where it last ran.
    c = mix(c, lin(0.098, 0.090, 0.086), smooth(0.02, 0.5, get(blur(a["laid"], 0.4))) * hollow * 0.55)
    run = np.log1p(get(a["ran"]))
    c = c * (1 - 0.32 * smooth(3.6, 6.0, run))[..., None]
    # Burnt red and brimstone round the crater.
    c = mix(c, lin(0.125, 0.046, 0.026), smooth(262, 296, y + 9 * patch) * 0.60 * smooth(-0.7, 0.6, lumps + patch))
    c = mix(c, lin(0.26, 0.21, 0.10), smooth(290, 303, y + 5 * patch) * smooth(0.7, 1.7, patch + 0.6 * lumps) * 0.40)
    fl, age = get(a["flow"]), get(a["age"])
    c = c * 0.72
    # Stones that roll down draw it out in long streaks.
    drawn = at(streaks, phi * rho * 0.012 + phi * 0.35, rho * 0.10)
    c = c * np.clip(1 + 0.22 * drawn, 0.45, 1.8)[..., None]
    chip, _, _, _ = cells(seed + 5, *np.meshgrid(np.arange(N) * box[1] / N, np.arange(N) * UP[1] / N), 1.9, 1.0, 0.3)
    crag = np.random.default_rng(seed + 6).normal(0, 1, (3, int(chip.max()) + 1)).astype(F)[:, chip]
    c = c * np.clip(1 + 0.16 * crag[2] * smooth(0.85, 1.4, slope), 0.5, 1.6)[..., None]
    c = mix(c, mix(lin(0.018, 0.017, 0.019), lin(0.052, 0.043, 0.040), np.clip(age, 0, 1)), fl * 0.85)
    c = c * np.clip(1 + 0.09 * lumps + 0.22 * grain + 0.24 * crest - 0.34 * hollow, 0.35, 1.9)[..., None]
    # Blocks of a hand's height to a house's: light tops, dark feet, thick on the flows and on scree.
    stony = np.clip(0.35 + 0.65 * fl + 0.5 * lies, 0, 1.2)
    c = c * np.clip(1 + 0.30 * smooth(1.0, 2.2, grain) * stony, 0, 2)[..., None]

    # Dark in every rill, pale on the edges between them; and dust-pale where a rill lets go of what it carried.
    c = c * np.clip(1 + 0.75 * np.clip(cut, -0.55, 0.45), 0.5, 1.4)[..., None]
    c = c * (1 - 0.22 * smooth(2.2, 4.2, get(a["rills"])) * (1 - 0.6 * lies))[..., None]

    # ---- the cliff under the ice: black, wet, with pale lime runs
    cliff = get(a["bay"]) * smooth(-3, 1.5, get(a["past"])) * smooth(1.0, 1.7, slope)
    streak = ndimage.gaussian_filter(px(5, 9, 0.2, 0.9), (26, 0.8), mode="nearest")
    streak /= streak.std()
    c = mix(c, c * 0.42, cliff)
    c = c * (1 + 0.42 * cliff * np.clip(streak, -1.6, 1.4))[..., None]

    # ---- snow: where it lies says carve(); at its rim it thins out to streaks and single patches between the stones
    snow = get(a["snow"])
    snow = np.maximum(snow, 0.8 * get(a["bay"]) * smooth(0.60, 0.78, up + 0.05 * lumps) * smooth(140, 175, y) * smooth(4, 16, phi))
    snow = smooth(0.22, 0.86, snow + 0.17 * grain * smooth(0.0, 0.2, snow) + 0.05 * lumps + 0.30 * np.clip(-cut, -0.5, 0.5))
    c = mix(c, mix(lin(0.40, 0.42, 0.45), lin(0.62, 0.66, 0.72), snow), np.clip(snow, 0, 1) * 0.93)
    rough = 0.92 - 0.35 * cliff

    # ---- ice
    ice_ = smooth(0.35, 0.65, get(ndimage.gaussian_filter(a["ice"].astype(F), 0.6)))
    even = h - blur(h, 7)
    lid = ndimage.maximum_filter(blur(even, 0.4), size=int(7 / S))
    deep = np.clip((get(blur(lid, 1.5) - even) - 1.0) / 6.0, 0, 1)
    ry, rx = np.gradient(blur(h, 0.9), S)
    lies_ = 1 / np.sqrt(1 + get(rx) ** 2 + get(ry) ** 2)
    face = 1 - smooth(0.40, 0.66, 0.35 * up + 0.65 * lies_ + 0.05 * lumps)
    old = lin(0.60, 0.655, 0.72)
    blue = mix(old, lin(0.10, 0.205, 0.35), smooth(0.30, 1.0, deep + 0.12 * patch))
    chip, _, _, _ = cells(seed + 7, *np.meshgrid(np.arange(N) * box[1] / N, np.arange(N) * UP[1] / N), 1.5, 1.0, 0.4)
    pick = np.random.default_rng(seed + 8)
    chips = pick.normal(0, 1, (3, int(chip.max()) + 1)).astype(F)[:, chip]
    # Every winter left a line in it, and some of them ash.
    year = y + 0.9 * patch + 0.25 * lumps + 0.06 * r
    lines = np.sin(year * 5.2) * 0.5 + np.sin(year * 2.1 + 1.0) * 0.8 + np.sin(year * 11.0 + 2 * patch) * 0.35
    blue = blue * np.clip(1 + 0.15 * lines + 0.10 * grain + 0.07 * chips[2], 0.4, 1.5)[..., None]
    soot = smooth(1.05, 1.5, lines + 0.3 * patch)
    blue = mix(blue, lin(0.16, 0.155, 0.15), soot * 0.55)
    white = lin(0.80, 0.84, 0.89) * np.clip(1 + 0.05 * lumps + 0.05 * grain - 0.25 * hollow, 0.5, 1.12)[..., None]
    # Bands of dirt that bend down the middle, and the stones it carries along its left side.
    bow = rho + 0.0016 * ((phi - 62) * rho * math.pi / 180) ** 2 + 2.5 * wide + patch
    dirt = smooth(0.35, 1.0, np.sin(bow * 0.46) + 0.35 * patch + 0.2 * grain) * 0.42
    edge = get(ndimage.distance_transform_edt(a["ice"]).astype(F) * S)
    dirt = np.clip(dirt + 0.85 * smooth(7.5, 0.5, edge + 2 * patch + lumps) * smooth(60, 10, phi), 0, 0.92)
    train = np.abs((phi - 38 - 5 * wide) * rho * math.pi / 180 + 2 * patch)
    dirt = np.clip(dirt + 0.75 * smooth(3.6, 0.8, train + 0.9 * lumps), 0, 0.92)
    white = white * np.clip(1 + 0.05 * chips[2] * smooth(0.0, 0.5, deep), 0.8, 1.1)[..., None]
    white = mix(white, lin(0.20, 0.18, 0.165) * np.clip(1 + 0.3 * grain, 0.4, 1.8)[..., None], dirt)
    crack = smooth(0.22, 0.9, -near_ + 0.06 * lumps)
    blue = mix(blue, lin(0.04, 0.115, 0.21), crack * 0.85)
    glacier = mix(white, blue, np.clip(face * 0.9 + 0.8 * smooth(0.45, 0.8, deep) + 0.8 * crack, 0, 1))
    c = mix(c, glacier, ice_)
    rough = mix(rough, mix(0.80, 0.34, face), ice_)

    # ---- lava: white in the middle, plates of crust that drift on it, red at its sides and on the rock beside it
    heat = get(a["heat"])
    bank = get(a["bank"])
    # Open melt only in the middle, its rim torn by plates; the crust beside it is black, with the heat in its cracks.
    plates = smooth(-0.3, 1.2, px(6, 6, 0.8, 1.6))
    melt = smooth(0.34, 0.92, heat - 0.36 * plates + 0.05 * grain) * np.clip(0.42 + 0.62 * heat, 0, 1)
    veins = smooth(0.84, 0.985, 1 - np.abs(px(7, 3.4, 0.45, 1.3))) * smooth(0.02, 0.4, heat) * 0.46
    hot = np.clip(np.maximum(melt, veins), 0, 1)
    # Its red light on the rock: strong on the banks, still there a dozen metres off, more in the hollows than on what looks away.
    spill = 0.27 * np.exp(-np.maximum(bank - 0.5, 0) / 6.5) * np.clip(1 + 0.25 * lumps - 0.8 * cut + 0.25 * hollow - 0.3 * crest, 0.35, 1.5) * (1 - ice_)
    # Round it lies what it built last: black, and not yet weathered.
    c = mix(c, lin(0.017, 0.016, 0.018) * np.clip(1 + 0.35 * grain, 0.5, 2)[..., None], smooth(10, 3.5, bank + 2.2 * patch + lumps) * 0.8 * (1 - ice_))
    c = mix(c, lin(0.020, 0.018, 0.019), smooth(0.06, 0.25, heat) * 0.9)
    hot = np.maximum(hot, np.where(heat < 0.05, spill, spill * 0.7))
    hot = np.where(hot < 0.035, 0, hot)
    alpha = np.where(hot > 0, 0.5 - 0.5 * hot, 0.5 + 0.5 * np.clip(rough, 0.05, 1))
    # A jump between the two would leave a seam once the picture is made smaller: rock right beside heat is fully rough.
    # ---- slopes: what the land has and the mesh has not, and grain finer than the land knows
    fine = ndimage.gaussian_filter(grain, 0.6)
    bump = (0.055 * fine * (0.5 + stony) + 0.16 * lumps * 0.5) * (1 - ice_) + (0.018 * fine + 0.05 * lumps) * ice_ + 0.05 * cliff * streak
    ry, rx = np.gradient(q, S)
    hi = np.stack([get(rx), get(ry)], -1)
    low = blur(h, 0.75)
    ly, lx = np.gradient(low, S)
    lo = np.stack([get(lx), get(ly)], -1)
    sx, sy = tangent(hi, lo, box)
    by, bx = np.gradient(bump, UP[1] / N, box[1] / N)
    # Broken ice has flat faces that each look their own way; broken rock a little too.
    flat = 0.20 * ice_ * np.clip(face + 0.4 * deep, 0.15, 1) + 0.16 * (1 - ice_) * smooth(0.85, 1.5, slope) * (1 - 0.6 * lies)
    sx = sx + bx * 0.55 + mix(crag[0], chips[0], ice_) * flat
    sy = sy + by * 0.55 + mix(crag[1], chips[1], ice_) * flat
    return np.clip(c, 0.008, 0.95), alpha.astype(F), np.clip(sx, -1.6, 1.6), np.clip(sy, -1.6, 1.6), ice_.astype(F)


def tangent(hi, lo, box):
    """How far the land leans from the mesh, along the picture's own two ways (as the shader's bendByUv lays it on)."""
    unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
    # (right, up, towards)
    nh = unit(np.stack([-hi[..., 0], np.ones_like(hi[..., 0]), -hi[..., 1]], -1))
    nl = unit(np.stack([-lo[..., 0], np.ones_like(lo[..., 0]), -lo[..., 1]], -1))
    u = np.array([1 / box[1], 0, 0], F)
    v = np.array([0, math.cos(TILT) / UP[1], -math.sin(TILT) / UP[1]], F)
    a = u - nl * (nl @ u)[..., None]
    b = v - nl * (nl @ v)[..., None]
    k = np.maximum(np.linalg.norm(a, axis=-1), np.linalg.norm(b, axis=-1))[..., None] + 1e-9
    a, b = a / k, b / k
    d = nh / np.maximum((nh * nl).sum(-1, keepdims=True), 0.25) - nl
    aa, ab, bb = (a * a).sum(-1), (a * b).sum(-1), (b * b).sum(-1)
    da, db = (d * a).sum(-1), (d * b).sum(-1)
    det = np.maximum(aa * bb - ab * ab, 0.02)
    # The layer stores slopes, which point the other way.
    return -(da * bb - db * ab) / det, -(db * aa - da * ab) / det


def srgb(c):
    return np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - 0.055).astype(F)


def look(name, c, alpha, sx, sy, h, box):
    """The picture under the sun of the library's hold, to judge it by itself."""
    r, t = seen(h, box)
    low = blur(h, 0.3)
    gy, gx = np.gradient(low, S)
    n = np.stack([-at(gx, r, t), np.ones((N, N), F), -at(gy, r, t)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    sun = np.array([-0.483, 0.5, 0.718])
    lit = np.clip(n @ sun, 0, 1) * 3.0
    sky = 0.45 * (0.6 + 0.4 * n[..., 1])
    hot = np.clip(1 - 2 * alpha, 0, 1)[..., None]
    out = c * (lit[..., None] * np.array([1, 0.87, 0.7]) + sky[..., None] * np.array([0.8, 0.95, 1.25])) + hot**2.2 * 6 * np.array([1, 0.36, 0.06])
    im = Image.fromarray((srgb(np.clip(out * 0.95 / (1 + out * 0.35), 0, 1))[::-1] * 255).astype(np.uint8))
    im.resize((int(1400 * box[1] / UP[1]), 1400), Image.LANCZOS).save(f"{OUT}/look-{name}.jpg", quality=90)


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    keep = f"{WORK}/land.npz"
    lib = library()
    if "--only" in sys.argv and os.path.exists(keep):
        z = dict(np.load(keep))
        h, a = z.pop("h"), z
    else:
        h, a = fire(lib)
        h, a["heat"], a["bank"], ways = lava(lib, h, a)
        h, a["ice"], lips, a["gates"] = ice(lib, h, a)
        a["heat"] = np.where(a["ice"], 0, a["heat"]).astype(F)
        # Where the young lava comes nearest to the ice: there it steams.
        gap = ndimage.distance_transform_edt(~a["ice"]).astype(F) * S
        meets = []
        for p in ways:
            r, t = (p[:, 0] + 0.5 - N / 2) * S, (p[:, 1] + 0.5 - N / 2) * S
            d = at(gap, r, t)
            k = int(np.argmin(d))
            meets.append([round(float(v), 1) for v in (r[k], t[k], at(h, r[k], t[k])[0], d[k])])
        json.dump({"lips": lips, "meets": meets, "crater": [0, 0, float(at(h, 0, 0)[0])]}, open(f"{OUT}/place.json", "w"), indent=1)
        say("land done", lips)
        np.savez(keep, h=h, **a)
    h.astype(F).tofile(f"{WORK}/land.f32")
    # How open each place lies to the sky, from the shape at four sizes.
    open_ = 1.0
    for size, k in ((1.5, 0.20), (4, 0.10), (12, 0.035)):
        open_ = open_ - np.clip((blur(h, size) - h) * k, 0, 0.45)
    masks = np.stack([np.clip(open_, 0.12, 1), a["ice"].astype(F), np.clip(a["heat"], 0, 1)], -1)
    (masks * 255).astype(np.uint8).tofile(f"{WORK}/masks.u8")
    json.dump({"n": N, "cell": S, "tilt": TILT, "left": LEFT, "right": RIGHT, "up": UP}, open(f"{WORK}/frame.json", "w"))
    carve(lib, h, a)
    for name, box, seed in (("left", LEFT, 100), ("right", RIGHT, 200)):
        c, alpha, sx, sy, ice_ = paint(h, a, box, seed)
        look(name, c, alpha, sx, sy, h, box)
        np.savez(f"{WORK}/paint-{name}.npz", c=srgb(c), r=alpha, sx=sx.astype(F), sy=sy.astype(F))
        say("painted", name)


if __name__ == "__main__":
    main()
