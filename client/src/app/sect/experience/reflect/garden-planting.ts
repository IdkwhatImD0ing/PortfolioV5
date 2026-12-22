import { BANK, bankRadius } from "@/lib/sect/still-pond";
import { seededRandom } from "@/lib/sect/travel";
import { azalea, bamboo, crown, ginkgo, jade, sprig, TAU, tuft, willow, type Root } from "./garden-leaves";
import type { Garden, GardenMesh, Tint } from "./garden-mesh";
import type { walks } from "./garden-path";
import { bambooGrove, oldPeach, trainedTree, weepingBough } from "./garden-trees";

/** Local horizontal axes of the Heart-Mirror terrace. */
const lawn = (u: number, v: number): Root => ({
  x: -95 + 0.889 * u - 0.457 * v, y: 69.81, z: -185 - 0.457 * u - 0.889 * v,
});

/** The garden beds taper into individual shoots rather than stopping at
 * the edge of a stone. Each crown is a cluster of differing ages. */
function* thicket(
  leaves: GardenMesh, p: Root, height: number, color: Tint, low: boolean, seed: number, flowers = false,
) {
  const shape = seededRandom(seed), random = seededRandom(seed + 241);
  const count = height > 1.8 ? 8 : 5;
  const direction = TAU * shape();
  for (let i = 0; i < count; i++) {
    const a = direction + i * 2.4;
    const reach = i / count * height;
    const root = { x: p.x + Math.cos(a) * reach, y: p.y, z: p.z + Math.sin(a) * reach };
    const h = height * (1 - (i / count) * 0.54) * (0.83 + 0.36 * shape());
    const tint = i === 2 ? willow : i === 4 ? jade : color;
    crown(leaves, root, h * (0.66 + 0.31 * shape()), h, tint, low, random,
      flowers && i % 2 === 0 ? azalea : undefined, i % 3 === 1);
    yield;
  }
}

function* mirrorBeds(wood: GardenMesh, leaves: GardenMesh, low: boolean) {
  const beds = [
    // Left bank, from the bridge landing around the standing scholar stone.
    [-14, -19, 1.26], [-18.3, -13.2, 1.64], [-22, -17.1, 2.08], [-23, -12, 1.42],
    [-20.7, -8, 1.12], [-22.6, -5, 1.84], [-21.6, -1.5, 0.94], [-26.7, 1.2, 1.74],
    [-26, 4.7, 2.49], [-21, 6.7, 1.53], [-18.6, 4.4, 0.88], [-18.1, 8.4, 1.02],
    // A staggered screen behind the pavilion. Leave the mirror's dais open.
    [-24.4, 16.1, 2.06], [-20.1, 18.4, 2.78], [-15.4, 16, 1.93], [-9, 17.6, 1.56],
    [-5.4, 17.1, 0.96], [-11.6, 23, 1.42], [-11.6, 27.1, 2.22],
    // Blossom tree and the higher edge behind the shrine.
    [17.2, 19.5, 1.16], [16.4, 25.4, 1.38], [22.4, 30, 1.59], [25.7, 28, 2.17],
    [29.3, 25.4, 1.54], [30.7, 18.5, 2.11], [31, 15.5, 1.34],
    // Path corner, right bank and the approach to the landing.
    [21.3, 6.1, 1.18], [25.8, -4.1, 1.35], [27.8, -6.9, 1.81], [29.7, -10.7, 2.43],
    [30, -14.8, 1.26], [22.3, -14.6, 1.32], [18.8, -19.7, 1.38],
    [14.5, -10.2, 1.07], [12.2, -13.9, 0.87], [8.8, -17.6, 1.43], [5.3, -17.4, 0.77],
    [0.5, -20.3, 1.26], [-2.5, -23.7, 0.82], [-9, -24.6, 1.33], [1.5, -34, 0.97],
  ];
  for (const [i, [u, v, h]] of beds.entries()) {
    const color = [jade, willow, willow, ginkgo, jade][i % 5];
    yield* thicket(leaves, lawn(u, v), h, color, low, 1390 + i, i % 7 === 1);
  }
  yield* trainedTree(wood, leaves, lawn(-25.4, 1.3), 0.94, -0.09, 124, low);
  yield* trainedTree(wood, leaves, lawn(27.1, -9.4), 1.07, 2.50, 197, low);
  yield* bambooGrove(wood, leaves, lawn(-20.5, 17.7), 1.02, 273, low);
  yield* bambooGrove(wood, leaves, lawn(31.8, 20.4), 0.91, 823, low);
  yield* oldPeach(wood, leaves, low);
  for (const [a, d, size, yaw, seed] of [
    [147, 1.31, 0.82, -0.28, 619], [-48, 0.54, 1.13, 0.43, 721], [18, 1.32, 0.88, -0.17, 1103],
  ]) {
    const angle = a * Math.PI / 180, r = bankRadius(angle) + d;
    yield* weepingBough(wood, leaves, {
      x: BANK.x + Math.cos(angle) * r, y: 69.9, z: BANK.z + Math.sin(angle) * r,
    }, size, angle + Math.PI + yaw, seed, low);
  }
  // Leaves reaching down from cracks at the water's edge. Keep broad
  // breaks where the section of eroded rock is exposed.
  const random = seededRandom(8721);
  for (const [a, d, h, width] of [
    [99, -0.61, 0.48, 1.1], [114, -1.54, 1.04, 1.36], [132, -1.2, 0.66, 1.21],
    [142, 0.22, 1.14, 1.74], [158, -0.54, 0.45, 1.15], [-125, -0.15, 0.47, 1.1],
    [-109, 0.05, 0.26, 1.72], [-59, -0.63, 0.81, 1.51], [-39, -1.22, 0.42, 1.33],
    [-20, -0.45, 0.64, 1.64], [-17, -0.15, 0.35, 1.29], [26, -0.52, 0.42, 1.28],
    [43, -0.64, 0.32, 1.17], [57, -0.24, 0.65, 1.07],
  ]) {
    const angle = a * Math.PI / 180, r = bankRadius(angle) + d;
    const p = { x: BANK.x + r * Math.cos(angle), z: BANK.z + r * Math.sin(angle), y: 69.82 + h };
    crown(leaves, p, width, width * 0.63, jade, low, random);
    for (let j = 0; j < (low ? 8 : 19); ++j) {
      const yaw = angle + Math.PI + 2.7 * (random() - 0.5);
      sprig(leaves, p, yaw, width * (0.49 + 0.65 * random()), h * (0.79 - 1.74 * random()),
        j % 3 ? 7 + j % 2 : 14, j % 4 ? willow : ginkgo, 0.87 + 0.41 * random(), 0.52, random);
    }
    yield;
  }
}

function* bankPlants(
  leaves: GardenMesh, paths: ReturnType<typeof walks>, id: Garden, low: boolean,
) {
  const mirror = id === "mirror";
  const center = mirror ? BANK : { x: 208.28, z: -1339.23 };
  const water = mirror ? 69.82 : 249.82;
  const count = mirror ? 134 : 64;
  const shape = seededRandom(8890), random = seededRandom(2894);
  for (let i = 0; i < count; ++i) {
    const a = (i + shape()) * TAU / count;
    // Clear the steps and the outflow from the waterfall.
    if (mirror ? (a > 1.14 && a < 1.63) : a > 4.93) continue;
    const cover = 0.67 * Math.sin(11 * a) + 0.49 * Math.sin(5 * a + 1.1);
    if (cover < -0.53) continue;
    const edge = mirror ? bankRadius(a) : 6.49 + 0.22 * Math.sin(2 * a) + 0.12 * Math.sin(5 * a);
    const d = (0.39 + shape() * 2.05) * (mirror ? 1 : 0.66);
    const size = 0.62 + 0.39 * cover + shape() * 0.54;
    const h = water + (d < 0.56 ? 0.01 : 0.16);
    const p = { x: center.x + Math.cos(a) * (edge + d), y: h, z: center.z + Math.sin(a) * (edge + d) };
    if (paths.inside(p.x, p.z) || (!mirror && p.x < 201.8 && p.z < -1338)) continue;
    const tint = [willow, jade, ginkgo, bamboo][i % 4];
    tuft(leaves, p, size, low ? 5 : 9, tint, random, i % 3 !== 1);
    if (cover > 0.21 && d > 0.86 && i % 2) {
      crown(leaves, p, 0.72 * size, 0.72 * size, tint, low, random);
    }
    if (cover > 0.15) {
      for (let j = 0; j < (low ? 3 : 7); ++j) {
        const yaw = a + Math.PI + random() * 1.52 - 0.76;
        sprig(leaves, p, yaw, size * (0.54 + 0.63 * random()), size * (0.09 + 0.31 * random()),
          14, jade, 0.71 + 0.51 * random(), 0.41, random);
      }
    }
    yield;
  }
}

function* vergePlants(leaves: GardenMesh, paths: ReturnType<typeof walks>, low: boolean) {
  const shape = seededRandom(9444), random = seededRandom(4912);
  for (const [a, b] of paths.edges) {
    const len = a.distanceTo(b);
    if (len < 3.5) continue;
    const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    for (let s = 0; s < len; s += 0.21 + shape() * 0.53) {
      const d = 0.22 + shape() * 0.55;
      const p = a.clone().lerp(b, s / len);
      p.x += nx * d;
      p.z += nz * d;
      p.y -= 0.074 + d * 0.105;
      const cover = 0.57 * Math.cos(p.x * 1.54 + p.z * 1.96) + 0.64 * Math.sin(p.z * 0.52 - p.x * 0.31);
      const size = 0.23 + 0.32 * shape() + 0.37 * cover;
      if (size < 0.31 || paths.inside(p.x, p.z)) continue;
      const tint = cover > 0.21 ? willow : ginkgo;
      tuft(leaves, p, size, low ? 3 : 5, tint, random, d > 0.48 && cover > 0.42);
      yield;
    }
  }
}

export function* planting(
  wood: GardenMesh, leaves: GardenMesh, paths: ReturnType<typeof walks>, id: Garden, low: boolean,
) {
  yield* vergePlants(leaves, paths, low);
  yield* bankPlants(leaves, paths, id, low);
  if (id === "mirror") yield* mirrorBeds(wood, leaves, low);
}
