import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import {
  BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute,
  Mesh, MeshBasicMaterial,
} from "three";

/** Test fixture. Decode only the selected quantised positions and
 * indices. Keep both the node transform and individual primitives. */
export async function joineryFixture(tier: string, area: string, include: (name: string, vertices: number, node: string)=>boolean) {
  await MeshoptDecoder.ready;
  const raw = gunzipSync(readFileSync("public/sect/full/"+tier+area+".glb.gz"));
  const end = 20 + raw.readUInt32LE(12);
  const glb = JSON.parse(raw.toString("utf8",20,end));
  const views = new Map<number,ArrayBuffer>();
  function decode(key: number) {
    const existing = views.get(key);
    if (existing) return existing;
    const view = glb.bufferViews[key];
    const c = view.extensions.KHR_meshopt_compression;
    const src = raw.subarray(end+8+c.byteOffset,end+8+c.byteOffset+c.byteLength);
    const dest = new Uint8Array(c.count*c.byteStride);
    MeshoptDecoder.decodeGltfBuffer(dest,c.count,c.byteStride,src,c.mode);
    views.set(key,dest.buffer);
    return dest.buffer;
  }
  const root = new Group();
  const parts = [];
  for (const node of glb.nodes) {
    if (node.mesh===undefined) continue;
    for (const prim of glb.meshes[node.mesh].primitives) {
      const name = glb.materials[prim.material]?.name;
      const p = glb.accessors[prim.attributes.POSITION];
      if (!include(name,p.count,node.name)) continue;
      const pos = new InterleavedBuffer(new Int16Array(decode(p.bufferView),p.byteOffset,p.count*4),4);
      const g = new BufferGeometry();
      g.setAttribute("position",new InterleavedBufferAttribute(pos,3,0,true));
      const ix = glb.accessors[prim.indices], Index = ix.componentType===5125 ? Uint32Array:Uint16Array;
      g.setIndex(new BufferAttribute(new Index(decode(ix.bufferView),ix.byteOffset,ix.count),1));
      const m = new Mesh(g,new MeshBasicMaterial({ name }));
      m.position.fromArray(node.translation);
      m.scale.fromArray(node.scale);
      m.name = node.name;
      m.userData = node.extras ?? {};
      parts.push({ mesh:m,before:g.index!.array.slice() });
      root.add(m);
    }
  }
  return { root, parts };
}
