import { BANK, bankRadius } from "./still-pond";
import { seededRandom } from "./travel";

interface Pad {
  x: number;
  z: number;
  radius: number;
  angle: number;
}

/** Floating pads skirt the existing three clusters of raised lotus
 * flowers. Share their footprints with the water's contact term. */
export function lotusPads(): Pad[] {
  const random = seededRandom(5916);
  const pads: Pad[] = [];
  for (const [u, v, r, count] of [
    [6.3, -7.2, 2.57, 49], [8.9, -4.6, 1.29, 12], [-14.1, -12.2, 1.84, 25],
    [2.8, 6.8, 1.85, 24], [-0.27, -13.1, 1.14, 9],
  ]) {
    const max = pads.length + count;
    for (let k = 0; k < count * 4 && pads.length < max; ++k) {
      const a = random() * 2 * Math.PI;
      const d = r * Math.sqrt(random()) * (1 + 0.24 * Math.cos(3 * a));
      const x = -95 + 0.889 * u - 0.457 * v + d * Math.cos(a);
      const z = -185 - 0.457 * u - 0.889 * v + d * Math.sin(a);
      const radius = 0.14 + random() * 0.25;
      const dx = x - BANK.x, dz = z - BANK.z;
      if (Math.hypot(dx, dz) > bankRadius(Math.atan2(dz, dx)) - 0.82) continue;
      if (pads.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (0.86 * (radius + p.radius)) ** 2)) continue;
      pads.push({ x, z, radius, angle: random() * 2 * Math.PI });
    }
  }
  return pads;
}
