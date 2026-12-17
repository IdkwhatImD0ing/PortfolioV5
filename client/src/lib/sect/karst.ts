import { seededRandom, seedOf } from "./travel";

/** The remote spires stay in the backdrop while Blender terrace meshes stream in. */
export interface Crag {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  angle: number;
  /** Outward shift of the foot, metres. */
  spread: number;
  light: number;
  pine: boolean;
}

// Surveyed shoulders of the taller peaks which surround the path. [east, height,
// south, radius, exposed face height, optional widening per metre of descent].
// Radii follow the exposed face just below each crown, then widen down the slope.
const SHOULDERS = [
  [217, 124, -208, 12.5, 92, 0.076], [-183, 227, -230, 12.8, 179, 0.023],
  [-229, 177, -227, 6.3, 139, 0.012], [-232, 190, -400, 12, 124, 0.28],
  [-126, 155, -452, 9, 69], [70, 166, -504, 12, 82], [170, 279, -636, 9, 167],
  [-200, 196, -746, 14, 82], [-462, 332, -898, 18, 151], [180, 329, -946, 11, 154],
  [260, 333, -1112, 14, 129], [-56, 317, -1282, 13, 118], [200, 416, -1652, 16, 159, 0.13],
  [330, 392, -1538, 13, 114, 0.035],
] as const;

export function karstRelief(): Crag[] {
  const out: Crag[] = [];
  function wall(id: string, x: number, y: number, z: number, radius: number, drop: number, slope = 0) {
    const random = seededRandom(seedOf(id));
    const n = 11;
    const phase = random() * 6;
    for (let i = 0; i < n; i++) {
      const a = phase + ((i + random() * 0.54) * 2 * Math.PI) / n;
      if (random() < 0.15) continue;
      const size = radius * (0.16 + 0.19 * random());
      const ledge = drop * random() * 0.55;
      const flank = radius + ledge * slope;
      // A broad buttress and its split-off fins. Their joint lines follow the
      // parent face and their tops fall away from its high point.
      for (let j = 0; j < 3; j++) {
        const angle = a + ((j === 0 ? 0 : j === 1 ? -1 : 1) * size * (0.45 + 0.55 * random())) / radius;
        const width = size * (j ? 0.27 + 0.41 * random() : 1);
        const depth = width * (0.72 + 0.45 * random());
        const sink = ledge + (j ? random() * 0.19 * drop : 0);
        const reach = flank + (sink - ledge) * slope + (j ? 0.38 * size : -0.12 * size) + (random() - 0.5) * width;
        const height = (drop - sink) * (0.9 + 0.24 * random());
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        out.push({
          x: x + reach * dx, y: y - sink, z: z + reach * dz,
          width: width * (j ? 1.23 : 1.65), height, depth, angle,
          spread: height * (slope + (random() - 0.48) * 0.035) - 0.63 * width,
          light: (0.57 + random() * 0.27) * (0.5 + 0.5 * Math.max(0, -0.94 * dx + 0.31 * dz)),
          pine: j === 0 && random() < 0.6,
        });
      }
    }
  }
  for (const [x, y, z, r, h, slope] of SHOULDERS) wall(String(z), x, y, z, r, h, slope);
  return out;
}
