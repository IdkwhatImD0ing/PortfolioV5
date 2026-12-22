/** CPU terrain survey shared by the gate and the opposing plateau. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Box3, BufferAttribute, BufferGeometry, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshBVH } from "three-mesh-bvh";

const packs = new URL("../public/sect/full/",import.meta.url);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json}) => {
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  return {name:"gate-slopes"};
});
export async function load(key) {
  const blob = gunzipSync(readFileSync(new URL(key+".glb.gz",packs)));
  const glb = await loader.parseAsync(blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.length),"");
  const root = glb.scene;
  root.updateMatrixWorld(true);
  return root;
}

export function spatial(points) {
  const g = new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(new Float32Array(points),3));
  return new MeshBVH(g);
}

export function triangles({position,index}) {
  const points = [];
  for (const k of index) points.push(position[3*k],position[3*k+1],position[3*k+2]);
  return points;
}

/** A single measured bed can fracture into several separate ribs.
 * Every one must be seated even if the rock next to it is removed. */
export function separateRibs({position,index}) {
  const parent = Array.from({length:position.length/3},(_,i)=>i);
  const root = k => parent[k]===k ? k : (parent[k]=root(parent[k]));
  for (let i=0;i<index.length;i+=3) {
    const a = root(index[i]);
    parent[root(index[i+1])] = a;
    parent[root(index[i+2])] = a;
  }
  const parts = new Map();
  for (const i of index) {
    const k = root(i);
    if (!parts.has(k)) parts.set(k,[]);
    parts.get(k).push(i);
  }
  return Array.from(parts.values(),index=>spatial(triangles({position,index})).geometry);
}

export function cliffTriangles(root,limit,accept) {
  const points = [], a = new Vector3(), b = new Vector3(), c = new Vector3(), face = new Box3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry.index) return;
    if (accept && !accept(o.name)) return;
    if (!new Box3().setFromObject(o).intersectsBox(limit)) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index.array;
    for (let i=0; i<ix.length; i+=3) {
      a.fromBufferAttribute(p,ix[i]).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(p,ix[i+1]).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(p,ix[i+2]).applyMatrix4(o.matrixWorld);
      face.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if (face.intersectsBox(limit)) points.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    }
  });
  return points;
}
