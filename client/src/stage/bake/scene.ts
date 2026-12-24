import { foldVertices, type DecodedPack } from "../pack/pack";
import type { MaterialDef } from "../scene/types";
import { INSTANCE, MESH } from "../geo/layout";
import type { Vec3 } from "../gpu/math";
import { buildBvh, NODE_WORDS, shiftRef, type Bvh } from "./bvh";
import { CLOUD_PAINT, PAINT_WORDS, PLACED_WORDS, POINT_WORDS, STACK, TRI_WORDS } from "./trace.wgsl";

/**
 * Turns the packs the page draws into what the tracer walks: one tree over everything that stands once, one
 * tree per repeated mesh, and a tree over their places. Also gathers the spots that need light: every vertex
 * of a mesh, with the copies that clusters and levels of detail made of it folded back into one.
 */
export interface BakePack {
  id: string;
  data: DecodedPack;
  /** Path positions between which it is drawn. */
  range?: [number, number];
}
export interface BakeScene {
  nodes: Uint32Array;
  tris: Float32Array;
  placed: Float32Array;
  paints: Float32Array;
  world: number;
  spots: Uint32Array;
  pairs: Uint32Array;
  /** Spots that get all light, then those that only get their enclosure. */
  lit: number;
  /** Per pack: the spot of every vertex. */
  spotOf: Uint32Array[];
  /** Material of each spot. */
  materialOf: Uint8Array;
  triangles: number;
  notes: string[];
}

const packOct = (x: number, y: number, z: number) => {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s;
  let v = y / s;
  if (z <= 0) {
    const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1);
    v = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1);
    u = a;
  }
  return (Math.round((u * 0.5 + 0.5) * 65535) | (Math.round((v * 0.5 + 0.5) * 65535) << 16)) >>> 0;
};
export const packDirection = (d: ArrayLike<number>) => packOct(d[0], d[1], d[2]);
export function unpackDirection(w: number, out: number[] = [0, 0, 0], bits = 16): number[] {
  const top = 2 ** bits - 1;
  const f = ((w & top) / top) * 2 - 1;
  const g = (((w >>> bits) & top) / top) * 2 - 1;
  let z = 1 - Math.abs(f) - Math.abs(g);
  const t = Math.max(0, Math.min(1, -z));
  const x = f + (f >= 0 ? -t : t);
  const y = g + (g >= 0 ? -t : t);
  const l = Math.hypot(x, y, z) || 1;
  z /= l;
  out[0] = x / l;
  out[1] = y / l;
  out[2] = z;
  return out;
}

/** One material as the tracer sees it: average colours, already as damp as the page draws them. */
export interface Paint {
  base: Vec3;
  top: Vec3;
  topAmount: number;
  through: number;
  /** Part of a card that is leaf and not hole; 0 for solid things. */
  cover: number;
}
/** How dark stone is that has a picture we could not read. */
const UNKNOWN: Vec3 = [0.16, 0.15, 0.135];
export function paintsOf(list: MaterialDef[], pictures: Map<string, { color: Vec3; alpha: number }>, wet: number): Paint[] {
  return list.map((m) => {
    const tone = (name: string | null | undefined, tint: Vec3 | undefined): Vec3 => {
      const c = name ? (pictures.get(name)?.color ?? UNKNOWN) : ([1, 1, 1] as Vec3);
      // The page lays slow stains (0.96 on average) over everything and soaks what is porous.
      const damp = 0.96 * (1 - 0.48 * Math.min(1, wet * (m.wet ?? 1)) * (1 - (m.metal ?? 0)));
      return c.map((x, k) => Math.max(0.01, Math.min(0.9, x * (tint?.[k] ?? 1) * damp))) as Vec3;
    };
    const leaf = m.set === "leaf";
    return {
      base: leaf ? (tone(m.base, m.tint).map((x) => x / (0.96 * (1 - 0.48 * Math.min(1, wet * (m.wet ?? 1))))) as Vec3) : tone(m.base, m.tint),
      top: tone(m.top, m.topTint),
      topAmount: m.top ? (m.topAmount ?? 0) : 0,
      through: m.through ?? 0,
      cover: leaf ? Math.max(0.15, Math.min(0.95, pictures.get(m.base ?? "")?.alpha ?? 0.5)) : 0,
    };
  });
}
export function writePaints(list: Paint[]): Float32Array {
  const out = new Float32Array(256 * PAINT_WORDS);
  list.forEach((p, i) => out.set([...p.base, p.through, ...p.top, p.topAmount, p.cover, p.cover > 0 ? 1 : 0], i * PAINT_WORDS));
  return out;
}

export interface SceneOptions {
  /** World metres that count as "close by" for the small-scale occlusion. */
  reach: number;
  /** Part of the samples a lit spot deserves: far things are seen small. */
  care?: (p: ArrayLike<number>) => number;
  /** Direction to the sun for a spot. */
  sun: (p: ArrayLike<number>) => Vec3;
  /** The path position when the flight is nearest: things drawn only elsewhere are left out. */
  frameAt?: (p: ArrayLike<number>) => number;
  /** Cloud top, as triangle corners. */
  cloud?: Float32Array;
  paints: Paint[];
  /** Only these packs are given light; the others just stand there. */
  only?: (pack: string) => boolean;
  /** Skip a mesh when tracing (it is still given its light). */
  skip?: (pack: string, mesh: number) => boolean;
}

interface MeshView {
  pack: number;
  index: number;
  flags: number;
  origin: number[];
  step: number;
  sphere: number[];
  firstVertex: number;
  vertices: number;
  levels: { first: number; clusters: number; error: number }[];
}
interface PlacedMesh {
  mesh: MeshView;
  matrix: Float32Array;
  tint: number;
  shown: boolean;
}

class Growing {
  data: Uint32Array;
  used = 0;
  constructor(size: number) {
    this.data = new Uint32Array(size);
  }
  room(n: number) {
    if (this.used + n > this.data.length) {
      const next = new Uint32Array(Math.max(this.used + n, this.data.length * 2));
      next.set(this.data.subarray(0, this.used));
      this.data = next;
    }
  }
}

function meshesOf(pack: number, d: DecodedPack): MeshView[] {
  const u = new Uint32Array(d.meshes.buffer, d.meshes.byteOffset, d.meshes.byteLength / 4);
  const f = new Float32Array(u.buffer, u.byteOffset, u.length);
  const c = new Uint32Array(d.clusters.buffer, d.clusters.byteOffset, d.clusters.byteLength / 4);
  const out: MeshView[] = [];
  for (let o = 0, i = 0; o < u.length; o += 44, i++) {
    const levels = Array.from({ length: u[o + 12] }, (_, l) => ({ first: u[o + 20 + l * 4], clusters: u[o + 21 + l * 4], error: f[o + 22 + l * 4] }));
    let vertices = 0;
    for (const l of levels) for (let k = l.first; k < l.first + l.clusters; k++) vertices += c[k * 8 + 7] & 255;
    out.push({ pack, index: i, flags: u[o + 13], origin: [f[o], f[o + 1], f[o + 2]], step: f[o + 3], sphere: [f[o + 4], f[o + 5], f[o + 6], f[o + 7]], firstVertex: u[o + 14], vertices, levels });
  }
  return out;
}

/**
 * What stands in the world for a repeated plant: a level that is a few centimetres off, with a tenth of the
 * triangles. Light through a crown is an average anyway, and thousands of twigs are what rays spend their time on.
 */
const crown = (v: MeshView) => (v.flags & (MESH.leaf | MESH.wind) ? v.levels.findLast((l, i) => i > 0 && l.error > 0 && l.error <= 0.05) : undefined);

const determinant = (m: ArrayLike<number>) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
function inverseRows(m: ArrayLike<number>): number[] {
  const k = 1 / determinant(m);
  const r = [
    (m[5] * m[10] - m[6] * m[9]) * k, (m[2] * m[9] - m[1] * m[10]) * k, (m[1] * m[6] - m[2] * m[5]) * k,
    (m[6] * m[8] - m[4] * m[10]) * k, (m[0] * m[10] - m[2] * m[8]) * k, (m[2] * m[4] - m[0] * m[6]) * k,
    (m[4] * m[9] - m[5] * m[8]) * k, (m[1] * m[8] - m[0] * m[9]) * k, (m[0] * m[5] - m[1] * m[4]) * k,
  ];
  const t = [0, 1, 2].map((i) => -(r[i * 3] * m[3] + r[i * 3 + 1] * m[7] + r[i * 3 + 2] * m[11]));
  return [r[0], r[1], r[2], t[0], r[3], r[4], r[5], t[1], r[6], r[7], r[8], t[2]];
}

export function buildScene(packs: BakePack[], o: SceneOptions): BakeScene {
  const notes: string[] = [];
  const views = packs.map((p, i) => meshesOf(i, p.data));
  const places: PlacedMesh[][][] = views.map((v) => v.map(() => []));
  packs.forEach((p, i) => {
    const u = new Uint32Array(p.data.instances.buffer, p.data.instances.byteOffset, p.data.instances.byteLength / 4);
    const f = new Float32Array(u.buffer, u.byteOffset, u.length);
    for (let k = 0; k < u.length; k += 20) {
      const mesh = views[i][u[k + 12]];
      const matrix = f.slice(k, k + 12);
      const s = mesh.sphere;
      const at = [0, 1, 2].map((r) => matrix[r * 4] * s[0] + matrix[r * 4 + 1] * s[1] + matrix[r * 4 + 2] * s[2] + matrix[r * 4 + 3]);
      const from = Math.max(u[k + 15] & 0xffff, p.range?.[0] ?? 0);
      const to = Math.min(u[k + 15] >>> 16, p.range?.[1] ?? 65535);
      const when = o.frameAt?.(at) ?? from;
      places[i][mesh.index].push({ mesh, matrix, tint: u[k + 14], shown: !(u[k + 13] & INSTANCE.hidden) && when >= from && when <= to && !o.skip?.(p.id, mesh.index) });
    }
  });

  // Count first, so the big arrays are made once.
  let worldTris = o.cloud ? o.cloud.length / 9 : 0;
  let ownTris = 0;
  const corners = (v: MeshView, l = v.levels[0]) => {
    const c = new Uint32Array(packs[v.pack].data.clusters.buffer);
    let n = 0;
    for (let k = l.first; k < l.first + l.clusters; k++) n += (c[k * 8 + 7] >>> 8) & 255;
    return n;
  };
  for (const v of views.flat()) {
    const uses = places[v.pack][v.index];
    if (uses.length === 1) worldTris += uses[0].shown ? corners(v) : 0;
    else if (uses.length) ownTris += corners(v) + (crown(v) ? corners(v, crown(v)) : 0);
  }
  const triangles = worldTris + ownTris;
  const tris = new Float32Array(Math.max(1, triangles) * TRI_WORDS);
  const triWords = new Uint32Array(tris.buffer);
  const spotOf = packs.map((p) => new Uint32Array(p.data.vertices.byteLength / 24));
  const nodes = new Growing(1 << 16);
  let atTri = 0;

  const spots = new Growing(1 << 16);
  const pairList: Uint32Array[] = [];
  let pairCount = 0;
  let spotCount = 0;
  const materials: Uint8Array[] = [];
  const turned = packs.map(() => 0);
  const checked = packs.map(() => 0);

  /** Writes one level of a mesh (the finest, if none is named) as triangles, moved into the world if a place is given. */
  const addTriangles = (v: MeshView, place: PlacedMesh | null, l = v.levels[0]) => {
    const d = packs[v.pack].data;
    const c = new Uint32Array(d.clusters.buffer);
    const t = new Uint32Array(d.tris.buffer);
    const vx = new Uint32Array(d.vertices.buffer);
    const p = new Float64Array(9);
    const n = [0, 0, 0];
    const m = place?.matrix;
    for (let k = l.first; k < l.first + l.clusters; k++) {
      const first = c[k * 8 + 5];
      const end = c[k * 8 + 6] + ((c[k * 8 + 7] >>> 8) & 255);
      for (let i = c[k * 8 + 6]; i < end; i++) {
        const ids = [first + (t[i] & 255), first + ((t[i] >>> 8) & 255), first + ((t[i] >>> 16) & 255)];
        let nx = 0;
        let ny = 0;
        let nz = 0;
        let grown = 0;
        const tint = [0, 0, 0];
        for (let e = 0; e < 3; e++) {
          const w = ids[e] * 6;
          const x = v.origin[0] + v.step * (vx[w] & 0xffff);
          const y = v.origin[1] + v.step * (vx[w] >>> 16);
          const z = v.origin[2] + v.step * (vx[w + 1] & 0xffff);
          if (m) for (let r = 0; r < 3; r++) p[e * 3 + r] = m[r * 4] * x + m[r * 4 + 1] * y + m[r * 4 + 2] * z + m[r * 4 + 3];
          else p.set([x, y, z], e * 3);
          unpackDirection(vx[w + 2], n, 12);
          nx += n[0];
          ny += n[1];
          nz += n[2];
          grown += (vx[w + 4] >>> 16) & 255;
          for (let r = 0; r < 3; r++) tint[r] += (vx[w + 5] >>> (r * 8)) & 255;
        }
        let e1 = [p[3] - p[0], p[4] - p[1], p[5] - p[2]];
        let e2 = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
        // Which side is out is told by the normals the page lights with, not by the order of the corners.
        const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const a = m ? [m[0] * nx + m[1] * ny + m[2] * nz, m[4] * nx + m[5] * ny + m[6] * nz, m[8] * nx + m[9] * ny + m[10] * nz] : [nx, ny, nz];
        checked[v.pack]++;
        const against = g[0] * a[0] + g[1] * a[1] + g[2] * a[2] < 0;
        if (against) [e1, e2] = [e2, e1];
        // A mesh for mirrored places is packed the other way round on purpose.
        if (against !== (!m && determinant(places[v.pack][v.index][0].matrix) < 0)) turned[v.pack]++;
        const w = atTri++ * TRI_WORDS;
        tris[w] = p[0];
        tris[w + 1] = p[1];
        tris[w + 2] = p[2];
        triWords[w + 3] = (vx[ids[0] * 6 + 2] >>> 24) | (Math.round(grown / 3) << 8) | (v.flags & 8 ? 1 << 16 : 0);
        tris.set(e1, w + 4);
        const own = place ? place.tint : 0x80808080;
        const c8 = tint.map((x, r) => Math.min(255, Math.round((x / 3 / 128) * ((own >>> (r * 8)) & 255))));
        triWords[w + 7] = (c8[0] | (c8[1] << 8) | (c8[2] << 16)) >>> 0;
        tris.set(e2, w + 8);
      }
    }
  };

  /** Builds a tree over triangles [from, atTri) and puts them in its order. */
  const plant = (from: number): Bvh & { ref: number } => {
    const n = atTri - from;
    const boxes = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const w = (from + i) * TRI_WORDS;
      for (let k = 0; k < 3; k++) {
        const a = tris[w + k];
        const b = a + tris[w + 4 + k];
        const c = a + tris[w + 8 + k];
        // A hair wider, so flat boxes keep their triangles when numbers round.
        const pad = 1e-5 + Math.abs(a) * 2e-7;
        boxes[i * 6 + k] = Math.min(a, b, c) - pad;
        boxes[i * 6 + 3 + k] = Math.max(a, b, c) + pad;
      }
    }
    const tree = buildBvh(boxes, n);
    const sorted = new Uint32Array(n * TRI_WORDS);
    for (let i = 0; i < n; i++) {
      const s = (from + tree.order[i]) * TRI_WORDS;
      for (let k = 0; k < TRI_WORDS; k++) sorted[i * TRI_WORDS + k] = triWords[s + k];
    }
    triWords.set(sorted, from * TRI_WORDS);
    return { ...tree, ref: join(tree, from) };
  };
  const join = (tree: Bvh, item: number): number => {
    nodes.room(tree.nodes.length);
    const base = nodes.used / NODE_WORDS;
    nodes.data.set(tree.nodes, nodes.used);
    for (let i = nodes.used; i < nodes.used + tree.nodes.length; i += NODE_WORDS) {
      nodes.data[i + 3] = shiftRef(nodes.data[i + 3], base, item);
      nodes.data[i + 7] = shiftRef(nodes.data[i + 7], base, item);
    }
    nodes.used += tree.nodes.length;
    return shiftRef(tree.root, base, item);
  };

  const placed: number[][] = [];
  const placedBoxes: number[] = [];
  let deepest = 0;
  const put = (root: number, matrix: ArrayLike<number>, tint: number, min: ArrayLike<number>, max: ArrayLike<number>) => {
    placed.push([...inverseRows(matrix), root, tint]);
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 8; c++) {
      const q = [c & 1 ? max[0] : min[0], c & 2 ? max[1] : min[1], c & 4 ? max[2] : min[2]];
      for (let r = 0; r < 3; r++) {
        const x = matrix[r * 4] * q[0] + matrix[r * 4 + 1] * q[1] + matrix[r * 4 + 2] * q[2] + matrix[r * 4 + 3];
        lo[r] = Math.min(lo[r], x - 1e-3);
        hi[r] = Math.max(hi[r], x + 1e-3);
      }
    }
    placedBoxes.push(...lo, ...hi);
  };

  // Everything that stands once goes into one tree, in place.
  for (const v of views.flat()) {
    const uses = places[v.pack][v.index];
    if (uses.length === 1 && uses[0].shown) addTriangles(v, uses[0]);
  }
  if (o.cloud) {
    for (let i = 0; i < o.cloud.length; i += 9) {
      const w = atTri++ * TRI_WORDS;
      const c = o.cloud;
      tris.set([c[i], c[i + 1], c[i + 2]], w);
      triWords[w + 3] = CLOUD_PAINT;
      tris.set([c[i + 3] - c[i], c[i + 4] - c[i + 1], c[i + 5] - c[i + 2]], w + 4);
      tris.set([c[i + 6] - c[i], c[i + 7] - c[i + 1], c[i + 8] - c[i + 2]], w + 8);
    }
  }
  if (atTri > 0) {
    const t = plant(0);
    deepest = t.depth;
    put(t.ref, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], 0x80808080, t.min, t.max);
  }
  // Repeated meshes: a tree each, in their own space.
  const ownRoot = new Map<MeshView, number>();
  for (const v of views.flat()) {
    const uses = places[v.pack][v.index];
    if (uses.length < 2) continue;
    const from = atTri;
    addTriangles(v, null);
    if (atTri === from) continue;
    const t = plant(from);
    deepest = Math.max(deepest, t.depth);
    ownRoot.set(v, t.ref);
    let stands = t;
    const coarse = crown(v);
    if (coarse) {
      const at = atTri;
      addTriangles(v, null, coarse);
      stands = plant(at);
      deepest = Math.max(deepest, stands.depth);
    }
    for (const u of uses) if (u.shown) put(stands.ref, u.matrix, u.tint, stands.min, stands.max);
  }
  if (!placed.length) throw new Error("nothing to trace");
  const top = buildBvh(Float32Array.from(placedBoxes), placed.length, 1);
  const world = join(top, 0);
  // Leaves of the upper tree hold places in tree order.
  const places2 = new Float32Array(placed.length * PLACED_WORDS);
  const placeWords = new Uint32Array(places2.buffer);
  for (let i = 0; i < placed.length; i++) {
    const p = placed[top.order[i]];
    places2.set(p.slice(0, 12), i * PLACED_WORDS);
    placeWords.set([p[12], p[13]], i * PLACED_WORDS + 12);
  }
  if (deepest + top.depth + 2 > STACK) throw new Error(`the trees are ${deepest + top.depth} levels deep, more than the shader's stack holds`);

  // Spots. Those with light of their own come first, so each kind is one run.
  const all = views.flat().filter((v) => places[v.pack][v.index].length && (o.only?.(packs[v.pack].id) ?? true));
  const lonely = (v: MeshView) => places[v.pack][v.index].length === 1;
  const isLit = (v: MeshView) => !!(v.flags & MESH.lit);
  for (const v of all) if (isLit(v) && !lonely(v)) notes.push(`${packs[v.pack].id} mesh ${v.index} keeps its own light but stands in ${places[v.pack][v.index].length} places; the first one is baked`);
  let lit = 0;
  for (const v of [...all.filter(isLit), ...all.filter((x) => !isLit(x))]) {
    const inPlace = lonely(v) || isLit(v);
    const place = inPlace ? places[v.pack][v.index][0] : undefined;
    const d = packs[v.pack].data;
    const vx = new Uint32Array(d.vertices.buffer);
    const own = spotOf[v.pack];
    const first = spotCount;
    const count = foldVertices(vx, v.firstVertex, v.vertices, own, first);
    const mats = new Uint8Array(count);
    spots.room(count * POINT_WORDS);
    spots.used += count * POINT_WORDS;
    const s = spots.data;
    const sf = new Float32Array(s.buffer);
    const done = new Uint8Array(count);
    const m = place?.matrix;
    const n = [0, 0, 0];
    const sizes = places[v.pack][v.index].map((p) => Math.hypot(p.matrix[0], p.matrix[4], p.matrix[8])).sort((a, b) => a - b);
    const size = inPlace ? 1 : sizes[sizes.length >> 1] || 1;
    const inverse = m ? inverseRows(m) : null;
    for (let i = v.firstVertex; i < v.firstVertex + v.vertices; i++) {
      const k = own[i] - first;
      if (done[k]) continue;
      done[k] = 1;
      const w = i * 6;
      const x = v.origin[0] + v.step * (vx[w] & 0xffff);
      const y = v.origin[1] + v.step * (vx[w] >>> 16);
      const z = v.origin[2] + v.step * (vx[w + 1] & 0xffff);
      unpackDirection(vx[w + 2], n, 12);
      mats[k] = vx[w + 2] >>> 24;
      const q = (first + k) * POINT_WORDS;
      if (m && inverse) {
        sf[q] = m[0] * x + m[1] * y + m[2] * z + m[3];
        sf[q + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
        sf[q + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
        const r = inverse;
        const nn = [r[0] * n[0] + r[4] * n[1] + r[8] * n[2], r[1] * n[0] + r[5] * n[1] + r[9] * n[2], r[2] * n[0] + r[6] * n[1] + r[10] * n[2]];
        s[q + 4] = packOct(nn[0], nn[1], nn[2]);
      } else {
        sf[q] = x;
        sf[q + 1] = y;
        sf[q + 2] = z;
        s[q + 4] = packOct(n[0], n[1], n[2]);
      }
      s[q + 3] = inPlace ? world : ownRoot.get(v)!;
      s[q + 7] = isLit(v) ? packDirection(o.sun(sf.subarray(q, q + 3))) : 0;
      sf[q + 8] = o.reach / size;
      s[q + 9] = v.flags & MESH.leaf ? 1 : 0;
      sf[q + 11] = isLit(v) ? (o.care?.(sf.subarray(q, q + 3)) ?? 1) : 1;
    }
    // The triangles around each spot, from the finest level.
    const c = new Uint32Array(d.clusters.buffer);
    const t = new Uint32Array(d.tris.buffer);
    const l = v.levels[0];
    const around = new Uint32Array(count + 1);
    const eachTriangle = (visit: (a: number, b: number, c: number) => void) => {
      for (let k = l.first; k < l.first + l.clusters; k++) {
        const fv = c[k * 8 + 5];
        const end = c[k * 8 + 6] + ((c[k * 8 + 7] >>> 8) & 255);
        for (let i = c[k * 8 + 6]; i < end; i++) {
          const A = own[fv + (t[i] & 255)];
          const B = own[fv + ((t[i] >>> 8) & 255)];
          const C = own[fv + ((t[i] >>> 16) & 255)];
          if (A !== B && B !== C && A !== C) visit(A, B, C);
        }
      }
    };
    eachTriangle((A, B, C) => {
      around[A - first + 1]++;
      around[B - first + 1]++;
      around[C - first + 1]++;
    });
    for (let k = 0; k < count; k++) around[k + 1] += around[k];
    const list = new Uint32Array(around[count] * 2);
    const next = around.slice();
    const push = (a: number, b: number, e: number) => {
      const w = next[a - first]++ * 2;
      list[w] = b;
      list[w + 1] = e;
    };
    eachTriangle((A, B, C) => {
      push(A, B, C);
      push(B, C, A);
      push(C, A, B);
    });
    for (let k = 0; k < count; k++) {
      const q = (first + k) * POINT_WORDS;
      s[q + 5] = pairCount + around[k];
      s[q + 6] = around[k + 1] - around[k];
    }
    pairList.push(list);
    pairCount += around[count];
    spotCount += count;
    materials.push(mats);
    if (isLit(v)) lit = spotCount;
  }
  const pairs = new Uint32Array(Math.max(1, pairCount) * 2);
  let at = 0;
  for (const p of pairList) {
    pairs.set(p, at);
    at += p.length;
  }
  const materialOf = new Uint8Array(spotCount);
  at = 0;
  for (const m of materials) {
    materialOf.set(m, at);
    at += m.length;
  }
  packs.forEach((p, i) => {
    if (turned[i] > checked[i] * 0.03) notes.push(`${p.id}: ${((100 * turned[i]) / checked[i]).toFixed(1)}% of the triangles wind against their normals, so the page may cull what should show`);
  });
  return {
    nodes: nodes.data.slice(0, nodes.used),
    tris,
    placed: places2,
    paints: writePaints(o.paints),
    world,
    spots: spots.data.slice(0, spotCount * POINT_WORDS),
    pairs,
    lit,
    spotOf,
    materialOf,
    triangles: atTri,
    notes,
  };
}
