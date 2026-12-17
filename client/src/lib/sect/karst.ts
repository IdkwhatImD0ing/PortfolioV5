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
  /** A narrow joint or a hanging slab with shrubs instead of a full tree. */
  lip?: boolean;
  /** Closes to a broken point in the air instead of a buried foot. */
  pendant?: boolean;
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
  // Shrine peaks. Their unbroken cones were retained in world.py so the
  // little temple platforms still fit. Keep the original surface at centre.
  [520, 290, -1050, 23, 203, 0.167], [-359, 174, -439, 19.5, 141, 0.152],
  [-219, 181, -917, 18, 93, 0.19], [330, 300, -1760, 21, 167, 0.167],
] as const;

export function karstRelief(): Crag[] {
  const out: Crag[] = [];
  function wall(id: string, x: number, y: number, z: number, radius: number, drop: number, slope = 0) {
    const random = seededRandom(seedOf(id));
    const n = radius >= 18 ? 15 : 10;
    const phase = random() * 6;
    for (let i = 0; i < n; i++) {
      const a = phase + ((i + random() * 0.54) * 2 * Math.PI) / n;
      if (random() < 0.07) continue;
      const size = radius * (0.21 + 0.23 * random());
      // Long sweeps of intact rim separated by weathered saddles. Expose
      // some of the upper beds against the sky, others far down the face.
      const ridge = 0.5 + 0.32 * Math.sin(a * 3 + phase) + 0.18 * Math.cos(a * 5);
      const ledge = drop * (0.29 * ridge ** 2 + 0.18 * random() ** 3 - 0.038);
      const flank = radius + ledge * slope;
      // A broad buttress and its split-off fins. Their joint lines follow the
      // parent face and their tops fall away from its high point.
      // A distant needle only needs the principal shaft and one spur.
      for (let j = 0; j < (radius >= 18 ? 3 : 2); j++) {
        const angle = a + ((j === 0 ? 0 : j === 1 ? -1 : 1) * size * (0.45 + 0.55 * random())) / radius;
        const width = size * (j ? 0.27 + 0.41 * random() : 1);
        const depth = width * (0.88 + 0.47 * random());
        const sink = ledge + (j ? random() * 0.19 * drop : 0);
        const reach = flank + (sink - ledge) * slope + (j ? 0.58 * size : -0.07 * size) + (random() - 0.32) * width;
        const height = (drop - sink) * (0.9 + 0.24 * random());
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        out.push({
          x: x + reach * dx, y: y - sink, z: z + reach * dz,
          width: width * (j ? 1.23 : 1.65), height, depth, angle,
          spread: height * (slope + (random() - 0.48) * 0.035) - 0.63 * width,
          light: (x === 520 ? 0.51 : 0.83) * (0.64 + random() * 0.41)
            * (0.62 + 0.38 * Math.max(0, -0.94 * dx + 0.31 * dz)),
          pine: j === 0 && random() < 0.6,
        });
      }
    }
  }
  for (const [x, y, z, r, h, slope] of SHOULDERS) wall(String(z), x, y, z, r, h, slope);
  // Surveyed, shallow beds just below the shrines. The gap between the
  // main buttresses is broadest on the south-west face of the east peak
  // and the south-east face above the bridge. Staggered lips catch trees
  // and break the uninterrupted face without lifting the temple plinth.
  for (const [x, y, z, width, depth, height, angle, spread, light, pine] of [
    [500, 290, -1042, 15, 8.5, 88, 158, 10, .36, 0],
    [501, 288, -1035, 12, 9, 121, 143, 18, .48, 0],
    [493, 279, -1039, 6, 6, 76, 160, 8, .31, 1],
    [499, 267, -1026, 10, 7, 125, 134, 19, .37, 1],
    [491, 255, -1029, 8, 6, 101, 138, 9, .26, 0],
    [488, 228, -1026, 5, 8, 108, 141, 12, .32, 1],
    [-228, 188, -388, 9, 4, 57, 72, 12, .34, 0],
    [-222, 181, -388, 6, 6, 75, 51, 17, .38, 1],
    [-225, 171, -381, 7, 5, 72, 72, 16, .27, 1],
    [-230, 164, -376, 8, 6, 69, 89, 17, .34, 0],
  ]) {
    out.push({ x, y, z, width, height, depth, angle: angle * Math.PI / 180, spread, light, pine: !!pine });
  }
  return out;
}

function bridgeLedges(): Crag[] {
  const out: Crag[] = [];
  for (const [x, y, z, width, depth, height, angle, spread, light, pine] of [
    // The exposed corner across the bridge. The original silhouette
    // ends in two triangles just above the treeline. Put the roots of
    // these ledges back into the wall as they descend.
    [155, 82, -211, 9, 6, 46, 137, -5, .42, 1],
    [151, 77, -210, 5, 5, 38, 158, -6, .55, 0],
    [159, 79, -208, 7, 5, 39, 123, -5, .43, 1],
    [160, 66, -204, 4, 5, 28, 111, -8, .29, 0],
    [156, 60, -205, 6, 4, 26, 138, -6, .38, 1],
    // Split the little rock supporting the pine grove. Keep all growth
    // below the surveyed root plate at 42 m.
    [73.7, 40.8, -31.1, 2.6, 1.8, 18, 171, -4, .39, 0],
    [74.3, 39.7, -28.2, 2.1, 1.6, 14, 135, -2, .24, 0],
    [73.6, 38.3, -33.9, 1.7, 1.5, 15, 192, -4, .51, 0],
  ]) {
    out.push({ x, y, z, width, height, depth, angle: angle * Math.PI / 180, spread, light, pine: !!pine });
  }
  return out;
}

// Small isolated cones and the closest stacks seen looking across the bridge.
// World coordinates of the upper rim, half-width, and vertical extent from
// connected components of the shipped rock batches (craft-reference.mjs).
const ISLETS = [
  [111.3,47.3,-87.3,4.9,12.6], [274.4,180,-2.9,14.4,39.5],
  [-144.4,41.1,10.2,12,32.6], [-179.5,124,44.3,10.8,26.2],
  [364,97.5,-154.1,7.3,16.4], [404,131.8,-486.5,25.5,54.9],
  [306,149.7,-306,22,47.4], [198,128.5,-172.4,5,14.1],
  [-166.6,199.7,-49,5.6,13.5], [-325.5,132.8,.9,12,27.8],
  [-309.6,227.1,-466.9,21.7,44.7], [-108.1,301.7,-1384.1,17.5,55.5],
  [489.1,55.2,-368.6,6.6,15.6], [536.5,372.3,-552.3,11.4,24.9],
] as const;

// Neighbouring shafts of the same summits. Use only partial faces here.
// East of the bridge the rock is seen from behind during a right turn.
const OUTLIERS = [
  [244,159,-58,13.8,127,.035], [229,135,-31,8.9,125,.018],
  [245,107,-89,6.2,88,.022], [282,142,-77,6.3,108,.014],
  [300,89,59,15.2,91,.086], [-158,104,-211,7.1,87,.022],
  [-154,157,-463,8.1,76,.037], [75,160,-485,9.8,92,.028],
  [149,242,-665,6.8,121,.019], [187,236,-654,8.3,131,.024],
  [302,325,-1140,14.8,143,.027], [313,301,-1133,7.9,114,.018],
  [357,368,-1485,8.1,162,.023], [308,371,-1569,5.2,132,.021],
] as const;

/** Secondary fracture planes, on the same material and in the same draws
 * as the principal buttresses. They turn inward below the hanging islets. */
export function jointRelief(): Crag[] {
  const out: Crag[] = [];
  for (const [x, y, z, r, drop, slope = 0] of [...SHOULDERS, ...OUTLIERS]) {
    const rand = seededRandom(seedOf("joint" + z));
    // Concentrate the softer rock along a few large incursions. Some
    // scallops follow a crack for most of the height, some break off high.
    const n = r > 10 ? 5 : 3;
    const bearing = Math.atan2(-530-z,-x);
    for (let j = 0; j < n; j++) {
      const a = bearing + j * 2.4 + rand() * .72;
      // Leave the little temple on the east summit visible from the library.
      const top = Math.max(x === 520 ? 18 : -Infinity, (.48 * rand() ** 1.4 - .055) * drop);
      const run = (drop - top) * (.47 + .59 * rand());
      const w = (.19 + .35 * rand()) * r;
      for (let k=0; k<3; k++) {
        const alpha = a + (k - 1) * w / r * (.65 + .23 * rand());
        const dy = .09 * k * rand() * drop;
        const radius = r + (top + dy) * slope + w * (.43 + .33*k);
        const width = w * (1.23 - .42*k);
        const reach = run * (1 - .13*k);
        // Cut the base back into the supporting mass. A free end viewed
        // from below the mirror terrace otherwise exposes a flat shelf.
        const foot = Math.min(r*.68, r - 1.48*width) + (top + dy + reach)*slope*.86;
        out.push({x:x + Math.cos(alpha)*radius, z:z + Math.sin(alpha)*radius, y:y-top-dy,
          width, depth:width*(1.1 + .47*rand()), height:reach, angle:alpha,
          spread: foot-radius, light:.30+.36*rand(),
          lip:true, pine: k===0 && rand()<.8});
      }
    }
  }
  out.push(...bridgeLedges());
  for (const [x, y, z, r, drop] of ISLETS) {
    const rand = seededRandom(seedOf("islet" + z));
    const n = r >= 9 ? 14 : 9;
    for (let i=0; i<n; i++) {
      const a = (i+rand()*.62)*Math.PI*2/n;
      const t = .22*rand()**2;
      const radius = r*(.80 - t*.63);
      const width = r*(.28+.27*rand());
      const length = .43+.51*rand();
      out.push({x:x+Math.cos(a)*radius, z:z+Math.sin(a)*radius, y:y-drop*t,
        width,depth:width*.94,height:drop*length, angle:a,
        spread:-radius*(.13+.72*length), light:.31+.35*rand(), lip:true, pendant:true, pine:false});
    }
  }
  return out;
}
