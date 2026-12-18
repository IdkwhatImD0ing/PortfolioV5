import { Matrix4, Vector3, type InstancedMesh, type Mesh, type Object3D } from "three";
import type { SliceOptions } from "../prepare";
import { assembleGarden } from "./arrival";
import { planCut } from "./packed-trim";

export type Grove = "abode" | "summit";
export interface Sapling {
  x: number; y: number; z: number;
  height: number;
  spread: number;
}
const roots = new WeakMap<Object3D, Sapling[]>();

// Broadleaf trees have a separate wood and leaf stream. Geometry for
// the common variants is instanced. Less frequent ones of the same
// shape are packed consecutively inside the near batch. Dimensions
// are taken from each source tree in world space in either case.
const forms = [
  [2112,4044], [1790,3435], [1946,3675], [1670,3195], [1668,3195], [1943,3675], [1661,3195],
];
const regions = {
  abode: {
    instances: 106,
    // The first 68 culms and five ornamental trees have already been
    // checked separately by pruneOrchard.
    wood: [94351,164046], leaves: [42720,85440], start: 1444, offset: 2430,
    counts: [3,1,3,0,2,0,0],
  },
  summit: {
    instances: 93,
    wood: [135953,238149], leaves: [62940,125880], start: 0, offset: 0,
    counts: [9,5,6,7,4,8,1],
  },
};

function measure(
  wood: Mesh, crown: Mesh, matrix: Matrix4, first: number, length: number, leaf: number,
): Sapling | undefined {
  const p = wood.geometry.attributes.position, q = crown.geometry.attributes.position;
  if (!p || !q || first+length>p.count || leaf+1140>q.count) return;
  const foot = new Vector3().fromBufferAttribute(p,first).applyMatrix4(matrix);
  const v = new Vector3();
  let top = foot.y, radius = 0;
  for (let i = first; i < first+length; i+=13) {
    v.fromBufferAttribute(p,i).applyMatrix4(matrix);
    top = Math.max(top,v.y);
    radius = Math.max(radius,(foot.x-v.x)**2+(foot.z-v.z)**2);
  }
  // Verify that both streams belong to the same tree. A changed
  // ordering, scale or set of models keeps the original forest.
  const height = top-foot.y;
  const leaves = (crown as InstancedMesh).isInstancedMesh ? matrix : crown.matrixWorld;
  for (let i = leaf; i < leaf+1140; i+=53) {
    v.fromBufferAttribute(q,i).applyMatrix4(leaves);
    if (v.y<foot.y || v.y>top+height*.38 || (v.x-foot.x)**2+(v.z-foot.z)**2>radius*3.1) return;
  }
  if (!(height>2 && height<25 && radius>1 && radius<324 && foot.y>170 && foot.y<329)) return;
  return { x: foot.x, y: foot.y, z: foot.z, height, spread: Math.sqrt(radius) };
}

function* retainRoots(root: Object3D, id: Grove) {
  if (roots.has(root)) return;
  const spec = regions[id];
  const instanced: InstancedMesh[] = [];
  const woods: Mesh[] = [], tips: Mesh[] = [];
  root.traverse(obj => {
    const m = obj as InstancedMesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const timber = m.material.name === "trees.mesh."+id;
    const foliage = m.material.name === "trees.needle.leaf."+id;
    if (!timber && !foliage) return;
    if (m.isInstancedMesh) {
      if (timber && m.parent?.userData.name?.startsWith("trees."+id+".pine.broadleaf.")) instanced.push(m);
    } else {
      const [v,i] = timber ? spec.wood : spec.leaves;
      if (m.geometry.attributes.position?.count===v && m.geometry.index?.count===i) (timber ? woods : tips).push(m);
    }
  });
  if (!instanced.length || woods.length!==1 || tips.length!==1) return;
  root.updateMatrixWorld(true);
  const records: Sapling[] = [];
  const pair: InstancedMesh[] = [];
  const a = new Matrix4(), b = new Matrix4();
  for (const trunk of instanced) {
    const crown = trunk.parent?.children.find(obj => {
      const m = obj as InstancedMesh;
      return m.isInstancedMesh && !Array.isArray(m.material) && m.material.name==="trees.needle.leaf."+id;
    }) as InstancedMesh | undefined;
    const v = trunk.geometry.attributes.position?.count, f = trunk.geometry.index?.count;
    if (!crown || crown.count!==trunk.count || crown.geometry.index?.count!==2280 ||
        crown.geometry.attributes.position?.count!==1140 || !forms.some(([count,indices]) => count===v && indices===f)) return;
    for (let i = 0; i < trunk.count; ++i) {
      trunk.getMatrixAt(i,a);
      crown.getMatrixAt(i,b);
      if (!a.premultiply(trunk.matrixWorld).equals(b.premultiply(crown.matrixWorld))) return;
      const tree = measure(trunk,crown,a,0,v,0);
      if (!tree) return;
      records.push(tree);
    }
    pair.push(trunk,crown);
    yield;
  }
  if (records.length!==spec.instances) return;

  const timber = woods[0], crown = tips[0];
  let vertices = 0, indices = 0, leaves = 0;
  for (let k = 0; k < forms.length; ++k) {
    const [count,n] = forms[k];
    for (let j = 0; j < spec.counts[k]; ++j) {
      const tree = measure(timber,crown,timber.matrixWorld,spec.start+vertices,count,leaves);
      if (!tree) return;
      records.push(tree);
      vertices += count;
      indices += n;
      leaves += 1140;
    }
    yield;
  }
  const removeWood = yield* planCut(timber.geometry, { vertex: spec.start, vertices, index: spec.offset, indices });
  const removeTips = yield* planCut(crown.geometry, { vertex: 0, vertices: leaves, index: 0, indices: leaves*2 });
  if (!removeWood || !removeTips) return;
  removeWood();
  removeTips();
  for (const m of pair) {
    m.count = 0;
    m.visible = false;
  }
  roots.set(root,records);
}

export function pruneMountainGrove(root: Object3D, id: Grove, slice: SliceOptions = {}) {
  return assembleGarden(retainRoots(root,id),slice);
}

export function mountainTrees(scenes: readonly Object3D[]) {
  return scenes.flatMap(s => roots.get(s) ?? []);
}
