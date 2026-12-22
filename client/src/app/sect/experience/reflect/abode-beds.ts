import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { azalea, bamboo, crown, jade, sprig, TAU, tuft, willow } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import type { walks } from "./garden-path";
import { limestone } from "./garden-stone";
import { stem } from "./garden-trees";
import { youngPeaches } from "./peach";

const ground = 249.93;
const culm: Tint = [0.264, 0.271, 0.073];
const blue: Tint = [0.056, 0.158, 0.094];
const fresh: Tint = [0.158, 0.258, 0.067];
const winter: Tint = [0.102, 0.155, 0.098];
const jasmine: Tint = [0.86, 0.76, 0.49];

/** An old bamboo clump spreads outwards from the darkest ground.
 * Central stems grow to full height. The young shoots lean out from
 * under them and the sprays turn down under their own weight. */
function* grove(
  wood: GardenMesh, leaves: GardenMesh, low: boolean,
  x: number, z: number, height: number, radius: number, seed: number,
) {
  const form = seededRandom(seed), branch = seededRandom(seed - 151), random = seededRandom(seed + 187);
  const count = low ? 12 : 19;
  for (let i = 0; i < count; ++i) {
    const a = i * 2.39996 + form() * 0.76;
    const outward = Math.sqrt(form()), r = radius * outward;
    const h = height * (0.74 + 0.39 * form()) * (1 - 0.47 * outward ** 4);
    const drift = height * outward * (0.11 + form() * 0.18);
    const c = Math.cos(a), s = Math.sin(a);
    const origin = new Vector3(x + c * r, ground - 0.12, z + s * r * 0.84);
    const axis: Vector3[] = [];
    const widths: number[] = [];
    const width = 0.024 + h * 0.0037;
    for (let j = 0; j <= 10; j++) {
      const t = j * 0.1;
      const q = drift * t * (0.41 + t * t * 0.52);
      axis.push(new Vector3(
        origin.x + c * q + (0.066 * t + 0.012) * (form() - 0.5),
        origin.y + h * t - drift * 0.29 * t ** 5,
        origin.z + s * q + 0.64 * t * t,
      ));
      widths.push(width * (1 - 0.88 * t * t));
    }
    stem(wood, axis, widths, culm, low ? 4 : 5, branch);
    for (let j = 4; j <= 10; j++) {
      if (j < 7 && branch() < 0.31) continue;
      const yaw = a + j * 2.4 + branch() * 0.94;
      const reach = (0.59 + branch() * 0.68) * h * (0.14 - 0.066 * (j / 10) ** 3);
      const tip = axis[j].clone().add(new Vector3(Math.cos(yaw) * reach, reach * 0.42, Math.sin(yaw) * reach));
      if (!low) stem(wood, [axis[j], tip], [0.017, 0.008], culm, 3, branch);
      const cards = low ? 4 : 6;
      for (let k = 0; k < cards; ++k) {
        const t = (k + 0.5) / cards;
        const start = axis[j].clone().lerp(tip, t);
        const b = yaw + (random() - 0.5) * 2.65;
        const length = (0.66 + 0.73 * random()) * (0.67 + 0.54 * t);
        const up = length * (0.71 + random() * 0.41 - 1.61 * t);
        const tint = j === 10 ? fresh : k % 3 ? jade : bamboo;
        sprig(leaves, start, b, length, up, 4 + k % 3, tint, (0.46 + j * 0.063) * (0.8 + 0.41 * random()), 0.74, random, 0.54);
      }
    }
    yield;
  }
}

// Shoulder of the mountain, then the path to the moon gate, then the
// lower blossom walk. Each group splits into smaller scattered offsets.
const beds = [
  [155.4, -1363.8, 1.36], [158.9, -1363.3, 2.2], [162.7, -1365.1, 2.4], [166.1, -1365.8, 2.9],
  [169.1, -1364.1, 1.8], [170.9, -1366.8, 2.4], [174.5, -1366, 1.6], [179.3, -1365.5, 2.6],
  [181.6, -1365.7, 1.9], [183.7, -1363.1, 1.47], [185.6, -1359.3, 1.79],
  [181.8, -1358.2, 1.17], [178.2, -1356.4, 1.35], [176.7, -1358.7, 0.82], [174.4, -1357.1, 1.13],
  [171.2, -1357.7, 1.39], [168.6, -1358.7, 2.12], [166.2, -1358.5, 1.36], [163.6, -1357.5, 0.82],
  [151.2, -1358.8, 0.95], [154.7, -1355.4, 1.62], [156.1, -1351.8, 2.63], [158.3, -1348.9, 1.9],
  [158.6, -1345.1, 1.34], [155.2, -1347.9, 1.87], [160.2, -1346.7, 1.26], [161.8, -1343.6, 0.91],
  [165.4, -1338.6, 1.27], [163.1, -1336.9, 1.02], [164.5, -1335.3, 0.88], [161.6, -1334.1, 0.97],
  [159.1, -1331.2, 1.91], [154.6, -1323.5, 1.68], [152.6, -1321.8, 1.11], [151.5, -1319.2, 0.9],
  [168.3, -1315.1, 1.16], [167.3, -1317.2, 0.74], [170.1, -1315.4, 1.19], [175.4, -1312.9, 1.41],
  [186.6, -1315.6, 0.78], [189.6, -1315.4, 1.34], [191.9, -1316.4, 1.36], [193.7, -1313.8, 1.49],
  [205.2, -1328.8, 1.01], [209.0, -1328.7, 1.24], [212.7, -1329.3, 1.04], [215.7, -1331.1, 1.78],
  [215.9, -1327.3, 1.14], [214.2, -1323.1, 1.62], [212.4, -1318.4, 2.14], [209.2, -1318.3, 1.32],
  [210.7, -1315.4, 1.78], [203.5, -1299.3, 1.41], [201.3, -1296.1, 1.44],
  [198.7, -1334.8, 0.88], [200.2, -1333.4, 1.34], [201.6, -1331.3, 0.72],
  [195.2, -1347.7, 1.06], [198.3, -1347.4, 1.45], [200.1, -1347.2, 1.81],
];

export function* abodeBeds(
  wood: GardenMesh, leaves: GardenMesh, paths: ReturnType<typeof walks>, low: boolean,
) {
  yield* youngPeaches(wood, leaves, low);
  for (const [x, z, height, radius, seed] of [
    [168.9, -1366.9, 12.8, 2.63, 651], [158.2, -1347.1, 8.92, 2.08, 416],
    [180.2, -1368.1, 8.63, 1.64, 212], [211.9, -1317.4, 11.3, 2.51, 86], [201.7, -1297.2, 8.1, 1.94, 310],
  ]) {
    yield* grove(wood, leaves, low, x, z, height, radius, seed);
  }
  const placement = seededRandom(918), growth = seededRandom(514), stones = seededRandom(318);
  for (const [i, [x, z, size]] of beds.entries()) {
    const count = size > 1.8 ? 5 : 3;
    const a = placement() * TAU;
    const tint = [blue, jade, willow, winter, jade][i % 5];
    for (let j = 0; j < count; ++j) {
      const angle = a + 2.4 * j;
      const d = size * j / count;
      const p = { x: x + Math.cos(angle) * d, y: ground - 0.03, z: z + Math.sin(angle) * d };
      const h = size * (1 - j / count * 0.48) * (0.83 + 0.36 * placement());
      if (paths.inside(p.x, p.z)) continue;
      const flower = j % 2 ? undefined : i % 9 === 2 ? azalea : i % 11 === 1 ? jasmine : undefined;
      crown(leaves, p, h * 0.89, h, j % 3 ? tint : jade, low, growth, flower, j === 2);
      if (j > 0 && (j + i) % 3 === 2) tuft(leaves, p, h * 1.41, low ? 6 : 11, fresh, growth, true);
      yield;
    }
    if (i % 4 === 1 && size > 1.1) {
      const reach = size * 0.73;
      const u = x + reach * Math.cos(a), v = z + reach * Math.sin(a);
      if (paths.inside(u, v)) continue;
      limestone(wood, {
        x: u, z: v, long: size * 0.71, short: size * 0.47, top: size * (0.61 + stones() * 0.48), yaw: a,
      }, ground - 0.12, low, stones, 0.63);
      yield;
    }
  }
}
