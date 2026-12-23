import type * as Layout from "../../scene/layout";

/** How height.bin lies (gzip or plain): rows along x, u16, metres = value * step + base; twice: first stretch, later flight. */
export const HEIGHTS = { size: 1000, texel: 2, x: -980, z: -1750, step: 0.02, base: -300 } as const;

// Whole-number hash, so every machine builds the same rock.
function hash(x: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 974711);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, z: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - i);
  const v = s(z - j);
  const a = hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u;
  const b = hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u;
  return a * (1 - v) + b * v;
}
const fbm = (x: number, z: number, seed: number) => noise(x, z, seed) * 0.55 + noise(x * 2.1, z * 2.1, seed + 1) * 0.28 + noise(x * 4.3, z * 4.3, seed + 2) * 0.17;

function along(keys: readonly (readonly [number, number])[], x: number): number {
  const up = keys[0][0] < keys[keys.length - 1][0];
  const list = up ? keys : [...keys].reverse();
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    if (x <= b[0]) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  }
  return list[list.length - 1][1];
}

/** Rock as the layout describes it, for when the real height map is not there yet. Top surface, metres. */
export function standInHeight({ COURT, NEEDLE, PEAKS, POUR_RIDGE, STAIR, TERRACE }: typeof Layout, x: number, z: number): number {
  let h: number = HEIGHTS.base;
  const rough = fbm(x * 0.06, z * 0.06, 3) - 0.5;
  const fine = fbm(x * 0.21, z * 0.21, 9) - 0.5;
  for (const p of PEAKS) {
    const d = Math.hypot(x - p.at[0], z - p.at[1]) / p.radius + rough * 0.7 + fine * 0.22;
    if (d > 2.6) continue;
    const wall = Math.max(0, d - 0.62);
    h = Math.max(h, p.top - d * d * 14 + fine * 9 - Math.min(wall * 3.4, 1.2 + wall * 0.9) * (p.top - p.foot) * 0.62);
  }
  const shelf = (out: number, y: number, slope: number) => {
    const o = out + rough * 9 + fine * 4;
    h = Math.max(h, out <= 0 ? y : y - Math.max(0, o) * slope - Math.min(3, out * 0.6));
  };
  const dx = Math.max(COURT.x[0] - x, x - COURT.x[1]);
  const dz = Math.max(COURT.z[0] - z, z - COURT.z[1]);
  shelf(Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0), COURT.y, 3.2);
  if (z > 44 && z < 146) shelf(Math.abs(x) - STAIR.halfWidth, along(STAIR.profile, z), 2.4);
  shelf(Math.hypot(x - TERRACE.center[0], z - TERRACE.center[2]) - TERRACE.radius, TERRACE.center[1], 3.6);
  shelf(Math.hypot(x - NEEDLE.top[0], z - NEEDLE.top[2]) - NEEDLE.radius, NEEDLE.top[1], 6);
  const first = POUR_RIDGE[0];
  const last = POUR_RIDGE[POUR_RIDGE.length - 1];
  if (x > first[0] - 14 && x < last[0] + 16) {
    const line = along(POUR_RIDGE.map((p) => [p[0], p[2]] as const), x);
    const crest = along(POUR_RIDGE.map((p) => [p[0], p[1]] as const), x);
    const d = (z - line) * 0.91 + rough * 7;
    h = Math.max(h, crest + fine * 3.5 - Math.max(0, Math.abs(d) - 3) * (d > 0 ? 1.7 : 1.2) - Math.max(0, first[0] - x, x - last[0]) * 1.5);
  }
  return h;
}

/** The whole map in metres. The layout is handed in so that node can run this file as it is. */
export function standInHeights(layout: typeof Layout): Float32Array<ArrayBuffer> {
  const n = HEIGHTS.size;
  const out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = standInHeight(layout, HEIGHTS.x + (i + 0.5) * HEIGHTS.texel, HEIGHTS.z + (j + 0.5) * HEIGHTS.texel);
  return out;
}
