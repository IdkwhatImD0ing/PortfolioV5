import yubu from "./causeway-yubu.json";
import type { RailPoint } from "./causeway-route";
import { RAIL, type StairBuilder, type Tint } from "./causeway-stairs";

const stone: Tint = [.321, .343, .31];

/** A pair of opposed animals across the diameter of the sun. Filter
 * out the smaller cuts before displacing the surface in the offline bake.
 * The chamfer meets the existing octagonal socket on all eight sides. */
export function entranceCarvings() {
  const { cols, bands, rows, exposure } = yubu;
  const forms = rows.map(row => atob(row));
  const shadows = exposure.map(row => atob(row));
  const n = cols, steps = bands;
  return (builder: StairBuilder, center: RailPoint, flight: number) => {
    const animal = flight % 2;
    const height = forms[animal];
    const reverse = (flight >> 1) % 2;
    const gain = .94 + .051 * Math.cos(1.31 * flight);
    const len = Math.hypot(.18, .22);
    for (const turn of [reverse, 3 - reverse]) {
      const a = turn & 1 ? -1 : 1, b = turn & 2 ? -1 : 1;
      const art = animal * 4 + turn;
      const light = shadows[art];
      const panel = art + (flight % 3 === 0 ? 8 : 0);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, v = t < .9 ? 2.8 * t : 2.52 + 3.1 * (t - .9);
        const half = 1.65 - Math.max(0, v - 2.52);
        for (let k = 0; k <= n; k++) {
          const i = a === b ? n - k : k;
          const u = half * (2 * i / n - 1);
          const lift = .21 + height.charCodeAt(j * (n + 1) + i) * .001;
          const access = light.charCodeAt(j * (n + 1) + i);
          // Increase local precision for the small feather and scale cuts.
          builder.vertex(center, a * u, lift + b * v * .18 / len, -b * v * .22 / len,
            stone, gain, u * 80, v * 80, panel, RAIL.relief, access);
        }
        if (j) builder.join(builder.count - 2 * (n + 1), n + 1, false);
      }
    }
  };
}
