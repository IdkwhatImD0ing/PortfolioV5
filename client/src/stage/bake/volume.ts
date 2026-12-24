/**
 * The probe volume: how light from the sky and light the sun bounces around are kept for everything that has
 * no light of its own. The baker writes it, the loading worker unpacks it and the surface shader reads it;
 * all three take the layout from here.
 *
 * A probe keeps two things per colour: `level`, the irradiance averaged over all directions, and `lean`, the
 * mean direction the light comes from (length 0 = from everywhere, 1 = from one point). A surface facing n
 * then receives level * (1 + 2 * dot(lean, n)), which is exact for an open sky.
 *
 * On the card one grid is four slabs stacked along y (level, then lean x, y and z as 0.5 + 0.5 * lean), and
 * the grids stand behind each other along z.
 */
import { rgb9e5 } from "../pack/pack";

export interface ProbeGrid {
  min: [number, number, number];
  size: [number, number, number];
  dim: [number, number, number];
}
/** Finest first; the last one covers everything. */
export const MAX_GRIDS = 16;

export function atlasOf(grids: ProbeGrid[]) {
  const width = Math.max(...grids.map((g) => g.dim[0]));
  const rows = Math.max(...grids.map((g) => g.dim[1]));
  let depth = 0;
  const z = grids.map((g) => {
    const at = depth;
    depth += g.dim[2];
    return at;
  });
  return { width, rows, height: rows * 4, depth, z };
}

/** The numbers the Air uniform needs, four per grid. `here`: the grids whose light has arrived; the others count for nothing. */
export function gridUniforms(grids: ProbeGrid[], here?: ReadonlySet<number>) {
  const min = new Float32Array(MAX_GRIDS * 4);
  const scale = new Float32Array(MAX_GRIDS * 4);
  const dim = new Float32Array(MAX_GRIDS * 4);
  const z = grids.length ? atlasOf(grids).z : [];
  grids.slice(0, MAX_GRIDS).forEach((g, i) => {
    const cell = Math.max(...g.size.map((s, k) => s / g.dim[k]));
    min.set([...g.min, cell * 0.3], i * 4);
    const on = !here || here.has(i) ? 1 : 0;
    scale.set([...g.size.map((s, k) => (on * g.dim[k]) / s), grids.length], i * 4);
    dim.set([...g.dim.map((d) => d * on), z[i]], i * 4);
  });
  return { min, scale, dim };
}

/** Fields of the Air block. */
export const PROBE_FIELDS = {
  /** corner of each grid; w = how far to step off the surface before looking, metres */
  probeMin: `array<vec4f,${MAX_GRIDS}>`,
  /** cells per metre; w = grids in use */
  probeScale: `array<vec4f,${MAX_GRIDS}>`,
  /** cells; w = first layer in the atlas */
  probeDim: `array<vec4f,${MAX_GRIDS}>`,
} as const;

/** Needs `air` with PROBE_FIELDS, volumeSky, volumeSun and smooth3. */
export const PROBE_LOOKUP = /* wgsl */ `
struct Baked { sky: vec3f, sun: vec3f }
fn probeShade(level: vec3f, x: vec3f, y: vec3f, z: vec3f, n: vec3f) -> vec3f {
  let lean = (x * 2.0 - 1.0) * n.x + (y * 2.0 - 1.0) * n.y + (z * 2.0 - 1.0) * n.z;
  return level * max(1.0 + 2.0 * lean, vec3f(0.0));
}
fn probeRead(tex: texture_3d<f32>, at: vec3f, n: vec3f) -> vec3f {
  let slab = vec3f(0.0, 0.25, 0.0);
  return probeShade(textureSampleLevel(tex, smooth3, at, 0.0).rgb, textureSampleLevel(tex, smooth3, at + slab, 0.0).rgb,
    textureSampleLevel(tex, smooth3, at + slab * 2.0, 0.0).rgb, textureSampleLevel(tex, smooth3, at + slab * 3.0, 0.0).rgb, n);
}
/** Light at a point of a surface facing n. A finer grid fades into the next one over its outer two cells. */
fn probe(p: vec3f, n: vec3f) -> Baked {
  let grids = u32(air.probeScale[0].w);
  let atlas = vec3f(textureDimensions(volumeSky));
  var sum = Baked(vec3f(0.0), vec3f(0.0));
  var left = 1.0;
  for (var i = 0u; i < grids; i++) {
    let dim = air.probeDim[i];
    let q = (p + n * air.probeMin[i].w - air.probeMin[i].xyz) * air.probeScale[i].xyz;
    var w = left;
    if (i + 1u < grids) {
      let edge = min(q, dim.xyz - q);
      w *= clamp((min(edge.x, min(edge.y, edge.z)) - 0.5) * 0.5, 0.0, 1.0);
    }
    if (w <= 0.0) { continue; }
    let at = (clamp(q, vec3f(0.5), dim.xyz - 0.5) + vec3f(0.0, 0.0, dim.w)) / atlas;
    sum.sky += w * probeRead(volumeSky, at, n);
    sum.sun += w * probeRead(volumeSun, at, n);
    left -= w;
    if (left < 0.004) { break; }
  }
  return sum;
}
`;

/** The same sum as probeShade, for one colour. */
export const shadeProbe = (level: number, lean: ArrayLike<number>, n: ArrayLike<number>) => level * Math.max(0, 1 + 2 * (lean[0] * n[0] + lean[1] * n[1] + lean[2] * n[2]));

/**
 * One probe on the wire: for the sky and then for the sun, green's level as log2 in 1/32 steps (two bytes),
 * red's and blue's distance from it, green's lean and red's and blue's distance from that. Neighbours are
 * alike, so most of these bytes pack down to nothing. Two spare bytes keep the stride a multiple of four.
 */
export const PROBE_BYTES = 28;
const HALF = 14;
const STEP = 32;
const FLOOR = 2 ** -13;
const LEAN = 96;
const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)));

/** level: rgb per probe, lean: xyz of r, then g, then b per probe. */
export function packProbes(count: number, sky: { level: Float32Array; lean: Float32Array }, sun: { level: Float32Array; lean: Float32Array }): Uint8Array {
  const out = new Uint8Array(count * PROBE_BYTES);
  [sky, sun].forEach((l, half) => {
    for (let i = 0; i < count; i++) {
      const o = i * PROBE_BYTES + half * HALF;
      const [r, g, b] = [0, 1, 2].map((k) => Math.round((Math.log2(Math.max(FLOOR, l.level[i * 3 + k])) + 13) * STEP));
      out[o] = g & 255;
      out[o + 1] = g >> 8;
      out[o + 2] = byte(r - g + 128);
      out[o + 3] = byte(b - g + 128);
      for (let k = 0; k < 3; k++) {
        const q = (c: number) => Math.round(l.lean[i * 9 + c * 3 + k] * LEAN);
        out[o + 4 + k] = byte(q(1) + 128);
        out[o + 7 + k] = byte(q(0) - q(1) + 128);
        out[o + 10 + k] = byte(q(2) - q(1) + 128);
      }
    }
  });
  return out;
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** A number of 0 to 60000 as a half float. */
export function half(x: number): number {
  f32[0] = x;
  const b = u32[0];
  const e = ((b >> 23) & 255) - 112;
  if (e <= 0) return 0;
  return ((e << 10) | ((b >> 13) & 1023)) + ((b >> 12) & 1);
}

/** Two rgba16float atlases (sky, sun) from the packed records, grid after grid, x fastest, then y, then z. `all`: the atlas they are part of, for its width and height. */
/** Half floats of 0 and more, four to a cell (the fourth says nothing), as one word a cell: half the bytes, for cards with little room. */
export function tighten(cells: Uint16Array): Uint32Array<ArrayBuffer> {
  const out = new Uint32Array(cells.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = rgb9e5(unhalf(cells[i * 4]), unhalf(cells[i * 4 + 1]), unhalf(cells[i * 4 + 2]));
  return out;
}
/** The number a half float of 0 and more stands for. */
export const unhalf = (h: number) => {
  const e = h >> 10;
  return e ? (1 + (h & 1023) / 1024) * 2 ** (e - 15) : ((h & 1023) / 1024) * 2 ** -14;
};

export function unpackProbes(bytes: Uint8Array, grids: ProbeGrid[], all: ProbeGrid[] = grids): { sky: Uint16Array<ArrayBuffer>; sun: Uint16Array<ArrayBuffer> } {
  const { width, rows, height } = atlasOf(all);
  const a = { ...atlasOf(grids), width, rows, height };
  const one = half(1);
  const out = [0, 1].map(() => new Uint16Array(a.width * a.height * a.depth * 4));
  const levels = Uint16Array.from({ length: 1024 }, (_, i) => (i ? half(2 ** (i / STEP - 13)) : 0));
  const leans = Uint16Array.from({ length: 512 }, (_, i) => half(Math.max(0, Math.min(1, 0.5 + (0.5 * (i - 256)) / LEAN))));
  let o = 0;
  grids.forEach((g, n) => {
    for (let z = 0; z < g.dim[2]; z++)
      for (let y = 0; y < g.dim[1]; y++)
        for (let x = 0; x < g.dim[0]; x++, o += PROBE_BYTES)
          for (let h = 0; h < 2; h++) {
            const s = o + h * HALF;
            const t = out[h];
            const at = (slab: number) => (((a.z[n] + z) * a.height + slab * a.rows + y) * a.width + x) * 4;
            const green = bytes[s] | (bytes[s + 1] << 8);
            const top = at(0);
            t[top] = levels[Math.max(0, Math.min(1023, green + bytes[s + 2] - 128))];
            t[top + 1] = levels[Math.min(1023, green)];
            t[top + 2] = levels[Math.max(0, Math.min(1023, green + bytes[s + 3] - 128))];
            t[top + 3] = one;
            for (let k = 0; k < 3; k++) {
              const to = at(k + 1);
              const mid = bytes[s + 4 + k] - 128 + 256;
              t[to] = leans[Math.max(0, Math.min(511, mid + bytes[s + 7 + k] - 128))];
              t[to + 1] = leans[mid];
              t[to + 2] = leans[Math.max(0, Math.min(511, mid + bytes[s + 10 + k] - 128))];
              t[to + 3] = one;
            }
          }
  });
  return { sky: out[0], sun: out[1] };
}
