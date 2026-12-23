"""The library stop, whole: pagoda, site, books. box.sh run library/library_build.py [pagoda] [site] [books]"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(STAGE, 'shelf'), os.path.join(STAGE, 'gate'), STAGE]
import bpy
import ringhall as H

H.fresh()
import kit
import export_raw

OUT = os.path.join(STAGE, 'out', 'library')
os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
want = [a for a in args if a in ('pagoda', 'site', 'books')] or ['pagoda', 'site', 'books']
O = H.place((125.0, 165.0, -765.0), -63.0)
for part in want:
    if part == 'pagoda':
        import pagoda
        lamps = pagoda.build(O @ kit.T(0, 8, 0))
    elif part == 'site':
        import library_site
        lamps = library_site.build(O)
    else:
        import library_books
        lamps = library_books.build(O @ kit.T(0, 8, 0))
    json.dump(lamps, open(os.path.join(OUT, f'lamps.{part}.json'), 'w'))
    kit.report(part)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
H.air(objs)
H.tidy(objs)
bpy.context.view_layer.update()
for part in want:
    export_raw.write([o for o in kit.collection(part).objects if o.type == 'MESH'], os.path.join(OUT, f'library-{part}'))
