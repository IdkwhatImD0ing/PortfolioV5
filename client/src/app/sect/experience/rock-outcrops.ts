import { BufferAttribute, BufferGeometry, Mesh, type Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";

// Contacts measured on the packed cliffs in world space. Half spans, relief
// (metres), strike from +Z, dip (degrees), recession per metre of rise and
// visible fraction of the western key. Keep the canopy and stair openings.
type Bed = readonly [number, number, number, number, number, number, number, number, number, number];
const GATE: Bed[] = [
  // Western shoulder. Cross the long seams between the old vertical fins.
  [-48.5,29.2,41.8,5.7,8,2.8,-22,21,.42,1],
  [-42.5,22.3,52.2,6,8,3.1,-24,9,.36,.84],
  [-39,30.4,50.4,3.25,5.71,2.16,17,14,.21,.43],
  [-38.8,35.7,50.1,3.9,2.73,1.85,9,23,.17,.58],
  [-36,38.9,47,4.2,3.6,1.9,-15,-27,.25,.61],
  [-34,33,50.8,5,4.4,2,-26,27,.45,.74],
  [-32.6,28.4,53.3,3.8,6.3,2.7,8,-12,.32,.45],
  [-31.8,22.3,53.9,5.7,3.1,2.4,-24,35,.34,.21],
  [-29.7,42.2,51.9,2.12,1.33,1.07,-23,21,.36,.94],
  [-27.2,42.6,50.3,2.4,1.16,1.2,12,-6,.41,.48],
  [-28.9,38.1,51.4,3.7,3.4,1.9,23,12,.35,.72],
  [-26.9,32.3,56.2,4.6,3,1.9,-17,29,.26,.82],
  [-26.5,28.1,56.3,3.1,7.2,2.2,-9,-24,.23,.54],
  [-26,22.3,56.4,5.8,4.9,2.1,-25,42,.45,.72],
  [-25.1,38.7,51.8,2.9,1.85,1.35,28,-21,.22,.51],
  [-22.7,31.9,55,3,4.1,1.65,32,-19,.28,.25],
  [-20.3,38.7,52.2,3.4,1.6,1.2,23,-18,.21,.19],
  [-19.6,35,53.1,2.1,3.2,1.25,34,-14,.25,.13],
  [-16.2,37.4,49,2.3,2.7,1.56,45,-11,.37,.18],
  [-17.8,28.4,52.2,3.1,5.8,2.2,33,-26,.55,.1],
  // East catches a low shaft of light between the red banners.
  [16.3,38.8,49,2.1,1.49,1.38,-38,23,.26,.91],
  [17.5,37.3,50.8,2.45,2.52,1.18,-31,11,.23,.99],
  [16.9,31.6,52.1,2.65,4.4,1.41,-35,7,.2,.36],
  [19.3,22.3,55.6,4.2,4.6,2.1,-27,16,.21,.15],
  [22.1,38.8,49.4,3.05,1.76,1.19,-27,-19,.41,.76],
  [23.7,34.9,51,3.1,4.7,2.1,-38,19,.26,.34],
  [20.6,28.4,51.1,2.2,3,1.25,-20,-14,.43,.1],
  [29.1,38.8,48.5,3.85,2.4,1.9,-15,29,.33,.67],
  [29.5,33,49.4,4.5,5.5,2.25,-33,7,.23,.48],
  [27.9,22.3,52.2,3.4,7.4,2.42,-32,-23,.27,.11],
  [36.2,28.4,51.1,4.2,6.7,2.9,-18,-8,.47,.31],
  [37.9,33.2,47.6,3.3,5.4,2.04,-15,31,.39,.34],
  [40.2,39.4,42.8,4.5,3.01,1.97,-22,14,.36,.53],
  [44.9,33.7,43.3,5.9,6.8,2.7,19,-19,.24,.28],
  [40.9,22.3,49.9,6.3,6.1,2.52,14,10,.4,.22],
  // The exposed cuts up against the stair itself. Leave the roots on the
  // bank below these shelves and all the stonework inside |x| = 10.6 clear.
  [-13.7,38.6,46.3,2.1,1.4,1.05,-8,-9,1.21,.92],
  [-13.86,37.14,48.4,1.71,.73,.72,-17,7,1.1,.72],
  [-13.35,35,50.1,2.2,2.8,1.23,5,6,1.14,.86],
  [-12.36,31.71,55.8,1.15,2.9,.74,3,-4,1.48,.95],
  [-13.61,30.15,55.9,1.95,2.48,1.42,12,-6,1.31,.57],
  [-12.52,26,64.4,1.24,3.44,1.09,4,-2,1.5,.51],
  [-13.73,21.1,68.9,1.94,4.29,.96,9,4,1.42,.79],
  [-12.42,20.03,73.4,1.34,2.18,1.25,7,-3,1.43,.67],
  [-12.93,14.83,80.5,1.63,4.87,1.11,1,4,1.46,.87],
  [13.98,38.38,47.65,2,1.87,1.16,-7,14,.84,.56],
  [13.07,34.71,50.8,1.83,2.1,1.25,-5,7,1.26,.24],
  [12.3,31.56,56,1.13,2.7,.85,-3,5,1.36,.13],
  [14.12,29.83,55.5,2.17,3.27,1.43,-12,7,1.21,.13],
  [12.77,26.8,62.48,1.59,3.24,1,-1,-3,1.42,.16],
  [13.36,21.2,69.9,2,4.03,1.21,-5,-4,1.39,.11],
  [12.8,15.9,79.21,1.52,4.1,.97,-5,-3,1.5,.06],
  // Low outcrops just past the gate. Pines grow on the crown behind them.
  [-28.5,40.1,-45.4,3.05,1.76,1.43,7,21,.65,.33],
  [-23.6,40.3,-45,3.5,1.19,1.21,-11,-9,.82,.1],
  [-18.3,41.5,-47.2,3.51,1.93,1.42,23,16,.77,.18],
  [-14.4,40.3,-47.3,2.7,1.58,1.14,19,-4,.54,.21],
  [-8.5,39.9,-51.7,3.4,1.25,1.2,15,12,.73,.45],
  [45,39.9,-28,2.8,1.57,1.2,-64,19,.67,.37],
  [46,39.6,-15,2.3,1.45,1.07,-78,-11,.59,.28],
  [74,40.2,-28,2.41,2.08,1.36,-37,23,.51,.62],
  [74,41.8,-33,2.72,2.3,1.94,-83,-16,.44,.84],
  // The shelf under the first pavilion straddles two chunks. This is the
  // projecting edge on gate.baked.A1.detail.rock.c2, then the scree above.
  [-79.1,30,-90.9,2.84,3.04,1.68,-48,-19,.29,.27],
  [-76.6,30.6,-88.6,2.41,2.32,1.96,-31,17,.41,.41],
  [-74.3,30.1,-84.2,2.82,2.24,2.13,-31,-12,.24,.54],
  [-74.6,26.2,-82.4,3.53,3.29,2.69,-24,16,.27,.69],
  [-72.7,28.8,-82.5,2.62,2.6,1.7,-11,8,.42,.43],
  [-69.3,29,-82.2,2.9,1.73,1.57,7,-18,.31,.57],
  [-69,28,-81.9,3.44,2.43,2.16,-9,14,.27,.49],
  [-66.7,28.7,-81.4,2.28,2.26,1.56,-31,-10,.21,.37],
  [-72.1,31,-87.7,1.73,1.01,1.27,7,13,.62,.21],
  [-70.6,30.7,-85.9,.86,.62,.76,23,-14,.31,.19],
  [-65.3,31,-90.8,2.27,1.24,1.58,-13,7,.57,.24],
  [-63.3,31.1,-92.6,1.39,.75,.84,29,-23,.61,.18],
  [-60.9,30.5,-89.2,1.92,.94,1.31,-21,-8,.42,.14],
  [-58.7,29.9,-86,1.03,.54,.85,-12,14,.33,.15],
];

const MIRROR: Bed[] = [
  // Cracked capstone and the joints below the bridge's final flight.
  [-114.7,71.3,-124.2,6,3.3,2.16,23,-17,.46,.82],
  [-114.9,66.8,-115.3,4.41,5.2,2.97,12,6,.4,.55],
  [-109.4,60.1,-119.3,4.13,6.2,3.07,6,-6,.34,.19],
  [-104.4,69.7,-121,4.7,2.4,2.16,-16,19,.28,.72],
  [-102,66.9,-119,4.1,4.2,2.21,8,21,.35,.26],
  [-103,60.3,-120.3,6.82,3.56,2.17,22,-18,.23,.17],
  [-97.1,70.9,-119.1,3.62,2.57,1.93,-22,24,.31,.94],
  [-92.7,71.1,-119.7,3.7,1.89,1.61,26,-16,.32,.47],
  [-94.9,60.6,-121.7,4.17,5.9,2.51,13,-19,.43,.2],
  [-88.4,55.8,-113.3,4.89,4.72,2,19,13,.36,.18],
  [-86.7,70.4,-123.8,3.36,2.31,1.59,21,-21,.28,.14],
  [-81.8,67.1,-124.9,3.85,4.66,2.37,31,8,.19,.19],
  [-85.6,54.4,-120.8,4.78,7.15,2.53,19,-10,.34,.26],
  [-79.8,68.6,-132.5,2.6,2.36,1.67,9,31,.39,.71],
  [-79.5,60.2,-130.1,4.13,6.41,2.3,14,-16,.28,.62],
  [-78.5,53.4,-128.4,4,5.24,2.17,23,-17,.16,.48],
  [-77.8,44.9,-126.1,4.17,6.5,2.47,14,-15,.25,.44],
  [-75,36.2,-123,4.28,3.29,2.8,9,11,.51,.19],
  [-66.8,68.4,-137.3,2.66,2.13,1.87,9,12,.32,.09],
  [-67.7,60.2,-134.1,2.6,6.4,2.1,17,-4,.25,.06],
  [-67.1,53.5,-132.3,3.6,4,2.3,11,-23,.22,.08],
  [-64,63,-136.8,4.27,4.43,2.69,23,-17,.26,.19],
  [-64,57,-134.9,3.9,5.41,2.82,21,8,.38,.15],
  [-62,49.5,-133.5,5.4,5.3,3.1,13,23,.31,.16],
  [-62.7,68.5,-138.1,4.07,2.73,1.91,-15,16,.35,.44],
  [-57.1,69.7,-135.6,3.66,3.22,2.75,-24,14,.24,.82],
  [-51.3,70.4,-135,4.43,3.53,2.11,4,26,.37,.65],
  [-45,67.3,-135.1,4.86,4.05,2.73,-9,-8,.32,.27],
  [-57.9,60.8,-133.9,4.7,4.2,2.11,-26,9,.31,.51],
  [-52.4,61.6,-130.4,3.15,3.94,2.12,-12,25,.26,.84],
  [-48.4,55.1,-131.7,4.6,6.1,2.65,-18,7,.23,.46],
  [-52.8,54.8,-131.5,3.31,5.6,2.62,-8,-14,.18,.62],
  [-44.2,55.8,-129.8,4.2,5.1,2.68,-19,12,.34,.34],
  [-40.2,66.4,-147.6,4.5,5.78,2.44,-21,19,.41,.11],
  // The apron at the foot of the western cliff, behind the lower trees.
  // A cascade of smaller fragments runs out along the two breaks in slope.
  [-111,35,-111,5,3.6,2.3,7,-14,.43,.34],
  [-106.6,36.3,-116.3,3.9,4.51,2.5,31,-23,.53,.26],
  [-103.6,36,-118.9,2.6,2.3,2.3,3,29,.72,.18],
  [-100.5,36.2,-119,4.9,4.62,3.2,-19,23,.56,.21],
  [-97.9,33.5,-116.3,2.8,1.89,2.42,14,-25,.62,.31],
  [-95.7,33.6,-116.5,1.6,1.23,.94,3,8,.67,.36],
  [-94,38,-120,5.74,3.96,3.9,-7,2,.7,.17],
  [-92,33.8,-117.4,4,2.83,2.1,18,25,.89,.22],
  [-86.3,33.9,-119.2,2.8,3.13,2.8,23,-18,.37,.16],
  [-83.9,39.7,-106.9,4.35,2.19,1.59,13,14,-.64,.26],
  [-79.6,37.9,-118.4,3.3,2.9,2.42,24,-14,.55,.2],
  [-75.1,35.1,-117.8,2.5,2.04,1.7,34,17,.45,.23],
  [-72.6,35,-118.9,1.46,1.23,1.05,21,11,.21,.22],
  // The same ledge north of the stream boundary. Loose stones at the
  // foot of the pines lead up into larger, sunlit beds on the far bank.
  [-67.5,32.8,-103.8,1.71,.92,1.68,33,-11,.43,.24],
  [-71.2,33.4,-107.1,2.92,1.58,1.37,41,14,.48,.21],
  [-76,33.9,-108.5,1.33,1.04,.97,16,-8,.43,.22],
  [-73.7,32.2,-96.6,1.98,.97,1.26,36,-13,.32,.16],
  [-80.8,31.1,-94.4,2.54,2.08,1.42,-38,18,.31,.28],
  [-82.4,28.3,-94.8,3.2,3.62,2.47,-49,-11,.39,.33],
  [-100.9,28,-110.8,5.46,4.24,2.9,-9,18,.94,.37],
  [-105.4,29.4,-113,3.87,3.83,2.54,8,-24,.69,.36],
  [-107.7,24.9,-109.5,4.16,3.08,1.89,-17,19,.65,.34],
  [-114.9,26.5,-113.3,6,5.18,3.7,-11,26,.86,.46],
  [-123.8,26.4,-115.8,5.81,4.87,3.86,-23,-9,.69,.58],
];

type Point = [number, number];

// Break a bedding plane with another joint. The two lips share the cut,
// so even a broad cleft closes inside the parent stone.
function cleave(poly: Point[], angle: number, bias: number): [Point[], Point[]] {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const proj = poly.map(([x, y]) => dx * x + dy * y);
  const split = Math.min(...proj) * bias + Math.max(...proj) * (1 - bias);
  const a: Point[] = [], b: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    const [x, y] = poly[i];
    (proj[i] < split ? a : b).push(poly[i]);
    if ((proj[i] < split) !== (proj[j] < split)) {
      const t = (split - proj[i]) / (proj[j] - proj[i]);
      const joint: Point = [x + t * (poly[j][0] - x), y + t * (poly[j][1] - y)];
      a.push(joint);
      b.push(joint);
    }
  }
  return [a, b];
}

function fracture(beds: Bed[], low: boolean, proxy = false) {
  // At most 15 cuts, each adding four corners to the original octagon.
  // Keep the arrays packed during chunk loading as well as on the GPU.
  const blocksPerBed = proxy ? 8 : 16;
  const corners = 8 + (blocksPerBed - 1) * 4;
  const rings = proxy ? 3 : 8;
  const capacity = beds.length * (corners * rings + blocksPerBed * 2);
  const points = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 4);
  const faces = new Uint16Array(beds.length * corners * rings * 6);
  // From the side the west stair buttress stands proud of the slope.
  // Keep its chipped lip on Low, especially across the long shaded cut.
  const west = low && beds===GATE &&
    !(typeof window!=="undefined" && /[?&]gateLip=0\b/.test(window.location?.search ?? ""));
  let count = 0, indices = 0;
  function tri(a: number, b: number, c: number) {
    faces[indices++] = a;
    faces[indices++] = b;
    faces[indices++] = c;
  }
  for (const [x, y, z, w, h, depth, strike, dip, slope, light] of beds) {
    const seed = Math.round(71231 * x + 32749 * y);
    const random = seededRandom(seed);
    const rand = (a: number, b: number) => a + random() * (b - a);
    const turn = strike * Math.PI / 180, pitch = dip * Math.PI / 180;
    const c = Math.cos(turn), s = Math.sin(turn), co = Math.cos(pitch), si = Math.sin(pitch);
    // Retain the plant-bearing ledges on both tiers, including their lips.
    const lip = west && x< -38 && y>=30;
    const coarse = proxy || low && !lip && (z < -300 || (z < -80 ? y < 61 : y < 31 || z < 0));
    const bias = rand(-.45, .34);
    const outline: Point[] = [
      [rand(-.91, -.47), -.91], [rand(.18, .73), -1], [1, rand(-.79, -.27)],
      [.91, rand(.37, .78)], [rand(.19, .71), 1], [rand(-.92, -.32), .91],
      [-1, rand(.14, .72)], [-.98, rand(-.73, -.24)],
    ];
    const blocks: Point[][] = [];
    function cut(poly: Point[], n: number) {
      if (n <= 0) {
        blocks.push(poly);
        return;
      }
      const direction = bias + rand(-.42, .42) + (random() < .46 ? Math.PI / 2 : 0);
      const [a, b] = cleave(poly, direction, rand(.23, .77));
      cut(a, n - 1);
      cut(b, n === 2 && random() < .4 ? 0 : n - 1);
    }
    const talus = z < -80 && y < 41;
    cut(outline, proxy ? (y > 65 ? 3 : y > 58 ? 2 : 1) : talus ? (w < 1.4 ? 1 : w < 3 ? 2 : 3) : w > 2 && random() > .37 ? 4 : 3);
    for (const poly of blocks) {
      let u = 0, v = 0;
      for (const [a, b] of poly) { u += a; v += b; }
      u /= poly.length;
      v /= poly.length;
      const rough = rand(.59, 1.06), tilt = rand(-.32, .38), rise = rand(-.3, .28);
      const tint = rand(.83, 1.22), bevel = rand(.13, .36);
      const moss = proxy && y > 65 && v > .12 ? rand(.16,.42) : v > .35 && random() < .37 ? rand(.17, .39) : 0;
      const wear = random() ** 2;
      // Local facet slopes transformed by the same pitch and strike as the
      // bed. The existing material expects incident light baked into RGBA.
      const vertex = (a: number, b: number, front: number, ao: number, nx: number, ny: number) => {
        // Distortion shared across adjacent lips bends a fissure in concert.
        // Keep it small at the stair and on the thin slates.
        const i = a + .063 * Math.sin(7 * b + 2 * a + y) + .028 * Math.sin(14 * b + 5 * a);
        const j = b + .057 * Math.sin(5 * a + 4 * b + z) + .021 * Math.sin(13 * a - 3 * b);
        const right = i * w * co - j * h * si;
        const up = i * w * si + j * h * co;
        const out = depth * (front + .081 * Math.sin(a * 8 + b * 11)) - slope * up;
        points[count * 3] = x + c * right + s * out;
        points[count * 3 + 1] = y + up;
        points[count * 3 + 2] = z - s * right + c * out;
        const lateral = co * nx - si * ny, vertical = slope + si * nx + co * ny;
        const norm = 1 / Math.sqrt(1 + lateral * lateral + vertical * vertical);
        const key = Math.max(0, (-.94 * (s + c * lateral) + .145 * vertical + .32 * (c - s * lateral)) * norm);
        const sky = .053 + .037 * vertical * norm + light * .038;
        // Diffuse bounce dominates the old ledges under the overhanging
        // mirror escarpment. Narrower gaps still carry a slice of sun.
        const inset = y > 42 && z < -109 && z > -171;
        const warm = key * light * (inset ? .68 : 1);
        const albedo = ao * tint;
        colors[count * 4] = (sky + .36 * warm) * albedo * (1 - .41 * moss);
        colors[count * 4 + 1] = (sky + .21 * warm) * albedo;
        colors[count * 4 + 2] = (sky + .126 * warm) * albedo * (1 - .86 * moss);
        colors[count * 4 + 3] = 1;
        return count++;
      };
      const height = (a: number, b: number) => rough - .58 * Math.max(a * a, b * b) - .24 * (a * a + b * b)
        + (a - u) * tilt + (b - v) * rise;
      const mx = -tilt * depth / w, my = -rise * depth / h;
      const top = vertex(u, v, height(u, v) + .053, 1, mx, my);
      const base = vertex(u, v, -1.16, .2, 0, 0);
      // Each joint is a sunk wall, narrow broken lip and a less eroded
      // cheek. Chipping only the lip keeps the fractures from opening up.
      const stride = proxy && y < 65 ? 2 : coarse ? 3 : 4;
      const edges = poly.length * (coarse ? 1 : 2);
      const first = count;
      for (let i = 0; i < edges; i++) {
        const k = coarse ? i : i >> 1;
        const [a, b] = poly[k], [f, g] = poly[(k + 1) % poly.length];
        const t = !coarse && i % 2 ? rand(.32, .68) : 0;
        const p = a + t * (f - a), q = b + t * (g - b);
        const du = p - u, dv = q - v;
        const len = 1 / Math.max(.01, Math.sqrt(du * du + dv * dv));
        const dx = du * len, dy = dv * len;
        const gap = rand(-.14, .012) + wear * .11, lip = gap + rand(.4, 1.15) * bevel;
        const d = height(p, q) + rand(-.078, .073);
        const crease = .17 + .56 * wear + .27 * random();
        if (!coarse) vertex(p - lip * du, q - lip * dv, d, rand(.77, 1.08), mx + .18 * dx, my + .18 * dy);
        vertex(p - gap * du, q - gap * dv, d - crease * .12, 1 - crease * .27, mx + crease * dx, my + crease * dy);
        if (stride > 2) vertex(p, q, d - rand(.14, .28), 1 - .82 * crease, mx + 2 * crease * dx, my + 2 * crease * dy);
        vertex(p, q, -1.04, .34, 3 * dx, 3 * dy);
        const l = first + i * stride, r = first + (i + 1) % edges * stride;
        tri(top, l, r);
        tri(base, r + stride - 1, l + stride - 1);
        for (let j = 1; j < stride; j++) {
          tri(l + j - 1, l + j, r + j);
          tri(l + j - 1, r + j, r + j - 1);
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(points.subarray(0, count * 3), 3));
  g.setAttribute("color", new BufferAttribute(colors.subarray(0, count * 4), 4));
  g.setIndex(new BufferAttribute(faces.subarray(0, indices), 1));
  g.computeBoundingSphere();
  return g;
}

/** The first gate looks straight at this broken lip above the treeline.
 * Keep the painted contours until the full cliff and canopy arrive. */
export function mirrorCrest() {
  return fracture([
    ...MIRROR.filter(bed => bed[1] > 40),
    // Where the upper eastern rim and the stair meet the untextured
    // stand-in, continue the rock line into the first patches of trees.
    [-48.7,67.7,-131.4,4.3,3.2,2.5,-6,23,.32,.73],
    [-43.1,63.1,-134.8,5.4,4.1,2.56,14,-29,.28,.31],
    [-41.7,65.3,-141.7,3.3,3.1,2.11,19,12,.37,.17],
    [-39.8,61.1,-143.2,4.4,4.2,3.22,47,17,.11,.24],
    [-38.1,56.1,-147.8,4.7,6.1,3.24,5,-12,.24,.11],
    [-37.6,51.4,-154.2,4.8,6.7,2.95,25,-15,.33,.09],
    [-34.7,61.4,-161.2,4.8,4.4,3.1,22,17,.23,.19],
    [-34.1,54.6,-164.6,4.1,4.7,3.1,39,-21,.31,.16],
    [-32.9,50.8,-171.1,4.9,6.7,3.5,25,26,.19,.04],
    [-34.5,60.2,-180.7,4.3,3.1,2.1,16,-17,.62,.11],
    [-39.7,43,-153,4.9,6.1,3.2,31,-18,.34,.09],
    [-42.7,45,-139,4.3,5.7,3.6,28,31,.23,.12],
    [-48.4,47.3,-134,4.9,5.4,3.11,17,-23,.26,.16],
  ], true, true);
}

// The curving ramp lands between two flutes of the library escarpment.
// Offset in the last stair's frame. q increases out into the valley.
const LIBRARY: Bed[] = ([
  [-10.8,160.55,2.3,3.77,2.88,2.51,-6,-8,.48,.98],
  [-7.53,161.86,2.62,2.44,2.25,2.61,8,-16,.42,.64],
  [-5.11,161.41,2.43,1.76,2.58,1.84,11,9,.26,.74],
  [-10.05,153.4,5.11,4.58,6.1,3.78,-14,-13,.41,.89],
  [-6.75,155.93,4.69,2.67,3.64,2.91,-7,3,.19,.47],
  [-4.72,157.08,4.67,1.19,3.41,1.61,8,14,.43,.61],
  [-6.69,147.41,8.35,3.52,6.65,3.1,7,-12,.62,.73],
  [-11.7,142.12,8.58,3.72,6.53,3.77,-8,17,.39,.54],
  [-9.5,138.58,10.6,2.21,4.54,3.2,-11,-9,.41,.83],
  [-6.31,134.51,13.28,3.13,7.34,3.1,11,-3,.61,.39],
  [8.42,159.71,2.83,3.41,4.27,3.15,13,-11,.46,.52],
  [5.41,162.49,2.21,1.88,1.85,1.76,-9,12,.31,.37],
  [5.91,157.21,4.5,2.48,4.78,2.14,-4,-8,.29,.43],
  [8.11,151.58,6.14,3.45,5.21,2.91,-9,12,.41,.67],
  [6.18,144.66,9.54,2.83,6.43,3.42,13,12,.37,.41],
  [9.43,140.56,9.98,2.61,6.57,3.17,11,4,.45,.51],
  [6.87,133.41,13.77,3.42,7.57,3.58,6,13,.51,.53],
] as Bed[]).map(([u,y,q,w,h,d,turn,dip,slope,sun]) => [
  81.33 + .454*u - .891*q, y, -742.77 + .891*u + .454*q, w,h,d,turn-63,dip,slope,sun,
]);

// Broken greenstone just short of the anchor stones. Cross the grassy
// cliff's long triangular ridges with short fissures and shifted caps.
const FORGE: Bed[] = [
  [57.3,97.37,-364,2.83,1.57,1.5,-33,18,.46,.31],
  [57.1,95.7,-367.8,2.29,1.36,1.11,-49,14,.21,.53],
  [58.6,95.96,-367,1.71,1.2,1.12,-41,31,.47,.27],
  [60.2,95.64,-368.13,1.98,1.07,1.56,-32,11,.51,.26],
  [61.4,95.15,-369.4,1.42,.64,1.16,-73,32,.26,.14],
  [62.7,94.72,-370.3,2.21,.81,.83,-17,12,.48,.46],
  [64.1,94.6,-370.8,1.54,.69,.78,-37,15,.39,.53],
  [58.1,94.49,-372.7,2.34,1.76,1.58,-35,31,.64,.51],
  [60.1,95.43,-373.2,1.85,1.36,1.27,-54,18,.56,.45],
  [61.9,94.9,-374.4,1.28,.84,1.26,-33,27,.42,.54],
  [64.5,94.51,-374.8,1.77,.82,1.03,-44,17,.35,.29],
  [66.9,94.84,-374.1,1.33,.68,.91,-29,8,.48,.36],
  [69.4,94.54,-374.9,1.46,.68,.8,-37,17,.56,.59],
];

export function addOutcrops(scenes: readonly Object3D[], id: string, low: boolean) {
  const beds = id === "gate" ? GATE : id === "mirror" ? MIRROR :
    id === "forge" ? FORGE : id === "library" ? LIBRARY : null;
  if (!beds) return;
  for (const scene of scenes) {
    const rock = scene.getObjectByName(`bakedcraft${id}rock`) ?? scene.getObjectByName(`baked.craft.${id}.rock`);
    if (!(rock instanceof Mesh)) continue;
    const mesh = new Mesh(fracture(beds, low), rock.material);
    mesh.name = `sect.outcrops.${id}`;
    scene.add(mesh);
    return mesh;
  }
}
