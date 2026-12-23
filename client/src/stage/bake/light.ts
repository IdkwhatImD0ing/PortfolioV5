import type { Vec3 } from "../gpu/math";
import { NIGHT_FROM, sunAt } from "../scene/day";
import { CLOUDS, POUR_RIDGE, seaTop, MOON_KEYS, SUN_KEYS } from "../scene/layout";

/**
 * What the baker shines on the sect: the page's sky, the sun as it stands when the flight comes by, and the
 * cloud sea, which throws most of the light that lands on it back up.
 */

/** Part of the light landing on the cloud sea that comes back out of it. */
export const CLOUD_ALBEDO = 0.8;
/** Metres of cloud that take away two thirds of the light. */
export const CLOUD_DEPTH = 20;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The line the cloud is dammed along: the pour ridge and the peaks to both sides of it. */
const EDGE: [number, number][] = [[-420, -340], [-200, -285], [-130, -246], [-95, -234], ...POUR_RIDGE.map((p) => [p[0], p[2]] as [number, number]), [56, -252], [112, -278], [420, -340]];
const along = (keys: readonly (readonly [number, number])[], x: number) => {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < x) i++;
  const [a, b] = [keys[i - 1], keys[i]];
  return mix(a[1], b[1], Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))));
};

/**
 * Top of the cloud sea: the shape wgsl/air/clouds.ts gives it, without its swell and puffs. Near enough for
 * light that has bounced off it.
 */
export function cloudTop(x: number, z: number): number {
  const out = Math.hypot(x + 60, z + 120);
  let y = mix(CLOUDS.front, CLOUDS.open, smooth(-80, -300, x));
  y = mix(y, CLOUDS.far, smooth(420, 900, out));
  const [ax, az, bx, bz] = [-150, -96, 12, -146];
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  y = mix(y, CLOUDS.gorge, 1 - smooth(48, 140, Math.hypot(x - mix(ax, bx, t), z - mix(az, bz, t))));
  const past = (z - along(EDGE, x)) * 0.91;
  const lake = seaTop(x, z);
  const wide = mix(26, 110, Math.max(smooth(-150, -260, x), smooth(90, 200, x)));
  const span = smooth(-66, -52, x) * smooth(48, 34, x);
  // The pour bends over the lip and falls; beside it the cloud just ends.
  const fall = Math.max(0, past - 5);
  const sheet = past < 0 ? lake : along(POUR_RIDGE.map((p) => [p[0], p[1]]), x) + 5 - 1.55 * (fall - 17 * (1 - Math.exp(-fall / 17)));
  return mix(mix(y, lake, smooth(wide * 0.5, -wide * 0.5, past)), Math.max(y, sheet), span);
}

/** The cloud's top as triangle corners, for the tracer. Beyond it the sea is level and endless. */
export function cloudSheet(step = 10): Float32Array {
  const [x0, x1, z0, z1] = [-1000, 1000, -2300, 900];
  const nx = Math.round((x1 - x0) / step);
  const nz = Math.round((z1 - z0) / step);
  const p = (i: number, j: number) => {
    const x = x0 + i * step;
    const z = z0 + j * step;
    return [x, cloudTop(x, z), z];
  };
  const out: number[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const [a, b, c, d] = [p(i, j), p(i, j + 1), p(i + 1, j), p(i + 1, j + 1)];
      out.push(...a, ...b, ...c, ...c, ...b, ...d);
    }
  return Float32Array.from(out);
}

export interface PathPoint {
  f: number;
  p: Vec3;
}
/** Sun height below which it gives no light worth baking. */
const LOWEST = 2.5;

/**
 * The sun for one spot. It stands where it does a little before the flight passes there, which is when the
 * spot is looked at; far things, seen all along the stretch, get the middle of it. So the bounce at the gate
 * comes from the gate's own low sun and the terrace has its higher one, out of one bake.
 */
export function sunFor(path: PathPoint[], p: ArrayLike<number>, lead = 12): Vec3 {
  let best = Infinity;
  let f = path[0].f;
  for (const q of path) {
    const d = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
    if (d < best) {
      best = d;
      f = q.f;
    }
  }
  const from = path[0].f;
  const to = path[path.length - 1].f;
  return sunAtFrame(mix(Math.max(from, f - lead), (from + to) / 2, smooth(60, 260, Math.sqrt(best))));
}
/** What lights the scene at a frame: the sun, or the moon once it has taken over (scene/day.ts, `night`). */
export function sunAtFrame(f: number): Vec3 {
  const at = (keys: typeof SUN_KEYS) => {
    let i = 1;
    while (i < keys.length - 1 && keys[i][0] < f) i++;
    const [a, b] = [keys[i - 1], keys[i]];
    const t = Math.max(0, Math.min(1, (f - a[0]) / (b[0] - a[0])));
    return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
  };
  const [turn, height] = at(SUN_KEYS);
  if (height >= NIGHT_FROM) return sunAt(turn, Math.max(LOWEST, height));
  const [moonTurn, moonHeight] = at(MOON_KEYS);
  return sunAt(moonTurn, Math.max(LOWEST, moonHeight));
}

/** Sky pictures are square octahedral maps with y up in the middle, like the page's own. */
export function skyDirection(i: number, j: number, size: number): Vec3 {
  const u = ((i + 0.5) / size) * 2 - 1;
  const v = ((j + 0.5) / size) * 2 - 1;
  let [x, z] = [u, v];
  const y = 1 - Math.abs(u) - Math.abs(v);
  if (y < 0) {
    x = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1);
    z = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1);
  }
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/** A dawn for when the page's sky cannot be had: blue overhead, a pale band low down, warm towards the sun. */
export function dawnSky(size: number, sun: Vec3): Float32Array {
  const out = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const d = skyDirection(i, j, size);
      const s = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2];
      const low = Math.exp(-Math.max(0, d[1]) * 5);
      const near = Math.max(0, s * 0.5 + 0.5) ** 5;
      const top = [0.34, 0.47, 0.69];
      const band = [0.78, 0.8, 0.9].map((c, k) => mix(c, [1.5, 0.95, 0.5][k], 0.55) * (0.9 + 1.6 * near));
      out.set([0, 1, 2].map((k) => mix(top[k], band[k], low)), (j * size + i) * 4);
    }
  return out;
}

/**
 * Scales each colour of a sky so that open, level ground receives exactly 1, and holds the sun's own glare
 * down (the sun is a light of its own). Returns what the ground received before.
 */
export function levelSky(map: Float32Array, size: number, sun?: Vec3): Vec3 {
  const got: Vec3 = [0, 0, 0];
  const weight = new Float32Array(size * size);
  let total = 0;
  const mean = [0, 0, 0];
  let up = 0;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const d = skyDirection(i, j, size);
      // The solid angle of a square of an octahedral map: it shrinks with the cube of the distance to the face.
      const u = Math.abs(((i + 0.5) / size) * 2 - 1);
      const v = Math.abs(((j + 0.5) / size) * 2 - 1);
      const w = Math.abs(1 - u - v);
      const m = Math.hypot(u + v > 1 ? 1 - v : u, w, u + v > 1 ? 1 - u : v) ** -3;
      weight[j * size + i] = m;
      total += m;
      if (d[1] > 0) {
        up += m;
        for (let k = 0; k < 3; k++) mean[k] += m * map[(j * size + i) * 4 + k];
      }
    }
  const cap = mean.map((x) => (x / up) * 12);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const d = skyDirection(i, j, size);
      const o = (j * size + i) * 4;
      const near = !!sun && d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2] > 0.9976;
      for (let k = 0; k < 3; k++) {
        map[o + k] = Math.min(map[o + k], near ? cap[k] * 0.35 : cap[k]);
        if (d[1] > 0) got[k] += (map[o + k] * d[1] * weight[j * size + i] * 4 * Math.PI) / total;
      }
    }
  // Radiance times pi, so that a ray towards an even sky of irradiance 1 brings back 1.
  for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) map[i * 4 + k] *= Math.PI / Math.max(1e-6, got[k]);
  return got;
}
