"""Pictures of whole crowns for the green country, in the free corners of the ivy sheet.

    python scripts/stage/green/crowns.py          (on the PC, some seconds)

A crown from a hundred metres is no twig: it is some thirty clumps of leaves with light heads and dark gaps between them, and
a rim of single leaves. So each picture is a dome (or a cloud of needles) unrolled round its top, made leaf by leaf: the
gaps' shade is in the colour, the round heads are in the relief. trees.mjs wraps them round the bodies of its trees. Writes
leaf-ivy.{color,normal}.avif and their .1k copies anew from out/plants/sheet-ivy.png (plants/textures.py leaves it there),
and out/green/crowns.json with where each picture lies.
"""
import io
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage

SIZE = 2048
TEX = "public/sect/stage/tex"
# name: middle and half width in the sheet (what is free there), clumps, size of a leaf, colour in linear light, kind.
PICTURES = {
    "broad-a": dict(at=(1586, 720), r=214, seed=1, clumps=19, lump=0.31, leaf=4.6, tone=(0.088, 0.122, 0.042)),
    "broad-b": dict(at=(880, 179), r=167, seed=2, clumps=13, lump=0.37, leaf=4.0, tone=(0.092, 0.120, 0.044)),
    "broad-c": dict(at=(966, 1375), r=160, seed=3, clumps=27, lump=0.26, leaf=3.6, tone=(0.082, 0.120, 0.044)),
    "pine-a": dict(at=(242, 655), r=134, seed=4, clumps=30, lump=0.24, leaf=9.5, tone=(0.074, 0.110, 0.048), needles=True),
    # Clumps seen from the side, with a ragged rim: they stand out of the bodies.
    "tuft-a": dict(at=(490, 151), r=140, seed=5, clumps=8, lump=0.42, leaf=5.2, tone=(0.082, 0.114, 0.040), tuft=True),
    "tuft-b": dict(at=(139, 139), r=128, seed=6, clumps=6, lump=0.48, leaf=4.8, tone=(0.082, 0.114, 0.040), tuft=True),
    "tuft-pine": dict(at=(1889, 1125), r=134, seed=7, clumps=12, lump=0.33, leaf=9.5, tone=(0.070, 0.106, 0.046), needles=True, tuft=True),
}
K = 4


def linear(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def draw(o):
    """Colour (linear), relief (x right, y down) and cover of one picture, 2 r on a side."""
    rng = np.random.default_rng(700 + o["seed"])
    n = 2 * o["r"]
    N = n * K
    mid = N / 2
    R = N / 2
    # Where the clumps sit: thrown until none fits, larger ones first.
    lumps = []
    for i in range(40000):
        if len(lumps) >= o["clumps"]:
            break
        a, q = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform())
        size = o["lump"] * rng.uniform(0.72, 1.3)
        q *= (0.94 - size * 0.8) if o.get("tuft") else 1.0
        if o.get("tuft"):
            q *= 0.82 + 0.18 * np.sin(3 * a + o["seed"]) + 0.10 * np.sin(5 * a + 2 * o["seed"])
        p = np.array([np.cos(a) * q, np.sin(a) * q])
        if all(np.hypot(*(p - l[0])) > 0.66 * (size + l[1]) for l in lumps):
            lumps.append((p, size, rng.uniform(0, 0.42)))
    leaves = []
    for p, size, lift in lumps:
        many = int((230 if not o.get("needles") else 120) * (size / 0.25) ** 2 * (5.0 / o["leaf"]) ** 2 * (o["r"] / 200) ** 2 * (4.2 if o.get("needles") else 1.7)) + 30
        shade = rng.uniform(0.84, 1.18) * (0.8 + 0.5 * lift) * np.array([1 + rng.normal(0, 0.06), 1, 1 - rng.normal(0, 0.05)])
        # The leaves hang in bunches, some fifteen pixels wide: at a hundred metres those are the grain one sees.
        wide = 0.075 / size
        bunches = max(4, int(1.25 / wide**2))
        each = max(5, many // bunches)
        for _ in range(bunches):
            bq, ba = np.sqrt(rng.uniform()) * 1.05, rng.uniform(0, 2 * np.pi)
            bx, by = np.cos(ba) * bq, np.sin(ba) * bq
            bup = np.sqrt(max(0.0, 1 - min(bq, 1) ** 2))
            own = rng.uniform(0.62, 1.42)
            rise = rng.uniform(0, 0.10)
            for _ in range(each):
                q, a = np.sqrt(rng.uniform()) * 1.15, rng.uniform(0, 2 * np.pi)
                dx, dy = np.cos(a) * q, np.sin(a) * q
                x, y = bx + dx * wide, by + dy * wide
                up = np.sqrt(max(0.0, 1 - min(np.hypot(x, y), 1) ** 2))
                # A clump's head is light; down its flanks, where the next one stands close, it gets dark. So does a bunch.
                dark = np.clip((up - 0.10) / 0.80, 0, 1) ** 1.3
                # Towards the open air a flank stays light.
                out = np.clip(np.dot(p, (x, y)) / max(np.hypot(*p), 0.2) - 0.1, 0, 1) if o.get("tuft") else 0.0
                lit = (0.20 + 1.10 * max(dark, 0.62 * out)) * own * (1.18 - 0.55 * q**2)
                leaves.append((lift + size * bup * 1.7 + rise + 0.05 * (1 - q) + rng.normal(0, 0.012), p[0] + x * size, p[1] + y * size, 0.7 * x + 0.55 * dx, 0.7 * y + 0.55 * dy, up, a, shade * lit))
    leaves.sort(key=lambda l: l[0])
    col = np.zeros((N, N, 3), np.float32)
    rel = np.zeros((N, N, 2), np.float32)
    z = np.full((N, N), -0.6, np.float32)
    hit = np.zeros((N, N), bool)
    tone = np.array(o["tone"])
    s0 = o["leaf"] * K
    for h, px, py, x, y, up, a, shade in leaves:
        cx, cy = mid + px * R, mid + py * R
        size = s0 * rng.uniform(0.7, 1.35)
        t = a + rng.normal(0, 0.9)
        # A leaf: pointed at both ends; needles: a brush of thin lines that opens outwards.
        rays = [(t + d, size * rng.uniform(0.8, 1.2), size * 0.085) for d in np.linspace(-0.75, 0.75, 6)] if o.get("needles") else [(t, size, size * rng.uniform(0.34, 0.5))]
        for ta, long, wide in rays:
            b = int(long + 2)
            x0, y0 = int(cx) - b, int(cy) - b
            if x0 < 0 or y0 < 0 or x0 + 2 * b >= N or y0 + 2 * b >= N:
                continue
            gy, gx = np.mgrid[0 : 2 * b, 0 : 2 * b]
            dx, dy = gx + x0 - cx, gy + y0 - cy
            u, v = (dx * np.cos(ta) + dy * np.sin(ta)) / long, (-dx * np.sin(ta) + dy * np.cos(ta)) / wide
            m = (np.abs(v) < 1 - u * u) & (np.abs(u) < 1) if not o.get("needles") else (np.abs(v) < 1) & (u > 0) & (u < 1)
            if not m.any():
                continue
            w = rng.uniform(0.72, 1.35)
            sl = (slice(y0, y0 + 2 * b), slice(x0, x0 + 2 * b))
            col[sl][m] = tone * shade * w * np.array([1 + 0.16 * (w - 1), 1, 1 - 0.3 * (w - 1)])
            tilt = 0.55 * np.array([x, y]) + rng.normal(0, 0.16, 2)
            rel[sl][m] = tilt
            z[sl][m] = h
            hit[sl] |= m
    # How deep a leaf lies under what stands round it: that is where no light gets to.
    shut = np.zeros((N, N), np.float32)
    for sigma, w in ((0.035 * R, 0.5), (0.09 * R, 0.5)):
        shut += w * np.clip(ndimage.gaussian_filter(z, sigma) - z, 0, 1) * (3.4 if sigma < 0.05 * R else 2.6)
    open_ = np.clip(1.08 - shut * 1.9, 0.10, 1.12)
    # The heads catch the light.
    open_ *= 0.80 + 0.45 * np.clip(z / max(float(np.percentile(z[hit], 97)), 1e-3), 0, 1)
    col *= open_[..., None]
    n2 = hit.reshape(n, K, n, K).sum((1, 3))
    c = (col * hit[..., None]).reshape(n, K, n, K, 3).sum((1, 3)) / np.maximum(n2, 1)[..., None]
    r = (rel * hit[..., None]).reshape(n, K, n, K, 2).sum((1, 3)) / np.maximum(n2, 1)[..., None]
    alpha = np.clip(n2 / (K * K) * 1.5 - 0.05, 0, 1)
    if not o.get("tuft"):
        # Between the clumps of a crown there is more crown and no sky.
        yy, xx = np.mgrid[0:n, 0:n]
        q = np.hypot(xx + 0.5 - n / 2, yy + 0.5 - n / 2) / (n / 2)
        inner = q < 0.93
        gap = inner & (alpha < 0.98)
        k = alpha[..., None]
        c = np.where(gap[..., None], c * k + tone * 0.13 * (1 - k), c)
        r = np.where(gap[..., None], r * k, r)
        alpha = np.where(inner, 1, alpha * (q < 1))
    return c, r, alpha


def bleed(v, alpha):
    idx = ndimage.distance_transform_edt(alpha < 0.6, return_distances=False, return_indices=True)
    return v[tuple(idx)]


def encode(im, path, room, **kw):
    best, lo, hi = None, 22, 92
    while lo <= hi:
        q = (lo + hi) // 2
        b = io.BytesIO()
        im.save(b, "AVIF", quality=q, speed=6, max_threads=4, **kw)
        if b.tell() <= room or q <= 22:
            best, lo = (q, b.getvalue()), q + 1
        else:
            hi = q - 1
    with open(path, "wb") as f:
        f.write(best[1])
    print(f"  {os.path.basename(path)}: quality {best[0]}, {len(best[1]) / 1000:.0f} kB")
    return len(best[1])


def main():
    sheet = np.asarray(Image.open("out/plants/sheet-ivy.png").convert("RGBA"), np.float32) / 255
    rgb, alpha = linear(sheet[..., :3]).copy(), sheet[..., 3].copy()
    # The relief has only been kept as it was loaded; a copy of that stays, or it would lose a little every time.
    kept = "out/green/leaf-ivy.normal.png"
    if not os.path.exists(kept):
        Image.open(f"{TEX}/leaf-ivy.normal.avif").convert("RGB").save(kept)
    rel = np.asarray(Image.open(kept).resize((SIZE, SIZE), Image.BICUBIC), np.float32)[..., :2] / 255
    free = np.asarray(Image.open("out/plants/sheet-ivy.png").convert("RGBA"))[..., 3] < 9
    places = {}
    for name, o in PICTURES.items():
        c, r, a = draw(o)
        (x, y), h = o["at"], o["r"]
        sl = (slice(y - h, y + h), slice(x - h, x + h))
        if not free[sl].all():
            raise SystemExit(f"{name} would cover something")
        rgb[sl], rel[sl], alpha[sl] = c, 0.5 + 0.28 * np.clip(r, -1, 1), a
        m = a > 0.6
        print(name, "mean", np.round(c[m].mean(0), 3), f"covered {m.mean():.2f}")
        places[name] = {"at": [x, y], "r": h, "kind": "tuft" if o.get("tuft") else "dome"}
    rgb, rel = bleed(rgb, alpha), bleed(rel, alpha)
    os.makedirs("out/green", exist_ok=True)
    Image.fromarray((np.dstack([srgb(rgb), alpha]) * 255 + 0.5).astype(np.uint8), "RGBA").save("out/green/sheet-ivy.png")
    with open("scripts/stage/green/crowns.json", "w") as f:
        json.dump(places, f)
    size = encode(Image.open("out/green/sheet-ivy.png"), f"{TEX}/leaf-ivy.color.avif", 420_000, subsampling="4:2:0")
    half = Image.fromarray((np.dstack([rel, np.ones(rel.shape[:2])]) * 255 + 0.5).astype(np.uint8), "RGB").resize((SIZE // 2, SIZE // 2), Image.LANCZOS)
    size += encode(half, f"{TEX}/leaf-ivy.normal.avif", 105_000, subsampling="4:4:4")
    q = np.dstack([rgb * alpha[..., None], alpha]).reshape(SIZE // 2, 2, SIZE // 2, 2, 4).mean((1, 3))
    thin = q[..., 3:] < 1e-3
    q[..., :3] = np.where(thin, rgb[::2, ::2], q[..., :3] / np.maximum(q[..., 3:], 1e-3))
    soft = Image.fromarray((np.dstack([srgb(q[..., :3]), q[..., 3]]) * 255 + 0.5).astype(np.uint8), "RGBA")
    small = encode(soft, f"{TEX}/leaf-ivy.color.1k.avif", 134_000, subsampling="4:2:0")
    small += encode(half.resize((SIZE // 4, SIZE // 4), Image.LANCZOS), f"{TEX}/leaf-ivy.normal.1k.avif", 34_000, subsampling="4:4:4")
    path = "public/sect/stage/textures.json"
    data = json.load(open(path))
    for t in data["textures"]:
        if t["set"] == "leaf" and t["name"] == "ivy":
            t["bytes"], t["bytes1k"] = size, small
    json.dump(data, open(path, "w"), indent=1)


if __name__ == "__main__":
    main()
