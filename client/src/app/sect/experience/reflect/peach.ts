import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { jade, sprig, TAU, type Random } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { roots, stem } from "./garden-trees";

const bark: Tint = [0.144, 0.073, 0.044];
const twig: Tint = [0.129, 0.057, 0.034];
const bud: Tint = [0.621, 0.159, 0.192];
const rose: Tint = [1.18, 0.521, 0.468];
const open: Tint = [1.41, 0.821, 0.721];
const shell: Tint = [1.23, 0.629, 0.471];

// The old flowering tree next to the stair. Its four scaffolds break
// above the same low fork. Trace the axes to the measured tips before
// varying the pitch and spread in the younger trees. Each row starts
// on an earlier branch (the main trunk is 0), at the given station.
const boughs = [
  [0, 3, 1.02, 2.14, -0.05, 2.18, 2.56, 0.34, 3.40, 2.46, 0.02, 4.74, 2.74, -0.49, 6.9, 3.25, -0.72],
  [0, 4, -0.67, 2.48, 0.13, -1.41, 3.07, 0.08, -1.82, 3.74, 0.31, -3.01, 4.62, 0.35, -4.56, 5.60, 0.14],
  [0, 4, 0.21, 2.68, -0.91, 0.18, 3.27, -1.69, 0.42, 3.77, -3.05, 0.06, 4.34, -4.47, 0.29, 4.87, -5.81],
  [0, 4, 0.03, 2.63, 0.71, -0.01, 3.21, 1.47, 0.36, 3.78, 2.41, -0.22, 4.92, 3.29, -0.36, 5.47, 4.75],
  [1, 3, 4.11, 3.35, 0.31, 4.93, 4.18, 0.14, 5.51, 4.69, 0.37, 5.72, 5.64, 0.22],
  [1, 2, 2.58, 3.18, 0.68, 3.07, 3.79, 1.76, 3.99, 4.10, 2.31],
  [2, 3, -2.43, 4.09, 0.87, -3.09, 5.09, 1.48, -3.35, 6.29, 2.08, -3.96, 6.90, 2.49],
  [2, 2, -1.73, 3.94, -0.63, -2.61, 4.69, -1.02, -3.23, 4.89, -2.01],
  [3, 2, -0.38, 4.40, -2.24, -0.16, 5.02, -2.73, -0.99, 5.91, -3.12],
  [3, 3, 0.81, 4.01, -3.71, 1.82, 4.29, -4.51, 2.12, 4.73, -5.26],
  [4, 2, 0.53, 3.34, 2.77, 0.91, 3.54, 4.07, 1.45, 4.19, 5.39],
  [4, 3, -0.42, 4.81, 2.26, -0.63, 5.58, 2.78, -1.22, 6.31, 3.03, -1.47, 6.95, 3.83],
  [2, 2, -1.08, 4.12, 0.41, -0.79, 4.65, 0.27, -0.32, 5.47, 1.02, -0.73, 6.14, 0.81],
];

/** Blossom buds are carried along last year's growth, the largest
 * flowers alternating with pairs of folded, darker tips. A few shoots
 * have started to put out narrow leaves. */
function bloom(
  petals: GardenMesh, points: Vector3[], scale: number, tone: Tint, light: number,
  sprays: number, random: Random,
) {
  const a = TAU * random();
  for (let i = 0; i < sprays; i++) {
    const t = (i + random()) / sprays, k = t * (points.length - 1), j = Math.floor(k);
    const p = points[j].clone().lerp(points[j + 1], k - j);
    const b = a + i * 2.39996 + 0.34 * random();
    const r = scale * (0.38 + 0.61 * random()) * (1.09 - 0.27 * t);
    const length = r * (0.58 + 0.51 * random());
    const rise = r * (0.09 + 0.89 * random() + t * 0.15 - (i % 5 ? 0 : 0.67));
    const green = i % 13 === 2;
    const tint = green ? jade : i % 8 === 5 ? bud : random() > 0.71 ? open : tone;
    const gain = light * (0.71 + 0.74 * random()) * (0.79 + 0.36 * t);
    sprig(petals, p, b, length, rise, green ? 5 : 12 + (i & 1), tint, gain, 0.78, random, green ? 0.49 : 0.93);
  }
}

function* peach(
  wood: GardenMesh, petals: GardenMesh, low: boolean,
  x: number, z: number, scale: number, yaw: number, seed: number, tone: Tint, base = 249.925,
) {
  const hero = seed === 41, form = seededRandom(seed), random = seededRandom(seed + 13);
  const growing = seededRandom(seed + 510);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lean = hero ? 0 : 1.94 * form() - 0.97;
  const twist = hero ? 0 : 0.27 * form() - 0.135;
  const height = hero ? 1 : 0.86 + 0.34 * form();
  const at = (u: number, h: number, v: number) => {
    const bend = (h - 2) * (v * twist + lean * 0.32);
    const a = u + (h > 2 ? bend : 0);
    return new Vector3(x + (c * a - s * v) * scale, base + h * scale * height, z + (s * a + c * v) * scale);
  };
  const trunk = [
    at(0, -0.32, 0), at(0.07, 0.37, 0.08), at(0.12, 1.08, -0.08),
    at(-0.05, 1.63, -0.24), at(0.14, 2.07, -0.18),
  ];
  stem(wood, trunk, [0.56, 0.35, 0.30, 0.31, 0.25].map(r => r * scale), bark, low ? 8 : 13, random);
  roots(wood, at(0.04, -0.05, 0.04), 0.77 * scale, random);
  const limbs = [trunk];
  for (const [index, [parent, k, ...coords]] of boughs.entries()) {
    const arm = [limbs[parent][k]];
    const rise = hero ? 0 : (form() - 0.5) * 1.45;
    const spread = hero ? 1 : 0.77 + form() * 0.47;
    for (let i = 0; i < coords.length; i += 3) {
      const f = (i + 3) / coords.length;
      const p = at(coords[i], coords[i + 1] + rise * f, coords[i + 2]);
      arm.push(p.lerp(arm[0], (1 - spread) * f));
    }
    limbs.push(arm);
    if (!hero && index > 4 && form() < 0.15) continue;
    const radius = scale * (parent ? 0.112 : 0.219);
    const widths = arm.map((_, j) => radius * (1 - 0.89 * j / (arm.length - 1)));
    stem(wood, arm, widths, bark, parent || low ? 6 : 9, random);
    // Dense shoots on top, room to see through to the sky at the fork.
    const sprays = hero ? 6 : 5;
    for (let j = 0; j < sprays; j++) {
      const t = (j + 0.33 * form()) / sprays;
      const u = ((parent ? 0.34 : 0.47) + (parent ? 0.65 : 0.52) * t) * (arm.length - 1);
      const base = arm[Math.floor(u)].clone().lerp(arm[Math.ceil(u)], u % 1);
      const a = yaw + form() * 0.97 + j * 2.4 + index;
      const run = (0.41 + 1.24 * form()) * scale;
      const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
      const tip = base.clone().addScaledVector(dir, run);
      tip.y += scale * (0.32 + form() * 0.98 - t * 0.21 - (j % 4 === 2 ? 0.93 : 0));
      if (hero) tip.y = Math.min(tip.y, 257.16);
      const elbow = base.clone().lerp(tip, 0.39);
      elbow.y -= scale * 0.14;
      elbow.z += scale * 0.16;
      const fork = elbow.clone().lerp(tip, 0.57);
      fork.x += scale * 0.14;
      const twigPoints = [base, elbow, fork, tip];
      stem(wood, twigPoints, [0.047, 0.031, 0.022, 0.009].map(r => r * scale), twig, 4, random);
      const gain = (0.61 + 0.47 * form()) * (0.58 + 0.84 * t);
      const size = Math.max(0.71, scale);
      bloom(petals, twigPoints, size, tone, gain, low ? 11 : hero ? 23 : 18, growing);
      if (j % 2) {
        const end = fork.clone().addScaledVector(dir, -0.34 * scale);
        end.y += scale * (0.45 + form() * 0.61);
        if (hero) end.y = Math.min(end.y, 257.16);
        end.z += scale * 0.31;
        if (!low) stem(wood, [fork, end], [0.022 * scale, 0.008 * scale], twig, 3, random);
        bloom(petals, [fork, end], size * 0.72, tone, gain, low ? 4 : 9, growing);
      }
    }
    yield;
  }
}

export function* floweringTree(wood: GardenMesh, leaves: GardenMesh, low: boolean) {
  yield* peach(wood, leaves, low, 175.71, -1357.52, 1, 0, 41, rose);
}

export function* youngPeaches(wood: GardenMesh, leaves: GardenMesh, low: boolean) {
  yield* peach(wood, leaves, low, 190.87, -1316.91, 0.74, 2.65, 302, shell);
  yield* peach(wood, leaves, low, 167.23, -1315.80, 0.69, 4.23, 312, rose);
  yield* peach(wood, leaves, low, 212.03, -1329.20, 0.72, 3.65, 166, rose);
  yield* peach(wood, leaves, low, 154.07, -1321.77, 0.58, 0.41, 3874, open);
  yield* peach(wood, leaves, low, 165.17, -1336.29, 0.66, -1.41, 441, shell);
}

export function* libraryPlums(wood: GardenMesh, leaves: GardenMesh, low: boolean) {
  yield* peach(wood,leaves,low,89.69,-781.99,.81,.51,674,open,164.63);
  yield* peach(wood,leaves,low,94.28,-759.87,.84,-.85,381,rose,164.87);
}
