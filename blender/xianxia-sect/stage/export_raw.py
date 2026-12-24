"""Writes Blender objects as raw arrays for the page's offline packer (client/scripts/stage/raw.mjs).

    import export_raw; export_raw.write(objects, '/root/stage/out/gate')   ->  gate.json + gate.bin

- Every mesh is written once and every object that uses it becomes an instance, so repeated tiles, posts and
  brackets stay small. Apply modifiers through the depsgraph (done here); use linked duplicates or collection
  instances for anything that repeats.
- Coordinates turn from Blender's z-up into the page's y-up: (x, y, z) -> (x, z, -y).
- A face's material is matched BY NAME with client/src/stage/scene/materials.ts ("cliff", "timber_red", ...);
  a suffix after a dot is ignored ("timber_red.001"). An unknown name stops the export.
- The active uv map goes along (metres for timber: v along the grain). A colour attribute called "masks" may
  hold growth (g) and wetness or bend (b) and extra occlusion (r); edge wear is worked out by the packer.
- A point colour attribute called "tint" (0.5 = unchanged, up to 1 = twice as bright) colours parts of one mesh,
  such as the stones of a merged wall.
- Object colour (obj.color rgb, 1 = unchanged) becomes the instance's tint. obj["flags"] may be "noshadow".
- obj["mover"] = "forge-bell": the part moves with that entry of client/src/stage/scene/movers.ts (never with "lit").
- obj["lit"] = True: this object is one of a kind and gets its own baked light per vertex. Its mesh must then
  have a vertex at least every 0.5 m or so (the exporter does not add any).
"""
import json
import os

import bpy
import numpy as np

TURN = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], dtype=np.float64)


def _mesh_arrays(me, names):
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    nl = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    lv = np.empty(nl, np.int32)
    me.loops.foreach_get('vertex_index', lv)
    nor = np.empty(nl * 3, np.float32)
    me.corner_normals.foreach_get('vector', nor)
    nor = nor.reshape(-1, 3)
    uv = np.zeros((nl, 2), np.float32)
    if me.uv_layers.active:
        flat = np.empty(nl * 2, np.float32)
        me.uv_layers.active.uv.foreach_get('vector', flat)
        uv = flat.reshape(-1, 2)
    masks = np.zeros((nl, 4), np.float32)
    masks[:, 0] = 1
    at = me.color_attributes.get('masks')
    if at is not None:
        n = len(at.data)
        flat = np.empty(n * 4, np.float32)
        at.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        masks = flat if at.domain == 'CORNER' else flat[lv]
    tints = np.full((nl, 4), 0.5, np.float32)
    at = me.color_attributes.get('tint')
    if at is not None and at.domain == 'POINT':
        flat = np.empty(len(at.data) * 4, np.float32)
        at.data.foreach_get('color', flat)
        tints = flat.reshape(-1, 4)[lv]
    tl = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tl)
    mi = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get('material_index', mi)
    slots = [names.index((m.name if m else '').split('.')[0]) for m in me.materials] or [0]
    mat = np.array(slots, np.int32)[np.minimum(mi, len(slots) - 1)]
    corner_mat = np.empty(nl, np.int32)
    corner_mat[tl] = np.repeat(mat, 3)
    # One vertex per different corner.
    key = np.concatenate([
        lv[:, None].astype(np.int64),
        np.round(nor * 200).astype(np.int64),
        np.round(uv * 8192).astype(np.int64),
        corner_mat[:, None].astype(np.int64)], axis=1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    p = co[lv[first]]
    n = nor[first]
    out = {
        'positions': np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype('<f4'),
        'normals': np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1).astype('<f4'),
        'uvs': uv[first].astype('<f4'),
        'masks': np.clip(np.round(masks[first] * 255), 0, 255).astype('u1'),
        'tints': np.clip(np.round(tints[first] * 255 + 0.01), 0, 255).astype('u1'),
        'materials': corner_mat[first].astype('u1'),
        'indices': inv[tl].astype('<u4'),
    }
    return out


def write(objects, path, material_names=None):
    names = material_names or json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'materials.json')))
    dg = bpy.context.evaluated_depsgraph_get()
    wanted = set(o.name for o in objects)
    meshes, index, instances = [], {}, []
    blob = bytearray()

    def add_mesh(ob_eval, key, name):
        me = ob_eval.to_mesh()
        if not len(me.polygons):
            ob_eval.to_mesh_clear()
            return None
        arr = _mesh_arrays(me, names)
        ob_eval.to_mesh_clear()
        rec = {'name': name, 'vertices': len(arr['positions']), 'corners': len(arr['indices'])}
        for k, a in arr.items():
            while len(blob) % 4:
                blob.append(0)
            rec[k] = len(blob)
            blob.extend(a.tobytes())
        index[key] = len(meshes)
        meshes.append(rec)
        return index[key]

    for inst in dg.object_instances:
        ob = inst.object
        owner = inst.parent if inst.is_instance else ob
        if owner is None or owner.original.name not in wanted or ob.type not in {'MESH', 'CURVE', 'SURFACE', 'FONT'}:
            continue
        src = ob.original
        key = (src.data.name, src.name if src.modifiers else '')
        i = index.get(key)
        if i is None:
            i = add_mesh(ob, key, src.data.name)
            if i is None:
                continue
        m = TURN @ np.array(inst.matrix_world, dtype=np.float64) @ TURN.T
        instances.append({
            'mesh': i, 'matrix': [round(float(v), 5) for v in m[:3].reshape(-1)],
            'tint': [round(float(c), 3) for c in src.color[:3]],
            'lit': bool(src.get('lit', False)), 'shadow': src.get('flags', '') != 'noshadow',
            'name': src.name,
            **({'mover': src['mover']} if src.get('mover') else {}),
        })
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.bin', 'wb') as f:
        f.write(blob)
    with open(path + '.json', 'w') as f:
        json.dump({'meshes': meshes, 'instances': instances}, f)
    tris = sum(meshes[i['mesh']]['corners'] // 3 for i in instances)
    print(f"RAW {path}: {len(meshes)} meshes, {len(instances)} instances, {tris} triangles placed, {len(blob) / 1e6:.1f} MB")
