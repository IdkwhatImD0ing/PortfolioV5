import type { Vec3 } from "../gpu/math";
import { MOVERS, moverRows, type Mover } from "./movers";

/**
 * The eleven relics that ride the forge's qi wheel, as the pointer, the labels and the qi see them. Each is a box, or the
 * egg inside it (`round`), about its own middle and in its own axes: turned by `yaw` about the upright and then tipped
 * towards the visitor by `pitch` (degrees), as blender/xianxia-sect/stage/forge/relics.py put it. Measured from
 * forge-relics.spk by scripts/stage/wheel-check.mjs.
 */
export interface Relic {
  /** The hotspot is called project:<id>. */
  id: string;
  /** Its mover in scene/movers.ts. */
  mover: string;
  yaw: number;
  pitch: number;
  low: Vec3;
  high: Vec3;
  round?: boolean;
}
export const RELICS: Relic[] = [
  { id: "dispatchai", mover: "forge-dispatchai", yaw: -17.5, pitch: 0, low: [-1.14, -2.42, -0.44], high: [1.51, 2.62, 0.23] },
  { id: "talktuahbank", mover: "forge-talktuahbank", yaw: -6.5, pitch: 16, low: [-3.16, -1.28, -2.92], high: [2.92, 1.82, 2.92], round: true },
  { id: "sentinelai", mover: "forge-sentinelai", yaw: 20.8, pitch: 0, low: [-1.2, -2.92, -1.2], high: [1.2, 2.5, 1.2], round: true },
  { id: "adapted", mover: "forge-adapted", yaw: -5.9, pitch: 6, low: [-2.4, -2.09, -0.69], high: [2.39, 1.84, 0.17] },
  { id: "soundsearch", mover: "forge-soundsearch", yaw: -5.9, pitch: 14, low: [-2.62, -1.4, -2.68], high: [2.85, 1.42, 2.72], round: true },
  { id: "vocalyze", mover: "forge-vocalyze", yaw: -6.2, pitch: 0, low: [-2.44, -1.85, -1.13], high: [2.44, 2.13, 1.38] },
  { id: "tft", mover: "forge-tft", yaw: -23.3, pitch: 10, low: [-2.88, -2.1, -2.88], high: [2.88, 2.5, 2.88], round: true },
  { id: "slugmeditate", mover: "forge-slugmeditate", yaw: -18.4, pitch: 0, low: [-1.53, -2.53, -0.31], high: [1.53, 2.39, 0.32] },
  { id: "splatnft", mover: "forge-splatnft", yaw: -55.4, pitch: 0, low: [-1.62, -2.73, -0.17], high: [1.62, 2.42, 0.21] },
  { id: "swarmaid", mover: "forge-swarmaid-a", yaw: 0, pitch: 0, low: [-3.4, -2.3, -3.4], high: [3.4, 2.4, 3.4], round: true },
  { id: "slugloop", mover: "forge-slugloop", yaw: -3.6, pitch: 0, low: [-2.5, -2.6, -0.5], high: [2.5, 2.5, 0.5], round: true },
];
const moverOf = new Map<string, Mover>(RELICS.map((r) => [r.mover, MOVERS.find((m) => m.name === r.mover)!]));
export function rideOf(r: Pick<Relic, "mover">) {
  const m = moverOf.get(r.mover)!.moves.at(-1)!;
  if (m.kind !== "ride") throw new Error(`${r.mover} does not ride`);
  return m;
}

/** A relic's own axes and middle after `wheel` seconds of the wheel's clock: columns of a turn, then the place. */
function standing(r: Relic, wheel: number): { x: Vec3; y: Vec3; z: Vec3; at: Vec3 } {
  const m = moverRows(moverOf.get(r.mover)!, wheel);
  const [a, b] = [(r.yaw * Math.PI) / 180, (r.pitch * Math.PI) / 180];
  const turn = (v: Vec3): Vec3 => [0, 4, 8].map((k) => m[k] * v[0] + m[k + 1] * v[1] + m[k + 2] * v[2]) as Vec3;
  const at = turn(rideOf(r).at);
  return {
    x: turn([Math.cos(a), 0, -Math.sin(a)]),
    y: turn([Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)]),
    z: turn([Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)]),
    at: [at[0] + m[3], at[1] + m[7], at[2] + m[11]],
  };
}

/** The upright box around a relic where it is now, for its label and its gold rim. */
export function relicBox(r: Relic, wheel: number): { center: Vec3; size: Vec3 } {
  const { x, y, z, at } = standing(r, wheel);
  const mid = r.low.map((v, k) => (v + r.high[k]) / 2);
  const half = r.high.map((v, k) => (v - r.low[k]) / 2);
  const center = at.map((v, k) => v + x[k] * mid[0] + y[k] * mid[1] + z[k] * mid[2]) as Vec3;
  const size = [0, 1, 2].map((k) => {
    const part = [x[k] * half[0], y[k] * half[1], z[k] * half[2]];
    return 2 * (r.round ? Math.hypot(...part) : Math.abs(part[0]) + Math.abs(part[1]) + Math.abs(part[2]));
  }) as Vec3;
  return { center, size };
}

/** A finger is wider than a thin thing's edge: this much (m) round a relic still counts. */
const SPARE_M = 0.18;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The first relic a ray (unit `dir`) meets, wherever the wheel has carried it. */
export function meetsRelic(origin: Vec3, dir: Vec3, wheel: number, ids?: ReadonlySet<string>): { id: string; distance: number } | null {
  let best: { id: string; distance: number } | null = null;
  for (const r of RELICS) {
    const id = `project:${r.id}`;
    if (ids && !ids.has(id)) continue;
    const { x, y, z, at } = standing(r, wheel);
    const from: Vec3 = [origin[0] - at[0], origin[1] - at[1], origin[2] - at[2]];
    const half = r.high.map((v, k) => (v - r.low[k]) / 2 + SPARE_M);
    const o = [x, y, z].map((v, k) => (dot(from, v) - (r.low[k] + r.high[k]) / 2) / half[k]);
    const d = [x, y, z].map((v, k) => dot(dir, v) / half[k]);
    let near: number;
    if (r.round) {
      // The egg, squared up a little: a bell has shoulders.
      const [a, b, c] = [d[0] ** 2 + d[1] ** 2 + d[2] ** 2, o[0] * d[0] + o[1] * d[1] + o[2] * d[2], o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1.12];
      const e = b * b - a * c;
      if (e < 0) continue;
      near = (-b - Math.sqrt(e)) / a;
    } else {
      const ends = o.map((v, k) => {
        const s = 1 / (Math.abs(d[k]) < 1e-9 ? 1e-9 : d[k]);
        return [Math.min((-1 - v) * s, (1 - v) * s), Math.max((-1 - v) * s, (1 - v) * s)];
      });
      near = Math.max(...ends.map((e) => e[0]));
      if (near > Math.min(...ends.map((e) => e[1]))) continue;
    }
    if (near > 0 && (!best || near < best.distance)) best = { id, distance: near };
  }
  return best;
}
