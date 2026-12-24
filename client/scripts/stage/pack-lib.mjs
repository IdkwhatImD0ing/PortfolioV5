// Turns plain triangle meshes into the records the stage's renderer reads (src/stage/geo/layout.ts).
// Everything slow happens here, once: levels of detail, clusters, bounds, packing, compression.
import { MeshoptClusterizer, MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { expandLight, foldLight } from "../../src/stage/pack/pack.ts";

await Promise.all([MeshoptClusterizer.ready, MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;

export const MAX_LODS = 6;
const VERTS = 64;
const TRIS = 96;
export const MESH = { leaf: 1, lit: 2, wind: 4, twoSided: 8, cloth: 16 };
export const INSTANCE = { castShadow: 1, hidden: 2, shadowOnly: 4, inMirror: 8 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function octEncode12(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s;
  let v = y / s;
  if (z <= 0) {
    const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1);
    const b = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1);
    u = a;
    v = b;
  }
  return [Math.round((u * 0.5 + 0.5) * 4095), Math.round((v * 0.5 + 0.5) * 4095)];
}

/** rgb (linear) to the shared-exponent word the shader unpacks. */
export function rgb9e5(r, g, b) {
  const m = Math.max(r, g, b, 1e-9);
  const e = clamp(Math.max(-16, Math.floor(Math.log2(m))) + 16, 0, 31);
  let d = 2 ** (e - 24);
  let ex = e;
  if (Math.round(m / d) >= 512) {
    ex++;
    d *= 2;
  }
  const q = (x) => clamp(Math.round(Math.max(0, x) / d), 0, 511);
  return ((ex << 27) | (q(b) << 18) | (q(g) << 9) | q(r)) >>> 0;
}

/** Light for a lit mesh until it is baked: brighter where it faces up, the same guess the shader makes without probes. */
function guessLight(normals) {
  const out = new Uint32Array((normals.length / 3) * 2);
  for (let i = 0; i < out.length / 2; i++) {
    const sky = 0.6 + 0.4 * normals[i * 3 + 1];
    out[i * 2] = rgb9e5(sky, sky, sky);
    out[i * 2 + 1] = rgb9e5(0.03, 0.03, 0.03);
  }
  return out;
}

/**
 * mesh: { name, positions: Float32Array(3n), normals: Float32Array(3n), uvs?: Float32Array(2n),
 *         materials?: Uint8Array(n) or number, masks?: Uint8Array(4n) (occlusion, wear, growth, wet or bend),
 *         tint?: Uint8Array(4n) (128 = unchanged), light?: Uint32Array(2n), indices: Uint32Array }
 * opts: { levels, ratio, leaf, wind, maxError (in metres, last level), weightNormal, lockBorder, targetError,
 *         lit (keeps light of its own per vertex: the words are reserved here with a plain guess and
 *         scripts/stage/bake.mjs writes the real ones in place) }
 */
export function buildMesh(mesh, opts = {}) {
  const n = mesh.positions.length / 3;
  const { positions: P, normals: N } = mesh;
  const U = mesh.uvs ?? new Float32Array(n * 2);
  const M = typeof mesh.materials === "number" ? new Uint8Array(n).fill(mesh.materials) : (mesh.materials ?? new Uint8Array(n));
  const K = mesh.masks ?? new Uint8Array(n * 4).map((_, i) => (i % 4 === 0 ? 255 : 0));
  const T = mesh.tint ?? new Uint8Array(n * 4).fill(128);
  const L = mesh.light ?? (opts.lit ? guessLight(N) : undefined);

  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const uv0 = [Infinity, Infinity];
  const uv1 = [-Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], P[i * 3 + k]);
      hi[k] = Math.max(hi[k], P[i * 3 + k]);
    }
    for (let k = 0; k < 2; k++) {
      uv0[k] = Math.min(uv0[k], U[i * 2 + k]);
      uv1[k] = Math.max(uv1[k], U[i * 2 + k]);
    }
  }
  // A given step puts the points of neighbouring meshes on one grid, so their shared border stays shut.
  const step = opts.step ?? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6) / 65535;
  if (opts.step) for (let k = 0; k < 3; k++) lo[k] = Math.floor(lo[k] / step) * step;
  const uvStep = [Math.max(uv1[0] - uv0[0], 1e-9) / 65535, Math.max(uv1[1] - uv0[1], 1e-9) / 65535];

  // Levels: each about half the last, until the error or the count says stop.
  const levels = [{ indices: mesh.indices, error: 0 }];
  if (opts.lods) {
    for (const l of opts.lods) levels.push(l); // ready-made (trees)
  } else {
    const scale = MeshoptSimplifier.getScale(P, 3);
    const A = L ? 7 : 6;
    const attrs = new Float32Array(n * A);
    for (let i = 0; i < n; i++) {
      attrs[i * A] = N[i * 3];
      attrs[i * A + 1] = N[i * 3 + 1];
      attrs[i * A + 2] = N[i * 3 + 2];
      attrs[i * A + 3] = (U[i * 2] - uv0[0]) / Math.max(uv1[0] - uv0[0], 1e-6);
      attrs[i * A + 4] = (U[i * 2 + 1] - uv0[1]) / Math.max(uv1[1] - uv0[1], 1e-6);
      attrs[i * A + 5] = K[i * 4] / 255;
      // A flat floor would lose all its inner vertices at the first step, and the light they carry with them.
      // Squared distance bends the same everywhere, so dropping a vertex costs more the wider the gap it leaves.
      if (L) attrs[i * A + 6] = ((P[i * 3] - lo[0]) ** 2 + (P[i * 3 + 1] - lo[1]) ** 2 + (P[i * 3 + 2] - lo[2]) ** 2) / scale;
    }
    const wn = opts.weightNormal ?? 0.35;
    const weights = [wn, wn, wn, opts.weightUv ?? 0.4, opts.weightUv ?? 0.4, 0.15, ...(L ? [opts.weightLight ?? 0.7] : [])];
    // Material seams must hold.
    const lock = new Uint8Array(n);
    let prev = mesh.indices;
    const want = Math.min(MAX_LODS, opts.levels ?? MAX_LODS);
    while (levels.length < want && prev.length > 3 * TRIS * 2) {
      const target = Math.floor((prev.length * (opts.ratio ?? 0.42)) / 3) * 3;
      const flags = opts.lockBorder ? ["LockBorder"] : [];
      const [idx, err] = MeshoptSimplifier.simplifyWithAttributes(prev, P, 3, attrs, A, weights, lock, target, opts.targetError ?? 0.2, flags);
      if (idx.length > prev.length * 0.82 || idx.length < 3 * 12) break;
      const abs = Math.max(err * scale, levels[levels.length - 1].error * 1.05, 1e-5);
      if (opts.maxError && abs > opts.maxError) break;
      levels.push({ indices: idx, error: abs });
      prev = idx;
    }
  }

  const verts = [];
  const tris = [];
  const clusters = [];
  const lights = [];
  const lodOut = [];
  let vCount = 0;
  let tCount = 0;
  let cCount = 0;
  for (const level of levels) {
    const ordered = level.indices;
    const b = opts.leaf
      ? MeshoptClusterizer.buildMeshletsSpatial(ordered, P, 3, VERTS, 32, TRIS, 0.5)
      : MeshoptClusterizer.buildMeshlets(ordered, P, 3, VERTS, TRIS, 0.35);
    const bounds = MeshoptClusterizer.computeMeshletBounds(b, P, 3);
    const first = cCount;
    for (let c = 0; c < b.meshletCount; c++) {
      const m = MeshoptClusterizer.extractMeshlet(b, c);
      const nv = m.vertices.length;
      const nt = m.triangles.length / 3;
      const v = new Uint32Array(nv * 6);
      for (let i = 0; i < nv; i++) {
        const s = m.vertices[i];
        const q = [0, 1, 2].map((k) => clamp(Math.round((P[s * 3 + k] - lo[k]) / step), 0, 65535));
        const [ox, oy] = octEncode12(N[s * 3], N[s * 3 + 1], N[s * 3 + 2]);
        v[i * 6] = (q[0] | (q[1] << 16)) >>> 0;
        // The upper half keeps the occlusion the mesh came with; the light bake writes masks.r anew from it.
        v[i * 6 + 1] = (q[2] | (Math.max(1, K[s * 4]) << 16)) >>> 0;
        v[i * 6 + 2] = (ox | (oy << 12) | (M[s] << 24)) >>> 0;
        v[i * 6 + 3] = (clamp(Math.round((U[s * 2] - uv0[0]) / uvStep[0]), 0, 65535) | (clamp(Math.round((U[s * 2 + 1] - uv0[1]) / uvStep[1]), 0, 65535) << 16)) >>> 0;
        v[i * 6 + 4] = (K[s * 4] | (K[s * 4 + 1] << 8) | (K[s * 4 + 2] << 16) | (K[s * 4 + 3] << 24)) >>> 0;
        v[i * 6 + 5] = (T[s * 4] | (T[s * 4 + 1] << 8) | (T[s * 4 + 2] << 16) | (T[s * 4 + 3] << 24)) >>> 0;
        if (L) lights.push(L[s * 2], L[s * 2 + 1]);
      }
      verts.push(v);
      const t = new Uint32Array(nt);
      for (let i = 0; i < nt; i++) {
        // The material of a triangle is the one of its first corner.
        t[i] = m.triangles[i * 3] | (m.triangles[i * 3 + 1] << 8) | (m.triangles[i * 3 + 2] << 16);
      }
      tris.push(t);
      const bd = bounds[c];
      const rec = new ArrayBuffer(32);
      const f = new Float32Array(rec);
      const u = new Uint32Array(rec);
      f[0] = bd.centerX;
      f[1] = bd.centerY;
      f[2] = bd.centerZ;
      f[3] = bd.radius + step * 2;
      const s8 = (x) => Math.round(clamp(x, -1, 1) * 127) & 255;
      u[4] = (s8(bd.coneAxisX) | (s8(bd.coneAxisY) << 8) | (s8(bd.coneAxisZ) << 16)) >>> 0;
      u[5] = vCount;
      u[6] = tCount;
      const cut = opts.leaf || opts.twoSided ? 1 : Math.min(1, bd.coneCutoff + 0.02);
      u[7] = (nv | (nt << 8) | (Math.ceil((cut * 0.5 + 0.5) * 65535) << 16)) >>> 0;
      clusters.push(new Uint32Array(rec));
      vCount += nv;
      tCount += nt;
      cCount++;
    }
    lodOut.push({ first, clusters: cCount - first, error: level.error, tris: level.indices.length / 3 });
  }

  const cx = lo.map((v, k) => (v + hi[k]) / 2);
  let r = 0;
  for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(P[i * 3] - cx[0], P[i * 3 + 1] - cx[1], P[i * 3 + 2] - cx[2]));
  const record = new ArrayBuffer(176);
  const f = new Float32Array(record);
  const u = new Uint32Array(record);
  f.set([...lo, step, ...cx, r, ...uv0, ...uvStep]);
  const flags = (opts.leaf ? MESH.leaf : 0) | (L ? MESH.lit : 0) | (opts.wind ? MESH.wind : 0) | (opts.twoSided ? MESH.twoSided : 0);
  u.set([lodOut.length, flags, 0, 0], 12);
  f.set([hi[1] - lo[1], opts.stiff ?? 1, 0, 0], 16);
  lodOut.forEach((l, i) => {
    u[20 + i * 4] = l.first;
    u[21 + i * 4] = l.clusters;
    f[22 + i * 4] = l.error;
  });
  const join = (list, Type) => {
    const out = new Type(list.reduce((s, a) => s + a.length, 0));
    let at = 0;
    for (const a of list) {
      out.set(a, at);
      at += a.length;
    }
    return out;
  };
  return {
    name: mesh.name,
    record: new Uint32Array(record),
    vertices: join(verts, Uint32Array),
    tris: join(tris, Uint32Array),
    clusters: join(clusters, Uint32Array),
    light: L ? Uint32Array.from(lights) : new Uint32Array(0),
    counts: { vertices: vCount, tris: tCount, clusters: cCount, lights: L ? vCount : 0 },
    lods: lodOut,
    bounds: { lo, hi },
  };
}

/** { mesh (index into the pack), matrix: 12 numbers (three rows of 3x4), flags, tint [r,g,b] around 1, range [from, to], phase, wet, mover (its place in scene/movers.ts) } */
function instanceRecord(i) {
  const rec = new ArrayBuffer(80);
  const f = new Float32Array(rec);
  const u = new Uint32Array(rec);
  f.set(i.matrix, 0);
  u[12] = i.mesh;
  u[13] = i.flags ?? INSTANCE.castShadow;
  const t = (i.tint ?? [1, 1, 1]).map((x) => clamp(Math.round(x * 128), 0, 255));
  u[14] = (t[0] | (t[1] << 8) | (t[2] << 16) | (255 << 24)) >>> 0;
  const range = i.range ?? [0, 65535];
  u[15] = (range[0] | (range[1] << 16)) >>> 0;
  f[16] = i.phase ?? 0;
  f[17] = Math.hypot(i.matrix[0], i.matrix[4], i.matrix[8]);
  f[18] = i.wet ?? 0;
  f[19] = (i.mover ?? -1) + 1;
  return new Uint32Array(rec);
}

export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** Rows of a placement: position, turn about y (and optional full 3x3), size. */
export function placement([x, y, z], yaw = 0, s = 1) {
  const c = Math.cos(yaw) * s;
  const k = Math.sin(yaw) * s;
  return [c, 0, k, x, 0, s, 0, y, -k, 0, c, z];
}

/** Writes one pack: a small JSON head and meshopt-compressed sections. Returns the counts the loader's index needs. */
export function writePack(file, meshes, instances, extra = {}) {
  const total = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: meshes.length, instances: instances.length };
  const parts = { vertices: [], tris: [], clusters: [], light: [], meshes: [], instances: instances.map(instanceRecord) };
  for (const m of meshes) {
    // Indices inside a pack are relative to the pack; the loader adds where the pack landed on the card.
    const c = m.clusters.slice();
    for (let i = 0; i < c.length; i += 8) {
      c[i + 5] += total.vertices;
      c[i + 6] += total.tris;
    }
    const r = m.record.slice();
    r[14] = total.vertices;
    r[15] = total.lights;
    for (let i = 0; i < r[12]; i++) r[20 + i * 4] += total.clusters;
    parts.vertices.push(m.vertices);
    parts.tris.push(m.tris);
    parts.clusters.push(c);
    parts.light.push(m.light);
    parts.meshes.push(r);
    total.vertices += m.counts.vertices;
    total.tris += m.counts.tris;
    total.clusters += m.counts.clusters;
    total.lights += m.counts.lights;
  }
  const head = { version: 1, counts: total, meshes: meshes.map((m) => ({ name: m.name, tris: m.lods.map((l) => l.tris) })), ...extra };
  const sections = {};
  for (const [key, list] of Object.entries(parts)) {
    const words = new Uint32Array(list.reduce((s, a) => s + a.length, 0));
    let o = 0;
    for (const a of list) {
      words.set(a, o);
      o += a.length;
    }
    sections[key] = words;
  }
  return savePack(file, head, sections);
}

const STRIDE = { vertices: 24, tris: 4, clusters: 32, light: 8, meshes: 176, instances: 80 };

/** Compresses the sections and writes the file. `sections` holds words, or what readPack gave for one that has not changed. */
export function savePack(file, head, sections) {
  const top = { ...head, sections: {} };
  const blobs = [];
  let at = 0;
  for (const [key, given] of Object.entries(sections)) {
    let entry = given;
    if (!given.blob) {
      const raw = key === "light" ? foldLight(given, unpacked(sections, "vertices"), unpacked(sections, "meshes")) : new Uint8Array(given.buffer, given.byteOffset, given.byteLength);
      const count = raw.length / STRIDE[key];
      entry = { count, packed: count > 0, blob: count > 0 ? MeshoptEncoder.encodeVertexBufferLevel(raw, count, STRIDE[key], 3, 1) : raw, form: key === "light" ? "log" : undefined };
    }
    top.sections[key] = { offset: at, size: entry.blob.length, count: entry.count, stride: STRIDE[key], packed: entry.packed, form: entry.form };
    blobs.push(entry.blob);
    at += entry.blob.length;
    const pad = (4 - (at % 4)) % 4;
    if (pad) {
      blobs.push(new Uint8Array(pad));
      at += pad;
    }
  }
  let json = Buffer.from(JSON.stringify(top));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const start = Buffer.alloc(8);
  start.write("SPK1", 0);
  start.writeUInt32LE(json.length, 4);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const bytes = Buffer.concat([start, json, ...blobs]);
  fs.writeFileSync(file, bytes);
  return { file: path.basename(file), bytes: bytes.length, counts: head.counts };
}

/** Gives every solid mesh of a finished pack room for light of its own, if it has none. */
export function reserveLight(pack) {
  const meshes = pack.words("meshes");
  const vertices = pack.words("vertices");
  const old = pack.words("light");
  const runs = [];
  let total = 0;
  for (let o = 0; o < meshes.length; o += 44) {
    const count = (o + 44 < meshes.length ? meshes[o + 58] : vertices.length / 6) - meshes[o + 14];
    if (meshes[o + 13] & MESH.leaf) continue;
    runs.push({ first: meshes[o + 14], count, at: total, from: meshes[o + 13] & MESH.lit ? meshes[o + 15] : -1 });
    meshes[o + 13] |= MESH.lit;
    meshes[o + 15] = total;
    total += count;
  }
  const guess = rgb9e5(0.6, 0.6, 0.6);
  const light = new Uint32Array(total * 2);
  for (const r of runs) for (let i = 0; i < r.count; i++) light.set(r.from < 0 ? [guess, rgb9e5(0.03, 0.03, 0.03)] : [old[(r.from + i) * 2], old[(r.from + i) * 2 + 1]], (r.at + i) * 2);
  return { head: { ...pack.head, counts: { ...pack.head.counts, lights: total } }, sections: { ...pack.sections, meshes, light } };
}

/** Short name for what is in some files. The page asks for <file>?v=<rev> and browsers keep that, so new bytes need a new one. */
export const revOf = (dir, ...files) => files.filter(Boolean).reduce((h, f) => h.update(fs.readFileSync(path.join(dir, f))), createHash("sha1")).digest("hex").slice(0, 10);

/**
 * Writes the baked light in pieces, so each stop's comes with the stop. raw: 28 bytes a probe, grid after grid.
 * pieces: { name: [grid, ...] }. Returns what volume.json holds.
 */
export function saveLight(dir, raw, grids, pieces) {
  for (const f of fs.readdirSync(dir)) if (/^light-.*\.vol$/.test(f) || f === "volume.bin") fs.rmSync(path.join(dir, f));
  const size = grids.map((g) => g.dim[0] * g.dim[1] * g.dim[2] * 28);
  const from = size.map((_, i) => size.slice(0, i).reduce((s, x) => s + x, 0));
  const parts = Object.entries(pieces).map(([name, light]) => {
    const own = Buffer.concat(light.map((i) => raw.subarray(from[i], from[i] + size[i])));
    const file = `light-${name}.vol`;
    fs.writeFileSync(path.join(dir, file), MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(own), own.length / 28, 28, 3, 1));
    return { id: `light-${name}`, file, light };
  });
  const volume = { grids, parts };
  fs.writeFileSync(path.join(dir, "volume.json"), JSON.stringify(volume));
  return volume;
}
const NOTHING = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0, instances: 0 };
/** The pieces of baked light as the scene's index lists them, among the packs. needed: layout.ts neededAt. */
export const lightEntries = (dir, volume, needed) =>
  (volume?.parts ?? []).map((p) => ({ ...p, bytes: fs.statSync(path.join(dir, p.file)).size, rev: revOf(dir, p.file), counts: NOTHING, range: [0, 65535], first: needed(p.id) }));

/** One section as words, whether it is still compressed or not. */
function unpacked(sections, key) {
  const s = sections[key];
  if (!s.blob) return s;
  const raw = new Uint8Array(s.count * STRIDE[key]);
  if (s.packed) MeshoptDecoder.decodeVertexBuffer(raw, s.count, STRIDE[key], s.blob);
  else raw.set(s.blob);
  return s.form === "log" ? expandLight(raw, unpacked(sections, "vertices"), unpacked(sections, "meshes")) : new Uint32Array(raw.buffer);
}

/** A file's bytes, unsqueezed if build-scene.mjs --squeeze has been over it. */
export function readPlain(file) {
  const bytes = fs.readFileSync(file);
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
}

/** A pack's head and its sections, still compressed; `words(key)` unpacks one. */
export function readPack(file) {
  const bytes = readPlain(file);
  if (bytes.toString("latin1", 0, 4) !== "SPK1") throw new Error(`${file} is not a stage pack`);
  const size = bytes.readUInt32LE(4);
  const { sections: table, ...head } = JSON.parse(bytes.toString("utf8", 8, 8 + size));
  const sections = {};
  for (const [key, s] of Object.entries(table)) sections[key] = { count: s.count, packed: s.packed, form: s.form, blob: bytes.subarray(8 + size + s.offset, 8 + size + s.offset + s.size) };
  return { head, sections, words: (key) => unpacked(sections, key) };
}
