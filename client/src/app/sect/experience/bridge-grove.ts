import { type InstancedMesh, Matrix4, type Object3D, Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";

/** Both the opaque clumps and their cutout leaf shells use the same
 * EXT_mesh_gpu_instancing transforms. Remove matching pairs before
 * prepare.ts expands them into a shared forest mesh. */
export function pruneBridgeGrove(root: Object3D) {
  const matrix = new Matrix4();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    const m = o as InstancedMesh;
    if (!m.isInstancedMesh || Array.isArray(m.material) || m.instanceColor ||
      !["trees.mesh.gate", "trees.needle.leaf.gate"].includes(m.material.name)) return;
    let keep = 0;
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix);
      matrix.premultiply(m.matrixWorld);
      const x = matrix.elements[12], y = matrix.elements[13], z = matrix.elements[14];
      const bank = x > 43 && x < 50 && y > 36.5 && y < 43 && z > -26.47 && z < -17.6;
      const spur = x > 69 && x < 75 && y > 41 && y < 43 && z > -11 && z < -3;
      if (bank || spur) {
        root.userData.bridgeGrove = true;
        continue;
      }
      if (keep !== i) m.instanceMatrix.copyAt(keep, m.instanceMatrix, i);
      keep++;
    }
    if (keep < m.count) {
      m.count = keep;
      m.boundingBox = null;
      m.boundingSphere = null;
    }
  });
}

// Feet measured on the two shelves, with shorter shaded understorey.
// Alternate the lean and the lengths of the oldest lateral leaders so
// that the tips do not form an unbroken horizontal line.
const GROVE = [
  [45.18, 39.47, -20.34, 4.48, -1.15],
  [45.23, 39.16, -23.57, 3.71, -.52],
  [48.48, 38.13, -17.66, 5.46, -1.69],
  [48.55, 37.29, -19.68, 4.65, .72],
  [48.21, 37.19, -20.89, 4.13, -.9],
  [47.42, 37.75, -22.54, 4.69, -1.56],
  [47.11, 34.8, -25.5, 6.14, -1.15],
  [72.36, 39.37, -9.54, 5.48, -.69],
  [73.99, 39.42, -3.39, 6.31, -1.41],
  [74.38, 40.63, -5.49, 3.36, -.7],
];

export function* bridgeGrove(
  low: boolean,
  limb: (path: Vector3[], radius: number, end: number, sides: number) => void,
  shoot: (p: Vector3, angle: number, rise: number, size: number, sun: number) => void,
) {
  const rng = seededRandom(76148);
  const rand = (a: number, b: number) => a + (b - a) * rng();
  function fan(origin: Vector3, heading: number, size: number, sun: number) {
    for (let i = 0; i < (low ? 3 : 5); i++) {
      const angle = heading + 2.39 * i + rand(-.28, .28), r = rand(.27, .74) * size;
      const tip = origin.clone().add(new Vector3(Math.cos(angle) * r, rand(-.11, .21) * size, Math.sin(angle) * r));
      limb([origin, tip], .036 * size, .009, 3);
      for (let j = 0; j < (low ? 3 : 6); j++) {
        shoot(tip, angle + rand(-1.64, 1.64), rand(-.1, 1.12), rand(.45, .96) * size, sun);
      }
    }
  }
  for (const [x, y, z, h, sweep] of GROVE) {
    yield;
    const station = (t: number, dx: number, dz: number) => new Vector3(x + dx, y + t * h, z + t * sweep + dz);
    const stem = [station(-.08, 0, 0), station(.16, .08, -.08), station(.34, -.11, .36),
      station(.46, .31, .21), station(.65, .53, -.28), station(.81, .41, -.08), station(1, .86, .17)];
    limb(stem, h * .05, .065, low ? 7 : 13);
    const phase = rand(-3.14, 3.14);
    for (let i = 2; i < stem.length; i++) {
      const angle = phase + 2.39 * i, reach = rand(1.49, 2.47) * (i === 6 ? .56 : 1);
      const offset = (u: number, v: number, dy: number) => stem[i].clone().add(new Vector3(
        reach * u * Math.cos(angle) - v * Math.sin(angle), dy,
        reach * u * Math.sin(angle) + v * Math.cos(angle) + .3 * sweep * u,
      ));
      const knee = offset(.58, .22, rand(-.34, .1)), end = offset(1, -.13, rand(.18, .38));
      limb([stem[i], offset(.25, -.13, .18), knee, end], .103, .023, 5);
      const offshoot = offset(.81, .89, rand(.22, .49));
      limb([knee, offshoot], .066, .016, 4);
      fan(end, angle, rand(.72, 1.19), .32 + i * .113);
      fan(offshoot, angle + .87, rand(.65, 1), .25 + i * .089);
      if (i === 6) fan(stem[i], angle - 2.4, 1.32, .91);
    }
  }
  for (const [x, y, z] of [[46.49, 39.28, -20.44], [45.53, 38.57, -24.06], [43.11, 39.26, -25.43],
    [48.38, 37.88, -18.11], [46.88, 37.67, -22.95]]) {
    yield;
    const base = new Vector3(x, y - .18, z);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.39, r = rand(.53, 1.43);
      const tip = new Vector3(x + r * Math.cos(a), y + rand(.25, 1.29), z + r * Math.sin(a));
      limb([base, tip], .065, .012, 4);
      fan(tip, a, .94, .5);
    }
  }
}
