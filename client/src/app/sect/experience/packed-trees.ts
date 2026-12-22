import {
  BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, type InstancedMesh, Matrix4,
  type Mesh, type Object3D, type TypedArray, Vector3,
} from "three";

// Joint cuts in the packed meshes, before the spatial merge. A plan
// stages a smaller index and all coordinates, without touching the
// source until both the wood and its leaf shells validate together.
type Cut = [
  vertex: number, vertices: number, index: number, indices: number,
  x: number, y: number, z: number,
];

// Validate both sides of every cut and compact each attribute once.
// The second UV set uses floats on broadleaf, unsigned shorts elsewhere.
export function* trimTrees(m: Mesh, vertices: number, indices: number, spans: Cut[]) {
  const g = m.geometry;
  const {index,attributes:{position:p,uv,uv1}} = g;
  if (p?.count!==vertices || index?.count!==indices || !("data" in p) ||
      p.data.stride!==4 || p.offset!==0 || p.itemSize!==3 ||
      [uv,uv1].some(a=>a?.count!==vertices || a.itemSize!==2 || "data" in a) ||
      Object.keys(g.attributes).length!==3 || g.groups.length || Object.keys(g.morphAttributes).length) return;
  const point = new Vector3();
  let n = vertices, size = indices;
  for (const [v,count,i,length,x,y,z] of spans) {
    point.fromBufferAttribute(p,v).applyMatrix4(m.matrixWorld);
    if (Math.abs(point.x-x)+Math.abs(point.y-y)+Math.abs(point.z-z)>.025 ||
        v+count>vertices || i+length>indices) return;
    n -= count;
    size -= length;
  }
  const keep = n<65535 ? new Uint16Array(size) : new Uint32Array(size);
  let from = 0, at = 0, skip = 0, removed = 0;
  for (const [v,count,i,length] of [...spans,[vertices,0,indices,0]]) {
    // All indices for a contiguous group must stay on its own side
    // of each boundary. This also guards against an exporter reorder.
    for (;from<i+length; ++from) {
      const k = index.array[from];
      if (from<i) {
        if (k<skip || k>=v) return;
        keep[at++] = k-removed;
      } else if (k<v || k>=v+count) return;
      if ((from&8191)===8191) yield;
    }
    skip = v+count;
    removed += count;
  }
  const compact = (a: TypedArray, stride: number) => {
    const dest = a.slice(0,n*stride);
    let gap = 0;
    for (let i=0; i<spans.length; i++) {
      const [v,count] = spans[i], end = spans[i+1]?.[0] ?? vertices;
      dest.set(a.subarray((v+count)*stride,end*stride),(v-gap)*stride);
      gap += count;
    }
    return dest;
  };
  const pos = new InterleavedBuffer(compact(p.data.array,4),4);
  const tex = new BufferAttribute(compact(uv.array,2),2,uv.normalized);
  const light = new BufferAttribute(compact(uv1.array,2),2,uv1.normalized);
  return () => {
    g.setIndex(new BufferAttribute(keep,1));
    g.setAttribute("position",new InterleavedBufferAttribute(pos,3,0,p.normalized));
    g.setAttribute("uv",tex);
    g.setAttribute("uv1",light);
  };
}

export type TreePair = [name: string, vertices: number, indices: number, sites: number[][]];

export function pairedTrees(
  root: Object3D, id: string, instances: TreePair[], family = "pine.broadleaf", leafVertices = 1140,
) {
  const a = new Matrix4(), b = new Matrix4(), point = new Vector3();
  const edits: (()=>void)[] = [];
  for (const [name,vertices,indices,sites] of instances) {
    const pair = root.children.find(o=>o.userData.name==="trees."+id+"."+family+"."+name);
    if (!pair || pair.children.length!==2) return;
    const [wood,leaf] = pair.children as InstancedMesh[];
    if (!wood.isInstancedMesh || !leaf.isInstancedMesh || wood.instanceColor || leaf.instanceColor ||
        wood.count!==leaf.count || Array.isArray(wood.material) || Array.isArray(leaf.material) ||
        wood.material.name!=="trees.mesh."+id || leaf.material.name!=="trees.needle.leaf."+id ||
        wood.geometry.attributes.position?.count!==vertices || wood.geometry.index?.count!==indices ||
        leaf.geometry.attributes.position?.count!==leafVertices || leaf.geometry.index?.count!==2*leafVertices) return;
    for (const [i,x,y,z] of sites) {
      if (i>=wood.count) return;
      wood.getMatrixAt(i,a);
      leaf.getMatrixAt(i,b);
      if (!a.premultiply(wood.matrixWorld).equals(b.premultiply(leaf.matrixWorld))) return;
      point.fromBufferAttribute(wood.geometry.attributes.position,0).applyMatrix4(a);
      if (Math.abs(point.x-x)+Math.abs(point.y-y)+Math.abs(point.z-z)>.025) return;
    }
    edits.push(()=>{
      for (const mesh of [wood,leaf]) {
        let keep = 0;
        for (let i=0; i<mesh.count; i++) {
          if (sites.some(s=>s[0]===i)) continue;
          if (i!==keep) mesh.instanceMatrix.copyAt(keep,mesh.instanceMatrix,i);
          ++keep;
        }
        mesh.count = keep;
        mesh.boundingBox = mesh.boundingSphere = null;
      }
    });
  }
  return ()=>edits.forEach(apply=>apply());
}
