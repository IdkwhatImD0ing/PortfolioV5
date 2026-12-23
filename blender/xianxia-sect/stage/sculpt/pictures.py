"""Pictures for the sculptor, made on the rented box with Z-Image-Turbo (Apache 2.0).

    python pictures.py <piece|all> [seeds] [first seed]

One picture per seed and prompt into /root/ai/pics/<piece>/<variant>_<seed>.png.
"""
import json
import os
import sys

os.environ.setdefault('PYTORCH_ALLOC_CONF', 'expandable_segments:True')
import torch
from diffusers import ZImagePipeline

HERE = os.path.dirname(os.path.abspath(__file__))
PROMPTS = json.load(open(os.path.join(HERE, 'prompts.json'), encoding='utf-8'))
which = sys.argv[1].split(',')
seeds = int(sys.argv[2]) if len(sys.argv) > 2 else 4
first = int(sys.argv[3]) if len(sys.argv) > 3 else 0

pipe = ZImagePipeline.from_pretrained('Tongyi-MAI/Z-Image-Turbo', torch_dtype=torch.bfloat16)
pipe.to('cuda')
pipe.set_progress_bar_config(disable=True)
for name, piece in PROMPTS['pieces'].items():
    if which != ['all'] and name not in which:
        continue
    out = f'/root/ai/pics/{name}'
    os.makedirs(out, exist_ok=True)
    for v, text in piece['prompts'].items():
        for s in range(first, first + seeds):
            path = f'{out}/{v}_{s}.png'
            if os.path.exists(path):
                continue
            full = f"{piece.get('before', PROMPTS['before'])} {text} {PROMPTS[piece.get('look', 'stone')]} {PROMPTS['after']}"
            w, h = piece.get('size', [1280, 1280])
            img = pipe(prompt=full, width=w, height=h, num_inference_steps=9, guidance_scale=0.0,
                       generator=torch.Generator('cuda').manual_seed(s)).images[0]
            img.save(path)
            print(path, flush=True)
