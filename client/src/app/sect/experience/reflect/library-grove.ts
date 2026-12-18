import { Vector3, type Mesh, type Object3D } from "three";
import type { SliceOptions } from "../prepare";
import { assembleGarden } from "./arrival";
import { planCut } from "./packed-trim";

const plums = new WeakSet<Object3D>();
export function hasPlums(root: Object3D) { return plums.has(root); }

/** Two flowering crowns between the gate and Lotus Pond share their
 * packed primitive with the bamboo and woodland. Check each joint of
 * this cut, including its first remaining tree, before trimming it. */
function* cutPlums(root: Object3D) {
  const m = root.getObjectByName("treesnearlibrary_1") as Mesh | undefined;
  if (!m?.isMesh || Array.isArray(m.material) || m.material.name!=="trees.mesh.library") return;
  const g = m.geometry, p = g.attributes.position;
  if (p?.count!==256246 || g.index?.count!==424029) return;
  m.updateWorldMatrix(true,false);
  const v = new Vector3();
  for (const [first,x,y,z] of [
    [48093,89.682,164.636,-781.993], [82499,94.279,164.889,-759.872], [122502,42.768,114.383,-753.157],
  ]) {
    v.fromBufferAttribute(p,first).applyMatrix4(m.matrixWorld);
    if (Math.abs(v.x-x)+Math.abs(v.y-y)+Math.abs(v.z-z)>.01) return;
  }
  const apply = yield* planCut(g,{ vertex:48093,vertices:74409,index:83772,indices:103008 });
  if (!apply) return;
  apply();
  plums.add(root);
}

export function pruneLibraryGrove(root: Object3D, slice: SliceOptions) {
  return assembleGarden(cutPlums(root),slice);
}
