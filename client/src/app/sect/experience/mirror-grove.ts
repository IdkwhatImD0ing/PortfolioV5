import { BufferAttribute, type InstancedMesh, Matrix4, type Mesh, type Object3D, Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { pruneLawnPines } from "./reflect/lawn-pines";

// Six broadleaf variants at the foot of the mirror approach. Their
// second primitive is a common cutout shell, with identical placements.
// Keep any changed model intact, as well as the smaller shrubs and lotus.
const TRUNKS = new Map([[2112, 4044], [1790, 3435], [1946, 3675], [1670, 3195], [1668, 3195], [1943, 3675]]);
type Tree = { foot: Vector3; height: number };
const banks = new WeakMap<Object3D, Tree[]>();

// The same tree variants appear again in the joined near mesh. In
// particular a second crown sits directly behind the large tree on the
// left bank. These first trunk vertices sit on the root ring. Record its
// position and original height so a changed mesh fails the placement test.
const MERGED = [
  [0, -87.56, 12.07, -79.02, 13.53], [1, -75.94, 12.14, -71.37, 9.29],
  [2, -101.83, 15.38, -99.5, 9.61], [3, -52.42, 37.2, -133.29, 5.6],
  [4, -48.2, 36.76, -133.71, 11.92], [5, -101.34, 22.18, -105.74, 6.78],
  [6, -87.83, 11.97, -75.57, 14.45], [7, -99.96, 14.28, -89.19, 14.96],
  [8, -112.27, 34.95, -119.02, 5.13], [12, -56.18, 28.24, -77.1, 7.62],
  [15, -70.9, 32.11, -101.66, 12.73], [17, -69.03, 11.08, -73.05, 12.27],
  [18, -48.29, 33.85, -125.77, 9.05], [19, -107.04, 31.77, -115.89, 4.89],
  [20, -98.24, 36.92, -120.14, 4.46], [22, -45.33, 33.59, -126.77, 12.97],
];

function joinedTrees(group: Object3D, trees: Tree[]) {
  const [wood, leaf] = group.children as Mesh[];
  if (!wood.isMesh || !leaf.isMesh || Array.isArray(wood.material) || Array.isArray(leaf.material) ||
      wood.material.name !== "trees.mesh.mirror" || leaf.material.name !== "trees.needle.leaf.mirror" ||
      !wood.matrixWorld.equals(leaf.matrixWorld)) return;
  const w = wood.geometry, l = leaf.geometry;
  if (w.index?.count !== 240969 || l.index?.count !== 99840 ||
      w.attributes.position?.count !== 134108 || l.attributes.position?.count !== 49920) return;

  // Check that both streams refer exclusively to this variant before
  // compacting either one. Leave every neighbouring index intact.
  const cutWood: number[][] = [], cutLeaves: number[][] = [];
  const check = (a: BufferAttribute, first: number, length: number, v: number, count: number) => {
    for (let j = first; j < first + length; j++) if (a.array[j] < v || a.array[j] >= v + count) return false;
    return true;
  };
  let vertex = 13458, index = 33444, id = 0, variant = 0;
  for (const [vertices, indices] of TRUNKS) {
    const count = [6, 4, 6, 4, 2, 2][variant++];
    for (let i = 0; i < count; i++, id++, vertex += vertices, index += indices) {
      const tree = MERGED.find(row => row[0] === id);
      if (!tree) continue;
      const [, x, y, z, height] = tree;
      const foot = new Vector3().fromBufferAttribute(w.attributes.position, vertex).applyMatrix4(wood.matrixWorld);
      if (foot.distanceToSquared(new Vector3(x, y, z)) > .01 ||
          !check(w.index, index, indices, vertex, vertices) || !check(l.index, id * 2280, 2280, id * 1140, 1140)) continue;
      cutWood.push([index, indices]);
      cutLeaves.push([id * 2280, 2280]);
      trees.push({ foot, height });
    }
  }
  for (const [g, cut] of [[w, cutWood], [l, cutLeaves]] as const) {
    if (!cut.length) continue;
    const a = g.index!.array;
    let src = 0, dst = 0;
    for (const [start, length] of cut) {
      a.copyWithin(dst, src, start);
      dst += start - src;
      src = start + length;
    }
    a.copyWithin(dst, src);
    g.setIndex(new BufferAttribute(a.subarray(0, dst + a.length - src), 1));
  }
}

/** Run before the streamer expands the instances. Only the two low
 * banks flanking the bridge are visible beneath the stairs. Keep the
 * high garden and the distant grove in the original batch. */
export function pruneMirrorGrove(root: Object3D) {
  if (banks.has(root)) return;
  const trees: Tree[] = [];
  const transform = new Matrix4(), shell = new Matrix4();
  root.updateMatrixWorld(true);
  root.traverse(group => {
    if (group.children.length === 3) joinedTrees(group, trees);
    if (group.children.length !== 2) return;
    const [wood, leaf] = group.children as InstancedMesh[];
    if (!wood.isInstancedMesh || !leaf.isInstancedMesh || wood.instanceColor || leaf.instanceColor ||
        Array.isArray(wood.material) || Array.isArray(leaf.material) ||
        wood.material.name !== "trees.mesh.mirror" || leaf.material.name !== "trees.needle.leaf.mirror" ||
        wood.count !== leaf.count || !wood.matrixWorld.equals(leaf.matrixWorld)) return;
    const g = wood.geometry, p = g.getAttribute("position");
    if (!p || !g.index || TRUNKS.get(p.count) !== g.index.count ||
        leaf.geometry.getAttribute("position")?.count !== 1140 || leaf.geometry.index?.count !== 2280) return;

    // Derive the root from the lowest trunk ring. The instance origin
    // is near the centre of the crown, several metres above the ground.
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const origin = new Vector3();
    let samples = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > min.y + .025 * (max.y - min.y)) continue;
      origin.x += p.getX(i);
      origin.z += p.getZ(i);
      samples++;
    }
    if (!samples) return;
    origin.set(origin.x / samples, min.y, origin.z / samples);

    let keep = 0;
    for (let i = 0; i < wood.count; i++) {
      wood.getMatrixAt(i, transform);
      leaf.getMatrixAt(i, shell);
      if (transform.equals(shell)) {
        transform.premultiply(wood.matrixWorld);
        const [x, y, z] = transform.elements.slice(12, 15);
        if (x > -108 && x < -28 && y > 15 && y < 42 && z > -126 && z < -72) {
          const foot = origin.clone().applyMatrix4(transform);
          const height = (max.y - min.y) * transform.elements[5];
          if (height > 4 && height < 16) {
            trees.push({ foot, height });
            continue;
          }
        }
      }
      if (keep !== i) {
        wood.instanceMatrix.copyAt(keep, wood.instanceMatrix, i);
        leaf.instanceMatrix.copyAt(keep, leaf.instanceMatrix, i);
      }
      keep++;
    }
    if (keep !== wood.count) {
      for (const m of [wood, leaf]) {
        m.count = keep;
        m.boundingBox = m.boundingSphere = null;
      }
    }
  });
  if (trees.length) {
    banks.set(root, trees);
    pruneLawnPines(root);
  }
}

export function mirrorTrees(scenes: readonly Object3D[]) {
  return scenes.flatMap(scene => banks.get(scene) ?? []);
}

export function mirrorBudget(trees: Tree[], low: boolean) {
  return trees.length * 13 * (low ? 6 : 20);
}

/** Reuse the bough and wind batches, including their slice and draw
 * budgets. Each tree carries six uneven tiers and a short crown. */
export function* mirrorGrove(
  trees: Tree[], low: boolean,
  limb: (path: Vector3[], radius: number, end: number, sides: number) => void,
  shoot: (p: Vector3, angle: number, rise: number, size: number, sun: number) => void,
) {
  for (const { foot, height } of trees) {
    yield;
    const rng = seededRandom(Math.round(foot.x * 113 + foot.z * 733));
    const rand = (a: number, b: number) => a + (b - a) * rng();
    const phase = rand(-3.14, 3.14);
    const size = Math.min(1.6, height / 6.6);
    const sun = (foot.x < -60 ? 1.21 : .72) * rand(.82, 1.19);
    const lean = rand(.04, .17) * height;
    const at = (u: number, bend: number) => new Vector3(
      foot.x + Math.cos(phase) * lean * u + bend * size,
      foot.y + u * height,
      foot.z + Math.sin(phase) * lean * u - .52 * bend * size,
    );
    const trunk = [at(-.055, 0), at(.14, .09), at(.29, -.1), at(.4, .16), at(.51, .34),
      at(.63, .23), at(.72, -.09), at(.81, -.16), at(.89, .06)];
    limb(trunk, size * .28, size * .056, low ? 6 : 9);

    function fan(base: Vector3, a: number, scale: number, gain: number) {
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const theta = a + i * 2.4 + rand(-.37, .37), reach = rand(.19, .72) * scale;
        const tip = base.clone().add(new Vector3(reach * Math.cos(theta), rand(-.06, .23) * scale, reach * Math.sin(theta)));
        limb([base, tip], .038 * scale, .011, 3);
        for (let j = 0; j < (low ? 3 : 5); j++) {
          shoot(tip, theta + rand(-1.87, 1.87), rand(-.22, 1.23), scale * rand(.63, low ? 1.33 : 1.1), gain);
        }
      }
    }

    for (let i = 0; i < 6; i++) {
      const joint = trunk[i + 3], angle = phase + i * 2.4 + rand(-.25, .25);
      const c = Math.cos(angle), s = Math.sin(angle);
      const span = size * rand(1.62, 2.74) * (1 - .017 * i * i);
      const offset = (u: number, drift: number, rise: number) =>
        new Vector3(joint.x + c * span * u - s * drift, joint.y + rise * size, joint.z + s * span * u + c * drift);
      const knee = offset(.56, .21, rand(-.28, .07)), tip = offset(1, -.13, rand(.05, .31));
      const fork = offset(.74, rand(.64, 1.19) * size, rand(.16, .42));
      limb([joint, offset(.26, -.13, .1), knee, tip], size * .106, .025, low ? 4 : 5);
      limb([knee, fork], size * .064, .018, 4);
      const light = sun * (.4 + .12 * i);
      fan(tip, angle, size * rand(.84, 1.23), light);
      fan(fork, angle + .74, size * rand(.71, 1.13), light * .84);
    }
    fan(trunk[8], phase, size * 1.18, sun);
  }
}
