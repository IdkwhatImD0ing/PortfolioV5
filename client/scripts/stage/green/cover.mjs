// What covers the ground at a place. The mesh that is coloured by it (skin.mjs) and the trees that are set on it
// (woods.mjs) ask the same questions here, so a meadow is green where no wood stands and a cliff is bare in both.
import { GRID, waves } from "./land.mjs";

const { n: N, cell: C, x0: X0, z0: Z0 } = GRID;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function cover(map) {
  const at = (i, j) => map[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  const spot = (x, z) => [Math.round((x - X0) / C), Math.round((z - Z0) / C)];
  /** 0 soil, 1 bare rock: where it is too steep for soil, and in some faces that broke away. */
  const bare = (x, z) => {
    const [i, j] = spot(x, z);
    const slope = Math.hypot(at(i + 2, j) - at(i - 2, j), at(i, j + 2) - at(i, j - 2)) / (4 * C);
    return clamp((slope - 1.42 + 0.30 * waves(x / 70, z / 70, 77)) / 0.14);
  };
  /** Over 0 a crest, below 0 a gully: metres over the mean of the ground 26 metres around. */
  const crest = (x, z) => {
    const [i, j] = spot(x, z);
    const d = 6;
    return at(i, j) - (at(i + d, j) + at(i - d, j) + at(i, j + d) + at(i, j - d)) / 4;
  };
  /** 0 closed wood, 1 meadow: small clearings on the shoulders, hardly any in the gullies. */
  const open = (x, z) => ramp(0.40, 0.50, waves(x / 80, z / 80, 501) + 0.012 * crest(x, z));
  return { bare, crest, open };
}
