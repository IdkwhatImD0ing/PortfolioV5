import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { bamboo, crown, ginkgo, jade, plum, sprig, TAU, willow, type Random, type Root } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";

const bark: Tint = [0.093, 0.058, 0.034];
const limb: Tint = [0.061, 0.044, 0.029];
const spring: Tint = [0.201, 0.187, 0.048];
const auburn: Tint = [0.294, 0.096, 0.034];

/** Keep the same section through a crook and follow its tangent at each
 * bend. Vary both the radius and the brightness along the bark ridges. */
export function stem(
  wood: GardenMesh, points: Vector3[], widths: number[], tint: Tint, sides: number, random: Random,
) {
  const axis = new Vector3(), side = new Vector3(), up = new Vector3(), n = new Vector3();
  const phase = random() * TAU;
  for (const [k, p] of points.entries()) {
    axis.subVectors(points[Math.min(k + 1, points.length - 1)], points[Math.max(k - 1, 0)]).normalize();
    if (k === 0) side.set(0, Math.abs(axis.y) > 0.88 ? 0 : 1, Math.abs(axis.y) > 0.88 ? 1 : 0).cross(axis).normalize();
    else side.addScaledVector(axis, -side.dot(axis)).normalize();
    up.crossVectors(side, axis);
    const first = wood.count;
    for (let i = 0; i < sides; ++i) {
      const angle = phase + TAU * i / sides + 0.15 * k;
      n.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
      const ridge = sides >= 8 && i % 3 === 1;
      const r = widths[k] * (ridge ? 0.85 : 0.91 + random() * 0.21);
      const light = (ridge ? 0.64 : 0.87 + random() * 0.44) * (k === 0 ? 0.58 : 1);
      wood.vertex(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r, tint, light, n.x, n.y, n.z);
    }
    if (k) wood.join(first - sides, first, sides);
  }
}

/** Curving buttress roots, their tips buried in the soil. */
export function roots(wood: GardenMesh, p: Root, scale: number, random: Random) {
  for (let i = 0; i < 9; ++i) {
    const a = i * 2.39996 + 0.52 * random();
    const length = scale * (1.12 + 2.18 * random());
    const toe = (t: number, y: number) => new Vector3(
      p.x + length * t * Math.cos(a + t * 0.36), p.y + y * scale,
      p.z + length * t * Math.sin(a + t * 0.36),
    );
    stem(wood, [
      toe(0.07, 0.83), toe(0.23, 0.37), toe(0.52, 0.14), toe(0.69, 0.12), toe(1, -0.32),
    ], [0.26, 0.25, 0.16, 0.087, 0.041].map(r => r * scale), bark, 7, random);
  }
}

/** A small trained broadleaf, planted clear of the route and the ring. */
export function* trainedTree(
  wood: GardenMesh, foliage: GardenMesh, p: Root, scale: number, yaw: number, seed: number, low: boolean,
) {
  const random = seededRandom(seed), growth = seededRandom(seed + 132);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (a: number, h: number, b: number) =>
    new Vector3(p.x + (a * c - b * s) * scale, p.y + h * scale, p.z + (a * s + b * c) * scale);
  const main = [
    at(0, -0.44, 0), at(0, 0.22, 0), at(0.21, 0.77, 0.04), at(0.14, 1.41, 0.09),
    at(0.63, 2.11, 0.19), at(1.02, 2.36, 0.24), at(1.16, 2.84, 0.11), at(1.69, 3.84, -0.03),
  ];
  stem(wood, main, [0.4, 0.29, 0.23, 0.19, 0.16, 0.12, 0.094, 0.054].map(r => r * scale), bark, low ? 8 : 13, random);
  roots(wood, p, 0.74 * scale, random);
  const tint = seed % 2 ? willow : jade;
  for (const [i, arc] of [
    [2, 1.23, 1.83, -0.77, 2.5, 1.98, -1.51], [3, -0.62, 2.42, -0.1, -1.66, 2.63, -0.41],
    [4, 1.56, 2.32, 1.2, 2.27, 2.23, 1.84], [4, 0.24, 3.19, 0.74, -0.51, 3.58, 0.93],
    [5, 2.36, 2.94, 0.58, 3.42, 2.98, 0.61], [6, 0.84, 3.7, -0.71, 0.69, 4.49, -1.12],
    [6, 1.13, 3.86, 0.8, 1.76, 4.81, 1.17], [7, 2.12, 4.03, -0.12, 2.45, 4.23, -0.21],
  ].entries()) {
    const [k, a, b, d, e, f, g] = arc;
    const mid = at(a, b, d);
    const end = at(e, f + random() * 0.28, g);
    const base = main[k];
    stem(wood, [base, mid.clone().lerp(base, 0.45).addScalar(-0.07), mid, end],
      [0.12, 0.092, 0.067, 0.028].map(r => r * scale), limb, 6, random);
    for (let j = 0; j < 4; ++j) {
      const a = yaw + random() * TAU;
      const start = mid.clone().lerp(end, 0.47 + random() * 0.52);
      const shoot = start.clone().add(new Vector3(Math.cos(a), 0.26 + 0.69 * random(), Math.sin(a)).multiplyScalar((0.42 + random() * 0.84) * scale));
      const bend = start.clone().lerp(shoot, 0.44);
      bend.y += 0.24 * scale;
      stem(wood, [start, bend, shoot], [0.039 * scale, 0.027 * scale, 0.009 * scale], limb, 4, random);
      const color = i > 4 && j === 3 ? ginkgo : i === 0 && j === 1 ? spring : tint;
      crown(foliage, shoot, (0.72 + 0.51 * random()) * scale, (0.49 + 0.49 * random()) * scale,
        color, low, growth, undefined, i % 3 === 1);
      yield;
    }
  }
}

/** A low, spreading limb over the water. Each spray hangs from a fork,
 * with the lower tips of the willow caught in the current. */
export function* weepingBough(
  wood: GardenMesh, foliage: GardenMesh, p: Root, scale: number, yaw: number, seed: number, low: boolean,
) {
  const branch = seededRandom(seed), growth = seededRandom(seed + 211);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u: number, h: number, v: number) => new Vector3(
    p.x + scale * (u * c - v * s), p.y + h * scale, p.z + scale * (u * s + v * c),
  );
  const trunk = [
    at(0, -0.33, 0), at(0.14, 0.67, -0.08), at(0.49, 1.38, 0.04),
    at(1.23, 1.82, -0.19), at(1.84, 1.93, -0.32), at(2.79, 2.12, 0.14),
  ];
  stem(wood, trunk, [0.24, 0.17, 0.12, 0.097, 0.068, 0.035].map(r => r * scale), bark, 8, branch);
  roots(wood, p, scale * 0.55, branch);
  for (let i = 0; i < 9; ++i) {
    const k = 1 + Math.floor(i * 0.5);
    const u = 0.91 + i * 0.35 + branch() * 0.67;
    const v = (i % 2 ? 1 : -1) * (0.42 + branch() * 1.73);
    const h = 1.61 + (9 - i) * 0.09 - 0.95 * branch();
    const elbow = at(u - 0.53, h + 0.24, v * 0.64);
    const tip = at(u, h, v);
    stem(wood, [trunk[k], elbow, tip], [0.079, 0.042, 0.018].map(r => r * scale), limb, 5, branch);
    const tone = i % 4 === 1 ? jade : i % 5 ? willow : spring;
    crown(foliage, elbow, scale * (0.67 + 0.68 * branch()), scale * (0.39 + 0.64 * branch()), tone, low, growth, undefined, true);
    for (let j = 0; j < (low ? 3 : 6); ++j) {
      const start = elbow.clone().lerp(tip, growth());
      const a = yaw + growth() * 2.59 - 1.29;
      const span = scale * (0.22 + growth() * 0.64);
      const drop = Math.max(0.1, Math.min(start.y - 69.84, scale * (0.44 + 1.04 * growth())));
      const end = start.clone().add(new Vector3(Math.cos(a) * span, -drop, Math.sin(a) * span));
      const crook = end.clone().lerp(start, 0.32);
      crook.y += 0.46 * drop;
      if (!low) stem(wood, [start, crook, end], [0.014, 0.009, 0.003], limb, 3, growth);
      for (let t = 0; t < 5; t++) {
        const f = t * 0.2, q = f < 0.34 ? start.clone().lerp(crook, f / 0.34) : crook.clone().lerp(end, (f - 0.34) / 0.66);
        const reach = (0.32 + 0.43 * growth()) * scale;
        sprig(foliage, q, a + (t % 2 ? 1 : -1) * growth(), reach * (1 - f), -reach * (0.24 + f),
          4 + t % 3, tone, 0.94 + 0.41 * growth(), 0.34 + 0.35 * f, growth);
      }
    }
    yield;
  }
}

/** The old flowering peach already has a moving crown. Extend its root
 * flare and grow flowering spurs from the existing bifurcation, with a
 * real branch under the petal's take-off point. */
export function* oldPeach(wood: GardenMesh, leaves: GardenMesh, low: boolean) {
  const random = seededRandom(1369), petals = seededRandom(982);
  roots(wood, { x: -89.15, y: 69.93, z: -220.61 }, 1.1, random);
  const forks = [
    [[-89.18, 71.42, -220.32], [-89.38, 72.66, -219.76], [-88.87, 73.7, -219.22],
      [-89.34, 74.82, -218.35], [-88.88, 75.74, -217.89], [-89.26, 76.54, -217.27]],
    [[-89.71, 72.2, -220.44], [-90.32, 72.94, -219.69], [-91.55, 73.61, -218.66],
      [-92.19, 74.93, -217.81], [-93.66, 76.25, -216.04], [-94.4, 77.7, -215.6]],
    [[-90.49, 72.78, -220.73], [-91.7, 73.32, -219.65], [-92.23, 73.05, -218.14],
      [-93.55, 72.99, -217.63], [-94.81, 72.78, -216.26], [-96.78, 73.14, -215.39]],
    [[-88.33, 72.62, -220.47], [-87.54, 73.69, -220.74], [-85.98, 74.31, -220.46],
      [-85.27, 74.63, -219.54], [-83.81, 74.5, -219.04], [-82.88, 74.91, -219.11]],
  ];
  for (const points of forks) {
    const branch = points.map(([x, y, z]) => new Vector3(x, y, z));
    stem(wood, branch, [0.184, 0.16, 0.125, 0.091, 0.068, 0.026], bark, 8, random);
    for (let k = 2; k < branch.length; ++k) {
      const p = branch[k], a = TAU * random();
      const end = p.clone().add(new Vector3(Math.cos(a), 0.64 + 0.66 * random(), Math.sin(a)));
      const bend = p.clone().lerp(end, 0.38);
      bend.x += 0.21;
      stem(wood, [p, bend, end], [0.069, 0.046, 0.015], bark, 5, random);
      for (let i = 0; i < (low ? 9 : 19); ++i) {
        const tip = i < 4 ? p : end;
        const dark = i % 7 === 1;
        sprig(leaves, tip, i * 2.4 + a, 0.41 + petals() * 0.77, 0.18 + petals() * 0.82,
          12 + (i & 1), dark ? auburn : plum, 0.66 + 0.76 * petals(), 0.98, petals);
      }
      yield;
    }
  }
}

/** Slender canes on the lee side of a stone. */
export function* bambooGrove(
  wood: GardenMesh, leaves: GardenMesh, origin: Root, scale: number, seed: number, low: boolean,
) {
  const random = seededRandom(seed), growth = seededRandom(seed - 63);
  const stemTint: Tint = [0.143, 0.164, 0.048];
  for (let k = 0; k < (low ? 11 : 19); ++k) {
    const theta = random() * TAU;
    const h = (2.71 + 3.88 * random()) * scale;
    const radius = (0.21 + random() * 1.69) * scale;
    const foot = new Vector3(origin.x + Math.cos(theta) * radius, origin.y - 0.36, origin.z + Math.sin(theta) * radius);
    const slope = new Vector3(Math.cos(theta), 0, Math.sin(theta)).multiplyScalar((0.072 + 0.33 * random()) * h);
    const at = (t: number) => foot.clone().addScaledVector(slope, t * t).add(new Vector3(0, h * t, 0));
    const points = Array.from({ length: 7 }, (_, i) => at(i / 6));
    stem(wood, points, points.map((_, i) => scale * (0.046 - 0.005 * i)), stemTint, 5, random);
    for (let j = 3; j <= 6; j++) {
      const p = points[j];
      for (let i = 0; i < (low ? 3 : 5); i++) {
        const a = theta + 2.4 * i + 0.71 * j;
        const reach = scale * (0.62 + 0.74 * growth());
        sprig(leaves, p, a, reach, reach * (0.26 + 0.47 * growth()), 4 + i % 3, bamboo, 0.63 + 0.103 * j, 0.87, growth);
      }
    }
    yield;
  }
}
