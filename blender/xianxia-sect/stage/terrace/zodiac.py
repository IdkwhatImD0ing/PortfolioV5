"""Run on the PC with plain Python, once: the twelve animals of the mirror's rim as small height pictures, from the
outlines of Noto Emoji (OFL). Writes in/terrace/zodiac.npz.

    python terrace/zodiac.py
"""
import os

import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.join(os.path.dirname(HERE), 'in', 'terrace')
CODES = [0x1F400, 0x1F402, 0x1F405, 0x1F407, 0x1F409, 0x1F40D, 0x1F40E, 0x1F410, 0x1F412, 0x1F413, 0x1F415, 0x1F416]
N, BIG = 19, 418
# How wide the breaks in some drawings are (rat, snake, goat, monkey, rooster, dog).
GAPS = {0x00: 14, 0x0D: 12, 0x10: 10, 0x12: 9, 0x13: 12, 0x15: 12}

font = instantiateVariableFont(TTFont(os.path.join(IN, 'NotoEmoji-VariableFont_wght.woff2')), {'wght': 500})
cmap, glyphs = font.getBestCmap(), font.getGlyphSet()


def outlines(code):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[cmap[code]].draw(pen)
    out, cur, p0 = [], [], None
    for op, a in pen.value:
        if op == 'moveTo':
            cur = [a[0]]
        elif op == 'lineTo':
            cur.append(a[0])
        elif op == 'qCurveTo':
            pts = list(a)
            s = cur[-1]
            for i in range(len(pts) - 1):
                c = pts[i]
                e = pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                for t in np.linspace(0, 1, 7)[1:]:
                    cur.append(((1 - t) ** 2 * s[0] + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * s[1] + 2 * t * (1 - t) * c[1] + t * t * e[1]))
                s = e
        elif op in ('closePath', 'endPath'):
            out.append(np.array(cur))
    return out


def grow(m, n):
    for _ in range(n):
        e = m.copy()
        e[1:] |= m[:-1]; e[:-1] |= m[1:]; e[:, 1:] |= m[:, :-1]; e[:, :-1] |= m[:, 1:]
        m = e
    return m


def shut(m, n):
    """Fills what the drawing only outlines, across gaps of up to 2n points."""
    im = Image.fromarray((grow(np.pad(m, 30), n) * 255).astype('u1')).copy()
    ImageDraw.floodfill(im, (0, 0), 128)
    return ~grow(np.array(im) == 128, n)[30:-30, 30:-30] | m


def shrink(a):
    k = BIG // N
    return a[:N * k, :N * k].reshape(N, k, N, k).mean((1, 3))


sheets, show = [], []
for code in CODES:
    cs = outlines(code)
    lo, hi = np.min([c.min(0) for c in cs], 0), np.max([c.max(0) for c in cs], 0)
    s = (BIG - 40) / max(hi - lo)
    fit = [((c - (lo + hi) / 2) * s * [1, -1] + BIG / 2) for c in cs]
    solid, line = np.zeros((BIG, BIG), bool), np.zeros((BIG, BIG), bool)
    for c in fit:
        im = Image.new('1', (BIG, BIG))
        ImageDraw.Draw(im).polygon([tuple(p) for p in c], fill=1)
        m = np.array(im)
        solid |= m
        line ^= m
    solid = shut(solid, GAPS.get(code & 0xff, 2))
    # Height: swells away from the outline, with the drawing's strokes standing up a little.
    h, d = solid.astype(float), solid.copy()
    dist = np.zeros((BIG, BIG))
    for k in range(60):
        dist += d
        e = d.copy()
        e[1:] &= d[:-1]; e[:-1] &= d[1:]; e[:, 1:] &= d[:, :-1]; e[:, :-1] &= d[:, 1:]
        d = e
    h = np.sqrt(np.clip(dist / 60, 0, 1)) * 0.85 + 0.15 * line
    sheets.append(np.stack([shrink(solid.astype(float)), shrink(h * solid)]))
    show.append(np.kron(sheets[-1][1], np.ones((8, 8))))
np.savez_compressed(os.path.join(IN, 'zodiac.npz'), z=np.array(sheets, np.float32))
im = np.vstack([np.hstack(show[:6]), np.hstack(show[6:])])
Image.fromarray((im * 255).clip(0, 255).astype('u1')).save(os.path.join(os.path.dirname(HERE), 'out', 'terrace', 'zodiac.png'))
print('zodiac', im.shape)
