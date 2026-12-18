/**
 * The long marble flights between the peaks. Each streamed set carries one
 * indexed trim mesh, including the entrance carvings and the visible treads.
 * scripts/bridge-paths.mjs measures the coping and supports, and
 * scripts/causeway-flights.mjs measures the walking line and light access.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import { braces } from "@/lib/sect/causeway-braces";
import { distantBearing } from "@/lib/sect/causeway-distance";
import { shadeStandIn } from "./causeway-distant-light";
import paths from "@/lib/sect/bridge-paths.json";
import book from "@/lib/sect/causeway-flights.json";
import {
  APRON_CUTS, entranceWall, LANDING_CUTS, railCurve, railPoint, stairAprons,
  type RailPoint as Point, type RailCurve,
} from "@/lib/sect/causeway-route";
import { type FlightBook, GAIN, RAIL, StairBuilder, type Tint } from "@/lib/sect/causeway-stairs";
import { entranceCarvings } from "@/lib/sect/causeway-yubu";
import { finishRail } from "./causeway-rails";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";
import { sliceBudget, yieldToBrowser, type SliceOptions } from "./prepare";

type Section = { rev: string; paths: number[][][]; piers: number[][] };
const exposure: { sections: Record<string, FlightBook>; entrance: string; aprons: string } = book;

// Linear colours. Divide by the material gain when writing to the normalized attribute so
// paper windows can exceed white and pick up the same bloom as the gate's lights.
const limestone: Tint = [0.49, 0.44, 0.34];
const granite: Tint = [0.23, 0.215, 0.185];
const jade: Tint = [0.065, 0.105, 0.105];
const recess: Tint = [0.026, 0.031, 0.033];
const gilt: Tint = [0.72, 0.39, 0.115];
const lamp: Tint = [2.45, 0.94, 0.27];
const bronze: Tint = [0.39, 0.283, 0.152];
const marble: Tint = [0.68, 0.54, 0.39];

// Cross-section relative to the highest inner corner of the wall. The original coping runs
// from (0,0) to (0.4,-0.6), the soffit is 2.6 m down. The bevels on the two lips turn toward
// the sky. Their undersides turn back into the marble, leaving a band of original stone visible.
type Profile = [offset: number, elevation: number, tint: Tint, light: number][];
const coping: Profile = [
  [0.07, -0.27, recess, 0.4],
  [-0.08, -0.17, granite, 0.62],
  [-0.08, 0.05, limestone, 0.94],
  [0.05, 0.115, limestone, 1.2],
  [0.48, 0.025, granite, 1.1],
  [0.56, -0.10, granite, 0.74],
  [0.55, -0.18, gilt, 0.81],
  [0.47, -0.23, recess, 0.36],
  [0.47, -0.68, jade, 0.74],
  [0.56, -0.73, limestone, 1.0],
  [0.56, -0.88, granite, 0.53],
  [0.33, -1.01, recess, 0.22],
];
const ledge: Profile = [
  [0.32, -1.82, granite, 0.7],
  [0.63, -1.96, limestone, 1.06],
  [0.63, -2.12, granite, 0.68],
  [0.53, -2.19, recess, 0.32],
  [0.53, -2.46, jade, 0.82],
  [0.46, -2.65, granite, 0.4],
  [-0.15, -2.68, recess, 0.37],
  [-0.15, -2.44, recess, 0.3],
];
const cheek: Profile = [
  [-0.08, -1.62, granite, 0.54],
  [-0.08, -0.16, limestone, 0.76],
  ...coping.slice(2, -1),
  [0.48, -0.98, granite, 0.6],
  [0.48, -1.84, limestone, 0.76],
  ...ledge.slice(1),
];
// At long range the fine bevels would be subpixel. The stand-in follows the same bends and
// catches the same light with a single silhouette, without individual posts or lights.
const distant: Profile = [
  [-0.08, -0.92, granite, 0.6],
  [-0.08, 0.07, limestone, 1.0],
  [0.55, 0.03, granite, 0.75],
  [0.56, -0.65, jade, 0.63],
  [0.56, -1.43, limestone, 0.85],
  [0.56, -2.68, recess, 0.42],
];

// Continuous outer bevels hold the rail silhouette several stops away.
const exposed: Profile = [
  [-.08,-1.32,granite,.58],
  [-.08,.10,limestone,.97],
  [.52,.04,granite,.84],
  [.55,-.128,granite,.61],
  [.55,-.18,jade,.51],
  [.56,-.77,limestone,.91],
  [.56,-1.87,limestone,.78],
  [.62,-2.07,jade,.56],
  [.56,-2.68,recess,.64],
];

// Cover the backing slab on both sides, including the lowered return just
// above each tread. A shallow cove keeps the raised field in partial shade.
const dressed: Profile = [
  [-.068, -1.46, granite, .47],
  [-.074, -.98, granite, .64],
  [-.079, -.91, limestone, .87],
  [-.062, -.80, limestone, .92],
  [-.062, -.25, limestone, .97],
  [-.098, -.18, granite, .65],
  [-.121, -.12, granite, .89],
  [-.118, .024, limestone, .97],
  [-.043, .108, limestone, 1.13],
  [.092, .128, limestone, 1.15],
  [.448, .069, limestone, 1.07],
  [.561, -.041, granite, .97],
  [.564, -.127, granite, .77],
  [.512, -.18, bronze, .79],
  [.473, -.235, recess, .46],
  [.467, -.656, jade, .82],
  [.561, -.711, limestone, .97],
  [.573, -.856, granite, .65],
  [.477, -.922, granite, .49],
  [.466, -1.055, limestone, .93],
  [.466, -1.772, limestone, .92],
  [.487, -1.858, granite, .72],
  [.616, -1.96, limestone, .98],
  [.626, -2.132, granite, .86],
  [.527, -2.205, recess, .42],
  [.524, -2.452, jade, .83],
  [.467, -2.61, granite, .61],
  [-.16, -2.67, recess, .41],
];

class Stonework extends StairBuilder {
  farFaces?: Uint8Array;
  /** A square or rectangular post. Heights, half-widths and light are per course. */
  column(p: Point, offset: number, courses: [number, number, number, Tint, number][]) {
    let first = true;
    for (const [h, x, z, tint, light] of courses) {
      const start = this.count;
      // The two sides looking away from the bake's western sun share the cooler shadow.
      const sun = -0.94 * p.nx + 0.31 * p.nz;
      const along = 0.94 * p.nz + 0.31 * p.nx;
      const k = tint === lamp ? 0 : light * (this.detailed && this.kind ? .069 : .23);
      this.vertex(p, offset - x, h, -z, tint, light - k * (sun + along));
      this.vertex(p, offset + x, h, -z, tint, light + k * (sun - along));
      this.vertex(p, offset + x, h, z, tint, light + k * (sun + along));
      this.vertex(p, offset - x, h, z, tint, light - k * (sun - along));
      if (!first) this.join(start - 4, 4, true);
      else {
        this.triangle(start, start + 1, start + 2);
        this.triangle(start, start + 2, start + 3);
      }
      first = false;
    }
    const a = this.count - 4;
    this.triangle(a, a + 2, a + 1);
    this.triangle(a, a + 3, a + 2);
  }

  post(p: Point, lit: boolean, edge: boolean, light: number) {
    this.kind = RAIL.post;
    this.light = light;
    const width = edge ? 1.16 : 1;
    const lift = lit ? 0 : edge ? .124 : .032 * Math.cos(17.12 * p.x + p.z);
    this.column(p, 0.26, [
      [-2.52, 0.36, 0.17, recess, 0.48],
      [-2.01, 0.43, 0.24, granite, 0.66],
      [-1.84, 0.38, 0.18, limestone, 0.92],
      [-0.31, 0.36, 0.16, granite, 0.7],
      [.218 + lift, .34, .22 * width, limestone, .94],
      [.273 + lift, .393, .273 * width, recess, .58],
      [.406 + lift, .403, .277 * width, edge ? granite : jade, 1.09],
      [.516 + lift, .24, .176 * width, limestone, 1.05],
    ]);
    if (this.detailed && !lit) {
      const rise = edge ? .285 : .15;
      this.column(p, .26, [
        [.447 + lift, .184, .148, granite, .69],
        [.521 + lift, .163, .126, bronze, .89],
        [.546 + lift, .112, .093, granite, .72],
        [.591 + lift, .17, .13, limestone, .98],
        [.543 + rise + lift, .042, .034, limestone, 1.01],
      ]);
    }
    if (lit) {
      this.kind = RAIL.lantern;
      // A gilt foot, paper light box, overhanging tiled cap and a little pagoda finial.
      if (this.detailed) this.lantern(p);
      else this.column(p, 0.26, [
        [0.49, 0.23, 0.23, jade, 0.61],
        [0.66, 0.18, 0.18, gilt, 0.89],
        [0.74, 0.20, 0.20, recess, 0.47],
        [0.78, 0.20, 0.20, lamp, 1],
        [1.19, 0.23, 0.23, lamp, 1],
        [1.23, 0.23, 0.23, recess, 0.4],
        [1.31, 0.45, 0.45, jade, 0.48],
        [1.36, 0.45, 0.45, gilt, 0.94],
        [1.40, 0.34, 0.34, jade, 1.1],
        [1.59, 0.09, 0.09, jade, 0.68],
        [1.77, 0.02, 0.02, gilt, 1.3],
      ]);
    }
    this.kind = RAIL.trim;
    this.light = 255;
  }

  /** Lift the four corners of a tiled hood. The returning brim shadows the
   * paper and projects slightly beyond the beam at each hip. */
  lantern(p: Point) {
    const profile: [number, number, Tint, number, number][] = [
      [.472, .235, granite, .78, 0],
      [.58, .18, jade, .81, 0],
      [.632, .15, gilt, .84, 0],
      [.683, .246, jade, .97, 0],
      [.748, .248, recess, .41, 0],
      [.787, .204, lamp, 1, 0],
      [1.17, .226, lamp, 1, 0],
      [1.221, .249, recess, .61, 0],
      [1.27, .312, jade, .79, .01],
      [1.29, .418, recess, .42, .079],
      [1.345, .435, bronze, .97, .094],
      [1.389, .371, jade, 1.05, .044],
      [1.453, .196, jade, .93, .017],
      [1.539, .085, jade, .83, 0],
      [1.565, .094, gilt, 1.08, 0],
      [1.628, .061, bronze, .72, 0],
      [1.724, .021, gilt, 1.18, 0],
    ];
    const corners = [[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
    for (let j = 0; j < profile.length; j++) {
      const [h, r, tint, k, curl] = profile[j];
      for (const [x, z] of corners) {
        const hip = Math.abs(x * z);
        this.vertex(p, .26 + r * x, h + curl * hip, r * z, tint, k * (1 + hip * curl));
      }
      if (j) this.join(this.count - 16, 8, true);
    }
    const top = this.count - 8;
    for (const i of [0, 2]) this.triangle(top, top + i + 4, top + i + 2);
  }

  *wall(rail: RailCurve, proxy: boolean, exposure: string | undefined, approach = false) {
    const { points, stations, at, length, span, bays } = rail;
    const bytes = exposure ? atob(exposure) : "";
    const last = bytes.length / 3 - 1;
    const sample = (d: number, lane: number) => {
      if (!bytes) return 255;
      const t = d / length * last;
      const j = Math.min(Math.floor(t), last - 1);
      const a = bytes.charCodeAt(3 * j + lane), b = bytes.charCodeAt(3 * (j + 1) + lane);
      const w = t - j;
      const sky = Math.round((a >> 5) * (1 - w) + (b >> 5) * w);
      const amber = Math.round((a >> 2 & 7) * (1 - w) + (b >> 2 & 7) * w);
      return 32 * sky + 4 * amber + Math.round((a & 3) * (1 - w) + (b & 3) * w);
    };
    const close = this.detailed;
    const sections = proxy ? [this.farFaces ? exposed : distant]
      : close ? [dressed] : approach ? [cheek] : [coping, ledge];
    for (const profile of sections) {
      for (let i = 0; i < points.length; i++) {
        if (i && i % 12 === 0) yield;
        const from = stations[i - 1] ?? 0;
        const cuts = close ? Math.max(1, Math.ceil((stations[i] - from) / 1.74)) : 1;
        for (let j = 1; j <= cuts; j++) {
          const d = from + (stations[i] - from) * j / cuts;
          const p = j === cuts ? points[i] : at(d);
          const top = sample(d, 0), out = sample(d, 1), inside = sample(d, 2);
          const wear = Math.sin(p.x * 4.7 + p.z * 2.1);
          const tinting = close ? 1 + .041 * wear : .87 + .092 * wear;
          const sun = .73 + .51 * Math.max(0, -.94 * p.nx + .31 * p.nz);
          const bay = (d - .12) / span;
          for (const [u, h, tint, gain] of profile) {
            const inner = u < 0 && h > -1.6;
            const key = h >= -.15 ? top : inner ? inside : out;
            const polish = h > -.16 ? .013 * wear : 0;
            const brightness = close ? 1 : sun * (.77 + .11 * (key & 3) / 3 + .12 * (key >> 2 & 7) / 7);
            this.vertex(p, u, h + polish, 0, tint, gain * tinting * brightness,
              d, h, bay, inner ? RAIL.inner : RAIL.outer, key);
          }
          if (i) this.join(this.count - profile.length * 2, profile.length, false);
        }
      }
    }
    if (proxy) return;
    // End posts flank the rest openings. Leave them proud of a handrail,
    // with a short finial where the stone turns back towards a pavilion.
    for (let i = 0; i <= bays; i++) {
      if (i % 6 === 0) yield;
      const d = .12 + span * i;
      const lit = !approach && i % 4 === 2 && i < bays && points.length > 2;
      this.post(at(d), lit, i === 0 || i === bays, sample(d, 0));
    }
  }

  /** From the suspension bridge the Library crossing subtends four pixels
   * per metre while its area streams. Keep the taper, three lifts under
   * each span, and the little lamps against the hillside in this same draw. */
  *farPiers(id: string, section: Section, walls: RailCurve[]) {
    const seats = braces(id);
    if (!seats) return;
    const post = this.column.bind(this);
    for (const [i,data] of section.piers.entries()) {
      yield;
      const first = this.count;
      distantBearing(this,post,id,section.rev,i,railPoint(data),data,this.farFaces,seats[i]);
      if (this.farFaces) for (let v=first;v<this.count;v++) if (!this.farFaces[v]) this.farFaces[v] = 1;
    }
    if (id !== "library") return;
    for (const wall of walls) {
      yield;
      for (let i = 0; i <= wall.bays; i++) {
        const p = wall.at(.12+wall.span*i);
        const lit = wall.points.length > 2 && i%4 === 2 && i < wall.bays;
        this.column(p,.26,lit ? [
          [-.28,.36,.21,granite,.65], [.67,.28,.23,bronze,.71],
          [.77,.215,.215,lamp,.88], [1.16,.22,.22,lamp,.83],
          [1.27,.417,.417,jade,.86], [1.56,.078,.078,jade,.74],
        ] : [[-1.99,.37,.24,granite,.47],[.47,.33,.23,limestone,.77]]);
      }
    }
  }

  /** Keep the ground-level balustrade, banners and lanterns in their original positions. */
  *approach(lighting: FlightBook, exposure: string, aprons: string) {
    let strip = 0;
    const carve = this.detailed ? entranceCarvings() : null;
    for (const side of [-1, 1]) {
      yield* this.wall(railCurve(entranceWall(side), true), false, lighting.walls.at(side < 0 ? -2 : -1), true);
    }
    for (let i = 0; i < 12; i++) {
      yield;
      this.medallion(i, carve);
      strip = this.risers(i, this.detailed, exposure, aprons, strip);
    }
  }

  /** Each 180 mm riser turns over a worn lip into a 220 mm tread. On High
   * and Balanced, store the stone number and signed distance from this lip
   * for the joint and the wear that wraps from its face onto the tread. */
  risers(flight: number, detailed: boolean, exposure: string, aprons: string, strip: number) {
    const p = { x: 0, y: 40 - 4.32 * flight, z: 46 + 7.48 * flight, nx: 1, nz: 0 };
    const cuts = detailed ? [-1, -0.87, -0.45, 0, 0.45, 0.87, 1] : [-1, 1];
    this.kind = RAIL.approach;
    let row = flight * 24 * 2 * cuts.length;
    for (let i = 0; i < 24; i++) {
      const h = -0.18 * i, z = (i + 1) * 0.22;
      for (const sign of [-1, 1]) {
        const phase = i * 37.651 + flight * 27.23 + sign * 2.1;
        const repair = (flight === 0 && i === 7 && sign > 0) || (flight === 2 && i === 13 && sign < 0);
        const light = repair ? 1.05 : 0.93 + 0.075 * Math.sin(phase);
        for (const t of cuts) {
          this.light = detailed ? exposure.charCodeAt(row++) : 255;
          const path = t + 0.068 * Math.sin(phase * 0.51);
          const wear = repair ? 0 : 0.86 * Math.exp(-2.5 * path * path) + 0.081 * Math.cos(phase + t * 7);
          const x = 4.45 * sign + 2.05 * t;
          const face = repair ? limestone : marble;
          const k = light * (1 - 0.24 * Math.pow(t, 4));
          const lip = 0.049 - 0.024 * wear;
          if (detailed) {
            const stone = 24 * flight + i;
            const knock = repair ? 0 : Math.max(.0, Math.sin(phase * 5.44 + t * 7.44) - .83);
            const depth = .009 + .015 * wear + .074 * knock;
            this.vertex(p, x, h - .178, z + .021, limestone, k * .6, x, stone, .178);
            this.vertex(p, x, h - depth, z + lip - .033 * knock, face, k, x, stone, depth);
            this.vertex(p, x, h + .017 - .006 * wear, z - .006, face, k * 1.08, x, stone, -.006);
            this.vertex(p, x, h + .016, z - .22, face, k * .86, x, stone, -.22);
          } else {
            this.vertex(p, x, h - .178, z + .021, limestone, k * .47);
            this.vertex(p, x, h - .068, z + .025, face, k * .86);
            this.vertex(p, x, h - .009 - .015 * wear, z + lip, face, k * (1.02 + .15 * wear));
          }
          if (t !== -1) {
            const size = detailed ? 4 : 3;
            this.join(this.count - 2 * size, size, false);
          }
        }
      }
    }
    // The walkable landings alternate with broad, steeply inclined aprons
    // either side of the rails. Keep the foot platform and lamp seats intact.
    this.light = 255;
    if (!detailed) this.kind = RAIL.trim;
    for (const { x, h, z, joint, side, first, course } of stairAprons(flight)) {
      if (!detailed && !side) break;
      const cuts = side ? APRON_CUTS : LANDING_CUTS;
      const k = (joint ? .62 : 1) * (.96 + .06 * Math.cos(flight + course * 4.1 + side));
      for (const u of cuts) {
        const edge = side && Math.abs(u) > 1;
        const value = !side ? .98 : (u < 0 ? (edge ? .85 : .93) : (edge ? .7 : .83));
        this.vertex(p, x + u, h, z, edge ? granite : marble, value * k,
          x + u, -flight - (side ? 20 : 1), side ? z : z - 5.28, this.kind,
          detailed ? aprons.charCodeAt(strip++) : 255);
      }
      if (!first) this.join(this.count - 2 * cuts.length, cuts.length, false);
    }
    this.kind = RAIL.trim;
    return strip;
  }

  /** The carved yubu slab in the middle of each flight. Parameters in metres on its sloping
   * surface. The highest part of the original low-relief panel rises 18 cm above the nosing. */
  medallion(flight: number, carve: ReturnType<typeof entranceCarvings> | null) {
    const center = { x: 0, y: 40 - 4.32 * flight - 2.07, z: 48.75 + 7.48 * flight, nx: 1, nz: 0 };
    const len = Math.hypot(0.22, 0.18);
    const cut = (u: number, v: number, h: number, tint: Tint, k: number) => {
      this.vertex(center, u, h - v * 0.18 / len, v * 0.22 / len, tint, k);
    };
    // Bevel the long field into the slab. The scalloped corners run back into a plain
    // shadow line under the gilding. Do not extend a single flat plane across the landing.
    const border: [number, number, Tint, number][] = [
      [0, -0.04, recess, 0.3],
      [0.10, 0.26, limestone, 0.91],
      [0.22, 0.32, limestone, 0.96],
      [0.28, 0.315, bronze, 1.2],
      [0.34, 0.23, granite, 0.65],
      [0.44, 0.21, limestone, 0.73],
    ];
    for (const [inset, h, tint, k] of border) {
      const x = 2.09 - inset, z = 3.27 - inset;
      const start = this.count;
      for (const [u, v] of [[-x + 0.31, -z], [x - 0.31, -z], [x, -z + 0.31], [x, z - 0.31],
        [x - 0.31, z], [-x + 0.31, z], [-x, z - 0.31], [-x, -z + 0.31]]) {
        cut(u, v, h, tint, k * (1 - 0.13 * u));
      }
      if (inset) this.join(start - 8, 8, true);
    }
    if (carve) {
      carve(this, center, flight);
      return;
    }
    // Low keeps its faceted clouds and turned disk without another scan.
    const end = this.count;
    cut(0, 0, 0.21, limestone, 0.63 + 0.08 * Math.cos(flight * 1.7));
    for (let i = 0; i < 8; i++) this.triangle(end - 8 + i, end, end - 8 + ((i + 1) % 8));

    // Paired ruyi clouds enclosing the boss. The curve changes hand at
    // each landing. Widths taper to a cut tip and broaden into the curl.
    const turn = flight % 2 ? -1 : 1;
    const cloud = [
      [-1.54, 1.81, 0.022], [-1.33, 2.07, 0.101], [-1.06, 2.18, 0.144],
      [-0.84, 2.12, 0.163], [-0.71, 1.86, 0.147], [-0.51, 1.65, 0.136],
      [-0.21, 1.57, 0.173], [0.12, 1.71, 0.16], [0.28, 1.98, 0.138],
      [0.17, 2.19, 0.111], [-0.07, 2.17, 0.091], [-0.164, 1.99, 0.025],
    ];
    for (const sign of [-1, 1]) {
      const height = 0.96 + 0.04 * Math.sin(0.83 * flight + sign);
      const paths = [cloud, [[-0.69, 2.39, 0.021], [-0.42, 2.55, 0.103], [-0.11, 2.61, 0.124],
        [0.29, 2.49, 0.154], [0.51, 2.24, 0.146], [0.69, 1.87, 0.165], [0.94, 1.67, 0.134],
        [1.23, 1.68, 0.131], [1.41, 1.93, 0.116], [1.31, 2.24, 0.105], [1.07, 2.27, 0.074],
        [0.97, 2.06, 0.022]]];
      for (const curve of paths) for (let j = 0; j < curve.length; j++) {
        const [x, v, width] = curve[j];
        const a = curve[Math.max(j - 1, 0)], b = curve[Math.min(j + 1, curve.length - 1)];
        const dx = turn * (b[0] - a[0]), dz = b[1] - a[1];
        const scale = width / Math.hypot(dx, dz);
        const start = this.count;
        for (const edge of [-1, 0, 1]) {
          const u = sign * (turn * x + edge * dz * scale);
          cut(u, sign * (height * v - edge * dx * scale), edge ? 0.204 : 0.228 + width * 0.74,
            edge ? granite : marble, (edge ? 0.62 : 1.13) - 0.12 * u);
        }
        if (j) this.join(start - 3, 3, false);
      }
    }
    // Pointed lotus petals and a turned, gilded solar disk. A different
    // number of lobes and amount of surviving leaf on successive stones.
    const n = 16;
    const sun = flight % 3 === 0;
    const relief: [number, number, Tint, number, number][] = [
      [1.32, 0.202, granite, 0.56, 0],
      [1.23, 0.314, sun ? bronze : limestone, 1.1, 0],
      [1.10, 0.267, granite, 0.67, 0],
      [1.02, 0.351, sun ? gilt : marble, 0.99, sun ? 0.31 : 0.19],
      [0.78, 0.41, sun ? bronze : limestone, 0.98, 0.26],
      [0.48, 0.31, granite, 0.65, 0.064],
      [0.391, 0.394, bronze, 1.15, 0],
    ];
    for (const [radius, h, tint, k, cutback] of relief) {
      const start = this.count;
      for (let j = 0; j < n; j++) {
        const a = Math.PI * 2 * j / n + flight * 0.37, u = Math.cos(a);
        const groove = cutback * (j % 2);
        const r = radius - groove;
        cut(r * u, r * Math.sin(a), h - groove * 0.25, tint, k * (0.95 - 0.34 * u - groove * 1.36));
      }
      if (radius < 1.32) this.join(start - n, n, true);
    }
    const hub = this.count;
    cut(0, 0, 0.49, sun ? gilt : limestone, 1.23);
    for (let i = 0; i < n; i++) this.triangle(hub - n + i, hub, hub - n + ((i + 1) % n));
  }

  pier(data: number[]) {
    const p = railPoint(data);
    const [, , , , width, depth, footWidth, height] = data;
    // The two collars follow the changing section of each battered pier.
    for (const drop of [0.62, 3.6]) {
      if (drop * 100 >= height) continue;
      const taper = (footWidth / width - 1) * drop * 100 / height;
      const x = width * (1 + taper) / 200, z = depth * (1 + taper) / 200;
      this.column(p, 0, [
        [-drop - 0.52, x - 0.12, z - 0.12, recess, 0.52],
        [-drop - 0.29, x + 0.23, z + 0.23, jade, 0.61],
        [-drop - 0.22, x + 0.23, z + 0.23, gilt, 0.76],
        [-drop - 0.18, x + 0.20, z + 0.20, recess, 0.48],
        [-drop + 0.17, x + 0.20, z + 0.20, granite, 0.83],
        [-drop + 0.28, x + 0.34, z + 0.34, granite, 0.96],
        [-drop + 0.42, x + 0.34, z + 0.34, limestone, 0.88],
      ]);
    }
  }
}

/** The same stone scan the cliffs use. Derive the flat faces here instead of shipping normals,
 * with all derivative reads outside the distance fade. Paper lights keep their own colour. */
export function weatherStone(material: MeshBasicMaterial, detail: DetailUniforms) {
  const base = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer);
    const { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun } = detail;
    Object.assign(shader.uniforms, { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D tSectGroundNoise;
        uniform sampler2D tSectDetail;
        uniform float uSectDetailOn;
        uniform vec3 uSectSun;
      `)
      .replace("#include <opaque_fragment>", `
        {
          vec3 n = cross( dFdx( vSectWorld ), dFdy( vSectWorld ) );
          n *= inversesqrt( max( dot( n, n ), 1e-30 ) );
          vec2 p = vSectWorld.xz + vSectWorld.y * vec2( 0.49, -0.82 );
          float grain = texture2D( tSectDetail, p * 0.22 ).r - 0.5;
          float stain = texture2D( tSectGroundNoise, p * 0.19 ).b - 0.5;
          float nearWeight = 1.0 - smoothstep( 100.0, 260.0, length( cameraPosition - vSectWorld ) );
          float light = 0.74 + 0.24 * n.y + 0.42 * max( 0.0, dot( n, uSectSun ) );
          float surface = light * ( 1.0 + 0.30 * stain + uSectDetailOn * 1.08 * grain );
          outgoingLight *= mix( 1.0, surface, nearWeight * ( 1.0 - smoothstep( 0.95, 1.7, outgoingLight.r ) ) );
        }
        #include <opaque_fragment>
      `);
  };
  material.customProgramCacheKey = () => key + "|bridge";
}

/** If another scene pack is active the extracted curves cannot be trusted. Keep its own stonework. */
function* cutBridge(
  id: string, revision?: string, proxy = false, detail?: DetailUniforms | null,
): Generator<void, Mesh<BufferGeometry, MeshBasicMaterial> | null> {
  const section = (paths as Record<string, Section>)[id];
  if (!section || !revision || revision !== section.rev) return null;
  const close = !!detail && !proxy;
  const lighting = exposure.sections[id];
  if (!lighting || lighting.revision !== revision) return null;
  const walls = section.paths.map(path => railCurve(path));
  const across = proxy && braces(id);
  // Reserve once for the largest possible set of posts and additional
  // sampled stations. The live mesh receives only the used part of each array.
  let capacity = section.piers.length * (across ? 240 : 56);
  for (const wall of walls) {
    const pavilion = (id === "mirror" || id === "forge") && wall.points.length === 2;
    if (proxy && !pavilion) {
      capacity += wall.points.length * (across && detail ? exposed.length : distant.length);
      if (id === "library") capacity += 8 * (wall.bays + 1) + Math.ceil(wall.bays/4) * 16;
      continue;
    }
    capacity += close
      ? Math.ceil(wall.points.length + wall.length / 1.74) * dressed.length + (wall.bays + 1) * 98
      : wall.points.length * (coping.length + ledge.length) + (wall.bays + 1) * 48;
  }
  if (!proxy && id === "gate") capacity += close ? 46_000 : 18_000;
  if (close) for (const flight of lighting.stairs) capacity += Math.ceil(flight.rows.length / 4 * 3 / 16) * 35;
  const stone = new Stonework(capacity, close);
  if (across && detail) stone.farFaces = new Uint8Array(capacity);
  yield;
  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    // Keep the short returns that enclose the pavilions visible through the gate.
    const pavilion = (id === "mirror" || id === "forge") && wall.points.length === 2;
    if (pavilion || !proxy || wall.points.length > 2 || id === "library") {
      yield* stone.wall(wall, proxy && !pavilion, proxy ? undefined : lighting.walls[i]);
    }
  }
  if (!proxy) for (const pier of section.piers) stone.pier(pier);
  if (proxy) yield* stone.farPiers(id,section,walls);
  if (id === "gate" && !proxy) {
    yield* stone.approach(lighting, close ? atob(exposure.entrance) : "", close ? atob(exposure.aprons) : "");
  }
  if (close) for (const flight of lighting.stairs) yield* stone.flight(flight);
  yield;
  const data = stone.finish();
  if (!data) return null;
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(data.index, 1));
  geometry.setAttribute("position", new BufferAttribute(data.position, 3));
  geometry.setAttribute("color", new BufferAttribute(data.color, 3, true));
  if (data.metric) geometry.setAttribute("railMetric", new BufferAttribute(data.metric, 4));
  // One pass over positions. Keep the box for the live shadow pass as well.
  geometry.computeBoundingBox();
  geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new Sphere());
  yield;
  const material = new MeshBasicMaterial({ name: "sect.bridge", vertexColors: true });
  material.color.setScalar(GAIN);
  prepareBakedMaterial(material);
  if (detail && stone.farFaces) {
    geometry.setAttribute("bridgeFace",new BufferAttribute(stone.farFaces.slice(0,stone.count),1));
    shadeStandIn(material,detail);
  }
  if (close) finishRail(material, detail, id);
  const mesh = new Mesh(geometry, material);
  mesh.name = `sect.bridge.${id}`;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export function bridgeTrim(id: string, revision?: string, proxy = false, detail?: DetailUniforms | null) {
  const steps = cutBridge(id, revision, proxy, detail);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Let streaming and the mirror's reflection swap a bridge and its stand-in with their own area. */
function* registerBridges(root: Object3D, id: string, rev: Record<string, string>, proxies: Map<string, Mesh[]>, detail?: DetailUniforms | null) {
  if (id === "global") {
    for (const [area, meshes] of proxies) {
      const mesh = yield* cutBridge(area, rev[area + ".glb.gz"], true, detail);
      if (mesh) {
        mesh.userData.proxyOf = area;
        meshes.push(mesh);
        root.add(mesh);
      }
    }
  } else {
    const mesh = yield* cutBridge(id, rev[id + ".glb.gz"], false, detail);
    if (mesh) root.add(mesh);
  }
}

export function addBridgeTrim(...args: Parameters<typeof registerBridges>) {
  const steps = registerBridges(...args);
  while (!steps.next().done) { /* synchronous tools */ }
}

export async function addBridgeTrimSliced(
  root: Object3D, id: string, rev: Record<string, string>, proxies: Map<string, Mesh[]>,
  detail?: DetailUniforms | null, slice: SliceOptions = {},
) {
  if (slice.signal?.aborted) return;
  const now = slice.now ?? (() => performance.now());
  const budget = sliceBudget(slice.budgetMs);
  const pause = slice.pause ?? yieldToBrowser;
  const steps = registerBridges(root, id, rev, proxies, detail);
  for (;;) {
    const deadline = now() + budget();
    do {
      if (steps.next().done) return;
    } while (now() < deadline);
    await pause();
    if (slice.signal?.aborted) return;
  }
}
