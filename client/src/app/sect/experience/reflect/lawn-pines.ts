import { BufferAttribute, Vector3, type Mesh, type Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { sprig } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { roots, stem } from "./garden-trees";

const regrow = new WeakSet<Object3D>();

type Cut = [start: number, length: number, vertex: number, count: number, x: number, y: number, z: number];

/** After pruning the low banks, two pines on the high lawn still have
 * solid, closed cushions with flat quads on top. The western tree is
 * three intersecting planes. Check all three source streams before
 * touching one. A different export keeps its own original trees. */
export function pruneLawnPines(root: Object3D) {
  const masks = new Map<string, { vertices: number; indices: number; cuts: Cut[] }>([
    ["trees.mesh.mirror", {
      vertices: 134108, indices: 182595,
      cuts: [[73644, 6000, 66125, 3784, -123.588, 69.654, -164.087], [85644, 6000, 73726, 3817, -57.044, 69.650, -179.078]],
    }],
    ["trees.needle.mirror", {
      vertices: 48400, indices: 72600,
      cuts: [[9600, 4800, 6400, 3200, -124.449, 73.873, -158.164], [19200, 15000, 12800, 10000, -54.758, 73.924, -172.477]],
    }],
    ["trees.cards.mirror", {
      vertices: 39084, indices: 58626, cuts: [[0, 18, 0, 12, -135.634, 69.172, -191.222]],
    }],
  ]);
  const ready: [Mesh, Cut[]][] = [];
  const v = new Vector3();
  root.traverse(obj => {
    const m = obj as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const target = masks.get(m.material.name);
    if (!target) return;
    const { index, attributes: { position } } = m.geometry;
    if (!index || index.count !== target.indices || position?.count !== target.vertices) return;
    for (const [start, length, first, count, x, y, z] of target.cuts) {
      v.fromBufferAttribute(position, first).applyMatrix4(m.matrixWorld);
      if (Math.abs(v.x - x) + Math.abs(v.y - y) + Math.abs(v.z - z) > 0.03) return;
      for (let j = start; j < start + length; ++j) {
        if (index.array[j] < first || index.array[j] >= first + count) return;
      }
    }
    ready.push([m, target.cuts]);
    masks.delete(m.material.name);
  });
  if (masks.size) return;
  for (const [m, cuts] of ready) {
    const a = m.geometry.index!.array;
    let at = 0, head = 0;
    for (const [start, length] of cuts) {
      a.copyWithin(at, head, start);
      at += start - head;
      head = start + length;
    }
    a.copyWithin(at, head);
    m.geometry.setIndex(new BufferAttribute(a.subarray(0, at + a.length - head), 1));
  }
  regrow.add(root);
}

const bark: Tint = [0.135, 0.077, 0.042];
const twig: Tint = [0.081, 0.062, 0.038];
const young: Tint = [0.154, 0.233, 0.078];
const pine: Tint = [0.088, 0.163, 0.057];
const old: Tint = [0.058, 0.115, 0.049];

// Root, original height, lean, turn of the stem and seed. The first
// three metres of each trunk follow the older tree's measured lean.
const grove = [
  [-131.28, -189.98, 12.04, 3.67, 1.94, 85],
  [-123.85, -164.56, 9.44, 2.58, 1.66, 219],
  [-57.37, -179.59, 10.20, 3.85, 1.41, 593],
];

export function* lawnPines(scenes: readonly Object3D[], wood: GardenMesh, leaves: GardenMesh, low: boolean) {
  if (!scenes.some(root => regrow.has(root))) return;
  for (const [x, z, height, lean, yaw, seed] of grove) {
    yield* trainedPine(wood, leaves, low, x, 69.93, z, height, lean, yaw, seed);
  }
}

export function* trainedPine(
  wood: GardenMesh, leaves: GardenMesh, low: boolean,
  x: number, y: number, z: number, height: number, lean: number, yaw: number, seed: number,
) {
  const form = seededRandom(seed), growth = seededRandom(seed + 51);
  const scale = height * 0.1, c = Math.cos(yaw), s = Math.sin(yaw);
  const turn = seed === 219 ? -1 : 1;
  const trunk = [
    [-0.04, -0.46, 0], [0, 0.38, 0], [0.145, 1.46, -0.21], [0.31, 2.57, -0.17],
    [0.52, 3.77, 0.13], [0.59, 4.71, 0.33], [0.82, 5.59, 0.16],
    [0.95, 6.64, -0.21], [0.91, 7.48, -0.08], [1.06, 8.36, 0.32], [1, 9.11, 0.46],
  ].map(([u, h, b]) => new Vector3(
    x + c * u * lean - s * b * turn, y + h * scale, z + s * u * lean + c * b * turn,
  ));
  stem(wood, trunk, [0.56, 0.39, 0.29, 0.254, 0.223, 0.187, 0.14, 0.12, 0.096, 0.058, 0.018].map(r => r * scale),
    bark, low ? 7 : 11, form);
  roots(wood, { x, y: y - 0.01, z }, 1.1 * scale, form);
  yield;
  const phase = 6.28 * form();
  for (let i = 0; i < 14; ++i) {
    const k = 3.88 + 0.45 * i;
    const age = 1 - i / 14;
    const base = trunk[Math.floor(k)].clone().lerp(trunk[Math.ceil(k)], k % 1);
    const a = phase + i * 2.39996 + (form() - 0.5) * 0.69;
    const reach = (i === 13 ? 0.28 : 0.92 + 1.69 * age) * scale * (0.61 + 0.78 * form());
    const end = base.clone().add(new Vector3(Math.cos(a) * reach, (0.31 + form() * 0.31) * scale, Math.sin(a) * reach));
    const elbow = base.clone().lerp(end, 0.38);
    elbow.y -= scale * (0.19 + age * 0.16);
    const rise = elbow.clone().lerp(end, 0.62);
    rise.x -= Math.sin(a) * 0.34;
    rise.z += Math.cos(a) * 0.34;
    stem(wood, [base, elbow, rise, end], [0.126, 0.094, 0.054, 0.016].map(r => r * scale * (0.61 + 0.49 * age)), twig, 5, form);
    for (let j = 0; j < 3; ++j) {
      const b = a + (j - 1) * (0.97 + form() * 0.67);
      const start = j === 1 ? rise : elbow.clone().lerp(rise, form());
      const len = (0.61 + 0.91 * form()) * scale;
      const tip = start.clone().add(new Vector3(Math.cos(b) * len, (0.23 + form() * 0.64) * scale, Math.sin(b) * len));
      const bend = start.clone().lerp(tip, 0.43);
      bend.y -= scale * 0.13;
      if (!low) stem(wood, [start, bend, tip], [0.041, 0.025, 0.008], twig, 4, form);
      // A fan of short candles. The exterior needles are younger and
      // warmer, with space for daylight between successive tiers.
      const count = low ? 12 : 24;
      for (let n = 0; n < count; ++n) {
        const t = (n + growth()) / count, v = b + n * 2.39996 + growth() * 0.39;
        const at = bend.clone().lerp(tip, t);
        const r = scale * (0.72 + 0.81 * growth()) * (0.61 + age * 0.24);
        const length = r * (0.37 + 0.78 * growth());
        const up = r * (0.14 + 0.56 * growth() + 0.21 * t);
        const tone = n % 7 === 2 ? young : n % 4 === 3 ? old : pine;
        sprig(leaves, at, v, length, up, 15, tone, (0.69 + growth() * 0.7) * (0.71 + 0.45 * t), 0.42, growth);
      }
    }
    yield;
  }
}
