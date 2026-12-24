import type { Vec3 } from "../gpu/math";
import { CLOUD_BOX } from "../wgsl/air/reach";
import { CLOUDS, SEA_CLIMB, SEA_KEYS, SEA_SHAPE, seaCap, POUR_RIDGE } from "./layout";

/**
 * How high the sea of cloud stands, on the page's side: the same sums as CLOUD_PLACE in wgsl/air/clouds.ts, with its slow
 * heave and without its lumps, so that the pointer finds the very cloud it is over. Change both together.
 */
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The cloud's noise (CLOUD_NOISE), one place at a time.
const out = [0, 0, 0];
function cell(i: number, j: number, k: number, n: number, seed: number) {
  let [x, y, z] = [i, j, k].map((v) => (Math.imul((((v % n) + n) % n) + seed, 1664525) + 1013904223) >>> 0);
  for (let round = 0; ; round++) {
    x = (x + Math.imul(y, z)) >>> 0;
    y = (y + Math.imul(z, x)) >>> 0;
    z = (z + Math.imul(x, y)) >>> 0;
    if (round) break;
    [x, y, z] = [x, y, z].map((v) => (v ^ (v >>> 16)) >>> 0);
  }
  out[0] = (x >>> 8) / 16777216;
  out[1] = (y >>> 8) / 16777216;
  out[2] = (z >>> 8) / 16777216;
  return out;
}
function puffs(p: Vec3, n: number, seed: number): number {
  const i = p.map((v) => Math.floor(v * n));
  let d = 9;
  for (let z = -1; z <= 1; z++)
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const c = cell(i[0] + x, i[1] + y, i[2] + z, n, seed);
        d = Math.min(d, (p[0] * n - i[0] - x - c[0]) ** 2 + (p[1] * n - i[1] - y - c[1]) ** 2 + (p[2] * n - i[2] - z - c[2]) ** 2);
      }
  return 1 - Math.min(1, d);
}
function waves(p: Vec3, n: number, seed: number): number {
  const i = p.map((v) => Math.floor(v * n));
  const f = p.map((v, k) => v * n - i[k]);
  const u = f.map((v) => v * v * v * (v * (v * 6 - 15) + 10));
  let sum = 0;
  for (let k = 0; k < 8; k++) {
    const o = [k & 1, (k >> 1) & 1, k >> 2];
    const c = cell(i[0] + o[0], i[1] + o[1], i[2] + o[2], n, seed);
    const slope = o.reduce((s, v, a) => s + (c[a] * 2 - 1) * (f[a] - v), 0);
    sum += slope * o.reduce((s, v, a) => s * (v ? u[a] : 1 - u[a]), 1);
  }
  return sum;
}
/** The noise's third channel: a smooth field around 0.5. */
const smoothSum = (p: Vec3) => (waves(p, 4, 71) + waves(p, 8, 83) * 0.5 + waves(p, 16, 97) * 0.25 + waves(p, 32, 101) * 0.125) * 0.72 + 0.5;
/** Its first: heaps. */
const heaps = (p: Vec3) => (puffs(p, 4, 11) * 0.6 + puffs(p, 8, 23) * 0.27 + puffs(p, 16, 37) * 0.13 - 0.62) * 1.25 + 0.5;
export const swell = (x: number, z: number) =>
  (smoothSum([x / 2600, z / 2600, 0.21]) - 0.5) * 34 + (smoothSum([z / 760 + 0.4, x / 760 + 0.4, 0.77]) - 0.5) * 15 + (heaps([x / 1150 + 0.13, z / 1150 + 0.13, 0.55]) - 0.5) * 10;

/** The line the cloud pours over, [x, z]. */
export const POUR_EDGE: [number, number][] = [[-420, -340], [-200, -285], [-130, -246], [-95, -234], ...POUR_RIDGE.map((p): [number, number] => [p[0], p[2]]), [56, -252], [112, -278], [420, -340]];
const OUT = [0.4093, 0.9124];
const along = (keys: readonly (readonly [number, number])[], x: number) => {
  for (let i = 1; i < keys.length; i++) if (x < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], Math.max(0, x - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return keys[keys.length - 1][1];
};
/** Metres across the pour ridge, positive on the gorge's side. */
function beyondRidge(x: number, z: number): number {
  let [a, d] = [x, 0];
  for (let i = 0; i < 4; i++) {
    d = (z - along(POUR_EDGE, a)) / OUT[1];
    a = x - OUT[0] * d;
  }
  return d;
}
function climbed(x: number, z: number, frame: number): number {
  const y = -along(SEA_KEYS.map(([a, b]): [number, number] => [-a, -b]), -z);
  const high = y - SEA_SHAPE.fall * Math.hypot(Math.max(0, Math.abs(x - SEA_SHAPE.x) - SEA_SHAPE.half), Math.max(0, SEA_SHAPE.end - z));
  const y1 = Math.max(high, CLOUDS.open) + (Math.max(16 - Math.abs(high - CLOUDS.open), 0) / 16) ** 2 * 4;
  const cap = seaCap(frame) + 3;
  return Math.min(y1, cap) - (Math.max(12 - Math.abs(y1 - cap), 0) / 12) ** 2 * 3;
}

/** The top of the sea at (x, z) while the flight is at this frame. `heave`: with its slow swell. */
export function seaNow(x: number, z: number, frame: number, heave = true): number {
  const lift = heave ? swell(x, z) : 0;
  const q = Math.max(Math.abs(x - CLOUD_BOX.x - CLOUD_BOX.size / 2), Math.abs(z - CLOUD_BOX.z - CLOUD_BOX.size / 2)) / (CLOUD_BOX.size / 2);
  const rim = smooth(0.8, 0.98, q);
  if (rim >= 1) return CLOUDS.far + lift;
  const later = smooth(SEA_CLIMB[0], SEA_CLIMB[1], frame);
  const d = beyondRidge(x, z);
  const wide = mix(10, 110, Math.max(smooth(-150, -260, x), smooth(90, 200, x)));
  const back = smooth(-wide * 0.5, wide * 0.5, -(d - 2));
  // In front of the ridge.
  const far = Math.hypot(x + 60, z + 120);
  let top = mix(mix(CLOUDS.front, CLOUDS.open, smooth(80, 300, -x)), CLOUDS.far, smooth(420, 900, far));
  const [ax, az, bx, bz] = [-150, -96, 78, -168];
  const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  const gorge = 1 - smooth(48, 140, Math.hypot(x - mix(ax, bx, k), z - mix(az, bz, k)));
  top = mix(top, CLOUDS.gorge - 14, gorge);
  const front = top + lift * mix(mix(0.34, 1, smooth(60, 420, far)), 0.6, gorge);
  // And behind it.
  const low = mix(CLOUDS.behindRidge, CLOUDS.open, Math.max(smooth(190, 420, -x), smooth(560, 900, -z), smooth(230, 520, x)));
  const still = mix(1, 0.45, smooth(-140, -20, -Math.abs(d)));
  const y = mix(front, mix(low, climbed(x, z, frame), later) + lift * still * 0.5, back);
  return mix(y, CLOUDS.far + lift, rim);
}

/** Farther off than this the pointer finds no cloud, metres: a hand there would be as wide as a valley. */
const FARTHEST = 1500;
/** A ray that passes this low over the smooth sea still strikes the lumps on it (LIFT in wgsl/air/clouds.ts), metres. */
const LUMPS = 9;
/** Where a ray goes into the sea, metres along it, or null. */
export function seaUnder(origin: Vec3, dir: Vec3, frame: number): number | null {
  const over = (t: number, heave: boolean) => origin[1] + dir[1] * t - seaNow(origin[0] + dir[0] * t, origin[2] + dir[2] * t, frame, heave);
  if (dir[1] > 0 || over(0, false) < 0) return null;
  // The sea slopes away to the sides, so the ray is walked; the swell, which is dear, is only asked for close to the sea.
  let before = 0;
  let lowest = { at: 0, by: LUMPS };
  for (let t = 14; t < FARTHEST; t *= 1.2) {
    if (over(t, false) < 18) {
      const by = over(t, true);
      if (by < 0) {
        let [a, b] = [before, t];
        for (let i = 0; i < 7; i++) {
          const m = (a + b) / 2;
          if (over(m, true) < 0) b = m;
          else a = m;
        }
        return (a + b) / 2;
      }
      if (by < lowest.by) lowest = { at: t, by };
    }
    before = t;
  }
  return lowest.at || null;
}
