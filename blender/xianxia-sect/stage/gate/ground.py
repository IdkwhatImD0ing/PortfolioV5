"""Slabs, steps and walls: stones laid one by one, each with its own size, tilt and damage. Blender axes."""
import numpy as np

from kit import Part, fbm, join, noise, quads, smooth


def rng(seed):
    return np.random.default_rng(seed)


def flag(P, z, gx, gy, g, water, dish=0.0, edge=0.022, skirt=0.13, chips=(), mat='paving', plain=False, number=None):
    """A flagstone: one rigid stone from four corners (anticlockwise from above), its middle at z, leaning gx and gy, its
    arris worn round, its sides `skirt` deep. water(x, y): how high the rain stands there. dish: how far feet have hollowed its middle."""
    P = np.asarray(P, float)
    c = P.mean(0)
    lu, lv = max(np.linalg.norm(P[1] - P[0]), 0.05), max(np.linalg.norm(P[3] - P[0]), 0.05)
    eu, ev = min(edge / lu, 0.2), min(edge / lv, 0.2)
    long_ = [0.5] if not plain and max(lu, lv) > 1.7 or dish else []
    u = np.array([0, 1.0]) if plain else np.r_[0, eu, long_ if lu >= lv or dish else [], 1 - eu, 1]
    v = np.array([0, 1.0]) if plain else np.r_[0, ev, long_ if lv > lu or dish else [], 1 - ev, 1]
    U, V = np.meshgrid(u, v, indexing='ij')
    X = (P[0] * ((1 - U) * (1 - V))[..., None] + P[1] * (U * (1 - V))[..., None] + P[2] * (U * V)[..., None] + P[3] * ((1 - U) * V)[..., None])
    rim = np.zeros(U.shape, bool)
    if not plain:
        rim[0], rim[-1], rim[:, 0], rim[:, -1] = True, True, True, True
    Z = z + (X[..., 0] - c[0]) * gx + (X[..., 1] - c[1]) * gy
    Z = Z - dish * np.clip(1 - np.maximum(np.abs(U - 0.5), np.abs(V - 0.5)) * 2.2, 0, 1) - rim * g.uniform(0.005, 0.014, U.shape)
    for k in chips if not plain else ():
        i, j = ((0, 0), (-1, 0), (-1, -1), (0, -1))[k]
        q = g.uniform(0.07, 0.20)
        ii, jj = (1 if i == 0 else -2), (1 if j == 0 else -2)
        X[i, j] += (c - X[i, j]) * q / max(np.linalg.norm(c - X[i, j]), 0.3)
        X[ii, jj] += (c - X[ii, jj]) * (q + 0.05) / max(np.linalg.norm(c - X[ii, jj]), 0.3)
        Z[i, j] -= 0.030
    top = np.concatenate([X, Z[..., None]], -1)
    n0, n1 = U.shape
    ids = np.arange(n0 * n1).reshape(n0, n1)
    loop = np.concatenate([ids[:-1, 0], ids[-1, :-1], ids[:0:-1, -1], ids[0, :0:-1]])
    m, V_ = len(loop), top.reshape(-1, 3)
    a, k = np.arange(m), len(V_)
    b = (a + 1) % m
    if skirt:
        p = Part(np.concatenate([V_, V_[loop] - np.array([0, 0, skirt])]), np.concatenate([quads(ids), np.stack([loop[a], k + a, k + b, loop[b]], 1)]), None, mat)
    else:
        p = Part(V_, quads(ids), None, mat)
    p.uv = p.v[np.maximum(p.f, 0)][..., :2].copy()
    p.m[k:, 0] = 0.25
    p.m[:k, 0] = np.where(rim.reshape(-1), 0.85, 1.0)
    if water is not None:
        p.lay(g.random() if number is None else number, water(p.v[:, 0], p.v[:, 1]) - p.v[:, 2])
    return p


def split(P, g):
    """A slab that has cracked across: two slabs with a hair of space between them."""
    P = np.asarray(P, float)
    a, b = g.uniform(0.3, 0.7), g.uniform(0.3, 0.7)
    s = 0.006 / max(np.linalg.norm(P[1] - P[0]), 0.1)
    lo, hi = P[0] + (P[1] - P[0]) * a, P[3] + (P[2] - P[3]) * b
    d = (P[1] - P[0]) * s
    return [P[0], lo - d, hi - d, P[3]], [lo + d, P[1], P[2], hi + d]


def steps(x0, x1, y0, y1, z0, z1, n, seed, stones=(1.3, 2.1), hollow=0.025, wet=None, mat='step', broken=0.05, fine=True):
    """A flight that rises from (y0, z0) to (y1, z1) in n steps, each laid of several cut stones. Climbs towards +y.
    Flat treads, an arris that is still sharp where nobody walks, upright joints. fine: chips, and dirt in the corners."""
    g = rng(seed)
    run, rise = (y1 - y0) / n, (z1 - z0) / n
    xc, wide = (x0 + x1) / 2, x1 - x0
    V, F, M, C, at = [], [], [], [], 0
    for i in range(n):
        yf, zt = y0 + i * run, z0 + (i + 1) * rise
        cuts = [x0]
        while cuts[-1] < x1 - 0.01:
            nx = cuts[-1] + g.uniform(*stones)
            cuts.append(x1 if nx > x1 - stones[0] * 0.6 else nx)
        stones_ = []  # (left, right, how much each side leans, joints' half width, stone's settling)
        for a, b in zip(cuts[:-1], cuts[1:]):
            dy, dz, tw, ti = g.normal(0, 0.006), g.normal(0, 0.0045), g.normal(0, 0.0028), g.normal(0, 0.004)
            tone = np.clip(1 + g.normal(0, 0.13), 0.68, 1.35) * (1 + np.array([0.03, 0.0, -0.045]) * g.normal(0, 1))
            q = g.random()
            if q < broken * 0.8:  # slid out of its bed
                dz, dy, ti, tw = dz - g.uniform(0.010, 0.035), dy - g.uniform(0.02, 0.07), g.normal(0, 0.030), g.normal(0, 0.012)
            elif q < broken * 1.5:  # a new stone, not yet worn or stained
                tone = tone * 1.42
            if fine and g.random() < broken and b - a > 1.0:  # cracked across, slanting
                m, sl = a + (b - a) * g.uniform(0.3, 0.7), g.uniform(-0.16, 0.16)
                d = g.uniform(0.004, 0.014)
                stones_ += [(a, m, 0, sl, (dy, dz, tw, ti), tone), (m, b, sl, 0, (dy - d, dz - d * 1.4, tw * 2, ti * 1.5), tone)]
            else:
                stones_.append((a, b, 0, 0, (dy, dz, tw, ti), tone))
        for a, b, la, lb, (dy, dz, tw, ti), tone in stones_:
            cell = 0.7 if fine else 1.4
            t = np.linspace(0, 1, max(1, int(round((b - a) / cell))) + 1)
            blows = [(g.uniform(0.06, 0.94), g.uniform(0.03, 0.11), g.uniform(0.35, 1.3)) for _ in range(g.poisson(0.55))] if fine else []
            for c, w_, _ in blows:
                w_ = w_ / (b - a)
                t = np.r_[t[np.abs(t - c) > w_ * 1.25], c + w_ * np.array([-1, -0.35, 0.4, 1])]
            lip = [0.03 / (b - a), 1 - 0.03 / (b - a)] if fine else []
            t = np.unique(np.clip(np.r_[0, lip, t, 1], 0, 1))
            hit = np.zeros(len(t))
            for c, w_, q in blows:
                hit = np.maximum(hit, q * np.clip((1.05 - np.abs(t - c) / (w_ / (b - a))) * 1.8, 0, 1) * g.uniform(0.7, 1.0, len(t)))
            for e in (0, -1):
                if fine and g.random() < 0.13:  # a corner knocked off
                    hit[e] = max(hit[e], g.uniform(0.5, 1.5))
            gap = g.uniform(0.003, 0.010)
            x_ = a + gap + (b - a - 2 * gap) * t
            # Feet keep to the middle of a flight. The stones were worn where they lie, so the hollow runs across the joints.
            w = hollow * np.exp(-((x_ - xc) / (wide * 0.20)) ** 2) * (0.75 + 0.5 * noise(np.array([[i * 0.2, seed, 0]]), 3)[0])
            cut_ = 0.007 + 0.010 * w / max(hollow, 1e-6) + g.uniform(0, 0.004)
            # (y into the step, z against the top, how dirty, open air)
            rows = [(run + 0.03, -0.25 * w, 1.0, 0.45)]
            if fine:
                rows.append((run - 0.055, -0.3 * w, 0.15, 0.9))
            rows += [(cut_ + 0.055 * hit + 0.4 * w, -w - 0.004 * hit, 0.0, 1.0), (0.0 + 0.012 * hit, -w - cut_ - 0.048 * hit, 0.0, 1.0)]
            if fine:
                rows.append((0.002, -rise + 0.055, 0.2, 0.9))
            rows.append((0.004, -rise - 0.03, 1.0, 0.4))
            nr, nx = len(rows), len(t)
            lean = la * (1 - t) + lb * t
            v = np.zeros((nr, nx, 3))
            grime = np.zeros((nr, nx))
            m = np.zeros((nr, nx, 4))
            side = smooth(0.7, 0.0, np.minimum(x_ - x0, x1 - x_))
            patch = np.clip(0.45 + 0.9 * noise(np.stack([x_ * 0.8, x_ * 0 + i * 0.31, x_ * 0 + seed], 1), 8), 0, 1)
            for r, (y, z, dirt, air) in enumerate(rows):
                y = np.broadcast_to(y, t.shape)
                v[r, :, 0] = x_ + lean * (y / run - 0.5)
                v[r, :, 1] = yf + dy + y + (x_ - (a + b) / 2) * ti
                v[r, :, 2] = zt + dz + (x_ - (a + b) / 2) * tw + z
                grime[r] = np.clip(dirt * (0.55 + 0.45 * patch) + 0.35 * side, 0, 1)
                m[r, :, 0] = air
                m[r, :, 2] = np.clip(dirt * (0.35 + 0.9 * patch) + side * 0.5 * (0.3 + patch), 0, 1)
            col = tone * (1 - 0.62 * grime[..., None]) * (1 - grime[..., None] * np.array([0.0, 0.02, 0.18]))
            col = col * (1 + 0.16 * (w / max(hollow, 1e-6)))[None, :, None]
            if fine:  # black dirt sits in the upright joints
                col = col * np.where((t == 0) | (t == 1), 0.42, 1.0)[None, :, None]
            if wet is not None:
                k_ = wet(x_)
                m[..., 3] = 0.45 * k_
                col = col * (1 - 0.45 * k_)[None, :, None]
            ids = at + np.arange(nr * nx).reshape(nr, nx)
            V.append(v.reshape(-1, 3))
            F.append(quads(ids))
            M.append(m.reshape(-1, 4))
            C.append(col.reshape(-1, 3))
            at += nr * nx
    p = Part(np.concatenate(V), np.concatenate(F), None, mat, np.clip(np.concatenate(M), 0, 1))
    p.c = np.concatenate(C)
    from kit import face_normals
    if face_normals(p.v, p.f)[:, 2].sum() < 0:
        p.flip()
    q = p.v[np.maximum(p.f, 0)]
    p.uv = np.stack([q[..., 0], q[..., 1] + q[..., 2]], -1)
    return p


def wall(L, H, seed, course=(0.62, 0.85), length=(1.1, 2.3), batter=0.10, bulge=0.05, mat='step', cell=0.55, depth=0.12):
    """A retaining wall of big rough-faced blocks. Runs along x from 0 to L, faces -y, foot at z = 0, top at z = H, leans back."""
    g = rng(seed)
    out, z = [], 0.0
    while z < H - 0.05:
        h = min(g.uniform(*course), H - z)
        if H - z - h < 0.3:
            h = H - z
        x = -g.uniform(0, 1.0)
        while x < L:
            w = g.uniform(*length)
            a, b = max(0, x), min(L, x + w)
            x += w
            if b - a < 0.12:
                continue
            nx, nz = max(1, int(round((b - a) / cell))), max(1, int(round(h / cell)))
            e = 0.012
            xs = np.r_[a + e, a + e + 0.05, np.linspace(a + 0.062, b - 0.062, nx + 1)[1:-1], b - e - 0.05, b - e]
            zs = np.r_[z + e, z + e + 0.05, np.linspace(z + 0.062, z + h - 0.062, nz + 1)[1:-1], z + h - e - 0.05, z + h - e]
            U, W = np.meshgrid(xs, zs, indexing='ij')
            rim = np.zeros(U.shape)
            rim[0], rim[-1], rim[:, 0], rim[:, -1] = 1, 1, 1, 1
            o = g.uniform(0, 50)
            push = g.normal(0, 0.012) + (0.05 if g.random() < 0.04 else 0)
            Y = -(bulge * 0.4 * (1 - rim) + bulge * fbm(np.stack([U * 1.1 + o, W * 1.3, U * 0], -1), 3, seed) * (1 - 0.5 * rim) + push) + rim * 0.035
            Y = Y + batter * W + g.normal(0, 0.01) * (U - a)
            n0, n1 = U.shape
            ids = np.arange(n0 * n1).reshape(n0, n1)
            V = np.stack([U, Y, W], -1).reshape(-1, 3)
            loop = np.concatenate([ids[:-1, 0], ids[-1, :-1], ids[:0:-1, -1], ids[0, :0:-1]])
            k, m = len(V), len(loop)
            low = V[loop] + np.array([0, depth, 0])
            i, j = np.arange(m), (np.arange(m) + 1) % m
            f = np.concatenate([quads(ids), np.stack([loop[i], k + i, k + j, loop[j]], 1)])
            p = Part(np.concatenate([V, low]), f, None, mat)
            p.uv = p.v[np.maximum(p.f, 0)][..., [0, 2]].copy()
            p.m[k:, 0] = 0.2
            p.m[:k, 0] = np.where(rim.reshape(-1) > 0, 0.7, 1)
            p.grow(0.35 * fbm(p.v * 0.6, 3, seed + 2) + 0.25 * smooth(H - 1.0, H, p.v[:, 2]) + 0.15)
            p.dye(np.clip(g.normal(0.80, 0.13), 0.5, 1.1) * (1 + np.array([0.03, 0, -0.04]) * g.normal(0, 1)))
            out.append(p)
        z += h
    # Behind the blocks: the packed core, so no light comes through a joint.
    y = np.array([[0.0, depth], [H, depth + batter * H]])
    core = Part([(0, y[0, 1], 0), (L, y[0, 1], 0), (L, y[1, 1], H), (0, y[1, 1], H)], [[0, 1, 2, 3]], None, 'soil')
    core.m[:, 0] = 0.1
    return join(out + [core])
