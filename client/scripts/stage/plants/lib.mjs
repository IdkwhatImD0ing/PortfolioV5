// Small tools the plant builders share: repeatable chance, vectors, and a mesh that collects tubes and sprays
// for several levels of detail into one vertex list.
import fs from "node:fs";
import path from "node:path";
import { MeshoptSimplifier } from "meshoptimizer";
import { pathToFileURL } from "node:url";
import { buildMesh } from "../pack-lib.mjs";

const { materialId } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
export { materialId };

/** A repeatable stream of chance from a whole number. */
export function chance(seed) {
  let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  /** Bell-shaped, spread s. */
  next.bell = (s = 1) => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) * s;
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.sign = () => (next() < 0.5 ? -1 : 1);
  return next;
}

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => mul(a, 1 / (len(a) || 1));
export const mix = (a, b, t) => (typeof a === "number" ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t));
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Turns v about the unit axis k. */
export const spin = (v, k, a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c));
};
/** Two directions square to d; the second leans towards `up`. */
export const square = (d, up = [0, 1, 0]) => {
  let s = cross(d, up);
  if (len(s) < 1e-4) s = cross(d, [1, 0, 0]);
  s = unit(s);
  return [s, cross(s, d)];
};
/** Three rows of 3x4 from where x, y and z go, a size and a place. */
export const matrix = (x, y, z, s, p) => [x[0] * s, y[0] * s, z[0] * s, p[0], x[1] * s, y[1] * s, z[1] * s, p[1], x[2] * s, y[2] * s, z[2] * s, p[2]];
export const chain = (a, b) => {
  const out = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0));
  return out;
};
export const apply = (m, p) => [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]);
export const turnBy = (m, p) => [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2]);

// Smooth noise from whole-number hashes, so it is the same everywhere.
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y, z) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
  const at = (a, b, c) => hash(i + a, j + b, k + c);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(at(0, 0, 0), at(1, 0, 0), f[0]), l(at(0, 1, 0), at(1, 1, 0), f[0]), f[1]), l(l(at(0, 0, 1), at(1, 0, 1), f[0]), l(at(0, 1, 1), at(1, 1, 1), f[0]), f[1]), f[2]) * 2 - 1;
}

const SPRAYS = JSON.parse(fs.readFileSync("out/plants/sprays.json", "utf8"));
const SHEET = 2048;
/** All sprays of a layer whose kind is one of `kinds`. */
export const sprays = (layer, ...kinds) =>
  Object.entries(SPRAYS[layer])
    .filter(([, s]) => kinds.includes(s.kind))
    .map(([name, s]) => ({ name, layer, ...s }));

/** Leaves of the later stops say so in the fourth byte of their tint, so that the shader can leave the approved first stretch as it is. */
const LEAFY = new Set(["needles", "leaves", "blossom", "fern", "shrub", "grass", "ivy"].map(materialId));
let later = 128;
export const markLater = () => (later = 240);

/** Collects geometry for several levels of detail and hands it to the packer. */
export class Mesh {
  constructor(name) {
    this.name = name;
    this.p = [];
    this.n = [];
    this.uv = [];
    this.m = [];
    this.k = [];
    this.t = [];
    this.levels = [];
    this.error = [];
  }
  /** Everything added from here on belongs to this level. */
  level(i, error = 0) {
    this.at = this.levels[i] ??= [];
    this.error[i] = error;
    return this;
  }
  vertex(p, n, uv, material, masks, tint = [1, 1, 1]) {
    this.p.push(...p);
    this.n.push(...n);
    this.uv.push(...uv);
    this.m.push(material);
    for (const v of masks) this.k.push(Math.round(clamp(v) * 255));
    for (const v of tint) this.t.push(Math.round(clamp(v * 128, 0, 255)));
    this.t.push(LEAFY.has(material) ? (this.mark ?? later) : 128);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) {
    this.at.push(a, b, c);
  }

  /**
   * A branch: rings of `sides` round the points. radius and masks may depend on the place along it (0 to 1).
   * bark: { material, repeat (metres per picture), rough (how gnarled), tint, masks(t, point, normal) }
   */
  tube(points, radius, sides, bark) {
    const n = points.length;
    // How far out the skin lies round the stem, for wood that is fluted: 1 is the plain round.
    const flute = bark.flute ?? (() => 1);
    let v = 0;
    let first = 0;
    let side = null;
    const around = Math.max(1, Math.round((2 * Math.PI * radius(0.3)) / bark.repeat));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const d = unit(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]));
      // Carry the last ring's frame along, so the tube does not twist.
      side = side ? unit(sub(side, mul(d, dot(side, d)))) : square(d)[0];
      const up = cross(side, d);
      if (i) v += len(sub(points[i], points[i - 1])) / bark.repeat;
      const r0 = radius(t);
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * 2 * Math.PI;
        const o = add(mul(side, Math.cos(a)), up, Math.sin(a));
        let r = r0;
        if (bark.rough) {
          const q = add(points[i], o, r0);
          r *= 1 + bark.rough * (noise(q[0] * 3.1 + 9, q[1] * 1.9, q[2] * 3.1) * 0.7 + noise(q[0] * 9 + 3, q[1] * 5, q[2] * 9) * 0.35);
        }
        let out = o;
        if (bark.flute) {
          const k = flute(t, a);
          r *= k;
          out = unit(add(o, add(mul(side, -Math.sin(a)), up, Math.cos(a)), -(flute(t, a + 0.06) - flute(t, a - 0.06)) / 0.12 / k));
        }
        const p = add(points[i], o, r);
        const id = this.vertex(p, out, [(j / sides) * around, v], bark.material, bark.masks ? bark.masks(t, p, o, a) : [1, 0, 0, 0], bark.tint ? bark.tint(t, p, a) : undefined);
        if (!i && !j) first = id;
      }
    }
    const w = sides + 1;
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < sides; j++) {
        const a = first + i * w + j;
        this.tri(a, a + w, a + 1);
        this.tri(a + 1, a + w, a + w + 1);
      }
    if (bark.cap) {
      const e = this.vertex(points[n - 1], unit(sub(points[n - 1], points[n - 2])), [0.5, v], bark.material, bark.masks ? bark.masks(1, points[n - 1], [0, 1, 0]) : [1, 0, 0, 0]);
      for (let j = 0; j < sides; j++) this.tri(first + (n - 1) * w + j, e, first + (n - 1) * w + j + 1);
    }
  }

  /**
   * One spray: a band cut close round its picture. x runs along the spray, y is up in the picture.
   * o: { cuts (2 to 4), size, curl (bends it out of its plane), normal(point, x, y, face), masks(point, along, across), tint, material }
   */
  spray(s, at, x, y, o) {
    const face = cross(x, y);
    const cuts = s.cuts[o.cuts ?? 4];
    const upright = s.axis === "y";
    const [a0, a1] = [cuts[0][0], cuts[cuts.length - 1][0]];
    const put = (along, across, t, h) => {
      const [px, py] = upright ? [across, along] : [along, across];
      const bend = (o.curl ?? 0) * t * t * (a1 - a0);
      const p = add(add(add(at, x, px * o.size), y, py * o.size), face, bend * o.size);
      const m = s.matrix;
      const u = (m[0][0] * px + m[0][1] * py + m[0][2]) / SHEET;
      const v = 1 - (m[1][0] * px + m[1][1] * py + m[1][2]) / SHEET;
      return this.vertex(p, o.normal(p, face), [u, v], o.material, o.masks(p, t, h), typeof o.tint === "function" ? o.tint(p, t, h) : o.tint);
    };
    let last = null;
    for (const [along, lo, hi] of cuts) {
      const t = (along - a0) / (a1 - a0);
      const row = [put(along, lo, t, 0), put(along, hi, t, 1)];
      if (last) {
        this.tri(last[0], row[0], row[1]);
        this.tri(last[0], row[1], last[1]);
      }
      last = row;
    }
  }

  /** A far picture (far.mjs) standing where the thing itself was: x and y are the directions it was looked at along. */
  board(pic, o, x, y, material, normal, masks, size = 1, tint) {
    const ids = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => {
      const p = add(add(o, x, (pic.box[0] + a * (pic.box[2] - pic.box[0])) * size), y, (pic.box[1] + b * (pic.box[3] - pic.box[1])) * size);
      return this.vertex(p, normal(p), [(pic.at[0] + a * pic.size[0]) / SHEET, (pic.at[1] + (1 - b) * pic.size[1]) / SHEET], material, masks(p, b), tint);
    });
    this.tri(ids[0], ids[1], ids[2]);
    this.tri(ids[0], ids[2], ids[3]);
  }
  /** Copies one level of another mesh in, placed by a matrix. */
  copy(from, level, m, o = {}) {
    const map = new Map();
    const keep = this.mark;
    for (const i of from.levels[level]) {
      let j = map.get(i);
      if (j === undefined) {
        const [p, n, k, t] = [from.p, from.n, from.k, from.t].map((a, w) => a.slice(i * (w > 1 ? 4 : 3), i * (w > 1 ? 4 : 3) + 3));
        const q = apply(m, p);
        if (from.t[i * 4 + 3] !== 128) this.mark = from.t[i * 4 + 3];
        j = this.vertex(q, o.normal ? o.normal(q, unit(turnBy(m, n))) : unit(turnBy(m, n)), [from.uv[i * 2], from.uv[i * 2 + 1]], from.m[i], [(k[0] / 255) * (o.shade ?? 1), 0, 0, o.bend ? o.bend(q) : 0], t.map((v, c) => (v / 128) * (o.tint?.[c] ?? 1)));
        map.set(i, j);
        this.mark = keep;
      }
      this.at.push(j);
    }
  }

  get tris() {
    return this.levels.map((l) => l.length / 3);
  }
  data() {
    return {
      name: this.name,
      positions: Float32Array.from(this.p),
      normals: Float32Array.from(this.n),
      uvs: Float32Array.from(this.uv),
      materials: Uint8Array.from(this.m),
      masks: Uint8Array.from(this.k),
      tint: Uint8Array.from(this.t),
      indices: Uint32Array.from(this.levels[0]),
    };
  }
  /** Leaves: the levels are ours. */
  leaves(opts = {}) {
    return buildMesh(this.data(), { leaf: true, step: Math.max(0.0004, this.#size() / 65000), wind: true, lods: this.levels.slice(1).map((l, i) => ({ indices: Uint32Array.from(l), error: this.error[i + 1] })), ...opts });
  }
  /** Wood: our levels if there are several, else the packer thins it. */
  wood({ slack = 0.004, ...opts } = {}) {
    const lods = this.levels.slice(1).map((l, i) => ({ indices: Uint32Array.from(l), error: this.error[i + 1] }));
    const data = this.data();
    if (!lods.length) {
      // Straight stretches of a branch do not need all their rings: drop what changes the shape by less than `slack` metres.
      const flat = new Float32Array((data.positions.length / 3) * 4);
      for (let i = 0; i < flat.length / 4; i++) {
        flat.set(data.normals.subarray(i * 3, i * 3 + 3), i * 4);
        flat[i * 4 + 3] = data.masks[i * 4] / 255;
      }
      data.indices = MeshoptSimplifier.simplifyWithAttributes(data.indices, data.positions, 3, flat, 4, [0.02, 0.02, 0.02, 0.02], null, 0, slack, ["ErrorAbsolute"])[0];
    }
    return buildMesh(data, { step: Math.max(0.0005, this.#size() / 65000), ...(lods.length ? { lods } : { levels: 5, ratio: 0.36, weightUv: 0.05, weightNormal: 0.2 }), ...opts });
  }
  /** The longest side of the box round it. */
  #size() {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    this.p.forEach((v, i) => {
      lo[i % 3] = Math.min(lo[i % 3], v);
      hi[i % 3] = Math.max(hi[i % 3], v);
    });
    return Math.max(...hi.map((v, k) => v - lo[k])) + 0.01;
  }
}
