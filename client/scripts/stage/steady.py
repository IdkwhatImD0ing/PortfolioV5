"""What trembles: reads the frames lab.mjs --steady wrote and says how much each pixel goes back and forth.

    python scripts/stage/steady.py <folder> [<folder> ...]

Where the folder holds settled pictures too (lab.mjs --truth), it says how far each frame in flight is from the settled one
(blur and ghosts) and how much that error jumps from frame to frame (shimmer).

A change that keeps its direction (a cloud drifting, the camera flying) hardly counts; one that turns round every frame
or two does. Prints the share of the picture that visibly trembles (over 4 of 255) and writes <folder>.jpg: the picture,
and where it trembles in white.
"""
import glob
import sys

import numpy as np
from PIL import Image

GREY = np.array([0.3, 0.59, 0.11], np.float32)
for folder in sys.argv[1:]:
    read = lambda pattern: np.stack([np.asarray(Image.open(p).convert("RGB")).astype(np.float32) @ GREY for p in sorted(glob.glob(folder + pattern))])
    a = read("/[0-9]*.png")
    if glob.glob(folder + "/t*.png"):
        error = a - read("/t*.png")
        jump = np.abs(np.diff(error, axis=0)).mean(0)
        print(f"{folder}: off by {np.abs(error).mean():.2f}, shimmer {jump.mean():.3f}, over 6 in {100 * (jump > 6).mean():.2f}% of the picture, worst 1 in 1000 {np.percentile(jump, 99.9):.1f}")
        h, w = jump.shape
        out = Image.new("RGB", (w, h * 2))
        out.paste(Image.open(sorted(glob.glob(folder + "/[0-9]*.png"))[-1]).convert("RGB"), (0, 0))
        out.paste(Image.fromarray(np.clip(jump * 10, 0, 255).astype(np.uint8)).convert("RGB"), (0, h))
        out.save(folder + ".jpg", quality=90)
        continue
    # Second difference: zero for steady change, large for back and forth.
    shake = np.abs(a[2:] - 2 * a[1:-1] + a[:-2]).mean(0) / 2
    print(f"{folder}: trembles {100 * (shake > 4).mean():.2f}% of the picture, mean {shake.mean():.3f}, worst 1 in 1000 {np.percentile(shake, 99.9):.1f}")
    h, w = shake.shape
    out = Image.new("RGB", (w, h * 2))
    out.paste(Image.open(sorted(glob.glob(folder + "/[0-9]*.png"))[-1]).convert("RGB"), (0, 0))
    out.paste(Image.fromarray(np.clip(shake * 16, 0, 255).astype(np.uint8)).convert("RGB"), (0, h))
    out.save(folder + ".jpg", quality=90)
