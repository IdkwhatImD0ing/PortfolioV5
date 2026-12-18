import {
  Matrix4, Vector3, type InstancedMesh, type Mesh, type Object3D,
} from "three";
import type { SliceOptions } from "../prepare";
import { assembleGarden } from "./arrival";
import { planCut } from "./packed-trim";

const pruned = new WeakSet<Object3D>();

// The first stream of trees.near.abode starts with culms and five
// non-interactive peaches, then continues into the distant forest.
// Both detail exports have the same split. Keep the forest in its
// original quantization with all its texture and light coordinates.
const firstTree = 257477, firstIndex = 386019;
const boundaries = [
  [0, 211.187, 250.002, -1316.990],
  [82373, 190.380, 250.066, -1316.771],
  [115419, 167.263, 249.938, -1315.589],
  [148686, 212.657, 250.093, -1329.199],
  [183134, 154.114, 250.075, -1322.271],
  [217526, 165.314, 249.938, -1336.428],
  [firstTree, 183.401, 250.006, -1293.116],
];

function* trimGarden(m: Mesh) {
  const g = m.geometry;
  const p = g.attributes.position;
  if (p?.count !== 351828 || g.index?.count !== 550065) return false;
  const v = new Vector3();
  for (const [first, x, y, z] of boundaries) {
    v.fromBufferAttribute(p, first).applyMatrix4(m.matrixWorld);
    if (Math.abs(v.x - x) + Math.abs(v.y - y) + Math.abs(v.z - z) > 0.03) return false;
  }
  const trim = yield* planCut(g, { vertex: 0, vertices: firstTree, index: 0, indices: firstIndex });
  if (!trim) return false;
  trim();
  return true;
}

/** Replace the orchard before the loader expands the other 68 culms.
 * Check both sources first. An edited pack keeps all its own plants.
 * The user's flowering tree is an independent hotspot, left intact. */
function* trimOrchard(root: Object3D) {
  if (pruned.has(root)) return;
  const near: Mesh[] = [];
  const canes: InstancedMesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse(obj => {
    const m = obj as InstancedMesh;
    if (!m.isMesh || Array.isArray(m.material) || m.material.name !== "trees.mesh.abode") return;
    if (m.isInstancedMesh) {
      if (m.userData.name?.startsWith("trees.abode.bamboo.culm.")) canes.push(m);
    } else if (m.geometry.index?.count === 550065) near.push(m);
  });
  if (near.length !== 1 || canes.length !== 9) return;
  let count = 0;
  const matrix = new Matrix4(), p = new Vector3();
  for (const cane of canes) {
    const pos = cane.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < cane.count; ++i) {
      cane.getMatrixAt(i, matrix);
      p.fromBufferAttribute(pos, 0).applyMatrix4(matrix).applyMatrix4(cane.matrixWorld);
      if (Math.abs(p.y - 250) > 0.02 || p.x < 156 || p.x > 214 || p.z < -1370 || p.z > -1295) return;
      ++count;
    }
  }
  if (count !== 68 || !(yield* trimGarden(near[0]))) return;
  for (const cane of canes) {
    cane.count = 0;
    cane.visible = false;
  }
  pruned.add(root);
}

export function pruneOrchard(root: Object3D, slice: SliceOptions = {}) {
  return assembleGarden(trimOrchard(root), slice);
}

export function hasOrchard(scenes: readonly Object3D[]) {
  return scenes.some(s => pruned.has(s));
}
