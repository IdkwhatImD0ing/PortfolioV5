/**
 * How the Ice-Fire Island's own picture lies on it. The island is one height map (scripts/stage/island/land.py), and its
 * colours were taken as two pictures straight from the front, looking down by `tilt`: the left half burns, the right half
 * is ice. The surface shader finds a point's place in them from where the point is, so the mesh carries no uv.
 * land.py knows the same numbers.
 */
const FROM = [41, -732]; // the library's hold
// ICE_FIRE.center in layout.ts. Written out, so that plain node scripts can read this file.
const CENTER = [331.5, -992.7];
const far = Math.hypot(CENTER[0] - FROM[0], CENTER[1] - FROM[1]);
const away = [(CENTER[0] - FROM[0]) / far, (CENTER[1] - FROM[1]) / far];
/** To the right and towards the visitor, on the map (x, z). */
export const ISLAND_RIGHT = [-away[1], away[0]] as const;
export const ISLAND_TOWARD = [-away[0], -away[1]] as const;
/**
 * It floats: torn off along its rim (scripts/stage/island/rim.py), this much higher than it stood, and so much farther from
 * the library that one sees all of it. ICE_FIRE in layout.ts still is the place it stood on: the mountains keep clear of it.
 */
export const ISLAND_LIFT = 25;
const BACK = 50;
/** The crater's middle (x, z). */
export const ISLAND_MID = [CENTER[0] - ISLAND_RIGHT[0] * 20 - ISLAND_TOWARD[0] * (4 + BACK), CENTER[1] - ISLAND_RIGHT[1] * 20 - ISLAND_TOWARD[1] * (4 + BACK)] as const;
export const ISLAND_TILT = (36 * Math.PI) / 180;
/** Left edge and width of the two pictures, lower edge and height of both: metres in the plane of the picture. */
export const ISLAND_BOX = { left: [-214, 236], right: [14, 204], up: [-38, 300] } as const;

/** A place on the island (metres to the right of the crater, metres towards the visitor, height before it rose) in the world. */
export const islandPoint = (right: number, toward: number, y: number): [number, number, number] => [
  ISLAND_MID[0] + ISLAND_RIGHT[0] * right + ISLAND_TOWARD[0] * toward,
  y + ISLAND_LIFT,
  ISLAND_MID[1] + ISLAND_RIGHT[1] * right + ISLAND_TOWARD[1] * toward,
];
/** u and v of a picture as planes in the world: dot(place, xyz) + w. */
export function islandPlanes(side: "left" | "right"): [number[], number[]] {
  const [x0, w] = ISLAND_BOX[side];
  const [y0, h] = ISLAND_BOX.up;
  const u = [ISLAND_RIGHT[0] / w, 0, ISLAND_RIGHT[1] / w];
  const [c, s] = [Math.cos(ISLAND_TILT) / h, Math.sin(ISLAND_TILT) / h];
  const v = [-ISLAND_TOWARD[0] * s, c, -ISLAND_TOWARD[1] * s];
  const off = (p: number[]) => p[0] * ISLAND_MID[0] + p[2] * ISLAND_MID[1];
  return [[...u, -off(u) - x0 / w], [...v, -off(v) - v[1] * ISLAND_LIFT - y0 / h]];
}
