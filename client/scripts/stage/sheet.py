"""Tiles pictures into one sheet: python scripts/stage/sheet.py out.jpg [--cols 2] [--width 960] a.png b.png ..."""
import sys

from PIL import Image

args = sys.argv[1:]


def take(flag, default):
    if flag in args:
        i = args.index(flag)
        v = int(args[i + 1])
        del args[i:i + 2]
        return v
    return default


cols, width = take('--cols', 2), take('--width', 960)
out, names = args[0], args[1:]
pics = [Image.open(n).convert('RGB') for n in names]
pics = [p.resize((width, round(p.height * width / p.width)), Image.LANCZOS) for p in pics]
h = max(p.height for p in pics)
sheet = Image.new('RGB', (cols * width, ((len(pics) + cols - 1) // cols) * h))
for i, p in enumerate(pics):
    sheet.paste(p, ((i % cols) * width, (i // cols) * h))
sheet.save(out, quality=90)
