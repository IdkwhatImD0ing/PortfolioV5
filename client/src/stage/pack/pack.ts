/** Reads the packs that scripts/stage/pack-lib.mjs writes. Runs in the loading worker, so the page never waits on it. */
export interface PackCounts {
  vertices: number;
  tris: number;
  clusters: number;
  lights: number;
  meshes: number;
  instances: number;
}
export interface PackEntry {
  file: string;
  bytes: number;
  counts: PackCounts;
}
/** Where a pack's records land on the card. */
export type PackBase = PackCounts;
export type SectionKey = "vertices" | "tris" | "clusters" | "light" | "meshes" | "instances";
export type DecodedPack = Record<SectionKey, Uint8Array<ArrayBuffer>>;

interface Section {
  offset: number;
  size: number;
  count: number;
  stride: number;
  packed: boolean;
  /** "log": baked light as logarithms, once per spot (see expandLight). */
  form?: string;
}

export interface VertexDecoder {
  ready: Promise<void>;
  decodeVertexBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array): void;
}

/**
 * Numbers the different vertices (place and normal) of a run in the order they first appear, from `start`.
 * Clusters and levels of detail copy vertices; whatever is baked is the same for all copies of a spot.
 * `words` is the vertex section; the answer for vertex i goes to into[i]. Returns how many spots there are.
 */
export function foldVertices(words: Uint32Array, first: number, count: number, into: Uint32Array, start = 0): number {
  const size = 1 << Math.max(4, Math.ceil(Math.log2(count * 2 + 1)));
  const table = new Int32Array(size).fill(-1);
  const seen = new Uint32Array(count);
  let used = 0;
  for (let i = first; i < first + count; i++) {
    const a = words[i * 6];
    const b = words[i * 6 + 1] & 0xffff;
    const c = words[i * 6 + 2] & 0xffffff;
    let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77) ^ Math.imul(c, 0xc2b2ae3d);
    h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) {
      const k = table[h];
      if (k < 0) {
        table[h] = used;
        seen[used] = i;
        into[i] = start + used++;
        break;
      }
      const j = seen[k] * 6;
      if (words[j] === a && (words[j + 1] & 0xffff) === b && (words[j + 2] & 0xffffff) === c) {
        into[i] = start + k;
        break;
      }
      h = (h + 1) & (size - 1);
    }
  }
  return used;
}

/** Calls `visit` for every mesh with light of its own: its first vertex, how many, and its first light. */
function litRuns(meshes: Uint32Array, vertices: number, visit: (first: number, count: number, light: number) => void) {
  for (let o = 0; o < meshes.length; o += 44) {
    if (meshes[o + 13] & 2) visit(meshes[o + 14], (o + 44 < meshes.length ? meshes[o + 58] : vertices) - meshes[o + 14], meshes[o + 15]);
  }
}

/**
 * Baked light travels once per spot and as six bytes: for the sky and for the sun green as a logarithm, in
 * 1/20 and 1/10 steps of a doubling, and red's and blue's distance from it in 1/8 steps. That is a sixth of
 * the words the shader reads (two rgb9e5 per vertex), which this makes of it.
 */
export function expandLight(folded: Uint8Array, vertices: Uint32Array, meshes: Uint32Array): Uint32Array<ArrayBuffer> {
  const n = vertices.length / 6;
  const spot = new Uint32Array(n);
  const words = new Uint32Array(folded.length / 4);
  const sky = Float64Array.from({ length: 256 }, (_, i) => (i ? 2 ** (i / 20 - 10) : 0));
  const sun = Float64Array.from({ length: 256 }, (_, i) => (i ? 2 ** (i / 10 - 14) : 0));
  const ratio = Float64Array.from({ length: 256 }, (_, i) => 2 ** ((i - 128) / 8));
  for (let i = 0; i < folded.length; i += 8) {
    const a = sky[folded[i]];
    const b = sun[folded[i + 3]];
    words[i / 4] = rgb9e5(a * ratio[folded[i + 1]], a, a * ratio[folded[i + 2]]);
    words[i / 4 + 1] = rgb9e5(b * ratio[folded[i + 4]], b, b * ratio[folded[i + 5]]);
  }
  let spots = 0;
  let lights = 0;
  litRuns(meshes, n, (first, count) => {
    spots += foldVertices(vertices, first, count, spot, spots);
    lights += count;
  });
  const out = new Uint32Array(lights * 2);
  litRuns(meshes, n, (first, count, light) => {
    for (let i = 0; i < count; i++) {
      out[(light + i) * 2] = words[spot[first + i] * 2];
      out[(light + i) * 2 + 1] = words[spot[first + i] * 2 + 1];
    }
  });
  return out;
}
/** The other way, for the packer. */
export function foldLight(light: Uint32Array, vertices: Uint32Array, meshes: Uint32Array): Uint8Array<ArrayBuffer> {
  const n = vertices.length / 6;
  const spot = new Uint32Array(n);
  let spots = 0;
  litRuns(meshes, n, (first, count) => (spots += foldVertices(vertices, first, count, spot, spots)));
  const out = new Uint8Array(spots * 8);
  const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  litRuns(meshes, n, (first, count, at) => {
    for (let i = 0; i < count; i++)
      for (let h = 0; h < 2; h++) {
        const w = light[(at + i) * 2 + h];
        const unit = 2 ** ((w >>> 27) - 24);
        const [r, g, b] = [w & 511, (w >>> 9) & 511, (w >>> 18) & 511].map((x) => Math.max(2 ** -16, x * unit));
        const o = spot[first + i] * 8 + h * 3;
        out[o] = byte(h ? (Math.log2(g) + 14) * 10 : (Math.log2(g) + 10) * 20);
        // Black has no colour: leaving it even lets it pack to nothing.
        out[o + 1] = out[o] ? byte(Math.log2(r / g) * 8 + 128) : 128;
        out[o + 2] = out[o] ? byte(Math.log2(b / g) * 8 + 128) : 128;
      }
  });
  return out;
}
/** Linear rgb as the shared-exponent word the shader unpacks. */
export function rgb9e5(r: number, g: number, b: number): number {
  const m = Math.max(r, g, b, 1e-9);
  let e = Math.max(0, Math.min(31, Math.floor(Math.log2(m)) + 16));
  if (Math.round(m * 2 ** (24 - e)) >= 512) e++;
  const k = 2 ** (24 - e);
  return ((e << 27) | (Math.min(511, Math.round(b * k)) << 18) | (Math.min(511, Math.round(g * k)) << 9) | Math.min(511, Math.round(r * k))) >>> 0;
}

/** The names of a pack's meshes, in their order. */
export function meshNames(data: ArrayBuffer): string[] {
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, new DataView(data).getUint32(4, true)))) as { meshes?: { name: string }[] };
  return (json.meshes ?? []).map((m) => m.name);
}

export async function decodePack(data: ArrayBuffer, base: PackBase, decoder: VertexDecoder): Promise<DecodedPack> {
  await decoder.ready;
  const head = new DataView(data);
  if (head.getUint32(0, false) !== 0x53504b31) throw new Error("not a stage pack");
  const jsonBytes = head.getUint32(4, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, jsonBytes))) as { sections: Record<SectionKey, Section> };
  const body = 8 + jsonBytes;
  const out = {} as DecodedPack;
  for (const key of Object.keys(json.sections) as SectionKey[]) {
    const s = json.sections[key];
    const src = new Uint8Array(data, body + s.offset, s.size);
    const dst = new Uint8Array(s.count * s.stride);
    if (s.packed) decoder.decodeVertexBuffer(dst, s.count, s.stride, src);
    else dst.set(src);
    out[key] = dst;
  }
  if (json.sections.light?.form === "log") out.light = new Uint8Array(expandLight(out.light, new Uint32Array(out.vertices.buffer), new Uint32Array(out.meshes.buffer)).buffer);
  // From "inside this pack" to "on the card".
  const c = new Uint32Array(out.clusters.buffer);
  for (let i = 0; i < c.length; i += 8) {
    c[i + 5] += base.vertices;
    c[i + 6] += base.tris;
  }
  const m = new Uint32Array(out.meshes.buffer);
  for (let i = 0; i < m.length; i += 44) {
    m[i + 14] += base.vertices;
    m[i + 15] += base.lights;
    for (let l = 0; l < m[i + 12]; l++) m[i + 20 + l * 4] += base.clusters;
  }
  const n = new Uint32Array(out.instances.buffer);
  for (let i = 0; i < n.length; i += 20) n[i + 12] += base.meshes;
  return out;
}

/** The finished files are squeezed once more with gzip (build-scene.mjs --squeeze); a file fresh from a builder is not. */
export async function unsqueeze(data: ArrayBuffer): Promise<ArrayBuffer> {
  const [a, b] = new Uint8Array(data, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return data;
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
