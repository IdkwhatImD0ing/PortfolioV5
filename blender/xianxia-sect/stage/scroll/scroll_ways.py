"""The two stairs of the jade slip pavilion: in from the stele forest, out to the formation. Stone arches on tall piers that
stand in the cloud, a deck of long low steps, landings where one can rest."""
import math

import numpy as np

import kit
import ringhall as H
from ground import steps
from kit import Part, R, S, T, box, fbm, join, noise, put, quads, stone
from props import rail_panel, rail_post

C = 'ways'
g = np.random.default_rng(904)
WIDE = 4.6
STOPS = {'steles': ((5.0, 185.0, -905.0), 40.6), 'scroll': ((-125.0, 205.0, -1045.0), 42.9), 'formation': ((65.0, 220.0, -1195.0), -51.7)}


def point(stop, x, y, z):
    o, yaw = STOPS[stop]
    return (H.place(o, yaw) @ np.array([x, y, z, 1.0]))[:3]


def pier(h, seed):
    """A tall pier, broader below, a string course every few metres, a cutwater on the weather side."""
    lv = np.r_[0.0, 0.55, 0.65, np.arange(4.0, h, 4.2), h]
    half = lambda q: np.array([1.25 + 0.030 * q, WIDE / 2 - 0.10 + 0.022 * q])
    rows = []
    for q in lv:
        a = half(q) + (0.14 if q < 0.6 else 0.0)
        k = 5
        u = np.linspace(-1, 1, k)
        P = np.concatenate([np.stack([u * a[0], np.full(k, -a[1])], 1)[:-1], np.stack([np.full(k, a[0]), u * a[1]], 1)[:-1], np.stack([-u * a[0], np.full(k, a[1])], 1)[:-1], np.stack([np.full(k, -a[0]), -u * a[1]], 1)[:-1]])
        rows.append(np.c_[P, np.full(len(P), -q)])
    p = H.loft(rows, 'ashlar')
    if kit.face_normals(p.v, p.f)[:, 0] @ p.v[p.f].mean(1)[:, 0] < 0:
        p.flip()
    p.v += 0.035 * fbm(p.v * 0.7 + seed, 3, seed)[:, None] * np.array([1, 1, 0])
    bands = [box((2 * half(q)[0] + 0.24, 2 * half(q)[1] + 0.24, 0.30), 0.03, mat='carved').move(0, 0, -q) for q in np.arange(8.2, h - 6, 12.6)]
    p = join([p] + bands)
    p.grow(0.25 + 0.6 * fbm(p.v * np.array([0.4, 0.4, 0.12]), 3, seed + 3))
    p.m[:, 3] = 0.35 * np.clip(noise(np.stack([p.v[:, 0] * 1.2, p.v[:, 1] * 1.2, p.v[:, 2] * 0.08], 1), 5), 0, 1)
    return p


def span(L, rise, seed, crown=1.35):
    """One arch with its walls, deck and parapet kerb: runs along x from 0 to L, climbs by rise. Its foot corners at z = 0."""
    out = []
    r0 = L / 2 - 1.25
    deck = lambda x: rise * x / L
    n = 22
    a = np.linspace(math.pi, 0, n + 1)
    # A flat-crowned arch that leans with the climb.
    ax = L / 2 + np.cos(a) * r0
    az = deck(ax) - crown - (1 - np.sin(a) ** 0.8) * r0 * 0.80
    for s in (-1, 1):
        y = s * (WIDE / 2 - 0.12)
        top = np.stack([ax, np.full(n + 1, y), deck(ax) - 0.22], 1)
        low = np.stack([ax, np.full(n + 1, y), az], 1)
        mid_ = (top + low) / 2
        w = Part(np.concatenate([low, mid_, top]), quads(np.arange(3 * (n + 1)).reshape(3, n + 1).T), None, 'ashlar')
        if kit.face_normals(w.v, w.f)[:, 1].sum() * s < 0:
            w.flip()
        w.v[:, 1] += 0.03 * fbm(w.v * 1.1, 3, seed)
        out.append(w)
        for x0, x1 in ((0.0, 1.25), (L - 1.25, L)):
            e = Part([(x0, y, deck(x0) - 0.22), (x1, y, deck(x1) - 0.22), (x1, y, min(az[0], az[-1]) - 1.0), (x0, y, min(az[0], az[-1]) - 1.0)], [[0, 1, 2, 3]], None, 'ashlar')
            if kit.face_normals(e.v, e.f)[0, 1] * s < 0:
                e.flip()
            out.append(e)
        # The ring stones.
        for k in range(n):
            p, q = np.array([ax[k], az[k]]), np.array([ax[k + 1], az[k + 1]])
            d = q - p
            l = np.linalg.norm(d)
            nn = np.array([-d[1], d[0]]) / l
            c = (p + q) / 2 + nn * 0.30
            t = box((l - 0.02, 0.22, 0.60), 0.025, mat='step').rot('Y', -math.degrees(math.atan2(d[1], d[0]))).move(c[0], y + s * 0.05, c[1])
            out.append(t.dye(np.clip(g.normal(0.95, 0.13), 0.6, 1.3)))
        m = int(round(L / 1.9))
        for k in range(m):
            x = (k + 0.5) * L / m
            t = stone((L / m - 0.02, 0.52, 0.30), seed * 50 + k, 0.8, 0.014, 0.07, mat='step').rot('Y', -math.degrees(math.atan2(rise, L))).move(x, s * (WIDE / 2 - 0.10), deck(x) - 0.02)
            out.append(t.dye(np.clip(g.normal(0.95, 0.12), 0.6, 1.3)))
    b = Part(np.concatenate([np.stack([ax, np.full(n + 1, v), az], 1) for v in (-WIDE / 2 + 0.15, 0, WIDE / 2 - 0.15)]), quads(np.arange(3 * (n + 1)).reshape(3, n + 1).T), None, 'ashlar')
    if kit.face_normals(b.v, b.f)[:, 2].sum() > 0:
        b.flip()
    b.m[:, 0] = 0.6
    out.append(b)
    k = max(1, int(round(rise / 0.155))) if rise > 0.3 else 0
    w = WIDE / 2 - 0.34
    if k:
        out.append(steps(-w, w, 0.0, L, 0.0 - 0.02, rise - 0.02, k, seed + 5, stones=(1.2, 1.9), hollow=0.025, fine=False).rot('Z', -90).scale(1, -1, 1))
    p = join(out)
    p.grow(0.18 + 0.5 * fbm(p.v * 0.6, 3, seed + 4))
    return p


def viaduct(name, A, B_, spans, sea, seed):
    """From A to B: the same arch again and again, a landing pier between, rails along both sides."""
    d = B_ - A
    run = math.hypot(d[0], d[1])
    yaw = math.degrees(math.atan2(d[1], d[0]))
    F = T(*A) @ R('Z', yaw)
    L, rise = run / spans, d[2] / spans
    r = np.random.default_rng(seed)
    me = [kit.to_mesh(span(L, rise, seed + k), f'{name}.span{k}') for k in range(2)]
    pm = {}
    posts = [kit.to_mesh(rail_post(20 + k, 1.45, k), f'{name}.post{k}') for k in range(2)]
    sl = rise / L
    m = int(round(L / 2.15))
    panels = [rail_panel(L / m - 0.28, 1.0, 9 + k, k // 2) for k in range(3)]
    for q in panels:
        q.v[:, 2] += q.v[:, 0] * sl
    panels = [kit.to_mesh(q, f'{name}.panel{k}') for k, q in enumerate(panels)]
    for i in range(spans):
        put(me[i % 2], me[i % 2].name, C, F @ T(i * L, 0, i * rise))
        for s in (-1, 1):
            y = s * (WIDE / 2 - 0.12)
            for k in range(m):
                x = i * L + (k + 0.5) * L / m
                z = x * sl + 0.12
                put(posts[int(r.integers(2))], posts[0].name, C, F @ T(x - L / m / 2, y, z - sl * L / m / 2) @ R('Z', r.normal(0, 1.2)) @ R('X', r.normal(0, 1.0)))
                if r.random() > 0.03:
                    j = 2 if r.random() < 0.07 else int(r.integers(2))
                    put(panels[j], panels[j].name, C, F @ T(x, y, z) @ R('X', r.normal(0, 0.6)))
    for i in range(1, spans):
        z = i * rise
        h = round((A[2] + z - sea + 14) / 6) * 6
        if h not in pm:
            pm[h] = kit.to_mesh(pier(h, seed + h), f'{name}.pier{h}')
        put(pm[h], pm[h].name, C, F @ T(i * L, 0, z - 0.9))
    # Abutments that die into the rock.
    for x, z, k in ((0.4, 0, 1), (run - 0.4, d[2], 2)):
        q = box((3.0, WIDE + 0.5, 9.0), 0.04, seg=(2, 3, 5), mat='ashlar')
        q.v += 0.05 * fbm(q.v * 0.8 + k, 3, k)[:, None]
        q.grow(0.3 + 0.5 * fbm(q.v * 0.4, 3, k))
        put(q, f'{name}.end{k}', C, F @ T(x, 0, z - 4.75))


def build(O):
    viaduct('in', point('steles', -15, 47.2, -0.30), point('scroll', 12, -46.4, -0.32), 6, 148.0, 11)
    viaduct('out', point('scroll', 46.4, -3.5, -0.32), point('formation', 0, -64.4, -0.36), 8, 165.0, 23)
    return []
