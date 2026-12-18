import { BufferAttribute, Vector3, type Mesh, type Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { crown, jade, sprig, tuft, willow, type Random, type Root } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { stem } from "./garden-trees";

// Both packed summits have the same three contiguous runs. The old
// pinnacle is 48 m tall. The 28 narrow fins around its head and the
// grass cap are separate. The bird, silk and bell have their own meshes.
const sources = [
  {
    name: "bakedcraftsummitrock", points: 24498, faces: 37246, start: 32518, end: 37246,
    hash: -1138863371, anchor: [-3.3283, 325.8471, -1456.15],
  },
  {
    name: "summitbakedA0detailrockc0", points: 34043, faces: 31898, start: 0, end: 17950,
    hash: 436075990, anchor: [-5.8923, 327.7519, -1456.5977],
  },
  {
    name: "summitbakedA0detailgroundc0", points: 4722, faces: 4552, start: 0, end: 864,
    hash: 586559919, anchor: [-4.3572, 327.7227, -1457.8834],
  },
];

/** Keep all three surfaces until the fit and its replacement are complete.
 * The grass worker reads the full index, including faces outside drawRange.
 * Give it the same surviving triangle runs as the renderer and raycaster. */
function* fit(root: Object3D) {
  const parts: Mesh[] = [];
  root.traverse(node => {
    if ((node as Mesh).isMesh && sources.some(s => s.name === node.name.replaceAll(".", ""))) {
      parts.push(node as Mesh);
    }
  });
  if (parts.length !== sources.length) return;
  const edits: (() => void)[] = [];
  for (const { name, points, faces, start, end, hash, anchor } of sources) {
    const part = parts.find(m => m.name.replaceAll(".", "") === name);
    if (!part) return;
    const g = part.geometry, p = g.attributes.position, ix = g.index;
    if (!ix || ix.count !== faces * 3 || p?.count !== points || g.groups.length) return;
    part.updateWorldMatrix(true, false);
    const a = new Vector3().fromBufferAttribute(p, ix.getX(start * 3)).applyMatrix4(part.matrixWorld);
    if (a.distanceTo(new Vector3().fromArray(anchor)) > .002) return;
    let h = 2166136261;
    const src = ix.array;
    for (let i = start * 3; i < end * 3; ++i) {
      if ((i & 4095) === 0) yield;
      h = Math.imul(h ^ src[i], 16777619);
    }
    if (h !== hash) return;
    const kept = start === 0 ? src.subarray(end * 3) : src.subarray(0, start * 3);
    edits.push(() => g.setIndex(new BufferAttribute(kept, 1)));
  }
  return () => { for (const apply of edits) apply(); };
}

// Coordinates in the survey are relative to the crown at x=-6, z=-1456.
// Y is the scene elevation, in metres. Positive z faces the approach.
const basalt: Tint = [.142, .148, .16];
const quartz: Tint = [.201, .197, .184];
const slate: Tint = [.161, .163, .16];
const schist: Tint = [.156, .145, .136];
const heath: Tint = [.104, .153, .07];
const bark: Tint = [.092, .067, .045];
const sat = (v: number) => Math.max(0, Math.min(1, v));
const fault = (a: number) => 4 * Math.abs(a - Math.floor(a) - .5) - 1;

/** The last two metres pitch towards the silk. It coils on a ledge
 * at 327.87 and slips over the edge at 327.55 to the brass bell. */
function shelf(x: number, z: number) {
  return 327.88 + .026 * x - .223 * (z - 1.13) - .23 * Math.max(0, -z);
}

// The shaft follows the original hill down into the shoulder. A wide
// lower section tilts back into it. At the top the rock projects over
// the hollow, then shears back sharply under the hanging ribbon.
// Height, width, depth, eastward and southward slip, sky exposure.
const beds = [
  [279.65, 1.56, 1.58, .42, -3.19, .35],
  [289.14, 1.49, 1.59, .38, -2.67, .57],
  [299.23, 1.48, 1.47, .42, -1.97, .69],
  [305.81, 1.36, 1.43, .29, -1.63, .76],
  [310.31, 1.32, 1.36, .22, -1.27, .62],
  [315.03, 1.26, 1.41, .18, -.82, .7],
  [318.57, 1.27, 1.31, .09, -.48, .76],
  [321.04, 1.12, 1.16, .04, -.3, .55],
  [323.21, 1.2, 1.18, -.01, -.25, .73],
  [324.29, 1.12, 1.1, .08, -.34, .56],
  [325.71, .96, .86, .14, -.32, .47],
  [326.51, .93, .87, .06, -.16, .41],
  [326.93, 1.07, 1, .04, -.05, .52],
  [327.29, 1.07, 1.02, .02, 0, .81],
  [327.54, .96, 1, 0, 0, .92],
  [327.83, .81, .8, 0, 0, .89],
  [327.92, .53, .52, 0, .04, .71],
];
const coast = [
  [2.21, -.8], [2.23, .33], [1.56, 1.83], [.94, 2.14], [.36, 2.1],
  [-.2, 2.27], [-.86, 2.42], [-1.27, 2.26], [-1.58, 1.94], [-2.23, 1.33],
  [-2.35, .89], [-2.21, .26], [-2.36, -.69], [-1.57, -1.95], [-.54, -2.44],
  [.61, -2.52], [1.67, -2.04],
];

function* pillar(stone: GardenMesh, low: boolean) {
  const steps = low ? 2 : 4, sides = coast.length * steps;
  const base = stone.vertex(-5.6, 279.49, -1459, basalt, 1, 0, -1, 0);
  for (const [row, [level, width, depth, east, south, sky]] of beds.entries()) {
    const first = stone.count;
    for (let j = 0; j < sides; ++j) {
      const k = Math.floor(j / steps), t = (j % steps) / steps;
      const [ax, az] = coast[k], [bx, bz] = coast[(k + 1) % coast.length];
      const q = k + t;
      const slip = .51 * fault(.22 * q - .064 * level) + .31 * fault(.61 * q + .113 * level);
      const weather = .12 * fault(.78 * q + .12 * level) + .044 * fault(1.82 * q + .39 * level);
      const offset = sat((327.31 - level) * .72);
      const wx = ax + t * (bx - ax), wz = az + t * (bz - az);
      const x = wx * (width + weather * offset) + east + offset * .27 * slip;
      const z = wz * (depth + weather * offset) + south - offset * .18 * slip;
      const pitch = .21 * wx - .086 * wz + .41 * slip + .29 * weather;
      const upper = row >= 13;
      const y = upper ? shelf(x, z) + [-.29, -.052, -.006, 0][row - 13]
        : level + pitch * sat((327 - level) * .84);
      const open = sat(sky + weather + .13 * slip);
      const v = stone.vertex(x - 6, y, z - 1456, slate, .7 + .26 * open + .31 * weather,
        wx, upper ? 1.44 * (row - 13) : .12, wz, open);
      if (!row) stone.index.push(base, v, first + (j + 1) % sides);
    }
    if (row) stone.join(first - sides, first, sides);
    yield;
  }
  const cap = stone.vertex(-6, 328.08, -1456, slate, .73, 0, 1, 0, .6);
  for (let i = 0; i < sides; ++i) stone.index.push(cap - sides + i, cap, cap - sides + (i + 1) % sides);
}

// Successive courses share the same dip. Long near-vertical breaks
// continue across them, offset by an occasional transverse joint.
// X, Z, upper and lower elevation, half-span along the face, reach
// into and out of the cliff, facing in radians, lateral shear.
const ribs = [
  [ .13, -.57, 329.2, 327.56, 1.13, 1.02, 1.73, -.17],
  [-.28, -.63, 328.58, 327.31, 1.46, 1.19, 1.66, .16],
  [1.28, -.91, 328.4, 326.64, 1.45, .79, .42, -.33],
  [-1.37, -.83, 328.51, 326.97, 1.1, .8, 2.97, .21],
  [-.34, -1.98, 328.3, 325.9, 1.53, .87, -1.87, .18],
  [-1.64, .63, 327.84, 326.21, 1.09, .76, 2.67, -.31],
  [-2.09, .76, 327.52, 326.84, 1.34, .91, 2.64, -.32],
  [-2.01, .64, 326.94, 324.62, 1.45, .81, 2.73, -.15],
  [-1.79, 1.38, 326.52, 322.2, .77, .77, 2.24, -.22],
  [-2.13, -.76, 327.37, 323.58, 1.26, .79, -2.97, -.27],
  [-2.39, -.08, 325.53, 318.21, 1.11, .87, 3.12, -.35],
  [-1.88, -1.95, 327.76, 321.97, 1.04, .68, -2.46, .33],
  [1.18, 1.34, 327.94, 326.81, 1.12, .97, 1.02, .12],
  [1.89, .42, 327.65, 324.95, 1.66, 1.04, .29, .19],
  [2.15, -.88, 326.85, 321.7, 1.55, 1.09, -.35, .36],
  [1.01, 1.69, 326.96, 322.19, .98, 1.31, .96, -.32],
  [.72, 1.74, 326.57, 324.63, .96, .89, 1.36, -.21],
  [1.64, -1.79, 327.52, 323.64, 1.58, .72, -.84, -.25],
  [-.48, 1.82, 325.43, 321.17, 1.64, .83, 1.67, .32],
  [-1.21, 1.61, 325.26, 324.35, .98, .99, 1.91, .1],
  [-1.96, 1.41, 324.67, 320.88, 1.24, .87, 2.46, .24],
  [1.57, 1.74, 324.4, 320.03, 1.49, 1.09, .77, .35],
  [-.76, -2.41, 326.72, 318.63, 1.63, .79, -1.9, -.51],
  [-1.28, 1.77, 323.72, 316.72, 1.45, 1.11, 2, .56],
  [.26, 1.95, 323.04, 319.18, 1.56, 1.03, 1.38, .39],
  [2.47, .29, 324.57, 317.15, 1.75, 1.04, .06, -.35],
  [-2.25, 1.18, 321.64, 312.32, 1.45, .98, 2.39, .21],
  [-2.54, -1.36, 322.39, 313.42, 1.54, .96, -2.79, -.41],
  [1.65, 1.42, 321.19, 311.67, 1.41, 1.35, .98, .46],
  [.4, 1.67, 320.36, 307.18, 1.66, 1.11, 1.71, .45],
  [-1.64, 1.19, 318.23, 303.56, 1.31, .94, 2.08, -.26],
];

const facet = [
  [.69, -.79], [1, -.26], [.88, .64], [.43, .96], [-.23, 1.02],
  [-.84, .71], [-1, .12], [-.81, -.58], [-.28, -.94],
];
// Height through each slab, radius, outward shift and opening to sky.
const rings = [
  [0, .61, -.36, .32], [.12, .85, -.21, .49], [.45, .93, -.08, .72],
  [.79, 1, .03, .81], [.915, .98, .07, .91], [.977, .86, .046, .97],
  [1, .61, 0, .84],
];
const seat = [...rings.slice(0, -1), [.994, .76, .018, .91], [1, .52, 0, .79]];
const granite = [slate, basalt, quartz, slate, schist, slate, basalt];

/** Follow each split around the entire block. Lower rings turn under
 * ledges. Cutting across a corner offsets its silhouette but leaves the
 * sheltered fissure and the neighbouring course behind it intact. */
function slab(
  stone: GardenMesh, spec: readonly number[], seed: number, low: boolean, small = false,
) {
  const [cx, cz, top, bottom, span, reach, yaw, shear] = spec;
  const c = Math.cos(yaw), s = Math.sin(yaw), perch = seed === 0;
  const tint = granite[seed % granite.length], height = top - bottom;
  const steps = small ? 1 : low || height > 5 ? 2 : 3;
  const sides = facet.length * steps, first = stone.count;
  const beneath = stone.vertex(-6 + cx, bottom, cz - 1456, tint, .49, 0, -1, 0, .26);
  const form = seededRandom(3127 + seed), phase = form() * 23;
  const chalk = .8 + .34 * form();
  const slope = .16 + .06 * form(), dip = .073 + .093 * form();
  let last = 0;
  const root = { x: 0, y: 0, z: 0 };
  for (const [row, [t, radius, shift, sky]] of (perch ? seat : rings).entries()) {
    if ((row === 2 || row === 4) && (small || (low && !perch))) continue;
    const start = stone.count;
    for (let i = 0; i < sides; ++i) {
      const k = Math.floor(i / steps), f = i % steps / steps;
      const a = facet[k], b = facet[(k + 1) % facet.length];
      const q = k + f, u = a[0] + f * (b[0] - a[0]), v = a[1] + f * (b[1] - a[1]);
      const ridge = fault(q * .448 + phase + .084 * t);
      const tooth = fault(.817 * q + phase + .37 * t);
      const nick = fault(.621 * q + .08 * phase + t * 1.79);
      const scale = radius * (1 + .136 * ridge + .064 * tooth + .085 * nick);
      const wx = span * u * scale + shear * (t - 1);
      const wz = reach * (v * scale + shift);
      let x = cx + wx * s + wz * c, z = cz - wx * c + wz * s;
      const pitch = slope * (x - cx) - dip * (z - cz);
      const cut = Math.min(.49, height * .21, span * .31) * (.38 * ridge + .39 * tooth + .22 * nick);
      const h = bottom + t * height;
      let y = h + pitch + cut;
      // Wear back the leading edge. The last ring seats the original
      // talons on a small shoulder before the granite rolls away.
      if (perch && row >= 3) {
        const d = Math.hypot(x - cx, z - cz);
        if (row === 7) {
          x = cx + .64 * (x - cx) / d;
          z = cz + .68 * (z - cz) / d;
          y = top - .013 * sat((z + .21) * 3.2);
        } else {
          const radius = Math.max(d, row === 6 ? .754 : .91);
          x = cx + radius * (x - cx) / d;
          z = cz + radius * (z - cz) / d;
          y = h - .117 + (.54 - .082 * (row - 3)) * (pitch + cut) - .058 * Math.max(0, z - cz);
        }
      }
      const topEdge = row >= 6, upper = row >= 5;
      const face = upper ? topEdge ? 5 : .89 : row === 0 ? -.79 : .083;
      const open = sat(sky + .095 * tooth + .17 * ridge + .087 * nick);
      const gain = chalk * (.61 + .44 * open + .13 * tooth + .056 * nick);
      const id = stone.vertex(x - 6, y, z - 1456, tint, gain,
        u * s + c * v, face, v * s - c * u, open);
      if (!row) stone.index.push(beneath, id, start + (i + 1) % sides);
      if (topEdge && i === 4 * steps) {
        root.x = x - 6;
        root.y = y - .056;
        root.z = z - 1456;
      }
    }
    if (start > first + 1) stone.join(last, start, sides);
    last = start;
  }
  const cap = stone.vertex(cx - 6, top, cz - 1456, tint, perch ? .69 : .94, 0, 1, 0, perch ? .71 : .89);
  for (let i = 0; i < sides; ++i) stone.index.push(last + i, cap, last + (i + 1) % sides);
  return root;
}

/** A pair of low windswept junipers, anchored in different seams.
 * Keep the bird's tail and the white silk clear from both sides. */
function* juniper(
  wood: GardenMesh, leaves: GardenMesh, root: Root, yaw: number, scale: number,
  low: boolean, seed: number,
) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u: number, y: number, v: number) => new Vector3(
    root.x + scale * (c * u - s * v), root.y + y * scale, root.z + scale * (s * u + c * v),
  );
  const random = seededRandom(seed);
  const tree = [
    at(-.2, -.16, .02), at(.06, .13, -.07), at(.28, .21, .04),
    at(.48, .16, .08), at(.8, .37, -.05), at(1.08, .42, .02), at(1.16, .62, .02),
  ];
  stem(wood, tree, [.071, .062, .053, .045, .033, .021, .009].map(x => x * scale),
    bark, low ? 5 : 7, random);
  for (let i = 1; i < tree.length; ++i) {
    const sign = i % 2 ? 1 : -1;
    const end = tree[i].clone().add(at(.14, .09 + random() * .17, sign * (.21 + random() * .19)).sub(at(0, 0, 0)));
    const middle = tree[i].clone().lerp(end, .47);
    middle.y -= .057 * scale;
    stem(wood, [tree[i], middle, end], [.026 * scale, .017 * scale, .008 * scale], bark, 5, random);
    const radius = scale * (i === 6 ? .32 : .41);
    crown(leaves, end, radius, radius * .53, i % 3 ? jade : heath, low,
      seededRandom(seed + i), undefined, true);
    yield;
  }
}

function hanging(wood: GardenMesh, leaves: GardenMesh, p: Root, yaw: number, size: number, low: boolean, random: Random) {
  const foot = new Vector3(p.x, p.y, p.z), x = Math.cos(yaw), z = Math.sin(yaw);
  const elbow = foot.clone().add(new Vector3(.087 * x, .17, .087 * z));
  const side = elbow.clone().add(new Vector3(.239 * x, .067, .239 * z));
  stem(wood, [foot, elbow, side], [.032, .021, .011], bark, 4, random);
  crown(leaves, side, size * .83, size * .62, heath, low, random, undefined, true);
  for (let i = 0; i < (low ? 6 : 15); ++i) {
    const length = size * (.54 + .61 * random());
    const a = yaw + 2.25 * (random() - .5);
    const drape = i % 4 !== 0;
    sprig(leaves, side, a, length * .72, length * (drape ? -.97 : .23),
      drape ? 14 : 4, i % 3 ? jade : willow, .71 + .51 * random(), .33, random);
  }
}

/** All new rock faces share the highland's moon depth, mineral scans
 * and Low noise fallback. Stem and leaf batches use the same valley
 * wind as the trees at the foot of the cliff. */
export function* condorPerch(
  root: Object3D, stone: GardenMesh, wood: GardenMesh, leaves: GardenMesh, low: boolean,
) {
  const trim = yield* fit(root);
  if (!trim) return;
  yield* pillar(stone, low);
  const roots: Root[] = [];
  for (const [i, rib] of ribs.entries()) {
    roots.push(slab(stone, rib, i, low));
    yield;
  }
  for (const i of [3, 5, 6, 8, 10, 12, 13, 17, 19, 21, 23, 24, 26]) {
    const p = roots[i], yaw = ribs[i][6];
    const random = seededRandom(813 + i);
    for (let j = 0; j < (low ? 1 : 3); ++j) {
      const run = (random() - .5) * (j ? 1.17 : .47);
      const width = .1 + random() * (j ? .17 : .38);
      const x = p.x + 6 + run * Math.sin(yaw), z = p.z + 1456 - run * Math.cos(yaw);
      slab(stone, [x, z, p.y + .11 + width * .36, p.y - width - .18,
        width, width * .74, yaw + random() - .5, .043], 93 + i * 3 + j, low, true);
    }
    yield;
  }
  yield* juniper(wood, leaves, roots[13], -.19, 1.03, low, 4827);
  yield* juniper(wood, leaves, roots[10], 2.72, .92, low, 9810);
  for (const [i, size] of [
    [2, .44], [4, .73], [5, .51], [6, .47], [8, .47], [11, .66], [12, .48],
    [14, .5], [17, .59], [19, .52], [21, .64], [23, .68], [24, .37], [26, 1.03], [28, .88],
  ]) {
    const p = roots[i], yaw = ribs[i][6], seed = 5721 + i;
    hanging(wood, leaves, p, yaw, size, low, seededRandom(seed));
    if (i < 13) tuft(leaves, p, size * .54, low ? 9 : 17, willow, seededRandom(seed + 43), true);
    yield;
  }
  trim();
}
