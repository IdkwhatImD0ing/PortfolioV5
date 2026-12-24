// Turns what blender/xianxia-sect/stage/export_raw.py wrote into a pack.
//
//   node scripts/stage/raw.mjs <name.json> <out.spk> [--levels 5] [--prune 0.004] [--edge 0.6]
//
// Instances marked lit get a mesh of their own whose edges are no longer than --edge metres near the path, and room
// for baked light, which scripts/stage/bake.mjs fills in.
// Works out edge wear from the shape itself: corners that stick out get worn, corners that fold in do not.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { pathLimit, subdivide } from "./lit.mjs";
import { buildMesh, INSTANCE, writePack } from "./pack-lib.mjs";
import { moverId } from "../../src/stage/scene/movers.ts";

const LEAF = new Set(["needles", "leaves", "blossom", "fern", "shrub", "grass", "ivy"]);
const names = [...fs.readFileSync("src/stage/scene/materials.ts", "utf8").matchAll(/\{ name: "(\w+)"/g)].map((m) => m[1]);

/** 0 = folded in, 0.5 = flat, 1 = sticking out, per vertex, averaged over welded positions. */
export function convexity(positions, normals, indices) {
  const n = positions.length / 3;
  const weld = new Uint32Array(n);
  const at = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(positions[i * 3] * 5000)},${Math.round(positions[i * 3 + 1] * 5000)},${Math.round(positions[i * 3 + 2] * 5000)}`;
    let w = at.get(k);
    if (w === undefined) at.set(k, (w = i));
    weld[i] = w;
  }
  // Mean normal of each welded point.
  const mean = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[weld[i] * 3 + k] += normals[i * 3 + k];
  const sum = new Float32Array(n);
  const count = new Float32Array(n);
  for (let t = 0; t < indices.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = weld[indices[t + e]];
      const b = weld[indices[t + ((e + 1) % 3)]];
      if (a === b) continue;
      const d = [0, 1, 2].map((k) => positions[b * 3 + k] - positions[a * 3 + k]);
      const l = Math.hypot(...d) || 1;
      for (const [i, s] of [[a, -1], [b, 1]]) {
        const m = [mean[i * 3], mean[i * 3 + 1], mean[i * 3 + 2]];
        const lm = Math.hypot(...m) || 1;
        sum[i] += (s * (m[0] * d[0] + m[1] * d[1] + m[2] * d[2])) / (l * lm);
        count[i]++;
      }
    }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.min(1, Math.max(0, 0.5 + (count[weld[i]] ? sum[weld[i]] / count[weld[i]] : 0)));
  return out;
}

export function readRaw(file) {
  const head = JSON.parse(fs.readFileSync(file, "utf8"));
  const bin = fs.readFileSync(file.replace(/\.json$/, ".bin"));
  const ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length);
  return {
    instances: head.instances,
    meshes: head.meshes.map((m) => ({
      name: m.name,
      positions: new Float32Array(ab, m.positions, m.vertices * 3),
      normals: new Float32Array(ab, m.normals, m.vertices * 3),
      uvs: new Float32Array(ab, m.uvs, m.vertices * 2),
      masks: new Uint8Array(ab, m.masks, m.vertices * 4).slice(),
      tint: m.tints === undefined ? new Uint8Array(m.vertices * 4).fill(128) : new Uint8Array(ab, m.tints, m.vertices * 4),
      materials: new Uint8Array(ab, m.materials, m.vertices),
      indices: new Uint32Array(ab, m.indices, m.corners),
    })),
  };
}

/** Cloth is thin: draw it from both sides. */
const cloth = (m) => names[m.materials[0]].startsWith("cloth");

/** Cards that ask for a whole leaf picture (0 to 1) get one plant out of its sheet (scripts/stage/plants/textures.py). */
const CELLS = fs.existsSync("scripts/stage/plants/cells.json") ? JSON.parse(fs.readFileSync("scripts/stage/plants/cells.json", "utf8")) : {};
function onePlant(mesh) {
  const pick = [...mesh.name].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  for (let i = 0; i < mesh.materials.length; i++) {
    const cells = CELLS[names[mesh.materials[i]]];
    if (!cells) continue;
    const [a, b, c, d, e, f] = cells[pick % cells.length];
    const [u, v] = [mesh.uvs[i * 2], mesh.uvs[i * 2 + 1]];
    mesh.uvs.set([a * u + b * v + c, d * u + e * v + f], i * 2);
  }
  return mesh;
}

/** Splits a mesh into its solid part and its cut-out (leaf) part. */
function split(mesh) {
  const parts = { solid: [], leaf: [] };
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const leaf = LEAF.has(names[mesh.materials[mesh.indices[t]]]);
    parts[leaf ? "leaf" : "solid"].push(mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]);
  }
  return Object.entries(parts)
    .filter(([, i]) => i.length)
    .map(([kind, list]) => {
      const map = new Map();
      const pick = [];
      const indices = Uint32Array.from(list, (i) => {
        let j = map.get(i);
        if (j === undefined) {
          j = pick.length;
          map.set(i, j);
          pick.push(i);
        }
        return j;
      });
      const take = (src, n, T) => {
        const out = new T(pick.length * n);
        pick.forEach((i, j) => {
          for (let k = 0; k < n; k++) out[j * n + k] = src[i * n + k];
        });
        return out;
      };
      return {
        kind,
        mesh: {
          name: mesh.name,
          positions: take(mesh.positions, 3, Float32Array),
          normals: take(mesh.normals, 3, Float32Array),
          uvs: take(mesh.uvs, 2, Float32Array),
          masks: take(mesh.masks, 4, Uint8Array),
          tint: take(mesh.tint, 4, Uint8Array),
          materials: take(mesh.materials, 1, Uint8Array),
          indices,
        },
      };
    });
}

export function rawToMeshes(raw, opts = {}) {
  const built = [];
  const where = new Map();
  const instances = [];
  let limit = opts.limit;
  // A lit instance is one of a kind: it gets a mesh of its own, cut finely enough to carry its baked light.
  const build = (i, flip, lit) => {
    const key = lit ? lit : `${i}${flip}`;
    if (where.has(key)) return where.get(key);
    const ids = split(raw.meshes[i]).map(({ kind, mesh }) => {
      let m = kind === "leaf" ? onePlant(mesh) : mesh;
      if (flip) {
        const idx = m.indices.slice();
        for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
        // The mirror image goes into the mesh, never into the placement: culling and normals trust the placement to turn only.
        const other = (src) => src.map((x, k) => (k % 3 === 0 ? -x : x));
        m = { ...m, indices: idx, positions: other(m.positions), normals: other(m.normals) };
      }
      if (kind === "solid") {
        const c = convexity(m.positions, m.normals, m.indices);
        for (let v = 0; v < c.length; v++) m.masks[v * 4 + 1] = Math.max(m.masks[v * 4 + 1] === 255 ? 255 : 0, Math.round(Math.max(0, (c[v] - 0.5) * 2) * 15) * 17);
      }
      const own = !!lit && kind === "solid";
      if (own) m = subdivide(m, (limit ??= pathLimit({ near: opts.edge })), lit.matrix);
      built.push(buildMesh(m, { levels: opts.levels ?? 5, lit: own, leaf: kind === "leaf", wind: kind === "leaf" || opts.wind, twoSided: cloth(m), ...opts.mesh?.(m.name, kind) }));
      return built.length - 1;
    });
    where.set(key, ids);
    return ids;
  };
  for (let i of raw.instances) {
    let m = i.matrix;
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
    if (det < 0) {
      m = m.map((x, k) => (k % 4 === 0 ? -x : x));
      i = { ...i, matrix: m };
    }
    for (const id of build(i.mesh, det < 0, i.lit && opts.lit !== false ? i : null))
      instances.push({ mesh: id, matrix: m, tint: i.tint, flags: i.shadow === false ? 0 : INSTANCE.castShadow, phase: (Math.sin(m[3] * 12.9 + m[11] * 78.2) * 43758.5) % 6.28, name: i.name, ...(i.mover ? { mover: moverId(i.mover) } : {}) });
  }
  return { meshes: built, instances };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [src, out] = process.argv.slice(2);
  const i = process.argv.indexOf("--levels");
  const e = process.argv.indexOf("--edge");
  const { meshes, instances } = rawToMeshes(readRaw(src), { levels: i > 0 ? Number(process.argv[i + 1]) : 5, edge: e > 0 ? Number(process.argv[e + 1]) : undefined });
  const done = writePack(out, meshes, instances);
  const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  console.log(`${out}: ${meshes.length} meshes, ${instances.length} instances, ${Math.round(tris / 1000)}k triangles placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
