import type { Vec3 } from "../gpu/math";
import { FX, type Fall } from "./fx";

const FALLS = FX.filter((e): e is Fall => e.kind === "fall");
/** Farther than this a fall is a thread, metres. */
const REACH = 220;

/** The falling water a ray meets: the point in its curtain, taken as a flat sheet from its lip to its foot. Says nothing about what stands before it. */
export function fallUnder(origin: Vec3, dir: Vec3): { point: Vec3; distance: number } | null {
  let best: { point: Vec3; distance: number } | null = null;
  const flat = Math.hypot(dir[0], dir[2]);
  if (flat < 1e-3) return null;
  for (const { at, foot, width } of FALLS) {
    // The upright plane through the fall that faces the eye.
    const mid = [(at[0] + foot[0]) / 2, (at[2] + foot[2]) / 2];
    const distance = ((mid[0] - origin[0]) * dir[0] + (mid[1] - origin[2]) * dir[2]) / flat ** 2;
    if (distance <= 0 || distance > REACH || (best && distance > best.distance)) continue;
    const point = origin.map((v, i) => v + dir[i] * distance) as Vec3;
    const down = (at[1] - point[1]) / (at[1] - foot[1]);
    if (down < 0 || down > 1) continue;
    const off = Math.hypot(point[0] - at[0] - (foot[0] - at[0]) * down, point[2] - at[2] - (foot[2] - at[2]) * down);
    // It spreads on its way down.
    if (off < width * 0.5 + 0.03 * (at[1] - foot[1]) * down + 0.5) best = { point, distance };
  }
  return best;
}
