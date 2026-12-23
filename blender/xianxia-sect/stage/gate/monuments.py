"""The two swords in their plinths, the guardian lions, the war banners. box.sh run gate/monuments.py"""
import json
import math
import os
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np

import kit
from kit import NAMES, OUT, STAGE, Part, R, Relief, S, T, blur, box, cut, extrude, face_normals, fbm, join, lathe, many, mid, noise, page, put, quads, ring, smooth, spline, stone, thin, tube
from carving import cut_text, dragon, two_sided
from props import strips

C = 'monuments'
g = np.random.default_rng(61)
STEEL = 'steel' if 'steel' in NAMES else 'iron'
LEAF = 'gold_leaf' if 'gold_leaf' in NAMES else 'gilt'
GOLD = 'cloth_gold' if 'cloth_gold' in NAMES else 'cloth_red'


# How wide a banner hangs against how wide it was cut.
SLACK = 0.76


# ------------------------------------------------------------ cloth
def cloth(w, h, nx, ny, seed, blow=0.1, tear=0.35, mat='cloth_red', swallow=0.0):
    """Old silk hung from hooks closer together than it is wide, so it falls in folds: four between the hooks, which run
    into two or three deep ones on the way down. The breeze holds the hem off the plumb line and turns it a little.
    Hangs from its top edge along x (origin at the middle of that edge). Returns it, its flat places and the whole sheet."""
    r = np.random.default_rng(seed)
    u, v = np.meshgrid(np.linspace(-0.5, 0.5, nx + 1), np.linspace(0, 1, ny + 1), indexing='ij')
    x, z = u * w, -v * h
    if swallow:
        z = z * (1 - swallow * (1 - np.abs(u) * 2) * smooth(0.6, 1.0, v))
    ids = np.arange((nx + 1) * (ny + 1)).reshape(nx + 1, ny + 1)
    # The hem is in rags. Some tears are deep, most are short; what hangs between two of them ends on a slant.
    long_, i = np.ones(nx), 0
    while i < nx:
        k = int(r.integers(4, 10))
        s_ = np.arange(i, min(nx, i + k))
        long_[s_] = 1 - tear * (0.10 + 0.9 * r.random() ** 1.7) + (s_ - i) * r.normal(0, 0.010) + r.normal(0, 0.006, len(s_))
        i += k
        if i < nx:
            long_[i - 1] = min(long_[i - 1], 1 - tear * r.uniform(0.35, 1.25))
    cv = (np.arange(ny) + 0.5) / ny
    f = quads(ids).reshape(nx, ny, 4)
    f = f[cv[None] < long_[:, None]]
    # Loosen the grid near the tears so no edge is a staircase.
    loose = smooth(0.45, 0.9, v)
    x = x + r.normal(0, 0.22, x.shape) * (w / nx) * loose * (np.abs(u) < 0.49)
    z = z + r.normal(0, 0.45, z.shape) * (h / ny) * loose
    ph = r.uniform(0, 6.28, 6)
    at = lambda ku, kv, o: noise(np.stack([u * ku, v * kv, u * 0 + o], -1), seed)
    a = 2 * math.pi * 4 * u + ph[0] + 0.8 * at(1.5, 2.0, 1.0)
    b = 2 * math.pi * (2.3 * u) + ph[1] + 1.3 * v + 1.1 * at(1.2, 1.6, 2.0)
    down = smooth(0.05, 0.8, v)
    y = 0.060 * (np.sin(a) + 0.28 * np.sin(2 * a + ph[2])) * (1 - 0.72 * down) * (0.7 + 0.5 * at(3, 1.2, 3.0))
    y = y + 0.125 * (np.sin(b) + 0.22 * np.sin(2 * b + ph[3])) * down * (0.75 + 0.5 * at(2, 1.5, 4.0))
    y = y + 0.05 * v * np.sin(v * 11 + u * 3 + ph[4])
    # The cloth keeps its length, so what a fold takes up it loses in width.
    du = w / nx
    step = np.sqrt(np.maximum(du * du - np.diff(y, axis=0) ** 2, 0.03 * du * du))
    X = np.concatenate([np.zeros((1, ny + 1)), np.cumsum(step, 0)])
    X = X - X.mean(0)
    X = X * np.where(v < 0.04, SLACK * w / np.maximum(np.ptp(X, axis=0), 1e-6), 1)
    air = 0.38 + 0.62 * smooth(-0.075, 0.075, -y + 0.05 * v * np.sin(v * 11 + u * 3 + ph[4]))  # no light finds its way into a fold
    turn = math.radians(r.uniform(12, 26)) * r.choice([-1, 1]) * v ** 1.3
    X, y = X * np.cos(turn) - y * np.sin(turn), X * np.sin(turn) + y * np.cos(turn)
    y = y + blow * h * v ** 1.7
    X = X + 0.35 * blow * h * v ** 1.8 + (x - u * w)
    co = np.stack([X, y, z * (1 - 0.35 * blow * v)], -1).reshape(-1, 3)
    # Drop scraps that hang on nothing.
    lab = np.arange(len(co))
    for _ in range(400):
        m_ = lab[f].min(1)
        new = lab.copy()
        np.minimum.at(new, f.reshape(-1), np.repeat(m_, 4))
        if (new == lab).all():
            break
        lab = new
    f = f[np.isin(lab[f[:, 0]], lab[ids[:, 0]])]
    used = np.unique(f)
    re = np.full(len(co), -1)
    re[used] = np.arange(len(used))
    p = Part(co[used], re[f], np.stack([u * w, (1 - v) * h], -1).reshape(-1, 2)[f], mat)
    p.m[:, 0] = air.reshape(-1)[used]
    p.m[:, 3] = np.clip(0.55 * v.reshape(-1)[used] ** 1.5, 0, 1)
    if face_normals(p.v, p.f)[:, 1].sum() > 0:
        p.flip()
    rest = np.stack([x, z], -1).reshape(-1, 2)[used]
    weather(p, rest, w, h, seed)
    return p, rest, co.reshape(nx + 1, ny + 1, 3)


def weather(p, q, w, h, seed):
    """What sun and rain did to a cloth, at its flat places q: bleached above, brown below, tide marks, thin patches
    that let the light through (the page reads those from the growth mask)."""
    f = lambda k, o, sd: fbm(np.stack([q[:, 0] * k, q[:, 1] * k * 0.55, q[:, 0] * 0 + sd], 1), o, seed + sd)
    down = np.clip(-q[:, 1] / h, 0, 1)
    pale = np.clip(0.55 * smooth(0.55, 0.0, down) + 0.9 * f(1.1, 3, 1) + 0.15, 0, 1)
    dirt = np.clip(0.75 * smooth(0.55, 1.0, down) + 0.8 * f(1.7, 3, 2), 0, 1)
    tide = np.exp(-((f(0.7, 2, 3) - 0.12) / 0.045) ** 2) * 0.45
    streak = np.clip(noise(np.stack([q[:, 0] * 7, q[:, 1] * 0.5, q[:, 0] * 0], 1), seed + 5), 0, 1) * 0.5
    c = np.array([0.80, 0.80, 0.80]) * (1 - pale[:, None]) + np.array([1.25, 1.55, 1.50]) * pale[:, None]
    p.c = np.clip(c * ((1 - 0.55 * dirt) * (1 - tide) * (1 - streak))[:, None] * (1 + dirt[:, None] * np.array([0.0, 0.25, 0.0])), 0.05, 2)
    thin_ = np.clip(0.35 + 1.0 * f(1.4, 3, 7) + 0.5 * smooth(0.6, 1.0, down) - 0.4 * dirt, 0.05, 1)
    p.m[:, 2] = thin_


def emblem(sheet, w, h, cy, r, mat):
    """The sun lying in the moon, sewn on both faces: flat shapes laid onto the hung cloth."""
    nx, ny = sheet.shape[0] - 1, sheet.shape[1] - 1

    def on(q, off):
        gu, gv = (q[:, 0] / w + 0.5) * nx, -q[:, 1] / h * ny
        i, j = np.clip(gu.astype(int), 0, nx - 1), np.clip(gv.astype(int), 0, ny - 1)
        a, b = (gu - i)[:, None], (gv - j)[:, None]
        A, B, D, E = sheet[i, j], sheet[i + 1, j], sheet[i, j + 1], sheet[i + 1, j + 1]
        p = (A * (1 - a) + B * a) * (1 - b) + (D * (1 - a) + E * a) * b
        n = np.cross(B - A, D - A)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        return p + n * off
    k = 40
    # Outer edge of the crescent, then its inner edge, stitched as a strip.
    a0 = math.radians(28)
    ang = np.linspace(math.pi - a0, 2 * math.pi + a0, k)
    out = np.stack([np.cos(ang), np.sin(ang)], 1) * r
    tip0, tip1 = out[0], out[-1]
    c = np.array([0, r * 0.42])
    ra = np.linalg.norm(tip0 - c)
    b0, b1 = math.atan2(*(tip0 - c)[::-1]), math.atan2(*(tip1 - c)[::-1])
    b0 = b0 if b0 > 0 else b0 + 2 * math.pi
    an = np.linspace(b0, 2 * math.pi + b1, k)
    inn = c + np.stack([np.cos(an), np.sin(an)], 1) * ra
    V = [np.stack([out, (out + inn) / 2, inn]).reshape(-1, 2)]
    F = [quads(np.arange(3 * k).reshape(3, k))]
    m = 64
    a_ = np.arange(m) * 2 * math.pi / m
    rr = r * (0.36 + 0.24 * np.maximum(0, np.cos(a_ * 8)) ** 2)
    sun = c + np.stack([np.cos(a_), np.sin(a_)], 1) * rr[:, None]
    core = c + np.stack([np.cos(a_), np.sin(a_)], 1) * r * 0.20
    V.append(np.concatenate([core, sun]))
    ids = np.arange(2 * m).reshape(2, m)[:, np.arange(m + 1) % m] + 3 * k
    F.append(quads(ids))
    V.append(c[None])
    F.append(np.array([[3 * k + 2 * m, 3 * k + (i + 1) % m, 3 * k + i, -1] for i in range(m)]))
    q = np.concatenate(V) + np.array([0, cy])
    F = np.concatenate(F)
    parts = []
    for off in (0.012, -0.012):
        p = Part(on(q, off), F.copy(), None, mat)
        p.uv = q[np.maximum(p.f, 0)]
        n = face_normals(p.v, p.f)
        ref = np.cross(sheet[nx // 2 + 1, 5] - sheet[nx // 2, 5], sheet[nx // 2, 6] - sheet[nx // 2, 5]) * np.sign(off)
        # The strip and the disc may be wound differently: turn each face the way it looks.
        bad = n @ ref < 0
        f = p.f.copy()
        f[bad & (f[:, 3] >= 0)] = p.f[bad & (f[:, 3] >= 0)][:, ::-1]
        t3 = bad & (p.f[:, 3] < 0)
        f[t3, :3] = p.f[t3][:, 2::-1]
        p.f = f
        v_ = np.clip(-q[:, 1] / h, 0, 1)
        p.m[:, 3] = np.clip(0.55 * v_ ** 1.5, 0, 1)
        weather(p, q, w, h, 3)
        p.c = p.c.min(1, keepdims=True) * np.array([1.0, 0.66, 0.50])  # the gold thread has gone dull
        p.m[:, 2] *= 0.3
        parts.append(p)
    return join(parts)


# ------------------------------------------------------------ plinths
def plinth(text, seed):
    """Stone drum the sword stands in: stepped foot, a die with two cut characters, a cracked crown. Front is -y."""
    w, d = 5.2, 3.7
    out = [stone((w, d, 0.42), seed, 0.6, 0.02, 0.14, mat='carved').move(0, 0, 0.15),
           stone((w - 0.5, d - 0.5, 0.36), seed + 1, 0.6, 0.02, 0.12, mat='carved').move(0, 0, 0.53)]
    # A course of upturned petals.
    pet = extrude([(-0.17, 0.0), (-0.19, 0.16), (-0.10, 0.28), (0, 0.33), (0.10, 0.28), (0.19, 0.16), (0.17, 0.0)], 0.10, 0.035, 'carved').rot('X', 90).rot('X', -14)
    M = []
    for s in (-1, 1):
        for k in range(11):
            M.append(T((k - 5) * 0.40, s * (d / 2 - 0.42), 0.70) @ R('Z', 0 if s < 0 else 180))
        for k in range(7):
            M.append(T(s * (w / 2 - 0.42), (k - 3) * 0.40, 0.70) @ R('Z', 90 * s))
    out.append(many(pet, np.array(M)))
    out.append(box((w - 0.98, d - 0.98, 0.5), 0.02, mat='carved').move(0, 0, 0.8))
    bw, bd, bh = w - 0.95, d - 0.95, 1.28
    die = stone((bw, bd, bh), seed + 2, 0.30, 0.02, 0.12, mat='carved').move(0, 0, 0.92 + bh / 2)
    die.v[:, 1] += np.where((die.v[:, 1] < -bd / 2 + 0.12) & (np.abs(die.v[:, 0]) < bw / 2 - 0.10) & (np.abs(die.v[:, 2] - 0.92 - bh / 2) < bh / 2 - 0.06), 0.10, 0)
    out.append(die)
    face = cut_text(bw - 0.16, bh - 0.10, text, 0.80, seed, 3600, depth=0.085, spacing=1.5)
    out.append(face.move(0, -bd / 2 - 0.004, 0.92 + bh / 2))
    # The crown has burst where the blade went in: cracks run out from the wound to the rim, every piece has shifted.
    z = 0.92 + bh + 0.30
    r = np.random.default_rng(seed)
    hw, hd = (w - 0.35) / 2, (d - 0.35) / 2
    n_ = 9
    A = (np.arange(n_) + r.uniform(-0.32, 0.32, n_)) * 2 * math.pi / n_
    edge = lambda a: min(hw / max(abs(math.cos(a)), 1e-6), hd / max(abs(math.sin(a)), 1e-6))
    ray = {k: [(q * edge(A[k]), A[k] + r.normal(0, 0.10) * (0 < i < 4)) for i, q in enumerate((0.17, 0.36, 0.56, 0.78, 1.0))] for k in range(n_)}
    for k in range(n_):
        a0, a1 = A[k], A[(k + 1) % n_] + (2 * math.pi if k == n_ - 1 else 0)
        mid_a = (a0 + a1) / 2
        left = [(q * math.cos(a), q * math.sin(a)) for q, a in ray[k]]
        right = [(q * math.cos(a), q * math.sin(a)) for q, a in ray[(k + 1) % n_]]
        corner = [(sx * hw, sy * hd) for sx in (-1, 1) for sy in (-1, 1) if a0 < math.atan2(sy * hd, sx * hw) % (2 * math.pi) < a1 or a0 < math.atan2(sy * hd, sx * hw) % (2 * math.pi) + 2 * math.pi < a1 or a0 < math.atan2(sy * hd, sx * hw) % (2 * math.pi) - 2 * math.pi < a1]
        corner.sort(key=lambda c: (math.atan2(c[1], c[0]) - a0) % (2 * math.pi))
        o = np.array(left + corner + right[::-1])
        m_ = o.mean(0)
        o = m_ + (o - m_) * r.uniform(0.968, 0.988)
        piece = extrude(o, 0.34, 0.022, 'carved')
        # Prised up on the side of the wound, sunk at the rim.
        up_, tw = r.uniform(0.012, 0.050), r.normal(0, 0.008)
        away = piece.v[:, 0] * math.cos(mid_a) + piece.v[:, 1] * math.sin(mid_a)
        across = -piece.v[:, 0] * math.sin(mid_a) + piece.v[:, 1] * math.cos(mid_a)
        piece.v[:, 2] += up_ * (1.6 - away) + tw * across + 0.012 * fbm(piece.v * 1.6 + k, 3, seed + k)
        piece.v[:, :2] += np.array([math.cos(mid_a), math.sin(mid_a)]) * r.uniform(0.0, 0.03)
        out.append(piece.move(0, 0, 0.92 + bh + 0.15))
    for k in range(7):
        a = k * 51 + r.uniform(-14, 14)
        L, q = r.uniform(0.35, 0.75), r.uniform(0.22, 0.42)
        c = stone((q * 1.5, L, 0.42), seed + 10 + k, 0.35, 0.01, 0.10, rough=0.035, mat='carved')
        c = cut(c, [((0, L * 0.18, 0.10), (r.uniform(-0.3, 0.3), -0.75, 0.75)), ((q * 0.4, 0, 0), (0.9, r.uniform(-0.5, 0.5), 0.3))])
        out.append(c.rot('X', r.uniform(8, 26)).move(0, -0.80 - r.uniform(0, 0.12), z + r.uniform(-0.02, 0.10)).rot('Z', a))
    p = join(out)
    p.grow(np.where(np.isin(np.arange(len(p.v)), np.unique(p.f[p.mat == mid(LEAF)][:, :3])), 0, 0.22 + 0.55 * fbm(p.v * 0.9 + seed, 4, seed) + 0.25 * smooth(0.6, 0, p.v[:, 2])))
    # Old grey granite: rust and soot washed down from the blade, a tide line of splashed mud, no two stones alike.
    a = np.arctan2(p.v[:, 1], p.v[:, 0])
    run = np.clip(1.5 * noise(np.stack([a * 7, p.v[:, 2] * 0.45, a * 0 + seed], 1), 3) + 0.1, 0, 1)
    blot = np.clip(0.5 + 0.9 * fbm(p.v * 1.3 + seed, 3, seed + 2), 0, 1)
    k = 0.50 * (1 - 0.45 * run) * (0.72 + 0.42 * blot) * (1 - 0.35 * smooth(0.55, 0.0, p.v[:, 2]))
    rust = run * np.clip(1.25 - np.hypot(p.v[:, 0] / 1.9, p.v[:, 1] / 1.4), 0, 1) * smooth(1.4, 2.4, p.v[:, 2])
    p.c = k[:, None] * (np.array([0.90, 0.99, 1.06]) * (1 - rust[:, None]) + np.array([1.05, 0.70, 0.48]) * rust[:, None])
    return p, z


def grip(z0, L, r0, r1, seed, wrap='rope', core='timber_dark'):
    """A long handle bound crosswise with cord."""
    out = [lathe([(r0, z0), (r0 * 1.04, z0 + L * 0.25), (r1 * 1.05, z0 + L * 0.7), (r1, z0 + L)], 16, core)]
    turns = 7
    t = np.linspace(0, 1, turns * 12 + 1)
    for s in (-1, 1):
        a = s * t * turns * 2 * math.pi
        rr = np.interp(t, [0, 1], [r0, r1]) * 1.06 + 0.012 * np.sin(a * 2)
        out.append(tube(np.stack([np.cos(a) * rr, np.sin(a) * rr, z0 + 0.03 + t * (L - 0.06)], 1), 0.034, 5, mat=wrap))
    return join(out)


def mask_guard(w, h, thick, seed, mat='bronze', wings=1.0):
    """A beast's face that swallows the blade, horns swept out into the cross guard."""
    r = Relief(w * 1.08, h * 1.25, 0.012)
    H = 0.2
    s_ = w / 3.0
    def both(pts, rad, hei, sh=0.5):
        for s in (-1, 1):
            r.stroke(spline([(x * s * s_, y * s_) for x, y in pts], 24), np.asarray(rad) * s_, hei, sh)
    both([(0.0, 0.10), (0.45, 0.14), (0.85, 0.02), (1.20, 0.10), (1.42, 0.38 * wings)], [0.36, 0.30, 0.20, 0.15, 0.03], [H, H * 0.95, H * 0.8, H * 0.7, H * 0.45])
    both([(0.55, -0.10), (0.95, -0.20), (1.18, -0.10), (1.10, 0.02)], [0.14, 0.12, 0.07, 0.03], [H * 0.8, H * 0.7, H * 0.5, H * 0.4])
    both([(0.10, 0.30), (0.30, 0.36), (0.42, 0.24)], [0.05, 0.085, 0.03], H * 1.45)
    both([(0.24, 0.16), (0.245, 0.16)], 0.095, H * 1.5)
    both([(0.05, -0.12), (0.22, -0.18), (0.32, -0.36), (0.28, -0.46)], [0.10, 0.09, 0.06, 0.015], H * 1.25)
    both([(0.40, 0.30), (0.55, 0.50), (0.50, 0.62)], [0.09, 0.06, 0.015], H * 1.0)
    r.stroke([(0, 0.24 * s_), (0, -0.10 * s_)], [0.07 * s_, 0.13 * s_], H * 1.6)
    for x in np.linspace(-0.2, 0.2, 5):
        r.stroke([(x * s_, -0.20 * s_), (x * s_, -0.40 * s_)], [0.045 * s_, 0.012], H * 1.1)
    p = two_sided(r, thick, 3400, mat)
    return p


def forged(pts, z, xs, ys, lip, side, r, seed):
    """A blade hammered out of one bar: a section carried down z, its lip nicked, its flats never quite flat."""
    n, k = len(z), len(pts)
    V = np.zeros((n, k, 3))
    nick = {q: 0.010 * r.random(n) for q in (-1, 1)}
    for q in (-1, 1):
        for _ in range(9):  # where it met other blades
            i, d = r.integers(4, n - 6), r.uniform(0.025, 0.095)
            nick[q][i] += d
            nick[q][i + 1] += d * r.uniform(0.1, 0.7)
    for i in range(n):
        V[i] = np.stack([xs(i) - np.where(lip, side * np.where(side > 0, nick[1][i], nick[-1][i]), 0), ys(i), np.full(k, z[i])], 1)
    dent = 0.013 * fbm(np.stack([V[..., 0] * 1.5, V[..., 2] * 0.9, np.sign(V[..., 1])], -1), 3, seed) * (~lip)[None]
    V[..., 1] *= 1 + dent / np.maximum(np.abs(V[..., 1]), 0.03)
    ids = np.arange(n * k).reshape(n, k)[:, np.arange(k + 1) % k]
    p = Part(V.reshape(-1, 3), quads(ids), None, STEEL)
    c = p.v[p.f].mean(1) - np.repeat(V.mean(1), k, 0)[p.f[:, 0]]
    if np.sum(face_normals(p.v, p.f)[:, :2] * c[:, :2]) < 0:
        p.flip()
    p.uv = np.stack([p.v[p.f][..., 0], p.v[p.f][..., 2]], -1)
    return p


def temper(p, seed, ground):
    """Dark steel: cloudy bands from the forge, bright where it was ground (a number per point of the section), rust in runs under the guard and the chains
    and in a crust where it stands in wet stone."""
    x, y, z = p.v[:, 0], p.v[:, 1], p.v[:, 2]
    f = lambda a, b, o, sd: fbm(np.stack([x * a, np.sign(y) * 3.0, z * b], 1), o, seed + sd)
    band = 0.5 + 0.5 * np.sin(x * 21 + 5 * f(1.2, 0.5, 3, 1) + z * 0.6)
    k = 0.24 + 0.10 * band + 0.34 * f(1.6, 0.6, 3, 2) + 0.10 * noise(np.stack([x * 14, np.sign(y) * 2, z * 0.5], 1), seed + 9)
    keen = np.resize(ground, len(p.v)) * (0.65 + 0.7 * np.clip(f(3, 1.1, 3, 6) + 0.4, 0, 1))
    # The sky it mirrors is many times brighter than the shaded court: dark steel has to be very dark.
    k = np.clip(k * 1.05, 0.14, 0.72) * (1 - keen) + 1.95 * keen
    run = smooth(0.02, 0.55, noise(np.stack([x * 5.5, np.sign(y) * 2, z * 0.12], 1), seed + 7)) * smooth(-5.2, -0.4, z + 2.2 * noise(np.stack([x * 4, y * 0, y * 0], 1), seed + 8))
    crust = smooth(-6.9, -8.4, z + 0.8 * f(2.5, 0.6, 3, 4))
    patch_ = smooth(0.30, 0.62, f(1.5, 0.45, 4, 5))
    p.grow(np.clip(0.95 * run + 0.9 * crust + 0.6 * patch_, 0, 1) * (1 - 0.6 * keen))
    p.c = k[:, None] * np.array([0.95, 1.0, 1.08])
    # Even black steel would turn pale under so bright a sky. Gate and cliff close half of it off, which the mirror light
    # does not know: say it here, and let only the ground edges and ridges see all of it.
    p.m[:, 0] = np.clip(0.02 + keen, 0, 1)


def heaven_sword():
    """倚天: a straight double-edged jian. The guard sits at z = 0, the blade goes down 11 m, the hilt up. Returns the
    blade, the rest and how far up the rest reaches."""
    L = 9.6
    n = 110
    z = -np.linspace(0.0, L, n)
    t = np.linspace(0, 1, n)
    half = 0.72 - 0.07 * t
    thick = 0.33 - 0.06 * t
    # Half a section: the blunted lip, the ground edge, the long flat that rises to the ridge.
    sec = np.array([(1.0, 0.055), (0.965, 0.13), (0.80, 0.42), (0.62, 0.573), (0.44, 0.726), (0.24, 0.896), (0.05, 0.985)])
    pts = np.array([(x, y) for x, y in sec] + [(0.0, 1.0)] + [(-x, y) for x, y in sec[::-1]] + [(-x, -y) for x, y in sec] + [(0.0, -1.0)] + [(x, -y) for x, y in sec[::-1]])
    r = np.random.default_rng(5)
    blade = forged(pts, z, lambda i: pts[:, 0] * half[i], lambda i: pts[:, 1] * thick[i], np.abs(pts[:, 0]) > 0.9, np.sign(pts[:, 0]), r, 5)
    temper(blade, 5, smooth(0.80, 0.97, np.abs(pts[:, 0])) + 0.55 * (np.abs(pts[:, 0]) < 0.06))
    parts = []
    # Seven stars let into the ridge, joined by a line.
    star = lathe([(0.0, 0.05), (0.075, 0.045), (0.115, 0.02), (0.12, -0.02)][::-1], 12, 'bronze').rot('X', 90)
    P = [(0.0, -1.5), (0.16, -2.2), (-0.12, -2.95), (0.10, -3.7), (-0.16, -4.35), (0.12, -5.1), (0.0, -5.9)]
    for s in (1, -1):
        for x, y in P:
            parts.append(star.copy().scale(1.15, s, 1.15).move(x, -s * (0.320 - 0.36 * abs(x)), y))
        parts.append(tube([(x, -s * (0.320 - 0.36 * abs(x)), y) for x, y in P], 0.020, 5, mat='bronze'))
    parts.append(kit.sculpted('hilt_jian', mask_guard(3.1, 1.15, 0.62, 3, wings=1.25), 3600, 0, 0).move(0, 0, 0.15))
    parts.append(lathe([(0.34, 0.48), (0.36, 0.55), (0.32, 0.62), (0.34, 0.70), (0.28, 0.76)], 20, 'bronze'))
    parts.append(grip(0.72, 2.0, 0.26, 0.23, 1))
    parts.append(lathe([(0.25, 2.66), (0.31, 2.72), (0.29, 2.80), (0.36, 2.88)], 20, 'bronze'))
    r_ = Relief(1.45, 1.25, 0.012)
    for s in (-1, 1):
        r_.curl(s * 0.30, -0.10, 0.27, math.pi / 2, 1.3, 0.085, 0.2, s, spline([(s * 0.02, -0.55), (s * 0.35, -0.50), (s * 0.57, -0.25), (s * 0.30, 0.17)], 14))
    r_.stroke(spline([(0, -0.55), (0, 0.0), (0, 0.42)], 10), [0.24, 0.27, 0.16], 0.2)
    r_.stroke([(0, 0.18), (0.001, 0.18)], 0.17, 0.27)
    parts.append(two_sided(r_, 0.50, 1800, 'bronze').move(0, 0, 3.40))
    parts.append(strips(6, 4, 3.4, (0, 0, 2.85)))
    parts.append(strips(3, 14, 2.0, (0, 0, 0.75)))
    return blade, join(parts), 3.98


def dragon_saber():
    """屠龍: a heavy curved dao, one edge, a back as thick as a wall. The guard sits at z = 0."""
    n = 110
    t = np.linspace(0, 1, n)
    L = 9.6
    zc = -t * L
    # The back runs nearly straight and hooks; the edge swells out as it goes down. Edge towards -x.
    back = 0.62 + 0.20 * np.sin(t * math.pi * 0.9) + 0.16 * t
    edge = -0.72 - 0.75 * np.sin(np.clip(t * 1.15, 0, 1) * math.pi * 0.62) ** 1.6
    bow = -0.55 * t ** 2 + 0.28 * t
    r = np.random.default_rng(8)
    notch = np.zeros(n)
    for q in (0.10, 0.20, 0.30):
        notch += 0.10 * np.exp(-((t - q) / 0.014) ** 2)
    # From the lip: the ground edge, the flat, the fuller, the thick back with its broken arris.
    sec = [(0.0, 0.016), (0.03, 0.045), (0.17, 0.125), (0.31, 0.143), (0.45, 0.161), (0.58, 0.178), (0.655, 0.135), (0.79, 0.140), (0.845, 0.215), (0.965, 0.225), (1.0, 0.18)]
    pts = np.array(sec + [(a, -b) for a, b in sec[::-1]])
    blade = forged(pts, zc, lambda i: bow[i] + edge[i] + (back[i] - notch[i] * (pts[:, 0] > 0.9) - edge[i]) * pts[:, 0], lambda i: pts[:, 1], pts[:, 0] < 0.02, np.full(len(pts), -1.0), r, 8)
    temper(blade, 8, np.interp(pts[:, 0], [0, 0.03, 0.17, 0.25, 0.56, 0.58, 0.60, 0.80, 0.845, 0.90, 0.96, 0.965, 1.0], [1, 1, 0.5, 0, 0, 0.45, 0, 0, 0.5, 0.05, 0.05, 0.6, 0.6]))
    parts = []
    # A dragon coiled down the flat, forged in one with it.
    rel = Relief(1.7, 6.8, 0.013)
    body = [(0.18, 3.1), (-0.28, 2.6), (0.10, 1.95), (0.34, 1.3), (-0.22, 0.65), (-0.34, 0.0), (0.26, -0.65), (0.22, -1.35), (-0.30, -1.95), (-0.15, -2.45), (0.10, -2.55)]
    dragon(rel, body, 0.155, 0.10, 3, 1, (0.10, 0.018), 4)
    X, Y = rel.grid()
    m = blur((rel.H > 0.012).astype(float), 0.9) > 0.5
    d = rel.part(3400, STEEL, mask=m)
    d.grow(0.12 + 0.7 * fbm(d.v * 1.5, 3, 4) + 0.9 * (1 - d.m[:, 0]))
    d.dye(0.75)
    d.rot('X', 90)
    zc_ = -4.0
    for s in (1,):  # the visitor only ever sees this side
        c = d.copy()
        zz = c.v[:, 2] + zc_
        tt = np.clip(-zz / L, 0, 1)
        c.v[:, 0] += np.interp(tt, t, bow + (edge + back) / 2 + 0.16)
        c.v[:, 1] = -s * (0.150 + 0.026 * (c.v[:, 0] - np.interp(tt, t, bow + edge))) + c.v[:, 1]
        c.v[:, 2] = zz
        parts.append(c)
    collar = kit.sculpted('hilt_dao', two_sided(_saber_collar(), 0.62, 2600, 'bronze'), 5000, 0, 0).move(0.02, 0, -0.35)
    parts.append(collar)
    parts.append(lathe([(0.62, 0.02), (0.92, 0.06), (0.98, 0.14), (0.94, 0.22), (0.55, 0.26), (0.36, 0.34)], 28, 'bronze', lambda a, i: 1 + 0.05 * np.cos(a * 8)).scale(1.15, 0.72, 1))
    g_ = grip(0.30, 2.35, 0.27, 0.25, 2)
    parts.append(g_)
    parts.append(lathe([(0.27, 2.58), (0.33, 2.64), (0.32, 2.74), (0.26, 2.80)], 20, 'bronze'))
    a = np.linspace(-math.pi / 2 + 0.06, 1.5 * math.pi - 0.06, 44)
    rg = np.stack([np.cos(a) * 0.58, a * 0, np.sin(a) * 0.58 + 3.40], 1)
    parts.append(tube(rg, 0.115 + 0.02 * np.cos(a * 6), 9, mat='bronze'))
    parts.append(strips(7, 24, 3.6, (0, 0, 2.95)))
    parts.append(strips(3, 34, 1.8, (0, 0, 0.45)))
    return blade, join(parts), 4.1


def _saber_collar():
    """A dragon's jaws clamped on the root of the blade."""
    r = Relief(2.3, 1.7, 0.012)
    H = 0.2
    for s in (-1, 1):
        S_ = lambda pts, rad, hei, sh=0.5: r.stroke(spline([(x * s, y) for x, y in pts], 20), rad, hei, sh)
        S_([(0.0, 0.40), (0.45, 0.36), (0.72, 0.10), (0.66, -0.35), (0.40, -0.72)], [0.34, 0.30, 0.22, 0.15, 0.03], [H, H, H * 0.9, H * 0.8, H * 0.5])
        S_([(0.30, 0.42), (0.302, 0.42)], 0.115, H * 1.5)
        S_([(0.12, 0.58), (0.36, 0.66), (0.54, 0.52)], [0.06, 0.09, 0.03], H * 1.45)
        S_([(0.70, 0.30), (0.98, 0.50), (1.06, 0.72)], [0.12, 0.08, 0.015], H * 0.8)
        S_([(0.76, 0.0), (1.0, 0.05), (1.10, 0.22)], [0.10, 0.07, 0.015], H * 0.7)
        S_([(0.30, 0.05), (0.32, -0.30)], [0.075, 0.015], H * 1.3)
        S_([(0.14, 0.02), (0.14, -0.18)], [0.055, 0.012], H * 1.25)
    r.stroke([(0, 0.62), (0, 0.06)], [0.10, 0.20], H * 1.5)
    return r


for s, text, make, seed in ((-1, '倚天', heaven_sword, 210), (1, '屠龍', dragon_saber, 260)):
    base = page(s * 16.0, 40.0, 22.0) @ R('Z', 12 * s)
    p, z = plinth(text, seed)
    put(p, 'plinth.' + ('heaven' if s < 0 else 'dragon'), C, base @ T(0, 0, -0.05))
    steel, hilt, up = make()
    # In all 15.6 m from the court to the top of the pommel.
    M = base @ T(0.05 * s, 0, z - 0.3) @ R('Y', -2.2 * s) @ R('X', -1.4) @ T(0, 0, 15.6 - up - (z - 0.3))
    name = 'heaven' if s < 0 else 'dragon'
    put(steel, 'blade.' + name, C, M, angle=9)  # every bevel keeps its own face
    put(hilt, 'sword.' + name, C, M)
    print(text, steel.tris, hilt.tris, p.tris, 'top', 15.6)

# ------------------------------------------------------------ lions, from a scan (Stone Big Lion 01, CC-BY)
src = os.path.join(STAGE, 'in', 'lions', 'lion_stone_big_01_gltf')
tmp = '/tmp/lion_scan'
if not os.path.exists(tmp + '/scene.gltf'):
    os.makedirs(tmp, exist_ok=True)
    with zipfile.ZipFile(os.path.join(src, 'model_gltf.zip')) as z_:
        for n in ('scene.gltf', 'scene.bin'):
            z_.extract(n, tmp)
gl = json.load(open(tmp + '/scene.gltf'))
raw = open(tmp + '/scene.bin', 'rb').read()


def acc(i):
    a = gl['accessors'][i]
    bv = gl['bufferViews'][a['bufferView']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    st = bv.get('byteStride', 0) or w * np.dtype(dt).itemsize
    if st == w * np.dtype(dt).itemsize:
        return np.frombuffer(raw, dt, a['count'] * w, o).reshape(-1, w)
    b = np.frombuffer(raw, np.uint8, st * (a['count'] - 1) + w * np.dtype(dt).itemsize, o)
    return np.stack([np.frombuffer(b[k * st:k * st + w * np.dtype(dt).itemsize].tobytes(), dt) for k in range(a['count'])])


vs, fs, at = [], [], 0
for m in gl['meshes']:
    for pr in m['primitives']:
        v = acc(pr['attributes']['POSITION']).astype(float)
        f = acc(pr['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in pr else np.arange(len(v)).reshape(-1, 3)
        vs.append(v)
        fs.append(f + at)
        at += len(v)
v, f = np.concatenate(vs), np.concatenate(fs)
key = np.round(v / (np.ptp(v, axis=0).max()) * 200000).astype(np.int64)
_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
v, f = v[first], inv.reshape(-1)[f]
f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
print('lion scan', len(v), len(f), v.min(0), v.max(0))
np.save('/tmp/lion_v.npy', v)
lion = Part(v, f, None, 'carved')
ext = np.ptp(v, axis=0)
upax = int(np.argmax(ext))
LION = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lion.json')))
lion.xf(np.array(LION['turn']))
lo, hi = lion.v.min(0), lion.v.max(0)
k = 4.12 / (hi[2] - lo[2])
lion.move(-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]).scale(k)
if face_normals(lion.v, lion.f)[:, 2][lion.v[lion.f[:, 0], 2] > 3.0].sum() < 0:
    lion.flip()
lion = thin(lion, 11000)
print('lion', lion.tris, lion.v.min(0), lion.v.max(0))
lion.grow(0.10 + 0.55 * fbm(lion.v * 1.1, 4, 3) + 0.2 * smooth(0.6, 0, lion.v[:, 2])).dye(1.3)
lw, ld = np.ptp(lion.v[:, 0]), np.ptp(lion.v[:, 1])
bs = join([stone((lw + 0.95, ld + 0.95, 0.40), 301, 0.5, 0.018, 0.14, mat='carved').move(0, 0, 0.14), stone((lw + 0.45, ld + 0.45, 0.36), 302, 0.5, 0.018, 0.12, mat='carved').move(0, 0, 0.50)])
bs.grow(0.25 + 0.5 * fbm(bs.v * 0.9, 3, 5) + 0.3 * smooth(0.5, 0, bs.v[:, 2])).dye((0.70 + 0.25 * fbm(bs.v * 1.3, 3, 6))[:, None] * np.array([0.96, 0.98, 1.0]))
for s in (-1, 1):
    m = page(s * 9.5, 40.0, 30.0) @ R('Z', -98 * s) @ R('Y', 0.8 * s) @ R('X', 0.5)
    put(bs if s < 0 else bpy.data.meshes['lion.base'], 'lion.base', C, m)
    put(lion if s < 0 else bpy.data.meshes['lion'], 'lion', C, m @ T(0, 0, 0.44) @ S(-s, 1, 1))

# ------------------------------------------------------------ chains: nobody is meant to draw these swords again
def link(L=0.34, w=0.20, r=0.034):
    a = np.linspace(0, 2 * math.pi, 15)[:-1]
    k = (L - w) / 2
    P = np.stack([np.cos(a) * (w / 2 - r) , a * 0, np.sin(a) * (w / 2 - r) + np.sign(np.sin(a)) * k], 1)
    P = np.concatenate([P, P[:1]])
    c = ring(r, 6)
    V = []
    for i in range(14):
        t_ = P[(i + 1) % 14] - P[i - 1]
        t_ /= np.linalg.norm(t_)
        u = np.array([0, 1.0, 0])
        n_ = np.cross(t_, u)
        V.append(P[i] + c[:, :1] * n_ + c[:, 1:] * u)
    V = np.array(V)
    ids = np.arange(14 * 6).reshape(14, 6)
    ids = np.concatenate([ids, ids[:1]])[:, np.arange(7) % 6]
    p = Part(V.reshape(-1, 3), quads(ids), None, 'iron')
    mid_ = np.repeat(V.mean(1), 6, 0)
    if np.sum(face_normals(p.v, p.f) * (p.v[p.f[:, 0]] + p.v[p.f[:, 2]] - mid_[p.f[:, 0]] - mid_[p.f[:, 2]])) < 0:
        p.flip()
    return p


def chain(a, b, sag, me, seed):
    """Links from a to b, hanging."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, 400)
    P = a + (b - a) * t[:, None] - np.array([0, 0, 1.0]) * (sag * 4 * t * (1 - t))[:, None]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = int(L[-1] / 0.27)
    s_ = (np.arange(n) + 0.5) * L[-1] / n
    r = np.random.default_rng(seed)
    for i, q in enumerate(s_):
        o = np.array([np.interp(q, L, P[:, k]) for k in range(3)])
        e = np.array([np.interp(min(q + 0.05, L[-1]), L, P[:, k]) for k in range(3)]) - np.array([np.interp(max(q - 0.05, 0), L, P[:, k]) for k in range(3)])
        z = e / np.linalg.norm(e)
        x = np.cross([0, 1, 0.01], z)
        x /= np.linalg.norm(x)
        y = np.cross(z, x)
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o
        put(me, 'chain', C, m @ R('Z', 90 * (i % 2) + 20 + r.normal(0, 7)))


lk = kit.to_mesh(link(), 'chain')
eye = kit.to_mesh(join([stone((0.95, 0.95, 0.46), 330, 0.4, 0.015, 0.10, mat='carved').move(0, 0, 0.12), lathe([(0.0, 0.33), (0.20, 0.33), (0.20, 0.39), (0.0, 0.40)][::-1], 10, 'iron')]), 'chain.stone')
for s in (-1, 1):
    top = np.array([s * 16.0 + 0.35 * s, -22.0, 40.0 + 11.9])
    for k, (dx, dz) in enumerate(((-5.2, 5.4), (6.4, 5.0), (5.6, -6.2), (-5.4, -5.6))):
        if k == (1 if s < 0 else 3):
            continue  # one has rusted through
        e = np.array([s * (16.0 + dx), -(22.0 + dz), 40.35])
        put(eye, 'chain.stone', C, T(e[0], e[1], 40.0) @ R('Z', g.uniform(0, 90)))
        chain(top + np.array([0.3 * np.sign(dx * s), -0.25 * np.sign(dz), 0]), e, 1.0 + 0.35 * k, lk, k)

# ------------------------------------------------------------ war banners
def banner_pole(h, seed):
    """A pole that has bent under years of wind, a spear head and rings on top, a cross bar for the cloth."""
    t = np.linspace(0, 1, 12)
    P = np.stack([0.10 * t ** 2 * h * 0.10, 0.03 * np.sin(t * 3), t * h], 1)
    out = [tube(P, np.interp(t, [0, 1], [0.105, 0.065]), 9, mat='timber_dark')]
    top = P[-1]
    out.append(lathe([(0.07, 0), (0.12, 0.05), (0.12, 0.13), (0.06, 0.18), (0.05, 0.26), (0.13, 0.42), (0.10, 0.62), (0.0, 1.02)], 10, 'bronze').scale(1, 0.45, 1).move(*top))
    out.append(lathe([(0.26, -0.1), (0.33, 0.05), (0.31, 0.42), (0.13, 0.55), (0.10, 0.60)], 12, 'boulder'))
    for z in (0.25, 0.6):
        out.append(lathe([(0.10, z * h - 0.05), (0.118, z * h - 0.04), (0.118, z * h + 0.04), (0.10, z * h + 0.05)], 10, 'iron').move(0.10 * z ** 2 * h * 0.10, 0, 0))
    zb = h - 0.35
    xb = 0.10 * (zb / h) ** 2 * h * 0.10
    return join(out), np.array([xb, 0, zb])


flags = []
for k, (mat, w, h) in enumerate((('cloth_red', 1.75, 7.0), ('cloth_dark', 1.75, 7.0), ('cloth_red', 1.55, 5.6))):
    p, rest, sheet = cloth(w, h, 32, 40, 5 + k, blow=(0.05, 0.10, 0.14)[k], tear=0.34, mat=mat, swallow=(0, 0.10, 0.0)[k])
    # Two woven bands.
    c = rest[p.f].mean(1)
    band = (np.abs(c[:, 1] + 0.22) < 0.05) | (np.abs(c[:, 0]) > w / 2 - 0.10) & (np.abs(c[:, 0]) < w / 2 - 0.02) & (c[:, 1] > -h * 0.86)
    p.mat = np.where(band, mid(GOLD), p.mat).astype(np.int16)
    gold = np.unique(p.f[band])
    p.c = np.minimum(p.c, 1.35)
    p.c[gold] = p.c[gold].min(1, keepdims=True) * np.array([1.0, 0.70, 0.55])
    p = join([p, emblem(sheet, w, h, -h * 0.24, w * 0.34, GOLD)])
    flags.append(kit.to_mesh(p, f'cloth.flag{k}', 60))
    print('flag', k, p.tris, p.v.min(0), p.v.max(0))
poles = {}
SPOTS = [(-11.6, 40, 47.6, 11.0, 0, 4), (11.7, 40, 47.8, 11.0, 0, -3), (-24.4, 40, 40.5, 12.5, 1, 8), (24.6, 40, 41.0, 12.5, 1, -6), (-22.6, 40, 12.5, 12.0, 0, 5), (22.8, 40, 13.5, 12.0, 0, -9),
         (-24.0, 40, -8.0, 11.0, 1, 3), (24.2, 40, -7.0, 11.0, 2, -5), (-10.5, 31.4, 61.4, 9.6, 1, 6), (10.6, 31.4, 61.2, 9.6, 1, -5), (-10.5, 19.7, 81.2, 9.6, 2, -3), (10.6, 19.7, 81.3, 9.6, 2, 6)]
for i, (x, y, z, h, k, ln) in enumerate(SPOTS):
    if h not in poles:
        a, at = banner_pole(h, i)
        poles[h] = (kit.to_mesh(a, f'pole{h}'), at)
    me, at = poles[h]
    s = 1 if x < 0 else -1
    # The arm of the pole points to the path, the cloth hangs from it.
    m = page(x, y - 0.1, z) @ R('Z', 0 if s > 0 else 180) @ R('Y', ln * 0.45 * 1) @ R('X', g.normal(0, 1.6))
    put(me, 'pole', C, m)
    w = (1.75, 1.75, 1.55)[k] * SLACK
    arm = tube([(-0.25, 0, 0), (w + 0.35, 0, 0.03)], [0.045, 0.035], 7, mat='timber_dark')
    am = bpy.data.meshes.get(f'arm{k}') or kit.to_mesh(join([arm] + [tube([(q, 0, 0.03), (q, 0, -0.10)], 0.03, 5, mat='rope') for q in np.linspace(0.16, w + 0.14, 5)]), f'arm{k}')
    q = m @ T(*at)
    put(am, 'arm', C, q)
    up = np.eye(4)
    up[:3, 3] = (q @ np.array([w / 2 + 0.15, 0, -0.08, 1]))[:3]
    put(flags[k], 'cloth.flag', C, up @ R('Z', g.normal(0, 7)), tint=(0.62, 0.74, 0.74) if k != 1 else (0.8, 0.8, 0.8))
kit.report(C)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'monuments.blend'))
