"""Reworks a picture before it becomes a shape, with Qwen-Image-Edit-2511 (Apache 2.0) on the rented box.

    python edit.py <look> <seed> <picture.png> [...]      -> <picture>_<look><seed>.png beside it

Looks: clay (matte, evenly lit, so gloss and patina are not read as form), and any other key in LOOKS.
"""
import os
import sys

os.environ.setdefault('PYTORCH_ALLOC_CONF', 'expandable_segments:True')
import torch
from diffusers import QwenImageEditPlusPipeline
from PIL import Image

LOOKS = {
    'clay': 'Turn this object into an unpainted matte light grey clay sculpt of exactly the same object. Same viewpoint, same '
            'silhouette, same proportions, every carved detail kept and made crisper and deeper: scales, folds, fangs, '
            'curls, grooves. Even light grey clay with no gloss, no colour, no patina, soft light from the upper left with '
            'clear shading in every groove, plain white background.',
}
look, seed, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
pipe = QwenImageEditPlusPipeline.from_pretrained('Qwen/Qwen-Image-Edit-2511', torch_dtype=torch.bfloat16)
pipe.load_lora_weights('lightx2v/Qwen-Image-Edit-2511-Lightning', weight_name='Qwen-Image-Edit-2511-Lightning-8steps-V1.0-bf16.safetensors')
on, off = torch.device('cuda'), torch.device('cpu')
pipe.transformer.enable_group_offload(onload_device=on, offload_device=off, offload_type='block_level', num_blocks_per_group=1, use_stream=True)
pipe.text_encoder.to('cuda')
pipe.vae.to('cuda')
pipe.set_progress_bar_config(disable=True)
for f in files:
    img = Image.open(f).convert('RGB')
    img.thumbnail((1152, 1152))    # the shape model only sees 518 pixels
    out = pipe(image=[img], prompt=LOOKS.get(look, look), num_inference_steps=8, true_cfg_scale=1.0, width=img.width // 16 * 16,
               height=img.height // 16 * 16, generator=torch.Generator('cuda').manual_seed(seed)).images[0]
    path = f'{f[:-4]}_{look}{seed}.png'
    out.save(path)
    print(path, flush=True)
