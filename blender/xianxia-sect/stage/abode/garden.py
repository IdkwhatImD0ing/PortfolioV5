"""The garden under the cliff: the duet's table, the pool's stones, the slab bridge, the path, the rim's rail, cranes."""
import json
import math
import os

import numpy as np

from common import *  # noqa: F401,F403
from common import ground, G, K, O, OUT, PR, Q, R, S, T, TI, Stones, bar, boulder, lamp, log, put, rng, solid, tone

C = 'garden'
FLOOR = 0.20        # top of the duet's stone floor
POOL, PR_ = np.array([14.4, 18.4]), 10.2


def pool_edge(a):
    return PR_ * (1 + 0.07 * math.sin(3 * a + 0.6) + 0.05 * math.sin(5 * a + 2.1))


def inside_pool(x, y, more=0.0):
    d = np.array([x, y]) - POOL
    return np.hypot(*d) < pool_edge(math.atan2(d[1], d[0])) + more


# ---------------------------------------------------------------- the duet
def qin(k=1.5):
    """A seven-string qin, face up, 1.22 m long before k. Along x, its feet on z = 0."""
    L = 1.22
    x = np.linspace(-L / 2, L / 2, 41)
    t = (x + L / 2) / L
    half = 0.098 - 0.022 * t
    for c, w, d in ((0.17, 0.035, 0.022), (0.72, 0.05, 0.016)):   # neck and waist
        half -= d * np.exp(-((t - c) / w) ** 2)
    half[0] *= 0.93
    half[-1] *= 0.9
    v = []
    for i in range(41):
        for q in np.linspace(-1, 1, 9):
            v.append((x[i], q * half[i], 0.075 + 0.022 * (1 - q * q)))
    top = G.Part(np.array(v), G.quads(np.arange(41 * 9).reshape(41, 9)), None, 'lacquer_black')
    if G.face_normals(top.v, top.f)[:, 2].sum() < 0:
        top.flip()
    top.uv = top.v[top.f][..., :2]
    rim = []
    for s in (-1, 1):
        a = np.stack([x, s * half, np.full(41, 0.075)], 1)
        b = np.stack([x, s * half * 0.96, np.full(41, 0.035)], 1)
        p = G.Part(np.concatenate([a, b]), G.quads(np.arange(82).reshape(2, 41)), None, 'timber_dark')
        if np.sum(G.face_normals(p.v, p.f)[:, 1]) * s < 0:
            p.flip()
        rim.append(p)
    out = [top] + rim
    for e, h in ((-L / 2, 1), (L / 2, 1)):
        out.append(G.box((0.02, 0.18 if e < 0 else 0.14, 0.06), 0.004, mat='timber_dark').move(e, 0, 0.055))
    out.append(G.box((0.018, 0.17, 0.02), 0.004, mat='bamboo').move(-L / 2 + 0.10, 0, 0.103))
    for i in range(7):
        y = (i - 3) * 0.0195
        out.append(G.tube([(-L / 2 + 0.06, y, 0.108), (-L / 2 + 0.10, y, 0.115), (L / 2 - 0.01, y * 0.72, 0.104), (L / 2 + 0.008, y * 0.7, 0.08)], 0.0022, 4, caps=False, mat='cloth_white'))
    for i in range(13):
        q = abs(i - 6) / 6
        xx = -L / 2 + 0.10 + 1.09 * (0.5 + 0.5 * np.sign(i - 6) * (1 - (1 - q) ** 1.6) * 0.86)
        out.append(G.lathe([(0.007, 0.0), (0.0, 0.0015)], 7, 'gold_leaf').move(xx, -0.066 * (1 - 0.2 * q), 0.0875))
    for sx, sy in ((-0.1, -1), (-0.1, 1), (0.42, -1), (0.42, 1)):
        out.append(G.box((0.03, 0.03, 0.04), 0.005, mat='timber_dark').move(sx, sy * 0.05, 0.02))
    for i in range(7):   # tassels over the head
        y = (i - 3) * 0.02
        out.append(G.tube([(-L / 2 + 0.06, y, 0.04), (-L / 2 - 0.03, y, 0.02), (-L / 2 - 0.045, y * 1.3, -0.10), (-L / 2 - 0.05, y * 1.6, -0.24)], np.array([0.003, 0.003, 0.008, 0.007]), 4, mat='cloth_red'))
    return G.join(out).scale(k)


def xiao(k=1.5):
    L = 0.80
    x = np.linspace(-L / 2, L / 2, 25)
    rad = 0.0125 + 0.0018 * (np.arange(25) % 6 == 0) - 0.0015 * (x / L)
    out = [G.tube(np.stack([x, 0.004 * np.sin(x * 4), 0 * x], 1), rad, 10, mat='bamboo').dye((1.15, 0.78, 0.45))]
    for xx in (-0.14, -0.07, 0.0, 0.10, 0.17):
        out.append(G.lathe([(0.0045, 0), (0, 0.001)], 7, 'lacquer_black').move(xx, 0, 0.0128))
    for xx in (-0.3, 0.24):
        out.append(G.lathe([(0.0145, -0.012), (0.0150, 0), (0.0145, 0.012)], 10, 'gilt').rot('Y', 90).move(xx, 0, 0))
    out.append(G.tube([(0.30, 0, 0.0), (0.31, 0.04, 0.0), (0.30, 0.09, -0.02), (0.29, 0.10, -0.12)], 0.004, 4, mat='cloth_red'))
    return G.join(out).scale(k)


def huqin(k=1.5):
    """A two-string fiddle standing up: a six-sided box with snake skin, a long neck that bends back, two pegs, its bow."""
    out = [G.lathe([(0.052, -0.065), (0.055, -0.06), (0.044, 0.0), (0.050, 0.06), (0.0, 0.062)], 6, 'timber_dark').rot('X', 90).move(0, 0, 0.055)]
    out.append(G.lathe([(0.050, 0.0), (0.0, 0.002)], 6, 'old_paper').rot('X', 90).move(0, -0.066, 0.055).dye((0.6, 0.55, 0.42)))
    z = np.linspace(0.03, 0.82, 12)
    out.append(G.tube(np.stack([0 * z, 0.02 + 0.10 * np.clip(z - 0.62, 0, 1) ** 1.5 * 2, z], 1), np.linspace(0.010, 0.0085, 12), 8, mat='timber_dark'))
    for zz in (0.66, 0.735):
        out.append(G.tube([(0, 0.06, zz), (0, -0.0, zz), (0, -0.07, zz + 0.005)], np.array([0.007, 0.006, 0.011]), 6, mat='timber_dark'))
    for s in (-1, 1):
        out.append(G.tube([(s * 0.006, -0.07, 0.07), (s * 0.005, -0.035, 0.5), (s * 0.004, 0.0, 0.70)], 0.0014, 3, caps=False, mat='cloth_white'))
    b = G.join([G.tube(G.spline([(-0.36, 0, 0), (-0.2, 0, 0.045), (0.2, 0, 0.045), (0.36, 0, 0)], 12), 0.0045, 5, mat='bamboo'), G.box((0.70, 0.007, 0.003), 0.001, seg=(4, 1, 1), mat='cloth_white')])
    out.append(b.rot('Y', 62).move(0.10, -0.05, 0.28))
    return G.join(out).scale(k)


def drum_stool(seed):
    p = G.lathe([(0.27, 0), (0.30, 0.03), (0.29, 0.07), (0.33, 0.20), (0.33, 0.30), (0.29, 0.42), (0.30, 0.46), (0.27, 0.50), (0.0, 0.505)], 22, 'carved')
    for s in (0.09, 0.40):
        n = np.arange(22) * 2 * math.pi / 22
        stud = G.lathe([(0.018, 0), (0.012, 0.012), (0, 0.016)], 6, 'carved').rot('Y', 90)
        p = G.join([p, G.many(stud, np.array([R('Z', math.degrees(a)) @ T(0.305, 0, s) for a in n]))])
    p.v += 0.006 * G.fbm(p.v * 4 + seed, 3, seed)[:, None]
    p.grow(0.2 + 0.6 * G.fbm(p.v * 2.4 + seed, 3, seed + 1) + 0.3 * G.smooth(0.15, 0, p.v[:, 2]))
    return p


def duet():
    """笑傲江湖: two friends played here, the qin and the xiao, and a third man's fiddle leans where he left it."""
    r = rng('duet')
    M = T(-0.05, 12.7, FLOOR + 0.03) @ R('Z', -9)
    # The table: one rough slab on two carved feet; the sun and the moon on its apron.
    top = G.stone((3.05, 1.05, 0.19), 21, 0.28, 0.018, 0.09, mat='carved').move(0, 0, 0.72)
    top.grow(0.25 * G.smooth(0.3, 0.5, np.abs(top.v[:, 1])))
    legs = [G.stone((0.36, 0.72, 0.64), 22 + s, 0.3, 0.02, 0.08, mat='carved', taper=0.12).move(s * 0.98, 0, 0.32) for s in (0, 1, -1) if s]
    legs += [G.stone((0.52, 0.86, 0.13), 26 + s, 0.3, 0.02, 0.06, mat='carved').move(s * 0.98, 0, 0.07) for s in (-1, 1)]
    ap = G.Relief(1.5, 0.30, 0.008)
    a = np.linspace(0, 2 * math.pi, 30)
    ap.stroke(np.stack([np.cos(a) * 0.075 - 0.13, np.sin(a) * 0.075], 1), 0.014, 0.02)
    ap.stroke([(-0.131, 0), (-0.13, 0)], 0.05, 0.022)
    for q in range(10):
        an = q * math.pi / 5
        ap.stroke([(math.cos(an) * 0.095 - 0.13, math.sin(an) * 0.095), (math.cos(an) * 0.125 - 0.13, math.sin(an) * 0.125)], 0.010, 0.016)
    ap.stroke(np.stack([np.cos(a[4:27] - 0.2) * 0.09 + 0.15, np.sin(a[4:27] - 0.2) * 0.09], 1), [0.004, 0.032, 0.032, 0.004], 0.022)
    for s in (-1, 1):
        ap.curl(s * 0.45, 0, 0.09, 0 if s > 0 else math.pi, 1.4, 0.022, 0.02, s)
    ap.border(0.03, 0.02, 0.01)
    f = ap.part(900, 'carved', (0.012, 'gold_leaf')).rot('X', 90)
    board_ = G.box((1.62, 0.09, 0.32), 0.012, seg=(3, 1, 1), grain=0, mat='carved')
    legs.append(G.join([board_, f.move(0, -0.045, 0)]).move(0, -0.30, 0.49))
    put(G.join([top] + legs), 'abode.duettable', M, C)
    zt = 0.815
    put(qin(), 'abode.qin', M @ T(-0.12, 0.05, zt) @ R('Z', 3.5), C)
    put(xiao(), 'abode.xiao', M @ T(0.55, -0.34, zt + 0.02) @ R('Z', 17), C)
    # The score they wrote, open and weighted with a pebble; a wine pot and two cups, one fallen over.
    s_ = G.box((0.62, 0.36, 0.006), 0.001, seg=(9, 2, 1), mat='old_paper')
    s_.v[:, 2] += 0.012 * np.abs(np.sin(s_.v[:, 0] * 7)) + 0.03 * G.smooth(0.24, 0.31, np.abs(s_.v[:, 0]))
    s_.dye((1.35, 1.3, 1.2))
    bits = [s_.rot('Z', -14).move(1.02, 0.18, zt + 0.004)]
    bits.append(boulder(401, 0.10, 0.7, 5).move(0.86, 0.12, zt + 0.035))
    bits.append(G.lathe([(0.05, 0), (0.09, 0.03), (0.10, 0.09), (0.05, 0.16), (0.03, 0.22), (0.045, 0.26), (0.0, 0.25)], 14, 'tile_glaze').move(-1.18, 0.28, zt))
    cup = G.lathe([(0.025, 0), (0.042, 0.02), (0.05, 0.05), (0.043, 0.05), (0.0, 0.012)], 12, 'plaster_white')
    bits += [cup.copy().move(-1.05, 0.05, zt), cup.copy().rot('X', 96).move(-1.24, -0.16, zt + 0.04)]
    put(G.join(bits), 'abode.duetthings', M, C)
    st = G.to_mesh(drum_stool(3), 'abode.stool')
    for x, y, t in ((-0.55, 1.25, 10), (0.75, -1.35, 70), (2.35, 0.25, 130)):
        put(st, 'abode.stool', M @ T(x, y, -0.02) @ R('Z', t) @ S(1.05), C, tint=tuple(tone(r, 0.1, 0.04)))
    put(huqin(), 'abode.huqin', M @ T(2.02, 0.62, 0.0) @ R('Z', -30) @ R('X', 11), C)
    cu = G.lathe([(0.25, 0.0), (0.29, 0.04), (0.27, 0.09), (0.0, 0.10)], 18, 'cloth_red')
    put(cu, 'abode.stoolcushion', M @ T(-0.55, 1.25, 0.51), C)
    # A stone lantern of their own.
    m = M @ T(-2.35, 0.95, -0.05)
    put(G.to_mesh(PR.stone_lantern(8, 3.0), 'abode.lantern2'), 'abode.lantern2', m @ S(0.68), C)
    put(G.to_mesh(PR.lantern_core(1.0, 3.0, 9), 'abode.core2'), 'abode.core2', m @ S(0.68), C)
    lamp(-2.35 - 0.05, 12.7 + 0.95, FLOOR + 1.42, 0.45, 9.5, 0.25)


# ---------------------------------------------------------------- pool, bridge, stepping stones
def pool():
    r = rng('pool')
    kinds = [G.to_mesh(boulder(200 + k, 1.6, (0.62, 0.5, 0.8, 0.55, 0.7, 0.45)[k], 9, 0.24, wet=0.55), f'abode.bank{k}') for k in range(6)]
    a = 0.0
    while a < 2 * math.pi:
        s = r.choice([0.55, 0.8, 1.1, 1.5, 2.1], p=[0.25, 0.3, 0.25, 0.14, 0.06])
        rad = pool_edge(a) + r.uniform(-0.15, 0.55) + s * 0.25
        x, y = POOL[0] + rad * math.cos(a), POOL[1] + rad * math.sin(a)
        if y < 25.5:
            put(kinds[int(r.integers(6))], 'abode.bank', T(x, y, max(-0.75, min(0.5, ground(x, y))) + s * r.uniform(-0.02, 0.10)) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 7)) @ S(s / 1.6 * r.uniform(0.85, 1.2), s / 1.6 * r.uniform(0.85, 1.2), s / 1.6), C, tint=tuple(tone(r, 0.14, 0.05, 0.86)))
            if r.random() < 0.4:   # a smaller one leaning on it
                b = a + r.normal(0, 0.05)
                put(kinds[int(r.integers(6))], 'abode.bank', T(POOL[0] + (rad - 0.9) * math.cos(b), POOL[1] + (rad - 0.9) * math.sin(b), max(-0.8, min(0.3, ground(POOL[0] + (rad - 0.9) * math.cos(b), POOL[1] + (rad - 0.9) * math.sin(b)))) + 0.03) @ R('Z', r.uniform(0, 360)) @ S(s * 0.35), C, tint=tuple(tone(r, 0.14, 0.05, 0.75)))
        a += (s * 0.78 + r.uniform(0.0, 0.25)) / PR_
    # What the water falls on: slabs that came down from the cliff long ago, black with wet.
    big = [G.to_mesh(boulder(230 + k, 4.0, (0.55, 0.42, 0.7)[k], 15, 0.2, wet=1.0), f'abode.slab{k}') for k in range(3)]
    for x, y, z, s, k in ((14.3, 19.2, -0.95, 1.0, 1), (17.2, 18.3, -0.80, 0.62, 0), (11.6, 18.8, -0.85, 0.6, 2), (15.9, 16.4, -0.95, 0.5, 1), (13.0, 22.6, -0.3, 0.9, 0), (18.6, 23.4, 0.0, 0.95, 2), (9.4, 24.6, 0.0, 0.85, 0), (21.6, 22.6, -0.1, 0.65, 1), (16.4, 25.2, 0.6, 1.0, 2)):
        put(big[k], 'abode.slab', T(x, y, z) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 9)) @ S(s, s * r.uniform(0.8, 1.1), s), C, tint=tuple(tone(r, 0.08, 0.04, 0.62)))
    # A low bridge of slabs that goes a crooked way out to a flat rock with a lantern on it.
    slab = Stones('abode.span', (2.9, 0.98, 0.22), 3, 'step', 171, step=0.3, r0=0.015, r1=0.07, rough=0.016)
    way = [np.array(p) for p in ((3.7, 8.7), (6.3, 10.4), (7.7, 13.0), (10.5, 13.9))]
    z = 0.20
    for a_, b_ in zip(way[:-1], way[1:]):
        d = b_ - a_
        L = np.linalg.norm(d)
        t = math.degrees(math.atan2(d[1], d[0]))
        m = (a_ + b_) / 2
        for s in (-1, 1):
            slab.put(T(m[0], m[1], z + r.normal(0, 0.012)) @ R('Z', t + r.normal(0, 0.6)) @ T(0, s * 0.42, 0) @ R('X', r.normal(0, 0.9)), (L + 0.35, 0.80, 0.24), r, C, tone(r, 0.1, 0.04, 0.95))
    pier = G.to_mesh(G.stone((0.55, 1.5, 1.7), 175, 0.35, 0.02, 0.09, mat='step', taper=0.1), 'abode.pier')
    for k, p in enumerate(way):
        put(pier, 'abode.pier', T(p[0], p[1], z - 0.97) @ R('Z', (30, 45, 40, 18)[k]), C, tint=tuple(tone(r, 0.08, 0.04, 0.8)))
    put(big[1], 'abode.slab', T(12.1, 14.4, -0.45) @ R('Z', 20) @ S(0.78, 0.7, 0.62), C, tint=(0.85, 0.85, 0.82))
    m = T(12.5, 14.9, 0.12) @ R('Z', 15)
    put('x' and G.bpy.data.meshes['abode.lantern2'], 'abode.lantern2', m @ S(0.52), C)
    put(G.bpy.data.meshes['abode.core2'], 'abode.core2', m @ S(0.52), C)
    lamp(12.5, 14.9, 1.22, 0.42, 9, 0.22)
    step = [G.to_mesh(boulder(260 + k, 1.25, 0.42, 9, 0.12, 'boulder', 0.6), f'abode.stepping{k}') for k in range(4)]
    for me in step:   # flat enough to stand on
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        co[:, 2] = np.where(co[:, 2] > 0.13, 0.13 + (co[:, 2] - 0.13) * 0.18, co[:, 2])
        me.vertices.foreach_set('co', co.reshape(-1))
    for k, (x, y) in enumerate(((13.9, 12.8), (15.2, 11.9), (16.7, 11.5), (18.1, 11.0), (19.6, 10.9), (21.1, 11.4))):
        put(step[k % 4], 'abode.stepping', T(x + r.normal(0, 0.1), y + r.normal(0, 0.1), -0.10) @ R('Z', r.uniform(0, 360)) @ S(r.uniform(0.9, 1.15)), C, tint=tuple(tone(r, 0.1, 0.04, 0.85)))


# ---------------------------------------------------------------- the stream
# From the pool across the garden to the rim, where it drops off: [x, y, width]. scripts/stage/water.mjs lays its sheet on
# the same line, 0.24 over the garden; what of the ground stands higher is a shoal.
STREAM = np.array([(18.5, 9.2, 8.0), (20.6, 3.0, 7.6), (17.2, -4.2, 7.0), (11.8, -10.6, 8.4), (11.6, -18.6, 13.0), (16.4, -26.6, 9.0), (18.4, -34.0, 7.0), (15.8, -41.0, 6.0), (14.8, -45.9, 4.6)])
OUTLET = np.array([15.0, -45.6])


def stream():
    r = rng('stream')
    ln = G.spline(STREAM[:, :2].tolist(), 160)
    w = np.interp(np.linspace(0, 1, 160), np.linspace(0, 1, len(STREAM)), STREAM[:, 2])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ln, axis=0), axis=1))]
    # Its bed: dark wet stone a hand under the water and a step wider, so that nothing grows in it (the plants keep to soil).
    d = np.gradient(ln, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    nn = np.stack([-d[:, 1], d[:, 0]], 1)
    v = []
    for k in (-1.0, -0.82, -0.4, 0.0, 0.4, 0.82, 1.0):
        q = ln + nn * (k * (w / 2 + 0.85 + 0.25 * np.sin(np.arange(160) * 0.37 + k * 4)))[:, None]
        v.append(np.c_[q, np.full(160, 0.17 if abs(k) < 0.9 else -0.25)])
    v = np.stack(v, 1).reshape(-1, 3)
    v[:, 2] += 0.03 * G.fbm(v * [0.9, 0.9, 0], 3, 21)
    bd = G.Part(v, G.quads(np.arange(160 * 7).reshape(160, 7)), None, 'basalt')
    if G.face_normals(bd.v, bd.f)[:, 2].sum() < 0:
        bd.flip()
    bd.m[:, 3] = 1.0
    put(bd, 'abode.streambed', col=C)
    bank = [G.bpy.data.meshes[f'abode.bank{k}'] for k in range(6)]
    for side in (-1, 1):
        t = 0.6
        while t < L[-1] - 1.2:
            c = np.array([np.interp(t, L, ln[:, i]) for i in (0, 1)])
            e = np.array([np.interp(t + 0.4, L, ln[:, i]) - np.interp(t - 0.4, L, ln[:, i]) for i in (0, 1)])
            e /= max(np.linalg.norm(e), 1e-9)
            s = r.choice([0.55, 0.85, 1.2, 1.8, 2.6], p=[0.26, 0.32, 0.25, 0.12, 0.05])
            p = c + np.array([-e[1], e[0]]) * side * (np.interp(t, L, w) / 2 + s * r.uniform(0.02, 0.22))
            if not inside_pool(*p, 0.4) and r.random() > 0.12:
                put(bank[int(r.integers(6))], 'abode.bank', T(p[0], p[1], max(-0.6, min(0.35, ground(*p))) + s * r.uniform(0.02, 0.12)) @ R('Z', r.uniform(0, 360)) @ R('X', r.normal(0, 7)) @ S(s / 1.6 * r.uniform(0.9, 1.25), s / 1.6 * r.uniform(0.85, 1.2), s / 1.6), C, tint=tuple(tone(r, 0.14, 0.05, 0.84)))
            t += s * 0.72 + r.uniform(0.0, 0.5) + (r.uniform(1.0, 2.6) if r.random() < 0.10 else 0)
    # A few that the water goes round, two great ones where it drops off.
    for x, y, s in ((19.6, 1.4, 1.0), (13.0, -8.4, 1.3), (10.0, -17.4, 1.7), (13.6, -20.6, 1.0), (17.0, -29.4, 1.1), (12.7, -46.0, 2.4), (17.4, -45.8, 2.1)):
        put(bank[int(r.integers(6))], 'abode.bank', T(x, y, -0.02) @ R('Z', r.uniform(0, 360)) @ S(s / 1.6), C, tint=tuple(tone(r, 0.1, 0.04, 0.72)))
    # Lanterns along it: the right half of the garden has no path to carry any.
    me, core = G.bpy.data.meshes['abode.lantern2'], G.bpy.data.meshes['abode.core2']
    for x, y, h, pw in ((25.6, 1.6, 1.8, 0.60), (12.4, -2.4, 1.65, 0.52), (19.4, -16.0, 1.9, 0.66), (10.6, -28.8, 1.75, 0.56), (23.2, -35.2, 1.8, 0.58)):
        m = T(x, y, ground(x, y) - 0.04) @ R('Z', r.uniform(0, 60)) @ R('X', r.normal(0, 1.4)) @ S(h / 3.0)
        put(me, 'abode.lantern2', m, C, tint=tuple(tone(r, 0.1, 0.04)))
        put(core, 'abode.core2', m, C)
        lamp(x, y, ground(x, y) + 0.72 * h, pw * 0.75, 10.5, 0.22)


# ---------------------------------------------------------------- the path
def path():
    r = rng('path')
    lines = [
        (G.spline([(-8, -50.5), (-6.5, -42), (-9.5, -31), (-15.5, -20), (-18.8, -8), (-17.6, 1.6)], 60), 1.45),
        (G.spline([(-52, 0), (-44, 1.8), (-35, -1.5), (-26, -2.2), (-19, 0.5)], 44), 1.35),
        (G.spline([(-17.0, 0.2), (-10, 3.6), (-4.5, 7.6), (-1.0, 9.8)], 24), 1.05),
        (G.spline([(-0.5, 8.6), (1.6, 7.6), (3.6, 8.4)], 10), 0.9),
    ]
    pts, wid = [], []
    for ln, w in lines:
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ln, axis=0), axis=1))]
        for t in np.arange(0, L[-1], 0.72):
            c = np.array([np.interp(t, L, ln[:, i]) for i in (0, 1)])
            e = np.array([np.interp(t + 0.1, L, ln[:, i]) for i in (0, 1)]) - np.array([np.interp(t - 0.1, L, ln[:, i]) for i in (0, 1)])
            e /= max(np.linalg.norm(e), 1e-9)
            nn = np.array([-e[1], e[0]])
            k = int(round(2 * w / 0.75))
            for i in range(k):
                pts.append(c + nn * ((i + 0.5) / k * 2 - 1) * w + r.normal(0, 0.11, 2))
    # The floor the duet's table stands on: bigger stones, laid level.
    deck_ = len(pts)
    for x in np.arange(-4.6, 4.0, 0.98):
        for y in np.arange(10.0, 15.2, 0.92):
            pts.append(np.array([x, y]) + r.normal(0, 0.15, 2))
    pts = np.array(pts)
    keep = [0]
    for i in range(1, len(pts)):
        if np.min(np.linalg.norm(pts[keep] - pts[i], axis=1)) > 0.5:
            keep.append(i)
    pts = pts[keep]
    g = K.Geo()

    def bed(p):
        on = (np.abs(p[:, 0] + 0.3) < 4.9) & (p[:, 1] > 9.3) & (p[:, 1] < 15.7)
        return np.where(on, FLOOR - 0.055, np.clip(ground(p[:, 0], p[:, 1]), -0.12, 0.5))
    # Q.flags, but a stone that lies in the ground is only its top and its rounded edge.
    q_ = K.rng('abodeflags', 1)
    zs = bed(pts)
    for c0, z0, c in zip(pts, zs, Q.cells(pts, 0.80)):
        if len(c) < 3 or q_.random() > 0.90:
            continue
        c = Q.tidy(c, 0.27)
        if len(c) < 3:
            continue
        m = c.mean(0)
        ln = np.linalg.norm(c - m, axis=1, keepdims=True)
        c = m + (c - m) * np.maximum(0.3, 1 - 0.035 * q_.uniform(0.7, 2.2) / np.maximum(ln, 0.05)) + q_.normal(0, 0.014, c.shape)
        top = z0 + 0.055 + q_.normal(0, 0.018)
        on = z0 > FLOOR - 0.06 or z0 - min(ground(*x) for x in c) > 0.12
        v, q, t = K.slab(c, top - (0.46 if on else 0.10), top, b=q_.uniform(0.014, 0.035), inset=0, r=q_, amount=0.007, bedded=not on)
        v[len(c):, 2] += (v[len(c):, :2] - m) @ q_.normal(0, 0.012, 2)
        g.add(v, q, t, 'paving', tint=K.tone(q_, 0.12, 0.035))
    p = solid(g, 'flags')
    p.grow(0.1 + 0.8 * np.clip(G.fbm(p.v * [0.5, 0.5, 0], 4, 6) + 0.15, 0, 1) + 0.35 * np.clip(G.fbm(p.v * [2.3, 2.3, 0], 3, 7), 0, 1))
    p.m[:, 3] = 0.0
    put(p, 'abode.flags', col=C)
    st = PR.stone_lantern(5, 3.0)
    me = G.bpy.data.meshes.get('abode.lantern2') or G.to_mesh(st, 'abode.lantern2')
    core = G.bpy.data.meshes['abode.core2']
    for x, y, h, pw in ((-10.6, -46.0, 1.9, 0.62), (-4.6, -37.2, 1.75, 0.55), (-13.8, -26.5, 1.85, 0.6), (-21.0, -13.0, 1.9, 0.62), (-28.5, 0.6, 1.75, 0.55), (-37.5, -3.0, 1.85, 0.6), (-48.5, 3.2, 2.0, 0.66), (-9.4, 6.3, 1.7, 0.5)):
        m = T(x, y, ground(x, y) - 0.04) @ R('Z', r.uniform(0, 60)) @ R('X', r.normal(0, 1.4)) @ S(h / 3.0)
        put(me, 'abode.lantern2', m, C, tint=tuple(tone(r, 0.1, 0.04)))
        put(core, 'abode.core2', m, C)
        lamp(x, y, ground(x, y) + 0.72 * h, pw * 0.62, 8.5, 0.22)
    # Loose rocks where the lawn meets the path.
    k = [G.to_mesh(boulder(280 + i, 1.0, 0.6, 7), f'abode.rock{i}') for i in range(3)]
    for x, y, s in ((-3.6, -29, 1.4), (-2.4, -27.9, 0.8), (-23.4, -5.2, 1.7), (-24.6, -6.4, 0.9), (-31, 4.0, 2.2), (-33.1, 4.6, 1.1), (6.5, 5.4, 1.2), (-22.6, 9.8, 2.6), (-24.8, 8.7, 1.3), (-40, 6.5, 2.0), (24.5, 8.4, 2.4), (26.4, 9.6, 1.4), (9.0, -12, 1.5), (18, -20, 2.0), (30, -9, 2.2)):
        put(k[int(r.integers(3))], 'abode.rock', T(x, y, ground(x, y) + 0.08 * s) @ R('Z', r.uniform(0, 360)) @ S(s, s, s * r.uniform(0.8, 1.2)), C, tint=tuple(tone(r, 0.12, 0.05, 0.9)))


def rim():
    """A low old balustrade where the ground ends: leaning, mended, gone in places."""
    r = rng('rim')
    posts = [G.to_mesh(PR.rail_post(30 + k, 1.45, k % 2), f'abode.rimpost{k}') for k in range(3)]
    panels = [G.to_mesh(PR.rail_panel(1.9, 0.98, 40 + k, st), f'abode.rimpanel{k}') for k, st in enumerate((0, 0, 1, 2))]
    # Where the ground ends, every two degrees: the rail keeps a good step back from it.
    deg = np.arange(186, 362, 2.0)
    rr = np.arange(30, 47.5, 0.4)
    edge = []
    for d in deg:
        c = np.radians(d)
        h = ground(rr * math.cos(c), rr * math.sin(c))
        bad = np.flatnonzero(h < -0.7)
        edge.append(rr[bad[0]] if len(bad) else 47.5)
    edge = np.array(edge)
    edge = np.array([edge[max(0, i - 2):i + 3].min() for i in range(len(edge))])
    edge = np.convolve(np.pad(edge, 3, mode='edge'), np.ones(7) / 7, 'valid') - 1.0
    print('rim', np.round(edge, 1).tolist())
    P = np.stack([edge * np.cos(np.radians(deg)), edge * np.sin(np.radians(deg))], 1)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = int(L[-1] / 2.22)
    pts = np.array([[np.interp(L[-1] * i / n, L, P[:, k]) for k in (0, 1)] for i in range(n + 1)])
    ways_ = (np.array([-8.0, -47.0]), np.array([-49.0, 0.0]))
    open_ = lambda p: any(np.linalg.norm(p - w) < 3.4 for w in ways_) or (abs(p[0] + 8) < 2.6 and p[1] < -40) or (p[0] < -44 and abs(p[1]) < 2.6) or np.linalg.norm(p - OUTLET) < 3.2
    for i, p in enumerate(pts):
        if open_(p):
            continue
        z = np.clip(ground(*p), -0.35, 0.9) - 0.10 + r.normal(0, 0.02)
        e = pts[min(i + 1, n)] - pts[max(i - 1, 0)]
        t = math.degrees(math.atan2(e[1], e[0]))
        if r.random() > 0.03:
            put(posts[int(r.integers(3))], 'abode.rimpost', T(p[0], p[1], z) @ R('Z', t + r.normal(0, 3)) @ R('X', r.normal(0, 1.8)) @ R('Y', r.normal(0, 1.8)) @ S(0.88), C, tint=tuple(tone(r, 0.1, 0.04, 0.95)))
        if i == n or open_(pts[i + 1]):
            continue
        q = pts[i + 1]
        z2 = np.clip(ground(*q), -0.35, 0.9) - 0.10
        k = r.random()
        k = 0 if k < 0.45 else 1 if k < 0.84 else 2 if k < 0.92 else 3 if k < 0.96 else None
        if k is None:
            continue
        d = q - p
        ln = np.linalg.norm(d)
        put(panels[k], 'abode.rimpanel', T((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (z + z2) / 2) @ R('Z', math.degrees(math.atan2(d[1], d[0])) + r.normal(0, 0.6)) @ R('Y', -math.degrees(math.atan2(z2 - z, ln))) @ R('X', r.normal(0, 1.2)) @ S((ln - 0.26) / 1.9, 1, 1), C, tint=tuple(tone(r, 0.1, 0.04, 0.95)))


# ---------------------------------------------------------------- cranes
W, B_, RED, HORN = (2.0, 2.0, 1.97), (0.10, 0.10, 0.11), (1.05, 0.10, 0.07), (0.62, 0.58, 0.42)


def flesh(P, rx, rz, k=12, colour=W):
    """A soft body along a line, its section an oval: rx across, rz up."""
    P = np.asarray(P, float)
    n = len(P)
    f = lambda q: np.interp(np.linspace(0, 1, 26), np.linspace(0, 1, n), np.broadcast_to(np.asarray(q, float), (n,)) if np.ndim(q) == 0 else np.asarray(q, float))
    pts = G.spline(P, 26)
    p = G.sweep(pts, G.ring(1, k), np.stack([f(rx), f(rz)], 1), up=(0, 0, 1) if abs((pts[-1] - pts[0])[2]) < 0.75 * np.linalg.norm(pts[-1] - pts[0]) else (0, 1, 0.01), mat='cloth_white')
    return p.dye(colour)


def feather(root, tip, w, colour, curl=0.0, side=(0, 0, 1), n=6, blunt=0.35):
    """A flight feather: a narrow blade from root to tip, a little cupped."""
    a, b = np.asarray(root, float), np.asarray(tip, float)
    t = np.linspace(0, 1, n)
    ax = (b - a) / np.linalg.norm(b - a)
    s = np.cross(ax, side)
    s /= np.linalg.norm(s)
    u = np.cross(s, ax)
    P = a + (b - a) * t[:, None] + u * (curl * np.sin(t * math.pi * 0.5) ** 2)[:, None] * np.linalg.norm(b - a)
    ww = w * np.where(t < 0.75, 0.55 + 0.6 * t, 1.0 - (1 - blunt) * ((t - 0.75) / 0.25) ** 1.6)
    v = np.concatenate([P - s * ww[:, None] * 0.5, P + u * 0.10 * w, P + s * ww[:, None] * 0.5])
    p = G.Part(v, G.quads(np.arange(3 * n).reshape(3, n)), None, 'cloth_white')
    if G.face_normals(p.v, p.f)[:, 2].sum() < 0:
        p.flip()
    return p.dye(colour)


def head(at, d, k=1.0):
    """Head, red crown and bill; at = where the neck ends, d = the way it looks."""
    d = np.asarray(d, float) / np.linalg.norm(d)
    a = np.asarray(at, float)
    h = flesh([a - d * 0.03 * k, a + d * 0.02 * k, a + d * 0.06 * k, a + d * 0.10 * k], np.array([0.022, 0.036, 0.034, 0.016]) * k, np.array([0.024, 0.040, 0.036, 0.016]) * k, 10)
    c = h.c.copy()
    up = h.v[:, 2] - (a + d * 0.045 * k)[2] - ((h.v - a) @ d - 0.045 * k) * d[2]
    along = (h.v - a) @ d
    c[(up < 0.012 * k) & (along > 0.0)] = B_
    c[(up > 0.020 * k) & (along > 0.0)] = RED
    h.c = c
    bill = flesh([a + d * 0.085 * k, a + d * 0.16 * k - [0, 0, 0.004 * k], a + d * 0.27 * k - [0, 0, 0.014 * k]], np.array([0.013, 0.009, 0.002]) * k, np.array([0.016, 0.010, 0.002]) * k, 8, HORN)
    return G.join([h, bill])


def standing(feeding=False):
    """A red-crowned crane at rest, 1.55 m, facing -y: (what turns, the legs that stay)."""
    out = []
    body = flesh([(0, -0.31, 1.03), (0, -0.24, 1.02), (0, -0.10, 0.99), (0, 0.08, 0.955), (0, 0.26, 0.92), (0, 0.40, 0.89)], [0.03, 0.095, 0.130, 0.122, 0.075, 0.015], [0.04, 0.118, 0.150, 0.134, 0.075, 0.012], 18)
    out.append(body)
    for s in (-1, 1):   # folded wings, a long shield of white over the flank
        w = flesh([(s * 0.105, -0.20, 1.06), (s * 0.150, -0.04, 1.03), (s * 0.140, 0.16, 0.985), (s * 0.075, 0.38, 0.93)], [0.015, 0.042, 0.040, 0.012], [0.05, 0.125, 0.110, 0.035], 10, (1.6, 1.6, 1.56))
        out.append(w)
    r = rng('bustle', 1)
    for i in range(17):   # the black bustle: long inner feathers that fall over the tail
        s = (i / 16 - 0.5) * 2
        a = np.array([s * 0.10, 0.17 + 0.02 * abs(s), 1.055 - 0.05 * abs(s)])
        b = np.array([s * 0.17 + r.normal(0, 0.012), 0.56 - 0.10 * abs(s) + r.normal(0, 0.02), 0.80 - 0.06 * abs(s) + r.normal(0, 0.02)])
        out.append(feather(a, b, 0.055, B_, 0.20, (0, 0.2, 1), 7, 0.15))
    if feeding:
        P = [(0, -0.24, 1.04), (0, -0.43, 1.02), (0, -0.60, 0.88), (0, -0.62, 0.64), (0, -0.66, 0.42), (0, -0.78, 0.27)]
        hd, look = (0, -0.785, 0.265), (0, -0.75, -0.66)
    else:
        P = [(0, -0.24, 1.05), (0, -0.345, 1.14), (0, -0.345, 1.27), (0, -0.265, 1.39), (0, -0.255, 1.49), (0, -0.305, 1.555)]
        hd, look = (0, -0.315, 1.56), (0, -1, -0.10)
    nk = flesh(P, [0.088, 0.052, 0.035, 0.029, 0.027, 0.030], [0.100, 0.056, 0.037, 0.031, 0.028, 0.032], 12)
    t = np.linalg.norm(nk.v[:, None] - G.spline(P, 40)[None], axis=2).argmin(1) / 39
    c = np.where((t > 0.10)[:, None] & (t < 0.86)[:, None], np.array([B_]), np.array([W]))
    front_ = nk.v[:, 1] < G.spline(P, 40)[(t * 39).astype(int), 1] - 0.004
    c = np.where(((t >= 0.80) & front_)[:, None], np.array([B_]), c)
    nk.c = c.astype(float)
    out += [nk, head(hd, look)]
    legs = []
    dark = (0.13, 0.13, 0.13)
    L = [(-0.05, 0.03, 0.90), (-0.05, 0.05, 0.64), (-0.05, 0.075, 0.46), (-0.048, 0.03, 0.24), (-0.045, 0.0, 0.015)]
    legs.append(flesh(L, [0.045, 0.026, 0.015, 0.011, 0.012], [0.05, 0.028, 0.017, 0.011, 0.012], 8, dark))
    for a in (-32, 0, 32, 180):
        q = math.radians(a)
        ln = 0.13 if a != 180 else 0.05
        legs.append(flesh([(-0.045, 0, 0.018), (-0.045 + math.sin(q) * ln * 0.5, -math.cos(q) * ln * 0.5, 0.014), (-0.045 + math.sin(q) * ln, -math.cos(q) * ln, 0.004)], [0.010, 0.008, 0.003], [0.010, 0.007, 0.003], 6, dark))
    if feeding:
        legs.append(flesh([(q[0] + 0.10, q[1] - 0.10 * (1 - q[2]), q[2]) for q in L], [0.045, 0.026, 0.015, 0.011, 0.012], [0.05, 0.028, 0.017, 0.011, 0.012], 8, dark))
    else:   # the other leg drawn up
        out.append(flesh([(0.055, 0.02, 0.88), (0.06, -0.06, 0.70), (0.06, -0.12, 0.56), (0.06, 0.02, 0.50), (0.06, 0.13, 0.47), (0.06, 0.16, 0.41)], [0.045, 0.026, 0.015, 0.012, 0.010, 0.006], [0.05, 0.028, 0.017, 0.012, 0.010, 0.006], 8, dark))
    return G.join(out), G.join(legs)


def flying():
    """The same bird on the wing, heading -y, its shoulders at the origin: body, inner wing, hand (both for +x)."""
    body = [flesh([(0, -0.36, 0.0), (0, -0.26, 0.0), (0, -0.08, -0.03), (0, 0.14, -0.03), (0, 0.34, 0.0), (0, 0.52, 0.02)], [0.03, 0.085, 0.13, 0.12, 0.07, 0.03], [0.03, 0.09, 0.14, 0.12, 0.06, 0.015], 14)]
    P = [(0, -0.30, 0.01), (0, -0.55, -0.01), (0, -0.80, 0.02), (0, -1.00, 0.04)]
    nk = flesh(P, [0.07, 0.036, 0.027, 0.028], [0.075, 0.036, 0.028, 0.028], 10)
    y = nk.v[:, 1]
    nk.c = np.where(((y < -0.40) & (y > -0.93))[:, None], np.array([B_]), np.array([W])).astype(float)
    body += [nk, head((0, -1.005, 0.04), (0, -1, -0.05))]
    for s in (-1, 1):
        body.append(flesh([(s * 0.04, 0.30, -0.05), (s * 0.035, 0.62, -0.035), (s * 0.03, 0.98, -0.03), (s * 0.03, 1.12, -0.045)], [0.03, 0.012, 0.009, 0.004], [0.03, 0.012, 0.009, 0.004], 6, (0.13, 0.13, 0.13)))
    for i in range(7):
        q = (i / 6 - 0.5)
        body.append(feather((q * 0.08, 0.40, 0.01), (q * 0.30, 0.74 - 0.10 * abs(q), 0.01), 0.075, W, 0.02))
    # The arm: from the shoulder out and forward to the wrist; coverts white, the long inner feathers black.
    inner, hand = [], []
    wx, wy, wz = 0.62, -0.20, 0.13
    arm = flesh([(0.06, -0.16, 0.03), (0.24, -0.10, 0.09), (0.44, -0.16, 0.12), (wx, wy, wz)], [0.05, 0.045, 0.035, 0.022], [0.035, 0.032, 0.026, 0.018], 8)
    inner.append(arm)
    n = 15
    for i in range(n):
        t = (i + 0.3) / n
        x = 0.05 + (wx - 0.05) * t
        yy = np.interp(t, [0, 0.35, 0.7, 1], [-0.12, -0.09, -0.13, wy])
        z = np.interp(t, [0, 0.35, 0.7, 1], [0.03, 0.09, 0.115, wz])
        L = 0.46 + 0.05 * math.sin(t * 3)
        inner.append(feather((x, yy + 0.02, z + 0.004), (x + 0.05 * t + 0.02, yy + L, z - 0.045), 0.085, B_, -0.05, blunt=0.55))
        inner.append(feather((x, yy - 0.01, z + 0.022), (x + 0.03 * t, yy + L * 0.66, z - 0.006), 0.088, W, -0.03, blunt=0.6))
        inner.append(feather((x, yy - 0.01, z - 0.012), (x + 0.03 * t, yy + L * 0.70, z - 0.075), 0.092, W, -0.05, blunt=0.6))
    for i in range(11):   # white primaries, spread like fingers
        t = i / 10
        a = math.radians(np.interp(t, [0, 1], [78, 4]))
        L = np.interp(t, [0, 0.35, 0.8, 1], [0.46, 0.60, 0.68, 0.60])
        x = wx + 0.16 * t
        yy = wy + 0.02 - 0.045 * t
        hand.append(feather((x, yy, wz + 0.004 * i), (x + math.cos(a) * L, yy + math.sin(a) * L, wz + 0.05 + 0.10 * t), 0.075 - 0.018 * t, W, 0.05, blunt=0.3))
        if i < 9:
            hand.append(feather((x, yy - 0.005, wz + 0.02), (x + math.cos(a) * L * 0.45, yy + math.sin(a) * L * 0.45, wz + 0.05), 0.08, W, 0.0, blunt=0.6))
    hand.append(flesh([(wx - 0.02, wy, wz), (wx + 0.10, wy - 0.035, wz + 0.012), (wx + 0.24, wy - 0.035, wz + 0.03)], [0.024, 0.018, 0.006], [0.018, 0.014, 0.005], 7))
    return G.join(body), G.join(inner), G.join(hand)


CIRCLE = np.array([1.2, 1.5, 29.3])   # middle of the cranes' round, in the plan
SCALE = 1.6


def cranes():
    movers = []

    def world(M, p):
        q = O @ M @ np.array([*p, 1.0])
        return [round(float(v), 3) for v in (q[0], q[2], -q[1])]

    def axis(M, d):
        q = (O @ M)[:3, :3] @ np.array(d, float)
        q = q / np.linalg.norm(q)
        return [round(float(v), 4) for v in (q[0], q[2], -q[1])]
    # The one at the table's edge looks about, slowly; its leg stays where it stands.
    a, legs = standing()
    M = T(-0.94, 7.1, max(0.05, ground(-0.94, 7.1))) @ R('Z', 62)
    k = 1.10
    me = put(a, 'abode.crane', M @ S(k), C)
    me['mover'] = 'abode-crane'
    put(legs, 'abode.cranelegs', M @ S(k), C)
    movers.append({'name': 'abode-crane', 'moves': [{'kind': 'swing', 'at': world(M @ S(k), (-0.045, 0, 0)), 'axis': [0, 1, 0], 'angle': 34, 'period': 43}]})
    b, legs2 = standing(True)
    M = T(3.55, 10.6, FLOOR) @ R('Z', 118)
    me = put(b, 'abode.crane2', M, C)
    me['mover'] = 'abode-crane-2'
    put(legs2, 'abode.crane2legs', M, C)
    movers.append({'name': 'abode-crane-2', 'moves': [{'kind': 'swing', 'at': world(M, (0, 0.03, 0.92)), 'axis': axis(M, (1, 0, 0)), 'angle': 5, 'period': 7.3}]})
    body, inner, hand = flying()
    parts = [G.to_mesh(x, 'abode.fly' + n) for x, n in ((body, 'body'), (inner, 'wing'), (hand, 'hand'))]
    left = [G.to_mesh(x.copy().scale(-1, 1, 1), 'abode.fly' + n) for x, n in ((inner, 'wingl'), (hand, 'handl'))]
    for tag, phi, rad, up, sc, beat, ph in (('a', 20, 14.0, 0.0, SCALE, 2.7, 0.0), ('b', 172, 12.6, 2.1, SCALE * 0.94, 3.1, 0.35)):
        p = math.radians(phi)
        at = CIRCLE + np.array([math.cos(p) * rad, math.sin(p) * rad, up])
        # Counter-clockwise from above; the bird looks along -y of its own frame and leans into the turn.
        M = T(*at) @ R('Z', phi + 180) @ R('Y', -13) @ R('X', 3) @ S(sc)
        spin = {'kind': 'spin', 'at': world(np.eye(4), CIRCLE), 'axis': [0, 1, 0], 'period': 31}
        rise = {'kind': 'drift', 'by': [0, 0.55, 0], 'period': 12.4 + 3 * ph, 'phase': ph}
        ob = put(parts[0], 'abode.flybody', M, C)
        ob['mover'] = f'abode-fly-{tag}'
        movers.append({'name': f'abode-fly-{tag}', 'moves': [rise, spin]})
        for side_, me1, me2 in ((1, parts[1], parts[2]), (-1, left[0], left[1])):
            sh = {'kind': 'swing', 'at': world(M, (side_ * 0.06, 0, 0.02)), 'axis': axis(M, (0, -side_, 0)), 'angle': 11, 'period': beat, 'phase': ph}
            wr = {'kind': 'swing', 'at': world(M, (side_ * 0.62, 0, 0.13)), 'axis': axis(M, (0, -side_, 0)), 'angle': 12, 'period': beat, 'phase': round(ph - 0.16, 2)}
            n = 'r' if side_ > 0 else 'l'
            for me_, nm, mv in ((me1, 'wing', [sh]), (me2, 'hand', [wr, sh])):
                ob = put(me_, 'abode.fly' + nm, M, C)
                ob['mover'] = f'abode-fly-{tag}-{nm}-{n}'
                movers.append({'name': ob['mover'], 'moves': mv + [rise, spin]})
    os.makedirs(OUT, exist_ok=True)
    json.dump(movers, open(os.path.join(OUT, 'movers.json'), 'w'), ensure_ascii=False)


def corner():
    """Between the long stair and the gate: a herb plot behind a bamboo fence, spring water led out of the cliff through
    split bamboo into a stone trough, posts for practising footwork, worn on top."""
    r = rng('corner')
    X, Y, W2, D2 = -31.0, 14.6, 3.6, 2.4
    M = T(X, Y, ground(X, Y)) @ R('Z', 14)
    out = []
    pts = [(-W2, -D2), (-1.1, -D2), None, (0.2, -D2), (W2, -D2), (W2, D2), (-W2, D2), (-W2, -D2)]
    for a, b in zip(pts[:-1], pts[1:]):
        if a is None or b is None:
            continue
        a, b = np.array(a), np.array(b)
        n = max(1, int(round(np.linalg.norm(b - a) / 0.34)))
        for i in range(n + 1):
            p = a + (b - a) * i / n
            h = r.uniform(0.72, 0.95)
            out.append(log((p[0], p[1], -0.2), (p[0] + r.normal(0, 0.03), p[1] + r.normal(0, 0.03), h), 0.023, 0.019, 4, 'bamboo', i, 0.0, 2))
        for h in (0.28, 0.62):
            out.append(log((a[0], a[1] - 0.03, h), (b[0], b[1] - 0.03, h + r.normal(0, 0.03)), 0.022, 0.02, 5, 'bamboo', int(h * 9), 0.006, 4))
    beds = []
    for k in range(4):
        y = -D2 + 0.85 + k * 1.05
        q = G.box((2 * W2 - 1.0, 0.62, 0.24), 0.10, seg=(14, 3, 1), mat='soil').move(0, y, 0.05)
        q.v += 0.05 * G.fbm(q.v * 2.2 + k, 3, k)[:, None]
        beds.append(q)
        for x in np.arange(-W2 + 0.8, W2 - 0.7, 0.34):
            if r.random() < 0.13:
                continue
            w = PR.weed(int(r.integers(1000)), r.uniform(0.26, 0.5), ('fern', 'shrub', 'grass', 'shrub')[k], 3)
            beds.append(w.move(x + r.normal(0, 0.05), y + r.normal(0, 0.06), 0.16))
    put(G.join(out), 'abode.fence', M, C)
    put(G.join(beds), 'abode.beds', M, C)
    # Water out of the rock.
    t = [G.stone((1.7, 0.85, 0.62), 551, 0.3, 0.03, 0.10, mat='carved').move(0, 0, 0.28)]
    t.append(G.box((1.4, 0.58, 0.02), 0.004, mat='water').move(0, 0, 0.603))
    t.append(log((0.6, 9.6, 2.95), (0.2, 0.05, 1.12), 0.075, 0.065, 9, 'bamboo', 5, 0.004, 6))
    for y, h in ((1.0, 1.28), (4.0, 1.86), (7.0, 2.42)):
        t.append(log((-0.05, y, -0.2), (0.45, y, h + 0.12), 0.035, 0.03, 6, 'bamboo', 7))
        t.append(log((0.5, y, -0.2), (0.0, y, h + 0.12), 0.035, 0.03, 6, 'bamboo', 8))
    t.append(G.lathe([(0.0, 0), (0.09, 0.02), (0.13, 0.09), (0.11, 0.09), (0.0, 0.03)], 12, 'bamboo').move(0.55, -0.2, 0.62))
    put(G.join(t), 'abode.trough', T(-25.2, 15.8, ground(-25.2, 15.8)) @ R('Z', 8), C)
    for i, (x, y) in enumerate(((0, 0), (0.95, 0.4), (1.75, -0.35), (0.6, 1.35), (1.6, 1.5), (-0.7, 0.95), (2.5, 0.75))):
        h = 0.7 + 0.35 * (i % 4)
        p = log((x, y, -0.3), (x + 0.03, y, h), 0.13, 0.125, 11, 'timber_dark', 60 + i, 0.004, 4)
        px, py = -38.5 + x, 8.6 + y
        put(p, f'abode.stake{i}', T(-38.5, 8.6, ground(px, py)), C)
    st = G.bpy.data.meshes['abode.lantern2']
    for x, y, h, pw in ((-27.4, 12.0, 1.75, 0.38), (-36.0, 11.0, 1.7, 0.36)):
        z = ground(x, y) - 0.04
        put(st, 'abode.lantern2', T(x, y, z) @ R('Z', 20) @ S(h / 3), C)
        put(G.bpy.data.meshes['abode.core2'], 'abode.core2', T(x, y, z) @ R('Z', 20) @ S(h / 3), C)
        lamp(x, y, z + 0.72 * h, pw, 9, 0.22)


def build():
    duet()
    pool()
    path()
    stream()
    corner()
    rim()
    cranes()
