/**
 * The five bays of arch.paifang(), measured in metres above the paving.
 * x runs across the wall, y is up and depth grows towards the approach.
 * Keep the builder independent of the renderer so Cycles can use the same
 * silhouette and albedos as the browser.
 */
import { BufferAttribute, BufferGeometry, Sphere } from "three";

// Old inlays, spandrels and lamps only. Each range is [first vertex, end vertex,
// first index, end index) in the original baked.craft.gate stream. A lamp
// and a post are separate even where the two silhouettes overlap.
export const GATE_BAY_RETIRED = [
  [154654, 157222, 644172, 658836],
  [158674, 160538, 666324, 676980],
  [161990, 163398, 684468, 692484],
  [167706, 170290, 716580, 730836],
] as const;

export const GATE_RIB_COUNT = 24;
const warp = 4, weft = 16;
export const GATE_SHADE = {
  ribs: GATE_RIB_COUNT, stays: 6, hoops: 32,
  ribRadius: .044, stayRadius: .019, hoopRadius: .061,
  ribOpacity: .43, stayOpacity: .29, hoopOpacity: .15, hemOpacity: .36,
  scallop: .018, stitch: .111, fold: .007, centre: .55, falloff: 1.9,
} as const;

// Integrate the thin strands over each vertex patch in the Cycles mesh
// before interpolating. A 1/16-high patch contains exactly two hoops.
// Sampling at its centre instead would put a hoop on every vertex.
function silkPatch(u: number, v: number) {
  const s = GATE_SHADE;
  const coverage = (centre: number, radius: number, width: number) =>
    Math.max(0, Math.min(centre + .5*width, radius) - Math.max(centre - .5*width, -radius)) / width;
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x-a)/(b-a)));
    return t*t*(3-2*t);
  };
  const ribs = coverage(u*s.ribs - Math.round(u*s.ribs), s.ribRadius, 1/warp);
  const stays = coverage(u*s.stays - Math.round(u*s.stays), s.stayRadius, s.stays/(s.ribs*warp));
  const hem = Math.min(v, 1-v), edge = hem + s.scallop * Math.cos(Math.PI*u*s.ribs);
  const stitch = coverage(edge - s.stitch, s.fold, 1/weft);
  const weave = 1 - s.ribOpacity*ribs - s.stayOpacity*stays - s.hoopOpacity*2*s.hoopRadius
    - s.hemOpacity*stitch;
  return { weave, edge, smooth, hem };
}

// Relative brightness of the lit shade at normal incidence. This is a
// source term. An unlit shade still transmits the same amount of sunlight.
export function gateSilkTransmission(u: number, v: number) {
  const { weave, edge, smooth, hem } = silkPatch(u,v);
  const s = GATE_SHADE;
  const hot = Math.exp(-s.falloff*((v-s.centre)*2)**2) * smooth(.009,.14,hem);
  // Relative linear luminance of the burnt-orange and warm paper fields.
  return weave * (.9+.1*smooth(.09,.19,edge)) * (.127+.873*hot*hot);
}

// Straight-through daylight across one skin of silk. The doubled cloth
// at the hem has a second layer of dye. These linear transmittances are
// an art estimate. Cycles traces both sides and reduces grazing light.
export function gateSilkDaylight(u: number, v: number) {
  const { weave, edge, smooth } = silkPatch(u,v);
  const folded = 1 - smooth(.084,.132,edge);
  return [.61,.316,.134].map(t => weave*t*(1-(1-t)*folded));
}
export const GATE_PENDANTS = [
  [-8.955, 51.52, 1], [-13.05, 48.88, .83],
  [8.955, 51.52, 1], [13.05, 48.88, .83],
] as const;
export const GATE_SHADE_Z = 12.79;

// Linear albedo and surface type. The fourth byte is a material tag, not
// opacity. Occlusion and the painted beams' UVs are stored independently.
type Paint = readonly [number, number, number, number];
type V = [number, number, number];
const timber: Paint = [27, 5, 3, 0], cinnabar: Paint = [98, 11, 4, 0];
const ink: Paint = [3, 9, 12, 0], jade: Paint = [9, 55, 42, 0];
const bronze: Paint = [70, 28, 8, 1], gilt: Paint = [202, 103, 24, 1];
const leaf: Paint = [239, 157, 52, 1], silk: Paint = [249, 62, 9, 2];
const tassel: Paint = [111, 6, 4, 3], painted: Paint = [9, 34, 43, 4];
const fret: Paint = [7, 42, 37, 5];
const malachite: Paint = [9, 53, 42, 7], azurite: Paint = [8, 31, 52, 7];
const tau = 2 * Math.PI;

class Shop {
  readonly pos: Float32Array;
  readonly nrm: Float32Array;
  readonly colour: Uint8Array;
  readonly bay: Float32Array;
  readonly ix: Uint16Array;
  readonly cornerSleeves: [number, number][] = [];
  readonly apron: { vertex: number; first: number; side: number }[] = [];
  readonly cords: { centre: number; sides: number[] }[] = [];
  count = 0;
  end = 0;

  readonly low: boolean;
  constructor(low: boolean, apronOnly = false) {
    this.low = low;
    // All five bays share one static mesh. Build directly into its arrays
    // to avoid growing and then copying several hundred thousand numbers.
    const vertices = apronOnly ? (low ? 512 : 2304) : (low ? 20_000 : 65_535);
    this.pos = new Float32Array(vertices * 3);
    this.nrm = new Float32Array(vertices * 3);
    this.colour = new Uint8Array(vertices * 3);
    this.bay = new Float32Array(vertices * 4);
    this.ix = new Uint16Array((apronOnly ? (low ? 512 : 3200) : (low ? 22_000 : 99_000)) * 3);
  }

  point(x: number, y: number, d: number, nx: number, ny: number, nz: number,
        c: Paint, ao: number, u = 0, v = 0) {
    const i = this.count * 3, j = this.count++ * 4;
    this.pos[i] = x; this.pos[i+1] = 40+y; this.pos[i+2] = 12+d;
    this.nrm[i] = nx; this.nrm[i+1] = ny; this.nrm[i+2] = nz;
    this.colour[i] = c[0]; this.colour[i+1] = c[1]; this.colour[i+2] = c[2];
    this.bay[j] = u; this.bay[j+1] = v; this.bay[j+2] = c[3]; this.bay[j+3] = ao;
  }

  tri(i: number, j: number, k: number) {
    this.ix[this.end++] = i;
    this.ix[this.end++] = j;
    this.ix[this.end++] = k;
  }

  // The corners run anticlockwise as seen from +Z. Reverse when a fitting
  // is mirrored, so the front face and the outward normal agree.
  quad(i: number, j: number, k: number, l: number, reverse = false) {
    if (reverse) { this.tri(i, k, j); this.tri(i, l, k); }
    else { this.tri(i, j, k); this.tri(i, k, l); }
  }

  /** A chamfered timber. For the tiny trim on Low keep just the six faces. */
  stock(x: number, y: number, d: number, w: number, h: number, depth: number,
        c: Paint, ao = 1, bevel = .013, diagonal = false) {
    const size: V = [w / 2, h / 2, depth / 2];
    const b = this.low ? 0 : Math.min(bevel, Math.min(...size) * .56);
    const n: V = [0, 0, 0], p: V = [0, 0, 0];
    const base = this.count;
    // All chamfers meet the six planes tangentially. Interpolating those
    // planes' normals across 13 mm of bevel rounds the highlight without
    // storing an additional 72 vertices per piece.
    const corner = (axis: number, side: number, u: number, v: number) =>
      base + axis*8 + (side>0 ? 4 : 0) + (v>0 ? u>0 ? 2 : 3 : u>0 ? 1 : 0);
    const emit = (axis: number, side: number, u: number, v: number, a: number, r: number) => {
      p[axis] = side * size[axis];
      p[u] = a * (size[u] - b);
      p[v] = r * (size[v] - b);
      if (diagonal) {
        const s = Math.SQRT1_2;
        this.point(x+s*(p[0]-p[2]), y+p[1], d+s*(p[0]+p[2]),
          s*(n[0]-n[2]), n[1], s*(n[0]+n[2]), c, ao);
      } else this.point(x + p[0], y + p[1], d + p[2], n[0], n[1], n[2], c, ao);
    };
    for (let i = 0; i < 3; i++) for (const a of [-1, 1]) {
      const j = (i + 1) % 3, k = (i + 2) % 3;
      const start = this.count;
      n[i] = a;
      emit(i, a, j, k, -1, -1);
      emit(i, a, j, k, 1, -1);
      emit(i, a, j, k, 1, 1);
      emit(i, a, j, k, -1, 1);
      this.quad(start, start + 1, start + 2, start + 3, a < 0);
      n[i] = 0;
      if (!b) continue;
      for (const r of [-1, 1]) {
        this.quad(corner(i,a,r,-1), corner(j,r,-1,a), corner(j,r,1,a), corner(i,a,r,1), a*r<0);
        if (i !== 0) continue;
        for (const s of [-1, 1]) {
          const x = corner(i,a,r,s), y = corner(j,r,s,a), z = corner(k,s,a,r);
          if (a*r*s > 0) this.tri(x, y, z);
          else this.tri(x, z, y);
        }
      }
    }
  }

  finish() {
    if (this.count * 3 > this.pos.length || this.end > this.ix.length)
      throw new Error(`Gate trim exceeds its mesh budget (${this.count} vertices, ${this.end/3} triangles)`);
    const g = new BufferGeometry();
    const n = this.count * 3;
    g.setAttribute("position", new BufferAttribute(this.pos.subarray(0, n), 3));
    g.setAttribute("normal", new BufferAttribute(this.nrm.subarray(0, n), 3));
    g.setAttribute("color", new BufferAttribute(this.colour.subarray(0, n), 3, true));
    g.setAttribute("bay", new BufferAttribute(this.bay.subarray(0, this.count * 4), 4));
    g.setIndex(new BufferAttribute(this.ix.subarray(0, this.end), 1));
    g.userData.cornerSleeves = this.cornerSleeves;
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
    return g;
  }
}

// A turned fitting. Each row is the drop from the hanger, radius, and
// optional x/z offset in the plane of the row. Positive drop is down.
type Row = [number, number, number?, number?];

function lantern(w: Shop, x: number, hook: number, scale: number) {
  const y = hook - 40, z = GATE_SHADE_Z - 12;
  const turn = (c: Paint, rows: Row[], sides: number, ao = 1, flutes = 0) => {
    const n = w.low ? Math.max(4, Math.floor(sides / 2)) : sides;
    for (let j = 0; j < rows.length; j++) {
      const [drop, r, dx = 0, dz = 0] = rows[j];
      const prev = rows[Math.max(0, j - 1)], next = rows[Math.min(j + 1, rows.length - 1)];
      const dr = next[1] - prev[1], dh = next[0] - prev[0];
      const inverse = 1 / Math.sqrt(dr * dr + dh * dh);
      // Stop each reed short of the rolled lip. The ends of consecutive
      // pieces use the same circular section and meet without overlaps.
      const flute = flutes * Math.sin(Math.PI * j / (rows.length - 1));
      for (let i = 0; i <= n; i++) {
        const phase = i / n, a = phase * tau;
        const radial = r * (1 - flute * .036 * Math.cos(12 * a));
        const normal = a - flute * .43 * Math.sin(12 * a);
        const index = w.count;
        w.point(x + (dx + radial * Math.cos(a)) * scale, y - drop * scale,
          z + (dz + radial * Math.sin(a)) * scale, Math.cos(normal) * dh * inverse, dr * inverse,
          Math.sin(normal) * dh * inverse, c, ao, phase, drop);
        if (i && j) w.quad(index - n - 2, index - n - 1, index, index - 1);
      }
    }
  };
  // Iron clevis let into the beam, red suspension cord, bronze ferrules.
  w.stock(x, y + .013, .548, .197, .18, .87, bronze, .66, .022);
  w.stock(x, y - .063, z, .228, .081, .228, leaf, .84, .016);
  turn(tassel, [[.06, .032], [.161, .024], [.422, .023], [.51, .041]], 10, .9);
  turn(gilt, [[.084, .052], [.118, .066], [.14, .061], [.161, .024]], 16);
  turn(bronze, [[.35, .019], [.401, .064], [.45, .048], [.489, .084], [.551, .062]], 18);
  turn(leaf, [[.391, .062], [.412, .071], [.432, .054]], 16);
  // Fluted cap, rolled edges and a dark line where the silk is bound.
  turn(bronze, [[.51, .047], [.55, .126], [.626, .151], [.696, .23], [.748, .366]], 48, .8, 1.64);
  turn(gilt, [[.748, .366], [.755, .405], [.764, .414], [.778, .391]], 48, .86);
  turn(ink, [[.778, .391], [.796, .409], [.816, .405]], 48, .87);
  turn(leaf, [[.816, .405], [.819, .432], [.834, .437], [.854, .396], [.86, .236]], 48, .92);

  // The silk is stretched between bamboo ribs. Make the bowing real so
  // its silhouette, normal and transmitted light share one rib phase.
  const steps = w.low ? weft/2 : weft, sides = GATE_RIB_COUNT * (w.low ? warp/2 : warp);
  for (let j = 0; j <= steps; j++) {
    const v = j / steps, t = (2 * v - 1) * .867;
    const r = Math.sqrt(1 - t * t), tilt = -t * 1.05;
    const scaleN = 1 / Math.sqrt(r * r + tilt * tilt);
    for (let i = 0; i <= sides; i++) {
      const u = i / sides, angle = tau * u, phase = angle * GATE_RIB_COUNT;
      const radius = (.562 - .006 * Math.cos(phase)) * r;
      const a = angle - .166 * Math.sin(phase);
      const k = w.count;
      w.point(x + scale * radius * Math.cos(angle), y - scale * (1.29 + (v - .5) * .94),
        z + scale * radius * Math.sin(angle), r * Math.cos(a) * scaleN, tilt * scaleN,
        r * Math.sin(a) * scaleN, silk, 1, u, v);
      if (i && j) w.quad(k - sides - 2, k - sides - 1, k, k - 1);
    }
  }
  turn(gilt, [[1.716, .25], [1.725, .365], [1.739, .386], [1.758, .375]], 48, .99);
  turn(bronze, [[1.758, .375], [1.769, .359], [1.798, .354]], 48, .89, 1);
  turn(leaf, [[1.798, .354], [1.809, .372], [1.824, .36], [1.839, .317]], 48, .97);
  turn(bronze, [[1.839, .317], [1.86, .286], [1.93, .042]], 48, .79, 1);
  turn(jade, [[1.901, .06], [1.959, .121], [2.006, .124], [2.069, .065], [2.121, .026]], 14, 1.31);
  turn(leaf, [[1.912, .079], [1.931, .117], [1.95, .108]], 14, .82);
  turn(tassel, [[2.034, .021], [2.123, .088], [2.211, .061], [2.24, .086]], 12);
  turn(gilt, [[2.154, .076], [2.197, .107], [2.227, .109], [2.249, .085]], 20);
  // Unsynchronised tips on a cluster of cords. The two smaller weights
  // pull the edge loops into a slight inward curve.
  const threads = w.low ? 7 : 19;
  const group = { centre:w.count, sides:[] as number[] };
  w.cords.push(group);
  for (let i = 0; i < threads; i++) {
    const a = tau * i / threads, dx = Math.cos(a), dz = Math.sin(a);
    const r = (w.low ? .047 : .022) * (1 + .28 * Math.sin(i * 4.04));
    const tip = 2.82 + .061 * Math.sin(i * 2.32 + x);
    turn(tassel, [[2.223, r, dx * .073, dz * .073], [2.31, r * 1.2, dx * .085, dz * .085],
      [2.62, r, dx * .098 + .017, dz * .091], [tip, r * .67, dx * .117 + .021, dz * .11]], 5,
      .92 + .31 * Math.cos(7.53 * i));
  }
  for (const a of [-1, 1]) {
    turn(timber, [[1.8, .018, a * .293], [1.96, .012, a * .314], [2.214, .015, a * .312]], 7);
    turn(gilt, [[2.149, .013, a * .312], [2.192, .046, a * .312], [2.222, .023, a * .312]], 9);
    group.sides.push(w.count);
    turn(tassel, [[2.206, .025, a * .312], [2.283, .042, a * .312], [2.499, .054, a * .343]], 9);
  }
}

// Convex head of a gilt pin. The dished washer goes into the face timber.
function pin(w: Shop, x: number, y: number, d: number, radius: number) {
  const sides = w.low ? 6 : 12;
  const centre = w.count;
  w.point(x, y, d + .63 * radius, 0, 0, 1, leaf, 1.16);
  for (const [r, h, n, c] of [
    [.59, .47, .63, leaf], [.76, .13, .91, gilt], [1, .09, .05, bronze], [1.07, -.09, .92, bronze],
  ] as const) {
    const start = w.count;
    for (let i = 0; i < sides; i++) {
      const a = tau * i / sides, u = Math.cos(a), v = Math.sin(a);
      w.point(x + u * r * radius, y + v * r * radius, d + radius * h, u * n,
        v * n, Math.sqrt(1 - n * n), c, c === bronze ? .58 : 1);
      const p = start + i, q = start + (i + 1) % sides;
      if (start === centre + 1) w.tri(centre, p, q);
      else w.quad(p - sides, p, q, q - sides);
    }
  }
}

// Relief cut along a cubic centreline. Each narrow blade slopes down into
// its bed, with a higher arris on one side. Curved normals let the leaf
// flash briefly as the visitor rises past it.
function carver(w: Shop, x: number, y: number, d: number, scale: number, side: number) {
  const section = w.low ? [-1, 0, 1] : [-1, -.66, -.19, .25, .76, 1];
  return (c: Paint, width: number, rise: number, path: number[]) => {
    const steps = w.low ? 5 : width < .03 ? 6 : 10;
    const [ax, ay, bx, by, cx, cy, dx, dy] = path;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, s = 1 - t;
      const px = s*s*s*ax + 3*s*t*(s*bx+t*cx) + t*t*t*dx;
      const py = s*s*s*ay + 3*s*t*(s*by+t*cy) + t*t*t*dy;
      const tx = s*s*(bx-ax) + 2*s*t*(cx-bx) + t*t*(dx-cx);
      const ty = s*s*(by-ay) + 2*s*t*(cy-by) + t*t*(dy-cy);
      const inv = 1 / Math.sqrt(tx*tx + ty*ty);
      const a = .055 + .945 * Math.sin(Math.PI * t) ** .68;
      for (const u of section) {
        const k = w.count;
        const relief = .93 * Math.sqrt(Math.max(0, 1 - u*u)) * (1 - .27*u);
        const cut = rise * (1.53 * u + .24) / width;
        const tilt = rise * .42 * Math.cos(Math.PI * t) * inv;
        const nz = 1 / Math.sqrt(1 + cut*cut + tilt*tilt);
        w.point(x + side * scale * (px - u * a * width * ty * inv),
          y + scale * (py + u * a * width * tx * inv),
          d - .004 + scale * a * rise * relief,
          side * nz * inv * (-ty * cut - tx * tilt), nz * inv * (tx * cut - ty * tilt),
          nz, c, .58 + .42 * relief);
        if (j && u > -1) {
          const back = k - section.length;
          w.quad(back - 1, k - 1, k, back, side < 0);
        }
      }
    }
  };
}

function lotus(w: Shop, x: number, y: number, d: number, scale: number) {
  for (const side of [-1, 1]) {
    const blade = carver(w, x, y, d, scale, side);
    // Two short lotus leaves above a long, rolled cloud end.
    blade(jade, .077, .08, [.02, -.067, .14, .079, .26, .209, .536, .248]);
    blade(gilt, .058, .075, [.044, -.112, .285, -.194, .514, .164, .923, .119]);
    blade(leaf, .039, .056, [.145, -.098, .514, -.45, .837, .193, 1.23, .157]);
    blade(gilt, .039, .047, [1.188, .157, 1.614, .164, 1.416, -.239, 1.25, -.016]);
    if (!w.low) {
      blade(jade, .052, .048, [.578, -.092, .754, -.009, 1.04, -.239, 1.172, -.187]);
      blade(leaf, .026, .037, [.585, -.11, .919, -.322, 1.359, -.126, 1.553, -.256]);
      blade(gilt, .024, .038, [1.239, -.015, 1.213, .039, 1.271, .082, 1.308, .036]);
    }
    blade(leaf, .078, .107, [.016, -.177, .218, -.035, .093, .081, .005, .249]);
  }
  pin(w, x, y - .053 * scale, d + .061 * scale, scale * .091);
}

// The central sparrow braces carry an apron below the architrave. Cut
// a dark cove and gilt bead into its lower edge, then carve the cloud
// scrolls in relief. The deeper end shoulders into the red shaft.
function spandrel(w: Shop, side: number, edge = .2) {
  w.apron.push({ vertex:w.count, first:w.end, side });
  const contour = [
    [3.782,15.307], [3.873,15.191], [4.056,15.112], [4.306,15.062],
    [4.386,15.001], [4.501,14.877], [4.644,14.803], [4.909,14.75],
    [5.041,14.738], [5.177,14.683], [5.228,14.571], [5.356,14.48],
    [5.594,14.44], [5.683,14.384], [5.767,14.239], [5.951,14.047],
    [6.073,14.002], [6.184,14.013], [6.267,14.078],
  ];
  type Cut = [height: number, projection: number, material: Paint, occlusion: number];
  const profile: Cut[] = w.low ? [
    [0,edge,ink,.61], [0,.428,gilt,.81], [.065,.458,ink,.72], [2,.458,ink,.75],
  ] : [
    [0,edge,ink,.58], [0,.366,jade,.78], [.021,.435,gilt,.94], [.067,.471,bronze,.81],
    [.084,.462,ink,.58], [.109,.446,ink,.71], [2,.446,ink,.76],
  ];
  for (let i = 0; i+1 < contour.length; i++) {
    const [x,y] = contour[i], [x1,y1] = contour[i+1];
    const dx = x1-x, dy = y1-y;
    for (let j = 0; j+1 < profile.length; j++) {
      const [h,d,c,ao] = profile[j], [h1,d1] = profile[j+1];
      const k = w.count;
      const nx = dy*(d1-d), ny = -dx*(d1-d), nz = dx*(h1-h);
      const inv = 1 / Math.sqrt(nx*nx + ny*ny + nz*nz);
      for (const [u,v] of [contour[i],contour[i+1]]) for (const [lift,z] of [profile[j],profile[j+1]]) {
        const height = lift > 1 ? 15.38 : v + lift*Math.min(1,(15.38-v)*4.6);
        w.point(side*u, height, z, side*nx*inv, ny*inv, nz*inv, c, ao);
      }
      w.quad(k,k+2,k+3,k+1,side<0);
    }
  }
  const d = w.low ? .458 : .446;
  const stroke = carver(w, 0, 0, d, 1, side);
  stroke(jade, .068,.094,[4.04,15.31, 4.438,15.189, 4.743,15.342, 5.094,15.193]);
  stroke(jade, .113,.087,[4.49,15.215, 4.74,14.953, 5.089,15.142, 5.31,14.974]);
  stroke(leaf, .037,.056,[4.144,15.289, 4.543,15.038, 4.666,15.267, 5.002,15.249]);
  stroke(gilt, .044,.052,[4.478,15.114, 4.802,14.827, 5.134,15.106, 5.461,14.941]);
  stroke(jade, .101,.106,[5.221,14.825, 5.512,14.729, 5.764,14.997, 6.116,14.49]);
  stroke(gilt, .056,.073,[6.09,14.346, 5.75,15.044, 5.41,14.862, 5.047,15.134]);
  stroke(leaf, .052,.06,[5.046,15.134, 4.801,15.339, 4.648,15.023, 4.914,15.07]);
  stroke(jade, .129,.1,[5.116,15.242, 5.452,15.03, 5.786,15.292, 6.071,14.941]);
  stroke(gilt, .045,.078,[6.086,15.048, 5.906,15.301, 5.537,15.269, 5.373,15.145]);
  if (!w.low) {
    stroke(leaf, .029,.044,[5.378,15.146, 5.146,14.963, 5.638,14.932, 5.493,15.118]);
    stroke(leaf, .027,.039,[5.334,14.671, 5.635,14.642, 5.785,14.731, 5.953,14.312]);
    stroke(gilt, .029,.049,[5.833,14.884, 5.846,14.994, 5.764,15.087, 5.625,15.076]);
  }
  pin(w, side*5.94, 14.806, d+.052, .156);
}

// Paint laid on three distinct faces. The underside is a separate panel,
// facing down. Split at the central fold so mip gradients remain local.
function panel(w: Shop, cx: number, bottom: number, d: number, length: number,
               height: number, row: number, back: boolean, shade: number) {
  const fold = cx === 0;
  const side = back ? -1 : 1;
  const across = [0, .047, .16, .39, .5, .61, .84, .953, 1];
  const down = [0, .069, .24, .61, .91, 1];
  for (const v of down) for (const u of across) {
    const k = w.count;
    const ao = (.48 + .52 * Math.min(1, Math.min(u, 1-u)*6.25))
      * (.56 + .44 * Math.min(1, v*4.17, (1-v)*8)) * shade;
    const tx = .008 + .984 * (fold ? Math.abs(2*u - 1) : u);
    const ty = (row + .033 + .934 * v) * .25;
    const x = cx + (u - .5) * length;
    if (row === 3) w.point(x, bottom - .008, (1 - 2*v) * d, 0, -1, 0, painted, ao, tx, ty);
    else w.point(x, bottom + height * (1 - v), side*d, 0, 0, side, painted, ao, tx, ty);
    if (u && v) w.quad(k - across.length - 1, k - 1, k, k - across.length, back);
  }
}

// Profile on the projecting seat for the roof brackets. In bracket_band
// the 76 cm wide plates cross short of the corners, leaving a 32 cm
// return on all four sides. Carry the same stepped profile round all 12
// edges, mitring both the inside and outside corners at each depth.
function fascia(w: Shop, cx: number, span: number, bottom: number) {
  const f = span*.5 + .722, e = f + .32;
  const plan = [
    [-f, 1.22, -1, 1], [f, 1.22, 1, 1], [f, .9, 1, 1], [e, .9, 1, 1],
    [e, -.9, 1, -1], [f, -.9, 1, -1], [f, -1.22, 1, -1], [-f, -1.22, -1, -1],
    [-f, -.9, -1, -1], [-e, -.9, -1, -1], [-e, .9, -1, 1], [-f, .9, -1, 1],
  ];
  type Cut = [height: number, projection: number, material: Paint, ao: number];
  const cuts: Cut[] = w.low ? [
    [-.012, -.164, ink, .52], [-.009, .024, gilt, .73], [.043, .032, fret, .86],
    [.155, .026, jade, .82], [.208, .012, ink, .71], [.208, -.16, ink, .49],
  ] : [
    [-.012, -.251, ink, .56], [-.012, .015, jade, .73], [.016, .041, gilt, .81],
    [.038, .042, bronze, .76], [.05, .018, ink, .52], [.055, .011, fret, .91],
    [.151, .011, jade, .63], [.162, .026, gilt, .84], [.176, .032, jade, .75],
    [.205, .021, ink, .56], [.205, -.188, ink, .46],
  ];
  for (let i = 0; i < plan.length; i++) {
    const a = plan[i], b = plan[(i+1) % plan.length];
    const nx = Math.sign(a[1]-b[1]), nz = Math.sign(b[0]-a[0]);
    const length = Math.abs(b[0]-a[0]) + Math.abs(b[1]-a[1]);
    const repeats = Math.max(1, Math.round(length / .262));
    for (let j = 0; j + 1 < cuts.length; j++) {
      const [h, d, c, ao] = cuts[j], [h2, d2] = cuts[j+1];
      const dh = h2 - h, dd = d2 - d, inv = 1 / Math.sqrt(dh*dh + dd*dd);
      const k = w.count;
      for (let m = j; m <= j+1; m++) {
        const [y, outward] = cuts[m];
        for (const q of [a, b]) {
          w.point(cx + q[0] + outward*q[2], bottom + y, q[1] + outward*q[3],
            nx*dh*inv, -dd*inv, nz*dh*inv, c, ao, q === a ? 0 : repeats, m - j);
        }
      }
      w.quad(k, k+1, k+3, k+2);
    }
  }
}

// Three tiers of interlocked dougong carry each exposed inside corner.
// These are the four faces seen from below as the path passes the gate.
// Retain these sleeves in the bake and on unfamiliar source meshes.
// ridge-sites removes just their index ranges once the fitted corners
// are in place. Keep the purlins above them in every version.
function cornerSet(w: Shop, x: number, y: number, side: number) {
  const z = .84;
  const t = Math.SQRT1_2;
  // The top purlins cross just above the cantilever. The inner side
  // projects beyond the roof, so this bright end grain is visible.
  w.stock(x-.11*side, y+1.08, z+.498, 1.342, .147, .131, ink, .82);
  w.stock(x-.11*side, y+1.115, z+.568, 1.331, .031, .038, gilt, .74);
  w.stock(x+side*.5, y+1.081, 0, .137, .149, 2.776, ink, .81);
  w.stock(x+side*.57, y+1.115, 0, .038, .031, 2.766, gilt, .79);
  const first = w.end;
  w.stock(x, y+.306, z, .351, .228, .351, jade, .82, .047, true);
  w.stock(x, y+.379, z, .376, .044, .376, bronze, .9, .009, true);
  if (w.low) {
    w.cornerSleeves.push([first,w.end]);
    return;
  }
  function arm(a: number, b: number, offset: number, ax: number, az: number, h: number, paint: Paint) {
    const len = b-a, roll = Math.min(.157, .28*len);
    const beak = h === .64 && a === -.166, mask = h === .88 && a === -.166;
    const outline = beak ? [
      [.547,.149], [a,.149], [a,-.008], [.474,-.008], [.611,-.097], [.572,.056],
    ] : mask ? [
      [a,-.008], [.665,-.008], [.741,.063], [.665,.149], [a,.149],
    ] : [
      [a+roll, -.008], [b-roll, -.008], [b-.4*roll, .016], [b-.1*roll, .053],
      [b, .095], [b, .148], [a, .148], [a, .095], [a+.1*roll, .053], [a+.4*roll, .016],
    ];
    const cx = x + side*t*offset, cz = z + t*offset;
    const point = (id: number, r: number, du: number, dh: number, dr: number, tint: Paint, ao: number) => {
      const [u, v] = outline[id];
      w.point(cx+u*ax-r*az, y+h+v, cz+u*az+r*ax,
        du*ax-dr*az, dh, du*az+dr*ax, tint, ao, (u-a)/len, (v+.008)/.156);
    };
    for (const sign of [-1, 1]) {
      const start = w.count;
      for (let i = 0; i < outline.length; i++) {
        point(i, sign*.065, 0, 0, sign, paint, .89);
        if (i<2) continue;
        if (sign>0) w.tri(start, start+i-1, start+i);
        else w.tri(start, start+i, start+i-1);
      }
    }
    for (let i = 0; i < outline.length; i++) {
      const j = (i+1)%outline.length;
      const dx = outline[j][0]-outline[i][0], dy = outline[j][1]-outline[i][1];
      const inv = 1 / Math.sqrt(dx*dx + dy*dy);
      const tip = beak ? i === 4 : mask ? i === 1 || i === 2 : i === 4 || i === 6;
      const tint = tip ? gilt : i === 0 || i === 5 ? ink : jade;
      const k = w.count;
      for (const id of [i,j]) for (const r of [-.065,.065])
        point(id,r,dy*inv,-dx*inv,0,tint,tip ? .75 : .69);
      w.quad(k,k+2,k+3,k+1);
    }
  }
  // Rotated 45 degrees on the corner block, with a pair of outriggers
  // running square to the neighbouring walls.
  for (let tier = 0; tier < 3; tier++) {
    const h = [.4,.64,.88][tier], reach = [.33,.587,.716][tier];
    arm(-.166,reach,0,side,0,h,azurite);
    arm(-.166,reach,0,0,1,h,azurite);
    arm(-.166,reach,0,t*side,t,h,malachite);
    const top = tier === 2;
    const l = tier ? .479 : .328;
    arm(-l,l,top ? .26 : 0,t,-side*t,h,malachite);
    if (tier) arm(-.328,.328,top ? .5 : .26,t,-side*t,h,azurite);
    if (top) break;
    const r = tier ? .41 : .26;
    for (const sign of [-1,1]) {
      w.stock(x+t*sign*r, y+h+.19, z-t*side*sign*r, .19,.112,.19,timber,.82,.02,true);
      if (tier) w.stock(x+t*(side+sign)*.26, y+h+.19, z+t*(1-side*sign)*.26,
        .186,.109,.186,timber,.84,.018,true);
    }
    const q = tier ? .5 : .26;
    w.stock(x+t*side*q,y+h+.19,z+t*q,.19,.112,.19,cinnabar,.81,.02,true);
  }
  w.cornerSleeves.push([first,w.end]);
}

// The original beams meet the shafts through a mortise. Set the new face
// 7 mm proud of the old paint (the atlas mesh is quantized to ~0.54 mm).
// The applied mouldings cover the cut ends. Pegs pass through the straps.
function lintel(w: Shop, cx: number, span: number, bottom: number, upper: boolean) {
  const h = upper ? 1.08 : .84;
  const d = .5296 * (upper ? 1.08 : 1) + .007;
  const centre = cx === 0;
  const row = centre ? 0 : upper ? 2 : 1;
  const length = span - .34;
  const shade = upper ? .64 : .93;
  panel(w, cx, bottom, d, length, h, row, false, shade);
  panel(w, cx, bottom, d, length, h, row, true, shade * .82);
  if (!upper) panel(w, cx, bottom, d, length, h, 3, false, .92);
  for (const side of [-1, 1]) {
    const y = bottom + (side < 0 ? .032 : h - .025);
    const rail = span - .906;
    w.stock(cx, y, d + .007, rail, .087, .093, ink, shade);
    w.stock(cx, y + .013 * side, d + .052, rail, .023, .04, gilt, shade);
    w.stock(cx, y, -d, span - .726, .081, .094, jade, .8);
    const x = cx + side * (span * .5 - .454);
    w.stock(x, bottom + h*.5, d - .042, .211, h + .059, .208, timber, shade, .025);
    w.stock(x, bottom + h*.5, d + .066, .126, h + .027, .064, bronze, shade, .016);
    for (const a of [-1, 1]) {
      const yy = bottom + h * .5 + a * (h * .5 - .144);
      pin(w, x, yy, d + .098, .055);
      if (!w.low) w.stock(x - side * .113, yy, d + .046, .153, .033, .048, gilt, shade);
    }
    if (upper) continue;
    // The projecting end of the bearing crosses the soffit. The raised
    // cheek carries the overhang down into the post's existing collar.
    const q = x - side * .278;
    w.stock(q, bottom - .074, 0, .487, .149, 1.241, jade, .83, .034);
    w.stock(q, bottom - .126, .613, .439, .038, .049, gilt, .81);
    w.stock(q + side * .083, bottom - .204, 0, .367, .123, 1.049, timber, .76);
    w.stock(q, bottom - .201, .521, .179, .13, .056, cinnabar, .88);
    pin(w, q, bottom - .201, .551, .044);
    if (!centre) {
      w.stock(q - side * .247, bottom - .111, 0, .131, .304, .908, timber, .81, .018);
      w.stock(q - side * .103, bottom - .042, 0, .981, .079, .713, jade, .73);
      w.stock(q - side * .31, bottom - .173, 0, .381, .134, .593, jade, .83);
    }
  }
  if (centre) {
    for (const x of [-3.99, 0, 3.99]) lotus(w, x, bottom + .5*h, d, upper ? 1.14 : 1.036);
  } else {
    lotus(w, cx, bottom + .5*h, d, span * .172);
  }
  if (upper) fascia(w, cx, span, bottom+h);
}

function sideBay(w: Shop, index: number) {
  const [x, top, scale] = GATE_PENDANTS[index];
  const span = scale < 1 ? 3.69176 : 4.50214, b = top - 40;
  const cx = Math.sign(x) * (scale < 1 ? 13.05212 : 8.95517);
  lintel(w, cx, span, b, false);
  lintel(w, cx, span, b + 2.52, true);
  cornerSet(w, cx-Math.sign(x)*(span*.5+.662), b+3.6, -Math.sign(x));
  // Give the ice-crack lattice a rebated jamb and projecting sill. Keep
  // both inside the adjacent shafts and behind the main beam's drip line.
  for (const side of [-1, 1]) {
    const u = cx + side * (span * .5 - .631);
    w.stock(u, b + 1.68, .259, .116, 1.709, .296, cinnabar, .82, .021);
    w.stock(u - side*.049, b + 1.68, .395, .039, 1.506, .041, bronze, .84);
    const v = b + 1.68 + side * .786;
    w.stock(cx, v, .31, span - 1.277, .129, .261, timber, .86, .019);
    w.stock(cx, v - side*.027, .442, span - 1.291, .033, .044, cinnabar, 1);
  }
  lantern(w, x, top, scale);
}

// Some rails span more than twelve metres with both ends buried in the
// column. Interpolating the light measured there blackens the entire run.
// Add stations along each straight strip, sharing the edge of each bevel
// with its neighbour. Only the offline light solver needs the station IDs.
function sampleMouldings(w: Shop, rails?: Set<number>) {
  const { pos, nrm, colour, bay, ix, end } = w;
  const edges = new Map<number, number>();
  function line(i: number, j: number, steps: number) {
    const lo = Math.min(i, j), hi = Math.max(i, j);
    const key = lo * 65536 + hi;
    const found = edges.get(key);
    if (found !== undefined) return found;
    const start = w.count;
    edges.set(key, start);
    rails?.add(lo);
    rails?.add(hi);
    // Both ends have the same normal, pigment and material. Keep the
    // fret's unwrapped phase and any variation in occlusion along the edge.
    for (let m = 1; m < steps; ++m) {
      const k = w.count++, t = m / steps;
      rails?.add(k);
      for (let a = 0; a < 3; ++a) {
        pos[3*k+a] = pos[3*lo+a] + t * (pos[3*hi+a] - pos[3*lo+a]);
        nrm[3*k+a] = nrm[3*lo+a];
        colour[3*k+a] = colour[3*lo+a];
      }
      for (let a = 0; a < 4; ++a)
        bay[4*k+a] = bay[4*lo+a] + t * (bay[4*hi+a] - bay[4*lo+a]);
    }
    return start;
  }

  let sleeve = 0;
  for (let k = 0; k < end; k += 3) {
    // Keep the removable corner index ranges and every painted panel intact.
    if (sleeve < w.cornerSleeves.length && k === w.cornerSleeves[sleeve][0]) {
      k = w.cornerSleeves[sleeve++][1] - 3;
      continue;
    }
    let a = ix[k], b = ix[k+1], c = ix[k+2], d = ix[k+5];
    if (a !== ix[k+3] || bay[4*a+2] === 4) continue;
    // Recover the four corners in winding order for both forms of Shop.quad.
    if (c !== ix[k+4]) {
      if (b !== d) continue;
      d = c; c = b; b = ix[k+4];
    }
    const min = .95;
    const x = Math.abs(pos[3*a] - pos[3*c]);
    const y = Math.abs(pos[3*a+1] - pos[3*c+1]);
    const z = Math.abs(pos[3*a+2] - pos[3*c+2]);
    if (x < min && y < min && z < min) continue;
    const axis = x >= min ? 0 : y >= min ? 1 : 2;
    // Rotate by a corner to put the long edges along AB and DC.
    if (Math.abs(pos[3*a+axis] - pos[3*b+axis]) < min) {
      const old = a; a = d; d = c; c = b; b = old;
    }
    const l = pos[3*b+axis] - pos[3*a+axis], r = pos[3*c+axis] - pos[3*d+axis];
    if (l*r <= 0 || Math.min(Math.abs(l), Math.abs(r)) < min) continue;
    // Short returns and back rails get fewer stations than the front lip.
    const pitch = axis === 2 ? .45 : (pos[a*3+2] + pos[c*3+2]) * .5 >= 12 ? .345 : .96;
    const steps = Math.ceil(.5 * Math.abs(l+r) / pitch);
    if (steps < 2) continue;
    const u = line(a, b, steps), v = line(d, c, steps);
    // Overwrite this pair with its first strip and append the remainder.
    // Existing vertex addresses are also the bake's lookup keys.
    for (let m = 1, i = a, j = d; m <= steps; ++m) {
      const p = m === steps ? b : u + (a < b ? m-1 : steps-m-1);
      const q = m === steps ? c : v + (d < c ? m-1 : steps-m-1);
      if (m === 1) {
        ix[k] = i; ix[k+1] = p; ix[k+2] = q;
        ix[k+3] = i; ix[k+4] = q; ix[k+5] = j;
      } else w.quad(i, p, q, j);
      i = p; j = q;
    }
    k += 3;
  }
}

export type GateStock = Pick<Shop, "pos" | "nrm" | "bay" | "ix" | "colour" | "count" |
  "end" | "point" | "quad" | "apron" | "cords">;

// Extend the return across the flat underside to the forward cove.
// The same roll is cut on both faces to close the joint at z=12.2.
export function innerApron(low: boolean): GateStock {
  const w = new Shop(low,true);
  spandrel(w,1,-.2);
  if (w.count*3>w.pos.length || w.end>w.ix.length) throw Error("Check gate return capacity");
  return w;
}

export function getGateBayGeometry(low: boolean, rails?: Set<number>, finish?: (w: GateStock) => Uint16Array) {
  const w = new Shop(low);
  for (let i = 0; i < GATE_PENDANTS.length; i++) sideBay(w, i);
  lintel(w, 0, 13.4082, 15.36, false);
  lintel(w, 0, 13.4082, 18.84, true);
  spandrel(w,-1);
  spandrel(w,1);
  if (!low) sampleMouldings(w, rails);
  // The export stops at its original measuring sites. At display time
  // finer curves and filaments interpolate that same set of observations.
  const pairs = low ? undefined : finish?.(w);
  const mesh = w.finish();
  if (pairs) mesh.userData.gateSamples = pairs;
  return mesh;
}
