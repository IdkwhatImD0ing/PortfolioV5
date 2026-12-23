import type { Vec3 } from "../../gpu/math";
import type { Shape } from "./tables";

/**
 * The small meshes of the living things, worked out here so nothing has to be downloaded. Flying things look along -z,
 * y is up, and half their wing span is 1. A petal lies in the xy plane, one long, with its foot at -y; the shader
 * cups it. The ribbon and the quad are only counted out here.
 */
/** Point in wgsl/life.ts: position, tone, normal, limb. */
export const POINT_BYTES = 32;

/** Colours by number, as in TONES of wgsl/life.ts. */
export const TONE = { main: 0, dark: 1, crown: 2, bill: 3, edge: 4, tip: 5 } as const;

export interface Mesh {
  points: number[];
  index: number[];
}

/** Collects triangles; normals come from the faces around each point. */
class Maker {
  readonly at: Vec3[] = [];
  readonly tone: number[] = [];
  readonly limb: number[] = [];
  readonly index: number[] = [];
  point(p: Vec3, tone: number, limb = 0): number {
    this.tone.push(tone);
    this.limb.push(limb);
    return this.at.push(p) - 1;
  }
  tri(a: number, b: number, c: number) {
    this.index.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  /** Rows of points joined to a skin. `closed`: each row is a ring. */
  skin(rows: number[][], closed = false) {
    for (let j = 1; j < rows.length; j++) {
      const n = rows[j].length;
      for (let i = 0; i < n - (closed ? 0 : 1); i++) {
        const k = (i + 1) % n;
        this.quad(rows[j - 1][i], rows[j - 1][k], rows[j][k], rows[j][i]);
      }
    }
  }
  /** A body from rings of [z, height, half width, half depth, sideways, tone]. */
  body(rings: [z: number, y: number, rx: number, ry: number, x: number, tone: number][], sides: number) {
    this.skin(
      rings.map(([z, y, rx, ry, x, tone]) => Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        return this.point([x + Math.cos(a) * rx, y + Math.sin(a) * ry, z], tone);
      })),
      true,
    );
  }
  done(): Mesh {
    const n = this.at.map((): Vec3 => [0, 0, 0]);
    for (let i = 0; i < this.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => this.at[this.index[i + k]]);
      const u = b.map((v, k) => v - a[k]);
      const v = c.map((w, k) => w - a[k]);
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) n[this.index[i + k]][j] += f[j];
    }
    const points = this.at.flatMap((p, i) => {
      const l = Math.hypot(...n[i]) || 1;
      return [...p, this.tone[i], n[i][0] / l, n[i][1] / l, n[i][2] / l, this.limb[i]];
    });
    return { points, index: this.index };
  }
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Straight lines through [x, value] pairs. */
function along(rows: [number, number][], x: number): number {
  for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) return mix(rows[i - 1][1], rows[i][1], Math.max(0, (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])));
  return rows[rows.length - 1][1];
}

/** A cherry petal: narrow foot, broad round shoulders, a nick in the tip. `steps` along it, `cuts` across. */
function petal(steps: number[], cuts: number[]): Mesh {
  const m = new Maker();
  const wide: [number, number][] = [[0, 0.035], [0.1, 0.085], [0.28, 0.2], [0.48, 0.315], [0.68, 0.365], [0.84, 0.325], [0.95, 0.215], [1, 0.12]];
  const rows = steps.map((v) => {
    const w = along(wide, v);
    return cuts.map((u) => {
      const nick = 0.15 * Math.max(0, 1 - Math.abs(u) * 1.6) * Math.max(0, (v - 0.7) / 0.3) ** 2;
      return m.point([u * w, v - nick - 0.5, 0], v);
    });
  });
  m.skin(rows);
  return m.done();
}

/** A ginkgo leaf: a thin stalk, then a fan with a wavy hem, split in the middle. `cuts` across the fan. */
function ginkgo(rings: number[], cuts: number): Mesh {
  const m = new Maker();
  const stalk = [m.point([-0.012, -0.5, 0], 0), m.point([0.012, -0.5, 0], 0), m.point([0.014, -0.06, 0], 0.2), m.point([-0.014, -0.06, 0], 0.2)];
  m.quad(stalk[0], stalk[1], stalk[2], stalk[3]);
  m.skin(rings.map((k) => Array.from({ length: cuts + 1 }, (_, i) => {
    const u = (i / cuts) * 2 - 1;
    const a = u * 1.12;
    // The hem waves; the split goes a third of the way in.
    const long = 0.56 * (1 - 0.1 * Math.abs(u) + 0.03 * Math.sin(u * 11)) - 0.17 * Math.max(0, 1 - Math.abs(u) * 5);
    const r = 0.02 + k * long;
    return m.point([Math.sin(a) * r * 1.12, -0.07 + Math.cos(a) * r, 0], 0.2 + 0.8 * k);
  })));
  return m.done();
}
/** A long narrow leaf or a torn blade of grass: rows along it, its width by `wide`. */
function blade(wide: [number, number][]): Mesh {
  const m = new Maker();
  m.skin(wide.map(([v, w]) => [-1, 0, 1].map((u) => m.point([u * w, v - 0.5, 0], v))));
  return m.done();
}
/** A strip of old paper, a little longer than wide, one corner torn off. */
function slip(): Mesh {
  const m = new Maker();
  m.skin([0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => [-1, 0, 1].map((u) => m.point([u * 0.23, v - 0.5 + (v === 0 ? 0.07 * (u + 1) : 0), 0], v))));
  return m.done();
}
/** A flake of ash: a crumpled bit with no two sides alike. */
function flake(): Mesh {
  const m = new Maker();
  const mid = m.point([0, 0, 0.12], 0.5);
  const rim = [0.5, 0.34, 0.46, 0.27, 0.42, 0.36].map((r, i) => m.point([Math.cos(i * 1.047) * r, Math.sin(i * 1.047) * r, i % 2 ? -0.08 : 0.06], 1));
  rim.forEach((p, i) => m.tri(mid, p, rim[(i + 1) % 6]));
  return m.done();
}
/** A koi from above: nose at +y, a broad back, two side fins, a forked tail. It lies in the xy plane; the shader bends it. */
function koi(): Mesh {
  const m = new Maker();
  const back: [number, number][] = [[-0.5, 0.115], [-0.4, 0.07], [-0.3, 0.03], [-0.2, 0.045], [-0.05, 0.085], [0.12, 0.112], [0.28, 0.105], [0.4, 0.075], [0.47, 0.04], [0.5, 0.008]];
  m.skin(back.map(([y, w], j) => [-1, 0, 1].map((u) => m.point([u * w, y + (j === 0 && u === 0 ? 0.09 : 0), 0], y + 0.5))));
  for (const s of [-1, 1]) m.tri(m.point([0.1 * s, 0.24, 0], 0.74), m.point([0.21 * s, 0.13, 0], 2), m.point([0.1 * s, 0.14, 0], 0.64));
  return m.done();
}

/** Seen from afar: a spindle, a tail and two bent, pointed wings. */
function bird(): Mesh {
  const m = new Maker();
  m.body([[-0.52, 0.03, 0.004, 0.004, 0, 0], [-0.42, 0.03, 0.05, 0.05, 0, 0], [-0.18, 0.0, 0.085, 0.085, 0, 0], [0.12, 0.0, 0.07, 0.065, 0, 0], [0.4, 0.02, 0.02, 0.015, 0, 0]], 6);
  const t = [m.point([-0.03, 0.02, 0.3], 0), m.point([0.03, 0.02, 0.3], 0), m.point([0.1, 0.02, 0.66], 0), m.point([0, 0.02, 0.6], 0), m.point([-0.1, 0.02, 0.66], 0)];
  m.tri(t[0], t[1], t[3]);
  m.tri(t[1], t[2], t[3]);
  m.tri(t[0], t[3], t[4]);
  for (const s of [-1, 1]) {
    // [out, front, back, height]
    const cuts = [[0.05, -0.2, 0.16, 0.03], [0.25, -0.25, 0.13, 0.05], [0.47, -0.27, 0.1, 0.06], [0.72, -0.16, 0.13, 0.05], [0.9, -0.02, 0.16, 0.04], [1, 0.12, 0.17, 0.03]];
    m.skin(cuts.map(([x, a, b, y]) => [0, 0.4, 1].map((k) => m.point([x * s, y + 0.03 * k * (1 - k) * 4 - 0.02 * k, mix(a, b, k)], 0, 1))));
  }
  return m.done();
}

/**
 * The red-crowned crane: neck held straight out, black throat and nape, black legs trailing past the tail, white wings
 * whose inner feathers are black and whose long outer ones stand apart like fingers and darken at their ends.
 */
function crane(): Mesh {
  const m = new Maker();
  const { main, dark, crown, bill } = TONE;
  m.body([[-0.27, 0.035, 0.012, 0.018, 0, main], [-0.21, 0.014, 0.062, 0.076, 0, main], [-0.1, -0.002, 0.092, 0.112, 0, main], [0.03, 0, 0.1, 0.108, 0, main], [0.17, 0.02, 0.07, 0.07, 0, main], [0.3, 0.035, 0.05, 0.02, 0, main], [0.41, 0.035, 0.06, 0.006, 0, main]], 9);
  // Neck: black below, the head white behind the eye, a red cap, an olive bill.
  m.body([[-0.2, 0.022, 0.056, 0.056, 0, main], [-0.28, 0.028, 0.04, 0.043, 0, dark], [-0.42, 0.052, 0.031, 0.032, 0, dark], [-0.6, 0.082, 0.027, 0.028, 0, dark], [-0.74, 0.1, 0.027, 0.029, 0, dark], [-0.83, 0.111, 0.036, 0.037, 0, main], [-0.9, 0.117, 0.036, 0.034, 0, main], [-0.945, 0.115, 0.016, 0.017, 0, dark]], 7);
  m.body([[-0.95, 0.137, 0.008, 0.006, 0, crown], [-0.91, 0.15, 0.024, 0.01, 0, crown], [-0.86, 0.147, 0.014, 0.006, 0, crown]], 5);
  m.body([[-0.93, 0.115, 0.014, 0.015, 0, bill], [-1.0, 0.118, 0.011, 0.01, 0, bill], [-1.1, 0.126, 0.002, 0.002, 0, bill]], 4);
  for (const s of [-1, 1]) {
    m.body([[0.1, -0.05, 0.03, 0.035, 0.045 * s, main], [0.24, -0.05, 0.016, 0.018, 0.043 * s, dark], [0.5, -0.05, 0.012, 0.012, 0.045 * s, dark], [0.78, -0.056, 0.011, 0.011, 0.05 * s, dark], [0.92, -0.066, 0.016, 0.009, 0.054 * s, dark], [1.02, -0.078, 0.004, 0.003, 0.056 * s, dark]], 4);
    // The arm: white in front, the flight feathers behind it black.
    // [out, front, back, height, hollow]
    const cuts = [[0.05, -0.14, 0.3, 0.02, 0.03], [0.15, -0.115, 0.31, 0.034, 0.034], [0.3, -0.115, 0.285, 0.053, 0.036], [0.45, -0.135, 0.25, 0.066, 0.036], [0.58, -0.17, 0.215, 0.08, 0.032], [0.68, -0.165, 0.18, 0.085, 0.026]];
    const rows = cuts.map(([x, a, b, y, c]) =>
      [0, 0.22, 0.46, 0.5, 0.76, 1].map((k, j) => m.point([x * s, y + c * 4 * k * (1 - k) - 0.03 * k, mix(a, b, k)], j < 3 ? main : dark, 1)),
    );
    m.skin(rows);
    // The hand narrows to its point.
    m.skin([[0.68, -0.165, 0.07], [0.8, -0.12, 0.06], [0.9, -0.075, 0.04]].map(([x, a, b]) => [0, 0.5, 1].map((k) => m.point([x * s, 0.086 + 0.02 * k * (1 - k) * 4 - 0.01 * k, mix(a, b, k)], main, 1))));
    // Nine long feathers, spread.
    for (let j = 0; j < 9; j++) {
      const t = j / 8;
      const from: Vec3 = [mix(0.68, 0.89, t), 0.084, mix(0.03, -0.055, t)];
      const turn = mix(1.3, 0.02, t ** 0.8);
      const long = mix(0.23, 0.29, Math.sin(t * Math.PI * 0.8));
      const way = [Math.cos(turn), Math.sin(turn)];
      const half = mix(0.03, 0.019, t);
      const rim = [0, 0.35, 0.72, 0.93, 1].map((k, i) => {
        const w = half * [0.55, 1, 0.92, 0.6, 0.12][i];
        const tone = i < 2 ? main : i === 2 ? TONE.edge : TONE.tip;
        const q = (o: number): Vec3 => [(from[0] + way[0] * long * k - way[1] * w * o) * s, from[1] - 0.03 * k * k + 0.05 * t * k, from[2] + way[1] * long * k + way[0] * w * o];
        return [m.point(q(-1), tone, 1), m.point(q(1), tone, 1)];
      });
      m.skin(rim);
    }
  }
  return m.done();
}

/** A hawk that soars: broad wings with spread fingers, pale under the arm, a short round tail. */
function hawk(): Mesh {
  const m = new Maker();
  const { main, edge, tip } = TONE;
  m.body([[-0.4, -0.012, 0.012, 0.012, 0, tip], [-0.34, 0.0, 0.05, 0.045, 0, main], [-0.24, 0.0, 0.066, 0.06, 0, main], [-0.05, 0, 0.09, 0.082, 0, main], [0.15, 0.01, 0.062, 0.05, 0, main], [0.32, 0.016, 0.03, 0.02, 0, main]], 7);
  m.skin([[0.2, 0.05], [0.36, 0.12], [0.5, 0.19], [0.535, 0.17]].map(([z, w], j) => [-1, -0.5, 0, 0.5, 1].map((u) => m.point([u * w, 0.012, z - (j > 1 ? 0.05 * u * u : 0)], j === 2 ? edge : main))));
  for (const s of [-1, 1]) {
    // [out, front, back, height]
    const cuts = [[0.05, -0.2, 0.17, 0.02], [0.22, -0.26, 0.2, 0.035], [0.42, -0.29, 0.17, 0.05], [0.6, -0.26, 0.13, 0.05], [0.74, -0.2, 0.08, 0.05]];
    m.skin(cuts.map(([x, a, b, y]) => [0, 0.3, 0.75, 1].map((k, j) => m.point([x * s, y + 0.03 * k * (1 - k) * 4 - 0.02 * k, mix(a, b, k)], j === 3 ? tip : main, 1))));
    for (let j = 0; j < 6; j++) {
      const t = j / 5;
      const turn = mix(0.95, -0.12, t);
      const from: Vec3 = [0.73, 0.048, mix(0.05, -0.18, t)];
      const long = mix(0.17, 0.29, Math.sin(t * 2.4));
      const way = [Math.cos(turn), Math.sin(turn)];
      m.skin([0, 0.5, 0.9, 1].map((k, i) => [-1, 1].map((o) => {
        const w = 0.027 * [1, 0.95, 0.7, 0.2][i];
        return m.point([(from[0] + way[0] * long * k - way[1] * w * o) * s, from[1] + 0.05 * k * k, from[2] + way[1] * long * k + way[0] * w * o], i > 1 ? tip : main, 1);
      })));
    }
  }
  return m.done();
}

/** A dragonfly: a needle of a body and four long clear wings held flat. */
function dragonfly(): Mesh {
  const m = new Maker();
  m.body([[-0.42, 0.02, 0.05, 0.05, 0, TONE.main], [-0.3, 0.02, 0.07, 0.07, 0, TONE.main], [-0.1, 0.01, 0.06, 0.06, 0, TONE.main], [0.05, 0, 0.026, 0.026, 0, TONE.main], [0.85, -0.03, 0.02, 0.02, 0, TONE.main]], 5);
  for (const s of [-1, 1])
    for (const [z, sweep] of [[-0.22, -0.1], [-0.05, 0.14]]) m.skin([[0.05, 0.03], [0.4, 0.06], [0.8, 0.075], [0.97, 0.04]].map(([x, w]) => [-1, 1].map((u) => m.point([x * s, 0.03, z + sweep * x + u * w], TONE.edge, 1))));
  return m.done();
}

/** Two pairs of rounded wings with a dark hem, and a thin body. */
function butterfly(): Mesh {
  const m = new Maker();
  m.body([[-0.3, 0.02, 0.01, 0.01, 0, TONE.dark], [-0.2, 0.01, 0.035, 0.035, 0, TONE.dark], [0.05, 0, 0.03, 0.03, 0, TONE.dark], [0.42, -0.02, 0.008, 0.008, 0, TONE.dark]], 5);
  const fore: [number, number][] = [[0.12, -0.16], [0.5, -0.5], [0.86, -0.66], [1, -0.58], [0.95, -0.34], [0.8, -0.08], [0.45, 0.02]];
  const hind: [number, number][] = [[0.3, -0.04], [0.68, 0.0], [0.78, 0.22], [0.66, 0.46], [0.44, 0.6], [0.4, 0.84], [0.32, 0.56], [0.14, 0.3]];
  for (const s of [-1, 1]) {
    for (const [rim, y] of [[fore, 0.012], [hind, 0]] as const) {
      const root = m.point([0.02 * s, y, rim === fore ? -0.08 : 0.04], TONE.main, 1);
      const inner = rim.map(([x, z]) => m.point([(0.02 + (x - 0.02) * 0.74) * s, y, z * 0.74], TONE.main, 1));
      const seam = rim.map(([x, z]) => m.point([(0.02 + (x - 0.02) * 0.8) * s, y, z * 0.8], TONE.dark, 1));
      const outer = rim.map(([x, z]) => m.point([x * s, y, z], TONE.dark, 1));
      for (let i = 1; i < rim.length; i++) m.tri(root, inner[i - 1], inner[i]);
      m.skin([inner, seam, outer]);
    }
  }
  return m.done();
}

/** Counted out: x across from -1 to 1, y along from 0 to 1. */
function sheet(across: number, rows: number): Mesh {
  const m = new Maker();
  m.skin(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: across + 1 }, (_, i) => m.point([(i / across) * 2 - 1, j / rows, 0], 0))));
  return m.done();
}

const MAKERS: Record<Shape, () => Mesh> = {
  petal: () => petal([0, 0.1, 0.28, 0.48, 0.68, 0.84, 0.95, 1], [-1, -0.5, 0, 0.5, 1]),
  "petal-small": () => petal([0, 0.28, 0.68, 0.95], [-1, 0, 1]),
  ginkgo: () => ginkgo([0, 0.5, 1], 12),
  "ginkgo-small": () => ginkgo([0, 1], 6),
  blade: () => blade([[0, 0.012], [0.12, 0.045], [0.35, 0.062], [0.6, 0.05], [0.85, 0.022], [1, 0.004]]),
  leaf: () => blade([[0, 0.02], [0.14, 0.17], [0.36, 0.29], [0.6, 0.25], [0.84, 0.11], [1, 0.01]]),
  slip,
  flake,
  koi,
  bird,
  crane,
  hawk,
  butterfly,
  dragonfly,
  ribbon: () => sheet(6, 110),
  quad: () => sheet(1, 1),
  // One picture that faces the lens; the shader finds the paper in it.
  lantern: () => sheet(1, 1),
};

export interface Shapes {
  points: Float32Array<ArrayBuffer>;
  index: Uint16Array<ArrayBuffer>;
  at: Record<Shape, { firstIndex: number; indices: number; firstPoint: number }>;
}
/** All shapes in one list of points and one of corners. */
export function buildShapes(): Shapes {
  const points: number[] = [];
  const index: number[] = [];
  const at = {} as Shapes["at"];
  for (const name of Object.keys(MAKERS) as Shape[]) {
    const mesh = MAKERS[name]();
    at[name] = { firstIndex: index.length, indices: mesh.index.length, firstPoint: points.length / 8 };
    points.push(...mesh.points);
    index.push(...mesh.index);
  }
  // A list for the card has to end on a multiple of four bytes.
  if (index.length % 2) index.push(0);
  return { points: new Float32Array(points), index: new Uint16Array(index), at };
}
