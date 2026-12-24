"""Bakes small-scale open air into the forge's meshes and writes the packs' raw arrays (the gate's own exporter, on
this folder's parts).

    box.sh run forge/export.py            every part that has been built
    box.sh run forge/export.py ding       only that part (the others still cast their shade)
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
ALL = [p for p in ('ding', 'relics', 'hall', 'court', 'way') if os.path.exists(os.path.join(STAGE, 'out', 'forge', p + '.blend'))]
src = open(os.path.join(STAGE, 'gate', 'export.py'), encoding='utf-8').read()
swap = [
    ("HERE = os.path.dirname(os.path.abspath(__file__))", f"HERE = {os.path.join(STAGE, 'gate')!r}"),
    ("OUT = os.path.join(STAGE, 'out', 'gate')", "OUT = os.path.join(STAGE, 'out', 'forge')"),
    ("PARTS = ['gate', 'court', 'stair', 'monuments']", f"PARTS = {ALL!r}"),
    ("'gate-' + ('paifang' if p == 'gate' else p)", "'forge-' + p"),
]
for a, b in swap:
    assert a in src, a
    src = src.replace(a, b)
exec(compile(src, 'forge-export', 'exec'), {'__name__': 'forge-export'})
