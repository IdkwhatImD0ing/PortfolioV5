import { seededRandom } from "@/lib/sect/travel";
import type { GardenMesh, Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { stoneWalk } from "./stone-walk";

type Point = [number, number];
type Quad = [Point, Point, Point, Point];
type Random = () => number;

// Inside and outside mitres measured at the bridge landing. Preserve
// the cast shadows on all the railed spans beyond the first turn.
const ends: Quad = [
  [-89.006, -159.974], [-87.049, -160.980],
  [-90.625, -163.128], [-89.084, -164.943],
];

const pale: Tint = [0.754, 0.694, 0.615];
const warm: Tint = [0.542, 0.491, 0.427];
const base: Tint = [0.319, 0.282, 0.218];

function lerp(a: Point, b: Point, f: number): Point {
  return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])];
}

/** A split slab. Both the joint and a narrow highlight on the worn edge
 * come from a cut in the stone. The bevels stay a constant world size. */
function slab(
  mesh: GardenMesh, p: Quad, bottom: number, top: number, color: Tint, random: Random, bevel = 0.024, wet = 0,
) {
  const gain = 0.89 + 0.18 * random();
  const ring = (inset: number, height: number, shade: number, up: number) => {
    const first = mesh.count;
    for (let i = 0; i < 4; ++i) {
      const [x, z] = p[i], a = p[(i + 3) % 4], b = p[(i + 1) % 4];
      const da = 1 / Math.hypot(x - a[0], z - a[1]), db = 1 / Math.hypot(x - b[0], z - b[1]);
      const dx = (x - a[0]) * da + (x - b[0]) * db;
      const dz = (z - a[1]) * da + (z - b[1]) * db;
      mesh.vertex(x - dx * inset, height, z - dz * inset, color, gain * shade, dx, up, dz, wet);
    }
    return first;
  };
  const lower = ring(0.004, bottom, 0.34, 0);
  const shoulder = ring(0.004, top - bevel, 0.68, 0.32);
  const surface = ring(bevel, top, 1.02, 42);
  mesh.join(shoulder, lower, 4);
  mesh.join(surface, shoulder, 4);
  mesh.index.push(surface, surface + 1, surface + 2, surface, surface + 2, surface + 3);
}

/** The first span is over dry lawn. Retain the earth at its sides, with
 * two staggered courses carrying the deck from the stair to the pier. */
function abutment(mesh: GardenMesh, random: Random) {
  const at = (u: number, v: number): Point => [-95 + 0.889 * u - 0.457 * v, -185 - 0.457 * u - 0.889 * v];
  const area = (u: number, v: number, x: number, z: number): Quad => [at(u, v), at(x, v), at(x, z), at(u, z)];
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? -21.5 : -20.6;
    for (let k = 0; k < 2; ++k) {
      const outer = -5.01 + sign * (k ? 1.06 : 1.13);
      const inner = -5.01 + sign * 0.59;
      for (let v = -25.98; v < end; ) {
        let next = v + 0.78 + random() * 0.69;
        if (next > end - 0.31) next = end;
        slab(mesh, area(Math.min(inner, outer), v, Math.max(inner, outer), next),
          k ? 70.003 : 69.43, k ? 70.27 : 70.018, k ? warm : base, random, 0.027, 0.42);
        v = next;
      }
    }
    // Low, weathered cheeks between the stair and the higher rail.
    const u = -5.01 + sign * 0.97;
    for (let v = -25; v < end - 0.07; ) {
      const next = Math.min(end - 0.07, v + 1.27);
      slab(mesh, area(u - 0.124, v, u + 0.124, next), 70.531, 70.642, pale, random, 0.028);
      v = next;
    }
    for (let i = 0; i < 7; ++i) {
      const [x, z] = at(-5.01 + sign * (1.18 + 0.52 * random()), -25.3 + 3.15 * random());
      const long = 0.21 + random() * 0.39;
      limestone(mesh, { x, z, yaw: -1.94 + random() * 0.7, long, short: long * 0.74, top: long * 0.61 },
        69.94, true, random, 0.45);
    }
  }
  slab(mesh, area(-5.95, -25.99, -4.08, -25.31), 69.76, 70.134, warm, random);
  // A threshold at the turn ties the two overlapping paving strips together.
  for (let i = 0; i < 4; ++i) for (let j = 0; j < 3; ++j) {
    slab(mesh, area(-6.49 + j * 0.99, -30.54 + i * 0.78, -5.50 + j * 0.99, -29.76 + i * 0.78),
      70.103, 70.164, j === 1 ? pale : warm, random, 0.021);
  }
}

export function* bridgeLanding(mesh: GardenMesh, low: boolean) {
  const random = seededRandom(4339);
  abutment(mesh, random);
  yield* stoneWalk(mesh,low);
  yield;
  const [a, b, c, d] = ends;
  const rows = low ? 4 : 6;
  const at = (u: number, v: number) => lerp(lerp(a, b, u), lerp(c, d, u), v / rows);
  for (let i = 0; i < rows; i++) {
    const split = 0.42 + 0.17 * random();
    const marks = i % 3 === 0 ? [0, 1] : [0, split, 1];
    for (let k = 1; k < marks.length; ++k) {
      const l = marks[k - 1], r = marks[k];
      slab(mesh, [at(l, i), at(r, i), at(r, i + 1), at(l, i + 1)],
        70.525, 70.57 + 0.006 * random(), warm, random, 0.021);
    }
  }
}
