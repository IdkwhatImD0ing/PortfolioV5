"""The jade slip pavilion, whole. box.sh run scroll/scroll_build.py [jade] [site] [ways]"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(STAGE, 'library'), os.path.join(STAGE, 'shelf'), os.path.join(STAGE, 'gate'), STAGE]
import bpy
import ringhall as H

H.OWN_UV = H.OWN_UV + ('jade_slip',)
H.fresh()
import kit
import export_raw

OUT = os.path.join(STAGE, 'out', 'scroll')
os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ALL = ('jade', 'site', 'ways')
want = [a for a in args if a in ALL] or list(ALL)
O = H.place((-125.0, 205.0, -1045.0), 42.9)
for part in want:
    if part == 'jade':
        import scroll_jade
        lamps = scroll_jade.build(O)
    elif part == 'site':
        import scroll_site
        lamps = scroll_site.build(O)
    else:
        import scroll_ways
        lamps = scroll_ways.build(O)
    json.dump(lamps, open(os.path.join(OUT, f'lamps.{part}.json'), 'w'))
    kit.report(part)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
H.air(objs)
H.tidy(objs)
bpy.context.view_layer.update()
for part in want:
    export_raw.write([o for o in kit.collection(part).objects if o.type == 'MESH'], os.path.join(OUT, f'scroll-{part}'))
