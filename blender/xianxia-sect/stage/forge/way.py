"""The way in from the terrace: a plank road 栈道 on beams and posts, over the ridge the cloud pours across, up the flank of
the next one by flights of plank steps, to the stone landing before the archway. box.sh run forge/way.py
in/forge/ground.json (heights of the rock, from heights.mjs) says how long the posts are."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

fresh()
from ground import flag, steps
from props import rail_panel, rail_post, silk_lantern, weed

C = Coll('way')
g = np.random.default_rng(505)
W = 2.3
BAY = 3.0
UP = 1.68

GR = json.load(open(os.path.join(STAGE, 'in', 'forge', 'ground.json')))
GH = np.array(GR['h']).reshape(GR['nz'], GR['nx'])


def ground(x, z):
    """Height of the rock under a place of the page."""
    i = np.clip((x - GR['x']) / GR['step'], 0, GR['nx'] - 1.001)
    j = np.clip((z - GR['z']) / GR['step'], 0, GR['nz'] - 1.001)
    a, b = int(i), int(j)
    q = GH[b:b + 2, a:a + 2]
    return float(np.median(q)), float(q.max())


# ------------------------------------------------------------ the line, in the page's axes: x, z and the height it wants
END = np.array(to_page((0, -58.2, 0)))
KEYS = [(-68.0, -207.5, 70.35), (-58.0, -206.8, 70.3), (-46.0, -206.5, 69.0), (-35.0, -210.0, 68.4), (-22.0, -217.0, 68.8), (-4.0, -221.5, 69.8), (8.0, -228.5, 71.2), (19.0, -236.0, 74.4),
        (27.0, -244.0, 76.4), (32.5, -253.0, 78.5), (38.0, -263.0, 81.5), (44.0, -273.0, 85.0), (50.5, -283.0, 87.6), (58.0, -293.0, 91.5), (END[0] - 2.4, END[2] + 3.4, 94.6), (END[0], END[2], END[1])]
K_ = np.array(KEYS)
P = spline(K_, 400)
P[:, 2] = np.interp(np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))], np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))][np.linspace(0, 399, len(K_)).astype(int)], K_[:, 2])
L = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]
n = int(round(L[-1] / BAY))
s = np.linspace(0, L[-1], n + 1)
Q = np.stack([np.interp(s, L, P[:, k]) for k in range(3)], 1)
want = np.array([max(q[2], ground(q[0], q[1])[1] + 0.8) for q in Q])
want[-1] = END[1]
want = np.minimum(want, END[1])
want = np.maximum.accumulate(want)
Y = END[1] - UP * np.round((END[1] - want) / UP)
for i in range(n - 1, -1, -1):  # never more than one flight in a bay
    Y[i] = max(Y[i], Y[i + 1] - UP)
print('way', round(L[-1]), 'm', n, 'bays', int(((np.diff(Y)) > 0.1).sum()), 'flights', Y[0], Y[-1])


# ------------------------------------------------------------ pieces: x along the way, y to its left, z up from the boards
def plank(L_, w, seed):
    r = rng(seed)
    p = box((w, L_, 0.065), 0.010, seg=(1, 2, 1), grain=1, mat='timber_dark')
    p.v[:, 2] += 0.012 * noise(p.v * np.array([3, 1.3, 1]) + seed, seed)
    p.bare(fbm(p.v * np.array([4, 0.9, 1]) + seed, 3, seed) > 0.05)
    return p.dye(np.clip(r.normal(0.85, 0.2), 0.45, 1.3) * np.array([1.02, 1, 0.96]))


def rail_(r, h0, h1, gap):
    """Posts and two ropes along the outer side; one post leans."""
    out = []
    for k, (x, z) in enumerate(((0.0, h0), (BAY / 2, (h0 + h1) / 2))):
        out.append(box((0.10, 0.10, 1.25), 0.014, mat='timber_dark', seg=(1, 1, 2)).rot('X', r.normal(0, 3)).rot('Y', r.normal(0, 3)).move(x + 0.08, 0, z + 0.45))
    for z in (0.96, 0.52):
        a, b, c = np.array([0.08, 0, h0 + z]), np.array([BAY / 2 + 0.08, 0, (h0 + h1) / 2 + z]), np.array([BAY + 0.08, 0, h1 + z])
        for u, v in ((a, b), (b, c)):
            out.append(tube(hang_line(u, v, 0.07 + 0.05 * r.random(), 6), 0.024, 5, caps=False, mat='rope'))
    return join(out)


def bay_level(seed):
    r = rng(seed)
    out = [box((BAY + 0.25, 0.16, 0.20), 0.016, seg=(3, 1, 1), grain=0, mat='timber_dark').move(BAY / 2, s_ * (W / 2 - 0.25), -0.17).dye(0.7) for s_ in (-1, 1)]
    x = 0.02
    while x < BAY - 0.12:
        w = r.uniform(0.20, 0.31)
        if r.random() > 0.05:
            out.append(plank(W + r.uniform(-0.05, 0.28), w, int(r.integers(9999))).rot('Z', r.normal(0, 1.0)).rot('X', r.normal(0, 0.5)).move(x + w / 2, r.normal(0, 0.05), r.normal(0, 0.008)))
        x += w + r.uniform(0.012, 0.035)
    return join(out)


def bay_steps(seed):
    r = rng(seed)
    a = math.degrees(math.atan2(UP, BAY))
    out = [box((math.hypot(BAY, UP) + 0.3, 0.12, 0.34), 0.016, seg=(3, 1, 1), grain=0, mat='timber_dark').rot('Y', -a).move(BAY / 2, s_ * (W / 2 - 0.12), UP / 2 - 0.16).dye(0.75) for s_ in (-1, 1)]
    k = 10
    for i in range(k):
        out.append(plank(W - 0.1, BAY / k + 0.05, int(r.integers(9999))).rot('Z', r.normal(0, 0.8)).move((i + 0.5) * BAY / k, 0, (i + 1) * UP / k - 0.03 + r.normal(0, 0.004)))
    return join(out)


LV = [kit.to_mesh(bay_level(k + 20), f'way.level{k}') for k in range(3)]
ST = [kit.to_mesh(bay_steps(k + 40), f'way.steps{k}') for k in range(2)]
beam_ = box((0.24, W + 1.7, 0.26), 0.022, seg=(1, 4, 1), grain=1, mat='timber_dark', inset=0.03).move(0, 0.35, -0.40)
RL = [[kit.to_mesh(rail_(rng(90 + k + 10 * j), 0.1 * j, UP * j, 0), f'way.rail{j}{k}') for k in range(2)] for j in range(2)]
# Out in the open the beam ends a hand beyond the posts on both sides.
BO = kit.to_mesh(box((0.24, W + 0.5, 0.26), 0.022, seg=(1, 4, 1), grain=1, mat='timber_dark', inset=0.03).move(0, 0, -0.40), 'way.beam.open')
wedge = join([box((0.10, 0.28, 0.16), 0.012, mat='timber_dark').move(s_ * 0.13, 1.35, -0.24) for s_ in (-1, 1)])
BM = kit.to_mesh(join([beam_, wedge]), 'way.beam')


def trunk(L_, seed):
    """A post hewn from one trunk, its head at 0. The page only knows one size for a piece, so a post stretched to its length
    would be taken for a short one and dropped while its foot is out of the picture: each length is a piece of its own."""
    z = np.linspace(-L_, 0, max(3, int(L_ / 2.2) + 2))
    p = lathe([(0.135 + 0.0052 * -q, q) for q in z], 9, 'timber_dark')
    p.v[:, :2] *= (1 + 0.07 * noise(np.c_[p.v[:, :2] * 5, p.v[:, 2] * 0.8 + seed], seed))[:, None]
    p.v[:, 0] += 0.06 * noise(np.c_[p.v[:, 2] * 0.35 + seed, p.v[:, 2] * 0, p.v[:, 2] * 0], seed + 1)
    return p


LENGTHS = [1.2, 1.7, 2.4, 3.4, 4.8, 6.8, 9.6, 13.6, 19.0, 27.0]
PT = [kit.to_mesh(trunk(q, 4 + k), f'way.post{k}') for k, q in enumerate(LENGTHS)]
BRACE = 2.8
br = kit.to_mesh(box((0.12, BRACE + 0.25, 0.14), 0.014, seg=(1, 2, 1), grain=1, mat='timber_dark').move(0, BRACE / 2, 0), 'way.brace')
STUB = kit.to_mesh(stone((0.7, 0.7, 0.5), 60, 0.4, 0.02, 0.12, mat='boulder').move(0, 0, 0.05), 'way.foot')
LAN = [kit.to_mesh(silk_lantern(0.62, 0.27, 5 + k, 0.22, (1.0, 0.75)[k], 0.3), f'way.lantern{k}') for k in range(2)]
arm = kit.to_mesh(join([box((0.12, 0.12, 3.1), 0.014, mat='timber_dark', seg=(1, 1, 3)).move(0, 0, 1.0), box((0.08, 0.95, 0.08), 0.010, grain=1, mat='timber_dark').move(0, 0.38, 2.42), tube([(0, 0.02, 1.95), (0, 0.45, 2.38)], 0.03, 6, mat='timber_dark')]), 'way.arm')
RAG = kit.to_mesh(join([tube([(0, 0, 0.02), (0, 0, -0.02)], 0.03, 5, mat='cloth_red')] + [Part(np.array([(0.02 + q * 0.03, -0.012, -t * 0.62) if e == 0 else (0.02 + q * 0.03 + 0.10, 0.02 * math.sin(t * 6), -t * 0.62) for t in np.linspace(0, 1, 6) for e in (0, 1)]) + [0, 0.02 * q, 0], [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(5)], None, 'cloth_red').mask(a=lambda v: np.clip(-v[:, 2] / 0.62, 0, 1) * 0.7, b=0.5) for q in range(3)]), 'cloth.way.rag', 60)


def world(p):
    """A place of the page, in the plan's axes."""
    return to_local(*p)


for i in range(n):
    a = world((Q[i, 0], Y[i], Q[i, 1]))
    b = world((Q[i + 1, 0], Y[i + 1], Q[i + 1, 1]))
    d = b - a
    ln = math.hypot(d[0], d[1])
    yaw = math.degrees(math.atan2(d[1], d[0]))
    M = T(*a) @ R('Z', yaw)
    # The rail stands on the side of the drop, the beams run back into the rock.
    nx, nz = -(Q[i + 1, 1] - Q[i, 1]), Q[i + 1, 0] - Q[i, 0]
    nl = math.hypot(nx, nz)
    left = ground(Q[i, 0] + nx / nl * -6, Q[i, 1] + nz / nl * -6)[0]
    right = ground(Q[i, 0] + nx / nl * 6, Q[i, 1] + nz / nl * 6)[0]
    flip = 1 if left >= right else -1  # in the plan, left of the way is minus this normal
    F = S(1, flip, 1)
    up = Y[i + 1] - Y[i] > 0.1
    me = ST[int(g.integers(2))] if up else LV[int(g.integers(3))]
    C.put(me, me.name, M @ S(ln / BAY, 1, 1) @ F @ R('X', g.normal(0, 0.5)))
    # Which side falls away: that one needs a rail. In the open both do, and there the beams lie on posts alone.
    fall = {s_: max(ground(*to_page((M @ np.array([x_, s_ * 3.4, 0, 1]))[:3])[::2])[1] for x_ in (0.0, ln)) < Y[i] - 1.4 for s_ in (-1, 1)}
    C.put(BO if all(fall.values()) else BM, 'way.beam', M @ T(0.0, 0, 0) @ F @ R('Z', g.normal(0, 1.5)))
    for s_ in (-1, 1):
        if fall[s_] or s_ == -flip:
            C.put(RL[int(up)][int(g.integers(2))], 'way.rail', M @ S(ln / BAY, 1, 1) @ T(0, s_ * (W / 2 + 0.02), 0))
    for s_ in (-1, 1):
        q = M @ np.array([0, s_ * (W / 2 - 0.22), -0.5, 1])
        w = to_page(q[:3])
        gy = ground(w[0], w[2])[0]
        h = w[1] - gy
        if h < 0.25:
            continue
        h = min(h, 26.0)  # those over the cloud end in it
        k = min(range(len(LENGTHS)), key=lambda j: abs(math.log(LENGTHS[j] / (h + 0.5))))
        C.put(PT[k], 'way.post', T(*q[:3]) @ R('Z', g.uniform(0, 360)) @ R('X', g.normal(0, 0.7)) @ S((h + 0.5) / LENGTHS[k]))
        if h > 2.2:
            t = min(2.1, h * 0.6)
            for low in ((0.0, 3.6) if h > 7 and i % 2 == 0 else (0.0,)):
                C.put(br, 'way.brace', T(*(q[:3] + np.array([0, 0, -t - low]))) @ R('Z', yaw + (0 if s_ < 0 else 180)) @ T(0.10 * s_, 0, 0) @ R('X', math.degrees(math.atan2(t, W - 0.44))) @ S(math.hypot(t, W - 0.44) / BRACE))
        elif h < 6:
            C.put(STUB, 'way.foot', T(q[0], q[1], q[2] - h) @ R('Z', g.uniform(0, 360)))
    if i % 6 == 3:
        A = M @ T(0.1, 0, 0) @ F @ T(0, -W / 2 - 0.08, 0)
        C.put(arm, 'way.arm', A @ R('Y', g.normal(0, 2)))
        k = int(g.integers(2))
        lp = A @ T(0, 0.78, 2.38)
        up_ = np.eye(4)
        up_[:3, 3] = lp[:3, 3]
        C.put(LAN[k], 'way.lantern', up_ @ R('X', g.normal(0, 3)))
        C.lamp(up_[:3, 3] + [0, 0, -0.5], (0.62, 0.42)[k], 8.5, 0.92, 0.3)
    if i % 5 == 1:
        A = M @ T(0.08, 0, 0) @ F @ T(0, -W / 2 - 0.03, 0.98)
        r_ = np.eye(4)
        r_[:3, 3] = A[:3, 3]
        C.put(RAG, 'cloth.way.rag', r_ @ R('Z', g.uniform(0, 360)), tint=(0.8, 0.8, 0.8))

# ------------------------------------------------------------ the stone landing before the archway
st = []
y = -58.0
while y < -43.2:
    d = g.uniform(1.2, 1.9)
    x = -5.6 + g.uniform(-0.3, 0.3)
    while x < 5.4:
        w = g.uniform(1.4, 2.4)
        p = np.array([(x + 0.01, y + 0.01), (x + w - 0.012, y + 0.01), (x + w - 0.012, y + d - 0.012), (x + 0.01, y + d - 0.012)])
        q = flag(p, g.normal(-0.005, 0.010), g.normal(0, 0.006), g.normal(0, 0.006), g, lambda u, v: np.full(len(u), -0.028) + 0.02 * noise(np.stack([u * 0.5, v * 0.5, u * 0], -1), 3), chips=[k for k in range(4) if g.random() < 0.12], number=g.beta(1.3, 1.5), skirt=0.16)
        q.c[:, :3] = np.clip(g.normal(0.66, 0.13), 0.35, 1.0) * (0.72 + 0.28 * q.m[:, :1])
        st.append(q)
        x += w
    y += d
C.put(join(st), 'way.landing', lit=True, angle=32)
bd = Part([(-6, -58.2, -0.06), (6, -58.2, -0.06), (6, -43, -0.06), (-6, -43, -0.06)], [[0, 1, 2, 3]], None, 'gravel').dye(0.4)
C.put(bd, 'way.bed')
kb = [kit.to_mesh(stone((2.1, 0.7, 0.55), 70 + k, 0.5, 0.014, 0.1, mat='step').grow(0.3).dye(0.75), f'way.kerb{k}') for k in range(2)]
posts = [kit.to_mesh(rail_post(k + 5, 1.35, k % 2).dye(0.8), f'way.railpost{k}') for k in range(2)]
panels = [kit.to_mesh(rail_panel(1.9, 0.98, s_, e).dye(0.8), f'way.panel{e}') for s_, e in ((3, 0), (4, 1))]
for s_ in (-1, 1):
    for k in range(6):
        yy = -57.0 + k * 2.15
        C.put(kb[k % 2], 'way.kerb', T(s_ * 6.0, yy, -0.16 + g.normal(0, 0.01)) @ R('Z', 90 + g.normal(0, 1)))
        C.put(posts[k % 2], 'way.railpost', T(s_ * 6.0, yy - 1.07, 0.08) @ R('X', g.normal(0, 1.5)) @ R('Y', g.normal(0, 1.5)))
        if not (s_ > 0 and k == 1):
            C.put(panels[1 if (k * 3 + s_) % 5 == 0 else 0], 'way.panel', T(s_ * 6.0, yy, 0.08) @ R('Z', 90 * s_ + g.normal(0, 0.6)))
for x in (-4.4, 4.4):
    C.put(kb[0], 'way.kerb', T(x, -58.1, -0.12) @ S(1.4, 1, 1.2))
C.save()
