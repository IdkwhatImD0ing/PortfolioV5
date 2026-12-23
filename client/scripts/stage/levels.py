"""Where the darks and lights of pictures sit (0 to 255): python scripts/stage/levels.py a.png b.png ..."""
import sys

import numpy as np
from PIL import Image

print(f"{'':34s} {'5%':>5s} {'25%':>5s} {'50%':>5s} {'75%':>5s} {'95%':>5s}  under 10  over 230  colour of the middle")
for n in sys.argv[1:]:
    a = np.asarray(Image.open(n).convert('RGB')).astype(float)
    y = a @ [0.2126, 0.7152, 0.0722]
    q = np.percentile(y, [5, 25, 50, 75, 95])
    mid = a[(y > q[1]) & (y < q[3])].mean(0)
    print(f"{n.replace(chr(92), '/').split('/')[-1][-34:]:34s} " + ' '.join(f'{v:5.0f}' for v in q) + f"  {100 * (y < 10).mean():6.1f}%  {100 * (y > 230).mean():6.1f}%  {mid.round().astype(int).tolist()}")
