"""Where the Ice-Fire Island is torn off, for scripts/stage/rock-island.mjs (land.py has made the land before).

    python3 scripts/stage/island/rim.py

Seen from above, everything that stands higher than CUT belongs to the island. Writes node_modules/.island/rim.f32: three
maps of 1024 x 1024 cells of 45 cm, the height over CUT, the way to the rim (metres, minus = on the island) and how much a
place belongs to the ice (0 to 1). Heights and places as in land.py: columns are r, rows t. And out/island/rim.json: where
lava runs over the rim, and where the glacier's two streams leave it.
"""
import json

import numpy as np
from scipy import ndimage

CUT = 206.0
N, S = 2048, 0.225
W = "node_modules/.island"
STREAMS = [30, 53]  # as in land.py: degrees to the right of straight towards the visitor


def smooth(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


h = np.fromfile(f"{W}/land.f32", np.float32).reshape(N, N)
masks = np.fromfile(f"{W}/masks.u8", np.uint8).reshape(N, N, 3) / 255.0
half = lambda a: a.reshape(N // 2, 2, N // 2, 2).mean((1, 3))
h, ice, heat, s = half(h), half(masks[..., 1]), half(masks[..., 2]), S * 2
# The rim follows the lie of the land, without its smallest gullies.
high = ndimage.gaussian_filter(h, 4.0 / s) > CUT
part, _ = ndimage.label(high)
high = ndimage.binary_fill_holes(part == part[N // 4, N // 4])
away = ndimage.distance_transform_edt(~high) * s - ndimage.distance_transform_edt(high) * s
away = ndimage.gaussian_filter(away, 1.5 / s)
at = (np.arange(N // 2) - N / 4 + 0.5) * s
r, t = np.meshgrid(at, at)
# Below the glacier hangs ice: from where it begins on the right, all the way through.
side = smooth(-9, 9, r - 15 - 0.10 * t + 6 * np.sin(t * 0.11))
np.stack([h - CUT, away, side]).astype(np.float32).tofile(f"{W}/rim.f32")

rim = np.abs(away) < 0.6
spots = lambda who: [[round(float(v), 1) for v in (r[who][i], t[who][i], h[who][i], heat[who][i])] for i in np.argsort(-heat[who])[:400]]
lava = []
for p in spots(rim & (heat > 0.12)):
    if all(np.hypot(p[0] - q[0], p[1] - q[1]) > 8 for q in lava):
        lava.append(p)
falls = []
for a in STREAMS:
    turn = np.degrees(np.arctan2(r, t))
    who = rim & (np.abs(turn - a) < 1.5)
    i = np.argmin(h[who])
    falls.append([round(float(v), 1) for v in (r[who][i], t[who][i], h[who][i], ice[who][i])])
ring = [(p, round(float(np.hypot(r, t)[(np.abs(np.degrees(np.arctan2(r, t)) - p) < 1) & high].max()))) for p in range(-170, 180, 20)]
json.dump({"cut": CUT, "lava": lava, "falls": falls, "ring": ring}, open("out/island/rim.json", "w"))
print("rim, metres from the crater by compass:", ring, "ice on", round(float(side[high].mean()), 2))
print("lava over the rim (r, t, height, heat):", lava)
print("streams (r, t, height, ice):", falls)
