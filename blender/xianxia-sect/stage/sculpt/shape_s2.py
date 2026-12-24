"""Picture to shape with Direct3D-S2 v1.1 (MIT) on the rented box.

    python shape_s2.py <seeds> <picture.png> [...]          -> /root/ai/shapes/<piece>/<picture>_s<seed>.ply
    python shape_s2.py quick:<seeds> <picture.png> [...]    the first half only, to choose from: <picture>_s<seed>_q.ply

Background removal is BiRefNet (MIT); the picture encoder is DINOv2 (Apache 2.0). Needs 23 GB on the card.
"""
import os
import sys
import time

sys.path.insert(0, '/root/ai/Direct3D-S2')
import numpy as np
import torch
import trimesh
from direct3d_s2.pipeline import Direct3DS2Pipeline

res = 1024
if sys.argv[1].startswith("quick:"):  # the 512 stage alone: a minute per shape, to choose from
    res, sys.argv[1] = 512, sys.argv[1][6:]
seeds = [int(s) for s in sys.argv[1].split(',')]
files = sys.argv[2:]
pipe = Direct3DS2Pipeline.from_pretrained('wushuang98/Direct3D-S2', subfolder='direct3d-s2-v-1-1')
torch.backends.cudnn.benchmark = True  # the default 3D convolution asks for 14 GB of scratch; a timed one does not
pipe.device = torch.device('cuda:0')
whole = pipe.inference


def one_stage(image, vae, dit, conditioner, *a, mode='dense', **k):
    # Only the networks of the running stage sit on the card: the fine one needs nearly all of it.
    first = [vae, dit, conditioner]
    last = {'dense': None, 'sparse512': pipe.refiner, 'sparse1024': pipe.refiner_1024}[mode]
    for m in first:
        m.to('cuda')
    if last is not None:
        run = type(last).run

        def alone(*b, **c):
            for m in first:
                m.to('cpu')
            torch.cuda.empty_cache()
            last.to('cuda')
            return run(last, *b, **c)
        last.run = alone
    got = whole(image, vae, dit, conditioner, *a, mode=mode, **k)
    for m in first + ([last] if last is not None else []):
        m.to('cpu')
    torch.cuda.empty_cache()
    return got


pipe.inference = one_stage
for f in files:
    piece, name = f.split('/')[-2], os.path.basename(f)[:-4]
    out = f'/root/ai/shapes/{piece}'
    os.makedirs(out, exist_ok=True)
    for s in seeds:
        path = f'{out}/{name}_s{s}' + ('' if res == 1024 else '_q') + '.ply'
        if os.path.exists(path):
            continue
        t = time.time()
        try:
            mesh = pipe(f, sdf_resolution=res, remove_interior=True, remesh=False,
                        generator=torch.Generator('cuda').manual_seed(s))['mesh']
        except torch.OutOfMemoryError as e:
            import traceback
            traceback.print_exc()
            print('OOM', path, str(e)[:100], flush=True)
            torch.cuda.empty_cache()
            continue
        trimesh.Trimesh(np.asarray(mesh.vertices), np.asarray(mesh.faces), process=False).export(path)
        print(path, len(mesh.faces), f'{time.time() - t:.0f}s', f'{torch.cuda.max_memory_allocated() / 1e9:.1f} GB', flush=True)
        torch.cuda.empty_cache()
