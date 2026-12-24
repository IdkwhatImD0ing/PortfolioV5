"""Leaf pictures for the page: takes the sheets that blender/xianxia-sect/stage/plants/atlas.py rendered, folds the
occlusion into the colour, lets the colour run out under the cut edge, and writes

  public/sect/stage/tex/leaf-<layer>.{color,normal}.avif   what the page loads, and .1k copies for its first picture
  public/sect/stage/textures.json                          our entries of set "leaf", everyone else's kept
  out/plants/sprays.json                                   the outline of every spray, for grow.mjs

    python scripts/stage/plants/textures.py [layer ...]
    python scripts/stage/plants/textures.py --far

--far draws the views that grow.mjs --far listed (whole boughs, for the levels furthest off) from the finished sheet into
the strip along its top that atlas.py keeps free.
"""
import os
import subprocess
import sys

# Heavy work: on the PC this hands itself to the rented box and brings the results back (scripts/stage/box.mjs).
if os.name == "nt" and os.environ.get("STAGE_LOCAL") != "1":
    # Naming out/plants sends that folder along.
    sys.exit(subprocess.call(["node", "scripts/stage/box.mjs", "python3", "scripts/stage/plants/textures.py", "--work", "out/plants", *sys.argv[1:]]))
sys.argv = [a for a in sys.argv if a not in ("--work", "out/plants")]

import io
import json

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.optimize import linprog

SRC = "../blender/xianxia-sect/stage/out/plants"
if not os.path.exists(SRC):
    SRC = "/root/stage/out/plants"  # where atlas.py leaves them on the box
OUT = "public/sect/stage"
WORK = "out/plants"
SIZE = 2048
# Our own order; a layer's number never changes once a pack uses it.
LAYERS = ["needles", "leaves", "blossom", "fern", "shrub", "grass", "ivy"]
# How each layer is graded: multiply in linear light, saturation, how much of the occlusion goes into the colour, bytes.
GRADE = {
    "needles": ((1.42, 1.45, 1.25), 0.92, 0.85, 480_000),
    "leaves": ((0.95, 0.88, 0.90), 0.72, 0.6, 330_000),
    "blossom": ((1.42, 1.34, 1.40), 0.95, 0.35, 330_000),
    "fern": ((0.86, 0.86, 0.84), 0.75, 0.55, 200_000),
    "shrub": ((0.75, 0.74, 0.78), 0.74, 0.65, 330_000),
    "grass": ((0.80, 0.74, 0.72), 0.72, 0.6, 260_000),
    "ivy": ((0.85, 0.85, 0.9), 0.8, 0.65, 330_000),
}
# Layers whose contrast from blade to blade is taken down: how much of it stays, and a little less red.
CALM = {"grass": (0.45, 0.94), "fern": (0.7, 1.0), "needles": (0.8, 0.96)}
UPRIGHT = {"tuft", "head", "dry", "lawn", "plume"}


def linear(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def read16(path):
    """Pillow gives 16-bit RGBA back as 8 bits, which is all we keep in the end."""
    return np.asarray(Image.open(path).convert("RGBA"), np.float32) / 255


def outline(mask, stations):
    """The tightest band with straight sides between `stations` cuts that still holds every column of the mask."""
    w = mask.shape[1]
    cols = np.flatnonzero(mask.any(0))
    if len(cols) < 2:
        return [[0, 0, 1], [1, 0, 1]]
    a, b = cols[0], cols[-1] + 1
    lo = np.array([np.argmax(mask[:, c]) for c in cols], float)
    hi = np.array([mask.shape[0] - np.argmax(mask[::-1, c]) for c in cols], float)
    x = np.linspace(a, b, stations)
    k = np.clip(((cols + 0.5 - a) / (b - a) * (stations - 1)).astype(int), 0, stations - 2)
    f = (cols + 0.5 - x[k]) / (x[k + 1] - x[k])
    A = np.zeros((len(cols), stations))
    A[np.arange(len(cols)), k] = 1 - f
    A[np.arange(len(cols)), k + 1] = f
    cost = np.full(stations, 1.0)
    cost[[0, -1]] = 0.5
    top = linprog(cost, A_ub=-A, b_ub=-hi, bounds=(0, mask.shape[0]), method="highs").x
    low = mask.shape[0] - linprog(cost, A_ub=-A, b_ub=-(mask.shape[0] - lo), bounds=(0, mask.shape[0]), method="highs").x
    return [[float(p), float(q), float(r)] for p, q, r in zip(x, low, np.maximum(top, low + 1))]


def shapes(alpha, index):
    """Outlines in metres: [along, low, high] per cut, with 4, 3 and 2 cuts, along x or, for what stands up, along y."""
    out = {}
    up = alpha[::-1]
    for p in index["pieces"]:
        x, y, w, h = p["rect"]
        m = np.array(p["matrix"])
        turned = abs(m[0, 0]) < 1e-6
        x0, y0 = int(max(0, x - 3)), int(max(0, y - 3))
        crop = up[y0 : int(y + h + 4), x0 : int(x + w + 4)] > 0.14
        # Into the spray's own axes: rows are its y, columns its x.
        k = abs(m[1, 0]) if turned else m[0, 0]
        if turned:  # picture x = -k*py + c, picture y = k*px + d
            crop = crop.T[::-1]
            ox = (y0 - m[1, 2]) / k
            oy = (m[0, 2] - (x0 + crop.shape[0])) / k
        else:
            ox, oy = (x0 - m[0, 2]) / k, (y0 - m[1, 2]) / k
        upright = p["kind"] in UPRIGHT
        cover = float(crop.sum()) / k / k
        view = crop.T if upright else crop
        s0, s1 = (oy, ox) if upright else (ox, oy)
        entry = {"kind": p["kind"], "axis": "y" if upright else "x", "matrix": p["matrix"], "area": round(cover, 5), "cuts": {}}
        for n in (4, 3, 2):
            entry["cuts"][n] = [[round(a / k + s0, 5), round(b / k + s1, 5), round(c / k + s1, 5)] for a, b, c in outline(view, n)]
        out[p["name"]] = entry
    return out


def bleed(rgb, alpha):
    idx = ndimage.distance_transform_edt(alpha < 0.6, return_distances=False, return_indices=True)
    return rgb[tuple(idx)]


def encode(im, path, target, **kw):
    best = None
    lo, hi = 22, 92
    while lo <= hi:
        q = (lo + hi) // 2
        b = io.BytesIO()
        im.save(b, "AVIF", quality=q, speed=7, max_threads=8, **kw)
        if b.tell() <= target or q <= 22:
            best, lo = (q, b.getvalue()), q + 1
        else:
            hi = q - 1
    open(path, "wb").write(best[1])
    print(f"  {os.path.basename(path)}: quality {best[0]}, {len(best[1]) / 1000:.0f} kB")
    return len(best[1])


def layer(name):
    index = json.load(open(f"{SRC}/{name}.json"))
    c, n, o = (read16(f"{SRC}/{name}_{k}.png") for k in ("color", "normal", "ao"))
    gain, sat, use, room = GRADE[name]
    a = np.clip(c[..., 3] * 1.12, 0, 1)
    rgb = linear(c[..., :3])
    grey = (rgb * (0.2126, 0.7152, 0.0722)).sum(-1, keepdims=True)
    rgb = np.maximum(grey + (rgb - grey) * sat, 0) * gain
    rgb *= (1 - use) + use * o[..., :3] ** 0.8
    # x to the right and y down the picture, the way the shader's texture axes run.
    nxy = np.dstack([n[..., 0], 1 - n[..., 1]])
    far = f"{WORK}/far-{name}.npz"
    if index["reserve"] and os.path.exists(far):
        f = np.load(far)
        h = f["alpha"].shape[0]
        rgb[:h], a[:h], nxy[:h] = f["rgb"], f["alpha"], 0.5
    m = a > 0.6
    if name in CALM:
        # Thin blades of very different brightness flicker as the camera moves: pull each towards its neighbours.
        keep, warm = CALM[name]
        w = ndimage.gaussian_filter(m.astype(np.float32), 14) + 1e-4
        near = np.dstack([ndimage.gaussian_filter(rgb[..., k] * m, 14) / w for k in range(3)])
        ratio = (rgb * (0.2126, 0.7152, 0.0722)).sum(-1, keepdims=True) / np.maximum((near * (0.2126, 0.7152, 0.0722)).sum(-1, keepdims=True), 1e-4)
        rgb = np.where(m[..., None], (near + (rgb - near) * keep) / np.maximum(ratio, 1) ** 0.35, rgb)
        rgb[..., 0] *= warm
    mean = rgb[m].mean(0)
    print(name, "mean albedo", np.round(mean, 3), "covered", round(float(m.mean()), 2))
    rgb = bleed(rgb, a)
    nxy = bleed(nxy, a)
    img = Image.fromarray((np.dstack([srgb(rgb), a]) * 255 + 0.5).astype(np.uint8), "RGBA")
    img.save(f"{WORK}/sheet-{name}.png")
    os.makedirs(f"{OUT}/tex", exist_ok=True)
    size = encode(img, f"{OUT}/tex/leaf-{name}.color.avif", room, subsampling="4:2:0")
    half = Image.fromarray((np.dstack([nxy, np.ones(nxy.shape[:2])]) * 255 + 0.5).astype(np.uint8), "RGB").resize((SIZE // 2, SIZE // 2), Image.LANCZOS)
    size += encode(half, f"{OUT}/tex/leaf-{name}.normal.avif", 85_000, subsampling="4:4:4")
    # Smaller copies for the first load. The colour is weighed by its cover, so no cut edge turns pale.
    q = np.dstack([rgb * a[..., None], a]).reshape(SIZE // 2, 2, SIZE // 2, 2, 4).mean((1, 3))
    thin = q[..., 3:] < 1e-3
    q[..., :3] = np.where(thin, rgb[::2, ::2], q[..., :3] / np.maximum(q[..., 3:], 1e-3))
    soft = Image.fromarray((np.dstack([srgb(q[..., :3]), q[..., 3]]) * 255 + 0.5).astype(np.uint8), "RGBA")
    small = encode(soft, f"{OUT}/tex/leaf-{name}.color.1k.avif", int(room * 0.32), subsampling="4:2:0")
    small += encode(half.resize((SIZE // 4, SIZE // 4), Image.LANCZOS), f"{OUT}/tex/leaf-{name}.normal.1k.avif", 28_000, subsampling="4:4:4")
    return (size, small), shapes(a, index)


def draw_far(name):
    """Boughs seen whole: each view's triangles painted back to front at four times the size, then averaged."""
    views = json.load(open(f"{WORK}/far-{name}.json"))
    sheet = np.asarray(Image.open(f"{WORK}/sheet-{name}.png"), np.float32) / 255
    paint, cut = linear(sheet[..., :3]), sheet[..., 3]
    K = 4
    rows = 256
    rgb, alpha = np.zeros((rows, SIZE, 3), np.float32), np.zeros((rows, SIZE), np.float32)
    for v in views:
        w, h = v["size"][0] * K, v["size"][1] * K
        c = np.array(v["corners"], np.float32).reshape(-1, 3, 9)
        x0, y0, x1, y1 = v["box"]
        px = (c[..., 0] - x0) / (x1 - x0) * w
        py = (y1 - c[..., 1]) / (y1 - y0) * h
        col, hit = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
        for i in np.argsort(c[..., 2].mean(1)):
            X, Y = px[i], py[i]
            a0, a1 = int(max(0, X.min())), int(min(w, X.max() + 1))
            b0, b1 = int(max(0, Y.min())), int(min(h, Y.max() + 1))
            area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])
            if a1 <= a0 or b1 <= b0 or abs(area) < 1e-3:
                continue
            gx, gy = np.meshgrid(np.arange(a0, a1) + 0.5, np.arange(b0, b1) + 0.5)
            u = ((gx - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (gy - Y[0])) / area
            t = ((X[1] - X[0]) * (gy - Y[0]) - (gx - X[0]) * (Y[1] - Y[0])) / area
            inside = (u >= 0) & (t >= 0) & (u + t <= 1)
            q = c[i, 0, 3:] + u[..., None] * (c[i, 1, 3:] - c[i, 0, 3:]) + t[..., None] * (c[i, 2, 3:] - c[i, 0, 3:])
            tx = np.clip((q[..., 0] * SIZE).astype(int), 0, SIZE - 1)
            ty = np.clip((q[..., 1] * SIZE).astype(int), 0, SIZE - 1)
            inside &= cut[ty, tx] > 0.45
            # What is closed in is darker; at this distance that has to be in the picture.
            shade = paint[ty, tx] * q[..., 2:5] * (0.35 + 0.65 * q[..., 5:6])
            col[b0:b1, a0:a1][inside] = shade[inside]
            hit[b0:b1, a0:a1] |= inside
        n = hit.reshape(h // K, K, w // K, K).sum((1, 3))
        s = col.reshape(h // K, K, w // K, K, 3).sum((1, 3)) / np.maximum(n, 1)[..., None]
        ax, ay = v["at"]
        rgb[ay : ay + h // K, ax : ax + w // K] = s
        # Far off the page lets a half-covered pixel through half the time. A crown is deeper than its picture, so what
        # is mostly covered counts as shut and only the rim stays ragged.
        alpha[ay : ay + h // K, ax : ax + w // K] = np.clip(n / (K * K) * 1.75 - 0.08, 0, 1)
    if name == "needles":
        # The last two squares hold bark for the trunks of the forest (BARK_PATCH in far.mjs).
        b = np.asarray(Image.open(f"{OUT}/tex/bark_pine.color.avif").convert("RGB").crop((0, 0, 2048, 1024)).resize((256, 128), Image.LANCZOS), np.float32) / 255
        rgb[128:256, 1792:2048], alpha[128:256, 1792:2048] = linear(b), 1
    np.savez_compressed(f"{WORK}/far-{name}.npz", rgb=rgb, alpha=alpha)
    print(f"{len(views)} far views of {name}, covered {alpha[alpha > 0].mean():.2f}")


def main():
    if "--far" in sys.argv:
        sys.argv = [sys.argv[0]] + [n for n in LAYERS if os.path.exists(f"{WORK}/far-{n}.json")]
        for n in sys.argv[1:]:
            draw_far(n)
    want = sys.argv[1:] or [x for x in LAYERS if os.path.exists(f"{SRC}/{x}.json")]
    path = f"{WORK}/sprays.json"
    sprays = json.load(open(path)) if os.path.exists(path) else {}
    sizes = {}
    for name in want:
        sizes[name], sprays[name] = layer(name)
    json.dump(sprays, open(path, "w"))
    # Other parts make simple cards that ask for the whole picture (0 to 1, v up); raw.mjs gives each one plant of the
    # sheet through these: U = a u + b v + c, V = d u + e v + f.
    cells = {}
    for name, kinds in (("grass", ("tuft", "head", "dry")), ("fern", ("frond",))):
        if name not in sprays:
            continue
        index = {p["name"]: p for p in json.load(open(f"{SRC}/{name}.json"))["pieces"]}
        for key, s in sprays[name].items():
            if s["kind"] not in kinds:
                continue
            m, (x0, y0, x1, y1) = np.array(index[key]["matrix"]), index[key]["box"]
            # A frond lies along x in its picture and stands up on a card.
            q = np.array([[0, x1 - x0, x0], [y1 - y0, 0, y0]] if s["axis"] == "x" else [[x1 - x0, 0, x0], [0, y1 - y0, y0]])
            r = (m[:, :2] @ q + np.array([[0, 0, m[0, 2]], [0, 0, m[1, 2]]])) / SIZE
            cells.setdefault(name, []).append([round(float(v), 5) for v in (*r[0], -r[1, 0], -r[1, 1], 1 - r[1, 2])])
    json.dump(cells, open("scripts/stage/plants/cells.json", "w"))
    path = f"{OUT}/textures.json"
    data = json.load(open(path)) if os.path.exists(path) else {"sizes": {"tile": 64, "scan": 64}, "textures": []}
    data["sizes"]["leaf"] = SIZE
    for name in want:
        entry = {"name": name, "set": "leaf", "layer": LAYERS.index(name), "color": f"tex/leaf-{name}.color.avif", "normal": f"tex/leaf-{name}.normal.avif", "bytes": sizes[name][0],
                 "color1k": f"tex/leaf-{name}.color.1k.avif", "normal1k": f"tex/leaf-{name}.normal.1k.avif", "bytes1k": sizes[name][1]}
        data["textures"] = [t for t in data["textures"] if not (t["set"] == "leaf" and t["name"] == name)] + [entry]
    json.dump(data, open(path, "w"), indent=1)


if __name__ == "__main__":
    main()
