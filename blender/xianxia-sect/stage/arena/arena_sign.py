"""A hanging board with brush characters in gold leaf."""
import numpy as np

import kit as K
from arena_kit import BRUSH
from kit import Geo


def sign(text, w, h, char, seed=1):
    """A black lacquer board with gold characters, its middle at the origin, facing -y."""
    g = Geo()

    def box(size, at, mat, b=0.014, grain=None):
        v, q, t, uq, ut = K.rbox(size, b, 0.03, (4 if size[0] > 1 else 1, 1, 2 if size[2] > 0.5 else 1), grain=grain)
        g.add(v + K.vnoise(v * 3, seed) * 0.004 + np.array(at), q, t, mat, uq, ut)
    box((w - 0.1, 0.07, h - 0.1), (0, 0, 0), 'lacquer_black')
    for s in (-1, 1):
        box((w + 0.12, 0.15, 0.13), (0, -0.015, s * (h / 2 - 0.03)), 'timber_dark', 0.024, 0)
        box((0.13, 0.15, h), (s * (w / 2 - 0.02), -0.018, 0), 'timber_dark', 0.024, 2)
        box((w - 0.22, 0.04, 0.035), (0, -0.06, s * (h / 2 - 0.13)), 'gold_leaf', 0.008)
    n = len(text)
    for k, ch in enumerate(text):
        v, t = K.glyph(ch, char, 0.055, 0, BRUSH, 2)
        g.add(v + [(k - (n - 1) / 2) * char * 1.12, -0.055, 0], None, t, 'gold_leaf', tint=1.8)
    return g
