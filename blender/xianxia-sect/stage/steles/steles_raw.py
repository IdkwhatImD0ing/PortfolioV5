"""Reads a finished sculpt (stage/out/sculpt/<name>) back as Blender-space vertices and triangles."""
import json
import os

import numpy as np

STAGE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def raw_mesh(name, folder='sculpt'):
    p = os.path.join(STAGE, 'out', folder, name)
    head = json.load(open(p + '.json'))
    b = open(p + '.bin', 'rb').read()
    m = head['meshes'][0]
    v = np.frombuffer(b, '<f4', m['vertices'] * 3, m['positions']).reshape(-1, 3).astype(float)
    t = np.frombuffer(b, '<u4', m['corners'], m['indices']).reshape(-1, 3).astype(np.int64)
    k = np.frombuffer(b, 'u1', m['vertices'] * 4, m['masks']).reshape(-1, 4) / 255.0
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    _, first, inv = np.unique(np.round(v, 6), axis=0, return_index=True, return_inverse=True)
    t = inv.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    return v[first], t, k[first]
