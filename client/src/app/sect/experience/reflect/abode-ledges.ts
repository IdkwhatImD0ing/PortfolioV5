import { Vector3, type Object3D } from "three";
import { SPUR } from "@/lib/sect/cascade";
import { seededRandom } from "@/lib/sect/travel";
import { cascadeBasalt } from "./cascade-basalt";
import { cascadePillarTier, sculptCascadePillars } from "./cascade-pillars";
import { stem } from "./garden-trees";
import { crown, ginkgo, jade, sprig, tuft, willow, type Random } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";

// Same horizontal axes as the measured fall in pour.ts. a = across the
// lip, o = out of the rock, h = height above the lip, all in metres.
const C = 0.75939988, S = 0.65062418;
const point = (a: number, h: number, o: number) => ({
  x: 214.082 + a * C - o * S, y: 296.005 + h, z: -1346.046 + a * S + o * C,
});
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const unit = (x: number) => Math.max(0, Math.min(1, x));

// Soundings into the packed cliff, with the old ledges and planting
// excluded. Each across station samples h = 8, 0, -16, -30, -46 m.
// The centre slot is the almost vertical face behind the stream.
const wall = [
  [-61, 16, 16, 16.4, 16.8, 17.3], [-55, 11, 11, 12.5, 13.1, 14.1],
  [-51, 8.5, 8.6, 10.4, 11, 9.7], [-47, 7, 7, 7.6, 8.8, 8.5], [-45, 5.3, 5.4, 6.8, 7.1, 7],
  [-41, 2.8, 2.7, 4.9, 4.7, 5.7], [-39, 1, 0.3, 4.1, 4, 5],
  [-36, -0.1, -1, 0.4, 1.4, 1.2], [-31, -0.9, -0.5, 1, 1.3, 1.3],
  [-29, 0.1, 0.2, 0.5, 1.3, 1.3], [-26, -1, -0.8, -0.83, 1.2, 1.2],
  [-22, -3.9, -2.5, -1.5, 1.3, 1.3], [-15, -3.7, -3.3, -2, 1.2, 1.3],
  [-11, -5.7, -4.8, -1.9, 1.2, 1.2], [-7, -4.7, -5.1, -2.3, 1.2, 1.2],
  [-5, -5.6, -2.4, -1.9, 0.55, 0.6], [-3, -4.1, -0.6, -0.6, -0.5, -0.6],
  [3, -3.2, -0.6, -0.5, -0.6, -0.5], [5, -0.8, 0.3, 1, 1.1, 1],
  [7, -0.3, -1.1, 0.7, 1.7, 2.7], [9, 2.6, 1.9, 2.3, 1.4, 2.7],
  [11, 4, 3.7, 4.6, 3.2, 2.6], [15, 5.3, 4.9, 5.9, 4.95, 4.6],
  [17, 5, 4.1, 4.7, 4.7, 5.6], [19, 4.3, 4.6, 6.6, 6.9, 7.2],
  [21, 6.2, 8.2, 9.1, 9.4, 9.2], [26, 12, 12, 12.2, 12.4, 12.9],
];

function cut(a: number, h: number) {
  const j = h > 0 ? 1 : h > -16 ? 2 : h > -30 ? 3 : 4;
  const t = j === 1 ? 1 - h / 8 : j === 2 ? -h / 16 : j === 3 ? (-16 - h) / 14 : (-30 - h) / 16;
  let i = 1;
  while (i < wall.length - 1 && wall[i][0] < a) ++i;
  const l = wall[i - 1], r = wall[i];
  return mix(mix(l[j], l[j + 1], t), mix(r[j], r[j + 1], t), (a - l[0]) / (r[0] - l[0]));
}

// The wide buttresses, split by two sets of narrower joints below.
// The lip has a raised right shoulder, the foot an undercut left bank.
const spurs = [
  [-51.1, -24, 5.6, 16, 3.1, .23], [-45.3, -32, 8, 8, 2, .37],
  [-37, -7, 4.9, 21, 2.8, .18], [-33.4, -43, 5, 8, 3.6, -.14],
  [-31.4, -22, 7, 9, 1.6, -.34], [-25, -6.4, 10, 4.3, 2.6, -.52],
  [-19, -21, 11.2, 9, 3.8, .27], [-11.1, -15, 4.3, 18, 3.5, .09],
  [-6.75, -6, 5.2, 7, 3, .16], [-6.2, -27, 4, 8, 3.5, -.22],
  [-4.9, -42, 3, 5, 2.8, .18], [5.4, -7.5, 4.3, 6.2, 2.4, -.26],
  [7.2, -29.6, 4.7, 12, 4, .2], [8.9, -45, 4.4, 6, 4.2, .4],
  [11.7, -28, 4.3, 16, 2.3, -.094], [17, -24, 3.8, 17, 3.5, -.08], [21, -39, 5.7, 20, 2.8, .19],
];

function relief(a: number, h: number) {
  let k = 0;
  for (let i = 0; i < spurs.length; ++i) {
    const s = spurs[i];
    const v = (h - s[1]) / s[3];
    if (Math.abs(v) >= 1) continue;
    const u = (a - s[0] - s[5] * (h - s[1])) / s[2];
    k += Math.max(0, 1 - u * u - v * v) * s[4];
  }
  return k;
}

function keep(a: number, h: number) {
  // Leave the inscription, lintel, round entrance and projecting pavilion
  // seated against the original rock. Fade the additions back into it.
  const letters = Math.max(Math.abs(a + 41.88) - 2.29 - .19 * Math.sin(.97 * h),
    Math.abs(h + 16.2) - 8.81 + .35 * Math.sin(a * 1.03));
  const door = Math.min(Math.hypot(a + 22.9, h + 37) - 4.68,
    Math.max(Math.abs(a + 22.9) - 2.63, Math.abs(h + 31.2) - 2.03));
  const hall = Math.max(Math.abs(a + 10.8) - 5.45, Math.abs(h + 37.6) - 4.1);
  const sides = Math.min(a + 51.33 - h * .238, 20.06 - h * .16 - a);
  return Math.min(letters, door, hall, sides);
}

const mineral: Tint[] = [
  [.212, .202, .184], [.266, .247, .227], [.176, .172, .169],
  [.196, .187, .176], [.136, .143, .151], [.197, .193, .183],
];

interface Seam {
  a: number;
  h: number;
  o: number;
  reach: number;
}

interface Face {
  left: number;
  right: number;
  bottom: number;
  top: number;
  split: number;
  cant: number;
  throw: number;
  lean: number;
  seed: number;
}

// A joint takes a common path on both sides of the crack. A few metres
// of strata can run past the next vertical split before petering out.
function crease(t: number) {
  return Math.abs(t - Math.floor(t) - .5) * 4 - 1;
}

function dip(a: number, h: number) {
  const p = .73 * Math.sin(a * .18 + h * .11);
  return h + .69 * crease(a * .072 + h * .027) + 1.35 * crease(a * .040 + h * .019 + p * .35)
    + .22 * crease(a * .27 + h * .081);
}

function shear(a: number, h: number) {
  return a + .51 * crease(h * .046 + a * .026) + .61 * crease(h * .022 - a * .031)
    + .12 * crease(h * .27 + a * .077) + .145 * (h + 16) * unit(1 - Math.abs(a + 20) / 29);
}

function* facets() {
  const random = seededRandom(380224);
  const lateral = [-63, -56, -54, -49, -47.1, -45.2, -40, -38, -34.5, -33.6, -30.5, -28.1, -26.3,
    -22.7, -21.1, -16.6, -13.1, -11.4, -8.2, -5.3, -4.1, -2.2, 2.6, 4.7, 6.14, 7.1, 9.4,
    12.3, 16.1, 17.7, 19.4, 23, 28];
  const heights = [-50, -45, -42, -40.4, -36.1, -32, -29.6, -28.1, -22, -18.4, -15.9,
    -14.3, -10, -6.2, -4.5, -2.2, 1.9, 3.3, 7.1, 10.6];
  let seed = 409;
  for (let i = 1; i < lateral.length; ++i) {
    const left = lateral[i - 1], right = lateral[i];
    const habit = Math.min(1, random() ** 2), offset = random() * 1.7;
    const cant = random() * .81 - .49;
    const split = random() * .78 - .42;
    let bottom = heights[0];
    for (let j = 1; j < heights.length; ++j) {
      if (j < heights.length - 1 && heights[j] - bottom < 10 && random() < .16 + .55 * habit) continue;
      const top = heights[j] + offset + random() * .84;
      const face: Face = {
        left, right, bottom, top, seed, cant: cant + random() * .4 - .17,
        split, throw: random() * 1.44 + .24, lean: random() * .66 - .31,
      };
      seed += 47;
      if (right + 51 > bottom * .2 && left < 21 - bottom * .14) yield face;
      bottom = top;
    }
  }
}

const CHANNELS = 5;
const WIDTH = 226;
const SCALE = 2;
const cell = (a: number, h: number) => Math.round((a + 71) * SCALE) + WIDTH * Math.round((h + 59) * SCALE);
const offset = [-2, -1, 1, 2, -2 + WIDTH, 2 + WIDTH, -1 + WIDTH * 2, 1 + WIDTH * 2, WIDTH, WIDTH * 2];

/** Store the outer envelope in a half-metre grid. Sample the open upper
 * hemisphere against it once, when building the ledges. A recess under an
 * overhang receives much less diffuse sky than a stone projecting past it. */
function exposure(depth: Float32Array, a: number, h: number, o: number) {
  const i = cell(a, h);
  let shadow = 0;
  for (const d of offset) {
    const near = depth[i + d] - o;
    const middle = (depth[i + d * 2] - o) * .56;
    const far = (depth[i + d * 4] - o) * .32;
    shadow += unit(Math.max(near, middle, far) * .85 - .1);
  }
  return 1 - .079 * shadow;
}

function chart(f: Face, depth: Float32Array, low: boolean) {
  const { left, right, bottom, top, seed, cant, split, lean } = f;
  const random = seededRandom(seed);
  const width = right - left, height = top - bottom;
  const cols = 5 + Math.ceil(width * (low ? .28 : .99));
  const rows = 5 + Math.ceil(height * (low ? .29 : 1.12));
  const color = mineral[Math.floor(random() * mineral.length)];
  const light = .83 + .35 * random();
  const scale = Math.min(1, width * .67, height * .59);
  const mouth = (.06 + .36 * random()) * scale;
  const cavity = (.19 + random() * .69) * scale;
  const crimp = .013 + random() * .141;
  const jag = .06 + .31 * random();
  const edge = .038 + .12 * random();
  const data = new Float32Array(cols * rows * CHANNELS);
  const last = (cols - 1) * CHANNELS;
  // The bevel changes pitch and loses chips at the two breaks. The sharp
  // recesses are deliberately wider than the projected texel of the wall.
  for (let y = 0; y < rows; ++y) {
    const v = y === 0 ? 0 : y === rows - 1 ? 1 : .04 + .92 * (y - 1) / (rows - 3);
    for (let x = 0; x < cols; ++x) {
      const u = x === 0 ? 0 : x === cols - 1 ? 1 : edge + (1 - 2 * edge) * (x - 1) / (cols - 3);
      const i = (y * cols + x) * CHANNELS;
      const side = x === 0 || x === cols - 1;
      const cap = y === 0 || y === rows - 1;
      const corner = Math.abs(2 * u - 1) * Math.abs(2 * v - 1);
      const erode = Math.max(0, corner - .64);
      const cutback = crimp * (erode + .07 * random());
      const a0 = mix(left, right, u) + width * (cutback * (.5 - u) + split * .32 * (v - .5)) + (random() - .5) * .13;
      const h0 = mix(bottom, top, v) + (cavity * (2 * v - 1) * (cap ? .18 : .24))
        + .34 * (u - .5) * split * width + cutback * (.5 - v) * Math.min(height, 4) + (random() - .5) * .17;
      const a = shear(a0, h0), h = dip(a0, h0);
      const protect = keep(a, h);
      const shelter = unit((protect + .23) * .68);
      const crack = side ? mouth : 0;
      const ledge = cap ? .83 * cavity : 0;
      const broad = (u - .5) * width * cant + (v - .5) * Math.min(height, 4) * lean;
      const flake = Math.sin(5.8 * a - .84 * h) * .097 + Math.sin(h * 2.95 + a * 1.05) * .127;
      const uplift = relief(a, h);
      const front = uplift + scale * f.throw + broad + flake + jag * (.5 - random());
      const recess = crack + ledge + .78 * erode;
      let build = front - recess;
      if (side || cap) build -= random() * .32;
      if (side && cap) build -= .14;
      const base = cut(a, h);
      const above = unit((8.9 - h - 2.1 * Math.sin(a * .44)) * .65);
      let o = base + mix(-1.64, build, shelter * above);
      // Leave the throat and fall trajectory free. The three real sheets
      // diverge from the crest, reaching 3.7, 5 and 6.3 m at the foot.
      const inner = unit((Math.abs(a) - 3.25) * .56);
      const crest = h > -.66 ? -.97 - Math.max(0, h) * .54 : -.43 + .047 * Math.max(0, -h - 3);
      if (Math.abs(a) < 5.13) {
        // The central slot follows the swept volume of the water. Avoid
        // planing every rock down to precisely the same slope. Narrow
        // ribs in the shale dip across the hollows worn by the spray.
        const wash = unit((-h-1.35)*.34) * unit((h+34)*.13) * unit(4.04-Math.abs(a));
        const bed = .17 + .17*Math.sin(2.68*a+.43*h)
          + .11*Math.sin(5.18*a-.69*h) + .061*Math.cos(3.06*a+1.96*h);
        o = Math.min(o, crest + inner * 7.8 + wash*bed);
      }
      if (a > -29 && a < -5.9 && h < -35) o = Math.min(o, 1.29 + Math.abs(h + 39) * .22 + .2 * Math.max(0, -42 - h));
      const t = cell(a, h);
      if (o > depth[t]) depth[t] = o;
      const valid = Math.hypot(a + 22.9, h + 37) > 4.55 && protect > -1.4 && above > .02;
      data[i] = a; data[i + 1] = h; data[i + 2] = o;
      data[i + 3] = light * (.86 + random() * .29) * (1 - .68 * unit(recess));
      data[i + 4] = valid ? 1 : 0;
    }
  }
  return { data, cols, rows, last, color, seed };
}

function carve(
  grid: ReturnType<typeof chart>, stone: GardenMesh, depth: Float32Array, seams: Seam[],
) {
  const { data, cols, rows, last, color, seed } = grid;
  const row = cols * CHANNELS;
  const mid = Math.floor(cols / 2) * CHANNELS;
  let front = -100;
  for (let y = 0; y < rows; ++y) {
    const base = y * row;
    const under = y > 0 ? row : 0, over = y < rows - 1 ? row : 0;
    for (let x = 0; x < cols; ++x) {
      const i = base + x * CHANNELS;
      const a = data[i], h = data[i + 1], o = data[i + 2];
      const u = x === 0 ? i : i - CHANNELS, v = x === cols - 1 ? i : i + CHANNELS;
      const k = i - under, m = i + over;
      const ax = data[v] - data[u], hx = data[v + 1] - data[u + 1], ox = data[v + 2] - data[u + 2];
      const ay = data[m] - data[k], hy = data[m + 1] - data[k + 1], oy = data[m + 2] - data[k + 2];
      const na = hx * oy - ox * hy, nh = ox * ay - ax * oy, no = ax * hy - hx * ay;
      const open = exposure(depth, a, h, o);
      const light = data[i + 3] * (.31 + .69 * open);
      const id = stone.vertex(214.082 + a * C - o * S, 296.005 + h, -1346.046 + a * S + o * C,
        color, light, na * C - no * S, nh, na * S + no * C, open, .5 + .5 * Math.sin(.12 * seed));
      if (y && x && data[i + 4] && data[i - row + 4] && data[i - CHANNELS + 4] && data[i - row - CHANNELS + 4]) {
        const j = id - cols - 1;
        if (Math.abs(data[i - row - CHANNELS + 2] - o) < Math.abs(data[i - row + 2] - data[i - CHANNELS + 2])) {
          stone.index.push(j, j + 1, id, j, id, id - 1);
        } else stone.index.push(j, j + 1, id - 1, id - 1, j + 1, id);
      }
    }
    if (y < rows - 3) continue;
    const i = base + mid;
    if (!data[i + 4]) continue;
    const a = data[i], h = data[i + 1], o = data[i + 2];
    const reach = o - cut(a, h);
    if (reach < 1 || h < -44 || Math.abs(a) < 4 || keep(a, h) < .68 || o < front) continue;
    front = o;
    if (y === rows - 2 && depth[cell(a, h)] < o + .25) {
      seams.push({ a, h, o, reach: Math.min(2.5, reach, .3 + .73 * Math.abs(data[base + last] - data[base])) });
    }
  }
}

/** Fern crowns sit just inside the exposed edges. A few wet joints carry
 * long hanging fronds, small sheltered pockets only a scatter of leaves. */
function plants(wood: GardenMesh, leaves: GardenMesh, seam: Seam, low: boolean, random: Random) {
  const { a, h, o, reach } = seam;
  // The wet cliff and the left silhouette carry the heaviest cover.
  const lush = Math.abs(a) < 13 || a < -46 || a > 17;
  const extent = (.65 + .41 * reach) * (lush ? 1.22 : 1.);
  const countVines = lush || random() < .42 ? Math.ceil(random() * 4) : 0;
  for (let i = 0; i < countVines; ++i) {
    const x = a + extent * (random() - .5);
    const direction = random() - .5;
    const trail = (.73 + random() * 2.01) * extent;
    const amp = random() * .24;
    const run = .46 + .63 * random();
    const points: Vector3[] = [], widths: number[] = [];
    const steps = Math.max(3, Math.ceil(trail * (low ? 1.27 : 2.58)));
    for (let j = 0; j <= steps; ++j) {
      const t = j / steps;
      const offset = direction * t * extent + amp * Math.sin(t * 8.);
      const fall = trail * Math.pow(t, 1.34);
      const arch = run * (1 - Math.pow(1 - t, 5)) - .14;
      const p = point(x + offset, h - fall, o + arch);
      points.push(new Vector3(p.x, p.y, p.z));
      widths.push((.018 + .012 * extent) * (1 - .81 * t));
      const size = extent * (.14 + .41 * random()) * (1 - t * .41);
      for (let k = 0; k < (low ? 2 : 4); ++k) {
        const angle = 2.28 + (k % 2 ? 1 : -1) * (random() + .29);
        sprig(leaves, p, angle, size * (.49 + .78 * random()), size * (.19 - random()),
          i % 2 ? 7 : 5, j % 3 ? willow : jade, .81 + .39 * random(), .46 * t, random);
      }
    }
    stem(wood, points, widths, [.055,.077,.031], low ? 3 : 4, random);
  }
  if (a < -46 || (lush && random() < .38) || random() < .12) {
    const root = point(a, h - .14, o + .18);
    crown(leaves, root, extent * 1.03, extent * .89, willow, low, random);
    crown(leaves, point(a + .37 * extent, h + .42, o + .62), extent * .92, extent * .64, jade, low, random);
  }
  const count = Math.floor((low ? 3 : 6) * extent * (.63 + .78 * random()));
  for (let j = 0; j < count; ++j) {
    const along = extent * (random() - .5);
    const p = point(a + along, h - .09 + .17 * random(), o + .04);
    const tint = j % 3 === 0 ? willow : j % 3 === 1 ? jade : ginkgo;
    const size = extent * (.39 + .83 * random());
    tuft(leaves, p, size, low ? 7 : 12, tint, random, j % 3 !== 1);
    for (let k = 0; k < (low ? 3 : 6); ++k) {
      const len = size * (.47 + .87 * random());
      const angle = 2.28 + random() * 2.45 - 1.23;
      sprig(leaves, p, angle, len * (.19 + random() * .76), -len * (.3 + random()),
        k % 2 ? 8 : 6, tint, .62 + .59 * random(), .36, random);
    }
  }
}

// A projecting stratum catches the west side of the chute. Several
// planes of break share the same dip as its smaller underpinnings.
// The recess at the back of every rock stays buried in the main wall.
export function cascadeRocks(stone: GardenMesh, gain = 1) {
  const random = seededRandom(7012);
  const planes = [
    [1.0,.13], [.92,.49], [.56,.86], [-.12,1.], [-.67,.81],
    [-1,.2], [-.84,-.97], [.91,-1.],
  ];
  const rows = [
    // up along the block, scale across/out, offsets along a and o
    [-1,.54,.46,-.18,-.52], [-.49,.86,.89,-.13,-.21],
    [-.17,.94,.96,-.07,-.03], [-.09,.99,1.,-.02,.01],
    [-.016,.96,.97,0.,0.], [0,.68,.61,-.02,-.16],
  ];
  const n = planes.length;
  function slab(a: number, h: number, o: number, wide: number, tall: number, reach: number, tilt: number) {
    const start = stone.count;
    const scale = Math.min(tall,1.);
    const tint = mineral[Math.floor(random()*mineral.length)];
    for (let j = 0; j < rows.length; ++j) {
      const [dy,sx,sz,ox,oz] = rows[j];
      for (const [x,z] of planes) {
        const u = a + (x*sx+ox)*wide + .11*(random()-.5)*scale;
        const v = o + (z*sz+oz)*reach + .15*(random()-.5)*scale;
        const y = h + dy*tall + tilt*(u-a) - .094*(v-o) + .13*(random()-.5)*scale;
        const open = mix(.13,.89,unit(1.1+dy+z*.16));
        const top = j === rows.length-1;
        const nx = top ? -tilt : x, ny = top ? 1 : -.43 + .39*(j===4?2:1), nz = top ? .094 : z;
        const p = point(u,y,v);
        stone.vertex(p.x,p.y,p.z,tint, (.48 + .59*open) * (.81+random()*.41) * gain,
          nx*C-nz*S,ny,nx*S+nz*C,open,.46+.17*random());
      }
      if (j) stone.join(start+(j-1)*n,start+j*n,n);
    }
    const end = start + (rows.length-1)*n;
    for (let i = 1; i < n-1; ++i) {
      stone.index.push(start,start+i,start+i+1, end,end+i+1,end+i);
    }
  }
  slab(-5.07,-25.19,.57,2.28,5.4,2.65,-.29);
  slab(-5.71,-24.87,.65,1.99,2.7,2.91,-.28);
  slab(SPUR.across-1.71,SPUR.up+.41,1.17,2.32,2.59,2.57,-.16);
  slab(-6.82,-23.74,.57,1.41,2.18,2.76,-.22);
  slab(-5.05,-26.31,2.02,1.58,1.14,1.43,-.24);

  // A jointed sill below the headwater. The west wall projects furthest
  // upstream. Only a low, wet tooth emerges between the two main tongues.
  slab(-4.57,2.18,-1.92,2.11,4.41,2.33,-.21);
  slab(-3.87,1.31,-.89,1.07,2.23,1.06,-.13);
  slab(2.64,1.82,-1.72,1.45,3.87,2.39,.31);
  slab(1.67,1.07,-.56,.58,2.32,1.12,.14);
  slab(-.14,1.19,-.68,.34,1.56,.83,-.29);
}

export function* carveCliff(stone: GardenMesh, wood: GardenMesh, leaves: GardenMesh, low: boolean, root?: Object3D) {
  const depth = new Float32Array(WIDTH * 176).fill(-100);
  const surfaces: ReturnType<typeof chart>[] = [], seams: Seam[] = [];
  for (const f of facets()) {
    surfaces.push(chart(f, depth, low));
    yield;
  }
  for (const grid of surfaces) {
    carve(grid, stone, depth, seams);
    yield;
  }
  cascadeRocks(stone);
  if (root) yield* sculptCascadePillars(root, low);
  yield* cascadeBasalt(stone, leaves, low, !!root && !!cascadePillarTier(root));
  const patch = seededRandom(3710);
  for (const seam of seams) {
    if (patch() > .64 + .29 * Math.sin(.087 * seam.h + .37 * seam.a)) continue;
    if (Math.abs(seam.a + 41.88) < 4.87 && seam.h > -25 && seam.h < -4) continue;
    if (Math.abs(seam.a + 22.9) < 3.98 && seam.h < -26) continue;
    plants(wood, leaves, seam, low, seededRandom(72 + Math.floor(patch() * 9281)));
    yield;
  }
}
