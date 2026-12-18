/**
 * Masonry and cantilevers fitted over the structural cores of world._corbel_pier
 * and world._pier. Local X follows the short axis of the measured shaft, Y=0
 * is its bearing plane. The bridge parapets, stair treads and route never move.
 */
import paths from "./bridge-paths.json";
import bake from "./causeway-light.json";
import { braces } from "./causeway-braces";

type Tint = readonly [number, number, number];
type Section = { rev: string; paths: number[][][]; piers: number[][] };
type Sample = { rows: number; soil: number[]; light: string };
type Sky = { revision: string; samples: Sample[] };

const ashlar: Tint = [72, 70, 64];
const sill: Tint = [87, 83, 73];
const slate: Tint = [54, 52, 49];
const footing: Tint = [63, 61, 55];
const endGrain: Tint = [62, 32, 17];
const fir: Tint = [44, 25, 16];
const iron: Tint = [14, 16, 16];
const brass: Tint = [103, 67, 28];
const cleft: Tint = [19, 22, 21];
const N = bake.columns;
const cos = [1, 0, -1, 0], sin = [0, 1, 0, -1];
const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const enum Finish {
  Rough, Shaft, Bed, Timber, Metal, Flank, Toe,
}

/** In addition to position and colour, two bytes store the separate sun and sky
 * access. Distances on the stone, including the height above soil, are in cm. */
class Work {
  private readonly position: Float32Array;
  private readonly color: Uint8Array;
  private readonly metric: Int16Array;
  private readonly light: Uint8Array;
  private readonly index: Uint16Array;
  count = 0;
  private nIndex = 0;

  originX = 0;
  originY = 0;
  originZ = 0;
  c = 1;
  s = 0;
  seed = 0;

  constructor(readonly detailed: boolean, piers: number[][], reserve = 0) {
    // Allocate once per streamed section. Two 20-point rings per course,
    // plus room for the stepped shoe and the larger timber terrace above.
    const cap = piers.reduce((n, p) => {
      const rows = Math.ceil((p[7] + 300) / 46);
      return n + (detailed ? 900 + 40 * rows : 500 + 12 * (Math.ceil(rows / 2) + 1));
    }, reserve);
    this.position = new Float32Array(cap * 3);
    this.color = new Uint8Array(cap * 3);
    this.metric = new Int16Array(cap * 4);
    this.light = new Uint8Array(cap * 2);
    this.index = new Uint16Array(cap * 6);
  }

  begin([x, y, z, a]: number[]) {
    this.originX = x / 100;
    this.originY = y / 100;
    this.originZ = z / 100;
    this.c = Math.cos(a * Math.PI / 180);
    this.s = Math.sin(a * Math.PI / 180);
    this.seed = (x * 31 ^ z * 571) >>> 0;
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  vertex(
    u: number, y: number, v: number, tint: Tint, gain: number,
    sun: number, sky: number, kind: Finish, along = u, h = y, soil = 20, course = 0,
  ) {
    const i = this.count++;
    this.position[i * 3] = this.originX + this.c * u - this.s * v;
    this.position[i * 3 + 1] = this.originY + y;
    this.position[i * 3 + 2] = this.originZ + this.s * u + this.c * v;
    this.color[i * 3] = Math.round(tint[0] * gain);
    this.color[i * 3 + 1] = Math.round(tint[1] * gain);
    this.color[i * 3 + 2] = Math.round(tint[2] * gain);
    this.light[i * 2] = Math.round(sun);
    this.light[i * 2 + 1] = Math.round(sky);
    // Lower three bits select the material. The rest identify the current
    // course in sixteenths, so both wall and shader use the same bed heights.
    this.metric[i * 4] = Math.round(100 * along);
    this.metric[i * 4 + 1] = Math.round(100 * h);
    this.metric[i * 4 + 2] = Math.round(100 * soil);
    this.metric[i * 4 + 3] = kind + 8 * Math.round(course * 16);
  }

  private triangles(a: number, b: number, c: number, d: number, e: number, f: number) {
    let i = this.nIndex;
    this.index[i++] = a;
    this.index[i++] = b;
    this.index[i++] = c;
    this.index[i++] = d;
    this.index[i++] = e;
    this.index[i++] = f;
    this.nIndex = i;
  }

  /** Top ring to lower ring, in increasing plan angle. */
  stitch(top: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = top + i, b = top + (i + 1) % n;
      this.triangles(a, b, b + n, a, b + n, a + n);
    }
  }

  /** Rectangular bearer with chamfered ends. Run it across the previous lift. */
  beam(
    u: number, h: number, v: number, length: number, height: number, width: number,
    tint: Tint, kind: Finish, shade: number, cross = false, slope = 0,
  ) {
    const base = this.count;
    const cut = Math.min(length * 0.22, height * 0.35);
    const y = h - height;
    for (const [a, b, light] of [
      [-length * 0.5, h, 0.92], [-length * 0.5, y + cut, 0.94],
      [-length * 0.5 + cut, y, 0.72], [length * 0.5 - cut, y, 0.72],
      [length * 0.5, y + cut, 0.96], [length * 0.5, h, 1],
    ]) {
      for (const d of [-width * 0.5, width * 0.5]) {
        this.vertex(u + (cross ? -d : a), b + a*slope, v + (cross ? a : d),
          tint, light, 196 * shade, 223 * shade, kind, a + d, b);
      }
    }
    for (let i = 0; i < 12; i += 2) {
      const a = base + i, b = base + (i + 2) % 12;
      this.triangles(a, b + 1, a + 1, a, b, b + 1);
      if (i > 0 && i < 10) this.triangles(base, b, a, base + 1, a + 1, b + 1);
    }
  }

  finish() {
    if (this.count > 65535 || this.count * 3 > this.position.length || this.nIndex > this.index.length) return null;
    return {
      position: this.position.slice(0, this.count * 3),
      color: this.color.slice(0, this.count * 3),
      light: this.light.slice(0, this.count * 2),
      metric: this.metric.slice(0, this.count * 4),
      index: this.index.slice(0, this.nIndex),
    };
  }
}

function shaft(w: Work, data: number[], sky: Sample, foot: number, tall = false) {
  const a = data[4] / 200, b = data[5] / 200, flare = data[6] / data[4] - 1, height = data[7] / 100;
  const light = atob(sky.light);
  const columns = w.detailed ? N : 3;
  const faces = columns * 4;
  const rows = sky.rows;
  const count = Math.round((foot + 0.5) / 0.46);
  const lifts = new Float32Array(count + 1);
  for (let i = 1; i <= count; i++) {
    // A through stone every few courses, narrower levelling stones above.
    const tie = i % 7 === 4;
    lifts[i] = lifts[i - 1] + (tie ? 0.56 : 0.29) + w.random() * 0.27;
  }
  const unit = (foot + 0.5) / lifts[count];
  let previous = -1;
  // The toe course buries the last half metre of shaft. Each bed joint has
  // two broken lips on detailed sets, one shared edge per two courses on Low.
  function ring(drop: number, course: number, proud: number, chamfer: number) {
    const scale = 1 + flare * drop / height;
    const r = (rows - 1) * Math.min(1, drop / height);
    const lift = Math.min(Math.floor(r), rows - 2);
    const t = r - lift;
    const start = w.count;
    for (let side = 0; side < 4; side++) {
      const nx = cos[side], nz = sin[side];
      const along = (side % 2 ? a : b) * scale + proud - chamfer;
      const depth = (side % 2 ? b : a) * scale + proud;
      for (let j = 0; j < columns; j++) {
        const k = side * N + j * (N - 1) / (columns - 1);
        const s = 2 * (k - side * N) / (N - 1) - 1;
        const u = s * along;
        const d = depth + 0.036 * (w.random() - 0.5);
        const top = 2 * (k * rows + lift);
        const direct = light.charCodeAt(top) * (1 - t) + light.charCodeAt(top + 2) * t;
        const ambient = light.charCodeAt(top + 1) * (1 - t) + light.charCodeAt(top + 3) * t;
        const soil = height - drop - sky.soil[k] / 100;
        const y = -drop + 0.014 * (w.random() - 0.5);
        w.vertex(nx * d - nz * u, y, nz * d + nx * u, ashlar, 1,
          direct, ambient, side % 2 && data[4] < 390 ? Finish.Flank : Finish.Shaft, u, y, soil, course);
      }
    }
    if (previous >= 0) w.stitch(previous, faces);
    previous = start;
  }
  for (let i = 0; i < count;) {
    // Leave the original gold and granite collars proud of the exposed stone.
    const proud = 0.115 + w.random() * 0.058;
    const chamfer = 0.063 + w.random() * 0.076;
    ring(lifts[i] * unit + 0.014, i + 1 / 16, proud, chamfer);
    // On the long viaducts, use single edges below the knees. Retain
    // the second irregular edge at each through-stone and at each end.
    // The projected courses keep their actual heights on both tiers.
    const lower = tall && lifts[i]*unit > 12 && i < count-2;
    if (w.detailed && (!lower || i%7===3)) {
      ring(lifts[i + 1] * unit - 0.018, i + 15 / 16, proud, chamfer);
    }
    i += w.detailed ? 1 : lower ? 3 : 2;
  }
  if (!w.detailed) ring(lifts[count] * unit, count, 0.14, 0.11);
}

/** Octagonal reveals and caps. Each profile goes from top to bottom. */
function reveal(
  w: Work, halfX: number, halfZ: number, tint: Tint,
  profile: [y: number, projection: number, gain: number, flare?: number][],
  ground?: { height: number; sample: Sample },
) {
  const columns = ground && w.detailed ? 3 : 2;
  for (let i = 0; i < profile.length; i++) {
    const [h, projection, gain, flare = 1] = profile[i];
    const x = halfX * flare + projection, z = halfZ * flare + projection;
    for (let side = 0; side < 4; side++) {
      for (let j = 0; j < columns; j++) {
        const t = j / (columns - 1);
        const d = side % 2 ? z : x, a = (side % 2 ? x : z) - 0.16;
        const u = d * cos[side] - (2 * t - 1) * a * sin[side];
        const v = d * sin[side] + (2 * t - 1) * a * cos[side];
        // On a steep shelf the same course is underground on one side and
        // several metres above the cliff on the other. Weather it locally.
        const soil = ground ? h + ground.height - ground.sample.soil[side * N + (N - 1) * t] / 100 : 30;
        w.vertex(u, h, v, tint, gain, 190, 212, ground ? Finish.Toe : Finish.Bed, u + v, h, soil);
      }
    }
    if (i) w.stitch(w.count - 8 * columns, 4 * columns);
  }
}

/** Blocks seated below the measured bench. The stone's lower edge is buried
 * on the high side of the slope, a deeper footing shows through on the low. */
function shoe(w: Work, data: number[], sky: Sample) {
  const h = data[7] / 100;
  const bench = Math.min(0.34 * h, Math.max(...sky.soil) / 100 + 0.52);
  const level = -h + bench;
  const scale = 1 - (data[6] / data[4] - 1) * level / h;
  const x = scale * data[4] / 200, z = scale * data[5] / 200;
  const lowest = -h + Math.min(...sky.soil) / 100 - 2.6;
  const flare = (1 - (data[6] / data[4] - 1) * lowest / h) / scale;
  reveal(w, x, z, footing, [
    [level + 0.57, -0.12, 0.48], [level + 0.41, 0.24, 0.88], [level + 0.32, 0.34, 1.05],
    [level + 0.02, 0.37, 0.81], [level - 0.12, 0.55, 0.75], [level - 0.23, 0.55, 0.41],
    [level - 0.34, 0.46, 0.66], [level - 0.66, 0.54, 0.93], [level - 0.74, 0.74, 1.11],
    [lowest, 0.93, 0.72, flare],
  ], { height: h, sample: sky });
  return -level;
}

/** The free-standing cantilever terrace has its own, square support. The four
 * sets of overlapping fir ends carry the overhang beyond the head of the pier. */
function pavilion(w: Work) {
  reveal(w, 2, 2, sill, [
    [-1.96, -0.16, 0.69], [-1.93, 0.47, 0.84], [-2.02, 0.53, 1.07],
    [-2.31, 0.53, 0.95], [-2.39, 0.47, 0.72], [-2.48, 0.31, 0.43], [-2.57, 0.08, 0.72],
  ]);
  for (let i = -2; i <= 2; i++) {
    w.beam(i * 0.99, -1.49, 0, 6.34, 0.49, 0.46, endGrain, Finish.Timber, 0.77, true);
    w.beam(0, -1.06, i * 1.24, 7.02, 0.45, 0.53, fir, Finish.Timber, 0.81);
  }
  for (let i = -3; i <= 3; i++) {
    w.beam(i * 1.01, -0.62, 0, 7.67, 0.46, 0.51, endGrain, Finish.Timber, 0.76, true);
  }
  for (let i = -5; i <= 5; i++) {
    w.beam(0, -0.2, i * 0.71, 9.32, 0.43, 0.43, fir, Finish.Timber, 0.79);
  }
  for (const side of [-1, 1]) {
    w.beam(4.16 * side, -0.24, 0, 7.92, 0.42, 0.34, fir, Finish.Timber, 0.83, true);
    if (!w.detailed) continue;
    for (let j = -2; j <= 2; j++) {
      w.beam(3.26 * side, -1.043, j * 1.24, 0.132, 0.484, 0.563, iron, Finish.Metal, 0.89);
      w.beam(3.51 * side, -1.138, j * 1.24, 0.047, 0.164, 0.198, brass, Finish.Metal, 0.94);
      w.beam(j * 0.99, -1.561, 3.17 * side, 0.053, 0.19, 0.156, brass, Finish.Metal, 0.86, true);
    }
  }
}

type Station = { x: number; y: number; z: number };

/** Reconstruct the two cheeks at each pier from the actual stair edges. Each
 * side has its own radius through a turn and its own projection under the rail. */
function cheek(w: Work, paths: number[][][], side: number) {
  const points: Station[] = [];
  for (const path of paths) {
    if (path.length < 3) continue;
    for (const p of path) {
      const a = p[0] / 100 - w.originX, b = p[2] / 100 - w.originZ;
      if (Math.abs(a) > 18 || Math.abs(b) > 18) continue;
      const x = a * w.c + b * w.s, z = b * w.c - a * w.s;
      if (side * z > 0.42 && side * z < 5.1) {
        points.push({ x, y: p[1] / 100 - w.originY - 2.6, z: side * z });
      }
    }
  }
  points.sort((a, b) => a.x - b.x);
  return (x: number): Station => {
    if (points.length < 2) return { x, y: 2.21, z: 2.5 };
    let j = 1;
    while (j < points.length - 1 && points[j].x < x) j++;
    const a = points[j - 1], b = points[j];
    const t = limit((x - a.x) / Math.max(0.001, b.x - a.x), -1, 2);
    return {
      x, y: limit(a.y + t * (b.y - a.y), 1.97, 5.92),
      z: limit(a.z + t * (b.z - a.z), 1.91, 3.11),
    };
  };
}

function cap(w: Work, paths: number[][][]) {
  const plus = cheek(w, paths, 1), minus = cheek(w, paths, -1);
  // The last two rows turn into the old core. A band of timber and two
  // shelves of dressed stone step outward *along*, not across, the stair.
  const bands: [number, number, number, number, Tint][] = [
    [3.94, 0.18, Infinity, 0.32, slate],
    [3.98, 0.43, Infinity, 0.52, slate],
    [4.10, 0.43, 1.87, 0.65, ashlar],
    [4.11, 0.51, 1.78, 0.92, sill],
    [4.09, 0.51, 1.47, 0.86, sill],
    [3.88, 0.43, 1.35, 0.38, slate],
    [3.36, 0.41, 1.14, 0.41, slate],
    [3.34, 0.41, 1.07, 0.86, ashlar],
    [3.30, 0.41, 0.72, 0.78, ashlar],
    [3.17, 0.39, 0.63, 0.33, slate],
    [2.54, 0.34, 0.38, 0.55, ashlar],
    [2.54, 0.37, 0.29, 0.97, sill],
    [2.53, 0.37, -0.04, 0.88, sill],
    [2.39, 0.31, -0.14, 0.48, slate],
    [1.49, -0.06, -0.18, 0.43, slate],
  ];
  const spans = w.detailed ? 6 : 3;
  const n = 2 * (spans + 1);
  for (let i = 0; i < bands.length; i++) {
    const [half, width, y, gain, tint] = bands[i];
    for (const s of [1, -1]) {
      for (let j = 0; j <= spans; j++) {
        const u = half * (1 - 2 * j / spans) * s;
        const q = s > 0 ? plus(u) : minus(u);
        const top = Math.min(y, q.y + 0.032);
        const v = (q.z + width) * s;
        w.vertex(u, top, v, tint, gain, 222, 204, Finish.Bed, u + v, top);
      }
    }
    if (i) w.stitch(w.count - n * 2, n);
  }
  // The cross-bearers project beyond the stone to a pair of bolster beams.
  for (const s of [-1, 1]) {
    for (const [y, offset, length] of [[0.13, 1.56, 5.49], [0.87, 2.59, 7.11], [1.61, 3.43, 8.54]]) {
      const x = s * offset;
      const a = minus(x), b = plus(x);
      w.beam(x, y, (b.z - a.z) * 0.5, a.z + b.z + 1.3, 0.276, 0.471, fir, Finish.Timber, 0.95, true);
      const d = s * (2.36 + offset * 0.076);
      w.beam(0, y + 0.29, d, length, 0.286, 0.50, endGrain, Finish.Timber, 0.88);
    }
    if (w.detailed) {
      for (const x of [-1.08, 1.08]) {
        // A scupper discharges just beyond the drip. The shaft below widens
        // into the water's path and the shader follows the same two outlets.
        w.beam(x, -0.54, s * 2.88, 0.84, 0.30, 0.41, slate, Finish.Rough, 0.93, true);
        w.beam(x, -0.584, s * 3.302, 0.027, 0.161, 0.238, cleft, Finish.Rough, 0.41, true);
      }
    }
  }
}

/** The broad stair over the ravine is carried by longitudinal timber
 * knees. On long clear spans they reach right up to the underside of
 * the deck. Shorter braces return into the shoulders of the masonry. */
function corbels(
  w: Work, data: number[], depth: number, left: number, right: number, upper = 0, lower?: number,
) {
  const level = -depth;
  const flare = 1+(data[6]/data[4]-1)*depth*100/data[7];
  const a = flare*data[4]/200, b = flare*data[5]/200;
  const ledge: [number,number,number][] = w.detailed ? [
    [level+.28,.077,.56],[level+.21,.4,.92],[level+.113,.58,.93],
    [level-.22,.58,.81],[level-.34,.43,.41],[level-.66,.23,.74],[level-.83,.09,.57],
  ] : [[level+.25,.13,.63],[level-.06,.53,.86],[level-.57,.18,.61]];
  reveal(w,a,b,slate,ledge);
  for (const sign of [-1,1]) {
    const reach = sign<0 ? left : right;
    if (!reach) continue;
    const foot = a+.23;
    // The low end touches level stone, the high end a sloping soffit.
    // These heights are measured at the outermost bearer of each knee.
    const seat = sign < 0 ? (lower ?? 2.23) : upper;
    const cap = seat-.79;
    const rise = cap-level, run = reach-foot;
    const slope = sign*rise/run, middle = sign*(foot+run*.5);
    w.beam(sign*reach,cap+.4,0,6.65,.46,.64,fir,Finish.Timber,.71,true);
    w.beam(sign*(a+.33),level+.53,0,2*b+1.48,.42,.55,endGrain,Finish.Timber,.84,true);
    for (const side of [-1,1]) {
      const edge = 2.33*side;
      const col = depth > 6 ? fir : endGrain;
      // Metal bands wrap each strut at its tenons. The shear cut leaves
      // the ends plumb where they run into the crossbeams.
      w.beam(middle,cap-rise*.5,edge,run,.819,.557,col,Finish.Timber,.87,false,slope);
      const pitch = sign < 0 ? -.019 : lower == null ? .436 : Math.max(.017,(seat-2.12)/(reach-3.04));
      const centre = (3.18+reach)*.5;
      const top = seat - pitch*(reach-centre);
      w.beam(sign*centre,top,edge,reach-2.33,.476,.54,endGrain,Finish.Timber,.8,false,sign*pitch);
      if (depth>6 && (lower == null || depth > 8)) {
        const split = .62;
        const u = sign*(foot+run*split), height = level+rise*split;
        const head = seat-pitch*(reach-Math.abs(u))-.31;
        w.beam(u,head,edge,.43,head-height+.23,.46,fir,Finish.Timber,.74);
        if (side>0) w.beam(u,height,0,6.28,.43,.53,endGrain,Finish.Timber,.81,true);
      }
      if (!w.detailed || lower != null && depth<7) continue;
      for (const t of [.158,.827]) {
        w.beam(sign*(foot+t*run),level+rise*t+.041,edge,.164,.901,.612,iron,Finish.Metal,.75,false,slope);
      }
      w.beam(sign*reach,cap+.36,side*3.26,.081,.39,.53,iron,Finish.Metal,.85,true);
      w.beam(sign*reach,cap+.281,side*3.32,.118,.211,.23,brass,Finish.Metal,.78,true);
    }
  }
}

// The pavilion and two adjoining shafts share a high natural saddle.
// The taller bearings retain an extra ring of dressed through-stones.
function saddle(w: Work, data: number[], index: number) {
  const level = index === 1 ? -9.37 : -6.81;
  const flare = 1 - (data[6]/data[4]-1)*level*100/data[7];
  const x = flare*data[4]/200, z = flare*data[5]/200;
  reveal(w,x,z,sill,[
    [level+.17,.093,.65],[level+.12,.39,.95],[level+.017,.53,.99],
    [level-.39,.53,.77],[level-.48,.42,.51],[level-.71,.19,.64],
  ]);
  for (const side of [-1,1]) {
    for (const sign of [-1,1]) {
      w.beam(sign*(x-.36),level-.41,side*(z+.32),.79,1.2,.47,footing,Finish.Bed,.79);
    }
  }
}

/** A retaining course follows the two white parapets under the library.
 * The exposed bearings are a measured 9.1 m long either side of the ramp. */
function landing(w: Work) {
  w.begin([8133,16455,-74277,63]);
  for (const side of [-1,1]) {
    w.beam(7.06*side,-.023,.099,9.24,.286,.88,sill,Finish.Bed,.91);
    w.beam(7.06*side,-.312,.167,9.08,.16,.782,slate,Finish.Rough,.68);
    for (let row=0; row<5; row++) {
      const start = 2.55, width = 9.04;
      const n = w.detailed ? (row%2 ? 6 : 5) : 1;
      const edge = .28+.237*row;
      for (let j=0;j<n;j++) {
        const x = start+width*(j+.5)/n;
        w.beam(x*side,-.45-.547*row,edge,width/n-.011,.553,1.05,
          row === 4 ? footing : ashlar,Finish.Bed,.93-.06*row);
      }
      w.beam(2.74*side,-.384-.547*row,edge+.41,1.82+.396*row,.57,.55,
        row<1 ? sill : ashlar,Finish.Bed,.8,true);
    }
  }
}

/** The library crossing is the only true arch. Two battered abutments
 * support the long springers. Each curved bay is narrower on one bank. */
function vault(w: Work, profile: number[][]) {
  const middle = (profile.length - 1) / 2;
  // First the spandrel. Keep the generated stone behind the narrow raised
  // ring of voussoirs and tucked into the existing deck's lower reveal.
  for (let i = 0; i < profile.length; i++) {
    const [x, y, z, angle, bed, sunA, skyA, sunB, skyB] = profile[i];
    w.begin([x, y, z, angle / 100]);
    for (const side of [1, -1]) {
      const sun = side > 0 ? sunB : sunA, sky = side > 0 ? skyB : skyA;
      for (let j = 0; j <= 2; j++) {
        const t = side > 0 ? j / 2 : 1 - j / 2;
        const h = (bed - y - 8) / 100 * t;
        const gain = j === 1 ? .94 : .59;
        w.vertex(side * 2.955, h, 0, ashlar, gain, sun, sky, Finish.Bed,
          (i - middle) * .8, h + y / 100 - 175);
      }
    }
    if (i) w.stitch(w.count - 12, 6);
  }
  // Cut radial stones about a metre long along the intrados. The tan of
  // the rise varies from almost vertical to level under the keystone.
  function bevel(i: number) {
    const a = profile[i - 1], b = profile[i + 1];
    return Math.atan2(b[4] - a[4], Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const rim = [
    [.74, 2.83, .51], [.70, 3.10, .71], [.61, 3.18, 1.02],
    [-.15, 3.18, .86], [-.23, 3.09, .61], [-.23, 2.83, .47],
  ];
  let previous = -1;
  for (let i = 2; i < profile.length - 2; i++) {
    const a = profile[i], b = profile[i + 1];
    const n = w.detailed ? Math.max(1, Math.round(Math.abs(a[4] - b[4]) / 107)) : 1;
    const alpha = bevel(i), beta = bevel(i + 1);
    for (let j = 0; j < n; j++) {
      const tint = Math.sin(i * 724 + j * 597) * .113 + .996;
      for (const step of w.detailed ? [0, .057, .943] : [0]) {
        const t = (j + step) / n;
        const at = (k: number) => a[k] + (b[k] - a[k]) * t;
        const face = alpha + (beta - alpha) * t;
        const recessed = w.detailed && !step;
        w.begin([at(0), at(4), at(2), at(3) / 100]);
        for (const side of [1, -1]) {
          const sun = at(side > 0 ? 7 : 5), sky = at(side > 0 ? 8 : 6);
          for (let k = 0; k < rim.length; k++) {
            const [h, across, shade] = rim[side > 0 ? k : rim.length - 1 - k];
            const y = h * Math.cos(face), z = h * Math.sin(face);
            const width = across - (recessed ? .048 : 0);
            w.vertex(width * side, y, z, sill, tint * shade * (recessed ? .49 : 1), sun, sky, Finish.Bed,
              width * side + h * .73, y + at(4) / 100 - 175);
          }
        }
        if (previous >= 0) w.stitch(previous, 2 * rim.length);
        previous = w.count - 2 * rim.length;
      }
    }
  }
  // Iron ties on the springers. Small gilt ends mark the crown joint.
  for (const i of [middle - 5, middle, middle + 5]) {
    const [x, y, z, angle, bed] = profile[i];
    w.begin([x, bed, z, angle / 100]);
    const h = Math.min((y - bed) / 100 - .49, 2.83);
    w.beam(0, h, 0, 6.51, .63, .64, slate, Finish.Rough, .92);
    if (w.detailed) for (const side of [-1, 1]) {
      w.beam(3.26 * side, h - .07, 0, .064, .47, .47, iron, Finish.Metal, .87);
      w.beam(3.32 * side, h - .19, 0, .127, .242, .242, brass, Finish.Metal, 1);
    }
  }
}

function abutment(w: Work, data: number[], sky: Sample) {
  w.begin(data);
  const foot = shoe(w, data, sky);
  shaft(w, data, sky, foot);
  reveal(w, data[4] / 200, data[5] / 200, sill, [
    [2.30, -.48, .54], [2.12, .18, .70], [1.89, .21, .86],
    [1.80, .32, .71], [1.58, .36, .97], [1.47, .23, .65],
    [.51, .22, .77], [.42, .37, .77], [.13, .38, 1.08],
    [-.08, .18, .73], [-.21, .02, .43],
  ]);
  const flare = 1 + (data[6] / data[4] - 1) * 6.9 * 100 / data[7];
  reveal(w, data[4] * flare / 200, data[5] * flare / 200, slate, [
    [-6.12, .04, .47], [-6.21, .34, 1.21], [-6.34, .41, .87],
    [-6.68, .37, 1.18], [-6.73, .30, .71], [-7.09, .27, .74],
    [-7.16, .13, .44],
  ]);
  w.beam(0, 1.16, 0, 7.13, .47, .58, slate, Finish.Bed, .96, true);
  if (w.detailed) for (const side of [1, -1]) {
    w.beam(0, 1.08, 3.57 * side, .093, .31, .42, iron, Finish.Metal, .82, true);
    w.beam(0, 1.01, 3.65 * side, .118, .17, .18, brass, Finish.Metal, 1, true);
    w.beam(0, -6.28, 3.35 * side, .183, .49, .88, iron, Finish.Metal, .88, true);
    for (const d of [-1, 1]) {
      w.beam(.27 * d, -6.37, 3.462 * side, .104, .26, .26, brass, Finish.Metal, .98, true);
    }
  }
}

export function causeway(id: string, revision: string | undefined, detailed: boolean) {
  const plan = (paths as Record<string, Section>)[id];
  const light = (bake.sections as Record<string, Sky>)[id];
  if (!plan || !light || !revision || plan.rev !== revision || light.revision !== revision
    || plan.piers.length !== light.samples.length) return null;
  const arch = id === "steles" ? bake.vault : null;
  const supports = braces(id);
  const spare = (id === "mirror" ? 3200 : id === "library" ? 930 : 0) + (supports?.length ?? 0)*420;
  const w = arch
    ? new Work(detailed, [...plan.piers, ...arch.abutments.map(a => a.size)], detailed ? 2400 : 640)
    : new Work(detailed, plan.piers, spare);
  for (let i = 0; i < plan.piers.length; i++) {
    const data = plan.piers[i], sky = light.samples[i];
    w.begin(data);
    const foot = shoe(w, data, sky);
    shaft(w, data, sky, foot, !!supports);
    if (data[4] > 390) pavilion(w);
    else cap(w, plan.paths);
    const seat = supports?.[i];
    if (seat?.[0]) corbels(w,data,seat[0],seat[1],seat[3],seat[4],seat[2]);
    if (id === "mirror") {
      if (i === 1 || i === 2) saddle(w,data,i);
      if (i === 3) corbels(w,data,6.36,5.93,7.47,4.87);
      if (i === 4) corbels(w,data,6.36,7.32,6.49,4.89);
      if (i === 5) corbels(w,data,4.13,5.3,0);
      if (i === 6) corbels(w,data,4.53,0,5.58,3.7);
      if (i === 7) corbels(w,data,4.53,5.53,5.94,4.97);
    }
  }
  if (id === "library") landing(w);
  if (arch) {
    for (const a of arch.abutments) abutment(w, a.size, a.sample);
    vault(w, arch.profile);
  }
  return w.finish();
}
